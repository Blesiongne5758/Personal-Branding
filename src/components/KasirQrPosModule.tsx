import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AtelierImage } from './AtelierImage';
import { ProductQrScanner } from './ProductQrScanner';
import { useAtelier } from '../context/AtelierContext';
import { formatRp } from '../data/initialData';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { OrderRecord, Product } from '../types/atelier';
import { getProductBranchStock, resolveMainBranch } from '../utils/branchStock';
import {
  buildProductQrPayload,
  exportKasirReceiptPng,
  exportQrLabelsSheetPng,
  exportSingleProductQrPng,
  generateQrDataUrl,
  getDefaultPublicQrBaseUrl,
  KasirPaymentMethod,
  KasirReceiptSummary,
  KasirShoppingBagItem,
  normalizePublicQrBaseUrl,
  parseProductQrPayload,
  QrLabelLayout,
  QrLabelPrintOptions,
} from '../utils/productQr';
import { generateFallbackQrisDataUrl } from '../utils/qrisExport';
import { WirelessPrinterSettingsModal } from './WirelessPrinterSettingsModal';
import {
  loadWirelessPrinterSettings,
  PrintableReceiptPayload,
  printReceiptWithWirelessPrinter,
  WirelessPrinterSettings,
} from '../utils/wirelessPrinter';

const QR_BASE_URL_STORAGE_KEY = 'bunawan_public_qr_base_url_v1';

const SHOPPING_BAG_PRESETS: Array<{
  id: string;
  label: string;
  price: number;
  icon: string;
  desc: string;
}> = [
  {
    id: 'paper-bag',
    label: 'Paper Bag Atelier',
    price: 5000,
    icon: 'shopping_bag',
    desc: 'Kertas tebal eksklusif',
  },
  {
    id: 'spunbond',
    label: 'Tas Spunbond / Kain',
    price: 3000,
    icon: 'local_mall',
    desc: 'Reusable butik',
  },
  {
    id: 'eco-plastic',
    label: 'Plastik Eco',
    price: 1000,
    icon: 'eco',
    desc: 'Ramah lingkungan',
  },
  {
    id: 'free-bag',
    label: 'Kantung Gratis',
    price: 0,
    icon: 'inventory_2',
    desc: 'Tanpa biaya tambahan',
  },
];

export type KasirQrSubMode = 'kasir' | 'printer';

