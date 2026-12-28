import type { SyncState } from '../store';
import { useForms } from '../forms';
import { Icon } from '../ui';
import { INTENSITY_LABEL, REGION_LABEL, STYLE_LABEL, TYPE_EMOJI, TYPE_LABEL, type Workout } from '../types';
import { formatDayShort, parseLocal, relativeDay } from '../lib/dates';
import { formatDistance, formatMinutes } from '../lib/stats';

export function workoutTitle(w: Workout): string {
  if (w.type === 'fitness' && w.regions?.length) return w.regions.map((r) => REGION_LABEL[r]).join(' + ');
  if (w.type === 'yuzme' && w.styles?.length) return `Yüzme • ${w.styles.map((s) => STYLE_LABEL[s]).join(', ')}`;
  return TYPE_LABEL[w.type];
}

export function WorkoutRow({ w, showDate }: { w: Workout; showDate?: boolean }) {
  const { openWorkout } = useForms();
  const meta = [
    showDate ? relativeDay(parseLocal(w.date)) : undefined,
    w.time,
    formatMinutes(w.duration),
    w.distance ? formatDistance(w.distance, w.type) : undefined,
    w.exercises?.length ? `${w.exercises.length} hareket` : undefined,
    w.intensity ? INTENSITY_LABEL[w.intensity] : undefined,
  ].filter(Boolean);
  return (
    <button className="wrow" onClick={() => openWorkout({ id: w.id })}>
      <span className={`wrow-icon t-${w.type}`} aria-hidden="true">
        {TYPE_EMOJI[w.type]}
      </span>
      <span className="wrow-body">
        <strong>{workoutTitle(w)}</strong>
        <span className="muted small">{meta.join(' • ')}</span>
        {w.note && <span className="muted small wrow-note">{w.note}</span>}
      </span>
      <Icon name="right" size={18} />
    </button>
  );
}

export function SyncBadge({ state, onClick }: { state: SyncState; onClick?: () => void }) {
  const label = { off: 'Senkron kapalı', idle: 'Senkron', syncing: 'Eşitleniyor…', ok: 'Eşitlendi', error: 'Senkron hatası' }[state];
  return (
    <button className={`sync-badge sync-${state}`} onClick={onClick} title={label} aria-label={label}>
      <Icon name={state === 'error' ? 'alert' : 'cloud'} size={18} />
      <span>{state === 'ok' ? 'Eşitlendi' : state === 'syncing' ? 'Eşitleniyor' : state === 'error' ? 'Hata' : state === 'off' ? 'Yalnız bu cihaz' : 'Senkron'}</span>
    </button>
  );
}

export const shortDate = (key: string) => formatDayShort(parseLocal(key));

export function Fab({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button className="fab" onClick={onClick} aria-label={label}>
      <Icon name="plus" size={28} />
    </button>
  );
}
