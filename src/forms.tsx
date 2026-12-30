import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useStore } from './store';
import { AGE_LABEL, MODE_LABEL, type AgeGroup, type ID, type PaymentMethod, type SessionMode, type SessionStatus } from './types';
import { Field, Icon, Sheet, STATUS_LABEL } from './ui';
import { activeClients, clientLedger, conflicts } from './lib/ledger';
import { addDays, dayOfMonthLoc, formatDayLong, formatDayShort, parseLocal, toDateKey, todayKey } from './lib/dates';
import { money, parseMoney, shareOrDownload, waPhone } from './lib/util';
import { buildICS, buildSeriesICS } from './lib/ics';
import { seriesLabel } from './lib/recurrence';
import { DAY_NAMES } from './lib/planning';
import { lastRoomFee, nextDate, nextMonthDate, suggestForClient, suggestForMode, upcomingSession, usualIntervalWeeks, type Suggestion } from './lib/suggest';

type Open =
  | { kind: 'session'; id?: ID; date?: string; time?: string; clientId?: ID }
  | { kind: 'client'; id?: ID }
  | { kind: 'payment'; id?: ID; clientId?: ID }
  | { kind: 'next'; sessionId: ID; variant: 'done' | 'plan' }
  | null;

interface Forms {
  openSession(o?: { id?: ID; date?: string; time?: string; clientId?: ID }): void;
  openClient(id?: ID): void;
  openPayment(o?: { id?: ID; clientId?: ID }): void;
  /** Seans tamamlandı: danışanın planlı sonraki seansı yoksa “sıradaki seans” penceresini aç */
  sessionDone(sessionId: ID): void;
  /** Planlama listesinden: danışanın son seansına göre sıradaki seansı planla */
  planNext(lastSessionId: ID): void;
}

const Ctx = createContext<Forms | null>(null);
export const useForms = () => useContext(Ctx)!;

