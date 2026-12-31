import { formatRp, WEBAPP_THEMES } from '../data/initialData';
import {
  AdminTab,
  CartItem,
  CategoryId,
  DiscountVoucher,
  JastipTrip,
  MovieItem,
  OrderRecord,
  PrelovedItem,
  Product,
  ScreenId,
  ScreenParams,
  ShippingCourier,
  ShippingSettings,
  TvChannelItem,
  WebappThemeId,
} from '../types/atelier';
import { extractYouTubeVideoId, parseDirectGpsCoordinates } from '../lib/externalFashionSearch';
import { extractYouTubePlaylistId } from './youtube';
import { DIRECT_AUDIO_URL_REGEX } from './songAudio';
import { BalqisUniversalAction, HiburanGameId } from './balqisActions';
import {
  buildCartTotalReply,
  findBestCatalogMatch,
  simulateCartWithAddedItem,
} from './cartSummary';
import { buildSalesReportReply } from './salesSummary';

export type StylistVoiceCommand =
  | {
      kind: 'play-youtube';
      screen: 'hiburan';
      params: ScreenParams;
      replyText: string;
      actionLabel: string;
      movieTitle?: string;
    }
  | {
      kind: 'navigate';
      screen: ScreenId;
      params?: ScreenParams;
      replyText: string;
      actionLabel: string;
    }
  | {
      kind: 'search-product';
      screen: 'etalase' | 'detail';
      params: ScreenParams;
      replyText: string;
      actionLabel: string;
      matchedProductIds?: number[];
      preferInlinePreview?: boolean;
    }
  | {
      kind: 'add-comment';
      screen: 'komentar';
      params: ScreenParams;
      showcaseKey: string;
      authorName: string;
      commentText: string;
      replyText: string;
      actionLabel: string;
    }
  | {
      kind: 'app-action';
      screen: ScreenId;
      params?: ScreenParams;
      appAction: BalqisUniversalAction;
      replyText: string;
      actionLabel: string;
      matchedProductIds?: number[];
      stayOnCurrentScreen?: boolean;
    };

export interface FeatureNavigationSuggestion {
  screen: ScreenId;
  params?: ScreenParams;
  label: string;
}

interface ParseVoiceCommandContext {
  products: Product[];
  movies: MovieItem[];
  tvChannels?: TvChannelItem[];
  preloved: PrelovedItem[];
  trips: JastipTrip[];
  orders?: OrderRecord[];
  isAdminAuthed?: boolean;
  cart?: CartItem[];
  promoCode?: string;
  discountVouchers?: DiscountVoucher[];
  shippingCouriers?: ShippingCourier[];
  shippingSettings?: ShippingSettings;
}

const CATEGORY_HINTS: Array<{ catId: CategoryId; label: string; pattern: RegExp }> = [
  {
    catId: 'tas',
    label: 'Tas & Clutch',
    pattern: /\b(tas|clutch|handbag|sling\s*bag|tote)\b/i,
  },
  {
    catId: 'sepatu',
    label: 'Sepatu & Heels',
    pattern: /\b(sepatu|shoes|shoe|heels|sandal|loafers|sneakers|boots)\b/i,
  },
  {
    catId: 'pakaian',
    label: 'Pakaian & Gaun',
    pattern: /\b(pakaian|baju|gaun|dress|blazer|blus|atasan|busana)\b/i,
  },
  {
    catId: 'kecantikan',
    label: 'Kecantikan',
    pattern: /\b(kecantikan|beauty|cosmetics|cosmetic|kosmetik|makeup|skincare|parfum|parfums|lipstik|lipstick|serum)\b/i,
  },
  {
    catId: 'aksesori-kepala',
    label: 'Aksesoris Lainnya',
    pattern: /\b(aksesoris|aksesori|topi|jewelry|jewellery|jewerly|perhiasan|kalung|anting|cincin|bros|tiara)\b/i,
  },
  {
    catId: 'food-cake',
    label: 'Food & Cake',
    pattern: /\b(food|cake|cakes|kue|pastry|dessert|roti)\b/i,
  },
  {
    catId: 'jastip-pony',
    label: 'Jastip Pony',
    pattern: /\b(pony|little pony|boneka pony)\b/i,
  },
];

function detectCategoryHint(text: string): { catId: CategoryId; label: string } | null {
  for (const item of CATEGORY_HINTS) {
    if (item.pattern.test(text)) {
      return { catId: item.catId, label: item.label };
    }
  }
  return null;
}

function stripLeadingPolitePrefix(text: string): string {
  let result = text.trim();
  for (let i = 0; i < 4; i++) {
    const next = result
      .replace(
        /^(?:hai+|halo+|hi+|permisi|tolong|coba|mohon|bisa|boleh|bantu(?:in)?|yuk|ayo|gas(?:keun|pol)?|silakan|silahkan|balqis|stylist|asisten|saya\s+(?:mau|ingin|minta)|aku\s+(?:mau|ingin|minta)|mau|ingin|antar\s+saya|plis|please)\b[\s,.:!?-]*/i,
        ''
      )
      .trim();
    if (next === result) break;
    result = next;
  }
  return result;
}

const HOW_TO_QUESTION_PATTERN =
  /\b(bagaimana|gimana|cara(?:nya)?|petunjuk|panduan|tutorial|fungsi|kegunaan|apa\s+itu|jelaskan|menggunakan|memakai|mengoperasikan|fitur\s+apa\s+saja|semua\s+fitur)\b/i;

const NAV_BOUTIQUE_DESTINATIONS: Array<{
  keywords: RegExp;
  name: string;
  lat: number;
  lng: number;
}> = [
  {
    keywords: /\b(plaza\s*indonesia|menteng)\b/i,
    name: 'Bunawan Private Corner · Plaza Indonesia',
    lat: -6.1938,
    lng: 106.8214,
  },
  {
    keywords: /\b(senayan|senayan\s*city|sency|asia\s*afrika)\b/i,
    name: 'Bunawan Couture Studio · Senayan City',
    lat: -6.2273,
    lng: 106.7975,
  },
  {
    keywords: /\b(kemang|mampang|pickup\s*hub)\b/i,
    name: 'Bunawan Kemang Atelier & Pickup Hub',
    lat: -6.2607,
    lng: 106.8141,
  },
  {
    keywords: /\b(thamrin|flagship|butik\s*utama|bunawan\s*lounge)\b/i,
    name: 'Bunawan Atelier Flagship Lounge',
    lat: -6.1931,
    lng: 106.822,
  },
];

function matchNavigationDestination(
  lowerText: string,
  trips: JastipTrip[]
): { name: string; lat: number; lng: number } | null {
  for (const b of NAV_BOUTIQUE_DESTINATIONS) {
    if (b.keywords.test(lowerText)) {
      return { name: b.name, lat: b.lat, lng: b.lng };
    }
  }
  const tripHit = trips.find(
    (t) =>
      lowerText.includes(t.city.toLowerCase()) ||
      lowerText.includes(t.dest.toLowerCase()) ||
      lowerText.includes(t.key.toLowerCase())
  );
  if (tripHit && Number.isFinite(tripHit.lat) && Number.isFinite(tripHit.lng)) {
    return {
      name: `${tripHit.city} · ${tripHit.dest}`,
      lat: tripHit.lat,
      lng: tripHit.lng,
    };
  }
  return null;
}

const GAME_MATCHERS: Array<{ id: HiburanGameId; label: string; pattern: RegExp }> = [
  { id: 'onet', label: 'Onet', pattern: /\b(onet|connect)\b/i },
  { id: 'tetris', label: 'Tetris', pattern: /\b(tetris|balok)\b/i },
  { id: 'mario', label: 'Mario Bros', pattern: /\b(mario|super\s*mario|mario\s*bros)\b/i },
  { id: 'pow', label: 'Pow Pet', pattern: /\b(pow\s*pet|powpet|peliharaan|pet)\b/i },
  { id: 'mahjong', label: 'Mahjong', pattern: /\b(mahjong)\b/i },
  { id: 'othello', label: 'Othello', pattern: /\b(othello|reversi)\b/i },
];

function detectGameId(lowerText: string): { id: HiburanGameId; label: string } | null {
  for (const g of GAME_MATCHERS) {
    if (g.pattern.test(lowerText)) return { id: g.id, label: g.label };
  }
  return null;
}

const THEME_MATCHERS: Array<{ id: WebappThemeId; pattern: RegExp }> = [
  { id: 'royal-atelier', pattern: /\b(royal\s*atelier|royal|tema\s*default|tema\s*awal)\b/i },
  { id: 'kebaya-joglo-pink', pattern: /\b(kebaya\s*joglo\s*pink|joglo\s*pink)\b/i },
  { id: 'sakura-blush-pink', pattern: /\b(sakura|sakura\s*blush|tema\s*pink)\b/i },
  { id: 'kebaya-joglo-champagne', pattern: /\b(kebaya\s*joglo\s*champagne|champagne|joglo\s*krem)\b/i },
  { id: 'hijab-modern-luxury', pattern: /\b(hijab\s*modern|modern\s*luxury)\b/i },
  { id: 'hijab-karir-office', pattern: /\b(hijab\s*karir|hijab\s*office|hijab\s*kantor)\b/i },
  { id: 'non-hijab-karir-office', pattern: /\b(non[\s-]*hijab\s*karir|karir\s*office)\b/i },
  { id: 'paris-haute-couture', pattern: /\b(paris\s*haute|haute\s*couture|tema\s*paris)\b/i },
  { id: 'korean-street-chic', pattern: /\b(korean|korea|street\s*chic|tema\s*korea)\b/i },
  { id: 'resort-old-money', pattern: /\b(resort|old\s*money)\b/i },
];

function detectThemeTarget(lowerText: string): { id: WebappThemeId; name: string } | null {
  for (const t of THEME_MATCHERS) {
    if (t.pattern.test(lowerText)) {
      return { id: t.id, name: WEBAPP_THEMES[t.id]?.name || t.id };
    }
  }
  return null;
}

const ADMIN_TAB_MATCHERS: Array<{ tab: AdminTab; label: string; pattern: RegExp }> = [
  { tab: 'notifications', label: 'Notifikasi Admin & Staf', pattern: /\b(notifikasi\s*(?:admin|staf|staff|mitra)|notif\s*(?:admin|staf|staff|mitra)|inbox\s*(?:admin|staf|staff)|pengingat\s*order)\b/i },
  { tab: 'sales-report', label: 'Laporan Penjualan Global', pattern: /\b(laporan\s*penjualan|rekap\s*penjualan|omzet\s*global|laporan\s*global|grafik\s*penjualan)\b/i },
  { tab: 'analytics', label: 'Analitik & Log Pengunjung', pattern: /\b(analitik|statistik|pengunjung|traffic|log\s*ip|log\s*admin)\b/i },
  { tab: 'orders', label: 'Pesanan Masuk', pattern: /\b(pesanan\s*(?:admin|staf|staff|masuk)|order\s*(?:admin|staf|staff|masuk)|daftar\s*order|validasi\s*pesanan|orderan\s*baru)\b/i },
  { tab: 'whatsapp', label: 'WhatsApp & Balqis CS', pattern: /\b(whatsapp\s*(?:admin|web|cs|balqis|bisnis|business)?|tab\s*whatsapp|wa\s*(?:admin|web|cs|bisnis|business)|pesan\s*whatsapp|bukti\s*bayar\s*wa)\b/i },
  { tab: 'products', label: 'Kelola Produk', pattern: /\b(produk\s*(?:admin|staf|staff|mitra)|kelola\s*produk|tambah\s*produk|katalog\s*(?:admin|staf|mitra))\b/i },
  { tab: 'branches', label: 'Cabang & Stok', pattern: /\b(cabang|stok\s*cabang|kelola\s*cabang|multi\s*cabang)\b/i },
  { tab: 'shipping', label: 'Ekspedisi & Pengiriman', pattern: /\b(ekspedisi|kurir|pengiriman\s*admin|kelola\s*ekspedisi|kelola\s*kurir|kelola\s*pengiriman)\b/i },
  { tab: 'mitra', label: 'Mitra & Vendor', pattern: /\b(kelola\s*mitra|verifikasi\s*mitra|data\s*mitra|produk\s*mitra|akun\s*mitra|mitra\s*vendor|vendor)\b/i },
  { tab: 'kasir-qr', label: 'Kasir QR POS', pattern: /\b(kasir|pos|kasir\s*qr|kasir\s*digital|cetak\s*qr)\b/i },
  { tab: 'marketing', label: 'Marketing & Voucher', pattern: /\b(marketing|voucher|kupon|promo\s*admin|live\s*tiktok|tiktok\s*live)\b/i },
  { tab: 'preloved', label: 'Kelola Preloved', pattern: /\b(preloved\s*(?:admin|staf|staff)|kelola\s*preloved)\b/i },
  { tab: 'jastip', label: 'Kelola Trip & Jastip', pattern: /\b(jastip\s*(?:admin|staf|staff|mitra)|trip\s*(?:admin|staf|staff)|kelola\s*jastip|kelola\s*trip)\b/i },
  { tab: 'movies', label: 'Kelola Hiburan & TV', pattern: /\b(tv\s*admin|film\s*admin|hiburan\s*admin|kelola\s*(?:tv|channel|hiburan))\b/i },
  { tab: 'diary', label: 'Kelola My Diary', pattern: /\b(diary\s*admin|kelola\s*diary)\b/i },
  { tab: 'calendar', label: 'Kelola Kalender', pattern: /\b(kalender\s*admin|kelola\s*kalender)\b/i },
  { tab: 'payment', label: 'Pembayaran & QRIS', pattern: /\b(rekening\s*(?:admin|butik)|setting\s*qris|pembayaran\s*admin|kelola\s*qris)\b/i },
  { tab: 'integrations', label: 'Integrasi Peta & WS', pattern: /\b(integrasi|setting\s*peta|websocket)\b/i },
  { tab: 'apk-apps', label: 'APK & Branding Apps', pattern: /\b(apk\s*admin|upload\s*apk|branding\s*apps|klien\s*app|permintaan\s*(?:klien|aplikasi))\b/i },
  { tab: 'ai', label: 'Pengaturan Balqis AI', pattern: /\b(setting\s*ai|pengaturan\s*balqis|setting\s*balqis|kelola\s*balqis)\b/i },
  { tab: 'theme', label: 'Tema & Libur Nasional', pattern: /\b(tema\s*admin|tema\s*libur|animasi\s*libur|kelola\s*tema)\b/i },
  { tab: 'team', label: 'Tim, Staf & Akses', pattern: /\b(tim\s*(?:admin|staf|staff)|halaman\s*(?:staf|staff)|fitur\s*(?:staf|staff)|portal\s*(?:staf|staff)|akun\s*(?:tim|staf|staff)|kelola\s*(?:tim|staf|staff|karyawan)|\bkaryawan\b|\bstaf\b|\bstaff\b)\b/i },
  { tab: 'profile', label: 'Profil & Sandi Admin', pattern: /\b(profil\s*(?:admin|staf|staff|mitra)|ganti\s*sandi)\b/i },
];

