import {
  AdminJobDeskPreset,
  AdminProfileSettings,
  AdminTab,
  AiAssistantSettings,
  ApkSettings,
  BookingSettings,
  Branch,
  CalendarEventItem,
  CalendarSettings,
  CategoryId,
  CommentItem,
  DiaryFilterId,
  DiaryMusicTrackId,
  DiaryPost,
  DiarySettings,
  DiscountVoucher,
  HolidayAnimationSettings,
  HotCategoryConfig,
  JastipTrip,
  KasirTaxSettings,
  MapApiSettings,
  MapProviderPreset,
  MovieApiSettings,
  MovieItem,
  MyTripCountrySettings,
  OrderRecord,
  PaymentSettings,
  PrelovedItem,
  Product,
  PublicNotificationItem,
  ShippingCourier,
  ShippingSettings,
  StreamingProviderPreset,
  TikTokLiveSettings,
  TvChannelItem,
  WebappThemeId,
  WebappThemePreset,
  WebSocketSettings,
} from '../types/atelier';
import { toYouTubeEmbedUrl } from '../utils/youtube';

export const IMAGES = {
  hero: '/src/assets/images/hero_mobile_scene_1796284630803.jpg',
  heroDesktop: '/src/assets/images/hero_desktop_scene_1796284631017.jpg',
  heroKebayaJogloMobile: '/src/assets/images/kebaya_joglo_mobile_1796501012970.jpg',
  heroKebayaJogloDesktop: '/src/assets/images/kebaya_joglo_desktop_1796501012857.jpg',
  heroHijabLuxuryMobile: '/src/assets/images/hijab_luxury_mobile_1796501935183.jpg',
  heroHijabLuxuryDesktop: '/src/assets/images/hijab_luxury_desktop_1796501935316.jpg',
  heroHijabOfficeMobile: '/src/assets/images/hijab_office_mobile_1796580633776.jpg',
  heroHijabOfficeDesktop: '/src/assets/images/hijab_office_desktop_1796580634464.jpg',
  heroNonHijabOfficeMobile: '/src/assets/images/nonhijab_office_mobile_1796600382758.jpg',
  heroNonHijabOfficeDesktop: '/src/assets/images/nonhijab_office_desktop_1796600382179.jpg',
  heroParisCoutureMobile: '/src/assets/images/fashion_couture_mobile_1797183222554.jpg',
  heroParisCoutureDesktop: '/src/assets/images/fashion_couture_desktop_1797183221007.jpg',
  heroSeoulChicMobile: '/src/assets/images/fashion_seoul_mobile_1797183223956.jpg',
  heroSeoulChicDesktop: '/src/assets/images/fashion_seoul_desktop_1797183224426.jpg',
  heroResortGoldMobile: '/src/assets/images/fashion_resort_mobile_1797183223833.jpg',
  heroResortGoldDesktop: '/src/assets/images/fashion_resort_desktop_1797183225501.jpg',
  heroHolidayNatal: '/src/assets/images/holiday_natal_woman_1797184494548.jpg',
  heroHolidayLebaran: '/src/assets/images/holiday_lebaran_woman_1797184494144.jpg',
  heroHolidayImlek: '/src/assets/images/holiday_imlek_woman_1797184495006.jpg',
  heroHolidayNyepi: '/src/assets/images/holiday_nyepi_woman_1797184497088.jpg',
  heroHolidayWaisak: '/src/assets/images/holiday_waisak_woman_1797184496795.jpg',
  heroHolidayKemerdekaan: '/src/assets/images/holiday_kemerdekaan_woman_1797184497049.jpg',
  heroHolidayVelvetKebaya: '/src/assets/images/branded_velvet_kebaya_couture_1796902603465.jpg',
  avatar: '/src/assets/images/atelier_pony_avatar_1796284633129.jpg',
  sunhat: '/src/assets/images/atelier_bags_hats_1796284631267.jpg',
  beauty: '/src/assets/images/atelier_cake_beauty_1796284631775.jpg',
  dress: '/src/assets/images/atelier_dress_heels_1796284630854.jpg',
  bag: '/src/assets/images/atelier_bags_hats_1796284631267.jpg',
  heels: '/src/assets/images/atelier_dress_heels_1796284630854.jpg',
  cake: '/src/assets/images/atelier_cake_beauty_1796284631775.jpg',
  pony: '/src/assets/images/atelier_pony_avatar_1796284633129.jpg',
  cakeFestiveCrimson: '/src/assets/images/theme_cake_festive_crimson_1797187652324.jpg',
  cakeModestEmerald: '/src/assets/images/theme_cake_modest_emerald_1797187654357.jpg',
  cakePastelCouture: '/src/assets/images/theme_cake_pastel_couture_1797187653273.jpg',
  ponyFestiveCape: '/src/assets/images/theme_pony_festive_cape_1797187654386.jpg',
  ponyModestSilk: '/src/assets/images/theme_pony_modest_silk_1797187654707.jpg',
  ponyChicAtelier: '/src/assets/images/theme_pony_chic_atelier_1797187655825.jpg',
  earrings: '/src/assets/images/atelier_pony_avatar_1796284633129.jpg',
};

export const CATEGORY_META: Record<CategoryId, { title: string; subs: string[] }> = {
  'aksesori-kepala': {
    title: 'Aksesoris Lainnya',
    subs: ['Semua', 'Topi Pantai', 'Bando Mutiara', 'Mahkota Mini', 'Jepit Floral'],
  },
  pakaian: {
    title: 'Pakaian & Gaun',
    subs: ['Semua', 'Blouse', 'Midi Dress', 'Celana Cream'],
  },
  tas: {
    title: 'Tas & Clutch',
    subs: ['Semua', 'Quilted Bag', 'Mini Chain'],
  },
  sepatu: {
    title: 'Sepatu & Heels',
    subs: ['Semua', 'Stiletto', 'Crystal Pump'],
  },
  kecantikan: {
    title: 'Kecantikan',
    subs: ['Semua', 'Lipstick', 'Skincare'],
  },
  'food-cake': {
    title: 'Food & Cake',
    subs: ['Semua', 'Layer Cake', 'Macarons', 'Hampers'],
  },
  'jastip-pony': {
    title: 'Jastip Little Pony',
    subs: ['Semua', 'Plushie', 'Figur Koleksi', 'Limited'],
  },
};

