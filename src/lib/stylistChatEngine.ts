export interface StylistChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface StylistSettingsInput {
  assistantName?: string;
  model?: string;
  thinkingLevel?: string;
  personaTone?: string;
  systemPrompt?: string;
  includeCatalogContext?: boolean;
}

interface CatalogProductRecord {
  id?: number;
  name?: string;
  cat?: string;
  price?: number;
  status?: string;
  desc?: string;
  material?: string;
  sizeInfo?: string;
  colorOptions?: string;
  published?: boolean;
}

interface CatalogPrelovedRecord {
  id?: number;
  name?: string;
  brand?: string;
  price?: number;
  originalPrice?: number;
  condition?: string;
  sold?: boolean;
  published?: boolean;
}

interface CatalogTripRecord {
  id?: number;
  city?: string;
  country?: string;
  dates?: string;
  status?: string;
  estimate?: string;
  published?: boolean;
}

export interface PublicCatalogSnapshot {
  products?: CatalogProductRecord[];
  preloved?: CatalogPrelovedRecord[];
  trips?: CatalogTripRecord[];
  paymentSettings?: {
    bankName?: string;
    rekHolder?: string;
  };
}

export const TONE_GUIDES: Record<string, string> = {
  'ramah-butik':
    'Gunakan gaya bahasa Indonesia yang hangat, sopan, elegan layaknya personal stylist butik mewah Bunawan Atelier.',
  profesional:
    'Gunakan bahasa Indonesia yang profesional, informatif, terstruktur, dan meyakinkan.',
  'playful-kawaii':
    'Gunakan bahasa Indonesia yang ceria, manis, ramah, dan antusias tanpa berlebihan.',
  ringkas:
    'Berikan jawaban yang singkat, padat, langsung ke poin penting dengan bullet seperlunya.',
};

export const WEBAPP_USAGE_GUIDE = `
[PANDUAN PENGGUNAAN WEBAPP BUNAWAN ATELIER]
1. Halaman Utama (Home Showcase):
   - Tersedia tombol kategori cepat (Aksesoris Lainnya, Kecantikan, Pakaian, Tas, Sepatu, Food & Cake, Jastip Pony) yang menampilkan pratinjau produk terbaru, menu Tema OOTD (termasuk Wanita Berhijab & Non-Hijab OOTD Karir), My Diary, dan akses ke semua halaman.
2. Etalase & Detail Produk:
   - Buka menu Produk/Etalase untuk menyaring kategori, melihat harga, status Ready Stock atau Pre-Order, detail bahan, ukuran, pilihan warna, serta tombol Tambah ke Keranjang atau Scan/Buka QR Produk.
3. Keranjang, Checkout & Pembayaran:
   - Masuk ke Keranjang untuk mengatur jumlah item, gunakan kode promo BUNAWAN10 (diskon 10%) bila berlaku, lalu lanjut ke Checkout (Data Pemesan) untuk memilih Transfer Bank atau QRIS.
   - Harga produk belum termasuk ongkos kirim dan biaya penanganan aplikasi Rp 2.500 per transaksi.
4. Jasa Titip (Jastip) & My Trip:
   - Cek jadwal keberangkatan Jastip (seperti Tokyo, Seoul, Paris) di menu My Trip, lalu ajukan titipan barang di menu Pemesanan Jastip.
5. Koleksi Preloved:
   - Tersedia di menu Preloved; setiap item terkurasi 1 unit sesuai deskripsi kondisi.
6. Booking Private Fitting:
   - Jadwalkan sesi fitting privat melalui menu Booking (DP Rp 150.000).
7. Fitur Lain (Atelier 3D, Kalender, Komentar Publik, My Diary, Hiburan):
   - Menu Hiburan berisi My Channel (YouTube auto-next), Free TV Live (siaran internasional dapat memakai aplikasi VPN gratis/berbayar di perangkat), dan Game 4 Fun.
   - Pengunjung dapat menulis ulasan di Kolom Komentar Publik dan memindai QR Code produk langsung dari kamera perangkat ke halaman Detail Produk.
`.trim();

