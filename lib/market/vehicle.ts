/**
 * 자동차 시세 조회 — provider 구조.
 *
 * 자동차365(국토교통부 자동차민원 대국민포털)는 중고차 시세와 평균매매가를
 * **열람용 참고정보**로 제공하고 일부 자료는 열람 외 제공을 제한한다.
 * 따라서 허가되지 않은 HTML 크롤링, 브라우저 자동화, 비공개 API 역공학은
 * 구현하지 않는다. 지금 동작하는 것은 `manual` provider 하나다.
 *
 * 사용 허가를 받은 API 가 생기면 `VehicleMarketProvider` 를 구현한 파일을
 * 하나 더 두고 `VEHICLE_MARKET_PROVIDER` 환경변수로 고르면 된다 —
 * 화면(`components/portal/GoalPicker.tsx`)은 그대로 쓴다.
 */

export const 자동차365 = {
  중고차시세: 'https://www.car365.go.kr/ccpt/schdcar/mkprc/schdMkprcView.do',
  평균매매가: 'https://www.car365.go.kr/ccpt/schdcar/avrg/schdAvrgTrddView.do?_menuId=M630102000&moblYn=Y',
  이름: '자동차365 (국토교통부 자동차민원 대국민포털)',
  안내: '자동차365는 시세를 참고용으로만 안내합니다. 기관별 차이가 있고 거래 실적이 없는 차종은 시세가 나오지 않을 수 있습니다.',
} as const;

export type VehicleKind = '신차' | '중고차';

export type VehicleSearchInput = {
  구분: VehicleKind;
  제조사: string;
  대표차명: string;
  모델: string;
  연식: number | null;
  /** 사용자가 직접 적은 예상 가격 (원). manual provider 가 그대로 돌려준다. */
  예상가격: number | null;
};

export type VehiclePriceQuote = {
  /** 원 단위 */
  금액: number;
  구분: VehicleKind;
  /** 화면에 그대로 보여줄 설명 */
  라벨: string;
};

export type VehicleMarketResult = {
  provider: string;
  /** 사용자가 적용할 수 있는 금액 후보. manual 은 0~1건이다. */
  시세: VehiclePriceQuote[];
  /** 조회 기준시각 (ISO) */
  조회시각: string;
  /** 출처 표기 */
  출처: string;
  /** 참고용임을 알리는 문구 */
  안내: string[];
  /** 공식 조회 화면 링크 — 새 탭으로 연다 */
  링크: { 라벨: string; url: string }[];
  /** 실시간 조회가 아니라는 표시 */
  수동: boolean;
};

export interface VehicleMarketProvider {
  readonly name: string;
  search(input: VehicleSearchInput): Promise<VehicleMarketResult>;
}

// ---------------------------------------------------------------------------
// 입력 검증
// ---------------------------------------------------------------------------

export type 차량검증 = { ok: true; 입력: VehicleSearchInput } | { ok: false; 메시지: string };

export function 차량조건검증(raw: Record<string, string | undefined>): 차량검증 {
  const 구분 = (raw.구분 ?? raw.kind ?? '중고차').trim();
  if (구분 !== '신차' && 구분 !== '중고차') {
    return { ok: false, 메시지: '구분은 신차 또는 중고차로 선택해 주세요.' };
  }

  const 글자 = (키: string, 대체: string, 이름: string): string | null => {
    const v = (raw[키] ?? raw[대체] ?? '').trim();
    if (v.length > 60) return null;
    void 이름;
    return v;
  };
  const 제조사 = 글자('제조사', 'maker', '제조사');
  const 대표차명 = 글자('대표차명', 'model', '대표차명');
  const 모델 = 글자('모델', 'trim', '모델');
  if (제조사 === null || 대표차명 === null || 모델 === null) {
    return { ok: false, 메시지: '제조사·대표차명·모델은 60자 이내로 입력해 주세요.' };
  }

  const 연식원본 = (raw.연식 ?? raw.year ?? '').trim();
  let 연식: number | null = null;
  if (연식원본 !== '') {
    const n = Number(연식원본);
    if (!Number.isInteger(n) || n < 1990 || n > 2040) {
      return { ok: false, 메시지: '연식은 1990~2040 사이 연도로 입력해 주세요.' };
    }
    연식 = n;
  }

  const 가격원본 = (raw.예상가격 ?? raw.price ?? '').trim();
  let 예상가격: number | null = null;
  if (가격원본 !== '') {
    const n = Number(가격원본);
    if (!Number.isFinite(n) || n <= 0 || n > 10_000_000_000) {
      return { ok: false, 메시지: '예상 가격은 0보다 크고 100억 원 이하인 금액으로 입력해 주세요.' };
    }
    예상가격 = Math.round(n);
  }

  return { ok: true, 입력: { 구분, 제조사, 대표차명, 모델, 연식, 예상가격 } };
}

// ---------------------------------------------------------------------------
// manual provider — 항상 동작한다
// ---------------------------------------------------------------------------

function 차량라벨(input: VehicleSearchInput): string {
  const parts = [input.구분, input.제조사, input.대표차명, input.모델, input.연식 === null ? '' : `${input.연식}년식`]
    .map(s => s.trim())
    .filter(Boolean);
  return parts.join(' · ');
}

export const manualProvider: VehicleMarketProvider = {
  name: 'manual',
  async search(input) {
    const 중고 = input.구분 === '중고차';
    return {
      provider: 'manual',
      시세: input.예상가격 === null
        ? []
        : [{ 금액: input.예상가격, 구분: input.구분, 라벨: `직접 입력 — ${차량라벨(input) || input.구분}` }],
      조회시각: new Date().toISOString(),
      출처: '사용자 직접 입력',
      안내: [
        '실시간 시세 연동은 아직 없습니다. 아래 자동차365 공식 조회 화면에서 확인한 금액을 직접 입력해 주세요.',
        중고
          ? '중고차 가격은 주행거리·사고 이력·옵션·지역에 따라 달라지는 참고값입니다. 같은 차종도 거래마다 차이가 큽니다.'
          : '신차 가격은 트림·옵션·할인 조건에 따라 달라집니다. 등록비·보험료는 포함되지 않습니다.',
        자동차365.안내,
        '이 금액은 목표 기록용이며 아직 현금흐름 계산에 반영하지 않습니다.',
      ],
      링크: 중고
        ? [
            { 라벨: '자동차365에서 중고차 시세 확인', url: 자동차365.중고차시세 },
            { 라벨: '자동차365 평균매매가 조회', url: 자동차365.평균매매가 },
          ]
        : [{ 라벨: '자동차365 평균매매가 조회', url: 자동차365.평균매매가 }],
      수동: true,
    };
  },
};

// ---------------------------------------------------------------------------
// provider 선택
// ---------------------------------------------------------------------------

const providers: Record<string, VehicleMarketProvider> = {
  manual: manualProvider,
};

/** 등록된 provider 이름 목록 */
export function providerNames(): string[] {
  return Object.keys(providers);
}

/**
 * 환경변수로 provider 를 고른다. 모르는 이름이면 manual 로 떨어진다 —
 * 설정 오타 때문에 화면이 멈추지 않게 한다.
 */
export function selectProvider(name: string | undefined = process.env.VEHICLE_MARKET_PROVIDER): VehicleMarketProvider {
  const 키 = (name ?? '').trim();
  return providers[키] ?? manualProvider;
}