export const INITIAL_HOT_CATEGORIES: HotCategoryConfig[] = [
  { id: 'aksesori-kepala', shortLabel: 'Aksesoris', adminLabel: 'Aksesoris Lainnya', active: true, img: IMAGES.sunhat },
  { id: 'pakaian', shortLabel: 'Pakaian', adminLabel: 'Pakaian', active: true, img: IMAGES.dress },
  { id: 'tas', shortLabel: 'Tas', adminLabel: 'Tas', active: true, img: IMAGES.bag },
  { id: 'sepatu', shortLabel: 'Sepatu', adminLabel: 'Sepatu', active: true, img: IMAGES.heels },
  { id: 'kecantikan', shortLabel: 'Beauty', adminLabel: 'Kecantikan', active: true, img: IMAGES.beauty },
  { id: 'food-cake', shortLabel: 'Cake', adminLabel: 'Food & Cake', active: true, img: IMAGES.cake },
  { id: 'jastip-pony', shortLabel: 'Pony', adminLabel: 'Jastip Pony', active: true, img: IMAGES.pony },
];

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 1,
    sku: 'SKU-AT-014',
    name: 'Topi Pantai Floral Lavender',
    catId: 'aksesori-kepala',
    catLabel: 'Aksesoris Lainnya',
    sub: 'Topi Pantai',
    price: 349000,
    stock: 12,
    availability: 'ready',
    active: true,
    showcase: true,
    spotlight: true,
    rating: '4.9',
    reviews: 128,
    desc: 'Topi anyaman premium bertepi lebar dengan aksen bunga mawar sutra ungu dan bros mutiara emas. Ringan, sejuk, dan serasi untuk gaya garden-party maupun liburan.',
    variants: ['Lavender', 'Champagne', 'Rose Blush'],
    img: IMAGES.sunhat,
  },
  {
    id: 2,
    sku: 'SKU-AT-015',
    name: 'Sun Hat Cream Ribbon',
    catId: 'aksesori-kepala',
    catLabel: 'Aksesoris Lainnya',
    sub: 'Topi Pantai',
    price: 295000,
    stock: 9,
    availability: 'ready',
    active: true,
    showcase: false,
    rating: '4.8',
    reviews: 64,
    desc: 'Topi jerami halus dengan pita satin champagne krem yang dapat dilepas dan perlindungan UV UPF 50+.',
    variants: ['Champagne', 'Ivory'],
    img: IMAGES.sunhat,
  },
  {
    id: 3,
    sku: 'SKU-AT-016',
    name: 'Bando Mutiara Royal',
    catId: 'aksesori-kepala',
    catLabel: 'Aksesoris Lainnya',
    sub: 'Bando Mutiara',
    price: 189000,
    stock: 15,
    availability: 'ready',
    active: true,
    showcase: false,
    rating: '4.9',
    reviews: 92,
    desc: 'Bando berlapis beludru lembut dengan tatahan mutiara air tawar dan kristal berkilau.',
    variants: ['Pearl White', 'Amethyst'],
    img: IMAGES.earrings,
  },
  {
    id: 4,
    sku: 'SKU-AT-017',
    name: 'Mahkota Mini Amethyst',
    catId: 'aksesori-kepala',
    catLabel: 'Aksesoris Lainnya',
    sub: 'Mahkota Mini',
    price: 425000,
    stock: 5,
    availability: 'preorder',
    active: true,
    showcase: false,
    rating: '5.0',
    reviews: 41,
    desc: 'Tiara mini berlapiskan rose-gold dengan batu amethyst sintetis pilihan untuk acara spesial.',
    variants: ['Amethyst Gold', 'Crystal Silver'],
    img: IMAGES.pony,
  },
  {
    id: 5,
    sku: 'SKU-PK-021',
    name: 'Gaun Chiffon Lavender',
    catId: 'pakaian',
    catLabel: 'Pakaian',
    sub: 'Midi Dress',
    price: 689000,
    stock: 7,
    availability: 'ready',
    active: true,
    showcase: false,
    spotlight: true,
    rating: '4.9',
    reviews: 105,
    desc: 'Gaun midi berbahan chiffon sutra lembut dengan siluet A-line dan detail lipit halus di bagian pinggang.',
    variants: ['Lavender S', 'Lavender M', 'Champagne M'],
    img: IMAGES.dress,
  },
  {
    id: 6,
    sku: 'SKU-PK-022',
    name: 'Blouse Off-Shoulder',
    catId: 'pakaian',
    catLabel: 'Pakaian',
    sub: 'Blouse',
    price: 459000,
    stock: 11,
    availability: 'ready',
    active: true,
    showcase: false,
    rating: '4.8',
    reviews: 53,
    desc: 'Blouse lengan balon berbahan organza lembut yang memberi siluet anggun untuk makan malam maupun brunch.',
    variants: ['Ivory', 'Blush Pink'],
    img: IMAGES.dress,
  },
  {
    id: 7,
    sku: 'SKU-PK-023',
    name: 'High-Waist Cream Pants',
    catId: 'pakaian',
    catLabel: 'Pakaian',
    sub: 'Celana Cream',
    price: 520000,
    stock: 8,
    availability: 'ready',
    active: true,
    showcase: false,
    rating: '4.8',
    reviews: 48,
    desc: 'Celana potongan high-waist bernuansa champagne cream dengan bahan wool-blend yang jatuh rapi.',
    variants: ['Cream S', 'Cream M', 'Cream L'],
    img: IMAGES.bag,
  },
  {
    id: 8,
    sku: 'SKU-PK-024',
    name: 'Ruffle Silk Top',
    catId: 'pakaian',
    catLabel: 'Pakaian',
    sub: 'Blouse',
    price: 399000,
    stock: 10,
    availability: 'preorder',
    active: true,
    showcase: false,
    rating: '4.7',
    reviews: 37,
    desc: 'Atasan sutra satin beraksen ruffle halus di kerah yang memancarkan kilau lembut.',
    variants: ['Rosewood', 'Pearl'],
    img: IMAGES.dress,
  },
  {
    id: 9,
    sku: 'SKU-TS-031',
    name: 'Tas Quilted Champagne',
    catId: 'tas',
    catLabel: 'Tas',
    sub: 'Quilted Bag',
    price: 890000,
    stock: 6,
    availability: 'ready',
    active: true,
    showcase: false,
    spotlight: true,
    rating: '4.9',
    reviews: 88,
    desc: 'Tas bahu kulit quilted premium berhiaskan rantai emas muda dan pengunci berlogo Atelier.',
    variants: ['Champagne', 'Burgundy'],
    img: IMAGES.bag,
  },
  {
    id: 10,
    sku: 'SKU-TS-032',
    name: 'Royal Crest Clutch',
    catId: 'tas',
    catLabel: 'Tas',
    sub: 'Mini Chain',
    price: 640000,
    stock: 7,
    availability: 'ready',
    active: true,
    showcase: false,
    rating: '4.8',
    reviews: 44,
    desc: 'Clutch mungil berlapis satin dengan rantai bahu yang dapat disembunyikan untuk acara malam.',
    variants: ['Champagne Gold', 'Velvet Plum'],
    img: IMAGES.bag,
  },
  {
    id: 11,
    sku: 'SKU-SP-041',
    name: 'Stiletto Champagne Crystal',
    catId: 'sepatu',
    catLabel: 'Sepatu',
    sub: 'Stiletto',
    price: 749000,
    stock: 6,
    availability: 'ready',
    active: true,
    showcase: false,
    spotlight: true,
    rating: '4.9',
    reviews: 76,
    desc: 'Sepatu hak 8cm berbalut satin champagne dengan pita kristal berkilau yang nyaman di kaki.',
    variants: ['EU 37', 'EU 38', 'EU 39'],
    img: IMAGES.heels,
  },
  {
    id: 12,
    sku: 'SKU-SP-042',
    name: 'Ivory Satin Heels',
    catId: 'sepatu',
    catLabel: 'Sepatu',
    sub: 'Crystal Pump',
    price: 695000,
    stock: 8,
    availability: 'preorder',
    active: true,
    showcase: false,
    rating: '4.8',
    reviews: 52,
    desc: 'Pump klasik warna gading dengan bantalan empuk berlapis kulit domba lembut.',
    variants: ['EU 36', 'EU 37', 'EU 38'],
    img: IMAGES.heels,
  },
  {
    id: 13,
    sku: 'SKU-KC-051',
    name: 'Atelier Velvet Lip Set',
    catId: 'kecantikan',
    catLabel: 'Kecantikan',
    sub: 'Lipstick',
    price: 325000,
    stock: 18,
    availability: 'ready',
    active: true,
    showcase: false,
    spotlight: true,
    rating: '4.9',
    reviews: 142,
    desc: 'Set lipstik velvet 3 warna (Rosewood, Royal Berry, Champagne Nude) berformula melembapkan.',
    variants: ['Shade #04 Lavender', 'Rosewood Trio'],
    img: IMAGES.beauty,
  },
  {
    id: 14,
    sku: 'SKU-KC-052',
    name: 'Lavender Glow Serum',
    catId: 'kecantikan',
    catLabel: 'Kecantikan',
    sub: 'Skincare',
    price: 410000,
    stock: 14,
    availability: 'ready',
    active: true,
    showcase: false,
    rating: '4.9',
    reviews: 95,
    desc: 'Serum wajah dengan ekstrak lavender Prancis dan niacinamide untuk kulit bercahaya sehat.',
    variants: ['30 ml', '50 ml'],
    img: IMAGES.beauty,
  },
  {
    id: 15,
    sku: 'SKU-FC-061',
    name: '3-Tier Royal Berry Cake',
    catId: 'food-cake',
    catLabel: 'Food & Cake',
    sub: 'Layer Cake',
    price: 580000,
    stock: 4,
    availability: 'preorder',
    active: true,
    showcase: false,
    spotlight: true,
    rating: '5.0',
    reviews: 63,
    desc: 'Kue spons vanila Madagascar tiga tingkat dengan krim mascarpone berry segar dan hiasan bunga gula.',
    variants: ['Ukuran Medium', 'Ukuran Grand'],
    img: IMAGES.cake,
  },
  {
    id: 16,
    sku: 'SKU-FC-062',
    name: 'Lavender Macaron Box',
    catId: 'food-cake',
    catLabel: 'Food & Cake',
    sub: 'Macarons',
    price: 185000,
    stock: 16,
    availability: 'ready',
    active: true,
    showcase: false,
    rating: '4.9',
    reviews: 112,
    desc: 'Kotak berisi 12 macaron autentik rasa lavender honey, raspberry rose, dan vanilla bean.',
    variants: ['Box Isi 12', 'Box Isi 24'],
    img: IMAGES.cake,
  },
  {
    id: 17,
    sku: 'SKU-JP-071',
    name: 'Pegasus Tiara Collectible',
    catId: 'jastip-pony',
    catLabel: 'Jastip Pony',
    sub: 'Figur Koleksi',
    price: 495000,
    stock: 9,
    availability: 'preorder',
    active: true,
    showcase: true,
    spotlight: true,
    rating: '5.0',
    reviews: 84,
    desc: 'Figur koleksi edisi terbatas dari Tokyo lengkap dengan mahkota kristal mini dan kotak eksklusif.',
    variants: ['Jastip Jepang', 'Special Box'],
    img: IMAGES.pony,
  },
  {
    id: 18,
    sku: 'SKU-JP-072',
    name: 'Rainbow Mane Plushie',
    catId: 'jastip-pony',
    catLabel: 'Jastip Pony',
    sub: 'Plushie',
    price: 360000,
    stock: 11,
    availability: 'preorder',
    active: true,
    showcase: false,
    rating: '4.9',
    reviews: 71,
    desc: 'Boneka plushie super lembut berbulu pastel dengan surai pelangi dan pita satin.',
    variants: ['Pastel Edition', 'Sparkle Edition'],
    img: IMAGES.pony,
  },
];

export const INITIAL_PRELOVED: PrelovedItem[] = [
  { id: 1, name: 'Tas Quilted Champagne', cat: 'Tas', cond: 'Like New 98%', price: 590000, sold: false, showcase: true, img: IMAGES.bag },
  { id: 2, name: 'Gaun Chiffon Lavender', cat: 'Pakaian', cond: 'Mulus 95%', price: 420000, sold: false, showcase: false, img: IMAGES.dress },
  { id: 3, name: 'Stiletto Champagne Crystal', cat: 'Sepatu', cond: 'Mulus 95%', price: 480000, sold: true, showcase: false, img: IMAGES.heels },
  { id: 4, name: 'Topi Pantai Floral Lavender', cat: 'Aksesoris', cond: 'Like New 98%', price: 210000, sold: false, showcase: false, img: IMAGES.sunhat },
];

export const INITIAL_ORDERS: OrderRecord[] = [
  {
    id: 'ORD-2026-014',
    status: 'Booking',
    name: 'Nadia Putri Maharani',
    wa: '0812-8490-3321',
    email: 'nadia.putri@mail.id',
    address: 'Jl. Kemang Raya No. 48, Jakarta Selatan (12730)',
    payment: 'QRIS',
    proof: 'bukti_qris_nadia.jpg',
    total: 954000,
    items: ['Topi Pantai Floral Lavender (1x)', '3-Tier Royal Berry Cake (1x)'],
    createdAt: 'Hari ini • 09:15',
  },
  {
    id: 'ORD-2026-013',
    status: 'Booking',
    name: 'Clarissa Wijaya',
    wa: '0818-7721-9044',
    email: 'clarissa.w@mail.id',
    address: 'Jl. Dago Pakar Barat No. 12, Bandung (40198)',
    payment: 'Transfer Bank BCA',
    proof: 'bukti_bca_clarissa.jpg',
    total: 1304000,
    items: ['Pegasus Tiara Collectible (2x)', 'Anting Amethyst Royal (1x)'],
    createdAt: 'Hari ini • 08:40',
  },
  {
    id: 'ORD-2026-012',
    status: 'Lunas',
    name: 'Salsabila Azzahra',
    wa: '0856-9102-4418',
    email: 'salsa.azzahra@mail.id',
    address: 'Cluster Emerald Blok B4, Tangerang Selatan (15310)',
    payment: 'Transfer Bank BCA',
    proof: 'bukti_bca_salsa.jpg',
    total: 1604000,
    items: ['Gaun Chiffon Lavender (1x)', 'Tas Quilted Champagne (1x)'],
    createdAt: 'Kemarin • 19:20',
  },
  {
    id: 'ORD-2026-011',
    status: 'Lunas',
    name: 'Bella Kartika',
    wa: '0813-4409-1182',
    email: 'bella.kartika@mail.id',
    address: 'Jl. Darmo Permai Selatan No. 7, Surabaya (60226)',
    payment: 'QRIS',
    proof: 'bukti_qris_bella.jpg',
    total: 395000,
    items: ['Lavender Macaron Box (2x)'],
    createdAt: 'Kemarin • 15:05',
  },
  {
    id: 'ORD-2026-010',
    status: 'Lunas',
    name: 'Rania Kusuma',
    wa: '0811-2290-7741',
    email: 'rania.kusuma@mail.id',
    address: 'Jl. Setiabudi Tengah No. 15, Jakarta Selatan (12910)',
    payment: 'Transfer Bank BCA',
    proof: 'bukti_bca_rania.jpg',
    total: 1099000,
    items: ['Stiletto Champagne Crystal (1x)', 'Atelier Velvet Lip Set (1x)'],
    createdAt: '2 hari lalu',
  },
];

export const MANCANEGARA_COUNTRY_OPTIONS: string[] = [
  'Jepang',
  'Korea Selatan',
  'Prancis',
  'Singapura',
  'Inggris',
  'Italia',
  'Swiss',
  'Amerika Serikat',
  'Australia',
  'Thailand',
  'Malaysia',
  'Uni Emirat Arab',
];

export const INDONESIA_DOMESTIC_CITY_OPTIONS: string[] = [
  'Jakarta',
  'Bandung',
  'Surabaya',
  'Bali',
  'Yogyakarta',
  'Medan',
  'Semarang',
  'Makassar',
  'Palembang',
  'Balikpapan',
  'Batam',
  'Solo',
];

export const INITIAL_MY_TRIP_SETTINGS: MyTripCountrySettings = {
  displayMode: 'all',
  selectedCountries: [],
  selectedDomesticCities: [],
  showCountryFilterOnPublicPage: false,
};

