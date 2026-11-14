/**
 * Gemini 호출 — 「직접 질문하기」의 서버 쪽 클라이언트.
 *
 * SDK 를 넣지 않고 REST 로 부른다. 의존성을 늘리지 않으려는 선택이다
 * (CLAUDE.md: 새 의존성은 꼭 필요할 때만).
 *
 * ---------------------------------------------------------------------------
 * 공식 문서 확인 (2026-11-09)
 * ---------------------------------------------------------------------------
 * `ai.google.dev/gemini-api/docs/*` 는 모두 `aistudio.google.com/docs/*` 로
 * 301 리다이렉트되고, 그 문서는 **Interactions API** 를 설명한다.
 * 예전 `models/<id>:generateContent` 는 이 문서들에 더 나오지 않는다.
 *
 * - 엔드포인트: `POST https://generativelanguage.googleapis.com/v1beta/interactions`
 *   (모델은 URL 이 아니라 **본문의 `model`** 로 넘긴다)
 * - 인증: 헤더 **`x-goog-api-key`**. 쿼리 파라미터 형태는 문서에 없다.
 * - 모든 REST 예시가 헤더 **`Api-Revision: 2026-05-20`** 을 함께 보낸다.
 * - 본문: `{ model, input, system_instruction, generation_config }`
 *   - `input` 은 문자열 또는 단계 객체 배열
 *   - `system_instruction` 은 **최상위 문자열** (중첩 `{parts:[...]}` 형태가 아니다)
 *   - `generation_config` 에 `max_output_tokens`, `thinking_level`
 * - 응답: `Interaction` 객체 — `id`·`status`·`usage`·`steps`·`model`.
 *   본문 텍스트는 `steps` 의 `type: "model_output"` 단계의
 *   `content[0].text` 다. `candidates[...]` 는 이 문서에 없다.
 * - **`temperature`·`top_p`·`top_k` 를 보내지 않는다.** 문서에 「Gemini 3.6+ 는 이
 *   값을 무시하고 deprecation 경고 헤더를 돌려준다」고 적혀 있다.
 * - 모델: `gemini-3.6-flash` 가 **Stable** 배지다. `gemini-3.8-flash` 는 「New」로
 *   문서 예시의 기본값이지만 stable 표시가 없다. 2.5 계열은 **deprecated** 이고
 *   2026-12-01 부터 자동 라우팅된다. → 기본값은 **`gemini-3.6-flash`**(Stable)로 두고
 *   환경변수로 바꿀 수 있게 한다.
 * - 차단·필터 응답 필드(`promptFeedback`·`blockReason` 등)는 **문서에 없다.**
 *   그래서 그런 필드를 기대하지 않고, 텍스트를 못 꺼내면 오류로 다룬다.
 * - 무료 등급 한도(RPM/RPD)는 문서에 **숫자가 없다.** 「보장되지 않는다」고만 적혀 있다.
 *   그래서 우리 쪽에서 자체 호출 제한을 둔다.
 *
 * 자세한 기록과 약관 요약은 docs/VERIFICATION.md 15절, README 「직접 질문하기」.
 *
 * 인증키는 이 파일에서 환경변수로만 읽고 응답·로그·클라이언트에 내보내지 않는다.
 */

export const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
/** 문서의 모든 REST 예시가 함께 보내는 헤더 */
export const GEMINI_API_REVISION = '2026-05-20';
/** Stable 배지가 붙은 모델 */
export const GEMINI_기본모델 = 'gemini-3.6-flash';

export const GEMINI_ENV = {
  인증키: 'GEMINI_API_KEY',
  모델: 'GEMINI_MODEL',
} as const;

export const GEMINI_DOCS = {
  시작하기: 'https://aistudio.google.com/docs/get-started',
  모델목록: 'https://aistudio.google.com/docs/models',
  약관: 'https://aistudio.google.com/docs/terms',
  한도: 'https://aistudio.google.com/docs/rate-limits',
} as const;

export type Gemini설정 = { 인증키: string; 모델: string };

export type 설정상태 =
  | { 사용가능: true; 설정: Gemini설정 }
  | { 사용가능: false; 사유: string };

