/**
 * Gemini 에 넘길 그라운딩 컨텍스트.
 *
 * **개인정보를 넣지 않는다.** 이름·고객코드·연락처는 빼고 수치·목표·판정만 넣는다
 * (지시서 3-5). 무료 등급 약관상 Google 이 입력을 제품 개선에 쓸 수 있고 사람이
 * 검토할 수 있으므로(docs/VERIFICATION.md 15절) 넣는 것을 최소화한다.
 *
 * 여기서 만든 값이 곧 **숫자 검증의 허용 집합**이 된다 — 컨텍스트에 없는 수치가
 * 답변에 나오면 폐기한다(`lib/advisor-verify.ts`).
 */

import { calculatePlan, type ClientRecord } from './plan';
import { 결혼시점자기자금 } from './calc/equity';
import { 주거조달 } from './calc/housing';
import { 현금흐름 } from './calc/cashflow';
import { goalDefinition, selectedGoals, 주택지역 } from './goals';
import { 토허제판정 } from './land-permit';
import type { 주거선택 } from './advisor';

export type 그라운딩컨텍스트 = Record<string, unknown>;

/**
 * 고객 한 명의 계산 결과를 JSON 컨텍스트로 만든다.
 *
 * @param 오늘 토허제 판정 기준일 (테스트가 주입)
 */
export function 컨텍스트만들기(client: ClientRecord, 오늘?: Date): 그라운딩컨텍스트 {
  const p = client.input;
  const settings = client.settings;
  const selected = settings.selected as 주거선택;
  const plan = calculatePlan(p, settings);
  const eq = 결혼시점자기자금(p);
  const h = 주거조달(p);
  const cf = 현금흐름(p);
  const 토허 = 토허제판정(null, '매매', 오늘, 주택지역(client.goals));

  const 주거안 = (key: keyof typeof h) => ({
    필요액_원: Math.round(h[key].필요액),
    주담대_원: Math.round(h[key].주대출실행액),
    신용대출_원: Math.round(h[key].신용대출),
    미해결부족분_원: Math.round(h[key].미해결부족분),
    월주거비_원: Math.round(h[key].월주거비합계),
    세후월소득대비: h[key].세후월소득대비,
    DSR: h[key].DSR,
    판정: h[key].판정,
  });

  const 시나리오 = (key: 주거선택) => ({
    첫해월여유_원: Math.round(cf.시나리오[key].첫해월여유),
    최저월여유_원: Math.round(cf.시나리오[key].최저월여유),
    최저연도: cf.시나리오[key].최저연도,
    십년누적여유_원: Math.round(cf.시나리오[key].최종누적여유),
  });

  return {
    안내: '이 안의 수치만 인용하세요. 새로 계산하거나 추정하지 마세요. 개인 식별 정보는 제공되지 않습니다.',
    기준: {
      결혼연도: p.시작연도,
      남편나이: p.남편나이,
      아내나이: p.아내나이,
      자녀수: p.자녀수,
      물가상승률: p.물가상승률,
      장기금액기준: '2026년 실질가치. 명목은 따로 표시된 값만 씁니다.',
    },
    소득자산: {
      남편세전연봉_원: p.남편세전연봉,
      현재금융자산_원: Math.round(eq.현재금융자산),
      주거투입가능자기자금_원: Math.round(eq.합계),
      결혼비용_원: p.결혼비용,
      양가증여_원: p.양가증여,
      축의금_원: p.축의금,
      비상자금_원: p.비상자금,
      희망매매가_원: p.희망매매가,
    },
    주거안: {
      전세: 주거안('전세'),
      반전세: 주거안('반전세'),
      월세: 주거안('월세'),
      매수: 주거안('매수'),
    },
    현금흐름10년: {
      전세: 시나리오('전세'),
      반전세: 시나리오('반전세'),
      월세: 시나리오('월세'),
    },
    고객이고른주거안: selected,
    노후: {
      수익률가정_명목: settings.투자수익률,
      구십세잔액_실질_원: Math.round(plan.선택노후.최종잔액실질),
      구십세잔액_명목_원: Math.round(plan.선택노후.최종잔액),
      은퇴시점자산_실질_원: Math.round(plan.선택노후.은퇴시점자산실질),
      소진나이: plan.선택노후.소진나이,
      국민연금월액_원: Math.round(plan.선택노후.국민연금월액),
      공무원연금월액_원: Math.round(plan.선택노후.공무원연금월액),
    },
    적자연도: plan.적자,
    선택한목표: selectedGoals(client.goals).map(g => ({
      이름: goalDefinition(g.type).이름,
      목표시점: g.targetDate,
      목표금액_원: g.targetAmount,
      우선순위: g.priority,
      계산반영: goalDefinition(g.type).계산반영,
      ...(goalDefinition(g.type).계산반영 ? {} : { 주의: '이 목표는 아직 현금흐름 계산에 반영되지 않았습니다.' }),
    })),
    토지거래허가구역: {
      해당: 토허.해당,
      요약: 토허.요약,
      상태: 토허.상태,
      확인필요: 토허.확인필요,
      주의: '지정 내용은 1차 출처로 확인하지 못했습니다. 허가 가능·불가를 판정하지 마세요.',
    },
    상담범위밖: ['금융상품 가입 권유', '특정 종목·상품 추천', '대출 승인 여부 판정', '세무 대행'],
  };
}
