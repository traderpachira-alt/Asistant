import { useRef, useState } from 'react';
import { useStore } from '../store';
import { useUpdater } from '../update';
import { Field, Header, Icon } from '../ui';
import { InstallGuide } from './Install';
import { SyncBadge } from './Home';
import { buildICS, buildWeeklyPlanICS } from '../lib/ics';
import { DAY_NAMES, planDay, planTime } from '../lib/planning';
import { decryptJSON, type Envelope } from '../lib/crypto';
import { addDays, parseLocal, toDateKey, todayKey } from '../lib/dates';
import { isIOS, isStandalone, money, parseMoney, shareOrDownload } from '../lib/util';
import type { DB } from '../types';

const TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=Asistan';

export function Settings() {
  const st = useStore();
  const { db, local } = st;
  const fileRef = useRef<HTMLInputElement>(null);
  const s = db.settings;

  const exportICS = () => {
    const from = todayKey();
    const to = toDateKey(addDays(new Date(), 90));
    const list = Object.values(db.sessions)
      .filter((x) => x.status === 'planned' && x.start.slice(0, 10) >= from && x.start.slice(0, 10) <= to)
      .sort((a, b) => (a.start < b.start ? -1 : 1));
    if (!list.length) return alert('Önümüzdeki 90 günde planlı seans yok.');
    shareOrDownload(`seanslar-${from}.ics`, buildICS(db, list), 'text/calendar');
  };

  const exportBackup = () => {
    shareOrDownload(`asistan-yedek-${todayKey()}.json`, JSON.stringify(db), 'application/json');
  };

  const importBackup = async (file: File) => {
    try {
      const raw = JSON.parse(await file.text());
      let data: DB;
      if ((raw as Envelope)?.app === 'danisman-asistan') {
        // Eski sürümün şifreli yedeği
        const pass = prompt('Bu yedek eski sürümde parolayla şifrelenmiş. Parolayı girin:');
        if (!pass) return;
        data = await decryptJSON<DB>(raw as Envelope, pass);
      } else data = raw as DB;
      if (!data?.clients) throw new Error('Bu dosya bir Asistan yedeği değil.');
      const n = Object.keys(data.clients).length;
      if (confirm(`Yedekte ${n} danışan var.\n\nTAMAM: Mevcut verilerle BİRLEŞTİR (önerilen)\nVAZGEÇ: Başka seçenek`)) st.importDB(data, 'merge');
      else if (confirm('Mevcut tüm veriler SİLİNİP yerine yedek yüklensin mi?')) st.importDB(data, 'replace');
      else return;
      alert('Yedek yüklendi.');
    } catch (e) {
      alert('Yedek okunamadı: ' + (e as Error).message);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="page">
      <Header title="Ayarlar" />

      <SyncSection />

      <PlanReminderSection />

      <section className="card">
        <h3>Seans varsayılanları</h3>
        <div className="row2">
          <Field label="Süre (dk)">
            <input type="number" inputMode="numeric" defaultValue={s.defaultDuration} onBlur={(e) => st.saveSettings({ defaultDuration: parseInt(e.target.value) || 50 })} />
          </Field>
          <Field label="Ücret (₺)" hint={s.defaultFee ? money(s.defaultFee) : undefined}>
            <input inputMode="decimal" defaultValue={s.defaultFee || ''} onBlur={(e) => st.saveSettings({ defaultFee: parseMoney(e.target.value) })} />
          </Field>
        </div>
      </section>

      <section className="card">
        <h3>iPhone Takvimi</h3>
        <p className="muted small">
          Seansları telefonun takvimine aktarın; hatırlatma bildirimlerini iPhone Takvimi gösterir (uygulama kapalıyken bile). Tek bir seansı, seansın
          detayındaki “Takvime ekle” ile de ekleyebilirsiniz.
        </p>
        <div className="row2">
          <Field label="Hatırlatma">
            <select value={s.reminderMinutes} onChange={(e) => st.saveSettings({ reminderMinutes: Number(e.target.value) })}>
              <option value={0}>Yok</option>
              <option value={15}>15 dk önce</option>
              <option value={30}>30 dk önce</option>
              <option value={60}>1 saat önce</option>
              <option value={120}>2 saat önce</option>
              <option value={1440}>1 gün önce</option>
            </select>
          </Field>
          <Field label="Takvimde isim">
            <select value={s.calendarNames} onChange={(e) => st.saveSettings({ calendarNames: e.target.value as 'initials' | 'full' })}>
              <option value="initials">Baş harfler (A.Y.)</option>
              <option value="full">Tam ad</option>
            </select>
          </Field>
        </div>
        <button className="btn ghost full" onClick={exportICS}>
          <Icon name="calendar" size={18} /> Önümüzdeki 90 günü takvime aktar
        </button>
      </section>

      <section className="card">
        <h3>Yedek dosyası</h3>
        <p className="muted small">Tüm verilerin bir kopyasını dosya olarak alabilir (ör. Dosyalar’a kaydedip) ve geri yükleyebilirsiniz. Dosya danışan bilgilerini içerir, güvenli bir yerde saklayın.</p>
        <div className="actions-row">
          <button className="btn ghost" onClick={exportBackup}>
            Yedek al
          </button>
          <button className="btn ghost" onClick={() => fileRef.current?.click()}>
            Yedekten yükle
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => e.target.files?.[0] && importBackup(e.target.files[0])} />
        </div>
      </section>

      <AppSection />

      <section className="card">
        <button
          className="btn danger-ghost full"
          onClick={() => {
            if (
              confirm(
                local.sync
                  ? 'Bu cihazdaki tüm veriler ve ayarlar silinecek (Gist’teki kopya kalır). Emin misiniz?'
                  : 'DİKKAT: Senkron kurulu değil. Tüm veriler KALICI olarak silinecek. Emin misiniz?',
              ) &&
              confirm('Son onay: silinsin mi?')
            )
              st.wipeDevice();
          }}
        >
          Bu cihazdaki verileri sil
        </button>
      </section>
    </div>
  );
}

