# Sohbet Uygulaması

Kayıt/giriş, özel mesajlaşma (DM), genel sohbet odası ve gerçek zamanlı WebSocket iletişimi sunan modern web sohbet uygulaması.

Bilgisayarınızda ek bir çalışma zamanı (Node.js veya Python) gerektirmeden Windows'un yerleşik .NET altyapısı ile tek tıkla çalışır.

## Özellikler

- **Kayıt Ol / Giriş Yap & Profil**: PBKDF2 şifreleme ile güvenli hesap oluşturma, avatar rengi ve durum mesajı düzenleme.
- **Gerçek Zamanlı Özel Mesajlaşma (DM) & Genel Sohbet**: WebSocket üzerinden anlık mesaj iletimi.
- **Canlı Durum Göstergeleri**: Çevrimiçi/çevrimdışı bilgisi, son görülme saati, "Yazıyor..." göstergesi ve okundu bilgisi (`✓` / `✓✓`).
- **Görsel & Emoji Paylaşımı**: Dosya seçerek veya panodan yapıştırarak (`Ctrl+V`) görsel gönderme, emoji seçici ve görsel büyütme.
- **Mesaj Yönetimi**: Mesaj içi arama, kendi mesajını silme, okunmamış mesaj sayacı ve sesli bildirim (aç/kapa).
- **Koyu / Açık Tema** ve mobil uyumlu arayüz.
- **Kalıcı Veritabanı**: Tüm kullanıcılar, oturumlar ve mesajlar `data/db.json` dosyasında saklanır.

## Çalıştırma

1. Proje klasöründeki `baslat.bat` dosyasına çift tıklayın (veya terminalden `.\ChatServer.exe` çalıştırın).
2. Tarayıcıda `http://localhost:8080/` adresini açın.
3. İki farklı hesapla canlı özel mesajlaşmayı (DM) tek bilgisayarda test etmek için giriş yaptıktan sonra üst çubuktaki **kişi+ (İkinci Hesap Aç)** simgesine tıklayarak bağımsız bir sekmede ikinci bir hesap oluşturabilirsiniz.

## Proje Yapısı

```text
sohbet-uygulamasi/
├── ChatServer.exe      # Derlenmiş HTTP + WebSocket sunucusu
├── baslat.bat          # Tek tıkla başlatma betiği
├── server/
│   └── Server.cs       # C# sunucu kaynak kodu
├── public/
│   ├── index.html      # Uygulama arayüzü
│   ├── styles.css      # Modern koyu/açık tema stilleri
│   └── app.js          # WebSocket ve arayüz mantığı
└── data/
    └── db.json         # Kalıcı kullanıcı ve mesaj veritabanı (otomatik oluşur)
```
