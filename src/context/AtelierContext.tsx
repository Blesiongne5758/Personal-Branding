import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  extractTripCountry,
  formatRp,
  hashAdminPassword,
  IMAGES,
  INITIAL_ADMIN_PROFILE,
  INITIAL_AI_ASSISTANT_SETTINGS,
  INITIAL_APK_SETTINGS,
  INITIAL_BOOKING_SETTINGS,
  INITIAL_BRANCHES,
  INITIAL_CALENDAR_EVENTS,
  INITIAL_CALENDAR_SETTINGS,
  INITIAL_CART,
  INITIAL_COMMENTS,
  INITIAL_DIARY_POSTS,
  INITIAL_DIARY_SETTINGS,
  INITIAL_DISCOUNT_VOUCHERS,
  INITIAL_HOLIDAY_ANIMATION_SETTINGS,
  INITIAL_HOT_CATEGORIES,
  INITIAL_KASIR_TAX_SETTINGS,
  INITIAL_MAP_SETTINGS,
  INITIAL_MOVIE_API_SETTINGS,
  INITIAL_MOVIES,
  INITIAL_MY_TRIP_SETTINGS,
  INITIAL_ORDERS,
  INITIAL_PAYMENT_SETTINGS,
  INITIAL_PRELOVED,
  INITIAL_PRODUCTS,
  INITIAL_PUBLIC_NOTIFICATIONS,
  INITIAL_SHIPPING_COURIERS,
  INITIAL_SHIPPING_SETTINGS,
  INITIAL_THEME_ID,
  INITIAL_TIKTOK_LIVE_SETTINGS,
  INITIAL_TRIPS,
  INITIAL_TV_CHANNELS,
  INITIAL_WS_SETTINGS,
  isSafeHttpUrl,
  WEBAPP_THEMES,
} from '../data/initialData';
import { INITIAL_SONGS } from '../data/initialSongs';
import {
  ActiveHolidayCelebration,
  normalizeHolidayAnimationSettings,
  resolveActiveHolidayCelebration,
} from '../data/holidayThemes';
import { normalizeAiAgentProfiles } from '../lib/aiAgentProfiles';
import {
  getNormalizedBranchStocks,
  getProductBranchStock,
  resolveMainBranch,
  sanitizeBranchList,
  sumBranchStocks,
} from '../utils/branchStock';
import {
  applyPendingStockDeltasToProducts,
  clearCachedKasirSession,
  enqueueOfflineKasirTx,
  loadCachedKasirSession,
  loadOfflineKasirQueue,
  mergeQueuedOrdersIntoList,
  OFFLINE_KASIR_QUEUE_EVENT,
  removeOfflineKasirTxs,
  saveCachedKasirSession,
  updateOfflineKasirQueueStatus,
} from '../utils/offlineKasirQueue';
import {
  computeEstimatedCartTotals,
  findBestCatalogMatch,
  matchVariantFromQuery,
  simulateCartWithAddedItem,
} from '../utils/cartSummary';
import {
  ActiveAdminSession,
  ActivityLogCategory,
  AdminJobDeskKey,
  AdminNotificationItem,
  AdminProfileSettings,
  AdminStaffAccount,
  AdminTab,
  AiAssistantModel,
  AiAssistantSettings,
  ApkSettings,
  AppPurchaseRequest,
  AppRequestStatus,
  BookingSettings,
  Branch,
  CalendarActionTarget,
  CalendarEventCategory,
  CalendarEventItem,
  CalendarSettings,
  CartItem,
  CategoryId,
  CheckoutContext,
  CommentItem,
  CustomMapDestination,
  DiaryFilterId,
  DiaryMediaType,
  DiaryMusicTrackId,
  DiaryPhotoRotation,
  DiaryPhotoScaleMode,
  DiaryPost,
  DiarySettings,
  DiscountVoucher,
  HolidayAnimationSettings,
  HotCategoryConfig,
  JastipTrip,
  KasirTaxSettings,
  MapApiSettings,
  MitraAccount,
  MitraCashierAccount,
  OnlineAccountEntry,
  MitraRole,
  MovieApiSettings,
  MovieItem,
  MyTripCountrySettings,
  OrderRecord,
  OrderShippingStatus,
  PaymentSettings,
  PrelovedItem,
  Product,
  ProductAvailability,
  PublicNotificationItem,
  PublicTripPost,
  ScreenId,
  ScreenParams,
  ShippingCourier,
  ShippingSettings,
  SongFormat,
  SongItem,
  StreamProtocol,
  TikTokLiveSettings,
  TvCategory,
  TvChannelItem,
  VisitorAnalyticsData,
  VoucherDiscountType,
  VoucherKind,
  WebappThemeId,
  WebappThemePreset,
  WebSocketSettings,
} from '../types/atelier';
import { CommentModerationResult, moderateCommentByBalqis } from '../utils/commentModeration';
import { extractYouTubeVideoId, parseDirectGpsCoordinates } from '../lib/externalFashionSearch';
import { extractYouTubePlaylistId, toYouTubeThumbnailUrl } from '../utils/youtube';
import { BalqisUniversalAction, dispatchBalqisUiAction } from '../utils/balqisActions';
import {
  handoffFromBalqisToBuna,
  handoffFromBunaToBalqis,
  recoverBalqisSpeechAudio,
} from '../utils/stylistSpeech';
import {
  detectSongFormat,
  isSafeAudioUrl,
  normalizeSongList,
  type SongSearchResult,
} from '../utils/songAudio';

const STORAGE_KEY = 'bunawan_atelier_state_v1';
const PUBLIC_CLEAN_V1_KEY = 'bunawan_public_clean_v1';
const VISITOR_ID_STORAGE_KEY = 'bunawan_visitor_id_v1';

function getOrCreateVisitorId(): string {
  if (typeof window === 'undefined') return 'anon-ssr';
  try {
    const existing = localStorage.getItem(VISITOR_ID_STORAGE_KEY);
    if (existing && existing.trim()) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `vis-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(VISITOR_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `vis-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function detectDeviceType(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

const LEGACY_DEMO_PUBLIC_NOTIF_IDS = new Set([
  'pub-prod-17',
  'pub-trip-tokyo',
  'pub-trip-seoul',
]);
const DEMO_PRODUCT_IDS = new Set(INITIAL_PRODUCTS.map((p) => p.id));
const DEMO_PRELOVED_IDS = new Set(INITIAL_PRELOVED.map((p) => p.id));
const DEMO_ORDER_IDS = new Set(INITIAL_ORDERS.map((o) => o.id));
const DEMO_TRIP_IDS = new Set(INITIAL_TRIPS.map((t) => t.id));
const DEMO_MOVIE_IDS = new Set(INITIAL_MOVIES.map((m) => m.id));
const DEMO_TV_IDS = new Set(INITIAL_TV_CHANNELS.map((c) => c.id));
const DEMO_DIARY_IDS = new Set(INITIAL_DIARY_POSTS.map((d) => d.id));
const DEMO_CALENDAR_IDS = new Set(INITIAL_CALENDAR_EVENTS.map((c) => c.id));
const DEMO_COMMENT_IDS = new Set(
  Object.values(INITIAL_COMMENTS)
    .flat()
    .map((c) => c.id)
);

function mergeMissingById<T extends { id: string | number }>(current: T[], seeds: T[]): T[] {
  const existingIds = new Set(current.map((item) => item.id));
  const missing = seeds.filter((seed) => !existingIds.has(seed.id));
  return [...current, ...missing];
}

const SONGS_SEED_V2_KEY = 'bunawan_songs_full_mp3_60_v2';

function isLegacyPreviewSeedSong(s: SongItem): boolean {
  return s.id >= 900001 && s.id <= 900060;
}

function mergeMissingSongs(current: SongItem[], seeds: SongItem[]): SongItem[] {
  const seenIds = new Set(current.map((item) => item.id));
  const seenUrls = new Set(current.map((item) => item.audioUrl.trim().toLowerCase()));
  const missing = seeds.filter(
    (seed) =>
      !seenIds.has(seed.id) &&
      !seenUrls.has(seed.audioUrl.trim().toLowerCase())
  );
  return [...current, ...missing].slice(0, 150);
}

function hydrateSongsWithDefaultSeed(rawSongs: unknown): SongItem[] {
  const normalized = normalizeSongList(rawSongs).filter((s) => !isLegacyPreviewSeedSong(s));
  if (typeof window === 'undefined') {
    return normalized.length > 0 ? normalized : INITIAL_SONGS;
  }
  try {
    const alreadySeeded = localStorage.getItem(SONGS_SEED_V2_KEY) === '1';
    if (!alreadySeeded || normalized.length === 0) {
      localStorage.setItem(SONGS_SEED_V2_KEY, '1');
      return mergeMissingSongs(normalized, INITIAL_SONGS);
    }
  } catch {
    if (normalized.length === 0) return INITIAL_SONGS;
  }
  return normalized;
}

function normalizeThemeId(raw?: unknown): WebappThemeId {
  if (typeof raw === 'string' && raw in WEBAPP_THEMES) {
    return raw as WebappThemeId;
  }
  return INITIAL_THEME_ID;
}

export type WsConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

interface PersistedState {
  products: Product[];
  preloved: PrelovedItem[];
  cart: CartItem[];
  orders: OrderRecord[];
  trips: JastipTrip[];
  myTripSettings: MyTripCountrySettings;
  tripPosts: PublicTripPost[];
  movies: MovieItem[];
  tvChannels: TvChannelItem[];
  songs: SongItem[];
  commentsByItem: Record<string, CommentItem[]>;
  deletedCommentIds: string[];
  hotCategories: HotCategoryConfig[];
  paymentSettings: PaymentSettings;
  mapSettings: MapApiSettings;
  wsSettings: WebSocketSettings;
  movieApiSettings: MovieApiSettings;
  adminProfile: AdminProfileSettings;
  aiSettings: AiAssistantSettings;
  apkSettings: ApkSettings;
  diaryPosts: DiaryPost[];
  diarySettings: DiarySettings;
  calendarEvents: CalendarEventItem[];
  calendarSettings: CalendarSettings;
  publicNotifications: PublicNotificationItem[];
  readPublicNotificationIds: string[];
  favorites: string[];
  promoCode: string;
  demoDataEnabled: boolean;
  themeId: WebappThemeId;
  holidayAnimationSettings: HolidayAnimationSettings;
  customMapDestinations?: CustomMapDestination[];
  bookingSettings: BookingSettings;
  discountVouchers: DiscountVoucher[];
  tiktokLiveSettings: TikTokLiveSettings;
  branches: Branch[];
  kasirTaxSettings: KasirTaxSettings;
  shippingCouriers: ShippingCourier[];
  shippingSettings: ShippingSettings;
}

const sanitizeShippingCouriers = (raw: unknown): ShippingCourier[] => {
  if (!Array.isArray(raw) || raw.length === 0) return INITIAL_SHIPPING_COURIERS;
  const cleaned: ShippingCourier[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Partial<ShippingCourier>;
    const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim().slice(0, 64) : '';
    const name = typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 80) : '';
    if (!id || !name) continue;
    const cat =
      r.category === 'instan' || r.category === 'cargo' || r.category === 'pickup'
        ? r.category
        : 'ekspedisi';
    const track =
      typeof r.trackingUrlTemplate === 'string' &&
      /^https?:\/\//i.test(r.trackingUrlTemplate.trim())
        ? r.trackingUrlTemplate.trim().slice(0, 320)
        : undefined;
    cleaned.push({
      id,
      code:
        typeof r.code === 'string' && r.code.trim()
          ? r.code.trim().toUpperCase().slice(0, 16)
          : 'EXP',
      name,
      serviceName:
        typeof r.serviceName === 'string' && r.serviceName.trim()
          ? r.serviceName.trim().slice(0, 60)
          : 'Reguler',
      category: cat,
      rate: Number.isFinite(Number(r.rate)) ? Math.max(0, Math.round(Number(r.rate))) : 0,
      estimatedDays:
        typeof r.estimatedDays === 'string' && r.estimatedDays.trim()
          ? r.estimatedDays.trim().slice(0, 48)
          : '2–3 hari kerja',
      codSupported: r.codSupported === true,
      insuranceAvailable: r.insuranceAvailable === true,
      ...(track ? { trackingUrlTemplate: track } : {}),
      ...(typeof r.notes === 'string' && r.notes.trim()
        ? { notes: r.notes.trim().slice(0, 200) }
        : {}),
      active: r.active !== false,
      isDefault: r.isDefault === true,
    });
  }
  return cleaned.length > 0 ? cleaned : INITIAL_SHIPPING_COURIERS;
};

const sanitizeShippingSettings = (raw: unknown): ShippingSettings => {
  if (!raw || typeof raw !== 'object') return INITIAL_SHIPPING_SETTINGS;
  const r = raw as Partial<ShippingSettings>;
  const minNum = Number(r.freeShippingMinSubtotal);
  return {
    freeShippingEnabled: r.freeShippingEnabled === true,
    freeShippingMinSubtotal: Number.isFinite(minNum)
      ? Math.max(0, Math.round(minNum))
      : INITIAL_SHIPPING_SETTINGS.freeShippingMinSubtotal,
    defaultOriginBranchId:
      typeof r.defaultOriginBranchId === 'string'
        ? r.defaultOriginBranchId.trim().slice(0, 64)
        : INITIAL_SHIPPING_SETTINGS.defaultOriginBranchId,
    senderName:
      typeof r.senderName === 'string' && r.senderName.trim()
        ? r.senderName.trim().slice(0, 80)
        : INITIAL_SHIPPING_SETTINGS.senderName,
    senderPhone:
      typeof r.senderPhone === 'string'
        ? r.senderPhone.trim().slice(0, 40)
        : INITIAL_SHIPPING_SETTINGS.senderPhone,
    pickupEnabled: r.pickupEnabled !== false,
    defaultCourierId:
      typeof r.defaultCourierId === 'string'
        ? r.defaultCourierId.trim().slice(0, 64)
        : INITIAL_SHIPPING_SETTINGS.defaultCourierId,
    handlingNote:
      typeof r.handlingNote === 'string'
        ? r.handlingNote.trim().slice(0, 280)
        : INITIAL_SHIPPING_SETTINGS.handlingNote,
  };
};

const sanitizeKasirTaxSettings = (raw: unknown): KasirTaxSettings => {
  if (!raw || typeof raw !== 'object') return INITIAL_KASIR_TAX_SETTINGS;
  const r = raw as Partial<KasirTaxSettings>;
  const num = Number(r.ratePercent);
  return {
    enabled: r.enabled !== false,
    ratePercent: Number.isFinite(num)
      ? Math.min(100, Math.max(0, Number(num.toFixed(2))))
      : INITIAL_KASIR_TAX_SETTINGS.ratePercent,
    label:
      typeof r.label === 'string' && r.label.trim()
        ? r.label.trim().slice(0, 24)
        : INITIAL_KASIR_TAX_SETTINGS.label,
  };
};

const CITY_COORD_FALLBACK: Record<string, { lat: number; lng: number }> = {
  tokyo: { lat: 35.6595, lng: 139.7004 },
  seoul: { lat: 37.5636, lng: 126.9826 },
  paris: { lat: 48.8698, lng: 2.3319 },
  singapura: { lat: 1.3048, lng: 103.8318 },
};

function migrateTrips(rawTrips?: JastipTrip[], allowEmpty = false): JastipTrip[] {
  if (!rawTrips) return INITIAL_TRIPS;
  if (rawTrips.length === 0) return allowEmpty ? [] : INITIAL_TRIPS;
  return rawTrips.map((t) => {
    const resolvedCountry = extractTripCountry(t);
    const resolvedScope: 'mancanegara' | 'domestik' =
      t.regionScope || (resolvedCountry.toLowerCase() === 'indonesia' ? 'domestik' : 'mancanegara');
    if (typeof t.lat === 'number' && typeof t.lng === 'number') {
      return t.country === resolvedCountry && t.regionScope === resolvedScope
        ? t
        : { ...t, country: resolvedCountry, regionScope: resolvedScope };
    }
    const match = CITY_COORD_FALLBACK[t.key] || CITY_COORD_FALLBACK[t.city?.toLowerCase() || ''];
    if (match) {
      return {
        ...t,
        country: resolvedCountry,
        regionScope: resolvedScope,
        lat: match.lat,
        lng: match.lng,
      };
    }
    const lat = Number((55 - ((t.y || 45) / 100) * 90).toFixed(4));
    const lng = Number((((t.x || 70) / 100) * 280 - 100).toFixed(4));
    return { ...t, country: resolvedCountry, regionScope: resolvedScope, lat, lng };
  });
}

function normalizeMyTripSettings(
  raw?: Partial<MyTripCountrySettings> | null
): MyTripCountrySettings {
  const rawMode = raw?.displayMode;
  const displayMode =
    rawMode === 'mancanegara' || rawMode === 'domestik' || rawMode === 'all' ? rawMode : 'all';
  const countries = Array.isArray(raw?.selectedCountries)
    ? Array.from(
        new Set(
          raw.selectedCountries
            .map((c) => (typeof c === 'string' ? c.trim() : ''))
            .filter(Boolean)
        )
      )
    : [];
  const domesticCities = Array.isArray(raw?.selectedDomesticCities)
    ? Array.from(
        new Set(
          raw.selectedDomesticCities
            .map((c) => (typeof c === 'string' ? c.trim() : ''))
            .filter(Boolean)
        )
      )
    : [];
  return {
    displayMode,
    selectedCountries: countries,
    selectedDomesticCities: domesticCities,
    showCountryFilterOnPublicPage: Boolean(raw?.showCountryFilterOnPublicPage),
  };
}

function isExpiredAidaUrl(url?: string): boolean {
  return Boolean(url && url.includes('lh3.googleusercontent.com/aida/'));
}

function migrateProducts(rawProducts?: Product[], allowEmpty = false): Product[] {
  if (!rawProducts) return INITIAL_PRODUCTS;
  if (rawProducts.length === 0) return allowEmpty ? [] : INITIAL_PRODUCTS;
  return rawProducts.map((p, idx) => {
    const seedMatch =
      INITIAL_PRODUCTS.find((ip) => ip.id === p.id) ||
      INITIAL_PRODUCTS[idx % INITIAL_PRODUCTS.length];
    const cleanName =
      p.id === 13 && p.name.endsWith('Velvet Lip Set') && p.name !== 'Atelier Velvet Lip Set'
        ? 'Atelier Velvet Lip Set'
        : p.name;
    const primaryImg = !p.img || isExpiredAidaUrl(p.img) ? seedMatch?.img || IMAGES.bag : p.img;
    const rawImages = Array.isArray(p.images)
      ? p.images
          .map((u) => (typeof u === 'string' ? u.trim() : ''))
          .filter((u) => Boolean(u) && !isExpiredAidaUrl(u))
      : [];
    const dedupedImages = Array.from(new Set([primaryImg, ...rawImages])).slice(0, 3);
    return {
      ...p,
      name: cleanName,
      img: dedupedImages[0] || primaryImg,
      images: dedupedImages,
      availability: p.availability || (p.catId === 'jastip-pony' ? 'preorder' : 'ready'),
    };
  });
}

function migratePreloved(rawPreloved?: PrelovedItem[], allowEmpty = false): PrelovedItem[] {
  if (!rawPreloved) return INITIAL_PRELOVED;
  if (rawPreloved.length === 0) return allowEmpty ? [] : INITIAL_PRELOVED;
  return rawPreloved.map((p, idx) => {
    const seedMatch =
      INITIAL_PRELOVED.find((ip) => ip.id === p.id) ||
      INITIAL_PRELOVED[idx % INITIAL_PRELOVED.length];
    return {
      ...p,
      img: !p.img || isExpiredAidaUrl(p.img) ? seedMatch?.img || IMAGES.bag : p.img,
    };
  });
}

function normalizeDiarySettings(raw?: Partial<DiarySettings> | null): DiarySettings {
  const migrateLegacyDefault = !raw?.fullFrameDefaultApplied;
  const normalizeScale = (val: unknown): DiaryPhotoScaleMode => {
    if (val === 'shrink-fit') return 'shrink-fit';
    if (val === 'full-frame') return 'full-frame';
    if (val === 'scale-fit') return migrateLegacyDefault ? 'full-frame' : 'scale-fit';
    return 'full-frame';
  };
  const merged: DiarySettings = {
    ...INITIAL_DIARY_SETTINGS,
    ...(raw || {}),
  };
  if (merged.headerTitle.trim() === 'My Diary · Jurnal Kurator') {
    merged.headerTitle = INITIAL_DIARY_SETTINGS.headerTitle;
  }
  if (
    merged.headerSubtitle.trim() ===
    'Catatan harian visual di balik layar Bunawan Atelier: inspirasi gaya, momen perjalanan jastip, dan kisah kurasi pilihan.'
  ) {
    merged.headerSubtitle = INITIAL_DIARY_SETTINGS.headerSubtitle;
  }
  merged.photoScaleMobile = normalizeScale(raw?.photoScaleMobile ?? merged.photoScaleMobile);
  merged.photoScaleTablet = normalizeScale(raw?.photoScaleTablet ?? merged.photoScaleTablet);
  merged.photoScaleDesktop = normalizeScale(raw?.photoScaleDesktop ?? merged.photoScaleDesktop);
  merged.fullFrameDefaultApplied = true;
  return merged;
}

function normalizeAiSettings(raw?: Partial<AiAssistantSettings> | null): AiAssistantSettings {
  const merged: AiAssistantSettings = {
    ...INITIAL_AI_ASSISTANT_SETTINGS,
    ...(raw || {}),
  };
  if ((merged.model as string) === 'gemini-3.1-flash-lite') {
    merged.model = 'gemini-3.5-flash-lite';
  } else if (
    merged.model !== 'xai-grok' &&
    merged.model !== 'openrouter' &&
    merged.model !== 'gemini-4-hydrogen' &&
    merged.model !== 'gemini-3.5-flash-lite'
  ) {
    merged.model = 'gemini-4-hydrogen';
  }
  const cleanName = (merged.assistantName || '').trim();
  const isLegacyDefaultName =
    !cleanName ||
    cleanName === 'My AI Stylist' ||
    cleanName === 'AI Stylist' ||
    cleanName.toLowerCase() === 'balqis';
  if (isLegacyDefaultName) {
    merged.assistantName = 'Buna';
    if (merged.model === 'xai-grok') {
      merged.model = 'gemini-4-hydrogen';
    }
  }
  const cleanWelcome = merged.welcomeMessage.trim();
  if (
    cleanWelcome.startsWith('Halo! Saya My AI Stylist') ||
    cleanWelcome.startsWith('Halo! Saya Balqis, AI Stylist Bunawan Atelier.') ||
    cleanWelcome.startsWith('Halo, salam hangat dari Balqis di Bunawan Atelier.') ||
    cleanWelcome.startsWith('Assalamu’alaikum & salam hangat manis untuk Anda!') ||
    cleanWelcome.startsWith('Haiii bestie! Assalamu’alaikum & salam hangat dulu nih!') ||
    cleanWelcome.startsWith('Haiii bestie! Assalamu’alaikum & salam hangat manja dulu nih dari Balqis!') ||
    /\bmanja\b/i.test(cleanWelcome)
  ) {
    merged.welcomeMessage = INITIAL_AI_ASSISTANT_SETTINGS.welcomeMessage;
  }
  const cleanSystem = merged.systemPrompt.trim();
  if (
    cleanSystem.startsWith('Kamu adalah Balqis, personal AI Stylist Bunawan Atelier.') ||
    cleanSystem.startsWith('Kamu adalah Balqis, sahabat pemandu dan personal stylist Bunawan Atelier') ||
    cleanSystem.startsWith('Kamu adalah Balqis, pemandu publik dan personal stylist Bunawan Atelier') ||
    cleanSystem.startsWith('Kamu adalah Balqis, bestie gaya sekaligus pemandu publik Bunawan Atelier dengan nada bicara') ||
    cleanSystem.startsWith('Kamu adalah Balqis, bestie akrab sekaligus pemandu publik Bunawan Atelier dengan nada suara') ||
    cleanSystem.startsWith(
      'Kamu adalah Balqis, bestie akrab sekaligus pemandu publik Bunawan Atelier dengan karakter SELENGEAN GEMES, MANJA'
    ) ||
    /\bSELENGEAN\b|\bmanja\b/i.test(cleanSystem)
  ) {
    merged.systemPrompt = INITIAL_AI_ASSISTANT_SETTINGS.systemPrompt;
  }
  const cleanTagline = merged.tagline.trim();
  if (
    cleanTagline === 'Personal Fit Stylist, Fashion, Pastry, Jewelry, Food & Travelling' ||
    cleanTagline === 'Sahabat Gaya, Panduan Fitur & Pemandu Belanja Bunawan Atelier' ||
    cleanTagline === 'Bestie Gaya Santai, Humoris & Pemandu Belanja Bunawan Atelier' ||
    cleanTagline === 'Bestie Manja, Humoris & Pemandu Serba Bisa Bunawan Atelier' ||
    cleanTagline === 'Bestie Selengean, Manja & Pemandu Serba Bisa Bunawan Atelier' ||
    cleanTagline === 'Asisten Elegan, Sopan, Jenaka & Pemandu Serba Bisa Bunawan Atelier' ||
    /\bmanja\b|\bselengean\b/i.test(cleanTagline)
  ) {
    merged.tagline = INITIAL_AI_ASSISTANT_SETTINGS.tagline;
  }
  if (
    !Array.isArray(merged.quickPrompts) ||
    merged.quickPrompts.length === 0 ||
    merged.quickPrompts[0] === 'Hai Balqis! Spill semua halaman & fitur seru di sini dong' ||
    merged.quickPrompts[0] === 'Hai Balqis! Spill film-film baru yang lagi tayang di bioskop Indonesia dong' ||
    merged.quickPrompts[0]?.startsWith('Jelaskan semua halaman') ||
    merged.quickPrompts[0]?.startsWith('Balqis, ceritakan humor cerdas') ||
    merged.quickPrompts[0]?.includes('lagu manja')
  ) {
    merged.quickPrompts = INITIAL_AI_ASSISTANT_SETTINGS.quickPrompts;
  }
  if (
    cleanTagline === 'AI Stylist Suara · Fitur, Map Lunea & Playlist YouTube (Google Gemini)'
  ) {
    merged.tagline = INITIAL_AI_ASSISTANT_SETTINGS.tagline;
  }
  merged.agentProfiles = normalizeAiAgentProfiles(raw?.agentProfiles);
  if (!raw?.voiceName && merged.agentProfiles.buna?.voiceName) {
    merged.voiceName = merged.agentProfiles.buna.voiceName;
  }
  return merged;
}

const LEGACY_YOUTUBE_UPGRADES: Record<
  string,
  { title: string; genre: string; duration: string; poster: string; streamUrl: string; desc: string }
> = {
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4': {
    title: 'Big Buck Bunny · My Channel 4K',
    genre: 'Animasi',
    duration: '9m 56s',
    poster: 'https://i.ytimg.com/vi/YE7VzlLtp-4/hqdefault.jpg',
    streamUrl: 'https://www.youtube.com/watch?v=YE7VzlLtp-4',
    desc: 'Video streaming YouTube unggulan di My Channel Bunawan Atelier dengan visual sinematik penuh warna.',
  },
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4': {
    title: 'Sintel — Fantasy Short Film',
    genre: 'Fantasi',
    duration: '14m 48s',
    poster: 'https://i.ytimg.com/vi/eRsGyueVLvQ/hqdefault.jpg',
    streamUrl: 'https://www.youtube.com/watch?v=eRsGyueVLvQ',
    desc: 'Kisah petualangan epik dari saluran resmi Blender di YouTube untuk menemani waktu santai.',
  },
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4': {
    title: 'Tears of Steel — Sci-Fi Featurette',
    genre: 'Romantis',
    duration: '12m 14s',
    poster: 'https://i.ytimg.com/vi/R6MlUcmOul8/hqdefault.jpg',
    streamUrl: 'https://www.youtube.com/watch?v=R6MlUcmOul8',
    desc: 'Film pendek sinematik di Amsterdam yang ditayangkan langsung melalui streaming YouTube My Channel.',
  },
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4': {
    title: 'Spring — Animated Nature Story',
    genre: 'Traveling & Alam',
    duration: '7m 44s',
    poster: 'https://i.ytimg.com/vi/WhWc3b3KhnY/hqdefault.jpg',
    streamUrl: 'https://www.youtube.com/watch?v=WhWc3b3KhnY',
    desc: 'Nuansa pegunungan berkabut dan alunan musik lembut dalam tayangan pendek YouTube pilihan kurator.',
  },
};

function migrateMovies(rawMovies?: MovieItem[], allowEmpty = false): MovieItem[] {
  if (!rawMovies) return INITIAL_MOVIES;
  if (rawMovies.length === 0) return allowEmpty ? [] : INITIAL_MOVIES;
  return rawMovies.map((m, idx) => {
    const legacyUpgrade = m.streamUrl ? LEGACY_YOUTUBE_UPGRADES[m.streamUrl] : undefined;
    if (legacyUpgrade) {
      return {
        ...m,
        ...legacyUpgrade,
      };
    }
    const seedMatch =
      INITIAL_MOVIES.find((im) => im.id === m.id) || INITIAL_MOVIES[idx % INITIAL_MOVIES.length];
    return {
      ...m,
      poster: !m.poster || isExpiredAidaUrl(m.poster) ? seedMatch?.poster || IMAGES.hero : m.poster,
      streamUrl: m.streamUrl || INITIAL_MOVIES[idx]?.streamUrl,
    };
  });
}

function migrateHotCategories(rawCats?: HotCategoryConfig[]): HotCategoryConfig[] {
  if (!rawCats?.length) return INITIAL_HOT_CATEGORIES;
  return rawCats.map((hc) => {
    const seedMatch = INITIAL_HOT_CATEGORIES.find((ihc) => ihc.id === hc.id);
    return {
      ...hc,
      img: !hc.img || isExpiredAidaUrl(hc.img) ? seedMatch?.img || IMAGES.bag : hc.img,
    };
  });
}

function migrateTvChannels(rawChannels?: TvChannelItem[], allowEmpty = false): TvChannelItem[] {
  if (!rawChannels) return INITIAL_TV_CHANNELS;
  if (rawChannels.length === 0) return allowEmpty ? [] : INITIAL_TV_CHANNELS;
  const migrated = rawChannels.map((c, idx) => ({
    ...c,
    name:
      c.id === 101 && c.name.endsWith('Open Cinema TV') && c.name !== 'Bunawan Open Cinema TV'
        ? 'Bunawan Open Cinema TV'
        : c.name,
    logo:
      !c.logo || isExpiredAidaUrl(c.logo)
        ? INITIAL_TV_CHANNELS[idx % INITIAL_TV_CHANNELS.length]?.logo || IMAGES.hero
        : c.logo,
  }));
  const existingIds = new Set(migrated.map((c) => c.id));
  const missingIndoChannels = INITIAL_TV_CHANNELS.filter(
    (seed) => seed.country === 'Indonesia' && !existingIds.has(seed.id)
  );
  return missingIndoChannels.length > 0 ? [...missingIndoChannels, ...migrated] : migrated;
}

function normalizeAdminProfile(profile: AdminProfileSettings): AdminProfileSettings {
  const emailLower = (profile.email || '').trim().toLowerCase();
  const legacyProfile =
    emailLower.startsWith('admin@') &&
    emailLower.endsWith('.id') &&
    !emailLower.includes('bunawanatelier') &&
    typeof profile.displayName === 'string' &&
    profile.displayName.endsWith('Bunawan') &&
    profile.displayName !== 'Bunawan';

  if (!legacyProfile) return profile;
  return {
    ...profile,
    displayName: 'Bunawan',
    email: 'admin@bunawanatelier.id',
    passwordHash: profile.isDefaultPassword ? INITIAL_ADMIN_PROFILE.passwordHash : profile.passwordHash,
  };
}

function loadInitialState(): PersistedState {
  let needsPublicCleanV1 = false;
  try {
    needsPublicCleanV1 = localStorage.getItem(PUBLIC_CLEAN_V1_KEY) !== '1';
  } catch {
    needsPublicCleanV1 = false;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      const mergedProfile = normalizeAdminProfile({
        ...INITIAL_ADMIN_PROFILE,
        ...(parsed.adminProfile || {}),
      });
      if (!mergedProfile.avatarUrl || isExpiredAidaUrl(mergedProfile.avatarUrl)) {
        mergedProfile.avatarUrl = INITIAL_ADMIN_PROFILE.avatarUrl;
      }

      let nextCart = Array.isArray(parsed.cart)
        ? parsed.cart.map((c) => ({
            ...c,
            img: !c.img || isExpiredAidaUrl(c.img) ? IMAGES.bag : c.img,
          }))
        : INITIAL_CART;
      let nextPublicNotifs = Array.isArray(parsed.publicNotifications)
        ? parsed.publicNotifications.filter((n) => n && !LEGACY_DEMO_PUBLIC_NOTIF_IDS.has(n.id))
        : INITIAL_PUBLIC_NOTIFICATIONS;
      let nextReadNotifIds = Array.isArray(parsed.readPublicNotificationIds)
        ? parsed.readPublicNotificationIds
        : [];

      if (needsPublicCleanV1) {
        nextCart = [];
        nextPublicNotifs = [];
        nextReadNotifIds = [];
        try {
          localStorage.setItem(PUBLIC_CLEAN_V1_KEY, '1');
        } catch {
          // ignore storage quota errors
        }
      }

      return {
        products: migrateProducts(parsed.products, true),
        preloved: migratePreloved(parsed.preloved, true),
        cart: nextCart,
        orders: Array.isArray(parsed.orders) ? parsed.orders : INITIAL_ORDERS,
        trips: migrateTrips(parsed.trips, true),
        myTripSettings: normalizeMyTripSettings(parsed.myTripSettings),
        tripPosts: Array.isArray(parsed.tripPosts) ? parsed.tripPosts : [],
        movies: migrateMovies(parsed.movies, true),
        tvChannels: migrateTvChannels(parsed.tvChannels, true),
        songs: hydrateSongsWithDefaultSeed(parsed.songs),
        commentsByItem: (() => {
          const delSet = new Set(
            Array.isArray(parsed.deletedCommentIds) ? parsed.deletedCommentIds.map(String) : []
          );
          const rawMap = parsed.commentsByItem || INITIAL_COMMENTS;
          if (delSet.size === 0) return rawMap;
          const out: Record<string, CommentItem[]> = {};
          for (const [k, list] of Object.entries(rawMap)) {
            const kept = Array.isArray(list) ? list.filter((c) => !delSet.has(c.id)) : [];
            if (kept.length > 0) out[k] = kept;
          }
          return out;
        })(),
        deletedCommentIds: Array.isArray(parsed.deletedCommentIds)
          ? parsed.deletedCommentIds.map(String)
          : [],
        hotCategories: migrateHotCategories(parsed.hotCategories),
        paymentSettings:
          parsed.paymentSettings &&
          parsed.paymentSettings.qrisFilename?.startsWith('qris_') &&
          parsed.paymentSettings.qrisFilename?.endsWith('_2026.png') &&
          parsed.paymentSettings.qrisFilename !== 'qris_bunawan_2026.png'
            ? { ...parsed.paymentSettings, qrisFilename: 'qris_bunawan_2026.png' }
            : parsed.paymentSettings || INITIAL_PAYMENT_SETTINGS,
        mapSettings: { ...INITIAL_MAP_SETTINGS, ...(parsed.mapSettings || {}) },
        wsSettings: { ...INITIAL_WS_SETTINGS, ...(parsed.wsSettings || {}) },
        movieApiSettings: { ...INITIAL_MOVIE_API_SETTINGS, ...(parsed.movieApiSettings || {}) },
        adminProfile: mergedProfile,
        aiSettings: normalizeAiSettings(parsed.aiSettings),
        apkSettings: { ...INITIAL_APK_SETTINGS, ...(parsed.apkSettings || {}) },
        diaryPosts: Array.isArray(parsed.diaryPosts)
          ? parsed.diaryPosts.map((dp) => ({
              ...dp,
              mediaUrl:
                dp.mediaUrl && isExpiredAidaUrl(dp.mediaUrl) ? IMAGES.heroDesktop : dp.mediaUrl,
            }))
          : INITIAL_DIARY_POSTS,
        diarySettings: normalizeDiarySettings(parsed.diarySettings),
        calendarEvents: Array.isArray(parsed.calendarEvents)
          ? parsed.calendarEvents
          : INITIAL_CALENDAR_EVENTS,
        calendarSettings: {
          ...INITIAL_CALENDAR_SETTINGS,
          ...(parsed.calendarSettings || {}),
        },
        publicNotifications: nextPublicNotifs,
        readPublicNotificationIds: nextReadNotifIds,
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
        promoCode: parsed.promoCode || '',
        demoDataEnabled: typeof parsed.demoDataEnabled === 'boolean' ? parsed.demoDataEnabled : true,
        themeId: normalizeThemeId(parsed.themeId),
        holidayAnimationSettings: normalizeHolidayAnimationSettings(parsed.holidayAnimationSettings),
        customMapDestinations: Array.isArray(parsed.customMapDestinations)
          ? parsed.customMapDestinations.filter(
              (d) =>
                d &&
                typeof d.name === 'string' &&
                typeof d.lat === 'number' &&
                Number.isFinite(d.lat) &&
                typeof d.lng === 'number' &&
                Number.isFinite(d.lng)
            )
          : [],
        bookingSettings: parsed.bookingSettings
          ? {
              ...INITIAL_BOOKING_SETTINGS,
              ...parsed.bookingSettings,
              availableDates: Array.isArray(parsed.bookingSettings.availableDates)
                ? parsed.bookingSettings.availableDates
                : INITIAL_BOOKING_SETTINGS.availableDates,
              availableTimes: Array.isArray(parsed.bookingSettings.availableTimes)
                ? parsed.bookingSettings.availableTimes
                : INITIAL_BOOKING_SETTINGS.availableTimes,
            }
          : INITIAL_BOOKING_SETTINGS,
        discountVouchers: Array.isArray(parsed.discountVouchers)
          ? parsed.discountVouchers
          : INITIAL_DISCOUNT_VOUCHERS,
        tiktokLiveSettings: parsed.tiktokLiveSettings
          ? {
              ...INITIAL_TIKTOK_LIVE_SETTINGS,
              ...parsed.tiktokLiveSettings,
              streamUrl: parsed.tiktokLiveSettings.streamUrl || '',
              autoDetectLive: parsed.tiktokLiveSettings.autoDetectLive !== false,
              schedules: Array.isArray(parsed.tiktokLiveSettings.schedules)
                ? parsed.tiktokLiveSettings.schedules
                : INITIAL_TIKTOK_LIVE_SETTINGS.schedules,
            }
          : INITIAL_TIKTOK_LIVE_SETTINGS,
        branches: sanitizeBranchList(parsed.branches, INITIAL_BRANCHES),
        kasirTaxSettings: sanitizeKasirTaxSettings(parsed.kasirTaxSettings),
        shippingCouriers: sanitizeShippingCouriers(parsed.shippingCouriers),
        shippingSettings: sanitizeShippingSettings(parsed.shippingSettings),
      };
    }
  } catch {
    // Fallback to initial seed data
  }

  try {
    localStorage.setItem(PUBLIC_CLEAN_V1_KEY, '1');
  } catch {
    // ignore storage errors
  }

  return {
    products: INITIAL_PRODUCTS,
    preloved: INITIAL_PRELOVED,
    cart: INITIAL_CART,
    orders: INITIAL_ORDERS,
    trips: INITIAL_TRIPS,
    myTripSettings: INITIAL_MY_TRIP_SETTINGS,
    tripPosts: [],
    movies: INITIAL_MOVIES,
    tvChannels: INITIAL_TV_CHANNELS,
    songs: INITIAL_SONGS,
    commentsByItem: INITIAL_COMMENTS,
    deletedCommentIds: [],
    hotCategories: INITIAL_HOT_CATEGORIES,
    paymentSettings: INITIAL_PAYMENT_SETTINGS,
    mapSettings: INITIAL_MAP_SETTINGS,
    wsSettings: INITIAL_WS_SETTINGS,
    movieApiSettings: INITIAL_MOVIE_API_SETTINGS,
    adminProfile: INITIAL_ADMIN_PROFILE,
    aiSettings: INITIAL_AI_ASSISTANT_SETTINGS,
    apkSettings: INITIAL_APK_SETTINGS,
    diaryPosts: INITIAL_DIARY_POSTS,
    diarySettings: INITIAL_DIARY_SETTINGS,
    calendarEvents: INITIAL_CALENDAR_EVENTS,
    calendarSettings: INITIAL_CALENDAR_SETTINGS,
    publicNotifications: INITIAL_PUBLIC_NOTIFICATIONS,
    readPublicNotificationIds: [],
    favorites: [],
    promoCode: '',
    demoDataEnabled: true,
    themeId: INITIAL_THEME_ID,
    holidayAnimationSettings: INITIAL_HOLIDAY_ANIMATION_SETTINGS,
    customMapDestinations: [],
    bookingSettings: INITIAL_BOOKING_SETTINGS,
    discountVouchers: INITIAL_DISCOUNT_VOUCHERS,
    tiktokLiveSettings: INITIAL_TIKTOK_LIVE_SETTINGS,
    branches: INITIAL_BRANCHES,
    kasirTaxSettings: INITIAL_KASIR_TAX_SETTINGS,
    shippingCouriers: INITIAL_SHIPPING_COURIERS,
    shippingSettings: INITIAL_SHIPPING_SETTINGS,
  };
}

