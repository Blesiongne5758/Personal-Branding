import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { MitraSalesReportView } from '../components/MitraSalesReportView';
import { useAtelier } from '../context/AtelierContext';
import { formatRp, isSafeMediaUrl } from '../data/initialData';
import { MitraOrderRecord, MitraProduct } from '../types/atelier';

type MitraTab = 'products' | 'kasir' | 'report';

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
    loginMitra,
    logoutMitra,
    mitraApiFetch,
    showToast,
  } = useAtelier();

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
  const [loadingData, setLoadingData] = useState(false);
  const [saving, setSaving] = useState(false);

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

  const loadPanelData = useCallback(async () => {
    if (!isMitraAuthed) return;
    setLoadingData(true);
    try {
      const [prodRes, ordRes] = await Promise.all([
        mitraApiFetch('/api/mitra/products'),
        mitraApiFetch('/api/mitra/orders'),
      ]);
      if (prodRes.status === 401 || ordRes.status === 401) {
        logoutMitra();
        setLoginError('Sesi Mitra Anda telah berakhir. Silakan login ulang.');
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
    } catch {
      showToast('Gagal memuat data Panel Mitra');
    } finally {
      setLoadingData(false);
    }
  }, [isMitraAuthed, logoutMitra, mitraApiFetch, showToast]);

  useEffect(() => {
    if (isMitraAuthed) {
      void loadPanelData();
    }
  }, [isMitraAuthed, loadPanelData]);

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
      showToast(`Selamat datang, ${res.mitra?.businessName || 'Mitra'}`);
    } finally {
      setLoggingIn(false);
    }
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
                <p>• Khusus akun Mitra yang sudah diverifikasi &amp; diaktifkan Admin</p>
                <p>• Data produk &amp; transaksi terpisah privat untuk usaha Anda</p>
              </div>
            </section>

            <form
              onSubmit={handleLogin}
              className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-6 shadow-sm flex flex-col justify-center gap-4"
            >
              <div>
                <h3 className="font-headline text-title-lg text-light-on-surface">
                  Masuk Akun Mitra
                </h3>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Gunakan username atau email yang telah disetujui Admin.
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
                  placeholder="username / email mitra"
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
                    placeholder="Masukkan password Mitra"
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
            <div className="w-10 h-10 rounded-xl bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]">storefront</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-headline text-title-lg text-light-on-surface truncate">
                  {activeMitraSession.businessName}
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 font-body text-[10px]">
                  <span className="material-symbols-outlined text-[12px]">verified</span>
                  <span>Mitra Aktif</span>
                </span>
              </div>
              <p className="font-body text-[12px] text-light-on-surface-variant truncate">
                {activeMitraSession.fullName} · @{activeMitraSession.username}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
                setCart([]);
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
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm">
            <p className="font-body text-label-sm text-light-on-surface-variant">Produk Saya</p>
            <p className="font-mono text-headline-md tabular-nums mt-0.5">{products.length}</p>
          </div>
          <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm">
            <p className="font-body text-label-sm text-light-on-surface-variant">Nilai Stok (Jual)</p>
            <p className="font-mono text-title-lg text-light-primary tabular-nums mt-0.5">
              {formatRp(totalStockValue)}
            </p>
          </div>
          <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm">
            <p className="font-body text-label-sm text-light-on-surface-variant">Total Transaksi</p>
            <p className="font-mono text-headline-md tabular-nums mt-0.5">{orders.length}</p>
          </div>
          <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm">
            <p className="font-body text-label-sm text-light-on-surface-variant">Omzet Kasir</p>
            <p className="font-mono text-title-lg text-emerald-700 tabular-nums mt-0.5">
              {formatRp(totalSalesRevenue)}
            </p>
          </div>
        </div>

        {/* Main Workspace Tabs: Manajemen Produk & Kasir */}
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
        </div>

        {/* ==================== TAB 1: MANAJEMEN PRODUK ==================== */}
        {activeTab === 'products' && (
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
        {activeTab === 'report' && (
          <MitraSalesReportView
            orders={orders}
            businessName={activeMitraSession.businessName}
            onSelectReceipt={(ord) => setReceiptOrder(ord)}
          />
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
            <div className="text-center border-b border-dashed border-stone-300 pb-3">
              <h3 className="font-headline text-title-lg">{receiptOrder.mitraName}</h3>
              <p className="font-body text-[11px] text-stone-500">
                Mitra Resmi Bunawan Atelier
              </p>
              <p className="font-mono text-[11px] text-stone-600 mt-1">
                {receiptOrder.id} · {receiptOrder.createdAt}
              </p>
            </div>
            <div className="text-[12px] font-body flex flex-col gap-1 border-b border-dashed border-stone-300 pb-3">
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
            <button
              type="button"
              onClick={() => setReceiptOrder(null)}
              className="w-full mt-1 py-2.5 rounded-full bg-stone-900 text-white font-body text-label-lg"
            >
              Tutup Struk
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
