import type {
  AdminTab,
  CategoryId,
  DailyAgendaCategory,
  DailyAgendaPriority,
  DiaryMediaType,
  MovieItem,
  PrelovedItem,
  Product,
  ScreenId,
  ScreenParams,
  TvChannelItem,
  WebappThemeId,
} from '../types/atelier';

export type HiburanGameId = 'onet' | 'tetris' | 'mario' | 'pow' | 'mahjong' | 'othello';

export interface BalqisTempYouTubeVideo {
  title: string;
  streamUrl: string;
  poster?: string;
  duration?: string;
  genre?: string;
  desc?: string;
}

export type BalqisUiEventType =
  | { type: 'hiburan-control'; mode?: 'movies' | 'tv' | 'games' | 'songs'; gameId?: HiburanGameId; tvCategory?: string; tvChannelId?: number; movieId?: number; tempVideo?: BalqisTempYouTubeVideo; movieAction?: 'play' | 'pause' | 'next' | 'prev'; autoPlayNext?: boolean }
  | { type: 'checkout-control'; payMode?: 'bank' | 'qris'; downloadQris?: boolean; copyRek?: boolean; captureGps?: boolean; submitOrder?: boolean }
  | { type: 'cart-control'; applyPromo?: string; openCheckout?: boolean }
  | { type: 'detail-control'; addToCart?: boolean; qty?: number; toggleFavorite?: boolean }
  | { type: 'preloved-control'; category?: string }
  | { type: 'map-control'; action: 'start-nav' | 'stop-nav' | 'center-gps' | 'mute-voice' | 'unmute-voice' | 'toggle-voice' | 'select-dest'; travelMode?: 'driving' | 'motorcycle' | 'walking'; category?: 'all' | 'butik' | 'domestik' | 'mancanegara' | 'spot'; destId?: string; destLat?: number; destLng?: number; destName?: string; startNav?: boolean }
  | { type: '3d-control'; autoSpin?: boolean; step?: 1 | -1; category?: 'all' | 'evening' | 'tailored' | 'modest' }
  | { type: 'diary-control'; action: 'toggle-music' | 'play-music' | 'stop-music' | 'set-filter'; mediaFilter?: 'all' | DiaryMediaType }
  | { type: 'kalender-control'; action: 'today' | 'set-filter' | 'next-month' | 'prev-month'; filter?: string }
  | { type: 'agenda-control'; action: 'refresh' | 'open-new'; date?: string }
  | { type: 'post-trip-control'; action: 'open-upload' | 'capture-gps' }
  | { type: 'download-apk-control'; action: 'request-all-permissions' | 'copy-apk-link' | 'copy-ios-link' }
  | { type: 'home-control'; objectKey?: 'wanita' | 'cake' | 'pony'; labelsVisible?: boolean }
  | { type: 'admin-control'; tab: AdminTab }
  | { type: 'camera-control'; action: 'open' | 'close'; mode?: 'photo' | 'qr'; facing?: 'user' | 'environment' }
  | { type: 'ai-control'; action: 'clear-chat' };

export type BalqisUniversalAction =
  | {
      type: 'navigate';
      screen: ScreenId;
      params?: ScreenParams;
      label?: string;
    }
  | {
      type: 'go-back';
      fallback?: ScreenId;
    }
  | {
      type: 'toggle-bottom-nav';
      open?: boolean | 'toggle';
    }
  | {
      type: 'add-to-cart';
      productId?: number;
      prelovedId?: number;
      query?: string;
      variant?: string;
      qty?: number;
      openCart?: boolean;
    }
  | {
      type: 'update-cart-qty';
      query?: string;
      delta: number;
    }
  | {
      type: 'remove-cart-item';
      query?: string;
      clearAll?: boolean;
    }
  | {
      type: 'apply-promo';
      code: string;
      openCart?: boolean;
    }
  | {
      type: 'toggle-favorite';
      productId?: number;
      query?: string;
    }
  | {
      type: 'set-theme';
      themeId: WebappThemeId;
    }
  | {
      type: 'toggle-standby';
      active?: boolean | 'toggle';
    }
  | {
      type: 'play-youtube';
      movieId?: number;
      query?: string;
      streamUrl?: string;
    }
  | {
      type: 'switch-ai-engine';
      preferredModel?: 'xai-grok' | 'openrouter' | 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
      reason?: 'voice-inaudible' | 'user-request';
    }
  | {
      type: 'handoff-to-balqis';
      reason?: string;
    }
  | {
      type: 'handoff-to-buna';
      reason?: string;
    }
  | {
      type: 'add-youtube-playlist';
      query?: string;
      queries?: string[];
      title?: string;
      streamUrl?: string;
      genre?: string;
      duration?: string;
      poster?: string;
      desc?: string;
      openHiburan?: boolean;
      autoPlay?: boolean;
    }
  | {
      type: 'add-song-playlist';
      query?: string;
      title?: string;
      artist?: string;
      audioUrl?: string;
      coverUrl?: string;
      duration?: string;
      genre?: string;
      openHiburan?: boolean;
      autoPlay?: boolean;
    }
  | {
      type: 'control-song';
      command: 'play' | 'pause' | 'toggle' | 'stop' | 'next' | 'prev';
      songId?: number;
      query?: string;
      openHiburan?: boolean;
    }
  | {
      type: 'add-map-destination';
      name?: string;
      subtitle?: string;
      query?: string;
      lat?: number;
      lng?: number;
      openMap?: boolean;
      startNav?: boolean;
    }
  | {
      type: 'open-camera';
      mode?: 'photo' | 'qr';
      facing?: 'user' | 'environment';
      close?: boolean;
    }
  | {
      type: 'admin-command';
      command:
        | 'validate-order'
        | 'delete-order'
        | 'read-notifications'
        | 'refresh-analytics'
        | 'toggle-product'
        | 'update-product-price'
        | 'set-tax'
        | 'toggle-demo-data'
        | 'sync-now';
      orderId?: string;
      productId?: number;
      query?: string;
      active?: boolean;
      price?: number;
      enabled?: boolean;
      ratePercent?: number;
    }
  | {
      type: 'agenda-create';
      title: string;
      date?: string;
      startTime?: string;
      endTime?: string;
      category?: DailyAgendaCategory;
      priority?: DailyAgendaPriority;
      location?: string;
      notes?: string;
      visibility?: 'pribadi' | 'tim';
      openAgenda?: boolean;
    }
  | {
      type: 'ui-event';
      screen?: ScreenId;
      params?: ScreenParams;
      event: BalqisUiEventType;
    };

