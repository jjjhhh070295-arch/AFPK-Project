# 라이프플랜 AI — Claude Code 작업 규칙

AFPK 영 플래너 챌린지 2026 출품 웹앱. 가상 고객 「김OO 부부」(LP-2026-0004)의 재무설계를 6단계 화면으로 보여준다.
배포: https://afpk-project.vercel.app (main merge 시 Vercel 자동 배포)

## 화면 구조 (팀원 포털 커밋 `d4c8545` 이후)

첫 화면은 6단계 화면이 아니라 **공개 랜딩 페이지**다. 6단계 화면은 고객 상세 경로 아래로 들어갔다.

| 경로 | 내용 | 로그인 |
|---|---|---|
| `/` | 공개 랜딩 ("LIFE, PLANNED TOGETHER") | 불필요 |
| `/login` | 로그인. 데모 계정 `1234` / `1234` 가 화면에 표시된다 | 불필요 |
| `/clients` | 고객 목록·검색 | **필요** |
| `/clients/new` | 신규 고객 등록 | **필요** |
| `/clients/[clientId]` | 해당 고객의 **재무설계 6단계 화면** | **필요** |
| `/clients/[clientId]/edit` | 고객 프로필·재무정보 수정 | **필요** |

- 로그인은 서버 인증이다. `lib/auth.ts` 가 HMAC-SHA256 서명 쿠키 `lifeplan_session`(httpOnly, 8시간)을 발급하고, `app/clients/layout.tsx` 가 서버에서 세션을 확인해 없으면 `/login` 으로 redirect 한다. 브라우저 저장 기반 가짜 로그인이 아니다.
- 고객 자료는 서버에 저장되지 않는다. `lib/client-store.ts` 가 브라우저 `localStorage` 에만 넣는다. 따라서 이 로그인은 데이터 보호가 아니라 **동선 게이트**다.
- 6단계 화면 본체는 `components/preview/PersonaPreview.tsx`, 단계별 화면은 `components/screens/`, 공통 계산 결과는 `components/PlanContext.tsx` → `lib/plan.ts` 의 `calculatePlan`.

## 환경변수

| 이름 | 용도 | 필요 여부 |
|---|---|---|
| `LIFEPLAN_SESSION_SECRET` | 세션 쿠키 HMAC 서명 키 | **Vercel 에 반드시 설정.** 없으면 `lib/auth.ts` 가 프로세스별 임의 키를 쓰므로, 람다 인스턴스가 여러 개인 Vercel 에서 **임의 로그아웃**이 발생한다 |

`.env` 는 커밋하지 않는다. 변수명과 발급 안내만 `.env.example` 에 둔다.

## 먼저 읽을 것
- docs/SPEC.md — 구현 명세(화면 ↔ 재무설계 6단계 매핑, 계산 규칙)
- docs/VERIFICATION.md — 엑셀 대조·1차 출처 대조·노후 모델 수정 기록 (대회 부록의 원천)
- docs/PR_BODY.md — 지금까지의 변경 요약
- docs/HANDOFF.md — 대회·페르소나·분석 결과·남은 일 인수인계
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
현금흐름표 엑셀 v4·페르소나 PDF는 이 노트북에 없을 수 있다. 없으면 lib/data 와 docs/VERIFICATION.md 를 기준으로 작업한다.