export function extractTripCountry(
  trip: Pick<JastipTrip, 'country' | 'dest' | 'city'>
): string {
  const explicit = (trip.country || '').trim();
  if (explicit) return explicit;
  const rawDest = (trip.dest || '').trim();
  if (!rawDest) return (trip.city || 'Mancanegara').trim() || 'Mancanegara';
  const head = rawDest.split('(')[0].split(',')[0].split(' - ')[0].trim();
  if (/indonesia|jakarta|bandung|surabaya|bali|yogyakarta|jogja|medan|semarang|makassar|solo/i.test(rawDest)) {
    return 'Indonesia';
  }
  if (/^korea$/i.test(head) || /seoul|busan/i.test(rawDest)) return 'Korea Selatan';
  if (/japan|jepang|tokyo|osaka|kyoto/i.test(rawDest)) return 'Jepang';
  if (/france|prancis|paris/i.test(rawDest)) return 'Prancis';
  if (/singapore|singapura/i.test(rawDest)) return 'Singapura';
  if (/uk|inggris|london|england|britain/i.test(rawDest)) return 'Inggris';
  return head || 'Mancanegara';
}

export function isDomesticIndonesianTrip(
  trip: Pick<JastipTrip, 'country' | 'dest' | 'city'> & { regionScope?: 'mancanegara' | 'domestik' }
): boolean {
  if (trip.regionScope === 'domestik') return true;
  if (trip.regionScope === 'mancanegara') return false;
  return extractTripCountry(trip).toLowerCase() === 'indonesia';
}

export const INITIAL_TRIPS: JastipTrip[] = [
  {
    id: 1,
    key: 'tokyo',
    country: 'Jepang',
    city: 'Tokyo',
    dest: 'Jepang (Tokyo)',
    badge: 'Tokyo • 12 Des',
    spot: 'Shibuya Loft & Ginza, Tokyo',
    dates: '10 – 18 Des 2026',
    closePo: '12 Des',
    eta: '18 Des',
    fee: 45000,
    open: true,
    showcase: true,
    x: 82,
    y: 33,
    lat: 35.6595,
    lng: 139.7004,
    storePlaceholder: 'Contoh: Shibuya Loft / Kiddyland Tokyo',
    stops: [
      { day: '10 – 11 Des', place: 'Shibuya Loft & Kiddyland', note: 'Koleksi karakter, aksesori & suvenir' },
      { day: '12 – 13 Des', place: 'Ginza Six & Harajuku', note: 'Fashion boutique, tas & produk kecantikan' },
    ],
  },
  {
    id: 2,
    key: 'seoul',
    country: 'Korea Selatan',
    city: 'Seoul',
    dest: 'Korea Selatan (Seoul)',
    badge: 'Seoul • 20 Des',
    spot: 'Myeongdong & Hongdae, Seoul',
    dates: '18 – 26 Des 2026',
    closePo: '20 Des',
    eta: '26 Des',
    fee: 40000,
    open: true,
    showcase: false,
    x: 69,
    y: 39,
    lat: 37.5636,
    lng: 126.9826,
    storePlaceholder: 'Contoh: Olive Young Myeongdong / Gentle Monster',
    stops: [
      { day: '18 – 19 Des', place: 'Myeongdong & Olive Young', note: 'Skincare, lip set & kosmetik Korea' },
      { day: '20 Des', place: 'Hongdae & Seongsu-dong', note: 'Streetwear, tas & aksesori lokal' },
    ],
  },
  {
    id: 3,
    key: 'paris',
    country: 'Prancis',
    city: 'Paris',
    dest: 'Prancis (Paris)',
    badge: 'Paris • 05 Jan',
    spot: 'Champs-Élysées & Le Marais, Paris',
    dates: '03 – 14 Jan 2027',
    closePo: '05 Jan',
    eta: '14 Jan',
    fee: 75000,
    open: false,
    showcase: false,
    x: 19,
    y: 30,
    lat: 48.8698,
    lng: 2.3319,
    storePlaceholder: 'Contoh: Galeries Lafayette / Sephora Champs-Élysées',
    stops: [
      { day: '03 – 04 Jan', place: 'Champs-Élysées & Galeries Lafayette', note: 'Parfum, tas & koleksi butik Paris' },
      { day: '05 Jan', place: 'Le Marais Boutique', note: 'Aksesoris unik & curated preloved' },
    ],
  },
  {
    id: 4,
    key: 'singapura',
    country: 'Singapura',
    city: 'Singapura',
    dest: 'Singapura (Orchard Road)',
    badge: 'Singapura • 28 Des',
    spot: 'Orchard Road & Marina Bay Sands',
    dates: '27 – 30 Des 2026',
    closePo: '28 Des',
    eta: '31 Des',
    fee: 35000,
    open: true,
    showcase: false,
    x: 74,
    y: 51,
    lat: 1.3048,
    lng: 103.8318,
    storePlaceholder: 'Contoh: ION Orchard / Sephora Singapura',
    stops: [
      { day: '27 – 28 Des', place: 'ION Orchard & Takashimaya', note: 'Tas desainer, parfum & kosmetik eksklusif' },
      { day: '29 Des', place: 'The Shoppes at Marina Bay', note: 'Koleksi butik mewah & suvenir Singapura' },
    ],
  },
  {
    id: 5,
    key: 'london',
    country: 'Inggris',
    city: 'London',
    dest: 'Inggris (London)',
    badge: 'London • 18 Jan',
    spot: 'Oxford Street & Covent Garden',
    dates: '15 – 24 Jan 2027',
    closePo: '18 Jan',
    eta: '26 Jan',
    fee: 80000,
    open: false,
    showcase: false,
    x: 16,
    y: 26,
    lat: 51.5142,
    lng: -0.1494,
    storePlaceholder: 'Contoh: Selfridges Oxford St / Harrods London',
    stops: [
      { day: '15 – 17 Jan', place: 'Selfridges & Bond Street', note: 'Koleksi fashion Inggris, parfum & aksesoris' },
      { day: '18 Jan', place: 'Harrods & Covent Garden', note: 'Teh artisan, cokelat & tas butik London' },
    ],
  },
  {
    id: 6,
    key: 'jakarta',
    country: 'Indonesia',
    regionScope: 'domestik',
    city: 'Jakarta',
    dest: 'Indonesia (Jakarta)',
    badge: 'Jakarta • 15 Des',
    spot: 'Plaza Indonesia & Senayan City',
    dates: '14 – 16 Des 2026',
    closePo: '15 Des',
    eta: '17 Des',
    fee: 20000,
    open: true,
    showcase: false,
    x: 75,
    y: 55,
    lat: -6.1931,
    lng: 106.8218,
    storePlaceholder: 'Contoh: Plaza Indonesia / Grand Indonesia',
    stops: [
      { day: '14 Des', place: 'Plaza Indonesia & Grand Indonesia', note: 'Koleksi butik & dessert pop-up Jakarta' },
      { day: '15 – 16 Des', place: 'Senayan City & Pacific Place', note: 'Fashion modest, tas & produk kecantikan' },
    ],
  },
  {
    id: 7,
    key: 'bandung',
    country: 'Indonesia',
    regionScope: 'domestik',
    city: 'Bandung',
    dest: 'Indonesia (Bandung)',
    badge: 'Bandung • 22 Des',
    spot: 'Paris Van Java & Jalan Dago',
    dates: '21 – 23 Des 2026',
    closePo: '22 Des',
    eta: '24 Des',
    fee: 18000,
    open: true,
    showcase: false,
    x: 76,
    y: 56,
    lat: -6.8898,
    lng: 107.5957,
    storePlaceholder: 'Contoh: Paris Van Java / Kue & Roti Artisan Bandung',
    stops: [
      { day: '21 Des', place: 'Paris Van Java & Cihampelas', note: 'Kurasi busana lokal & aksesori butik' },
      { day: '22 Des', place: 'Dago & Braga Culinary', note: 'Oleh-oleh kue & kopi khas Bandung' },
    ],
  },
  {
    id: 8,
    key: 'bali',
    country: 'Indonesia',
    regionScope: 'domestik',
    city: 'Bali',
    dest: 'Indonesia (Bali)',
    badge: 'Bali • 30 Des',
    spot: 'Seminyak Village & Beachwalk Kuta',
    dates: '29 Des – 02 Jan 2027',
    closePo: '30 Des',
    eta: '03 Jan',
    fee: 25000,
    open: false,
    showcase: false,
    x: 78,
    y: 58,
    lat: -8.6905,
    lng: 115.1628,
    storePlaceholder: 'Contoh: Seminyak Village / Beachwalk Kuta',
    stops: [
      { day: '29 – 30 Des', place: 'Seminyak Village & Canggu', note: 'Resort wear, tas rotan artisan & body care' },
      { day: '31 Des', place: 'Beachwalk & Ubud Craft', note: 'Suvenir eksklusif & kue khas Bali' },
    ],
  },
];

export const INITIAL_MOVIES: MovieItem[] = [
  {
    id: 1,
    title: 'Big Buck Bunny · My Channel 4K',
    genre: 'Animasi',
    year: '2026',
    duration: '9m 56s',
    totalTime: '00:09:56',
    rating: '4.9',
    featured: true,
    published: true,
    poster: 'https://i.ytimg.com/vi/YE7VzlLtp-4/hqdefault.jpg',
    streamUrl: 'https://www.youtube.com/watch?v=YE7VzlLtp-4',
    desc: 'Video streaming YouTube unggulan di My Channel Bunawan Atelier dengan visual sinematik penuh warna.',
  },
  {
    id: 2,
    title: 'Sintel — Fantasy Short Film',
    genre: 'Fantasi',
    year: '2026',
    duration: '14m 48s',
    totalTime: '00:14:48',
    rating: '4.9',
    featured: false,
    published: true,
    poster: 'https://i.ytimg.com/vi/eRsGyueVLvQ/hqdefault.jpg',
    streamUrl: 'https://www.youtube.com/watch?v=eRsGyueVLvQ',
    desc: 'Kisah petualangan epik dari saluran resmi Blender di YouTube untuk menemani waktu santai.',
  },
  {
    id: 3,
    title: 'Tears of Steel — Sci-Fi Featurette',
    genre: 'Romantis',
    year: '2026',
    duration: '12m 14s',
    totalTime: '00:12:14',
    rating: '4.8',
    featured: false,
    published: true,
    poster: 'https://i.ytimg.com/vi/R6MlUcmOul8/hqdefault.jpg',
    streamUrl: 'https://www.youtube.com/watch?v=R6MlUcmOul8',
    desc: 'Film pendek sinematik di Amsterdam yang ditayangkan langsung melalui streaming YouTube My Channel.',
  },
  {
    id: 4,
    title: 'Spring — Animated Nature Story',
    genre: 'Traveling & Alam',
    year: '2026',
    duration: '7m 44s',
    totalTime: '00:07:44',
    rating: '4.9',
    featured: false,
    published: true,
    poster: 'https://i.ytimg.com/vi/WhWc3b3KhnY/hqdefault.jpg',
    streamUrl: 'https://www.youtube.com/watch?v=WhWc3b3KhnY',
    desc: 'Nuansa pegunungan berkabut dan alunan musik lembut dalam tayangan pendek YouTube pilihan kurator.',
  },
];

