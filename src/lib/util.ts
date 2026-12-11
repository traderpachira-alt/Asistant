export function uid(): string {
  const b = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(b, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 16);
}

const tl = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 2, minimumFractionDigits: 0 });
export const money = (n: number) => tl.format(Math.round(n * 100) / 100);

/** "1.250,50" gibi girişleri sayıya çevirir */
export function parseMoney(s: string): number {
  const cleaned = s.replace(/[^\d,.-]/g, '');
  // Türkçe biçim: nokta binlik, virgül ondalık ("1.200" = bin iki yüz, "1.200,50")
  let normalized: string;
  if (cleaned.includes(',')) normalized = cleaned.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) normalized = cleaned.replace(/\./g, '');
  else normalized = cleaned;
  const n = parseFloat(normalized);
  return Number.isFinite(n) ? n : 0;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0]!.toLocaleUpperCase('tr-TR') + '.')
    .join('');
}

/** Telefonu WhatsApp için uluslararası biçime çevirir (Türkiye varsayılan) */
export function waPhone(phone: string): string | null {
  let d = phone.replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '90' + d.slice(1);
  else if (d.length === 10 && d.startsWith('5')) d = '90' + d;
  return d.length >= 10 ? d : null;
}

export const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export function sortBy<T>(arr: T[], key: (t: T) => string | number, desc = false): T[] {
  return [...arr].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    const r = ka < kb ? -1 : ka > kb ? 1 : 0;
    return desc ? -r : r;
  });
}

/** Dosyayı paylaş (iOS) ya da indir */
export async function shareOrDownload(filename: string, content: string | Blob, mime: string) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const file = new File([blob], filename, { type: mime });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (isIOS() && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
