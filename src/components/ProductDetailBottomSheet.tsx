import React, { useEffect, useRef, useState } from 'react';
import { getProductImages, ProductPhotoCarousel } from './ProductPhotoCarousel';
import { ProductPhotoLightbox } from './ProductPhotoLightbox';
import { ShareProductModal } from './ShareProductModal';
import { useAtelier } from '../context/AtelierContext';
import { formatRp } from '../data/initialData';
import type { Product } from '../types/atelier';
import { getProductBranchStock } from '../utils/branchStock';
import { animateFlyToCart } from '../utils/flyToCart';
import { getFrameScaleClass } from '../utils/imageTransform';

interface ProductDetailBottomSheetProps {
  product: Product | null;
  onClose: () => void;
}

const SHEET_EXIT_MS = 260;

export function ProductDetailBottomSheet({
  product,
  onClose,
}: ProductDetailBottomSheetProps) {
  const {
    branches,
    navigate,
    addToCart,
    favorites,
    toggleFavorite,
    showToast,
  } = useAtelier();

  const [renderedProduct, setRenderedProduct] = useState<Product | null>(product);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedVariant, setSelectedVariant] = useState('Signature');
  const [qty, setQty] = useState(1);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isFlyingToCart, setIsFlyingToCart] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const heroImgRef = useRef<HTMLDivElement>(null);
  const dragStartYRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Sync mount/unmount with smooth slide-up & slide-down animation
  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (product) {
      setRenderedProduct(product);
      setSelectedVariant(product.variants[0] || 'Signature');
      setQty(1);
      setActivePhotoIdx(0);
      setDragOffsetY(0);
      setIsDragging(false);
      setIsShareOpen(false);
      setIsLightboxOpen(false);
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
      const raf = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setIsOpen(true);
        });
      });
      return () => window.cancelAnimationFrame(raf);
    }

    setIsOpen(false);
    closeTimerRef.current = window.setTimeout(() => {
      setRenderedProduct(null);
      setDragOffsetY(0);
      setIsDragging(false);
      closeTimerRef.current = null;
    }, SHEET_EXIT_MS);

    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [product]);

  // Lock background scroll while sheet is mounted & support Escape key
  useEffect(() => {
    if (!renderedProduct) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLightboxOpen && !isShareOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [renderedProduct, isLightboxOpen, isShareOpen, onClose]);

  if (!renderedProduct) return null;

  const images = getProductImages(renderedProduct);
  const isPreorder = renderedProduct.availability === 'preorder';
  const isOutOfStock = !isPreorder && renderedProduct.stock <= 0;
  const maxQty = isPreorder ? 20 : Math.max(1, renderedProduct.stock);
  const favKey = `prod-${renderedProduct.id}`;
  const isFav = favorites.includes(favKey);
  const activeBranches = branches.filter((b) => b.active);

  const handleDragStart = (clientY: number) => {
    dragStartYRef.current = clientY;
    setIsDragging(true);
  };

  const handleDragMove = (clientY: number) => {
    if (dragStartYRef.current === null) return;
    const delta = Math.max(0, clientY - dragStartYRef.current);
    setDragOffsetY(delta);
  };

  const handleDragEnd = () => {
    if (dragStartYRef.current === null) return;
    const shouldClose = dragOffsetY > 95;
    dragStartYRef.current = null;
    setIsDragging(false);
    if (shouldClose) {
      setDragOffsetY(0);
      onClose();
    } else {
      setDragOffsetY(0);
    }
  };

  const handleAddToCart = () => {
    if (isFlyingToCart) return;
    if (isOutOfStock) {
      showToast('Stok produk sedang habis');
      return;
    }
    setIsFlyingToCart(true);
    addToCart({
      productId: renderedProduct.id,
      name: renderedProduct.name,
      variant: selectedVariant,
      price: renderedProduct.price,
      qty,
      img: renderedProduct.img,
    });
    animateFlyToCart({
      sourceEl: heroImgRef.current,
      imageUrl: images[activePhotoIdx] || renderedProduct.img,
      onArrive: () => {
        setIsFlyingToCart(false);
      },
    });
  };

  const handleOpenFullDetail = () => {
    const id = renderedProduct.id;
    onClose();
    navigate('detail', { productId: id });
  };

  const handleBooking = () => {
    onClose();
    navigate('booking');
  };

  const sheetTransform = isOpen
    ? `translateY(${dragOffsetY}px)`
    : 'translateY(100%)';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail Produk ${renderedProduct.name}`}
    >
      {/* Dimmed Backdrop */}
      <button
        type="button"
        aria-label="Tutup detail produk"
        onClick={onClose}
        className={`fixed inset-0 bg-black/55 backdrop-blur-[3px] transition-opacity duration-[260ms] ${
          isOpen ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Rising Bottom Sheet Panel */}
      <div
        style={{
          transform: sheetTransform,
          transition: isDragging
            ? 'none'
            : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative z-10 w-full max-w-4xl max-h-[90dvh] md:max-h-[86dvh] rounded-t-3xl bg-light-surface text-light-on-surface border-t border-x border-light-outline-variant/80 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Drag Handle + Sticky Sheet Header */}
        <div
          onPointerDown={(e) => {
            if ((e.target as HTMLElement | null)?.closest('button')) return;
            handleDragStart(e.clientY);
          }}
          onPointerMove={(e) => handleDragMove(e.clientY)}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          onTouchStart={(e) => {
            if ((e.target as HTMLElement | null)?.closest('button')) return;
            handleDragStart(e.touches[0].clientY);
          }}
          onTouchMove={(e) => handleDragMove(e.touches[0].clientY)}
          onTouchEnd={handleDragEnd}
          className="shrink-0 px-4 pt-2.5 pb-2.5 border-b border-light-outline-variant/50 bg-light-surface/95 backdrop-blur-md select-none touch-none"
        >
          <div className="mx-auto w-11 h-1.5 rounded-full bg-light-outline-variant/90 mb-2.5 cursor-grab active:cursor-grabbing" />
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-body text-[10px] font-semibold uppercase tracking-[0.1em] text-light-primary truncate">
                {renderedProduct.catLabel}
                {renderedProduct.sub && renderedProduct.sub !== 'Semua' ? ` · ${renderedProduct.sub}` : ''}
              </p>
              <h2 className="font-headline text-title-md md:text-headline-md font-bold text-light-on-surface truncate">
                Detail Produk
              </h2>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleOpenFullDetail}
                title="Buka halaman detail penuh"
                aria-label="Buka halaman detail penuh"
                className="w-8 h-8 rounded-full bg-light-surface-container-high border border-light-outline-variant/60 flex items-center justify-center text-light-on-surface hover:text-light-primary hover:border-light-primary transition-colors"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  open_in_full
                </span>
              </button>
              <button
                type="button"
                onClick={() => setIsShareOpen(true)}
                aria-label={`Bagikan ${renderedProduct.name}`}
                className="w-8 h-8 rounded-full bg-light-surface-container-high border border-light-outline-variant/60 flex items-center justify-center text-light-on-surface hover:text-light-primary hover:border-light-primary transition-colors"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  share
                </span>
              </button>
              <button
                type="button"
                onClick={() => toggleFavorite(favKey)}
                aria-label="Simpan ke Wishlist"
                className="w-8 h-8 rounded-full bg-light-surface-container-high border border-light-outline-variant/60 flex items-center justify-center text-light-primary"
              >
                <span
                  className={`material-symbols-outlined text-[18px] ${
                    isFav ? 'material-symbols-filled' : ''
                  }`}
                  aria-hidden="true"
                >
                  favorite
                </span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="w-8 h-8 rounded-full bg-light-primary/12 text-light-primary hover:bg-light-primary hover:text-light-on-primary flex items-center justify-center transition-colors"
              >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Sheet Body */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto overscroll-contain px-4 pt-3.5 pb-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-6 items-start">
            {/* Media Column */}
            <div className="md:col-span-5 flex flex-col gap-2">
              <div
                ref={heroImgRef}
                className="relative rounded-2xl overflow-hidden bg-light-surface-container-low border border-light-outline-variant/60 aspect-square shadow-sm"
              >
                <ProductPhotoCarousel
                  images={images}
                  alt={renderedProduct.name}
                  scaleClass={getFrameScaleClass(renderedProduct.photoScaleMode)}
                  autoPlayMs={3500}
                  slidePaddingClass="p-2"
                  imageClassName="rounded-xl"
                  showArrows
                  showDots
                  showCounter
                  dotsPositionClass="bottom-2.5"
                  activeIndex={activePhotoIdx}
                  onActiveIndexChange={setActivePhotoIdx}
                />
                <button
                  type="button"
                  onClick={() => setIsLightboxOpen(true)}
                  aria-label={`Perbesar foto ${renderedProduct.name}`}
                  className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-xs transition-colors"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    zoom_in
                  </span>
                </button>
                <span
                  className={`absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded-full font-body text-[10px] font-semibold shadow-sm pointer-events-none ${
                    isPreorder
                      ? 'bg-light-tertiary text-light-on-tertiary'
                      : 'bg-champagne-cream text-on-champagne-cream'
                  }`}
                >
                  {isPreorder ? 'Pre-Order' : 'Ready Stock'}
                </span>
                <div className="absolute bottom-2.5 right-2.5 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-glass-surface/85 text-on-glass-surface backdrop-blur-md pointer-events-none">
                  <span
                    className="material-symbols-outlined material-symbols-filled text-[13px] text-champagne-cream"
                    aria-hidden="true"
                  >
                    star
                  </span>
                  <span className="font-body text-[11px] tabular-nums">
                    {renderedProduct.rating} ({renderedProduct.reviews})
                  </span>
                </div>
              </div>

              {images.length > 1 && (
                <div className="grid grid-cols-4 gap-1.5">
                  {images.map((imgUrl, idx) => (
                    <button
                      key={`${renderedProduct.id}-bs-thumb-${idx}`}
                      type="button"
                      onClick={() => setActivePhotoIdx(idx)}
                      aria-label={`Lihat foto ${idx + 1}`}
                      className={`aspect-square rounded-lg overflow-hidden bg-light-surface-container-low p-0.5 border-2 transition-colors ${
                        activePhotoIdx === idx
                          ? 'border-light-primary'
                          : 'border-light-outline-variant/50 hover:border-light-primary/50'
                      }`}
                    >
                      <img
                        src={imgUrl}
                        alt={`${renderedProduct.name} - ${idx + 1}`}
                        className="w-full h-full object-cover rounded"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Info, Specs, Variant & Qty Column */}
            <div className="md:col-span-7 flex flex-col gap-3.5">
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-body text-label-sm text-light-primary">
                    {renderedProduct.editionLabel || 'Edisi Terbatas'}
                  </span>
                  <span className="font-mono text-[11px] text-light-on-surface-variant bg-light-surface-container-high px-2 py-0.5 rounded-full">
                    SKU: {renderedProduct.sku}
                  </span>
                </div>
                <h3 className="font-headline text-headline-md md:text-headline-lg font-bold text-light-on-surface text-balance leading-snug">
                  {renderedProduct.name}
                </h3>
                <p className="font-headline text-headline-md font-bold text-light-primary tabular-nums">
                  {formatRp(renderedProduct.price)}
                </p>
                <p className="font-body text-body-md text-light-on-surface-variant whitespace-pre-line pt-1">
                  {renderedProduct.desc}
                </p>
              </div>

              {/* Variant Selector */}
              <div className="flex flex-col gap-1.5">
                <span className="font-body text-label-lg text-light-on-surface">
                  Pilih Varian / Warna
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {renderedProduct.variants.map((variant) => {
                    const isAct = variant === selectedVariant;
                    return (
                      <button
                        key={variant}
                        type="button"
                        onClick={() => setSelectedVariant(variant)}
                        className={`px-3.5 py-1.5 rounded-full font-body text-label-sm font-semibold transition-colors ${
                          isAct
                            ? 'bg-light-primary text-light-on-primary shadow-sm'
                            : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant hover:border-light-primary'
                        }`}
                      >
                        {variant}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quantity Selector */}
              <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-body text-title-md text-light-on-surface">Jumlah Pesanan</p>
                  <p className="font-body text-label-sm text-light-on-surface-variant tabular-nums">
                    {isPreorder
                      ? 'Sistem Pre-Order'
                      : isOutOfStock
                        ? 'Stok sedang habis'
                        : `Stok tersedia: ${renderedProduct.stock} pcs`}
                  </p>
                </div>
                <div className="inline-flex items-center gap-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-full px-2 py-1">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    aria-label="Kurangi jumlah"
                    className="w-7 h-7 rounded-full bg-light-surface-container-high text-light-on-surface flex items-center justify-center hover:border-light-primary"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      remove
                    </span>
                  </button>
                  <span className="w-6 text-center font-body text-title-md tabular-nums">
                    {qty}
                  </span>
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
              </div>

              {/* Specs */}
              <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex flex-col gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                    inventory_2
                  </span>
                  <h4 className="font-body text-label-lg text-light-on-surface">
                    Spesifikasi Produk
                  </h4>
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
                  <div>
                    <dt className="font-body text-label-sm text-light-on-surface-variant">Kategori</dt>
                    <dd className="font-body text-label-lg text-light-on-surface">
                      {renderedProduct.catLabel}
                      {renderedProduct.sub && renderedProduct.sub !== 'Semua' ? ` · ${renderedProduct.sub}` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-body text-label-sm text-light-on-surface-variant">Kode SKU</dt>
                    <dd className="font-mono text-mono-sm text-light-on-surface">{renderedProduct.sku}</dd>
                  </div>
                  {renderedProduct.material && (
                    <div>
                      <dt className="font-body text-label-sm text-light-on-surface-variant">Bahan / Material</dt>
                      <dd className="font-body text-label-lg text-light-on-surface">{renderedProduct.material}</dd>
                    </div>
                  )}
                  {renderedProduct.dimensions && (
                    <div>
                      <dt className="font-body text-label-sm text-light-on-surface-variant">Ukuran / Dimensi</dt>
                      <dd className="font-body text-label-lg text-light-on-surface">{renderedProduct.dimensions}</dd>
                    </div>
                  )}
                  {renderedProduct.careNote && (
                    <div className="sm:col-span-2">
                      <dt className="font-body text-label-sm text-light-on-surface-variant">Kelengkapan &amp; Perawatan</dt>
                      <dd className="font-body text-label-lg text-light-on-surface">{renderedProduct.careNote}</dd>
                    </div>
                  )}
                </dl>
              </div>

              {/* Branch Stock */}
              {activeBranches.length > 0 && (
                <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                        storefront
                      </span>
                      <h4 className="font-body text-label-lg text-light-on-surface">
                        Stok per Cabang
                      </h4>
                    </div>
                    <span className="font-body text-[11px] text-light-on-surface-variant tabular-nums">
                      Total: {renderedProduct.stock} pcs
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {activeBranches.map((b) => {
                      const bQty = getProductBranchStock(renderedProduct, b.id, branches);
                      return (
                        <div
                          key={b.id}
                          className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 px-2.5 py-1.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-body text-label-sm font-semibold text-light-on-surface truncate">
                              {b.name} ({b.code})
                            </p>
                            <p className="font-body text-[10px] text-light-on-surface-variant truncate">
                              {b.city || b.address}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 px-2 py-0.5 rounded-full font-body text-[10px] font-semibold tabular-nums ${
                              bQty > 0
                                ? 'bg-champagne-cream text-on-champagne-cream'
                                : 'bg-light-error-container text-light-on-error-container'
                            }`}
                          >
                            {bQty > 0 ? `${bQty} ready` : 'Habis'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Bottom CTA Bar */}
        <div className="shrink-0 px-4 pt-2.5 pb-[calc(env(safe-area-inset-bottom,0px)+12px)] border-t border-light-outline-variant/60 bg-light-surface/95 backdrop-blur-md flex items-center gap-2.5">
          <div className="hidden sm:flex flex-col pr-2 shrink-0">
            <span className="font-body text-[10px] text-light-on-surface-variant">
              Subtotal ({qty} pcs)
            </span>
            <span className="font-headline text-title-md font-bold text-light-primary tabular-nums">
              {formatRp(renderedProduct.price * qty)}
            </span>
          </div>
          <button
            type="button"
            onClick={handleBooking}
            className="flex-1 sm:flex-initial py-2.5 px-4 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg font-semibold text-center shadow-sm hover:opacity-95 transition-opacity whitespace-nowrap"
          >
            Booking Jadwal
          </button>
          <button
            type="button"
            disabled={isOutOfStock || isFlyingToCart}
            onClick={handleAddToCart}
            className="btn-shimmer flex-1 py-2.5 px-5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg font-semibold shadow-md hover:bg-light-primary-container active:scale-[0.98] transition-transform inline-flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              shopping_bag
            </span>
            <span>
              {isOutOfStock
                ? 'Stok Habis'
                : isFlyingToCart
                  ? 'Menambahkan...'
                  : `Tambah ke Tas · ${formatRp(renderedProduct.price * qty)}`}
            </span>
          </button>
        </div>
      </div>

      <ShareProductModal
        product={isShareOpen ? renderedProduct : null}
        onClose={() => setIsShareOpen(false)}
        onNotify={showToast}
      />
      <ProductPhotoLightbox
        open={isLightboxOpen}
        images={images}
        initialIndex={activePhotoIdx}
        title={renderedProduct.name}
        onClose={() => setIsLightboxOpen(false)}
      />
    </div>
  );
}