export const INITIAL_TV_CHANNELS: TvChannelItem[] = [
  {
    id: 201,
    name: 'TVRI Nasional HD',
    category: 'Hiburan',
    country: 'Indonesia',
    streamUrl: 'https://ott-balancer.tvri.go.id/live/eds/Nasional/hls/Nasional.m3u8',
    protocol: 'hls',
    logo: IMAGES.hero,
    live: true,
    published: true,
  },
  {
    id: 202,
    name: 'Metro TV Indonesia',
    category: 'Berita',
    country: 'Indonesia',
    streamUrl: 'https://edge.medcom.id/live-edge/smil:metro.smil/playlist.m3u8',
    protocol: 'hls',
    logo: IMAGES.sunhat,
    live: true,
    published: true,
  },
  {
    id: 203,
    name: 'BTV (BeritaSatu TV)',
    category: 'Berita',
    country: 'Indonesia',
    streamUrl: 'https://lnd0t3b922.tenbytecdn.com/ta-sg1/90369cf5-6ac2-411d-b3d0-15fae10a2e2c/master.m3u8',
    protocol: 'hls',
    logo: IMAGES.dress,
    live: true,
    published: true,
  },
  {
    id: 204,
    name: 'Garuda TV HD',
    category: 'Berita',
    country: 'Indonesia',
    streamUrl: 'https://hgmtv.com:19360/garudatvlivestreaming/garudatvlivestreaming.m3u8',
    protocol: 'hls',
    logo: IMAGES.bag,
    live: true,
    published: true,
  },
  {
    id: 205,
    name: 'Nusantara TV HD',
    category: 'Hiburan',
    country: 'Indonesia',
    streamUrl: 'https://nusantaratv.siar.us/nusantaratv/live/playlist.m3u8',
    protocol: 'hls',
    logo: IMAGES.cake,
    live: true,
    published: true,
  },
  {
    id: 206,
    name: 'Magna Channel Lifestyle',
    category: 'Lifestyle',
    country: 'Indonesia',
    streamUrl: 'https://edge.medcom.id/live-edge/smil:mgnch.smil/playlist.m3u8',
    protocol: 'hls',
    logo: IMAGES.beauty,
    live: true,
    published: true,
  },
  {
    id: 207,
    name: 'TVRI Jakarta HD',
    category: 'Hiburan',
    country: 'Indonesia',
    streamUrl: 'https://ott-balancer.tvri.go.id/live/eds/DKI/hls/DKI.m3u8',
    protocol: 'hls',
    logo: IMAGES.pony,
    live: true,
    published: true,
  },
  {
    id: 101,
    name: 'Bunawan Open Cinema TV',
    category: 'Hiburan',
    country: 'Global',
    streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    protocol: 'hls',
    logo: IMAGES.hero,
    live: true,
    published: true,
  },
  {
    id: 102,
    name: 'NASA Public TV HD',
    category: 'Sains & Edukasi',
    country: 'USA (Open)',
    streamUrl: 'https://ntv1.akamaized.net/hls/live/2014075/NASA-NTV1-HLS/master.m3u8',
    protocol: 'hls',
    logo: IMAGES.pony,
    live: true,
    published: true,
  },
  {
    id: 103,
    name: 'DW News English (Free TV)',
    category: 'Berita',
    country: 'Jerman',
    streamUrl: 'https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8',
    protocol: 'hls',
    logo: IMAGES.sunhat,
    live: true,
    published: true,
  },
  {
    id: 104,
    name: 'France 24 Live (Free TV)',
    category: 'Berita',
    country: 'Prancis',
    streamUrl: 'https://static.france24.com/live/F24_EN_HI_HLS/live_web.m3u8',
    protocol: 'hls',
    logo: IMAGES.dress,
    live: true,
    published: true,
  },
  {
    id: 105,
    name: 'Red Bull Lifestyle & Music',
    category: 'Musik',
    country: 'Global',
    streamUrl: 'https://rbmn-live.akamaized.net/hls/live/590964/BoRB-AT/master.m3u8',
    protocol: 'hls',
    logo: IMAGES.bag,
    live: true,
    published: true,
  },
  {
    id: 106,
    name: 'Blender Animation 24/7',
    category: 'Animasi',
    country: 'Open-Source',
    streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
    protocol: 'mp4',
    logo: IMAGES.cake,
    live: true,
    published: true,
  },
];

export const INITIAL_COMMENTS: Record<string, CommentItem[]> = {
  'prod-1': [
    { id: 'c1', user: 'clarissa_w', time: '10 menit lalu', text: 'Warnanya cantik banget, apakah lingkar topinya muat untuk ukuran dewasa?' },
    { id: 'c2', user: 'salsa_azzahra', time: '25 menit lalu', text: 'Sudah checkout barusan! Ditunggu ya kak pengirimannya.' },
  ],
  'jastip-1': [
    { id: 'c3', user: 'bella_k', time: '1 jam lalu', text: 'Kak kalau titip versi Limited Japan masih bisa ikut batch 12 Des?' },
  ],
  'pre-1': [
    { id: 'c4', user: 'rania_kusuma', time: '2 jam lalu', text: 'Kondisi kulitnya masih mulus banget ya, ada dustbag aslinya?' },
  ],
};

export const INITIAL_CART: import('../types/atelier').CartItem[] = [];

export const INITIAL_PAYMENT_SETTINGS: PaymentSettings = {
  bankName: 'BCA',
  rekNo: '5280-4419-88',
  rekHolder: 'Bunawan Atelier',
  qrisFilename: 'qris_bunawan_2026.png',
};

export const INITIAL_KASIR_TAX_SETTINGS: KasirTaxSettings = {
  enabled: true,
  ratePercent: 10,
  label: 'PPN',
};

export const MAP_PROVIDER_PRESETS: Record<
  MapProviderPreset,
  {
    label: string;
    group: 'Open-Source Free Map' | 'Pilihan Map Lainnya';
    requiresKey: boolean;
    tileUrl: string;
    attribution: string;
  }
> = {
  osm: {
    label: 'OpenStreetMap Standard (Free)',
    group: 'Open-Source Free Map',
    requiresKey: false,
    tileUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap contributors',
  },
  'osm-hot': {
    label: 'OpenStreetMap Humanitarian HOT (Free)',
    group: 'Open-Source Free Map',
    requiresKey: false,
    tileUrl: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap contributors, HOT',
  },
  'carto-voyager': {
    label: 'CARTO Voyager Clean (Free)',
    group: 'Open-Source Free Map',
    requiresKey: false,
    tileUrl: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    attribution: '© OpenStreetMap & CARTO',
  },
  'carto-light': {
    label: 'CARTO Positron Light (Free)',
    group: 'Open-Source Free Map',
    requiresKey: false,
    tileUrl: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution: '© OpenStreetMap & CARTO',
  },
  'carto-dark': {
    label: 'CARTO Dark Matter (Free)',
    group: 'Open-Source Free Map',
    requiresKey: false,
    tileUrl: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '© OpenStreetMap & CARTO',
  },
  opentopo: {
    label: 'OpenTopoMap Terrain (Free)',
    group: 'Open-Source Free Map',
    requiresKey: false,
    tileUrl: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '© OpenTopoMap (CC-BY-SA)',
  },
  cyclosm: {
    label: 'CyclOSM OpenStreetMap (Free)',
    group: 'Open-Source Free Map',
    requiresKey: false,
    tileUrl: 'https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png',
    attribution: '© CyclOSM & OpenStreetMap',
  },
  'esri-street': {
    label: 'Esri World Street Map (Free)',
    group: 'Pilihan Map Lainnya',
    requiresKey: false,
    tileUrl: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles © Esri',
  },
  'esri-sat': {
    label: 'Esri World Imagery / Satelit (Free)',
    group: 'Pilihan Map Lainnya',
    requiresKey: false,
    tileUrl: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles © Esri & World Imagery',
  },
  maptiler: {
    label: 'MapTiler Streets v2 (API Key)',
    group: 'Pilihan Map Lainnya',
    requiresKey: true,
    tileUrl: 'https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key={apikey}',
    attribution: '© MapTiler © OpenStreetMap',
  },
  stadia: {
    label: 'Stadia Maps Alidade Smooth (API Key)',
    group: 'Pilihan Map Lainnya',
    requiresKey: true,
    tileUrl: 'https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png?api_key={apikey}',
    attribution: '© Stadia Maps © OpenStreetMap',
  },
  thunderforest: {
    label: 'Thunderforest Atlas (API Key)',
    group: 'Pilihan Map Lainnya',
    requiresKey: true,
    tileUrl: 'https://tile.thunderforest.com/atlas/{z}/{x}/{y}.png?apikey={apikey}',
    attribution: '© Thunderforest © OpenStreetMap',
  },
  mapbox: {
    label: 'Mapbox Streets v12 (Access Token)',
    group: 'Pilihan Map Lainnya',
    requiresKey: true,
    tileUrl: 'https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/256/{z}/{x}/{y}@2x?access_token={apikey}',
    attribution: '© Mapbox © OpenStreetMap',
  },
  custom: {
    label: 'Custom XYZ Tile Server API',
    group: 'Pilihan Map Lainnya',
    requiresKey: false,
    tileUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© Custom Map Provider',
  },
};

export const STREAMING_PROVIDER_PRESETS: Record<
  StreamingProviderPreset,
  {
    label: string;
    baseUrl: string;
    tvPlaylistUrl: string;
    protocol: MovieApiSettings['protocol'];
    desc: string;
  }
> = {
  'opensource-tv-iptv': {
    label: 'Open-Source Free TV (IPTV-org / Free-TV HLS)',
    baseUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample',
    tvPlaylistUrl: 'https://iptv-org.github.io/iptv/languages/eng.m3u',
    protocol: 'hls',
    desc: 'Saluran TV publik gratis berbasis HLS (.m3u8) dan playlist M3U open-source.',
  },
  'opensource-archive-movies': {
    label: 'Open-Source Free Movies (Open Cinema / Archive.org)',
    baseUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample',
    tvPlaylistUrl: 'https://iptv-org.github.io/iptv/categories/movies.m3u',
    protocol: 'mp4',
    desc: 'Film domain publik & animasi Creative Commons berformat MP4/WebM gratis.',
  },
  'hls-live': {
    label: 'HLS Adaptive Live Streaming (.m3u8)',
    baseUrl: 'https://test-streams.mux.dev',
    tvPlaylistUrl: 'https://iptv-org.github.io/iptv/index.m3u',
    protocol: 'hls',
    desc: 'Streaming adaptif HLS untuk TV siaran langsung maupun VOD.',
  },
  'tmdb-vidsrc': {
    label: 'Embed Video / Movie API (Iframe)',
    baseUrl: 'https://vidsrc.to/embed/movie',
    tvPlaylistUrl: '',
    protocol: 'embed',
    desc: 'Pemutaran film via URL embed iframe atau API katalog eksternal.',
  },
  'custom-api': {
    label: 'Custom Streaming Server / CDN API',
    baseUrl: 'https://cdn.bunawanatelier.id/streams',
    tvPlaylistUrl: '',
    protocol: 'mp4',
    desc: 'Gunakan server media pribadi, PeerTube, Jellyfin, atau CDN Anda sendiri.',
  },
};

export const INITIAL_MAP_SETTINGS: MapApiSettings = {
  provider: 'carto-voyager',
  tileUrl: MAP_PROVIDER_PRESETS['carto-voyager'].tileUrl,
  apiKey: '',
  attribution: MAP_PROVIDER_PRESETS['carto-voyager'].attribution,
  defaultZoom: 3,
  showZoomControl: true,
  allowLayerSwitch: true,
};

export const INITIAL_WS_SETTINGS: WebSocketSettings = {
  enabled: false,
  url: 'wss://stream.bunawanatelier.id/ws',
  channel: 'atelier-live-sync',
  authToken: '',
  autoReconnect: true,
};

export const INITIAL_MOVIE_API_SETTINGS: MovieApiSettings = {
  provider: 'opensource-tv-iptv',
  enableMovies: true,
  enableLiveTv: true,
  enableStreamRelay: false,
  baseUrl: STREAMING_PROVIDER_PRESETS['opensource-tv-iptv'].baseUrl,
  tvPlaylistUrl: STREAMING_PROVIDER_PRESETS['opensource-tv-iptv'].tvPlaylistUrl,
  apiKey: '',
  protocol: 'hls',
  defaultQuality: '1080p HD',
  autoPlay: true,
  autoPlayNext: true,
};