interface KasirQrPosModuleProps {
  initialSubMode?: KasirQrSubMode;
  preselectedProductId?: number | null;
  onConsumePreselect?: () => void;
  dedicatedPage?: boolean;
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
  dedicatedPage = false,
}: KasirQrPosModuleProps) {
  const {
    products,
    branches,
    orders,
    discountVouchers,
    paymentSettings,
    kasirTaxSettings,
    activeAdminSession,
    updateProduct,
    updateKasirTaxSettings,
    recordKasirSale,
    offlineKasirPendingCount,
    isSyncingOfflineKasir,
    syncOfflineKasirQueue,
    navigate,
    showToast,
  } = useAtelier();
  const isOnline = useOnlineStatus();

  const [subMode, setSubMode] = useState<KasirQrSubMode>(initialSubMode);
  const [printerModalOpen, setPrinterModalOpen] = useState(false);
  const [printerSettings, setPrinterSettings] = useState<WirelessPrinterSettings>(() =>
    loadWirelessPrinterSettings()
  );
  const [printingReceipt, setPrintingReceipt] = useState(false);
  const [activeBranchId, setActiveBranchId] = useState<string>(
    () => activeAdminSession?.assignedBranchId || resolveMainBranch(branches)?.id || ''
  );
  const [showBranchDetails, setShowBranchDetails] = useState<boolean>(dedicatedPage);

  useEffect(() => {
    if (activeAdminSession?.assignedBranchId) {
      setActiveBranchId(activeAdminSession.assignedBranchId);
    } else if (!activeBranchId || !branches.some((b) => b.id === activeBranchId)) {
      setActiveBranchId(resolveMainBranch(branches)?.id || '');
    }
  }, [activeAdminSession?.assignedBranchId, branches, activeBranchId]);

  const activeBranch = useMemo(
    () => branches.find((b) => b.id === activeBranchId) || resolveMainBranch(branches),
    [branches, activeBranchId]
  );

  const getBranchStock = (p: Product) =>
    activeBranch ? getProductBranchStock(p, activeBranch.id, branches) : p.stock;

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

  const toPrintableReceiptPayload = (
    receipt: KasirReceiptSummary,
    settings: WirelessPrinterSettings
  ): PrintableReceiptPayload => {
    const extraDiscounts: Array<{ label: string; amount: number }> = [];
    if ((receipt.promoDiscount || 0) > 0) {
      extraDiscounts.push({
        label: `Promo${receipt.promoCode ? ` (${receipt.promoCode})` : ''}`,
        amount: receipt.promoDiscount || 0,
      });
    }
    if ((receipt.manualDiscount || 0) > 0) {
      extraDiscounts.push({
        label: 'Diskon Manual',
        amount: receipt.manualDiscount || 0,
      });
    }
    return {
      brandName:
        settings.customBrandName.trim() || receipt.brandName || 'BUNAWAN ATELIER',
      logoUrl: settings.customLogoUrl || receipt.logoUrl || undefined,
      address: settings.customAddress.trim() || receipt.branchAddress || undefined,
      phone: settings.customPhone.trim() || receipt.branchPhone || undefined,
      subtitle: receipt.branchName
        ? `${receipt.branchName}${receipt.branchCode ? ` (${receipt.branchCode})` : ''}`
        : 'Nota Pembelian Resmi · Kasir Digital',
      invoiceId: receipt.invoiceId,
      createdAt: receipt.createdAt,
      cashierName: receipt.cashierName,
      customerName: receipt.customerName,
      items: receipt.items.map((it) => ({
        name: it.name,
        subtitle: it.sku,
        qty: it.qty,
        unitPrice: it.price,
        total: it.price * it.qty,
      })),
      extraLines: receipt.shoppingBags?.map((b) => ({
        name: `Kantung: ${b.label}`,
        qty: b.qty,
        unitPrice: b.price,
        total: b.price * b.qty,
      })),
      subtotal: receipt.subtotal,
      discountLabel: 'Diskon',
      discountAmount: receipt.discount,
      extraDiscounts: extraDiscounts.length > 0 ? extraDiscounts : undefined,
      taxLabel: receipt.taxLabel || 'PPN',
      taxRatePercent: receipt.taxRatePercent,
      taxAmount: receipt.taxAmount,
      total: receipt.total,
      paymentLabel:
        receipt.paymentMethod === 'Tunai'
          ? 'Tunai'
          : `Non Tunai · ${receipt.paymentMethod}`,
      cashReceived: receipt.cashReceived,
      changeAmount: receipt.changeAmount,
      notes: receipt.notes,
      footerText: receipt.footerText || settings.footerText,
      qrPayload: `${receipt.invoiceId}|${receipt.total}`,
    };
  };

  const handlePrintKasirReceipt = async (receipt: KasirReceiptSummary, qrUrl: string) => {
    setPrintingReceipt(true);
    try {
      const latest = loadWirelessPrinterSettings();
      setPrinterSettings(latest);
      const res = await printReceiptWithWirelessPrinter(
        toPrintableReceiptPayload(receipt, latest),
        latest,
        () =>
          triggerSystemPrint({
            kind: 'receipt',
            receipt,
            receiptQrUrl: qrUrl,
          })
      );
      showToast(res.message);
    } finally {
      setPrintingReceipt(false);
    }
  };

  // =========================================================================
  // MODE 1: KASIR BUNAWAN DIGITAL (SCAN QR & POS)
  // =========================================================================
  const [kasirCart, setKasirCart] = useState<KasirCartLine[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [lastScanNotice, setLastScanNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [posSearchQuery, setPosSearchQuery] = useState('');
  const [posCatFilter, setPosCatFilter] = useState('Semua');
  const [posAvailabilityFilter, setPosAvailabilityFilter] = useState<'all' | 'ready' | 'preorder'>(
    'all'
  );
  const [includeInactivePos, setIncludeInactivePos] = useState(false);

  const [customerName, setCustomerName] = useState('Pelanggan Walk-In');
  const [customerWa, setCustomerWa] = useState('');
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState('');
  const [promoFeedback, setPromoFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const [discountInput, setDiscountInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<KasirPaymentMethod>('Tunai');
  const [cashReceivedInput, setCashReceivedInput] = useState('');
  const [kasirNotes, setKasirNotes] = useState('');
  const [showTaxSettings, setShowTaxSettings] = useState(false);
  const [taxEnabledDraft, setTaxEnabledDraft] = useState(kasirTaxSettings.enabled);
  const [taxRateDraft, setTaxRateDraft] = useState(String(kasirTaxSettings.ratePercent));
  const [taxLabelDraft, setTaxLabelDraft] = useState(kasirTaxSettings.label || 'PPN');
  const [showCounterQris, setShowCounterQris] = useState(false);

  useEffect(() => {
    setTaxEnabledDraft(kasirTaxSettings.enabled);
    setTaxRateDraft(String(kasirTaxSettings.ratePercent));
    setTaxLabelDraft(kasirTaxSettings.label || 'PPN');
  }, [kasirTaxSettings.enabled, kasirTaxSettings.ratePercent, kasirTaxSettings.label]);
  const [counterQrisZoomOpen, setCounterQrisZoomOpen] = useState(false);
  const [qrSheetModalOpen, setQrSheetModalOpen] = useState(false);
  const [shoppingBagsQty, setShoppingBagsQty] = useState<Record<string, number>>({});
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [lastScannedProduct, setLastScannedProduct] = useState<Product | null>(null);
  const [copiedBankNo, setCopiedBankNo] = useState(false);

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
    const branchStock = getBranchStock(product);
    const branchLabel = activeBranch ? ` di ${activeBranch.name}` : '';

    if (product.availability === 'ready' && branchStock <= 0) {
      setLastScanNotice({
        text: `${product.name} (${product.sku}) stok${branchLabel} sedang kosong (0).`,
        ok: false,
      });
      showToast(`Stok ${product.name}${branchLabel} sedang habis`);
      return;
    }

    if (product.availability === 'ready' && currentQty + 1 > branchStock) {
      setLastScanNotice({
        text: `Jumlah ${product.name} sudah mencapai batas stok${branchLabel} (${branchStock}).`,
        ok: false,
      });
      showToast(`Maksimal stok tersedia${branchLabel}: ${branchStock}`);
      return;
    }

    setKasirCart((prev) => {
      const idx = prev.findIndex((item) => item.productId === product.id);
      if (idx >= 0) {
        return prev.map((item, i) =>
          i === idx ? { ...item, qty: item.qty + 1, maxStock: branchStock } : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          price: product.price,
          maxStock: branchStock,
          availability: product.availability,
          img: product.img,
          qty: 1,
        },
      ];
    });

    setLastScannedProduct(product);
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

  const selectedShoppingBags = useMemo<KasirShoppingBagItem[]>(() => {
    return SHOPPING_BAG_PRESETS.map((preset) => ({
      label: preset.label,
      price: preset.price,
      qty: Math.max(0, shoppingBagsQty[preset.id] || 0),
    })).filter((b) => b.qty > 0);
  }, [shoppingBagsQty]);

  const updateBagQty = (bagId: string, delta: number) => {
    setShoppingBagsQty((prev) => {
      const nextQty = Math.max(0, Math.min(50, (prev[bagId] || 0) + delta));
      if (nextQty === 0) {
        const copy = { ...prev };
        delete copy[bagId];
        return copy;
      }
      return { ...prev, [bagId]: nextQty };
    });
  };

  const itemsSubtotal = useMemo(
    () => kasirCart.reduce((sum, it) => sum + it.price * it.qty, 0),
    [kasirCart]
  );
  const bagsSubtotal = useMemo(
    () => selectedShoppingBags.reduce((sum, b) => sum + b.price * b.qty, 0),
    [selectedShoppingBags]
  );
  const bagsCount = useMemo(
    () => selectedShoppingBags.reduce((sum, b) => sum + b.qty, 0),
    [selectedShoppingBags]
  );
  const kasirSubtotal = itemsSubtotal + bagsSubtotal;

  const branchEligiblePromos = useMemo(() => {
    return discountVouchers.filter((v) => {
      if (!v.active) return false;
      if (v.branchIds && v.branchIds.length > 0 && activeBranch) {
        return v.branchIds.includes(activeBranch.id);
      }
      return true;
    });
  }, [discountVouchers, activeBranch]);

  const appliedPromo = useMemo(() => {
    const clean = appliedPromoCode.trim().toUpperCase();
    if (!clean) return null;
    return discountVouchers.find((v) => v.code.trim().toUpperCase() === clean) || null;
  }, [appliedPromoCode, discountVouchers]);

  const promoEligibleForCurrentOrder = useMemo(() => {
    if (!appliedPromo || !appliedPromo.active) return false;
    if (
      appliedPromo.branchIds &&
      appliedPromo.branchIds.length > 0 &&
      activeBranch &&
      !appliedPromo.branchIds.includes(activeBranch.id)
    ) {
      return false;
    }
    if (itemsSubtotal <= 0) return false;
    if ((appliedPromo.minSubtotal || 0) > itemsSubtotal) return false;
    return true;
  }, [appliedPromo, activeBranch, itemsSubtotal]);

  const promoDiscountAmount = useMemo(() => {
    if (!appliedPromo || !promoEligibleForCurrentOrder) return 0;
    if (appliedPromo.discountType === 'fixed') {
      return Math.min(itemsSubtotal, Math.max(0, Math.round(appliedPromo.discountValue)));
    }
    const pct = Math.min(100, Math.max(0, appliedPromo.discountValue));
    let raw = Math.round(itemsSubtotal * (pct / 100));
    if (appliedPromo.maxDiscount && appliedPromo.maxDiscount > 0) {
      raw = Math.min(raw, Math.round(appliedPromo.maxDiscount));
    }
    return Math.min(itemsSubtotal, raw);
  }, [appliedPromo, promoEligibleForCurrentOrder, itemsSubtotal]);

  const manualDiscountAmount = useMemo(() => {
    const num = Math.max(0, Math.round(Number(discountInput) || 0));
    return Math.min(Math.max(0, kasirSubtotal - promoDiscountAmount), num);
  }, [discountInput, kasirSubtotal, promoDiscountAmount]);

  const kasirDiscount = Math.min(kasirSubtotal, promoDiscountAmount + manualDiscountAmount);
  const kasirTaxableBase = Math.max(0, kasirSubtotal - kasirDiscount);
  const kasirTaxRate = kasirTaxSettings.enabled
    ? Math.min(100, Math.max(0, Number(kasirTaxSettings.ratePercent) || 0))
    : 0;
  const kasirTaxLabel = (kasirTaxSettings.label || 'PPN').trim();
  const kasirTaxAmount =
    kasirTaxRate > 0 ? Math.round(kasirTaxableBase * (kasirTaxRate / 100)) : 0;
  const kasirTotal = kasirTaxableBase + kasirTaxAmount;
  const cashReceivedNum = Math.max(0, Math.round(Number(cashReceivedInput) || 0));
  const cashChange = paymentMethod === 'Tunai' ? cashReceivedNum - kasirTotal : 0;
  const isCashShort =
    paymentMethod === 'Tunai' && kasirTotal > 0 && cashReceivedNum > 0 && cashReceivedNum < kasirTotal;

  const quickCashOptions = useMemo(() => {
    const opts = new Set<number>();
    if (kasirTotal > 0) {
      const up50k = Math.ceil(kasirTotal / 50000) * 50000;
      const up100k = Math.ceil(kasirTotal / 100000) * 100000;
      const up500k = Math.ceil(kasirTotal / 500000) * 500000;
      if (up50k > kasirTotal) opts.add(up50k);
      if (up100k > kasirTotal) opts.add(up100k);
      if (up100k + 100000 > kasirTotal && opts.size < 3) opts.add(up100k + 100000);
      if (up500k > kasirTotal) opts.add(up500k);
    }
    for (const nom of [50000, 100000, 200000, 500000]) {
      if (opts.size >= 4 && kasirTotal > 0) break;
      opts.add(nom);
    }
    return Array.from(opts)
      .sort((a, b) => a - b)
      .slice(0, 4);
  }, [kasirTotal]);

  const handleSaveTaxSettings = () => {
    const parsedRate = Number(taxRateDraft);
    if (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 100) {
      showToast('Persentase PPN harus di antara 0% hingga 100%');
      return;
    }
    updateKasirTaxSettings({
      enabled: taxEnabledDraft,
      ratePercent: Number(parsedRate.toFixed(2)),
      label: taxLabelDraft.trim() || 'PPN',
    });
    setShowTaxSettings(false);
  };

  const handleApplyKasirPromo = (rawCode?: string) => {
    const normalized = (rawCode ?? promoCodeInput).trim().toUpperCase().replace(/\s+/g, '');
    if (!normalized) {
      setAppliedPromoCode('');
      setPromoCodeInput('');
      setPromoFeedback(null);
      return;
    }
    const matched = discountVouchers.find((v) => v.code.trim().toUpperCase() === normalized);
    if (!matched) {
      setPromoFeedback({
        text: `Kode "${normalized}" tidak ditemukan di Manajemen Marketing.`,
        ok: false,
      });
      return;
    }
    if (!matched.active) {
      setPromoFeedback({
        text: `Kode "${matched.code}" sedang dinonaktifkan di Manajemen Marketing.`,
        ok: false,
      });
      return;
    }
    if (
      matched.branchIds &&
      matched.branchIds.length > 0 &&
      activeBranch &&
      !matched.branchIds.includes(activeBranch.id)
    ) {
      setPromoFeedback({
        text: `Kode "${matched.code}" tidak berlaku untuk cabang ${activeBranch.name}.`,
        ok: false,
      });
      return;
    }
    setPromoCodeInput(matched.code);
    setAppliedPromoCode(matched.code);
    if ((matched.minSubtotal || 0) > itemsSubtotal) {
      setPromoFeedback({
        text: `Kode "${matched.code}" terpasang. Tambah belanja ${formatRp(
          matched.minSubtotal - itemsSubtotal
        )} lagi agar potongan aktif.`,
        ok: false,
      });
      return;
    }
    const valLabel =
      matched.discountType === 'fixed'
        ? formatRp(matched.discountValue)
        : `${matched.discountValue}%`;
    setPromoFeedback({
      text: `${matched.kind === 'promo' ? 'Kode Promo' : matched.kind === 'diskon' ? 'Diskon' : 'Kode Voucher'} ${matched.code} aktif (-${valLabel})!`,
      ok: true,
    });
    showToast(`Promo ${matched.code} diterapkan di kasir`);
  };

  const posCategories = useMemo(
    () => ['Semua', ...Array.from(new Set(products.map((p) => p.catLabel)))],
    [products]
  );

  const filteredPosCatalog = useMemo(() => {
    const q = posSearchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (!includeInactivePos && !p.active) return false;
      if (posCatFilter !== 'Semua' && p.catLabel !== posCatFilter) return false;
      if (posAvailabilityFilter !== 'all' && p.availability !== posAvailabilityFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.catLabel.toLowerCase().includes(q) ||
        (p.sub || '').toLowerCase().includes(q)
      );
    });
  }, [products, posSearchQuery, posCatFilter, posAvailabilityFilter, includeInactivePos]);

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
      promoCode: promoDiscountAmount > 0 ? appliedPromo?.code : undefined,
      promoDiscount: promoDiscountAmount,
      manualDiscount: manualDiscountAmount,
      taxLabel: kasirTaxLabel,
      taxRatePercent: kasirTaxRate,
      taxAmount: kasirTaxAmount,
      notes: kasirNotes.trim() || undefined,
      branchId: activeBranch?.id,
      shoppingBags: selectedShoppingBags,
      items: kasirCart.map((it) => ({
        productId: it.productId,
        sku: it.sku,
        name: it.name,
        price: it.price,
        qty: it.qty,
      })),
    });

    const latestPrinter = loadWirelessPrinterSettings();
    const summary: KasirReceiptSummary = {
      invoiceId: savedOrder.id,
      createdAt: savedOrder.createdAt,
      cashierName: activeAdminSession?.displayName || 'Kasir Bunawan',
      brandName: latestPrinter.customBrandName.trim() || 'BUNAWAN ATELIER',
      logoUrl: latestPrinter.customLogoUrl || undefined,
      footerText: latestPrinter.footerText || undefined,
      branchName: activeBranch?.name,
      branchCode: activeBranch?.code,
      branchAddress: latestPrinter.customAddress.trim() || activeBranch?.address,
      branchPhone: latestPrinter.customPhone.trim() || activeBranch?.phone,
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
      shoppingBags: selectedShoppingBags.length > 0 ? selectedShoppingBags : undefined,
      subtotal: kasirSubtotal,
      discount: kasirDiscount,
      promoCode: promoDiscountAmount > 0 ? appliedPromo?.code : undefined,
      promoDiscount: promoDiscountAmount > 0 ? promoDiscountAmount : undefined,
      manualDiscount: manualDiscountAmount > 0 ? manualDiscountAmount : undefined,
      taxLabel: kasirTaxAmount > 0 ? kasirTaxLabel : undefined,
      taxRatePercent: kasirTaxAmount > 0 ? kasirTaxRate : undefined,
      taxAmount: kasirTaxAmount > 0 ? kasirTaxAmount : undefined,
      total: kasirTotal,
      cashReceived: effectiveCash,
      changeAmount: paymentMethod === 'Tunai' ? Math.max(0, effectiveCash - kasirTotal) : 0,
      notes: kasirNotes.trim() || undefined,
      offlinePending: savedOrder.offlinePending,
    };

    const receiptQr = await generateQrDataUrl(`${summary.invoiceId}|${summary.total}`, 180).catch(
      () => ''
    );
    setActiveReceipt(summary);
    setActiveReceiptQrUrl(receiptQr);
    if (latestPrinter.autoPrintAfterSale) {
      void handlePrintKasirReceipt(summary, receiptQr);
    }

    // Reset current register cart for next customer
    setKasirCart([]);
    setShoppingBagsQty({});
    setLastScannedProduct(null);
    setPromoCodeInput('');
    setAppliedPromoCode('');
    setPromoFeedback(null);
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
    const parsedItems: KasirReceiptSummary['items'] = [];
    const parsedBags: KasirShoppingBagItem[] = [];

    o.items.forEach((line, idx) => {
      const qtyMatch = line.match(/\((\d+)x\s*@\s*Rp\s*([\d.]+)\)/i);
      const skuMatch = line.match(/\[([^\]]+)\]/);
      const cleanName = line
        .replace(/\[[^\]]+\]/g, '')
        .replace(/\(\d+x\s*@\s*Rp\s*[\d.]+\)/gi, '')
        .trim();
      const qty = qtyMatch ? Number(qtyMatch[1]) || 1 : 1;
      const unitPrice = qtyMatch ? Number(qtyMatch[2].replace(/\./g, '')) || 0 : o.total;

      if (skuMatch?.[1]?.toUpperCase() === 'BAG' || /^kantung belanja:/i.test(cleanName)) {
        parsedBags.push({
          label: cleanName.replace(/^kantung belanja:\s*/i, '').trim() || 'Kantung Belanja',
          price: unitPrice,
          qty,
        });
      } else {
        parsedItems.push({
          productId: idx + 1,
          sku: skuMatch ? skuMatch[1] : 'SKU',
          name: cleanName || line,
          price: unitPrice,
          qty,
        });
      }
    });

    const subtotal =
      parsedItems.reduce((s, it) => s + it.price * it.qty, 0) +
        parsedBags.reduce((s, b) => s + b.price * b.qty, 0) || o.total;

    const resolvedMethod: KasirPaymentMethod = o.payment.includes('QRIS')
      ? 'QRIS'
      : o.payment.includes('Transfer')
        ? 'Transfer Bank'
        : o.payment.includes('Kartu')
          ? 'Kartu Debit/EDC'
          : o.payment.includes('E-Wallet')
            ? 'E-Wallet'
            : 'Tunai';

    const notesMatch = o.proof?.match(/Catatan:\s*([^·]+)/i);
    const promoMatch = o.proof?.match(/Promo\s+([A-Z0-9_-]+)\s+-Rp\s*([\d.]+)/i);
    const manualDiscMatch = o.proof?.match(/Diskon Manual\s+-Rp\s*([\d.]+)/i);
    const taxMatch = o.proof?.match(/([A-Za-z0-9 ]+?)\s+(\d+(?:[.,]\d+)?)%\s+\+Rp\s*([\d.]+)/i);
    const cashMatch = o.proof?.match(/Tunai\s+Rp\s*([\d.]+)\s*·\s*Kembali\s+Rp\s*([\d.]+)/i);
    const parsedPromoDisc = promoMatch ? Number(promoMatch[2].replace(/\./g, '')) || 0 : 0;
    const parsedManualDisc = manualDiscMatch
      ? Number(manualDiscMatch[1].replace(/\./g, '')) || 0
      : 0;
    const parsedTaxLabel = taxMatch?.[1]?.trim();
    const parsedTaxRate = taxMatch ? Number(taxMatch[2].replace(',', '.')) || 0 : 0;
    const parsedTaxAmount = taxMatch ? Number(taxMatch[3].replace(/\./g, '')) || 0 : 0;
    const parsedCashReceived = cashMatch ? Number(cashMatch[1].replace(/\./g, '')) : undefined;
    const parsedChangeAmount = cashMatch ? Number(cashMatch[2].replace(/\./g, '')) : undefined;

    const latestPrinter = loadWirelessPrinterSettings();
    const summary: KasirReceiptSummary = {
      invoiceId: o.id,
      createdAt: o.createdAt,
      cashierName: activeAdminSession?.displayName || 'Kasir Bunawan',
      brandName: latestPrinter.customBrandName.trim() || 'BUNAWAN ATELIER',
      logoUrl: latestPrinter.customLogoUrl || undefined,
      footerText: latestPrinter.footerText || undefined,
      branchName: activeBranch?.name,
      branchCode: activeBranch?.code,
      branchAddress: latestPrinter.customAddress.trim() || activeBranch?.address,
      branchPhone: latestPrinter.customPhone.trim() || activeBranch?.phone,
      customerName: o.name,
      customerWa: o.wa !== '-' ? o.wa : undefined,
      paymentMethod: resolvedMethod,
      items: parsedItems,
      shoppingBags: parsedBags.length > 0 ? parsedBags : undefined,
      subtotal,
      discount:
        parsedPromoDisc + parsedManualDisc > 0
          ? parsedPromoDisc + parsedManualDisc
          : Math.max(0, subtotal + parsedTaxAmount - o.total),
      promoCode: promoMatch?.[1] || undefined,
      promoDiscount: parsedPromoDisc > 0 ? parsedPromoDisc : undefined,
      manualDiscount: parsedManualDisc > 0 ? parsedManualDisc : undefined,
      taxLabel: parsedTaxAmount > 0 ? parsedTaxLabel || 'PPN' : undefined,
      taxRatePercent: parsedTaxAmount > 0 ? parsedTaxRate : undefined,
      taxAmount: parsedTaxAmount > 0 ? parsedTaxAmount : undefined,
      total: o.total,
      cashReceived: resolvedMethod === 'Tunai' ? parsedCashReceived : undefined,
      changeAmount:
        resolvedMethod === 'Tunai'
          ? parsedChangeAmount ??
            (typeof parsedCashReceived === 'number'
              ? Math.max(0, parsedCashReceived - o.total)
              : undefined)
          : undefined,
      notes: notesMatch?.[1]?.trim() || undefined,
      offlinePending: o.offlinePending,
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
      {(!isOnline || offlineKasirPendingCount > 0 || isSyncingOfflineKasir) && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 ${
            !isOnline
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-sky-50 border-sky-200 text-sky-950'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`material-symbols-outlined text-[18px] shrink-0 ${
                isSyncingOfflineKasir
                  ? 'animate-spin text-sky-600'
                  : !isOnline
                    ? 'text-amber-600'
                    : 'text-sky-600'
              }`}
              aria-hidden="true"
            >
              {isSyncingOfflineKasir ? 'sync' : !isOnline ? 'cloud_off' : 'cloud_upload'}
            </span>
            <p className="font-body text-xs leading-snug">
              {isSyncingOfflineKasir
                ? `Menyinkronkan ${offlineKasirPendingCount} transaksi kasir ke server...`
                : !isOnline
                  ? offlineKasirPendingCount > 0
                    ? `Mode Offline aktif — ${offlineKasirPendingCount} transaksi tersimpan di perangkat dan akan sinkron otomatis saat online.`
                    : 'Mode Offline aktif — Kasir tetap berjalan lancar. Semua transaksi baru disimpan di perangkat.'
                  : `${offlineKasirPendingCount} transaksi kasir offline menunggu sinkronisasi ke server.`}
            </p>
          </div>
          {isOnline && offlineKasirPendingCount > 0 && (
            <button
              type="button"
              disabled={isSyncingOfflineKasir}
              onClick={() => void syncOfflineKasirQueue(true)}
              className="min-h-[34px] px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-body text-label-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap hover:opacity-90 disabled:opacity-60"
            >
              <span
                className={`material-symbols-outlined text-[15px] ${
                  isSyncingOfflineKasir ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              >
                sync
              </span>
              <span>{isSyncingOfflineKasir ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}</span>
            </button>
          )}
        </div>
      )}

      <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/80 p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
        <div className="min-w-0">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Kasir Bunawan Digital &amp; Pencetak QR Produk
          </h2>
          <p className="font-body text-label-sm text-light-on-surface-variant">
            Scan QR produk, kelola kantung belanja, pilih pembayaran tunai/non tunai, dan cetak nota pembelian.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPrinterModalOpen(true)}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-light-surface-container-high hover:border-light-primary text-light-on-surface font-body text-label-sm font-semibold border border-light-outline-variant/80 transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              print_connect
            </span>
            <span>
              Printer{' '}
              {printerSettings.mode === 'bluetooth'
                ? '(BT)'
                : printerSettings.mode === 'network'
                  ? '(Wi-Fi)'
                  : printerSettings.mode === 'rawbt'
                    ? '(RawBT)'
                    : 'Wireless'}
            </span>
          </button>
          {!dedicatedPage && (
            <button
              type="button"
              onClick={() => navigate('kasir')}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-champagne-cream/90 hover:bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold border border-light-outline-variant/60 transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                open_in_full
              </span>
              <span>Halaman Kasir Penuh</span>
            </button>
          )}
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
            {branches.length > 0 && (
              <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/80 p-3 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="material-symbols-outlined text-[20px] text-light-primary shrink-0" aria-hidden="true">
                      storefront
                    </span>
                    <div className="min-w-0">
                      <p className="font-body text-label-sm font-semibold text-light-on-surface truncate">
                        Cabang Kasir Aktif
                      </p>
                      <p className="font-body text-[10px] text-light-on-surface-variant truncate">
                        {activeAdminSession?.assignedBranchId
                          ? 'Cabang dikunci sesuai penugasan akun kasir.'
                          : 'Stok otomatis dipotong dari cabang ini saat checkout.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <select
                      value={activeBranch?.id || ''}
                      disabled={Boolean(activeAdminSession?.assignedBranchId)}
                      onChange={(e) => {
                        setActiveBranchId(e.target.value);
                        setKasirCart([]);
                        setLastScannedProduct(null);
                        setPromoCodeInput('');
                        setAppliedPromoCode('');
                        setPromoFeedback(null);
                      }}
                      aria-label="Pilih cabang kasir"
                      className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none disabled:opacity-75"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.code}){b.city ? ` · ${b.city}` : ''}
                        </option>
                      ))}
                    </select>
                    {activeBranch && (
                      <button
                        type="button"
                        onClick={() => setShowBranchDetails((v) => !v)}
                        className="px-2.5 py-1.5 rounded-lg bg-light-surface-container-high border border-light-outline-variant/80 font-body text-[11px] font-semibold text-light-primary inline-flex items-center gap-1 hover:border-light-primary whitespace-nowrap"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          {showBranchDetails ? 'expand_less' : 'info'}
                        </span>
                        <span>{showBranchDetails ? 'Tutup Detil' : 'Detil Cabang'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {activeBranch && showBranchDetails && (
                  <div className="rounded-lg bg-light-surface-container-low/70 border border-light-outline-variant/60 p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-light-outline-variant/40">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-[11px] font-bold text-light-primary bg-light-primary/10 px-1.5 py-0.5 rounded">
                          {activeBranch.code}
                        </span>
                        <span className="font-body font-semibold text-light-on-surface truncate">
                          {activeBranch.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        {activeBranch.isMain && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-champagne-cream text-on-champagne-cream">
                            Cabang Utama
                          </span>
                        )}
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                            activeBranch.active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-neutral-200 text-neutral-700'
                          }`}
                        >
                          {activeBranch.active ? 'Operasional' : 'Nonaktif'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-start gap-1.5 text-light-on-surface-variant">
                      <span className="material-symbols-outlined text-[15px] text-light-primary shrink-0 mt-0.5" aria-hidden="true">
                        location_on
                      </span>
                      <span className="font-body text-[11px] leading-snug">
                        {activeBranch.address || '-'}
                        {activeBranch.city ? `, ${activeBranch.city}` : ''}
                      </span>
                    </div>
                    <div className="flex items-start gap-1.5 text-light-on-surface-variant">
                      <span className="material-symbols-outlined text-[15px] text-light-primary shrink-0 mt-0.5" aria-hidden="true">
                        call
                      </span>
                      <span className="font-body text-[11px] tabular-nums">
                        {activeBranch.phone || '-'}
                      </span>
                    </div>
                    <div className="flex items-start gap-1.5 text-light-on-surface-variant">
                      <span className="material-symbols-outlined text-[15px] text-light-primary shrink-0 mt-0.5" aria-hidden="true">
                        person
                      </span>
                      <span className="font-body text-[11px]">
                        PIC: <strong className="text-light-on-surface">{activeBranch.managerName || '-'}</strong>
                      </span>
                    </div>
                    <div className="flex items-start gap-1.5 text-light-on-surface-variant">
                      <span className="material-symbols-outlined text-[15px] text-light-primary shrink-0 mt-0.5" aria-hidden="true">
                        schedule
                      </span>
                      <span className="font-body text-[11px]">
                        {activeBranch.openingHours || '-'}
                      </span>
                    </div>
                    {activeBranch.notes && (
                      <div className="sm:col-span-2 pt-1 border-t border-light-outline-variant/40 text-[11px] text-light-on-surface-variant">
                        <span className="font-semibold text-light-on-surface">Catatan:</span>{' '}
                        {activeBranch.notes}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <ProductQrScanner
              onScan={handleQrScanDecoded}
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((s) => !s)}
              lastScanNotice={lastScanNotice}
            />

            {lastScannedProduct && (
              <div className="rounded-xl bg-light-surface-container-low border border-light-primary/30 px-3 py-2 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AtelierImage
                    src={lastScannedProduct.img}
                    alt={lastScannedProduct.name}
                    className="w-10 h-10 rounded-md object-cover shrink-0 bg-white"
                  />
                  <div className="min-w-0">
                    <p className="font-body text-label-sm font-semibold text-light-on-surface truncate">
                      Terakhir dipilih: {lastScannedProduct.name}
                    </p>
                    <p className="font-mono text-[10px] text-light-on-surface-variant truncate tabular-nums">
                      {lastScannedProduct.sku} · {formatRp(lastScannedProduct.price)} · Stok
                      {activeBranch ? ` ${activeBranch.code}` : ''}: {getBranchStock(lastScannedProduct)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailProduct(lastScannedProduct)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-light-primary/10 text-light-primary font-body text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-light-primary/20 whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    info
                  </span>
                  <span>Detil &amp; Stok</span>
                </button>
              </div>
            )}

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

              <div className="border-t border-light-outline-variant/40 pt-3 flex flex-col gap-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-body text-title-md text-light-on-surface">
                      Semua Produk Katalog ({filteredPosCatalog.length}/{products.length})
                    </h3>
                  </div>
                  <input
                    type="search"
                    value={posSearchQuery}
                    onChange={(e) => setPosSearchQuery(e.target.value)}
                    placeholder="Cari nama produk, SKU, kategori..."
                    className="w-full sm:w-56 h-9 sm:h-8 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                {/* Filter Kategori & Status Produk */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap gap-1.5">
                    {posCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setPosCatFilter(cat)}
                        className={`px-2.5 py-1 rounded-full font-body text-[11px] font-medium border transition-colors ${
                          posCatFilter === cat
                            ? 'bg-light-primary text-light-on-primary border-light-primary'
                            : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant/70 hover:border-light-primary'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          { id: 'all', label: 'Semua Status' },
                          { id: 'ready', label: 'Ready Stock' },
                          { id: 'preorder', label: 'Pre-Order' },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setPosAvailabilityFilter(st.id)}
                          className={`px-2 py-0.5 rounded-md font-body text-[10px] font-semibold border transition-colors ${
                            posAvailabilityFilter === st.id
                              ? 'bg-champagne-cream text-on-champagne-cream border-light-primary/40'
                              : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant/60'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-[10px] font-body text-light-on-surface-variant cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeInactivePos}
                        onChange={(e) => setIncludeInactivePos(e.target.checked)}
                        className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                      />
                      <span>Tampilkan Nonaktif</span>
                    </label>
                  </div>
                </div>

                {filteredPosCatalog.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-light-outline-variant py-6 text-center font-body text-label-sm text-light-on-surface-variant">
                    Tidak ada produk yang cocok dengan filter pencarian.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-96 overflow-y-auto pr-0.5">
                    {filteredPosCatalog.map((p) => {
                      const branchStock = getBranchStock(p);
                      const outOfStock = p.availability === 'ready' && branchStock <= 0;
                      return (
                        <div
                          key={p.id}
                          className={`rounded-lg border border-light-outline-variant/70 bg-light-surface-container-low/50 p-2 flex items-center gap-2 transition-colors ${
                            outOfStock ? 'opacity-65' : 'hover:border-light-primary'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={outOfStock}
                            onClick={() => addProductToKasirCart(p, 'Ketuk Katalog')}
                            className="text-left flex-1 min-w-0 flex items-center gap-2.5 disabled:cursor-not-allowed"
                          >
                            <AtelierImage
                              src={p.img}
                              alt={p.name}
                              className="w-11 h-11 rounded-md object-cover shrink-0 bg-light-surface-container-high"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1 min-w-0">
                                <p className="font-body text-label-lg text-light-on-surface truncate">
                                  {p.name}
                                </p>
                                {!p.active && (
                                  <span className="text-[9px] font-semibold px-1 py-0.2 rounded bg-neutral-200 text-neutral-700 shrink-0">
                                    Off
                                  </span>
                                )}
                                {p.availability === 'preorder' && (
                                  <span className="text-[9px] font-semibold px-1 py-0.2 rounded bg-amber-100 text-amber-800 shrink-0">
                                    PO
                                  </span>
                                )}
                              </div>
                              <p className="font-mono text-[11px] text-light-on-surface-variant truncate tabular-nums">
                                {p.sku} · Stok{activeBranch ? ` ${activeBranch.code}` : ''}: {branchStock}
                              </p>
                              <p className="font-body text-label-sm font-semibold text-light-primary tabular-nums">
                                {formatRp(p.price)}
                              </p>
                            </div>
                          </button>
                          <div className="flex flex-col items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setDetailProduct(p)}
                              aria-label={`Lihat detail dan stok ${p.name}`}
                              title="Info detil produk & stok cabang"
                              className="w-7 h-7 rounded-md bg-light-surface-container-highest/80 hover:bg-light-primary/15 text-light-on-surface-variant hover:text-light-primary flex items-center justify-center transition-colors"
                            >
                              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                info
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={outOfStock}
                              onClick={() => addProductToKasirCart(p, 'Ketuk Katalog')}
                              aria-label={`Tambah ${p.name} ke keranjang`}
                              className="w-7 h-7 rounded-md bg-light-primary/10 hover:bg-light-primary text-light-primary hover:text-light-on-primary flex items-center justify-center transition-colors disabled:opacity-40"
                            >
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                add
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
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
                    setShoppingBagsQty({});
                    setLastScannedProduct(null);
                    setLastScanNotice(null);
                    setPromoCodeInput('');
                    setAppliedPromoCode('');
                    setPromoFeedback(null);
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
                {kasirCart.map((item) => {
                  const prodMatch = products.find((p) => p.id === item.productId);
                  return (
                    <div
                      key={item.productId}
                      className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-2.5 flex items-center justify-between gap-2 min-w-0"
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
                        <p className="font-body text-[10px] text-light-on-surface-variant tabular-nums">
                          Stok cabang: {item.maxStock}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {prodMatch && (
                          <button
                            type="button"
                            onClick={() => setDetailProduct(prodMatch)}
                            aria-label={`Detil ${item.name}`}
                            title="Info detil produk"
                            className="w-7 h-7 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/70 text-light-primary flex items-center justify-center"
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              info
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => updateKasirQty(item.productId, -1)}
                          aria-label={`Kurangi jumlah ${item.name}`}
                          className="w-8 h-8 sm:w-7 sm:h-7 rounded-md bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center text-light-on-surface"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            remove
                          </span>
                        </button>
                        <span className="w-6 text-center font-body text-label-lg font-semibold tabular-nums">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateKasirQty(item.productId, 1)}
                          aria-label={`Tambah jumlah ${item.name}`}
                          className="w-8 h-8 sm:w-7 sm:h-7 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            add
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Tambah Kantung Belanja */}
            <div className="rounded-lg bg-light-surface-container-low/70 border border-light-outline-variant/70 p-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[17px] text-light-primary" aria-hidden="true">
                    shopping_bag
                  </span>
                  <span className="font-body text-label-sm font-semibold text-light-on-surface">
                    Tambah Kantung Belanja
                  </span>
                </div>
                {bagsCount > 0 && (
                  <span className="font-mono text-[11px] font-semibold text-light-primary tabular-nums">
                    {bagsCount} pcs · {formatRp(bagsSubtotal)}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {SHOPPING_BAG_PRESETS.map((bag) => {
                  const qty = shoppingBagsQty[bag.id] || 0;
                  return (
                    <div
                      key={bag.id}
                      className={`rounded-lg border px-2 py-1.5 flex items-center justify-between gap-1.5 transition-colors ${
                        qty > 0
                          ? 'bg-light-primary/5 border-light-primary/60'
                          : 'bg-light-surface-container-lowest border-light-outline-variant/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-body text-[11px] font-semibold text-light-on-surface truncate">
                          {bag.label}
                        </p>
                        <p className="font-mono text-[10px] text-light-on-surface-variant tabular-nums">
                          {bag.price > 0 ? formatRp(bag.price) : 'Gratis'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {qty > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => updateBagQty(bag.id, -1)}
                              aria-label={`Kurangi ${bag.label}`}
                              className="w-6 h-6 rounded bg-light-surface-container-high border border-light-outline-variant flex items-center justify-center text-light-on-surface"
                            >
                              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                remove
                              </span>
                            </button>
                            <span className="w-4 text-center font-mono text-[11px] font-bold tabular-nums">
                              {qty}
                            </span>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => updateBagQty(bag.id, 1)}
                          aria-label={`Tambah ${bag.label}`}
                          className="w-6 h-6 rounded bg-light-primary text-light-on-primary flex items-center justify-center"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            add
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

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

            {/* Kode Promo, Diskon & Voucher (Manajemen Marketing) */}
            <div className="rounded-lg bg-light-surface-container-low/70 border border-light-outline-variant/70 p-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[17px] text-light-primary" aria-hidden="true">
                    confirmation_number
                  </span>
                  <span className="font-body text-label-sm font-semibold text-light-on-surface">
                    Kode Promo, Diskon &amp; Voucher
                  </span>
                </div>
                {appliedPromoCode && (
                  <button
                    type="button"
                    onClick={() => handleApplyKasirPromo('')}
                    className="font-body text-[10px] font-semibold text-light-error hover:underline"
                  >
                    Hapus Kode
                  </button>
                )}
              </div>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={promoCodeInput}
                  onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApplyKasirPromo();
                    }
                  }}
                  placeholder="Ketik kode promo / voucher..."
                  className="flex-1 min-w-0 h-9 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 font-mono text-xs text-light-on-surface uppercase focus:border-light-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleApplyKasirPromo()}
                  className="h-9 px-3 rounded-md bg-light-primary text-light-on-primary font-body text-label-sm font-semibold hover:bg-light-primary-container whitespace-nowrap shrink-0"
                >
                  Terapkan
                </button>
              </div>

              {promoFeedback && (
                <p
                  className={`font-body text-[11px] rounded px-2 py-1 ${
                    promoFeedback.ok
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-50 text-amber-900 border border-amber-200'
                  }`}
                >
                  {promoFeedback.text}
                </p>
              )}

              {branchEligiblePromos.length > 0 && (
                <div className="flex flex-col gap-1">
                  <span className="font-body text-[10px] text-light-on-surface-variant">
                    Promo &amp; Voucher Aktif ({branchEligiblePromos.length}) — ketuk untuk pakai:
                  </span>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-0.5">
                    {branchEligiblePromos.map((v) => {
                      const isApplied =
                        appliedPromoCode.trim().toUpperCase() === v.code.trim().toUpperCase();
                      const meetsMin = itemsSubtotal >= (v.minSubtotal || 0);
                      const kindLabel =
                        v.kind === 'promo' ? 'Promo' : v.kind === 'diskon' ? 'Diskon' : 'Voucher';
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => handleApplyKasirPromo(v.code)}
                          className={`text-left px-2 py-1 rounded-md border font-body text-[10px] transition-colors ${
                            isApplied
                              ? 'bg-light-primary text-light-on-primary border-light-primary'
                              : meetsMin
                                ? 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary text-light-on-surface'
                                : 'bg-light-surface-container-lowest/60 border-dashed border-light-outline-variant text-light-on-surface-variant'
                          }`}
                        >
                          <span className="font-mono font-bold">{v.code}</span>{' '}
                          <span className="font-semibold">
                            {v.discountType === 'percent'
                              ? `-${v.discountValue}%`
                              : `-${formatRp(v.discountValue)}`}
                          </span>
                          <span className="opacity-80"> · {kindLabel}</span>
                          {v.minSubtotal > 0 && !meetsMin && (
                            <span className="block text-[9px] opacity-80">
                              Min. {formatRp(v.minSubtotal)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface-variant">
                  Diskon Tambahan Manual (Rp)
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

            {/* Payment Method: Tunai & Non Tunai */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-body text-label-sm font-semibold text-light-on-surface">
                  Metode Pembayaran
                </span>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                    paymentMethod === 'Tunai'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-light-primary/10 text-light-primary'
                  }`}
                >
                  {paymentMethod === 'Tunai' ? 'Tunai' : 'Non Tunai'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('Tunai');
                  setShowCounterQris(false);
                }}
                className={`min-h-[42px] w-full px-3 py-2 rounded-lg border font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  paymentMethod === 'Tunai'
                    ? 'bg-light-primary text-light-on-primary border-light-primary'
                    : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface hover:border-light-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  payments
                </span>
                <span>Tunai (Cash)</span>
              </button>

              <div className="flex flex-col gap-1">
                <span className="font-body text-[10px] font-semibold uppercase tracking-wide text-light-on-surface-variant">
                  Non Tunai (Cashless)
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['QRIS', 'Transfer Bank', 'Kartu Debit/EDC', 'E-Wallet'] as const).map(
                    (method) => {
                      const isAct = paymentMethod === method;
                      const iconName =
                        method === 'QRIS'
                          ? 'qr_code_2'
                          : method === 'Transfer Bank'
                            ? 'account_balance'
                            : method === 'Kartu Debit/EDC'
                              ? 'credit_card'
                              : 'account_balance_wallet';
                      return (
                        <button
                          key={method}
                          type="button"
                          onClick={() => {
                            setPaymentMethod(method);
                            setShowCounterQris(method === 'QRIS');
                          }}
                          className={`min-h-[40px] px-2 py-1.5 rounded-lg border font-body text-label-sm font-medium transition-colors inline-flex items-center justify-center gap-1 truncate ${
                            isAct
                              ? 'bg-light-primary text-light-on-primary border-light-primary'
                              : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface hover:border-light-primary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">
                            {iconName}
                          </span>
                          <span className="truncate">{method}</span>
                        </button>
                      );
                    }
                  )}
                </div>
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
                  {quickCashOptions.map((nom) => (
                    <button
                      key={nom}
                      type="button"
                      onClick={() => setCashReceivedInput(String(nom))}
                      className={`min-h-[36px] px-2.5 py-1.5 rounded-md border font-body text-[11px] tabular-nums transition-colors ${
                        cashReceivedNum === nom
                          ? 'bg-light-primary text-light-on-primary border-light-primary font-semibold'
                          : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface hover:border-light-primary'
                      }`}
                    >
                      {formatRp(nom)}
                    </button>
                  ))}
                </div>
                {kasirTotal > 0 && cashReceivedNum > 0 && (
                  <div
                    className={`rounded-lg border px-3 py-2 flex flex-col gap-0.5 ${
                      cashChange >= 0
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-light-error-container/70 border-light-error/30 text-light-on-error-container'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-body text-label-sm font-semibold">
                        {cashChange > 0
                          ? 'Kembalian Tunai'
                          : cashChange === 0
                            ? 'Uang Pas · Kembalian'
                            : 'Kurang Bayar'}
                      </span>
                      <span
                        className={`font-headline text-title-md font-bold tabular-nums ${
                          cashChange >= 0 ? 'text-emerald-700' : 'text-light-error'
                        }`}
                      >
                        {formatRp(Math.abs(cashChange))}
                      </span>
                    </div>
                    <p className="font-body text-[11px] opacity-80 tabular-nums">
                      Diterima {formatRp(cashReceivedNum)} − Total {formatRp(kasirTotal)}
                    </p>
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

            {/* Transfer Bank Info */}
            {paymentMethod === 'Transfer Bank' && (
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-2.5 flex flex-col gap-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-body font-semibold text-light-on-surface">
                    {paymentSettings.bankName}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(paymentSettings.rekNo).catch(() => {});
                      setCopiedBankNo(true);
                      showToast('Nomor rekening berhasil disalin');
                      window.setTimeout(() => setCopiedBankNo(false), 1800);
                    }}
                    className="px-2 py-0.5 rounded bg-light-primary/10 text-light-primary font-body text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      {copiedBankNo ? 'check' : 'content_copy'}
                    </span>
                    <span>{copiedBankNo ? 'Disalin' : 'Salin Rek'}</span>
                  </button>
                </div>
                <p className="font-mono text-sm font-bold text-light-primary tabular-nums">
                  {paymentSettings.rekNo}
                </p>
                <p className="font-body text-[11px] text-light-on-surface-variant">
                  a.n. {paymentSettings.rekHolder} · Pastikan bukti transfer sesuai nominal{' '}
                  <strong className="text-light-on-surface tabular-nums">{formatRp(kasirTotal)}</strong>.
                </p>
              </div>
            )}

            {/* Debit / EDC Info */}
            {paymentMethod === 'Kartu Debit/EDC' && (
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-2.5 text-[11px] text-light-on-surface-variant">
                Gesek / tap kartu pelanggan pada mesin EDC sebesar{' '}
                <strong className="text-light-on-surface tabular-nums">{formatRp(kasirTotal)}</strong>,
                lalu klik proses transaksi setelah struk EDC disetujui.
              </div>
            )}

            {/* E-Wallet Info */}
            {paymentMethod === 'E-Wallet' && (
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-2.5 text-[11px] text-light-on-surface-variant">
                Terima pembayaran melalui GoPay, OVO, DANA, atau ShopeePay sejumlah{' '}
                <strong className="text-light-on-surface tabular-nums">{formatRp(kasirTotal)}</strong>.
                Pastikan saldo masuk telah terverifikasi sebelum mencetak nota.
              </div>
            )}

            {/* Totals & Checkout CTA */}
            <div className="pt-2 border-t border-light-outline-variant/60 flex flex-col gap-1.5">
              <div className="flex items-center justify-between font-body text-label-sm text-light-on-surface-variant">
                <span>Subtotal Produk</span>
                <span className="tabular-nums">{formatRp(itemsSubtotal)}</span>
              </div>
              {bagsCount > 0 && (
                <div className="flex items-center justify-between font-body text-label-sm text-light-on-surface-variant">
                  <span>Kantung Belanja ({bagsCount} pcs)</span>
                  <span className="tabular-nums">{formatRp(bagsSubtotal)}</span>
                </div>
              )}
              {promoDiscountAmount > 0 && (
                <div className="flex items-center justify-between font-body text-label-sm text-emerald-700">
                  <span>Promo/Voucher ({appliedPromo?.code})</span>
                  <span className="tabular-nums font-semibold">-{formatRp(promoDiscountAmount)}</span>
                </div>
              )}
              {manualDiscountAmount > 0 && (
                <div className="flex items-center justify-between font-body text-label-sm text-light-primary">
                  <span>Diskon Manual</span>
                  <span className="tabular-nums">-{formatRp(manualDiscountAmount)}</span>
                </div>
              )}

              {/* PPN Row + Inline Settings Control */}
              <div className="flex items-center justify-between font-body text-label-sm text-light-on-surface-variant gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="truncate">
                    {kasirTaxSettings.enabled
                      ? `${kasirTaxLabel} (${kasirTaxRate}%)`
                      : `${kasirTaxLabel} (Nonaktif)`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTaxSettings((prev) => !prev)}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-light-surface-container-high border border-light-outline-variant/70 text-[10px] font-semibold text-light-primary hover:border-light-primary shrink-0"
                  >
                    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                      tune
                    </span>
                    <span>{showTaxSettings ? 'Tutup' : 'Atur PPN'}</span>
                  </button>
                </div>
                <span
                  className={`tabular-nums shrink-0 ${
                    kasirTaxAmount > 0 ? 'text-light-on-surface font-medium' : 'opacity-70'
                  }`}
                >
                  {kasirTaxAmount > 0 ? `+${formatRp(kasirTaxAmount)}` : formatRp(0)}
                </span>
              </div>

              {showTaxSettings && (
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/80 p-2.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-body text-label-sm font-semibold text-light-on-surface inline-flex items-center gap-1">
                      <span className="material-symbols-outlined text-[15px] text-light-primary" aria-hidden="true">
                        percent
                      </span>
                      <span>Pengaturan PPN Kasir</span>
                    </span>
                    <label className="inline-flex items-center gap-1.5 font-body text-[11px] text-light-on-surface cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={taxEnabledDraft}
                        onChange={(e) => setTaxEnabledDraft(e.target.checked)}
                        className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                      />
                      <span>{taxEnabledDraft ? 'Aktif' : 'Nonaktif'}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1">
                      <label htmlFor="kasir-tax-label" className="font-body text-[10px] text-light-on-surface-variant">
                        Label Pajak
                      </label>
                      <input
                        id="kasir-tax-label"
                        type="text"
                        maxLength={24}
                        value={taxLabelDraft}
                        onChange={(e) => setTaxLabelDraft(e.target.value)}
                        placeholder="PPN"
                        className="h-9 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label htmlFor="kasir-tax-rate" className="font-body text-[10px] text-light-on-surface-variant">
                        Tarif (%)
                      </label>
                      <input
                        id="kasir-tax-rate"
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        disabled={!taxEnabledDraft}
                        value={taxRateDraft}
                        onChange={(e) => setTaxRateDraft(e.target.value)}
                        placeholder="10"
                        className="h-9 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 font-body text-label-sm text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none disabled:opacity-50"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <div className="flex items-center gap-1 flex-wrap">
                      {[0, 10, 11, 12].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setTaxEnabledDraft(preset > 0);
                            setTaxRateDraft(String(preset));
                          }}
                          className={`px-2 py-1 rounded border font-body text-[10px] font-semibold tabular-nums transition-colors ${
                            (preset === 0 && !taxEnabledDraft) ||
                            (taxEnabledDraft && Number(taxRateDraft) === preset)
                              ? 'bg-light-primary text-light-on-primary border-light-primary'
                              : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface hover:border-light-primary'
                          }`}
                        >
                          {preset}%
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleSaveTaxSettings}
                      className="px-3 py-1 rounded-md bg-light-primary text-light-on-primary font-body text-[11px] font-semibold hover:bg-light-primary-container transition-colors"
                    >
                      Simpan PPN
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between font-body text-title-md text-light-on-surface pt-1 border-t border-light-outline-variant/40">
                <span>Total Tagihan</span>
                <span className="font-headline text-headline-md text-light-primary tabular-nums">
                  {formatRp(kasirTotal)}
                </span>
              </div>

              <button
                type="button"
                disabled={kasirCart.length === 0 || isCashShort}
                onClick={() => void handleCompleteKasirSale()}
                className="mt-1.5 min-h-[46px] w-full py-2.5 px-4 rounded-xl bg-light-primary text-light-on-primary font-body text-label-lg font-semibold hover:bg-light-primary-container transition-colors flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  receipt_long
                </span>
                <span>
                  {isCashShort
                    ? 'Uang Diterima Kurang'
                    : 'Proses & Cetak Struk Lunas'}
                </span>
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
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <p className="font-mono text-[12px] text-light-primary truncate">
                          {o.id} · {o.name}
                        </p>
                        {o.offlinePending && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-body text-[10px] font-semibold shrink-0">
                            <span className="material-symbols-outlined text-[11px]" aria-hidden="true">
                              cloud_upload
                            </span>
                            Menunggu Sinkron
                          </span>
                        )}
                      </div>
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
              <div className="text-center border-b border-dashed border-neutral-300 pb-3 flex flex-col items-center gap-0.5">
                {printerSettings.showLogo &&
                  (printerSettings.customLogoUrl || activeReceipt.logoUrl) && (
                    <img
                      src={printerSettings.customLogoUrl || activeReceipt.logoUrl}
                      alt="Logo Usaha"
                      className="w-14 h-14 object-contain rounded-lg mb-1"
                    />
                  )}
                {printerSettings.showBrandName && (
                  <p className="font-headline text-lg font-bold text-neutral-900">
                    {printerSettings.customBrandName.trim() ||
                      activeReceipt.brandName ||
                      'BUNAWAN ATELIER'}
                  </p>
                )}
                {activeReceipt.branchName && (
                  <p className="font-body text-xs font-semibold text-[#981652]">
                    {activeReceipt.branchName}
                    {activeReceipt.branchCode ? ` (${activeReceipt.branchCode})` : ''}
                  </p>
                )}
                {printerSettings.showAddress &&
                  (printerSettings.customAddress.trim() || activeReceipt.branchAddress) && (
                    <p className="font-body text-[11px] text-neutral-500 leading-snug">
                      {printerSettings.customAddress.trim() || activeReceipt.branchAddress}
                    </p>
                  )}
                {printerSettings.showPhone &&
                  (printerSettings.customPhone.trim() || activeReceipt.branchPhone) && (
                    <p className="font-body text-[11px] text-neutral-500 tabular-nums">
                      Telp/WA: {printerSettings.customPhone.trim() || activeReceipt.branchPhone}
                    </p>
                  )}
                <p className="font-mono text-xs text-neutral-700 mt-1">{activeReceipt.invoiceId}</p>
                <p className="font-body text-xs text-neutral-500">
                  {activeReceipt.createdAt} · Kasir: {activeReceipt.cashierName}
                </p>
                <p className="font-body text-xs text-neutral-700 mt-0.5">
                  Pelanggan: {activeReceipt.customerName}
                </p>
                {activeReceipt.offlinePending && (
                  <p className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 font-body text-[10px] font-semibold">
                    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                      cloud_upload
                    </span>
                    Tersimpan di perangkat · Menunggu sinkron saat online
                  </p>
                )}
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
                {activeReceipt.shoppingBags && activeReceipt.shoppingBags.length > 0 && (
                  <div className="pt-1.5 mt-1 border-t border-dotted border-neutral-300 flex flex-col gap-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
                      Kantung Belanja
                    </span>
                    {activeReceipt.shoppingBags.map((bag, i) => (
                      <div key={`${bag.label}-${i}`} className="flex items-start justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-medium text-neutral-800">{bag.label}</p>
                          <p className="font-mono text-[11px] text-neutral-500 tabular-nums">
                            {bag.qty}x @ {bag.price > 0 ? formatRp(bag.price) : 'Gratis'}
                          </p>
                        </div>
                        <span className="font-semibold text-neutral-800 tabular-nums shrink-0">
                          {bag.price * bag.qty > 0 ? formatRp(bag.price * bag.qty) : 'Gratis'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1 text-xs">
                <div className="flex justify-between text-neutral-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatRp(activeReceipt.subtotal)}</span>
                </div>
                {(activeReceipt.promoDiscount || 0) > 0 ||
                (activeReceipt.manualDiscount || 0) > 0 ? (
                  <>
                    {(activeReceipt.promoDiscount || 0) > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>
                          Promo/Voucher
                          {activeReceipt.promoCode ? ` (${activeReceipt.promoCode})` : ''}
                        </span>
                        <span className="tabular-nums">
                          -{formatRp(activeReceipt.promoDiscount || 0)}
                        </span>
                      </div>
                    )}
                    {(activeReceipt.manualDiscount || 0) > 0 && (
                      <div className="flex justify-between text-[#981652]">
                        <span>Diskon Manual</span>
                        <span className="tabular-nums">
                          -{formatRp(activeReceipt.manualDiscount || 0)}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  activeReceipt.discount > 0 && (
                    <div className="flex justify-between text-[#981652]">
                      <span>Diskon</span>
                      <span className="tabular-nums">-{formatRp(activeReceipt.discount)}</span>
                    </div>
                  )
                )}
                {(activeReceipt.taxAmount || 0) > 0 && (
                  <div className="flex justify-between text-neutral-700">
                    <span>
                      {activeReceipt.taxLabel || 'PPN'} ({activeReceipt.taxRatePercent ?? 10}%)
                    </span>
                    <span className="tabular-nums">+{formatRp(activeReceipt.taxAmount || 0)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-neutral-900 pt-1">
                  <span>
                    TOTAL ({activeReceipt.paymentMethod === 'Tunai' ? 'Tunai' : `Non Tunai · ${activeReceipt.paymentMethod}`})
                  </span>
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
                {activeReceipt.notes && (
                  <div className="mt-1 pt-1.5 border-t border-dotted border-neutral-300 text-[11px] text-neutral-600">
                    <span className="font-semibold text-neutral-800">Catatan:</span>{' '}
                    {activeReceipt.notes}
                  </div>
                )}
              </div>

              <div className="flex flex-col items-center pt-1 gap-1">
                {printerSettings.showQrCode && activeReceiptQrUrl && (
                  <img
                    src={activeReceiptQrUrl}
                    alt="QR Verifikasi Struk"
                    className="w-24 h-24 object-contain"
                  />
                )}
                <span className="font-body text-[11px] text-neutral-500 text-center">
                  {printerSettings.footerText ||
                    activeReceipt.footerText ||
                    'Terima kasih telah berbelanja!'}
                </span>
              </div>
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
                disabled={printingReceipt}
                onClick={() =>
                  void handlePrintKasirReceipt(activeReceipt, activeReceiptQrUrl)
                }
                className="min-h-[42px] px-3.5 py-2 rounded-lg bg-[#981652] text-white font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  print
                </span>
                <span>{printingReceipt ? 'Mencetak...' : 'Cetak Struk'}</span>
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
      {/* MODAL INFO DETIL PRODUK & STOK PER CABANG                         */}
      {/* ================================================================= */}
      {detailProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail Produk ${detailProduct.name}`}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-light-surface-container-lowest text-light-on-surface shadow-2xl border border-light-outline-variant overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-4 py-3 bg-light-primary text-light-on-primary flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-body text-[11px] opacity-90 truncate">
                  {detailProduct.catLabel} · {detailProduct.sku}
                </p>
                <h3 className="font-headline text-headline-md truncate">{detailProduct.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailProduct(null)}
                aria-label="Tutup detail produk"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex flex-col gap-3.5">
              <div className="flex flex-col sm:flex-row gap-3">
                <AtelierImage
                  src={detailProduct.img}
                  alt={detailProduct.name}
                  className="w-full sm:w-32 h-40 sm:h-32 rounded-xl object-cover shrink-0 bg-light-surface-container-high"
                />
                <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                        detailProduct.availability === 'ready'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {detailProduct.availability === 'ready' ? 'Ready Stock' : 'Pre-Order'}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-light-surface-container-high text-light-on-surface-variant">
                      {detailProduct.sku}
                    </span>
                  </div>
                  <p className="font-headline text-xl text-light-primary font-bold tabular-nums">
                    {formatRp(detailProduct.price)}
                  </p>
                  <p className="font-body text-xs text-light-on-surface-variant leading-relaxed">
                    {detailProduct.desc || detailProduct.sub}
                  </p>
                  {detailProduct.variants?.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {detailProduct.variants.map((v) => (
                        <span
                          key={v}
                          className="text-[10px] px-2 py-0.5 rounded-md bg-light-surface-container-low border border-light-outline-variant/70 text-light-on-surface"
                        >
                          {v}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {(detailProduct.material || detailProduct.dimensions || detailProduct.careNote) && (
                <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {detailProduct.material && (
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-light-on-surface-variant font-semibold">
                        Material
                      </p>
                      <p className="text-light-on-surface font-medium">{detailProduct.material}</p>
                    </div>
                  )}
                  {detailProduct.dimensions && (
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-light-on-surface-variant font-semibold">
                        Dimensi / Ukuran
                      </p>
                      <p className="text-light-on-surface font-medium">{detailProduct.dimensions}</p>
                    </div>
                  )}
                  {detailProduct.careNote && (
                    <div className="sm:col-span-2">
                      <p className="text-[10px] uppercase tracking-wide text-light-on-surface-variant font-semibold">
                        Perawatan
                      </p>
                      <p className="text-light-on-surface">{detailProduct.careNote}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Stok Per Cabang */}
              <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-body text-label-sm font-semibold text-light-on-surface inline-flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                      inventory_2
                    </span>
                    Stok Per Cabang
                  </span>
                  <span className="font-mono text-xs font-bold text-light-primary tabular-nums">
                    Total: {detailProduct.stock} pcs
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {branches.map((b) => {
                    const qty = getProductBranchStock(detailProduct, b.id, branches);
                    const isCurrent = activeBranch?.id === b.id;
                    return (
                      <div
                        key={b.id}
                        className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 text-xs ${
                          isCurrent
                            ? 'bg-light-primary/10 border-light-primary/60'
                            : 'bg-light-surface-container-lowest border-light-outline-variant/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-light-on-surface truncate">
                            {b.name} {isCurrent ? '(Aktif)' : ''}
                          </p>
                          <p className="font-mono text-[10px] text-light-on-surface-variant truncate">
                            {b.code}
                            {b.city ? ` · ${b.city}` : ''}
                          </p>
                        </div>
                        <span
                          className={`font-mono text-xs font-bold tabular-nums px-2 py-0.5 rounded shrink-0 ${
                            qty > 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-light-error-container text-light-on-error-container'
                          }`}
                        >
                          {qty}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="p-3 bg-light-surface-container-low border-t border-light-outline-variant flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDetailProduct(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-light-surface-container-high border border-light-outline-variant font-body text-label-sm font-semibold text-light-on-surface"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={detailProduct.availability === 'ready' && getBranchStock(detailProduct) <= 0}
                onClick={() => {
                  addProductToKasirCart(detailProduct, 'Detil Produk');
                  setDetailProduct(null);
                }}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-body text-label-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  add_shopping_cart
                </span>
                <span>Tambah ke Keranjang</span>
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
            <div
              className={`mx-auto p-3 bg-white text-neutral-900 font-sans ${
                printerSettings.paperWidth === '58mm'
                  ? 'max-w-[54mm]'
                  : printerSettings.paperWidth === '80mm'
                    ? 'max-w-[74mm]'
                    : 'max-w-md'
              }`}
            >
              <div className="text-center border-b border-dashed border-neutral-400 pb-2 mb-2 flex flex-col items-center gap-0.5">
                {printerSettings.showLogo &&
                  (printerSettings.customLogoUrl || printPayload.receipt.logoUrl) && (
                    <img
                      src={printerSettings.customLogoUrl || printPayload.receipt.logoUrl}
                      alt="Logo"
                      className="w-12 h-12 object-contain mb-1"
                    />
                  )}
                {printerSettings.showBrandName && (
                  <h1 className="font-bold text-base">
                    {printerSettings.customBrandName.trim() ||
                      printPayload.receipt.brandName ||
                      'BUNAWAN ATELIER'}
                  </h1>
                )}
                {printPayload.receipt.branchName && (
                  <p className="text-[11px] font-semibold">
                    {printPayload.receipt.branchName}
                    {printPayload.receipt.branchCode ? ` (${printPayload.receipt.branchCode})` : ''}
                  </p>
                )}
                {printerSettings.showAddress &&
                  (printerSettings.customAddress.trim() || printPayload.receipt.branchAddress) && (
                    <p className="text-[10px] text-neutral-600 leading-tight">
                      {printerSettings.customAddress.trim() || printPayload.receipt.branchAddress}
                    </p>
                  )}
                {printerSettings.showPhone &&
                  (printerSettings.customPhone.trim() || printPayload.receipt.branchPhone) && (
                    <p className="text-[10px] text-neutral-600">
                      Telp/WA:{' '}
                      {printerSettings.customPhone.trim() || printPayload.receipt.branchPhone}
                    </p>
                  )}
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
                {printPayload.receipt.shoppingBags &&
                  printPayload.receipt.shoppingBags.length > 0 && (
                    <div className="pt-1 mt-1 border-t border-dotted border-neutral-300 flex flex-col gap-1">
                      <p className="text-[9px] font-bold uppercase text-neutral-600">
                        Kantung Belanja
                      </p>
                      {printPayload.receipt.shoppingBags.map((bag, idx) => (
                        <div key={idx} className="flex justify-between text-[11px] gap-2">
                          <div>
                            <p className="font-medium">{bag.label}</p>
                            <p className="font-mono text-[10px] text-neutral-600">
                              {bag.qty}x @ {bag.price > 0 ? formatRp(bag.price) : 'Gratis'}
                            </p>
                          </div>
                          <span className="font-semibold tabular-nums">
                            {bag.price * bag.qty > 0 ? formatRp(bag.price * bag.qty) : 'Gratis'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
              </div>
              <div className="flex flex-col gap-1 text-[11px]">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatRp(printPayload.receipt.subtotal)}</span>
                </div>
                {(printPayload.receipt.promoDiscount || 0) > 0 ||
                (printPayload.receipt.manualDiscount || 0) > 0 ? (
                  <>
                    {(printPayload.receipt.promoDiscount || 0) > 0 && (
                      <div className="flex justify-between">
                        <span>
                          Promo/Voucher
                          {printPayload.receipt.promoCode
                            ? ` (${printPayload.receipt.promoCode})`
                            : ''}
                        </span>
                        <span className="tabular-nums">
                          -{formatRp(printPayload.receipt.promoDiscount || 0)}
                        </span>
                      </div>
                    )}
                    {(printPayload.receipt.manualDiscount || 0) > 0 && (
                      <div className="flex justify-between">
                        <span>Diskon Manual</span>
                        <span className="tabular-nums">
                          -{formatRp(printPayload.receipt.manualDiscount || 0)}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  printPayload.receipt.discount > 0 && (
                    <div className="flex justify-between">
                      <span>Diskon</span>
                      <span className="tabular-nums">-{formatRp(printPayload.receipt.discount)}</span>
                    </div>
                  )
                )}
                <div className="flex justify-between font-bold text-xs pt-1 border-t border-neutral-300">
                  <span>
                    TOTAL (
                    {printPayload.receipt.paymentMethod === 'Tunai'
                      ? 'Tunai'
                      : `Non Tunai · ${printPayload.receipt.paymentMethod}`}
                    )
                  </span>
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
                {printPayload.receipt.notes && (
                  <p className="text-[10px] text-neutral-700 pt-1 border-t border-dotted border-neutral-300">
                    Catatan: {printPayload.receipt.notes}
                  </p>
                )}
              </div>
              <div className="mt-3 flex flex-col items-center gap-1">
                {printerSettings.showQrCode && printPayload.receiptQrUrl && (
                  <img
                    src={printPayload.receiptQrUrl}
                    alt="QR Struk"
                    className="w-20 h-20 object-contain"
                  />
                )}
                <p className="text-[10px] text-neutral-600 text-center">
                  {printerSettings.footerText ||
                    printPayload.receipt.footerText ||
                    'Terima kasih telah berbelanja!'}
                </p>
              </div>
            </div>
          ),
          portalNode
        )}

      <WirelessPrinterSettingsModal
        open={printerModalOpen}
        onClose={() => setPrinterModalOpen(false)}
        onSaved={(next) => setPrinterSettings(next)}
        showToast={showToast}
        defaultBrandName="BUNAWAN ATELIER"
        defaultAddress={activeBranch?.address || ''}
        defaultPhone={activeBranch?.phone || ''}
        allowCustomHeader
      />
    </section>
  );
}
