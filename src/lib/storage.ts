import { get, set, del } from 'idb-keyval';
import type { DB, LocalConfig } from '../types';
import { normalize } from './merge';
import { uid } from './util';

const DB_KEY = 'asistan-db';
const LOCAL_KEY = 'asistan-local';

export async function loadDB(): Promise<DB> {
  return normalize(await get<DB>(DB_KEY));
}

export const saveDB = (db: DB) => set(DB_KEY, db);

export async function loadLocal(): Promise<LocalConfig> {
  const l = await get<LocalConfig & { pin?: unknown; lockAfterMin?: unknown }>(LOCAL_KEY);
  // PIN kilidi kaldırıldı: eski sürümden kalan ayarları temizle
  const { pin: _pin, lockAfterMin: _lock, ...rest } = l ?? {};
  void _pin;
  void _lock;
  return { ...rest, deviceId: l?.deviceId ?? uid() };
}

export const saveLocal = (l: LocalConfig) => set(LOCAL_KEY, l);

export async function wipeAll() {
  await del(DB_KEY);
  await del(LOCAL_KEY);
}

/** Safari’nin veriyi kendiliğinden silmemesi için kalıcı depolama iste */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* desteklenmiyor */
  }
}
