'use client';

/**
 * 내 집 마련 목표의 실거래가 조회 UI.
 *
 * 서버 Route Handler(`/api/market/housing`)만 부른다 — 인증키는 브라우저로
 * 내려오지 않는다. 사용자가 거래를 고르거나 「적용」을 눌러야 목표금액과
 * 희망 주택 가격이 바뀐다 (자동으로 바뀌는 경로는 없다).
 *
 * 보여 주는 것
 *   - 어느 단계(T1~T6) 결과인지와 단계별 건수
 *   - 신뢰 등급 A~D 와 그 사유
 *   - 실거래 원값과 시점 보정 추정치를 **나란히** (보정은 '확인 필요')
 *   - 직거래·IQR 이상치·해제 거래 제외 건수
 *   - 단지 후보가 여러 개면 선택 UI
 *   - API 장애 시 캐시 결과임을 알리는 안내
 */

import { useEffect, useId, useRef, useState } from 'react';
import { formatKRW } from '@/lib/format';
import type { FinancialGoal, GoalAmountSource, HousingDetails } from '@/lib/goals';
import { 면적구간, 면적허용비율, 조건식별, type 실거래, type 조회결과, type 조회집계 } from '@/lib/market/housing';
import type { 단계시도, 이상치범위, Tier, 등급 } from '@/lib/market/housing-fallback';
import { LandPermitBadge } from '../ui/LandPermitNotice';
import { 시군구찾기, 전체이름 } from '@/lib/market/lawd';
import type { 보정결과 } from '@/lib/market/reb';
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
  onApply: (금액: number, source: GoalAmountSource, 스냅샷: 조회스냅샷) => void;
  /**
   * 지역·단지·면적을 목표 상세에 되돌려 쓴다.
   *
   * 지역 입력이 목표 상세와 조회 폼에 **따로** 있으면 두 값이 어긋난다.
   * 조회에서 고른 값을 그대로 목표에 반영해 입력을 하나로 합친다 (로드맵 9쪽).
   */
  onDetail?: (patch: Partial<HousingDetails>) => void;
};

/** 목표에 저장하는 조회 스냅샷 — 제출용 출력이 같은 조건을 재현할 수 있게 한다. */
export type 조회스냅샷 = {
  지역코드: string;
  지역: string;
  단지: string;
  주소: string;
  전용면적: number | null;
  금액: number;
  기준: string;
  tier: string;
  등급: string;
  거래기간: string;
  표본수: number;
  조회시각: string;
  보정기준월: string | null;
};

