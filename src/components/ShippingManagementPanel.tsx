import React, { useEffect, useMemo, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { formatRp, isSafeHttpUrl } from '../data/initialData';
import {
  OrderRecord,
  OrderShippingStatus,
  ShippingCourier,
  ShippingCourierCategory,
} from '../types/atelier';

const CATEGORY_META: Record<
  ShippingCourierCategory,
  { label: string; icon: string; badgeCls: string }
> = {
  ekspedisi: {
    label: 'Ekspedisi',
    icon: 'local_shipping',
    badgeCls: 'bg-light-primary/10 text-light-primary border-light-primary/25',
  },
  instan: {
    label: 'Instan / Same Day',
    icon: 'two_wheeler',
    badgeCls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  cargo: {
    label: 'Kargo',
    icon: 'package_2',
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  pickup: {
    label: 'Ambil di Butik',
    icon: 'storefront',
    badgeCls: 'bg-champagne-cream/70 text-on-champagne-cream border-champagne-cream',
  },
};

const SHIPPING_STATUS_META: Record<
  OrderShippingStatus,
  { label: string; badgeCls: string }
> = {
  menunggu: {
    label: 'Menunggu Kirim',
    badgeCls: 'bg-light-surface-container-high text-light-on-surface-variant border-light-outline-variant',
  },
  dikemas: {
    label: 'Sedang Dikemas',
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  dikirim: {
    label: 'Dikirim',
    badgeCls: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  selesai: {
    label: 'Diterima / Selesai',
    badgeCls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
};

const COURIER_PRESETS: Array<Omit<ShippingCourier, 'id' | 'active' | 'isDefault'>> = [
  {
    code: 'JNE-YES',
    name: 'JNE Express',
    serviceName: 'YES (1 Hari)',
    category: 'ekspedisi',
    rate: 38000,
    estimatedDays: '1 hari kerja',
    codSupported: false,
    insuranceAvailable: true,
    trackingUrlTemplate: 'https://cekresi.com/?noresi={resi}',
    notes: 'Layanan ekspres tiba keesokan hari.',
  },
  {
    code: 'ANTERAJA',
    name: 'AnterAja',
    serviceName: 'Reguler',
    category: 'ekspedisi',
    rate: 21000,
    estimatedDays: '2–4 hari kerja',
    codSupported: true,
    insuranceAvailable: true,
    trackingUrlTemplate: 'https://cekresi.com/?noresi={resi}',
    notes: 'Pick-up kurir terjadwal tanpa minimal paket.',
  },
  {
    code: 'POS-ID',
    name: 'Pos Indonesia',
    serviceName: 'Pos Reguler',
    category: 'ekspedisi',
    rate: 23000,
    estimatedDays: '3–5 hari kerja',
    codSupported: true,
    insuranceAvailable: true,
    trackingUrlTemplate: 'https://cekresi.com/?noresi={resi}',
    notes: 'Jangkauan luas hingga seluruh kecamatan.',
  },
  {
    code: 'GRAB-INST',
    name: 'GrabExpress',
    serviceName: 'Instant',
    category: 'instan',
    rate: 36000,
    estimatedDays: '1–3 jam',
    codSupported: false,
    insuranceAvailable: true,
    notes: 'Pengantaran langsung dalam kota.',
  },
  {
    code: 'JNT-CARGO',
    name: 'J&T Cargo',
    serviceName: 'Kargo Hemat',
    category: 'cargo',
    rate: 55000,
    estimatedDays: '4–7 hari kerja',
    codSupported: false,
    insuranceAvailable: true,
    trackingUrlTemplate: 'https://cekresi.com/?noresi={resi}',
    notes: 'Cocok untuk pesanan jumlah besar / box tebal.',
  },
];

function buildSafeTrackingUrl(template: string | undefined, resi: string): string | null {
  const cleanResi = resi.trim();
  if (!template || !cleanResi) return null;
  const candidate = template.includes('{resi}')
    ? template.replace(/\{resi\}/g, encodeURIComponent(cleanResi))
    : `${template}${template.includes('?') ? '&' : '?'}resi=${encodeURIComponent(cleanResi)}`;
  return isSafeHttpUrl(candidate) ? candidate : null;
}

export function ShippingManagementPanel() {
  const {
    branches,
    orders,
    shippingCouriers,
    shippingSettings,
    updateShippingSettings,
    addShippingCourier,
    updateShippingCourier,
    toggleShippingCourier,
    setDefaultShippingCourier,
    deleteShippingCourier,
    updateOrderShipping,
    showToast,
  } = useAtelier();

  // Global shipping settings draft
  const [freeEnabled, setFreeEnabled] = useState(shippingSettings.freeShippingEnabled);
  const [freeMin, setFreeMin] = useState(String(shippingSettings.freeShippingMinSubtotal));
  const [originBranchId, setOriginBranchId] = useState(shippingSettings.defaultOriginBranchId || '');
  const [senderName, setSenderName] = useState(shippingSettings.senderName);
  const [senderPhone, setSenderPhone] = useState(shippingSettings.senderPhone);
  const [pickupEnabled, setPickupEnabled] = useState(shippingSettings.pickupEnabled);
  const [defaultCourierId, setDefaultCourierId] = useState(shippingSettings.defaultCourierId);
  const [handlingNote, setHandlingNote] = useState(shippingSettings.handlingNote);

  useEffect(() => {
    setFreeEnabled(shippingSettings.freeShippingEnabled);
    setFreeMin(String(shippingSettings.freeShippingMinSubtotal));
    setOriginBranchId(shippingSettings.defaultOriginBranchId || '');
    setSenderName(shippingSettings.senderName);
    setSenderPhone(shippingSettings.senderPhone);
    setPickupEnabled(shippingSettings.pickupEnabled);
    setDefaultCourierId(shippingSettings.defaultCourierId);
    setHandlingNote(shippingSettings.handlingNote);
  }, [shippingSettings]);

  // Add / Edit courier form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [serviceName, setServiceName] = useState('Reguler');
  const [category, setCategory] = useState<ShippingCourierCategory>('ekspedisi');
  const [rateInput, setRateInput] = useState('25000');
  const [estimatedDays, setEstimatedDays] = useState('2–3 hari kerja');
  const [trackingUrlTemplate, setTrackingUrlTemplate] = useState('');
  const [notes, setNotes] = useState('');
  const [codSupported, setCodSupported] = useState(false);
  const [insuranceAvailable, setInsuranceAvailable] = useState(true);
  const [active, setActive] = useState(true);
  const [isDefault, setIsDefault] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // List filters
  const [categoryFilter, setCategoryFilter] = useState<'all' | ShippingCourierCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Order shipment / resi management
  const [shipmentStatusFilter, setShipmentStatusFilter] = useState<'all' | OrderShippingStatus>('all');
  const [shipmentDrafts, setShipmentDrafts] = useState<
    Record<string, { courierId: string; status: OrderShippingStatus; resi: string }>
  >({});

  const onlineOrders = useMemo(
    () => orders.filter((o) => !o.id.startsWith('POS-') && o.orderType !== 'booking'),
    [orders]
  );

  const filteredShipments = useMemo(() => {
    return onlineOrders.filter((o) => {
      const st = o.shippingStatus || 'menunggu';
      if (shipmentStatusFilter !== 'all' && st !== shipmentStatusFilter) return false;
      return true;
    });
  }, [onlineOrders, shipmentStatusFilter]);

  const activeCouriers = useMemo(
    () => shippingCouriers.filter((c) => c.active),
    [shippingCouriers]
  );

  const avgRate = useMemo(() => {
    const paid = activeCouriers.filter((c) => c.category !== 'pickup' && c.rate > 0);
    if (paid.length === 0) return 0;
    return Math.round(paid.reduce((sum, c) => sum + c.rate, 0) / paid.length);
  }, [activeCouriers]);

  const filteredCouriers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shippingCouriers.filter((c) => {
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.serviceName.toLowerCase().includes(q)
      );
    });
  }, [shippingCouriers, categoryFilter, searchQuery]);

  const pendingShipmentCount = useMemo(
    () =>
      onlineOrders.filter(
        (o) => (o.shippingStatus || 'menunggu') === 'menunggu' || o.shippingStatus === 'dikemas'
      ).length,
    [onlineOrders]
  );

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCode('');
    setServiceName('Reguler');
    setCategory('ekspedisi');
    setRateInput('25000');
    setEstimatedDays('2–3 hari kerja');
    setTrackingUrlTemplate('');
    setNotes('');
    setCodSupported(false);
    setInsuranceAvailable(true);
    setActive(true);
    setIsDefault(false);
    setFormError(null);
  };

  const applyPreset = (preset: Omit<ShippingCourier, 'id' | 'active' | 'isDefault'>) => {
    setEditingId(null);
    setName(preset.name);
    setCode(preset.code);
    setServiceName(preset.serviceName);
    setCategory(preset.category);
    setRateInput(String(preset.rate));
    setEstimatedDays(preset.estimatedDays);
    setTrackingUrlTemplate(preset.trackingUrlTemplate || '');
    setNotes(preset.notes || '');
    setCodSupported(preset.codSupported);
    setInsuranceAvailable(preset.insuranceAvailable);
    setActive(true);
    setIsDefault(false);
    setFormError(null);
  };

  const startEdit = (c: ShippingCourier) => {
    setEditingId(c.id);
    setName(c.name);
    setCode(c.code);
    setServiceName(c.serviceName);
    setCategory(c.category);
    setRateInput(String(c.rate));
    setEstimatedDays(c.estimatedDays);
    setTrackingUrlTemplate(c.trackingUrlTemplate || '');
    setNotes(c.notes || '');
    setCodSupported(c.codSupported);
    setInsuranceAvailable(c.insuranceAvailable);
    setActive(c.active);
    setIsDefault(c.id === shippingSettings.defaultCourierId || Boolean(c.isDefault));
    setFormError(null);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const minVal = Math.max(0, Math.round(Number(freeMin) || 0));
    updateShippingSettings({
      freeShippingEnabled: freeEnabled,
      freeShippingMinSubtotal: minVal,
      defaultOriginBranchId: originBranchId,
      senderName: senderName.trim() || 'Bunawan Atelier',
      senderPhone: senderPhone.trim(),
      pickupEnabled,
      defaultCourierId: defaultCourierId || shippingCouriers[0]?.id || '',
      handlingNote: handlingNote.trim(),
    });
  };

  const handleSaveCourier = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError('Nama ekspedisi wajib diisi.');
      return;
    }
    const cleanCode = (code.trim() || name.trim().slice(0, 8)).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const cleanRate = Math.max(0, Math.round(Number(rateInput) || 0));
    const cleanTrack = trackingUrlTemplate.trim();
    if (cleanTrack && !isSafeHttpUrl(cleanTrack.replace(/\{resi\}/g, 'TEST'))) {
      setFormError('URL pelacakan resi harus diawali http:// atau https://');
      return;
    }
    const payload: Omit<ShippingCourier, 'id'> = {
      code: cleanCode || 'EXP',
      name: name.trim(),
      serviceName: serviceName.trim() || 'Reguler',
      category,
      rate: category === 'pickup' ? 0 : cleanRate,
      estimatedDays: estimatedDays.trim() || '2–3 hari kerja',
      codSupported,
      insuranceAvailable,
      trackingUrlTemplate: cleanTrack || undefined,
      notes: notes.trim() || undefined,
      active,
      isDefault,
    };

    if (editingId) {
      updateShippingCourier(editingId, payload);
    } else {
      addShippingCourier(payload);
    }
    resetForm();
  };

  const getDraft = (order: OrderRecord) => {
    const existing = shipmentDrafts[order.id];
    if (existing) return existing;
    return {
      courierId: order.shippingCourierId || shippingSettings.defaultCourierId || shippingCouriers[0]?.id || '',
      status: order.shippingStatus || 'menunggu',
      resi: order.trackingNumber || '',
    };
  };

  const setDraft = (
    order: OrderRecord,
    patch: Partial<{ courierId: string; status: OrderShippingStatus; resi: string }>
  ) => {
    const current = getDraft(order);
    setShipmentDrafts((prev) => ({
      ...prev,
      [order.id]: { ...current, ...patch },
    }));
  };

  const handleSaveShipment = (order: OrderRecord) => {
    const draft = getDraft(order);
    const courier = shippingCouriers.find((c) => c.id === draft.courierId);
    updateOrderShipping(order.id, {
      shippingCourierId: courier?.id || draft.courierId,
      shippingCourierName: courier?.name || order.shippingCourierName,
      shippingService: courier?.serviceName || order.shippingService,
      shippingStatus: draft.status,
      trackingNumber: draft.resi.trim(),
    });
  };

  return (
    <section className="flex flex-col gap-4">
      {/* Header & KPI Summary */}
      <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                local_shipping
              </span>
            </div>
            <div className="min-w-0">
              <h2 className="font-body text-title-md text-light-on-surface font-semibold">
                Pengaturan &amp; Manajemen Ekspedisi
              </h2>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Kelola kurir, tarif ongkir, aturan gratis ongkir, serta resi pengiriman barang ke pelanggan.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-body text-label-sm font-semibold tabular-nums shrink-0">
            {activeCouriers.length} Kurir Aktif
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-3">
            <p className="font-body text-[11px] text-light-on-surface-variant">Total Ekspedisi</p>
            <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
              {shippingCouriers.length}
            </p>
          </div>
          <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-3">
            <p className="font-body text-[11px] text-light-on-surface-variant">Tarif Rata-Rata</p>
            <p className="font-headline text-headline-md text-light-primary tabular-nums">
              {avgRate > 0 ? formatRp(avgRate) : 'Rp 0'}
            </p>
          </div>
          <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-3">
            <p className="font-body text-[11px] text-light-on-surface-variant">Gratis Ongkir</p>
            <p className="font-body text-title-md font-semibold text-light-on-surface tabular-nums truncate">
              {shippingSettings.freeShippingEnabled
                ? `Min. ${formatRp(shippingSettings.freeShippingMinSubtotal)}`
                : 'Nonaktif'}
            </p>
          </div>
          <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-3">
            <p className="font-body text-[11px] text-light-on-surface-variant">Perlu Dikirim</p>
            <p className="font-headline text-headline-md text-amber-700 tabular-nums">
              {pendingShipmentCount}
            </p>
          </div>
        </div>
      </div>

      {/* Pengaturan Pengiriman Global */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-body text-title-md text-light-on-surface font-semibold flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
              tune
            </span>
            <span>Pengaturan Pengiriman Global</span>
          </h3>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm font-semibold hover:bg-light-primary-container transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              save
            </span>
            <span>Simpan Pengaturan</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="flex flex-col gap-1">
            <label htmlFor="ship-sender-name" className="font-body text-[11px] text-light-on-surface-variant">
              Nama Pengirim (Label Paket)
            </label>
            <input
              id="ship-sender-name"
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="Bunawan Atelier"
              className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="ship-sender-phone" className="font-body text-[11px] text-light-on-surface-variant">
              No. Telepon Pengirim
            </label>
            <input
              id="ship-sender-phone"
              type="text"
              value={senderPhone}
              onChange={(e) => setSenderPhone(e.target.value)}
              placeholder="0812-0000-8801"
              className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="ship-origin-branch" className="font-body text-[11px] text-light-on-surface-variant">
              Cabang Asal Pengiriman
            </label>
            <select
              id="ship-origin-branch"
              value={originBranchId}
              onChange={(e) => setOriginBranchId(e.target.value)}
              className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.city})
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="ship-default-courier" className="font-body text-[11px] text-light-on-surface-variant">
              Ekspedisi Default (Checkout)
            </label>
            <select
              id="ship-default-courier"
              value={defaultCourierId}
              onChange={(e) => setDefaultCourierId(e.target.value)}
              className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
            >
              {shippingCouriers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — {c.serviceName} ({c.rate === 0 ? 'Gratis' : formatRp(c.rate)})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 items-end">
          <div className="flex flex-col gap-1.5">
            <label className="inline-flex items-center gap-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-label-sm text-light-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={freeEnabled}
                onChange={(e) => setFreeEnabled(e.target.checked)}
                className="rounded text-light-primary focus:ring-light-primary"
              />
              <span className="font-semibold">Aktifkan Gratis Ongkir Otomatis</span>
            </label>
            <label className="inline-flex items-center gap-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-label-sm text-light-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={pickupEnabled}
                onChange={(e) => setPickupEnabled(e.target.checked)}
                className="rounded text-light-primary focus:ring-light-primary"
              />
              <span>Izinkan Ambil di Butik (Self Pick-Up)</span>
            </label>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="ship-free-min" className="font-body text-[11px] text-light-on-surface-variant">
              Min. Belanja Gratis Ongkir (Rp)
            </label>
            <input
              id="ship-free-min"
              type="number"
              min={0}
              disabled={!freeEnabled}
              value={freeMin}
              onChange={(e) => setFreeMin(e.target.value)}
              placeholder="1500000"
              className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 font-body text-body-sm text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none disabled:opacity-50"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="ship-handling-note" className="font-body text-[11px] text-light-on-surface-variant">
              Catatan Jadwal Kirim &amp; Packing
            </label>
            <input
              id="ship-handling-note"
              type="text"
              maxLength={280}
              value={handlingNote}
              onChange={(e) => setHandlingNote(e.target.value)}
              placeholder="Pesanan dikirim hari kerja 10.00–16.00 WIB"
              className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>
        </div>
      </form>

      {/* Tambah / Edit Ekspedisi + Daftar Ekspedisi */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <form
          onSubmit={handleSaveCourier}
          className="lg:col-span-5 rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-body text-title-md text-light-on-surface font-semibold">
              {editingId ? 'Edit Ekspedisi' : 'Tambah Ekspedisi Baru'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="font-body text-label-sm text-light-on-surface-variant hover:text-light-primary"
              >
                Batal Edit
              </button>
            )}
          </div>

          {!editingId && (
            <div className="flex flex-col gap-1.5">
              <span className="font-body text-[11px] text-light-on-surface-variant">
                Preset Ekspedisi Cepat:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {COURIER_PRESETS.map((p) => (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className="px-2.5 py-1 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-body text-[11px] text-light-on-surface hover:border-light-primary hover:text-light-primary transition-colors"
                  >
                    + {p.name} ({p.serviceName})
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="sm:col-span-2 flex flex-col gap-1">
              <label htmlFor="cour-name" className="font-body text-[11px] text-light-on-surface-variant">
                Nama Ekspedisi *
              </label>
              <input
                id="cour-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Mis. JNE Express"
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="cour-code" className="font-body text-[11px] text-light-on-surface-variant">
                Kode
              </label>
              <input
                id="cour-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="JNE"
                maxLength={16}
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 font-mono text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="cour-service" className="font-body text-[11px] text-light-on-surface-variant">
                Nama Layanan
              </label>
              <input
                id="cour-service"
                type="text"
                value={serviceName}
                onChange={(e) => setServiceName(e.target.value)}
                placeholder="Reguler / YES / Instant"
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="cour-cat" className="font-body text-[11px] text-light-on-surface-variant">
                Kategori
              </label>
              <select
                id="cour-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as ShippingCourierCategory)}
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
              >
                <option value="ekspedisi">Ekspedisi Reguler</option>
                <option value="instan">Instan / Same Day</option>
                <option value="cargo">Kargo</option>
                <option value="pickup">Ambil di Butik</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="cour-rate" className="font-body text-[11px] text-light-on-surface-variant">
                Tarif Ongkir (Rp)
              </label>
              <input
                id="cour-rate"
                type="number"
                min={0}
                disabled={category === 'pickup'}
                value={category === 'pickup' ? '0' : rateInput}
                onChange={(e) => setRateInput(e.target.value)}
                placeholder="25000"
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 font-body text-body-sm text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none disabled:opacity-50"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="cour-eta" className="font-body text-[11px] text-light-on-surface-variant">
                Estimasi Tiba
              </label>
              <input
                id="cour-eta"
                type="text"
                value={estimatedDays}
                onChange={(e) => setEstimatedDays(e.target.value)}
                placeholder="2–3 hari kerja"
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="cour-track" className="font-body text-[11px] text-light-on-surface-variant">
              URL Lacak Resi (Opsional, gunakan {'{resi}'})
            </label>
            <input
              id="cour-track"
              type="url"
              value={trackingUrlTemplate}
              onChange={(e) => setTrackingUrlTemplate(e.target.value)}
              placeholder="https://cekresi.com/?noresi={resi}"
              className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 font-mono text-[12px] text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="cour-notes" className="font-body text-[11px] text-light-on-surface-variant">
              Catatan Singkat
            </label>
            <input
              id="cour-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mis. Jadwal pick-up sore pukul 16.00 WIB"
              className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 text-[12px]">
            <label className="inline-flex items-center gap-1.5 font-body text-light-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="rounded text-light-primary focus:ring-light-primary"
              />
              <span>Aktif di Checkout</span>
            </label>
            <label className="inline-flex items-center gap-1.5 font-body text-light-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="rounded text-light-primary focus:ring-light-primary"
              />
              <span>Jadikan Default</span>
            </label>
            <label className="inline-flex items-center gap-1.5 font-body text-light-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={codSupported}
                onChange={(e) => setCodSupported(e.target.checked)}
                className="rounded text-light-primary focus:ring-light-primary"
              />
              <span>Dukung COD</span>
            </label>
            <label className="inline-flex items-center gap-1.5 font-body text-light-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={insuranceAvailable}
                onChange={(e) => setInsuranceAvailable(e.target.checked)}
                className="rounded text-light-primary focus:ring-light-primary"
              />
              <span>Asuransi Tersedia</span>
            </label>
          </div>

          {formError && (
            <p className="rounded-md bg-light-error-container text-light-on-error-container px-3 py-2 font-body text-label-sm">
              {formError}
            </p>
          )}

          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg font-semibold hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {editingId ? 'save' : 'add_circle'}
            </span>
            <span>{editingId ? 'Simpan Perubahan Ekspedisi' : 'Tambah Ekspedisi'}</span>
          </button>
        </form>

        {/* Daftar Ekspedisi */}
        <div className="lg:col-span-7 rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="font-body text-title-md text-light-on-surface font-semibold">
              Daftar Ekspedisi ({filteredCouriers.length})
            </h3>
            <div className="relative w-full sm:w-56">
              <span
                className="material-symbols-outlined text-[16px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kurir / layanan..."
                className="w-full h-9 pl-9 pr-3 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-body text-label-sm text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'ekspedisi', label: 'Ekspedisi' },
                { id: 'instan', label: 'Instan' },
                { id: 'cargo', label: 'Kargo' },
                { id: 'pickup', label: 'Ambil di Butik' },
              ] as const
            ).map((chip) => {
              const isAct = categoryFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setCategoryFilter(chip.id)}
                  className={`shrink-0 px-3 py-1 rounded-full font-body text-label-sm border transition-colors ${
                    isAct
                      ? 'bg-light-primary text-light-on-primary border-light-primary'
                      : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:border-light-primary'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          {filteredCouriers.length === 0 ? (
            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-6 text-center font-body text-label-sm text-light-on-surface-variant">
              Belum ada ekspedisi yang cocok dengan filter ini.
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredCouriers.map((c) => {
                const cat = CATEGORY_META[c.category] || CATEGORY_META.ekspedisi;
                const isDef = c.id === shippingSettings.defaultCourierId || Boolean(c.isDefault);
                return (
                  <article
                    key={c.id}
                    className={`rounded-lg bg-light-surface-container-lowest border p-3 flex flex-col gap-2 transition-opacity ${
                      c.active
                        ? 'border-light-outline-variant/70'
                        : 'border-light-outline-variant/40 opacity-70'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-light-surface-container-high text-light-on-surface">
                            {c.code}
                          </span>
                          <h4 className="font-body text-label-lg font-semibold text-light-on-surface">
                            {c.name}
                          </h4>
                          <span className="font-body text-label-sm text-light-on-surface-variant">
                            · {c.serviceName}
                          </span>
                          {isDef && (
                            <span className="px-2 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-[10px] font-semibold">
                              Utama
                            </span>
                          )}
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-body text-[10px] ${cat.badgeCls}`}>
                            <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                              {cat.icon}
                            </span>
                            <span>{cat.label}</span>
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 font-body text-[12px] text-light-on-surface-variant">
                          <span className="font-semibold text-light-primary tabular-nums">
                            {c.rate === 0 ? 'Gratis' : formatRp(c.rate)}
                          </span>
                          <span>Estimasi: {c.estimatedDays}</span>
                          {c.codSupported && <span className="text-emerald-700 font-medium">COD</span>}
                          {c.insuranceAvailable && <span>Asuransi</span>}
                        </div>
                        {c.notes && (
                          <p className="font-body text-[11px] text-light-on-surface-variant mt-0.5">
                            {c.notes}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleShippingCourier(c.id)}
                        className={`px-2.5 py-1 rounded-full border font-body text-[11px] font-semibold shrink-0 transition-colors ${
                          c.active
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-light-surface-container-high border-light-outline-variant text-light-on-surface-variant'
                        }`}
                      >
                        {c.active ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1.5 border-t border-light-outline-variant/40">
                      {!isDef && (
                        <button
                          type="button"
                          onClick={() => setDefaultShippingCourier(c.id)}
                          className="px-2.5 py-1 rounded-full bg-light-surface-container-high border border-light-outline-variant font-body text-[11px] text-light-on-surface hover:border-light-primary hover:text-light-primary"
                        >
                          Jadikan Utama
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startEdit(c)}
                        className="px-2.5 py-1 rounded-full bg-light-surface-container-high border border-light-outline-variant font-body text-[11px] text-light-on-surface hover:border-light-primary hover:text-light-primary inline-flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          edit
                        </span>
                        <span>Edit</span>
                      </button>
                      {confirmDeleteId === c.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteShippingCourier(c.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1 rounded-full bg-light-error text-light-on-error font-body text-[11px] font-semibold"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 rounded-full bg-light-surface-container-high border border-light-outline-variant font-body text-[11px]"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(c.id)}
                          className="px-2.5 py-1 rounded-full bg-light-error-container text-light-on-error-container font-body text-[11px] font-semibold inline-flex items-center gap-1 hover:opacity-90"
                        >
                          <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                            delete
                          </span>
                          <span>Hapus</span>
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

      {/* Manajemen Pengiriman Pesanan & Resi */}
      <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-body text-title-md text-light-on-surface font-semibold flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                inventory
              </span>
              <span>Manajemen Resi &amp; Status Pengiriman Pesanan</span>
            </h3>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Pilih ekspedisi, masukkan nomor resi, dan perbarui status kirim pesanan online pelanggan.
            </p>
          </div>
          <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums shrink-0">
            {filteredShipments.length} pesanan
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'menunggu', label: 'Menunggu Kirim' },
              { id: 'dikemas', label: 'Dikemas' },
              { id: 'dikirim', label: 'Dikirim' },
              { id: 'selesai', label: 'Selesai' },
            ] as const
          ).map((st) => {
            const isAct = shipmentStatusFilter === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setShipmentStatusFilter(st.id)}
                className={`shrink-0 px-3 py-1 rounded-full font-body text-label-sm border transition-colors ${
                  isAct
                    ? 'bg-light-primary text-light-on-primary border-light-primary'
                    : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:border-light-primary'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>

        {filteredShipments.length === 0 ? (
          <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-6 text-center font-body text-label-sm text-light-on-surface-variant">
            Belum ada pesanan online pada status pengiriman ini.
          </div>
        ) : (
          <div className="flex flex-col gap-2.5 max-h-[28rem] overflow-y-auto pr-0.5">
            {filteredShipments.map((order) => {
              const draft = getDraft(order);
              const selectedCourier = shippingCouriers.find((c) => c.id === draft.courierId);
              const stMeta =
                SHIPPING_STATUS_META[order.shippingStatus || 'menunggu'] ||
                SHIPPING_STATUS_META.menunggu;
              const safeTrackUrl = buildSafeTrackingUrl(
                selectedCourier?.trackingUrlTemplate,
                draft.resi
              );
              return (
                <article
                  key={order.id}
                  className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-bold text-light-primary">
                          {order.id}
                        </span>
                        <span className="font-body text-label-lg font-semibold text-light-on-surface">
                          {order.name}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full border font-body text-[10px] font-semibold ${stMeta.badgeCls}`}>
                          {stMeta.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-light-surface-container-high font-body text-[10px] text-light-on-surface-variant">
                          {order.status}
                        </span>
                      </div>
                      <p className="font-body text-[12px] text-light-on-surface-variant mt-0.5 truncate">
                        {order.address}
                      </p>
                      <p className="font-body text-[11px] text-light-on-surface-variant tabular-nums">
                        Total: <strong className="text-light-on-surface">{formatRp(order.total)}</strong>
                        {order.shippingCourierName ? ` · Pilihan pembeli: ${order.shippingCourierName}` : ''}
                        {order.shippedAt ? ` · Dikirim ${order.shippedAt}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                    <div className="md:col-span-3 flex flex-col gap-1">
                      <label className="font-body text-[10px] text-light-on-surface-variant">
                        Ekspedisi
                      </label>
                      <select
                        value={draft.courierId}
                        onChange={(e) => setDraft(order, { courierId: e.target.value })}
                        className="h-9 rounded-md bg-light-surface-container-low border border-light-outline-variant px-2 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      >
                        {shippingCouriers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.serviceName})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-3 flex flex-col gap-1">
                      <label className="font-body text-[10px] text-light-on-surface-variant">
                        Status Kirim
                      </label>
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setDraft(order, { status: e.target.value as OrderShippingStatus })
                        }
                        className="h-9 rounded-md bg-light-surface-container-low border border-light-outline-variant px-2 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      >
                        <option value="menunggu">Menunggu Kirim</option>
                        <option value="dikemas">Sedang Dikemas</option>
                        <option value="dikirim">Dikirim</option>
                        <option value="selesai">Diterima / Selesai</option>
                      </select>
                    </div>

                    <div className="md:col-span-3 flex flex-col gap-1">
                      <label className="font-body text-[10px] text-light-on-surface-variant">
                        Nomor Resi / AWB
                      </label>
                      <input
                        type="text"
                        value={draft.resi}
                        onChange={(e) => setDraft(order, { resi: e.target.value })}
                        placeholder="Contoh: JNE1234567890"
                        className="h-9 rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 font-mono text-[12px] text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </div>

                    <div className="md:col-span-3 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSaveShipment(order)}
                        className="flex-1 h-9 px-3 rounded-md bg-light-primary text-light-on-primary font-body text-label-sm font-semibold hover:bg-light-primary-container transition-colors whitespace-nowrap"
                      >
                        Simpan Resi
                      </button>
                      {draft.resi.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(draft.resi.trim()).catch(() => {});
                            showToast('Nomor resi disalin');
                          }}
                          aria-label="Salin nomor resi"
                          className="h-9 w-9 rounded-md bg-light-surface-container-high border border-light-outline-variant text-light-on-surface flex items-center justify-center shrink-0 hover:border-light-primary"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            content_copy
                          </span>
                        </button>
                      )}
                      {safeTrackUrl && (
                        <a
                          href={safeTrackUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Lacak pengiriman"
                          className="h-9 w-9 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center shrink-0 hover:bg-emerald-100"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            open_in_new
                          </span>
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
