export interface SalesChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export type UnifiedProductSource = 'etalase' | 'preloved' | 'mitra' | 'jastip';

export interface UnifiedBunawanItem {
  source: UnifiedProductSource;
  id: string;
  numericId?: number;
  sku?: string;
  name: string;
  brandOrVendor: string;
  catId?: string;
  catLabel: string;
  sub?: string;
  price: number;
  availability: 'ready' | 'preorder' | 'preloved' | 'jastip';
  stock?: number;
  unit?: string;
  variants: string[];
  desc: string;
  material?: string;
  dimensions?: string;
  careNote?: string;
  editionLabel?: string;
  condition?: string;
  rating?: string;
  reviews?: number;
  branchAvailability?: string[];
  dates?: string;
  closePo?: string;
  eta?: string;
  showcase?: boolean;
  spotlight?: boolean;
  searchHaystack: string;
}

export interface SalesDiscoveryCriteria {
  rawCombinedText: string;
  lastUserText: string;
  isSalesOrProductConversation: boolean;
  categories: string[];
  occasions: string[];
  styleMoods: string[];
  colorsAndMaterials: string[];
  sizeHints: string[];
  minBudget?: number;
  maxBudget?: number;
  availabilityPref: 'ready' | 'preorder' | 'preloved' | 'jastip' | 'any';
  wantsCheapest: boolean;
  wantsLuxuryOrBest: boolean;
  wantsNewest: boolean;
  queryTokens: string[];
  missingSurveyHints: string[];
}

export interface ScoredBunawanItem {
  item: UnifiedBunawanItem;
  score: number;
  matchReasons: string[];
}

const STOPWORDS = new Set([
  'yang', 'dan', 'atau', 'untuk', 'buat', 'dengan', 'sama', 'dari', 'pada', 'bisa',
  'cara', 'apa', 'saja', 'ada', 'cari', 'carikan', 'tolong', 'dong', 'nih', 'ya', 'yah',
  'kak', 'aku', 'saya', 'kamu', 'balqis', 'balkis', 'mau', 'ingin', 'butuh', 'lagi',
  'nih', 'sih', 'gak', 'nggak', 'tidak', 'bukan', 'juga', 'tapi', 'kalau', 'kalo',
  'bila', 'misal', 'seperti', 'kayak', 'cocok', 'rekomendasi', 'rekomendasikan',
  'sarankan', 'saran', 'pilihan', 'pilih', 'tawarkan', 'tawaran', 'produk', 'barang',
  'item', 'koleksi', 'jual', 'beli', 'belanja', 'harga', 'berapa', 'budget', 'bajet',
  'dana', 'kisaran', 'sekitar', 'dibawah', 'diatas', 'under', 'over', 'ready', 'stock',
  'stok', 'preorder', 'order', 'pesan', 'detail', 'detil', 'spek', 'info', 'tanya',
  'bantu', 'punya', 'kira', 'banget', 'bgt', 'sedikit', 'banyak', 'semua', 'lain',
  'lainnya', 'terbaik', 'bagus', 'keren', 'cakep', 'cantik', 'elegan', 'santai',
  'ngobrol', 'lihat', 'tunjukin', 'tampilkan', 'buka', 'bunawan', 'atelier', 'toko',
  'butik', 'etalase', 'katalog', 'ini', 'itu', 'situ', 'sana', 'tadi', 'sekarang',
  'nanti', 'hari', 'bulan', 'tahun', 'minggu', 'pake', 'pakai', 'dipakai', 'warna',
  'ukuran', 'size', 'model', 'jenis', 'tipe', 'gaya', 'acara',
]);

const CATEGORY_PATTERNS: Array<{ catId: string; label: string; rx: RegExp }> = [
  { catId: 'tas', label: 'Tas', rx: /\b(tas|handbag|clutch|sling\s*bag|tote|shoulder\s*bag|crossbody|dompet|wallet|pouch|bag|bags)\b/i },
  { catId: 'sepatu', label: 'Sepatu', rx: /\b(sepatu|shoes|shoe|heels|high\s*heels|sandal|loafers|sneakers|boots|pump|flat\s*shoes|mules|wedges)\b/i },
  { catId: 'pakaian', label: 'Pakaian', rx: /\b(pakaian|baju|gaun|dress|gown|blazer|blus|blouse|atasan|busana|outfit|ootd|kemeja|rok|celana|cardigan|kebaya|tunik|gamis|coat|jaket|outer|setelan)\b/i },
  { catId: 'kecantikan', label: 'Kecantikan', rx: /\b(kecantikan|beauty|kosmetik|cosmetic|cosmetics|makeup|lipstik|lipstick|blush|cushion|skincare|serum|moisturizer|parfum|parfums|parfume|perfume|edp|edt|fragrance|wangi|wewangian)\b/i },
  { catId: 'aksesori-kepala', label: 'Aksesoris Lainnya', rx: /\b(aksesori|aksesoris|accessories|acessories|topi|hat|bros|brooch|scarf|syal|kalung|necklace|anting|earring|cincin|ring|gelang|bracelet|mutiara|pearl|tiara|bando|jepit|jewelry|jewellery|jewerly|perhiasan|jam\s*tangan|kacamata|sunglasses)\b/i },
  { catId: 'food-cake', label: 'Food & Cake', rx: /\b(food|cake|cakes|kue|pastry|croissant|bakery|dessert|hampers|cookies|roti|coklat|cokelat|bolu|tart|macaron|snack|makanan|minuman|kuliner|kopi|teh|sambal|keripik)\b/i },
  { catId: 'jastip-pony', label: 'Jastip Pony', rx: /\b(pony|little\s*pony|my\s*little\s*pony|plushie|figur|boneka|koleksi\s*pony)\b/i },
  { catId: 'preloved', label: 'Preloved', rx: /\b(preloved|pre-?loved|second|bekas\s+ori|kurasi\s+pribadi|satu\s+unit)\b/i },
  { catId: 'mitra', label: 'Mitra Vendor', rx: /\b(mitra|vendor|partner|titip\s*jual|brand\s*lokal)\b/i },
  { catId: 'jastip', label: 'Jastip Trip', rx: /\b(jastip|titip|po\s+luar|tokyo|seoul|paris|singapura|singapore|bangkok|jepang|korea|eropa|london|milan|dubai)\b/i },
];