function findMatchingProductOrPreloved(
  rawQuery: string,
  products: Product[],
  preloved: PrelovedItem[]
): { product?: Product; preloved?: PrelovedItem; matchedVariant?: string } {
  const best = findBestCatalogMatch(rawQuery, products, preloved);
  if (best.product) {
    return { product: best.product, matchedVariant: best.matchedVariant };
  }
  if (best.preloved) {
    return { preloved: best.preloved };
  }
  const catHint = detectCategoryHint(rawQuery.trim().toLowerCase());
  if (catHint) {
    const catProd = products.find((p) => p.active && p.catId === catHint.catId);
    if (catProd) {
      return { product: catProd, matchedVariant: catProd.variants[0] || 'Signature' };
    }
  }
  return {};
}

function resolveScreenTarget(
  lowerText: string,
  ctx: Pick<ParseVoiceCommandContext, 'trips' | 'isAdminAuthed'>
): FeatureNavigationSuggestion | null {
  if (/\b(free\s*tv|tv\s*live|siaran\s*tv|nonton\s*tv|live\s*tv|tv\s*gratis|televisi)\b/i.test(lowerText)) {
    return {
      screen: 'hiburan',
      params: { hiburanMode: 'tv', autoPlay: true },
      label: 'Buka Free TV Live',
    };
  }
  const gameHit = detectGameId(lowerText);
  if (gameHit || /\b(game|game\s*4\s*fun|permainan|arcade)\b/i.test(lowerText)) {
    return {
      screen: 'hiburan',
      params: { hiburanMode: 'games', gameId: gameHit?.id },
      label: gameHit ? `Main Game ${gameHit.label}` : 'Buka Game 4 Fun',
    };
  }
  if (/\b(hiburan|streaming|my\s*channel|youtube)\b/i.test(lowerText)) {
    return {
      screen: 'hiburan',
      params: { hiburanMode: 'movies', autoPlay: true },
      label: 'Buka Halaman Hiburan',
    };
  }
  if (/\b(high\s*value|branded|circle\s*spin|3d|atelier\s*3d|showroom\s*3d|ruang\s*3d|showroom|galeri\s*3d)\b/i.test(lowerText)) {
    return {
      screen: '3d-showroom',
      label: 'Buka High Value & Branded 3D',
    };
  }
  if (/\b(live\s*voice|panggilan\s*suara|voice\s*call|telepon\s*balqis|bicara\s*langsung|telpon\s*balqis)\b/i.test(lowerText)) {
    return {
      screen: 'ai-assistant',
      params: { aiMode: 'live' },
      label: 'Buka Live Voice Call Balqis',
    };
  }
  if (/\b(chat\s*balqis|halaman\s*ai|halaman\s*balqis|my\s*ai|ai\s*stylist|ai\s*assistant|asisten\s*ai|ruang\s*chat|chat\s*ai)\b/i.test(lowerText)) {
    return {
      screen: 'ai-assistant',
      params: { aiMode: 'text' },
      label: 'Buka Halaman Balqis AI',
    };
  }
  const adminTabHit = ADMIN_TAB_MATCHERS.find((m) => m.pattern.test(lowerText));
  if (
    adminTabHit ||
    /\b(login\s*(?:admin|staf|staff|mitra)|dasbor\s*(?:admin|staf|staff|mitra)|dashboard\s*(?:admin|staf|staff|mitra)|portal\s*(?:admin|staf|staff|mitra)|panel\s*(?:admin|staf|staff|mitra)|halaman\s*(?:admin|staf|staff|mitra)|fitur\s*(?:admin|staf|staff|mitra)|menu\s*(?:admin|staf|staff|mitra)|\badmin\b|\bmitra\b|\bstaf\b|\bstaff\b)\b/i.test(
      lowerText
    )
  ) {
    const resolvedTab: AdminTab | undefined =
      adminTabHit?.tab || (/\bmitra|vendor\b/i.test(lowerText) ? 'mitra' : /\bstaf|staff\b/i.test(lowerText) ? 'team' : undefined);
    const resolvedLabel =
      adminTabHit?.label || (resolvedTab === 'mitra' ? 'Mitra & Vendor' : resolvedTab === 'team' ? 'Tim & Staf' : 'Dasbor Admin');
    return ctx.isAdminAuthed
      ? {
          screen: 'admin',
          params: resolvedTab ? { adminTab: resolvedTab } : undefined,
          label: `Buka ${resolvedLabel}`,
        }
      : {
          screen: 'login-admin',
          params: resolvedTab ? { adminTab: resolvedTab } : undefined,
          label: `Login Admin / Staf (${resolvedLabel})`,
        };
  }
  if (/\b(keranjang|cart|tas\s*belanja|promo\s*bunawan10|kode\s*promo)\b/i.test(lowerText)) {
    return {
      screen: 'cart',
      label: 'Buka Keranjang Belanja',
    };
  }
  if (/\b(daftar\s*pemesan|data\s*pemesan|pesanan\s*saya|status\s*pesanan|riwayat\s*pesanan|cek\s*pesanan|cek\s*booking)\b/i.test(lowerText)) {
    return {
      screen: 'pemesan',
      label: 'Buka Daftar Pemesan',
    };
  }
  if (/\b(checkout|pembayaran|bayar|qris|unduh\s*qris|download\s*qris|transfer\s*bank)\b/i.test(lowerText)) {
    return {
      screen: 'checkout',
      label: 'Buka Checkout & Pembayaran QRIS',
    };
  }
  if (/\b(live\s*streaming|live\s*tiktok|siaran\s*langsung|jadwal\s*live)\b/i.test(lowerText)) {
    return {
      screen: 'live-streaming',
      label: 'Buka Live Streaming TikTok',
    };
  }
  if (/\b(booking|private\s*fitting|fitting)\b/i.test(lowerText)) {
    return {
      screen: 'booking',
      label: 'Buka Booking Private Fitting',
    };
  }
  if (/\b(post\s*trip|posting\s*(?:foto\s*)?trip|peta\s*trip\s*publik|map\s*trip|pin\s*foto\s*trip)\b/i.test(lowerText)) {
    return {
      screen: 'post-trip',
      label: 'Buka Post Trip Map',
    };
  }
  if (
    /\b(mulai\s+navigasi|navigasi\s+layar\s+penuh|navigasi\s+penuh|navigasi\s+ke|arahkan\s+ke|buka\s+navigasi|rute\s+perjalanan)\b/i.test(
      lowerText
    )
  ) {
    const matchedDest = matchNavigationDestination(lowerText, ctx.trips);
    return {
      screen: 'map-nav',
      params: matchedDest
        ? {
            navAutoStart: true,
            destLat: matchedDest.lat,
            destLng: matchedDest.lng,
            destName: matchedDest.name,
          }
        : { navAutoStart: true },
      label: matchedDest ? `Navigasi ke ${matchedDest.name}` : 'Mulai Navigasi Layar Penuh',
    };
  }
  if (/\b(map|peta\s*tujuan|filter\s*tujuan|peta\s*interaktif|navigasi|lokasi\s*butik|peta\s*bunawan)\b/i.test(lowerText)) {
    const matchedDest = matchNavigationDestination(lowerText, ctx.trips);
    return {
      screen: 'map-nav',
      params: matchedDest
        ? {
            destLat: matchedDest.lat,
            destLng: matchedDest.lng,
            destName: matchedDest.name,
          }
        : undefined,
      label: matchedDest ? `Lihat Peta ${matchedDest.name}` : 'Buka Map & Filter Tujuan',
    };
  }
  if (/\b(my\s*trip|mytrip|jadwal\s*trip|jadwal\s*jastip|jadwal\s*keberangkatan)\b/i.test(lowerText)) {
    const matchedTrip = ctx.trips.find(
      (t) =>
        lowerText.includes(t.city.toLowerCase()) ||
        lowerText.includes(t.dest.toLowerCase()) ||
        lowerText.includes(t.key.toLowerCase())
    );
    return {
      screen: 'mytrip',
      params: matchedTrip ? { tripKey: matchedTrip.key } : undefined,
      label: matchedTrip ? `Buka My Trip ${matchedTrip.city}` : 'Buka My Trip',
    };
  }
  if (/\b(jastip|jasa\s*titip|pemesanan\s*jastip)\b/i.test(lowerText)) {
    const matchedTrip = ctx.trips.find(
      (t) =>
        lowerText.includes(t.city.toLowerCase()) ||
        lowerText.includes(t.dest.toLowerCase()) ||
        lowerText.includes(t.key.toLowerCase())
    );
    return {
      screen: 'jastip',
      params: matchedTrip ? { tripKey: matchedTrip.key } : undefined,
      label: 'Buka Pemesanan Jastip',
    };
  }
  if (/\b(preloved|second)\b/i.test(lowerText)) {
    return {
      screen: 'preloved',
      label: 'Buka Koleksi Preloved',
    };
  }
  if (/\b(komentar|ulasan|review|testimoni)\b/i.test(lowerText)) {
    return {
      screen: 'komentar',
      label: 'Buka Kolom Komentar',
    };
  }
  if (/\b(diary|my\s*diary|jurnal|backsound)\b/i.test(lowerText)) {
    return {
      screen: 'my-diary',
      label: 'Buka My Diary',
    };
  }
  if (/\b(kalender|calendar|jadwal\s*acara|agenda|event|hari\s*libur)\b/i.test(lowerText)) {
    return {
      screen: 'kalender',
      label: 'Buka Kalender & Agenda',
    };
  }
  if (/\b(apk|download\s*apk|unduh\s*apk|aplikasi\s*android|ios|iphone|install\s*app|izin\s*perangkat|personal\s*branding\s*app|pesan\s*aplikasi)\b/i.test(lowerText)) {
    return {
      screen: 'download-apk',
      label: 'Buka Download APK & App',
    };
  }
  if (/\b(home|beranda|halaman\s*utama|showcase|tema\s*ootd|tema\s*libur|cake\s*(?:&|dan)\s*(?:little\s*)?pony|little\s*pony|animasi\s*libur)\b/i.test(lowerText)) {
    return {
      screen: 'home',
      label: 'Buka Beranda & Tema Perayaan',
    };
  }
  return null;
}

