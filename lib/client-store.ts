'use client';
import { useSyncExternalStore } from 'react';
import { sampleClient, type ClientRecord } from './plan';
import { validateInput } from './client-fields';
const KEY = 'lifeplan.clients.v1';
type Snapshot = { clients: ClientRecord[]; error: string | null };
let snapshot: Snapshot | null = null;
const listeners = new Set<() => void>();
function emit() { listeners.forEach(fn => fn()); }
function read(): Snapshot {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { clients: [sampleClient()], error: null };
    const data = JSON.parse(raw);
    if (data.version !== 1 || !Array.isArray(data.clients) || !data.clients.every(isClient)) throw new Error('invalid');
    return { clients: data.clients, error: null };
  } catch {
    return { clients: [sampleClient()], error: '저장된 고객 자료를 읽을 수 없습니다. 현재 변경은 저장되지 않을 수 있어요. 브라우저 저장 권한을 확인해 주세요.' };
  }
}
function isClient(value: unknown): value is ClientRecord {
  if (!value || typeof value !== 'object') return false;
  const c = value as ClientRecord;
  if (typeof c.id !== 'string' || typeof c.name !== 'string' || typeof c.notes !== 'string' || typeof c.isExample !== 'boolean' || !c.input || !c.initialInput || !c.settings || !c.checklist || !c.informationChecks) return false;
  const s = c.settings;
  return validateInput(c.input) === null && validateInput(c.initialInput) === null && ['전세','반전세','월세'].includes(s.selected) &&
    ['대환금리','투자수익률'].every(k => Number.isFinite(s[k as '대환금리'])) &&
    ['대환적용','노후충격','보수적연금','퇴직급여반영'].every(k => typeof s[k as '대환적용'] === 'boolean') &&
    ['적정','최소'].includes(s.생활수준) && ['직전70','패널'].includes(s.생활비방식) && !!s.퇴직연금설정 && !!s.연금override;
}
function getSnapshot() { return snapshot ??= read(); }
function serverSnapshot() { return null; }
function subscribe(fn: () => void) {
  listeners.add(fn);
  const sync = (event: StorageEvent) => { if (event.key === KEY || event.key === null) { snapshot = read(); emit(); } };
  window.addEventListener('storage',sync);
  return () => { listeners.delete(fn); window.removeEventListener('storage',sync); };
}
function write(clients: ClientRecord[]) {
  let error: string | null = null;
  try { localStorage.setItem(KEY,JSON.stringify({ version: 1, clients })); }
  catch { error = '브라우저 저장에 실패했습니다. 현재 화면에서는 사용할 수 있지만 새로고침하면 변경이 사라질 수 있어요.'; }
  snapshot = { clients,error }; emit();
}
export function updateClient(id: string, update: (client: ClientRecord) => ClientRecord) {
  write(getSnapshot().clients.map(c => c.id === id ? { ...update(c),updatedAt:new Date().toISOString() } : c));
}
export function addClient(client: ClientRecord) { write([...getSnapshot().clients, client]); }
export function useClients() { return useSyncExternalStore(subscribe,getSnapshot,serverSnapshot); }
