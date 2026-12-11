import type { Client, DB, Session } from '../types';
import { addDays, parseLocal, toDateKey, toLocalISO } from './dates';
import { upcomingSession } from './suggest';

export const DAY_NAMES = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

export const planDay = (db: DB) => db.settings.planDay ?? 2;
export const planTime = (db: DB) => db.settings.planTime ?? '09:00';

export const isPlanDay = (db: DB, now = new Date()) => now.getDay() === planDay(db);

/** Bugünden sonraki (bugün hariç) ilk planlama günü */
export function nextPlanDay(db: DB, now = new Date()): string {
  let d = addDays(parseLocal(toDateKey(now)), 1);
  while (d.getDay() !== planDay(db)) d = addDays(d, 1);
  return toDateKey(d);
}

/** Erteleme seçenekleri: danışan bu tarihteki planlama gününde listeye geri döner */
export function snoozeOptions(db: DB, now = new Date()): { label: string; until: string }[] {
  const next = nextPlanDay(db, now);
  // "1 ay": bugünden en az 4 hafta sonraki ilk planlama günü
  const month = nextPlanDay(db, addDays(parseLocal(toDateKey(now)), 27));
  return [
    { label: '1 hafta', until: next },
    { label: '2 hafta', until: toDateKey(addDays(parseLocal(next), 7)) },
    { label: '1 ay', until: month },
  ];
}

export interface PlanItem {
  client: Client;
  /** Son (iptal edilmemiş) geçmiş seans */
  last: Session;
  daysSince: number;
}

/**
 * Sıradaki seansı planlanmamış danışanlar: arşivde değil, geçmişte en az bir seansı var,
 * ileride planlı seansı yok ve ertelenmemiş. En uzun süredir bekleyen başta.
 */
export function needsPlanning(db: DB, now = new Date()): PlanItem[] {
  const nowISO = toLocalISO(now);
  const today = toDateKey(now);
  const lastBy: Record<string, Session> = {};
  for (const s of Object.values(db.sessions)) {
    if (s.status === 'cancelled' || s.start >= nowISO) continue;
    const cur = lastBy[s.clientId];
    if (!cur || s.start > cur.start) lastBy[s.clientId] = s;
  }
  const out: PlanItem[] = [];
  for (const [cid, last] of Object.entries(lastBy)) {
    const client = db.clients[cid];
    if (!client || client.archived) continue;
    if (client.planSnoozeUntil && client.planSnoozeUntil > today) continue;
    if (upcomingSession(db, cid, now)) continue;
    const daysSince = Math.round((parseLocal(today).getTime() - parseLocal(last.start.slice(0, 10)).getTime()) / 86400000);
    out.push({ client, last, daysSince });
  }
  return out.sort((a, b) => b.daysSince - a.daysSince || a.client.name.localeCompare(b.client.name, 'tr'));
}
