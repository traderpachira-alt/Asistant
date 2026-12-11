import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { useForms } from '../forms';
import { Chip, Empty, Header, Icon, go } from '../ui';
import { Fab, SessionRow } from './common';
import { clientLedger, lastAndNextSession } from '../lib/ledger';
import { seriesLabel } from '../lib/recurrence';
import { formatDate, parseLocal, relativeDay, todayKey } from '../lib/dates';
import { money, sortBy, waPhone } from '../lib/util';

export function Clients() {
  const { db } = useStore();
  const { openClient } = useForms();
  const [q, setQ] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const rows = useMemo(() => {
    const ql = q.trim().toLocaleLowerCase('tr');
    return Object.values(db.clients)
      .filter((c) => (showArchived ? c.archived : !c.archived))
      .filter((c) => !ql || c.name.toLocaleLowerCase('tr').includes(ql) || (c.phone ?? '').includes(ql))
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'))
      .map((c) => ({ c, l: clientLedger(db, c.id), ...lastAndNextSession(db, c.id) }));
  }, [db, q, showArchived]);
  const archivedCount = Object.values(db.clients).filter((c) => c.archived).length;

  return (
    <div className="page">
      <Header title="Danışanlar" />
      <input className="search" type="search" placeholder="Ara (ad veya telefon)" value={q} onChange={(e) => setQ(e.target.value)} />
      {rows.length ? (
        <div className="list">
          {rows.map(({ c, l, next }) => (
            <button key={c.id} className="crow" onClick={() => go(`danisan/${c.id}`)}>
              <span className="avatar">{c.name.slice(0, 1).toLocaleUpperCase('tr')}</span>
              <span className="crow-body">
                <strong>{c.name}</strong>
                <span className="muted small">
                  {next ? `Sonraki: ${relativeDay(parseLocal(next.start))} ${next.start.slice(11, 16)}` : 'Planlı seans yok'}
                </span>
              </span>
              {l.balance > 0.001 ? <Chip kind="unpaid">{money(l.balance)}</Chip> : l.balance < -0.001 ? <Chip kind="paid">+{money(-l.balance)}</Chip> : null}
            </button>
          ))}
        </div>
      ) : (
        <Empty>{q ? 'Sonuç yok.' : showArchived ? 'Arşivde danışan yok.' : 'Henüz danışan yok. Sağ alttaki + ile ekleyin.'}</Empty>
      )}
      {(archivedCount > 0 || showArchived) && (
        <button className="link center" onClick={() => setShowArchived(!showArchived)}>
          {showArchived ? 'Aktif danışanları göster' : `Arşivi göster (${archivedCount})`}
        </button>
      )}
      <Fab label="Danışan ekle" onClick={() => openClient()} />
    </div>
  );
}