function PlanReminderSection() {
  const st = useStore();
  const { db } = st;
  const day = planDay(db);
  const hm = planTime(db);

  const addToCalendar = () => {
    // İlk tarih: bugün (saat geçmediyse) ya da seçilen günün bir sonraki tekrarı
    const now = new Date();
    let d = parseLocal(todayKey());
    const nowHM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (d.getDay() === day && hm <= nowHM) d = addDays(d, 1);
    while (d.getDay() !== day) d = addDays(d, 1);
    const appUrl = location.origin + import.meta.env.BASE_URL;
    shareOrDownload('haftalik-planlama.ics', buildWeeklyPlanICS(day, hm, toDateKey(d), appUrl), 'text/calendar');
  };

  return (
    <section className="card">
      <h3>
        <Icon name="phone" size={20} /> Haftalık planlama hatırlatıcısı
      </h3>
      <p className="muted small">
        Seçtiğiniz gün ve saatte iPhone Takvimi size hatırlatır. O gün Özet ekranında, sıradaki seansı planlanmamış danışanlar arama ve “Planla” düğmeleriyle en
        üstte listelenir.
      </p>
      <div className="row2">
        <Field label="Gün">
          <select value={day} onChange={(e) => st.saveSettings({ planDay: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <option key={d} value={d}>
                {DAY_NAMES[d]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Saat">
          <input type="time" value={hm} step={300} onChange={(e) => e.target.value && st.saveSettings({ planTime: e.target.value })} />
        </Field>
      </div>
      <button className="btn primary full" onClick={addToCalendar}>
        <Icon name="calendar" size={18} /> Her {DAY_NAMES[day].toLocaleLowerCase('tr')} {hm} için takvime ekle
      </button>
      <p className="muted small">Günü ya da saati değiştirirseniz düğmeye tekrar basın; takvimdeki eski etkinliği silebilirsiniz.</p>
    </section>
  );
}

function AppSection() {
  const { db } = useStore();
  const { available, install, check } = useUpdater();
  const [checking, setChecking] = useState(false);
  const [msg, setMsg] = useState<string>();

  const onCheck = async () => {
    setChecking(true);
    setMsg(undefined);
    const found = await check();
    setChecking(false);
    if (!found) setMsg(navigator.onLine ? 'Uygulama güncel.' : 'İnternet bağlantısı yok.');
  };

  return (
    <section className="card">
      <h3>Uygulama</h3>
      <div className="set-row">
        <span>
          Asistan <span className="muted small">v{__APP_VERSION__}</span>
        </span>
        {available ? (
          <button className="btn small primary" onClick={install}>
            Yeni sürümü yükle
          </button>
        ) : (
          <button className="btn small ghost" disabled={checking} onClick={onCheck}>
            {checking ? 'Bakılıyor…' : 'Güncellemeleri denetle'}
          </button>
        )}
      </div>
      {msg && <p className="muted small">{msg}</p>}
      {!isStandalone() && (isIOS() ? <InstallGuide /> : <p className="small">Tarayıcı menüsünden “Ana ekrana ekle / Uygulamayı yükle” ile kurabilirsiniz.</p>)}
      <p className="muted small">
        {Object.keys(db.clients).length} danışan • {Object.keys(db.sessions).length} seans • {Object.keys(db.payments).length} ödeme kaydı
      </p>
    </section>
  );
}

function SyncSection() {
  const st = useStore();
  const { local, syncState } = st;
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string>();
  const [showCode, setShowCode] = useState(false);

  const connect = async (t: string) => {
    setMsg(undefined);
    if (!t.trim()) return setMsg('Bağlantı kodu (GitHub token) gerekli.');
    setBusy(true);
    try {
      await st.connectSync(t);
      setToken('');
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    const code = local.sync?.token ?? '';
    try {
      await navigator.clipboard.writeText(code);
      setMsg('Bağlantı kodu kopyalandı. Diğer cihazda Ayarlar → Senkron bölümüne yapıştırın.');
    } catch {
      setShowCode(true);
    }
  };

  if (!local.sync)
    return (
      <section className="card">
        <h3>
          <Icon name="cloud" size={20} /> Senkron ve yedek (GitHub Gist)
        </h3>
        <p className="small">
          Verileriniz şu an <strong>sadece bu cihazda</strong>. Senkronu açarsanız veriler GitHub hesabınızdaki gizli bir Gist’e otomatik yedeklenir. Böylece telefon
          ile bilgisayar aynı veriyi görür ve telefon kaybolsa bile veri kaybolmaz. Veriler bağlantı kodunuzla şifrelenerek gönderilir; ayrıca bir parola gerekmez.
        </p>
        <details className="help">
          <summary>Bağlantı kodu (GitHub token) nasıl alınır?</summary>
          <ol className="steps small">
            <li>Bir GitHub hesabınız yoksa github.com’dan ücretsiz açın.</li>
            <li>
              <a href={TOKEN_URL} target="_blank" rel="noreferrer">
                Bu bağlantıyı
              </a>{' '}
              açın (giriş yapmanız istenebilir). Sadece <strong>“gist”</strong> kutusu işaretli gelir, başka bir şeye dokunmayın.
            </li>
            <li>“Expiration” (süre) için <strong>“No expiration”</strong> seçin.</li>
            <li>En alttaki “Generate token” düğmesine basın ve çıkan <code>ghp_…</code> ile başlayan kodu kopyalayıp aşağıya yapıştırın.</li>
          </ol>
          <p className="small">
            <strong>İkinci cihaz için:</strong> Yeni token oluşturmayın. İlk cihazda Ayarlar → “Bağlantı kodunu kopyala” deyip aynı kodu buraya yapıştırın.
          </p>
        </details>
        <Field label="Bağlantı kodu (GitHub token)">
          <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="ghp_…" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
        </Field>
        {msg && <div className="warn">{msg}</div>}
        <button className="btn primary full" disabled={busy} onClick={() => connect(token)}>
          {busy ? 'Bağlanıyor…' : 'Senkronu aç'}
        </button>
      </section>
    );

  const last = local.sync.lastSyncAt ? new Date(local.sync.lastSyncAt).toLocaleString('tr-TR') : 'henüz yok';
  return (
    <section className="card">
      <div className="card-head">
        <h3>
          <Icon name="cloud" size={20} /> Senkron
        </h3>
        <SyncBadge state={syncState} />
      </div>
      <p className="muted small">Son eşitleme: {last}</p>
      {local.sync.lastError && <div className="warn">{local.sync.lastError}</div>}
      {msg && <div className="warn">{msg}</div>}
      <div className="actions-row">
        <button
          className="btn primary"
          disabled={syncState === 'syncing'}
          onClick={() => {
            setMsg(undefined);
            st.syncNow().catch(() => {});
          }}
        >
          Şimdi eşitle
        </button>
        <button className="btn ghost" onClick={copyCode}>
          Bağlantı kodunu kopyala
        </button>
      </div>
      {showCode && (
        <Field label="Bağlantı kodu (seçip kopyalayın)">
          <input readOnly value={local.sync.token} onFocus={(e) => e.target.select()} />
        </Field>
      )}
      {local.sync.lastError && (
        <details className="help">
          <summary>Bağlantı kodunu değiştir</summary>
          <div className="box">
            <Field label="Yeni bağlantı kodu (GitHub token)">
              <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="ghp_…" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
            </Field>
            <button className="btn ghost" disabled={busy} onClick={() => connect(token)}>
              Kaydet ve eşitle
            </button>
          </div>
        </details>
      )}
      <button
        className="link small danger"
        onClick={() => {
          if (confirm('Bu cihazda senkron kapatılsın mı? Veriler cihazda kalır, Gist’teki kopya silinmez.')) st.disconnectSync();
        }}
      >
        Bu cihazda senkronu kapat
      </button>
    </section>
  );
}
