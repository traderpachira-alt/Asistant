import type { DB, Series, Session } from '../types';
import { addDays, parseLocal, toDateKey } from './dates';

/** Süresiz serilerde kaç gün ilerisi için seans oluşturulur */
export const HORIZON_DAYS = 84;

/**
 * Tekrarlayan seansın oluşumlarına sabit id verilir (seriId_YYYYMMDD).
 * Böylece iki cihaz aynı seansı üretse bile senkronda çift kayıt oluşmaz.
 * Otomatik üretilen kayıtların updatedAt değeri 1'dir: elle yapılan her düzenleme önceliklidir.
 */
export const occurrenceId = (seriesId: string, dateKey: string) => `${seriesId}_${dateKey.replace(/-/g, '')}`;

export function occurrenceDates(series: Series, until: string): string[] {
  const out: string[] = [];
  const end = series.endDate && series.endDate < until ? series.endDate : until;
  let d = parseLocal(series.startDate);
  const step = Math.max(1, series.intervalWeeks) * 7;
  for (let i = 0; i < 1000; i++) {
    const k = toDateKey(d);
    if (k > end) break;
    out.push(k);
    d = addDays(d, step);
  }
  return out;
}

/** Eksik seri oluşumlarını üretir. Değişiklik olduysa yeni sessions nesnesi döner. */
export function materializeSeries(db: DB, now = new Date()): Record<string, Session> | null {
  const until = toDateKey(addDays(now, HORIZON_DAYS));
  let changed = false;
  const sessions = { ...db.sessions };
  for (const s of Object.values(db.series)) {
    if (!db.clients[s.clientId]) continue;
    for (const day of occurrenceDates(s, until)) {
      const id = occurrenceId(s.id, day);
      if (sessions[id] || db.deleted[id] !== undefined) continue;
      sessions[id] = {
        id,
        updatedAt: 1,
        clientId: s.clientId,
        start: `${day}T${s.time}`,
        duration: s.duration,
        fee: s.fee,
        status: 'planned',
        mode: s.mode,
        ageGroup: s.ageGroup,
        seriesId: s.id,
      };
      changed = true;
    }
  }
  return changed ? sessions : null;
}
