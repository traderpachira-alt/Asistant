import { useRef, useState } from 'react';
import { useStore } from '../store';
import { Field, Header, Icon, Sheet } from '../ui';
import { PinPad } from './Lock';
import { InstallGuide } from './Install';
import { SyncBadge } from './Home';
import { buildICS } from '../lib/ics';
import { decryptJSON, encryptJSON, type Envelope } from '../lib/crypto';
import { addDays, toDateKey, todayKey } from '../lib/dates';
import { isIOS, isStandalone, money, parseMoney, shareOrDownload } from '../lib/util';
import type { DB } from '../types';

const TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=Danisman%20Asistani';

export function Settings() {
  const st = useStore();
  const { db, local } = st;
  const [pinSheet, setPinSheet] = useState(false);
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

  const exportBackup = async () => {
    const pass = local.sync?.passphrase ?? prompt('Yedek dosyası için bir parola belirleyin (geri yüklerken gerekecek):');
    if (!pass) return;
    const env = await encryptJSON(db, pass);
    shareOrDownload(`asistan-yedek-${todayKey()}.json`, JSON.stringify(env), 'application/json');
  };

  const importBackup = async (file: File) => {
    try {
      const env = JSON.parse(await file.text()) as Envelope;
      const pass = prompt('Yedeğin parolasını girin:');
      if (!pass) return;
      const data = await decryptJSON<DB>(env, pass);
      const n = Object.keys(data.clients ?? {}).length;
      const replace = confirm(
        `Yedekte ${n} danışan var.\n\nTAMAM: Mevcut verilerle BİRLEŞTİR (önerilen)\nVAZGEÇ: Başka seçenek`,
      );
      if (replace) st.importDB(data, 'merge');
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

      <section className="card">
        <h3>Güvenlik</h3>
        <div className="set-row">
          <span>PIN kilidi</span>
          <button className="btn small ghost" onClick={() => setPinSheet(true)}>
            {local.pin ? 'Değiştir' : 'PIN belirle'}
          </button>
        </div>
        {local.pin && (
          <>
            <Field label="Otomatik kilit (uygulamadan çıkınca)">
              <select value={local.lockAfterMin} onChange={(e) => st.updateLocal({ lockAfterMin: Number(e.target.value) })}>
                <option value={0}>Hemen</option>
                <option value={1}>1 dakika sonra</option>
                <option value={5}>5 dakika sonra</option>
                <option value={15}>15 dakika sonra</option>
                <option value={60}>1 saat sonra</option>
              </select>
            </Field>
            <div className="actions-row">
              <button className="btn ghost" onClick={() => st.lock()}>
                <Icon name="lock" size={18} /> Şimdi kilitle
              </button>
              <button
                className="btn danger-ghost"
                onClick={() => {
                  if (confirm('PIN kilidi kaldırılsın mı?')) st.setPin(null);
                }}
              >
                PIN’i kaldır
              </button>
            </div>
          </>
        )}
        {!local.pin && <p className="muted small">Telefon başkasının eline geçerse danışan bilgilerinin görünmemesi için PIN belirlemeniz önerilir.</p>}
      </section>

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
        <p className="muted small">Gizlilik için varsayılan olarak takvimde sadece baş harfler yazar (iCloud takvimi şifreli değildir).</p>
      </section>

      <section className="card">
        <h3>Yedek dosyası</h3>
        <p className="muted small">Senkrondan bağımsız olarak şifreli bir yedek dosyası alabilir (ör. Dosyalar’a kaydedip) ve geri yükleyebilirsiniz.</p>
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

      <section className="card">
        <h3>Uygulama</h3>
        {!isStandalone() && (isIOS() ? <InstallGuide /> : <p className="small">Tarayıcı menüsünden “Ana ekrana ekle / Uygulamayı yükle” ile kurabilirsiniz.</p>)}
        <p className="muted small">
          {Object.keys(db.clients).length} danışan • {Object.keys(db.sessions).length} seans • {Object.keys(db.payments).length} ödeme kaydı
        </p>
        <button
          className="btn danger-ghost full"
          onClick={() => {
            if (
              confirm(
                local.sync
                  ? 'Bu cihazdaki tüm veriler ve ayarlar silinecek (Gist’teki şifreli kopya kalır). Emin misiniz?'
                  : 'DİKKAT: Senkron kurulu değil. Tüm veriler KALICI olarak silinecek. Emin misiniz?',
              ) &&
              confirm('Son onay: silinsin mi?')
            )
              st.wipeDevice();
          }}
        >
          Bu cihazdaki verileri sil
        </button>
        <p className="muted small center">Danışman Asistanı v{__APP_VERSION__}</p>
      </section>

      {pinSheet && <PinSetup onClose={() => setPinSheet(false)} />}
    </div>
  );
}

function PinSetup({ onClose }: { onClose: () => void }) {
  const { setPin } = useStore();
  const [first, setFirst] = useState<string>();
  const [error, setError] = useState<string>();
  return (
    <Sheet title="PIN belirle" onClose={onClose}>
      {!first ? (
        <PinPad key="1" title="Yeni PIN" subtitle="4–6 haneli bir PIN girin" onSubmit={(p) => setFirst(p)} />
      ) : (
        <PinPad
          key="2"
          title="PIN tekrar"
          subtitle="Onaylamak için tekrar girin"
          error={error}
          onSubmit={async (p) => {
            if (p !== first) {
              setError('PIN’ler eşleşmedi, baştan girin.');
              setFirst(undefined);
              return;
            }
            await setPin(p);
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}

function SyncSection() {
  const st = useStore();
  const { local, syncState } = st;
  const [token, setToken] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string>();

  const connect = async () => {
    setMsg(undefined);
    if (!token.trim()) return setMsg('GitHub token gerekli.');
    if (pass.length < 8) return setMsg('Parola en az 8 karakter olmalı.');
    if (pass !== pass2) return setMsg('Parolalar eşleşmiyor.');
    setBusy(true);
    try {
      await st.connectSync(token, pass);
      setToken('');
      setPass('');
      setPass2('');
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!local.sync)
    return (
      <section className="card">
        <h3>
          <Icon name="cloud" size={20} /> Şifreli senkron (GitHub Gist)
        </h3>
        <p className="small">
          Verileriniz şu an <strong>sadece bu cihazda</strong>. Senkronu açarsanız veriler bu cihazda <strong>şifrelenip</strong> GitHub hesabınızdaki gizli bir
          Gist’e yedeklenir. Böylece telefon ile bilgisayar aynı veriyi görür ve telefon kaybolsa bile veri kaybolmaz. Parolanızı bilmeyen hiç kimse (GitHub
          dahil) verileri okuyamaz.
        </p>
        <details className="help">
          <summary>GitHub token nasıl alınır?</summary>
          <ol className="steps small">
            <li>Bir GitHub hesabınız yoksa github.com’dan ücretsiz açın.</li>
            <li>
              <a href={TOKEN_URL} target="_blank" rel="noreferrer">
                Bu bağlantıyı
              </a>{' '}
              açın (giriş yapmanız istenebilir). Sadece <strong>“gist”</strong> kutusu işaretli gelir, başka bir şeye dokunmayın.
            </li>
            <li>“Expiration” (süre) için “No expiration” ya da 1 yıl seçin.</li>
            <li>En alttaki “Generate token” düğmesine basın ve çıkan <code>ghp_…</code> ile başlayan kodu kopyalayıp aşağıya yapıştırın.</li>
          </ol>
        </details>
        <Field label="GitHub token">
          <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="ghp_…" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
        </Field>
        <Field label="Senkron parolası" hint="Verileri şifreleyen parola. UNUTMAYIN: parola olmadan veriler kurtarılamaz. Diğer cihazda da aynı parolayı gireceksiniz.">
          <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" />
        </Field>
        <Field label="Parola (tekrar)">
          <input type="password" value={pass2} onChange={(e) => setPass2(e.target.value)} autoComplete="new-password" />
        </Field>
        {msg && <div className="warn">{msg}</div>}
        <button className="btn primary full" disabled={busy} onClick={connect}>
          {busy ? 'Bağlanıyor…' : 'Senkronu aç'}
        </button>
        <p className="muted small">İkinci cihazda (ör. bilgisayar) aynı token’ı ve aynı parolayı girmeniz yeterli; mevcut veriler otomatik gelir.</p>
      </section>
    );

  const last = local.sync.lastSyncAt ? new Date(local.sync.lastSyncAt).toLocaleString('tr-TR') : 'henüz yok';
  return (
    <section className="card">
      <div className="card-head">
        <h3>
          <Icon name="cloud" size={20} /> Şifreli senkron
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
        <button
          className="btn ghost"
          onClick={async () => {
            const np = prompt('Yeni senkron parolası (en az 8 karakter). Diğer cihazlarda da yeni parolayı girmeniz gerekecek:');
            if (!np) return;
            if (np.length < 8) return alert('Parola en az 8 karakter olmalı.');
            if (prompt('Yeni parolayı tekrar girin:') !== np) return alert('Parolalar eşleşmedi.');
            try {
              await st.changePassphrase(np);
              alert('Parola değiştirildi.');
            } catch (e) {
              alert((e as Error).message);
            }
          }}
        >
          Parolayı değiştir
        </button>
      </div>
      {local.sync.lastError?.includes('parola') && (
        <ReenterPass
          onSave={async (p) => {
            try {
              await st.connectSync(local.sync!.token, p);
              setMsg(undefined);
            } catch (e) {
              setMsg((e as Error).message);
            }
          }}
        />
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

function ReenterPass({ onSave }: { onSave: (p: string) => void }) {
  const [p, setP] = useState('');
  return (
    <div className="box">
      <Field label="Parola başka cihazda değiştirildiyse yenisini girin">
        <input type="password" value={p} onChange={(e) => setP(e.target.value)} />
      </Field>
      <button className="btn ghost" onClick={() => p && onSave(p)}>
        Kaydet ve eşitle
      </button>
    </div>
  );
}
