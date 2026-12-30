# Asistan

Psikolojik danışmanlar için seans planlama, danışan takibi ve ödeme takibi uygulaması.
Mobil öncelikli bir web uygulamasıdır (PWA). iPhone'da App Store gerekmeden **ana ekrana eklenerek** gerçek bir uygulama gibi çalışır.

## Özellikler

- **Danışanlar:** telefon, seans ücreti, özel notlar, arşivleme, tek dokunuşla arama ve WhatsApp
- **Takvim:** aylık görünüm, gün listesi, çakışma uyarısı
- **Tekrarlayan seanslar:** haftalık, 2 haftalık, 4 haftalık ya da **her ay aynı gün** (ör. her ayın 15'i; 29–31 kısa aylarda ayın son günü); süresiz veya bir tarihe kadar; tek seansı ya da seriyi silme/bitirme
- **Seans durumu:** planlandı / yapıldı / gelmedi / iptal. Gelmeyen ya da iptal edilen seansın ücreti isteğe göre borca yazılır
- **Seans tipi ve yaş grubu:** Yüz yüze / Online ve Çocuk / Ergen / Yetişkin
- **Akıllı öneri:** yeni seansta danışanın son seansındaki tip, yaş grubu, süre, ücret ve saat otomatik önerilir
- **Sıradaki seans:** seans "Yapıldı" olarak işaretlenince, planlı seansı olmayan danışan için 1 hafta / 2 hafta / 1 ay sonrasını öneren pencere açılır (ayda bir gelen danışanda "1 ay sonra" seçili gelir); tek seans ya da tekrarlayan seri olarak oluşturulur
- **Haftalık planlama:** seçilen gün ve saatte (varsayılan Salı 09:00) iPhone Takvimi'nden tekrarlayan hatırlatma; o gün Özet ekranında sıradaki seansı planlanmamış danışanlar Ara / WhatsApp / Planla / Ertele (1 hafta, 2 hafta, 1 ay) düğmeleriyle en üstte listelenir. Planlanan seans tek dokunuşla takvime de eklenir
- **Geçmişten kalan borç:** uygulama öncesinden devreden borç danışan kartına girilir; ödemeler önce bu borcu kapatır
- **Seans notları**
- **Ödeme takibi:** ödemeler en eski borçlu seanstan başlayarak otomatik dağıtılır. Seans başına ödendi / kısmi / ödenmedi durumu, danışan bazında borç ya da avans, aylık tahsilat ve hak ediş özeti
- **Oda kirası:** yüz yüze seanslarda oda kirası ayrıca girilir; en son girilen tutar yeni seanslarda hazır gelir. Danışanın borcuna eklenmez; aylık özette oda kirası ve net kazanç (hak edilen − oda kirası) gösterilir. Yapılan ve gelinmeyen seansların oda kirası sayılır
- **Gözden kaçmasın:** saati geçip durumu işaretlenmemiş seanslar ve ödeme bekleyenler ana sayfada ve sekme simgesinde gösterilir
- **Hatırlatmalar:** seanslar `.ics` dosyasıyla iPhone Takvimi'ne aktarılır, hatırlatma bildirimini iPhone Takvimi gösterir. Danışana WhatsApp ile hazır hatırlatma mesajı gönderilebilir
- **Senkron:** veriler kullanıcının **gizli GitHub Gist**'ine yedeklenir. Telefon ve bilgisayar aynı veriyi görür. Ayrı bir parola gerekmez: veri, bağlantı kodundan (GitHub token) türetilen anahtarla AES-256-GCM ile şifrelenir; Gist linkini ele geçiren biri içeriği okuyamaz
- **İnternetsiz çalışma:** bağlantı gelince otomatik eşitlenir
- **Yedek dosyası:** alma ve geri yükleme
- **Uygulama içi güncelleme:** yeni sürüm yayınlanınca "Yeni sürüm hazır → Güncelle" bandı çıkar; Ayarlar'da "Güncellemeleri denetle" düğmesi de var

## Veri ve gizlilik

| Nerede | Ne var | Nasıl |
|---|---|---|
| Cihaz (IndexedDB) | Tüm veriler | Sadece bu cihazda |
| GitHub Gist (gizli) | Tüm veriler | Şifreli: anahtar token'dan PBKDF2-SHA256 ile türetilir, AES-256-GCM |
| Bu depo / GitHub Pages | Sadece uygulama kodu | Danışan verisi **asla** burada olmaz |

Senkron, kayıt bazında birleştirme yapar: her kayıtta en son değiştirilen kazanır ve silmeler korunur. Böylece iki cihazda yapılan değişiklikler birbirini ezmez.

> ⚠️ İkinci cihazda yeni token oluşturmayın: ilk cihazda Ayarlar → "Bağlantı kodunu kopyala" ile aynı kodu kullanın. Farklı bir token ile Gist'teki veri açılamaz.

## Kurulum (bir kerelik)

1. Depoda **Settings → Pages → Build and deployment → Source** ayarını **GitHub Actions** yapın.
2. `main` dalına push edildiğinde `.github/workflows/deploy.yml` uygulamayı derleyip yayınlar. Actions sekmesinden elle de çalıştırılabilir.
3. Adres: `https://<kullanıcı-adı>.github.io/<depo-adı>/`

### iPhone'a kurma

1. Adresi **Safari** ile açın.
2. **Paylaş** düğmesine, ardından **Ana Ekrana Ekle**'ye dokunun.
3. Ana ekrandaki **Asistan** simgesinden açın. Tam ekran açılır ve internetsiz de çalışır.

### Senkronu açma

1. Bir GitHub hesabıyla [sadece `gist` yetkili bir token](https://github.com/settings/tokens/new?scopes=gist&description=Asistan) oluşturun.
2. Uygulamada **Ayarlar → Senkron** bölümüne token'ı (bağlantı kodu) yapıştırın.
3. Diğer cihazda, ilk cihazdan **"Bağlantı kodunu kopyala"** ile aldığınız aynı kodu girin. Veriler otomatik gelir.

## Geliştirme

```bash
npm install
npm run dev
npm run build
```

Kullanılan teknolojiler: React, TypeScript, Vite, vite-plugin-pwa ve idb-keyval. Sunucu gerekmez.
