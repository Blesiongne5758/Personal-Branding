import { MitraOrderRecord, OrderRecord } from '../types/atelier';

export type ReportPeriod = 'all' | 'today' | '7d' | '30d' | 'month' | 'custom';

export const REPORT_PERIOD_OPTIONS: Array<{ id: ReportPeriod; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'today', label: 'Hari Ini' },
  { id: '7d', label: '7 Hari' },
  { id: '30d', label: '30 Hari' },
  { id: 'month', label: 'Bulan Ini' },
  { id: 'custom', label: 'Rentang' },
];

const ID_MONTH_MAP: Record<string, number> = {
  jan: 0,
  januari: 0,
  feb: 1,
  februari: 1,
  mar: 2,
  maret: 2,
  apr: 3,
  april: 3,
  mei: 4,
  may: 4,
  jun: 5,
  juni: 5,
  jul: 6,
  juli: 6,
  agu: 7,
  ags: 7,
  agustus: 7,
  aug: 7,
  sep: 8,
  sept: 8,
  september: 8,
  okt: 9,
  oktober: 9,
  oct: 9,
  nov: 10,
  november: 10,
  des: 11,
  desember: 11,
  dec: 11,
};

function startOfLocalDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
}

function endOfLocalDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime();
}

export function parseOrderDateMs(createdAt?: string, fallbackTimestamp?: number): number | null {
  if (typeof fallbackTimestamp === 'number' && Number.isFinite(fallbackTimestamp) && fallbackTimestamp > 0) {
    return fallbackTimestamp;
  }
  if (!createdAt || typeof createdAt !== 'string') return null;
  const raw = createdAt.trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  const now = new Date();

  const timeMatch = lower.match(/(\d{1,2})[:.](\d{2})/);
  const hh = timeMatch ? Math.min(23, Number(timeMatch[1])) : 12;
  const mm = timeMatch ? Math.min(59, Number(timeMatch[2])) : 0;

  if (lower.includes('hari ini') || lower.includes('baru saja')) {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm).getTime();
  }
  if (lower.includes('kemarin')) {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, hh, mm).getTime();
  }
  const daysAgoMatch = lower.match(/(\d+)\s*hari\s*lalu/);
  if (daysAgoMatch) {
    const days = Number(daysAgoMatch[1]);
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, hh, mm).getTime();
  }

  // Format: "04 Des 2026 · 08:30" or "26 Desember 2026"
  const idDateMatch = lower.match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
  if (idDateMatch) {
    const day = Number(idDateMatch[1]);
    const month = ID_MONTH_MAP[idDateMatch[2]];
    const year = Number(idDateMatch[3]);
    if (month !== undefined && day >= 1 && day <= 31 && year >= 2000 && year <= 2100) {
      return new Date(year, month, day, hh, mm).getTime();
    }
  }

  // Format: "26/12/2026" or "26-12-2026"
  const slashMatch = raw.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]) - 1;
    const year = Number(slashMatch[3]);
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return new Date(year, month, day, hh, mm).getTime();
    }
  }

  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export function isTimestampInPeriod(
  ts: number | null,
  period: ReportPeriod,
  customStart?: string,
  customEnd?: string
): boolean {
  if (period === 'all') return true;
  if (ts === null) return false;
  const now = new Date();

  if (period === 'today') {
    return ts >= startOfLocalDay(now) && ts <= endOfLocalDay(now);
  }
  if (period === '7d') {
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    return ts >= startOfLocalDay(from) && ts <= endOfLocalDay(now);
  }
  if (period === '30d') {
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
    return ts >= startOfLocalDay(from) && ts <= endOfLocalDay(now);
  }
  if (period === 'month') {
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    return ts >= startOfLocalDay(from) && ts <= endOfLocalDay(now);
  }
  if (period === 'custom') {
    let ok = true;
    if (customStart) {
      const startDate = new Date(`${customStart}T00:00:00`);
      if (!Number.isNaN(startDate.getTime()) && ts < startDate.getTime()) ok = false;
    }
    if (customEnd) {
      const endDate = new Date(`${customEnd}T23:59:59.999`);
      if (!Number.isNaN(endDate.getTime()) && ts > endDate.getTime()) ok = false;
    }
    return ok;
  }
  return true;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function toDateKeyAndLabel(ts: number): { dateKey: string; label: string } {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return {
    dateKey: `${y}-${m}-${day}`,
    label: `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`,
  };
}

export function extractStoreOrderChannel(order: OrderRecord): 'Kasir POS' | 'Booking' | 'Jastip' | 'Toko Online' {
  if (order.orderType === 'booking') return 'Booking';
  if (order.orderType === 'jastip') return 'Jastip';
  const idUpper = (order.id || '').toUpperCase();
  const payLower = (order.payment || '').toLowerCase();
  if (idUpper.startsWith('POS-') || idUpper.startsWith('KSR-') || payLower.includes('kasir') || payLower.includes('tunai')) {
    return 'Kasir POS';
  }
  return 'Toko Online';
}

export function extractStoreOrderPpnAmount(order: OrderRecord): number {
  const lines = Array.isArray(order.items) ? order.items : [];
  for (const line of lines) {
    if (/ppn/i.test(line)) {
      const match = line.match(/rp\s*([\d.,]+)/i);
      if (match) {
        const cleaned = match[1].replace(/[.,]/g, '');
        const num = Number(cleaned);
        if (Number.isFinite(num) && num >= 0 && num < order.total) {
          return num;
        }
      }
    }
  }
  return 0;
}

export interface ProductSalesRow {
  key: string;
  name: string;
  sku: string;
  qty: number;
  revenue: number;
  cost: number;
  profit: number;
}

export interface MitraReportSummary {
  totalRevenue: number;
  totalCost: number;
  grossProfit: number;
  marginPercent: number;
  totalTransactions: number;
  totalItemsSold: number;
  totalDiscount: number;
  totalPpn: number;
  avgOrderValue: number;
  tunaiRevenue: number;
  tunaiCount: number;
  nonTunaiRevenue: number;
  nonTunaiCount: number;
  topProducts: ProductSalesRow[];
  dailyTrend: Array<{ dateKey: string; label: string; revenue: number; profit: number; count: number }>;
}

export function computeMitraReportSummary(orders: MitraOrderRecord[]): MitraReportSummary {
  let totalRevenue = 0;
  let totalCost = 0;
  let totalItemsSold = 0;
  let totalDiscount = 0;
  let totalPpn = 0;
  let tunaiRevenue = 0;
  let tunaiCount = 0;
  let nonTunaiRevenue = 0;
  let nonTunaiCount = 0;

  const prodMap = new Map<string, ProductSalesRow>();
  const dayMap = new Map<string, { dateKey: string; label: string; revenue: number; profit: number; count: number }>();

  for (const ord of orders) {
    totalRevenue += ord.total;
    totalDiscount += ord.discountAmount || 0;
    totalPpn += ord.ppnAmount || 0;

    if (ord.paymentMethod === 'Non Tunai') {
      nonTunaiRevenue += ord.total;
      nonTunaiCount += 1;
    } else {
      tunaiRevenue += ord.total;
      tunaiCount += 1;
    }

    let orderCost = 0;
    for (const item of ord.items) {
      const itemCost = item.costPrice * item.qty;
      const itemProfit = item.lineTotal - itemCost;
      orderCost += itemCost;
      totalItemsSold += item.qty;

      const key = item.productId || item.sku || item.name;
      const prev = prodMap.get(key);
      if (prev) {
        prev.qty += item.qty;
        prev.revenue += item.lineTotal;
        prev.cost += itemCost;
        prev.profit += itemProfit;
      } else {
        prodMap.set(key, {
          key,
          name: item.name,
          sku: item.sku || '-',
          qty: item.qty,
          revenue: item.lineTotal,
          cost: itemCost,
          profit: itemProfit,
        });
      }
    }
    totalCost += orderCost;

    const ts = parseOrderDateMs(ord.createdAt, ord.timestamp) ?? Date.now();
    const { dateKey, label } = toDateKeyAndLabel(ts);
    const dayProfit = Math.max(0, ord.total - (ord.ppnAmount || 0)) - orderCost;
    const prevDay = dayMap.get(dateKey);
    if (prevDay) {
      prevDay.revenue += ord.total;
      prevDay.profit += dayProfit;
      prevDay.count += 1;
    } else {
      dayMap.set(dateKey, { dateKey, label, revenue: ord.total, profit: dayProfit, count: 1 });
    }
  }

  const netBeforePpn = totalRevenue - totalPpn;
  const grossProfit = netBeforePpn - totalCost;
  const marginPercent =
    netBeforePpn > 0 ? Math.round((grossProfit / netBeforePpn) * 1000) / 10 : 0;

  return {
    totalRevenue,
    totalCost,
    grossProfit,
    marginPercent,
    totalTransactions: orders.length,
    totalItemsSold,
    totalDiscount,
    totalPpn,
    avgOrderValue: orders.length > 0 ? Math.round(totalRevenue / orders.length) : 0,
    tunaiRevenue,
    tunaiCount,
    nonTunaiRevenue,
    nonTunaiCount,
    topProducts: Array.from(prodMap.values()).sort((a, b) => b.revenue - a.revenue),
    dailyTrend: Array.from(dayMap.values())
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(-14),
  };
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportSafeCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
