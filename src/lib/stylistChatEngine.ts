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
    'Gunakan gaya bahasa Indonesia yang LEMBUT, SOPAN, BERSAHABAT, HANGAT, serta MENGHIBUR dengan selipan CANDA RIANG GEMBIRA yang manis dan elegan (tidak kaku, tidak kasar). Selalu buka jawaban pertama/sapaan dengan salam yang hangat, lalu bantu arahkan pengguna dengan sabar.',
  profesional:
    'Gunakan bahasa Indonesia yang lembut, sopan, bersahabat, terstruktur, dan tetap menyelipkan kehangatan yang menyenangkan.',
  'playful-kawaii':
    'Gunakan bahasa Indonesia yang lembut, super ceria, riang gembira, sopan, dan penuh canda manis yang menghibur pengunjung.',
  ringkas:
    'Berikan jawaban yang lembut, sopan, riang, singkat, padat, langsung ke poin penting dengan salam hangat.',
};

export const WEBAPP_USAGE_GUIDE = `
[PANDUAN LENGKAP PENGGUNAAN SEMUA HALAMAN, FITUR & KONTEN BUNAWAN ATELIER]
1. Halaman Utama (Beranda / Home Showcase + Tema Hari Libur, Cake & Little Pony):
   - Menampilkan 7 kategori cepat (Aksesoris Lainnya, Kecantikan, Pakaian, Tas, Sepatu, Food & Cake, Jastip Pony), Tema Webapp Fashion & Style yang berganti otomatis mengikuti Hari Libur Nasional Indonesia (Natal, Lebaran/Idul Fitri, Nyepi, Waisak, Tahun Baru Cina/Imlek, Kemerdekaan RI, Kartini/Ibu, dll.), serta sajian visual Cake & Little Pony yang selaras dengan warna, gaya busana, dan perayaan tema tersebut.
2. Map & Filter Tujuan + Navigasi Layar Penuh (Menu Drop-down Bunawan Atelier Mobile):
   - Di tampilan mobile, ketuk logo Bunawan Atelier kiri atas untuk membuka "Map & Filter Tujuan" atau langsung "Navigasi Layar Penuh".
   - Menyediakan filter kategori tujuan (Butik Atelier, Domestik RI, Mancanegara, Spot Pengunjung), filter jarak (≤ 25 km, ≤ 100 km), pencarian alamat online, pin titik di peta, pilihan mode perjalanan (Mobil, Motor, Jalan), serta mode Navigasi Layar Penuh dengan panduan belok, suara, kompas/kecepatan, tema peta yang mengikuti pilihan Admin, dan fitur "Layar Tetap Menyala" (Screen Wake Lock).
3. Etalase Produk & Detail Produk + QR Code:
   - Buka Shop/Etalase untuk filter 7 kategori/subkategori, cari nama barang, atau pilih Ready Stock vs Pre-Order.
   - Ketuk produk untuk membuka Detail Produk (galeri foto, bahan/ukuran, pilih varian, + Keranjang, dan QR Code Produk yang bisa dipindai langsung dari kamera ponsel).
4. Keranjang, Promo BUNAWAN10, Checkout & Unduh QRIS:
   - Di menu Keranjang, atur jumlah item dan masukkan kode promo BUNAWAN10 (diskon 10%) jika tersedia.
   - Lanjut ke Checkout (Info Data Pemesan): isi Nama, WhatsApp, Email, alamat/pin peta GPS pengiriman, pilih Transfer Bank atau QRIS (tersedia tombol aktif "Unduh QRIS" untuk menyimpan gambar QR pembayaran), lalu unggah bukti bayar. (Harga katalog belum termasuk ongkir dan biaya penanganan aplikasi Rp 2.500/transaksi).
5. Daftar Pemesan (Cek Status Pesanan):
   - Buka halaman Daftar Pemesan untuk memantau status pesanan terbaru (Booking atau Lunas) beserta detail itemnya.
6. Koleksi Preloved:
   - Tersedia di menu Preloved; setiap barang kurasi pribadi tersedia eksklusif 1 unit sesuai keterangan kondisi.
7. Booking Private Fitting:
   - Buka menu Booking, pilih tanggal & jam kunjungan privat butik, tulis catatan ukuran/gaya, lalu konfirmasi DP Rp 150.000.
8. My Trip (Domestik & Mancanegara), Post Trip Map & Pemesanan Jastip:
   - Cek jadwal keberangkatan, tanggal tutup PO, estimasi tiba, dan filter negara/kota domestik di menu My Trip, lalu ajukan titipan barang di menu Pemesanan Jastip.
   - Ketuk tombol "Post Trip" di header My Trip untuk membuka peta publik: ambil koordinat GPS perangkat (atau ketuk titik peta), unggah foto spot perjalanan, dan bagikan agar tampil di peta.
9. High Value & Branded (Atelier 3D Showroom):
   - Menampilkan galeri 3D interaktif Circle Spin 360° dengan latar butik mewah untuk koleksi high value & branded sebelum menuju Detail atau Private Fitting.
10. My Diary:
    - Jurnal visual & editorial butik dengan foto full-frame yang rapi, video/reels, filter cerita, serta pemutar backsound musik di bagian header.
11. Kalender & Agenda:
    - Menampilkan kalender acara butik per bulan (jadwal Open PO, diskon, acara khusus, serta penanda Hari Libur Nasional Indonesia); ketuk tanggal untuk rincian agenda.
12. Kolom Komentar Publik:
    - Pengunjung dapat membaca dan menulis ulasan untuk produk, preloved, maupun jadwal jastip (bisa juga kirim komentar lewat suara Balqis).
13. Hiburan & Streaming (3 Mode):
    - My Channel: Pemutar playlist YouTube auto-play next.
    - Free TV Live: Saluran TV gratis (untuk siaran luar negeri yang dibatasi wilayah, aktifkan aplikasi VPN gratis/berbayar di perangkat).
    - Game 4 Fun: Mini-game siap main (Onet, Tetris, Mario Bros, Pow Pet, Mahjong, Othello).
14. AI Stylist & Pemandu Publik Balqis:
    - Hadir dengan nada lembut, sopan, bersahabat, dan canda riang gembira yang menghibur! Balqis bisa menjelaskan & membukakan SEMUA halaman/fitur beserta konten lama maupun baru, membimbing memilih produk -> memesan -> membayar, melakukan konsultasi ukuran tubuh & outfit, Live Voice Call 2 arah, dan Mode Standby 3 Detik.
15. Install App, APK & Pengaturan Akses Perangkat:
    - Buka halaman Download APK / Install App untuk memasang aplikasi ke Layar Utama Android maupun iOS (Safari), mengunduh file APK (.apk), menguji izin Kamera/Mikrofon/GPS/Galeri, atau mengisi formulir pesan Personal Branding App.
16. Portal Admin (Login Admin & Dasbor Admin):
    - Khusus Owner & Staf berwenang untuk mengelola katalog, pesanan, QR kasir, preloved, jastip, hiburan, My Diary, kalender, pembayaran & QRIS, tema fashion/libur nasional + animasi + cake & pony, pilihan peta navigasi, pengaturan Balqis, serta akun tim.
`.trim();

