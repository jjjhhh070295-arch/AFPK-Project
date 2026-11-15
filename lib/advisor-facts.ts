/**
 * LLM 에 넘기는 **사실 목록**과 대상 검증 (로드맵 11쪽).
 *
 * 지금까지의 검증은 「답변의 숫자가 컨텍스트 어딘가에 있는지」만 봤다. 그러면
 * **300이라는 숫자가 입력에 있다는 이유로, 다른 사람의 월소득을 연금으로 설명하는
 * 답변이 통과**한다. 11쪽이 막으라고 한 것이 정확히 이 경우다.
 *
 * 그래서 사실마다 `metricId`·구성원·단위·기간·시나리오·기준일을 붙여 넘기고,
 * 답변의 숫자는 **같은 대상의 사실**과 맞춰 본다. 숫자 값은 맞지만 그 숫자를 다른
 * 대상으로 설명하면 폐기한다.
 */

import { formatEok, formatKRW, formatMan, formatPct } from './format';
import type { Metric, PlanResult } from './household/plan-result';

export type 사실 = {
  metricId: string;
  라벨: string;
  값: number;
  단위: string;
  기간: string;
  /** 누구의 값인지 — 표시명. 가구 전체면 '가구' */
  대상: string;
  memberId: string | null;
  scenarioId: string;
  기준일: string;
  inputVersion: string;
  policyVersion: string;
  근거: string;
  /** 이 값을 쓴 모든 표기 — 숫자 대조에 쓴다 */
  표기: string[];
  /** 이 사실을 가리키는 낱말 — 대상 검증에 쓴다 */
  키워드: string[];
};

/** 비교용 정규화 — 공백과 쉼표를 뗀다. */
const 정규화 = (v: string) => v.replace(/[\s,]/g, '');

/**
 * 어느 사실에나 나오는 낱말은 대상을 구분해 주지 못한다.
 * 이 낱말만 겹쳐도 「같은 대상」으로 보지 않는다.
 */
export const 흔한낱말 = new Set([
  '월', '연', '원', '년', '세', '건', '비율', '금액', '기준', '가구', '전체', '합계',
  '값', '수', '개', '이', '그', '저', '및', '등',
]);

function 키워드만들기(m: Metric, 대상: string): string[] {
  const 조각 = [
    ...m.라벨.split(/[\s·,()]+/),
    ...(대상 === '가구' ? [] : 대상.split(/[\s·,()]+/)),
  ]
    .map(s => s.trim())
    .filter(s => s.length >= 2 && !흔한낱말.has(s));
  // metricId 의 영문 조각도 넣는다 — 답변이 영문을 쓰지는 않지만, 사실 목록을
  // 모델에 넘길 때 같은 식별자를 쓰게 한다.
  return [...new Set(조각)];
}

function 표기만들기(값: number, 단위: string): string[] {
  const out: string[] = [];
  const 정수 = Math.round(값);
  if (단위 === '비율') {
    for (const 자리 of [0, 1, 2]) out.push(formatPct(값, 자리));
    out.push(`${Math.round(값 * 100)}%`);
  } else if (단위 === '년' || 단위 === '세' || 단위 === '건' || 단위 === '개월') {
    // **단위에 맞는 표기만** 만든다. 「적자 연도 수 2건」이 「실거주 2년」과
    // 겹치면 멀쩡한 문장이 대상 불일치로 걸린다.
    out.push(String(정수), `${정수}${단위}`);
  } else {
    out.push(
      String(정수),
      정수.toLocaleString('ko-KR'),
      `${정수}원`,
      `${정수.toLocaleString('ko-KR')}원`,
      formatKRW(값),
      formatMan(값),
      formatMan(값, 0),
      formatEok(값),
    );
    if (정수 < 0) out.push(...표기만들기(-값, 단위));
  }
  return [...new Set(out.map(정규화))];
}

/** `PlanResult` 의 지표를 사실 목록으로 바꾼다. 계산하지 못한 지표는 넣지 않는다. */
export function 사실목록(plan: PlanResult): 사실[] {
  const 이름 = new Map(plan.household.members.map(m => [m.memberId, m.표시명]));
  return plan.metrics
    .filter(m => m.값 !== null && m.상태 === '계산완료')
    .map(m => {
      const 대상 = m.memberId === null ? '가구' : (이름.get(m.memberId) ?? m.memberId);
      return {
        metricId: m.metricId,
        라벨: m.라벨,
        값: m.값 as number,
        단위: m.단위,
        기간: m.기간,
        대상,
        memberId: m.memberId,
        scenarioId: m.scenarioId,
        기준일: plan.asOfDate,
        inputVersion: m.inputVersion,
        policyVersion: m.policyVersion,
        근거: m.근거,
        표기: 표기만들기(m.값 as number, m.단위),
        키워드: 키워드만들기(m, 대상),
      };
    });
}

/**
 * 모델에 넘기는 컨텍스트.
 *
 * 개인 식별 정보를 넣지 않는다 — 표시명은 가명이고, 고객 이름·코드·연락처는 뺀다.
 */
