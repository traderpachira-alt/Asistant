import { createStore, del, get, set } from 'idb-keyval';
import type { DB, LocalConfig } from '../types';
import { normalize } from './merge';
import { uid } from './util';

// Asistan ile aynı alan adında çalışır: veriler ayrı bir veritabanında tutulur
const store = createStore('fitkal', 'kv');
const DB_KEY = 'db';
const LOCAL_KEY = 'local';

export async function loadDB(): Promise<DB> {
  return normalize(await get<DB>(DB_KEY, store));
}

export const saveDB = (db: DB) => set(DB_KEY, db, store);

export async function loadLocal(): Promise<LocalConfig> {
  const l = await get<LocalConfig>(LOCAL_KEY, store);
  return { ...l, deviceId: l?.deviceId ?? uid() };
}

export const saveLocal = (l: LocalConfig) => set(LOCAL_KEY, l, store);

export async function wipeAll() {
  await del(DB_KEY, store);
  await del(LOCAL_KEY, store);
}

/**
 * Aynı tarayıcıda Asistan kuruluysa onun bağlantı kodunu (GitHub token) bul.
 * iPhone'da ana ekran uygulamalarının depoları ayrı olduğundan orada genelde bulunamaz.
 */
export async function findAsistanToken(): Promise<string | undefined> {
  try {
    const l = await get<{ sync?: { token?: string } }>('asistan-local');
    return l?.sync?.token || undefined;
  } catch {
    return undefined;
  }
}

/** Safari’nin veriyi kendiliğinden silmemesi için kalıcı depolama iste */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* desteklenmiyor */
  }
}
