/**
 * 계산 가능한 FAQ (로드맵 A4 · 11쪽).
 *
 * 11쪽이 허용한 **6개 질문만** 추천한다. 답은 전부 `PlanResult` 의 지표에서 꺼낸다 —
 * FAQ 가 자체 재계산하거나 예시 고객 기본값으로 되돌아가지 않는다.
 *
 * 필요한 입력이 없으면 **숫자를 만들지 않는다.** 누락 항목과 입력 화면을 알려 준다.
 *
 * 추천에서 **제외**하는 질문: 동년배 상위 몇 %, 미래 주가, 복잡한 증여·세금 최적화,
 * 대출 승인 보장, 확인 안 된 정책 자격. 입력만으로 검증할 수 없기 때문이다.
 */

import { formatKRW, formatMan } from '../format';
import { selectedGoals } from '../goals';
import { 지표찾기, type Metric, type PlanResult } from './plan-result';

export type FaqId = 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6';

export type Faq답 = {
  id: FaqId;
  질문: string;
  /** 계산 완료 / 입력 필요 */
  상태: '계산완료' | '입력필요';
  본문: string[];
  /** 답변이 인용한 지표 — AI 검증이 같은 대상·단위·기간으로 맞춰 본다 */
  인용: Metric[];
  /** 모자란 입력과 어디서 채우는지 */
  누락: { 항목: string; 이유: string; 구역: string }[];
  /**
   * **이 답이 실제로 쓴 값의 출처만** 담는다.
   *
   * 전에는 질문마다 고정 목록을 달아서, 저축 가능액을 묻는 답에 전세대출 보증 비교
   * 링크(S12·S13)가 붙었다. 쓰지 않은 자료를 근거로 보여 주면 안 된다.
   * 엔진이 계산한 값(현금흐름·순자산·배분)은 외부 출처가 없으므로 `계산근거` 로 적는다.
   */
  출처: string[];
  /** 외부 출처가 없는 값의 계산 근거 — 「10년 현금흐름」처럼 어디서 나왔는지 */
  계산근거: string[];
};

export type FaqDef = {
  id: FaqId;
  질문: string;
  /** 이 질문에 필요한 지표 */
  필요지표: { metricId: string; memberId?: string | null }[];
  /** 이 고객에게 해당하는 질문인지 (해당 없으면 목록에서 뺀다) */
  해당?: (r: PlanResult) => boolean;
  숨김이유?: (r: PlanResult) => string;
  답: (r: PlanResult, 인용: Metric[]) => string[];
  /** 이 답이 인용하는 외부 자료의 출처 id. 엔진 계산값만 쓰면 비워 둔다. */
  출처?: (r: PlanResult) => string[];
  /** 외부 출처가 없는 값의 계산 근거 */
  계산근거: string[];
};

const 만 = (v: number | null) => (v === null ? '계산 불가' : formatMan(v));
const 원 = (v: number | null) => (v === null ? '계산 불가' : formatKRW(v));

