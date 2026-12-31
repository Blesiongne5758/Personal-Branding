import { formatRp } from '../data/initialData';
import type {
  CartItem,
  DiscountVoucher,
  PrelovedItem,
  Product,
  ShippingCourier,
  ShippingSettings,
} from '../types/atelier';

export interface EstimatedCartTotals {
  itemCount: number;
  subtotal: number;
  promoCode: string;
  promoDiscount: number;
  qualifiesFreeShipping: boolean;
  courierLabel: string;
  shippingFee: number;
  appHandlingFee: number;
  total: number;
}

export interface CartTotalsInput {
  cart: CartItem[];
  promoCode?: string;
  discountVouchers?: DiscountVoucher[];
  shippingCouriers?: ShippingCourier[];
  shippingSettings?: ShippingSettings;
}

export function computeEstimatedCartTotals(input: CartTotalsInput): EstimatedCartTotals {
  const cart = Array.isArray(input.cart) ? input.cart : [];
  const itemCount = cart.reduce((sum, item) => sum + Math.max(0, item.qty || 0), 0);
  const subtotal = cart.reduce((sum, item) => sum + Math.max(0, item.price || 0) * Math.max(0, item.qty || 0), 0);

  const normalizedCode = (input.promoCode || '').trim().toUpperCase();
  let promoDiscount = 0;
  if (normalizedCode && subtotal > 0 && Array.isArray(input.discountVouchers)) {
    const matched = input.discountVouchers.find(
      (v) => v.active && v.code.trim().toUpperCase() === normalizedCode
    );
    if (matched && subtotal >= (matched.minSubtotal || 0)) {
      if (matched.discountType === 'fixed') {
        promoDiscount = Math.min(subtotal, Math.max(0, Math.round(matched.discountValue)));
      } else {
        const pct = Math.min(100, Math.max(0, matched.discountValue));
        let rawDiscount = Math.round(subtotal * (pct / 100));
        if (matched.maxDiscount && matched.maxDiscount > 0) {
          rawDiscount = Math.min(rawDiscount, Math.round(matched.maxDiscount));
        }
        promoDiscount = Math.min(subtotal, rawDiscount);
      }
    }
  }

  const couriers = Array.isArray(input.shippingCouriers) ? input.shippingCouriers : [];
  const settings = input.shippingSettings;
  const activeCouriers = couriers.filter(
    (c) => c.active && (c.category !== 'pickup' || Boolean(settings?.pickupEnabled))
  );
  const defaultCourier =
    (settings?.defaultCourierId
      ? activeCouriers.find((c) => c.id === settings.defaultCourierId)
      : undefined) ||
    activeCouriers.find((c) => c.isDefault) ||
    activeCouriers[0] ||
    null;

  const qualifiesFreeShipping = Boolean(
    subtotal > 0 &&
      settings?.freeShippingEnabled &&
      subtotal >= (settings.freeShippingMinSubtotal || 0)
  );

  const shippingFee =
    subtotal > 0
      ? qualifiesFreeShipping
        ? 0
        : defaultCourier
          ? defaultCourier.rate
          : 25000
      : 0;

  const courierLabel = qualifiesFreeShipping
    ? 'Gratis Ongkir'
    : defaultCourier
      ? `${defaultCourier.name}${defaultCourier.serviceName ? ` (${defaultCourier.serviceName})` : ''}`
      : 'Estimasi Ongkir Standar';

  const appHandlingFee = subtotal > 0 ? 2500 : 0;
  const total = Math.max(0, subtotal - promoDiscount + shippingFee + appHandlingFee);

  return {
    itemCount,
    subtotal,
    promoCode: normalizedCode,
    promoDiscount,
    qualifiesFreeShipping,
    courierLabel,
    shippingFee,
    appHandlingFee,
    total,
  };
}

