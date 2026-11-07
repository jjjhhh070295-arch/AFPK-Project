/**
 * 엑셀 재무 함수 이식. 부호 규약까지 엑셀과 맞춘다.
 * 원본 수식은 PMT(rate, nper, -pv) / PV(rate, nper, -pmt) 형태로 음수 pv·pmt 를
 * 넣어 양수 결과를 받으므로, 여기서도 같은 규약으로 호출한다.
 */

/** 엑셀 PMT(rate, nper, pv) — 기말 납입(type=0), fv=0 */
export function PMT(rate: number, nper: number, pv: number): number {
  if (nper === 0) return 0;
  if (rate === 0) return -pv / nper;
  return (-pv * rate) / (1 - Math.pow(1 + rate, -nper));
}

/** 엑셀 PV(rate, nper, pmt) — 기말 납입(type=0), fv=0 */
export function PV(rate: number, nper: number, pmt: number): number {
  if (nper === 0) return 0;
  if (rate === 0) return -pmt * nper;
  return (-pmt * (1 - Math.pow(1 + rate, -nper))) / rate;
}

/** 엑셀 MOD — 음수에서도 제수의 부호를 따른다 */
export function MOD(n: number, d: number): number {
  return n - d * Math.floor(n / d);
}
