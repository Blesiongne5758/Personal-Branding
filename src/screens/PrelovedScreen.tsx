import React, { useEffect, useMemo, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { ProductPhotoLightbox } from '../components/ProductPhotoLightbox';
import { useAtelier } from '../context/AtelierContext';
import { formatRp, IMAGES } from '../data/initialData';
import { PrelovedItem } from '../types/atelier';
import { subscribeBalqisUiAction } from '../utils/balqisActions';
import { animateFlyToCart } from '../utils/flyToCart';

const CATS = ['Semua', 'Tas', 'Pakaian', 'Sepatu', 'Aksesoris'] as const;

function getPrelovedSku(id: number): string {
  return `PLV-${String(id).padStart(3, '0')}`;
}

export function PrelovedScreen() {
  const { navigate, preloved, cartCount, addToCart, showToast } = useAtelier();
  const [activeCat, setActiveCat] = useState<string>('Semua');
  const [detailItem, setDetailItem] = useState<PrelovedItem | null>(null);
  const [lightboxItem, setLightboxItem] = useState<PrelovedItem | null>(null);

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

  const handleBuyPreloved = (item: PrelovedItem, sourceId?: string) => {
    if (item.sold) {
      showToast('Produk preloved ini sudah terjual');
      return;
    }
    addToCart({
      name: `${item.name} (Preloved)`,
      variant: item.cond,
      price: item.price,
      qty: 1,
      img: item.img,
    });
    animateFlyToCart({
      sourceEl: sourceId ? document.getElementById(sourceId) : null,
      imageUrl: item.img,
    });
  };

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header */}
      <header className="sticky top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-light-surface/92 backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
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
            data-cart-target="true"
            onClick={() => navigate('cart')}
            aria-label="Tas Belanja"
            className="relative w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:text-light-primary transition-colors shrink-0"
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
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-3 md:pt-5 pb-[calc(env(safe-area-inset-bottom,0px)+28px)] md:pb-12 flex flex-col gap-4">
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
        <div className="flex items-center justify-between gap-2">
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
          <span className="font-body text-label-sm text-light-on-surface-variant shrink-0 tabular-nums">
            {filtered.length} item
          </span>
        </div>

        {/* 1-Column Preloved Gallery */}
        <section aria-label="Daftar Produk Preloved">
          {filtered.length === 0 ? (
            <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-6 text-center flex flex-col items-center gap-2">
              <span className="material-symbols-outlined text-[32px] text-light-primary">
                inventory_2
              </span>
              <p className="font-body text-title-md text-light-on-surface">
                Belum ada item di kategori ini
              </p>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Pilih kategori lain untuk melihat koleksi preloved yang tersedia.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:gap-6 max-w-2xl mx-auto">
              {filtered.map((item) => {
                const sku = getPrelovedSku(item.id);
                const imgContainerId = `preloved-prod-img-${item.id}`;
                return (
                  <article
                    key={item.id}
                    className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/70 shadow-sm overflow-hidden flex flex-col"
                  >
                    {/* Full-Frame Photo + Overlaid Liquid Glass Info Box */}
                    <div
                      id={imgContainerId}
                      onClick={() => setLightboxItem(item)}
                      className="relative aspect-[4/5] sm:aspect-[4/3] bg-light-surface-container-low overflow-hidden cursor-zoom-in"
                    >
                      <AtelierImage
                        src={item.img}
                        alt={item.name}
                        className={`w-full h-full object-cover ${
                          item.sold ? 'opacity-55 grayscale' : ''
                        }`}
                      />

                      {/* Top-left Condition / Status Badge */}
                      <span
                        className={`absolute top-3 left-3 z-10 px-2.5 py-1 rounded-full font-body text-[11px] font-semibold shadow-sm pointer-events-none ${
                          item.sold
                            ? 'bg-light-error-container text-light-on-error-container'
                            : 'bg-champagne-cream text-on-champagne-cream'
                        }`}
                      >
                        {item.sold ? 'Terjual' : item.cond}
                      </span>

                      {/* Top-right Full Preview Hint */}
                      <span
                        className="pointer-events-none absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-black/45 text-white flex items-center justify-center backdrop-blur-xs shadow-sm"
                        aria-hidden="true"
                      >
                        <span className="material-symbols-outlined text-[16px]">zoom_in</span>
                      </span>

                      {/* Liquid Glass Info Box Overlaid on Top of Photo */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="liquid-glass-card absolute bottom-3 inset-x-3 z-10 rounded-2xl p-3 sm:p-4 flex flex-col gap-2 cursor-default"
                      >
                        <div className="relative z-10 flex items-start justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="font-body text-[10px] font-semibold uppercase tracking-[0.1em] text-light-on-surface-variant truncate">
                              Preloved • {item.cat}
                            </p>
                            <h3 className="font-headline text-title-md sm:text-headline-md font-bold text-light-on-surface leading-snug line-clamp-2 drop-shadow-[0_1px_0_rgba(255,255,255,0.75)]">
                              {item.name}
                            </h3>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-body text-[10px] font-semibold uppercase tracking-[0.1em] text-light-on-surface-variant leading-none">
                              Harga
                            </p>
                            <p className="font-headline text-title-md sm:text-headline-md font-bold text-light-primary tabular-nums leading-tight drop-shadow-[0_1px_0_rgba(255,255,255,0.8)]">
                              {formatRp(item.price)}
                            </p>
                          </div>
                        </div>

                        <div className="relative z-10 flex items-center justify-between gap-2 pt-1.5 border-t border-light-on-surface/15 text-light-on-surface">
                          <span className="inline-flex items-center gap-1 font-body text-label-sm font-semibold tabular-nums">
                            <span
                              className="material-symbols-outlined text-[15px] text-light-primary"
                              aria-hidden="true"
                            >
                              inventory_2
                            </span>
                            {item.sold ? 'Stok Habis' : 'Stok: 1 pcs'}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-light-on-surface bg-light-surface-container-lowest/65 px-2 py-0.5 rounded-full border border-light-surface-container-lowest/80">
                            SKU: {sku}
                          </span>
                        </div>

                        {/* Centered Buy Button with Cart Icon */}
                        <div className="relative z-10 flex justify-center pt-0.5">
                          <button
                            type="button"
                            disabled={item.sold}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleBuyPreloved(item, imgContainerId);
                            }}
                            className={`min-w-[168px] sm:min-w-[200px] py-2.5 px-6 rounded-full font-body text-label-lg font-semibold shadow-lg inline-flex items-center justify-center gap-2 ${
                              item.sold
                                ? 'bg-light-surface-container-high text-light-on-surface-variant cursor-not-allowed'
                                : 'btn-shimmer bg-light-primary text-light-on-primary hover:bg-light-primary-container active:scale-95 transition-transform'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              shopping_cart
                            </span>
                            <span>{item.sold ? 'Terjual' : 'Beli'}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Tombol Detail Produk di Bawah Foto */}
                    <footer className="p-3 sm:p-3.5 bg-light-surface-container-lowest">
                      <button
                        type="button"
                        onClick={() => setDetailItem(item)}
                        className="w-full py-2.5 px-4 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-lg font-medium hover:border-light-primary hover:text-light-primary transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          visibility
                        </span>
                        <span>Detail Produk</span>
                      </button>
                    </footer>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Detail Produk Preloved Modal */}
      {detailItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail ${detailItem.name}`}
          onClick={() => setDetailItem(null)}
          className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/70 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div
              id={`preloved-modal-img-${detailItem.id}`}
              onClick={() => {
                setLightboxItem(detailItem);
              }}
              className="relative aspect-[4/3] bg-light-surface-container-low overflow-hidden cursor-zoom-in shrink-0"
            >
              <AtelierImage
                src={detailItem.img}
                alt={detailItem.name}
                className={`w-full h-full object-cover ${
                  detailItem.sold ? 'opacity-55 grayscale' : ''
                }`}
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setDetailItem(null);
                }}
                aria-label="Tutup detail"
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center backdrop-blur-xs hover:bg-black/70 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[11px] font-semibold shadow-sm pointer-events-none">
                {detailItem.sold ? 'Terjual' : detailItem.cond}
              </span>
            </div>

            <div className="p-4 overflow-y-auto flex flex-col gap-3">
              <div>
                <p className="font-body text-label-sm text-light-primary">
                  Kurasi Preloved • {detailItem.cat}
                </p>
                <h2 className="font-headline text-headline-md text-light-on-surface mt-0.5">
                  {detailItem.name}
                </h2>
                <p className="font-headline text-headline-md font-bold text-light-primary tabular-nums mt-1">
                  {formatRp(detailItem.price)}
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-3 text-body-sm">
                <div>
                  <dt className="font-body text-label-sm text-light-on-surface-variant">Kode SKU</dt>
                  <dd className="font-mono text-mono-sm font-semibold text-light-on-surface">
                    {getPrelovedSku(detailItem.id)}
                  </dd>
                </div>
                <div>
                  <dt className="font-body text-label-sm text-light-on-surface-variant">Stok</dt>
                  <dd className="font-body text-label-lg text-light-on-surface">
                    {detailItem.sold ? 'Terjual (0 pcs)' : '1 pcs (Eksklusif)'}
                  </dd>
                </div>
                <div>
                  <dt className="font-body text-label-sm text-light-on-surface-variant">Kondisi</dt>
                  <dd className="font-body text-label-lg text-light-on-surface">{detailItem.cond}</dd>
                </div>
                <div>
                  <dt className="font-body text-label-sm text-light-on-surface-variant">Kategori</dt>
                  <dd className="font-body text-label-lg text-light-on-surface">{detailItem.cat}</dd>
                </div>
              </dl>

              <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                Item preloved kurasi pribadi Bunawan Atelier, telah melalui pengecekan keaslian
                dan perawatan sebelum dikirim. Karena stok hanya 1 pcs, varian mengikuti kondisi
                fisik item ini.
              </p>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDetailItem(null)}
                  className="px-4 py-2.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-lg hover:border-light-primary transition-colors"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={detailItem.sold}
                  onClick={() => {
                    handleBuyPreloved(detailItem, `preloved-modal-img-${detailItem.id}`);
                    setDetailItem(null);
                  }}
                  className={`flex-1 py-2.5 px-5 rounded-full font-body text-label-lg font-semibold inline-flex items-center justify-center gap-2 ${
                    detailItem.sold
                      ? 'bg-light-surface-container-high text-light-on-surface-variant cursor-not-allowed'
                      : 'btn-shimmer bg-light-primary text-light-on-primary shadow-md hover:bg-light-primary-container active:scale-95 transition-transform'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    shopping_cart
                  </span>
                  <span>{detailItem.sold ? 'Terjual' : 'Beli'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Photo Preview Lightbox */}
      <ProductPhotoLightbox
        open={Boolean(lightboxItem)}
        images={lightboxItem ? [lightboxItem.img] : []}
        initialIndex={0}
        title={lightboxItem?.name || 'Preloved'}
        actionLabel={lightboxItem ? 'Lihat Detail Produk' : undefined}
        onAction={
          lightboxItem
            ? () => {
                const chosen = lightboxItem;
                setLightboxItem(null);
                setDetailItem(chosen);
              }
            : undefined
        }
        onClose={() => setLightboxItem(null)}
      />
    </div>
  );
}

