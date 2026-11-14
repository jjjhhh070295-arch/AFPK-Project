# 라이프플랜 AI — Claude Code 작업 규칙

AFPK 영 플래너 챌린지 2026 출품 웹앱. 가상 고객 「김OO 부부」(LP-2026-0004)의 재무설계를 6단계 화면으로 보여준다.
배포: https://afpk-project.vercel.app (main merge 시 Vercel 자동 배포)

## 화면 구조

첫 화면은 6단계 화면이 아니라 **공개 랜딩 페이지**다. 6단계 화면은 고객 상세 경로 아래에 있고,
심사위원용 **공개 예시 경로 `/demo`** 가 따로 있다.

| 경로 | 내용 | 로그인 | 저장 |
|---|---|---|---|
| `/` | 공개 랜딩 ("LIFE, PLANNED TOGETHER") | 불필요 | — |
| `/demo` | 예시 고객 `LP-2026-0004` 의 **6단계 화면, 읽기 전용** | 불필요 | **하지 않음** |
| `/login` | 로그인. 데모 계정 `1234` / `1234` 가 화면에 표시된다 | 불필요 | — |
| `/clients` | 고객 목록·검색 | **필요** | `localStorage` |
| `/clients/new` | 신규 고객 등록 | **필요** | `localStorage` |
| `/clients/[clientId]` | 해당 고객의 **재무설계 6단계 화면** | **필요** | `localStorage` |
| `/clients/[clientId]/edit` | 고객 프로필·재무정보 수정 | **필요** | `localStorage` |
| `GET /api/market/housing`, `/api/market/vehicle` | 시세 조회 프록시 | **필요** (없으면 401) | — |

- 로그인은 서버 인증이다. `lib/auth.ts` 가 HMAC-SHA256 서명 쿠키 `lifeplan_session`(httpOnly, 8시간)을 발급하고, `app/clients/layout.tsx` 가 서버에서 세션을 확인해 없으면 `/login` 으로 redirect 한다. 브라우저 저장 기반 가짜 로그인이 아니다.
- 고객 자료는 서버에 저장되지 않는다. `lib/client-store.ts` 가 브라우저 `localStorage` 에만 넣는다. 따라서 이 로그인은 데이터 보호가 아니라 **동선 게이트**다.
- 6단계 화면 본체는 `components/preview/PersonaPreview.tsx`, 단계별 화면은 `components/screens/`.
- **공통 계산 결과는 `components/PlanContext.tsx` → `lib/household/plan-result.ts` 의 `calculateHouseholdPlan` 하나다.**
  화면·FAQ·AI·리포트가 그 결과(`plan`)만 읽는다. 화면에서 `현금흐름()`·`주거조달()`·`calculatePlan()` 을 다시 부르지 않는다.
- 사람이 고치는 모델은 가구 모델(`lib/household/types.ts` 의 `HouseholdPlanInput`)이고,
  엔진 입력(`PersonaInput`)은 `lib/household/project.ts` 가 **한 방향으로** 투영한다.
  입력을 바꿀 때는 `lib/household/sync.ts` 의 `가구반영` 을 거친다 — 두 모양이 어긋나면 다음 저장에서 되돌려진다.
- 금액 입력은 `components/ui/MoneyInput.tsx`(만원 입력 · 정수 원 저장)를 쓴다.
  `type="number"` + `step` 은 쓰지 않는다 — 80.7만원이 거부됐던 결함의 원인이다.
- 저장 버전은 `lifeplan.clients.v4` 다. 마이그레이션은 멱등이고 변환 전 원본을 백업 키에 남긴다.
- 신생아 특례 대환은 **어디서도 호출하지 않는다** (팀 결정 D4). `lib/calc/improve.ts` 는 자격 판단 모듈로만 남긴다.

### 공개 예시 경로 `/demo` — 건드릴 때 지킬 것

`app/demo/page.tsx` → `components/portal/DemoWorkspace.tsx` → 기존 `PersonaPreview`.
심사위원이 계정 없이 6단계를 전부 보는 경로다.

- `/clients/*` **밖**에 둔다. 거기로 옮기면 로그인 게이트에 걸려 목적이 사라진다.
- `lib/client-store.ts`(=`localStorage`)를 쓰지 않는다. `sampleClient()` 를 `useState` 로만 들고
  있어 값을 바꿔도 저장되지 않고 새로고침하면 초기값으로 돌아온다. 플래너가 저장한 자료와 섞이면 안 된다.
- 되는 것: 1~6단계 이동, 가정값 슬라이더, 노후 패널, 재무목표 표시, 체크리스트 토글, 인쇄.
  되지 않는 것: 저장, 고객 목록·등록·수정, 시세 조회.
