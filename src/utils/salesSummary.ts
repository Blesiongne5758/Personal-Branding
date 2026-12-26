import { formatRp } from '../data/initialData';
import type { OrderRecord } from '../types/atelier';

export interface SalesSummaryReport {
  totalOrders: number;
  lunasCount: number;
  bookingCount: number;
  cartCount: number;
  bookingTypeCount: number;
  jastipCount: number;
  grossRevenue: number;
  lunasRevenue: number;
  pendingRevenue: number;
  avgOrderValue: number;
  todayCount: number;
  todayRevenue: number;
}

export function computeSalesSummary(orders: OrderRecord[]): SalesSummaryReport {
  const list = Array.isArray(orders) ? orders : [];
  let lunasCount = 0;
  let bookingCount = 0;
  let cartCount = 0;
  let bookingTypeCount = 0;
  let jastipCount = 0;
  let grossRevenue = 0;
  let lunasRevenue = 0;
  let pendingRevenue = 0;
  let todayCount = 0;
  let todayRevenue = 0;

  const now = new Date();
  const todayId = now.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
  });
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  for (const order of list) {
    const amount = typeof order.total === 'number' && Number.isFinite(order.total) ? Math.max(0, order.total) : 0;
    grossRevenue += amount;

    if (order.status === 'Lunas') {
      lunasCount += 1;
      lunasRevenue += amount;
    } else {
      bookingCount += 1;
      pendingRevenue += amount;
    }

    if (order.orderType === 'booking') {
      bookingTypeCount += 1;
    } else if (order.orderType === 'jastip') {
      jastipCount += 1;
    } else {
      cartCount += 1;
    }

    const created = (order.createdAt || '').toLowerCase();
    if (
      created.includes('baru saja') ||
      created.includes('hari ini') ||
      created.includes('menit lalu') ||
      created.includes('detik lalu') ||
      created.includes('jam lalu') ||
      created.includes(todayIso) ||
      (todayId && created.includes(todayId.toLowerCase()))
    ) {
      todayCount += 1;
      todayRevenue += amount;
    }
  }

  const totalOrders = list.length;
  const avgOrderValue = totalOrders > 0 ? Math.round(grossRevenue / totalOrders) : 0;

  return {
    totalOrders,
    lunasCount,
    bookingCount,
    cartCount,
    bookingTypeCount,
    jastipCount,
    grossRevenue,
    lunasRevenue,
    pendingRevenue,
    avgOrderValue,
    todayCount,
    todayRevenue,
  };
}

export function buildSalesReportReply(orders: OrderRecord[], focus?: 'today' | 'lunas' | 'booking' | 'all'): string {
  const s = computeSalesSummary(orders);
  if (s.totalOrders === 0) {
    return 'Saat ini belum ada pesanan masuk yang tercatat di sistem Bunawan Atelier. Begitu ada orderan baru masuk, aku langsung ingetin Admin dan para staf ya!';
  }

  if (focus === 'today') {
    return [
      `Rekap pesanan terbaru hari ini di **Bunawan Atelier**:`,
      `• **Pesanan terbaru/hari ini**: ${s.todayCount} pesanan (${formatRp(s.todayRevenue)})`,
      `• **Total keseluruhan**: ${s.totalOrders} pesanan (${formatRp(s.grossRevenue)})`,
      `• **Sudah Lunas**: ${s.lunasCount} (${formatRp(s.lunasRevenue)}) · **Booking**: ${s.bookingCount} (${formatRp(s.pendingRevenue)})`,
    ].join('\n');
  }

  if (focus === 'lunas') {
    return `Total penjualan yang sudah **Lunas** di Bunawan Atelier saat ini ada **${s.lunasCount} pesanan** dengan nilai **${formatRp(s.lunasRevenue)}** dari total **${s.totalOrders} pesanan** (${formatRp(s.grossRevenue)}).`;
  }

  if (focus === 'booking') {
    return `Saat ini ada **${s.bookingCount} pesanan** berstatus **Booking / menunggu konfirmasi** dengan total nilai **${formatRp(s.pendingRevenue)}**.`;
  }

  return [
    `Rekap **Total Penjualan & Pesanan Bunawan Atelier**:`,
    `• **Total Pesanan**: ${s.totalOrders} order (Reguler: ${s.cartCount} · Fitting: ${s.bookingTypeCount} · Jastip: ${s.jastipCount})`,
    `• **Total Nilai Penjualan**: **${formatRp(s.grossRevenue)}**`,
    `• **Sudah Lunas**: ${s.lunasCount} order — **${formatRp(s.lunasRevenue)}**`,
    `• **Menunggu / Booking**: ${s.bookingCount} order — **${formatRp(s.pendingRevenue)}**`,
    `• **Rata-rata per Pesanan**: ${formatRp(s.avgOrderValue)}`,
  ].join('\n');
}

export function buildSalesContextLines(orders: OrderRecord[]): string[] {
  const s = computeSalesSummary(orders);
  return [
    'RINGKASAN PENJUALAN & PESANAN LIVE (KHUSUS ADMIN & STAF):',
    `- Total pesanan: ${s.totalOrders} (Lunas: ${s.lunasCount}, Booking/Menunggu: ${s.bookingCount})`,
    `- Rincian jenis: Reguler/Keranjang ${s.cartCount}, Booking Fitting ${s.bookingTypeCount}, Jastip ${s.jastipCount}`,
    `- Total nilai penjualan: ${formatRp(s.grossRevenue)}`,
    `- Penjualan Lunas: ${formatRp(s.lunasRevenue)} | Potensi Booking: ${formatRp(s.pendingRevenue)}`,
    `- Rata-rata per order: ${formatRp(s.avgOrderValue)}`,
    `- Pesanan terbaru hari ini: ${s.todayCount} (${formatRp(s.todayRevenue)})`,
  ];
}