export function ClientDetail({ id }: { id: string }) {
  const st = useStore();
  const { db } = st;
  const { openClient, openSession, openPayment } = useForms();
  const [tab, setTab] = useState<'sessions' | 'payments'>('sessions');
  const [showAllPast, setShowAllPast] = useState(false);
  const c = db.clients[id];
  const l = useMemo(() => (c ? clientLedger(db, id) : null), [db, id, c]);

  if (!c || !l)
    return (
      <div className="page">
        <Header title="Danışan" back={() => go('danisanlar')} />
        <Empty>Danışan bulunamadı.</Empty>
      </div>
    );

  const today = todayKey();
  const sessions = Object.values(db.sessions).filter((s) => s.clientId === id);
  const upcoming = sortBy(
    sessions.filter((s) => s.start.slice(0, 10) >= today && s.status === 'planned'),
    (s) => s.start,
  );
  const past = sortBy(
    sessions.filter((s) => !upcoming.includes(s)),
    (s) => s.start,
    true,
  );
  const payments = sortBy(
    Object.values(db.payments).filter((p) => p.clientId === id),
    (p) => p.date,
    true,
  );
  const series = Object.values(db.series).filter((s) => s.clientId === id && (!s.endDate || s.endDate >= today));
  const wa = c.phone ? waPhone(c.phone) : null;
  const doneCount = sessions.filter((s) => s.status === 'done').length;

  return (
    <div className="page">
      <Header
        title={c.name}
        back={() => history.length > 1 ? history.back() : go('danisanlar')}
        action={
          <button className="link" onClick={() => openClient(id)}>
            Düzenle
          </button>
        }
      />
      {c.archived && <div className="warn">Bu danışan arşivde.</div>}

      <div className="contact-row">
        {c.phone && (
          <a className="btn ghost" href={`tel:${c.phone.replace(/\s/g, '')}`}>
            <Icon name="phone" size={18} /> Ara
          </a>
        )}
        {wa && (
          <a className="btn ghost" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
            <Icon name="message" size={18} /> WhatsApp
          </a>
        )}
      </div>

      <div className={`card balance ${l.balance > 0.001 ? 'owes' : ''}`}>
        <div>
          <span className="muted small">{l.balance > 0.001 ? 'Borç' : l.balance < -0.001 ? 'Avans' : 'Bakiye'}</span>
          <strong className="big">{money(Math.abs(l.balance))}</strong>
          <span className="muted small">
            {doneCount} seans yapıldı • Toplam ödeme {money(l.paid)} • Seans ücreti {money(c.fee)}
          </span>
        </div>
        <button className="btn primary" onClick={() => openPayment({ clientId: id })}>
          Ödeme al
        </button>
      </div>

      {l.pastDebt > 0 ? (
        <button className="card past-debt" onClick={() => openClient(id)}>
          <span className="grow">
            <strong>Geçmişten kalan borç</strong>
            <br />
            <span className="muted small">{c.pastDebtNote ?? 'Uygulama öncesinden devreden'}</span>
          </span>
          <span className="past-debt-amount">
            {money(l.pastDebt)}
            <br />
            {l.pastDebtRemaining <= 0.001 ? (
              <Chip kind="paid">Ödendi</Chip>
            ) : l.pastDebtRemaining < l.pastDebt ? (
              <Chip kind="partial">Kalan {money(l.pastDebtRemaining)}</Chip>
            ) : (
              <Chip kind="unpaid">Ödenmedi</Chip>
            )}
          </span>
        </button>
      ) : (
        <button className="link small" onClick={() => openClient(id)}>
          + Geçmişten kalan borç ekle
        </button>
      )}

      {c.notes && (
        <details className="card notes">
          <summary>Notlar</summary>
          <p className="pre">{c.notes}</p>
        </details>
      )}

      {series.length > 0 && (
        <div className="card">
          {series.map((s) => (
            <div key={s.id} className="series-row">
              <Icon name="repeat" size={18} />
              <span className="grow">
                {seriesLabel(s)}
                {s.freq === 'monthly' ? '' : ` ${weekdayName(s.startDate)}`} {s.time}
                <br />
                <span className="muted small">{s.endDate ? `${formatDate(parseLocal(s.endDate))} tarihine kadar` : 'Süresiz'}</span>
              </span>
              <button
                className="link small danger"
                onClick={() => {
                  if (confirm('Seri bugünden itibaren sonlandırılsın mı? Bugünden sonraki planlı seanslar silinir; geçmiş seanslar kalır.')) st.endSeries(s.id, today);
                }}
              >
                Bitir
              </button>
            </div>
          ))}
        </div>
      )}

      {c.planSnoozeUntil && c.planSnoozeUntil > today && (
        <p className="muted small snoozed">
          Planlama hatırlatması {formatDate(parseLocal(c.planSnoozeUntil))} tarihine ertelendi.{' '}
          <button className="link small" onClick={() => st.saveClient({ ...c, planSnoozeUntil: undefined })}>
            Ertelemeyi kaldır
          </button>
        </p>
      )}

      <button className="btn ghost full" onClick={() => openSession({ clientId: id })}>
        <Icon name="plus" size={18} /> Seans planla
      </button>

      <div className="tabs">
        <button className={tab === 'sessions' ? 'on' : ''} onClick={() => setTab('sessions')}>
          Seanslar ({sessions.length})
        </button>
        <button className={tab === 'payments' ? 'on' : ''} onClick={() => setTab('payments')}>
          Ödemeler ({payments.length})
        </button>
      </div>

      {tab === 'sessions' ? (
        <>
          <h3 className="section-title">Yaklaşan</h3>
          {upcoming.length ? (
            <div className="list">
              {upcoming.slice(0, 6).map((s) => (
                <SessionRow key={s.id} s={s} showDate showClient={false} />
              ))}
            </div>
          ) : (
            <Empty>Planlı seans yok.</Empty>
          )}
          {upcoming.length > 6 && <p className="muted small">+{upcoming.length - 6} seans daha</p>}
          <h3 className="section-title">Geçmiş</h3>
          {past.length ? (
            <div className="list">
              {(showAllPast ? past : past.slice(0, 15)).map((s) => (
                <SessionRow key={s.id} s={s} showDate showClient={false} pay={l.sessionState[s.id] ?? 'none'} quick={s.status === 'planned'} />
              ))}
            </div>
          ) : (
            <Empty>Geçmiş seans yok.</Empty>
          )}
          {!showAllPast && past.length > 15 && (
            <button className="link center" onClick={() => setShowAllPast(true)}>
              Tümünü göster ({past.length})
            </button>
          )}
        </>
      ) : payments.length ? (
        <div className="list">
          {payments.map((p) => (
            <button key={p.id} className="lrow" onClick={() => openPayment({ id: p.id })}>
              <span>{formatDate(parseLocal(p.date))}</span>
              <span className="muted small">{METHOD[p.method]}</span>
              <strong>{money(p.amount)}</strong>
            </button>
          ))}
        </div>
      ) : (
        <Empty>Ödeme kaydı yok.</Empty>
      )}
    </div>
  );
}

export const METHOD: Record<string, string> = { nakit: 'Nakit', havale: 'Havale/EFT', kart: 'Kart', diger: 'Diğer' };

const weekdayName = (dateKey: string) => new Intl.DateTimeFormat('tr-TR', { weekday: 'long' }).format(parseLocal(dateKey));