type 자동완성후보 = {
  단지: string;
  주소: string;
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
  | { kind: 'error'; 메시지: string; 안내?: string }
  | { kind: 'ok'; 응답: 응답 };

const 기간선택 = [6, 12, 24];

function 면적(v: number | null): string {
  return v === null ? '—' : `${v}㎡`;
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
          <th scope="col">건축연도</th>
          <th scope="col">실거래 금액</th>
          {보정.적용 && <th scope="col">보정 추정치</th>}
          <th scope="col">㎡당</th>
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
            {보정.적용 && (
              <td>
                {보정표.has(`${t.거래일}:${t.거래금액}`)
                  ? <i className={g.adjusted}>{formatKRW(보정표.get(`${t.거래일}:${t.거래금액}`)!)}</i>
                  : <span className={g.muted}>보정 불가</span>}
              </td>
            )}
            <td>{t.전용면적 && t.전용면적 > 0 ? formatKRW(Math.round(t.거래금액 / t.전용면적)) : '—'}</td>
            <td>{t.거래유형 || '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function HousingLookup({ goal, onApply, onDetail }: Props) {
  const d: HousingDetails = goal.details;
  // 목표 상세에 적어 둔 지역에서 시작한다 — 같은 값을 두 번 입력하지 않게.
  const [지역입력, set지역입력] = useState(() => d.지역 ?? '');
  const [지역코드, set지역코드] = useState(() => {
    const 찾은것 = (d.지역 ?? '').trim() === '' ? [] : 시군구찾기(d.지역);
    return 찾은것.length === 1 ? 찾은것[0]!.코드 : '';
  });
  const [단지입력, set단지입력] = useState(() => d.단지 ?? '');
  const [자동완성원본, set자동완성] = useState<자동완성상태>({ kind: 'idle' });
  const 요청번호 = useRef(0);
  const 요청중단 = useRef<AbortController | null>(null);
  const [개월수, set개월수] = useState(12);
  const [직거래포함, set직거래포함] = useState(false);
  const [단지선택, set단지선택] = useState<string | null>(null);
  const [상태, set상태] = useState<상태>({ kind: 'idle' });
  const [선택, set선택] = useState<실거래 | null>(null);
  /** 「실거래가 조회」를 누른 횟수. 0 이면 아직 자동 조회를 시작하지 않는다. */
  const [조회요청, set조회요청] = useState(0);
  /** 지금 화면에 보이는 결과가 **어느 조건**의 것인지 */
  const [표시조건, set표시조건] = useState<string | null>(null);
  const 조회번호 = useRef(0);
  const 조회중단 = useRef<AbortController | null>(null);
  const codeId = useId();
  const monthId = useId();
  const directId = useId();
  const aptId = useId();

  const 지역후보 = 지역입력.trim() === '' ? [] : 시군구찾기(지역입력).slice(0, 8);
  const 쓸코드 = 지역코드 || (/^\d{5}$/.test(지역입력.trim()) ? 지역입력.trim() : '');
  const 자동완성: 자동완성상태 = /^\d{5}$/.test(쓸코드) ? 자동완성원본 : { kind: 'idle' };

  /**
   * 단지명 자동완성.
   *
   * - 300ms **debounce** — 글자마다 부르지 않는다.
   * - 이전 요청을 **취소**하고, 요청 번호로 **오래된 응답이 새 검색을 덮지 않게** 한다.
   * - 지역을 고르지 않았으면 부르지 않는다 (전국 요청 금지).
   */
  useEffect(() => {
    // 지역이 없으면 아무것도 부르지 않는다. (상태 초기화는 렌더에서 처리한다 —
    // 효과 안에서 동기 setState 를 하면 연쇄 렌더가 생긴다.)
    if (!/^\d{5}$/.test(쓸코드)) return;
    const 질의 = 단지입력.trim();
    const 번호 = (요청번호.current += 1);
    const timer = setTimeout(async () => {
      요청중단.current?.abort();
      const controller = new AbortController();
      요청중단.current = controller;
      set자동완성({ kind: 'loading' });
      try {
        const params = new URLSearchParams({ lawdCd: 쓸코드, months: '6' });
        if (질의) params.set('q', 질의);
        const res = await fetch(`/api/market/apartments?${params.toString()}`, { signal: controller.signal });
        const body = await res.json();
        // 더 새 요청이 이미 나갔으면 이 응답은 버린다.
        if (번호 !== 요청번호.current) return;
        if (!res.ok) {
          set자동완성({ kind: 'error', 메시지: body?.오류 ?? '단지명을 불러오지 못했습니다.', 안내: body?.안내 });
          return;
        }
        set자동완성({ kind: 'ok', 후보: body.후보 ?? [], 더있음: !!body.더있음, 안내: body.안내 ?? '', 데모: !!body.데모 });
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return;
        if (번호 !== 요청번호.current) return;
        set자동완성({ kind: 'error', 메시지: '네트워크 오류로 단지명을 불러오지 못했습니다. 직접 입력할 수 있습니다.' });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [쓸코드, 단지입력]);

  // --- 조회 조건 ---------------------------------------------------------
  /** 지금 조회해야 하는 단지 이름 */
  const 쓸단지 = (단지선택 ?? d.단지 ?? '').trim();
  /** 전용면적 ±3% 구간 (D5). 화면과 서버가 같은 함수를 쓴다. */
  const 면적범위 = d.전용면적 === null ? null : 면적구간(d.전용면적);
  /**
   * 조건 식별 키.
   *
   * 지역·단지·면적·기간·직거래 포함 중 **하나라도 바뀌면 값이 바뀐다.** 이 키로
   * ① 결과를 즉시 비우고 ② 늦게 온 옛 응답을 버린다.
   */
  const 조건키 = 조건식별({
    지역코드: 쓸코드,
    단지: 쓸단지,
    전용면적최소: 면적범위?.최소,
    전용면적최대: 면적범위?.최대,
    개월수,
    직거래제외: !직거래포함,
  });

  /*
   * 조건이 바뀌면 **보여 주던 결과와 「중간값 적용」 버튼을 즉시 비운다.**
   *
   * 전에는 면적 칩을 눌러도 이전 결과가 남아, 문구는 84.93㎡ 인데 표에는 135㎡
   * 거래(중간값 69억)가 그대로 있고 적용 버튼까지 눌릴 수 있었다.
   * (렌더 중 state 조정 — 효과 안에서 동기 setState 를 하면 연쇄 렌더가 생긴다.)
   */
  if (표시조건 !== null && 표시조건 !== 조건키) {
    set표시조건(null);
    set상태(조회요청 > 0 && /^\d{5}$/.test(쓸코드) ? { kind: 'loading' } : { kind: 'idle' });
    set선택(null);
  }

  /**
   * 실거래가 조회.
   *
   * - 조건이 바뀌면 **자동으로 다시 조회한다** (버튼을 다시 누르지 않아도 된다).
   * - 진행 중인 이전 요청은 `AbortController` 로 **취소**한다.
   * - 응답의 조회 조건이 지금 조건과 다르면 **그 응답을 버린다** — 취소가 늦어
   *   먼저 보낸 응답이 도착하는 경우까지 막는다.
   */
  useEffect(() => {
    if (조회요청 === 0) return; // 아직 한 번도 조회하지 않았다
    if (!/^\d{5}$/.test(쓸코드)) return;

    const 번호 = (조회번호.current += 1);
    조회중단.current?.abort();
    const controller = new AbortController();
    조회중단.current = controller;
    let 살아있음 = true;

    (async () => {
      const params = new URLSearchParams({ lawdCd: 쓸코드, months: String(개월수) });
      if (쓸단지) params.set('aptNm', 쓸단지);
      if (면적범위) {
        params.set('areaMin', String(면적범위.최소));
        params.set('areaMax', String(면적범위.최대));
      }
      if (직거래포함) params.set('includeDirect', '1');
      try {
        const res = await fetch(`/api/market/housing?${params.toString()}`, { signal: controller.signal });
        const body = await res.json();
        if (!살아있음 || 번호 !== 조회번호.current) return;
        if (!res.ok) {
          set상태({ kind: 'error', 메시지: body?.오류 ?? '조회에 실패했습니다.', 안내: body?.안내 });
          set표시조건(조건키);
          return;
        }
        const 응답본문 = body as 응답;
        // 응답이 말하는 조건과 지금 조건이 다르면 버린다.
        const 응답조건 = 조건식별({
          지역코드: 응답본문.결과.조건.지역코드,
          단지: 응답본문.결과.조건.단지 ?? '',
          전용면적최소: 응답본문.결과.조건.전용면적최소,
          전용면적최대: 응답본문.결과.조건.전용면적최대,
          개월수: 응답본문.결과.조건.개월수,
          직거래제외: 응답본문.정제.직거래제외적용,
        });
        if (응답조건 !== 조건키) return;
        set상태({ kind: 'ok', 응답: 응답본문 });
        set표시조건(조건키);
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return;
        if (!살아있음 || 번호 !== 조회번호.current) return;
        set상태({ kind: 'error', 메시지: '네트워크 오류로 조회하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.' });
        set표시조건(조건키);
      }
    })();

    return () => {
      살아있음 = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [조건키, 조회요청]);

  function 스냅샷만들기(응답: 응답, 기준: string, 금액: number): 조회스냅샷 {
    return {
      지역코드: 응답.결과.조건.지역코드,
      지역: 응답.지역,
      단지: (단지선택 ?? d.단지 ?? '').trim(),
      주소:
        자동완성.kind === 'ok'
          ? (자동완성.후보.find(c => c.단지 === (단지선택 ?? d.단지))?.주소 ?? '')
          : '',
      전용면적: d.전용면적,
      금액,
      기준,
      tier: 응답.단계.tier,
      등급: 응답.등급.등급,
      거래기간: 응답.단계.집계?.기간 ?? '',
      표본수: 응답.단계.집계?.건수 ?? 0,
      조회시각: 응답.결과.조회시각,
      보정기준월: 응답.보정.적용 ? 응답.보정.기준월 : null,
    };
  }

  function source(응답: 응답, 기준: string): GoalAmountSource {
    const 보정표기 = 응답.보정.적용 ? ` · 시점 보정(${응답.보정.기준월} 기준)` : '';
    return {
      kind: 'market-lookup',
      label: 응답.결과.데모
        ? '개발용 데모 데이터 (실제 시세가 아닙니다)'
        : `국토교통부 아파트 매매 실거래가 · ${응답.단계.tier} ${응답.단계.라벨} · ${기준}${보정표기}`,
      url: 'https://www.data.go.kr/data/15126469/openapi.do',
      referenceDate: 응답.단계.집계?.기간 ?? 응답.결과.조건.종료월,
      checkedAt: 응답.결과.조회시각,
    };
  }

  return (
    <div className={g.lookup}>
      <div className={g.row}>
        <label className={g.field} htmlFor={codeId}>
          <span>지역 <em>시군구 이름 또는 코드 5자리</em></span>
          <input
            id={codeId} type="text" placeholder="예: 서울 송파구 또는 11710"
            value={지역입력}
            onChange={e => { set지역입력(e.target.value); set지역코드(''); }}
          />
        </label>
        <label className={g.field} htmlFor={monthId}>
          <span>조회 기간</span>
          <select id={monthId} value={개월수} onChange={e => set개월수(Number(e.target.value))}>
            {기간선택.map(m => <option key={m} value={m}>최근 {m}개월</option>)}
          </select>
        </label>
        <div className={g.field}>
          <span>조회</span>
          <button
            type="button"
            className={g.apply}
            onClick={() => set조회요청(n => n + 1)}
            disabled={상태.kind === 'loading' || !/^\d{5}$/.test(쓸코드)}
          >
            {상태.kind === 'loading' ? '조회 중…' : '실거래가 조회'}
          </button>
        </div>
      </div>

      {지역후보.length > 0 && !지역코드 && (
        <div className={g.chips} role="group" aria-label="지역 후보">
          {지역후보.map(s => (
            <button key={s.코드} type="button" className={g.chip}
              onClick={() => { set지역코드(s.코드); set지역입력(전체이름(s)); onDetail?.({ 지역: 전체이름(s) }); }}>
              {전체이름(s)} <small>{s.코드}</small>
            </button>
          ))}
        </div>
      )}

      {/* E2: 지역을 고른 뒤 단지명을 자동완성한다. 지역 없이는 부르지 않는다. */}
      <label className={g.field} htmlFor={aptId} style={{ marginTop: 14 }}>
        <span>단지명 <em>지역 안에서 최근 거래된 단지를 찾습니다</em></span>
        <input
          id={aptId}
          type="text"
          autoComplete="off"
          placeholder={/^\d{5}$/.test(쓸코드) ? '예: 잠실엘스' : '먼저 지역을 골라 주세요'}
          disabled={!/^\d{5}$/.test(쓸코드)}
          value={단지입력}
          onChange={e => set단지입력(e.target.value)}
        />
      </label>

      {!/^\d{5}$/.test(쓸코드) && (
        <p className={g.muted}>
          단지명만으로 전국을 찾는 기능은 아직 없습니다 — 쓰고 있는 공공데이터 인증키로는 공동주택 단지 목록 API 를 부를 수
          없습니다(별도 활용신청 필요, `docs/VERIFICATION.md` 19.9). 지역을 먼저 고르면 그 지역의 최근 거래에서 단지명을
          찾아 드립니다.
        </p>
      )}
      {자동완성.kind === 'loading' && <p className={g.muted}>단지명을 찾는 중…</p>}
      {자동완성.kind === 'error' && (
        <p role="alert" className={g.lookupError}>
          {자동완성.메시지}
          {자동완성.안내 && <><br />{자동완성.안내}</>}
        </p>
      )}
      {자동완성.kind === 'ok' && 자동완성.후보.length === 0 && (
        <p className={g.muted}>
          최근 6개월 거래에서 「{단지입력.trim() || '전체'}」와 맞는 단지를 찾지 못했습니다. 단지명을 직접 입력해도 조회할 수 있습니다.
        </p>
      )}
      {자동완성.kind === 'ok' && 자동완성.후보.length > 0 && (
        <>
          <div className={g.candidates} role="group" aria-label="단지 후보">
            {자동완성.후보.map(c => (
              <button
                key={`${c.단지}|${c.주소}`}
                type="button"
                className={g.chip}
                data-on={(단지선택 ?? d.단지) === c.단지}
                onClick={() => {
                  set단지입력(c.단지);
                  set단지선택(c.단지);
                  // 면적을 아직 안 골랐으면 가장 많이 거래된 면적을 후보로 채운다.
                  const 면적 = d.전용면적 ?? c.면적들[Math.floor(c.면적들.length / 2)] ?? null;
                  onDetail?.({ 단지: c.단지, 전용면적: 면적 });
                  // 조건이 바뀌면 효과가 **자동으로** 다시 조회한다.
                  // 여기서 직접 부르면 방금 바꾼 면적(d.전용면적)을 아직 못 읽는다.
                  set조회요청(n => n + 1);
                }}
              >
                {c.단지}
                {/* 같은 이름이 여럿이면 주소를 반드시 함께 보여 준다 */}
                {c.동명 && c.주소 && <small> {c.주소}</small>}
                <small> {c.건수}건 · 최근 {c.최근거래월.slice(0, 4)}-{c.최근거래월.slice(4, 6)}</small>
              </button>
            ))}
          </div>
          {자동완성.후보.some(c => c.동명) && (
            <p className={g.muted}>같은 이름의 단지가 여럿입니다 — 주소(법정동·지번)로 구분해 골라 주세요.</p>
          )}
          {자동완성.더있음 && <p className={g.muted}>후보가 더 있습니다. 단지명을 조금 더 입력해 주세요.</p>}
          {자동완성.데모 && <p className={g.warn}>개발용 데모 데이터입니다. 실제 단지가 아닙니다.</p>}
          {/* 면적 선택 — 고른 단지의 거래 면적만 보여 준다 */}
          {(() => {
            const 고른것 = 자동완성.후보.find(c => c.단지 === (단지선택 ?? d.단지));
            if (!고른것 || 고른것.면적들.length === 0) return null;
            return (
              <div className={g.chips} role="group" aria-label="전용면적 선택">
                {고른것.면적들.map(a => (
                  <button
                    key={a}
                    type="button"
                    className={g.chip}
                    data-on={d.전용면적 === a}
                    onClick={() => {
                      onDetail?.({ 전용면적: a });
                      set단지선택(고른것.단지);
                      // 면적이 바뀌면 조건키가 바뀌어 효과가 자동으로 다시 조회한다.
                      set조회요청(n => n + 1);
                    }}
                  >
                    전용 {a}㎡
                  </button>
                ))}
              </div>
            );
          })()}
        </>
      )}

      <label className={g.checkRow} htmlFor={directId}>
        <input id={directId} type="checkbox" checked={직거래포함} onChange={e => set직거래포함(e.target.checked)} />
        직거래도 포함 <em>기본은 제외합니다 — 시세와 동떨어진 금액이 섞이기 쉽습니다</em>
      </label>

      <p className={g.sourceNote}>
        단지명 {(단지선택 ?? d.단지) || '(미입력)'} · 전용면적{' '}
        {면적범위
          ? `${면적(d.전용면적)} ±${(면적허용비율 * 100).toFixed(0)}% (${면적범위.최소.toFixed(2)}~${면적범위.최대.toFixed(2)}㎡)`
          : 면적(d.전용면적)}{' '}
        조건으로 찾습니다. 지역·단지·면적·기간을 바꾸면 이전 결과를 지우고 자동으로 다시 조회합니다.
        조건에 맞는 거래가 적으면 단계적으로 범위를 넓혀(T1 → T5) 찾고, 어느 단계 결과인지 표시합니다.
        조회 결과는 신고된 과거 거래 자료이며 미래 가격 예측이나 매수 추천이 아닙니다.
      </p>

      {상태.kind === 'error' && (
        <p role="alert" className={g.lookupError}>
          {상태.메시지}
          {상태.안내 && <><br />{상태.안내}</>}
        </p>
      )}

      {상태.kind === 'ok' && <Result 응답={상태.응답} 선택={선택} onSelect={set선택}
        onApply={(금액, 기준) => onApply(금액, source(상태.응답, 기준), 스냅샷만들기(상태.응답, 기준, 금액))}
        onPickApt={이름 => {
          set단지선택(이름);
          set조회요청(n => n + 1);
        }} />}
    </div>
  );
}

function Result({ 응답, 선택, onSelect, onApply, onPickApt }: {
  응답: 응답;
  선택: 실거래 | null;
  onSelect: (t: 실거래) => void;
  onApply: (금액: number, 기준: string) => void;
  onPickApt: (이름: string) => void;
}) {
  const { 결과, 단계, 정제, 등급, 보정 } = 응답;
  const 집계 = 단계.집계;

  return (
    <div className={g.lookupResult}>
      {응답.폴백?.사용 && (
        <p className={g.warn} role="status">{응답.폴백.안내}</p>
      )}

      <div className={g.lookupHead}>
        <div>
          <b>
            <span className={`${g.grade} ${등급색[등급.등급]}`}>신뢰 {등급.등급}</span>
            <span className={g.tier}>{단계.tier} · {단계.라벨}</span>
            조건에 쓴 거래 {단계.거래.length}건
            {결과.데모 && <span className={g.demo}>데모 데이터</span>}
            <LandPermitBadge 지역={응답.지역} 유형="매매" />
            {보정.적용 && <span className={g.verify}>시점 보정 적용</span>}
          </b>
          <small>
            {단계.설명}
            <br />{등급.사유} {등급.참고용 && <b>참고용입니다 — 반드시 직접 확인해 주세요.</b>}
            <br />{응답.지역} · {집계?.기간 ?? '—'} · 조회 {new Date(결과.조회시각).toLocaleString('ko-KR')}
            {응답.캐시 && ' · 캐시된 결과'}
            <br />출처: {응답.출처} (<a href={응답.안내} target="_blank" rel="noreferrer noopener">API 안내</a>)
            {단계.해제제외 > 0 && <><br />조건에 맞는 거래 중 해제 신고된 {단계.해제제외}건은 집계에서 제외했습니다.</>}
            {결과.해제제외전체 > 단계.해제제외 && <><br />같은 지역 전체로는 해제 신고 {결과.해제제외전체}건이 있었습니다 (참고).</>}
            {정제.직거래제외 > 0 && <><br />직거래 {정제.직거래제외}건을 제외했습니다.</>}
            {정제.이상치제외 > 0 && <><br />IQR 이상치 {정제.이상치제외}건을 제외했습니다.</>}
            {결과.잘림 && <><br />거래가 많아 일부만 집계했습니다. 조회 기간을 줄이면 더 정확합니다.</>}
          </small>
        </div>
      </div>

      {응답.단지후보.length > 1 && (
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

      {단계.시도.length > 0 && (
        <details className={g.tiers}>
          <summary>단계별 조회 결과 ({단계.시도.length}단계 시도)</summary>
          <table className={g.lookupTable}>
            <thead><tr><th scope="col">단계</th><th scope="col">범위</th><th scope="col">조건에 든 거래</th><th scope="col">정제 후</th><th scope="col">결과</th></tr></thead>
            <tbody>
              {단계.시도.map(s => (
                <tr key={s.tier} data-on={s.tier === 단계.tier}>
                  <td><b>{s.tier}</b></td>
                  <td>{s.라벨}</td>
                  <td>{s.건수}건</td>
                  <td>{s.정제후건수}건</td>
                  <td>{s.통과 ? '사용' : '건수 부족 → 다음 단계'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}

      {단계.tier === 'T6' || 단계.대표금액 === null ? (
        <div className={g.manual}>
          <p className={g.warn} role="status">
            {단계.단지못찾음
              ? '적으신 단지명으로는 이 지역에서 거래를 찾지 못했습니다. 단지명이 정확한지 확인해 주세요 — 신축이어서 거래가 아직 없을 수도 있습니다. 지역 평균으로 대신 추정하지는 않았습니다.'
              : '쓸 수 있는 실거래를 찾지 못했습니다. 신축이거나 거래가 드문 단지일 수 있습니다.'}
            {' '}금액을 위 「목표금액」 칸에 직접 입력해 주세요.
          </p>
          <div className={g.chips}>
            {응답.공식링크.map(l => (
              <a key={l.url} className={g.chip} href={l.url} target="_blank" rel="noreferrer noopener">
                {l.이름} ↗ <small>{l.설명}</small>
              </a>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className={g.stats}>
            <div><small>{단계.단가환산 ? '환산 추정치' : '중간값'}</small><b>{formatKRW(단계.대표금액)}</b></div>
            {단계.단가환산 && 단계.제곱미터당중간값 !== null && (
              <div><small>㎡당 단가 중간값</small><b>{formatKRW(Math.round(단계.제곱미터당중간값))}</b></div>
            )}
            {집계 && <div><small>실거래 평균</small><b>{formatKRW(집계.평균)}</b></div>}
            {집계 && <div><small>실거래 최저 ~ 최고</small><b>{formatKRW(집계.최저)} ~ {formatKRW(집계.최고)}</b></div>}
          </div>

          {단계.단가환산 && (
            <p className={g.sourceNote}>
              이 금액은 거래가 아니라 <b>㎡당 단가 × 목표 면적 {면적(단계.목표면적)}</b> 으로 계산한 <b>추정치</b>입니다.
              같은 면적의 실거래가 아니므로 실제 거래가와 다를 수 있습니다.
            </p>
          )}

          {/* 실거래 원값과 시점 보정 추정치를 나란히 구분해 보여준다 */}
          {보정.적용 ? (
            <div className={g.adjustBox}>
              <b>시점 보정</b>
              <p>
                {보정.기준월.slice(0, 4)}년 {Number(보정.기준월.slice(4, 6))}월 기준으로 환산했습니다
                (지수 {보정.기준월지수.toFixed(2)}).
                <br />출처: {보정.출처} · {보정.통계표명} · 기준시점 {보정.기준시점}
                <br />지역: {보정.분류명}
                <br />지역 평균 지수로 환산한 <b>추정치</b>입니다 — 이 단지가 지역 평균과 다르게
                움직였다면 실제와 차이가 납니다. 실거래 원값과 함께 보세요.
                {보정.미보정 > 0 && <><br />거래 {보정.미보정}건은 해당 월 지수가 없어 보정하지 못했습니다.</>}
              </p>
              <div className={g.stats}>
                <div><small>실거래 중간값 (원값)</small><b>{집계 ? formatKRW(집계.중간값) : '—'}</b></div>
                <div><small>시점 보정 중간값 (추정)</small><b className={g.adjusted}>{formatKRW(보정.보정중간값)}</b></div>
              </div>
            </div>
          ) : (
            <p className={g.warn} role="status">
              {보정.최근거래개월 !== null && 보정.최근거래개월 > 0
                ? `가장 최근 거래가 ${보정.최근거래개월}개월 전입니다. 시점 보정이 적용되지 않았습니다. `
                : '시점 보정이 적용되지 않았습니다. '}
              {보정.사유}
            </p>
          )}

          <div className={g.lookupActions}>
            <button type="button" className={g.apply}
              onClick={() => onApply(단계.대표금액!, `${단계.단가환산 ? '㎡당 단가 환산' : '중간값'} · ${집계?.기간 ?? ''} · ${단계.거래.length}건`)}>
              {단계.단가환산 ? '환산 추정치 적용' : '중간값 적용'} ({formatKRW(단계.대표금액)})
            </button>
            {보정.적용 && (
              <button type="button" className={g.apply}
                onClick={() => onApply(보정.보정중간값, `시점 보정 중간값 · 기준 ${보정.기준월}`)}>
                보정 추정치 적용 ({formatKRW(보정.보정중간값)})
              </button>
            )}
            <button type="button" className={g.apply} disabled={!선택}
              onClick={() => 선택 && onApply(선택.거래금액, `선택 거래 ${선택.거래일} ${선택.단지} ${선택.층 ?? '—'}층`)}>
              {선택 ? `선택한 거래 적용 (${formatKRW(선택.거래금액)})` : '거래를 선택하면 적용할 수 있어요'}
            </button>
          </div>

          <div className={g.lookupScroll}>
            <Rows 거래들={단계.거래.slice(0, 50)} 선택={선택} onSelect={onSelect} 보정={보정} />
          </div>
        </>
      )}

      {결과.참고.length > 0 && (
        <details className={g.lookupMore}>
          <summary>같은 지역의 다른 거래 {결과.참고.length}건 (참고)</summary>
          <div className={g.lookupScroll}>
            <Rows 거래들={결과.참고.slice(0, 50)} 선택={선택} onSelect={onSelect} 보정={{ 적용: false, 사유: '', 최근거래개월: null }} />
          </div>
        </details>
      )}
    </div>
  );
}