export const faqList: FaqDef[] = [
  {
    id: 'F1',
    질문: '이번 달 얼마를 저축할 수 있나요?',
    필요지표: [
      { metricId: 'cashflow.monthly_surplus.first_year' },
      { metricId: 'cashflow.monthly_surplus.sustainable' },
      { metricId: 'cashflow.monthly_surplus.min' },
    ],
    답: (r, 인용) => {
      const 첫해 = 인용.find(m => m.metricId === 'cashflow.monthly_surplus.first_year')?.값 ?? null;
      const 지속 = 인용.find(m => m.metricId === 'cashflow.monthly_surplus.sustainable')?.값 ?? null;
      const 최저 = 인용.find(m => m.metricId === 'cashflow.monthly_surplus.min')?.값 ?? null;
      const 본문 = [
        `세후 유입에서 확정 지출·부채 납입·주거비를 뺀 ${r.input.시작연도}년 월 여유는 ${만(첫해)}입니다.`,
      ];
      if (지속 !== null && 첫해 !== null && 지속 < 첫해) {
        본문.push(
          `다만 이 금액을 10년 내내 유지할 수는 없습니다. 월 여유가 가장 낮은 해는 ${r.cashflow.최저연도}년 ${만(최저)}이고, ` +
            `흑자 연도의 여유로 적자 연도를 메우면 **매달 ${만(지속)}** 까지는 꾸준히 떼어 둘 수 있습니다.`,
        );
        본문.push(`그래서 자산배분의 기준도 ${만(지속)}입니다 — 첫해 금액으로 계획을 짜면 ${r.cashflow.적자연도.join('·')}년에 유지할 수 없습니다.`);
      } else if (지속 !== null) {
        본문.push(`10년 내내 유지할 수 있는 금액도 월 ${만(지속)}입니다.`);
      }
      return 본문;
    },
    // 전부 엔진이 계산한 값이다 — 외부 자료를 인용하지 않는다.
    계산근거: ['10년 현금흐름 (세후 유입 − 생활비·양육비 − 주거비)', '10년 유지 가능 월 배분액 산식'],
  },
  {
    id: 'F2',
    질문: '우리 집 순자산은 얼마인가요?',
    필요지표: [
      { metricId: 'networth.total_assets' },
      { metricId: 'networth.liabilities' },
      { metricId: 'networth.net_worth' },
      { metricId: 'networth.financial_assets' },
    ],
    답: (r, 인용) => {
      const g = (id: string) => 인용.find(m => m.metricId === id)?.값 ?? null;
      const 본문 = [
        `등록한 자산을 중복 없이 합치면 총자산 ${원(g('networth.total_assets'))}, 부채 잔액 ${원(g('networth.liabilities'))}이라 순자산은 ${원(g('networth.net_worth'))}입니다.`,
        `그 가운데 금융자산은 ${원(g('networth.financial_assets'))}입니다 — 부동산은 빼고 센 금액입니다.`,
      ];
      본문.push('미래에 살 집의 목표 가격은 현재 자산에 더하지 않았습니다. 공동 보유 자산은 자산 ID 기준으로 한 번만 셉니다.');
      return 본문;
    },
    계산근거: ['고객이 등록한 자산·부채 (자산 ID 기준 1회 합산)'],
  },
  {
    id: 'F3',
    질문: '목표까지 매달 얼마가 필요하나요?',
    필요지표: [{ metricId: 'allocation.available_monthly' }],
    // 목표를 하나도 고르지 않았으면 「목표까지 매달 얼마」를 물을 대상이 없다.
    해당: r => selectedGoals(r.goals).length > 0,
    숨김이유: () => '재무목표를 선택하면 목표별 필요 적립액을 계산해 드릴 수 있어요.',
    답: r => {
      const 본문: string[] = [];
      for (const it of r.allocation.보기.항목) {
        if (it.안내) {
          본문.push(`${it.이름}: ${it.안내}`);
          continue;
        }
        const 부족 = it.부족 > 0 ? ` (목표보다 ${만(it.부족)} 모자랍니다)` : '';
        본문.push(`${it.이름}: 매달 ${만(it.추천)}${부족}`);
      }
      본문.push(`월 배분 가능액 ${만(r.allocation.보기.예산.배분가능액)} 안에서 비상자금 → 연금 → 주택 → 일반 투자금 순서로 나눴습니다.`);
      const 주택 = r.allocation.보기.주택;
      if (주택 && !주택.불가사유) {
        본문.push(`내 집 마련은 목표시점 기준 필요 자기자금 ${원(주택.필요자기자금)}, 기존 준비금을 빼면 ${원(주택.추가필요자금)}이 더 필요합니다.`);
      }
      return 본문;
    },
    계산근거: ['월 배분 가능액 (10년 유지 가능 기준)', '목표별 필요 적립액 역산 (목표금액·기한·기존 준비금)'],
  },
  {
    id: 'F4',
    질문: '은퇴 후 소득 공백이 있나요?',
    필요지표: [{ metricId: 'retirement.household_start_year' }, { metricId: 'retirement.household_gap_years' }],
    답: (r, 인용) => {
      const 공백 = 인용.find(m => m.metricId === 'retirement.household_gap_years')?.값 ?? null;
      const 본문: string[] = [];
      for (const e of r.retirement.사건) {
        if (e.은퇴연도 === null || e.연금개시연도 === null) {
          본문.push(`${e.표시명}: 은퇴 나이 또는 연금 개시 나이가 비어 있어 공백을 계산할 수 없습니다.`);
          continue;
        }
        본문.push(
          e.공백연수 && e.공백연수 > 0
            ? `${e.표시명}: ${e.은퇴연도}년 은퇴 → ${e.연금개시연도}년 연금 개시. ${e.공백연수}년 공백입니다.`
            : `${e.표시명}: ${e.은퇴연도}년 은퇴, 연금은 ${e.연금개시연도}년에 개시돼 공백이 없습니다.`,
        );
      }
      if (공백 !== null && 공백 > 0 && r.retirement.연금공백) {
        본문.push(
          `가구 전체로는 ${r.retirement.연금공백.시작}년부터 ${r.retirement.연금공백.끝}년까지 ${공백}년간 공적연금이 모두 들어오지 않습니다. 그 기간은 자산으로 버텨야 합니다.`,
        );
      }
      if (r.retirement.사건.some(e => e.연금확인 === '미확인')) {
        본문.push('예상 연금액을 확인하지 않은 구성원이 있어 「연금 미확인」 조건부 결과입니다. 공단 조회값을 넣으면 정확해집니다.');
      }
      return 본문;
    },
    // 연금 월액을 산식으로 추정했을 때만 그 산식 출처를 단다.
    출처: r => {
      const ids: string[] = [];
      if (r.retirement.사건.some(e => e.연금확인 === '추정' || e.연금확인 === '확인')) {
        ids.push('S30'); // 국민연금 노령연금 산식
        if (r.household.members.some(m => m.교원상세)) ids.push('S32'); // 공무원연금 산식
      }
      return ids;
    },
    계산근거: ['구성원별 은퇴 연도·연금 개시 연도 (입력한 나이에서 계산)'],
  },
  {
    id: 'F5',
    질문: '현재 주거안과 다른 안은 얼마나 차이나나요?',
    필요지표: [{ metricId: 'housing.own_equity' }],
    답: r => {
      const 본문: string[] = [];
      const 안들 = (['전세', '반전세', '월세'] as const).map(k => ({
        key: k,
        월: r.housing.조달[k].월주거비합계,
        누적: r.cashflow.결과.시나리오[k].최종누적여유,
      }));
      const 가벼운 = [...안들].sort((a, b) => a.월 - b.월)[0]!;
      const 많이남는 = [...안들].sort((a, b) => b.누적 - a.누적)[0]!;
      본문.push(
        `같은 기준일·같은 10년으로 비교하면 월 부담이 가장 가벼운 안은 ${가벼운.key}(${만(Math.round(가벼운.월))})이고, 10년 누적이 가장 많이 남는 안은 ${많이남는.key}(${원(Math.round(많이남는.누적))})입니다.`,
      );
      본문.push(
        안들
          .map(a => `${a.key} 월 ${만(Math.round(a.월))} · 10년 누적 ${원(Math.round(a.누적))}`)
          .join(' / '),
      );
      본문.push(`현재 고른 안은 ${r.scenarioId}입니다. 대출 금액은 규정 기반 조달 시나리오 가정이고 승인 가능·불가를 판정하지 않습니다.`);
      return 본문;
    },
    // 월 주거비에 대출 금리 가정이 들어간다 — 그 금리의 출처만 단다.
    출처: r => (r.housing.조달[r.scenarioId as '반전세'].주대출실행액 > 0 ? ['S19'] : []),
    계산근거: ['주거안별 조달 구성과 10년 현금흐름 (같은 기준일·같은 기간)'],
  },
  {
    id: 'F6',
    질문: '이 배분안을 실행할 수 있나요?',
    필요지표: [{ metricId: 'allocation.available_monthly' }],
    답: r => {
      const 가능 = r.allocation.보기.예산.배분가능액;
      const 합계 = r.allocation.보기.항목.reduce((s, it) => s + r.allocation.보기.금액[it.키], 0);
      const 본문 = [
        합계 <= 가능
          ? `배분 합계 ${만(합계)}은 월 배분 가능액 ${만(가능)} 안에 들어옵니다. 실행할 수 있습니다.`
          : `배분 합계 ${만(합계)}이 월 배분 가능액 ${만(가능)}을 ${만(합계 - 가능)} 넘습니다. 그만큼 줄여야 실행할 수 있습니다.`,
      ];
      if (r.cashflow.적자연도.length > 0) {
        본문.push(
          `${r.cashflow.적자연도.join('·')}년은 월 여유가 음수입니다. 이 배분액은 흑자 연도의 여유로 그 해를 메운다는 전제이고, 비상자금을 먼저 채워 두어야 합니다.`,
        );
      }
      const 미충족 = r.allocation.리포트.미충족;
      if (미충족.length > 0) {
        본문.push(`아직 못 채운 목표: ${미충족.map(m => m.이름).join(' · ')}`);
      }
      본문.push(
        r.allocation.보기.적용 !== null
          ? '지금 보이는 금액은 「배분안 적용」으로 확정한 값입니다.'
          : '지금 보이는 금액은 추천값입니다. 「배분안 적용」을 누르면 실행 계획에 들어갑니다.',
      );
      return 본문;
    },
    계산근거: ['월 배분 가능액과 적용 배분액', '목표별 미충족 금액'],
  },
];

