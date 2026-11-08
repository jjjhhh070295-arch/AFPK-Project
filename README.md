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

로그인, API 키, 환경변수가 필요 없습니다. 백엔드·DB·외부 API를 쓰지 않고 전부 브라우저에서 계산합니다.

### 검사

```bash
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
npm test            # vitest — 엑셀 대조 46개 + 엔진 동작 18개
npm run build       # 프로덕션 빌드
```

> `npm run build` 는 `.next` 를 다시 만듭니다. 개발 서버를 켜 둔 채로 빌드하면 개발 서버가 깨지니
> 빌드 후에는 `npm run dev` 를 다시 실행하세요.

## 화면 — 재무설계 6단계

메뉴 순서가 곧 단계 순서입니다. 상단 stepper 로 현재 단계를 표시합니다.

| 단계 | 화면 | 내용 |
|---|---|---|
| 1 | AI 상담 | 고객 개요, 상담 범위/범위 밖, 개인정보 원칙, 규칙 기반 질의응답 10문항 |
| 2 | 재무정보 | 가정값 조정 패널, 소득·자산·생활비·자녀 탭, 재무목표 4개, 고객 확인 12항목 |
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
  page.tsx                진입점 → PersonaPreview

components/
  PlanContext.tsx         입력값·선택한 설계안을 공유하는 React Context (재계산의 중심)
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
  data/                   엑셀 시트를 옮긴 데이터 레이어 (계산 없음)
    persona.ts            「가정」 시트 — 값·단위·상태·출처·셀 주소
    tables.ts             「교원봉급」「임금계수」「자녀」「생활비」
    regulations.ts        「규제·조달근거」 + v5 반영 예정 항목
    sources.ts            「출처」 + 대출 고지 문구
    checklist.ts          고객 확인 12항목, 재무목표, 현실성 점검, 변경 트리거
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

`.env.example` 에 변수명과 발급 안내가 있습니다. 값을 쓰려면 `.env.local` 로 복사해서 채우세요.
`.env*` 는 커밋하지 않습니다. 인증키는 **서버에서만** 읽고 브라우저·localStorage·로그에 넣지 않습니다.

| 이름 | 용도 | 없으면 |
|---|---|---|
| `LIFEPLAN_SESSION_SECRET` | 로그인 세션 쿠키 HMAC 서명 키 | 프로세스마다 임의 키 → Vercel 에서 **임의 로그아웃**. 배포 환경에는 반드시 등록 |
| `MOLIT_REAL_ESTATE_API_KEY` | 아파트 매매 실거래가 조회 | 개발 모드는 「데모 데이터」 배지가 붙은 fixture, 운영은 설정 안내 표시 |
| `VEHICLE_MARKET_PROVIDER` | 자동차 시세 provider 선택 | `manual` 로 동작 |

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
- ⚠ **응답 필드명 재확인 필요** — 포털 상세 페이지의 「출력결과」 표는 `header`·`body` 두 항목만 싣고
  세부 필드를 문서에 담지 않습니다. `lib/market/housing.ts` 의 `FIELDS` 는 포털 활용가이드와 공개된
  호출 예시에서 확인한 이름이며, 인증키를 발급한 뒤 **실제 응답 한 건으로 반드시 대조**해야 합니다.
  그래서 조회 결과에는 '확인 필요' 배지를 붙여 둡니다.
- 전세 조회는 아직 넣지 않았습니다. 매매 조회와 같은 구조로 추가할 수 있습니다.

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

## 배포

Vercel 에 그대로 올라갑니다. `vercel.json` 은 **두지 않았습니다** — Vercel 이 Next.js 를
자동으로 알아보고, 빌드 명령·출력 경로·응답 헤더를 모두 `package.json` 과 `next.config.mjs` 에서
읽어 가기 때문입니다. 설정을 두 곳에 두면 어긋나기만 합니다.
환경변수는 위 「환경변수」 절을 따라 Vercel Settings 에 등록합니다.

### Vercel 에 올리는 순서

1. [vercel.com/new](https://vercel.com/new) → **Import Git Repository** → 이 저장소 선택.
2. Framework Preset 이 **Next.js** 로 잡히는지만 확인하고 나머지는 손대지 않습니다.
   Build Command `next build`, Output Directory `.next`, Install Command `npm ci` 가 기본값입니다.
3. Environment Variables 는 **비워 둡니다.**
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
`*.docx`, `*.pdf` 제외). 필요한 값은 전부 `lib/data/` 로 옮겼고, 각 값에 원본 셀 주소를 주석으로
남겨 두어 대조할 수 있게 했습니다.
