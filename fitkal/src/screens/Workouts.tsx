import { useState } from 'react';
import { useStore } from '../store';
import { useForms } from '../forms';
import { Empty, Header, Icon } from '../ui';
import { Fab, WorkoutRow } from './common';
import { REGION_LABEL, TYPE_EMOJI, TYPE_LABEL, TYPES, type Workout, type WorkoutType } from '../types';
import { addDays, formatMonth, parseLocal, toDateKey, todayKey } from '../lib/dates';
import { formatDistance, formatMinutes, regionRest, sortedWorkouts, weekStart } from '../lib/stats';

const fmtShort = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });

export function Workouts() {
  const { db } = useStore();
  const { openWorkout } = useForms();
  const [filter, setFilter] = useState<WorkoutType | 'all'>('all');
  const today = todayKey();
  const all = sortedWorkouts(db);
  const list = filter === 'all' ? all : all.filter((w) => w.type === filter);
  const used = TYPES.filter((t) => all.some((w) => w.type === t));

  const month = today.slice(0, 7);
  const monthList = all.filter((w) => w.date.startsWith(month));
  const monthMin = monthList.reduce((t, w) => t + w.duration, 0);
  const monthSwim = monthList.filter((w) => w.type === 'yuzme').reduce((t, w) => t + (w.distance ?? 0), 0);

  // haftalara göre grupla
  const thisWeek = weekStart(today);
  const lastWeek = toDateKey(addDays(parseLocal(thisWeek), -7));
  const groups: { key: string; title: string; items: Workout[] }[] = [];
  for (const w of list) {
    const k = weekStart(w.date);
    let g = groups[groups.length - 1];
    if (!g || g.key !== k) {
      const end = addDays(parseLocal(k), 6);
      const title = k === thisWeek ? 'Bu hafta' : k === lastWeek ? 'Geçen hafta' : `${fmtShort.format(parseLocal(k))} – ${fmtShort.format(end)}`;
      g = { key: k, title, items: [] };
      groups.push(g);
    }
    g.items.push(w);
  }

  return (
    <div className="page">
      <Header
        title="Antrenman"
        action={
          <button className="icon-btn" onClick={() => openWorkout()} aria-label="Antrenman ekle">
            <Icon name="plus" />
          </button>
        }
      />

      <section className="stats">
        <div>
          <span className="muted small">{formatMonth(parseLocal(today))}</span>
          <strong>{monthList.length}</strong>
          <span className="muted small">antrenman</span>
        </div>
        <div>
          <span className="muted small">Toplam süre</span>
          <strong>{formatMinutes(monthMin)}</strong>
        </div>
        <div>
          <span className="muted small">Yüzme</span>
          <strong>{monthSwim ? formatDistance(monthSwim, 'yuzme') : '–'}</strong>
        </div>
      </section>

      <RegionCard />

      {all.length > 0 && (
        <div className="chips filter" role="radiogroup" aria-label="Türe göre süz">
          <button role="radio" aria-checked={filter === 'all'} className={`chipbtn ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>
            Tümü
          </button>
          {used.map((t) => (
            <button key={t} role="radio" aria-checked={filter === t} className={`chipbtn ${filter === t ? 'on' : ''}`} onClick={() => setFilter(t)}>
              {TYPE_EMOJI[t]} {TYPE_LABEL[t]}
            </button>
          ))}
        </div>
      )}

      {!all.length && (
        <Empty>
          <p>Henüz antrenman yok.</p>
          <button className="btn primary" onClick={() => openWorkout()}>
            <Icon name="plus" size={18} /> İlk antrenmanı ekle
          </button>
        </Empty>
      )}

      {groups.map((g) => (
        <section key={g.key}>
          <h2 className="section-title">
            {g.title}
            <span className="pill">{g.items.length}</span>
            <span className="muted small push-right">{formatMinutes(g.items.reduce((t, w) => t + w.duration, 0))}</span>
          </h2>
          <div className="list">
            {g.items.map((w) => (
              <WorkoutRow key={w.id} w={w} showDate />
            ))}
          </div>
        </section>
      ))}

      <Fab onClick={() => openWorkout()} label="Antrenman ekle" />
    </div>
  );
}

/** Hangi bölge ne zamandır çalışılmadı: dengeli program için */
function RegionCard() {
  const { db } = useStore();
  const { openWorkout } = useForms();
  const today = todayKey();
  const rest = regionRest(db, today);
  if (!rest.some((r) => r.days !== null && r.region !== 'kardiyo')) return null;
  const strength = rest.filter((r) => r.region !== 'kardiyo');
  // en uzun süredir çalışılmayanlar (hiç çalışılmamışlar en başta)
  const due = [...strength].sort((a, b) => (b.days ?? 999) - (a.days ?? 999)).slice(0, 2);
  return (
    <section className="card">
      <div className="card-head">
        <h3>Bölgeler</h3>
        <span className="muted small">son çalışma</span>
      </div>
      <div className="region-grid">
        {rest.map((r) => (
          <div key={r.region} className={`region ${r.days === null ? 'never' : r.days <= 2 ? 'fresh' : r.days >= 7 ? 'due' : ''}`}>
            <strong>{REGION_LABEL[r.region]}</strong>
            <span>{r.days === null ? 'hiç' : r.days === 0 ? 'bugün' : r.days === 1 ? 'dün' : `${r.days} gün`}</span>
          </div>
        ))}
      </div>
      <button className="link small" onClick={() => openWorkout({ type: 'fitness', regions: due.map((d) => d.region) })}>
        Sıradaki öneri: {due.map((d) => REGION_LABEL[d.region]).join(' + ')} →
      </button>
    </section>
  );
}
