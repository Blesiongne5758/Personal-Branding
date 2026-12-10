import React, { useEffect, useRef, useState } from 'react';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useAtelier } from '../context/AtelierContext';
import { isSafeHttpUrl } from '../data/initialData';
import { AppPurchaseRequest } from '../types/atelier';
import {
  detectMobilePlatform,
  DeviceAccessPrefs,
  DeviceFeatureKey,
  DevicePermissionStatus,
  loadDeviceAccessPrefs,
  queryAllDevicePermissions,
  requestDeviceFeaturePermission,
  saveDeviceAccessPrefs,
} from '../utils/devicePermissions';

function AndroidLogoMark({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M17.6 9.48l1.84-3.18a.49.49 0 0 0-.18-.67.49.49 0 0 0-.67.18l-1.87 3.23A11.43 11.43 0 0 0 12 8c-1.73 0-3.36.38-4.72 1.04L5.41 5.81a.49.49 0 0 0-.67-.18.49.49 0 0 0-.18.67L6.4 9.48A10.78 10.78 0 0 0 1 18h22a10.78 10.78 0 0 0-5.4-8.52zM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z" />
    </svg>
  );
}

interface RepoApkStatus {
  hasRepoApk: boolean;
  fileName: string | null;
  apkUrl: string | null;
  sizeBytes: number;
}

const PERMISSION_ITEMS: Array<{
  key: DeviceFeatureKey;
  icon: string;
  label: string;
  usage: string;
  androidKey: string;
  iosKey: string;
}> = [
  {
    key: 'camera',
    icon: 'photo_camera',
    label: 'Kamera Perangkat',
    usage: 'Scan QR Produk, foto perjalanan Post Trip & unggah foto etalase/My Diary.',
    androidKey: 'CAMERA',
    iosKey: 'NSCameraUsageDescription',
  },
  {
    key: 'microphone',
    icon: 'mic',
    label: 'Mikrofon & Audio',
    usage: 'Dikte suara AI Stylist Balqis, Live Voice Call 2 arah & Mode Standby 3 detik.',
    androidKey: 'RECORD_AUDIO',
    iosKey: 'NSMicrophoneUsageDescription',
  },
  {
    key: 'geolocation',
    icon: 'my_location',
    label: 'Lokasi GPS Perangkat',
    usage: 'Ambil koordinat GPS pada Post Trip Map publik & titik antar saat Checkout.',
    androidKey: 'ACCESS_FINE_LOCATION',
    iosKey: 'NSLocationWhenInUseUsageDescription',
  },
  {
    key: 'media',
    icon: 'perm_media',
    label: 'Galeri Foto & File Musik',
    usage: 'Pilih foto dari galeri, unggah backsound musik (maks 20 MB) & simpan QRIS.',
    androidKey: 'READ_MEDIA_IMAGES / READ_MEDIA_AUDIO',
    iosKey: 'NSPhotoLibraryUsageDescription',
  },
  {
    key: 'notifications',
    icon: 'notifications_active',
    label: 'Notifikasi Aplikasi',
    usage: 'Info status pesanan, jadwal Open PO jastip & pengingat agenda butik.',
    androidKey: 'POST_NOTIFICATIONS',
    iosKey: 'Web Push (iOS 16.4+ Standalone)',
  },
];

function getStatusBadge(status: DevicePermissionStatus): { label: string; cls: string } {
  switch (status) {
    case 'granted':
      return {
        label: 'Diizinkan',
        cls: 'bg-emerald-500/15 text-emerald-700 border-emerald-400/40',
      };
    case 'denied':
      return {
        label: 'Ditolak',
        cls: 'bg-red-500/15 text-red-700 border-red-400/40',
      };
    case 'insecure':
      return {
        label: 'Butuh HTTPS',
        cls: 'bg-amber-500/15 text-amber-800 border-amber-400/40',
      };
    case 'unsupported':
      return {
        label: 'Tidak Didukung',
        cls: 'bg-light-surface-container-high text-light-on-surface-variant border-light-outline-variant',
      };
    default:
      return {
        label: 'Perlu Izin',
        cls: 'bg-champagne-cream/70 text-on-champagne-cream border-champagne-cream',
      };
  }
}

