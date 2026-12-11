import { useStore } from '../store';
import { useForms } from '../forms';
import { Icon, go } from '../ui';
import { useState } from 'react';
import { DAY_NAMES, isPlanDay, needsPlanning, planDay, snoozeOptions } from '../lib/planning';
import { formatDayShort, parseLocal } from '../lib/dates';
import { MODE_LABEL } from '../types';
import { waPhone } from '../lib/util';

/** Sıradaki seansı planlanmamış danışanlar: ara, planla, ertele */
export function PlanSection() {
  const st = useStore();
  const { db } = st;
  const { planNext } = useForms();
  const items = needsPlanning(db);
  const today = isPlanDay(db);
  const [snoozing, setSnoozing] = useState<string | null>(null);
  const snooze = snoozeOptions(db);

  if (!today && !items.length) return null;

  const since = (n: number) => (n <= 0 ? 'bugün' : n === 1 ? 'dün' : n < 14 ? `${n} gün önce` : `${Math.round(n / 7)} hafta önce`);

  return (
    <section className={today ? 'plan-today' : ''}>
      <h2 className="section-title">
        <Icon name="phone" size={18} /> {today ? 'Bugün planlama günü' : 'Planlanacak danışanlar'}
        {items.length > 0 && <span className="pill">{items.length}</span>}
      </h2>
      <p className="muted small">
        {items.length
          ? 'Sıradaki seansı henüz belli olmayan danışanlar. Arayıp seansı planlayın; planlanan danışan listeden çıkar.'
          : 'Tüm danışanların sıradaki seansı planlı. 🎉'}
      </p>
      {items.length > 0 && (
        <div className="list">
          {items.map(({ client, last, daysSince }) => {
            const wa = client.phone ? waPhone(client.phone) : null;
            return (
              <div key={client.id} className="plan-row">
                <button className="plan-main" onClick={() => go(`danisan/${client.id}`)}>
                  <strong>{client.name}</strong>
                  <span className="muted small">
                    Son seans {since(daysSince)} • {MODE_LABEL[last.mode ?? 'yuzyuze']} • {last.start.slice(11, 16)}
                  </span>
                </button>
                <div className="plan-actions">
                  {client.phone && (
                    <a className="qbtn" href={`tel:${client.phone.replace(/\s/g, '')}`} aria-label={`${client.name} ara`}>
                      <Icon name="phone" size={16} /> Ara
                    </a>
                  )}
                  {wa && (
                    <a className="qbtn" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" aria-label={`${client.name} WhatsApp`}>
                      <Icon name="message" size={16} />
                    </a>
                  )}
                  <button className="qbtn ok" onClick={() => planNext(last.id)}>
                    <Icon name="calendar" size={16} /> Planla
                  </button>
                  <button
                    className="link small muted-link"
                    aria-expanded={snoozing === client.id}
                    onClick={() => setSnoozing(snoozing === client.id ? null : client.id)}
                    title={`Listeden bir süre gizle; seçilen ${DAY_NAMES[planDay(db)]} günü geri gelir`}
                  >
                    Ertele
                  </button>
                </div>
                {snoozing === client.id && (
                  <div className="snooze-row">
                    <span className="muted small">Tekrar hatırlat:</span>
                    {snooze.map((o) => (
                      <button
                        key={o.label}
                        className="qbtn"
                        onClick={() => {
                          setSnoozing(null);
                          st.saveClient({ ...client, planSnoozeUntil: o.until });
                        }}
                      >
                        <strong>{o.label}</strong>
                        <span className="muted small">{formatDayShort(parseLocal(o.until))}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
