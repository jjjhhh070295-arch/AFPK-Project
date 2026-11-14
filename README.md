# 라이프플랜 AI

AFPK 영 플래너 챌린지 2026 출품작. 예비부부 페르소나(가명 고객 **김OO 부부**, 코드 `LP-2026-0004`)를
대상으로 **재무설계 6단계**를 하나의 사례로 이어서 보여주는 상담 지원 화면입니다.

화면의 모든 금액은 `lib/calc/` 의 계산 엔진에서 나옵니다. 하드코딩한 금액은 없습니다.
계산식은 원본 엑셀 `AFPK_페르소나_현금흐름표_v4.xlsx` 의 셀 수식을 그대로 옮긴 것이며,
엑셀 캐시값과 ±1만 원 안에서 대조한 테스트가 함께 있습니다 → [docs/VERIFICATION.md](docs/VERIFICATION.md)

## 실행

Node.js 20 이상.

```bash
npm ci
npm run dev     # http://localhost:3000
```

환경변수 없이도 바로 뜹니다. 재무 계산은 전부 브라우저에서 하고 DB 는 없습니다.
서버가 하는 일은 두 가지뿐입니다 — 세션 쿠키 발급·검증, 외부 시세 조회 프록시.

- **로그인 없이 보려면 http://localhost:3000/demo** — 예시 고객의 6단계 화면(읽기 전용).
- 고객 목록·등록·수정은 로그인이 필요합니다. 데모 계정 `1234` / `1234` 가 로그인 화면에 표시됩니다.
- 개발 모드에서 `LIFEPLAN_SESSION_SECRET` 이 없으면 임시 키를 쓰고 콘솔에 경고합니다.
  서버를 재시작하면 로그인이 풀립니다. 운영에서는 로그인이 막히므로 배포 전에 등록하세요
  (아래 「환경변수」).

### 검사

```bash
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
npm test            # vitest — 256개 (엑셀 대조 46개 포함)
npm run build       # 프로덕션 빌드
```

> `npm run build` 는 `.next` 를 다시 만듭니다. 개발 서버를 켜 둔 채로 빌드하면 개발 서버가 깨지니
> 빌드 후에는 `npm run dev` 를 다시 실행하세요.

## 경로

| 경로 | 내용 | 로그인 | 저장 |
|---|---|---|---|
| `/` | 공개 랜딩 | 불필요 | — |
| `/demo` | **예시 고객 `LP-2026-0004` 의 6단계 화면 — 읽기 전용** | 불필요 | **하지 않음** |
| `/login` | 로그인 (데모 계정 `1234` / `1234` 를 화면에 표시) | 불필요 | — |
| `/clients` · `/clients/new` | 고객 목록·검색 / 신규 등록 | 필요 | `localStorage` |
| `/clients/[clientId]` · `/clients/[clientId]/edit` | 해당 고객의 6단계 화면 / 수정 | 필요 | `localStorage` |
| `GET /api/market/housing` · `/api/market/vehicle` | 시세 조회 프록시 | 필요 (없으면 401) | — |
| `GET /api/market/apartments` | **지역 안 단지명 자동완성** (지역코드 필수) | 필요 (없으면 401) | — |
| `GET`·`POST /api/clients` | 고객 자료 (DB 설정 시) | 필요 | Supabase |
| `POST /api/advisor` | 「직접 질문하기」 (Gemini + 서버 수치 검증) | 필요 | — |

로그인은 서버 인증입니다 — `lib/auth.ts` 의 HMAC-SHA256 서명 쿠키 `lifeplan_session`
(httpOnly, 8시간)과 `app/clients/layout.tsx` 의 서버 redirect. 다만 고객 자료는 서버에
저장되지 않고 브라우저 `localStorage` 에만 들어가므로, 이 로그인은 데이터 보호가 아니라
**동선 게이트**입니다.

### `/demo` — 계정 없이 보는 예시 고객

- 1~6단계 이동, 가정값 슬라이더, 노후 패널, 재무목표 표시, 체크리스트 토글, 6단계 인쇄가 모두 됩니다.
- **저장하지 않습니다.** 고객 레코드를 메모리에만 들고 있어 새로고침하면 초기값으로 돌아오고,
  `localStorage` 를 읽지도 쓰지도 않으므로 플래너가 저장해 둔 고객 자료와 섞이지 않습니다.
- 상단에 「예시 고객 · 읽기 전용 데모」 배지가 붙습니다.
- 고객 목록·등록·수정과 시세 조회는 로그인을 유지합니다.

## 화면 — 재무설계 6단계

메뉴 순서가 곧 단계 순서입니다. 상단 stepper 로 현재 단계를 표시합니다.

| 단계 | 화면 | 내용 |
|---|---|---|
| 1 | AI 상담 | 고객 개요, 상담 범위/범위 밖, 개인정보 원칙, 규칙 기반 질의응답 10문항 |
| 2 | 재무정보 | 가정값 조정 패널, 소득·자산·생활비·자녀 탭, 고객이 선택한 재무목표, 고객 확인 12항목 |
| 3 | 재무진단 | 자기자금 워터폴, 소득 위치, 현실성 점검표, 핵심 진단 배너 |
| 4 | 주거안 비교 | 주거안 4개 카드, 10년 현금흐름 차트, 연도별 표, 개선안(대환), 노후 시나리오, 적용 규제 |
| 5 | 실행·점검 | 실행 타임라인(완료 토글), 조달 실행 요약, 적자 연도 대비 |
| 6 | 내 리포트 | 선택한 설계안 기준 요약 리포트, 점검 주기·변경 트리거, 출처 목록, 인쇄(PDF 저장) |

