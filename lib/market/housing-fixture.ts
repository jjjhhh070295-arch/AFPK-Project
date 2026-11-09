/**
 * 인증키가 없는 로컬 환경에서 화면과 테스트가 돌아가게 하는 fixture.
 *
 * 이 자료는 **실제 시세가 아니다.** 개발 모드에서만 쓰이고, 화면에는 반드시
 * 「데모 데이터」 배지를 붙인다. 운영에서는 인증키가 없으면 결과를 보여주지 않고
 * 설정이 필요하다고 안내한다 (`app/api/market/housing/route.ts`).
 *
 * 모양은 공공데이터포털 아파트 매매 실거래가 응답을 따랐다. 해제 신고 거래
 * (`cdealType` = O) 한 건을 포함해 집계에서 빠지는지 확인할 수 있게 했다.
 */

type FixtureRow = {
  단지: string;
  법정동: string;
  지번: string;
  전용면적: string;
  층: string;
  건축연도: string;
  /** 만 원 단위 — 실제 응답과 같이 쉼표를 넣는다 */
  거래금액: string;
  연: string;
  월: string;
  일: string;
  해제여부?: string;
  해제일?: string;
  거래유형?: string;
};

const rows: FixtureRow[] = [
  { 단지: '데모아파트', 법정동: '데모동', 지번: '1', 전용면적: '84.95', 층: '12', 건축연도: '2016', 거래금액: '  132,000', 연: '2026', 월: '9', 일: '12', 거래유형: '중개거래' },
  { 단지: '데모아파트', 법정동: '데모동', 지번: '1', 전용면적: '84.95', 층: '7', 건축연도: '2016', 거래금액: '128,500', 연: '2026', 월: '8', 일: '3', 거래유형: '중개거래' },
  { 단지: '데모아파트', 법정동: '데모동', 지번: '1', 전용면적: '84.95', 층: '21', 건축연도: '2016', 거래금액: '141,000', 연: '2026', 월: '7', 일: '28', 거래유형: '중개거래' },
  { 단지: '데모아파트', 법정동: '데모동', 지번: '1', 전용면적: '84.95', 층: '3', 건축연도: '2016', 거래금액: '126,000', 연: '2026', 월: '6', 일: '9', 거래유형: '직거래' },
  { 단지: '데모아파트', 법정동: '데모동', 지번: '1', 전용면적: '84.95', 층: '15', 건축연도: '2016', 거래금액: '135,500', 연: '2026', 월: '5', 일: '17', 거래유형: '중개거래' },
  // 해제 신고 — 집계에서 빠져야 한다
  { 단지: '데모아파트', 법정동: '데모동', 지번: '1', 전용면적: '84.95', 층: '9', 건축연도: '2016', 거래금액: '199,000', 연: '2026', 월: '4', 일: '2', 해제여부: 'O', 해제일: '26.05.11' },
  // 같은 지역의 다른 면적·단지 — 참고 목록으로 빠진다
  { 단지: '데모아파트', 법정동: '데모동', 지번: '1', 전용면적: '59.88', 층: '4', 건축연도: '2016', 거래금액: '98,000', 연: '2026', 월: '9', 일: '20', 거래유형: '중개거래' },
  { 단지: '데모2차아파트', 법정동: '데모동', 지번: '2', 전용면적: '84.70', 층: '11', 건축연도: '2009', 거래금액: '118,000', 연: '2026', 월: '8', 일: '14', 거래유형: '중개거래' },
];

function item(r: FixtureRow): string {
  return `    <item>
      <aptNm>${r.단지}</aptNm>
      <umdNm>${r.법정동}</umdNm>
      <jibun>${r.지번}</jibun>
      <sggCd>11110</sggCd>
      <excluUseAr>${r.전용면적}</excluUseAr>
      <floor>${r.층}</floor>
      <buildYear>${r.건축연도}</buildYear>
      <dealAmount>${r.거래금액}</dealAmount>
      <dealYear>${r.연}</dealYear>
      <dealMonth>${r.월}</dealMonth>
      <dealDay>${r.일}</dealDay>
      <dealingGbn>${r.거래유형 ?? ''}</dealingGbn>
      <cdealType>${r.해제여부 ?? ' '}</cdealType>
      <cdealDay>${r.해제일 ?? ' '}</cdealDay>
      <roadNm>데모로</roadNm>
    </item>`;
}

