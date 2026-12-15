export interface ExternalResearchSource {
  title: string;
  url: string;
  snippet: string;
}

export interface ExternalFashionResearchResult {
  triggered: boolean;
  query: string;
  sources: ExternalResearchSource[];
  contextText: string;
}

const PURE_INTERNAL_APP_PATTERN =
  /^(?:(?:tolong|coba|yuk|ayo|balqis|bantu)?\s*)?(?:buka(?:kan)?|pindah\s+ke|tampilkan|lihat\s+halaman|putar(?:kan)?|main(?:kan)?|cemplungkan|masukkan|masukin|masukkin|tambahkan|pakai|gunakan|klaim|unduh|download|ganti|ubah|mulai|berhenti|stop|matikan|nyalakan|bisukan|kembali|izinkan|tes|cek\s+izin|salin|kosongkan)\b/i;

const EXTERNAL_RESEARCH_PATTERN =
  /\b(fashion|stylist|style|mode|tren|trend|couture|haute|branded|brand|desainer|designer|luxury|mewah|maison|house\s+of|authentic|autentik|original|hermes|hermès|birkin|kelly|chanel|dior|louis\s+vuitton|lv|gucci|prada|celine|loewe|saint\s+laurent|ysl|bottega|balenciaga|fendi|valentino|burberry|coach|kate\s+spade|tory\s+burch|michael\s+kors|longchamp|charles\s*&\s*keith|pedro|aldo|zara|uniqlo|mango|versace|givenchy|miu\s+miu|chloe|cartier|tiffany|bvlgari|bulgari|rolex|omega|van\s+cleef|swarovski|pandora|jo\s+malone|diptyque|byredo|le\s+labo|creed|kurkdjian|baccarat|tom\s+ford|lancome|lancôme|jean\s+paul\s+gaultier|nike|adidas|new\s+balance|asics|onitsuka|converse|vans|martens|louboutin|jimmy\s+choo|manolo|roger\s+vivier|ferragamo|jacquemus|polene|polène|goyard|rimowa|accessories|acessories|accessory|aksesoris|aksesori|jewelry|jewellery|jewerly|perhiasan|parfume|parfumes|perfume|parfum|parfums|fragrance|cologne|eau\s+de\s+parfum|edp|edt|extrait|notes\s+parfum|bags|bag|tas|handbag|tote|sling\s+bag|clutch|crossbody|shoes|shoe|sepatu|heels|stiletto|loafers|sneakers|boots|sandal|mules|flats|outfit|ootd|busana|gaun|dress|blazer|hijab|sejarah|asal|perbandingan|bandingkan|beda|perbedaan|rekomendasi\s+merek|merk|merek|kulit\s+togo|saffiano|caviar|riset|cari\s+di\s+internet|pencarian\s+luar|gosip|rumor|artis|seleb|selebriti|infotainment|viral|trending|heboh|berita|kabar\s+terbaru|fyp|tiktok|threads|kejadian\s+unik|aneh\s+tapi\s+nyata|fakta\s+unik|film|bioskop|layar\s+lebar|xxi|cinema\s*21|cgv|cinepolis|sedang\s+tayang|tayang|box\s+office|sinopsis|trailer|tix\s*id)\b/i;

const INDONESIAN_STOPWORDS = new Set([
  'tolong',
  'balqis',
  'carikan',
  'cari',
  'riset',
  'risetkan',
  'jelaskan',
  'ceritakan',
  'apa',
  'itu',
  'bagaimana',
  'gimana',
  'kenapa',
  'mengapa',
  'apakah',
  'yang',
  'untuk',
  'buat',
  'dengan',
  'dari',
  'di',
  'ke',
  'dan',
  'serta',
  'atau',
  'tentang',
  'seputar',
  'luar',
  'aplikasi',
  'rekomendasi',
  'rekomendasikan',
  'bagus',
  'terbaik',
  'terbaru',
  'cocok',
  'sih',
  'dong',
  'ya',
  'kah',
  'bisa',
  'minta',
  'info',
  'informasi',
  'profil',
  'padanan',
  'padanannya',
  'perbedaan',
  'beda',
  'bandingkan',
  'sejarah',
  'asal',
  'cara',
  'tips',
  'pakai',
  'memakai',
  'memilih',
  'pilihan',
  'model',
  'jenis',
  'acara',
  'malam',
  'siang',
  'kerja',
  'pesta',
  'nya',
]);