4단계에서 고른 설계안이 5·6단계에 그대로 반영됩니다.
2단계의 가정값을 바꾸면 3~6단계가 즉시 다시 계산됩니다.

## 폴더 구조

```
app/                      Next.js App Router
  layout.tsx              전역 레이아웃 · globals.css + print.css
  page.tsx                공개 랜딩 페이지
  login/page.tsx          로그인 (세션 키가 없는 운영에서는 「서버 설정 필요」 안내)
  demo/page.tsx           공개 예시 경로 → DemoWorkspace (로그인 없음 · 저장 없음)
  clients/
    layout.tsx            로그인 게이트 — 세션이 없으면 /login 으로 redirect
    page.tsx              고객 목록 · new/ 등록 · [clientId]/ 6단계 · [clientId]/edit 수정
  api/market/             시세 조회 프록시 (서버에서만 인증키를 읽는다)
  actions.ts              로그인·로그아웃 Server Action

components/
  PlanContext.tsx         입력값·선택한 설계안을 공유하는 React Context (재계산의 중심)
                          readOnly 를 함께 넘겨 /demo 에서 저장·수정 링크를 숨긴다
  portal/
    DemoWorkspace.tsx     /demo 전용 — sampleClient() 를 useState 로만 보유
    ClientList / ClientEditor / GoalPicker / Header / LoginForm
    HousingLookup / VehicleLookup
  preview/
    PersonaPreview.tsx    사이드바 + 상단바 + 단계 전환 셸
    preview.module.css    기존 디자인 시안 스타일
  screens/                6개 화면 + 가정값 조정 패널
    Chat / Information / Dashboard / Compare / Execution / Report
    AssumptionPanel.tsx   가정값 슬라이더 (Phase 4)
    previewData.ts        화면 메타데이터 · 시나리오 색
  charts/
    CashflowChart.tsx     10년 현금흐름 (recharts)
  ui/                     공통 컴포넌트
    Stepper / InfoTip / Badges / Disclaimer / Icon / Button / Heading
    ui.module.css         Phase 3 이후 추가 스타일
    print.css             A4 인쇄 스타일

lib/
  auth.ts                 세션 쿠키 서명·검증, LIFEPLAN_SESSION_SECRET 정책
  market/
    housing.ts            실거래 응답 파싱·집계·입력 검증
    housing-fallback.ts   단계적 확장 검색(T1~T6) · 정제 · 신뢰 등급
    reb.ts                R-ONE 아파트 매매가격지수 · 시점 보정
    lawd.ts               시군구명 → 법정동코드 변환표
    market-cache.ts       월별 응답·지수 캐시와 장애 대비 폴백
    presale.ts            분양가 provider 구조 (manual) + 공식 사이트 링크
    vehicle.ts            자동차 시세 provider 구조
  demo.ts                 공개 예시 경로 상수 (경로·배지·안내 문구)
  steps.ts                ?step= 파라미터 ↔ 화면 인덱스
  client-store.ts         localStorage 저장 · client-migrate.ts 버전 변환
  data/                   엑셀 시트를 옮긴 데이터 레이어 (계산 없음)
    persona.ts            「가정」 시트 — 값·단위·상태·출처·셀 주소
    tables.ts             「교원봉급」「임금계수」「자녀」「생활비」
    regulations.ts        「규제·조달근거」 + v5 반영 예정 항목
    sources.ts            「출처」 + 대출 고지 문구
    checklist.ts          고객 확인 12항목, 현실성 점검, 변경 트리거
  calc/                   계산 엔진 (순수 함수, 엑셀 수식 이식)
    excel.ts              PMT / PV / MOD — 엑셀과 같은 부호 규약
    income.ts             세전→세후, 연도별 소득, 육아휴직 비례 감액
    equity.ts             결혼 시점 자기자금 워터폴
    housing.ts            주거안 4개 조달 구성·한도·월 부담·DSR·판정
    cashflow.ts           2027~2036 연도별 현금흐름
    retirement.ts         노후 수익률 시나리오 (엑셀에 없음 — 계산식 화면 노출)
    improve.ts            신생아 특례 대환 개선안
    __tests__/            엑셀 대조·엔진 동작 테스트
  advisor.ts              1단계 질의응답 인터페이스 (실제 LLM 호출 없음)
  format.ts               formatKRW 등 금액 표기

docs/
  SPEC.md                 구현 명세
  AUDIT.md                Phase 0 착수 전 현황 점검
  VERIFICATION.md         엑셀 대조 결과 · 자료 간 불일치 기록
```

## 가구 모델 — 고객마다 달라지는 설계

```
공유 등록/수정 폼 → HouseholdPlanInput → calculateHouseholdPlan → PlanResult
                   → 대시보드 · 상담 · 주거비교 · 실행 · 자산배분 · 리포트 · FAQ · AI
```

