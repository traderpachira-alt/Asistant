import { useMemo } from 'react';
import { useStore } from '../store';
import { useForms } from '../forms';
import { Empty, Icon, go } from '../ui';
import { SessionRow, usePayStates } from './common';
import { allLedgers, debtSummary, monthReport, overdueSessions, sessionsOnDay } from '../lib/ledger';
import { addDays, formatDayLong, toDateKey } from '../lib/dates';
import { isIOS, isStandalone, money, sortBy } from '../lib/util';
import { InstallGuide } from './Install';
import { PlanSection } from './Planning';
import { isPlanDay } from '../lib/planning';

export function Home() {
  const { db, local, syncState, updateLocal } = useStore();
  const { openSession, openPayment, openClient } = useForms();
  const now = new Date();
  const today = toDateKey(now);
  const tomorrow = toDateKey(addDays(now, 1));

  const todayList = sessionsOnDay(db, today);
  const tomorrowList = sessionsOnDay(db, tomorrow).filter((s) => s.status !== 'cancelled');
  const overdue = overdueSessions(db, now);
  const ledgers = useMemo(() => allLedgers(db), [db]);
  const debtors = sortBy(
    Object.entries(ledgers).filter(([, l]) => l.balance > 0.001),
    ([, l]) => l.balance,
    true,
  );
  const totalDebt = debtors.reduce((t, [, l]) => t + l.balance, 0);
  const rep = monthReport(db, today.slice(0, 7));
  const pay = usePayStates(db, [...todayList, ...overdue]);

  const showInstall = !isStandalone() && !local.installHintDismissed;
  const noClients = Object.keys(db.clients).length === 0;

  return (
    <div className="page">
      <header className="hero">
        <div>
          <p className="muted">{formatDayLong(now)}</p>
          <h1>Merhaba</h1>
        </div>
        <SyncBadge state={syncState} onClick={() => go('ayarlar')} />
      </header>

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

      {!local.sync && !noClients && (
        <button className="card warn-card" onClick={() => go('ayarlar')}>
          <Icon name="cloud" />
          <span>
            <strong>Verileriniz sadece bu cihazda.</strong>
            <br />
            <span className="small">Telefon kaybolursa veriler de kaybolur. Şifreli senkronu kurmak için dokunun.</span>
          </span>
        </button>
      )}
      {local.sync?.lastError && syncState === 'error' && (
        <button className="card danger-card" onClick={() => go('ayarlar')}>
          <Icon name="alert" />
          <span>
            <strong>Senkronizasyon hatası</strong>
            <br />
            <span className="small">{local.sync.lastError}</span>
          </span>
        </button>
      )}

      {noClients && (
        <div className="card">
          <h3>Hoş geldiniz 👋</h3>
          <p className="small">Başlamak için ilk danışanınızı ekleyin, ardından seanslarını planlayın.</p>
          <button className="btn primary" onClick={() => openClient()}>
            İlk danışanı ekle
          </button>
        </div>
      )}

      <div className="quick-actions">
        <button onClick={() => openSession({ date: today })}>
          <Icon name="calendar" />
          Seans ekle
        </button>
        <button onClick={() => openPayment()}>
          <Icon name="wallet" />
          Ödeme al
        </button>
        <button onClick={() => openClient()}>
          <Icon name="users" />
          Danışan ekle
        </button>
      </div>

      {isPlanDay(db) && <PlanSection />}

      {overdue.length > 0 && (
        <section>
          <h2 className="section-title danger">
            <Icon name="alert" size={18} /> Durumu işaretlenmemiş ({overdue.length})
          </h2>
          <p className="muted small">Saati geçmiş seanslar. Yapıldı mı, gelmedi mi? İşaretleyin ki ödeme takibi doğru olsun.</p>
          <div className="list">
            {overdue.slice(0, 8).map((s) => (
              <SessionRow key={s.id} s={s} pay={pay[s.id]} showDate quick />
            ))}
          </div>
          {overdue.length > 8 && <p className="muted small">+{overdue.length - 8} seans daha (Takvim’de)</p>}
        </section>
      )}

      <section>
        <h2 className="section-title">Bugün</h2>
        {todayList.length ? (
          <div className="list">
            {todayList.map((s) => (
              <SessionRow key={s.id} s={s} pay={pay[s.id]} />
            ))}
          </div>
        ) : (
          <Empty>Bugün seans yok.</Empty>
        )}
      </section>

      <section>
        <h2 className="section-title">Yarın</h2>
        {tomorrowList.length ? (
          <div className="list">
            {tomorrowList.map((s) => (
              <SessionRow key={s.id} s={s} />
            ))}
          </div>
        ) : (
          <Empty>Yarın seans yok.</Empty>
        )}
      </section>

      {!isPlanDay(db) && <PlanSection />}

      {debtors.length > 0 && (
        <section>
          <h2 className="section-title">
            Ödeme bekleyenler <span className="pill danger">{money(totalDebt)}</span>
          </h2>
          <div className="list">
            {debtors.slice(0, 6).map(([id, l]) => (
              <button key={id} className="lrow" onClick={() => go(`danisan/${id}`)}>
                <span>{db.clients[id]?.name}</span>
                <span className="muted small">{debtSummary(l)}</span>
                <strong className="text-danger">{money(l.balance)}</strong>
              </button>
            ))}
          </div>
          {debtors.length > 6 && (
            <button className="link" onClick={() => go('odemeler')}>
              Tümünü gör
            </button>
          )}
        </section>
      )}

      <section>
        <h2 className="section-title">Bu ay</h2>
        <div className="stats">
          <div>
            <span className="muted small">Tahsilat</span>
            <strong>{money(rep.collected)}</strong>
          </div>
          <div>
            <span className="muted small">Yapılan seans</span>
            <strong>{rep.doneCount}</strong>
          </div>
          <div>
            <span className="muted small">Planlı</span>
            <strong>{rep.plannedCount}</strong>
          </div>
        </div>
      </section>
    </div>
  );
}

export function SyncBadge({ state, onClick }: { state: string; onClick?: () => void }) {
  const label = { off: 'Sadece cihazda', idle: 'Senkron', syncing: 'Eşitleniyor…', ok: 'Eşitlendi', error: 'Senkron hatası' }[state] ?? state;
  return (
    <button className={`sync-badge sync-${state}`} onClick={onClick}>
      <Icon name="cloud" size={16} />
      {label}
    </button>
  );
}