export function simulateCartWithAddedItem(
  input: CartTotalsInput,
  added: { name: string; variant: string; price: number; qty: number }
): { nextCart: CartItem[]; totals: EstimatedCartTotals } {
  const baseCart = Array.isArray(input.cart) ? input.cart : [];
  const qtyToAdd = Math.max(1, added.qty || 1);
  const existingIdx = baseCart.findIndex(
    (c) => c.name === added.name && c.variant === added.variant
  );
  let nextCart: CartItem[];
  if (existingIdx >= 0) {
    nextCart = baseCart.map((item, idx) =>
      idx === existingIdx ? { ...item, qty: item.qty + qtyToAdd } : item
    );
  } else {
    nextCart = [
      ...baseCart,
      {
        id: 'preview-item',
        name: added.name,
        variant: added.variant,
        price: added.price,
        qty: qtyToAdd,
        img: '',
      },
    ];
  }
  const totals = computeEstimatedCartTotals({
    ...input,
    cart: nextCart,
  });
  return { nextCart, totals };
}

export function buildCartContextLines(input: CartTotalsInput): string[] {
  const cart = Array.isArray(input.cart) ? input.cart : [];
  const totals = computeEstimatedCartTotals(input);

  if (cart.length === 0) {
    return [
      'KERANJANG BELANJA & TOTAL PEMBELIAN LIVE:',
      '- Status: Keranjang belanja saat ini masih KOSONG (0 item, Total: Rp 0).',
    ];
  }

  const itemLines = cart.slice(0, 25).map(
    (item, idx) =>
      `  ${idx + 1}. ${item.name}${item.variant ? ` [${item.variant}]` : ''} — ${item.qty}x @ ${formatRp(
        item.price
      )} = ${formatRp(item.price * item.qty)}`
  );

  return [
    `KERANJANG BELANJA & TOTAL PEMBELIAN LIVE (${totals.itemCount} pcs):`,
    ...itemLines,
    `- Subtotal Produk: ${formatRp(totals.subtotal)}`,
    ...(totals.promoDiscount > 0
      ? [`- Diskon Promo (${totals.promoCode}): -${formatRp(totals.promoDiscount)}`]
      : totals.promoCode
        ? [`- Kode Promo Terpasang (${totals.promoCode}): belum memenuhi syarat / Rp 0`]
        : []),
    `- Estimasi Ongkir (${totals.courierLabel}): ${
      totals.qualifiesFreeShipping ? 'Gratis (Rp 0)' : formatRp(totals.shippingFee)
    }`,
    `- Biaya Penanganan Aplikasi: ${formatRp(totals.appHandlingFee)}`,
    `- ESTIMASI TOTAL PEMBELIAN: ${formatRp(totals.total)}`,
  ];
}

export function buildCartTotalReply(input: CartTotalsInput, assistantName = 'Buna'): string {
  const cart = Array.isArray(input.cart) ? input.cart : [];
  const totals = computeEstimatedCartTotals(input);

  if (cart.length === 0) {
    return `Keranjang belanja kamu saat ini masih kosong ya. Kalau mau, sebutkan saja produk dari katalog yang kamu cari—nanti ${assistantName} bantu carikan, masukkan ke keranjang, dan hitungkan totalnya!`;
  }

  const lines = cart
    .slice(0, 6)
    .map(
      (item) =>
        `• **${item.name}**${item.variant ? ` (${item.variant})` : ''} — ${item.qty}x · ${formatRp(
          item.price * item.qty
        )}`
    );
  const moreNote = cart.length > 6 ? `\n• ...dan ${cart.length - 6} item lainnya.` : '';
  const promoLine =
    totals.promoDiscount > 0
      ? `\nDiskon Promo (${totals.promoCode}): **-${formatRp(totals.promoDiscount)}**`
      : '';
  const shipText = totals.qualifiesFreeShipping
    ? 'Gratis (Rp 0)'
    : `${formatRp(totals.shippingFee)} (${totals.courierLabel})`;

  return [
    `Ini ringkasan keranjang belanja kamu saat ini (**${totals.itemCount} pcs**):`,
    `${lines.join('\n')}${moreNote}`,
    '',
    `Subtotal Produk: **${formatRp(totals.subtotal)}**${promoLine}`,
    `Estimasi Ongkir: **${shipText}**`,
    `Biaya Penanganan Aplikasi: **${formatRp(totals.appHandlingFee)}**`,
    `Total Estimasi Pembelian: **${formatRp(totals.total)}**`,
    '',
    totals.promoDiscount <= 0
      ? `Tips: kamu bisa pakai kode promo **BUNAWAN10** untuk diskon 10% sebelum checkout ya!`
      : `Mau lanjut ke Checkout atau tambah produk lain?`,
  ].join('\n');
}

