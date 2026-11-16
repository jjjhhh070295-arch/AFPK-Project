'use client';

/**
 * 공개 예시 고객 화면 (`/demo`).
 *
 * `lib/client-store.ts` 를 쓰지 않는다 — 고객 레코드를 `useState` 로만 들고 있어
 * 단계 이동·슬라이더·노후 패널은 그대로 동작하고 변경은 저장되지 않는다.
 * 기본 화면은 김OO 부부다. 독신 사례로 바꿔도 저장 자료를 읽거나 쓰지 않는다.
 *
 * `initialStep` 은 서버(`app/demo/page.tsx`)가 `?step=` 에서 정해 넘긴다.
 */

import { useState } from 'react';
import { sampleClient, type ClientRecord } from '@/lib/plan';
import { 독신예시고객 } from '@/lib/household/single-example';
import { PlanProvider } from '../PlanContext';
import PersonaPreview from '../preview/PersonaPreview';
import s from './portal.module.css';

type 사례 = 'couple' | 'single';

function 사례고객(사례: 사례): ClientRecord {
  return 사례 === 'couple' ? sampleClient() : 독신예시고객();
}

export default function DemoWorkspace({ initialStep = 0 }: { initialStep?: number }) {
  const [사례, set사례] = useState<사례>('couple');
  const [client, setClient] = useState<ClientRecord>(() => sampleClient());

  function 전환(next: 사례) {
    if (next === 사례) return;
    set사례(next);
    // 이전 고객의 금액·목표·체크가 남지 않게 레코드 전체를 새로 만든다.
    setClient(사례고객(next));
  }

  return (
    <>
      <div className={s.notice} data-print="hide" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <b>예시 사례</b>
        <button type="button" className={사례 === 'couple' ? s.primary : s.secondary} onClick={() => 전환('couple')}>
          예비부부 · 김OO
        </button>
        <button type="button" className={사례 === 'single' ? s.primary : s.secondary} onClick={() => 전환('single')}>
          독신 · 이도현
        </button>
        <span>저장 자료와 분리된 화면입니다. 전환해도 고객 목록은 바뀌지 않습니다.</span>
      </div>
      <PlanProvider
        key={client.id}
        client={client}
        onUpdate={update => setClient(current => ({ ...update(current), updatedAt: current.updatedAt }))}
        readOnly
      >
        <PersonaPreview key={client.id} storageError={null} readOnly initialStep={initialStep} />
      </PlanProvider>
    </>
  );
}