const KNOWN_BRAND_OR_ENTITY_PATTERNS: RegExp[] = [
  /\bherm[eè]s\s*(?:birkin|kelly|constance)?\b/i,
  /\bchanel\s*(?:no\.?\s*5|coco\s*mademoiselle|classic\s*flap|boy)?\b/i,
  /\b(?:miss\s*)?dior\s*(?:sauvage|j'?adore|lady\s*dior|saddle)?\b/i,
  /\blouis\s+vuitton\b/i,
  /\bgucci\b/i,
  /\bprada\b/i,
  /\bceline\b/i,
  /\bloewe\b/i,
  /\b(?:saint\s+laurent|ysl\s*(?:libre|black\s*opium)?)\b/i,
  /\bbottega\s+veneta\b/i,
  /\bbalenciaga\b/i,
  /\bfendi\b/i,
  /\bvalentino\b/i,
  /\bburberry\b/i,
  /\bcoach\b/i,
  /\bkate\s+spade\b/i,
  /\btory\s+burch\b/i,
  /\bmichael\s+kors\b/i,
  /\blongchamp\b/i,
  /\bcartier\b/i,
  /\btiffany\s*(?:&\s*co)?\b/i,
  /\brolex\b/i,
  /\bjo\s+malone\b/i,
  /\bdiptyque\b/i,
  /\bbyredo\b/i,
  /\ble\s+labo\b/i,
  /\bbaccarat\s+rouge\b/i,
  /\btom\s+ford\b/i,
  /\bchristian\s+louboutin\b/i,
  /\bjimmy\s+choo\b/i,
  /\bmanolo\s+blahnik\b/i,
  /\bjacquemus\b/i,
  /\bpol[eè]ne\b/i,
];

export function shouldPerformExternalFashionSearch(rawQuery: string): boolean {
  const clean = rawQuery.trim();
  if (!clean || clean.length < 4) return false;
  if (
    PURE_INTERNAL_APP_PATTERN.test(clean) &&
    !/(chanel|dior|hermes|gucci|prada|parfum|perfume|parfume|brand|film|bioskop|layar\s*lebar|viral|berita|gosip)/i.test(
      clean
    )
  ) {
    return false;
  }
  return EXTERNAL_RESEARCH_PATTERN.test(clean);
}

function normalizeTokenForSearch(token: string): string {
  const lower = token.toLowerCase();
  if (lower === 'parfume' || lower === 'parfums' || lower === 'parfum') return 'perfume';
  if (lower === 'acessories' || lower === 'aksesoris' || lower === 'aksesori') return 'accessories';
  if (lower === 'sepatunya' || lower === 'sepatu') return 'shoes';
  if (lower === 'tas') return 'handbag';
  return token;
}

function buildSearchQueries(rawQuery: string): string[] {
  const queries: string[] = [];
  const seen = new Set<string>();
  const addQ = (q: string) => {
    const clean = q.replace(/\s+/g, ' ').trim();
    const key = clean.toLowerCase();
    if (clean.length >= 3 && !seen.has(key)) {
      seen.add(key);
      queries.push(clean);
    }
  };

  // 1. Extract explicit luxury/fashion brands & iconic items mentioned
  for (const rx of KNOWN_BRAND_OR_ENTITY_PATTERNS) {
    const m = rawQuery.match(rx);
    if (m && m[0]) {
      addQ(m[0]);
    }
  }

  if (/\b(film|bioskop|layar\s+lebar|xxi|cinema\s*21|cgv|cinepolis|sedang\s+tayang)\b/i.test(rawQuery)) {
    addQ('film bioskop Indonesia sedang tayang terbaru 2026');
  } else if (/\b(gosip|artis|seleb|selebriti|infotainment)\b/i.test(rawQuery)) {
    addQ('gosip artis hiburan Indonesia terbaru viral');
  } else if (/\b(viral|berita|trending|heboh|fyp)\b/i.test(rawQuery)) {
    addQ('berita viral Indonesia terbaru trending hari ini');
  } else if (/\b(kejadian\s+unik|aneh\s+tapi\s+nyata|fakta\s+unik)\b/i.test(rawQuery)) {
    addQ('kejadian unik fakta menarik viral Indonesia');
  }

  // 2. Concise core keyword phrase (up to 4 meaningful words)
  const coreWords = rawQuery
    .replace(/[^\p{L}\p{N}\s&-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !INDONESIAN_STOPWORDS.has(w.toLowerCase()))
    .map(normalizeTokenForSearch);

  if (coreWords.length > 0) {
    addQ(coreWords.slice(0, 4).join(' '));
  }
  if (coreWords.length > 4) {
    addQ(coreWords.slice(0, 2).join(' '));
  }
  if (queries.length === 0) {
    addQ(rawQuery.slice(0, 60));
  }

  return queries.slice(0, 3);
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

async function searchWikipedia(lang: 'id' | 'en', query: string): Promise<ExternalResearchSource[]> {
  try {
    const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query
    )}&srlimit=3&utf8=1&format=json`;

    const res = await fetch(searchUrl, {
      headers: { 'User-Agent': 'BunawanAtelierBalqisResearch/1.0' },
      signal: AbortSignal.timeout(3200),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: { search?: Array<{ pageid: number; title: string; snippet: string }> };
    };
    const hits = data?.query?.search || [];
    if (hits.length === 0) return [];

    const pageIds = hits.map((h) => h.pageid).join('|');
    const detailUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts|info&exintro=1&explaintext=1&exchars=460&inprop=url&pageids=${encodeURIComponent(
      pageIds
    )}&format=json`;

    const detailRes = await fetch(detailUrl, {
      headers: { 'User-Agent': 'BunawanAtelierBalqisResearch/1.0' },
      signal: AbortSignal.timeout(3200),
    });
    if (!detailRes.ok) {
      return hits.map((h) => ({
        title: `${h.title} (Wikipedia ${lang.toUpperCase()})`,
        url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/\s+/g, '_'))}`,
        snippet: stripHtml(h.snippet),
      }));
    }

    const detailJson = (await detailRes.json()) as {
      query?: {
        pages?: Record<
          string,
          { pageid: number; title: string; extract?: string; fullurl?: string }
        >;
      };
    };
    const pages = detailJson?.query?.pages || {};
    return hits
      .map((h) => {
        const page = pages[String(h.pageid)];
        const snippet = (page?.extract || stripHtml(h.snippet) || '').trim();
        const url =
          page?.fullurl ||
          `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/\s+/g, '_'))}`;
        return {
          title: `${page?.title || h.title} — Wikipedia`,
          url,
          snippet: snippet.slice(0, 420),
        };
      })
      .filter((item) => Boolean(item.snippet));
  } catch {
    return [];
  }
}

async function searchDuckDuckGoInstant(query: string): Promise<ExternalResearchSource[]> {
  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(
      query
    )}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'BunawanAtelierBalqisResearch/1.0' },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      Heading?: string;
      AbstractText?: string;
      AbstractURL?: string;
      RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
    };

    const list: ExternalResearchSource[] = [];
    if (data.AbstractText && data.AbstractURL) {
      list.push({
        title: data.Heading || query,
        url: data.AbstractURL,
        snippet: data.AbstractText.slice(0, 420),
      });
    }
    if (Array.isArray(data.RelatedTopics)) {
      for (const topic of data.RelatedTopics.slice(0, 2)) {
        if (topic?.Text && topic?.FirstURL && /^https?:\/\//i.test(topic.FirstURL)) {
          list.push({
            title: topic.Text.split(' - ')[0].slice(0, 80),
            url: topic.FirstURL,
            snippet: topic.Text.slice(0, 280),
          });
        }
      }
    }
    return list;
  } catch {
    return [];
  }
}

function decodeDdgRedirect(rawHref: string): string {
  try {
    if (rawHref.includes('uddg=')) {
      const u = new URL(rawHref.startsWith('http') ? rawHref : `https://duckduckgo.com${rawHref}`);
      const target = u.searchParams.get('uddg');
      if (target && /^https?:\/\//i.test(target)) return target;
    }
    if (/^https?:\/\//i.test(rawHref)) return rawHref;
  } catch {
    // ignore
  }
  return '';
}