export function inferFeatureLinkFromQuestion(
  rawText: string,
  ctx: Pick<ParseVoiceCommandContext, 'trips' | 'isAdminAuthed'>
): FeatureNavigationSuggestion | null {
  const lower = rawText.toLowerCase();
  const target = resolveScreenTarget(lower, ctx);
  if (target) return target;

  const catHint = detectCategoryHint(lower);
  if (catHint) {
    return {
      screen: 'etalase',
      params: { cat: catHint.catId },
      label: `Lihat Kategori ${catHint.label}`,
    };
  }
  if (/\b(etalase|produk|katalog|toko|belanja|qr\s*produk|qr\s*code)\b/i.test(lower)) {
    return {
      screen: 'etalase',
      params: { cat: 'all' },
      label: 'Buka Etalase Produk',
    };
  }
  return null;
}

export function parseStylistVoiceCommand(
  rawText: string,
  ctx: ParseVoiceCommandContext
): StylistVoiceCommand | null {
  const clean = rawText.trim();
  const lower = clean.toLowerCase();
  if (!clean) return null;

  const normalizedLead = stripLeadingPolitePrefix(clean);
  const normalizedLower = normalizedLead.toLowerCase();

  // 0. Pergantian Engine AI Otomatis bila pengguna menyatakan suara Balqis tidak terdengar / hilang
  const voiceInaudibleOrSwitchEngine =
    /\b(?:suara(?:\s+(?:balqis|kamu|ai|nya))?|suaramu)\s+(?:tidak|nggak|enggak|ga|gak|tdk|belum|kurang|hilang|bisu|mati|kosong|error|putus|terdengar|kedengaran|keluar)\b/i.test(
      normalizedLower
    ) ||
    /\b(?:tidak|nggak|enggak|ga|gak|tdk)\s+(?:ada\s+)?(?:terdengar|kedengaran|keluar)\s+suara\b/i.test(
      normalizedLower
    ) ||
    /\b(?:tidak|nggak|enggak|ga|gak|tdk)\s+ada\s+suara(?:\s+(?:balqis|kamu|ai|nya))?\b/i.test(
      normalizedLower
    ) ||
    /\b(?:ganti|tukar|pindah|ubah|switch)\s+(?:engine|mesin|model)\s*(?:ai|balqis)?\b/i.test(
      normalizedLower
    );

  if (voiceInaudibleOrSwitchEngine) {
    return {
      kind: 'app-action',
      screen: 'ai-assistant',
      stayOnCurrentScreen: true,
      appAction: { type: 'switch-ai-engine', reason: 'voice-inaudible' },
      actionLabel: 'Ganti Engine AI & Segarkan Suara',
      replyText:
        'Waduh maaf ya bestie! Engine AI Balqis langsung aku ganti ke mesin cadangan dan saluran suaraku udah aku segarkan ulang sekarang. Gimana, suaraku udah terdengar jelas lagi kan?',
    };
  }

  // 0a. Kontrol Kamera Perangkat & Scan QR Kamera
  if (/\b(tutup|matikan|hentikan|stop|nonaktifkan)\s+(?:kamera|camera)\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'home',
      stayOnCurrentScreen: true,
      appAction: { type: 'open-camera', close: true },
      actionLabel: 'Tutup Kamera',
      replyText: 'Oke bestie, kamera perangkat sudah Balqis tutup ya!',
    };
  }
  if (
    /\b(?:buka(?:kan)?|nyalakan|aktifkan|hidupkan|akses|pakai|jalankan|mulai|open)\b.*\b(?:kamera|camera|selfie|scan\s*qr|pindai\s*qr)\b/i.test(
      normalizedLower
    ) ||
    /^(?:kamera|camera|scan\s*qr|pindai\s*qr)$/i.test(normalizedLower)
  ) {
    const wantsQr = /\b(qr|barcode|scan|pindai)\b/i.test(normalizedLower);
    const wantsFront = /\b(depan|selfie|front)\b/i.test(normalizedLower);
    return {
      kind: 'app-action',
      screen: 'home',
      stayOnCurrentScreen: true,
      appAction: {
        type: 'open-camera',
        mode: wantsQr ? 'qr' : 'photo',
        facing: wantsFront ? 'user' : 'environment',
      },
      actionLabel: wantsQr ? 'Buka Kamera Scan QR' : 'Buka Kamera Perangkat',
      replyText: wantsQr
        ? 'Siap bestie! Kamera **Scan QR Produk** langsung Balqis nyalain—arahkan ke kode QR produk ya!'
        : wantsFront
          ? 'Say cheese! **Kamera depan** perangkat langsung Balqis buka nih!'
          : 'Siap! **Kamera perangkat** langsung Balqis buka buat kamu sekarang!',
    };
  }

  // 0a. Kendali Penuh Asisten Admin (aktif otomatis selama akun Admin login)
  if (ctx.isAdminAuthed) {
    const ordMatch = clean.match(/\b(ORD-[A-Z0-9-]+)\b/i);
    if (
      ordMatch?.[1] &&
      /\b(?:validasi|lunas|konfirmasi|setujui|bayar|selesai)\b/i.test(normalizedLower)
    ) {
      const targetId = ordMatch[1].toUpperCase();
      return {
        kind: 'app-action',
        screen: 'admin',
        params: { adminTab: 'orders' },
        appAction: { type: 'admin-command', command: 'validate-order', orderId: targetId },
        actionLabel: `Validasi ${targetId} Lunas`,
        stayOnCurrentScreen: true,
        replyText: `Baik dengan senang hati, pesanan **${targetId}** langsung saya validasi menjadi **Lunas** dan saya simpan ke server ya.`,
      };
    }
    if (
      /\b(?:tandai\s+semua|baca\s+semua|bersihkan)\s+(?:notif(?:ikasi)?\s*(?:admin)?)\b/i.test(
        normalizedLower
      )
    ) {
      return {
        kind: 'app-action',
        screen: 'admin',
        params: { adminTab: 'notifications' },
        appAction: { type: 'admin-command', command: 'read-notifications' },
        actionLabel: 'Tandai Notifikasi Dibaca',
        stayOnCurrentScreen: true,
        replyText: 'Siap, semua notifikasi admin sudah saya tandai telah dibaca.',
      };
    }
    if (
      /\b(?:segarkan|refresh|perbarui)\s+(?:analitik|statistik|log\s+admin|laporan)\b/i.test(
        normalizedLower
      )
    ) {
      return {
        kind: 'app-action',
        screen: 'admin',
        params: { adminTab: 'analytics' },
        appAction: { type: 'admin-command', command: 'refresh-analytics' },
        actionLabel: 'Segarkan Analitik Admin',
        stayOnCurrentScreen: true,
        replyText: 'Baik, data analitik pengunjung serta log IP dan negara sedang saya segarkan sekarang.',
      };
    }
    if (
      /\b(?:sinkron(?:kan|isasi)?|simpan\s+semua)\s*(?:data|admin|server|sekarang)?\b/i.test(
        normalizedLower
      ) &&
      /\b(?:admin|server|sinkron)\b/i.test(normalizedLower)
    ) {
      return {
        kind: 'app-action',
        screen: 'admin',
        appAction: { type: 'admin-command', command: 'sync-now' },
        actionLabel: 'Sinkronkan ke Server',
        stayOnCurrentScreen: true,
        replyText: 'Dengan senang hati, seluruh perubahan admin sedang saya sinkronkan ke server sekarang.',
      };
    }
    const taxMatch = normalizedLower.match(
      /\b(?:atur|ubah|set|aktifkan|matikan|nonaktifkan)\s+ppn(?:\s+(?:ke|jadi|sebesar)?\s*(\d{1,2})\s*%?)?\b/i
    );
    if (taxMatch) {
      const disableTax = /\b(?:matikan|nonaktifkan)\b/i.test(normalizedLower);
      const parsedRate = taxMatch[1] ? Number(taxMatch[1]) : undefined;
      return {
        kind: 'app-action',
        screen: 'admin',
        params: { adminTab: 'kasir-qr' },
        appAction: {
          type: 'admin-command',
          command: 'set-tax',
          enabled: !disableTax,
          ratePercent: parsedRate,
        },
        actionLabel: disableTax ? 'Nonaktifkan PPN Kasir' : `Aktifkan PPN ${parsedRate ?? 10}%`,
        stayOnCurrentScreen: true,
        replyText: disableTax
          ? 'Baik, pajak PPN kasir sudah saya nonaktifkan dan disimpan ke server.'
          : `Siap, pajak PPN kasir sudah saya aktifkan${parsedRate !== undefined ? ` sebesar **${parsedRate}%**` : ''} dan langsung disimpan.`,
      };
    }
  }

  // 0b. Hitung Total Penjualan & Pesanan Live (Khusus Admin & Staf terotentikasi)
  const salesCalcIntent =
    /\b(?:hitung(?:kan)?|total|jumlah|rekap|laporan|cek|berapa)\b.*\b(?:penjualan|omzet|omset|pendapatan|revenue|pesanan|order|orderan|transaksi)\b/i.test(
      normalizedLower
    ) ||
    /\b(?:penjualan|omzet|omset|pendapatan)\s+(?:hari\s*ini|semua|total|bulan\s*ini|lunas|booking)\b/i.test(
      normalizedLower
    );
  if (salesCalcIntent) {
    if (!ctx.isAdminAuthed) {
      return {
        kind: 'navigate',
        screen: 'login-admin',
        params: { adminTab: 'sales-report' },
        actionLabel: 'Login Admin untuk Cek Penjualan',
        replyText:
          'Untuk menghitung **total penjualan dan pesanan live**, silakan masuk dulu sebagai **Owner Admin atau Staf** ya! Aku langsung anter ke halaman Login Admin nih.',
      };
    }
    const focus = /\bhari\s*ini|terbaru\b/i.test(normalizedLower)
      ? 'today'
      : /\blunas\b/i.test(normalizedLower)
        ? 'lunas'
        : /\bbooking|menunggu|belum\s*lunas\b/i.test(normalizedLower)
          ? 'booking'
          : 'all';
    const reportText = buildSalesReportReply(ctx.orders || [], focus);
    return {
      kind: 'navigate',
      screen: 'admin',
      params: { adminTab: 'sales-report' },
      actionLabel: 'Buka Laporan Penjualan Global',
      replyText: reportText,
    };
  }

  // A2. Cek Isi Keranjang & Total Pembelian Pelanggan (non-admin)
  const cartTotalIntent =
    !salesCalcIntent &&
    (/\b(?:total\s*(?:belanja|belanjaan|pembelian|keranjang|cart|bayar|harga\s+keranjang|tagihan)|berapa\s*(?:total|semua|harus\s+(?:saya\s+)?bayar|yang\s+harus\s+dibayar)|hitung(?:kan)?\s*(?:belanja|belanjaan|keranjang|pembelian)|cek\s*(?:isi\s+)?keranjang|isi\s*keranjang|ada\s+apa\s+(?:saja\s+)?di\s+keranjang)\b/i.test(
      normalizedLower
    ) ||
      /\b(?:berapa|total)\b.*\b(?:keranjang|belanja|belanjaan|pembelian|cart)\b/i.test(
        normalizedLower
      ));
  if (cartTotalIntent) {
    const cartCtx = {
      cart: ctx.cart || [],
      promoCode: ctx.promoCode,
      discountVouchers: ctx.discountVouchers,
      shippingCouriers: ctx.shippingCouriers,
      shippingSettings: ctx.shippingSettings,
    };
    const openCart = /\b(?:buka|lihat|tampilkan|ke)\s+keranjang\b/i.test(normalizedLower);
    return {
      kind: 'navigate',
      screen: 'cart',
      actionLabel: 'Buka Keranjang Belanja',
      replyText: buildCartTotalReply(cartCtx, 'Buna'),
      ...(openCart ? {} : { params: {} }),
    };
  }

  // A3. Identifikasi / Cek Harga / Stok / Varian Produk dari Katalog
  const identifyProductMatch = normalizedLead.match(
    /^(?:identifikasi|cek|info|detail|spesifikasi|harga|stok|varian|apa\s+itu|jelaskan)\s+(?:produk|barang|item|koleksi)?\s*(.+?)(?:\s+(?:berapa|apa\s+saja|dong|ya|ready|tersedia))?\??$/i
  );
  if (
    identifyProductMatch &&
    /\b(?:produk|harga|stok|varian|identifikasi|katalog|sku)\b/i.test(normalizedLower) &&
    !/\b(?:keranjang|cart|penjualan|omzet|pesanan|order|agenda|jadwal|meeting|lagu|musik|youtube|map|peta|alamat)\b/i.test(
      normalizedLower
    )
  ) {
    const prodQ = identifyProductMatch[1]
      .replace(/\b(?:berapa|harganya|stoknya|variannya|ada|ready|stock|tersedia|di\s+katalog|di\s+etalase|dong|ya)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (prodQ.length >= 2) {
      const hit = findBestCatalogMatch(prodQ, ctx.products, ctx.preloved);
      if (hit.product && hit.score >= 8) {
        const p = hit.product;
        const lines = [
          `Aku berhasil mengidentifikasi produk di katalog: **${p.name}**`,
          `• ID / SKU: **${p.id}${p.sku ? ` / ${p.sku}` : ''}**`,
          `• Kategori: **${p.catLabel}** · ${p.sub}`,
          `• Harga: **${formatRp(p.price)}**`,
          `• Status: **${p.availability === 'preorder' ? 'Pre-Order' : 'Ready Stock'}** (Stok: ${p.stock} unit)`,
          ...(p.variants.length > 0 ? [`• Varian: **${p.variants.join(', ')}**`] : []),
          ...(p.material ? [`• Bahan: ${p.material}`] : []),
          ...(p.dimensions ? [`• Ukuran: ${p.dimensions}`] : []),
          '',
          `Mau Buna bantu masukkan **${p.name}** ke keranjang dan hitung total pembeliannya?`,
        ];
        return {
          kind: 'search-product',
          screen: 'detail',
          params: { productId: p.id },
          matchedProductIds: [p.id],
          preferInlinePreview: true,
          actionLabel: `Lihat ${p.name}`,
          replyText: lines.join('\n'),
        };
      }
      if (hit.preloved && hit.score >= 8) {
        const pr = hit.preloved;
        return {
          kind: 'search-product',
          screen: 'etalase',
          params: { query: pr.name },
          preferInlinePreview: true,
          actionLabel: `Cek Preloved · ${pr.name}`,
          replyText: `Ketemu di koleksi **Preloved**: **${pr.name}** (${pr.cat}, Kondisi: ${pr.cond}) — **${formatRp(pr.price)}** (1 unit eksklusif). Mau Buna langsung masukkan ke keranjang?`,
        };
      }
    }
  }

  // If the user is clearly asking "how to use / explain / what is", DO NOT hijack unless they gave an explicit action command
  const isExplicitActionOrOpen =
    /^(?:buka(?:kan)?|masuk(?:\s+ke)?|pergi\s+ke|pindah\s+ke|ke\s+halaman|arahkan\s+ke|akses|open|go\s+to|launch|putar(?:kan)?|play|main(?:kan)?|nyalakan|tambahkan|masukkan|masukkin|cemplungkan|pakai|gunakan|klaim|unduh|download|simpan|ganti|ubah|set|kembali|balik|berhenti|stop|matikan|bisukan|izinkan|tes|cek\s+izin|salin|copy|cari(?:kan)?|hitung(?:kan)?|scan|pindai)\b/i.test(
      normalizedLower
    );
  if (HOW_TO_QUESTION_PATTERN.test(lower) && !isExplicitActionOrOpen) {
    return null;
  }

  // A. Navigasi & Tombol Sistem Global ("kembali", "tutup/buka menu bawah")
  if (/^(?:kembali(?:\s+ke\s+halaman\s+sebelumnya)?|balik(?:\s+dulu)?|back|mundur)$/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'home',
      appAction: { type: 'go-back' },
      stayOnCurrentScreen: true,
      actionLabel: 'Kembali ke Halaman Sebelumnya',
      replyText: 'Siap bestie! Balik ke halaman sebelumnya ya sat-set!',
    };
  }

  if (/\b(tutup|sembunyikan|lipat)\s+(?:menu\s*bawah|navigasi\s*bawah|dock)\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'home',
      appAction: { type: 'toggle-bottom-nav', open: false },
      stayOnCurrentScreen: true,
      actionLabel: 'Tutup Menu Bawah',
      replyText: 'Oke bestie, menu navigasi bawah udah Balqis lipat biar layarnya makin lega!',
    };
  }
  if (/\b(buka|tampilkan|munculkan)\s+(?:menu\s*bawah|navigasi\s*bawah|dock)\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'home',
      appAction: { type: 'toggle-bottom-nav', open: true },
      stayOnCurrentScreen: true,
      actionLabel: 'Buka Menu Bawah',
      replyText: 'Sudah Balqis munculin lagi nih menu navigasi bawahnya!',
    };
  }

  // B. Tambah ke Keranjang ("masukkan <produk> ke keranjang", "tambah ke tas")
  const addToCartMatch = normalizedLead.match(
    /^(?:tambahkan|tambah|masukkan|masukin|masukkin|cemplungkan|cemplungin|masukan|beli(?:\s+langsung)?)\s+(\d+\s+)?(.+?)(?:\s+(?:ke|dalam|ke\s+dalam)\s+(?:keranjang|tas(?:\s+belanja)?|cart))?$/i
  );
  const mentionsCartTarget =
    /\b(?:ke|dalam)\s+(?:keranjang|tas(?:\s+belanja)?|cart)\b/i.test(normalizedLower) ||
    /^(?:tambahkan|masukkan|masukin|masukkin|cemplungkan|cemplungin)\b/i.test(normalizedLower);

  if (
    addToCartMatch &&
    mentionsCartTarget &&
    !/\b(?:komentar|ulasan|review|agenda|jadwal|meeting|rapat|tugas|reminder|pengingat|lagu|musik|playlist|youtube|video|map|peta|lokasi|alamat|pin|koordinat|gps)\b/i.test(normalizedLower) &&
    !/\b(?:promo|diskon|bunawan10)\b/i.test(normalizedLower)
  ) {
    const qtyNum = addToCartMatch[1] ? Math.max(1, Math.min(20, parseInt(addToCartMatch[1], 10) || 1)) : 1;
    const rawItemQuery = (addToCartMatch[2] || '')
      .replace(/\b(?:produk|barang|item|koleksi|yang\s+ini|ini|sekarang|dong|ya|buka\s+keranjang|lihat\s+keranjang)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!rawItemQuery || /^(?:produk\s+ini|barang\s+ini|ini)$/i.test(rawItemQuery)) {
      return {
        kind: 'app-action',
        screen: 'detail',
        stayOnCurrentScreen: true,
        appAction: { type: 'ui-event', event: { type: 'detail-control', addToCart: true, qty: qtyNum } },
        actionLabel: 'Tambahkan Produk ke Keranjang',
        replyText: `Siap! Langsung Buna masukkan ke keranjang (${qtyNum} pcs) ya.`,
      };
    }

    const hit = findMatchingProductOrPreloved(rawItemQuery, ctx.products, ctx.preloved);
    const cartCtxBase = {
      cart: ctx.cart || [],
      promoCode: ctx.promoCode,
      discountVouchers: ctx.discountVouchers,
      shippingCouriers: ctx.shippingCouriers,
      shippingSettings: ctx.shippingSettings,
    };

    if (hit.product) {
      const chosenVariant = hit.matchedVariant || hit.product.variants[0] || 'Signature';
      const { totals } = simulateCartWithAddedItem(cartCtxBase, {
        name: hit.product.name,
        variant: chosenVariant,
        price: hit.product.price,
        qty: qtyNum,
      });
      const promoNote =
        totals.promoDiscount > 0 ? ` · Diskon ${totals.promoCode}: -${formatRp(totals.promoDiscount)}` : '';
      const shipNote = totals.qualifiesFreeShipping
        ? 'Gratis Ongkir'
        : `Ongkir ${formatRp(totals.shippingFee)}`;
      return {
        kind: 'app-action',
        screen: 'cart',
        matchedProductIds: [hit.product.id],
        stayOnCurrentScreen: true,
        appAction: {
          type: 'add-to-cart',
          productId: hit.product.id,
          variant: chosenVariant,
          qty: qtyNum,
          openCart: /\b(?:buka|lihat)\s+keranjang\b/i.test(lower),
        },
        actionLabel: `Masuk Keranjang · ${hit.product.name}`,
        replyText: [
          `Siap! **${hit.product.name}** (${chosenVariant}, ${qtyNum}x @ ${formatRp(hit.product.price)} = **${formatRp(hit.product.price * qtyNum)}**) sudah Buna masukkan ke **Keranjang Belanja**.`,
          '',
          `Total Keranjang (${totals.itemCount} pcs): Subtotal **${formatRp(totals.subtotal)}**${promoNote} · ${shipNote} · Biaya penanganan ${formatRp(totals.appHandlingFee)}`,
          `**Estimasi Total Pembelian: ${formatRp(totals.total)}**`,
        ].join('\n'),
      };
    }
    if (hit.preloved) {
      const chosenVariant = hit.preloved.cond || 'Preloved';
      const preName = `${hit.preloved.name} (Preloved)`;
      const { totals } = simulateCartWithAddedItem(cartCtxBase, {
        name: preName,
        variant: chosenVariant,
        price: hit.preloved.price,
        qty: 1,
      });
      const promoNote =
        totals.promoDiscount > 0 ? ` · Diskon ${totals.promoCode}: -${formatRp(totals.promoDiscount)}` : '';
      const shipNote = totals.qualifiesFreeShipping
        ? 'Gratis Ongkir'
        : `Ongkir ${formatRp(totals.shippingFee)}`;
      return {
        kind: 'app-action',
        screen: 'cart',
        stayOnCurrentScreen: true,
        appAction: {
          type: 'add-to-cart',
          prelovedId: hit.preloved.id,
          qty: 1,
          openCart: /\b(?:buka|lihat)\s+keranjang\b/i.test(lower),
        },
        actionLabel: `Masuk Keranjang · ${hit.preloved.name}`,
        replyText: [
          `Gerak cepat sebelum kehabisan! Preloved **${hit.preloved.name}** (${formatRp(hit.preloved.price)}) langsung masuk ke **Keranjang Belanja**.`,
          '',
          `Total Keranjang (${totals.itemCount} pcs): Subtotal **${formatRp(totals.subtotal)}**${promoNote} · ${shipNote} · Biaya penanganan ${formatRp(totals.appHandlingFee)}`,
          `**Estimasi Total Pembelian: ${formatRp(totals.total)}**`,
        ].join('\n'),
      };
    }
  }

  // C. Hapus / Kosongkan Keranjang / Update Qty
  if (/\b(?:kosongkan|bersihkan|hapus\s+semua)\s+(?:keranjang|cart|tas\s*belanja)\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'cart',
      stayOnCurrentScreen: true,
      appAction: { type: 'remove-cart-item', clearAll: true },
      actionLabel: 'Kosongkan Keranjang',
      replyText: 'Oke bestie, semua isi keranjang udah Balqis bersihkan nih biar bisa mulai pilih ulang!',
    };
  }

  // D. Pakai Kode Promo (BUNAWAN10)
  if (
    /\b(?:pakai|gunakan|pasang|klaim|masukkan|aktif(?:kan)?)\s+(?:kode\s+)?(?:promo|diskon|kupon|voucher|bunawan\s*10)\b/i.test(
      normalizedLower
    ) ||
    /\bbunawan\s*10\b/i.test(normalizedLower)
  ) {
    const codeMatch = clean.match(/\b([A-Za-z]{4,14}\d{1,4})\b/);
    const code = /bunawan\s*10/i.test(clean) ? 'BUNAWAN10' : codeMatch?.[1]?.toUpperCase() || 'BUNAWAN10';
    return {
      kind: 'app-action',
      screen: 'cart',
      stayOnCurrentScreen: false,
      appAction: { type: 'apply-promo', code, openCart: true },
      actionLabel: `Terapkan Promo ${code}`,
      replyText: `Kabar baik! Kode promo **${code}** sudah langsung Balqis aktifkan di **Keranjang Belanja** untuk Anda.`,
    };
  }

  // E. Wishlist / Favorit
  if (/\b(?:tambahkan|simpan|masukkan|klik|love|like)\s+(?:.*?\s+)?(?:ke\s+)?(?:favorit|wishlist)\b/i.test(normalizedLower)) {
    const q = normalizedLower
      .replace(/\b(?:tambahkan|simpan|masukkan|klik|love|like|ke|di|favorit|wishlist|produk|ini)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const hit = q ? findMatchingProductOrPreloved(q, ctx.products, ctx.preloved) : {};
    return {
      kind: 'app-action',
      screen: 'detail',
      stayOnCurrentScreen: true,
      appAction: hit.product
        ? { type: 'toggle-favorite', productId: hit.product.id }
        : { type: 'ui-event', event: { type: 'detail-control', toggleFavorite: true } },
      actionLabel: 'Simpan ke Wishlist',
      replyText: hit.product
        ? `Wishlist aman! **${hit.product.name}** udah Balqis tandai di daftar favorit kamu ya!`
        : 'Sip bestie, status favorit produk udah diperbarui!',
    };
  }

  // F. Unduh QRIS / Pilih Pembayaran QRIS atau Transfer / Salin Rekening
  if (/\b(unduh|download|simpan|save)\s+(?:kode\s+)?qris\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'checkout',
      params: { autoAction: 'download-qris' },
      appAction: {
        type: 'ui-event',
        screen: 'checkout',
        params: { autoAction: 'download-qris' },
        event: { type: 'checkout-control', payMode: 'qris', downloadQris: true },
      },
      actionLabel: 'Unduh QRIS Pembayaran',
      replyText: 'Sat-set anti ribet! Langsung Balqis bukain pembayaran **QRIS** dan proses **Unduh QRIS** ke perangkat kamu ya bestie!',
    };
  }

  if (/\b(bayar|pembayaran|pilih\s+metode|ganti\s+pembayaran)\s+(?:pakai|via|dengan|ke)?\s*(qris|transfer\s*bank|rekening|bank)\b/i.test(normalizedLower)) {
    const isQris = /\bqris\b/i.test(normalizedLower);
    return {
      kind: 'app-action',
      screen: 'checkout',
      params: { autoAction: isQris ? 'select-qris' : 'select-bank' },
      appAction: {
        type: 'ui-event',
        screen: 'checkout',
        params: { autoAction: isQris ? 'select-qris' : 'select-bank' },
        event: { type: 'checkout-control', payMode: isQris ? 'qris' : 'bank' },
      },
      actionLabel: isQris ? 'Pilih Pembayaran QRIS' : 'Pilih Transfer Bank',
      replyText: isQris
        ? 'Oke say! Metode pembayaran langsung Balqis alihkan ke **QRIS Instan** di halaman Checkout!'
        : 'Sip bestie! Langsung Balqis siapin metode **Transfer Bank** di halaman Checkout ya!',
    };
  }

  if (/\b(salin|copy)\s+(?:nomor\s+)?rekening\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'checkout',
      params: { autoAction: 'copy-rek' },
      appAction: {
        type: 'ui-event',
        screen: 'checkout',
        params: { autoAction: 'copy-rek' },
        event: { type: 'checkout-control', payMode: 'bank', copyRek: true },
      },
      actionLabel: 'Salin Nomor Rekening',
      replyText: 'Nomor rekening butik udah Balqis salin ke clipboard kamu nih—tinggal tempel pas transfer!',
    };
  }

  // G. Ganti Tema Webapp & Hari Libur
  if (/\b(?:ganti|ubah|pakai|pasang|aktifkan|pilih)\s+(?:tema|theme|vibe|tampilan)\b/i.test(normalizedLower)) {
    const themeTarget = detectThemeTarget(normalizedLower);
    if (themeTarget) {
      return {
        kind: 'app-action',
        screen: 'home',
        stayOnCurrentScreen: true,
        appAction: { type: 'set-theme', themeId: themeTarget.id },
        actionLabel: `Aktifkan Tema ${themeTarget.name}`,
        replyText: `Cakep banget seleranya! Tema webapp langsung Balqis ganti ke **${themeTarget.name}** nih, auto fresh parah!`,
      };
    }
  }

  // H. Kontrol Hiburan: Specific Mini-Games, Free TV Live Channels & YouTube Controls
  const gameDirect = detectGameId(normalizedLower);
  if (
    gameDirect &&
    (/\b(main|mainkan|buka|play|jalankan|coba|game)\b/i.test(normalizedLower) ||
      normalizedLower === gameDirect.label.toLowerCase() ||
      normalizedLower === gameDirect.id)
  ) {
    return {
      kind: 'app-action',
      screen: 'hiburan',
      params: { hiburanMode: 'games', gameId: gameDirect.id },
      appAction: {
        type: 'ui-event',
        screen: 'hiburan',
        params: { hiburanMode: 'games', gameId: gameDirect.id },
        event: { type: 'hiburan-control', mode: 'games', gameId: gameDirect.id },
      },
      actionLabel: `Main Game ${gameDirect.label}`,
      replyText: `Gasss mabar bestie! Langsung Balqis bukain game **${gameDirect.label}** di **Game 4 Fun**—awas lupa waktu ya hehe!`,
    };
  }

  // Global MP3 / audio song controls (stay on current page!)
  if (
    !/\b(?:youtube|yt|video|my\s*channel|diary|backsound)\b/i.test(normalizedLower) &&
    /\b(?:jeda|pause|tahan)\s+(?:lagu|musik|pemutar\s+lagu|audio)\b/i.test(normalizedLower)
  ) {
    return {
      kind: 'app-action',
      screen: 'hiburan',
      params: { hiburanMode: 'songs' },
      stayOnCurrentScreen: true,
      appAction: { type: 'control-song', command: 'pause', openHiburan: false },
      actionLabel: 'Jeda Lagu',
      replyText: 'Baik, lagunya Buna jeda sebentar ya.',
    };
  }

  if (
    !/\b(?:youtube|yt|video|my\s*channel|diary|backsound)\b/i.test(normalizedLower) &&
    /\b(?:hentikan|stop|matikan|tutup)\s+(?:lagu|musik|pemutar\s+lagu|audio)\b/i.test(normalizedLower)
  ) {
    return {
      kind: 'app-action',
      screen: 'hiburan',
      params: { hiburanMode: 'songs' },
      stayOnCurrentScreen: true,
      appAction: { type: 'control-song', command: 'stop', openHiburan: false },
      actionLabel: 'Hentikan Lagu',
      replyText: 'Siap, pemutar lagu sudah Buna hentikan.',
    };
  }

  if (
    !/\b(?:youtube|yt|video|my\s*channel|diary|backsound)\b/i.test(normalizedLower) &&
    /\b(?:lanjut(?:kan)?|resume)\s+(?:lagu|musik|pemutar\s+lagu|audio)\b/i.test(normalizedLower)
  ) {
    return {
      kind: 'app-action',
      screen: 'hiburan',
      params: { hiburanMode: 'songs' },
      stayOnCurrentScreen: true,
      appAction: { type: 'control-song', command: 'play', openHiburan: false },
      actionLabel: 'Lanjutkan Lagu',
      replyText: 'Oke, Buna lanjutkan lagunya lagi ya.',
    };
  }

  if (
    !/\b(?:youtube|yt|video|my\s*channel)\b/i.test(normalizedLower) &&
    /\b(?:lagu\s+(?:berikutnya|selanjutnya)|next\s+(?:lagu|track|song)|skip\s+(?:lagu|track)|ganti\s+lagu)\b/i.test(
      normalizedLower
    )
  ) {
    return {
      kind: 'app-action',
      screen: 'hiburan',
      params: { hiburanMode: 'songs' },
      stayOnCurrentScreen: true,
      appAction: { type: 'control-song', command: 'next', openHiburan: false },
      actionLabel: 'Lagu Berikutnya',
      replyText: 'Baik, Buna pindah ke lagu berikutnya di playlist ya.',
    };
  }

  if (
    !/\b(?:youtube|yt|video|my\s*channel)\b/i.test(normalizedLower) &&
    /\b(?:lagu\s+sebelumnya|previous\s+(?:lagu|track|song)|prev\s+lagu|balik\s+lagu)\b/i.test(
      normalizedLower
    )
  ) {
    return {
      kind: 'app-action',
      screen: 'hiburan',
      params: { hiburanMode: 'songs' },
      stayOnCurrentScreen: true,
      appAction: { type: 'control-song', command: 'prev', openHiburan: false },
      actionLabel: 'Lagu Sebelumnya',
      replyText: 'Oke, Buna putar kembali lagu sebelumnya ya.',
    };
  }

  if (/\b(?:video\s+(?:berikutnya|selanjutnya)|next\s+(?:video|youtube|playlist)|skip\s+video|lanjut\s+video|ganti\s+video|putar\s+(?:berikutnya|selanjutnya))\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'hiburan',
      params: { hiburanMode: 'movies', autoPlay: true },
      appAction: {
        type: 'ui-event',
        screen: 'hiburan',
        params: { hiburanMode: 'movies', autoPlay: true },
        event: { type: 'hiburan-control', mode: 'movies', movieAction: 'next', autoPlayNext: true },
      },
      actionLabel: 'Putar Video Berikutnya',
      replyText: 'Baik, Balqis lanjutkan memutar video berikutnya dari playlist sekarang.',
    };
  }

  if (/\b(?:video\s+sebelumnya|previous\s+video|balik\s+video|putar\s+sebelumnya)\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'hiburan',
      params: { hiburanMode: 'movies', autoPlay: true },
      appAction: {
        type: 'ui-event',
        screen: 'hiburan',
        params: { hiburanMode: 'movies', autoPlay: true },
        event: { type: 'hiburan-control', mode: 'movies', movieAction: 'prev', autoPlayNext: true },
      },
      actionLabel: 'Putar Video Sebelumnya',
      replyText: 'Baik, Balqis putar kembali video sebelumnya dari playlist.',
    };
  }

  if (
    /\b(putar|tonton|buka|nyalakan|play|pilih)\b.*\b(free\s*tv|tv\s*live|siaran\s*tv|channel\s*tv|televisi|kompas\s*tv|cnn|cnbc|tvri|metro\s*tv|trans\s*tv|net\s*tv|rtv)\b/i.test(
      normalizedLower
    )
  ) {
    const channelMatch = ctx.tvChannels?.find(
      (ch) =>
        ch.published &&
        normalizedLower.includes(ch.name.toLowerCase())
    );
    const catMatch = /\bindonesia\b/i.test(normalizedLower)
      ? 'Indonesia'
      : /\bberita|news\b/i.test(normalizedLower)
        ? 'Berita'
        : /\bmusik|music\b/i.test(normalizedLower)
          ? 'Musik'
          : /\banimasi|kartun\b/i.test(normalizedLower)
            ? 'Animasi'
            : /\blifestyle\b/i.test(normalizedLower)
              ? 'Lifestyle'
              : undefined;
    return {
      kind: 'app-action',
      screen: 'hiburan',
      params: {
        hiburanMode: 'tv',
        tvChannelId: channelMatch?.id,
        tvCategory: catMatch,
        autoPlay: true,
      },
      appAction: {
        type: 'ui-event',
        screen: 'hiburan',
        params: {
          hiburanMode: 'tv',
          tvChannelId: channelMatch?.id,
          tvCategory: catMatch,
          autoPlay: true,
        },
        event: {
          type: 'hiburan-control',
          mode: 'tv',
          tvChannelId: channelMatch?.id,
          tvCategory: catMatch,
        },
      },
      actionLabel: channelMatch ? `Putar ${channelMatch.name}` : 'Buka Free TV Live',
      replyText: channelMatch
        ? `Meluncur! Langsung Balqis puterin saluran **${channelMatch.name}** di **Free TV Live** buat kamu!`
        : `Siap bestie! Membuka **Free TV Live**${catMatch ? ` kategori **${catMatch}**` : ''} buat nemenin santai!`,
    };
  }

  // I. Kontrol Map & Navigasi Langsung (Stop, Mute/Unmute, Center GPS)
  if (/\b(?:berhenti|stop|hentikan|matikan|akhiri|selesai)\s+(?:navigasi|rute|arahan)\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'map-nav',
      stayOnCurrentScreen: true,
      appAction: {
        type: 'ui-event',
        event: { type: 'map-control', action: 'stop-nav' },
      },
      actionLabel: 'Hentikan Navigasi',
      replyText: 'Oke bestie, mode **Navigasi Layar Penuh** udah Balqis hentikan dengan aman!',
    };
  }
  if (/\b(?:bisukan|mute|matikan)\s+suara\s+(?:navigasi|peta|rute)\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'map-nav',
      stayOnCurrentScreen: true,
      appAction: {
        type: 'ui-event',
        event: { type: 'map-control', action: 'mute-voice' },
      },
      actionLabel: 'Bisukan Suara Navigasi',
      replyText: 'Suara panduan belok navigasi udah Balqis bisukan ya!',
    };
  }
  if (/\b(?:nyalakan|aktifkan|hidupkan)\s+suara\s+(?:navigasi|peta|rute)\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'map-nav',
      stayOnCurrentScreen: true,
      appAction: {
        type: 'ui-event',
        event: { type: 'map-control', action: 'unmute-voice' },
      },
      actionLabel: 'Aktifkan Suara Navigasi',
      replyText: 'Suara pemandu belok navigasi udah nyala lagi nih bestie!',
    };
  }
  if (/\b(?:fokus|pusatkan|cari|update)\s+(?:gps|posisi\s+saya|lokasi\s+saya)\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'map-nav',
      appAction: {
        type: 'ui-event',
        screen: 'map-nav',
        event: { type: 'map-control', action: 'center-gps' },
      },
      actionLabel: 'Pusatkan GPS Peta',
      replyText: 'Siap! Peta langsung Balqis pusatkan ke titik koordinat GPS kamu sekarang!',
    };
  }

  // J. Kontrol Atelier 3D Showroom
  if (/\b(?:hentikan|stop|jeda|pause)\s+(?:putar(?:an)?|rotasi|spin)\s*(?:3d|showroom)?\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: '3d-showroom',
      appAction: {
        type: 'ui-event',
        screen: '3d-showroom',
        event: { type: '3d-control', autoSpin: false },
      },
      actionLabel: 'Jeda Putaran 3D',
      replyText: 'Putaran galeri **Atelier 3D Showroom** udah Balqis jeda biar kamu puas mandangin detailnya!',
    };
  }
  if (/\b(?:putar(?:kan)?|lanjut(?:kan)?|aktifkan)\s+(?:3d|circle\s*spin|showroom)\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: '3d-showroom',
      appAction: {
        type: 'ui-event',
        screen: '3d-showroom',
        event: { type: '3d-control', autoSpin: true },
      },
      actionLabel: 'Putar Showroom 3D',
      replyText: 'Meluncur ke **Atelier 3D Showroom** sambil muterin koleksi mewah 360° nih!',
    };
  }

  // K. Kontrol My Diary Musik (wajib menyebut "diary" atau "backsound" agar tidak membajak playlist YouTube!)
  if (/\b(?:putar|play|nyalakan|mainkan|dengar(?:kan)?)\s+(?:musik|lagu|backsound)\s+(?:my\s*diary|diary|halaman\s*diary)\b|\b(?:putar|play|nyalakan|mainkan)\s+backsound\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'my-diary',
      params: { autoAction: 'play-music' },
      appAction: {
        type: 'ui-event',
        screen: 'my-diary',
        params: { autoAction: 'play-music' },
        event: { type: 'diary-control', action: 'play-music' },
      },
      actionLabel: 'Putar Musik My Diary',
      replyText: 'Mood banget! Langsung Balqis bukain **My Diary** sekaligus puterin backsound musik santainya buat kamu!',
    };
  }
  if (/\b(?:matikan|stop|hentikan)\s+(?:musik|lagu|backsound)\s+(?:my\s*diary|diary)\b|\b(?:matikan|stop|hentikan)\s+backsound\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'my-diary',
      stayOnCurrentScreen: true,
      appAction: {
        type: 'ui-event',
        event: { type: 'diary-control', action: 'stop-music' },
      },
      actionLabel: 'Hentikan Musik Diary',
      replyText: 'Musik backsound **My Diary** udah Balqis matikan ya!',
    };
  }

  // L. Post Trip Map: langsung buka form upload spot
  if (/\b(?:upload|posting|unggah|bagikan|post)\s+(?:foto\s+|spot\s+)?(?:trip|perjalanan)\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'post-trip',
      params: { autoAction: 'open-upload' },
      appAction: {
        type: 'ui-event',
        screen: 'post-trip',
        params: { autoAction: 'open-upload' },
        event: { type: 'post-trip-control', action: 'open-upload' },
      },
      actionLabel: 'Posting Foto Post Trip',
      replyText: 'Gass pamerin momen cakepmu! Langsung Balqis bukain **Post Trip Map** plus form upload foto & GPS-nya!',
    };
  }

  // M. Download APK & Uji Izin Perangkat
  if (/\b(?:izinkan|cek\s+izin|tes\s+izin|aktifkan\s+izin)\s+(?:semua\s+)?(?:perangkat|kamera|mikrofon|gps|notifikasi|hardware)\b/i.test(normalizedLower)) {
    return {
      kind: 'app-action',
      screen: 'download-apk',
      params: { autoAction: 'request-all-permissions' },
      appAction: {
        type: 'ui-event',
        screen: 'download-apk',
        params: { autoAction: 'request-all-permissions' },
        event: { type: 'download-apk-control', action: 'request-all-permissions' },
      },
      actionLabel: 'Cek & Aktifkan Izin Perangkat',
      replyText: 'Siap kapten! Aku bukain halaman **Install App & Akses Perangkat** buat mengaktifkan izin Kamera, Mikrofon, GPS, dan Notifikasi!',
    };
  }

  // N. Tambahkan Alamat, Cari Alamat Tujuan / Koordinat di Google Map, & Buka Navigasi Peta Webapp
  const hasGoogleMapsLink =
    /(?:maps\.app\.goo\.gl|goo\.gl\/maps|google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i.test(clean);

  const addMapPinIntent =
    hasGoogleMapsLink ||
    (/\b(?:tambah(?:kan)?|masukkan|masukin|simpan|pasang|pin|tandai|daftarkan)\b.*\b(?:alamat|lokasi|tempat|koordinat|kordinat|titik|gps|destinasi|tujuan|kafe|cafe|restoran|resto|hotel|mall|mal|stasiun|bandara|rumah\s+sakit|rs|kampus|sekolah|kantor|apotek|spbu|wisata|pantai|gunung|taman)\b/i.test(
      normalizedLower
    ) &&
      /\b(?:map|peta|navigasi|tujuan|gps|koordinat|kordinat|alamat|google\s*maps?|googlemap|gmaps?|webapp|bunawan|atelier|luar)\b/i.test(
        normalizedLower
      ));

  const searchAndNavAddressIntent =
    (/\b(?:cari(?:kan|in)?|temukan|telusuri)\s+(?:alamat|lokasi|tempat|tujuan|koordinat|kordinat|gps|kafe|cafe|restoran|resto|hotel|mall|mal|stasiun|bandara|rumah\s+sakit|rs|kampus|sekolah|kantor|apotek|spbu|wisata)\b/i.test(
      normalizedLower
    ) ||
      (/\b(?:cari(?:kan|in)?|temukan|telusuri|lihat|cek)\b/i.test(normalizedLower) &&
        /\b(?:google\s*maps?|googlemap|gmaps?|di\s+luar\s+map|diluar\s+map|luar\s+peta)\b/i.test(normalizedLower)) ||
      /\b(?:buka\s+navigasi|mulai\s+navigasi|navigasi(?:\s+map|\s+peta)?|arahkan|antar(?:kan)?|tujuan\s+map|rute)\s+(?:ke|menuju)\s+.{2,}/i.test(
        normalizedLower
      ) ||
      /\b(?:buka\s+map|buka\s+peta)\s+(?:cari|tujuan|alamat|ke)\s+.{2,}/i.test(normalizedLower)) &&
    !/\b(?:produk|etalase|katalog|tas|sepatu|baju|gaun|cake|parfum)\b/i.test(normalizedLower);

  if (addMapPinIntent || searchAndNavAddressIntent) {
    const wantsNav = /\b(?:mulai\s+navigasi|buka\s+navigasi|navigasi\s+ke|arahkan|antar|rute|langsung\s+arahkan)\b/i.test(
      normalizedLower
    );
    const localDest = hasGoogleMapsLink ? null : matchNavigationDestination(clean, ctx.trips);
    if (localDest && !addMapPinIntent) {
      return {
        kind: 'app-action',
        screen: 'map-nav',
        params: {
          destLat: localDest.lat,
          destLng: localDest.lng,
          destName: localDest.name,
          navAutoStart: wantsNav,
        },
        appAction: {
          type: 'ui-event',
          screen: 'map-nav',
          params: {
            destLat: localDest.lat,
            destLng: localDest.lng,
            destName: localDest.name,
            navAutoStart: wantsNav,
          },
          event: {
            type: 'map-control',
            action: wantsNav ? 'start-nav' : 'select-dest',
            destLat: localDest.lat,
            destLng: localDest.lng,
            destName: localDest.name,
            startNav: wantsNav,
          },
        },
        actionLabel: wantsNav ? `Navigasi ke ${localDest.name}` : `Lihat ${localDest.name} di Peta`,
        replyText: wantsNav
          ? `Siap kapten! Langsung Balqis bukain **Map & Navigasi** ke **${localDest.name}** sekarang ya!`
          : `Meluncur ke **Map & Navigasi Tujuan** buat lihat posisi **${localDest.name}**!`,
      };
    }

    const gmapsUrlMatch = clean.match(
      /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)\S*/i
    );
    const cleanedGmapsUrl = gmapsUrlMatch?.[0]
      ? gmapsUrlMatch[0].replace(/[).,;"'>\]]+$/, '')
      : null;
    const coords = cleanedGmapsUrl ? null : parseDirectGpsCoordinates(clean);
    const cleanedPlace = clean
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/\b(?:google\s*maps?|googlemap|gmaps?|openstreetmap)\b/gi, ' ')
      .replace(/\b(?:bunawan\s+atelier|bunawan|atelier)\b/gi, ' ')
      .replace(/\b(?:di\s+luar|diluar|luar|sesuai\s+keinginan(?:\s+saya|\s+user)?|daftar\s+peta|peta\s+bawaan|bawaan)\b/gi, ' ')
      .replace(
        /\b(tolong|coba|silakan|mohon|balqis|buka(?:kan)?|mulai|cari(?:kan|in)?|temukan|telusuri|tambah(?:kan)?|masukkan|masukin|simpan|pasang|pin|tandai|daftarkan|tautan|link|url|alamatnya|alamat|lokasinya|lokasi|tempat|koordinatnya|koordinat|kordinatnya|kordinat|titik|gps|pencarian|ke\s+dalam|dalam|webapp|aplikasi|menuju|dari|ke|di|pada|dan|lalu|map|peta|navigasi|rute|arahkan|antar(?:kan)?|destinasi|tujuan|otomatis|dong|ya|aja|saja)\b/gi,
        ' '
      )
      .replace(/-?\d{1,2}\.\d{2,}\s*[,;\s]+\s*-?\d{1,3}\.\d{2,}/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleanedGmapsUrl || coords || cleanedPlace.length >= 2) {
      const geocodeQuery = cleanedGmapsUrl || cleanedPlace || `${coords?.lat},${coords?.lng}`;
      return {
        kind: 'app-action',
        screen: 'map-nav',
        params: coords
          ? {
              destLat: coords.lat,
              destLng: coords.lng,
              destName: cleanedPlace || `Titik GPS (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
              navAutoStart: wantsNav,
            }
          : { navAutoStart: wantsNav },
        appAction: {
          type: 'add-map-destination',
          name: cleanedPlace || undefined,
          query: geocodeQuery,
          lat: coords?.lat,
          lng: coords?.lng,
          openMap: true,
          startNav: wantsNav,
        },
        actionLabel: wantsNav ? `Navigasi ke ${cleanedPlace || 'Tujuan Baru'}` : 'Lihat Tujuan di Map',
        replyText: coords
          ? `Baik dengan senang hati, koordinat GPS **${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}**${
              cleanedPlace ? ` (${cleanedPlace})` : ''
            } langsung saya tambahkan dan simpan ke **Peta Bunawan Atelier** ya.`
          : cleanedGmapsUrl
            ? 'Baik dengan senang hati, tautan Google Maps tersebut langsung saya proses, saya tambahkan, dan saya simpan otomatis ke **Peta Bunawan Atelier** untuk Anda.'
            : wantsNav
              ? `Dengan senang hati, saya carikan lokasi dan alamat **${cleanedPlace}** untuk ditambahkan serta disimpan ke **Peta Bunawan Atelier** sekaligus menyiapkan navigasinya.`
              : `Baik, saya carikan tempat dan alamat **${cleanedPlace}** di luar peta bawaan lalu langsung saya tambahkan dan simpan ke **Peta Bunawan Atelier** untuk Anda.`,
      };
    }
  }

  // O. Kendali Tab Lagu (MP3 / M4A / WAV / OGG / FLAC / direct audio URL) dari halaman mana saja
  const isSingingOrDiaryRequest =
    /\b(?:nyanyi(?:in|kan)?|menyanyi|bernyanyi|karaoke\s+sendiri|my\s*diary|musik\s+diary|lagu\s+diary|backsound)\b/i.test(
      normalizedLower
    );
  const mentionsYoutubeOrVideo =
    /\b(?:youtube|yt|youtu\.be|my\s*channel|video|mv)\b/i.test(normalizedLower);
  const mentionsSongTabOrMp3 =
    /\b(?:tab\s+lagu|pemutar\s+lagu|playlist\s+lagu|mp3|m4a|wav|ogg|flac|aac|webm|audio\s+lagu)\b/i.test(
      normalizedLower
    );
  const directAudioMatch = clean.match(DIRECT_AUDIO_URL_REGEX);

  if (
    !isSingingOrDiaryRequest &&
    /\b(?:buka|lihat|tampilkan|ke)\s+(?:tab\s+lagu|pemutar\s+lagu|halaman\s+lagu|playlist\s+lagu)\b/i.test(
      normalizedLower
    )
  ) {
    return {
      kind: 'navigate',
      screen: 'hiburan',
      params: { hiburanMode: 'songs' },
      actionLabel: 'Buka Tab Lagu',
      replyText: 'Siap, Buna bukakan **Tab Lagu** di halaman Hiburan ya. Lagunya tetap jalan terus meski kamu pindah ke halaman lain.',
    };
  }

  if (!isSingingOrDiaryRequest && directAudioMatch) {
    const audioUrl = directAudioMatch[0];
    const cleanTitle = clean
      .replace(audioUrl, ' ')
      .replace(
        /\b(tolong|coba|silakan|buna|balqis|putar(?:kan)?|play|tambah(?:kan|in)?|masukkan|masukin|simpan|ke|di|tab|lagu|playlist|hiburan|link|url|mp3|dong|ya)\b/gi,
        ' '
      )
      .replace(/\s+/g, ' ')
      .trim();
    return {
      kind: 'app-action',
      screen: 'hiburan',
      params: { hiburanMode: 'songs' },
      stayOnCurrentScreen: true,
      appAction: {
        type: 'add-song-playlist',
        audioUrl,
        title: cleanTitle.length >= 2 ? cleanTitle.slice(0, 80) : undefined,
        openHiburan: false,
        autoPlay: true,
      },
      actionLabel: 'Tambah & Putar Lagu Audio',
      replyText: 'Sip, tautan lagu audionya langsung Buna simpan ke **Tab Lagu** dan putar sekarang ya. Tetap berjalan terus meski pindah halaman.',
    };
  }

  const wantsSongTabAction =
    !isSingingOrDiaryRequest &&
    !mentionsYoutubeOrVideo &&
    !/\b(?:komentar|keranjang|map|peta|alamat|gps)\b/i.test(normalizedLower) &&
    (mentionsSongTabOrMp3 ||
      /\b(?:putar(?:kan)?|play|setel|dengar(?:kan)?|cari(?:kan|in)?|tambah(?:kan|in)?|masukkan|masukin)\b.*\b(?:lagu|musik)\b/i.test(
        normalizedLower
      ));

  if (wantsSongTabAction) {
    const isExplicitAdd =
      /\b(?:tambah(?:kan|in)?|masukkan|masukin|simpan|cari(?:kan|in)?)\b/i.test(normalizedLower);
    const songQuery = clean
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/\bbunawan\s+atelier\b/gi, ' ')
      .replace(
        /\b(tolong|coba|silakan|mohon|buna|balqis|admin|cari(?:kan|in)?|temukan|dan|lalu|tambah(?:kan|in)?|masukkan|masukin|simpan|putar(?:kan)?|play|setel|main(?:kan)?|dengar(?:kan)?|link|url|tautan|lagu|musik|audio|mp3|m4a|wav|ogg|flac|aac|webm|ke\s+dalam|ke|di|dalam|tab|pemutar|playlist|hiburan|dong|ya|otomatis)\b/gi,
        ' '
      )
      .replace(/\s+/g, ' ')
      .trim();

    if (songQuery.length >= 2 || isExplicitAdd) {
      return {
        kind: 'app-action',
        screen: 'hiburan',
        params: { hiburanMode: 'songs' },
        stayOnCurrentScreen: true,
        appAction: isExplicitAdd
          ? {
              type: 'add-song-playlist',
              query: songQuery || undefined,
              openHiburan: false,
              autoPlay: true,
            }
          : {
              type: 'control-song',
              command: 'play',
              query: songQuery || undefined,
              openHiburan: false,
            },
        actionLabel: songQuery ? `Putar Lagu "${songQuery}"` : 'Putar Playlist Lagu',
        replyText: songQuery
          ? `Baik, Buna ${isExplicitAdd ? 'carikan dan tambahkan' : 'putarkan'} lagu **${songQuery}** di pemutar global ya. Lagunya tetap jalan terus walau kamu berpindah halaman.`
          : 'Baik, Buna putarkan lagu dari playlist **Tab Lagu** sekarang ya.',
      };
    }

    return {
      kind: 'app-action',
      screen: 'hiburan',
      params: { hiburanMode: 'songs' },
      stayOnCurrentScreen: true,
      appAction: { type: 'control-song', command: 'play', openHiburan: false },
      actionLabel: 'Putar Playlist Lagu',
      replyText: 'Oke, Buna putarkan lagu dari playlist sekarang ya.',
    };
  }

  // O2. Kendali Penuh Balqis: Cari lagu/link/playlist YouTube & Tambahkan ke Playlist Bunawan Atelier (Auto-Play & Auto-Next otomatis aktif)
  const addYoutubePlaylistIntent =
    !isSingingOrDiaryRequest &&
    !/\b(?:komentar|keranjang|map|peta|alamat|gps)\b/i.test(normalizedLower) &&
    (/\b(?:tambah(?:kan|in)?|masukkan|masukin|simpan|masuk)\b.*\b(?:youtube|yt|youtu\.be|playlist|my\s*channel|bunawan\s*atelier|lagu|musik|video)\b/i.test(
      normalizedLower
    ) ||
      /\b(?:cari(?:kan|in)?|temukan)\b.*\b(?:lagu|musik|video\s+musik|mv|ost|tembang|youtube|playlist)\b/i.test(
        normalizedLower
      ));

  if (addYoutubePlaylistIntent) {
    const directVid = extractYouTubeVideoId(clean);
    const directPlaylistId = extractYouTubePlaylistId(clean);
    const ytQuery = clean
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/\bbunawan\s+atelier\b/gi, ' ')
      .replace(
        /\b(tolong|coba|silakan|mohon|balqis|admin|cari(?:kan|in)?|temukan|dan|lalu|tambah(?:kan|in)?|masukkan|masukin|masuk|simpan|link|url|tautan|video|lagu|musik|youtube|yt|ke\s+dalam|ke|di|dalam|playlist|my\s*channel|hiburan|bunawan|atelier|dong|ya|otomatis|autoplay|auto\s*next)\b/gi,
        ' '
      )
      .replace(/\s+/g, ' ')
      .trim();

    if (directVid || directPlaylistId || ytQuery.length >= 2) {
      const directUrl = directVid
        ? `https://www.youtube.com/watch?v=${directVid}`
        : directPlaylistId
          ? `https://www.youtube.com/playlist?list=${directPlaylistId}`
          : undefined;
      return {
        kind: 'app-action',
        screen: 'hiburan',
        params: { hiburanMode: 'movies', autoPlay: true },
        appAction: {
          type: 'add-youtube-playlist',
          query: ytQuery || directVid || directPlaylistId || undefined,
          streamUrl: directUrl,
          openHiburan: true,
          autoPlay: true,
        },
        actionLabel: 'Buka & Putar Playlist YouTube',
        replyText: directPlaylistId
          ? 'Asik! Playlist YouTube itu langsung Balqis tambahin ke **Playlist Bunawan Atelier** dengan **Auto-Play & Auto-Next** otomatis aktif!'
          : directVid
            ? 'Asik! Link YouTube itu langsung Balqis tambahin ke **Playlist Bunawan Atelier** dan puter otomatis sekarang ya!'
            : `Sat-set bestie! Lagi Balqis cari lagu **"${ytQuery}"** di YouTube terus langsung aku tambahin ke **Playlist Bunawan Atelier** dengan Auto-Play & Auto-Next otomatis!`,
      };
    }
  }

  // 1. Memutar Lagu / Playlist YouTube pada Halaman Hiburan
  const playYoutubeIntent =
    !isSingingOrDiaryRequest &&
    (/\b(?:putar(?:kan)?|play|main(?:kan)?|nyalakan|setel|tonton|buka(?:kan)?|jalankan|lanjut(?:kan)?|dengar(?:kan)?)\b.*\b(?:youtube|playlist|my\s*channel|video\s+hiburan|musik\s+youtube|lagu|musik)\b/i.test(
      normalizedLower
    ) ||
      /^(?:putar(?:kan)?|play|main(?:kan)?|setel)\s+(?:playlist|video|youtube|lagu|musik)/i.test(
        normalizedLower
      ));

  if (playYoutubeIntent) {
    const publishedMovies = ctx.movies.filter((m) => m.published);
    const cleanedMovieQuery = clean
      .replace(/\bbunawan\s+atelier\b/gi, ' ')
      .replace(
        /\b(tolong|coba|silakan|mohon|balqis|buka(?:kan)?|putar(?:kan)?|play|main(?:kan)?|nyalakan|setel|tonton|jalankan|dengar(?:kan)?|halaman|menu|fitur|hiburan|playlist|youtube|my\s*channel|bunawan|atelier|video|lagu|musik|di|dong|ya)\b/gi,
        ' '
      )
      .replace(/\s+/g, ' ')
      .trim();
    const qLower = cleanedMovieQuery.toLowerCase();

    const matchedMovie =
      qLower.length >= 2
        ? publishedMovies.find(
            (m) => m.title.toLowerCase().includes(qLower) || m.genre.toLowerCase().includes(qLower)
          )
        : undefined;
    const defaultMovie = publishedMovies.find((m) => m.featured) || publishedMovies[0];
    const hasSpecificNewQuery = qLower.length >= 2 && !matchedMovie;

    return {
      kind: 'app-action',
      screen: 'hiburan',
      params: {
        hiburanMode: 'movies',
        movieId: hasSpecificNewQuery ? undefined : (matchedMovie || defaultMovie)?.id,
        autoPlay: true,
      },
      appAction: {
        type: 'play-youtube',
        movieId: hasSpecificNewQuery ? undefined : (matchedMovie || defaultMovie)?.id,
        query: hasSpecificNewQuery ? cleanedMovieQuery : (matchedMovie || defaultMovie)?.title,
      },
      actionLabel: 'Buka & Putar Playlist YouTube',
      replyText: hasSpecificNewQuery
        ? `Siap bestie! Lagi Balqis cari lagu/video YouTube **"${cleanedMovieQuery}"** terus langsung kita puter bareng di **Hiburan** ya!`
        : (matchedMovie || defaultMovie)
          ? `Gasss bestie! Langsung kita buka **Hiburan (My Channel)** buat puter playlist YouTube **"${(matchedMovie || defaultMovie)!.title}"**!`
          : 'Siap bestie! Membuka halaman **Hiburan (My Channel)** sekarang!',
    };
  }

  // 2. Memberi Komentar Publik via Voice
  const commentLeadMatch = normalizedLead.match(
    /^(?:beri|tulis|kirim|kasih|buat|tambahkan|isi)\s+(?:komentar|ulasan|review)\b(.*)$/i
  );
  if (commentLeadMatch) {
    let remainder = (commentLeadMatch[1] || '').trim();
    if (!remainder) {
      return {
        kind: 'navigate',
        screen: 'komentar',
        replyText:
          'Siap bestie! Aku bukain **Kolom Komentar Publik** ya. Kamu juga bisa langsung titip review lewat suara, misal: *"Beri komentar produknya kece parah atas nama Rani"*.',
        actionLabel: 'Buka Kolom Komentar',
      };
    }

    let authorName = 'Tamu Atelier';
    const authorMatch = remainder.match(
      /\b(?:atas\s+nama|nama\s+saya|oleh|dari)\s+([a-zA-Z0-9 ._-]{2,35})$/i
    );
    if (authorMatch && authorMatch[1]) {
      authorName = authorMatch[1].trim();
      remainder = remainder.slice(0, authorMatch.index).trim();
    }

    const activeProducts = ctx.products.filter((p) => p.active);
    let targetShowcaseKey = activeProducts[0] ? `prod-${activeProducts[0].id}` : 'prod-1';
    let targetTitle = activeProducts[0]?.name || 'Produk Unggulan';

    const targetMatch = remainder.match(
      /^(?:untuk|pada|tentang|di|ke)\s+(.+?)\s+(?:bahwa|berisi|yaitu|adalah|:|,)\s+(.+)$/i
    );
    if (targetMatch) {
      const targetQuery = targetMatch[1].trim().toLowerCase();
      remainder = targetMatch[2].trim();
      const prodHit = activeProducts.find((p) => p.name.toLowerCase().includes(targetQuery));
      if (prodHit) {
        targetShowcaseKey = `prod-${prodHit.id}`;
        targetTitle = prodHit.name;
      } else {
        const tripHit = ctx.trips.find((t) => t.dest.toLowerCase().includes(targetQuery));
        if (tripHit) {
          targetShowcaseKey = `jastip-${tripHit.id}`;
          targetTitle = `Jastip ${tripHit.dest}`;
        } else {
          const preHit = ctx.preloved.find((p) => p.name.toLowerCase().includes(targetQuery));
          if (preHit) {
            targetShowcaseKey = `pre-${preHit.id}`;
            targetTitle = preHit.name;
          }
        }
      }
    }

    const cleanCommentBody = remainder.replace(/^[:,\-"\s]+|["\s]+$/g, '').trim();
    if (!cleanCommentBody) {
      return {
        kind: 'navigate',
        screen: 'komentar',
        params: { showcaseKey: targetShowcaseKey },
        replyText: `Oke siap! Aku bukain **Kolom Komentar Publik** buat **${targetTitle}** ya bestie.`,
        actionLabel: 'Buka Kolom Komentar',
      };
    }

    return {
      kind: 'add-comment',
      screen: 'komentar',
      params: { showcaseKey: targetShowcaseKey },
      showcaseKey: targetShowcaseKey,
      authorName,
      commentText: cleanCommentBody,
      actionLabel: 'Lihat Komentar di Halaman Publik',
      replyText: `Asik! Komentar kece kamu buat **${targetTitle}** atas nama **${authorName}** udah langsung Balqis post nih:\n"${cleanCommentBody}"\n\nMeluncur ke Kolom Komentar sekarang!`,
    };
  }

  // 2b. Clear / Hapus Riwayat Chat dengan Balqis
  if (
    /\b(clear|hapus|bersihkan|reset|kosongkan|mulai\s+ulang)\s+(?:semua\s+)?(?:riwayat|history|jejak|isi\s+)?(?:chat|obrolan|percakapan)(?:\s+(?:dengan|sama|bareng)?\s*(?:balqis|ai|my\s*ai))?\b/i.test(
      normalizedLower
    )
  ) {
    return {
      kind: 'app-action',
      screen: 'ai-assistant',
      stayOnCurrentScreen: true,
      appAction: {
        type: 'ui-event',
        event: { type: 'ai-control', action: 'clear-chat' },
      },
      actionLabel: 'Clear Chat History Balqis',
      replyText:
        'Siap bestie! Semua riwayat chat sama Balqis udah aku bersihin sampai kinclong—yuk kita mulai obrolan baru yang lebih seru!',
    };
  }

  // 3. Mencari / Preview Produk via Voice
  const searchLeadMatch = normalizedLead.match(
    /^(?:cari(?:kan|in)?|temukan|search|tampilkan|tunjukkan|tunjukan|lihat(?:kan)?|preview|rekomendasikan)\s+(?:product\s+preview\s+|preview\s+produk\s+|preview\s+|produk\s+|koleksi\s+|item\s+|barang\s+)?(.+)$/i
  );
  const explicitProductWord = /\b(produk|etalase|katalog|preview|item\s+toko|barang\s+toko)\b/i.test(lower);
  const wantsInlinePreviewOnly =
    /\b(preview|tunjukkan|tunjukan|tampilkan|rekomendasi(?:kan)?)\b/i.test(lower) &&
    !/\b(buka\s+halaman|masuk\s+ke|pergi\s+ke|pindah\s+ke|buka\s+detail)\b/i.test(lower);
  if (
    searchLeadMatch &&
    (explicitProductWord ||
      !/\b(halaman|menu|fitur|map|peta|navigasi|rute|alamat|lokasi|koordinat|kordinat|gps|destinasi|tujuan|jalan|bandara|stasiun|mall|tempat|filter\s+tujuan|tv|youtube|playlist|lagu|musik|diary|kalender|3d|showroom|komentar|booking|keranjang|checkout|qris|pemesan|apk|ios|admin|login|balqis|ai|voice|game|onet|tetris|mario|pow\s*pet|mahjong|othello|tema\s*libur|hari\s*libur|animasi\s*libur|wisata|travel|travelling|liburan|hotel|itinerary|restoran|resto|kafe|cafe|kuliner|makanan|resep|cara\s+membuat)\b/i.test(
        searchLeadMatch[1]
      ))
  ) {
    const rawQuery = searchLeadMatch[1]
      .replace(/\b(yang|di\s+etalase|di\s+toko|dong|ya|saja|sesuai|kriteria)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (rawQuery.length >= 2) {
      const catHint = detectCategoryHint(rawQuery);
      const qLower = rawQuery.toLowerCase();
      const queryTokens = qLower.split(/\s+/).filter((t) => t.length >= 2);
      const activeProducts = ctx.products.filter((p) => p.active);

      const directMatches = activeProducts.filter((p) => {
        const haystack = `${p.name} ${p.catLabel} ${p.sub} ${p.desc} ${p.material || ''} ${p.variants.join(' ')} ${p.sku}`.toLowerCase();
        if (haystack.includes(qLower)) return true;
        return queryTokens.length > 0 && queryTokens.every((tk) => haystack.includes(tk));
      });

      const specificTokens = queryTokens.filter(
        (tk) => !CATEGORY_HINTS.some((c) => c.pattern.test(tk))
      );

      const matches =
        directMatches.length > 0
          ? directMatches
          : catHint
            ? activeProducts.filter((p) => p.catId === catHint.catId)
            : activeProducts.filter((p) => {
                const haystack = `${p.name} ${p.catLabel} ${p.sub} ${p.desc} ${p.material || ''}`.toLowerCase();
                return queryTokens.some((tk) => tk.length >= 3 && haystack.includes(tk));
              });

      const matchedProductIds = matches.slice(0, 4).map((p) => p.id);

      const topLines = matches
        .slice(0, 3)
        .map(
          (p) =>
            `• **${p.name}** (${p.catLabel}) — ${formatRp(p.price)} · ${
              p.availability === 'preorder' ? 'Pre-Order' : 'Ready Stock'
            }`
        );

      if (/\bdetail\b/i.test(lower) && matches[0]) {
        return {
          kind: 'search-product',
          screen: 'detail',
          params: { productId: matches[0].id },
          actionLabel: `Buka Detail ${matches[0].name}`,
          matchedProductIds: [matches[0].id],
          preferInlinePreview: false,
          replyText: `Ketemu nih bestie! **${matches[0].name}** (${formatRp(matches[0].price)}). Langsung aku bukain detailnya ya!`,
        };
      }

      const finalQuery =
        catHint && specificTokens.length === 0
          ? ''
          : specificTokens.length > 0 && catHint
            ? specificTokens.join(' ')
            : rawQuery;

      const replySummary =
        matches.length > 0
          ? `Ketemu **${matches.length} koleksi kece** buat **"${rawQuery}"**:\n${topLines.join('\n')}${
              wantsInlinePreviewOnly
                ? '\n\nNih pratinjaunya—tinggal intip atau langsung cemplungin ke keranjang ya!'
                : '\n\nLangsung kita buka preview & Etalase Produk-nya!'
            }`
          : `Wah belum nemu nama persis **"${rawQuery}"** nih bestie, tapi tenang—aku kasih lihat koleksi pilihan kece lainnya di Etalase ya!`;

      return {
        kind: 'search-product',
        screen: 'etalase',
        params: {
          cat: catHint ? catHint.catId : 'all',
          query: finalQuery,
        },
        actionLabel: 'Lihat Semua di Etalase',
        matchedProductIds: matchedProductIds.length > 0 ? matchedProductIds : activeProducts.slice(0, 3).map((p) => p.id),
        preferInlinePreview: wantsInlinePreviewOnly,
        replyText: replySummary,
      };
    }
  }

  // 4. Membuka Fitur & Halaman Webapp via Voice
  const openPageIntent =
    /^(?:buka(?:kan)?|masuk(?:\s+ke)?|tampilkan|lihat(?:kan)?|pergi\s+ke|pindah\s+ke|ke\s+halaman|arahkan\s+ke|navigasi(?:\s+ke)?|mulai\s+navigasi|akses|nyalakan|main(?:kan)?|open|go\s+to|show(?:\s+me)?|launch|antar(?:\s+ke)?)\b/i.test(
      normalizedLower
    );

  if (openPageIntent) {
    if (/\bdetail(?:\s+produk)?\b/i.test(normalizedLower)) {
      const cleanedProdQuery = normalizedLower
        .replace(/^(?:buka(?:kan)?|lihat(?:kan)?|tampilkan|masuk\s+ke)\s+(?:halaman\s+)?detail(?:\s+produk)?\s*/i, '')
        .trim();
      const activeProducts = ctx.products.filter((p) => p.active);
      const hit = cleanedProdQuery
        ? activeProducts.find((p) => p.name.toLowerCase().includes(cleanedProdQuery))
        : activeProducts[0];
      if (hit) {
        return {
          kind: 'search-product',
          screen: 'detail',
          params: { productId: hit.id },
          matchedProductIds: [hit.id],
          preferInlinePreview: false,
          actionLabel: `Buka Detail ${hit.name}`,
          replyText: `Meluncur! Ini detail **${hit.name}** (${formatRp(hit.price)})—ati-ati langsung naksir berat ya bestie!`,
        };
      }
    }

    const screenTarget = resolveScreenTarget(normalizedLower, ctx);
    if (screenTarget) {
      if (screenTarget.screen === 'login-admin') {
        return {
          kind: 'navigate',
          screen: 'login-admin',
          params: screenTarget.params,
          actionLabel: screenTarget.label,
          replyText:
            'Siap bestie! Aku anter ke halaman **Login Admin** ya. Masuk dulu pakai akun Owner atau Staf buat buka Dasbor Admin.',
        };
      }
      if (screenTarget.screen === 'admin') {
        return {
          kind: 'navigate',
          screen: 'admin',
          params: screenTarget.params,
          actionLabel: screenTarget.label,
          replyText: `Siap kapten kece! Membuka **${screenTarget.label.replace(/^Buka\s+/i, '')}** sekarang!`,
        };
      }
      if (screenTarget.screen === 'map-nav') {
        const isAutoNav = Boolean(screenTarget.params?.navAutoStart);
        return {
          kind: 'navigate',
          screen: 'map-nav',
          params: screenTarget.params,
          actionLabel: screenTarget.label,
          replyText: isAutoNav
            ? `Gaspol meluncur bestie! **Navigasi Layar Penuh**${
                screenTarget.params?.destName ? ` ke **${screenTarget.params.destName}**` : ''
              } udah aktif nih—layar HP bakal tetep nyala terus dan peta udah ikut pilihan Admin!`
            : `Siap! Ini **Map & Filter Tujuan**${
                screenTarget.params?.destName ? ` buat area **${screenTarget.params.destName}**` : ''
              } sesuai peta pilihan Admin. Tinggal gas jalan!`,
        };
      }
      return {
        kind: 'navigate',
        screen: screenTarget.screen,
        params: screenTarget.params,
        actionLabel: screenTarget.label,
        replyText: `Sat-set anti ribet! Langsung Balqis bukain **${screenTarget.label.replace(/^Buka\s+/i, '')}** buat kamu nih!`,
      };
    }

    const catHint = detectCategoryHint(normalizedLower);
    if (catHint) {
      return {
        kind: 'navigate',
        screen: 'etalase',
        params: { cat: catHint.catId },
        actionLabel: `Buka Kategori ${catHint.label}`,
        replyText: `Pilihan cakep nih bestie! Meluncur ke **Etalase Kategori ${catHint.label}** buat cuci mata!`,
      };
    }

    if (/\b(etalase|produk|katalog|toko|belanja|qr\s*produk|qr\s*code)\b/i.test(normalizedLower)) {
      return {
        kind: 'navigate',
        screen: 'etalase',
        params: { cat: 'all' },
        actionLabel: 'Buka Etalase Produk',
        replyText: 'Gasss! Balqis anter ke **Etalase Semua Produk**—selamat berburu wishlist favorit ya bestie!',
      };
    }
  }

  return null;
}
