import React, { useState } from 'react';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { useAtelier } from '../context/AtelierContext';
import { formatRp } from '../data/initialData';

export function InfoDataPemesanScreen() {
  const {
    goBack,
    navigate,
    cartTotal,
    checkoutContext,
    paymentSettings,
    submitOrder,
  } = useAtelier();

  const [name, setName] = useState('Nadia Putri Maharani');
  const [wa, setWa] = useState('0812-8490-3321');
  const [email, setEmail] = useState('nadia.putri@mail.id');
  const [address, setAddress] = useState('Jl. Kemang Raya No. 48, Jakarta Selatan');
  const [city, setCity] = useState('Jakarta Selatan');
  const [zip, setZip] = useState('12730');

  const [payMode, setPayMode] = useState<'bank' | 'qris'>('bank');
  const [copied, setCopied] = useState(false);
  const [proofFile, setProofFile] = useState<string>('');
  const [submittedOrderId, setSubmittedOrderId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const displayTotal = checkoutContext ? checkoutContext.total : cartTotal;

  const handleCopyRek = async () => {
    try {
      await navigator.clipboard.writeText(paymentSettings.rekNo);
    } catch {
      // clipboard fallback
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = () => {
    if (!name.trim() || !wa.trim() || !email.trim() || !address.trim()) {
      setFormError('Mohon lengkapi nama, nomor WhatsApp, email, dan alamat pengiriman.');
      return;
    }
    setFormError(null);
    const created = submitOrder({
      name: name.trim(),
      wa: wa.trim(),
      email: email.trim(),
      address: `${address.trim()}${city ? `, ${city.trim()}` : ''}${zip ? ` (${zip.trim()})` : ''}`,
      payment: payMode === 'bank' ? `Transfer Bank ${paymentSettings.bankName}` : 'QRIS',
      proof: proofFile || (payMode === 'qris' ? 'bukti_qris_pembeli.jpg' : 'bukti_transfer_pembeli.jpg'),
    });
    setSubmittedOrderId(created.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header (Mobile) */}
      <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-6xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => goBack('cart')}
              aria-label="Kembali ke Keranjang"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">Langkah Terakhir</p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Info Data Pemesan
              </h1>
            </div>
          </div>

          <span className="material-symbols-outlined text-[20px] text-light-primary shrink-0" aria-hidden="true">
            verified_user
          </span>
        </div>
      </header>

      {/* Customer Info Form */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 pt-3 md:pt-6 pb-36 md:pb-12 flex flex-col gap-4">
        {/* Confirmation Banner */}
        {submittedOrderId && (
          <div className="rounded-lg bg-light-primary text-light-on-primary p-3.5 flex items-start gap-2.5 shadow-md">
            <span className="material-symbols-outlined text-[22px] shrink-0" aria-hidden="true">
              schedule
            </span>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-body text-title-md">Pesanan Tercatat ({submittedOrderId})</p>
                <span className="px-2 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
                  Status: Booking
                </span>
              </div>
              <p className="font-body text-label-sm mt-1">
                Bukti bayar Anda telah diterima. Status akan berubah menjadi{' '}
                <strong>Lunas</strong> setelah divalidasi oleh Admin.
              </p>
              <button
                type="button"
                onClick={() => navigate('pemesan')}
                className="inline-block mt-2 px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm"
              >
                Lihat Daftar Pemesan
              </button>
            </div>
          </div>
        )}

        {/* Active Context Banner (Booking or Jastip) */}
        {checkoutContext && !submittedOrderId && (
          <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">{checkoutContext.title}</p>
              <p className="font-body text-label-sm text-light-on-surface truncate">
                {checkoutContext.items.join(' • ')}
              </p>
            </div>
            <span className="font-body text-label-lg text-light-primary tabular-nums shrink-0">
              {formatRp(checkoutContext.total)}
            </span>
          </div>
        )}

        {formError && (
          <p className="rounded-md bg-light-error-container text-light-on-error-container px-3 py-2 font-body text-label-sm">
            {formError}
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 md:gap-6 lg:gap-8 items-start">
        <form className="md:col-span-7 flex flex-col gap-3 rounded-xl md:bg-light-surface-container-low md:border md:border-light-outline-variant/60 md:p-5" onSubmit={(e) => e.preventDefault()}>
          <div className="flex flex-col gap-1">
            <label htmlFor="cust-name" className="font-body text-label-lg text-light-on-surface">
              Nama Lengkap
            </label>
            <input
              id="cust-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="cust-wa" className="font-body text-label-lg text-light-on-surface">
              Nomor WhatsApp
            </label>
            <input
              id="cust-wa"
              type="tel"
              value={wa}
              onChange={(e) => setWa(e.target.value)}
              required
              className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="cust-email" className="font-body text-label-lg text-light-on-surface">
              Email
            </label>
            <input
              id="cust-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="cust-addr" className="font-body text-label-lg text-light-on-surface">
              Alamat Pengiriman Lengkap
            </label>
            <textarea
              id="cust-addr"
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
              className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <label htmlFor="cust-city" className="font-body text-label-lg text-light-on-surface">
                Kota / Kec.
              </label>
              <input
                id="cust-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="cust-zip" className="font-body text-label-lg text-light-on-surface">
                Kode Pos
              </label>
              <input
                id="cust-zip"
                type="text"
                value={zip}
                onChange={(e) => setZip(e.target.value)}
                className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
              />
            </div>
          </div>
        </form>

        {/* Payment Method: Transfer Bank or QRIS */}
        <section className="md:col-span-5 flex flex-col gap-2.5 md:rounded-xl md:bg-light-surface-container-low md:border md:border-light-outline-variant/60 md:p-5">
          <h2 className="font-body text-title-md text-light-on-surface">Pilih Metode Pembayaran</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setPayMode('bank')}
              className={`py-2.5 px-3 rounded-lg font-body text-label-lg text-center inline-flex items-center justify-center gap-1.5 transition-colors ${
                payMode === 'bank'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                account_balance
              </span>
              <span>Transfer Rek. Bank</span>
            </button>
            <button
              type="button"
              onClick={() => setPayMode('qris')}
              className={`py-2.5 px-3 rounded-lg font-body text-label-lg text-center inline-flex items-center justify-center gap-1.5 transition-colors ${
                payMode === 'qris'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                qr_code_2
              </span>
              <span>QRIS</span>
            </button>
          </div>

          {/* Panel Transfer Bank */}
          {payMode === 'bank' ? (
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-body text-label-sm text-light-on-surface-variant">
                    Rekening Tujuan (Dari Admin)
                  </p>
                  <p className="font-body text-title-md text-light-on-surface">
                    {paymentSettings.bankName} •{' '}
                    <span className="font-mono tabular-nums">{paymentSettings.rekNo}</span>
                  </p>
                  <p className="font-body text-label-sm text-light-on-surface-variant">
                    a.n. {paymentSettings.rekHolder}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyRek}
                  className="px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0"
                >
                  {copied ? 'Tersalin' : 'Salin'}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex items-center gap-3">
              <div className="w-20 h-20 rounded-md bg-light-surface-container-lowest border border-light-outline-variant flex flex-col items-center justify-center shrink-0 overflow-hidden">
                {paymentSettings.qrisImageUrl ? (
                  <img
                    src={paymentSettings.qrisImageUrl}
                    alt="QRIS Bunawan Atelier"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[40px] text-light-primary" aria-hidden="true">
                      qr_code_2
                    </span>
                    <span className="font-mono text-label-sm text-light-on-surface-variant">
                      QRIS
                    </span>
                  </>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-body text-title-md text-light-on-surface">
                  QRIS {paymentSettings.rekHolder}
                </p>
                <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                  Pindai kode QRIS resmi ({paymentSettings.qrisFilename}), lalu unggah bukti bayar di bawah.
                </p>
              </div>
            </div>
          )}

          {/* Upload Bukti Bayar */}
          <div className="rounded-lg bg-light-surface-container-lowest border border-dashed border-light-primary/60 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-[20px] text-light-primary shrink-0" aria-hidden="true">
                  upload_file
                </span>
                <div className="min-w-0">
                  <p className="font-body text-label-lg text-light-on-surface">Upload Bukti Bayar</p>
                  <p className="font-body text-label-sm text-light-on-surface-variant truncate">
                    {proofFile ? `Terpilih: ${proofFile}` : 'Format JPG/PNG (maks. 5 MB)'}
                  </p>
                </div>
              </div>
              <label
                htmlFor="proof-upload"
                className="cursor-pointer px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm shrink-0"
              >
                Pilih File
              </label>
              <input
                id="proof-upload"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) setProofFile(file.name);
                }}
              />
            </div>
          </div>
          {/* Desktop Total & Submit */}
          <div className="hidden md:flex items-center justify-between gap-3 pt-3 mt-1 border-t border-light-outline-variant/50">
            <div>
              <p className="font-body text-label-sm text-light-on-surface-variant">Total Akhir</p>
              <p className="font-body text-headline-md text-light-primary tabular-nums">
                {formatRp(displayTotal)}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container active:scale-95 transition-transform duration-state-change"
            >
              <span>Kirim Bukti &amp; Pesan</span>
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                check
              </span>
            </button>
          </div>
        </section>
        </div>
      </main>

      {/* Mobile Floating Bottom Nav Above Submit Footer */}
      <MobileFloatingFooterDock
        activeScreen="pemesan"
        variant="pemesan"
        footerClassName="px-4 py-2.5 flex items-center justify-between gap-3"
      >
        <div>
          <p className="font-body text-label-sm text-light-on-surface-variant">Total Akhir</p>
          <p className="font-body text-headline-md text-light-primary tabular-nums">
            {formatRp(displayTotal)}
          </p>
        </div>
        <button
          type="button"
          onClick={handleSubmit}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container active:scale-95 transition-transform duration-state-change"
        >
          <span>Kirim Bukti &amp; Pesan</span>
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            check
          </span>
        </button>
      </MobileFloatingFooterDock>
    </div>
  );
}
