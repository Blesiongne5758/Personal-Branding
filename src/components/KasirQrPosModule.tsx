import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AtelierImage } from './AtelierImage';
import { ProductQrScanner } from './ProductQrScanner';
import { useAtelier } from '../context/AtelierContext';
import { formatRp } from '../data/initialData';
import { OrderRecord, Product } from '../types/atelier';
import {
  buildProductQrPayload,
  exportKasirReceiptPng,
  exportQrLabelsSheetPng,
  exportSingleProductQrPng,
  generateQrDataUrl,
  getDefaultPublicQrBaseUrl,
  KasirReceiptSummary,
  normalizePublicQrBaseUrl,
  parseProductQrPayload,
  QrLabelLayout,
  QrLabelPrintOptions,
} from '../utils/productQr';
import { generateFallbackQrisDataUrl } from '../utils/qrisExport';

const QR_BASE_URL_STORAGE_KEY = 'bunawan_public_qr_base_url_v1';

export type KasirQrSubMode = 'kasir' | 'printer';

interface KasirQrPosModuleProps {
  initialSubMode?: KasirQrSubMode;
  preselectedProductId?: number | null;
  onConsumePreselect?: () => void;
}

interface KasirCartLine {
  productId: number;
  sku: string;
  name: string;
  price: number;
  maxStock: number;
  availability: Product['availability'];
  img: string;
  qty: number;
}

type PrintPortalPayload =
  | {
      kind: 'qr-labels';
      items: Array<{ product: Product; qrUrl: string }>;
      options: QrLabelPrintOptions;
    }
  | {
      kind: 'receipt';
      receipt: KasirReceiptSummary;
      receiptQrUrl: string;
    };

function getOrCreatePrintPortalNode(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  let el = document.getElementById('bunawan-print-portal');
  if (!el) {
    el = document.createElement('div');
    el.id = 'bunawan-print-portal';
    document.body.appendChild(el);
  }
  return el;
}