/** 추천에서 제외하는 질문과 이유 (11쪽). 화면에 그대로 보여 준다. */
export const 제외질문 = [
  { 질문: '동년배 상위 몇 %인가요?', 이유: '비교 대상 집단의 분포를 이 입력만으로 검증할 수 없습니다. 통계 평균과의 단순 비교는 2단계 재무정보 화면에서 출처와 함께 봅니다.' },
  { 질문: '앞으로 주가가 어떻게 될까요?', 이유: '미래 가격은 예측하지 않습니다. 수익률은 명목 가정값으로만 다룹니다.' },
  { 질문: '증여세를 가장 적게 내는 방법은?', 이유: '복잡한 증여·세금 최적화는 상담 범위 밖입니다. 비과세 한도와 요건만 출처와 함께 알려 드립니다.' },
  { 질문: '이 대출은 승인될까요?', 이유: '승인 여부는 금융기관이 판단합니다. 화면의 대출 금액은 규정 기반 조달 시나리오 가정입니다.' },
  { 질문: '이 정책 지원을 받을 수 있나요?', 이유: '확인하지 않은 정책 자격은 판정하지 않습니다. 요건은 해당 기관에서 확인해야 합니다.' },
];

// ---------------------------------------------------------------------------
// 실행
// ---------------------------------------------------------------------------

