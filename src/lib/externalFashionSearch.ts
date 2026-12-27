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

export interface YouTubeVideoCandidate {
  videoId: string;
  title: string;
  watchUrl: string;
  embedUrl: string;
  thumbnail: string;
  channel: string;
  duration: string;
}

export interface GeocodedPlaceCandidate {
  id: string;
  name: string;
  subtitle: string;
  fullAddress: string;
  lat: number;
  lng: number;
  source: 'gps' | 'nominatim' | 'open-meteo';
}

const SIMPLE_INTERNAL_NAV_ONLY_PATTERN =
  /^(?:(?:tolong|coba|yuk|ayo|balqis|bantu)?\s*)?(?:kembali(?:\s+ke\s+halaman\s+sebelumnya)?|balik\s+dulu|pakai\s+(?:kode\s+)?promo|terapkan\s+promo|unduh\s+qris|download\s+qris|kosongkan\s+keranjang|tutup\s+menu|buka\s+menu|buka\s+(?:keranjang|checkout|booking|daftar\s+pemesan|etalase|preloved|home|beranda|my\s*diary|kalender|login\s*admin)|hentikan\s+navigasi|stop\s+navigasi|bisukan\s+suara|nyalakan\s+suara|main(?:kan)?\s+game\s+(?:onet|tetris|mario|pow|mahjong|othello)|putar\s+musik\s+diary)\b/i;

