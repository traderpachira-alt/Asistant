import { emptyDB, type Base, type DB } from '../types';

const COLLECTIONS = ['clients', 'sessions', 'series', 'payments'] as const;

function mergeCollection<T extends Base>(a: Record<string, T>, b: Record<string, T>, deleted: Record<string, number>) {
  const out: Record<string, T> = {};
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[id];
    const y = b[id];
    const pick = !x ? y! : !y ? x : y.updatedAt > x.updatedAt ? y : x;
    const del = deleted[id];
    if (del !== undefined && del >= pick.updatedAt) continue;
    out[id] = pick;
  }
  return out;
}

/**
 * İki veritabanını kayıt bazında birleştirir. Değişmeli (a,b) = (b,a):
 * her kayıtta en son değiştirilen kazanır, silme kayıtları korunur.
 */
export function mergeDB(a: DB, b: DB): DB {
  a = normalize(a);
  b = normalize(b);
  const deleted: Record<string, number> = { ...a.deleted };
  for (const [id, t] of Object.entries(b.deleted)) deleted[id] = Math.max(deleted[id] ?? 0, t);
  const out = emptyDB();
  out.deleted = deleted;
  for (const c of COLLECTIONS) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (out as any)[c] = mergeCollection(a[c] as Record<string, Base>, b[c] as Record<string, Base>, deleted);
  }
  out.settings = b.settings.updatedAt > a.settings.updatedAt ? b.settings : a.settings;
  return out;
}

/** Eksik alanları tamamlar (eski/yarım veriler için) */
export function normalize(db: Partial<DB> | undefined): DB {
  const e = emptyDB();
  if (!db) return e;
  return {
    version: 1,
    clients: db.clients ?? {},
    sessions: db.sessions ?? {},
    series: db.series ?? {},
    payments: db.payments ?? {},
    deleted: db.deleted ?? {},
    settings: { ...e.settings, ...(db.settings ?? {}) },
  };
}

/** Anahtar sırasından bağımsız karşılaştırma için kararlı JSON */
export function stableStringify(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`)
    .join(',')}}`;
}

export const sameDB = (a: DB, b: DB) => stableStringify(a) === stableStringify(b);
