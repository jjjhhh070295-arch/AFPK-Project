import { assumptionOf, defaultInput, 출생연도들, 최대자녀수, type PersonaInput } from './data/persona';

export type InputKey = keyof PersonaInput;
export const customerGroups: { title: string; description: string; keys: InputKey[] }[] = [
  { title: '기본 정보와 가족 계획', description: '나이는 2026년 기준입니다. 이 버전은 직장인 남편·교원 아내를 쓰는 예비부부 설계 모델이며 자녀는 0~2명까지 지원합니다. 자녀 수를 줄이면 해당 자녀의 출생 연도는 계산에 쓰이지 않습니다.', keys: ['남편나이','아내나이','결혼까지개월','시작연도','자녀수','첫째출생연도','둘째출생연도','출생월'] },
  { title: '소득과 결혼 전 생활비', description: '금액은 원 단위로 입력해 주세요. 해당하지 않는 금액은 0을 입력합니다.', keys: ['남편세전연봉','남편비과세','남편결혼전생활비','아내월봉급','교직수당','담임수당','정액급식비','정근수당지급률','정근수당가산금','명절휴가비율','성과상여금','아내호봉2026','아내임용연도','아내결혼전생활비'] },
  { title: '현재 자산과 결혼 자금', description: '청약저축·공제회는 금융자산에 포함하고 주거 투입 자금에서는 제외합니다. 기존 계산 모델은 현재 부채 0을 가정합니다.', keys: ['남편예금','남편투자자산','남편청약저축','아내예금','아내공제회','결혼비용','축의금','양가증여','비상자금'] },
  { title: '주거 목표', description: '입력한 주택 가격과 보증금을 기준으로 주거 대안을 비교합니다.', keys: ['희망매매가','반전세보증금'] },
];
export const personalKeys = customerGroups.flatMap(g => g.keys);
export const assumptionKeys = (Object.keys(defaultInput) as InputKey[]).filter(k => !personalKeys.includes(k));
export const requiredKeys: InputKey[] = ['남편나이','아내나이','결혼까지개월','시작연도','자녀수','첫째출생연도','둘째출생연도','출생월','남편세전연봉','아내월봉급','아내호봉2026','아내임용연도','희망매매가','반전세보증금'];
const labels: Partial<Record<InputKey,string>> = { 남편나이:'남편 나이',아내나이:'아내 나이',결혼까지개월:'결혼까지 남은 기간',시작연도:'설계 시작 연도',남편세전연봉:'남편 세전 연봉',남편비과세:'남편 비과세 연소득',아내월봉급:'아내 월 기본급',아내호봉2026:'아내 현재 호봉',아내임용연도:'아내 임용 연도',희망매매가:'희망 주택 가격',반전세보증금:'반전세 보증금',남편결혼전생활비:'남편 결혼 전 월 생활비',아내결혼전생활비:'아내 결혼 전 월 생활비',남편상승률수동:'남편 임금 상승률 직접 지정',자녀수:'계획 자녀 수',첫째출생연도:'첫째 출생 예정 연도',둘째출생연도:'둘째 출생 예정 연도',출생월:'출생 예정 월',양가증여:'양가 증여 예정액',비상자금:'유보할 비상자금',남편예금:'남편 예금',아내예금:'아내 예금',남편투자자산:'남편 투자자산 평가액',남편청약저축:'남편 청약저축',아내공제회:'아내 공제회 자산' };
export function fieldLabel(key: InputKey) { return labels[key] ?? key.replaceAll('_',' '); }
export function fieldUnit(key: InputKey) { return assumptionOf(key)?.unit ?? ''; }
export function limits(key: InputKey): { min: number; max: number; step: number | 'any' } {
  if (key === '남편나이' || key === '아내나이') return { min:20,max:55,step:1 };
  if (key === '아내호봉2026') return { min:1,max:40,step:1 };
  if (key === '아내임용연도') return { min:1980,max:2026,step:1 };
  if (key === '출생월') return { min:1,max:12,step:1 };
  if (key === '자녀수') return { min:0,max:최대자녀수,step:1 };
  if (key === '시작연도') return { min:2027,max:2036,step:1 };
  if (key === '첫째출생연도' || key === '둘째출생연도') return { min:2027,max:2045,step:1 };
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
    if (key === '남편상승률수동' && value === null) continue;
    if (typeof defaultInput[key] === 'string') {
      if (typeof value !== 'string' || value !== defaultInput[key]) return `${fieldLabel(key)}을 확인해 주세요.`;
    } else {
      const { min,max,step } = limits(key);
      if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (step === 1 && !Number.isInteger(value))) return `${fieldLabel(key)}: ${min}~${max.toLocaleString()} 범위로 입력해 주세요.`;
    }
  }
  // 출생 연도 검증은 계획한 자녀 수만큼만 한다 — 쓰이지 않는 칸이 저장을 막지 않게.
  const 자녀들 = 출생연도들(input);
  if (자녀들.length >= 2 && input.둘째출생연도 < input.첫째출생연도) return '둘째 출생 연도는 첫째 출생 연도 이후로 입력해 주세요.';
  if (자녀들.length >= 1 && input.첫째출생연도 < input.시작연도) return '첫째 출생 연도는 설계 시작 연도 이후로 입력해 주세요.';
  if (input.아내임용연도 < 2026 - input.아내나이 + 20) return '아내 임용 연도와 나이를 확인해 주세요. 임용 당시 만 20세 이상이어야 합니다.';
  return null;
}