const OCCASION_PATTERNS: Array<{ label: string; rx: RegExp }> = [
  { label: 'Pesta / Kondangan / Gala', rx: /\b(pesta|kondangan|nikahan|wedding|resepsi|gala|lamaran|wisuda|dinner|makan\s+malam|formal|party|cocktail|red\s*carpet|lebaran|natal|imlek|idul\s*fitri)\b/i },
  { label: 'Kantor / Kerja / Meeting', rx: /\b(kantor|kerja|office|meeting|rapat|bisnis|klien|presentasi|interview|kuliah|semi\s*formal|karir)\b/i },
  { label: 'Santai / Hangout / Weekend', rx: /\b(santai|casual|hangout|nongkrong|ngopi|cafe|kafe|mall|jalan|bioskop|weekend|brunch)\b/i },
  { label: 'Traveling / Liburan', rx: /\b(travel|travelling|traveling|liburan|wisata|jalan-jalan|staycation|pantai|airport|bandara|healing)\b/i },
  { label: 'Hadiah / Kado / Hampers', rx: /\b(kado|hadiah|gift|hampers|bingkisan|ulang\s*tahun|ultah|anniversary|parcel|souvenir|kejutan|untuk\s+istri|untuk\s+ibu|untuk\s+pacar|untuk\s+teman)\b/i },
  { label: 'Pemakaian Harian (Daily)', rx: /\b(harian|daily|sehari-?hari|tiap\s*hari|rutin|awet|praktis)\b/i },
];

