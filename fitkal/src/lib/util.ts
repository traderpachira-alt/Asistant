export function uid(): string {
  const b = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(b, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 16);
}

/** "72,5" ya da "72.5" gibi girişleri sayıya çevirir; boşsa undefined */
export function parseNum(s: string): number | undefined {
  const t = s.trim().replace(/\s/g, '');
  if (!t) return undefined;
  // Türkçe biçim: virgül ondalık, nokta binlik ("7.450" = yedi bin dört yüz elli, "68,4")
  const norm = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t;
  const n = parseFloat(norm);
  return Number.isFinite(n) ? n : undefined;
}

const nf = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });
/** 1.234,5 biçiminde sayı */
export const num = (n: number) => nf.format(n);

export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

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
