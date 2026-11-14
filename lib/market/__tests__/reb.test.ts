/**
 * 시점 보정(한국부동산원 R-ONE 아파트 매매가격지수) 테스트.
 *
 * 네트워크를 타지 않는다 — 공식 개발가이드에 적힌 응답 모양을 fixture 로 만들어 쓴다.
 * 통계표 코드(`STATBL_ID`)와 지수 항목(`ITM_ID`)은 공식 문서에서 확인하지 못해
 * 환경변수로 받는다. 그 설정이 없을 때 **보정을 생략하고 경고를 내는지**도 함께 지킨다.
 */

import { describe, expect, it } from 'vitest';

import {
  REB_ENV,
  REB_FIELDS,
  REB_PARAMS,
  REB_검증된,
  분류목록파싱,
  분류찾기,
  개월차,
  거래월,
  보정생략,
  보정생략문구,
  시점보정,
  시점파싱,
  지수설정읽기,
  지수URL,
  지수응답파싱,
} from '../reb';

// ---------------------------------------------------------------------------
// fixture — 개발가이드에 적힌 모양 (SttsApiTblData[0].head, [1].row)
// ---------------------------------------------------------------------------

function 지수응답(행들: { 시점: string; 값: number }[]) {
  return {
    SttsApiTblData: [
      { head: [{ list_total_count: 행들.length }] },
      {
        row: 행들.map(r => ({
          [REB_FIELDS.분류명]: '송파구',
          [REB_FIELDS.분류전체명]: '서울>송파구',
          [REB_FIELDS.항목명]: '매매가격지수',
          [REB_FIELDS.값]: String(r.값),
          [REB_FIELDS.단위]: '2021.06=100',
          [REB_FIELDS.시점설명]: r.시점,
        })),
      },
    ],
  };
}

const 지수들 = 지수응답파싱(
  지수응답([
    { 시점: '2024년 5월', 값: 90 },
    { 시점: '2025년 11월', 값: 95 },
    { 시점: '2026년 11월', 값: 100 },
  ]),
);

const 유효지수 = 지수들.ok ? 지수들.지수들 : [];

// ---------------------------------------------------------------------------
// 설정
// ---------------------------------------------------------------------------

describe('지수 설정 읽기', () => {
  it('인증키가 없으면 보정을 끄고 키가 필요하다고 알린다', () => {
    const r = 지수설정읽기({});
    expect(r.사용가능).toBe(false);
    if (!r.사용가능) {
      // 화면에 보이는 사유다 — 설정 이름을 쓰지 않고 무엇이 되는지 알려준다
      expect(r.사유).not.toContain(REB_ENV.인증키);
      expect(r.사유).not.toMatch(/인증\s?키|환경\s?변수/);
      expect(r.사유).toContain('실거래 원값');
    }
  });

  it('빈 문자열·공백도 없는 것으로 본다', () => {
    expect(지수설정읽기({ [REB_ENV.인증키]: '' }).사용가능).toBe(false);
    expect(지수설정읽기({ [REB_ENV.인증키]: '   ' }).사용가능).toBe(false);
  });

  it('인증키만 있으면 확인된 통계표·항목 기본값으로 동작한다', () => {
    const r = 지수설정읽기({ [REB_ENV.인증키]: 'k'.repeat(20) });
    expect(r.사용가능).toBe(true);
    if (r.사용가능) {
      // 2026-11-09 실제 응답으로 확인한 값 (VERIFICATION 11.5)
      expect(r.설정.통계표).toBe('A_2024_00045');
      expect(r.설정.항목).toBe('100001');
    }
  });

  it('환경변수로 통계표·항목을 덮어쓸 수 있다 — 통계표 개편 대비', () => {
    const r = 지수설정읽기({
      [REB_ENV.인증키]: 'k'.repeat(20),
      [REB_ENV.통계표]: 'A_9999_00001',
      [REB_ENV.항목]: '200002',
    });
    expect(r.사용가능).toBe(true);
    if (r.사용가능) {
      expect(r.설정.통계표).toBe('A_9999_00001');
      expect(r.설정.항목).toBe('200002');
    }
  });

  it('확인된 기본값을 상수로 고정한다', () => {
    expect(REB_검증된.통계표).toBe('A_2024_00045');
    expect(REB_검증된.통계표명).toContain('매매가격지수');
    expect(REB_검증된.항목).toBe('100001');
    expect(REB_검증된.항목명).toBe('지수');
  });
});