export function 사실컨텍스트(plan: PlanResult): Record<string, unknown> {
  return {
    안내:
      '아래 사실의 수치만 인용하세요. 새로 계산하거나 추정하지 마세요. 각 사실의 대상(누구의 값인지)·단위·기간을 바꿔 쓰지 마세요. 개인 식별 정보는 제공되지 않습니다.',
    // 실행 불가로 판정된 안을 「추천합니다」로 설명하면 안 된다 (지시서 9절).
    판정규칙:
      '주거안의 실행가능성 판정은 아래 「실행가능성」에 있는 값만 쓰세요. 「자금 부족」·「생활·목표 예산 초과」로 판정된 안은 추천하거나 실행 가능하다고 설명하지 마세요. 「대출 조건 확인 필요」는 승인된 것처럼 쓰지 마세요. 대출 금액은 추정액이며 승인 가능·불가를 판정하지 않습니다.',
    실행가능성: {
      선택한안: plan.feasibility.선택,
      선택한안판정: plan.feasibility.선택판정.종합,
      선택한안이유: plan.feasibility.선택판정.이유,
      재검토필요: plan.feasibility.재검토필요,
      실행안으로확정가능한안: plan.feasibility.실행가능안,
      주거안별: (['전세', '반전세', '월세', '매수'] as const).map(k => ({
        안: k,
        판정: plan.feasibility.시나리오[k].종합,
        초기자금부족액: plan.feasibility.시나리오[k].A.부족액,
        추정대출액: plan.feasibility.시나리오[k].B.추정대출합계,
        최저월여유: plan.feasibility.시나리오[k].C?.최저월여유 ?? null,
        노후부족월적립: plan.feasibility.시나리오[k].C?.노후.부족월적립 ?? null,
        이유: plan.feasibility.시나리오[k].이유,
      })),
    },
    기준: {
      기준일: plan.asOfDate,
      기준가격연도: plan.priceReferenceYear,
      정책프로필: plan.policyVersion,
      입력버전: plan.inputVersion,
      선택한주거안: plan.scenarioId,
      가구: plan.household.householdType === 'single' ? '1인' : `${plan.household.members.length}인`,
    },
    사실: 사실목록(plan).map(f => ({
      id: f.metricId,
      설명: f.라벨,
      대상: f.대상,
      값: f.값,
      단위: f.단위,
      기간: f.기간,
      시나리오: f.scenarioId,
      근거: f.근거,
    })),
    경고: plan.warnings.map(w => w.문구),
    입력필요: plan.입력필요.map(v => `${v.항목}: ${v.이유}`),
  };
}

// ---------------------------------------------------------------------------
// 대상 검증
// ---------------------------------------------------------------------------

export type 대상검증결과 =
  | { ok: true; 검사한수: string[] }
  | {
      ok: false;
      사유: string;
      /** 값이 사실에 아예 없는 숫자 */
      값불일치: string[];
      /** 값은 맞지만 **다른 대상**으로 설명한 숫자 */
      대상불일치: { 토큰: string; 문장: string; 맞는사실: string[] }[];
      검사한수: string[];
    };

/** 문장 단위로 쪼갠다 — 대상 검증은 그 숫자가 **어느 문장에** 있었는지 봐야 한다. */
export function 문장들(답변: string): string[] {
  return 답변
    .split(/(?<=[.!?。])\s+|\n+/)
    .map(s => s.trim())
    .filter(s => s.length > 0);
}

/** 금액·비율·연도 토큰을 문장과 함께 뽑는다. */
export function 토큰뽑기(답변: string): { 토큰: string; 문장: string; 종류: '금액' | '비율' | '연도' }[] {
  const out: { 토큰: string; 문장: string; 종류: '금액' | '비율' | '연도' }[] = [];
  for (const 문장 of 문장들(답변)) {
    for (const m of 문장.matchAll(
      /−?-?[\d,]+(?:\.\d+)?\s*억(?:\s*[\d,]+(?:\.\d+)?\s*만)?\s*원|−?-?[\d,]+(?:\.\d+)?\s*만\s*원|−?-?[\d,]+\s*원/g,
    )) {
      out.push({ 토큰: 정규화(m[0]), 문장, 종류: '금액' });
    }
    for (const m of 문장.matchAll(/−?-?[\d,]+(?:\.\d+)?\s*%/g)) {
      out.push({ 토큰: 정규화(m[0]), 문장, 종류: '비율' });
    }
    for (const m of 문장.matchAll(/\b((?:19|20|21)\d{2})\s*년/g)) {
      out.push({ 토큰: `${m[1]}년`, 문장, 종류: '연도' });
    }
  }
  return out;
}

