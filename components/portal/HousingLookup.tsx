'use client';

/**
 * 내 집 마련 목표의 실거래가 조회.
 *
 * 지역·단지·면적은 목표 상세가 가지고, 이 화면은 그 값을 고치고 같은 조건으로
 * 서버에 요청한다. 인증키는 브라우저로 내려오지 않는다.
 * 목표금액은 거래를 고르거나 「적용」을 눌러야 바뀐다.
 */

import { useEffect, useId, useRef, useState } from 'react';
import { formatKRW } from '@/lib/format';
import type { FinancialGoal, GoalAmountSource, HousingDetails, HousingLookupSnapshot } from '@/lib/goals';
import { 면적구간, 면적허용비율, 조건식별, type 실거래, type 조회결과, type 조회집계 } from '@/lib/market/housing';
import {
  면적고르기,
  시군구선택,
  시군구선택목록,
  실거래조회가능,
  실거래조회쿼리,
  자동완성쿼리,
  단지글바꾸기,
  시도만선택,
  폼복원,
  후보고르기,
  type 주택조회폼,
} from '@/lib/market/housing-form';
import type { 단계시도, 이상치범위, Tier, 등급 } from '@/lib/market/housing-fallback';
import { 시도목록, 시군구이름, 전체이름 } from '@/lib/market/lawd';
import type { 보정결과 } from '@/lib/market/reb';
import { LandPermitBadge } from '../ui/LandPermitNotice';
import g from './goals.module.css';

type 링크 = { 이름: string; url: string; 설명: string };

type 응답 = {
  결과: 조회결과;
  단계: {
    tier: Tier; 라벨: string; 설명: string; 단가환산: boolean;
    제곱미터당중간값: number | null; 대표금액: number | null; 목표면적: number | null; 단지못찾음: boolean;
    거래: 실거래[]; 집계: 조회집계 | null; 해제제외: number; 시도: 단계시도[];
  };
  정제: { 직거래제외적용: boolean; 직거래제외: number; 이상치제외: number; 이상치범위: 이상치범위 | null };
  등급: { 등급: 등급; 사유: string; 설명: string; 최근거래개월: number | null; 참고용: boolean };
  보정: 보정결과;
  단지후보: { 이름: string; 건수: number }[];
  지역: string;
  가져온개월: number;
  캐시: boolean;
  폴백: { 사용: boolean; 조회시각: string; 경과: string; 안내: string } | null;
  공식링크: 링크[];
  출처: string;
  안내: string;
  지수안내: string;
};

type Props = {
  goal: FinancialGoal & { type: 'housing' };
  onApply: (금액: number, source: GoalAmountSource, 스냅샷: HousingLookupSnapshot) => void;
  /** 지역·단지·면적·조회 조건을 목표 상세에 반영한다. */
  onDetail?: (patch: Partial<HousingDetails>) => void;
};

type 자동완성후보 = {
  단지: string;
  주소: string;
  법정동?: string;
  지번?: string;
  건수: number;
  면적들: number[];
  최근거래월: string;
  건축연도: number | null;
  동명: boolean;
};

type 자동완성상태 =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; 메시지: string; 안내?: string }
  | { kind: 'ok'; 후보: 자동완성후보[]; 더있음: boolean; 안내: string; 데모: boolean };

type 상태 =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; 메시지: string; 안내?: string; 종류?: string }
  | { kind: 'ok'; 응답: 응답 };

const 기간선택 = [6, 12, 24];

function 기간값(v: number | undefined): number {
  return v !== undefined && 기간선택.includes(v) ? v : 12;
}

function 면적(v: number | null): string {
  return v === null ? '—' : `${v}㎡`;
}

function 실패구분(종류?: string): string {
  switch (종류) {
    case '로그인': return '로그인이 필요합니다.';
    case '인증': return '인증 오류입니다.';
    case '한도': return '호출 한도를 넘었습니다.';
    case '설정': return '조회 설정이 아직 끝나지 않았습니다.';
    case '장애': return '서버 장애입니다.';
    default: return '';
  }
}

const 등급색: Record<등급, string | undefined> = { A: g.gradeA, B: g.gradeB, C: g.gradeC, D: g.gradeD };

