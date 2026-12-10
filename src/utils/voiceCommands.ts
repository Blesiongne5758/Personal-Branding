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

export interface FeatureNavigationSuggestion {
  screen: ScreenId;
  params?: ScreenParams;
  label: string;
}

interface ParseVoiceCommandContext {
  products: Product[];
  movies: MovieItem[];
  preloved: PrelovedItem[];
  trips: JastipTrip[];
  isAdminAuthed?: boolean;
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
  // Remove conversational greetings / assistant name at the start so "Balqis, buka My Diary" works
  for (let i = 0; i < 3; i++) {
    const next = result
      .replace(
        /^(?:hai|halo|hi|permisi|tolong|coba|mohon|bisa|boleh|bantu|silakan|silahkan|balqis|stylist|asisten|saya\s+(?:mau|ingin)|aku\s+(?:mau|ingin)|mau|ingin|antar\s+saya)\b[\s,.:!?-]*/i,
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

function resolveScreenTarget(
  lowerText: string,
  ctx: Pick<ParseVoiceCommandContext, 'trips' | 'isAdminAuthed'>
): FeatureNavigationSuggestion | null {
  if (/\b(free\s*tv|tv\s*live|siaran\s*tv|nonton\s*tv|live\s*tv|tv\s*gratis|televisi)\b/i.test(lowerText)) {
    return {
      screen: 'hiburan',
      params: { hiburanMode: 'tv' },
      label: 'Buka Free TV Live',
    };
  }
  if (/\b(game|game\s*4\s*fun|permainan|onet|tetris|mario|pow\s*pet|mahjong|othello)\b/i.test(lowerText)) {
    return {
      screen: 'hiburan',
      params: { hiburanMode: 'games' },
      label: 'Buka Game 4 Fun',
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
      label: 'Buka High Value & Branded',
    };
  }
  if (/\b(live\s*voice|panggilan\s*suara|voice\s*call|telepon\s*balqis|bicara\s*langsung)\b/i.test(lowerText)) {
    return {
      screen: 'ai-assistant',
      params: { aiMode: 'live' },
      label: 'Buka Live Voice Call',
    };
  }
  if (/\b(chat\s*balqis|halaman\s*ai|halaman\s*balqis|my\s*ai|ai\s*stylist|ai\s*assistant|asisten\s*ai|ruang\s*chat|chat\s*ai)\b/i.test(lowerText)) {
    return {
      screen: 'ai-assistant',
      params: { aiMode: 'text' },
      label: 'Buka Halaman Balqis AI',
    };
  }
  if (/\b(login\s*admin|dasbor\s*admin|dashboard\s*admin|portal\s*admin|panel\s*admin|halaman\s*admin|menu\s*admin|\badmin\b)\b/i.test(lowerText)) {
    return ctx.isAdminAuthed
      ? { screen: 'admin', label: 'Buka Dasbor Admin' }
      : { screen: 'login-admin', label: 'Buka Login Admin' };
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
  if (/\b(checkout|pembayaran|bayar|qris|transfer\s*bank)\b/i.test(lowerText)) {
    return {
      screen: 'checkout',
      label: 'Buka Checkout & Pembayaran',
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
  if (/\b(apk|download\s*apk|unduh\s*apk|aplikasi\s*android|personal\s*branding\s*app|pesan\s*aplikasi)\b/i.test(lowerText)) {
    return {
      screen: 'download-apk',
      label: 'Buka Download APK',
    };
  }
  if (/\b(home|beranda|halaman\s*utama|showcase|tema\s*ootd)\b/i.test(lowerText)) {
    return {
      screen: 'home',
      label: 'Buka Beranda Utama',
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

  // If the user is clearly asking "how to use / explain / what is", DO NOT hijack navigation away from the Q&A guide
  const isExplicitOpenCommand =
    /^(?:buka(?:kan)?|masuk(?:\s+ke)?|pergi\s+ke|pindah\s+ke|ke\s+halaman|arahkan\s+ke|akses|open|go\s+to|launch|putar(?:kan)?|play|mainkan|nyalakan)\b/i.test(
      normalizedLower
    );
  if (HOW_TO_QUESTION_PATTERN.test(lower) && !isExplicitOpenCommand) {
    return null;
  }

  // 1. Memutar Playlist YouTube pada Halaman Hiburan
  const playYoutubeIntent =
    /(?:^|\b)(putar|play|mainkan|nyalakan|tonton|buka|jalankan|lanjut(?:kan)?)\b.*\b(youtube|playlist|my\s*channel|video hiburan|musik youtube|channel)\b/i.test(
      lower
    ) || /^(putar|play|mainkan)\s+(playlist|video|youtube)/i.test(normalizedLower);

  if (playYoutubeIntent) {
    const publishedMovies = ctx.movies.filter((m) => m.published);
    const cleanedMovieQuery = clean
      .replace(
        /\b(tolong|coba|silakan|mohon|balqis|buka(?:kan)?|putar(?:kan)?|play|mainkan|nyalakan|tonton|jalankan|halaman|menu|fitur|hiburan|playlist|youtube|my\s*channel|video|di)\b/gi,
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
          'Siap! Membuka halaman **Kolom Komentar Publik**. Anda juga bisa langsung menyebutkan isi komentarnya, misalnya: *"Beri komentar produknya elegan sekali atas nama Rani"*.',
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
      !/\b(halaman|menu|fitur|tv|youtube|diary|kalender|3d|showroom|komentar|booking|keranjang|checkout|pemesan|apk|admin|login|balqis|ai|voice|wisata|travel|travelling|liburan|hotel|itinerary|restoran|resto|kafe|cafe|kuliner|makanan|resep|cara\s+membuat)\b/i.test(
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

  // 4. Membuka Fitur & Halaman Webapp via Voice (mendukung awalan sopan / nama Balqis / bahasa Inggris)
  const openPageIntent =
    /^(?:buka(?:kan)?|masuk(?:\s+ke)?|tampilkan|lihat(?:kan)?|pergi\s+ke|pindah\s+ke|ke\s+halaman|arahkan\s+ke|akses|nyalakan|main(?:kan)?|open|go\s+to|show(?:\s+me)?|launch)\b/i.test(
      normalizedLower
    );

  if (openPageIntent) {
    // Check if user specifically wants to open a product detail ("buka detail <nama produk>")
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
          replyText: `Baik! Membuka halaman detail produk **${hit.name}** (${formatRp(hit.price)}).`,
        };
      }
    }

    const screenTarget = resolveScreenTarget(normalizedLower, ctx);
    if (screenTarget) {
      if (screenTarget.screen === 'login-admin') {
        return {
          kind: 'navigate',
          screen: 'login-admin',
          actionLabel: screenTarget.label,
          replyText:
            'Baik! Membuka halaman **Login Admin**. Silakan masuk menggunakan akun Owner atau Staf berwenang untuk membuka Dasbor Admin.',
        };
      }
      if (screenTarget.screen === 'admin') {
        return {
          kind: 'navigate',
          screen: 'admin',
          actionLabel: screenTarget.label,
          replyText: 'Baik! Membuka **Dasbor Admin Bunawan Atelier**.',
        };
      }
      return {
        kind: 'navigate',
        screen: screenTarget.screen,
        params: screenTarget.params,
        actionLabel: screenTarget.label,
        replyText: `Baik! Membuka halaman **${screenTarget.label.replace(/^Buka\s+/i, '')}**.`,
      };
    }

    const catHint = detectCategoryHint(normalizedLower);
    if (catHint) {
      return {
        kind: 'navigate',
        screen: 'etalase',
        params: { cat: catHint.catId },
        actionLabel: `Buka Kategori ${catHint.label}`,
        replyText: `Baik! Membuka **Etalase Kategori ${catHint.label}**.`,
      };
    }

    if (/\b(etalase|produk|katalog|toko|belanja|qr\s*produk|qr\s*code)\b/i.test(normalizedLower)) {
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
