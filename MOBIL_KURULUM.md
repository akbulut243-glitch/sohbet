# Sohbet Mobil — Android & iPhone Kurulum Rehberi

Bu klasör (`sohbet-mobil`), WhatsApp tarzı özel sohbet uygulamanın **mobil odaklı sürümüdür**:
- Alt sekme çubuğu (**Sohbetler**, **Kişilerim**, **Aramalar**, sahip için **Panel** ve **Yönetim**)
- Sağ altta yeşil **+ Kişi Ekle** (FAB) düğmesi
- Tam ekran kayarak açılan sohbet, kişi bilgisi ve sesli/görüntülü arama ekranları (ön/arka kamera değiştirme destekli!)
- **PWA** (Android ve iPhone'da ana ekrana tam ekran uygulama olarak kurulum) + **Capacitor** (gerçek Android `.apk` / iOS uygulaması paketleme) hazır yapılandırması.

---

## 1. Bilgisayarda Mobil Görünümü Hemen Test Et
- Klasördeki `baslat.bat` dosyasına çift tıkla (veya `.\ChatServer.exe 8081`).
- Tarayıcıda **http://localhost:8081/** adresini aç — doğrudan telefon çerçevesi içinde mobil arayüzü göreceksin.

---

## 2. Telefonuna Uygulama Olarak Kur (En Hızlı Yol — PWA, APK Derlemeden!)
Telefonlarda **kamera ve mikrofon** (görüntülü/sesli görüşme) güvenlik gereği **HTTPS** ister. Bu yüzden:

1. `sohbet-mobil` klasörünü GitHub'a yükleyip **Render** (`render.yaml` hazır) üzerinde ücretsiz yayınla (ortam değişkenlerine `ADMIN_USERNAME=hakanakbulut` ve opsiyonel `DATABASE_URL` ekle).
2. Sana verilen `https://sohbet-mobil-xxxx.onrender.com` adresini telefonundan aç:
   - **Android (Chrome):** Üstte çıkan **"Yükle"** düğmesine (veya Chrome menü `⋮` -> **Uygulamayı yükle**) dokun. Uygulama simgesi telefonunun ana ekranına gerçek uygulama gibi gelir!
   - **iPhone (Safari):** Alttaki **Paylaş** ikonuna dokun -> **Ana Ekrana Ekle** seç. Tam ekran uygulama olarak açılır!

---

## 3. Gerçek Android APK / iOS Uygulaması Oluşturma (Capacitor)
İstersen Node.js + Android Studio kurulu bir bilgisayarda doğrudan `.apk` üretebilirsin (`capacitor.config.json` hazır):

```bash
npm install
npm run android:add
npm run cap:sync
npm run android:open
```

Android Studio açıldığında **Build -> Build Bundle(s) / APK(s) -> Build APK(s)** ile `.apk` dosyanı oluşturabilirsin. Uygulama içindeki giriş ekranında yer alan **Sunucu Ayarı (APK / Bulut Bağlantısı)** alanına Render adresini (`https://sohbet-mobil-xxxx.onrender.com`) bir kez yazman yeterlidir.
