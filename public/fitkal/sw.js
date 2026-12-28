// Fitkal ayrı bir repoya taşındı (https://traderpachira-alt.github.io/Fitkal/).
// Bu adreste kayıtlı kalmış eski Fitkal service worker'ının yerine geçer:
// eski önbelleği siler, kendini kaldırır ve açık sayfaları yeni adrese yönlendirir.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.includes('/Asistant/fitkal/')).map((n) => caches.delete(n)));
      // Önbellekten açılmış eski sayfaları da devral, sonra yeni adrese gönder
      await self.clients.claim();
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      await Promise.all(clients.map((c) => c.navigate('/Fitkal/').catch(() => {})));
      await self.registration.unregister();
    })(),
  );
});
