'use client';

/**
 * 내 집 마련 목표의 실거래가 조회 UI.
 *
 * 서버 Route Handler(`/api/market/housing`)만 부른다 — 인증키는 브라우저로
 * 내려오지 않는다. 사용자가 거래를 고르거나 「중간값 적용」을 눌러야
 * 목표금액과 희망 주택 가격이 바뀐다.
 */

import { useId, useState } from 'react';
import { formatKRW } from '@/lib/format';
import type { FinancialGoal, GoalAmountSource, HousingDetails } from '@/lib/goals';
import type { 실거래, 조회결과 } from '@/lib/market/housing';
import g from './goals.module.css';

type Props = {
  goal: FinancialGoal & { type: 'housing' };
  onApply: (금액: number, source: GoalAmountSource) => void;
};

type 상태 =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; 메시지: string; 안내?: string }
  | { kind: 'ok'; 결과: 조회결과; 출처: string; 안내: string; 캐시: boolean };

const 기간선택 = [6, 12, 24];

function 면적(v: number | null): string {
  return v === null ? '—' : `${v}㎡`;
}

function Rows({ 거래들, 선택, onSelect }: { 거래들: 실거래[]; 선택: 실거래 | null; onSelect: (t: 실거래) => void }) {
  return (
    <table className={g.lookupTable}>
      <thead>
        <tr>
          <th scope="col">선택</th>
          <th scope="col">거래일</th>
          <th scope="col">단지</th>
          <th scope="col">전용면적</th>
          <th scope="col">층</th>
          <th scope="col">건축연도</th>
          <th scope="col">거래금액</th>
          <th scope="col">거래유형</th>
        </tr>
      </thead>
      <tbody>
        {거래들.map((t, i) => (
          <tr key={`${t.거래일}-${t.단지}-${t.층}-${i}`} data-on={선택 === t}>
            <td>
              <button type="button" className={g.pick} onClick={() => onSelect(t)} aria-label={`${t.거래일} ${t.단지} ${formatKRW(t.거래금액)} 선택`}>
                {선택 === t ? '선택됨' : '선택'}
              </button>
            </td>
            <td>{t.거래일 || '—'}</td>
            <td>{t.단지}{t.법정동 ? ` · ${t.법정동}` : ''}</td>
            <td>{면적(t.전용면적)}</td>
            <td>{t.층 === null ? '—' : `${t.층}층`}</td>
            <td>{t.건축연도 === null ? '—' : `${t.건축연도}년`}</td>
            <td><b>{formatKRW(t.거래금액)}</b></td>
            <td>{t.거래유형 || '—'}</td>
        </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function HousingLookup({ goal, onApply }: Props) {
  const d: HousingDetails = goal.details;
  const [지역코드, set지역코드] = useState('');
  const [개월수, set개월수] = useState(12);
  const [상태, set상태] = useState<상태>({ kind: 'idle' });
  const [선택, set선택] = useState<실거래 | null>(null);
  const codeId = useId();
  const monthId = useId();

  async function 조회() {
    set상태({ kind: 'loading' });
    set선택(null);
    const params = new URLSearchParams({ lawdCd: 지역코드.trim(), months: String(개월수) });
    if (d.단지.trim()) params.set('aptNm', d.단지.trim());
    if (d.전용면적 !== null) {
      // 단지 면적 표기가 조금씩 다르므로 ±1㎡ 구간으로 찾는다
      params.set('areaMin', String(Math.max(0.01, d.전용면적 - 1)));
      params.set('areaMax', String(d.전용면적 + 1));
    }
    try {
      const res = await fetch(`/api/market/housing?${params.toString()}`);
      const body = await res.json();
      if (!res.ok) {
        set상태({ kind: 'error', 메시지: body?.오류 ?? '조회에 실패했습니다.', 안내: body?.안내 });
        return;
      }
      set상태({ kind: 'ok', 결과: body.결과, 출처: body.출처, 안내: body.안내, 캐시: !!body.캐시 });
    } catch {
      set상태({ kind: 'error', 메시지: '네트워크 오류로 조회하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.' });
    }
  }

  function source(결과: 조회결과, 기준: string): GoalAmountSource {
    return {
      kind: 'market-lookup',
      label: 결과.데모
        ? '개발용 데모 데이터 (실제 시세가 아닙니다)'
        : `국토교통부 아파트 매매 실거래가 · ${기준}`,
      url: 'https://www.data.go.kr/data/15126469/openapi.do',
      referenceDate: 결과.일치집계?.기간 ?? 결과.조건.종료월,
      checkedAt: 결과.조회시각,
    };
  }

  return (
    <div className={g.lookup}>
      <div className={g.row}>
        <label className={g.field} htmlFor={codeId}>
          <span>지역코드 <em>법정동코드 앞 5자리</em></span>
          <input id={codeId} type="text" inputMode="numeric" maxLength={5} placeholder="예: 11110" value={지역코드} onChange={e => set지역코드(e.target.value.replace(/\D/g, ''))} />
        </label>
        <label className={g.field} htmlFor={monthId}>
          <span>조회 기간</span>
          <select id={monthId} value={개월수} onChange={e => set개월수(Number(e.target.value))}>
            {기간선택.map(m => <option key={m} value={m}>최근 {m}개월</option>)}
          </select>
        </label>
        <div className={g.field}>
          <span>조회 조건</span>
          <button type="button" className={g.apply} onClick={조회} disabled={상태.kind === 'loading' || 지역코드.length !== 5}>
            {상태.kind === 'loading' ? '조회 중…' : '실거래가 조회'}
          </button>
        </div>
      </div>

      <p className={g.sourceNote}>
        단지명 {d.단지 || '(미입력)'} · 전용면적 {면적(d.전용면적)} 조건으로 찾습니다. 위 상세 입력을 채우면 더 정확해집니다.
        조회 결과는 신고된 과거 거래 자료이며 미래 가격 예측이나 매수 추천이 아닙니다.
      </p>

      {상태.kind === 'error' && (
        <p role="alert" className={g.lookupError}>
          {상태.메시지}
          {상태.안내 && <><br />{상태.안내}</>}
        </p>
      )}

      {상태.kind === 'ok' && (
        <div className={g.lookupResult}>
          <div className={g.lookupHead}>
            <div>
              <b>
                조건에 맞는 거래 {상태.결과.일치.length}건
                {상태.결과.데모 && <span className={g.demo}>데모 데이터</span>}
              </b>
              <small>
                {상태.결과.일치집계?.기간 ?? '—'} · 조회 {new Date(상태.결과.조회시각).toLocaleString('ko-KR')}
                {상태.캐시 && ' · 캐시된 결과'}
                <br />출처: {상태.출처} (<a href={상태.안내} target="_blank" rel="noreferrer noopener">API 안내</a>)
                {상태.결과.해제제외 > 0 && <><br />조건에 맞는 거래 중 해제 신고된 {상태.결과.해제제외}건은 집계에서 제외했습니다.</>}
                {상태.결과.해제제외전체 > 상태.결과.해제제외 && <><br />같은 지역 전체로는 해제 신고 {상태.결과.해제제외전체}건이 있었습니다 (참고).</>}
                {상태.결과.잘림 && <><br />거래가 많아 일부만 집계했습니다. 조회 기간을 줄이면 더 정확합니다.</>}
              </small>
            </div>
          </div>

          {상태.결과.일치집계 ? (
            <>
              <div className={g.stats}>
                <div><small>건수</small><b>{상태.결과.일치집계.건수}건</b></div>
                <div><small>중간값</small><b>{formatKRW(상태.결과.일치집계.중간값)}</b></div>
                <div><small>평균</small><b>{formatKRW(상태.결과.일치집계.평균)}</b></div>
                <div><small>최저 ~ 최고</small><b>{formatKRW(상태.결과.일치집계.최저)} ~ {formatKRW(상태.결과.일치집계.최고)}</b></div>
              </div>

              {상태.결과.표본부족 && (
                <p className={g.warn} role="status">
                  표본이 적어 참고용입니다 — 거래 {상태.결과.일치집계.건수}건으로는 시세를 대표하기 어렵습니다. 조회 기간을 늘리거나 면적 조건을 넓혀 보세요.
                </p>
              )}

              <div className={g.lookupActions}>
                <button type="button" className={g.apply} onClick={() => onApply(상태.결과.일치집계!.중간값, source(상태.결과, `중간값 · ${상태.결과.일치집계!.기간} · ${상태.결과.일치집계!.건수}건`))}>
                  중간값 적용 ({formatKRW(상태.결과.일치집계.중간값)})
                </button>
                <button type="button" className={g.apply} disabled={!선택} onClick={() => 선택 && onApply(선택.거래금액, source(상태.결과, `선택 거래 ${선택.거래일} ${선택.단지} ${선택.층 ?? '—'}층`))}>
                  {선택 ? `선택한 거래 적용 (${formatKRW(선택.거래금액)})` : '거래를 선택하면 적용할 수 있어요'}
                </button>
              </div>

              <div className={g.lookupScroll}><Rows 거래들={상태.결과.일치.slice(0, 50)} 선택={선택} onSelect={set선택} /></div>
            </>
          ) : (
            <p className={g.warn} role="status">
              조건에 맞는 거래가 없습니다. 단지명을 정확히 적었는지, 전용면적과 조회 기간이 맞는지 확인해 주세요.
            </p>
          )}

          {상태.결과.참고.length > 0 && (
            <details className={g.lookupMore}>
              <summary>같은 지역의 다른 거래 {상태.결과.참고.length}건 (참고)</summary>
              <div className={g.lookupScroll}><Rows 거래들={상태.결과.참고.slice(0, 50)} 선택={선택} onSelect={set선택} /></div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