export function matchVariantFromQuery(
  product: Product,
  rawHint?: string
): string {
  const variants = Array.isArray(product.variants) ? product.variants.filter(Boolean) : [];
  if (variants.length === 0) return 'Signature';
  const hint = (rawHint || '').trim().toLowerCase();
  if (!hint) return variants[0];

  const exact = variants.find((v) => v.toLowerCase() === hint);
  if (exact) return exact;
  const partial = variants.find(
    (v) => v.toLowerCase().includes(hint) || hint.includes(v.toLowerCase())
  );
  if (partial) return partial;

  const hintTokens = hint.split(/\s+/).filter((t) => t.length >= 2);
  let bestVariant = variants[0];
  let bestScore = 0;
  for (const v of variants) {
    const vl = v.toLowerCase();
    const score = hintTokens.reduce((acc, tk) => (vl.includes(tk) ? acc + 1 : acc), 0);
    if (score > bestScore) {
      bestScore = score;
      bestVariant = v;
    }
  }
  return bestVariant;
}

export function findBestCatalogMatch(
  rawQuery: string,
  products: Product[],
  preloved: PrelovedItem[]
): { product?: Product; preloved?: PrelovedItem; matchedVariant?: string; score: number } {
  const qLower = rawQuery.trim().toLowerCase();
  if (!qLower) return { score: 0 };

  const activeProducts = products.filter((p) => p.active);
  const tokens = qLower
    .replace(/[^a-z0-9\s-]/gi, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  // 1. Exact SKU or full name match
  const exactSku = activeProducts.find((p) => p.sku && p.sku.toLowerCase() === qLower);
  if (exactSku) {
    return {
      product: exactSku,
      matchedVariant: matchVariantFromQuery(exactSku, qLower),
      score: 100,
    };
  }
  const exactName = activeProducts.find((p) => p.name.toLowerCase() === qLower);
  if (exactName) {
    return {
      product: exactName,
      matchedVariant: matchVariantFromQuery(exactName, qLower),
      score: 95,
    };
  }

  // 2. Weighted scoring across products
  let bestProd: Product | undefined;
  let bestProdScore = 0;
  for (const p of activeProducts) {
    const nameL = p.name.toLowerCase();
    const skuL = (p.sku || '').toLowerCase();
    const catL = `${p.catLabel} ${p.sub}`.toLowerCase();
    const varL = (p.variants || []).join(' ').toLowerCase();
    const metaL = `${p.material || ''} ${p.desc || ''} ${p.editionLabel || ''}`.toLowerCase();

    let score = 0;
    if (nameL.includes(qLower)) score += 60;
    else if (qLower.includes(nameL) && nameL.length >= 4) score += 55;
    if (skuL && qLower.includes(skuL)) score += 50;

    for (const tk of tokens) {
      if (nameL.includes(tk)) score += 10;
      else if (skuL.includes(tk)) score += 8;
      else if (varL.includes(tk)) score += 6;
      else if (catL.includes(tk)) score += 5;
      else if (metaL.includes(tk)) score += 2;
    }

    if (score > bestProdScore) {
      bestProdScore = score;
      bestProd = p;
    }
  }

  // 3. Weighted scoring across available preloved
  const availPreloved = preloved.filter((p) => !p.sold);
  let bestPreloved: PrelovedItem | undefined;
  let bestPreScore = 0;
  for (const pr of availPreloved) {
    const nameL = pr.name.toLowerCase();
    const catL = (pr.cat || '').toLowerCase();
    let score = 0;
    if (nameL.includes(qLower)) score += 62;
    for (const tk of tokens) {
      if (nameL.includes(tk)) score += 10;
      else if (catL.includes(tk)) score += 4;
    }
    if (score > bestPreScore) {
      bestPreScore = score;
      bestPreloved = pr;
    }
  }

  if (bestPreScore > bestProdScore && bestPreloved) {
    return { preloved: bestPreloved, score: bestPreScore };
  }
  if (bestProd && bestProdScore > 0) {
    return {
      product: bestProd,
      matchedVariant: matchVariantFromQuery(bestProd, qLower),
      score: bestProdScore,
    };
  }
  if (bestPreloved && bestPreScore > 0) {
    return { preloved: bestPreloved, score: bestPreScore };
  }
  return { score: 0 };
}
