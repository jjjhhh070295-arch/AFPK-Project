/**
 * 「직접 질문하기」 — Gemini 호출 Route Handler.
 *
 * Gemini 는 **이 파일에서만** 부른다. 인증키는 환경변수로만 읽고 응답 본문·로그·
 * 클라이언트에 내보내지 않는다.
 *
 * 흐름
 *   1. 로그인 확인 (401)
 *   2. 질문 길이·금지 주제 확인 (400)
 *   3. 사용자별 하루 호출 제한 (429)
 *   4. 키가 없으면 「준비 중」 (503) — 규칙 기반 답변은 화면에서 그대로 쓴다
 *   5. 고객 계산 결과를 JSON 컨텍스트로 만들어 호출 (개인정보 제외)
 *   6. **답변의 모든 금액·비율·연도를 컨텍스트와 대조.** 하나라도 없으면 폐기
 *
 * `/demo` 는 이 경로를 부르지 않는다 — 화면에서 입력칸 자체를 숨긴다.
 */

import type { NextRequest } from 'next/server';

import { getSession } from '@/lib/auth';
import { 답변검증, 검증실패안내, 허용집합만들기 } from '@/lib/advisor-verify';
import { 컨텍스트만들기 } from '@/lib/advisor-context';
import { 사실검증, 사실목록, 사실컨텍스트, type 대화기록 } from '@/lib/advisor-facts';
import { calculateHouseholdPlan } from '@/lib/household/plan-result';
import { ruleBasedAdvisor, type AdvisorContext, type 주거선택 } from '@/lib/advisor';
import {
  GEMINI_ENDPOINT,
  gemini설정읽기,
  금지주제검사,
  요청만들기,
  요청헤더,
  응답파싱,
  오늘키,
  제한검사,
  질문길이상한,
  하루호출상한,
  type 사용량,
} from '@/lib/gemini';
import { TTL캐시, 캐시수명 } from '@/lib/market/market-cache';
import type { ClientRecord } from '@/lib/plan';
import { normalizeClient } from '@/lib/client-migrate';
import { makeRepo } from '@/lib/db/repo';
import { db설정읽기 } from '@/lib/db/supabase';

export const dynamic = 'force-dynamic';

const 요청시간제한 = 20_000;

/**
 * 사용자별 하루 호출 수. 서버 메모리에 둔다 —
 * 4단계에서 DB `advisor_usage` 로 옮길 수 있다(지시서 4-1).
 */
const 사용량캐시 = new TTL캐시<사용량>(캐시수명.폴백);

function 오류(상태: number, 메시지: string, 추가?: Record<string, unknown>) {
  return Response.json({ 오류: 메시지, ...(추가 ?? {}) }, { status: 상태 });
}

/** 규칙 기반 답변 가운데 질문과 가장 가까운 것 — 검증 실패 시 대체로 쓴다. */
function 가까운규칙답변(질문: string, ctx: AdvisorContext) {
  const 질문들 = ruleBasedAdvisor.질문목록(ctx);
  const 토큰 = 질문.replace(/\s+/g, '');
  let 최고 = { 점수: 0, id: 질문들[0]?.id ?? '' };
  for (const q of 질문들) {
    // 글자 겹침으로 고른다 — 외부 호출 없이 결정적으로 뽑는다.
    const 글자 = new Set(q.질문.replace(/\s+/g, '').split(''));
    let 점수 = 0;
    for (const ch of new Set(토큰.split(''))) if (글자.has(ch)) 점수 += 1;
    if (점수 > 최고.점수) 최고 = { 점수, id: q.id };
  }
  const 답 = 최고.id ? ruleBasedAdvisor.답하기(최고.id, ctx) : null;
  return 답 ? { id: 최고.id, 질문: 질문들.find(q => q.id === 최고.id)?.질문 ?? '', 답 } : null;
}

/** 지금 설정된 모델 이름. 키가 없으면 빈 문자열. */
function 모델이름(): string {
  const r = gemini설정읽기();
  return r.사용가능 ? r.설정.모델 : '';
}

