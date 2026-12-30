import type { Client, DB, ID, Session } from '../types';
import { parseLocal, toDateKey } from './dates';

/** Seans ücreti borca yazılır mı? */
export const isCharged = (s: Session) => s.status === 'done' || ((s.status === 'noshow' || s.status === 'cancelled') && !!s.charge);

export type PayState = 'paid' | 'partial' | 'unpaid' | 'none';

export interface ClientLedger {
  charged: number;
  paid: number;
  /** pozitif: danışanın borcu, negatif: avans (fazla ödeme) */
  balance: number;
  /** Geçmişten kalan borç ve henüz ödenmemiş kısmı */
  pastDebt: number;
  pastDebtRemaining: number;
  /** seans id -> ödeme durumu (ödemeler önce geçmiş borca, sonra eskiden yeniye seanslara dağıtılır) */
  sessionState: Record<ID, PayState>;
  sessionPaid: Record<ID, number>;
  unpaidCount: number;
}

export function clientLedger(db: DB, clientId: ID): ClientLedger {
  const sessions = Object.values(db.sessions)
    .filter((s) => s.clientId === clientId && isCharged(s))
    .sort((a, b) => (a.start < b.start ? -1 : 1));
  const paid = Object.values(db.payments)
    .filter((p) => p.clientId === clientId)
    .reduce((t, p) => t + p.amount, 0);
  const pastDebt = Math.max(0, db.clients[clientId]?.pastDebt ?? 0);
  let pool = paid;
  const pastPaid = Math.min(pool, pastDebt);
  pool -= pastPaid;
  let charged = pastDebt;
  let unpaidCount = 0;
  const sessionState: Record<ID, PayState> = {};
  const sessionPaid: Record<ID, number> = {};
  for (const s of sessions) {
    charged += s.fee;
    const take = Math.min(pool, s.fee);
    pool -= take;
    sessionPaid[s.id] = take;
    if (s.fee <= 0 || take >= s.fee - 0.001) sessionState[s.id] = 'paid';
    else if (take > 0) {
      sessionState[s.id] = 'partial';
      unpaidCount++;
    } else {
      sessionState[s.id] = 'unpaid';
      unpaidCount++;
    }
  }
  return { charged, paid, balance: charged - paid, pastDebt, pastDebtRemaining: pastDebt - pastPaid, sessionState, sessionPaid, unpaidCount };
}

export function allLedgers(db: DB): Record<ID, ClientLedger> {
  const out: Record<ID, ClientLedger> = {};
  for (const id of Object.keys(db.clients)) out[id] = clientLedger(db, id);
  return out;
}

/** Borç özeti metni: "Geçmiş borç + 2 seans" */
export function debtSummary(l: ClientLedger): string {
  const parts: string[] = [];
  if (l.pastDebtRemaining > 0.001) parts.push('Geçmiş borç');
  if (l.unpaidCount) parts.push(`${l.unpaidCount} seans`);
  return parts.join(' + ');
}

/** Oda kirası bu seans için ödenmiş sayılır mı: yüz yüze ve yapıldı / gelmedi (oda tutulmuştu) */
export const isRoomPaid = (s: Session) => (s.mode ?? 'yuzyuze') === 'yuzyuze' && (s.status === 'done' || s.status === 'noshow') && (s.roomFee ?? 0) > 0;

export interface MonthReport {
  collected: number;
  accrued: number;
  /** Bu ay ödenen oda kirası */
  roomCost: number;
  /** Hak edilen − oda kirası */
  net: number;
  doneCount: number;
  cancelledCount: number;
  noshowCount: number;
  plannedCount: number;
}

/** monthKey: YYYY-MM */
export function monthReport(db: DB, monthKey: string): MonthReport {
  const r: MonthReport = { collected: 0, accrued: 0, roomCost: 0, net: 0, doneCount: 0, cancelledCount: 0, noshowCount: 0, plannedCount: 0 };
  for (const p of Object.values(db.payments)) if (p.date.startsWith(monthKey)) r.collected += p.amount;
  for (const s of Object.values(db.sessions)) {
    if (!s.start.startsWith(monthKey)) continue;
    if (isCharged(s)) r.accrued += s.fee;
    if (isRoomPaid(s)) r.roomCost += s.roomFee!;
    if (s.status === 'done') r.doneCount++;
    else if (s.status === 'cancelled') r.cancelledCount++;
    else if (s.status === 'noshow') r.noshowCount++;
    else r.plannedCount++;
  }
  r.net = r.accrued - r.roomCost;
  return r;
}

/** Saati geçmiş ama durumu hâlâ "planlandı" olan seanslar */
export function overdueSessions(db: DB, now = new Date()): Session[] {
  return Object.values(db.sessions)
    .filter((s) => s.status === 'planned' && parseLocal(s.start).getTime() + s.duration * 60000 < now.getTime())
    .sort((a, b) => (a.start < b.start ? -1 : 1));
}

export function sessionsOnDay(db: DB, dateKey: string): Session[] {
  return Object.values(db.sessions)
    .filter((s) => s.start.startsWith(dateKey))
    .sort((a, b) => (a.start < b.start ? -1 : 1));
}

/** Aynı zaman aralığına denk gelen (iptal edilmemiş) diğer seanslar */
export function conflicts(db: DB, start: string, duration: number, ignoreId?: ID): Session[] {
  const a0 = parseLocal(start).getTime();
  const a1 = a0 + duration * 60000;
  const day = start.slice(0, 10);
  return Object.values(db.sessions).filter((s) => {
    if (s.id === ignoreId || s.status === 'cancelled' || !s.start.startsWith(day)) return false;
    const b0 = parseLocal(s.start).getTime();
    const b1 = b0 + s.duration * 60000;
    return a0 < b1 && b0 < a1;
  });
}

export function activeClients(db: DB): Client[] {
  return Object.values(db.clients)
    .filter((c) => !c.archived)
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

export function lastAndNextSession(db: DB, clientId: ID) {
  const now = toDateKey(new Date()) + 'T00:00';
  let last: Session | undefined;
  let next: Session | undefined;
  for (const s of Object.values(db.sessions)) {
    if (s.clientId !== clientId || s.status === 'cancelled') continue;
    if (s.start < now) {
      if (!last || s.start > last.start) last = s;
    } else if (!next || s.start < next.start) next = s;
  }
  return { last, next };
}