const SHORT_SOCIAL_GREETING_PATTERN =
  /^(?:hai+|halo+|hi+|hello+|pagi|siang|sore|malam|assalamualaikum|assalamu'alaikum|permisi|makasih|terima\s+kasih|thanks|oke+|ok+|siap|nyanyi+|nyanyiin.*|gombal.*|godain.*|canda.*|jokes?)[!.,?\s]*$/i;

const EXTERNAL_RESEARCH_PATTERN =
  /\b(fashion|stylist|style|mode|tren|trend|couture|haute|branded|brand|desainer|designer|luxury|mewah|maison|house\s+of|authentic|autentik|original|hermes|hermès|birkin|kelly|chanel|dior|louis\s+vuitton|lv|gucci|prada|celine|loewe|saint\s+laurent|ysl|bottega|balenciaga|fendi|valentino|burberry|coach|kate\s+spade|tory\s+burch|michael\s+kors|longchamp|charles\s*&\s*keith|pedro|aldo|zara|uniqlo|mango|versace|givenchy|miu\s+miu|chloe|cartier|tiffany|bvlgari|bulgari|rolex|omega|van\s+cleef|swarovski|pandora|jo\s+malone|diptyque|byredo|le\s+labo|creed|kurkdjian|baccarat|tom\s+ford|lancome|lancôme|jean\s+paul\s+gaultier|nike|adidas|new\s+balance|asics|onitsuka|converse|vans|martens|louboutin|jimmy\s+choo|manolo|roger\s+vivier|ferragamo|jacquemus|polene|polène|goyard|rimowa|accessories|acessories|accessory|aksesoris|aksesori|jewelry|jewellery|jewerly|perhiasan|parfume|parfumes|perfume|parfum|parfums|fragrance|cologne|eau\s+de\s+parfum|edp|edt|extrait|notes\s+parfum|bags|bag|tas|handbag|tote|sling\s+bag|clutch|crossbody|shoes|shoe|sepatu|heels|stiletto|loafers|sneakers|boots|sandal|mules|flats|outfit|ootd|busana|gaun|dress|blazer|hijab|sejarah|asal|perbandingan|bandingkan|beda|perbedaan|rekomendasi|merk|merek|riset|cari(?:kan)?|internet|pencarian\s+luar|gosip|rumor|artis|seleb|selebriti|infotainment|viral|trending|heboh|berita|kabar\s+terbaru|fyp|tiktok|threads|kejadian\s+unik|aneh\s+tapi\s+nyata|fakta|film|bioskop|layar\s+lebar|xxi|cinema\s*21|cgv|cinepolis|sedang\s+tayang|tayang|box\s+office|sinopsis|trailer|tix\s*id|youtube|playlist|video|lagu|musik|cuaca|suhu|hujan|prakiraan|kurs|nilai\s+tukar|dollar|usd|yen|euro|won|wisata|kuliner|restoran|hotel|kafe|cafe|alamat|lokasi|koordinat|kordinat|gps|peta|map|siapa|kapan|dimana|di\s+mana|berapa\s+harga|info(?:rmasi)?|tarik\s+data|data\s+luar|terkini|terbaru|hari\s+ini|2025|2026)\b/i;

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
  'tarik',
  'data',
  'tambahkan',
  'tambah',
  'masukkan',
  'masukin',
  'playlist',
  'map',
  'peta',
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
  if (SHORT_SOCIAL_GREETING_PATTERN.test(clean)) return false;
  if (
    SIMPLE_INTERNAL_NAV_ONLY_PATTERN.test(clean) &&
    !/(chanel|dior|hermes|gucci|prada|parfum|perfume|parfume|brand|film|bioskop|layar\s*lebar|viral|berita|gosip|youtube|playlist|alamat|koordinat|kordinat|gps|cuaca|kurs)/i.test(
      clean
    )
  ) {
    return false;
  }
  return EXTERNAL_RESEARCH_PATTERN.test(clean) || /\?/.test(clean) || clean.split(/\s+/).length >= 5;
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

  const coreWords = rawQuery
    .replace(/[^\p{L}\p{N}\s&-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !INDONESIAN_STOPWORDS.has(w.toLowerCase()))
    .map(normalizeTokenForSearch);

  if (coreWords.length > 0) {
    addQ(coreWords.slice(0, 5).join(' '));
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
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(3800),
    });
    if (!res.ok) return [];
    const html = await res.text();

    const sources: ExternalResearchSource[] = [];
    const anchorRx = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    const snippetRx = /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;

    const anchors = [...html.matchAll(anchorRx)];
    const snippets = [...html.matchAll(snippetRx)];

    for (let i = 0; i < Math.min(anchors.length, 5); i++) {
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

async function searchExternalWeatherOrCurrency(rawQuery: string): Promise<ExternalResearchSource[]> {
  const results: ExternalResearchSource[] = [];
  const lower = rawQuery.toLowerCase();

  if (/\b(kurs|nilai\s+tukar|dollar|usd|yen|jpy|euro|eur|won|krw|sgd|myr)\b/i.test(lower)) {
    try {
      const res = await fetch('https://api.frankfurter.app/latest?from=USD&to=IDR,JPY,EUR,SGD,KRW', {
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          date?: string;
          rates?: Record<string, number>;
        };
        const r = data.rates || {};
        if (r.IDR) {
          const usdIdr = Math.round(r.IDR);
          const sgdIdr = r.SGD ? Math.round(r.IDR / r.SGD) : null;
          const jpyIdr = r.JPY ? Math.round(r.IDR / r.JPY) : null;
          const eurIdr = r.EUR ? Math.round(r.IDR / r.EUR) : null;
          const krwIdr = r.KRW ? (r.IDR / r.KRW).toFixed(1) : null;
          results.push({
            title: `Kurs Mata Uang Live (${data.date || 'Hari Ini'}) — Frankfurter`,
            url: 'https://www.frankfurter.app',
            snippet: [
              `1 USD = Rp ${usdIdr.toLocaleString('id-ID')}`,
              sgdIdr ? `1 SGD = Rp ${sgdIdr.toLocaleString('id-ID')}` : '',
              eurIdr ? `1 EUR = Rp ${eurIdr.toLocaleString('id-ID')}` : '',
              jpyIdr ? `1 JPY = Rp ${jpyIdr.toLocaleString('id-ID')}` : '',
              krwIdr ? `1 KRW = Rp ${krwIdr}` : '',
            ]
              .filter(Boolean)
              .join(' | '),
          });
        }
      }
    } catch {
      // ignore live fx errors
    }
  }

  if (/\b(cuaca|suhu|hujan|prakiraan\s+cuaca)\b/i.test(lower)) {
    try {
      const cityCandidate = rawQuery
        .replace(/\b(bagaimana|gimana|cek|info|tolong|balqis|cuaca|suhu|hujan|prakiraan|di|kota|hari|ini|sekarang|besok)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim() || 'Jakarta';
      const geo = await searchExternalGeocode(cityCandidate);
      const target = geo[0] || {
        name: 'Jakarta',
        lat: -6.1754,
        lng: 106.8272,
      };
      const wRes = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${target.lat}&longitude=${target.lng}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,wind_speed_10m&timezone=auto`,
        { signal: AbortSignal.timeout(3000) }
      );
      if (wRes.ok) {
        const wJson = (await wRes.json()) as {
          current?: {
            temperature_2m?: number;
            relative_humidity_2m?: number;
            apparent_temperature?: number;
            precipitation?: number;
            wind_speed_10m?: number;
          };
        };
        const cur = wJson.current;
        if (cur && typeof cur.temperature_2m === 'number') {
          results.push({
            title: `Cuaca Real-Time ${target.name} — Open-Meteo`,
            url: `https://open-meteo.com/`,
            snippet: `Suhu ${cur.temperature_2m}°C (terasa ${cur.apparent_temperature ?? cur.temperature_2m}°C), kelembapan ${cur.relative_humidity_2m ?? '-'}%, curah hujan ${cur.precipitation ?? 0} mm, angin ${cur.wind_speed_10m ?? 0} km/jam.`,
          });
        }
      }
    } catch {
      // ignore live weather errors
    }
  }

  return results;
}