export function KasirQrPosModule({
  initialSubMode = 'kasir',
  preselectedProductId = null,
  onConsumePreselect,
}: KasirQrPosModuleProps) {
  const {
    products,
    orders,
    paymentSettings,
    activeAdminSession,
    updateProduct,
    recordKasirSale,
    showToast,
  } = useAtelier();

  const [subMode, setSubMode] = useState<KasirQrSubMode>(initialSubMode);

  // Sync subMode/preselection when jumped from Tab Produk ("Cetak QR")
  useEffect(() => {
    if (preselectedProductId) {
      setSubMode('printer');
      setSelectedCopies((prev) => ({
        ...prev,
        [preselectedProductId]: Math.max(1, prev[preselectedProductId] || 1),
      }));
      onConsumePreselect?.();
    }
  }, [preselectedProductId, onConsumePreselect]);

  const [publicQrBaseUrl, setPublicQrBaseUrl] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const saved = localStorage.getItem(QR_BASE_URL_STORAGE_KEY);
      if (saved && saved.trim()) return saved.trim();
    } catch {
      // ignore storage errors
    }
    return getDefaultPublicQrBaseUrl();
  });

  useEffect(() => {
    try {
      if (publicQrBaseUrl.trim()) {
        localStorage.setItem(QR_BASE_URL_STORAGE_KEY, publicQrBaseUrl.trim());
      } else {
        localStorage.removeItem(QR_BASE_URL_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [publicQrBaseUrl]);

  // === Shared QR Cache for instant preview & printing ===
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});
  const qrCacheRef = useRef<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    const generateAll = async () => {
      const nextEntries: Record<string, string> = {};
      for (const p of products) {
        const payload = buildProductQrPayload(p, publicQrBaseUrl);
        if (!qrCacheRef.current[payload]) {
          try {
            const url = await generateQrDataUrl(payload, 260);
            qrCacheRef.current[payload] = url;
            nextEntries[payload] = url;
          } catch {
            // ignore individual QR error
          }
        }
      }
      if (!cancelled && Object.keys(nextEntries).length > 0) {
        setQrDataUrls((prev) => ({ ...prev, ...nextEntries }));
      }
    };
    void generateAll();
    return () => {
      cancelled = true;
    };
  }, [products, publicQrBaseUrl]);

  // === Print Portal State ===
  const [portalNode, setPortalNode] = useState<HTMLElement | null>(null);
  const [printPayload, setPrintPayload] = useState<PrintPortalPayload | null>(null);

  useEffect(() => {
    setPortalNode(getOrCreatePrintPortalNode());
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-bunawan-sheet');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-bunawan-sheet');
    };
  }, []);

  const triggerSystemPrint = (payload: PrintPortalPayload) => {
    setPrintPayload(payload);
    document.body.classList.add('printing-bunawan-sheet');
    window.setTimeout(() => {
      window.print();
      // Safety cleanup for browsers that don't fire afterprint reliably
      window.setTimeout(() => {
        document.body.classList.remove('printing-bunawan-sheet');
      }, 1500);
    }, 180);
  };

  // =========================================================================
  // MODE 1: KASIR BUNAWAN DIGITAL (SCAN QR & POS)
  // =========================================================================
  const [kasirCart, setKasirCart] = useState<KasirCartLine[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [lastScanNotice, setLastScanNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [posSearchQuery, setPosSearchQuery] = useState('');

  const [customerName, setCustomerName] = useState('Pelanggan Walk-In');
  const [customerWa, setCustomerWa] = useState('');
  const [discountInput, setDiscountInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<
    'Tunai' | 'QRIS' | 'Transfer Bank' | 'Kartu Debit/EDC'
  >('Tunai');
  const [cashReceivedInput, setCashReceivedInput] = useState('');
  const [kasirNotes, setKasirNotes] = useState('');
  const [showCounterQris, setShowCounterQris] = useState(false);
  const [counterQrisZoomOpen, setCounterQrisZoomOpen] = useState(false);
  const [qrSheetModalOpen, setQrSheetModalOpen] = useState(false);

  const [activeReceipt, setActiveReceipt] = useState<KasirReceiptSummary | null>(null);
  const [activeReceiptQrUrl, setActiveReceiptQrUrl] = useState<string>('');
  const [exportingReceipt, setExportingReceipt] = useState(false);

  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const kasirCartPanelRef = useRef<HTMLElement | null>(null);

  const scrollToKasirCart = () => {
    kasirCartPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const counterQrisUrl = useMemo(() => {
    if (paymentSettings.qrisImageUrl?.trim()) return paymentSettings.qrisImageUrl.trim();
    return generateFallbackQrisDataUrl({
      qrisFilename: paymentSettings.qrisFilename,
      rekHolder: paymentSettings.rekHolder,
    });
  }, [paymentSettings.qrisImageUrl, paymentSettings.qrisFilename, paymentSettings.rekHolder]);

  const addProductToKasirCart = (product: Product, sourceLabel = 'Scan QR') => {
    const existing = kasirCart.find((c) => c.productId === product.id);
    const currentQty = existing?.qty || 0;

    if (product.availability === 'ready' && product.stock <= 0) {
      setLastScanNotice({
        text: `${product.name} (${product.sku}) stok sedang kosong (0).`,
        ok: false,
      });
      showToast(`Stok ${product.name} sedang habis`);
      return;
    }

    if (product.availability === 'ready' && currentQty + 1 > product.stock) {
      setLastScanNotice({
        text: `Jumlah ${product.name} sudah mencapai batas stok tersedia (${product.stock}).`,
        ok: false,
      });
      showToast(`Maksimal stok tersedia: ${product.stock}`);
      return;
    }

    setKasirCart((prev) => {
      const idx = prev.findIndex((item) => item.productId === product.id);
      if (idx >= 0) {
        return prev.map((item, i) =>
          i === idx ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          price: product.price,
          maxStock: product.stock,
          availability: product.availability,
          img: product.img,
          qty: 1,
        },
      ];
    });

    setLastScanNotice({
      text: `${sourceLabel}: ${product.name} [${product.sku}] — ${formatRp(product.price)}`,
      ok: true,
    });
    showToast(`Ditambahkan ke kasir: ${product.name}`);
  };

  const handleQrScanDecoded = (decodedText: string) => {
    const matched = parseProductQrPayload(decodedText, products);
    if (!matched) {
      setLastScanNotice({
        text: `QR terbaca ("${decodedText.slice(0, 42)}") namun tidak cocok dengan produk di katalog.`,
        ok: false,
      });
      showToast('Kode QR tidak ditemukan di katalog produk');
      return;
    }
    addProductToKasirCart(matched, 'Scan Kamera QR');
  };

  const handleManualCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = manualInput.trim();
    if (!raw) return;

    const exactMatched = parseProductQrPayload(raw, products);
    if (exactMatched) {
      addProductToKasirCart(exactMatched, 'Input SKU/QR');
      setManualInput('');
      return;
    }

    // Fallback fuzzy name match if unambiguous single match
    const q = raw.toLowerCase();
    const nameMatches = products.filter(
      (p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    );
    if (nameMatches.length === 1) {
      addProductToKasirCart(nameMatches[0], 'Cari Cepat');
      setManualInput('');
    } else if (nameMatches.length > 1) {
      setPosSearchQuery(raw);
      setLastScanNotice({
        text: `Ditemukan ${nameMatches.length} produk cocok dengan "${raw}". Pilih dari daftar cepat di bawah.`,
        ok: true,
      });
    } else {
      setLastScanNotice({
        text: `SKU atau kode QR "${raw}" tidak ditemukan.`,
        ok: false,
      });
    }
  };

  const updateKasirQty = (productId: number, delta: number) => {
    setKasirCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const nextQty = item.qty + delta;
          if (nextQty <= 0) return null;
          if (item.availability === 'ready' && nextQty > item.maxStock) {
            showToast(`Stok tersedia hanya ${item.maxStock}`);
            return item;
          }
          return { ...item, qty: nextQty };
        })
        .filter((x): x is KasirCartLine => x !== null)
    );
  };

  const kasirSubtotal = useMemo(
    () => kasirCart.reduce((sum, it) => sum + it.price * it.qty, 0),
    [kasirCart]
  );
  const kasirDiscount = useMemo(() => {
    const num = Math.max(0, Math.round(Number(discountInput) || 0));
    return Math.min(kasirSubtotal, num);
  }, [discountInput, kasirSubtotal]);
  const kasirTotal = Math.max(0, kasirSubtotal - kasirDiscount);
  const cashReceivedNum = Math.max(0, Math.round(Number(cashReceivedInput) || 0));
  const cashChange = paymentMethod === 'Tunai' ? cashReceivedNum - kasirTotal : 0;

  const filteredPosCatalog = useMemo(() => {
    const q = posSearchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.active) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.catLabel.toLowerCase().includes(q)
      );
    });
  }, [products, posSearchQuery]);

  const recentPosOrders = useMemo(
    () => orders.filter((o) => o.id.startsWith('POS-')).slice(0, 6),
    [orders]
  );

  const handleCompleteKasirSale = async () => {
    if (kasirCart.length === 0) {
      showToast('Tambahkan minimal 1 produk sebelum memproses transaksi');
      return;
    }
    if (paymentMethod === 'Tunai' && cashReceivedNum > 0 && cashReceivedNum < kasirTotal) {
      showToast('Nominal uang diterima kurang dari total tagihan');
      return;
    }

    const effectiveCash =
      paymentMethod === 'Tunai'
        ? cashReceivedNum > 0
          ? cashReceivedNum
          : kasirTotal
        : kasirTotal;

    const savedOrder = recordKasirSale({
      customerName: customerName.trim() || 'Pelanggan Walk-In',
      customerWa: customerWa.trim() || undefined,
      paymentMethod,
      cashReceived: effectiveCash,
      discountAmount: kasirDiscount,
      notes: kasirNotes.trim() || undefined,
      items: kasirCart.map((it) => ({
        productId: it.productId,
        sku: it.sku,
        name: it.name,
        price: it.price,
        qty: it.qty,
      })),
    });

    const summary: KasirReceiptSummary = {
      invoiceId: savedOrder.id,
      createdAt: savedOrder.createdAt,
      cashierName: activeAdminSession?.displayName || 'Kasir Bunawan',
      customerName: savedOrder.name,
      customerWa: savedOrder.wa !== '-' ? savedOrder.wa : undefined,
      paymentMethod,
      items: kasirCart.map((it) => ({
        productId: it.productId,
        sku: it.sku,
        name: it.name,
        price: it.price,
        qty: it.qty,
      })),
      subtotal: kasirSubtotal,
      discount: kasirDiscount,
      total: kasirTotal,
      cashReceived: effectiveCash,
      changeAmount: paymentMethod === 'Tunai' ? Math.max(0, effectiveCash - kasirTotal) : 0,
      notes: kasirNotes.trim() || undefined,
    };

    const receiptQr = await generateQrDataUrl(`${summary.invoiceId}|${summary.total}`, 180).catch(
      () => ''
    );
    setActiveReceipt(summary);
    setActiveReceiptQrUrl(receiptQr);

    // Reset current register cart for next customer
    setKasirCart([]);
    setDiscountInput('');
    setCashReceivedInput('');
    setKasirNotes('');
    setCustomerName('Pelanggan Walk-In');
    setCustomerWa('');
    setShowCounterQris(false);
  };

  // =========================================================================
  // MODE 2: BUAT & CETAK QR PRODUK (QR CREATOR & PRINTER)
  // =========================================================================
  const [qrSearchQuery, setQrSearchQuery] = useState('');
  const [qrCatFilter, setQrCatFilter] = useState('Semua');
  const [selectedCopies, setSelectedCopies] = useState<Record<number, number>>(() => {
    const initial: Record<number, number> = {};
    products.slice(0, 4).forEach((p) => {
      initial[p.id] = 1;
    });
    return initial;
  });
  const [printLayout, setPrintLayout] = useState<QrLabelLayout>('grid-a4');
  const [includePrice, setIncludePrice] = useState(true);
  const [includeSku, setIncludeSku] = useState(true);
  const [includeBrand, setIncludeBrand] = useState(true);
  const [editingSkuId, setEditingSkuId] = useState<number | null>(null);
  const [skuDraft, setSkuDraft] = useState('');
  const [exportingSheet, setExportingSheet] = useState(false);

  const qrCategories = useMemo(
    () => ['Semua', ...Array.from(new Set(products.map((p) => p.catLabel)))],
    [products]
  );

  const filteredQrProducts = useMemo(() => {
    const q = qrSearchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (qrCatFilter !== 'Semua' && p.catLabel !== qrCatFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.catLabel.toLowerCase().includes(q)
      );
    });
  }, [products, qrSearchQuery, qrCatFilter]);

  const selectedLabelItems = useMemo(() => {
    const list: Array<{ product: Product; copies: number }> = [];
    products.forEach((p) => {
      const qty = selectedCopies[p.id] || 0;
      if (qty > 0) {
        list.push({ product: p, copies: qty });
      }
    });
    return list;
  }, [products, selectedCopies]);

  const totalLabelsToPrint = useMemo(
    () => selectedLabelItems.reduce((sum, item) => sum + item.copies, 0),
    [selectedLabelItems]
  );

  const expandedPrintableLabels = useMemo(() => {
    const expanded: Array<{ product: Product; qrUrl: string }> = [];
    selectedLabelItems.forEach(({ product, copies }) => {
      const payload = buildProductQrPayload(product, publicQrBaseUrl);
      const qrUrl = qrDataUrls[payload] || '';
      const safeQty = Math.min(60, Math.max(0, copies));
      for (let i = 0; i < safeQty; i += 1) {
        expanded.push({ product, qrUrl });
      }
    });
    return expanded;
  }, [selectedLabelItems, qrDataUrls, publicQrBaseUrl]);

  const printOptions: QrLabelPrintOptions = {
    layout: printLayout,
    includePrice,
    includeSku,
    includeBrand,
  };

  const setProductPrintQty = (id: number, qty: number) => {
    const clean = Math.max(0, Math.min(60, Math.round(qty)));
    setSelectedCopies((prev) => {
      if (clean === 0) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: clean };
    });
  };

  const handleSelectFilteredAll = () => {
    setSelectedCopies((prev) => {
      const next = { ...prev };
      filteredQrProducts.forEach((p) => {
        if (!next[p.id]) next[p.id] = 1;
      });
      return next;
    });
    showToast(`${filteredQrProducts.length} produk dipilih untuk cetak QR`);
  };

  const handleSelectReadyStockQty = () => {
    const next: Record<number, number> = {};
    filteredQrProducts.forEach((p) => {
      if (p.stock > 0) {
        next[p.id] = Math.min(30, p.stock);
      }
    });
    setSelectedCopies(next);
    showToast('Jumlah label disinkronkan dengan stok produk tersedia');
  };

  const handlePrintQrSheet = async () => {
    if (selectedLabelItems.length === 0) {
      showToast('Pilih minimal 1 produk untuk dicetak label QR-nya');
      return;
    }
    // Guarantee every QR data URL exists before mounting print portal
    const resolvedMap = { ...qrDataUrls };
    for (const { product } of selectedLabelItems) {
      const payload = buildProductQrPayload(product, publicQrBaseUrl);
      if (!resolvedMap[payload]) {
        resolvedMap[payload] = await generateQrDataUrl(payload, 300);
      }
    }
    setQrDataUrls(resolvedMap);

    const expanded: Array<{ product: Product; qrUrl: string }> = [];
    selectedLabelItems.forEach(({ product, copies }) => {
      const qrUrl = resolvedMap[buildProductQrPayload(product, publicQrBaseUrl)] || '';
      const count = Math.min(60, Math.max(0, copies));
      for (let i = 0; i < count; i += 1) {
        expanded.push({ product, qrUrl });
      }
    });

    triggerSystemPrint({
      kind: 'qr-labels',
      items: expanded,
      options: printOptions,
    });
  };

  const handleDownloadQrSheetPng = async () => {
    if (selectedLabelItems.length === 0) {
      showToast('Pilih minimal 1 produk terlebih dahulu');
      return;
    }
    setExportingSheet(true);
    try {
      await exportQrLabelsSheetPng(selectedLabelItems, printOptions, publicQrBaseUrl);
      showToast(`Lembar ${totalLabelsToPrint} label QR berhasil diunduh`);
    } catch {
      showToast('Gagal mengekspor gambar lembar QR');
    } finally {
      setExportingSheet(false);
    }
  };

  const handleOpenRecentPosReceipt = async (o: OrderRecord) => {
    const parsedItems = o.items.map((line, idx) => {
      const qtyMatch = line.match(/\((\d+)x\s*@\s*Rp\s*([\d.]+)\)/i);
      const skuMatch = line.match(/\[([^\]]+)\]/);
      const cleanName = line
        .replace(/\[[^\]]+\]/g, '')
        .replace(/\(\d+x\s*@\s*Rp\s*[\d.]+\)/gi, '')
        .trim();
      const qty = qtyMatch ? Number(qtyMatch[1]) || 1 : 1;
      const unitPrice = qtyMatch ? Number(qtyMatch[2].replace(/\./g, '')) || 0 : o.total;
      return {
        productId: idx + 1,
        sku: skuMatch ? skuMatch[1] : 'SKU',
        name: cleanName || line,
        price: unitPrice,
        qty,
      };
    });
    const subtotal = parsedItems.reduce((s, it) => s + it.price * it.qty, 0) || o.total;
    const summary: KasirReceiptSummary = {
      invoiceId: o.id,
      createdAt: o.createdAt,
      cashierName: activeAdminSession?.displayName || 'Kasir Bunawan',
      customerName: o.name,
      customerWa: o.wa !== '-' ? o.wa : undefined,
      paymentMethod: o.payment.includes('QRIS')
        ? 'QRIS'
        : o.payment.includes('Transfer')
          ? 'Transfer Bank'
          : o.payment.includes('Kartu')
            ? 'Kartu Debit/EDC'
            : 'Tunai',
      items: parsedItems,
      subtotal,
      discount: Math.max(0, subtotal - o.total),
      total: o.total,
    };
    const qrUrl = await generateQrDataUrl(`${summary.invoiceId}|${summary.total}`, 180).catch(
      () => ''
    );
    setActiveReceipt(summary);
    setActiveReceiptQrUrl(qrUrl);
  };

  const kasirItemCount = kasirCart.reduce((s, it) => s + it.qty, 0);

  return (
    <section className="flex flex-col gap-3.5 sm:gap-4 min-w-0">
      {/* Sub-Mode Header & Switcher */}
      <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/80 p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
        <div className="min-w-0">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Kasir Bunawan Digital &amp; Pencetak QR Produk
          </h2>
          <p className="font-body text-label-sm text-light-on-surface-variant">
            Buat dan cetak label QR produk untuk dipindai langsung memakai kamera di kasir butik.
          </p>
        </div>

        <div className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-light-surface-container-high border border-light-outline-variant/60 shrink-0">
          <button
            type="button"
            onClick={() => setSubMode('kasir')}
            className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-lg font-body text-label-sm font-semibold transition-colors whitespace-nowrap ${
              subMode === 'kasir'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
              point_of_sale
            </span>
            <span className="sm:hidden">Kasir Scan</span>
            <span className="hidden sm:inline">Kasir Digital (Scan QR)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubMode('printer')}
            className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-lg font-body text-label-sm font-semibold transition-colors whitespace-nowrap ${
              subMode === 'printer'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
              print
            </span>
            <span className="sm:hidden">Cetak QR</span>
            <span className="hidden sm:inline">Buat &amp; Cetak QR Produk</span>
          </button>
        </div>
      </div>

      {/* Mobile Quick Cart Summary Jump Bar */}
      {subMode === 'kasir' && (
        <div className="lg:hidden rounded-xl bg-light-surface-container-low border border-light-outline-variant/80 px-3 py-2.5 flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <p className="font-body text-label-sm text-light-on-surface font-semibold truncate">
              Keranjang Kasir · {kasirItemCount} item
            </p>
            <p className="font-body text-title-md text-light-primary font-bold tabular-nums">
              {formatRp(kasirTotal)}
            </p>
          </div>
          <button
            type="button"
            onClick={scrollToKasirCart}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-body text-label-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              shopping_bag
            </span>
            <span>Ke Pembayaran</span>
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-MODE 1: KASIR BUNAWAN DIGITAL (POS + SCANNER KAMERA)          */}
      {/* ================================================================= */}
      {subMode === 'kasir' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start min-w-0">
          {/* Left 7 Cols: Camera Scanner + Hardware/Manual SKU + Catalog Picker */}
          <div className="lg:col-span-7 lg:col-start-1 flex flex-col gap-3.5 min-w-0">
            <ProductQrScanner
              onScan={handleQrScanDecoded}
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((s) => !s)}
              lastScanNotice={lastScanNotice}
            />

            {/* Manual SKU / USB Scanner & Quick Product Picker */}
            <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/80 p-3 sm:p-3.5 flex flex-col gap-3 min-w-0">
              <form onSubmit={handleManualCodeSubmit} className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1 min-w-0">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  >
                    barcode_reader
                  </span>
                  <input
                    ref={manualInputRef}
                    type="text"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder="Ketik SKU (mis. SKU-AT-101) atau arahkan scanner USB..."
                    className="w-full h-10 pl-9 pr-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="h-10 px-4 rounded-lg bg-light-primary text-light-on-primary font-body text-label-lg font-semibold hover:bg-light-primary-container transition-colors whitespace-nowrap shrink-0"
                >
                  Tambah SKU
                </button>
              </form>

              <div className="border-t border-light-outline-variant/40 pt-3 flex flex-col gap-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="font-body text-title-md text-light-on-surface">
                    Pilih Cepat Katalog ({filteredPosCatalog.length})
                  </h3>
                  <input
                    type="search"
                    value={posSearchQuery}
                    onChange={(e) => setPosSearchQuery(e.target.value)}
                    placeholder="Cari nama produk atau kategori..."
                    className="w-full sm:w-56 h-9 sm:h-8 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-0.5">
                  {filteredPosCatalog.slice(0, 12).map((p) => {
                    const outOfStock = p.availability === 'ready' && p.stock <= 0;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={outOfStock}
                        onClick={() => addProductToKasirCart(p, 'Ketuk Katalog')}
                        className="text-left min-h-[60px] rounded-lg border border-light-outline-variant/70 bg-light-surface-container-low/50 hover:border-light-primary p-2 flex items-center gap-2.5 transition-colors disabled:opacity-50"
                      >
                        <AtelierImage
                          src={p.img}
                          alt={p.name}
                          className="w-11 h-11 rounded-md object-cover shrink-0 bg-light-surface-container-high"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-body text-label-lg text-light-on-surface truncate">
                            {p.name}
                          </p>
                          <p className="font-mono text-[11px] text-light-on-surface-variant truncate tabular-nums">
                            {p.sku} · Stok: {p.stock}
                          </p>
                          <p className="font-body text-label-sm font-semibold text-light-primary tabular-nums">
                            {formatRp(p.price)}
                          </p>
                        </div>
                        <span className="material-symbols-outlined text-[20px] text-light-primary shrink-0" aria-hidden="true">
                          add_circle
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Right 5 Cols: Active Kasir Register & Checkout (sits right below Quick Picker on mobile) */}
          <aside
            ref={kasirCartPanelRef}
            className="lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/80 p-3 sm:p-3.5 flex flex-col gap-3 lg:sticky lg:top-4 min-w-0 scroll-mt-20"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/50">
              <div>
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  Keranjang Kasir
                </h3>
                <p className="font-body text-label-sm text-light-on-surface-variant tabular-nums">
                  {kasirItemCount} item siap dibayar
                </p>
              </div>
              {kasirCart.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setKasirCart([]);
                    setLastScanNotice(null);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-light-error-container text-light-on-error-container font-body text-label-sm font-medium whitespace-nowrap"
                >
                  Kosongkan
                </button>
              )}
            </div>

            {kasirCart.length === 0 ? (
              <div className="rounded-lg bg-light-surface-container-low/70 border border-dashed border-light-outline-variant p-6 text-center flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-[32px] text-light-on-surface-variant" aria-hidden="true">
                  qr_code_scanner
                </span>
                <p className="font-body text-body-md text-light-on-surface">
                  Belum ada item di kasir.
                </p>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Scan QR produk memakai kamera atau pilih produk dari katalog cepat.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-64 overflow-y-auto pr-0.5">
                {kasirCart.map((item) => (
                  <div
                    key={item.productId}
                    className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-2.5 flex items-center justify-between gap-2.5 min-w-0"
                  >
                    <AtelierImage
                      src={item.img}
                      alt={item.name}
                      className="w-11 h-11 rounded-md object-cover shrink-0 bg-light-surface-container-lowest"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-body text-label-lg text-light-on-surface truncate">
                        {item.name}
                      </p>
                      <p className="font-mono text-[11px] text-light-on-surface-variant truncate tabular-nums">
                        {item.sku} · {formatRp(item.price)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateKasirQty(item.productId, -1)}
                        aria-label={`Kurangi jumlah ${item.name}`}
                        className="w-9 h-9 sm:w-7 sm:h-7 rounded-md bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center text-light-on-surface"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          remove
                        </span>
                      </button>
                      <span className="w-7 text-center font-body text-label-lg font-semibold tabular-nums">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateKasirQty(item.productId, 1)}
                        aria-label={`Tambah jumlah ${item.name}`}
                        className="w-9 h-9 sm:w-7 sm:h-7 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          add
                        </span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Customer & Discount */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-light-outline-variant/40">
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface-variant">
                  Nama Pelanggan
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Pelanggan Walk-In"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface-variant">
                  No. WhatsApp (Opsional)
                </label>
                <input
                  type="text"
                  value={customerWa}
                  onChange={(e) => setCustomerWa(e.target.value)}
                  placeholder="08..."
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface-variant">
                  Diskon (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  placeholder="0"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface-variant">
                  Catatan Struk
                </label>
                <input
                  type="text"
                  value={kasirNotes}
                  onChange={(e) => setKasirNotes(e.target.value)}
                  placeholder="Mis. Bungkus kado"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>
            </div>

            {/* Payment Method */}
            <div className="flex flex-col gap-1.5">
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Metode Pembayaran
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['Tunai', 'QRIS', 'Transfer Bank', 'Kartu Debit/EDC'] as const).map(
                  (method) => {
                    const isAct = paymentMethod === method;
                    return (
                      <button
                        key={method}
                        type="button"
                        onClick={() => {
                          setPaymentMethod(method);
                          setShowCounterQris(method === 'QRIS');
                        }}
                        className={`min-h-[42px] px-2 py-2 rounded-lg border font-body text-label-sm font-medium transition-colors truncate ${
                          isAct
                            ? 'bg-light-primary text-light-on-primary border-light-primary'
                            : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface'
                        }`}
                      >
                        {method}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {/* Cash Input + Change Calculator */}
            {paymentMethod === 'Tunai' && (
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-2.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-body text-label-sm text-light-on-surface">
                    Uang Diterima (Rp)
                  </label>
                  <button
                    type="button"
                    onClick={() => setCashReceivedInput(String(kasirTotal))}
                    className="font-body text-label-sm font-semibold text-light-primary hover:underline whitespace-nowrap"
                  >
                    Uang Pas
                  </button>
                </div>
                <input
                  type="number"
                  min={0}
                  value={cashReceivedInput}
                  onChange={(e) => setCashReceivedInput(e.target.value)}
                  placeholder={kasirTotal > 0 ? String(kasirTotal) : '0'}
                  className="w-full h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-title-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                />
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5">
                  {[50000, 100000, 200000, 500000].map((nom) => (
                    <button
                      key={nom}
                      type="button"
                      onClick={() => setCashReceivedInput(String(nom))}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-body text-[11px] text-light-on-surface tabular-nums hover:border-light-primary"
                    >
                      {formatRp(nom)}
                    </button>
                  ))}
                </div>
                {kasirTotal > 0 && cashReceivedNum > 0 && (
                  <div className="flex items-center justify-between pt-1 border-t border-light-outline-variant/40">
                    <span className="font-body text-label-sm text-light-on-surface-variant">
                      {cashChange >= 0 ? 'Kembalian' : 'Kurang Bayar'}
                    </span>
                    <span
                      className={`font-body text-title-md font-semibold tabular-nums ${
                        cashChange >= 0 ? 'text-light-primary' : 'text-light-error'
                      }`}
                    >
                      {formatRp(Math.abs(cashChange))}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Counter QRIS Inline Display */}
            {paymentMethod === 'QRIS' && showCounterQris && (
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-2.5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setCounterQrisZoomOpen(true)}
                  aria-label="Perbesar QRIS Kasir"
                  className="w-20 h-20 rounded-md bg-white border border-light-outline-variant p-1 shrink-0 hover:border-light-primary transition-colors"
                >
                  <img
                    src={counterQrisUrl}
                    alt={`QRIS ${paymentSettings.rekHolder}`}
                    className="w-full h-full object-contain"
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="font-body text-label-lg font-semibold text-light-on-surface">
                    QRIS {paymentSettings.rekHolder}
                  </p>
                  <p className="font-body text-label-sm text-light-on-surface-variant">
                    Tunjukkan kode QRIS ini agar pelanggan memindai nominal {formatRp(kasirTotal)}.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCounterQrisZoomOpen(true)}
                    className="mt-1 font-body text-[11px] font-semibold text-light-primary hover:underline"
                  >
                    Perbesar Layar QRIS
                  </button>
                </div>
              </div>
            )}

            {/* Totals & Checkout CTA */}
            <div className="pt-2 border-t border-light-outline-variant/60 flex flex-col gap-1.5">
              <div className="flex items-center justify-between font-body text-label-sm text-light-on-surface-variant">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatRp(kasirSubtotal)}</span>
              </div>
              {kasirDiscount > 0 && (
                <div className="flex items-center justify-between font-body text-label-sm text-light-primary">
                  <span>Diskon</span>
                  <span className="tabular-nums">-{formatRp(kasirDiscount)}</span>
                </div>
              )}
              <div className="flex items-center justify-between font-body text-title-md text-light-on-surface pt-1">
                <span>Total Tagihan</span>
                <span className="font-headline text-headline-md text-light-primary tabular-nums">
                  {formatRp(kasirTotal)}
                </span>
              </div>

              <button
                type="button"
                disabled={kasirCart.length === 0}
                onClick={() => void handleCompleteKasirSale()}
                className="mt-1.5 min-h-[46px] w-full py-2.5 px-4 rounded-xl bg-light-primary text-light-on-primary font-body text-label-lg font-semibold hover:bg-light-primary-container transition-colors flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  receipt_long
                </span>
                <span>Proses &amp; Cetak Struk Lunas</span>
              </button>
            </div>
          </aside>

          {/* Recent POS Transactions (below checkout on mobile, left column row 2 on desktop) */}
          {recentPosOrders.length > 0 && (
            <div className="lg:col-span-7 lg:col-start-1 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/80 p-3 sm:p-3.5 flex flex-col gap-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <h3 className="font-body text-title-md text-light-on-surface">
                  Transaksi Kasir Terakhir
                </h3>
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Ketuk untuk cetak ulang struk
                </span>
              </div>
              <div className="divide-y divide-light-outline-variant/40">
                {recentPosOrders.map((o) => (
                  <div
                    key={o.id}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[12px] text-light-primary truncate">
                        {o.id} · {o.name}
                      </p>
                      <p className="font-body text-label-sm text-light-on-surface-variant truncate">
                        {o.payment} · {o.createdAt}
                      </p>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      <span className="font-body text-label-lg font-semibold text-light-on-surface tabular-nums">
                        {formatRp(o.total)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleOpenRecentPosReceipt(o)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-light-surface-container-high border border-light-outline-variant font-body text-label-sm text-light-on-surface hover:border-light-primary whitespace-nowrap"
                      >
                        Lihat Struk
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-MODE 2: BUAT & CETAK QR PRODUK (QR CREATOR & PRINTER)        */}
      {/* ================================================================= */}
      {subMode === 'printer' && (
        <div className="flex flex-col gap-4 min-w-0">
          {/* Print Controls & Settings Toolbar */}
          <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/80 p-3 sm:p-3.5 flex flex-col gap-3 min-w-0">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 min-w-0">
                <input
                  type="search"
                  value={qrSearchQuery}
                  onChange={(e) => setQrSearchQuery(e.target.value)}
                  placeholder="Cari nama produk atau SKU..."
                  className="w-full sm:w-64 h-10 sm:h-9 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
                />
                <select
                  value={qrCatFilter}
                  onChange={(e) => setQrCatFilter(e.target.value)}
                  className="w-full sm:w-auto h-10 sm:h-9 px-2.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                >
                  {qrCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-3 sm:flex items-center gap-1.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleSelectFilteredAll}
                    className="min-h-[40px] sm:h-9 px-2 sm:px-3 rounded-lg bg-light-surface-container-high border border-light-outline-variant font-body text-[11px] sm:text-label-sm text-light-on-surface hover:border-light-primary truncate"
                  >
                    Pilih ({filteredQrProducts.length})
                  </button>
                  <button
                    type="button"
                    onClick={handleSelectReadyStockQty}
                    className="min-h-[40px] sm:h-9 px-2 sm:px-3 rounded-lg bg-light-surface-container-high border border-light-outline-variant font-body text-[11px] sm:text-label-sm text-light-on-surface hover:border-light-primary truncate"
                  >
                    Stok
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCopies({})}
                    className="min-h-[40px] sm:h-9 px-2 sm:px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-[11px] sm:text-label-sm text-light-on-surface-variant hover:text-light-on-surface truncate"
                  >
                    Reset
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
                <button
                  type="button"
                  disabled={totalLabelsToPrint === 0 || exportingSheet}
                  onClick={() => void handleDownloadQrSheetPng()}
                  className="min-h-[42px] sm:h-9 px-3 sm:px-3.5 rounded-lg bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-50 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                    download
                  </span>
                  <span className="truncate">{exportingSheet ? 'Memproses...' : 'Unduh PNG'}</span>
                </button>
                <button
                  type="button"
                  disabled={totalLabelsToPrint === 0}
                  onClick={() => void handlePrintQrSheet()}
                  className="min-h-[42px] sm:h-9 px-3 sm:px-4 rounded-lg bg-light-primary text-light-on-primary font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-light-primary-container disabled:opacity-50 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                    print
                  </span>
                  <span className="truncate">Cetak QR ({totalLabelsToPrint})</span>
                </button>
              </div>
            </div>

            {/* Paper Layout & Field Options */}
            <div className="pt-2.5 border-t border-light-outline-variant/40 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-body text-label-sm text-light-on-surface-variant mr-1 w-full sm:w-auto">
                  Format Kertas:
                </span>
                {(
                  [
                    { id: 'grid-a4', label: 'Grid A4 (3 Kolom)' },
                    { id: 'thermal-compact', label: 'Thermal (4 Kolom)' },
                    { id: 'hangtag', label: 'Hangtag (2 Kolom)' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setPrintLayout(fmt.id)}
                    className={`min-h-[36px] px-2.5 py-1.5 rounded-lg font-body text-label-sm transition-colors whitespace-nowrap ${
                      printLayout === fmt.id
                        ? 'bg-glass-surface text-champagne-cream'
                        : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 font-body text-label-sm text-light-on-surface">
                <label className="inline-flex items-center gap-1.5 min-h-[32px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeBrand}
                    onChange={(e) => setIncludeBrand(e.target.checked)}
                    className="accent-light-primary w-4 h-4"
                  />
                  <span>Label Butik</span>
                </label>
                <label className="inline-flex items-center gap-1.5 min-h-[32px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSku}
                    onChange={(e) => setIncludeSku(e.target.checked)}
                    className="accent-light-primary w-4 h-4"
                  />
                  <span>Kode SKU</span>
                </label>
                <label className="inline-flex items-center gap-1.5 min-h-[32px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePrice}
                    onChange={(e) => setIncludePrice(e.target.checked)}
                    className="accent-light-primary w-4 h-4"
                  />
                  <span>Harga Rp</span>
                </label>
              </div>
            </div>

            {/* Public Product Link Target inside QR */}
            <div className="pt-2.5 border-t border-light-outline-variant/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
              <div className="min-w-0 flex-1">
                <p className="font-body text-label-sm font-semibold text-light-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-light-primary shrink-0" aria-hidden="true">
                    link
                  </span>
                  <span>Tautan Produk Publik pada QR Code</span>
                </p>
                <p className="font-body text-[11px] text-light-on-surface-variant leading-snug mt-0.5">
                  Kamera HP publik otomatis diarahkan ke halaman produk (<code className="font-mono break-all">{normalizePublicQrBaseUrl(publicQrBaseUrl)}/?pid=...</code>), sedangkan Kasir Digital membacanya untuk transaksi.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 w-full sm:w-auto shrink-0">
                <input
                  type="url"
                  value={publicQrBaseUrl}
                  onChange={(e) => setPublicQrBaseUrl(e.target.value)}
                  placeholder="https://domain-toko-anda.com"
                  className="w-full sm:w-64 min-w-0 h-9 sm:h-8 px-2.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-mono text-[11px] text-light-on-surface focus:border-light-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setPublicQrBaseUrl(getDefaultPublicQrBaseUrl())}
                  className="min-h-[36px] sm:h-8 px-3 rounded-lg bg-light-surface-container-high border border-light-outline-variant font-body text-[11px] font-medium text-light-on-surface hover:border-light-primary whitespace-nowrap"
                >
                  Domain Aktif
                </button>
              </div>
            </div>
          </div>

          {/* Product QR Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 min-w-0">
            {filteredQrProducts.map((p) => {
              const payload = buildProductQrPayload(p, publicQrBaseUrl);
              const qrUrl = qrDataUrls[payload];
              const qty = selectedCopies[p.id] || 0;
              const isEditingThisSku = editingSkuId === p.id;

              return (
                <article
                  key={p.id}
                  className={`rounded-xl bg-light-surface-container-lowest border p-3 flex flex-col gap-2.5 transition-colors min-w-0 ${
                    qty > 0
                      ? 'border-light-primary ring-1 ring-light-primary/40'
                      : 'border-light-outline-variant/70'
                  }`}
                >
                  <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-lg bg-white border border-light-outline-variant/70 p-1.5 shrink-0 flex items-center justify-center">
                      {qrUrl ? (
                        <img
                          src={qrUrl}
                          alt={`QR ${p.name}`}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="font-body text-[10px] text-light-on-surface-variant text-center">
                          Membuat QR...
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <p className="font-body text-label-sm text-light-primary truncate">
                        {p.catLabel} · Stok: {p.stock}
                      </p>
                      <h3 className="font-body text-title-md text-light-on-surface line-clamp-2">
                        {p.name}
                      </h3>
                      <p className="font-body text-label-lg font-semibold text-light-on-surface tabular-nums">
                        {formatRp(p.price)}
                      </p>

                      {isEditingThisSku ? (
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <input
                            type="text"
                            value={skuDraft}
                            onChange={(e) => setSkuDraft(e.target.value)}
                            placeholder="SKU Produk"
                            className="flex-1 min-w-[90px] max-w-[140px] h-7 rounded border border-light-outline-variant px-2 py-0.5 font-mono text-[11px] text-light-on-surface focus:border-light-primary focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const cleaned = skuDraft.trim().toUpperCase();
                              if (cleaned) {
                                updateProduct(p.id, { sku: cleaned });
                              }
                              setEditingSkuId(null);
                            }}
                            className="min-h-[28px] px-2.5 py-0.5 rounded bg-light-primary text-light-on-primary font-body text-[11px] inline-flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              save
                            </span>
                            <span>Simpan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSkuId(null)}
                            className="min-h-[28px] px-2 py-0.5 rounded bg-light-surface-container-high font-body text-[11px]"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 mt-0.5 min-w-0">
                          <span className="font-mono text-[11px] text-light-on-surface-variant truncate">
                            {p.sku}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSkuId(p.id);
                              setSkuDraft(p.sku);
                            }}
                            className="font-body text-[11px] text-light-primary hover:underline shrink-0"
                          >
                            Ubah SKU
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Copies & Single Download Controls */}
                  <div className="pt-2 border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-body text-label-sm text-light-on-surface-variant">
                        Cetak:
                      </span>
                      <button
                        type="button"
                        onClick={() => setProductPrintQty(p.id, qty - 1)}
                        aria-label={`Kurangi salinan cetak ${p.name}`}
                        className="w-8 h-8 sm:w-7 sm:h-7 rounded-md bg-light-surface-container-high border border-light-outline-variant flex items-center justify-center text-light-on-surface"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          remove
                        </span>
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={qty}
                        onChange={(e) => setProductPrintQty(p.id, Number(e.target.value) || 0)}
                        aria-label={`Jumlah label cetak ${p.name}`}
                        className="w-11 h-8 sm:h-7 text-center rounded-md bg-light-surface-container-low border border-light-outline-variant font-body text-label-sm font-semibold tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setProductPrintQty(p.id, qty + 1)}
                        aria-label={`Tambah salinan cetak ${p.name}`}
                        className="w-8 h-8 sm:w-7 sm:h-7 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          add
                        </span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => void exportSingleProductQrPng(p, printOptions, publicQrBaseUrl)}
                      className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-light-surface-container-high border border-light-outline-variant font-body text-label-sm text-light-on-surface hover:border-light-primary whitespace-nowrap shrink-0"
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        download
                      </span>
                      <span>PNG Label</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Live Printable Sheet Preview */}
          <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/80 p-3 sm:p-4 flex flex-col gap-3 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <h3 className="font-body text-title-md text-light-on-surface">
                  Pratinjau Lembar Cetak QR ({totalLabelsToPrint} label)
                </h3>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Tampilan label siap print pada kertas A4, stiker thermal, atau hangtag butik.
                </p>
              </div>
              {totalLabelsToPrint > 0 && (
                <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => setQrSheetModalOpen(true)}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:border-light-primary whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                      preview
                    </span>
                    <span className="truncate">Pratinjau Penuh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePrintQrSheet()}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                      print
                    </span>
                    <span className="truncate">Print Sekarang</span>
                  </button>
                </div>
              )}
            </div>

            {expandedPrintableLabels.length === 0 ? (
              <p className="font-body text-label-sm text-light-on-surface-variant py-6 text-center bg-light-surface-container-low/60 rounded-lg border border-dashed border-light-outline-variant">
                Belum ada label dipilih. Tambahkan jumlah cetak (+ / Pilih) pada kartu produk di atas.
              </p>
            ) : (
              <div className="bg-white text-neutral-900 p-3 sm:p-4 rounded-lg border border-neutral-200 flex flex-col gap-3 min-w-0">
                <div className="pb-2 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-body text-xs font-bold text-neutral-900">
                      BUNAWAN ATELIER — LEMBAR CETAK QR PRODUK
                    </p>
                    <p className="font-body text-[11px] text-neutral-500">
                      Format:{' '}
                      {printLayout === 'hangtag'
                        ? 'Hangtag Butik (2 Kolom)'
                        : printLayout === 'thermal-compact'
                          ? 'Stiker Thermal (4 Kolom)'
                          : 'Grid A4 (3 Kolom)'}{' '}
                      · Total {expandedPrintableLabels.length} label
                    </p>
                  </div>
                </div>

                <div
                  className={`grid gap-2.5 sm:gap-3 ${
                    printLayout === 'hangtag'
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : printLayout === 'thermal-compact'
                        ? 'grid-cols-2 sm:grid-cols-4'
                        : 'grid-cols-2 sm:grid-cols-3'
                  }`}
                >
                  {expandedPrintableLabels.map((entry, idx) => {
                    const imgBoxClass =
                      printLayout === 'hangtag'
                        ? 'w-full max-w-[144px] aspect-square'
                        : printLayout === 'thermal-compact'
                          ? 'w-full max-w-[96px] aspect-square'
                          : 'w-full max-w-[112px] aspect-square';
                    return (
                      <div
                        key={`${entry.product.id}-${idx}`}
                        className="border border-dashed border-neutral-300 rounded-md p-2.5 sm:p-3 flex flex-col items-center text-center gap-1 bg-white min-w-0"
                      >
                        {includeBrand && (
                          <span className="font-body text-[10px] font-bold tracking-wider text-[#981652]">
                            BUNAWAN ATELIER
                          </span>
                        )}
                        <p className="font-body text-[12px] font-semibold text-neutral-900 line-clamp-1 w-full">
                          {entry.product.name}
                        </p>
                        {entry.qrUrl ? (
                          <img
                            src={entry.qrUrl}
                            alt={entry.product.name}
                            className={`${imgBoxClass} object-contain my-0.5`}
                          />
                        ) : (
                          <div
                            className={`${imgBoxClass} rounded bg-neutral-100 border border-neutral-200 flex items-center justify-center text-[10px] text-neutral-500 my-0.5`}
                          >
                            Membuat QR...
                          </div>
                        )}
                        {includeSku && (
                          <span className="font-mono text-[11px] font-semibold text-neutral-700 truncate max-w-full">
                            {entry.product.sku}
                          </span>
                        )}
                        {includePrice && (
                          <span className="font-body text-[13px] font-bold text-[#981652] tabular-nums">
                            {formatRp(entry.product.price)}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL STRUK KASIR DIGITAL                                         */}
      {/* ================================================================= */}
      {activeReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Struk Kasir Bunawan Digital"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white text-neutral-900 shadow-2xl border border-neutral-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-4 py-3 bg-[#981652] text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-body text-label-sm opacity-90">Transaksi Berhasil · Lunas</p>
                <h3 className="font-headline text-headline-md truncate">
                  Struk Kasir Bunawan Digital
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                aria-label="Tutup struk"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex flex-col gap-3">
              <div className="text-center border-b border-dashed border-neutral-300 pb-3">
                <p className="font-headline text-lg font-bold text-neutral-900">
                  BUNAWAN ATELIER
                </p>
                <p className="font-mono text-xs text-neutral-600">{activeReceipt.invoiceId}</p>
                <p className="font-body text-xs text-neutral-500">
                  {activeReceipt.createdAt} · Kasir: {activeReceipt.cashierName}
                </p>
                <p className="font-body text-xs text-neutral-700 mt-0.5">
                  Pelanggan: {activeReceipt.customerName}
                </p>
              </div>

              <div className="flex flex-col gap-2 border-b border-dashed border-neutral-300 pb-3">
                {activeReceipt.items.map((it, i) => (
                  <div key={`${it.productId}-${i}`} className="flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-neutral-900">{it.name}</p>
                      <p className="font-mono text-neutral-500 tabular-nums">
                        {it.qty}x @ {formatRp(it.price)} [{it.sku}]
                      </p>
                    </div>
                    <span className="font-semibold text-neutral-900 tabular-nums shrink-0">
                      {formatRp(it.price * it.qty)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-1 text-xs">
                <div className="flex justify-between text-neutral-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatRp(activeReceipt.subtotal)}</span>
                </div>
                {activeReceipt.discount > 0 && (
                  <div className="flex justify-between text-[#981652]">
                    <span>Diskon</span>
                    <span className="tabular-nums">-{formatRp(activeReceipt.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-neutral-900 pt-1">
                  <span>TOTAL ({activeReceipt.paymentMethod})</span>
                  <span className="text-[#981652] tabular-nums">
                    {formatRp(activeReceipt.total)}
                  </span>
                </div>
                {activeReceipt.paymentMethod === 'Tunai' &&
                  typeof activeReceipt.cashReceived === 'number' && (
                    <>
                      <div className="flex justify-between text-neutral-600">
                        <span>Tunai Diterima</span>
                        <span className="tabular-nums">{formatRp(activeReceipt.cashReceived)}</span>
                      </div>
                      <div className="flex justify-between font-semibold text-neutral-900">
                        <span>Kembalian</span>
                        <span className="tabular-nums">
                          {formatRp(activeReceipt.changeAmount || 0)}
                        </span>
                      </div>
                    </>
                  )}
              </div>

              {activeReceiptQrUrl && (
                <div className="flex flex-col items-center pt-1">
                  <img
                    src={activeReceiptQrUrl}
                    alt="QR Verifikasi Struk"
                    className="w-24 h-24 object-contain"
                  />
                  <span className="font-body text-[11px] text-neutral-500">
                    Terima kasih telah berbelanja di Bunawan Atelier
                  </span>
                </div>
              )}
            </div>

            <div className="p-3 bg-neutral-50 border-t border-neutral-200 grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={exportingReceipt}
                onClick={async () => {
                  setExportingReceipt(true);
                  try {
                    await exportKasirReceiptPng(activeReceipt);
                    showToast('Struk PNG berhasil disimpan');
                  } finally {
                    setExportingReceipt(false);
                  }
                }}
                className="min-h-[42px] px-3 py-2 rounded-lg bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  download
                </span>
                <span>{exportingReceipt ? 'Menyimpan...' : 'Simpan PNG'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerSystemPrint({
                    kind: 'receipt',
                    receipt: activeReceipt,
                    receiptQrUrl: activeReceiptQrUrl,
                  })
                }
                className="min-h-[42px] px-3.5 py-2 rounded-lg bg-[#981652] text-white font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  print
                </span>
                <span>Cetak Struk</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="col-span-2 sm:col-auto min-h-[42px] px-3.5 py-2 rounded-lg bg-neutral-200 text-neutral-800 font-body text-label-sm font-semibold whitespace-nowrap"
              >
                Transaksi Baru
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL PRATINJAU KERTAS PENUH LEMBAR QR                            */}
      {/* ================================================================= */}
      {qrSheetModalOpen && expandedPrintableLabels.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Kertas Penuh Lembar Cetak QR"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-4xl rounded-2xl bg-neutral-100 text-neutral-900 shadow-2xl border border-neutral-300 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-4 py-3 bg-[#981652] text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-body text-label-sm opacity-90">
                  Pratinjau Cetak · {totalLabelsToPrint} Label QR
                </p>
                <h3 className="font-headline text-headline-md truncate">
                  Simulasi Kertas Lembar Cetak QR Produk
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQrSheetModalOpen(false)}
                aria-label="Tutup pratinjau kertas"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="p-3 sm:p-4 md:p-6 overflow-y-auto">
              <div className="bg-white rounded-lg shadow-md border border-neutral-200 p-3.5 sm:p-5 md:p-6 flex flex-col gap-4">
                <div className="pb-3 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-body text-sm font-bold text-neutral-900">
                      BUNAWAN ATELIER — LEMBAR CETAK QR PRODUK
                    </h4>
                    <p className="font-body text-xs text-neutral-500">
                      Siap dicetak &amp; dipindai menggunakan Kamera Kasir Digital atau Kamera HP Publik
                    </p>
                  </div>
                  <span className="font-mono text-xs text-neutral-600">
                    {expandedPrintableLabels.length} Label
                  </span>
                </div>

                <div
                  className={`grid gap-2.5 sm:gap-3 ${
                    printLayout === 'hangtag'
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : printLayout === 'thermal-compact'
                        ? 'grid-cols-2 sm:grid-cols-4'
                        : 'grid-cols-2 sm:grid-cols-3'
                  }`}
                >
                  {expandedPrintableLabels.map((entry, idx) => (
                    <div
                      key={`${entry.product.id}-modal-${idx}`}
                      className="border border-dashed border-neutral-400 rounded p-2.5 sm:p-3 flex flex-col items-center text-center gap-1 bg-white min-w-0"
                    >
                      {includeBrand && (
                        <span className="text-[10px] font-bold tracking-wider text-[#981652]">
                          BUNAWAN ATELIER
                        </span>
                      )}
                      <p className="text-xs font-semibold text-neutral-900 line-clamp-2 w-full">
                        {entry.product.name}
                      </p>
                      {entry.qrUrl && (
                        <img
                          src={entry.qrUrl}
                          alt={entry.product.name}
                          className={
                            printLayout === 'hangtag'
                              ? 'w-full max-w-[144px] aspect-square object-contain my-1'
                              : printLayout === 'thermal-compact'
                                ? 'w-full max-w-[96px] aspect-square object-contain'
                                : 'w-full max-w-[112px] aspect-square object-contain my-0.5'
                          }
                        />
                      )}
                      {includeSku && (
                        <span className="font-mono text-[11px] font-semibold text-neutral-700 truncate max-w-full">
                          {entry.product.sku}
                        </span>
                      )}
                      {includePrice && (
                        <span className="text-xs font-bold text-[#981652] tabular-nums">
                          {formatRp(entry.product.price)}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-4 py-3 bg-white border-t border-neutral-200 grid grid-cols-2 sm:flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={exportingSheet}
                onClick={() => void handleDownloadQrSheetPng()}
                className="min-h-[42px] px-3.5 py-2 rounded-lg bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  download
                </span>
                <span>{exportingSheet ? 'Memproses...' : 'Unduh PNG'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQrSheetModalOpen(false);
                  void handlePrintQrSheet();
                }}
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[#981652] text-white font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  print
                </span>
                <span>Cetak / Print</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL QRIS KASIR KONTER                                           */}
      {/* ================================================================= */}
      {counterQrisZoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tampilan Layar QRIS Kasir"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white text-neutral-900 shadow-2xl border border-neutral-200 overflow-hidden flex flex-col">
            <div className="px-4 py-3 bg-[#981652] text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-body text-[11px] opacity-90">QRIS Kasir Konter</p>
                <h3 className="font-headline text-title-md truncate">
                  {paymentSettings.rekHolder}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCounterQrisZoomOpen(false)}
                aria-label="Tutup QRIS Kasir"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <div className="p-5 flex flex-col items-center gap-3 bg-neutral-50">
              <div className="w-full max-w-[260px] rounded-xl bg-white border border-neutral-200 p-3 shadow-sm">
                <img
                  src={counterQrisUrl}
                  alt={`QRIS ${paymentSettings.rekHolder}`}
                  className="w-full h-auto object-contain"
                />
              </div>
              <p className="font-headline text-lg text-[#981652] tabular-nums">
                Total: {formatRp(kasirTotal)}
              </p>
              <button
                type="button"
                onClick={() => setCounterQrisZoomOpen(false)}
                className="w-full py-2 rounded-full bg-[#981652] text-white font-body text-label-lg"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* DEDICATED PRINT PORTAL (@media print only)                        */}
      {/* ================================================================= */}
      {portalNode &&
        printPayload &&
        createPortal(
          printPayload.kind === 'qr-labels' ? (
            <div className="p-2 bg-white text-neutral-900">
              <div className="mb-3 pb-2 border-b border-neutral-300 flex items-center justify-between">
                <div>
                  <h1 className="font-bold text-base text-neutral-900">
                    BUNAWAN ATELIER — LABEL QR PRODUK
                  </h1>
                  <p className="text-xs text-neutral-600">
                    {printPayload.items.length} label · Siap dipindai menggunakan Kasir Bunawan Digital
                  </p>
                </div>
              </div>
              <div
                className={`grid gap-3 ${
                  printPayload.options.layout === 'hangtag'
                    ? 'grid-cols-2'
                    : printPayload.options.layout === 'thermal-compact'
                      ? 'grid-cols-4'
                      : 'grid-cols-3'
                }`}
              >
                {printPayload.items.map((entry, idx) => (
                  <div
                    key={`${entry.product.id}-${idx}`}
                    className="border border-dashed border-neutral-400 rounded p-2.5 flex flex-col items-center text-center gap-1 break-inside-avoid"
                  >
                    {printPayload.options.includeBrand && (
                      <span className="text-[9px] font-bold tracking-wider text-neutral-800">
                        BUNAWAN ATELIER
                      </span>
                    )}
                    <p className="text-[11px] font-semibold text-neutral-900 leading-tight line-clamp-2">
                      {entry.product.name}
                    </p>
                    {entry.qrUrl && (
                      <img
                        src={entry.qrUrl}
                        alt={entry.product.name}
                        className={
                          printPayload.options.layout === 'hangtag'
                            ? 'w-36 h-36 object-contain my-1'
                            : printPayload.options.layout === 'thermal-compact'
                              ? 'w-24 h-24 object-contain'
                              : 'w-28 h-28 object-contain my-0.5'
                        }
                      />
                    )}
                    {printPayload.options.includeSku && (
                      <span className="font-mono text-[10px] font-semibold text-neutral-700">
                        {entry.product.sku}
                      </span>
                    )}
                    {printPayload.options.includePrice && (
                      <span className="text-[12px] font-bold text-neutral-900 tabular-nums">
                        {formatRp(entry.product.price)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-xs mx-auto p-3 bg-white text-neutral-900 font-sans">
              <div className="text-center border-b border-dashed border-neutral-400 pb-2 mb-2">
                <h1 className="font-bold text-base">BUNAWAN ATELIER</h1>
                <p className="text-[11px]">Kasir Bunawan Digital</p>
                <p className="font-mono text-[11px] mt-1">{printPayload.receipt.invoiceId}</p>
                <p className="text-[10px] text-neutral-600">
                  {printPayload.receipt.createdAt} · {printPayload.receipt.cashierName}
                </p>
                <p className="text-[11px] mt-0.5">
                  Pelanggan: {printPayload.receipt.customerName}
                </p>
              </div>
              <div className="flex flex-col gap-1.5 border-b border-dashed border-neutral-400 pb-2 mb-2">
                {printPayload.receipt.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between text-[11px] gap-2">
                    <div>
                      <p className="font-semibold">{it.name}</p>
                      <p className="font-mono text-[10px] text-neutral-600">
                        {it.qty}x @ {formatRp(it.price)}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums">
                      {formatRp(it.price * it.qty)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-1 text-[11px]">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatRp(printPayload.receipt.subtotal)}</span>
                </div>
                {printPayload.receipt.discount > 0 && (
                  <div className="flex justify-between">
                    <span>Diskon</span>
                    <span className="tabular-nums">-{formatRp(printPayload.receipt.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-xs pt-1 border-t border-neutral-300">
                  <span>TOTAL ({printPayload.receipt.paymentMethod})</span>
                  <span className="tabular-nums">{formatRp(printPayload.receipt.total)}</span>
                </div>
                {printPayload.receipt.paymentMethod === 'Tunai' &&
                  typeof printPayload.receipt.cashReceived === 'number' && (
                    <>
                      <div className="flex justify-between">
                        <span>Tunai</span>
                        <span className="tabular-nums">
                          {formatRp(printPayload.receipt.cashReceived)}
                        </span>
                      </div>
                      <div className="flex justify-between font-semibold">
                        <span>Kembali</span>
                        <span className="tabular-nums">
                          {formatRp(printPayload.receipt.changeAmount || 0)}
                        </span>
                      </div>
                    </>
                  )}
              </div>
              {printPayload.receiptQrUrl && (
                <div className="mt-3 flex flex-col items-center">
                  <img
                    src={printPayload.receiptQrUrl}
                    alt="QR Struk"
                    className="w-20 h-20 object-contain"
                  />
                  <p className="text-[10px] text-neutral-600 mt-1">
                    Terima kasih telah berbelanja!
                  </p>
                </div>
              )}
            </div>
          ),
          portalNode
        )}
    </section>
  );
}
