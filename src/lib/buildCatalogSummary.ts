import type { ActiveHolidayCelebration } from '../data/holidayThemes';
import type {
  ApkSettings,
  Branch,
  CalendarEventItem,
  CartItem,
  CustomMapDestination,
  DiaryPost,
  DiscountVoucher,
  JastipTrip,
  MapApiSettings,
  MovieItem,
  OrderRecord,
  PaymentSettings,
  PrelovedItem,
  Product,
  ShippingCourier,
  ShippingSettings,
  TvChannelItem,
  WebappThemePreset,
} from '../types/atelier';
import { buildCartContextLines } from '../utils/cartSummary';
import { buildSalesContextLines } from '../utils/salesSummary';

interface CatalogSummaryInput {
  includeCatalogContext: boolean;
  products: Product[];
  preloved: PrelovedItem[];
  trips: JastipTrip[];
  branches?: Branch[];
  diaryPosts: DiaryPost[];
  calendarEvents: CalendarEventItem[];
  movies: MovieItem[];
  tvChannels: TvChannelItem[];
  customMapDestinations?: CustomMapDestination[];
  orders?: OrderRecord[];
  activeTheme: WebappThemePreset;
  activeHolidayCelebration: ActiveHolidayCelebration | null;
  mapSettings: MapApiSettings;
  apkSettings: ApkSettings;
  paymentSettings: PaymentSettings;
  mapProviderLabel?: string;
  isAdminAuthed?: boolean;
  activeRoleLabel?: string;
  cart?: CartItem[];
  promoCode?: string;
  discountVouchers?: DiscountVoucher[];
  shippingCouriers?: ShippingCourier[];
  shippingSettings?: ShippingSettings;
  formatRp: (amount: number) => string;
}