export function extractYouTubeVideoId(raw: string): string | null {
  const clean = raw.trim();
  if (!clean) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(clean)) return clean;
  try {
    const u = new URL(clean);
    const host = u.hostname.toLowerCase();
    if (host.includes('youtu.be')) {
      const id = u.pathname.replace(/^\/+/, '').split('/')[0];
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
        return /^[A-Za-z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    const m = clean.match(/(?:v=|youtu\.be\/|\/embed\/|\/shorts\/)([A-Za-z0-9_-]{11})/);
    if (m?.[1]) return m[1];
  }
  return null;
}

function extractYouTubePlaylistIdFromRaw(raw: string): string | null {
  const clean = raw.trim();
  if (!clean) return null;
  try {
    const u = new URL(clean);
    const host = u.hostname.toLowerCase();
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      const list = u.searchParams.get('list')?.trim();
      if (list && /^[A-Za-z0-9_-]{10,80}$/.test(list)) return list;
    }
  } catch {
    const m = clean.match(/[?&]list=([A-Za-z0-9_-]{10,80})/);
    if (m?.[1]) return m[1];
  }
  return null;
}

function cleanYouTubeSearchPhrase(rawQuery: string): string {
  return rawQuery
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\bbunawan\s+atelier\b/gi, ' ')
    .replace(
      /\b(tolong|coba|silakan|mohon|balqis|admin|cari(?:kan|in)?|temukan|berikan|kasih|tambahkan|tambah(?:in)?|masukkan|masukin|simpan|putar(?:kan)?|setel|main(?:kan)?|play|link|url|tautan|youtube|yt|ke\s+dalam|ke|di|dalam|playlist|my\s*channel|hiburan|bunawan|atelier|dong|ya|sekarang|tolongin|otomatis|autoplay|auto\s*next|dan|lalu)\b/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function collectYouTubeVideoRenderers(node: unknown, out: YouTubeVideoCandidate[], seenIds: Set<string>): void {
  if (!node || out.length >= 6) return;
  if (Array.isArray(node)) {
    for (const item of node) {
      collectYouTubeVideoRenderers(item, out, seenIds);
      if (out.length >= 6) break;
    }
    return;
  }
  if (typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;
  const renderer = obj.videoRenderer as Record<string, unknown> | undefined;
  if (renderer && typeof renderer.videoId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(renderer.videoId)) {
    const videoId = renderer.videoId;
    if (!seenIds.has(videoId)) {
      const titleObj = renderer.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
      const title =
        titleObj?.runs?.map((r) => r.text || '').join('').trim() ||
        titleObj?.simpleText?.trim() ||
        `Video YouTube ${videoId}`;
      const ownerObj = renderer.ownerText as { runs?: Array<{ text?: string }> } | undefined;
      const channel = ownerObj?.runs?.map((r) => r.text || '').join('').trim() || 'YouTube';
      const lenObj = renderer.lengthText as { simpleText?: string; runs?: Array<{ text?: string }> } | undefined;
      const duration =
        lenObj?.simpleText?.trim() ||
        lenObj?.runs?.map((r) => r.text || '').join('').trim() ||
        'Live / Video';
      seenIds.add(videoId);
      out.push({
        videoId,
        title,
        watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
        embedUrl: `https://www.youtube.com/embed/${videoId}`,
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        channel,
        duration,
      });
    }
  }
  for (const val of Object.values(obj)) {
    if (typeof val === 'object' && val !== null) {
      collectYouTubeVideoRenderers(val, out, seenIds);
      if (out.length >= 6) break;
    }
  }
}

export async function searchExternalYouTube(rawQuery: string): Promise<YouTubeVideoCandidate[]> {
  const directVideoId = extractYouTubeVideoId(rawQuery);
  if (directVideoId) {
    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(
          `https://www.youtube.com/watch?v=${directVideoId}`
        )}&format=json`,
        { signal: AbortSignal.timeout(3000) }
      );
      if (oembedRes.ok) {
        const meta = (await oembedRes.json()) as {
          title?: string;
          author_name?: string;
          thumbnail_url?: string;
        };
        return [
          {
            videoId: directVideoId,
            title: meta.title?.trim() || `Video YouTube ${directVideoId}`,
            watchUrl: `https://www.youtube.com/watch?v=${directVideoId}`,
            embedUrl: `https://www.youtube.com/embed/${directVideoId}`,
            thumbnail: meta.thumbnail_url || `https://i.ytimg.com/vi/${directVideoId}/hqdefault.jpg`,
            channel: meta.author_name?.trim() || 'YouTube',
            duration: 'YouTube',
          },
        ];
      }
    } catch {
      // fall through
    }
    return [
      {
        videoId: directVideoId,
        title: `Video YouTube ${directVideoId}`,
        watchUrl: `https://www.youtube.com/watch?v=${directVideoId}`,
        embedUrl: `https://www.youtube.com/embed/${directVideoId}`,
        thumbnail: `https://i.ytimg.com/vi/${directVideoId}/hqdefault.jpg`,
        channel: 'YouTube',
        duration: 'YouTube',
      },
    ];
  }

  const directPlaylistId = extractYouTubePlaylistIdFromRaw(rawQuery);
  if (directPlaylistId && !directVideoId) {
    const playlistUrl = `https://www.youtube.com/playlist?list=${directPlaylistId}`;
    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(playlistUrl)}&format=json`,
        { signal: AbortSignal.timeout(3000) }
      );
      if (oembedRes.ok) {
        const meta = (await oembedRes.json()) as {
          title?: string;
          author_name?: string;
          thumbnail_url?: string;
        };
        return [
          {
            videoId: directPlaylistId,
            title: meta.title?.trim() || `Playlist YouTube ${directPlaylistId}`,
            watchUrl: playlistUrl,
            embedUrl: `https://www.youtube.com/embed/videoseries?list=${directPlaylistId}`,
            thumbnail: meta.thumbnail_url || '',
            channel: meta.author_name?.trim() || 'YouTube Playlist',
            duration: 'Playlist',
          },
        ];
      }
    } catch {
      // fall through
    }
    return [
      {
        videoId: directPlaylistId,
        title: `Playlist YouTube ${directPlaylistId}`,
        watchUrl: playlistUrl,
        embedUrl: `https://www.youtube.com/embed/videoseries?list=${directPlaylistId}`,
        thumbnail: '',
        channel: 'YouTube Playlist',
        duration: 'Playlist',
      },
    ];
  }

  const query = cleanYouTubeSearchPhrase(rawQuery) || rawQuery.trim().slice(0, 80);
  if (!query) return [];

  const candidates: YouTubeVideoCandidate[] = [];
  const seenIds = new Set<string>();

  try {
    const ytRes = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=id&gl=ID`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36',
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        },
        signal: AbortSignal.timeout(4800),
      }
    );
    if (ytRes.ok) {
      const html = await ytRes.text();
      const markerMatch = html.match(/var\s+ytInitialData\s*=\s*(\{[\s\S]*?\});\s*(?:<\/script>|var\s)/);
      if (markerMatch?.[1]) {
        try {
          const parsed = JSON.parse(markerMatch[1]) as unknown;
          collectYouTubeVideoRenderers(parsed, candidates, seenIds);
        } catch {
          // fallback regex extraction below
        }
      }
      if (candidates.length === 0) {
        const idMatches = [...html.matchAll(/"videoId":"([A-Za-z0-9_-]{11})"/g)];
        for (const m of idMatches) {
          const id = m[1];
          if (!seenIds.has(id)) {
            seenIds.add(id);
            candidates.push({
              videoId: id,
              title: `${query} · YouTube`,
              watchUrl: `https://www.youtube.com/watch?v=${id}`,
              embedUrl: `https://www.youtube.com/embed/${id}`,
              thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
              channel: 'YouTube',
              duration: 'YouTube',
            });
            if (candidates.length >= 4) break;
          }
        }
      }
    }
  } catch {
    // ignore YouTube scrape error and fall back to DuckDuckGo + oEmbed
  }

  if (candidates.length === 0) {
    const ddgSources = await searchDuckDuckGoHtml(`${query} site:youtube.com/watch`);
    for (const src of ddgSources) {
      const vid = extractYouTubeVideoId(src.url);
      if (vid && !seenIds.has(vid)) {
        seenIds.add(vid);
        candidates.push({
          videoId: vid,
          title: src.title.replace(/\s*-\s*YouTube$/i, '').trim() || query,
          watchUrl: `https://www.youtube.com/watch?v=${vid}`,
          embedUrl: `https://www.youtube.com/embed/${vid}`,
          thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
          channel: 'YouTube',
          duration: 'YouTube',
        });
        if (candidates.length >= 4) break;
      }
    }
  }

  if (candidates.length > 0) {
    await Promise.all(
      candidates.slice(0, 3).map(async (item) => {
        if (!item.title || item.title.endsWith('· YouTube') || item.channel === 'YouTube') {
          try {
            const oe = await fetch(
              `https://www.youtube.com/oembed?url=${encodeURIComponent(item.watchUrl)}&format=json`,
              { signal: AbortSignal.timeout(2200) }
            );
            if (oe.ok) {
              const meta = (await oe.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
              if (meta.title) item.title = meta.title.trim();
              if (meta.author_name) item.channel = meta.author_name.trim();
              if (meta.thumbnail_url) item.thumbnail = meta.thumbnail_url;
            }
          } catch {
            // keep candidate metadata
          }
        }
      })
    );
  }

  return candidates;
}

