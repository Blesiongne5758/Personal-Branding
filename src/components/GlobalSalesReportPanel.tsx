import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatedKpiCounter } from './AnimatedKpiCounter';
import { useAtelier } from '../context/AtelierContext';
import { formatRp } from '../data/initialData';
import { MitraOrderRecord, OrderRecord } from '../types/atelier';
import {
  exportSafeCsv,
  extractStoreOrderChannel,
  extractStoreOrderPpnAmount,
  isTimestampInPeriod,
  parseOrderDateMs,
  REPORT_PERIOD_OPTIONS,
  ReportPeriod,
  toDateKeyAndLabel,
} from '../utils/salesReport';

type SourceFilter = 'all' | 'store' | 'mitra';

interface UnifiedSaleRow {
  id: string;
  source: 'store' | 'mitra';
  sourceLabel: string;
  channelLabel: string;
  customerName: string;
  paymentMethod: string;
  status: 'Lunas' | 'Booking';
  createdAt: string;
  timestamp: number;
  subtotal: number;
  discount: number;
  ppn: number;
  shippingFee: number;
  total: number;
  cost: number;
  profit: number;
  itemsSummary: string;
}

interface MitraBreakdownRow {
  mitraId: string;
  mitraName: string;
  transactions: number;
  itemsSold: number;
  revenue: number;
  cost: number;
  profit: number;
  ppn: number;
  discount: number;
}

