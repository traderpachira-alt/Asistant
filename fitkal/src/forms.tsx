import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useStore } from './store';
import {
  INTENSITY_LABEL,
  REGION_LABEL,
  REGIONS,
  STYLE_LABEL,
  TYPE_EMOJI,
  TYPE_LABEL,
  TYPES,
  hasDistance,
  type Exercise,
  type ID,
  type Intensity,
  type Region,
  type SwimStyle,
  type Workout,
  type WorkoutType,
} from './types';
import { Chips, Field, Icon, Segmented, Sheet } from './ui';
import { formatDate, parseLocal, todayKey, toTime } from './lib/dates';
import { parseNum } from './lib/util';
import { exerciseSuggestions, formatDistance, lastExercise, lastWorkoutOfType } from './lib/stats';
import { exerciseSummary, UNIT_LABEL } from './lib/catalog';

interface Forms {
  openWorkout(opts?: { id?: ID; date?: string; type?: WorkoutType; regions?: Region[] }): void;
}

const Ctx = createContext<Forms>({ openWorkout: () => {} });
export const useForms = () => useContext(Ctx);

export function FormsProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<{ id?: ID; date?: string; type?: WorkoutType; regions?: Region[]; key: number } | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const api = useMemo<Forms>(() => ({ openWorkout: (o) => setOpen({ ...o, key: Date.now() }) }), []);
  return (
    <Ctx.Provider value={api}>
      {children}
      {open && <WorkoutForm key={open.key} id={open.id} date={open.date} initialType={open.type} initialRegions={open.regions} onClose={close} />}
    </Ctx.Provider>
  );
}

const str = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','));
const regionOptions = REGIONS.map((r) => [r, REGION_LABEL[r]] as [Region, string]);

