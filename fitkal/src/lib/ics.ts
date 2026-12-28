import { addDays, parseLocal, toDateKey, todayKey, toTime } from './dates';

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

const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
/** Yerel (saat dilimsiz) zaman: tekrarlayan etkinlikler telefonun saatine göre çalışsın */
const floating = (dateKey: string, hm: string) => `${dateKey.replace(/-/g, '')}T${hm.replace(':', '')}00`;

function wrap(events: string[][]): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fitkal//TR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...events.flat(), 'END:VCALENDAR'];
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** Seçilen günlerden, saati henüz geçmemiş ilk tarih */
export function firstOccurrence(days: number[], hm: string, now = new Date()): string {
  let d = parseLocal(todayKey());
  if (toTime(now) >= hm) d = addDays(d, 1);
  for (let i = 0; i < 7 && !days.includes(d.getDay()); i++) d = addDays(d, 1);
  return toDateKey(d);
}

function event(uid: string, first: string, hm: string, rrule: string, title: string, desc: string, appUrl: string) {
  return [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${utc(new Date())}`,
    `DTSTART:${floating(first, hm)}`,
    'DURATION:PT15M',
    `RRULE:${rrule}`,
    `SUMMARY:${esc(title)}`,
    `DESCRIPTION:${esc(`${desc}\n${appUrl}`)}`,
    `URL:${appUrl}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(title)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
  ];
}

/** Seçilen günlerde tekrarlayan antrenman hatırlatıcısı */
export function buildWorkoutReminderICS(days: number[], hm: string, appUrl: string, now = new Date()): string {
  const sorted = [...days].sort();
  return wrap([
    event(
      'antrenman-hatirlatma@fitkal',
      firstOccurrence(sorted, hm, now),
      hm,
      `FREQ=WEEKLY;BYDAY=${sorted.map((d) => BYDAY[d]).join(',')}`,
      '💪 Fitkal: antrenman zamanı',
      'Antrenmandan sonra Fitkal’da “Antrenman ekle” ile kaydetmeyi unutma.',
      appUrl,
    ),
  ]);
}

/** Her akşam günlük kayıt hatırlatıcısı */
export function buildEveningICS(hm: string, appUrl: string, now = new Date()): string {
  return wrap([
    event(
      'aksam-gunluk@fitkal',
      firstOccurrence([0, 1, 2, 3, 4, 5, 6], hm, now),
      hm,
      'FREQ=DAILY',
      '📝 Fitkal: bugünü kaydet',
      'Su, uyku, adım, ruh hali ve alışkanlıklar: Fitkal → Bugün.',
      appUrl,
    ),
  ]);
}