/** 정상 응답 모양의 fixture XML */
export function fixtureXml(rowCount = rows.length): string {
  const 선택 = rows.slice(0, rowCount);
  return `<?xml version="1.0" encoding="UTF-8"?>
<response>
  <header>
    <resultCode>000</resultCode>
    <resultMsg>OK</resultMsg>
  </header>
  <body>
    <items>
${선택.map(item).join('\n')}
    </items>
    <numOfRows>${선택.length}</numOfRows>
    <pageNo>1</pageNo>
    <totalCount>${선택.length}</totalCount>
  </body>
</response>`;
}

/** 결과가 없는 응답 */
export const emptyXml = `<?xml version="1.0" encoding="UTF-8"?>
<response>
  <header><resultCode>000</resultCode><resultMsg>OK</resultMsg></header>
  <body><items/><numOfRows>0</numOfRows><pageNo>1</pageNo><totalCount>0</totalCount></body>
</response>`;

/**
 * 인증키 오류 응답 — **2026-11-09 실제 응답을 그대로 옮긴 것.**
 *
 * 등록되지 않은 키로 호출하면 포털은 `HTTP 403` 과 함께 이 본문을 준다.
 * `errMsg` 에 영문 상수, `returnAuthMsg` 에 한국어가 온다 (전에는 둘을 바꿔 적어 두었다).
 * 상태 코드가 403 이라는 점이 중요하다 — 본문을 읽기 전에 `res.ok` 로 던지면
 * `returnReasonCode` 를 놓친다 (`응답오류판정` 참고).
 */
export const authErrorXml = `<?xml version="1.0" encoding="UTF-8"?>
<OpenAPI_ServiceResponse>
<cmmMsgHeader>
  <errMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</errMsg>
  <returnAuthMsg>등록되지 않은 서비스키</returnAuthMsg>
  <returnReasonCode>30</returnReasonCode>
</cmmMsgHeader>
</OpenAPI_ServiceResponse>`;

/**
 * 실제 응답의 `<item>` 한 건 — **2026-11-09 서울 송파구(11710) 2026-09 매매 자료.**
 *
 * 공개 자료이고 개인정보가 없다. 필드명·빈값 표현(공백 한 칸)·금액 쉼표 표기를
 * 코드가 계속 맞게 읽는지 지키는 회귀 테스트용이다. 값은 손대지 않았다.
 */
export const 실제응답item = `<response><header><resultCode>000</resultCode><resultMsg>OK</resultMsg></header><body><items><item><aptDong> </aptDong><aptNm>팰리스힐</aptNm><aptSeq>11710-6465</aptSeq><bonbun>0127</bonbun><bubun>0001</bubun><buildYear>2009</buildYear><buyerGbn>개인</buyerGbn><cdealDay> </cdealDay><cdealType> </cdealType><dealAmount>80,000</dealAmount><dealDay>8</dealDay><dealMonth>9</dealMonth><dealYear>2026</dealYear><dealingGbn>중개거래</dealingGbn><estateAgentSggNm>서울 송파구</estateAgentSggNm><excluUseAr>84.29</excluUseAr><floor>6</floor><jibun>127-1</jibun><landCd>1</landCd><landLeaseholdGbn>N</landLeaseholdGbn><rgstDate> </rgstDate><roadNm>오금로53길</roadNm><roadNmBonbun>00039</roadNmBonbun><roadNmBubun>00010</roadNmBubun><roadNmCd>4169408</roadNmCd><roadNmSeq>01</roadNmSeq><roadNmSggCd>11710</roadNmSggCd><roadNmbCd>0</roadNmbCd><sggCd>11710</sggCd><slerGbn>개인</slerGbn><umdCd>11300</umdCd><umdNm>거여동</umdNm></item></items><numOfRows>1</numOfRows><pageNo>1</pageNo><totalCount>322</totalCount></body></response>`;

/** 서비스 한도 초과 응답 */
export const limitErrorXml = `<?xml version="1.0" encoding="UTF-8"?>
<OpenAPI_ServiceResponse>
  <cmmMsgHeader>
    <returnAuthMsg>LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR</returnAuthMsg>
    <returnReasonCode>22</returnReasonCode>
  </cmmMsgHeader>
</OpenAPI_ServiceResponse>`;