/**
 * 답변의 숫자를 **같은 대상의 사실**과 맞춰 본다.
 *
 * 판정
 *   1. 값이 어떤 사실에도 없다 → `값불일치` (기존 검증과 같다)
 *   2. 값은 있지만, 그 값을 가진 사실들의 **구분되는 낱말이 그 문장에 하나도 없다**
 *      → `대상불일치`. 다른 사람의 소득을 연금으로 설명하는 경우가 여기 걸린다.
 *   3. 값을 가진 사실 중 하나라도 문장과 낱말이 겹친다 → 통과
 *
 * 사실에 구분되는 낱말이 없으면(라벨이 너무 짧으면) 2번을 적용하지 않는다 —
 * 판단 근거가 없는데 폐기하면 멀쩡한 답변을 버린다.
 *
 * @param 추가허용 **맞출 사실이 없을 때만** 통과시키는 수 — 1단계(값 검증)가 이미
 *   허용한 표기와 제도 상수를 넘긴다. 사실과 값이 맞는 토큰은 이 집합에 있어도
 *   대상 검증을 **그대로 받는다**. 그러지 않으면 2단계가 아무 일도 하지 않는다.
 */
export function 사실검증(답변: string, 사실들: 사실[], 추가허용: Set<string> = new Set()): 대상검증결과 {
  const 토큰들 = 토큰뽑기(답변);
  const 검사한수 = 토큰들.map(t => t.토큰);
  const 값불일치: string[] = [];
  const 대상불일치: { 토큰: string; 문장: string; 맞는사실: string[] }[] = [];

  for (const { 토큰, 문장, 종류 } of 토큰들) {
    const 맞는것 = 사실들.filter(f => f.표기.includes(토큰));
    if (맞는것.length === 0) {
      // 지표로 만들지 않은 근거값(고르지 않은 주거안의 세부 수치, 제도 상수 등)은
      // 값 판정을 **1단계**가 이미 했다. 여기서는 맞출 사실이 없으니 넘긴다.
      if (추가허용.has(토큰)) continue;
      값불일치.push(토큰);
      continue;
    }
    /*
     * 연도는 대상 검증에서 뺀다.
     *
     * 「2031년이 가장 힘듭니다」처럼 연도는 **문장의 주제어 없이** 쓰이는 일이 많다.
     * 연도에까지 낱말 겹침을 요구하면 맞는 답변이 줄줄이 폐기된다. 연도의 값 자체는
     * 1단계가 이미 대조했다. 금액·비율은 대상이 달라지면 뜻이 완전히 달라지므로
     * (다른 사람의 소득을 연금으로 설명하는 경우) 대상 검증을 그대로 받는다.
     */
    if (종류 === '연도') continue;
    // 대상 검증 — 구분되는 낱말이 있는 사실만 본다.
    const 판단가능 = 맞는것.filter(f => f.키워드.length > 0);
    if (판단가능.length === 0) continue;
    const 겹침 = 판단가능.some(f => f.키워드.some(k => 문장.includes(k)));
    if (!겹침) {
      대상불일치.push({ 토큰, 문장, 맞는사실: 판단가능.map(f => `${f.대상} ${f.라벨}`) });
    }
  }

  if (값불일치.length === 0 && 대상불일치.length === 0) return { ok: true, 검사한수 };

  const 조각: string[] = [];
  if (값불일치.length > 0) {
    조각.push(`계산 결과에 없는 수치 ${값불일치.length}개 (${[...new Set(값불일치)].slice(0, 3).join(', ')})`);
  }
  if (대상불일치.length > 0) {
    조각.push(
      `다른 대상의 수치를 끌어다 쓴 문장 ${대상불일치.length}개 (${대상불일치[0]!.토큰} → ${대상불일치[0]!.맞는사실[0]})`,
    );
  }
  return {
    ok: false,
    사유: `답변을 검증하지 못했습니다: ${조각.join(' · ')}`,
    값불일치: [...new Set(값불일치)],
    대상불일치,
    검사한수,
  };
}

/**
 * 과거 대화 기록 — 당시 조건을 함께 남긴다.
 *
 * 입력이 바뀌면 `inputVersion` 이 달라진다. 지난 답변을 최신 설계 결과와 섞지 않기
 * 위해, 저장할 때 그때의 버전·기준일을 함께 적고 화면에서 「그때 조건」으로 구분한다.
 */
export type 대화기록 = {
  질문: string;
  답변: string;
  inputVersion: string;
  policyVersion: string;
  기준일: string;
  scenarioId: string;
  모델: string;
  검증: '통과' | '폐기';
  시각: string;
};

/** 지금 설계와 같은 조건에서 나온 답변인지 — 다르면 화면이 「그때 조건」으로 표시한다. */
export function 최신인가(기록: 대화기록, plan: PlanResult): boolean {
  return 기록.inputVersion === plan.inputVersion && 기록.policyVersion === plan.policyVersion;
}

/** 입력이 바뀌어 더는 쓸 수 없는 기록을 가려낸다 (FAQ·AI 캐시 무효화). */
export function 오래된기록(기록들: 대화기록[], plan: PlanResult): 대화기록[] {
  return 기록들.filter(r => !최신인가(r, plan));
}