describe('지수 조회 URL — 문서에 적힌 파라미터명만 쓴다', () => {
  const url = new URL(지수URL({ 인증키: 'SECRET', 통계표: 'A_1', 항목: '100001' }, '202401', '202611', '530039'));

  it('개발가이드의 파라미터명을 쓴다', () => {
    expect(url.pathname).toContain('SttsApiTblData.do');
    expect(url.searchParams.get(REB_PARAMS.통계표)).toBe('A_1');
    expect(url.searchParams.get(REB_PARAMS.수록주기)).toBe('MM');
    expect(url.searchParams.get(REB_PARAMS.항목)).toBe('100001');
    expect(url.searchParams.get(REB_PARAMS.분류)).toBe('530039');
    expect(url.searchParams.get(REB_PARAMS.응답형식)).toBe('json');
    // 월 주기 통계표는 YYYYMM 이어야 한다 — 연도만 넣으면 INFO-200 이 온다 (실제 확인)
    expect(url.searchParams.get(REB_PARAMS.시작시점)).toBe('202401');
    expect(url.searchParams.get(REB_PARAMS.종료시점)).toBe('202611');
  });

  it('인증키는 KEY 파라미터로 들어간다', () => {
    expect(REB_PARAMS.인증키).toBe('KEY');
    expect(url.searchParams.get('KEY')).toBe('SECRET');
  });

  it('분류를 안 주면 넣지 않는다 — 분류 목록을 받으려는 호출이다', () => {
    const u = new URL(지수URL({ 인증키: 'x', 통계표: 'A_1', 항목: '1' }, '202601', '202611'));
    expect(u.searchParams.has(REB_PARAMS.분류)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 응답 파싱
// ---------------------------------------------------------------------------

describe('지수 응답 파싱', () => {
  it('문서에 적힌 모양에서 월별 지수를 읽는다', () => {
    expect(지수들.ok).toBe(true);
    if (지수들.ok) {
      expect(지수들.지수들).toHaveLength(3);
      expect(지수들.지수들[0]).toMatchObject({ 월: '202405', 지수: 90, 항목명: '매매가격지수' });
      expect(지수들.지수들[0]!.항목명).toBe('매매가격지수');
    }
  });

  it('RESULT 가 오면 오류로 본다 (문서에 CODE 는 없다)', () => {
    const r = 지수응답파싱({ RESULT: { MESSAGE: '해당하는 데이터가 없습니다.' } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.사유).toContain('해당하는 데이터가 없습니다');
  });

  it('모양이 다르면 던지지 않고 사유를 돌려준다', () => {
    for (const bad of [null, undefined, 42, 'text', {}, { SttsApiTblData: {} }]) {
      const r = 지수응답파싱(bad);
      expect(r.ok).toBe(false);
    }
  });

  it('값이 없거나 0 이하인 행은 버린다 — 0 으로 나누지 않게', () => {
    const r = 지수응답파싱(지수응답([{ 시점: '2026년 1월', 값: 0 }, { 시점: '2026년 2월', 값: 100 }]));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.지수들).toHaveLength(1);
      expect(r.지수들[0]!.월).toBe('202602');
    }
  });

  it('쓸 수 있는 값이 하나도 없으면 오류', () => {
    const r = 지수응답파싱(지수응답([{ 시점: '알 수 없음', 값: 100 }]));
    expect(r.ok).toBe(false);
  });
});

describe('시점 문자열 파싱', () => {
  it('문서 예시 형식을 읽는다', () => {
    expect(시점파싱('2025년 1월')).toBe('202501');
    expect(시점파싱('2025년 12월')).toBe('202512');
  });

  it('구분자·붙여쓴 형식도 읽는다', () => {
    expect(시점파싱('2025.01')).toBe('202501');
    expect(시점파싱('2025-1')).toBe('202501');
    expect(시점파싱('202501')).toBe('202501');
  });

  it('못 읽으면 null — 보조값이 있으면 그것도 같은 규칙으로 본다', () => {
    expect(시점파싱('알 수 없음')).toBeNull();
    expect(시점파싱('', '202503')).toBe('202503');
    expect(시점파싱('알 수 없음', '엉뚱한 값')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 보정 계산
// ---------------------------------------------------------------------------

describe('시점 보정 계산', () => {
  it('거래가 × (기준월 지수 ÷ 거래월 지수)', () => {
    const r = 시점보정([{ 거래일: '2024-05-10', 거래금액: 900_000_000 }], 유효지수, '202611');
    expect(r.적용).toBe(true);
    if (r.적용) {
      // 900,000,000 × (100 ÷ 90) = 1,000,000,000
      expect(r.항목[0]!.보정금액).toBe(1_000_000_000);
      expect(r.항목[0]!.거래월지수).toBe(90);
      expect(r.항목[0]!.기준월지수).toBe(100);
      expect(r.기준월).toBe('202611');
      expect(r.통계표명).toContain('매매가격지수');
    }
  });

  it('원값과 보정값을 함께 들고 있다 — 화면에서 나란히 보여주려고', () => {
    const r = 시점보정([{ 거래일: '2024-05-10', 거래금액: 900_000_000 }], 유효지수, '202611');
    if (r.적용) {
      expect(r.항목[0]!.원금액).toBe(900_000_000);
      expect(r.항목[0]!.보정금액).not.toBe(r.항목[0]!.원금액);
    }
  });

  it('보정값들의 중간값을 낸다', () => {
    const r = 시점보정(
      [
        { 거래일: '2024-05-10', 거래금액: 900_000_000 },   // → 1,000,000,000
        { 거래일: '2025-11-10', 거래금액: 950_000_000 },   // → 1,000,000,000
        { 거래일: '2026-11-10', 거래금액: 1_200_000_000 }, // → 1,200,000,000
      ],
      유효지수,
      '202611',
    );
    if (r.적용) expect(r.보정중간값).toBe(1_000_000_000);
  });

  it('기준월 지수가 없으면 가장 최근 달로 내린다', () => {
    const r = 시점보정([{ 거래일: '2024-05-10', 거래금액: 900_000_000 }], 유효지수, '209912');
    expect(r.적용).toBe(true);
    if (r.적용) expect(r.기준월).toBe('202611');
  });

  it('거래월 지수가 없는 건은 미보정으로 센다', () => {
    const r = 시점보정(
      [
        { 거래일: '2024-05-10', 거래금액: 900_000_000 },
        { 거래일: '2020-01-10', 거래금액: 500_000_000 }, // 지수 없음
      ],
      유효지수,
      '202611',
    );
    expect(r.적용).toBe(true);
    if (r.적용) {
      expect(r.항목).toHaveLength(1);
      expect(r.미보정).toBe(1);
    }
  });

  it('지수가 없으면 보정하지 않는다', () => {
    const r = 시점보정([{ 거래일: '2024-05-10', 거래금액: 1 }], [], '202611');
    expect(r.적용).toBe(false);
  });

  it('거래가 없으면 보정하지 않는다', () => {
    expect(시점보정([], 유효지수, '202611').적용).toBe(false);
  });

  it('모든 거래의 달이 지수에 없으면 보정하지 않는다', () => {
    const r = 시점보정([{ 거래일: '2019-01-10', 거래금액: 1 }], 유효지수, '202611');
    expect(r.적용).toBe(false);
    if (!r.적용) expect(r.사유).toContain('가격지수가 없어');
  });
});

describe('보정 생략 경고 — 「N개월 전 거래, 시점 보정 안 됨」', () => {
  it('가장 최근 거래가 몇 개월 전인지 센다', () => {
    const r = 보정생략([{ 거래일: '2025-05-10' }, { 거래일: '2024-01-10' }], '202611', '키가 없습니다.');
    expect(r.적용).toBe(false);
    expect(r.최근거래개월).toBe(18);
  });

  it('문구에 경과 개월과 사유가 함께 들어간다', () => {
    const r = 보정생략([{ 거래일: '2025-05-10' }], '202611', `${REB_ENV.인증키} 환경변수가 필요합니다.`);
    const 문구 = 보정생략문구(r);
    expect(문구).toContain('18개월 전');
    expect(문구).toContain('시점 보정이 적용되지 않았습니다');
    expect(문구).toContain(REB_ENV.인증키);
  });

  it('거래가 없으면 개월 수 없이 사유만 알린다', () => {
    const r = 보정생략([], '202611', '보정할 거래가 없습니다.');
    expect(r.최근거래개월).toBeNull();
    expect(보정생략문구(r)).not.toContain('개월 전');
  });

  it('같은 달 거래면 0개월이고 경과 문구를 붙이지 않는다', () => {
    const r = 보정생략([{ 거래일: '2026-11-02' }], '202611', '최근 거래입니다.');
    expect(r.최근거래개월).toBe(0);
    expect(보정생략문구(r)).not.toContain('개월 전');
  });
});

describe('개월 차·거래월 계산', () => {
  it('연을 넘어가도 센다', () => {
    expect(개월차('202511', '202611')).toBe(12);
    expect(개월차('202412', '202601')).toBe(13);
    expect(개월차('202611', '202611')).toBe(0);
  });
  it('거래일에서 달을 뽑는다', () => {
    expect(거래월('2026-09-08')).toBe('202609');
    expect(거래월('2026-01-01')).toBe('202601');
  });
});

describe('분류(지역) 찾기 — 실제 응답의 계층 이름으로 맞춘다', () => {
  // 2026-11-09 A_2024_00045 응답에서 확인한 모양
  const 분류들 = [
    { 코드: '530039', 이름: '송파구', 전체이름: '서울>강남지역>동남권>송파구' },
    { 코드: '530011', 이름: '종로구', 전체이름: '서울>강북지역>도심권>종로구' },
    { 코드: '530045', 이름: '만안구', 전체이름: '경기>경부1권>안양시>만안구' },
    { 코드: '520119', 이름: '상당구', 전체이름: '충북>청주시>상당구' },
    { 코드: '530001', 이름: '중구', 전체이름: '서울>강북지역>도심권>중구' },
    { 코드: '540001', 이름: '중구', 전체이름: '부산>중구' },
    { 코드: '500007', 이름: '서울', 전체이름: '서울' },
  ];

  it('시군구 이름과 시도로 분류를 찾는다', () => {
    expect(분류찾기(분류들, '서울', '송파구')?.코드).toBe('530039');
    expect(분류찾기(분류들, '서울', '종로구')?.코드).toBe('530011');
  });

  it('같은 이름이 여러 시도에 있으면 시도로 가른다', () => {
    expect(분류찾기(분류들, '서울', '중구')?.코드).toBe('530001');
    expect(분류찾기(분류들, '부산', '중구')?.코드).toBe('540001');
  });

  it('「안양시 만안구」처럼 상위 시가 붙은 이름도 찾는다', () => {
    expect(분류찾기(분류들, '경기', '안양시 만안구')?.코드).toBe('530045');
  });

  it('상위 시가 다르면 찾지 않는다', () => {
    expect(분류찾기(분류들, '경기', '수원시 만안구')).toBeNull();
  });

  it('없는 지역은 null — 다른 지역 지수로 슬쩍 보정하지 않는다', () => {
    expect(분류찾기(분류들, '제주', '제주시')).toBeNull();
    expect(분류찾기(분류들, '서울', '없는구')).toBeNull();
  });

  it('빈 이름은 null', () => {
    expect(분류찾기(분류들, '서울', '')).toBeNull();
  });

  it('응답에서 분류 목록을 중복 없이 모은다', () => {
    const body = {
      SttsApiTblData: [
        { head: [{ list_total_count: 3 }] },
        {
          row: [
            { CLS_ID: 530039, CLS_NM: '송파구', CLS_FULLNM: '서울>강남지역>동남권>송파구', DTA_VAL: 100, WRTTIME_IDTFR_ID: '202611' },
            { CLS_ID: 530039, CLS_NM: '송파구', CLS_FULLNM: '서울>강남지역>동남권>송파구', DTA_VAL: 99, WRTTIME_IDTFR_ID: '202610' },
            { CLS_ID: 530011, CLS_NM: '종로구', CLS_FULLNM: '서울>강북지역>도심권>종로구', DTA_VAL: 98, WRTTIME_IDTFR_ID: '202611' },
          ],
        },
      ],
    };
    const 목록 = 분류목록파싱(body);
    expect(목록).toHaveLength(2);
    expect(목록.map(c => c.코드).sort()).toEqual(['530011', '530039']);
  });

  it('INFO-200(자료 없음)이면 빈 목록', () => {
    expect(분류목록파싱({ RESULT: { CODE: 'INFO-200', MESSAGE: '해당하는 데이터가 없습니다.' } })).toEqual([]);
  });
});

describe('RESULT 코드 — 실제 응답에서 확인', () => {
  it('INFO-200 은 「자료 없음」으로 따로 안내한다', () => {
    const r = 지수응답파싱({ RESULT: { CODE: 'INFO-200', MESSAGE: '해당하는 데이터가 없습니다.' } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.사유).toContain('해당 기간·지역의 가격지수가 없어');
  });

  it('시점은 WRTTIME_IDTFR_ID 를 먼저 본다', () => {
    const body = {
      SttsApiTblData: [
        { head: [{ list_total_count: 1 }] },
        { row: [{ WRTTIME_IDTFR_ID: '202503', WRTTIME_DESC: '2025년 3월', DTA_VAL: 97.5, CLS_ID: 530039, CLS_NM: '송파구', ITM_NM: '지수' }] },
      ],
    };
    const r = 지수응답파싱(body);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.지수들[0]!.월).toBe('202503');
  });

  it('숫자로 온 시점도 읽는다 (응답이 문자열·숫자를 섞어 준다)', () => {
    expect(시점파싱(202503)).toBe('202503');
  });
});

describe('샘플 모드 분간 — 인증키가 전달되지 않은 응답', () => {
  it('키 없이 부르면 포털이 오류 없이 몇 행만 준다 (2026-11-09 확인한 모양)', () => {
    // 실제로 키 없이 호출하면 row 5건, 분류 5종이 오고 RESULT 오류는 없다.
    // 그래서 「분류가 너무 적다」를 인증키 문제로 분간해야 한다.
    const 샘플 = {
      SttsApiTblData: [
        { head: [{ list_total_count: 6394 }] },
        {
          row: ['중부산권', '의창구', '경부1권', '전남', '전국'].map((이름, i) => ({
            CLS_ID: 500000 + i, CLS_NM: 이름, CLS_FULLNM: 이름,
            ITM_ID: 100001, ITM_NM: '지수', DTA_VAL: 95 + i, WRTTIME_IDTFR_ID: '202609',
          })),
        },
      ],
    };
    const 분류들 = 분류목록파싱(샘플);
    expect(분류들).toHaveLength(5);
    // 송파구는 샘플에 없다 → 지역을 못 찾는다
    expect(분류찾기(분류들, '서울', '송파구')).toBeNull();
    // 호출한 쪽은 「분류가 20종 미만」을 보고 인증키 문제로 안내한다
    expect(분류들.length).toBeLessThan(20);
  });

  it('잘못된 키는 ERROR-290 으로 분명히 온다', () => {
    const r = 지수응답파싱({
      RESULT: { CODE: 'ERROR-290', MESSAGE: '인증키가 유효하지 않습니다. 인증키가 없는 경우, 홈페이지에서 인증키를 신청하십시오.' },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.사유).toContain('인증키가 유효하지 않습니다');
  });

  it('정상 응답은 분류가 충분히 많다', () => {
    const 많은분류 = {
      SttsApiTblData: [
        { head: [{ list_total_count: 226 }] },
        {
          row: Array.from({ length: 30 }, (_, i) => ({
            CLS_ID: 530000 + i, CLS_NM: `구${i}`, CLS_FULLNM: `서울>권역>구${i}`,
            ITM_ID: 100001, ITM_NM: '지수', DTA_VAL: 100, WRTTIME_IDTFR_ID: '202609',
          })),
        },
      ],
    };
    expect(분류목록파싱(많은분류).length).toBeGreaterThanOrEqual(20);
  });
});
