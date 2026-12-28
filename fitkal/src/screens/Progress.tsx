import { useState } from 'react';
import { useStore } from '../store';
import { Header, Segmented } from '../ui';
import { ColumnChart, HBars, LineChart, type Point } from '../charts';
import { REGION_LABEL, type DB } from '../types';
import { addDays, parseLocal, toDateKey, todayKey } from '../lib/dates';
import { activeHabits, bmi, daySeries, formatDistance, habitRate, isDone, regionCounts, weeklySeries, weightSeries } from '../lib/stats';
import { num } from '../lib/util';

const dm = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'numeric' });
const dLong = new Intl.DateTimeFormat('tr-TR', { weekday: 'short', day: 'numeric', month: 'short' });
const dDay = new Intl.DateTimeFormat('tr-TR', { day: 'numeric' });

type Range = 'short' | 'long';

export function Progress() {
  const { db } = useStore();
  const [range, setRange] = useState<Range>('short');
  const today = todayKey();
  const s = db.settings;
  const weeks = range === 'short' ? 8 : 26;
  const days = range === 'short' ? 14 : 60;

  const weekly = weeklySeries(db, today, weeks);
  const weekPts: Point[] = weekly.map((w) => ({
    label: dm.format(parseLocal(w.date)),
    title: `${dLong.format(parseLocal(w.date))} haftası`,
    value: w.count,
  }));
  const hasSwim = weekly.some((w) => w.swim > 0);
  const swimPts: Point[] = weekly.map((w) => ({ label: dm.format(parseLocal(w.date)), title: `${dLong.format(parseLocal(w.date))} haftası`, value: w.swim || undefined }));

  const dayPts = (field: 'water' | 'sleep' | 'steps') =>
    daySeries(db, field, today, days).map((d) => ({ label: dDay.format(parseLocal(d.date)), title: dLong.format(parseLocal(d.date)), value: d.value }));
  const water = dayPts('water');
  const sleep = dayPts('sleep');
  const steps = dayPts('steps');
  const avg = (pts: Point[]) => {
    const v = pts.map((p) => p.value).filter((x): x is number => x !== undefined);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined;
  };

  const wFrom = toDateKey(addDays(parseLocal(today), range === 'short' ? -89 : -364));
  const ws = weightSeries(db, wFrom, today);
  const weightPts: Point[] = ws.map((w) => ({ label: dm.format(parseLocal(w.date)), title: dLong.format(parseLocal(w.date)), value: w.value }));
  const lastW = ws[ws.length - 1];
  const firstW = ws[0];

  const regions = regionCounts(db, today, range === 'short' ? 30 : 90).filter((r) => r.region !== 'tumvucut' || r.count > 0);
  const anyRegion = regions.some((r) => r.count > 0);
  const nothing = !Object.keys(db.workouts).length && !Object.keys(db.days).length;

  return (
    <div className="page">
      <Header title="Gelişim" />
      <Segmented value={range} onChange={setRange} options={[['short', 'Son 2 ay'], ['long', 'Son 6 ay+']]} />

      {nothing && <p className="empty">Antrenman ve günlük kayıt girdikçe grafikler burada oluşur.</p>}

      <section className="card">
        <div className="card-head">
          <h3>Haftalık antrenman</h3>
          <span className="muted small">hedef {s.weeklyWorkoutGoal}/hafta</span>
        </div>
        <ColumnChart data={weekPts} color="var(--c-workout)" format={(v) => `${v} antrenman`} goal={s.weeklyWorkoutGoal} valueName="Antrenman" />
      </section>

      {hasSwim && (
        <section className="card">
          <div className="card-head">
            <h3>Yüzme mesafesi</h3>
            <span className="muted small">
              toplam {formatDistance(weekly.reduce((t, w) => t + w.swim, 0), 'yuzme')}
            </span>
          </div>
          <ColumnChart data={swimPts} color="var(--c-water)" format={(v) => formatDistance(v, 'yuzme')} valueName="Mesafe" />
        </section>
      )}

      {anyRegion && (
        <section className="card">
          <div className="card-head">
            <h3>Çalışılan bölgeler</h3>
            <span className="muted small">son {range === 'short' ? 30 : 90} gün</span>
          </div>
          <HBars rows={regions.map((r) => ({ key: r.region, label: REGION_LABEL[r.region], value: r.count }))} color="var(--c-workout)" format={(v) => String(v)} />
          <p className="muted small">Antrenman sayısı. Az çalışılan bölgeler kısa çubukla görünür.</p>
        </section>
      )}

      {weightPts.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h3>Kilo</h3>
            <span className="muted small">
              {lastW && firstW && lastW !== firstW
                ? `${lastW.value - firstW.value > 0 ? '+' : '−'}${num(Math.abs(Math.round((lastW.value - firstW.value) * 10) / 10))} kg`
                : ''}
              {s.height && lastW ? ` • VKİ ${num(Math.round(bmi(lastW.value, s.height) * 10) / 10)}` : ''}
            </span>
          </div>
          <LineChart data={weightPts} color="var(--c-weight)" format={(v) => `${num(v)} kg`} goal={s.weightGoal} valueName="Kilo" />
          {s.weightGoal && lastW && (
            <p className="muted small">
              Hedef {num(s.weightGoal)} kg • {Math.abs(lastW.value - s.weightGoal) < 0.05 ? 'hedefte 🎉' : `${num(Math.abs(Math.round((lastW.value - s.weightGoal) * 10) / 10))} kg kaldı`}
            </p>
          )}
        </section>
      )}

      <DayChart title="Uyku" pts={sleep} avg={avg(sleep)} color="var(--c-sleep)" goal={s.sleepGoal} unit="saat" />
      <DayChart title="Su" pts={water} avg={avg(water)} color="var(--c-water)" goal={s.waterGoal} unit="bardak" />
      <DayChart title="Adım" pts={steps} avg={avg(steps)} color="var(--c-steps)" goal={s.stepGoal} unit="adım" round />

      <HabitsCard db={db} today={today} days={range === 'short' ? 14 : 28} />
    </div>
  );
}

