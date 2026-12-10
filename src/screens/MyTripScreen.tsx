import React, { useMemo, useState } from 'react';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { OpenSourceMap } from '../components/OpenSourceMap';
import { useAtelier } from '../context/AtelierContext';
import { formatRp } from '../data/initialData';

export function MyTripScreen() {
  const { goBack, navigate, trips, tripPosts } = useAtelier();
  const [activeFilter, setActiveFilter] = useState<string>('all');

  const filteredTrips = useMemo(
    () => (activeFilter === 'all' ? trips : trips.filter((t) => t.key === activeFilter)),
    [trips, activeFilter]
  );

  const badgeLabel =
    activeFilter === 'all'
      ? 'Semua Rute'
      : `Rute ${trips.find((t) => t.key === activeFilter)?.city || activeFilter}`;

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header (Mobile) */}
      <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-7xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => goBack('jastip')}
              aria-label="Kembali ke Pemesanan Jastip"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">Jadwal &amp; Rute Jastip</p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                My Trip
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
              {trips.length} Trip Aktif
            </span>
            <button
              type="button"
              onClick={() => navigate('post-trip')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm font-semibold shadow-sm hover:bg-light-primary-container transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                add_location_alt
              </span>
              <span>Post Trip</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-3 md:pt-6 pb-48 md:pb-12 flex flex-col gap-4">
        {/* Interactive Trip Route Map */}
        <section
          aria-label="Peta Rute Perjalanan Jastip"
          className="rounded-xl bg-glass-surface text-on-glass-surface p-3.5 flex flex-col gap-3 shadow-md"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="material-symbols-outlined text-[18px] text-champagne-cream shrink-0"
                aria-hidden="true"
              >
                flight_takeoff
              </span>
              <h2 className="font-body text-title-md text-on-glass-surface truncate">
                Peta Rute &amp; Tujuan
              </h2>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0">
              {badgeLabel}
            </span>
          </div>

          <OpenSourceMap
            trips={trips}
            selectedTripKey={activeFilter}
            onSelectTrip={(key) => setActiveFilter(key)}
            tripPosts={tripPosts}
            onSelectTripPost={(postId) => navigate('post-trip', { postId })}
            showRoutes
            heightClass="h-56 md:h-72 lg:h-80"
          />

          <p className="font-body text-label-sm text-on-glass-surface/85">
            Ketuk pin tujuan pada peta interaktif untuk melihat jadwal Jastip, atau klik <strong>Post Trip</strong> di atas untuk memposting foto &amp; koordinat GPS lokasi Anda ke peta publik ({tripPosts.length} foto terpin).
          </p>
        </section>

        {/* Trip Filter Chips */}
        <section
          aria-label="Filter Tujuan Trip"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
        >
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={`shrink-0 px-3.5 py-1.5 rounded-full font-body text-label-lg transition-colors ${
              activeFilter === 'all'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
            }`}
          >
            Semua Trip
          </button>
          {trips.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveFilter(t.key)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full font-body text-label-lg transition-colors ${
                activeFilter === t.key
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
              }`}
            >
              {t.city}
            </button>
          ))}
        </section>

        {/* Itinerary & Jastip Integration List */}
        <section aria-label="Jadwal Perjalanan dan Tujuan" className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-5">
          {filteredTrips.map((t) => (
            <article
              key={t.id}
              className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm flex flex-col gap-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-body text-label-sm text-light-primary">{t.dates}</p>
                  <h3 className="font-headline text-headline-md text-light-on-surface truncate">
                    {t.dest}
                  </h3>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-body text-label-sm shrink-0 ${
                    t.open
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-champagne-cream text-on-champagne-cream'
                  }`}
                >
                  {t.open ? 'Open PO' : 'Segera'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-light-on-surface-variant font-body text-label-sm">
                <span className="px-2 py-0.5 rounded-md bg-light-surface-container-low">
                  Tutup PO: {t.closePo}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-light-surface-container-low">
                  Tiba: {t.eta}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-light-surface-container-low text-light-primary tabular-nums">
                  Fee {formatRp(t.fee)}/item
                </span>
              </div>

              <div className="flex flex-col gap-2 pt-1 border-t border-light-outline-variant/40">
                <p className="font-body text-label-lg text-light-on-surface">
                  Jadwal Titik Tujuan:
                </p>
                {t.stops.map((s, idx) => (
                  <div key={idx} className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-light-surface-container-high text-light-primary flex items-center justify-center shrink-0 mt-0.5">
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                        location_on
                      </span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-body text-label-lg text-light-on-surface truncate">
                          {s.place}
                        </p>
                        <span className="font-body text-label-sm text-light-primary shrink-0">
                          {s.day}
                        </span>
                      </div>
                      <p className="font-body text-label-sm text-light-on-surface-variant">
                        {s.note}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => navigate('jastip', { tripKey: t.key })}
                className="w-full py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg text-center hover:bg-light-primary-container transition-colors duration-state-change"
              >
                Titip Barang di Trip {t.city}
              </button>
            </article>
          ))}
        </section>
      </main>

      {/* Mobile Floating Bottom Navigation Above Footer */}
      <MobileFloatingFooterDock activeScreen="home" variant="home" />
    </div>
  );
}