const STYLE_MOOD_PATTERNS: Array<{ label: string; rx: RegExp }> = [
  { label: 'Elegan & Mewah', rx: /\b(elegan|elegant|mewah|luxury|glamor|glamour|classy|mahal|premium|berkelas|anggun|old\s*money)\b/i },
  { label: 'Minimalis & Simpel', rx: /\b(minimalis|simpel|simple|polos|clean|sleek|modern|rapi|tidak\s+ramai|netral)\b/i },
  { label: 'Manis & Feminin', rx: /\b(manis|feminin|feminine|lucu|gemes|cute|pastel|romantis|soft|girly|sakura|blush)\b/i },
  { label: 'Klasik & Timeless', rx: /\b(klasik|classic|timeless|vintage|abadi|awet\s+tren)\b/i },
  { label: 'Modest / Hijab Friendly', rx: /\b(modest|hijab|muslimah|syari|syar'i|tertutup|lengan\s+panjang)\b/i },
];

const COLOR_MATERIAL_KEYWORDS = [
  'hitam', 'black', 'putih', 'white', 'ivory', 'cream', 'krem', 'champagne', 'beige', 'nude',
  'pink', 'blush', 'rose', 'merah', 'red', 'maroon', 'burgundy', 'navy', 'biru', 'blue',
  'hijau', 'green', 'emerald', 'sage', 'olive', 'gold', 'emas', 'silver', 'perak', 'coklat',
  'cokelat', 'brown', 'caramel', 'tan', 'taupe', 'abu', 'grey', 'gray', 'ungu', 'lilac',
  'lavender', 'kuning', 'yellow', 'orange', 'oranye', 'pastel', 'floral', 'bunga',
  'kulit', 'leather', 'lambskin', 'calfskin', 'caviar', 'suede', 'sutra', 'silk', 'satin',
  'organza', 'brokat', 'lace', 'renda', 'beludru', 'velvet', 'katun', 'cotton', 'linen',
  'wool', 'wol', 'tweed', 'kanvas', 'canvas', 'denim', 'mutiara', 'pearl', 'kristal',
  'crystal', 'stainless', 'emas', 'rhodium', 'vanilla', 'cokelat', 'matcha', 'keju', 'butter',
];

const SALES_INTENT_REGEX =
  /\b(produk|etalase|katalog|jual|beli|belanja|rekomendasi|rekomendasikan|sarankan|saran|cocok|pilihan|cari|carikan|tawarkan|tas|sepatu|baju|gaun|dress|blazer|parfum|kosmetik|skincare|aksesoris|aksesori|perhiasan|kalung|anting|cincin|gelang|kue|cake|pastry|hampers|pony|preloved|mitra|vendor|jastip|harga|budget|bajet|stok|ready|pre-?order|bahan|material|ukuran|size|varian|warna|kado|hadiah|kondangan|pesta|kantor|kerja|harian|review|ulasan|rating|promo|diskon|bunawan10|keranjang|checkout)\b/i;

function formatRpSimple(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

function normalizeMoneyValue(rawNum: string, unit: string): number {
  const cleaned = rawNum.replace(/\./g, '').replace(',', '.');
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const u = unit.toLowerCase();
  if (u === 'jt' || u === 'juta') return Math.round(num * 1_000_000);
  if (u === 'rb' || u === 'ribu' || u === 'k') return Math.round(num * 1_000);
  return num < 10_000 ? Math.round(num * 1_000) : Math.round(num);
}

function extractBudgetRange(text: string): { minBudget?: number; maxBudget?: number } {
  const rangeMatch = text.match(
    /(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)?\s*(?:-|–|s\/?d|sampai|hingga|ke)\s*(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)/i
  );
  if (rangeMatch) {
    const unit2 = rangeMatch[4];
    const unit1 = rangeMatch[2] || unit2;
    const min = normalizeMoneyValue(rangeMatch[1], unit1);
    const max = normalizeMoneyValue(rangeMatch[3], unit2);
    if (min > 0 && max >= min) return { minBudget: min, maxBudget: max };
  }

  const maxMatch = text.match(
    /(?:di\s*bawah|dibawah|under|maks(?:imal)?|max|kurang\s+dari|nggak\s+lebih\s+dari|tidak\s+lebih\s+dari|paling\s+mahal|budget|bajet|dana|mentok)\s*(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)/i
  );
  if (maxMatch) {
    const val = normalizeMoneyValue(maxMatch[1], maxMatch[2]);
    if (val > 0) return { maxBudget: val };
  }

  const aroundMatch = text.match(
    /(?:sekitar|kisaran|kira-?kira|budget|bajet|range)\s*(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)/i
  );
  if (aroundMatch) {
    const val = normalizeMoneyValue(aroundMatch[1], aroundMatch[2]);
    if (val > 0) return { minBudget: Math.round(val * 0.65), maxBudget: Math.round(val * 1.3) };
  }

  const minMatch = text.match(
    /(?:di\s*atas|diatas|minimal|min|mulai\s+dari|lebih\s+dari)\s*(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)/i
  );
  if (minMatch) {
    const val = normalizeMoneyValue(minMatch[1], minMatch[2]);
    if (val > 0) return { minBudget: val };
  }

  const plainRp = text.match(/rp\.?\s*(\d{1,3}(?:\.\d{3})+)/i);
  if (plainRp) {
    const val = Number(plainRp[1].replace(/\./g, ''));
    if (Number.isFinite(val) && val > 0) {
      return { minBudget: Math.round(val * 0.6), maxBudget: Math.round(val * 1.35) };
    }
  }

  return {};
}

export function parseSalesCriteriaFromConversation(
  messages: SalesChatTurn[]
): SalesDiscoveryCriteria {
  const userMessages = messages.filter((m) => m.role === 'user').slice(-6);
  const lastUserText = userMessages[userMessages.length - 1]?.text.trim() || '';
  const rawCombinedText = userMessages.map((m) => m.text).join(' \n ');
  const combinedLower = rawCombinedText.toLowerCase();
  const lastLower = lastUserText.toLowerCase();

  const categories = CATEGORY_PATTERNS.filter((p) => p.rx.test(combinedLower)).map((p) => p.catId);
  const occasions = OCCASION_PATTERNS.filter((p) => p.rx.test(combinedLower)).map((p) => p.label);
  const styleMoods = STYLE_MOOD_PATTERNS.filter((p) => p.rx.test(combinedLower)).map((p) => p.label);

  const colorsAndMaterials: string[] = [];
  for (const kw of COLOR_MATERIAL_KEYWORDS) {
    const rx = new RegExp(`\\b${kw}\\b`, 'i');
    if (rx.test(combinedLower) && !colorsAndMaterials.includes(kw)) {
      colorsAndMaterials.push(kw);
    }
  }

  const sizeHints: string[] = [];
  const sizeMatches = combinedLower.match(/\b(xxs|xs|xxl|xl|mini|micro|kecil|medium|sedang|besar|large|jumbo|3[5-9]|4[0-4])\b/g);
  if (sizeMatches) {
    for (const s of sizeMatches) {
      if (!sizeHints.includes(s.toUpperCase())) sizeHints.push(s.toUpperCase());
    }
  }
  const singleLetterSize = combinedLower.match(/\b(?:ukuran|size)\s*([sml])\b/i);
  if (singleLetterSize) {
    const s = singleLetterSize[1].toUpperCase();
    if (!sizeHints.includes(s)) sizeHints.push(s);
  }

  const { minBudget, maxBudget } = extractBudgetRange(lastLower);
  const fallbackBudget =
    minBudget === undefined && maxBudget === undefined
      ? extractBudgetRange(combinedLower)
      : { minBudget, maxBudget };

  let availabilityPref: SalesDiscoveryCriteria['availabilityPref'] = 'any';
  if (/\b(ready\s*stock|yang\s+ready|langsung\s+kirim|bisa\s+langsung|butuh\s+cepat|besok|sekarang)\b/i.test(combinedLower)) {
    availabilityPref = 'ready';
  } else if (/\b(pre-?order|bisa\s+po|mau\s+po)\b/i.test(combinedLower)) {
    availabilityPref = 'preorder';
  } else if (/\b(preloved|second|bekas\s+ori)\b/i.test(combinedLower)) {
    availabilityPref = 'preloved';
  } else if (/\b(jastip|titip\s+beli)\b/i.test(combinedLower)) {
    availabilityPref = 'jastip';
  }

  const wantsCheapest = /\b(murah|termurah|hemat|terjangkau|ekonomis|ramah\s+kantong|miring)\b/i.test(combinedLower);
  const wantsLuxuryOrBest = /\b(mewah|premium|terbaik|best\s*seller|favorit|eksklusif|limited|high\s*value|branded)\b/i.test(combinedLower);
  const wantsNewest = /\b(terbaru|baru|latest|new\s+arrival)\b/i.test(combinedLower);

  const queryTokens = combinedLower
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
  const uniqueTokens = Array.from(new Set(queryTokens)).slice(0, 16);

  const isSalesOrProductConversation =
    SALES_INTENT_REGEX.test(lastLower) ||
    (categories.length > 0 && SALES_INTENT_REGEX.test(combinedLower));

  const missingSurveyHints: string[] = [];
  if (categories.length === 0) {
    missingSurveyHints.push('jenis produk yang sedang dicari (mis. tas, pakaian, sepatu, kecantikan, aksesoris, kue, atau titip jastip)');
  }
  if (occasions.length === 0) {
    missingSurveyHints.push('momen atau acara pemakaiannya (santai, kerja/kantor, pesta/kondangan, traveling, atau untuk kado)');
  }
  if (fallbackBudget.maxBudget === undefined && fallbackBudget.minBudget === undefined && !wantsCheapest && !wantsLuxuryOrBest) {
    missingSurveyHints.push('kisaran budget yang nyaman');
  }
  if (colorsAndMaterials.length === 0 && styleMoods.length === 0) {
    missingSurveyHints.push('preferensi warna, bahan, atau nuansa gaya (minimalis, manis, klasik, atau mewah)');
  }
  if (
    availabilityPref === 'any' &&
    categories.some((c) => ['tas', 'sepatu', 'pakaian', 'aksesori-kepala', 'kecantikan', 'food-cake'].includes(c))
  ) {
    missingSurveyHints.push('lebih butuh Ready Stock cepat kirim atau tidak masalah Pre-Order / Preloved');
  }

  return {
    rawCombinedText,
    lastUserText,
    isSalesOrProductConversation,
    categories,
    occasions,
    styleMoods,
    colorsAndMaterials,
    sizeHints,
    minBudget: fallbackBudget.minBudget,
    maxBudget: fallbackBudget.maxBudget,
    availabilityPref,
    wantsCheapest,
    wantsLuxuryOrBest,
    wantsNewest,
    queryTokens: uniqueTokens,
    missingSurveyHints: missingSurveyHints.slice(0, 3),
  };
}

export function buildUnifiedCatalogFromSnapshots(
  publicCatalog: Record<string, unknown> | null,
  rawMitraProducts?: Array<Record<string, unknown>> | null
): UnifiedBunawanItem[] {
  const items: UnifiedBunawanItem[] = [];

  const rawBranches = Array.isArray(publicCatalog?.branches)
    ? (publicCatalog!.branches as Array<Record<string, unknown>>)
    : [];
  const branchNameById = new Map<string, string>();
  for (const br of rawBranches) {
    if (br && typeof br.id === 'string' && typeof br.name === 'string' && br.active !== false) {
      branchNameById.set(br.id, br.city ? `${br.name} (${String(br.city)})` : br.name);
    }
  }

  // 1. Etalase Products
  const rawProducts = Array.isArray(publicCatalog?.products)
    ? (publicCatalog!.products as Array<Record<string, unknown>>)
    : [];
  for (const p of rawProducts) {
    if (!p || p.active === false || p.published === false) continue;
    const name = String(p.name || '').trim();
    if (!name) continue;
    const numId = typeof p.id === 'number' ? p.id : Number(p.id);
    const price = Number(p.price) || 0;
    const variants = Array.isArray(p.variants)
      ? p.variants.map((v) => String(v).trim()).filter(Boolean)
      : [];
    const branchAvailability: string[] = [];
    if (p.branchStocks && typeof p.branchStocks === 'object') {
      for (const [bId, qtyRaw] of Object.entries(p.branchStocks as Record<string, unknown>)) {
        const q = Number(qtyRaw) || 0;
        if (q > 0) {
          const bLabel = branchNameById.get(bId) || bId;
          branchAvailability.push(`${bLabel}: ${q}`);
        }
      }
    }
    const availability: 'ready' | 'preorder' =
      p.availability === 'preorder' || /pre-?order/i.test(String(p.status || ''))
        ? 'preorder'
        : 'ready';
    const catId = typeof p.catId === 'string' ? p.catId : undefined;
    const catLabel = String(p.catLabel || p.cat || 'Koleksi Butik').trim();
    const sub = typeof p.sub === 'string' ? p.sub.trim() : '';
    const desc = String(p.desc || '').trim();
    const material = typeof p.material === 'string' ? p.material.trim() : undefined;
    const dimensions = typeof p.dimensions === 'string' ? p.dimensions.trim() : undefined;
    const careNote = typeof p.careNote === 'string' ? p.careNote.trim() : undefined;
    const editionLabel = typeof p.editionLabel === 'string' ? p.editionLabel.trim() : undefined;
    const sku = typeof p.sku === 'string' ? p.sku.trim() : undefined;

    items.push({
      source: 'etalase',
      id: `etalase-${Number.isFinite(numId) ? numId : name}`,
      numericId: Number.isFinite(numId) ? numId : undefined,
      sku,
      name,
      brandOrVendor: 'Bunawan Atelier',
      catId,
      catLabel,
      sub,
      price,
      availability,
      stock: typeof p.stock === 'number' ? p.stock : undefined,
      variants,
      desc,
      material,
      dimensions,
      careNote,
      editionLabel,
      rating: typeof p.rating === 'string' ? p.rating : undefined,
      reviews: typeof p.reviews === 'number' ? p.reviews : undefined,
      branchAvailability,
      showcase: Boolean(p.showcase),
      spotlight: Boolean(p.spotlight),
      searchHaystack: [
        name, sku, catLabel, sub, desc, material, dimensions, careNote, editionLabel, variants.join(' '),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase(),
    });
  }

  // 2. Preloved Items (unsold only)
  const rawPreloved = Array.isArray(publicCatalog?.preloved)
    ? (publicCatalog!.preloved as Array<Record<string, unknown>>)
    : [];
  for (const p of rawPreloved) {
    if (!p || p.sold === true || p.published === false) continue;
    const name = String(p.name || '').trim();
    if (!name) continue;
    const numId = typeof p.id === 'number' ? p.id : Number(p.id);
    const cat = String(p.cat || p.brand || 'Preloved').trim();
    const cond = String(p.cond || p.condition || 'Terawat').trim();
    const price = Number(p.price) || 0;
    const catLower = cat.toLowerCase();
    const mappedCatId = catLower.includes('tas')
      ? 'tas'
      : catLower.includes('sepatu')
        ? 'sepatu'
        : catLower.includes('pakaian')
          ? 'pakaian'
          : 'aksesori-kepala';

    items.push({
      source: 'preloved',
      id: `preloved-${Number.isFinite(numId) ? numId : name}`,
      numericId: Number.isFinite(numId) ? numId : undefined,
      name,
      brandOrVendor: 'Kurasi Preloved Bunawan Atelier',
      catId: mappedCatId,
      catLabel: `Preloved · ${cat}`,
      price,
      availability: 'preloved',
      stock: 1,
      variants: [cond],
      condition: cond,
      desc: `Koleksi preloved kurasi pribadi (eksklusif 1 unit). Kondisi: ${cond}.`,
      showcase: Boolean(p.showcase),
      searchHaystack: [name, 'preloved', cat, cond, 'kurasi', 'second'].join(' ').toLowerCase(),
    });
  }

  // 3. Active Mitra Vendor Products — PUBLIC FIELDS ONLY (NEVER expose costPrice / margin!)
  if (Array.isArray(rawMitraProducts)) {
    for (const mp of rawMitraProducts) {
      if (!mp || mp.active === false) continue;
      const name = String(mp.name || '').trim();
      if (!name) continue;
      const sellPrice = Number(mp.sellPrice) || 0;
      const vendorName = String(mp.mitraName || 'Mitra Bunawan').trim();
      const category = String(mp.category || 'Produk Mitra').trim();
      const desc = String(mp.description || '').trim();
      const sku = typeof mp.sku === 'string' ? mp.sku.trim() : undefined;
      const unit = typeof mp.unit === 'string' ? mp.unit.trim() : 'pcs';
      const stock = typeof mp.stock === 'number' ? mp.stock : undefined;

      items.push({
        source: 'mitra',
        id: `mitra-${String(mp.id || name)}`,
        sku,
        name,
        brandOrVendor: `Mitra: ${vendorName}`,
        catLabel: `Mitra · ${category}`,
        price: sellPrice,
        availability: stock !== undefined && stock > 0 ? 'ready' : 'preorder',
        stock,
        unit,
        variants: [],
        desc,
        searchHaystack: [name, sku, category, vendorName, 'mitra', 'vendor', desc]
          .filter(Boolean)
          .join(' ')
          .toLowerCase(),
      });
    }
  }

  // 4. Jastip Trips
  const rawTrips = Array.isArray(publicCatalog?.trips)
    ? (publicCatalog!.trips as Array<Record<string, unknown>>)
    : [];
  for (const t of rawTrips) {
    if (!t || t.published === false) continue;
    const dest = String(t.dest || t.city || '').trim();
    if (!dest) continue;
    const fee = Number(t.fee) || 0;
    const dates = typeof t.dates === 'string' ? t.dates : '';
    const closePo = typeof t.closePo === 'string' ? t.closePo : '';
    const eta = typeof t.eta === 'string' ? t.eta : '';
    const isOpen = t.open !== false && !/tutup|segera/i.test(String(t.status || ''));

    items.push({
      source: 'jastip',
      id: `jastip-${String(t.key || dest)}`,
      name: `Jastip ${dest}`,
      brandOrVendor: 'Layanan Jastip Bunawan Atelier',
      catId: 'jastip',
      catLabel: 'Jastip Trip',
      price: fee,
      availability: 'jastip',
      dates,
      closePo,
      eta,
      variants: [isOpen ? 'Open PO' : 'Segera Dibuka'],
      desc: `Trip belanja ke ${dest} (${dates}). Tutup PO: ${closePo || '-'}. Estimasi tiba: ${eta || '-'}. Fee jastip mulai ${formatRpSimple(fee)}.`,
      searchHaystack: [dest, 'jastip', 'titip', dates, String(t.country || '')].join(' ').toLowerCase(),
    });
  }

  return items;
}

export function searchAndMatchBunawanProducts(
  items: UnifiedBunawanItem[],
  criteria: SalesDiscoveryCriteria,
  limit = 8
): ScoredBunawanItem[] {
  const scored: ScoredBunawanItem[] = items.map((item) => {
    let score = 0;
    const reasons: string[] = [];
    const nameLower = item.name.toLowerCase();
    const lastLower = criteria.lastUserText.toLowerCase();

    // Direct name mention in conversation
    if (lastLower.includes(nameLower) || criteria.rawCombinedText.toLowerCase().includes(nameLower)) {
      score += 45;
      reasons.push('sesuai nama produk yang disebut');
    }

    // Category match
    if (item.catId && criteria.categories.includes(item.catId)) {
      score += 20;
      reasons.push(`kategori ${item.catLabel}`);
    } else if (item.source === 'mitra' && criteria.categories.includes('mitra')) {
      score += 20;
      reasons.push('produk resmi Mitra Vendor');
    } else if (item.source === 'preloved' && criteria.categories.includes('preloved')) {
      score += 22;
      reasons.push('koleksi Preloved eksklusif 1 unit');
    } else if (item.source === 'jastip' && criteria.categories.includes('jastip')) {
      score += 22;
      reasons.push('jadwal trip Jastip aktif');
    }

    // Availability match
    if (criteria.availabilityPref !== 'any') {
      if (item.availability === criteria.availabilityPref) {
        score += 12;
        reasons.push(
          item.availability === 'ready'
            ? 'Ready Stock'
            : item.availability === 'preorder'
              ? 'tersedia Pre-Order'
              : item.availability === 'preloved'
                ? 'Preloved 1 unit'
                : 'layanan Jastip'
        );
      } else {
        score -= 4;
      }
    }

    // Budget match (ignore Jastip fee for general product budgets)
    if (item.source !== 'jastip' && (criteria.maxBudget !== undefined || criteria.minBudget !== undefined)) {
      const fitsMax = criteria.maxBudget === undefined || item.price <= criteria.maxBudget;
      const fitsMin = criteria.minBudget === undefined || item.price >= criteria.minBudget;
      if (fitsMax && fitsMin) {
        score += 16;
        reasons.push(`sesuai budget (${formatRpSimple(item.price)})`);
      } else if (criteria.maxBudget !== undefined && item.price <= criteria.maxBudget * 1.15) {
        score += 6;
        reasons.push(`mendekati batas budget`);
      } else if (criteria.maxBudget !== undefined && item.price > criteria.maxBudget * 1.4) {
        score -= 8;
      }
    }

    // Color / material match
    const matchedColors = criteria.colorsAndMaterials.filter((cm) =>
      item.searchHaystack.includes(cm.toLowerCase())
    );
    if (matchedColors.length > 0) {
      score += matchedColors.length * 10;
      reasons.push(`cocok nuansa/bahan ${matchedColors.slice(0, 2).join(', ')}`);
    }

    // Occasion / style hints matching description
    for (const oc of criteria.occasions) {
      const kwList = oc.toLowerCase().split(/[\s/()]+/).filter((w) => w.length >= 4);
      if (kwList.some((kw) => item.searchHaystack.includes(kw))) {
        score += 9;
        reasons.push(`pas untuk ${oc.split('/')[0].trim().toLowerCase()}`);
        break;
      }
    }
    for (const sm of criteria.styleMoods) {
      const kwList = sm.toLowerCase().split(/[\s&]+/).filter((w) => w.length >= 4);
      if (kwList.some((kw) => item.searchHaystack.includes(kw))) {
        score += 8;
        reasons.push(`bergaya ${sm.toLowerCase()}`);
        break;
      }
    }

    // Size hints
    const matchedSizes = criteria.sizeHints.filter((sz) =>
      new RegExp(`\\b${sz}\\b`, 'i').test(item.searchHaystack)
    );
    if (matchedSizes.length > 0) {
      score += 7;
      reasons.push(`info ukuran ${matchedSizes[0]} tersedia`);
    }

    // Token keyword match
    let tokenHits = 0;
    for (const tk of criteria.queryTokens) {
      if (item.searchHaystack.includes(tk)) {
        tokenHits += 1;
        score += nameLower.includes(tk) ? 10 : 5;
      }
    }
    if (tokenHits > 0 && reasons.length === 0) {
      reasons.push('sesuai kata kunci obrolan');
    }

    // Quality/showcase slight tiebreaker
    if (score > 0 && (item.showcase || item.spotlight)) {
      score += 3;
    }

    return {
      item,
      score,
      matchReasons: Array.from(new Set(reasons)).slice(0, 3),
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (criteria.wantsCheapest) return a.item.price - b.item.price;
    if (criteria.wantsLuxuryOrBest) return b.item.price - a.item.price;
    return (b.item.showcase ? 1 : 0) - (a.item.showcase ? 1 : 0);
  });

  const positive = scored.filter((s) => s.score > 0);
  if (positive.length > 0) return positive.slice(0, limit);

  // When user asks generally ("ada produk apa saja?", "rekomendasikan dong"), pick flagship curated items
  if (criteria.isSalesOrProductConversation) {
    const fallback = [...scored].filter((s) => s.item.source !== 'jastip');
    if (criteria.wantsCheapest) {
      fallback.sort((a, b) => a.item.price - b.item.price);
    } else if (criteria.wantsLuxuryOrBest) {
      fallback.sort((a, b) => b.item.price - a.item.price);
    }
    return fallback.slice(0, Math.min(limit, 6)).map((s) => ({
      ...s,
      matchReasons: s.item.showcase ? ['koleksi unggulan Bunawan Atelier'] : ['tersedia saat ini'],
    }));
  }

  return [];
}

function formatItemDossier(entry: ScoredBunawanItem, index: number): string {
  const it = entry.item;
  const parts: string[] = [
    `${index + 1}. [${it.source.toUpperCase()}${it.numericId !== undefined ? ` ID:${it.numericId}` : ''}${it.sku ? ` SKU:${it.sku}` : ''}] ${it.name} (${it.catLabel}${it.sub ? ` / ${it.sub}` : ''}) — ${it.brandOrVendor}`,
    `   Harga: ${it.source === 'jastip' ? `Fee mulai ${formatRpSimple(it.price)}` : formatRpSimple(it.price)} | Status: ${it.availability === 'ready' ? `Ready Stock${it.stock !== undefined ? ` (Stok: ${it.stock}${it.unit ? ` ${it.unit}` : ''})` : ''}` : it.availability === 'preorder' ? `Pre-Order${it.stock !== undefined ? ` (Kuota: ${it.stock})` : ''}` : it.availability === 'preloved' ? `Preloved 1 unit (${it.condition || 'Terawat'})` : `Trip ${it.dates || '-'}`}`,
  ];
  if (it.editionLabel) parts.push(`   Edisi: ${it.editionLabel}`);
  if (it.material) parts.push(`   Bahan/Material: ${it.material}`);
  if (it.dimensions) parts.push(`   Ukuran/Dimensi: ${it.dimensions}`);
  if (it.variants.length > 0 && it.source !== 'preloved' && it.source !== 'jastip') {
    parts.push(`   Varian: ${it.variants.join(', ')}`);
  }
  if (it.careNote) parts.push(`   Perawatan: ${it.careNote}`);
  if (it.rating) parts.push(`   Rating: ${it.rating}${it.reviews ? ` (${it.reviews} ulasan)` : ''}`);
  if (it.branchAvailability && it.branchAvailability.length > 0) {
    parts.push(`   Stok Cabang: ${it.branchAvailability.join(' | ')}`);
  }
  if (it.desc) parts.push(`   Product Knowledge: ${it.desc.slice(0, 260)}`);
  if (entry.matchReasons.length > 0) {
    parts.push(`   Alasan Cocok: ${entry.matchReasons.join(', ')}`);
  }
  return parts.join('\n');
}

export function buildSalesKnowledgePromptBlock(params: {
  messages: SalesChatTurn[];
  publicCatalog: Record<string, unknown> | null;
  mitraProducts?: Array<Record<string, unknown>> | null;
}): {
  promptBlock: string;
  criteria: SalesDiscoveryCriteria;
  matchedProductIds: number[];
  matchedPrelovedIds: number[];
  totalCount: number;
} {
  const items = buildUnifiedCatalogFromSnapshots(params.publicCatalog, params.mitraProducts);
  const criteria = parseSalesCriteriaFromConversation(params.messages);
  const matched = searchAndMatchBunawanProducts(items, criteria, 8);

  const etalaseCount = items.filter((i) => i.source === 'etalase').length;
  const prelovedCount = items.filter((i) => i.source === 'preloved').length;
  const mitraCount = items.filter((i) => i.source === 'mitra').length;
  const jastipCount = items.filter((i) => i.source === 'jastip').length;

  // Complete master index of ALL active products so BUNA & BALQIS see every item in the database
  const useUltraCompact = items.length > 180;
  const compactIndexLines = items.map((it) => {
    const tag =
      it.source === 'etalase'
        ? `ID:${it.numericId ?? '-'} | ${it.catLabel}`
        : it.source === 'preloved'
          ? `PRELOVED ID:${it.numericId ?? '-'}`
          : it.source === 'mitra'
            ? `MITRA (${it.brandOrVendor.replace(/^Mitra:\s*/, '')})`
            : 'JASTIP';
    const priceLabel = it.source === 'jastip' ? `Fee ${formatRpSimple(it.price)}` : formatRpSimple(it.price);
    const stockInfo =
      typeof it.stock === 'number' && it.source !== 'jastip'
        ? `${it.availability}:${it.stock}`
        : it.availability;
    if (useUltraCompact) {
      return `• [${tag}] ${it.name} — ${priceLabel} (${stockInfo})`;
    }
    const shortMat = it.material ? ` | Bahan: ${it.material.slice(0, 35)}` : '';
    const shortVar = it.variants.length > 0 && it.source === 'etalase' ? ` | Varian: ${it.variants.slice(0, 3).join('/')}` : '';
    return `• [${tag}] ${it.name} — ${priceLabel} (${stockInfo})${shortMat}${shortVar}`;
  });

  const analysisSummaryParts: string[] = [];
  if (criteria.categories.length > 0) analysisSummaryParts.push(`Kategori diminati: ${criteria.categories.join(', ')}`);
  if (criteria.occasions.length > 0) analysisSummaryParts.push(`Acara/momen: ${criteria.occasions.join(', ')}`);
  if (criteria.styleMoods.length > 0) analysisSummaryParts.push(`Nuansa gaya: ${criteria.styleMoods.join(', ')}`);
  if (criteria.colorsAndMaterials.length > 0) analysisSummaryParts.push(`Warna/bahan: ${criteria.colorsAndMaterials.join(', ')}`);
  if (criteria.sizeHints.length > 0) analysisSummaryParts.push(`Petunjuk ukuran: ${criteria.sizeHints.join(', ')}`);
  if (criteria.minBudget !== undefined || criteria.maxBudget !== undefined) {
    analysisSummaryParts.push(
      `Budget: ${criteria.minBudget !== undefined ? formatRpSimple(criteria.minBudget) : 'fleksibel'} s.d. ${criteria.maxBudget !== undefined ? formatRpSimple(criteria.maxBudget) : 'fleksibel'}`
    );
  }
  if (criteria.availabilityPref !== 'any') analysisSummaryParts.push(`Preferensi ketersediaan: ${criteria.availabilityPref}`);

  const lines: string[] = [
    '[DATABASE PRODUK & PRODUCT KNOWLEDGE LENGKAP BUNAWAN ATELIER — LIVE SERVER]',
    `Total Item Aktif: ${items.length} (Etalase Butik: ${etalaseCount} | Preloved Eksklusif: ${prelovedCount} | Produk Mitra Vendor: ${mitraCount} | Jadwal Jastip: ${jastipCount}).`,
    'Promo aktif: kode BUNAWAN10 (diskon 10%) · Booking Private Fitting DP Rp 150.000 · Ongkir & biaya penanganan aplikasi Rp 2.500/transaksi di luar harga katalog.',
    '',
    'INDEKS LENGKAP SEMUA PRODUK YANG DIJUAL DI BUNAWAN:',
    ...compactIndexLines,
  ];

  if (matched.length > 0) {
    lines.push(
      '',
      'DETAIL PRODUCT KNOWLEDGE — KANDIDAT TERBAIK HASIL ANALISA OBROLAN:',
      ...matched.map((entry, idx) => formatItemDossier(entry, idx))
    );
  }

  lines.push(
    '',
    '[ANALISA KEBUTUHAN USER DARI PERCAKAPAN SAAT INI]',
    analysisSummaryParts.length > 0
      ? `Kriteria yang sudah Balqis tangkap: ${analysisSummaryParts.join(' · ')}.`
      : 'Kriteria khusus belum lengkap — kenali kebutuhan user dengan obrolan santai terlebih dahulu.',
    criteria.missingSurveyHints.length > 0
      ? `Hal yang BISA kamu tanyakan secara santai (pilih 1 sampai 2 saja agar tidak terasa seperti survei kaku): ${criteria.missingSurveyHints.join('; ')}.`
      : 'Profil kebutuhan user sudah cukup lengkap — langsung berikan 2 sampai 3 rekomendasi terbaik beserta alasan kecocokannya dan tawarkan langkah lanjut (lihat detail, tambah ke keranjang, atau booking fitting)!',
    '',
    '[PROTOKOL SKILL SALES & KONSULTASI BALQIS]',
    '1. Kuasai seluruh produk di indeks & detail product knowledge di atas (Etalase, Preloved, Mitra Vendor, dan Jastip). Jangan pernah mengarang harga, bahan, ukuran, stok, atau varian di luar data.',
    '2. Layani seperti Personal Shopper & Sales Consultant butik bintang lima yang santai, hangat, dan tidak memaksa: gali kebutuhan user lewat obrolan akrab (tanyakan maksimal 1-2 pertanyaan ringan per balasan bila kriteria masih kurang).',
    '3. Saat merekomendasikan produk, sebutkan alasan spesifik kenapa cocok dengan analisa obrolan user, jelaskan nilai/product knowledge singkat (bahan, dimensi, varian, status Ready/PO, perawatan, atau keunggulan edisi), dan tawarkan opsi utama plus alternatif bila relevan.',
    '4. Bila user sudah yakin atau ingin melihat/membeli, gunakan tag aksi tersembunyi di akhir balasan:',
    '   - Buka halaman detail produk tertentu: [[BALQIS_ACTION:{"type":"navigate","screen":"detail","productId":ID_ANGKA}]]',
    '   - Cari & tampilkan hasil filter di Etalase: [[BALQIS_ACTION:{"type":"navigate","screen":"etalase","query":"KATA_KUNCI"}]]',
    '   - Masukkan produk ke keranjang: [[BALQIS_ACTION:{"type":"add_to_cart","productId":ID_ANGKA,"qty":1,"openCart":false}]]',
    '   - Pasang kode promo BUNAWAN10: [[BALQIS_ACTION:{"type":"apply_promo","code":"BUNAWAN10","openCart":true}]]',
    '5. Catatan privasi: JANGAN pernah menyebut harga modal atau margin vendor Mitra.'
  );

  const matchedProductIds = matched
    .filter((m) => m.item.source === 'etalase' && typeof m.item.numericId === 'number')
    .slice(0, 4)
    .map((m) => m.item.numericId!);
  const matchedPrelovedIds = matched
    .filter((m) => m.item.source === 'preloved' && typeof m.item.numericId === 'number')
    .slice(0, 2)
    .map((m) => m.item.numericId!);

  return {
    promptBlock: lines.join('\n'),
    criteria,
    matchedProductIds: criteria.isSalesOrProductConversation ? matchedProductIds : [],
    matchedPrelovedIds: criteria.isSalesOrProductConversation ? matchedPrelovedIds : [],
    totalCount: items.length,
  };
}
