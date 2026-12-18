import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState<'ios' | 'android' | null>(null);

  if (isInstalled) {
    if (variant === 'full') {
      return (
        <div
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-700 font-body text-label-sm ${className}`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            verified
          </span>
          <span>Aplikasi Sudah Terpasang di Perangkat Ini</span>
        </div>
      );
    }
    return null;
  }

  const handleTrigger = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    if (isIOS) {
      setShowGuideModal('ios');
      return;
    }
    setShowGuideModal(isAndroid ? 'android' : 'ios');
  };

  if (variant === 'compact') {
    if (!isInstallable && !isIOS && !isAndroid) return null;
    return (
      <>
        <button
          type="button"
          onClick={() => void handleTrigger()}
          aria-label={isIOS ? 'Install iOS' : 'Install App'}
          title={isIOS ? 'Install di iPhone / iPad (iOS)' : 'Install Aplikasi'}
          className={`inline-flex items-center gap-1.5 px-2 lg:px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold shadow-sm hover:opacity-95 transition-opacity whitespace-nowrap ${className}`}
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            install_mobile
          </span>
          <span className="hidden lg:inline">{isIOS ? 'Install iOS' : 'Install App'}</span>
        </button>

        {showGuideModal && (
          <InstallGuideDialog
            mode={showGuideModal}
            onClose={() => setShowGuideModal(null)}
          />
        )}
      </>
    );
  }

  return (
    <>
      <div className={`flex flex-wrap items-center gap-2.5 ${className}`}>
        <button
          type="button"
          onClick={() => void handleTrigger()}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg font-semibold shadow-md hover:bg-light-primary-container transition-colors"
        >
          <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
            {isInstallable ? 'download_done' : 'install_mobile'}
          </span>
          <span>
            {isInstallable
              ? 'Pasang Aplikasi (Install Sekarang)'
              : isIOS
                ? 'Cara Pasang di iPhone / iPad (iOS)'
                : 'Cara Pasang di Android / Browser'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setShowGuideModal(isIOS ? 'android' : 'ios')}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:border-light-primary transition-colors"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            {isIOS ? 'android' : 'phone_iphone'}
          </span>
          <span>{isIOS ? 'Panduan Android' : 'Panduan iOS (iPhone/iPad)'}</span>
        </button>
      </div>

      {showGuideModal && (
        <InstallGuideDialog
          mode={showGuideModal}
          onClose={() => setShowGuideModal(null)}
        />
      )}
    </>
  );
};

export function InstallGuideDialog({
  mode,
  onClose,
}: {
  mode: 'ios' | 'android';
  onClose: () => void;
}) {
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'ios' ? 'Panduan Instalasi iOS' : 'Panduan Instalasi Android'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-light-surface text-light-on-surface border border-light-outline-variant p-5 md:p-6 shadow-2xl flex flex-col gap-3.5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-full bg-light-primary/10 text-light-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {mode === 'ios' ? 'phone_iphone' : 'android'}
              </span>
            </span>
            <div>
              <h3 className="font-headline text-title-lg text-light-on-surface">
                {mode === 'ios'
                  ? 'Install di iPhone / iPad (iOS)'
                  : 'Install di Android (.APK & Layar Utama)'}
              </h3>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Berjalan layar penuh (Standalone) seperti aplikasi native
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan"
            className="w-8 h-8 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface-variant hover:text-light-primary shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {mode === 'ios' ? (
          <div className="flex flex-col gap-3">
            <ol className="flex flex-col gap-2 font-body text-body-sm text-light-on-surface bg-light-surface-container-low rounded-xl p-3.5 border border-light-outline-variant/60">
              <li>
                1. Buka aplikasi <strong>Bunawan Atelier</strong> menggunakan browser <strong>Safari</strong> di iPhone/iPad.
              </li>
              <li>
                2. Ketuk ikon <strong>Bagikan (Share / kotak panah atas)</strong> di bilah bawah atau atas Safari.
              </li>
              <li>
                3. Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong> &rarr; ketuk <strong>Tambah</strong>.
              </li>
              <li>
                4. Jika memasang paket enterprise/TestFlight (<span className="font-mono">.ipa</span>), buka <strong>Pengaturan &rarr; Umum &rarr; VPN &amp; Manajemen Perangkat</strong> lalu pilih <strong>Percayai Pengembang</strong>.
              </li>
            </ol>
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3 font-body text-label-sm text-light-on-surface flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] text-amber-700 shrink-0 mt-0.5" aria-hidden="true">
                admin_panel_settings
              </span>
              <span>
                Pastikan izin pemasangan &amp; akses perangkat aktif di <strong>Pengaturan Perangkat &rarr; Safari / Aplikasi</strong> (Kamera, Mikrofon, Lokasi &amp; Notifikasi) agar semua fitur berjalan penuh.
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="rounded-xl bg-amber-500/15 border border-amber-500/45 p-3.5 font-body text-label-sm text-light-on-surface flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[20px] text-amber-700 shrink-0 mt-0.5" aria-hidden="true">
                verified_user
              </span>
              <div className="flex flex-col gap-1">
                <span className="font-semibold text-amber-900">
                  Penting: Izinkan Pemasangan dari Pengaturan Perangkat
                </span>
                <span className="text-light-on-surface/90 leading-snug">
                  Jika memasang file <strong className="font-mono">.apk</strong> langsung, Android akan meminta izin pemasangan di luar Play Store. Buka <strong>Pengaturan &rarr; Aplikasi / Keamanan &amp; Privasi &rarr; Instal aplikasi yang tidak dikenal</strong>, lalu aktifkan <strong>&ldquo;Izinkan dari sumber ini&rdquo;</strong> untuk Chrome/Browser atau pengelola file Anda.
                </span>
              </div>
            </div>

            <ol className="flex flex-col gap-2 font-body text-body-sm text-light-on-surface bg-light-surface-container-low rounded-xl p-3.5 border border-light-outline-variant/60">
              <li>
                1. <strong>Via Installer .APK:</strong> Unduh <span className="font-mono">bunawan-atelier.apk</span>, ketuk file yang selesai diunduh, pilih <strong>Setelan</strong> bila diminta izin, aktifkan <strong>Izinkan dari sumber ini</strong>, lalu ketuk <strong>Instal</strong>.
              </li>
              <li>
                2. <strong>Via Layar Utama (Tanpa .APK):</strong> Buka di <strong>Google Chrome / Edge</strong> Android, ketuk menu titik tiga (&#8942;) di kanan atas, lalu pilih <strong>Tambahkan ke layar utama / Install aplikasi</strong>.
              </li>
            </ol>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg font-semibold hover:bg-light-primary-container transition-colors"
        >
          Mengerti
        </button>
      </div>
    </div>
  );
}
