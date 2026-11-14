'use client';

/**
 * 만원 단위 금액 입력칸 (로드맵 E4·E7).
 *
 * - 사용자는 **만원**으로 적고, `onChange` 는 **정수 원**을 돌려준다.
 * - 소수를 허용하고 1만원 배수 제약을 두지 않는다 (80.7 → 807,000).
 * - 빈칸은 `null`(미입력)이고 `0`(무소득·무자산)과 다르다.
 * - 음수·문자·무한대는 그 자리에서 사유를 보여 준다. 저장을 0 으로 만들지 않는다.
 *
 * `type="text"` 를 쓰는 이유: `type="number"` + `step` 조합이 브라우저 단계에서
 * 80.7 을 거부했던 결함의 원인이다. 검증은 `lib/money.ts` 가 한다.
 */

import { useState } from 'react';

import { 만원라벨, 만원파싱, 만원표시 } from '@/lib/money';

export type MoneyInputProps = {
  /** 저장된 값 (정수 원). null = 미입력 */
  value: number | null;
  onChange: (원: number | null) => void;
  label: string;
  /** '월' · '연' — 라벨 옆과 보조 문구에 함께 쓴다 */
  period?: '월' | '연' | '';
  id?: string;
  placeholder?: string;
  음수허용?: boolean;
  필수?: boolean;
  /** 입력칸 아래 한 줄 안내 */
  hint?: string;
  disabled?: boolean;
  className?: string;
};

export default function MoneyInput({
  value,
  onChange,
  label,
  period = '',
  id,
  placeholder = '미입력',
  음수허용 = false,
  필수 = false,
  hint,
  disabled,
  className,
}: MoneyInputProps) {
  const [글, set글] = useState(() => 만원표시(value));
  const [오류, set오류] = useState<string | null>(null);
  const [본값, set본값] = useState(value);

  // 바깥에서 값이 바뀌면(참고값 적용·되돌리기) 입력칸도 따라간다.
  // 사용자가 타이핑 중인 문자열이 이미 같은 값을 뜻하면 건드리지 않는다 —
  // 「80.」 처럼 입력 중인 모양이 「80」으로 바뀌어 커서가 튀지 않게.
  // (렌더 중 state 조정: https://react.dev/reference/react/useState — 효과를 쓰지 않는다)
  if (value !== 본값) {
    set본값(value);
    const 현재 = 만원파싱(글, { 음수허용 });
    const 같음 = (현재.상태 === '정상' && 현재.값 === value) || (현재.상태 === '미입력' && value === null);
    if (!같음) {
      set글(만원표시(value));
      set오류(null);
    }
  }

  function 바뀜(raw: string) {
    set글(raw);
    const r = 만원파싱(raw, { 음수허용 });
    if (r.상태 === '오류') {
      set오류(r.사유);
      return;
    }
    set오류(null);
    onChange(r.값);
  }

  const inputId = id ?? `money-${label.replace(/\s/g, '-')}`;
  return (
    <label className={className} htmlFor={inputId} data-money-input>
      <span>
        {label}
        {필수 ? ' *' : ''}
        <i>만원{period ? ` · ${period}` : ''}</i>
      </span>
      <input
        id={inputId}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={글}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={오류 ? true : undefined}
        aria-describedby={오류 ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
        onChange={e => 바뀜(e.target.value)}
      />
      {오류 ? (
        <small id={`${inputId}-error`} role="alert" data-error>
          {오류}
        </small>
      ) : (
        <small id={`${inputId}-hint`}>
          {hint ?? (value === null ? '비워 두면 「미입력」으로 저장합니다. 0 은 「없음」입니다.' : 만원라벨(value, period))}
        </small>
      )}
    </label>
  );
}