/** 환경변수에서 설정을 읽는다. 키가 없으면 기능을 끈다. */
export function gemini설정읽기(env: Record<string, string | undefined> = process.env): 설정상태 {
  const 인증키 = (env[GEMINI_ENV.인증키] ?? '').trim();
  if (인증키 === '') {
    return {
      사용가능: false,
      // 어떤 환경변수가 필요한지는 .env.example 과 docs/VERIFICATION.md 15 에 있다.
      사유: '「직접 질문하기」는 아직 준비 중입니다. 아래 미리 준비된 질문은 그대로 쓸 수 있어요.',
    };
  }
  return {
    사용가능: true,
    설정: { 인증키, 모델: (env[GEMINI_ENV.모델] ?? '').trim() || GEMINI_기본모델 },
  };
}

// ---------------------------------------------------------------------------
// 시스템 지시 — 고정한다
// ---------------------------------------------------------------------------

/**
 * 시스템 지시. 상담 원칙(CLAUDE.md)과 같은 선을 긋는다.
 * 화면·테스트가 같은 문장을 쓰도록 상수로 둔다.
 */
export const 시스템지시 = [
  '당신은 한국의 재무설계 상담을 돕는 보조 도구입니다. 아래 원칙을 반드시 지키세요.',
  '',
  '1. 제공된 JSON 컨텍스트의 수치만 인용하세요. 새로 계산하거나 추정하지 마세요.',
  '   컨텍스트에 없는 금액·비율·연도를 답변에 쓰면 안 됩니다.',
  '2. 금융상품 가입을 권유하지 마세요. 특정 상품명·종목명·티커를 말하지 마세요.',
  '3. 대출 승인 가능·불가를 판정하지 마세요. 승인 여부는 금융기관 심사 사항입니다.',
  '4. 세무 대행을 하지 마세요. 세금은 일반적인 제도 설명까지만 하고 세무사 상담을 권하세요.',
  '5. 모르면 모른다고 답하세요. 컨텍스트에 없는 것은 "제공된 자료로는 알 수 없습니다"라고 답하세요.',
  '6. 한국어 존댓말로 답하세요.',
  '7. 답변에 쓴 근거 수치를 문장 안에 함께 적으세요.',
  '8. 답변은 4문단 이내로 간결하게 쓰세요.',
].join('\n');

/** 금지 주제로 걸러낼 질문 — 서버에서 미리 막는다. */
export const 금지주제: { 패턴: RegExp; 안내: string }[] = [
  {
    패턴: /(어떤|무슨|추천).{0,10}(펀드|ETF|주식|종목|상품).{0,6}(사|살|매수|가입|추천|좋)/,
    안내: '특정 금융상품이나 종목 추천은 이 상담의 범위가 아닙니다. 자산군과 상품 유형까지만 다룹니다.',
  },
  {
    패턴: /(대출).{0,12}(승인|될까요|가능한가요|나올까요|해줄까요)/,
    안내: '대출 승인 여부는 금융기관 심사 사항이라 판정해 드릴 수 없습니다. 화면의 금액은 규정 기반 조달 시나리오 가정입니다.',
  },
  {
    // 「증여세 신고 대신 해주세요」처럼 세목 이름이 붙은 경우까지 잡는다.
    패턴: /(절세|세금|증여세|양도세|종합소득세|취득세).{0,12}(해주|대신|신고|줄여주|대행)/,
    안내: '세무 대행은 이 상담의 범위가 아닙니다. 제도 설명까지만 도와드리고, 신고는 세무사와 상담해 주세요.',
  },
];

export function 금지주제검사(질문: string): string | null {
  const q = (질문 ?? '').replace(/\s+/g, '');
  for (const { 패턴, 안내 } of 금지주제) {
    if (패턴.test(q) || 패턴.test(질문)) return 안내;
  }
  return null;
}

// ---------------------------------------------------------------------------
// 요청·응답
// ---------------------------------------------------------------------------

export const 질문길이상한 = 500;
export const 출력토큰상한 = 1200;

export type 요청본문 = {
  model: string;
  input: string;
  system_instruction: string;
  generation_config: { max_output_tokens: number; thinking_level: string };
};

/**
 * 요청 본문을 만든다. `temperature` 등 샘플링 파라미터는 **넣지 않는다**
 * (문서: Gemini 3.6+ 는 무시하고 deprecation 경고를 돌려준다).
 */
