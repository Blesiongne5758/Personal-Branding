import React, { useMemo, useState } from 'react';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { OpenSourceMap } from '../components/OpenSourceMap';
import { useAtelier } from '../context/AtelierContext';
import { extractTripCountry, formatRp, isDomesticIndonesianTrip } from '../data/initialData';

export function MyTripScreen() {
  const { goBack, navigate, trips, myTripSettings, tripPosts } = useAtelier();
  const [selectedPinKey, setSelectedPinKey] = useState<string>('all');
  const [activeScopeTab, setActiveScopeTab] = useState<'all' | 'mancanegara' | 'domestik'>('all');
  const [publicChoice, setPublicChoice] = useState<string>('all');

  const adminDisplayMode = myTripSettings?.displayMode || 'all';
  const adminSelectedCountries = myTripSettings?.selectedCountries || [];
  const adminSelectedDomesticCities = myTripSettings?.selectedDomesticCities || [];
  const showPublicFilter = Boolean(myTripSettings?.showCountryFilterOnPublicPage);

  // Trips allowed by Admin Settings (both Mancanegara Country Filter & Domestik Indonesian City Filter)
  const adminFilteredTrips = useMemo(() => {
    const allowedCountrySet = new Set(adminSelectedCountries.map((c) => c.trim().toLowerCase()));
    const allowedCitySet = new Set(adminSelectedDomesticCities.map((c) => c.trim().toLowerCase()));

    return trips.filter((t) => {
      const isDomestic = isDomesticIndonesianTrip(t);
      if (isDomestic) {
        if (adminDisplayMode === 'mancanegara') return false;
        if (allowedCitySet.size === 0) return true;
        return allowedCitySet.has(t.city.trim().toLowerCase());
      } else {
        if (adminDisplayMode === 'domestik') return false;
        if (allowedCountrySet.size === 0) return true;
        return allowedCountrySet.has(extractTripCountry(t).toLowerCase());
      }
    });
  }, [trips, adminDisplayMode, adminSelectedCountries, adminSelectedDomesticCities]);

  const effectiveScope = adminDisplayMode === 'all' ? activeScopeTab : adminDisplayMode;

  const scopeTrips = useMemo(() => {
    if (effectiveScope === 'mancanegara') {
      return adminFilteredTrips.filter((t) => !isDomesticIndonesianTrip(t));
    }
    if (effectiveScope === 'domestik') {
      return adminFilteredTrips.filter((t) => isDomesticIndonesianTrip(t));
    }
    return adminFilteredTrips;
  }, [adminFilteredTrips, effectiveScope]);

  const activeMancanegaraCountries = useMemo(() => {
    const seen = new Map<string, string>();
    for (const t of adminFilteredTrips) {
      if (isDomesticIndonesianTrip(t)) continue;
      const c = extractTripCountry(t);
      if (!seen.has(c.toLowerCase())) seen.set(c.toLowerCase(), c);
    }
    return Array.from(seen.values());
  }, [adminFilteredTrips]);

  const activeDomesticCities = useMemo(() => {
    const seen = new Map<string, string>();
    for (const t of adminFilteredTrips) {
      if (!isDomesticIndonesianTrip(t)) continue;
      const city = t.city.trim();
      if (!seen.has(city.toLowerCase())) seen.set(city.toLowerCase(), city);
    }
    return Array.from(seen.values());
  }, [adminFilteredTrips]);

  const filteredTrips = useMemo(() => {
    let base = scopeTrips;
    if (showPublicFilter && publicChoice !== 'all') {
      const targetLower = publicChoice.toLowerCase();
      base = base.filter((t) => {
        if (isDomesticIndonesianTrip(t)) {
          return t.city.trim().toLowerCase() === targetLower;
        }
        return extractTripCountry(t).toLowerCase() === targetLower;
      });
    }
    if (selectedPinKey !== 'all') {
      const pinMatched = base.filter((t) => t.key === selectedPinKey);
      if (pinMatched.length > 0) return pinMatched;
    }
    return base;
  }, [scopeTrips, showPublicFilter, publicChoice, selectedPinKey]);

  const badgeLabel =
    selectedPinKey !== 'all'
      ? `Rute ${adminFilteredTrips.find((t) => t.key === selectedPinKey)?.city || selectedPinKey}`
      : effectiveScope === 'domestik'
        ? adminSelectedDomesticCities.length > 0
          ? `Domestik: ${adminSelectedDomesticCities.join(', ')}`
          : 'Domestik Indonesia'
        : effectiveScope === 'mancanegara'
          ? adminSelectedCountries.length > 0
            ? `Mancanegara: ${adminSelectedCountries.join(', ')}`
            : 'Semua Negara Mancanegara'
          : 'Mancanegara & Domestik';

  const headerTitle =
    effectiveScope === 'domestik'
      ? 'My Trip Domestik'
      : effectiveScope === 'mancanegara'
        ? 'My Trip Mancanegara'
        : 'My Trip';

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
              <p className="font-body text-label-sm text-light-primary">
                Jadwal &amp; Rute Jastip Mancanegara &amp; Domestik
              </p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                {headerTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                public
              </span>
              <span>{scopeTrips.length} Trip Aktif</span>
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
          <div className="flex flex-wrap items-center justify-between gap-2">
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
            <div className="flex items-center gap-1.5 shrink-0">
              {selectedPinKey !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedPinKey('all')}
                  className="px-2.5 py-0.5 rounded-full bg-light-surface/20 text-on-glass-surface border border-white/25 font-body text-[11px] hover:bg-light-surface/30 transition-colors"
                >
                  Tampilkan Semua
                </button>
              )}
              <span className="px-2.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
                {badgeLabel}
              </span>
            </div>
          </div>

          <OpenSourceMap
            trips={scopeTrips}
            selectedTripKey={selectedPinKey}
            onSelectTrip={(key) => setSelectedPinKey((prev) => (prev === key ? 'all' : key))}
            tripPosts={tripPosts}
            onSelectTripPost={(postId) => navigate('post-trip', { postId })}
            showRoutes
            heightClass="h-56 md:h-72 lg:h-80"
          />

          <p className="font-body text-label-sm text-on-glass-surface/85">
            Ketuk pin tujuan pada peta untuk melihat jadwal Jastip Mancanegara &amp; Domestik, atau klik <strong>Post Trip</strong> untuk memposting foto &amp; koordinat GPS Anda ({tripPosts.length} foto terpin).
          </p>
        </section>

        {/* Scope Tabs when Admin Display Mode = 'all' */}
        {adminDisplayMode === 'all' && (
          <section
            aria-label="Pilihan Kategori Wilayah My Trip"
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <div className="inline-flex items-center gap-1 rounded-full bg-light-surface-container-high p-1 border border-light-outline-variant/60">
              {[
                { id: 'all' as const, label: `Semua (${adminFilteredTrips.length})` },
                {
                  id: 'mancanegara' as const,
                  label: `Mancanegara (${adminFilteredTrips.filter((t) => !isDomesticIndonesianTrip(t)).length})`,
                },
                {
                  id: 'domestik' as const,
                  label: `Domestik Indonesia (${adminFilteredTrips.filter((t) => isDomesticIndonesianTrip(t)).length})`,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveScopeTab(tab.id);
                    setSelectedPinKey('all');
                    setPublicChoice('all');
                  }}
                  className={`px-3.5 py-1 rounded-full font-body text-label-sm font-semibold transition-colors ${
                    activeScopeTab === tab.id
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="font-body text-[11px] text-light-on-surface-variant">
              Filter negara &amp; kota Indonesia diatur di Pengaturan Admin
            </span>
          </section>
        )}

        {/* Active Regions Summary Bar (Controlled in Admin Settings) */}
        <section
          aria-label="Wilayah Negara dan Kota Aktif"
          className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 px-3.5 py-2.5 flex flex-col gap-2"
        >
          {effectiveScope !== 'domestik' && (
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="inline-flex items-center gap-1 font-body text-label-sm font-semibold text-light-primary mr-1">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  public
                </span>
                <span>Mancanegara Aktif:</span>
              </span>
              {activeMancanegaraCountries.length === 0 ? (
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  {adminSelectedCountries.length > 0
                    ? adminSelectedCountries.join(', ')
                    : 'Tidak ada jadwal mancanegara'}
                </span>
              ) : (
                activeMancanegaraCountries.map((country) => (
                  <span
                    key={country}
                    className="px-2.5 py-0.5 rounded-full bg-champagne-cream/75 text-on-champagne-cream font-body text-[11px] font-semibold"
                  >
                    {country}
                  </span>
                ))
              )}
            </div>
          )}

          {effectiveScope !== 'mancanegara' && (
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="inline-flex items-center gap-1 font-body text-label-sm font-semibold text-emerald-700 mr-1">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  location_city
                </span>
                <span>Domestik Indonesia Aktif:</span>
              </span>
              {activeDomesticCities.length === 0 ? (
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  {adminSelectedDomesticCities.length > 0
                    ? adminSelectedDomesticCities.join(', ')
                    : 'Tidak ada jadwal kota Indonesia'}
                </span>
              ) : (
                activeDomesticCities.map((city) => (
                  <span
                    key={city}
                    className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 font-body text-[11px] font-semibold"
                  >
                    {city}
                  </span>
                ))
              )}
            </div>
          )}
        </section>

        {/* Optional Visitor Country / City Chips (Only Shown When Admin Explicitly Enables It) */}
        {showPublicFilter &&
          ((effectiveScope === 'domestik' ? activeDomesticCities : activeMancanegaraCountries).length > 1 ||
            (effectiveScope === 'all' &&
              activeMancanegaraCountries.length + activeDomesticCities.length > 1)) && (
            <section
              aria-label="Filter Negara dan Kota Tujuan"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  setPublicChoice('all');
                  setSelectedPinKey('all');
                }}
                className={`shrink-0 px-3.5 py-1.5 rounded-full font-body text-label-lg transition-colors ${
                  publicChoice === 'all'
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
                }`}
              >
                Semua Pilihan
              </button>
              {effectiveScope !== 'domestik' &&
                activeMancanegaraCountries.map((country) => {
                  const active = publicChoice.toLowerCase() === country.toLowerCase();
                  return (
                    <button
                      key={`pub-country-${country}`}
                      type="button"
                      onClick={() => {
                        setPublicChoice(country);
                        setSelectedPinKey('all');
                      }}
                      className={`shrink-0 px-3.5 py-1.5 rounded-full font-body text-label-lg transition-colors ${
                        active
                          ? 'bg-light-primary text-light-on-primary shadow-sm'
                          : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
                      }`}
                    >
                      {country}
                    </button>
                  );
                })}
              {effectiveScope !== 'mancanegara' &&
                activeDomesticCities.map((city) => {
                  const active = publicChoice.toLowerCase() === city.toLowerCase();
                  return (
                    <button
                      key={`pub-city-${city}`}
                      type="button"
                      onClick={() => {
                        setPublicChoice(city);
                        setSelectedPinKey('all');
                      }}
                      className={`shrink-0 px-3.5 py-1.5 rounded-full font-body text-label-lg transition-colors ${
                        active
                          ? 'bg-emerald-700 text-white shadow-sm'
                          : 'bg-light-surface-container-high text-light-on-surface-variant border border-emerald-500/40'
                      }`}
                    >
                      {city} (ID)
                    </button>
                  );
                })}
            </section>
          )}

        {/* Itinerary & Jastip Integration List */}
        {filteredTrips.length === 0 ? (
          <section className="rounded-xl bg-light-surface-container-low border border-dashed border-light-outline-variant p-6 text-center flex flex-col items-center gap-2">
            <span
              className="material-symbols-outlined text-[36px] text-light-primary/75"
              aria-hidden="true"
            >
              travel_explore
            </span>
            <p className="font-headline text-title-lg text-light-on-surface">
              Belum Ada Jadwal Trip untuk Wilayah Terpilih
            </p>
            <p className="font-body text-label-sm text-light-on-surface-variant max-w-md">
              Pilihan filter negara Mancanegara dan kota di Indonesia diatur melalui Pengaturan Admin. Anda tetap dapat melihat foto trip di Post Trip Map atau koleksi etalase.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => navigate('post-trip')}
                className="px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm font-semibold"
              >
                Buka Post Trip Map
              </button>
              <button
                type="button"
                onClick={() => navigate('etalase', { cat: 'all' })}
                className="px-4 py-2 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold"
              >
                Lihat Etalase
              </button>
            </div>
          </section>
        ) : (
          <section
            aria-label="Jadwal Perjalanan Mancanegara dan Domestik"
            className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-5"
          >
            {filteredTrips.map((t) => {
              const isDomestic = isDomesticIndonesianTrip(t);
              const tripCountry = extractTripCountry(t);
              return (
                <article
                  key={t.id}
                  className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm flex flex-col gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-body text-[11px] font-semibold ${
                            isDomestic
                              ? 'bg-emerald-500/15 text-emerald-800'
                              : 'bg-light-primary/10 text-light-primary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                            {isDomestic ? 'location_city' : 'public'}
                          </span>
                          <span>
                            {isDomestic ? `Domestik · ${t.city}` : `Mancanegara · ${tripCountry}`}
                          </span>
                        </span>
                        <p className="font-body text-label-sm text-light-primary">{t.dates}</p>
                      </div>
                      <h3 className="font-headline text-headline-md text-light-on-surface truncate mt-0.5">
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
                    Titip Barang di Trip {t.city} ({isDomestic ? 'Indonesia' : tripCountry})
                  </button>
                </article>
              );
            })}
          </section>
        )}
      </main>

      {/* Mobile Floating Bottom Navigation Above Footer */}
      <MobileFloatingFooterDock activeScreen="home" variant="home" />
    </div>
  );
}