function Rows({ 거래들, 선택, onSelect, 보정 }: {
  거래들: 실거래[]; 선택: 실거래 | null; onSelect: (t: 실거래) => void; 보정: 보정결과;
}) {
  const 보정표 = new Map<string, number>();
  if (보정.적용) for (const i of 보정.항목) 보정표.set(`${i.거래일}:${i.원금액}`, i.보정금액);
  return (
    <table className={g.lookupTable}>
      <thead>
        <tr>
          <th scope="col">선택</th>
          <th scope="col">거래일</th>
          <th scope="col">단지</th>
          <th scope="col">전용면적</th>
          <th scope="col">층</th>
          <th scope="col">실거래 금액</th>
          {보정.적용 && <th scope="col">보정 추정치</th>}
          <th scope="col">거래유형</th>
        </tr>
      </thead>
      <tbody>
        {거래들.map((t, i) => (
          <tr key={`${t.거래일}-${t.단지}-${t.법정동}-${t.지번}-${t.층}-${i}`} data-on={선택 === t}>
            <td>
              <button type="button" className={g.pick} onClick={() => onSelect(t)} aria-label={`${t.거래일} ${t.단지} ${formatKRW(t.거래금액)} 선택`}>
                {선택 === t ? '선택됨' : '선택'}
              </button>
            </td>
            <td>{t.거래일 || '—'}</td>
            <td>{t.단지}{t.법정동 ? ` · ${t.법정동}` : ''}{t.지번 ? ` ${t.지번}` : ''}</td>
            <td>{면적(t.전용면적)}</td>
            <td>{t.층 === null ? '—' : `${t.층}층`}</td>
            <td><b>{formatKRW(t.거래금액)}</b></td>
            {보정.적용 && (
              <td>
                {보정표.has(`${t.거래일}:${t.거래금액}`)
                  ? <i className={g.adjusted}>{formatKRW(보정표.get(`${t.거래일}:${t.거래금액}`)!)} · 추정치</i>
                  : <span className={g.muted}>보정 불가</span>}
              </td>
            )}
            <td>{t.거래유형 || '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function HousingLookup({ goal, onApply, onDetail }: Props) {
  const d: HousingDetails = goal.details;
  const 폼 = 폼복원(d);
  const [개월수, set개월수] = useState(() => 기간값(d.조회개월));
  const [직거래포함, set직거래포함] = useState(() => !!d.직거래포함);
  const [자동완성원본, set자동완성] = useState<자동완성상태>({ kind: 'idle' });
  const 요청번호 = useRef(0);
  const 요청중단 = useRef<AbortController | null>(null);
  const [상태, set상태] = useState<상태>({ kind: 'idle' });
  const [선택, set선택] = useState<실거래 | null>(null);
  const [조회요청, set조회요청] = useState(0);
  const [표시조건, set표시조건] = useState<string | null>(null);
  const 조회번호 = useRef(0);
  const 조회중단 = useRef<AbortController | null>(null);
  const sidoId = useId();
  const sigunguId = useId();
  const monthId = useId();
  const directId = useId();
  const aptId = useId();

  const 범위 = 폼.전용면적 === null ? null : 면적구간(폼.전용면적);
  const 조건키 = 조건식별({
    지역코드: 폼.시군구코드,
    단지: 폼.단지.trim(),
    법정동: 폼.법정동,
    지번: 폼.지번,
    전용면적최소: 범위?.최소,
    전용면적최대: 범위?.최대,
    개월수,
    직거래제외: !직거래포함,
  });
  const 조회가능 = 실거래조회가능(폼);
  const 자동완성: 자동완성상태 = 조회가능 ? 자동완성원본 : { kind: 'idle' };
  const 시군구옵션 = 시군구선택목록(폼);

  if (표시조건 !== null && 표시조건 !== 조건키) {
    set표시조건(null);
    set상태(조회요청 > 0 && 조회가능 ? { kind: 'loading' } : { kind: 'idle' });
    set선택(null);
  }

  function 반영(next: 주택조회폼, 개월 = 개월수, 직거래 = 직거래포함) {
    const patch: Partial<HousingDetails> = {
      지역: next.지역표시,
      단지: next.단지,
      전용면적: next.전용면적,
      법정동: next.법정동,
      지번: next.지번,
      단지주소: next.주소,
      조회개월: 개월,
      직거래포함: 직거래,
    };
    const 바뀜 =
      (d.지역 ?? '') !== (patch.지역 ?? '')
      || (d.단지 ?? '') !== (patch.단지 ?? '')
      || (d.전용면적 ?? null) !== (patch.전용면적 ?? null)
      || (d.법정동 ?? '') !== (patch.법정동 ?? '')
      || (d.지번 ?? '') !== (patch.지번 ?? '')
      || (d.단지주소 ?? '') !== (patch.단지주소 ?? '')
      || 기간값(d.조회개월) !== 개월
      || !!d.직거래포함 !== 직거래;
    if (바뀜) patch.조회스냅샷 = null;
    onDetail?.(patch);
  }

  useEffect(() => {
    if (!조회가능) return;
    const 번호 = (요청번호.current += 1);
    const 쿼리 = 자동완성쿼리(폼, 개월수);
    const timer = setTimeout(async () => {
      요청중단.current?.abort();
      const controller = new AbortController();
      요청중단.current = controller;
      set자동완성({ kind: 'loading' });
      try {
        const res = await fetch(`/api/market/apartments?${쿼리}`, { signal: controller.signal });
        const body = await res.json();
        if (번호 !== 요청번호.current) return;
        if (!res.ok || body?.데모) {
          set자동완성({
            kind: 'error',
            메시지: '후보가 없어도 입력한 단지명으로 조회할 수 있습니다.',
            안내: body?.안내,
          });
          return;
        }
        set자동완성({ kind: 'ok', 후보: body.후보 ?? [], 더있음: !!body.더있음, 안내: body.안내 ?? '', 데모: false });
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return;
        if (번호 !== 요청번호.current) return;
        set자동완성({ kind: 'error', 메시지: '후보를 불러오지 못했습니다. 입력한 단지명으로 조회할 수 있습니다.' });
      }
    }, 300);
    return () => clearTimeout(timer);
    // 폼 객체는 매 렌더 새로 만들어진다. 쿼리 문자열이 같으면 다시 부르지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [조회가능, 폼.시군구코드, 폼.단지, 개월수]);

  useEffect(() => {
    if (조회요청 === 0 || !조회가능) return;
    const 번호 = (조회번호.current += 1);
    const 이번조건 = 조건키;
    const 쿼리 = 실거래조회쿼리(폼, 개월수, 직거래포함);
    조회중단.current?.abort();
    const controller = new AbortController();
    조회중단.current = controller;
    let 살아있음 = true;

    (async () => {
      try {
        const res = await fetch(`/api/market/housing?${쿼리}`, { signal: controller.signal });
        const body = await res.json();
        if (!살아있음 || 번호 !== 조회번호.current) return;
        if (!res.ok || body?.결과?.데모) {
          set상태({
            kind: 'error',
            메시지: '조회에 실패했습니다. 다시 시도해 주세요.',
            안내: body?.안내,
            종류: body?.종류 ?? (res.status === 401 ? '로그인' : undefined),
          });
          set표시조건(이번조건);
          return;
        }
        const 응답본문 = body as 응답;
        const 응답조건 = 조건식별({
          지역코드: 응답본문.결과.조건.지역코드,
          단지: 응답본문.결과.조건.단지 ?? '',
          법정동: 응답본문.결과.조건.법정동,
          지번: 응답본문.결과.조건.지번,
          전용면적최소: 응답본문.결과.조건.전용면적최소,
          전용면적최대: 응답본문.결과.조건.전용면적최대,
          개월수: 응답본문.결과.조건.개월수,
          직거래제외: 응답본문.정제.직거래제외적용,
        });
        if (응답조건 !== 이번조건) return;
        set상태({ kind: 'ok', 응답: 응답본문 });
        set표시조건(이번조건);
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return;
        if (!살아있음 || 번호 !== 조회번호.current) return;
        set상태({ kind: 'error', 메시지: '조회에 실패했습니다. 다시 시도해 주세요.', 종류: '장애' });
        set표시조건(이번조건);
      }
    })();

    return () => {
      살아있음 = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [조건키, 조회요청]);

  function 스냅샷만들기(응답: 응답, 기준: string, 금액: number, 거래일: string | null = null): HousingLookupSnapshot {
    return {
      지역코드: 응답.결과.조건.지역코드,
      지역: 폼.지역표시 || 응답.지역,
      단지: 폼.단지.trim(),
      주소: 폼.주소,
      법정동: 폼.법정동,
      지번: 폼.지번,
      전용면적: 폼.전용면적,
      금액,
      기준,
      tier: 응답.단계.tier,
      등급: 응답.등급.등급,
      거래기간: 응답.단계.집계?.기간 ?? '',
      표본수: 응답.단계.집계?.건수 ?? 응답.단계.거래.length,
      조회시각: 응답.결과.조회시각,
      보정기준월: 응답.보정.적용 ? 응답.보정.기준월 : null,
      개월수,
      직거래포함,
      거래일,
    };
  }

  function source(응답: 응답, 기준: string): GoalAmountSource {
    const 보정표기 = 응답.보정.적용 ? ` · 시점 보정(${응답.보정.기준월} 기준, 추정치)` : '';
    const 추정 = 응답.단계.단가환산 ? ' · 추정치' : '';
    return {
      kind: 'market-lookup',
      label: `국토교통부 아파트 매매 실거래가 · ${기준}${추정}${보정표기}`,
      url: 'https://www.data.go.kr/data/15126469/openapi.do',
      referenceDate: 응답.단계.집계?.기간 ?? 응답.결과.조건.종료월,
      checkedAt: 응답.결과.조회시각,
    };
  }

  const 고른후보 = 자동완성.kind === 'ok'
    ? 자동완성.후보.find(c =>
      c.단지 === 폼.단지.trim()
      && (c.법정동 ?? '') === 폼.법정동
      && (c.지번 ?? '') === 폼.지번
      && (폼.법정동 !== '' || 폼.지번 !== ''))
    : undefined;
  const 면적후보 = [...(고른후보?.면적들 ?? [])];
  if (폼.전용면적 !== null && !면적후보.includes(폼.전용면적)) 면적후보.unshift(폼.전용면적);
  const 이름 = 폼.단지.trim();
  const 안내 = !폼.시도 && 폼.모호한지역.length === 0
    ? '시·도를 선택해 주세요. 단지명은 미리 입력할 수 있습니다.'
    : 폼.모호한지역.length > 0 && !폼.시군구코드
      ? '같은 이름의 지역이 여러 곳입니다. 하나를 선택해 주세요.'
      : 폼.시도 && !폼.시군구코드
        ? '시·군·구를 선택해 주세요.'
        : '';

  return (
    <div className={g.lookup}>
      <div className={g.row}>
        <label className={g.field} htmlFor={sidoId}>
          <span>시·도</span>
          <select
            id={sidoId}
            value={폼.시도}
            onChange={e => 반영(시도만선택(폼, e.target.value))}
          >
            <option value="">시·도 선택</option>
            {시도목록().map(시도 => <option key={시도} value={시도}>{시도}</option>)}
          </select>
        </label>
        <label className={g.field} htmlFor={sigunguId}>
          <span>시·군·구</span>
          <select
            id={sigunguId}
            value={폼.시군구코드}
            disabled={시군구옵션.length === 0}
            onChange={e => 반영(e.target.value ? 시군구선택(폼, e.target.value) : 시도만선택(폼, 폼.시도))}
          >
            <option value="">{시군구옵션.length === 0 ? '시·도를 먼저 선택해 주세요' : '시·군·구를 선택해 주세요'}</option>
            {시군구옵션.map(s => (
              <option key={s.코드} value={s.코드}>{폼.모호한지역.length > 0 && !폼.시도 ? 전체이름(s) : s.이름}</option>
            ))}
          </select>
        </label>
        <label className={g.field} htmlFor={monthId}>
          <span>조회 기간</span>
          <select
            id={monthId}
            value={개월수}
            onChange={e => {
              const 다음 = Number(e.target.value);
              set개월수(다음);
              반영(폼, 다음, 직거래포함);
            }}
          >
            {기간선택.map(m => <option key={m} value={m}>최근 {m}개월</option>)}
          </select>
        </label>
      </div>

      {안내 && <p className={g.sourceNote}>{안내}</p>}

      <label className={g.field} htmlFor={aptId} style={{ marginTop: 14 }}>
        <span>단지명 <em>지역을 고른 뒤 그 지역의 최근 거래에서 찾습니다</em></span>
        <input
          id={aptId}
          type="text"
          autoComplete="off"
          placeholder="단지명을 입력하세요"
          value={폼.단지}
          onChange={e => 반영(단지글바꾸기(폼, e.target.value))}
        />
      </label>

      {자동완성.kind === 'loading' && <p className={g.muted}>단지명을 찾는 중</p>}
      {자동완성.kind === 'error' && (
        <p role="status" className={g.sourceNote}>
          {자동완성.메시지}
        </p>
      )}
      {자동완성.kind === 'ok' && 자동완성.후보.length === 0 && (
        <p className={g.muted}>
          최근 {개월수}개월 거래에서 「{이름 || '전체'}」와 맞는 단지를 찾지 못했습니다. 입력한 이름으로 조회할 수 있습니다.
        </p>
      )}
      {자동완성.kind === 'ok' && 자동완성.후보.length > 0 && (
        <>
          <div className={g.candidates} role="listbox" aria-label="단지 후보">
            {자동완성.후보.map(c => {
              const 선택됨 = c.단지 === 이름 && (c.법정동 ?? '') === 폼.법정동 && (c.지번 ?? '') === 폼.지번 && (폼.법정동 !== '' || 폼.지번 !== '');
              return (
                <button
                  key={`${c.단지}|${c.법정동 ?? ''}|${c.지번 ?? ''}|${c.주소}`}
                  type="button"
                  className={g.chip}
                  data-on={선택됨}
                  onClick={() => {
                    const 목록 = c.면적들;
                    const 유지 = 폼.전용면적 !== null && 목록.includes(폼.전용면적)
                      ? 폼.전용면적
                      : (목록[Math.floor(목록.length / 2)] ?? null);
                    반영(후보고르기(폼, {
                      단지: c.단지,
                      주소: c.주소,
                      법정동: c.법정동 ?? '',
                      지번: c.지번 ?? '',
                      면적: 유지,
                    }));
                    set조회요청(n => n + 1);
                  }}
                >
                  {c.단지}
                  {(c.동명 || c.주소) && c.주소 && <small> {c.주소}</small>}
                  <small> {c.건수}건{c.최근거래월.length >= 6 ? ` · 최근 ${c.최근거래월.slice(0, 4)}-${c.최근거래월.slice(4, 6)}` : ''}</small>
                </button>
              );
            })}
          </div>
          {자동완성.후보.some(c => c.동명) && (
            <p className={g.muted}>같은 이름의 단지가 여럿입니다. 주소로 구분해 골라 주세요.</p>
          )}
          {자동완성.더있음 && <p className={g.muted}>후보가 더 있습니다. 단지명을 조금 더 입력해 주세요.</p>}
        </>
      )}

      {면적후보.length > 0 && (
        <div className={g.chips} role="group" aria-label="전용면적 선택">
          {면적후보.map(a => (
            <button
              key={a}
              type="button"
              className={g.chip}
              data-on={폼.전용면적 === a}
              onClick={() => {
                반영(면적고르기(폼, 폼.전용면적 === a ? null : a));
                set조회요청(n => n + 1);
              }}
            >
              전용 {a}㎡
            </button>
          ))}
        </div>
      )}

      <label className={g.checkRow} htmlFor={directId}>
        <input
          id={directId}
          type="checkbox"
          checked={직거래포함}
          onChange={e => {
            set직거래포함(e.target.checked);
            반영(폼, 개월수, e.target.checked);
          }}
        />
        직거래도 포함 <em>기본은 제외합니다. 시세와 동떨어진 금액이 섞이기 쉽습니다.</em>
      </label>

      <div className={g.field} style={{ marginTop: 12 }}>
        <button
          type="button"
          className={g.apply}
          onClick={() => {
            set표시조건(null);
            set선택(null);
            set상태({ kind: 'loading' });
            set조회요청(n => n + 1);
          }}
          disabled={상태.kind === 'loading' || !조회가능}
        >
          {상태.kind === 'loading' ? '조회 중' : '실거래가 조회'}
        </button>
      </div>

      <p className={g.sourceNote}>
        {조회가능 ? `${시군구이름(폼.시군구코드)} · ${이름 || '단지명 없음'}` : '시·군·구를 고르면 조회할 수 있습니다.'}
        {범위
          ? ` · 전용 ${면적(폼.전용면적)} ±${(면적허용비율 * 100).toFixed(0)}% (${범위.최소.toFixed(2)}~${범위.최대.toFixed(2)}㎡)`
          : 폼.전용면적 !== null ? ` · 전용 ${면적(폼.전용면적)}` : ''}
        {` · 최근 ${개월수}개월`}
        {폼.주소 ? ` · ${폼.주소}` : ''}
        . 조건이 바뀌면 이전 결과의 적용은 멈춥니다. 조회 결과는 신고된 과거 거래이며 미래 가격 예측이 아닙니다.
      </p>

      {상태.kind === 'loading' && <p className={g.muted} role="status">조회 중</p>}

      {상태.kind === 'error' && (
        <div role="alert" className={g.lookupError}>
          <p>{상태.메시지}</p>
          {실패구분(상태.종류) && <p>{실패구분(상태.종류)}</p>}
          {상태.안내 && (
            <details>
              <summary>자세한 내용</summary>
              <p>{상태.안내}</p>
            </details>
          )}
        </div>
      )}

      {상태.kind === 'ok' && 표시조건 === 조건키 && (
        <Result
          응답={상태.응답}
          선택={선택}
          onSelect={set선택}
          onApply={(금액, 기준, 거래일) => onApply(금액, source(상태.응답, 기준), 스냅샷만들기(상태.응답, 기준, 금액, 거래일))}
          적용금액={goal.targetAmount}
          적용거래일={goal.details.조회스냅샷?.거래일 ?? null}
          onPickApt={다음이름 => {
            반영(단지글바꾸기(폼, 다음이름));
            set조회요청(n => n + 1);
          }}
        />
      )}
    </div>
  );
}

function Result({ 응답, 선택, onSelect, onApply, onPickApt, 적용금액, 적용거래일 }: {
  응답: 응답;
  선택: 실거래 | null;
  onSelect: (t: 실거래) => void;
  onApply: (금액: number, 기준: string, 거래일: string | null) => void;
  onPickApt: (이름: string) => void;
  적용금액: number | null;
  적용거래일: string | null;
}) {
  const { 결과, 단계, 정제, 등급, 보정 } = 응답;
  const 집계 = 단계.집계;
  const 추정 = 단계.단가환산 || 보정.적용;

  if (결과.데모) {
    return (
      <p role="alert" className={g.lookupError}>
        조회에 실패했습니다. 다시 시도해 주세요.
        <br />조회 설정이 아직 끝나지 않았습니다.
      </p>
    );
  }

  if (단계.거래.length === 0 || 단계.대표금액 === null) {
    return (
      <div className={g.lookupResult}>
        <p className={g.warn} role="status">해당 기간 거래 없음</p>
        <p className={g.sourceNote}>
          {단계.단지못찾음
            ? '입력한 단지명으로 이 지역·기간의 거래를 찾지 못했습니다. 이름을 확인하거나 기간을 바꿔 보세요.'
            : '기간을 늘리거나 면적 조건을 바꿔 다시 조회해 보세요.'}
          {' '}자료 출처: {응답.출처}
        </p>
        <details className={g.tiers}>
          <summary>조회 근거</summary>
          <p>{단계.설명}</p>
        </details>
      </div>
    );
  }

  return (
    <div className={g.lookupResult}>
      {응답.폴백?.사용 && <p className={g.warn} role="status">{응답.폴백.안내}</p>}

      <div className={g.lookupHead}>
        <div>
          <b>
            {단계.단가환산 ? '환산 금액' : '중간값'} {formatKRW(단계.대표금액)}
            {추정 && <span className={g.verify}>추정치</span>}
            <LandPermitBadge 지역={응답.지역} 유형="매매" />
          </b>
          <small>
            {응답.지역} · {집계?.기간 ?? '—'} · {단계.거래.length}건
            {최근거래문구(단계.거래)}
            <br />자료 출처: {응답.출처}
            {추정 && <> · 이 금액은 실거래 원값과 다를 수 있는 추정치입니다.</>}
          </small>
        </div>
      </div>

      {응답.단지후보.length > 1 && !응답.결과.조건.법정동 && (
        <div className={g.candidates}>
          <b>비슷한 단지가 {응답.단지후보.length}곳 있습니다. 어느 단지인가요?</b>
          <div className={g.chips}>
            {응답.단지후보.slice(0, 8).map(c => (
              <button key={c.이름} type="button" className={g.chip} onClick={() => onPickApt(c.이름)}>
                {c.이름} <small>{c.건수}건</small>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={g.stats}>
        <div><small>{단계.단가환산 ? '환산 추정치' : '중간값'}</small><b>{formatKRW(단계.대표금액)}</b></div>
        {집계 && <div><small>실거래 평균</small><b>{formatKRW(집계.평균)}</b></div>}
        {집계 && <div><small>최저 ~ 최고</small><b>{formatKRW(집계.최저)} ~ {formatKRW(집계.최고)}</b></div>}
      </div>

      {보정.적용 && (
        <p className={g.sourceNote}>
          시점 보정 중간값은 추정치입니다. 실거래 원값은 아래 표의 금액입니다.
          {집계 ? ` 원값 중간값 ${formatKRW(집계.중간값)}, 보정 추정치 ${formatKRW(보정.보정중간값)}.` : ''}
        </p>
      )}

      <div className={g.lookupActions}>
        <button type="button" className={g.apply}
          onClick={() => onApply(단계.대표금액!, `${단계.단가환산 ? '환산 추정치' : '중간값'} · ${집계?.기간 ?? ''} · ${단계.거래.length}건`, null)}>
          {단계.단가환산 ? '환산 추정치 적용' : '중간값 적용'} ({formatKRW(단계.대표금액)})
        </button>
        {보정.적용 && (
          <button type="button" className={g.apply}
            onClick={() => onApply(보정.보정중간값, `시점 보정 추정치 · 기준 ${보정.기준월}`, null)}>
            보정 추정치 적용 ({formatKRW(보정.보정중간값)})
          </button>
        )}
        <button type="button" className={g.apply} disabled={!선택}
          onClick={() => 선택 && onApply(선택.거래금액, `선택 거래 ${선택.거래일} ${선택.단지} ${선택.층 ?? '—'}층`, 선택.거래일)}>
          {선택 ? `선택한 거래 적용 (${formatKRW(선택.거래금액)})` : '거래를 선택하면 적용할 수 있어요'}
        </button>
      </div>
      {선택 && (적용금액 !== 선택.거래금액 || 적용거래일 !== 선택.거래일) && (
        <p className={g.sourceNote}>선택만 됐습니다. 「선택한 거래 적용」을 눌러야 설계 가격이 바뀝니다.</p>
      )}
      {선택 && 적용금액 === 선택.거래금액 && 적용거래일 === 선택.거래일 && (
        <p className={g.sourceNote}>설계 가격에 적용됨 · {formatKRW(선택.거래금액)}</p>
      )}

      <div className={g.lookupScroll}>
        <Rows 거래들={단계.거래.slice(0, 50)} 선택={선택} onSelect={onSelect} 보정={보정} />
      </div>

      <details className={g.tiers}>
        <summary>조회 근거</summary>
        <p>
          <span className={`${g.grade} ${등급색[등급.등급]}`}>신뢰 {등급.등급}</span>
          {' '}{등급.사유} {등급.참고용 && '참고용입니다. 직접 확인해 주세요.'}
        </p>
        <p>자료 출처: {응답.출처} (<a href={응답.안내} target="_blank" rel="noreferrer noopener">자료 안내</a>)</p>
        {단계.시도.length > 0 && (
          <table className={g.lookupTable}>
            <thead><tr><th scope="col">범위</th><th scope="col">조건에 든 거래</th><th scope="col">정제 후</th><th scope="col">결과</th></tr></thead>
            <tbody>
              {단계.시도.map(s => (
                <tr key={s.tier} data-on={s.tier === 단계.tier}>
                  <td>{s.라벨}</td>
                  <td>{s.건수}건</td>
                  <td>{s.정제후건수}건</td>
                  <td>{s.통과 ? '사용' : '건수 부족'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {정제.직거래제외 > 0 && <p>직거래 {정제.직거래제외}건을 제외했습니다.</p>}
        {정제.이상치제외 > 0 && <p>이상치 {정제.이상치제외}건을 제외했습니다.</p>}
        {결과.잘림 && <p>거래가 많아 일부만 집계했습니다. 조회 기간을 줄이면 더 정확합니다.</p>}
      </details>
    </div>
  );
}

function 최근거래문구(거래들: 실거래[]): string {
  const 최근 = 거래들.find(t => t.거래일)?.거래일;
  return 최근 ? ` · 최근 거래 ${최근}` : '';
}
