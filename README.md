# AFPK-Project

라이프플랜 AI의 예비부부 페르소나 기반 디자인 시안입니다.

## 실행

Node.js 20 이상에서 실행합니다.

```bash
npm ci
npm run dev
```

브라우저에서 http://localhost:3000 을 엽니다. 로그인이나 API 키가 필요하지 않습니다.

## 화면 구성

- 재무진단: 자산 요약, 생애 이벤트, 주거비 비교
- 재무정보: 기본 정보 입력 폼과 자산·지출 표
- AI 상담: 예시 대화와 상담 정보
- 주거안 비교: 전세·반전세·월세·매수 카드
- 실행·점검: 실행 체크리스트와 월별 점검 폼
- 내 리포트: 상담 결과 문서 레이아웃

메뉴 이동만 가능합니다. 저장·재계산·AI 호출·다운로드 기능은 연결하지 않았으며, 입력창은 읽기 전용입니다. 금액은 제공된 페르소나 현금흐름표의 정적 예시값입니다.

## 개발 확인

```bash
npm run lint
npm run typecheck
npm run build
```

화면 구현은 `components/preview/PersonaPreview.tsx`, 스타일은 `components/preview/preview.module.css`, 첫 화면 진입점은 `app/page.tsx`입니다.

기존 `lifeplan-ai` 저장소의 `9e9c7c8` 커밋에서 디자인과 필요한 실행 설정을 옮겼습니다.
