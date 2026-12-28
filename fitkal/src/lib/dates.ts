const pad = (n: number) => String(n).padStart(2, '0');

/** Date -> YYYY-MM-DD (yerel) */
export const toDateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Date -> HH:mm (yerel) */
export const toTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Date -> YYYY-MM-DDTHH:mm (yerel) */
export const toLocalISO = (d: Date) => `${toDateKey(d)}T${toTime(d)}`;

/** YYYY-MM-DD veya YYYY-MM-DDTHH:mm -> Date (yerel) */
export function parseLocal(s: string): Date {
  const [datePart, timePart = '00:00'] = s.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm] = timePart.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}

export const addDays = (d: Date, n: number) => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};

/**
 * n ay sonrasının aynı günü. Ayın o günü yoksa (ör. 31 Şubat) ayın son günü.
 * dayOfMonth verilirse başlangıcın günü yerine o gün hedeflenir.
 */
export function addMonthsClamped(d: Date, n: number, dayOfMonth = d.getDate()): Date {
  const y = d.getFullYear();
  const m = d.getMonth() + n;
  const last = new Date(y, m + 1, 0).getDate();
  return new Date(y, m, Math.min(dayOfMonth, last), d.getHours(), d.getMinutes());
}

/** "15'inde", "6'sında" gibi: ayın günü + Türkçe ek */
export function dayOfMonthLoc(n: number): string {
  const tens: Record<number, string> = { 10: 'unda', 20: 'sinde', 30: 'unda' };
  const ones = ['', 'inde', 'sinde', 'ünde', 'ünde', 'inde', 'sında', 'sinde', 'inde', 'unda'];
  return `${n}'${n % 10 === 0 ? tens[n] : ones[n % 10]}`;
}

export const addMinutes = (d: Date, n: number) => new Date(d.getTime() + n * 60000);

export const todayKey = () => toDateKey(new Date());

export const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('tr-TR', opts);
const fDayLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const fDayShort = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
const fDate = fmt({ day: 'numeric', month: 'long', year: 'numeric' });
const fMonth = fmt({ month: 'long', year: 'numeric' });

export const formatDayLong = (d: Date) => fDayLong.format(d);
export const formatDayShort = (d: Date) => fDayShort.format(d);
export const formatDate = (d: Date) => fDate.format(d);
export const formatMonth = (d: Date) => fMonth.format(d);

/** "Bugün", "Yarın", "Dün" ya da tarih */
export function relativeDay(d: Date): string {
  const diff = Math.round((parseLocal(toDateKey(d)).getTime() - parseLocal(todayKey()).getTime()) / 86400000);
  if (diff === 0) return 'Bugün';
  if (diff === 1) return 'Yarın';
  if (diff === -1) return 'Dün';
  return formatDayShort(d);
}

export const WEEKDAYS_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

/** Pazartesi=0 ... Pazar=6 */
export const mondayIndex = (d: Date) => (d.getDay() + 6) % 7;