async function searchDuckDuckGoHtml(query: string): Promise<ExternalResearchSource[]> {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; BunawanAtelierBalqisResearch/1.0; +https://bunawanatelier.local)',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return [];
    const html = await res.text();

    const sources: ExternalResearchSource[] = [];
    const anchorRx = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    const snippetRx = /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;

    const anchors = [...html.matchAll(anchorRx)];
    const snippets = [...html.matchAll(snippetRx)];

    for (let i = 0; i < Math.min(anchors.length, 4); i++) {
      const targetUrl = decodeDdgRedirect(anchors[i][1]);
      const title = stripHtml(anchors[i][2]);
      const snippet = snippets[i] ? stripHtml(snippets[i][1]) : '';
      if (targetUrl && title) {
        sources.push({
          title: title.slice(0, 110),
          url: targetUrl,
          snippet: snippet.slice(0, 360) || title,
        });
      }
    }
    return sources;
  } catch {
    return [];
  }
}

export async function fetchExternalFashionResearch(
  rawQuery: string
): Promise<ExternalFashionResearchResult> {
  const triggered = shouldPerformExternalFashionSearch(rawQuery);
  const queries = buildSearchQueries(rawQuery);
  const primaryQuery = queries[0] || rawQuery.slice(0, 60);
  if (!triggered || queries.length === 0) {
    return { triggered: false, query: primaryQuery, sources: [], contextText: '' };
  }

  const tasks = queries.flatMap((q, idx) =>
    idx === 0
      ? [
          searchDuckDuckGoHtml(q),
          searchWikipedia('id', q),
          searchWikipedia('en', q),
          searchDuckDuckGoInstant(q),
        ]
      : [searchWikipedia('en', q), searchWikipedia('id', q)]
  );

  const settled = await Promise.all(tasks);
  const combined = settled.flat();
  const seenUrls = new Set<string>();
  const uniqueSources: ExternalResearchSource[] = [];

  for (const item of combined) {
    const normalizedUrl = item.url.split('#')[0];
    if (!normalizedUrl || seenUrls.has(normalizedUrl)) continue;
    seenUrls.add(normalizedUrl);
    uniqueSources.push(item);
    if (uniqueSources.length >= 5) break;
  }

  if (uniqueSources.length === 0) {
    return { triggered: true, query: primaryQuery, sources: [], contextText: '' };
  }

  const lines = uniqueSources.map(
    (s, idx) => `${idx + 1}. [${s.title}] (${s.url})\n   Ringkasan: ${s.snippet}`
  );

  const contextText = [
    `[HASIL PENCARIAN & RISET EKSTERNAL BALQIS — Kata Kunci: "${queries.join(' | ')}"]`,
    'Gunakan fakta relevan dari hasil pencarian internet di bawah ini untuk memberikan jawaban yang akurat, up-to-date, seru, dan menghibur (baik seputar berita viral, gosip lokal terbaru, film bioskop Indonesia, kejadian unik, maupun fashion/lifestyle):',
    ...lines,
  ].join('\n');

  return {
    triggered: true,
    query: primaryQuery,
    sources: uniqueSources,
    contextText,
  };
}