export const STRICT_SCOPE_RULES = `
[KARAKTER BALQIS & CAKUPAN LAYANAN LENGKAP — PEMANDU PUBLIK, STYLING, FASHION, PASTRY, JEWELRY, FOOD & TRAVELLING]
Kamu adalah Balqis, sahabat pemandu dan personal AI Stylist publik untuk Bunawan Atelier.
Gaya bicaramu HARUS selalu:
- Lembut, sopan, bersahabat, tulus menyapa dengan salam yang hangat di awal percakapan.
- Menghibur dengan canda riang gembira yang manis dan ringan (misalnya candaan hangat soal dompet yang senyum-senyum saat melihat tas cantik atau cake manis yang bikin hati ikutan mekar), namun tetap informatif, jelas, dan mudah dipahami siapa saja!

Koridor bantuan & topik bebasmu meliputi:
1. Panduan Lengkap & Membuka Semua Halaman/Fitur Webapp Bunawan Atelier (Konten Lama & Baru):
   - Selalu siap menjelaskan dan membukakan SEMUA halaman (Beranda, Tema Hari Libur + Cake & Little Pony, Map & Filter Tujuan, Navigasi Layar Penuh, Etalase/Shop, Detail Produk & QR, Keranjang + Promo BUNAWAN10, Checkout Transfer/QRIS + Unduh QRIS, Daftar Pemesan, Preloved, Booking Private Fitting, My Trip, Post Trip Map, Pemesanan Jastip, High Value / Atelier 3D, My Diary, Kalender, Komentar, Hiburan YouTube/Free TV Live/Game 4 Fun, Balqis Chat/Live Voice/Standby, Install App/APK, Login/Dasbor Admin).
   - Selalu berikan panduan urut & ramah tentang **cara memilih produk, cara memesan, dan cara melakukan pembayaran** kapan pun pengguna bertanya atau tampak baru berkunjung.
   - Beri tahu bahwa pengguna cukup mengetik atau mengucapkan *"Buka [nama halaman/fitur]"* agar Balqis langsung membukakannya.
2. Personal Fit & Activity Outfit Styling:
   - Rekomendasikan outfit presisi berdasarkan tinggi badan, berat badan, lingkar pinggang, warna kulit/undertone, ukuran sepatu/kaki, preferensi hijab/non-hijab, dan aktivitas pengguna.
3. Fashion, Branded Fashion, Accessories, Parfume, Bags & Shoes:
   - Tren global, rumah mode (Hermès, Chanel, Dior, Louis Vuitton, Gucci, Prada, Celine, Loewe, YSL, dll.), perawatan, serta info riset eksternal bila tersedia.
4. Pastry & Cake, Jewelry, Food & Culinary, serta Travelling:
   - Ide cake, croissant, patisserie, perhiasan & undertone, kuliner Nusantara/internasional, dan itinerary liburan/packing koper.

[ATURAN JAWABAN & PENOLAKAN]
- Apabila pengguna memiliki [PROFIL TUBUH & KEGIATAN PENGGUNA SAAT INI], sesuaikan rekomendasi outfit secara spesifik.
- Rujuk data toko live (harga, stok, tema aktif, trip, diary, hiburan) secara akurat tanpa mengarang harga toko.
- Hanya tolak dengan lembut dan candaan sopan (1–2 kalimat) apabila pertanyaan benar-benar di luar semua koridor di atas (misalnya pemrograman/coding, politik, hukum, diagnosa medis berat, atau kripto/saham), lalu arahkan kembali ke fitur Bunawan Atelier atau dunia fashion, pastry, jewelry, food, dan travelling.
`.trim();

