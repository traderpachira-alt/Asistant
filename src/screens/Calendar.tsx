import { useMemo } from 'react';
import { useStore } from '../store';
import { useForms } from '../forms';
import { Empty, Header, Icon, go } from '../ui';
import { Fab, SessionRow, usePayStates } from './common';
import { sessionsOnDay } from '../lib/ledger';
import { addDays, formatDayLong, formatMonth, mondayIndex, parseLocal, startOfMonth, toDateKey, todayKey, WEEKDAYS_SHORT } from '../lib/dates';

export function Calendar({ day }: { day?: string }) {
  const { db } = useStore();
  const { openSession } = useForms();
  const selected = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : todayKey();
  const sel = parseLocal(selected);
  const month = startOfMonth(sel);
  const today = todayKey();

  // Gün başına seans sayısı
  const counts = useMemo(() => {
    const m: Record<string, { n: number; overdue: boolean }> = {};
    for (const s of Object.values(db.sessions)) {
      if (s.status === 'cancelled') continue;
      const k = s.start.slice(0, 10);
      const e = (m[k] ??= { n: 0, overdue: false });
      e.n++;
      if (s.status === 'planned' && k < today) e.overdue = true;
    }
    return m;
  }, [db, today]);

  const cells: (Date | null)[] = [];
  for (let i = 0; i < mondayIndex(month); i++) cells.push(null);
  for (let d = new Date(month); d.getMonth() === month.getMonth(); d = addDays(d, 1)) cells.push(new Date(d));

  const shiftMonth = (n: number) => {
    const d = new Date(month.getFullYear(), month.getMonth() + n, 1);
    go(`takvim/${toDateKey(d)}`);
  };

  const list = sessionsOnDay(db, selected);
  const pay = usePayStates(db, list);

  return (
    <div className="page">
      <Header
        title="Takvim"
        action={
          <button className="link" onClick={() => go(`takvim/${today}`)}>
            Bugün
          </button>
        }
      />
      <div className="month-nav">
        <button className="icon-btn" onClick={() => shiftMonth(-1)} aria-label="Önceki ay">
          <Icon name="left" />
        </button>
        <strong>{formatMonth(month)}</strong>
        <button className="icon-btn" onClick={() => shiftMonth(1)} aria-label="Sonraki ay">
          <Icon name="right" />
        </button>
      </div>
      <div className="month-grid">
        {WEEKDAYS_SHORT.map((w) => (
          <span key={w} className="wd">
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={'e' + i} />;
          const k = toDateKey(d);
          const c = counts[k];
          return (
            <button
              key={k}
              className={`day ${k === selected ? 'sel' : ''} ${k === today ? 'today' : ''} ${mondayIndex(d) >= 5 ? 'weekend' : ''}`}
              onClick={() => go(`takvim/${k}`)}
            >
              <span>{d.getDate()}</span>
              {c && <i className={`dot ${c.overdue ? 'dot-warn' : ''}`}>{c.n > 1 ? c.n : ''}</i>}
            </button>
          );
        })}
      </div>

      <h2 className="section-title">{formatDayLong(sel)}</h2>
      {list.length ? (
        <div className="list">
          {list.map((s) => (
            <SessionRow key={s.id} s={s} pay={pay[s.id]} quick={s.start.slice(0, 10) <= today} />
          ))}
        </div>
      ) : (
        <Empty>Bu gün seans yok.</Empty>
      )}
      <Fab label="Seans ekle" onClick={() => openSession({ date: selected })} />
    </div>
  );
}
