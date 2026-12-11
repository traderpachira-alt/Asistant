import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Client, DB, ID, LocalConfig, Payment, Series, Session, Settings } from './types';
import { emptyDB } from './types';
import { loadDB, loadLocal, requestPersistence, saveDB, saveLocal, wipeAll } from './lib/storage';
import { materializeSeries } from './lib/recurrence';
import { mergeDB, normalize, sameDB } from './lib/merge';
import { decryptJSON, encryptJSON, tokenSecret, type Envelope } from './lib/crypto';
import { createGist, findGist, GistError, readGist, writeGist } from './lib/gist';
import { uid } from './lib/util';
import { addDays, parseLocal, toDateKey, todayKey } from './lib/dates';

export type SyncState = 'off' | 'idle' | 'syncing' | 'ok' | 'error';

interface Store {
  db: DB;
  local: LocalConfig;
  syncState: SyncState;
  // veri işlemleri
  saveClient(c: Partial<Client> & { name: string }): Client;
  deleteClient(id: ID): void;
  saveSession(s: Partial<Session> & Pick<Session, 'clientId' | 'start'>): Session;
  deleteSession(id: ID, scope?: 'one' | 'following'): void;
  createSeries(s: Omit<Series, 'id' | 'updatedAt'>): Series;
  endSeries(id: ID, lastDate: string): void;
  savePayment(p: Partial<Payment> & Pick<Payment, 'clientId' | 'amount'>): Payment;
  deletePayment(id: ID): void;
  saveSettings(s: Partial<Settings>): void;
  importDB(db: DB, mode: 'merge' | 'replace'): void;
  // cihaz ayarları
  updateLocal(patch: Partial<LocalConfig>): void;
  // senkron
  syncNow(): Promise<void>;
  connectSync(token: string): Promise<void>;
  disconnectSync(): void;
  wipeDevice(): Promise<void>;
}

const Ctx = createContext<Store | null>(null);

export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('Store yok');
  return s;
};

const tomb = (db: DB, ids: ID[], t = Date.now()) => {
  const deleted = { ...db.deleted };
  for (const id of ids) deleted[id] = t;
  return deleted;
};

const omit = <T,>(rec: Record<ID, T>, ids: ID[]) => {
  const out = { ...rec };
  for (const id of ids) delete out[id];
  return out;
};