const BALQIS_UI_EVENT_NAME = 'balqis-ui-action';

export function dispatchBalqisUiAction(event: BalqisUiEventType): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<BalqisUiEventType>(BALQIS_UI_EVENT_NAME, { detail: event }));
}

export function subscribeBalqisUiAction(
  handler: (event: BalqisUiEventType) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (evt: Event) => {
    const custom = evt as CustomEvent<BalqisUiEventType>;
    if (custom?.detail) {
      handler(custom.detail);
    }
  };
  window.addEventListener(BALQIS_UI_EVENT_NAME, listener as EventListener);
  return () => {
    window.removeEventListener(BALQIS_UI_EVENT_NAME, listener as EventListener);
  };
}

const VALID_SCREENS = new Set<ScreenId>([
  'home',
  'etalase',
  'detail',
  'preloved',
  'cart',
  'checkout',
  'pemesan',
  'booking',
  'jastip',
  'mytrip',
  'komentar',
  'hiburan',
  'live-streaming',
  '3d-showroom',
  'ai-assistant',
  'download-apk',
  'my-diary',
  'kalender',
  'post-trip',
  'map-nav',
  'login-admin',
  'admin',
]);

const VALID_THEMES = new Set<WebappThemeId>([
  'royal-atelier',
  'kebaya-joglo-pink',
  'sakura-blush-pink',
  'kebaya-joglo-champagne',
  'hijab-modern-luxury',
  'hijab-karir-office',
  'non-hijab-karir-office',
  'paris-haute-couture',
  'korean-street-chic',
  'resort-old-money',
]);

const VALID_GAMES = new Set<HiburanGameId>([
  'onet',
  'tetris',
  'mario',
  'pow',
  'mahjong',
  'othello',
]);

/**
 * Parses optional [[BALQIS_ACTION:{...}]] directives emitted by AI responses
 * and strips the hidden control markers cleanly before UI rendering & TTS.
 */
