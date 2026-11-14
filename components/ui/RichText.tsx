/**
 * 답변 문구 렌더러.
 *
 * `**강조**` 마크다운을 `<strong>` 으로 바꾼다. **별표를 화면에 그대로 내보내지
 * 않는다** — 규칙 기반 답변·FAQ·AI 응답에 마크다운이 섞여 오기 때문이다.
 *
 * 답변·경고를 출력하는 모든 화면이 이 컴포넌트를 쓴다.
 */

import { 강조조각 } from '../../lib/format';

export default function RichText({ children }: { children: string }) {
  return (
    <>
      {강조조각(children).map((조각, i) =>
        조각.강조 ? <strong key={i}>{조각.글}</strong> : <span key={i}>{조각.글}</span>,
      )}
    </>
  );
}
