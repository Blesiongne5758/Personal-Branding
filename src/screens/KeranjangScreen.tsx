import React, { useEffect, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { useAtelier } from '../context/AtelierContext';
import { formatRp } from '../data/initialData';
import { subscribeBalqisUiAction } from '../utils/balqisActions';

export function KeranjangScreen() {
  const {
    cart,
    products,
    cartCount,
    cartSubtotal,
    promoCode,
    promoDiscount,
    shippingFee,
    shippingCouriers,
    shippingSettings,
    appHandlingFee,
    cartTotal,
    discountVouchers,
    updateCartQty,
    updateCartVariant,
    removeFromCart,
    applyPromoCode,
    setCheckoutContext,
    navigate,
    goBack,
  } = useAtelier();

  const [promoInput, setPromoInput] = useState(
    promoCode || discountVouchers.find((v) => v.active)?.code || 'BUNAWAN10'
  );
  const [openVariantItemId, setOpenVariantItemId] = useState<string | null>(null);
  const activeVouchers = discountVouchers.filter((v) => v.active);

  const handleCheckout = () => {
    setCheckoutContext(null);
    navigate('checkout');
  };

  useEffect(() => {
    return subscribeBalqisUiAction((evt) => {
      if (evt.type !== 'cart-control') return;
      if (evt.applyPromo) {
        setPromoInput(evt.applyPromo);
        applyPromoCode(evt.applyPromo);
      }
      if (evt.openCheckout) {
        handleCheckout();
      }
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
                Keranjang Belanja
              </h1>
            </div>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-light-surface-container-high font-body text-label-sm text-light-on-surface tabular-nums">
            {cartCount} Item
          </span>
        </div>
      </header>

      {/* Cart Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 pt-3 md:pt-6 pb-52 md:pb-12 flex flex-col gap-3">
        {cart.length === 0 ? (
          <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-6 text-center flex flex-col items-center gap-3 mt-4">
            <span className="material-symbols-outlined text-[40px] text-light-primary">
              shopping_bag
            </span>
            <div>
              <h2 className="font-body text-title-md text-light-on-surface">
                Keranjang Belanja Kosong
              </h2>
              <p className="font-body text-label-sm text-light-on-surface-variant mt-1">
                Yuk jelajahi koleksi cantik dari etalase atau preloved kami.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('etalase', { cat: 'aksesori-kepala' })}
              className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg"
            >
              Mulai Belanja
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5 lg:gap-8 items-start">
            <section aria-label="Daftar Belanja" className="md:col-span-7 flex flex-col gap-3">
              {cart.map((item) => {
                const matchedProduct = products.find((p) =>
                  item.productId ? p.id === item.productId : p.name === item.name
                );
                const variantOptions = Array.from(
                  new Set([
                    ...(matchedProduct?.variants?.length ? matchedProduct.variants : []),
                    item.variant,
                  ].filter(Boolean))
                );
                const isVariantOpen = openVariantItemId === item.id;
                return (
                <article
                  key={item.id}
                  className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-3 flex flex-col gap-2.5 shadow-sm"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-20 h-20 rounded-md shrink-0 bg-light-surface-container-low flex items-center justify-center overflow-hidden">
                      <AtelierImage
                        src={item.img}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-body text-title-md text-light-on-surface leading-snug truncate">
                          {item.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.id)}
                          aria-label={`Hapus ${item.name}`}
                          className="text-light-on-surface-variant hover:text-light-error shrink-0"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      </div>

                      {/* Tombol Varian / Warna */}
                      <div className="flex items-center flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenVariantItemId((prev) => (prev === item.id ? null : item.id))
                          }
                          aria-expanded={isVariantOpen}
                          aria-label={`Pilih varian atau warna untuk ${item.name}`}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-body text-label-sm transition-colors max-w-full ${
                            isVariantOpen
                              ? 'bg-light-primary text-light-on-primary border-light-primary shadow-sm'
                              : 'bg-light-surface-container-high text-light-on-surface border-light-outline-variant hover:border-light-primary hover:text-light-primary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[14px] shrink-0" aria-hidden="true">
                            palette
                          </span>
                          <span className="truncate">Varian/Warna: {item.variant}</span>
                          <span
                            className={`material-symbols-outlined text-[15px] shrink-0 transition-transform ${
                              isVariantOpen ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          >
                            expand_more
                          </span>
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <span className="font-body text-label-lg text-light-primary tabular-nums">
                          {formatRp(item.price)}
                        </span>
                        <div className="inline-flex items-center gap-1.5 bg-light-surface-container-low rounded-full px-1.5 py-0.5 border border-light-outline-variant/60">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.id, -1)}
                            aria-label="Kurangi"
                            className="w-6 h-6 rounded-full bg-light-surface-container-lowest flex items-center justify-center text-light-on-surface"
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              remove
                            </span>
                          </button>
                          <span className="w-5 text-center font-body text-label-lg tabular-nums">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.id, 1)}
                            aria-label="Tambah"
                            className="w-6 h-6 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center"
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              add
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Panel Pilihan Varian / Warna */}
                  {isVariantOpen && (
                    <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-2.5 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-body text-label-sm font-semibold text-light-on-surface">
                          Pilih Varian / Warna
                        </span>
                        <button
                          type="button"
                          onClick={() => setOpenVariantItemId(null)}
                          className="font-body text-[11px] text-light-primary hover:underline"
                        >
                          Tutup
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {variantOptions.map((opt) => {
                          const isSelected = opt === item.variant;
                          return (
                            <button
                              key={`${item.id}-opt-${opt}`}
                              type="button"
                              onClick={() => {
                                updateCartVariant(item.id, opt);
                                setOpenVariantItemId(null);
                              }}
                              className={`px-3 py-1.5 rounded-full font-body text-label-sm border transition-colors ${
                                isSelected
                                  ? 'bg-light-primary text-light-on-primary border-light-primary shadow-sm font-semibold'
                                  : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:border-light-primary hover:text-light-primary'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {variantOptions.length <= 1 && (
                        <p className="font-body text-[11px] text-light-on-surface-variant">
                          Saat ini produk ini memiliki satu varian ({item.variant}).
                        </p>
                      )}
                    </div>
                  )}
                </article>
                );
              })}
            </section>

            <div className="md:col-span-5 flex flex-col gap-3 md:sticky md:top-20">
            {/* Promo Code & Active Discount Vouchers */}
            <section className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-[18px] text-light-primary shrink-0"
                  aria-hidden="true"
                >
                  confirmation_number
                </span>
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder="Kode promo (coba BUNAWAN10)..."
                  className="flex-1 min-w-0 bg-transparent border-none p-0 font-mono text-mono-sm text-light-on-surface focus:outline-none focus:ring-0"
                />
                <button
                  type="button"
                  onClick={() => applyPromoCode(promoInput)}
                  className="px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0 hover:opacity-90"
                >
                  Pakai
                </button>
              </div>

              {activeVouchers.length > 0 && (
                <div className="border-t border-light-outline-variant/40 pt-2 flex flex-col gap-1.5">
                  <p className="font-body text-[11px] font-medium text-light-on-surface-variant">
                    Voucher Diskon Tersedia ({activeVouchers.length})
                  </p>
                  <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pr-0.5">
                    {activeVouchers.map((voucher) => {
                      const isApplied =
                        promoCode.trim().toUpperCase() === voucher.code.trim().toUpperCase();
                      const minReqUnmet =
                        voucher.minSubtotal > 0 && cartSubtotal < voucher.minSubtotal;
                      return (
                        <button
                          key={voucher.id}
                          type="button"
                          onClick={() => {
                            setPromoInput(voucher.code);
                            applyPromoCode(voucher.code);
                          }}
                          className={`w-full text-left rounded-md px-2.5 py-2 border transition-colors flex items-center justify-between gap-2 ${
                            isApplied
                              ? 'bg-light-primary/10 border-light-primary text-light-on-surface'
                              : 'bg-light-surface-container-lowest border-light-outline-variant/60 hover:border-light-primary'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] font-semibold text-light-primary">
                                {voucher.code}
                              </span>
                              <span className="font-body text-[11px] text-light-on-surface truncate">
                                {voucher.title}
                              </span>
                            </div>
                            <p className="font-body text-[10px] text-light-on-surface-variant truncate">
                              {voucher.minSubtotal > 0
                                ? `Min. belanja ${formatRp(voucher.minSubtotal)}`
                                : 'Tanpa minimum belanja'}
                              {(voucher.maxDiscount ?? 0) > 0 && voucher.discountType === 'percent'
                                ? ` · Maks. ${formatRp(voucher.maxDiscount ?? 0)}`
                                : ''}
                              {minReqUnmet ? ' (Belum memenuhi min.)' : ''}
                            </p>
                          </div>
                          <span className="font-body text-label-sm font-semibold text-light-primary tabular-nums shrink-0">
                            {isApplied
                              ? 'Dipakai'
                              : voucher.discountType === 'percent'
                                ? `-${voucher.discountValue}%`
                                : `-${formatRp(voucher.discountValue)}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Order Summary */}
            <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-3.5 md:p-5 flex flex-col gap-2.5">
              <h2 className="font-body text-title-md text-light-on-surface">Ringkasan Belanja</h2>
              <div className="flex items-center justify-between font-body text-body-md text-light-on-surface-variant">
                <span>Subtotal Produk</span>
                <span className="tabular-nums">{formatRp(cartSubtotal)}</span>
              </div>
              {promoDiscount > 0 && (
                <div className="flex items-center justify-between font-body text-body-md text-light-primary">
                  <span>Diskon Promo ({promoCode})</span>
                  <span className="tabular-nums">- {formatRp(promoDiscount)}</span>
                </div>
              )}
              <div className="flex items-center justify-between font-body text-body-md text-light-on-surface-variant gap-2">
                <span className="truncate">
                  Estimasi Ongkir
                  {(() => {
                    const active = shippingCouriers.find((c) => c.id === shippingSettings.defaultCourierId && c.active);
                    return active ? ` (${active.name})` : '';
                  })()}
                </span>
                <span className={`tabular-nums shrink-0 ${shippingFee === 0 && cartSubtotal > 0 ? 'text-emerald-700 font-semibold' : ''}`}>
                  {shippingFee === 0 && cartSubtotal > 0 ? 'Gratis' : formatRp(shippingFee)}
                </span>
              </div>
              <div className="flex items-center justify-between font-body text-body-md text-light-on-surface-variant">
                <span>Biaya Penanganan Aplikasi</span>
                <span className="tabular-nums">{formatRp(appHandlingFee)}</span>
              </div>
              <div className="border-t border-light-outline-variant/50 pt-2.5 flex items-center justify-between font-body text-title-md text-light-on-surface">
                <span>Total Bayar</span>
                <span className="text-light-primary tabular-nums">{formatRp(cartTotal)}</span>
              </div>
              <button
                type="button"
                onClick={handleCheckout}
                className="hidden md:inline-flex mt-2 w-full items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container transition-colors duration-state-change"
              >
                <span>Isi Data Pemesan</span>
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </section>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Floating Bottom Nav Above Checkout Footer */}
      {cart.length > 0 ? (
        <MobileFloatingFooterDock
          activeScreen="etalase"
          variant="store"
          footerClassName="px-4 py-2.5 flex items-center justify-between gap-3"
        >
          <div>
            <p className="font-body text-label-sm text-light-on-surface-variant">Total Tagihan</p>
            <p className="font-body text-headline-md text-light-primary tabular-nums">
              {formatRp(cartTotal)}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCheckout}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container transition-colors duration-state-change"
          >
            <span>Isi Data Pemesan</span>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </MobileFloatingFooterDock>
      ) : (
        <MobileFloatingFooterDock activeScreen="etalase" variant="store" />
      )}
    </div>
  );
}
