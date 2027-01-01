import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AccountAgendaCalendarPanel } from '../components/AccountAgendaCalendarPanel';
import { AnimatedKpiCounter } from '../components/AnimatedKpiCounter';
import { AtelierImage } from '../components/AtelierImage';
import { MitraSalesReportView } from '../components/MitraSalesReportView';
import { WirelessPrinterSettingsModal } from '../components/WirelessPrinterSettingsModal';
import { useAtelier } from '../context/AtelierContext';
import { formatRp, isSafeMediaUrl } from '../data/initialData';
import { MitraAccount, MitraCashierAccount, MitraOrderRecord, MitraProduct } from '../types/atelier';
import {
  compressLogoFileToDataUrl,
  exportReceiptPayloadPng,
  loadWirelessPrinterSettings,
  PrintableReceiptPayload,
  printReceiptWithWirelessPrinter,
  WirelessPrinterSettings,
} from '../utils/wirelessPrinter';

type MitraTab = 'products' | 'kasir' | 'report' | 'cashiers' | 'agenda' | 'profile';

interface MitraCartLine {
  product: MitraProduct;
  qty: number;
}

function buildSmartCashOptions(total: number): number[] {
  if (total <= 0) return [];
  const candidates = new Set<number>([total]);
  const roundUpSteps = [5000, 10000, 20000, 50000, 100000];
  for (const step of roundUpSteps) {
    const rounded = Math.ceil(total / step) * step;
    if (rounded > total) candidates.add(rounded);
  }
  const fixedNotes = [50000, 100000, 150000, 200000, 500000];
  for (const note of fixedNotes) {
    if (note > total) candidates.add(note);
  }
  return Array.from(candidates)
    .sort((a, b) => a - b)
    .slice(0, 5);
}

