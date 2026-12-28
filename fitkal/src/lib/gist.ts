import type { Envelope } from './crypto';

/** Asistan'ın dosyasından ayrıdır: aynı token ile iki uygulama kendi verisini tutar */
export const GIST_FILE = 'fitkal.enc.json';
const API = 'https://api.github.com';

export class GistError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

async function gh(token: string, path: string, init: RequestInit = {}) {
  let res: Response;
  try {
    res = await fetch(API + path, {
      ...init,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  } catch {
    throw new GistError('İnternet bağlantısı yok ya da GitHub’a ulaşılamadı.');
  }
  if (res.status === 401) throw new GistError('GitHub anahtarı (token) geçersiz ya da süresi dolmuş.', 401);
  if (res.status === 403 || res.status === 404) {
    if (path.startsWith('/gists/') && res.status === 404) throw new GistError('Gist bulunamadı.', 404);
    throw new GistError('GitHub erişimi reddedildi. Token’ın “gist” yetkisi olduğundan emin olun.', res.status);
  }
  if (!res.ok) throw new GistError(`GitHub hatası (${res.status}).`, res.status);
  return res.json();
}

interface GistFile {
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}
interface Gist {
  id: string;
  files: Record<string, GistFile | null>;
}

/** Kullanıcının gist’leri arasında uygulama dosyasını içereni bulur */
export async function findGist(token: string): Promise<string | null> {
  for (let page = 1; page <= 10; page++) {
    const list = (await gh(token, `/gists?per_page=100&page=${page}`)) as Gist[];
    const hit = list.find((g) => g.files && GIST_FILE in g.files);
    if (hit) return hit.id;
    if (list.length < 100) break;
  }
  return null;
}

export async function readGist(token: string, id: string): Promise<Envelope | null> {
  const g = (await gh(token, `/gists/${id}`)) as Gist;
  const f = g.files[GIST_FILE];
  if (!f) return null;
  let text = f.content ?? '';
  if (f.truncated && f.raw_url) {
    const r = await fetch(f.raw_url, { cache: 'no-store' });
    text = await r.text();
  }
  if (!text.trim()) return null;
  return JSON.parse(text) as Envelope;
}

export async function createGist(token: string, env: Envelope): Promise<string> {
  const g = (await gh(token, '/gists', {
    method: 'POST',
    body: JSON.stringify({
      description: 'Fitkal – şifreli veri (elle düzenlemeyin)',
      public: false,
      files: { [GIST_FILE]: { content: JSON.stringify(env) } },
    }),
  })) as Gist;
  return g.id;
}

export async function writeGist(token: string, id: string, env: Envelope): Promise<void> {
  await gh(token, `/gists/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ files: { [GIST_FILE]: { content: JSON.stringify(env) } } }),
  });
}