function WorkoutForm({
  id,
  date,
  initialType,
  initialRegions,
  onClose,
}: {
  id?: ID;
  date?: string;
  initialType?: WorkoutType;
  initialRegions?: Region[];
  onClose: () => void;
}) {
  const st = useStore();
  const { db } = st;
  const existing = id ? db.workouts[id] : undefined;

  const [type, setType] = useState<WorkoutType | undefined>(existing?.type ?? initialType);
  const [day, setDay] = useState(existing?.date ?? date ?? todayKey());
  const [time, setTime] = useState(existing?.time ?? (!date || date === todayKey() ? toTime(new Date()) : ''));
  const [duration, setDuration] = useState(str(existing?.duration ?? 45));
  const [regions, setRegions] = useState<Region[]>(existing?.regions ?? initialRegions ?? []);
  const [exercises, setExercises] = useState<Exercise[]>(existing?.exercises ?? []);
  const [pool, setPool] = useState<25 | 50>(existing?.pool ?? 25);
  const [laps, setLaps] = useState(str(existing?.laps));
  const [distance, setDistance] = useState(
    existing?.distance === undefined ? '' : existing.type === 'yuzme' ? String(existing.distance) : str(existing.distance / 1000),
  );
  const [distTouched, setDistTouched] = useState(!!existing?.distance && !existing.laps);
  const [styles, setStyles] = useState<SwimStyle[]>(existing?.styles ?? []);
  const [intensity, setIntensity] = useState<Intensity | undefined>(existing?.intensity);
  const [note, setNote] = useState(existing?.note ?? '');
  const [hint, setHint] = useState<string>();

  const last = type && !existing ? lastWorkoutOfType(db, type) : undefined;

  /** Tür seçilince son aynı tür antrenmandan süre, bölge, havuz vb. önerilir */
  const pickType = (t: WorkoutType) => {
    setType(t);
    if (existing) return;
    const l = lastWorkoutOfType(db, t);
    if (!l) return setHint(undefined);
    setDuration(str(l.duration));
    if (l.intensity) setIntensity(l.intensity);
    if (t === 'yuzme') {
      if (l.pool) setPool(l.pool);
      if (l.styles) setStyles(l.styles);
    }
    if (l.regions?.length && !initialRegions?.length) setRegions(l.regions);
    setHint(`Süre${t === 'yuzme' ? ', havuz' : ''}${l.regions?.length ? ', bölgeler' : ''} son ${TYPE_LABEL[t].toLocaleLowerCase('tr')} antrenmanından önerildi.`);
  };

  const copyLast = () => {
    if (!last) return;
    setDuration(str(last.duration));
    setRegions(last.regions ?? []);
    setExercises((last.exercises ?? []).map((x) => ({ ...x })));
    if (last.pool) setPool(last.pool);
    setLaps(str(last.laps));
    setDistance(last.distance === undefined ? '' : last.type === 'yuzme' ? String(last.distance) : str(last.distance / 1000));
    setDistTouched(!!last.distance && !last.laps);
    setStyles(last.styles ?? []);
    setIntensity(last.intensity);
    setHint(`${formatDate(parseLocal(last.date))} tarihli antrenman kopyalandı. Değerleri bugüne göre düzenleyin.`);
  };

  const lapsN = parseNum(laps);
  const swimAuto = type === 'yuzme' && !distTouched && lapsN ? lapsN * pool : undefined;

  const save = () => {
    if (!type) return alert('Antrenman türünü seçin.');
    const dur = Math.round(parseNum(duration) ?? 0);
    if (!dur) return alert('Süreyi girin.');
    let dist: number | undefined;
    if (type === 'yuzme') dist = swimAuto ?? parseNum(distance);
    else if (hasDistance(type)) {
      const km = parseNum(distance);
      dist = km === undefined ? undefined : Math.round(km * 1000);
    }
    const w: Partial<Workout> & Pick<Workout, 'type' | 'date'> = {
      id,
      type,
      date: day,
      time: time || undefined,
      duration: dur,
      distance: dist,
      intensity,
      note: note.trim() || undefined,
      regions: type === 'fitness' || type === 'diger' ? (regions.length ? regions : undefined) : undefined,
      exercises: type === 'fitness' || type === 'diger' ? (exercises.length ? exercises.filter((x) => x.name.trim()) : undefined) : undefined,
      pool: type === 'yuzme' ? pool : undefined,
      laps: type === 'yuzme' ? lapsN : undefined,
      styles: type === 'yuzme' && styles.length ? styles : undefined,
    };
    st.saveWorkout(w);
    onClose();
  };

  const remove = () => {
    if (id && confirm('Bu antrenman silinsin mi?')) {
      st.deleteWorkout(id);
      onClose();
    }
  };

  return (
    <Sheet
      title={existing ? 'Antrenmanı düzenle' : 'Antrenman ekle'}
      onClose={onClose}
      footer={
        <>
          {existing && (
            <button className="btn danger-ghost" onClick={remove} aria-label="Sil">
              <Icon name="trash" size={18} />
            </button>
          )}
          <button className="btn primary grow" onClick={save} disabled={!type}>
            Kaydet
          </button>
        </>
      }
    >
      <div className="type-grid" role="radiogroup" aria-label="Antrenman türü">
        {TYPES.map((t) => (
          <button key={t} type="button" role="radio" aria-checked={type === t} className={`type-tile ${type === t ? 'on' : ''}`} onClick={() => pickType(t)}>
            <span className="type-emoji">{TYPE_EMOJI[t]}</span>
            <span>{TYPE_LABEL[t]}</span>
          </button>
        ))}
      </div>

      {!type && <p className="muted small center">Ne yaptınız? Türü seçin, gerisi açılsın.</p>}

      {type && (
        <>
          {last && (
            <button type="button" className="copy-last" onClick={copyLast}>
              <Icon name="repeat" size={18} />
              <span>
                <strong>Son {TYPE_LABEL[type].toLocaleLowerCase('tr')} antrenmanını tekrarla</strong>
                <span className="muted small">
                  {formatDate(parseLocal(last.date))} • {last.duration} dk
                  {last.regions?.length ? ` • ${last.regions.map((r) => REGION_LABEL[r]).join(', ')}` : ''}
                  {last.exercises?.length ? ` • ${last.exercises.length} hareket` : ''}
                  {last.distance ? ` • ${formatDistance(last.distance, last.type)}` : ''}
                </span>
              </span>
            </button>
          )}
          {hint && <p className="muted small suggest-hint">✨ {hint}</p>}

          <div className="row2">
            <Field label="Tarih">
              <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
            </Field>
            <Field label="Saat">
              <input type="time" value={time} step={300} onChange={(e) => setTime(e.target.value)} />
            </Field>
          </div>

          <Field label="Süre (dk)" group>
            <div className="quick-row">
              {[30, 45, 60, 90].map((m) => (
                <button key={m} type="button" className={`chipbtn ${parseNum(duration) === m ? 'on' : ''}`} onClick={() => setDuration(String(m))}>
                  {m}
                </button>
              ))}
              <input className="grow" inputMode="numeric" aria-label="Süre (dk)" value={duration} onChange={(e) => setDuration(e.target.value)} />
            </div>
          </Field>

          {type === 'yuzme' && (
            <div className="box">
              <Field label="Havuz" group>
                <Segmented value={pool} onChange={setPool} options={[[25, '25 m'], [50, '50 m (olimpik)']]} />
              </Field>
              <div className="row2">
                <Field label="Tur (havuz boyu)">
                  <input inputMode="numeric" value={laps} onChange={(e) => setLaps(e.target.value)} placeholder="ör. 40" />
                </Field>
                <Field label="Mesafe (m)" hint={swimAuto ? `${lapsN} × ${pool} m` : undefined}>
                  <input
                    inputMode="numeric"
                    value={swimAuto !== undefined ? String(swimAuto) : distance}
                    onChange={(e) => {
                      setDistTouched(true);
                      setDistance(e.target.value);
                    }}
                    placeholder="ör. 1000"
                  />
                </Field>
              </div>
              <Field label="Stil" group>
                <Chips value={styles} onChange={setStyles} options={(Object.keys(STYLE_LABEL) as SwimStyle[]).map((s) => [s, STYLE_LABEL[s]])} />
              </Field>
            </div>
          )}

          {hasDistance(type) && type !== 'yuzme' && (
            <Field label="Mesafe (km)">
              <input inputMode="decimal" value={distance} onChange={(e) => setDistance(e.target.value)} placeholder="ör. 5,2" />
            </Field>
          )}

          {(type === 'fitness' || type === 'diger') && (
            <>
              <Field label="Çalışılan bölgeler" group>
                <Chips value={regions} onChange={setRegions} options={regionOptions} />
              </Field>
              <ExerciseList workoutId={id} regions={regions} exercises={exercises} onChange={setExercises} />
            </>
          )}

          <Field label="Zorluk" group>
            <Segmented value={intensity} onChange={(v) => setIntensity(v === intensity ? undefined : v)} options={([1, 2, 3] as Intensity[]).map((i) => [i, INTENSITY_LABEL[i]])} />
          </Field>

          <Field label="Not">
            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nasıl geçti? Ağrı, hedef, hoca notu…" />
          </Field>
        </>
      )}
    </Sheet>
  );
}