export function extractBalqisActionsFromReply(
  rawReply: string,
  catalog?: {
    products?: Product[];
    preloved?: PrelovedItem[];
    movies?: MovieItem[];
    tvChannels?: TvChannelItem[];
  }
): { cleanText: string; actions: BalqisUniversalAction[] } {
  if (!rawReply) return { cleanText: '', actions: [] };

  const actions: BalqisUniversalAction[] = [];
  const tagRegex = /\[\[BALQIS_ACTION:([\s\S]*?)\]\]/gi;

  const cleanText = rawReply
    .replace(tagRegex, (_full, jsonPart: string) => {
      try {
        const parsed = JSON.parse(jsonPart.trim()) as Record<string, unknown>;
        const act = convertJsonToBalqisAction(parsed, catalog);
        if (act) actions.push(act);
      } catch {
        // Ignore malformed directive tags gracefully
      }
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanText, actions };
}

function convertJsonToBalqisAction(
  obj: Record<string, unknown>,
  catalog?: {
    products?: Product[];
    preloved?: PrelovedItem[];
    movies?: MovieItem[];
    tvChannels?: TvChannelItem[];
  }
): BalqisUniversalAction | null {
  const kind = String(obj.type || obj.action || '').trim().toLowerCase();
  if (!kind) return null;

  if (kind === 'navigate' || kind === 'open_screen') {
    const rawScreen = String(obj.screen || '').trim() as ScreenId;
    if (!VALID_SCREENS.has(rawScreen)) return null;
    const params: ScreenParams = {};
    if (typeof obj.cat === 'string') params.cat = obj.cat as CategoryId;
    if (typeof obj.sub === 'string') params.sub = obj.sub;
    if (typeof obj.query === 'string') params.query = obj.query;
    if (typeof obj.productId === 'number') params.productId = obj.productId;
    if (typeof obj.tripKey === 'string') params.tripKey = obj.tripKey;
    if (typeof obj.hiburanMode === 'string') {
      if (
        obj.hiburanMode === 'movies' ||
        obj.hiburanMode === 'tv' ||
        obj.hiburanMode === 'games' ||
        obj.hiburanMode === 'songs'
      ) {
        params.hiburanMode = obj.hiburanMode;
      }
    }
    if (typeof obj.gameId === 'string' && VALID_GAMES.has(obj.gameId as HiburanGameId)) {
      params.gameId = obj.gameId as HiburanGameId;
    }
    if (typeof obj.tvCategory === 'string') params.tvCategory = obj.tvCategory;
    if (typeof obj.adminTab === 'string') params.adminTab = obj.adminTab as AdminTab;
    if (typeof obj.aiMode === 'string' && (obj.aiMode === 'text' || obj.aiMode === 'live')) {
      params.aiMode = obj.aiMode;
    }
    if (obj.navAutoStart === true) params.navAutoStart = true;
    if (typeof obj.destLat === 'number') params.destLat = obj.destLat;
    if (typeof obj.destLng === 'number') params.destLng = obj.destLng;
    if (typeof obj.destName === 'string') params.destName = obj.destName;
    if (obj.autoPlay === true) params.autoPlay = true;

    return {
      type: 'navigate',
      screen: rawScreen,
      params,
      label: typeof obj.label === 'string' ? obj.label : undefined,
    };
  }

  if (kind === 'go_back' || kind === 'back') {
    return { type: 'go-back' };
  }

  if (kind === 'open_product' || kind === 'view_product' || kind === 'detail_product') {
    const rawId = typeof obj.productId === 'number' ? obj.productId : Number(obj.id);
    if (Number.isFinite(rawId) && rawId > 0) {
      return {
        type: 'navigate',
        screen: 'detail',
        params: { productId: rawId },
        label: typeof obj.label === 'string' ? obj.label : 'Detail Produk',
      };
    }
    const q = typeof obj.query === 'string' ? obj.query.trim() : '';
    const hit = q
      ? catalog?.products?.find((p) => p.active && p.name.toLowerCase().includes(q.toLowerCase()))
      : undefined;
    if (hit) {
      return {
        type: 'navigate',
        screen: 'detail',
        params: { productId: hit.id },
        label: hit.name,
      };
    }
    if (q) {
      return {
        type: 'navigate',
        screen: 'etalase',
        params: { query: q },
        label: `Cari ${q}`,
      };
    }
    return null;
  }

  if (kind === 'search_products' || kind === 'find_product' || kind === 'search_catalog') {
    const params: ScreenParams = {};
    if (typeof obj.cat === 'string' && obj.cat.trim()) params.cat = obj.cat.trim() as CategoryId;
    if (typeof obj.sub === 'string' && obj.sub.trim()) params.sub = obj.sub.trim();
    if (typeof obj.query === 'string' && obj.query.trim()) params.query = obj.query.trim();
    return {
      type: 'navigate',
      screen: 'etalase',
      params,
      label: params.query ? `Etalase · ${params.query}` : 'Etalase Produk',
    };
  }

  if (kind === 'add_to_cart') {
    return {
      type: 'add-to-cart',
      productId: typeof obj.productId === 'number' ? obj.productId : undefined,
      prelovedId: typeof obj.prelovedId === 'number' ? obj.prelovedId : undefined,
      query: typeof obj.query === 'string' ? obj.query : typeof obj.name === 'string' ? obj.name : undefined,
      variant: typeof obj.variant === 'string' && obj.variant.trim() ? obj.variant.trim() : undefined,
      qty: typeof obj.qty === 'number' ? Math.max(1, Math.min(20, Math.round(obj.qty))) : 1,
      openCart: Boolean(obj.openCart),
    };
  }

  if (kind === 'update_cart_qty' || kind === 'change_cart_qty') {
    const delta = typeof obj.delta === 'number' && Number.isFinite(obj.delta) ? Math.round(obj.delta) : 1;
    if (delta === 0) return null;
    return {
      type: 'update-cart-qty',
      query: typeof obj.query === 'string' ? obj.query.trim() : typeof obj.name === 'string' ? obj.name.trim() : undefined,
      delta: Math.max(-20, Math.min(20, delta)),
    };
  }

  if (kind === 'remove_cart_item' || kind === 'remove_from_cart' || kind === 'clear_cart') {
    return {
      type: 'remove-cart-item',
      query: typeof obj.query === 'string' ? obj.query.trim() : typeof obj.name === 'string' ? obj.name.trim() : undefined,
      clearAll: kind === 'clear_cart' || Boolean(obj.clearAll),
    };
  }

  if (kind === 'cart_total' || kind === 'check_cart' || kind === 'show_cart') {
    return {
      type: 'navigate',
      screen: 'cart',
      label: 'Lihat Keranjang & Total',
    };
  }

  if (kind === 'apply_promo') {
    const code = typeof obj.code === 'string' && obj.code.trim() ? obj.code.trim().toUpperCase() : 'BUNAWAN10';
    return { type: 'apply-promo', code, openCart: obj.openCart !== false };
  }

  if (kind === 'set_theme') {
    const rawTheme = String(obj.themeId || '').trim() as WebappThemeId;
    if (!VALID_THEMES.has(rawTheme)) return null;
    return { type: 'set-theme', themeId: rawTheme };
  }

  if (kind === 'toggle_favorite' || kind === 'favorite') {
    return {
      type: 'toggle-favorite',
      productId: typeof obj.productId === 'number' ? obj.productId : undefined,
      query: typeof obj.query === 'string' ? obj.query : undefined,
    };
  }

  if (kind === 'download_qris') {
    return {
      type: 'ui-event',
      screen: 'checkout',
      params: { autoAction: 'download-qris' },
      event: { type: 'checkout-control', payMode: 'qris', downloadQris: true },
    };
  }

  if (kind === 'play_game') {
    const g = String(obj.gameId || 'onet').toLowerCase() as HiburanGameId;
    const gameId = VALID_GAMES.has(g) ? g : 'onet';
    return {
      type: 'ui-event',
      screen: 'hiburan',
      params: { hiburanMode: 'games', gameId },
      event: { type: 'hiburan-control', mode: 'games', gameId },
    };
  }

  if (kind === 'play_tv') {
    const query = typeof obj.query === 'string' ? obj.query.toLowerCase() : '';
    const tvMatch = query
      ? catalog?.tvChannels?.find(
          (c) => c.published && (c.name.toLowerCase().includes(query) || c.category.toLowerCase().includes(query))
        )
      : undefined;
    return {
      type: 'ui-event',
      screen: 'hiburan',
      params: {
        hiburanMode: 'tv',
        tvChannelId: tvMatch?.id,
        tvCategory: typeof obj.tvCategory === 'string' ? obj.tvCategory : undefined,
        autoPlay: true,
      },
      event: {
        type: 'hiburan-control',
        mode: 'tv',
        tvChannelId: tvMatch?.id,
        tvCategory: typeof obj.tvCategory === 'string' ? obj.tvCategory : undefined,
      },
    };
  }

  if (kind === 'play_music_diary') {
    return {
      type: 'ui-event',
      screen: 'my-diary',
      params: { autoAction: 'play-music' },
      event: { type: 'diary-control', action: 'play-music' },
    };
  }

  if (kind === 'start_navigation') {
    return {
      type: 'ui-event',
      screen: 'map-nav',
      params: { navAutoStart: true },
      event: { type: 'map-control', action: 'start-nav' },
    };
  }

  if (kind === 'stop_navigation') {
    return {
      type: 'ui-event',
      screen: 'map-nav',
      event: { type: 'map-control', action: 'stop-nav' },
    };
  }

  if (kind === 'add_youtube_playlist' || kind === 'add_youtube_movie' || kind === 'add_playlist') {
    const streamUrl =
      typeof obj.streamUrl === 'string'
        ? obj.streamUrl.trim()
        : typeof obj.url === 'string'
          ? obj.url.trim()
          : undefined;
    const title = typeof obj.title === 'string' ? obj.title.trim() : undefined;
    const query = typeof obj.query === 'string' ? obj.query.trim() : title;
    const queries = Array.isArray(obj.queries)
      ? obj.queries
          .filter((item): item is string => typeof item === 'string' && item.trim().length >= 2)
          .map((item) => item.trim())
          .slice(0, 5)
      : undefined;
    if (!streamUrl && !query && (!queries || queries.length === 0)) return null;
    return {
      type: 'add-youtube-playlist',
      query,
      queries: queries && queries.length > 0 ? queries : undefined,
      title,
      streamUrl,
      genre: typeof obj.genre === 'string' ? obj.genre.trim() : 'Musik / Hiburan',
      duration: typeof obj.duration === 'string' ? obj.duration.trim() : 'YouTube',
      poster: typeof obj.poster === 'string' ? obj.poster.trim() : undefined,
      desc: typeof obj.desc === 'string' ? obj.desc.trim() : undefined,
      openHiburan: obj.openHiburan !== false,
      autoPlay: obj.autoPlay !== false,
    };
  }

  if (kind === 'add_song_playlist' || kind === 'add_song' || kind === 'add_mp3') {
    const audioUrl =
      typeof obj.audioUrl === 'string'
        ? obj.audioUrl.trim()
        : typeof obj.url === 'string'
          ? obj.url.trim()
          : undefined;
    const title = typeof obj.title === 'string' ? obj.title.trim() : undefined;
    const query = typeof obj.query === 'string' ? obj.query.trim() : title;
    if (!audioUrl && !query) return null;
    return {
      type: 'add-song-playlist',
      query,
      title,
      artist: typeof obj.artist === 'string' ? obj.artist.trim() : undefined,
      audioUrl,
      coverUrl: typeof obj.coverUrl === 'string' ? obj.coverUrl.trim() : undefined,
      duration: typeof obj.duration === 'string' ? obj.duration.trim() : undefined,
      genre: typeof obj.genre === 'string' ? obj.genre.trim() : 'Musik',
      openHiburan: Boolean(obj.openHiburan),
      autoPlay: obj.autoPlay !== false,
    };
  }

  if (kind === 'control_song' || kind === 'play_song' || kind === 'play_mp3') {
    const rawCmd = String(obj.command || (kind === 'play_song' || kind === 'play_mp3' ? 'play' : 'toggle')).toLowerCase();
    const command: 'play' | 'pause' | 'toggle' | 'stop' | 'next' | 'prev' =
      rawCmd === 'pause' ||
      rawCmd === 'toggle' ||
      rawCmd === 'stop' ||
      rawCmd === 'next' ||
      rawCmd === 'prev'
        ? rawCmd
        : 'play';
    return {
      type: 'control-song',
      command,
      songId: typeof obj.songId === 'number' ? obj.songId : undefined,
      query: typeof obj.query === 'string' ? obj.query.trim() : undefined,
      openHiburan: Boolean(obj.openHiburan),
    };
  }

  if (kind === 'add_map_destination' || kind === 'add_map_pin' || kind === 'add_map_gps') {
    const lat = typeof obj.lat === 'number' && Number.isFinite(obj.lat) ? obj.lat : undefined;
    const lng = typeof obj.lng === 'number' && Number.isFinite(obj.lng) ? obj.lng : undefined;
    const name = typeof obj.name === 'string' ? obj.name.trim() : undefined;
    const subtitle = typeof obj.subtitle === 'string' ? obj.subtitle.trim() : undefined;
    const query =
      typeof obj.query === 'string'
        ? obj.query.trim()
        : typeof obj.address === 'string'
          ? obj.address.trim()
          : name;
    if ((lat === undefined || lng === undefined) && !query) return null;
    return {
      type: 'add-map-destination',
      name,
      subtitle,
      query,
      lat,
      lng,
      openMap: obj.openMap !== false,
      startNav: Boolean(obj.startNav),
    };
  }

  if (kind === 'clear_chat_history' || kind === 'clear_chat') {
    return {
      type: 'ui-event',
      event: { type: 'ai-control', action: 'clear-chat' },
    };
  }

  if (kind === 'play_youtube' || kind === 'play_music_youtube' || kind === 'play_playlist') {
    return {
      type: 'play-youtube',
      movieId: typeof obj.movieId === 'number' ? obj.movieId : undefined,
      query: typeof obj.query === 'string' ? obj.query.trim() : typeof obj.title === 'string' ? obj.title.trim() : undefined,
      streamUrl: typeof obj.streamUrl === 'string' ? obj.streamUrl.trim() : undefined,
    };
  }

  if (kind === 'switch_ai_engine' || kind === 'switch_engine' || kind === 'ganti_engine') {
    const rawModel = String(obj.model || obj.preferredModel || '').trim();
    const preferredModel =
      rawModel === 'xai-grok' ||
      rawModel === 'openrouter' ||
      rawModel === 'gemini-4-hydrogen' ||
      rawModel === 'gemini-3.5-flash-lite'
        ? rawModel
        : undefined;
    return {
      type: 'switch-ai-engine',
      preferredModel,
      reason: obj.reason === 'user-request' ? 'user-request' : 'voice-inaudible',
    };
  }

  if (
    kind === 'handoff_to_balqis' ||
    kind === 'handoff_balqis' ||
    kind === 'hand_off_to_balqis' ||
    kind === 'switch_to_balqis'
  ) {
    return {
      type: 'handoff-to-balqis',
      reason: typeof obj.reason === 'string' && obj.reason.trim() ? obj.reason.trim().slice(0, 120) : undefined,
    };
  }

  if (
    kind === 'handoff_to_buna' ||
    kind === 'handoff_buna' ||
    kind === 'hand_off_to_buna' ||
    kind === 'switch_to_buna'
  ) {
    return {
      type: 'handoff-to-buna',
      reason: typeof obj.reason === 'string' && obj.reason.trim() ? obj.reason.trim().slice(0, 120) : undefined,
    };
  }

  if (kind === 'open_camera' || kind === 'camera') {
    const mode: 'photo' | 'qr' = obj.mode === 'qr' ? 'qr' : 'photo';
    const facing: 'user' | 'environment' = obj.facing === 'user' ? 'user' : 'environment';
    return {
      type: 'open-camera',
      mode,
      facing,
      close: Boolean(obj.close),
    };
  }

  if (kind === 'close_camera') {
    return { type: 'open-camera', close: true };
  }

  if (kind === 'admin_tab' || kind === 'open_admin_tab' || kind === 'open_staff' || kind === 'open_mitra') {
    const rawTab = String(obj.tab || obj.adminTab || 'orders').trim() as AdminTab;
    return {
      type: 'ui-event',
      screen: 'admin',
      params: { adminTab: rawTab },
      event: { type: 'admin-control', tab: rawTab },
    };
  }

  if (kind === 'admin_validate_order' || kind === 'validate_order') {
    const orderId = typeof obj.orderId === 'string' ? obj.orderId.trim().toUpperCase() : undefined;
    if (!orderId) return null;
    return {
      type: 'admin-command',
      command: 'validate-order',
      orderId,
    };
  }

  if (kind === 'admin_delete_order' || kind === 'delete_order') {
    const orderId = typeof obj.orderId === 'string' ? obj.orderId.trim().toUpperCase() : undefined;
    if (!orderId) return null;
    return {
      type: 'admin-command',
      command: 'delete-order',
      orderId,
    };
  }

  if (kind === 'admin_read_notifications' || kind === 'read_admin_notifications') {
    return {
      type: 'admin-command',
      command: 'read-notifications',
    };
  }

  if (kind === 'admin_refresh_analytics' || kind === 'refresh_analytics') {
    return {
      type: 'admin-command',
      command: 'refresh-analytics',
    };
  }

  if (kind === 'admin_toggle_product' || kind === 'toggle_product') {
    return {
      type: 'admin-command',
      command: 'toggle-product',
      productId: typeof obj.productId === 'number' ? obj.productId : undefined,
      query: typeof obj.query === 'string' ? obj.query.trim() : undefined,
      active: typeof obj.active === 'boolean' ? obj.active : undefined,
    };
  }

  if (kind === 'admin_update_product_price' || kind === 'update_product_price') {
    const price = Number(obj.price);
    if (!Number.isFinite(price) || price <= 0) return null;
    return {
      type: 'admin-command',
      command: 'update-product-price',
      productId: typeof obj.productId === 'number' ? obj.productId : undefined,
      query: typeof obj.query === 'string' ? obj.query.trim() : undefined,
      price: Math.round(price),
    };
  }

  if (kind === 'admin_set_tax' || kind === 'set_tax') {
    const rate = typeof obj.ratePercent === 'number' && Number.isFinite(obj.ratePercent)
      ? Math.max(0, Math.min(50, obj.ratePercent))
      : undefined;
    return {
      type: 'admin-command',
      command: 'set-tax',
      enabled: typeof obj.enabled === 'boolean' ? obj.enabled : undefined,
      ratePercent: rate,
    };
  }

  if (kind === 'admin_toggle_demo_data' || kind === 'toggle_demo_data') {
    return {
      type: 'admin-command',
      command: 'toggle-demo-data',
      enabled: Boolean(obj.enabled),
    };
  }

  if (kind === 'admin_sync' || kind === 'sync_admin_now') {
    return {
      type: 'admin-command',
      command: 'sync-now',
    };
  }

  if (kind === 'agenda_create' || kind === 'add_agenda' || kind === 'create_agenda') {
    const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 120) : '';
    if (!title) return null;
    const validCats = new Set<DailyAgendaCategory>([
      'meeting',
      'tugas',
      'fitting',
      'followup',
      'pengiriman',
      'konten',
      'pribadi',
      'lainnya',
    ]);
    const validPrio = new Set<DailyAgendaPriority>(['rendah', 'normal', 'tinggi']);
    const rawCat = typeof obj.category === 'string' ? (obj.category.trim().toLowerCase() as DailyAgendaCategory) : 'lainnya';
    const rawPrio = typeof obj.priority === 'string' ? (obj.priority.trim().toLowerCase() as DailyAgendaPriority) : 'normal';
    const rawDate = typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date.trim()) ? obj.date.trim() : undefined;
    const rawStart = typeof obj.startTime === 'string' && /^\d{2}:\d{2}$/.test(obj.startTime.trim()) ? obj.startTime.trim() : undefined;
    const rawEnd = typeof obj.endTime === 'string' && /^\d{2}:\d{2}$/.test(obj.endTime.trim()) ? obj.endTime.trim() : undefined;
    return {
      type: 'agenda-create',
      title,
      date: rawDate,
      startTime: rawStart,
      endTime: rawEnd,
      category: validCats.has(rawCat) ? rawCat : 'lainnya',
      priority: validPrio.has(rawPrio) ? rawPrio : 'normal',
      location: typeof obj.location === 'string' ? obj.location.trim().slice(0, 140) : undefined,
      notes: typeof obj.notes === 'string' ? obj.notes.trim().slice(0, 500) : undefined,
      visibility: obj.visibility === 'tim' ? 'tim' : 'pribadi',
      openAgenda: obj.openAgenda !== false,
    };
  }

  return null;
}

