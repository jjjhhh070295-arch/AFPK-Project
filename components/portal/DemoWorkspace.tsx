'use client';

/**
 * 공개 예시 고객 화면 (`/demo`).
 *
 * `lib/client-store.ts` 를 쓰지 않는다 — 고객 레코드를 `useState` 로만 들고 있어
 * 단계 이동·슬라이더·노후 패널은 그대로 동작하고 변경은 저장되지 않는다.
 * `sampleClient()` 가 항상 같은 초기값을 만들므로 새로고침하면 초기값으로 돌아온다.
 *
 * `initialStep` 은 서버(`app/demo/page.tsx`)가 `?step=` 에서 정해 넘긴다.
 */

import { useState } from 'react';
import { sampleClient, type ClientRecord } from '@/lib/plan';
import { PlanProvider } from '../PlanContext';
import PersonaPreview from '../preview/PersonaPreview';

export default function DemoWorkspace({ initialStep = 0 }: { initialStep?: number }) {
  const [client, setClient] = useState<ClientRecord>(sampleClient);
  return (
    <PlanProvider
      client={client}
      onUpdate={update => setClient(current => ({ ...update(current), updatedAt: current.updatedAt }))}
      readOnly
    >
      <PersonaPreview storageError={null} readOnly initialStep={initialStep} />
    </PlanProvider>
  );
}
