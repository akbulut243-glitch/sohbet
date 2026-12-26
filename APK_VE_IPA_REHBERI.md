# Android `.apk` ve iOS `.ipa` Oluşturma ve Telefona Kurma Rehberi

Windows bilgisayarlarda Apple **Xcode** çalışmadığı için `.ipa` dosyası yerel olarak derlenemez; ancak bu klasöre eklenen **otomatik GitHub Actions sistemi** sayesinde **Mac bilgisayara, Android Studio'ya veya ücretli Apple geliştirici hesabına gerek kalmadan** ücretsiz olarak hem **`Sohbet-Android.apk`** hem de **`Sohbet-iOS.ipa`** dosyalarını otomatik üretebilirsin!

---

## Adım 1: Canlı Sunucunu Yayına Al (Önce Bunu Yap)
APK ve IPA dosyalarının dünyanın her yerinden mesajlaşma ve görüntülü arama yapabilmesi için önce sunucunun bir HTTPS adresi olmalı:
1. `sohbet-mobil` klasörünü yeni bir GitHub deposuna yükle (ör. `sohbet-mobil`).
2. https://render.com üzerinden bu depoyu **Web Service** olarak ücretsiz yayınla (`ADMIN_USERNAME=hakanakbulut` ekle).
3. Sana verilen canlı adresi kopyala (örnek: `https://sohbet-mobil-xxxx.onrender.com`).

---

## Adım 2: Tek Tıkla `Sohbet-Android.apk` ve `Sohbet-iOS.ipa` Üret

GitHub depona dosyaları (`.github/workflows/build-mobile.yml` dahil!) yüklediğinde:

1. GitHub deponda üst menüden **Actions** sekmesine tıkla.
2. Sol menüden **Android APK ve iOS IPA Derle** seçeneğine tıkla.
3. Sağ üstteki **Run workflow** butonuna tıkla.
4. Açılan **Canlı sunucu adresi** kutusuna Render adresini (`https://sohbet-mobil-xxxx.onrender.com`) yapıştır ve yeşil **Run workflow** butonuna bas.
   *(Bu sayede oluşturulan APK ve IPA içine sunucu adresin otomatik gömülür; uygulamayı kuran herkes hiçbir ayar yapmadan doğrudan giriş yapabilir!)*
5. Yaklaşık **4-6 dakika** içinde iki iş de yeşil tik alacak.
6. Sayfanın altındaki **Artifacts** bölümünden iki dosyayı indir:
   - **`Sohbet-Android-APK`** -> içinden `Sohbet-Android.apk` çıkar.
   - **`Sohbet-iOS-IPA`** -> içinden `Sohbet-iOS.ipa` çıkar.

---

## Adım 3: Telefonlara Kurulum

### Android'e Kurulum (`Sohbet-Android.apk`)
1. `Sohbet-Android.apk` dosyasını Android telefonuna gönder (USB, WhatsApp, Google Drive vb.).
2. Dosyaya dokun -> **"Bilinmeyen kaynaklardan uygulama yüklemeye izin ver"** seçeneğini onayla -> **Yükle** de.
3. İlk sesli/görüntülü aramada kamera ve mikrofon izinlerini onayladığında her şey hazır!

### iPhone / iPad'e Kurulum (`Sohbet-iOS.ipa`)
Apple, `.ipa` dosyalarının doğrudan Dosyalar uygulamasından açılmasına izin vermez; ücretsiz kurmak için iki kolay yol vardır:
- **Yöntem A — Sideloadly (Windows'tan 2 Dakikada Ücretsiz Kurulum):**
  1. Windows bilgisayarına ücretsiz **Sideloadly** (https://sideloadly.io) programını kur ve iPhone'unu USB kablo ile bağla.
  2. `Sohbet-iOS.ipa` dosyasını Sideloadly penceresine sürükle, kendi Apple ID e-postanı yaz ve **Start** tıkla.
  3. Kurulum bitince iPhone'da **Ayarlar -> Genel -> VPN ve Aygıt Yönetimi** bölümünden kendi Apple ID profiline **"Güven"** de. Uygulama ana ekranında hazır!
- **Yöntem B — AltStore** (https://altstore.io) ile aynı şekilde ücretsiz kurulabilir.
- **Yöntem C — Hiç bilgisayar/kablosuz kurulum (PWA):** iPhone Safari'de Render adresini (`https://sohbet-mobil-xxxx.onrender.com`) açıp **Paylaş -> Ana Ekrana Ekle** dersen `.ipa` imzalamaya gerek kalmadan 7 gün sınırı olmadan tam ekran uygulama gibi kullanabilirsin!
