// Eski (kendiliğinden güncellenen) sürümden "Güncelle" butonlu sürüme geçiş.
// Eski sürümde güncelle butonu olmadığı için yeni sürüm sonsuza kadar beklemede kalıyordu.
// Bu cihazda butonlu bir sürüm hiç çalışmadıysa (işaret yoksa) yeni sürüm beklemeden devreye girer.
// Sonraki güncellemeler normal şekilde kullanıcının "Güncelle" demesini bekler.
var ASISTAN_PROMPT_MARK = 'asistan-update-prompt-v1';
self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.has(ASISTAN_PROMPT_MARK).then(function (has) {
      if (!has) return self.skipWaiting();
    }),
  );
});
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.has(ASISTAN_PROMPT_MARK).then(function (has) {
      if (has) return;
      return caches.open(ASISTAN_PROMPT_MARK).then(function () {
        // Eski sayfa yeni service worker'a geçince kendini yeniler
        return self.clients.claim();
      });
    }),
  );
});