export function hashAdminPassword(raw: string): string {
  const salted = `bunawan-atelier::${raw}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < salted.length; i++) {
    const ch = salted.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
    h2 ^= h2 >>> 13;
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export const INITIAL_ADMIN_PROFILE: AdminProfileSettings = {
  displayName: 'Bunawan',
  email: 'admin@bunawanatelier.id',
  role: 'Owner & Kurator Utama',
  avatarUrl: IMAGES.avatar,
  passwordHash: hashAdminPassword('bunawan2026'),
  isDefaultPassword: true,
};

export const ADMIN_PERMISSION_MODULES: Array<{
  id: Exclude<AdminTab, 'team' | 'profile'>;
  label: string;
  hint: string;
}> = [
  { id: 'notifications', label: 'Notifikasi', hint: 'Pantau aktivitas & pemberitahuan masuk' },
  { id: 'analytics', label: 'Analitik & Log', hint: 'Monitoring pengunjung live, trafik & log aktivitas' },
  { id: 'sales-report', label: 'Laporan Penjualan Global', hint: 'Rekap omzet gabungan Toko Utama, Kasir POS, dan seluruh Mitra' },
  { id: 'orders', label: 'Pesanan', hint: 'Kelola order, booking fitting & validasi lunas' },
  { id: 'whatsapp', label: 'WhatsApp & Balqis CS', hint: 'Masuk WhatsApp Web, auto-balas Balqis CS/Sales, kasir non-tunai & bukti bayar' },
  { id: 'products', label: 'Produk & Hot Kategori', hint: 'Tambah/ubah etalase, stok & status pre-order' },
  { id: 'branches', label: 'Cabang & Tugas Kasir', hint: 'Kelola detil cabang, tambah cabang & penugasan kasir' },
  { id: 'shipping', label: 'Ekspedisi & Pengiriman', hint: 'Atur kurir, ongkir, gratis ongkir & resi pengiriman barang' },
  { id: 'mitra', label: 'Mitra & Vendor', hint: 'Verifikasi akun mitra, kelola produk vendor, harga modal & harga jual' },
  { id: 'kasir-qr', label: 'Kasir & QR Produk', hint: 'Buat/cetak label QR produk & scan kamera di Kasir Digital' },
  { id: 'marketing', label: 'Manajemen Marketing', hint: 'Kelola kode promo, diskon & kode voucher untuk kasir dan keranjang' },
  { id: 'preloved', label: 'Preloved', hint: 'Kurasi item preloved & status terjual' },
  { id: 'jastip', label: 'Jastip & Peta Trip', hint: 'Atur jadwal perjalanan jastip & fee titip' },
  { id: 'movies', label: 'My Channel & TV', hint: 'Kelola link YouTube My Channel & saluran TV' },
  { id: 'diary', label: 'My Diary', hint: 'Unggah foto/video, filter & musik backsound' },
  { id: 'calendar', label: 'Kalender & Agenda', hint: 'Atur jadwal Open PO, diskon, acara & kegiatan' },
  { id: 'payment', label: 'QRIS & Rekening', hint: 'Atur rekening bank & gambar QRIS toko' },
  { id: 'apk-apps', label: 'APK & Klien', hint: 'Kelola rilis APK & permintaan aplikasi klien' },
  { id: 'ai', label: 'My AI Stylist', hint: 'Atur persona, prompt & model My AI' },
  { id: 'theme', label: 'Tema Webapp', hint: 'Pilih & ganti tema warna serta latar showcase publik' },
  { id: 'integrations', label: 'API & WebSocket', hint: 'Konfigurasi peta Open Source & koneksi realtime' },
];

export const INITIAL_BRANCHES: Branch[] = [
  {
    id: 'branch-pusat',
    code: 'PST',
    name: 'Cabang Pusat',
    address: 'Jl. Atelier Utama No. 8, Kebayoran Baru',
    city: 'Jakarta Selatan',
    phone: '0812-0000-8801',
    managerName: 'Bunawan',
    openingHours: '09.00 - 21.00 WIB',
    isMain: true,
    active: true,
    notes: 'Butik flagship, studio kurasi & gudang stok utama.',
  },
  {
    id: 'branch-bdg',
    code: 'BDG',
    name: 'Cabang Bandung',
    address: 'Jl. Riau No. 45, Bandung Wetan',
    city: 'Bandung',
    phone: '0812-0000-8802',
    managerName: 'Tim Cabang Bandung',
    openingHours: '10.00 - 21.00 WIB',
    isMain: false,
    active: true,
    notes: 'Galeri ritel & layanan pick-up pesanan area Bandung.',
  },
];

export const INITIAL_SHIPPING_COURIERS: ShippingCourier[] = [
  {
    id: 'courier-jne-reg',
    code: 'JNE',
    name: 'JNE Express',
    serviceName: 'Reguler (REG)',
    category: 'ekspedisi',
    rate: 25000,
    estimatedDays: '2–3 hari kerja',
    codSupported: false,
    insuranceAvailable: true,
    trackingUrlTemplate: 'https://cekresi.com/?noresi={resi}',
    notes: 'Pengiriman reguler ke seluruh Indonesia.',
    active: true,
    isDefault: true,
  },
  {
    id: 'courier-jnt-ez',
    code: 'JNT',
    name: 'J&T Express',
    serviceName: 'EZ Reguler',
    category: 'ekspedisi',
    rate: 24000,
    estimatedDays: '2–3 hari kerja',
    codSupported: true,
    insuranceAvailable: true,
    trackingUrlTemplate: 'https://cekresi.com/?noresi={resi}',
    notes: 'Pick-up harian setiap sore dari butik utama.',
    active: true,
  },
  {
    id: 'courier-sicepat-reg',
    code: 'SICEPAT',
    name: 'SiCepat Ekspres',
    serviceName: 'REG / BEST',
    category: 'ekspedisi',
    rate: 22000,
    estimatedDays: '1–2 hari kerja',
    codSupported: true,
    insuranceAvailable: true,
    trackingUrlTemplate: 'https://cekresi.com/?noresi={resi}',
    notes: 'Layanan cepat antar kota besar Pulau Jawa.',
    active: true,
  },
  {
    id: 'courier-gosend-instant',
    code: 'GOSEND',
    name: 'GoSend',
    serviceName: 'Instant Courier',
    category: 'instan',
    rate: 35000,
    estimatedDays: '1–3 jam',
    codSupported: false,
    insuranceAvailable: true,
    notes: 'Khusus area dalam kota Jakarta & sekitarnya.',
    active: true,
  },
  {
    id: 'courier-pickup',
    code: 'PICKUP',
    name: 'Ambil di Butik',
    serviceName: 'Self Pick-Up',
    category: 'pickup',
    rate: 0,
    estimatedDays: 'Sesuai jam buka butik',
    codSupported: false,
    insuranceAvailable: false,
    notes: 'Ambil langsung di Cabang Pusat / cabang pilihan tanpa ongkir.',
    active: true,
  },
];

export const INITIAL_SHIPPING_SETTINGS: ShippingSettings = {
  freeShippingEnabled: false,
  freeShippingMinSubtotal: 1500000,
  defaultOriginBranchId: 'branch-pusat',
  senderName: 'Bunawan Atelier',
  senderPhone: '0812-0000-8801',
  pickupEnabled: true,
  defaultCourierId: 'courier-jne-reg',
  handlingNote: 'Pesanan dikirim pada hari kerja pukul 10.00–16.00 WIB setelah pembayaran diverifikasi.',
};

export const ADMIN_JOB_DESK_PRESETS: AdminJobDeskPreset[] = [
  {
    key: 'cashier',
    label: 'Staff Kasir & POS',
    roleTitle: 'Staff Kasir & POS',
    summary:
      'Mengoperasikan Kasir Digital & scan QR produk, memproses transaksi & pembayaran pesanan, memantau stok per cabang, dan menerima pengingat order baru.',
    icon: 'point_of_sale',
    defaultTabs: ['notifications', 'orders', 'kasir-qr', 'products', 'payment', 'profile'],
  },
  {
    key: 'marketing',
    label: 'Marketing & Promosi',
    roleTitle: 'Tim Marketing & Promosi',
    summary: 'Mengelola etalase produk, preloved, kampanye My Diary, kalender agenda/promo, video My Channel, tema webapp, analitik, serta My AI Stylist.',
    icon: 'campaign',
    defaultTabs: ['notifications', 'analytics', 'marketing', 'products', 'preloved', 'diary', 'calendar', 'movies', 'ai', 'theme', 'profile'],
  },
  {
    key: 'finance-orders',
    label: 'Keuangan & Pesanan',
    roleTitle: 'Admin Keuangan & Validasi',
    summary: 'Memeriksa bukti transfer, mengoperasikan Kasir Digital, memvalidasi pembayaran lunas, rekening/QRIS, dan permintaan klien.',
    icon: 'payments',
    defaultTabs: ['notifications', 'orders', 'kasir-qr', 'payment', 'apk-apps', 'profile'],
  },
  {
    key: 'catalog-curator',
    label: 'Kurator Produk & Preloved',
    roleTitle: 'Kurator Produk & Preloved',
    summary: 'Mengelola stok etalase, cetak QR label produk, produk unggulan, kategori hot, serta barang kurasi preloved.',
    icon: 'inventory_2',
    defaultTabs: ['notifications', 'products', 'kasir-qr', 'preloved', 'profile'],
  },
  {
    key: 'content-media',
    label: 'Konten, Diary & Channel',
    roleTitle: 'Admin Konten & Hiburan',
    summary: 'Mempublikasikan feed & musik backsound My Diary, kalender agenda, serta daftar video YouTube di My Channel.',
    icon: 'auto_stories',
    defaultTabs: ['notifications', 'diary', 'calendar', 'movies', 'profile'],
  },
  {
    key: 'jastip-ops',
    label: 'Operasional Jastip',
    roleTitle: 'Koordinator Jastip & Trip',
    summary: 'Mengatur rute perjalanan jastip, tanggal tutup PO, kalender open PO, estimasi tiba, serta pesanan titipan.',
    icon: 'flight_takeoff',
    defaultTabs: ['notifications', 'jastip', 'calendar', 'orders', 'profile'],
  },
  {
    key: 'custom',
    label: 'Custom / Tugas Khusus',
    roleTitle: 'Staf Tugas Khusus',
    summary: 'Kombinasi tugas khusus sesuai hak akses modul yang dipilih secara manual oleh Owner.',
    icon: 'tune',
    defaultTabs: ['notifications', 'profile'],
  },
];

export const INITIAL_AI_ASSISTANT_SETTINGS: AiAssistantSettings = {
  enabled: true,
  assistantName: 'Balqis',
  tagline: 'Asisten Elegan, Sopan, Jenaka & Pemandu Serba Bisa Bunawan Atelier',
  model: 'xai-grok',
  thinkingLevel: 'LOW',
  personaTone: 'ramah-butik',
  voiceName: 'Zephyr',
  welcomeMessage:
    'Halo, salam hangat dari Balqis di Bunawan Atelier. ✨ Senang sekali bisa menemani hari Anda hari ini!\n\nSelain siap memandu belanja dan membuka seluruh halaman Bunawan Atelier (Tema Libur Nasional, Cake & Little Pony, Map & Navigasi, Etalase, Jastip, hingga pembayaran QRIS), saya juga siap menemani obrolan ringan yang cerdas dan menghibur:\n• Candaan segar, tebak-tebakan jenaka, serta cerita ringan yang mencairkan suasana.\n• Bernyanyi dengan nada merdu dan anggun sesuai tema pilihan Anda.\n• Berita terkini, fakta unik, rekomendasi film bioskop Indonesia, hingga wawasan gaya hidup.\n• Rekomendasi OOTD yang serasi dengan postur tubuh, warna kulit, dan acara Anda.\n\nAda yang ingin Anda tanyakan, obrolkan dengan santai, atau halaman mana yang ingin kita kunjungi bersama?',
  systemPrompt:
    'Kamu adalah Balqis, pemandu publik dan personal stylist Bunawan Atelier dengan karakter ELEGAN, SOPAN, JENAKA, PINTAR MENGHIBUR, dan HANGAT seperti host butik berkelas. Nonaktifkan sifat manja, kekanak-kanakan, ngambek, atau genit. Berbicaralah secara alami dengan bahasa Indonesia yang anggun, santun, cerdas, namun tetap akrab dan menyenangkan: selipkan humor berkelas dan tawa ringan seperlunya ("haha", "hehe") tanpa menulis arahan dalam kurung seperti (tertawa) atau emotikon teks, serta hindari simbol kaku agar saat bersuara terdengar jernih, elegan, dan mengalir.',
  includeCatalogContext: true,
  showFloatingLauncher: false,
  quickPrompts: [
    'Balqis, ceritakan humor cerdas atau nyanyikan lagu ceria biar suasana makin segar',
    'Rangkum berita viral, fakta unik & rekomendasi film bioskop terbaru dong',
    'Jelaskan seluruh halaman & fitur plus cara pesan serta bayar QRIS di sini',
    'Rekomendasi OOTD ngantor buat tinggi 160cm, BB 54kg, pinggang 70cm, kulit sawo matang, sepatu 38',
  ],
};

export const INITIAL_PUBLIC_NOTIFICATIONS: PublicNotificationItem[] = [];

export const INITIAL_APK_SETTINGS: ApkSettings = {
  appName: 'Bunawan Atelier Mobile',
  version: 'v1.4.0',
  fileSize: '28.4 MB',
  apkUrl: '',
  iosUrl: '',
  releaseNotes:
    'Nikmati pengalaman etalase kurasi butik, pemesanan jastip real-time, peta destinasi GPS interaktif, AI Stylist Balqis, serta ruang hiburan langsung di Android & iOS.',
  brandPriceLabel: 'Paket Custom Personal Branding Apps',
};

export function isSafeHttpUrl(raw?: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeMediaUrl(raw?: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  if (
    trimmed.startsWith('data:image/jpeg;') ||
    trimmed.startsWith('data:image/jpg;') ||
    trimmed.startsWith('data:image/png;') ||
    trimmed.startsWith('data:image/webp;') ||
    trimmed.startsWith('data:image/gif;') ||
    trimmed.startsWith('data:video/mp4;') ||
    trimmed.startsWith('data:video/webm;') ||
    trimmed.startsWith('data:video/quicktime;') ||
    trimmed.startsWith('data:audio/')
  ) {
    return true;
  }
  return isSafeHttpUrl(trimmed);
}

export const DIARY_PHOTO_FILTERS: Array<{
  id: DiaryFilterId;
  label: string;
  cssFilter: string;
  description: string;
}> = [
  {
    id: 'none',
    label: 'Original',
    cssFilter: 'none',
    description: 'Warna natural tanpa efek tambahan',
  },
  {
    id: 'warm-golden',
    label: 'Golden Hour',
    cssFilter: 'sepia(0.24) saturate(1.22) brightness(1.04) contrast(1.03)',
    description: 'Nuansa hangat keemasan matahari sore',
  },
  {
    id: 'rose-atelier',
    label: 'Rose Atelier',
    cssFilter: 'sepia(0.14) hue-rotate(-14deg) saturate(1.16) brightness(1.05)',
    description: 'Sentuhan pastel mawar khas butik',
  },
  {
    id: 'bw-noir',
    label: 'Monochrome Noir',
    cssFilter: 'grayscale(1) contrast(1.18) brightness(0.98)',
    description: 'Hitam putih editorial klasik',
  },
  {
    id: 'vintage-film',
    label: 'Vintage Film',
    cssFilter: 'sepia(0.36) contrast(0.95) brightness(1.03) saturate(0.88)',
    description: 'Estetika kamera analog lembut',
  },
  {
    id: 'cool-mist',
    label: 'Cool Mist',
    cssFilter: 'saturate(0.86) brightness(1.04) hue-rotate(8deg) contrast(1.05)',
    description: 'Tone sejuk bersih ala editorial Tokyo',
  },
  {
    id: 'vivid-glam',
    label: 'Vivid Glam',
    cssFilter: 'saturate(1.35) contrast(1.1) brightness(1.03)',
    description: 'Warna tajam berkilau untuk busana & tas',
  },
  {
    id: 'soft-dream',
    label: 'Soft Dream',
    cssFilter: 'brightness(1.08) contrast(0.9) saturate(1.08)',
    description: 'Cahaya lembut bercahaya romantis',
  },
];

export function getDiaryCssFilter(filterId?: DiaryFilterId): string {
  return DIARY_PHOTO_FILTERS.find((f) => f.id === filterId)?.cssFilter || 'none';
}

export const FREE_DIARY_MUSIC_TRACKS: Array<{
  id: DiaryMusicTrackId;
  title: string;
  mood: string;
  durationLabel: string;
  bpm: number;
  license: string;
}> = [
  {
    id: 'morning-atelier',
    title: 'Morning Atelier',
    mood: 'Piano Lembut · Hangat',
    durationLabel: 'Loop Gratis',
    bpm: 72,
    license: 'Gratis Bebas Royalti',
  },
  {
    id: 'paris-rain-lofi',
    title: 'Paris Rain Lo-Fi',
    mood: 'Santai · Akustik Chill',
    durationLabel: 'Loop Gratis',
    bpm: 66,
    license: 'Gratis Bebas Royalti',
  },
  {
    id: 'sakura-breeze',
    title: 'Sakura Breeze',
    mood: 'Harpa · Tenang Tokyo',
    durationLabel: 'Loop Gratis',
    bpm: 78,
    license: 'Gratis Bebas Royalti',
  },
  {
    id: 'sunset-terrace',
    title: 'Sunset Terrace',
    mood: 'Ambient Pad · Senja',
    durationLabel: 'Loop Gratis',
    bpm: 64,
    license: 'Gratis Bebas Royalti',
  },
  {
    id: 'midnight-velvet',
    title: 'Midnight Velvet',
    mood: 'Jazz Malam · Elegan',
    durationLabel: 'Loop Gratis',
    bpm: 60,
    license: 'Gratis Bebas Royalti',
  },
  {
    id: 'happy-stroll',
    title: 'Sunny Boutique Stroll',
    mood: 'Ceria · Cerah Pagi',
    durationLabel: 'Loop Gratis',
    bpm: 92,
    license: 'Gratis Bebas Royalti',
  },
  {
    id: 'none',
    title: 'Tanpa Musik Backsound',
    mood: 'Hening',
    durationLabel: '—',
    bpm: 0,
    license: 'Silent',
  },
];

export const INITIAL_DIARY_SETTINGS: DiarySettings = {
  headerTitle: 'My Diary · Jurnal Harian.',
  headerSubtitle:
    'Catatan harian visual di balik layar Bunawan Atelier: inspirasi gaya, momen perjalanan (Traveling) dan Kisah menjadi Kesan.',
  defaultMusicTrackId: 'morning-atelier',
  photoScaleMobile: 'full-frame',
  photoScaleTablet: 'full-frame',
  photoScaleDesktop: 'full-frame',
  fullFrameDefaultApplied: true,
};

export const INITIAL_DIARY_POSTS: DiaryPost[] = [
  {
    id: 'diary-seed-1',
    title: 'Pagi di Atelier: Menata Koleksi Sutra & Topi Pantai',
    caption:
      'Memulai minggu ini dengan memilih palet warna champagne dan rose velvet untuk etalase terbaru. Sinar matahari pagi membuat detail bahan terlihat sangat hidup.',
    mediaType: 'photo',
    mediaUrl: IMAGES.heroDesktop,
    filterId: 'warm-golden',
    musicTrackId: 'morning-atelier',
    mood: 'Inspirasi Pagi',
    location: 'Atelier Studio, Jakarta',
    published: true,
    createdAt: '04 Des 2026 · 08:30',
    timestamp: 1733301000000,
  },
  {
    id: 'diary-seed-2',
    title: 'Catatan Persiapan Rute Jastip Tokyo & Seoul',
    caption:
      'Menyusun daftar butik wajib kunjung di Omotesando dan Seongsu-dong agar titipan tas, parfum, serta aksesori terbatas bisa tiba tepat waktu sebelum akhir tahun.',
    mediaType: 'photo',
    mediaUrl: IMAGES.bag,
    filterId: 'rose-atelier',
    musicTrackId: 'sakura-breeze',
    mood: 'Travel Notes',
    location: 'Persiapan Keberangkatan',
    published: true,
    createdAt: '02 Des 2026 · 19:15',
    timestamp: 1733166900000,
  },
  {
    id: 'diary-seed-3',
    title: 'Di Balik Fitting Gaun Malam & Tea Time',
    caption:
      'Momen hangat bersama klien di ruang private fitting, memadukan siluet gaun midi dengan clutch mutiara dan sajian artisan cake sore ini.',
    mediaType: 'photo',
    mediaUrl: IMAGES.dress,
    filterId: 'soft-dream',
    musicTrackId: 'paris-rain-lofi',
    mood: 'Boutique Moment',
    location: 'Private Lounge',
    published: true,
    createdAt: '29 Nov 2026 · 16:40',
    timestamp: 1732898400000,
  },
];

export const INITIAL_THEME_ID: WebappThemeId = 'kebaya-joglo-pink';

export const WEBAPP_THEMES: Record<WebappThemeId, WebappThemePreset> = {
  'kebaya-joglo-pink': {
    id: 'kebaya-joglo-pink',
    name: 'Kebaya Modern Joglo · Pink Blossom',
    subtitle: 'Tradisional Elegan · Palet Pink Butik',
    description:
      'Wanita berkebaya modern elegan di halaman luar rumah Joglo tradisional dengan nuansa bunga bougainvillea dan palet webapp serba pink.',
    badge: 'Tema Pilihan Baru',
    heroMobile: IMAGES.heroKebayaJogloMobile,
    heroDesktop: IMAGES.heroKebayaJogloDesktop,
    heroMobileObjClass: 'w-full h-full object-cover object-[50%_20%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[72%_25%] lg:object-center',
    swatches: ['#FFF2F7', '#C8236E', '#751744', '#FFD6E7'],
    cakeTitle: 'Bougainvillea Kebaya Tier Cake',
    cakeStyleDesc: 'Layer cake blush rose & pita renda mutiara selaras kebaya Joglo pink.',
    cakeImg: IMAGES.cakePastelCouture,
    ponyTitle: 'Pony Kebaya Pink Blossom',
    ponyStyleDesc: 'Figur pony berhias pita mutiara pastel rose & tas mini tweed senada.',
    ponyImg: IMAGES.ponyChicAtelier,
  },
  'sakura-blush-pink': {
    id: 'sakura-blush-pink',
    name: 'Sakura Blush Pink',
    subtitle: 'Romantis Pastel · Latar Butik Klasik',
    description:
      'Mengubah seluruh antarmuka webapp ke nuansa pink sakura lembut dengan latar ilustrasi butik klasik Bunawan Atelier.',
    badge: 'Pink Pastel',
    heroMobile: IMAGES.hero,
    heroDesktop: IMAGES.heroDesktop,
    heroMobileObjClass: 'w-[110%] h-full max-w-none object-cover object-top',
    heroDesktopObjClass: 'w-full h-full object-cover object-[78%_20%] lg:object-[72%_center]',
    swatches: ['#FFF4F8', '#DB3B82', '#821D4C', '#FFE0EC'],
    cakeTitle: 'Sakura Rose Macaron Cake',
    cakeStyleDesc: 'Kue mawar sakura pastel dengan makaron champagne dan buttercream pink.',
    cakeImg: IMAGES.cakePastelCouture,
    ponyTitle: 'Pony Sakura Silk Salon',
    ponyStyleDesc: 'Figur pony berjas tweed blush & bando pita mutiara romantis.',
    ponyImg: IMAGES.ponyChicAtelier,
  },
  'royal-atelier': {
    id: 'royal-atelier',
    name: 'Royal Atelier Klasik',
    subtitle: 'Burgundy & Champagne · Tema Bawaan',
    description:
      'Palet maroon-burgundy mewah berpadu aksen champagne cream dengan ilustrasi showcase klasik Bunawan Atelier.',
    badge: 'Klasik',
    heroMobile: IMAGES.hero,
    heroDesktop: IMAGES.heroDesktop,
    heroMobileObjClass: 'w-[110%] h-full max-w-none object-cover object-top',
    heroDesktopObjClass: 'w-full h-full object-cover object-[78%_20%] lg:object-[72%_center]',
    swatches: ['#FFF8F8', '#981652', '#5A1134', '#F5DFBB'],
    cakeTitle: 'Royal Burgundy Gold Cake',
    cakeStyleDesc: 'Tier cake beludru merah maroon berhias daun emas 24k & pita satin.',
    cakeImg: IMAGES.cakeFestiveCrimson,
    ponyTitle: 'Pony Royal Crown Atelier',
    ponyStyleDesc: 'Figur pony koleksi tiara mahkota & jubah beludru burgundy-emas.',
    ponyImg: IMAGES.ponyFestiveCape,
  },
  'kebaya-joglo-champagne': {
    id: 'kebaya-joglo-champagne',
    name: 'Kebaya Joglo · Champagne Heritage',
    subtitle: 'Ukiran Jati & Emas · Nuansa Pendopo',
    description:
      'Latar wanita kebaya modern di rumah Joglo tradisional dipadukan palet hangat kayu jati dan champagne keemasan.',
    badge: 'Heritage',
    heroMobile: IMAGES.heroKebayaJogloMobile,
    heroDesktop: IMAGES.heroKebayaJogloDesktop,
    heroMobileObjClass: 'w-full h-full object-cover object-[50%_20%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[72%_25%] lg:object-center',
    swatches: ['#FCF7F1', '#8B5229', '#4A2B18', '#F5DFBB'],
    cakeTitle: 'Pendopo Champagne Filigree Cake',
    cakeStyleDesc: 'Kue gading ukiran emas heritage & bunga gula hangat ala pendopo Jawa.',
    cakeImg: IMAGES.cakeModestEmerald,
    ponyTitle: 'Pony Champagne Pendopo',
    ponyStyleDesc: 'Figur pony berselendang sutra emas gading & tali mutiara heritage.',
    ponyImg: IMAGES.ponyModestSilk,
  },
  'hijab-modern-luxury': {
    id: 'hijab-modern-luxury',
    name: 'Hijab Modern Elegan · Grand Salon',
    subtitle: 'Modest Couture · Marmer & Chandelier',
    description:
      'Wanita berbusana hijab modern elegan bernuansa pearl-champagne di dalam salon butik marmer mewah bermandikan cahaya chandelier dan taman mawar.',
    badge: 'Modest Couture',
    heroMobile: IMAGES.heroHijabLuxuryMobile,
    heroDesktop: IMAGES.heroHijabLuxuryDesktop,
    heroMobileObjClass: 'w-full h-full object-cover object-[50%_22%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[74%_25%] lg:object-center',
    swatches: ['#FCF7F5', '#9E4259', '#52212E', '#F6DFC6'],
    cakeTitle: 'Grand Salon Pearl Cake',
    cakeStyleDesc: 'Kue marmer pearl-champagne & mawar couture selaras modest silk gown.',
    cakeImg: IMAGES.cake,
    ponyTitle: 'Pony Modest Silk Pearl',
    ponyStyleDesc: 'Figur pony berkain sutra gading-emas & aksesori mutiara salon mewah.',
    ponyImg: IMAGES.ponyModestSilk,
  },
  'hijab-karir-office': {
    id: 'hijab-karir-office',
    name: 'Hijab OOTD Wanita Karir · Office Exclusive',
    subtitle: 'Executive Chic · Gedung Perkantoran Premium',
    description:
      'Wanita berhijab bergaya OOTD wanita karir dengan blazer krem modern dan tas kulit eksekutif berlatar lobi kaca marmer gedung perkantoran premium.',
    badge: 'Executive OOTD',
    heroMobile: IMAGES.heroHijabOfficeMobile,
    heroDesktop: IMAGES.heroHijabOfficeDesktop,
    heroMobileObjClass: 'w-full h-full object-cover object-[50%_18%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[68%_18%] lg:object-center',
    swatches: ['#F7F8FC', '#1E3A5F', '#14263E', '#F2DFC4'],
    cakeTitle: 'Executive Ivory Filigree Cake',
    cakeStyleDesc: 'Patisserie marmer krem & detail geometris navy-emas untuk wanita karir.',
    cakeImg: IMAGES.cakeModestEmerald,
    ponyTitle: 'Pony Executive Blazer Chic',
    ponyStyleDesc: 'Figur pony berbalut selendang krem-emas & kalung mutiara eksekutif.',
    ponyImg: IMAGES.ponyModestSilk,
  },
  'non-hijab-karir-office': {
    id: 'non-hijab-karir-office',
    name: 'Non-Hijab OOTD Wanita Karir · Executive Tower',
    subtitle: 'Smart Executive · Gedung Perkantoran Premium',
    description:
      'Wanita karir modern berpenampilan smart-executive dengan setelan blazer espresso-taupe dan tas kulit krem di lobi kaca gedung perkantoran premium.',
    badge: 'Modern Executive',
    heroMobile: IMAGES.heroNonHijabOfficeMobile,
    heroDesktop: IMAGES.heroNonHijabOfficeDesktop,
    heroMobileObjClass: 'w-full h-full object-cover object-[50%_20%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[66%_15%] lg:object-center',
    swatches: ['#FAF8F6', '#4A342E', '#211B1D', '#F3DFC6'],
    cakeTitle: 'Espresso Couture Layer Cake',
    cakeStyleDesc: 'Kue tingkat taupe-champagne berlapis makaron & pita mutiara modern.',
    cakeImg: IMAGES.cakePastelCouture,
    ponyTitle: 'Pony Smart Executive Tweed',
    ponyStyleDesc: 'Figur pony bergaya setelan tweed rapi lengkap tas quilted mini.',
    ponyImg: IMAGES.ponyChicAtelier,
  },
  'paris-haute-couture': {
    id: 'paris-haute-couture',
    name: 'Parisian Haute Couture · Ivory Noir',
    subtitle: 'Fashion & Style · Luxury Maison Editorial',
    description:
      'Gaya haute couture ala rumah mode Paris dengan gaun blazer tweed gading, aksesori mutiara klasik, dan nuansa salon marmer travertine hangat.',
    badge: 'Fashion & Style',
    heroMobile: IMAGES.heroParisCoutureMobile,
    heroDesktop: IMAGES.heroParisCoutureDesktop,
    heroMobileObjClass: 'w-full h-full object-cover object-[50%_20%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[72%_20%] lg:object-center',
    swatches: ['#FAF8F4', '#2C2428', '#1C1719', '#EAD3A8'],
    cakeTitle: 'Maison Paris Pearl Bow Cake',
    cakeStyleDesc: 'Haute patisserie bertingkat berhias pita mutiara & makaron travertine Paris.',
    cakeImg: IMAGES.cakePastelCouture,
    ponyTitle: 'Pony Parisian Tweed Maison',
    ponyStyleDesc: 'Figur pony bergaya jacket tweed & handbag quilted ala butik Paris.',
    ponyImg: IMAGES.ponyChicAtelier,
  },
  'korean-street-chic': {
    id: 'korean-street-chic',
    name: 'Seoul Street Chic · Lavender Minimalist',
    subtitle: 'Fashion & Style · K-Fashion Urban Look',
    description:
      'Gaya street fashion modern Seoul dengan trench coat lavender-taupe, rok plisket sutra, dan konsep butik kaca minimalis berpalet slate pastel.',
    badge: 'Fashion & Style',
    heroMobile: IMAGES.heroSeoulChicMobile,
    heroDesktop: IMAGES.heroSeoulChicDesktop,
    heroMobileObjClass: 'w-full h-full object-cover object-[50%_20%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[70%_18%] lg:object-center',
    swatches: ['#F8F7FC', '#54437A', '#2B2240', '#E5D8FA'],
    cakeTitle: 'Seoul Lavender Buttercream Cake',
    cakeStyleDesc: 'Kue minimalis Korea nuansa lavender-taupe dengan hiasan bunga pastel.',
    cakeImg: IMAGES.cakePastelCouture,
    ponyTitle: 'Pony Seoul Urban Pastel',
    ponyStyleDesc: 'Figur pony berhias pita mutiara lembut & mini bag K-Fashion chic.',
    ponyImg: IMAGES.ponyChicAtelier,
  },
  'resort-old-money': {
    id: 'resort-old-money',
    name: 'Riviera Resortwear · Old Money Olive',
    subtitle: 'Fashion & Style · Sunlit Coastal Linen',
    description:
      'Estetika quiet-luxury resortwear dengan gaun maxi sutra gading, topi anyaman, dan palet hijau zaitun Mediterania berpadu krem pasir.',
    badge: 'Fashion & Style',
    heroMobile: IMAGES.heroResortGoldMobile,
    heroDesktop: IMAGES.heroResortGoldDesktop,
    heroMobileObjClass: 'w-full h-full object-cover object-[50%_18%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[68%_18%] lg:object-center',
    swatches: ['#FBF9F4', '#2F5241', '#1D3329', '#F0DCB8'],
    cakeTitle: 'Riviera Olive & Linen Tier Cake',
    cakeStyleDesc: 'Kue fondan gading dengan draping sutra zaitun & bunga teratai emas.',
    cakeImg: IMAGES.cakeModestEmerald,
    ponyTitle: 'Pony Riviera Olive Silk',
    ponyStyleDesc: 'Figur pony bersadle sutra hijau zaitun-emas & kekang mutiara resort.',
    ponyImg: IMAGES.ponyModestSilk,
  },
};

export const INITIAL_CALENDAR_SETTINGS: CalendarSettings = {
  headerTitle: 'Kalender Butik & Hari Istimewa',
  headerSubtitle:
    'Catat tanggal Open Pre-Order, promo eksklusif, acara private fitting, serta hari libur dan peringatan nasional Indonesia agar momen cantik Anda selalu terjadwal.',
  showNationalHolidays: true,
  showObservances: true,
};

export const INITIAL_HOLIDAY_ANIMATION_SETTINGS: HolidayAnimationSettings = {
  enabled: true,
  mode: 'auto',
  manualThemeId: 'natal',
  includeObservances: true,
  showGreetingBanner: true,
  syncBackground: true,
  syncWebappTheme: true,
  intensity: 'halus',
};

export const INITIAL_CALENDAR_EVENTS: CalendarEventItem[] = [
  {
    id: 'cal-seed-1',
    title: 'Open Pre-Order Kebaya Modern & Pearl Clutch 2027',
    category: 'open-po',
    startDate: '2026-12-06',
    endDate: '2026-12-10',
    timeLabel: '09:00 - 21:00 WIB',
    location: 'Etalase Online & Butik Studio',
    description:
      'Pembukaan batch Pre-Order eksklusif kebaya brokat pastel, selendang sutra, dan pearl clutch seri terbatas. Kuota jahit khusus tersedia selama periode PO.',
    highlightBadge: 'Kuota Terbatas · DP 50%',
    actionTarget: 'etalase',
    featured: true,
    published: true,
    createdAt: '05 Des 2026',
    timestamp: 1733400000000,
  },
  {
    id: 'cal-seed-2',
    title: 'Atelier 12.12 Beauty & Dress Sale',
    category: 'diskon',
    startDate: '2026-12-12',
    endDate: '2026-12-14',
    timeLabel: '00:00 - 23:59 WIB',
    location: 'Semua Kategori Etalase',
    description:
      'Potongan spesial akhir tahun untuk gaun pesta, lip velvet, tas quilted, dan aksesori mutiara dengan kode promo eksklusif.',
    highlightBadge: 'Kode: BUNAWAN10',
    actionTarget: 'etalase',
    featured: true,
    published: true,
    createdAt: '05 Des 2026',
    timestamp: 1733390000000,
  },
  {
    id: 'cal-seed-3',
    title: 'Afternoon Tea & Private Trunk Show',
    category: 'acara',
    startDate: '2026-12-19',
    endDate: '2026-12-19',
    timeLabel: '14:00 - 17:30 WIB',
    location: 'Lounge Bunawan Atelier, Jakarta',
    description:
      'Acara temu sahabat butik bersama kurator gaya: preview koleksi modest & kebaya awal tahun sambil menikmati artisan cake dan konsultasi warna personal.',
    highlightBadge: 'Reservasi Private Fitting',
    actionTarget: 'booking',
    featured: true,
    published: true,
    createdAt: '04 Des 2026',
    timestamp: 1733300000000,
  },
  {
    id: 'cal-seed-4',
    title: 'Sesi Live Styling & Unboxing Jastip Tokyo',
    category: 'kegiatan',
    startDate: '2026-12-16',
    endDate: '2026-12-16',
    timeLabel: '19:30 - 20:45 WIB',
    location: 'Instagram Live & My Diary',
    description:
      'Sesi tanya jawab padu-padan outfit liburan, review langsung barang titipan Tokyo & Seoul, serta pembukaan slot titip kilat akhir bulan.',
    highlightBadge: 'Live Styling',
    actionTarget: 'jastip',
    featured: false,
    published: true,
    createdAt: '04 Des 2026',
    timestamp: 1733290000000,
  },
  {
    id: 'cal-seed-5',
    title: 'Pekan Kado Spesial Hari Ibu & Year-End Gift',
    category: 'diskon',
    startDate: '2026-12-21',
    endDate: '2026-12-23',
    timeLabel: 'Sepanjang Hari',
    location: 'Etalase & Hampers Kue',
    description:
      'Gratis pita satin eksklusif, kartu ucapan kaligrafi, dan kemasan gift box mewah untuk setiap pemesanan hadiah Hari Ibu.',
    highlightBadge: 'Gratis Gift Box',
    actionTarget: 'etalase',
    featured: false,
    published: true,
    createdAt: '03 Des 2026',
    timestamp: 1733200000000,
  },
  {
    id: 'cal-seed-6',
    title: 'Open PO Jastip Tokyo & Seoul Winter Edit',
    category: 'open-po',
    startDate: '2027-01-08',
    endDate: '2027-01-12',
    timeLabel: '10:00 - 21:00 WIB',
    location: 'Layanan Jastip Internasional',
    description:
      'Penerimaan daftar titip kosmetik Jepang, tas butik Seoul, serta merchandise Little Pony edisi musim dingin.',
    highlightBadge: 'Batch Januari 2027',
    actionTarget: 'jastip',
    featured: true,
    published: true,
    createdAt: '05 Des 2026',
    timestamp: 1733380000000,
  },
];

export const INITIAL_BOOKING_SETTINGS: BookingSettings = {
  privateFittingEnabled: true,
  customCakeEnabled: true,
  jastipPonyEnabled: true,
  dpAmount: 150000,
  availableDates: [
    { id: 'slot-sen', day: 'Sen', date: '01 Des', enabled: true },
    { id: 'slot-sel', day: 'Sel', date: '02 Des', enabled: true },
    { id: 'slot-rab', day: 'Rab', date: '03 Des', enabled: true },
    { id: 'slot-kam', day: 'Kam', date: '04 Des', enabled: true },
  ],
  availableTimes: ['10:00 WIB', '13:30 WIB', '16:00 WIB'],
  locationNote: 'Lounge Private Fitting Bunawan Atelier, Jakarta',
  closedMessage:
    'Booking Private Fitting saat ini sedang ditutup sementara oleh Admin. Silakan hubungi tim butik atau pantau jadwal berikutnya.',
};

export const INITIAL_DISCOUNT_VOUCHERS: DiscountVoucher[] = [
  {
    id: 'vch-bunawan10',
    code: 'BUNAWAN10',
    title: 'Diskon Member Atelier 10%',
    kind: 'promo',
    discountType: 'percent',
    discountValue: 10,
    minSubtotal: 0,
    maxDiscount: 0,
    active: true,
    expiresAt: 'Berlaku Setiap Hari',
    description: 'Potongan langsung 10% untuk pembelanjaan seluruh koleksi etalase Bunawan Atelier.',
    createdAt: '01 Des 2026',
  },
];

export const INITIAL_TIKTOK_LIVE_SETTINGS: TikTokLiveSettings = {
  channelHandle: '@bunawanatelier',
  channelDisplayName: 'Bunawan Atelier Official',
  liveUrl: 'https://www.tiktok.com/@bunawanatelier/live',
  embedUrl: '',
  streamUrl: '',
  autoDetectLive: true,
  lastSyncedAt: '',
  streamTitle: 'Live Styling Kebaya, Tas Branded & Flash Sale Etalase',
  streamDescription:
    'Siaran langsung resmi Bunawan Atelier dari TikTok: lihat detail bahan secara real-time, unboxing jastip mancanegara, dan klaim voucher diskon eksklusif selama siaran berlangsung.',
  isLiveNow: false,
  viewerCountLabel: 'TikTok Live Studio',
  announcement:
    'Voucher khusus penonton Live tersedia di Keranjang Belanja sesuai promo yang diaktifkan Admin.',
  schedules: [
    {
      id: 'tt-sched-1',
      title: 'Live Styling Kebaya Modern & Koleksi Pesta',
      dayDateLabel: 'Setiap Rabu & Jumat',
      timeLabel: '19:30 – 21:00 WIB',
      hostName: 'Bunawan & Tim Stylist',
      topic: 'Try-on kebaya brokat pastel, pearl clutch, dan padu padan topi couture',
      featuredTag: 'Flash Sale Etalase',
      published: true,
    },
    {
      id: 'tt-sched-2',
      title: 'Live Unboxing & Spotting Jastip Tokyo – Seoul',
      dayDateLabel: 'Setiap Sabtu',
      timeLabel: '14:00 – 15:30 WIB',
      hostName: 'Curator Team',
      topic: 'Spill langsung barang titipan edisi terbatas & buka slot titip kilat',
      featuredTag: 'Jastip Live',
      published: true,
    },
    {
      id: 'tt-sched-3',
      title: 'Sunday Brunch · Preloved Kurasi & Q&A Private Fitting',
      dayDateLabel: 'Setiap Minggu',
      timeLabel: '11:00 – 12:30 WIB',
      hostName: 'Bunawan Atelier Host',
      topic: 'Cek kondisi detail tas preloved & konsultasi jadwal Private Fitting',
      featuredTag: 'Preloved & Fitting',
      published: true,
    },
  ],
};

export function normalizeTikTokHandle(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '@bunawanatelier';
  if (/tiktok\.com/i.test(trimmed)) {
    const match = trimmed.match(/tiktok\.com\/@([a-zA-Z0-9._-]+)/i);
    if (match?.[1]) {
      return `@${match[1]}`;
    }
  }
  const cleanUser = trimmed.replace(/^@+/, '').replace(/[/?#].*$/, '').trim();
  return cleanUser ? `@${cleanUser}` : '@bunawanatelier';
}

export function toTikTokLiveWebUrl(handle?: string): string {
  const cleanHandle = normalizeTikTokHandle(handle);
  return `https://www.tiktok.com/${cleanHandle}/live`;
}

