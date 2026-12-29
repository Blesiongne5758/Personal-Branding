import QRCode from 'qrcode';
import { formatRp } from '../data/initialData';
import { Product } from '../types/atelier';

export type QrLabelLayout = 'grid-a4' | 'thermal-compact' | 'hangtag';

export interface QrLabelPrintOptions {
  layout: QrLabelLayout;
  includePrice: boolean;
  includeSku: boolean;
  includeBrand: boolean;
}

export interface KasirReceiptItem {
  productId: number;
  sku: string;
  name: string;
  price: number;
  qty: number;
}

export interface KasirShoppingBagItem {
  label: string;
  price: number;
  qty: number;
}

export type KasirPaymentMethod =
  | 'Tunai'
  | 'QRIS'
  | 'Transfer Bank'
  | 'Kartu Debit/EDC'
  | 'E-Wallet';

export interface KasirReceiptSummary {
  invoiceId: string;
  createdAt: string;
  cashierName: string;
  brandName?: string;
  logoUrl?: string;
  footerText?: string;
  branchName?: string;
  branchCode?: string;
  branchAddress?: string;
  branchPhone?: string;
  customerName: string;
  customerWa?: string;
  paymentMethod: KasirPaymentMethod;
  items: KasirReceiptItem[];
  shoppingBags?: KasirShoppingBagItem[];
  subtotal: number;
  discount: number;
  promoCode?: string;
  promoDiscount?: number;
  manualDiscount?: number;
  taxLabel?: string;
  taxRatePercent?: number;
  taxAmount?: number;
  total: number;
  cashReceived?: number;
  changeAmount?: number;
  notes?: string;
  offlinePending?: boolean;
}

export function getDefaultPublicQrBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/$/, '');
  }
  return '';
}

export function normalizePublicQrBaseUrl(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/$/, '');
  if (!trimmed) return getDefaultPublicQrBaseUrl();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function buildProductQrPayload(
  product: Pick<Product, 'id' | 'sku'>,
  baseUrl?: string
): string {
  const cleanSku = (product.sku || `SKU-${product.id}`).trim();
  const origin = normalizePublicQrBaseUrl(baseUrl);
  if (origin) {
    return `${origin}/?pid=${encodeURIComponent(String(product.id))}&sku=${encodeURIComponent(cleanSku)}`;
  }
  return `BUNAWAN|${product.id}|${cleanSku}`;
}

export function parseProductQrPayload(rawText: string, products: Product[]): Product | null {
  const trimmed = (rawText || '').trim();
  if (!trimmed || products.length === 0) return null;

  // 1. Canonical format: BUNAWAN|<id>|<sku>
  if (trimmed.toUpperCase().startsWith('BUNAWAN|')) {
    const parts = trimmed.split('|');
    const parsedId = Number(parts[1]);
    const parsedSku = (parts[2] || '').trim().toLowerCase();
    if (Number.isFinite(parsedId)) {
      const byId = products.find((p) => p.id === parsedId);
      if (byId) return byId;
    }
    if (parsedSku) {
      const bySku = products.find((p) => p.sku.trim().toLowerCase() === parsedSku);
      if (bySku) return bySku;
    }
  }

  // 2. JSON payload { id, sku }
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { id?: number | string; sku?: string };
      if (parsed.id !== undefined) {
        const byId = products.find((p) => String(p.id) === String(parsed.id));
        if (byId) return byId;
      }
      if (typeof parsed.sku === 'string' && parsed.sku.trim()) {
        const targetSku = parsed.sku.trim().toLowerCase();
        const bySku = products.find((p) => p.sku.trim().toLowerCase() === targetSku);
        if (bySku) return bySku;
      }
    } catch {
      // ignore invalid JSON
    }
  }

  // 3. URL query format (?pid=..., ?productId=..., or ?sku=...)
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      const qId = u.searchParams.get('pid') || u.searchParams.get('productId') || u.searchParams.get('id');
      const qSku = u.searchParams.get('sku');
      if (qId) {
        const byId = products.find((p) => String(p.id) === qId.trim());
        if (byId) return byId;
      }
      if (qSku) {
        const lower = qSku.trim().toLowerCase();
        const bySku = products.find((p) => p.sku.trim().toLowerCase() === lower);
        if (bySku) return bySku;
      }
    } catch {
      // ignore malformed URL
    }
  }

  // 4. Plain SKU or ID
  const lowerRaw = trimmed.toLowerCase();
  const exactSku = products.find((p) => p.sku.trim().toLowerCase() === lowerRaw);
  if (exactSku) return exactSku;

  if (/^\d+$/.test(trimmed)) {
    const byNumericId = products.find((p) => String(p.id) === trimmed);
    if (byNumericId) return byNumericId;
  }

  return null;
}