export function buildAtelierCatalogSummary(input: CatalogSummaryInput): string {
  if (!input.includeCatalogContext) return '';

  const branchNameById = new Map<string, string>();
  for (const br of input.branches || []) {
    if (br.active) {
      branchNameById.set(br.id, br.city ? `${br.name} (${br.city})` : br.name);
    }
  }

  const rawActiveProducts = input.products.filter((p) => p.active !== false);
  const useCompactProductLine = rawActiveProducts.length > 180;
  const activeProducts = rawActiveProducts.map((p) => {
    const details: string[] = [
      `[ID:${p.id}${p.sku ? ` · SKU:${p.sku}` : ''}] ${p.name} (${p.catLabel} / ${p.sub})`,
      input.formatRp(p.price),
      `${p.availability === 'preorder' ? 'Pre-Order' : 'Ready Stock'} (Stok: ${p.stock})`,
    ];
    if (!useCompactProductLine) {
      if (p.editionLabel) details.push(`Edisi: ${p.editionLabel}`);
      if (p.material) details.push(`Bahan: ${p.material}`);
      if (p.dimensions) details.push(`Ukuran: ${p.dimensions}`);
      if (p.variants && p.variants.length > 0) details.push(`Varian: ${p.variants.join(', ')}`);
      if (p.careNote) details.push(`Perawatan: ${p.careNote}`);
      if (p.rating) details.push(`Rating: ${p.rating} (${p.reviews} ulasan)`);
      if (p.branchStocks && typeof p.branchStocks === 'object') {
        const branchList = Object.entries(p.branchStocks)
          .filter(([, q]) => q > 0)
          .map(([bid, q]) => `${branchNameById.get(bid) || bid}:${q}`);
        if (branchList.length > 0) details.push(`Cabang: ${branchList.join(', ')}`);
      }
      if (p.desc) details.push(`Info: ${p.desc.slice(0, 140)}`);
    } else if (p.variants && p.variants.length > 0) {
      details.push(`Varian: ${p.variants.slice(0, 4).join('/')}`);
    }
    return `- ${details.join(' | ')}`;
  });

  const activePreloved = input.preloved
    .filter((p) => !p.sold)
    .map((p) => `- [PRELOVED ID:${p.id}] ${p.name} (${p.cat}, Kondisi: ${p.cond}) | ${input.formatRp(p.price)} | 1 unit eksklusif`);

  const tripLines = input.trips.map(
    (t) =>
      `- ${t.dest} (${t.dates}, Tutup PO: ${t.closePo}, Tiba: ${t.eta}, Fee: ${input.formatRp(
        t.fee
      )}, Status: ${t.open ? 'Open PO' : 'Segera'})`
  );

  const pubDiaries = input.diaryPosts
    .filter((d) => d.published)
    .slice(0, 6)
    .map((d) => `- ${d.title}${d.location ? ` (${d.location})` : ''}${d.mood ? ` · Mood: ${d.mood}` : ''}`);

  const pubEvents = input.calendarEvents
    .filter((e) => e.published)
    .slice(0, 6)
    .map((e) => `- ${e.startDate}: ${e.title}${e.highlightBadge ? ` [${e.highlightBadge}]` : ''}`);

  const pubMovies = input.movies
    .filter((m) => m.published)
    .slice(0, 8)
    .map((m) => `- ${m.title} (${m.genre}${m.streamUrl ? ` · ${m.streamUrl}` : ''})`);

  const customPins = (input.customMapDestinations || [])
    .slice(0, 8)
    .map((pin) => `- ${pin.name} (${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}) · ${pin.subtitle}`);

  const pubTvCount = input.tvChannels.filter((c) => c.published).length;
  const adminMapLabel = input.mapProviderLabel || input.mapSettings.provider;
  const themeInfo = input.activeHolidayCelebration
    ? `Tema Perayaan Libur Aktif: ${input.activeHolidayCelebration.holidayName} — ${input.activeHolidayCelebration.theme.fashionStyleName} | Cake: ${input.activeHolidayCelebration.theme.cakeTitle} | Little Pony: ${input.activeHolidayCelebration.theme.ponyTitle}`
    : `Tema Webapp Aktif: ${input.activeTheme.name} (${input.activeTheme.subtitle}) | Cake: ${input.activeTheme.cakeTitle} | Little Pony: ${input.activeTheme.ponyTitle}`;

  const salesLines =
    input.isAdminAuthed && Array.isArray(input.orders) ? buildSalesContextLines(input.orders) : [];

  const cartLines = buildCartContextLines({
    cart: input.cart || [],
    promoCode: input.promoCode,
    discountVouchers: input.discountVouchers,
    shippingCouriers: input.shippingCouriers,
    shippingSettings: input.shippingSettings,
  });

  return [
    `STATUS SESI SAAT INI: ${
      input.isAdminAuthed
        ? `${input.activeRoleLabel || 'ADMIN TEROTENTIKASI'} — MODE ASISTEN ADMIN KENDALI PENUH AKTIF (Sesi login admin tetap aktif terus hingga admin menekan Logout. Boleh mengelola seluruh tab admin termasuk laporan penjualan global, pesanan, produk, cabang, ekspedisi, mitra, kasir PPN, marketing, notifikasi, analitik IP/negara, hiburan YouTube, peta Google Maps, dan tema)`
        : 'Pengunjung Publik (Bisa buka semua halaman publik, konsultasi & cari semua produk, kamera perangkat & scan QR; untuk kendali Admin, laporan penjualan, serta pengelolaan toko silakan arahkan ke Login Admin)'
    }.`,
    '',
    ...cartLines,
    ...(salesLines.length > 0 ? ['', ...salesLines] : []),
    '',
    `PRODUK ETALASE & PRODUCT KNOWLEDGE (${activeProducts.length} produk aktif):`,
    ...activeProducts,
    '',
    `KOLEKSI PRELOVED TERSEDIA (${activePreloved.length} unit):`,
    ...activePreloved,
    '',
    'JADWAL JASTIP:',
    ...tripLines,
    '',
    `TEMA FASHION, CAKE & LITTLE PONY SAAT INI: ${themeInfo}`,
    `PETA NAVIGASI PILIHAN ADMIN: ${adminMapLabel} (Zoom default: ${input.mapSettings.defaultZoom}, Layar tetap menyala saat navigasi & standby).`,
    ...(customPins.length > 0 ? ['PIN ALAMAT & KOORDINAT GPS KUSTOM DI MAP:', ...customPins] : []),
    ...(pubDiaries.length > 0 ? ['MY DIARY TERBIT:', ...pubDiaries] : []),
    ...(pubEvents.length > 0 ? ['KALENDER & AGENDA TERBARU:', ...pubEvents] : []),
    ...(pubMovies.length > 0 ? ['HIBURAN MY CHANNEL YOUTUBE:', ...pubMovies] : []),
    `FREE TV LIVE & GAME 4 FUN: ${pubTvCount} saluran TV Live + 6 mini-game (Onet, Tetris, Mario, Pow Pet, Mahjong, Othello).`,
    `DOWNLOAD APP: ${input.apkSettings.appName} v${input.apkSettings.version} (Android APK & iOS Web App + Izin Kamera/Mikrofon/GPS/Notifikasi).`,
    '',
    `PEMBAYARAN: Transfer Bank ${input.paymentSettings.bankName} atau QRIS (${input.paymentSettings.rekHolder}) dengan tombol Unduh QRIS aktif. Kode promo: BUNAWAN10 (diskon 10%). Private Fitting Booking DP Rp 150.000.`,
  ].join('\n');
}
