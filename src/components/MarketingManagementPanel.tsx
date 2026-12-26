import React, { useMemo, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { formatRp } from '../data/initialData';
import { DiscountVoucher, VoucherDiscountType, VoucherKind } from '../types/atelier';

const KIND_META: Record<VoucherKind, { label: string; icon: string; badgeClass: string }> = {
  promo: {
    label: 'Kode Promo',
    icon: 'campaign',
    badgeClass: 'bg-light-primary/15 text-light-primary',
  },
  voucher: {
    label: 'Kode Voucher',
    icon: 'confirmation_number',
    badgeClass: 'bg-champagne-cream text-on-champagne-cream',
  },
  diskon: {
    label: 'Diskon',
    icon: 'percent',
    badgeClass: 'bg-emerald-100 text-emerald-800',
  },
};

export function MarketingManagementPanel() {
  const {
    discountVouchers,
    branches,
    addDiscountVoucher,
    updateDiscountVoucher,
    toggleDiscountVoucher,
    deleteDiscountVoucher,
    showToast,
  } = useAtelier();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [filterKind, setFilterKind] = useState<'all' | VoucherKind>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [kind, setKind] = useState<VoucherKind>('promo');
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<VoucherDiscountType>('percent');
  const [discountValue, setDiscountValue] = useState('15');
  const [minSubtotal, setMinSubtotal] = useState('0');
  const [maxDiscount, setMaxDiscount] = useState('0');
  const [expiresAt, setExpiresAt] = useState('');
  const [description, setDescription] = useState('');
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([]);
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setKind('promo');
    setCode('');
    setTitle('');
    setDiscountType('percent');
    setDiscountValue('15');
    setMinSubtotal('0');
    setMaxDiscount('0');
    setExpiresAt('');
    setDescription('');
    setSelectedBranchIds([]);
    setActive(true);
    setFormError(null);
  };

  const startEdit = (item: DiscountVoucher) => {
    setEditingId(item.id);
    setKind(item.kind || 'voucher');
    setCode(item.code);
    setTitle(item.title);
    setDiscountType(item.discountType);
    setDiscountValue(String(item.discountValue));
    setMinSubtotal(String(item.minSubtotal || 0));
    setMaxDiscount(String(item.maxDiscount || 0));
    setExpiresAt(item.expiresAt || '');
    setDescription(item.description || '');
    setSelectedBranchIds(item.branchIds || []);
    setActive(item.active);
    setFormError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleBranchScope = (branchId: string) => {
    setSelectedBranchIds((prev) =>
      prev.includes(branchId) ? prev.filter((id) => id !== branchId) : [...prev, branchId]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '');
    const numericVal = Number(discountValue) || 0;
    if (!cleanCode) {
      setFormError('Masukkan kode promo, diskon, atau voucher terlebih dahulu.');
      return;
    }
    if (numericVal <= 0) {
      setFormError('Nilai potongan harus lebih dari 0.');
      return;
    }
    if (discountType === 'percent' && numericVal > 100) {
      setFormError('Diskon persentase maksimal 100%.');
      return;
    }
    setFormError(null);

    const payload = {
      code: cleanCode,
      title: title.trim() || `${KIND_META[kind].label} ${cleanCode}`,
      kind,
      discountType,
      discountValue: numericVal,
      minSubtotal: Math.max(0, Number(minSubtotal) || 0),
      maxDiscount: Math.max(0, Number(maxDiscount) || 0),
      branchIds: selectedBranchIds.length > 0 ? selectedBranchIds : undefined,
      expiresAt: expiresAt.trim() || 'Berlaku Selama Promo',
      description: description.trim() || undefined,
      active,
    };

    if (editingId) {
      updateDiscountVoucher(editingId, payload);
    } else {
      addDiscountVoucher(payload);
    }
    resetForm();
  };

  const counts = useMemo(() => {
    const c = { all: discountVouchers.length, promo: 0, voucher: 0, diskon: 0, active: 0 };
    discountVouchers.forEach((v) => {
      const k = v.kind || 'voucher';
      c[k] += 1;
      if (v.active) c.active += 1;
    });
    return c;
  }, [discountVouchers]);

  const filteredItems = useMemo(() => {
    if (filterKind === 'all') return discountVouchers;
    return discountVouchers.filter((v) => (v.kind || 'voucher') === filterKind);
  }, [discountVouchers, filterKind]);

  return (
    <div className="flex flex-col gap-4">
      {/* Header Summary */}
      <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
              campaign
            </span>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Manajemen Marketing — Promo, Diskon &amp; Voucher
            </h2>
          </div>
          <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
            Semua kode promo, diskon, dan voucher aktif otomatis tersinkron ke Halaman Kasir &amp; Keranjang pelanggan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm font-semibold tabular-nums">
            {counts.active} Aktif
          </span>
          <span className="px-3 py-1 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-label-sm tabular-nums">
            {counts.all} Total Program
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Form Tambah / Edit */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-3.5 sm:p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-body text-title-md text-light-on-surface inline-flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                {editingId ? 'edit_note' : 'add_circle'}
              </span>
              <span>{editingId ? 'Edit Promo / Voucher' : 'Buat Promo, Diskon / Voucher Baru'}</span>
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-2.5 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm"
              >
                Batal Edit
              </button>
            )}
          </div>

          {/* Jenis Program Marketing */}
          <div className="flex flex-col gap-1">
            <span className="font-body text-label-sm text-light-on-surface-variant">
              Jenis Program Marketing
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['promo', 'diskon', 'voucher'] as const).map((k) => {
                const selected = kind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKind(k)}
                    className={`min-h-[38px] px-2 py-1.5 rounded-lg border font-body text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                      selected
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:border-light-primary'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      {KIND_META[k].icon}
                    </span>
                    <span>{KIND_META[k].label.replace('Kode ', '')}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <label className="font-body text-label-sm text-light-on-surface-variant">
                Kode Unik
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Mis. PROMO20 / VIP50K"
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface uppercase focus:border-light-primary focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-body text-label-sm text-light-on-surface-variant">
                Tipe Potongan
              </label>
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as VoucherDiscountType)}
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
              >
                <option value="percent">Persentase (%)</option>
                <option value="fixed">Nominal Tetap (Rp)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className="font-body text-label-sm text-light-on-surface-variant">
              Judul Kampanye / Promo
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Mis. Diskon Akhir Tahun Butik"
              className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="flex flex-col gap-1">
              <label className="font-body text-[11px] text-light-on-surface-variant">
                {discountType === 'percent' ? 'Diskon (%)' : 'Potongan (Rp)'}
              </label>
              <input
                type="number"
                min={1}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-body text-[11px] text-light-on-surface-variant">
                Min. Belanja (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={minSubtotal}
                onChange={(e) => setMinSubtotal(e.target.value)}
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-body text-[11px] text-light-on-surface-variant">
                Maks. Diskon (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={maxDiscount}
                onChange={(e) => setMaxDiscount(e.target.value)}
                placeholder="0 = bebas"
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <label className="font-body text-label-sm text-light-on-surface-variant">
                Masa Berlaku
              </label>
              <input
                type="text"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                placeholder="Mis. s/d 31 Des 2026"
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
              />
            </div>
            <div className="flex items-end">
              <label className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 flex items-center justify-between cursor-pointer">
                <span className="font-body text-label-sm text-light-on-surface">Status Aktif</span>
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                />
              </label>
            </div>
          </div>

          {branches.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Berlaku di Cabang
                </span>
                <span className="font-body text-[10px] text-light-on-surface-variant">
                  {selectedBranchIds.length === 0
                    ? 'Semua cabang'
                    : `${selectedBranchIds.length} cabang dipilih`}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedBranchIds([])}
                  className={`px-2.5 py-1 rounded-full font-body text-[11px] font-medium border transition-colors ${
                    selectedBranchIds.length === 0
                      ? 'bg-light-primary text-light-on-primary border-light-primary'
                      : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant'
                  }`}
                >
                  Semua Cabang
                </button>
                {branches.map((b) => {
                  const isSel = selectedBranchIds.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => toggleBranchScope(b.id)}
                      className={`px-2.5 py-1 rounded-full font-body text-[11px] font-medium border transition-colors ${
                        isSel
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:border-light-primary'
                      }`}
                    >
                      {b.name} ({b.code})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label className="font-body text-label-sm text-light-on-surface-variant">
              Syarat &amp; Catatan (Opsional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mis. Berlaku untuk pembelian tunai maupun non tunai di kasir..."
              className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          {formError && (
            <p className="rounded-md bg-light-error-container text-light-on-error-container px-2.5 py-1.5 font-body text-label-sm">
              {formError}
            </p>
          )}

          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg font-semibold hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {editingId ? 'save' : 'add_card'}
            </span>
            <span>{editingId ? 'Simpan Perubahan' : `Simpan ${KIND_META[kind].label}`}</span>
          </button>
        </form>

        {/* Daftar Kode Promo, Diskon & Voucher */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: `Semua (${counts.all})` },
                  { id: 'promo', label: `Promo (${counts.promo})` },
                  { id: 'diskon', label: `Diskon (${counts.diskon})` },
                  { id: 'voucher', label: `Voucher (${counts.voucher})` },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFilterKind(chip.id)}
                  className={`px-3 py-1 rounded-full font-body text-label-sm font-medium border transition-colors ${
                    filterKind === chip.id
                      ? 'bg-light-primary text-light-on-primary border-light-primary'
                      : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:border-light-primary'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="rounded-xl bg-light-surface-container-lowest border border-dashed border-light-outline-variant p-8 text-center flex flex-col items-center gap-2">
              <span className="material-symbols-outlined text-[32px] text-light-on-surface-variant" aria-hidden="true">
                local_offer
              </span>
              <p className="font-body text-body-md text-light-on-surface">
                Belum ada kode promo, diskon, atau voucher pada kategori ini.
              </p>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Tambahkan program di formulir samping agar langsung tersedia di halaman kasir.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {filteredItems.map((item) => {
                const k = item.kind || 'voucher';
                const meta = KIND_META[k];
                const branchLabels =
                  item.branchIds && item.branchIds.length > 0
                    ? item.branchIds
                        .map((id) => branches.find((b) => b.id === id)?.code || id)
                        .join(', ')
                    : 'Semua Cabang';

                return (
                  <article
                    key={item.id}
                    className={`rounded-xl border p-3 flex flex-col gap-2 bg-light-surface-container-lowest transition-colors ${
                      item.active
                        ? 'border-light-outline-variant/80'
                        : 'border-light-outline-variant/40 opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold inline-flex items-center gap-0.5 ${meta.badgeClass}`}
                          >
                            <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                              {meta.icon}
                            </span>
                            {meta.label}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              item.active
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-neutral-200 text-neutral-700'
                            }`}
                          >
                            {item.active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 mt-1.5">
                          <span className="font-mono text-sm font-bold text-light-primary tracking-wide">
                            {item.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(item.code).catch(() => {});
                              showToast(`Kode ${item.code} disalin`);
                            }}
                            aria-label={`Salin kode ${item.code}`}
                            className="text-light-on-surface-variant hover:text-light-primary"
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              content_copy
                            </span>
                          </button>
                        </div>
                        <p className="font-body text-label-lg font-semibold text-light-on-surface truncate">
                          {item.title}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-headline text-lg font-bold text-light-primary tabular-nums leading-tight">
                          {item.discountType === 'percent'
                            ? `-${item.discountValue}%`
                            : `-${formatRp(item.discountValue)}`}
                        </p>
                        {(item.maxDiscount || 0) > 0 && item.discountType === 'percent' && (
                          <p className="font-body text-[10px] text-light-on-surface-variant tabular-nums">
                            Maks. {formatRp(item.maxDiscount || 0)}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="text-[11px] text-light-on-surface-variant flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-light-outline-variant/40 pt-2">
                      <span>
                        {item.minSubtotal > 0
                          ? `Min. ${formatRp(item.minSubtotal)}`
                          : 'Tanpa min. belanja'}
                      </span>
                      <span>· {item.expiresAt || 'Tanpa batas'}</span>
                      <span>· {branchLabels}</span>
                    </div>

                    {item.description && (
                      <p className="font-body text-[11px] text-light-on-surface-variant line-clamp-2 italic">
                        {item.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => toggleDiscountVoucher(item.id)}
                        className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-[11px] hover:opacity-90"
                      >
                        {item.active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-[11px] hover:opacity-90"
                      >
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          edit
                        </span>
                        <span>Edit</span>
                      </button>
                      {confirmDeleteId === item.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteDiscountVoucher(item.id);
                              setConfirmDeleteId(null);
                              if (editingId === item.id) resetForm();
                            }}
                            className="px-2.5 py-1 rounded-full bg-light-error text-light-on-error font-body text-[11px]"
                          >
                            Yakin Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-[11px]"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Hapus ${item.code}`}
                          className="p-1.5 rounded-full bg-light-error-container text-light-on-error-container hover:opacity-90"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
