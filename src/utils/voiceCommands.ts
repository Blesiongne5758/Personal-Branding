import { formatRp } from '../data/initialData';
import {
  CategoryId,
  JastipTrip,
  MovieItem,
  PrelovedItem,
  Product,
  ScreenId,
  ScreenParams,
} from '../types/atelier';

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
    };

interface ParseVoiceCommandContext {
  products: Product[];
  movies: MovieItem[];
  preloved: PrelovedItem[];
  trips: JastipTrip[];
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

export function parseStylistVoiceCommand(
  rawText: string,
  ctx: ParseVoiceCommandContext
): StylistVoiceCommand | null {
  const clean = rawText.trim();
  const lower = clean.toLowerCase();
  if (!clean) return null;

  // 1. Memutar Playlist YouTube pada Halaman Hiburan
  const playYoutubeIntent =
    /(?:^|\b)(putar|play|mainkan|nyalakan|tonton|buka|jalankan|lanjut(?:kan)?)\b.*\b(youtube|playlist|my\s*channel|video hiburan|musik youtube|channel)\b/i.test(
      lower
    ) ||
    /^(putar|play|mainkan)\s+(playlist|video|youtube)/i.test(lower);

  if (playYoutubeIntent) {
    const publishedMovies = ctx.movies.filter((m) => m.published);
    const cleanedMovieQuery = clean
      .replace(
        /\b(tolong|coba|silakan|mohon|buka(?:kan)?|putar(?:kan)?|play|mainkan|nyalakan|tonton|jalankan|halaman|menu|fitur|hiburan|playlist|youtube|my\s*channel|video|di)\b/gi,
        ' '
      )
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

    let chosen = publishedMovies.find((m) => m.featured) || publishedMovies[0];
    if (cleanedMovieQuery.length >= 3) {
      const match = publishedMovies.find(
        (m) =>
          m.title.toLowerCase().includes(cleanedMovieQuery) ||
          m.genre.toLowerCase().includes(cleanedMovieQuery)
      );
      if (match) chosen = match;
    }

    return {
      kind: 'play-youtube',
      screen: 'hiburan',
      params: {
        hiburanMode: 'movies',
        movieId: chosen?.id,
        autoPlay: true,
      },
      movieTitle: chosen?.title,
      actionLabel: 'Buka & Putar Playlist YouTube',
      replyText: chosen
        ? `Baik! Membuka halaman **Hiburan (My Channel)** dan langsung memutar playlist YouTube **"${chosen.title}"** secara otomatis.`
        : 'Baik! Membuka halaman **Hiburan (My Channel)** untuk memutar playlist YouTube.',
    };
  }

  // 2. Memberi Komentar Publik via Voice
  const commentLeadMatch = clean.match(
    /^(?:tolong\s+|coba\s+|mohon\s+)?(?:beri|tulis|kirim|kasih|buat|tambahkan|isi)\s+(?:komentar|ulasan|review)\b(.*)$/i
  );
  if (commentLeadMatch) {
    let remainder = (commentLeadMatch[1] || '').trim();
    if (!remainder) {
      return {
        kind: 'navigate',
        screen: 'komentar',
        replyText:
          'Siap! Membuka halaman **Kolom Komentar Publik**. Anda juga bisa langsung menyebutkan isi komentarnya, misalnya: *"Beri komentar produknya elegan sekali atas nama Rani"*.',
        actionLabel: 'Buka Kolom Komentar',
      };
    }

    // Extract optional author name ("atas nama Rani" / "dari Siti" / "nama saya Putri")
    let authorName = 'Tamu Atelier';
    const authorMatch = remainder.match(
      /\b(?:atas\s+nama|nama\s+saya|oleh|dari)\s+([a-zA-Z0-9 ._-]{2,35})$/i
    );
    if (authorMatch && authorMatch[1]) {
      authorName = authorMatch[1].trim();
      remainder = remainder.slice(0, authorMatch.index).trim();
    }

    // Match target product/preloved/trip if mentioned ("untuk <nama> bahwa <isi>")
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
        replyText: `Membuka **Kolom Komentar Publik** untuk **${targetTitle}**. Silakan sampaikan isi komentar Anda.`,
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
      replyText: `Komentar publik berhasil dikirim untuk **${targetTitle}** atas nama **${authorName}**:\n"${cleanCommentBody}"\n\nMembuka halaman Kolom Komentar untuk menampilkan ulasan Anda.`,
    };
  }

