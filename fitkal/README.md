# Fitkal

Spor ve günlük yaşam takibi. Asistan ile aynı altyapıda: iPhone'da Safari → Paylaş → **Ana Ekrana Ekle** ile uygulama gibi çalışır, internetsiz de açılır.

**Adres:** https://traderpachira-alt.github.io/Asistant/fitkal/

## Özellikler

- **Bugün:** haftalık antrenman hedefi (gün gün işaretli), su (bardak), uyku, adım, kilo, ruh hali, alışkanlık listesi ve günün notu. Ok tuşlarıyla geçmiş günler de doldurulabilir
- **Antrenman kaydı:** Yüzme, Fitness, Koşu, Yürüyüş, Bisiklet, Diğer
  - Yüzme: havuz (25/50 m), tur → mesafe otomatik hesaplanır, stil
  - Fitness: çalışılan bölgeler (karın, bacak, kalça, kol, göğüs, sırt, omuz, kardiyo, tüm vücut) ve hareketler (set × tekrar · kg). Hazır hareket listesi bölgeye göre önerilir; bir hareket eklenince geçen seferki değerleri gelir
  - "Son antrenmanı tekrarla" ile tek dokunuşta kopyalama
- **Bölgeler kartı:** hangi bölgenin ne zamandır çalışılmadığını gösterir ve sıradaki bölgeyi önerir
- **Gelişim:** haftalık antrenman, yüzme mesafesi, bölge dağılımı, kilo (hedef ve VKİ), uyku, su, adım grafikleri ve alışkanlık şeritleri. Grafiğe dokununca o günün değeri okunur; "Değerler" ile tablo olarak da görülür
- **Alışkanlıklar:** eklenir, sıralanır, gizlenir; üst üste yapılan günler 🔥 ile sayılır
- **Hatırlatmalar:** antrenman günleri ve akşam günlüğü iPhone Takvimi'ne tekrarlayan etkinlik olarak eklenir
- **Senkron:** Asistan ile aynı bağlantı kodu (GitHub token) kullanılabilir; Fitkal verisi Gist'te ayrı bir dosyada (`fitkal.enc.json`), token'dan türetilen anahtarla AES-256-GCM şifreli tutulur
- **Yedek dosyası**, uygulama içi **Güncelle** bandı

Sağlık uygulamasındaki (Apple Sağlık) adım ve uyku verilerine tarayıcı uygulamaları erişemez; bu değerler elle girilir.

## Geliştirme

```bash
npm run dev:fitkal
```

`npm run build` Asistan'ı `dist/`, Fitkal'ı `dist/fitkal/` içine derler; GitHub Actions ikisini birlikte yayınlar.

## Logo ve renkler

Logo, kuzey ışıkları önünde koşan, arkası parçacıklara dağılan bir kadın koşucudur. Figür, uygulama sahibinin lisansına sahip olduğu bir stok illüstrasyondan alınmıştır (yazısı çıkarıldı, renkleri koyu zemine göre ters çevrildi ve aurora tonlarıyla boyandı). Uygulama renkleri de aynı temadan gelir: gece mavisi, aurora turkuazı ve moru.
