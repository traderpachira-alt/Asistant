import type { DB, Series, Session } from '../types';
import { parseLocal } from './dates';
import { initials } from './util';

const pad = (n: number) => String(n).padStart(2, '0');
const utc = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

/** 75 karakterden uzun satırları RFC 5545’e göre katlar */
function fold(line: string): string {
  if (line.length <= 74) return line;
  const parts: string[] = [];
  for (let i = 0; i < line.length; i += 73) parts.push((i ? ' ' : '') + line.slice(i, i + 73));
  return parts.join('\r\n');
}

export function buildICS(db: DB, sessions: Session[]): string {
  const now = utc(new Date());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Asistan//TR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const s of sessions) {
    const c = db.clients[s.clientId];
    const who = c ? (db.settings.calendarNames === 'full' ? c.name : initials(c.name)) : 'Danışan';
    const start = parseLocal(s.start);
    const end = new Date(start.getTime() + s.duration * 60000);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${s.id}@danisman-asistan`,
      `DTSTAMP:${now}`,
      `DTSTART:${utc(start)}`,
      `DTEND:${utc(end)}`,
      `SUMMARY:${esc(`Seans – ${who}${s.mode === 'online' ? ' (online)' : ''}`)}`,
      `STATUS:${s.status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED'}`,
    );
    if (db.settings.reminderMinutes > 0) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Seans hatırlatması', `TRIGGER:-PT${db.settings.reminderMinutes}M`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
/** Yerel (saat dilimsiz) zaman: tekrarlayan etkinlikler telefonun saatine göre çalışsın */
const floating = (dateKey: string, hm: string) => `${dateKey.replace(/-/g, '')}T${hm.replace(':', '')}00`;

function wrap(events: string[][]): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Asistan//TR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...events.flat(), 'END:VCALENDAR'];
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** Her hafta tekrarlayan "Haftalık seans planlaması" hatırlatıcısı */
export function buildWeeklyPlanICS(day: number, hm: string, firstDate: string, appUrl: string): string {
  return wrap([
    [
      'BEGIN:VEVENT',
      'UID:haftalik-planlama@asistan',
      `DTSTAMP:${utc(new Date())}`,
      `DTSTART:${floating(firstDate, hm)}`,
      'DURATION:PT30M',
      `RRULE:FREQ=WEEKLY;BYDAY=${BYDAY[day]}`,
      `SUMMARY:${esc('📞 Haftalık seans planlaması')}`,
      `DESCRIPTION:${esc(`Asistan'ı açın: Özet → "Planlanacak danışanlar". Sıradaki seansı belli olmayan danışanları arayıp seanslarını planlayın.\n${appUrl}`)}`,
      `URL:${appUrl}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc('Haftalık seans planlaması')}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    ],
  ]);
}

/** Tekrarlayan seriyi tek bir tekrarlayan takvim etkinliği olarak verir */
export function buildSeriesICS(db: DB, series: Series): string {
  const c = db.clients[series.clientId];
  const who = c ? (db.settings.calendarNames === 'full' ? c.name : initials(c.name)) : 'Danışan';
  const until = series.endDate ? `;UNTIL=${series.endDate.replace(/-/g, '')}T235959` : '';
  let freq = `FREQ=WEEKLY;INTERVAL=${series.intervalWeeks}`;
  if (series.freq === 'monthly') {
    const dom = parseLocal(series.startDate).getDate();
    // 29–31: o ay yoksa ayın son günü (28..gün arasından mevcut olan en büyüğü)
    freq =
      dom <= 28
        ? `FREQ=MONTHLY;BYMONTHDAY=${dom}`
        : `FREQ=MONTHLY;BYMONTHDAY=${Array.from({ length: dom - 27 }, (_, i) => 28 + i).join(',')};BYSETPOS=-1`;
  }
  const rrule = `RRULE:${freq}${until}`;
  const ev = [
    'BEGIN:VEVENT',
    `UID:seri-${series.id}@danisman-asistan`,
    `DTSTAMP:${utc(new Date())}`,
    `DTSTART:${floating(series.startDate, series.time)}`,
    `DURATION:PT${series.duration}M`,
    rrule,
    `SUMMARY:${esc(`Seans – ${who}${series.mode === 'online' ? ' (online)' : ''}`)}`,
  ];
  if (db.settings.reminderMinutes > 0)
    ev.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Seans hatırlatması', `TRIGGER:-PT${db.settings.reminderMinutes}M`, 'END:VALARM');
  ev.push('END:VEVENT');
  return wrap([ev]);
}
