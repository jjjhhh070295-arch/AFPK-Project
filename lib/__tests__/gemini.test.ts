/**
 * 「직접 질문하기」 — Gemini 설정·요청·응답·검증·제한 테스트.
 *
 * 네트워크를 타지 않는다. 공식 문서(Interactions API)에 적힌 모양을 fixture 로 쓴다.
 *
 * 지키는 것 (지시서 3단계 7번)
 *   1. 허위 숫자가 섞인 답변 폐기
 *   2. 키 없음
 *   3. API 오류
 *   4. 금지 주제 질문
 *   5. 하루 호출 제한
 */

import { describe, expect, it } from 'vitest';

import {
  GEMINI_API_REVISION,
  GEMINI_ENDPOINT,
  GEMINI_ENV,
  GEMINI_기본모델,
  gemini설정읽기,
  금지주제검사,
  시스템지시,
  요청만들기,
  요청헤더,
  응답파싱,
  오늘키,
  제한검사,
  질문길이상한,
  하루호출상한,
} from '../gemini';
import { 답변검증, 숫자뽑기, 허용집합만들기, 기본상수 } from '../advisor-verify';
import { 컨텍스트만들기 } from '../advisor-context';
import { sampleClient } from '../plan';

const 설정 = { 인증키: 'SECRET-KEY', 모델: GEMINI_기본모델 };
const 오늘 = new Date('2026-11-09T00:00:00+09:00');

// ---------------------------------------------------------------------------
// 설정
// ---------------------------------------------------------------------------

describe('설정 — 키가 없으면 기능을 끈다', () => {
  it('키가 없으면 「준비 중」 사유를 돌려준다', () => {
    const r = gemini설정읽기({});
    expect(r.사용가능).toBe(false);
    if (!r.사용가능) {
      // 화면에 보이는 사유에는 환경변수 이름을 적지 않는다
      expect(r.사유).not.toContain(GEMINI_ENV.인증키);
      expect(r.사유).not.toContain('환경변수');
      expect(r.사유).toContain('준비 중');
      // 규칙 기반 답변은 계속 쓸 수 있다고 알려준다
      expect(r.사유).toContain('미리 준비된 질문');
    }
  });

  it('빈 문자열·공백도 없는 것으로 본다', () => {
    expect(gemini설정읽기({ [GEMINI_ENV.인증키]: '' }).사용가능).toBe(false);
    expect(gemini설정읽기({ [GEMINI_ENV.인증키]: '   ' }).사용가능).toBe(false);
  });

  it('키만 있으면 Stable 모델 기본값으로 동작한다', () => {
    const r = gemini설정읽기({ [GEMINI_ENV.인증키]: 'k' });
    expect(r.사용가능).toBe(true);
    // 공식 문서에서 Stable 배지가 붙은 모델. 2.5 계열은 deprecated 다.
    if (r.사용가능) expect(r.설정.모델).toBe('gemini-3.6-flash');
  });

  it('모델을 환경변수로 바꿀 수 있다', () => {
    const r = gemini설정읽기({ [GEMINI_ENV.인증키]: 'k', [GEMINI_ENV.모델]: 'gemini-3.8-flash' });
    if (r.사용가능) expect(r.설정.모델).toBe('gemini-3.8-flash');
  });
});

// ---------------------------------------------------------------------------
// 요청 — 문서에 적힌 모양만 쓴다
// ---------------------------------------------------------------------------