function 지표모으기(r: PlanResult, def: FaqDef): { 인용: Metric[]; 누락: Faq답['누락'] } {
  const 인용: Metric[] = [];
  const 누락: Faq답['누락'] = [];
  for (const need of def.필요지표) {
    const m = 지표찾기(r, need.metricId, need.memberId ?? null);
    if (!m || m.값 === null || m.상태 === '입력필요') {
      누락.push({
        항목: m?.라벨 ?? need.metricId,
        이유: m?.근거 ?? '계산에 필요한 값이 없습니다.',
        구역: 구역추정(need.metricId),
      });
      continue;
    }
    인용.push(m);
  }
  return { 인용, 누락 };
}

/** 어느 입력 구역으로 보내야 하는지 — 「입력 화면 이동」 링크에 쓴다. */
function 구역추정(metricId: string): string {
  if (metricId.startsWith('networth')) return 'assets';
  if (metricId.startsWith('retirement')) return 'members';
  if (metricId.startsWith('housing')) return 'housing';
  if (metricId.startsWith('cashflow')) return 'expenses';
  return 'members';
}

/** 이 고객에게 보여 줄 FAQ 목록. */
export function faq답들(r: PlanResult): Faq답[] {
  const out: Faq답[] = [];
  for (const def of faqList) {
    if (def.해당 && !def.해당(r)) continue;
    const { 인용, 누락 } = 지표모으기(r, def);
    const 상태 = 누락.length === 0 ? '계산완료' : '입력필요';
    out.push({
      id: def.id,
      질문: def.질문,
      상태,
      // 입력이 모자라면 **숫자를 만들지 않는다.** 누락 안내만 보여 준다.
      본문: 상태 === '계산완료' ? def.답(r, 인용) : [
        '이 질문에 답하려면 아래 입력이 필요합니다. 값을 만들어 답하지 않습니다.',
        ...누락.map(n => `· ${n.항목} — ${n.이유}`),
      ],
      인용,
      누락,
      // 계산하지 못한 질문에는 출처를 달지 않는다 — 쓰지 않은 자료다.
      출처: 상태 === '계산완료' ? (def.출처?.(r) ?? []) : [],
      계산근거: 상태 === '계산완료' ? def.계산근거 : [],
    });
  }
  return out;
}

/** 목록에서 뺀 질문과 이유. */
export function 숨긴faq(r: PlanResult): { 질문: string; 이유: string }[] {
  return faqList
    .filter(def => def.해당 && !def.해당(r))
    .map(def => ({ 질문: def.질문, 이유: def.숨김이유?.(r) ?? '이 고객에게는 해당하지 않습니다.' }));
}

/** 하나만 골라서 답한다. */
export function faq답(r: PlanResult, id: FaqId): Faq답 | undefined {
  return faq답들(r).find(a => a.id === id);
}
