import { assumptionOf, defaultInput, 선택값목록, 출생연도들, 최대자녀수, type PersonaInput } from './data/persona';

export type InputKey = keyof PersonaInput;

/**
 * 가구 모델(`lib/household`)이 투영해서 채우는 칸 — 일반 폼에서 직접 편집하지 않는다.
 * 사람이 고치는 값은 구성원·자녀·자산 입력이고, 이 칸들은 그 결과다.
 */
export const derivedKeys: InputKey[] = [
  '가구인원', '월생활비', '양육비적용종료나이',
  '남편은퇴나이', '아내은퇴나이', '남편연금개시나이', '아내연금개시나이', '시뮬레이션종료나이',
  '남편소득모드', '남편직접세후연액', '남편직접세전연액', '남편직접상승률',
  '아내소득모드', '아내직접세후연액', '아내직접세전연액', '아내직접상승률',
  '육아휴직적용', '자녀월양육비',
];

/** 비워 둘 수 있는(=null 을 허용하는) 칸 */
export const nullableKeys: InputKey[] = ['남편상승률수동', '양육비적용종료나이', '남편직접상승률', '아내직접상승률', '자녀월양육비'];
export const customerGroups: { title: string; description: string; keys: InputKey[] }[] = [
  { title: '기본 정보와 가족 계획', description: '나이는 2026년 기준입니다. 이 버전은 직장인 남편·교원 아내를 쓰는 예비부부 설계 모델이며 자녀는 0~2명까지 지원합니다. 자녀 수를 줄이면 해당 자녀의 출생 연도는 계산에 쓰이지 않습니다.', keys: ['남편나이','아내나이','결혼까지개월','시작연도','자녀수','첫째출생연도','둘째출생연도','출생월'] },
  { title: '소득과 결혼 전 생활비', description: '금액은 원 단위로 입력해 주세요. 해당하지 않는 금액은 0을 입력합니다.', keys: ['남편세전연봉','남편비과세','남편결혼전생활비','아내월봉급','교직수당','담임수당','정액급식비','정근수당지급률','정근수당가산금','명절휴가비율','성과상여금','아내호봉2026','아내임용연도','아내결혼전생활비'] },
  { title: '현재 자산과 결혼 자금', description: '청약저축·공제회는 금융자산에 포함하고 주거 투입 자금에서는 제외합니다. 기존 계산 모델은 현재 부채 0을 가정합니다.', keys: ['남편예금','남편투자자산','남편청약저축','아내예금','아내공제회','결혼비용','축의금','양가증여','비상자금'] },
  { title: '주거 목표', description: '입력한 주택 가격과 보증금을 기준으로 주거 대안을 비교합니다.', keys: ['희망매매가','반전세보증금'] },
];
export const personalKeys = customerGroups.flatMap(g => g.keys);
export const assumptionKeys = (Object.keys(defaultInput) as InputKey[]).filter(
  k => !personalKeys.includes(k) && !derivedKeys.includes(k),
);
export const requiredKeys: InputKey[] = ['남편나이','아내나이','결혼까지개월','시작연도','자녀수','첫째출생연도','둘째출생연도','출생월','남편세전연봉','아내월봉급','아내호봉2026','아내임용연도','희망매매가','반전세보증금'];
const labels: Partial<Record<InputKey,string>> = { 남편나이:'남편 나이',아내나이:'아내 나이',결혼까지개월:'결혼까지 남은 기간',시작연도:'설계 시작 연도',남편세전연봉:'남편 세전 연봉',남편비과세:'남편 비과세 연소득',아내월봉급:'아내 월 기본급',아내호봉2026:'아내 현재 호봉',아내임용연도:'아내 임용 연도',희망매매가:'희망 주택 가격',반전세보증금:'반전세 보증금',남편결혼전생활비:'남편 결혼 전 월 생활비',아내결혼전생활비:'아내 결혼 전 월 생활비',남편상승률수동:'남편 임금 상승률 직접 지정',자녀수:'계획 자녀 수',첫째출생연도:'첫째 출생 예정 연도',둘째출생연도:'둘째 출생 예정 연도',출생월:'출생 예정 월',양가증여:'양가 증여 예정액',비상자금:'유보할 비상자금',남편예금:'남편 예금',아내예금:'아내 예금',남편투자자산:'남편 투자자산 평가액',남편청약저축:'남편 청약저축',아내공제회:'아내 공제회 자산' };
export function fieldLabel(key: InputKey) { return labels[key] ?? key.replaceAll('_',' '); }
export function fieldUnit(key: InputKey) { return assumptionOf(key)?.unit ?? ''; }
export function limits(key: InputKey): { min: number; max: number; step: number | 'any' } {
  if (key === '남편나이' || key === '아내나이') return { min:20,max:85,step:1 };
  if (key === '가구인원') return { min:1,max:2,step:1 };
  if (key === '육아휴직적용') return { min:0,max:1,step:1 };
  if (key === '양육비적용종료나이') return { min:0,max:30,step:1 };
  if (key === '남편은퇴나이' || key === '아내은퇴나이') return { min:40,max:85,step:1 };
  if (key === '남편연금개시나이' || key === '아내연금개시나이') return { min:55,max:80,step:1 };
  if (key === '시뮬레이션종료나이') return { min:70,max:110,step:1 };
  if (key === '아내호봉2026') return { min:1,max:40,step:1 };
  if (key === '아내임용연도') return { min:1980,max:2026,step:1 };
  if (key === '출생월') return { min:1,max:12,step:1 };
  if (key === '자녀수') return { min:0,max:최대자녀수,step:1 };
  // 정책 기준 연도(2026)도 설계 첫해가 된다. 직접 입력 소득은 2026년부터 물가를
  // 얹으므로, 하한을 2027로 두면 그 해의 고객 레코드가 저장 검증에서 버려진다.
  if (key === '시작연도') return { min:2026,max:2036,step:1 };
  // 이미 태어난 자녀의 출생 연도는 과거다. 범위를 과거까지 넓힌다.
  if (key === '첫째출생연도' || key === '둘째출생연도') return { min:1900,max:2100,step:1 };
  if (key === '결혼까지개월') return { min:0,max:120,step:1 };
  if (key === '신용대출상환기간' || key === '주담대만기') return { min:1,max:50,step:1 };
  const unit = fieldUnit(key);
  if (['%','비율'].includes(unit)) return { min:0,max:1,step:'any' };
  if (key === '희망매매가') return { min:1,max:100_000_000_000,step:1 };
  return { min:0,max:100_000_000_000,step:'any' };
}