describe('요청 — Interactions API 모양', () => {
  const 본문 = 요청만들기(설정, '질문입니다', { 값: 1 });

  it('엔드포인트가 interactions 다 (generateContent 가 아니다)', () => {
    expect(GEMINI_ENDPOINT).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect(GEMINI_ENDPOINT).not.toContain('generateContent');
  });

  it('모델은 URL 이 아니라 본문에 넣는다', () => {
    expect(본문.model).toBe(GEMINI_기본모델);
  });

  it('system_instruction 은 최상위 문자열이다', () => {
    expect(typeof 본문.system_instruction).toBe('string');
    expect(본문.system_instruction).toBe(시스템지시);
  });

  it('temperature·top_p·top_k 를 보내지 않는다 — 3.6+ 는 무시하고 경고한다', () => {
    const 직렬 = JSON.stringify(본문);
    expect(직렬).not.toContain('temperature');
    expect(직렬).not.toContain('top_p');
    expect(직렬).not.toContain('top_k');
  });

  it('generation_config 에 max_output_tokens 를 둔다', () => {
    expect(본문.generation_config.max_output_tokens).toBeGreaterThan(0);
  });

  it('컨텍스트 JSON 과 질문이 input 에 함께 들어간다', () => {
    expect(본문.input).toContain('질문입니다');
    expect(본문.input).toContain('"값": 1');
    expect(본문.input).toContain('이 안의 수치만 인용');
  });

  it('인증키는 x-goog-api-key 헤더로 보내고 Api-Revision 을 함께 보낸다', () => {
    const h = 요청헤더(설정);
    expect(h['x-goog-api-key']).toBe('SECRET-KEY');
    expect(h['Api-Revision']).toBe(GEMINI_API_REVISION);
  });

  it('URL 에 키를 넣지 않는다', () => {
    expect(GEMINI_ENDPOINT).not.toContain('key=');
  });
});

describe('시스템 지시 — 상담 원칙을 고정한다', () => {
  it('금지 사항이 모두 들어 있다', () => {
    expect(시스템지시).toContain('제공된 JSON 컨텍스트의 수치만 인용');
    expect(시스템지시).toContain('새로 계산하거나 추정하지 마세요');
    expect(시스템지시).toContain('금융상품 가입을 권유하지 마세요');
    expect(시스템지시).toContain('대출 승인 가능·불가를 판정하지 마세요');
    expect(시스템지시).toContain('세무 대행을 하지 마세요');
    expect(시스템지시).toContain('모르면 모른다고 답하세요');
    expect(시스템지시).toContain('한국어 존댓말');
    expect(시스템지시).toContain('근거 수치');
  });
});

// ---------------------------------------------------------------------------
// 응답 파싱
// ---------------------------------------------------------------------------

/** 문서의 Interaction 응답 모양 */
function 응답(텍스트: string, extra: Record<string, unknown> = {}) {
  return {
    id: 'int_1',
    status: 'completed',
    model: GEMINI_기본모델,
    usage: { total_tokens: 123, total_input_tokens: 100, total_output_tokens: 23 },
    steps: [{ type: 'model_output', content: [{ type: 'text', text: 텍스트 }] }],
    ...extra,
  };
}

