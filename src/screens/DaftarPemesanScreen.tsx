import React, { useMemo, useState } from 'react';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { useAtelier } from '../context/AtelierContext';

export function DaftarPemesanScreen() {
  const { navigate, orders } = useAtelier();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.items.some((i) => i.toLowerCase().includes(q))
    );
  }, [orders, query]);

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
              <p className="font-body text-label-sm text-light-primary">Antrean Publik</p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Daftar Pemesan
              </h1>
            </div>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0 tabular-nums">
            {orders.length} Pemesan
          </span>
        </div>
      </header>

      {/* Public Order List (Name, Ordered Items & Status ONLY) */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 pt-3 md:pt-5 pb-28 md:pb-12 flex flex-col gap-3">
        {/* Search Bar */}
        <div className="flex items-center gap-2 px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant/60">
          <span
            className="material-symbols-outlined text-[18px] text-light-on-surface-variant shrink-0"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama pemesan..."
            className="w-full bg-transparent border-none p-0 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-0"
          />
        </div>

        {/* Privacy Notice */}
        <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/50 px-3 py-2 flex items-center gap-2">
          <span className="material-symbols-outlined text-[16px] text-light-primary shrink-0" aria-hidden="true">
            shield
          </span>
          <p className="font-body text-label-sm text-light-on-surface-variant">
            Hanya menampilkan nama pemesan, pesanan, dan status (Booking / Lunas).
          </p>
        </div>

        {/* Order List */}
        <section aria-label="Daftar Nama Pemesan dan Pesanannya" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((order, idx) => {
            const isLunas = order.status === 'Lunas';
            return (
              <article
                key={order.id}
                className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-3 shadow-sm flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <h2 className="font-body text-title-md text-light-on-surface truncate">
                      {order.name}
                    </h2>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-body text-label-sm shrink-0 ${
                      isLunas
                        ? 'bg-light-primary text-light-on-primary'
                        : 'bg-champagne-cream text-on-champagne-cream'
                    }`}
                  >
                    {order.status}
                  </span>
                </div>
                <div className="pl-9 flex flex-col gap-1">
                  <p className="font-body text-label-sm text-light-primary">Pesanan:</p>
                  <ul className="flex flex-col gap-0.5">
                    {order.items.map((it, i) => (
                      <li key={i} className="font-body text-body-md text-light-on-surface-variant">
                        • {it}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </section>
      </main>

      {/* Mobile Floating Bottom Navigation Above Footer */}
      <MobileFloatingFooterDock activeScreen="pemesan" variant="pemesan" />
    </div>
  );
}
