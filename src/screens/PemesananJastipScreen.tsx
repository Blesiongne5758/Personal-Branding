import React, { useEffect, useMemo, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { OpenSourceMap } from '../components/OpenSourceMap';
import { useAtelier } from '../context/AtelierContext';
import { formatRp, IMAGES, isDomesticIndonesianTrip } from '../data/initialData';

export function PemesananJastipScreen() {
  const { params, navigate, trips, setCheckoutContext } = useAtelier();

  const [activeTripKey, setActiveTripKey] = useState(
    params.tripKey || trips[0]?.key || 'tokyo'
  );
  const [itemName, setItemName] = useState('Pegasus Tiara Collectible');
  const [itemVariant, setItemVariant] = useState('Limited Japan');
  const [itemPrice, setItemPrice] = useState<number>(495000);
  const [itemStore, setItemStore] = useState('');
  const [refPhoto, setRefPhoto] = useState('');
  const [qty, setQty] = useState(1);
  const [regionFilter, setRegionFilter] = useState<'all' | 'mancanegara' | 'domestik'>('all');

  const classifiedTrips = useMemo(
    () =>
      trips.map((t) => ({
        ...t,
        effectiveScope:
          t.regionScope || (isDomesticIndonesianTrip(t) ? 'domestik' : 'mancanegara'),
      })),
    [trips]
  );

  const domesticCount = useMemo(
    () => classifiedTrips.filter((t) => t.effectiveScope === 'domestik').length,
    [classifiedTrips]
  );
  const mancanegaraCount = useMemo(
    () => classifiedTrips.filter((t) => t.effectiveScope === 'mancanegara').length,
    [classifiedTrips]
  );

  const visibleTrips = useMemo(() => {
    if (regionFilter === 'all') return classifiedTrips;
    const filtered = classifiedTrips.filter((t) => t.effectiveScope === regionFilter);
    return filtered.length > 0 ? filtered : classifiedTrips;
  }, [classifiedTrips, regionFilter]);

  useEffect(() => {
    if (params.tripKey && trips.some((t) => t.key === params.tripKey)) {
      setActiveTripKey(params.tripKey);
    }
  }, [params.tripKey, trips]);

  useEffect(() => {
    if (visibleTrips.length > 0 && !visibleTrips.some((t) => t.key === activeTripKey)) {
      setActiveTripKey(visibleTrips[0].key);
    }
  }, [visibleTrips, activeTripKey]);

  const currentTrip = useMemo(
    () => visibleTrips.find((t) => t.key === activeTripKey) || trips[0] || null,
    [visibleTrips, trips, activeTripKey]
  );

  const estimatedTotal = ((Number(itemPrice) || 0) + (currentTrip?.fee || 0)) * qty;

  const handleQuickPick = (name: string, price: number, variant: string) => {
    setItemName(name);
    setItemPrice(price);
    setItemVariant(variant);
  };

  const handleContinue = () => {
    if (!currentTrip) return;
    setCheckoutContext({
      mode: 'jastip',
      title: `Jastip ${currentTrip.dest}`,
      items: [
        `${itemName || 'Titipan Jastip'} (${itemVariant || 'Standard'}) x${qty}`,
        `Fee Jastip ${currentTrip.city}: ${formatRp(currentTrip.fee)}/item`,
        'Biaya Penanganan Aplikasi: Rp 2.500 (belum termasuk ongkir)',
        ...(itemStore.trim() ? [`Toko: ${itemStore.trim()}`] : []),
      ],
      total: estimatedTotal + 2500,
    });
    navigate('checkout');
  };

  if (!currentTrip) {
    return (
      <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
        <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
          <div className="max-w-6xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('home')}
              aria-label="Kembali ke Home Showcase"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">Jasa Titip Resmi</p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Pemesanan Jastip
              </h1>
            </div>
          </div>
        </header>
        <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-12 flex flex-col items-center justify-center text-center gap-3 pb-48 md:pb-12">
          <span className="material-symbols-outlined text-[42px] text-light-primary" aria-hidden="true">
            flight_takeoff
          </span>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Belum Ada Jadwal Jastip Aktif
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Semua jadwal keberangkatan jastip sedang kosong. Silakan cek halaman My Trip atau jelajahi etalase kami.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('mytrip')}
              className="px-5 py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg"
            >
              Lihat My Trip
            </button>
            <button
              type="button"
              onClick={() => navigate('etalase', { cat: 'all' })}
              className="px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg"
            >
              Etalase Produk
            </button>
          </div>
        </main>
        <MobileFloatingFooterDock activeScreen="home" variant="home" />
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header (Mobile) */}
      <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-6xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigate('home')}
              aria-label="Kembali ke Home Showcase"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">Jasa Titip Resmi</p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Pemesanan Jastip
              </h1>
            </div>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0">
            {currentTrip.badge}
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 pt-3 md:pt-6 pb-52 md:pb-12 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5 lg:gap-8 items-start">
        <div className="md:col-span-6 flex flex-col gap-4">
        {/* Active Trip Banner */}
        <section
          aria-label="Jadwal Trip Jastip"
          className="rounded-xl bg-glass-surface text-on-glass-surface p-3.5 flex items-center gap-3 shadow-md"
        >
          <AtelierImage
            src={IMAGES.pony}
            alt="Jastip Little Pony & Koleksi"
            className="w-20 h-20 rounded-lg object-cover border-2 border-champagne-cream shrink-0"
          />
          <div className="min-w-0 flex-1 flex flex-col gap-1">
            <span className="inline-flex w-fit px-2 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
              {currentTrip.open ? 'Open Pre-Order' : 'Segera Dibuka'}
            </span>
            <h2 className="font-body text-title-md text-on-glass-surface">
              Jastip {currentTrip.dest}
            </h2>
            <p className="font-body text-label-sm text-on-glass-surface/85">
              Estimasi tiba: {currentTrip.eta} • Fee {formatRp(currentTrip.fee)}/item
            </p>
          </div>
        </section>

        {/* Country / Domestic Trip Selector */}
        <section className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-body text-title-md text-light-on-surface">
              Pilih Negara atau Domestik Tujuan
            </h2>
            {domesticCount > 0 && mancanegaraCount > 0 && (
              <div className="inline-flex items-center gap-1 p-0.5 rounded-full bg-light-surface-container-high border border-light-outline-variant/60">
                {(
                  [
                    { id: 'all', label: `Semua (${trips.length})` },
                    { id: 'mancanegara', label: `Negara (${mancanegaraCount})` },
                    { id: 'domestik', label: `Domestik (${domesticCount})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRegionFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-full font-body text-[11px] transition-colors ${
                      regionFilter === opt.id
                        ? 'bg-light-primary text-light-on-primary shadow-sm'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {visibleTrips.map((t) => {
              const isAct = t.key === currentTrip.key;
              const isDomestic = t.effectiveScope === 'domestik';
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTripKey(t.key)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full font-body text-label-lg transition-colors inline-flex items-center gap-1.5 ${
                    isAct
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    {isDomestic ? 'location_on' : 'public'}
                  </span>
                  <span>{t.dest}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                      isAct
                        ? 'bg-white/20 text-light-on-primary'
                        : 'bg-light-surface-container-lowest text-light-on-surface-variant'
                    }`}
                  >
                    {isDomestic ? 'Domestik' : 'Negara'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* My Destination & Interactive Map */}
        <section
          aria-label="My Destination Map"
          className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="material-symbols-outlined text-[18px] text-light-primary shrink-0"
                aria-hidden="true"
              >
                travel_explore
              </span>
              <h2 className="font-body text-title-md text-light-on-surface truncate">
                My Destination
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('mytrip')}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0 hover:bg-light-primary hover:text-light-on-primary transition-colors duration-state-change"
            >
              <span>Jadwal My Trip</span>
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>

          {/* Interactive Open-Source Map */}
          <OpenSourceMap
            trips={trips}
            selectedTripKey={currentTrip.key}
            onSelectTrip={(key) => setActiveTripKey(key)}
            showRoutes
            heightClass="h-48 md:h-52 lg:h-64"
          />

          {/* Selected Destination Info Card */}
          <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="font-body text-label-lg text-light-on-surface truncate">
                {currentTrip.spot}
              </p>
              <p className="font-body text-label-sm text-light-on-surface-variant truncate">
                Titik Kumpul Belanja • Tutup PO {currentTrip.closePo}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm shrink-0">
              {currentTrip.open ? 'Aktif' : 'Segera'}
            </span>
          </div>
        </section>
        </div>

        <div className="md:col-span-6 flex flex-col gap-4">
        {/* Popular Jastip Quick Picks */}
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="font-body text-title-md text-light-on-surface">Titipan Populer</h2>
            <span className="font-body text-label-sm text-light-on-surface-variant">
              Ketuk untuk isi otomatis
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() =>
                handleQuickPick('Pegasus Tiara Collectible', 495000, 'Limited Japan')
              }
              className="text-left rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-2 flex items-center gap-2 hover:border-light-primary"
            >
              <AtelierImage
                src={IMAGES.pony}
                alt="Pegasus Tiara"
                className="w-11 h-11 rounded-md object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="font-body text-label-sm text-light-on-surface truncate">
                  Pegasus Tiara
                </p>
                <p className="font-body text-label-sm text-light-primary tabular-nums">
                  Rp 495.000
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                handleQuickPick('Atelier Velvet Lip Set', 325000, 'Shade #04 Lavender')
              }
              className="text-left rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-2 flex items-center gap-2 hover:border-light-primary"
            >
              <AtelierImage
                src={IMAGES.beauty}
                alt="Velvet Lip Set"
                className="w-11 h-11 rounded-md object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="font-body text-label-sm text-light-on-surface truncate">
                  Velvet Lip Set
                </p>
                <p className="font-body text-label-sm text-light-primary tabular-nums">
                  Rp 325.000
                </p>
              </div>
            </button>
          </div>
        </section>

        {/* Custom Jastip Request Form */}
        <section className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex flex-col gap-2.5">
          <h2 className="font-body text-title-md text-light-on-surface">Detail Barang Titipan</h2>

          <div className="flex flex-col gap-1">
            <label htmlFor="jastip-name" className="font-body text-label-sm text-light-on-surface-variant">
              Nama Barang
            </label>
            <input
              id="jastip-name"
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="jastip-variant" className="font-body text-label-sm text-light-on-surface-variant">
                Varian / Ukuran
              </label>
              <input
                id="jastip-variant"
                type="text"
                value={itemVariant}
                onChange={(e) => setItemVariant(e.target.value)}
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="jastip-price" className="font-body text-label-sm text-light-on-surface-variant">
                Estimasi Harga (Rp)
              </label>
              <input
                id="jastip-price"
                type="number"
                value={itemPrice}
                onChange={(e) => setItemPrice(Number(e.target.value) || 0)}
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="jastip-store" className="font-body text-label-sm text-light-on-surface-variant">
              Toko / Link Referensi
            </label>
            <input
              id="jastip-store"
              type="text"
              value={itemStore}
              onChange={(e) => setItemStore(e.target.value)}
              placeholder={currentTrip.storePlaceholder}
              className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="material-symbols-outlined text-[18px] text-light-primary shrink-0" aria-hidden="true">
                add_photo_alternate
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant truncate">
                {refPhoto || 'Foto referensi (opsional)'}
              </span>
            </div>
            <label
              htmlFor="jastip-ref-upload"
              className="cursor-pointer px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0"
            >
              Upload Foto
            </label>
            <input
              id="jastip-ref-upload"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setRefPhoto(f.name);
              }}
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant/40">
            <span className="font-body text-label-lg text-light-on-surface">Jumlah Titipan</span>
            <div className="inline-flex items-center gap-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-full px-2 py-0.5">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Kurangi"
                className="w-6 h-6 rounded-full bg-light-surface-container-high flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  remove
                </span>
              </button>
              <span className="w-5 text-center font-body text-label-lg tabular-nums">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => q + 1)}
                aria-label="Tambah"
                className="w-6 h-6 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  add
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Desktop Summary & CTA */}
        <div className="hidden md:flex items-center justify-between gap-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-4">
          <div>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Estimasi + Fee Jastip
            </p>
            <p className="font-body text-headline-md text-light-primary tabular-nums">
              {formatRp(estimatedTotal)}
            </p>
            <p className="font-body text-[11px] text-light-on-surface-variant mt-0.5 tabular-nums">
              Belum termasuk ongkos kirim &amp; biaya penanganan aplikasi Rp 2.500
            </p>
          </div>
          <button
            type="button"
            onClick={handleContinue}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container transition-colors duration-state-change shrink-0"
          >
            <span>Lanjut Pemesan</span>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </div>
        </div>
      </main>

      {/* Mobile Floating Bottom Nav Above Jastip Footer */}
      <MobileFloatingFooterDock
        activeScreen="home"
        variant="home"
        footerClassName="px-4 py-2.5 flex items-center justify-between gap-3"
      >
        <div>
          <p className="font-body text-label-sm text-light-on-surface-variant">
            Estimasi + Fee Jastip
          </p>
          <p className="font-body text-headline-md text-light-primary tabular-nums">
            {formatRp(estimatedTotal)}
          </p>
          <p className="font-body text-[10px] text-light-on-surface-variant tabular-nums">
            + Biaya app Rp 2.500 &amp; ongkir
          </p>
        </div>
        <button
          type="button"
          onClick={handleContinue}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container transition-colors duration-state-change"
        >
          <span>Lanjut Pemesan</span>
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            arrow_forward
          </span>
        </button>
      </MobileFloatingFooterDock>
    </div>
  );
}
