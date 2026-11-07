import s from "../preview/preview.module.css";

export default function Heading({
  tag,
  title,
  children,
}: {
  tag: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={s.heading}>
      <div>
        <span className={s.eyebrow}>{tag}</span>
        <h2>{title}</h2>
      </div>
      {children}
    </div>
  );
}