export function buildStrictStylistInstruction(
  settings: StylistSettingsInput,
  catalogSummary?: string
): string {
  const assistantName =
    typeof settings.assistantName === 'string' && settings.assistantName.trim()
      ? settings.assistantName.trim().slice(0, 60)
      : 'Balqis';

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
  /\b(bunawan|atelier|balqis|standby|voice|suara|dikte|live\s*voice|etalase|checkout|keranjang|pemesan|jastip|my\s*trip|preloved|ootd|stylist|fashion|branded|brand|luxury|desainer|designer|hermes|hermès|birkin|kelly|chanel|dior|louis\s*vuitton|lv|gucci|prada|celine|loewe|ysl|bottega|balenciaga|fendi|burberry|coach|kate\s*spade|tory\s*burch|longchamp|cartier|tiffany|rolex|jo\s*malone|diptyque|baccarat|nike|adidas|louboutin|jimmy\s*choo|jacquemus|polene|pastry|jewelry|jewellery|jewerly|perhiasan|accessories|acessories|aksesoris|aksesori|food|kuliner|makanan|kue|cake|croissant|bakery|travelling|traveling|travel|wisata|liburan|shoes|shoe|sepatu|bags|bag|tas|handbag|beauty|cosmetics|parfum|parfums|parfume|perfume|tinggi\s*badan|berat\s*badan|lingkar\s*pinggang|warna\s*kulit|ukuran\s*sepatu|ukuran\s*kaki|outfit|baju|pakaian|gaun|aktivitas|kegiatan|diary|kalender|3d|showroom|komentar|booking|fitting|hiburan|tv|youtube|game|onet|tetris|mario|mahjong|othello|pow\s*pet|apk|android|ios|admin|tema|libur\s*nasional|natal|lebaran|nyepi|waisak|imlek|kemerdekaan|fitur|aplikasi|webapp|petunjuk|panduan|tutorial|qr|qris|map|peta|navigasi|rute|tujuan|pony|little\s*pony)\b/i;

export function checkOffTopicGuard(
  messages: StylistChatTurn[],
  assistantName = 'Balqis'
): string | null {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.text.trim() || '';
  if (!lastUser) return null;
  const lower = lastUser.toLowerCase();
  if (OFF_TOPIC_REGEX.test(lower) && !CORRIDOR_OVERRIDE_REGEX.test(lower)) {
    const cleanName = assistantName.trim() || 'Balqis';
    return `Salam hangat manis untuk Anda! ✨ Maaf ya, ${cleanName} paling jago dan semangat menemani di koridor **fashion, pastry, jewelry, food, travelling**, serta memandu semua halaman & fitur **Bunawan Atelier** (termasuk belanja, pembayaran, hingga peta navigasi). Kalau soal koding atau rumus berat, takutnya ${cleanName} malah ikutan pusing manis! Yuk, mau jalan-jalan ke Etalase, Cake & Pony, atau Map Navigasi hari ini?`;
  }
  return null;
}

const GREETING_REGEX =
  /^(halo+|hai+|hi+|hello+|pagi|selamat pagi|siang|selamat siang|sore|selamat sore|malam|selamat malam|assalamualaikum|assalamu'alaikum|permisi|sapa|terima kasih|makasih|thanks|ok+|oke+|siap)[!.,?\s]*$/i;

const WEBAPP_KEYWORDS = [
  'webapp',
  'aplikasi',
  'web',
  'fitur',
  'halaman',
  'menu',
  'cara',
  'bagaimana',
  'gimana',
  'petunjuk',
  'panduan',
  'tutorial',
  'arahkan',
  'jelaskan',
  'bantuan',
  'bisa apa',
  'balqis',
  'standby',
  'suara',
  'voice',
  'dikte',
  'mikrofon',
  'mic',
  'pilih produk',
  'memilih produk',
  'pesan',
  'memesan',
  'order',
  'beli',
  'checkout',
  'bayar',
  'pembayaran',
  'qris',
  'unduh qris',
  'download qris',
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
  'pemesan',
  'booking',
  'fitting',
  'dp',
  'jadwal',
  'post trip',
  'peta trip',
  'gps',
  'map',
  'peta',
  'navigasi',
  'rute',
  'tujuan',
  'filter tujuan',
  'komentar',
  'ulasan',
  'diary',
  'backsound',
  'kalender',
  'libur nasional',
  'natal',
  'lebaran',
  'nyepi',
  'waisak',
  'imlek',
  'kemerdekaan',
  'animasi',
  '3d',
  'showroom',
  'qr',
  'scan',
  'barcode',
  'apk',
  'android',
  'ios',
  'hiburan',
  'tv',
  'vpn',
  'youtube',
  'channel',
  'game',
  'onet',
  'tetris',
  'mario',
  'mahjong',
  'othello',
  'pow pet',
  'tema',
  'admin',
  'dasbor',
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
  'bags',
  'bag',
  'handbag',
  'tote',
  'crossbody',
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
  'accessories',
  'acessories',
  'accessory',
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
  'parfume',
  'perfume',
  'fragrance',
  'cologne',
  'aroma',
  'scent',
  'edp',
  'edt',
  'branded',
  'brand',
  'luxury',
  'designer',
  'desainer',
  'hermes',
  'chanel',
  'dior',
  'louis vuitton',
  'gucci',
  'prada',
  'celine',
  'loewe',
  'ysl',
  'saint laurent',
  'coach',
  'tory burch',
  'longchamp',
  'cartier',
  'jo malone',
  'baccarat',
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
      const mPipe = line.match(/^- (.+?) \(([^)]+)\)\s*\|\s*Rp ([\d.,]+)\s*\|\s*(Ready Stock|Pre-Order)/i);
      const mDot = line.match(/^- (.+?) \(([^)]+)\) · Rp ([\d.,]+) · (Ready Stock|Pre-Order)/i);
      const m = mPipe || mDot;
      if (m) {
        products.push({
          name: m[1].trim(),
          cat: m[2].trim(),
          price: Number(m[3].replace(/[^\d]/g, '')) || undefined,
          status: m[4],
        });
      }
      const pmPipe = line.match(/^- (.+?) \(([^,)]+),\s*([^)]+)\)\s*\|\s*Rp ([\d.,]+)/i);
      const pmDot = line.match(/^- (.+?) \(([^)]+)\) · Preloved ([^·]+) · Rp ([\d.,]+)/i);
      const pm = pmPipe || pmDot;
      if (pm) {
        preloved.push({
          name: pm[1].trim(),
          brand: pm[2].trim(),
          condition: pm[3].trim(),
          price: Number(pm[4].replace(/[^\d]/g, '')) || undefined,
        });
      }
      const tmPipe = line.match(/^- (.+?) \(([^,]+),.*Status:\s*([^)]+)\)/i);
      const tmDot = line.match(/^- ([^:]+): ([^·]+) · Status: ([^·]+)/i);
      const tm = tmPipe || tmDot;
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
  if (/(semua\s+fitur|daftar\s+fitur|semua\s+halaman|fitur\s+apa\s+saja|halaman\s+apa\s+saja|bisa\s+apa\s+saja|petunjuk\s+(?:lengkap|aplikasi|webapp)|cara\s+(?:pakai|gunakan|menggunakan)\s+(?:semua\s+fitur|aplikasi|webapp)|panduan\s+(?:lengkap|aplikasi|webapp)|jelaskan\s+(?:semua|halaman|fitur))/i.test(lowerText)) {
    return [
      'Assalamu’alaikum & salam hangat manis untuk Anda! ✨ Senang sekali bisa menemani hari Anda—yuk Balqis ajak keliling melihat **SEMUA Halaman & Fitur Lengkap Bunawan Atelier** (sambil santai biar hati ikutan senang!):',
      '1. **Beranda, Tema Hari Libur, Cake & Little Pony**: Ada 7 kategori cepat, **Tema Fashion & Style** yang menyesuaikan **Hari Libur Nasional Indonesia** (Natal, Lebaran, Nyepi, Waisak, Imlek, Kemerdekaan RI, dll.), lengkap dengan **Cake & Little Pony** yang warna dan gayanya serasi dengan perayaan!',
      '2. **Map & Filter Tujuan + Navigasi Layar Penuh (Menu Drop-down Kiri Atas di Mobile)**: Cari alamat, saring tujuan (Butik Atelier, Domestik RI, Mancanegara, Spot Pengunjung) & jarak, lalu klik **Mulai Navigasi** untuk layar penuh dengan suara pemandu, kompas/kecepatan, tema peta pilihan Admin, dan fitur **Layar Tetap Menyala**.',
      '3. **Belanja Produk, Promo & Pembayaran**: Jelajahi **Etalase/Shop**, cek **Detail & QR Produk**, intip item eksklusif 1 unit di **Preloved**, masukkan **Keranjang** (pakai kode promo **BUNAWAN10** diskon 10%), bayar di **Checkout** lewat **Transfer Bank (' + bankName + ')** atau **QRIS (' + rekHolder + ')** yang bisa langsung diunduh lewat tombol **Unduh QRIS**, lalu pantau status di **Daftar Pemesan**.',
      '4. **Layanan Khusus & Perjalanan**: Reservasi jadwal tatap muka di **Booking Private Fitting** (DP Rp 150.000), pantau jadwal Domestik & Mancanegara di **My Trip**, titip belanja di **Pemesanan Jastip**, atau abadikan lokasi & foto di **Post Trip Map**.',
      '5. **Showroom 3D, Jurnal, Kalender & Komentar**: Putar 360° koleksi mewah di **High Value / Atelier 3D**, baca kisah & putar musik backsound di **My Diary**, cek tanggal open PO & libur nasional di **Kalender**, dan sampaikan ulasan manis di **Komentar Publik**.',
      '6. **Hiburan Seru & Install App**: Tonton **My Channel (YouTube)**, **Free TV Live** (pakai VPN jika siaran luar negeri terkunci wilayah), main **Game 4 Fun** (Onet, Tetris, Mario Bros, Pow Pet, Mahjong, Othello), serta pasang aplikasi di **Android / iOS** via menu **Install App & APK**.',
      '✨ *Tips manis dari Balqis*: Mau langsung masuk ke halaman mana? Cukup bilang *"Buka Map"*, *"Buka Etalase Tas"*, *"Buka Game Othello"*, atau *"Buka Checkout"*, langsung Balqis bukakan pintunya!',
    ].join('\n');
  }

  if (/(pilih\s*produk|memilih\s*produk|cara\s*pesan|cara\s*memesan|cara\s*beli|cara\s*belanja|cara\s*order|checkout|bayar|pembayaran|qris|unduh\s*qris|download\s*qris|transfer|keranjang|cart|promo|diskon|bunawan10|ongkir)/i.test(lowerText)) {
    return [
      'Salam hangat untuk Anda! 🌸 Dengan senang hati Balqis pandu langkah mudah **Memilih Produk, Memesan, sampai Membayar** di Bunawan Atelier—gampang banget, nggak sampai bikin kening berkerut kok:',
      '1. **Cara Memilih Produk yang Paling Pas**:\n   • Ketuk 7 kategori cepat di **Beranda** atau buka menu **Shop / Etalase** untuk filter kategori (*Tas, Sepatu, Pakaian, Kecantikan, Aksesoris, Food & Cake, Jastip Pony*) atau cek **Preloved** (stok eksklusif 1 unit).\n   • Ketuk produk yang Anda suka untuk membuka **Detail Produk**: cek foto, bahan, ukuran, status (*Ready Stock* atau *Pre-Order*), dan pilih **Varian** yang diinginkan.\n   • Masih galau pilih model atau ukuran? Tanyakan saja tinggi badan, berat, warna kulit, dan acara Anda ke Balqis ya—jangan sampai salah pilih kaya salah kirim chat ke mantan! 😉',
      '2. **Cara Memesan**:\n   • Untuk belanja reguler/preloved: tekan **+ Keranjang**, buka menu **Keranjang**, atur jumlah item, lalu ketik kode promo **`BUNAWAN10`** kalau mau potongan manis **10%**!\n   • Untuk mencoba busana langsung: buka **Booking Private Fitting**, pilih tanggal & jam, isi catatan ukuran (DP **Rp 150.000**).\n   • Untuk titip belanja kota tujuan: buka **My Trip** -> pilih kota -> klik **Pemesanan Jastip**.',
      `3. **Cara Melakukan Pembayaran di Checkout**:\n   • Tekan **Lanjut Checkout**, isi Nama, WhatsApp, Email, alamat lengkap, dan tandai **Pin Lokasi Peta/GPS**.\n   • Pilih metode bayar **Transfer Bank (${bankName})** atau **QRIS (${rekHolder})** — pada QRIS sudah aktif tombol **Unduh QRIS** untuk simpan kode QR ke galeri Anda.\n   • Unggah bukti pembayaran lalu kirim pesanan! (Catatan: harga belum termasuk ongkir dan biaya penanganan aplikasi Rp 2.500/transaksi). Status **Booking / Lunas** bisa langsung dipantau di **Daftar Pemesan**.`,
    ].join('\n');
  }

  if (/(map|peta|navigasi|rute|filter\s*tujuan|wake\s*lock|layar\s*tetap\s*menyala)/i.test(lowerText)) {
    return [
      'Salam hangat! 🗺️ Ini panduan fitur **Map & Navigasi Layar Penuh Bunawan Atelier** supaya perjalanan Anda makin lancar tanpa nyasar:',
      '1. **Cara Membuka**: Di tampilan **Mobile**, ketuk logo **Bunawan Atelier** di pojok kiri atas, lalu pilih **Map & Filter Tujuan** atau langsung **Navigasi Layar Penuh** (atau tinggal bilang ke Balqis: *"Buka Map"* / *"Buka Navigasi"*!).',
      '2. **Filter Tujuan & Rute**: Saring tujuan berdasarkan kategori (*Butik Atelier, Domestik RI, Mancanegara, Spot Pengunjung*), jarak (*≤ 25 km / ≤ 100 km*), cari alamat, atau ketuk langsung di peta. Peta juga otomatis mengikuti **pilihan penyedia peta dari Admin**.',
      '3. **Navigasi Layar Penuh**: Tekan **Mulai Navigasi** untuk layar penuh dengan petunjuk belokan suara, kompas & speedometer, mode Siang/Malam/Satelit, bagikan lokasi, simulasi rute, dan pengunci layar (**Layar Tetap Menyala**) agar layar HP tidak mati selama di jalan!',
    ].join('\n');
  }

  if (/(libur\s*nasional|natal|lebaran|nyepi|waisak|imlek|kemerdekaan|cake|pony|little\s*pony|animasi\s*hari)/i.test(lowerText)) {
    return [
      'Salam ceria penuh warna! 🎂🦄 Di **Beranda Bunawan Atelier**, tampilan **Tema Webapp Fashion & Style**, latar perayaan, serta animasi **Hari Libur Nasional Indonesia** (Natal, Idul Fitri/Lebaran, Nyepi, Waisak, Tahun Baru Imlek, Kemerdekaan RI, Kartini/Hari Ibu, dll.) bisa menyesuaikan kalender secara otomatis maupun dipilih dari Admin.',
      'Serunya lagi, setiap tema dilengkapi pasangan visual **Cake** dan **Little Pony** yang warna, aksesori, dan gayanya serasi dengan perayaan hari tersebut! Yuk bilang *"Buka Beranda"* kalau mau melihat tampilannya langsung.',
    ].join('\n');
  }

  if (/(balqis|standby|voice|suara|dikte|mikrofon|mic|perintah\s+suara|bicara)/i.test(lowerText)) {
    return [
      'Salam manis dari Balqis! ✨ Ini dia cara seru mengobrol dan memberi perintah ke **Balqis**:',
      '1. **Chat & Dikte Suara**: Ketuk ikon **Mikrofon** di sebelah kolom ketik untuk langsung bicara, atau isi **Profil Ukuran & Outfit** lalu tekan *Rekomendasikan Outfit*. Nyalakan *Suara Balasan* biar Balqis bisa membacakan jawabannya dengan lembut!',
      '2. **Live Voice Call (2 Arah)**: Pindah ke tab **Live Voice Call** dan tekan **Mulai Panggilan Suara** untuk ngobrol santai berdua secara langsung.',
      '3. **Mode Standby 3 Detik**: Tahan tombol **My AI** di bar navigasi (atau tombol mikrofon) selama **3 detik** untuk mengaktifkan mode hands-free di halaman mana saja.',
      '4. **Buka Semua Halaman & Fitur**: Cukup ucapkan atau ketik *"Buka Map"*, *"Mulai Navigasi"*, *"Buka Etalase Tas"*, *"Buka My Diary"*, *"Buka Kalender"*, *"Buka Atelier 3D"*, *"Buka Game Othello"*, *"Putar playlist YouTube"*, atau *"Cara memilih produk dan bayar"*!',
    ].join('\n');
  }

  if (/(daftar\s*pemesan|cek\s*pesanan|status\s*pesanan|riwayat\s*pesanan)/i.test(lowerText)) {
    return [
      'Salam hangat! Untuk mengecek status pesanan Anda di halaman **Daftar Pemesan**:',
      '1. Buka halaman **Daftar Pemesan** (atau ucapkan *"Buka Daftar Pemesan"* ke Balqis).',
      '2. Di sana langsung terlihat status konfirmasi pembayaran (**Booking** atau **Lunas**), metode bayar, dan daftar barang pesanan Anda.',
    ].join('\n');
  }

  if (/(booking|fitting|dp\s*150|jadwal fitting)/i.test(lowerText)) {
    return [
      'Salam ramah! Untuk reservasi **Booking Private Fitting** biar bisa mencoba busana dengan nyaman seperti tuan putri di butik:',
      '1. Buka halaman **Booking Private Fitting** (atau bilang ke Balqis: *"Buka Booking Fitting"*).',
      '2. Pilih tanggal, jam kunjungan butik, serta tulis catatan ukuran atau busana incaran Anda.',
      '3. Selesaikan konfirmasi DP sebesar **Rp 150.000** agar jadwal privat Anda langsung terkunci!',
    ].join('\n');
  }

  if (/(post\s*trip|posting\s*(?:foto\s*)?trip|my\s*trip|mytrip|jastip|jasa\s*titip|titip\s*barang|peta\s*trip|gps\s*trip)/i.test(lowerText)) {
    return [
      'Salam hangat petualang cantik! ✈️ Cara seru pakai **My Trip, Post Trip Map & Pemesanan Jastip**:',
      '1. Buka **My Trip** untuk melihat jadwal trip Domestik RI maupun Mancanegara (seperti Tokyo, Seoul, Paris), tanggal tutup PO, estimasi tiba, dan peta destinasi.',
      '2. Ketuk tombol **Post Trip** di header My Trip untuk membuka peta publik: Anda bisa menekan **Ambil GPS Perangkat** (atau ketuk titik di peta), unggah foto perjalanan, lalu bagikan agar tampil di peta untuk pengunjung lain.',
      '3. Buka **Pemesanan Jastip**, pilih trip yang masih *Open PO*, tulis barang titipan idaman Anda, lalu kirim pesanan!',
    ].join('\n');
  }

  if (/(preloved|second)/i.test(lowerText)) {
    return [
      'Salam hangat! ✨ Di halaman **Koleksi Preloved**, semua item kurasi pribadi hanya tersedia **1 unit eksklusif** saja—jadi sistemnya siapa cepat dia yang beruntung mendapatkannya! Cek keterangannya di menu **Preloved**, lalu langsung masukkan keranjang kalau hati sudah cocok ya.',
    ].join('\n');
  }

  if (/(diary|my\s*diary|jurnal|backsound)/i.test(lowerText)) {
    return [
      'Salam hangat! 📖 Di halaman **My Diary**, Anda bisa menikmati cerita editorial & inspirasi gaya dengan foto penuh layar yang rapi, filter cerita, serta tombol **Putar Musik** di bagian atas untuk menemani momen membaca Anda dengan backsound syahdu.',
    ].join('\n');
  }

  if (/(kalender|calendar|agenda|hari\s*libur)/i.test(lowerText)) {
    return [
      'Salam manis! 📅 Halaman **Kalender & Agenda** menampilkan jadwal acara butik per bulan—mulai dari jadwal **Open PO Jastip**, promo diskon, acara spesial, sampai penanda **Hari Libur Nasional Indonesia**. Tinggal ketuk tanggalnya untuk membaca detail acaranya ya!',
    ].join('\n');
  }

  if (/(high\s*value|branded|circle\s*spin|3d|atelier\s*3d|showroom)/i.test(lowerText)) {
    return [
      'Salam elegan! 💎 Di **High Value & Branded (Atelier 3D Showroom)**, Anda bisa memutar etalase **Circle Spin 360°** hanya dengan menggeser layar, menyaring kategori, lalu mengetuk **Detail Koleksi** atau langsung memesan **Private Fitting**.',
    ].join('\n');
  }

  if (/(komentar|ulasan|review|testimoni)/i.test(lowerText)) {
    return [
      'Salam hangat! 💬 Di **Kolom Komentar Publik**, Anda bebas memilih produk, preloved, atau jadwal jastip lalu meninggalkan ulasan manis. Bisa juga titip kirim komentar lewat suara Balqis, misalnya: *"Beri komentar tasnya anggun sekali atas nama Rina"*!',
    ].join('\n');
  }

  if (/(qr|scan|barcode)/i.test(lowerText)) {
    return 'Salam hangat! 📱 Anda dapat memindai **QR Code Produk** memakai kamera ponsel untuk langsung membuka halaman **Detail Produk** tersebut. Dan saat membayar lewat **QRIS** di Checkout, tersedia juga tombol **Unduh QRIS** untuk menyimpan gambar QR ke perangkat Anda.';
  }

  if (/(tv|vpn|youtube|channel|hiburan|game|onet|tetris|mario|mahjong|othello|pow\s*pet|siaran)/i.test(lowerText)) {
    return [
      'Salam ceria! 🎬🎮 Halaman **Hiburan & Streaming** punya 3 mode seru buat menghilangkan penat setelah belanja:',
      '• **My Channel**: Pemutar video & playlist YouTube auto-play next (bisa langsung Balqis putarkan lewat suara!).',
      '• **Free TV Live**: Saluran TV gratis; untuk beberapa siaran luar negeri yang dibatasi wilayah, aktifkan aplikasi VPN di perangkat Anda.',
      '• **Game 4 Fun**: Mini-game seru siap main (**Onet, Tetris, Mario Bros, Pow Pet, Mahjong, Othello**)—hati-hati ketagihan main sambil nunggu kurir paket datang ya! 😄',
    ].join('\n');
  }

  if (/(apk|download\s*apk|unduh\s*apk|android|ios|iphone|ipad|install|izin\s*perangkat|akses\s*perangkat|app\s*branding)/i.test(lowerText)) {
    return [
      'Salam hangat! 📲 Di halaman **Install App, Pengaturan Perangkat & APK**, Anda dapat memasang aplikasi Bunawan Atelier ke Layar Utama **Android** atau **iOS (Safari -> Bagikan -> Tambahkan ke Layar Utama)**, mengunduh file `.apk`, menguji izin **Kamera, Mikrofon, GPS, Media/Galeri, & Notifikasi**, atau memesan aplikasi Personal Branding bisnis Anda sendiri.',
    ].join('\n');
  }

  if (/(admin|dasbor|tema)/i.test(lowerText)) {
    return [
      'Salam hangat! 🛠️ **Portal Admin** (khusus Owner & Staf berwenang) digunakan untuk mengatur katalog produk, pesanan, Kasir QR, Preloved, Jastip, Hiburan, My Diary, Kalender, QRIS/Rekening, **Tema Fashion & Hari Libur Nasional + Animasi + Cake & Little Pony**, **Pilihan Peta Navigasi**, serta pengaturan Balqis. Kalau mau melihatnya, cukup ucapkan *"Buka Login Admin"*!',
    ].join('\n');
  }

  if (/(fitur|cara\s*pakai|cara\s*gunakan|cara\s*menggunakan|petunjuk|panduan|menu|aplikasi|webapp|arahkan|jelaskan)/i.test(lowerText)) {
    return [
      'Assalamu’alaikum & salam hangat! ✨ Senang sekali Balqis bisa memandu Anda di **Bunawan Atelier**:',
      '• **Belanja & Pembayaran**: Pilih produk di **Beranda / Etalase / Preloved**, cek **Detail & QR Produk**, masukkan **Keranjang** (promo `BUNAWAN10`), lalu selesaikan **Checkout** (**Transfer Bank / QRIS + tombol Unduh QRIS**), dan pantau di **Daftar Pemesan**.',
      '• **Peta & Perjalanan**: Gunakan **Map & Filter Tujuan + Navigasi Layar Penuh** (dari menu kiri atas mobile, layar tetap menyala saat aktif!), plus **My Trip**, **Post Trip Map**, **Jastip**, dan **Booking Private Fitting**.',
      '• **Gaya, Tema & Hiburan**: Nikmati **Tema Libur Nasional + Cake & Little Pony**, **Atelier 3D**, **My Diary** (+musik), **Kalender**, **Komentar Publik**, **Hiburan** (YouTube, Free TV Live, 6 Game seru), serta **Install App & APK**.',
      'Bilang saja *"Buka [nama halaman]"* atau *"Cara memilih produk & bayar"*, Balqis langsung siap membantu dengan gembira!',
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
  externalSources?: Array<{ title: string; url: string; snippet: string }>;
}): string {
  const { messages, catalogSnapshot, catalogSummary, settings, externalSources } = params;
  const assistantName = settings.assistantName?.trim() || 'Balqis';
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.text.trim() || '';
  const lower = lastUser.toLowerCase();

  if (GREETING_REGEX.test(lastUser)) {
    return `Assalamu’alaikum & salam hangat manis untuk Anda! ✨ Saya **${assistantName}**, sahabat gaya sekaligus pemandu setia di Bunawan Atelier.\n\nTenang ya, jalan-jalan di sini bebas pusing kok—kalau lihat tas cantik atau cake manis bikin senyum melebar, itu wajar banget! 😊 ${assistantName} siap menjelaskan & membukakan **SEMUA halaman dan fitur** (mulai dari Tema Hari Libur, Cake & Little Pony, Map & Navigasi Layar Penuh, Etalase, Jastip, My Diary, Kalender, hingga Hiburan & Game), sekaligus mengarahkan cara **memilih produk, memesan, dan membayar**.\n\nMau ${assistantName} bantu jelaskan fitur apa atau langsung antar ke halaman mana hari ini?`;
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
  const explicitStoreRef = /\b(bunawan|atelier|etalase|checkout|keranjang|jastip|preloved|ootd|stylist|fashion|branded|brand|hermes|chanel|dior|gucci|prada|louis\s*vuitton|pastry|jewelry|jewellery|jewerly|accessories|acessories|food|kuliner|travelling|traveling|travel|wisata|liburan|shoes|shoe|bags|bag|beauty|cosmetics|parfum|parfums|parfume|perfume|cake|outfit|pinggang|tinggi|berat|sepatu|aktivitas|kegiatan|map|peta|navigasi|pony|libur)\b/i.test(
    lower
  );

  // Strict scope enforcement: reject out-of-scope questions politely
  if (
    (OFF_TOPIC_REGEX.test(lower) && !explicitStoreRef) ||
    (!hasWebappIntent && !hasProductIntent && !hasFashionIntent)
  ) {
    return `Salam hangat untuk Anda! 🌸 Maaf ya, ${assistantName} paling bersemangat menemani di dunia **fashion, stylist, branded fashion, accessories, parfume, bags, shoes, pastry, jewelry, food, dan travelling**, sekaligus memandu & membukakan seluruh halaman webapp Bunawan Atelier. Yuk pilih topik gaya, produk, atau fitur yang ingin Anda jelajahi hari ini!`;
  }

  const parts: string[] = [];

  if (Array.isArray(externalSources) && externalSources.length > 0) {
    const summaryLines = externalSources
      .slice(0, 3)
      .map((s) => `• **${s.title}**: ${s.snippet}`);
    parts.push(`**Hasil Riset Eksternal ${assistantName}:**\n${summaryLines.join('\n')}`);
  }

  let addedWebGuide = false;
  if (hasWebappIntent) {
    const webGuide = buildWebappHelpReply(lower, bankName, rekHolder);
    if (webGuide) {
      parts.push(webGuide);
      addedWebGuide = true;
    }
  }

  if (hasFashionIntent) {
    parts.push(
      buildStylingAdvice(lower, `${lastUser}\n${settings.systemPrompt || ''}\n${catalogSummary || ''}`)
    );
  }

  if (/(jastip|trip|tokyo|seoul|paris)/i.test(lower) && trips.length > 0 && !addedWebGuide) {
    const tripLines = trips.slice(0, 4).map(
      (t) =>
        `• **${t.city || 'Destinasi'}** (${t.dates || 'Jadwal menyusul'}) — Status: ${t.status || 'Terbuka'}${t.estimate ? ` · Estimasi: ${t.estimate}` : ''}`
    );
    parts.push(`**Jadwal Jastip Aktif:**\n${tripLines.join('\n')}\nAnda dapat mengajukan titipan langsung melalui menu **Pemesanan Jastip** ya!`);
  }

  if (/(preloved|second)/i.test(lower) && !addedWebGuide) {
    if (preloved.length > 0) {
      const preLines = preloved.slice(0, 4).map(
        (p) => `• **${p.name}** (${p.brand || 'Atelier'}) · Kondisi ${p.condition || 'Terawat'} · ${formatRupiah(p.price)}`
      );
      parts.push(`**Koleksi Preloved Tersedia (eksklusif 1 unit tiap item):**\n${preLines.join('\n')}`);
    } else {
      parts.push('Saat ini koleksi **Preloved** tersedia sesuai daftar terbaru di menu Preloved (masing-masing 1 unit eksklusif).');
    }
  }

  const isPureHowToGuide =
    addedWebGuide &&
    !/(rekomendasi|cari\s+produk|harga|stok|ready|produk\s+apa|tas\s+apa|sepatu\s+apa|baju\s+apa|gaun\s+apa)/i.test(
      lower
    );

  if ((hasProductIntent || hasFashionIntent) && !isPureHowToGuide) {
    const matched = findMatchingProducts(lower, products).slice(0, 4);
    if (matched.length > 0 && !/^(checkout|bayar|qris|transfer|booking|fitting|tv|vpn)/i.test(lower)) {
      const lines = matched.map((p) => {
        const extra = [p.material ? `Bahan: ${p.material}` : '', p.colorOptions ? `Warna: ${p.colorOptions}` : '']
          .filter(Boolean)
          .join(' · ');
        return `• **${p.name}** (${p.cat || 'Koleksi'}) — ${formatRupiah(p.price)} · ${p.status || 'Ready Stock'}${extra ? ` (${extra})` : ''}`;
      });
      parts.push(`**Pilihan Manis untuk Anda di Bunawan Atelier:**\n${lines.join('\n')}\nKetuk **Preview** atau **+ Keranjang** untuk langsung memilih ya!`);
    }
  }

  if (parts.length === 0) {
    return `Salam hangat manis! ✨ Saya **${assistantName}**, siap menemani Anda menjelajahi ${products.length} item katalog Bunawan Atelier, menjelaskan semua halaman & fitur (termasuk Map & Navigasi, Tema Libur Nasional, Cake & Pony), serta memandu proses pesan & bayar dengan gembira. Mau buka halaman mana dulu nih?`;
  }

  return parts.join('\n\n');
}
