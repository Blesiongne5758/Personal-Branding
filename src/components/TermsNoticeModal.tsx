import React, { useEffect } from 'react';

interface TermsNoticeModalProps {
  open: boolean;
  onAcknowledge: () => void;
}

export function TermsNoticeModal({ open, onAcknowledge }: TermsNoticeModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onAcknowledge();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onAcknowledge]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-2xl bg-light-surface text-light-on-surface border border-light-outline-variant shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <header className="px-5 py-4 border-b border-light-outline-variant/50 flex items-start justify-between gap-3">
          <div>
            <p className="font-body text-label-sm text-light-primary">
              Informasi Pengunjung · Bunawan Atelier
            </p>
            <h2
              id="terms-modal-title"
              className="font-headline text-headline-md text-light-on-surface mt-0.5 text-balance"
            >
              Syarat &amp; Ketentuan Belanja, Jastip &amp; Preloved
            </h2>
          </div>
          <button
            type="button"
            onClick={onAcknowledge}
            aria-label="Tutup informasi syarat dan ketentuan"
            className="w-8 h-8 rounded-full bg-light-surface-container-high text-light-on-surface-variant hover:text-light-on-surface flex items-center justify-center shrink-0 transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="p-5 overflow-y-auto flex flex-col gap-4">
          <div className="rounded-lg bg-light-surface-container-low border border-light-primary/30 p-3.5">
            <p className="font-body text-label-lg text-light-primary font-semibold">
              Informasi Harga, Ongkos Kirim &amp; Biaya Aplikasi
            </p>
            <p className="font-body text-body-md text-light-on-surface mt-1 leading-relaxed">
              Seluruh harga yang tertera pada halaman <strong>Produk</strong>, <strong>Jastip</strong>, dan{' '}
              <strong>Preloved</strong> <strong>belum termasuk biaya pengiriman (ongkos kirim)</strong> serta{' '}
              <strong className="tabular-nums">biaya penanganan aplikasi sebesar Rp 2.500</strong> per transaksi.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 font-body text-body-md text-light-on-surface-variant">
            <div>
              <p className="font-semibold text-light-on-surface">01. Ketentuan Koleksi Produk</p>
              <p className="text-label-sm mt-0.5 leading-relaxed">
                Item berstatus Ready Stock segera diproses setelah pembayaran tervalidasi, sedangkan item Pre-Order mengikuti estimasi waktu pengerjaan yang tertera di halaman detail.
              </p>
            </div>
            <div className="border-t border-light-outline-variant/40 pt-2.5">
              <p className="font-semibold text-light-on-surface">02. Ketentuan Jasa Titip (Jastip)</p>
              <p className="text-label-sm mt-0.5 leading-relaxed">
                Titipan luar negeri mengikuti jadwal tutup PO, ketersediaan stok gerai tujuan, serta penyesuaian estimasi pengiriman dari Jakarta ke alamat penerima.
              </p>
            </div>
            <div className="border-t border-light-outline-variant/40 pt-2.5">
              <p className="font-semibold text-light-on-surface">03. Ketentuan Koleksi Preloved</p>
              <p className="text-label-sm mt-0.5 leading-relaxed">
                Koleksi preloved dikurasi dengan stok masing-masing 1 unit sesuai deskripsi kondisi dan dialokasikan bagi pemesan dengan konfirmasi pembayaran tercepat.
              </p>
            </div>
          </div>

          <p className="font-body text-[11px] text-light-on-surface-variant">
            Pemberitahuan ini hanya ditampilkan satu kali selama sesi kunjungan Anda. Rincian biaya akhir akan ditampilkan transparan sebelum Anda mengirim bukti bayar.
          </p>
        </div>

        <footer className="px-5 py-3.5 border-t border-light-outline-variant/50 bg-light-surface-container-low flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onAcknowledge}
            className="px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg whitespace-nowrap shrink-0 hover:bg-light-primary-container transition-colors"
          >
            Saya Mengerti &amp; Lanjutkan
          </button>
        </footer>
      </div>
    </div>
  );
}
