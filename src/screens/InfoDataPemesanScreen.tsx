import React, { useEffect, useMemo, useState } from 'react';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { OpenSourceMap } from '../components/OpenSourceMap';
import { useAtelier } from '../context/AtelierContext';
import { formatRp } from '../data/initialData';
import { downloadQrisImage, generateFallbackQrisDataUrl } from '../utils/qrisExport';
import { subscribeBalqisUiAction } from '../utils/balqisActions';

export function InfoDataPemesanScreen() {
  const {
    goBack,
    navigate,
    params,
    cartTotal,
    cartSubtotal,
    shippingFee,
    shippingCouriers,
    shippingSettings,
    checkoutContext,
    paymentSettings,
    submitOrder,
    showToast,
  } = useAtelier();

  const [name, setName] = useState('Nadia Putri Maharani');
  const [wa, setWa] = useState('0812-8490-3321');
  const [email, setEmail] = useState('nadia.putri@mail.id');
  const [address, setAddress] = useState('Jl. Kemang Raya No. 48, Jakarta Selatan');
  const [city, setCity] = useState('Jakarta Selatan');
  const [zip, setZip] = useState('12730');
  const [orderNote, setOrderNote] = useState('');
  const [locationCoords, setLocationCoords] = useState<{
    lat: number;
    lng: number;
    accuracy?: number;
    capturedAt: string;
    source: 'gps' | 'map';
  } | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [showGpsGuide, setShowGpsGuide] = useState(false);
  const [gpsPermStatus, setGpsPermStatus] = useState<
    'granted' | 'prompt' | 'denied' | 'unsupported' | 'insecure'
  >('prompt');

  const [payMode, setPayMode] = useState<'bank' | 'qris'>('bank');
  const [copied, setCopied] = useState(false);
  const [qrisZoomOpen, setQrisZoomOpen] = useState(false);
  const [qrisZoomScale, setQrisZoomScale] = useState<1 | 1.35>(1);
  const [savingQris, setSavingQris] = useState(false);
  const [proofFile, setProofFile] = useState<string>('');
  const [submittedOrderId, setSubmittedOrderId] = useState<string | null>(null);
  const [submittedCoords, setSubmittedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [submittedNote, setSubmittedNote] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const isCartCheckout = !checkoutContext || checkoutContext.mode === 'cart';

  const availableCouriers = useMemo(
    () =>
      shippingCouriers.filter(
        (c) => c.active && (c.category !== 'pickup' || shippingSettings.pickupEnabled)
      ),
    [shippingCouriers, shippingSettings.pickupEnabled]
  );

  const [selectedCourierId, setSelectedCourierId] = useState<string>(
    () => shippingSettings.defaultCourierId || availableCouriers[0]?.id || ''
  );

  useEffect(() => {
    if (
      availableCouriers.length > 0 &&
      !availableCouriers.some((c) => c.id === selectedCourierId)
    ) {
      const preferred =
        availableCouriers.find((c) => c.id === shippingSettings.defaultCourierId) ||
        availableCouriers.find((c) => c.isDefault) ||
        availableCouriers[0];
      if (preferred) setSelectedCourierId(preferred.id);
    }
  }, [availableCouriers, selectedCourierId, shippingSettings.defaultCourierId]);

  const selectedCourier = useMemo(
    () => availableCouriers.find((c) => c.id === selectedCourierId) || availableCouriers[0] || null,
    [availableCouriers, selectedCourierId]
  );

  const qualifiesFreeShipping =
    shippingSettings.freeShippingEnabled &&
    cartSubtotal >= (shippingSettings.freeShippingMinSubtotal || 0);

  const chosenShippingFee = isCartCheckout
    ? qualifiesFreeShipping
      ? 0
      : selectedCourier
        ? selectedCourier.rate
        : shippingFee
    : 0;

  const baseDisplayTotal = checkoutContext ? checkoutContext.total : cartTotal;
  const displayTotal = isCartCheckout
    ? Math.max(0, baseDisplayTotal - shippingFee + chosenShippingFee)
    : baseDisplayTotal;

  const resolvedQrisSrc = useMemo(() => {
    if (paymentSettings.qrisImageUrl) return paymentSettings.qrisImageUrl;
    return generateFallbackQrisDataUrl({
      rekHolder: paymentSettings.rekHolder,
      qrisFilename: paymentSettings.qrisFilename,
      amountLabel: displayTotal > 0 ? formatRp(displayTotal) : undefined,
    });
  }, [paymentSettings.qrisImageUrl, paymentSettings.rekHolder, paymentSettings.qrisFilename, displayTotal]);

  useEffect(() => {
    if (!qrisZoomOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQrisZoomOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [qrisZoomOpen]);

  const handleSaveQris = async () => {
    setSavingQris(true);
    try {
      await downloadQrisImage({
        qrisImageUrl: paymentSettings.qrisImageUrl,
        qrisFilename: paymentSettings.qrisFilename,
        rekHolder: paymentSettings.rekHolder,
        amountLabel: displayTotal > 0 ? formatRp(displayTotal) : undefined,
      });
      showToast('Kode QRIS berhasil disimpan ke perangkat');
    } finally {
      setSavingQris(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    if (!window.isSecureContext) {
      setGpsPermStatus('insecure');
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsPermStatus('unsupported');
      return;
    }

    let cancelled = false;
    let statusObj: PermissionStatus | null = null;
    const syncPerm = () => {
      if (!cancelled && statusObj) {
        setGpsPermStatus(statusObj.state);
        if (statusObj.state === 'denied') {
          setShowGpsGuide(true);
        }
      }
    };

    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          if (cancelled) return;
          statusObj = res;
          syncPerm();
          res.addEventListener?.('change', syncPerm);
        })
        .catch(() => {
          if (!cancelled) setGpsPermStatus('prompt');
        });
    }

    return () => {
      cancelled = true;
      statusObj?.removeEventListener?.('change', syncPerm);
    };
  }, []);

  const applyCapturedPosition = (pos: GeolocationPosition) => {
    const lat = Number(pos.coords.latitude.toFixed(6));
    const lng = Number(pos.coords.longitude.toFixed(6));
    const accuracy = Number.isFinite(pos.coords.accuracy)
      ? Math.round(pos.coords.accuracy)
      : undefined;
    const capturedAt = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setGpsPermStatus('granted');
    setLocationCoords({ lat, lng, accuracy, capturedAt, source: 'gps' });
    setShowMapPicker(true);
    setLocatingGps(false);
    showToast('Koordinat GPS perangkat berhasil disimpan');
  };

  const handleCaptureGps = () => {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setGpsPermStatus('insecure');
      setShowGpsGuide(true);
      setGpsError(
        'Akses GPS otomatis membutuhkan koneksi aman (HTTPS). Silakan tandai titik lokasi pengiriman Anda langsung di peta.'
      );
      setShowMapPicker(true);
      return;
    }
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsPermStatus('unsupported');
      setShowGpsGuide(true);
      setGpsError(
        'Browser atau perangkat Anda tidak mendukung akses lokasi GPS. Silakan tandai titik pengiriman pada peta.'
      );
      setShowMapPicker(true);
      return;
    }

    setLocatingGps(true);
    setGpsError(null);

    const handleGpsFailure = (err: GeolocationPositionError) => {
      setLocatingGps(false);
      if (err.code === err.PERMISSION_DENIED) {
        setGpsPermStatus('denied');
        setShowGpsGuide(true);
        setShowMapPicker(true);
        setGpsError(
          'Izin akses GPS ditolak browser. Aktifkan izin lokasi di pengaturan perangkat/browser Anda atau tandai titik lokasi langsung pada peta.'
        );
      } else if (err.code === err.POSITION_UNAVAILABLE) {
        setShowGpsGuide(true);
        setShowMapPicker(true);
        setGpsError(
          'Sinyal lokasi GPS tidak terdeteksi (misalnya di dalam ruangan). Pastikan GPS perangkat aktif atau ketuk peta untuk menandai titik pengiriman.'
        );
      } else if (err.code === err.TIMEOUT) {
        setShowGpsGuide(true);
        setShowMapPicker(true);
        setGpsError(
          'Waktu deteksi GPS habis. Coba ulangi di area terbuka atau ketuk peta secara manual untuk memilih titik pengiriman.'
        );
      } else {
        setShowMapPicker(true);
        setGpsError('Gagal membaca koordinat GPS perangkat. Gunakan peta sebagai alternatif.');
      }
    };

    navigator.geolocation.getCurrentPosition(
      applyCapturedPosition,
      (err) => {
        if (err.code === err.TIMEOUT || err.code === err.POSITION_UNAVAILABLE) {
          // Stage 2 fallback: allow Wi-Fi / network location when high-accuracy satellite times out indoors/on laptops
          navigator.geolocation.getCurrentPosition(
            applyCapturedPosition,
            handleGpsFailure,
            { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
          );
          return;
        }
        handleGpsFailure(err);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handlePickMapPoint = (lat: number, lng: number) => {
    const capturedAt = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setGpsError(null);
    setLocationCoords({ lat, lng, capturedAt, source: 'map' });
  };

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
      note: orderNote.trim() || undefined,
      ...(locationCoords
        ? {
            locationLat: locationCoords.lat,
            locationLng: locationCoords.lng,
            locationAccuracy: locationCoords.accuracy,
            locationCapturedAt: locationCoords.capturedAt,
            locationSource: locationCoords.source,
          }
        : {}),
      payment: payMode === 'bank' ? `Transfer Bank ${paymentSettings.bankName}` : 'QRIS',
      proof: proofFile || (payMode === 'qris' ? 'bukti_qris_pembeli.jpg' : 'bukti_transfer_pembeli.jpg'),
      ...(isCartCheckout && selectedCourier
        ? {
            shippingCourierId: selectedCourier.id,
            shippingCourierName: selectedCourier.name,
            shippingService: selectedCourier.serviceName,
            shippingFee: chosenShippingFee,
            overrideTotal: displayTotal,
          }
        : {}),
    });
    setSubmittedOrderId(created.id);
    setSubmittedNote(created.note || null);
    setSubmittedCoords(
      typeof created.locationLat === 'number' && typeof created.locationLng === 'number'
        ? { lat: created.locationLat, lng: created.locationLng }
        : null
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (params.autoAction === 'download-qris') {
      setPayMode('qris');
      void handleSaveQris();
    } else if (params.autoAction === 'select-qris') {
      setPayMode('qris');
    } else if (params.autoAction === 'select-bank') {
      setPayMode('bank');
    } else if (params.autoAction === 'copy-rek') {
      setPayMode('bank');
      void handleCopyRek();
    }
  }, [params.autoAction]);

  useEffect(() => {
    return subscribeBalqisUiAction((evt) => {
      if (evt.type !== 'checkout-control') return;
      if (evt.payMode) setPayMode(evt.payMode);
      if (evt.downloadQris) {
        setPayMode('qris');
        void handleSaveQris();
      }
      if (evt.copyRek) {
        setPayMode('bank');
        void handleCopyRek();
      }
      if (evt.captureGps) handleCaptureGps();
      if (evt.submitOrder) handleSubmit();
    });
  });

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
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 pt-3 md:pt-6 pb-52 md:pb-12 flex flex-col gap-4">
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
              {submittedCoords && (
                <p className="font-mono text-[11px] mt-1 opacity-90 tabular-nums">
                  Koordinat lokasi tersimpan: {submittedCoords.lat}, {submittedCoords.lng}
                </p>
              )}
              {submittedNote && (
                <p className="font-body text-label-sm mt-1 opacity-95 whitespace-pre-line">
                  Catatan: {submittedNote}
                </p>
              )}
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

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="cust-order-note" className="font-body text-label-lg text-light-on-surface">
                Catatan Pemesanan <span className="text-light-on-surface-variant font-normal">(Opsional)</span>
              </label>
              <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                {orderNote.length}/500
              </span>
            </div>
            <textarea
              id="cust-order-note"
              rows={2}
              maxLength={500}
              value={orderNote}
              onChange={(e) => setOrderNote(e.target.value)}
              placeholder="Contoh: request warna/ukuran, bungkus kado, kartu ucapan, atau patokan alamat untuk kurir..."
              className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/75 focus:border-light-primary focus:outline-none"
            />
          </div>

          {/* Device GPS Coordinate Capture & Usage Information */}
          <section
            aria-label="Titik Koordinat GPS Alamat & Informasi Perangkat"
            className="mt-2 pt-4 border-t border-light-outline-variant/60 flex flex-col gap-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-body text-title-md text-light-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-light-primary shrink-0" aria-hidden="true">
                    location_on
                  </span>
                  <span>Titik Lokasi &amp; GPS Perangkat</span>
                </h2>
                <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5 leading-relaxed">
                  Lampirkan koordinat lokasi rumah atau titik antar Anda agar pengiriman kurir lebih akurat (opsional).
                </p>
              </div>
              <button
                type="button"
                aria-expanded={showGpsGuide}
                onClick={() => setShowGpsGuide((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-primary font-body text-[11px] whitespace-nowrap shrink-0 hover:border-light-primary transition-colors"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  info
                </span>
                <span>{showGpsGuide ? 'Tutup Info GPS' : 'Info & Privasi GPS'}</span>
              </button>
            </div>

            {/* Live Device Permission Status */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-body text-light-on-surface-variant">
              <span className="inline-flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px] text-light-primary shrink-0" aria-hidden="true">
                  {gpsPermStatus === 'granted'
                    ? 'verified_user'
                    : gpsPermStatus === 'denied' || gpsPermStatus === 'insecure' || gpsPermStatus === 'unsupported'
                      ? 'gpp_maybe'
                      : 'privacy_tip'}
                </span>
                <span>
                  Status Perangkat:{' '}
                  <strong className="font-semibold text-light-on-surface">
                    {gpsPermStatus === 'granted'
                      ? 'Izin Lokasi Aktif'
                      : gpsPermStatus === 'denied'
                        ? 'Izin Lokasi Diblokir Browser'
                        : gpsPermStatus === 'insecure'
                          ? 'Membutuhkan Koneksi HTTPS'
                          : gpsPermStatus === 'unsupported'
                            ? 'GPS Browser Tidak Tersedia'
                            : 'Siap Meminta Izin Saat Diklik'}
                  </strong>
                </span>
              </span>
              {locationCoords && (
                <span className="font-mono text-light-primary tabular-nums">
                  {locationCoords.source === 'gps' ? 'GPS Perangkat' : 'Pin Manual'}
                </span>
              )}
            </div>

            {/* Primary GPS & Map Picker Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={locatingGps}
                onClick={handleCaptureGps}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm whitespace-nowrap hover:bg-light-primary-container transition-colors disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  my_location
                </span>
                <span>
                  {locatingGps
                    ? 'Mendeteksi Lokasi...'
                    : locationCoords
                      ? 'Perbarui via GPS Perangkat'
                      : 'Ambil Lokasi GPS Perangkat'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowMapPicker((prev) => !prev)}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-label-sm whitespace-nowrap hover:border-light-primary transition-colors"
              >
                <span className="material-symbols-outlined text-[17px] text-light-primary" aria-hidden="true">
                  pin_drop
                </span>
                <span>{showMapPicker ? 'Sembunyikan Frame Peta' : 'Tandai Titik di Peta'}</span>
              </button>
            </div>

            {/* Expandable Device GPS Usage, Privacy & Permission Help */}
            {showGpsGuide && (
              <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 flex flex-col gap-2 text-[12px] font-body text-light-on-surface-variant">
                <p className="font-semibold text-light-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                    shield
                  </span>
                  <span>Informasi Penggunaan GPS pada Perangkat</span>
                </p>
                <ul className="flex flex-col gap-1.5 leading-relaxed list-disc pl-4">
                  <li>
                    <strong className="text-light-on-surface">Aktif Hanya Saat Diminta:</strong> Lokasi (Latitude, Longitude, dan estimasi akurasi) hanya dibaca ketika Anda menekan tombol <em>Ambil Lokasi GPS Perangkat</em>—tidak ada pelacakan di latar belakang.
                  </li>
                  <li>
                    <strong className="text-light-on-surface">Tujuan Penyimpanan:</strong> Koordinat hanya disimpan bersama catatan pesanan ini agar kurir dan tim Bunawan Atelier menemukan lokasi antar secara akurat.
                  </li>
                  <li>
                    <strong className="text-light-on-surface">Jika Izin Diblokir di HP/Browser:</strong> Pada Android/Chrome ketuk ikon pengaturan di bilah URL lalu aktifkan <em>Lokasi</em> (dan pastikan GPS perangkat menyala). Pada iPhone/Safari buka <em>Pengaturan → Privasi → Layanan Lokasi → Safari Websites</em>.
                  </li>
                  <li>
                    <strong className="text-light-on-surface">Alternatif Tanpa GPS:</strong> Anda selalu dapat menandai titik pengiriman secara manual melalui peta interaktif atau mengirim pesanan tanpa koordinat.
                  </li>
                </ul>
              </div>
            )}

            {gpsError && (
              <div
                role="alert"
                className="rounded-xl bg-light-error-container text-light-on-error-container px-3 py-2 font-body text-[12px] flex items-start gap-2"
              >
                <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5" aria-hidden="true">
                  error_outline
                </span>
                <span>{gpsError}</span>
              </div>
            )}

            {/* Captured Coordinates Summary Row */}
            {locationCoords ? (
              <div className="rounded-xl bg-light-surface-container-lowest border border-light-primary/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="font-mono text-label-sm text-light-primary tabular-nums font-medium">
                    {locationCoords.lat}, {locationCoords.lng}
                  </p>
                  <p className="font-body text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
                    {locationCoords.source === 'gps' ? 'Dari GPS Perangkat' : 'Dari Pin Peta Manual'}
                    {typeof locationCoords.accuracy === 'number'
                      ? ` · Akurasi ±${locationCoords.accuracy} m`
                      : ''}
                    {` · Pukul ${locationCoords.capturedAt}`}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${locationCoords.lat}&mlon=${locationCoords.lng}#map=17/${locationCoords.lat}/${locationCoords.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface hover:border-light-primary font-body text-[11px] whitespace-nowrap transition-colors"
                  >
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      open_in_new
                    </span>
                    <span>Cek Peta</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setLocationCoords(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-error-container/70 text-light-on-error-container hover:bg-light-error-container font-body text-[11px] whitespace-nowrap transition-colors"
                  >
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      delete
                    </span>
                    <span>Hapus Pin</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="font-body text-[11px] text-light-on-surface-variant">
                Belum ada titik koordinat terpasang. Klik <strong>Ambil Lokasi GPS Perangkat</strong> atau <strong>Tandai Titik di Peta</strong> jika ingin melampirkan pin lokasi.
              </p>
            )}

            {/* Interactive Map Frame (Well-sized so tiles & controls never crowd or clip) */}
            {showMapPicker && (
              <div className="flex flex-col gap-1.5">
                <OpenSourceMap
                  trips={[]}
                  pickPinCoords={
                    locationCoords ? { lat: locationCoords.lat, lng: locationCoords.lng } : null
                  }
                  pickPinLabel="Titik Antar"
                  onPickLocation={handlePickMapPoint}
                  heightClass="h-56 sm:h-64 min-h-[224px]"
                />
                <p className="font-body text-[11px] text-light-on-surface-variant">
                  Ketuk atau klik area peta di atas untuk menempatkan atau memindahkan pin lokasi pengiriman Anda.
                </p>
              </div>
            )}
          </section>
        </form>

        {/* Payment Method: Transfer Bank or QRIS */}
        <section className="md:col-span-5 flex flex-col gap-2.5 md:rounded-xl md:bg-light-surface-container-low md:border md:border-light-outline-variant/60 md:p-5">
          {isCartCheckout && availableCouriers.length > 0 && (
            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2 mb-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-body text-title-md text-light-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                    local_shipping
                  </span>
                  <span>Pilih Ekspedisi</span>
                </h2>
                {qualifiesFreeShipping && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-body text-[10px] font-semibold">
                    Gratis Ongkir!
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-1.5 max-h-52 overflow-y-auto pr-0.5">
                {availableCouriers.map((c) => {
                  const isAct = selectedCourier?.id === c.id;
                  const effectiveRate = qualifiesFreeShipping ? 0 : c.rate;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCourierId(c.id)}
                      className={`w-full text-left rounded-lg border px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                        isAct
                          ? 'bg-light-primary/10 border-light-primary text-light-on-surface'
                          : 'bg-light-surface-container-low border-light-outline-variant/70 text-light-on-surface hover:border-light-primary/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-body text-label-sm font-semibold truncate">
                          {c.name} · {c.serviceName}
                        </p>
                        <p className="font-body text-[11px] text-light-on-surface-variant">
                          Estimasi {c.estimatedDays}
                          {c.codSupported ? ' · COD' : ''}
                          {c.insuranceAvailable ? ' · Asuransi' : ''}
                        </p>
                      </div>
                      <span className={`font-mono text-[12px] font-semibold tabular-nums shrink-0 ${effectiveRate === 0 ? 'text-emerald-700' : 'text-light-primary'}`}>
                        {effectiveRate === 0 ? 'Gratis' : formatRp(effectiveRate)}
                      </span>
                    </button>
                  );
                })}
              </div>
              {shippingSettings.handlingNote && (
                <p className="font-body text-[11px] text-light-on-surface-variant">
                  {shippingSettings.handlingNote}
                </p>
              )}
            </div>
          )}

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
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setQrisZoomScale(1);
                    setQrisZoomOpen(true);
                  }}
                  aria-label="Perbesar kode QRIS pembayaran"
                  className="group relative w-24 h-24 rounded-md bg-white border border-light-outline-variant flex items-center justify-center shrink-0 overflow-hidden cursor-zoom-in"
                >
                  {resolvedQrisSrc ? (
                    <img
                      src={resolvedQrisSrc}
                      alt={`QRIS ${paymentSettings.rekHolder}`}
                      draggable={false}
                      className="w-full h-full object-contain p-0.5 pointer-events-none select-none"
                    />
                  ) : (
                    <span className="material-symbols-outlined text-[40px] text-light-primary" aria-hidden="true">
                      qr_code_2
                    </span>
                  )}
                  <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                      zoom_in
                    </span>
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <p className="font-body text-title-md text-light-on-surface">
                    QRIS {paymentSettings.rekHolder}
                  </p>
                  <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                    Pindai kode QRIS resmi ({paymentSettings.qrisFilename}) atau simpan ke perangkat Anda, lalu unggah bukti bayar di bawah.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-light-outline-variant/40">
                <button
                  type="button"
                  onClick={() => {
                    setQrisZoomScale(1);
                    setQrisZoomOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm whitespace-nowrap shrink-0 hover:border-light-primary transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    zoom_in
                  </span>
                  <span>Perbesar QRIS</span>
                </button>
                <button
                  type="button"
                  disabled={savingQris}
                  onClick={() => void handleSaveQris()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    download
                  </span>
                  <span>{savingQris ? 'Menyimpan...' : 'Simpan QRIS'}</span>
                </button>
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
              <p className="font-body text-[11px] text-light-on-surface-variant tabular-nums">
                {checkoutContext?.mode === 'booking'
                  ? 'DP Booking Fitting / Custom (belum termasuk pelunasan & ongkir)'
                  : 'Termasuk biaya penanganan aplikasi Rp 2.500 (ongkir sesuai rincian)'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container active:scale-95 transition-transform duration-state-change shrink-0"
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

      {/* QRIS Zoom Lightbox & Download Modal */}
      {qrisZoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="qris-lightbox-title"
          onClick={() => setQrisZoomOpen(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm p-4 flex items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-light-surface text-light-on-surface border border-light-outline-variant shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
          >
            <header className="px-4 py-3 border-b border-light-outline-variant/50 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-body text-label-sm text-light-primary">Pindai atau Simpan Kode</p>
                <h2 id="qris-lightbox-title" className="font-body text-title-md text-light-on-surface truncate">
                  QRIS {paymentSettings.rekHolder}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setQrisZoomOpen(false)}
                aria-label="Tutup tampilan QRIS"
                className="w-8 h-8 rounded-full bg-light-surface-container-high text-light-on-surface flex items-center justify-center shrink-0 hover:bg-light-primary hover:text-light-on-primary transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <div className="p-4 overflow-y-auto flex flex-col items-center gap-3 bg-light-surface-container-low">
              <div className="w-full rounded-xl bg-white p-3 border border-slate-200 flex items-center justify-center overflow-auto max-h-[60vh]">
                {resolvedQrisSrc ? (
                  <img
                    src={resolvedQrisSrc}
                    alt={`QRIS ${paymentSettings.rekHolder}`}
                    draggable={false}
                    className={`object-contain transition-all duration-200 pointer-events-none select-none ${
                      qrisZoomScale > 1 ? 'w-[340px] sm:w-[400px] max-w-none' : 'max-h-[52vh] w-auto max-w-full'
                    }`}
                  />
                ) : null}
              </div>

              <div className="w-full flex items-center justify-between gap-2 text-slate-700">
                <span className="font-mono text-[11px] text-light-on-surface-variant truncate">
                  {paymentSettings.qrisFilename}
                </span>
                <span className="font-body text-label-lg text-light-primary tabular-nums shrink-0">
                  {formatRp(displayTotal)}
                </span>
              </div>
            </div>

            <footer className="px-4 py-3 border-t border-light-outline-variant/50 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setQrisZoomScale((s) => (s === 1 ? 1.35 : 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  {qrisZoomScale === 1 ? 'zoom_in' : 'zoom_out'}
                </span>
                <span>{qrisZoomScale === 1 ? 'Perbesar 135%' : 'Ukuran Normal'}</span>
              </button>
              <button
                type="button"
                disabled={savingQris}
                onClick={() => void handleSaveQris()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm whitespace-nowrap shrink-0 hover:bg-light-primary-container transition-colors disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  download
                </span>
                <span>{savingQris ? 'Menyimpan...' : 'Simpan Gambar QRIS'}</span>
              </button>
            </footer>
          </div>
        </div>
      )}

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