export function 요청만들기(설정: Gemini설정, 질문: string, 컨텍스트: unknown): 요청본문 {
  return {
    model: 설정.모델,
    input: [
      '다음은 이 고객의 재무설계 계산 결과입니다(JSON). 이 안의 수치만 인용하세요.',
      '```json',
      JSON.stringify(컨텍스트, null, 2),
      '```',
      '',
      `고객 질문: ${질문}`,
    ].join('\n'),
    system_instruction: 시스템지시,
    generation_config: { max_output_tokens: 출력토큰상한, thinking_level: 'low' },
  };
}

export function 요청헤더(설정: Gemini설정): Record<string, string> {
  return {
    'x-goog-api-key': 설정.인증키,
    'Api-Revision': GEMINI_API_REVISION,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

export type 응답파싱결과 =
  | { ok: true; 본문: string; 토큰: number | null }
  | { ok: false; 사유: string };

/**
 * `Interaction` 응답에서 본문 텍스트를 꺼낸다.
 *
 * 문서가 설명하는 모양만 믿는다: `steps[]` 가운데 `type: "model_output"` 의
 * `content[]` 에서 `type: "text"` 인 조각의 `text` 를 잇는다.
 * 차단·필터 필드는 문서에 없으므로 기대하지 않고, 텍스트가 없으면 오류로 다룬다.
 */
export function 응답파싱(body: unknown): 응답파싱결과 {
  if (!body || typeof body !== 'object') return { ok: false, 사유: 'AI 응답을 읽을 수 없습니다.' };
  const r = body as Record<string, unknown>;

  // 오류 응답 (Google API 공통 형태)
  const error = r.error as Record<string, unknown> | undefined;
  if (error && typeof error === 'object') {
    const 메시지 = typeof error.message === 'string' ? error.message : '';
    const 코드 = typeof error.status === 'string' ? error.status : String(error.code ?? '');
    return { ok: false, 사유: `AI 서비스가 오류로 응답했습니다${코드 ? ` (${코드})` : ''}.${메시지 ? ` ${메시지}` : ''}` };
  }

  const steps = r.steps;
  if (!Array.isArray(steps)) return { ok: false, 사유: 'AI 응답에 답변 단계가 없습니다.' };

  const 조각: string[] = [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as Record<string, unknown>;
    if (s.type !== 'model_output') continue;
    const content = s.content;
    if (typeof content === 'string') { 조각.push(content); continue; }
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (!part || typeof part !== 'object') continue;
      const p = part as Record<string, unknown>;
      if (p.type === 'text' && typeof p.text === 'string') 조각.push(p.text);
    }
  }

  const 본문 = 조각.join('\n').trim();
  if (본문 === '') {
    const status = typeof r.status === 'string' ? r.status : '';
    return {
      ok: false,
      사유: `AI 가 답변을 만들지 못했습니다${status ? ` (상태 ${status})` : ''}. 질문을 조금 바꿔 다시 물어봐 주세요.`,
    };
  }

  const usage = r.usage as Record<string, unknown> | undefined;
  const 토큰 = usage && typeof usage.total_tokens === 'number' ? usage.total_tokens : null;
  return { ok: true, 본문, 토큰 };
}

// ---------------------------------------------------------------------------
// 호출 제한 (사용자별 하루)
// ---------------------------------------------------------------------------

export const 하루호출상한 = 30;

/** 'YYYY-MM-DD' (한국 시간 기준) */
export function 오늘키(now: Date = new Date()): string {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

export type 사용량 = { 날짜: string; 횟수: number };

/**
 * 호출 제한 판정 — 순수 함수. 저장은 호출한 쪽이 한다
 * (지금은 서버 메모리, 4단계에서 DB `advisor_usage` 로 옮길 수 있다).
 */
export function 제한검사(
  이전: 사용량 | undefined,
  now: Date = new Date(),
  상한: number = 하루호출상한,
): { 허용: true; 다음: 사용량 } | { 허용: false; 사유: string } {
  const 날짜 = 오늘키(now);
  const 횟수 = 이전 && 이전.날짜 === 날짜 ? 이전.횟수 : 0;
  if (횟수 >= 상한) {
    return {
      허용: false,
      사유: `오늘 직접 질문하기를 ${상한}회 모두 쓰셨습니다. 내일 다시 물어봐 주세요. 미리 준비된 질문은 계속 쓸 수 있어요.`,
    };
  }
  return { 허용: true, 다음: { 날짜, 횟수: 횟수 + 1 } };
}