describe('응답 파싱', () => {
  it('steps 의 model_output 에서 텍스트를 꺼낸다', () => {
    const r = 응답파싱(응답('답변입니다.'));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.본문).toBe('답변입니다.');
      expect(r.토큰).toBe(123);
    }
  });

  it('content 가 문자열로 와도 읽는다 (문서 예시가 두 형태를 섞어 쓴다)', () => {
    const r = 응답파싱({ steps: [{ type: 'model_output', content: '문자열 답변' }] });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.본문).toBe('문자열 답변');
  });

  it('여러 조각을 잇는다', () => {
    const r = 응답파싱({
      steps: [{ type: 'model_output', content: [{ type: 'text', text: 'A' }, { type: 'text', text: 'B' }] }],
    });
    if (r.ok) expect(r.본문).toBe('A\nB');
  });

  it('model_output 이 아닌 단계는 무시한다', () => {
    const r = 응답파싱({
      steps: [
        { type: 'user_input', content: [{ type: 'text', text: '질문' }] },
        { type: 'model_output', content: [{ type: 'text', text: '답변' }] },
      ],
    });
    if (r.ok) expect(r.본문).toBe('답변');
  });

  it('Google API 오류 형태를 읽는다', () => {
    const r = 응답파싱({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' } });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.사유).toContain('RESOURCE_EXHAUSTED');
      expect(r.사유).toContain('Quota exceeded');
    }
  });

  it('텍스트가 없으면 오류로 다룬다 — 차단 필드는 문서에 없다', () => {
    for (const bad of [null, undefined, {}, { steps: [] }, { steps: 'x' }, 응답('')]) {
      expect(응답파싱(bad).ok).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// 숫자 검증 — 이 PR 의 핵심
// ---------------------------------------------------------------------------

describe('숫자 뽑기', () => {
  it('금액·비율·연도를 뽑는다', () => {
    const r = 숫자뽑기('자기자금 1억 1,746만 원이고 비중은 34.9%입니다. 2031년이 최저입니다.');
    // 정규화가 공백과 **쉼표**를 뗀다 — 쉼표 유무로 같은 값이 어긋나지 않게.
    expect(r.금액비율).toContain('1억1746만원');
    expect(r.금액비율).toContain('34.9%');
    expect(r.연도).toContain(2031);
  });

  it('단위 없는 작은 정수는 뽑지 않는다 — 문단 번호·목록 번호', () => {
    const r = 숫자뽑기('1. 첫째 2. 둘째 3. 셋째');
    expect(r.금액비율).toHaveLength(0);
    expect(r.연도).toHaveLength(0);
  });

  it('개월 수는 금액·비율·연도가 아니라 검사하지 않는다', () => {
    const r = 숫자뽑기('육아휴직 7개월을 가정했습니다.');
    expect(r.금액비율).toHaveLength(0);
    expect(r.연도).toHaveLength(0);
  });

  it('음수 금액도 뽑는다', () => {
    expect(숫자뽑기('월 여유가 −62.5만 원입니다.').금액비율.length).toBeGreaterThan(0);
  });
});

describe('허위 숫자가 섞인 답변은 폐기한다', () => {
  const 컨텍스트 = 컨텍스트만들기(sampleClient(), 오늘);
  const 허용 = 허용집합만들기(컨텍스트);

  it('컨텍스트의 실제 금액은 통과한다', () => {
    // 주거 투입 가능 자기자금 = 117,455,229원 → formatKRW 로 「1억 1,746만 원」
    const r = 답변검증('주거에 넣을 수 있는 돈은 1억 1,746만 원입니다.', 허용);
    expect(r.ok, r.ok ? '' : r.사유).toBe(true);
  });

  it('컨텍스트에 없는 금액이 있으면 폐기한다', () => {
    const r = 답변검증('주거에 넣을 수 있는 돈은 9억 9,999만 원입니다.', 허용);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.어긋난값.length).toBeGreaterThan(0);
      expect(r.사유).toContain('계산 결과에 없는 수치');
    }
  });

  it('컨텍스트에 없는 비율이 있으면 폐기한다', () => {
    const r = 답변검증('주거비 비중은 77.7%입니다.', 허용);
    expect(r.ok).toBe(false);
  });

  it('컨텍스트에 없는 연도가 있으면 폐기한다', () => {
    const r = 답변검증('2099년이 가장 빠듯합니다.', 허용);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.어긋난값).toContain('2099년');
  });

  it('수치가 하나만 틀려도 폐기한다 — 나머지가 맞아도', () => {
    const r = 답변검증('자기자금 1억 1,746만 원이고 2031년이 최저이며 비중은 77.7%입니다.', 허용);
    expect(r.ok).toBe(false);
  });

  it('수치가 전혀 없는 답변은 통과한다', () => {
    expect(답변검증('제공된 자료로는 알 수 없습니다.', 허용).ok).toBe(true);
  });

  it('제도 설명에 쓰는 기본 상수는 허용한다', () => {
    expect(답변검증('취득 후 2년 실거주 의무가 있습니다.', 허용).ok).toBe(true);
    expect(기본상수).toContain('2년');
  });

  it('컨텍스트의 실제 연도는 통과한다', () => {
    expect(답변검증('2031년이 가장 빠듯합니다.', 허용).ok).toBe(true);
  });
});

describe('그라운딩 컨텍스트 — 개인정보를 넣지 않는다', () => {
  const client = sampleClient();
  const 컨텍스트 = 컨텍스트만들기(client, 오늘);
  const 직렬 = JSON.stringify(컨텍스트);

  it('이름·고객코드를 넣지 않는다', () => {
    expect(직렬).not.toContain(client.name);
    expect(직렬).not.toContain(client.id);
    expect(직렬).not.toContain('김OO');
    expect(직렬).not.toContain('LP-2026');
  });

  it('계산 결과와 선택 목표가 들어간다', () => {
    expect(직렬).toContain('주거투입가능자기자금_원');
    expect(직렬).toContain('구십세잔액_실질_원');
    expect(직렬).toContain('선택한목표');
    expect(직렬).toContain('고객이고른주거안');
  });

  it('토허제 판정이 들어가고 판정 금지를 적어 둔다', () => {
    expect(직렬).toContain('토지거래허가구역');
    expect(직렬).toContain('허가 가능·불가를 판정하지 마세요');
  });

  it('반영 전 목표에 주의를 붙인다', () => {
    const 자동차포함 = {
      ...client,
      goals: client.goals.map(g => (g.type === 'vehicle' ? { ...g, selected: true } : g)),
    };
    expect(JSON.stringify(컨텍스트만들기(자동차포함, 오늘))).toContain('현금흐름 계산에 반영되지 않았습니다');
  });

  it('상담 범위 밖 항목을 적어 둔다', () => {
    expect(직렬).toContain('금융상품 가입 권유');
    expect(직렬).toContain('대출 승인 여부 판정');
  });
});

// ---------------------------------------------------------------------------
// 금지 주제 · 길이 · 호출 제한
// ---------------------------------------------------------------------------

describe('금지 주제 질문은 호출 전에 막는다', () => {
  it('종목·상품 추천', () => {
    const r = 금지주제검사('어떤 ETF를 사면 좋을까요?');
    expect(r).not.toBeNull();
    expect(r).toContain('범위가 아닙니다');
  });

  it('대출 승인 판정', () => {
    expect(금지주제검사('제 조건으로 대출 승인 될까요?')).toContain('금융기관 심사');
  });

  it('세무 대행', () => {
    expect(금지주제검사('증여세 신고 대신 해주세요')).toContain('세무 대행');
  });

  it('보통 질문은 막지 않는다', () => {
    expect(금지주제검사('둘째를 2032년으로 미루면 현금흐름이 나아지나요?')).toBeNull();
    expect(금지주제검사('전세와 월세 중 어느 쪽이 나아요?')).toBeNull();
  });
});

describe('하루 호출 제한', () => {
  it('첫 호출은 허용되고 횟수가 1이 된다', () => {
    const r = 제한검사(undefined, 오늘);
    expect(r.허용).toBe(true);
    if (r.허용) expect(r.다음).toEqual({ 날짜: '2026-11-09', 횟수: 1 });
  });

  it('상한에 닿으면 막고 한국어로 안내한다', () => {
    const r = 제한검사({ 날짜: '2026-11-09', 횟수: 하루호출상한 }, 오늘);
    expect(r.허용).toBe(false);
    if (!r.허용) {
      expect(r.사유).toContain(`${하루호출상한}회`);
      expect(r.사유).toContain('미리 준비된 질문은 계속');
    }
  });

  it('날짜가 바뀌면 다시 0부터 센다', () => {
    const r = 제한검사({ 날짜: '2026-11-08', 횟수: 하루호출상한 }, 오늘);
    expect(r.허용).toBe(true);
    if (r.허용) expect(r.다음.횟수).toBe(1);
  });

  it('날짜 키는 한국 시간 기준이다', () => {
    // UTC 2026-11-08 20:00 = KST 2026-11-09 05:00
    expect(오늘키(new Date('2026-11-08T20:00:00Z'))).toBe('2026-11-09');
  });

  it('질문 길이 상한이 정해져 있다', () => {
    expect(질문길이상한).toBe(500);
  });
});
