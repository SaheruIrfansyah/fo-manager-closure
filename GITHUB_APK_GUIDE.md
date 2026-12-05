# Panduan Menjadikan APK via GitHub (Cara A: PWA + GitHub Pages + TWA)

Aplikasi **FO Closure Manager** sudah dikonfigurasi sebagai **PWA** dengan workflow otomatis GitHub Actions untuk mempublikasikan web ke **GitHub Pages** sekaligus membangun file **Android `.apk`**.

## Langkah-Langkah di GitHub & Firebase

1. **Unggah Proyek ke GitHub**
   - Unduh/Export proyek ini dari AI Studio lalu *push* atau unggah ke repositori GitHub Anda (branch `main` atau `master`).

2. **Aktifkan GitHub Pages**
   - Buka repositori GitHub Anda → **Settings** → **Pages**.
   - Pada bagian **Build and deployment → Source**, pilih **GitHub Actions**.

3. **Izinkan Domain GitHub Pages di Firebase (Wajib untuk Login Google)**
   - Buka **Firebase Console** proyek Anda → **Authentication** → **Settings** → **Authorized domains**.
   - Klik **Add domain** dan masukkan domain GitHub Pages Anda, misalnya: `username-anda.github.io`.

4. **Jalankan & Unduh APK**
   - Setiap kali Anda *push* ke branch `main`/`master` (atau klik **Run workflow** di tab **Actions**), GitHub otomatis:
     1. Mendeploy aplikasi PWA ke GitHub Pages.
     2. Membangun file `app-release-signed.apk`.
   - Buka tab **Actions** → pilih run terbaru → unduh artifact **`fo-closure-manager-apk`**, lalu ekstrak dan pasang `.apk` di HP Android.

5. **Atur Bot Telegram Masing-Masing Teknisi**
   - Buka menu **Pengaturan → Integrasi Bot Telegram (Per Pengguna)** di aplikasi.
   - Setiap teknisi dapat memasukkan **Token Bot Telegram pribadi** (dari `@BotFather`) dan **Chat ID** masing-masing, lalu kirim `/start` ke bot tersebut agar fitur **Share ke Telegram** bekerja langsung tanpa server tambahan.

6. *(Opsional)* **Hilangkan Bilah URL Chrome di TWA**
   - Pada halaman **Summary** workflow di tab **Actions**, salin kode **SHA-256 Fingerprint APK**, tempel ke `public/.well-known/assetlinks.json`, lalu *push* ulang ke GitHub.
