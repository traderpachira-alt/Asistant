import type { AgeGroup, DB, ID, Session, SessionMode } from '../types';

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