- 읽기 전용 여부는 `PlanContext` 의 `readOnly` 로 전달한다. 화면에 로그인이 필요한 링크를 새로
  넣을 때는 `readOnly` 일 때 숨긴다.
- 상단 「예시 고객 · 읽기 전용 데모」 배지와 안내 문구는 `lib/demo.ts` 에 있다.

## 환경변수

모두 **서버에서만** 읽는다. 브라우저·`localStorage`·로그·커밋에 넣지 않는다.
`.env` 는 커밋하지 않는다 — 변수명과 발급 안내만 `.env.example` 에 둔다.

| 이름 | 용도 | 없거나 잘못되면 |
|---|---|---|
| `LIFEPLAN_SESSION_SECRET` | 세션 쿠키 HMAC 서명 키 | **운영은 로그인 차단**, 개발은 임시 키 + 콘솔 경고 |
| `MOLIT_REAL_ESTATE_API_KEY` | 아파트 매매 실거래가 조회 | 운영은 조회 설정 안내(503), 개발은 「데모 데이터」 fixture |
| `VEHICLE_MARKET_PROVIDER` | 자동차 시세 provider 선택 | `manual` 로 동작 |

`LIFEPLAN_SESSION_SECRET` 이 없거나 빈 문자열이거나 **32자 미만**이면

- 개발 모드: 프로세스별 임시 임의 키 + 콘솔 경고 1회. 서버를 재시작하면 로그인이 풀린다.
- 운영(production): 로그인을 막고 「서버 설정 필요」를 안내한다. 추측 가능한 키로 세션을
  발급하는 것보다 막는 쪽이 안전하다. `/demo` 는 세션을 쓰지 않으므로 이 상태에서도 열린다.
- 이 정책은 `lib/__tests__/auth-secret.test.ts` 가 고정한다. 느슨하게 바꾸지 않는다.

## 먼저 읽을 것
- docs/SPEC.md — 구현 명세(화면 ↔ 재무설계 6단계 매핑, 계산 규칙)
- docs/VERIFICATION.md — 엑셀 대조·1차 출처 대조·노후 모델 수정 기록 (대회 부록의 원천)
- docs/PR_BODY.md — 지금까지의 변경 요약
- docs/HANDOFF.md — 대회·페르소나·분석 결과·경로 구조·환경변수·남은 일 인수인계
- docs/LOCAL-PREVIEW.md — 포털·로그인·저장 구조
- docs/ROADMAP-goals.md — 고객별 재무목표 작업의 지시 전문과 진행 상태
- README.md — 실행·배포 방법

## 반드시 지킬 것
- main 에서 직접 작업하지 않는다. 새 브랜치 → PR → merge.
- lib/calc 의 엑셀 대조 대상(income·equity·housing·cashflow)은 수정하지 않는다. 엑셀 대조 테스트는 항상 통과해야 한다.
  - 예외: 자녀 수 0/1/2명 지원처럼 수정이 불가피하면, **자녀 2명 기본값에서 엑셀 대조 46개가 1원도 달라지지 않는 것**을 확인한 뒤에만 고친다.
- 커밋 전: npm run lint && npm run typecheck && npm test && npm run build
- 원본 자료(xlsx·pdf·docx), .env 는 커밋하지 않는다. 실명·주민번호·계좌번호 금지.
- 대출 금액은 "규정 기반 조달 시나리오 가정"으로만 표시하고 승인 가능·불가를 판정하지 않는다.
- 장기 금액은 2026년 실질가치 기준으로 표시하고 명목은 괄호로. 수익률은 "명목"으로 명시.
- 1차 출처로 확인하지 못한 값에는 '확인 필요' 또는 '가정' 배지를 단다.
- 외부 시세·통계 값에는 출처, 기준시점, 조회시각, 참고용 안내를 함께 표시한다. 예측이나 매수 추천으로 표현하지 않는다.
- DB·외부 API·환경변수를 추가하려면 먼저 사용자에게 묻는다.
- 외부 API 인증키는 서버에서만 읽는다. 브라우저·localStorage·로그·커밋에 넣지 않는다.

## Next.js 16

`AGENTS.md` 는 `next dev` 가 자동 생성하며 gitignore 대상이다. Next 16 API 는 학습 데이터와 다를 수 있으므로 구현 전 `node_modules/next/dist/docs/` 의 해당 가이드를 확인한다.

## 원본 자료

**`C:\dev\afpk 찐막\자료\` (엑셀 v4 포함, 커밋 금지)** — 저장소 바로 옆 폴더다.
저장소 안으로 복사하지 않는다. 폴더가 없는 노트북에서는 `lib/data` 와
`docs/VERIFICATION.md` 를 기준으로 작업한다 — 필요한 값은 전부 옮겨져 있고
각 값에 원본 셀 주소가 주석으로 남아 있다.