const BUNA_TO_BALQIS_HANDOFF_REGEX =
  /(?:f\.\s*purchase\s+handoff|(?:arahkan|teruskan|sambungkan|sambungin|hubungkan|hubungin|oper|panggil(?:kan|in)?|manggil|hadirkan|ganti(?:kan|in)?|serahkan|alih(?:kan)?|handoff|hand[\s-]?off)(?:\s+\w+){0,5}\s+(?:kepada|ke|dengan|sama)?\s*\*{0,2}balqis\*{0,2}|siap\s+dilanjutkan\s+oleh\s+\*{0,2}balqis\*{0,2}|(?:aku|saya)\s+(?:panggil(?:kan|in)?|manggil|minta|sambungkan|sambungin|serahkan|oper)\s+(?:ke\s+|sama\s+)?\*{0,2}balqis\*{0,2}|\*{0,2}balqis\*{0,2}\s+(?:akan|siap|langsung)\s+(?:mengganti(?:kan)?|ganti(?:in)?|membantu|hadir))/i;

export function detectBunaToBalqisHandoffText(text: string): boolean {
  if (!text) return false;
  return BUNA_TO_BALQIS_HANDOFF_REGEX.test(text);
}

const BALQIS_TO_BUNA_HANDOFF_REGEX =
  /(?:(?:arahkan|teruskan|sambungkan|sambungin|hubungkan|hubungin|oper|panggil(?:kan|in)?|manggil|kembalikan|kembali|ganti(?:kan|in)?|handoff|hand[\s-]?off)(?:\s+\w+){0,5}\s+(?:kepada|ke|dengan|sama)?\s*\*{0,2}buna\*{0,2}|\*{0,2}buna\*{0,2}\s+(?:akan|siap|langsung)\s+(?:mengganti(?:kan)?|ganti(?:in)?|kembali|membantu))/i;

