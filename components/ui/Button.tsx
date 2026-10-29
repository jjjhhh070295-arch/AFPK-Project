import s from "../preview/preview.module.css";

export default function Button({
  children,
  primary = false,
}: {
  children: React.ReactNode;
  primary?: boolean;
}) {
  return (
    <button disabled type="button" title="화면 시안용 버튼입니다" className={primary ? s.primary : s.button}>
      {children}
    </button>
  );
}
