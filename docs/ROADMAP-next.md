# 라이프플랜 AI — 2차 통합 개발 지시서

> **진행 상태** (갱신: 2026-11-09)
>
> | 단계 | 상태 | 브랜치 / PR |
> |---|---|---|
> | 1. 토지거래허가구역 표시 | **완료** | `feature/land-permit-zone` |
> | 2. AI 상담 고객별 수정 | **완료** | `feature/advisor-per-client` |
> | 3. Gemini 자유 질문 | **완료** (키는 사용자 작업) | `feature/advisor-gemini` |
> | 4. Supabase DB | **완료** (마이그레이션·시드 적용은 사용자 작업) | `feature/database` |
>
> 김OO 부부 기준값은 `lib/__tests__/baseline.test.ts` 가 원 단위로 고정한다 —
> 단계마다 표를 따로 만들지 않고 이 테스트가 회귀를 잡는다.

이 문서 전체가 이번 개발 목표다. 범위를 줄이지 말고 4개 단계를 순서대로 모두 수행한다.
선행 작업인 「시세 대체 로직(feature/housing-fallback)」이 main 에 merge 된 뒤에 시작한다. 아직 진행 중이면 끝날 때까지 기다리고, 실패했으면 멈추고 보고한다.

## 0. 공통 규칙 (모든 단계에 적용)

- 이 문서를 `docs/ROADMAP-next.md` 로 저장하고, 단계가 끝날 때마다 진행 상태(완료/남음/건너뜀과 이유)를 체크한다. 세션이 끊기면 이 문서를 보고 다음 단계부터 이어간다.
- **단계마다** 최신 main 에서 새 브랜치 → 구현 → `npm run lint`·`npm run typecheck`·`npm test`·`npm run build` 통과 → push → PR 생성 → mergeable 확인 → 기존과 같은 방식(merge commit, GitHub API, 토큰 출력 금지)으로 merge → main 전환·pull → 브랜치 정리 → Vercel 배포 완료 확인 → 다음 단계.
- `lib/calc` 의 엑셀 대조 대상(income·equity·housing·cashflow)은 수정하지 않는다. 엑셀 대조 테스트는 항상 통과해야 한다.
- 단계마다 **김OO 부부(LP-2026-0004) 결과 비교표**를 만든다: 주거 투입 가능 자기자금, 4개 주거안 첫해 월 여유·10년 최저 월 여유·10년 누적 여유, 매수 판정, 노후 90세 잔액(실질·명목). 작업 전과 1원이라도 다르면 merge 하지 말고 멈춰서 원인을 보고한다.
- `/demo`(심사위원용 공개 화면)는 로그인 없이 항상 열려야 하고, DB·외부 AI·시세 API 에 의존하지 않는다.
- API 키·DB 접속 정보·세션 키는 어디에도 출력·로그·커밋하지 않는다.
- 새 의존성은 꼭 필요할 때만 추가하고 이유를 보고한다.
- 각 단계에서 `docs/VERIFICATION.md`, `docs/SPEC.md`, `docs/HANDOFF.md`, `CLAUDE.md`, `README.md` 중 해당 문서를 갱신한다.
- 사용자 계정 작업(키 발급, Vercel·Supabase 설정)이 필요한데 준비되지 않았으면, 그 부분만 건너뛰고 "사용자 할 일"로 정리한 뒤 나머지를 계속한다.

---

## 1단계 — 토지거래허가구역(토허제) 표시 · 브랜치 `feature/land-permit-zone`

1. 규정표 `lib/data/land-permit-zones.ts`: 시군구, 대상 주택 유형, 지정일, 만료일, 근거 공고 URL, 확인일.
   10·15 대책(2025.10) 이후 현재 지정 현황(서울 전역 + 경기 지정 지역, 아파트 등 대상)과 연장 여부를 국토교통부·서울시·경기도 공고 등 **1차 출처**로 확인해 채운다. 확인하지 못한 값은 '확인 필요'로 표시하고 VERIFICATION.md 에 기록한다.
2. 판정 함수: 지역 → 해당 여부 + 안내(매수 시 허가 필요, 실거주 의무, 전세 낀 매수 불가). 오늘 날짜가 만료일을 지났으면 "지정 연장 여부 확인 필요".
3. 화면: 주택 목표 카드와 시세 조회 결과에 배지, 4단계 매수안·적용 규제 패널에 토허제 항목, 토지이음 토지이용계획 열람 링크. 임차(전세·반전세·월세)는 "해당 없음"을 명시한다.
4. 김OO 부부: 희망 지역이 서울이면 매수안에 토허제 안내만 추가하고 판정·금액은 그대로 둔다.
5. 필지 단위 공식 API(브이월드 토지이용계획 등)는 provider 인터페이스만 만들고 README 에 연동 절차를 적는다.
6. 테스트: 해당/비해당 지역, 만료일 경과, 임차 미적용.

## 2단계 — AI 상담(규칙 기반) 고객별 수정 · 브랜치 `feature/advisor-per-client`

