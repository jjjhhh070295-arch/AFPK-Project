/**
 * 시세 조회용 수명 있는 캐시와 장애 대비 폴백 정책.
 *
 * 쓰는 곳 세 군데
 *   1. **월별 응답 캐시** — 단계적 확장 검색이 단계마다 API 를 다시 부르지 않게 한다.
 *      같은 (시군구, 계약월) 응답을 한 번만 받아 모든 단계가 재사용한다.
 *   2. **가격지수 캐시** — 월 단위 통계라 길게 둔다.
 *   3. **마지막 성공 결과(폴백)** — API 가 실패하면 직전 성공 응답을 조회 시각과 함께
 *      보여 준다. 화면에는 반드시 「N시간 전 결과」임을 알린다.
 *
 * 서버 메모리에만 둔다. 인스턴스가 재시작하거나 Vercel 람다가 새로 뜨면 비어 있고,
 * 그때는 그냥 다시 받으면 된다 — 캐시가 없어도 동작은 같다.
 */

export const 캐시수명 = {
  /** 실거래 월별 응답 — 신고가 하루 단위로 들어오므로 10분 */
  월: 10 * 60 * 1000,
  /** 가격지수 — 월 단위 통계 */
  지수: 6 * 60 * 60 * 1000,
  /** 마지막 성공 결과 — 장애가 하루를 넘기면 수동 입력으로 안내한다 */
  폴백: 24 * 60 * 60 * 1000,
} as const;

/** 수명이 남아 있는지 */
export function 유효한가(만료: number, 지금: number = Date.now()): boolean {
  return 만료 > 지금;
}

/** 수명 있는 메모리 캐시. 만료된 항목은 꺼낼 때 버린다. */
export class TTL캐시<T> {
  private 저장 = new Map<string, { 값: T; 만료: number }>();

  constructor(private 수명: number) {}

  get(키: string, 지금: number = Date.now()): T | undefined {
    const 항목 = this.저장.get(키);
    if (!항목) return undefined;
    if (!유효한가(항목.만료, 지금)) {
      this.저장.delete(키);
      return undefined;
    }
    return 항목.값;
  }

  set(키: string, 값: T, 지금: number = Date.now()): void {
    this.저장.set(키, { 값, 만료: 지금 + this.수명 });
  }

  get size(): number {
    return this.저장.size;
  }
}

// ---------------------------------------------------------------------------
// 폴백 (마지막 성공 결과)
// ---------------------------------------------------------------------------

export type 폴백항목<T> = { 본문: T; 조회시각: number };

/** 사람이 읽는 경과 시간 */
export function 경과표기(밀리초: number): string {
  if (밀리초 < 0) return '방금';
  const 분 = Math.round(밀리초 / 60_000);
  if (분 < 1) return '방금';
  if (분 < 60) return `${분}분 전`;
  const 시간 = Math.round(분 / 60);
  if (시간 < 24) return `${시간}시간 전`;
  return `${Math.round(시간 / 24)}일 전`;
}

/** 폴백 결과임을 알리는 문구. 최신이 아니라는 사실을 반드시 담는다. */
export function 폴백안내(경과: string): string {
  return `실거래가 조회에 실패해 ${경과} 받아 둔 결과를 보여줍니다. 최신 자료가 아닐 수 있습니다.`;
}

/** 폴백을 쓸 수 있는지 — 수명이 지났으면 쓰지 않고 수동 입력으로 안내한다. */
export function 폴백쓸수있나<T>(
  항목: 폴백항목<T> | undefined,
  지금: number = Date.now(),
  수명: number = 캐시수명.폴백,
): boolean {
  if (!항목) return false;
  return 유효한가(항목.조회시각 + 수명, 지금);
}

/** 폴백 응답에 덧붙이는 메타. 화면이 이걸 보고 안내를 띄운다. */
export type 폴백메타 = { 사용: true; 조회시각: string; 경과: string; 안내: string };

export function 폴백메타만들기<T>(항목: 폴백항목<T>, 지금: number = Date.now()): 폴백메타 {
  const 경과 = 경과표기(지금 - 항목.조회시각);
  return {
    사용: true,
    조회시각: new Date(항목.조회시각).toISOString(),
    경과,
    안내: 폴백안내(경과),
  };
}