export function validateInput(input: PersonaInput): string | null {
  for (const key of Object.keys(defaultInput) as InputKey[]) {
    const value = input[key];
    // 비워 둘 수 있는 칸: null 은 「미입력」이고 0(무입력값)과 다르다.
    if (nullableKeys.includes(key) && value === null) continue;
    if (typeof defaultInput[key] === 'string') {
      const 허용 = (선택값목록 as Partial<Record<InputKey, readonly string[]>>)[key];
      if (typeof value !== 'string') return `${fieldLabel(key)}을 확인해 주세요.`;
      if (허용 ? !허용.includes(value) : value !== defaultInput[key]) return `${fieldLabel(key)}을 확인해 주세요.`;
    } else {
      const { min,max,step } = limits(key);
      if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (step === 1 && !Number.isInteger(value))) return `${fieldLabel(key)}: ${min}~${max.toLocaleString()} 범위로 입력해 주세요.`;
    }
  }
  // 출생 연도 검증은 계획한 자녀 수만큼만 한다 — 쓰이지 않는 칸이 저장을 막지 않게.
  const 자녀들 = 출생연도들(input);
  if (자녀들.length >= 2 && input.둘째출생연도 < input.첫째출생연도) return '둘째 출생 연도는 첫째 출생 연도 이후로 입력해 주세요.';
  // **이미 태어난 자녀**는 설계 시작 연도보다 앞선 출생 연도를 갖는다 — 막지 않는다.
  // (이 검사가 있던 동안 기존 자녀가 있는 고객 레코드가 통째로 버려졌다.
  //  「계획 자녀의 출생 연도가 과거인지」는 가구 모델 검증이 본다.)
  if (자녀들.length >= 1 && (input.첫째출생연도 < 1900 || input.첫째출생연도 > input.시작연도 + 30)) {
    return '첫째 출생 연도를 확인해 주세요.';
  }
  // 임용 연도는 교원 상세 모드에서만 계산에 쓰인다 — 다른 직업·솔로 가구의 저장을 막지 않는다.
  if (input.가구인원 >= 2 && input.아내소득모드 === '교원상세' && input.아내임용연도 < 2026 - input.아내나이 + 20) {
    return '아내 임용 연도와 나이를 확인해 주세요. 임용 당시 만 20세 이상이어야 합니다.';
  }
  if (input.남편소득모드 === '직접입력' && input.남편직접세후연액 > 0 && input.남편직접세전연액 <= 0) {
    return '본인 세전 연액을 입력해 주세요. 대출 한도·DSR 계산에 필요합니다.';
  }
  if (input.가구인원 >= 2 && input.아내소득모드 === '직접입력' && input.아내직접세후연액 > 0 && input.아내직접세전연액 <= 0) {
    return '배우자 세전 연액을 입력해 주세요. 대출 한도·DSR 계산에 필요합니다.';
  }
  return null;
}
