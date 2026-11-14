import { describe, expect, it } from 'vitest';
import { calculatePlan, defaultSettings, sampleClient } from '../plan';
import { defaultInput } from '../data/persona';
import { validateInput } from '../client-fields';
import { 은퇴시뮬레이션 } from '../calc/retirement';

describe('고객별 설계와 리포트 공통 결과', () => {
  it('예시 고객은 등록 입력 검증을 통과한다', () => {
    expect(validateInput(defaultInput)).toBeNull();
  });
  // A7·D4: 신생아 특례 대환을 기본 계산에서 뺐다. 결과에 「개선」 항목이 없다.
  it('기본 계산에 신생아 특례 혜택을 더하지 않는다', () => {
    const r = calculatePlan(defaultInput, defaultSettings());
    expect('개선' in r).toBe(false);
    // 대환 금리를 바꿔도 결과가 달라지지 않는다 — 계산에 쓰이지 않는다
    const 금리바꿈 = calculatePlan(defaultInput, { ...defaultSettings(), 대환금리: .018 });
    expect(금리바꿈.선택노후.최종잔액).toBe(r.선택노후.최종잔액);
  });
  it('노후 결과에 수익률·충격·생활비·연금조회값·DB 설정을 모두 전달한다', () => {
    const settings = { ...defaultSettings(), 투자수익률: .05, 노후충격: true, 생활비방식: '패널' as const, 생활수준: '최소' as const, 보수적연금: true, 퇴직연금설정: { 유형: 'DB' as const }, 연금override: { 국민: 1_500_000, 공무원: 2_500_000 } };
    const result = calculatePlan(defaultInput, settings);
    const expected = 은퇴시뮬레이션(defaultInput, '반전세', .05, { 생활비방식:'패널', 생활수준:'최소', 보수적연금:true, 충격적용:true, 퇴직급여반영:true, 퇴직연금:{유형:'DB'}, 연금:{국민연금월액:1_500_000,공무원연금월액:2_500_000} });
    expect(result.선택노후).toEqual(expected);
    expect(result.선택노후.국민연금월액).toBe(1_500_000);
    expect(result.선택노후.공무원연금월액).toBe(2_500_000);
    expect(result.선택노후.은퇴시점자산).not.toBe(calculatePlan(defaultInput, defaultSettings()).선택노후.은퇴시점자산);
  });
  it('퇴직급여 제외 설정과 선택한 주거안을 반영한다', () => {
    const result = calculatePlan(defaultInput, { ...defaultSettings(), selected:'월세', 퇴직급여반영:false });
    expect(result.선택노후.퇴직급여반영).toBe(false);
    expect(result.선택노후.남편퇴직급여).toBe(0);
  });
  it('각 고객의 기본 입력·설정·체크리스트가 별도 객체이다', () => {
    const a = sampleClient(); const b = sampleClient();
    a.input.남편예금 = 99; a.settings.연금override.국민 = 10; a.checklist.T1 = true;
    expect(b.input.남편예금).toBe(defaultInput.남편예금);
    expect(b.settings.연금override.국민).toBeNull();
    expect(b.checklist.T1).toBeUndefined();
    expect(a.initialInput.남편예금).toBe(defaultInput.남편예금);
  });
  it('불가능한 나이·출생순서·분모 0 기간·숫자가 아닌 입력을 거절한다', () => {
    for (const patch of [{남편나이:-1},{둘째출생연도:2027},{주담대만기:0},{희망매매가:NaN}]) expect(validateInput({...defaultInput,...patch})).not.toBeNull();
  });
});