export function detectBalqisToBunaHandoffText(text: string): boolean {
  if (!text) return false;
  return BALQIS_TO_BUNA_HANDOFF_REGEX.test(text);
}

const BALQIS_NAME_PART = '(?:agent\\s+|agen\\s+|kak\\s+|mbak\\s+|mba\\s+|si\\s+)?(?:balqis|balkis|balqiz|balkiz|balqish|balkeis)';
const BUNA_NAME_PART = '(?:agent\\s+|agen\\s+|kak\\s+|mbak\\s+|mba\\s+|si\\s+)?(?:buna|bu\\s*na|boona)';

const USER_CALL_BALQIS_NEGATIVE_REGEX =
  /(?:tutup|matikan|nonaktifkan|hentikan|stop|akhiri|off|jangan\s+panggil|tidak\s+usah\s+panggil|gak\s+usah\s+panggil|ga\s+usah\s+panggil)\s+(?:agent\s+|agen\s+|kak\s+|mbak\s+|si\s+)?(?:balqis|balkis|balqiz|balkiz|balqish|balkeis)\b/i;

const USER_CALL_BALQIS_REGEX = new RegExp(
  `^(?:(?:halo|hai|hi|hey|permisi|tolong|bisa|mohon|buna|bu\\s*na|boona|aku|saya|gue|gw|kami|kita|mau|ingin|pengen|butuh|perlu|minta)[,\\s]+){0,6}(?:panggil(?:kan|in)?|manggil|minta|butuh|perlu|cari(?:kan|in)?|tampil(?:kan|in)?|muncul(?:kan|in)?|hadir(?:kan|in)?|oper(?:in)?|serah(?:kan)?|hand[\\s-]?off|handoff|ganti(?:kan|in)?(?:\\s+ke|\\s+dengan|\\s+sama)?|tukar(?:\\s+ke|\\s+dengan|\\s+sama)?|beralih(?:\\s+ke)?|pindah(?:\\s+ke)?|sambung(?:kan|in)?(?:\\s+ke|\\s+dengan|\\s+sama)?|hubung(?:kan|in)?(?:\\s+ke|\\s+dengan|\\s+sama)?|bicara(?:\\s+sama|\\s+dengan|\\s+ke)?|ngobrol(?:\\s+sama|\\s+dengan|\\s+ke)?|chat(?:\\s+sama|\\s+dengan|\\s+ke)?|dibantu(?:\\s+oleh|\\s+sama)?|bantuan(?:\\s+dari)?|sama|dengan|ke|mana|halo|hai|hi|hey)?\\s*${BALQIS_NAME_PART}\\b`,
  'i'
);