function ExerciseList({
  workoutId,
  regions,
  exercises,
  onChange,
}: {
  workoutId?: ID;
  regions: Region[];
  exercises: Exercise[];
  onChange: (x: Exercise[]) => void;
}) {
  const { db } = useStore();
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');

  const sugg = exerciseSuggestions(
    db,
    regions,
    exercises.map((x) => x.name),
  ).filter((x) => !q.trim() || x.name.toLocaleLowerCase('tr').includes(q.trim().toLocaleLowerCase('tr')));

  const add = (x: Exercise) => {
    // Bu hareket daha önce yapıldıysa son değerleri getir
    const prev = lastExercise(db, x.name, workoutId);
    const region = x.region ?? (regions.length === 1 ? regions[0] : undefined);
    onChange([...exercises, { name: x.name.trim(), region, sets: prev?.sets ?? x.sets ?? 3, reps: prev?.reps ?? x.reps ?? 12, kg: prev?.kg ?? x.kg, unit: prev?.unit ?? x.unit }]);
    setQ('');
    setAdding(false);
  };

  const patch = (i: number, p: Partial<Exercise>) => onChange(exercises.map((x, k) => (k === i ? { ...x, ...p } : x)));

  return (
    <div className="field" role="group" aria-label="Hareketler">
      <span className="field-label">Hareketler</span>
      {exercises.length > 0 && (
        <div className="ex-list">
          {exercises.map((x, i) => {
            const prev = lastExercise(db, x.name, workoutId);
            const unit = x.unit ? UNIT_LABEL[x.unit] : 'tekrar';
            return (
              <div key={i} className="ex-row">
                <div className="ex-head">
                  <strong>{x.name}</strong>
                  {x.region && <span className="tag">{REGION_LABEL[x.region]}</span>}
                  <button type="button" className="icon-btn small" aria-label={`${x.name} kaldır`} onClick={() => onChange(exercises.filter((_, k) => k !== i))}>
                    <Icon name="x" size={16} />
                  </button>
                </div>
                <div className="ex-inputs">
                  <label>
                    <input inputMode="numeric" value={str(x.sets)} onChange={(e) => patch(i, { sets: parseNum(e.target.value) })} aria-label="Set" />
                    <span>set</span>
                  </label>
                  <span className="muted">×</span>
                  <label>
                    <input inputMode="numeric" value={str(x.reps)} onChange={(e) => patch(i, { reps: parseNum(e.target.value) })} aria-label={unit} />
                    <span>{unit}</span>
                  </label>
                  <label>
                    <input inputMode="decimal" value={str(x.kg)} onChange={(e) => patch(i, { kg: parseNum(e.target.value) })} aria-label="Ağırlık (kg)" placeholder="–" />
                    <span>kg</span>
                  </label>
                </div>
                {prev && (
                  <p className="muted small">
                    Geçen sefer ({formatDate(parseLocal(prev.date))}): {exerciseSummary(prev) || '—'}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
      {adding ? (
        <div className="box ex-picker">
          <div className="quick-row">
            <input className="grow" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ara ya da yeni hareket yaz" />
            {q.trim() && (
              <button type="button" className="btn small primary" onClick={() => add({ name: q })}>
                Ekle
              </button>
            )}
          </div>
          <div className="chips">
            {sugg.slice(0, 18).map((x) => (
              <button key={x.name} type="button" className="chipbtn" onClick={() => add(x)}>
                {x.name}
              </button>
            ))}
          </div>
          {!regions.length && <p className="muted small">İpucu: Önce bölge seçerseniz öneriler o bölgeye göre gelir.</p>}
          <button type="button" className="link small" onClick={() => setAdding(false)}>
            Kapat
          </button>
        </div>
      ) : (
        <button type="button" className="btn ghost full" onClick={() => setAdding(true)}>
          <Icon name="plus" size={18} /> Hareket ekle
        </button>
      )}
    </div>
  );
}
