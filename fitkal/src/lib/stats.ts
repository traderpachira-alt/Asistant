import type { DB, DayLog, Exercise, Habit, ID, Region, Workout, WorkoutType } from '../types';
import { REGIONS } from '../types';
import { addDays, mondayIndex, parseLocal, toDateKey } from './dates';
import { CATALOG } from './catalog';

const DAY = 86400000;
export const daysBetween = (a: string, b: string) => Math.round((parseLocal(b).getTime() - parseLocal(a).getTime()) / DAY);

/** Haftanın pazartesisi (YYYY-MM-DD) */
export const weekStart = (key: string) => toDateKey(addDays(parseLocal(key), -mondayIndex(parseLocal(key))));

export const sortedWorkouts = (db: DB) =>
  Object.values(db.workouts).sort((a, b) => (a.date + (a.time ?? '') < b.date + (b.time ?? '') ? 1 : -1));

export const workoutsOn = (db: DB, day: string) => sortedWorkouts(db).filter((w) => w.date === day).reverse();

export function workoutsBetween(db: DB, from: string, to: string): Workout[] {
  return Object.values(db.workouts).filter((w) => w.date >= from && w.date <= to);
}

/** Bu haftanın 7 günü ve o gün antrenman var mı */
export function weekDots(db: DB, today: string) {
  const mon = weekStart(today);
  const days = Array.from({ length: 7 }, (_, i) => toDateKey(addDays(parseLocal(mon), i)));
  const set = new Map<string, Workout[]>();
  for (const w of workoutsBetween(db, days[0]!, days[6]!)) set.set(w.date, [...(set.get(w.date) ?? []), w]);
  return days.map((d) => ({ date: d, workouts: set.get(d) ?? [], isToday: d === today, future: d > today }));
}

export const weekCount = (db: DB, anyDayOfWeek: string) => {
  const mon = weekStart(anyDayOfWeek);
  return workoutsBetween(db, mon, toDateKey(addDays(parseLocal(mon), 6))).length;
};

/** Haftalık hedefin üst üste tutturulduğu hafta sayısı (bu hafta tutmuşsa dahil, henüz tutmamışsa geçen haftadan sayar) */
export function weekStreak(db: DB, today: string): number {
  const goal = db.settings.weeklyWorkoutGoal;
  if (!goal) return 0;
  let mon = weekStart(today);
  let n = 0;
  if (weekCount(db, mon) >= goal) n++;
  for (let i = 0; i < 520; i++) {
    mon = toDateKey(addDays(parseLocal(mon), -7));
    if (weekCount(db, mon) >= goal) n++;
    else break;
  }
  return n;
}

// ---------- alışkanlıklar ----------
export const checkId = (habitId: ID, day: string) => `${habitId}_${day.replace(/-/g, '')}`;
export const isDone = (db: DB, habitId: ID, day: string) => !!db.checks[checkId(habitId, day)]?.done;

export const activeHabits = (db: DB): Habit[] =>
  Object.values(db.habits)
    .filter((h) => !h.archived)
    .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);

