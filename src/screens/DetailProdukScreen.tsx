import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getProductImages, ProductPhotoCarousel } from '../components/ProductPhotoCarousel';
import { ProductPhotoLightbox } from '../components/ProductPhotoLightbox';
import { ShareProductModal } from '../components/ShareProductModal';
import { useAtelier } from '../context/AtelierContext';
import { formatRp } from '../data/initialData';
import { animateFlyToCart } from '../utils/flyToCart';
import { getFrameScaleClass } from '../utils/imageTransform';
import { subscribeBalqisUiAction } from '../utils/balqisActions';
import { getProductBranchStock } from '../utils/branchStock';

export function DetailProdukScreen() {
  const {
    params,
    products,
    branches,
    goBack,
    navigate,
    cartCount,
    addToCart,
    favorites,
    toggleFavorite,
    showToast,
    bookingSettings,
  } = useAtelier();

  const product = useMemo(
    () => products.find((p) => p.id === params.productId) || products[0] || null,
    [products, params.productId]
  );

  const [selectedVariant, setSelectedVariant] = useState(
    product?.variants[0] || 'Signature'
  );
  const [qty, setQty] = useState(1);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isFlyingToCart, setIsFlyingToCart] = useState(false);
  const heroImgRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!product) return;
    setSelectedVariant(product.variants[0] || 'Signature');
    setQty(1);
    setActivePhotoIdx(0);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    return subscribeBalqisUiAction((evt) => {
      if (evt.type !== 'detail-control') return;
      if (evt.toggleFavorite) {
        toggleFavorite(`prod-${product.id}`);
      }
      if (evt.addToCart) {
        if (product.availability === 'ready' && product.stock <= 0) {
          showToast('Stok produk sedang habis');
          return;
        }
        const addQty = Math.max(1, Math.min(20, evt.qty || qty || 1));
        addToCart({
          productId: product.id,
          name: product.name,
          variant: selectedVariant,
          price: product.price,
          qty: addQty,
          img: product.img,
        });
      }
    });
  });

  if (!product) {
    return (
      <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
        <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
          <div className="max-w-6xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => goBack('etalase')}
              aria-label="Kembali ke Etalase"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">Bunawan Atelier</p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Detail Produk
              </h1>
            </div>
          </div>
        </header>
        <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-12 flex flex-col items-center justify-center text-center gap-3 pb-12">
          <span className="material-symbols-outlined text-[42px] text-light-primary" aria-hidden="true">
            inventory_2
          </span>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Produk Belum Tersedia
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Produk yang Anda cari sedang kosong atau telah dihapus dari etalase.
          </p>
          <button
            type="button"
            onClick={() => navigate('etalase', { cat: 'all' })}
            className="px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg"
          >
            Kembali ke Etalase
          </button>
        </main>
      </div>
    );
  }

  const isOutOfStock = product.availability === 'ready' && product.stock <= 0;
  const maxQty = product.availability === 'preorder' ? 20 : Math.max(1, product.stock);
  const favKey = `prod-${product.id}`;
  const isFav = favorites.includes(favKey);

  const handleAddToCartAndGo = () => {
    if (isFlyingToCart) return;
    if (isOutOfStock) {
      showToast('Stok produk sedang habis');
      return;
    }
    setIsFlyingToCart(true);
    const activeImages = getProductImages(product);
    addToCart({
      productId: product.id,
      name: product.name,
      variant: selectedVariant,
      price: product.price,
      qty,
      img: product.img,
    });
    animateFlyToCart({
      sourceEl: heroImgRef.current,
      imageUrl: activeImages[activePhotoIdx] || product.img,
      onArrive: () => {
        setIsFlyingToCart(false);
      },
    });
  };

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header */}
      <header className="sticky top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-light-surface/92 backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-6xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => goBack('etalase')}
              aria-label="Kembali ke Etalase"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">Bunawan Atelier</p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Detail Produk
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsShareOpen(true)}
              aria-label={`Bagikan link ${product.name}`}
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:text-light-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                share
              </span>
            </button>
            <button
              type="button"
              onClick={() => toggleFavorite(favKey)}
              aria-label="Simpan ke Wishlist"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-primary"
            >
              <span
                className={`material-symbols-outlined text-[20px] ${
                  isFav ? 'material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                favorite
              </span>
            </button>
            <button
              type="button"
              data-cart-target="true"
              onClick={() => navigate('cart')}
              aria-label="Keranjang Belanja"
              className="relative w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:text-light-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                shopping_bag
              </span>
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-light-primary text-light-on-primary font-mono text-label-sm flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Product Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 pt-3 md:pt-6 pb-10 md:pb-12 grid grid-cols-1 md:grid-cols-12 gap-5 md:gap-8 items-start">
        {/* Product Showcase Media */}
        <div className="md:col-span-6 flex flex-col gap-2.5">
          <div
            ref={heroImgRef}
            className="relative rounded-xl overflow-hidden bg-light-surface-container-low border border-light-outline-variant/50 aspect-square shadow-sm"
          >
            <ProductPhotoCarousel
              images={getProductImages(product)}
              alt={product.name}
              scaleClass={getFrameScaleClass(product.photoScaleMode)}
              autoPlayMs={3200}
              slidePaddingClass="p-2 sm:p-3"
              imageClassName="rounded-lg"
              showArrows
              showDots
              showCounter
              dotsPositionClass="bottom-3"
              activeIndex={activePhotoIdx}
              onActiveIndexChange={setActivePhotoIdx}
            />
            <button
              type="button"
              onClick={() => setIsLightboxOpen(true)}
              aria-label={`Perbesar foto ${product.name}`}
              className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-xs shadow-sm transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                zoom_in
              </span>
            </button>
            <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream shadow-sm pointer-events-none">
              <span
                className="material-symbols-outlined material-symbols-filled text-[14px]"
                aria-hidden="true"
              >
                auto_awesome
              </span>
              <span className="font-body text-label-sm">Pilihan Karakter</span>
            </div>
            <div className="absolute bottom-3 right-3 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-glass-surface/85 text-on-glass-surface backdrop-blur-md pointer-events-none">
              <span
                className="material-symbols-outlined material-symbols-filled text-[14px] text-champagne-cream"
                aria-hidden="true"
              >
                star
              </span>
              <span className="font-body text-label-sm tabular-nums">
                {product.rating} ({product.reviews})
              </span>
            </div>
          </div>
          {getProductImages(product).length > 1 && (
            <div className="grid grid-cols-3 gap-2">
              {getProductImages(product).map((imgUrl, idx) => (
                <button
                  key={`${product.id}-thumb-${idx}`}
                  type="button"
                  onClick={() => {
                    setActivePhotoIdx(idx);
                    setIsLightboxOpen(true);
                  }}
                  aria-label={`Perbesar foto ${idx + 1} ${product.name}`}
                  className={`relative aspect-[4/3] rounded-lg overflow-hidden bg-light-surface-container-low p-1 flex items-center justify-center transition-all border-2 cursor-zoom-in ${
                    activePhotoIdx === idx
                      ? 'border-light-primary shadow-sm'
                      : 'border-light-outline-variant/50 hover:border-light-primary/50'
                  }`}
                >
                  <img
                    src={imgUrl}
                    alt={`${product.name} - foto ${idx + 1}`}
                    className="w-full h-full object-contain rounded"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Purchase Column */}
        <div className="md:col-span-6 flex flex-col gap-4">
        {/* Title & Price */}
        <section className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-body text-label-sm text-light-primary">
                {product.catLabel} • {product.editionLabel || 'Edisi Terbatas'}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full font-body text-[10px] font-semibold ${
                  product.availability === 'preorder'
                    ? 'bg-light-tertiary text-light-on-tertiary'
                    : 'bg-champagne-cream text-on-champagne-cream'
                }`}
              >
                {product.availability === 'preorder' ? 'Pre-Order' : 'Ready Stock'}
              </span>
            </div>
            <span className="font-mono text-mono-sm text-light-on-surface-variant shrink-0">
              {product.sku}
            </span>
          </div>
          <h2 className="font-headline text-headline-lg text-light-on-surface text-balance">
            {product.name}
          </h2>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className="font-body text-headline-md text-light-primary tabular-nums">
              {formatRp(product.price)}
            </p>
            <button
              type="button"
              onClick={() => setIsShareOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container-high border border-light-outline-variant/70 text-light-on-surface font-body text-label-sm hover:border-light-primary hover:text-light-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                share
              </span>
              <span>Bagikan Link</span>
            </button>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty whitespace-pre-line mt-1">
            {product.desc}
          </p>

          {/* Spesifikasi & Detail Produk */}
          <div className="mt-2 rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex flex-col gap-2">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                inventory_2
              </span>
              <h3 className="font-body text-label-lg text-light-on-surface">Detail &amp; Spesifikasi Produk</h3>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-body-sm">
              <div className="flex flex-col">
                <dt className="font-body text-label-sm text-light-on-surface-variant">Kategori</dt>
                <dd className="font-body text-label-lg text-light-on-surface">
                  {product.catLabel}
                  {product.sub && product.sub !== 'Semua' ? ` · ${product.sub}` : ''}
                </dd>
              </div>
              <div className="flex flex-col">
                <dt className="font-body text-label-sm text-light-on-surface-variant">Kode SKU</dt>
                <dd className="font-mono text-mono-sm text-light-on-surface">{product.sku}</dd>
              </div>
              {product.material && (
                <div className="flex flex-col">
                  <dt className="font-body text-label-sm text-light-on-surface-variant">Bahan / Material</dt>
                  <dd className="font-body text-label-lg text-light-on-surface">{product.material}</dd>
                </div>
              )}
              {product.dimensions && (
                <div className="flex flex-col">
                  <dt className="font-body text-label-sm text-light-on-surface-variant">Ukuran / Dimensi / Berat</dt>
                  <dd className="font-body text-label-lg text-light-on-surface">{product.dimensions}</dd>
                </div>
              )}
              {product.careNote && (
                <div className="flex flex-col sm:col-span-2">
                  <dt className="font-body text-label-sm text-light-on-surface-variant">Kelengkapan &amp; Catatan</dt>
                  <dd className="font-body text-label-lg text-light-on-surface">{product.careNote}</dd>
                </div>
              )}
            </dl>
          </div>

          {/* Ketersediaan Stok & Lokasi per Cabang */}
          {branches.filter((b) => b.active).length > 0 && (
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                    storefront
                  </span>
                  <h3 className="font-body text-label-lg text-light-on-surface">
                    Ketersediaan Stok per Cabang
                  </h3>
                </div>
                <span className="font-body text-[11px] text-light-on-surface-variant tabular-nums">
                  Total: {product.stock} pcs
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {branches
                  .filter((b) => b.active)
                  .map((b) => {
                    const qty = getProductBranchStock(product, b.id, branches);
                    return (
                      <div
                        key={b.id}
                        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 px-2.5 py-2 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-body text-label-sm font-semibold text-light-on-surface truncate">
                            {b.name} ({b.code})
                          </p>
                          <p className="font-body text-[10px] text-light-on-surface-variant truncate">
                            {b.city || b.address}
                          </p>
                          {b.openingHours && (
                            <p className="font-body text-[10px] text-light-on-surface-variant">
                              {b.openingHours}
                            </p>
                          )}
                        </div>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-full font-body text-[10px] font-semibold tabular-nums ${
                            qty > 0
                              ? 'bg-champagne-cream text-on-champagne-cream'
                              : 'bg-light-error-container text-light-on-error-container'
                          }`}
                        >
                          {qty > 0 ? `${qty} ready` : 'Habis'}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </section>

        {/* Variant Selector */}
        <section className="flex flex-col gap-2">
          <span className="font-body text-label-lg text-light-on-surface">
            Pilih Varian / Warna
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {product.variants.map((variant) => {
              const isAct = variant === selectedVariant;
              return (
                <button
                  key={variant}
                  type="button"
                  onClick={() => setSelectedVariant(variant)}
                  className={`px-3.5 py-1.5 rounded-full font-body text-label-lg transition-colors ${
                    isAct
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
                  }`}
                >
                  {variant}
                </button>
              );
            })}
          </div>
        </section>

        {/* Quantity & Info Card */}
        <section className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex items-center justify-between gap-3">
          <div>
            <p className="font-body text-title-md text-light-on-surface">Jumlah Pesanan</p>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Stok tersedia: {product.stock} pcs
            </p>
          </div>
          <div className="inline-flex items-center gap-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-full px-2 py-1">
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              aria-label="Kurangi jumlah"
              className="w-7 h-7 rounded-full bg-light-surface-container-high text-light-on-surface flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                remove
              </span>
            </button>
            <span className="w-6 text-center font-body text-title-md tabular-nums">{qty}</span>
            <button
              type="button"
              onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
              aria-label="Tambah jumlah"
              className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                add
              </span>
            </button>
          </div>
        </section>

        {/* Inline Action Buttons (Mobile & Desktop — Non-Floating) */}
        <div className="flex items-center gap-2.5 md:gap-3 pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+4px)]">
          {bookingSettings.privateFittingEnabled && (
            <button
              type="button"
              onClick={() => navigate('booking')}
              className="flex-1 py-2.5 md:py-3 px-3 md:px-4 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg text-center shadow-sm hover:opacity-95 transition-opacity duration-state-change"
            >
              Booking Jadwal
            </button>
          )}
          <button
            type="button"
            disabled={isOutOfStock || isFlyingToCart}
            onClick={handleAddToCartAndGo}
            aria-label={isOutOfStock ? 'Stok habis' : `Tambah ke keranjang ${formatRp(product.price * qty)}`}
            className="btn-shimmer flex-1 py-2.5 md:py-3 px-4 md:px-5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container active:scale-95 transition-transform duration-state-change inline-flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              shopping_cart
            </span>
            <span className="tabular-nums">
              {isOutOfStock ? 'Stok Habis' : isFlyingToCart ? 'Menambahkan...' : formatRp(product.price * qty)}
            </span>
          </button>
        </div>
        </div>
      </main>

      <ShareProductModal
        product={isShareOpen ? product : null}
        onClose={() => setIsShareOpen(false)}
        onNotify={showToast}
      />
      <ProductPhotoLightbox
        open={isLightboxOpen}
        images={getProductImages(product)}
        initialIndex={activePhotoIdx}
        title={product.name}
        onClose={() => setIsLightboxOpen(false)}
      />
    </div>
  );
}
