import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { useForms } from '../forms';
import { Icon, Meter, go } from '../ui';
import { Fab, SyncBadge, WorkoutRow } from './common';
import { InstallGuide } from './Install';
import { MOOD_LABEL, MOODS } from '../types';
import { addDays, formatDate, formatDayLong, parseLocal, toDateKey, todayKey, WEEKDAYS_SHORT } from '../lib/dates';
import { activeHabits, habitStreak, isDone, previousWeight, weekDots, weekStreak, workoutsOn } from '../lib/stats';
import { isIOS, isStandalone, num, parseNum } from '../lib/util';

const greeting = () => {
  const h = new Date().getHours();
  return h < 6 ? 'İyi geceler' : h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : 'İyi akşamlar';
};

export function Today({ day: dayParam }: { day?: string }) {
  const st = useStore();
  const { db, local, syncState, updateLocal } = st;
  const { openWorkout } = useForms();
  const today = todayKey();
  const day = dayParam && /^\d{4}-\d{2}-\d{2}$/.test(dayParam) && dayParam <= today ? dayParam : today;
  const isToday = day === today;
  const log = db.days[day];
  const s = db.settings;
  const shift = (n: number) => {
    const next = toDateKey(addDays(parseLocal(day), n));
    go(next >= today ? '' : `gun/${next}`);
  };

  const dots = weekDots(db, day);
  const weekDone = dots.reduce((t, d) => t + (d.workouts.length ? 1 : 0), 0);
  const weekTotal = dots.reduce((t, d) => t + d.workouts.length, 0);
  const streak = weekStreak(db, today);
  const workouts = workoutsOn(db, day);
  const habits = activeHabits(db);
  const habitsDone = habits.filter((h) => isDone(db, h.id, day)).length;
  const showInstall = !isStandalone() && !local.installHintDismissed;

  return (
    <div className="page">
      <header className="hero aurora">
        <div>
          <p className="muted">{isToday ? formatDayLong(new Date()) : 'Geçmiş gün'}</p>
          <h1>{isToday ? greeting() : formatDayLong(parseLocal(day))}</h1>
          <p className="hero-sub">
            {workouts.length ? `${workouts.length} antrenman` : 'Antrenman yok'} • {log?.water ?? 0}/{s.waterGoal} bardak su
            {habits.length ? ` • ${habitsDone}/${habits.length} alışkanlık` : ''}
          </p>
        </div>
        <SyncBadge state={syncState} onClick={() => go('ayarlar')} />
      </header>

      <div className="day-nav">
        <button className="icon-btn" onClick={() => shift(-1)} aria-label="Önceki gün">
          <Icon name="left" />
        </button>
        <span>{isToday ? 'Bugün' : formatDate(parseLocal(day))}</span>
        {isToday ? (
          <span className="icon-spacer" />
        ) : (
          <button className="icon-btn" onClick={() => shift(1)} aria-label="Sonraki gün">
            <Icon name="right" />
          </button>
        )}
      </div>
      {!isToday && (
        <button className="link small center-link" onClick={() => go('')}>
          Bugüne dön
        </button>
      )}

      {showInstall && (
        <div className="card info">
          <div className="card-head">
            <strong>Uygulama olarak kurun</strong>
            <button className="link small" onClick={() => updateLocal({ installHintDismissed: true })}>
              Gizle
            </button>
          </div>
          {isIOS() ? <InstallGuide compact /> : <p className="small">Tarayıcı menüsünden “Ana ekrana ekle” ya da “Uygulamayı yükle” seçeneğini kullanın.</p>}
        </div>
      )}

      {/* ---- Haftalık hedef ---- */}
      <section className="card week-card">
        <div className="card-head">
          <div>
            <p className="muted small">{isToday ? 'Bu hafta' : 'O hafta'}</p>
            <p className="week-big">
              <strong>{weekTotal}</strong> / {s.weeklyWorkoutGoal} antrenman
            </p>
          </div>
          {streak > 1 && (
            <span className="streak" title="Haftalık hedef üst üste tutturuldu">
              <Icon name="flame" size={18} /> {streak} hafta
            </span>
          )}
        </div>
        <Meter value={s.weeklyWorkoutGoal ? weekTotal / s.weeklyWorkoutGoal : 0} kind="workout" />
        <div className="week-dots">
          {dots.map((d, i) => (
            <button
              key={d.date}
              className={`wdot ${d.workouts.length ? 'on' : ''} ${d.date === day ? 'sel' : ''} ${d.future ? 'future' : ''}`}
              disabled={d.future}
              onClick={() => go(d.date === today ? '' : `gun/${d.date}`)}
              aria-label={`${WEEKDAYS_SHORT[i]}: ${d.workouts.length ? `${d.workouts.length} antrenman` : 'antrenman yok'}`}
            >
              <span>{WEEKDAYS_SHORT[i]}</span>
              <i>{d.workouts.length ? <Icon name="check" size={14} /> : null}</i>
            </button>
          ))}
        </div>
        {weekTotal >= s.weeklyWorkoutGoal && s.weeklyWorkoutGoal > 0 ? (
          <p className="small ok-text">Haftalık hedef tamam 🎉</p>
        ) : (
          <p className="muted small">
            {weekDone ? `${weekDone} gün hareket ettin. ` : ''}Hedefe {Math.max(0, s.weeklyWorkoutGoal - weekTotal)} antrenman kaldı.
          </p>
        )}
      </section>

      {/* ---- Antrenmanlar ---- */}
      <section>
        <h2 className="section-title">
          <Icon name="dumbbell" size={18} /> {isToday ? 'Bugünkü antrenman' : 'Antrenmanlar'}
        </h2>
        {workouts.length > 0 && (
          <div className="list">
            {workouts.map((w) => (
              <WorkoutRow key={w.id} w={w} />
            ))}
          </div>
        )}
        <button className="btn primary full" onClick={() => openWorkout({ date: day })}>
          <Icon name="plus" size={18} /> Antrenman ekle
        </button>
      </section>

      {/* ---- Günlük takip ---- */}
      <section>
        <h2 className="section-title">Günlük takip</h2>
        <div className="trackers">
          <Stepper
            kind="water"
            icon="drop"
            title="Su"
            value={log?.water}
            unit="bardak"
            goal={s.waterGoal}
            step={1}
            start={1}
            sub={log?.water ? `${num((log.water * s.glassMl) / 1000)} L` : `${s.glassMl} ml bardak`}
            onChange={(v) => st.patchDay(day, { water: v })}
          />
          <Stepper
            kind="sleep"
            icon="moon"
            title="Uyku"
            value={log?.sleep}
            unit="saat"
            goal={s.sleepGoal}
            step={0.5}
            start={7}
            onChange={(v) => st.patchDay(day, { sleep: v })}
          />
          <NumberTile
            kind="steps"
            icon="steps"
            title="Adım"
            value={log?.steps}
            goal={s.stepGoal}
            placeholder="ör. 8500"
            onSave={(v) => st.patchDay(day, { steps: v === undefined ? undefined : Math.round(v) })}
          />
          <WeightTile day={day} />
        </div>
      </section>

      <section className="card">
        <h3>Ruh hali</h3>
        <div className="moods" role="radiogroup" aria-label="Ruh hali">
          {MOODS.map((m, i) => (
            <button
              key={i}
              role="radio"
              aria-checked={log?.mood === i + 1}
              className={log?.mood === i + 1 ? 'on' : ''}
              onClick={() => st.patchDay(day, { mood: log?.mood === i + 1 ? undefined : i + 1 })}
              aria-label={MOOD_LABEL[i]}
            >
              <span>{m}</span>
              <small>{MOOD_LABEL[i]}</small>
            </button>
          ))}
        </div>
      </section>

      {/* ---- Alışkanlıklar ---- */}
      <section>
        <h2 className="section-title">
          Alışkanlıklar
          {habits.length > 0 && (
            <span className="pill">
              {habitsDone}/{habits.length}
            </span>
          )}
          <button className="link small push-right" onClick={() => go('ayarlar/aliskanliklar')}>
            Düzenle
          </button>
        </h2>
        {habits.length ? (
          <div className="list">
            {habits.map((h) => {
              const done = isDone(db, h.id, day);
              const streak = habitStreak(db, h.id, day);
              return (
                <button key={h.id} className={`habit ${done ? 'done' : ''}`} onClick={() => st.toggleHabit(h.id, day)} aria-pressed={done}>
                  <span className="habit-check">{done && <Icon name="check" size={16} />}</span>
                  <span className="habit-emoji">{h.emoji}</span>
                  <span className="grow">{h.name}</span>
                  {streak > 1 && (
                    <span className="streak small">
                      <Icon name="flame" size={14} /> {streak}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <button className="btn ghost full" onClick={() => go('ayarlar/aliskanliklar')}>
            <Icon name="plus" size={18} /> Alışkanlık ekle
          </button>
        )}
      </section>

      <DayNote day={day} />

      <Fab onClick={() => openWorkout({ date: day })} label="Antrenman ekle" />
    </div>
  );
}

function Stepper({
  kind,
  icon,
  title,
  value,
  unit,
  goal,
  step,
  start,
  sub,
  onChange,
}: {
  kind: string;
  icon: string;
  title: string;
  value?: number;
  unit: string;
  goal: number;
  step: number;
  start: number;
  sub?: string;
  onChange: (v: number | undefined) => void;
}) {
  const set = (dir: 1 | -1) => {
    if (value === undefined) return onChange(dir === 1 ? start : undefined);
    const next = Math.round((value + dir * step) * 10) / 10;
    onChange(next <= 0 ? undefined : next);
  };
  return (
    <div className={`tracker t-${kind}`}>
      <div className="tracker-head">
        <Icon name={icon} size={18} />
        <span>{title}</span>
      </div>
      <p className="tracker-value">
        <strong>{value === undefined ? '–' : num(value)}</strong> <span className="muted small">/ {num(goal)} {unit}</span>
      </p>
      <Meter value={value ? value / goal : 0} kind={kind} />
      {sub && <p className="muted small">{sub}</p>}
      <div className="tracker-btns">
        <button onClick={() => set(-1)} aria-label={`${title} azalt`} disabled={value === undefined}>
          <Icon name="minus" size={20} />
        </button>
        <button onClick={() => set(1)} aria-label={`${title} artır`}>
          <Icon name="plus" size={20} />
        </button>
      </div>
    </div>
  );
}

/** Sayı girişi: odak dışına çıkınca kaydeder */
function NumberTile({
  kind,
  icon,
  title,
  value,
  goal,
  placeholder,
  decimal,
  unit,
  onSave,
  sub,
}: {
  kind: string;
  icon: string;
  title: string;
  value?: number;
  goal?: number;
  placeholder: string;
  decimal?: boolean;
  unit?: string;
  onSave: (v: number | undefined) => void;
  sub?: React.ReactNode;
}) {
  const shown = value === undefined ? '' : decimal ? String(value).replace('.', ',') : String(value);
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    const v = parseNum(text);
    if (v !== value) onSave(v && v > 0 ? v : undefined);
  };
  return (
    <div className={`tracker t-${kind}`}>
      <div className="tracker-head">
        <Icon name={icon} size={18} />
        <span>{title}</span>
      </div>
      <label className="tracker-input">
        <input
          inputMode={decimal ? 'decimal' : 'numeric'}
          value={text}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          aria-label={title}
        />
        {unit && <span className="muted small">{unit}</span>}
      </label>
      {goal !== undefined && (
        <>
          <Meter value={value ? value / goal : 0} kind={kind} />
          <p className="muted small">Hedef {num(goal)}</p>
        </>
      )}
      {sub}
    </div>
  );
}

function WeightTile({ day }: { day: string }) {
  const st = useStore();
  const { db } = st;
  const w = db.days[day]?.weight;
  const prev = previousWeight(db, day);
  const goal = db.settings.weightGoal;
  let sub: React.ReactNode = <p className="muted small">{prev ? `Son: ${num(prev.weight)} kg` : 'Haftada bir tartılmak yeterli'}</p>;
  if (w && prev) {
    const diff = Math.round((w - prev.weight) * 10) / 10;
    sub = (
      <p className="muted small">
        {diff === 0 ? 'Değişmedi' : `${diff > 0 ? '+' : '−'}${num(Math.abs(diff))} kg`} ({formatDate(parseLocal(prev.date)).replace(/ \d{4}$/, '')})
      </p>
    );
  }
  return (
    <NumberTile
      kind="weight"
      icon="scale"
      title="Kilo"
      value={w}
      decimal
      unit="kg"
      placeholder={prev ? num(prev.weight) : 'ör. 68,5'}
      onSave={(v) => st.patchDay(day, { weight: v })}
      sub={
        <>
          {sub}
          {goal && w ? <p className="muted small">Hedefe {num(Math.abs(Math.round((w - goal) * 10) / 10))} kg</p> : null}
        </>
      }
    />
  );
}

function DayNote({ day }: { day: string }) {
  const st = useStore();
  const saved = st.db.days[day]?.note ?? '';
  const [text, setText] = useState(saved);
  useEffect(() => setText(saved), [saved]);
  return (
    <section className="card">
      <h3>Günün notu</h3>
      <textarea
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text.trim() !== saved && st.patchDay(day, { note: text.trim() || undefined })}
        placeholder="Nasıl hissettin, ne yedin, neye dikkat edeceksin…"
      />
    </section>
  );
}
