import type { DB, Session } from '../types';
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
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Danisman Asistani//TR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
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
