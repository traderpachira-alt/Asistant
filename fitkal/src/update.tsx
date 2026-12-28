import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

interface Updater {
  /** Yeni sürüm indirildi, yüklenmeyi bekliyor */
  available: boolean;
  /** Yeni sürümü yükle ve uygulamayı yeniden aç */
  install(): void;
  /** Sunucuda yeni sürüm var mı diye bak. Yeni sürüm bulunduysa true. */
  check(): Promise<boolean>;
}

const Ctx = createContext<Updater>({ available: false, install: () => {}, check: async () => false });
export const useUpdater = () => useContext(Ctx);

export function UpdateProvider({ children }: { children: ReactNode }) {
  const reg = useRef<ServiceWorkerRegistration | undefined>(undefined);
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, r) {
      reg.current = r;
    },
  });

  const check = useCallback(async () => {
    const r = reg.current;
    if (!r || !navigator.onLine) return false;
    try {
      await r.update();
    } catch {
      return false;
    }
    // Yeni service worker kurulurken kısa bir süre bekle
    for (let i = 0; i < 20 && r.installing; i++) await new Promise((res) => setTimeout(res, 250));
    return !!r.waiting;
  }, []);

  // iPhone'da uygulama uzun süre açık kalabildiği için: öne gelince ve yarım saatte bir kontrol et
  useEffect(() => {
    const onVis = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVis);
    const t = window.setInterval(check, 30 * 60 * 1000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.clearInterval(t);
    };
  }, [check]);

  const [dismissed, setDismissed] = useState(false);
  const install = useCallback(() => {
    updateServiceWorker(true);
    // Sayfa service worker kontrolünde değilse otomatik yenileme gelmez: kendimiz yenileyelim
    window.setTimeout(() => location.reload(), 2500);
  }, [updateServiceWorker]);

  return (
    <Ctx.Provider value={{ available: needRefresh, install, check }}>
      {children}
      {needRefresh && !dismissed && (
        <div className="update-bar" role="status">
          <span>Yeni sürüm hazır 🎉</span>
          <button className="later" onClick={() => setDismissed(true)}>
            Sonra
          </button>
          <button className="btn small primary" onClick={install}>
            Güncelle
          </button>
        </div>
      )}
    </Ctx.Provider>
  );
}