export function DownloadApkScreen() {
  const { goBack, apkSettings, submitAppPurchaseRequest, showToast } = useAtelier();

  const [showClientForm, setShowClientForm] = useState(false);
  const [clientName, setClientName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [businessType, setBusinessType] = useState('Fashion & Butik');
  const [packageChoice, setPackageChoice] = useState('Personal Branding Apps Pro');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedRequest, setSubmittedRequest] = useState<AppPurchaseRequest | null>(null);

  const [repoApk, setRepoApk] = useState<RepoApkStatus>({
    hasRepoApk: false,
    fileName: null,
    apkUrl: null,
    sizeBytes: 0,
  });

  const [platform] = useState(() => detectMobilePlatform());
  const [accessPrefs, setAccessPrefs] = useState<DeviceAccessPrefs>(() => loadDeviceAccessPrefs());
  const [permStatuses, setPermStatuses] = useState<Record<DeviceFeatureKey, DevicePermissionStatus>>({
    camera: 'prompt',
    microphone: 'prompt',
    geolocation: 'prompt',
    media: 'granted',
    notifications: 'prompt',
  });
  const [testingFeature, setTestingFeature] = useState<DeviceFeatureKey | null>(null);
  const [permFeedback, setPermFeedback] = useState<string | null>(null);

  const clientFormRef = useRef<HTMLElement | null>(null);
  const clientNameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void queryAllDevicePermissions().then(setPermStatuses);
    void fetch('/api/apk/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: RepoApkStatus | null) => {
        if (data && typeof data.hasRepoApk === 'boolean') {
          setRepoApk(data);
        }
      })
      .catch(() => {});
  }, []);

  const configuredApkUrl = apkSettings.apkUrl.trim();
  const hasConfiguredApk =
    isSafeHttpUrl(configuredApkUrl) ||
    (configuredApkUrl.startsWith('/apk/') && configuredApkUrl.endsWith('.apk'));
  const effectiveApkUrl = hasConfiguredApk
    ? configuredApkUrl
    : repoApk.hasRepoApk && repoApk.apkUrl
      ? repoApk.apkUrl
      : '';
  const hasDownloadableApk = Boolean(effectiveApkUrl);

  const handleTogglePref = (key: DeviceFeatureKey) => {
    const next: DeviceAccessPrefs = {
      ...accessPrefs,
      [key]: !accessPrefs[key],
    };
    setAccessPrefs(next);
    saveDeviceAccessPrefs(next);
    showToast(
      next[key]
        ? `Akses fitur perangkat diaktifkan`
        : `Penggunaan fitur perangkat ditandai nonaktif`
    );
  };

  const handleRequestPermission = async (key: DeviceFeatureKey) => {
    setTestingFeature(key);
    const result = await requestDeviceFeaturePermission(key);
    setTestingFeature(null);
    setPermStatuses((prev) => ({
      ...prev,
      [key]: result.status,
    }));
    setPermFeedback(result.message);
    if (result.status === 'granted') {
      const next: DeviceAccessPrefs = { ...accessPrefs, [key]: true };
      setAccessPrefs(next);
      saveDeviceAccessPrefs(next);
      showToast(result.message);
    }
  };

  const handleOpenClientForm = () => {
    setShowClientForm(true);
    setSubmittedRequest(null);
    setFormError(null);
    window.setTimeout(() => {
      clientFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      clientNameInputRef.current?.focus();
    }, 60);
  };

  const handleCopyApkLink = async () => {
    if (!hasDownloadableApk) return;
    const fullUrl = effectiveApkUrl.startsWith('/')
      ? `${window.location.origin}${effectiveApkUrl}`
      : effectiveApkUrl;
    try {
      await navigator.clipboard.writeText(fullUrl);
      showToast('Link file APK berhasil disalin');
    } catch {
      showToast('Link APK siap diunduh lewat tombol Download APK');
    }
  };

  const handleSubmitClientRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !brandName.trim() || !whatsapp.trim() || !email.trim()) {
      setFormError('Mohon lengkapi nama klien, nama brand, nomor WhatsApp, dan email aktif.');
      return;
    }

    setFormError(null);
    setSubmitting(true);
    const result = await submitAppPurchaseRequest({
      clientName: clientName.trim(),
      brandName: brandName.trim(),
      whatsapp: whatsapp.trim(),
      email: email.trim(),
      businessType,
      packageChoice,
      notes: notes.trim(),
    });
    setSubmitting(false);

    if (!result.ok || !result.request) {
      setFormError(result.error || 'Gagal mengirim request pembelian aplikasi.');
      return;
    }

    setSubmittedRequest(result.request);
    setClientName('');
    setBrandName('');
    setWhatsapp('');
    setEmail('');
    setNotes('');
  };

  const platformBadgeLabel =
    platform === 'android'
      ? 'Perangkat Terdeteksi: Android'
      : platform === 'ios'
        ? 'Perangkat Terdeteksi: iOS (iPhone / iPad)'
        : 'Perangkat Terdeteksi: Desktop / Web';

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header (Mobile) */}
      <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-6xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => goBack('home')}
              aria-label="Kembali"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">
                Install Android, iOS &amp; Akses Perangkat
              </p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Aplikasi Mobile &amp; APK
              </h1>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0">
            <AndroidLogoMark className="w-4 h-4 text-emerald-700" />
            <span>{apkSettings.version}</span>
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 pt-4 md:pt-7 pb-48 md:pb-14 flex flex-col gap-6">
        {/* Banner 0: Install App Android & iOS (Standalone PWA) */}
        <section
          aria-label="Pasang Aplikasi ke Layar Utama Android dan iOS"
          className="rounded-2xl bg-light-surface-container-low border border-light-primary/35 p-5 md:p-6 shadow-md flex flex-col gap-4"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <img
                src="/pwa-192x192.png"
                alt="Ikon Aplikasi Bunawan Atelier"
                className="w-14 h-14 rounded-2xl border border-champagne-cream/70 shadow-md shrink-0"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-[11px] font-semibold">
                    Android &amp; iOS Siap Pasang
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[11px]">
                    {platformBadgeLabel}
                  </span>
                </div>
                <h2 className="font-headline text-headline-md text-light-on-surface mt-1">
                  Pasang Bunawan Atelier di Android &amp; iPhone/iPad
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                  Install langsung sebagai aplikasi layar penuh (standalone) dengan dukungan cache offline, kamera QR, mikrofon Balqis AI, dan GPS Post Trip.
                </p>
              </div>
            </div>
          </div>

          <PWAInstallButton variant="full" />
        </section>

        {/* Pengaturan Akses Fitur Perangkat (Android & iOS) */}
        <section
          aria-label="Pengaturan Akses Fitur Perangkat Android dan iOS"
          className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/80 p-5 md:p-6 shadow-sm flex flex-col gap-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-light-outline-variant/50 pb-3">
            <div>
              <h2 className="font-headline text-title-lg md:text-headline-md text-light-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-[22px] text-light-primary" aria-hidden="true">
                  phonelink_setup
                </span>
                <span>Pengaturan Akses Perangkat (Android &amp; iOS)</span>
              </h2>
              <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                Kelola dan uji izin akses perangkat keras agar fitur kamera QR, suara AI Balqis, GPS peta trip, dan unggahan media berjalan lancar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void queryAllDevicePermissions().then(setPermStatuses)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:border-light-primary shrink-0 self-start sm:self-auto"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                refresh
              </span>
              <span>Periksa Status Izin</span>
            </button>
          </div>

          {permFeedback && (
            <div
              role="status"
              className="rounded-xl bg-light-primary/10 border border-light-primary/30 text-light-on-surface px-3.5 py-2.5 font-body text-label-sm flex items-center justify-between gap-2"
            >
              <span>{permFeedback}</span>
              <button
                type="button"
                onClick={() => setPermFeedback(null)}
                aria-label="Tutup pesan"
                className="text-light-primary font-semibold text-xs shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {PERMISSION_ITEMS.map((item) => {
              const status = permStatuses[item.key];
              const badge = getStatusBadge(status);
              const enabled = accessPrefs[item.key];
              const isBusy = testingFeature === item.key;

              return (
                <div
                  key={item.key}
                  className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-3.5 flex flex-col gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-lg bg-light-primary/10 text-light-primary flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                          {item.icon}
                        </span>
                      </span>
                      <div className="min-w-0">
                        <p className="font-body text-title-sm font-semibold text-light-on-surface">
                          {item.label}
                        </p>
                        <span
                          className={`inline-block mt-0.5 px-2 py-0.5 rounded-full border font-body text-[10px] font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={`Aktifkan akses ${item.label}`}
                      onClick={() => handleTogglePref(item.key)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        enabled ? 'bg-light-primary' : 'bg-light-outline-variant'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                          enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <p className="font-body text-label-sm text-light-on-surface-variant leading-snug">
                    {item.usage}
                  </p>

                  <div className="mt-auto pt-2 border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-2">
                    <div className="font-mono text-[10px] text-light-on-surface-variant/85">
                      <div>Android: {item.androidKey}</div>
                      <div>iOS: {item.iosKey}</div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRequestPermission(item.key)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-[11px] font-semibold hover:bg-light-primary-container transition-colors disabled:opacity-60"
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        {isBusy ? 'progress_activity' : 'verified_user'}
                      </span>
                      <span>{isBusy ? 'Menguji...' : 'Izinkan / Uji'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl bg-light-surface border border-light-outline-variant/70 p-3 text-[12px]">
              <p className="font-body font-semibold text-light-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-emerald-700" aria-hidden="true">
                  android
                </span>
                <span>Pengaturan Native &amp; Browser Android</span>
              </p>
              <p className="font-body text-light-on-surface-variant mt-1">
                Manifest APK (<span className="font-mono">AndroidManifest.xml</span>) mencakup izin Kamera, Mikrofon, GPS, Media/Audio Android 13+, dan Notifikasi. Jika ditolak di browser Chrome Android: ketuk ikon gembok di bar URL &rarr; <strong>Izin / Permissions</strong> &rarr; aktifkan.
              </p>
            </div>
            <div className="rounded-xl bg-light-surface border border-light-outline-variant/70 p-3 text-[12px]">
              <p className="font-body font-semibold text-light-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                  phone_iphone
                </span>
                <span>Pengaturan Native &amp; Safari iOS</span>
              </p>
              <p className="font-body text-light-on-surface-variant mt-1">
                Konfigurasi iOS (<span className="font-mono">Info.plist</span>) mencakup deskripsi izin Kamera, Mikrofon, GPS, Galeri Foto, dan Background Audio. Pada iPhone/iPad: buka <strong>Pengaturan &rarr; Safari &rarr; Kamera / Mikrofon / Lokasi</strong> dan pilih <strong>Tanya / Izinkan</strong>.
              </p>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-start">
          {/* Card 1: Download APK Android & Folder /apk/ */}
          <section className="lg:col-span-7 rounded-2xl bg-glass-surface text-on-glass-surface border border-champagne-cream/35 p-5 md:p-7 shadow-xl flex flex-col gap-5 relative overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-gradient-to-br from-emerald-500/25 via-champagne-cream/20 to-light-primary-container/40 border border-champagne-cream/50 flex flex-col items-center justify-center shadow-lg shrink-0">
                <AndroidLogoMark className="w-9 h-9 md:w-10 md:h-10 text-emerald-400" />
                <span className="font-mono text-[10px] tracking-wider text-champagne-cream mt-0.5">
                  .APK
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-body text-[11px]">
                    Android &amp; GitHub CI Ready
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-on-glass-surface/10 text-champagne-cream font-mono text-[11px]">
                    {apkSettings.version} ·{' '}
                    {repoApk.hasRepoApk
                      ? `${(repoApk.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
                      : apkSettings.fileSize}
                  </span>
                </div>
                <h2 className="font-display text-2xl md:text-3xl italic text-champagne-cream mt-1.5">
                  {apkSettings.appName}
                </h2>
                <p className="font-body text-body-md text-on-glass-surface/85 mt-1">
                  {apkSettings.releaseNotes}
                </p>
              </div>
            </div>

            {/* Download CTA Box */}
            <div className="rounded-xl bg-on-glass-surface/10 border border-on-glass-surface/20 p-4 flex flex-col gap-3">
              {hasDownloadableApk ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-body text-label-sm text-champagne-cream">
                      {repoApk.hasRepoApk && !hasConfiguredApk
                        ? `Installer Tersedia di Folder Repositori (${repoApk.apkUrl})`
                        : 'Tautan Resmi File APK Tersedia'}
                    </p>
                    <p className="font-mono text-[11px] text-on-glass-surface/75 truncate mt-0.5">
                      {effectiveApkUrl}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={effectiveApkUrl}
                      target={effectiveApkUrl.startsWith('/') ? undefined : '_blank'}
                      rel="noopener noreferrer"
                      download={repoApk.fileName || 'bunawan-atelier.apk'}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg shadow-lg hover:opacity-95 active:scale-95 transition-transform"
                    >
                      <AndroidLogoMark className="w-5 h-5 text-emerald-700" />
                      <span>Download APK</span>
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        download
                      </span>
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopyApkLink()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-on-glass-surface/15 text-on-glass-surface border border-on-glass-surface/25 font-body text-label-sm hover:bg-on-glass-surface/25 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        content_copy
                      </span>
                      <span>Salin Link</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[22px] text-champagne-cream shrink-0 mt-0.5" aria-hidden="true">
                    build_circle
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-body text-label-lg text-champagne-cream">
                      Pipeline Build APK ke Folder <span className="font-mono">apk/</span> Sudah Disiapkan
                    </p>
                    <p className="font-body text-label-sm text-on-glass-surface/85 mt-1 leading-relaxed">
                      Kompilasi biner <span className="font-mono">.apk</span> membutuhkan Java JDK 17 + Android SDK (tidak tersedia di runtime preview cloud). Saat proyek ini di-push ke GitHub, workflow <span className="font-mono">.github/workflows/build-android-apk.yml</span> akan otomatis mem-build dan menyimpan <span className="font-mono">apk/bunawan-atelier.apk</span> ke folder <span className="font-mono">apk/</span> repositori (atau Anda bisa langsung memasang aplikasi lewat tombol <strong>Pasang Bunawan Atelier</strong> di atas).
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* 3 Steps Installation Guide */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                {
                  step: '01',
                  icon: 'install_mobile',
                  title: 'Install Langsung / APK',
                  desc: 'Gunakan tombol Pasang Aplikasi (Android & iOS) atau unduh .apk hasil build repositori.',
                },
                {
                  step: '02',
                  icon: 'verified_user',
                  title: 'Aktifkan Izin Fitur',
                  desc: 'Izinkan Kamera, Mikrofon & Lokasi GPS pada panel Pengaturan Akses Perangkat di atas.',
                },
                {
                  step: '03',
                  icon: 'smartphone',
                  title: 'Jalankan Penuh',
                  desc: 'Buka Bunawan Atelier dari layar utama ponsel dalam tampilan layar penuh.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-xl bg-on-glass-surface/5 border border-on-glass-surface/15 p-3 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-champagne-cream">{item.step}</span>
                    <span className="material-symbols-outlined text-[17px] text-champagne-cream" aria-hidden="true">
                      {item.icon}
                    </span>
                  </div>
                  <p className="font-body text-label-lg text-on-glass-surface">{item.title}</p>
                  <p className="font-body text-[11px] text-on-glass-surface/75 leading-snug">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Card 2: Buy This Personal Branding Apps */}
          <section className="lg:col-span-5 rounded-2xl bg-light-surface-container-low border border-light-outline-variant/80 p-5 md:p-6 shadow-md flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
                White-Label Solution
              </span>
              <span className="material-symbols-outlined text-[22px] text-light-primary" aria-hidden="true">
                workspace_premium
              </span>
            </div>

            <div>
              <h2 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface">
                Miliki Aplikasi Brand Anda Sendiri
              </h2>
              <p className="font-body text-label-lg text-light-primary mt-0.5">
                {apkSettings.brandPriceLabel}
              </p>
              <p className="font-body text-body-md text-light-on-surface-variant mt-2">
                Ingin aplikasi toko butik, jastip, peta interaktif, AI assistant, dan hiburan lengkap dengan nama brand, domain, dan installer Android/iOS milik Anda sendiri?
              </p>
            </div>

            <ul className="flex flex-col gap-2 text-light-on-surface font-body text-label-sm">
              {[
                'Custom logo, warna tema, nama aplikasi & domain pribadi',
                'Etalase interaktif, Preloved, Jastip, Peta GPS & Pembayaran QRIS/Bank',
                'Dasbor Admin lengkap dengan notifikasi pesanan & database cloud',
                'Siap rilis Android (.apk / PWA) sekaligus iOS (App & Safari Home Screen)',
              ].map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <span
                    className="material-symbols-outlined text-[17px] text-light-primary shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    check_circle
                  </span>
                  <span>{feat}</span>
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={handleOpenClientForm}
              className="w-full py-3 px-5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container active:scale-[0.99] transition-all flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                shopping_bag
              </span>
              <span>Buy this Personal Branding Apps</span>
            </button>
          </section>
        </div>

        {/* Section 3: Form Pengisian Data Klien (dibuka saat tombol Buy this Personal Branding Apps ditekan) */}
        {showClientForm && (
          <section
            ref={clientFormRef}
            aria-label="Form Request Pembelian Personal Branding Apps"
            className="rounded-2xl bg-light-surface-container-low border-2 border-light-primary/60 p-5 md:p-7 shadow-xl flex flex-col gap-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-light-outline-variant/50 pb-3">
              <div>
                <p className="font-body text-label-sm text-light-primary">
                  Formulir Request Pembelian Aplikasi
                </p>
                <h2 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface">
                  Pengisian Data Klien — Personal Branding Apps
                </h2>
                <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                  Lengkapi data diri dan detail brand Anda. Request ini akan langsung masuk ke panel Admin untuk ditindaklanjuti.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowClientForm(false)}
                aria-label="Tutup formulir klien"
                className="w-8 h-8 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface-variant hover:text-light-on-surface shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {submittedRequest ? (
              <div className="rounded-xl bg-light-primary text-light-on-primary p-5 flex flex-col gap-3 shadow-md">
                <div className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[28px] shrink-0" aria-hidden="true">
                    task_alt
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-body text-title-md">
                        Request Pembelian Aplikasi Terkirim ({submittedRequest.id})
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
                        Status: {submittedRequest.status}
                      </span>
                    </div>
                    <p className="font-body text-body-md mt-1">
                      Terima kasih, <strong>{submittedRequest.clientName}</strong>! Data pengajuan aplikasi untuk brand{' '}
                      <strong>{submittedRequest.brandName}</strong> ({submittedRequest.packageChoice}) telah masuk ke Dasbor Admin. Tim kami akan segera menghubungi WhatsApp{' '}
                      <strong>{submittedRequest.whatsapp}</strong>.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSubmittedRequest(null)}
                    className="px-4 py-2 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm hover:opacity-95"
                  >
                    Kirim Request Klien Lainnya
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitClientRequest} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {formError && (
                  <p className="md:col-span-2 rounded-lg bg-light-error-container text-light-on-error-container px-3.5 py-2.5 font-body text-label-sm">
                    {formError}
                  </p>
                )}

                <div className="flex flex-col gap-1">
                  <label htmlFor="client-name" className="font-body text-label-lg text-light-on-surface">
                    Nama Lengkap Klien *
                  </label>
                  <input
                    ref={clientNameInputRef}
                    id="client-name"
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Contoh: Clarissa Wijaya"
                    className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="client-brand" className="font-body text-label-lg text-light-on-surface">
                    Nama Brand / Bisnis *
                  </label>
                  <input
                    id="client-brand"
                    type="text"
                    required
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder="Contoh: Clarissa Maison Boutique"
                    className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="client-wa" className="font-body text-label-lg text-light-on-surface">
                    Nomor WhatsApp Aktif *
                  </label>
                  <input
                    id="client-wa"
                    type="tel"
                    required
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="Contoh: 0812-3456-7890"
                    className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-2 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="client-email" className="font-body text-label-lg text-light-on-surface">
                    Email Klien *
                  </label>
                  <input
                    id="client-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Contoh: owner@clarissamaison.id"
                    className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="client-biz" className="font-body text-label-lg text-light-on-surface">
                    Bidang Usaha
                  </label>
                  <select
                    id="client-biz"
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value)}
                    className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    <option value="Fashion & Butik">Fashion &amp; Butik</option>
                    <option value="Beauty & Skincare">Beauty &amp; Skincare</option>
                    <option value="Jastip & Personal Shopper">Jastip &amp; Personal Shopper</option>
                    <option value="Kuliner & Cake">Kuliner &amp; Cake</option>
                    <option value="Kreator / Personal Brand">Kreator / Personal Brand</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="client-pkg" className="font-body text-label-lg text-light-on-surface">
                    Pilihan Paket Aplikasi
                  </label>
                  <select
                    id="client-pkg"
                    value={packageChoice}
                    onChange={(e) => setPackageChoice(e.target.value)}
                    className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    <option value="Starter Personal Branding App">Starter Personal Branding App</option>
                    <option value="Personal Branding Apps Pro">Personal Branding Apps Pro (Butik + Jastip + AI)</option>
                    <option value="Enterprise Full Source + Setup">Enterprise Full Source + Custom APK &amp; Domain</option>
                  </select>
                </div>

                <div className="md:col-span-2 flex flex-col gap-1">
                  <label htmlFor="client-notes" className="font-body text-label-lg text-light-on-surface">
                    Catatan Kebutuhan / Request Fitur Tambahan
                  </label>
                  <textarea
                    id="client-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Tuliskan preferensi warna, domain yang diinginkan, atau fitur khusus untuk aplikasi Anda..."
                    className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="md:col-span-2 flex flex-wrap items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowClientForm(false)}
                    className="px-5 py-2.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-lg hover:text-light-on-surface transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container transition-colors disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      send
                    </span>
                    <span>{submitting ? 'Mengirim Request...' : 'Kirim Request Pembelian Apps'}</span>
                  </button>
                </div>
              </form>
            )}
          </section>
        )}
      </main>

      {/* Mobile Floating Bottom Navigation Above Footer */}
      <MobileFloatingFooterDock activeScreen="download-apk" variant="store" />
    </div>
  );
}
