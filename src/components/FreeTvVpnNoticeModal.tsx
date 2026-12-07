import React, { useEffect } from 'react';

interface FreeTvVpnNoticeModalProps {
  open: boolean;
  onClose: () => void;
}

export function FreeTvVpnNoticeModal({ open, onClose }: FreeTvVpnNoticeModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="free-tv-vpn-notice-title"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-light-surface text-light-on-surface border border-light-outline-variant shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]">
        <header className="px-5 py-4 border-b border-light-outline-variant/50 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-light-primary-container text-light-on-primary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                vpn_lock
              </span>
            </div>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">
                Informasi Publik · Free TV Live
              </p>
              <h2
                id="free-tv-vpn-notice-title"
                className="font-headline text-headline-md text-light-on-surface mt-0.5 text-balance"
              >
                Panduan Penggunaan VPN untuk Siaran Internasional
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup informasi VPN Free TV Live"
            className="w-8 h-8 rounded-full bg-light-surface-container-high text-light-on-surface-variant hover:text-light-on-surface flex items-center justify-center shrink-0 transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="p-5 overflow-y-auto flex flex-col gap-4">
          <div className="rounded-xl bg-light-surface-container-low border border-light-primary/30 p-3.5">
            <p className="font-body text-label-lg text-light-primary font-semibold flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                public
              </span>
              <span>Akses Saluran TV Mancanegara via Aplikasi VPN</span>
            </p>
            <p className="font-body text-body-md text-light-on-surface mt-1.5 leading-relaxed">
              Beberapa siaran televisi internasional di menu <strong>Free TV Live</strong> dibatasi berdasarkan wilayah negara oleh penyiar aslinya. Untuk dapat menonton siaran internasional tersebut dengan lancar, Anda dapat mengaktifkan aplikasi <strong>VPN gratis maupun berbayar</strong> pada perangkat Anda.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 font-body text-body-md text-light-on-surface-variant">
            <div>
              <p className="font-semibold text-light-on-surface">
                01. Pilihan VPN Gratis atau Berbayar
              </p>
              <p className="text-label-sm mt-0.5 leading-relaxed">
                Anda bebas memakai aplikasi VPN versi gratis maupun berbayar (premium) yang tersedia di HP Android, iPhone, tablet, atau browser/komputer Anda untuk koneksi yang lebih stabil.
              </p>
            </div>
            <div className="border-t border-light-outline-variant/40 pt-2.5">
              <p className="font-semibold text-light-on-surface">
                02. Langkah Aktivasi Singkat
              </p>
              <p className="text-label-sm mt-0.5 leading-relaxed">
                Buka aplikasi VPN di perangkat Anda, pilih server negara yang sesuai dengan siaran tujuan, aktifkan sambungan VPN, lalu pilih kembali saluran internasional di daftar <strong>Free TV Live</strong>.
              </p>
            </div>
            <div className="border-t border-light-outline-variant/40 pt-2.5">
              <p className="font-semibold text-light-on-surface">
                03. Saluran Nasional &amp; Terbuka
              </p>
              <p className="text-label-sm mt-0.5 leading-relaxed">
                Untuk saluran Indonesia dan siaran global tanpa pembatasan wilayah, pemutaran tetap dapat dilakukan langsung tanpa perlu mengaktifkan VPN.
              </p>
            </div>
          </div>

          <p className="font-body text-[11px] text-light-on-surface-variant">
            Informasi publik ini hanya tampil satu kali untuk setiap pengguna pada perangkat ini.
          </p>
        </div>

        <footer className="px-5 py-3.5 border-t border-light-outline-variant/50 bg-light-surface-container-low flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg whitespace-nowrap shrink-0 hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors"
          >
            Saya Mengerti &amp; Lanjutkan
          </button>
        </footer>
      </div>
    </div>
  );
}
