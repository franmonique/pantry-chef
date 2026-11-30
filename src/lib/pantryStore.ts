// Pantry state that works offline: changes are saved on the device first,
// then pushed to Supabase whenever there's a connection.
import { useSyncExternalStore } from 'react';
import { addToPantry, fetchPantryIds, removeFromPantry } from './api';

type Op = { id: number; on: boolean };
const KEY_IDS = 'pc.pantry.ids';
const KEY_QUEUE = 'pc.pantry.queue';

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or unavailable: ignore */
  }
}

let ids = new Set<number>(load<number[]>(KEY_IDS, []));
let queue: Op[] = load<Op[]>(KEY_QUEUE, []);
let status: 'synced' | 'pending' | 'syncing' | 'offline' = queue.length ? 'pending' : 'synced';
let version = 0;
const listeners = new Set<() => void>();

function emit() {
  version++;
  save(KEY_IDS, [...ids]);
  save(KEY_QUEUE, queue);
  listeners.forEach((l) => l());
}

export function setPantry(id: number, on: boolean) {
  if (on) ids.add(id);
  else ids.delete(id);
  queue = [...queue.filter((o) => o.id !== id), { id, on }];
  status = 'pending';
  emit();
  void flush();
}

let flushing = false;
export async function flush() {
  if (flushing || queue.length === 0) return;
  if (!navigator.onLine) {
    status = 'offline';
    emit();
    return;
  }
  flushing = true;
  status = 'syncing';
  emit();
  const ops = queue;
  try {
    await addToPantry(ops.filter((o) => o.on).map((o) => o.id));
    await removeFromPantry(ops.filter((o) => !o.on).map((o) => o.id));
    queue = queue.filter((o) => !ops.includes(o));
    status = queue.length ? 'pending' : 'synced';
  } catch {
    status = navigator.onLine ? 'pending' : 'offline';
  } finally {
    flushing = false;
    emit();
  }
  if (queue.length && status === 'pending') setTimeout(() => void flush(), 5000);
}

/** Push local changes, then load the latest pantry from the server (other devices' changes). */
export async function syncPantry() {
  await flush();
  if (queue.length || !navigator.onLine) return;
  try {
    const remote = await fetchPantryIds();
    ids = new Set(remote);
    status = 'synced';
    emit();
  } catch {
    /* keep local copy */
  }
}

export function clearLocalPantry() {
  ids = new Set();
  queue = [];
  status = 'synced';
  emit();
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void syncPantry());
  window.addEventListener('offline', () => {
    status = 'offline';
    emit();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncPantry();
  });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function usePantry() {
  useSyncExternalStore(subscribe, () => version);
  return { ids, status, has: (id: number) => ids.has(id), set: setPantry, count: ids.size };
}