const USER_CALL_BALQIS_INLINE_REGEX = new RegExp(
  `(?:panggil(?:kan|in)?|manggil|minta\\s+(?:bantuan\\s+)?|oper(?:in)?\\s+ke|hand[\\s-]?off\\s+ke|handoff\\s+ke|sambung(?:kan|in)?\\s+(?:ke|sama|dengan)|hubung(?:kan|in)?\\s+(?:ke|sama|dengan)|ganti(?:kan|in)?\\s+(?:ke|sama|dengan)|tukar\\s+(?:ke|sama|dengan)|beralih\\s+ke|pindah\\s+ke|mau\\s+(?:bicara|ngobrol|chat|dibantu|sama)\\s+(?:sama\\s+|dengan\\s+|oleh\\s+|ke\\s+)?|ingin\\s+(?:bicara|ngobrol|chat|dibantu|sama)\\s+(?:sama\\s+|dengan\\s+|oleh\\s+|ke\\s+)?|butuh\\s+(?:bantuan\\s+)?|pengen\\s+(?:bicara|ngobrol|chat|sama)\\s+(?:sama\\s+|dengan\\s+)?)\\s*${BALQIS_NAME_PART}\\b`,
  'i'
);

export function detectUserCallBalqisText(text: string): boolean {
  if (!text) return false;
  const cleaned = text.trim();
  if (!cleaned) return false;
  if (USER_CALL_BALQIS_NEGATIVE_REGEX.test(cleaned)) {
    return false;
  }
  return USER_CALL_BALQIS_REGEX.test(cleaned) || USER_CALL_BALQIS_INLINE_REGEX.test(cleaned);
}