export function GlobalSalesReportPanel() {
  const { orders: storeOrders, adminMitraFetch, showToast } = useAtelier();
  const [mitraOrders, setMitraOrders] = useState<MitraOrderRecord[]>([]);
  const [loadingMitra, setLoadingMitra] = useState(true);
  const [mitraError, setMitraError] = useState<string | null>(null);

  const [period, setPeriod] = useState<ReportPeriod>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [includeBookingInTable, setIncludeBookingInTable] = useState(true);

  const loadMitraOrders = useCallback(async () => {
    setLoadingMitra(true);
    setMitraError(null);
    try {
      const res = await adminMitraFetch('/api/admin/mitra/orders');
      if (!res.ok) {
        setMitraError('Tidak dapat memuat transaksi Kasir Mitra saat ini.');
        return;
      }
      const data = (await res.json()) as { orders?: MitraOrderRecord[] };
      setMitraOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch {
      setMitraError('Koneksi gagal saat memuat laporan Mitra.');
    } finally {
      setLoadingMitra(false);
    }
  }, [adminMitraFetch]);

  useEffect(() => {
    void loadMitraOrders();
  }, [loadMitraOrders]);

  const filteredStoreOrders = useMemo(() => {
    return storeOrders.filter((ord: OrderRecord) => {
      const ts = parseOrderDateMs(ord.createdAt);
      return isTimestampInPeriod(ts, period, customStart, customEnd);
    });
  }, [storeOrders, period, customStart, customEnd]);

  const filteredMitraOrders = useMemo(() => {
    return mitraOrders.filter((ord: MitraOrderRecord) => {
      const ts = parseOrderDateMs(ord.createdAt, ord.timestamp);
      return isTimestampInPeriod(ts, period, customStart, customEnd);
    });
  }, [mitraOrders, period, customStart, customEnd]);

  const storeLunasOrders = useMemo(
    () => filteredStoreOrders.filter((o) => o.status === 'Lunas'),
    [filteredStoreOrders]
  );
  const storeBookingOrders = useMemo(
    () => filteredStoreOrders.filter((o) => o.status !== 'Lunas'),
    [filteredStoreOrders]
  );

  // Metrics
  const storeLunasRevenue = useMemo(
    () => storeLunasOrders.reduce((s, o) => s + (o.total || 0), 0),
    [storeLunasOrders]
  );
  const storeBookingRevenue = useMemo(
    () => storeBookingOrders.reduce((s, o) => s + (o.total || 0), 0),
    [storeBookingOrders]
  );
  const storeShippingFee = useMemo(
    () => storeLunasOrders.reduce((s, o) => s + (o.shippingFee || 0), 0),
    [storeLunasOrders]
  );
  const storePpnTotal = useMemo(
    () => storeLunasOrders.reduce((s, o) => s + extractStoreOrderPpnAmount(o), 0),
    [storeLunasOrders]
  );

  const mitraRevenue = useMemo(
    () => filteredMitraOrders.reduce((s, o) => s + o.total, 0),
    [filteredMitraOrders]
  );
  const mitraCost = useMemo(
    () =>
      filteredMitraOrders.reduce(
        (s, o) => s + o.items.reduce((is, it) => is + it.costPrice * it.qty, 0),
        0
      ),
    [filteredMitraOrders]
  );
  const mitraPpn = useMemo(
    () => filteredMitraOrders.reduce((s, o) => s + (o.ppnAmount || 0), 0),
    [filteredMitraOrders]
  );
  const mitraDiscount = useMemo(
    () => filteredMitraOrders.reduce((s, o) => s + (o.discountAmount || 0), 0),
    [filteredMitraOrders]
  );
  const mitraProfit = mitraRevenue - mitraPpn - mitraCost;
  const mitraMarginPct =
    mitraRevenue - mitraPpn > 0
      ? Math.round((mitraProfit / (mitraRevenue - mitraPpn)) * 1000) / 10
      : 0;

  const activeStoreRevenue = sourceFilter === 'mitra' ? 0 : storeLunasRevenue;
  const activeMitraRevenue = sourceFilter === 'store' ? 0 : mitraRevenue;
  const globalRevenue = activeStoreRevenue + activeMitraRevenue;
  const globalPpn =
    (sourceFilter === 'mitra' ? 0 : storePpnTotal) +
    (sourceFilter === 'store' ? 0 : mitraPpn);
  const globalTxCount =
    (sourceFilter === 'mitra' ? 0 : storeLunasOrders.length) +
    (sourceFilter === 'store' ? 0 : filteredMitraOrders.length);

  const storeSharePct =
    globalRevenue > 0 ? Math.round((activeStoreRevenue / globalRevenue) * 100) : 0;
  const mitraSharePct = globalRevenue > 0 ? 100 - storeSharePct : 0;

  // Channel breakdown
  const channelBreakdown = useMemo(() => {
    const map = new Map<string, { label: string; count: number; revenue: number; color: string }>();
    const add = (label: string, rev: number, color: string) => {
      const prev = map.get(label);
      if (prev) {
        prev.count += 1;
        prev.revenue += rev;
      } else {
        map.set(label, { label, count: 1, revenue: rev, color });
      }
    };
    if (sourceFilter !== 'mitra') {
      for (const ord of storeLunasOrders) {
        const ch = extractStoreOrderChannel(ord);
        const color =
          ch === 'Kasir POS'
            ? 'bg-light-primary'
            : ch === 'Jastip'
              ? 'bg-amber-500'
              : ch === 'Booking'
                ? 'bg-indigo-500'
                : 'bg-sky-600';
        add(ch, ord.total || 0, color);
      }
    }
    if (sourceFilter !== 'store') {
      for (const ord of filteredMitraOrders) {
        add('Kasir Mitra', ord.total || 0, 'bg-emerald-600');
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [sourceFilter, storeLunasOrders, filteredMitraOrders]);

  // Combined daily stacked trend
  const dailyTrend = useMemo(() => {
    const map = new Map<
      string,
      { dateKey: string; label: string; storeRev: number; mitraRev: number; count: number }
    >();
    if (sourceFilter !== 'mitra') {
      for (const ord of storeLunasOrders) {
        const ts = parseOrderDateMs(ord.createdAt) ?? Date.now();
        const { dateKey, label } = toDateKeyAndLabel(ts);
        const prev = map.get(dateKey);
        if (prev) {
          prev.storeRev += ord.total || 0;
          prev.count += 1;
        } else {
          map.set(dateKey, { dateKey, label, storeRev: ord.total || 0, mitraRev: 0, count: 1 });
        }
      }
    }
    if (sourceFilter !== 'store') {
      for (const ord of filteredMitraOrders) {
        const ts = parseOrderDateMs(ord.createdAt, ord.timestamp) ?? Date.now();
        const { dateKey, label } = toDateKeyAndLabel(ts);
        const prev = map.get(dateKey);
        if (prev) {
          prev.mitraRev += ord.total || 0;
          prev.count += 1;
        } else {
          map.set(dateKey, { dateKey, label, storeRev: 0, mitraRev: ord.total || 0, count: 1 });
        }
      }
    }
    return Array.from(map.values())
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(-14);
  }, [sourceFilter, storeLunasOrders, filteredMitraOrders]);

  const maxDailyTotal = useMemo(
    () => Math.max(1, ...dailyTrend.map((d) => d.storeRev + d.mitraRev)),
    [dailyTrend]
  );

  // Per-Mitra performance breakdown
  const mitraBreakdown = useMemo<MitraBreakdownRow[]>(() => {
    const map = new Map<string, MitraBreakdownRow>();
    for (const ord of filteredMitraOrders) {
      const ordCost = ord.items.reduce((s, it) => s + it.costPrice * it.qty, 0);
      const ordQty = ord.items.reduce((s, it) => s + it.qty, 0);
      const ordProfit = ord.total - (ord.ppnAmount || 0) - ordCost;
      const prev = map.get(ord.mitraId);
      if (prev) {
        prev.transactions += 1;
        prev.itemsSold += ordQty;
        prev.revenue += ord.total;
        prev.cost += ordCost;
        prev.profit += ordProfit;
        prev.ppn += ord.ppnAmount || 0;
        prev.discount += ord.discountAmount || 0;
      } else {
        map.set(ord.mitraId, {
          mitraId: ord.mitraId,
          mitraName: ord.mitraName,
          transactions: 1,
          itemsSold: ordQty,
          revenue: ord.total,
          cost: ordCost,
          profit: ordProfit,
          ppn: ord.ppnAmount || 0,
          discount: ord.discountAmount || 0,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [filteredMitraOrders]);

  // Unified transaction rows
  const unifiedRows = useMemo<UnifiedSaleRow[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const list: UnifiedSaleRow[] = [];

    if (sourceFilter !== 'mitra') {
      for (const ord of filteredStoreOrders) {
        if (!includeBookingInTable && ord.status !== 'Lunas') continue;
        const ts = parseOrderDateMs(ord.createdAt) ?? 0;
        const ppn = extractStoreOrderPpnAmount(ord);
        list.push({
          id: ord.id,
          source: 'store',
          sourceLabel: 'Toko Utama',
          channelLabel: extractStoreOrderChannel(ord),
          customerName: ord.name || 'Pelanggan',
          paymentMethod: ord.payment || '-',
          status: ord.status === 'Lunas' ? 'Lunas' : 'Booking',
          createdAt: ord.createdAt,
          timestamp: ts,
          subtotal: Math.max(0, (ord.total || 0) - ppn - (ord.shippingFee || 0)),
          discount: 0,
          ppn,
          shippingFee: ord.shippingFee || 0,
          total: ord.total || 0,
          cost: 0,
          profit: 0,
          itemsSummary: (ord.items || []).join('; '),
        });
      }
    }

    if (sourceFilter !== 'store') {
      for (const ord of filteredMitraOrders) {
        const ordCost = ord.items.reduce((s, it) => s + it.costPrice * it.qty, 0);
        const ordProfit = ord.total - (ord.ppnAmount || 0) - ordCost;
        const ts = parseOrderDateMs(ord.createdAt, ord.timestamp) ?? 0;
        list.push({
          id: ord.id,
          source: 'mitra',
          sourceLabel: ord.mitraName,
          channelLabel: 'Kasir Mitra',
          customerName: ord.customerName || 'Pelanggan Umum',
          paymentMethod: ord.paymentMethod,
          status: 'Lunas',
          createdAt: ord.createdAt,
          timestamp: ts,
          subtotal: ord.subtotal,
          discount: ord.discountAmount || 0,
          ppn: ord.ppnAmount || 0,
          shippingFee: 0,
          total: ord.total,
          cost: ordCost,
          profit: ordProfit,
          itemsSummary: ord.items.map((it) => `${it.name} x${it.qty}`).join('; '),
        });
      }
    }

    return list
      .filter((r) => {
        if (!q) return true;
        return (
          r.id.toLowerCase().includes(q) ||
          r.sourceLabel.toLowerCase().includes(q) ||
          r.channelLabel.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          r.itemsSummary.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [
    sourceFilter,
    filteredStoreOrders,
    filteredMitraOrders,
    includeBookingInTable,
    searchQuery,
  ]);

  // Top Mitra products across all vendors
  const topMitraProducts = useMemo(() => {
    const map = new Map<
      string,
      { key: string; name: string; mitraName: string; qty: number; revenue: number; profit: number }
    >();
    for (const ord of filteredMitraOrders) {
      for (const it of ord.items) {
        const key = `${ord.mitraId}:${it.productId}`;
        const profit = it.lineTotal - it.costPrice * it.qty;
        const prev = map.get(key);
        if (prev) {
          prev.qty += it.qty;
          prev.revenue += it.lineTotal;
          prev.profit += profit;
        } else {
          map.set(key, {
            key,
            name: it.name,
            mitraName: ord.mitraName,
            qty: it.qty,
            revenue: it.lineTotal,
            profit,
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 10);
  }, [filteredMitraOrders]);

  const handleExportCsv = () => {
    const headers = [
      'No Transaksi',
      'Sumber',
      'Channel',
      'Status',
      'Tanggal',
      'Pelanggan',
      'Metode Bayar',
      'Item',
      'Diskon',
      'PPN',
      'Ongkir',
      'Total',
      'Modal (HPP Mitra)',
      'Laba Kotor (Mitra)',
    ];
    const rows = unifiedRows.map((r) => [
      r.id,
      r.sourceLabel,
      r.channelLabel,
      r.status,
      r.createdAt,
      r.customerName,
      r.paymentMethod,
      r.itemsSummary,
      r.discount,
      r.ppn,
      r.shippingFee,
      r.total,
      r.source === 'mitra' ? r.cost : '',
      r.source === 'mitra' ? r.profit : '',
    ]);
    exportSafeCsv(`laporan-penjualan-global-${period}.csv`, headers, rows);
    showToast('Laporan penjualan global berhasil diunduh (CSV)');
  };

  return (
    <section className="flex flex-col gap-4">
      {/* Header & Controls */}
      <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Laporan Penjualan Global
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Rekap gabungan Toko Utama, Kasir POS, Jastip, dan seluruh Mitra Vendor Penyedia.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadMitraOrders()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-high border border-light-outline-variant font-body text-label-sm hover:border-light-primary transition-colors"
            >
              <span
                className={`material-symbols-outlined text-[16px] ${loadingMitra ? 'animate-spin' : ''}`}
              >
                refresh
              </span>
              <span>Segarkan</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={unifiedRows.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container transition-colors disabled:opacity-45"
            >
              <span className="material-symbols-outlined text-[16px]">download</span>
              <span>Ekspor CSV Global</span>
            </button>
          </div>
        </div>

        {mitraError && (
          <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 font-body text-label-sm text-amber-900">
            {mitraError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-light-surface-container-high">
            {REPORT_PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`px-3 py-1.5 rounded-lg font-body text-label-sm transition-colors ${
                  period === opt.id
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
            className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-label-sm"
          >
            <option value="all">Semua Sumber (Toko + Mitra)</option>
            <option value="store">Toko Utama &amp; Kasir POS</option>
            <option value="mitra">Semua Mitra Vendor</option>
          </select>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari ID, usaha mitra, pelanggan, produk..."
            className="flex-1 min-w-[200px] rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-label-sm"
          />
        </div>

        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <label className="inline-flex items-center gap-1.5 font-body text-label-sm text-light-on-surface-variant">
              <span>Dari</span>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-label-sm text-light-on-surface"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 font-body text-label-sm text-light-on-surface-variant">
              <span>Sampai</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-label-sm text-light-on-surface"
              />
            </label>
          </div>
        )}
      </div>

      {/* Global KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-xl bg-glass-surface text-on-glass-surface p-4 shadow-md col-span-2 lg:col-span-1">
          <p className="font-body text-label-sm text-champagne-cream">Omzet Global (Lunas)</p>
          <p className="font-mono text-headline-md font-semibold tabular-nums mt-1">
            <AnimatedKpiCounter value={globalRevenue} format={formatRp} durationMs={1100} />
          </p>
          <p className="font-body text-[11px] text-on-glass-surface/80 mt-0.5">
            {globalTxCount} transaksi selesai
          </p>
        </div>

        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm">
          <p className="font-body text-label-sm text-light-on-surface-variant">Toko Utama (Lunas)</p>
          <p className="font-mono text-title-lg text-light-primary font-semibold tabular-nums mt-1">
            <AnimatedKpiCounter value={storeLunasRevenue} format={formatRp} durationMs={1050} />
          </p>
          <p className="font-body text-[11px] text-light-on-surface-variant mt-0.5">
            {storeLunasOrders.length} pesanan lunas
          </p>
        </div>

        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm">
          <p className="font-body text-label-sm text-light-on-surface-variant">Kasir Semua Mitra</p>
          <p className="font-mono text-title-lg text-emerald-700 font-semibold tabular-nums mt-1">
            <AnimatedKpiCounter value={mitraRevenue} format={formatRp} durationMs={1050} />
          </p>
          <p className="font-body text-[11px] text-light-on-surface-variant mt-0.5">
            {filteredMitraOrders.length} transaksi · Diskon {formatRp(mitraDiscount)}
          </p>
        </div>

        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 shadow-sm">
          <p className="font-body text-label-sm text-emerald-900">Laba Kotor Mitra</p>
          <p className="font-mono text-title-lg text-emerald-800 font-semibold tabular-nums mt-1">
            <AnimatedKpiCounter value={mitraProfit} format={formatRp} durationMs={1050} />
          </p>
          <p className="font-body text-[11px] text-emerald-700 mt-0.5">
            Margin: {mitraMarginPct}% · HPP {formatRp(mitraCost)}
          </p>
        </div>

        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm">
          <p className="font-body text-label-sm text-light-on-surface-variant">PPN, Ongkir &amp; Booking</p>
          <p className="font-mono text-title-lg text-light-on-surface font-semibold tabular-nums mt-1">
            <AnimatedKpiCounter value={globalPpn} format={formatRp} durationMs={1000} />
          </p>
          <p className="font-body text-[11px] text-light-on-surface-variant mt-0.5">
            Ongkir: {formatRp(storeShippingFee)} · Booking: {formatRp(storeBookingRevenue)}
          </p>
        </div>
      </div>

      {/* Contribution Split + Combined Stacked Daily Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3">
          <h3 className="font-headline text-title-md">Kontribusi Sumber &amp; Channel</h3>
          <div className="w-full h-3.5 rounded-full overflow-hidden bg-light-surface-container-high flex">
            {globalRevenue > 0 && (
              <>
                <div
                  className="h-full bg-light-primary"
                  style={{ width: `${storeSharePct}%` }}
                  title={`Toko Utama ${storeSharePct}%`}
                />
                <div
                  className="h-full bg-emerald-600"
                  style={{ width: `${mitraSharePct}%` }}
                  title={`Mitra ${mitraSharePct}%`}
                />
              </>
            )}
          </div>
          <div className="flex justify-between font-body text-[11px] text-light-on-surface-variant">
            <span>Toko Utama: {storeSharePct}%</span>
            <span>Mitra Vendor: {mitraSharePct}%</span>
          </div>

          <div className="flex flex-col gap-2 pt-1 border-t border-light-outline-variant/40">
            {channelBreakdown.length === 0 ? (
              <p className="font-body text-label-sm text-light-on-surface-variant py-4 text-center">
                Belum ada transaksi lunas pada periode ini.
              </p>
            ) : (
              channelBreakdown.map((ch) => (
                <div
                  key={ch.label}
                  className="flex items-center justify-between gap-2 rounded-lg bg-light-surface-container-low px-3 py-2 font-body text-label-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${ch.color} shrink-0`} />
                    <div>
                      <p className="font-semibold text-light-on-surface">{ch.label}</p>
                      <p className="text-[11px] text-light-on-surface-variant">{ch.count} nota</p>
                    </div>
                  </div>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatRp(ch.revenue)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-8 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-headline text-title-md">
              Tren Omzet Harian Gabungan (Toko + Mitra)
            </h3>
            <div className="flex items-center gap-3 font-body text-[11px]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-light-primary" />
                Toko Utama
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />
                Mitra Vendor
              </span>
            </div>
          </div>

          {dailyTrend.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-10 font-body text-label-sm text-light-on-surface-variant">
              Belum ada data penjualan gabungan pada periode ini.
            </div>
          ) : (
            <div className="overflow-x-auto pb-1">
              <div className="min-w-[360px] h-48 flex items-end gap-2 pt-6 px-1 border-b border-light-outline-variant/60">
                {dailyTrend.map((day) => {
                  const total = day.storeRev + day.mitraRev;
                  const storeH = Math.round((day.storeRev / maxDailyTotal) * 100);
                  const mitraH = Math.round((day.mitraRev / maxDailyTotal) * 100);
                  return (
                    <div
                      key={day.dateKey}
                      className="flex-1 flex flex-col items-center justify-end h-full gap-1 group"
                      title={`${day.label} • Total: ${formatRp(total)} (Toko: ${formatRp(day.storeRev)} | Mitra: ${formatRp(day.mitraRev)})`}
                    >
                      <span className="font-mono text-[10px] text-light-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                        {formatRp(total).replace('Rp ', '')}
                      </span>
                      <div className="w-full max-w-[38px] flex flex-col-reverse items-stretch justify-start flex-1">
                        {day.storeRev > 0 && (
                          <div
                            className="w-full bg-light-primary transition-all rounded-b-sm"
                            style={{ height: `${Math.max(4, storeH)}%` }}
                          />
                        )}
                        {day.mitraRev > 0 && (
                          <div
                            className="w-full bg-emerald-600 transition-all rounded-t-sm"
                            style={{ height: `${Math.max(4, mitraH)}%` }}
                          />
                        )}
                      </div>
                      <span className="font-body text-[10px] text-light-on-surface-variant whitespace-nowrap pt-1">
                        {day.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Per-Mitra Performance Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3">
          <h3 className="font-headline text-title-md">
            Performa Penjualan Per Mitra ({mitraBreakdown.length})
          </h3>
          {mitraBreakdown.length === 0 ? (
            <p className="font-body text-label-sm text-light-on-surface-variant py-6 text-center">
              Belum ada transaksi Kasir Mitra pada periode ini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse font-body text-label-sm">
                <thead>
                  <tr className="border-b border-light-outline-variant/60 text-light-on-surface-variant">
                    <th className="py-2 pr-3 font-semibold">Usaha Mitra</th>
                    <th className="py-2 px-2 font-semibold text-right">Nota</th>
                    <th className="py-2 px-2 font-semibold text-right">Qty</th>
                    <th className="py-2 px-2 font-semibold text-right">Omzet</th>
                    <th className="py-2 px-2 font-semibold text-right">Modal</th>
                    <th className="py-2 pl-2 font-semibold text-right">Laba</th>
                  </tr>
                </thead>
                <tbody>
                  {mitraBreakdown.map((m) => (
                    <tr
                      key={m.mitraId}
                      className="border-b border-light-outline-variant/30 hover:bg-light-surface-container-low/60"
                    >
                      <td className="py-2.5 pr-3 font-semibold text-light-on-surface">
                        {m.mitraName}
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums text-right">
                        {m.transactions}
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums text-right">
                        {m.itemsSold}
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums text-right text-light-primary font-semibold">
                        {formatRp(m.revenue)}
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums text-right text-light-on-surface-variant">
                        {formatRp(m.cost)}
                      </td>
                      <td
                        className={`py-2.5 pl-2 font-mono tabular-nums text-right font-semibold ${
                          m.profit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatRp(m.profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="xl:col-span-5 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3">
          <h3 className="font-headline text-title-md">Produk Mitra Terlaris</h3>
          {topMitraProducts.length === 0 ? (
            <p className="font-body text-label-sm text-light-on-surface-variant py-6 text-center">
              Belum ada penjualan produk Mitra.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {topMitraProducts.map((p, idx) => (
                <div
                  key={p.key}
                  className="flex items-center justify-between gap-2 rounded-lg bg-light-surface-container-low px-3 py-2 font-body text-label-sm"
                >
                  <div className="min-w-0 flex-1 flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-light-primary/15 text-light-primary font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold text-light-on-surface truncate">{p.name}</p>
                      <p className="text-[11px] text-light-on-surface-variant truncate">
                        {p.mitraName} · {p.qty} unit terjual
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono font-semibold text-light-primary tabular-nums">
                      {formatRp(p.revenue)}
                    </p>
                    <p className="font-mono text-[11px] text-emerald-700 tabular-nums">
                      Laba {formatRp(p.profit)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Unified Transactions Table */}
      <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-headline text-title-md">
            Daftar Transaksi Gabungan ({unifiedRows.length})
          </h3>
          <label className="inline-flex items-center gap-2 font-body text-label-sm text-light-on-surface-variant cursor-pointer">
            <input
              type="checkbox"
              checked={includeBookingInTable}
              onChange={(e) => setIncludeBookingInTable(e.target.checked)}
            />
            <span>Tampilkan order Booking (belum lunas)</span>
          </label>
        </div>

        {unifiedRows.length === 0 ? (
          <p className="font-body text-label-sm text-light-on-surface-variant py-6 text-center">
            Tidak ada transaksi yang sesuai filter periode atau pencarian.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse font-body text-label-sm">
              <thead>
                <tr className="border-b border-light-outline-variant/60 text-light-on-surface-variant">
                  <th className="py-2 pr-3 font-semibold">No. Transaksi</th>
                  <th className="py-2 px-2 font-semibold">Sumber</th>
                  <th className="py-2 px-2 font-semibold">Channel</th>
                  <th className="py-2 px-2 font-semibold">Waktu</th>
                  <th className="py-2 px-2 font-semibold">Pelanggan</th>
                  <th className="py-2 px-2 font-semibold">Status</th>
                  <th className="py-2 px-2 font-semibold text-right">PPN</th>
                  <th className="py-2 pl-2 font-semibold text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {unifiedRows.slice(0, 100).map((r) => (
                  <tr
                    key={`${r.source}-${r.id}`}
                    className="border-b border-light-outline-variant/30 hover:bg-light-surface-container-low/60"
                  >
                    <td className="py-2.5 pr-3 font-mono text-light-primary font-semibold whitespace-nowrap">
                      {r.id}
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap font-medium">
                      {r.sourceLabel}
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] ${
                          r.source === 'mitra'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-light-surface-container-high text-light-on-surface'
                        }`}
                      >
                        {r.channelLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-light-on-surface-variant whitespace-nowrap">
                      {r.createdAt}
                    </td>
                    <td className="py-2.5 px-2">{r.customerName}</td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] border ${
                          r.status === 'Lunas'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 font-mono tabular-nums text-right text-light-on-surface-variant">
                      {formatRp(r.ppn)}
                    </td>
                    <td className="py-2.5 pl-2 font-mono tabular-nums text-right font-semibold">
                      {formatRp(r.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
