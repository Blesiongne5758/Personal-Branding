# Folder Distribusi File `.apk` — Bunawan Atelier

Folder ini disiapkan untuk menyimpan hasil kompilasi installer Android **Bunawan Atelier** (`apk/bunawan-atelier.apk`) agar dapat disimpan di repositori dan diunduh langsung melalui aplikasi web.

## Status Lingkungan & Cara Menyediakan File `.apk`
1. Aplikasi **Android & iOS Installable App (PWA)** aktif langsung melalui `manifest.webmanifest`, service worker, `apple-touch-icon.png`, `pwa-192x192.png`, dan `pwa-512x512.png`.
2. Konfigurasi izin perangkat **Android (`android/app/src/main/AndroidManifest.xml`)**, **iOS (`ios/App/App/Info.plist`)**, dan `capacitor.config.ts` siap dipakai untuk build native.
3. Anda dapat menyediakan file `.apk` melalui 3 cara:
   - **Otomatis via GitHub Actions**: Push ke GitHub agar `.github/workflows/build-android-apk.yml` mengompilasi `apk/bunawan-atelier.apk`.
   - **Unggah dari Dasbor Admin**: Buka tab **APK & Klien** di Dasbor Admin lalu unggah file `.apk` / `.ipa` hasil build langsung ke server (folder `apk/`).
   - **Build Lokal (Android Studio / SDK)** dengan perintah di bawah.
4. **Catatan Pemasangan di Android**: Pengguna wajib mengizinkan pemasangan aplikasi dari pengaturan perangkat (**Pengaturan > Aplikasi / Keamanan > Instal aplikasi yang tidak dikenal > Izinkan dari sumber ini** pada browser/pengelola file) sebelum memasang file `.apk`.

## Cara Build `.apk` Secara Lokal (Android Studio / SDK)
```bash
npm install
npm run build
npm install --no-save @capacitor/core@^7 @capacitor/cli@^7 @capacitor/android@^7
npx cap add android
# Salin kembali android/app/src/main/AndroidManifest.xml & res/xml/file_paths.xml jika diperlukan
npx cap sync android
cd android && ./gradlew assembleDebug
cp app/build/outputs/apk/debug/app-debug.apk ../apk/bunawan-atelier.apk
```

## Cara Build Versi iOS (`.ipa` di macOS + Xcode)
```bash
npm install
npm run build
npm install --no-save @capacitor/core@^7 @capacitor/cli@^7 @capacitor/ios@^7
npx cap add ios
npx cap sync ios
npx cap open ios
```
