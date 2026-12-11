import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { Icon } from '../ui';

export function PinPad({
  title,
  subtitle,
  onSubmit,
  error,
  autoLength,
}: {
  title: string;
  subtitle?: string;
  onSubmit: (pin: string) => void;
  error?: string;
  /** Bu uzunluğa ulaşınca otomatik gönder */
  autoLength?: number;
}) {
  const [pin, setPin] = useState('');

  useEffect(() => {
    if (autoLength && pin.length === autoLength) {
      onSubmit(pin);
      setPin('');
    }
  }, [pin, autoLength, onSubmit]);
  const press = (d: string) => setPin((p) => (p.length < (autoLength ?? 6) ? p + d : p));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') setPin((p) => p.slice(0, -1));
      else if (e.key === 'Enter' && pin.length >= 4) {
        onSubmit(pin);
        setPin('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pin, onSubmit]);

  useEffect(() => {
    if (error) setPin('');
  }, [error]);

  return (
    <div className="pin">
      <Icon name="lock" size={34} />
      <h2>{title}</h2>
      {subtitle && <p className="muted small">{subtitle}</p>}
      <div className="pin-dots">
        {Array.from({ length: autoLength ?? 6 }, (_, i) => (
          <i key={i} className={i < pin.length ? 'on' : ''} />
        ))}
      </div>
      <p className="pin-error">{error ?? ''}</p>
      <div className="pin-pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} onClick={() => press(d)}>
            {d}
          </button>
        ))}
        <button className="txt" onClick={() => setPin((p) => p.slice(0, -1))}>
          Sil
        </button>
        <button onClick={() => press('0')}>0</button>
        <button
          className="txt"
          disabled={pin.length < 4}
          onClick={() => {
            onSubmit(pin);
            setPin('');
          }}
        >
          Tamam
        </button>
      </div>
    </div>
  );
}

export function LockScreen() {
  const { unlock, wipeDevice, local } = useStore();
  const [error, setError] = useState<string>();
  const [tries, setTries] = useState(0);
  const [waitUntil, setWaitUntil] = useState(0);
  const [, force] = useState(0);

  useEffect(() => {
    if (waitUntil <= Date.now()) return;
    const t = setInterval(() => force((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [waitUntil]);

  const waiting = waitUntil > Date.now();

  const submit = async (pin: string) => {
    if (waitUntil > Date.now()) return;
    const ok = await unlock(pin);
    if (ok) return;
    const n = tries + 1;
    setTries(n);
    if (n % 5 === 0) {
      setWaitUntil(Date.now() + 30000 * (n / 5));
      setError(`Çok fazla deneme. ${30 * (n / 5)} sn bekleyin.`);
    } else setError('PIN hatalı');
  };

  const forgot = () => {
    const msg = local.sync
      ? 'PIN’i unuttuysanız bu cihazdaki veriler silinir. Senkron açık olduğu için verileriniz Gist’te şifreli olarak duruyor; GitHub token ve senkron parolanızla geri yükleyebilirsiniz.\n\nBu cihazdaki veriler silinsin mi?'
      : 'DİKKAT: Senkron kurulu değil. PIN sıfırlanırsa bu cihazdaki TÜM veriler kalıcı olarak silinir ve geri alınamaz.\n\nYine de silinsin mi?';
    if (confirm(msg) && confirm('Son onay: veriler silinecek.')) wipeDevice();
  };

  return (
    <div className="lock-screen">
      <PinPad title="Asistan kilitli" subtitle={waiting ? `${Math.ceil((waitUntil - Date.now()) / 1000)} sn bekleyin` : 'PIN kodunuzu girin'} onSubmit={submit} error={error} autoLength={local.pin?.len} />
      <button className="link small" onClick={forgot}>
        PIN’i unuttum
      </button>
    </div>
  );
}