interface NavEntry {
  screen: ScreenId;
  params: ScreenParams;
}

interface AtelierContextValue {
  screen: ScreenId;
  params: ScreenParams;
  navigate: (screen: ScreenId, params?: ScreenParams) => void;
  goBack: (fallback?: ScreenId) => void;
  isBottomNavOpen: boolean;
  setIsBottomNavOpen: React.Dispatch<React.SetStateAction<boolean>>;

  products: Product[];
  preloved: PrelovedItem[];
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  promoCode: string;
  promoDiscount: number;
  shippingFee: number;
  appHandlingFee: number;
  cartTotal: number;
  orders: OrderRecord[];
  branches: Branch[];
  trips: JastipTrip[];
  myTripSettings: MyTripCountrySettings;
  tripPosts: PublicTripPost[];
  customMapDestinations: CustomMapDestination[];
  addCustomMapDestination: (dest: {
    name: string;
    subtitle: string;
    lat: number;
    lng: number;
    categoryLabel?: string;
    addedBy?: 'user' | 'balqis';
  }) => CustomMapDestination;
  removeCustomMapDestination: (id: string) => void;
  updateCustomMapDestinationName: (id: string, name: string) => void;
  getAdminAuthHeaders: () => Record<string, string>;
  movies: MovieItem[];
  tvChannels: TvChannelItem[];
  songs: SongItem[];
  activeSongId: number | null;
  activeSong: SongItem | null;
  isSongPlaying: boolean;
  songAutoNext: boolean;
  songVolume: number;
  songCurrentTime: number;
  songDuration: number;
  songMiniHidden: boolean;
  songAudioRef: React.MutableRefObject<HTMLAudioElement | null>;
  setSongAutoNext: React.Dispatch<React.SetStateAction<boolean>>;
  setSongVolume: (volume: number) => void;
  setSongMiniHidden: React.Dispatch<React.SetStateAction<boolean>>;
  setSongPlaybackTime: (currentTime: number, duration: number) => void;
  playSong: (songOrId: number | SongItem) => void;
  pauseSong: () => void;
  toggleSongPlay: () => void;
  stopSong: () => void;
  nextSong: () => void;
  prevSong: () => void;
  seekSong: (seconds: number) => void;
  addSong: (s: {
    title: string;
    artist?: string;
    audioUrl: string;
    coverUrl?: string;
    duration?: string;
    genre?: string;
    addedBy?: 'admin' | 'buna';
  }) => SongItem | null;
  addPublicSong: (s: {
    title: string;
    artist?: string;
    audioUrl: string;
    coverUrl?: string;
    duration?: string;
    genre?: string;
    addedBy?: 'admin' | 'buna';
  }) => SongItem | null;
  updateSong: (
    id: number,
    patch: Partial<Pick<SongItem, 'title' | 'artist' | 'audioUrl' | 'coverUrl' | 'duration' | 'genre' | 'published'>>
  ) => void;
  deleteSong: (id: number) => void;
  toggleSongPublished: (id: number) => void;
  uploadSongAudio: (
    file: File
  ) => Promise<{ ok: boolean; url?: string; format?: SongFormat; size?: number; error?: string }>;
  commentsByItem: Record<string, CommentItem[]>;
  hotCategories: HotCategoryConfig[];
  paymentSettings: PaymentSettings;
  kasirTaxSettings: KasirTaxSettings;
  shippingCouriers: ShippingCourier[];
  shippingSettings: ShippingSettings;
  mapSettings: MapApiSettings;
  wsSettings: WebSocketSettings;
  wsStatus: WsConnectionStatus;
  wsLastEvent: string | null;
  movieApiSettings: MovieApiSettings;
  adminProfile: AdminProfileSettings;
  aiSettings: AiAssistantSettings;
  apkSettings: ApkSettings;
  diaryPosts: DiaryPost[];
  diarySettings: DiarySettings;
  calendarEvents: CalendarEventItem[];
  calendarSettings: CalendarSettings;
  appRequests: AppPurchaseRequest[];
  newAppRequestCount: number;
  publicNotifications: PublicNotificationItem[];
  readPublicNotificationIds: string[];
  unreadPublicNotifCount: number;
  markPublicNotificationRead: (id: string) => void;
  markAllPublicNotificationsRead: () => void;
  clearPublicNotifications: () => void;
  demoDataEnabled: boolean;
  setDemoDataEnabled: (enabled: boolean) => void;
  themeId: WebappThemeId;
  activeTheme: WebappThemePreset;
  updateThemeId: (id: WebappThemeId) => void;
  holidayAnimationSettings: HolidayAnimationSettings;
  activeHolidayCelebration: ActiveHolidayCelebration | null;
  updateHolidayAnimationSettings: (next: HolidayAnimationSettings) => void;
  adminNotifications: AdminNotificationItem[];
  unreadAdminNotifCount: number;
  refreshAdminNotifications: () => Promise<void>;
  markAdminNotificationsRead: (ids?: string[], all?: boolean) => Promise<void>;
  clearAdminNotifications: (mode?: 'read' | 'all') => Promise<void>;
  analyticsData: VisitorAnalyticsData | null;
  loadingAnalytics: boolean;
  refreshAnalytics: () => Promise<void>;
  clearAnalyticsData: (target: 'logs' | 'visitors') => Promise<void>;
  trackVisitorEvent: (
    eventType:
      | 'pageview'
      | 'heartbeat'
      | 'product_view'
      | 'cart_add'
      | 'checkout_start'
      | 'ai_chat'
      | 'search',
    opts?: {
      screen?: ScreenId;
      label?: string;
      productId?: number;
      productName?: string;
    }
  ) => void;
  submitAppPurchaseRequest: (payload: {
    clientName: string;
    brandName: string;
    whatsapp: string;
    email: string;
    businessType: string;
    packageChoice: string;
    notes: string;
  }) => Promise<{ ok: boolean; request?: AppPurchaseRequest; error?: string }>;
  updateApkSettings: (settings: ApkSettings) => void;
  uploadMobileInstaller: (file: File) => Promise<{
    ok: boolean;
    fileName?: string;
    url?: string;
    sizeBytes?: number;
    kind?: 'android' | 'ios';
    error?: string;
  }>;
  deleteMobileInstaller: (fileName: string) => Promise<{ ok: boolean; error?: string }>;
  refreshAppRequests: () => Promise<void>;
  updateAppRequestStatus: (id: string, status: AppRequestStatus) => Promise<void>;
  deleteAppRequest: (id: string) => Promise<void>;
  favorites: string[];
  checkoutContext: CheckoutContext | null;
  setCheckoutContext: (ctx: CheckoutContext | null) => void;
  isAdminAuthed: boolean;
  setIsAdminAuthed: (val: boolean) => void;
  activeAdminSession: ActiveAdminSession | null;
  staffAccounts: AdminStaffAccount[];
  refreshStaffAccounts: () => Promise<void>;
  createStaffAccount: (payload: {
    displayName: string;
    email: string;
    password: string;
    jobDeskKey: Exclude<AdminJobDeskKey, 'owner'>;
    jobDeskTitle: string;
    jobDeskSummary: string;
    allowedTabs: Exclude<AdminTab, 'team'>[];
    assignedBranchId?: string;
    active: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateStaffAccount: (
    id: string,
    payload: {
      displayName?: string;
      email?: string;
      password?: string;
      jobDeskKey?: Exclude<AdminJobDeskKey, 'owner'>;
      jobDeskTitle?: string;
      jobDeskSummary?: string;
      allowedTabs?: Exclude<AdminTab, 'team'>[];
      assignedBranchId?: string | null;
      active?: boolean;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteStaffAccount: (id: string) => Promise<{ ok: boolean; error?: string }>;
  isSyncingAdmin: boolean;
  lastSavedAt: string | null;
  offlineKasirPendingCount: number;
  isSyncingOfflineKasir: boolean;
  offlineKasirLastSyncedAt: string | null;
  syncOfflineKasirQueue: (manual?: boolean) => Promise<{ synced: number; remaining: number }>;

  toastMessage: string | null;
  showToast: (msg: string) => void;

  aiStandbyActive: boolean;
  setAiStandbyActive: (active: boolean) => void;
  toggleAiStandby: () => void;
  aiStandbySpeaking: boolean;
  setAiStandbySpeaking: (speaking: boolean) => void;
  executeBalqisAction: (action: BalqisUniversalAction) => { handled: boolean; feedback?: string };

  addToCart: (item: Omit<CartItem, 'id'>) => void;
  updateCartQty: (id: string, delta: number) => void;
  updateCartVariant: (id: string, variant: string) => void;
  removeFromCart: (id: string) => void;
  applyPromoCode: (code: string) => boolean;
  toggleFavorite: (key: string) => void;

  submitOrder: (customer: {
    name: string;
    wa: string;
    email: string;
    address: string;
    note?: string;
    locationLat?: number;
    locationLng?: number;
    locationAccuracy?: number;
    locationCapturedAt?: string;
    locationSource?: 'gps' | 'map';
    payment: string;
    proof: string;
    shippingCourierId?: string;
    shippingCourierName?: string;
    shippingService?: string;
    shippingFee?: number;
    overrideTotal?: number;
  }) => OrderRecord;

  addComment: (showcaseKey: string, user: string, text: string) => CommentModerationResult;
  deleteComment: (showcaseKey: string, commentId: string) => Promise<boolean>;

  // Admin actions
  validateOrderPayment: (id: string) => void;
  updateOrderShipping: (
    id: string,
    patch: {
      shippingCourierId?: string;
      shippingCourierName?: string;
      shippingService?: string;
      shippingStatus?: OrderShippingStatus;
      trackingNumber?: string;
      shippedAt?: string;
    }
  ) => void;
  deleteOrder: (id: string) => void;

  addProduct: (p: {
    name: string;
    catLabel: string;
    sub?: string;
    sku?: string;
    price: number;
    stock: number;
    branchStocks?: Record<string, number>;
    availability: ProductAvailability;
    desc?: string;
    variants?: string[];
    material?: string;
    dimensions?: string;
    careNote?: string;
    editionLabel?: string;
    showcase?: boolean;
    img?: string;
    images?: string[];
    photoScaleMode?: DiaryPhotoScaleMode;
  }) => void;
  updateProduct: (
    id: number,
    patch: Partial<
      Pick<
        Product,
        | 'name'
        | 'sku'
        | 'catLabel'
        | 'sub'
        | 'price'
        | 'stock'
        | 'branchStocks'
        | 'availability'
        | 'desc'
        | 'variants'
        | 'material'
        | 'dimensions'
        | 'careNote'
        | 'editionLabel'
        | 'showcase'
        | 'img'
        | 'images'
        | 'photoScaleMode'
      >
    >
  ) => void;
  deleteProduct: (id: number) => void;
  toggleProductActive: (id: number) => void;
  toggleProductShowcase: (id: number) => void;
  setProductAvailability: (id: number, availability: ProductAvailability) => void;
  updateProductStock: (id: number, delta: number, branchId?: string) => void;
  updateProductBranchStock: (
    productId: number,
    branchId: string,
    valueOrDelta: number,
    mode?: 'set' | 'delta'
  ) => void;
  addBranch: (branch: Omit<Branch, 'id'>) => Branch;
  updateBranch: (id: string, patch: Partial<Omit<Branch, 'id'>>) => void;
  deleteBranch: (id: string) => void;
  recordKasirSale: (sale: {
    customerName: string;
    customerWa?: string;
    paymentMethod: 'Tunai' | 'QRIS' | 'Transfer Bank' | 'Kartu Debit/EDC' | 'E-Wallet';
    cashReceived?: number;
    discountAmount?: number;
    promoCode?: string;
    promoDiscount?: number;
    manualDiscount?: number;
    taxLabel?: string;
    taxRatePercent?: number;
    taxAmount?: number;
    notes?: string;
    branchId?: string;
    shoppingBags?: Array<{ label: string; price: number; qty: number }>;
    items: Array<{ productId: number; sku: string; name: string; price: number; qty: number }>;
  }) => OrderRecord;

  addPreloved: (p: {
    name: string;
    cat: PrelovedItem['cat'];
    cond: string;
    price: number;
    img?: string;
    photoScaleMode?: DiaryPhotoScaleMode;
  }) => void;
  updatePreloved: (
    id: number,
    patch: Partial<Pick<PrelovedItem, 'name' | 'cat' | 'cond' | 'price' | 'img' | 'photoScaleMode'>>
  ) => void;
  deletePreloved: (id: number) => void;
  togglePrelovedSold: (id: number) => void;
  togglePrelovedShowcase: (id: number) => void;

  toggleHotCategory: (id: CategoryId) => void;

  addTrip: (t: {
    country?: string;
    regionScope?: 'mancanegara' | 'domestik';
    city?: string;
    dest: string;
    spot: string;
    closePo: string;
    eta: string;
    fee: number;
    lat: number;
    lng: number;
  }) => void;
  deleteTrip: (id: number) => void;
  toggleTripOpen: (id: number) => void;
  toggleTripShowcase: (id: number) => void;
  updateMyTripSettings: (settings: MyTripCountrySettings) => void;

  uploadTripPostPhoto: (file: File) => Promise<{ ok: boolean; url?: string; error?: string }>;
  addTripPost: (post: {
    authorName: string;
    locationName: string;
    caption?: string;
    photoUrl: string;
    lat: number;
    lng: number;
    accuracy?: number;
    coordSource: 'gps' | 'map';
  }) => Promise<{ ok: boolean; post?: PublicTripPost; error?: string }>;
  deleteTripPost: (postId: string) => Promise<boolean>;
  refreshTripPosts: () => Promise<void>;

  addMovie: (m: {
    title: string;
    genre: string;
    duration: string;
    streamUrl?: string;
    poster?: string;
    desc?: string;
  }) => void;
  addPublicPlaylistItem: (m: {
    title: string;
    streamUrl: string;
    genre?: string;
    duration?: string;
    poster?: string;
    desc?: string;
    channel?: string;
  }) => Promise<{ item: MovieItem; duplicate: boolean }>;
  updateMovie: (
    id: number,
    patch: Partial<Pick<MovieItem, 'title' | 'genre' | 'duration' | 'streamUrl' | 'poster' | 'desc'>>
  ) => void;
  deleteMovie: (id: number) => void;
  toggleMovieFeatured: (id: number) => void;
  toggleMoviePublished: (id: number) => void;

  addTvChannel: (c: {
    name: string;
    category: TvCategory;
    country: string;
    streamUrl: string;
    protocol?: StreamProtocol;
    logo?: string;
  }) => void;
  deleteTvChannel: (id: number) => void;
  toggleTvChannelPublished: (id: number) => void;
  importM3uContent: (rawText: string, sourceLabel?: string) => number;
  importM3uPlaylist: (playlistUrl: string) => Promise<number>;

  updatePaymentSettings: (settings: PaymentSettings) => void;
  updateKasirTaxSettings: (settings: KasirTaxSettings) => void;
  updateShippingSettings: (settings: ShippingSettings) => void;
  addShippingCourier: (courier: Omit<ShippingCourier, 'id'>) => ShippingCourier;
  updateShippingCourier: (id: string, patch: Partial<Omit<ShippingCourier, 'id'>>) => void;
  toggleShippingCourier: (id: string) => void;
  setDefaultShippingCourier: (id: string) => void;
  deleteShippingCourier: (id: string) => void;
  updateMapSettings: (settings: MapApiSettings) => void;
  updateWsSettings: (settings: WebSocketSettings) => void;
  connectWebSocket: (override?: WebSocketSettings) => void;
  disconnectWebSocket: () => void;
  updateMovieApiSettings: (settings: MovieApiSettings) => void;
  updateAiSettings: (settings: AiAssistantSettings) => void;
  resetAiSettings: () => void;
  addDiaryPost: (post: {
    title: string;
    caption: string;
    mediaType: DiaryMediaType;
    mediaUrl?: string;
    filterId: DiaryFilterId;
    rotation?: DiaryPhotoRotation;
    photoScaleMode?: DiaryPhotoScaleMode;
    photoOffsetX?: number;
    photoOffsetY?: number;
    photoZoom?: number;
    musicTrackId: DiaryMusicTrackId;
    customMusicUrl?: string;
    mood?: string;
    location?: string;
    published?: boolean;
  }) => DiaryPost;
  updateDiaryPost: (
    id: string,
    patch: Partial<Omit<DiaryPost, 'id' | 'createdAt' | 'timestamp'>>
  ) => void;
  deleteDiaryPost: (id: string) => void;
  toggleDiaryPostPublished: (id: string) => void;
  updateDiarySettings: (settings: DiarySettings) => void;
  uploadDiaryAudio: (file: File) => Promise<{ ok: boolean; url?: string; error?: string }>;
  addCalendarEvent: (evt: {
    title: string;
    category: CalendarEventCategory;
    startDate: string;
    endDate?: string;
    timeLabel?: string;
    location?: string;
    description: string;
    highlightBadge?: string;
    actionTarget?: CalendarActionTarget;
    featured?: boolean;
    published?: boolean;
  }) => CalendarEventItem;
  updateCalendarEvent: (
    id: string,
    patch: Partial<Omit<CalendarEventItem, 'id' | 'createdAt' | 'timestamp'>>
  ) => void;
  deleteCalendarEvent: (id: string) => void;
  toggleCalendarEventPublished: (id: string) => void;
  updateCalendarSettings: (settings: CalendarSettings) => void;
  bookingSettings: BookingSettings;
  updateBookingSettings: (settings: BookingSettings) => void;
  discountVouchers: DiscountVoucher[];
  addDiscountVoucher: (v: {
    code: string;
    title: string;
    kind?: VoucherKind;
    discountType: VoucherDiscountType;
    discountValue: number;
    minSubtotal?: number;
    maxDiscount?: number;
    branchIds?: string[];
    expiresAt?: string;
    description?: string;
    active?: boolean;
  }) => DiscountVoucher;
  updateDiscountVoucher: (
    id: string,
    patch: Partial<{
      code: string;
      title: string;
      kind: VoucherKind;
      discountType: VoucherDiscountType;
      discountValue: number;
      minSubtotal: number;
      maxDiscount: number;
      branchIds: string[] | undefined;
      expiresAt: string | undefined;
      description: string | undefined;
      active: boolean;
    }>
  ) => void;
  toggleDiscountVoucher: (id: string) => void;
  deleteDiscountVoucher: (id: string) => void;
  tiktokLiveSettings: TikTokLiveSettings;
  updateTiktokLiveSettings: (settings: TikTokLiveSettings) => void;
  updateAdminProfile: (profile: {
    displayName: string;
    email: string;
    role: string;
    avatarUrl: string;
  }) => void;
  changeAdminPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  verifyAdminLogin: (
    identifier: string,
    password: string
  ) => Promise<{
    ok: boolean;
    error?: string;
    displayName?: string;
    jobDeskKey?: AdminJobDeskKey;
  }>;
  logoutAdmin: () => void;
  isMitraAuthed: boolean;
  activeMitraSession: MitraAccount | null;
  activeMitraRole: MitraRole;
  activeMitraCashier: MitraCashierAccount | null;
  loginMitra: (
    identifier: string,
    password: string
  ) => Promise<{
    ok: boolean;
    error?: string;
    mitra?: MitraAccount;
    mitraRole?: MitraRole;
    cashier?: MitraCashierAccount | null;
  }>;
  logoutMitra: () => void;
  updateActiveMitraSession: (mitra: MitraAccount) => void;
  adminMitraFetch: (path: string, init?: RequestInit) => Promise<Response>;
  mitraApiFetch: (path: string, init?: RequestInit) => Promise<Response>;
  isEligibleForAgenda: boolean;
  onlineAccounts: OnlineAccountEntry[];
  refreshOnlineAccounts: () => Promise<OnlineAccountEntry[]>;
  getAccountAuthHeaders: () => Record<string, string>;
  agendaFetch: (path: string, init?: RequestInit) => Promise<Response>;
  saveAllAdminSettings: () => Promise<boolean>;
  resetDemoData: () => void;
}

const AtelierContext = createContext<AtelierContextValue | null>(null);

const CAT_LABEL_TO_ID: Record<string, CategoryId> = {
  'Aksesoris Lainnya': 'aksesori-kepala',
  Pakaian: 'pakaian',
  Tas: 'tas',
  Sepatu: 'sepatu',
  Kecantikan: 'kecantikan',
  'Food & Cake': 'food-cake',
  'Jastip Pony': 'jastip-pony',
};

function buildSyncPayloads(next: PersistedState) {
  const { apiKey: _mapKey, ...publicMapSettings } = next.mapSettings;
  const { apiKey: _movieKey, ...publicMovieSettings } = next.movieApiSettings;

  const publicCatalog = {
    products: next.products,
    preloved: next.preloved,
    trips: next.trips,
    myTripSettings: next.myTripSettings,
    movies: next.movies,
    tvChannels: next.tvChannels,
    songs: next.songs,
    hotCategories: next.hotCategories,
    paymentSettings: next.paymentSettings,
    mapSettings: publicMapSettings,
    movieApiSettings: publicMovieSettings,
    aiSettings: next.aiSettings,
    apkSettings: next.apkSettings,
    diaryPosts: next.diaryPosts,
    diarySettings: next.diarySettings,
    calendarEvents: next.calendarEvents,
    calendarSettings: next.calendarSettings,
    publicNotifications: next.publicNotifications,
    demoDataEnabled: next.demoDataEnabled,
    themeId: next.themeId,
    holidayAnimationSettings: next.holidayAnimationSettings,
    bookingSettings: next.bookingSettings,
    discountVouchers: next.discountVouchers,
    tiktokLiveSettings: next.tiktokLiveSettings,
    branches: next.branches,
    kasirTaxSettings: next.kasirTaxSettings,
    shippingCouriers: next.shippingCouriers,
    shippingSettings: next.shippingSettings,
    publicOrders: next.orders.slice(0, 150).map((o) => ({
      id: o.id,
      status: o.status,
      orderType: o.orderType,
      name: o.name,
      items: o.items,
      createdAt: o.createdAt,
    })),
  };

  const adminPrivate = {
    orders: next.orders.map(({ offlinePending: _pending, offlineQueuedAt: _queuedAt, ...clean }) => clean),
    wsSettings: next.wsSettings,
    mapApiKey: next.mapSettings.apiKey || '',
    movieApiKey: next.movieApiSettings.apiKey || '',
  };

  return { publicCatalog, adminPrivate };
}

export function AtelierProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const stateRef = useRef<PersistedState>(state);
  const initialQueryTarget = (() => {
    if (typeof window === 'undefined') return null;
    try {
      const qs = new URLSearchParams(window.location.search);
      const pid = qs.get('pid') || qs.get('productId') || qs.get('id');
      const sku = qs.get('sku');
      const rawScreen = (qs.get('screen') || '').trim().toLowerCase();
      const rawPath = (window.location.pathname || '').trim().toLowerCase().replace(/\/+$/, '');
      const isCatalogPath =
        rawPath === '/katalog' ||
        rawPath.startsWith('/katalog/') ||
        rawPath === '/etalase' ||
        rawPath === '/shop';
      const resolvedScreen =
        rawScreen === 'download-apk'
          ? 'download-apk'
          : rawScreen === 'katalog' || rawScreen === 'etalase' || rawScreen === 'shop' || isCatalogPath
            ? 'etalase'
            : null;
      if (!pid && !sku && !resolvedScreen) return null;
      return {
        pid: pid ? pid.trim() : null,
        sku: sku ? sku.trim().toLowerCase() : null,
        screen: resolvedScreen,
      };
    } catch {
      return null;
    }
  })();

  const [history, setHistory] = useState<NavEntry[]>(() => {
    if (initialQueryTarget?.screen === 'download-apk') {
      return [
        { screen: 'home', params: {} },
        { screen: 'download-apk', params: {} },
      ];
    }
    if (initialQueryTarget && (initialQueryTarget.pid || initialQueryTarget.sku)) {
      const matched = state.products.find(
        (p) =>
          (initialQueryTarget.pid && String(p.id) === initialQueryTarget.pid) ||
          (initialQueryTarget.sku && p.sku.trim().toLowerCase() === initialQueryTarget.sku)
      );
      if (matched) {
        return [
          { screen: 'home', params: {} },
          { screen: 'etalase', params: { cat: 'all' } },
          { screen: 'detail', params: { productId: matched.id } },
        ];
      }
      if (initialQueryTarget.pid && Number.isFinite(Number(initialQueryTarget.pid))) {
        return [
          { screen: 'home', params: {} },
          { screen: 'etalase', params: { cat: 'all' } },
          { screen: 'detail', params: { productId: Number(initialQueryTarget.pid) } },
        ];
      }
    }
    if (initialQueryTarget?.screen === 'etalase') {
      return [
        { screen: 'home', params: {} },
        { screen: 'etalase', params: { cat: 'all' } },
      ];
    }
    return [{ screen: 'home', params: {} }];
  });
  const pendingQrDeepLinkRef = useRef(initialQueryTarget);
  const historyRef = useRef<NavEntry[]>(history);
  historyRef.current = history;
  const historyIndexRef = useRef<number>(0);
  const historyInitializedRef = useRef<boolean>(false);
  const [isBottomNavOpen, setIsBottomNavOpen] = useState(true);
  const [checkoutContext, setCheckoutContext] = useState<CheckoutContext | null>(null);
  const [isAdminAuthed, setIsAdminAuthed] = useState(false);
  const [activeAdminSession, setActiveAdminSession] = useState<ActiveAdminSession | null>(null);
  const [staffAccounts, setStaffAccounts] = useState<AdminStaffAccount[]>([]);
  const [adminNotifications, setAdminNotifications] = useState<AdminNotificationItem[]>([]);
  const seenOrderNotifIdsRef = useRef<Set<string> | null>(null);
  const [appRequests, setAppRequests] = useState<AppPurchaseRequest[]>([]);
  const [analyticsData, setAnalyticsData] = useState<VisitorAnalyticsData | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [isSyncingAdmin, setIsSyncingAdmin] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [offlineKasirPendingCount, setOfflineKasirPendingCount] = useState<number>(
    () => loadOfflineKasirQueue().length
  );
  const [isSyncingOfflineKasir, setIsSyncingOfflineKasir] = useState(false);
  const [offlineKasirLastSyncedAt, setOfflineKasirLastSyncedAt] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [aiStandbyActive, setAiStandbyActiveState] = useState(false);
  const [aiStandbySpeaking, setAiStandbySpeaking] = useState(false);
  const [activeSongId, setActiveSongId] = useState<number | null>(null);
  const [isSongPlaying, setIsSongPlaying] = useState(false);
  const [songAutoNext, setSongAutoNext] = useState(true);
  const [songVolume, setSongVolumeState] = useState(0.85);
  const [songCurrentTime, setSongCurrentTime] = useState(0);
  const [songDuration, setSongDuration] = useState(0);
  const [songMiniHidden, setSongMiniHidden] = useState(false);
  const songAudioRef = useRef<HTMLAudioElement | null>(null);
  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>('disconnected');
  const [wsLastEvent, setWsLastEvent] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const adminTokenRef = useRef<string | null>(null);
  const isAdminAuthedRef = useRef<boolean>(false);
  const mitraTokenRef = useRef<string | null>(null);
  const [activeMitraSession, setActiveMitraSession] = useState<MitraAccount | null>(null);
  const [activeMitraRole, setActiveMitraRole] = useState<MitraRole>('owner');
  const [activeMitraCashier, setActiveMitraCashier] = useState<MitraCashierAccount | null>(null);
  const [onlineAccounts, setOnlineAccounts] = useState<OnlineAccountEntry[]>([]);
  const activeSessionRef = useRef<ActiveAdminSession | null>(null);
  const syncInFlightRef = useRef<Promise<boolean> | null>(null);
  const pendingSyncRef = useRef<{ next: PersistedState; includeAdminMeta: boolean } | null>(null);
  const offlineKasirSyncInFlightRef = useRef<Promise<{ synced: number; remaining: number }> | null>(null);
  const isOfflineSessionActiveRef = useRef<boolean>(false);
  const syncOfflineKasirQueueRef = useRef<
    ((manual?: boolean) => Promise<{ synced: number; remaining: number }>) | null
  >(null);
  const visitorIdRef = useRef<string>(getOrCreateVisitorId());

  const lastPublicCatalogRawRef = useRef<string>('');
  const lastPublicFetchAtRef = useRef<number>(0);
  const lastAdminPollAtRef = useRef<number>(0);
  const storagePersistTimerRef = useRef<number | null>(null);

  useEffect(() => {
    activeSessionRef.current = activeAdminSession;
  }, [activeAdminSession]);

  useEffect(() => {
    isAdminAuthedRef.current = isAdminAuthed;
  }, [isAdminAuthed]);

  const hasAdminAuth = () => Boolean(adminTokenRef.current || isAdminAuthedRef.current);

  const buildAdminHeaders = (extra?: Record<string, string>): Record<string, string> => {
    const headers: Record<string, string> = {
      'X-Requested-With': 'BunawanAdmin',
      ...(extra || {}),
    };
    if (adminTokenRef.current) {
      headers.Authorization = `Bearer ${adminTokenRef.current}`;
    }
    return headers;
  };

  const adminFetch = (input: string, init: RequestInit = {}): Promise<Response> => {
    const mergedHeaders = new Headers(init.headers);
    mergedHeaders.set('X-Requested-With', 'BunawanAdmin');
    if (adminTokenRef.current && !mergedHeaders.has('Authorization')) {
      mergedHeaders.set('Authorization', `Bearer ${adminTokenRef.current}`);
    }
    return fetch(input, {
      ...init,
      credentials: 'same-origin',
      headers: mergedHeaders,
    });
  };

  useEffect(() => {
    stateRef.current = state;
    if (storagePersistTimerRef.current !== null) {
      window.clearTimeout(storagePersistTimerRef.current);
    }
    storagePersistTimerRef.current = window.setTimeout(() => {
      storagePersistTimerRef.current = null;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stateRef.current));
      } catch {
        // ignore storage quota errors
      }
    }, 300);
  }, [state]);

