import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { useForms } from '../forms';
import { Empty, Header, Icon, go } from '../ui';
import { Fab } from './common';
import { allLedgers, debtSummary, monthReport } from '../lib/ledger';
import { formatDayShort, formatMonth, parseLocal, todayKey } from '../lib/dates';
import { money, sortBy } from '../lib/util';
import { METHOD } from './Clients';

export function Payments() {
  const { db } = useStore();
  const { openPayment } = useForms();
  const [month, setMonth] = useState(todayKey().slice(0, 7));
  const monthDate = parseLocal(month + '-01');
  const shift = (n: number) => {
    const d = new Date(monthDate.getFullYear(), monthDate.getMonth() + n, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  const rep = monthReport(db, month);
  const ledgers = useMemo(() => allLedgers(db), [db]);
  const debtors = sortBy(
    Object.entries(ledgers).filter(([, l]) => l.balance > 0.001),
    ([, l]) => l.balance,
    true,
  );
  const totalDebt = debtors.reduce((t, [, l]) => t + l.balance, 0);
  const payments = sortBy(
    Object.values(db.payments).filter((p) => p.date.startsWith(month)),
    (p) => p.date + p.updatedAt,
    true,
  );

  return (
    <div className="page">
      <Header title="Ödemeler" />

      <section>
        <h2 className="section-title">
          Bekleyen alacaklar <span className="pill danger">{money(totalDebt)}</span>
        </h2>
        {debtors.length ? (
          <div className="list">
            {debtors.map(([id, l]) => (
              <div key={id} className="lrow">
                <button className="lrow-link" onClick={() => go(`danisan/${id}`)}>
                  <span>{db.clients[id]?.name}</span>
                  <span className="muted small">{debtSummary(l)} ödenmedi</span>
                </button>
                <strong className="text-danger">{money(l.balance)}</strong>
                <button className="btn small primary" onClick={() => openPayment({ clientId: id })}>
                  Al
                </button>
              </div>
            ))}
          </div>
        ) : (
          <Empty>Bekleyen ödeme yok. 🎉</Empty>
        )}
      </section>

      <div className="month-nav">
        <button className="icon-btn" onClick={() => shift(-1)} aria-label="Önceki ay">
          <Icon name="left" />
        </button>
        <strong>{formatMonth(monthDate)}</strong>
        <button className="icon-btn" onClick={() => shift(1)} aria-label="Sonraki ay">
          <Icon name="right" />
        </button>
      </div>

      <div className="stats">
        <div>
          <span className="muted small">Tahsil edilen</span>
          <strong>{money(rep.collected)}</strong>
        </div>
        <div>
          <span className="muted small">Hak edilen</span>
          <strong>{money(rep.accrued)}</strong>
        </div>
      </div>
      {rep.roomCost > 0 && (
        <div className="stats">
          <div>
            <span className="muted small">Oda kirası</span>
            <strong>−{money(rep.roomCost)}</strong>
          </div>
          <div>
            <span className="muted small">Net kazanç</span>
            <strong>{money(rep.net)}</strong>
          </div>
        </div>
      )}
      <div className="stats four">
        <div>
          <span className="muted small">Yapıldı</span>
          <strong>{rep.doneCount}</strong>
        </div>
        <div>
          <span className="muted small">Gelmedi</span>
          <strong>{rep.noshowCount}</strong>
        </div>
        <div>
          <span className="muted small">İptal</span>
          <strong>{rep.cancelledCount}</strong>
        </div>
        <div>
          <span className="muted small">Planlı</span>
          <strong>{rep.plannedCount}</strong>
        </div>
      </div>
      <p className="muted small">“Hak edilen”: bu ay yapılan (ve ücreti alınacak gelmedi/iptal) seansların toplam ücreti.</p>

      <h2 className="section-title">Bu ayki ödemeler</h2>
      {payments.length ? (
        <div className="list">
          {payments.map((p) => (
            <button key={p.id} className="lrow" onClick={() => openPayment({ id: p.id })}>
              <span>
                {db.clients[p.clientId]?.name ?? '—'}
                <br />
                <span className="muted small">
                  {formatDayShort(parseLocal(p.date))} • {METHOD[p.method]}
                  {p.note ? ` • ${p.note}` : ''}
                </span>
              </span>
              <strong>{money(p.amount)}</strong>
            </button>
          ))}
        </div>
      ) : (
        <Empty>Bu ay ödeme kaydı yok.</Empty>
      )}
      <Fab label="Ödeme al" onClick={() => openPayment()} />
    </div>
  );
}