  // 3. Mencari / Preview Produk via Voice
  const searchLeadMatch = clean.match(
    /^(?:tolong\s+|coba\s+|mohon\s+|bantu\s+)?(?:cari(?:kan|in)?|temukan|search|tampilkan|tunjukkan|tunjukan|lihat(?:kan)?|preview|rekomendasikan)\s+(?:product\s+preview\s+|preview\s+produk\s+|preview\s+|produk\s+|koleksi\s+|item\s+|barang\s+)?(.+)$/i
  );
  const explicitProductWord = /\b(produk|etalase|katalog|preview|item\s+toko|barang\s+toko)\b/i.test(lower);
  const wantsInlinePreviewOnly =
    /\b(preview|tunjukkan|tunjukan|tampilkan|rekomendasi(?:kan)?)\b/i.test(lower) &&
    !/\b(buka\s+halaman|masuk\s+ke|pergi\s+ke|pindah\s+ke)\b/i.test(lower);
  if (
    searchLeadMatch &&
    (explicitProductWord ||
      !/\b(halaman|menu|fitur|tv|youtube|diary|kalender|3d|komentar|booking|keranjang|checkout|apk|wisata|travel|travelling|liburan|hotel|itinerary|restoran|resto|kafe|cafe|kuliner|makanan|resep|cara\s+membuat)\b/i.test(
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

      // Open detail directly if user explicitly asked to open detail of 1 matching product
      if (/\bdetail\b/i.test(lower) && matches[0]) {
        return {
          kind: 'search-product',
          screen: 'detail',
          params: { productId: matches[0].id },
          actionLabel: `Buka Detail ${matches[0].name}`,
          matchedProductIds: [matches[0].id],
          preferInlinePreview: false,
          replyText: `Menemukan **${matches[0].name}** (${formatRp(matches[0].price)}). Membuka halaman detail produk sekarang.`,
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
          ? `Menemukan **${matches.length} produk** yang sesuai dengan **"${rawQuery}"**:\n${topLines.join('\n')}${
              wantsInlinePreviewOnly
                ? '\n\nBerikut pratinjau produk yang dapat langsung Anda lihat atau tambahkan ke keranjang.'
                : '\n\nMenampilkan pratinjau & Etalase Produk.'
            }`
          : `Belum ditemukan produk bernama persis **"${rawQuery}"**, silakan lihat koleksi pilihan atau buka Etalase Produk.`;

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
    /^(?:tolong\s+|coba\s+|mohon\s+)?(?:buka(?:kan)?|masuk(?:\s+ke)?|tampilkan|lihat(?:kan)?|pergi\s+ke|pindah\s+ke|ke\s+halaman|arahkan\s+ke|akses|nyalakan|main(?:kan)?)\b/i.test(
      lower
    );

  if (openPageIntent) {
    if (/\b(free\s*tv|tv\s*live|siaran\s*tv|nonton\s*tv|live\s*tv)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'hiburan',
        params: { hiburanMode: 'tv' },
        actionLabel: 'Buka Free TV Live',
        replyText: 'Baik! Membuka fitur **Free TV Live** pada halaman Hiburan.',
      };
    }
    if (/\b(game|game\s*4\s*fun|permainan|onet|tetris|mario|pow\s*pet|mahjong|othello)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'hiburan',
        params: { hiburanMode: 'games' },
        actionLabel: 'Buka Game 4 Fun',
        replyText: 'Baik! Membuka halaman **Hiburan · Game 4 Fun**.',
      };
    }
    if (/\b(hiburan|streaming|my\s*channel|youtube)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'hiburan',
        params: { hiburanMode: 'movies', autoPlay: true },
        actionLabel: 'Buka Halaman Hiburan',
        replyText: 'Baik! Membuka halaman **Hiburan & Streaming**.',
      };
    }
    if (/\b(3d|atelier\s*3d|showroom\s*3d|ruang\s*3d)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: '3d-showroom',
        actionLabel: 'Buka Atelier 3D',
        replyText: 'Baik! Membuka showroom interaktif **Atelier 3D**.',
      };
    }
    if (/\b(keranjang|cart|tas\s*belanja)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'cart',
        actionLabel: 'Buka Keranjang',
        replyText: 'Baik! Membuka halaman **Keranjang Belanja** Anda.',
      };
    }
    if (/\b(checkout|pembayaran|bayar|data\s*pemesan)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'checkout',
        actionLabel: 'Buka Checkout',
        replyText: 'Baik! Membuka halaman **Checkout & Pembayaran**.',
      };
    }
    if (/\b(booking|private\s*fitting|fitting)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'booking',
        actionLabel: 'Buka Booking Fitting',
        replyText: 'Baik! Membuka halaman **Booking Private Fitting**.',
      };
    }
    if (/\b(my\s*trip|jadwal\s*trip|jadwal\s*jastip)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'mytrip',
        actionLabel: 'Buka My Trip',
        replyText: 'Baik! Membuka jadwal keberangkatan **My Trip Jastip**.',
      };
    }
    if (/\b(jastip|jasa\s*titip|pemesanan\s*jastip)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'jastip',
        actionLabel: 'Buka Pemesanan Jastip',
        replyText: 'Baik! Membuka halaman **Pemesanan Jastip**.',
      };
    }
    if (/\b(preloved|second)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'preloved',
        actionLabel: 'Buka Koleksi Preloved',
        replyText: 'Baik! Membuka halaman **Koleksi Preloved**.',
      };
    }
    if (/\b(komentar|ulasan|review)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'komentar',
        actionLabel: 'Buka Kolom Komentar',
        replyText: 'Baik! Membuka halaman **Kolom Komentar Publik**.',
      };
    }
    if (/\b(diary|my\s*diary|jurnal)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'my-diary',
        actionLabel: 'Buka My Diary',
        replyText: 'Baik! Membuka halaman **My Diary**.',
      };
    }
    if (/\b(kalender|calendar|jadwal\s*acara|event)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'kalender',
        actionLabel: 'Buka Kalender',
        replyText: 'Baik! Membuka halaman **Kalender & Acara**.',
      };
    }
    if (/\b(apk|download\s*apk|aplikasi\s*android)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'download-apk',
        actionLabel: 'Buka Download APK',
        replyText: 'Baik! Membuka halaman **Download APK Android**.',
      };
    }
    if (/\b(daftar\s*pemesan|pesanan\s*saya|status\s*pesanan|riwayat\s*pesanan)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'pemesan',
        actionLabel: 'Buka Daftar Pemesan',
        replyText: 'Baik! Membuka halaman **Daftar Pemesan**.',
      };
    }
    if (/\b(home|beranda|halaman\s*utama|showcase)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'home',
        actionLabel: 'Buka Halaman Utama',
        replyText: 'Baik! Mengarahkan ke **Halaman Utama (Home Showcase)**.',
      };
    }

    const catHint = detectCategoryHint(lower);
    if (catHint) {
      return {
        kind: 'navigate',
        screen: 'etalase',
        params: { cat: catHint.catId },
        actionLabel: `Buka Kategori ${catHint.label}`,
        replyText: `Baik! Membuka **Etalase Kategori ${catHint.label}**.`,
      };
    }

    if (/\b(etalase|produk|katalog|toko|belanja)\b/i.test(lower)) {
      return {
        kind: 'navigate',
        screen: 'etalase',
        params: { cat: 'all' },
        actionLabel: 'Buka Etalase Produk',
        replyText: 'Baik! Membuka halaman **Etalase Semua Produk**.',
      };
    }
  }

  return null;
}