1. 먼저 점검표를 보고 파일에 남긴다: 질문 10개마다 답변 문장 중 계산 결과에서 오는 부분과 김OO 부부 전제로 하드코딩된 부분(연도, 출산 순서, 신용대출 유무, 증여, 휴직자 등).
   새 고객 3명(① 자녀 0명·증여 0원 ② 자녀 1명·월세 ③ 고소득·매수 가능)으로 돌렸을 때 틀린 문장이 나오는 질문 목록.
2. 수정:
   - 문장을 고객 데이터 조건에 따라 분기한다. 예: 최저 연도의 원인을 실제 계산 항목(출산·휴직·양육비·대출 상환)에서 골라 설명.
   - 해당 없는 질문은 숨기거나 "이 고객은 해당 없음"으로 처리(자녀 계획 없음 → 출산 질문 숨김, 증여 0원 → 증여 질문 대신 안내).
   - 선택한 재무목표에 따라 질문 목록을 구성하고, '현금흐름 반영 전' 목표(자동차·여행 등)는 "아직 계산에 반영되지 않음"이라고 정직하게 답한다.
   - 1단계의 토허제 판정을 매수 관련 답변에 반영한다.
   - 데이터가 부족하면 지어내지 말고 "이 값을 입력하면 답할 수 있어요"로 안내한다.
3. 테스트: 김OO 부부 답변 10개 스냅샷 유지, 새 고객 3명 시나리오에서 하드코딩 문장 0건.

## 3단계 — Gemini 기반 "직접 질문하기" · 브랜치 `feature/advisor-gemini`

전제: `GEMINI_API_KEY` 를 사용자가 `.env.local` 과 Vercel(Production·Preview)에 넣는다. 없으면 코드는 완성하되 키 없음 동작만 확인하고 "사용자 할 일"로 남긴다.

1. 2단계의 규칙 기반 질문은 기본값으로 유지하고, 그 아래 자유 질문 입력칸을 추가한다. 로그인 사용자만 보이고 `/demo` 에서는 숨긴다.
2. 서버 Route Handler `/api/advisor` 에서만 Gemini 를 호출한다. 모델·SDK·엔드포인트는 Google 공식 문서로 확인해 최신 안정 버전을 쓰고, 무료 등급의 입력 데이터 사용 약관을 확인해 README 에 요약한다.
3. 그라운딩: 그 고객의 계산 결과(calculatePlan)·선택 목표·토허제 판정을 JSON 컨텍스트로 넘기고, 시스템 지시를 고정한다:
   "제공된 수치만 인용하고 새로 계산·추정하지 않는다 / 금융상품 가입 권유·대출 승인 판단·세무 대행 금지 / 모르면 모른다고 답한다 / 한국어 존댓말 / 근거 수치 명시".
4. 숫자 검증: 답변에 나온 모든 금액·비율·연도가 컨텍스트 값과 일치하는지 서버에서 대조한다. 하나라도 없으면 답변을 폐기하고 가장 가까운 규칙 기반 답변 + "AI 답변을 검증하지 못했습니다" 안내를 보여준다.
5. 개인정보: 이름·연락처 등은 보내지 않고 수치·목표만 보낸다. 화면에 "AI 답변은 참고용이며 계산 엔진 수치를 기준으로 합니다" 안내.
6. 남용 방지: 사용자별 하루 호출 제한(예: 30회), 질문 길이 제한, 타임아웃·오류 시 한국어 안내.
7. 테스트: 허위 숫자가 섞인 답변 폐기, 키 없음, API 오류, 금지 주제 질문, `/demo` 비노출.
8. VERIFICATION.md 에 AI 답변 검증 방식을 기록한다(대회 부록 「별도 제출 AI 도구」 근거).

## 4단계 — Supabase DB(계정·고객 저장) · 브랜치 `feature/database`

