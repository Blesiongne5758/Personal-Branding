import React, { useEffect, useMemo, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { getProductImages, ProductPhotoCarousel } from '../components/ProductPhotoCarousel';
import { ProductDetailBottomSheet } from '../components/ProductDetailBottomSheet';
import { ShareProductModal } from '../components/ShareProductModal';
import { useAtelier } from '../context/AtelierContext';
import { CATEGORY_META, formatRp } from '../data/initialData';
import { CategoryId, Product, ProductAvailability } from '../types/atelier';
import { animateFlyToCart } from '../utils/flyToCart';
import { getFrameScaleClass } from '../utils/imageTransform';

type CatFilter = 'all' | CategoryId;
type AvailFilter = 'all' | ProductAvailability;

export function EtalaseScreen() {
  const {
    params,
    navigate,
    products,
    hotCategories,
    cartCount,
    addToCart,
    favorites,
    toggleFavorite,
    showToast,
  } = useAtelier();
  const [shareProduct, setShareProduct] = useState<Product | null>(null);
  const [detailSheetProduct, setDetailSheetProduct] = useState<Product | null>(null);

  const resolveCat = (raw?: string): CatFilter => {
    if (!raw || raw === 'all') return 'all';
    return CATEGORY_META[raw as CategoryId] ? (raw as CategoryId) : 'all';
  };

  const [activeCat, setActiveCat] = useState<CatFilter>(resolveCat(params.cat));
  const [activeSub, setActiveSub] = useState<string>(params.sub || 'Semua');
  const [availFilter, setAvailFilter] = useState<AvailFilter>('all');
  const [searchTerm, setSearchTerm] = useState<string>(params.query || '');

  useEffect(() => {
    setActiveCat(resolveCat(params.cat));
    setActiveSub(params.sub || 'Semua');
    setSearchTerm(params.query || '');
  }, [params.cat, params.sub, params.query]);

  const catMeta = activeCat !== 'all' ? CATEGORY_META[activeCat] : null;
  const activeProducts = useMemo(() => {
    const base = products
      .filter((p) => p.active)
      .slice()
      .sort((a, b) => (b.postedAt ?? b.id) - (a.postedAt ?? a.id));
    return activeCat === 'all' ? base : base.filter((p) => p.catId === activeCat);
  }, [products, activeCat]);

  const spotlight = useMemo(
    () =>
      activeCat === 'all'
        ? activeProducts.find((p) => p.spotlight) || activeProducts[0] || products[0]
        : activeProducts[0] || products[0],
    [activeProducts, activeCat, products]
  );

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    let list = activeProducts;

    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.catLabel.toLowerCase().includes(q) ||
          p.sub.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.desc.toLowerCase().includes(q)
      );
    }

    if (activeCat !== 'all' && activeSub !== 'Semua') {
      const subMatches = list.filter((p) => p.sub === activeSub);
      if (subMatches.length > 0) list = subMatches;
    }

    if (availFilter !== 'all') {
      list = list.filter((p) => p.availability === availFilter);
    }

    return list;
  }, [activeProducts, activeCat, activeSub, availFilter, searchTerm]);

  const visibleHotCats = useMemo(
    () => hotCategories.filter((hc) => hc.active),
    [hotCategories]
  );

  const allCategoryTabs: { id: CatFilter; label: string; count: number }[] = useMemo(() => {
    const activeAll = products.filter((p) => p.active);
    return [
      { id: 'all', label: 'Semua Kategori', count: activeAll.length },
      ...(Object.keys(CATEGORY_META) as CategoryId[]).map((cid) => ({
        id: cid,
        label: CATEGORY_META[cid].title,
        count: activeAll.filter((p) => p.catId === cid).length,
      })),
    ];
  }, [products]);

  const headerTitle = searchTerm.trim()
    ? `Hasil: "${searchTerm}"`
    : catMeta
      ? catMeta.title
      : 'Semua Produk';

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
              <p className="font-body text-label-sm text-light-primary">Etalase Bunawan Atelier</p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                {headerTitle}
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

      {/* Main Scrollable Storefront */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-3 md:pt-5 pb-6 md:pb-12 flex flex-col gap-3.5 md:gap-5">
        {/* Product Search Filter Bar */}
        <div className="flex items-center gap-2 px-3 py-2 rounded-full bg-light-surface-container-lowest border border-light-outline-variant shadow-sm focus-within:border-light-primary">
          <span className="material-symbols-outlined text-[18px] text-light-primary shrink-0" aria-hidden="true">
            search
          </span>
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari produk, kategori, atau SKU..."
            aria-label="Filter pencarian produk"
            className="flex-1 bg-transparent border-none p-0 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-0"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Hapus pencarian"
              className="w-5 h-5 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface-variant hover:text-light-primary"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                close
              </span>
            </button>
          )}
        </div>

        {/* All Product Categories Tabs */}
        <div
          aria-label="Semua Kategori Produk"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
        >
          {allCategoryTabs.map((tab) => {
            const isActive = tab.id === activeCat;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveCat(tab.id);
                  setActiveSub('Semua');
                }}
                className={`shrink-0 px-3 py-1.5 rounded-full font-body text-label-sm transition-colors duration-state-change whitespace-nowrap inline-flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full font-mono text-[9px] tabular-nums ${
                    isActive
                      ? 'bg-champagne-cream text-on-champagne-cream'
                      : 'bg-light-surface-container-lowest text-light-on-surface-variant'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Availability Filter + Sub-category Filter Chips */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(['all', 'ready', 'preorder'] as AvailFilter[]).map((av) => {
              const isAct = av === availFilter;
              const label = av === 'all' ? 'Semua Status' : av === 'ready' ? 'Ready' : 'Pre-Order';
              return (
                <button
                  key={av}
                  type="button"
                  onClick={() => setAvailFilter(av)}
                  className={`shrink-0 px-2.5 py-1 rounded-full font-body text-label-sm transition-colors ${
                    isAct
                      ? 'bg-champagne-cream text-on-champagne-cream border border-light-primary/40 font-semibold'
                      : 'bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant/70'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <span className="font-body text-label-sm text-light-on-surface-variant shrink-0 tabular-nums">
            {filteredProducts.length} item
          </span>
        </div>

        {catMeta && !searchTerm.trim() && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {catMeta.subs.map((sub) => {
              const isActive = sub === activeSub;
              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setActiveSub(sub)}
                  className={`shrink-0 px-3 py-1 rounded-full font-body text-label-sm transition-colors duration-state-change whitespace-nowrap ${
                    isActive
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant'
                  }`}
                >
                  {sub}
                </button>
              );
            })}
          </div>
        )}

        {/* Featured Spotlight Card */}
        {spotlight && !searchTerm.trim() && availFilter === 'all' && (
          <section aria-label="Produk Pilihan">
            <article className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3 md:p-5 flex items-center gap-3 md:gap-5 shadow-sm">
              <div
                id="etalase-spotlight-img"
                className="relative w-24 h-24 md:w-36 md:h-36 shrink-0 rounded-md overflow-hidden bg-light-surface-container-lowest border border-light-outline-variant/40"
              >
                <ProductPhotoCarousel
                  images={getProductImages(spotlight)}
                  alt={spotlight.name}
                  scaleClass={getFrameScaleClass(spotlight.photoScaleMode)}
                  autoPlayMs={2800}
                  slidePaddingClass="p-1"
                  showDots
                  dotsPositionClass="bottom-1"
                  previewActionLabel="Lihat Detail Produk"
                  onPreviewAction={() => setDetailSheetProduct(spotlight)}
                />
                <span
                  className="pointer-events-none absolute top-1 right-1 z-10 w-6 h-6 rounded-full bg-black/45 text-white flex items-center justify-center backdrop-blur-xs"
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined text-[14px]">zoom_in</span>
                </span>
              </div>
              <div className="flex-1 min-w-0 flex flex-col gap-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="inline-flex w-fit px-2 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
                    {activeCat === 'all' && spotlight.spotlight ? 'Pilihan Karakter' : 'Terbaru Diposting'}
                  </span>
                  <span
                    className={`inline-flex w-fit px-2 py-0.5 rounded-full font-body text-label-sm ${
                      spotlight.availability === 'preorder'
                        ? 'bg-light-tertiary text-light-on-tertiary'
                        : 'bg-light-primary text-light-on-primary'
                    }`}
                  >
                    {spotlight.availability === 'preorder' ? 'Pre-Order' : 'Ready'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailSheetProduct(spotlight)}
                  className="text-left"
                >
                  <h2 className="font-body text-title-md text-light-on-surface leading-snug hover:text-light-primary">
                    {spotlight.name}
                  </h2>
                </button>
                <p className="font-body text-label-lg text-light-primary tabular-nums">
                  {formatRp(spotlight.price)}
                </p>
                <div className="mt-1 flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    disabled={spotlight.availability === 'ready' && spotlight.stock <= 0}
                    onClick={() => {
                      if (spotlight.availability === 'ready' && spotlight.stock <= 0) {
                        showToast('Stok produk sedang habis');
                        return;
                      }
                      addToCart({
                        productId: spotlight.id,
                        name: spotlight.name,
                        variant: spotlight.variants[0] || 'Signature',
                        price: spotlight.price,
                        qty: 1,
                        img: spotlight.img,
                      });
                      animateFlyToCart({
                        sourceEl: document.getElementById('etalase-spotlight-img'),
                        imageUrl: getProductImages(spotlight)[0] || spotlight.img,
                      });
                    }}
                    className="btn-shimmer inline-flex w-fit items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm shadow-sm hover:bg-light-primary-container active:scale-95 transition-transform duration-state-change disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      add_shopping_cart
                    </span>
                    <span>
                      {spotlight.availability === 'ready' && spotlight.stock <= 0
                        ? 'Stok Habis'
                        : 'Tambah ke Tas'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareProduct(spotlight)}
                    aria-label={`Bagikan ${spotlight.name}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface-container-highest border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:border-light-primary hover:text-light-primary transition-colors"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      share
                    </span>
                    <span>Bagikan</span>
                  </button>
                </div>
              </div>
            </article>
          </section>
        )}

        {/* 1-Column Product Gallery */}
        <section aria-label="Daftar Produk">
          {filteredProducts.length === 0 ? (
            <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-6 text-center flex flex-col items-center gap-2">
              <span className="material-symbols-outlined text-[32px] text-light-primary">
                inventory_2
              </span>
              <p className="font-body text-title-md text-light-on-surface">
                Produk tidak ditemukan
              </p>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Coba ubah kata kunci pencarian, status Ready/Pre-Order, atau pilih kategori lainnya.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:gap-6 max-w-2xl mx-auto">
              {filteredProducts.map((item, idx) => {
                const favKey = `prod-${item.id}`;
                const isFav = favorites.includes(favKey);
                const isPreorder = item.availability === 'preorder';
                const isOutOfStock = !isPreorder && item.stock <= 0;
                const firstImg = getProductImages(item)[0] || item.img;
                return (
                  <article
                    key={item.id}
                    className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/70 shadow-sm overflow-hidden flex flex-col"
                  >
                    {/* Full-Frame Product Image Carousel + Overlaid Liquid Glass Info Box */}
                    <div
                      id={`etalase-prod-img-${item.id}`}
                      className="relative aspect-[4/5] sm:aspect-[4/3] bg-light-surface-container-low overflow-hidden"
                    >
                      <div className="w-full h-full">
                        <ProductPhotoCarousel
                          images={getProductImages(item)}
                          alt={item.name}
                          scaleClass="w-full h-full object-cover"
                          autoPlayMs={3200}
                          staggerIndex={idx}
                          slidePaddingClass="p-0"
                          imageClassName="rounded-none"
                          showArrows
                          showDots
                          dotsPositionClass="top-3.5"
                          previewActionLabel="Lihat Detail Produk"
                          onPreviewAction={() => setDetailSheetProduct(item)}
                        />
                      </div>

                      {/* Top-left Availability Badge */}
                      <span
                        className={`absolute top-3 left-3 z-10 px-2.5 py-1 rounded-full font-body text-[11px] font-semibold shadow-sm pointer-events-none ${
                          isPreorder
                            ? 'bg-light-tertiary text-light-on-tertiary'
                            : 'bg-champagne-cream text-on-champagne-cream'
                        }`}
                      >
                        {isPreorder ? 'Pre-Order' : 'Ready Stock'}
                      </span>

                      {/* Top-right Favorite, Share & Full-Preview Hint */}
                      <div className="absolute top-3 right-3 z-10 flex flex-col gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(favKey);
                          }}
                          aria-label={`Favoritkan ${item.name}`}
                          className="w-8 h-8 rounded-full bg-light-surface/85 backdrop-blur-xs shadow-sm flex items-center justify-center text-light-primary hover:bg-light-surface transition-colors"
                        >
                          <span
                            className={`material-symbols-outlined text-[17px] ${
                              isFav ? 'material-symbols-filled' : ''
                            }`}
                            aria-hidden="true"
                          >
                            favorite
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShareProduct(item);
                          }}
                          aria-label={`Bagikan link ${item.name}`}
                          className="w-8 h-8 rounded-full bg-light-surface/85 backdrop-blur-xs shadow-sm flex items-center justify-center text-light-on-surface hover:text-light-primary hover:bg-light-surface transition-colors"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            share
                          </span>
                        </button>
                        <span
                          className="pointer-events-none w-8 h-8 rounded-full bg-black/45 text-white flex items-center justify-center backdrop-blur-xs shadow-sm"
                          aria-hidden="true"
                        >
                          <span className="material-symbols-outlined text-[15px]">zoom_in</span>
                        </span>
                      </div>

                      {/* Liquid Glass Info Box Overlaid on Top of Photo */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="liquid-glass-card absolute bottom-3 inset-x-3 z-10 rounded-2xl p-3 sm:p-4 flex flex-col gap-2"
                      >
                        <div className="relative z-10 flex items-start justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="font-body text-[10px] font-semibold uppercase tracking-[0.1em] text-light-on-surface-variant truncate">
                              {item.catLabel}
                              {item.sub && item.sub !== 'Semua' ? ` • ${item.sub}` : ''}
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
                            {isPreorder
                              ? 'Pre-Order'
                              : isOutOfStock
                                ? 'Stok Habis'
                                : `Stok: ${item.stock} pcs`}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-light-on-surface bg-light-surface-container-lowest/65 px-2 py-0.5 rounded-full border border-light-surface-container-lowest/80">
                            SKU: {item.sku}
                          </span>
                        </div>

                        {/* Centered Buy Button with Cart Icon */}
                        <div className="relative z-10 flex justify-center pt-0.5">
                          <button
                            type="button"
                            disabled={isOutOfStock}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isOutOfStock) {
                                showToast('Stok produk sedang habis');
                                return;
                              }
                              addToCart({
                                productId: item.id,
                                name: item.name,
                                variant: item.variants[0] || 'Signature',
                                price: item.price,
                                qty: 1,
                                img: item.img,
                              });
                              animateFlyToCart({
                                sourceEl: document.getElementById(`etalase-prod-img-${item.id}`),
                                imageUrl: firstImg,
                              });
                            }}
                            className="btn-shimmer min-w-[168px] sm:min-w-[200px] py-2.5 px-6 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg font-semibold shadow-lg hover:bg-light-primary-container active:scale-95 transition-transform inline-flex items-center justify-center gap-2 disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              shopping_cart
                            </span>
                            <span>{isOutOfStock ? 'Stok Habis' : 'Beli'}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Tombol Detail Produk di Bawah Foto */}
                    <footer className="p-3 sm:p-3.5 bg-light-surface-container-lowest">
                      <button
                        type="button"
                        onClick={() => setDetailSheetProduct(item)}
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

      {/* Mobile Hot Categories Footer (Non-Floating / In-Flow) */}
      <footer className="md:hidden mt-auto bg-light-surface border-t border-light-outline-variant/50 px-3 pt-2.5 pb-[calc(env(safe-area-inset-bottom,0px)+12px)]">
        <section aria-label="Hot Categories Horizontal">
          <div className="flex items-center justify-between mb-1.5 px-1">
            <div className="flex items-center gap-1">
              <span
                className="material-symbols-outlined material-symbols-filled text-[15px] text-light-primary"
                aria-hidden="true"
              >
                local_fire_department
              </span>
              <h3 className="font-body text-label-lg text-light-on-surface">Hot Categories</h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setActiveCat('all');
                setActiveSub('Semua');
                setAvailFilter('all');
              }}
              className="font-body text-label-sm text-light-primary hover:underline"
            >
              Semua Produk
            </button>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {visibleHotCats.map((hc) => {
              const isCurrent = hc.id === activeCat;
              return (
                <button
                  key={hc.id}
                  type="button"
                  onClick={() => {
                    setActiveCat(hc.id);
                    setActiveSub('Semua');
                  }}
                  className={`shrink-0 w-20 justify-center inline-flex items-center gap-1.5 px-2 py-1 rounded-full border transition-colors duration-state-change ${
                    isCurrent
                      ? 'bg-light-primary text-light-on-primary border-light-primary shadow-sm'
                      : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant/70 hover:border-light-primary'
                  }`}
                >
                  <AtelierImage
                    src={hc.img}
                    alt={hc.shortLabel}
                    className="w-5 h-5 rounded-full object-cover shrink-0"
                  />
                  <span className="font-body text-label-sm truncate">{hc.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </section>
      </footer>
      <ShareProductModal
        product={shareProduct}
        onClose={() => setShareProduct(null)}
        onNotify={showToast}
      />
      <ProductDetailBottomSheet
        product={detailSheetProduct}
        onClose={() => setDetailSheetProduct(null)}
      />
    </div>
  );
}
