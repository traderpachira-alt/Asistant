# Danışman Asistanı

Psikolojik danışmanlar için seans planlama, danışan takibi ve ödeme takibi uygulaması.
Mobil öncelikli bir web uygulamasıdır (PWA). iPhone'da App Store gerekmeden **ana ekrana eklenerek** gerçek bir uygulama gibi çalışır.

## Özellikler

- **Danışanlar:** iletişim bilgileri, seans ücreti, özel notlar, arşivleme, tek dokunuşla arama ve WhatsApp
- **Takvim:** aylık görünüm, gün listesi, çakışma uyarısı
- **Tekrarlayan seanslar:** haftalık, 2 haftalık ya da 4 haftalık; süresiz veya bir tarihe kadar; tek seansı ya da seriyi silme/bitirme
- **Seans durumu:** planlandı / yapıldı / gelmedi / iptal. Gelmeyen ya da iptal edilen seansın ücreti isteğe göre borca yazılır
- **Seans notları**
- **Ödeme takibi:** ödemeler en eski borçlu seanstan başlayarak otomatik dağıtılır. Seans başına ödendi / kısmi / ödenmedi durumu, danışan bazında borç ya da avans, aylık tahsilat ve hak ediş özeti
- **Gözden kaçmasın:** saati geçip durumu işaretlenmemiş seanslar ve ödeme bekleyenler ana sayfada ve sekme simgesinde gösterilir
- **Hatırlatmalar:** seanslar `.ics` dosyasıyla iPhone Takvimi'ne aktarılır, hatırlatma bildirimini iPhone Takvimi gösterir. Danışana WhatsApp ile hazır hatırlatma mesajı gönderilebilir
- **Güvenlik:** PIN kilidi ve uygulamadan çıkınca otomatik kilitlenme
- **Şifreli senkron:** veriler cihazda AES-256-GCM ile şifrelenip kullanıcının **gizli GitHub Gist**'ine yedeklenir. Telefon ve bilgisayar aynı veriyi görür. Parola cihazdan çıkmaz; GitHub dahil kimse içeriği okuyamaz
- **İnternetsiz çalışma:** bağlantı gelince otomatik eşitlenir
- **Şifreli yedek dosyası:** alma ve geri yükleme

## Veri ve gizlilik

| Nerede | Ne var | Nasıl |
|---|---|---|
| Cihaz (IndexedDB) | Tüm veriler | Cihazda tutulur, PIN ile korunur |
| GitHub Gist (gizli) | Tüm veriler | Şifreli: PBKDF2-SHA256 (310 bin tur) ve AES-256-GCM |
| Bu depo / GitHub Pages | Sadece uygulama kodu | Danışan verisi **asla** burada olmaz |

Senkron, kayıt bazında birleştirme yapar: her kayıtta en son değiştirilen kazanır ve silmeler korunur. Böylece iki cihazda yapılan değişiklikler birbirini ezmez.

> ⚠️ Senkron parolası unutulursa Gist'teki veri kurtarılamaz.

## Kurulum (bir kerelik)

1. Depoda **Settings → Pages → Build and deployment → Source** ayarını **GitHub Actions** yapın.
2. `main` dalına push edildiğinde `.github/workflows/deploy.yml` uygulamayı derleyip yayınlar. Actions sekmesinden elle de çalıştırılabilir.
3. Adres: `https://<kullanıcı-adı>.github.io/<depo-adı>/`

### iPhone'a kurma

1. Adresi **Safari** ile açın.
2. **Paylaş** düğmesine, ardından **Ana Ekrana Ekle**'ye dokunun.
3. Ana ekrandaki **Asistan** simgesinden açın. Tam ekran açılır ve internetsiz de çalışır.

### Senkronu açma

1. Bir GitHub hesabıyla [sadece `gist` yetkili bir token](https://github.com/settings/tokens/new?scopes=gist&description=Danisman%20Asistani) oluşturun.
2. Uygulamada **Ayarlar → Şifreli senkron** bölümüne token'ı ve bir parola girin.
3. Diğer cihazda da aynı token'ı ve aynı parolayı girin. Veriler otomatik gelir.

## Geliştirme

```bash
npm install
npm run dev
npm run build
```

Kullanılan teknolojiler: React, TypeScript, Vite, vite-plugin-pwa ve idb-keyval. Sunucu gerekmez.
