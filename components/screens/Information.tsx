import s from "../preview/preview.module.css";
import Icon from "../ui/Icon";
import Button from "../ui/Button";
import Heading from "../ui/Heading";
import { assets } from "./previewData";

const steps = ["기본 정보", "소득·지출", "자산·부채", "목표·선호"];

const profile: [string, string][] = [
  ["본인 나이", "32세"],
  ["배우자 나이", "31세"],
  ["본인 직업", "사기업 재직 · 5년차"],
  ["배우자 직업", "교사 · 14호봉"],
  ["결혼 예정", "2027년 4월 (가정)"],
  ["현재 주거 형태", "추가 확인 필요"],
  ["첫째 출산 계획", "2028년 (가정)"],
  ["둘째 출산 계획", "2030년 (가정)"],
];

const expenses: [string, string][] = [
  ["고정성 지출", "97만원"],
  ["변동 지출", "217만원"],
  ["비정기 지출 월환산", "45만원"],
];

export default function Information() {
  return (
    <>
      <div className={s.steps}>
        {steps.map((v, i) => (
          <span key={v}>
            <b>0{i + 1}</b>
            {v}
          </span>
        ))}
      </div>

      <section className={s.panel}>
        <Heading tag="PROFILE" title="두 분의 이야기를 알려주세요">
          <span className={s.badge}>결혼 준비기</span>
        </Heading>
        <div className={s.form}>
          {profile.map(([k, v]) => (
            <label key={k}>
              {k}
              <input readOnly value={v} />
            </label>
          ))}
        </div>
      </section>

      <div className={s.grid}>
        <section className={s.panel}>
          <Heading tag="ASSETS" title="현재 보유 자산" />
          <div className={s.table}>
            <table>
              <thead>
                <tr>
                  <th>항목</th>
                  <th>금액</th>
                  <th>구분</th>
                </tr>
              </thead>
              <tbody>
                {assets.map((row) => (
                  <tr key={row[0]}>
                    {row.map((v) => (
                      <td key={v}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={s.panel}>
          <Heading tag="MONTHLY EXPENSES" title="결혼 후 생활비" />
          {expenses.map(([k, v]) => (
            <div className={s.detail} key={k}>
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
          <div className={s.total}>
            <span>월 합계</span>
            <b>359만원</b>
          </div>
          <p className={s.note}>2027년 기준 예시 · 주거비·자녀 양육비 별도</p>
        </section>
      </div>

      <div className={s.actions}>
        <span>입력창과 버튼의 배치를 확인하는 화면입니다.</span>
        <Button primary>
          정보 저장하기 <Icon kind={8} size={16} />
        </Button>
      </div>
    </>
  );
}
