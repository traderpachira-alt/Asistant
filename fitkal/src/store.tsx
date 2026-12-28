import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DayLog, DB, Habit, ID, LocalConfig, Settings, Workout } from './types';
import { emptyDB } from './types';
import { loadDB, loadLocal, requestPersistence, saveDB, saveLocal, wipeAll } from './lib/storage';
import { mergeDB, normalize, sameDB } from './lib/merge';
import { decryptJSON, encryptJSON, tokenSecret } from './lib/crypto';
import { createGist, findGist, GistError, readGist, writeGist } from './lib/gist';
import { uid } from './lib/util';
import { checkId } from './lib/stats';

export type SyncState = 'off' | 'idle' | 'syncing' | 'ok' | 'error';

interface Store {
  db: DB;
  local: LocalConfig;
  syncState: SyncState;
  saveWorkout(w: Partial<Workout> & Pick<Workout, 'type' | 'date'>): Workout;
  deleteWorkout(id: ID): void;
  /** Günlük kaydı güncelle (yoksa oluştur) */
  patchDay(date: string, patch: Partial<Omit<DayLog, 'id' | 'updatedAt'>>): void;
  toggleHabit(habitId: ID, date: string): void;
  saveHabit(h: Partial<Habit> & { name: string }): Habit;
  deleteHabit(id: ID): void;
  saveSettings(s: Partial<Settings>): void;
  importDB(db: DB, mode: 'merge' | 'replace'): void;
  updateLocal(patch: Partial<LocalConfig>): void;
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

export function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<DB | null>(null);
  const [local, setLocal] = useState<LocalConfig | null>(null);
  const [syncState, setSyncState] = useState<SyncState>('off');

  const dbRef = useRef<DB>(emptyDB());
  const localRef = useRef<LocalConfig | null>(null);
  const syncing = useRef(false);
  const pending = useRef(false);
  const syncTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    (async () => {
      const d = await loadDB();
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

  const updateLocal = useCallback((patch: Partial<LocalConfig>) => commitLocal({ ...localRef.current!, ...patch }), [commitLocal]);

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
      const secret = tokenSecret(cfg.token);
      let remote: DB | null = null;
      if (remoteEnv) {
        try {
          remote = normalize(await decryptJSON<DB>(remoteEnv, secret));
        } catch {
          throw new Error('Gist’teki Fitkal verisi başka bir bağlantı koduyla kaydedilmiş. İlk kurduğunuz cihazdaki kodu girin.');
        }
      }
      const snapshot = dbRef.current;
      const merged = remote ? mergeDB(snapshot, remote) : snapshot;
      if (!remote || !sameDB(merged, remote)) {
        const env = await encryptJSON(merged, secret, remoteEnv?.salt);
        if (gistId) await writeGist(cfg.token, gistId, env);
        else gistId = await createGist(cfg.token, env);
      }
      if (!sameDB(merged, snapshot)) commitDB(mergeDB(dbRef.current, merged));
      if (!sameDB(dbRef.current, merged)) pending.current = true;
      const cur = localRef.current!;
      if (cur.sync) commitLocal({ ...cur, sync: { token: cur.sync.token, gistId: gistId ?? undefined, lastSyncAt: Date.now() } });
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

  const update = useCallback(
    (fn: (d: DB) => DB) => {
      commitDB(fn(dbRef.current));
      scheduleSync();
    },
    [commitDB, scheduleSync],
  );

  useEffect(() => {
    if (!local) return;
    syncNow().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!local]);

  useEffect(() => {
    const onVis = () => document.visibilityState === 'visible' && syncNow().catch(() => {});
    const onOnline = () => syncNow().catch(() => {});
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onOnline);
    };
  }, [syncNow]);

  const store = useMemo<Store | null>(() => {
    if (!db || !local) return null;
    const now = () => Date.now();
    return {
      db,
      local,
      syncState,

      saveWorkout(w) {
        const prev = w.id ? dbRef.current.workouts[w.id] : undefined;
        const workout: Workout = { duration: 45, ...prev, ...w, id: w.id ?? uid(), updatedAt: now() };
        update((d) => ({ ...d, workouts: { ...d.workouts, [workout.id]: workout } }));
        return workout;
      },

      deleteWorkout(id) {
        update((d) => ({ ...d, workouts: omit(d.workouts, [id]), deleted: tomb(d, [id]) }));
      },

      patchDay(date, patch) {
        update((d) => {
          const prev = d.days[date];
          return { ...d, days: { ...d.days, [date]: { ...prev, ...patch, id: date, updatedAt: now() } } };
        });
      },

      toggleHabit(habitId, date) {
        update((d) => {
          const id = checkId(habitId, date);
          const done = !d.checks[id]?.done;
          return { ...d, checks: { ...d.checks, [id]: { id, habitId, date, done, updatedAt: now() } } };
        });
      },

      saveHabit(h) {
        const d0 = dbRef.current;
        const prev = h.id ? d0.habits[h.id] : undefined;
        const maxOrder = Math.max(0, ...Object.values(d0.habits).map((x) => x.order));
        const habit: Habit = { order: maxOrder + 1, createdAt: now(), ...prev, ...h, id: h.id ?? uid(), updatedAt: now() };
        update((d) => ({ ...d, habits: { ...d.habits, [habit.id]: habit } }));
        return habit;
      },

      deleteHabit(id) {
        update((d) => {
          const cIds = Object.values(d.checks).filter((c) => c.habitId === id).map((c) => c.id);
          return { ...d, habits: omit(d.habits, [id]), checks: omit(d.checks, cIds), deleted: tomb(d, [id, ...cIds]) };
        });
      },

      saveSettings(s) {
        update((d) => ({ ...d, settings: { ...d.settings, ...s, updatedAt: now() } }));
      },

      importDB(incoming, mode) {
        const inc = normalize(incoming);
        if (mode === 'merge') {
          update((d) => mergeDB(d, inc));
          return;
        }
        update((d) => {
          const t = now();
          const gone = [d.workouts, d.days, d.habits, d.checks].flatMap((r) => Object.keys(r));
          const bump = <T extends { updatedAt: number }>(r: Record<ID, T>) =>
            Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { ...v, updatedAt: t + 1 }])) as Record<ID, T>;
          return {
            version: 1,
            workouts: bump(inc.workouts),
            days: bump(inc.days),
            habits: bump(inc.habits),
            checks: bump(inc.checks),
            deleted: tomb(d, gone, t),
            settings: { ...inc.settings, updatedAt: t + 1 },
          };
        });
      },

      updateLocal,
      syncNow,

      async connectSync(token) {
        const prev = localRef.current!.sync;
        commitLocal({ ...localRef.current!, sync: { token: token.trim(), gistId: prev?.token === token.trim() ? prev.gistId : undefined } });
        try {
          await syncNow();
        } catch (e) {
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