export async function generateQrDataUrl(text: string, sizePx = 320): Promise<string> {
  return QRCode.toDataURL(text, {
    width: sizePx,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#111827',
      light: '#FFFFFF',
    },
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar QR'));
    img.src = src;
  });
}

function triggerDownload(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function drawTruncatedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number
) {
  if (ctx.measureText(text).width <= maxWidth) {
    ctx.fillText(text, x, y);
    return;
  }
  let clipped = text;
  while (clipped.length > 3 && ctx.measureText(`${clipped}...`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  ctx.fillText(`${clipped}...`, x, y);
}

export async function exportSingleProductQrPng(
  product: Product,
  opts: QrLabelPrintOptions,
  baseUrl?: string
): Promise<void> {
  const qrUrl = await generateQrDataUrl(buildProductQrPayload(product, baseUrl), 420);
  const qrImg = await loadImage(qrUrl);

  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 760;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Outer dashed cut border
  ctx.strokeStyle = '#D1D5DB';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 6]);
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);
  ctx.setLineDash([]);

  // Top rose-atelier accent
  ctx.fillStyle = '#981652';
  ctx.fillRect(20, 20, canvas.width - 40, 14);

  ctx.textAlign = 'center';
  if (opts.includeBrand) {
    ctx.fillStyle = '#981652';
    ctx.font = '700 24px system-ui, -apple-system, sans-serif';
    ctx.fillText('BUNAWAN ATELIER', canvas.width / 2, 78);
  }

  ctx.fillStyle = '#111827';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  drawTruncatedText(ctx, product.name, canvas.width / 2, 122, 510);

  ctx.fillStyle = '#6B7280';
  ctx.font = '500 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(product.catLabel, canvas.width / 2, 152);

  // QR Image
  const qrSize = 390;
  ctx.drawImage(qrImg, (canvas.width - qrSize) / 2, 178, qrSize, qrSize);

  let cursorY = 608;
  if (opts.includeSku) {
    ctx.fillStyle = '#374151';
    ctx.font = '600 22px monospace';
    ctx.fillText(product.sku, canvas.width / 2, cursorY);
    cursorY += 44;
  }

  if (opts.includePrice) {
    ctx.fillStyle = '#981652';
    ctx.font = '700 32px system-ui, -apple-system, sans-serif';
    ctx.fillText(formatRp(product.price), canvas.width / 2, cursorY);
  }

  ctx.fillStyle = '#6B7280';
  ctx.font = '400 15px system-ui, -apple-system, sans-serif';
  ctx.fillText('Scan Kamera HP (Detail Produk) atau Kasir Bunawan', canvas.width / 2, 714);

  const safeSlug = product.sku.replace(/[^a-zA-Z0-9_-]/g, '_');
  triggerDownload(canvas.toDataURL('image/png'), `QR_${safeSlug}.png`);
}

