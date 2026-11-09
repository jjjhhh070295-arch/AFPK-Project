/**
 * 분양가 조회 — **provider 구조만** 둔다.
 *
 * 신축·분양 예정 단지는 실거래가 자료가 없다. 이때는 분양가를 봐야 하는데,
 * 지금 쓸 수 있는 공개 API 를 확정하지 못했다. 그래서 자동차 시세
 * (`lib/market/vehicle.ts`)와 같은 방식으로 **인터페이스와 수동 입력만** 만들어 두고,
 * 허가받은 API 가 생기면 provider 하나를 더하면 화면은 그대로 쓸 수 있게 한다.
 *
 * 공식 확인 경로 (화면에서 새 탭으로 연다)
 *   - 청약홈 (한국부동산원) — 분양 정보·입주자 모집공고
 *   - 국토교통부 실거래가 공개시스템 — 실거래 직접 조회
 *
 * 크롤링·브라우저 자동화·비공개 API 역공학은 구현하지 않는다.
 */

/** 공식 확인 사이트 — 거래가 없을 때 화면에서 안내한다. */
export const 공식링크 = {
  실거래가공개시스템: {
    이름: '국토교통부 실거래가 공개시스템',
    url: 'https://rt.molit.go.kr/',
    설명: '아파트·오피스텔 등의 신고된 실거래가를 직접 조회합니다.',
  },
  청약홈: {
    이름: '청약홈 (한국부동산원)',
    url: 'https://www.applyhome.co.kr/',
    설명: '분양 일정과 입주자 모집공고의 분양가를 확인합니다.',
  },
} as const;

export type 분양가조건 = {
  /** 법정동코드 앞 5자리 */
  지역코드: string;
  단지?: string;
  /** 전용면적 ㎡ */
  전용면적?: number;
};

export type 분양가 = {
  단지: string;
  지역: string;
  전용면적: number | null;
  /** 원 단위 */
  분양가: number;
  공고일: string;
  출처: string;
  /** 1차 출처로 확인하지 못한 값인지 */
  확인필요: boolean;
};

export type 분양가결과 = {
  provider: string;
  항목: 분양가[];
  안내: string;
  조회시각: string;
};

export type PresaleProvider = {
  name: string;
  /** 자동 조회가 되는 provider 인지 — manual 은 false */
  자동: boolean;
  search(조건: 분양가조건): Promise<분양가결과>;
};

/**
 * 수동 입력 provider. 항상 동작하고 네트워크를 타지 않는다.
 * 사용자가 공식 사이트에서 확인한 금액을 직접 넣는 흐름을 전제로 한다.
 */
export const manualProvider: PresaleProvider = {
  name: 'manual',
  자동: false,
  async search(): Promise<분양가결과> {
    return {
      provider: 'manual',
      항목: [],
      안내:
        '분양가 자동 조회는 아직 연결되지 않았습니다. ' +
        `${공식링크.청약홈.이름}에서 입주자 모집공고의 분양가를 확인한 뒤 금액을 직접 입력해 주세요.`,
      조회시각: new Date().toISOString(),
    };
  },
};

const providers: Record<string, PresaleProvider> = { manual: manualProvider };

export const PRESALE_ENV = 'PRESALE_MARKET_PROVIDER';

/**
 * 환경변수로 provider 를 고른다. 모르는 이름이면 manual 로 떨어진다 —
 * 설정 오타 때문에 화면이 죽지 않게 한다.
 */
export function selectPresaleProvider(env: Record<string, string | undefined> = process.env): PresaleProvider {
  const 이름 = (env[PRESALE_ENV] ?? '').trim();
  return providers[이름] ?? manualProvider;
}

/** 등록된 provider 이름들 — 문서·테스트가 쓴다. */
export function presaleProviderNames(): string[] {
  return Object.keys(providers);
}
