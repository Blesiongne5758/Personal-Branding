import React, { useEffect, useRef, useState } from 'react';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { InstallGuideDialog, PWAInstallButton } from '../components/PWAInstallButton';
import { useAtelier } from '../context/AtelierContext';
import { isSafeHttpUrl } from '../data/initialData';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AppPurchaseRequest } from '../types/atelier';
import {
  detectMobilePlatform,
  DeviceAccessPrefs,
  DeviceFeatureKey,
  DevicePermissionStatus,
  loadDeviceAccessPrefs,
  queryAllDevicePermissions,
  requestAllDevicePermissions,
  requestDeviceFeaturePermission,
  saveDeviceAccessPrefs,
} from '../utils/devicePermissions';
import { subscribeBalqisUiAction } from '../utils/balqisActions';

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

function AppleLogoMark({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.08-.52 2.72-1.3z" />
    </svg>
  );
}

interface ServerPackageFile {
  fileName: string;
  url: string;
  sizeBytes: number;
  updatedAt?: string;
}

interface RepoApkStatus {
  hasRepoApk: boolean;
  fileName: string | null;
  apkUrl: string | null;
  sizeBytes: number;
  updatedAt?: string;
  hasRepoIos?: boolean;
  iosFileName?: string | null;
  iosUrl?: string | null;
  iosSizeBytes?: number;
  availableApkFiles?: ServerPackageFile[];
  availableIosFiles?: ServerPackageFile[];
}

