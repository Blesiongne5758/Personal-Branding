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
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold shadow-sm hover:opacity-95 transition-opacity whitespace-nowrap ${className}`}
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            install_mobile
          </span>
          <span>{isIOS ? 'Install iOS' : 'Install App'}</span>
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
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'ios' ? 'Panduan Instalasi iOS' : 'Panduan Instalasi Android'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-light-surface text-light-on-surface border border-light-outline-variant p-5 md:p-6 shadow-2xl flex flex-col gap-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-full bg-light-primary/10 text-light-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {mode === 'ios' ? 'phone_iphone' : 'android'}
              </span>
            </span>
            <div>
              <h3 className="font-headline text-title-lg text-light-on-surface">
                {mode === 'ios'
                  ? 'Install di iPhone / iPad (iOS)'
                  : 'Install di Android (Layar Utama)'}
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
            className="w-8 h-8 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface-variant hover:text-light-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {mode === 'ios' ? (
          <ol className="flex flex-col gap-2 font-body text-body-sm text-light-on-surface bg-light-surface-container-low rounded-xl p-3.5 border border-light-outline-variant/60">
            <li>
              1. Buka aplikasi <strong>Bunawan Atelier</strong> menggunakan browser <strong>Safari</strong> di iPhone/iPad.
            </li>
            <li>
              2. Ketuk ikon <strong>Bagikan (Share / kotak panah atas)</strong> di bilah bawah atau atas Safari.
            </li>
            <li>
              3. Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.
            </li>
            <li>
              4. Ketuk <strong>Tambah</strong>. Saat diminta, izinkan akses Kamera, Mikrofon &amp; Lokasi agar fitur scan QR, AI Balqis, dan GPS aktif penuh.
            </li>
          </ol>
        ) : (
          <ol className="flex flex-col gap-2 font-body text-body-sm text-light-on-surface bg-light-surface-container-low rounded-xl p-3.5 border border-light-outline-variant/60">
            <li>
              1. Buka di <strong>Google Chrome / Edge</strong> Android, lalu ketuk menu titik tiga (⋮) di pojok kanan atas.
            </li>
            <li>
              2. Pilih <strong>Tambahkan ke layar utama / Install aplikasi</strong>.
            </li>
            <li>
              3. Atau unduh installer <strong>.apk</strong> dari folder <span className="font-mono">apk/</span> setelah build CI/Android Studio selesai.
            </li>
          </ol>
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