- 1~2인 **구성원 목록**이 중심이다. 1인 가구에 0원짜리 가짜 배우자를 만들지 않는다.
- 가구 구성(`householdType`)과 혼인 상태(`maritalStatus`)는 **별개 항목**이다.
- 교원 호봉·수당·공무원연금 추정은 고용 유형에서 **「교원 상세 추정」을 직접 고를 때만**
  쓴다. 직업 이름으로 세금·수당·연금 자격을 추정하지 않는다.
- 계산은 **한 번만** 한다 (`components/PlanContext.tsx`). 화면·FAQ·AI·리포트가 같은
  `PlanResult` 를 읽으므로 수치가 어긋날 수 없다.
- 결과 상태는 **계산 완료 / 입력 필요 / 해당 없음**. 입력이 없으면 숫자를 만들지 않고
  누락 항목과 입력 구역을 알려 준다.
- 금액은 화면에서 **만원**으로 받고 저장은 **정수 원**이다 (`lib/money.ts`).
  80.7 → 807,000원. 1만원 배수 제약이 없고, 미입력(null)·0·오류를 구분한다.
- 공통 가정(물가·금리·수익률·소득 증가)은 정책 프로필 `team-2026.1` 로 잠근다.
  **팀 기준이며 대회 공식값이 아니다.** 고객 정보를 수정해도 바뀌지 않는다.

저장 버전은 `lifeplan.clients.v4` 다. 자세한 내용:
`docs/CHANGE-LOG-generalization.md` · `docs/CASE-NUMBERS.md` · `docs/AI-VERIFICATION-LOG.md`.

## 계산 엔진

모든 함수는 `PersonaInput` 하나를 받아 결과를 돌려주는 순수 함수입니다.
입력값이 바뀌면 `PlanContext` 가 다시 호출해 전 화면을 갱신합니다.

```ts
import { defaultInput } from "@/lib/data/persona";
import { 주거조달 } from "@/lib/calc/housing";
import { 현금흐름 } from "@/lib/calc/cashflow";

const h = 주거조달(defaultInput);
h.반전세.월주거비합계;             // 2,278,838 (엑셀 요약!C8)

const cf = 현금흐름(defaultInput);
cf.시나리오.반전세.최저연도;        // 2031
cf.시나리오.반전세.최저월여유;      // -624,919
```

엑셀에 근거가 없는 부분(노후 시나리오, 대환 금리)은 **계산식과 가정을 화면에 그대로 노출**합니다.

## 표현 원칙

- 대출 관련 화면 하단에 고정 문구를 넣습니다 — "대출 금액은 현행 규정 기반 조달 시나리오
  가정이며, 가능·불가를 판정하지 않습니다. 승인 여부는 금융기관 심사 사항입니다."
- 수치 옆 ⓘ 를 누르면 계산식 또는 엑셀 셀 주소와 출처 링크가 나옵니다.
- 입력값마다 `확정 / 공식 / 통계 / 가정 / 확인필요` 상태 배지를 붙입니다.
- 엑셀 v4 에 아직 반영되지 않은 규정 변경에는 "v5 반영 예정" 배지를 답니다.
- 개인정보를 다루지 않습니다. 실명·주민번호·계좌번호는 코드와 화면 어디에도 없습니다.

## 접근성 · 인쇄

- axe-core WCAG 2.0 A/AA 검사에서 6개 화면 모두 **위반 0건**입니다.
- 모든 조작 요소에 키보드 포커스 링이 보이고, ⓘ 툴팁도 Tab 으로 열립니다.
- 데스크톱 1440px · 모바일 390px 에서 페이지 가로 넘침이 없습니다.
  넓은 표와 stepper 는 자체 가로 스크롤을 씁니다.
- 6단계의 "인쇄 · PDF로 저장" 은 `window.print()` 를 부르고,
  `components/ui/print.css` 가 사이드바·버튼을 숨겨 A4 6쪽으로 정리합니다.

## 환경변수

`.env.example` 에 **변수명과 발급 안내만** 있습니다 — 값은 적지 않습니다. 쓰려면 `.env.local`
로 복사해서 채우세요. `.env*` 는 커밋하지 않습니다. 서명 키와 인증키는 **서버에서만** 읽고
브라우저·`localStorage`·로그에 넣지 않습니다.

설정이 필요한 변수는 **두 개**입니다.

### 1. `LIFEPLAN_SESSION_SECRET` — 로그인 세션 쿠키 서명 키 (필수)

`lifeplan_session` 쿠키를 HMAC-SHA256 으로 서명하는 키입니다. 32바이트 이상의 임의
문자열을 넣습니다.

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

없거나 빈 문자열이거나 **32자 미만**이면

| 환경 | 동작 |
|---|---|
| 개발 (`npm run dev`) | 프로세스별 임시 임의 키 + 콘솔 경고 1회. 서버를 재시작하면 로그인이 풀립니다 |
| 운영 (`npm run build && npm start`, Vercel) | **로그인 차단.** 로그인 화면에 「서버 설정 필요」를 표시합니다 (키 이름·생성 명령은 화면에 넣지 않고 서버 콘솔 경고로만 남깁니다) |

