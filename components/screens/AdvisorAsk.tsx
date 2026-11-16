'use client';

/**
 * 「직접 질문하기」 — 자유 질문 입력칸.
 *
 * 규칙 기반 질문이 기본이고 이것은 그 아래에 둔다.
 * **로그인 사용자만** 보이고 `/demo`(읽기 전용)에서는 숨긴다 — 호출하는 쪽이
 * `readOnly` 를 보고 아예 렌더하지 않는다.
 *
 * `GEMINI_API_KEY` 가 없으면 서버가 503 과 「준비 중」을 돌려주고, 화면은 그 안내만
 * 보여준다. 규칙 기반 답변은 그대로 쓸 수 있다.
 */

import { useId, useState } from 'react';
import RichText from '../ui/RichText';
import { usePlan } from '../PlanContext';
import { 질문길이상한 } from '../../lib/gemini';
import u from '../ui/ui.module.css';
import s from '../preview/preview.module.css';

type 대체답변 = {
  id: string;
  질문: string;
  답: { 본문: string[]; 근거: { 라벨: string; 값: string }[] };
};

type 상태 =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; 메시지: string; 준비중?: boolean }
  | { kind: 'ok'; 본문: string; 남은횟수: number | null; 고지: string }
  | { kind: 'unverified'; 안내: string; 사유: string; 어긋난값: string[]; 대체: 대체답변 | null; 고지: string };

export default function AdvisorAsk() {
  const { client } = usePlan();
  const [질문, set질문] = useState('');
  const [상태, set상태] = useState<상태>({ kind: 'idle' });
  const boxId = useId();

  async function 물어보기() {
    const q = 질문.trim();
    if (q === '') return;
    set상태({ kind: 'loading' });
    try {
      const res = await fetch('/api/advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // 고객 자료는 아직 브라우저에 있다 — 서버가 검증한 뒤 쓴다.
        body: JSON.stringify({ 질문: q, client }),
      });
      const body = await res.json();
      if (!res.ok) {
        set상태({ kind: 'error', 메시지: body?.오류 ?? '질문에 답하지 못했습니다.', 준비중: !!body?.준비중 });
        return;
      }
      if (body.검증됨 === false) {
        set상태({
          kind: 'unverified',
          안내: body.안내,
          사유: body.사유,
          어긋난값: body.어긋난값 ?? [],
          대체: body.대체답변 ?? null,
          고지: body.고지,
        });
        return;
      }
      set상태({ kind: 'ok', 본문: body.본문, 남은횟수: body.남은횟수 ?? null, 고지: body.고지 });
    } catch {
      set상태({ kind: 'error', 메시지: '네트워크 오류로 질문하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.' });
    }
  }

  return (
    <div className={u.askBox}>
      <label className={u.askLabel} htmlFor={boxId}>
        직접 질문하기
        <em>미리 준비된 질문 밖의 것을 물어보세요. 이 고객의 계산 결과만 근거로 답합니다.</em>
      </label>
      <div className={u.askRow}>
        <textarea
          id={boxId}
          rows={2}
          maxLength={질문길이상한}
          placeholder={client.household.members.length < 2
            ? "예: 내 집 마련 시점을 늦추면 월 여유는 어떻게 달라지나요?"
            : "예: 둘째를 2032년으로 미루면 현금흐름이 얼마나 나아지나요?"}
          value={질문}
          onChange={e => set질문(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void 물어보기();
          }}
        />
        <button type="button" className={u.askSend} onClick={() => void 물어보기()} disabled={상태.kind === 'loading' || 질문.trim() === ''}>
          {상태.kind === 'loading' ? '묻고 있어요…' : '질문하기'}
        </button>
      </div>
      <p className={u.askHint}>
        {질문.length}/{질문길이상한}자 · Ctrl(⌘)+Enter 로도 보낼 수 있어요 ·
        이름·연락처는 보내지 않고 수치와 목표만 보냅니다.
      </p>

      {상태.kind === 'error' && (
        <p className={상태.준비중 ? u.askPending : u.askError} role="alert">
          {상태.메시지}
        </p>
      )}

      {상태.kind === 'ok' && (
        <div className={u.askAnswer}>
          <b>
            AI 답변 <span className={u.askVerified}>수치 검증 통과</span>
          </b>
          {상태.본문.split(/\n{2,}/).map((문단, i) => (
            <p key={i}>{문단}</p>
          ))}
          <small>
            {상태.고지}
            {상태.남은횟수 !== null && ` · 오늘 남은 질문 ${상태.남은횟수}회`}
          </small>
        </div>
      )}

      {상태.kind === 'unverified' && (
        <div className={u.askAnswer}>
          <b>
            AI 답변 폐기 <span className={u.askRejected}>검증 실패</span>
          </b>
          <p>{상태.안내}</p>
          <small>
            {상태.사유}
            {상태.어긋난값.length > 0 && ` (${상태.어긋난값.slice(0, 5).join(', ')})`}
          </small>
          {상태.대체 && (
            <div className={u.askFallback}>
              <b>{상태.대체.질문}</b>
              {상태.대체.답.본문.map((문단, i) => (
                <p key={i}>
                  <RichText>{문단}</RichText>
                </p>
              ))}
              <div className={s.chips}>
                {상태.대체.답.근거.map(g => (
                  <span key={g.라벨}>
                    {g.라벨} <i>{g.값}</i>
                  </span>
                ))}
              </div>
            </div>
          )}
          <small>{상태.고지}</small>
        </div>
      )}
    </div>
  );
}