function formatPackageSizeLabel(sizeBytes: number, fallback: string): string {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) return fallback;
  if (sizeBytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;
  }
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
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
    key: 'notifications',
    icon: 'notifications_active',
    label: 'Notifikasi Perangkat',
    usage: 'Info status pesanan, jadwal Open PO jastip, chat klien & pengingat agenda butik.',
    androidKey: 'POST_NOTIFICATIONS',
    iosKey: 'remote-notification & Web Push (iOS 16.4+)',
  },
  {
    key: 'media',
    icon: 'perm_media',
    label: 'Galeri Media, Foto & Audio',
    usage: 'Pilih foto/video dari galeri, unggah backsound musik (maks 20 MB) & simpan QRIS.',
    androidKey: 'READ_MEDIA_IMAGES / VIDEO / AUDIO / VISUAL_USER_SELECTED',
    iosKey: 'NSPhotoLibraryUsageDescription / NSAppleMusicUsageDescription',
  },
  {
    key: 'camera',
    icon: 'photo_camera',
    label: 'Kamera Perangkat',
    usage: 'Scan QR Produk, foto perjalanan Post Trip & unggah foto etalase/My Diary.',
    androidKey: 'CAMERA / FLASHLIGHT',
    iosKey: 'NSCameraUsageDescription',
  },
  {
    key: 'microphone',
    icon: 'mic',
    label: 'Mikrofon & Pengenalan Suara',
    usage: 'Dikte suara AI Stylist Balqis, Live Voice Call 2 arah & Mode Standby 3 detik.',
    androidKey: 'RECORD_AUDIO / MODIFY_AUDIO_SETTINGS / FOREGROUND_SERVICE_MICROPHONE',
    iosKey: 'NSMicrophoneUsageDescription / NSSpeechRecognitionUsageDescription',
  },
  {
    key: 'geolocation',
    icon: 'my_location',
    label: 'Lokasi GPS Perangkat',
    usage: 'Ambil koordinat GPS pada Post Trip Map publik & titik antar saat Checkout.',
    androidKey: 'ACCESS_FINE_LOCATION / ACCESS_COARSE_LOCATION',
    iosKey: 'NSLocationWhenInUseUsageDescription / NSLocationAlwaysAndWhenInUse',
  },
  {
    key: 'storage',
    icon: 'devices_other',
    label: 'Fitur Perangkat Lain (Offline, 3D & Share)',
    usage: 'Penyimpanan cache offline persisten, sensor gerak 3D, Wake Lock, Clipboard & Native Share.',
    androidKey: 'WAKE_LOCK / VIBRATE / ACCESS_WIFI_STATE',
    iosKey: 'NSMotionUsageDescription & Persistent Storage',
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
  const { goBack, params: screenParams, apkSettings, submitAppPurchaseRequest, showToast } = useAtelier();
  const { isInstallable, install } = usePWAInstall();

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
    hasRepoIos: false,
    iosFileName: null,
    iosUrl: null,
    iosSizeBytes: 0,
  });

  const [guideModal, setGuideModal] = useState<'ios' | 'android' | null>(null);
  const [platform] = useState(() => detectMobilePlatform());
  const [accessPrefs, setAccessPrefs] = useState<DeviceAccessPrefs>(() => loadDeviceAccessPrefs());
  const [permStatuses, setPermStatuses] = useState<Record<DeviceFeatureKey, DevicePermissionStatus>>({
    notifications: 'prompt',
    media: 'granted',
    camera: 'prompt',
    microphone: 'prompt',
    geolocation: 'prompt',
    storage: 'prompt',
  });
  const [testingFeature, setTestingFeature] = useState<DeviceFeatureKey | null>(null);
  const [requestingAll, setRequestingAll] = useState(false);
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

  useEffect(() => {
    if (screenParams.autoAction === 'request-all-permissions') {
      void handleRequestAllPermissions();
    }
  }, [screenParams.autoAction]);

  useEffect(() => {
    return subscribeBalqisUiAction((evt) => {
      if (evt.type !== 'download-apk-control') return;
      if (evt.action === 'request-all-permissions') {
        void handleRequestAllPermissions();
      } else if (evt.action === 'copy-apk-link') {
        void handleCopyDownloadLink('android');
      } else if (evt.action === 'copy-ios-link') {
        void handleCopyDownloadLink('ios');
      }
    });
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const installTarget = params.get('install');
    if (installTarget === 'ios' || installTarget === 'android') {
      setGuideModal(installTarget);
    }
  }, []);

  const availableApkFiles = Array.isArray(repoApk.availableApkFiles)
    ? repoApk.availableApkFiles
    : repoApk.hasRepoApk && repoApk.fileName && repoApk.apkUrl
      ? [{ fileName: repoApk.fileName, url: repoApk.apkUrl, sizeBytes: repoApk.sizeBytes }]
      : [];
  const availableIosFiles = Array.isArray(repoApk.availableIosFiles)
    ? repoApk.availableIosFiles
    : repoApk.hasRepoIos && repoApk.iosFileName && repoApk.iosUrl
      ? [{ fileName: repoApk.iosFileName, url: repoApk.iosUrl, sizeBytes: repoApk.iosSizeBytes || 0 }]
      : [];

  const configuredApkUrl = apkSettings.apkUrl.trim();
  const isLocalConfiguredApk = configuredApkUrl.startsWith('/apk/') && configuredApkUrl.endsWith('.apk');
  const matchedLocalApk = isLocalConfiguredApk
    ? availableApkFiles.find((item) => item.url === configuredApkUrl)
    : undefined;
  const hasConfiguredExternalApk = isSafeHttpUrl(configuredApkUrl);
  const hasConfiguredLocalApk = Boolean(matchedLocalApk);
  const effectiveApkUrl = hasConfiguredExternalApk
    ? configuredApkUrl
    : matchedLocalApk
      ? matchedLocalApk.url
      : repoApk.hasRepoApk && repoApk.apkUrl
        ? repoApk.apkUrl
        : '';
  const effectiveApkFileName = matchedLocalApk
    ? matchedLocalApk.fileName
    : effectiveApkUrl.startsWith('/apk/')
      ? effectiveApkUrl.slice(5)
      : repoApk.fileName || 'bunawan-atelier.apk';
  const effectiveApkSizeLabel = matchedLocalApk
    ? formatPackageSizeLabel(matchedLocalApk.sizeBytes, apkSettings.fileSize)
    : !hasConfiguredExternalApk && repoApk.hasRepoApk
      ? formatPackageSizeLabel(repoApk.sizeBytes, apkSettings.fileSize)
      : apkSettings.fileSize;
  const hasDownloadableApk = Boolean(effectiveApkUrl);
  const waitingForLocalApkFile = isLocalConfiguredApk && !hasConfiguredLocalApk && !repoApk.hasRepoApk;

  const configuredIosUrl = (apkSettings.iosUrl || '').trim();
  const isLocalConfiguredIos = configuredIosUrl.startsWith('/apk/') && configuredIosUrl.endsWith('.ipa');
  const matchedLocalIos = isLocalConfiguredIos
    ? availableIosFiles.find((item) => item.url === configuredIosUrl)
    : undefined;
  const hasConfiguredExternalIos = isSafeHttpUrl(configuredIosUrl);
  const effectiveIosUrl = hasConfiguredExternalIos
    ? configuredIosUrl
    : matchedLocalIos
      ? matchedLocalIos.url
      : repoApk.hasRepoIos && repoApk.iosUrl
        ? repoApk.iosUrl
        : '';
  const effectiveIosFileName = matchedLocalIos
    ? matchedLocalIos.fileName
    : effectiveIosUrl.startsWith('/apk/')
      ? effectiveIosUrl.slice(5)
      : repoApk.iosFileName || 'bunawan-atelier.ipa';
  const hasDownloadableIos = Boolean(effectiveIosUrl);

  const androidShareUrl =
    typeof window !== 'undefined'
      ? hasDownloadableApk
        ? effectiveApkUrl.startsWith('/')
          ? `${window.location.origin}${effectiveApkUrl}`
          : effectiveApkUrl
        : `${window.location.origin}/?screen=download-apk&install=android`
      : '';

  const iosShareUrl =
    typeof window !== 'undefined'
      ? hasDownloadableIos
        ? effectiveIosUrl.startsWith('/')
          ? `${window.location.origin}${effectiveIosUrl}`
          : effectiveIosUrl
        : `${window.location.origin}/?screen=download-apk&install=ios`
      : '';

  const handleTogglePref = (key: DeviceFeatureKey) => {
    const next: DeviceAccessPrefs = {
      ...accessPrefs,
      [key]: !accessPrefs[key],
    };
    setAccessPrefs(next);
    saveDeviceAccessPrefs(next);
    showToast(
      next[key]
        ? 'Akses fitur perangkat diaktifkan'
        : 'Penggunaan fitur perangkat ditandai nonaktif'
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

  const handleRequestAllPermissions = async () => {
    setRequestingAll(true);
    try {
      const result = await requestAllDevicePermissions();
      setPermStatuses(result.statuses);
      const nextPrefs: DeviceAccessPrefs = {
        notifications: result.statuses.notifications === 'granted' || accessPrefs.notifications,
        media: result.statuses.media === 'granted' || accessPrefs.media,
        camera: result.statuses.camera === 'granted' || accessPrefs.camera,
        microphone: result.statuses.microphone === 'granted' || accessPrefs.microphone,
        geolocation: result.statuses.geolocation === 'granted' || accessPrefs.geolocation,
        storage: result.statuses.storage === 'granted' || accessPrefs.storage,
      };
      setAccessPrefs(nextPrefs);
      saveDeviceAccessPrefs(nextPrefs);
      const summary = `${result.grantedCount} dari ${result.totalCount} izin perangkat aktif (Notifikasi, Media, Kamera, Mic, GPS & Penyimpanan).`;
      setPermFeedback(summary);
      showToast(summary);
    } finally {
      setRequestingAll(false);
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

  const handleCopyDownloadLink = async (target: 'android' | 'ios') => {
    const urlToCopy = target === 'android' ? androidShareUrl : iosShareUrl;
    if (!urlToCopy) return;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(urlToCopy);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = urlToCopy;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      showToast(
        target === 'android'
          ? 'Link download versi Android berhasil disalin'
          : 'Link download versi iOS berhasil disalin'
      );
    } else {
      showToast('Gunakan tombol download langsung untuk memasang aplikasi.');
    }
  };

  const handleTriggerAndroidDirectInstall = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (hasDownloadableApk) {
      showToast(
        'Mengunduh APK — pastikan "Instal aplikasi tidak dikenal" di Pengaturan perangkat sudah diizinkan.'
      );
      return;
    }
    e.preventDefault();
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setGuideModal('android');
  };

  const handleTriggerIosDirectInstall = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (hasDownloadableIos) {
      showToast(
        'Membuka installer iOS — izinkan pemasangan profil / pengembang dari Pengaturan jika diminta.'
      );
      return;
    }
    e.preventDefault();
    setGuideModal('ios');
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
        {/* Banner 0: Install App & Link Download Versi Android + iOS */}
        <section
          aria-label="Link Download Aplikasi Versi Android dan iOS"
          className="rounded-2xl bg-light-surface-container-low border border-light-primary/35 p-5 md:p-6 shadow-md flex flex-col gap-5"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <img
                src="/icon.svg"
                alt="Ikon Aplikasi Bunawan Atelier"
                draggable={false}
                className="w-14 h-14 rounded-2xl bg-[#11110F] object-contain border border-[#C6A15B]/70 shadow-md shrink-0 pointer-events-none select-none"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-[11px] font-semibold">
                    Tersedia Versi Android &amp; iOS
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[11px]">
                    {platformBadgeLabel}
                  </span>
                </div>
                <h2 className="font-headline text-headline-md text-light-on-surface mt-1">
                  Download &amp; Pasang Bunawan Atelier (Android &amp; iPhone/iPad)
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                  Pilih link unduhan resmi untuk Android (<span className="font-mono">.apk</span> / Web App) atau iOS (iPhone &amp; iPad) lengkap dengan dukungan notifikasi, galeri media, kamera, mikrofon &amp; GPS.
                </p>
              </div>
            </div>
          </div>

          {/* Dual Direct Download Link Cards: Android & iOS */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Link Download Versi Android */}
            <div
              id="install-android"
              className="rounded-xl bg-light-surface border border-emerald-500/35 p-4 flex flex-col gap-3 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-700 flex items-center justify-center shrink-0">
                    <AndroidLogoMark className="w-6 h-6" />
                  </span>
                  <div>
                    <h3 className="font-body text-title-md font-semibold text-light-on-surface">
                      Versi Android (.APK &amp; Mobile App)
                    </h3>
                    <p className="font-body text-label-sm text-light-on-surface-variant">
                      {hasDownloadableApk
                        ? `Installer .apk siap diunduh (${effectiveApkSizeLabel})`
                        : waitingForLocalApkFile
                          ? 'File .apk lokal belum diunggah ke server — gunakan Install Layar Utama Chrome/Edge'
                          : 'Pasang langsung via Chrome / Edge Android atau setelah file .apk tersedia'}
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 font-mono text-[10px] font-semibold">
                  Android 8+
                </span>
              </div>

              <div className="font-mono text-[11px] text-light-on-surface-variant bg-light-surface-container-low rounded-lg px-3 py-2 truncate border border-light-outline-variant/50">
                {androidShareUrl || 'bunawan-atelier.apk'}
              </div>

              <div className="flex flex-wrap items-center gap-2 mt-auto">
                <a
                  href={hasDownloadableApk ? effectiveApkUrl : '#install-android'}
                  target={hasDownloadableApk && !effectiveApkUrl.startsWith('/') ? '_blank' : undefined}
                  rel="noopener noreferrer"
                  download={hasDownloadableApk && effectiveApkUrl.startsWith('/') ? effectiveApkFileName : undefined}
                  onClick={handleTriggerAndroidDirectInstall}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-emerald-700 text-white font-body text-label-lg font-semibold shadow hover:bg-emerald-800 transition-colors"
                >
                  <AndroidLogoMark className="w-4 h-4" />
                  <span>{hasDownloadableApk ? 'Download Versi Android (.apk)' : 'Download / Install Android'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyDownloadLink('android')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:border-light-primary transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    content_copy
                  </span>
                  <span>Salin Link Android</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGuideModal('android')}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-900 font-body text-label-sm font-medium hover:bg-amber-500/25 transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    help_outline
                  </span>
                  <span>Panduan Pasang</span>
                </button>
              </div>
            </div>

            {/* Link Download Versi iOS */}
            <div
              id="install-ios"
              className="rounded-xl bg-light-surface border border-light-primary/35 p-4 flex flex-col gap-3 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-xl bg-light-primary/15 text-light-primary flex items-center justify-center shrink-0">
                    <AppleLogoMark className="w-6 h-6" />
                  </span>
                  <div>
                    <h3 className="font-body text-title-md font-semibold text-light-on-surface">
                      Versi iOS (iPhone &amp; iPad)
                    </h3>
                    <p className="font-body text-label-sm text-light-on-surface-variant">
                      {hasDownloadableIos
                        ? 'Tautan resmi App Store / TestFlight / .ipa iOS tersedia'
                        : 'Install langsung via Safari iPhone/iPad (Layar Utama & Notifikasi iOS 16.4+)'}
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-light-primary/15 text-light-primary font-mono text-[10px] font-semibold">
                  iOS 15+
                </span>
              </div>

              <div className="font-mono text-[11px] text-light-on-surface-variant bg-light-surface-container-low rounded-lg px-3 py-2 truncate border border-light-outline-variant/50">
                {iosShareUrl || 'https://apps.apple.com/'}
              </div>

              <div className="flex flex-wrap items-center gap-2 mt-auto">
                <a
                  href={hasDownloadableIos ? effectiveIosUrl : '#install-ios'}
                  target={hasDownloadableIos && !effectiveIosUrl.startsWith('/') ? '_blank' : undefined}
                  rel="noopener noreferrer"
                  download={
                    hasDownloadableIos && effectiveIosUrl.startsWith('/') && effectiveIosUrl.endsWith('.ipa')
                      ? effectiveIosFileName
                      : undefined
                  }
                  onClick={handleTriggerIosDirectInstall}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg font-semibold shadow hover:bg-light-primary-container transition-colors"
                >
                  <AppleLogoMark className="w-4 h-4" />
                  <span>{hasDownloadableIos ? 'Download Versi iOS' : 'Download / Install iOS'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyDownloadLink('ios')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:border-light-primary transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    content_copy
                  </span>
                  <span>Salin Link iOS</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGuideModal('ios')}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-light-primary/10 border border-light-primary/30 text-light-primary font-body text-label-sm font-medium hover:bg-light-primary/20 transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    help_outline
                  </span>
                  <span>Panduan iOS</span>
                </button>
              </div>
            </div>
          </div>

          {/* Pemberitahuan Penting: Izinkan Pemasangan Aplikasi dari Pengaturan Perangkat */}
          <div
            role="note"
            aria-label="Informasi Izin Pemasangan Aplikasi dari Pengaturan Perangkat"
            className="rounded-xl bg-amber-500/12 border border-amber-500/45 p-4 flex flex-col sm:flex-row sm:items-start gap-3"
          >
            <span
              className="w-9 h-9 rounded-full bg-amber-500/20 text-amber-800 flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-[20px]">security</span>
            </span>
            <div className="min-w-0 flex-1 flex flex-col gap-1">
              <p className="font-body text-title-sm font-semibold text-amber-950">
                Wajib: Izinkan Pemasangan Aplikasi dari Pengaturan Perangkat
              </p>
              <p className="font-body text-label-sm text-light-on-surface/90 leading-relaxed">
                Untuk memasang file installer Android (<span className="font-mono font-semibold">.apk</span>) di luar Play Store, buka{' '}
                <strong>Pengaturan / Setelan &rarr; Aplikasi (atau Keamanan &amp; Privasi) &rarr; Akses Aplikasi Khusus &rarr; Instal aplikasi yang tidak dikenal</strong>, lalu aktifkan{' '}
                <strong>&ldquo;Izinkan dari sumber ini&rdquo;</strong> untuk Chrome/Browser atau pengelola file (<em>Files</em>) sebelum mengetuk <strong>Instal</strong>. Pada iOS untuk pemasangan enterprise/<span className="font-mono">.ipa</span>, buka{' '}
                <strong>Pengaturan &rarr; Umum &rarr; VPN &amp; Manajemen Perangkat &rarr; Percayai Pengembang</strong>.
              </p>
            </div>
          </div>

          <PWAInstallButton variant="full" />
        </section>

        {/* Pengaturan Akses Fitur Perangkat (Android & iOS) */}
        <section
          aria-label="Pengaturan Akses Fitur Perangkat Android dan iOS"
          className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/80 p-5 md:p-6 shadow-sm flex flex-col gap-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-light-outline-variant/50 pb-3">
            <div>
              <h2 className="font-headline text-title-lg md:text-headline-md text-light-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-[22px] text-light-primary" aria-hidden="true">
                  phonelink_setup
                </span>
                <span>Izin Perangkat (Notifikasi, Galeri, Kamera, Mic, GPS &amp; Lainnya)</span>
              </h2>
              <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                Aktifkan dan uji seluruh izin perangkat keras agar notifikasi push, galeri media, kamera QR, mikrofon Balqis AI, peta GPS, dan penyimpanan offline berjalan penuh di Android &amp; iOS.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
              <button
                type="button"
                disabled={requestingAll}
                onClick={() => void handleRequestAllPermissions()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm font-semibold hover:bg-light-primary-container transition-colors disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {requestingAll ? 'progress_activity' : 'done_all'}
                </span>
                <span>{requestingAll ? 'Meminta Semua Izin...' : 'Aktifkan Semua Izin'}</span>
              </button>
              <button
                type="button"
                onClick={() => void queryAllDevicePermissions().then(setPermStatuses)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:border-light-primary"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  refresh
                </span>
                <span>Periksa Status Izin</span>
              </button>
            </div>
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
                Manifest APK (<span className="font-mono">AndroidManifest.xml</span>) mencakup izin Notifikasi, Galeri Media Android 13+/14+, Kamera, Mikrofon, GPS, Wake Lock &amp; Vibrate. Jika ditolak di Chrome Android: ketuk ikon gembok di bar URL &rarr; <strong>Izin / Permissions</strong> &rarr; aktifkan.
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
                Konfigurasi iOS (<span className="font-mono">Info.plist</span>) mencakup deskripsi izin Kamera, Mikrofon, Speech Recognition, GPS, Galeri Foto/Musik, Sensor Gerak &amp; Background Audio/Notification. Pada iPhone/iPad: buka <strong>Pengaturan &rarr; Safari &rarr; Kamera / Mikrofon / Lokasi</strong> dan pilih <strong>Izinkan</strong>.
              </p>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-start">
          {/* Card 1: Download APK Android & iOS Info */}
          <section className="lg:col-span-7 rounded-2xl bg-glass-surface text-on-glass-surface border border-champagne-cream/35 p-5 md:p-7 shadow-xl flex flex-col gap-5 relative overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-gradient-to-br from-emerald-500/25 via-champagne-cream/20 to-light-primary-container/40 border border-champagne-cream/50 flex flex-col items-center justify-center shadow-lg shrink-0">
                <div className="flex items-center gap-1">
                  <AndroidLogoMark className="w-6 h-6 text-emerald-400" />
                  <AppleLogoMark className="w-5 h-5 text-champagne-cream" />
                </div>
                <span className="font-mono text-[10px] tracking-wider text-champagne-cream mt-1">
                  APK · iOS
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-body text-[11px]">
                    Android &amp; iOS Ready
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-on-glass-surface/10 text-champagne-cream font-mono text-[11px]">
                    {apkSettings.version} · {effectiveApkSizeLabel}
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
              {hasDownloadableApk || hasDownloadableIos ? (
                <div className="flex flex-col gap-3">
                  {hasDownloadableApk && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-on-glass-surface/15">
                      <div className="min-w-0">
                        <p className="font-body text-label-sm text-champagne-cream">
                          Installer Android (.apk) — Izinkan sumber tak dikenal di Pengaturan
                        </p>
                        <p className="font-mono text-[11px] text-on-glass-surface/75 truncate">
                          {effectiveApkUrl}
                        </p>
                      </div>
                      <a
                        href={effectiveApkUrl}
                        target={effectiveApkUrl.startsWith('/') ? undefined : '_blank'}
                        rel="noopener noreferrer"
                        download={effectiveApkUrl.startsWith('/') ? effectiveApkFileName : undefined}
                        onClick={handleTriggerAndroidDirectInstall}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold shadow hover:opacity-95 shrink-0"
                      >
                        <AndroidLogoMark className="w-4 h-4 text-emerald-700" />
                        <span>Download Android (.apk)</span>
                      </a>
                    </div>
                  )}
                  {hasDownloadableIos && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-body text-label-sm text-champagne-cream">
                          Installer iOS (iPhone / iPad)
                        </p>
                        <p className="font-mono text-[11px] text-on-glass-surface/75 truncate">
                          {effectiveIosUrl}
                        </p>
                      </div>
                      <a
                        href={effectiveIosUrl}
                        target={effectiveIosUrl.startsWith('/') ? undefined : '_blank'}
                        rel="noopener noreferrer"
                        download={
                          effectiveIosUrl.startsWith('/') && effectiveIosUrl.endsWith('.ipa')
                            ? effectiveIosFileName
                            : undefined
                        }
                        onClick={handleTriggerIosDirectInstall}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-on-glass-surface text-glass-surface font-body text-label-sm font-semibold shadow hover:opacity-95 shrink-0"
                      >
                        <AppleLogoMark className="w-4 h-4" />
                        <span>Download Versi iOS</span>
                      </a>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[22px] text-champagne-cream shrink-0 mt-0.5" aria-hidden="true">
                    build_circle
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-body text-label-lg text-champagne-cream">
                      Pipeline Build Native Android (<span className="font-mono">.apk</span>) &amp; iOS Ready
                    </p>
                    <p className="font-body text-label-sm text-on-glass-surface/85 mt-1 leading-relaxed">
                      Saat proyek ini di-push ke GitHub, workflow <span className="font-mono">.github/workflows/build-android-apk.yml</span> otomatis mem-build <span className="font-mono">apk/bunawan-atelier.apk</span>. Anda juga dapat langsung meng-install versi Android maupun iOS dari kartu link unduhan di atas.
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
                  title: 'Pilih Link Android / iOS',
                  desc: 'Unduh .apk / install Android Chrome, atau pasang langsung lewat Safari iPhone/iPad.',
                },
                {
                  step: '02',
                  icon: 'verified_user',
                  title: 'Aktifkan Semua Izin',
                  desc: 'Klik "Aktifkan Semua Izin" agar notifikasi, galeri, kamera, mic & GPS aktif penuh.',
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

      {guideModal && (
        <InstallGuideDialog mode={guideModal} onClose={() => setGuideModal(null)} />
      )}

      {/* Mobile Floating Bottom Navigation Above Footer */}
      <MobileFloatingFooterDock activeScreen="download-apk" variant="store" />
    </div>
  );
}
