# Folder Distribusi File `.apk` — Bunawan Atelier

Folder ini disiapkan untuk menyimpan hasil kompilasi installer Android **Bunawan Atelier** (`apk/bunawan-atelier.apk`) agar dapat disimpan di repositori dan diunduh langsung melalui aplikasi web.

## Status Lingkungan Saat Ini
1. Aplikasi **Android & iOS Installable App (PWA)** sudah aktif langsung sekarang (`manifest.webmanifest`, service worker, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, dan panduan pemasangan in-app untuk Android & iOS Safari).
2. Konfigurasi izin perangkat **Android (`android/app/src/main/AndroidManifest.xml`)** dan **iOS (`ios/App/App/Info.plist`)** serta `capacitor.config.ts` sudah siap digunakan.
3. Lingkungan container cloud ini **tidak memiliki Java JDK & Android SDK**, sehingga biner `.apk` asli tidak dapat dikompilasi langsung di dalam sandbox ini. File `.apk` **otomatis dibuat dan disimpan ke `apk/bunawan-atelier.apk`** saat repositori di-push ke GitHub melalui workflow `.github/workflows/build-android-apk.yml`.

## Cara Build `.apk` Secara Lokal (Jika Menggunakan Android Studio / SDK)
```bash
npm install
npm run build
npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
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
npm install --no-save @capacitor/core @capacitor/cli @capacitor/ios
npx cap add ios
cp ios/App/App/Info.plist ios_backup_Info.plist
npx cap sync ios
npx cap open ios
```
