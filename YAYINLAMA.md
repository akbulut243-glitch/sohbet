# İnternette 7/24 Yayınlama Rehberi (Render / Railway)

Bu rehberle sohbet uygulamanı bilgisayarın kapalıyken bile 7/24 erişilebilir olacak şekilde ücretsiz/ekonomik bulut sunucularında yayınlayabilirsin.

---

## Adım 1: Projeyi GitHub'a Yükle

1. https://github.com adresine gir (hesabın yoksa ücretsiz oluştur).
2. Sağ üstteki **+** işaretinden **New repository** seç.
3. Depo adına örneğin `sohbet-uygulamasi` yaz, **Public** veya **Private** seç ve **Create repository** butonuna tıkla.
4. Açılan sayfada **uploading an existing file** bağlantısına tıkla.
5. `C:\Users\akbul\.gemini\antigravity\scratch\sohbet-uygulamasi` klasöründeki şu dosya ve klasörleri sürükleyip bırak:
   - `package.json`
   - `server.js`
   - `render.yaml`
   - `Dockerfile`
   - `.gitignore`
   - `public` klasörü (içindeki `index.html`, `styles.css`, `app.js`)
   - *(Not: `ChatServer.exe`, `baslat.bat` ve `data/` klasörünü yüklemene gerek yok.)*
6. Alttan **Commit changes** butonuna tıkla.

> Bilgisayarında Git kuruluysa sürükle-bırak yerine terminalden şu komutlarla da yükleyebilirsin:
> ```powershell
> git init
> git add .
> git commit -m "Sohbet uygulamasi ilk surum"
> git branch -M main
> git remote add origin https://github.com/KULLANICI_ADIN/sohbet-uygulamasi.git
> git push -u origin main
> ```

---

## Adım 2: Render'da Ücretsiz Yayınla (Önerilen)

1. https://render.com adresine git ve **GitHub ile giriş yap**.
2. Üst menüden **New +** -> **Web Service** (veya **Blueprint**) seç.
3. Az önce oluşturduğun `sohbet-uygulamasi` deposunu seç (**Connect**).
4. Ayarların şu şekilde olduğunu doğrula (çoğu otomatik dolar):
   - **Runtime:** `Node`
   - **Build Command:** `npm install --omit=dev`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
5. **Deploy Web Service** butonuna tıkla.
6. 1-2 dakika içinde durum **Live** olacak ve sana `https://sohbet-uygulamasi-xxxx.onrender.com` şeklinde **HTTPS + güvenli WebSocket (`wss://`)** destekli canlı bir adres verecek!

### Alternatif: Railway'de Yayınla
1. https://railway.app adresine GitHub ile giriş yap.
2. **New Project** -> **Deploy from GitHub repo** -> `sohbet-uygulamasi` seç.
3. **Settings** -> **Networking** bölümünden **Generate Domain** tıkla.
4. Railway içinde **+ New -> Database -> PostgreSQL** eklersen, `DATABASE_URL` değişkenini servisine bağlayarak kalıcı veritabanını anında aktif edebilirsin.

---

## Adım 3: Verilerin Kalıcı Olması İçin Ücretsiz PostgreSQL Bağla (Önemli)

Render'ın ücretsiz planında sunucu uzun süre kullanılmadığında uyku moduna geçer ve yeniden başlarken yerel `data/db.json` dosyasını sıfırlayabilir. Hesapların ve mesajların **hiç silinmemesi** için ücretsiz bir PostgreSQL veritabanı bağlayabilirsin (kodumuz bunu otomatik destekler!):

1. https://neon.tech (veya https://supabase.com) sitesinde ücretsiz bir hesap açıp yeni bir PostgreSQL projesi oluştur.
2. Veritabanının **Connection String** (bağlantı adresi) değerini kopyala (`postgresql://...` ile başlar).
3. Render panelinde uygulamanı aç -> sol menüden **Environment** -> **Add Environment Variable**:
   - **Key:** `DATABASE_URL` — **Value:** Kopyaladığın `postgresql://...` adresi
   - **Key:** `ADMIN_USERNAME` — **Value:** Kendi kullanıcı adın (ör. `hakanakbulut`). Bu sayede internette başkası senden önce kayıt olsa bile **Kullanıcı Paneli** ve **Yönetim Paneli**ne **yalnızca senin hesabın** erişebilir!
4. **Save Changes** tıkla.

Sunucu yeniden başladığında `users`, `sessions` ve `messages` tablolarını **otomatik olarak** oluşturur ve artık tüm kullanıcılar ile mesajlar kalıcı olarak PostgreSQL veritabanında saklanır!

---

## Kontrol Etme

Yayınlandıktan sonra tarayıcıda şu adresi açarak sunucunun durumunu ve hangi depolama modunu kullandığını görebilirsin:
- `https://SENIN-ADRESIN.onrender.com/health`
- Dönen yanıt: `{"status":"ok","storage":"postgres"}` (veritabanı bağlıysa) veya `{"status":"ok","storage":"json"}` (veritabanı bağlanmadıysa).