운영에서 막는 이유: 인스턴스마다 다른 임의 키를 쓰면 A 가 발급한 쿠키를 B 가 검증하지 못해
**임의 로그아웃**이 나고, 짧은 키는 서명을 사실상 무의미하게 만듭니다. 추측 가능한 키로
세션을 발급하는 것보다 로그인을 막는 쪽이 안전합니다.
공개 예시 경로 `/demo` 는 세션을 쓰지 않으므로 이 상태에서도 열립니다.

### 2. `MOLIT_REAL_ESTATE_API_KEY` — 아파트 매매 실거래가 조회 (선택)

공공데이터포털에서 발급하는 인증키입니다(발급 절차는 아래 「주택 시세 조회」). 없으면
개발 모드는 「데모 데이터」 배지가 붙은 fixture 를 보여주고, 운영은 조회 설정이 끝나지
않았다고 안내합니다(503). 조회는 로그인한 플래너만 할 수 있습니다.

### 3. `REB_API_KEY` — 시점 보정 (선택)

오래된 실거래를 최근 시점으로 환산할 때만 씁니다. 없으면 보정을 생략하고 경고만 띄우며
실거래 조회는 그대로 됩니다. [R-ONE](https://www.reb.or.kr/r-one/) 로그인 →
Open API → 인증키 발급.

통계표·항목 코드는 확인된 기본값(`A_2024_00045` / `100001`)이 들어 있어 **키만 넣으면
됩니다.** 기관이 통계표를 개편하면 `REB_PRICE_INDEX_STATBL_ID`·`REB_PRICE_INDEX_ITM_ID`
로 덮어쓸 수 있습니다.

그 밖에 `VEHICLE_MARKET_PROVIDER`·`PRESALE_MARKET_PROVIDER` 가 있지만 지금 고를 수 있는
값은 `manual` 하나여서 비워 두면 됩니다.

### 주택 시세 조회 (아파트 매매 실거래가)

- 자료: 국토교통부_아파트 매매 실거래가 자료 — [활용신청](https://www.data.go.kr/data/15126469/openapi.do)
  (상세 자료는 [15126468](https://www.data.go.kr/data/15126468/openapi.do))
- 엔드포인트: `https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev`
- 설정 순서
  1. [data.go.kr](https://www.data.go.kr) 로그인 → 위 데이터에서 **활용신청**
  2. 마이페이지 > 오픈API > 인증키에서 일반 인증키(Encoding) 복사
  3. 로컬은 `.env.local` 의 `MOLIT_REAL_ESTATE_API_KEY`, Vercel 은 Settings > Environment Variables 에 등록
- 호출 경로: 브라우저 → `GET /api/market/housing` (서버) → 공공데이터포털. 브라우저가 포털을 직접 부르지 않습니다.
- 서버에서 지역코드(법정동코드 앞 5자리)·조회 기간(1~24개월, 기본 12)·전용면적을 검증하고
  페이지 크기 1,000건·집계 5,000건 상한을 둡니다. 결과는 10분간 서버 메모리에 캐시하고 조회 기준시각을 함께 표시합니다.
- 해제 신고된 거래는 집계에서 제외합니다. 대표 목표금액은 이상치 영향이 작은 **중간값**이고,
  사용자가 거래를 고르거나 「중간값 적용」을 눌러야 목표금액과 `희망매매가`가 바뀝니다.
- 거래 건수가 5건 미만이면 「표본이 적어 참고용」 경고를 띄웁니다.
- ✅ **응답 필드명 대조 완료 (2026-11-09)** — 발급받은 인증키로 실제 응답을 받아
  `lib/market/housing.ts` 의 `FIELDS` 15개가 모두 응답 태그와 일치하는 것을 확인했습니다
  (서울 송파구 2026-09 매매 322건, 불일치 0건). 확인이 끝났으므로 조회 결과의 '확인 필요'
  배지는 제거했고, 출처·기준시점·조회시각·참고용 안내는 그대로 둡니다.
  대조 기록은 [docs/VERIFICATION.md](docs/VERIFICATION.md) 10.3 절에 있습니다.
- 응답의 성질 두 가지가 파싱에 영향을 줍니다: 빈값이 빈 태그가 아니라 **공백 한 칸**으로 오고
  (`<cdealDay> </cdealDay>`), 금액은 **만 원 단위에 쉼표**가 들어갑니다(`80,000`).
- 인증키 오류는 포털이 **`HTTP 403` + `<returnReasonCode>`** 로 돌려주므로, 서버는 본문을 먼저
  읽고 본문의 오류 코드를 HTTP 상태보다 먼저 봅니다. 그래야 「등록되지 않은 인증키입니다」처럼
  코드별 한국어 안내를 고를 수 있습니다 (VERIFICATION 10.3-1).
- 전세 조회는 아직 넣지 않았습니다. 매매 조회와 같은 구조로 추가할 수 있습니다.

#### 조회 결과가 없거나 오래됐을 때 — 단계적 확장 검색

조건에 딱 맞는 거래가 없으면 범위를 한 단계씩 넓혀 가며 찾고, **유효 거래가 3건 이상인
첫 단계에서 멈춥니다.** 어느 단계 결과인지 화면에 표시합니다.

| 단계 | 범위 | 목표 금액 산출 |
|---|---|---|
| **T1** | 같은 단지 · 전용면적 ±3㎡ · 12개월 | 거래금액 중간값 |
| **T2** | 같은 단지 · 같은 면적(±1㎡) · 36개월 | 거래금액 중간값 (시점 보정 대상) |
| **T3** | 같은 단지 · 다른 면적 | ㎡당 단가 중간값 × 목표 면적 |
| **T4** | 같은 법정동 · 건축연도 ±5년 · 면적 ±10㎡ · 12개월 | ㎡당 단가 × 목표 면적 |
| **T5** | 같은 시군구 · 연식 ±10년 · 면적 ±10㎡ · 12개월 | ㎡당 단가 × 목표 면적 |
| **T6** | 수동 입력 | — (공식 사이트 링크 안내) |

- 단계마다 **자기 기간**으로 자릅니다. 36개월을 받아 뒀더라도 T1 은 12개월만 봅니다.
- **API 호출이 단계 수만큼 늘지 않습니다.** 같은 (시군구, 계약월) 응답을 서버 메모리에
  10분간 캐시해 모든 단계가 재사용하고, 더 긴 기간이 필요한 단계(T2·T3)에 이르렀을 때만
  모자란 달을 추가로 받습니다. 흔한 경우(T1 성공)의 호출 수는 12번으로 전과 같습니다.
- 사용자가 요청할 수 있는 기간 상한은 24개월이고, 서버가 스스로 넓히는 상한은 36개월입니다.
- 단지명을 적지 않으면 단지 기반 단계(T1~T3)는 건너뜁니다.

#### 신뢰 등급 A~D

결과 상단에 등급과 사유를 표시합니다.

| 등급 | 기준 |
|---|---|
| **A** | T1 · 5건 이상 · 가장 최근 거래가 6개월 이내 |
| **B** | T1~T2 · 3건 이상 |
| **C** | T3~T4 (㎡당 단가 환산) |
| **D** | T5 또는 3건 미만 → **"참고용입니다 — 반드시 직접 확인해 주세요"** |

#### 데이터 정제

- **해제 신고 제외** — 조회 조건 기준(`해제제외`)과 시군구 전체 기준(`해제제외전체`)을
  나눠서 셉니다. 화면에는 조건 기준 수를 쓰고, 전체 수는 참고로 덧붙입니다.
- **직거래 제외** (기본 켬) — 응답의 `dealingGbn` 필드를 씁니다. 체크를 풀면 포함합니다.
- **IQR 이상치 제외** — 제외 건수를 표시합니다. 거래가 4건 미만이거나 IQR 이 0 이면
  경계를 만들지 않습니다. 표본이 아주 적을 때(5건 중 1건이 극단값) IQR 은 그 한 건을
  가려내지 못합니다 — 그 경우는 등급 D 와 「표본이 적어 참고용」 경고로 다룹니다.
- **단지명 정규화** — 공백·괄호·"아파트"를 떼고 비교합니다(`잠실 엘스`·`잠실엘스(1단지)`·
  `잠실엘스아파트` → `잠실엘스`). 단지를 가르는 숫자·차수는 남깁니다(`데모2차` ≠ `데모`).
  비슷한 후보가 여러 개면 **고르는 UI** 를 띄우고 임의로 하나를 쓰지 않습니다.
- **시군구명 → 법정동코드 변환표** (`lib/market/lawd.ts`) — 「서울 송파구」처럼 이름으로
  찾습니다. 「중구」처럼 여러 시도에 같은 이름이 있으면 여러 건을 보여주고 사용자가 고릅니다.
  5자리 코드를 직접 넣을 수도 있습니다.

#### 장애 대비

- 조건별 **마지막 성공 결과**를 조회 시각과 함께 24시간 보관합니다. API 가 실패하면
  그 결과를 「N시간 전 결과」 안내와 함께 보여줍니다. 24시간이 지났으면 쓰지 않고
  수동 입력을 안내합니다.
- 거래가 0건이면(신축 등) 수동 입력 안내와 공식 사이트 링크를 띄웁니다 —
  [국토교통부 실거래가 공개시스템](https://rt.molit.go.kr/), [청약홈](https://www.applyhome.co.kr/).
  분양가 자동 조회는 **provider 구조만** 두었습니다 (`lib/market/presale.ts`).

#### 시점 보정 (오래된 실거래)

한국부동산원 R-ONE 아파트 매매가격지수로 환산합니다.

```
보정금액 = 거래금액 × (기준월 지수 ÷ 거래월 지수)
```

- 실거래 **원값과 보정 추정치를 나란히** 보여주고, 어느 지역·통계표·기준시점으로 환산했는지
  화면에 적습니다. 하나의 금액으로 섞어 제시하지 않습니다.
- **`REB_API_KEY` 만 있으면 동작합니다.** 없으면 보정하지 않고
  **「N개월 전 거래, 시점 보정 안 됨」** 경고만 띄우며 실거래 조회는 그대로 됩니다.
- 쓰는 통계표: **`A_2024_00045` 「(월) 매매가격지수_아파트」**, 항목 `ITM_ID=100001` 「지수」,
  분류는 **시군구 단위 226종**(송파구 = `CLS_ID 530039`). 기준시점 2026.06.=100.0.
  이 코드들은 공식 문서에 실려 있지 않아 **발급받은 키로 API 를 직접 호출해 확인**했습니다
  ([docs/VERIFICATION.md](docs/VERIFICATION.md) 11.5). 통계표 개편에 대비해
  `REB_PRICE_INDEX_STATBL_ID`·`REB_PRICE_INDEX_ITM_ID` 로 덮어쓸 수 있습니다.
- 분류 코드는 코드에 박지 않고 **조회 구간으로 한 번 물어 지역 이름으로 맞춥니다.**
  못 찾으면 보정하지 않습니다 — 다른 지역 지수로 환산하지 않습니다.
- 시점은 **`YYYYMM`** 으로 넣어야 합니다. 연도만 넣으면 `INFO-200` 이 옵니다.

### 고객 자료 저장 — localStorage 또는 Supabase

저장소는 **하나의 인터페이스에 두 구현**입니다. 어느 쪽을 쓸지는 **서버가 환경변수를
보고 판단**해서 내려줍니다.

| 구현 | 언제 | 어디에 |
|---|---|---|
| `localStorage` | `SUPABASE_URL`·`SUPABASE_SERVICE_ROLE_KEY` 없음 | 브라우저 (기존 방식) |
| Supabase | 둘 다 있음 | `/api/clients` → DB (`service_role`, 서버 전용) |

- **환경변수가 없어도 앱은 지금처럼 동작합니다.** 로그인도 기존 데모 계정(1234/1234)을
  그대로 씁니다. 환경변수를 넣으면 `users` 테이블로 로그인하고 고객 자료를 DB 에 저장합니다.
- 어느 쪽이든 세션 쿠키는 같은 HMAC 서명 방식이고 **Supabase Auth 는 쓰지 않습니다.**
- 비밀번호는 Node 내장 **`crypto.scrypt`** 로 해시합니다(bcrypt 의존성을 넣지 않으려는 선택).
  형식은 `scrypt$N$r$p$salt$hash` 로, 파라미터를 함께 담아 나중에 비용을 올려도 옛 해시가
  검증됩니다.
- `clients` 는 **`(owner_user_id, id)` 복합 PK** 이고 모든 질의에 소유자 조건을 코드에서
  직접 붙입니다. `service_role` 은 RLS 를 우회하므로 DB 정책에 기대지 않습니다.
- 세 테이블 모두 **RLS 를 켜고 정책을 만들지 않습니다** → 공개 anon 키로는 아무 행도
  읽거나 쓸 수 없습니다.
- `/demo` 는 **DB 를 읽지 않습니다.** 전처럼 `sampleClient()` 를 메모리에만 들고 있습니다.
- DB 모드에서 브라우저에 남은 고객이 있으면 `/clients` 에
  **「이 브라우저의 고객 N명을 계정으로 가져오기」** 버튼이 보입니다. **이미 계정에 있는
  id 는 덮어쓰지 않고** 한 번만 옮깁니다.
- 고객 등록·수정 화면에 「대회 데모 기간에는 실명·연락처 등 실제 개인정보를 입력하지
  마세요」를 적습니다.

**적용 절차는 [supabase/README.md](supabase/README.md)** 에 있습니다 —
마이그레이션 SQL, 시드 SQL(데모 계정·고객), 환경변수, 확인 방법.

> ⚠ **실제 Supabase 에 연결한 확인은 하지 않았습니다** (자격 증명 없음).
> 코드와 SQL 은 완성했고, 적용과 실연결 확인은 사용자 작업입니다.
> 자세한 기록은 [docs/VERIFICATION.md](docs/VERIFICATION.md) 16절에 있습니다.

### 직접 질문하기 (Gemini)

1단계 「AI 상담」의 미리 준비된 질문 아래에 자유 질문칸이 있습니다.
**로그인 사용자만** 보이고 `/demo` 에서는 숨깁니다.

- 호출은 서버 Route Handler `/api/advisor` 에서만 합니다. 인증키는 브라우저로 내려가지 않습니다.
- 그 고객의 **계산 결과·선택 목표·토허제 판정**을 JSON 컨텍스트로 넘기고 시스템 지시를
  고정합니다: 제공된 수치만 인용 / 새로 계산·추정 금지 / 금융상품 권유·대출 승인 판단·
  세무 대행 금지 / 모르면 모른다고 / 한국어 존댓말 / 근거 수치 명시.
- **답변의 모든 금액·비율·연도를 서버에서 컨텍스트와 대조합니다. 하나라도 없으면 답변을
  폐기**하고 가장 가까운 규칙 기반 답변 + 「AI 답변을 검증하지 못했습니다」를 보여줍니다.
- 개인정보: **이름·연락처를 보내지 않고 수치와 목표만** 보냅니다.
  화면에 「AI 답변은 참고용이며 계산 엔진 수치를 기준으로 합니다」를 적습니다.
- 남용 방지: 사용자별 하루 **30회**, 질문 **500자** 상한, 20초 타임아웃, 한국어 오류 안내.
- 금지 주제(종목 추천·대출 승인 판정·세무 대행)는 호출 전에 막고 범위를 설명합니다.
- `GEMINI_API_KEY` 가 없으면 입력칸이 **「준비 중」** 안내만 보여주고 규칙 기반 답변은
  그대로 동작합니다.

#### API 와 모델

공식 문서가 **Interactions API** 로 바뀌어 있었습니다
(`ai.google.dev/gemini-api/docs/*` → `aistudio.google.com/docs/*` 301 리다이렉트).

- `POST https://generativelanguage.googleapis.com/v1beta/interactions`
- 인증은 **`x-goog-api-key` 헤더**, 모든 예시가 `Api-Revision: 2026-05-20` 을 함께 보냅니다.
- 모델은 URL 이 아니라 **본문의 `model`** 로 넘깁니다. 기본값은 Stable 배지가 붙은
  **`gemini-3.6-flash`** 이고 `GEMINI_MODEL` 로 바꿀 수 있습니다.
  `gemini-2.5` 계열은 deprecated 이고 2026-12-01 부터 자동 라우팅됩니다.
- **`temperature`·`top_p`·`top_k` 를 보내지 않습니다** — 문서에 Gemini 3.6+ 는 이 값을
  무시하고 deprecation 경고를 돌려준다고 적혀 있습니다.
- SDK 를 넣지 않고 REST 로 부릅니다(의존성을 늘리지 않으려는 선택).

#### ⚠ 무료 등급 입력 데이터 사용 약관

`aistudio.google.com/docs/terms` (Effective March 23, 2026) 요약

| 등급 | 입력·출력 데이터 |
|---|---|
| **무료(unpaid)** | Google 이 제출 내용과 응답을 **제품 제공·개선·개발에 사용**합니다. **사람 검토자가 읽고 주석을 달 수 있습니다.** |
| 유료(paid) | 프롬프트·응답을 제품 개선에 **쓰지 않습니다.** 활성 결제 계정이 연결된 Cloud 프로젝트가 필요합니다 |
| 지역 | **EEA·스위스·영국** 사용자에게 서비스하려면 유료 등급이어야 합니다 |

그래서 이 앱은 이름·연락처를 보내지 않고 수치와 목표만 보냅니다.
**실제 고객 상담에 쓰려면 유료 등급을 쓰세요.** 무료 등급 한도(RPM/RPD)는 공식 문서에
숫자가 없고 「보장되지 않는다」고만 적혀 있어, 앱이 자체 제한(하루 30회)을 둡니다.

자세한 확인 기록은 [docs/VERIFICATION.md](docs/VERIFICATION.md) 15절에 있습니다.

### 토지거래허가구역 (토허제)

2025-10-15 「주택시장 안정화 대책」으로 지정된 주택 토지거래허가구역을 표시합니다.
**허가가 필요하다는 사실만 알리고, 매수 가능·불가를 판정하지 않습니다.**

- 범위: 서울 **25개 자치구 전역** + 경기 **12개 지역**(과천·광명·성남 3구·수원 3구·
  안양 동안·용인 수지·의왕·하남) = 37곳. 대상은 아파트와 동일 단지 내 연립·다세대이고
  오피스텔 등 비주택은 제외입니다.
- 의무: 취득 후 **2년 실거주**. 그래서 **전세를 낀 매수는 사실상 불가**입니다.
  허가 없이 체결한 매매계약은 효력이 없습니다.
- **임차(전세·반전세·월세)는 해당 없음**을 화면에 분명히 적습니다 — 소유권 이전이 없습니다.
- 서울은 전역 지정이라 **자치구를 몰라도 판정**됩니다. 경기는 12곳만 지정이어서 시군구가 필요합니다.
- 표시 위치: 내 집 마련 목표 카드, 실거래가 조회 결과 배지, 4단계 매수안과 「적용한 규제」 패널.

⚠ **전 항목 '확인 필요'** — 국토교통부·지자체 고시(1차 출처)에 자동 조회로 닿지 못했습니다
(`molit.go.kr` 리다이렉트 루프, 토지이음·서울시 고시 검색은 스크립트 렌더). 표의 값은
언론 보도에서 모은 것이며, 특히 **만료일(2026-12-31)의 연장 여부를 확인하지 못했습니다.**
만료 90일 안쪽이면 「지정 연장 여부를 확인하세요」를 띄웁니다.
자세한 기록은 [docs/VERIFICATION.md](docs/VERIFICATION.md) 13절에 있습니다.

#### 필지 단위 확인과 API 연동 절차

시군구 단위 표로는 개별 필지를 확정할 수 없어 화면에서
[토지이음 토지이용계획 열람](https://www.eum.go.kr/)으로 바로 갈 수 있게 했습니다.
자동 조회를 붙이려면:

1. [브이월드](https://www.vworld.kr/) 또는 [공공데이터포털](https://www.data.go.kr)에서
   토지이용계획·규제 조회 API 활용신청 후 인증키를 받습니다.
2. `lib/land-permit.ts` 의 `LandUseProvider` 인터페이스를 구현한 provider 파일을 추가합니다.
3. 인증키 환경변수를 `.env.example` 과 배포 환경에 등록하고 `LAND_USE_PROVIDER` 를
   그 이름으로 바꿉니다. 인증키는 **서버에서만** 읽습니다.
4. 화면은 그대로 씁니다 — provider 교체만으로 필지 단위 결과가 들어옵니다.

### 자동차 시세 조회

자동차365는 시세를 **열람용 참고정보**로만 제공하고 일부 자료는 열람 외 제공을 제한합니다.
허가되지 않은 HTML 크롤링·브라우저 자동화·비공개 API 역공학은 **구현하지 않았습니다.**

지금 가능한 범위
- `manual` provider — 신차/중고차, 제조사, 대표차명, 모델, 연식, 예상가격 직접 입력. 항상 동작합니다.
- 자동차365 공식 조회 화면을 새 탭으로 여는 링크, 확인한 금액을 돌아와 입력하는 흐름.
- `lib/market/vehicle.ts` 의 `VehicleMarketProvider` 인터페이스와 서버 Route Handler
  (`/api/market/vehicle`). 환경변수 `VEHICLE_MARKET_PROVIDER` 로 provider 를 고릅니다.

실시간 연동에 필요한 다음 작업
1. 자동차365 또는 다른 기관에서 **시세 API 이용 허가와 인증정보**를 받습니다 (현재 공개 OpenAPI 없음).
2. `VehicleMarketProvider` 를 구현한 provider 파일을 하나 추가합니다.
3. 인증키 환경변수를 `.env.example` 과 배포 환경에 등록하고 `VEHICLE_MARKET_PROVIDER` 를 그 이름으로 바꿉니다.
4. UI 는 그대로 씁니다 — provider 교체만으로 조회 결과가 들어옵니다.

## 검사 명령

```bash
npm run lint         # eslint
npm run typecheck    # tsc --noEmit
npm test             # vitest (995개)
npm run build        # next build
npm run check:secrets  # 빌드 산출물에 서버 전용 환경변수 이름·키 값 패턴이 없는지
```

`npm run check:secrets` 는 `npm run build` 뒤에 돌린다. `.next/static` 에서
`MOLIT_REAL_ESTATE_API_KEY`·`GEMINI_API_KEY`·`SUPABASE_SERVICE_ROLE_KEY` 같은
**이름**과 `sb_secret_`·`AIza`·`serviceKey=` 같은 **값 패턴**을 찾는다.
값이 없어도 이름이 클라이언트 번들에 남아 있으면 누군가 `NEXT_PUBLIC_` 으로 바꾸는
순간 값이 따라 나가기 때문이다.

## 배포

Vercel 에 그대로 올라갑니다. `vercel.json` 은 **두지 않았습니다** — Vercel 이 Next.js 를
자동으로 알아보고, 빌드 명령·출력 경로·응답 헤더를 모두 `package.json` 과 `next.config.mjs` 에서
읽어 가기 때문입니다. 설정을 두 곳에 두면 어긋나기만 합니다.
환경변수는 위 「환경변수」 절을 따라 Vercel Settings 에 등록합니다.

### Vercel 에 올리는 순서

1. [vercel.com/new](https://vercel.com/new) → **Import Git Repository** → 이 저장소 선택.
2. Framework Preset 이 **Next.js** 로 잡히는지만 확인하고 나머지는 손대지 않습니다.
   Build Command `next build`, Output Directory `.next`, Install Command `npm ci` 가 기본값입니다.
3. Environment Variables 에 **`LIFEPLAN_SESSION_SECRET` 을 Production·Preview 양쪽에 등록합니다.**
   없으면 로그인이 막힙니다(공개 예시 경로 `/demo` 는 열립니다).
   `MOLIT_REAL_ESTATE_API_KEY` 는 실거래가 조회를 쓸 때만 등록합니다.
4. Node.js Version 은 `package.json` 의 `engines.node` (`>=20`) 를 따릅니다.
5. Deploy.

### 브랜치 규칙

| 브랜치 | 배포 | URL |
|---|---|---|
| `main` | **Production** | 프로젝트 고정 도메인 (`<project>.vercel.app`) |
| 그 밖의 모든 브랜치 (`feature/*`, `chore/*`) | **Preview** | 커밋마다 새로 생기는 임시 URL |
| Pull Request | **Preview** | PR 에 봇이 링크를 댓글로 남깁니다 |

Production Branch 는 Vercel 프로젝트 설정의 *Settings → Git → Production Branch* 에서 `main` 으로
둡니다(기본값). 즉 **`main` 에 머지되는 것만 Production 이 되고**, 작업 브랜치는 Preview 로만 뜹니다.

### 공개 범위

응답마다 `X-Robots-Tag: noindex, nofollow` 가 붙어 검색엔진에 올라가지 않습니다
(`next.config.mjs`). 가명 상담 사례지만 공개 URL 이므로 그대로 두세요.
`X-Frame-Options: DENY` 로 다른 사이트가 iframe 으로 감싸는 것도 막습니다.
이 헤더들은 Vercel 이 Next 의 `headers()` 설정을 그대로 적용하므로 로컬과 같게 동작합니다.

### 로컬에서 프로덕션 빌드 확인

```bash
npm ci
npm run build && npm start   # http://localhost:3000
```

## 원본 자료

수치의 출처인 엑셀·PDF·DOCX 원본은 **저장소에 넣지 않습니다**(`.gitignore` 에서 `*.xlsx`,
`*.docx`, `*.pdf` 제외). 보관 위치는 저장소 바로 옆 폴더
`C:\dev\afpk 찐막\자료\` (엑셀 v4 포함, 커밋 금지)입니다.

필요한 값은 전부 `lib/data/` 로 옮겼고, 각 값에 원본 셀 주소를 주석으로 남겨 두어 대조할 수
있게 했습니다. 원본 폴더가 없는 환경에서는 `lib/data/` 와 `docs/VERIFICATION.md` 를 기준으로
작업하면 됩니다.