/** Bugün ya da (bugün henüz işaretlenmediyse) dünden geriye üst üste yapılan gün sayısı */
export function habitStreak(db: DB, habitId: ID, today: string): number {
  let d = parseLocal(today);
  if (!isDone(db, habitId, today)) d = addDays(d, -1);
  let n = 0;
  for (let i = 0; i < 3650 && isDone(db, habitId, toDateKey(d)); i++) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Son n günde kaç gün yapıldı */
export function habitRate(db: DB, habitId: ID, today: string, n = 7): number {
  let c = 0;
  for (let i = 0; i < n; i++) if (isDone(db, habitId, toDateKey(addDays(parseLocal(today), -i)))) c++;
  return c;
}

// ---------- öneriler ----------
export function lastWorkoutOfType(db: DB, type: WorkoutType, exceptId?: ID): Workout | undefined {
  return sortedWorkouts(db).find((w) => w.type === type && w.id !== exceptId);
}

/** Hareketin en son yapıldığı hali (set/tekrar/kg önerisi için) */
export function lastExercise(db: DB, name: string, exceptId?: ID): (Exercise & { date: string }) | undefined {
  const key = name.trim().toLocaleLowerCase('tr');
  for (const w of sortedWorkouts(db)) {
    if (w.id === exceptId) continue;
    const x = w.exercises?.find((e) => e.name.trim().toLocaleLowerCase('tr') === key);
    if (x) return { ...x, date: w.date };
  }
  return undefined;
}

/** Hareket önerileri: önce kullanıcının yaptıkları (en sık), sonra hazır liste; seçili bölgelere göre */
export function exerciseSuggestions(db: DB, regions: Region[], exclude: string[]): (Exercise & { region?: Region; used?: number })[] {
  const ex = new Set(exclude.map((n) => n.trim().toLocaleLowerCase('tr')));
  const used = new Map<string, Exercise & { used: number }>();
  for (const w of sortedWorkouts(db))
    for (const x of w.exercises ?? []) {
      const k = x.name.trim().toLocaleLowerCase('tr');
      const cur = used.get(k);
      if (cur) cur.used++;
      else used.set(k, { ...x, used: 1 });
    }
  const inRegion = (r?: Region) => !regions.length || (r && regions.includes(r));
  const mine = [...used.entries()].filter(([k, x]) => !ex.has(k) && inRegion(x.region)).sort((a, b) => b[1].used - a[1].used).map(([, x]) => x);
  const mineKeys = new Set(mine.map((x) => x.name.trim().toLocaleLowerCase('tr')));
  const cat = CATALOG.filter((x) => {
    const k = x.name.toLocaleLowerCase('tr');
    return inRegion(x.region) && !ex.has(k) && !mineKeys.has(k);
  });
  return [...mine, ...cat];
}

/** Her bölgenin en son ne zaman çalışıldığı (gün). Hiç çalışılmadıysa null. */
export function regionRest(db: DB, today: string): { region: Region; days: number | null; last?: string }[] {
  const last: Partial<Record<Region, string>> = {};
  for (const w of Object.values(db.workouts)) {
    if (w.date > today) continue;
    const rs = new Set<Region>(w.regions ?? []);
    for (const x of w.exercises ?? []) if (x.region) rs.add(x.region);
    if (w.type !== 'fitness' && w.type !== 'diger') rs.add('kardiyo');
    for (const r of rs) if (!last[r] || last[r]! < w.date) last[r] = w.date;
  }
  return REGIONS.filter((r) => r !== 'tumvucut').map((r) => ({ region: r, last: last[r], days: last[r] ? daysBetween(last[r]!, today) : null }));
}

// ---------- günlük kayıtlar ----------
export const dayLog = (db: DB, day: string): DayLog | undefined => db.days[day];

/** Son kilo kaydı (verilen günden önce) */
export function previousWeight(db: DB, before: string): { date: string; weight: number } | undefined {
  let best: { date: string; weight: number } | undefined;
  for (const d of Object.values(db.days)) if (d.weight && d.id < before && (!best || d.id > best.date)) best = { date: d.id, weight: d.weight };
  return best;
}

export function weightSeries(db: DB, from: string, to: string) {
  return Object.values(db.days)
    .filter((d) => d.weight && d.id >= from && d.id <= to)
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((d) => ({ date: d.id, value: d.weight! }));
}

/** Son n günün değerleri (eski → yeni) */
export function daySeries(db: DB, field: 'water' | 'sleep' | 'steps' | 'mood', today: string, n: number) {
  return Array.from({ length: n }, (_, i) => {
    const date = toDateKey(addDays(parseLocal(today), i - n + 1));
    return { date, value: db.days[date]?.[field] };
  });
}

/** Son n haftanın antrenman sayısı ve yüzme mesafesi (eski → yeni) */
export function weeklySeries(db: DB, today: string, n: number) {
  const mon = weekStart(today);
  return Array.from({ length: n }, (_, i) => {
    const start = toDateKey(addDays(parseLocal(mon), (i - n + 1) * 7));
    const end = toDateKey(addDays(parseLocal(start), 6));
    const ws = workoutsBetween(db, start, end);
    return {
      date: start,
      count: ws.length,
      minutes: ws.reduce((t, w) => t + (w.duration || 0), 0),
      swim: ws.filter((w) => w.type === 'yuzme').reduce((t, w) => t + (w.distance ?? 0), 0),
    };
  });
}

/** Son n günde her bölgenin kaç antrenmanda çalışıldığı */
export function regionCounts(db: DB, today: string, n = 30) {
  const from = toDateKey(addDays(parseLocal(today), -n + 1));
  const counts = new Map<Region, number>();
  for (const w of workoutsBetween(db, from, today)) {
    const rs = new Set<Region>(w.regions ?? []);
    for (const x of w.exercises ?? []) if (x.region) rs.add(x.region);
    for (const r of rs) counts.set(r, (counts.get(r) ?? 0) + 1);
  }
  return REGIONS.map((r) => ({ region: r, count: counts.get(r) ?? 0 }));
}

export function bmi(weight: number, heightCm: number) {
  const h = heightCm / 100;
  return weight / (h * h);
}

/** "1.250 m", "5,2 km" */
export function formatDistance(m: number, type?: WorkoutType): string {
  if (type === 'yuzme' || m < 1000) return `${Math.round(m).toLocaleString('tr-TR')} m`;
  return `${(m / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} km`;
}

export function formatMinutes(min: number): string {
  if (min < 60) return `${min} dk`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} sa ${m} dk` : `${h} sa`;
}