const USER_CALL_BUNA_NEGATIVE_REGEX =
  /(?:tutup|matikan|nonaktifkan|hentikan|stop|akhiri|off|jangan\s+panggil|tidak\s+usah\s+panggil|gak\s+usah\s+panggil|ga\s+usah\s+panggil)\s+(?:agent\s+|agen\s+|kak\s+|mbak\s+|si\s+)?(?:buna|bu\s*na|boona)\b/i;

const USER_CALL_BUNA_REGEX = new RegExp(
  `^(?:(?:halo|hai|hi|hey|permisi|tolong|bisa|mohon|balqis|balkis|balqiz|balkiz|balqish|balkeis|aku|saya|gue|gw|kami|kita|mau|ingin|pengen|butuh|perlu|minta)[,\\s]+){0,6}(?:panggil(?:kan|in)?|manggil|kembali(?:\\s+ke|\\s+sama|\\s+dengan)?|balik(?:\\s+ke|\\s+sama|\\s+dengan)?|minta|butuh|perlu|tampil(?:kan|in)?|muncul(?:kan|in)?|hadir(?:kan|in)?|oper(?:in)?|hand[\\s-]?off|handoff|ganti(?:kan|in)?(?:\\s+ke|\\s+dengan|\\s+sama)?|tukar(?:\\s+ke|\\s+dengan|\\s+sama)?|beralih(?:\\s+ke)?|pindah(?:\\s+ke)?|sambung(?:kan|in)?(?:\\s+ke|\\s+dengan|\\s+sama)?|hubung(?:kan|in)?(?:\\s+ke|\\s+dengan|\\s+sama)?|bicara(?:\\s+sama|\\s+dengan|\\s+ke)?|ngobrol(?:\\s+sama|\\s+dengan|\\s+ke)?|chat(?:\\s+sama|\\s+dengan|\\s+ke)?|dibantu(?:\\s+oleh|\\s+sama)?|bantuan(?:\\s+dari)?|sama|dengan|ke|mana|halo|hai|hi|hey)?\\s*${BUNA_NAME_PART}\\b`,
  'i'
);