export async function exportQrLabelsSheetPng(
  items: Array<{ product: Product; copies: number }>,
  opts: QrLabelPrintOptions,
  baseUrl?: string
): Promise<void> {
  const expanded: Product[] = [];
  items.forEach(({ product, copies }) => {
    const qty = Math.max(0, Math.min(60, Math.round(copies)));
    for (let i = 0; i < qty; i += 1) {
      expanded.push(product);
    }
  });
  if (expanded.length === 0) return;

  // Deduplicate QR image generation per unique product id
  const qrCache = new Map<number, HTMLImageElement>();
  for (const prod of items) {
    if (!qrCache.has(prod.product.id)) {
      const dataUrl = await generateQrDataUrl(buildProductQrPayload(prod.product, baseUrl), 320);
      qrCache.set(prod.product.id, await loadImage(dataUrl));
    }
  }

  const cols = opts.layout === 'hangtag' ? 2 : opts.layout === 'thermal-compact' ? 4 : 3;
  const rows = Math.ceil(expanded.length / cols);
  const sheetWidth = 1800;
  const margin = 60;
  const gap = 28;
  const cellW = Math.floor((sheetWidth - margin * 2 - gap * (cols - 1)) / cols);
  const cellH = opts.layout === 'hangtag' ? 760 : opts.layout === 'thermal-compact' ? 430 : 540;
  const headerH = 95;
  const sheetHeight = Math.max(800, margin * 2 + headerH + rows * cellH + (rows - 1) * gap);

  const canvas = document.createElement('canvas');
  canvas.width = sheetWidth;
  canvas.height = sheetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sheetWidth, sheetHeight);

  // Sheet header
  ctx.fillStyle = '#111827';
  ctx.font = '700 32px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('BUNAWAN ATELIER — LEMBAR CETAK QR PRODUK', margin, margin + 32);

  ctx.fillStyle = '#6B7280';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Total ${expanded.length} label · Siap cetak & scan via Kasir Bunawan Digital`,
    margin,
    margin + 66
  );

  expanded.forEach((product, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = margin + col * (cellW + gap);
    const y = margin + headerH + row * (cellH + gap);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, cellW, cellH);

    // Cut guide
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(x, y, cellW, cellH);
    ctx.setLineDash([]);

    ctx.textAlign = 'center';
    const centerX = x + cellW / 2;

    if (opts.includeBrand) {
      ctx.fillStyle = '#981652';
      ctx.font = `700 ${opts.layout === 'thermal-compact' ? 16 : 20}px system-ui, sans-serif`;
      ctx.fillText('BUNAWAN ATELIER', centerX, y + 36);
    }

    ctx.fillStyle = '#111827';
    ctx.font = `700 ${opts.layout === 'thermal-compact' ? 19 : 24}px system-ui, sans-serif`;
    drawTruncatedText(ctx, product.name, centerX, y + (opts.includeBrand ? 70 : 48), cellW - 36);

    const qrImg = qrCache.get(product.id);
    const qrDim =
      opts.layout === 'hangtag' ? 390 : opts.layout === 'thermal-compact' ? 225 : 290;
    const qrX = x + (cellW - qrDim) / 2;
    const qrY = y + (opts.includeBrand ? 92 : 70);
    if (qrImg) {
      ctx.drawImage(qrImg, qrX, qrY, qrDim, qrDim);
    }

    let textY = qrY + qrDim + 34;
    if (opts.includeSku) {
      ctx.fillStyle = '#374151';
      ctx.font = `600 ${opts.layout === 'thermal-compact' ? 16 : 20}px monospace`;
      ctx.fillText(product.sku, centerX, textY);
      textY += 34;
    }
    if (opts.includePrice) {
      ctx.fillStyle = '#981652';
      ctx.font = `700 ${opts.layout === 'thermal-compact' ? 20 : 26}px system-ui, sans-serif`;
      ctx.fillText(formatRp(product.price), centerX, textY);
    }
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  triggerDownload(canvas.toDataURL('image/png'), `Label_QR_Produk_Bunawan_${dateTag}.png`);
}

export async function exportKasirReceiptPng(receipt: KasirReceiptSummary): Promise<void> {
  const qrPayload = `${receipt.invoiceId}|${receipt.total}`;
  const qrUrl = await generateQrDataUrl(qrPayload, 200);
  const qrImg = await loadImage(qrUrl);
  let logoImg: HTMLImageElement | null = null;
  if (receipt.logoUrl) {
    logoImg = await loadImage(receipt.logoUrl).catch(() => null);
  }

  const bags = receipt.shoppingBags || [];
  const width = 680;
  const lineHeight = 34;
  const logoExtra = logoImg ? 98 : 0;
  const branchExtra =
    (receipt.branchName ? 26 : 0) +
    (receipt.branchAddress ? 24 : 0) +
    (receipt.branchPhone ? 24 : 0);
  const itemsBlockHeight = Math.max(1, receipt.items.length + bags.length) * 58;
  const discountRowsExtra =
    ((receipt.promoDiscount || 0) > 0 ? 32 : 0) + ((receipt.manualDiscount || 0) > 0 ? 32 : 0);
  const notesExtra = receipt.notes ? 32 : 0;
  const height = 580 + logoExtra + branchExtra + itemsBlockHeight + discountRowsExtra + notesExtra;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#981652';
  ctx.fillRect(0, 0, width, 12);

  ctx.textAlign = 'center';
  let headerY = 40;
  if (logoImg) {
    const scale = Math.min(80 / Math.max(logoImg.width, 1), 80 / Math.max(logoImg.height, 1));
    const drawW = logoImg.width * scale;
    const drawH = logoImg.height * scale;
    ctx.drawImage(logoImg, (width - drawW) / 2, headerY, drawW, drawH);
    headerY += drawH + 18;
  } else {
    headerY = 62;
  }

  const displayBrand = (receipt.brandName || 'BUNAWAN ATELIER').trim().toUpperCase();
  ctx.fillStyle = '#111827';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  drawTruncatedText(ctx, displayBrand, width / 2, logoImg ? headerY + 14 : headerY, width - 80);
  headerY = (logoImg ? headerY + 14 : headerY) + 30;

  ctx.fillStyle = '#6B7280';
  ctx.font = '500 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('Nota Pembelian Resmi · Kasir Digital', width / 2, headerY);
  headerY += 28;

  if (receipt.branchName) {
    ctx.fillStyle = '#111827';
    ctx.font = '600 17px system-ui, sans-serif';
    drawTruncatedText(
      ctx,
      `${receipt.branchName}${receipt.branchCode ? ` (${receipt.branchCode})` : ''}`,
      width / 2,
      headerY,
      width - 80
    );
    headerY += 24;
  }
  if (receipt.branchAddress) {
    ctx.fillStyle = '#6B7280';
    ctx.font = '400 15px system-ui, sans-serif';
    drawTruncatedText(ctx, receipt.branchAddress, width / 2, headerY, width - 80);
    headerY += 22;
  }
  if (receipt.branchPhone) {
    ctx.fillStyle = '#6B7280';
    ctx.font = '400 15px system-ui, sans-serif';
    ctx.fillText(`Telp / WA: ${receipt.branchPhone}`, width / 2, headerY);
    headerY += 22;
  }

  ctx.strokeStyle = '#E5E7EB';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(40, headerY + 4);
  ctx.lineTo(width - 40, headerY + 4);
  ctx.stroke();

  let y = headerY + 38;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#374151';
  ctx.font = '600 18px monospace';
  ctx.fillText(`No. Nota  : ${receipt.invoiceId}`, 44, y);
  y += 28;
  ctx.font = '400 17px system-ui, sans-serif';
  ctx.fillText(`Waktu     : ${receipt.createdAt}`, 44, y);
  y += 26;
  ctx.fillText(`Kasir     : ${receipt.cashierName}`, 44, y);
  y += 26;
  ctx.fillText(`Pelanggan : ${receipt.customerName}`, 44, y);
  y += 22;

  ctx.beginPath();
  ctx.moveTo(40, y + 8);
  ctx.lineTo(width - 40, y + 8);
  ctx.stroke();
  y += 38;

  receipt.items.forEach((it) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#111827';
    ctx.font = '600 19px system-ui, sans-serif';
    drawTruncatedText(ctx, it.name, 44, y, width - 88);
    y += 24;

    ctx.fillStyle = '#6B7280';
    ctx.font = '400 17px monospace';
    ctx.fillText(`${it.qty}x @ ${formatRp(it.price)} [${it.sku}]`, 44, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#111827';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(formatRp(it.price * it.qty), width - 44, y);
    y += lineHeight;
  });

  bags.forEach((bag) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#111827';
    ctx.font = '600 18px system-ui, sans-serif';
    drawTruncatedText(ctx, `Kantung Belanja: ${bag.label}`, 44, y, width - 88);
    y += 24;

    ctx.fillStyle = '#6B7280';
    ctx.font = '400 16px monospace';
    ctx.fillText(`${bag.qty}x @ ${formatRp(bag.price)}`, 44, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#111827';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(formatRp(bag.price * bag.qty), width - 44, y);
    y += lineHeight;
  });

  ctx.beginPath();
  ctx.moveTo(40, y);
  ctx.lineTo(width - 40, y);
  ctx.stroke();
  y += 34;

  const drawRow = (label: string, val: string, bold = false) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = bold ? '#111827' : '#4B5563';
    ctx.font = bold ? '700 22px system-ui, sans-serif' : '500 18px system-ui, sans-serif';
    ctx.fillText(label, 44, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = bold ? '#981652' : '#111827';
    ctx.font = bold ? '700 24px system-ui, sans-serif' : '600 18px system-ui, sans-serif';
    ctx.fillText(val, width - 44, y);
    y += 32;
  };

  drawRow('Subtotal', formatRp(receipt.subtotal));
  if ((receipt.promoDiscount || 0) > 0 || (receipt.manualDiscount || 0) > 0) {
    if ((receipt.promoDiscount || 0) > 0) {
      drawRow(
        receipt.promoCode ? `Promo/Voucher (${receipt.promoCode})` : 'Promo/Voucher',
        `-${formatRp(receipt.promoDiscount || 0)}`
      );
    }
    if ((receipt.manualDiscount || 0) > 0) {
      drawRow('Diskon Manual', `-${formatRp(receipt.manualDiscount || 0)}`);
    }
  } else if (receipt.discount > 0) {
    drawRow('Diskon', `-${formatRp(receipt.discount)}`);
  }
  if ((receipt.taxAmount || 0) > 0) {
    drawRow(
      `${receipt.taxLabel || 'PPN'} (${receipt.taxRatePercent ?? 10}%)`,
      `+${formatRp(receipt.taxAmount || 0)}`
    );
  }
  drawRow('TOTAL LUNAS', formatRp(receipt.total), true);
  const payGroup = receipt.paymentMethod === 'Tunai' ? 'Tunai' : `Non Tunai · ${receipt.paymentMethod}`;
  drawRow(`Pembayaran (${payGroup})`, formatRp(receipt.cashReceived ?? receipt.total));
  if (receipt.paymentMethod === 'Tunai' && typeof receipt.changeAmount === 'number') {
    drawRow('Kembalian', formatRp(receipt.changeAmount));
  }
  if (receipt.notes) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6B7280';
    ctx.font = 'italic 16px system-ui, sans-serif';
    drawTruncatedText(ctx, `Catatan: ${receipt.notes}`, 44, y + 4, width - 88);
    y += 28;
  }

  ctx.setLineDash([]);
  ctx.drawImage(qrImg, (width - 132) / 2, y + 6, 132, 132);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#6B7280';
  ctx.font = '400 15px system-ui, sans-serif';
  ctx.fillText('Terima kasih telah berbelanja di Bunawan Atelier', width / 2, y + 162);

  triggerDownload(canvas.toDataURL('image/png'), `Nota_${receipt.invoiceId}.png`);
}
