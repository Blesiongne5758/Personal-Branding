import React, { useMemo, useState } from 'react';
import { AnimatedKpiCounter } from './AnimatedKpiCounter';
import { formatRp } from '../data/initialData';
import { MitraOrderRecord } from '../types/atelier';
import {
  computeMitraReportSummary,
  exportSafeCsv,
  isTimestampInPeriod,
  parseOrderDateMs,
  REPORT_PERIOD_OPTIONS,
  ReportPeriod,
} from '../utils/salesReport';

interface MitraSalesReportViewProps {
  orders: MitraOrderRecord[];
  businessName: string;
  onSelectReceipt?: (order: MitraOrderRecord) => void;
}

export function MitraSalesReportView({
  orders,
  businessName,
  onSelectReceipt,
}: MitraSalesReportViewProps) {
  const [period, setPeriod] = useState<ReportPeriod>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'Tunai' | 'Non Tunai'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((ord) => {
      const ts = parseOrderDateMs(ord.createdAt, ord.timestamp);
      if (!isTimestampInPeriod(ts, period, customStart, customEnd)) return false;
      if (paymentFilter !== 'all' && ord.paymentMethod !== paymentFilter) return false;
      if (!q) return true;
      return (
        ord.id.toLowerCase().includes(q) ||
        ord.customerName.toLowerCase().includes(q) ||
        (ord.cashierName || '').toLowerCase().includes(q) ||
        ord.items.some(
          (it) =>
            it.name.toLowerCase().includes(q) || it.sku.toLowerCase().includes(q)
        )
      );
    });
  }, [orders, period, customStart, customEnd, paymentFilter, searchQuery]);

  const summary = useMemo(() => computeMitraReportSummary(filteredOrders), [filteredOrders]);

  const maxDailyRevenue = useMemo(
    () => Math.max(1, ...summary.dailyTrend.map((d) => d.revenue)),
    [summary.dailyTrend]
  );

  const tunaiSharePct =
    summary.totalRevenue > 0
      ? Math.round((summary.tunaiRevenue / summary.totalRevenue) * 100)
      : 0;
  const nonTunaiSharePct = summary.totalRevenue > 0 ? 100 - tunaiSharePct : 0;

  const handleExportCsv = () => {
    const headers = [
      'No Transaksi',
      'Tanggal',
      'Kasir',
      'Pelanggan',
      'No HP',
      'Metode Bayar',
      'Item Terjual',
      'Subtotal',
      'Diskon',
      'PPN',
      'Total Bayar',
      'Modal (HPP)',
      'Laba Kotor',
    ];
    const rows = filteredOrders.map((ord) => {
      const modal = ord.items.reduce((s, it) => s + it.costPrice * it.qty, 0);
      const net = ord.total - (ord.ppnAmount || 0);
      const laba = net - modal;
      const itemSummary = ord.items.map((it) => `${it.name} x${it.qty}`).join('; ');
      return [
        ord.id,
        ord.createdAt,
        ord.cashierName || 'Pemilik',
        ord.customerName,
        ord.customerPhone || '',
        ord.paymentMethod,
        itemSummary,
        ord.subtotal,
        ord.discountAmount || 0,
        ord.ppnAmount || 0,
        ord.total,
        modal,
        laba,
      ];
    });
    const safeName = businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'mitra';
    exportSafeCsv(`laporan-penjualan-${safeName}-${period}.csv`, headers, rows);
  };

  return (
    <section className="flex flex-col gap-4">
      {/* Header & Controls */}
      <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Laporan Penjualan Mitra
            </h2>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Ringkasan omzet, modal (HPP), laba kotor, PPN, dan produk terlaris khusus {businessName}.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredOrders.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container transition-colors disabled:opacity-45"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>Ekspor CSV</span>
          </button>
        </div>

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
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value as 'all' | 'Tunai' | 'Non Tunai')}
            className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-label-sm"
          >
            <option value="all">Semua Metode Bayar</option>
            <option value="Tunai">Tunai</option>
            <option value="Non Tunai">Non Tunai</option>
          </select>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari no. struk, pelanggan, produk..."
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

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm">
          <p className="font-body text-label-sm text-light-on-surface-variant">Total Omzet</p>
          <p className="font-mono text-title-lg md:text-headline-md text-light-primary font-semibold tabular-nums mt-1">
            <AnimatedKpiCounter value={summary.totalRevenue} format={formatRp} durationMs={1100} />
          </p>
          <p className="font-body text-[11px] text-light-on-surface-variant mt-0.5">
            Rata-rata: {formatRp(summary.avgOrderValue)} / transaksi
          </p>
        </div>

        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm">
          <p className="font-body text-label-sm text-light-on-surface-variant">Total Modal (HPP)</p>
          <p className="font-mono text-title-lg md:text-headline-md text-light-on-surface font-semibold tabular-nums mt-1">
            <AnimatedKpiCounter value={summary.totalCost} format={formatRp} durationMs={1050} />
          </p>
          <p className="font-body text-[11px] text-light-on-surface-variant mt-0.5">
            {summary.totalItemsSold} unit produk terjual
          </p>
        </div>

        <div
          className={`rounded-xl border p-4 shadow-sm ${
            summary.grossProfit >= 0
              ? 'bg-emerald-50 border-emerald-200'
              : 'bg-rose-50 border-rose-200'
          }`}
        >
          <p className="font-body text-label-sm text-light-on-surface-variant">Laba Kotor Bersih</p>
          <p
            className={`font-mono text-title-lg md:text-headline-md font-semibold tabular-nums mt-1 ${
              summary.grossProfit >= 0 ? 'text-emerald-800' : 'text-rose-800'
            }`}
          >
            <AnimatedKpiCounter value={summary.grossProfit} format={formatRp} durationMs={1050} />
          </p>
          <p
            className={`font-body text-[11px] mt-0.5 font-medium ${
              summary.grossProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            Margin: {summary.marginPercent}% (di luar PPN)
          </p>
        </div>

        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm">
          <p className="font-body text-label-sm text-light-on-surface-variant">Transaksi &amp; Pajak</p>
          <p className="font-mono text-title-lg md:text-headline-md text-light-on-surface font-semibold tabular-nums mt-1">
            <AnimatedKpiCounter value={summary.totalTransactions} suffix=" nota" />
          </p>
          <p className="font-body text-[11px] text-light-on-surface-variant mt-0.5">
            PPN: {formatRp(summary.totalPpn)} · Diskon: {formatRp(summary.totalDiscount)}
          </p>
        </div>
      </div>

      {/* Payment Breakdown + Daily Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Metode Pembayaran */}
        <div className="lg:col-span-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3">
          <h3 className="font-headline text-title-md text-light-on-surface">
            Komposisi Metode Pembayaran
          </h3>
          <div className="w-full h-3.5 rounded-full overflow-hidden bg-light-surface-container-high flex">
            {summary.totalRevenue > 0 && (
              <>
                <div
                  className="h-full bg-light-primary transition-all"
                  style={{ width: `${tunaiSharePct}%` }}
                  title={`Tunai ${tunaiSharePct}%`}
                />
                <div
                  className="h-full bg-emerald-600 transition-all"
                  style={{ width: `${nonTunaiSharePct}%` }}
                  title={`Non Tunai ${nonTunaiSharePct}%`}
                />
              </>
            )}
          </div>
          <div className="flex flex-col gap-2 font-body text-label-sm">
            <div className="flex items-center justify-between gap-2 rounded-lg bg-light-surface-container-low p-2.5">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-light-primary shrink-0" />
                <div>
                  <p className="font-semibold text-light-on-surface">Tunai</p>
                  <p className="text-[11px] text-light-on-surface-variant">
                    {summary.tunaiCount} transaksi · {tunaiSharePct}%
                  </p>
                </div>
              </div>
              <span className="font-mono font-semibold tabular-nums">
                {formatRp(summary.tunaiRevenue)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg bg-light-surface-container-low p-2.5">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-emerald-600 shrink-0" />
                <div>
                  <p className="font-semibold text-light-on-surface">Non Tunai</p>
                  <p className="text-[11px] text-light-on-surface-variant">
                    {summary.nonTunaiCount} transaksi · {nonTunaiSharePct}%
                  </p>
                </div>
              </div>
              <span className="font-mono font-semibold tabular-nums">
                {formatRp(summary.nonTunaiRevenue)}
              </span>
            </div>
          </div>
        </div>

        {/* Grafik Tren Harian */}
        <div className="lg:col-span-8 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-headline text-title-md text-light-on-surface">
              Tren Omzet Harian (14 Hari Aktif Terakhir)
            </h3>
            <span className="font-body text-[11px] text-light-on-surface-variant">
              Maks: {formatRp(maxDailyRevenue === 1 ? 0 : maxDailyRevenue)}
            </span>
          </div>

          {summary.dailyTrend.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-10 text-light-on-surface-variant font-body text-label-sm">
              Belum ada data penjualan pada periode ini.
            </div>
          ) : (
            <div className="overflow-x-auto pb-1">
              <div className="min-w-[360px] h-44 flex items-end gap-2 pt-6 px-1 border-b border-light-outline-variant/60">
                {summary.dailyTrend.map((day) => {
                  const hPct = Math.max(8, Math.round((day.revenue / maxDailyRevenue) * 100));
                  return (
                    <div
                      key={day.dateKey}
                      className="flex-1 flex flex-col items-center justify-end h-full gap-1 group"
                      title={`${day.label}: ${formatRp(day.revenue)} (${day.count} nota, laba ${formatRp(day.profit)})`}
                    >
                      <span className="font-mono text-[10px] text-light-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                        {formatRp(day.revenue).replace('Rp ', '')}
                      </span>
                      <div className="w-full flex items-end justify-center flex-1">
                        <div
                          className="w-full max-w-[38px] rounded-t-md bg-light-primary group-hover:bg-emerald-600 transition-all"
                          style={{ height: `${hPct}%` }}
                        />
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

      {/* Top Products */}
      <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3">
        <h3 className="font-headline text-title-md text-light-on-surface">
          Produk Terlaris ({summary.topProducts.length})
        </h3>
        {summary.topProducts.length === 0 ? (
          <p className="font-body text-label-sm text-light-on-surface-variant py-6 text-center">
            Belum ada produk terjual pada periode ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse font-body text-label-sm">
              <thead>
                <tr className="border-b border-light-outline-variant/60 text-light-on-surface-variant">
                  <th className="py-2 pr-3 font-semibold">Produk</th>
                  <th className="py-2 px-2 font-semibold">SKU</th>
                  <th className="py-2 px-2 font-semibold text-right">Qty</th>
                  <th className="py-2 px-2 font-semibold text-right">Omzet</th>
                  <th className="py-2 px-2 font-semibold text-right">Modal</th>
                  <th className="py-2 pl-2 font-semibold text-right">Laba</th>
                </tr>
              </thead>
              <tbody>
                {summary.topProducts.slice(0, 20).map((row) => (
                  <tr
                    key={row.key}
                    className="border-b border-light-outline-variant/30 hover:bg-light-surface-container-low/60"
                  >
                    <td className="py-2.5 pr-3 font-medium text-light-on-surface">{row.name}</td>
                    <td className="py-2.5 px-2 font-mono text-[11px] text-light-on-surface-variant">
                      {row.sku}
                    </td>
                    <td className="py-2.5 px-2 font-mono tabular-nums text-right">{row.qty}</td>
                    <td className="py-2.5 px-2 font-mono tabular-nums text-right text-light-primary font-semibold">
                      {formatRp(row.revenue)}
                    </td>
                    <td className="py-2.5 px-2 font-mono tabular-nums text-right text-light-on-surface-variant">
                      {formatRp(row.cost)}
                    </td>
                    <td
                      className={`py-2.5 pl-2 font-mono tabular-nums text-right font-semibold ${
                        row.profit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatRp(row.profit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detailed Transactions Table */}
      <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-4 shadow-sm flex flex-col gap-3">
        <h3 className="font-headline text-title-md text-light-on-surface">
          Rincian Transaksi ({filteredOrders.length})
        </h3>
        {filteredOrders.length === 0 ? (
          <p className="font-body text-label-sm text-light-on-surface-variant py-6 text-center">
            Tidak ada transaksi yang sesuai filter periode atau pencarian.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse font-body text-label-sm">
              <thead>
                <tr className="border-b border-light-outline-variant/60 text-light-on-surface-variant">
                  <th className="py-2 pr-3 font-semibold">No. Struk</th>
                  <th className="py-2 px-2 font-semibold">Waktu</th>
                  <th className="py-2 px-2 font-semibold">Kasir</th>
                  <th className="py-2 px-2 font-semibold">Pelanggan</th>
                  <th className="py-2 px-2 font-semibold">Metode</th>
                  <th className="py-2 px-2 font-semibold text-right">PPN</th>
                  <th className="py-2 px-2 font-semibold text-right">Total</th>
                  <th className="py-2 pl-2 font-semibold text-right">Laba</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((ord) => {
                  const modal = ord.items.reduce((s, it) => s + it.costPrice * it.qty, 0);
                  const laba = ord.total - (ord.ppnAmount || 0) - modal;
                  return (
                    <tr
                      key={ord.id}
                      onClick={() => onSelectReceipt?.(ord)}
                      className={`border-b border-light-outline-variant/30 hover:bg-light-surface-container-low/70 ${
                        onSelectReceipt ? 'cursor-pointer' : ''
                      }`}
                    >
                      <td className="py-2.5 pr-3 font-mono text-light-primary font-semibold whitespace-nowrap">
                        {ord.id}
                      </td>
                      <td className="py-2.5 px-2 text-light-on-surface-variant whitespace-nowrap">
                        {ord.createdAt}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap text-light-on-surface">
                        {ord.cashierName || 'Pemilik'}
                      </td>
                      <td className="py-2.5 px-2">{ord.customerName}</td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full bg-light-surface-container-high text-[11px]">
                          {ord.paymentMethod}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums text-right text-light-on-surface-variant">
                        {formatRp(ord.ppnAmount || 0)}
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums text-right font-semibold">
                        {formatRp(ord.total)}
                      </td>
                      <td
                        className={`py-2.5 pl-2 font-mono tabular-nums text-right font-semibold ${
                          laba >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatRp(laba)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
