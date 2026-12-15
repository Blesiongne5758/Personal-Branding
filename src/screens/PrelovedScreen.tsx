import React, { useEffect, useMemo, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { useAtelier } from '../context/AtelierContext';
import { formatRp, IMAGES } from '../data/initialData';
import { getFrameScaleClass } from '../utils/imageTransform';
import { subscribeBalqisUiAction } from '../utils/balqisActions';

const CATS = ['Semua', 'Tas', 'Pakaian', 'Sepatu', 'Aksesoris'] as const;

export function PrelovedScreen() {
  const { navigate, preloved, cartCount, addToCart } = useAtelier();
  const [activeCat, setActiveCat] = useState<string>('Semua');

  useEffect(() => {
    return subscribeBalqisUiAction((evt) => {
      if (evt.type !== 'preloved-control') return;
      if (evt.category) setActiveCat(evt.category);
    });
  }, []);

  const filtered = useMemo(
    () =>
      activeCat === 'Semua'
        ? preloved
        : preloved.filter((i) => i.cat === activeCat),
    [preloved, activeCat]
  );

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header (Mobile) */}
      <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-7xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center justify-between gap-2">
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
              <p className="font-body text-label-sm text-light-primary">Kurasi Pribadi Bunawan Atelier</p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Koleksi Preloved
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('cart')}
            aria-label="Tas Belanja"
            className="md:hidden relative w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              shopping_bag
            </span>
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-light-primary text-light-on-primary font-mono text-label-sm flex items-center justify-center tabular-nums">
              {cartCount}
            </span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-3 md:pt-5 pb-48 md:pb-12 flex flex-col gap-4">
        {/* Intro Banner */}
        <section className="rounded-xl bg-glass-surface text-on-glass-surface p-3.5 flex items-center gap-3 shadow-md">
          <AtelierImage
            src={IMAGES.bag}
            alt="Preloved Luxury"
            className="w-16 h-16 rounded-lg object-cover border-2 border-champagne-cream shrink-0"
          />
          <div className="min-w-0 flex-1">
            <span className="inline-flex px-2 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
              100% Autentik
            </span>
            <h2 className="font-body text-title-md text-on-glass-surface mt-1">
              Preloved Terawat &amp; Bersih
            </h2>
            <p className="font-body text-label-sm text-on-glass-surface/85">
              Stok masing-masing hanya 1 pcs.
            </p>
          </div>
        </section>

        {/* Category Filters */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {CATS.map((c) => {
            const isAct = c === activeCat;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setActiveCat(c)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full font-body text-label-lg transition-colors duration-state-change ${
                  isAct
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
                }`}
              >
                {c}
              </button>
            );
          })}
        </div>

        {/* 2-Column Preloved Grid */}
        <section aria-label="Daftar Produk Preloved">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-5 items-stretch">
            {filtered.map((item) => (
              <article
                key={item.id}
                className="h-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-square bg-light-surface-container-low flex items-center justify-center p-1.5 overflow-hidden">
                    <AtelierImage
                      src={item.img}
                      alt={item.name}
                      className={`${getFrameScaleClass(item.photoScaleMode)} rounded-sm ${
                        item.sold ? 'opacity-55 grayscale' : ''
                      }`}
                    />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
                      {item.sold ? 'Terjual' : item.cond}
                    </span>
                  </div>
                  <div className="p-2.5">
                    <p className="font-body text-label-sm text-light-on-surface-variant">
                      {item.cat}
                    </p>
                    <h3 className="font-body text-title-md text-light-on-surface leading-snug mt-0.5">
                      {item.name}
                    </h3>
                  </div>
                </div>
                <footer className="px-2.5 pb-2.5 flex items-center justify-between gap-1">
                  <span className="font-body text-label-lg text-light-primary tabular-nums">
                    {formatRp(item.price)}
                  </span>
                  <button
                    type="button"
                    disabled={item.sold}
                    onClick={() =>
                      addToCart({
                        name: `${item.name} (Preloved)`,
                        variant: item.cond,
                        price: item.price,
                        qty: 1,
                        img: item.img,
                      })
                    }
                    className={`px-2.5 py-1 rounded-full font-body text-label-sm whitespace-nowrap ${
                      item.sold
                        ? 'bg-light-surface-container-high text-light-on-surface-variant cursor-not-allowed'
                        : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container active:scale-95 transition-transform'
                    }`}
                  >
                    {item.sold ? 'Sold' : '+ Tas'}
                  </button>
                </footer>
              </article>
            ))}
          </div>
        </section>
      </main>

      {/* Mobile Floating Bottom Navigation Above Footer */}
      <MobileFloatingFooterDock activeScreen="preloved" variant="store" />
    </div>
  );
}