export function parseDirectGpsCoordinates(raw: string): { lat: number; lng: number } | null {
  const clean = raw.trim();
  if (!clean) return null;

  let decoded = clean;
  try {
    decoded = decodeURIComponent(clean.replace(/%21/gi, '!').replace(/%2C/gi, ','));
  } catch {
    decoded = clean.replace(/%21/gi, '!').replace(/%2C/gi, ',');
  }

  const patterns: RegExp[] = [
    // Exact pin coordinates embedded in Google Maps place URLs (!3dLAT!4dLNG)
    /!3d(-?\d{1,2}\.\d{2,})!4d(-?\d{1,3}\.\d{2,})/,
    // Static map preview markers/center params in HTML og:image
    /(?:center|markers)=(?:[^&"']*%7C)?(-?\d{1,2}\.\d{2,}),\s*(-?\d{1,3}\.\d{2,})/i,
    // Query param coordinates (?q=LAT,LNG / ?query=LAT,LNG / ?ll=LAT,LNG / ?destination=LAT,LNG)
    /[?&](?:q|ll|sll|destination|origin|query|center)=(-?\d{1,2}\.\d{2,}),\s*(-?\d{1,3}\.\d{2,})/i,
    // /search/LAT,LNG or /dir/.../LAT,LNG
    /\/maps\/(?:search|place|dir\/[^/]*)\/(-?\d{1,2}\.\d{2,}),\s*(-?\d{1,3}\.\d{2,})/i,
    // Viewport center coordinates in Google Maps URLs (@LAT,LNG)
    /@(-?\d{1,2}\.\d{2,}),\s*(-?\d{1,3}\.\d{2,})/,
    // Labeled coordinates (lat: ..., lng: ...)
    /(?:lat(?:itude)?|lintang)\s*[:=]?\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]+(?:lng|lon|long(?:itude)?|bujur)\s*[:=]?\s*(-?\d{1,3}(?:\.\d+)?)/i,
    // Bare decimal pair (-6.1754, 106.8272)
    /(?:^|[\s,(])(-?\d{1,2}\.\d{2,})\s*[,;\s]+\s*(-?\d{1,3}\.\d{2,})(?:$|[\s,)])/,
  ];

  for (const candidate of [decoded, clean]) {
    for (const rx of patterns) {
      const m = candidate.match(rx);
      if (m?.[1] && m?.[2]) {
        const lat = Number(m[1]);
        const lng = Number(m[2]);
        if (
          Number.isFinite(lat) &&
          Number.isFinite(lng) &&
          lat >= -90 &&
          lat <= 90 &&
          lng >= -180 &&
          lng <= 180 &&
          (Math.abs(lat) > 0.0001 || Math.abs(lng) > 0.0001)
        ) {
          return {
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
          };
        }
      }
    }
  }
  return null;
}

function isPrivateOrDisallowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return true;
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return true;
  if (host.includes(':')) return true;
  return false;
}

function isAllowedGoogleMapsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (isPrivateOrDisallowedHost(host)) return false;
    if (host === 'maps.app.goo.gl') return true;
    if (host === 'goo.gl' && parsed.pathname.toLowerCase().startsWith('/maps')) return true;
    if (/^maps\.google\.[a-z.]{2,}$/.test(host)) return true;
    if (/^(?:www\.)?google\.[a-z.]{2,}$/.test(host) && parsed.pathname.toLowerCase().startsWith('/maps')) {
      return true;
    }
    if (host === 'consent.google.com' || /^consent\.google\.[a-z.]{2,}$/.test(host)) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function cleanGoogleMapsPlaceLabel(raw: string): string | null {
  const cleaned = raw
    .replace(/\s*[-–|·]\s*Google\s+Maps\s*$/i, '')
    .replace(/^Google\s+Maps\s*[-–|·]?\s*/i, '')
    .replace(/\+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || /^google\s+maps$/i.test(cleaned)) return null;
  if (parseDirectGpsCoordinates(cleaned) && /^[-0-9.,\s°'"NSEW]+$/i.test(cleaned)) return null;
  return cleaned.slice(0, 120);
}

function extractHtmlMetaContent(html: string, pattern: RegExp): string | null {
  const match = html.match(pattern);
  if (!match?.[1]) return null;
  return match[1]
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

export function extractGoogleMapsPlaceHintFromUrl(raw: string): {
  url: string;
  placeHint: string | null;
} | null {
  const urlMatch = raw.match(
    /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)\S*/i
  );
  if (!urlMatch?.[0]) return null;
  const matchedUrl = urlMatch[0].replace(/[).,;"'>\]]+$/, '');
  try {
    const u = new URL(matchedUrl);
    const placeMatch = u.pathname.match(/\/maps\/(?:place|search)\/([^/]+)/i);
    if (placeMatch?.[1]) {
      let decoded = placeMatch[1];
      try {
        decoded = decodeURIComponent(decoded.replace(/\+/g, ' '));
      } catch {
        decoded = decoded.replace(/\+/g, ' ');
      }
      const cleaned = cleanGoogleMapsPlaceLabel(decoded);
      if (cleaned) {
        return { url: matchedUrl, placeHint: cleaned };
      }
    }
    const qParam = u.searchParams.get('q') || u.searchParams.get('query');
    if (qParam) {
      const cleanedQ = cleanGoogleMapsPlaceLabel(qParam);
      if (cleanedQ) {
        return { url: matchedUrl, placeHint: cleanedQ };
      }
    }
  } catch {
    // ignore malformed URL parts
  }
  return { url: matchedUrl, placeHint: null };
}

async function resolveSafeGoogleMapsRedirect(initialUrl: string): Promise<{
  finalUrl: string;
  discoveredUrls: string[];
  htmlSnippet: string;
}> {
  const discoveredUrls: string[] = [initialUrl];
  let currentUrl = initialUrl;
  let htmlSnippet = '';

  for (let hop = 0; hop < 5; hop++) {
    if (!isAllowedGoogleMapsUrl(currentUrl)) break;

    const currentParsed = new URL(currentUrl);
    if (currentParsed.hostname.toLowerCase().startsWith('consent.google.')) {
      const continueTarget = currentParsed.searchParams.get('continue');
      if (continueTarget && isAllowedGoogleMapsUrl(continueTarget)) {
        discoveredUrls.push(continueTarget);
        currentUrl = continueTarget;
        continue;
      }
      break;
    }

    const res = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      },
      signal: AbortSignal.timeout(4500),
    });

    if (res.status >= 300 && res.status < 400) {
      const locationHeader = res.headers.get('location');
      if (!locationHeader) break;
      let nextUrl = '';
      try {
        nextUrl = new URL(locationHeader, currentUrl).toString();
      } catch {
        break;
      }
      if (!isAllowedGoogleMapsUrl(nextUrl)) break;
      discoveredUrls.push(nextUrl);
      currentUrl = nextUrl;
      continue;
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) {
      const text = await res.text().catch(() => '');
      htmlSnippet = text.slice(0, 64000);
    }
    break;
  }

  return { finalUrl: currentUrl, discoveredUrls, htmlSnippet };
}

