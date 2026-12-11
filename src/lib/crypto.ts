/**
 * Uçtan uca şifreleme: Parola -> PBKDF2(SHA-256) -> AES-256-GCM.
 * Parola hiçbir zaman cihazdan çıkmaz; Gist'e sadece şifreli metin gider.
 */

const enc = new TextEncoder();
const dec = new TextDecoder();
const ITERATIONS = 310_000;

export const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]!);
  return btoa(s);
};

export const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const keyCache = new Map<string, Promise<CryptoKey>>();

function deriveKey(passphrase: string, salt: string, iterations: number): Promise<CryptoKey> {
  const cacheKey = `${iterations}:${salt}:${passphrase}`;
  let p = keyCache.get(cacheKey);
  if (!p) {
    p = (async () => {
      const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt: unb64(salt), iterations, hash: 'SHA-256' },
        base,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt'],
      );
    })();
    keyCache.set(cacheKey, p);
  }
  return p;
}

export interface Envelope {
  app: 'danisman-asistan';
  v: 1;
  kdf: 'PBKDF2-SHA256';
  iter: number;
  salt: string;
  iv: string;
  ct: string;
}

export async function encryptJSON(data: unknown, passphrase: string, reuseSalt?: string): Promise<Envelope> {
  const salt = reuseSalt ?? b64(crypto.getRandomValues(new Uint8Array(16)));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, ITERATIONS);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(data)));
  return { app: 'danisman-asistan', v: 1, kdf: 'PBKDF2-SHA256', iter: ITERATIONS, salt, iv: b64(iv), ct: b64(ct) };
}

export class WrongPassphraseError extends Error {
  constructor() {
    super('Senkron parolası hatalı ya da veri bozuk.');
  }
}

export async function decryptJSON<T>(env: Envelope, passphrase: string): Promise<T> {
  if (env?.app !== 'danisman-asistan' || env.v !== 1) throw new Error('Tanınmayan veri biçimi.');
  const key = await deriveKey(passphrase, env.salt, env.iter);
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, key, unb64(env.ct));
    return JSON.parse(dec.decode(pt)) as T;
  } catch {
    throw new WrongPassphraseError();
  }
}

/** PIN için hash (yerel kilit) */
export async function hashPin(pin: string, salt?: string): Promise<{ salt: string; hash: string }> {
  const s = salt ?? b64(crypto.getRandomValues(new Uint8Array(16)));
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: unb64(s), iterations: 150_000, hash: 'SHA-256' }, base, 256);
  return { salt: s, hash: b64(bits) };
}
