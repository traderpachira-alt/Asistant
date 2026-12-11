import { useMemo } from 'react';
import { useStore } from '../store';
import { useForms } from '../forms';
import { Chip, Icon, PAY_LABEL, STATUS_LABEL } from '../ui';
import { clientLedger, type PayState } from '../lib/ledger';
import { parseLocal, relativeDay } from '../lib/dates';
import { money } from '../lib/util';
import { AGE_LABEL, type DB, type Session } from '../types';

/** Danışan bazında ödeme durumu haritası (bir kez hesaplanır) */
export function usePayStates(db: DB, sessions: Session[]) {
  return useMemo(() => {
    const out: Record<string, PayState> = {};
    const cache: Record<string, ReturnType<typeof clientLedger>> = {};
    for (const s of sessions) {
      const l = (cache[s.clientId] ??= clientLedger(db, s.clientId));
      out[s.id] = l.sessionState[s.id] ?? 'none';
    }
    return out;
  }, [db, sessions]);
}

export function SessionRow({
  s,
  pay,
  showDate,
  showClient = true,
  quick,
}: {
  s: Session;
  pay?: PayState;
  showDate?: boolean;
  showClient?: boolean;
  quick?: boolean;
}) {
  const { db, saveSession } = useStore();
  const { openSession, sessionDone } = useForms();
  const c = db.clients[s.clientId];
  const d = parseLocal(s.start);
  const endMin = d.getHours() * 60 + d.getMinutes() + s.duration;
  const end = `${String(Math.floor(endMin / 60) % 24).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
  return (
    <div className={`srow status-${s.status}`}>
      <button className="srow-main" onClick={() => openSession({ id: s.id })}>
        <div className="srow-time">
          {showDate && <span className="srow-day">{relativeDay(d)}</span>}
          <strong>{s.start.slice(11, 16)}</strong>
          <span className="muted">{end}</span>
        </div>
        <div className="srow-body">
          <div className="srow-title">
            {showClient ? c?.name ?? 'Silinmiş danışan' : `${s.duration} dk seans`}
            {s.seriesId && <Icon name="repeat" size={14} />}
            {s.mode === 'online' && <span className="tag">online</span>}
            {s.ageGroup && <span className="tag tag-age">{AGE_LABEL[s.ageGroup]}</span>}
          </div>
          <div className="srow-meta">
            {s.status !== 'planned' && <Chip kind={s.status}>{STATUS_LABEL[s.status]}</Chip>}
            {pay && pay !== 'none' && <Chip kind={pay}>{PAY_LABEL[pay]}</Chip>}
            {s.fee > 0 && <span className="muted small">{money(s.fee)}</span>}
            {s.notes && <span className="muted small">• not var</span>}
          </div>
        </div>
      </button>
      {quick && s.status === 'planned' && (
        <div className="srow-quick">
          <button
            className="qbtn ok"
            onClick={() => {
              saveSession({ ...s, status: 'done' });
              sessionDone(s.id);
            }}
            aria-label="Yapıldı"
          >
            <Icon name="check" size={18} />
            <span>Yapıldı</span>
          </button>
          <button className="qbtn warn" onClick={() => saveSession({ ...s, status: 'noshow', charge: true })} aria-label="Gelmedi">
            <Icon name="x" size={18} />
            <span>Gelmedi</span>
          </button>
          <button className="qbtn" onClick={() => saveSession({ ...s, status: 'cancelled', charge: false })} aria-label="İptal">
            <span>İptal</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function Fab({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button className="fab" onClick={onClick} aria-label={label}>
      <Icon name="plus" size={26} />
    </button>
  );
}