async function openRemote(env: Envelope, secrets: (string | undefined)[]): Promise<{ remote: DB; primaryOk: boolean }> {
  for (let i = 0; i < secrets.length; i++) {
    const sec = secrets[i];
    if (!sec) continue;
    try {
      return { remote: normalize(await decryptJSON<DB>(env, sec)), primaryOk: i === 0 };
    } catch {
      /* sıradaki anahtarı dene */
    }
  }
  throw new Error(
    'Gist’teki veri başka bir bağlantı koduyla kaydedilmiş. İlk kurduğunuz cihazda Ayarlar → “Bağlantı kodunu kopyala” ile aldığınız kodu girin.',
  );
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<DB | null>(null);
  const [local, setLocal] = useState<LocalConfig | null>(null);
  const [syncState, setSyncState] = useState<SyncState>('off');

  const dbRef = useRef<DB>(emptyDB());
  const localRef = useRef<LocalConfig | null>(null);
  const syncing = useRef(false);
  const pending = useRef(false);
  const syncTimer = useRef<number | undefined>(undefined);

  // ---- yükleme ----
  useEffect(() => {
    (async () => {
      let d = await loadDB();
      const gen = materializeSeries(d);
      if (gen) d = { ...d, sessions: gen };
      const l = await loadLocal();
      dbRef.current = d;
      localRef.current = l;
      await saveLocal(l);
      setDb(d);
      setLocal(l);
      setSyncState(l.sync ? 'idle' : 'off');
      requestPersistence();
    })();
  }, []);

  const commitDB = useCallback((next: DB) => {
    dbRef.current = next;
    setDb(next);
    saveDB(next);
  }, []);

  const commitLocal = useCallback((next: LocalConfig) => {
    localRef.current = next;
    setLocal(next);
    saveLocal(next);
  }, []);

  const updateLocal = useCallback(
    (patch: Partial<LocalConfig>) => commitLocal({ ...localRef.current!, ...patch }),
    [commitLocal],
  );

  // ---- senkron ----
  const syncNow = useCallback(async () => {
    const cfg = localRef.current?.sync;
    if (!cfg) return;
    if (syncing.current) {
      pending.current = true;
      return;
    }
    syncing.current = true;
    setSyncState('syncing');
    try {
      let gistId = cfg.gistId ?? (await findGist(cfg.token));
      let remoteEnv = null;
      if (gistId) {
        try {
          remoteEnv = await readGist(cfg.token, gistId);
        } catch (e) {
          if (e instanceof GistError && e.status === 404) gistId = await findGist(cfg.token);
          else throw e;
          if (gistId) remoteEnv = await readGist(cfg.token, gistId);
        }
      }
      const primary = tokenSecret(cfg.token);
      let remote: DB | null = null;
      let primaryOk = false;
      if (remoteEnv) {
        ({ remote, primaryOk } = await openRemote(remoteEnv, [primary, cfg.passphrase, ...(cfg.prevTokens ?? []).map(tokenSecret)]));
      }
      const snapshot = dbRef.current;
      const merged = remote ? mergeDB(snapshot, remote) : snapshot;
      // Eski bir anahtarla şifrelenmişse yeni anahtarla yeniden yaz
      if (!remote || !primaryOk || !sameDB(merged, remote)) {
        const env = await encryptJSON(merged, primary, primaryOk ? remoteEnv?.salt : undefined);
        if (gistId) await writeGist(cfg.token, gistId, env);
        else gistId = await createGist(cfg.token, env);
      }
      if (!sameDB(merged, snapshot)) {
        let next = mergeDB(dbRef.current, merged);
        const gen = materializeSeries(next);
        if (gen) next = { ...next, sessions: gen };
        commitDB(next);
      }
      // Senkron sürerken yerel değişiklik yapıldıysa bir tur daha
      if (!sameDB(dbRef.current, merged)) pending.current = true;
      const cur = localRef.current!;
      if (cur.sync)
        commitLocal({
          ...cur,
          sync: { token: cur.sync.token, gistId: gistId ?? undefined, lastSyncAt: Date.now() },
        });
      setSyncState('ok');
    } catch (e) {
      const cur = localRef.current!;
      if (cur.sync) commitLocal({ ...cur, sync: { ...cur.sync, lastError: (e as Error).message } });
      setSyncState('error');
      throw e;
    } finally {
      syncing.current = false;
      if (pending.current) {
        pending.current = false;
        window.clearTimeout(syncTimer.current);
        syncTimer.current = window.setTimeout(() => syncNow().catch(() => {}), 1500);
      }
    }
  }, [commitDB, commitLocal]);

  const scheduleSync = useCallback(() => {
    if (!localRef.current?.sync) return;
    window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(() => syncNow().catch(() => {}), 2500);
  }, [syncNow]);

  /** Veri değişikliği: kaydet, serileri tamamla, senkron planla */
  const update = useCallback(
    (fn: (d: DB) => DB) => {
      let next = fn(dbRef.current);
      const gen = materializeSeries(next);
      if (gen) next = { ...next, sessions: gen };
      commitDB(next);
      scheduleSync();
    },
    [commitDB, scheduleSync],
  );

  // açılışta senkron
  useEffect(() => {
    if (!local) return;
    syncNow().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!local]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') return;
      // gün değişmiş olabilir: serileri tamamla
      const gen = materializeSeries(dbRef.current);
      if (gen) commitDB({ ...dbRef.current, sessions: gen });
      syncNow().catch(() => {});
    };
    const onOnline = () => syncNow().catch(() => {});
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onOnline);
    };
  }, [syncNow, commitDB]);

  const store = useMemo<Store | null>(() => {
    if (!db || !local) return null;
    const now = () => Date.now();
    return {
      db,
      local,
      syncState,

      saveClient(c) {
        const prev = c.id ? dbRef.current.clients[c.id] : undefined;
        const client: Client = {
          fee: dbRef.current.settings.defaultFee,
          createdAt: now(),
          ...prev,
          ...c,
          id: c.id ?? uid(),
          updatedAt: now(),
        };
        update((d) => ({ ...d, clients: { ...d.clients, [client.id]: client } }));
        return client;
      },

      deleteClient(id) {
        update((d) => {
          const sIds = Object.values(d.sessions).filter((s) => s.clientId === id).map((s) => s.id);
          const pIds = Object.values(d.payments).filter((p) => p.clientId === id).map((p) => p.id);
          const rIds = Object.values(d.series).filter((s) => s.clientId === id).map((s) => s.id);
          return {
            ...d,
            clients: omit(d.clients, [id]),
            sessions: omit(d.sessions, sIds),
            payments: omit(d.payments, pIds),
            series: omit(d.series, rIds),
            deleted: tomb(d, [id, ...sIds, ...pIds, ...rIds]),
          };
        });
      },

      saveSession(s) {
        const d0 = dbRef.current;
        const prev = s.id ? d0.sessions[s.id] : undefined;
        const client = d0.clients[s.clientId];
        const session: Session = {
          duration: d0.settings.defaultDuration,
          fee: client?.fee ?? d0.settings.defaultFee,
          status: 'planned',
          ...prev,
          ...s,
          id: s.id ?? uid(),
          updatedAt: now(),
        };
        update((d) => ({ ...d, sessions: { ...d.sessions, [session.id]: session } }));
        return session;
      },

      deleteSession(id, scope = 'one') {
        update((d) => {
          const s = d.sessions[id];
          if (!s) return d;
          if (scope === 'following' && s.seriesId && d.series[s.seriesId]) {
            const series = d.series[s.seriesId];
            const day = s.start.slice(0, 10);
            const ids = Object.values(d.sessions)
              .filter((x) => x.seriesId === s.seriesId && x.start.slice(0, 10) >= day && x.status === 'planned')
              .map((x) => x.id);
            const endDate = toDateKey(addDays(parseLocal(day), -1));
            const ids2 = ids.includes(id) ? ids : [...ids, id];
            if (endDate < series.startDate) {
              return { ...d, series: omit(d.series, [series.id]), sessions: omit(d.sessions, ids2), deleted: tomb(d, [series.id, ...ids2]) };
            }
            return {
              ...d,
              series: { ...d.series, [series.id]: { ...series, endDate, updatedAt: now() } },
              sessions: omit(d.sessions, ids2),
              deleted: tomb(d, ids2),
            };
          }
          return { ...d, sessions: omit(d.sessions, [id]), deleted: tomb(d, [id]) };
        });
      },

      createSeries(s) {
        const series: Series = { ...s, id: uid(), updatedAt: now() };
        update((d) => ({ ...d, series: { ...d.series, [series.id]: series } }));
        return series;
      },

      endSeries(id, lastDate) {
        update((d) => {
          const series = d.series[id];
          if (!series) return d;
          const ids = Object.values(d.sessions)
            .filter((x) => x.seriesId === id && x.start.slice(0, 10) > lastDate && x.status === 'planned')
            .map((x) => x.id);
          return {
            ...d,
            series: { ...d.series, [id]: { ...series, endDate: lastDate, updatedAt: now() } },
            sessions: omit(d.sessions, ids),
            deleted: tomb(d, ids),
          };
        });
      },

      savePayment(p) {
        const prev = p.id ? dbRef.current.payments[p.id] : undefined;
        const payment: Payment = { date: todayKey(), method: 'nakit', ...prev, ...p, id: p.id ?? uid(), updatedAt: now() };
        update((d) => ({ ...d, payments: { ...d.payments, [payment.id]: payment } }));
        return payment;
      },

      deletePayment(id) {
        update((d) => ({ ...d, payments: omit(d.payments, [id]), deleted: tomb(d, [id]) }));
      },

      saveSettings(s) {
        update((d) => ({ ...d, settings: { ...d.settings, ...s, updatedAt: now() } }));
      },

      importDB(incoming, mode) {
        const inc = normalize(incoming);
        if (mode === 'merge') {
          update((d) => mergeDB(d, inc));
        } else {
          // Tam değiştirme: mevcut ve gelmeyen her kaydı sil, geleni yeni zamanla yaz
          update((d) => {
            const t = now();
            const gone = [d.clients, d.sessions, d.series, d.payments].flatMap((r) => Object.keys(r));
            const bump = <T extends { updatedAt: number }>(r: Record<ID, T>) =>
              Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { ...v, updatedAt: t + 1 }])) as Record<ID, T>;
            const deleted = tomb(d, gone, t);
            return {
              version: 1,
              clients: bump(inc.clients),
              sessions: bump(inc.sessions),
              series: bump(inc.series),
              payments: bump(inc.payments),
              deleted,
              settings: { ...inc.settings, updatedAt: t + 1 },
            };
          });
        }
      },

      updateLocal,

      syncNow,

      async connectSync(token) {
        const prev = localRef.current!.sync;
        const t = token.trim();
        // Token değişiyorsa eski token, eski verinin şifresini çözmek için saklanır
        const prevTokens = prev && prev.token !== t ? [prev.token, ...(prev.prevTokens ?? [])] : prev?.prevTokens;
        commitLocal({ ...localRef.current!, sync: { token: t, gistId: prev?.gistId, passphrase: prev?.passphrase, prevTokens } });
        try {
          await syncNow();
        } catch (e) {
          // Başarısızsa eski ayara dön
          commitLocal({ ...localRef.current!, sync: prev });
          setSyncState(prev ? 'error' : 'off');
          throw e;
        }
      },

      disconnectSync() {
        commitLocal({ ...localRef.current!, sync: undefined });
        setSyncState('off');
      },

      async wipeDevice() {
        await wipeAll();
        location.reload();
      },
    };
  }, [db, local, syncState, update, updateLocal, commitLocal, syncNow]);

  if (!store) return <div className="splash">Yükleniyor…</div>;
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
