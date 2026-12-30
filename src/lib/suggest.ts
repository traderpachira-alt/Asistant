import type { AgeGroup, DB, ID, Session, SessionMode } from '../types';
import { addDays, addMonthsClamped, parseLocal, toDateKey, toLocalISO } from './dates';

/** En son girilen kayıt: önce elle düzenlenen (updatedAt), eşitse tarihi en yeni olan */
function latest(list: Session[]): Session | undefined {
  let best: Session | undefined;
  for (const s of list) {
    if (s.status === 'cancelled') continue;
    if (!best || s.updatedAt > best.updatedAt || (s.updatedAt === best.updatedAt && s.start > best.start)) best = s;
  }
  return best;
}

export interface Suggestion {
  mode?: SessionMode;
  ageGroup?: AgeGroup;
  duration?: number;
  fee?: number;
  time?: string;
}

/** Danışanın son seansından öneri */
export function suggestForClient(db: DB, clientId: ID): Suggestion | null {
  const c = db.clients[clientId];
  const last = latest(Object.values(db.sessions).filter((s) => s.clientId === clientId));
  if (!last) return c ? { fee: c.fee || undefined } : null;
  // Danışan kartındaki ücret son seanstan sonra değiştirildiyse o geçerli
  const fee = c && c.fee > 0 && c.updatedAt > last.updatedAt ? c.fee : last.fee;
  return { mode: last.mode, ageGroup: last.ageGroup, duration: last.duration, fee, time: last.start.slice(11, 16) };
}

/** Seans tipi (yüz yüze / online) değişince: bu danışanın o tipteki son seansının süre ve ücreti */
export function suggestForMode(db: DB, mode: SessionMode, clientId: ID): Suggestion | null {
  const last = latest(Object.values(db.sessions).filter((s) => s.clientId === clientId && (s.mode ?? 'yuzyuze') === mode));
  return last ? { duration: last.duration, fee: last.fee } : null;
}

/** En son girilen oda kirası (tüm danışanlar): yeni yüz yüze seansta ön tanımlı gelir */
export function lastRoomFee(db: DB): number | undefined {
  let best: Session | undefined;
  for (const s of Object.values(db.sessions)) {
    if (s.roomFee === undefined || (s.mode ?? 'yuzyuze') !== 'yuzyuze') continue;
    if (!best || s.updatedAt > best.updatedAt || (s.updatedAt === best.updatedAt && s.start > best.start)) best = s;
  }
  let r = best?.roomFee;
  let at = best?.updatedAt ?? -1;
  for (const s of Object.values(db.series)) {
    if (s.roomFee !== undefined && (s.mode ?? 'yuzyuze') === 'yuzyuze' && s.updatedAt > at) {
      r = s.roomFee;
      at = s.updatedAt;
    }
  }
  return r;
}

/** Danışanın bugünden sonra planlı seansı var mı */
export function upcomingSession(db: DB, clientId: ID, now = new Date()): Session | undefined {
  const nowKey = toLocalISO(now);
  let best: Session | undefined;
  for (const s of Object.values(db.sessions)) {
    if (s.clientId !== clientId || s.status !== 'planned' || s.start < nowKey) continue;
    if (!best || s.start < best.start) best = s;
  }
  return best;
}

/** Danışanın alışılmış seans aralığı (hafta): son seanslar arasındaki boşluğun ortancası, 1/2/4'e yuvarlanır */
export function usualIntervalWeeks(db: DB, clientId: ID): number {
  const days = Object.values(db.sessions)
    .filter((s) => s.clientId === clientId && (s.status === 'done' || s.status === 'noshow'))
    .map((s) => parseLocal(s.start.slice(0, 10)).getTime() / 86400000)
    .sort((a, b) => a - b)
    .slice(-5);
  const gaps: number[] = [];
  for (let i = 1; i < days.length; i++) gaps.push(Math.round(days[i]! - days[i - 1]!));
  if (!gaps.length) return 1;
  gaps.sort((a, b) => a - b);
  const median = gaps[Math.floor(gaps.length / 2)]!;
  return median >= 21 ? 4 : median >= 11 ? 2 : 1;
}

/** Tamamlanan seanstan n hafta sonrası; bugünden önceye düşerse ileri kaydırılır */
export function nextDate(fromStart: string, weeks: number, now = new Date()): string {
  const today = toDateKey(now);
  let d = addDays(parseLocal(fromStart.slice(0, 10)), weeks * 7);
  for (let i = 0; i < 60 && toDateKey(d) <= today; i++) d = addDays(d, weeks * 7);
  return toDateKey(d);
}

/** Tamamlanan seanstan 1 ay sonrası (ayın aynı günü); bugünden önceye düşerse sonraki aylara kaydırılır */
export function nextMonthDate(fromStart: string, now = new Date()): string {
  const today = toDateKey(now);
  const from = parseLocal(fromStart.slice(0, 10));
  let k = toDateKey(addMonthsClamped(from, 1));
  for (let n = 2; n < 60 && k <= today; n++) k = toDateKey(addMonthsClamped(from, n));
  return k;
}