function DayChart({ title, pts, avg, color, goal, unit, round }: { title: string; pts: Point[]; avg?: number; color: string; goal: number; unit: string; round?: boolean }) {
  if (avg === undefined) return null;
  const f = (v: number) => `${round ? Math.round(v).toLocaleString('tr-TR') : num(v)} ${unit}`;
  return (
    <section className="card">
      <div className="card-head">
        <h3>{title}</h3>
        <span className="muted small">ort. {f(avg)}</span>
      </div>
      <ColumnChart data={pts} color={color} format={f} goal={goal} valueName={title} height={130} />
    </section>
  );
}

function HabitsCard({ db, today, days }: { db: DB; today: string; days: number }) {
  const habits = activeHabits(db);
  if (!habits.length || !Object.keys(db.checks).length) return null;
  const keys = Array.from({ length: days }, (_, i) => toDateKey(addDays(parseLocal(today), i - days + 1)));
  return (
    <section className="card">
      <div className="card-head">
        <h3>Alışkanlıklar</h3>
        <span className="muted small">son {days} gün</span>
      </div>
      <div className="habit-grid">
        {habits.map((h) => (
          <div key={h.id} className="habit-line">
            <div className="habit-line-head">
              <span>
                {h.emoji} {h.name}
              </span>
              <strong>
                {habitRate(db, h.id, today, days)}/{days}
              </strong>
            </div>
            <div className="strip" aria-label={`${h.name}: ${habitRate(db, h.id, today, days)} gün yapıldı`}>
              {keys.map((k) => (
                <i key={k} className={isDone(db, h.id, k) ? 'on' : ''} title={dLong.format(parseLocal(k))} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
