import { CategoryId, PrelovedItem, Product } from '../types/atelier';

const CATEGORY_HINTS: Array<{ catId: CategoryId; rx: RegExp }> = [
  { catId: 'tas', rx: /\b(tas|clutch|handbag|sling\s*bag|tote|shoulder\s*bag)\b/i },
  { catId: 'sepatu', rx: /\b(sepatu|shoes|shoe|heels|sandal|loafers|sneakers|boots|pump|flat)\b/i },
  {
    catId: 'pakaian',
    rx: /\b(pakaian|baju|gaun|dress|blazer|blus|atasan|busana|outfit|ootd|kemeja|rok|celana|kerja|kantor|pesta|kondangan)\b/i,
  },
  {
    catId: 'kecantikan',
    rx: /\b(kecantikan|beauty|cosmetic|cosmetics|kosmetik|makeup|lipstik|lipstick|skincare|serum|parfum|parfums|perfume)\b/i,
  },
  {
    catId: 'aksesori-kepala',
    rx: /\b(topi|aksesoris|aksesori|bros|scarf|kalung|anting|cincin|gelang|mutiara|tiara|jewelry|jewellery|jewerly|perhiasan)\b/i,
  },
  { catId: 'food-cake', rx: /\b(food|cake|cakes|kue|pastry|croissant|bakery|dessert|hampers)\b/i },
  { catId: 'jastip-pony', rx: /\b(pony|little\s*pony|plushie|figur|boneka)\b/i },
];

const EXPLICIT_STORE_PREVIEW_INTENT =
  /\b(preview|tunjukkan|tunjukan|tampilkan|lihat(?:kan)?|cari(?:kan|in)?|produk|etalase|katalog|rekomendasi(?:kan)?|belikan|beli|ready\s*stock|pre-?order|harga|stok|ada\s+apa\s+saja|jual\s+apa|koleksi)\b/i;

const STOPWORDS = new Set([
  'yang',
  'dan',
  'atau',
  'untuk',
  'dengan',
  'dari',
  'pada',
  'bisa',
  'cara',
  'apa',
  'saja',
  'ada',
  'cari',
  'tolong',
  'rekomendasi',
  'rekomendasikan',
  'tunjukkan',
  'tunjukan',
  'tampilkan',
  'preview',
  'produk',
  'barang',
  'item',
  'koleksi',
  'yang',
  'cocok',
  'buat',
  'saya',
  'aku',
  'mau',
  'dong',
  'bagaimana',
  'gimana',
  'berapa',
  'harga',
  'lihat',
  'outfit',
  'kegiatan',
  'aktivitas',
  'ukuran',
  'tinggi',
  'berat',
  'pinggang',
  'warna',
  'kulit',
]);

export interface ProductRecommendationMatch {
  productIds: number[];
  prelovedIds: number[];
}