const USER_CALL_BUNA_INLINE_REGEX = new RegExp(
  `(?:panggil(?:kan|in)?|manggil|balik\\s+ke|kembali\\s+ke|oper(?:in)?\\s+ke|hand[\\s-]?off\\s+ke|handoff\\s+ke|sambung(?:kan|in)?\\s+(?:ke|sama|dengan)|hubung(?:kan|in)?\\s+(?:ke|sama|dengan)|ganti(?:kan|in)?\\s+(?:ke|sama|dengan)|tukar\\s+(?:ke|sama|dengan)|beralih\\s+ke|pindah\\s+ke|mau\\s+(?:bicara|ngobrol|chat|dibantu|sama)\\s+(?:sama\\s+|dengan\\s+|oleh\\s+|ke\\s+)?|ingin\\s+(?:bicara|ngobrol|chat|dibantu|sama)\\s+(?:sama\\s+|dengan\\s+|oleh\\s+|ke\\s+)?)\\s*${BUNA_NAME_PART}\\b`,
  'i'
);

export function detectUserCallBunaText(text: string): boolean {
  if (!text) return false;
  const cleaned = text.trim();
  if (!cleaned) return false;
  if (USER_CALL_BUNA_NEGATIVE_REGEX.test(cleaned)) {
    return false;
  }
  return USER_CALL_BUNA_REGEX.test(cleaned) || USER_CALL_BUNA_INLINE_REGEX.test(cleaned);
}

export function extractPostCallRemainder(text: string, target: 'balqis' | 'buna'): string {
  const cleaned = text.trim();
  if (!cleaned) return '';
  const targetName = target === 'balqis' ? BALQIS_NAME_PART : BUNA_NAME_PART;
  const otherName = target === 'balqis' ? 'buna|bu\\s*na|boona' : 'balqis|balkis|balqiz|balkiz|balqish|balkeis';
  const matchRe = new RegExp(`^.*?${targetName}\\b[,\\s.:!?-]*`, 'i');
  const stripped = cleaned
    .replace(matchRe, '')
    .replace(
      new RegExp(
        `^(?:(?:untuk|buat|tolong|dong|ya+|yaa+|yuk|deh|aja|saja|sekarang|sebentar|bentar|dulu|lagi|sini|nih|kok|ya\\s+buna|gantiin|menggantikan|gantikan(?:\\s+(?:${otherName}))?|di\\s+sini|please|plis)[,\\s.:!?-]*)+`,
        'i'
      ),
      ''
    )
    .replace(new RegExp(`^(?:${otherName})[,\\s.:!?-]*`, 'i'), '')
    .trim();
  if (stripped.length < 3) return '';
  if (/^(?:buna|balqis|dong|ya+|yaa+|sekarang|sebentar|bentar|dulu|sini|lagi|aja|saja|please|plis|makasih|terima\s+kasih|ok|oke)[.!?\s]*$/i.test(stripped)) {
    return '';
  }
  return stripped;
}