function 기록만들기(
  plan: ReturnType<typeof calculateHouseholdPlan>,
  질문: string,
  답변: string,
  검증: '통과' | '폐기',
): 대화기록 {
  return {
    질문,
    답변,
    inputVersion: plan.inputVersion,
    policyVersion: plan.policyVersion,
    기준일: plan.asOfDate,
    scenarioId: plan.scenarioId,
    모델: 모델이름(),
    검증,
    시각: new Date().toISOString(),
  };
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) return 오류(401, '로그인이 필요합니다. 다시 로그인한 뒤 질문해 주세요.');

  let payload: { 질문?: unknown; client?: unknown };
  try {
    payload = await request.json();
  } catch {
    return 오류(400, '요청을 읽을 수 없습니다.');
  }

  const 질문 = typeof payload.질문 === 'string' ? payload.질문.trim() : '';
  if (질문 === '') return 오류(400, '질문을 입력해 주세요.');
  if (질문.length > 질문길이상한) {
    return 오류(400, `질문이 너무 깁니다. ${질문길이상한}자 이내로 줄여 주세요. (현재 ${질문.length}자)`);
  }

  const 금지 = 금지주제검사(질문);
  if (금지) return 오류(400, 금지);

  // 고객 레코드는 브라우저가 보낸다 (고객 자료가 아직 localStorage 에 있다).
  // 그대로 믿지 않고 검증한다 — 4단계에서 DB 로 옮기면 서버에서 직접 읽는다.
  const client: ClientRecord | null = normalizeClient(payload.client);
  if (!client) return 오류(400, '고객 자료를 읽을 수 없습니다. 화면을 새로고침한 뒤 다시 시도해 주세요.');

  const ctx: AdvisorContext = {
    input: client.input,
    goals: client.goals,
    selected: client.settings.selected as 주거선택,
  };

  const 설정상태 = gemini설정읽기();
  if (!설정상태.사용가능) {
    return 오류(503, 설정상태.사유, { 준비중: true });
  }

  // 사용자별 하루 호출 제한.
  // DB 가 있으면 advisor_usage 로 센다 — 람다가 여러 개여도 제한이 느슨해지지 않는다.
  // 없으면 서버 메모리로 센다.
  const db = db설정읽기();
  let 남은횟수: number;
  if (db.사용가능 && session.userId) {
    let 누적: number;
    try {
      누적 = await makeRepo(db.설정).호출수올리기(session.userId, 오늘키());
    } catch {
      return 오류(502, '호출 횟수를 확인하지 못했습니다. 잠시 뒤에 다시 시도해 주세요.');
    }
    if (누적 > 하루호출상한) {
      return 오류(429, `오늘 직접 질문하기를 ${하루호출상한}회 모두 쓰셨습니다. 내일 다시 물어봐 주세요. 미리 준비된 질문은 계속 쓸 수 있어요.`);
    }
    남은횟수 = Math.max(0, 하루호출상한 - 누적);
  } else {
    const 제한키 = `${session.username}`;
    const 판정 = 제한검사(사용량캐시.get(제한키));
    if (!판정.허용) return 오류(429, 판정.사유);
    사용량캐시.set(제한키, 판정.다음);
    남은횟수 = Math.max(0, 하루호출상한 - 판정.다음.횟수);
  }

  /**
   * 모델에 넘기는 컨텍스트.
   *
   * 사실마다 metricId·대상(구성원)·단위·기간·시나리오·기준일을 붙인다 (11쪽).
   * 그래야 답변의 숫자를 「같은 대상의 사실」과 맞춰 볼 수 있다. 기존 컨텍스트도
   * 함께 넘겨 값 자체의 허용 집합을 넓게 유지한다.
   */
  const plan = calculateHouseholdPlan({
    clientId: client.id,
    household: client.household,
    goals: client.goals,
    settings: client.settings,
    allocation: client.allocation,
    등록시희망매매가: client.initialInput?.희망매매가,
  });
  const 사실들 = 사실목록(plan);
  const 컨텍스트 = { ...컨텍스트만들기(client), ...사실컨텍스트(plan) };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 요청시간제한);
  let 응답본문: unknown;
  try {
    const res = await fetch(GEMINI_ENDPOINT, {
      method: 'POST',
      signal: controller.signal,
      cache: 'no-store',
      headers: 요청헤더(설정상태.설정),
      body: JSON.stringify(요청만들기(설정상태.설정, 질문, 컨텍스트)),
    });
    const text = await res.text();
    try {
      응답본문 = JSON.parse(text);
    } catch {
      return 오류(502, 'AI 응답을 읽을 수 없습니다. 잠시 뒤에 다시 시도해 주세요.');
    }
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') {
      return 오류(504, 'AI 응답이 늦어 기다리지 않았습니다. 질문을 짧게 줄이고 다시 시도해 주세요.');
    }
    // 인증키가 섞이지 않도록 원본 오류 메시지는 내보내지 않는다.
    return 오류(502, 'AI 서비스에 연결하지 못했습니다. 잠시 뒤에 다시 시도해 주세요.');
  } finally {
    clearTimeout(timer);
  }

  const 파싱 = 응답파싱(응답본문);
  if (!파싱.ok) return 오류(502, 파싱.사유);

  // --- 1단계: 값 검증. 컨텍스트에 없는 수치가 하나라도 있으면 폐기한다 ---
  const 허용 = 허용집합만들기(컨텍스트);
  const 검증 = 답변검증(파싱.본문, 허용);
  if (!검증.ok) {
    const 대체 = 가까운규칙답변(질문, ctx);
    return Response.json({
      검증됨: false,
      안내: 검증실패안내,
      사유: 검증.사유,
      어긋난값: 검증.어긋난값,
      대체답변: 대체,
      기록: 기록만들기(plan, 질문, 파싱.본문, '폐기'),
      고지: 'AI 답변은 참고용이며 계산 엔진 수치를 기준으로 합니다.',
    });
  }

  /**
   * --- 2단계: 대상 검증. 값은 맞지만 **다른 대상**으로 설명하면 폐기한다 ---
   *
   * 「숫자가 있다」만으로 통과시키지 않는다 (11쪽).
   *
   * 값 자체의 판정은 1단계가 이미 했다. 그래서 1단계가 허용한 표기를 전부
   * `추가허용` 으로 넘긴다 — 그러지 않으면 지표로 만들지 않은 근거값(예: 고르지
   * 않은 주거안의 세부 수치)을 쓴 멀쩡한 답변이 폐기된다.
   */
  const 대상 = 사실검증(
    파싱.본문,
    사실들,
    // 연도는 `허용.연도`(숫자 집합)에 따로 있다 — 「2027년」 꼴로 함께 넘긴다.
    new Set([...허용.상수, ...허용.표기, ...[...허용.연도].map(y => `${y}년`)]),
  );
  if (!대상.ok) {
    const 대체 = 가까운규칙답변(질문, ctx);
    return Response.json({
      검증됨: false,
      안내: 검증실패안내,
      사유: 대상.사유,
      어긋난값: 대상.값불일치,
      대상불일치: 대상.대상불일치,
      대체답변: 대체,
      기록: 기록만들기(plan, 질문, 파싱.본문, '폐기'),
      고지: 'AI 답변은 참고용이며 계산 엔진 수치를 기준으로 합니다.',
    });
  }

  return Response.json({
    검증됨: true,
    본문: 파싱.본문,
    검사한수: 검증.검사한수,
    남은횟수,
    // 이 답변이 어느 조건에서 나왔는지 함께 남긴다 — 입력이 바뀌면 화면이
    // 「그때 조건」으로 구분한다 (11쪽: 수정 후에는 이전 답변도 갱신한다).
    기록: 기록만들기(plan, 질문, 파싱.본문, '통과'),
    고지: 'AI 답변은 참고용이며 계산 엔진 수치를 기준으로 합니다.',
  });
}