export function matchRecommendedProducts(
  userQuery: string,
  assistantReply: string,
  products: Product[],
  preloved: PrelovedItem[],
  limit = 4
): ProductRecommendationMatch {
  const cleanQuery = userQuery.trim();
  const cleanReply = assistantReply.trim();
  const qLower = cleanQuery.toLowerCase();
  const rLower = cleanReply.toLowerCase();

  // If this looks like a pure off-topic refusal, show no products
  if (/maaf,\s+saya\s+adalah/i.test(cleanReply) && /koridor/i.test(cleanReply)) {
    return { productIds: [], prelovedIds: [] };
  }

  const activeProducts = products.filter((p) => p.active);
  const availablePreloved = preloved.filter((p) => !p.sold);

  // 1. Check preloved matches if user asks about preloved or mentions a preloved name
  const prelovedIds: number[] = [];
  if (/\b(preloved|second|pre-loved)\b/i.test(qLower)) {
    for (const item of availablePreloved.slice(0, 3)) {
      prelovedIds.push(item.id);
    }
  } else {
    for (const item of availablePreloved) {
      const nameLower = item.name.toLowerCase();
      if (qLower.includes(nameLower) || rLower.includes(nameLower)) {
        prelovedIds.push(item.id);
      }
    }
  }

  // 2. Score active catalog products against query + AI reply
  const wantsReadyOnly = /\bready\s*stock\b|\byang\s+ready\b/i.test(qLower);
  const wantsPreorderOnly = /\bpre-?order\b/i.test(qLower);
  const wantsCheapest = /\b(murah|termurah|hemat|terjangkau)\b/i.test(qLower);
  const wantsNewest = /\b(terbaru|baru|latest|new)\b/i.test(qLower);

  let pool = activeProducts;
  if (wantsReadyOnly) {
    const ready = pool.filter((p) => p.availability === 'ready');
    if (ready.length > 0) pool = ready;
  } else if (wantsPreorderOnly) {
    const po = pool.filter((p) => p.availability === 'preorder');
    if (po.length > 0) pool = po;
  }

  const matchedCatIds = new Set(
    CATEGORY_HINTS.filter((h) => h.rx.test(qLower)).map((h) => h.catId)
  );

  const queryTokens = qLower
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));

  const explicitIntent = EXPLICIT_STORE_PREVIEW_INTENT.test(qLower);

  const scored = pool.map((p) => {
    let score = 0;
    const pName = p.name.toLowerCase();
    const pHaystack = [
      p.name,
      p.catLabel,
      p.sub,
      p.desc,
      p.material || '',
      p.dimensions || '',
      p.editionLabel || '',
      p.variants.join(' '),
      p.sku,
    ]
      .join(' ')
      .toLowerCase();

    // Strong boost if exact product name or meaningful name segment appears in user query or AI reply
    if (qLower.includes(pName)) score += 40;
    if (rLower.includes(pName)) score += 35;

    const nameWords = pName
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOPWORDS.has(w));
    const nameWordHitsInQuery = nameWords.filter((w) => qLower.includes(w)).length;
    const nameWordHitsInReply = nameWords.filter((w) => rLower.includes(w)).length;
    score += nameWordHitsInQuery * 12 + nameWordHitsInReply * 8;

    // Category match
    if (matchedCatIds.has(p.catId)) {
      score += 14;
    }

    // Query token matches in full product fields (color, material, desc, variants, sub)
    for (const tk of queryTokens) {
      if (pHaystack.includes(tk)) {
        score += 7;
      }
    }

    // Showcase priority tie-breaker
    if (score > 0 && (p.showcase || p.spotlight)) {
      score += 2;
    }

    return { product: p, score };
  });

  // Sort by score (then newest or cheapest if requested)
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (wantsCheapest) return a.product.price - b.product.price;
    if (wantsNewest) return (b.product.postedAt ?? b.product.id) - (a.product.postedAt ?? a.product.id);
    return (b.product.showcase ? 1 : 0) - (a.product.showcase ? 1 : 0);
  });

  // Filter positive hits
  let picked = scored.filter((item) => item.score >= 7).map((item) => item.product.id);

  // If explicit product/preview/recommendation request & category matched or general store query, still provide relevant showcase products
  if (picked.length === 0 && explicitIntent) {
    if (matchedCatIds.size > 0) {
      picked = pool.filter((p) => matchedCatIds.has(p.catId)).map((p) => p.id);
    } else if (/\b(produk|etalase|katalog|preview|jual|ready\s*stock|pre-?order|termurah|terbaru)\b/i.test(qLower)) {
      const sortedFallback = [...pool].sort((a, b) => {
        if (wantsCheapest) return a.price - b.price;
        if (wantsNewest) return (b.postedAt ?? b.id) - (a.postedAt ?? a.id);
        return (b.showcase ? 1 : 0) - (a.showcase ? 1 : 0);
      });
      picked = sortedFallback.map((p) => p.id);
    }
  }

  return {
    productIds: picked.slice(0, limit),
    prelovedIds: prelovedIds.slice(0, 2),
  };
}