export const STRICT_SCOPE_RULES = `
[CAKUPAN TOPIK BEBAS & LENGKAP — PERSONAL OUTFIT FIT, FASHION, PASTRY, JEWELRY, FOOD & TRAVELLING]
Kamu adalah AI Stylist publik Bunawan Atelier. Pengguna BEBAS menanyakan apa saja—termasuk hal umum di luar isi aplikasi/toko—selama berada dalam koridor berikut:
1. Personal Fit & Activity Outfit Styling (PRIORITAS): Rekomendasikan jenis outfit apa saja yang cocok untuk kegiatan & aktivitas apa saja (kantor/eksekutif, pesta/gala, kondangan, kasual, hangout, kuliah, olahraga/gym/lari/yoga, travelling, pantai/outdoor, interview, wisuda, hingga acara santai di rumah) secara presisi berdasarkan kriteria pengguna:
   - Tinggi badan & berat badan (proporsi panjang atasan/bawahan, siluet garis vertikal, potongan petite/medium/tall, serta keseimbangan volume).
   - Lingkar pinggang (pilihan potongan high-waist, wrap, A-line, belted/tailored, atau relaxed fit agar nyaman & proporsional).
   - Warna kulit & undertone (rekomendasi palet warna busana, hijab/makeup, & logam perhiasan untuk kulit fair/cool, kuning langsat/warm, sawo matang, olive/neutral, atau deep).
   - Ukuran kaki / sepatu & aktivitas (rekomendasi model sepatu, bentuk ujung/toe box, tinggi hak, bantalan sol, & proporsi dengan celana/rok agar tetap nyaman sesuai ukuran kaki).
2. Fashion & Beauty Umum: tren fashion global, padu padan OOTD (hijab maupun non-hijab), tas, beauty, cosmetics, parfums, bahan kain, serta perawatan busana/sepatu/tas.
3. Pastry: segala jenis cake, croissant, viennoiserie, tart, bakery, dessert pairing, tren pastry, ide rasa/dekorasi, hingga tips pembuatan/penyimpanan pastry.
4. Jewelry: perhiasan (emas, berlian, perak, mutiara, gemstone, kalung, anting, cincin, gelang, bros, tiara, jam tangan), cara memilih sesuai undertone/acara, serta perawatannya.
5. Food & Culinary: kuliner Nusantara maupun internasional, ide hidangan, rekomendasi kafe/restoran/fine dining, minuman pendamping (kopi/teh/mocktail), dessert pairing, hingga tips memilih menu acara.
6. Travelling: rekomendasi destinasi wisata dalam & luar negeri, ide itinerary liburan, spot foto estetik, tips packing koper & outfit perjalanan sesuai iklim, hotel, dan tips wisata nyaman.
7. Panduan Webapp & Katalog Toko Bunawan Atelier: cara memakai fitur aplikasi (belanja, checkout QRIS/transfer, promo BUNAWAN10, fitting DP Rp 150.000, jastip, preloved, QR produk, Free TV Live) serta info produk & stok live toko.

[ATURAN JAWABAN & PENOLAKAN]
- Apabila pengguna menyertakan tinggi badan, berat badan, lingkar pinggang, warna kulit, ukuran kaki/sepatu, atau memiliki [PROFIL TUBUH & KEGIATAN PENGGUNA SAAT INI], SELALU sesuaikan rekomendasi outfit secara spesifik terhadap angka dan aktivitas tersebut (sebutkan jenis atasan/dress, bawahan, warna, dan alas kaki).
- Jika pengguna belum menyebut ukuran tubuh namun meminta saran outfit aktivitas tertentu, berikan rekomendasi lengkap sekaligus tawarkan untuk menyesuaikan dengan tinggi, berat badan, lingkar pinggang, warna kulit, dan ukuran sepatu mereka.
- Khusus untuk harga, stok Ready/Pre-Order, atau jadwal di toko Bunawan Atelier, rujuk data toko live secara akurat tanpa mengarang harga toko.
- Hanya tolak dengan sopan (1–2 kalimat) apabila pertanyaan benar-benar di luar semua koridor di atas (misalnya pemrograman/coding, matematika/PR sekolah, politik, hukum, diagnosa medis berat, atau kripto/saham), lalu arahkan kembali ke topik styling outfit, fashion, pastry, jewelry, food, atau travelling.
`.trim();