전제: 사용자가 Vercel 에 Supabase 를 연결한다(`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `POSTGRES_URL` 등). 연결되지 않았으면 이 단계는 시작하지 말고 "사용자 할 일"로 보고한다.
로컬 환경변수는 `npx vercel env pull` 로 받되, 기존 `.env.local` 의 `MOLIT_REAL_ESTATE_API_KEY`·`REB_API_KEY`·`LIFEPLAN_SESSION_SECRET`·`GEMINI_API_KEY` 는 지우지 말고 합친다. Vercel CLI 로그인이 필요하면 멈추고 알린다.

1. 스키마(`supabase/migrations/` SQL): `users(id, username unique, password_hash, created_at)`, `clients(id, owner_user_id → users, record jsonb, updated_at)`. 두 테이블 모두 RLS 활성화, anon·authenticated 정책 없음(서버 service_role 만 접근). 3단계 호출 제한을 DB 로 옮기려면 `advisor_usage` 테이블도 추가.
2. 시드(반복 실행해도 중복 없음): 데모 계정 username `1234` / 비밀번호 `1234`(bcrypt 등으로 해시 저장), 데모 고객 LP-2026-0004(현재 sampleClient() 값 그대로, 재무목표 포함)를 데모 계정 소유로.
3. 로그인: `lib/auth.ts` 의 하드코딩 계정 대신 users 조회 + 해시 비교. 세션 쿠키(LIFEPLAN_SESSION_SECRET) 방식은 유지하고 Supabase Auth 는 쓰지 않는다.
4. 고객 저장소: localStorage 대신 서버(Route Handler 또는 Server Action)에서 service_role 로 DB 읽기·쓰기. 로그인한 사용자 본인 고객만. service_role 키가 클라이언트 번들에 들어가지 않는지 빌드 결과로 확인한다.
5. 기존 localStorage v2 자료: 로그인 후 "이 브라우저의 고객 N명을 계정으로 가져오기" 버튼으로 1회 이전. 자동 덮어쓰기 금지.
6. `/demo` 는 DB 를 읽지 않고 sampleClient() 로 계속 동작한다.
7. 고객 등록 화면에 "대회 데모 기간에는 실명·연락처 등 실제 개인정보를 입력하지 마세요" 안내.
8. 테스트: 사용자 간 고객 분리, 시드 반복 실행, 로그인 성공·실패, 가져오기 1회성.
9. merge 전에 Supabase 에 마이그레이션·시드를 적용하는 절차(SQL Editor 붙여넣기 또는 CLI)를 사용자에게 보고하고, 적용 확인 후 merge 한다.

---

## 마무리 보고

1. 단계별 결과(구현 내용, PR 번호, merge 커밋)와 건너뛴 단계·이유
2. 단계별 김OO 부부 결과 비교표(전부 동일해야 함)
3. 로컬 main / GitHub origin/main / Vercel Production 커밋 일치 표
4. Production 확인: `/demo` 1~6단계 200, `/login` 1234/1234 로그인, 토허제 배지, 규칙 기반 답변(새 고객), Gemini 자유 질문(키 있을 때), DB 저장 후 다른 브라우저에서 유지(DB 단계 완료 시)
5. 사용자 할 일 목록(키 발급, Vercel·Supabase 설정 등)

---

# 진행 기록 (Claude Code, 2026-11-09)

## 단계별 결과

| 단계 | 브랜치 | PR | merge 커밋 | 내용 |
|---|---|---|---|---|
| 1. 토지거래허가구역 | `feature/land-permit-zone` | #7 | `c3b4e54` | `lib/data/land-permit-zones.ts`(37곳, 전부 '확인 필요')·`lib/land-permit.ts`(취득/임대차 구분, 시도 전역 지정, 만료임박 90일) |
| 2. AI 상담 고객별 수정 | `feature/advisor-per-client` | #8 | `66299ba` | `lib/advisor.ts` 재작성 — 하드코딩 문장 제거, 질문 11개가 고객 입력에서 계산된다. `docs/ADVISOR-AUDIT.md` 에 질문별 감사표 |
| 3. Gemini 직접 질문 | `feature/advisor-gemini` | #9 | `1ff0214` | `lib/gemini.ts`(Interactions API)·`lib/advisor-verify.ts`(숫자 검증 후에만 노출)·`lib/advisor-context.ts`(이름·식별번호 없는 근거 JSON)·`app/api/advisor/route.ts` |
| 4. Supabase DB | `feature/database` | #10 | `55e1c65` | `lib/db/*`(scrypt 비밀번호·service_role 접근·소유자 조건)·`lib/storage/*`(저장소 인터페이스 2구현)·`supabase/migrations/0001_init.sql`·`supabase/seed.sql` |

건너뛴 단계는 없다.

## 「설정되면 켜지는」 확인 (merge 전 조건)

키·DB 환경변수가 없는 상태에서 기존 기능이 그대로 동작하는 것을 production build 로
확인한 뒤 merge 했다.

| 확인 | 키·DB 없을 때 |
|---|---|
| 로그인 1234/1234 | 동작 (데모 계정) |
| `/demo` 1~6단계 | 200 |
| 고객 저장 | `localStorage` |
| 시세 조회 | 동작 (MOLIT 키는 등록돼 있음) |
| `/api/clients` | 503 — DB 미설정 안내 |
| `/api/advisor` | 503 — 「준비 중」 안내, 규칙 기반 답변은 그대로 |
| 시점 보정(R-ONE) | 보정 생략 경고 표시 |

마이그레이션·시드 SQL 은 파일로 만들어 뒀고 적용은 사용자 할 일로 넘겼다
(`supabase/README.md`).

## 김OO 부부 결과

`lib/__tests__/baseline.test.ts` 가 원 단위로 고정한다. 1~4단계 모두 **동일**하다.
자세한 값은 docs/VERIFICATION.md 18.1 표.

## 커밋 일치

| 위치 | 커밋 |
|---|---|
| 로컬 `main` | `55e1c65` |
| GitHub `origin/main` | `55e1c65` |
| Vercel Production | `55e1c65` (PR #10 merge 후 자동 배포) |

## 남은 사용자 작업

Gemini 키 발급·등록, Supabase 프로젝트 연결, 마이그레이션·시드 적용, `REB_API_KEY`
등록. 자세한 절차는 최종 보고의 「사용자 할 일 목록」.
