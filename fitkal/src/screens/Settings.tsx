import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { useUpdater } from '../update';
import { Field, Header, Icon } from '../ui';
import { InstallGuide } from './Install';
import { SyncBadge } from './common';
import { buildEveningICS, buildWorkoutReminderICS } from '../lib/ics';
import { findAsistanToken } from '../lib/storage';
import { todayKey } from '../lib/dates';
import { isIOS, isStandalone, num, parseNum, shareOrDownload } from '../lib/util';
import type { DB, Habit } from '../types';

const TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=Fitkal';
const DAY_NAMES = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const DAY_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const appUrl = () => location.origin + import.meta.env.BASE_URL;

export function Settings({ section }: { section?: string }) {
  const st = useStore();
  const { local } = st;
  useEffect(() => {
    if (section) document.getElementById(section)?.scrollIntoView({ block: 'start' });
  }, [section]);

  return (
    <div className="page">
      <Header title="Ayarlar" />
      <GoalsSection />
      <HabitsSection />
      <ReminderSection />
      <SyncSection />
      <BackupSection />
      <AppSection />
      <section className="card">
        <button
          className="btn danger-ghost full"
          onClick={() => {
            if (
              confirm(
                local.sync
                  ? 'Bu cihazdaki tüm Fitkal verileri silinecek (Gist’teki kopya kalır). Emin misiniz?'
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

/** Odaktan çıkınca kaydedilen sayı alanı */
function NumField({ label, value, onSave, decimal, hint }: { label: string; value?: number; onSave: (v: number | undefined) => void; decimal?: boolean; hint?: string }) {
  return (
    <Field label={label} hint={hint}>
      <input
        inputMode={decimal ? 'decimal' : 'numeric'}
        defaultValue={value === undefined ? '' : String(value).replace('.', ',')}
        onBlur={(e) => {
          const v = parseNum(e.target.value);
          if (v !== value) onSave(v);
        }}
      />
    </Field>
  );
}

function GoalsSection() {
  const st = useStore();
  const s = st.db.settings;
  return (
    <section className="card">
      <h3>Hedefler</h3>
      <div className="row2">
        <NumField label="Haftalık antrenman" value={s.weeklyWorkoutGoal} onSave={(v) => st.saveSettings({ weeklyWorkoutGoal: Math.max(0, Math.round(v ?? 3)) })} />
        <NumField label="Günlük adım" value={s.stepGoal} onSave={(v) => st.saveSettings({ stepGoal: Math.round(v ?? 8000) })} />
      </div>
      <div className="row2">
        <NumField label="Su (bardak/gün)" value={s.waterGoal} onSave={(v) => st.saveSettings({ waterGoal: Math.max(1, Math.round(v ?? 8)) })} hint={`${num((s.waterGoal * s.glassMl) / 1000)} L`} />
        <NumField label="Bardak (ml)" value={s.glassMl} onSave={(v) => st.saveSettings({ glassMl: Math.round(v ?? 250) })} />
      </div>
      <div className="row2">
        <NumField label="Uyku (saat)" value={s.sleepGoal} decimal onSave={(v) => st.saveSettings({ sleepGoal: v ?? 8 })} />
        <NumField label="Hedef kilo (kg)" value={s.weightGoal} decimal onSave={(v) => st.saveSettings({ weightGoal: v })} hint="İsteğe bağlı" />
      </div>
      <div className="row2">
        <NumField label="Boy (cm)" value={s.height} onSave={(v) => st.saveSettings({ height: v ? Math.round(v) : undefined })} hint="VKİ hesabı için, isteğe bağlı" />
        <span />
      </div>
    </section>
  );
}

const EMOJIS = ['🧘', '🍎', '🥗', '📵', '💊', '📖', '🚶', '🛌', '☀️', '🧴', '🙏', '✍️', '🚭', '☕', '🍬', '💧'];
const SUGGESTED: { name: string; emoji: string }[] = [
  { name: 'Vitamin / takviye', emoji: '💊' },
  { name: '20 dk kitap', emoji: '📖' },
  { name: 'Akşam yürüyüşü', emoji: '🚶' },
  { name: '23:30’dan önce yatmak', emoji: '🛌' },
  { name: 'Kahve en fazla 2', emoji: '☕' },
  { name: 'Meditasyon', emoji: '🙏' },
];

function HabitsSection() {
  const st = useStore();
  const habits = Object.values(st.db.habits).sort((a, b) => a.order - b.order);
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('✨');

  const add = (n: string, e: string) => {
    if (!n.trim()) return;
    st.saveHabit({ name: n.trim(), emoji: e });
    setName('');
    setEmoji('✨');
  };
  const move = (h: Habit, dir: -1 | 1) => {
    const list = habits.filter((x) => !x.archived);
    const i = list.findIndex((x) => x.id === h.id);
    const other = list[i + dir];
    if (!other) return;
    st.saveHabit({ ...h, order: other.order });
    st.saveHabit({ ...other, order: h.order });
  };
  const free = SUGGESTED.filter((x) => !habits.some((h) => h.name === x.name));

  return (
    <section className="card" id="aliskanliklar">
      <h3>Alışkanlıklar</h3>
      <p className="muted small">Bugün ekranında her gün işaretlenir; üst üste yapılan günler 🔥 ile sayılır.</p>
      <div className="list">
        {habits.map((h) => (
          <div key={h.id} className={`habit-edit ${h.archived ? 'archived' : ''}`}>
            <select value={h.emoji ?? ''} onChange={(e) => st.saveHabit({ ...h, emoji: e.target.value })} aria-label="Simge">
              {[...new Set([h.emoji ?? '✨', ...EMOJIS])].map((e) => (
                <option key={e}>{e}</option>
              ))}
            </select>
            <input defaultValue={h.name} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== h.name && st.saveHabit({ ...h, name: e.target.value.trim() })} aria-label="Alışkanlık adı" />
            {!h.archived && (
              <>
                <button className="icon-btn small" onClick={() => move(h, -1)} aria-label="Yukarı">
                  ↑
                </button>
                <button className="icon-btn small" onClick={() => move(h, 1)} aria-label="Aşağı">
                  ↓
                </button>
              </>
            )}
            <button className="link small" onClick={() => st.saveHabit({ ...h, archived: !h.archived })}>
              {h.archived ? 'Geri al' : 'Gizle'}
            </button>
            <button
              className="icon-btn small danger"
              aria-label="Sil"
              onClick={() => confirm(`“${h.name}” ve tüm geçmiş işaretleri silinsin mi? Sadece bırakmak istiyorsanız “Gizle” deyin.`) && st.deleteHabit(h.id)}
            >
              <Icon name="trash" size={16} />
            </button>
          </div>
        ))}
      </div>
      <div className="habit-edit new">
        <select value={emoji} onChange={(e) => setEmoji(e.target.value)} aria-label="Simge">
          {['✨', ...EMOJIS].map((e) => (
            <option key={e}>{e}</option>
          ))}
        </select>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Yeni alışkanlık" onKeyDown={(e) => e.key === 'Enter' && add(name, emoji)} />
        <button className="btn small primary" onClick={() => add(name, emoji)} disabled={!name.trim()}>
          Ekle
        </button>
      </div>
      {free.length > 0 && (
        <div className="chips">
          {free.map((x) => (
            <button key={x.name} className="chipbtn" onClick={() => add(x.name, x.emoji)}>
              + {x.emoji} {x.name}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function ReminderSection() {
  const st = useStore();
  const s = st.db.settings;
  const toggle = (d: number) => st.saveSettings({ workoutDays: s.workoutDays.includes(d) ? s.workoutDays.filter((x) => x !== d) : [...s.workoutDays, d] });
  const dayList = [1, 2, 3, 4, 5, 6, 0].filter((d) => s.workoutDays.includes(d));
  return (
    <section className="card">
      <h3>
        <Icon name="calendar" size={20} /> Hatırlatmalar (iPhone Takvimi)
      </h3>
      <p className="muted small">
        Tarayıcı uygulamaları kendi başına bildirim planlayamaz. Bu yüzden hatırlatmayı iPhone Takvimi’ne tekrarlayan etkinlik olarak ekliyoruz; bildirim uygulama kapalıyken de
        gelir. Düğmeye basınca açılan pencerede “Takvime ekle” deyin.
      </p>

      <Field label="Antrenman günleri" group>
        <div className="chips">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <button key={d} type="button" aria-pressed={s.workoutDays.includes(d)} className={`chipbtn ${s.workoutDays.includes(d) ? 'on' : ''}`} onClick={() => toggle(d)}>
              {DAY_SHORT[d]}
            </button>
          ))}
        </div>
      </Field>
      <div className="row2">
        <Field label="Saat">
          <input type="time" value={s.workoutTime} step={300} onChange={(e) => e.target.value && st.saveSettings({ workoutTime: e.target.value })} />
        </Field>
        <span />
      </div>
      <button
        className="btn primary full"
        disabled={!dayList.length}
        onClick={() => shareOrDownload('fitkal-antrenman.ics', buildWorkoutReminderICS(dayList, s.workoutTime, appUrl()), 'text/calendar')}
      >
        <Icon name="calendar" size={18} /> {dayList.length ? `${dayList.map((d) => DAY_SHORT[d]).join(', ')} ${s.workoutTime} takvime ekle` : 'Gün seçin'}
      </button>

      <div className="divider" />
      <div className="row2">
        <Field label="Akşam günlüğü" hint="Su, uyku, adım, alışkanlıklar">
          <input type="time" value={s.eveningTime} step={300} onChange={(e) => e.target.value && st.saveSettings({ eveningTime: e.target.value })} />
        </Field>
        <span />
      </div>
      <button className="btn ghost full" onClick={() => shareOrDownload('fitkal-aksam.ics', buildEveningICS(s.eveningTime, appUrl()), 'text/calendar')}>
        <Icon name="calendar" size={18} /> Her akşam {s.eveningTime} takvime ekle
      </button>
      <p className="muted small">
        Gün ya da saati değiştirirseniz düğmeye tekrar basın; takvimdeki eski etkinliği silebilirsiniz. ({DAY_NAMES[new Date().getDay()]} bugün.)
      </p>
    </section>
  );
}

function BackupSection() {
  const st = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const importBackup = async (file: File) => {
    try {
      const data = JSON.parse(await file.text()) as DB;
      if (!data?.workouts || !data.days) throw new Error('Bu dosya bir Fitkal yedeği değil.');
      if (confirm(`Yedekte ${Object.keys(data.workouts).length} antrenman var.\n\nTAMAM: Mevcut verilerle BİRLEŞTİR (önerilen)\nVAZGEÇ: Başka seçenek`)) st.importDB(data, 'merge');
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
    <section className="card">
      <h3>Yedek dosyası</h3>
      <p className="muted small">Tüm verilerin bir kopyasını dosya olarak alabilir ve geri yükleyebilirsiniz.</p>
      <div className="actions-row">
        <button className="btn ghost" onClick={() => shareOrDownload(`fitkal-yedek-${todayKey()}.json`, JSON.stringify(st.db), 'application/json')}>
          Yedek al
        </button>
        <button className="btn ghost" onClick={() => fileRef.current?.click()}>
          Yedekten yükle
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => e.target.files?.[0] && importBackup(e.target.files[0])} />
      </div>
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
          Fitkal <span className="muted small">v{__APP_VERSION__}</span>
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
        {Object.keys(db.workouts).length} antrenman • {Object.keys(db.days).length} günlük kayıt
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
  const [asistanToken, setAsistanToken] = useState<string>();
  useEffect(() => {
    if (!local.sync) findAsistanToken().then(setAsistanToken);
  }, [local.sync]);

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
    try {
      await navigator.clipboard.writeText(local.sync?.token ?? '');
      setMsg('Bağlantı kodu kopyalandı. Diğer cihazda Fitkal → Ayarlar → Senkron bölümüne yapıştırın.');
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
          Veriler şu an <strong>sadece bu cihazda</strong>. Senkronu açınca GitHub hesabınızdaki gizli Gist’e şifreli olarak yedeklenir; telefon ve bilgisayar aynı veriyi görür.
        </p>
        <div className="card info inner">
          <strong>Asistan’da senkron açıksa aynı kodu kullanın.</strong>
          <p className="small">
            Asistan → Ayarlar → <strong>“Bağlantı kodunu kopyala”</strong> deyip buraya yapıştırın. Fitkal verisi ayrı bir dosyada tutulur, Asistan verilerine karışmaz.
          </p>
          {asistanToken && (
            <button className="btn primary full" disabled={busy} onClick={() => connect(asistanToken)}>
              Asistan’daki bağlantıyı kullan
            </button>
          )}
        </div>
        <details className="help">
          <summary>Yeni bağlantı kodu (GitHub token) nasıl alınır?</summary>
          <ol className="steps small">
            <li>
              <a href={TOKEN_URL} target="_blank" rel="noreferrer">
                Bu bağlantıyı
              </a>{' '}
              açın. Sadece <strong>“gist”</strong> kutusu işaretli gelir.
            </li>
            <li>“Expiration” için <strong>“No expiration”</strong> seçin.</li>
            <li>“Generate token” deyip çıkan <code>ghp_…</code> kodunu aşağıya yapıştırın.</li>
          </ol>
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
        <button className="btn primary" disabled={syncState === 'syncing'} onClick={() => st.syncNow().catch(() => {})}>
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
      <button className="link small danger" onClick={() => confirm('Bu cihazda senkron kapatılsın mı? Veriler cihazda kalır.') && st.disconnectSync()}>
        Bu cihazda senkronu kapat
      </button>
    </section>
  );
}