function cleanGeocodeAddressPhrase(raw: string): string {
  return raw
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\b(?:google\s*maps?|googlemap|gmaps?|openstreetmap)\b/gi, ' ')
    .replace(/\b(?:bunawan\s+atelier|bunawan|atelier)\b/gi, ' ')
    .replace(/\b(?:di\s+luar|diluar|luar|sesuai\s+keinginan(?:\s+saya|\s+user)?|daftar\s+peta|peta\s+bawaan|bawaan)\b/gi, ' ')
    .replace(
      /\b(tolong|coba|silakan|mohon|balqis|cari(?:kan|in)?|temukan|telusuri|tambahkan|tambah|masukkan|masukin|pasang|simpan|pin|tandai|tautan|link|url|alamatnya|alamat|lokasinya|lokasi|tempat|tujuan|destinasi|koordinatnya|koordinat|kordinatnya|kordinat|titik|gps|pencarian|dari|ke\s+dalam|dalam|ke|di|pada|map|peta|webapp|aplikasi|navigasi|rute|dan|lalu|arahkan|otomatis|dong|ya|aja|saja)\b/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

export async function searchExternalGeocode(rawQuery: string): Promise<GeocodedPlaceCandidate[]> {
  let effectiveQuery = rawQuery.trim();
  let preferredPlaceName: string | null = null;
  let resolvedFromGoogleMapsUrl = false;
  let resolvedCoordsFromGoogleMaps: { lat: number; lng: number } | null = null;

  const gmapsHint = extractGoogleMapsPlaceHintFromUrl(effectiveQuery);
  if (gmapsHint) {
    resolvedFromGoogleMapsUrl = true;
    if (gmapsHint.placeHint) preferredPlaceName = gmapsHint.placeHint;
    const inlineUrlCoords = parseDirectGpsCoordinates(gmapsHint.url);
    if (inlineUrlCoords) {
      resolvedCoordsFromGoogleMaps = inlineUrlCoords;
      effectiveQuery = `${inlineUrlCoords.lat},${inlineUrlCoords.lng}`;
    } else if (isAllowedGoogleMapsUrl(gmapsHint.url)) {
      try {
        const expanded = await resolveSafeGoogleMapsRedirect(gmapsHint.url);
        for (const candidateUrl of [...expanded.discoveredUrls].reverse()) {
          const hint = extractGoogleMapsPlaceHintFromUrl(candidateUrl);
          if (!preferredPlaceName && hint?.placeHint) {
            preferredPlaceName = hint.placeHint;
          }
          if (!resolvedCoordsFromGoogleMaps) {
            const c = parseDirectGpsCoordinates(candidateUrl);
            if (c) resolvedCoordsFromGoogleMaps = c;
          }
        }
        if (expanded.htmlSnippet) {
          if (!preferredPlaceName) {
            const ogTitle =
              extractHtmlMetaContent(
                expanded.htmlSnippet,
                /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i
              ) ||
              extractHtmlMetaContent(
                expanded.htmlSnippet,
                /<meta[^>]+itemprop=["']name["'][^>]+content=["']([^"']+)["']/i
              ) ||
              extractHtmlMetaContent(expanded.htmlSnippet, /<title[^>]*>([^<]+)<\/title>/i);
            if (ogTitle) {
              preferredPlaceName = cleanGoogleMapsPlaceLabel(ogTitle);
            }
          }
          if (!resolvedCoordsFromGoogleMaps) {
            const ogImage = extractHtmlMetaContent(
              expanded.htmlSnippet,
              /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i
            );
            const htmlCoords =
              (ogImage ? parseDirectGpsCoordinates(ogImage) : null) ||
              parseDirectGpsCoordinates(expanded.htmlSnippet.slice(0, 32000));
            if (htmlCoords) {
              resolvedCoordsFromGoogleMaps = htmlCoords;
            }
          }
        }
        if (resolvedCoordsFromGoogleMaps) {
          effectiveQuery = `${resolvedCoordsFromGoogleMaps.lat},${resolvedCoordsFromGoogleMaps.lng}`;
        } else if (preferredPlaceName) {
          effectiveQuery = preferredPlaceName;
        }
      } catch {
        if (preferredPlaceName) {
          effectiveQuery = preferredPlaceName;
        }
      }
    }
  }

  const directCoords = resolvedCoordsFromGoogleMaps || parseDirectGpsCoordinates(effectiveQuery);
  if (directCoords) {
    let resolvedLabel =
      preferredPlaceName ||
      `Titik GPS (${directCoords.lat.toFixed(5)}, ${directCoords.lng.toFixed(5)})`;
    let subtitle = `Koordinat GPS ${directCoords.lat.toFixed(5)}, ${directCoords.lng.toFixed(5)}`;
    try {
      const revRes = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${directCoords.lat}&lon=${directCoords.lng}&accept-language=id`,
        {
          headers: { 'User-Agent': 'BunawanAtelierMapNav/1.0' },
          signal: AbortSignal.timeout(3000),
        }
      );
      if (revRes.ok) {
        const rev = (await revRes.json()) as { display_name?: string; name?: string };
        if (rev.display_name) {
          const parts = rev.display_name.split(',');
          resolvedLabel =
            preferredPlaceName || rev.name?.trim() || parts[0]?.trim() || resolvedLabel;
          subtitle = `${parts.slice(0, 3).join(', ').trim()} (${directCoords.lat.toFixed(5)}, ${directCoords.lng.toFixed(5)})`;
        }
      }
    } catch {
      // keep coordinate label
    }
    return [
      {
        id: `${resolvedFromGoogleMapsUrl ? 'gmaps' : 'gps'}-${directCoords.lat}-${directCoords.lng}`,
        name: resolvedLabel,
        subtitle,
        fullAddress: subtitle,
        lat: directCoords.lat,
        lng: directCoords.lng,
        source: 'gps',
      },
    ];
  }

  const query =
    preferredPlaceName || cleanGeocodeAddressPhrase(effectiveQuery) || effectiveQuery.slice(0, 100);
  if (query.length < 2) return [];

  try {
    const nomRes = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=5&accept-language=id&q=${encodeURIComponent(
        query
      )}`,
      {
        headers: { 'User-Agent': 'BunawanAtelierMapNav/1.0' },
        signal: AbortSignal.timeout(4200),
      }
    );
    if (nomRes.ok) {
      const items = (await nomRes.json()) as Array<{
        place_id: number;
        display_name: string;
        lat: string;
        lon: string;
      }>;
      if (Array.isArray(items) && items.length > 0) {
        return items
          .map((item) => {
            const lat = Number(Number(item.lat).toFixed(6));
            const lng = Number(Number(item.lon).toFixed(6));
            const parts = item.display_name.split(',');
            const shortName = parts[0]?.trim() || query;
            const subtitle = parts.slice(1, 4).join(', ').trim() || item.display_name;
            return {
              id: `nom-${item.place_id}`,
              name: shortName,
              subtitle,
              fullAddress: item.display_name,
              lat,
              lng,
              source: 'nominatim' as const,
            };
          })
          .filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lng));
      }
    }
  } catch {
    // fallback to Photon / Open-Meteo Geocoding
  }

  try {
    const photonRes = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=5`,
      { signal: AbortSignal.timeout(3500) }
    );
    if (photonRes.ok) {
      const pJson = (await photonRes.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: {
            osm_id?: number;
            name?: string;
            street?: string;
            city?: string;
            state?: string;
            country?: string;
          };
        }>;
      };
      const features = Array.isArray(pJson.features) ? pJson.features : [];
      if (features.length > 0) {
        const mapped = features
          .map((f, idx): GeocodedPlaceCandidate | null => {
            const coords = f.geometry?.coordinates;
            if (!coords || coords.length < 2) return null;
            const lng = Number(Number(coords[0]).toFixed(6));
            const lat = Number(Number(coords[1]).toFixed(6));
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            const pr = f.properties || {};
            const name = pr.name || pr.street || pr.city || query;
            const subtitle =
              [pr.street, pr.city, pr.state, pr.country].filter(Boolean).join(', ') || query;
            return {
              id: `ph-${pr.osm_id ?? idx}-${Date.now()}`,
              name,
              subtitle,
              fullAddress: `${name}, ${subtitle}`,
              lat,
              lng,
              source: 'nominatim',
            };
          })
          .filter((item): item is GeocodedPlaceCandidate => item !== null);
        if (mapped.length > 0) return mapped;
      }
    }
  } catch {
    // fallback to Open-Meteo Geocoding
  }

  try {
    const omRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        query
      )}&count=5&language=id&format=json`,
      { signal: AbortSignal.timeout(3500) }
    );
    if (omRes.ok) {
      const omJson = (await omRes.json()) as {
        results?: Array<{
          id?: number;
          name: string;
          admin1?: string;
          country?: string;
          latitude: number;
          longitude: number;
        }>;
      };
      if (Array.isArray(omJson.results) && omJson.results.length > 0) {
        return omJson.results.map((r, idx) => {
          const subtitle = [r.admin1, r.country].filter(Boolean).join(', ') || query;
          return {
            id: `om-${r.id ?? idx}-${Date.now()}`,
            name: r.name,
            subtitle,
            fullAddress: `${r.name}, ${subtitle}`,
            lat: Number(r.latitude.toFixed(6)),
            lng: Number(r.longitude.toFixed(6)),
            source: 'open-meteo' as const,
          };
        });
      }
    }
  } catch {
    // ignore geocoding fallback errors
  }

  return [];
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

  const tasks = [
    searchExternalWeatherOrCurrency(rawQuery),
    ...queries.flatMap((q, idx) =>
      idx === 0
        ? [
            searchDuckDuckGoHtml(q),
            searchWikipedia('id', q),
            searchWikipedia('en', q),
            searchDuckDuckGoInstant(q),
          ]
        : [searchWikipedia('en', q), searchWikipedia('id', q)]
    ),
  ];

  const settled = await Promise.all(tasks);
  const combined = settled.flat();
  const seenUrls = new Set<string>();
  const uniqueSources: ExternalResearchSource[] = [];

  for (const item of combined) {
    const normalizedUrl = item.url.split('#')[0];
    if (!normalizedUrl || seenUrls.has(normalizedUrl)) continue;
    seenUrls.add(normalizedUrl);
    uniqueSources.push(item);
    if (uniqueSources.length >= 6) break;
  }

  if (uniqueSources.length === 0) {
    return { triggered: true, query: primaryQuery, sources: [], contextText: '' };
  }

  const lines = uniqueSources.map(
    (s, idx) => `${idx + 1}. [${s.title}] (${s.url})\n   Ringkasan: ${s.snippet}`
  );

  const contextText = [
    `[HASIL PENCARIAN & PENARIKAN DATA EKSTERNAL LIVE — Kata Kunci: "${queries.join(' | ')}"]`,
    'Gunakan data faktual eksternal terbaru di bawah ini untuk menjawab pertanyaan pengguna secara akurat, segar, elegan, sopan, dan tetap jenaka menghibur khas Balqis:',
    ...lines,
  ].join('\n');

  return {
    triggered: true,
    query: primaryQuery,
    sources: uniqueSources,
    contextText,
  };
}
