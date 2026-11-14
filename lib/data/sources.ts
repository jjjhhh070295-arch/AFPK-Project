/** 엑셀 「출처」 시트 (확인일 2026-10-28). 화면 각주는 이 id를 참조한다. */

export type Source = { id: string; 제목: string; url: string; 확인일: string };

const 확인일 = "2026-10-28";
/** 노후·연금 출처는 Phase 7 에서 따로 확인했다. */
const 연금확인일 = "2026-11-06";

export const sources: Source[] = [
  { id: "S01", 제목: "교원 봉급표 2026", url: "https://www.minssam.com/tools/teacher-salary/", 확인일 },
  { id: "S02", 제목: "교원 수당 2026", url: "https://gongmutalk.com/guide/2026-gyowon-bonggeuppyo-sudang-35-insang/", 확인일 },
  { id: "S03", 제목: "2027 공무원 보수 3.9% 예산안", url: "https://auction-eer.com/gyosa-bonggeup-2027/", 확인일 },
  { id: "S04", 제목: "4대보험 요율 2026", url: "https://asiatop.co.kr/insurance-labor/four-insurance-rate-2026-summary/", 확인일 },
  { id: "S05", 제목: "경총 2025 임금 분석", url: "https://www.asiae.co.kr/en/article/2026032214513957097", 확인일 },
  { id: "S06", 제목: "서울 전세가율·평균가 (KB 2026-01)", url: "https://www.heraldk.com/article/2026012617113711334", 확인일 },
  { id: "S07", 제목: "전월세전환율 4.7%", url: "https://v.daum.net/v/20260725070654275", 확인일 },
  { id: "S08", 제목: "6·27 가계부채 관리방안 세부", url: "https://kbthink.com/loan-guide/627-regulation.html", 확인일 },
  { id: "S09", 제목: "10·15 대책 (주담대 한도·스트레스 3%·전세대출 DSR)", url: "https://www.newsis.com/view/NISX20251015_0003363029", 확인일 },
  { id: "S10", 제목: "무주택자 전세대출 DSR 당분간 미적용 (금융위원장)", url: "https://www.khan.co.kr/article/202510162105001", 확인일 },
  { id: "S11", 제목: "전세대출 DSR 적용 현황 (2026-08)", url: "https://asset2you.com/jeonse-loan-dsr-included/", 확인일 },
  { id: "S12", 제목: "HF·HUG·SGI 전세대출 보증 비교", url: "https://econo-life.com/hf-hug-sgi-jeonse-loan-2026/", 확인일 },
  { id: "S13", 제목: "HUG·SGI 한도", url: "https://www.xn--vj4b13a.com/real-estate/jeonse-loan-hug-sgi-guide/", 확인일 },
  { id: "S14", 제목: "신혼부부 버팀목 요건", url: "https://wikidocs.net/blog/@Insight_Lab/26391/", 확인일 },
  // S15(신생아 특례 버팀목)는 **삭제했다.** 팀 결정 D4 로 특례를 화면·계산·FAQ 에서
  // 모두 뺐으므로 어떤 화면도 인용하지 않는다. 쓰지 않는 자료를 출처 목록에 남기면
  // 「이 설계가 특례를 반영했다」고 읽힌다.
  { id: "S16", 제목: "스트레스 DSR 3단계", url: "https://www.blockmedia.co.kr/archives/909908", 확인일 },
  { id: "S17", 제목: "상증법 제53조의2 혼인·출산 공제", url: "https://korea.legal/wiki/%ec%83%81%ec%86%8d%ec%84%b8-%eb%b0%8f-%ec%a6%9d%ec%97%ac%ec%84%b8%eb%b2%95-%ec%a0%9c53%ec%a1%b0%ec%9d%982/", 확인일 },
  { id: "S18", 제목: "퇴직연금 중도인출 사유", url: "https://kbthink.com/retirement-pension/early-withdrawal.html", 확인일 },
  { id: "S19", 제목: "대출 금리 2026-08 (주담대 4.66·전세 4.35·신용 6.33)", url: "https://biz.sbs.co.kr/amp/article/20000337490", 확인일 },
  { id: "S20", 제목: "영유아 양육비 (육아정책연구소)", url: "https://www.newsis.com/view/NISX20250314_0003099650", 확인일 },
  { id: "S21", 제목: "자녀 연령별 양육비 (보사연 2021)", url: "https://www.khan.co.kr/article/202207261144001", 확인일 },
  { id: "S22", 제목: "부모급여·아동수당·첫만남이용권 2026", url: "https://wikidocs.net/blog/@mythos/21029/", 확인일 },
  { id: "S23", 제목: "공무원 육아휴직수당 2026", url: "https://studygov.kr/blog/0216-parental-leave-allowance-250/", 확인일 },
  { id: "S24", 제목: "결혼 예식비용 (소비자원)", url: "https://www.koreatimes.co.kr/economy/20260218/2026-wedding-costs-forecast-to-surge-2000-over-food-driven-catering-hikes", 확인일 },
  { id: "S25", 제목: "가계동향 2026년 2분기", url: "https://eiec.kdi.re.kr/policy/materialView.do?num=285882", 확인일 },
  { id: "S26", 제목: "KOSIS 고용형태별 근로실태조사 DT_118N_PAY0004", url: "https://kosis.kr/statHtml/statHtml.do?orgId=118&tblId=DT_118N_PAY0004", 확인일 },
  { id: "S27", 제목: "공무원 보수 인상률 2015~2025 (기재부 자료)", url: "https://jjan.kr/article/20240827580076", 확인일 },
  { id: "S28", 제목: "2026 공무원 보수 3.5%", url: "https://www.fnnews.com/news/202508291017135947", 확인일 },
  { id: "S29", 제목: "2026 교원 봉급표 21~40호봉 (민간 게시)", url: "https://www.infogoodman.com/2025/08/2026-korean-teacher-pay-scale-holiday-bonus-by-step.html", 확인일 },

  // --- 노후·연금 (2026-11-06 확인) ---
  {
    id: "S30",
    제목: "국민연금공단 — 노령연금 산식·A값·기준소득월액 (1차 출처)",
    url: "https://nps.or.kr/comm/quick/getOHAH0011P0.do",
    확인일: 연금확인일,
  },
  {
    id: "S31",
    제목: "보건복지부 — 2025년 국민연금 개혁 Q&A (보험료율 9→13%, 소득대체율 43%) (1차 출처)",
    url: "https://www.mohw.go.kr/menu.es?mid=a10714060000",
    확인일: 연금확인일,
  },
  {
    id: "S32",
    제목: "공무원연금공단 — 퇴직급여 산식·지급률 단계 인하·재직기간 상한 (1차 출처)",
    url: "https://www.geps.or.kr/bizInformation_pensionBiz_retirementBenefit_salaryType",
    확인일: 연금확인일,
  },
  {
    id: "S33",
    제목: "공무원연금공단 — 기여금·부담금 요율 (1차 출처)",
    url: "https://www.geps.or.kr/bizInformation_pensionBiz_contributionLevy",
    확인일: 연금확인일,
  },
  {
    id: "S34",
    제목: "상속세 및 증여세법 제53조·제53조의2 (증여재산 공제 / 혼인·출산 공제)",
    url: "https://www.law.go.kr/법령/상속세및증여세법",
    확인일: 연금확인일,
  },
  {
    id: "S35",
    제목: "국민연금연구원 국민노후보장패널 2024 — 노후 적정·최소 생활비",
    url: "https://institute.nps.or.kr/jsppage/research/resources/resources_01.jsp",
    확인일: 연금확인일,
  },
  {
    id: "S36",
    제목: "공무원연금공단 — 기준소득월액 상한 (전체 평균의 1.6배, 2024년 552만 → 883.2만 원)",
    url: "https://www.geps.or.kr/notiCommunication_notice_center/33891",
    확인일: 연금확인일,
  },
  {
    id: "S37",
    제목: "소득세법 제48조·제55조 — 퇴직소득 근속연수공제·환산급여공제·연분연승",
    url: "https://www.law.go.kr/법령/소득세법",
    확인일: 연금확인일,
  },
];

export const sourceById = new Map(sources.map((s) => [s.id, s]));

/** 대출 관련 화면 하단 고정 문구 (PDF 5쪽 「표현 원칙」) */
export const 대출고지문구 =
  "대출 금액은 현행 규정 기반 조달 시나리오 가정이며, 가능·불가를 판정하지 않습니다. 승인 여부는 금융기관 심사 사항입니다.";
