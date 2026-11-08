import u from "./ui.module.css";

const classFor: Record<string, string> = {
  확정: u.s확정 ?? "",
  공식: u.s공식 ?? "",
  통계: u.s통계 ?? "",
  가정: u.s가정 ?? "",
  확인필요: u.s확인필요 ?? "",
  "확인 필요": u.s확인필요 ?? "",
  미확정: u.s미확정 ?? "",
  "적용 불가": u.s미확정 ?? "",
  "설계 중": u.s설계중 ?? "",
};

/** 확정 / 가정 / 확인필요 상태 배지 */
export function StatusBadge({ status }: { status: string }) {
  return <span className={`${u.status} ${classFor[status] ?? u.s가정}`}>{status}</span>;
}

/** 엑셀 v4 에 아직 반영되지 않은 값임을 알리는 배지 */
export function V5Badge({ title }: { title?: string }) {
  return (
    <span className={u.v5} title={title}>
      v5 반영 예정
    </span>
  );
}