  useEffect(() => {
    const flushStateToStorage = () => {
      if (storagePersistTimerRef.current !== null) {
        window.clearTimeout(storagePersistTimerRef.current);
        storagePersistTimerRef.current = null;
      }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stateRef.current));
      } catch {
        // ignore storage quota errors
      }
    };
    window.addEventListener('pagehide', flushStateToStorage);
    window.addEventListener('beforeunload', flushStateToStorage);
    return () => {
      flushStateToStorage();
      window.removeEventListener('pagehide', flushStateToStorage);
      window.removeEventListener('beforeunload', flushStateToStorage);
    };
  }, []);

  const activeHolidayCelebration = useMemo(
    () =>
      resolveActiveHolidayCelebration({
        settings: state.holidayAnimationSettings,
        calendarEvents: state.calendarEvents,
      }),
    [state.holidayAnimationSettings, state.calendarEvents]
  );

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-atelier-theme', state.themeId);
    }
  }, [state.themeId]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (activeHolidayCelebration && state.holidayAnimationSettings.syncBackground) {
      document.documentElement.setAttribute('data-holiday-bg', activeHolidayCelebration.themeId);
    } else {
      document.documentElement.removeAttribute('data-holiday-bg');
    }
  }, [activeHolidayCelebration, state.holidayAnimationSettings.syncBackground]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (activeHolidayCelebration && state.holidayAnimationSettings.syncWebappTheme) {
      document.documentElement.setAttribute(
        'data-holiday-webapp-theme',
        activeHolidayCelebration.themeId
      );
    } else {
      document.documentElement.removeAttribute('data-holiday-webapp-theme');
    }
  }, [activeHolidayCelebration, state.holidayAnimationSettings.syncWebappTheme]);

  const executeSingleSync = async (next: PersistedState, includeAdminMeta: boolean): Promise<boolean> => {
    if (!hasAdminAuth()) return false;
    const isOwnerSession = activeSessionRef.current?.accountType !== 'staff';
    try {
      const { publicCatalog, adminPrivate } = buildSyncPayloads(next);
      const res = await adminFetch('/api/admin/store-sync', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          publicCatalog,
          adminPrivate,
          ...(includeAdminMeta && isOwnerSession
            ? {
                adminMeta: {
                  displayName: next.adminProfile.displayName,
                  email: next.adminProfile.email,
                  role: next.adminProfile.role,
                  avatarUrl: next.adminProfile.avatarUrl,
                },
              }
            : {}),
        }),
      });
      if (!res.ok) return false;
      const data = (await res.json()) as { savedAt?: string };
      setLastSavedAt(data.savedAt || new Date().toISOString());
      return true;
    } catch {
      return false;
    }
  };

  const syncStoreToServer = async (next: PersistedState, includeAdminMeta = false): Promise<boolean> => {
    if (!hasAdminAuth()) return false;

    if (syncInFlightRef.current) {
      pendingSyncRef.current = {
        next,
        includeAdminMeta: Boolean(pendingSyncRef.current?.includeAdminMeta || includeAdminMeta),
      };
      return syncInFlightRef.current;
    }

    setIsSyncingAdmin(true);
    const runQueue = (async () => {
      let latestOk = await executeSingleSync(next, includeAdminMeta);
      while (pendingSyncRef.current && hasAdminAuth()) {
        const queued = pendingSyncRef.current;
        pendingSyncRef.current = null;
        latestOk = await executeSingleSync(queued.next, queued.includeAdminMeta);
      }
      return latestOk;
    })();

    syncInFlightRef.current = runQueue;
    try {
      return await runQueue;
    } finally {
      syncInFlightRef.current = null;
      setIsSyncingAdmin(false);
    }
  };

  const commitAdminState = (
    updater: (prev: PersistedState) => PersistedState,
    includeAdminMeta = false
  ) => {
    const next = updater(stateRef.current);
    stateRef.current = next;
    setState(next);
    void syncStoreToServer(next, includeAdminMeta);
  };

  const applyServerPublicCatalog = (
    prev: PersistedState,
    catalog: Record<string, unknown> | null,
    adminMeta: Record<string, unknown> | null
  ): PersistedState => {
    let next = { ...prev };
    if (catalog) {
      if (Array.isArray(catalog.branches)) {
        next.branches = sanitizeBranchList(catalog.branches, INITIAL_BRANCHES);
      }
      if (Array.isArray(catalog.products)) {
        next.products = migrateProducts(catalog.products as Product[], true);
      }
      if (Array.isArray(catalog.preloved)) {
        next.preloved = migratePreloved(catalog.preloved as PrelovedItem[], true);
      }
      if (Array.isArray(catalog.trips)) {
        next.trips = migrateTrips(catalog.trips as JastipTrip[], true);
      }
      if (catalog.myTripSettings && typeof catalog.myTripSettings === 'object') {
        next.myTripSettings = normalizeMyTripSettings(
          catalog.myTripSettings as Partial<MyTripCountrySettings>
        );
      }
      if (Array.isArray(catalog.tripPosts)) {
        next.tripPosts = (catalog.tripPosts as PublicTripPost[]).filter(
          (item) =>
            item &&
            typeof item.id === 'string' &&
            typeof item.lat === 'number' &&
            typeof item.lng === 'number' &&
            typeof item.photoUrl === 'string'
        );
      }
      if (Array.isArray(catalog.customMapDestinations)) {
        next.customMapDestinations = (catalog.customMapDestinations as CustomMapDestination[]).filter(
          (d) =>
            d &&
            typeof d.name === 'string' &&
            typeof d.lat === 'number' &&
            Number.isFinite(d.lat) &&
            typeof d.lng === 'number' &&
            Number.isFinite(d.lng)
        );
      }
      if (Array.isArray(catalog.movies)) {
        next.movies = migrateMovies(catalog.movies as MovieItem[], true);
      }
      if (Array.isArray(catalog.tvChannels)) {
        next.tvChannels = migrateTvChannels(catalog.tvChannels as TvChannelItem[], true);
      }
      if (Array.isArray(catalog.songs)) {
        const incomingSongs = normalizeSongList(catalog.songs).filter(
          (s) => !isLegacyPreviewSeedSong(s)
        );
        const alreadyHasV2Seed = incomingSongs.some((s) => s.id >= 910001 && s.id <= 910060);
        if (incomingSongs.length === 0) {
          next.songs = next.songs.length > 0 ? next.songs : INITIAL_SONGS;
        } else if (!alreadyHasV2Seed) {
          next.songs = mergeMissingSongs(incomingSongs, INITIAL_SONGS);
        } else {
          next.songs = incomingSongs;
        }
      }
      if (Array.isArray(catalog.hotCategories)) {
        next.hotCategories = migrateHotCategories(catalog.hotCategories as HotCategoryConfig[]);
      }
      if (catalog.paymentSettings && typeof catalog.paymentSettings === 'object') {
        const ps = catalog.paymentSettings as PaymentSettings;
        next.paymentSettings =
          ps.qrisFilename?.startsWith('qris_') &&
          ps.qrisFilename?.endsWith('_2026.png') &&
          ps.qrisFilename !== 'qris_bunawan_2026.png'
            ? { ...ps, qrisFilename: 'qris_bunawan_2026.png' }
            : ps;
      }
      if (catalog.mapSettings && typeof catalog.mapSettings === 'object') {
        next.mapSettings = {
          ...prev.mapSettings,
          ...(catalog.mapSettings as Partial<MapApiSettings>),
        };
      }
      if (catalog.movieApiSettings && typeof catalog.movieApiSettings === 'object') {
        next.movieApiSettings = {
          ...prev.movieApiSettings,
          ...(catalog.movieApiSettings as Partial<MovieApiSettings>),
        };
      }
      if (catalog.aiSettings && typeof catalog.aiSettings === 'object') {
        next.aiSettings = normalizeAiSettings({
          ...prev.aiSettings,
          ...(catalog.aiSettings as Partial<AiAssistantSettings>),
        });
      }
      if (catalog.apkSettings && typeof catalog.apkSettings === 'object') {
        next.apkSettings = {
          ...prev.apkSettings,
          ...(catalog.apkSettings as Partial<ApkSettings>),
        };
      }
      if (Array.isArray(catalog.diaryPosts)) {
        next.diaryPosts = (catalog.diaryPosts as DiaryPost[]).map((dp) => ({
          ...dp,
          mediaUrl:
            dp.mediaUrl && isExpiredAidaUrl(dp.mediaUrl) ? IMAGES.heroDesktop : dp.mediaUrl,
        }));
      }
      if (catalog.diarySettings && typeof catalog.diarySettings === 'object') {
        next.diarySettings = normalizeDiarySettings({
          ...prev.diarySettings,
          ...(catalog.diarySettings as Partial<DiarySettings>),
        });
      }
      if (Array.isArray(catalog.calendarEvents)) {
        next.calendarEvents = catalog.calendarEvents as CalendarEventItem[];
      }
      if (catalog.calendarSettings && typeof catalog.calendarSettings === 'object') {
        next.calendarSettings = {
          ...prev.calendarSettings,
          ...(catalog.calendarSettings as Partial<CalendarSettings>),
        };
      }
      if (typeof catalog.demoDataEnabled === 'boolean') {
        next.demoDataEnabled = catalog.demoDataEnabled;
      }
      if (typeof catalog.themeId === 'string' && catalog.themeId in WEBAPP_THEMES) {
        next.themeId = catalog.themeId as WebappThemeId;
      }
      if (catalog.holidayAnimationSettings && typeof catalog.holidayAnimationSettings === 'object') {
        next.holidayAnimationSettings = normalizeHolidayAnimationSettings(
          catalog.holidayAnimationSettings as Partial<HolidayAnimationSettings>
        );
      }
      if (catalog.bookingSettings && typeof catalog.bookingSettings === 'object') {
        const rawBk = catalog.bookingSettings as Partial<BookingSettings>;
        next.bookingSettings = {
          ...prev.bookingSettings,
          ...rawBk,
          availableDates: Array.isArray(rawBk.availableDates)
            ? rawBk.availableDates
            : prev.bookingSettings.availableDates,
          availableTimes: Array.isArray(rawBk.availableTimes)
            ? rawBk.availableTimes
            : prev.bookingSettings.availableTimes,
        };
      }
      if (Array.isArray(catalog.discountVouchers)) {
        next.discountVouchers = catalog.discountVouchers as DiscountVoucher[];
      }
      if (catalog.kasirTaxSettings && typeof catalog.kasirTaxSettings === 'object') {
        next.kasirTaxSettings = sanitizeKasirTaxSettings(catalog.kasirTaxSettings);
      }
      if (Array.isArray(catalog.shippingCouriers)) {
        next.shippingCouriers = sanitizeShippingCouriers(catalog.shippingCouriers);
      }
      if (catalog.shippingSettings && typeof catalog.shippingSettings === 'object') {
        next.shippingSettings = sanitizeShippingSettings(catalog.shippingSettings);
      }
      if (catalog.tiktokLiveSettings && typeof catalog.tiktokLiveSettings === 'object') {
        const rawTt = catalog.tiktokLiveSettings as Partial<TikTokLiveSettings>;
        next.tiktokLiveSettings = {
          ...prev.tiktokLiveSettings,
          ...rawTt,
          streamUrl: typeof rawTt.streamUrl === 'string' ? rawTt.streamUrl : prev.tiktokLiveSettings.streamUrl || '',
          autoDetectLive:
            typeof rawTt.autoDetectLive === 'boolean'
              ? rawTt.autoDetectLive
              : prev.tiktokLiveSettings.autoDetectLive !== false,
          schedules: Array.isArray(rawTt.schedules)
            ? rawTt.schedules
            : prev.tiktokLiveSettings.schedules,
        };
      }
      if (Array.isArray(catalog.publicNotifications)) {
        next.publicNotifications = (
          catalog.publicNotifications as PublicNotificationItem[]
        ).filter((n) => n && !LEGACY_DEMO_PUBLIC_NOTIF_IDS.has(n.id));
      }
      const serverDeletedIds = Array.isArray(catalog.deletedCommentIds)
        ? catalog.deletedCommentIds.map(String)
        : next.deletedCommentIds || [];
      next.deletedCommentIds = Array.from(new Set([...(next.deletedCommentIds || []), ...serverDeletedIds])).slice(0, 500);
      const deletedSet = new Set(next.deletedCommentIds);

      if (catalog.publicComments && typeof catalog.publicComments === 'object') {
        const remoteComments = catalog.publicComments as Record<string, CommentItem[]>;
        const nextMap: Record<string, CommentItem[]> = { ...next.commentsByItem };
        for (const [k, list] of Object.entries(remoteComments)) {
          if (!Array.isArray(list)) continue;
          const existing = (nextMap[k] || []).filter((c) => !deletedSet.has(c.id));
          const merged = [...existing];
          for (const rc of list) {
            if (rc && rc.id && !deletedSet.has(rc.id) && !merged.some((c) => c.id === rc.id)) {
              merged.unshift(rc);
            }
          }
          nextMap[k] = merged;
        }
        next.commentsByItem = nextMap;
      }

      if (deletedSet.size > 0) {
        const cleanedByDeleted: Record<string, CommentItem[]> = {};
        for (const [k, list] of Object.entries(next.commentsByItem)) {
          const filtered = list.filter((c) => !deletedSet.has(c.id));
          if (filtered.length > 0) cleanedByDeleted[k] = filtered;
        }
        next.commentsByItem = cleanedByDeleted;
      }

      if (next.demoDataEnabled === false) {
        const cleanedComments: Record<string, CommentItem[]> = {};
        for (const [k, list] of Object.entries(next.commentsByItem)) {
          const filtered = list.filter((c) => !DEMO_COMMENT_IDS.has(c.id));
          if (filtered.length > 0) cleanedComments[k] = filtered;
        }
        next.commentsByItem = cleanedComments;
      }
      if (Array.isArray(catalog.publicOrders)) {
        const publicList = catalog.publicOrders as Array<{
          id: string;
          status: 'Booking' | 'Lunas';
          orderType?: 'cart' | 'booking' | 'jastip';
          name: string;
          items: string[];
          createdAt: string;
        }>;
        const existingById = new Map(prev.orders.map((o) => [o.id, o]));
        const mergedPublicOrders: OrderRecord[] = publicList.map((po) => {
          const existing = existingById.get(po.id);
          return existing
            ? { ...existing, status: po.status, orderType: po.orderType || existing.orderType, items: po.items, name: po.name }
            : {
                id: po.id,
                status: po.status,
                orderType: po.orderType,
                name: po.name,
                wa: '',
                email: '',
                address: '',
                payment: 'Transfer / QRIS',
                proof: 'bukti_bayar.jpg',
                total: 0,
                items: po.items,
                createdAt: po.createdAt || 'Tercatat',
              };
        });
        next.orders = mergedPublicOrders;
      }
    }

    if (adminMeta && typeof adminMeta === 'object') {
      const nextAvatar =
        typeof adminMeta.avatarUrl === 'string' && adminMeta.avatarUrl
          ? adminMeta.avatarUrl
          : prev.adminProfile.avatarUrl;
      next.adminProfile = normalizeAdminProfile({
        ...prev.adminProfile,
        displayName:
          typeof adminMeta.displayName === 'string' && adminMeta.displayName
            ? adminMeta.displayName
            : prev.adminProfile.displayName,
        email:
          typeof adminMeta.email === 'string' && adminMeta.email
            ? adminMeta.email
            : prev.adminProfile.email,
        role:
          typeof adminMeta.role === 'string' && adminMeta.role
            ? adminMeta.role
            : prev.adminProfile.role,
        avatarUrl: isExpiredAidaUrl(nextAvatar) ? INITIAL_ADMIN_PROFILE.avatarUrl : nextAvatar,
        isDefaultPassword:
          typeof adminMeta.isDefaultPassword === 'boolean'
            ? adminMeta.isDefaultPassword
            : prev.adminProfile.isDefaultPassword,
      });
    }

    const pendingKasirQueue = loadOfflineKasirQueue();
    if (pendingKasirQueue.length > 0) {
      const incomingOrderIds = new Set(next.orders.map((o) => o.id));
      next.orders = mergeQueuedOrdersIntoList(next.orders, pendingKasirQueue);
      next.products = applyPendingStockDeltasToProducts(
        next.products,
        next.branches,
        incomingOrderIds,
        pendingKasirQueue
      );
    }

    return next;
  };

  // Hydrate persisted store catalog & feature settings from server on boot and keep public view fresh
  useEffect(() => {
    let cancelled = false;
    const fetchPublicCatalog = async (force = false) => {
      if (!force && typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      const now = Date.now();
      if (!force && now - lastPublicFetchAtRef.current < 8000) {
        return;
      }
      lastPublicFetchAtRef.current = now;
      try {
        const res = await fetch('/api/store/public');
        if (res.status === 304 || !res.ok) return;
        const rawText = await res.text();
        if (cancelled || !rawText) return;
        if (rawText === lastPublicCatalogRawRef.current) return;
        lastPublicCatalogRawRef.current = rawText;

        const data = JSON.parse(rawText) as {
          catalog?: Record<string, unknown> | null;
          adminMeta?: Record<string, unknown> | null;
        };
        if (cancelled) return;
        if (data.catalog || data.adminMeta) {
          const updatedState = applyServerPublicCatalog(
            stateRef.current,
            data.catalog || null,
            data.adminMeta || null
          );
          setState(updatedState);

          const qrTarget = pendingQrDeepLinkRef.current;
          if (qrTarget) {
            const matched = updatedState.products.find(
              (p) =>
                (qrTarget.pid && String(p.id) === qrTarget.pid) ||
                (qrTarget.sku && p.sku.trim().toLowerCase() === qrTarget.sku)
            );
            if (matched) {
              pendingQrDeepLinkRef.current = null;
              const prev = historyRef.current;
              const top = prev[prev.length - 1];
              if (!(top?.screen === 'detail' && top.params?.productId === matched.id)) {
                const resolvedStack: NavEntry[] = [
                  { screen: 'home', params: {} },
                  { screen: 'etalase', params: { cat: 'all' } },
                  { screen: 'detail', params: { productId: matched.id } },
                ];
                historyRef.current = resolvedStack;
                setHistory(resolvedStack);
                if (typeof window !== 'undefined') {
                  try {
                    const currentHref = window.location.pathname + window.location.search + window.location.hash;
                    if (historyIndexRef.current === 0 && prev.length <= 1) {
                      window.history.replaceState(
                        { bunawanNav: true, index: 0, stack: [resolvedStack[0]], scrollY: 0 },
                        '',
                        currentHref
                      );
                      window.history.pushState(
                        { bunawanNav: true, index: 1, stack: resolvedStack.slice(0, 2), scrollY: 0 },
                        '',
                        currentHref
                      );
                      window.history.pushState(
                        { bunawanNav: true, index: 2, stack: resolvedStack, scrollY: 0 },
                        '',
                        currentHref
                      );
                      historyIndexRef.current = 2;
                    } else {
                      window.history.replaceState(
                        {
                          bunawanNav: true,
                          index: historyIndexRef.current,
                          stack: resolvedStack,
                          scrollY: 0,
                        },
                        '',
                        currentHref
                      );
                    }
                  } catch {
                    // ignore history errors
                  }
                }
              }
            }
          }
        }
      } catch {
        // Offline / fallback to localStorage state
      }
    };

    void fetchPublicCatalog(true);

    if (!isAdminAuthed) {
      const intervalId = window.setInterval(() => {
        void fetchPublicCatalog(false);
      }, 30000);
      const onFocusOrVisible = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
          void fetchPublicCatalog(false);
        }
      };
      window.addEventListener('focus', onFocusOrVisible);
      document.addEventListener('visibilitychange', onFocusOrVisible);
      return () => {
        cancelled = true;
        window.clearInterval(intervalId);
        window.removeEventListener('focus', onFocusOrVisible);
        document.removeEventListener('visibilitychange', onFocusOrVisible);
      };
    }

    return () => {
      cancelled = true;
    };
  }, [isAdminAuthed]);

  // Restore persistent Admin session (stays active across reloads & restarts until explicit logout)
  useEffect(() => {
    let cancelled = false;
    const restoreSession = async () => {
      try {
        const res = await fetch('/api/admin/session', {
          credentials: 'same-origin',
          headers: { 'X-Requested-With': 'BunawanAdmin' },
        });
        if (res.status === 401 || res.status === 403) {
          clearCachedKasirSession();
          isOfflineSessionActiveRef.current = false;
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as {
          authenticated?: boolean;
          session?: ActiveAdminSession;
        };
        if (cancelled) return;
        if (!data.authenticated || !data.session) {
          clearCachedKasirSession();
          isOfflineSessionActiveRef.current = false;
          return;
        }
        isOfflineSessionActiveRef.current = false;
        saveCachedKasirSession(data.session);
        activeSessionRef.current = data.session;
        setActiveAdminSession(data.session);
        isAdminAuthedRef.current = true;
        setIsAdminAuthed(true);

        const bootRes = await fetch('/api/admin/bootstrap', {
          credentials: 'same-origin',
          headers: { 'X-Requested-With': 'BunawanAdmin' },
        });
        if (cancelled || !bootRes.ok) return;
        const boot = (await bootRes.json()) as {
          session?: ActiveAdminSession;
          publicCatalog?: Record<string, unknown> | null;
          adminPrivate?: {
            orders?: OrderRecord[];
            wsSettings?: WebSocketSettings;
            mapApiKey?: string;
            movieApiKey?: string;
          } | null;
          adminNotifications?: AdminNotificationItem[];
          appRequests?: AppPurchaseRequest[];
          staffAccounts?: AdminStaffAccount[];
          adminMeta?: Record<string, unknown> | null;
        };
        if (cancelled) return;
        if (boot.session) {
          saveCachedKasirSession(boot.session);
          activeSessionRef.current = boot.session;
          setActiveAdminSession(boot.session);
        }
        setStaffAccounts(Array.isArray(boot.staffAccounts) ? boot.staffAccounts : []);
        setAdminNotifications(Array.isArray(boot.adminNotifications) ? boot.adminNotifications : []);
        setAppRequests(Array.isArray(boot.appRequests) ? boot.appRequests : []);
        if (boot.publicCatalog || boot.adminPrivate || boot.adminMeta) {
          setState((prev) => {
            const next = applyServerPublicCatalog(
              prev,
              boot.publicCatalog || null,
              boot.adminMeta || null
            );
            if (boot.adminPrivate) {
              if (Array.isArray(boot.adminPrivate.orders)) {
                const pendingQueue = loadOfflineKasirQueue();
                const serverOrderIds = new Set(boot.adminPrivate.orders.map((o) => o.id));
                next.orders = mergeQueuedOrdersIntoList(boot.adminPrivate.orders, pendingQueue);
                if (pendingQueue.length > 0 && Array.isArray(boot.publicCatalog?.products)) {
                  next.products = applyPendingStockDeltasToProducts(
                    migrateProducts(boot.publicCatalog.products as Product[], true),
                    next.branches,
                    serverOrderIds,
                    pendingQueue
                  );
                }
              }
              if (boot.adminPrivate.wsSettings) {
                next.wsSettings = { ...next.wsSettings, ...boot.adminPrivate.wsSettings };
              }
              if (typeof boot.adminPrivate.mapApiKey === 'string') {
                next.mapSettings = { ...next.mapSettings, apiKey: boot.adminPrivate.mapApiKey };
              }
              if (typeof boot.adminPrivate.movieApiKey === 'string') {
                next.movieApiSettings = {
                  ...next.movieApiSettings,
                  apiKey: boot.adminPrivate.movieApiKey,
                };
              }
            }
            return next;
          });
        }
        if (loadOfflineKasirQueue().length > 0) {
          window.setTimeout(() => {
            void syncOfflineKasirQueueRef.current?.(false);
          }, 400);
        }
      } catch {
        // Network error / offline: allow cached cashier session metadata for offline POS continuity
        const cached = loadCachedKasirSession();
        if (
          !cancelled &&
          cached &&
          !isAdminAuthedRef.current &&
          (cached.accountType === 'owner' || cached.allowedTabs.includes('kasir-qr'))
        ) {
          isOfflineSessionActiveRef.current = true;
          activeSessionRef.current = cached;
          setActiveAdminSession(cached);
          isAdminAuthedRef.current = true;
          setIsAdminAuthed(true);
        }
      }
    };
    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshAdminNotifications = async (): Promise<void> => {
    if (!hasAdminAuth()) return;
    try {
      const res = await adminFetch('/api/admin/notifications');
      if (!res.ok) return;
      const data = (await res.json()) as { notifications?: AdminNotificationItem[] };
      if (Array.isArray(data.notifications)) {
        const incoming = data.notifications;
        if (seenOrderNotifIdsRef.current === null) {
          seenOrderNotifIdsRef.current = new Set(incoming.map((n) => n.id));
        } else {
          const hasNewOrderNotif = incoming.some(
            (n) =>
              !n.read &&
              (n.type === 'order' || n.type === 'booking') &&
              !seenOrderNotifIdsRef.current!.has(n.id)
          );
          incoming.forEach((n) => seenOrderNotifIdsRef.current!.add(n.id));
          if (hasNewOrderNotif) {
            void adminFetch('/api/admin/bootstrap')
              .then((r) => (r.ok ? r.json() : null))
              .then(
                (
                  boot: {
                    adminPrivate?: { orders?: OrderRecord[] } | null;
                  } | null
                ) => {
                  const latestOrders = boot?.adminPrivate?.orders;
                  if (Array.isArray(latestOrders)) {
                    setState((prev) => ({
                      ...prev,
                      orders: mergeQueuedOrdersIntoList(latestOrders),
                    }));
                  }
                }
              )
              .catch(() => {
                // Ignore transient order sync errors
              });
          }
        }
        setAdminNotifications(incoming);
      }
    } catch {
      // Ignore transient poll errors
    }
  };

  const markAdminNotificationsRead = async (ids?: string[], all?: boolean): Promise<void> => {
    if (!hasAdminAuth()) return;
    const idSet = new Set(ids || []);
    setAdminNotifications((prev) =>
      prev.map((item) => (all || idSet.has(item.id) ? { ...item, read: true } : item))
    );
    try {
      const res = await adminFetch('/api/admin/notifications/read', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ids, all }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { notifications?: AdminNotificationItem[] };
      if (Array.isArray(data.notifications)) {
        setAdminNotifications(data.notifications);
      }
    } catch {
      // Ignore transient error
    }
  };

  const clearAdminNotifications = async (mode: 'read' | 'all' = 'read'): Promise<void> => {
    if (!hasAdminAuth()) return;
    setAdminNotifications((prev) => (mode === 'all' ? [] : prev.filter((item) => !item.read)));
    try {
      const res = await adminFetch(`/api/admin/notifications?mode=${mode}`, {
        method: 'DELETE',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { notifications?: AdminNotificationItem[] };
      if (Array.isArray(data.notifications)) {
        setAdminNotifications(data.notifications);
      }
    } catch {
      // Ignore transient error
    }
  };

  const trackVisitorEvent = (
    eventType:
      | 'pageview'
      | 'heartbeat'
      | 'product_view'
      | 'cart_add'
      | 'checkout_start'
      | 'ai_chat'
      | 'search',
    opts?: {
      screen?: ScreenId;
      label?: string;
      productId?: number;
      productName?: string;
    }
  ) => {
    const targetScreen = opts?.screen || history[history.length - 1]?.screen || 'home';
    if (targetScreen === 'admin' || targetScreen === 'login-admin') return;
    void fetch('/api/analytics/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        visitorId: visitorIdRef.current,
        eventType,
        screen: targetScreen,
        label: opts?.label,
        productId: opts?.productId,
        productName: opts?.productName,
        deviceType: detectDeviceType(),
      }),
    }).catch(() => {});
  };

  const recordAdminActivity = (
    category: ActivityLogCategory,
    action: string,
    detail: string,
    target?: string
  ) => {
    if (!hasAdminAuth()) return;
    void adminFetch('/api/admin/activity-log', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ category, action, detail, target }),
    }).catch(() => {});
  };

  const refreshAnalytics = async (): Promise<void> => {
    if (!hasAdminAuth()) return;
    const sess = activeSessionRef.current;
    if (sess && sess.accountType === 'staff' && !sess.allowedTabs.includes('analytics')) {
      return;
    }
    setLoadingAnalytics(true);
    try {
      const res = await adminFetch('/api/admin/analytics');
      if (!res.ok) return;
      const data = (await res.json()) as VisitorAnalyticsData;
      if (data && data.summary) {
        setAnalyticsData(data);
      }
    } catch {
      // Ignore transient fetch errors
    } finally {
      setLoadingAnalytics(false);
    }
  };

  const clearAnalyticsData = async (target: 'logs' | 'visitors'): Promise<void> => {
    if (!hasAdminAuth()) return;
    try {
      const res = await adminFetch(`/api/admin/analytics/logs?target=${target}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        showToast('Gagal membersihkan data analitik');
        return;
      }
      await refreshAnalytics();
      showToast(
        target === 'visitors'
          ? 'Statistik & riwayat kunjungan pengunjung berhasil direset'
          : 'Log aktivitas berhasil dibersihkan'
      );
    } catch {
      showToast('Tidak dapat menghubungi server untuk membersihkan log');
    }
  };

  const refreshAppRequests = async (): Promise<void> => {
    if (!hasAdminAuth()) return;
    try {
      const res = await adminFetch('/api/admin/app-requests');
      if (!res.ok) return;
      const data = (await res.json()) as { appRequests?: AppPurchaseRequest[] };
      if (Array.isArray(data.appRequests)) {
        setAppRequests(data.appRequests);
      }
    } catch {
      // Ignore transient poll errors
    }
  };

  const updateAppRequestStatus = async (
    id: string,
    status: AppRequestStatus
  ): Promise<void> => {
    if (!hasAdminAuth()) return;
    setAppRequests((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
    try {
      const res = await adminFetch(`/api/admin/app-requests/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { appRequests?: AppPurchaseRequest[] };
      if (Array.isArray(data.appRequests)) {
        setAppRequests(data.appRequests);
      }
      showToast(`Status request ${id} diubah ke ${status}`);
    } catch {
      // Ignore transient error
    }
  };

  const deleteAppRequest = async (id: string): Promise<void> => {
    if (!hasAdminAuth()) return;
    setAppRequests((prev) => prev.filter((item) => item.id !== id));
    try {
      const res = await adminFetch(`/api/admin/app-requests/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { appRequests?: AppPurchaseRequest[] };
      if (Array.isArray(data.appRequests)) {
        setAppRequests(data.appRequests);
      }
      showToast(`Request ${id} dihapus`);
    } catch {
      // Ignore transient error
    }
  };

  useEffect(() => {
    if (!isAdminAuthed) {
      seenOrderNotifIdsRef.current = null;
      return;
    }
    const pollAdminData = (force = false) => {
      if (!force && typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      const now = Date.now();
      if (!force && now - lastAdminPollAtRef.current < 8000) {
        return;
      }
      lastAdminPollAtRef.current = now;
      void refreshAdminNotifications();
      void refreshAppRequests();
    };
    pollAdminData(true);
    const intervalId = window.setInterval(() => {
      pollAdminData(false);
    }, 12000);
    const onFocus = () => {
      pollAdminData(false);
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
    };
  }, [isAdminAuthed]);

  // Hydrate public comments silently
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/db/comments');
        if (!res.ok) return;
        const data = (await res.json()) as {
          comments?: Array<{
            id: string;
            showcaseKey: string;
            user: string;
            time: string;
            text: string;
          }>;
        };
        if (cancelled || !data.comments?.length) return;
        setState((prev) => {
          const deletedSet = new Set(prev.deletedCommentIds || []);
          let changed = false;
          const nextMap: Record<string, CommentItem[]> = { ...prev.commentsByItem };
          for (const row of data.comments!) {
            if (deletedSet.has(row.id)) continue;
            const existing = nextMap[row.showcaseKey] || [];
            if (!existing.some((c) => c.id === row.id)) {
              changed = true;
              nextMap[row.showcaseKey] = [
                { id: row.id, user: row.user, time: row.time, text: row.text },
                ...existing,
              ];
            }
          }
          return changed ? { ...prev, commentsByItem: nextMap } : prev;
        });
      } catch {
        // Ignore network fetch error in background hydration
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const disconnectWebSocket = () => {
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore close errors
      }
      wsRef.current = null;
    }
    setWsStatus('disconnected');
  };

  const connectWebSocket = (override?: WebSocketSettings) => {
    const cfg = override || state.wsSettings;
    if (!cfg.url.trim()) {
      setWsStatus('error');
      setWsLastEvent('URL WebSocket belum diisi');
      return;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
    }
    try {
      setWsStatus('connecting');
      const socket = new WebSocket(cfg.url.trim());
      wsRef.current = socket;

      socket.onopen = () => {
        setWsStatus('connected');
        setWsLastEvent(`Terhubung ke channel "${cfg.channel || 'default'}"`);
        try {
          socket.send(
            JSON.stringify({
              type: 'subscribe',
              channel: cfg.channel,
              token: cfg.authToken || undefined,
            })
          );
        } catch {
          // ignore
        }
      };

      socket.onmessage = (evt) => {
        setWsLastEvent(`Pesan diterima: ${String(evt.data).slice(0, 80)}`);
      };

      socket.onerror = () => {
        setWsStatus('error');
        setWsLastEvent('Koneksi WebSocket gagal dijangkau');
      };

      socket.onclose = () => {
        setWsStatus((prev) => (prev === 'error' ? 'error' : 'disconnected'));
      };
    } catch {
      setWsStatus('error');
      setWsLastEvent('Format URL WebSocket harus ws:// atau wss://');
    }
  };

  useEffect(() => {
    if (state.wsSettings.enabled) {
      connectWebSocket(state.wsSettings);
    } else {
      disconnectWebSocket();
    }
    return () => {
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
      }
    };
  }, [state.wsSettings.enabled]);

  const showToast = (msg: string) => setToastMessage(msg);

  const setAiStandbyActive = useCallback((active: boolean) => {
    if (active && !stateRef.current.aiSettings.enabled) {
      setToastMessage('My AI Assistant sedang dinonaktifkan admin');
      return;
    }
    setAiStandbyActiveState(active);
    if (!active) {
      setAiStandbySpeaking(false);
    }
    const assistantLabel = stateRef.current.aiSettings.assistantName?.trim() || 'Buna';
    setToastMessage(
      active
        ? `Panggilan suara 2 arah ${assistantLabel} dimulai — silakan berbicara`
        : `Panggilan suara ${assistantLabel} ditutup`
    );
  }, []);

  const toggleAiStandby = useCallback(() => {
    setAiStandbyActiveState((prev) => {
      const next = !prev;
      if (next && !stateRef.current.aiSettings.enabled) {
        setToastMessage('My AI Assistant sedang dinonaktifkan admin');
        return false;
      }
      if (!next) {
        setAiStandbySpeaking(false);
      }
      const assistantLabel = stateRef.current.aiSettings.assistantName?.trim() || 'Buna';
      setToastMessage(
        next
          ? `Panggilan suara 2 arah ${assistantLabel} dimulai — silakan berbicara`
          : `Panggilan suara ${assistantLabel} ditutup`
      );
      return next;
    });
  }, []);

  const current = history[history.length - 1];

  useEffect(() => {
    const activeScreen = current.screen;
    if (activeScreen === 'admin' || activeScreen === 'login-admin') return;

    trackVisitorEvent('pageview', { screen: activeScreen });

    if (activeScreen === 'detail' && typeof current.params?.productId === 'number') {
      const prod = stateRef.current.products.find((p) => p.id === current.params.productId);
      if (prod) {
        trackVisitorEvent('product_view', {
          screen: 'detail',
          productId: prod.id,
          productName: prod.name,
          label: `Melihat produk ${prod.name}`,
        });
      }
    } else if (activeScreen === 'checkout') {
      trackVisitorEvent('checkout_start', {
        screen: 'checkout',
        label: 'Membuka halaman Checkout',
      });
    } else if (activeScreen === 'etalase' && current.params?.query?.trim()) {
      trackVisitorEvent('search', {
        screen: 'etalase',
        label: `Cari: "${current.params.query.trim().slice(0, 60)}"`,
      });
    }
  }, [current.screen, current.params?.productId, current.params?.query]);

  useEffect(() => {
    const activeScreen = current.screen;
    if (activeScreen === 'admin' || activeScreen === 'login-admin') return;

    const sendHeartbeat = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        trackVisitorEvent('heartbeat', { screen: activeScreen });
      }
    };

    const intervalId = window.setInterval(sendHeartbeat, 30000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [current.screen]);

  const getCleanUrlWithoutQrParams = (): string => {
    if (typeof window === 'undefined') return '';
    try {
      const url = new URL(window.location.href);
      if (
        url.searchParams.has('pid') ||
        url.searchParams.has('productId') ||
        url.searchParams.has('sku')
      ) {
        url.searchParams.delete('pid');
        url.searchParams.delete('productId');
        url.searchParams.delete('sku');
      }
      return url.pathname + url.search + url.hash;
    } catch {
      return window.location.pathname + window.location.search + window.location.hash;
    }
  };

  const areNavEntriesEqual = (a: NavEntry | undefined, b: NavEntry): boolean => {
    if (!a || a.screen !== b.screen) return false;
    const keysA = Object.keys(a.params || {});
    const keysB = Object.keys(b.params || {});
    if (keysA.length !== keysB.length) return false;
    for (const k of keysA) {
      const key = k as keyof ScreenParams;
      if (a.params[key] !== b.params[key]) return false;
    }
    return true;
  };

  const clearQrSearchParamsIfPresent = () => {
    if (typeof window === 'undefined') return;
    try {
      const currentHref = window.location.pathname + window.location.search + window.location.hash;
      const cleanHref = getCleanUrlWithoutQrParams();
      if (cleanHref !== currentHref) {
        window.history.replaceState(window.history.state ?? {}, '', cleanHref);
      }
    } catch {
      // ignore history errors
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prevScrollRestoration = window.history.scrollRestoration;
    try {
      window.history.scrollRestoration = 'manual';
    } catch {
      // ignore unsupported browsers
    }

    if (!historyInitializedRef.current) {
      historyInitializedRef.current = true;
      try {
        const existingState = window.history.state as {
          bunawanNav?: boolean;
          index?: number;
          stack?: NavEntry[];
        } | null;
        if (
          existingState &&
          existingState.bunawanNav === true &&
          Array.isArray(existingState.stack) &&
          existingState.stack.length > 0
        ) {
          historyRef.current = existingState.stack;
          historyIndexRef.current =
            typeof existingState.index === 'number' && Number.isFinite(existingState.index)
              ? Math.max(0, existingState.index)
              : Math.max(0, existingState.stack.length - 1);
          setHistory(existingState.stack);
        } else {
          const initialStack = historyRef.current;
          const currentHref = window.location.pathname + window.location.search + window.location.hash;
          window.history.replaceState(
            { bunawanNav: true, index: 0, stack: [initialStack[0]], scrollY: 0 },
            '',
            currentHref
          );
          for (let i = 1; i < initialStack.length; i += 1) {
            window.history.pushState(
              { bunawanNav: true, index: i, stack: initialStack.slice(0, i + 1), scrollY: 0 },
              '',
              currentHref
            );
          }
          historyIndexRef.current = Math.max(0, initialStack.length - 1);
        }
      } catch {
        // ignore history errors
      }
    }

    const handlePopState = (event: PopStateEvent) => {
      pendingQrDeepLinkRef.current = null;
      const navState = event.state as {
        bunawanNav?: boolean;
        index?: number;
        stack?: NavEntry[];
        scrollY?: number;
      } | null;

      if (
        navState &&
        navState.bunawanNav === true &&
        Array.isArray(navState.stack) &&
        navState.stack.length > 0
      ) {
        historyRef.current = navState.stack;
        historyIndexRef.current =
          typeof navState.index === 'number' && Number.isFinite(navState.index)
            ? Math.max(0, navState.index)
            : Math.max(0, navState.stack.length - 1);
        setHistory(navState.stack);
        const targetScroll =
          typeof navState.scrollY === 'number' && Number.isFinite(navState.scrollY)
            ? Math.max(0, navState.scrollY)
            : 0;
        if (targetScroll <= 0) {
          window.scrollTo(0, 0);
        } else {
          window.requestAnimationFrame(() => {
            window.scrollTo(0, targetScroll);
          });
        }
      } else {
        // Returned to a pre-navigation root entry outside Bunawan history markers
        const fallbackStack: NavEntry[] = [{ screen: 'home', params: {} }];
        historyRef.current = fallbackStack;
        historyIndexRef.current = 0;
        setHistory(fallbackStack);
        window.scrollTo(0, 0);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      try {
        window.history.scrollRestoration = prevScrollRestoration;
      } catch {
        // ignore unsupported browsers
      }
    };
  }, []);

  const navigate = (screen: ScreenId, params: ScreenParams = {}) => {
    pendingQrDeepLinkRef.current = null;
    const prev = historyRef.current;
    const targetEntry: NavEntry = { screen, params };
    if (areNavEntriesEqual(prev[prev.length - 1], targetEntry)) {
      window.scrollTo(0, 0);
      return;
    }

    const nextStack = [...prev.slice(-18), targetEntry];
    const nextIndex = historyIndexRef.current + 1;
    if (typeof window !== 'undefined') {
      const cleanHref = getCleanUrlWithoutQrParams();
      const currentHref = window.location.pathname + window.location.search + window.location.hash;
      const currentScrollY = Math.max(0, window.scrollY || 0);
      try {
        // Preserve scroll position on the entry we are leaving so Back returns right where the user was
        window.history.replaceState(
          {
            bunawanNav: true,
            index: historyIndexRef.current,
            stack: prev,
            scrollY: currentScrollY,
          },
          '',
          currentHref
        );
        window.history.pushState(
          {
            bunawanNav: true,
            index: nextIndex,
            stack: nextStack,
            scrollY: 0,
          },
          '',
          cleanHref
        );
      } catch {
        clearQrSearchParamsIfPresent();
      }
    }
    historyRef.current = nextStack;
    historyIndexRef.current = nextIndex;
    setHistory(nextStack);
    window.scrollTo(0, 0);
  };

  const goBack = (fallback: ScreenId = 'home') => {
    pendingQrDeepLinkRef.current = null;
    const prev = historyRef.current;
    if (typeof window !== 'undefined' && prev.length > 1 && historyIndexRef.current > 0) {
      try {
        window.history.back();
        return;
      } catch {
        // fall through to local state pop
      }
    }

    clearQrSearchParamsIfPresent();
    if (prev.length > 1) {
      const nextStack = prev.slice(0, -1);
      const nextIndex = Math.max(0, historyIndexRef.current - 1);
      historyRef.current = nextStack;
      historyIndexRef.current = nextIndex;
      setHistory(nextStack);
      if (typeof window !== 'undefined') {
        try {
          const cleanHref = getCleanUrlWithoutQrParams();
          window.history.replaceState(
            { bunawanNav: true, index: nextIndex, stack: nextStack, scrollY: 0 },
            '',
            cleanHref
          );
        } catch {
          // ignore history errors
        }
      }
      window.scrollTo(0, 0);
      return;
    }

    const fallbackStack: NavEntry[] = [{ screen: fallback, params: {} }];
    if (!areNavEntriesEqual(prev[0], fallbackStack[0])) {
      historyRef.current = fallbackStack;
      historyIndexRef.current = 0;
      setHistory(fallbackStack);
      if (typeof window !== 'undefined') {
        try {
          const cleanHref = getCleanUrlWithoutQrParams();
          window.history.replaceState(
            { bunawanNav: true, index: 0, stack: fallbackStack, scrollY: 0 },
            '',
            cleanHref
          );
        } catch {
          // ignore history errors
        }
      }
    }
    window.scrollTo(0, 0);
  };

  const cartCount = useMemo(
    () => state.cart.reduce((sum, item) => sum + item.qty, 0),
    [state.cart]
  );

  const cartSubtotal = useMemo(
    () => state.cart.reduce((sum, item) => sum + item.price * item.qty, 0),
    [state.cart]
  );

  const promoDiscount = useMemo(() => {
    const code = state.promoCode.trim().toUpperCase();
    if (!code || cartSubtotal <= 0) return 0;
    const matched = state.discountVouchers.find(
      (v) => v.active && v.code.trim().toUpperCase() === code
    );
    if (!matched) return 0;
    if (cartSubtotal < (matched.minSubtotal || 0)) return 0;
    if (matched.discountType === 'fixed') {
      return Math.min(cartSubtotal, Math.max(0, Math.round(matched.discountValue)));
    }
    const pct = Math.min(100, Math.max(0, matched.discountValue));
    let rawDiscount = Math.round(cartSubtotal * (pct / 100));
    if (matched.maxDiscount && matched.maxDiscount > 0) {
      rawDiscount = Math.min(rawDiscount, Math.round(matched.maxDiscount));
    }
    return Math.min(cartSubtotal, rawDiscount);
  }, [state.promoCode, state.discountVouchers, cartSubtotal]);

  const defaultActiveCourier = useMemo(() => {
    const active = state.shippingCouriers.filter(
      (c) => c.active && (c.category !== 'pickup' || state.shippingSettings.pickupEnabled)
    );
    return (
      active.find((c) => c.id === state.shippingSettings.defaultCourierId) ||
      active.find((c) => c.isDefault) ||
      active[0] ||
      null
    );
  }, [state.shippingCouriers, state.shippingSettings.defaultCourierId, state.shippingSettings.pickupEnabled]);

  const qualifiesFreeShipping =
    state.shippingSettings.freeShippingEnabled &&
    cartSubtotal >= (state.shippingSettings.freeShippingMinSubtotal || 0);

  const shippingFee =
    cartSubtotal > 0
      ? qualifiesFreeShipping
        ? 0
        : defaultActiveCourier
          ? defaultActiveCourier.rate
          : 25000
      : 0;
  const appHandlingFee = cartSubtotal > 0 ? 2500 : 0;
  const cartTotal = Math.max(0, cartSubtotal - promoDiscount + shippingFee + appHandlingFee);

  const addToCart = (item: Omit<CartItem, 'id'>) => {
    setState((prev) => {
      const existingIdx = prev.cart.findIndex(
        (c) => c.name === item.name && c.variant === item.variant
      );
      if (existingIdx >= 0) {
        const nextCart = [...prev.cart];
        nextCart[existingIdx] = {
          ...nextCart[existingIdx],
          qty: nextCart[existingIdx].qty + item.qty,
        };
        return { ...prev, cart: nextCart };
      }
      return {
        ...prev,
        cart: [
          ...prev.cart,
          { ...item, id: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
        ],
      };
    });
    trackVisitorEvent('cart_add', {
      screen: history[history.length - 1]?.screen || 'etalase',
      productName: item.name,
      label: `Tambah ${item.name} (${item.qty}x)`,
    });
    showToast(`${item.name} ditambahkan ke tas`);
  };

  const updateCartQty = (id: string, delta: number) => {
    setState((prev) => {
      const nextCart = prev.cart
        .map((c) => (c.id === id ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0);
      return { ...prev, cart: nextCart };
    });
  };

  const updateCartVariant = (id: string, nextVariant: string) => {
    const cleanVariant = nextVariant.trim();
    if (!cleanVariant) return;
    let changedName: string | null = null;
    setState((prev) => {
      const target = prev.cart.find((c) => c.id === id);
      if (!target || target.variant === cleanVariant) return prev;
      changedName = target.name;
      const duplicate = prev.cart.find(
        (c) =>
          c.id !== id &&
          (target.productId ? c.productId === target.productId : c.name === target.name) &&
          c.variant === cleanVariant
      );
      if (duplicate) {
        const merged = prev.cart
          .filter((c) => c.id !== id)
          .map((c) => (c.id === duplicate.id ? { ...c, qty: c.qty + target.qty } : c));
        return { ...prev, cart: merged };
      }
      return {
        ...prev,
        cart: prev.cart.map((c) => (c.id === id ? { ...c, variant: cleanVariant } : c)),
      };
    });
    if (changedName) {
      showToast(`Varian ${changedName}: ${cleanVariant}`);
    }
  };

  const removeFromCart = (id: string) => {
    setState((prev) => ({
      ...prev,
      cart: prev.cart.filter((c) => c.id !== id),
    }));
  };

  const applyPromoCode = (code: string): boolean => {
    const normalized = code.trim().toUpperCase().replace(/\s+/g, '');
    if (!normalized) {
      setState((prev) => ({ ...prev, promoCode: '' }));
      showToast('Kode promo dihapus');
      return false;
    }
    const voucher = stateRef.current.discountVouchers.find(
      (v) => v.code.trim().toUpperCase() === normalized
    );
    if (!voucher) {
      setState((prev) => ({ ...prev, promoCode: normalized }));
      showToast('Kode voucher tidak ditemukan. Cek voucher aktif di keranjang');
      return false;
    }
    if (!voucher.active) {
      showToast(`Voucher ${voucher.code} sedang dinonaktifkan oleh Admin`);
      return false;
    }
    const currentSubtotal = stateRef.current.cart.reduce((s, it) => s + it.price * it.qty, 0);
    if (voucher.minSubtotal > 0 && currentSubtotal < voucher.minSubtotal) {
      setState((prev) => ({ ...prev, promoCode: normalized }));
      showToast(
        `Voucher ${voucher.code} butuh minimal belanja ${formatRp(voucher.minSubtotal)}`
      );
      return false;
    }
    setState((prev) => ({ ...prev, promoCode: normalized }));
    const discountLabel =
      voucher.discountType === 'fixed'
        ? formatRp(voucher.discountValue)
        : `${voucher.discountValue}%`;
    showToast(`Voucher ${voucher.code} diterapkan (Diskon ${discountLabel})`);
    return true;
  };

  const toggleFavorite = (key: string) => {
    setState((prev) => {
      const exists = prev.favorites.includes(key);
      const next = exists
        ? prev.favorites.filter((f) => f !== key)
        : [...prev.favorites, key];
      return { ...prev, favorites: next };
    });
  };

  const unreadPublicNotifCount = useMemo(
    () =>
      state.publicNotifications.filter(
        (n) => !state.readPublicNotificationIds.includes(n.id)
      ).length,
    [state.publicNotifications, state.readPublicNotificationIds]
  );

  const unreadAdminNotifCount = useMemo(
    () => adminNotifications.filter((n) => !n.read).length,
    [adminNotifications]
  );

  const markPublicNotificationRead = (id: string) => {
    setState((prev) => {
      if (prev.readPublicNotificationIds.includes(id)) return prev;
      return {
        ...prev,
        readPublicNotificationIds: [...prev.readPublicNotificationIds, id].slice(-80),
      };
    });
  };

  const markAllPublicNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      readPublicNotificationIds: Array.from(
        new Set([
          ...prev.readPublicNotificationIds,
          ...prev.publicNotifications.map((n) => n.id),
        ])
      ).slice(-80),
    }));
  };

  const clearPublicNotifications = () => {
    commitAdminState((prev) => ({
      ...prev,
      publicNotifications: [],
      readPublicNotificationIds: [],
    }));
    recordAdminActivity(
      'admin',
      'Mengosongkan Notifikasi Publik',
      'Seluruh notifikasi showcase publik telah dikosongkan oleh admin.'
    );
    showToast('Notifikasi publik berhasil dikosongkan');
  };

  const submitOrder = (customer: {
    name: string;
    wa: string;
    email: string;
    address: string;
    note?: string;
    locationLat?: number;
    locationLng?: number;
    locationAccuracy?: number;
    locationCapturedAt?: string;
    locationSource?: 'gps' | 'map';
    payment: string;
    proof: string;
    shippingCourierId?: string;
    shippingCourierName?: string;
    shippingService?: string;
    shippingFee?: number;
    overrideTotal?: number;
  }): OrderRecord => {
    const activeCtx = checkoutContext;
    const resolvedOrderType: 'cart' | 'booking' | 'jastip' = activeCtx?.mode || 'cart';
    const orderItems =
      activeCtx?.items?.length
        ? activeCtx.items
        : state.cart.map((c) => `${c.name} (${c.qty}x)`);
    const orderTotal =
      typeof customer.overrideTotal === 'number' && Number.isFinite(customer.overrideTotal)
        ? Math.max(0, Math.round(customer.overrideTotal))
        : activeCtx
          ? activeCtx.total
          : cartTotal;

    const nextNumber = state.orders.length + 10;
    const hasCoords =
      typeof customer.locationLat === 'number' &&
      Number.isFinite(customer.locationLat) &&
      typeof customer.locationLng === 'number' &&
      Number.isFinite(customer.locationLng);
    const resolvedCourier =
      state.shippingCouriers.find((c) => c.id === customer.shippingCourierId) ||
      defaultActiveCourier;
    const newOrder: OrderRecord = {
      id: `ORD-2026-0${nextNumber}-${Math.floor(10 + Math.random() * 89)}`,
      status: 'Booking',
      orderType: resolvedOrderType,
      name: customer.name,
      wa: customer.wa,
      email: customer.email,
      address: customer.address,
      ...(customer.note?.trim() ? { note: customer.note.trim().slice(0, 500) } : {}),
      ...(hasCoords
        ? {
            locationLat: customer.locationLat,
            locationLng: customer.locationLng,
            locationAccuracy: customer.locationAccuracy,
            locationCapturedAt: customer.locationCapturedAt,
            locationSource: customer.locationSource,
          }
        : {}),
      payment: customer.payment,
      proof: customer.proof || 'bukti_bayar.jpg',
      total: orderTotal,
      items: orderItems.length ? orderItems : ['Pesanan Custom Bunawan Atelier (1x)'],
      createdAt: 'Baru saja',
      ...(resolvedOrderType === 'cart' && (customer.shippingCourierName || resolvedCourier)
        ? {
            shippingCourierId: customer.shippingCourierId || resolvedCourier?.id,
            shippingCourierName: customer.shippingCourierName || resolvedCourier?.name,
            shippingService: customer.shippingService || resolvedCourier?.serviceName,
            shippingFee:
              typeof customer.shippingFee === 'number' ? customer.shippingFee : shippingFee,
            shippingStatus: 'menunggu' as OrderShippingStatus,
          }
        : {}),
    };

    setState((prev) => ({
      ...prev,
      orders: [newOrder, ...prev.orders],
      cart: !activeCtx || activeCtx.mode === 'cart' ? [] : prev.cart,
      promoCode: !activeCtx || activeCtx.mode === 'cart' ? '' : prev.promoCode,
    }));
    setCheckoutContext(null);
    showToast(
      resolvedOrderType === 'booking'
        ? 'Booking berhasil dicatat & menunggu konfirmasi'
        : 'Pesanan berhasil dicatat dengan status Booking'
    );

    void fetch('/api/orders/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...newOrder, orderType: resolvedOrderType }),
    })
      .then(() => {
        if (hasAdminAuth()) void refreshAdminNotifications();
      })
      .catch(() => {});

    return newOrder;
  };

  const addComment = (
    showcaseKey: string,
    userName: string,
    text: string
  ): CommentModerationResult => {
    const cleanUser = userName.replace(/^@/, '').trim();
    const cleanText = text.trim();
    const modCheck = moderateCommentByBalqis({ user: cleanUser, text: cleanText });
    if (!modCheck.allowed) {
      showToast(modCheck.reason || 'Komentar ditahan oleh filter moderasi Balqis.');
      return modCheck;
    }

    const commentId = `c-${Date.now()}`;
    const newComment: CommentItem = {
      id: commentId,
      user: cleanUser,
      time: 'Baru saja',
      text: cleanText,
    };
    setState((prev) => ({
      ...prev,
      commentsByItem: {
        ...prev.commentsByItem,
        [showcaseKey]: [newComment, ...(prev.commentsByItem[showcaseKey] || [])],
      },
    }));
    showToast('Komentar berhasil dikirim');

    void fetch('/api/comments/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: newComment.id,
        showcaseKey,
        user: newComment.user,
        time: newComment.time,
        text: newComment.text,
      }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          setState((prev) => ({
            ...prev,
            commentsByItem: {
              ...prev.commentsByItem,
              [showcaseKey]: (prev.commentsByItem[showcaseKey] || []).filter(
                (c) => c.id !== commentId
              ),
            },
          }));
          if (err.error) showToast(err.error);
          return;
        }
        if (hasAdminAuth()) void refreshAdminNotifications();
      })
      .catch(() => {});

    return { allowed: true };
  };

  const deleteComment = async (showcaseKey: string, commentId: string): Promise<boolean> => {
    if (!hasAdminAuth()) {
      showToast('Login admin diperlukan untuk menghapus komentar');
      return false;
    }

    try {
      const qs = showcaseKey ? `?showcaseKey=${encodeURIComponent(showcaseKey)}` : '';
      const res = await adminFetch(`/api/admin/comments/${encodeURIComponent(commentId)}${qs}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        showToast(err.error || 'Gagal menghapus komentar');
        return false;
      }
      const data = (await res.json().catch(() => ({}))) as { deletedCommentIds?: string[] };

      setState((prev) => {
        const nextComments: Record<string, CommentItem[]> = {};
        for (const [k, list] of Object.entries(prev.commentsByItem)) {
          if (showcaseKey && k !== showcaseKey) {
            nextComments[k] = list;
            continue;
          }
          const filtered = list.filter((c) => c.id !== commentId);
          if (filtered.length > 0) nextComments[k] = filtered;
        }
        const mergedDeleted = Array.isArray(data.deletedCommentIds)
          ? data.deletedCommentIds
          : [commentId, ...(prev.deletedCommentIds || []).filter((id) => id !== commentId)];
        return {
          ...prev,
          commentsByItem: nextComments,
          deletedCommentIds: mergedDeleted,
        };
      });

      showToast('Komentar publik berhasil dihapus');
      return true;
    } catch {
      showToast('Terjadi kendala saat menghapus komentar');
      return false;
    }
  };

  const validateOrderPayment = (id: string) => {
    commitAdminState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === id ? { ...o, status: 'Lunas' } : o)),
    }));
    recordAdminActivity(
      'order',
      'Validasi Pembayaran Lunas',
      `Pesanan ${id} divalidasi menjadi status Lunas.`,
      id
    );
    showToast(`Pesanan ${id} divalidasi menjadi Lunas`);
  };

  const updateOrderShipping = (
    id: string,
    patch: {
      shippingCourierId?: string;
      shippingCourierName?: string;
      shippingService?: string;
      shippingStatus?: OrderShippingStatus;
      trackingNumber?: string;
      shippedAt?: string;
    }
  ) => {
    commitAdminState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => {
        if (o.id !== id) return o;
        const nextStatus = patch.shippingStatus || o.shippingStatus || 'menunggu';
        const nowLabel = new Date().toLocaleDateString('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
        return {
          ...o,
          shippingCourierId:
            patch.shippingCourierId !== undefined ? patch.shippingCourierId : o.shippingCourierId,
          shippingCourierName:
            patch.shippingCourierName !== undefined
              ? patch.shippingCourierName
              : o.shippingCourierName,
          shippingService:
            patch.shippingService !== undefined ? patch.shippingService : o.shippingService,
          shippingStatus: nextStatus,
          trackingNumber:
            patch.trackingNumber !== undefined ? patch.trackingNumber.trim() : o.trackingNumber,
          shippedAt:
            patch.shippedAt !== undefined
              ? patch.shippedAt
              : nextStatus === 'dikirim' && !o.shippedAt
                ? nowLabel
                : o.shippedAt,
        };
      }),
    }));
    const resiInfo = patch.trackingNumber?.trim() ? ` · Resi: ${patch.trackingNumber.trim()}` : '';
    recordAdminActivity(
      'order',
      'Update Pengiriman & Resi',
      `Pengiriman ${id} diperbarui${patch.shippingCourierName ? ` (${patch.shippingCourierName})` : ''}${resiInfo}.`,
      id
    );
    showToast(`Info pengiriman ${id} berhasil diperbarui`);
  };

  const deleteOrder = (id: string) => {
    commitAdminState((prev) => ({
      ...prev,
      orders: prev.orders.filter((o) => o.id !== id),
    }));
    recordAdminActivity(
      'order',
      'Hapus Data Pesanan',
      `Catatan pesanan ${id} dihapus oleh admin.`,
      id
    );
    showToast(`Pesanan ${id} berhasil dihapus`);
  };

  const addProduct = (p: {
    name: string;
    catLabel: string;
    sub?: string;
    sku?: string;
    price: number;
    stock: number;
    branchStocks?: Record<string, number>;
    availability: ProductAvailability;
    desc?: string;
    variants?: string[];
    material?: string;
    dimensions?: string;
    careNote?: string;
    editionLabel?: string;
    showcase?: boolean;
    img?: string;
    images?: string[];
    photoScaleMode?: DiaryPhotoScaleMode;
  }) => {
    const catId = CAT_LABEL_TO_ID[p.catLabel] || 'aksesori-kepala';
    const now = Date.now();
    const cleanVariants =
      Array.isArray(p.variants) && p.variants.length > 0
        ? p.variants.map((v) => v.trim()).filter(Boolean)
        : ['Signature', 'Champagne'];
    const currentBranches = stateRef.current.branches || INITIAL_BRANCHES;
    const mainBranch = resolveMainBranch(currentBranches);
    const normalizedBranchStocks: Record<string, number> = {};
    if (p.branchStocks && typeof p.branchStocks === 'object') {
      for (const b of currentBranches) {
        normalizedBranchStocks[b.id] = Math.max(0, Math.floor(Number(p.branchStocks[b.id]) || 0));
      }
    } else {
      for (const b of currentBranches) {
        normalizedBranchStocks[b.id] =
          mainBranch && b.id === mainBranch.id ? Math.max(0, Math.floor(Number(p.stock) || 0)) : 0;
      }
    }
    const computedTotalStock = sumBranchStocks(normalizedBranchStocks, currentBranches, p.stock);
    const newProd: Product = {
      id: now,
      postedAt: now,
      sku: p.sku?.trim() || `SKU-AT-${Math.floor(100 + Math.random() * 899)}`,
      name: p.name,
      catId,
      catLabel: p.catLabel,
      sub: p.sub?.trim() || 'Semua',
      price: p.price,
      stock: computedTotalStock,
      branchStocks: normalizedBranchStocks,
      availability: p.availability,
      active: true,
      showcase: Boolean(p.showcase),
      rating: '5.0',
      reviews: 1,
      desc:
        p.desc?.trim() ||
        `${p.name} koleksi terbaru Bunawan Atelier dengan kualitas kurasi premium.`,
      material: p.material?.trim() || undefined,
      dimensions: p.dimensions?.trim() || undefined,
      careNote: p.careNote?.trim() || undefined,
      editionLabel: p.editionLabel?.trim() || undefined,
      variants: cleanVariants.length > 0 ? cleanVariants : ['Signature', 'Champagne'],
      ...(() => {
        const supplied = Array.isArray(p.images)
          ? p.images.map((u) => (typeof u === 'string' ? u.trim() : '')).filter(Boolean)
          : [];
        const fallbackImg = p.img?.trim() || supplied[0] || INITIAL_PRODUCTS[0].img;
        const mergedImages = Array.from(
          new Set([fallbackImg, ...supplied])
        ).slice(0, 3);
        return {
          img: mergedImages[0] || INITIAL_PRODUCTS[0].img,
          images: mergedImages,
        };
      })(),
      photoScaleMode: p.photoScaleMode || 'scale-fit',
    };
    const pubNotif: PublicNotificationItem = {
      id: `pub-prod-${newProd.id}`,
      type: 'new_product',
      title: 'Produk Baru di Etalase',
      message: `${p.name} (${p.catLabel}) — ${formatRp(p.price)}`,
      createdAt: 'Baru saja',
      timestamp: now,
      targetScreen: 'detail',
      targetParams: { productId: newProd.id },
    };
    commitAdminState((prev) => ({
      ...prev,
      products: [newProd, ...prev.products],
      publicNotifications: [pubNotif, ...prev.publicNotifications].slice(0, 30),
    }));
    showToast(`${p.name} disimpan ke Etalase & Database`);
  };

  const updateProduct = (
    id: number,
    patch: Partial<
      Pick<
        Product,
        | 'name'
        | 'sku'
        | 'catLabel'
        | 'sub'
        | 'price'
        | 'stock'
        | 'branchStocks'
        | 'availability'
        | 'desc'
        | 'variants'
        | 'material'
        | 'dimensions'
        | 'careNote'
        | 'editionLabel'
        | 'showcase'
        | 'img'
        | 'images'
        | 'photoScaleMode'
      >
    >
  ) => {
    commitAdminState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (p.id !== id) return p;
        const nextCatLabel = patch.catLabel ?? p.catLabel;
        const nextCatId = CAT_LABEL_TO_ID[nextCatLabel] || p.catId;
        const nextVariants = patch.variants
          ? patch.variants.map((v) => v.trim()).filter(Boolean)
          : p.variants;
        const nextBranchStocks = patch.branchStocks
          ? Object.fromEntries(
              prev.branches.map((b) => [
                b.id,
                Math.max(0, Math.floor(Number(patch.branchStocks?.[b.id]) || 0)),
              ])
            )
          : p.branchStocks;
        const nextStock = patch.branchStocks
          ? sumBranchStocks(nextBranchStocks, prev.branches, p.stock)
          : patch.stock ?? p.stock;
        const nextImages = patch.images
          ? Array.from(
              new Set(
                patch.images
                  .map((u) => (typeof u === 'string' ? u.trim() : ''))
                  .filter(Boolean)
              )
            ).slice(0, 3)
          : patch.img
            ? Array.from(
                new Set([patch.img.trim(), ...(Array.isArray(p.images) ? p.images.slice(1) : [])].filter(Boolean))
              ).slice(0, 3)
            : p.images;
        const nextPrimaryImg =
          (nextImages && nextImages[0]) || patch.img || p.img;
        return {
          ...p,
          ...patch,
          img: nextPrimaryImg,
          images: nextImages && nextImages.length > 0 ? nextImages : [nextPrimaryImg],
          stock: Math.max(0, Math.floor(Number(nextStock) || 0)),
          branchStocks: nextBranchStocks,
          catLabel: nextCatLabel,
          catId: nextCatId,
          variants: nextVariants.length > 0 ? nextVariants : p.variants,
        };
      }),
    }));
    showToast('Perubahan produk disimpan');
  };

  const deleteProduct = (id: number) => {
    const target = stateRef.current.products.find((p) => p.id === id);
    commitAdminState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
      publicNotifications: prev.publicNotifications.filter((n) => n.id !== `pub-prod-${id}`),
    }));
    showToast(`${target?.name || 'Produk'} dihapus permanen`);
  };

  const toggleProductActive = (id: number) => {
    commitAdminState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === id ? { ...p, active: !p.active } : p)),
    }));
  };

  const toggleProductShowcase = (id: number) => {
    commitAdminState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === id ? { ...p, showcase: !p.showcase } : p)),
    }));
  };

  const setProductAvailability = (id: number, availability: ProductAvailability) => {
    commitAdminState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === id ? { ...p, availability } : p)),
    }));
    showToast(
      `Status ketersediaan disimpan: ${availability === 'preorder' ? 'Pre-Order' : 'Ready'}`
    );
  };

  const updateProductBranchStock = (
    productId: number,
    branchId: string,
    valueOrDelta: number,
    mode: 'set' | 'delta' = 'set'
  ) => {
    commitAdminState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (p.id !== productId) return p;
        const normalized = getNormalizedBranchStocks(p, prev.branches);
        const currentQty = normalized[branchId] ?? 0;
        const nextQty =
          mode === 'delta'
            ? Math.max(0, currentQty + Math.trunc(valueOrDelta))
            : Math.max(0, Math.floor(Number(valueOrDelta) || 0));
        const nextBranchStocks = { ...normalized, [branchId]: nextQty };
        return {
          ...p,
          branchStocks: nextBranchStocks,
          stock: sumBranchStocks(nextBranchStocks, prev.branches, p.stock),
        };
      }),
    }));
  };

  const updateProductStock = (id: number, delta: number, branchId?: string) => {
    const targetBranches = stateRef.current.branches || INITIAL_BRANCHES;
    const resolvedBranchId = branchId || resolveMainBranch(targetBranches)?.id;
    if (resolvedBranchId && targetBranches.length > 0) {
      updateProductBranchStock(id, resolvedBranchId, delta, 'delta');
      return;
    }
    commitAdminState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === id && p.stock + delta >= 0 ? { ...p, stock: p.stock + delta } : p
      ),
    }));
  };

  const addBranch = (branch: Omit<Branch, 'id'>): Branch => {
    const cleanCode = (branch.code || branch.name.slice(0, 3) || 'CAB')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 10);
    const id = `branch-${cleanCode.toLowerCase() || 'cab'}-${Date.now().toString(36).slice(-4)}`;
    const newBranch: Branch = {
      id,
      code: cleanCode || 'CAB',
      name: branch.name.trim() || 'Cabang Baru',
      address: branch.address.trim(),
      city: branch.city.trim(),
      phone: branch.phone.trim(),
      managerName: branch.managerName.trim(),
      openingHours: branch.openingHours.trim() || '09.00 - 21.00 WIB',
      isMain: Boolean(branch.isMain),
      active: branch.active !== false,
      notes: branch.notes?.trim() || undefined,
      lat: typeof branch.lat === 'number' && Number.isFinite(branch.lat) ? branch.lat : undefined,
      lng: typeof branch.lng === 'number' && Number.isFinite(branch.lng) ? branch.lng : undefined,
    };
    commitAdminState((prev) => {
      const nextBranches = newBranch.isMain
        ? [...prev.branches.map((b) => ({ ...b, isMain: false })), newBranch]
        : [...prev.branches, newBranch];
      const nextProducts = prev.products.map((p) => {
        const normalized = getNormalizedBranchStocks(p, prev.branches);
        return {
          ...p,
          branchStocks: { ...normalized, [newBranch.id]: 0 },
        };
      });
      return {
        ...prev,
        branches: nextBranches,
        products: nextProducts,
      };
    });
    showToast(`Cabang ${newBranch.name} berhasil ditambahkan`);
    return newBranch;
  };

  const updateBranch = (id: string, patch: Partial<Omit<Branch, 'id'>>) => {
    commitAdminState((prev) => {
      const nextBranches = prev.branches.map((b) => {
        if (b.id === id) {
          return {
            ...b,
            ...patch,
            code:
              typeof patch.code === 'string' && patch.code.trim()
                ? patch.code.trim().toUpperCase().slice(0, 12)
                : b.code,
          };
        }
        return patch.isMain ? { ...b, isMain: false } : b;
      });
      const ensured = nextBranches.some((b) => b.isMain)
        ? nextBranches
        : nextBranches.map((b, idx) => (idx === 0 ? { ...b, isMain: true } : b));
      return {
        ...prev,
        branches: ensured,
      };
    });
    showToast('Detil cabang berhasil diperbarui');
  };

  const deleteBranch = (id: string) => {
    const current = stateRef.current.branches || INITIAL_BRANCHES;
    if (current.length <= 1) {
      showToast('Minimal harus ada 1 cabang aktif di sistem');
      return;
    }
    const target = current.find((b) => b.id === id);
    commitAdminState((prev) => {
      const remaining = prev.branches.filter((b) => b.id !== id);
      const ensured = remaining.some((b) => b.isMain)
        ? remaining
        : remaining.map((b, idx) => (idx === 0 ? { ...b, isMain: true } : b));
      const nextProducts = prev.products.map((p) => {
        const normalized = getNormalizedBranchStocks(p, prev.branches);
        delete normalized[id];
        return {
          ...p,
          branchStocks: normalized,
          stock: sumBranchStocks(normalized, ensured, p.stock),
        };
      });
      return {
        ...prev,
        branches: ensured,
        products: nextProducts,
      };
    });
    showToast(`Cabang ${target?.name || ''} dihapus`);
  };

  const syncOfflineKasirQueue = async (
    manual = false
  ): Promise<{ synced: number; remaining: number }> => {
    const currentQueue = loadOfflineKasirQueue();
    setOfflineKasirPendingCount(currentQueue.length);

    if (currentQueue.length === 0) {
      if (manual) showToast('Semua transaksi kasir sudah tersinkron dengan server');
      return { synced: 0, remaining: 0 };
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (manual) {
        showToast(
          `Perangkat masih offline — ${currentQueue.length} transaksi tersimpan aman di perangkat`
        );
      }
      return { synced: 0, remaining: currentQueue.length };
    }

    if (offlineKasirSyncInFlightRef.current) {
      return offlineKasirSyncInFlightRef.current;
    }

    const runner = (async (): Promise<{ synced: number; remaining: number }> => {
      setIsSyncingOfflineKasir(true);
      const queueIds = currentQueue.map((item) => item.queueId);
      updateOfflineKasirQueueStatus(queueIds, 'syncing');

      try {
        // Confirm server session before pushing queued offline transactions
        if (isOfflineSessionActiveRef.current && !adminTokenRef.current) {
          const sessionRes = await fetch('/api/admin/session', {
            credentials: 'same-origin',
            headers: { 'X-Requested-With': 'BunawanAdmin' },
          });
          if (sessionRes.status === 401 || sessionRes.status === 403) {
            clearCachedKasirSession();
            isOfflineSessionActiveRef.current = false;
            updateOfflineKasirQueueStatus(
              queueIds,
              'error',
              'Sesi berakhir — login ulang untuk sinkronisasi',
              true
            );
            setOfflineKasirPendingCount(loadOfflineKasirQueue().length);
            showToast(
              `Login ulang diperlukan untuk menyinkronkan ${currentQueue.length} transaksi kasir offline`
            );
            return { synced: 0, remaining: currentQueue.length };
          }
          if (sessionRes.ok) {
            const sessionData = (await sessionRes.json()) as {
              authenticated?: boolean;
              session?: ActiveAdminSession;
            };
            if (!sessionData.authenticated || !sessionData.session) {
              clearCachedKasirSession();
              isOfflineSessionActiveRef.current = false;
              updateOfflineKasirQueueStatus(
                queueIds,
                'error',
                'Sesi berakhir — login ulang untuk sinkronisasi',
                true
              );
              setOfflineKasirPendingCount(loadOfflineKasirQueue().length);
              showToast(
                `Login ulang diperlukan untuk menyinkronkan ${currentQueue.length} transaksi kasir offline`
              );
              return { synced: 0, remaining: currentQueue.length };
            }
            isOfflineSessionActiveRef.current = false;
            saveCachedKasirSession(sessionData.session);
            activeSessionRef.current = sessionData.session;
            setActiveAdminSession(sessionData.session);
            isAdminAuthedRef.current = true;
            setIsAdminAuthed(true);
          }
        }

        if (!hasAdminAuth()) {
          updateOfflineKasirQueueStatus(
            queueIds,
            'error',
            'Login kasir diperlukan untuk sinkronisasi',
            true
          );
          if (manual) {
            showToast(
              `Login kasir diperlukan untuk menyinkronkan ${currentQueue.length} transaksi offline`
            );
          }
          return { synced: 0, remaining: currentQueue.length };
        }

        const bootRes = await adminFetch('/api/admin/bootstrap');
        if (bootRes.status === 401 || bootRes.status === 403) {
          updateOfflineKasirQueueStatus(
            queueIds,
            'error',
            'Sesi berakhir — login ulang untuk sinkronisasi',
            true
          );
          if (manual) {
            showToast('Sesi login berakhir — login ulang agar transaksi offline dapat disinkronkan');
          }
          return { synced: 0, remaining: currentQueue.length };
        }

        const latestQueue = loadOfflineKasirQueue();
        if (latestQueue.length === 0) {
          setOfflineKasirPendingCount(0);
          return { synced: 0, remaining: 0 };
        }

        let baseState = stateRef.current;
        let serverOrderIds = new Set<string>();

        if (bootRes.ok) {
          const boot = (await bootRes.json()) as {
            publicCatalog?: Record<string, unknown> | null;
            adminPrivate?: {
              orders?: OrderRecord[];
              wsSettings?: WebSocketSettings;
              mapApiKey?: string;
              movieApiKey?: string;
            } | null;
            adminMeta?: Record<string, unknown> | null;
          };
          const mergedFromServer = applyServerPublicCatalog(
            baseState,
            boot.publicCatalog || null,
            boot.adminMeta || null
          );
          const serverBranches = mergedFromServer.branches;
          const serverProducts = Array.isArray(boot.publicCatalog?.products)
            ? migrateProducts(boot.publicCatalog.products as Product[], true)
            : mergedFromServer.products;
          const serverOrders = Array.isArray(boot.adminPrivate?.orders)
            ? boot.adminPrivate.orders
            : baseState.orders.filter((o) => !o.offlinePending);
          serverOrderIds = new Set(serverOrders.map((o) => o.id));
          baseState = {
            ...mergedFromServer,
            orders: mergeQueuedOrdersIntoList(serverOrders, latestQueue, {
              stripOfflineFlags: true,
            }),
            products: applyPendingStockDeltasToProducts(
              serverProducts,
              serverBranches,
              serverOrderIds,
              latestQueue
            ),
          };
        } else {
          baseState = {
            ...baseState,
            orders: baseState.orders.map(
              ({ offlinePending: _pending, offlineQueuedAt: _queuedAt, ...clean }) => clean
            ),
          };
        }

        const syncedOk = await executeSingleSync(baseState, false);
        if (!syncedOk) {
          updateOfflineKasirQueueStatus(
            latestQueue.map((item) => item.queueId),
            'error',
            'Gagal terhubung ke server',
            true
          );
          if (manual) {
            showToast('Sinkronisasi gagal sementara — akan dicoba ulang otomatis saat online');
          }
          return { synced: 0, remaining: loadOfflineKasirQueue().length };
        }

        const syncedIds = latestQueue.map((item) => item.queueId);
        const remainingQueue = removeOfflineKasirTxs(syncedIds);
        setOfflineKasirPendingCount(remainingQueue.length);
        const syncedAt = new Date().toISOString();
        setOfflineKasirLastSyncedAt(syncedAt);

        const syncedIdSet = new Set(syncedIds);
        const finalizedState: PersistedState = {
          ...baseState,
          orders: baseState.orders.map((o) => {
            if (!syncedIdSet.has(o.id) && !o.offlinePending) return o;
            const { offlinePending: _pending, offlineQueuedAt: _queuedAt, ...clean } = o;
            return clean;
          }),
        };
        stateRef.current = finalizedState;
        setState(finalizedState);

        recordAdminActivity(
          'order',
          'Sinkronisasi Kasir Offline',
          `${syncedIds.length} transaksi kasir offline berhasil disinkronkan ke server.`
        );
        showToast(
          `${syncedIds.length} transaksi kasir offline berhasil disinkronkan ke server`
        );
        return { synced: syncedIds.length, remaining: remainingQueue.length };
      } catch {
        updateOfflineKasirQueueStatus(
          queueIds,
          'error',
          'Koneksi terputus saat sinkronisasi',
          true
        );
        if (manual) {
          showToast('Koneksi terputus — transaksi tetap aman tersimpan di perangkat');
        }
        return { synced: 0, remaining: loadOfflineKasirQueue().length };
      } finally {
        setIsSyncingOfflineKasir(false);
        offlineKasirSyncInFlightRef.current = null;
      }
    })();

    offlineKasirSyncInFlightRef.current = runner;
    return runner;
  };

  syncOfflineKasirQueueRef.current = syncOfflineKasirQueue;

  useEffect(() => {
    const syncQueueCount = () => {
      setOfflineKasirPendingCount(loadOfflineKasirQueue().length);
    };
    const handleOnlineOrVisible = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (loadOfflineKasirQueue().length > 0 && hasAdminAuth()) {
        void syncOfflineKasirQueueRef.current?.(false);
      }
    };
    const handleOnline = () => {
      if (loadOfflineKasirQueue().length > 0) {
        if (hasAdminAuth()) {
          void syncOfflineKasirQueueRef.current?.(false);
        } else {
          showToast(
            `Koneksi kembali online — login kasir untuk menyinkronkan ${loadOfflineKasirQueue().length} transaksi offline`
          );
        }
      }
    };
    window.addEventListener(OFFLINE_KASIR_QUEUE_EVENT, syncQueueCount);
    window.addEventListener('storage', syncQueueCount);
    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleOnlineOrVisible);
    document.addEventListener('visibilitychange', handleOnlineOrVisible);
    return () => {
      window.removeEventListener(OFFLINE_KASIR_QUEUE_EVENT, syncQueueCount);
      window.removeEventListener('storage', syncQueueCount);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleOnlineOrVisible);
      document.removeEventListener('visibilitychange', handleOnlineOrVisible);
    };
  }, []);

  useEffect(() => {
    if (offlineKasirPendingCount <= 0 || !isAdminAuthed) return;
    const retryTimer = window.setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        void syncOfflineKasirQueueRef.current?.(false);
      }
    }, 20000);
    return () => window.clearInterval(retryTimer);
  }, [offlineKasirPendingCount, isAdminAuthed]);

  const recordKasirSale = (sale: {
    customerName: string;
    customerWa?: string;
    paymentMethod: 'Tunai' | 'QRIS' | 'Transfer Bank' | 'Kartu Debit/EDC' | 'E-Wallet';
    cashReceived?: number;
    discountAmount?: number;
    promoCode?: string;
    promoDiscount?: number;
    manualDiscount?: number;
    taxLabel?: string;
    taxRatePercent?: number;
    taxAmount?: number;
    notes?: string;
    branchId?: string;
    shoppingBags?: Array<{ label: string; price: number; qty: number }>;
    items: Array<{ productId: number; sku: string; name: string; price: number; qty: number }>;
  }): OrderRecord => {
    const bags = (sale.shoppingBags || []).filter((b) => b.qty > 0);
    const itemsSubtotal = sale.items.reduce((sum, it) => sum + it.price * it.qty, 0);
    const bagsSubtotal = bags.reduce((sum, b) => sum + b.price * b.qty, 0);
    const subtotal = itemsSubtotal + bagsSubtotal;
    const discount = Math.max(0, Math.min(subtotal, Math.round(sale.discountAmount || 0)));
    const taxableBase = Math.max(0, subtotal - discount);
    const currentTaxSettings = sanitizeKasirTaxSettings(stateRef.current.kasirTaxSettings);
    const effectiveTaxLabel = (sale.taxLabel || currentTaxSettings.label || 'PPN').trim();
    const effectiveTaxRate =
      typeof sale.taxRatePercent === 'number' && Number.isFinite(sale.taxRatePercent)
        ? Math.min(100, Math.max(0, sale.taxRatePercent))
        : currentTaxSettings.enabled
          ? currentTaxSettings.ratePercent
          : 0;
    const effectiveTaxAmount =
      typeof sale.taxAmount === 'number' && Number.isFinite(sale.taxAmount)
        ? Math.max(0, Math.round(sale.taxAmount))
        : effectiveTaxRate > 0
          ? Math.round(taxableBase * (effectiveTaxRate / 100))
          : 0;
    const netTotal = taxableBase + effectiveTaxAmount;
    const now = new Date();
    const timeLabel = `${now.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    })} · ${now.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })}`;
    const invoiceId = `POS-${now.getFullYear()}-${String(now.getHours()).padStart(2, '0')}${String(
      now.getMinutes()
    ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}-${Math.floor(
      10 + Math.random() * 89
    )}`;
    const qtyByProdId = new Map<number, number>();
    sale.items.forEach((it) => {
      qtyByProdId.set(it.productId, (qtyByProdId.get(it.productId) || 0) + it.qty);
    });
    const currentBranches = stateRef.current.branches || INITIAL_BRANCHES;
    const activeBranch =
      currentBranches.find((b) => b.id === sale.branchId) ||
      currentBranches.find((b) => b.id === activeAdminSession?.assignedBranchId) ||
      resolveMainBranch(currentBranches);
    const cashierName = activeAdminSession?.displayName || 'Kasir Bunawan';
    const branchTag = activeBranch ? `${activeBranch.name} (${activeBranch.code})` : 'Butik Utama';
    const payGroup = sale.paymentMethod === 'Tunai' ? 'Tunai' : 'Non Tunai';
    const changeAmt =
      sale.paymentMethod === 'Tunai' && typeof sale.cashReceived === 'number'
        ? Math.max(0, sale.cashReceived - netTotal)
        : 0;
    const cleanPromoCode = sale.promoCode?.trim().toUpperCase();
    const promoDiscAmt = Math.max(0, Math.round(sale.promoDiscount || 0));
    const manualDiscAmt = Math.max(0, Math.round(sale.manualDiscount || 0));
    const proofParts = [
      `Nota Kasir (${cashierName} · ${branchTag})`,
      promoDiscAmt > 0 && cleanPromoCode ? `Promo ${cleanPromoCode} -${formatRp(promoDiscAmt)}` : '',
      manualDiscAmt > 0 ? `Diskon Manual -${formatRp(manualDiscAmt)}` : '',
      promoDiscAmt === 0 && manualDiscAmt === 0 && discount > 0 ? `Diskon ${formatRp(discount)}` : '',
      effectiveTaxAmount > 0 ? `${effectiveTaxLabel} ${effectiveTaxRate}% +${formatRp(effectiveTaxAmount)}` : '',
      sale.paymentMethod === 'Tunai' && typeof sale.cashReceived === 'number'
        ? `Tunai ${formatRp(sale.cashReceived)} · Kembali ${formatRp(changeAmt)}`
        : '',
      sale.notes?.trim() ? `Catatan: ${sale.notes.trim()}` : '',
    ].filter(Boolean);

    const isOfflineNow = typeof navigator !== 'undefined' && !navigator.onLine;
    const queuedAtIso = now.toISOString();
    const stockDeltas = Array.from(qtyByProdId.entries()).map(([productId, qty]) => ({
      productId,
      branchId: activeBranch?.id,
      qty,
    }));

    const newOrder: OrderRecord = {
      id: invoiceId,
      status: 'Lunas',
      orderType: 'cart',
      name: sale.customerName.trim() || 'Pelanggan Walk-In',
      wa: sale.customerWa?.trim() || '-',
      email: 'kasir@bunawanatelier.id',
      address: `Transaksi Langsung di ${branchTag}`,
      payment: `Kasir (${payGroup}) · ${sale.paymentMethod}`,
      proof: proofParts.join(' · '),
      total: netTotal,
      items: [
        ...sale.items.map(
          (it) => `${it.name} [${it.sku}] (${it.qty}x @ ${formatRp(it.price)})`
        ),
        ...bags.map(
          (b) => `Kantung Belanja: ${b.label} [BAG] (${b.qty}x @ ${formatRp(b.price)})`
        ),
      ],
      createdAt: timeLabel,
      offlinePending: isOfflineNow ? true : undefined,
      offlineQueuedAt: isOfflineNow ? queuedAtIso : undefined,
    };

    const nextState: PersistedState = {
      ...stateRef.current,
      orders: [newOrder, ...stateRef.current.orders],
      products: stateRef.current.products.map((p) => {
        const boughtQty = qtyByProdId.get(p.id) || 0;
        if (boughtQty <= 0) return p;
        if (activeBranch) {
          const normalized = getNormalizedBranchStocks(p, stateRef.current.branches);
          const currentBranchStock = getProductBranchStock(
            p,
            activeBranch.id,
            stateRef.current.branches
          );
          const nextBranchStocks = {
            ...normalized,
            [activeBranch.id]: Math.max(0, currentBranchStock - boughtQty),
          };
          return {
            ...p,
            branchStocks: nextBranchStocks,
            stock: sumBranchStocks(
              nextBranchStocks,
              stateRef.current.branches,
              p.stock - boughtQty
            ),
          };
        }
        return {
          ...p,
          stock: Math.max(0, p.stock - boughtQty),
        };
      }),
    };
    stateRef.current = nextState;
    setState(nextState);

    const queueLocally = (reason?: string) => {
      const updatedQueue = enqueueOfflineKasirTx({
        order: newOrder,
        stockDeltas,
        cashierName,
        branchTag,
        createdAtIso: queuedAtIso,
        lastError: reason,
      });
      setOfflineKasirPendingCount(updatedQueue.length);
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === invoiceId
            ? { ...o, offlinePending: true, offlineQueuedAt: queuedAtIso }
            : o
        ),
      }));
    };

    if (isOfflineNow || !hasAdminAuth() || isOfflineSessionActiveRef.current) {
      queueLocally(isOfflineNow ? 'Mode offline aktif' : undefined);
      showToast(
        `Transaksi ${invoiceId} (${formatRp(netTotal)}) disimpan di perangkat — akan sinkron otomatis saat online`
      );
      return newOrder;
    }

    void syncStoreToServer(nextState, false).then((syncedOk) => {
      if (!syncedOk) {
        queueLocally('Koneksi ke server terputus');
        showToast(
          `Jaringan terputus — transaksi ${invoiceId} disimpan di perangkat & akan sinkron otomatis`
        );
      }
    });

    recordAdminActivity(
      'order',
      'Transaksi Kasir Digital',
      `${invoiceId} (${sale.paymentMethod}) senilai ${formatRp(netTotal)} untuk ${newOrder.name}.`,
      invoiceId
    );
    showToast(`Transaksi ${invoiceId} (${formatRp(netTotal)}) tersimpan & stok diperbarui`);
    return newOrder;
  };

  const addPreloved = (p: {
    name: string;
    cat: PrelovedItem['cat'];
    cond: string;
    price: number;
    img?: string;
    photoScaleMode?: DiaryPhotoScaleMode;
  }) => {
    const newItem: PrelovedItem = {
      id: Date.now(),
      name: p.name,
      cat: p.cat,
      cond: p.cond,
      price: p.price,
      sold: false,
      showcase: false,
      img: p.img || INITIAL_PRELOVED[0].img,
      photoScaleMode: p.photoScaleMode || 'scale-fit',
    };
    commitAdminState((prev) => ({ ...prev, preloved: [newItem, ...prev.preloved] }));
    showToast(`${p.name} disimpan ke Preloved & Database`);
  };

  const updatePreloved = (
    id: number,
    patch: Partial<Pick<PrelovedItem, 'name' | 'cat' | 'cond' | 'price' | 'img' | 'photoScaleMode'>>
  ) => {
    commitAdminState((prev) => ({
      ...prev,
      preloved: prev.preloved.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
    showToast('Perubahan barang preloved disimpan');
  };

  const deletePreloved = (id: number) => {
    const target = stateRef.current.preloved.find((p) => p.id === id);
    commitAdminState((prev) => ({
      ...prev,
      preloved: prev.preloved.filter((p) => p.id !== id),
    }));
    showToast(`${target?.name || 'Barang preloved'} dihapus permanen`);
  };

  const togglePrelovedSold = (id: number) => {
    commitAdminState((prev) => ({
      ...prev,
      preloved: prev.preloved.map((p) => (p.id === id ? { ...p, sold: !p.sold } : p)),
    }));
  };

  const togglePrelovedShowcase = (id: number) => {
    commitAdminState((prev) => ({
      ...prev,
      preloved: prev.preloved.map((p) => (p.id === id ? { ...p, showcase: !p.showcase } : p)),
    }));
  };

  const toggleHotCategory = (id: CategoryId) => {
    commitAdminState((prev) => ({
      ...prev,
      hotCategories: prev.hotCategories.map((hc) =>
        hc.id === id ? { ...hc, active: !hc.active } : hc
      ),
    }));
    showToast('Pengaturan Hot Categories disimpan');
  };

  const addTrip = (t: {
    country?: string;
    regionScope?: 'mancanegara' | 'domestik';
    city?: string;
    dest: string;
    spot: string;
    closePo: string;
    eta: string;
    fee: number;
    lat: number;
    lng: number;
  }) => {
    const fallbackCity = t.dest.split('(')[0].trim().split(' ')[0];
    const resolvedScope: 'mancanegara' | 'domestik' =
      t.regionScope ||
      ((t.country || '').trim().toLowerCase() === 'indonesia' ? 'domestik' : 'mancanegara');
    const resolvedCountry =
      resolvedScope === 'domestik'
        ? 'Indonesia'
        : t.country?.trim() || extractTripCountry({ dest: t.dest, city: t.city || fallbackCity });
    const cityName = t.city?.trim() || fallbackCity;
    const key = cityName.toLowerCase().replace(/[^a-z0-9]/g, '') + '-' + Date.now().toString().slice(-3);
    const x = Math.max(8, Math.min(92, Math.round(((t.lng + 180) / 360) * 100)));
    const y = Math.max(12, Math.min(88, Math.round(((90 - t.lat) / 180) * 100)));

    const newTrip: JastipTrip = {
      id: Date.now(),
      key,
      country: resolvedCountry,
      regionScope: resolvedScope,
      city: cityName,
      dest: t.dest,
      badge: `${cityName} • ${t.closePo}`,
      spot: t.spot,
      dates: `${t.closePo} – ${t.eta} 2026`,
      closePo: t.closePo,
      eta: t.eta,
      fee: t.fee,
      open: true,
      showcase: false,
      x,
      y,
      lat: Number(t.lat.toFixed(4)),
      lng: Number(t.lng.toFixed(4)),
      storePlaceholder: `Contoh: ${t.spot}`,
      stops: [
        { day: t.closePo, place: t.spot, note: 'Titik belanja utama dan koleksi terbatas' },
      ],
    };
    const pubTripNotif: PublicNotificationItem = {
      id: `pub-trip-${newTrip.id}`,
      type: 'new_trip',
      title: 'Perjalanan Baru Dibuka',
      message: `${t.dest} · ${t.spot} (Tutup PO ${t.closePo})`,
      createdAt: 'Baru saja',
      timestamp: Date.now(),
      targetScreen: 'mytrip',
      targetParams: { tripKey: newTrip.key },
    };
    commitAdminState((prev) => ({
      ...prev,
      trips: [newTrip, ...prev.trips],
      publicNotifications: [pubTripNotif, ...prev.publicNotifications].slice(0, 30),
    }));
    showToast(`Trip ${t.dest} & pin peta berhasil disimpan`);
  };

  const deleteTrip = (id: number) => {
    const target = stateRef.current.trips.find((t) => t.id === id);
    commitAdminState((prev) => ({
      ...prev,
      trips: prev.trips.filter((t) => t.id !== id),
      publicNotifications: prev.publicNotifications.filter((n) => n.id !== `pub-trip-${id}`),
    }));
    showToast(`Trip ${target?.dest || ''} dihapus`);
  };

  const toggleTripOpen = (id: number) => {
    commitAdminState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) => (t.id === id ? { ...t, open: !t.open } : t)),
    }));
  };

  const toggleTripShowcase = (id: number) => {
    commitAdminState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) => (t.id === id ? { ...t, showcase: !t.showcase } : t)),
    }));
  };

  const compressTripImageBlob = async (
    file: File
  ): Promise<{ ok: boolean; blob?: Blob; error?: string }> => {
    const mime = (file.type || '').split(';')[0].trim().toLowerCase();
    const isGif = mime === 'image/gif' || /\.gif$/i.test(file.name);
    const isServerSafeMime =
      mime === 'image/jpeg' ||
      mime === 'image/jpg' ||
      mime === 'image/png' ||
      mime === 'image/webp' ||
      mime === 'image/gif';
    const isServerSafeExt = /\.(jpg|jpeg|png|webp|gif)$/i.test(file.name);
    const isAlreadyServerSafe = isServerSafeMime || (!mime && isServerSafeExt);

    if (isGif) {
      if (file.size <= 10 * 1024 * 1024) {
        return { ok: true, blob: file };
      }
      return { ok: false, error: 'Ukuran file GIF maksimal 10 MB.' };
    }

    if (isAlreadyServerSafe && file.size <= 900 * 1024) {
      return { ok: true, blob: file };
    }

    if (typeof document === 'undefined') {
      return isAlreadyServerSafe
        ? { ok: true, blob: file }
        : { ok: false, error: 'Format foto tidak didukung di lingkungan ini.' };
    }

    return new Promise((resolve) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      let settled = false;

      const finish = (result: { ok: boolean; blob?: Blob; error?: string }) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        URL.revokeObjectURL(objectUrl);
        resolve(result);
      };

      const timeoutId = window.setTimeout(() => {
        if (isAlreadyServerSafe && file.size <= 10 * 1024 * 1024) {
          finish({ ok: true, blob: file });
        } else {
          finish({
            ok: false,
            error: 'Waktu memproses foto habis. Gunakan foto JPG, PNG, atau WebP.',
          });
        }
      }, 12000);

      img.onload = () => {
        try {
          const maxDim = 1600;
          let targetW = img.naturalWidth || 1200;
          let targetH = img.naturalHeight || 900;
          if (targetW > maxDim || targetH > maxDim) {
            const ratio = Math.min(maxDim / targetW, maxDim / targetH);
            targetW = Math.max(1, Math.round(targetW * ratio));
            targetH = Math.max(1, Math.round(targetH * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            if (isAlreadyServerSafe) {
              finish({ ok: true, blob: file });
            } else {
              finish({
                ok: false,
                error: 'Browser gagal memproses kanvas foto. Gunakan foto JPG, PNG, atau WebP.',
              });
            }
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          canvas.toBlob(
            (blob) => {
              if (blob && blob.size > 0 && (!isAlreadyServerSafe || blob.size < file.size)) {
                finish({ ok: true, blob });
              } else if (isAlreadyServerSafe) {
                finish({ ok: true, blob: file });
              } else {
                finish({
                  ok: false,
                  error: 'Gagal mengonversi format foto. Gunakan format JPG, PNG, atau WebP.',
                });
              }
            },
            'image/jpeg',
            0.85
          );
        } catch {
          if (isAlreadyServerSafe) {
            finish({ ok: true, blob: file });
          } else {
            finish({
              ok: false,
              error: 'Gagal memproses format foto ini. Gunakan foto JPG, PNG, atau WebP.',
            });
          }
        }
      };
      img.onerror = () => {
        if (isAlreadyServerSafe) {
          finish({ ok: true, blob: file });
        } else {
          finish({
            ok: false,
            error:
              'Format foto ini (seperti HEIC/HEIF) belum didukung browser. Ubah format ke JPG, PNG, atau WebP.',
          });
        }
      };
      img.src = objectUrl;
    });
  };

  const uploadTripPostPhoto = async (
    file: File
  ): Promise<{ ok: boolean; url?: string; error?: string }> => {
    const maxRawBytes = 15 * 1024 * 1024;
    if (file.size > maxRawBytes) {
      return { ok: false, error: 'Ukuran file foto terlalu besar (maksimal 15 MB sebelum kompresi).' };
    }
    const hasImageExt = /\.(jpg|jpeg|png|webp|gif|heic|heif|avif|bmp)$/i.test(file.name);
    if (!file.type.startsWith('image/') && !hasImageExt) {
      return { ok: false, error: 'Pilih file foto dengan format JPG, PNG, WebP, atau GIF.' };
    }

    const prepared = await compressTripImageBlob(file);
    if (!prepared.ok || !prepared.blob) {
      return { ok: false, error: prepared.error || 'Format foto tidak didukung.' };
    }
    const preparedBlob = prepared.blob;
    if (preparedBlob.size > 10 * 1024 * 1024) {
      return { ok: false, error: 'Ukuran foto setelah kompresi masih melebihi 10 MB.' };
    }

    const mimeType = preparedBlob.type || file.type || 'image/jpeg';
    try {
      const res = await fetch('/api/trip-posts/upload-photo', {
        method: 'POST',
        headers: {
          'Content-Type': mimeType,
          'X-File-Name': encodeURIComponent(file.name || 'trip-photo.jpg'),
        },
        body: preparedBlob,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        url?: string;
        error?: string;
      };
      if (res.ok && data.ok && data.url) {
        return { ok: true, url: data.url };
      }
      return { ok: false, error: data.error || 'Gagal mengunggah foto trip ke server.' };
    } catch {
      return { ok: false, error: 'Tidak dapat menghubungi server untuk mengunggah foto.' };
    }
  };

  const refreshTripPosts = async () => {
    try {
      const res = await fetch('/api/trip-posts');
      if (!res.ok) return;
      const data = (await res.json().catch(() => ({}))) as { tripPosts?: PublicTripPost[] };
      if (Array.isArray(data.tripPosts)) {
        setState((prev) => ({
          ...prev,
          tripPosts: data.tripPosts || [],
        }));
      }
    } catch {
      // ignore network error
    }
  };

  const addTripPost = async (post: {
    authorName: string;
    locationName: string;
    caption?: string;
    photoUrl: string;
    lat: number;
    lng: number;
    accuracy?: number;
    coordSource: 'gps' | 'map';
  }): Promise<{ ok: boolean; post?: PublicTripPost; error?: string }> => {
    const cleanAuthor = post.authorName.replace(/^@/, '').trim().slice(0, 60);
    const cleanLocation = post.locationName.trim().slice(0, 100);
    const cleanCaption = (post.caption || '').trim().slice(0, 500);

    if (!cleanAuthor || !cleanLocation) {
      return { ok: false, error: 'Nama pengirim dan nama lokasi wajib diisi.' };
    }

    const modCheck = moderateCommentByBalqis({
      user: cleanAuthor,
      text: `${cleanLocation}. ${cleanCaption}`.trim(),
    });
    if (!modCheck.allowed) {
      const reason = modCheck.reason || 'Konten postingan ditahan oleh filter moderasi Balqis.';
      showToast(reason);
      return { ok: false, error: reason };
    }

    try {
      const res = await fetch('/api/trip-posts/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authorName: cleanAuthor,
          locationName: cleanLocation,
          caption: cleanCaption,
          photoUrl: post.photoUrl,
          lat: post.lat,
          lng: post.lng,
          accuracy: post.accuracy,
          coordSource: post.coordSource,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        post?: PublicTripPost;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.post) {
        const msg = data.error || 'Gagal menyimpan postingan foto trip ke peta.';
        showToast(msg);
        return { ok: false, error: msg };
      }

      lastPublicCatalogRawRef.current = '';
      setState((prev) => ({
        ...prev,
        tripPosts: [data.post!, ...prev.tripPosts.filter((p) => p.id !== data.post!.id)].slice(0, 200),
      }));
      showToast(`Foto trip di "${cleanLocation}" berhasil disimpan pada peta`);
      if (hasAdminAuth()) void refreshAdminNotifications();
      return { ok: true, post: data.post };
    } catch {
      const msg = 'Gagal terhubung ke server saat menyimpan postingan trip.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const deleteTripPost = async (postId: string): Promise<boolean> => {
    if (!hasAdminAuth()) {
      showToast('Login admin diperlukan untuk menghapus postingan trip');
      return false;
    }
    try {
      const res = await adminFetch(`/api/admin/trip-posts/${encodeURIComponent(postId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        showToast(err.error || 'Gagal menghapus postingan trip');
        return false;
      }
      lastPublicCatalogRawRef.current = '';
      setState((prev) => ({
        ...prev,
        tripPosts: prev.tripPosts.filter((p) => p.id !== postId),
      }));
      showToast('Postingan foto trip berhasil dihapus dari peta');
      return true;
    } catch {
      showToast('Terjadi kendala saat menghapus postingan trip');
      return false;
    }
  };

  const persistMapDestinationToServer = async (item: CustomMapDestination): Promise<void> => {
    try {
      const res = await fetch('/api/map/destinations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      });
      if (res.ok) {
        lastPublicCatalogRawRef.current = '';
      }
    } catch {
      // Keep local pin immediately even if offline
    }
  };

  const addCustomMapDestination = (dest: {
    name: string;
    subtitle: string;
    lat: number;
    lng: number;
    categoryLabel?: string;
    addedBy?: 'user' | 'balqis';
  }): CustomMapDestination => {
    const newItem: CustomMapDestination = {
      id: `custom-pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: dest.name.trim() || `Pin (${dest.lat.toFixed(4)}, ${dest.lng.toFixed(4)})`,
      subtitle:
        dest.subtitle.trim() ||
        `Koordinat GPS ${dest.lat.toFixed(5)}, ${dest.lng.toFixed(5)}`,
      lat: Number(dest.lat.toFixed(6)),
      lng: Number(dest.lng.toFixed(6)),
      categoryLabel: dest.categoryLabel || 'Pin Balqis & Pengguna',
      addedBy: dest.addedBy || 'user',
      createdAt: new Date().toISOString(),
    };
    setState((prev) => {
      const existingList = Array.isArray(prev.customMapDestinations)
        ? prev.customMapDestinations
        : [];
      const deduped = existingList.filter(
        (d) =>
          Math.abs(d.lat - newItem.lat) > 0.0002 ||
          Math.abs(d.lng - newItem.lng) > 0.0002 ||
          d.name.toLowerCase() !== newItem.name.toLowerCase()
      );
      return {
        ...prev,
        customMapDestinations: [newItem, ...deduped].slice(0, 50),
      };
    });
    void persistMapDestinationToServer(newItem);
    return newItem;
  };

  const updateCustomMapDestinationName = (id: string, name: string) => {
    const safeName = name.trim().slice(0, 120);
    if (!id || !safeName) return;
    setState((prev) => ({
      ...prev,
      customMapDestinations: (prev.customMapDestinations || []).map((d) =>
        d.id === id ? { ...d, name: safeName } : d
      ),
    }));
    void fetch(`/api/map/destinations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: safeName }),
    })
      .then((res) => {
        if (res.ok) lastPublicCatalogRawRef.current = '';
      })
      .catch(() => {
        // Keep updated name locally even if offline
      });
    showToast(`Nama pin diperbarui menjadi "${safeName}"`);
  };

  const removeCustomMapDestination = (id: string) => {
    setState((prev) => ({
      ...prev,
      customMapDestinations: (prev.customMapDestinations || []).filter((d) => d.id !== id),
    }));
    if (hasAdminAuth()) {
      void adminFetch(`/api/map/destinations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
        .then((res) => {
          if (res.ok) lastPublicCatalogRawRef.current = '';
        })
        .catch(() => {});
    }
    showToast('Pin lokasi dihapus dari daftar peta');
  };

  const getAdminAuthHeaders = (): Record<string, string> => buildAdminHeaders();

  const addMovie = (m: {
    title: string;
    genre: string;
    duration: string;
    streamUrl?: string;
    poster?: string;
    desc?: string;
  }) => {
    const resolvedPoster =
      m.poster || (m.streamUrl ? toYouTubeThumbnailUrl(m.streamUrl) : null) || INITIAL_MOVIES[0].poster;
    const newMovie: MovieItem = {
      id: Date.now(),
      title: m.title,
      genre: m.genre,
      year: '2026',
      duration: m.duration,
      totalTime: m.duration || '10:00',
      rating: '4.9',
      featured: false,
      published: true,
      poster: resolvedPoster,
      streamUrl: m.streamUrl,
      desc: m.desc?.trim() || `Video streaming YouTube di Playlist Bunawan Atelier: ${m.title}.`,
    };
    try {
      localStorage.setItem('bunawan_playlist_autonext_v1', '1');
    } catch {
      // ignore storage errors
    }
    commitAdminState((prev) => ({
      ...prev,
      movies: [newMovie, ...prev.movies],
      movieApiSettings: {
        ...prev.movieApiSettings,
        autoPlay: true,
        autoPlayNext: true,
      },
    }));
    showToast(`"${m.title}" disimpan ke Playlist (Auto-Play & Auto-Next Aktif)`);
  };

  const addPublicPlaylistItem = async (m: {
    title: string;
    streamUrl: string;
    genre?: string;
    duration?: string;
    poster?: string;
    desc?: string;
    channel?: string;
  }): Promise<{ item: MovieItem; duplicate: boolean }> => {
    const cleanUrl = m.streamUrl.trim();
    const vid = extractYouTubeVideoId(cleanUrl);
    const pid = extractYouTubePlaylistId(cleanUrl);
    const canonicalUrl = vid
      ? `https://www.youtube.com/watch?v=${vid}`
      : pid
        ? `https://www.youtube.com/playlist?list=${pid}`
        : cleanUrl;

    try {
      localStorage.setItem('bunawan_playlist_autonext_v1', '1');
    } catch {
      // ignore storage errors
    }

    const existingLocal = stateRef.current.movies.find((item) =>
      vid
        ? extractYouTubeVideoId(item.streamUrl || '') === vid
        : Boolean(pid && extractYouTubePlaylistId(item.streamUrl || '') === pid)
    );

    const localMovie: MovieItem = existingLocal || {
      id: Date.now() + Math.floor(Math.random() * 1000),
      title: m.title.trim() || (vid ? `Video YouTube (${vid})` : `Playlist YouTube (${pid || 'Publik'})`),
      genre: m.genre?.trim() || 'Musik / Hiburan',
      year: '2026',
      duration: m.duration?.trim() || (vid ? 'YouTube' : 'Playlist'),
      totalTime: m.duration?.trim() || (vid ? 'YouTube' : 'Playlist'),
      rating: '4.9',
      featured: false,
      published: true,
      poster: m.poster || toYouTubeThumbnailUrl(canonicalUrl) || INITIAL_MOVIES[0].poster,
      streamUrl: canonicalUrl,
      desc:
        m.desc?.trim() ||
        `Ditambahkan ke Playlist Publik Bunawan Atelier oleh Balqis${m.channel ? ` · ${m.channel}` : ''}.`,
    };

    const canPersistAdmin =
      isAdminAuthed &&
      !(
        activeAdminSession?.accountType === 'staff' &&
        !activeAdminSession.allowedTabs.includes('movies')
      );

    if (!existingLocal) {
      if (canPersistAdmin) {
        commitAdminState((prev) => ({
          ...prev,
          movies: [localMovie, ...prev.movies],
          movieApiSettings: {
            ...prev.movieApiSettings,
            enableMovies: true,
            autoPlay: true,
            autoPlayNext: true,
          },
        }));
      } else {
        setState((prev) => ({
          ...prev,
          movies: [localMovie, ...prev.movies],
          movieApiSettings: {
            ...prev.movieApiSettings,
            enableMovies: true,
            autoPlay: true,
            autoPlayNext: true,
          },
        }));
      }
    }

    // Sync to shared public playlist on server for every visitor
    try {
      const res = await fetch('/api/public/playlist/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: localMovie.title,
          streamUrl: localMovie.streamUrl,
          genre: localMovie.genre,
          duration: localMovie.duration,
          poster: localMovie.poster,
          desc: localMovie.desc,
          channel: m.channel,
        }),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          duplicate?: boolean;
          item?: MovieItem;
        };
        if (data.item && typeof data.item.id === 'number') {
          if (!data.duplicate && data.item.id !== localMovie.id) {
            setState((prev) => ({
              ...prev,
              movies: prev.movies.map((mv) => (mv.id === localMovie.id ? data.item! : mv)),
            }));
          }
          return { item: data.item, duplicate: Boolean(data.duplicate || existingLocal) };
        }
      }
    } catch {
      // keep local state even if offline
    }

    return { item: localMovie, duplicate: Boolean(existingLocal) };
  };

  const updateMovie = (
    id: number,
    patch: Partial<Pick<MovieItem, 'title' | 'genre' | 'duration' | 'streamUrl' | 'poster' | 'desc'>>
  ) => {
    commitAdminState((prev) => ({
      ...prev,
      movies: prev.movies.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
    showToast('Perubahan video My Channel disimpan');
  };

  const deleteMovie = (id: number) => {
    const target = stateRef.current.movies.find((m) => m.id === id);
    commitAdminState((prev) => ({
      ...prev,
      movies: prev.movies.filter((m) => m.id !== id),
    }));
    showToast(`Video "${target?.title || ''}" dihapus dari My Channel`);
  };

  const toggleMovieFeatured = (id: number) => {
    commitAdminState((prev) => ({
      ...prev,
      movies: prev.movies.map((m) => ({ ...m, featured: m.id === id })),
    }));
  };

  const toggleMoviePublished = (id: number) => {
    commitAdminState((prev) => ({
      ...prev,
      movies: prev.movies.map((m) => (m.id === id ? { ...m, published: !m.published } : m)),
    }));
  };

  const addTvChannel = (c: {
    name: string;
    category: TvCategory;
    country: string;
    streamUrl: string;
    protocol?: StreamProtocol;
    logo?: string;
  }) => {
    const url = c.streamUrl.trim();
    const detectedProtocol: StreamProtocol =
      c.protocol || (url.includes('.m3u8') ? 'hls' : url.includes('.mp4') ? 'mp4' : 'hls');

    const newChannel: TvChannelItem = {
      id: Date.now(),
      name: c.name.trim() || 'Saluran TV Open-Source',
      category: c.category,
      country: c.country.trim() || 'Global',
      streamUrl: url || INITIAL_TV_CHANNELS[0].streamUrl,
      protocol: detectedProtocol,
      logo: c.logo || IMAGES.hero,
      live: true,
      published: true,
    };
    commitAdminState((prev) => ({ ...prev, tvChannels: [newChannel, ...prev.tvChannels] }));
    showToast(`Saluran TV "${newChannel.name}" disimpan`);
  };

  const deleteTvChannel = (id: number) => {
    const target = stateRef.current.tvChannels.find((c) => c.id === id);
    commitAdminState((prev) => ({
      ...prev,
      tvChannels: prev.tvChannels.filter((c) => c.id !== id),
    }));
    showToast(`Saluran "${target?.name || ''}" dihapus`);
  };

  const toggleTvChannelPublished = (id: number) => {
    commitAdminState((prev) => ({
      ...prev,
      tvChannels: prev.tvChannels.map((c) =>
        c.id === id ? { ...c, published: !c.published } : c
      ),
    }));
  };

  const setSongVolume = useCallback((volume: number) => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.85));
    setSongVolumeState(clamped);
    if (songAudioRef.current) {
      songAudioRef.current.volume = clamped;
    }
  }, []);

  const setSongPlaybackTime = useCallback((currentTime: number, duration: number) => {
    setSongCurrentTime(Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0);
    setSongDuration(Number.isFinite(duration) && duration >= 0 ? duration : 0);
  }, []);

  const addPublicSong = useCallback(
    (s: {
      title: string;
      artist?: string;
      audioUrl: string;
      coverUrl?: string;
      duration?: string;
      genre?: string;
      addedBy?: 'admin' | 'buna';
    }): SongItem | null => {
      const cleanUrl = (s.audioUrl || '').trim();
      if (!isSafeAudioUrl(cleanUrl)) {
        showToast('Tautan lagu harus berupa URL http/https yang valid');
        return null;
      }
      const existing = stateRef.current.songs.find(
        (item) => item.audioUrl.trim().toLowerCase() === cleanUrl.toLowerCase()
      );
      if (existing) {
        return existing;
      }
      const created: SongItem = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        title: (s.title || '').trim().slice(0, 140) || 'Lagu Audio',
        artist: (s.artist || '').trim().slice(0, 100) || 'Artis',
        audioUrl: cleanUrl,
        format: detectSongFormat(cleanUrl),
        coverUrl:
          s.coverUrl && /^https?:\/\//i.test(s.coverUrl.trim())
            ? s.coverUrl.trim().slice(0, 500)
            : undefined,
        duration: s.duration?.trim().slice(0, 24) || undefined,
        genre: (s.genre || '').trim().slice(0, 48) || 'Musik',
        published: true,
        addedBy: s.addedBy === 'admin' ? 'admin' : 'buna',
      };
      setState((prev) => ({
        ...prev,
        songs: [created, ...prev.songs].slice(0, 150),
      }));
      void fetch('/api/public/songs/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: created.title,
          artist: created.artist,
          audioUrl: created.audioUrl,
          coverUrl: created.coverUrl,
          duration: created.duration,
          genre: created.genre,
          addedBy: created.addedBy,
        }),
      }).catch(() => {});
      return created;
    },
    []
  );

  const addSong = useCallback(
    (s: {
      title: string;
      artist?: string;
      audioUrl: string;
      coverUrl?: string;
      duration?: string;
      genre?: string;
      addedBy?: 'admin' | 'buna';
    }): SongItem | null => {
      const cleanUrl = (s.audioUrl || '').trim();
      if (!isSafeAudioUrl(cleanUrl)) {
        showToast('Tautan audio lagu harus berupa URL http/https yang valid');
        return null;
      }
      const existing = stateRef.current.songs.find(
        (item) => item.audioUrl.trim().toLowerCase() === cleanUrl.toLowerCase()
      );
      if (existing) {
        showToast(`Lagu "${existing.title}" sudah ada di playlist`);
        return existing;
      }
      const created: SongItem = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        title: (s.title || '').trim().slice(0, 140) || 'Lagu Audio',
        artist: (s.artist || '').trim().slice(0, 100) || 'Artis',
        audioUrl: cleanUrl,
        format: detectSongFormat(cleanUrl),
        coverUrl:
          s.coverUrl && /^https?:\/\//i.test(s.coverUrl.trim())
            ? s.coverUrl.trim().slice(0, 500)
            : undefined,
        duration: s.duration?.trim().slice(0, 24) || undefined,
        genre: (s.genre || '').trim().slice(0, 48) || 'Musik',
        published: true,
        addedBy: s.addedBy || 'admin',
      };
      const canPersistAdmin =
        isAdminAuthedRef.current &&
        !(
          activeSessionRef.current?.accountType === 'staff' &&
          !activeSessionRef.current.allowedTabs.includes('movies')
        );
      if (canPersistAdmin) {
        commitAdminState((prev) => ({
          ...prev,
          songs: [created, ...prev.songs].slice(0, 150),
        }));
      } else {
        addPublicSong(s);
      }
      showToast(`Lagu "${created.title}" ditambahkan ke playlist`);
      return created;
    },
    [addPublicSong]
  );

  const updateSong = useCallback(
    (
      id: number,
      patch: Partial<Pick<SongItem, 'title' | 'artist' | 'audioUrl' | 'coverUrl' | 'duration' | 'genre' | 'published'>>
    ) => {
      if (patch.audioUrl !== undefined && !isSafeAudioUrl(patch.audioUrl)) {
        showToast('Tautan audio lagu tidak valid');
        return;
      }
      commitAdminState((prev) => ({
        ...prev,
        songs: prev.songs.map((s) => {
          if (s.id !== id) return s;
          const nextUrl = patch.audioUrl !== undefined ? patch.audioUrl.trim() : s.audioUrl;
          return {
            ...s,
            ...patch,
            title: patch.title !== undefined ? patch.title.trim().slice(0, 140) || s.title : s.title,
            artist: patch.artist !== undefined ? patch.artist.trim().slice(0, 100) || s.artist : s.artist,
            genre: patch.genre !== undefined ? patch.genre.trim().slice(0, 48) || 'Musik' : s.genre,
            duration: patch.duration !== undefined ? patch.duration.trim().slice(0, 24) || undefined : s.duration,
            coverUrl:
              patch.coverUrl !== undefined
                ? patch.coverUrl.trim() && /^https?:\/\//i.test(patch.coverUrl.trim())
                  ? patch.coverUrl.trim().slice(0, 500)
                  : undefined
                : s.coverUrl,
            audioUrl: nextUrl,
            format: patch.audioUrl !== undefined ? detectSongFormat(nextUrl) : s.format,
          };
        }),
      }));
      showToast('Perubahan lagu disimpan ke playlist');
    },
    []
  );

  const deleteSong = useCallback((id: number) => {
    const target = stateRef.current.songs.find((s) => s.id === id);
    if (target?.audioUrl && target.audioUrl.startsWith('/uploads/songs/')) {
      const fname = target.audioUrl.replace('/uploads/songs/', '');
      if (fname && hasAdminAuth()) {
        void adminFetch(`/api/admin/songs/file/${encodeURIComponent(fname)}`, {
          method: 'DELETE',
        }).catch(() => {});
      }
    }
    commitAdminState((prev) => ({
      ...prev,
      songs: prev.songs.filter((s) => s.id !== id),
    }));
    setActiveSongId((cur) => {
      if (cur === id) {
        setIsSongPlaying(false);
        setSongCurrentTime(0);
        setSongDuration(0);
        return null;
      }
      return cur;
    });
    showToast(`Lagu "${target?.title || ''}" dihapus`);
  }, []);

  const toggleSongPublished = useCallback((id: number) => {
    commitAdminState((prev) => ({
      ...prev,
      songs: prev.songs.map((s) => (s.id === id ? { ...s, published: !s.published } : s)),
    }));
  }, []);

  const uploadSongAudio = useCallback(
    async (
      file: File
    ): Promise<{ ok: boolean; url?: string; format?: SongFormat; size?: number; error?: string }> => {
      const maxBytes = 35 * 1024 * 1024;
      if (file.size > maxBytes) {
        return { ok: false, error: 'Ukuran file lagu maksimal 35 MB per file.' };
      }
      const lowerName = file.name.toLowerCase();
      const hasAudioExt = /\.(mp3|wav|ogg|oga|m4a|aac|flac|webm|opus)$/i.test(lowerName);
      if (!file.type.startsWith('audio/') && !hasAudioExt) {
        return {
          ok: false,
          error: 'Format lagu tidak didukung. Gunakan MP3, M4A, WAV, OGG, AAC, FLAC, WebM, atau OPUS.',
        };
      }
      if (!hasAdminAuth()) {
        return {
          ok: false,
          error: 'Sesi admin belum aktif. Silakan login ulang untuk mengunggah file lagu.',
        };
      }
      try {
        const res = await adminFetch('/api/admin/songs/upload-audio', {
          method: 'POST',
          headers: {
            'Content-Type': file.type || 'audio/mpeg',
            'X-File-Name': encodeURIComponent(file.name),
          },
          body: file,
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          url?: string;
          format?: SongFormat;
          size?: number;
          error?: string;
        };
        if (res.ok && data.ok && data.url) {
          return { ok: true, url: data.url, format: data.format, size: data.size };
        }
        return {
          ok: false,
          error: data.error || 'Gagal mengunggah file lagu ke server.',
        };
      } catch {
        return {
          ok: false,
          error: 'Koneksi gagal saat mengunggah file lagu.',
        };
      }
    },
    []
  );

  const playSong = useCallback((songOrId: number | SongItem) => {
    let targetId: number | null = null;
    if (typeof songOrId === 'number') {
      const found = stateRef.current.songs.find((s) => s.id === songOrId);
      if (!found) return;
      targetId = found.id;
    } else {
      const saved =
        stateRef.current.songs.find(
          (s) => s.audioUrl.trim().toLowerCase() === songOrId.audioUrl.trim().toLowerCase()
        ) || songOrId;
      targetId = saved.id;
      if (!stateRef.current.songs.some((s) => s.id === saved.id)) {
        setState((prev) => ({
          ...prev,
          songs: [saved, ...prev.songs].slice(0, 150),
        }));
      }
    }
    setSongMiniHidden(false);
    setActiveSongId(targetId);
    setIsSongPlaying(true);
  }, []);

  const pauseSong = useCallback(() => {
    setIsSongPlaying(false);
    if (songAudioRef.current) {
      songAudioRef.current.pause();
    }
  }, []);

  const toggleSongPlay = useCallback(() => {
    const publishedSongs = stateRef.current.songs.filter((s) => s.published);
    setIsSongPlaying((prev) => {
      const next = !prev;
      if (next && !activeSongId && publishedSongs[0]) {
        setSongMiniHidden(false);
        setActiveSongId(publishedSongs[0].id);
      }
      return next;
    });
  }, [activeSongId]);

  const stopSong = useCallback(() => {
    setIsSongPlaying(false);
    setActiveSongId(null);
    setSongCurrentTime(0);
    setSongDuration(0);
    if (songAudioRef.current) {
      songAudioRef.current.pause();
      songAudioRef.current.currentTime = 0;
    }
  }, []);

  const nextSong = useCallback(() => {
    const list = stateRef.current.songs.filter((s) => s.published);
    if (list.length === 0) return;
    setActiveSongId((cur) => {
      const idx = list.findIndex((s) => s.id === cur);
      const nextIdx = idx < 0 ? 0 : (idx + 1) % list.length;
      setSongMiniHidden(false);
      setIsSongPlaying(true);
      setSongCurrentTime(0);
      return list[nextIdx].id;
    });
  }, []);

  const prevSong = useCallback(() => {
    const list = stateRef.current.songs.filter((s) => s.published);
    if (list.length === 0) return;
    setActiveSongId((cur) => {
      const idx = list.findIndex((s) => s.id === cur);
      const prevIdx = idx <= 0 ? list.length - 1 : idx - 1;
      setSongMiniHidden(false);
      setIsSongPlaying(true);
      setSongCurrentTime(0);
      return list[prevIdx].id;
    });
  }, []);

  const seekSong = useCallback((seconds: number) => {
    const audio = songAudioRef.current;
    if (!audio || !Number.isFinite(seconds)) return;
    const maxDur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : seconds;
    const clamped = Math.max(0, Math.min(seconds, maxDur));
    try {
      audio.currentTime = clamped;
      setSongCurrentTime(clamped);
    } catch {
      // ignore seek errors before metadata loads
    }
  }, []);

  const mapGroupTitleToTvCategory = (groupRaw: string): TvCategory => {
    const g = groupRaw.toLowerCase();
    if (/news|berita|cnn|bbc|al\s*jazeera|cnbc|kompas|tvone|metro/.test(g)) return 'Berita';
    if (/music|musik|radio|mtv|concert|hits/.test(g)) return 'Musik';
    if (/kids|animasi|cartoon|anime|anak|family/.test(g)) return 'Animasi';
    if (/edu|science|sains|doc|documentary|history|nature|knowledge/.test(g)) {
      return 'Sains & Edukasi';
    }
    if (/life|travel|food|fashion|cooking|sport|wellness|culture/.test(g)) return 'Lifestyle';
    return 'Hiburan';
  };

  const parseM3uAttr = (extinfLine: string, attrName: string): string => {
    const re = new RegExp(`${attrName}="([^"]*)"`, 'i');
    const match = extinfLine.match(re);
    return match?.[1]?.trim() || '';
  };

  const importM3uContent = (rawText: string, sourceLabel = 'Playlist M3U'): number => {
    const lines = rawText.split(/\r?\n/);
    const existingUrls = new Set(
      stateRef.current.tvChannels.map((c) => c.streamUrl.trim().toLowerCase())
    );
    const seenInBatch = new Set<string>();
    const parsed: TvChannelItem[] = [];

    let pendingName = '';
    let pendingGroup = '';
    let pendingCountry = '';
    let pendingLogo = '';

    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith('#EXTM3U')) continue;

      if (line.startsWith('#EXTINF')) {
        const commaIdx = line.lastIndexOf(',');
        pendingName = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : '';
        pendingGroup = parseM3uAttr(line, 'group-title');
        pendingCountry = parseM3uAttr(line, 'tvg-country') || parseM3uAttr(line, 'tvg-language');
        const rawLogo = parseM3uAttr(line, 'tvg-logo');
        pendingLogo = isSafeHttpUrl(rawLogo) ? rawLogo : '';
        continue;
      }

      if (line.startsWith('#')) {
        if (line.startsWith('#EXTGRP:') && !pendingGroup) {
          pendingGroup = line.slice(8).trim();
        }
        continue;
      }

      if (!isSafeHttpUrl(line)) {
        pendingName = '';
        pendingGroup = '';
        pendingCountry = '';
        pendingLogo = '';
        continue;
      }

      const normUrl = line.toLowerCase();
      if (existingUrls.has(normUrl) || seenInBatch.has(normUrl)) {
        pendingName = '';
        pendingGroup = '';
        pendingCountry = '';
        pendingLogo = '';
        continue;
      }

      seenInBatch.add(normUrl);
      const isDirectVideo = /\.(mp4|webm|ogg|mov)(\?|$)/i.test(line);
      const category = pendingGroup ? mapGroupTitleToTvCategory(pendingGroup) : 'Hiburan';

      parsed.push({
        id: Date.now() + parsed.length + 1,
        name: (pendingName || `IPTV Channel ${parsed.length + 1}`).slice(0, 80),
        category,
        country: (pendingCountry || sourceLabel || 'IPTV').slice(0, 36),
        streamUrl: line,
        protocol: isDirectVideo ? 'mp4' : 'hls',
        logo: pendingLogo || IMAGES.hero,
        live: true,
        published: true,
      });

      pendingName = '';
      pendingGroup = '';
      pendingCountry = '';
      pendingLogo = '';

      if (parsed.length >= 60) break;
    }

    if (parsed.length > 0) {
      commitAdminState((prev) => ({
        ...prev,
        tvChannels: [...parsed, ...prev.tvChannels],
      }));
      showToast(`${parsed.length} saluran TV baru dari ${sourceLabel} otomatis ditambahkan`);
      return parsed.length;
    }

    showToast('Tidak ada saluran stream baru yang valid pada file/URL M3U tersebut');
    return 0;
  };

  const importM3uPlaylist = async (playlistUrl: string): Promise<number> => {
    const cleanUrl = playlistUrl.trim();
    if (!isSafeHttpUrl(cleanUrl)) {
      showToast('URL playlist M3U harus diawali http:// atau https://');
      return 0;
    }
    try {
      let text: string | null = null;
      try {
        const directRes = await fetch(cleanUrl);
        if (directRes.ok) {
          text = await directRes.text();
        }
      } catch {
        text = null;
      }

      if (text === null) {
        const proxyRes = await adminFetch(
          `/api/stream-proxy?raw=1&url=${encodeURIComponent(cleanUrl)}`
        );
        if (!proxyRes.ok) {
          throw new Error('HTTP error');
        }
        text = await proxyRes.text();
      }

      return importM3uContent(text, 'IPTV-org');
    } catch {
      showToast('Gagal mengimpor playlist M3U (cek URL, atau unggah file .m3u langsung)');
      return 0;
    }
  };

  const updatePaymentSettings = (settings: PaymentSettings) => {
    commitAdminState((prev) => ({ ...prev, paymentSettings: settings }));
    showToast('Pengaturan QRIS & No. Rekening berhasil disimpan');
  };

  const updateKasirTaxSettings = (settings: KasirTaxSettings) => {
    const clean = sanitizeKasirTaxSettings(settings);
    commitAdminState((prev) => ({ ...prev, kasirTaxSettings: clean }));
    showToast(
      clean.enabled
        ? `Pengaturan ${clean.label} ${clean.ratePercent}% berhasil disimpan`
        : `Pengaturan ${clean.label} dinonaktifkan`
    );
  };

  const updateShippingSettings = (settings: ShippingSettings) => {
    const clean = sanitizeShippingSettings(settings);
    commitAdminState((prev) => ({
      ...prev,
      shippingSettings: clean,
      shippingCouriers: prev.shippingCouriers.map((c) => ({
        ...c,
        isDefault: c.id === clean.defaultCourierId,
      })),
    }));
    recordAdminActivity(
      'catalog',
      'Update Pengaturan Ekspedisi',
      `Gratis ongkir: ${clean.freeShippingEnabled ? `Aktif (min. ${formatRp(clean.freeShippingMinSubtotal)})` : 'Nonaktif'}.`
    );
    showToast('Pengaturan pengiriman berhasil disimpan');
  };

  const addShippingCourier = (courier: Omit<ShippingCourier, 'id'>): ShippingCourier => {
    const id = `courier-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextCourier: ShippingCourier = {
      ...courier,
      id,
      code: (courier.code || 'EXP').trim().toUpperCase().slice(0, 16),
      name: courier.name.trim().slice(0, 80),
      serviceName: (courier.serviceName || 'Reguler').trim().slice(0, 60),
      rate: Math.max(0, Math.round(Number(courier.rate) || 0)),
      estimatedDays: (courier.estimatedDays || '2–3 hari kerja').trim().slice(0, 48),
      trackingUrlTemplate:
        courier.trackingUrlTemplate && /^https?:\/\//i.test(courier.trackingUrlTemplate.trim())
          ? courier.trackingUrlTemplate.trim().slice(0, 320)
          : undefined,
    };
    commitAdminState((prev) => {
      const nextList = nextCourier.isDefault
        ? [nextCourier, ...prev.shippingCouriers.map((c) => ({ ...c, isDefault: false }))]
        : [nextCourier, ...prev.shippingCouriers];
      return {
        ...prev,
        shippingCouriers: nextList,
        shippingSettings: nextCourier.isDefault
          ? { ...prev.shippingSettings, defaultCourierId: nextCourier.id }
          : prev.shippingSettings,
      };
    });
    recordAdminActivity(
      'catalog',
      'Tambah Ekspedisi Pengiriman',
      `Menambahkan ${nextCourier.name} (${nextCourier.serviceName}) · ${formatRp(nextCourier.rate)}.`,
      nextCourier.code
    );
    showToast(`Ekspedisi ${nextCourier.name} berhasil ditambahkan`);
    return nextCourier;
  };

  const updateShippingCourier = (
    id: string,
    patch: Partial<Omit<ShippingCourier, 'id'>>
  ) => {
    commitAdminState((prev) => {
      const nextList = prev.shippingCouriers.map((c) => {
        if (c.id !== id) {
          return patch.isDefault ? { ...c, isDefault: false } : c;
        }
        const safeTrack =
          patch.trackingUrlTemplate === undefined
            ? c.trackingUrlTemplate
            : patch.trackingUrlTemplate.trim() &&
                /^https?:\/\//i.test(patch.trackingUrlTemplate.trim())
              ? patch.trackingUrlTemplate.trim().slice(0, 320)
              : undefined;
        return {
          ...c,
          ...patch,
          code: (patch.code ?? c.code).trim().toUpperCase().slice(0, 16) || 'EXP',
          name: (patch.name ?? c.name).trim().slice(0, 80),
          serviceName: (patch.serviceName ?? c.serviceName).trim().slice(0, 60) || 'Reguler',
          rate: Math.max(0, Math.round(Number(patch.rate ?? c.rate) || 0)),
          estimatedDays: (patch.estimatedDays ?? c.estimatedDays).trim().slice(0, 48),
          trackingUrlTemplate: safeTrack,
        };
      });
      return {
        ...prev,
        shippingCouriers: nextList,
        shippingSettings: patch.isDefault
          ? { ...prev.shippingSettings, defaultCourierId: id }
          : prev.shippingSettings,
      };
    });
    showToast('Data ekspedisi berhasil diperbarui');
  };

  const toggleShippingCourier = (id: string) => {
    const target = stateRef.current.shippingCouriers.find((c) => c.id === id);
    if (!target) return;
    commitAdminState((prev) => ({
      ...prev,
      shippingCouriers: prev.shippingCouriers.map((c) =>
        c.id === id ? { ...c, active: !c.active } : c
      ),
    }));
    showToast(
      target.active
        ? `${target.name} dinonaktifkan`
        : `${target.name} diaktifkan untuk pengiriman`
    );
  };

  const setDefaultShippingCourier = (id: string) => {
    const target = stateRef.current.shippingCouriers.find((c) => c.id === id);
    if (!target) return;
    commitAdminState((prev) => ({
      ...prev,
      shippingCouriers: prev.shippingCouriers.map((c) => ({
        ...c,
        isDefault: c.id === id,
        active: c.id === id ? true : c.active,
      })),
      shippingSettings: {
        ...prev.shippingSettings,
        defaultCourierId: id,
      },
    }));
    showToast(`${target.name} (${target.serviceName}) dijadikan ekspedisi utama`);
  };

  const deleteShippingCourier = (id: string) => {
    const target = stateRef.current.shippingCouriers.find((c) => c.id === id);
    if (stateRef.current.shippingCouriers.length <= 1) {
      showToast('Minimal harus ada 1 ekspedisi pengiriman tersisa');
      return;
    }
    commitAdminState((prev) => {
      const remaining = prev.shippingCouriers.filter((c) => c.id !== id);
      const nextDefaultId =
        prev.shippingSettings.defaultCourierId === id
          ? remaining.find((c) => c.active)?.id || remaining[0]?.id || ''
          : prev.shippingSettings.defaultCourierId;
      return {
        ...prev,
        shippingCouriers: remaining.map((c) => ({ ...c, isDefault: c.id === nextDefaultId })),
        shippingSettings: {
          ...prev.shippingSettings,
          defaultCourierId: nextDefaultId,
        },
      };
    });
    showToast(`Ekspedisi ${target?.name || ''} dihapus`);
  };

  const updateMapSettings = (settings: MapApiSettings) => {
    commitAdminState((prev) => ({ ...prev, mapSettings: settings }));
    showToast('Pengaturan peta berhasil disimpan');
  };

  const updateWsSettings = (settings: WebSocketSettings) => {
    commitAdminState((prev) => ({ ...prev, wsSettings: settings }));
    showToast('Pengaturan WebSocket berhasil disimpan');
  };

  const updateMovieApiSettings = (settings: MovieApiSettings) => {
    commitAdminState((prev) => ({ ...prev, movieApiSettings: settings }));
    showToast('Pengaturan My Channel & Free TV disimpan');
  };

  const updateAiSettings = (settings: AiAssistantSettings) => {
    commitAdminState((prev) => ({ ...prev, aiSettings: settings }));
    showToast('Pengaturan My AI Assistant berhasil disimpan');
  };

  const resetAiSettings = () => {
    commitAdminState((prev) => ({ ...prev, aiSettings: INITIAL_AI_ASSISTANT_SETTINGS }));
    showToast('Pengaturan My AI Assistant dikembalikan ke default & disimpan');
  };

  const updateApkSettings = (settings: ApkSettings) => {
    commitAdminState((prev) => ({ ...prev, apkSettings: settings }));
    showToast('Pengaturan & link file APK berhasil disimpan');
  };

  const uploadMobileInstaller = async (
    file: File
  ): Promise<{
    ok: boolean;
    fileName?: string;
    url?: string;
    sizeBytes?: number;
    kind?: 'android' | 'ios';
    error?: string;
  }> => {
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.apk') && !lowerName.endsWith('.ipa')) {
      return { ok: false, error: 'File wajib berformat .apk (Android) atau .ipa (iOS).' };
    }
    const maxBytes = 150 * 1024 * 1024;
    if (file.size <= 0) {
      return { ok: false, error: 'File installer kosong dan tidak valid.' };
    }
    if (file.size > maxBytes) {
      return { ok: false, error: 'Ukuran file installer maksimal 150 MB.' };
    }
    if (!hasAdminAuth()) {
      return { ok: false, error: 'Sesi admin belum terhubung ke server. Silakan login ulang.' };
    }
    try {
      const res = await adminFetch('/api/admin/apk/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name),
        },
        body: file,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        fileName?: string;
        url?: string;
        sizeBytes?: number;
        kind?: 'android' | 'ios';
        error?: string;
      };
      if (!res.ok || !data.ok || !data.url) {
        return {
          ok: false,
          error: data.error || 'Gagal mengunggah file installer ke server.',
        };
      }
      showToast(`File ${data.fileName || file.name} berhasil diunggah ke server`);
      return {
        ok: true,
        fileName: data.fileName,
        url: data.url,
        sizeBytes: data.sizeBytes,
        kind: data.kind,
      };
    } catch {
      return { ok: false, error: 'Koneksi gagal saat mengunggah file installer ke server.' };
    }
  };

  const deleteMobileInstaller = async (
    fileName: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!hasAdminAuth()) {
      return { ok: false, error: 'Sesi admin belum terhubung ke server.' };
    }
    try {
      const res = await adminFetch(`/api/admin/apk/${encodeURIComponent(fileName)}`, {
        method: 'DELETE',
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'Gagal menghapus file installer.' };
      }
      showToast(`File ${fileName} dihapus dari server`);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Tidak dapat menghubungi server.' };
    }
  };

  const updateMyTripSettings = (settings: MyTripCountrySettings) => {
    const normalized = normalizeMyTripSettings(settings);
    commitAdminState((prev) => ({ ...prev, myTripSettings: normalized }));
    const modeLabel =
      normalized.displayMode === 'mancanegara'
        ? 'Mancanegara'
        : normalized.displayMode === 'domestik'
          ? 'Domestik Indonesia'
          : 'Mancanegara & Domestik';
    showToast(`Pengaturan filter My Trip (${modeLabel}) berhasil disimpan`);
  };

  const addDiaryPost = (post: {
    title: string;
    caption: string;
    mediaType: DiaryMediaType;
    mediaUrl?: string;
    filterId: DiaryFilterId;
    rotation?: DiaryPhotoRotation;
    photoScaleMode?: DiaryPhotoScaleMode;
    photoOffsetX?: number;
    photoOffsetY?: number;
    photoZoom?: number;
    musicTrackId: DiaryMusicTrackId;
    customMusicUrl?: string;
    mood?: string;
    location?: string;
    published?: boolean;
  }): DiaryPost => {
    const now = new Date();
    const formattedDate = `${now.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })} · ${now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
    const newPost: DiaryPost = {
      id: `diary-${Date.now()}`,
      title: post.title.trim() || 'Catatan Atelier Hari Ini',
      caption: post.caption.trim(),
      mediaType: post.mediaType,
      mediaUrl: post.mediaUrl?.trim() || undefined,
      filterId: post.filterId || 'none',
      rotation: post.rotation ?? 0,
      photoScaleMode: post.photoScaleMode,
      photoOffsetX: typeof post.photoOffsetX === 'number' ? post.photoOffsetX : 50,
      photoOffsetY: typeof post.photoOffsetY === 'number' ? post.photoOffsetY : 50,
      photoZoom: typeof post.photoZoom === 'number' ? post.photoZoom : 100,
      musicTrackId: post.musicTrackId || 'none',
      customMusicUrl: post.customMusicUrl?.trim() || undefined,
      mood: post.mood?.trim() || undefined,
      location: post.location?.trim() || undefined,
      published: post.published ?? true,
      createdAt: formattedDate,
      timestamp: Date.now(),
    };
    commitAdminState((prev) => ({
      ...prev,
      diaryPosts: [newPost, ...prev.diaryPosts],
    }));
    showToast(`Postingan My Diary "${newPost.title}" disimpan`);
    return newPost;
  };

  const updateDiaryPost = (
    id: string,
    patch: Partial<Omit<DiaryPost, 'id' | 'createdAt' | 'timestamp'>>
  ) => {
    commitAdminState((prev) => ({
      ...prev,
      diaryPosts: prev.diaryPosts.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
    showToast('Perubahan postingan My Diary disimpan');
  };

  const deleteDiaryPost = (id: string) => {
    const target = stateRef.current.diaryPosts.find((p) => p.id === id);
    commitAdminState((prev) => ({
      ...prev,
      diaryPosts: prev.diaryPosts.filter((p) => p.id !== id),
    }));
    showToast(`Postingan "${target?.title || ''}" dihapus`);
  };

  const toggleDiaryPostPublished = (id: string) => {
    commitAdminState((prev) => ({
      ...prev,
      diaryPosts: prev.diaryPosts.map((p) =>
        p.id === id ? { ...p, published: !p.published } : p
      ),
    }));
  };

  const updateDiarySettings = (settings: DiarySettings) => {
    commitAdminState((prev) => ({
      ...prev,
      diarySettings: normalizeDiarySettings({ ...settings, fullFrameDefaultApplied: true }),
    }));
    showToast('Pengaturan My Diary & backsound default disimpan');
  };

  const uploadDiaryAudio = async (
    file: File
  ): Promise<{ ok: boolean; url?: string; error?: string }> => {
    const maxBytes = 20 * 1024 * 1024;
    if (file.size > maxBytes) {
      return { ok: false, error: 'Ukuran file audio/musik maksimal 20 MB.' };
    }
    const lowerName = file.name.toLowerCase();
    const hasAudioExt = /\.(mp3|wav|ogg|m4a|aac|webm)$/i.test(lowerName);
    if (!file.type.startsWith('audio/') && !hasAudioExt) {
      return {
        ok: false,
        error: 'Format audio tidak didukung. Gunakan MP3, WAV, M4A, AAC, OGG, atau WebM.',
      };
    }

    if (hasAdminAuth()) {
      try {
        const res = await adminFetch('/api/admin/diary/upload-audio', {
          method: 'POST',
          headers: {
            'Content-Type': file.type || 'audio/mpeg',
            'X-File-Name': encodeURIComponent(file.name),
          },
          body: file,
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          url?: string;
          error?: string;
        };
        if (res.ok && data.ok && data.url) {
          return { ok: true, url: data.url };
        }
        return {
          ok: false,
          error: data.error || 'Gagal mengunggah file audio backsound ke server.',
        };
      } catch {
        // Fallback to local Data URL below only if file <= 3 MB
      }
    }

    if (file.size <= 3 * 1024 * 1024) {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            resolve({ ok: true, url: reader.result });
          } else {
            resolve({ ok: false, error: 'Gagal membaca file audio.' });
          }
        };
        reader.onerror = () => resolve({ ok: false, error: 'Gagal membaca file audio.' });
        reader.readAsDataURL(file);
      });
    }

    return {
      ok: false,
      error:
        'Sesi admin belum terhubung ke server. Login ulang sebagai admin untuk mengunggah file audio di atas 3 MB (maks. 20 MB).',
    };
  };

  const addCalendarEvent = (evt: {
    title: string;
    category: CalendarEventCategory;
    startDate: string;
    endDate?: string;
    timeLabel?: string;
    location?: string;
    description: string;
    highlightBadge?: string;
    actionTarget?: CalendarActionTarget;
    featured?: boolean;
    published?: boolean;
  }): CalendarEventItem => {
    const formattedDate = new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const cleanStart = evt.startDate.trim() || new Date().toISOString().slice(0, 10);
    const cleanEnd = evt.endDate?.trim();
    const newEvt: CalendarEventItem = {
      id: `cal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: evt.title.trim() || 'Agenda Butik Atelier',
      category: evt.category,
      startDate: cleanStart,
      endDate: cleanEnd && cleanEnd >= cleanStart ? cleanEnd : undefined,
      timeLabel: evt.timeLabel?.trim() || undefined,
      location: evt.location?.trim() || undefined,
      description: evt.description.trim(),
      highlightBadge: evt.highlightBadge?.trim() || undefined,
      actionTarget: evt.actionTarget || 'none',
      featured: Boolean(evt.featured),
      published: evt.published ?? true,
      createdAt: formattedDate,
      timestamp: Date.now(),
    };
    commitAdminState((prev) => ({
      ...prev,
      calendarEvents: [newEvt, ...prev.calendarEvents],
    }));
    recordAdminActivity(
      'catalog',
      'Tambah Agenda Kalender',
      `${newEvt.title} (${newEvt.startDate})`
    );
    showToast(`Agenda "${newEvt.title}" ditambahkan ke kalender`);
    return newEvt;
  };

  const updateCalendarEvent = (
    id: string,
    patch: Partial<Omit<CalendarEventItem, 'id' | 'createdAt' | 'timestamp'>>
  ) => {
    commitAdminState((prev) => ({
      ...prev,
      calendarEvents: prev.calendarEvents.map((ev) => (ev.id === id ? { ...ev, ...patch } : ev)),
    }));
    showToast('Perubahan agenda kalender disimpan');
  };

  const deleteCalendarEvent = (id: string) => {
    const target = stateRef.current.calendarEvents.find((ev) => ev.id === id);
    commitAdminState((prev) => ({
      ...prev,
      calendarEvents: prev.calendarEvents.filter((ev) => ev.id !== id),
    }));
    showToast(`Agenda "${target?.title || ''}" dihapus`);
  };

  const toggleCalendarEventPublished = (id: string) => {
    commitAdminState((prev) => ({
      ...prev,
      calendarEvents: prev.calendarEvents.map((ev) =>
        ev.id === id ? { ...ev, published: !ev.published } : ev
      ),
    }));
  };

  const updateCalendarSettings = (settings: CalendarSettings) => {
    commitAdminState((prev) => ({ ...prev, calendarSettings: settings }));
    showToast('Pengaturan halaman Kalender disimpan');
  };

  const updateBookingSettings = (settings: BookingSettings) => {
    commitAdminState((prev) => ({ ...prev, bookingSettings: settings }));
    recordAdminActivity(
      'catalog',
      'Pengaturan Booking Private Fitting',
      `Status: ${settings.privateFittingEnabled ? 'Aktif' : 'Nonaktif'} · ${
        settings.availableDates.filter((d) => d.enabled).length
      } tanggal, ${settings.availableTimes.length} jam sesi.`
    );
    showToast(
      `Booking Private Fitting ${settings.privateFittingEnabled ? 'diaktifkan' : 'dinonaktifkan'} & jadwal tersimpan`
    );
  };

  const addDiscountVoucher = (v: {
    code: string;
    title: string;
    kind?: VoucherKind;
    discountType: VoucherDiscountType;
    discountValue: number;
    minSubtotal?: number;
    maxDiscount?: number;
    branchIds?: string[];
    expiresAt?: string;
    description?: string;
    active?: boolean;
  }): DiscountVoucher => {
    const code = v.code.trim().toUpperCase().replace(/\s+/g, '');
    const formattedDate = new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const cleanBranches = v.branchIds?.filter(Boolean);
    const newVoucher: DiscountVoucher = {
      id: `vch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code,
      title: v.title.trim() || `Promo ${code}`,
      kind: v.kind || 'voucher',
      discountType: v.discountType,
      discountValue:
        v.discountType === 'percent'
          ? Math.max(1, Math.min(100, Math.round(v.discountValue)))
          : Math.max(1000, Math.round(v.discountValue)),
      minSubtotal: Math.max(0, Math.round(v.minSubtotal || 0)),
      maxDiscount: Math.max(0, Math.round(v.maxDiscount || 0)),
      branchIds: cleanBranches && cleanBranches.length > 0 ? cleanBranches : undefined,
      active: v.active ?? true,
      expiresAt: v.expiresAt?.trim() || undefined,
      description: v.description?.trim() || undefined,
      createdAt: formattedDate,
    };
    commitAdminState((prev) => ({
      ...prev,
      discountVouchers: [
        newVoucher,
        ...prev.discountVouchers.filter((x) => x.code.toUpperCase() !== code),
      ],
    }));
    recordAdminActivity('catalog', 'Tambah Promo/Voucher', `Kode ${newVoucher.code}`);
    showToast(`Promo/Voucher "${newVoucher.code}" berhasil dibuat & disimpan`);
    return newVoucher;
  };

  const updateDiscountVoucher = (
    id: string,
    patch: Partial<{
      code: string;
      title: string;
      kind: VoucherKind;
      discountType: VoucherDiscountType;
      discountValue: number;
      minSubtotal: number;
      maxDiscount: number;
      branchIds: string[] | undefined;
      expiresAt: string | undefined;
      description: string | undefined;
      active: boolean;
    }>
  ) => {
    commitAdminState((prev) => ({
      ...prev,
      discountVouchers: prev.discountVouchers.map((v) => {
        if (v.id !== id) return v;
        const nextType = patch.discountType ?? v.discountType;
        const rawVal = patch.discountValue ?? v.discountValue;
        const nextCode =
          typeof patch.code === 'string' && patch.code.trim()
            ? patch.code.trim().toUpperCase().replace(/\s+/g, '')
            : v.code;
        const cleanBranches =
          patch.branchIds === undefined ? v.branchIds : patch.branchIds.filter(Boolean);
        return {
          ...v,
          code: nextCode,
          title: patch.title !== undefined ? patch.title.trim() || `Promo ${nextCode}` : v.title,
          kind: patch.kind ?? v.kind ?? 'voucher',
          discountType: nextType,
          discountValue:
            nextType === 'percent'
              ? Math.max(1, Math.min(100, Math.round(rawVal)))
              : Math.max(1000, Math.round(rawVal)),
          minSubtotal:
            patch.minSubtotal !== undefined
              ? Math.max(0, Math.round(patch.minSubtotal))
              : v.minSubtotal,
          maxDiscount:
            patch.maxDiscount !== undefined
              ? Math.max(0, Math.round(patch.maxDiscount))
              : v.maxDiscount,
          branchIds: cleanBranches && cleanBranches.length > 0 ? cleanBranches : undefined,
          active: patch.active !== undefined ? patch.active : v.active,
          expiresAt:
            patch.expiresAt !== undefined ? patch.expiresAt?.trim() || undefined : v.expiresAt,
          description:
            patch.description !== undefined
              ? patch.description?.trim() || undefined
              : v.description,
        };
      }),
    }));
    showToast('Perubahan promo/voucher berhasil disimpan');
  };

  const toggleDiscountVoucher = (id: string) => {
    commitAdminState((prev) => ({
      ...prev,
      discountVouchers: prev.discountVouchers.map((v) =>
        v.id === id ? { ...v, active: !v.active } : v
      ),
    }));
    showToast('Status aktif voucher diperbarui');
  };

  const deleteDiscountVoucher = (id: string) => {
    const target = stateRef.current.discountVouchers.find((v) => v.id === id);
    commitAdminState((prev) => ({
      ...prev,
      discountVouchers: prev.discountVouchers.filter((v) => v.id !== id),
    }));
    showToast(`Voucher ${target?.code || ''} dihapus`);
  };

  const updateTiktokLiveSettings = (settings: TikTokLiveSettings) => {
    commitAdminState((prev) => ({ ...prev, tiktokLiveSettings: settings }));
    recordAdminActivity(
      'catalog',
      'Update Live Streaming TikTok',
      `${settings.channelHandle} · Status: ${settings.isLiveNow ? 'LIVE Sekarang' : 'Terjadwal'} (${
        settings.schedules.filter((s) => s.published).length
      } jadwal tayang)`
    );
    showToast('Jadwal & pengaturan Live Streaming TikTok tersimpan');
  };

  const submitAppPurchaseRequest = async (payload: {
    clientName: string;
    brandName: string;
    whatsapp: string;
    email: string;
    businessType: string;
    packageChoice: string;
    notes: string;
  }): Promise<{ ok: boolean; request?: AppPurchaseRequest; error?: string }> => {
    try {
      const res = await fetch('/api/app-requests/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        request?: AppPurchaseRequest;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.request) {
        return { ok: false, error: data.error || 'Gagal mengirim permintaan pembelian aplikasi.' };
      }
      if (hasAdminAuth()) {
        void refreshAppRequests();
        void refreshAdminNotifications();
      }
      showToast('Request pembelian Personal Branding Apps berhasil dikirim ke Admin');
      return { ok: true, request: data.request };
    } catch {
      return { ok: false, error: 'Tidak dapat terhubung ke server saat mengirim data klien.' };
    }
  };

  const updateAdminProfile = (profile: {
    displayName: string;
    email: string;
    role: string;
    avatarUrl: string;
  }) => {
    commitAdminState(
      (prev) => ({
        ...prev,
        adminProfile: {
          ...prev.adminProfile,
          displayName: profile.displayName.trim() || prev.adminProfile.displayName,
          email: profile.email.trim() || prev.adminProfile.email,
          role: profile.role.trim() || prev.adminProfile.role,
          avatarUrl: profile.avatarUrl || INITIAL_ADMIN_PROFILE.avatarUrl,
        },
      }),
      true
    );
    showToast('Profil admin berhasil disimpan');
  };

  const changeAdminPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentPassword) {
      return { ok: false, error: 'Masukkan kata sandi saat ini terlebih dahulu.' };
    }
    if (newPassword.length < 6) {
      return { ok: false, error: 'Kata sandi baru minimal 6 karakter.' };
    }
    if (newPassword === currentPassword) {
      return { ok: false, error: 'Kata sandi baru harus berbeda dari yang lama.' };
    }

    if (hasAdminAuth()) {
      try {
        const res = await adminFetch('/api/admin/change-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          token?: string;
          session?: ActiveAdminSession;
        };
        if (!res.ok) {
          return { ok: false, error: data.error || 'Gagal mengganti kata sandi di server.' };
        }
        if (data.token) {
          adminTokenRef.current = data.token;
        }
        if (data.session) {
          activeSessionRef.current = data.session;
          setActiveAdminSession(data.session);
        }
        if (activeSessionRef.current?.accountType !== 'staff') {
          setState((prev) => ({
            ...prev,
            adminProfile: {
              ...prev.adminProfile,
              passwordHash: hashAdminPassword(newPassword),
              isDefaultPassword: false,
            },
          }));
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Tidak dapat menghubungi server untuk mengganti kata sandi.' };
      }
    }

    if (hashAdminPassword(currentPassword) !== state.adminProfile.passwordHash) {
      return { ok: false, error: 'Kata sandi saat ini tidak sesuai.' };
    }
    setState((prev) => ({
      ...prev,
      adminProfile: {
        ...prev.adminProfile,
        passwordHash: hashAdminPassword(newPassword),
        isDefaultPassword: false,
      },
    }));
    return { ok: true };
  };

  const refreshStaffAccounts = async () => {
    if (!hasAdminAuth() || activeSessionRef.current?.accountType !== 'owner') return;
    try {
      const res = await adminFetch('/api/admin/staff');
      if (!res.ok) return;
      const data = (await res.json()) as { staffAccounts?: AdminStaffAccount[] };
      if (Array.isArray(data.staffAccounts)) {
        setStaffAccounts(data.staffAccounts);
      }
    } catch {
      // ignore fetch error
    }
  };

  const createStaffAccount = async (payload: {
    displayName: string;
    email: string;
    password: string;
    jobDeskKey: Exclude<AdminJobDeskKey, 'owner'>;
    jobDeskTitle: string;
    jobDeskSummary: string;
    allowedTabs: Exclude<AdminTab, 'team'>[];
    assignedBranchId?: string;
    active: boolean;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!hasAdminAuth()) return { ok: false, error: 'Sesi admin belum terhubung ke server.' };
    try {
      const res = await adminFetch('/api/admin/staff', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { staffAccounts?: AdminStaffAccount[]; error?: string };
      if (!res.ok) {
        return { ok: false, error: data.error || 'Gagal membuat akun tim.' };
      }
      if (Array.isArray(data.staffAccounts)) {
        setStaffAccounts(data.staffAccounts);
      }
      showToast(`Akun ${payload.jobDeskTitle} berhasil dibuat`);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Tidak dapat menghubungi server untuk menambah akun tim.' };
    }
  };

  const updateStaffAccount = async (
    id: string,
    payload: {
      displayName?: string;
      email?: string;
      password?: string;
      jobDeskKey?: Exclude<AdminJobDeskKey, 'owner'>;
      jobDeskTitle?: string;
      jobDeskSummary?: string;
      allowedTabs?: Exclude<AdminTab, 'team'>[];
      assignedBranchId?: string | null;
      active?: boolean;
    }
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!hasAdminAuth()) return { ok: false, error: 'Sesi admin belum terhubung ke server.' };
    try {
      const res = await adminFetch(`/api/admin/staff/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { staffAccounts?: AdminStaffAccount[]; error?: string };
      if (!res.ok) {
        return { ok: false, error: data.error || 'Gagal memperbarui akun tim.' };
      }
      if (Array.isArray(data.staffAccounts)) {
        setStaffAccounts(data.staffAccounts);
      }
      showToast('Kredensial & job desk akun tim diperbarui');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Tidak dapat menghubungi server untuk memperbarui akun tim.' };
    }
  };

  const deleteStaffAccount = async (id: string): Promise<{ ok: boolean; error?: string }> => {
    if (!hasAdminAuth()) return { ok: false, error: 'Sesi admin belum terhubung ke server.' };
    try {
      const res = await adminFetch(`/api/admin/staff/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { staffAccounts?: AdminStaffAccount[]; error?: string };
      if (!res.ok) {
        return { ok: false, error: data.error || 'Gagal menghapus akun tim.' };
      }
      if (Array.isArray(data.staffAccounts)) {
        setStaffAccounts(data.staffAccounts);
      }
      showToast('Akun tim dihapus');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Tidak dapat menghubungi server untuk menghapus akun tim.' };
    }
  };

  const verifyAdminLogin = async (
    identifier: string,
    password: string
  ): Promise<{
    ok: boolean;
    error?: string;
    displayName?: string;
    jobDeskKey?: AdminJobDeskKey;
  }> => {
    const cleanId = identifier.trim().toLowerCase();
    if (!cleanId || !password) {
      return { ok: false, error: 'Email / username dan kata sandi wajib diisi.' };
    }

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BunawanAdmin',
        },
        body: JSON.stringify({ identifier: cleanId, password }),
      });
      const data = (await res.json()) as {
        token?: string;
        session?: ActiveAdminSession;
        adminMeta?: Record<string, unknown>;
        error?: string;
      };

      if (!res.ok || !data.token) {
        return { ok: false, error: data.error || 'Email atau kata sandi admin tidak sesuai.' };
      }

      adminTokenRef.current = data.token;
      isAdminAuthedRef.current = true;
      isOfflineSessionActiveRef.current = false;
      const loginSession = data.session || null;
      if (loginSession) saveCachedKasirSession(loginSession);
      activeSessionRef.current = loginSession;
      setActiveAdminSession(loginSession);
      setIsAdminAuthed(true);

      let resolvedDisplayName =
        loginSession?.displayName ||
        (typeof data.adminMeta?.displayName === 'string' && data.adminMeta.displayName
          ? data.adminMeta.displayName
          : stateRef.current.adminProfile.displayName);

      // Hydrate full admin state (including private settings, orders & admin notifications) from Cloud SQL
      const bootRes = await adminFetch('/api/admin/bootstrap');
      if (bootRes.ok) {
        const boot = (await bootRes.json()) as {
          session?: ActiveAdminSession;
          publicCatalog?: Record<string, unknown> | null;
          adminPrivate?: {
            orders?: OrderRecord[];
            wsSettings?: WebSocketSettings;
            mapApiKey?: string;
            movieApiKey?: string;
          } | null;
          adminNotifications?: AdminNotificationItem[];
          appRequests?: AppPurchaseRequest[];
          staffAccounts?: AdminStaffAccount[];
          adminMeta?: Record<string, unknown> | null;
        };

        if (boot.session) {
          saveCachedKasirSession(boot.session);
          activeSessionRef.current = boot.session;
          setActiveAdminSession(boot.session);
          resolvedDisplayName = boot.session.displayName || resolvedDisplayName;
        }
        setStaffAccounts(Array.isArray(boot.staffAccounts) ? boot.staffAccounts : []);
        setAdminNotifications(Array.isArray(boot.adminNotifications) ? boot.adminNotifications : []);
        setAppRequests(Array.isArray(boot.appRequests) ? boot.appRequests : []);

        if (
          !boot.session?.displayName &&
          typeof boot.adminMeta?.displayName === 'string' &&
          boot.adminMeta.displayName
        ) {
          resolvedDisplayName = boot.adminMeta.displayName;
        }

        if (boot.publicCatalog || boot.adminPrivate || boot.adminMeta) {
          setState((prev) => {
            const next = applyServerPublicCatalog(
              prev,
              boot.publicCatalog || null,
              boot.adminMeta || null
            );
            if (boot.adminPrivate) {
              if (Array.isArray(boot.adminPrivate.orders)) {
                const pendingQueue = loadOfflineKasirQueue();
                const serverOrderIds = new Set(boot.adminPrivate.orders.map((o) => o.id));
                next.orders = mergeQueuedOrdersIntoList(boot.adminPrivate.orders, pendingQueue);
                if (pendingQueue.length > 0 && Array.isArray(boot.publicCatalog?.products)) {
                  next.products = applyPendingStockDeltasToProducts(
                    migrateProducts(boot.publicCatalog.products as Product[], true),
                    next.branches,
                    serverOrderIds,
                    pendingQueue
                  );
                }
              }
              if (boot.adminPrivate.wsSettings) {
                next.wsSettings = { ...next.wsSettings, ...boot.adminPrivate.wsSettings };
              }
              if (typeof boot.adminPrivate.mapApiKey === 'string') {
                next.mapSettings = { ...next.mapSettings, apiKey: boot.adminPrivate.mapApiKey };
              }
              if (typeof boot.adminPrivate.movieApiKey === 'string') {
                next.movieApiSettings = {
                  ...next.movieApiSettings,
                  apiKey: boot.adminPrivate.movieApiKey,
                };
              }
            }
            return next;
          });
        } else if (boot.session?.accountType !== 'staff') {
          // First-time DB bootstrap: seed current store catalog into Cloud SQL immediately
          void syncStoreToServer(stateRef.current, true);
        }
      }

      if (
        !loginSession ||
        loginSession.accountType === 'owner' ||
        loginSession.allowedTabs.includes('analytics')
      ) {
        void refreshAnalytics();
      }
      if (loadOfflineKasirQueue().length > 0) {
        window.setTimeout(() => {
          void syncOfflineKasirQueueRef.current?.(false);
        }, 400);
      }

      return {
        ok: true,
        displayName: resolvedDisplayName,
        jobDeskKey: activeSessionRef.current?.jobDeskKey || loginSession?.jobDeskKey,
      };
    } catch {
      const emailMatches = cleanId === state.adminProfile.email.trim().toLowerCase();
      const passMatches = hashAdminPassword(password) === state.adminProfile.passwordHash;
      if (!emailMatches || !passMatches) {
        return { ok: false, error: 'Email atau kata sandi admin tidak sesuai.' };
      }
      const fallbackOwnerSession: ActiveAdminSession = {
        accountType: 'owner',
        email: state.adminProfile.email,
        displayName: state.adminProfile.displayName,
        role: state.adminProfile.role,
        jobDeskKey: 'owner',
        jobDeskSummary: 'Akses penuh seluruh modul manajemen butik & tim.',
        allowedTabs: [
          'notifications',
          'analytics',
          'orders',
          'products',
          'branches',
          'kasir-qr',
          'marketing',
          'preloved',
          'jastip',
          'movies',
          'diary',
          'calendar',
          'payment',
          'integrations',
          'apk-apps',
          'ai',
          'theme',
          'team',
          'profile',
        ],
      };
      activeSessionRef.current = fallbackOwnerSession;
      setActiveAdminSession(fallbackOwnerSession);
      setIsAdminAuthed(true);
      return {
        ok: true,
        displayName: stateRef.current.adminProfile.displayName,
        jobDeskKey: 'owner',
      };
    }
  };

  const logoutAdmin = () => {
    void fetch('/api/admin/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAdminHeaders(),
    }).catch(() => {});
    adminTokenRef.current = null;
    isAdminAuthedRef.current = false;
    isOfflineSessionActiveRef.current = false;
    clearCachedKasirSession();
    activeSessionRef.current = null;
    setActiveAdminSession(null);
    setStaffAccounts([]);
    setAdminNotifications([]);
    setAppRequests([]);
    setAnalyticsData(null);
    setIsAdminAuthed(false);
  };

  const loginMitra = async (
    identifier: string,
    password: string
  ): Promise<{
    ok: boolean;
    error?: string;
    mitra?: MitraAccount;
    mitraRole?: MitraRole;
    cashier?: MitraCashierAccount | null;
  }> => {
    try {
      const res = await fetch('/api/mitra/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        mitra?: MitraAccount;
        mitraRole?: MitraRole;
        cashier?: MitraCashierAccount | null;
        error?: string;
      };
      if (!res.ok || !data.token || !data.mitra) {
        return {
          ok: false,
          error: data.error || 'Username/email atau password tidak valid.',
        };
      }
      const resolvedRole: MitraRole = data.mitraRole === 'cashier' ? 'cashier' : 'owner';
      const resolvedCashier = resolvedRole === 'cashier' ? data.cashier ?? null : null;
      mitraTokenRef.current = data.token;
      setActiveMitraSession(data.mitra);
      setActiveMitraRole(resolvedRole);
      setActiveMitraCashier(resolvedCashier);
      return {
        ok: true,
        mitra: data.mitra,
        mitraRole: resolvedRole,
        cashier: resolvedCashier,
      };
    } catch {
      return { ok: false, error: 'Gagal terhubung ke server. Silakan coba lagi.' };
    }
  };

  const logoutMitra = () => {
    if (mitraTokenRef.current) {
      void fetch('/api/presence/logout', {
        method: 'POST',
        headers: { 'X-Mitra-Authorization': `Bearer ${mitraTokenRef.current}` },
      }).catch(() => {});
    }
    mitraTokenRef.current = null;
    setActiveMitraSession(null);
    setActiveMitraRole('owner');
    setActiveMitraCashier(null);
    if (!isAdminAuthedRef.current) {
      setOnlineAccounts([]);
    }
  };

  const updateActiveMitraSession = (mitra: MitraAccount) => {
    setActiveMitraSession(mitra);
  };

  const adminMitraFetch = (path: string, init: RequestInit = {}): Promise<Response> => {
    if (!path.startsWith('/api/admin/mitra')) {
      return Promise.reject(new Error('Endpoint Mitra Admin tidak valid.'));
    }
    const headers = new Headers(init.headers);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return adminFetch(path, { ...init, headers });
  };

  const mitraApiFetch = (path: string, init: RequestInit = {}): Promise<Response> => {
    if (!path.startsWith('/api/mitra/')) {
      return Promise.reject(new Error('Endpoint Panel Mitra tidak valid.'));
    }
    const headers = new Headers(init.headers);
    if (mitraTokenRef.current) {
      headers.set('Authorization', `Bearer ${mitraTokenRef.current}`);
    }
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(path, { ...init, headers });
  };

  const getAccountAuthHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (adminTokenRef.current) {
      headers['X-Requested-With'] = 'BunawanAdmin';
      headers.Authorization = `Bearer ${adminTokenRef.current}`;
    }
    if (mitraTokenRef.current) {
      headers['X-Mitra-Authorization'] = `Bearer ${mitraTokenRef.current}`;
      if (!headers.Authorization) {
        headers.Authorization = `Bearer ${mitraTokenRef.current}`;
      }
    }
    return headers;
  }, []);

  const agendaFetch = useCallback(
    (path: string, init: RequestInit = {}): Promise<Response> => {
      if (!path.startsWith('/api/agenda/') && !path.startsWith('/api/presence/')) {
        return Promise.reject(new Error('Endpoint agenda tidak valid.'));
      }
      const headers = new Headers(init.headers);
      const authHeaders = getAccountAuthHeaders();
      Object.entries(authHeaders).forEach(([k, v]) => {
        if (!headers.has(k)) headers.set(k, v);
      });
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(path, {
        ...init,
        credentials: 'same-origin',
        headers,
      });
    },
    [getAccountAuthHeaders]
  );

  const isEligibleForAgenda = useMemo(() => {
    if (isAdminAuthed && activeAdminSession) {
      return true;
    }
    if (Boolean(activeMitraSession) && activeMitraRole === 'owner') {
      return true;
    }
    return false;
  }, [isAdminAuthed, activeAdminSession, activeMitraSession, activeMitraRole]);

  const refreshOnlineAccounts = useCallback(async (): Promise<OnlineAccountEntry[]> => {
    if (!isAdminAuthedRef.current && !mitraTokenRef.current) {
      setOnlineAccounts([]);
      return [];
    }
    try {
      const res = await agendaFetch('/api/presence/online');
      if (!res.ok) return [];
      const data = (await res.json().catch(() => ({}))) as { accounts?: OnlineAccountEntry[] };
      const list = Array.isArray(data.accounts) ? data.accounts : [];
      setOnlineAccounts(list);
      return list;
    } catch {
      return [];
    }
  }, [agendaFetch]);

  useEffect(() => {
    const loggedInAny = isAdminAuthed || Boolean(activeMitraSession);
    if (!loggedInAny) {
      setOnlineAccounts([]);
      return;
    }
    const ping = () => {
      void agendaFetch('/api/presence/heartbeat', {
        method: 'POST',
        body: JSON.stringify({ currentScreen: current.screen }),
      })
        .then(() => refreshOnlineAccounts())
        .catch(() => {});
    };
    ping();
    const timer = window.setInterval(ping, 45_000);
    return () => window.clearInterval(timer);
  }, [isAdminAuthed, activeMitraSession, activeMitraRole, current.screen, agendaFetch, refreshOnlineAccounts]);

  const saveAllAdminSettings = async (): Promise<boolean> => {
    const ok = await syncStoreToServer(stateRef.current, true);
    if (ok) {
      showToast('Semua pengaturan & katalog berhasil disimpan ke Cloud SQL');
    } else {
      showToast('Perubahan disimpan secara lokal');
    }
    return ok;
  };

  const setDemoDataEnabled = (enabled: boolean) => {
    if (!enabled) {
      commitAdminState((prev) => {
        const cleanedComments: Record<string, CommentItem[]> = {};
        for (const [key, list] of Object.entries(prev.commentsByItem)) {
          const remaining = list.filter((c) => !DEMO_COMMENT_IDS.has(c.id));
          if (remaining.length > 0) cleanedComments[key] = remaining;
        }
        return {
          ...prev,
          products: prev.products.filter((p) => !DEMO_PRODUCT_IDS.has(p.id)),
          preloved: prev.preloved.filter((p) => !DEMO_PRELOVED_IDS.has(p.id)),
          orders: prev.orders.filter((o) => !DEMO_ORDER_IDS.has(o.id)),
          trips: prev.trips.filter((t) => !DEMO_TRIP_IDS.has(t.id)),
          movies: prev.movies.filter((m) => !DEMO_MOVIE_IDS.has(m.id)),
          tvChannels: prev.tvChannels.filter((c) => !DEMO_TV_IDS.has(c.id)),
          diaryPosts: prev.diaryPosts.filter((d) => !DEMO_DIARY_IDS.has(d.id)),
          calendarEvents: prev.calendarEvents.filter((c) => !DEMO_CALENDAR_IDS.has(c.id)),
          commentsByItem: cleanedComments,
          cart: [],
          publicNotifications: [],
          readPublicNotificationIds: [],
          demoDataEnabled: false,
        };
      });
      recordAdminActivity(
        'catalog',
        'Data Demo Dinonaktifkan',
        'Data demo bawaan disembunyikan agar hanya katalog asli yang tampil.'
      );
      showToast('Data demo dinonaktifkan. Hanya data asli & kustom yang tampil.');
      return;
    }

    commitAdminState((prev) => {
      const deletedSet = new Set(prev.deletedCommentIds || []);
      const mergedComments: Record<string, CommentItem[]> = { ...prev.commentsByItem };
      for (const [key, seedList] of Object.entries(INITIAL_COMMENTS)) {
        const existing = mergedComments[key] || [];
        const existingIds = new Set(existing.map((c) => c.id));
        const missing = seedList.filter((c) => !existingIds.has(c.id) && !deletedSet.has(c.id));
        mergedComments[key] = [...existing, ...missing];
      }
      return {
        ...prev,
        products: mergeMissingById(prev.products, INITIAL_PRODUCTS),
        preloved: mergeMissingById(prev.preloved, INITIAL_PRELOVED),
        orders: mergeMissingById(prev.orders, INITIAL_ORDERS),
        trips: mergeMissingById(prev.trips, INITIAL_TRIPS),
        movies: mergeMissingById(prev.movies, INITIAL_MOVIES),
        tvChannels: mergeMissingById(prev.tvChannels, INITIAL_TV_CHANNELS),
        diaryPosts: mergeMissingById(prev.diaryPosts, INITIAL_DIARY_POSTS),
        calendarEvents: mergeMissingById(prev.calendarEvents, INITIAL_CALENDAR_EVENTS),
        commentsByItem: mergedComments,
        demoDataEnabled: true,
      };
    });
    recordAdminActivity(
      'catalog',
      'Data Demo Diaktifkan',
      'Katalog dan data demo bawaan diaktifkan kembali ke etalase.'
    );
    showToast('Data demo berhasil diaktifkan kembali');
  };

  const resetDemoData = () => {
    const current = stateRef.current;
    const next: PersistedState = {
      ...current,
      products: INITIAL_PRODUCTS,
      preloved: INITIAL_PRELOVED,
      orders: INITIAL_ORDERS,
      trips: INITIAL_TRIPS,
      myTripSettings: INITIAL_MY_TRIP_SETTINGS,
      movies: INITIAL_MOVIES,
      tvChannels: INITIAL_TV_CHANNELS,
      commentsByItem: INITIAL_COMMENTS,
      deletedCommentIds: [],
      hotCategories: INITIAL_HOT_CATEGORIES,
      diaryPosts: INITIAL_DIARY_POSTS,
      calendarEvents: INITIAL_CALENDAR_EVENTS,
      cart: [],
      publicNotifications: [],
      readPublicNotificationIds: [],
      favorites: [],
      promoCode: '',
      demoDataEnabled: true,
    };
    stateRef.current = next;
    setState(next);
    void syncStoreToServer(next, true);
    recordAdminActivity(
      'admin',
      'Reset Data Demo',
      'Seluruh katalog demo & keranjang/notifikasi publik direset ke kondisi awal.'
    );
    showToast('Data demo berhasil direset ke kondisi awal');
  };

  const updateThemeId = (id: WebappThemeId) => {
    const resolved = normalizeThemeId(id);
    const wasHolidayOverriding = Boolean(
      activeHolidayCelebration && stateRef.current.holidayAnimationSettings.syncWebappTheme
    );
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-atelier-theme', resolved);
      if (wasHolidayOverriding) {
        document.documentElement.removeAttribute('data-holiday-webapp-theme');
      }
    }
    commitAdminState((prev) => ({
      ...prev,
      themeId: resolved,
      holidayAnimationSettings: wasHolidayOverriding
        ? { ...prev.holidayAnimationSettings, syncWebappTheme: false }
        : prev.holidayAnimationSettings,
    }));
    showToast(
      wasHolidayOverriding
        ? `Tema webapp diubah ke "${WEBAPP_THEMES[resolved].name}" (palet hari libur dinonaktifkan agar tema ini tampil langsung)`
        : `Tema webapp diubah ke "${WEBAPP_THEMES[resolved].name}"`
    );
  };

  const updateHolidayAnimationSettings = (nextSettings: HolidayAnimationSettings) => {
    const normalized = normalizeHolidayAnimationSettings(nextSettings);
    commitAdminState((prev) => ({
      ...prev,
      holidayAnimationSettings: normalized,
    }));
    recordAdminActivity(
      'admin',
      'Pengaturan Animasi Hari Libur',
      `Mode ${normalized.mode} · ${normalized.enabled ? 'Aktif' : 'Nonaktif'} (${normalized.intensity})`
    );
    showToast('Pengaturan animasi hari libur nasional tersimpan');
  };

  const executeBalqisAction = (
    action: BalqisUniversalAction
  ): { handled: boolean; feedback?: string } => {
    const activeEntry = historyRef.current[historyRef.current.length - 1] || {
      screen: 'home' as ScreenId,
      params: {} as ScreenParams,
    };
    const snapshot = stateRef.current;

    switch (action.type) {
      case 'navigate': {
        if (action.screen === 'admin' && !isAdminAuthed) {
          navigate('login-admin', {
            adminTab: action.params?.adminTab,
          });
          return { handled: true, feedback: 'Membuka Portal Login Admin.' };
        }
        navigate(action.screen, action.params || {});
        return {
          handled: true,
          feedback: action.label ? `Membuka ${action.label}.` : undefined,
        };
      }

      case 'go-back': {
        goBack(action.fallback || 'home');
        return { handled: true, feedback: 'Kembali ke halaman sebelumnya.' };
      }

      case 'toggle-bottom-nav': {
        setIsBottomNavOpen((prev) =>
          action.open === 'toggle' || typeof action.open !== 'boolean' ? !prev : action.open
        );
        return { handled: true };
      }

      case 'toggle-standby': {
        if (action.active === 'toggle' || typeof action.active !== 'boolean') {
          toggleAiStandby();
        } else {
          setAiStandbyActive(action.active);
        }
        return { handled: true };
      }

      case 'set-theme': {
        const resolved = normalizeThemeId(action.themeId);
        const wasHolidayOverriding = Boolean(
          activeHolidayCelebration && snapshot.holidayAnimationSettings.syncWebappTheme
        );
        if (typeof document !== 'undefined') {
          document.documentElement.setAttribute('data-atelier-theme', resolved);
          if (wasHolidayOverriding) {
            document.documentElement.removeAttribute('data-holiday-webapp-theme');
          }
        }
        if (isAdminAuthed) {
          commitAdminState((prev) => ({
            ...prev,
            themeId: resolved,
            holidayAnimationSettings: wasHolidayOverriding
              ? { ...prev.holidayAnimationSettings, syncWebappTheme: false }
              : prev.holidayAnimationSettings,
          }));
        } else {
          setState((prev) => ({
            ...prev,
            themeId: resolved,
            holidayAnimationSettings: wasHolidayOverriding
              ? { ...prev.holidayAnimationSettings, syncWebappTheme: false }
              : prev.holidayAnimationSettings,
          }));
        }
        showToast(`Tema diubah ke "${WEBAPP_THEMES[resolved].name}"`);
        return {
          handled: true,
          feedback: `Tema aplikasi diganti ke ${WEBAPP_THEMES[resolved].name}.`,
        };
      }

      case 'add-to-cart': {
        const qty = Math.max(1, Math.min(20, action.qty || 1));
        const q = (action.query || '').trim();

        let targetPreloved =
          typeof action.prelovedId === 'number'
            ? snapshot.preloved.find((p) => p.id === action.prelovedId && !p.sold)
            : undefined;
        let targetProduct =
          typeof action.productId === 'number'
            ? snapshot.products.find((p) => p.id === action.productId)
            : undefined;
        let matchedVariant: string | undefined;

        if (!targetProduct && !targetPreloved && q) {
          const hit = findBestCatalogMatch(q, snapshot.products, snapshot.preloved);
          targetProduct = hit.product;
          targetPreloved = hit.preloved;
          matchedVariant = hit.matchedVariant;
        }

        if (
          !targetProduct &&
          !targetPreloved &&
          activeEntry.screen === 'detail' &&
          typeof activeEntry.params?.productId === 'number'
        ) {
          targetProduct = snapshot.products.find((p) => p.id === activeEntry.params.productId);
        }

        const cartTotalsInput = {
          cart: snapshot.cart,
          promoCode: snapshot.promoCode,
          discountVouchers: snapshot.discountVouchers,
          shippingCouriers: snapshot.shippingCouriers,
          shippingSettings: snapshot.shippingSettings,
        };

        if (targetProduct) {
          const chosenVariant = action.variant
            ? matchVariantFromQuery(targetProduct, action.variant)
            : matchedVariant || targetProduct.variants[0] || 'Signature';
          const { totals } = simulateCartWithAddedItem(cartTotalsInput, {
            name: targetProduct.name,
            variant: chosenVariant,
            price: targetProduct.price,
            qty,
          });
          addToCart({
            productId: targetProduct.id,
            name: targetProduct.name,
            variant: chosenVariant,
            price: targetProduct.price,
            qty,
            img: targetProduct.img,
          });
          showToast(
            `${targetProduct.name} masuk tas · Est. total ${formatRp(totals.total)} (${totals.itemCount} pcs)`
          );
          if (action.openCart) navigate('cart');
          return {
            handled: true,
            feedback: `${targetProduct.name} (${chosenVariant}, ${qty}x) masuk ke keranjang. Subtotal ${formatRp(totals.subtotal)}, estimasi total pembelian ${formatRp(totals.total)} (${totals.itemCount} pcs).`,
          };
        }

        if (targetPreloved) {
          const preName = `${targetPreloved.name} (Preloved)`;
          const preVariant = targetPreloved.cond || 'Preloved';
          const { totals } = simulateCartWithAddedItem(cartTotalsInput, {
            name: preName,
            variant: preVariant,
            price: targetPreloved.price,
            qty: 1,
          });
          addToCart({
            name: preName,
            variant: preVariant,
            price: targetPreloved.price,
            qty: 1,
            img: targetPreloved.img,
          });
          showToast(
            `${targetPreloved.name} masuk tas · Est. total ${formatRp(totals.total)} (${totals.itemCount} pcs)`
          );
          if (action.openCart) navigate('cart');
          return {
            handled: true,
            feedback: `${targetPreloved.name} masuk ke keranjang. Subtotal ${formatRp(totals.subtotal)}, estimasi total pembelian ${formatRp(totals.total)} (${totals.itemCount} pcs).`,
          };
        }

        if (activeEntry.screen === 'detail') {
          dispatchBalqisUiAction({ type: 'detail-control', addToCart: true, qty });
          return { handled: true };
        }

        showToast('Produk belum ditemukan, membuka Etalase...');
        navigate('etalase', q ? { query: q } : {});
        return { handled: true, feedback: 'Produk belum ketemu, aku bukain Etalase dulu ya.' };
      }

      case 'update-cart-qty': {
        const q = (action.query || '').trim().toLowerCase();
        const item =
          (q
            ? snapshot.cart.find((c) => c.name.toLowerCase().includes(q))
            : undefined) || snapshot.cart[0];
        if (!item) {
          showToast('Keranjang masih kosong.');
          return { handled: false, feedback: 'Keranjang kamu masih kosong.' };
        }
        const nextQty = Math.max(0, item.qty + action.delta);
        const nextCart =
          nextQty <= 0
            ? snapshot.cart.filter((c) => c.id !== item.id)
            : snapshot.cart.map((c) => (c.id === item.id ? { ...c, qty: nextQty } : c));
        const totals = computeEstimatedCartTotals({
          cart: nextCart,
          promoCode: snapshot.promoCode,
          discountVouchers: snapshot.discountVouchers,
          shippingCouriers: snapshot.shippingCouriers,
          shippingSettings: snapshot.shippingSettings,
        });
        updateCartQty(item.id, action.delta);
        showToast(
          totals.itemCount > 0
            ? `Jumlah ${item.name} diperbarui · Est. total ${formatRp(totals.total)}`
            : `${item.name} dihapus · Keranjang kosong`
        );
        return {
          handled: true,
          feedback:
            totals.itemCount > 0
              ? `Jumlah ${item.name} diperbarui. Estimasi total pembelian sekarang ${formatRp(totals.total)} (${totals.itemCount} pcs).`
              : `${item.name} dihapus. Keranjang belanja sekarang kosong.`,
        };
      }

      case 'remove-cart-item': {
        if (action.clearAll) {
          setState((prev) => ({ ...prev, cart: [], promoCode: '' }));
          showToast('Keranjang dikosongkan');
          return { handled: true, feedback: 'Semua isi keranjang sudah dikosongkan.' };
        }
        const q = (action.query || '').trim().toLowerCase();
        const item =
          (q
            ? snapshot.cart.find((c) => c.name.toLowerCase().includes(q))
            : undefined) || snapshot.cart[snapshot.cart.length - 1];
        if (!item) {
          showToast('Keranjang sudah kosong');
          return { handled: false, feedback: 'Keranjang memang sudah kosong.' };
        }
        const nextCart = snapshot.cart.filter((c) => c.id !== item.id);
        const totals = computeEstimatedCartTotals({
          cart: nextCart,
          promoCode: snapshot.promoCode,
          discountVouchers: snapshot.discountVouchers,
          shippingCouriers: snapshot.shippingCouriers,
          shippingSettings: snapshot.shippingSettings,
        });
        removeFromCart(item.id);
        showToast(
          totals.itemCount > 0
            ? `${item.name} dihapus · Est. total ${formatRp(totals.total)}`
            : `${item.name} dihapus · Keranjang kosong`
        );
        return {
          handled: true,
          feedback:
            totals.itemCount > 0
              ? `${item.name} dihapus. Estimasi total pembelian sekarang ${formatRp(totals.total)} (${totals.itemCount} pcs).`
              : `${item.name} dihapus. Keranjang belanja sekarang kosong.`,
        };
      }

      case 'apply-promo': {
        const ok = applyPromoCode(action.code || 'BUNAWAN10');
        if (action.openCart) {
          navigate('cart');
          window.setTimeout(() => {
            dispatchBalqisUiAction({ type: 'cart-control', applyPromo: action.code || 'BUNAWAN10' });
          }, 120);
        } else {
          dispatchBalqisUiAction({ type: 'cart-control', applyPromo: action.code || 'BUNAWAN10' });
        }
        return {
          handled: ok,
          feedback: ok ? `Promo ${action.code} diterapkan.` : 'Kode promo belum cocok.',
        };
      }

      case 'toggle-favorite': {
        const q = (action.query || '').trim().toLowerCase();
        let targetProduct =
          typeof action.productId === 'number'
            ? snapshot.products.find((p) => p.id === action.productId)
            : undefined;
        if (!targetProduct && q) {
          targetProduct = snapshot.products.find((p) => p.name.toLowerCase().includes(q));
        }
        if (
          !targetProduct &&
          activeEntry.screen === 'detail' &&
          typeof activeEntry.params?.productId === 'number'
        ) {
          targetProduct = snapshot.products.find((p) => p.id === activeEntry.params.productId);
        }
        if (targetProduct) {
          const favKey = `prod-${targetProduct.id}`;
          const wasFav = snapshot.favorites.includes(favKey);
          toggleFavorite(favKey);
          showToast(
            wasFav
              ? `${targetProduct.name} dihapus dari wishlist`
              : `${targetProduct.name} disimpan ke wishlist`
          );
          return {
            handled: true,
            feedback: wasFav
              ? `${targetProduct.name} dilepas dari favorit.`
              : `${targetProduct.name} ditandai favorit.`,
          };
        }
        if (activeEntry.screen === 'detail') {
          dispatchBalqisUiAction({ type: 'detail-control', toggleFavorite: true });
          return { handled: true };
        }
        return { handled: false };
      }

      case 'handoff-to-balqis': {
        handoffFromBunaToBalqis(action.reason || 'Pembelian & Checkout');
        showToast('BUNA → BALQIS · Siap membantu pembelian & checkout');
        return {
          handled: true,
          feedback: 'Handoff dari BUNA kepada BALQIS aktif.',
        };
      }

      case 'handoff-to-buna': {
        handoffFromBalqisToBuna(action.reason || 'Styling & Mix-and-Match');
        showToast('BALQIS → BUNA · Kembali ke AI Stylist');
        return {
          handled: true,
          feedback: 'Handoff kembali kepada BUNA aktif.',
        };
      }

      case 'switch-ai-engine': {
        const ENGINE_ORDER: Array<{
          id: AiAssistantModel;
          label: string;
          checkConfigured: (s: {
            grokConfigured?: boolean;
            openrouterConfigured?: boolean;
            geminiConfigured?: boolean;
          }) => boolean;
        }> = [
          { id: 'xai-grok', label: 'xAI Grok AI', checkConfigured: (s) => Boolean(s.grokConfigured) },
          { id: 'openrouter', label: 'OpenRouter AI', checkConfigured: (s) => Boolean(s.openrouterConfigured) },
          { id: 'gemini-4-hydrogen', label: 'Gemini Flash', checkConfigured: (s) => Boolean(s.geminiConfigured) },
          { id: 'gemini-3.5-flash-lite', label: 'Gemini Flash-Lite', checkConfigured: (s) => Boolean(s.geminiConfigured) },
        ];

        const curModel = snapshot.aiSettings.model;
        const curIdx = ENGINE_ORDER.findIndex((e) => e.id === curModel);
        const preferred =
          action.preferredModel && action.preferredModel !== curModel
            ? ENGINE_ORDER.find((e) => e.id === action.preferredModel)
            : undefined;
        const immediateNext =
          preferred || ENGINE_ORDER[(curIdx >= 0 ? curIdx + 1 : 1) % ENGINE_ORDER.length];

        recoverBalqisSpeechAudio();
        if (isAdminAuthed) {
          commitAdminState((prev) => ({
            ...prev,
            aiSettings: { ...prev.aiSettings, model: immediateNext.id },
          }));
        } else {
          setState((prev) => ({
            ...prev,
            aiSettings: { ...prev.aiSettings, model: immediateNext.id },
          }));
        }
        showToast(`Engine AI Balqis diganti ke ${immediateNext.label} & suara disegarkan`);

        void fetch('/api/ai/status')
          .then((r) => (r.ok ? r.json() : null))
          .then(
            (
              status: {
                grokConfigured?: boolean;
                openrouterConfigured?: boolean;
                geminiConfigured?: boolean;
              } | null
            ) => {
              if (!status) return;
              const configuredChoices = ENGINE_ORDER.filter(
                (e) => e.id !== curModel && e.checkConfigured(status)
              );
              const bestConfigured = configuredChoices.find((e) => e.id === immediateNext.id) || configuredChoices[0];
              if (bestConfigured && bestConfigured.id !== immediateNext.id) {
                if (isAdminAuthed) {
                  commitAdminState((prev) => ({
                    ...prev,
                    aiSettings: { ...prev.aiSettings, model: bestConfigured.id },
                  }));
                } else {
                  setState((prev) => ({
                    ...prev,
                    aiSettings: { ...prev.aiSettings, model: bestConfigured.id },
                  }));
                }
                showToast(`Engine AI aktif beralih ke ${bestConfigured.label}`);
              }
            }
          )
          .catch(() => {});

        return {
          handled: true,
          feedback: `Engine AI diganti ke ${immediateNext.label} dan audio disegarkan.`,
        };
      }

      case 'play-youtube': {
        const canPersistServer =
          isAdminAuthed &&
          !(
            activeAdminSession?.accountType === 'staff' &&
            !activeAdminSession.allowedTabs.includes('movies')
          );

        const forceAutoPlaylistPref = () => {
          try {
            localStorage.setItem('bunawan_playlist_autonext_v1', '1');
          } catch {
            // ignore storage errors
          }
        };

        const appendPlaylistMovieAndEnableAuto = (m: {
          title: string;
          genre: string;
          duration: string;
          streamUrl: string;
          poster?: string;
          desc?: string;
        }): MovieItem => {
          const created: MovieItem = {
            id: Date.now() + Math.floor(Math.random() * 1000),
            title: m.title,
            genre: m.genre,
            year: '2026',
            duration: m.duration,
            totalTime: m.duration || '10:00',
            rating: '4.9',
            featured: false,
            published: true,
            poster: m.poster || toYouTubeThumbnailUrl(m.streamUrl) || INITIAL_MOVIES[0].poster,
            streamUrl: m.streamUrl,
            desc: m.desc?.trim() || `Ditambahkan oleh Balqis AI ke Playlist Bunawan Atelier: ${m.title}.`,
          };
          forceAutoPlaylistPref();
          if (canPersistServer) {
            commitAdminState((prev) => ({
              ...prev,
              movies: [created, ...prev.movies],
              movieApiSettings: {
                ...prev.movieApiSettings,
                autoPlay: true,
                autoPlayNext: true,
              },
            }));
          } else {
            setState((prev) => ({
              ...prev,
              movies: [created, ...prev.movies],
              movieApiSettings: {
                ...prev.movieApiSettings,
                autoPlay: true,
                autoPlayNext: true,
              },
            }));
            void fetch('/api/public/playlist/add', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                title: created.title,
                streamUrl: created.streamUrl,
                genre: created.genre,
                duration: created.duration,
                poster: created.poster,
                desc: created.desc,
              }),
            }).catch(() => {});
          }
          return created;
        };

        const openAndAutoPlayMovie = (movieId: number) => {
          forceAutoPlaylistPref();
          navigate('hiburan', { hiburanMode: 'movies', movieId, autoPlay: true });
          window.setTimeout(() => {
            dispatchBalqisUiAction({
              type: 'hiburan-control',
              mode: 'movies',
              movieId,
              movieAction: 'play',
              autoPlayNext: true,
            });
          }, 200);
        };

        const published = snapshot.movies.filter((m) => m.published);
        let chosen: MovieItem | undefined =
          typeof action.movieId === 'number'
            ? published.find((m) => m.id === action.movieId)
            : undefined;

        const q = (action.query || '').trim();
        const qLower = q.toLowerCase();

        if (!chosen && action.streamUrl) {
          const directVid = extractYouTubeVideoId(action.streamUrl);
          const directPlaylistId = extractYouTubePlaylistId(action.streamUrl);
          if (directVid || directPlaylistId) {
            chosen = published.find((m) =>
              directVid
                ? extractYouTubeVideoId(m.streamUrl || '') === directVid
                : extractYouTubePlaylistId(m.streamUrl || '') === directPlaylistId
            );
            if (!chosen) {
              const streamUrl = directVid
                ? `https://www.youtube.com/watch?v=${directVid}`
                : `https://www.youtube.com/playlist?list=${directPlaylistId}`;
              const added = appendPlaylistMovieAndEnableAuto({
                title: q || (directVid ? `YouTube (${directVid})` : `Playlist YouTube (${directPlaylistId})`),
                streamUrl,
                poster: directVid ? `https://i.ytimg.com/vi/${directVid}/hqdefault.jpg` : undefined,
                duration: directVid ? 'YouTube' : 'Playlist',
                genre: 'Musik / Hiburan',
              });
              openAndAutoPlayMovie(added.id);
              showToast(`"${added.title}" ditambahkan & diputar otomatis`);
              return {
                handled: true,
                feedback: `Menambahkan "${added.title}" ke playlist dan memutar otomatis.`,
              };
            }
          }
        }

        if (!chosen && qLower.length >= 2) {
          chosen = published.find(
            (m) => m.title.toLowerCase().includes(qLower) || m.genre.toLowerCase().includes(qLower)
          );
        }

        if (chosen || qLower.length < 2) {
          const fallbackMovie = chosen || published.find((m) => m.featured) || published[0];
          if (fallbackMovie) {
            openAndAutoPlayMovie(fallbackMovie.id);
          } else {
            navigate('hiburan', { hiburanMode: 'movies', autoPlay: true });
          }
          return {
            handled: true,
            feedback: fallbackMovie
              ? `Memutar ${fallbackMovie.title} di Playlist Bunawan Atelier (Auto-Play & Auto-Next Aktif).`
              : 'Membuka playlist My Channel YouTube.',
          };
        }

        void (async () => {
          try {
            const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(q)}`);
            const data = (await res.json().catch(() => ({}))) as {
              items?: Array<{
                videoId: string;
                title: string;
                watchUrl: string;
                thumbnail: string;
                channel?: string;
                duration?: string;
              }>;
            };
            const first = data.items?.[0];
            if (!first) {
              showToast(`Lagu YouTube "${q}" belum ketemu`);
              navigate('hiburan', { hiburanMode: 'movies', autoPlay: true });
              return;
            }
            const existing = stateRef.current.movies.find(
              (m) =>
                extractYouTubeVideoId(m.streamUrl || '') === first.videoId ||
                extractYouTubePlaylistId(m.streamUrl || '') === first.videoId
            );
            const targetMovie =
              existing ||
              appendPlaylistMovieAndEnableAuto({
                title: first.title,
                streamUrl: first.watchUrl,
                poster: first.thumbnail,
                duration: first.duration || 'YouTube',
                genre: 'Musik / Hiburan',
                desc: `Ditambahkan & diputar oleh Balqis AI · ${first.channel || 'YouTube'}`,
              });
            openAndAutoPlayMovie(targetMovie.id);
            showToast(
              existing
                ? `Memutar "${first.title}" (Auto-Next Aktif)`
                : `"${first.title}" masuk Playlist Bunawan Atelier & diputar otomatis`
            );
          } catch {
            showToast('Gagal mencari lagu di YouTube');
            navigate('hiburan', { hiburanMode: 'movies', autoPlay: true });
          }
        })();

        return {
          handled: true,
          feedback: `Sedang mencari "${q}" di YouTube, menambahkan ke playlist, dan memutar otomatis.`,
        };
      }

      case 'add-youtube-playlist': {
        const canPersistServer =
          isAdminAuthed &&
          !(
            activeAdminSession?.accountType === 'staff' &&
            !activeAdminSession.allowedTabs.includes('movies')
          );

        const forceAutoPlaylistPref = () => {
          try {
            localStorage.setItem('bunawan_playlist_autonext_v1', '1');
          } catch {
            // ignore storage errors
          }
        };

        const appendPlaylistMovie = (m: {
          title: string;
          genre: string;
          duration: string;
          streamUrl: string;
          poster?: string;
          desc?: string;
        }): MovieItem => {
          const created: MovieItem = {
            id: Date.now() + Math.floor(Math.random() * 1000),
            title: m.title,
            genre: m.genre,
            year: '2026',
            duration: m.duration,
            totalTime: m.duration || '10:00',
            rating: '4.9',
            featured: false,
            published: true,
            poster: m.poster || toYouTubeThumbnailUrl(m.streamUrl) || INITIAL_MOVIES[0].poster,
            streamUrl: m.streamUrl,
            desc: m.desc?.trim() || `Video streaming YouTube di Playlist Bunawan Atelier: ${m.title}.`,
          };
          forceAutoPlaylistPref();
          if (canPersistServer) {
            commitAdminState((prev) => ({
              ...prev,
              movies: [created, ...prev.movies],
              movieApiSettings: {
                ...prev.movieApiSettings,
                autoPlay: true,
                autoPlayNext: true,
              },
            }));
          } else {
            setState((prev) => ({
              ...prev,
              movies: [created, ...prev.movies],
              movieApiSettings: {
                ...prev.movieApiSettings,
                autoPlay: true,
                autoPlayNext: true,
              },
            }));
            void fetch('/api/public/playlist/add', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                title: created.title,
                streamUrl: created.streamUrl,
                genre: created.genre,
                duration: created.duration,
                poster: created.poster,
                desc: created.desc,
              }),
            }).catch(() => {});
          }
          return created;
        };

        const openAndPlayMovie = (movieId: number) => {
          if (action.openHiburan === false) return;
          forceAutoPlaylistPref();
          navigate('hiburan', { hiburanMode: 'movies', movieId, autoPlay: action.autoPlay !== false });
          window.setTimeout(() => {
            dispatchBalqisUiAction({
              type: 'hiburan-control',
              mode: 'movies',
              movieId,
              movieAction: action.autoPlay === false ? undefined : 'play',
              autoPlayNext: true,
            });
          }, 200);
        };

        const directVid = action.streamUrl ? extractYouTubeVideoId(action.streamUrl) : null;
        const directPlaylistId = action.streamUrl ? extractYouTubePlaylistId(action.streamUrl) : null;
        if (directVid || directPlaylistId) {
          const watchUrl = directVid
            ? `https://www.youtube.com/watch?v=${directVid}`
            : `https://www.youtube.com/playlist?list=${directPlaylistId}`;
          const existingMovie = snapshot.movies.find((m) =>
            directVid
              ? extractYouTubeVideoId(m.streamUrl || '') === directVid
              : extractYouTubePlaylistId(m.streamUrl || '') === directPlaylistId
          );
          let targetId = existingMovie?.id;
          if (!existingMovie) {
            const added = appendPlaylistMovie({
              title:
                action.title ||
                action.query ||
                (directVid ? `Video YouTube (${directVid})` : `Playlist YouTube (${directPlaylistId})`),
              genre: action.genre || 'Musik / Hiburan',
              duration: action.duration || (directVid ? 'YouTube' : 'Playlist'),
              streamUrl: watchUrl,
              poster:
                action.poster ||
                (directVid ? `https://i.ytimg.com/vi/${directVid}/hqdefault.jpg` : undefined),
              desc: action.desc,
            });
            targetId = added.id;
            showToast(`"${added.title}" masuk Playlist (Auto-Play & Auto-Next Aktif)`);
          } else {
            showToast('Video/Playlist YouTube ini sudah ada — Auto-Play & Auto-Next aktif');
          }
          if (targetId) openAndPlayMovie(targetId);
          return {
            handled: true,
            feedback: `Berhasil ditambahkan ke Playlist Bunawan Atelier dan diputar otomatis (Auto-Next aktif).`,
          };
        }

        const queryList =
          action.queries && action.queries.length > 0
            ? action.queries
            : (action.query || action.title || '').trim()
              ? [(action.query || action.title || '').trim()]
              : [];
        if (queryList.length === 0) return { handled: false };

        void (async () => {
          try {
            let firstTargetId: number | undefined;
            let addedCount = 0;
            for (const q of queryList) {
              const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(q)}`);
              const data = (await res.json().catch(() => ({}))) as {
                items?: Array<{
                  videoId: string;
                  title: string;
                  watchUrl: string;
                  thumbnail: string;
                  channel?: string;
                  duration?: string;
                }>;
              };
              const first = data.items?.[0];
              if (!first) continue;
              const existing = stateRef.current.movies.find(
                (m) =>
                  extractYouTubeVideoId(m.streamUrl || '') === first.videoId ||
                  extractYouTubePlaylistId(m.streamUrl || '') === first.videoId
              );
              let targetId = existing?.id;
              if (!existing) {
                const added = appendPlaylistMovie({
                  title: queryList.length === 1 && action.title ? action.title : first.title,
                  genre: action.genre || 'Musik / Hiburan',
                  duration: first.duration || 'YouTube',
                  streamUrl: first.watchUrl,
                  poster: first.thumbnail,
                  desc: `Ditambahkan oleh Balqis AI · Channel ${first.channel || 'YouTube'}`,
                });
                targetId = added.id;
                addedCount += 1;
              }
              if (!firstTargetId && targetId) firstTargetId = targetId;
            }
            if (!firstTargetId) {
              showToast(`Lagu YouTube untuk "${queryList[0]}" belum ditemukan`);
              return;
            }
            showToast(
              addedCount > 0
                ? `${addedCount} lagu YouTube masuk Playlist Bunawan Atelier (Auto-Play & Auto-Next Aktif)`
                : 'Lagu sudah ada di Playlist Bunawan Atelier — diputar otomatis'
            );
            openAndPlayMovie(firstTargetId);
          } catch {
            showToast('Gagal mengambil data YouTube dari server');
          }
        })();

        return {
          handled: true,
          feedback: `Sedang mencari "${queryList.join(', ')}" di YouTube dan menambahkan ke Playlist Bunawan Atelier.`,
        };
      }

      case 'add-song-playlist': {
        const openSongsTabIfAsked = () => {
          if (action.openHiburan === true) {
            navigate('hiburan', { hiburanMode: 'songs', autoPlay: action.autoPlay !== false });
          }
        };

        const directUrl = (action.audioUrl || '').trim();
        if (directUrl && isSafeAudioUrl(directUrl)) {
          const canPersistAdmin =
            isAdminAuthedRef.current &&
            !(
              activeSessionRef.current?.accountType === 'staff' &&
              !activeSessionRef.current.allowedTabs.includes('movies')
            );
          const added = canPersistAdmin
            ? addSong({
                title: action.title || 'Lagu Audio',
                artist: action.artist || 'Artis',
                audioUrl: directUrl,
                coverUrl: action.coverUrl,
                duration: action.duration,
                genre: action.genre || 'Musik',
                addedBy: 'buna',
              })
            : addPublicSong({
                title: action.title || 'Lagu Audio',
                artist: action.artist || 'Artis',
                audioUrl: directUrl,
                coverUrl: action.coverUrl,
                duration: action.duration,
                genre: action.genre || 'Musik',
                addedBy: 'buna',
              });
          if (added) {
            if (action.autoPlay !== false) {
              playSong(added);
            }
            showToast(`Lagu "${added.title}" masuk Tab Lagu & siap diputar`);
            openSongsTabIfAsked();
            return {
              handled: true,
              feedback: `Lagu "${added.title}" berhasil ditambahkan ke Tab Lagu dan ${
                action.autoPlay === false ? 'siap diputar kapan saja' : 'sedang diputar terus meski berpindah halaman'
              }.`,
            };
          }
        }

        const q = (action.query || action.title || '').trim();
        if (!q) return { handled: false };

        void (async () => {
          try {
            const res = await fetch(`/api/songs/search?q=${encodeURIComponent(q)}`);
            const data = (await res.json().catch(() => ({}))) as { items?: SongSearchResult[] };
            const first = data.items?.[0];
            if (!first || !isSafeAudioUrl(first.audioUrl)) {
              showToast(`Maaf, tautan audio untuk "${q}" belum ditemukan`);
              return;
            }
            const added = addPublicSong({
              title: action.title || first.title,
              artist: action.artist || first.artist,
              audioUrl: first.audioUrl,
              coverUrl: action.coverUrl || first.coverUrl,
              duration: action.duration || first.duration,
              genre: action.genre || first.genre || 'Musik',
              addedBy: 'buna',
            });
            if (added) {
              if (action.autoPlay !== false) {
                playSong(added);
              }
              showToast(`"${added.title}" ditambahkan & diputar (${added.format?.toUpperCase() || 'AUDIO'})`);
              openSongsTabIfAsked();
            }
          } catch {
            showToast('Gagal mencari tautan lagu di server');
          }
        })();

        return {
          handled: true,
          feedback: `Sedang mencari tautan lagu "${q}" untuk ditambahkan ke Tab Lagu dan diputar otomatis.`,
        };
      }

      case 'control-song': {
        if (action.openHiburan === true) {
          navigate('hiburan', { hiburanMode: 'songs' });
        }
        const publishedSongs = stateRef.current.songs.filter((s) => s.published);
        if (action.command === 'pause') {
          pauseSong();
          showToast('Pemutar lagu dijeda');
          return { handled: true, feedback: 'Lagu dijeda sementara.' };
        }
        if (action.command === 'toggle') {
          toggleSongPlay();
          return { handled: true, feedback: 'Status putar lagu diubah.' };
        }
        if (action.command === 'stop') {
          stopSong();
          showToast('Pemutar lagu dihentikan');
          return { handled: true, feedback: 'Pemutar lagu dihentikan.' };
        }
        if (action.command === 'next') {
          if (publishedSongs.length === 0) {
            showToast('Playlist lagu masih kosong');
            return { handled: true, feedback: 'Playlist lagu masih kosong.' };
          }
          nextSong();
          return { handled: true, feedback: 'Berpindah ke lagu berikutnya.' };
        }
        if (action.command === 'prev') {
          if (publishedSongs.length === 0) {
            showToast('Playlist lagu masih kosong');
            return { handled: true, feedback: 'Playlist lagu masih kosong.' };
          }
          prevSong();
          return { handled: true, feedback: 'Kembali ke lagu sebelumnya.' };
        }

        // command === 'play'
        const q = (action.query || '').trim().toLowerCase();
        const byId = action.songId
          ? publishedSongs.find((s) => s.id === action.songId)
          : undefined;
        const byQuery =
          !byId && q.length >= 2
            ? publishedSongs.find(
                (s) =>
                  s.title.toLowerCase().includes(q) ||
                  s.artist.toLowerCase().includes(q) ||
                  (s.genre || '').toLowerCase().includes(q)
              )
            : undefined;

        if (byId || byQuery) {
          const picked = byId || byQuery!;
          playSong(picked);
          showToast(`Memutar "${picked.title}"`);
          return { handled: true, feedback: `Memutar lagu "${picked.title}" oleh ${picked.artist}.` };
        }

        if (q.length >= 2) {
          // Search and add automatically from any page!
          void (async () => {
            try {
              const res = await fetch(`/api/songs/search?q=${encodeURIComponent(action.query!.trim())}`);
              const data = (await res.json().catch(() => ({}))) as { items?: SongSearchResult[] };
              const first = data.items?.[0];
              if (!first || !isSafeAudioUrl(first.audioUrl)) {
                showToast(`Lagu "${action.query}" belum ditemukan`);
                return;
              }
              const added = addPublicSong({
                title: first.title,
                artist: first.artist,
                audioUrl: first.audioUrl,
                coverUrl: first.coverUrl,
                duration: first.duration,
                genre: first.genre || 'Musik',
                addedBy: 'buna',
              });
              if (added) {
                playSong(added);
                showToast(`Memutar "${added.title}" — tetap jalan saat pindah halaman`);
              }
            } catch {
              showToast('Gagal mencari lagu di server');
            }
          })();
          return {
            handled: true,
            feedback: `Mencari lagu "${action.query}" dan langsung memutarnya di pemutar global.`,
          };
        }

        if (publishedSongs.length > 0) {
          const target =
            publishedSongs.find((s) => s.id === activeSongId) || publishedSongs[0];
          playSong(target);
          showToast(`Memutar "${target.title}"`);
          return { handled: true, feedback: `Memutar lagu "${target.title}".` };
        }
        showToast('Playlist lagu masih kosong — minta Buna cari lagu dulu');
        return { handled: true, feedback: 'Playlist lagu masih kosong.' };
      }

      case 'add-map-destination': {
        const dispatchMapSelect = (pin: { id: string; lat: number; lng: number; name: string }) => {
          if (action.openMap === false) return;
          const wantsNav = Boolean(action.startNav);
          navigate('map-nav', {
            destLat: pin.lat,
            destLng: pin.lng,
            destName: pin.name,
            navAutoStart: wantsNav,
          });
          window.setTimeout(() => {
            dispatchBalqisUiAction({
              type: 'map-control',
              action: wantsNav ? 'start-nav' : 'select-dest',
              destId: pin.id,
              destLat: pin.lat,
              destLng: pin.lng,
              destName: pin.name,
              startNav: wantsNav,
            });
          }, 220);
        };

        const hasGoogleMapsUrlInQuery =
          Boolean(action.query) &&
          /(?:maps\.app\.goo\.gl|goo\.gl\/maps|google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i.test(
            action.query || ''
          );

        const directCoords = hasGoogleMapsUrlInQuery
          ? null
          : typeof action.lat === 'number' &&
              Number.isFinite(action.lat) &&
              typeof action.lng === 'number' &&
              Number.isFinite(action.lng)
            ? { lat: action.lat, lng: action.lng }
            : action.query
              ? parseDirectGpsCoordinates(action.query)
              : null;

        if (directCoords) {
          const pin = addCustomMapDestination({
            name:
              action.name ||
              (action.query && !parseDirectGpsCoordinates(action.query)
                ? action.query
                : `Pin Lokasi (${directCoords.lat.toFixed(4)}, ${directCoords.lng.toFixed(4)})`),
            subtitle:
              action.subtitle ||
              `Koordinat GPS ${directCoords.lat.toFixed(5)}, ${directCoords.lng.toFixed(5)}`,
            lat: directCoords.lat,
            lng: directCoords.lng,
            categoryLabel: 'Pin Buna · Map Lunea',
            addedBy: 'balqis',
          });
          showToast(`"${pin.name}" ditambahkan & disimpan otomatis ke Map Lunea`);
          dispatchMapSelect(pin);
          return {
            handled: true,
            feedback: `${pin.name} (${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}) ditambahkan dan disimpan otomatis ke Map Lunea.`,
          };
        }

        const q = (action.query || action.name || '').trim();
        if (!q) return { handled: false };

        void (async () => {
          try {
            const res = await fetch(`/api/map/geocode?q=${encodeURIComponent(q)}`);
            const data = (await res.json().catch(() => ({}))) as {
              items?: Array<{
                name: string;
                subtitle: string;
                lat: number;
                lng: number;
              }>;
            };
            const top = data.items?.[0];
            if (!top) {
              showToast(`Alamat atau tautan Google Maps tidak dapat dibaca`);
              return;
            }
            const pin = addCustomMapDestination({
              name: action.name || top.name,
              subtitle: top.subtitle,
              lat: top.lat,
              lng: top.lng,
              categoryLabel: hasGoogleMapsUrlInQuery ? 'Pin Google Maps · Map Lunea' : 'Pin Buna · Map Lunea',
              addedBy: 'balqis',
            });
            showToast(`"${pin.name}" berhasil disimpan otomatis ke Map Lunea`);
            dispatchMapSelect(pin);
          } catch {
            showToast('Gagal memproses tautan Google Maps atau alamat lokasi');
          }
        })();

        return {
          handled: true,
          feedback: hasGoogleMapsUrlInQuery
            ? 'Sedang memproses tautan Google Maps dan menyimpan otomatis ke Map Lunea.'
            : `Sedang mencari alamat & koordinat GPS untuk "${q}" lalu menyimpan otomatis ke Map Lunea.`,
        };
      }

      case 'open-camera': {
        if (action.close) {
          dispatchBalqisUiAction({ type: 'camera-control', action: 'close' });
          return { handled: true, feedback: 'Kamera perangkat ditutup.' };
        }
        dispatchBalqisUiAction({
          type: 'camera-control',
          action: 'open',
          mode: action.mode === 'qr' ? 'qr' : 'photo',
          facing: action.facing === 'user' ? 'user' : 'environment',
        });
        return {
          handled: true,
          feedback: action.mode === 'qr' ? 'Membuka kamera scan QR produk.' : 'Membuka kamera perangkat.',
        };
      }

      case 'admin-command': {
        if (!hasAdminAuth()) {
          navigate('login-admin');
          showToast('Login admin diperlukan untuk menjalankan perintah ini');
          return { handled: true, feedback: 'Silakan login sebagai Admin terlebih dahulu.' };
        }
        const sess = activeSessionRef.current;
        const canAccessTab = (tab: AdminTab) =>
          !sess || sess.accountType === 'owner' || sess.allowedTabs.includes(tab);

        switch (action.command) {
          case 'validate-order': {
            if (!canAccessTab('orders')) {
              showToast('Akses tab Pesanan dibatasi untuk peran akun Anda');
              return { handled: false, feedback: 'Akun ini belum memiliki izin mengelola pesanan.' };
            }
            if (!action.orderId) return { handled: false };
            const found = stateRef.current.orders.find(
              (o) => o.id.toUpperCase() === action.orderId!.toUpperCase()
            );
            if (!found) {
              showToast(`Pesanan ${action.orderId} tidak ditemukan`);
              return { handled: false, feedback: `Pesanan ${action.orderId} tidak ditemukan.` };
            }
            validateOrderPayment(found.id);
            return { handled: true, feedback: `Pesanan ${found.id} divalidasi menjadi Lunas.` };
          }
          case 'delete-order': {
            if (!canAccessTab('orders')) {
              showToast('Akses tab Pesanan dibatasi untuk peran akun Anda');
              return { handled: false, feedback: 'Akun ini belum memiliki izin menghapus pesanan.' };
            }
            if (!action.orderId) return { handled: false };
            const found = stateRef.current.orders.find(
              (o) => o.id.toUpperCase() === action.orderId!.toUpperCase()
            );
            if (!found) {
              showToast(`Pesanan ${action.orderId} tidak ditemukan`);
              return { handled: false, feedback: `Pesanan ${action.orderId} tidak ditemukan.` };
            }
            deleteOrder(found.id);
            return { handled: true, feedback: `Pesanan ${found.id} berhasil dihapus.` };
          }
          case 'read-notifications': {
            if (!canAccessTab('notifications')) {
              showToast('Akses notifikasi admin dibatasi untuk peran akun Anda');
              return { handled: false };
            }
            void markAdminNotificationsRead(undefined, true);
            showToast('Semua notifikasi admin ditandai sudah dibaca');
            return { handled: true, feedback: 'Semua notifikasi admin telah ditandai dibaca.' };
          }
          case 'refresh-analytics': {
            if (!canAccessTab('analytics')) {
              showToast('Akses analitik dibatasi untuk peran akun Anda');
              return { handled: false };
            }
            void refreshAnalytics();
            showToast('Menyegarkan analitik & log pengunjung');
            return { handled: true, feedback: 'Analitik dan log pengunjung sedang disegarkan.' };
          }
          case 'toggle-product': {
            if (!canAccessTab('products')) {
              showToast('Akses Kelola Produk dibatasi untuk peran akun Anda');
              return { handled: false };
            }
            const q = (action.query || '').toLowerCase();
            const target =
              (action.productId
                ? stateRef.current.products.find((p) => p.id === action.productId)
                : undefined) ||
              (q
                ? stateRef.current.products.find((p) => p.name.toLowerCase().includes(q))
                : undefined);
            if (!target) {
              showToast(`Produk "${action.query || action.productId || ''}" tidak ditemukan`);
              return { handled: false };
            }
            const desired = typeof action.active === 'boolean' ? action.active : !target.active;
            if (target.active !== desired) {
              toggleProductActive(target.id);
            }
            showToast(`${target.name} ${desired ? 'diaktifkan' : 'dinonaktifkan'}`);
            return {
              handled: true,
              feedback: `Produk ${target.name} sekarang ${desired ? 'aktif' : 'nonaktif'}.`,
            };
          }
          case 'update-product-price': {
            if (!canAccessTab('products')) {
              showToast('Akses Kelola Produk dibatasi untuk peran akun Anda');
              return { handled: false };
            }
            if (!action.price || action.price <= 0) return { handled: false };
            const q = (action.query || '').toLowerCase();
            const target =
              (action.productId
                ? stateRef.current.products.find((p) => p.id === action.productId)
                : undefined) ||
              (q
                ? stateRef.current.products.find((p) => p.name.toLowerCase().includes(q))
                : undefined);
            if (!target) {
              showToast(`Produk "${action.query || action.productId || ''}" tidak ditemukan`);
              return { handled: false };
            }
            updateProduct(target.id, { price: action.price });
            showToast(`Harga ${target.name} diubah ke ${formatRp(action.price)}`);
            return {
              handled: true,
              feedback: `Harga ${target.name} diperbarui menjadi ${formatRp(action.price)}.`,
            };
          }
          case 'set-tax': {
            if (!canAccessTab('kasir-qr')) {
              showToast('Akses Kasir PPN dibatasi untuk peran akun Anda');
              return { handled: false };
            }
            const cur = stateRef.current.kasirTaxSettings;
            const nextTax = {
              ...cur,
              enabled: typeof action.enabled === 'boolean' ? action.enabled : cur.enabled,
              ratePercent:
                typeof action.ratePercent === 'number' ? action.ratePercent : cur.ratePercent,
            };
            updateKasirTaxSettings(nextTax);
            return {
              handled: true,
              feedback: `PPN Kasir diperbarui (${nextTax.enabled ? `Aktif ${nextTax.ratePercent}%` : 'Nonaktif'}).`,
            };
          }
          case 'toggle-demo-data': {
            if (!canAccessTab('theme')) {
              showToast('Akses pengaturan data demo dibatasi untuk peran akun Anda');
              return { handled: false };
            }
            setDemoDataEnabled(Boolean(action.enabled));
            return {
              handled: true,
              feedback: `Mode data demo ${action.enabled ? 'diaktifkan' : 'dinonaktifkan'}.`,
            };
          }
          case 'sync-now': {
            void syncStoreToServer(stateRef.current, true);
            showToast('Sinkronisasi seluruh data admin ke server dimulai');
            return { handled: true, feedback: 'Seluruh perubahan admin sedang disinkronkan ke server.' };
          }
          default:
            return { handled: false };
        }
      }

      case 'agenda-create': {
        if (!isEligibleForAgenda) {
          showToast('Agenda Harian khusus Owner, Staf Bunawan, dan Pemilik Mitra yang login');
          return {
            handled: false,
            feedback: 'Fitur Kalender & Agenda Harian khusus Owner, seluruh Staf Bunawan, dan Pemilik Mitra yang sudah login ya.',
          };
        }
        void agendaFetch('/api/agenda/items', {
          method: 'POST',
          body: JSON.stringify({
            title: action.title,
            date: action.date,
            startTime: action.startTime || '09:00',
            endTime: action.endTime,
            category: action.category || 'lainnya',
            priority: action.priority || 'normal',
            location: action.location,
            notes: action.notes,
            visibility: action.visibility || 'pribadi',
            createdByBuna: true,
          }),
        })
          .then(async (res) => {
            if (!res.ok) {
              const err = (await res.json().catch(() => ({}))) as { error?: string };
              showToast(err.error || 'Gagal menyimpan agenda dari Buna');
              return;
            }
            showToast(`Buna menambahkan agenda: ${action.title}`);
            dispatchBalqisUiAction({
              type: 'agenda-control',
              action: 'refresh',
              date: action.date,
            });
            if (action.openAgenda !== false) {
              navigate('kalender', { agendaTab: 'personal' });
            }
          })
          .catch(() => {
            showToast('Gagal menyimpan agenda saat koneksi terputus');
          });
        return {
          handled: true,
          feedback: `Siap, agenda "${action.title}" sudah Buna tambahkan ke kalender harian kamu.`,
        };
      }

      case 'ui-event': {
        if (action.event.type === 'admin-control') {
          if (!hasAdminAuth()) {
            navigate('login-admin', { adminTab: action.event.tab });
            showToast('Silakan login admin dulu untuk membuka tab ini');
            return { handled: true, feedback: 'Silakan login admin dulu ya.' };
          }
          if (
            activeAdminSession?.accountType === 'staff' &&
            !activeAdminSession.allowedTabs.includes(action.event.tab)
          ) {
            showToast('Tab ini dibatasi untuk peran akun Anda');
            return { handled: false, feedback: 'Akses tab tersebut belum aktif untuk akun staf ini.' };
          }
        }

        const targetScreen = action.screen;
        if (targetScreen && activeEntry.screen !== targetScreen) {
          navigate(targetScreen, action.params || {});
          window.setTimeout(() => {
            dispatchBalqisUiAction(action.event);
          }, 160);
        } else {
          dispatchBalqisUiAction(action.event);
        }
        return { handled: true };
      }

      default:
        return { handled: false };
    }
  };

  return (
    <AtelierContext.Provider
      value={{
        screen: current.screen,
        params: current.params,
        navigate,
        goBack,
        isBottomNavOpen,
        setIsBottomNavOpen,
        products: state.products,
        preloved: state.preloved,
        cart: state.cart,
        cartCount,
        cartSubtotal,
        promoCode: state.promoCode,
        promoDiscount,
        shippingFee,
        appHandlingFee,
        cartTotal,
        orders: state.orders,
        trips: state.trips,
        myTripSettings: state.myTripSettings,
        updateMyTripSettings,
        tripPosts: state.tripPosts,
        customMapDestinations: state.customMapDestinations || [],
        addCustomMapDestination,
        removeCustomMapDestination,
        updateCustomMapDestinationName,
        getAdminAuthHeaders,
        movies: state.movies,
        tvChannels: state.tvChannels,
        songs: state.songs,
        activeSongId,
        activeSong: state.songs.find((s) => s.id === activeSongId) || null,
        isSongPlaying,
        songAutoNext,
        songVolume,
        songCurrentTime,
        songDuration,
        songMiniHidden,
        songAudioRef,
        setSongAutoNext,
        setSongVolume,
        setSongMiniHidden,
        setSongPlaybackTime,
        playSong,
        pauseSong,
        toggleSongPlay,
        stopSong,
        nextSong,
        prevSong,
        seekSong,
        addSong,
        addPublicSong,
        updateSong,
        deleteSong,
        toggleSongPublished,
        uploadSongAudio,
        commentsByItem: state.commentsByItem,
        hotCategories: state.hotCategories,
        paymentSettings: state.paymentSettings,
        kasirTaxSettings: state.kasirTaxSettings,
        shippingCouriers: state.shippingCouriers,
        shippingSettings: state.shippingSettings,
        mapSettings: state.mapSettings,
        wsSettings: state.wsSettings,
        wsStatus,
        wsLastEvent,
        movieApiSettings: state.movieApiSettings,
        adminProfile: state.adminProfile,
        aiSettings: state.aiSettings,
        apkSettings: state.apkSettings,
        diaryPosts: state.diaryPosts,
        diarySettings: state.diarySettings,
        calendarEvents: state.calendarEvents,
        calendarSettings: state.calendarSettings,
        appRequests,
        newAppRequestCount: appRequests.filter((r) => r.status === 'Baru').length,
        publicNotifications: state.publicNotifications,
        readPublicNotificationIds: state.readPublicNotificationIds,
        unreadPublicNotifCount,
        markPublicNotificationRead,
        markAllPublicNotificationsRead,
        clearPublicNotifications,
        demoDataEnabled: state.demoDataEnabled,
        setDemoDataEnabled,
        themeId: state.themeId,
        activeTheme: WEBAPP_THEMES[state.themeId] || WEBAPP_THEMES[INITIAL_THEME_ID],
        updateThemeId,
        holidayAnimationSettings: state.holidayAnimationSettings,
        activeHolidayCelebration,
        updateHolidayAnimationSettings,
        adminNotifications,
        unreadAdminNotifCount,
        refreshAdminNotifications,
        markAdminNotificationsRead,
        clearAdminNotifications,
        analyticsData,
        loadingAnalytics,
        refreshAnalytics,
        clearAnalyticsData,
        trackVisitorEvent,
        submitAppPurchaseRequest,
        updateApkSettings,
        refreshAppRequests,
        updateAppRequestStatus,
        deleteAppRequest,
        favorites: state.favorites,
        checkoutContext,
        setCheckoutContext,
        isAdminAuthed,
        setIsAdminAuthed,
        isSyncingAdmin,
        lastSavedAt,
        offlineKasirPendingCount,
        isSyncingOfflineKasir,
        offlineKasirLastSyncedAt,
        syncOfflineKasirQueue,
        toastMessage,
        showToast,
        aiStandbyActive,
        setAiStandbyActive,
        toggleAiStandby,
        aiStandbySpeaking,
        setAiStandbySpeaking,
        executeBalqisAction,
        addToCart,
        updateCartQty,
        updateCartVariant,
        removeFromCart,
        applyPromoCode,
        toggleFavorite,
        submitOrder,
        addComment,
        deleteComment,
        validateOrderPayment,
        updateOrderShipping,
        deleteOrder,
        addProduct,
        updateProduct,
        deleteProduct,
        toggleProductActive,
        toggleProductShowcase,
        branches: state.branches,
        addBranch,
        updateBranch,
        deleteBranch,
        setProductAvailability,
        updateProductStock,
        updateProductBranchStock,
        recordKasirSale,
        addPreloved,
        updatePreloved,
        deletePreloved,
        togglePrelovedSold,
        togglePrelovedShowcase,
        toggleHotCategory,
        addTrip,
        deleteTrip,
        toggleTripOpen,
        toggleTripShowcase,
        uploadTripPostPhoto,
        addTripPost,
        deleteTripPost,
        refreshTripPosts,
        addMovie,
        addPublicPlaylistItem,
        updateMovie,
        deleteMovie,
        toggleMovieFeatured,
        toggleMoviePublished,
        addTvChannel,
        deleteTvChannel,
        toggleTvChannelPublished,
        importM3uContent,
        importM3uPlaylist,
        updatePaymentSettings,
        updateKasirTaxSettings,
        updateShippingSettings,
        addShippingCourier,
        updateShippingCourier,
        toggleShippingCourier,
        setDefaultShippingCourier,
        deleteShippingCourier,
        updateMapSettings,
        updateWsSettings,
        connectWebSocket,
        disconnectWebSocket,
        updateMovieApiSettings,
        updateAiSettings,
        resetAiSettings,
        addDiaryPost,
        updateDiaryPost,
        deleteDiaryPost,
        toggleDiaryPostPublished,
        updateDiarySettings,
        uploadDiaryAudio,
        uploadMobileInstaller,
        deleteMobileInstaller,
        addCalendarEvent,
        updateCalendarEvent,
        deleteCalendarEvent,
        toggleCalendarEventPublished,
        updateCalendarSettings,
        bookingSettings: state.bookingSettings,
        updateBookingSettings,
        discountVouchers: state.discountVouchers,
        addDiscountVoucher,
        updateDiscountVoucher,
        toggleDiscountVoucher,
        deleteDiscountVoucher,
        tiktokLiveSettings: state.tiktokLiveSettings,
        updateTiktokLiveSettings,
        activeAdminSession,
        staffAccounts,
        refreshStaffAccounts,
        createStaffAccount,
        updateStaffAccount,
        deleteStaffAccount,
        updateAdminProfile,
        changeAdminPassword,
        verifyAdminLogin,
        logoutAdmin,
        isMitraAuthed: Boolean(activeMitraSession),
        activeMitraSession,
        activeMitraRole,
        activeMitraCashier,
        loginMitra,
        logoutMitra,
        updateActiveMitraSession,
        adminMitraFetch,
        mitraApiFetch,
        isEligibleForAgenda,
        onlineAccounts,
        refreshOnlineAccounts,
        getAccountAuthHeaders,
        agendaFetch,
        saveAllAdminSettings,
        resetDemoData,
      }}
    >
      {children}
    </AtelierContext.Provider>
  );
}

export function useAtelier() {
  const ctx = useContext(AtelierContext);
  if (!ctx) throw new Error('useAtelier must be used inside AtelierProvider');
  return ctx;
}