export function PanelMitraScreen() {
  const {
    navigate,
    isMitraAuthed,
    activeMitraSession,
    activeMitraRole,
    activeMitraCashier,
    loginMitra,
    logoutMitra,
    updateActiveMitraSession,
    mitraApiFetch,
    showToast,
  } = useAtelier();

  const isCashier = activeMitraRole === 'cashier';

  // Login form state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Panel workspace state
  const [activeTab, setActiveTab] = useState<MitraTab>('products');
  const [products, setProducts] = useState<MitraProduct[]>([]);
  const [orders, setOrders] = useState<MitraOrderRecord[]>([]);
  const [cashiers, setCashiers] = useState<MitraCashierAccount[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [saving, setSaving] = useState(false);

  // Cashier account management form (owner only)
  const [editingCashierId, setEditingCashierId] = useState<string | null>(null);
  const [cFullName, setCFullName] = useState('');
  const [cUsername, setCUsername] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cPassword, setCPassword] = useState('');
  const [cShowPass, setCShowPass] = useState(false);
  const [cActive, setCActive] = useState(true);
  const [savingCashier, setSavingCashier] = useState(false);
  const [confirmDeleteCashierId, setConfirmDeleteCashierId] = useState<string | null>(null);
  const [togglingCashierId, setTogglingCashierId] = useState<string | null>(null);

  // Product management form
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [prodSearch, setProdSearch] = useState('');
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pCategory, setPCategory] = useState('');
  const [pCostPrice, setPCostPrice] = useState('');
  const [pSellPrice, setPSellPrice] = useState('');
  const [pStock, setPStock] = useState('10');
  const [pUnit, setPUnit] = useState('pcs');
  const [pImageUrl, setPImageUrl] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pActive, setPActive] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Kasir Mitra state
  const [kasirSearch, setKasirSearch] = useState('');
  const [cart, setCart] = useState<MitraCartLine[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discountInput, setDiscountInput] = useState('');
  const [ppnEnabled, setPpnEnabled] = useState(true);
  const [ppnRate, setPpnRate] = useState(10);
  const [ppnSettingsOpen, setPpnSettingsOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'Tunai' | 'Non Tunai'>('Tunai');
  const [cashReceivedInput, setCashReceivedInput] = useState('');
  const [kasirNotes, setKasirNotes] = useState('');
  const [processingSale, setProcessingSale] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<MitraOrderRecord | null>(null);
  const [printerModalOpen, setPrinterModalOpen] = useState(false);
  const [printerSettings, setPrinterSettings] = useState<WirelessPrinterSettings>(() =>
    loadWirelessPrinterSettings()
  );
  const [printingReceipt, setPrintingReceipt] = useState(false);
  const [exportingMitraReceipt, setExportingMitraReceipt] = useState(false);

  // Mitra Vendor Profile, Logo & Receipt Header Form
  const [profLogoUrl, setProfLogoUrl] = useState('');
  const [profBusinessName, setProfBusinessName] = useState('');
  const [profAddress, setProfAddress] = useState('');
  const [profCity, setProfCity] = useState('');
  const [profPhone, setProfPhone] = useState('');
  const [profDescription, setProfDescription] = useState('');
  const [profFooterNote, setProfFooterNote] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (!activeMitraSession) return;
    setProfLogoUrl(activeMitraSession.logoUrl || '');
    setProfBusinessName(activeMitraSession.businessName || '');
    setProfAddress(activeMitraSession.businessAddress || '');
    setProfCity(activeMitraSession.businessCity || '');
    setProfPhone(activeMitraSession.phone || '');
    setProfDescription(activeMitraSession.businessDescription || '');
    setProfFooterNote(activeMitraSession.receiptFooterNote || '');
  }, [activeMitraSession]);

  const buildMitraReceiptPayload = useCallback(
    (order: MitraOrderRecord): PrintableReceiptPayload => ({
      brandName: activeMitraSession?.businessName || order.mitraName,
      logoUrl: activeMitraSession?.logoUrl || undefined,
      address: activeMitraSession?.businessAddress || undefined,
      city: activeMitraSession?.businessCity || undefined,
      phone: activeMitraSession?.phone || undefined,
      subtitle: 'Mitra Resmi Bunawan Atelier',
      invoiceId: order.id,
      createdAt: order.createdAt,
      cashierName: order.cashierName,
      customerName: order.customerName,
      items: order.items.map((it) => ({
        name: it.name,
        qty: it.qty,
        unitPrice: it.sellPrice,
        total: it.lineTotal,
      })),
      subtotal: order.subtotal,
      discountLabel: 'Diskon',
      discountAmount: order.discountAmount,
      taxLabel: 'PPN',
      taxRatePercent: order.ppnEnabled ? order.ppnRate : 0,
      taxAmount: order.ppnEnabled ? order.ppnAmount : 0,
      total: order.total,
      paymentLabel: `Bayar (${order.paymentMethod})`,
      cashReceived: order.cashReceived,
      changeAmount: order.paymentMethod === 'Tunai' ? order.changeAmount : undefined,
      notes: order.notes || undefined,
      footerText:
        activeMitraSession?.receiptFooterNote?.trim() || printerSettings.footerText,
    }),
    [activeMitraSession, printerSettings.footerText]
  );

  const handlePrintMitraOrder = useCallback(
    async (order: MitraOrderRecord) => {
      setPrintingReceipt(true);
      try {
        const latestSettings = loadWirelessPrinterSettings();
        setPrinterSettings(latestSettings);
        const result = await printReceiptWithWirelessPrinter(
          buildMitraReceiptPayload(order),
          latestSettings
        );
        showToast(result.message);
      } finally {
        setPrintingReceipt(false);
      }
    },
    [buildMitraReceiptPayload, showToast]
  );

  const handleSaveMitraProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile || isCashier) return;
    if (profBusinessName.trim().length < 2) {
      showToast('Nama brand usaha minimal 2 karakter');
      return;
    }
    setSavingProfile(true);
    try {
      const res = await mitraApiFetch('/api/mitra/profile', {
        method: 'PUT',
        body: JSON.stringify({
          logoUrl: profLogoUrl.trim(),
          businessName: profBusinessName.trim(),
          businessAddress: profAddress.trim(),
          businessCity: profCity.trim(),
          phone: profPhone.trim(),
          businessDescription: profDescription.trim(),
          receiptFooterNote: profFooterNote.trim(),
        }),
      });
      if (res.status === 401) {
        logoutMitra();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        mitra?: MitraAccount;
        mapPinSynced?: boolean;
        error?: string;
      };
      if (!res.ok || !data.mitra) {
        showToast(data.error || 'Gagal menyimpan profil usaha & header struk');
        return;
      }
      updateActiveMitraSession(data.mitra);
      setProducts((prev) =>
        prev.map((p) =>
          p.mitraId === data.mitra!.id ? { ...p, mitraName: data.mitra!.businessName } : p
        )
      );
      showToast(
        data.mapPinSynced
          ? 'Profil disimpan & lokasi usaha disinkronkan ke Peta Bunawan'
          : 'Logo profil & format header struk berhasil disimpan'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const loadPanelData = useCallback(async () => {
    if (!isMitraAuthed) return;
    setLoadingData(true);
    try {
      const requests: Promise<Response>[] = [
        mitraApiFetch('/api/mitra/products'),
        mitraApiFetch('/api/mitra/orders'),
      ];
      if (!isCashier) {
        requests.push(mitraApiFetch('/api/mitra/cashiers'));
      }
      const [prodRes, ordRes, cashierRes] = await Promise.all(requests);
      if (prodRes.status === 401 || ordRes.status === 401 || cashierRes?.status === 401) {
        logoutMitra();
        setLoginError('Sesi Anda telah berakhir. Silakan login ulang.');
        return;
      }
      if (prodRes.ok) {
        const d = (await prodRes.json()) as { products?: MitraProduct[] };
        setProducts(Array.isArray(d.products) ? d.products : []);
      }
      if (ordRes.ok) {
        const d = (await ordRes.json()) as { orders?: MitraOrderRecord[] };
        setOrders(Array.isArray(d.orders) ? d.orders : []);
      }
      if (!isCashier && cashierRes?.ok) {
        const d = (await cashierRes.json()) as { cashiers?: MitraCashierAccount[] };
        setCashiers(Array.isArray(d.cashiers) ? d.cashiers : []);
      } else if (isCashier) {
        setCashiers([]);
      }
    } catch {
      showToast('Gagal memuat data Panel Mitra');
    } finally {
      setLoadingData(false);
    }
  }, [isMitraAuthed, isCashier, logoutMitra, mitraApiFetch, showToast]);

  useEffect(() => {
    if (isMitraAuthed) {
      void loadPanelData();
    }
  }, [isMitraAuthed, loadPanelData]);

  useEffect(() => {
    if (isCashier && activeTab !== 'kasir') {
      setActiveTab('kasir');
    }
  }, [isCashier, activeTab]);

  useEffect(() => {
    if (activeMitraSession && !pCategory && !editingProdId) {
      setPCategory(activeMitraSession.businessCategory || 'Umum');
    }
  }, [activeMitraSession, pCategory, editingProdId]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loggingIn) return;
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await loginMitra(identifier, password);
      if (!res.ok) {
        setLoginError(res.error || 'Gagal masuk ke Panel Mitra.');
        return;
      }
      setPassword('');
      if (res.mitraRole === 'cashier') {
        setActiveTab('kasir');
        showToast(
          `Kasir aktif: ${res.cashier?.fullName || res.mitra?.businessName || 'Kasir Mitra'}`
        );
      } else {
        setActiveTab('products');
        showToast(`Selamat datang, ${res.mitra?.businessName || 'Mitra'}`);
      }
    } finally {
      setLoggingIn(false);
    }
  };

  // Cashier management handlers (owner only)
  const resetCashierForm = () => {
    setEditingCashierId(null);
    setCFullName('');
    setCUsername('');
    setCEmail('');
    setCPhone('');
    setCPassword('');
    setCShowPass(false);
    setCActive(true);
  };

  const handleEditCashier = (c: MitraCashierAccount) => {
    setEditingCashierId(c.id);
    setCFullName(c.fullName);
    setCUsername(c.username);
    setCEmail(c.email || '');
    setCPhone(c.phone || '');
    setCPassword('');
    setCShowPass(false);
    setCActive(c.active);
    setActiveTab('cashiers');
  };

  const handleSaveCashier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCashier || isCashier) return;
    const normalizedUsername = cUsername.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    if (cFullName.trim().length < 2) {
      showToast('Nama lengkap kasir minimal 2 karakter');
      return;
    }
    if (normalizedUsername.length < 4) {
      showToast('Username kasir minimal 4 karakter (huruf kecil, angka, titik, atau _)');
      return;
    }
    if (!editingCashierId && cPassword.length < 6) {
      showToast('Password kasir minimal 6 karakter');
      return;
    }
    if (editingCashierId && cPassword.length > 0 && cPassword.length < 6) {
      showToast('Password baru minimal 6 karakter');
      return;
    }

    setSavingCashier(true);
    try {
      const payload: Record<string, unknown> = {
        fullName: cFullName.trim(),
        username: normalizedUsername,
        email: cEmail.trim(),
        phone: cPhone.trim(),
        active: cActive,
      };
      if (cPassword.length > 0) {
        payload.password = cPassword;
      }

      const res = await mitraApiFetch(
        editingCashierId
          ? `/api/mitra/cashiers/${encodeURIComponent(editingCashierId)}`
          : '/api/mitra/cashiers',
        {
          method: editingCashierId ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        }
      );
      if (res.status === 401) {
        logoutMitra();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        cashier?: MitraCashierAccount;
        error?: string;
      };
      if (!res.ok || !data.cashier) {
        showToast(data.error || 'Gagal menyimpan akun kasir');
        return;
      }
      setCashiers((prev) =>
        editingCashierId
          ? prev.map((item) => (item.id === editingCashierId ? data.cashier! : item))
          : [data.cashier!, ...prev]
      );
      showToast(
        editingCashierId
          ? cPassword.length > 0
            ? 'Akun kasir & password berhasil diperbarui'
            : 'Akun kasir berhasil diperbarui'
          : 'Akun kasir baru berhasil dibuat'
      );
      resetCashierForm();
    } finally {
      setSavingCashier(false);
    }
  };

  const handleToggleCashierActive = async (c: MitraCashierAccount) => {
    if (isCashier || togglingCashierId) return;
    setTogglingCashierId(c.id);
    try {
      const res = await mitraApiFetch(`/api/mitra/cashiers/${encodeURIComponent(c.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !c.active }),
      });
      if (res.status === 401) {
        logoutMitra();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        cashier?: MitraCashierAccount;
        error?: string;
      };
      if (!res.ok || !data.cashier) {
        showToast(data.error || 'Gagal mengubah status kasir');
        return;
      }
      setCashiers((prev) => prev.map((item) => (item.id === c.id ? data.cashier! : item)));
      showToast(
        data.cashier.active
          ? `Kasir ${data.cashier.fullName} diaktifkan`
          : `Kasir ${data.cashier.fullName} dinonaktifkan`
      );
    } finally {
      setTogglingCashierId(null);
    }
  };

  const handleDeleteCashier = async (id: string) => {
    if (isCashier) return;
    const res = await mitraApiFetch(`/api/mitra/cashiers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.status === 401) {
      logoutMitra();
      return;
    }
    if (!res.ok) {
      showToast('Gagal menghapus akun kasir');
      return;
    }
    setCashiers((prev) => prev.filter((c) => c.id !== id));
    setConfirmDeleteCashierId(null);
    if (editingCashierId === id) resetCashierForm();
    showToast('Akun kasir dihapus');
  };

  // Product calculations
  const previewCost = Math.max(0, Number(pCostPrice) || 0);
  const previewSell = Math.max(0, Number(pSellPrice) || 0);
  const previewMargin = previewSell - previewCost;
  const previewMarginPct =
    previewCost > 0
      ? Math.round((previewMargin / previewCost) * 1000) / 10
      : previewSell > 0
        ? 100
        : 0;

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, prodSearch]);

  const resetProdForm = () => {
    setEditingProdId(null);
    setPName('');
    setPSku('');
    setPCategory(activeMitraSession?.businessCategory || 'Umum');
    setPCostPrice('');
    setPSellPrice('');
    setPStock('10');
    setPUnit('pcs');
    setPImageUrl('');
    setPDesc('');
    setPActive(true);
  };

  const handleEditProduct = (p: MitraProduct) => {
    setEditingProdId(p.id);
    setPName(p.name);
    setPSku(p.sku);
    setPCategory(p.category);
    setPCostPrice(String(p.costPrice));
    setPSellPrice(String(p.sellPrice));
    setPStock(String(p.stock));
    setPUnit(p.unit || 'pcs');
    setPImageUrl(p.imageUrl || '');
    setPDesc(p.description || '');
    setPActive(p.active);
    setActiveTab('products');
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!pName.trim()) {
      showToast('Nama produk wajib diisi');
      return;
    }
    const costPrice = Number(pCostPrice);
    const sellPrice = Number(pSellPrice);
    const stock = Number(pStock);
    if (!Number.isFinite(costPrice) || costPrice < 0 || !Number.isFinite(sellPrice) || sellPrice < 0) {
      showToast('Harga modal & harga jual harus angka >= 0');
      return;
    }
    if (pImageUrl.trim() && !isSafeMediaUrl(pImageUrl.trim())) {
      showToast('URL foto produk tidak valid');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: pName.trim(),
        sku: pSku.trim(),
        category: pCategory.trim() || activeMitraSession?.businessCategory || 'Umum',
        costPrice: Math.round(costPrice),
        sellPrice: Math.round(sellPrice),
        stock: Math.max(0, Math.floor(stock || 0)),
        unit: pUnit.trim() || 'pcs',
        imageUrl: pImageUrl.trim(),
        description: pDesc.trim(),
        active: pActive,
      };
      const res = await mitraApiFetch(
        editingProdId
          ? `/api/mitra/products/${encodeURIComponent(editingProdId)}`
          : '/api/mitra/products',
        {
          method: editingProdId ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        }
      );
      if (res.status === 401) {
        logoutMitra();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        product?: MitraProduct;
        error?: string;
      };
      if (!res.ok || !data.product) {
        showToast(data.error || 'Gagal menyimpan produk');
        return;
      }
      setProducts((prev) =>
        editingProdId
          ? prev.map((item) => (item.id === editingProdId ? data.product! : item))
          : [data.product!, ...prev]
      );
      showToast(editingProdId ? 'Produk berhasil diperbarui' : 'Produk baru berhasil ditambahkan');
      resetProdForm();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    const res = await mitraApiFetch(`/api/mitra/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      showToast('Gagal menghapus produk');
      return;
    }
    setProducts((prev) => prev.filter((p) => p.id !== id));
    setCart((prev) => prev.filter((line) => line.product.id !== id));
    setConfirmDeleteId(null);
    if (editingProdId === id) resetProdForm();
    showToast('Produk dihapus');
  };

  // Kasir calculations
  const activeSellableProducts = useMemo(() => {
    const q = kasirSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.active) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, kasirSearch]);

  const addToCart = (prod: MitraProduct) => {
    if (prod.stock <= 0) {
      showToast(`Stok ${prod.name} habis`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((line) => line.product.id === prod.id);
      if (idx === -1) return [...prev, { product: prod, qty: 1 }];
      const next = [...prev];
      if (next[idx].qty >= prod.stock) {
        showToast(`Maksimal stok tersedia: ${prod.stock}`);
        return prev;
      }
      next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
      return next;
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.product.id !== productId) return line;
          const nextQty = line.qty + delta;
          if (nextQty <= 0) return null;
          if (nextQty > line.product.stock) {
            showToast(`Maksimal stok tersedia: ${line.product.stock}`);
            return line;
          }
          return { ...line, qty: nextQty };
        })
        .filter((item): item is MitraCartLine => item !== null)
    );
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, line) => sum + line.product.sellPrice * line.qty, 0),
    [cart]
  );
  const discountAmount = Math.min(subtotal, Math.max(0, Math.round(Number(discountInput) || 0)));
  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const safePpnRate = Math.min(50, Math.max(0, Number(ppnRate) || 0));
  const ppnAmount = ppnEnabled ? Math.round((taxableAmount * safePpnRate) / 100) : 0;
  const grandTotal = taxableAmount + ppnAmount;
  const parsedCashReceived = Math.max(0, Math.round(Number(cashReceivedInput) || 0));
  const changeAmount =
    paymentMethod === 'Tunai' ? Math.max(0, parsedCashReceived - grandTotal) : 0;
  const shortCashAmount =
    paymentMethod === 'Tunai' && cashReceivedInput.trim() !== '' && parsedCashReceived < grandTotal
      ? grandTotal - parsedCashReceived
      : 0;
  const quickCashOptions = useMemo(() => buildSmartCashOptions(grandTotal), [grandTotal]);

  const handleCheckout = async () => {
    if (processingSale || cart.length === 0) return;
    if (paymentMethod === 'Tunai' && parsedCashReceived < grandTotal) {
      showToast('Nominal uang tunai diterima kurang dari total pembayaran');
      return;
    }

    setProcessingSale(true);
    try {
      const res = await mitraApiFetch('/api/mitra/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName: customerName.trim() || 'Pelanggan Umum',
          customerPhone: customerPhone.trim(),
          items: cart.map((line) => ({ productId: line.product.id, qty: line.qty })),
          discountAmount,
          ppnEnabled,
          ppnRate: safePpnRate,
          paymentMethod,
          cashReceived: paymentMethod === 'Tunai' ? parsedCashReceived : grandTotal,
          notes: kasirNotes.trim(),
        }),
      });
      if (res.status === 401) {
        logoutMitra();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        order?: MitraOrderRecord;
        products?: MitraProduct[];
        error?: string;
      };
      if (!res.ok || !data.order) {
        showToast(data.error || 'Gagal memproses transaksi kasir');
        return;
      }
      if (Array.isArray(data.products)) {
        setProducts(data.products);
      }
      setOrders((prev) => [data.order!, ...prev]);
      setReceiptOrder(data.order);
      if (loadWirelessPrinterSettings().autoPrintAfterSale) {
        void handlePrintMitraOrder(data.order);
      }
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscountInput('');
      setCashReceivedInput('');
      setKasirNotes('');
      showToast(`Transaksi ${data.order.id} berhasil disimpan`);
    } finally {
      setProcessingSale(false);
    }
  };

  // ==================== LOGIN GATE ====================
  if (!isMitraAuthed || !activeMitraSession) {
    return (
      <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
        <header className="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant/40">
          <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => navigate('home')}
                aria-label="Kembali ke Beranda"
                className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">arrow_back</span>
              </button>
              <div>
                <p className="font-body text-label-sm text-light-primary">Bunawan Atelier</p>
                <h1 className="font-headline text-headline-md text-light-on-surface">
                  Login Panel Mitra
                </h1>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('mitra-register')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm"
            >
              <span className="material-symbols-outlined text-[16px]">how_to_reg</span>
              <span>Daftar Mitra</span>
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-8 md:py-14 flex items-center justify-center">
          <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            <section className="rounded-2xl bg-glass-surface text-on-glass-surface p-6 md:p-8 flex flex-col justify-center gap-3 shadow-md">
              <div className="w-14 h-14 rounded-2xl bg-champagne-cream/20 border border-champagne-cream/50 flex items-center justify-center text-champagne-cream">
                <span className="material-symbols-outlined text-[30px]">handshake</span>
              </div>
              <h2 className="font-headline text-headline-md md:text-headline-lg">
                Panel Mitra Bunawan Atelier
              </h2>
              <p className="font-body text-body-md text-on-glass-surface/85">
                Kelola produk vendor Anda lengkap dengan harga modal, harga jual, margin, stok, serta jalankan transaksi langsung melalui Kasir Mitra.
              </p>
              <div className="pt-2 border-t border-on-glass-surface/15 font-body text-label-sm text-on-glass-surface/75 flex flex-col gap-1">
                <p>• Khusus akun Mitra aktif &amp; akun Kasir yang dibuat pemilik Mitra</p>
                <p>• Akun Kasir langsung masuk ke halaman Kasir Mitra</p>
              </div>
            </section>

            <form
              onSubmit={handleLogin}
              className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-6 shadow-sm flex flex-col justify-center gap-4"
            >
              <div>
                <h3 className="font-headline text-title-lg text-light-on-surface">
                  Masuk Akun Mitra / Kasir
                </h3>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Gunakan username atau email pemilik Mitra maupun akun Kasir Anda.
                </p>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">
                  Username atau Email
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="username / email mitra atau kasir"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">Password</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full rounded-lg bg-light-surface-container-low border border-light-outline-variant pl-3 pr-10 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-light-on-surface-variant"
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {showPass ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              {loginError && (
                <div className="rounded-lg bg-light-error-container text-light-on-error-container px-3 py-2.5 font-body text-label-sm flex items-start gap-2">
                  <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
                  <span>{loginError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loggingIn}
                className="w-full py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[18px]">login</span>
                <span>{loggingIn ? 'Memverifikasi...' : 'Masuk ke Panel Mitra'}</span>
              </button>

              <p className="text-center font-body text-label-sm text-light-on-surface-variant">
                Belum terdaftar sebagai Mitra?{' '}
                <button
                  type="button"
                  onClick={() => navigate('mitra-register')}
                  className="text-light-primary font-semibold hover:underline"
                >
                  Daftar di sini
                </button>
              </p>
            </form>
          </div>
        </main>
      </div>
    );
  }

  // ==================== AUTHENTICATED PANEL MITRA ====================
  const totalStockValue = products.reduce((sum, p) => sum + p.sellPrice * p.stock, 0);
  const totalSalesRevenue = orders.reduce((sum, o) => sum + o.total, 0);

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col pb-10">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant/50">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {activeMitraSession.logoUrl ? (
              <img
                src={activeMitraSession.logoUrl}
                alt={`Logo ${activeMitraSession.businessName}`}
                className="w-10 h-10 rounded-xl object-contain bg-white border border-light-outline-variant p-0.5 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]">storefront</span>
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-headline text-title-lg text-light-on-surface truncate">
                  {activeMitraSession.businessName}
                </h1>
                {isCashier ? (
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-body text-[10px]">
                    <span className="material-symbols-outlined text-[12px]">point_of_sale</span>
                    <span>Kasir Mitra</span>
                  </span>
                ) : (
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 font-body text-[10px]">
                    <span className="material-symbols-outlined text-[12px]">verified</span>
                    <span>Mitra Aktif</span>
                  </span>
                )}
              </div>
              <p className="font-body text-[12px] text-light-on-surface-variant truncate">
                {isCashier
                  ? `${activeMitraCashier?.fullName || 'Kasir'} · @${activeMitraCashier?.username || '-'}`
                  : `${activeMitraSession.fullName} · @${activeMitraSession.username}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPrinterModalOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-champagne-cream/90 text-on-champagne-cream border border-light-outline-variant/60 font-body text-label-sm font-semibold hover:bg-champagne-cream"
              title="Pengaturan Universal Wireless Printer"
            >
              <span className="material-symbols-outlined text-[16px]">print_connect</span>
              <span className="hidden sm:inline">Printer</span>
            </button>
            <button
              type="button"
              onClick={() => void loadPanelData()}
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center hover:border hover:border-light-primary"
              aria-label="Muat ulang data"
            >
              <span className={`material-symbols-outlined text-[18px] ${loadingData ? 'animate-spin' : ''}`}>
                refresh
              </span>
            </button>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="px-3 py-1.5 rounded-full bg-light-surface-container-high font-body text-label-sm hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors"
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => {
                logoutMitra();
                setProducts([]);
                setOrders([]);
                setCashiers([]);
                setCart([]);
                resetCashierForm();
                showToast('Berhasil keluar dari Panel Mitra');
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-body text-label-sm hover:bg-rose-100"
            >
              <span className="material-symbols-outlined text-[16px]">logout</span>
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 pt-5 flex flex-col gap-4">
        {/* Summary KPI */}
        {isCashier ? (
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm">
              <p className="font-body text-label-sm text-light-on-surface-variant">Produk Siap Jual</p>
              <p className="font-mono text-headline-md tabular-nums mt-0.5">
                <AnimatedKpiCounter value={products.length} />
              </p>
            </div>
            <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm">
              <p className="font-body text-label-sm text-light-on-surface-variant">Transaksi Saya</p>
              <p className="font-mono text-headline-md tabular-nums mt-0.5">
                <AnimatedKpiCounter value={orders.length} />
              </p>
            </div>
            <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm">
              <p className="font-body text-label-sm text-light-on-surface-variant">Penjualan Saya</p>
              <p className="font-mono text-title-lg text-emerald-700 tabular-nums mt-0.5">
                <AnimatedKpiCounter value={totalSalesRevenue} format={formatRp} durationMs={1100} />
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm">
              <p className="font-body text-label-sm text-light-on-surface-variant">Produk Saya</p>
              <p className="font-mono text-headline-md tabular-nums mt-0.5">
                <AnimatedKpiCounter value={products.length} />
              </p>
            </div>
            <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm">
              <p className="font-body text-label-sm text-light-on-surface-variant">Nilai Stok (Jual)</p>
              <p className="font-mono text-title-lg text-light-primary tabular-nums mt-0.5">
                <AnimatedKpiCounter value={totalStockValue} format={formatRp} durationMs={1100} />
              </p>
            </div>
            <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm">
              <p className="font-body text-label-sm text-light-on-surface-variant">Total Transaksi</p>
              <p className="font-mono text-headline-md tabular-nums mt-0.5">
                <AnimatedKpiCounter value={orders.length} />
              </p>
            </div>
            <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm">
              <p className="font-body text-label-sm text-light-on-surface-variant">Omzet Kasir</p>
              <p className="font-mono text-title-lg text-emerald-700 tabular-nums mt-0.5">
                <AnimatedKpiCounter value={totalSalesRevenue} format={formatRp} durationMs={1100} />
              </p>
            </div>
          </div>
        )}

        {/* Main Workspace Tabs */}
        {!isCashier && (
          <div className="flex flex-wrap gap-2 p-1 rounded-xl bg-light-surface-container-high w-fit">
            <button
              type="button"
              onClick={() => setActiveTab('products')}
              className={`px-4 py-2 rounded-lg font-body text-label-lg inline-flex items-center gap-1.5 transition-colors ${
                activeTab === 'products'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">inventory_2</span>
              <span>Manajemen Produk</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('kasir')}
              className={`px-4 py-2 rounded-lg font-body text-label-lg inline-flex items-center gap-1.5 transition-colors ${
                activeTab === 'kasir'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">point_of_sale</span>
              <span>Kasir Mitra</span>
              {cart.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream text-[10px] font-bold">
                  {cart.reduce((s, l) => s + l.qty, 0)}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('report')}
              className={`px-4 py-2 rounded-lg font-body text-label-lg inline-flex items-center gap-1.5 transition-colors ${
                activeTab === 'report'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">assessment</span>
              <span>Laporan Penjualan</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('cashiers')}
              className={`px-4 py-2 rounded-lg font-body text-label-lg inline-flex items-center gap-1.5 transition-colors ${
                activeTab === 'cashiers'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">badge</span>
              <span>Akun Kasir</span>
              {cashiers.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-light-surface-container-lowest/90 text-light-on-surface text-[10px] font-bold">
                  {cashiers.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('agenda')}
              className={`px-4 py-2 rounded-lg font-body text-label-lg inline-flex items-center gap-1.5 transition-colors ${
                activeTab === 'agenda'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">calendar_month</span>
              <span>Kalender &amp; Agenda</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`px-4 py-2 rounded-lg font-body text-label-lg inline-flex items-center gap-1.5 transition-colors ${
                activeTab === 'profile'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">store_mall_directory</span>
              <span>Profil &amp; Struk</span>
            </button>
          </div>
        )}

        {/* ==================== TAB 1: MANAJEMEN PRODUK ==================== */}
        {!isCashier && activeTab === 'products' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            <form
              onSubmit={handleSaveProduct}
              className="xl:col-span-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/50">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  {editingProdId ? 'Edit Produk' : 'Tambah Produk Baru'}
                </h2>
                {editingProdId && (
                  <button
                    type="button"
                    onClick={resetProdForm}
                    className="font-body text-label-sm text-light-primary hover:underline"
                  >
                    Batal
                  </button>
                )}
              </div>

              <input
                type="text"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="Nama Produk *"
                className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={pSku}
                  onChange={(e) => setPSku(e.target.value)}
                  placeholder="SKU (opsional)"
                  className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-mono text-body-md"
                />
                <input
                  type="text"
                  value={pCategory}
                  onChange={(e) => setPCategory(e.target.value)}
                  placeholder="Kategori"
                  className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label className="font-body text-[11px] text-light-on-surface-variant">
                    Harga Modal (Rp) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={pCostPrice}
                    onChange={(e) => setPCostPrice(e.target.value)}
                    className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-mono text-body-md tabular-nums"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-body text-[11px] text-light-on-surface-variant">
                    Harga Jual (Rp) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={pSellPrice}
                    onChange={(e) => setPSellPrice(e.target.value)}
                    className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-mono text-body-md tabular-nums"
                  />
                </div>
              </div>

              <div
                className={`rounded-lg border px-3 py-2 flex items-center justify-between ${
                  previewMargin >= 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <span className="font-body text-label-sm">Estimasi Laba</span>
                <span className="font-mono text-label-lg font-semibold tabular-nums">
                  {formatRp(previewMargin)} ({previewMarginPct}%)
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  required
                  value={pStock}
                  onChange={(e) => setPStock(e.target.value)}
                  placeholder="Stok"
                  className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-mono text-body-md tabular-nums"
                />
                <input
                  type="text"
                  value={pUnit}
                  onChange={(e) => setPUnit(e.target.value)}
                  placeholder="Satuan (pcs)"
                  className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
                />
              </div>

              <input
                type="url"
                value={pImageUrl}
                onChange={(e) => setPImageUrl(e.target.value)}
                placeholder="URL Foto Produk (https://...)"
                className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
              />

              <textarea
                rows={2}
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
                placeholder="Deskripsi produk..."
                className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
              />

              <label className="inline-flex items-center gap-2 font-body text-label-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={pActive}
                  onChange={(e) => setPActive(e.target.checked)}
                />
                <span>Produk Aktif &amp; Tampil di Kasir</span>
              </label>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {editingProdId ? 'save' : 'add'}
                </span>
                <span>{editingProdId ? 'Simpan Perubahan' : 'Simpan Produk'}</span>
              </button>
            </form>

            <div className="xl:col-span-8 flex flex-col gap-3">
              <input
                type="text"
                value={prodSearch}
                onChange={(e) => setProdSearch(e.target.value)}
                placeholder="Cari produk Anda (nama, SKU, kategori)..."
                className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-2.5 font-body text-body-md"
              />

              {filteredProducts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-light-outline-variant bg-light-surface-container-low p-10 text-center">
                  <span className="material-symbols-outlined text-[38px] text-light-on-surface-variant/60">
                    inventory_2
                  </span>
                  <p className="font-body text-body-md text-light-on-surface-variant mt-2">
                    Belum ada produk. Tambahkan produk pertama Anda di formulir samping.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredProducts.map((p) => (
                    <article
                      key={p.id}
                      className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm flex flex-col gap-2.5"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-14 h-14 rounded-lg bg-light-surface-container-high overflow-hidden shrink-0 flex items-center justify-center">
                          {p.imageUrl && isSafeMediaUrl(p.imageUrl) ? (
                            <AtelierImage
                              src={p.imageUrl}
                              alt={p.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="material-symbols-outlined text-[24px] text-light-on-surface-variant/60">
                              inventory_2
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-headline text-title-md truncate">{p.name}</h3>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] border shrink-0 ${
                                p.active
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-stone-100 text-stone-600 border-stone-300'
                              }`}
                            >
                              {p.active ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </div>
                          <p className="font-mono text-[11px] text-light-on-surface-variant">
                            {p.sku} · {p.category}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded-lg bg-light-surface-container-low p-2 text-center">
                        <div>
                          <p className="text-[10px] text-light-on-surface-variant">Modal</p>
                          <p className="font-mono text-label-sm tabular-nums">{formatRp(p.costPrice)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-light-on-surface-variant">Jual</p>
                          <p className="font-mono text-label-sm text-light-primary font-semibold tabular-nums">
                            {formatRp(p.sellPrice)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-light-on-surface-variant">Laba</p>
                          <p
                            className={`font-mono text-label-sm font-semibold tabular-nums ${
                              p.marginAmount >= 0 ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {p.marginPercent}%
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-light-outline-variant/40">
                        <span className="font-body text-label-sm text-light-on-surface-variant">
                          Stok: <strong className="font-mono text-light-on-surface">{p.stock}</strong> {p.unit}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEditProduct(p)}
                            className="px-2.5 py-1 rounded-full bg-light-surface-container-high font-body text-label-sm hover:bg-light-primary hover:text-light-on-primary transition-colors"
                          >
                            Edit
                          </button>
                          {confirmDeleteId === p.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteProduct(p.id)}
                                className="px-2.5 py-1 rounded-full bg-rose-600 text-white font-body text-label-sm"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-full bg-light-surface-container-high font-body text-label-sm"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(p.id)}
                              className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-body text-label-sm hover:bg-rose-100"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 2: KASIR MITRA ==================== */}
        {activeTab === 'kasir' && (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Product Picker */}
              <div className="lg:col-span-7 flex flex-col gap-3">
                <input
                  type="text"
                  value={kasirSearch}
                  onChange={(e) => setKasirSearch(e.target.value)}
                  placeholder="Cari produk untuk ditambahkan ke kasir..."
                  className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-2.5 font-body text-body-md"
                />

                {activeSellableProducts.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-light-outline-variant bg-light-surface-container-low p-8 text-center">
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Belum ada produk aktif untuk dijual di Kasir. Tambahkan produk di tab Manajemen Produk.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {activeSellableProducts.map((p) => {
                      const inCart = cart.find((l) => l.product.id === p.id)?.qty || 0;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => addToCart(p)}
                          disabled={p.stock <= 0}
                          className={`text-left rounded-xl border p-3 transition-all flex flex-col gap-2 ${
                            p.stock <= 0
                              ? 'bg-stone-100 border-stone-200 opacity-60 cursor-not-allowed'
                              : inCart > 0
                                ? 'bg-light-surface-container-lowest border-light-primary ring-1 ring-light-primary shadow-sm'
                                : 'bg-light-surface-container-lowest border-light-outline-variant/70 hover:border-light-primary shadow-sm'
                          }`}
                        >
                          <div className="w-full aspect-square rounded-lg bg-light-surface-container-high overflow-hidden flex items-center justify-center relative">
                            {p.imageUrl && isSafeMediaUrl(p.imageUrl) ? (
                              <AtelierImage
                                src={p.imageUrl}
                                alt={p.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="material-symbols-outlined text-[30px] text-light-on-surface-variant/50">
                                inventory_2
                              </span>
                            )}
                            {inCart > 0 && (
                              <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-light-primary text-light-on-primary font-mono text-[11px] font-bold">
                                {inCart}
                              </span>
                            )}
                          </div>
                          <div>
                            <p className="font-body text-label-lg text-light-on-surface line-clamp-1">
                              {p.name}
                            </p>
                            <p className="font-mono text-label-sm text-light-primary font-semibold tabular-nums">
                              {formatRp(p.sellPrice)}
                            </p>
                            <p className="font-body text-[11px] text-light-on-surface-variant">
                              Stok: {p.stock} {p.unit}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Cart & Checkout */}
              <div className="lg:col-span-5 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3 sticky top-20">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/50">
                  <h2 className="font-headline text-title-md">Ringkasan Kasir</h2>
                  <button
                    type="button"
                    onClick={() => setPpnSettingsOpen((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-surface-container-high font-body text-[11px] hover:border hover:border-light-primary"
                  >
                    <span className="material-symbols-outlined text-[14px]">tune</span>
                    <span>Atur PPN ({ppnEnabled ? `${safePpnRate}%` : 'Nonaktif'})</span>
                  </button>
                </div>

                {ppnSettingsOpen && (
                  <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 font-body text-label-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ppnEnabled}
                        onChange={(e) => setPpnEnabled(e.target.checked)}
                      />
                      <span>Aktifkan PPN</span>
                    </label>
                    <div className="inline-flex items-center gap-1.5">
                      <span className="font-body text-[12px]">Tarif (%)</span>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        step="0.5"
                        value={ppnRate}
                        onChange={(e) => setPpnRate(Number(e.target.value))}
                        className="w-16 rounded border border-light-outline-variant bg-white px-2 py-1 font-mono text-label-sm text-center"
                      />
                    </div>
                  </div>
                )}

                {cart.length === 0 ? (
                  <p className="font-body text-label-sm text-light-on-surface-variant py-6 text-center">
                    Klik produk di sebelah kiri untuk menambahkan ke keranjang.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-1">
                    {cart.map((line) => (
                      <div
                        key={line.product.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-light-surface-container-low px-2.5 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-body text-label-sm font-semibold truncate">
                            {line.product.name}
                          </p>
                          <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                            {formatRp(line.product.sellPrice)} × {line.qty} ={' '}
                            <strong className="text-light-on-surface">
                              {formatRp(line.product.sellPrice * line.qty)}
                            </strong>
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCartQty(line.product.id, -1)}
                            className="w-7 h-7 rounded-full bg-light-surface-container-high font-mono text-label-lg"
                          >
                            -
                          </button>
                          <span className="w-6 text-center font-mono text-label-sm">{line.qty}</span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(line.product.id, 1)}
                            className="w-7 h-7 rounded-full bg-light-surface-container-high font-mono text-label-lg"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Nama Pelanggan"
                    className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-2 font-body text-label-sm"
                  />
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="No. WA (opsional)"
                    className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-2 font-body text-label-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    placeholder="Diskon (Rp)"
                    className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-2 font-mono text-label-sm tabular-nums"
                  />
                  <input
                    type="text"
                    value={kasirNotes}
                    onChange={(e) => setKasirNotes(e.target.value)}
                    placeholder="Catatan struk"
                    className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-2 font-body text-label-sm"
                  />
                </div>

                {/* Totals */}
                <div className="rounded-lg bg-light-surface-container-low p-3 flex flex-col gap-1 font-body text-label-sm">
                  <div className="flex justify-between">
                    <span className="text-light-on-surface-variant">Subtotal</span>
                    <span className="font-mono tabular-nums">{formatRp(subtotal)}</span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Diskon</span>
                      <span className="font-mono tabular-nums">-{formatRp(discountAmount)}</span>
                    </div>
                  )}
                  {ppnEnabled && (
                    <div className="flex justify-between text-light-on-surface-variant">
                      <span>PPN ({safePpnRate}%)</span>
                      <span className="font-mono tabular-nums">{formatRp(ppnAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1.5 mt-1 border-t border-light-outline-variant/60 text-title-md font-semibold">
                    <span>Total Bayar</span>
                    <span className="font-mono text-light-primary tabular-nums">
                      {formatRp(grandTotal)}
                    </span>
                  </div>
                </div>

                {/* Payment Method */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-light-surface-container-high">
                  {(['Tunai', 'Non Tunai'] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`py-2 rounded-lg font-body text-label-sm transition-colors ${
                        paymentMethod === method
                          ? 'bg-light-primary text-light-on-primary shadow-sm'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>

                {paymentMethod === 'Tunai' && grandTotal > 0 && (
                  <div className="flex flex-col gap-2">
                    <input
                      type="number"
                      min={0}
                      value={cashReceivedInput}
                      onChange={(e) => setCashReceivedInput(e.target.value)}
                      placeholder="Uang Tunai Diterima (Rp)"
                      className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-mono text-body-md tabular-nums"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {quickCashOptions.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setCashReceivedInput(String(amt))}
                          className="px-2.5 py-1 rounded-full bg-light-surface-container-high border border-light-outline-variant font-mono text-[11px] hover:border-light-primary"
                        >
                          {amt === grandTotal ? 'Uang Pas' : formatRp(amt)}
                        </button>
                      ))}
                    </div>
                    {shortCashAmount > 0 ? (
                      <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 flex justify-between font-body text-label-sm text-rose-800">
                        <span>Kurang Bayar</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {formatRp(shortCashAmount)}
                        </span>
                      </div>
                    ) : parsedCashReceived > grandTotal ? (
                      <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 flex justify-between font-body text-label-sm text-emerald-900">
                        <span>Kembalian</span>
                        <span className="font-mono text-label-lg font-semibold tabular-nums">
                          {formatRp(changeAmount)}
                        </span>
                      </div>
                    ) : null}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleCheckout()}
                  disabled={
                    processingSale ||
                    cart.length === 0 ||
                    (paymentMethod === 'Tunai' && parsedCashReceived < grandTotal)
                  }
                  className="w-full py-3 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[19px]">check_circle</span>
                  <span>
                    {processingSale ? 'Memproses...' : `Bayar & Simpan (${formatRp(grandTotal)})`}
                  </span>
                </button>
              </div>
            </div>

            {/* Riwayat Transaksi Kasir Mitra */}
            <section className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3">
              <h3 className="font-headline text-title-md">Riwayat Transaksi Terakhir</h3>
              {orders.length === 0 ? (
                <p className="font-body text-label-sm text-light-on-surface-variant py-4 text-center">
                  Belum ada transaksi kasir tercatat.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {orders.slice(0, 12).map((ord) => (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => setReceiptOrder(ord)}
                      className="text-left rounded-lg border border-light-outline-variant/70 bg-light-surface-container-low p-3 hover:border-light-primary transition-colors flex flex-col gap-1"
                    >
                      <div className="flex justify-between items-center gap-2">
                        <span className="font-mono text-label-sm text-light-primary">{ord.id}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-light-surface-container-high">
                          {ord.paymentMethod}
                        </span>
                      </div>
                      <p className="font-body text-label-sm truncate">{ord.customerName}</p>
                      {ord.cashierName && (
                        <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                          Kasir: {ord.cashierName}
                        </p>
                      )}
                      <div className="flex justify-between items-center text-[11px] pt-1 border-t border-light-outline-variant/40">
                        <span className="text-light-on-surface-variant">{ord.createdAt}</span>
                        <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                          {formatRp(ord.total)}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== TAB 3: LAPORAN PENJUALAN MITRA ==================== */}
        {!isCashier && activeTab === 'report' && (
          <MitraSalesReportView
            orders={orders}
            businessName={activeMitraSession.businessName}
            onSelectReceipt={(ord) => setReceiptOrder(ord)}
          />
        )}

        {/* ==================== TAB 4: AKUN KASIR MITRA (OWNER ONLY) ==================== */}
        {!isCashier && activeTab === 'cashiers' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            <form
              onSubmit={handleSaveCashier}
              className="xl:col-span-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/50">
                <div>
                  <h2 className="font-headline text-title-md text-light-on-surface">
                    {editingCashierId ? 'Edit Akun Kasir' : 'Tambah Akun Kasir'}
                  </h2>
                  <p className="font-body text-[11px] text-light-on-surface-variant">
                    Kasir hanya dapat membuka &amp; memproses transaksi di Kasir Mitra.
                  </p>
                </div>
                {editingCashierId && (
                  <button
                    type="button"
                    onClick={resetCashierForm}
                    className="font-body text-[11px] text-light-primary hover:underline shrink-0"
                  >
                    Batal
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm">Nama Lengkap Kasir *</label>
                <input
                  type="text"
                  required
                  value={cFullName}
                  onChange={(e) => setCFullName(e.target.value)}
                  placeholder="Mis. Rina Putri"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm">Username Login *</label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={cUsername}
                  onChange={(e) =>
                    setCUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))
                  }
                  placeholder="kasir.rina"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-mono text-label-sm focus:border-light-primary focus:outline-none"
                />
                <span className="font-body text-[11px] text-light-on-surface-variant">
                  Min. 4 karakter (huruf kecil, angka, titik, atau garis bawah).
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm">
                  {editingCashierId ? 'Password Baru (kosongkan jika tidak diubah)' : 'Password *'}
                </label>
                <div className="relative">
                  <input
                    type={cShowPass ? 'text' : 'password'}
                    required={!editingCashierId}
                    autoComplete="new-password"
                    value={cPassword}
                    onChange={(e) => setCPassword(e.target.value)}
                    placeholder={editingCashierId ? 'Biarkan kosong jika tetap' : 'Minimal 6 karakter'}
                    className="w-full rounded-lg bg-light-surface-container-low border border-light-outline-variant pl-3 pr-10 py-2 font-body text-body-md focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setCShowPass((v) => !v)}
                    aria-label={cShowPass ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-light-on-surface-variant"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {cShowPass ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label className="font-body text-label-sm">No. WhatsApp (opsional)</label>
                  <input
                    type="tel"
                    value={cPhone}
                    onChange={(e) => setCPhone(e.target.value)}
                    placeholder="0812..."
                    className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-label-sm focus:border-light-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-body text-label-sm">Email (opsional)</label>
                  <input
                    type="email"
                    value={cEmail}
                    onChange={(e) => setCEmail(e.target.value)}
                    placeholder="kasir@toko.com"
                    className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-label-sm focus:border-light-primary focus:outline-none"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 font-body text-label-sm cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={cActive}
                  onChange={(e) => setCActive(e.target.checked)}
                />
                <span>Akun kasir aktif (diizinkan login &amp; membuka kasir)</span>
              </label>

              <button
                type="submit"
                disabled={savingCashier}
                className="w-full py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {editingCashierId ? 'save' : 'person_add'}
                </span>
                <span>
                  {savingCashier
                    ? 'Menyimpan...'
                    : editingCashierId
                      ? 'Simpan Perubahan Kasir'
                      : 'Buat Akun Kasir'}
                </span>
              </button>
            </form>

            <section className="xl:col-span-8 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/50">
                <div>
                  <h2 className="font-headline text-title-md text-light-on-surface">
                    Daftar Akun Kasir ({cashiers.length})
                  </h2>
                  <p className="font-body text-[11px] text-light-on-surface-variant">
                    Kasir masuk lewat halaman <strong>Login Panel Mitra</strong> menggunakan username dan password yang Anda buat di sini.
                  </p>
                </div>
              </div>

              {cashiers.length === 0 ? (
                <div className="py-10 text-center flex flex-col items-center gap-2 text-light-on-surface-variant">
                  <span className="material-symbols-outlined text-[40px] opacity-40">badge</span>
                  <p className="font-body text-body-md font-medium text-light-on-surface">
                    Belum ada akun kasir
                  </p>
                  <p className="font-body text-label-sm max-w-sm">
                    Tambahkan akun kasir di sebelah kiri agar staf Anda dapat membuka kasir tanpa mengakses pengaturan produk atau laporan omzet usaha.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {cashiers.map((c) => {
                    const isDeleting = confirmDeleteCashierId === c.id;
                    const isToggling = togglingCashierId === c.id;
                    const cashierOrderCount = orders.filter((o) => o.cashierId === c.id).length;
                    return (
                      <div
                        key={c.id}
                        className="rounded-xl border border-light-outline-variant/70 bg-light-surface-container-low p-3.5 flex flex-col gap-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-body text-body-md font-semibold text-light-on-surface truncate">
                              {c.fullName}
                            </p>
                            <p className="font-mono text-[12px] text-light-primary truncate">
                              @{c.username}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 px-2 py-0.5 rounded-full font-body text-[10px] font-semibold border ${
                              c.active
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-stone-100 text-stone-600 border-stone-300'
                            }`}
                          >
                            {c.active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>

                        <div className="font-body text-[11px] text-light-on-surface-variant flex flex-col gap-0.5">
                          {c.phone && <p>WA: {c.phone}</p>}
                          {c.email && <p>Email: {c.email}</p>}
                          <p>Transaksi tercatat: {cashierOrderCount} nota</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-light-outline-variant/50">
                          <button
                            type="button"
                            onClick={() => handleEditCashier(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-light-surface-container-high border border-light-outline-variant font-body text-[11px] hover:border-light-primary"
                          >
                            <span className="material-symbols-outlined text-[14px]">edit</span>
                            <span>Edit / Sandi</span>
                          </button>
                          <button
                            type="button"
                            disabled={isToggling}
                            onClick={() => void handleToggleCashierActive(c)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border font-body text-[11px] disabled:opacity-50 ${
                              c.active
                                ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              {c.active ? 'pause_circle' : 'play_circle'}
                            </span>
                            <span>{c.active ? 'Nonaktifkan' : 'Aktifkan'}</span>
                          </button>
                          {isDeleting ? (
                            <div className="inline-flex items-center gap-1 ml-auto">
                              <button
                                type="button"
                                onClick={() => void handleDeleteCashier(c.id)}
                                className="px-2.5 py-1.5 rounded-full bg-rose-600 text-white font-body text-[11px] hover:bg-rose-700"
                              >
                                Ya, Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCashierId(null)}
                                className="px-2 py-1.5 rounded-full bg-light-surface-container-high font-body text-[11px]"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCashierId(c.id)}
                              className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-body text-[11px] hover:bg-rose-100"
                            >
                              <span className="material-symbols-outlined text-[14px]">delete</span>
                              <span>Hapus</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== TAB: KALENDER & AGENDA HARIAN (NON-KASIR) ==================== */}
        {!isCashier && activeTab === 'agenda' && (
          <AccountAgendaCalendarPanel compact />
        )}

        {/* ==================== TAB 5: PROFIL & FORMAT HEADER STRUK ==================== */}
        {!isCashier && activeTab === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <form
              onSubmit={handleSaveMitraProfile}
              className="lg:col-span-7 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 sm:p-5 shadow-sm flex flex-col gap-3.5"
            >
              <div className="border-b border-light-outline-variant/50 pb-2.5">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Logo Profil Mitra &amp; Header Struk Belanja
                </h2>
                <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                  Logo, nama brand usaha, dan alamat ini tampil pada profil Mitra serta header cetak struk belanja.
                </p>
              </div>

              <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-wrap items-center gap-3.5">
                {profLogoUrl ? (
                  <img
                    src={profLogoUrl}
                    alt="Logo Usaha"
                    className="w-20 h-20 rounded-xl object-contain bg-white border border-light-outline-variant p-1 shrink-0"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-xl bg-light-surface-container-high border border-dashed border-light-outline-variant flex items-center justify-center text-light-on-surface-variant shrink-0">
                    <span className="material-symbols-outlined text-[28px]">storefront</span>
                  </div>
                )}
                <div className="flex flex-col gap-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer px-3.5 py-2 rounded-lg bg-light-primary text-light-on-primary font-body text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90">
                      <span className="material-symbols-outlined text-[16px]">upload</span>
                      <span>{uploadingLogo ? 'Memproses...' : 'Upload Logo Usaha'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setUploadingLogo(true);
                          try {
                            const dataUrl = await compressLogoFileToDataUrl(file, 480);
                            setProfLogoUrl(dataUrl);
                            showToast('Logo berhasil dipilih — klik Simpan untuk menerapkan');
                          } catch (err: unknown) {
                            showToast(err instanceof Error ? err.message : 'Gagal membaca file logo');
                          } finally {
                            setUploadingLogo(false);
                          }
                        }}
                      />
                    </label>
                    {profLogoUrl && (
                      <button
                        type="button"
                        onClick={() => setProfLogoUrl('')}
                        className="px-3 py-2 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-body text-xs font-semibold"
                      >
                        Hapus Logo
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    value={profLogoUrl.startsWith('data:') ? '' : profLogoUrl}
                    onChange={(e) => setProfLogoUrl(e.target.value)}
                    placeholder="Atau tempel URL logo https://..."
                    className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm font-semibold text-light-on-surface">
                    Nama Brand Usaha *
                  </span>
                  <input
                    type="text"
                    required
                    value={profBusinessName}
                    onChange={(e) => setProfBusinessName(e.target.value)}
                    className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm font-semibold text-light-on-surface">
                    No. Telepon / WA Usaha
                  </span>
                  <input
                    type="text"
                    value={profPhone}
                    onChange={(e) => setProfPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-sm"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm font-semibold text-light-on-surface">
                  Alamat Usaha (tampil pada header struk)
                </span>
                <textarea
                  rows={2}
                  value={profAddress}
                  onChange={(e) => setProfAddress(e.target.value)}
                  placeholder="Jl. Contoh No. 12, Kecamatan..."
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-sm"
                />
                <span className="font-body text-[11px] text-light-on-surface-variant">
                  Nama usaha, alamat, dan kota otomatis disinkronkan ke Daftar Tujuan &amp; Peta Bunawan.
                </span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm font-semibold text-light-on-surface">
                    Kota Usaha
                  </span>
                  <input
                    type="text"
                    value={profCity}
                    onChange={(e) => setProfCity(e.target.value)}
                    placeholder="Contoh: Jakarta Selatan"
                    className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm font-semibold text-light-on-surface">
                    Catatan Footer Struk
                  </span>
                  <input
                    type="text"
                    value={profFooterNote}
                    onChange={(e) => setProfFooterNote(e.target.value)}
                    placeholder="Terima kasih telah berbelanja!"
                    className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-sm"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm font-semibold text-light-on-surface">
                  Deskripsi Singkat Usaha
                </span>
                <textarea
                  rows={2}
                  value={profDescription}
                  onChange={(e) => setProfDescription(e.target.value)}
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-sm"
                />
              </label>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[18px]">save</span>
                  <span>{savingProfile ? 'Menyimpan...' : 'Simpan Profil & Header Struk'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrinterModalOpen(true)}
                  className="px-4 py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream border border-light-outline-variant font-body text-label-lg inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[18px]">print_connect</span>
                  <span>Atur Printer Wireless</span>
                </button>
              </div>
            </form>

            {/* Live Receipt Header Preview */}
            <aside className="lg:col-span-5 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3">
              <h3 className="font-headline text-title-sm text-light-on-surface">
                Pratinjau Header Struk Belanja
              </h3>
              <div className="rounded-xl bg-stone-100 border border-stone-200 p-4 flex justify-center">
                <div className="w-full max-w-[280px] bg-white text-stone-900 rounded-xl shadow border border-stone-200 p-4 flex flex-col gap-2">
                  <div className="text-center border-b border-dashed border-stone-300 pb-3 flex flex-col items-center gap-1">
                    {profLogoUrl && (
                      <img
                        src={profLogoUrl}
                        alt="Preview Logo"
                        className="w-16 h-16 object-contain rounded-lg"
                      />
                    )}
                    <h4 className="font-headline text-base font-bold leading-tight">
                      {profBusinessName || 'Nama Brand Usaha'}
                    </h4>
                    <p className="font-body text-[10px] text-stone-500">
                      Mitra Resmi Bunawan Atelier
                    </p>
                    {(profAddress || profCity) && (
                      <p className="font-body text-[11px] text-stone-600 leading-snug">
                        {[profAddress, profCity].filter(Boolean).join(', ')}
                      </p>
                    )}
                    {profPhone && (
                      <p className="font-body text-[11px] text-stone-600">Telp/WA: {profPhone}</p>
                    )}
                  </div>
                  <div className="flex justify-between text-[11px] text-stone-700">
                    <span>Contoh Produk × 1</span>
                    <span className="font-mono">Rp100.000</span>
                  </div>
                  <div className="border-t border-dashed border-stone-300 pt-2 flex justify-between font-bold text-xs">
                    <span>TOTAL</span>
                    <span className="font-mono">Rp100.000</span>
                  </div>
                  <p className="text-center text-[10px] text-stone-500 border-t border-dashed border-stone-300 pt-2">
                    {profFooterNote || printerSettings.footerText || 'Terima kasih telah berbelanja!'}
                  </p>
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>

      {/* Receipt Preview Modal */}
      {receiptOrder && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white text-stone-900 p-5 shadow-2xl flex flex-col gap-3">
            <div className="text-center border-b border-dashed border-stone-300 pb-3 flex flex-col items-center gap-0.5">
              {printerSettings.showLogo && activeMitraSession.logoUrl && (
                <img
                  src={activeMitraSession.logoUrl}
                  alt={`Logo ${activeMitraSession.businessName}`}
                  className="w-16 h-16 object-contain rounded-lg mb-1"
                />
              )}
              {printerSettings.showBrandName && (
                <h3 className="font-headline text-title-lg leading-tight">
                  {activeMitraSession.businessName || receiptOrder.mitraName}
                </h3>
              )}
              <p className="font-body text-[11px] text-stone-500">
                Mitra Resmi Bunawan Atelier
              </p>
              {printerSettings.showAddress &&
                (activeMitraSession.businessAddress || activeMitraSession.businessCity) && (
                  <p className="font-body text-[11px] text-stone-600 leading-snug">
                    {[activeMitraSession.businessAddress, activeMitraSession.businessCity]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                )}
              {printerSettings.showPhone && activeMitraSession.phone && (
                <p className="font-body text-[11px] text-stone-600">
                  Telp/WA: {activeMitraSession.phone}
                </p>
              )}
              <p className="font-mono text-[11px] text-stone-600 mt-1">
                {receiptOrder.id} · {receiptOrder.createdAt}
              </p>
            </div>
            <div className="text-[12px] font-body flex flex-col gap-1 border-b border-dashed border-stone-300 pb-3">
              {receiptOrder.cashierName && (
                <p className="text-stone-600">Kasir: {receiptOrder.cashierName}</p>
              )}
              <p>Pelanggan: {receiptOrder.customerName}</p>
              {receiptOrder.items.map((it) => (
                <div key={`${receiptOrder.id}-${it.productId}`} className="flex justify-between gap-2">
                  <span>
                    {it.name} × {it.qty}
                  </span>
                  <span className="font-mono tabular-nums">{formatRp(it.lineTotal)}</span>
                </div>
              ))}
            </div>
            <div className="text-[12px] font-body flex flex-col gap-1">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatRp(receiptOrder.subtotal)}</span>
              </div>
              {receiptOrder.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Diskon</span>
                  <span className="font-mono tabular-nums">
                    -{formatRp(receiptOrder.discountAmount)}
                  </span>
                </div>
              )}
              {receiptOrder.ppnEnabled && (
                <div className="flex justify-between">
                  <span>PPN ({receiptOrder.ppnRate}%)</span>
                  <span className="font-mono tabular-nums">{formatRp(receiptOrder.ppnAmount)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-[14px] pt-1 border-t border-stone-200">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatRp(receiptOrder.total)}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Bayar ({receiptOrder.paymentMethod})</span>
                <span className="font-mono tabular-nums">
                  {formatRp(receiptOrder.cashReceived)}
                </span>
              </div>
              {receiptOrder.paymentMethod === 'Tunai' && (
                <div className="flex justify-between font-semibold text-emerald-700">
                  <span>Kembalian</span>
                  <span className="font-mono tabular-nums">
                    {formatRp(receiptOrder.changeAmount)}
                  </span>
                </div>
              )}
            </div>
            {(activeMitraSession.receiptFooterNote || printerSettings.footerText) && (
              <p className="text-center font-body text-[11px] text-stone-500 border-t border-dashed border-stone-300 pt-2">
                {activeMitraSession.receiptFooterNote || printerSettings.footerText}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={exportingMitraReceipt}
                onClick={async () => {
                  setExportingMitraReceipt(true);
                  try {
                    await exportReceiptPayloadPng(
                      buildMitraReceiptPayload(receiptOrder),
                      printerSettings
                    );
                    showToast('Struk PNG berhasil disimpan');
                  } finally {
                    setExportingMitraReceipt(false);
                  }
                }}
                className="py-2 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1"
              >
                <span className="material-symbols-outlined text-[15px]">download</span>
                <span>{exportingMitraReceipt ? 'Menyimpan...' : 'Simpan PNG'}</span>
              </button>
              <button
                type="button"
                disabled={printingReceipt}
                onClick={() => void handlePrintMitraOrder(receiptOrder)}
                className="py-2 rounded-full bg-[#981652] text-white font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1"
              >
                <span className="material-symbols-outlined text-[15px]">print</span>
                <span>{printingReceipt ? 'Mencetak...' : 'Cetak Struk'}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setReceiptOrder(null)}
              className="w-full py-2.5 rounded-full bg-stone-900 text-white font-body text-label-lg"
            >
              Tutup Struk
            </button>
          </div>
        </div>
      )}

      <WirelessPrinterSettingsModal
        open={printerModalOpen}
        onClose={() => setPrinterModalOpen(false)}
        onSaved={(next) => setPrinterSettings(next)}
        showToast={showToast}
        defaultBrandName={activeMitraSession.businessName}
        defaultLogoUrl={activeMitraSession.logoUrl || ''}
        defaultAddress={[activeMitraSession.businessAddress, activeMitraSession.businessCity]
          .filter(Boolean)
          .join(', ')}
        defaultPhone={activeMitraSession.phone || ''}
        allowCustomHeader={false}
        headerNote="Logo, nama brand usaha, alamat, dan telepon pada struk Mitra otomatis mengikuti tab Profil & Struk."
      />
    </div>
  );
}