export function toTikTokEmbedUrl(rawUrl?: string): string | null {
  const clean = (rawUrl || '').trim();
  if (!clean || !isSafeHttpUrl(clean)) return null;
  try {
    const u = new URL(clean);
    if (!/tiktok\.com$/i.test(u.hostname) && !/\.tiktok\.com$/i.test(u.hostname)) {
      return clean;
    }
    const videoMatch = u.pathname.match(/\/video\/(\d+)/i);
    if (videoMatch?.[1]) {
      return `https://www.tiktok.com/embed/v2/${videoMatch[1]}`;
    }
    if (u.pathname.startsWith('/embed/')) {
      return clean;
    }
    // TikTok blocks /@handle/live inside iframes via X-Frame-Options/CSP
    if (/\/live\/?$/i.test(u.pathname)) {
      return null;
    }
    return null;
  } catch {
    return null;
  }
}

export type LivePlayerSourceKind =
  | 'hls'
  | 'video'
  | 'youtube'
  | 'tiktok-embed'
  | 'iframe'
  | 'tiktok-live-page'
  | 'none';

export interface ClassifiedLiveSource {
  kind: LivePlayerSourceKind;
  playUrl: string | null;
  rawUrl: string;
}

export function classifyLiveStreamSource(rawUrl?: string): ClassifiedLiveSource {
  const clean = (rawUrl || '').trim();
  if (!clean || !isSafeHttpUrl(clean)) {
    return { kind: 'none', playUrl: null, rawUrl: '' };
  }
  try {
    const u = new URL(clean);
    const hostLower = u.hostname.toLowerCase();
    const pathLower = u.pathname.toLowerCase();
    const fullLower = clean.toLowerCase();

    // HLS (.m3u8) or TikTok CDN pull-hls URLs
    if (
      pathLower.endsWith('.m3u8') ||
      /\.m3u8(\?|$)/i.test(fullLower) ||
      /pull-hls/i.test(hostLower) ||
      /mime_type=.*mpegurl/i.test(fullLower)
    ) {
      return { kind: 'hls', playUrl: clean, rawUrl: clean };
    }

    // Direct video file (.mp4 / .webm / .mov)
    if (/\.(mp4|webm|mov)(\?|$)/i.test(fullLower)) {
      return { kind: 'video', playUrl: clean, rawUrl: clean };
    }

    // YouTube Live / Watch / Shorts
    const ytEmbed = toYouTubeEmbedUrl(clean, true, true);
    if (ytEmbed) {
      return { kind: 'youtube', playUrl: ytEmbed, rawUrl: clean };
    }

    // TikTok URL handling
    if (hostLower === 'tiktok.com' || hostLower.endsWith('.tiktok.com')) {
      const ttEmbed = toTikTokEmbedUrl(clean);
      if (ttEmbed) {
        return { kind: 'tiktok-embed', playUrl: ttEmbed, rawUrl: clean };
      }
      return { kind: 'tiktok-live-page', playUrl: null, rawUrl: clean };
    }

    // Other embeddable player URLs (e.g. Restream, Vimeo, Kick, Twitch embed)
    return { kind: 'iframe', playUrl: clean, rawUrl: clean };
  } catch {
    return { kind: 'none', playUrl: null, rawUrl: '' };
  }
}

export function formatRp(n: number): string {
  return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
}