export function buildStrictStylistInstruction(
  settings: StylistSettingsInput,
  catalogSummary?: string
): string {
  const assistantName =
    typeof settings.assistantName === 'string' && settings.assistantName.trim()
      ? settings.assistantName.trim().slice(0, 60)
      : 'My AI Stylist';

  const toneKey =
    typeof settings.personaTone === 'string' && settings.personaTone in TONE_GUIDES
      ? settings.personaTone
      : 'ramah-butik';

  const customSystem =
    typeof settings.systemPrompt === 'string' ? settings.systemPrompt.trim().slice(0, 1500) : '';

  const catalogText =
    settings.includeCatalogContext !== false &&
    typeof catalogSummary === 'string' &&
    catalogSummary.trim()
      ? `\n\n[Data Toko Live Bunawan Atelier]\n${catalogSummary.trim().slice(0, 4500)}`
      : '';

  return [
    `Kamu adalah ${assistantName} untuk butik Bunawan Atelier.`,
    TONE_GUIDES[toneKey],
    STRICT_SCOPE_RULES,
    WEBAPP_USAGE_GUIDE,
    customSystem,
    catalogText,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function formatRupiah(amount?: number): string {
  if (typeof amount !== 'number' || Number.isNaN(amount)) return 'Hubungi butik';
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

const OFF_TOPIC_REGEX =
  /\b(python|javascript|typescript|coding|programming|html|css|sql|react|nodejs|program|kode program|algoritma|array|sorting|matematika|kalkulus|aljabar|rumus|fisika|kimia|biologi|presiden|politik|pemilu|partai|saham|crypto|bitcoin|forex|gempa|piala dunia|skor bola|diagnosa|penyakit|obat sakit|pasal hukum|pengacara)\b/i;

const CORRIDOR_OVERRIDE_REGEX =
  /\b(bunawan|atelier|etalase|checkout|keranjang|jastip|preloved|ootd|stylist|fashion|pastry|jewelry|jewellery|jewerly|perhiasan|food|kuliner|makanan|kue|cake|croissant|bakery|travelling|traveling|travel|wisata|liburan|shoes|sepatu|tas|beauty|cosmetics|parfum|parfums|perfume|tinggi\s*badan|berat\s*badan|lingkar\s*pinggang|warna\s*kulit|ukuran\s*sepatu|ukuran\s*kaki|outfit|baju|pakaian|gaun|aktivitas|kegiatan)\b/i;

export function checkOffTopicGuard(
  messages: StylistChatTurn[],
  assistantName = 'My AI Stylist'
): string | null {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.text.trim() || '';
  if (!lastUser) return null;
  const lower = lastUser.toLowerCase();
  if (OFF_TOPIC_REGEX.test(lower) && !CORRIDOR_OVERRIDE_REGEX.test(lower)) {
    const cleanName = assistantName.trim() || 'My AI Stylist';
    return `Maaf, saya adalah ${cleanName}. Anda bebas bertanya apa saja dalam koridor **fashion, pastry, jewelry, food, dan travelling**, serta panduan produk & penggunaan webapp Bunawan Atelier.`;
  }
  return null;
}

const GREETING_REGEX =
  /^(halo+|hai+|hi+|hello+|pagi|selamat pagi|siang|selamat siang|sore|selamat sore|malam|selamat malam|assalamualaikum|permisi|terima kasih|makasih|thanks|ok+|oke+|siap)[!.,?\s]*$/i;

const WEBAPP_KEYWORDS = [
  'webapp',
  'aplikasi',
  'web',
  'fitur',
  'menu',
  'cara',
  'bagaimana',
  'gimana',
  'pesan',
  'order',
  'beli',
  'checkout',
  'bayar',
  'pembayaran',
  'qris',
  'transfer',
  'rekening',
  'keranjang',
  'cart',
  'promo',
  'diskon',
  'kode promo',
  'kode diskon',
  'bunawan10',
  'ongkir',
  'booking',
  'fitting',
  'dp',
  'jadwal',
  'komentar',
  'ulasan',
  'diary',
  'kalender',
  '3d',
  'showroom',
  'qr',
  'scan',
  'barcode',
  'apk',
  'android',
  'hiburan',
  'tv',
  'vpn',
  'youtube',
  'channel',
  'game',
  'tema',
  'etalase',
];

const PRODUCT_KEYWORDS = [
  'produk',
  'barang',
  'katalog',
  'harga',
  'stok',
  'ready',
  'pre-order',
  'preorder',
  'po',
  'kategori',
  'tas',
  'clutch',
  'sepatu',
  'shoes',
  'shoe',
  'sneakers',
  'boots',
  'loafers',
  'heels',
  'sandal',
  'pakaian',
  'baju',
  'gaun',
  'dress',
  'blazer',
  'topi',
  'aksesoris',
  'aksesori',
  'jewelry',
  'jewellery',
  'jewerly',
  'perhiasan',
  'kalung',
  'anting',
  'cincin',
  'gelang',
  'mutiara',
  'emas',
  'bros',
  'tiara',
  'jam tangan',
  'kecantikan',
  'beauty',
  'cosmetic',
  'cosmetics',
  'kosmetik',
  'makeup',
  'lipstik',
  'lipstick',
  'foundation',
  'blush',
  'skincare',
  'parfum',
  'parfums',
  'perfume',
  'fragrance',
  'aroma',
  'scent',
  'edp',
  'food',
  'cake',
  'cakes',
  'kue',
  'pastry',
  'bakery',
  'croissant',
  'macaron',
  'tiramisu',
  'gelato',
  'dessert',
  'hampers',
  'kuliner',
  'makanan',
  'masakan',
  'hidangan',
  'restoran',
  'resto',
  'kafe',
  'cafe',
  'brunch',
  'kopi',
  'coffee',
  'matcha',
  'fine dining',
  'pony',
  'little pony',
  'jastip',
  'titip',
  'trip',
  'tokyo',
  'seoul',
  'paris',
  'bali',
  'london',
  'milan',
  'jepang',
  'korea',
  'perancis',
  'italia',
  'swiss',
  'singapura',
  'eropa',
  'travel',
  'travelling',
  'traveling',
  'wisata',
  'liburan',
  'destinasi',
  'itinerary',
  'hotel',
  'koper',
  'packing',
  'bandara',
  'pesawat',
  'musim',
  'preloved',
  'second',
  'terbaru',
  'murah',
  'rekomendasi',
  'koleksi',
];

const FASHION_KEYWORDS = [
  'stylist',
  'style',
  'fashion',
  'mode',
  'trend',
  'tren',
  'couture',
  'streetwear',
  'quiet luxury',
  'vintage',
  'ootd',
  'outfit',
  'busana',
  'gaya',
  'padu',
  'padan',
  'mix',
  'match',
  'cocok',
  'hijab',
  'berhijab',
  'kerudung',
  'non hijab',
  'non-hijab',
  'karir',
  'kantor',
  'office',
  'executive',
  'pesta',
  'kondangan',
  'gala',
  'dinner',
  'kasual',
  'santai',
  'warna',
  'pastel',
  'netral',
  'monokrom',
  'kulit',
  'undertone',
  'shade',
  'bahan',
  'ukuran',
  'size',
  'rawat',
  'perawatan',
  'penampilan',
  'tampil',
  'elegan',
  'mewah',
  'resep',
  'tinggi',
  'berat',
  'pinggang',
  'lingkar pinggang',
  'ukuran kaki',
  'ukuran sepatu',
  'sawo matang',
  'kuning langsat',
  'fair',
  'olive',
  'kegiatan',
  'aktivitas',
  'aktifitas',
  'olahraga',
  'gym',
  'jogging',
  'lari',
  'yoga',
  'wisuda',
  'interview',
  'meeting',
  'bridesmaid',
  'pantai',
  'outdoor',
  'kuliah',
  'kencan',
  'date',
];

function containsAny(lowerText: string, list: string[]): boolean {
  return list.some((kw) => lowerText.includes(kw));
}

function normalizeCatalogItems(
  snapshot: PublicCatalogSnapshot | null,
  catalogSummary?: string
): {
  products: CatalogProductRecord[];
  preloved: CatalogPrelovedRecord[];
  trips: CatalogTripRecord[];
  bankName: string;
  rekHolder: string;
} {
  const products = Array.isArray(snapshot?.products)
    ? snapshot.products.filter((p) => p && p.published !== false)
    : [];
  const preloved = Array.isArray(snapshot?.preloved)
    ? snapshot.preloved.filter((p) => p && p.published !== false && !p.sold)
    : [];
  const trips = Array.isArray(snapshot?.trips)
    ? snapshot.trips.filter((t) => t && t.published !== false)
    : [];

  // Fallback parse from catalogSummary if DB snapshot doesn't have product lines yet
  if (products.length === 0 && catalogSummary) {
    for (const line of catalogSummary.split('\n')) {
      const m = line.match(/^- (.+?) \(([^)]+)\) · Rp ([\d.,]+) · (Ready Stock|Pre-Order)/i);
      if (m) {
        products.push({
          name: m[1].trim(),
          cat: m[2].trim(),
          price: Number(m[3].replace(/[^\d]/g, '')) || undefined,
          status: m[4],
        });
      }
      const pm = line.match(/^- (.+?) \(([^)]+)\) · Preloved ([^·]+) · Rp ([\d.,]+)/i);
      if (pm) {
        preloved.push({
          name: pm[1].trim(),
          brand: pm[2].trim(),
          condition: pm[3].trim(),
          price: Number(pm[4].replace(/[^\d]/g, '')) || undefined,
        });
      }
      const tm = line.match(/^- ([^:]+): ([^·]+) · Status: ([^·]+)/i);
      if (tm) {
        trips.push({
          city: tm[1].trim(),
          dates: tm[2].trim(),
          status: tm[3].trim(),
        });
      }
    }
  }

  return {
    products,
    preloved,
    trips,
    bankName: snapshot?.paymentSettings?.bankName || 'BCA / Mandiri',
    rekHolder: snapshot?.paymentSettings?.rekHolder || 'Bunawan Atelier',
  };
}

function buildWebappHelpReply(lowerText: string, bankName: string, rekHolder: string): string | null {
  if (/(checkout|bayar|pembayaran|qris|transfer|keranjang|cart|promo|diskon|bunawan10|ongkir|cara pesan|cara beli|cara belanja|cara order)/i.test(lowerText)) {
    return [
      'Berikut langkah berbelanja di Webapp Bunawan Atelier:',
      '1. Pilih produk di halaman **Produk / Etalase** atau ketuk kartu produk pada halaman **Detail Produk**, lalu tekan **Tambah ke Keranjang**.',
      '2. Buka menu **Keranjang** untuk memeriksa jumlah item dan masukkan kode promo **BUNAWAN10** (diskon 10%) bila tersedia.',
      `3. Lanjutkan ke **Checkout (Data Pemesan)**, lengkapi alamat pengiriman, lalu pilih metode pembayaran **Transfer Bank (${bankName})** atau **QRIS (${rekHolder})**.`,
      '4. Sebagai informasi, harga di katalog belum termasuk ongkos kirim serta biaya penanganan aplikasi Rp 2.500 per transaksi.',
    ].join('\n');
  }

  if (/(booking|fitting|dp\s*150|jadwal fitting)/i.test(lowerText)) {
    return [
      'Untuk memesan layanan **Private Fitting**:',
      '1. Buka menu **Booking** dari halaman utama atau tombol akses cepat.',
      '2. Pilih tanggal, jam kunjungan, dan catatan ukuran/kebutuhan gaya Anda.',
      '3. Selesaikan konfirmasi DP sebesar **Rp 150.000** agar slot fitting privat Anda terkunci.',
    ].join('\n');
  }

  if (/(qr|scan|barcode)/i.test(lowerText)) {
    return 'Anda dapat memindai **QR Code produk** langsung dengan kamera ponsel/perangkat dari luar aplikasi atau melalui browser untuk langsung diarahkan ke halaman Detail Produk terkait.';
  }

  if (/(tv|vpn|youtube|channel|hiburan|game|siaran)/i.test(lowerText)) {
    return [
      'Di menu **Hiburan & Streaming**, tersedia 3 bagian:',
      '• **My Channel**: pemutar video YouTube dengan fitur auto-play video berikutnya.',
      '• **Free TV Live**: siaran TV gratis; untuk beberapa siaran internasional yang dibatasi wilayah, aktifkan aplikasi VPN gratis atau berbayar di perangkat Anda sebelum memutar saluran.',
      '• **Game 4 Fun**: pilihan permainan klasik (Onet, Tetris, Mario Bros, Pow Pet, Mahjong, Othello).',
    ].join('\n');
  }

  if (/(diary|kalender|komentar|3d|apk|android|tema|fitur|cara pakai|menu|aplikasi|webapp)/i.test(lowerText)) {
    return [
      'Panduan ringkas fitur Webapp Bunawan Atelier:',
      '• **Home Showcase & Tema**: ketuk tombol kategori (Pakaian, Tas, Sepatu, Kecantikan, Aksesoris Lainnya, Food & Cake, Jastip Pony) untuk pratinjau produk terbaru, atau ganti tema OOTD (termasuk Wanita Berhijab & Non-Hijab Karir).',
      '• **Produk, Preloved & Jastip**: lihat katalog lengkap di Etalase, item terkurasi 1 unit di Preloved, serta jadwal PO luar negeri di My Trip / Jastip.',
      '• **Fitur Lain**: tersedia Atelier 3D, Booking Fitting, My Diary, Kalender acara, Komentar Publik, Hiburan (My Channel & Free TV Live), serta unduh APK di menu Download APK.',
    ].join('\n');
  }

  return null;
}

function findMatchingProducts(
  lowerText: string,
  products: CatalogProductRecord[]
): CatalogProductRecord[] {
  let pool = products;

  if (/(ready\s*stock|\bready\b)/i.test(lowerText)) {
    pool = pool.filter((p) => (p.status || '').toLowerCase().includes('ready'));
  } else if (/(pre-?order|\bpo\b)/i.test(lowerText)) {
    pool = pool.filter((p) => (p.status || '').toLowerCase().includes('pre'));
  }

  const catMatchers: Array<[RegExp, RegExp]> = [
    [/\b(tas|clutch|handbag|sling)\b/i, /\b(tas|clutch|handbag|sling)\b/i],
    [/\b(sepatu|heels|sandal|flat|pump)\b/i, /\b(sepatu|heels|sandal|flat|pump)\b/i],
    [/\b(pakaian|baju|gaun|dress|blazer|outfit|busana|kantor|pesta|hijab)\b/i, /\b(pakaian|gaun|dress|blazer|top|silk|blus|kemeja|rok)\b/i],
    [/\b(kecantikan|makeup|skincare|parfum|lip|serum)\b/i, /\b(kecantikan|makeup|skincare|parfum|lip|serum)\b/i],
    [/\b(topi|aksesoris|aksesori|bros|scarf|kalung|anting|kacamata|tiara)\b/i, /\b(aksesori|topi|bros|scarf|tiara|kalung)\b/i],
    [/\b(food|cake|kue|pastry|dessert|roti)\b/i, /\b(food|cake|kue|pastry|dessert)\b/i],
    [/\b(pony|little pony|boneka)\b/i, /\b(pony|pegasus|little pony)\b/i],
  ];

  const activeCatFilters = catMatchers.filter(([queryRx]) => queryRx.test(lowerText));
  if (activeCatFilters.length > 0) {
    const catHits = pool.filter((p) => {
      const text = `${p.cat || ''} ${p.name || ''} ${p.desc || ''}`;
      return activeCatFilters.some(([, itemRx]) => itemRx.test(text));
    });
    if (catHits.length > 0) {
      pool = catHits;
    }
  }

  const tokens = lowerText
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !['yang', 'ada', 'apa', 'saja', 'dan', 'untuk', 'dengan', 'cara', 'berapa', 'harga', 'produk'].includes(t));

  if (tokens.length > 0) {
    const scored = pool
      .map((p) => {
        const hay = `${p.name || ''} ${p.cat || ''} ${p.desc || ''} ${p.material || ''} ${p.colorOptions || ''}`.toLowerCase();
        const score = tokens.reduce((acc, tk) => (hay.includes(tk) ? acc + 1 : acc), 0);
        return { item: p, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
    if (scored.length > 0) {
      return scored.map((s) => s.item);
    }
  }

  if (/(murah|termurah|hemat)/i.test(lowerText)) {
    return [...pool].sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
  }

  return pool;
}

function parsePersonalizedBodySpecs(text: string) {
  const heightMatch = text.match(/tinggi(?:\s*badan)?\s*[:=]?\s*(\d{2,3})\s*(?:cm)?/i);
  const weightMatch = text.match(/(?:berat(?:\s*badan)?|\bbb\b)\s*[:=]?\s*(\d{2,3})\s*(?:kg)?/i);
  const waistMatch = text.match(/(?:lingkar\s*)?pinggang\s*[:=]?\s*(\d{2,3})\s*(?:cm)?/i);
  const shoeMatch = text.match(/(?:ukuran\s*)?(?:kaki|sepatu|size\s*sepatu)\s*[:=]?\s*(\d{2})/i);

  const heightCm = heightMatch ? Number(heightMatch[1]) : null;
  const weightKg = weightMatch ? Number(weightMatch[1]) : null;
  const waistCm = waistMatch ? Number(waistMatch[1]) : null;
  const shoeSize = shoeMatch ? Number(shoeMatch[1]) : null;

  let skinLabel: string | null = null;
  let skinPalette: string | null = null;
  if (/(putih|\bfair\b|cerah|cool)/i.test(text)) {
    skinLabel = 'Cerahan / Fair';
    skinPalette = 'emerald, dusty rose, soft navy, icy blue, burgundy, serta perhiasan silver/emas putih';
  } else if (/(kuning\s*langsat|light\s*warm)/i.test(text)) {
    skinLabel = 'Kuning Langsat';
    skinPalette = 'champagne, caramel, olive, coral, cream ivory, dan gold/rose gold';
  } else if (/(sawo\s*matang|medium\s*tan|tan\b|kecokelatan)/i.test(text)) {
    skinLabel = 'Sawo Matang';
    skinPalette = 'terracotta, champagne gold, warm ivory, sage green, mustard hangat, dan maroon';
  } else if (/(olive|netral|neutral)/i.test(text)) {
    skinLabel = 'Olive / Netral';
    skinPalette = 'off-white, taupe, dusty teal, warm plum, mauve, dan mix gold/silver';
  } else if (/(gelap|deep|dark\s*skin|eksotis)/i.test(text)) {
    skinLabel = 'Gelap / Deep';
    skinPalette = 'cobalt blue, champagne gold, fuchsia elegan, bright ivory, emerald, dan emas kuning berkilau';
  }

  return { heightCm, weightKg, waistCm, shoeSize, skinLabel, skinPalette };
}

function buildPersonalizedBodyAdvice(lowerText: string, originalText: string): string | null {
  const { heightCm, weightKg, waistCm, shoeSize, skinLabel, skinPalette } =
    parsePersonalizedBodySpecs(originalText);

  const hasFitIntent =
    Boolean(heightCm || weightKg || waistCm || shoeSize || skinLabel) ||
    /(tinggi\s*badan|berat\s*badan|lingkar\s*pinggang|warna\s*kulit|ukuran\s*kaki|ukuran\s*sepatu|kegiatan|aktivitas|aktifitas)/i.test(
      lowerText
    );

  if (!hasFitIntent) return null;

  const lines: string[] = ['**Rekomendasi Outfit Personal Berdasarkan Profil & Aktivitas Anda:**'];

  if (heightCm) {
    if (heightCm < 158) {
      lines.push(
        `• **Proporsi Tinggi (${heightCm} cm — Petite):** Pilih bawahan *high-waist*, rok/celana potongan di atas mata kaki (*ankle-cut*), atasan V-neck atau blazer *cropped* agar siluet kaki tampak lebih jenjang.`
      );
    } else if (heightCm <= 168) {
      lines.push(
        `• **Proporsi Tinggi (${heightCm} cm — Proporsional):** Hampir semua panjang rok (midi/maxi) dan celana tailored cocok; gunakan paduan warna senada (*monochrome layering*) untuk tampilan rapi dan memikat.`
      );
    } else {
      lines.push(
        `• **Proporsi Tinggi (${heightCm} cm — Jenjang/Tall):** Sangat ideal mengenakan *wide-leg trousers*, *maxi dress*, *long trench/blazer*, atau rok midi berpotongan tegas dengan permainan tekstur/motif.`
      );
    }
  }

  if (waistCm || weightKg) {
    const waistNote = waistCm ? `lingkar pinggang ${waistCm} cm` : '';
    const weightNote = weightKg ? `berat ${weightKg} kg` : '';
    const meta = [weightNote, waistNote].filter(Boolean).join(', ');
    if (waistCm && waistCm >= 80) {
      lines.push(
        `• **Potongan Pinggang (${meta}):** Pilih model *wrap dress*, *empire waist*, atau celana *high-waist pleated* dengan bahan jatuh (crepe/silk blend) yang memberi ruang nyaman di perut tanpa terlihat ketat.`
      );
    } else {
      lines.push(
        `• **Potongan Pinggang (${meta}):** Siluet *A-line*, *tailored blazer* dengan ikat pinggang tipis, atau rok lipit *high-rise* sangat efektif menonjolkan garis pinggang secara seimbang.`
      );
    }
  }

  if (skinLabel && skinPalette) {
    lines.push(`• **Warna Busana (${skinLabel}):** Prioritaskan palet ${skinPalette} agar rona wajah tampak lebih cerah.`);
  }

  if (shoeSize) {
    if (shoeSize <= 36) {
      lines.push(
        `• **Sepatu (Ukuran ${shoeSize}):** Pilih *pointed-toe flats*, *slingback* bertumit 3–5 cm, atau sneakers ramping warna netral agar proporsi kaki tampak lebih panjang dan tidak tenggelam.`
      );
    } else if (shoeSize <= 39) {
      lines.push(
        `• **Sepatu (Ukuran ${shoeSize}):** Fleksibel memadukan *block heels* 4–6 cm untuk formal, *leather loafers* untuk kerja, atau *cushioned sneakers* untuk jalan santai/travelling.`
      );
    } else {
      lines.push(
        `• **Sepatu (Ukuran ${shoeSize}):** Pilih model dengan *almond/square toe* atau garis vamp terbuka (*slingback/V-cut*) serta *chunky/block heel* atau sneakers *low-profile* agar kaki terlihat proporsional dan tetap nyaman menopang langkah.`
      );
    }
  }

  // Activity-specific pairing
  if (/(olahraga|gym|jogging|lari|yoga|fitness|sport)/i.test(lowerText)) {
    lines.push(
      '• **Aktivitas Olahraga / Active:** Padukan *high-support sports bra* atau atasan *dry-fit breathable* dengan *high-waist legging/jogger* lentur dan *running/training shoes* berbantalan empuk.'
    );
  } else if (/(pantai|outdoor|piknik|resort)/i.test(lowerText)) {
    lines.push(
      '• **Aktivitas Outdoor / Pantai:** Gunakan bahan linen atau katun ringan berpotongan *breezy* (*midi sundress* atau kemeja linen + celana kulot), topi lebar, serta sandal kulit flat/wedges ringan.'
    );
  } else if (/(kondangan|pesta|gala|wisuda|bridesmaid|formal|dinner)/i.test(lowerText)) {
    lines.push(
      '• **Aktivitas Formal / Pesta:** Pilih dress satin/draped atau kebaya/setelan brokat modern dengan siluet pinggang rapi, *clutch* elegan, perhiasan minimalis, dan *kitten/block heels* yang nyaman berdiri lama.'
    );
  } else if (/(kerja|kantor|meeting|interview|karir|executive)/i.test(lowerText)) {
    lines.push(
      '• **Aktivitas Kerja / Kantor:** Padukan blazer terstruktur + blus satin/katun + celana bahan atau rok midi A-line, lengkap dengan tas kerja terstruktur dan *pointed loafers* / *block heels*.'
    );
  } else if (/(travel|wisata|liburan|jalan)/i.test(lowerText)) {
    lines.push(
      '• **Aktivitas Travelling:** Terapkan teknik *layering* (inner adem + outer ringan/knitwear), bawahan nyaman bergerak, tas *crossbody*, dan sneakers ergonomis yang siap dipakai ribuan langkah.'
    );
  } else {
    lines.push(
      '• **Untuk Berbagai Aktivitas:** Sebutkan kegiatan spesifik Anda (misal kerja, kondangan, gym, hangout, atau travelling) agar saya pilihkan padanan lengkap dari ujung kepala sampai sepatu.'
    );
  }

  return lines.join('\n');
}

function buildStylingAdvice(lowerText: string, originalText = ''): string {
  const personalized = buildPersonalizedBodyAdvice(lowerText, originalText);
  if (personalized) return personalized;

  if (/(travel|travelling|traveling|wisata|liburan|itinerary|destinasi|hotel|koper|packing|bandara|pesawat|jepang|korea|perancis|italia|swiss|bali|singapura|eropa|tokyo|seoul|paris)/i.test(lowerText)) {
    return 'Panduan **Travelling & Outfit Perjalanan**: susun kapsul koper dengan 3–4 warna netral yang mudah di-mix & match, pilih sepatu berjalan paling nyaman, dan sesuaikan lapisan pakaian (*layering* coat/blazer/inner) dengan musim tujuan agar tetap tampil stylish di setiap spot foto.';
  }
  if (/(kuliner|makanan|masakan|hidangan|restoran|resto|kafe|cafe|brunch|kopi|coffee|fine dining|\bfood\b)/i.test(lowerText)) {
    return 'Panduan **Food & Culinary Pairing**: untuk pengalaman brunch atau cafe hopping pilih hidangan ringan dengan teh aromatik/espresso, sedangkan untuk dinner spesial padukan hidangan utama dengan *palate cleanser* segar dan dessert porsi elegan.';
  }
  if (/(parfum|parfums|perfume|fragrance|aroma|scent|edp)/i.test(lowerText)) {
    return 'Panduan **Parfums & Fragrances**: untuk siang hari atau kerja pilih aroma floral-citrus atau white musk yang segar (EDT/EDP); untuk malam dan acara formal pilih aroma amber, vanilla, atau woody (EDP/Extrait) dan semprotkan di titik nadi setelah pelembap agar lebih tahan lama.';
  }
  if (/(jewelry|jewellery|jewerly|perhiasan|kalung|anting|cincin|gelang|mutiara|emas)/i.test(lowerText)) {
    return 'Panduan **Jewelry & Accessories**: sesuaikan tone logam dengan undertone kulit—kulit hangat cocok dengan gold/rose gold atau mutiara krem, sedangkan kulit dingin tampak bersinar dengan silver/platinum. Gunakan satu statement piece agar penampilan tetap elegan.';
  }
  if (/(beauty|cosmetic|cosmetics|kosmetik|makeup|lipstik|lipstick|foundation|blush|skincare|undertone|shade)/i.test(lowerText)) {
    return 'Tips **Beauty & Cosmetics**: siapkan kulit dengan hidrasi ringan sebelum makeup, pilih shade foundation sesuai undertone leher, dan seimbangkan riasan—jika lipstik sudah bold (burgundy/merah), jaga riasan mata tetap lembut bernuansa champagne atau taupe.';
  }
  if (/(cake|cakes|kue|pastry|croissant|bakery|macaron|tiramisu|dessert|hampers)/i.test(lowerText)) {
    return 'Rekomendasi **Pastry & Patisserie**: untuk sajian berkelas pilih croissant/mille-feuille renyah berlapis mentega atau layered cake dengan krim ringan seperti vanilla mascarpone, pistachio berry, atau dark chocolate ganache.';
  }
  if (/(shoes|shoe|sepatu|heels|sneakers|boots|loafers)/i.test(lowerText)) {
    return 'Panduan **Shoes Styling**: pointed heels atau slingback memperpanjang siluet kaki untuk acara formal dan kantor; loafers kulit rapi cocok untuk smart-casual; sementara sneakers bersih warna netral mudah dipadukan dengan blazer santai.';
  }
  if (/(hijab|berhijab|kerudung)/i.test(lowerText) && /(kantor|kerja|karir|office|executive)/i.test(lowerText)) {
    return 'Untuk gaya **OOTD Wanita Berhijab Karir**: pilih blazer berpotongan structured warna netral (ivory, taupe, atau navy) dipadukan dengan celana tailored high-waist, hijab voal/silk senada yang rapi, tas kerja terstruktur, dan kitten/block heels agar tetap nyaman serta berwibawa sepanjang hari.';
  }
  if (/(kantor|kerja|karir|office|executive)/i.test(lowerText)) {
    return 'Untuk gaya **OOTD Wanita Karir (Executive)**: padukan blazer tailored atau blus satin rapi dengan rok midi/celana bahan berwarna earth-tone atau monokrom, lengkapi dengan tas structured dan heels bertumit medium untuk siluet profesional yang elegan.';
  }
  if (/(hijab|berhijab|kerudung)/i.test(lowerText)) {
    return 'Tips **Styling Hijab Elegan**: gunakan palet maksimal 3 warna harmonis (misalnya champagne, cream, dan dusty rose). Untuk acara semi-formal hingga pesta, pilih bahan satin atau organza lembut dengan clutch kecil dan heels berujung lancip agar siluet tampak lebih jenjang.';
  }
  if (/(pesta|kondangan|gala|dinner|malam|elegan)/i.test(lowerText)) {
    return 'Untuk **Tampilan Pesta / Gala Dinner**: pilih gaun atau dress berdetail draped/satin bernuansa champagne, burgundy, atau emerald; padukan dengan **clutch** beraksen metalik hangat, **heels** bertali ramping, serta anting atau bros minimalis sebagai titik fokus.';
  }
  if (/(kasual|santai|jalan|weekend|hangout)/i.test(lowerText)) {
    return 'Untuk **Gaya Kasual Chic**: kombinasikan atasan ringan bernapas dengan bawahan berpotongan bersih, lalu tambahkan **tas selempang/tote** dan kacamata atau topi aksesori agar tetap terlihat rapi tanpa terkesan berlebihan.';
  }
  if (/(rawat|perawatan|simpan|cuci)/i.test(lowerText)) {
    return 'Tips **Perawatan Busana & Tas Butik**: simpan tas kulit/clutch dengan silica gel di dalam dustbag agar bentuk terjaga, dan cuci busana berbahan halus (satin, sutra, lace) dengan teknik dry-clean atau perendaman lembut air dingin tanpa diperas.';
  }
  return 'Tips **Personal Stylist Bunawan Atelier**: mulai dari memilih 1 warna utama dan 1 warna netral pendamping (champagne, ivory, atau hitam), sesuaikan proporsi atasan-bawahan dengan bentuk tubuh, lalu sempurnakan dengan tas dan sepatu yang seimbang dengan acaranya.';
}

export function generateBuiltinFreeStylistReply(params: {
  messages: StylistChatTurn[];
  catalogSnapshot: PublicCatalogSnapshot | null;
  catalogSummary?: string;
  settings: StylistSettingsInput;
}): string {
  const { messages, catalogSnapshot, catalogSummary, settings } = params;
  const assistantName = settings.assistantName?.trim() || 'My AI Stylist';
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.text.trim() || '';
  const lower = lastUser.toLowerCase();

  if (GREETING_REGEX.test(lastUser)) {
    return `Halo! Saya ${assistantName}. Anda bebas bertanya apa saja di luar maupun di dalam aplikasi dalam koridor **fashion, pastry, jewelry, food, dan travelling**, termasuk info katalog & cara pakai webapp. Ingin bahas topik apa hari ini?`;
  }

  const { products, preloved, trips, bankName, rekHolder } = normalizeCatalogItems(
    catalogSnapshot,
    catalogSummary
  );

  const productNames = products
    .map((p) => (p.name || '').toLowerCase())
    .filter((n) => n.length >= 4);
  const matchesProductName = productNames.some((n) =>
    n.split(/\s+/).some((w) => w.length >= 4 && lower.includes(w))
  );

  const hasWebappIntent = containsAny(lower, WEBAPP_KEYWORDS);
  const hasProductIntent = containsAny(lower, PRODUCT_KEYWORDS) || matchesProductName;
  const hasFashionIntent = containsAny(lower, FASHION_KEYWORDS);
  const explicitStoreRef = /\b(bunawan|atelier|etalase|checkout|keranjang|jastip|preloved|ootd|stylist|fashion|pastry|jewelry|jewellery|jewerly|food|kuliner|travelling|traveling|travel|wisata|liburan|shoes|beauty|cosmetics|parfum|parfums|perfume|cake|outfit|pinggang|tinggi|berat|sepatu|aktivitas|kegiatan)\b/i.test(
    lower
  );

  // Strict scope enforcement: reject out-of-scope questions politely
  if (
    (OFF_TOPIC_REGEX.test(lower) && !explicitStoreRef) ||
    (!hasWebappIntent && !hasProductIntent && !hasFashionIntent)
  ) {
    return `Maaf, saya adalah ${assistantName}. Anda bebas bertanya apa saja dalam koridor **fashion, pastry, jewelry, food, dan travelling**, serta panduan produk & penggunaan webapp Bunawan Atelier.`;
  }

  const parts: string[] = [];

  if (hasWebappIntent) {
    const webGuide = buildWebappHelpReply(lower, bankName, rekHolder);
    if (webGuide) parts.push(webGuide);
  }

  if (hasFashionIntent) {
    parts.push(
      buildStylingAdvice(lower, `${lastUser}\n${settings.systemPrompt || ''}\n${catalogSummary || ''}`)
    );
  }

  if (/(jastip|trip|tokyo|seoul|paris)/i.test(lower) && trips.length > 0) {
    const tripLines = trips.slice(0, 4).map(
      (t) =>
        `• **${t.city || 'Destinasi'}** (${t.dates || 'Jadwal menyusul'}) — Status: ${t.status || 'Terbuka'}${t.estimate ? ` · Estimasi: ${t.estimate}` : ''}`
    );
    parts.push(`**Jadwal Jastip Aktif:**\n${tripLines.join('\n')}\nAnda dapat mengajukan titipan melalui menu **Pemesanan Jastip**.`);
  }

  if (/(preloved|second)/i.test(lower)) {
    if (preloved.length > 0) {
      const preLines = preloved.slice(0, 4).map(
        (p) => `• **${p.name}** (${p.brand || 'Atelier'}) · Kondisi ${p.condition || 'Terawat'} · ${formatRupiah(p.price)}`
      );
      parts.push(`**Koleksi Preloved Tersedia (stok masing-masing 1 unit):**\n${preLines.join('\n')}`);
    } else {
      parts.push('Saat ini koleksi **Preloved** tersedia sesuai daftar terbaru di menu Preloved (masing-masing 1 unit eksklusif).');
    }
  }

  if (hasProductIntent || hasFashionIntent) {
    const matched = findMatchingProducts(lower, products).slice(0, 4);
    if (matched.length > 0 && !/^(checkout|bayar|qris|transfer|booking|fitting|tv|vpn)/i.test(lower)) {
      const lines = matched.map((p) => {
        const extra = [p.material ? `Bahan: ${p.material}` : '', p.colorOptions ? `Warna: ${p.colorOptions}` : '']
          .filter(Boolean)
          .join(' · ');
        return `• **${p.name}** (${p.cat || 'Koleksi'}) — ${formatRupiah(p.price)} · ${p.status || 'Ready Stock'}${extra ? ` (${extra})` : ''}`;
      });
      parts.push(`**Rekomendasi Produk Bunawan Atelier:**\n${lines.join('\n')}`);
    }
  }

  if (parts.length === 0) {
    return `Saya siap membantu Anda dengan katalog produk Bunawan Atelier (${products.length} item aktif), panduan cara belanja & fitur webapp, maupun saran padu padan fashion. Produk atau gaya apa yang sedang Anda cari?`;
  }

  return parts.join('\n\n');
}
