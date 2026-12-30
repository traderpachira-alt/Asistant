import type { DB, Series, Session } from '../types';
import { addDays, addMonthsClamped, dayOfMonthLoc, parseLocal, toDateKey } from './dates';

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
  const first = parseLocal(series.startDate);
  const step = Math.max(1, series.intervalWeeks) * 7;
  for (let i = 0; i < 1000; i++) {
    // Aylık seride her oluşum başlangıçtan hesaplanır: 31 Ocak → 28 Şubat → 31 Mart
    const k = toDateKey(series.freq === 'monthly' ? addMonthsClamped(first, i) : addDays(first, i * step));
    if (k > end) break;
    out.push(k);
  }
  return out;
}

/** "Her hafta", "2 haftada bir", "Her ayın 15'inde" */
export function seriesLabel(s: Pick<Series, 'freq' | 'intervalWeeks' | 'startDate'>): string {
  if (s.freq === 'monthly') return `Her ayın ${dayOfMonthLoc(parseLocal(s.startDate).getDate())}`;
  return s.intervalWeeks === 1 ? 'Her hafta' : `${s.intervalWeeks} haftada bir`;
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
        roomFee: s.roomFee,
        ageGroup: s.ageGroup,
        seriesId: s.id,
      };
      changed = true;
    }
  }
  return changed ? sessions : null;
}
