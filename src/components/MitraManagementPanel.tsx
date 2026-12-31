import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { formatRp, isSafeMediaUrl } from '../data/initialData';
import {
  MitraAccount,
  MitraAccountStatus,
  MitraOrderRecord,
  MitraProduct,
} from '../types/atelier';
import { AtelierImage } from './AtelierImage';
import { compressLogoFileToDataUrl } from '../utils/wirelessPrinter';

type SubTab = 'products' | 'accounts' | 'orders';

const STATUS_BADGE: Record<
  MitraAccountStatus,
  { label: string; className: string; icon: string }
> = {
  pending: {
    label: 'Menunggu Verifikasi',
    className: 'bg-amber-100 text-amber-900 border-amber-300',
    icon: 'hourglass_top',
  },
  approved: {
    label: 'Terverifikasi',
    className: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    icon: 'verified',
  },
  rejected: {
    label: 'Ditolak',
    className: 'bg-rose-100 text-rose-900 border-rose-300',
    icon: 'cancel',
  },
};

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  const arr = new Uint8Array(10);
  crypto.getRandomValues(arr);
  for (let i = 0; i < arr.length; i++) {
    out += chars[arr[i] % chars.length];
  }
  return out;
}

export function MitraManagementPanel() {
  const { adminMitraFetch, showToast } = useAtelier();
  const [subTab, setSubTab] = useState<SubTab>('products');
  const [accounts, setAccounts] = useState<MitraAccount[]>([]);
  const [products, setProducts] = useState<MitraProduct[]>([]);
  const [orders, setOrders] = useState<MitraOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Filters
  const [prodSearch, setProdSearch] = useState('');
  const [prodVendorFilter, setProdVendorFilter] = useState('all');
  const [accFilter, setAccFilter] = useState<'all' | MitraAccountStatus>('all');
  const [accSearch, setAccSearch] = useState('');
  const [orderVendorFilter, setOrderVendorFilter] = useState('all');

  // Product form
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [pMitraId, setPMitraId] = useState('direct-vendor');
  const [pMitraName, setPMitraName] = useState('');
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pCategory, setPCategory] = useState('Fashion & Aksesoris');
  const [pCostPrice, setPCostPrice] = useState('');
  const [pSellPrice, setPSellPrice] = useState('');
  const [pStock, setPStock] = useState('10');
  const [pUnit, setPUnit] = useState('pcs');
  const [pImageUrl, setPImageUrl] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pActive, setPActive] = useState(true);
  const [confirmDeleteProdId, setConfirmDeleteProdId] = useState<string | null>(null);

  // Account form
  const [editingAccId, setEditingAccId] = useState<string | null>(null);
  const [aFullName, setAFullName] = useState('');
  const [aEmail, setAEmail] = useState('');
  const [aPhone, setAPhone] = useState('');
  const [aPersonalAddress, setAPersonalAddress] = useState('');
  const [aBusinessName, setABusinessName] = useState('');
  const [aBusinessCategory, setABusinessCategory] = useState('Fashion & Aksesoris');
  const [aBusinessAddress, setABusinessAddress] = useState('');
  const [aBusinessCity, setABusinessCity] = useState('');
  const [aBusinessDesc, setABusinessDesc] = useState('');
  const [aLogoUrl, setALogoUrl] = useState('');
  const [aReceiptFooterNote, setAReceiptFooterNote] = useState('');
  const [uploadingAccLogo, setUploadingAccLogo] = useState(false);
  const [aBankInfo, setABankInfo] = useState('');
  const [aUsername, setAUsername] = useState('');
  const [aPassword, setAPassword] = useState('');
  const [aStatus, setAStatus] = useState<MitraAccountStatus>('approved');
  const [aActive, setAActive] = useState(true);
  const [aAdminNote, setAAdminNote] = useState('');
  const [showAccPass, setShowAccPass] = useState(false);
  const [confirmDeleteAccId, setConfirmDeleteAccId] = useState<string | null>(null);

  const loadAllData = useCallback(async () => {
    setLoading(true);
    try {
      const [accRes, prodRes, ordRes] = await Promise.all([
        adminMitraFetch('/api/admin/mitra/accounts'),
        adminMitraFetch('/api/admin/mitra/products'),
        adminMitraFetch('/api/admin/mitra/orders'),
      ]);
      if (accRes.ok) {
        const d = (await accRes.json()) as { accounts?: MitraAccount[] };
        setAccounts(Array.isArray(d.accounts) ? d.accounts : []);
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
      showToast('Gagal memuat data Mitra & Vendor');
    } finally {
      setLoading(false);
    }
  }, [adminMitraFetch, showToast]);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);

  const pendingCount = useMemo(
    () => accounts.filter((a) => a.status === 'pending').length,
    [accounts]
  );

  const totalStockModal = useMemo(
    () => products.reduce((sum, p) => sum + p.costPrice * p.stock, 0),
    [products]
  );

  const totalStockSell = useMemo(
    () => products.reduce((sum, p) => sum + p.sellPrice * p.stock, 0),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (prodVendorFilter !== 'all' && p.mitraId !== prodVendorFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.mitraName.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, prodSearch, prodVendorFilter]);

  const filteredAccounts = useMemo(() => {
    const q = accSearch.trim().toLowerCase();
    return accounts.filter((a) => {
      if (accFilter !== 'all' && a.status !== accFilter) return false;
      if (!q) return true;
      return (
        a.businessName.toLowerCase().includes(q) ||
        a.fullName.toLowerCase().includes(q) ||
        a.username.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q)
      );
    });
  }, [accounts, accFilter, accSearch]);

  const filteredOrders = useMemo(() => {
    if (orderVendorFilter === 'all') return orders;
    return orders.filter((o) => o.mitraId === orderVendorFilter);
  }, [orders, orderVendorFilter]);

  const totalMitraRevenue = useMemo(
    () => filteredOrders.reduce((sum, o) => sum + o.total, 0),
    [filteredOrders]
  );

  const previewCost = Math.max(0, Number(pCostPrice) || 0);
  const previewSell = Math.max(0, Number(pSellPrice) || 0);
  const previewMargin = previewSell - previewCost;
  const previewMarginPct =
    previewCost > 0
      ? Math.round((previewMargin / previewCost) * 1000) / 10
      : previewSell > 0
        ? 100
        : 0;

  const resetProductForm = () => {
    setEditingProdId(null);
    setPMitraId('direct-vendor');
    setPMitraName('');
    setPName('');
    setPSku('');
    setPCategory('Fashion & Aksesoris');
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
    setPMitraId(p.mitraId || 'direct-vendor');
    setPMitraName(p.mitraId === 'direct-vendor' ? p.mitraName : '');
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
    setSubTab('products');
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!pName.trim()) {
      showToast('Nama produk vendor wajib diisi');
      return;
    }
    const costPrice = Number(pCostPrice);
    const sellPrice = Number(pSellPrice);
    const stock = Number(pStock);
    if (!Number.isFinite(costPrice) || costPrice < 0 || !Number.isFinite(sellPrice) || sellPrice < 0) {
      showToast('Harga modal & harga jual wajib angka >= 0');
      return;
    }
    if (!Number.isFinite(stock) || stock < 0) {
      showToast('Stok produk wajib angka >= 0');
      return;
    }
    if (pImageUrl.trim() && !isSafeMediaUrl(pImageUrl.trim())) {
      showToast('URL foto produk tidak valid');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        mitraId: pMitraId,
        mitraName: pMitraId === 'direct-vendor' ? pMitraName.trim() || 'Vendor Umum' : undefined,
        name: pName.trim(),
        sku: pSku.trim(),
        category: pCategory.trim() || 'Umum',
        costPrice: Math.round(costPrice),
        sellPrice: Math.round(sellPrice),
        stock: Math.floor(stock),
        unit: pUnit.trim() || 'pcs',
        imageUrl: pImageUrl.trim(),
        description: pDesc.trim(),
        active: pActive,
      };
      const res = await adminMitraFetch(
        editingProdId
          ? `/api/admin/mitra/products/${encodeURIComponent(editingProdId)}`
          : '/api/admin/mitra/products',
        {
          method: editingProdId ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        product?: MitraProduct;
        error?: string;
      };
      if (!res.ok || !data.product) {
        showToast(data.error || 'Gagal menyimpan produk Mitra');
        return;
      }
      setProducts((prev) =>
        editingProdId
          ? prev.map((item) => (item.id === editingProdId ? data.product! : item))
          : [data.product!, ...prev]
      );
      showToast(editingProdId ? 'Produk Mitra berhasil diperbarui' : 'Produk Mitra berhasil ditambahkan');
      resetProductForm();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    const res = await adminMitraFetch(`/api/admin/mitra/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      showToast('Gagal menghapus produk Mitra');
      return;
    }
    setProducts((prev) => prev.filter((p) => p.id !== id));
    setConfirmDeleteProdId(null);
    if (editingProdId === id) resetProductForm();
    showToast('Produk Mitra dihapus');
  };

  const resetAccountForm = () => {
    setEditingAccId(null);
    setAFullName('');
    setAEmail('');
    setAPhone('');
    setAPersonalAddress('');
    setABusinessName('');
    setABusinessCategory('Fashion & Aksesoris');
    setABusinessAddress('');
    setABusinessCity('');
    setABusinessDesc('');
    setALogoUrl('');
    setAReceiptFooterNote('');
    setABankInfo('');
    setAUsername('');
    setAPassword('');
    setAStatus('approved');
    setAActive(true);
    setAAdminNote('');
    setShowAccPass(false);
  };

  const handleEditAccount = (acc: MitraAccount) => {
    setEditingAccId(acc.id);
    setAFullName(acc.fullName);
    setAEmail(acc.email);
    setAPhone(acc.phone);
    setAPersonalAddress(acc.personalAddress || '');
    setABusinessName(acc.businessName);
    setABusinessCategory(acc.businessCategory || 'Fashion & Aksesoris');
    setABusinessAddress(acc.businessAddress || '');
    setABusinessCity(acc.businessCity || '');
    setABusinessDesc(acc.businessDescription || '');
    setALogoUrl(acc.logoUrl || '');
    setAReceiptFooterNote(acc.receiptFooterNote || '');
    setABankInfo(acc.bankInfo || '');
    setAUsername(acc.username);
    setAPassword('');
    setAStatus(acc.status);
    setAActive(acc.active);
    setAAdminNote(acc.adminNote || '');
    setSubTab('accounts');
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!aFullName.trim() || !aBusinessName.trim() || aUsername.trim().length < 4) {
      showToast('Nama lengkap, nama usaha, dan username (min 4 karakter) wajib diisi');
      return;
    }
    if (!editingAccId && aPassword.length < 6) {
      showToast('Password akun Mitra baru minimal 6 karakter');
      return;
    }
    if (editingAccId && aPassword && aPassword.length < 6) {
      showToast('Password baru minimal 6 karakter');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        fullName: aFullName.trim(),
        email: aEmail.trim(),
        phone: aPhone.trim(),
        personalAddress: aPersonalAddress.trim(),
        businessName: aBusinessName.trim(),
        businessCategory: aBusinessCategory.trim() || 'Produk Umum',
        businessAddress: aBusinessAddress.trim(),
        businessCity: aBusinessCity.trim(),
        businessDescription: aBusinessDesc.trim(),
        logoUrl: aLogoUrl.trim(),
        receiptFooterNote: aReceiptFooterNote.trim(),
        bankInfo: aBankInfo.trim(),
        username: aUsername.trim().toLowerCase(),
        ...(editingAccId ? (aPassword ? { newPassword: aPassword } : {}) : { password: aPassword }),
        status: aStatus,
        active: aStatus === 'approved' ? aActive : false,
        adminNote: aAdminNote.trim(),
      };
      const res = await adminMitraFetch(
        editingAccId
          ? `/api/admin/mitra/accounts/${encodeURIComponent(editingAccId)}`
          : '/api/admin/mitra/accounts',
        {
          method: editingAccId ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        account?: MitraAccount;
        mapPinSynced?: boolean;
        error?: string;
      };
      if (!res.ok || !data.account) {
        showToast(data.error || 'Gagal menyimpan akun Mitra');
        return;
      }
      setAccounts((prev) =>
        editingAccId
          ? prev.map((a) => (a.id === editingAccId ? data.account! : a))
          : [data.account!, ...prev]
      );
      if (editingAccId) {
        setProducts((prev) =>
          prev.map((p) =>
            p.mitraId === editingAccId ? { ...p, mitraName: data.account!.businessName } : p
          )
        );
      }
      const baseMsg = editingAccId ? 'Akun Mitra berhasil diperbarui' : 'Akun Mitra baru berhasil dibuat';
      showToast(data.mapPinSynced ? `${baseMsg} & lokasi ditambahkan ke Peta Bunawan` : baseMsg);
      resetAccountForm();
    } finally {
      setSaving(false);
    }
  };

  const handleQuickAccountStatus = async (
    acc: MitraAccount,
    status: MitraAccountStatus,
    active: boolean
  ) => {
    const res = await adminMitraFetch(`/api/admin/mitra/accounts/${encodeURIComponent(acc.id)}`, {
      method: 'PUT',
      body: JSON.stringify({ status, active }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      account?: MitraAccount;
      mapPinSynced?: boolean;
      error?: string;
    };
    if (!res.ok || !data.account) {
      showToast(data.error || 'Gagal memperbarui status akun Mitra');
      return;
    }
    setAccounts((prev) => prev.map((a) => (a.id === acc.id ? data.account! : a)));
    showToast(
      status === 'approved' && active
        ? data.mapPinSynced
          ? `${acc.businessName} diverifikasi & otomatis ditambahkan ke Peta Bunawan`
          : `${acc.businessName} diverifikasi & diaktifkan`
        : status === 'rejected'
          ? `Pendaftaran ${acc.businessName} ditolak`
          : active
            ? data.mapPinSynced
              ? `Akun ${acc.businessName} diaktifkan & tampil kembali di Peta Bunawan`
              : `Akun ${acc.businessName} diaktifkan kembali`
            : `Akun ${acc.businessName} dinonaktifkan`
    );
  };

  const handleDeleteAccount = async (id: string, deleteProducts: boolean) => {
    const res = await adminMitraFetch(
      `/api/admin/mitra/accounts/${encodeURIComponent(id)}?deleteProducts=${deleteProducts ? 'true' : 'false'}`,
      { method: 'DELETE' }
    );
    if (!res.ok) {
      showToast('Gagal menghapus akun Mitra');
      return;
    }
    setAccounts((prev) => prev.filter((a) => a.id !== id));
    if (deleteProducts) {
      setProducts((prev) => prev.filter((p) => p.mitraId !== id));
    }
    setConfirmDeleteAccId(null);
    if (editingAccId === id) resetAccountForm();
    showToast('Akun Mitra dihapus');
  };

  return (
    <section className="flex flex-col gap-4">
      {/* Header & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Mitra &amp; Vendor Penyedia
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Kelola produk vendor (harga modal &amp; harga jual), verifikasi pendaftaran Mitra, dan pantau transaksi Kasir Mitra.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAllData()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:border-light-primary transition-colors"
        >
          <span className={`material-symbols-outlined text-[16px] ${loading ? 'animate-spin' : ''}`}>
            refresh
          </span>
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm">
          <p className="font-body text-label-sm text-light-on-surface-variant">Total Produk Vendor</p>
          <p className="font-mono text-headline-md text-light-on-surface tabular-nums mt-0.5">
            {products.length}
          </p>
          <p className="font-body text-[11px] text-light-on-surface-variant mt-0.5">
            {products.filter((p) => p.active).length} produk aktif
          </p>
        </div>
        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm">
          <p className="font-body text-label-sm text-light-on-surface-variant">Nilai Stok (Harga Modal)</p>
          <p className="font-mono text-title-lg text-light-on-surface tabular-nums mt-0.5">
            {formatRp(totalStockModal)}
          </p>
        </div>
        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 shadow-sm">
          <p className="font-body text-label-sm text-light-on-surface-variant">Potensi Omzet (Harga Jual)</p>
          <p className="font-mono text-title-lg text-emerald-700 tabular-nums mt-0.5">
            {formatRp(totalStockSell)}
          </p>
          <p className="font-body text-[11px] text-emerald-700 mt-0.5">
            Est. Laba: {formatRp(totalStockSell - totalStockModal)}
          </p>
        </div>
        <div
          className={`rounded-xl border p-3.5 shadow-sm ${
            pendingCount > 0
              ? 'bg-amber-50 border-amber-300'
              : 'bg-light-surface-container-lowest border-light-outline-variant/70'
          }`}
        >
          <p className="font-body text-label-sm text-light-on-surface-variant">Menunggu Verifikasi</p>
          <p
            className={`font-mono text-headline-md tabular-nums mt-0.5 ${
              pendingCount > 0 ? 'text-amber-800' : 'text-light-on-surface'
            }`}
          >
            {pendingCount}
          </p>
          <p className="font-body text-[11px] text-light-on-surface-variant mt-0.5">
            Total {accounts.length} akun Mitra
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 p-1 rounded-xl bg-light-surface-container-high w-fit">
        <button
          type="button"
          onClick={() => setSubTab('products')}
          className={`px-3.5 py-2 rounded-lg font-body text-label-sm inline-flex items-center gap-1.5 transition-colors ${
            subTab === 'products'
              ? 'bg-light-primary text-light-on-primary shadow-sm'
              : 'text-light-on-surface-variant hover:text-light-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">inventory</span>
          <span>Produk Mitra ({products.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('accounts')}
          className={`px-3.5 py-2 rounded-lg font-body text-label-sm inline-flex items-center gap-1.5 transition-colors ${
            subTab === 'accounts'
              ? 'bg-light-primary text-light-on-primary shadow-sm'
              : 'text-light-on-surface-variant hover:text-light-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">handshake</span>
          <span>Akun &amp; Verifikasi ({accounts.length})</span>
          {pendingCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
              {pendingCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('orders')}
          className={`px-3.5 py-2 rounded-lg font-body text-label-sm inline-flex items-center gap-1.5 transition-colors ${
            subTab === 'orders'
              ? 'bg-light-primary text-light-on-primary shadow-sm'
              : 'text-light-on-surface-variant hover:text-light-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">point_of_sale</span>
          <span>Transaksi Kasir Mitra ({orders.length})</span>
        </button>
      </div>

      {/* Pending Alert */}
      {pendingCount > 0 && subTab !== 'accounts' && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-amber-950">
            <span className="material-symbols-outlined text-[20px] text-amber-700">
              pending_actions
            </span>
            <p className="font-body text-label-lg">
              Ada <strong>{pendingCount}</strong> pendaftaran Mitra baru menunggu verifikasi &amp; aktivasi Admin.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setAccFilter('pending');
              setSubTab('accounts');
            }}
            className="px-3.5 py-1.5 rounded-full bg-amber-700 text-white font-body text-label-sm hover:bg-amber-800 transition-colors"
          >
            Tinjau Sekarang
          </button>
        </div>
      )}

      {/* ==================== SUB-TAB 1: PRODUK MITRA ==================== */}
      {subTab === 'products' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Form Tambah / Edit Produk Vendor */}
          <form
            onSubmit={handleSaveProduct}
            className="xl:col-span-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/50">
              <h3 className="font-headline text-title-md text-light-on-surface">
                {editingProdId ? 'Edit Produk Vendor' : 'Tambah Produk Mitra / Vendor'}
              </h3>
              {editingProdId && (
                <button
                  type="button"
                  onClick={resetProductForm}
                  className="font-body text-label-sm text-light-primary hover:underline"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-body text-label-sm text-light-on-surface">
                Mitra / Vendor Penyedia
              </label>
              <select
                value={pMitraId}
                onChange={(e) => setPMitraId(e.target.value)}
                className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface"
              >
                <option value="direct-vendor">Vendor Umum / Manual</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.businessName} ({acc.fullName})
                    {acc.status === 'pending' ? ' · Pending' : !acc.active ? ' · Nonaktif' : ''}
                  </option>
                ))}
              </select>
            </div>

            {pMitraId === 'direct-vendor' && (
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">
                  Nama Vendor Penyedia
                </label>
                <input
                  type="text"
                  value={pMitraName}
                  onChange={(e) => setPMitraName(e.target.value)}
                  placeholder="Contoh: PT Tekstil Nusantara"
                  className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
                />
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label className="font-body text-label-sm text-light-on-surface">Nama Produk *</label>
              <input
                type="text"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="Contoh: Silk Scarf Premium"
                className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">SKU</label>
                <input
                  type="text"
                  value={pSku}
                  onChange={(e) => setPSku(e.target.value)}
                  placeholder="Otomatis jika kosong"
                  className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-mono text-body-md"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">Kategori</label>
                <input
                  type="text"
                  value={pCategory}
                  onChange={(e) => setPCategory(e.target.value)}
                  placeholder="Fashion & Aksesoris"
                  className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">
                  Harga Modal (Rp) *
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={pCostPrice}
                  onChange={(e) => setPCostPrice(e.target.value)}
                  placeholder="100000"
                  className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-mono text-body-md tabular-nums"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">
                  Harga Jual (Rp) *
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={pSellPrice}
                  onChange={(e) => setPSellPrice(e.target.value)}
                  placeholder="165000"
                  className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-mono text-body-md tabular-nums"
                />
              </div>
            </div>

            {/* Live Margin Preview */}
            <div
              className={`rounded-lg border px-3 py-2 flex items-center justify-between ${
                previewMargin >= 0
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <span className="font-body text-label-sm">Estimasi Laba / Margin</span>
              <span className="font-mono text-label-lg tabular-nums font-semibold">
                {formatRp(previewMargin)} ({previewMarginPct}%)
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">Stok *</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={pStock}
                  onChange={(e) => setPStock(e.target.value)}
                  className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-mono text-body-md tabular-nums"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">Satuan</label>
                <input
                  type="text"
                  value={pUnit}
                  onChange={(e) => setPUnit(e.target.value)}
                  placeholder="pcs / box / set"
                  className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-body text-label-sm text-light-on-surface">
                URL Foto Produk (Opsional)
              </label>
              <input
                type="url"
                value={pImageUrl}
                onChange={(e) => setPImageUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-body text-label-sm text-light-on-surface">Deskripsi</label>
              <textarea
                rows={2}
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
                placeholder="Keterangan singkat bahan, warna, atau ketentuan vendor..."
                className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
              />
            </div>

            <label className="inline-flex items-center gap-2 font-body text-label-sm text-light-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={pActive}
                onChange={(e) => setPActive(e.target.checked)}
                className="rounded border-light-outline-variant text-light-primary"
              />
              <span>Produk Aktif &amp; Siap Dijual</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">
                {editingProdId ? 'save' : 'add'}
              </span>
              <span>{editingProdId ? 'Simpan Perubahan' : 'Tambahkan Produk'}</span>
            </button>
          </form>

          {/* List Produk Vendor */}
          <div className="xl:col-span-8 flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={prodSearch}
                onChange={(e) => setProdSearch(e.target.value)}
                placeholder="Cari nama produk, SKU, vendor..."
                className="flex-1 min-w-[200px] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md"
              />
              <select
                value={prodVendorFilter}
                onChange={(e) => setProdVendorFilter(e.target.value)}
                className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md"
              >
                <option value="all">Semua Vendor</option>
                <option value="direct-vendor">Vendor Umum</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.businessName}
                  </option>
                ))}
              </select>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-light-outline-variant bg-light-surface-container-low p-8 text-center">
                <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant/60">
                  inventory_2
                </span>
                <p className="font-body text-body-md text-light-on-surface-variant mt-2">
                  Belum ada produk Mitra Vendor yang sesuai filter.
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
                      <div className="w-16 h-16 rounded-lg bg-light-surface-container-high overflow-hidden shrink-0 flex items-center justify-center">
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
                          <h4 className="font-headline text-title-md text-light-on-surface truncate">
                            {p.name}
                          </h4>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-body border shrink-0 ${
                              p.active
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-stone-100 text-stone-600 border-stone-300'
                            }`}
                          >
                            {p.active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>
                        <p className="font-body text-label-sm text-light-primary truncate">
                          {p.mitraName}
                        </p>
                        <p className="font-mono text-[11px] text-light-on-surface-variant">
                          SKU: {p.sku} · {p.category}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-light-surface-container-low p-2.5 text-center">
                      <div>
                        <p className="font-body text-[10px] text-light-on-surface-variant">Modal</p>
                        <p className="font-mono text-label-sm text-light-on-surface tabular-nums">
                          {formatRp(p.costPrice)}
                        </p>
                      </div>
                      <div>
                        <p className="font-body text-[10px] text-light-on-surface-variant">Jual</p>
                        <p className="font-mono text-label-sm text-light-primary tabular-nums font-semibold">
                          {formatRp(p.sellPrice)}
                        </p>
                      </div>
                      <div>
                        <p className="font-body text-[10px] text-light-on-surface-variant">Laba</p>
                        <p
                          className={`font-mono text-label-sm tabular-nums font-semibold ${
                            p.marginAmount >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {p.marginPercent}%
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-light-outline-variant/40">
                      <span className="font-body text-label-sm text-light-on-surface-variant">
                        Stok: <strong className="font-mono text-light-on-surface">{p.stock}</strong> {p.unit}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEditProduct(p)}
                          className="px-2.5 py-1 rounded-full bg-light-surface-container-high hover:bg-light-primary hover:text-light-on-primary font-body text-label-sm transition-colors"
                        >
                          Edit
                        </button>
                        {confirmDeleteProdId === p.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteProduct(p.id)}
                              className="px-2.5 py-1 rounded-full bg-rose-600 text-white font-body text-label-sm"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProdId(null)}
                              className="px-2 py-1 rounded-full bg-light-surface-container-high font-body text-label-sm"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProdId(p.id)}
                            className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 hover:bg-rose-100 font-body text-label-sm"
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

      {/* ==================== SUB-TAB 2: AKUN & VERIFIKASI MITRA ==================== */}
      {subTab === 'accounts' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Form Tambah / Edit Akun Mitra */}
          <form
            onSubmit={handleSaveAccount}
            className="xl:col-span-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/50">
              <h3 className="font-headline text-title-md text-light-on-surface">
                {editingAccId ? 'Edit Akun Mitra' : 'Tambah Akun Mitra'}
              </h3>
              {editingAccId && (
                <button
                  type="button"
                  onClick={resetAccountForm}
                  className="font-body text-label-sm text-light-primary hover:underline"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <p className="font-body text-[11px] font-semibold uppercase tracking-wide text-light-primary">
              Data Pribadi
            </p>
            <input
              type="text"
              required
              value={aFullName}
              onChange={(e) => setAFullName(e.target.value)}
              placeholder="Nama Lengkap Pemilik *"
              className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="email"
                value={aEmail}
                onChange={(e) => setAEmail(e.target.value)}
                placeholder="Email"
                className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
              />
              <input
                type="tel"
                value={aPhone}
                onChange={(e) => setAPhone(e.target.value)}
                placeholder="No. WhatsApp"
                className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
              />
            </div>
            <input
              type="text"
              value={aPersonalAddress}
              onChange={(e) => setAPersonalAddress(e.target.value)}
              placeholder="Alamat Domisili"
              className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
            />

            <p className="font-body text-[11px] font-semibold uppercase tracking-wide text-light-primary pt-1">
              Data Usaha
            </p>
            <input
              type="text"
              required
              value={aBusinessName}
              onChange={(e) => setABusinessName(e.target.value)}
              placeholder="Nama Usaha / Brand *"
              className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={aBusinessCategory}
                onChange={(e) => setABusinessCategory(e.target.value)}
                placeholder="Kategori Produk"
                className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
              />
              <input
                type="text"
                value={aBusinessCity}
                onChange={(e) => setABusinessCity(e.target.value)}
                placeholder="Kota Usaha"
                className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
              />
            </div>
            <input
              type="text"
              value={aBusinessAddress}
              onChange={(e) => setABusinessAddress(e.target.value)}
              placeholder="Alamat Usaha"
              className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
            />
            <input
              type="text"
              value={aBankInfo}
              onChange={(e) => setABankInfo(e.target.value)}
              placeholder="Info Rekening (Bank / No / Nama)"
              className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
            />
            <textarea
              rows={2}
              value={aBusinessDesc}
              onChange={(e) => setABusinessDesc(e.target.value)}
              placeholder="Deskripsi singkat usaha..."
              className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
            />
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-2.5 flex flex-col gap-2">
              <p className="font-body text-[11px] font-semibold text-light-on-surface">
                Logo Profil &amp; Footer Struk Belanja
              </p>
              <div className="flex items-center gap-2.5">
                {aLogoUrl ? (
                  <img
                    src={aLogoUrl}
                    alt="Logo Mitra"
                    className="w-12 h-12 rounded-lg object-contain bg-white border border-light-outline-variant p-0.5 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-light-surface-container-high border border-dashed border-light-outline-variant flex items-center justify-center text-light-on-surface-variant shrink-0">
                    <span className="material-symbols-outlined text-[20px]">storefront</span>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <label className="cursor-pointer px-2.5 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary font-body text-[11px] font-semibold inline-flex items-center gap-1">
                    <span className="material-symbols-outlined text-[15px]">upload</span>
                    <span>{uploadingAccLogo ? 'Memproses...' : 'Upload Logo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setUploadingAccLogo(true);
                        try {
                          const dataUrl = await compressLogoFileToDataUrl(file, 480);
                          setALogoUrl(dataUrl);
                          showToast('Logo usaha berhasil dimuat');
                        } catch (err: unknown) {
                          showToast(err instanceof Error ? err.message : 'Gagal membaca logo');
                        } finally {
                          setUploadingAccLogo(false);
                        }
                      }}
                    />
                  </label>
                  {aLogoUrl && (
                    <button
                      type="button"
                      onClick={() => setALogoUrl('')}
                      className="px-2 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-body text-[11px]"
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </div>
              <input
                type="text"
                value={aReceiptFooterNote}
                onChange={(e) => setAReceiptFooterNote(e.target.value)}
                placeholder="Catatan footer struk belanja (opsional)"
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-xs"
              />
            </div>

            <p className="font-body text-[11px] font-semibold uppercase tracking-wide text-light-primary pt-1">
              Kredensial Login Panel Mitra
            </p>
            <input
              type="text"
              required
              value={aUsername}
              onChange={(e) => setAUsername(e.target.value)}
              placeholder="Username login (min 4 karakter) *"
              className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-mono text-body-md"
            />
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <input
                  type={showAccPass ? 'text' : 'password'}
                  required={!editingAccId}
                  value={aPassword}
                  onChange={(e) => setAPassword(e.target.value)}
                  placeholder={editingAccId ? 'Password baru (kosongkan jika tetap)' : 'Password (min 6 karakter) *'}
                  className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant pl-3 pr-9 py-2 font-body text-body-md"
                />
                <button
                  type="button"
                  onClick={() => setShowAccPass((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-light-on-surface-variant"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {showAccPass ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAPassword(generateTempPassword());
                  setShowAccPass(true);
                }}
                className="px-2.5 py-2 rounded-md bg-light-surface-container-high border border-light-outline-variant font-body text-label-sm whitespace-nowrap"
              >
                Acak
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 items-center">
              <select
                value={aStatus}
                onChange={(e) => {
                  const next = e.target.value as MitraAccountStatus;
                  setAStatus(next);
                  if (next !== 'approved') setAActive(false);
                }}
                className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
              >
                <option value="pending">Pending</option>
                <option value="approved">Disetujui</option>
                <option value="rejected">Ditolak</option>
              </select>
              <label className="inline-flex items-center gap-2 font-body text-label-sm text-light-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  disabled={aStatus !== 'approved'}
                  checked={aStatus === 'approved' && aActive}
                  onChange={(e) => setAActive(e.target.checked)}
                />
                <span>Akun Aktif</span>
              </label>
            </div>

            <input
              type="text"
              value={aAdminNote}
              onChange={(e) => setAAdminNote(e.target.value)}
              placeholder="Catatan Admin (opsional)"
              className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md"
            />

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">
                {editingAccId ? 'save' : 'person_add'}
              </span>
              <span>{editingAccId ? 'Simpan Perubahan Akun' : 'Buat Akun Mitra'}</span>
            </button>
          </form>

          {/* List Akun & Verifikasi Mitra */}
          <div className="xl:col-span-8 flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={accSearch}
                onChange={(e) => setAccSearch(e.target.value)}
                placeholder="Cari usaha, nama pemilik, username, email..."
                className="flex-1 min-w-[200px] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md"
              />
              <select
                value={accFilter}
                onChange={(e) => setAccFilter(e.target.value as 'all' | MitraAccountStatus)}
                className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md"
              >
                <option value="all">Semua Status</option>
                <option value="pending">Menunggu Verifikasi</option>
                <option value="approved">Terverifikasi</option>
                <option value="rejected">Ditolak</option>
              </select>
            </div>

            {filteredAccounts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-light-outline-variant bg-light-surface-container-low p-8 text-center">
                <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant/60">
                  handshake
                </span>
                <p className="font-body text-body-md text-light-on-surface-variant mt-2">
                  Belum ada akun Mitra yang sesuai filter.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {filteredAccounts.map((acc) => {
                  const badge = STATUS_BADGE[acc.status];
                  const prodCount = products.filter((p) => p.mitraId === acc.id).length;
                  return (
                    <article
                      key={acc.id}
                      className={`rounded-xl bg-light-surface-container-lowest border p-4 shadow-sm flex flex-col gap-3 ${
                        acc.status === 'pending'
                          ? 'border-amber-300 ring-1 ring-amber-200'
                          : 'border-light-outline-variant/70'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {acc.logoUrl ? (
                            <img
                              src={acc.logoUrl}
                              alt={`Logo ${acc.businessName}`}
                              className="w-11 h-11 rounded-lg object-contain bg-white border border-light-outline-variant p-0.5 shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-lg bg-light-surface-container-high border border-light-outline-variant/70 flex items-center justify-center text-light-on-surface-variant shrink-0">
                              <span className="material-symbols-outlined text-[20px]">storefront</span>
                            </div>
                          )}
                          <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-headline text-title-md text-light-on-surface">
                              {acc.businessName}
                            </h4>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-body border ${badge.className}`}
                            >
                              <span className="material-symbols-outlined text-[13px]">
                                {badge.icon}
                              </span>
                              <span>{badge.label}</span>
                            </span>
                            {acc.status === 'approved' && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-body border ${
                                  acc.active
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-stone-100 text-stone-700 border-stone-300'
                                }`}
                              >
                                {acc.active ? 'Aktif' : 'Nonaktif'}
                              </span>
                            )}
                          </div>
                          <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                            {acc.fullName} · @{acc.username} · {acc.businessCategory}
                          </p>
                          </div>
                        </div>
                        <span className="font-body text-[11px] text-light-on-surface-variant">
                          {prodCount} produk · Daftar {acc.createdAt}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 rounded-lg bg-light-surface-container-low p-3 font-body text-label-sm text-light-on-surface-variant">
                        <div>
                          <p>
                            <strong className="text-light-on-surface">Email:</strong> {acc.email}
                          </p>
                          <p>
                            <strong className="text-light-on-surface">WA/HP:</strong> {acc.phone || '-'}
                          </p>
                          <p>
                            <strong className="text-light-on-surface">Alamat Pribadi:</strong>{' '}
                            {acc.personalAddress || '-'}
                          </p>
                        </div>
                        <div>
                          <p>
                            <strong className="text-light-on-surface">Kota/Alamat Usaha:</strong>{' '}
                            {[acc.businessCity, acc.businessAddress].filter(Boolean).join(' · ') || '-'}
                          </p>
                          <p>
                            <strong className="text-light-on-surface">Rekening:</strong>{' '}
                            {acc.bankInfo || '-'}
                          </p>
                          {acc.businessDescription && (
                            <p className="line-clamp-2">
                              <strong className="text-light-on-surface">Usaha:</strong>{' '}
                              {acc.businessDescription}
                            </p>
                          )}
                        </div>
                      </div>

                      {acc.adminNote && (
                        <p className="font-body text-label-sm text-light-primary bg-champagne-cream/35 px-3 py-1.5 rounded-lg">
                          Catatan Admin: {acc.adminNote}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-light-outline-variant/40">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {acc.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleQuickAccountStatus(acc, 'approved', true)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-700 text-white font-body text-label-sm hover:bg-emerald-800"
                              >
                                <span className="material-symbols-outlined text-[15px]">
                                  check_circle
                                </span>
                                <span>Setujui &amp; Aktifkan</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleQuickAccountStatus(acc, 'rejected', false)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-600 text-white font-body text-label-sm hover:bg-rose-700"
                              >
                                <span className="material-symbols-outlined text-[15px]">cancel</span>
                                <span>Tolak</span>
                              </button>
                            </>
                          )}
                          {acc.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleQuickAccountStatus(acc, 'approved', !acc.active)
                              }
                              className={`px-3 py-1.5 rounded-full font-body text-label-sm border ${
                                acc.active
                                  ? 'bg-amber-50 text-amber-900 border-amber-300'
                                  : 'bg-emerald-50 text-emerald-900 border-emerald-300'
                              }`}
                            >
                              {acc.active ? 'Nonaktifkan Akun' : 'Aktifkan Akun'}
                            </button>
                          )}
                          {acc.status === 'rejected' && (
                            <button
                              type="button"
                              onClick={() => void handleQuickAccountStatus(acc, 'approved', true)}
                              className="px-3 py-1.5 rounded-full bg-emerald-700 text-white font-body text-label-sm"
                            >
                              Setujui &amp; Aktifkan
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEditAccount(acc)}
                            className="px-2.5 py-1 rounded-full bg-light-surface-container-high hover:bg-light-primary hover:text-light-on-primary font-body text-label-sm transition-colors"
                          >
                            Edit / Reset Password
                          </button>
                          {confirmDeleteAccId === acc.id ? (
                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteAccount(acc.id, true)}
                                className="px-2.5 py-1 rounded-full bg-rose-600 text-white font-body text-label-sm"
                              >
                                Hapus + Produk
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteAccount(acc.id, false)}
                                className="px-2.5 py-1 rounded-full bg-amber-600 text-white font-body text-label-sm"
                              >
                                Hapus Akun Saja
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAccId(null)}
                                className="px-2 py-1 rounded-full bg-light-surface-container-high font-body text-label-sm"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAccId(acc.id)}
                              className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 hover:bg-rose-100 font-body text-label-sm"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB 3: RIWAYAT KASIR MITRA ==================== */}
      {subTab === 'orders' && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={orderVendorFilter}
              onChange={(e) => setOrderVendorFilter(e.target.value)}
              className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md"
            >
              <option value="all">Semua Mitra</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.businessName}
                </option>
              ))}
            </select>
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2 font-body text-label-sm text-emerald-900">
              Total Omzet Kasir Mitra:{' '}
              <strong className="font-mono tabular-nums">{formatRp(totalMitraRevenue)}</strong> (
              {filteredOrders.length} transaksi)
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-light-outline-variant bg-light-surface-container-low p-8 text-center">
              <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant/60">
                receipt_long
              </span>
              <p className="font-body text-body-md text-light-on-surface-variant mt-2">
                Belum ada transaksi Kasir Mitra yang tercatat.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredOrders.map((ord) => (
                <article
                  key={ord.id}
                  className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-label-lg text-light-primary">{ord.id}</p>
                      <p className="font-body text-label-sm text-light-on-surface-variant">
                        {ord.mitraName} · {ord.customerName}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-light-surface-container-high font-body text-[11px]">
                      {ord.paymentMethod}
                    </span>
                  </div>
                  <div className="rounded-lg bg-light-surface-container-low p-2.5 flex flex-col gap-1 font-body text-[12px]">
                    {ord.items.map((it) => (
                      <div key={`${ord.id}-${it.productId}`} className="flex justify-between gap-2">
                        <span className="truncate">
                          {it.name} × {it.qty}
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {formatRp(it.lineTotal)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-body pt-1 border-t border-light-outline-variant/40">
                    <span className="text-light-on-surface-variant">
                      {ord.createdAt}
                      {ord.ppnEnabled ? ` · PPN ${ord.ppnRate}%` : ''}
                    </span>
                    <span className="font-mono text-label-lg text-emerald-700 font-semibold tabular-nums">
                      {formatRp(ord.total)}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
