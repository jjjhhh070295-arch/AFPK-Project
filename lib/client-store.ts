'use client';
import { useSyncExternalStore } from 'react';
import { type ClientRecord } from './plan';
import {
  LEGACY_CHECKLIST_KEY,
  STORAGE_KEY,
  STORAGE_KEY_V1,
  STORAGE_KEY_V2,
  STORAGE_KEY_V3,
  migrateStored,
  serialize,
} from './client-migrate';

type Snapshot = { clients: ClientRecord[]; error: string | null };
let snapshot: Snapshot | null = null;
const listeners = new Set<() => void>();
function emit() { listeners.forEach(fn => fn()); }

function item(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function read(): Snapshot {
  let result;
  try {
    result = migrateStored(
      item(STORAGE_KEY),
      item(STORAGE_KEY_V3),
      item(STORAGE_KEY_V2),
      item(STORAGE_KEY_V1),
      item(LEGACY_CHECKLIST_KEY),
    );
  } catch {
    return { clients: [], error: '저장된 고객 자료를 읽을 수 없습니다. 현재 변경은 저장되지 않을 수 있어요. 브라우저 저장 권한을 확인해 주세요.' };
  }
  // 옛 버전에서 올라온 결과는 바로 현재 버전으로 적어 둔다.
  // 옛 자료는 지우지 않고, 변환 직전 원본을 백업 키에도 남긴다.
  if (result.migrated) {
    try {
      if (result.backup) localStorage.setItem(result.backup.key, result.backup.raw);
      localStorage.setItem(STORAGE_KEY, serialize(result.clients));
    } catch { /* 저장이 막힌 환경 */ }
  }
  return { clients: result.clients, error: result.error };
}

function getSnapshot() { return snapshot ??= read(); }
function serverSnapshot() { return null; }
function subscribe(fn: () => void) {
  listeners.add(fn);
  const sync = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === STORAGE_KEY_V3 || event.key === STORAGE_KEY_V2 || event.key === STORAGE_KEY_V1 || event.key === null) { snapshot = read(); emit(); }
  };
  window.addEventListener('storage', sync);
  return () => { listeners.delete(fn); window.removeEventListener('storage', sync); };
}

function write(clients: ClientRecord[]) {
  let error: string | null = null;
  try { localStorage.setItem(STORAGE_KEY, serialize(clients)); }
  catch { error = '브라우저 저장에 실패했습니다. 현재 화면에서는 사용할 수 있지만 새로고침하면 변경이 사라질 수 있어요.'; }
  snapshot = { clients, error }; emit();
}

export function updateClient(id: string, update: (client: ClientRecord) => ClientRecord) {
  write(getSnapshot().clients.map(c => c.id === id ? { ...update(c), updatedAt: new Date().toISOString() } : c));
}
export function addClient(client: ClientRecord) { write([...getSnapshot().clients, client]); }
export function useClients() { return useSyncExternalStore(subscribe, getSnapshot, serverSnapshot); }
