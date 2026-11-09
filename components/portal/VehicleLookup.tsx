'use client';

/**
 * 자동차 구매 목표의 시세 확인 UI.
 *
 * 실시간 연동은 없다. 서버 provider(`/api/market/vehicle`)를 불러 안내와 공식
 * 조회 링크를 받고, 사용자가 자동차365에서 확인한 금액을 직접 적어
 * 「이 금액 적용」을 눌러야 목표금액이 바뀐다.
 */

import { useState } from 'react';
import { formatKRW } from '@/lib/format';
import type { FinancialGoal, GoalAmountSource, VehicleDetails } from '@/lib/goals';
import type { VehicleMarketResult } from '@/lib/market/vehicle';
import g from './goals.module.css';

type Props = {
  goal: FinancialGoal & { type: 'vehicle' };
  onApply: (금액: number, source: GoalAmountSource) => void;
};

type 상태 =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; 메시지: string }
  | { kind: 'ok'; 결과: VehicleMarketResult };

export default function VehicleLookup({ goal, onApply }: Props) {
  const d: VehicleDetails = goal.details;
  const [상태, set상태] = useState<상태>({ kind: 'idle' });

  async function 확인() {
    set상태({ kind: 'loading' });
    const params = new URLSearchParams({ kind: d.구분 });
    if (d.제조사.trim()) params.set('maker', d.제조사.trim());
    if (d.대표차명.trim()) params.set('model', d.대표차명.trim());
    if (d.모델.trim()) params.set('trim', d.모델.trim());
    if (d.연식 !== null) params.set('year', String(d.연식));
    if (d.예상가격 !== null) params.set('price', String(d.예상가격));
    try {
      const res = await fetch(`/api/market/vehicle?${params.toString()}`);
      const body = await res.json();
      if (!res.ok) {
        set상태({ kind: 'error', 메시지: body?.오류 ?? '조회에 실패했습니다.' });
        return;
      }
      set상태({ kind: 'ok', 결과: body.결과 });
    } catch {
      set상태({ kind: 'error', 메시지: '네트워크 오류로 조회하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.' });
    }
  }

  function source(결과: VehicleMarketResult, 라벨: string): GoalAmountSource {
    return {
      kind: 결과.수동 ? 'manual' : 'market-lookup',
      label: 결과.수동 ? `${라벨} (자동차365 확인 후 직접 입력)` : `${결과.출처} · ${라벨}`,
      url: 결과.링크[0]?.url,
      checkedAt: 결과.조회시각,
    };
  }

  return (
    <div className={g.lookup}>
      <div className={g.lookupActions}>
        <button type="button" className={g.apply} onClick={확인} disabled={상태.kind === 'loading'}>
          {상태.kind === 'loading' ? '확인 중…' : '시세 확인 방법 보기'}
        </button>
      </div>

      {상태.kind === 'error' && <p role="alert" className={g.lookupError}>{상태.메시지}</p>}

      {상태.kind === 'ok' && (
        <div className={g.lookupResult}>
          <div className={g.lookupHead}>
            <div>
              <b>
                시세 확인 안내
                {상태.결과.수동 && <span className={g.demo}>실시간 조회 없음</span>}
              </b>
              <small>
                provider: {상태.결과.provider} · 출처: {상태.결과.출처}
                <br />확인 {new Date(상태.결과.조회시각).toLocaleString('ko-KR')}
              </small>
            </div>
          </div>

          <p className={g.warn} role="status">
            {상태.결과.안내.map((줄, i) => (
              <span key={i}>{i > 0 && <br />}{줄}</span>
            ))}
          </p>

          <div className={g.lookupActions}>
            {상태.결과.링크.map(링크 => (
              <a key={링크.url} className={g.apply} href={링크.url} target="_blank" rel="noreferrer noopener">
                {링크.라벨} ↗
              </a>
            ))}
          </div>

          {상태.결과.시세.length > 0 ? (
            <div className={g.lookupActions}>
              {상태.결과.시세.map(q => (
                <button key={q.라벨} type="button" className={g.apply} onClick={() => onApply(q.금액, source(상태.결과, q.라벨))}>
                  이 금액 적용 — {q.구분} {formatKRW(q.금액)}
                </button>
              ))}
            </div>
          ) : (
            <p className={g.sourceNote}>
              위 상세 입력의 「예상 가격」을 채우면 「이 금액 적용」 버튼이 나타납니다.
              누르기 전에는 목표금액이 바뀌지 않습니다.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
