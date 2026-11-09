'use client';

/**
 * 고객 저장소 공급자.
 *
 * DB 환경변수가 있으면 서버(`/api/clients` → Supabase), 없으면 브라우저
 * `localStorage` 를 쓴다. **화면은 어느 쪽인지 알 필요가 없다** — 이 훅만 본다.
 *
 * 어느 쪽을 쓸지는 **서버가 판단해서** `kind` 로 내려준다
 * (`app/clients/layout.tsx`). 공개 anon 키 유무 같은 간접 신호로 추측하지 않는다.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { localStore, 읽기 as 로컬읽기 } from '@/lib/storage/local';
import { remoteStore } from '@/lib/storage/remote';
import type { ClientStore } from '@/lib/storage/types';
import type { ClientRecord } from '@/lib/plan';

export type 저장소상태 = {
  종류: 'local' | 'db';
  /** 처음 불러오는 중인지 */
  로딩: boolean;
  clients: ClientRecord[];
  error: string | null;
  /** 한 명 저장(있으면 갱신) */
  저장: (client: ClientRecord) => Promise<void>;
  /** 특정 고객을 함수로 갱신 */
  갱신: (id: string, update: (client: ClientRecord) => ClientRecord) => Promise<void>;
  /** 브라우저에 남은 고객을 계정으로 옮긴다 (DB 모드에서만 의미 있음) */
  가져오기: () => Promise<{ 넣음: number; 건너뜀: number }>;
  /** 브라우저에 남아 있는 고객 수 — 가져오기 버튼을 보일지 정한다 */
  브라우저고객수: number;
};

const Ctx = createContext<저장소상태 | null>(null);

export default function ClientStoreProvider({
  kind,
  children,
}: {
  kind: 'local' | 'db';
  children: React.ReactNode;
}) {
  const store: ClientStore = useMemo(() => (kind === 'db' ? remoteStore : localStore), [kind]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [로딩, set로딩] = useState(true);
  const [브라우저고객수, set브라우저고객수] = useState(0);
  const 살아있음 = useRef(true);

  useEffect(() => {
    살아있음.current = true;
    return () => {
      살아있음.current = false;
    };
  }, []);

  useEffect(() => {
    let 취소됨 = false;
    void (async () => {
      const r = await store.목록();
      if (취소됨) return;
      setClients(r.clients);
      setError(r.error);
      set로딩(false);
      // DB 모드일 때만 브라우저에 남은 자료를 센다 — 가져오기 안내에 쓴다.
      if (kind === 'db') {
        try {
          set브라우저고객수(로컬읽기().clients.filter(c => !c.isExample).length);
        } catch {
          set브라우저고객수(0);
        }
      }
    })();
    return () => {
      취소됨 = true;
    };
  }, [store, kind]);

  const 저장 = useCallback(
    async (client: ClientRecord) => {
      const r = await store.저장(client);
      if (!살아있음.current) return;
      // 서버 구현은 저장 후 전체 목록을 돌려준다. 로컬도 같은 모양이다.
      setClients(r.clients);
      setError(r.error);
    },
    [store],
  );

  const 갱신 = useCallback(
    async (id: string, update: (client: ClientRecord) => ClientRecord) => {
      const 현재 = clients.find(c => c.id === id);
      if (!현재) return;
      await 저장({ ...update(현재), updatedAt: new Date().toISOString() });
    },
    [clients, 저장],
  );

  const 가져오기 = useCallback(async () => {
    const 브라우저자료 = 로컬읽기().clients.filter(c => !c.isExample);
    const 결과 = await store.가져오기(브라우저자료);
    if (!살아있음.current) return 결과;
    const r = await store.목록();
    setClients(r.clients);
    setError(r.error);
    // 한 번 옮기면 버튼을 숨긴다 (1회성).
    set브라우저고객수(0);
    return 결과;
  }, [store]);

  const value: 저장소상태 = {
    종류: kind,
    로딩,
    clients,
    error,
    저장,
    갱신,
    가져오기,
    브라우저고객수,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useClientStore(): 저장소상태 {
  const v = useContext(Ctx);
  if (!v) throw new Error('useClientStore 는 ClientStoreProvider 안에서만 쓸 수 있습니다');
  return v;
}