export function FormsProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<Open>(null);
  const api = useMemo<Forms>(
    () => ({
      openSession: (o = {}) => setOpen({ kind: 'session', ...o }),
      openClient: (id) => setOpen({ kind: 'client', id }),
      openPayment: (o = {}) => setOpen({ kind: 'payment', ...o }),
      sessionDone: (sessionId) => setOpen({ kind: 'next', sessionId, variant: 'done' }),
      planNext: (sessionId) => setOpen({ kind: 'next', sessionId, variant: 'plan' }),
    }),
    [],
  );
  const close = () => setOpen(null);
  return (
    <Ctx.Provider value={api}>
      {children}
      {open?.kind === 'session' && <SessionForm {...open} onClose={close} />}
      {open?.kind === 'client' && <ClientForm id={open.id} onClose={close} />}
      {open?.kind === 'payment' && <PaymentForm id={open.id} clientId={open.clientId} onClose={close} />}
      {open?.kind === 'next' &&
        (open.variant === 'done' ? (
          <NextSessionGate sessionId={open.sessionId} onClose={close} openSession={api.openSession} />
        ) : (
          <NextSessionForm sessionId={open.sessionId} variant="plan" onClose={close} openSession={api.openSession} />
        ))}
    </Ctx.Provider>
  );
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map(([v, label]) => (
        <button type="button" key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

const moneyStr = (n: number | undefined) => (n ? String(n).replace('.', ',') : '');

// ======================= SEANS =======================
function SessionForm({ id, date, time, clientId, onClose }: { id?: ID; date?: string; time?: string; clientId?: ID; onClose: () => void }) {
  const st = useStore();
  const { db } = st;
  const forms = useForms();
  const existing = id ? db.sessions[id] : undefined;
  const clients = activeClients(db);

  const firstClient = existing?.clientId ?? clientId ?? clients[0]?.id ?? '__new';
  // Yeni seansta: danışanın son seansındaki bilgiler önerilir
  const initial: Suggestion = (!existing && suggestForClient(db, firstClient)) || {};
  const [cid, setCid] = useState<string>(firstClient);
  const [newName, setNewName] = useState('');
  const [day, setDay] = useState(existing?.start.slice(0, 10) ?? date ?? todayKey());
  const [hm, setHm] = useState(existing?.start.slice(11, 16) ?? time ?? initial.time ?? '10:00');
  const [duration, setDuration] = useState(String(existing?.duration ?? initial.duration ?? db.settings.defaultDuration));
  const [fee, setFee] = useState(moneyStr(existing?.fee ?? initial.fee ?? db.clients[firstClient]?.fee ?? db.settings.defaultFee));
  const [ageGroup, setAgeGroup] = useState<AgeGroup | undefined>(existing?.ageGroup ?? initial.ageGroup);
  const [status, setStatus] = useState<SessionStatus>(existing?.status ?? 'planned');
  const [charge, setCharge] = useState(!!existing?.charge);
  const [mode, setMode] = useState<SessionMode>(existing?.mode ?? initial.mode ?? 'yuzyuze');
  // Oda kirası: yeni seansta en son girilen oda kirası ön tanımlı gelir
  const prevRoom = lastRoomFee(db);
  const [roomFee, setRoomFee] = useState(existing ? (existing.roomFee !== undefined ? moneyStr(existing.roomFee) : '') : prevRoom !== undefined ? moneyStr(prevRoom) : '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [repeat, setRepeat] = useState(false);
  const [interval, setInterval] = useState<'1' | '2' | '4' | 'M'>('1');
  const [endMode, setEndMode] = useState<'none' | 'date'>('none');
  const [endDate, setEndDate] = useState(toDateKey(addDays(new Date(), 90)));
  // Kullanıcının elle değiştirdiği alanlara öneri yazılmaz
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const touch = (k: string) => setTouched((t) => (t[k] ? t : { ...t, [k]: true }));
  const [hint, setHint] = useState<string | undefined>(!existing && initial.duration ? 'Bilgiler bu danışanın son seansından önerildi.' : undefined);

  const start = `${day}T${hm}`;
  const dur = parseInt(duration) || 0;
  const room = mode === 'yuzyuze' && roomFee.trim() !== '' ? parseMoney(roomFee) : undefined;
  const clash = conflicts(db, start, dur, id).filter((s) => s.status !== 'cancelled');
  const series = existing?.seriesId ? db.series[existing.seriesId] : undefined;
  const client = db.clients[cid];

  const apply = (sg: Suggestion | null, fields: (keyof Suggestion)[]) => {
    if (!sg) return false;
    let any = false;
    for (const f of fields) {
      const v = sg[f];
      if (v === undefined || touched[f]) continue;
      any = true;
      if (f === 'ageGroup') setAgeGroup(v as AgeGroup);
      if (f === 'duration') setDuration(String(v));
      if (f === 'fee') setFee(moneyStr(v as number));
      if (f === 'mode') setMode(v as SessionMode);
      if (f === 'time' && !time) setHm(v as string);
    }
    return any;
  };

  const pickClient = (v: string) => {
    setCid(v);
    if (existing || !db.clients[v]) return setHint(undefined);
    const sg = suggestForClient(db, v);
    const any = apply(sg, ['mode', 'ageGroup', 'duration', 'fee', 'time']);
    setHint(any && sg?.duration ? 'Bilgiler bu danışanın son seansından önerildi.' : undefined);
  };

  const pickMode = (m: SessionMode) => {
    setMode(m);
    touch('mode');
    if (existing || !db.clients[cid] || m === mode) return;
    if (apply(suggestForMode(db, m, cid), ['duration', 'fee'])) setHint(`Süre ve ücret, bu danışanın son ${MODE_LABEL[m].toLocaleLowerCase('tr')} seansından önerildi.`);
  };

  const save = () => {
    let clientId = cid;
    if (cid === '__new') {
      if (!newName.trim()) return alert('Danışan adını yazın.');
      clientId = st.saveClient({ name: newName.trim(), fee: parseMoney(fee) }).id;
    }
    if (!day || !hm) return alert('Tarih ve saat seçin.');
    if (repeat && !existing) {
      st.createSeries({
        clientId,
        startDate: day,
        time: hm,
        duration: dur,
        fee: parseMoney(fee),
        ...(interval === 'M' ? { intervalWeeks: 4, freq: 'monthly' as const } : { intervalWeeks: parseInt(interval) }),
        endDate: endMode === 'date' ? endDate : undefined,
        mode,
        roomFee: room,
        ageGroup,
      });
    } else {
      const saved = st.saveSession({ id, clientId, start, duration: dur, fee: parseMoney(fee), status, charge, mode, roomFee: room, ageGroup, notes: notes.trim() || undefined });
      if (status === 'done' && existing?.status !== 'done') return forms.sessionDone(saved.id);
    }
    onClose();
  };

  const [askDelete, setAskDelete] = useState(false);
  const remove = () => {
    if (series && existing?.status === 'planned') return setAskDelete(true);
    if (confirm('Seans silinsin mi?')) {
      st.deleteSession(id!);
      onClose();
    }
  };

  const remind = () => {
    if (!client?.phone) return;
    const p = waPhone(client.phone);
    if (!p) return alert('Telefon numarası geçersiz.');
    const text = `Merhaba ${client.name.split(' ')[0]}, ${formatDayLong(parseLocal(start))} saat ${hm} seansımızı hatırlatmak isterim.${mode === 'online' ? ' (Online)' : ''}`;
    window.open(`https://wa.me/${p}?text=${encodeURIComponent(text)}`, '_blank');
  };

  const toCalendar = () => {
    if (!existing) return;
    shareOrDownload(`seans-${existing.start.slice(0, 10)}.ics`, buildICS(db, [existing]), 'text/calendar');
  };

  return (
    <Sheet
      title={existing ? 'Seans' : 'Yeni seans'}
      onClose={onClose}
      footer={
        askDelete && existing ? (
          <div className="stack">
            <p className="small">Bu seans tekrarlayan bir serinin parçası. Ne silinsin?</p>
            <button
              className="btn danger"
              onClick={() => {
                st.deleteSession(existing.id, 'one');
                onClose();
              }}
            >
              Sadece bu seans
            </button>
            <button
              className="btn danger-ghost"
              onClick={() => {
                st.deleteSession(existing.id, 'following');
                onClose();
              }}
            >
              Bu ve sonraki tüm seanslar (seriyi bitir)
            </button>
            <button className="btn ghost" onClick={() => setAskDelete(false)}>
              Vazgeç
            </button>
          </div>
        ) : (
          <>
            {existing && (
              <button className="btn danger-ghost" onClick={remove}>
                Sil
              </button>
            )}
            <button className="btn primary grow" onClick={save}>
              Kaydet
            </button>
          </>
        )
      }
    >
      <Field label="Danışan">
        <select value={cid} onChange={(e) => pickClient(e.target.value)}>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          {existing && !clients.find((c) => c.id === existing.clientId) && db.clients[existing.clientId] && (
            <option value={existing.clientId}>{db.clients[existing.clientId].name} (arşiv)</option>
          )}
          <option value="__new">+ Yeni danışan…</option>
        </select>
      </Field>
      {cid === '__new' && (
        <Field label="Yeni danışanın adı soyadı">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus />
        </Field>
      )}
      <div className="row2">
        <Field label="Tarih">
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </Field>
        <Field label="Saat">
          <input
            type="time"
            value={hm}
            step={300}
            onChange={(e) => {
              setHm(e.target.value);
              touch('time');
            }}
          />
        </Field>
      </div>
      {clash.length > 0 && (
        <div className="warn">
          <Icon name="alert" size={18} /> Bu saatte başka seans var: {clash.map((c) => `${db.clients[c.clientId]?.name ?? '?'} ${c.start.slice(11)}`).join(', ')}
        </div>
      )}
      <div className="row2">
        <Field label="Süre (dk)">
          <input
            type="number"
            inputMode="numeric"
            value={duration}
            onChange={(e) => {
              setDuration(e.target.value);
              touch('duration');
            }}
          />
        </Field>
        <Field label="Ücret (₺)">
          <input
            inputMode="decimal"
            value={fee}
            onChange={(e) => {
              setFee(e.target.value);
              touch('fee');
            }}
          />
        </Field>
      </div>
      <Field label="Seans tipi" group>
        <Segmented value={mode} onChange={pickMode} options={[['yuzyuze', MODE_LABEL.yuzyuze], ['online', MODE_LABEL.online]]} />
      </Field>
      {mode === 'yuzyuze' && (
        <>
          <Field label="Oda kirası (₺)">
            <input inputMode="decimal" value={roomFee} placeholder="0" onChange={(e) => setRoomFee(e.target.value)} />
          </Field>
          <p className="muted small room-net">
            {room ? (
              <>
                Bu seanstan kazanç: <strong>{money(parseMoney(fee) - room)}</strong> ({money(parseMoney(fee))} − {money(room)} oda)
              </>
            ) : (
              'Oda kirası danışanın borcuna eklenmez; aylık kazançtan düşülür.'
            )}
          </p>
        </>
      )}
      <Field label="Yaş grubu" group>
        <Segmented<AgeGroup | ''>
          value={ageGroup ?? ''}
          onChange={(v) => {
            // seçili olana tekrar dokunulursa seçim kalkar
            setAgeGroup(v === '' || v === ageGroup ? undefined : v);
            touch('ageGroup');
          }}
          options={(['cocuk', 'ergen', 'yetiskin'] as AgeGroup[]).map((a) => [a, AGE_LABEL[a]])}
        />
      </Field>
      {hint && <p className="muted small suggest-hint">✨ {hint}</p>}

      {!existing && (
        <label className="check">
          <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
          <span>
            <Icon name="repeat" size={18} /> Düzenli tekrarla
          </span>
        </label>
      )}

      {repeat && !existing ? (
        <div className="box">
          <Field label="Sıklık" group>
            <Segmented value={interval} onChange={setInterval} options={[['1', 'Her hafta'], ['2', '2 haftada'], ['4', '4 haftada'], ['M', 'Her ay']]} />
          </Field>
          {day && (
            <p className="muted small">
              <Icon name="repeat" size={14} /> {seriesLabel({ freq: interval === 'M' ? 'monthly' : undefined, intervalWeeks: interval === 'M' ? 4 : parseInt(interval), startDate: day })}
              {interval === 'M' ? '' : `, ${DAY_NAMES[parseLocal(day).getDay()]}`} saat {hm}
              {interval === 'M' && parseLocal(day).getDate() > 28 ? ' (bu gün olmayan aylarda ayın son günü)' : ''}
            </p>
          )}
          <Field label="Bitiş" group>
            <Segmented value={endMode} onChange={setEndMode} options={[['none', 'Süresiz'], ['date', 'Tarihe kadar']]} />
          </Field>
          {endMode === 'date' && (
            <Field label="Son seans tarihi">
              <input type="date" value={endDate} min={day} onChange={(e) => setEndDate(e.target.value)} />
            </Field>
          )}
          <p className="muted small">Süresiz seriler için seanslar 12 hafta ilerisine kadar otomatik eklenir ve takvim ilerledikçe yenilenir.</p>
        </div>
      ) : (
        <>
          <Field label="Durum" group>
            <Segmented
              value={status}
              onChange={(v) => {
                setStatus(v);
                if (v === 'noshow') setCharge(true);
                if (v === 'cancelled') setCharge(false);
              }}
              options={(['planned', 'done', 'noshow', 'cancelled'] as SessionStatus[]).map((s) => [s, STATUS_LABEL[s]])}
            />
          </Field>
          {(status === 'noshow' || status === 'cancelled') && (
            <label className="check">
              <input type="checkbox" checked={charge} onChange={(e) => setCharge(e.target.checked)} />
              <span>Ücret yine de alınacak (borca yazılsın)</span>
            </label>
          )}
          <Field label="Seans notu (sadece sizde; senkronda şifrelenir)">
            <textarea rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Görüşülen konular, ödevler, bir sonraki seans için notlar…" />
          </Field>
        </>
      )}

      {series && (
        <p className="muted small">
          <Icon name="repeat" size={14} /> Tekrarlayan seri: {seriesLabel(series).toLocaleLowerCase('tr')}
          {series.endDate ? `, ${series.endDate} tarihine kadar` : ', süresiz'}. Buradaki değişiklik sadece bu seansı etkiler.
        </p>
      )}

      {existing && (
        <div className="actions-row">
          {client?.phone && (
            <button className="btn ghost" onClick={remind}>
              <Icon name="message" size={18} /> WhatsApp hatırlat
            </button>
          )}
          <button className="btn ghost" onClick={toCalendar}>
            <Icon name="calendar" size={18} /> Takvime ekle
          </button>
        </div>
      )}
    </Sheet>
  );
}

// ======================= DANIŞAN =======================
function ClientForm({ id, onClose }: { id?: ID; onClose: () => void }) {
  const st = useStore();
  const existing = id ? st.db.clients[id] : undefined;
  const [name, setName] = useState(existing?.name ?? '');
  const [phone, setPhone] = useState(existing?.phone ?? '');
  const [fee, setFee] = useState(moneyStr(existing?.fee ?? st.db.settings.defaultFee));
  const [pastDebt, setPastDebt] = useState(moneyStr(existing?.pastDebt));
  const [pastDebtNote, setPastDebtNote] = useState(existing?.pastDebtNote ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [archived, setArchived] = useState(!!existing?.archived);

  const save = () => {
    if (!name.trim()) return alert('Ad soyad gerekli.');
    const c = st.saveClient({
      id,
      name: name.trim(),
      phone: phone.trim() || undefined,
      fee: parseMoney(fee),
      pastDebt: parseMoney(pastDebt) || undefined,
      pastDebtNote: parseMoney(pastDebt) ? pastDebtNote.trim() || undefined : undefined,
      notes: notes.trim() || undefined,
      archived,
    });
    onClose();
    if (!existing) location.hash = `#/danisan/${c.id}`;
  };

  const remove = () => {
    if (!existing) return;
    const n = Object.values(st.db.sessions).filter((s) => s.clientId === id).length;
    if (!confirm(`${existing.name} ve ona ait ${n} seans ile tüm ödeme kayıtları kalıcı olarak silinecek. Emin misiniz?\n\n(Silmek yerine “Arşivle” seçeneğini kullanabilirsiniz.)`)) return;
    st.deleteClient(existing.id);
    onClose();
    location.hash = '#/danisanlar';
  };

  return (
    <Sheet
      title={existing ? 'Danışanı düzenle' : 'Yeni danışan'}
      onClose={onClose}
      footer={
        <>
          {existing && (
            <button className="btn danger-ghost" onClick={remove}>
              Sil
            </button>
          )}
          <button className="btn primary grow" onClick={save}>
            Kaydet
          </button>
        </>
      }
    >
      <Field label="Ad soyad">
        <input value={name} onChange={(e) => setName(e.target.value)} autoFocus={!existing} autoComplete="off" />
      </Field>
      <Field label="Telefon">
        <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="05xx xxx xx xx" />
      </Field>
      <Field label="Seans ücreti (₺)">
        <input inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} />
      </Field>
      <Field label="Geçmişten kalan borç (₺)" hint="Uygulamayı kullanmaya başlamadan önceki seanslardan kalan, henüz ödenmemiş tutar. Yoksa boş bırakın.">
        <input inputMode="decimal" value={pastDebt} onChange={(e) => setPastDebt(e.target.value)} placeholder="0" />
      </Field>
      {parseMoney(pastDebt) > 0 && (
        <Field label="Borç açıklaması">
          <input value={pastDebtNote} onChange={(e) => setPastDebtNote(e.target.value)} placeholder="ör. Ekim–Kasım 2026, 3 seans" />
        </Field>
      )}
      <Field label="Notlar (sadece sizde; senkronda şifrelenir)">
        <textarea rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Başvuru nedeni, önemli bilgiler, iletişim tercihleri…" />
      </Field>
      {existing && (
        <label className="check">
          <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} />
          <span>Arşivle (danışmanlık sona erdi, listede gizlensin)</span>
        </label>
      )}
    </Sheet>
  );
}

// ======================= ÖDEME =======================
function PaymentForm({ id, clientId, onClose }: { id?: ID; clientId?: ID; onClose: () => void }) {
  const st = useStore();
  const { db } = st;
  const existing = id ? db.payments[id] : undefined;
  const clients = activeClients(db);
  const [cid, setCid] = useState(existing?.clientId ?? clientId ?? clients[0]?.id ?? '');
  const suggest = (c: string) => {
    const b = c ? clientLedger(db, c).balance : 0;
    return b > 0 ? b : db.clients[c]?.fee ?? 0;
  };
  const [amount, setAmount] = useState(moneyStr(existing?.amount ?? suggest(cid)));
  const [date, setDate] = useState(existing?.date ?? todayKey());
  const [method, setMethod] = useState<PaymentMethod>(existing?.method ?? 'havale');
  const [note, setNote] = useState(existing?.note ?? '');
  const balance = cid ? clientLedger(db, cid).balance : 0;

  const save = () => {
    if (!cid) return alert('Danışan seçin.');
    const a = parseMoney(amount);
    if (a <= 0) return alert('Tutar girin.');
    st.savePayment({ id, clientId: cid, amount: a, date, method, note: note.trim() || undefined });
    onClose();
  };

  if (!clients.length && !existing)
    return (
      <Sheet title="Ödeme al" onClose={onClose}>
        <p>Önce bir danışan ekleyin.</p>
      </Sheet>
    );

  return (
    <Sheet
      title={existing ? 'Ödeme' : 'Ödeme al'}
      onClose={onClose}
      footer={
        <>
          {existing && (
            <button
              className="btn danger-ghost"
              onClick={() => {
                if (confirm('Ödeme kaydı silinsin mi?')) {
                  st.deletePayment(existing.id);
                  onClose();
                }
              }}
            >
              Sil
            </button>
          )}
          <button className="btn primary grow" onClick={save}>
            Kaydet
          </button>
        </>
      }
    >
      <Field label="Danışan">
        <select
          value={cid}
          onChange={(e) => {
            setCid(e.target.value);
            if (!existing) setAmount(moneyStr(suggest(e.target.value)));
          }}
        >
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          {existing && !clients.find((c) => c.id === existing.clientId) && db.clients[existing.clientId] && (
            <option value={existing.clientId}>{db.clients[existing.clientId].name} (arşiv)</option>
          )}
        </select>
      </Field>
      {cid && (
        <p className={`muted small ${balance > 0 ? 'text-danger' : ''}`}>
          {balance > 0 ? `Güncel borç: ${money(balance)}` : balance < 0 ? `Avans (fazla ödeme): ${money(-balance)}` : 'Borcu yok.'}
        </p>
      )}
      <div className="row2">
        <Field label="Tutar (₺)">
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Tarih">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      <Field label="Ödeme şekli" group>
        <Segmented value={method} onChange={setMethod} options={[['havale', 'Havale/EFT'], ['nakit', 'Nakit'], ['kart', 'Kart'], ['diger', 'Diğer']]} />
      </Field>
      <Field label="Not">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="İsteğe bağlı" />
      </Field>
      <p className="muted small">Ödemeler, danışanın en eski ödenmemiş seansından başlayarak otomatik olarak seanslara dağıtılır.</p>
    </Sheet>
  );
}

// ======================= SIRADAKİ SEANS =======================
/** Danışanın zaten planlı bir sonraki seansı varsa hiçbir şey göstermez */
function NextSessionGate({ sessionId, onClose, openSession }: { sessionId: ID; onClose: () => void; openSession: Forms['openSession'] }) {
  const { db } = useStore();
  const s = db.sessions[sessionId];
  // Pencere açıkken oluşturulan seans yüzünden kapanmasın diye ilk durumu sabitle
  const [show] = useState(() => !!s && !!db.clients[s.clientId] && !upcomingSession(db, s.clientId));
  useEffect(() => {
    if (!show) onClose();
  }, [show, onClose]);
  if (!show || !s) return null;
  return <NextSessionForm sessionId={sessionId} variant="done" onClose={onClose} openSession={openSession} />;
}

type NextFreq = '1' | '2' | 'M';

function NextSessionForm({
  sessionId,
  variant,
  onClose,
  openSession,
}: {
  sessionId: ID;
  variant: 'done' | 'plan';
  onClose: () => void;
  openSession: Forms['openSession'];
}) {
  const st = useStore();
  const { db } = st;
  const done = db.sessions[sessionId]!;
  const client = db.clients[done.clientId]!;
  // Danışanın alışkın olduğu aralık: haftalık, 2 haftalık ya da aylık (son seansların aralığından)
  const usual = usualIntervalWeeks(db, done.clientId);
  const weeklyFreq: NextFreq = usual === 2 ? '2' : '1';
  const [freq, setFreq] = useState<NextFreq>(usual >= 4 ? 'M' : weeklyFreq);
  // Zamanında ise son seanstan 1/2 hafta ya da 1 ay sonrası; seans çoktan geçmişse son seansın gününe denk gelen en yakın tarih ve sonraki haftalar
  const doneDay = parseLocal(done.start.slice(0, 10));
  const onTime = nextDate(done.start, 1) === toDateKey(addDays(doneDay, 7));
  const nearest = nextDate(done.start, 1);
  const month = nextMonthDate(done.start);
  const options: { label: string; date: string; freq?: NextFreq }[] = onTime
    ? [
        { label: '1 hafta sonra', date: nextDate(done.start, 1), freq: '1' },
        { label: '2 hafta sonra', date: nextDate(done.start, 2), freq: '2' },
        { label: '1 ay sonra', date: month, freq: 'M' },
      ]
    : [
        { label: 'En yakın', date: nearest },
        { label: '+1 hafta', date: toDateKey(addDays(parseLocal(nearest), 7)) },
        { label: '+2 hafta', date: toDateKey(addDays(parseLocal(nearest), 14)) },
        { label: '1 ay sonra', date: month, freq: 'M' },
      ];
  const [day, setDay] = useState(() => (usual >= 4 ? month : onTime ? nextDate(done.start, usual) : nearest));
  const [hm, setHm] = useState(done.start.slice(11, 16));
  const [repeat, setRepeat] = useState(false);
  const [toCal, setToCal] = useState(st.local.addToCalendar ?? true);
  const sg = suggestForClient(db, done.clientId);
  const fee = sg?.fee ?? done.fee;
  const nextRoom = (done.mode ?? 'yuzyuze') === 'yuzyuze' ? (lastRoomFee(db) ?? done.roomFee) : undefined;
  const start = `${day}T${hm}`;
  const clash = conflicts(db, start, done.duration).filter((x) => x.status !== 'cancelled');

  const pick = (o: (typeof options)[number]) => {
    setFreq(o.freq ?? (freq === 'M' ? weeklyFreq : freq));
    setDay(o.date);
  };

  const create = () => {
    if (!day || !hm) return alert('Tarih ve saat seçin.');
    const base = { clientId: done.clientId, duration: done.duration, fee, mode: done.mode, roomFee: nextRoom, ageGroup: done.ageGroup };
    if (toCal !== (st.local.addToCalendar ?? true)) st.updateLocal({ addToCalendar: toCal });
    // Planlanınca planlama ertelemesi kalksın
    if (client.planSnoozeUntil) st.saveClient({ ...client, planSnoozeUntil: undefined });
    if (repeat) {
      const every = freq === 'M' ? { intervalWeeks: 4, freq: 'monthly' as const } : { intervalWeeks: parseInt(freq) };
      const series = st.createSeries({ ...base, startDate: day, time: hm, ...every });
      if (toCal) shareOrDownload(`seans-serisi-${day}.ics`, buildSeriesICS(db, series), 'text/calendar');
    } else {
      const created = st.saveSession({ ...base, start, status: 'planned' });
      if (toCal) shareOrDownload(`seans-${day}.ics`, buildICS(db, [created]), 'text/calendar');
    }
    onClose();
  };

  return (
    <Sheet
      title="Sıradaki seans"
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Şimdilik değil
          </button>
          <button className="btn primary grow" onClick={create}>
            {repeat ? 'Seriyi oluştur' : 'Seansı oluştur'}
          </button>
        </>
      }
    >
      <div className={`done-banner ${variant === 'plan' ? 'plan' : ''}`}>
        <Icon name={variant === 'done' ? 'check' : 'phone'} size={20} />
        <span>
          {variant === 'done' ? (
            <>
              <strong>{client.name}</strong> ile seans tamamlandı. Sıradaki seans belli mi?
            </>
          ) : (
            <>
              <strong>{client.name}</strong> • son seans {formatDayShort(parseLocal(done.start))} ({STATUS_LABEL[done.status].toLocaleLowerCase('tr')})
            </>
          )}
        </span>
      </div>
      <div className={`next-options ${options.length === 4 ? 'four' : ''}`}>
        {options.map((o) => (
          <button key={o.label} type="button" className={day === o.date ? 'on' : ''} onClick={() => pick(o)}>
            <strong>{o.label}</strong>
            <span>
              {formatDayShort(parseLocal(o.date))} {hm}
            </span>
          </button>
        ))}
      </div>
      <div className="row2">
        <Field label="Tarih">
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </Field>
        <Field label="Saat">
          <input type="time" value={hm} step={300} onChange={(e) => setHm(e.target.value)} />
        </Field>
      </div>
      {clash.length > 0 && (
        <div className="warn">
          <Icon name="alert" size={18} /> Bu saatte başka seans var: {clash.map((c) => `${db.clients[c.clientId]?.name ?? '?'} ${c.start.slice(11)}`).join(', ')}
        </div>
      )}
      <p className="muted small">
        {MODE_LABEL[done.mode ?? 'yuzyuze']}
        {done.ageGroup ? ` • ${AGE_LABEL[done.ageGroup]}` : ''} • {done.duration} dk • {money(fee)}
        {nextRoom ? ` • oda ${money(nextRoom)}` : ''}
      </p>
      <label className="check">
        <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
        <span>
          <Icon name="repeat" size={18} /> Bundan sonra{' '}
          {freq === 'M' && day ? `her ayın ${dayOfMonthLoc(parseLocal(day).getDate())}` : freq === '1' ? 'her hafta' : '2 haftada bir'} bu saatte tekrarla
        </span>
      </label>
      <label className="check">
        <input type="checkbox" checked={toCal} onChange={(e) => setToCal(e.target.checked)} />
        <span>
          <Icon name="calendar" size={18} /> iPhone Takvimi’ne de ekle
        </span>
      </label>
      <button
        className="link small"
        onClick={() => {
          onClose();
          openSession({ clientId: done.clientId, date: day, time: hm });
        }}
      >
        Diğer ayrıntıları değiştirerek planla…
      </button>
    </Sheet>
  );
}
