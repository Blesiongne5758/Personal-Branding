import React, { useEffect, useMemo, useRef, useState } from 'react';
const balqisAnimePortraitImg = '/assets/aistudio/file_00000000f71092119b4d0cd5cf9b28cc_5a291c8b.png';
import { AccountAgendaCalendarPanel } from '../components/AccountAgendaCalendarPanel';
import { AdminSongsPanel } from '../components/AdminSongsPanel';
import { AiAgentProfilesPanel } from '../components/AiAgentProfilesPanel';
import { AnimatedKpiCounter } from '../components/AnimatedKpiCounter';
import { AtelierImage } from '../components/AtelierImage';
import { BranchDetailsPanel } from '../components/BranchDetailsPanel';
import { BranchesAndCashierPanel } from '../components/BranchesAndCashierPanel';
import { GlobalSalesReportPanel } from '../components/GlobalSalesReportPanel';
import { HolidayAnimationOverlay } from '../components/HolidayAnimationOverlay';
import { HolidayBackdropLayer } from '../components/HolidayBackdropLayer';
import { KasirQrPosModule } from '../components/KasirQrPosModule';
import { MarketingManagementPanel } from '../components/MarketingManagementPanel';
import { MitraManagementPanel } from '../components/MitraManagementPanel';
import { OpenSourceMap } from '../components/OpenSourceMap';
import {
  getProductImages,
  MAX_PRODUCT_IMAGES,
  ProductPhotoCarousel,
} from '../components/ProductPhotoCarousel';
import { ProductPhotoLightbox } from '../components/ProductPhotoLightbox';
import { ShareProductModal } from '../components/ShareProductModal';
import { ShippingManagementPanel } from '../components/ShippingManagementPanel';
import { WhatsAppAdminPanel } from '../components/WhatsAppAdminPanel';
import { useAtelier } from '../context/AtelierContext';
import { buildAtelierCatalogSummary } from '../lib/buildCatalogSummary';
import {
  buildBranchLabel,
  getNormalizedBranchStocks,
  getProductBranchStock,
  sumBranchStocks,
} from '../utils/branchStock';
import {
  findNextIndonesianHoliday,
  HOLIDAY_ANIMATION_THEME_IDS,
  HOLIDAY_ANIMATION_THEMES,
  resolveActiveHolidayCelebration,
} from '../data/holidayThemes';
import { formatIndonesianDateLabel, formatShortIndonesianDate, getWibTodayKey } from '../data/indonesianHolidays';
import {
  ADMIN_JOB_DESK_PRESETS,
  ADMIN_PERMISSION_MODULES,
  CATEGORY_META,
  classifyLiveStreamSource,
  DIARY_PHOTO_FILTERS,
  extractTripCountry,
  formatRp,
  FREE_DIARY_MUSIC_TRACKS,
  getDiaryCssFilter,
  IMAGES,
  INDONESIA_DOMESTIC_CITY_OPTIONS,
  INITIAL_ADMIN_PROFILE,
  isDomesticIndonesianTrip,
  isSafeHttpUrl,
  isSafeMediaUrl,
  MANCANEGARA_COUNTRY_OPTIONS,
  MAP_PROVIDER_PRESETS,
  normalizeTikTokHandle,
  STREAMING_PROVIDER_PRESETS,
  toTikTokLiveWebUrl,
  WEBAPP_THEMES,
} from '../data/initialData';
import {
  ActivityLogCategory,
  AdminJobDeskKey,
  AdminNotificationType,
  AdminStaffAccount,
  AdminTab,
  AiAssistantModel,
  AiAssistantThinking,
  AiAssistantTone,
  AiAssistantVoiceName,
  AiChatSource,
  AppRequestStatus,
  BookingDateOption,
  CalendarActionTarget,
  CalendarEventCategory,
  CalendarEventItem,
  CategoryId,
  DiaryFilterId,
  DiaryMediaType,
  DiaryMusicTrackId,
  DiaryPhotoRotation,
  DiaryPhotoScaleMode,
  DiaryPost,
  HolidayAnimationIntensity,
  HolidayAnimationMode,
  HolidayAnimationThemeId,
  MapProviderPreset,
  MovieApiSettings,
  MovieItem,
  MyTripDisplayMode,
  PrelovedItem,
  Product,
  ProductAvailability,
  StreamingProviderPreset,
  StreamProtocol,
  TikTokLiveScheduleItem,
  TvCategory,
  VoucherDiscountType,
  WebappThemeId,
} from '../types/atelier';
import { diaryAudioEngine, DiaryAudioState } from '../utils/diaryAudioPlayer';
import {
  buildDiaryMediaStyle,
  clampPhotoPercent,
  clampPhotoZoom,
  getFrameScaleClass,
  getRotationTailwindClass,
  rotateImageSource,
  stepRotationDeg,
} from '../utils/imageTransform';
import { generateFallbackQrisDataUrl } from '../utils/qrisExport';
import { extractYouTubeVideoId, toYouTubeThumbnailUrl } from '../utils/youtube';
import { extractBalqisActionsFromReply, subscribeBalqisUiAction } from '../utils/balqisActions';

type OrderFilter = 'Semua' | 'Booking' | 'Lunas';
type NotifFilter = 'all' | AdminNotificationType;
type LogFilterCategory = 'all' | 'admin_team' | 'order' | 'catalog' | 'visitor';

interface AdminTabItem {
  id: AdminTab;
  label: string;
  icon: string;
}

interface AdminTabGroup {
  id: string;
  title: string;
  items: AdminTabItem[];
}

const ADMIN_TAB_GROUPS: AdminTabGroup[] = [
  {
    id: 'summary',
    title: 'Ringkasan & Laporan',
    items: [
      { id: 'notifications', label: 'Notifikasi', icon: 'notifications' },
      { id: 'analytics', label: 'Analitik & Log', icon: 'monitoring' },
      { id: 'sales-report', label: 'Laporan Global', icon: 'assessment' },
    ],
  },
  {
    id: 'operations',
    title: 'Penjualan & Operasional',
    items: [
      { id: 'orders', label: 'Pesanan', icon: 'receipt_long' },
      { id: 'whatsapp', label: 'WhatsApp & Balqis', icon: 'chat' },
      { id: 'kasir-qr', label: 'Kasir & QR', icon: 'qr_code_scanner' },
      { id: 'branches', label: 'Cabang & Kasir', icon: 'storefront' },
      { id: 'shipping', label: 'Ekspedisi', icon: 'local_shipping' },
      { id: 'marketing', label: 'Marketing', icon: 'campaign' },
      { id: 'payment', label: 'QRIS & Rekening', icon: 'qr_code_2' },
    ],
  },
  {
    id: 'catalog',
    title: 'Katalog & Kemitraan',
    items: [
      { id: 'products', label: 'Produk Etalase', icon: 'inventory_2' },
      { id: 'preloved', label: 'Preloved', icon: 'loyalty' },
      { id: 'jastip', label: 'Jastip & My Trip', icon: 'flight_takeoff' },
      { id: 'mitra', label: 'Mitra & Vendor', icon: 'handshake' },
    ],
  },
  {
    id: 'content',
    title: 'Konten & Media',
    items: [
      { id: 'diary', label: 'My Diary', icon: 'auto_stories' },
      { id: 'calendar', label: 'Kalender & Agenda', icon: 'event_note' },
      { id: 'movies', label: 'Channel & TV', icon: 'smart_display' },
    ],
  },
  {
    id: 'system',
    title: 'Tampilan, AI & Sistem',
    items: [
      { id: 'ai', label: 'My AI (Balqis)', icon: 'auto_awesome' },
      { id: 'theme', label: 'Tema Webapp', icon: 'palette' },
      { id: 'apk-apps', label: 'APK & Klien', icon: 'android' },
      { id: 'integrations', label: 'API & WebSocket', icon: 'hub' },
      { id: 'team', label: 'Akun & Job Desk', icon: 'group_add' },
      { id: 'profile', label: 'Profil & Password', icon: 'manage_accounts' },
    ],
  },
];

const BALQIS_VOICE_OPTIONS: { id: AiAssistantVoiceName; label: string }[] = [
  { id: 'Zephyr', label: 'Zephyr (Halus, Hangat, Bersahabat & Natural)' },
  { id: 'Kore', label: 'Kore (Lembut, Anggun & Menenangkan)' },
  { id: 'Puck', label: 'Puck (Ceria, Ringan & Ramah)' },
  { id: 'Charon', label: 'Charon (Kalem, Teduh & Santai)' },
  { id: 'Fenrir', label: 'Fenrir (Jelas, Tegas & Sigap)' },
];

function toSafeCsvCell(raw: unknown): string {
  const str = String(raw ?? '').replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function readImageFile(file: File, onDone: (dataUrl: string, name: string) => void) {
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result !== 'string') return;
    const rawUrl = reader.result;
    const img = new Image();
    img.onload = () => {
      const maxDim = 900;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        onDone(canvas.toDataURL('image/jpeg', 0.85), file.name);
      } else {
        onDone(rawUrl, file.name);
      }
    };
    img.onerror = () => onDone(rawUrl, file.name);
    img.src = rawUrl;
  };
  reader.readAsDataURL(file);
}

function readAvatarFile(file: File, onDone: (dataUrl: string, name: string) => void) {
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result !== 'string') return;
    const rawUrl = reader.result;
    const img = new Image();
    img.onload = () => {
      const maxDim = 320;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        onDone(canvas.toDataURL('image/jpeg', 0.86), file.name);
      } else {
        onDone(rawUrl, file.name);
      }
    };
    img.onerror = () => onDone(rawUrl, file.name);
    img.src = rawUrl;
  };
  reader.readAsDataURL(file);
}

export function DasborAdminScreen() {
  const {
    navigate,
    params,
    orders,
    products,
    branches,
    preloved,
    hotCategories,
    trips,
    myTripSettings,
    movies,
    tvChannels,
    songs,
    commentsByItem,
    deleteComment,
    paymentSettings,
    mapSettings,
    wsSettings,
    wsStatus,
    wsLastEvent,
    movieApiSettings,
    adminProfile,
    aiSettings,
    apkSettings,
    appRequests,
    newAppRequestCount,
    adminNotifications,
    unreadAdminNotifCount,
    refreshAdminNotifications,
    markAdminNotificationsRead,
    clearAdminNotifications,
    analyticsData,
    loadingAnalytics,
    refreshAnalytics,
    clearAnalyticsData,
    isSyncingAdmin,
    lastSavedAt,
    validateOrderPayment,
    deleteOrder,
    toggleHotCategory,
    addProduct,
    updateProduct,
    deleteProduct,
    toggleProductActive,
    toggleProductShowcase,
    setProductAvailability,
    updateProductStock,
    updateProductBranchStock,
    addPreloved,
    updatePreloved,
    deletePreloved,
    togglePrelovedSold,
    togglePrelovedShowcase,
    addTrip,
    deleteTrip,
    toggleTripOpen,
    toggleTripShowcase,
    updateMyTripSettings,
    addMovie,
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
    updateMapSettings,
    updateWsSettings,
    connectWebSocket,
    disconnectWebSocket,
    updateMovieApiSettings,
    updateApkSettings,
    uploadMobileInstaller,
    deleteMobileInstaller,
    refreshAppRequests,
    updateAppRequestStatus,
    deleteAppRequest,
    diaryPosts,
    diarySettings,
    addDiaryPost,
    updateDiaryPost,
    deleteDiaryPost,
    toggleDiaryPostPublished,
    updateDiarySettings,
    uploadDiaryAudio,
    calendarEvents,
    calendarSettings,
    addCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    toggleCalendarEventPublished,
    updateCalendarSettings,
    updateAiSettings,
    resetAiSettings,
    updateAdminProfile,
    changeAdminPassword,
    activeAdminSession,
    staffAccounts,
    createStaffAccount,
    updateStaffAccount,
    deleteStaffAccount,
    logoutAdmin,
    saveAllAdminSettings,
    demoDataEnabled,
    setDemoDataEnabled,
    resetDemoData,
    clearPublicNotifications,
    publicNotifications,
    themeId,
    activeTheme,
    updateThemeId,
    holidayAnimationSettings,
    activeHolidayCelebration,
    updateHolidayAnimationSettings,
    customMapDestinations,
    bookingSettings,
    updateBookingSettings,
    discountVouchers,
    addDiscountVoucher,
    toggleDiscountVoucher,
    deleteDiscountVoucher,
    tiktokLiveSettings,
    updateTiktokLiveSettings,
    getAdminAuthHeaders,
    getAccountAuthHeaders,
    isAdminAuthed,
    isEligibleForAgenda,
    executeBalqisAction,
    showToast,
  } = useAtelier();

  const isOwnerSession = activeAdminSession?.accountType !== 'staff';
  const sessionDisplayName = activeAdminSession?.displayName || adminProfile.displayName;
  const sessionRoleLabel = activeAdminSession?.role || adminProfile.role;
  const sessionEmailLabel = activeAdminSession?.email || adminProfile.email;

  const [activeTab, setActiveTab] = useState<AdminTab>(params.adminTab || 'orders');
  const mobileTabButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (params.adminTab) {
      setActiveTab(params.adminTab);
    }
  }, [params.adminTab]);

  useEffect(() => {
    return subscribeBalqisUiAction((evt) => {
      if (evt.type !== 'admin-control') return;
      if (
        activeAdminSession?.accountType === 'staff' &&
        evt.tab !== 'calendar' &&
        !activeAdminSession.allowedTabs.includes(evt.tab)
      ) {
        showToast('Akses tab ini dibatasi sesuai job desk akun staf Anda');
        return;
      }
      setActiveTab(evt.tab);
    });
  }, [activeAdminSession, showToast]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [qrPreselectProdId, setQrPreselectProdId] = useState<number | null>(null);
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('Semua');
  const [expandedOrderMapId, setExpandedOrderMapId] = useState<string | null>(null);
  const [notifFilter, setNotifFilter] = useState<NotifFilter>('all');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [confirmResetDemo, setConfirmResetDemo] = useState(false);

  // Analytics, Visitor Monitoring & Activity Log UI state
  const [autoRefreshAnalytics, setAutoRefreshAnalytics] = useState(true);
  const [logCategoryFilter, setLogCategoryFilter] = useState<LogFilterCategory>('all');
  const [logSearchQuery, setLogSearchQuery] = useState('');
  const [selectedChartIdx, setSelectedChartIdx] = useState<number | null>(null);
  const [confirmClearAnalytics, setConfirmClearAnalytics] = useState<'logs' | 'visitors' | null>(null);

  // Staff / Marketing & Job Desk Management state (Owner-only)
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [showStaffPass, setShowStaffPass] = useState(false);
  const [staffJobDeskKey, setStaffJobDeskKey] =
    useState<Exclude<AdminJobDeskKey, 'owner'>>('marketing');
  const [staffJobDeskTitle, setStaffJobDeskTitle] = useState('Tim Marketing & Promosi');
  const [staffJobDeskSummary, setStaffJobDeskSummary] = useState(
    'Mengelola etalase produk, preloved, kampanye My Diary, video My Channel, serta My AI Stylist.'
  );
  const [staffAllowedTabs, setStaffAllowedTabs] = useState<Exclude<AdminTab, 'team'>[]>([
    'notifications',
    'products',
    'preloved',
    'diary',
    'movies',
    'ai',
    'profile',
  ]);
  const [staffActive, setStaffActive] = useState(true);
  const [staffAssignedBranchId, setStaffAssignedBranchId] = useState('');
  const [staffSubmitting, setStaffSubmitting] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [staffSuccess, setStaffSuccess] = useState<string | null>(null);

  // Branch & per-branch stock management UI state
  const [productSubView, setProductSubView] = useState<'products' | 'branches'>('products');
  const [stockBranchFilter, setStockBranchFilter] = useState<string>('all');
  const [newProdBranchStocks, setNewProdBranchStocks] = useState<Record<string, string>>({});
  const [editProdBranchStocks, setEditProdBranchStocks] = useState<Record<string, string>>({});

  // Inline edit product state
  const [editingProdId, setEditingProdId] = useState<number | null>(null);
  const [editProdName, setEditProdName] = useState('');
  const [editProdCat, setEditProdCat] = useState('Aksesoris Lainnya');
  const [editProdSub, setEditProdSub] = useState('Semua');
  const [editProdSku, setEditProdSku] = useState('');
  const [editProdPrice, setEditProdPrice] = useState('');
  const [editProdStock, setEditProdStock] = useState('');
  const [editProdVariants, setEditProdVariants] = useState('Signature, Champagne');
  const [editProdMaterial, setEditProdMaterial] = useState('');
  const [editProdDimensions, setEditProdDimensions] = useState('');
  const [editProdCareNote, setEditProdCareNote] = useState('');
  const [editProdEdition, setEditProdEdition] = useState('');
  const [editProdDesc, setEditProdDesc] = useState('');
  const [editProdImg, setEditProdImg] = useState<string | undefined>(undefined);
  const [editProdImages, setEditProdImages] = useState<string[]>([]);
  const [editProdActiveImgIdx, setEditProdActiveImgIdx] = useState(0);
  const [editProdImgLabel, setEditProdImgLabel] = useState('Tambah Foto');
  const [editProdScale, setEditProdScale] = useState<DiaryPhotoScaleMode>('scale-fit');
  const [shareProductTarget, setShareProductTarget] = useState<Product | null>(null);
  const [adminPhotoPreview, setAdminPhotoPreview] = useState<{
    images: string[];
    initialIndex: number;
    title: string;
  } | null>(null);

  // Inline edit preloved state
  const [editingPreId, setEditingPreId] = useState<number | null>(null);
  const [editPreName, setEditPreName] = useState('');
  const [editPreCat, setEditPreCat] = useState<PrelovedItem['cat']>('Tas');
  const [editPreCond, setEditPreCond] = useState('Like New 98%');
  const [editPrePrice, setEditPrePrice] = useState('');
  const [editPreImg, setEditPreImg] = useState<string | undefined>(undefined);
  const [editPreImgLabel, setEditPreImgLabel] = useState('Ganti Foto');
  const [editPreScale, setEditPreScale] = useState<DiaryPhotoScaleMode>('scale-fit');

  // Product form state
  const [newProdName, setNewProdName] = useState('');
  const [newProdCat, setNewProdCat] = useState('Aksesoris Lainnya');
  const [newProdSub, setNewProdSub] = useState('Semua');
  const [newProdSku, setNewProdSku] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdStock, setNewProdStock] = useState('');
  const [newProdAvail, setNewProdAvail] = useState<ProductAvailability>('ready');
  const [newProdVariants, setNewProdVariants] = useState('Signature, Champagne');
  const [newProdMaterial, setNewProdMaterial] = useState('');
  const [newProdDimensions, setNewProdDimensions] = useState('');
  const [newProdCareNote, setNewProdCareNote] = useState('');
  const [newProdEdition, setNewProdEdition] = useState('');
  const [newProdDesc, setNewProdDesc] = useState('');
  const [newProdShowcase, setNewProdShowcase] = useState(false);
  const [newProdImg, setNewProdImg] = useState<string | undefined>(undefined);
  const [newProdImages, setNewProdImages] = useState<string[]>([]);
  const [newProdActiveImgIdx, setNewProdActiveImgIdx] = useState(0);
  const [newProdImgLabel, setNewProdImgLabel] = useState('Upload Foto (Maks. 3)');

  // Comment moderation state
  const [confirmDeleteCommentKey, setConfirmDeleteCommentKey] = useState<string | null>(null);
  const [deletingCommentKey, setDeletingCommentKey] = useState<string | null>(null);

  // Preloved form state
  const [newPreName, setNewPreName] = useState('');
  const [newPreCat, setNewPreCat] = useState<PrelovedItem['cat']>('Tas');
  const [newPreCond, setNewPreCond] = useState('Like New 98%');
  const [newPrePrice, setNewPrePrice] = useState('');
  const [newPreImg, setNewPreImg] = useState<string | undefined>(undefined);
  const [newPreImgLabel, setNewPreImgLabel] = useState('Upload Foto');

  // Jastip form & interactive Leaflet map pin state + My Trip Mancanegara & Domestik Indonesia filters
  const [newPinCoords, setNewPinCoords] = useState<{ lat: number; lng: number }>({
    lat: 1.3048,
    lng: 103.8318,
  });
  const [newJastipScope, setNewJastipScope] = useState<'mancanegara' | 'domestik'>('mancanegara');
  const [newJastipCountry, setNewJastipCountry] = useState('Singapura');
  const [newJastipDomesticCity, setNewJastipDomesticCity] = useState('Jakarta');
  const [newJastipDest, setNewJastipDest] = useState('');
  const [newJastipSpot, setNewJastipSpot] = useState('');
  const [newJastipPo, setNewJastipPo] = useState('');
  const [newJastipEta, setNewJastipEta] = useState('');
  const [newJastipFee, setNewJastipFee] = useState('');
  const [customFilterCountry, setCustomFilterCountry] = useState('');
  const [customDomesticCity, setCustomDomesticCity] = useState('');
  const [adminTripCountryPreview, setAdminTripCountryPreview] = useState<string>('all');

  // My Channel (YouTube), Free TV & Live TikTok form state
  const [mediaSubTab, setMediaSubTab] = useState<'movie' | 'tv' | 'songs' | 'tiktok'>('movie');
  const [editingMovieId, setEditingMovieId] = useState<number | null>(null);
  const [newMovieTitle, setNewMovieTitle] = useState('');
  const [newMovieGenre, setNewMovieGenre] = useState<string>('Vlog Atelier');
  const [newMovieDuration, setNewMovieDuration] = useState('');
  const [newMovieStream, setNewMovieStream] = useState('');
  const [newMovieDesc, setNewMovieDesc] = useState('');
  const [newMoviePoster, setNewMoviePoster] = useState<string | undefined>(undefined);
  const [newMoviePosterLabel, setNewMoviePosterLabel] = useState('Thumbnail Otomatis / Upload');
  const [newMovieError, setNewMovieError] = useState<string | null>(null);

  const [newTvName, setNewTvName] = useState('');
  const [newTvCategory, setNewTvCategory] = useState<TvCategory>('Hiburan');
  const [newTvCountry, setNewTvCountry] = useState('Global');
  const [newTvStreamUrl, setNewTvStreamUrl] = useState('');
  const [newTvProtocol, setNewTvProtocol] = useState<StreamProtocol>('hls');

  // Private Fitting Booking Settings state
  const [bookPrivateFittingEnabled, setBookPrivateFittingEnabled] = useState(
    bookingSettings.privateFittingEnabled
  );
  const [bookCustomCakeEnabled, setBookCustomCakeEnabled] = useState(
    bookingSettings.customCakeEnabled
  );
  const [bookJastipPonyEnabled, setBookJastipPonyEnabled] = useState(
    bookingSettings.jastipPonyEnabled
  );
  const [bookDpAmount, setBookDpAmount] = useState(String(bookingSettings.dpAmount));
  const [bookLocationNote, setBookLocationNote] = useState(bookingSettings.locationNote);
  const [bookClosedMessage, setBookClosedMessage] = useState(bookingSettings.closedMessage);
  const [bookDates, setBookDates] = useState<BookingDateOption[]>(bookingSettings.availableDates);
  const [bookNewDay, setBookNewDay] = useState('');
  const [bookNewDate, setBookNewDate] = useState('');
  const [bookTimes, setBookTimes] = useState<string[]>(bookingSettings.availableTimes);
  const [bookNewTime, setBookNewTime] = useState('');
  const [bookSaved, setBookSaved] = useState(false);

  // Product Discount Voucher form state
  const [newVoucherCode, setNewVoucherCode] = useState('');
  const [newVoucherTitle, setNewVoucherTitle] = useState('');
  const [newVoucherType, setNewVoucherType] = useState<VoucherDiscountType>('percent');
  const [newVoucherValue, setNewVoucherValue] = useState('15');
  const [newVoucherMinSubtotal, setNewVoucherMinSubtotal] = useState('0');
  const [newVoucherMaxDiscount, setNewVoucherMaxDiscount] = useState('0');
  const [newVoucherExpiresAt, setNewVoucherExpiresAt] = useState('');
  const [newVoucherDesc, setNewVoucherDesc] = useState('');
  const [voucherError, setVoucherError] = useState<string | null>(null);

  // TikTok Live Streaming & Schedule state
  const [ttHandle, setTtHandle] = useState(tiktokLiveSettings.channelHandle);
  const [ttDisplayName, setTtDisplayName] = useState(tiktokLiveSettings.channelDisplayName);
  const [ttLiveUrl, setTtLiveUrl] = useState(tiktokLiveSettings.liveUrl);
  const [ttEmbedUrl, setTtEmbedUrl] = useState(tiktokLiveSettings.embedUrl || '');
  const [ttStreamUrl, setTtStreamUrl] = useState(
    tiktokLiveSettings.streamUrl || tiktokLiveSettings.embedUrl || ''
  );
  const [ttAutoDetectLive, setTtAutoDetectLive] = useState(
    tiktokLiveSettings.autoDetectLive !== false
  );
  const [ttLastSyncedAt, setTtLastSyncedAt] = useState(tiktokLiveSettings.lastSyncedAt || '');
  const [ttTitle, setTtTitle] = useState(tiktokLiveSettings.streamTitle);
  const [ttDesc, setTtDesc] = useState(tiktokLiveSettings.streamDescription);
  const [ttIsLiveNow, setTtIsLiveNow] = useState(tiktokLiveSettings.isLiveNow);
  const [ttViewerLabel, setTtViewerLabel] = useState(tiktokLiveSettings.viewerCountLabel || '');
  const [ttAnnouncement, setTtAnnouncement] = useState(tiktokLiveSettings.announcement || '');
  const [ttSaved, setTtSaved] = useState(false);
  const [ttCheckingLive, setTtCheckingLive] = useState(false);
  const [ttCheckResult, setTtCheckResult] = useState<{
    status: string;
    isLive: boolean;
    message: string;
    nickname?: string | null;
    title?: string | null;
    viewerCount?: number | null;
    hlsPullUrl?: string | null;
    flvPullUrl?: string | null;
    roomId?: string | null;
  } | null>(null);
  const [ttSchedTitle, setTtSchedTitle] = useState('');
  const [ttSchedDayDate, setTtSchedDayDate] = useState('');
  const [ttSchedTime, setTtSchedTime] = useState('');
  const [ttSchedHost, setTtSchedHost] = useState('Bunawan & Tim Stylist');
  const [ttSchedTopic, setTtSchedTopic] = useState('');
  const [ttSchedTag, setTtSchedTag] = useState('');
  const [ttSchedError, setTtSchedError] = useState<string | null>(null);

  // Payment settings form state
  const [bankName, setBankName] = useState(paymentSettings.bankName);
  const [rekNo, setRekNo] = useState(paymentSettings.rekNo);
  const [rekHolder, setRekHolder] = useState(paymentSettings.rekHolder);
  const [qrisFilename, setQrisFilename] = useState(paymentSettings.qrisFilename);
  const [qrisImageUrl, setQrisImageUrl] = useState<string | undefined>(paymentSettings.qrisImageUrl);
  const [paySaved, setPaySaved] = useState(false);
  const [qrisPreviewOpen, setQrisPreviewOpen] = useState(false);
  const [diaryPhotoBroken, setDiaryPhotoBroken] = useState(false);
  const [themePreviewId, setThemePreviewId] = useState<WebappThemeId>(themeId);
  const [themePreviewSource, setThemePreviewSource] = useState<'base' | 'holiday'>(() =>
    activeHolidayCelebration && holidayAnimationSettings.syncWebappTheme ? 'holiday' : 'base'
  );
  const [themePreviewSurface, setThemePreviewSurface] = useState<'home' | 'catalog'>('home');
  const [themePreviewViewport, setThemePreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const themePreviewFrameRef = useRef<HTMLDivElement | null>(null);
  const [holEnabled, setHolEnabled] = useState(holidayAnimationSettings.enabled);
  const [holMode, setHolMode] = useState<HolidayAnimationMode>(holidayAnimationSettings.mode);
  const [holManualThemeId, setHolManualThemeId] = useState<HolidayAnimationThemeId>(
    holidayAnimationSettings.manualThemeId
  );
  const [holPreviewThemeId, setHolPreviewThemeId] = useState<HolidayAnimationThemeId>(
    activeHolidayCelebration?.themeId || holidayAnimationSettings.manualThemeId
  );
  const [holIncludeObservances, setHolIncludeObservances] = useState(
    holidayAnimationSettings.includeObservances
  );
  const [holShowGreeting, setHolShowGreeting] = useState(
    holidayAnimationSettings.showGreetingBanner
  );
  const [holSyncBackground, setHolSyncBackground] = useState(
    holidayAnimationSettings.syncBackground
  );
  const [holSyncWebappTheme, setHolSyncWebappTheme] = useState(
    holidayAnimationSettings.syncWebappTheme
  );
  const [holSimDateKey, setHolSimDateKey] = useState(() => getWibTodayKey());
  const [holIntensity, setHolIntensity] = useState<HolidayAnimationIntensity>(
    holidayAnimationSettings.intensity
  );
  const [holSaved, setHolSaved] = useState(false);

  // Open-source Map API form state
  const [mapProvider, setMapProvider] = useState<MapProviderPreset>(mapSettings.provider);
  const [mapTileUrl, setMapTileUrl] = useState(mapSettings.tileUrl);
  const [mapApiKey, setMapApiKey] = useState(mapSettings.apiKey);
  const [mapAttribution, setMapAttribution] = useState(mapSettings.attribution);
  const [mapZoom, setMapZoom] = useState(String(mapSettings.defaultZoom));
  const [mapShowZoom, setMapShowZoom] = useState(mapSettings.showZoomControl);
  const [mapAllowSwitch, setMapAllowSwitch] = useState(mapSettings.allowLayerSwitch);

  // WebSocket form state
  const [wsEnabled, setWsEnabled] = useState(wsSettings.enabled);
  const [wsUrl, setWsUrl] = useState(wsSettings.url);
  const [wsChannel, setWsChannel] = useState(wsSettings.channel);
  const [wsAuthToken, setWsAuthToken] = useState(wsSettings.authToken);
  const [wsAutoReconnect, setWsAutoReconnect] = useState(wsSettings.autoReconnect);

  // Movie & TV Streaming API form state
  const [streamProvider, setStreamProvider] = useState<StreamingProviderPreset>(
    movieApiSettings.provider
  );
  const [enableMovies, setEnableMovies] = useState(movieApiSettings.enableMovies);
  const [enableLiveTv, setEnableLiveTv] = useState(movieApiSettings.enableLiveTv);
  const [enableStreamRelay, setEnableStreamRelay] = useState(
    Boolean(movieApiSettings.enableStreamRelay)
  );
  const [movieBaseUrl, setMovieBaseUrl] = useState(movieApiSettings.baseUrl);
  const [tvPlaylistUrl, setTvPlaylistUrl] = useState(movieApiSettings.tvPlaylistUrl);
  const [movieApiKey, setMovieApiKey] = useState(movieApiSettings.apiKey);
  const [movieProtocol, setMovieProtocol] = useState<StreamProtocol>(movieApiSettings.protocol);
  const [movieQuality, setMovieQuality] = useState<MovieApiSettings['defaultQuality']>(
    movieApiSettings.defaultQuality
  );
  const [movieAutoPlay, setMovieAutoPlay] = useState(movieApiSettings.autoPlay);
  const [movieAutoPlayNext, setMovieAutoPlayNext] = useState(movieApiSettings.autoPlayNext !== false);
  const [importingM3u, setImportingM3u] = useState(false);
  const [m3uUploadFeedback, setM3uUploadFeedback] = useState<string | null>(null);
  const [mapSaved, setMapSaved] = useState(false);
  const [wsSaved, setWsSaved] = useState(false);
  const [streamSaved, setStreamSaved] = useState(false);

  // Admin Profile & Password form state
  const [profileName, setProfileName] = useState(adminProfile.displayName);
  const [profileEmail, setProfileEmail] = useState(adminProfile.email);
  const [profileRole, setProfileRole] = useState(adminProfile.role);
  const [profileAvatar, setProfileAvatar] = useState(adminProfile.avatarUrl);
  const [profileAvatarName, setProfileAvatarName] = useState('Foto Profil Aktif');
  const [profileSaved, setProfileSaved] = useState(false);

  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showCurPass, setShowCurPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfPass, setShowConfPass] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);
  const [passSuccess, setPassSuccess] = useState<string | null>(null);
  const [savingPass, setSavingPass] = useState(false);

  // My AI Assistant form state
  const [aiEnabled, setAiEnabled] = useState(aiSettings.enabled);
  const [aiName, setAiName] = useState(aiSettings.assistantName);
  const [aiTagline, setAiTagline] = useState(aiSettings.tagline);
  const [aiModel, setAiModel] = useState<AiAssistantModel>(aiSettings.model);
  const [aiThinking, setAiThinking] = useState<AiAssistantThinking>(aiSettings.thinkingLevel);
  const [aiTone, setAiTone] = useState<AiAssistantTone>(aiSettings.personaTone);
  const [aiVoiceName, setAiVoiceName] = useState<AiAssistantVoiceName>(
    aiSettings.voiceName || 'Zephyr'
  );
  const [aiWelcome, setAiWelcome] = useState(aiSettings.welcomeMessage);
  const [aiSystemPrompt, setAiSystemPrompt] = useState(aiSettings.systemPrompt);
  const [aiIncludeCatalog, setAiIncludeCatalog] = useState(aiSettings.includeCatalogContext);
  const [aiQuickPromptsText, setAiQuickPromptsText] = useState(
    aiSettings.quickPrompts.join('\n')
  );
  const [aiSaved, setAiSaved] = useState(false);
  const [aiTestInput, setAiTestInput] = useState('Rekomendasikan tas dan gaun untuk pesta malam');
  const [aiTestReply, setAiTestReply] = useState<string | null>(null);
  const [aiTestMeta, setAiTestMeta] = useState<string | null>(null);
  const [aiTestSources, setAiTestSources] = useState<AiChatSource[]>([]);
  const [aiTestError, setAiTestError] = useState<string | null>(null);
  const [aiTesting, setAiTesting] = useState(false);
  const [aiEngineStatus, setAiEngineStatus] = useState<{
    checked: boolean;
    loading: boolean;
    grokConfigured: boolean;
    geminiConfigured: boolean;
    openrouterConfigured: boolean;
    groqConfigured: boolean;
  }>({
    checked: false,
    loading: false,
    grokConfigured: false,
    geminiConfigured: false,
    openrouterConfigured: false,
    groqConfigured: false,
  });

  // APK & iOS Download + Client App Requests form state
  const [apkAppName, setApkAppName] = useState(apkSettings.appName);
  const [apkVersion, setApkVersion] = useState(apkSettings.version);
  const [apkFileSize, setApkFileSize] = useState(apkSettings.fileSize);
  const [apkUrl, setApkUrl] = useState(apkSettings.apkUrl);
  const [apkIosUrl, setApkIosUrl] = useState(apkSettings.iosUrl || '');
  const [apkReleaseNotes, setApkReleaseNotes] = useState(apkSettings.releaseNotes);
  const [apkBrandPriceLabel, setApkBrandPriceLabel] = useState(apkSettings.brandPriceLabel);
  const [apkUrlError, setApkUrlError] = useState<string | null>(null);
  const [iosUrlError, setIosUrlError] = useState<string | null>(null);
  const [apkSaved, setApkSaved] = useState(false);
  const [apkUploading, setApkUploading] = useState(false);
  const [apkUploadError, setApkUploadError] = useState<string | null>(null);
  const [serverApkFiles, setServerApkFiles] = useState<
    Array<{ fileName: string; url: string; sizeBytes: number; updatedAt?: string }>
  >([]);
  const [serverIosFiles, setServerIosFiles] = useState<
    Array<{ fileName: string; url: string; sizeBytes: number; updatedAt?: string }>
  >([]);
  const [appReqFilter, setAppReqFilter] = useState<'Semua' | AppRequestStatus>('Semua');

  // My Diary form & settings state
  const [editingDiaryId, setEditingDiaryId] = useState<string | null>(null);
  const [diaryTitle, setDiaryTitle] = useState('');
  const [diaryCaption, setDiaryCaption] = useState('');
  const [diaryMediaType, setDiaryMediaType] = useState<DiaryMediaType>('photo');
  const [diaryMediaUrl, setDiaryMediaUrl] = useState('');
  const [diaryPhotoOriginalUrl, setDiaryPhotoOriginalUrl] = useState('');
  const [diaryMediaLabel, setDiaryMediaLabel] = useState('Belum ada file');
  const [diaryFilterId, setDiaryFilterId] = useState<DiaryFilterId>('warm-golden');
  const [diaryRotation, setDiaryRotation] = useState<DiaryPhotoRotation>(0);
  const [diaryAngleDisplay, setDiaryAngleDisplay] = useState<DiaryPhotoRotation>(0);
  const [diaryPostScaleMode, setDiaryPostScaleMode] = useState<'inherit' | DiaryPhotoScaleMode>(
    'inherit'
  );
  const [diaryPhotoOffsetX, setDiaryPhotoOffsetX] = useState<number>(50);
  const [diaryPhotoOffsetY, setDiaryPhotoOffsetY] = useState<number>(50);
  const [diaryPhotoZoom, setDiaryPhotoZoom] = useState<number>(100);
  const diaryPanDragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
    rectW: number;
    rectH: number;
  } | null>(null);
  const [diaryRotating, setDiaryRotating] = useState(false);
  const [newProdPreviewScale, setNewProdPreviewScale] = useState<DiaryPhotoScaleMode>('scale-fit');
  const [newPrePreviewScale, setNewPrePreviewScale] = useState<DiaryPhotoScaleMode>('scale-fit');
  const [diaryMusicTrackId, setDiaryMusicTrackId] =
    useState<DiaryMusicTrackId>('morning-atelier');
  const [diaryCustomMusicUrl, setDiaryCustomMusicUrl] = useState('');
  const [diaryCustomMusicLabel, setDiaryCustomMusicLabel] = useState('Belum ada file audio');
  const [diaryMood, setDiaryMood] = useState('');
  const [diaryLocation, setDiaryLocation] = useState('');
  const [diaryPublished, setDiaryPublished] = useState(true);
  const [diaryError, setDiaryError] = useState<string | null>(null);
  const [diaryHeaderTitle, setDiaryHeaderTitle] = useState(diarySettings.headerTitle);
  const [diaryHeaderSubtitle, setDiaryHeaderSubtitle] = useState(diarySettings.headerSubtitle);
  const [diaryDefaultMusic, setDiaryDefaultMusic] = useState<DiaryMusicTrackId>(
    diarySettings.defaultMusicTrackId
  );
  const [diaryDefaultCustomMusicUrl, setDiaryDefaultCustomMusicUrl] = useState(
    diarySettings.defaultCustomMusicUrl || ''
  );
  const [diaryDefaultCustomMusicLabel, setDiaryDefaultCustomMusicLabel] = useState(
    diarySettings.defaultCustomMusicLabel ||
      (diarySettings.defaultCustomMusicUrl ? 'File audio default tersimpan' : 'Belum ada file audio')
  );
  const [diaryAudioUploading, setDiaryAudioUploading] = useState(false);
  const [diarySettingsAudioUploading, setDiarySettingsAudioUploading] = useState(false);
  const [diarySettingsError, setDiarySettingsError] = useState<string | null>(null);
  const [diaryScaleMobile, setDiaryScaleMobile] = useState<DiaryPhotoScaleMode>(
    diarySettings.photoScaleMobile || 'full-frame'
  );
  const [diaryScaleTablet, setDiaryScaleTablet] = useState<DiaryPhotoScaleMode>(
    diarySettings.photoScaleTablet || 'full-frame'
  );
  const [diaryScaleDesktop, setDiaryScaleDesktop] = useState<DiaryPhotoScaleMode>(
    diarySettings.photoScaleDesktop || 'full-frame'
  );
  const [diaryPreviewViewport, setDiaryPreviewViewport] = useState<'mobile' | 'tablet' | 'desktop'>(
    'desktop'
  );
  const [diarySettingsSaved, setDiarySettingsSaved] = useState(false);
  const [diaryAudioState, setDiaryAudioState] = useState<DiaryAudioState>(() =>
    diaryAudioEngine.getState()
  );

  useEffect(() => {
    setDiaryHeaderTitle(diarySettings.headerTitle);
    setDiaryHeaderSubtitle(diarySettings.headerSubtitle);
    setDiaryDefaultMusic(diarySettings.defaultMusicTrackId);
    setDiaryDefaultCustomMusicUrl(diarySettings.defaultCustomMusicUrl || '');
    setDiaryDefaultCustomMusicLabel(
      diarySettings.defaultCustomMusicLabel ||
        (diarySettings.defaultCustomMusicUrl ? 'File audio default tersimpan' : 'Belum ada file audio')
    );
    setDiaryScaleMobile(diarySettings.photoScaleMobile || 'full-frame');
    setDiaryScaleTablet(diarySettings.photoScaleTablet || 'full-frame');
    setDiaryScaleDesktop(diarySettings.photoScaleDesktop || 'full-frame');
  }, [diarySettings]);

  useEffect(() => {
    const unsub = diaryAudioEngine.subscribe(setDiaryAudioState);
    return () => {
      unsub();
      diaryAudioEngine.stop();
    };
  }, []);

  useEffect(() => {
    if (activeTab !== 'diary') {
      diaryAudioEngine.stop();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'analytics') return;
    void refreshAnalytics();
    if (!autoRefreshAnalytics) return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void refreshAnalytics();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [activeTab, autoRefreshAnalytics]);

  // Kalender & Agenda Admin state
  const [editingCalId, setEditingCalId] = useState<string | null>(null);
  const [calTitle, setCalTitle] = useState('');
  const [calCategory, setCalCategory] = useState<CalendarEventCategory>('open-po');
  const [calStartDate, setCalStartDate] = useState('2026-12-15');
  const [calEndDate, setCalEndDate] = useState('');
  const [calTimeLabel, setCalTimeLabel] = useState('');
  const [calLocation, setCalLocation] = useState('');
  const [calDescription, setCalDescription] = useState('');
  const [calHighlightBadge, setCalHighlightBadge] = useState('');
  const [calActionTarget, setCalActionTarget] = useState<CalendarActionTarget>('etalase');
  const [calFeatured, setCalFeatured] = useState(true);
  const [calPublished, setCalPublished] = useState(true);
  const [calError, setCalError] = useState<string | null>(null);
  const [calFilterCat, setCalFilterCat] = useState<'all' | CalendarEventCategory>('all');
  const [calHeaderTitle, setCalHeaderTitle] = useState(calendarSettings.headerTitle);
  const [calHeaderSubtitle, setCalHeaderSubtitle] = useState(calendarSettings.headerSubtitle);
  const [calShowHolidays, setCalShowHolidays] = useState(calendarSettings.showNationalHolidays);
  const [calShowObservances, setCalShowObservances] = useState(calendarSettings.showObservances);
  const [calSettingsSaved, setCalSettingsSaved] = useState(false);

  useEffect(() => {
    setCalHeaderTitle(calendarSettings.headerTitle);
    setCalHeaderSubtitle(calendarSettings.headerSubtitle);
    setCalShowHolidays(calendarSettings.showNationalHolidays);
    setCalShowObservances(calendarSettings.showObservances);
  }, [calendarSettings]);

  useEffect(() => {
    setBankName(paymentSettings.bankName);
    setRekNo(paymentSettings.rekNo);
    setRekHolder(paymentSettings.rekHolder);
    setQrisFilename(paymentSettings.qrisFilename);
    setQrisImageUrl(paymentSettings.qrisImageUrl);
  }, [paymentSettings]);

  useEffect(() => {
    setThemePreviewId(themeId);
  }, [themeId]);

  useEffect(() => {
    setHolEnabled(holidayAnimationSettings.enabled);
    setHolMode(holidayAnimationSettings.mode);
    setHolManualThemeId(holidayAnimationSettings.manualThemeId);
    setHolPreviewThemeId(activeHolidayCelebration?.themeId || holidayAnimationSettings.manualThemeId);
    setHolIncludeObservances(holidayAnimationSettings.includeObservances);
    setHolShowGreeting(holidayAnimationSettings.showGreetingBanner);
    setHolSyncBackground(holidayAnimationSettings.syncBackground);
    setHolSyncWebappTheme(holidayAnimationSettings.syncWebappTheme);
    setHolIntensity(holidayAnimationSettings.intensity);
    setThemePreviewSource(
      activeHolidayCelebration && holidayAnimationSettings.syncWebappTheme ? 'holiday' : 'base'
    );
  }, [holidayAnimationSettings, activeHolidayCelebration?.themeId]);

  useEffect(() => {
    setMapProvider(mapSettings.provider);
    setMapTileUrl(mapSettings.tileUrl);
    setMapApiKey(mapSettings.apiKey);
    setMapAttribution(mapSettings.attribution);
    setMapZoom(String(mapSettings.defaultZoom));
    setMapShowZoom(mapSettings.showZoomControl);
    setMapAllowSwitch(mapSettings.allowLayerSwitch);
  }, [mapSettings]);

  useEffect(() => {
    setWsEnabled(wsSettings.enabled);
    setWsUrl(wsSettings.url);
    setWsChannel(wsSettings.channel);
    setWsAuthToken(wsSettings.authToken);
    setWsAutoReconnect(wsSettings.autoReconnect);
  }, [wsSettings]);

  useEffect(() => {
    setStreamProvider(movieApiSettings.provider);
    setEnableMovies(movieApiSettings.enableMovies);
    setEnableLiveTv(movieApiSettings.enableLiveTv);
    setEnableStreamRelay(Boolean(movieApiSettings.enableStreamRelay));
    setMovieBaseUrl(movieApiSettings.baseUrl);
    setTvPlaylistUrl(movieApiSettings.tvPlaylistUrl);
    setMovieApiKey(movieApiSettings.apiKey);
    setMovieProtocol(movieApiSettings.protocol);
    setMovieQuality(movieApiSettings.defaultQuality);
    setMovieAutoPlay(movieApiSettings.autoPlay);
    setMovieAutoPlayNext(movieApiSettings.autoPlayNext !== false);
  }, [movieApiSettings]);

  useEffect(() => {
    setBookPrivateFittingEnabled(bookingSettings.privateFittingEnabled);
    setBookCustomCakeEnabled(bookingSettings.customCakeEnabled);
    setBookJastipPonyEnabled(bookingSettings.jastipPonyEnabled);
    setBookDpAmount(String(bookingSettings.dpAmount));
    setBookLocationNote(bookingSettings.locationNote);
    setBookClosedMessage(bookingSettings.closedMessage);
    setBookDates(bookingSettings.availableDates);
    setBookTimes(bookingSettings.availableTimes);
  }, [bookingSettings]);

  useEffect(() => {
    setTtHandle(tiktokLiveSettings.channelHandle);
    setTtDisplayName(tiktokLiveSettings.channelDisplayName);
    setTtLiveUrl(tiktokLiveSettings.liveUrl);
    setTtEmbedUrl(tiktokLiveSettings.embedUrl || '');
    setTtStreamUrl(tiktokLiveSettings.streamUrl || tiktokLiveSettings.embedUrl || '');
    setTtAutoDetectLive(tiktokLiveSettings.autoDetectLive !== false);
    setTtLastSyncedAt(tiktokLiveSettings.lastSyncedAt || '');
    setTtTitle(tiktokLiveSettings.streamTitle);
    setTtDesc(tiktokLiveSettings.streamDescription);
    setTtIsLiveNow(tiktokLiveSettings.isLiveNow);
    setTtViewerLabel(tiktokLiveSettings.viewerCountLabel || '');
    setTtAnnouncement(tiktokLiveSettings.announcement || '');
  }, [tiktokLiveSettings]);

  const handleDetectTikTokAccountLive = async () => {
    const cleanHandle = normalizeTikTokHandle(ttHandle);
    const resolvedLiveWebUrl = toTikTokLiveWebUrl(cleanHandle);
    setTtHandle(cleanHandle);
    setTtLiveUrl(resolvedLiveWebUrl);
    setTtCheckingLive(true);
    setTtCheckResult(null);
    try {
      const resp = await fetch(
        `/api/tiktok/live-status?handle=${encodeURIComponent(cleanHandle)}&refresh=1`
      );
      const data = (await resp.json()) as {
        status?: string;
        isLive?: boolean;
        message?: string;
        nickname?: string | null;
        title?: string | null;
        viewerCount?: number | null;
        hlsPullUrl?: string | null;
        flvPullUrl?: string | null;
        roomId?: string | null;
      };
      setTtCheckResult({
        status: data.status || 'offline',
        isLive: Boolean(data.isLive),
        message: data.message || 'Pemeriksaan selesai.',
        nickname: data.nickname || null,
        title: data.title || null,
        viewerCount: typeof data.viewerCount === 'number' ? data.viewerCount : null,
        hlsPullUrl: data.hlsPullUrl || null,
        flvPullUrl: data.flvPullUrl || null,
        roomId: data.roomId || null,
      });

      const nextSyncTime = new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setTtLastSyncedAt(nextSyncTime);

      const nextDisplayName =
        data.nickname &&
        (!ttDisplayName.trim() || ttDisplayName.trim() === 'Bunawan Atelier Official')
          ? data.nickname
          : ttDisplayName.trim() || 'Bunawan Atelier Official';

      const nextStreamUrl = data.hlsPullUrl ? data.hlsPullUrl : ttStreamUrl.trim();
      const nextIsLive = Boolean(data.isLive);
      const nextTitle =
        data.isLive && data.title && ttTitle.trim() === tiktokLiveSettings.streamTitle
          ? data.title
          : ttTitle.trim() || 'Live Streaming Bunawan Atelier';

      setTtDisplayName(nextDisplayName);
      if (data.hlsPullUrl) setTtStreamUrl(data.hlsPullUrl);
      if (nextIsLive) setTtIsLiveNow(true);
      if (data.title && nextTitle === data.title) setTtTitle(data.title);

      updateTiktokLiveSettings({
        ...tiktokLiveSettings,
        channelHandle: cleanHandle,
        channelDisplayName: nextDisplayName,
        liveUrl: resolvedLiveWebUrl,
        embedUrl: ttEmbedUrl.trim(),
        streamUrl: nextStreamUrl,
        autoDetectLive: ttAutoDetectLive,
        lastSyncedAt: nextSyncTime,
        streamTitle: nextTitle,
        streamDescription: ttDesc.trim(),
        isLiveNow: nextIsLive || ttIsLiveNow,
        viewerCountLabel:
          typeof data.viewerCount === 'number' && data.viewerCount > 0
            ? `${data.viewerCount.toLocaleString('id-ID')} penonton`
            : ttViewerLabel.trim() || 'TikTok Live Studio',
        announcement: ttAnnouncement.trim(),
      });

      showToast(
        data.isLive && data.hlsPullUrl
          ? `Live TikTok ${cleanHandle} terhubung & siap disiarkan`
          : `Akun ${cleanHandle} tersimpan (${data.isLive ? 'Live terdeteksi' : 'Status dicek'})`
      );
    } catch {
      setTtCheckResult({
        status: 'error',
        isLive: false,
        message: 'Gagal menghubungi server deteksi TikTok. Coba lagi atau masukkan URL stream langsung.',
      });
    } finally {
      setTtCheckingLive(false);
    }
  };

  useEffect(() => {
    setProfileName(adminProfile.displayName);
    setProfileEmail(adminProfile.email);
    setProfileRole(adminProfile.role);
    setProfileAvatar(adminProfile.avatarUrl);
  }, [adminProfile]);

  useEffect(() => {
    setAiEnabled(aiSettings.enabled);
    setAiName(aiSettings.assistantName);
    setAiTagline(aiSettings.tagline);
    setAiModel(aiSettings.model);
    setAiThinking(aiSettings.thinkingLevel);
    setAiTone(aiSettings.personaTone);
    setAiVoiceName(aiSettings.voiceName || 'Zephyr');
    setAiWelcome(aiSettings.welcomeMessage);
    setAiSystemPrompt(aiSettings.systemPrompt);
    setAiIncludeCatalog(aiSettings.includeCatalogContext);
    setAiQuickPromptsText(aiSettings.quickPrompts.join('\n'));
  }, [aiSettings]);

  const refreshAiEngineStatus = async () => {
    setAiEngineStatus((prev) => ({ ...prev, loading: true }));
    try {
      const res = await fetch('/api/ai/status');
      if (!res.ok) throw new Error('status error');
      const data = (await res.json()) as {
        grokConfigured?: boolean;
        geminiConfigured?: boolean;
        openrouterConfigured?: boolean;
        groqConfigured?: boolean;
      };
      setAiEngineStatus({
        checked: true,
        loading: false,
        grokConfigured: Boolean(data.grokConfigured),
        geminiConfigured: Boolean(data.geminiConfigured),
        openrouterConfigured: Boolean(data.openrouterConfigured),
        groqConfigured: Boolean(data.groqConfigured),
      });
    } catch {
      setAiEngineStatus((prev) => ({ ...prev, loading: false }));
    }
  };

  useEffect(() => {
    if (activeTab === 'ai') {
      void refreshAiEngineStatus();
    }
  }, [activeTab]);

  const refreshServerPackages = async () => {
    try {
      const res = await fetch('/api/apk/status');
      if (!res.ok) return;
      const data = (await res.json()) as {
        availableApkFiles?: Array<{ fileName: string; url: string; sizeBytes: number; updatedAt?: string }>;
        availableIosFiles?: Array<{ fileName: string; url: string; sizeBytes: number; updatedAt?: string }>;
      };
      setServerApkFiles(Array.isArray(data.availableApkFiles) ? data.availableApkFiles : []);
      setServerIosFiles(Array.isArray(data.availableIosFiles) ? data.availableIosFiles : []);
    } catch {
      // ignore fetch error
    }
  };

  useEffect(() => {
    setApkAppName(apkSettings.appName);
    setApkVersion(apkSettings.version);
    setApkFileSize(apkSettings.fileSize);
    setApkUrl(apkSettings.apkUrl);
    setApkIosUrl(apkSettings.iosUrl || '');
    setApkReleaseNotes(apkSettings.releaseNotes);
    setApkBrandPriceLabel(apkSettings.brandPriceLabel);
  }, [apkSettings]);

  useEffect(() => {
    if (activeTab === 'apk-apps') {
      void refreshServerPackages();
    }
  }, [activeTab]);

  const bookingCount = useMemo(
    () => orders.filter((o) => o.status === 'Booking').length,
    [orders]
  );
  const lunasCount = useMemo(
    () => orders.filter((o) => o.status === 'Lunas').length,
    [orders]
  );
  const filteredOrders = useMemo(
    () => (orderFilter === 'Semua' ? orders : orders.filter((o) => o.status === orderFilter)),
    [orders, orderFilter]
  );

  const ADMIN_CAT_LABEL_TO_ID: Record<string, CategoryId> = {
    'Aksesoris Lainnya': 'aksesori-kepala',
    Pakaian: 'pakaian',
    Tas: 'tas',
    Sepatu: 'sepatu',
    Kecantikan: 'kecantikan',
    'Food & Cake': 'food-cake',
    'Jastip Pony': 'jastip-pony',
  };

  const getSubOptions = (catLabel: string): string[] => {
    const cid = ADMIN_CAT_LABEL_TO_ID[catLabel] || 'aksesori-kepala';
    return CATEGORY_META[cid]?.subs || ['Semua'];
  };

  const parseVariantsInput = (raw: string): string[] => {
    const list = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return list.length > 0 ? list : ['Signature', 'Champagne'];
  };

  const appendProductImagesFromFiles = (
    files: FileList | null,
    current: string[],
    onUpdate: (next: string[], focusIdx: number) => void
  ) => {
    if (!files || files.length === 0) return;
    const remaining = MAX_PRODUCT_IMAGES - current.length;
    if (remaining <= 0) return;
    const picked = Array.from(files).slice(0, remaining);
    let nextList = [...current];
    let doneCount = 0;
    picked.forEach((file) => {
      readImageFile(file, (url) => {
        doneCount += 1;
        if (!nextList.includes(url) && nextList.length < MAX_PRODUCT_IMAGES) {
          nextList = [...nextList, url];
        }
        if (doneCount === picked.length) {
          onUpdate(nextList, Math.max(0, nextList.length - 1));
        }
      });
    });
  };

  const handleAddProduct = () => {
    const hasBranchInput = branches.some((b) => (newProdBranchStocks[b.id] || '').trim() !== '');
    const parsedBranchStocks: Record<string, number> | undefined = hasBranchInput
      ? Object.fromEntries(
          branches.map((b) => [b.id, Math.max(0, Math.floor(Number(newProdBranchStocks[b.id]) || 0))])
        )
      : undefined;
    const totalFromBranches = parsedBranchStocks
      ? sumBranchStocks(parsedBranchStocks, branches, Number(newProdStock) || 0)
      : Number(newProdStock) || 10;

    const finalNewImages =
      newProdImages.length > 0
        ? newProdImages.slice(0, MAX_PRODUCT_IMAGES)
        : newProdImg
          ? [newProdImg]
          : undefined;

    addProduct({
      name: newProdName.trim() || 'Produk Baru Bunawan',
      catLabel: newProdCat,
      sub: newProdSub || 'Semua',
      sku: newProdSku.trim() || undefined,
      price: Number(newProdPrice) || 299000,
      stock: totalFromBranches,
      branchStocks: parsedBranchStocks,
      availability: newProdAvail,
      desc: newProdDesc.trim() || undefined,
      variants: parseVariantsInput(newProdVariants),
      material: newProdMaterial.trim() || undefined,
      dimensions: newProdDimensions.trim() || undefined,
      careNote: newProdCareNote.trim() || undefined,
      editionLabel: newProdEdition.trim() || undefined,
      showcase: newProdShowcase,
      img: finalNewImages?.[0],
      images: finalNewImages,
      photoScaleMode: newProdPreviewScale,
    });
    setNewProdName('');
    setNewProdSub('Semua');
    setNewProdSku('');
    setNewProdPrice('');
    setNewProdStock('');
    setNewProdBranchStocks({});
    setNewProdAvail('ready');
    setNewProdVariants('Signature, Champagne');
    setNewProdMaterial('');
    setNewProdDimensions('');
    setNewProdCareNote('');
    setNewProdEdition('');
    setNewProdDesc('');
    setNewProdShowcase(false);
    setNewProdImg(undefined);
    setNewProdImages([]);
    setNewProdActiveImgIdx(0);
    setNewProdImgLabel('Upload Foto (Maks. 3)');
    setNewProdPreviewScale('scale-fit');
  };

  const handleAddPreloved = () => {
    addPreloved({
      name: newPreName.trim() || 'Barang Preloved Bunawan',
      cat: newPreCat,
      cond: newPreCond,
      price: Number(newPrePrice) || 350000,
      img: newPreImg,
      photoScaleMode: newPrePreviewScale,
    });
    setNewPreName('');
    setNewPrePrice('');
    setNewPreImg(undefined);
    setNewPreImgLabel('Upload Foto');
    setNewPrePreviewScale('scale-fit');
  };

  const handleAddTrip = () => {
    if (newJastipScope === 'domestik') {
      const resolvedCity = newJastipDomesticCity.trim() || 'Jakarta';
      const resolvedDest = newJastipDest.trim() || `Indonesia (${resolvedCity})`;
      addTrip({
        country: 'Indonesia',
        regionScope: 'domestik',
        city: resolvedCity,
        dest: resolvedDest,
        spot: newJastipSpot.trim() || `Pusat Belanja ${resolvedCity}`,
        closePo: newJastipPo.trim() || '28 Des',
        eta: newJastipEta.trim() || '03 Jan',
        fee: Number(newJastipFee) || 20000,
        lat: newPinCoords.lat,
        lng: newPinCoords.lng,
      });
    } else {
      const resolvedCountry = newJastipCountry.trim() || 'Singapura';
      const rawDest = newJastipDest.trim();
      const resolvedDest = rawDest || `${resolvedCountry} (Pusat Kota)`;
      addTrip({
        country: resolvedCountry,
        regionScope: 'mancanegara',
        dest: resolvedDest,
        spot: newJastipSpot.trim() || 'Orchard Road',
        closePo: newJastipPo.trim() || '28 Des',
        eta: newJastipEta.trim() || '03 Jan',
        fee: Number(newJastipFee) || 35000,
        lat: newPinCoords.lat,
        lng: newPinCoords.lng,
      });
    }
    setNewJastipDest('');
    setNewJastipSpot('');
    setNewJastipPo('');
    setNewJastipEta('');
    setNewJastipFee('');
  };

  const availableMancanegaraCountries = Array.from(
    new Set([
      ...MANCANEGARA_COUNTRY_OPTIONS,
      ...trips
        .filter((t) => !isDomesticIndonesianTrip(t))
        .map((t) => extractTripCountry(t)),
      ...(myTripSettings?.selectedCountries || []),
    ])
  ).filter((c) => Boolean(c) && c.toLowerCase() !== 'indonesia');

  const availableIndonesianCities = Array.from(
    new Set([
      ...INDONESIA_DOMESTIC_CITY_OPTIONS,
      ...trips.filter((t) => isDomesticIndonesianTrip(t)).map((t) => t.city),
      ...(myTripSettings?.selectedDomesticCities || []),
    ])
  ).filter(Boolean);

  const handleSetMyTripDisplayMode = (displayMode: MyTripDisplayMode) => {
    updateMyTripSettings({
      displayMode,
      selectedCountries: myTripSettings?.selectedCountries || [],
      selectedDomesticCities: myTripSettings?.selectedDomesticCities || [],
      showCountryFilterOnPublicPage: Boolean(myTripSettings?.showCountryFilterOnPublicPage),
    });
  };

  const handleToggleMyTripCountry = (country: string) => {
    const current = myTripSettings?.selectedCountries || [];
    const exists = current.some((c) => c.toLowerCase() === country.toLowerCase());
    const next = exists
      ? current.filter((c) => c.toLowerCase() !== country.toLowerCase())
      : [...current, country];
    updateMyTripSettings({
      displayMode: myTripSettings?.displayMode || 'all',
      selectedCountries: next,
      selectedDomesticCities: myTripSettings?.selectedDomesticCities || [],
      showCountryFilterOnPublicPage: Boolean(myTripSettings?.showCountryFilterOnPublicPage),
    });
  };

  const handleToggleDomesticCity = (city: string) => {
    const current = myTripSettings?.selectedDomesticCities || [];
    const exists = current.some((c) => c.toLowerCase() === city.toLowerCase());
    const next = exists
      ? current.filter((c) => c.toLowerCase() !== city.toLowerCase())
      : [...current, city];
    updateMyTripSettings({
      displayMode: myTripSettings?.displayMode || 'all',
      selectedCountries: myTripSettings?.selectedCountries || [],
      selectedDomesticCities: next,
      showCountryFilterOnPublicPage: Boolean(myTripSettings?.showCountryFilterOnPublicPage),
    });
  };

  const handleAddCustomFilterCountry = () => {
    const cleaned = customFilterCountry.trim();
    if (!cleaned || cleaned.toLowerCase() === 'indonesia') return;
    const current = myTripSettings?.selectedCountries || [];
    const exists = current.some((c) => c.toLowerCase() === cleaned.toLowerCase());
    if (!exists) {
      updateMyTripSettings({
        displayMode: myTripSettings?.displayMode || 'all',
        selectedCountries: [...current, cleaned],
        selectedDomesticCities: myTripSettings?.selectedDomesticCities || [],
        showCountryFilterOnPublicPage: Boolean(myTripSettings?.showCountryFilterOnPublicPage),
      });
    }
    setCustomFilterCountry('');
  };

  const handleAddCustomDomesticCity = () => {
    const cleaned = customDomesticCity.trim();
    if (!cleaned) return;
    const current = myTripSettings?.selectedDomesticCities || [];
    const exists = current.some((c) => c.toLowerCase() === cleaned.toLowerCase());
    if (!exists) {
      updateMyTripSettings({
        displayMode: myTripSettings?.displayMode || 'all',
        selectedCountries: myTripSettings?.selectedCountries || [],
        selectedDomesticCities: [...current, cleaned],
        showCountryFilterOnPublicPage: Boolean(myTripSettings?.showCountryFilterOnPublicPage),
      });
    }
    setCustomDomesticCity('');
  };

  const resetMovieForm = () => {
    setEditingMovieId(null);
    setNewMovieTitle('');
    setNewMovieGenre('Vlog Atelier');
    setNewMovieDuration('');
    setNewMovieStream('');
    setNewMovieDesc('');
    setNewMoviePoster(undefined);
    setNewMoviePosterLabel('Thumbnail Otomatis / Upload');
    setNewMovieError(null);
  };

  const handleSaveMovie = () => {
    const rawUrl = newMovieStream.trim();
    if (!rawUrl) {
      setNewMovieError('Masukkan link video YouTube (mis. https://www.youtube.com/watch?v=... atau https://youtu.be/...).');
      return;
    }
    const ytThumb = toYouTubeThumbnailUrl(rawUrl);
    if (!ytThumb && !isSafeHttpUrl(rawUrl)) {
      setNewMovieError('Link video tidak valid. Gunakan URL YouTube atau URL streaming HTTPS.');
      return;
    }
    setNewMovieError(null);
    const titleVal = newMovieTitle.trim() || 'Video My Channel Atelier';
    const durationVal = newMovieDuration.trim() || 'YouTube';
    const resolvedPoster = newMoviePoster || ytThumb || undefined;
    const descVal = newMovieDesc.trim() || undefined;

    if (editingMovieId !== null) {
      updateMovie(editingMovieId, {
        title: titleVal,
        genre: newMovieGenre,
        duration: durationVal,
        streamUrl: rawUrl,
        ...(resolvedPoster ? { poster: resolvedPoster } : {}),
        ...(descVal ? { desc: descVal } : {}),
      });
    } else {
      addMovie({
        title: titleVal,
        genre: newMovieGenre,
        duration: durationVal,
        streamUrl: rawUrl,
        poster: resolvedPoster,
        desc: descVal,
      });
      setMovieAutoPlay(true);
      setMovieAutoPlayNext(true);
    }
    resetMovieForm();
  };

  const startEditMovie = (m: MovieItem) => {
    setEditingMovieId(m.id);
    setNewMovieTitle(m.title);
    setNewMovieGenre(m.genre || 'Vlog Atelier');
    setNewMovieDuration(m.duration || '');
    setNewMovieStream(m.streamUrl || '');
    setNewMovieDesc(m.desc || '');
    setNewMoviePoster(m.poster);
    setNewMoviePosterLabel(m.poster ? 'Thumbnail Aktif' : 'Thumbnail Otomatis / Upload');
    setNewMovieError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddTvChannel = () => {
    addTvChannel({
      name: newTvName.trim() || 'Open TV Baru',
      category: newTvCategory,
      country: newTvCountry.trim() || 'Global',
      streamUrl: newTvStreamUrl.trim() || 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      protocol: newTvProtocol,
    });
    setNewTvName('');
    setNewTvStreamUrl('');
  };

  const handleSavePayment = () => {
    updatePaymentSettings({
      bankName: bankName.trim() || 'BCA',
      rekNo: rekNo.trim() || '5280-4419-88',
      rekHolder: rekHolder.trim() || 'Bunawan Atelier',
      qrisFilename,
      qrisImageUrl,
    });
    setPaySaved(true);
    window.setTimeout(() => setPaySaved(false), 2500);
  };

  const handleProviderChange = (preset: MapProviderPreset) => {
    setMapProvider(preset);
    if (preset !== 'custom') {
      setMapTileUrl(MAP_PROVIDER_PRESETS[preset].tileUrl);
      setMapAttribution(MAP_PROVIDER_PRESETS[preset].attribution);
    }
  };

  const handleSaveMapApi = () => {
    updateMapSettings({
      provider: mapProvider,
      tileUrl: mapTileUrl.trim() || MAP_PROVIDER_PRESETS.osm.tileUrl,
      apiKey: mapApiKey.trim(),
      attribution: mapAttribution.trim() || '© OpenStreetMap contributors',
      defaultZoom: Math.max(1, Math.min(18, Number(mapZoom) || 3)),
      showZoomControl: mapShowZoom,
      allowLayerSwitch: mapAllowSwitch,
    });
    setMapSaved(true);
    window.setTimeout(() => setMapSaved(false), 2500);
  };

  const handleSaveWs = () => {
    const next = {
      enabled: wsEnabled,
      url: wsUrl.trim(),
      channel: wsChannel.trim() || 'atelier-live-sync',
      authToken: wsAuthToken.trim(),
      autoReconnect: wsAutoReconnect,
    };
    updateWsSettings(next);
    if (wsEnabled) {
      connectWebSocket(next);
    } else {
      disconnectWebSocket();
    }
    setWsSaved(true);
    window.setTimeout(() => setWsSaved(false), 2500);
  };

  const handleStreamProviderChange = (preset: StreamingProviderPreset) => {
    setStreamProvider(preset);
    const meta = STREAMING_PROVIDER_PRESETS[preset];
    setMovieBaseUrl(meta.baseUrl);
    if (meta.tvPlaylistUrl) setTvPlaylistUrl(meta.tvPlaylistUrl);
    setMovieProtocol(meta.protocol);
  };

  const handleSaveMovieApi = () => {
    updateMovieApiSettings({
      provider: streamProvider,
      enableMovies,
      enableLiveTv,
      enableStreamRelay,
      baseUrl: movieBaseUrl.trim() || 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample',
      tvPlaylistUrl: tvPlaylistUrl.trim(),
      apiKey: movieApiKey.trim(),
      protocol: movieProtocol,
      defaultQuality: movieQuality,
      autoPlay: movieAutoPlay,
      autoPlayNext: movieAutoPlayNext,
    });
    setStreamSaved(true);
    window.setTimeout(() => setStreamSaved(false), 2500);
  };

  const handleImportM3u = async () => {
    if (!tvPlaylistUrl.trim()) return;
    setImportingM3u(true);
    setM3uUploadFeedback(null);
    const added = await importM3uPlaylist(tvPlaylistUrl);
    if (added > 0) {
      setM3uUploadFeedback(`${added} saluran IPTV otomatis ditambahkan dari URL M3U.`);
    }
    setImportingM3u(false);
  };

  const handleUploadM3uFile = async (file: File) => {
    if (file.size > 3 * 1024 * 1024) {
      setM3uUploadFeedback('Ukuran file .m3u maksimal 3 MB.');
      return;
    }
    setImportingM3u(true);
    setM3uUploadFeedback(null);
    try {
      const content = await file.text();
      const sourceLabel = file.name.replace(/\.(m3u8?|txt)$/i, '') || 'Playlist M3U';
      const added = importM3uContent(content, sourceLabel);
      if (added > 0) {
        setM3uUploadFeedback(
          `File "${file.name}" diproses: ${added} saluran IPTV otomatis ditambahkan ke Free TV Live.`
        );
      } else {
        setM3uUploadFeedback(
          `File "${file.name}" tidak memiliki saluran stream HTTP/HTTPS baru yang valid.`
        );
      }
    } catch {
      setM3uUploadFeedback(`Gagal membaca file "${file.name}". Pastikan format teks .m3u/.m3u8.`);
    } finally {
      setImportingM3u(false);
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateAdminProfile({
      displayName: profileName,
      email: profileEmail,
      role: profileRole,
      avatarUrl: profileAvatar,
    });
    setProfileSaved(true);
    window.setTimeout(() => setProfileSaved(false), 2500);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingPass) return;
    setPassError(null);
    setPassSuccess(null);
    if (!currentPass) {
      setPassError('Masukkan kata sandi saat ini terlebih dahulu.');
      return;
    }
    if (newPass.length < 6) {
      setPassError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newPass !== confirmPass) {
      setPassError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    setSavingPass(true);
    try {
      const result = await changeAdminPassword(currentPass, newPass);
      if (!result.ok) {
        setPassError(result.error || 'Gagal mengganti kata sandi.');
        return;
      }
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      setPassSuccess('Password baru berhasil disimpan. Sesi login Admin Anda tetap aktif.');
      showToast('Password baru berhasil disimpan. Anda tetap aktif login.');
    } finally {
      setSavingPass(false);
    }
  };

  const selectJobDeskPreset = (presetKey: Exclude<AdminJobDeskKey, 'owner'>) => {
    const preset = ADMIN_JOB_DESK_PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    setStaffJobDeskKey(preset.key);
    setStaffJobDeskTitle(preset.roleTitle);
    setStaffJobDeskSummary(preset.summary);
    setStaffAllowedTabs([...preset.defaultTabs]);
    if (!editingStaffId && !staffEmail.trim()) {
      const slug =
        preset.key === 'cashier'
          ? 'kasir'
          : preset.key === 'marketing'
            ? 'marketing'
            : preset.key === 'finance-orders'
              ? 'keuangan'
              : preset.key === 'catalog-curator'
                ? 'kurator'
                : preset.key === 'content-media'
                  ? 'konten'
                  : preset.key === 'jastip-ops'
                    ? 'jastip'
                    : 'staf';
      setStaffEmail(`${slug}@bunawanatelier.id`);
    }
  };

  const toggleStaffModuleTab = (tabId: Exclude<AdminTab, 'team' | 'profile'>) => {
    setStaffAllowedTabs((prev) => {
      const exists = prev.includes(tabId);
      const next = exists ? prev.filter((t) => t !== tabId) : [...prev, tabId];
      if (!next.includes('profile')) next.push('profile');
      return next;
    });
  };

  const generateRandomStaffPassword = () => {
    const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#';
    const bytes = new Uint8Array(10);
    window.crypto.getRandomValues(bytes);
    let generated = '';
    for (let i = 0; i < bytes.length; i += 1) {
      generated += charset[bytes[i] % charset.length];
    }
    setStaffPassword(generated);
    setShowStaffPass(true);
  };

  const resetStaffForm = () => {
    setEditingStaffId(null);
    setStaffName('');
    setStaffEmail('');
    setStaffPassword('');
    setShowStaffPass(false);
    setStaffActive(true);
    setStaffAssignedBranchId('');
    setStaffError(null);
    selectJobDeskPreset('cashier');
  };

  const startEditStaff = (acc: AdminStaffAccount) => {
    setEditingStaffId(acc.id);
    setStaffName(acc.displayName);
    setStaffEmail(acc.email);
    setStaffPassword('');
    setShowStaffPass(false);
    setStaffJobDeskKey(acc.jobDeskKey);
    setStaffJobDeskTitle(acc.jobDeskTitle);
    setStaffJobDeskSummary(acc.jobDeskSummary);
    setStaffAllowedTabs(acc.allowedTabs);
    setStaffAssignedBranchId(acc.assignedBranchId || '');
    setStaffActive(acc.active);
    setStaffError(null);
    setStaffSuccess(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveStaffAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (staffSubmitting) return;
    setStaffError(null);
    setStaffSuccess(null);

    if (!staffName.trim() || !staffEmail.trim()) {
      setStaffError('Nama lengkap dan email / username login wajib diisi.');
      return;
    }
    if (!editingStaffId && staffPassword.length < 6) {
      setStaffError('Kata sandi untuk akun baru minimal 6 karakter.');
      return;
    }
    if (editingStaffId && staffPassword.length > 0 && staffPassword.length < 6) {
      setStaffError('Jika mengganti kata sandi, minimal 6 karakter.');
      return;
    }

    setStaffSubmitting(true);
    try {
      const normalizedTabs: Exclude<AdminTab, 'team'>[] = Array.from(
        new Set([...staffAllowedTabs, 'profile' as const])
      );
      if (editingStaffId) {
        const res = await updateStaffAccount(editingStaffId, {
          displayName: staffName.trim(),
          email: staffEmail.trim().toLowerCase(),
          ...(staffPassword ? { password: staffPassword } : {}),
          jobDeskKey: staffJobDeskKey,
          jobDeskTitle: staffJobDeskTitle.trim() || 'Staf Atelier',
          jobDeskSummary: staffJobDeskSummary.trim(),
          allowedTabs: normalizedTabs,
          assignedBranchId: staffAssignedBranchId || null,
          active: staffActive,
        });
        if (!res.ok) {
          setStaffError(res.error || 'Gagal memperbarui akun tim.');
          return;
        }
        setStaffSuccess('Perubahan kredensial & job desk berhasil disimpan.');
        resetStaffForm();
      } else {
        const res = await createStaffAccount({
          displayName: staffName.trim(),
          email: staffEmail.trim().toLowerCase(),
          password: staffPassword,
          jobDeskKey: staffJobDeskKey,
          jobDeskTitle: staffJobDeskTitle.trim() || 'Staff Kasir & POS',
          jobDeskSummary: staffJobDeskSummary.trim(),
          allowedTabs: normalizedTabs,
          assignedBranchId: staffAssignedBranchId || undefined,
          active: staffActive,
        });
        if (!res.ok) {
          setStaffError(res.error || 'Gagal membuat akun tim baru.');
          return;
        }
        setStaffSuccess('Akun baru siap digunakan untuk login di portal admin.');
        resetStaffForm();
      }
    } finally {
      setStaffSubmitting(false);
    }
  };

  const buildAiPayload = () => ({
    enabled: aiEnabled,
    assistantName: aiName.trim() || 'Buna',
    tagline: aiTagline.trim() || 'AI Stylist Suara · Hangat, Halus & Bersahabat (Google Gemini)',
    model: aiModel,
    thinkingLevel: aiThinking,
    personaTone: aiTone,
    voiceName: aiVoiceName,
    welcomeMessage:
      aiWelcome.trim() ||
      'Hai, salam hangat dari Buna di Bunawan Atelier. Senang sekali bisa menemani kamu hari ini!',
    systemPrompt: aiSystemPrompt.trim(),
    includeCatalogContext: aiIncludeCatalog,
    showFloatingLauncher: false,
    quickPrompts: aiQuickPromptsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 8),
    agentProfiles: aiSettings.agentProfiles,
  });

  const handleActivateAiEngine = (targetModel: AiAssistantModel, label: string) => {
    setAiModel(targetModel);
    updateAiSettings({
      ...buildAiPayload(),
      model: targetModel,
    });
    setAiSaved(true);
    showToast(`Engine AI Balqis diaktifkan: ${label}`);
    window.setTimeout(() => setAiSaved(false), 2500);
  };

  const handleSaveAiSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateAiSettings(buildAiPayload());
    setAiSaved(true);
    window.setTimeout(() => setAiSaved(false), 2500);
  };

  const handleTestAiPrompt = async () => {
    const clean = aiTestInput.trim();
    if (!clean || aiTesting) return;
    setAiTesting(true);
    setAiTestError(null);
    setAiTestReply(null);
    setAiTestMeta(null);
    setAiTestSources([]);
    try {
      const cfg = buildAiPayload();
      const summary = buildAtelierCatalogSummary({
        includeCatalogContext: cfg.includeCatalogContext,
        products,
        preloved,
        trips,
        diaryPosts,
        calendarEvents,
        movies,
        tvChannels,
        customMapDestinations,
        activeTheme,
        activeHolidayCelebration,
        mapSettings,
        apkSettings,
        paymentSettings,
        mapProviderLabel: MAP_PROVIDER_PRESETS[mapSettings.provider]?.label,
        isAdminAuthed,
        orders,
        activeRoleLabel: activeAdminSession?.role,
        formatRp,
      });

      const adminChatCtrl = new AbortController();
      const adminChatTimer = window.setTimeout(() => adminChatCtrl.abort(), 15_000);
      let res: Response;
      try {
        res = await fetch('/api/ai/chat', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            ...getAccountAuthHeaders(),
          },
          signal: adminChatCtrl.signal,
          body: JSON.stringify({
            messages: [{ role: 'user', text: clean }],
            settings: {
              assistantName: cfg.assistantName,
              model: cfg.model,
              thinkingLevel: cfg.thinkingLevel,
              personaTone: cfg.personaTone,
              systemPrompt: cfg.systemPrompt,
              includeCatalogContext: cfg.includeCatalogContext,
            },
            catalogSummary: summary,
          }),
        });
      } finally {
        window.clearTimeout(adminChatTimer);
      }
      const data = (await res.json()) as {
        reply?: string;
        modelUsed?: string;
        engineProvider?: string;
        sources?: AiChatSource[];
        error?: string;
      };
      if (!res.ok || !data.reply) {
        setAiTestError(data.error || 'Gagal mendapatkan respons uji coba AI.');
        return;
      }

      const { cleanText, actions: aiActions } = extractBalqisActionsFromReply(data.reply, {
        products,
        preloved,
        movies,
        tvChannels,
      });
      const nonNavActions = aiActions.filter(
        (act) => act.type !== 'navigate' && act.type !== 'go-back'
      );
      if (nonNavActions.length > 0) {
        nonNavActions.forEach((act) => executeBalqisAction(act));
      }

      const validSources = Array.isArray(data.sources)
        ? data.sources.filter((s) => s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url))
        : [];
      setAiTestSources(validSources.slice(0, 4));
      setAiTestMeta(
        data.engineProvider || data.modelUsed
          ? `Dijawab oleh: ${data.engineProvider || 'AI Engine'}${data.modelUsed ? ` (${data.modelUsed})` : ''}`
          : null
      );
      setAiTestReply(cleanText || data.reply);
    } catch {
      setAiTestError('Tidak dapat terhubung ke endpoint server AI.');
    } finally {
      setAiTesting(false);
    }
  };

  const formatPackageBytes = (bytes: number) => {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleUploadMobilePackage = async (file: File) => {
    setApkUploadError(null);
    setApkUploading(true);
    try {
      const res = await uploadMobileInstaller(file);
      if (!res.ok || !res.url) {
        setApkUploadError(res.error || 'Gagal mengunggah file installer ke server.');
        return;
      }
      const nextSize = res.sizeBytes ? formatPackageBytes(res.sizeBytes) : apkFileSize;
      if (res.kind === 'ios') {
        setApkIosUrl(res.url);
        setIosUrlError(null);
        updateApkSettings({
          appName: apkAppName.trim() || 'Bunawan Atelier Mobile',
          version: apkVersion.trim() || 'v2.4.0',
          fileSize: apkFileSize.trim() || '24 MB',
          apkUrl: apkUrl.trim(),
          iosUrl: res.url,
          releaseNotes: apkReleaseNotes.trim(),
          brandPriceLabel: apkBrandPriceLabel.trim() || 'Mulai Rp 3.500.000',
        });
      } else {
        setApkUrl(res.url);
        setApkFileSize(nextSize);
        setApkUrlError(null);
        updateApkSettings({
          appName: apkAppName.trim() || 'Bunawan Atelier Mobile',
          version: apkVersion.trim() || 'v2.4.0',
          fileSize: nextSize,
          apkUrl: res.url,
          iosUrl: apkIosUrl.trim(),
          releaseNotes: apkReleaseNotes.trim(),
          brandPriceLabel: apkBrandPriceLabel.trim() || 'Mulai Rp 3.500.000',
        });
      }
      await refreshServerPackages();
    } finally {
      setApkUploading(false);
    }
  };

  const handleDeleteMobilePackage = async (fileName: string) => {
    setApkUploadError(null);
    const res = await deleteMobileInstaller(fileName);
    if (!res.ok) {
      setApkUploadError(res.error || 'Gagal menghapus file installer.');
      return;
    }
    const localUrl = `/apk/${fileName}`;
    if (apkUrl.trim() === localUrl) {
      setApkUrl('');
    }
    if (apkIosUrl.trim() === localUrl) {
      setApkIosUrl('');
    }
    await refreshServerPackages();
  };

  const handleSaveApkSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = apkUrl.trim();
    const trimmedIosUrl = apkIosUrl.trim();
    const isValidAndroidUrl =
      !trimmedUrl ||
      isSafeHttpUrl(trimmedUrl) ||
      (trimmedUrl.startsWith('/apk/') && trimmedUrl.endsWith('.apk'));
    if (!isValidAndroidUrl) {
      setApkUrlError('Tautan Android APK wajib diawali http://, https://, atau /apk/*.apk.');
      return;
    }
    const isValidIosUrl =
      !trimmedIosUrl ||
      isSafeHttpUrl(trimmedIosUrl) ||
      (trimmedIosUrl.startsWith('/apk/') && trimmedIosUrl.endsWith('.ipa'));
    if (!isValidIosUrl) {
      setIosUrlError('Tautan iOS wajib diawali http://, https://, atau /apk/*.ipa.');
      return;
    }
    setApkUrlError(null);
    setIosUrlError(null);
    updateApkSettings({
      appName: apkAppName.trim() || 'Bunawan Atelier Mobile',
      version: apkVersion.trim() || 'v2.4.0',
      fileSize: apkFileSize.trim() || '24 MB',
      apkUrl: trimmedUrl,
      iosUrl: trimmedIosUrl,
      releaseNotes: apkReleaseNotes.trim(),
      brandPriceLabel: apkBrandPriceLabel.trim() || 'Mulai Rp 3.500.000',
    });
    setApkSaved(true);
    window.setTimeout(() => setApkSaved(false), 2500);
  };

  const toSafeWaLink = (phoneRaw: string) => {
    const digits = phoneRaw.replace(/\D/g, '');
    if (!digits) return '';
    const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
    return `https://wa.me/${normalized}`;
  };

  const filteredAppRequests =
    appReqFilter === 'Semua'
      ? appRequests
      : appRequests.filter((r) => r.status === appReqFilter);

  const resetDiaryForm = () => {
    setEditingDiaryId(null);
    setDiaryTitle('');
    setDiaryCaption('');
    setDiaryMediaType('photo');
    setDiaryMediaUrl('');
    setDiaryPhotoOriginalUrl('');
    setDiaryMediaLabel('Belum ada file');
    setDiaryFilterId('warm-golden');
    setDiaryRotation(0);
    setDiaryAngleDisplay(0);
    setDiaryPostScaleMode('inherit');
    setDiaryPhotoOffsetX(50);
    setDiaryPhotoOffsetY(50);
    setDiaryPhotoZoom(100);
    setDiaryMusicTrackId('morning-atelier');
    setDiaryCustomMusicUrl('');
    setDiaryCustomMusicLabel('Belum ada file audio');
    setDiaryMood('');
    setDiaryLocation('');
    setDiaryPublished(true);
    setDiaryError(null);
  };

  const getCurrentDiaryPreviewScale = (): DiaryPhotoScaleMode =>
    diaryPostScaleMode !== 'inherit'
      ? diaryPostScaleMode
      : diaryPreviewViewport === 'mobile'
      ? diaryScaleMobile
      : diaryPreviewViewport === 'tablet'
      ? diaryScaleTablet
      : diaryScaleDesktop;

  const ensureFullFrameForPan = () => {
    if (getCurrentDiaryPreviewScale() !== 'full-frame') {
      setDiaryPostScaleMode('full-frame');
    }
  };

  const handleNudgeDiaryPan = (dx: number, dy: number) => {
    ensureFullFrameForPan();
    setDiaryPhotoOffsetX((prev) => clampPhotoPercent(prev + dx, 50));
    setDiaryPhotoOffsetY((prev) => clampPhotoPercent(prev + dy, 50));
  };

  const handleResetDiaryPan = () => {
    setDiaryPhotoOffsetX(50);
    setDiaryPhotoOffsetY(50);
    setDiaryPhotoZoom(100);
  };

  const handleRotateDiaryPhoto = async (delta: 90 | -90 | 180) => {
    const activeSrc =
      !diaryPhotoBroken && diaryMediaUrl && isSafeMediaUrl(diaryMediaUrl)
        ? diaryMediaUrl
        : IMAGES.heroDesktop;
    if (diaryRotating) return;
    setDiaryRotating(true);
    try {
      const nextAngle = stepRotationDeg(diaryAngleDisplay, delta);
      const baked = await rotateImageSource(activeSrc, delta);
      if (baked) {
        if (!diaryPhotoOriginalUrl) {
          setDiaryPhotoOriginalUrl(activeSrc);
        }
        setDiaryMediaUrl(baked);
        setDiaryRotation(0);
        setDiaryAngleDisplay(nextAngle);
        if (!diaryMediaUrl) {
          setDiaryMediaLabel('Foto contoh terputar');
        }
      } else {
        setDiaryRotation((prev) => stepRotationDeg(prev, delta));
        setDiaryAngleDisplay(nextAngle);
      }
    } finally {
      setDiaryRotating(false);
    }
  };

  const handleResetDiaryRotation = () => {
    if (diaryPhotoOriginalUrl) {
      setDiaryMediaUrl(diaryPhotoOriginalUrl);
    }
    setDiaryRotation(0);
    setDiaryAngleDisplay(0);
  };

  const handleRotateCatalogPhoto = async (
    currentUrl: string,
    delta: 90 | -90 | 180,
    onUpdate: (nextUrl: string) => void
  ) => {
    if (!currentUrl || !isSafeMediaUrl(currentUrl)) return;
    const rotated = await rotateImageSource(currentUrl, delta);
    if (rotated) {
      onUpdate(rotated);
    }
  };

  const handleDiaryVideoUpload = (file: File) => {
    const maxBytes = 8 * 1024 * 1024;
    if (file.size > maxBytes) {
      setDiaryError(
        'Ukuran video melebihi 8 MB untuk unggah langsung. Kompres video <= 8 MB atau tempel tautan URL MP4/WebM HTTPS.'
      );
      return;
    }
    setDiaryError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDiaryMediaUrl(reader.result);
        setDiaryMediaLabel(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDiaryAudioUpload = async (file: File) => {
    const maxBytes = 20 * 1024 * 1024;
    if (file.size > maxBytes) {
      setDiaryError('Ukuran file audio/musik maksimal 20 MB.');
      return;
    }
    setDiaryError(null);
    setDiaryAudioUploading(true);
    try {
      const res = await uploadDiaryAudio(file);
      if (res.ok && res.url) {
        const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
        setDiaryMusicTrackId('custom');
        setDiaryCustomMusicUrl(res.url);
        setDiaryCustomMusicLabel(`${file.name} (${sizeMb} MB)`);
      } else {
        setDiaryError(res.error || 'Gagal mengunggah file audio backsound.');
      }
    } finally {
      setDiaryAudioUploading(false);
    }
  };

  const handleDiaryDefaultAudioUpload = async (file: File) => {
    const maxBytes = 20 * 1024 * 1024;
    if (file.size > maxBytes) {
      setDiarySettingsError('Ukuran file audio/musik default maksimal 20 MB.');
      return;
    }
    setDiarySettingsError(null);
    setDiarySettingsAudioUploading(true);
    try {
      const res = await uploadDiaryAudio(file);
      if (res.ok && res.url) {
        const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
        setDiaryDefaultMusic('custom');
        setDiaryDefaultCustomMusicUrl(res.url);
        setDiaryDefaultCustomMusicLabel(`${file.name} (${sizeMb} MB)`);
      } else {
        setDiarySettingsError(res.error || 'Gagal mengunggah file backsound default.');
      }
    } finally {
      setDiarySettingsAudioUploading(false);
    }
  };

  const handleSaveDiaryPost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!diaryTitle.trim() && !diaryCaption.trim()) {
      setDiaryError('Isi minimal judul atau cerita untuk postingan My Diary.');
      return;
    }
    if (diaryMediaType !== 'text' && diaryMediaUrl.trim() && !isSafeMediaUrl(diaryMediaUrl)) {
      setDiaryError('URL foto/video tidak valid. Gunakan file upload atau tautan http(s)://.');
      return;
    }
    if (
      diaryMusicTrackId === 'custom' &&
      diaryCustomMusicUrl.trim() &&
      !isSafeMediaUrl(diaryCustomMusicUrl)
    ) {
      setDiaryError('URL musik kustom tidak valid.');
      return;
    }
    setDiaryError(null);

    const payload = {
      title: diaryTitle.trim() || 'Catatan Atelier Hari Ini',
      caption: diaryCaption.trim(),
      mediaType: diaryMediaType,
      mediaUrl: diaryMediaType === 'text' ? undefined : diaryMediaUrl.trim() || undefined,
      filterId: diaryFilterId,
      rotation: diaryMediaType === 'photo' ? diaryRotation : 0,
      photoScaleMode:
        diaryMediaType === 'photo' && diaryPostScaleMode !== 'inherit'
          ? diaryPostScaleMode
          : undefined,
      photoOffsetX: diaryMediaType === 'photo' ? diaryPhotoOffsetX : 50,
      photoOffsetY: diaryMediaType === 'photo' ? diaryPhotoOffsetY : 50,
      photoZoom: diaryMediaType === 'photo' ? diaryPhotoZoom : 100,
      musicTrackId: diaryMusicTrackId,
      customMusicUrl:
        diaryMusicTrackId === 'custom' ? diaryCustomMusicUrl.trim() || undefined : undefined,
      mood: diaryMood.trim() || undefined,
      location: diaryLocation.trim() || undefined,
      published: diaryPublished,
    };

    if (editingDiaryId) {
      updateDiaryPost(editingDiaryId, payload);
    } else {
      addDiaryPost(payload);
    }
    resetDiaryForm();
  };

  const startEditDiaryPost = (post: DiaryPost) => {
    setEditingDiaryId(post.id);
    setDiaryTitle(post.title);
    setDiaryCaption(post.caption);
    setDiaryMediaType(post.mediaType);
    setDiaryMediaUrl(post.mediaUrl || '');
    setDiaryPhotoOriginalUrl(post.mediaUrl || '');
    setDiaryMediaLabel(post.mediaUrl ? 'Media aktif tersimpan' : 'Belum ada file');
    setDiaryFilterId(post.filterId || 'none');
    setDiaryRotation(post.rotation ?? 0);
    setDiaryAngleDisplay(post.rotation ?? 0);
    setDiaryPostScaleMode(post.photoScaleMode || 'inherit');
    setDiaryPhotoOffsetX(clampPhotoPercent(post.photoOffsetX, 50));
    setDiaryPhotoOffsetY(clampPhotoPercent(post.photoOffsetY, 50));
    setDiaryPhotoZoom(clampPhotoZoom(post.photoZoom, 100));
    setDiaryMusicTrackId(post.musicTrackId || 'none');
    setDiaryCustomMusicUrl(post.customMusicUrl || '');
    setDiaryCustomMusicLabel(post.customMusicUrl ? 'File audio aktif tersimpan' : 'Belum ada file audio');
    setDiaryMood(post.mood || '');
    setDiaryLocation(post.location || '');
    setDiaryPublished(post.published);
    setDiaryError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveDiarySettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      diaryDefaultMusic === 'custom' &&
      diaryDefaultCustomMusicUrl.trim() &&
      !isSafeMediaUrl(diaryDefaultCustomMusicUrl)
    ) {
      setDiarySettingsError('URL musik backsound default tidak valid.');
      return;
    }
    setDiarySettingsError(null);
    updateDiarySettings({
      headerTitle: diaryHeaderTitle.trim() || 'My Diary · Jurnal Harian.',
      headerSubtitle: diaryHeaderSubtitle.trim(),
      defaultMusicTrackId: diaryDefaultMusic,
      defaultCustomMusicUrl:
        diaryDefaultMusic === 'custom'
          ? diaryDefaultCustomMusicUrl.trim() || undefined
          : undefined,
      defaultCustomMusicLabel:
        diaryDefaultMusic === 'custom'
          ? diaryDefaultCustomMusicLabel
          : undefined,
      photoScaleMobile: diaryScaleMobile,
      photoScaleTablet: diaryScaleTablet,
      photoScaleDesktop: diaryScaleDesktop,
      fullFrameDefaultApplied: true,
    });
    setDiarySettingsSaved(true);
    window.setTimeout(() => setDiarySettingsSaved(false), 2400);
  };

  const resetCalForm = () => {
    setEditingCalId(null);
    setCalTitle('');
    setCalCategory('open-po');
    setCalStartDate(new Date().toISOString().slice(0, 10));
    setCalEndDate('');
    setCalTimeLabel('');
    setCalLocation('');
    setCalDescription('');
    setCalHighlightBadge('');
    setCalActionTarget('etalase');
    setCalFeatured(true);
    setCalPublished(true);
    setCalError(null);
  };

  const handleSaveCalendarEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!calTitle.trim()) {
      setCalError('Judul agenda atau kegiatan wajib diisi.');
      return;
    }
    if (!calStartDate.trim()) {
      setCalError('Tanggal mulai agenda wajib dipilih.');
      return;
    }
    if (calEndDate.trim() && calEndDate.trim() < calStartDate.trim()) {
      setCalError('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    setCalError(null);

    const payload = {
      title: calTitle.trim(),
      category: calCategory,
      startDate: calStartDate.trim(),
      endDate: calEndDate.trim() || undefined,
      timeLabel: calTimeLabel.trim() || undefined,
      location: calLocation.trim() || undefined,
      description: calDescription.trim(),
      highlightBadge: calHighlightBadge.trim() || undefined,
      actionTarget: calActionTarget,
      featured: calFeatured,
      published: calPublished,
    };

    if (editingCalId) {
      updateCalendarEvent(editingCalId, payload);
    } else {
      addCalendarEvent(payload);
    }
    resetCalForm();
  };

  const startEditCalendarEvent = (ev: CalendarEventItem) => {
    setEditingCalId(ev.id);
    setCalTitle(ev.title);
    setCalCategory(ev.category);
    setCalStartDate(ev.startDate);
    setCalEndDate(ev.endDate || '');
    setCalTimeLabel(ev.timeLabel || '');
    setCalLocation(ev.location || '');
    setCalDescription(ev.description);
    setCalHighlightBadge(ev.highlightBadge || '');
    setCalActionTarget(ev.actionTarget || 'none');
    setCalFeatured(ev.featured);
    setCalPublished(ev.published);
    setCalError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveCalendarSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateCalendarSettings({
      headerTitle: calHeaderTitle.trim() || 'Kalender Butik & Hari Istimewa',
      headerSubtitle: calHeaderSubtitle.trim(),
      showNationalHolidays: calShowHolidays,
      showObservances: calShowObservances,
    });
    setCalSettingsSaved(true);
    window.setTimeout(() => setCalSettingsSaved(false), 2400);
  };

  const canManagePublicCalendar = useMemo(
    () =>
      isOwnerSession ||
      Boolean(activeAdminSession?.allowedTabs?.includes('calendar')),
    [isOwnerSession, activeAdminSession?.allowedTabs]
  );

  const groupedTabs = useMemo(() => {
    const allowedSet = activeAdminSession?.allowedTabs
      ? new Set(activeAdminSession.allowedTabs)
      : new Set<AdminTab>(['profile']);
    return ADMIN_TAB_GROUPS.map((group) => ({
      ...group,
      items: isOwnerSession
        ? group.items
        : group.items.filter(
            (t) => t.id !== 'team' && (t.id === 'calendar' || allowedSet.has(t.id))
          ),
    })).filter((group) => group.items.length > 0);
  }, [isOwnerSession, activeAdminSession?.allowedTabs]);

  const tabs = useMemo(() => groupedTabs.flatMap((g) => g.items), [groupedTabs]);

  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((t) => t.id === activeTab)) {
      setActiveTab(tabs[0].id);
    }
  }, [tabs, activeTab]);

  useEffect(() => {
    const activeBtn = mobileTabButtonRefs.current[activeTab];
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
    if (typeof window !== 'undefined' && window.scrollY > 120) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [activeTab]);

  const selectAdminTab = (tabId: AdminTab) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

  const canAccessTab = (tabId: AdminTab) => tabs.some((t) => t.id === tabId);

  const filteredAdminNotifs = useMemo(
    () =>
      notifFilter === 'all'
        ? adminNotifications
        : adminNotifications.filter((n) => n.type === notifFilter),
    [adminNotifications, notifFilter]
  );

  const notifCountsByType = useMemo<Record<NotifFilter, number>>(() => {
    const counts: Record<NotifFilter, number> = {
      all: adminNotifications.length,
      order: 0,
      comment: 0,
      payment: 0,
      booking: 0,
      app_request: 0,
    };
    for (const n of adminNotifications) {
      if (n.type in counts) {
        counts[n.type] += 1;
      }
    }
    return counts;
  }, [adminNotifications]);

  const { freeMapPresets, otherMapPresets } = useMemo(() => {
    const keys = Object.keys(MAP_PROVIDER_PRESETS) as MapProviderPreset[];
    return {
      freeMapPresets: keys.filter(
        (k) => MAP_PROVIDER_PRESETS[k].group === 'Open-Source Free Map'
      ),
      otherMapPresets: keys.filter(
        (k) => MAP_PROVIDER_PRESETS[k].group === 'Pilihan Map Lainnya'
      ),
    };
  }, []);

  const wsBadgeLabel =
    wsStatus === 'connected'
      ? 'Terhubung'
      : wsStatus === 'connecting'
        ? 'Menghubungkan'
        : wsStatus === 'error'
          ? 'Gagal'
          : 'Nonaktif';

  const activeTabGroup = useMemo(
    () => groupedTabs.find((g) => g.items.some((t) => t.id === activeTab)) || groupedTabs[0],
    [groupedTabs, activeTab]
  );

  const activeTabLabel = tabs.find((t) => t.id === activeTab)?.label || 'Dasbor Admin';
  const activeTabCategory = activeTabGroup?.title || 'Dasbor Admin';

  const renderTabBadge = (tabId: AdminTab, variant: 'sidebar' | 'mobile' = 'sidebar') => {
    if (tabId === 'notifications' && unreadAdminNotifCount > 0) {
      return (
        <span className="px-1.5 py-0.5 rounded-full bg-light-error text-light-on-error font-mono text-[10px] leading-none tabular-nums shrink-0">
          {unreadAdminNotifCount}
        </span>
      );
    }
    if (tabId === 'analytics' && (analyticsData?.summary.activeVisitorsNow || 0) > 0) {
      return (
        <span
          className={`px-1.5 py-0.5 rounded-full ${
            variant === 'sidebar' ? 'bg-emerald-500' : 'bg-emerald-600'
          } text-white font-mono text-[10px] leading-none tabular-nums shrink-0`}
        >
          {analyticsData?.summary.activeVisitorsNow}
        </span>
      );
    }
    if (tabId === 'apk-apps' && newAppRequestCount > 0) {
      return (
        <span className="px-1.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-mono text-[10px] leading-none tabular-nums shrink-0">
          {newAppRequestCount}
        </span>
      );
    }
    return null;
  };

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-glass-surface text-on-glass-surface sticky top-0 h-screen flex-col justify-between p-4 border-r border-on-glass-surface/10">
        <div className="flex flex-col gap-4 min-h-0 flex-1">
          <div className="px-1 flex items-center gap-2.5">
            <img
              src="/icon.svg"
              alt="Logo Bunawan"
              draggable={false}
              className="w-10 h-10 rounded-lg bg-[#11110F] object-contain border border-[#C6A15B]/55 shrink-0 pointer-events-none select-none"
            />
            <div className="min-w-0">
              <p className="font-display italic text-xl text-champagne-cream leading-tight truncate">
                Bunawan Atelier
              </p>
              <p className="font-body text-label-sm text-on-glass-surface/70">Admin Console</p>
            </div>
          </div>

          {/* Display-only Admin Identity Card */}
          <div className="w-full rounded-xl p-2.5 border bg-on-glass-surface/10 border-on-glass-surface/15 flex items-center gap-2.5">
            <AtelierImage
              src={adminProfile.avatarUrl}
              alt={sessionDisplayName}
              className="w-9 h-9 rounded-full object-cover border-2 border-champagne-cream shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="font-body text-label-lg text-on-glass-surface truncate">
                {sessionDisplayName}
              </p>
              <p className="font-body text-[11px] text-champagne-cream truncate">
                {sessionRoleLabel}
              </p>
            </div>
          </div>

          {/* Categorized Desktop Sidebar Navigation */}
          <nav
            aria-label="Navigasi Kategori Admin"
            className="flex flex-col gap-3.5 overflow-y-auto no-scrollbar pr-0.5 flex-1 pb-2"
          >
            {groupedTabs.map((group) => (
              <div key={group.id} className="flex flex-col gap-1">
                <p className="px-2.5 font-body text-[10px] font-semibold uppercase tracking-wider text-champagne-cream/75">
                  {group.title}
                </p>
                {group.items.map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => selectAdminTab(tab.id)}
                      className={`w-full px-3 py-1.5 rounded-lg font-body text-label-md flex items-center justify-between gap-2 transition-colors ${
                        isActive
                          ? 'bg-champagne-cream text-on-champagne-cream shadow-sm font-semibold'
                          : 'text-on-glass-surface/85 hover:bg-on-glass-surface/10 hover:text-on-glass-surface'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="material-symbols-outlined text-[18px] shrink-0"
                          aria-hidden="true"
                        >
                          {tab.icon}
                        </span>
                        <span className="truncate">{tab.label}</span>
                      </span>
                      {renderTabBadge(tab.id, 'sidebar')}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <div className="flex flex-col gap-1.5 pt-3 border-t border-on-glass-surface/15 shrink-0">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="w-full px-3 py-2 rounded-lg bg-on-glass-surface/10 text-on-glass-surface hover:bg-on-glass-surface/20 font-body text-label-md flex items-center gap-2 transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              storefront
            </span>
            <span>Lihat Web Toko</span>
          </button>
          <button
            type="button"
            onClick={() => {
              logoutAdmin();
              navigate('login-admin');
            }}
            className="w-full px-3 py-2 rounded-lg bg-light-error-container/90 text-light-on-error-container hover:opacity-90 font-body text-label-md flex items-center gap-2 transition-opacity"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              logout
            </span>
            <span>Keluar Sesi</span>
          </button>
        </div>
      </aside>

      {/* Mobile Categorized Menu Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu Kategori Admin"
        >
          <button
            type="button"
            aria-label="Tutup menu admin"
            onClick={() => setMobileMenuOpen(false)}
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
          />
          <aside className="relative z-10 w-[82vw] max-w-[320px] h-full bg-glass-surface text-on-glass-surface flex flex-col justify-between p-4 shadow-2xl border-r border-champagne-cream/20">
            <div className="flex flex-col gap-3.5 min-h-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src="/icon.svg"
                    alt="Logo Bunawan"
                    draggable={false}
                    className="w-9 h-9 rounded-lg bg-[#11110F] object-contain border border-[#C6A15B]/55 shrink-0 pointer-events-none select-none"
                  />
                  <div className="min-w-0">
                    <p className="font-display italic text-lg text-champagne-cream leading-tight truncate">
                      Bunawan Atelier
                    </p>
                    <p className="font-body text-[11px] text-on-glass-surface/75 truncate">
                      {sessionDisplayName} · {sessionRoleLabel}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Tutup daftar menu"
                  className="w-9 h-9 rounded-full bg-on-glass-surface/15 flex items-center justify-center text-on-glass-surface shrink-0 hover:bg-on-glass-surface/25 transition-colors"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>

              <nav
                aria-label="Daftar Menu Kategori Admin"
                className="flex flex-col gap-3.5 overflow-y-auto no-scrollbar flex-1 pb-2"
              >
                {groupedTabs.map((group) => (
                  <div key={group.id} className="flex flex-col gap-1">
                    <p className="px-2.5 font-body text-[10px] font-semibold uppercase tracking-wider text-champagne-cream/75">
                      {group.title}
                    </p>
                    {group.items.map((tab) => {
                      const isActive = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => selectAdminTab(tab.id)}
                          className={`w-full px-3 py-2 rounded-lg font-body text-label-md flex items-center justify-between gap-2 transition-colors ${
                            isActive
                              ? 'bg-champagne-cream text-on-champagne-cream shadow-sm font-semibold'
                              : 'text-on-glass-surface/85 hover:bg-on-glass-surface/10 hover:text-on-glass-surface'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="material-symbols-outlined text-[18px] shrink-0"
                              aria-hidden="true"
                            >
                              {tab.icon}
                            </span>
                            <span className="truncate">{tab.label}</span>
                          </span>
                          {renderTabBadge(tab.id, 'sidebar')}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </nav>
            </div>

            <div className="flex flex-col gap-1.5 pt-3 border-t border-on-glass-surface/15 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate('home');
                }}
                className="w-full px-3 py-2 rounded-lg bg-on-glass-surface/10 text-on-glass-surface hover:bg-on-glass-surface/20 font-body text-label-md flex items-center gap-2 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  storefront
                </span>
                <span>Lihat Web Toko</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  logoutAdmin();
                  navigate('login-admin');
                }}
                className="w-full px-3 py-2 rounded-lg bg-light-error-container/90 text-light-on-error-container hover:opacity-90 font-body text-label-md flex items-center gap-2 transition-opacity"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  logout
                </span>
                <span>Keluar Sesi</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Streamlined Mobile & Tablet Floating Admin Header */}
        <header className="lg:hidden sticky top-2.5 z-40 mx-3 md:mx-4 mt-2.5 rounded-2xl bg-glass-surface/95 backdrop-blur-md border border-champagne-cream/35 text-on-glass-surface px-3 py-2.5 flex items-center justify-between gap-2 shadow-xl">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigate('home')}
              aria-label="Kembali ke Home Showcase"
              className="w-9 h-9 rounded-full bg-on-glass-surface/15 flex items-center justify-center text-on-glass-surface shrink-0 hover:bg-on-glass-surface/25 transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-[11px] text-champagne-cream truncate leading-tight">
                {activeTabCategory}
              </p>
              <h1 className="font-headline text-title-md text-on-glass-surface truncate leading-tight">
                {activeTabLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isSyncingAdmin}
              onClick={() => void saveAllAdminSettings()}
              title="Simpan semua ke database"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm shrink-0 hover:bg-light-primary-container transition-colors disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                save
              </span>
              <span>{isSyncingAdmin ? '...' : 'Simpan'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu kategori admin"
              className="relative w-9 h-9 rounded-full bg-champagne-cream text-on-champagne-cream flex items-center justify-center shrink-0 hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                menu
              </span>
              {unreadAdminNotifCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-light-error border-2 border-glass-surface" />
              )}
            </button>
          </div>
        </header>

        {/* Clean Desktop Workspace Top Bar (Single Save Action, No Duplicates) */}
        <header className="hidden lg:flex sticky top-0 z-20 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant/40 px-8 py-3.5 items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="font-body text-label-sm text-light-primary flex items-center gap-1.5">
              <span>{activeTabCategory}</span>
              <span className="text-light-outline">/</span>
              <span className="text-light-on-surface-variant">
                {isOwnerSession ? 'Owner Utama' : sessionRoleLabel}
              </span>
            </p>
            <h1 className="font-headline text-headline-lg text-light-on-surface truncate">
              {activeTabLabel}
            </h1>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {lastSavedAt && (
              <span className="font-body text-[11px] text-light-on-surface-variant">
                Tersimpan {lastSavedAt}
              </span>
            )}
            <button
              type="button"
              disabled={isSyncingAdmin}
              onClick={() => void saveAllAdminSettings()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container transition-colors disabled:opacity-60 shadow-sm"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                save
              </span>
              <span>{isSyncingAdmin ? 'Menyimpan...' : 'Simpan Semua'}</span>
            </button>
          </div>
        </header>

        {/* Admin Content */}
        <main className="flex-1 min-w-0 w-full max-w-6xl mx-auto px-3.5 sm:px-4 lg:px-8 pt-3 lg:pt-6 pb-10 flex flex-col gap-4">
          {/* Summary Metrics */}
          <section aria-label="Ringkasan Admin" className="grid grid-cols-3 md:grid-cols-4 gap-2.5 lg:gap-4">
            {canAccessTab('orders') ? (
              <>
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3">
                  <p className="font-body text-label-sm text-light-on-surface-variant">Booking</p>
                  <p className="font-body text-headline-md text-light-tertiary tabular-nums mt-0.5">
                    <AnimatedKpiCounter value={bookingCount} />
                  </p>
                </div>
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3">
                  <p className="font-body text-label-sm text-light-on-surface-variant">Lunas</p>
                  <p className="font-body text-headline-md text-light-primary tabular-nums mt-0.5">
                    <AnimatedKpiCounter value={lunasCount} />
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3">
                  <p className="font-body text-label-sm text-light-on-surface-variant">My Diary</p>
                  <p className="font-body text-headline-md text-light-tertiary tabular-nums mt-0.5">
                    <AnimatedKpiCounter value={diaryPosts.length} />
                  </p>
                </div>
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3">
                  <p className="font-body text-label-sm text-light-on-surface-variant">Channel &amp; TV</p>
                  <p className="font-body text-headline-md text-light-primary tabular-nums mt-0.5">
                    <AnimatedKpiCounter value={movies.length + tvChannels.length} />
                  </p>
                </div>
              </>
            )}
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3">
              <p className="font-body text-label-sm text-light-on-surface-variant">Produk</p>
              <p className="font-body text-headline-md text-light-on-surface tabular-nums mt-0.5">
                <AnimatedKpiCounter value={products.length} />
              </p>
            </div>
            <div className="hidden md:block rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3">
              <p className="font-body text-label-sm text-light-on-surface-variant">
                {canAccessTab('orders') ? 'Trip & Media' : 'Job Desk'}
              </p>
              <p className="font-body text-headline-md text-light-on-surface tabular-nums mt-0.5 truncate">
                {canAccessTab('orders')
                  ? `${trips.length} Trip · ${movies.length + tvChannels.length} Stream`
                  : sessionRoleLabel}
              </p>
            </div>
          </section>

          {/* Compact Mobile Quick Switcher (Active Category Only + Drawer Trigger) */}
          <nav
            aria-label="Menu Cepat Kategori Aktif"
            className="lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar snap-x p-1.5 rounded-xl bg-light-surface-container-high border border-light-outline-variant/60"
          >
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="shrink-0 min-h-[38px] py-1.5 px-3 rounded-lg bg-glass-surface text-champagne-cream font-body text-label-sm font-semibold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                apps
              </span>
              <span>Kategori</span>
            </button>
            <span className="h-5 w-px bg-light-outline-variant/60 shrink-0 mx-0.5" aria-hidden="true" />
            {(activeTabGroup?.items || []).map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    mobileTabButtonRefs.current[tab.id] = el;
                  }}
                  type="button"
                  onClick={() => selectAdminTab(tab.id)}
                  className={`shrink-0 snap-center min-h-[38px] py-1.5 px-3 rounded-lg font-body text-label-sm font-medium text-center transition-colors duration-state-change whitespace-nowrap inline-flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-lowest/60'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                  {renderTabBadge(tab.id, 'mobile')}
                </button>
              );
            })}
          </nav>

          {/* TAB 0: Pusat Notifikasi Admin (Khusus Admin — Pemesanan, Komentar, Pembayaran, Booking Baru) */}
          {activeTab === 'notifications' && (
            <section className="flex flex-col gap-3">
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-body text-title-md text-light-on-surface flex items-center gap-2">
                    <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
                      notifications_active
                    </span>
                    <span>Pusat Notifikasi Khusus Admin</span>
                  </h2>
                  <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                    {unreadAdminNotifCount} belum dibaca · {adminNotifications.length} total aktivitas (Pemesanan, Komentar, Pembayaran &amp; Booking)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void refreshAdminNotifications()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:border-light-primary transition-colors"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      refresh
                    </span>
                    <span>Muat Ulang</span>
                  </button>
                  {unreadAdminNotifCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void markAdminNotificationsRead(undefined, true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container transition-colors"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        done_all
                      </span>
                      <span>Tandai Semua Dibaca</span>
                    </button>
                  )}
                  {adminNotifications.some((n) => n.read) && (
                    <button
                      type="button"
                      onClick={() => void clearAdminNotifications('read')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm hover:opacity-90 transition-opacity"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        delete_sweep
                      </span>
                      <span>Hapus yang Dibaca</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'order', label: 'Pemesanan Baru' },
                    { id: 'comment', label: 'Komentar Baru' },
                    { id: 'payment', label: 'Pembayaran Baru' },
                    { id: 'booking', label: 'Booking Baru' },
                    { id: 'app_request', label: 'Request App' },
                  ] as { id: NotifFilter; label: string }[]
                ).map((item) => {
                  const isAct = notifFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setNotifFilter(item.id)}
                      className={`shrink-0 px-3.5 py-1.5 rounded-full font-body text-label-sm transition-colors ${
                        isAct
                          ? 'bg-light-primary text-light-on-primary shadow-sm'
                          : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant hover:text-light-on-surface'
                      }`}
                    >
                      {item.label} ({notifCountsByType[item.id]})
                    </button>
                  );
                })}
              </div>

              {filteredAdminNotifs.length === 0 ? (
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-8 text-center flex flex-col items-center gap-2">
                  <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant/60" aria-hidden="true">
                    notifications_off
                  </span>
                  <p className="font-body text-title-md text-light-on-surface">
                    Belum ada notifikasi pada kategori ini
                  </p>
                  <p className="font-body text-label-sm text-light-on-surface-variant max-w-md">
                    Notifikasi akan muncul otomatis saat pelanggan membuat pemesanan baru, mengirimkan bukti pembayaran, menjadwalkan booking fitting, menulis komentar baru, atau mengajukan pembelian Personal Branding Apps.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {filteredAdminNotifs.map((n) => {
                    const iconName =
                      n.type === 'order'
                        ? 'shopping_bag'
                        : n.type === 'comment'
                          ? 'chat_bubble'
                          : n.type === 'payment'
                            ? 'payments'
                            : n.type === 'app_request'
                              ? 'install_mobile'
                              : 'event_available';
                    const badgeLabel =
                      n.type === 'order'
                        ? 'Pemesanan'
                        : n.type === 'comment'
                          ? 'Komentar'
                          : n.type === 'payment'
                            ? 'Pembayaran'
                            : n.type === 'app_request'
                              ? 'Request App'
                              : 'Booking';
                    const badgeClass =
                      n.type === 'payment'
                        ? 'bg-light-primary text-light-on-primary'
                        : n.type === 'booking'
                          ? 'bg-champagne-cream text-on-champagne-cream'
                          : n.type === 'app_request'
                            ? 'bg-emerald-600 text-white'
                            : n.type === 'comment'
                              ? 'bg-light-secondary-container text-light-on-secondary-container'
                              : 'bg-light-tertiary-container text-light-on-tertiary-container';

                    return (
                      <article
                        key={n.id}
                        className={`rounded-lg border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                          n.read
                            ? 'bg-light-surface-container-low/70 border-light-outline-variant/60 opacity-85'
                            : 'bg-light-surface-container-lowest border-light-primary/70 shadow-sm'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                              n.read
                                ? 'bg-light-surface-container-high text-light-on-surface-variant'
                                : 'bg-light-primary/15 text-light-primary'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                              {iconName}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`px-2 py-0.5 rounded-full font-body text-[11px] ${badgeClass}`}>
                                {badgeLabel}
                              </span>
                              <p className="font-body text-title-md text-light-on-surface">
                                {n.title}
                              </p>
                              {!n.read && (
                                <span className="px-2 py-0.5 rounded-full bg-light-error text-light-on-error font-body text-[10px]">
                                  Baru
                                </span>
                              )}
                              {n.refId && (
                                <span className="font-mono text-mono-sm text-light-on-surface-variant">
                                  {n.refId}
                                </span>
                              )}
                            </div>
                            <p className="font-body text-body-md text-light-on-surface mt-1">
                              {n.message}
                            </p>
                            <p className="font-body text-label-sm text-light-on-surface-variant mt-1">
                              Oleh {n.actor} · {n.createdAt}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {!n.read && (
                            <button
                              type="button"
                              onClick={() => void markAdminNotificationsRead([n.id])}
                              className="px-3 py-1.5 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-label-sm hover:bg-light-primary hover:text-light-on-primary transition-colors"
                            >
                              Tandai Dibaca
                            </button>
                          )}
                          {n.targetTab === 'orders' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!n.read) void markAdminNotificationsRead([n.id]);
                                setActiveTab('orders');
                              }}
                              className="px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container transition-colors"
                            >
                              Lihat Pesanan
                            </button>
                          )}
                          {n.targetTab === 'komentar' && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!n.read) void markAdminNotificationsRead([n.id]);
                                  navigate('komentar');
                                }}
                                className="px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container transition-colors"
                              >
                                Lihat Komentar
                              </button>
                              {n.refId &&
                                Object.entries(commentsByItem).some(([, list]) =>
                                  list.some((c) => c.id === n.refId)
                                ) && (
                                  <button
                                    type="button"
                                    disabled={deletingCommentKey === n.refId}
                                    onClick={async () => {
                                      const match = Object.entries(commentsByItem).find(([, list]) =>
                                        list.some((c) => c.id === n.refId)
                                      );
                                      if (!match || !n.refId) return;
                                      setDeletingCommentKey(n.refId);
                                      await deleteComment(match[0], n.refId);
                                      setDeletingCommentKey(null);
                                    }}
                                    className="px-3 py-1.5 rounded-full bg-light-error text-light-on-error font-body text-label-sm hover:opacity-90 disabled:opacity-50"
                                  >
                                    {deletingCommentKey === n.refId ? 'Menghapus...' : 'Hapus Komentar'}
                                  </button>
                                )}
                            </div>
                          )}
                          {n.targetTab === 'apk-apps' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!n.read) void markAdminNotificationsRead([n.id]);
                                setActiveTab('apk-apps');
                              }}
                              className="px-3 py-1.5 rounded-full bg-emerald-600 text-white font-body text-label-sm hover:bg-emerald-700 transition-colors"
                            >
                              Lihat Request Klien
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* Moderasi Komentar Publik */}
              <div className="mt-4 rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-body text-title-md text-light-on-surface flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                        forum
                      </span>
                      <span>Moderasi Komentar Publik</span>
                    </h3>
                    <p className="font-body text-label-sm text-light-on-surface-variant">
                      Tinjau atau hapus komentar yang ditulis pengunjung publik pada item showcase.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('komentar')}
                    className="px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm hover:opacity-95"
                  >
                    Buka Halaman Komentar
                  </button>
                </div>

                {(() => {
                  const resolveItemTitle = (key: string): string => {
                    if (key.startsWith('prod-')) {
                      const id = Number(key.replace('prod-', ''));
                      return products.find((p) => p.id === id)?.name || `Produk #${id}`;
                    }
                    if (key.startsWith('jastip-')) {
                      const id = Number(key.replace('jastip-', ''));
                      const trip = trips.find((t) => t.id === id);
                      return trip ? `Jastip ${trip.dest}` : `Jastip #${id}`;
                    }
                    if (key.startsWith('pre-')) {
                      const id = Number(key.replace('pre-', ''));
                      return preloved.find((p) => p.id === id)?.name || `Preloved #${id}`;
                    }
                    return key;
                  };

                  const flatComments = Object.entries(commentsByItem).flatMap(([showcaseKey, list]) =>
                    (list || []).map((c) => ({
                      showcaseKey,
                      itemTitle: resolveItemTitle(showcaseKey),
                      comment: c,
                    }))
                  );

                  if (flatComments.length === 0) {
                    return (
                      <p className="font-body text-label-sm text-light-on-surface-variant py-3 text-center">
                        Tidak ada komentar publik aktif saat ini.
                      </p>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {flatComments.map(({ showcaseKey, itemTitle, comment }) => {
                        const modKey = `${showcaseKey}:${comment.id}`;
                        const isConfirm = confirmDeleteCommentKey === modKey;
                        const isBusy = deletingCommentKey === comment.id;
                        return (
                          <article
                            key={modKey}
                            className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col justify-between gap-2 shadow-sm"
                          >
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-body text-label-lg text-light-primary truncate">
                                  @{comment.user}
                                </span>
                                <span className="font-body text-label-sm text-light-on-surface-variant shrink-0">
                                  {comment.time}
                                </span>
                              </div>
                              <p className="font-body text-label-sm text-light-on-surface-variant truncate">
                                Pada: <span className="font-semibold text-light-on-surface">{itemTitle}</span>
                              </p>
                              <p className="font-body text-body-md text-light-on-surface text-pretty">
                                {comment.text}
                              </p>
                            </div>
                            <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-light-outline-variant/40">
                              {isConfirm ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={async () => {
                                      setDeletingCommentKey(comment.id);
                                      await deleteComment(showcaseKey, comment.id);
                                      setDeletingCommentKey(null);
                                      setConfirmDeleteCommentKey(null);
                                    }}
                                    className="px-2.5 py-1 rounded-full bg-light-error text-light-on-error font-body text-label-sm disabled:opacity-50"
                                  >
                                    {isBusy ? 'Menghapus...' : 'Ya, Hapus'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCommentKey(null)}
                                    className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm"
                                  >
                                    Batal
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCommentKey(modKey)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-error/10 text-light-error font-body text-label-sm hover:bg-light-error hover:text-light-on-error transition-colors"
                                >
                                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                    delete
                                  </span>
                                  <span>Hapus Komentar</span>
                                </button>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </section>
          )}

          {/* TAB 0B: Analitik Trafik, Monitoring Pengunjung Real-Time & Log Aktivitas */}
          {activeTab === 'analytics' && (() => {
            const summary = analyticsData?.summary || {
              activeVisitorsNow: 0,
              todayPageviews: 0,
              todayUniqueVisitors: 0,
              totalPageviews: 0,
              totalUniqueVisitors: 0,
              productViewsTotal: 0,
              cartAddsTotal: 0,
              totalOrders: orders.length,
              totalRevenue: orders.reduce((s, o) => s + (o.total || 0), 0),
              conversionRatePct: 0,
              lunasCount,
              bookingCount,
            };
            const dailySeries = analyticsData?.dailySeries || [];
            const maxPv = Math.max(1, ...dailySeries.map((d) => d.pageviews));
            const activeDayIdx =
              selectedChartIdx !== null && dailySeries[selectedChartIdx]
                ? selectedChartIdx
                : dailySeries.length > 0
                  ? dailySeries.length - 1
                  : null;
            const activeDay = activeDayIdx !== null ? dailySeries[activeDayIdx] : null;

            const activeVisitors = analyticsData?.activeVisitors || [];
            const topScreens = analyticsData?.topScreens || [];
            const topProducts = analyticsData?.topProducts || [];
            const recentVisits = analyticsData?.recentVisits || [];
            const allLogs = analyticsData?.activityLogs || [];

            const dev = analyticsData?.deviceBreakdown || { mobile: 0, tablet: 0, desktop: 0 };
            const totalDev = Math.max(1, dev.mobile + dev.tablet + dev.desktop);

            const formatCountryLabel = (country?: string, countryCode?: string): string => {
              const label = (country || '').trim();
              const code = (countryCode || '').trim().toUpperCase();
              if (!label && !code) return 'Tidak diketahui';
              if (/^[A-Z]{2}$/.test(code) && code !== 'XX' && code !== 'ZZ') {
                return `${label || code} (${code})`;
              }
              return label || code;
            };

            const normalizedQuery = logSearchQuery.trim().toLowerCase();
            const filteredLogs = allLogs.filter((entry) => {
              const matchesCategory =
                logCategoryFilter === 'all'
                  ? true
                  : logCategoryFilter === 'admin_team'
                    ? entry.category === 'admin' || entry.category === 'team'
                    : entry.category === logCategoryFilter;
              if (!matchesCategory) return false;
              if (!normalizedQuery) return true;
              return (
                entry.actor.toLowerCase().includes(normalizedQuery) ||
                entry.actorRole.toLowerCase().includes(normalizedQuery) ||
                entry.action.toLowerCase().includes(normalizedQuery) ||
                entry.detail.toLowerCase().includes(normalizedQuery) ||
                (entry.target || '').toLowerCase().includes(normalizedQuery) ||
                (entry.ipAddress || '').toLowerCase().includes(normalizedQuery) ||
                (entry.country || '').toLowerCase().includes(normalizedQuery) ||
                (entry.countryCode || '').toLowerCase().includes(normalizedQuery)
              );
            });

            const exportLogsCsv = () => {
              const header = ['Waktu', 'Kategori', 'Aktor', 'Peran', 'Aksi', 'Detail', 'Target', 'IP Address', 'Negara'];
              const rows = filteredLogs.map((l) => [
                toSafeCsvCell(l.createdAt),
                toSafeCsvCell(l.category),
                toSafeCsvCell(l.actor),
                toSafeCsvCell(l.actorRole),
                toSafeCsvCell(l.action),
                toSafeCsvCell(l.detail),
                toSafeCsvCell(l.target || ''),
                toSafeCsvCell(l.ipAddress || ''),
                toSafeCsvCell(formatCountryLabel(l.country, l.countryCode)),
              ]);
              const csvContent = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
              const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url;
              link.download = `bunawan-atelier-activity-log-${new Date().toISOString().slice(0, 10)}.csv`;
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              URL.revokeObjectURL(url);
            };

            const catBadgeMap: Record<
              ActivityLogCategory,
              { label: string; cls: string }
            > = {
              admin: {
                label: 'Admin',
                cls: 'bg-light-primary/15 text-light-primary border border-light-primary/30',
              },
              team: {
                label: 'Tim',
                cls: 'bg-indigo-500/15 text-indigo-700 border border-indigo-500/30',
              },
              order: {
                label: 'Pesanan',
                cls: 'bg-emerald-600/15 text-emerald-700 border border-emerald-600/30',
              },
              catalog: {
                label: 'Katalog',
                cls: 'bg-champagne-cream/40 text-on-champagne-cream border border-champagne-cream',
              },
              visitor: {
                label: 'Pengunjung',
                cls: 'bg-light-tertiary/15 text-light-tertiary border border-light-tertiary/30',
              },
            };

            return (
              <section className="flex flex-col gap-4">
                {/* Header & Controls */}
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-body text-title-md text-light-on-surface flex items-center gap-2">
                      <span
                        className="material-symbols-outlined text-[20px] text-light-primary"
                        aria-hidden="true"
                      >
                        monitoring
                      </span>
                      <span>Analitik Webapp, Monitoring Pengunjung &amp; Log Aktivitas</span>
                    </h2>
                    <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                      Pantau pengunjung aktif real-time, tren trafik 14 hari, produk paling diminati, dan rekam jejak aktivitas admin maupun pelanggan.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setAutoRefreshAnalytics((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-body text-label-sm whitespace-nowrap shrink-0 transition-colors ${
                        autoRefreshAnalytics
                          ? 'bg-emerald-600/15 text-emerald-800 border-emerald-600/40'
                          : 'bg-light-surface-container-high text-light-on-surface-variant border-light-outline-variant'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        {autoRefreshAnalytics ? 'sync' : 'pause_circle'}
                      </span>
                      <span>{autoRefreshAnalytics ? 'Live 15 dtk: Aktif' : 'Live: Jeda'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={loadingAnalytics}
                      onClick={() => void refreshAnalytics()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm whitespace-nowrap shrink-0 hover:border-light-primary transition-colors disabled:opacity-60"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        refresh
                      </span>
                      <span>{loadingAnalytics ? 'Memuat...' : 'Muat Ulang'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={filteredLogs.length === 0}
                      onClick={exportLogsCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm whitespace-nowrap shrink-0 hover:bg-light-primary-container transition-colors disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        download
                      </span>
                      <span>Unduh CSV Log</span>
                    </button>
                  </div>
                </div>

                {/* 4 KPI Summary Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-body text-label-sm text-light-on-surface-variant">
                        Pengunjung Online
                      </p>
                      <span className="material-symbols-outlined text-[18px] text-emerald-600" aria-hidden="true">
                        sensors
                      </span>
                    </div>
                    <p className="font-body text-headline-md text-light-on-surface tabular-nums mt-1">
                      <AnimatedKpiCounter value={summary.activeVisitorsNow} />
                    </p>
                    <p className="font-body text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
                      {summary.todayUniqueVisitors} pengunjung unik hari ini
                    </p>
                  </div>

                  <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-body text-label-sm text-light-on-surface-variant">
                        Tayangan Halaman
                      </p>
                      <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                        visibility
                      </span>
                    </div>
                    <p className="font-body text-headline-md text-light-on-surface tabular-nums mt-1">
                      <AnimatedKpiCounter value={summary.totalPageviews} />
                    </p>
                    <p className="font-body text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
                      {summary.todayPageviews} hari ini · {summary.totalUniqueVisitors} unik total
                    </p>
                  </div>

                  <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-body text-label-sm text-light-on-surface-variant">
                        Pesanan &amp; Konversi
                      </p>
                      <span className="material-symbols-outlined text-[18px] text-light-tertiary" aria-hidden="true">
                        shopping_bag
                      </span>
                    </div>
                    <p className="font-body text-headline-md text-light-on-surface tabular-nums mt-1">
                      <AnimatedKpiCounter value={summary.totalOrders} />{' '}
                      <span className="text-label-lg text-light-primary">
                        (<AnimatedKpiCounter value={summary.conversionRatePct} suffix="%" />)
                      </span>
                    </p>
                    <p className="font-body text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
                      {summary.productViewsTotal} lihat produk · {summary.cartAddsTotal} tambah tas
                    </p>
                  </div>

                  <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-body text-label-sm text-light-on-surface-variant">
                        Total Omzet Tercatat
                      </p>
                      <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                        payments
                      </span>
                    </div>
                    <p className="font-body text-title-md lg:text-headline-md text-light-primary tabular-nums mt-1 truncate">
                      <AnimatedKpiCounter value={summary.totalRevenue} format={formatRp} durationMs={1100} />
                    </p>
                    <p className="font-body text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
                      {summary.lunasCount} Lunas · {summary.bookingCount} Booking
                    </p>
                  </div>
                </div>

                {/* 14-Day Traffic Chart + Device Breakdown */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2 rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-body text-title-md text-light-on-surface">
                          Tren Kunjungan 14 Hari Terakhir
                        </h3>
                        <p className="font-body text-label-sm text-light-on-surface-variant">
                          Klik batang tanggal untuk memeriksa rincian kunjungan, pengunjung unik, dan order harian.
                        </p>
                      </div>
                      {activeDay && (
                        <div className="px-3 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 font-body text-label-sm text-light-on-surface tabular-nums">
                          <span className="font-semibold text-light-primary">{activeDay.label}</span>
                          {' · '}
                          {activeDay.pageviews} tayangan · {activeDay.uniqueVisitors} unik · {activeDay.orders} order
                        </div>
                      )}
                    </div>

                    {dailySeries.length === 0 ? (
                      <div className="h-40 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/50 flex items-center justify-center font-body text-label-sm text-light-on-surface-variant">
                        Menunggu data kunjungan terekam.
                      </div>
                    ) : (
                      <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/50 p-3">
                        <div className="h-36 flex items-end gap-1.5">
                          {dailySeries.map((day, idx) => {
                            const heightPct =
                              day.pageviews > 0
                                ? Math.max(10, Math.round((day.pageviews / maxPv) * 100))
                                : 4;
                            const isSelected = activeDayIdx === idx;
                            return (
                              <button
                                key={day.date}
                                type="button"
                                onClick={() => setSelectedChartIdx(idx)}
                                title={`${day.label}: ${day.pageviews} tayangan, ${day.uniqueVisitors} unik, ${day.orders} order`}
                                className="flex-1 h-full flex flex-col justify-end items-center gap-1 group min-w-0"
                              >
                                <span className="font-mono text-[10px] text-light-on-surface-variant tabular-nums opacity-85 group-hover:opacity-100">
                                  {day.pageviews > 0 ? day.pageviews : ''}
                                </span>
                                <div className="w-full flex-1 flex items-end">
                                  <div
                                    style={{ height: `${heightPct}%` }}
                                    className={`w-full rounded-t-md transition-all ${
                                      isSelected
                                        ? 'bg-light-primary'
                                        : day.pageviews > 0
                                          ? 'bg-light-primary/55 group-hover:bg-light-primary/85'
                                          : 'bg-light-outline-variant/40'
                                    }`}
                                  />
                                </div>
                                <span className="font-mono text-[9px] text-light-on-surface-variant truncate w-full text-center">
                                  {day.label.split(' ')[0]}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col justify-between gap-3">
                    <div>
                      <h3 className="font-body text-title-md text-light-on-surface">
                        Distribusi Perangkat Pengunjung
                      </h3>
                      <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                        Berdasarkan pengunjung unik yang mengunjungi etalase publik.
                      </p>
                      <div className="mt-3 flex flex-col gap-2.5">
                        {(
                          [
                            { key: 'mobile', label: 'Mobile / HP', icon: 'smartphone', val: dev.mobile, bar: 'bg-light-primary' },
                            { key: 'tablet', label: 'Tablet / iPad', icon: 'tablet', val: dev.tablet, bar: 'bg-light-tertiary' },
                            { key: 'desktop', label: 'Desktop / Laptop', icon: 'laptop_mac', val: dev.desktop, bar: 'bg-champagne-cream' },
                          ] as const
                        ).map((item) => {
                          const pct =
                            dev.mobile + dev.tablet + dev.desktop > 0
                              ? Math.round((item.val / totalDev) * 100)
                              : 0;
                          return (
                            <div key={item.key} className="flex flex-col gap-1">
                              <div className="flex items-center justify-between font-body text-label-sm text-light-on-surface">
                                <span className="inline-flex items-center gap-1.5">
                                  <span className="material-symbols-outlined text-[15px] text-light-on-surface-variant" aria-hidden="true">
                                    {item.icon}
                                  </span>
                                  <span>{item.label}</span>
                                </span>
                                <span className="font-mono tabular-nums text-[12px]">
                                  {item.val} ({pct}%)
                                </span>
                              </div>
                              <div className="w-full h-2 rounded-full bg-light-surface-container-high overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${item.bar}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-light-outline-variant/50 flex flex-wrap items-center justify-between gap-2">
                      {confirmClearAnalytics === 'visitors' ? (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-body text-[11px] text-light-error">
                            Reset semua counter trafik?
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmClearAnalytics(null);
                              void clearAnalyticsData('visitors');
                            }}
                            className="px-2.5 py-1 rounded-full bg-light-error text-light-on-error font-body text-[11px] whitespace-nowrap"
                          >
                            Ya, Reset
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearAnalytics(null)}
                            className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-[11px] whitespace-nowrap"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmClearAnalytics('visitors')}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface-variant hover:text-light-error font-body text-[11px] whitespace-nowrap transition-colors"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            restart_alt
                          </span>
                          <span>Reset Counter Trafik</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Live Active Visitors + Top Screens & Top Products */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Live Active Visitors */}
                  <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-body text-title-md text-light-on-surface flex items-center gap-2">
                          <span className="material-symbols-outlined text-[18px] text-emerald-600" aria-hidden="true">
                            radar
                          </span>
                          <span>Monitoring Pengunjung Online</span>
                        </h3>
                        <p className="font-body text-label-sm text-light-on-surface-variant">
                          Sesi aktif dalam 3 menit terakhir (diperbarui otomatis).
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-emerald-600/15 text-emerald-800 font-mono text-label-sm tabular-nums shrink-0">
                        {activeVisitors.length} Aktif
                      </span>
                    </div>

                    {activeVisitors.length === 0 ? (
                      <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/50 p-5 text-center font-body text-label-sm text-light-on-surface-variant">
                        Belum ada sesi pengunjung publik aktif saat ini. Saat pengunjung membuka Etalase, Home, atau My Diary, posisinya langsung muncul di sini.
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 max-h-72 overflow-y-auto pr-0.5">
                        {activeVisitors.map((v) => (
                          <div
                            key={v.visitorCode}
                            className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-3 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono text-label-sm font-semibold text-light-primary">
                                  {v.visitorCode}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-[11px]">
                                  {v.screenLabel}
                                </span>
                                <span className="font-body text-[11px] text-light-on-surface-variant">
                                  {v.deviceType} · {v.browserLabel}
                                </span>
                              </div>
                              <div className="flex items-center gap-x-3 gap-y-1 flex-wrap mt-1 text-[11px] text-light-on-surface-variant">
                                <span className="inline-flex items-center gap-1 font-mono tabular-nums text-light-on-surface">
                                  <span className="material-symbols-outlined text-[13px] text-light-primary" aria-hidden="true">
                                    router
                                  </span>
                                  <span>{v.ipAddress || 'Tidak diketahui'}</span>
                                </span>
                                <span className="inline-flex items-center gap-1 font-body text-light-on-surface">
                                  <span className="material-symbols-outlined text-[13px] text-light-primary" aria-hidden="true">
                                    public
                                  </span>
                                  <span>{formatCountryLabel(v.country, v.countryCode)}</span>
                                </span>
                              </div>
                              <p className="font-body text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
                                Masuk {v.connectedAtLabel} WIB · {v.pagesViewed} halaman dibuka
                              </p>
                            </div>
                            <span className="font-mono text-[11px] text-emerald-700 tabular-nums shrink-0">
                              {v.lastSeenAgoSec <= 15 ? 'Baru saja' : `${v.lastSeenAgoSec} dtk lalu`}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Top Screens & Top Products */}
                  <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-4">
                    <div>
                      <h3 className="font-body text-title-md text-light-on-surface">
                        Halaman &amp; Produk Paling Diminati
                      </h3>
                      <p className="font-body text-label-sm text-light-on-surface-variant">
                        Peringkat halaman terbanyak dibuka dan produk dengan tayangan atau tambah-tas tertinggi.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/50 p-3 flex flex-col gap-2">
                        <p className="font-body text-label-sm font-semibold text-light-on-surface">
                          Halaman Populer
                        </p>
                        {topScreens.length === 0 ? (
                          <p className="font-body text-[11px] text-light-on-surface-variant">
                            Belum ada data halaman.
                          </p>
                        ) : (
                          topScreens.slice(0, 6).map((s) => (
                            <div key={s.screen} className="flex items-center justify-between gap-2 text-[12px]">
                              <span className="font-body text-light-on-surface truncate">
                                {s.label}
                              </span>
                              <span className="font-mono text-light-primary tabular-nums shrink-0">
                                {s.count} ({s.sharePct}%)
                              </span>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/50 p-3 flex flex-col gap-2">
                        <p className="font-body text-label-sm font-semibold text-light-on-surface">
                          Produk Terpopuler
                        </p>
                        {topProducts.length === 0 ? (
                          <p className="font-body text-[11px] text-light-on-surface-variant">
                            Belum ada interaksi detail/tas produk.
                          </p>
                        ) : (
                          topProducts.slice(0, 6).map((p) => (
                            <div key={p.productId} className="flex items-center justify-between gap-2 text-[12px]">
                              <span className="font-body text-light-on-surface truncate">
                                {p.name}
                              </span>
                              <span className="font-mono text-light-on-surface-variant tabular-nums shrink-0">
                                {p.views} lihat · {p.cartAdds} tas
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Recent Visitor Feed */}
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-body text-title-md text-light-on-surface">
                        Jejak Kunjungan Terbaru Pengunjung
                      </h3>
                      <p className="font-body text-label-sm text-light-on-surface-variant">
                        Aktivitas navigasi, pencarian, interaksi AI Stylist, dan penambahan tas terbaru.
                      </p>
                    </div>
                    <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums shrink-0">
                      {recentVisits.length} catatan
                    </span>
                  </div>
                  {recentVisits.length === 0 ? (
                    <p className="font-body text-label-sm text-light-on-surface-variant py-3 text-center">
                      Belum ada riwayat kunjungan publik yang tercatat.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-0.5">
                      {recentVisits.slice(0, 20).map((rv) => (
                        <div
                          key={rv.id}
                          className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/50 px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-[11px] font-semibold text-light-primary">
                                {rv.visitorCode}
                              </span>
                              <span className="font-body text-[12px] text-light-on-surface truncate">
                                {rv.detail}
                              </span>
                            </div>
                            <p className="font-body text-[11px] text-light-on-surface-variant">
                              {rv.screenLabel} · {rv.deviceType} · {rv.browserLabel}
                            </p>
                            <div className="flex items-center gap-x-2.5 gap-y-0.5 flex-wrap mt-0.5 text-[11px] text-light-on-surface-variant">
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                <span className="material-symbols-outlined text-[12px] text-light-primary" aria-hidden="true">
                                  router
                                </span>
                                <span>{rv.ipAddress || 'Tidak diketahui'}</span>
                              </span>
                              <span className="inline-flex items-center gap-1 font-body">
                                <span className="material-symbols-outlined text-[12px] text-light-primary" aria-hidden="true">
                                  public
                                </span>
                                <span>{formatCountryLabel(rv.country, rv.countryCode)}</span>
                              </span>
                            </div>
                          </div>
                          <span className="font-mono text-[10px] text-light-on-surface-variant shrink-0">
                            {rv.createdAt}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Activity Log Explorer */}
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-body text-title-md text-light-on-surface flex items-center gap-2">
                        <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                          history
                        </span>
                        <span>Log Aktivitas Admin, Tim &amp; Sistem</span>
                      </h3>
                      <p className="font-body text-label-sm text-light-on-surface-variant">
                        Mencatat login, perubahan akun staf, sinkronisasi katalog &amp; tema, validasi order, serta aksi pengunjung.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {confirmClearAnalytics === 'logs' ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-body text-[11px] text-light-error">
                            Kosongkan seluruh log aktivitas?
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmClearAnalytics(null);
                              void clearAnalyticsData('logs');
                            }}
                            className="px-2.5 py-1 rounded-full bg-light-error text-light-on-error font-body text-[11px] whitespace-nowrap"
                          >
                            Ya, Kosongkan
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearAnalytics(null)}
                            className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-[11px] whitespace-nowrap"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmClearAnalytics('logs')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            delete_sweep
                          </span>
                          <span>Bersihkan Log</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Filter Chips & Search */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {(
                        [
                          { id: 'all', label: 'Semua' },
                          { id: 'admin_team', label: 'Admin & Tim' },
                          { id: 'order', label: 'Pesanan' },
                          { id: 'catalog', label: 'Katalog & Tema' },
                          { id: 'visitor', label: 'Pengunjung' },
                        ] as { id: LogFilterCategory; label: string }[]
                      ).map((cat) => {
                        const isAct = logCategoryFilter === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setLogCategoryFilter(cat.id)}
                            className={`shrink-0 px-3 py-1 rounded-full font-body text-label-sm whitespace-nowrap transition-colors ${
                              isAct
                                ? 'bg-light-primary text-light-on-primary shadow-sm'
                                : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant hover:text-light-on-surface'
                            }`}
                          >
                            {cat.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="relative w-full sm:w-64">
                      <span
                        className="material-symbols-outlined text-[16px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      >
                        search
                      </span>
                      <input
                        type="search"
                        value={logSearchQuery}
                        onChange={(e) => setLogSearchQuery(e.target.value)}
                        placeholder="Cari aktor, aksi, IP, atau negara..."
                        className="w-full h-9 pl-9 pr-3 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-body text-label-sm text-light-on-surface focus:outline-none focus:border-light-primary"
                      />
                    </div>
                  </div>

                  {filteredLogs.length === 0 ? (
                    <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/50 p-6 text-center font-body text-label-sm text-light-on-surface-variant">
                      Belum ada catatan aktivitas yang cocok dengan filter ini.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 max-h-96 overflow-y-auto pr-0.5">
                      {filteredLogs.map((log) => {
                        const meta = catBadgeMap[log.category] || catBadgeMap.admin;
                        return (
                          <article
                            key={log.id}
                            className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`px-2 py-0.5 rounded-full font-body text-[11px] ${meta.cls}`}>
                                  {meta.label}
                                </span>
                                <p className="font-body text-label-lg text-light-on-surface font-medium">
                                  {log.action}
                                </p>
                                {log.target && (
                                  <span className="font-mono text-[11px] text-light-on-surface-variant">
                                    #{log.target}
                                  </span>
                                )}
                              </div>
                              <p className="font-body text-label-sm text-light-on-surface mt-0.5">
                                {log.detail}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5 text-[11px] text-light-on-surface-variant">
                                <span className="font-body">
                                  {log.actor} · {log.actorRole}
                                </span>
                                {(log.ipAddress || log.country) && (
                                  <>
                                    <span className="inline-flex items-center gap-1 font-mono tabular-nums text-light-on-surface">
                                      <span className="material-symbols-outlined text-[12px] text-light-primary" aria-hidden="true">
                                        router
                                      </span>
                                      <span>{log.ipAddress || 'Tidak diketahui'}</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 font-body text-light-on-surface">
                                      <span className="material-symbols-outlined text-[12px] text-light-primary" aria-hidden="true">
                                        public
                                      </span>
                                      <span>{formatCountryLabel(log.country, log.countryCode)}</span>
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                            <span className="font-mono text-[11px] text-light-on-surface-variant shrink-0 tabular-nums">
                              {log.createdAt}
                            </span>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            );
          })()}

          {/* TAB 0B: Laporan Penjualan Global (Toko Utama + Kasir POS + Semua Mitra) */}
          {activeTab === 'sales-report' && <GlobalSalesReportPanel />}

          {/* TAB 0C: Browser WhatsApp Web & Balqis Customer Care / Sales / Kasir Non-Tunai */}
          {activeTab === 'whatsapp' && <WhatsAppAdminPanel />}

          {/* TAB 1: Pesanan, Validasi & Pengaturan Booking Private Fitting */}
          {activeTab === 'orders' && (
            <section className="flex flex-col gap-3">
              {/* Pengaturan Booking Private Fitting */}
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3.5 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-body text-title-md text-light-on-surface">
                      Pengaturan Booking Private Fitting &amp; Jadwal
                    </h2>
                    <p className="font-body text-[11px] text-light-on-surface-variant">
                      Aktifkan/nonaktifkan booking Private Fitting, atur nominal DP, tanggal, dan jam sesi fitting.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {bookSaved && (
                      <span className="px-2 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm">
                        Tersimpan
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate('booking')}
                      className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant font-body text-label-sm hover:border-light-primary"
                    >
                      Lihat Halaman Booking
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-label-sm text-light-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bookPrivateFittingEnabled}
                      onChange={(e) => setBookPrivateFittingEnabled(e.target.checked)}
                      className="rounded text-light-primary focus:ring-light-primary"
                    />
                    <span className="font-semibold">
                      Private Fitting: {bookPrivateFittingEnabled ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </label>
                  <label className="inline-flex items-center gap-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-label-sm text-light-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bookCustomCakeEnabled}
                      onChange={(e) => setBookCustomCakeEnabled(e.target.checked)}
                      className="rounded text-light-primary focus:ring-light-primary"
                    />
                    <span>Custom Cake Aktif</span>
                  </label>
                  <label className="inline-flex items-center gap-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-label-sm text-light-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bookJastipPonyEnabled}
                      onChange={(e) => setBookJastipPonyEnabled(e.target.checked)}
                      className="rounded text-light-primary focus:ring-light-primary"
                    />
                    <span>Jastip Pony Aktif</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <div className="flex flex-col gap-1">
                    <label className="font-body text-[11px] font-medium text-light-on-surface-variant">
                      Nominal DP Booking (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={bookDpAmount}
                      onChange={(e) => setBookDpAmount(e.target.value)}
                      placeholder="150000"
                      className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-body text-[11px] font-medium text-light-on-surface-variant">
                      Lokasi Private Fitting
                    </label>
                    <input
                      type="text"
                      value={bookLocationNote}
                      onChange={(e) => setBookLocationNote(e.target.value)}
                      placeholder="Lounge Private Fitting Bunawan Atelier, Jakarta"
                      className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-body text-[11px] font-medium text-light-on-surface-variant">
                      Pesan Jika Ditutup Admin
                    </label>
                    <input
                      type="text"
                      value={bookClosedMessage}
                      onChange={(e) => setBookClosedMessage(e.target.value)}
                      placeholder="Pesan ketika booking sedang ditutup..."
                      className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                  </div>
                </div>

                {/* Dates Manager */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-2.5 flex flex-col gap-2">
                    <p className="font-body text-label-sm font-semibold text-light-on-surface">
                      Tanggal Slot Fitting ({bookDates.filter((d) => d.enabled).length} Aktif)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {bookDates.map((d) => (
                        <div
                          key={d.id}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-body text-[11px] ${
                            d.enabled
                              ? 'bg-light-primary/10 border-light-primary text-light-on-surface'
                              : 'bg-light-surface-container-high border-light-outline-variant text-light-on-surface-variant opacity-70'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setBookDates((prev) =>
                                prev.map((x) =>
                                  x.id === d.id ? { ...x, enabled: !x.enabled } : x
                                )
                              )
                            }
                            className="font-medium"
                            title="Klik untuk aktif/nonaktifkan tanggal"
                          >
                            {d.day}, {d.date} {d.enabled ? '' : '(Off)'}
                          </button>
                          <button
                            type="button"
                            aria-label={`Hapus tanggal ${d.date}`}
                            onClick={() =>
                              setBookDates((prev) => prev.filter((x) => x.id !== d.id))
                            }
                            className="text-light-error hover:opacity-80"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={bookNewDay}
                        onChange={(e) => setBookNewDay(e.target.value)}
                        placeholder="Hari (Jum)"
                        className="w-24 rounded-md bg-light-surface-container-low border border-light-outline-variant px-2 py-1 font-body text-label-sm focus:border-light-primary focus:outline-none"
                      />
                      <input
                        type="text"
                        value={bookNewDate}
                        onChange={(e) => setBookNewDate(e.target.value)}
                        placeholder="Tgl (20 Des)"
                        className="flex-1 min-w-0 rounded-md bg-light-surface-container-low border border-light-outline-variant px-2 py-1 font-body text-label-sm focus:border-light-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const dayVal = bookNewDay.trim() || 'Hari';
                          const dateVal = bookNewDate.trim();
                          if (!dateVal) return;
                          setBookDates((prev) => [
                            ...prev,
                            {
                              id: `slot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                              day: dayVal,
                              date: dateVal,
                              enabled: true,
                            },
                          ]);
                          setBookNewDay('');
                          setBookNewDate('');
                        }}
                        className="px-2.5 py-1 rounded-md bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0"
                      >
                        + Tanggal
                      </button>
                    </div>
                  </div>

                  {/* Times Manager */}
                  <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-2.5 flex flex-col gap-2">
                    <p className="font-body text-label-sm font-semibold text-light-on-surface">
                      Jam Sesi Tersedia ({bookTimes.length} Slot)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {bookTimes.map((tm) => (
                        <div
                          key={tm}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-light-primary/10 border border-light-primary/50 font-body text-[11px] tabular-nums text-light-on-surface"
                        >
                          <span>{tm}</span>
                          <button
                            type="button"
                            aria-label={`Hapus jam ${tm}`}
                            onClick={() =>
                              setBookTimes((prev) => prev.filter((item) => item !== tm))
                            }
                            className="text-light-error hover:opacity-80"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={bookNewTime}
                        onChange={(e) => setBookNewTime(e.target.value)}
                        placeholder="Jam sesi (mis. 19:00 WIB)"
                        className="flex-1 min-w-0 rounded-md bg-light-surface-container-low border border-light-outline-variant px-2 py-1 font-body text-label-sm focus:border-light-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const tVal = bookNewTime.trim();
                          if (!tVal) return;
                          if (!bookTimes.includes(tVal)) {
                            setBookTimes((prev) => [...prev, tVal]);
                          }
                          setBookNewTime('');
                        }}
                        className="px-2.5 py-1 rounded-md bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0"
                      >
                        + Jam
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      updateBookingSettings({
                        privateFittingEnabled: bookPrivateFittingEnabled,
                        customCakeEnabled: bookCustomCakeEnabled,
                        jastipPonyEnabled: bookJastipPonyEnabled,
                        dpAmount: Math.max(0, Number(bookDpAmount) || 0),
                        availableDates: bookDates,
                        availableTimes: bookTimes,
                        locationNote: bookLocationNote.trim() || 'Lounge Private Fitting Bunawan Atelier, Jakarta',
                        closedMessage:
                          bookClosedMessage.trim() ||
                          'Booking Private Fitting saat ini sedang ditutup sementara oleh Admin.',
                      });
                      setBookSaved(true);
                      showToast('Pengaturan booking Private Fitting disimpan');
                      window.setTimeout(() => setBookSaved(false), 2200);
                    }}
                    className="px-4 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm shadow-sm hover:opacity-95"
                  >
                    Simpan Pengaturan Booking
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {(['Semua', 'Booking', 'Lunas'] as OrderFilter[]).map((f) => {
                  const isAct = f === orderFilter;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setOrderFilter(f)}
                      className={`shrink-0 px-3.5 py-1.5 rounded-full font-body text-label-lg transition-colors duration-state-change ${
                        isAct
                          ? 'bg-light-primary text-light-on-primary shadow-sm'
                          : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
                      }`}
                    >
                      {f}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:gap-4">
                {filteredOrders.map((o) => {
                  const isLunas = o.status === 'Lunas';
                return (
                  <article
                    key={o.id}
                    className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 shadow-sm flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-mono-sm text-light-primary">{o.id}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-body text-label-sm ${
                          isLunas
                            ? 'bg-light-primary text-light-on-primary'
                            : 'bg-champagne-cream text-on-champagne-cream'
                        }`}
                      >
                        {o.status}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5">
                      <h2 className="font-body text-title-md text-light-on-surface">{o.name}</h2>
                      <p className="font-body text-label-sm text-light-on-surface-variant tabular-nums">
                        WA: {o.wa} • {o.email}
                      </p>
                      <p className="font-body text-label-sm text-light-on-surface-variant">
                        {o.address}
                      </p>
                      {o.note && (
                        <div className="mt-1 rounded-md bg-champagne-cream/40 border border-light-outline-variant/50 px-2.5 py-1.5 flex items-start gap-1.5">
                          <span
                            className="material-symbols-outlined text-[15px] text-light-primary shrink-0 mt-0.5"
                            aria-hidden="true"
                          >
                            sticky_note_2
                          </span>
                          <p className="font-body text-label-sm text-light-on-surface whitespace-pre-line">
                            <strong className="font-semibold">Catatan:</strong> {o.note}
                          </p>
                        </div>
                      )}
                      {typeof o.locationLat === 'number' && typeof o.locationLng === 'number' && (
                        <div className="mt-1.5 flex flex-col gap-2">
                          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="material-symbols-outlined text-[15px] text-light-primary shrink-0"
                                aria-hidden="true"
                              >
                                location_on
                              </span>
                              <span className="font-mono text-[11px] text-light-on-surface tabular-nums truncate">
                                {o.locationLat.toFixed(6)}, {o.locationLng.toFixed(6)}
                              </span>
                              {typeof o.locationAccuracy === 'number' && (
                                <span className="font-body text-[10px] text-light-on-surface-variant tabular-nums shrink-0">
                                  (±{o.locationAccuracy}m)
                                </span>
                              )}
                              {o.locationSource && (
                                <span className="font-body text-[10px] text-light-primary shrink-0">
                                  · {o.locationSource === 'gps' ? 'GPS Perangkat' : 'Pin Peta'}
                                  {o.locationCapturedAt ? ` (${o.locationCapturedAt})` : ''}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedOrderMapId((prev) => (prev === o.id ? null : o.id))
                                }
                                className="px-2 py-0.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-[10px] whitespace-nowrap hover:border-light-primary transition-colors"
                              >
                                {expandedOrderMapId === o.id ? 'Tutup Peta' : 'Lihat Peta'}
                              </button>
                              <a
                                href={`https://www.openstreetmap.org/?mlat=${o.locationLat}&mlon=${o.locationLng}#map=17/${o.locationLat}/${o.locationLng}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2 py-0.5 rounded-full bg-light-primary/15 text-light-primary font-body text-[10px] whitespace-nowrap hover:bg-light-primary hover:text-light-on-primary transition-colors"
                              >
                                Buka OSM
                              </a>
                            </div>
                          </div>
                          {expandedOrderMapId === o.id && (
                            <OpenSourceMap
                              trips={[]}
                              pickPinCoords={{ lat: o.locationLat, lng: o.locationLng }}
                              pickPinLabel={o.name}
                              heightClass="h-48 min-h-[192px]"
                              hideLayerSwitcher
                            />
                          )}
                        </div>
                      )}
                    </div>

                    <div className="rounded-md bg-light-surface-container-low p-2 flex flex-col gap-1">
                      <p className="font-body text-label-sm text-light-primary">Detail Pesanan:</p>
                      {o.items.map((it, i) => (
                        <p key={i} className="font-body text-body-md text-light-on-surface">
                          • {it}
                        </p>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-md bg-light-surface-container-low px-2.5 py-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="material-symbols-outlined text-[16px] text-light-primary shrink-0"
                          aria-hidden="true"
                        >
                          receipt
                        </span>
                        <span className="font-body text-label-sm text-light-on-surface truncate">
                          {o.proof}
                        </span>
                      </div>
                      <span className="font-body text-label-sm text-light-on-surface-variant shrink-0">
                        {o.payment}
                      </span>
                    </div>

                    <footer className="pt-1 border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-2">
                      <p className="font-body text-label-lg text-light-primary tabular-nums">
                        {formatRp(o.total)}
                      </p>
                      <div className="flex items-center gap-1.5">
                        {isLunas ? (
                          <span className="inline-flex items-center gap-1 font-body text-label-sm text-light-primary">
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              verified
                            </span>
                            Lunas
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => validateOrderPayment(o.id)}
                            className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container transition-colors"
                          >
                            Validasi → Lunas
                          </button>
                        )}
                        {confirmDeleteKey === `order-${o.id}` ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                deleteOrder(o.id);
                                setConfirmDeleteKey(null);
                              }}
                              className="px-2 py-1 rounded-full bg-light-error text-light-on-error font-body text-label-sm"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-2 py-1 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(`order-${o.id}`)}
                            aria-label={`Hapus pesanan ${o.id}`}
                            className="px-2.5 py-1 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm hover:opacity-90"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </footer>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 2: Manajemen Produk & Pengaturan Hot Categories */}
        {activeTab === 'products' && (
          <section className="flex flex-col gap-3">
            {/* Switcher Produk & Stok vs Detil Cabang */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-2">
              <div className="inline-flex items-center gap-1 p-0.5 rounded-full bg-light-surface-container-high">
                <button
                  type="button"
                  onClick={() => setProductSubView('products')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-body text-label-sm font-semibold transition-colors ${
                    productSubView === 'products'
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    inventory_2
                  </span>
                  <span>Produk &amp; Stok Cabang</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProductSubView('branches')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-body text-label-sm font-semibold transition-colors ${
                    productSubView === 'branches'
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    storefront
                  </span>
                  <span>Ringkasan Stok Cabang ({branches.length})</span>
                </button>
              </div>
              <span className="font-body text-[11px] text-light-on-surface-variant px-1">
                {branches.filter((b) => b.active).length} cabang aktif · Total stok tersinkron otomatis
              </span>
            </div>

            {productSubView === 'branches' ? (
              <BranchDetailsPanel />
            ) : (
            <>
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-body text-title-md text-light-on-surface">
                  Pengaturan Hot Categories
                </h2>
                <span className="font-body text-label-sm text-light-primary">Tampil di Etalase</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {hotCategories.map((hc) => (
                  <button
                    key={hc.id}
                    type="button"
                    onClick={() => toggleHotCategory(hc.id)}
                    className={`px-2.5 py-1 rounded-full font-body text-label-sm transition-colors duration-state-change ${
                      hc.active
                        ? 'bg-light-primary text-light-on-primary shadow-sm'
                        : 'bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant'
                    }`}
                  >
                    {hc.active ? '★ ' : ''}
                    {hc.adminLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Pembuatan Voucher Diskon Produk */}
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-body text-title-md text-light-on-surface">
                    Voucher Diskon Produk
                  </h2>
                  <p className="font-body text-[11px] text-light-on-surface-variant">
                    Buat kode voucher diskon persentase atau potongan Rp yang bisa langsung dipakai pelanggan di Keranjang.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {canAccessTab('marketing') && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('marketing')}
                      className="px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-[11px] font-semibold hover:opacity-90"
                    >
                      Buka Manajemen Marketing
                    </button>
                  )}
                  <span className="font-body text-label-sm text-light-primary tabular-nums">
                    {discountVouchers.filter((v) => v.active).length} Aktif / {discountVouchers.length} Total
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={newVoucherCode}
                  onChange={(e) => setNewVoucherCode(e.target.value.toUpperCase())}
                  placeholder="Kode (mis. ATELIER20)"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface uppercase focus:border-light-primary focus:outline-none"
                />
                <input
                  type="text"
                  value={newVoucherTitle}
                  onChange={(e) => setNewVoucherTitle(e.target.value)}
                  placeholder="Judul promo (mis. Diskon Spesial Live)"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
                <select
                  value={newVoucherType}
                  onChange={(e) => setNewVoucherType(e.target.value as VoucherDiscountType)}
                  aria-label="Tipe diskon voucher"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                >
                  <option value="percent">Persentase (%)</option>
                  <option value="fixed">Nominal Tetap (Rp)</option>
                </select>
                <input
                  type="number"
                  min={1}
                  value={newVoucherValue}
                  onChange={(e) => setNewVoucherValue(e.target.value)}
                  placeholder={newVoucherType === 'percent' ? 'Nilai (%)' : 'Nilai Potongan (Rp)'}
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="number"
                  min={0}
                  value={newVoucherMinSubtotal}
                  onChange={(e) => setNewVoucherMinSubtotal(e.target.value)}
                  placeholder="Min. belanja Rp (0 = bebas)"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                />
                <input
                  type="number"
                  min={0}
                  value={newVoucherMaxDiscount}
                  onChange={(e) => setNewVoucherMaxDiscount(e.target.value)}
                  placeholder="Maks. diskon Rp (0 = tanpa batas)"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                />
                <input
                  type="text"
                  value={newVoucherExpiresAt}
                  onChange={(e) => setNewVoucherExpiresAt(e.target.value)}
                  placeholder="Masa berlaku (mis. s/d 31 Des)"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newVoucherDesc}
                  onChange={(e) => setNewVoucherDesc(e.target.value)}
                  placeholder="Catatan voucher (opsional)"
                  className="flex-1 min-w-0 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const cleanCode = newVoucherCode.trim().toUpperCase().replace(/\s+/g, '');
                    const numericVal = Number(newVoucherValue) || 0;
                    if (!cleanCode) {
                      setVoucherError('Masukkan kode voucher terlebih dahulu.');
                      return;
                    }
                    if (numericVal <= 0) {
                      setVoucherError('Nilai potongan harus lebih dari 0.');
                      return;
                    }
                    if (newVoucherType === 'percent' && numericVal > 100) {
                      setVoucherError('Diskon persentase maksimal 100%.');
                      return;
                    }
                    setVoucherError(null);
                    addDiscountVoucher({
                      code: cleanCode,
                      title: newVoucherTitle.trim() || `Promo ${cleanCode}`,
                      discountType: newVoucherType,
                      discountValue: numericVal,
                      minSubtotal: Math.max(0, Number(newVoucherMinSubtotal) || 0),
                      maxDiscount: Math.max(0, Number(newVoucherMaxDiscount) || 0),
                      expiresAt: newVoucherExpiresAt.trim() || 'Berlaku Selama Promo',
                      description: newVoucherDesc.trim() || undefined,
                      active: true,
                    });
                    setNewVoucherCode('');
                    setNewVoucherTitle('');
                    setNewVoucherValue('15');
                    setNewVoucherMinSubtotal('0');
                    setNewVoucherMaxDiscount('0');
                    setNewVoucherExpiresAt('');
                    setNewVoucherDesc('');
                    showToast(`Voucher ${cleanCode} berhasil dibuat`);
                  }}
                  className="px-4 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm shadow-sm hover:opacity-95 shrink-0"
                >
                  + Buat Voucher Diskon
                </button>
              </div>

              {voucherError && (
                <p className="font-body text-label-sm text-light-error">{voucherError}</p>
              )}

              {discountVouchers.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                  {discountVouchers.map((v) => (
                    <div
                      key={v.id}
                      className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-mono-sm font-semibold text-light-primary">
                            {v.code}
                          </span>
                          <span className="font-body text-label-sm font-semibold text-light-on-surface tabular-nums">
                            {v.discountType === 'percent'
                              ? `-${v.discountValue}%`
                              : `-${formatRp(v.discountValue)}`}
                          </span>
                        </div>
                        <p className="font-body text-[11px] text-light-on-surface truncate">
                          {v.title}
                        </p>
                        <p className="font-body text-[10px] text-light-on-surface-variant truncate">
                          {v.minSubtotal > 0 ? `Min. ${formatRp(v.minSubtotal)}` : 'Tanpa minimum'}
                          {(v.maxDiscount ?? 0) > 0 && v.discountType === 'percent'
                            ? ` · Maks. ${formatRp(v.maxDiscount ?? 0)}`
                            : ''}
                          {v.expiresAt ? ` · ${v.expiresAt}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleDiscountVoucher(v.id)}
                          className={`px-2 py-0.5 rounded-full font-body text-[11px] ${
                            v.active
                              ? 'bg-light-primary text-light-on-primary'
                              : 'bg-light-surface-container-high text-light-on-surface-variant'
                          }`}
                        >
                          {v.active ? 'Aktif' : 'Nonaktif'}
                        </button>
                        {confirmDeleteKey === `vch-${v.id}` ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                deleteDiscountVoucher(v.id);
                                setConfirmDeleteKey(null);
                              }}
                              className="px-2 py-0.5 rounded-full bg-light-error text-light-on-error font-body text-[11px]"
                            >
                              Ya
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-2 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-[11px]"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(`vch-${v.id}`)}
                            className="px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-[11px]"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
              <h2 className="font-body text-title-md text-light-on-surface">Tambah Produk Baru</h2>
              <div className="flex flex-col gap-2">
                <input
                  type="text"
                  value={newProdName}
                  onChange={(e) => setNewProdName(e.target.value)}
                  placeholder="Nama produk (mis. Bando Mutiara Lavender)"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={newProdCat}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setNewProdCat(nextCat);
                      setNewProdSub(getSubOptions(nextCat)[0] || 'Semua');
                    }}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    <option value="Aksesoris Lainnya">Aksesoris Lainnya</option>
                    <option value="Pakaian">Pakaian</option>
                    <option value="Tas">Tas</option>
                    <option value="Sepatu">Sepatu</option>
                    <option value="Kecantikan">Kecantikan</option>
                    <option value="Food & Cake">Food &amp; Cake</option>
                    <option value="Jastip Pony">Jastip Pony</option>
                  </select>
                  <select
                    value={newProdSub}
                    onChange={(e) => setNewProdSub(e.target.value)}
                    aria-label="Sub-kategori Produk"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    {getSubOptions(newProdCat).map((subOpt) => (
                      <option key={subOpt} value={subOpt}>
                        Sub: {subOpt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    value={newProdPrice}
                    onChange={(e) => setNewProdPrice(e.target.value)}
                    placeholder="Harga (Rp)"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                  />
                  <input
                    type="number"
                    value={newProdStock}
                    onChange={(e) => setNewProdStock(e.target.value)}
                    placeholder="Stok (mis. 10)"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newProdSku}
                    onChange={(e) => setNewProdSku(e.target.value)}
                    placeholder="Kode SKU (opsional)"
                    className="col-span-2 sm:col-span-1 w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                {/* Alokasi Stok Awal per Cabang */}
                {branches.length > 0 && (
                  <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/80 p-2.5 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-body text-label-sm font-semibold text-light-primary inline-flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          storefront
                        </span>
                        <span>Stok per Cabang (Opsional)</span>
                      </p>
                      <span className="font-body text-[11px] text-light-on-surface-variant tabular-nums">
                        Total:{' '}
                        {branches.some((b) => (newProdBranchStocks[b.id] || '').trim() !== '')
                          ? branches.reduce(
                              (sum, b) => sum + Math.max(0, Math.floor(Number(newProdBranchStocks[b.id]) || 0)),
                              0
                            )
                          : Number(newProdStock) || 10}{' '}
                        pcs
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {branches.map((b) => (
                        <label key={b.id} className="flex flex-col gap-0.5">
                          <span className="font-body text-[10px] text-light-on-surface-variant truncate">
                            {b.name} ({b.code})
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={newProdBranchStocks[b.id] ?? ''}
                            onChange={(e) =>
                              setNewProdBranchStocks((prev) => ({
                                ...prev,
                                [b.id]: e.target.value,
                              }))
                            }
                            placeholder={b.isMain ? newProdStock || '10' : '0'}
                            className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-2 py-1 font-body text-label-sm text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {/* Detail Produk Lengkap */}
                <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/80 p-2.5 flex flex-col gap-2">
                  <p className="font-body text-label-sm font-semibold text-light-primary">
                    Detail &amp; Spesifikasi Produk
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newProdVariants}
                      onChange={(e) => setNewProdVariants(e.target.value)}
                      placeholder="Varian / Warna / Ukuran (pisahkan koma)"
                      className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newProdEdition}
                      onChange={(e) => setNewProdEdition(e.target.value)}
                      placeholder="Label Edisi (mis. Edisi Terbatas · Kurasi Paris)"
                      className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newProdMaterial}
                      onChange={(e) => setNewProdMaterial(e.target.value)}
                      placeholder="Bahan / Material (mis. Sutra Organza, Kulit Asli)"
                      className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newProdDimensions}
                      onChange={(e) => setNewProdDimensions(e.target.value)}
                      placeholder="Ukuran / Dimensi / Berat (mis. 24x16x8 cm · 450gr)"
                      className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={newProdCareNote}
                    onChange={(e) => setNewProdCareNote(e.target.value)}
                    placeholder="Kelengkapan / Catatan Perawatan (mis. Include Dustbag & Box Eksklusif)"
                    className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                  <textarea
                    rows={3}
                    value={newProdDesc}
                    onChange={(e) => setNewProdDesc(e.target.value)}
                    placeholder="Deskripsi detail produk: jelaskan model, keunggulan, detail bahan, rasa/aroma, atau catatan pre-order..."
                    className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                  <label
                    htmlFor="new-prod-img"
                    className={`py-2 px-3 rounded-md bg-champagne-cream text-on-champagne-cream font-body text-label-sm text-center truncate ${
                      newProdImages.length >= MAX_PRODUCT_IMAGES
                        ? 'opacity-50 cursor-not-allowed'
                        : 'cursor-pointer hover:opacity-90'
                    }`}
                  >
                    <span>
                      📷{' '}
                      {newProdImages.length >= MAX_PRODUCT_IMAGES
                        ? `Maks. ${MAX_PRODUCT_IMAGES}/${MAX_PRODUCT_IMAGES} Foto`
                        : `${newProdImgLabel} (${newProdImages.length}/${MAX_PRODUCT_IMAGES})`}
                    </span>
                    <input
                      id="new-prod-img"
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={newProdImages.length >= MAX_PRODUCT_IMAGES}
                      className="hidden"
                      onChange={(e) => {
                        const inputEl = e.currentTarget;
                        appendProductImagesFromFiles(
                          inputEl.files,
                          newProdImages,
                          (next, focusIdx) => {
                            setNewProdImages(next);
                            setNewProdImg(next[0]);
                            setNewProdActiveImgIdx(focusIdx);
                            setNewProdImgLabel(
                              next.length >= MAX_PRODUCT_IMAGES
                                ? 'Foto Lengkap'
                                : 'Tambah Foto'
                            );
                            setNewProdPreviewScale('scale-fit');
                          }
                        );
                        inputEl.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setNewProdShowcase((v) => !v)}
                    className={`py-2 px-3 rounded-md border font-body text-label-sm transition-colors ${
                      newProdShowcase
                        ? 'bg-champagne-cream/85 border-light-primary text-on-champagne-cream font-semibold'
                        : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface-variant'
                    }`}
                  >
                    {newProdShowcase ? '★ Tampil di Showcase & Komentar' : '☆ Jadikan Produk Showcase (Opsional)'}
                  </button>
                </div>

                {newProdImages.length > 0 && (() => {
                  const safeNewIdx = Math.min(newProdActiveImgIdx, newProdImages.length - 1);
                  const activeNewUrl = newProdImages[safeNewIdx];
                  return (
                    <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-2.5 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-body text-[11px] font-medium text-light-on-surface">
                          Foto Produk ({newProdImages.length}/{MAX_PRODUCT_IMAGES}) • Bergulir di katalog
                        </span>
                        <span className="font-body text-[10px] text-light-on-surface-variant">
                          Ketuk foto untuk edit/putar
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {Array.from({ length: MAX_PRODUCT_IMAGES }).map((_, slotIdx) => {
                          const slotUrl = newProdImages[slotIdx];
                          const isSelected = slotIdx === safeNewIdx && !!slotUrl;
                          if (!slotUrl) {
                            return (
                              <label
                                key={`new-slot-empty-${slotIdx}`}
                                htmlFor="new-prod-img"
                                className="cursor-pointer h-20 rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container-high flex flex-col items-center justify-center gap-0.5 text-light-on-surface-variant transition-colors"
                              >
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                  add_photo_alternate
                                </span>
                                <span className="font-body text-[10px]">Foto {slotIdx + 1}</span>
                              </label>
                            );
                          }
                          return (
                            <div
                              key={`new-slot-${slotIdx}-${slotUrl.slice(0, 24)}`}
                              className={`relative h-20 rounded-md overflow-hidden border-2 bg-light-surface-container-high transition-colors ${
                                isSelected
                                  ? 'border-light-primary shadow-sm'
                                  : 'border-light-outline-variant/60'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setNewProdActiveImgIdx(slotIdx)}
                                className="w-full h-full flex items-center justify-center p-1"
                              >
                                {isSafeMediaUrl(slotUrl) && (
                                  <img
                                    src={slotUrl}
                                    alt={`Foto produk ${slotIdx + 1}`}
                                    className="w-full h-full object-contain rounded-sm"
                                  />
                                )}
                              </button>
                              <span
                                className={`absolute top-1 left-1 px-1.5 py-0.5 rounded font-body text-[9px] font-semibold pointer-events-none ${
                                  slotIdx === 0
                                    ? 'bg-light-primary text-light-on-primary'
                                    : 'bg-black/55 text-white'
                                }`}
                              >
                                {slotIdx === 0 ? 'Utama' : `#${slotIdx + 1}`}
                              </span>
                              <button
                                type="button"
                                aria-label={`Hapus foto ${slotIdx + 1}`}
                                onClick={() => {
                                  const next = newProdImages.filter((_, i) => i !== slotIdx);
                                  setNewProdImages(next);
                                  setNewProdImg(next[0]);
                                  setNewProdActiveImgIdx((prev) =>
                                    Math.max(0, Math.min(prev, next.length - 1))
                                  );
                                  if (next.length === 0) setNewProdImgLabel('Upload Foto (Maks. 3)');
                                  else setNewProdImgLabel('Tambah Foto');
                                }}
                                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-light-error text-white flex items-center justify-center text-[12px] leading-none shadow"
                              >
                                ×
                              </button>
                              {slotIdx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = [
                                      slotUrl,
                                      ...newProdImages.filter((_, i) => i !== slotIdx),
                                    ];
                                    setNewProdImages(next);
                                    setNewProdImg(next[0]);
                                    setNewProdActiveImgIdx(0);
                                  }}
                                  className="absolute bottom-1 left-1 right-1 mx-auto w-fit px-1.5 py-0.5 rounded bg-light-surface/90 text-light-primary font-body text-[9px] font-semibold shadow-sm"
                                >
                                  Jadikan Utama
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {activeNewUrl && isSafeMediaUrl(activeNewUrl) && (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-light-outline-variant/40">
                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleRotateCatalogPhoto(activeNewUrl, -90, (rotated) => {
                                    const next = newProdImages.map((u, i) =>
                                      i === safeNewIdx ? rotated : u
                                    );
                                    setNewProdImages(next);
                                    setNewProdImg(next[0]);
                                  })
                                }
                                className="px-2 py-1 rounded bg-light-surface-container-high hover:bg-light-primary-container/40 font-body text-[11px] text-light-on-surface inline-flex items-center gap-1"
                              >
                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                  rotate_left
                                </span>
                                <span>-90°</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleRotateCatalogPhoto(activeNewUrl, 90, (rotated) => {
                                    const next = newProdImages.map((u, i) =>
                                      i === safeNewIdx ? rotated : u
                                    );
                                    setNewProdImages(next);
                                    setNewProdImg(next[0]);
                                  })
                                }
                                className="px-2 py-1 rounded bg-light-surface-container-high hover:bg-light-primary-container/40 font-body text-[11px] text-light-on-surface inline-flex items-center gap-1"
                              >
                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                  rotate_right
                                </span>
                                <span>+90°</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleRotateCatalogPhoto(activeNewUrl, 180, (rotated) => {
                                    const next = newProdImages.map((u, i) =>
                                      i === safeNewIdx ? rotated : u
                                    );
                                    setNewProdImages(next);
                                    setNewProdImg(next[0]);
                                  })
                                }
                                className="px-2 py-1 rounded bg-light-surface-container-high hover:bg-light-primary-container/40 font-body text-[11px] text-light-on-surface"
                              >
                                180°
                              </button>
                            </div>
                            <div className="inline-flex items-center gap-1 p-0.5 rounded bg-light-surface-container-high border border-light-outline-variant/60">
                              <button
                                type="button"
                                onClick={() => setNewProdPreviewScale('shrink-fit')}
                                className={`px-2 py-0.5 rounded font-body text-[10px] ${
                                  newProdPreviewScale === 'shrink-fit'
                                    ? 'bg-light-primary text-light-on-primary'
                                    : 'text-light-on-surface-variant'
                                }`}
                              >
                                Shrink to Fit
                              </button>
                              <button
                                type="button"
                                onClick={() => setNewProdPreviewScale('scale-fit')}
                                className={`px-2 py-0.5 rounded font-body text-[10px] ${
                                  newProdPreviewScale === 'scale-fit'
                                    ? 'bg-light-primary text-light-on-primary'
                                    : 'text-light-on-surface-variant'
                                }`}
                              >
                                Scale Max to Fit
                              </button>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setAdminPhotoPreview({
                                images: newProdImages,
                                initialIndex: safeNewIdx,
                                title: newProdName.trim() || 'Foto Produk Baru',
                              })
                            }
                            aria-label={`Perbesar pratinjau foto produk ${safeNewIdx + 1}`}
                            className="relative w-full h-40 rounded bg-light-surface-container-high border border-light-outline-variant/40 flex items-center justify-center p-1.5 overflow-hidden cursor-zoom-in"
                          >
                            <img
                              src={activeNewUrl}
                              alt={`Pratinjau foto produk ${safeNewIdx + 1}`}
                              className={`${getFrameScaleClass(newProdPreviewScale)} rounded`}
                            />
                            <span
                              className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-black/45 text-white flex items-center justify-center"
                              aria-hidden="true"
                            >
                              <span className="material-symbols-outlined text-[14px]">zoom_in</span>
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  );
                })()}

                {/* Ready / Pre-Order Selector for New Product */}
                <div className="flex items-center justify-between gap-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Ketersediaan:
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setNewProdAvail('ready')}
                      className={`px-3 py-1 rounded-full font-body text-label-sm transition-colors ${
                        newProdAvail === 'ready'
                          ? 'bg-light-primary text-light-on-primary shadow-sm'
                          : 'bg-light-surface-container-high text-light-on-surface-variant'
                      }`}
                    >
                      Ready
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewProdAvail('preorder')}
                      className={`px-3 py-1 rounded-full font-body text-label-sm transition-colors ${
                        newProdAvail === 'preorder'
                          ? 'bg-light-tertiary text-light-on-tertiary shadow-sm'
                          : 'bg-light-surface-container-high text-light-on-surface-variant'
                      }`}
                    >
                      Pre-order
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddProduct}
                  className="w-full py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors duration-state-change"
                >
                  + Tambah ke Etalase
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-body text-title-md text-light-on-surface">
                  Semua Produk ({products.length})
                </h3>
                <select
                  value={stockBranchFilter}
                  onChange={(e) => setStockBranchFilter(e.target.value)}
                  aria-label="Filter tampilan stok cabang"
                  className="rounded-full bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1 font-body text-[11px] text-light-on-surface focus:border-light-primary focus:outline-none"
                >
                  <option value="all">Stok: Semua Cabang</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                {canAccessTab('kasir-qr') && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('kasir-qr')}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold hover:opacity-95 whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      qr_code_scanner
                    </span>
                    <span>Kasir &amp; Cetak QR</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setProductSubView('branches')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-[11px] hover:opacity-90 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    storefront
                  </span>
                  <span>Kelola Cabang</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {products.map((p) => {
                const isPreorder = p.availability === 'preorder';
                const isEditing = editingProdId === p.id;
                return (
                  <article
                    key={p.id}
                    className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-2.5 shadow-sm flex flex-col gap-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="relative w-16 h-16 rounded-md shrink-0 bg-light-surface-container-low border border-light-outline-variant/40 flex items-center justify-center p-0.5 overflow-hidden">
                        <ProductPhotoCarousel
                          images={getProductImages(p)}
                          alt={p.name}
                          scaleClass={getFrameScaleClass(p.photoScaleMode)}
                          autoPlayMs={3200}
                          showDots={false}
                        />
                        {getProductImages(p).length > 1 && (
                          <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/60 text-white font-mono text-[9px] leading-tight tabular-nums">
                            {getProductImages(p).length}f
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-body text-label-sm text-light-primary truncate">
                            {p.catLabel}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => toggleProductShowcase(p.id)}
                              className={`px-2 py-0.5 rounded-full font-body text-label-sm ${
                                p.showcase
                                  ? 'bg-champagne-cream text-on-champagne-cream'
                                  : 'bg-light-surface-container-high text-light-on-surface-variant'
                              }`}
                            >
                              {p.showcase ? '★ Showcase' : 'Showcase'}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleProductActive(p.id)}
                              className={`px-2 py-0.5 rounded-full font-body text-label-sm ${
                                p.active
                                  ? 'bg-light-primary text-light-on-primary'
                                  : 'bg-light-surface-container-high text-light-on-surface-variant'
                              }`}
                            >
                              {p.active ? 'Aktif' : 'Nonaktif'}
                            </button>
                          </div>
                        </div>
                        <h4 className="font-body text-title-md text-light-on-surface truncate">
                          {p.name}
                        </h4>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <span className="font-body text-label-lg text-light-primary tabular-nums">
                            {formatRp(p.price)}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateProductStock(
                                  p.id,
                                  -1,
                                  stockBranchFilter !== 'all' ? stockBranchFilter : undefined
                                )
                              }
                              aria-label="Kurangi stok"
                              className="w-6 h-6 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface"
                            >
                              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                remove
                              </span>
                            </button>
                            <span className="font-body text-label-sm tabular-nums px-1">
                              {stockBranchFilter === 'all'
                                ? `Total: ${p.stock}`
                                : `Stok: ${getProductBranchStock(p, stockBranchFilter, branches)}`}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateProductStock(
                                  p.id,
                                  1,
                                  stockBranchFilter !== 'all' ? stockBranchFilter : undefined
                                )
                              }
                              aria-label="Tambah stok"
                              className="w-6 h-6 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center"
                            >
                              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                add
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Rincian Stok per Cabang */}
                    {branches.length > 0 && !isEditing && (
                      <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-light-outline-variant/40">
                        {(stockBranchFilter === 'all'
                          ? branches
                          : branches.filter((b) => b.id === stockBranchFilter)
                        ).map((b) => {
                          const qty = getProductBranchStock(p, b.id, branches);
                          return (
                            <div
                              key={b.id}
                              className={`rounded-md px-2 py-1 border flex items-center justify-between gap-1 ${
                                qty === 0
                                  ? 'bg-light-error-container/35 border-light-error/30'
                                  : 'bg-light-surface-container-low border-light-outline-variant/50'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="font-body text-[10px] font-semibold text-light-on-surface truncate">
                                  {b.code} · {b.name}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => updateProductBranchStock(p.id, b.id, -1, 'delta')}
                                  aria-label={`Kurangi stok ${p.name} di ${b.name}`}
                                  className="w-5 h-5 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface"
                                >
                                  <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                                    remove
                                  </span>
                                </button>
                                <span
                                  className={`font-mono text-[11px] font-semibold tabular-nums min-w-[1.4rem] text-center ${
                                    qty === 0 ? 'text-light-error' : 'text-light-on-surface'
                                  }`}
                                >
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateProductBranchStock(p.id, b.id, 1, 'delta')}
                                  aria-label={`Tambah stok ${p.name} di ${b.name}`}
                                  className="w-5 h-5 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center"
                                >
                                  <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                                    add
                                  </span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {isEditing && (
                      <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 p-2.5 flex flex-col gap-2">
                        <input
                          type="text"
                          value={editProdName}
                          onChange={(e) => setEditProdName(e.target.value)}
                          placeholder="Nama produk"
                          className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            value={editProdCat}
                            onChange={(e) => {
                              const nextCat = e.target.value;
                              setEditProdCat(nextCat);
                              setEditProdSub(getSubOptions(nextCat)[0] || 'Semua');
                            }}
                            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 py-1 font-body text-label-sm text-light-on-surface"
                          >
                            <option value="Aksesoris Lainnya">Aksesoris Lainnya</option>
                            <option value="Pakaian">Pakaian</option>
                            <option value="Tas">Tas</option>
                            <option value="Sepatu">Sepatu</option>
                            <option value="Kecantikan">Kecantikan</option>
                            <option value="Food & Cake">Food &amp; Cake</option>
                            <option value="Jastip Pony">Jastip Pony</option>
                          </select>
                          <select
                            value={editProdSub}
                            onChange={(e) => setEditProdSub(e.target.value)}
                            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 py-1 font-body text-label-sm text-light-on-surface"
                          >
                            {getSubOptions(editProdCat).map((subOpt) => (
                              <option key={subOpt} value={subOpt}>
                                Sub: {subOpt}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <input
                            type="number"
                            value={editProdPrice}
                            onChange={(e) => setEditProdPrice(e.target.value)}
                            placeholder="Harga"
                            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 py-1 font-body text-label-sm text-light-on-surface tabular-nums"
                          />
                          <input
                            type="number"
                            value={editProdStock}
                            onChange={(e) => setEditProdStock(e.target.value)}
                            placeholder="Stok"
                            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 py-1 font-body text-label-sm text-light-on-surface tabular-nums"
                          />
                          <input
                            type="text"
                            value={editProdSku}
                            onChange={(e) => setEditProdSku(e.target.value)}
                            placeholder="Kode SKU"
                            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 py-1 font-mono text-label-sm text-light-on-surface"
                          />
                        </div>
                        {branches.length > 0 && (
                          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/70 p-2 flex flex-col gap-1.5">
                            <p className="font-body text-[10px] font-semibold text-light-primary">
                              Edit Stok per Cabang (Total Otomatis:{' '}
                              {branches.reduce(
                                (sum, b) =>
                                  sum + Math.max(0, Math.floor(Number(editProdBranchStocks[b.id]) || 0)),
                                0
                              )}{' '}
                              pcs)
                            </p>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                              {branches.map((b) => (
                                <label key={b.id} className="flex flex-col gap-0.5">
                                  <span className="font-body text-[10px] text-light-on-surface-variant truncate">
                                    {b.name} ({b.code})
                                  </span>
                                  <input
                                    type="number"
                                    min={0}
                                    value={editProdBranchStocks[b.id] ?? '0'}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setEditProdBranchStocks((prev) => {
                                        const next = { ...prev, [b.id]: val };
                                        const sum = branches.reduce(
                                          (acc, br) =>
                                            acc + Math.max(0, Math.floor(Number(next[br.id]) || 0)),
                                          0
                                        );
                                        setEditProdStock(String(sum));
                                        return next;
                                      });
                                    }}
                                    className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-2 py-1 font-body text-label-sm text-light-on-surface tabular-nums"
                                  />
                                </label>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={editProdVariants}
                            onChange={(e) => setEditProdVariants(e.target.value)}
                            placeholder="Varian (pisahkan koma)"
                            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 py-1 font-body text-label-sm text-light-on-surface"
                          />
                          <input
                            type="text"
                            value={editProdEdition}
                            onChange={(e) => setEditProdEdition(e.target.value)}
                            placeholder="Label Edisi"
                            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 py-1 font-body text-label-sm text-light-on-surface"
                          />
                          <input
                            type="text"
                            value={editProdMaterial}
                            onChange={(e) => setEditProdMaterial(e.target.value)}
                            placeholder="Bahan / Material"
                            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 py-1 font-body text-label-sm text-light-on-surface"
                          />
                          <input
                            type="text"
                            value={editProdDimensions}
                            onChange={(e) => setEditProdDimensions(e.target.value)}
                            placeholder="Ukuran / Dimensi / Berat"
                            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 py-1 font-body text-label-sm text-light-on-surface"
                          />
                        </div>
                        <input
                          type="text"
                          value={editProdCareNote}
                          onChange={(e) => setEditProdCareNote(e.target.value)}
                          placeholder="Kelengkapan / Catatan Perawatan"
                          className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 py-1 font-body text-label-sm text-light-on-surface"
                        />
                        <textarea
                          rows={2}
                          value={editProdDesc}
                          onChange={(e) => setEditProdDesc(e.target.value)}
                          placeholder="Deskripsi lengkap produk"
                          className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 py-1 font-body text-label-sm text-light-on-surface"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor={`edit-prod-img-${p.id}`}
                            className={`py-1 px-2.5 rounded-full bg-champagne-cream/80 text-on-champagne-cream font-body text-label-sm truncate max-w-[200px] ${
                              editProdImages.length >= MAX_PRODUCT_IMAGES
                                ? 'opacity-50 cursor-not-allowed'
                                : 'cursor-pointer hover:opacity-90'
                            }`}
                          >
                            <span>
                              📷{' '}
                              {editProdImages.length >= MAX_PRODUCT_IMAGES
                                ? `Maks. ${MAX_PRODUCT_IMAGES}/${MAX_PRODUCT_IMAGES} Foto`
                                : `${editProdImgLabel} (${editProdImages.length}/${MAX_PRODUCT_IMAGES})`}
                            </span>
                            <input
                              id={`edit-prod-img-${p.id}`}
                              type="file"
                              accept="image/*"
                              multiple
                              disabled={editProdImages.length >= MAX_PRODUCT_IMAGES}
                              className="hidden"
                              onChange={(e) => {
                                const inputEl = e.currentTarget;
                                appendProductImagesFromFiles(
                                  inputEl.files,
                                  editProdImages,
                                  (next, focusIdx) => {
                                    setEditProdImages(next);
                                    setEditProdImg(next[0]);
                                    setEditProdActiveImgIdx(focusIdx);
                                    setEditProdImgLabel(
                                      next.length >= MAX_PRODUCT_IMAGES
                                        ? 'Foto Lengkap'
                                        : 'Tambah Foto'
                                    );
                                    setEditProdScale('scale-fit');
                                  }
                                );
                                inputEl.value = '';
                              }}
                            />
                          </label>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingProdId(null)}
                              className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const updatedBranchStocks = Object.fromEntries(
                                  branches.map((b) => [
                                    b.id,
                                    Math.max(0, Math.floor(Number(editProdBranchStocks[b.id]) || 0)),
                                  ])
                                );
                                const nextImages =
                                  editProdImages.length > 0
                                    ? editProdImages.slice(0, MAX_PRODUCT_IMAGES)
                                    : getProductImages(p);
                                updateProduct(p.id, {
                                  name: editProdName.trim() || p.name,
                                  catLabel: editProdCat,
                                  sub: editProdSub || 'Semua',
                                  sku: editProdSku.trim() || p.sku,
                                  price: Math.max(0, Number(editProdPrice) || p.price),
                                  stock: sumBranchStocks(
                                    updatedBranchStocks,
                                    branches,
                                    Math.max(0, Number(editProdStock) || 0)
                                  ),
                                  branchStocks: updatedBranchStocks,
                                  variants: parseVariantsInput(editProdVariants),
                                  material: editProdMaterial.trim() || undefined,
                                  dimensions: editProdDimensions.trim() || undefined,
                                  careNote: editProdCareNote.trim() || undefined,
                                  editionLabel: editProdEdition.trim() || undefined,
                                  desc: editProdDesc.trim() || p.desc,
                                  img: nextImages[0] || p.img,
                                  images: nextImages,
                                  photoScaleMode: editProdScale,
                                });
                                setEditingProdId(null);
                              }}
                              className="inline-flex items-center justify-center gap-1 px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm whitespace-nowrap"
                            >
                              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                save
                              </span>
                              <span>Simpan</span>
                            </button>
                          </div>
                        </div>

                        {(() => {
                          const editSlots =
                            editProdImages.length > 0 ? editProdImages : getProductImages(p);
                          const safeEditIdx = Math.min(
                            editProdActiveImgIdx,
                            Math.max(0, editSlots.length - 1)
                          );
                          const activeEditUrl = editSlots[safeEditIdx];
                          return (
                            <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-2 flex flex-col gap-2">
                              <div className="grid grid-cols-3 gap-1.5">
                                {Array.from({ length: MAX_PRODUCT_IMAGES }).map((_, slotIdx) => {
                                  const slotUrl = editSlots[slotIdx];
                                  const isSelected = slotIdx === safeEditIdx && !!slotUrl;
                                  if (!slotUrl) {
                                    return (
                                      <label
                                        key={`edit-slot-empty-${p.id}-${slotIdx}`}
                                        htmlFor={`edit-prod-img-${p.id}`}
                                        className="cursor-pointer h-16 rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container-high flex flex-col items-center justify-center gap-0.5 text-light-on-surface-variant"
                                      >
                                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                          add_photo_alternate
                                        </span>
                                        <span className="font-body text-[9px]">Foto {slotIdx + 1}</span>
                                      </label>
                                    );
                                  }
                                  return (
                                    <div
                                      key={`edit-slot-${p.id}-${slotIdx}-${slotUrl.slice(0, 20)}`}
                                      className={`relative h-16 rounded-md overflow-hidden border-2 bg-light-surface-container-high ${
                                        isSelected
                                          ? 'border-light-primary'
                                          : 'border-light-outline-variant/60'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => setEditProdActiveImgIdx(slotIdx)}
                                        className="w-full h-full flex items-center justify-center p-0.5"
                                      >
                                        {isSafeMediaUrl(slotUrl) && (
                                          <img
                                            src={slotUrl}
                                            alt={`${p.name} foto ${slotIdx + 1}`}
                                            className="w-full h-full object-contain rounded-sm"
                                          />
                                        )}
                                      </button>
                                      <span
                                        className={`absolute top-0.5 left-0.5 px-1 rounded font-body text-[8px] font-semibold pointer-events-none ${
                                          slotIdx === 0
                                            ? 'bg-light-primary text-light-on-primary'
                                            : 'bg-black/55 text-white'
                                        }`}
                                      >
                                        {slotIdx === 0 ? 'Utama' : `#${slotIdx + 1}`}
                                      </span>
                                      {editSlots.length > 1 && (
                                        <button
                                          type="button"
                                          aria-label={`Hapus foto ${slotIdx + 1}`}
                                          onClick={() => {
                                            const next = editSlots.filter((_, i) => i !== slotIdx);
                                            setEditProdImages(next);
                                            setEditProdImg(next[0]);
                                            setEditProdActiveImgIdx((prev) =>
                                              Math.max(0, Math.min(prev, next.length - 1))
                                            );
                                            setEditProdImgLabel('Tambah Foto');
                                          }}
                                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-light-error text-white flex items-center justify-center text-[10px] leading-none"
                                        >
                                          ×
                                        </button>
                                      )}
                                      {slotIdx > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const next = [
                                              slotUrl,
                                              ...editSlots.filter((_, i) => i !== slotIdx),
                                            ];
                                            setEditProdImages(next);
                                            setEditProdImg(next[0]);
                                            setEditProdActiveImgIdx(0);
                                          }}
                                          className="absolute bottom-0.5 left-0.5 right-0.5 mx-auto w-fit px-1 rounded bg-light-surface/90 text-light-primary font-body text-[8px] font-semibold"
                                        >
                                          Utama
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>

                              {activeEditUrl && isSafeMediaUrl(activeEditUrl) && (
                                <>
                                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleRotateCatalogPhoto(activeEditUrl, -90, (rotated) => {
                                            const next = editSlots.map((u, i) =>
                                              i === safeEditIdx ? rotated : u
                                            );
                                            setEditProdImages(next);
                                            setEditProdImg(next[0]);
                                          })
                                        }
                                        className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-body text-[10px] text-light-on-surface inline-flex items-center gap-0.5"
                                      >
                                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                          rotate_left
                                        </span>
                                        <span>-90°</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleRotateCatalogPhoto(activeEditUrl, 90, (rotated) => {
                                            const next = editSlots.map((u, i) =>
                                              i === safeEditIdx ? rotated : u
                                            );
                                            setEditProdImages(next);
                                            setEditProdImg(next[0]);
                                          })
                                        }
                                        className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-body text-[10px] text-light-on-surface inline-flex items-center gap-0.5"
                                      >
                                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                          rotate_right
                                        </span>
                                        <span>+90°</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleRotateCatalogPhoto(activeEditUrl, 180, (rotated) => {
                                            const next = editSlots.map((u, i) =>
                                              i === safeEditIdx ? rotated : u
                                            );
                                            setEditProdImages(next);
                                            setEditProdImg(next[0]);
                                          })
                                        }
                                        className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-body text-[10px] text-light-on-surface"
                                      >
                                        180°
                                      </button>
                                    </div>
                                    <div className="inline-flex items-center gap-1 p-0.5 rounded bg-light-surface-container-high border border-light-outline-variant/60">
                                      <button
                                        type="button"
                                        onClick={() => setEditProdScale('shrink-fit')}
                                        className={`px-1.5 py-0.5 rounded font-body text-[10px] ${
                                          editProdScale === 'shrink-fit'
                                            ? 'bg-light-primary text-light-on-primary'
                                            : 'text-light-on-surface-variant'
                                        }`}
                                      >
                                        Shrink to Fit
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditProdScale('scale-fit')}
                                        className={`px-1.5 py-0.5 rounded font-body text-[10px] ${
                                          editProdScale === 'scale-fit'
                                            ? 'bg-light-primary text-light-on-primary'
                                            : 'text-light-on-surface-variant'
                                        }`}
                                      >
                                        Scale Max to Fit
                                      </button>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAdminPhotoPreview({
                                        images: editSlots,
                                        initialIndex: safeEditIdx,
                                        title: editProdName.trim() || p.name,
                                      })
                                    }
                                    aria-label={`Perbesar pratinjau ${p.name} foto ${safeEditIdx + 1}`}
                                    className="relative w-full h-36 rounded bg-light-surface-container-high border border-light-outline-variant/40 flex items-center justify-center p-1 overflow-hidden cursor-zoom-in"
                                  >
                                    <img
                                      src={activeEditUrl}
                                      alt={`Pratinjau ${p.name} foto ${safeEditIdx + 1}`}
                                      className={`${getFrameScaleClass(editProdScale)} rounded`}
                                    />
                                    <span
                                      className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-black/45 text-white flex items-center justify-center"
                                      aria-hidden="true"
                                    >
                                      <span className="material-symbols-outlined text-[14px]">zoom_in</span>
                                    </span>
                                  </button>
                                </>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    <div className="pt-1.5 border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1 rounded-full bg-light-surface-container-low p-0.5 border border-light-outline-variant/60">
                        <button
                          type="button"
                          onClick={() => setProductAvailability(p.id, 'ready')}
                          className={`px-2.5 py-0.5 rounded-full font-body text-label-sm transition-colors ${
                            !isPreorder
                              ? 'bg-light-primary text-light-on-primary shadow-sm'
                              : 'text-light-on-surface-variant hover:text-light-on-surface'
                          }`}
                        >
                          Ready
                        </button>
                        <button
                          type="button"
                          onClick={() => setProductAvailability(p.id, 'preorder')}
                          className={`px-2.5 py-0.5 rounded-full font-body text-label-sm transition-colors ${
                            isPreorder
                              ? 'bg-light-tertiary text-light-on-tertiary shadow-sm'
                              : 'text-light-on-surface-variant hover:text-light-on-surface'
                          }`}
                        >
                          Pre-order
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {canAccessTab('kasir-qr') && (
                          <button
                            type="button"
                            onClick={() => {
                              setQrPreselectProdId(p.id);
                              setActiveTab('kasir-qr');
                            }}
                            aria-label={`Buat & Cetak QR ${p.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-champagne-cream/70 text-on-champagne-cream font-body text-label-sm hover:opacity-90 whitespace-nowrap"
                          >
                            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                              qr_code_2
                            </span>
                            <span>QR</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShareProductTarget(p)}
                          aria-label={`Bagikan link ${p.name}`}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-container-high border border-light-outline-variant/60 text-light-on-surface font-body text-label-sm hover:border-light-primary hover:text-light-primary whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                            share
                          </span>
                          <span>Bagikan</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingProdId(null);
                            } else {
                              setEditingProdId(p.id);
                              setEditProdName(p.name);
                              setEditProdCat(p.catLabel);
                              setEditProdSub(p.sub || 'Semua');
                              setEditProdSku(p.sku || '');
                              setEditProdPrice(String(p.price));
                              const normStocks = getNormalizedBranchStocks(p, branches);
                              setEditProdBranchStocks(
                                Object.fromEntries(
                                  Object.entries(normStocks).map(([k, v]) => [k, String(v)])
                                )
                              );
                              setEditProdStock(String(sumBranchStocks(normStocks, branches, p.stock)));
                              setEditProdVariants((p.variants || ['Signature', 'Champagne']).join(', '));
                              setEditProdMaterial(p.material || '');
                              setEditProdDimensions(p.dimensions || '');
                              setEditProdCareNote(p.careNote || '');
                              setEditProdEdition(p.editionLabel || '');
                              setEditProdDesc(p.desc || '');
                              const initialEditImages = getProductImages(p);
                              setEditProdImg(initialEditImages[0]);
                              setEditProdImages(initialEditImages);
                              setEditProdActiveImgIdx(0);
                              setEditProdImgLabel(
                                initialEditImages.length >= MAX_PRODUCT_IMAGES
                                  ? 'Foto Lengkap'
                                  : 'Tambah Foto'
                              );
                              setEditProdScale(p.photoScaleMode || 'scale-fit');
                            }
                          }}
                          className="px-2.5 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-label-sm hover:border-light-primary"
                        >
                          {isEditing ? 'Tutup' : 'Edit'}
                        </button>

                        {confirmDeleteKey === `prod-${p.id}` ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                deleteProduct(p.id);
                                setConfirmDeleteKey(null);
                              }}
                              className="px-2 py-0.5 rounded-full bg-light-error text-light-on-error font-body text-label-sm"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-2 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(`prod-${p.id}`)}
                            aria-label={`Hapus produk ${p.name}`}
                            className="px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm hover:opacity-90"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            <ShareProductModal
              product={shareProductTarget}
              onClose={() => setShareProductTarget(null)}
              onNotify={showToast}
            />
            <ProductPhotoLightbox
              open={!!adminPhotoPreview}
              images={adminPhotoPreview?.images || []}
              initialIndex={adminPhotoPreview?.initialIndex || 0}
              title={adminPhotoPreview?.title || 'Foto Produk'}
              onClose={() => setAdminPhotoPreview(null)}
            />
            </>
            )}
          </section>
        )}

        {/* TAB 2A: Pengaturan Cabang & Tugas Kasir */}
        {activeTab === 'branches' && (
          <BranchesAndCashierPanel
            isOwnerSession={isOwnerSession}
            onOpenKasir={() => navigate('kasir')}
          />
        )}

        {/* TAB 2A-2: Pengaturan & Manajemen Ekspedisi Pengiriman */}
        {activeTab === 'shipping' && <ShippingManagementPanel />}

        {/* TAB 2A-3: Manajemen Mitra, Vendor Penyedia & Produk */}
        {activeTab === 'mitra' && <MitraManagementPanel />}

        {/* TAB 2B: Kasir Bunawan Digital (Scan QR) & Pencetak QR Produk */}
        {activeTab === 'kasir-qr' && (
          <KasirQrPosModule
            initialSubMode={qrPreselectProdId ? 'printer' : 'kasir'}
            preselectedProductId={qrPreselectProdId}
            onConsumePreselect={() => setQrPreselectProdId(null)}
          />
        )}

        {/* TAB 2C: Manajemen Marketing (Kode Promo, Diskon & Voucher) */}
        {activeTab === 'marketing' && <MarketingManagementPanel />}

        {/* TAB 3: Manajemen Produk Preloved */}
        {activeTab === 'preloved' && (
          <section className="flex flex-col gap-3">
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
              <h2 className="font-body text-title-md text-light-on-surface">
                Tambah Produk Preloved
              </h2>
              <div className="flex flex-col gap-2">
                <input
                  type="text"
                  value={newPreName}
                  onChange={(e) => setNewPreName(e.target.value)}
                  placeholder="Nama barang preloved (mis. Tas Quilted)"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newPreCat}
                    onChange={(e) => setNewPreCat(e.target.value as PrelovedItem['cat'])}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    <option value="Tas">Tas</option>
                    <option value="Pakaian">Pakaian</option>
                    <option value="Sepatu">Sepatu</option>
                    <option value="Aksesoris">Aksesoris</option>
                  </select>
                  <select
                    value={newPreCond}
                    onChange={(e) => setNewPreCond(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    <option value="Like New 98%">Like New 98%</option>
                    <option value="Mulus 95%">Mulus 95%</option>
                    <option value="Good 90%">Good 90%</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2 items-center">
                  <input
                    type="number"
                    value={newPrePrice}
                    onChange={(e) => setNewPrePrice(e.target.value)}
                    placeholder="Harga Preloved (Rp)"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                  />
                  <label
                    htmlFor="new-pre-img"
                    className="cursor-pointer py-1.5 px-3 rounded-md bg-champagne-cream text-on-champagne-cream font-body text-label-sm text-center truncate"
                  >
                    <span>{newPreImgLabel}</span>
                    <input
                      id="new-pre-img"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) readImageFile(f, (url, name) => {
                          setNewPreImg(url);
                          setNewPreImgLabel(name);
                          setNewPrePreviewScale('scale-fit');
                        });
                      }}
                    />
                  </label>
                </div>
                {newPreImg && isSafeMediaUrl(newPreImg) && (
                  <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-2.5 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleRotateCatalogPhoto(newPreImg, -90, setNewPreImg)}
                          className="px-2 py-1 rounded bg-light-surface-container-high hover:bg-light-primary-container/40 font-body text-[11px] text-light-on-surface inline-flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            rotate_left
                          </span>
                          <span>-90°</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRotateCatalogPhoto(newPreImg, 90, setNewPreImg)}
                          className="px-2 py-1 rounded bg-light-surface-container-high hover:bg-light-primary-container/40 font-body text-[11px] text-light-on-surface inline-flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            rotate_right
                          </span>
                          <span>+90°</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRotateCatalogPhoto(newPreImg, 180, setNewPreImg)}
                          className="px-2 py-1 rounded bg-light-surface-container-high hover:bg-light-primary-container/40 font-body text-[11px] text-light-on-surface"
                        >
                          180°
                        </button>
                      </div>
                      <div className="inline-flex items-center gap-1 p-0.5 rounded bg-light-surface-container-high border border-light-outline-variant/60">
                        <button
                          type="button"
                          onClick={() => setNewPrePreviewScale('shrink-fit')}
                          className={`px-2 py-0.5 rounded font-body text-[10px] ${
                            newPrePreviewScale === 'shrink-fit'
                              ? 'bg-light-primary text-light-on-primary'
                              : 'text-light-on-surface-variant'
                          }`}
                        >
                          Shrink to Fit
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewPrePreviewScale('scale-fit')}
                          className={`px-2 py-0.5 rounded font-body text-[10px] ${
                            newPrePreviewScale === 'scale-fit'
                              ? 'bg-light-primary text-light-on-primary'
                              : 'text-light-on-surface-variant'
                          }`}
                        >
                          Scale Max to Fit
                        </button>
                      </div>
                    </div>
                    <div className="w-full h-36 rounded bg-light-surface-container-high border border-light-outline-variant/40 flex items-center justify-center p-1.5 overflow-hidden">
                      <img
                        src={newPreImg}
                        alt="Pratinjau foto preloved"
                        className={`object-contain rounded ${
                          newPrePreviewScale === 'shrink-fit'
                            ? 'w-auto h-auto max-w-full max-h-full'
                            : 'w-full h-full max-w-full max-h-full'
                        }`}
                      />
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleAddPreloved}
                  className="w-full py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors duration-state-change"
                >
                  + Tambah ke Preloved
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between px-1">
              <h3 className="font-body text-title-md text-light-on-surface">
                Daftar Barang Preloved
              </h3>
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Tersedia / Terjual
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {preloved.map((p) => {
                const isEditingPre = editingPreId === p.id;
                return (
                  <article
                    key={p.id}
                    className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-2.5 shadow-sm flex flex-col gap-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-16 h-16 rounded-md shrink-0 bg-light-surface-container-low border border-light-outline-variant/40 flex items-center justify-center p-0.5 overflow-hidden">
                        <AtelierImage
                          src={p.img}
                          alt={p.name}
                          className={`${getFrameScaleClass(p.photoScaleMode)} rounded-sm`}
                        />
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-body text-label-sm text-light-primary truncate">
                            {p.cat} • {p.cond}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => togglePrelovedShowcase(p.id)}
                              className={`px-2 py-0.5 rounded-full font-body text-label-sm ${
                                p.showcase
                                  ? 'bg-champagne-cream text-on-champagne-cream'
                                  : 'bg-light-surface-container-high text-light-on-surface-variant'
                              }`}
                            >
                              {p.showcase ? '★ Showcase' : 'Showcase'}
                            </button>
                            <button
                              type="button"
                              onClick={() => togglePrelovedSold(p.id)}
                              className={`px-2 py-0.5 rounded-full font-body text-label-sm ${
                                p.sold
                                  ? 'bg-light-surface-container-high text-light-on-surface-variant'
                                  : 'bg-light-primary text-light-on-primary'
                              }`}
                            >
                              {p.sold ? 'Terjual' : 'Tersedia'}
                            </button>
                          </div>
                        </div>
                        <h4 className="font-body text-title-md text-light-on-surface truncate">
                          {p.name}
                        </h4>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-body text-label-lg text-light-primary tabular-nums">
                            {formatRp(p.price)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditingPre) {
                                  setEditingPreId(null);
                                } else {
                                  setEditingPreId(p.id);
                                  setEditPreName(p.name);
                                  setEditPreCat(p.cat);
                                  setEditPreCond(p.cond);
                                  setEditPrePrice(String(p.price));
                                  setEditPreImg(undefined);
                                  setEditPreImgLabel('Ganti Foto');
                                  setEditPreScale(p.photoScaleMode || 'scale-fit');
                                }
                              }}
                              className="px-2.5 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-label-sm"
                            >
                              {isEditingPre ? 'Tutup' : 'Edit'}
                            </button>
                            {confirmDeleteKey === `pre-${p.id}` ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    deletePreloved(p.id);
                                    setConfirmDeleteKey(null);
                                  }}
                                  className="px-2 py-0.5 rounded-full bg-light-error text-light-on-error font-body text-label-sm"
                                >
                                  Ya, Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="px-2 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(`pre-${p.id}`)}
                                aria-label={`Hapus preloved ${p.name}`}
                                className="px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm"
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {isEditingPre && (
                      <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 p-2 flex flex-col gap-1.5">
                        <input
                          type="text"
                          value={editPreName}
                          onChange={(e) => setEditPreName(e.target.value)}
                          placeholder="Nama barang preloved"
                          className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1 font-body text-label-sm text-light-on-surface"
                        />
                        <div className="grid grid-cols-3 gap-1.5">
                          <select
                            value={editPreCat}
                            onChange={(e) => setEditPreCat(e.target.value as PrelovedItem['cat'])}
                            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 py-1 font-body text-label-sm text-light-on-surface"
                          >
                            <option value="Tas">Tas</option>
                            <option value="Pakaian">Pakaian</option>
                            <option value="Sepatu">Sepatu</option>
                            <option value="Aksesoris">Aksesoris</option>
                          </select>
                          <select
                            value={editPreCond}
                            onChange={(e) => setEditPreCond(e.target.value)}
                            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 py-1 font-body text-label-sm text-light-on-surface"
                          >
                            <option value="Like New 98%">Like New 98%</option>
                            <option value="Mulus 95%">Mulus 95%</option>
                            <option value="Good 90%">Good 90%</option>
                          </select>
                          <input
                            type="number"
                            value={editPrePrice}
                            onChange={(e) => setEditPrePrice(e.target.value)}
                            placeholder="Harga"
                            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 py-1 font-body text-label-sm text-light-on-surface tabular-nums"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor={`edit-pre-img-${p.id}`}
                            className="cursor-pointer py-1 px-2.5 rounded-full bg-champagne-cream/80 text-on-champagne-cream font-body text-label-sm truncate max-w-[180px]"
                          >
                            <span>📷 {editPreImgLabel}</span>
                            <input
                              id={`edit-pre-img-${p.id}`}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) readImageFile(f, (url, name) => {
                                  setEditPreImg(url);
                                  setEditPreImgLabel(name);
                                  setEditPreScale('scale-fit');
                                });
                              }}
                            />
                          </label>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingPreId(null)}
                              className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                updatePreloved(p.id, {
                                  name: editPreName.trim() || p.name,
                                  cat: editPreCat,
                                  cond: editPreCond,
                                  price: Math.max(0, Number(editPrePrice) || p.price),
                                  img: editPreImg || p.img,
                                  photoScaleMode: editPreScale,
                                });
                                setEditingPreId(null);
                              }}
                              className="inline-flex items-center justify-center gap-1 px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm whitespace-nowrap"
                            >
                              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                save
                              </span>
                              <span>Simpan</span>
                            </button>
                          </div>
                        </div>

                        {(editPreImg || p.img) && isSafeMediaUrl(editPreImg || p.img) && (
                          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-2 flex flex-col gap-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleRotateCatalogPhoto(editPreImg || p.img, -90, (next) =>
                                      setEditPreImg(next)
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-body text-[10px] text-light-on-surface inline-flex items-center gap-0.5"
                                >
                                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                    rotate_left
                                  </span>
                                  <span>-90°</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleRotateCatalogPhoto(editPreImg || p.img, 90, (next) =>
                                      setEditPreImg(next)
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-body text-[10px] text-light-on-surface inline-flex items-center gap-0.5"
                                >
                                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                    rotate_right
                                  </span>
                                  <span>+90°</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleRotateCatalogPhoto(editPreImg || p.img, 180, (next) =>
                                      setEditPreImg(next)
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-body text-[10px] text-light-on-surface"
                                >
                                  180°
                                </button>
                              </div>
                              <div className="inline-flex items-center gap-1 p-0.5 rounded bg-light-surface-container-high border border-light-outline-variant/60">
                                <button
                                  type="button"
                                  onClick={() => setEditPreScale('shrink-fit')}
                                  className={`px-1.5 py-0.5 rounded font-body text-[10px] ${
                                    editPreScale === 'shrink-fit'
                                      ? 'bg-light-primary text-light-on-primary'
                                      : 'text-light-on-surface-variant'
                                  }`}
                                >
                                  Shrink to Fit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditPreScale('scale-fit')}
                                  className={`px-1.5 py-0.5 rounded font-body text-[10px] ${
                                    editPreScale === 'scale-fit'
                                      ? 'bg-light-primary text-light-on-primary'
                                      : 'text-light-on-surface-variant'
                                  }`}
                                >
                                  Scale Max to Fit
                                </button>
                              </div>
                            </div>
                            <div className="w-full h-36 rounded bg-light-surface-container-high border border-light-outline-variant/40 flex items-center justify-center p-1 overflow-hidden">
                              <img
                                src={editPreImg || p.img}
                                alt={`Pratinjau ${p.name}`}
                                className={`${getFrameScaleClass(editPreScale)} rounded`}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 4: Manajemen Pengaturan Jasa Titip, My Trip Mancanegara & My Trip Domestik */}
        {activeTab === 'jastip' && (
          <section className="flex flex-col gap-4">
            {/* Pengaturan Filter Pilihan Negara (Mancanegara) & Kota di Indonesia (My Trip Domestik) */}
            <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/80 p-4 flex flex-col gap-4 shadow-sm">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-start gap-2 min-w-0">
                  <span
                    className="material-symbols-outlined text-[20px] text-light-primary shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    public
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-body text-title-md text-light-on-surface text-balance">
                      Pengaturan Filter My Trip — Mancanegara &amp; Domestik
                    </h2>
                    <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                      Atur negara mancanegara dan kota di Indonesia yang tampil pada halaman publik{' '}
                      <strong className="text-light-on-surface">My Trip</strong>.
                    </p>
                  </div>
                </div>
                <p className="font-body text-xs text-light-on-surface-variant pl-7 tabular-nums">
                  <span className="font-semibold text-light-primary">
                    {(myTripSettings?.selectedCountries || []).length === 0
                      ? 'Mancanegara: Semua Negara'
                      : `Mancanegara: ${myTripSettings.selectedCountries.length} Negara`}
                  </span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span className="font-semibold text-emerald-800">
                    {(myTripSettings?.selectedDomesticCities || []).length === 0
                      ? 'Domestik: Semua Kota ID'
                      : `Domestik: ${myTripSettings.selectedDomesticCities?.length || 0} Kota`}
                  </span>
                </p>
              </div>

              {/* Mode Tampilan Halaman My Trip */}
              <div className="flex flex-col gap-2 pt-3.5 border-t border-light-outline-variant/40">
                <span className="font-body text-label-sm font-semibold text-light-on-surface-variant">
                  Mode Tampil My Trip
                </span>
                <div className="grid grid-cols-1 sm:inline-grid sm:grid-cols-3 gap-1.5 p-1 rounded-xl bg-light-surface-container-high border border-light-outline-variant/60">
                  {[
                    { id: 'all' as MyTripDisplayMode, label: 'Mancanegara & Domestik' },
                    { id: 'mancanegara' as MyTripDisplayMode, label: 'Hanya Mancanegara' },
                    { id: 'domestik' as MyTripDisplayMode, label: 'Hanya Domestik (ID)' },
                  ].map((opt) => {
                    const activeMode = (myTripSettings?.displayMode || 'all') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSetMyTripDisplayMode(opt.id)}
                        className={`min-h-[42px] sm:min-h-[36px] px-3.5 py-2 sm:py-1.5 rounded-lg font-body text-xs sm:text-label-sm font-semibold whitespace-nowrap transition-colors ${
                          activeMode
                            ? 'bg-light-primary text-light-on-primary shadow-sm'
                            : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface/70'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sub-bagian 1: Filter Pilihan Negara (My Trip Mancanegara) */}
              <div className="flex flex-col gap-2.5 pt-3.5 border-t border-light-outline-variant/40">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="font-body text-label-lg font-semibold text-light-on-surface flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[17px] text-light-primary shrink-0" aria-hidden="true">
                      flight_takeoff
                    </span>
                    <span>Filter Negara — My Trip Mancanegara</span>
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      updateMyTripSettings({
                        displayMode: myTripSettings?.displayMode || 'all',
                        selectedCountries: [],
                        selectedDomesticCities: myTripSettings?.selectedDomesticCities || [],
                        showCountryFilterOnPublicPage: Boolean(
                          myTripSettings?.showCountryFilterOnPublicPage
                        ),
                      })
                    }
                    className={`self-start sm:self-auto min-h-[40px] sm:min-h-[32px] px-3.5 py-2 sm:py-1 rounded-lg font-body text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      (myTripSettings?.selectedCountries || []).length === 0
                        ? 'bg-light-primary text-light-on-primary'
                        : 'bg-light-surface-container-high text-light-on-surface-variant hover:text-light-primary'
                    }`}
                  >
                    Semua Negara Mancanegara
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {availableMancanegaraCountries.map((country) => {
                    const selected = (myTripSettings?.selectedCountries || []).some(
                      (c) => c.toLowerCase() === country.toLowerCase()
                    );
                    const countInTrips = trips.filter(
                      (t) =>
                        !isDomesticIndonesianTrip(t) &&
                        extractTripCountry(t).toLowerCase() === country.toLowerCase()
                    ).length;
                    return (
                      <button
                        key={country}
                        type="button"
                        onClick={() => handleToggleMyTripCountry(country)}
                        aria-pressed={selected}
                        className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3.5 py-2 sm:py-1.5 rounded-lg font-body text-label-sm whitespace-nowrap transition-colors ${
                          selected
                            ? 'bg-light-primary text-light-on-primary font-semibold shadow-sm'
                            : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-light-primary'
                        }`}
                      >
                        <span>{country}</span>
                        {countInTrips > 0 && (
                          <span
                            className={`text-[11px] tabular-nums ${
                              selected ? 'text-white/85' : 'text-light-on-surface-variant'
                            }`}
                          >
                            · {countInTrips}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:max-w-md pt-1">
                  <input
                    type="text"
                    value={customFilterCountry}
                    onChange={(e) => setCustomFilterCountry(e.target.value)}
                    placeholder="Tambah negara lain (mis. Belanda)"
                    className="min-w-0 flex-1 min-h-[44px] sm:min-h-[38px] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomFilterCountry}
                    className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-body text-label-sm font-semibold hover:bg-light-primary-container whitespace-nowrap shrink-0 transition-colors"
                  >
                    + Tambah Negara
                  </button>
                </div>
              </div>

              {/* Sub-bagian 2: Filter Pilihan Kota di Indonesia (My Trip Domestik) */}
              <div className="flex flex-col gap-2.5 pt-3.5 border-t border-light-outline-variant/40">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="font-body text-label-lg font-semibold text-light-on-surface flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[17px] text-emerald-700 shrink-0" aria-hidden="true">
                      location_city
                    </span>
                    <span>Filter Kota Indonesia — My Trip Domestik</span>
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      updateMyTripSettings({
                        displayMode: myTripSettings?.displayMode || 'all',
                        selectedCountries: myTripSettings?.selectedCountries || [],
                        selectedDomesticCities: [],
                        showCountryFilterOnPublicPage: Boolean(
                          myTripSettings?.showCountryFilterOnPublicPage
                        ),
                      })
                    }
                    className={`self-start sm:self-auto min-h-[40px] sm:min-h-[32px] px-3.5 py-2 sm:py-1 rounded-lg font-body text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      (myTripSettings?.selectedDomesticCities || []).length === 0
                        ? 'bg-emerald-700 text-white'
                        : 'bg-light-surface-container-high text-light-on-surface-variant hover:text-emerald-700'
                    }`}
                  >
                    Semua Kota Indonesia
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {availableIndonesianCities.map((city) => {
                    const selected = (myTripSettings?.selectedDomesticCities || []).some(
                      (c) => c.toLowerCase() === city.toLowerCase()
                    );
                    const countInTrips = trips.filter(
                      (t) =>
                        isDomesticIndonesianTrip(t) &&
                        t.city.trim().toLowerCase() === city.toLowerCase()
                    ).length;
                    return (
                      <button
                        key={city}
                        type="button"
                        onClick={() => handleToggleDomesticCity(city)}
                        aria-pressed={selected}
                        className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3.5 py-2 sm:py-1.5 rounded-lg font-body text-label-sm whitespace-nowrap transition-colors ${
                          selected
                            ? 'bg-emerald-700 text-white font-semibold shadow-sm'
                            : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-emerald-600'
                        }`}
                      >
                        <span>{city}</span>
                        {countInTrips > 0 && (
                          <span
                            className={`text-[11px] tabular-nums ${
                              selected ? 'text-white/85' : 'text-light-on-surface-variant'
                            }`}
                          >
                            · {countInTrips}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:max-w-md pt-1">
                  <input
                    type="text"
                    value={customDomesticCity}
                    onChange={(e) => setCustomDomesticCity(e.target.value)}
                    placeholder="Tambah kota Indonesia lain (mis. Malang)"
                    className="min-w-0 flex-1 min-h-[44px] sm:min-h-[38px] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-label-sm text-light-on-surface focus:border-emerald-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomDomesticCity}
                    className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg bg-emerald-700 text-white font-body text-label-sm font-semibold hover:bg-emerald-800 whitespace-nowrap shrink-0 transition-colors"
                  >
                    + Tambah Kota
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-light-outline-variant/40">
                <label className="inline-flex items-center gap-2.5 min-h-[44px] py-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(myTripSettings?.showCountryFilterOnPublicPage)}
                    onChange={(e) =>
                      updateMyTripSettings({
                        displayMode: myTripSettings?.displayMode || 'all',
                        selectedCountries: myTripSettings?.selectedCountries || [],
                        selectedDomesticCities: myTripSettings?.selectedDomesticCities || [],
                        showCountryFilterOnPublicPage: e.target.checked,
                      })
                    }
                    className="w-5 h-5 accent-light-primary rounded shrink-0"
                  />
                  <span className="font-body text-label-sm text-light-on-surface">
                    Tampilkan tab &amp; chip filter Negara / Kota di halaman publik My Trip
                  </span>
                </label>
              </div>
            </div>

            <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/80 p-4 flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2 min-w-0">
                  <span
                    className="material-symbols-outlined text-[19px] text-light-primary shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    map
                  </span>
                  <h2 className="font-body text-title-md text-light-on-surface text-balance">
                    Peta Interaktif Lokasi Tujuan Mancanegara &amp; Domestik
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('integrations')}
                  className="self-start sm:self-auto min-h-[40px] sm:min-h-[34px] px-3.5 py-2 sm:py-1 rounded-lg bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold whitespace-nowrap shrink-0 hover:opacity-90"
                >
                  Atur Integrasi
                </button>
              </div>

              <OpenSourceMap
                trips={trips}
                pickPinCoords={newPinCoords}
                onPickLocation={(lat, lng) => setNewPinCoords({ lat, lng })}
                heightClass="h-52"
              />

              <p className="font-body text-label-sm text-light-on-surface-variant tabular-nums">
                Koordinat pin baru: Lat {newPinCoords.lat} · Lng {newPinCoords.lng} (ketuk peta untuk memindah)
              </p>
            </div>

            <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/80 p-4 flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <h2 className="font-body text-title-md text-light-on-surface">
                  Tambah Jadwal &amp; Lokasi Tujuan
                </h2>
                <div className="grid grid-cols-2 w-full sm:w-auto sm:inline-grid rounded-xl bg-light-surface-container-high p-1 border border-light-outline-variant/60 gap-1">
                  <button
                    type="button"
                    onClick={() => setNewJastipScope('mancanegara')}
                    className={`min-h-[42px] sm:min-h-[34px] px-3.5 py-2 sm:py-1 rounded-lg font-body text-label-sm font-semibold whitespace-nowrap transition-colors ${
                      newJastipScope === 'mancanegara'
                        ? 'bg-light-primary text-light-on-primary shadow-sm'
                        : 'text-light-on-surface-variant'
                    }`}
                  >
                    Mancanegara
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewJastipScope('domestik');
                      setNewPinCoords({ lat: -6.1931, lng: 106.8218 });
                    }}
                    className={`min-h-[42px] sm:min-h-[34px] px-3.5 py-2 sm:py-1 rounded-lg font-body text-label-sm font-semibold whitespace-nowrap transition-colors ${
                      newJastipScope === 'domestik'
                        ? 'bg-emerald-700 text-white shadow-sm'
                        : 'text-light-on-surface-variant'
                    }`}
                  >
                    Domestik (ID)
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {newJastipScope === 'domestik' ? (
                    <div className="flex flex-col gap-1">
                      <label htmlFor="new-jastip-domestic-city" className="font-body text-xs text-light-on-surface-variant">
                        Kota di Indonesia (My Trip Domestik)
                      </label>
                      <input
                        id="new-jastip-domestic-city"
                        list="indonesia-city-list"
                        type="text"
                        value={newJastipDomesticCity}
                        onChange={(e) => setNewJastipDomesticCity(e.target.value)}
                        placeholder="Pilih / ketik kota Indonesia (mis. Surabaya)"
                        className="w-full min-h-[44px] sm:min-h-[40px] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-emerald-700 focus:outline-none"
                      />
                      <datalist id="indonesia-city-list">
                        {availableIndonesianCities.map((city) => (
                          <option key={city} value={city} />
                        ))}
                      </datalist>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1">
                      <label htmlFor="new-jastip-country" className="font-body text-xs text-light-on-surface-variant">
                        Negara Mancanegara
                      </label>
                      <input
                        id="new-jastip-country"
                        list="mancanegara-country-list"
                        type="text"
                        value={newJastipCountry}
                        onChange={(e) => setNewJastipCountry(e.target.value)}
                        placeholder="Pilih / ketik negara (mis. Jepang)"
                        className="w-full min-h-[44px] sm:min-h-[40px] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                      <datalist id="mancanegara-country-list">
                        {availableMancanegaraCountries.map((country) => (
                          <option key={country} value={country} />
                        ))}
                      </datalist>
                    </div>
                  )}
                  <div className="flex flex-col gap-1">
                    <label htmlFor="new-jastip-dest" className="font-body text-xs text-light-on-surface-variant">
                      Label Destinasi Lengkap (Opsional)
                    </label>
                    <input
                      id="new-jastip-dest"
                      type="text"
                      value={newJastipDest}
                      onChange={(e) => setNewJastipDest(e.target.value)}
                      placeholder={
                        newJastipScope === 'domestik'
                          ? `mis. Indonesia (${newJastipDomesticCity || 'Surabaya'})`
                          : 'mis. Singapura (Orchard) / Jepang (Tokyo)'
                      }
                      className="w-full min-h-[44px] sm:min-h-[40px] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  value={newJastipSpot}
                  onChange={(e) => setNewJastipSpot(e.target.value)}
                  placeholder={
                    newJastipScope === 'domestik'
                      ? 'Area / Titik Belanja (mis. Tunjungan Plaza)'
                      : 'Area / Titik Belanja (mis. Orchard Road)'
                  }
                  className="w-full min-h-[44px] sm:min-h-[40px] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={newJastipPo}
                    onChange={(e) => setNewJastipPo(e.target.value)}
                    placeholder="Tutup PO (mis. 28 Des)"
                    className="w-full min-h-[44px] sm:min-h-[40px] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newJastipEta}
                    onChange={(e) => setNewJastipEta(e.target.value)}
                    placeholder="Tiba (mis. 03 Jan)"
                    className="w-full min-h-[44px] sm:min-h-[40px] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>
                <input
                  type="number"
                  value={newJastipFee}
                  onChange={(e) => setNewJastipFee(e.target.value)}
                  placeholder="Fee Jasa Titip / Item (Rp)"
                  className="w-full min-h-[44px] sm:min-h-[40px] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddTrip}
                  className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-light-primary text-light-on-primary font-body text-label-lg font-semibold hover:bg-light-primary-container transition-colors duration-state-change shadow-sm inline-flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    save
                  </span>
                  <span>
                    Simpan Trip {newJastipScope === 'domestik' ? 'Domestik' : 'Mancanegara'} &amp; Pin Peta
                  </span>
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-0.5 pt-1">
              <h3 className="font-body text-title-md text-light-on-surface">
                Pengaturan Trip &amp; Lokasi Jastip
              </h3>
              <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
                <label htmlFor="admin-trip-country-filter" className="font-body text-label-sm text-light-on-surface-variant shrink-0">
                  Lihat Wilayah:
                </label>
                <select
                  id="admin-trip-country-filter"
                  value={adminTripCountryPreview}
                  onChange={(e) => setAdminTripCountryPreview(e.target.value)}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                >
                  <option value="all">Semua Trip ({trips.length})</option>
                  <option value="__mancanegara__">Semua Mancanegara</option>
                  <option value="__domestik__">Semua Domestik (Indonesia)</option>
                  {Array.from(new Set(trips.map((t) => extractTripCountry(t))))
                    .filter((c) => c.toLowerCase() !== 'indonesia')
                    .map((c) => (
                      <option key={c} value={c}>
                        Mancanegara: {c}
                      </option>
                    ))}
                  {Array.from(new Set(trips.filter(isDomesticIndonesianTrip).map((t) => t.city))).map(
                    (city) => (
                      <option key={`id-${city}`} value={`city:${city}`}>
                        Domestik: {city}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            {(() => {
              const filteredTrips = trips.filter((t) => {
                if (adminTripCountryPreview === 'all') return true;
                if (adminTripCountryPreview === '__mancanegara__') {
                  return !isDomesticIndonesianTrip(t);
                }
                if (adminTripCountryPreview === '__domestik__') {
                  return isDomesticIndonesianTrip(t);
                }
                if (adminTripCountryPreview.startsWith('city:')) {
                  const targetCity = adminTripCountryPreview.slice(5).toLowerCase();
                  return isDomesticIndonesianTrip(t) && t.city.toLowerCase() === targetCity;
                }
                return (
                  extractTripCountry(t).toLowerCase() === adminTripCountryPreview.toLowerCase()
                );
              });

              if (filteredTrips.length === 0) {
                return (
                  <div className="rounded-xl bg-light-surface-container-low border border-dashed border-light-outline-variant p-6 text-center flex flex-col items-center gap-2.5">
                    <p className="font-body text-body-md text-light-on-surface">
                      Belum ada jadwal trip pada filter wilayah ini.
                    </p>
                    {adminTripCountryPreview !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setAdminTripCountryPreview('all')}
                        className="min-h-[42px] px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-body text-label-sm font-semibold hover:bg-light-primary-container transition-colors"
                      >
                        Tampilkan Semua Trip
                      </button>
                    )}
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {filteredTrips.map((t) => {
                    const isDomestic = isDomesticIndonesianTrip(t);
                    const tripCountry = extractTripCountry(t);
                    const activeMode = myTripSettings?.displayMode || 'all';
                    const activeCountryFilter = myTripSettings?.selectedCountries || [];
                    const activeDomesticCities = myTripSettings?.selectedDomesticCities || [];
                    const visibleOnMyTrip = isDomestic
                      ? activeMode !== 'mancanegara' &&
                        (activeDomesticCities.length === 0 ||
                          activeDomesticCities.some(
                            (c) => c.toLowerCase() === t.city.trim().toLowerCase()
                          ))
                      : activeMode !== 'domestik' &&
                        (activeCountryFilter.length === 0 ||
                          activeCountryFilter.some(
                            (c) => c.toLowerCase() === tripCountry.toLowerCase()
                          ));
                    const isConfirmingDelete = confirmDeleteKey === `trip-${t.id}`;

                    return (
                      <article
                        key={t.id}
                        className={`rounded-xl bg-light-surface-container-lowest border p-4 shadow-sm flex flex-col gap-3 ${
                          visibleOnMyTrip
                            ? 'border-light-outline-variant/80'
                            : 'border-dashed border-light-outline-variant/70 opacity-75'
                        }`}
                      >
                        <div className="flex flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-body text-xs">
                            <span
                              className={`font-semibold ${
                                isDomestic ? 'text-emerald-800' : 'text-light-primary'
                              }`}
                            >
                              {isDomestic ? `Domestik · ${t.city}` : `Mancanegara · ${tripCountry}`}
                            </span>
                            {!visibleOnMyTrip && (
                              <>
                                <span className="text-light-on-surface-variant" aria-hidden="true">·</span>
                                <span className="text-light-on-surface-variant">
                                  Disembunyikan filter My Trip
                                </span>
                              </>
                            )}
                          </div>

                          <div className="flex items-start justify-between gap-3">
                            <h4 className="font-headline text-title-md text-light-on-surface leading-snug text-pretty min-w-0">
                              {t.dest}
                            </h4>
                            <span className="font-body text-title-md font-semibold text-light-primary tabular-nums whitespace-nowrap shrink-0">
                              Fee {formatRp(t.fee)}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col gap-1 font-body text-label-sm text-light-on-surface-variant">
                          <p className="text-light-on-surface truncate">
                            Titik: {t.spot}{' '}
                            <span className="text-light-on-surface-variant font-mono text-xs tabular-nums">
                              ({t.lat}, {t.lng})
                            </span>
                          </p>
                          <p className="tabular-nums">
                            Tutup PO: <span className="text-light-on-surface font-medium">{t.closePo}</span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            Tiba: <span className="text-light-on-surface font-medium">{t.eta}</span>
                          </p>
                        </div>

                        <div className="pt-3 mt-auto border-t border-light-outline-variant/40">
                          {isConfirmingDelete ? (
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  deleteTrip(t.id);
                                  setConfirmDeleteKey(null);
                                }}
                                className="min-h-[42px] px-3 py-2 rounded-lg bg-light-error text-light-on-error font-body text-label-sm font-semibold whitespace-nowrap transition-colors"
                              >
                                Ya, Hapus Trip
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="min-h-[42px] px-3 py-2 rounded-lg bg-light-surface-container-high text-light-on-surface font-body text-label-sm font-semibold whitespace-nowrap transition-colors"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="grid grid-cols-3 gap-2">
                              <button
                                type="button"
                                onClick={() => toggleTripShowcase(t.id)}
                                aria-pressed={t.showcase}
                                className={`min-h-[42px] px-2.5 py-2 rounded-lg font-body text-xs sm:text-label-sm font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                                  t.showcase
                                    ? 'bg-champagne-cream text-on-champagne-cream shadow-sm'
                                    : 'bg-light-surface-container-high text-light-on-surface-variant hover:text-light-on-surface'
                                }`}
                              >
                                <span aria-hidden="true">{t.showcase ? '★' : '☆'}</span>
                                <span>Showcase</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleTripOpen(t.id)}
                                aria-pressed={t.open}
                                className={`min-h-[42px] px-2.5 py-2 rounded-lg font-body text-xs sm:text-label-sm font-semibold inline-flex items-center justify-center whitespace-nowrap transition-colors ${
                                  t.open
                                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                                    : 'bg-light-surface-container-high text-light-on-surface-variant hover:text-light-on-surface'
                                }`}
                              >
                                {t.open ? 'Open PO' : 'Tutup PO'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(`trip-${t.id}`)}
                                aria-label={`Hapus trip ${t.dest}`}
                                className="min-h-[42px] px-2.5 py-2 rounded-lg bg-light-error-container text-light-on-error-container font-body text-xs sm:text-label-sm font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap hover:opacity-90 transition-opacity"
                              >
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                  delete
                                </span>
                                <span>Hapus</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              );
            })()}
          </section>
        )}

        {/* TAB 5: Manajemen My Channel (YouTube) & Open-Source Free TV Streaming */}
        {activeTab === 'movies' && (
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
              <div className="inline-flex items-center gap-1 rounded-full bg-light-surface-container-high p-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setMediaSubTab('movie')}
                  className={`px-3 py-1 rounded-full font-body text-label-sm whitespace-nowrap ${
                    mediaSubTab === 'movie'
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  My Channel YouTube ({movies.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMediaSubTab('tv')}
                  className={`px-3 py-1 rounded-full font-body text-label-sm whitespace-nowrap ${
                    mediaSubTab === 'tv'
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  Free TV Live ({tvChannels.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMediaSubTab('songs')}
                  className={`px-3 py-1 rounded-full font-body text-label-sm whitespace-nowrap ${
                    mediaSubTab === 'songs'
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  Lagu MP3 ({songs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMediaSubTab('tiktok')}
                  className={`px-3 py-1 rounded-full font-body text-label-sm whitespace-nowrap ${
                    mediaSubTab === 'tiktok'
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  Live TikTok ({tiktokLiveSettings.schedules.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('integrations')}
                className="px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0 hover:opacity-90"
              >
                API Streaming
              </button>
            </div>

            {mediaSubTab === 'movie' ? (
              <>
                {/* Pengaturan Cepat Tampilan My Channel di Halaman Hiburan */}
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="inline-flex items-center gap-2 font-body text-label-sm text-light-on-surface cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enableMovies}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setEnableMovies(checked);
                          updateMovieApiSettings({ ...movieApiSettings, enableMovies: checked });
                        }}
                        className="rounded text-light-primary focus:ring-light-primary"
                      />
                      <span>Aktifkan Tab My Channel di Hiburan</span>
                    </label>
                    <label className="inline-flex items-center gap-2 font-body text-label-sm text-light-on-surface cursor-pointer">
                      <input
                        type="checkbox"
                        checked={movieAutoPlay}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setMovieAutoPlay(checked);
                          updateMovieApiSettings({ ...movieApiSettings, autoPlay: checked });
                        }}
                        className="rounded text-light-primary focus:ring-light-primary"
                      />
                      <span>Auto-Play Video YouTube</span>
                    </label>
                    <label className="inline-flex items-center gap-2 font-body text-label-sm text-light-on-surface cursor-pointer">
                      <input
                        type="checkbox"
                        checked={movieAutoPlayNext}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setMovieAutoPlayNext(checked);
                          updateMovieApiSettings({ ...movieApiSettings, autoPlayNext: checked });
                        }}
                        className="rounded text-light-primary focus:ring-light-primary"
                      />
                      <span>Auto-Next Play dari Playlist</span>
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('hiburan')}
                    className="px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm hover:opacity-90"
                  >
                    Lihat Halaman Hiburan
                  </button>
                </div>

                {/* Form Tambah / Edit Video YouTube My Channel */}
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-body text-title-md text-light-on-surface flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                        smart_display
                      </span>
                      <span>
                        {editingMovieId !== null
                          ? 'Edit Video YouTube My Channel'
                          : 'Tambah Video YouTube ke My Channel'}
                      </span>
                    </h2>
                    {editingMovieId !== null && (
                      <button
                        type="button"
                        onClick={resetMovieForm}
                        className="px-2.5 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm"
                      >
                        Batal Edit
                      </button>
                    )}
                  </div>

                  {newMovieError && (
                    <p className="rounded-md bg-light-error-container text-light-on-error-container px-3 py-1.5 font-body text-label-sm">
                      {newMovieError}
                    </p>
                  )}

                  <div className="flex flex-col gap-2">
                    <input
                      type="text"
                      value={newMovieTitle}
                      onChange={(e) => setNewMovieTitle(e.target.value)}
                      placeholder="Judul video YouTube (mis. Vlog Traveling & Kurasi Paris)"
                      className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={newMovieGenre}
                        onChange={(e) => setNewMovieGenre(e.target.value)}
                        className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                      >
                        <option value="Vlog Atelier">Vlog Atelier</option>
                        <option value="Traveling & Alam">Traveling &amp; Alam</option>
                        <option value="Fashion & Gaya">Fashion &amp; Gaya</option>
                        <option value="Dokumenter">Dokumenter</option>
                        <option value="Musik">Musik</option>
                        <option value="Animasi">Animasi</option>
                        <option value="Fantasi">Fantasi</option>
                        <option value="Romantis">Romantis</option>
                        <option value="Hiburan">Hiburan</option>
                      </select>
                      <input
                        type="text"
                        value={newMovieDuration}
                        onChange={(e) => setNewMovieDuration(e.target.value)}
                        placeholder="Durasi (mis. 12m 30s atau LIVE)"
                        className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                      <input
                        type="text"
                        value={newMovieStream}
                        onChange={(e) => setNewMovieStream(e.target.value)}
                        placeholder="URL YouTube (youtube.com/watch?v=... / youtu.be/...)"
                        className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                      <label
                        htmlFor="new-movie-poster"
                        className="cursor-pointer py-1.5 px-3 rounded-md bg-champagne-cream text-on-champagne-cream font-body text-label-sm text-center truncate"
                      >
                        <span>{newMoviePosterLabel}</span>
                        <input
                          id="new-movie-poster"
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) readImageFile(f, (url, name) => {
                              setNewMoviePoster(url);
                              setNewMoviePosterLabel(name);
                            });
                          }}
                        />
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      value={newMovieDesc}
                      onChange={(e) => setNewMovieDesc(e.target.value)}
                      placeholder="Deskripsi singkat video YouTube (opsional)"
                      className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    {extractYouTubeVideoId(newMovieStream) && (
                      <div className="flex items-center gap-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-2">
                        <AtelierImage
                          src={newMoviePoster || toYouTubeThumbnailUrl(newMovieStream) || ''}
                          alt="Preview thumbnail YouTube"
                          fallbackIcon="smart_display"
                          className="w-20 h-12 rounded object-cover shrink-0 bg-black"
                        />
                        <div className="min-w-0">
                          <p className="font-body text-label-sm text-light-primary truncate">
                            ✓ Link YouTube Valid (ID: {extractYouTubeVideoId(newMovieStream)})
                          </p>
                          <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                            Siap ditayangkan langsung di player My Channel
                          </p>
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveMovie}
                      className="w-full py-2 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors duration-state-change inline-flex items-center justify-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        {editingMovieId !== null ? 'save' : 'add'}
                      </span>
                      <span>
                        {editingMovieId !== null
                          ? 'Simpan Perubahan Video My Channel'
                          : 'Tambah Video YouTube ke My Channel'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {movies.map((m) => (
                    <article
                      key={m.id}
                      className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-2.5 shadow-sm flex items-center gap-2.5"
                    >
                      <AtelierImage
                        src={m.poster || toYouTubeThumbnailUrl(m.streamUrl) || ''}
                        alt={m.title}
                        className="w-16 h-16 rounded-md object-cover shrink-0 bg-light-surface-container-low"
                      />
                      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-body text-label-sm text-light-primary truncate">
                            {m.genre} • {m.duration}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => toggleMovieFeatured(m.id)}
                              className={`px-2 py-0.5 rounded-full font-body text-label-sm ${
                                m.featured
                                  ? 'bg-champagne-cream text-on-champagne-cream'
                                  : 'bg-light-surface-container-high text-light-on-surface-variant'
                              }`}
                            >
                              {m.featured ? '★ Unggulan' : 'Unggulan'}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleMoviePublished(m.id)}
                              className={`px-2 py-0.5 rounded-full font-body text-label-sm ${
                                m.published
                                  ? 'bg-light-primary text-light-on-primary'
                                  : 'bg-light-surface-container-high text-light-on-surface-variant'
                              }`}
                            >
                              {m.published ? 'Tayang' : 'Draft'}
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-body text-title-md text-light-on-surface truncate">
                            {m.title}
                          </h4>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditMovie(m)}
                              className="px-2 py-0.5 rounded-full bg-light-primary-container/30 text-light-primary font-body text-label-sm"
                            >
                              Edit
                            </button>
                            {confirmDeleteKey === `movie-${m.id}` ? (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    deleteMovie(m.id);
                                    setConfirmDeleteKey(null);
                                  }}
                                  className="px-2 py-0.5 rounded-full bg-light-error text-light-on-error font-body text-label-sm"
                                >
                                  Ya
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="px-2 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(`movie-${m.id}`)}
                                aria-label={`Hapus video ${m.title}`}
                                className="px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm shrink-0"
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            ) : mediaSubTab === 'tv' ? (
              <>
                {/* Impor Otomatis Playlist .m3u / .m3u8 IPTV */}
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-body text-title-md text-light-on-surface flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                          playlist_add
                        </span>
                        <span>Impor Playlist .M3U / .M3U8 Otomatis</span>
                      </h2>
                      <p className="font-body text-label-sm text-light-on-surface-variant">
                        Unggah file playlist <code className="font-mono">.m3u</code> atau masukkan URL IPTV untuk memasukkan saluran TV otomatis lengkap dengan logo &amp; kategori.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-2 font-body text-label-sm text-light-on-surface cursor-pointer">
                        <input
                          type="checkbox"
                          checked={enableLiveTv}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setEnableLiveTv(checked);
                            updateMovieApiSettings({ ...movieApiSettings, enableLiveTv: checked });
                          }}
                          className="rounded text-light-primary focus:ring-light-primary"
                        />
                        <span>Aktifkan Free TV Live</span>
                      </label>
                      <label className="inline-flex items-center gap-2 font-body text-label-sm text-light-primary cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          checked={enableStreamRelay}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setEnableStreamRelay(checked);
                            updateMovieApiSettings({
                              ...movieApiSettings,
                              enableStreamRelay: checked,
                            });
                          }}
                          className="rounded text-light-primary focus:ring-light-primary"
                        />
                        <span>Server Stream Relay (Bypass CORS)</span>
                      </label>
                    </div>
                  </div>
                  <p className="font-body text-[11px] text-light-on-surface-variant">
                    Saat <strong>Server Stream Relay</strong> aktif, siaran Free TV Live (.m3u8 / MP4) diteruskan melalui server aplikasi untuk melewati blokir CORS browser (khusus pemutaran di dalam aplikasi).
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <label
                      htmlFor="upload-tv-m3u-file"
                      className="cursor-pointer rounded-lg border border-dashed border-light-primary/70 bg-light-surface-container-lowest hover:bg-light-surface-container-high px-3 py-2.5 flex items-center justify-center gap-2 font-body text-label-lg text-light-primary transition-colors"
                    >
                      <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                        upload_file
                      </span>
                      <span>{importingM3u ? 'Memproses Playlist...' : 'Upload File .M3U / .M3U8'}</span>
                      <input
                        id="upload-tv-m3u-file"
                        type="file"
                        accept=".m3u,.m3u8,.txt,audio/x-mpegurl,application/vnd.apple.mpegurl"
                        disabled={importingM3u}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            void handleUploadM3uFile(f);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={tvPlaylistUrl}
                        onChange={(e) => setTvPlaylistUrl(e.target.value)}
                        placeholder="https://iptv-org.github.io/iptv/countries/id.m3u"
                        className="flex-1 min-w-0 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={importingM3u}
                        onClick={handleImportM3u}
                        className="px-3 py-2 rounded-md bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0 hover:opacity-90 disabled:opacity-50"
                      >
                        {importingM3u ? '...' : 'Impor URL'}
                      </button>
                    </div>
                  </div>

                  {m3uUploadFeedback && (
                    <p className="rounded-md bg-light-surface-container-high border border-light-outline-variant/60 px-3 py-1.5 font-body text-label-sm text-light-on-surface">
                      {m3uUploadFeedback}
                    </p>
                  )}
                </div>

                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
                  <h2 className="font-body text-title-md text-light-on-surface">
                    Tambah Saluran TV Manual
                  </h2>
                  <div className="flex flex-col gap-2">
                    <input
                      type="text"
                      value={newTvName}
                      onChange={(e) => setNewTvName(e.target.value)}
                      placeholder="Nama saluran (mis. NHK World Open TV)"
                      className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={newTvCategory}
                        onChange={(e) => setNewTvCategory(e.target.value as TvCategory)}
                        className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                      >
                        <option value="Hiburan">Hiburan</option>
                        <option value="Berita">Berita</option>
                        <option value="Sains & Edukasi">Sains &amp; Edukasi</option>
                        <option value="Musik">Musik</option>
                        <option value="Animasi">Animasi</option>
                        <option value="Lifestyle">Lifestyle</option>
                      </select>
                      <input
                        type="text"
                        value={newTvCountry}
                        onChange={(e) => setNewTvCountry(e.target.value)}
                        placeholder="Negara (mis. Global)"
                        className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={newTvStreamUrl}
                        onChange={(e) => setNewTvStreamUrl(e.target.value)}
                        placeholder="URL .m3u8 / .mp4"
                        className="col-span-2 w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                      <select
                        value={newTvProtocol}
                        onChange={(e) => setNewTvProtocol(e.target.value as StreamProtocol)}
                        className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                      >
                        <option value="hls">HLS</option>
                        <option value="mp4">MP4</option>
                        <option value="embed">Embed</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddTvChannel}
                      className="w-full py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors"
                    >
                      + Tambah Saluran TV
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {tvChannels.map((ch) => (
                    <article
                      key={ch.id}
                      className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-2.5 shadow-sm flex items-center gap-2.5"
                    >
                      <AtelierImage
                        src={ch.logo}
                        alt={ch.name}
                        className="w-12 h-12 rounded-md object-cover shrink-0 bg-light-surface-container-low"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-body text-label-sm text-light-primary truncate">
                            {ch.category} • {ch.protocol.toUpperCase()}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleTvChannelPublished(ch.id)}
                            className={`px-2 py-0.5 rounded-full font-body text-label-sm ${
                              ch.published
                                ? 'bg-light-primary text-light-on-primary'
                                : 'bg-light-surface-container-high text-light-on-surface-variant'
                            }`}
                          >
                            {ch.published ? 'Tayang' : 'Draft'}
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <h4 className="font-body text-title-md text-light-on-surface truncate">
                            {ch.name}
                          </h4>
                          {confirmDeleteKey === `tv-${ch.id}` ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  deleteTvChannel(ch.id);
                                  setConfirmDeleteKey(null);
                                }}
                                className="px-2 py-0.5 rounded-full bg-light-error text-light-on-error font-body text-label-sm"
                              >
                                Ya
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="px-2 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(`tv-${ch.id}`)}
                              aria-label={`Hapus saluran ${ch.name}`}
                              className="px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm shrink-0"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            ) : mediaSubTab === 'songs' ? (
              <AdminSongsPanel />
            ) : (
              <>
                {/* Pengaturan Channel & Siaran Live TikTok */}
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3.5 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-body text-title-md text-light-on-surface">
                        Pengaturan Live Streaming Akun TikTok Bunawan
                      </h2>
                      <p className="font-body text-[11px] text-light-on-surface-variant">
                        Hubungkan username akun TikTok Bunawan agar siaran Live atau simulcast tampil langsung di halaman Live Streaming Bunawan Atelier.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {ttSaved && (
                        <span className="px-2 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm">
                          Tersimpan
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => navigate('live-streaming')}
                        className="px-3 py-1.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant font-body text-label-sm hover:border-light-primary"
                      >
                        Buka Halaman Live
                      </button>
                    </div>
                  </div>

                  {/* Step 1: Akun TikTok & Deteksi Otomatis */}
                  <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-body text-label-sm font-semibold text-light-primary">
                        01. Sambungkan Akun TikTok Bunawan
                      </span>
                      {ttLastSyncedAt && (
                        <span className="font-body text-[11px] text-light-on-surface-variant tabular-nums">
                          Terakhir cek: {ttLastSyncedAt} WIB
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={ttHandle}
                        onChange={(e) => {
                          const rawVal = e.target.value;
                          setTtHandle(rawVal);
                          if (rawVal.trim()) {
                            const normalized = normalizeTikTokHandle(rawVal);
                            if (
                              !ttLiveUrl.trim() ||
                              /^https?:\/\/(www\.)?tiktok\.com\/@[^/]+\/live\/?$/i.test(
                                ttLiveUrl.trim()
                              )
                            ) {
                              setTtLiveUrl(toTikTokLiveWebUrl(normalized));
                            }
                          }
                        }}
                        placeholder="Username akun TikTok (mis. @bunawan atau link tiktok.com/@bunawan/live)"
                        className="flex-1 min-w-0 rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={ttCheckingLive}
                        onClick={handleDetectTikTokAccountLive}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm font-semibold shadow-sm hover:opacity-95 disabled:opacity-55 shrink-0"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          sensors
                        </span>
                        <span>
                          {ttCheckingLive ? 'Menghubungkan...' : 'Cek & Tarik Live TikTok'}
                        </span>
                      </button>
                    </div>

                    {ttCheckResult && (
                      <div
                        className={`rounded-md border px-3 py-2 flex flex-col gap-1 text-[11px] font-body ${
                          ttCheckResult.isLive
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                            : 'bg-light-surface-container-low border-light-outline-variant/60 text-light-on-surface'
                        }`}
                      >
                        <p className="font-semibold">{ttCheckResult.message}</p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-light-on-surface-variant">
                          {ttCheckResult.nickname && <span>Nama Akun: {ttCheckResult.nickname}</span>}
                          {ttCheckResult.roomId && (
                            <span className="font-mono">Room ID: {ttCheckResult.roomId}</span>
                          )}
                          {typeof ttCheckResult.viewerCount === 'number' && (
                            <span className="tabular-nums">
                              Penonton: {ttCheckResult.viewerCount.toLocaleString('id-ID')}
                            </span>
                          )}
                          {ttCheckResult.hlsPullUrl && (
                            <span className="text-emerald-700 font-semibold">
                              Stream HLS (.m3u8) berhasil ditarik
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-0.5">
                      <label className="inline-flex items-center gap-2 rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-1.5 font-body text-label-sm text-light-on-surface cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ttAutoDetectLive}
                          onChange={(e) => setTtAutoDetectLive(e.target.checked)}
                          className="rounded text-light-primary focus:ring-light-primary"
                        />
                        <span>Auto-Deteksi Live Akun TikTok di Halaman Pengunjung</span>
                      </label>
                      <label className="inline-flex items-center gap-2 rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-1.5 font-body text-label-sm text-light-on-surface cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ttIsLiveNow}
                          onChange={(e) => setTtIsLiveNow(e.target.checked)}
                          className="rounded text-rose-600 focus:ring-rose-500"
                        />
                        <span className="font-semibold">
                          Status: {ttIsLiveNow ? 'SEDANG LIVE SEKARANG' : 'Terjadwal / Offline'}
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Step 2: Sumber Stream Pemutar Dalam Halaman */}
                  {(() => {
                    const detectedSource = classifyLiveStreamSource(
                      ttStreamUrl || ttEmbedUrl
                    );
                    const formatHint =
                      detectedSource.kind === 'hls'
                        ? 'Terdeteksi: Live HLS (.m3u8) · Diputar langsung di pemutar Bunawan Atelier'
                        : detectedSource.kind === 'video'
                          ? 'Terdeteksi: Video MP4/WebM · Diputar langsung di pemutar Bunawan Atelier'
                          : detectedSource.kind === 'youtube'
                            ? 'Terdeteksi: Siaran YouTube Live / Video · Diputar langsung di dalam halaman'
                            : detectedSource.kind === 'tiktok-embed'
                              ? 'Terdeteksi: Embed Video TikTok · Diputar langsung di dalam halaman'
                              : detectedSource.kind === 'tiktok-live-page'
                                ? 'Info: Link /live web TikTok tidak mengizinkan iframe langsung; halaman memakai Auto-Deteksi Akun TikTok atau link .m3u8 / YouTube Live'
                                : detectedSource.kind === 'iframe'
                                  ? 'Terdeteksi: Embed Player Eksternal'
                                  : 'Kosongkan jika menggunakan Auto-Deteksi Live langsung dari Akun TikTok di atas';
                    return (
                      <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2">
                        <span className="font-body text-label-sm font-semibold text-light-primary">
                          02. Link Pemutar Siaran Dalam Halaman (Opsional / Simulcast)
                        </span>
                        <input
                          type="url"
                          value={ttStreamUrl}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTtStreamUrl(val);
                            setTtEmbedUrl(val);
                          }}
                          placeholder="Tempel link .m3u8 (TikTok HLS / OBS / Restream), .mp4, YouTube Live, atau Video TikTok"
                          className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-1.5 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                        />
                        <p className="font-body text-[11px] text-light-on-surface-variant">
                          {formatHint}
                        </p>
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    <div className="flex flex-col gap-1">
                      <label className="font-body text-[11px] font-medium text-light-on-surface-variant">
                        Nama Channel
                      </label>
                      <input
                        type="text"
                        value={ttDisplayName}
                        onChange={(e) => setTtDisplayName(e.target.value)}
                        placeholder="Bunawan Atelier Official"
                        className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-body text-[11px] font-medium text-light-on-surface-variant">
                        Tautan Web TikTok Live
                      </label>
                      <input
                        type="url"
                        value={ttLiveUrl}
                        onChange={(e) => setTtLiveUrl(e.target.value)}
                        placeholder="https://www.tiktok.com/@bunawan/live"
                        className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-body text-[11px] font-medium text-light-on-surface-variant">
                        Label Studio / Pemirsa
                      </label>
                      <input
                        type="text"
                        value={ttViewerLabel}
                        onChange={(e) => setTtViewerLabel(e.target.value)}
                        placeholder="TikTok Live Studio"
                        className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={ttTitle}
                    onChange={(e) => setTtTitle(e.target.value)}
                    placeholder="Judul Siaran Live TikTok..."
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={ttDesc}
                    onChange={(e) => setTtDesc(e.target.value)}
                    placeholder="Deskripsi siaran langsung..."
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                  <input
                    type="text"
                    value={ttAnnouncement}
                    onChange={(e) => setTtAnnouncement(e.target.value)}
                    placeholder="Pengumuman / catatan voucher penonton live..."
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const normalizedHandle = normalizeTikTokHandle(ttHandle);
                        const resolvedWebUrl =
                          ttLiveUrl.trim() || toTikTokLiveWebUrl(normalizedHandle);
                        setTtHandle(normalizedHandle);
                        setTtLiveUrl(resolvedWebUrl);
                        updateTiktokLiveSettings({
                          ...tiktokLiveSettings,
                          channelHandle: normalizedHandle,
                          channelDisplayName: ttDisplayName.trim() || 'Bunawan Atelier Official',
                          liveUrl: resolvedWebUrl,
                          embedUrl: (ttEmbedUrl || ttStreamUrl || '').trim(),
                          streamUrl: (ttStreamUrl || ttEmbedUrl || '').trim(),
                          autoDetectLive: ttAutoDetectLive,
                          lastSyncedAt: ttLastSyncedAt,
                          streamTitle: ttTitle.trim() || 'Live Streaming Bunawan Atelier',
                          streamDescription: ttDesc.trim(),
                          isLiveNow: ttIsLiveNow,
                          viewerCountLabel: (ttViewerLabel || '').trim() || 'TikTok Live Studio',
                          announcement: (ttAnnouncement || '').trim(),
                        });
                        setTtSaved(true);
                        showToast('Pengaturan Live Streaming TikTok disimpan');
                        window.setTimeout(() => setTtSaved(false), 2200);
                      }}
                      className="px-4 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm shadow-sm hover:opacity-95"
                    >
                      Simpan Pengaturan Live
                    </button>
                  </div>
                </div>

                {/* Tambah & Kelola Jadwal Live Streaming TikTok */}
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3.5 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-body text-title-md text-light-on-surface">
                      Jadwal Live Streaming TikTok ({tiktokLiveSettings.schedules.length})
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={ttSchedTitle}
                      onChange={(e) => setTtSchedTitle(e.target.value)}
                      placeholder="Judul sesi live (mis. Flash Sale Kebaya)"
                      className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    <input
                      type="text"
                      value={ttSchedDayDate}
                      onChange={(e) => setTtSchedDayDate(e.target.value)}
                      placeholder="Hari / Tanggal (mis. Setiap Jumat)"
                      className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    <input
                      type="text"
                      value={ttSchedTime}
                      onChange={(e) => setTtSchedTime(e.target.value)}
                      placeholder="Jam tayang (mis. 19:30 – 21:00 WIB)"
                      className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    <input
                      type="text"
                      value={ttSchedHost}
                      onChange={(e) => setTtSchedHost(e.target.value)}
                      placeholder="Host siaran"
                      className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    <input
                      type="text"
                      value={ttSchedTopic}
                      onChange={(e) => setTtSchedTopic(e.target.value)}
                      placeholder="Topik & produk unggulan yang dibahas"
                      className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    <input
                      type="text"
                      value={ttSchedTag}
                      onChange={(e) => setTtSchedTag(e.target.value)}
                      placeholder="Label promo (mis. Voucher Live)"
                      className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                  </div>

                  {ttSchedError && (
                    <p className="font-body text-label-sm text-light-error">{ttSchedError}</p>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        if (!ttSchedTitle.trim()) {
                          setTtSchedError('Masukkan judul sesi live terlebih dahulu.');
                          return;
                        }
                        setTtSchedError(null);
                        const nextItem: TikTokLiveScheduleItem = {
                          id: `tt-sched-${Date.now()}`,
                          title: ttSchedTitle.trim(),
                          dayDateLabel: ttSchedDayDate.trim() || 'Jadwal Terbaru',
                          timeLabel: ttSchedTime.trim() || '19:30 WIB',
                          hostName: ttSchedHost.trim() || 'Tim Bunawan Atelier',
                          topic: ttSchedTopic.trim() || 'Siaran langsung etalase & tanya jawab styling',
                          featuredTag: ttSchedTag.trim() || 'TikTok Live',
                          published: true,
                        };
                        updateTiktokLiveSettings({
                          ...tiktokLiveSettings,
                          schedules: [nextItem, ...tiktokLiveSettings.schedules],
                        });
                        setTtSchedTitle('');
                        setTtSchedDayDate('');
                        setTtSchedTime('');
                        setTtSchedTopic('');
                        setTtSchedTag('');
                        showToast('Jadwal Live TikTok ditambahkan');
                      }}
                      className="px-4 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shadow-sm hover:opacity-90"
                    >
                      + Tambah Jadwal Live
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                    {tiktokLiveSettings.schedules.map((item) => (
                      <article
                        key={item.id}
                        className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-body text-[11px] font-semibold text-light-primary">
                            {item.dayDateLabel} · {item.timeLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateTiktokLiveSettings({
                                ...tiktokLiveSettings,
                                schedules: tiktokLiveSettings.schedules.map((s) =>
                                  s.id === item.id ? { ...s, published: !s.published } : s
                                ),
                              })
                            }
                            className={`px-2 py-0.5 rounded-full font-body text-[11px] ${
                              item.published
                                ? 'bg-light-primary text-light-on-primary'
                                : 'bg-light-surface-container-high text-light-on-surface-variant'
                            }`}
                          >
                            {item.published ? 'Tayang' : 'Draft'}
                          </button>
                        </div>
                        <h4 className="font-body text-title-md text-light-on-surface truncate">
                          {item.title}
                        </h4>
                        <p className="font-body text-[11px] text-light-on-surface-variant line-clamp-2">
                          {item.topic}
                        </p>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="font-body text-[11px] text-light-on-surface-variant">
                            Host: {item.hostName}
                          </span>
                          {confirmDeleteKey === `ttsched-${item.id}` ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  updateTiktokLiveSettings({
                                    ...tiktokLiveSettings,
                                    schedules: tiktokLiveSettings.schedules.filter(
                                      (s) => s.id !== item.id
                                    ),
                                  });
                                  setConfirmDeleteKey(null);
                                }}
                                className="px-2 py-0.5 rounded-full bg-light-error text-light-on-error font-body text-label-sm"
                              >
                                Ya
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="px-2 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(`ttsched-${item.id}`)}
                              className="px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm shrink-0"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              </>
            )}
          </section>
        )}
        {activeTab === 'payment' && (
          <section className="flex flex-col gap-3">
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-body text-title-md text-light-on-surface">
                  Pengaturan QRIS &amp; Rekening
                </h2>
                {paySaved && (
                  <span className="px-2 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm">
                    Tersimpan
                  </span>
                )}
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-2.5">
                <button
                  type="button"
                  onClick={() => setQrisPreviewOpen(true)}
                  aria-label="Perbesar Pratinjau QRIS Toko"
                  className="w-20 h-20 rounded-md bg-white border border-light-outline-variant/80 p-1 flex items-center justify-center shrink-0 overflow-hidden hover:border-light-primary transition-colors"
                >
                  <img
                    src={
                      qrisImageUrl ||
                      generateFallbackQrisDataUrl({
                        rekHolder: rekHolder || 'Bunawan Atelier',
                        qrisFilename: qrisFilename || 'qris_bunawan_2026.png',
                      })
                    }
                    alt="Pratinjau QRIS Toko"
                    className="w-full h-full object-contain"
                  />
                </button>
                <div className="flex-1 min-w-0">
                  <p className="font-body text-label-lg text-light-on-surface">
                    {qrisImageUrl ? 'Gambar QRIS Kustom Toko' : 'QRIS Otomatis Bunawan Atelier'}
                  </p>
                  <p className="font-body text-label-sm text-light-on-surface-variant truncate">
                    {qrisFilename} · Klik gambar untuk perbesar
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setQrisPreviewOpen(true)}
                    className="px-3 py-1.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:border-light-primary whitespace-nowrap"
                  >
                    Pratinjau
                  </button>
                  <label
                    htmlFor="admin-qris-upload"
                    className="cursor-pointer px-3 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0 whitespace-nowrap"
                  >
                    Upload QRIS
                  </label>
                </div>
                <input
                  id="admin-qris-upload"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) readImageFile(file, (url, name) => {
                      setQrisImageUrl(url);
                      setQrisFilename(name);
                    });
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="admin-bank-name"
                    className="font-body text-label-sm text-light-on-surface-variant"
                  >
                    Nama Bank
                  </label>
                  <input
                    id="admin-bank-name"
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="admin-rek-no"
                    className="font-body text-label-sm text-light-on-surface-variant"
                  >
                    No. Rekening
                  </label>
                  <input
                    id="admin-rek-no"
                    type="text"
                    value={rekNo}
                    onChange={(e) => setRekNo(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="admin-rek-holder"
                  className="font-body text-label-sm text-light-on-surface-variant"
                >
                  Atas Nama Rekening
                </label>
                <input
                  id="admin-rek-holder"
                  type="text"
                  value={rekHolder}
                  onChange={(e) => setRekHolder(e.target.value)}
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={handleSavePayment}
                className="w-full py-2.5 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors duration-state-change inline-flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  save
                </span>
                <span>Simpan QRIS &amp; No. Rekening</span>
              </button>
            </div>
          </section>
        )}

        {/* TAB 7: Pengaturan Open-Source Free Map, Pilihan Map Lain, WebSocket, Free TV & Movie Streaming */}
        {activeTab === 'integrations' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            {/* 1. Open-Source Free Map & Other Map Providers */}
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                    public
                  </span>
                  <h2 className="font-body text-title-md text-light-on-surface truncate">
                    Open-Source Free Map &amp; Pilihan Lain
                  </h2>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0">
                  {MAP_PROVIDER_PRESETS[mapProvider].requiresKey ? 'API Key' : 'Gratis'}
                </span>
              </div>

              {/* Live Map Preview */}
              <OpenSourceMap trips={trips} heightClass="h-28" hideLayerSwitcher />

              <div className="flex flex-col gap-1">
                <label htmlFor="map-provider" className="font-body text-label-sm text-light-on-surface-variant">
                  Pilih Peta (Open-Source Gratis / Satelit / Provider Lain)
                </label>
                <select
                  id="map-provider"
                  value={mapProvider}
                  onChange={(e) => handleProviderChange(e.target.value as MapProviderPreset)}
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                >
                  <optgroup label="Open-Source Free Map (Tanpa API Key)">
                    {freeMapPresets.map((key) => (
                      <option key={key} value={key}>
                        {MAP_PROVIDER_PRESETS[key].label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Pilihan Map Lainnya (Satelit / API Key / Custom)">
                    {otherMapPresets.map((key) => (
                      <option key={key} value={key}>
                        {MAP_PROVIDER_PRESETS[key].label}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="map-tile-url" className="font-body text-label-sm text-light-on-surface-variant">
                  Tile Server URL ({'{z}/{x}/{y}'} &amp; {'{apikey}'})
                </label>
                <input
                  id="map-tile-url"
                  type="text"
                  value={mapTileUrl}
                  onChange={(e) => {
                    setMapProvider('custom');
                    setMapTileUrl(e.target.value);
                  }}
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label htmlFor="map-api-key" className="font-body text-label-sm text-light-on-surface-variant">
                    API Key Map (Jika perlu)
                  </label>
                  <input
                    id="map-api-key"
                    type="password"
                    value={mapApiKey}
                    onChange={(e) => setMapApiKey(e.target.value)}
                    placeholder="Kosong = Free OSM"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="map-zoom" className="font-body text-label-sm text-light-on-surface-variant">
                    Default Zoom (1–18)
                  </label>
                  <input
                    id="map-zoom"
                    type="number"
                    min={1}
                    max={18}
                    value={mapZoom}
                    onChange={(e) => setMapZoom(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="map-attribution" className="font-body text-label-sm text-light-on-surface-variant">
                  Atribusi Peta
                </label>
                <input
                  id="map-attribution"
                  type="text"
                  value={mapAttribution}
                  onChange={(e) => setMapAttribution(e.target.value)}
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between gap-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/70 px-3 py-2">
                <label htmlFor="map-show-zoom" className="font-body text-label-sm text-light-on-surface">
                  Tampilkan Tombol Zoom (+/-) di Peta
                </label>
                <input
                  id="map-show-zoom"
                  type="checkbox"
                  checked={mapShowZoom}
                  onChange={(e) => setMapShowZoom(e.target.checked)}
                  className="rounded text-light-primary focus:ring-light-primary"
                />
              </div>

              <div className="flex items-center justify-between gap-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/70 px-3 py-2">
                <label htmlFor="map-allow-switch" className="font-body text-label-sm text-light-on-surface">
                  Izinkan Pengunjung Ganti Gaya Peta
                </label>
                <input
                  id="map-allow-switch"
                  type="checkbox"
                  checked={mapAllowSwitch}
                  onChange={(e) => setMapAllowSwitch(e.target.checked)}
                  className="rounded text-light-primary focus:ring-light-primary"
                />
              </div>

              <button
                type="button"
                onClick={handleSaveMapApi}
                className="w-full py-2 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  save
                </span>
                <span>{mapSaved ? 'Pengaturan Peta Tersimpan' : 'Simpan Pengaturan Peta'}</span>
              </button>
            </div>

            {/* 2. WebSocket Settings */}
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                    hub
                  </span>
                  <h2 className="font-body text-title-md text-light-on-surface truncate">
                    Pengaturan WebSocket
                  </h2>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full font-body text-label-sm shrink-0 ${
                    wsStatus === 'connected'
                      ? 'bg-light-primary text-light-on-primary'
                      : wsStatus === 'error'
                        ? 'bg-light-error-container text-light-on-error-container'
                        : 'bg-champagne-cream text-on-champagne-cream'
                  }`}
                >
                  {wsBadgeLabel}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="ws-url" className="font-body text-label-sm text-light-on-surface-variant">
                  WebSocket Endpoint URL
                </label>
                <input
                  id="ws-url"
                  type="text"
                  value={wsUrl}
                  onChange={(e) => setWsUrl(e.target.value)}
                  placeholder="wss://stream.bunawanatelier.id/ws"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label htmlFor="ws-channel" className="font-body text-label-sm text-light-on-surface-variant">
                    Channel / Topic
                  </label>
                  <input
                    id="ws-channel"
                    type="text"
                    value={wsChannel}
                    onChange={(e) => setWsChannel(e.target.value)}
                    placeholder="atelier-live-sync"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="ws-token" className="font-body text-label-sm text-light-on-surface-variant">
                    Auth Token (Opsional)
                  </label>
                  <input
                    id="ws-token"
                    type="password"
                    value={wsAuthToken}
                    onChange={(e) => setWsAuthToken(e.target.value)}
                    placeholder="Bearer / Secret"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/70 px-3 py-2">
                <label htmlFor="ws-enabled" className="font-body text-label-sm text-light-on-surface">
                  Aktifkan Sinkronisasi Real-Time
                </label>
                <input
                  id="ws-enabled"
                  type="checkbox"
                  checked={wsEnabled}
                  onChange={(e) => setWsEnabled(e.target.checked)}
                  className="rounded text-light-primary focus:ring-light-primary"
                />
              </div>

              <div className="flex items-center justify-between gap-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/70 px-3 py-2">
                <label htmlFor="ws-reconnect" className="font-body text-label-sm text-light-on-surface">
                  Auto-Reconnect Otomatis
                </label>
                <input
                  id="ws-reconnect"
                  type="checkbox"
                  checked={wsAutoReconnect}
                  onChange={(e) => setWsAutoReconnect(e.target.checked)}
                  className="rounded text-light-primary focus:ring-light-primary"
                />
              </div>

              {wsLastEvent && (
                <p className="font-mono text-[10px] text-light-on-surface-variant bg-light-surface-container-lowest px-2.5 py-1.5 rounded-md border border-light-outline-variant/60">
                  {wsLastEvent}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    connectWebSocket({
                      enabled: true,
                      url: wsUrl,
                      channel: wsChannel,
                      authToken: wsAuthToken,
                      autoReconnect: wsAutoReconnect,
                    })
                  }
                  className="py-2 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg hover:opacity-90 transition-opacity"
                >
                  Tes Koneksi WS
                </button>
                <button
                  type="button"
                  onClick={handleSaveWs}
                  className="py-2 px-3 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    save
                  </span>
                  <span>{wsSaved ? 'WebSocket Tersimpan' : 'Simpan WebSocket'}</span>
                </button>
              </div>
            </div>

            {/* 3. Open-Source Free TV Streaming, Movie Video Streaming & Other API Choices */}
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                    live_tv
                  </span>
                  <h2 className="font-body text-title-md text-light-on-surface truncate">
                    Free TV &amp; My Channel (YouTube) API
                  </h2>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm uppercase shrink-0">
                  {movieProtocol}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="stream-preset" className="font-body text-label-sm text-light-on-surface-variant">
                  Sumber Streaming (YouTube My Channel &amp; Free TV)
                </label>
                <select
                  id="stream-preset"
                  value={streamProvider}
                  onChange={(e) =>
                    handleStreamProviderChange(e.target.value as StreamingProviderPreset)
                  }
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                >
                  {(Object.keys(STREAMING_PROVIDER_PRESETS) as StreamingProviderPreset[]).map(
                    (key) => (
                      <option key={key} value={key}>
                        {STREAMING_PROVIDER_PRESETS[key].label}
                      </option>
                    )
                  )}
                </select>
                <p className="font-body text-[10px] text-light-on-surface-variant">
                  {STREAMING_PROVIDER_PRESETS[streamProvider].desc}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center justify-between gap-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/70 px-2.5 py-2">
                  <label htmlFor="enable-movies" className="font-body text-label-sm text-light-on-surface">
                    My Channel
                  </label>
                  <input
                    id="enable-movies"
                    type="checkbox"
                    checked={enableMovies}
                    onChange={(e) => setEnableMovies(e.target.checked)}
                    className="rounded text-light-primary focus:ring-light-primary"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/70 px-2.5 py-2">
                  <label htmlFor="enable-livetv" className="font-body text-label-sm text-light-on-surface">
                    Free TV Live
                  </label>
                  <input
                    id="enable-livetv"
                    type="checkbox"
                    checked={enableLiveTv}
                    onChange={(e) => setEnableLiveTv(e.target.checked)}
                    className="rounded text-light-primary focus:ring-light-primary"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="tv-m3u-url" className="font-body text-label-sm text-light-on-surface-variant">
                  URL atau Upload File Playlist .M3U Open-Source Free TV (IPTV-org / Free-TV)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <input
                    id="tv-m3u-url"
                    type="text"
                    value={tvPlaylistUrl}
                    onChange={(e) => setTvPlaylistUrl(e.target.value)}
                    placeholder="https://iptv-org.github.io/iptv/languages/eng.m3u"
                    className="flex-1 min-w-[200px] rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={importingM3u}
                    onClick={handleImportM3u}
                    className="px-3 py-1.5 rounded-md bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0 hover:opacity-90 disabled:opacity-50"
                  >
                    {importingM3u ? '...' : 'Impor URL'}
                  </button>
                  <label
                    htmlFor="upload-tv-m3u-file-api"
                    className="cursor-pointer px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-sm shrink-0 hover:bg-light-primary-container inline-flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      upload_file
                    </span>
                    <span>Upload .M3U</span>
                    <input
                      id="upload-tv-m3u-file-api"
                      type="file"
                      accept=".m3u,.m3u8,.txt,audio/x-mpegurl,application/vnd.apple.mpegurl"
                      disabled={importingM3u}
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          void handleUploadM3uFile(f);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                </div>
                {m3uUploadFeedback && (
                  <p className="font-body text-label-sm text-light-primary">{m3uUploadFeedback}</p>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="movie-api-base" className="font-body text-label-sm text-light-on-surface-variant">
                  Base URL API Streaming / CDN Cadangan
                </label>
                <input
                  id="movie-api-base"
                  type="text"
                  value={movieBaseUrl}
                  onChange={(e) => setMovieBaseUrl(e.target.value)}
                  placeholder="https://commondatastorage.googleapis.com/gtv-videos-bucket/sample"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="movie-api-key" className="font-body text-label-sm text-light-on-surface-variant">
                  API Key Streaming (Opsional — Kosongkan untuk YouTube / Open-Source)
                </label>
                <input
                  id="movie-api-key"
                  type="password"
                  value={movieApiKey}
                  onChange={(e) => setMovieApiKey(e.target.value)}
                  placeholder="Opsional untuk YouTube Data / Private CDN"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label htmlFor="movie-protocol" className="font-body text-label-sm text-light-on-surface-variant">
                    Protokol Player
                  </label>
                  <select
                    id="movie-protocol"
                    value={movieProtocol}
                    onChange={(e) => setMovieProtocol(e.target.value as StreamProtocol)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    <option value="hls">HLS (.m3u8) Free TV</option>
                    <option value="mp4">MP4 / WebM Direct</option>
                    <option value="embed">Embed Iframe (YouTube)</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="movie-quality" className="font-body text-label-sm text-light-on-surface-variant">
                    Kualitas Default
                  </label>
                  <select
                    id="movie-quality"
                    value={movieQuality}
                    onChange={(e) =>
                      setMovieQuality(e.target.value as MovieApiSettings['defaultQuality'])
                    }
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    <option value="1080p HD">1080p HD</option>
                    <option value="720p HD">720p HD</option>
                    <option value="Auto">Auto</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/70 px-3 py-2">
                <label htmlFor="movie-autoplay" className="font-body text-label-sm text-light-on-surface">
                  Auto-Play Saat Membuka My Channel / TV
                </label>
                <input
                  id="movie-autoplay"
                  type="checkbox"
                  checked={movieAutoPlay}
                  onChange={(e) => setMovieAutoPlay(e.target.checked)}
                  className="rounded text-light-primary focus:ring-light-primary"
                />
              </div>

              <div className="flex items-center justify-between gap-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/70 px-3 py-2">
                <div className="min-w-0">
                  <label htmlFor="movie-stream-relay" className="font-body text-label-sm text-light-on-surface block">
                    Server Stream Relay / Proxy (Khusus Di Dalam Aplikasi)
                  </label>
                  <span className="font-body text-[11px] text-light-on-surface-variant block">
                    Teruskan stream .m3u / .m3u8 Free TV Live melalui server untuk mengatasi blokir CORS browser.
                  </span>
                </div>
                <input
                  id="movie-stream-relay"
                  type="checkbox"
                  checked={enableStreamRelay}
                  onChange={(e) => setEnableStreamRelay(e.target.checked)}
                  className="rounded text-light-primary focus:ring-light-primary shrink-0"
                />
              </div>

              <button
                type="button"
                onClick={handleSaveMovieApi}
                className="w-full py-2.5 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  save
                </span>
                <span>
                  {streamSaved ? 'Pengaturan Streaming Tersimpan' : 'Simpan Pengaturan TV & My Channel'}
                </span>
              </button>
            </div>
          </section>
        )}

        {/* TAB 8: Pengaturan My AI Assistant */}
        {activeTab === 'ai' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6 items-start">
            {/* Card 1: Identitas, Model & Saklar Fitur */}
            <form
              onSubmit={handleSaveAiSettings}
              className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                    auto_awesome
                  </span>
                  <h2 className="font-body text-title-md text-light-on-surface truncate">
                    Pengaturan My AI Assistant
                  </h2>
                </div>
                {aiSaved ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm shrink-0">
                    Tersimpan
                  </span>
                ) : (
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-body text-label-sm shrink-0 ${
                      aiEnabled
                        ? 'bg-champagne-cream text-on-champagne-cream'
                        : 'bg-light-surface-container-high text-light-on-surface-variant'
                    }`}
                  >
                    {aiEnabled ? 'Aktif' : 'Nonaktif'}
                  </span>
                )}
              </div>

              {/* Toggles */}
              <div className="flex flex-col gap-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-3">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-body text-label-lg text-light-on-surface">
                    Aktifkan Fitur My AI Assistant
                  </span>
                  <input
                    type="checkbox"
                    checked={aiEnabled}
                    onChange={(e) => setAiEnabled(e.target.checked)}
                    className="rounded text-light-primary focus:ring-light-primary"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Sinkronkan Konteks Katalog Produk, Preloved &amp; Jastip
                  </span>
                  <input
                    type="checkbox"
                    checked={aiIncludeCatalog}
                    onChange={(e) => setAiIncludeCatalog(e.target.checked)}
                    className="rounded text-light-primary focus:ring-light-primary"
                  />
                </label>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="ai-name" className="font-body text-label-sm text-light-on-surface-variant">
                  Nama Asisten AI
                </label>
                <input
                  id="ai-name"
                  type="text"
                  value={aiName}
                  onChange={(e) => setAiName(e.target.value)}
                  placeholder="Contoh: Balqis"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="ai-tagline" className="font-body text-label-sm text-light-on-surface-variant">
                  Tagline / Subjudul Asisten
                </label>
                <input
                  id="ai-tagline"
                  type="text"
                  value={aiTagline}
                  onChange={(e) => setAiTagline(e.target.value)}
                  placeholder="Contoh: Asisten Kurasi Produk, Jastip & Gaya Butik"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              {/* Pembagian Peran 3 Engine AI (Read-Only Status — API Key tetap di Server) */}
              <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-body text-label-lg font-semibold text-light-on-surface">
                      Pembagian Peran 3 Engine AI
                    </p>
                    <p className="font-body text-[11px] text-light-on-surface-variant">
                      Setiap engine berjalan otomatis sesuai perannya; kunci API tetap disimpan aman di sisi server.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void refreshAiEngineStatus()}
                    disabled={aiEngineStatus.loading}
                    aria-label="Muat ulang status engine AI"
                    className="w-7 h-7 rounded-full bg-light-surface-container-high border border-light-outline-variant flex items-center justify-center text-light-on-surface-variant hover:text-light-primary shrink-0"
                  >
                    <span
                      className={`material-symbols-outlined text-[15px] ${
                        aiEngineStatus.loading ? 'animate-spin' : ''
                      }`}
                      aria-hidden="true"
                    >
                      refresh
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    {
                      key: 'buna',
                      engine: 'Google Gemini',
                      persona: 'Buna · AI Stylist',
                      role: 'Suara publik, pengenalan halaman/fitur, auto-simpan lokasi ke Map Lunea & playlist lagu YouTube',
                      configured: aiEngineStatus.geminiConfigured,
                    },
                    {
                      key: 'balqis',
                      engine: 'OpenRouter.ai',
                      persona: 'BALQIS · AI Sales Agent',
                      role: 'Consultative selling, rekomendasi produk, cek harga/varian/stok, keranjang, checkout & info pesanan',
                      configured: aiEngineStatus.openrouterConfigured,
                    },
                    {
                      key: 'wa',
                      engine: 'xAI Grok',
                      persona: 'Bunawan Customer Support (WA)',
                      role: 'AI Customer Experience & Marketing: layanan pelanggan, tiket komplain, eskalasi manusia, opt-out & draft kampanye',
                      configured: aiEngineStatus.grokConfigured,
                    },
                  ].map((item) => (
                    <div
                      key={item.key}
                      className="rounded-lg border border-light-outline-variant/70 bg-light-surface-container-low p-2.5 flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-body text-label-md font-semibold text-light-on-surface truncate">
                          {item.persona}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full font-body text-[10px] font-semibold shrink-0 ${
                            !aiEngineStatus.checked
                              ? 'bg-light-surface-container-high text-light-on-surface-variant'
                              : item.configured
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {!aiEngineStatus.checked
                            ? 'Cek...'
                            : item.configured
                              ? 'Siap'
                              : 'Cadangan'}
                        </span>
                      </div>
                      <span className="font-body text-[11px] font-medium text-light-primary">
                        Engine: {item.engine}
                      </span>
                      <span className="font-body text-[11px] text-light-on-surface-variant leading-snug">
                        {item.role}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Pilihan Engine AI Utama Asisten Admin / Override */}
              <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-body text-label-lg font-semibold text-light-on-surface">
                      Pilih Engine Utama Mode Admin
                    </p>
                    <p className="font-body text-[11px] text-light-on-surface-variant">
                      Dipakai saat Admin mengobrol dalam mode pengelola; Buna (Gemini), Balqis (OpenRouter.ai), dan WhatsApp (xAI Grok) tetap mengikuti pembagian peran di atas.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        key: 'gemini',
                        title: 'Google Gemini',
                        desc: 'Buna · Suara, Map Lunea & YouTube',
                        targetModel:
                          aiModel === 'gemini-3.5-flash-lite'
                            ? 'gemini-3.5-flash-lite'
                            : 'gemini-4-hydrogen',
                        isSelected:
                          aiModel === 'gemini-4-hydrogen' || aiModel === 'gemini-3.5-flash-lite',
                        configured: aiEngineStatus.geminiConfigured,
                      },
                      {
                        key: 'openrouter',
                        title: 'OpenRouter AI',
                        desc: 'BALQIS · AI Sales Agent',
                        targetModel: 'openrouter' as AiAssistantModel,
                        isSelected: aiModel === 'openrouter',
                        configured: aiEngineStatus.openrouterConfigured,
                      },
                      {
                        key: 'xai-grok',
                        title: 'xAI Grok',
                        desc: 'Bunawan Support · WhatsApp',
                        targetModel: 'xai-grok' as AiAssistantModel,
                        isSelected: aiModel === 'xai-grok',
                        configured: aiEngineStatus.grokConfigured,
                      },
                    ] as const
                  ).map((eng) => (
                    <button
                      key={eng.key}
                      type="button"
                      onClick={() => handleActivateAiEngine(eng.targetModel, eng.title)}
                      aria-pressed={eng.isSelected}
                      className={`text-left rounded-lg border p-2.5 flex flex-col gap-1 transition-all ${
                        eng.isSelected
                          ? 'bg-light-primary-container/25 border-light-primary shadow-sm ring-1 ring-light-primary/40'
                          : 'bg-light-surface-container-low border-light-outline-variant/70 hover:border-light-primary/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-body text-label-md font-semibold text-light-on-surface truncate">
                          {eng.title}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full font-body text-[10px] font-semibold shrink-0 ${
                            eng.isSelected
                              ? 'bg-light-primary text-light-on-primary'
                              : 'bg-light-surface-container-high text-light-on-surface-variant'
                          }`}
                        >
                          {eng.isSelected ? 'Aktif' : 'Pilih'}
                        </span>
                      </div>
                      <span className="font-body text-[11px] text-light-on-surface-variant truncate">
                        {eng.desc}
                      </span>
                      <span
                        className={`font-body text-[10px] font-medium ${
                          !aiEngineStatus.checked
                            ? 'text-light-on-surface-variant'
                            : eng.configured
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {!aiEngineStatus.checked
                          ? 'Memeriksa status...'
                          : eng.configured
                            ? '● API Terintegrasi & Siap'
                            : '○ API Key Belum Diisi'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="ai-model" className="font-body text-label-sm text-light-on-surface-variant">
                    Model / Varian Engine Aktif
                  </label>
                  <select
                    id="ai-model"
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value as AiAssistantModel)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    <option value="gemini-4-hydrogen">Google Gemini — Gemini 4 Hydrogen</option>
                    <option value="gemini-3.5-flash-lite">Google Gemini — Gemini 3.5 Flash Lite (Cepat)</option>
                    <option value="openrouter">OpenRouter AI — Multi-Model Gratis &amp; Pro</option>
                    <option value="xai-grok">xAI Grok — Grok API (Cepat &amp; Ekspresif)</option>
                  </select>
                  <p className="font-body text-[11px] text-light-on-surface-variant leading-snug">
                    Engine terpilih akan diprioritaskan pertama kali oleh Balqis saat membalas chat &amp; perintah suara.
                  </p>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="ai-tone" className="font-body text-label-sm text-light-on-surface-variant">
                    Gaya Bahasa / Persona
                  </label>
                  <select
                    id="ai-tone"
                    value={aiTone}
                    onChange={(e) => setAiTone(e.target.value as AiAssistantTone)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    <option value="ramah-butik">Ramah &amp; Elegan Butik</option>
                    <option value="profesional">Profesional &amp; Terstruktur</option>
                    <option value="playful-kawaii">Ceria &amp; Hangat</option>
                    <option value="ringkas">Singkat &amp; Padat</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="ai-voice-name"
                  className="font-body text-label-sm text-light-on-surface-variant flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                    record_voice_over
                  </span>
                  <span>Suara Interaktif Balqis (Live Voice — Khusus Admin)</span>
                </label>
                <select
                  id="ai-voice-name"
                  value={aiVoiceName}
                  onChange={(e) => setAiVoiceName(e.target.value as AiAssistantVoiceName)}
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                >
                  {BALQIS_VOICE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="font-body text-[11px] text-light-on-surface-variant leading-snug">
                  Pilihan suara ini disembunyikan dari halaman publik dan langsung diterapkan pada fitur Live Voice Balqis.
                </p>
              </div>

              {aiModel === 'gemini-4-hydrogen' && (
                <div className="flex flex-col gap-1">
                  <label htmlFor="ai-thinking" className="font-body text-label-sm text-light-on-surface-variant">
                    Kedalaman Penalaran (Thinking Level)
                  </label>
                  <select
                    id="ai-thinking"
                    value={aiThinking}
                    onChange={(e) => setAiThinking(e.target.value as AiAssistantThinking)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    <option value="LOW">Low — Respons Cepat</option>
                    <option value="MEDIUM">Medium — Seimbang (Rekomendasi)</option>
                    <option value="HIGH">High — Analisis Mendalam</option>
                    <option value="XHIGH">XHigh — Penalaran Maksimal</option>
                  </select>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 py-2.5 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    save
                  </span>
                  <span>Simpan Pengaturan My AI</span>
                </button>
                <button
                  type="button"
                  onClick={resetAiSettings}
                  className="py-2.5 px-4 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:border-light-primary transition-colors"
                >
                  Reset Default
                </button>
              </div>
            </form>

            {/* Card 2: Instruksi Sistem, Pertanyaan Cepat & Uji Coba */}
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                    tune
                  </span>
                  <h2 className="font-body text-title-md text-light-on-surface">
                    Prompt, Sambutan &amp; Uji Coba
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('ai-assistant')}
                  className="px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm hover:opacity-90 shrink-0"
                >
                  Buka My AI
                </button>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="ai-welcome" className="font-body text-label-sm text-light-on-surface-variant">
                  Pesan Sambutan Awal
                </label>
                <textarea
                  id="ai-welcome"
                  rows={2}
                  value={aiWelcome}
                  onChange={(e) => setAiWelcome(e.target.value)}
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="ai-system" className="font-body text-label-sm text-light-on-surface-variant">
                  Instruksi Sistem (System Prompt)
                </label>
                <textarea
                  id="ai-system"
                  rows={3}
                  value={aiSystemPrompt}
                  onChange={(e) => setAiSystemPrompt(e.target.value)}
                  placeholder="Aturan dan fokus jawaban asisten..."
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="ai-quick" className="font-body text-label-sm text-light-on-surface-variant">
                  Saran Pertanyaan Cepat (1 baris per pertanyaan)
                </label>
                <textarea
                  id="ai-quick"
                  rows={3}
                  value={aiQuickPromptsText}
                  onChange={(e) => setAiQuickPromptsText(e.target.value)}
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              {/* Live Test Box */}
              <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-3 flex flex-col gap-2">
                <p className="font-body text-label-lg text-light-on-surface">
                  Uji Respons My AI Langsung
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={aiTestInput}
                    onChange={(e) => setAiTestInput(e.target.value)}
                    placeholder="Ketik pertanyaan uji coba..."
                    className="flex-1 min-w-0 rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={aiTesting || !aiTestInput.trim()}
                    onClick={handleTestAiPrompt}
                    className="px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container disabled:opacity-50 shrink-0"
                  >
                    {aiTesting ? 'Menguji...' : 'Uji AI'}
                  </button>
                </div>

                {aiTestError && (
                  <p className="rounded-md bg-light-error-container text-light-on-error-container px-2.5 py-1.5 font-body text-label-sm">
                    {aiTestError}
                  </p>
                )}

                {aiTestReply && (
                  <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 p-2.5 flex flex-col gap-1.5">
                    {aiTestMeta && (
                      <span className="font-body text-[11px] font-semibold text-light-primary">
                        {aiTestMeta}
                      </span>
                    )}
                    <div className="font-body text-label-sm text-light-on-surface whitespace-pre-wrap max-h-40 overflow-y-auto">
                      {aiTestReply}
                    </div>
                    {aiTestSources.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-light-outline-variant/40">
                        {aiTestSources.map((src, sIdx) => (
                          <a
                            key={`${src.url}-${sIdx}`}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-surface border border-light-outline-variant/70 hover:border-light-primary font-body text-[10px] text-light-primary"
                          >
                            <span className="truncate max-w-[190px]">{src.title}</span>
                            <span className="material-symbols-outlined text-[11px] shrink-0" aria-hidden="true">
                              open_in_new
                            </span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Card 3 (Full Width): Pengaturan Karakter Manusia & Penambahan Role Job per Agent AI */}
            <div className="lg:col-span-12">
              <AiAgentProfilesPanel
                profiles={aiSettings.agentProfiles}
                showToast={showToast}
                onSaveProfiles={(nextProfiles) => {
                  const buna = nextProfiles.buna;
                  updateAiSettings({
                    ...buildAiPayload(),
                    assistantName: buna.displayName || aiName.trim() || 'Buna',
                    voiceName: buna.voiceName || aiVoiceName,
                    agentProfiles: nextProfiles,
                  });
                  if (buna.displayName) setAiName(buna.displayName);
                  if (buna.voiceName) setAiVoiceName(buna.voiceName);
                  showToast('Karakter manusia & role job seluruh agent AI berhasil disimpan');
                }}
              />
            </div>
          </section>
        )}

        {/* TAB: Download APK & Request Klien Personal Branding Apps */}
        {activeTab === 'apk-apps' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
            {/* Card 1: Pengaturan Link Download APK */}
            <form
              onSubmit={handleSaveApkSettings}
              className="lg:col-span-5 rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-emerald-700" aria-hidden="true">
                    android
                  </span>
                  <h2 className="font-body text-title-md text-light-on-surface">
                    Pengaturan Link Download APK
                  </h2>
                </div>
                {apkSaved && (
                  <span className="px-2.5 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm">
                    Tersimpan
                  </span>
                )}
              </div>

              <p className="font-body text-label-sm text-light-on-surface-variant">
                Unggah file installer (<span className="font-mono">.apk</span> / <span className="font-mono">.ipa</span>) langsung ke server atau isi tautan eksternal. Pengguna Android akan otomatis diingatkan untuk mengizinkan <em>Instal aplikasi tidak dikenal</em> dari Pengaturan perangkat.
              </p>

              {/* Upload Langsung & Status File Server apk/ */}
              <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-body text-label-sm font-semibold text-light-on-surface">
                    File Installer di Server (<span className="font-mono">apk/</span>)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-700 text-white font-body text-label-sm font-semibold hover:bg-emerald-800 transition-colors">
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        {apkUploading ? 'progress_activity' : 'upload_file'}
                      </span>
                      <span>{apkUploading ? 'Mengunggah...' : 'Unggah .APK / .IPA'}</span>
                      <input
                        type="file"
                        accept=".apk,.ipa,application/vnd.android.package-archive"
                        disabled={apkUploading}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void handleUploadMobilePackage(file);
                        }}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void refreshServerPackages()}
                      aria-label="Muat ulang status file APK server"
                      className="w-7 h-7 rounded-full bg-light-surface-container-high border border-light-outline-variant flex items-center justify-center text-light-on-surface-variant hover:text-light-primary"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        refresh
                      </span>
                    </button>
                  </div>
                </div>

                {apkUploadError && (
                  <p className="font-body text-label-sm text-light-error">{apkUploadError}</p>
                )}

                {serverApkFiles.length === 0 && serverIosFiles.length === 0 ? (
                  <p className="font-body text-[11px] text-light-on-surface-variant">
                    Belum ada file biner <span className="font-mono">.apk</span> / <span className="font-mono">.ipa</span> di folder <span className="font-mono">apk/</span>. Anda dapat mengunggah file di atas atau mengisi tautan HTTPS eksternal di bawah.
                  </p>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {[...serverApkFiles, ...serverIosFiles].map((pkg) => {
                      const isIos = pkg.fileName.toLowerCase().endsWith('.ipa');
                      const isActive = isIos ? apkIosUrl.trim() === pkg.url : apkUrl.trim() === pkg.url;
                      return (
                        <div
                          key={pkg.fileName}
                          className="flex items-center justify-between gap-2 rounded-md bg-light-surface-container-low px-2.5 py-1.5 border border-light-outline-variant/50"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-[11px] font-semibold text-light-on-surface truncate">
                              {pkg.fileName}
                            </p>
                            <p className="font-body text-[10px] text-light-on-surface-variant">
                              {formatPackageBytes(pkg.sizeBytes)} · {pkg.url}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (isIos) {
                                  setApkIosUrl(pkg.url);
                                } else {
                                  setApkUrl(pkg.url);
                                  setApkFileSize(formatPackageBytes(pkg.sizeBytes));
                                }
                              }}
                              className={`px-2 py-0.5 rounded-full font-body text-[10px] font-semibold ${
                                isActive
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-light-primary/15 text-light-primary hover:bg-light-primary/25'
                              }`}
                            >
                              {isActive ? 'Dipakai' : 'Pakai'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteMobilePackage(pkg.fileName)}
                              aria-label={`Hapus ${pkg.fileName}`}
                              className="w-6 h-6 rounded-full bg-red-500/10 text-red-700 hover:bg-red-500/20 flex items-center justify-center"
                            >
                              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                delete
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="apk-url" className="font-body text-label-sm text-light-on-surface-variant">
                  Tautan Download Android (.apk / HTTPS)
                </label>
                <input
                  id="apk-url"
                  type="text"
                  value={apkUrl}
                  onChange={(e) => {
                    setApkUrl(e.target.value);
                    if (apkUrlError) setApkUrlError(null);
                  }}
                  placeholder="https://cdn.domainanda.com/bunawan-atelier.apk"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-mono text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                />
                {apkUrlError && (
                  <p className="font-body text-label-sm text-light-error mt-0.5">{apkUrlError}</p>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="apk-ios-url" className="font-body text-label-sm text-light-on-surface-variant">
                  Tautan Download iOS (App Store / TestFlight / .ipa / HTTPS)
                </label>
                <input
                  id="apk-ios-url"
                  type="text"
                  value={apkIosUrl}
                  onChange={(e) => {
                    setApkIosUrl(e.target.value);
                    if (iosUrlError) setIosUrlError(null);
                  }}
                  placeholder="https://testflight.apple.com/join/..."
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-mono text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                />
                {iosUrlError && (
                  <p className="font-body text-label-sm text-light-error mt-0.5">{iosUrlError}</p>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="apk-app-name" className="font-body text-label-sm text-light-on-surface-variant">
                  Nama Aplikasi Android &amp; iOS
                </label>
                <input
                  id="apk-app-name"
                  type="text"
                  value={apkAppName}
                  onChange={(e) => setApkAppName(e.target.value)}
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="apk-version" className="font-body text-label-sm text-light-on-surface-variant">
                    Versi Rilis
                  </label>
                  <input
                    id="apk-version"
                    type="text"
                    value={apkVersion}
                    onChange={(e) => setApkVersion(e.target.value)}
                    placeholder="v2.4.0"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-mono text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="apk-size" className="font-body text-label-sm text-light-on-surface-variant">
                    Ukuran File
                  </label>
                  <input
                    id="apk-size"
                    type="text"
                    value={apkFileSize}
                    onChange={(e) => setApkFileSize(e.target.value)}
                    placeholder="24 MB"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-mono text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="apk-price-label" className="font-body text-label-sm text-light-on-surface-variant">
                  Label Harga Personal Branding Apps
                </label>
                <input
                  id="apk-price-label"
                  type="text"
                  value={apkBrandPriceLabel}
                  onChange={(e) => setApkBrandPriceLabel(e.target.value)}
                  placeholder="Mulai Rp 3.500.000"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="apk-notes" className="font-body text-label-sm text-light-on-surface-variant">
                  Catatan Rilis APK
                </label>
                <textarea
                  id="apk-notes"
                  rows={3}
                  value={apkReleaseNotes}
                  onChange={(e) => setApkReleaseNotes(e.target.value)}
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 py-2.5 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    save
                  </span>
                  <span>Simpan Link APK</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('download-apk')}
                  className="py-2.5 px-4 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm hover:opacity-90 transition-opacity"
                >
                  Buka Halaman APK
                </button>
              </div>
            </form>

            {/* Card 2: Data Klien Request Pembelian Personal Branding Apps */}
            <div className="lg:col-span-7 rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="font-body text-title-md text-light-on-surface flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                      install_mobile
                    </span>
                    <span>Request Pembelian Personal Branding Apps</span>
                  </h2>
                  <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                    {newAppRequestCount} baru · {appRequests.length} total pengajuan klien dari tombol Buy this Personal Branding Apps.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshAppRequests()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:border-light-primary transition-colors self-start"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    refresh
                  </span>
                  <span>Muat Ulang</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {(['Semua', 'Baru', 'Diproses', 'Selesai'] as const).map((status) => {
                  const active = appReqFilter === status;
                  const count =
                    status === 'Semua'
                      ? appRequests.length
                      : appRequests.filter((r) => r.status === status).length;
                  return (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setAppReqFilter(status)}
                      className={`shrink-0 px-3 py-1 rounded-full font-body text-label-sm transition-colors ${
                        active
                          ? 'bg-light-primary text-light-on-primary shadow-sm'
                          : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant hover:text-light-on-surface'
                      }`}
                    >
                      {status} ({count})
                    </button>
                  );
                })}
              </div>

              {filteredAppRequests.length === 0 ? (
                <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-8 text-center flex flex-col items-center gap-2">
                  <span className="material-symbols-outlined text-[34px] text-light-on-surface-variant/60" aria-hidden="true">
                    business_center
                  </span>
                  <p className="font-body text-title-md text-light-on-surface">
                    Belum ada data pengajuan klien
                  </p>
                  <p className="font-body text-label-sm text-light-on-surface-variant max-w-md">
                    Saat calon klien menekan tombol &ldquo;Buy this Personal Branding Apps&rdquo; di halaman Download APK dan mengirim data, pengajuannya akan masuk di sini dan memunculkan notifikasi admin.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {filteredAppRequests.map((req) => {
                    const waLink = toSafeWaLink(req.whatsapp);
                    const deleteKey = `appreq-${req.id}`;
                    const statusBadge =
                      req.status === 'Baru'
                        ? 'bg-light-error text-light-on-error'
                        : req.status === 'Diproses'
                          ? 'bg-champagne-cream text-on-champagne-cream'
                          : 'bg-emerald-600 text-white';

                    return (
                      <article
                        key={req.id}
                        className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 flex flex-col gap-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`px-2 py-0.5 rounded-full font-body text-[11px] ${statusBadge}`}>
                                {req.status}
                              </span>
                              <h3 className="font-body text-title-md text-light-on-surface">
                                {req.brandName}
                              </h3>
                              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                                {req.id}
                              </span>
                            </div>
                            <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                              Klien: <strong className="text-light-on-surface">{req.clientName}</strong> ·{' '}
                              {req.businessType} · {req.createdAt}
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-light-primary-container/25 text-light-primary font-body text-label-sm shrink-0">
                            {req.packageChoice}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-label-sm font-body bg-light-surface-container-low rounded-md p-2.5 border border-light-outline-variant/40">
                          <div>
                            <span className="text-light-on-surface-variant">WhatsApp: </span>
                            <span className="font-mono text-light-on-surface">{req.whatsapp}</span>
                          </div>
                          <div>
                            <span className="text-light-on-surface-variant">Email: </span>
                            <span className="text-light-on-surface">{req.email}</span>
                          </div>
                          {req.notes && (
                            <div className="sm:col-span-2 text-light-on-surface-variant">
                              Catatan: <span className="text-light-on-surface">{req.notes}</span>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(['Baru', 'Diproses', 'Selesai'] as AppRequestStatus[]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => void updateAppRequestStatus(req.id, st)}
                                className={`px-2.5 py-1 rounded-full font-body text-label-sm border transition-colors ${
                                  req.status === st
                                    ? 'bg-light-primary text-light-on-primary border-light-primary'
                                    : 'bg-light-surface-container-high text-light-on-surface-variant border-light-outline-variant hover:text-light-on-surface'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-2">
                            {waLink && (
                              <a
                                href={waLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-600 text-white font-body text-label-sm hover:bg-emerald-700 transition-colors"
                              >
                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                  chat
                                </span>
                                <span>Hubungi WA</span>
                              </a>
                            )}
                            {confirmDeleteKey === deleteKey ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    void deleteAppRequest(req.id);
                                    setConfirmDeleteKey(null);
                                  }}
                                  className="px-2.5 py-1 rounded-full bg-light-error text-light-on-error font-body text-label-sm"
                                >
                                  Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(deleteKey)}
                                className="px-2.5 py-1 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm hover:opacity-90"
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB: Manajemen My Diary (Postingan Foto/Video, Filter Foto, & Musik Backsound Gratis) */}
        {activeTab === 'diary' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
            {/* Left Column: Buat / Edit Postingan My Diary */}
            <form
              onSubmit={handleSaveDiaryPost}
              className="lg:col-span-6 rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[19px] text-light-primary" aria-hidden="true">
                    auto_stories
                  </span>
                  <h2 className="font-body text-title-md text-light-on-surface">
                    {editingDiaryId ? 'Edit Postingan My Diary' : 'Buat Postingan My Diary Baru'}
                  </h2>
                </div>
                {editingDiaryId && (
                  <button
                    type="button"
                    onClick={resetDiaryForm}
                    className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm hover:text-light-on-surface"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              {diaryError && (
                <p className="rounded-md bg-light-error-container text-light-on-error-container px-3 py-2 font-body text-label-sm">
                  {diaryError}
                </p>
              )}

              <div className="flex flex-col gap-1">
                <label htmlFor="diary-title" className="font-body text-label-sm text-light-on-surface-variant">
                  Judul Postingan
                </label>
                <input
                  id="diary-title"
                  type="text"
                  value={diaryTitle}
                  onChange={(e) => setDiaryTitle(e.target.value)}
                  placeholder="Contoh: Sore Hangat Kurasi Koleksi Paris"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="diary-caption" className="font-body text-label-sm text-light-on-surface-variant">
                  Cerita / Catatan Diary
                </label>
                <textarea
                  id="diary-caption"
                  rows={3}
                  value={diaryCaption}
                  onChange={(e) => setDiaryCaption(e.target.value)}
                  placeholder="Bagikan cerita di balik layar, mood harian, atau info kurasi ke halaman My Diary publik..."
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="diary-mood" className="font-body text-label-sm text-light-on-surface-variant">
                    Mood / Tema
                  </label>
                  <input
                    id="diary-mood"
                    type="text"
                    value={diaryMood}
                    onChange={(e) => setDiaryMood(e.target.value)}
                    placeholder="Contoh: Inspirasi Pagi"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="diary-location" className="font-body text-label-sm text-light-on-surface-variant">
                    Lokasi
                  </label>
                  <input
                    id="diary-location"
                    type="text"
                    value={diaryLocation}
                    onChange={(e) => setDiaryLocation(e.target.value)}
                    placeholder="Contoh: Tokyo / Studio Jakarta"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>
              </div>

              {/* Media Type Toggle */}
              <div className="flex flex-col gap-1.5">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Jenis Media Postingan
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'photo' as const, label: 'Upload Foto', icon: 'photo_camera' },
                    { id: 'video' as const, label: 'Upload Video', icon: 'videocam' },
                    { id: 'text' as const, label: 'Teks Saja', icon: 'notes' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDiaryMediaType(opt.id)}
                      className={`py-2 px-2.5 rounded-lg font-body text-label-sm border flex items-center justify-center gap-1.5 transition-colors ${
                        diaryMediaType === opt.id
                          ? 'bg-light-primary text-light-on-primary border-light-primary shadow-sm'
                          : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:border-light-primary'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        {opt.icon}
                      </span>
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Photo Upload + Live Filter Preview */}
              {diaryMediaType === 'photo' && (
                <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-primary-container/30 text-light-primary font-body text-label-sm cursor-pointer hover:bg-light-primary-container/50 transition-colors">
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        upload
                      </span>
                      <span>Pilih Foto dari Perangkat</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            readImageFile(file, (url, name) => {
                              setDiaryMediaUrl(url);
                              setDiaryPhotoOriginalUrl(url);
                              setDiaryRotation(0);
                              setDiaryAngleDisplay(0);
                              setDiaryPostScaleMode('full-frame');
                              setDiaryPhotoOffsetX(50);
                              setDiaryPhotoOffsetY(50);
                              setDiaryPhotoZoom(100);
                              setDiaryMediaLabel(name);
                              setDiaryError(null);
                            });
                          }
                        }}
                      />
                    </label>
                    <span className="font-body text-[11px] text-light-on-surface-variant truncate max-w-[180px]">
                      {diaryMediaLabel}
                    </span>
                  </div>

                  <input
                    type="url"
                    value={diaryMediaUrl.startsWith('data:') ? '' : diaryMediaUrl}
                    onChange={(e) => {
                      setDiaryMediaUrl(e.target.value);
                      setDiaryPhotoOriginalUrl(e.target.value);
                      setDiaryRotation(0);
                      setDiaryAngleDisplay(0);
                      setDiaryPostScaleMode('full-frame');
                      setDiaryPhotoOffsetX(50);
                      setDiaryPhotoOffsetY(50);
                      setDiaryPhotoZoom(100);
                      setDiaryPhotoBroken(false);
                      setDiaryMediaLabel(e.target.value ? 'URL Foto Eksternal' : 'Belum ada file');
                    }}
                    placeholder="Atau tempel URL foto https://..."
                    className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-1.5 font-mono text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  />

                  {/* Rotate & Frame Scale Mode Tools for This Photo */}
                  <div className="rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/60 p-2.5 flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-body text-[11px] text-light-on-surface font-medium flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px] text-light-primary" aria-hidden="true">
                          rotate_90_degrees_cw
                        </span>
                        <span>Putar Foto ({diaryAngleDisplay}°)</span>
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          disabled={diaryRotating}
                          onClick={() => void handleRotateDiaryPhoto(-90)}
                          className="px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant/70 hover:border-light-primary font-body text-[11px] text-light-on-surface inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            rotate_left
                          </span>
                          <span>-90°</span>
                        </button>
                        <button
                          type="button"
                          disabled={diaryRotating}
                          onClick={() => void handleRotateDiaryPhoto(90)}
                          className="px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant/70 hover:border-light-primary font-body text-[11px] text-light-on-surface inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            rotate_right
                          </span>
                          <span>+90°</span>
                        </button>
                        <button
                          type="button"
                          disabled={diaryRotating}
                          onClick={() => void handleRotateDiaryPhoto(180)}
                          className="px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant/70 hover:border-light-primary font-body text-[11px] text-light-on-surface disabled:opacity-50"
                        >
                          180°
                        </button>
                        {diaryAngleDisplay !== 0 && (
                          <button
                            type="button"
                            onClick={handleResetDiaryRotation}
                            className="px-2 py-1 rounded bg-light-surface-container-high font-body text-[11px] text-light-primary hover:underline"
                          >
                            Reset 0°
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-body text-[11px] text-light-on-surface-variant">
                        Skala Foto Ini di Bingkai:
                      </span>
                      <div
                        role="group"
                        aria-label="Pilih mode skala foto ini pada bingkai display"
                        className="inline-flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-light-surface-container-high border border-light-outline-variant/60"
                      >
                        {[
                          { id: 'inherit' as const, label: 'Ikuti Layar' },
                          { id: 'full-frame' as const, label: 'Full Frame' },
                          { id: 'scale-fit' as const, label: 'Scale Max' },
                          { id: 'shrink-fit' as const, label: 'Shrink Fit' },
                        ].map((modeOpt) => (
                          <button
                            key={modeOpt.id}
                            type="button"
                            aria-pressed={diaryPostScaleMode === modeOpt.id}
                            onClick={() => setDiaryPostScaleMode(modeOpt.id)}
                            className={`px-2 py-1 rounded-md font-body text-[10px] whitespace-nowrap transition-colors ${
                              diaryPostScaleMode === modeOpt.id
                                ? 'bg-light-primary text-light-on-primary shadow-sm'
                                : 'text-light-on-surface-variant hover:text-light-on-surface'
                            }`}
                          >
                            {modeOpt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Pan / Shift Photo Position Inside Full Frame */}
                    <div className="border-t border-light-outline-variant/40 pt-2 flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-body text-[11px] text-light-on-surface font-medium flex items-center gap-1">
                          <span className="material-symbols-outlined text-[15px] text-light-primary" aria-hidden="true">
                            open_with
                          </span>
                          <span>
                            Geser Foto di Frame (X {diaryPhotoOffsetX}% · Y {diaryPhotoOffsetY}%
                            {diaryPhotoZoom > 100 ? ` · ${diaryPhotoZoom}%` : ''})
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={handleResetDiaryPan}
                          className="px-2 py-0.5 rounded bg-light-surface-container-high font-body text-[10px] text-light-primary hover:underline"
                        >
                          Reset Tengah
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleNudgeDiaryPan(-10, 0)}
                          className="px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant/70 hover:border-light-primary font-body text-[10px] text-light-on-surface inline-flex items-center gap-0.5"
                        >
                          <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                            arrow_back
                          </span>
                          <span>Kiri</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNudgeDiaryPan(0, -10)}
                          className="px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant/70 hover:border-light-primary font-body text-[10px] text-light-on-surface inline-flex items-center gap-0.5"
                        >
                          <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                            arrow_upward
                          </span>
                          <span>Atas</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            ensureFullFrameForPan();
                            handleResetDiaryPan();
                          }}
                          className="px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant/70 hover:border-light-primary font-body text-[10px] text-light-on-surface"
                        >
                          Tengah
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNudgeDiaryPan(0, 10)}
                          className="px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant/70 hover:border-light-primary font-body text-[10px] text-light-on-surface inline-flex items-center gap-0.5"
                        >
                          <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                            arrow_downward
                          </span>
                          <span>Bawah</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNudgeDiaryPan(10, 0)}
                          className="px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant/70 hover:border-light-primary font-body text-[10px] text-light-on-surface inline-flex items-center gap-0.5"
                        >
                          <span>Kanan</span>
                          <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                            arrow_forward
                          </span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <label className="flex flex-col gap-0.5 font-body text-[10px] text-light-on-surface-variant">
                          <span>Horizontal ({diaryPhotoOffsetX}%)</span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={diaryPhotoOffsetX}
                            onChange={(e) => {
                              ensureFullFrameForPan();
                              setDiaryPhotoOffsetX(Number(e.target.value));
                            }}
                            className="w-full accent-light-primary"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5 font-body text-[10px] text-light-on-surface-variant">
                          <span>Vertikal ({diaryPhotoOffsetY}%)</span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={diaryPhotoOffsetY}
                            onChange={(e) => {
                              ensureFullFrameForPan();
                              setDiaryPhotoOffsetY(Number(e.target.value));
                            }}
                            className="w-full accent-light-primary"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5 font-body text-[10px] text-light-on-surface-variant">
                          <span>Zoom Frame ({diaryPhotoZoom}%)</span>
                          <input
                            type="range"
                            min={100}
                            max={200}
                            step={5}
                            value={diaryPhotoZoom}
                            onChange={(e) => {
                              ensureFullFrameForPan();
                              setDiaryPhotoZoom(Number(e.target.value));
                            }}
                            className="w-full accent-light-primary"
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  {(() => {
                    const effectivePreviewScale = getCurrentDiaryPreviewScale();
                    const isFullFrame = effectivePreviewScale === 'full-frame';
                    const quarterTurn = diaryRotation === 90 || diaryRotation === 270;
                    const rotClass =
                      isFullFrame && diaryPhotoZoom > 100
                        ? ''
                        : getRotationTailwindClass(diaryRotation);
                    const previewMediaStyle = buildDiaryMediaStyle({
                      filterCss: getDiaryCssFilter(diaryFilterId),
                      rotation: diaryRotation,
                      allowPanZoom: isFullFrame,
                      offsetX: diaryPhotoOffsetX,
                      offsetY: diaryPhotoOffsetY,
                      zoom: diaryPhotoZoom,
                    });

                    return (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <span className="font-body text-[11px] text-light-on-surface-variant">
                            Simulasi Bingkai:{' '}
                            {isFullFrame
                              ? 'Full Frame (Penuh Kartu · Seret Foto)'
                              : effectivePreviewScale === 'scale-fit'
                              ? 'Scale Max to Fit'
                              : 'Shrink to Fit'}
                          </span>
                          <div
                            role="group"
                            aria-label="Pilih simulasi layar pratinjau foto"
                            className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-light-surface-container-high border border-light-outline-variant/60"
                          >
                            {[
                              { id: 'mobile' as const, label: 'Mobile' },
                              { id: 'tablet' as const, label: 'Tablet' },
                              { id: 'desktop' as const, label: 'Desktop' },
                            ].map((vp) => (
                              <button
                                key={vp.id}
                                type="button"
                                onClick={() => setDiaryPreviewViewport(vp.id)}
                                className={`px-2 py-0.5 rounded-md font-body text-[10px] transition-colors ${
                                  diaryPreviewViewport === vp.id
                                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                                }`}
                              >
                                {vp.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="w-full overflow-hidden rounded-lg bg-light-surface-container-high border border-light-outline-variant/50 flex flex-col items-center justify-center p-2 gap-1.5">
                          <div
                            onPointerDown={(e) => {
                              if (!isFullFrame) return;
                              const rect = e.currentTarget.getBoundingClientRect();
                              diaryPanDragRef.current = {
                                active: true,
                                pointerId: e.pointerId,
                                startX: e.clientX,
                                startY: e.clientY,
                                origOffsetX: diaryPhotoOffsetX,
                                origOffsetY: diaryPhotoOffsetY,
                                rectW: Math.max(1, rect.width),
                                rectH: Math.max(1, rect.height),
                              };
                              e.currentTarget.setPointerCapture(e.pointerId);
                            }}
                            onPointerMove={(e) => {
                              const drag = diaryPanDragRef.current;
                              if (!drag || !drag.active || drag.pointerId !== e.pointerId) return;
                              const dxPct = ((e.clientX - drag.startX) / drag.rectW) * 100;
                              const dyPct = ((e.clientY - drag.startY) / drag.rectH) * 100;
                              setDiaryPhotoOffsetX(
                                clampPhotoPercent(drag.origOffsetX - dxPct, 50)
                              );
                              setDiaryPhotoOffsetY(
                                clampPhotoPercent(drag.origOffsetY - dyPct, 50)
                              );
                            }}
                            onPointerUp={(e) => {
                              if (diaryPanDragRef.current?.pointerId === e.pointerId) {
                                diaryPanDragRef.current = null;
                                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                                  e.currentTarget.releasePointerCapture(e.pointerId);
                                }
                              }
                            }}
                            onPointerCancel={(e) => {
                              if (diaryPanDragRef.current?.pointerId === e.pointerId) {
                                diaryPanDragRef.current = null;
                              }
                            }}
                            className={`mx-auto overflow-hidden rounded-md bg-light-surface-container-lowest/70 border border-light-outline-variant/40 flex items-center justify-center transition-all duration-200 ${
                              isFullFrame
                                ? 'p-0 cursor-grab active:cursor-grabbing touch-none select-none'
                                : 'p-1.5'
                            } ${
                              diaryPreviewViewport === 'mobile'
                                ? 'w-56 h-[220px]'
                                : diaryPreviewViewport === 'tablet'
                                ? 'w-80 h-[220px]'
                                : 'w-full h-[240px]'
                            }`}
                          >
                            <div
                              className={`flex items-center justify-center overflow-hidden ${
                                quarterTurn
                                  ? 'h-full max-w-full max-h-full aspect-square'
                                  : 'w-full h-full'
                              }`}
                            >
                              <img
                                src={
                                  !diaryPhotoBroken && diaryMediaUrl && isSafeMediaUrl(diaryMediaUrl)
                                    ? diaryMediaUrl
                                    : IMAGES.heroDesktop
                                }
                                alt="Preview foto My Diary"
                                draggable={false}
                                onLoad={() => setDiaryPhotoBroken(false)}
                                onError={() => setDiaryPhotoBroken(true)}
                                style={previewMediaStyle}
                                className={`transition-all duration-150 ${rotClass} ${
                                  isFullFrame
                                    ? 'w-full h-full max-w-full max-h-full object-cover rounded-none'
                                    : effectivePreviewScale === 'shrink-fit'
                                    ? 'w-auto h-auto max-w-full max-h-full object-contain rounded'
                                    : 'w-full h-full max-w-full max-h-full object-contain rounded'
                                }`}
                              />
                            </div>
                          </div>
                          {isFullFrame && (
                            <p className="font-body text-[10px] text-light-on-surface-variant text-center">
                              Seret langsung foto di bingkai atau gunakan kontrol geser di atas agar area utama tetap pas.
                            </p>
                          )}
                          {diaryPhotoBroken && diaryMediaUrl && (
                            <p className="w-full shrink-0 px-2.5 py-1 bg-light-error-container text-light-on-error-container font-body text-[11px] rounded">
                              URL foto tidak dapat dimuat sebagai gambar — menampilkan pratinjau contoh.
                            </p>
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}

              {/* Video Upload + Live Filter Preview */}
              {diaryMediaType === 'video' && (
                <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-primary-container/30 text-light-primary font-body text-label-sm cursor-pointer hover:bg-light-primary-container/50 transition-colors">
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        video_file
                      </span>
                      <span>Pilih Video (MP4/WebM ≤ 8MB)</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleDiaryVideoUpload(file);
                        }}
                      />
                    </label>
                    <span className="font-body text-[11px] text-light-on-surface-variant truncate max-w-[180px]">
                      {diaryMediaLabel}
                    </span>
                  </div>

                  <input
                    type="url"
                    value={diaryMediaUrl.startsWith('data:') ? '' : diaryMediaUrl}
                    onChange={(e) => {
                      setDiaryMediaUrl(e.target.value);
                      setDiaryMediaLabel(e.target.value ? 'URL Video Eksternal' : 'Belum ada file');
                    }}
                    placeholder="Atau tempel link URL video https://.../video.mp4"
                    className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-1.5 font-mono text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  />

                  {diaryMediaUrl && isSafeMediaUrl(diaryMediaUrl) && (
                    <div className="w-full overflow-hidden rounded-lg bg-black border border-light-outline-variant/50">
                      <video
                        src={diaryMediaUrl}
                        controls
                        playsInline
                        preload="metadata"
                        style={{ filter: getDiaryCssFilter(diaryFilterId) }}
                        className="w-full max-h-52 object-contain"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Photo / Video Filter Swatch Picker */}
              {diaryMediaType !== 'text' && (
                <div className="flex flex-col gap-1.5">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Pilihan Filter Foto &amp; Video ({DIARY_PHOTO_FILTERS.find((f) => f.id === diaryFilterId)?.label})
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    {DIARY_PHOTO_FILTERS.map((flt) => {
                      const active = diaryFilterId === flt.id;
                      const previewImg =
                        !diaryPhotoBroken &&
                        diaryMediaType === 'photo' &&
                        diaryMediaUrl &&
                        isSafeMediaUrl(diaryMediaUrl)
                          ? diaryMediaUrl
                          : IMAGES.heroDesktop;
                      return (
                        <button
                          key={flt.id}
                          type="button"
                          onClick={() => setDiaryFilterId(flt.id)}
                          title={flt.description}
                          className={`rounded-lg overflow-hidden border text-left transition-all ${
                            active
                              ? 'border-light-primary ring-2 ring-light-primary/40 bg-light-primary-container/20'
                              : 'border-light-outline-variant/70 bg-light-surface-container-lowest hover:border-light-primary/60'
                          }`}
                        >
                          <img
                            src={previewImg}
                            alt={flt.label}
                            style={{ filter: flt.cssFilter }}
                            className="w-full h-11 object-cover"
                          />
                          <p className="font-body text-[10px] px-1.5 py-1 truncate text-light-on-surface">
                            {flt.label}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Admin Backsound Music Selector & Sound/Music File Upload */}
              <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-body text-label-sm text-light-on-surface flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                      library_music
                    </span>
                    <span>Pilih Backsound atau Upload File Sound / Musik</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (diaryAudioState.playing) {
                        diaryAudioEngine.stop();
                      } else {
                        void diaryAudioEngine.play(diaryMusicTrackId, diaryCustomMusicUrl);
                      }
                    }}
                    disabled={
                      diaryMusicTrackId === 'none' ||
                      (diaryMusicTrackId === 'custom' && !diaryCustomMusicUrl.trim())
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[11px] disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      {diaryAudioState.playing ? 'stop' : 'play_arrow'}
                    </span>
                    <span>{diaryAudioState.playing ? 'Stop Preview' : 'Putar Preview'}</span>
                  </button>
                </div>

                <select
                  value={diaryMusicTrackId}
                  onChange={(e) => {
                    const nextId = e.target.value as DiaryMusicTrackId;
                    setDiaryMusicTrackId(nextId);
                    if (diaryAudioState.playing) {
                      if (nextId === 'none' || (nextId === 'custom' && !diaryCustomMusicUrl.trim())) {
                        diaryAudioEngine.stop();
                      } else {
                        void diaryAudioEngine.play(nextId, diaryCustomMusicUrl);
                      }
                    }
                  }}
                  aria-label="Pilih backsound atau audio kustom untuk postingan"
                  className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                >
                  {FREE_DIARY_MUSIC_TRACKS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} — {t.mood} ({t.license})
                    </option>
                  ))}
                  <option value="custom">File Sound / Musik Unggahan Admin (MP3/WAV/M4A/OGG)</option>
                </select>

                {/* Direct Sound / Music File Upload */}
                <div className="rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/50 p-2.5 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-primary-container/30 text-light-primary font-body text-label-sm cursor-pointer hover:bg-light-primary-container/50 transition-colors">
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        audio_file
                      </span>
                      <span>
                        {diaryAudioUploading
                          ? 'Mengunggah Audio...'
                          : 'Upload File Sound / Musik (≤ 20 MB)'}
                      </span>
                      <input
                        type="file"
                        accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.webm"
                        disabled={diaryAudioUploading}
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleDiaryAudioUpload(f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <span className="font-body text-[11px] text-light-on-surface-variant truncate max-w-[200px]">
                      {diaryMusicTrackId === 'custom'
                        ? diaryCustomMusicLabel
                        : 'Opsional: unggah MP3/WAV/M4A (maks. 20 MB)'}
                    </span>
                  </div>

                  {diaryMusicTrackId === 'custom' && (
                    <>
                      <input
                        type="url"
                        value={
                          diaryCustomMusicUrl.startsWith('data:') ||
                          diaryCustomMusicUrl.startsWith('/uploads/')
                            ? ''
                            : diaryCustomMusicUrl
                        }
                        onChange={(e) => {
                          setDiaryCustomMusicUrl(e.target.value);
                          setDiaryCustomMusicLabel(
                            e.target.value ? 'URL Audio Eksternal' : 'Belum ada file audio'
                          );
                        }}
                        placeholder="Atau tempel URL file sound / musik https://.../sound.mp3"
                        className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-mono text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                      {diaryCustomMusicUrl && isSafeMediaUrl(diaryCustomMusicUrl) && (
                        <div className="flex flex-col gap-1.5">
                          <audio
                            controls
                            src={diaryCustomMusicUrl}
                            className="w-full h-9"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              diaryAudioEngine.stop();
                              setDiaryCustomMusicUrl('');
                              setDiaryCustomMusicLabel('Belum ada file audio');
                              setDiaryMusicTrackId('morning-atelier');
                            }}
                            className="self-start font-body text-[11px] text-light-error hover:underline"
                          >
                            Hapus file audio unggahan
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              <label className="flex items-center gap-2 font-body text-label-sm text-light-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={diaryPublished}
                  onChange={(e) => setDiaryPublished(e.target.checked)}
                  className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                />
                <span>Tayangkan langsung di halaman My Diary publik</span>
              </label>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {editingDiaryId ? 'save' : 'publish'}
                </span>
                <span>{editingDiaryId ? 'Simpan Perubahan Postingan' : 'Publikasikan ke My Diary'}</span>
              </button>
            </form>

            {/* Right Column: Pengaturan Halaman My Diary & Daftar Postingan */}
            <div className="lg:col-span-6 flex flex-col gap-4">
              {/* Pengaturan Header & Musik Backsound Default */}
              <form
                onSubmit={handleSaveDiarySettings}
                className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-body text-title-md text-light-on-surface">
                    Pengaturan Halaman My Diary
                  </h2>
                  {diarySettingsSaved && (
                    <span className="px-2.5 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm">
                      Tersimpan
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="diary-header-title" className="font-body text-label-sm text-light-on-surface-variant">
                    Judul Tajuk My Diary
                  </label>
                  <input
                    id="diary-header-title"
                    type="text"
                    value={diaryHeaderTitle}
                    onChange={(e) => setDiaryHeaderTitle(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="diary-header-subtitle" className="font-body text-label-sm text-light-on-surface-variant">
                    Deskripsi Pembuka My Diary
                  </label>
                  <textarea
                    id="diary-header-subtitle"
                    rows={2}
                    value={diaryHeaderSubtitle}
                    onChange={(e) => setDiaryHeaderSubtitle(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                {/* Pengaturan Scale Fit Penayangan Foto per Tampilan */}
                <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-body text-label-sm text-light-on-surface flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                        fit_screen
                      </span>
                      <span>Skala Bingkai Foto Penayangan Publik</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setDiaryScaleMobile('full-frame');
                          setDiaryScaleTablet('full-frame');
                          setDiaryScaleDesktop('full-frame');
                        }}
                        className="px-2 py-1 rounded-md bg-light-surface-container-high hover:bg-light-primary-container/40 font-body text-[10px] text-light-on-surface transition-colors"
                      >
                        Semua Full Frame
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDiaryScaleMobile('scale-fit');
                          setDiaryScaleTablet('scale-fit');
                          setDiaryScaleDesktop('scale-fit');
                        }}
                        className="px-2 py-1 rounded-md bg-light-surface-container-high hover:bg-light-primary-container/40 font-body text-[10px] text-light-on-surface transition-colors"
                      >
                        Semua Scale Max
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDiaryScaleMobile('shrink-fit');
                          setDiaryScaleTablet('shrink-fit');
                          setDiaryScaleDesktop('shrink-fit');
                        }}
                        className="px-2 py-1 rounded-md bg-light-surface-container-high hover:bg-light-primary-container/40 font-body text-[10px] text-light-on-surface transition-colors"
                      >
                        Semua Shrink Fit
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    {[
                      {
                        label: 'Mobile View (< 768px)',
                        icon: 'smartphone',
                        value: diaryScaleMobile,
                        onChange: setDiaryScaleMobile,
                      },
                      {
                        label: 'Tablet View (768px – 1023px)',
                        icon: 'tablet_mac',
                        value: diaryScaleTablet,
                        onChange: setDiaryScaleTablet,
                      },
                      {
                        label: 'Desktop View (≥ 1024px)',
                        icon: 'desktop_windows',
                        value: diaryScaleDesktop,
                        onChange: setDiaryScaleDesktop,
                      },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/50 px-2.5 py-1.5"
                      >
                        <span className="font-body text-[12px] text-light-on-surface flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[15px] text-light-primary" aria-hidden="true">
                            {row.icon}
                          </span>
                          <span>{row.label}</span>
                        </span>
                        <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-light-surface-container-high border border-light-outline-variant/60">
                          <button
                            type="button"
                            aria-pressed={row.value === 'full-frame'}
                            onClick={() => row.onChange('full-frame')}
                            className={`px-2 py-1 rounded-md font-body text-[10px] whitespace-nowrap transition-colors ${
                              row.value === 'full-frame'
                                ? 'bg-light-primary text-light-on-primary shadow-sm'
                                : 'text-light-on-surface-variant hover:text-light-on-surface'
                            }`}
                          >
                            Full Frame
                          </button>
                          <button
                            type="button"
                            aria-pressed={row.value === 'scale-fit'}
                            onClick={() => row.onChange('scale-fit')}
                            className={`px-2 py-1 rounded-md font-body text-[10px] whitespace-nowrap transition-colors ${
                              row.value === 'scale-fit'
                                ? 'bg-light-primary text-light-on-primary shadow-sm'
                                : 'text-light-on-surface-variant hover:text-light-on-surface'
                            }`}
                          >
                            Scale Max
                          </button>
                          <button
                            type="button"
                            aria-pressed={row.value === 'shrink-fit'}
                            onClick={() => row.onChange('shrink-fit')}
                            className={`px-2 py-1 rounded-md font-body text-[10px] whitespace-nowrap transition-colors ${
                              row.value === 'shrink-fit'
                                ? 'bg-light-primary text-light-on-primary shadow-sm'
                                : 'text-light-on-surface-variant hover:text-light-on-surface'
                            }`}
                          >
                            Shrink Fit
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <p className="font-body text-[11px] text-light-on-surface-variant leading-relaxed">
                    <strong>Full Frame</strong> otomatis mengisi penuh kartu frame seukuran bingkai (posisi foto dapat digeser dari panel editing);{' '}
                    <strong>Scale Max</strong> mengisi bingkai tanpa memotong foto;{' '}
                    <strong>Shrink Fit</strong> mengecilkan foto besar tanpa memperbesar foto kecil.
                  </p>
                </div>

                {/* Pengaturan Backsound Musik Default Halaman My Diary (≤ 20 MB) */}
                <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-body text-label-sm text-light-on-surface flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                        music_note
                      </span>
                      <span>Backsound Musik Halaman My Diary (≤ 20 MB)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (diaryAudioState.playing) {
                          diaryAudioEngine.stop();
                        } else {
                          void diaryAudioEngine.play(
                            diaryDefaultMusic,
                            diaryDefaultCustomMusicUrl
                          );
                        }
                      }}
                      disabled={
                        diaryDefaultMusic === 'none' ||
                        (diaryDefaultMusic === 'custom' && !diaryDefaultCustomMusicUrl.trim())
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[11px] disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        {diaryAudioState.playing ? 'stop' : 'play_arrow'}
                      </span>
                      <span>{diaryAudioState.playing ? 'Stop Preview' : 'Putar Preview'}</span>
                    </button>
                  </div>

                  {diarySettingsError && (
                    <div className="rounded-md bg-light-error-container text-light-on-error-container px-3 py-1.5 font-body text-[11px]">
                      {diarySettingsError}
                    </div>
                  )}

                  <select
                    value={diaryDefaultMusic}
                    onChange={(e) => {
                      const nextId = e.target.value as DiaryMusicTrackId;
                      setDiaryDefaultMusic(nextId);
                      if (diaryAudioState.playing) {
                        if (
                          nextId === 'none' ||
                          (nextId === 'custom' && !diaryDefaultCustomMusicUrl.trim())
                        ) {
                          diaryAudioEngine.stop();
                        } else {
                          void diaryAudioEngine.play(nextId, diaryDefaultCustomMusicUrl);
                        }
                      }
                    }}
                    aria-label="Pilih backsound musik default halaman My Diary"
                    className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    {FREE_DIARY_MUSIC_TRACKS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} — {t.mood} ({t.license})
                      </option>
                    ))}
                    <option value="custom">
                      File Backsound Musik Unggahan Admin (MP3/WAV/M4A/OGG)
                    </option>
                  </select>

                  <div className="rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/50 p-2.5 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-primary-container/30 text-light-primary font-body text-label-sm cursor-pointer hover:bg-light-primary-container/50 transition-colors">
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          upload_file
                        </span>
                        <span>
                          {diarySettingsAudioUploading
                            ? 'Mengunggah Musik...'
                            : 'Upload Backsound Musik (≤ 20 MB)'}
                        </span>
                        <input
                          type="file"
                          accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.webm"
                          disabled={diarySettingsAudioUploading}
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleDiaryDefaultAudioUpload(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <span className="font-body text-[11px] text-light-on-surface-variant truncate max-w-[200px]">
                        {diaryDefaultMusic === 'custom'
                          ? diaryDefaultCustomMusicLabel
                          : 'Maksimal 20 MB (MP3/WAV/M4A/OGG)'}
                      </span>
                    </div>

                    {diaryDefaultMusic === 'custom' && (
                      <>
                        <input
                          type="url"
                          value={
                            diaryDefaultCustomMusicUrl.startsWith('data:') ||
                            diaryDefaultCustomMusicUrl.startsWith('/uploads/')
                              ? ''
                              : diaryDefaultCustomMusicUrl
                          }
                          onChange={(e) => {
                            setDiaryDefaultCustomMusicUrl(e.target.value);
                            setDiaryDefaultCustomMusicLabel(
                              e.target.value ? 'URL Audio Eksternal' : 'Belum ada file audio'
                            );
                          }}
                          placeholder="Atau tempel URL file musik https://.../musik.mp3"
                          className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-mono text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                        />
                        {diaryDefaultCustomMusicUrl && isSafeMediaUrl(diaryDefaultCustomMusicUrl) && (
                          <div className="flex flex-col gap-1.5">
                            <audio
                              controls
                              src={diaryDefaultCustomMusicUrl}
                              className="w-full h-9"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                diaryAudioEngine.stop();
                                setDiaryDefaultCustomMusicUrl('');
                                setDiaryDefaultCustomMusicLabel('Belum ada file audio');
                                setDiaryDefaultMusic('morning-atelier');
                              }}
                              className="self-start font-body text-[11px] text-light-error hover:underline"
                            >
                              Hapus file backsound default
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <p className="font-body text-[12px] text-light-on-surface-variant">
                  Pemilihan foto, video, filter visual, skala bingkai per layar, dan upload file backsound hingga 20 MB dilakukan melalui sisi admin sehingga halaman My Diary publik hanya menyajikan hasil feed final.
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    className="flex-1 py-2 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                      save
                    </span>
                    <span>Simpan Pengaturan My Diary</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('my-diary')}
                    className="py-2 px-4 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm hover:opacity-90"
                  >
                    Lihat Halaman My Diary
                  </button>
                </div>
              </form>

              {/* Daftar Postingan My Diary */}
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-body text-title-md text-light-on-surface">
                    Daftar Postingan My Diary ({diaryPosts.length})
                  </h2>
                </div>

                {diaryPosts.length === 0 ? (
                  <p className="font-body text-label-sm text-light-on-surface-variant py-4 text-center">
                    Belum ada postingan My Diary. Buat postingan foto atau video pertama Anda di sebelah kiri.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {diaryPosts.map((post) => {
                      const filterName =
                        DIARY_PHOTO_FILTERS.find((f) => f.id === post.filterId)?.label || 'Original';
                      const trackName =
                        FREE_DIARY_MUSIC_TRACKS.find((t) => t.id === post.musicTrackId)?.title ||
                        (post.musicTrackId === 'custom' ? 'Audio Kustom' : 'Tanpa Musik');
                      const deleteKey = `diary-${post.id}`;

                      return (
                        <article
                          key={post.id}
                          className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex gap-3 items-start"
                        >
                          {post.mediaType === 'photo' && post.mediaUrl && isSafeMediaUrl(post.mediaUrl) ? (() => {
                            const thumbMode =
                              post.photoScaleMode || diarySettings.photoScaleDesktop || 'full-frame';
                            const thumbFullFrame = thumbMode === 'full-frame';
                            const thumbZoom = clampPhotoZoom(post.photoZoom, 100);
                            return (
                              <div
                                className={`w-16 h-16 rounded-md bg-light-surface-container-high border border-light-outline-variant/50 shrink-0 overflow-hidden flex items-center justify-center ${
                                  thumbFullFrame ? 'p-0' : 'p-0.5'
                                }`}
                              >
                                <img
                                  src={post.mediaUrl}
                                  alt={post.title}
                                  style={buildDiaryMediaStyle({
                                    filterCss: getDiaryCssFilter(post.filterId),
                                    rotation: post.rotation,
                                    allowPanZoom: thumbFullFrame,
                                    offsetX: post.photoOffsetX,
                                    offsetY: post.photoOffsetY,
                                    zoom: thumbZoom,
                                  })}
                                  className={`w-full h-full ${
                                    thumbFullFrame ? 'object-cover' : 'object-contain rounded-sm'
                                  } ${
                                    thumbFullFrame && thumbZoom > 100
                                      ? ''
                                      : getRotationTailwindClass(post.rotation)
                                  }`}
                                />
                              </div>
                            );
                          })() : post.mediaType === 'video' ? (
                            <div className="w-16 h-16 rounded-md bg-glass-surface text-champagne-cream flex flex-col items-center justify-center shrink-0">
                              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                                videocam
                              </span>
                              <span className="font-body text-[10px]">Video</span>
                            </div>
                          ) : (
                            <div className="w-16 h-16 rounded-md bg-light-surface-container-high text-light-primary flex items-center justify-center shrink-0">
                              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                                notes
                              </span>
                            </div>
                          )}

                          <div className="min-w-0 flex-1 flex flex-col gap-1">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="font-body text-label-lg text-light-on-surface line-clamp-1">
                                {post.title}
                              </h3>
                              <span className="font-body text-[11px] text-light-primary shrink-0">
                                {post.published ? 'Tayang' : 'Draft'}
                              </span>
                            </div>
                            <p className="font-body text-[11px] text-light-on-surface-variant line-clamp-2">
                              {post.caption}
                            </p>
                            <p className="font-body text-[11px] text-light-on-surface-variant">
                              {post.createdAt} · Filter: {filterName} · Musik: {trackName}
                            </p>

                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => toggleDiaryPostPublished(post.id)}
                                className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-[11px] border border-light-outline-variant"
                              >
                                {post.published ? 'Jadikan Draft' : 'Tayangkan'}
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditDiaryPost(post)}
                                className="px-2.5 py-1 rounded-full bg-light-primary-container/25 text-light-primary font-body text-[11px]"
                              >
                                Edit
                              </button>
                              {confirmDeleteKey === deleteKey ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      deleteDiaryPost(post.id);
                                      setConfirmDeleteKey(null);
                                    }}
                                    className="px-2.5 py-1 rounded-full bg-light-error text-light-on-error font-body text-[11px]"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(null)}
                                    className="px-2 py-1 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-[11px]"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(deleteKey)}
                                  className="px-2.5 py-1 rounded-full bg-light-error-container text-light-on-error-container font-body text-[11px]"
                                >
                                  Hapus
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* TAB: Manajemen Kalender Publik & Jadwal Kegiatan Butik */}
        {activeTab === 'calendar' && canManagePublicCalendar && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
            {/* Left Column: Form Tambah / Edit Agenda Kalender */}
            <form
              onSubmit={handleSaveCalendarEvent}
              className="lg:col-span-5 rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                    event_note
                  </span>
                  <h2 className="font-body text-title-md text-light-on-surface">
                    {editingCalId ? 'Edit Agenda Kalender' : 'Tambah Agenda Kalender Baru'}
                  </h2>
                </div>
                {editingCalId && (
                  <button
                    type="button"
                    onClick={resetCalForm}
                    className="font-body text-label-sm text-light-primary hover:underline"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Judul Kegiatan / Informasi
                </span>
                <input
                  type="text"
                  value={calTitle}
                  onChange={(e) => setCalTitle(e.target.value)}
                  placeholder="Misal: Open Pre-Order Koleksi Lebaran & Kebaya"
                  className="px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Kategori Jadwal
                  </span>
                  <select
                    value={calCategory}
                    onChange={(e) => setCalCategory(e.target.value as CalendarEventCategory)}
                    className="px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                  >
                    <option value="open-po">Open Pre-Order</option>
                    <option value="diskon">Jadwal Diskon &amp; Promo</option>
                    <option value="acara">Jadwal Acara &amp; Trunk Show</option>
                    <option value="kegiatan">Jadwal Kegiatan &amp; Live</option>
                    <option value="libur-kustom">Hari Spesial / Peringatan Butik</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Tombol Aksi Langsung
                  </span>
                  <select
                    value={calActionTarget}
                    onChange={(e) => setCalActionTarget(e.target.value as CalendarActionTarget)}
                    className="px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                  >
                    <option value="etalase">Buka Etalase Produk</option>
                    <option value="jastip">Buka Pemesanan Jastip</option>
                    <option value="booking">Booking Private Fitting</option>
                    <option value="preloved">Buka Koleksi Preloved</option>
                    <option value="my-diary">Baca My Diary</option>
                    <option value="none">Tanpa Tombol Tujuan</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Tanggal Mulai
                  </span>
                  <input
                    type="date"
                    value={calStartDate}
                    onChange={(e) => setCalStartDate(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Tanggal Selesai (Opsional)
                  </span>
                  <input
                    type="date"
                    value={calEndDate}
                    onChange={(e) => setCalEndDate(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Jam / Waktu (Opsional)
                  </span>
                  <input
                    type="text"
                    value={calTimeLabel}
                    onChange={(e) => setCalTimeLabel(e.target.value)}
                    placeholder="Misal: 10:00 - 20:00 WIB"
                    className="px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Lokasi / Media (Opsional)
                  </span>
                  <input
                    type="text"
                    value={calLocation}
                    onChange={(e) => setCalLocation(e.target.value)}
                    placeholder="Misal: Butik Jakarta / Online"
                    className="px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Info Sorotan / Kode Promo (Opsional)
                </span>
                <input
                  type="text"
                  value={calHighlightBadge}
                  onChange={(e) => setCalHighlightBadge(e.target.value)}
                  placeholder="Misal: Kode: BUNAWAN10 atau Kuota 30 Slot"
                  className="px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Deskripsi &amp; Informasi Lengkap
                </span>
                <textarea
                  rows={3}
                  value={calDescription}
                  onChange={(e) => setCalDescription(e.target.value)}
                  placeholder="Jelaskan detail Open PO, syarat diskon, dress code acara, atau info kegiatan..."
                  className="px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                />
              </label>

              <div className="flex flex-col gap-2 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={calFeatured}
                    onChange={(e) => setCalFeatured(e.target.checked)}
                    className="rounded border-light-outline-variant text-light-primary"
                  />
                  <span className="font-body text-label-sm text-light-on-surface">
                    Tandai sebagai agenda unggulan bulan ini
                  </span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={calPublished}
                    onChange={(e) => setCalPublished(e.target.checked)}
                    className="rounded border-light-outline-variant text-light-primary"
                  />
                  <span className="font-body text-label-sm text-light-on-surface">
                    Tayangkan langsung di halaman Kalender publik
                  </span>
                </label>
              </div>

              {calError && <p className="font-body text-label-sm text-light-error">{calError}</p>}

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {editingCalId ? 'save' : 'event_available'}
                </span>
                <span>{editingCalId ? 'Simpan Perubahan Agenda' : 'Tambahkan ke Kalender Publik'}</span>
              </button>
            </form>

            {/* Right Column: Pengaturan Kalender & Daftar Agenda */}
            <div className="lg:col-span-7 flex flex-col gap-4">
              <form
                onSubmit={handleSaveCalendarSettings}
                className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                      tune
                    </span>
                    <h2 className="font-body text-title-md text-light-on-surface">
                      Pengaturan Halaman Kalender Publik
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('kalender')}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm hover:opacity-90"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      open_in_new
                    </span>
                    <span>Lihat Halaman Kalender</span>
                  </button>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Judul Tajuk Kalender
                  </span>
                  <input
                    type="text"
                    value={calHeaderTitle}
                    onChange={(e) => setCalHeaderTitle(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Deskripsi / Catatan Bulanan untuk Pengunjung
                  </span>
                  <textarea
                    rows={2}
                    value={calHeaderSubtitle}
                    onChange={(e) => setCalHeaderSubtitle(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <label className="flex items-center gap-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 px-3 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calShowHolidays}
                      onChange={(e) => setCalShowHolidays(e.target.checked)}
                      className="rounded border-light-outline-variant text-light-primary"
                    />
                    <span className="font-body text-label-sm text-light-on-surface">
                      Tampilkan Hari Libur Nasional &amp; Cuti Bersama RI
                    </span>
                  </label>
                  <label className="flex items-center gap-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 px-3 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calShowObservances}
                      onChange={(e) => setCalShowObservances(e.target.checked)}
                      className="rounded border-light-outline-variant text-light-primary"
                    />
                    <span className="font-body text-label-sm text-light-on-surface">
                      Tampilkan Hari Peringatan (Kartini, Hari Ibu, Batik, dll)
                    </span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                        save
                      </span>
                      <span>Simpan Pengaturan Kalender</span>
                    </button>
                    {canAccessTab('theme') && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('theme')}
                        className="px-3.5 py-2 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:border-light-primary transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                          celebration
                        </span>
                        <span>Atur Tema &amp; Animasi Libur</span>
                      </button>
                    )}
                  </div>
                  {calSettingsSaved && (
                    <span className="font-body text-label-sm text-emerald-700">
                      Pengaturan tersimpan!
                    </span>
                  )}
                </div>
              </form>

              {/* Daftar Agenda Terdaftar */}
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-body text-title-md text-light-on-surface">
                    Daftar Agenda &amp; Jadwal ({calendarEvents.length})
                  </h2>
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {[
                      { id: 'all' as const, label: 'Semua' },
                      { id: 'open-po' as const, label: 'Open PO' },
                      { id: 'diskon' as const, label: 'Diskon' },
                      { id: 'acara' as const, label: 'Acara' },
                      { id: 'kegiatan' as const, label: 'Kegiatan' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setCalFilterCat(f.id)}
                        className={`px-2.5 py-1 rounded-full font-body text-[11px] whitespace-nowrap shrink-0 transition-colors ${
                          calFilterCat === f.id
                            ? 'bg-light-primary text-light-on-primary'
                            : 'bg-light-surface-container-high text-light-on-surface-variant'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {calendarEvents.filter((ev) => calFilterCat === 'all' || ev.category === calFilterCat)
                  .length === 0 ? (
                  <p className="font-body text-label-sm text-light-on-surface-variant py-6 text-center">
                    Belum ada agenda pada kategori ini. Tambahkan jadwal Open PO, Diskon, atau Acara melalui formulir di samping.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {calendarEvents
                      .filter((ev) => calFilterCat === 'all' || ev.category === calFilterCat)
                      .slice()
                      .sort((a, b) => a.startDate.localeCompare(b.startDate))
                      .map((ev) => {
                        const deleteKey = `cal-${ev.id}`;
                        const catLabelMap: Record<CalendarEventCategory, string> = {
                          'open-po': 'Open PO',
                          diskon: 'Diskon & Promo',
                          acara: 'Acara Butik',
                          kegiatan: 'Kegiatan & Live',
                          'libur-kustom': 'Hari Spesial',
                        };
                        return (
                          <article
                            key={ev.id}
                            className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-body text-[11px] text-light-primary">
                                  {catLabelMap[ev.category]} · {ev.startDate}
                                  {ev.endDate && ev.endDate > ev.startDate ? ` s/d ${ev.endDate}` : ''}
                                </p>
                                <h3 className="font-body text-title-md text-light-on-surface">
                                  {ev.title}
                                </h3>
                              </div>
                              <span className="font-body text-[11px] text-light-primary shrink-0">
                                {ev.published ? 'Tayang' : 'Draft'}
                              </span>
                            </div>

                            {ev.description && (
                              <p className="font-body text-[12px] text-light-on-surface-variant line-clamp-2">
                                {ev.description}
                              </p>
                            )}

                            <p className="font-body text-[11px] text-light-on-surface-variant">
                              {[ev.timeLabel, ev.location, ev.highlightBadge]
                                .filter(Boolean)
                                .join(' · ') || 'Agenda Umum'}
                            </p>

                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => toggleCalendarEventPublished(ev.id)}
                                className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-[11px] border border-light-outline-variant"
                              >
                                {ev.published ? 'Sembunyikan' : 'Tayangkan'}
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditCalendarEvent(ev)}
                                className="px-2.5 py-1 rounded-full bg-light-primary-container/25 text-light-primary font-body text-[11px]"
                              >
                                Edit
                              </button>
                              {confirmDeleteKey === deleteKey ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      deleteCalendarEvent(ev.id);
                                      setConfirmDeleteKey(null);
                                    }}
                                    className="px-2.5 py-1 rounded-full bg-light-error text-light-on-error font-body text-[11px]"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(null)}
                                    className="px-2 py-1 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-[11px]"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(deleteKey)}
                                  className="px-2.5 py-1 rounded-full bg-light-error-container text-light-on-error-container font-body text-[11px]"
                                >
                                  Hapus
                                </button>
                              )}
                            </div>
                          </article>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* TAB 8: Akun Marketing & Tim Tugas Khusus (Owner Only) */}
        {activeTab === 'team' && isOwnerSession && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
            {/* Form Buat / Edit Akun Tim & Job Desk */}
            <form
              onSubmit={handleSaveStaffAccount}
              className="lg:col-span-6 rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                    badge
                  </span>
                  <h2 className="font-body text-title-md text-light-on-surface">
                    {editingStaffId ? 'Edit Kredensial & Job Desk' : 'Tambah Akun Marketing / Tim Tugas'}
                  </h2>
                </div>
                {editingStaffId && (
                  <button
                    type="button"
                    onClick={resetStaffForm}
                    className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm hover:text-light-on-surface"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              <p className="font-body text-label-sm text-light-on-surface-variant">
                Buat akun login khusus untuk Staff Kasir &amp; POS, Marketing, Keuangan, Kurator Produk, Admin Konten, atau Jastip dengan kredensial, cabang tugas, dan batas job desk tertentu.
              </p>

              {/* Pilihan Preset Job Desk */}
              <div className="flex flex-col gap-1.5">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Pilih Template Job Desk
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ADMIN_JOB_DESK_PRESETS.map((preset) => {
                    const selected = staffJobDeskKey === preset.key;
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => selectJobDeskPreset(preset.key)}
                        className={`text-left rounded-lg border p-2.5 flex flex-col gap-1 transition-colors ${
                          selected
                            ? 'bg-light-primary text-light-on-primary border-light-primary shadow-sm'
                            : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant/70 hover:border-light-primary'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            {preset.icon}
                          </span>
                          <span className="font-body text-label-sm truncate">{preset.label}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="staff-name" className="font-body text-label-sm text-light-on-surface-variant">
                    Nama Lengkap / Tim
                  </label>
                  <input
                    id="staff-name"
                    type="text"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="Mis. Nadira · Marketing"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="staff-email" className="font-body text-label-sm text-light-on-surface-variant">
                    Email / Username Login
                  </label>
                  <input
                    id="staff-email"
                    type="text"
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    placeholder="marketing@bunawanatelier.id"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="staff-pass" className="font-body text-label-sm text-light-on-surface-variant">
                    {editingStaffId
                      ? 'Kata Sandi Baru (kosongkan jika tidak diganti)'
                      : 'Kata Sandi Akun (Min. 6 karakter)'}
                  </label>
                  <button
                    type="button"
                    onClick={generateRandomStaffPassword}
                    className="font-body text-label-sm text-light-primary hover:underline inline-flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      password
                    </span>
                    <span>Buat Sandi Acak</span>
                  </button>
                </div>
                <div className="relative flex items-center">
                  <input
                    id="staff-pass"
                    type={showStaffPass ? 'text' : 'password'}
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                    placeholder={editingStaffId ? 'Opsional saat edit' : 'Masukkan kata sandi login'}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant pl-3 pr-10 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowStaffPass((v) => !v)}
                    aria-label="Toggle lihat kata sandi akun tim"
                    className="absolute right-2.5 text-light-on-surface-variant hover:text-light-primary"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {showStaffPass ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="staff-role-title" className="font-body text-label-sm text-light-on-surface-variant">
                    Nama Jabatan / Peran
                  </label>
                  <input
                    id="staff-role-title"
                    type="text"
                    value={staffJobDeskTitle}
                    onChange={(e) => setStaffJobDeskTitle(e.target.value)}
                    placeholder="Tim Marketing & Promosi"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>
                <div className="flex items-end">
                  <label className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 flex items-center justify-between cursor-pointer">
                    <span className="font-body text-label-sm text-light-on-surface">
                      Status Akun Aktif
                    </span>
                    <input
                      type="checkbox"
                      checked={staffActive}
                      onChange={(e) => setStaffActive(e.target.checked)}
                      className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                    />
                  </label>
                </div>
              </div>

              {/* Penugasan Cabang (Ideal untuk Staff Kasir & Operasional Cabang) */}
              <div className="flex flex-col gap-1">
                <label htmlFor="staff-branch" className="font-body text-label-sm text-light-on-surface-variant">
                  Cabang Tugas (Default Kasir &amp; Filter Stok)
                </label>
                <select
                  id="staff-branch"
                  value={staffAssignedBranchId}
                  onChange={(e) => setStaffAssignedBranchId(e.target.value)}
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                >
                  <option value="">Semua Cabang (Lintas Cabang)</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code}){b.city ? ` · ${b.city}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="staff-summary" className="font-body text-label-sm text-light-on-surface-variant">
                  Uraian Job Desk Khusus
                </label>
                <textarea
                  id="staff-summary"
                  rows={2}
                  value={staffJobDeskSummary}
                  onChange={(e) => setStaffJobDeskSummary(e.target.value)}
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              {/* Pilihan Hak Akses Tab Admin */}
              <div className="flex flex-col gap-2">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Hak Akses Modul Dasbor Admin ({staffAllowedTabs.filter((t) => t !== 'profile').length} modul dipilih)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                  {ADMIN_PERMISSION_MODULES.map((mod) => {
                    const checked = staffAllowedTabs.includes(mod.id);
                    return (
                      <label
                        key={mod.id}
                        className={`rounded-md border p-2 flex items-start gap-2 cursor-pointer transition-colors ${
                          checked
                            ? 'bg-champagne-cream/35 border-light-primary'
                            : 'bg-light-surface-container-lowest border-light-outline-variant/60'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleStaffModuleTab(mod.id)}
                          className="mt-0.5 rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                        />
                        <div className="min-w-0">
                          <p className="font-body text-label-sm text-light-on-surface leading-tight">
                            {mod.label}
                          </p>
                          <p className="font-body text-[11px] text-light-on-surface-variant leading-snug">
                            {mod.hint}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {staffError && (
                <p className="rounded-md bg-light-error-container text-light-on-error-container px-3 py-2 font-body text-label-sm">
                  {staffError}
                </p>
              )}
              {staffSuccess && (
                <p className="rounded-md bg-champagne-cream text-on-champagne-cream px-3 py-2 font-body text-label-sm">
                  {staffSuccess}
                </p>
              )}

              <button
                type="submit"
                disabled={staffSubmitting}
                className="w-full py-2.5 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {editingStaffId ? 'save' : 'person_add'}
                </span>
                <span>
                  {staffSubmitting
                    ? 'Menyimpan...'
                    : editingStaffId
                      ? 'Simpan Perubahan Akun'
                      : 'Buat Akun Tugas Baru'}
                </span>
              </button>
            </form>

            {/* Daftar Akun Marketing & Tim Tugas */}
            <div className="lg:col-span-6 rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                    groups
                  </span>
                  <h2 className="font-body text-title-md text-light-on-surface">
                    Daftar Akun Tim &amp; Job Desk ({staffAccounts.length})
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
                  Owner Only
                </span>
              </div>

              {staffAccounts.length === 0 ? (
                <div className="rounded-lg bg-light-surface-container-lowest border border-dashed border-light-outline-variant p-6 text-center flex flex-col items-center gap-2">
                  <span className="material-symbols-outlined text-[32px] text-light-primary" aria-hidden="true">
                    person_add
                  </span>
                  <p className="font-body text-body-md text-light-on-surface">
                    Belum ada akun Marketing atau staf tugas tambahan.
                  </p>
                  <p className="font-body text-label-sm text-light-on-surface-variant max-w-sm">
                    Gunakan formulir di sebelah kiri untuk membuat akun Marketing, Keuangan, Kurator Produk, atau Admin Konten dengan kredensial &amp; batas akses masing-masing.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {staffAccounts.map((acc) => {
                    const confirmKey = `staff-${acc.id}`;
                    const modLabels = acc.allowedTabs
                      .filter((t) => t !== 'profile')
                      .map((t) => ADMIN_PERMISSION_MODULES.find((m) => m.id === t)?.label || t);
                    return (
                      <article
                        key={acc.id}
                        className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-body text-title-md text-light-on-surface truncate">
                                {acc.displayName}
                              </h3>
                              <span
                                className={`px-2 py-0.5 rounded-full font-body text-[11px] ${
                                  acc.active
                                    ? 'bg-champagne-cream text-on-champagne-cream'
                                    : 'bg-light-error-container text-light-on-error-container'
                                }`}
                              >
                                {acc.active ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </div>
                            <p className="font-mono text-mono-sm text-light-primary mt-0.5">
                              {acc.email}
                            </p>
                            <p className="font-body text-label-sm text-light-on-surface mt-0.5">
                              {acc.jobDeskTitle}
                            </p>
                            {acc.assignedBranchId && (
                              <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-light-surface-container-high text-light-primary font-body text-[10px] font-semibold">
                                <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                                  storefront
                                </span>
                                <span>{buildBranchLabel(branches, acc.assignedBranchId)}</span>
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                void updateStaffAccount(acc.id, { active: !acc.active })
                              }
                              className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-label-sm hover:bg-champagne-cream"
                            >
                              {acc.active ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditStaff(acc)}
                              aria-label={`Edit ${acc.displayName}`}
                              className="w-8 h-8 rounded-full bg-light-surface-container-high text-light-on-surface flex items-center justify-center hover:bg-light-primary hover:text-light-on-primary"
                            >
                              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                edit
                              </span>
                            </button>
                            {confirmDeleteKey === confirmKey ? (
                              <button
                                type="button"
                                onClick={() => {
                                  void deleteStaffAccount(acc.id);
                                  setConfirmDeleteKey(null);
                                }}
                                className="px-2.5 py-1 rounded-full bg-light-error text-light-on-error font-body text-label-sm"
                              >
                                Hapus?
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(confirmKey)}
                                aria-label={`Hapus ${acc.displayName}`}
                                className="w-8 h-8 rounded-full bg-light-error-container text-light-on-error-container flex items-center justify-center"
                              >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                  delete
                                </span>
                              </button>
                            )}
                          </div>
                        </div>

                        {acc.jobDeskSummary && (
                          <p className="font-body text-label-sm text-light-on-surface-variant">
                            {acc.jobDeskSummary}
                          </p>
                        )}

                        <div className="flex flex-wrap gap-1 pt-1 border-t border-light-outline-variant/40">
                          {modLabels.map((lbl) => (
                            <span
                              key={lbl}
                              className="px-2 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-[11px]"
                            >
                              {lbl}
                            </span>
                          ))}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {activeTab === 'calendar' && isEligibleForAgenda && (
          <section className={canManagePublicCalendar ? 'mt-6' : ''}>
            <AccountAgendaCalendarPanel compact />
          </section>
        )}

        {/* TAB: Pilihan Tema & Pratinjau Webapp */}
        {activeTab === 'theme' && (() => {
          const previewPreset = WEBAPP_THEMES[themePreviewId] || activeTheme;
          const isHolidayOverridingLive = Boolean(
            activeHolidayCelebration && holidayAnimationSettings.syncWebappTheme
          );
          const isPreviewHolidayActive = Boolean(
            isHolidayOverridingLive && activeHolidayCelebration?.themeId === holPreviewThemeId
          );
          const isPreviewActive =
            themePreviewSource === 'holiday'
              ? isPreviewHolidayActive
              : previewPreset.id === themeId && !isHolidayOverridingLive;
          const previewHolidaySpec =
            themePreviewSource === 'holiday'
              ? HOLIDAY_ANIMATION_THEMES[holPreviewThemeId] || null
              : null;
          const isHolidayThemeInPreview = Boolean(previewHolidaySpec);
          const [bgHex, primaryHex, glassHex, accentHex] = isHolidayThemeInPreview && previewHolidaySpec
            ? previewHolidaySpec.webappSwatches
            : previewPreset.swatches;
          const previewCakeTitle =
            isHolidayThemeInPreview && previewHolidaySpec
              ? previewHolidaySpec.cakeTitle
              : previewPreset.cakeTitle;
          const previewCakeImg =
            isHolidayThemeInPreview && previewHolidaySpec
              ? previewHolidaySpec.cakeImg
              : previewPreset.cakeImg;
          const previewPonyTitle =
            isHolidayThemeInPreview && previewHolidaySpec
              ? previewHolidaySpec.ponyTitle
              : previewPreset.ponyTitle;
          const previewPonyImg =
            isHolidayThemeInPreview && previewHolidaySpec
              ? previewHolidaySpec.ponyImg
              : previewPreset.ponyImg;
          const previewHeroDesktop =
            isHolidayThemeInPreview && previewHolidaySpec
              ? previewHolidaySpec.heroDesktop
              : previewPreset.heroDesktop;
          const previewHeroDesktopClass =
            isHolidayThemeInPreview && previewHolidaySpec
              ? previewHolidaySpec.heroDesktopObjClass
              : previewPreset.heroDesktopObjClass;
          const previewHeroMobile =
            isHolidayThemeInPreview && previewHolidaySpec
              ? previewHolidaySpec.heroMobile
              : previewPreset.heroMobile;
          const previewHeroMobileClass =
            isHolidayThemeInPreview && previewHolidaySpec
              ? previewHolidaySpec.heroMobileObjClass
              : previewPreset.heroMobileObjClass;
          const previewSampleProduct = products.find((p) => p.img) || products[0] || null;
          const scrollToThemePreview = () => {
            window.setTimeout(() => {
              themePreviewFrameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }, 40);
          };
          const applyPreviewedHolidayTheme = () => {
            setHolEnabled(true);
            setHolMode('manual');
            setHolManualThemeId(holPreviewThemeId);
            setHolSyncWebappTheme(true);
            setHolSyncBackground(true);
            setThemePreviewSource('holiday');
            updateHolidayAnimationSettings({
              enabled: true,
              mode: 'manual',
              manualThemeId: holPreviewThemeId,
              includeObservances: holIncludeObservances,
              showGreetingBanner: holShowGreeting,
              syncBackground: true,
              syncWebappTheme: true,
              intensity: holIntensity,
            });
            setHolSaved(true);
            window.setTimeout(() => setHolSaved(false), 2600);
          };

          return (
          <section className="flex flex-col gap-5">
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
                    palette
                  </span>
                  <h2 className="font-body text-title-md text-light-on-surface">
                    Pilihan Tema &amp; Pratinjau Webapp Langsung
                  </h2>
                </div>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Tema dasar Fashion &amp; Style:{' '}
                  <strong className="text-light-primary">{activeTheme.name}</strong> ·{' '}
                  {activeTheme.subtitle}
                </p>
                {activeHolidayCelebration && holidayAnimationSettings.syncWebappTheme && (
                  <p className="font-body text-xs text-light-primary font-semibold">
                    Tema Hari Libur Aktif: {activeHolidayCelebration.theme.label} ·{' '}
                    {activeHolidayCelebration.theme.fashionStyleName} ({activeHolidayCelebration.kindLabel})
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => navigate('home')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container transition-colors whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  open_in_new
                </span>
                <span>Buka Beranda Webapp</span>
              </button>
            </div>

            {/* Interactive Desktop & Mobile Webapp Pratinjau Frame */}
            <div
              ref={themePreviewFrameRef}
              className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/80 p-4 flex flex-col gap-4 shadow-sm scroll-mt-20"
            >
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {/* Source Toggle: Base vs Holiday */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-body text-label-sm text-light-on-surface-variant mr-1">
                      Pratinjau Langsung:
                    </span>
                    <button
                      type="button"
                      onClick={() => setThemePreviewSource('base')}
                      className={`px-3 py-1 rounded-full font-body text-label-sm font-semibold transition-colors whitespace-nowrap ${
                        themePreviewSource === 'base'
                          ? 'bg-light-primary text-light-on-primary shadow-sm'
                          : 'bg-light-surface-container-high text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      Tema Dasar (10)
                    </button>
                    <button
                      type="button"
                      onClick={() => setThemePreviewSource('holiday')}
                      className={`px-3 py-1 rounded-full font-body text-label-sm font-semibold transition-colors whitespace-nowrap ${
                        themePreviewSource === 'holiday'
                          ? 'bg-light-primary text-light-on-primary shadow-sm'
                          : 'bg-light-surface-container-high text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      Tema Libur (12)
                    </button>
                  </div>

                  {/* Surface & Viewport Toggles */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-light-surface-container-high">
                      <button
                        type="button"
                        onClick={() => setThemePreviewSurface('home')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-body text-label-sm transition-colors whitespace-nowrap ${
                          themePreviewSurface === 'home'
                            ? 'bg-light-surface-container-lowest text-light-primary shadow-sm font-semibold'
                            : 'text-light-on-surface-variant'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          home
                        </span>
                        <span>Beranda</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setThemePreviewSurface('catalog')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-body text-label-sm transition-colors whitespace-nowrap ${
                          themePreviewSurface === 'catalog'
                            ? 'bg-light-surface-container-lowest text-light-primary shadow-sm font-semibold'
                            : 'text-light-on-surface-variant'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          storefront
                        </span>
                        <span>Katalog</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1 p-1 rounded-lg bg-light-surface-container-high">
                      <button
                        type="button"
                        onClick={() => setThemePreviewViewport('desktop')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-body text-label-sm transition-colors whitespace-nowrap ${
                          themePreviewViewport === 'desktop'
                            ? 'bg-light-surface-container-lowest text-light-primary shadow-sm font-semibold'
                            : 'text-light-on-surface-variant'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          desktop_windows
                        </span>
                        <span>Desktop</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setThemePreviewViewport('mobile')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-body text-label-sm transition-colors whitespace-nowrap ${
                          themePreviewViewport === 'mobile'
                            ? 'bg-light-surface-container-lowest text-light-primary shadow-sm font-semibold'
                            : 'text-light-on-surface-variant'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          smartphone
                        </span>
                        <span>Mobile</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Quick Chips for Active Preview Source (All 10 Base or All 12 Holiday Themes) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {themePreviewSource === 'base'
                    ? (Object.keys(WEBAPP_THEMES) as WebappThemeId[]).map((key) => {
                        const p = WEBAPP_THEMES[key];
                        const selected = themePreviewId === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setThemePreviewId(p.id);
                              setThemePreviewSource('base');
                            }}
                            className={`px-3 py-1 rounded-full font-body text-label-sm transition-colors whitespace-nowrap shrink-0 ${
                              selected
                                ? 'bg-light-primary text-light-on-primary shadow-xs'
                                : 'bg-light-surface-container-high text-light-on-surface-variant hover:text-light-on-surface'
                            }`}
                          >
                            {p.name.split('·')[0].trim()}
                          </button>
                        );
                      })
                    : HOLIDAY_ANIMATION_THEME_IDS.map((hId) => {
                        const spec = HOLIDAY_ANIMATION_THEMES[hId];
                        const selected = holPreviewThemeId === hId;
                        return (
                          <button
                            key={hId}
                            type="button"
                            onClick={() => {
                              setHolPreviewThemeId(hId);
                              setThemePreviewSource('holiday');
                            }}
                            className={`px-3 py-1 rounded-full font-body text-label-sm transition-colors whitespace-nowrap shrink-0 ${
                              selected
                                ? 'bg-light-primary text-light-on-primary shadow-xs'
                                : 'bg-light-surface-container-high text-light-on-surface-variant hover:text-light-on-surface'
                            }`}
                          >
                            {spec.webappThemeName}
                          </button>
                        );
                      })}
                </div>
              </div>

              {/* Simulated Browser / Mobile Viewport Frame (100% Scoped to Previewed Theme CSS Variables) */}
              <div className="rounded-xl bg-light-surface-container-low/70 border border-light-outline-variant/60 p-3 md:p-5 flex justify-center">
                {themePreviewViewport === 'desktop' ? (
                  <div
                    data-atelier-theme={previewPreset.id}
                    data-holiday-webapp-theme={isHolidayThemeInPreview ? holPreviewThemeId : undefined}
                    className="atelier-theme-scope w-full max-w-4xl rounded-xl overflow-hidden border border-light-outline-variant shadow-lg flex flex-col bg-glass-surface"
                  >
                    {/* Browser Chrome */}
                    <div className="bg-neutral-900/90 px-3 py-1.5 flex items-center justify-between gap-3 text-white/75 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-300" />
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                      </div>
                      <span className="font-mono text-[10px] truncate opacity-80">
                        {typeof window !== 'undefined' ? window.location.origin : 'https://bunawan.biz.id'}
                        {themePreviewSurface === 'catalog' ? '/katalog' : ''}
                      </span>
                      <span className="font-body text-[10px] text-white/60">1440px</span>
                    </div>

                    {themePreviewSurface === 'home' ? (
                      <div className="relative aspect-[16/9] w-full overflow-hidden bg-glass-surface">
                        <AtelierImage
                          src={previewHeroDesktop}
                          alt={`Pratinjau Desktop ${
                            isHolidayThemeInPreview && previewHolidaySpec
                              ? previewHolidaySpec.label
                              : previewPreset.name
                          }`}
                          className={previewHeroDesktopClass}
                        />
                        <div className="absolute inset-0 pointer-events-none bg-gradient-to-r from-glass-surface/80 via-glass-surface/28 to-transparent" />
                        {isHolidayThemeInPreview && (
                          <>
                            <HolidayBackdropLayer themeId={holPreviewThemeId} contained />
                            <HolidayAnimationOverlay
                              previewThemeId={holPreviewThemeId}
                              previewIntensity={holIntensity}
                              contained
                            />
                          </>
                        )}

                        {/* Real Liquid Glass Top Navigation */}
                        <div className="liquid-glass-nav absolute top-2.5 inset-x-3 z-20 rounded-full px-3.5 py-1.5 flex items-center justify-between gap-3 text-on-glass-surface">
                          <span className="font-display italic text-sm text-champagne-cream shrink-0">
                            Bunawan Atelier
                          </span>
                          <div className="hidden sm:flex items-center gap-1.5 text-[10px]">
                            <span className="liquid-glass-btn-accent px-2.5 py-0.5 rounded-full font-semibold">
                              Home
                            </span>
                            <span className="liquid-glass-btn px-2.5 py-0.5 rounded-full text-on-glass-surface/95">
                              Shop
                            </span>
                            <span className="liquid-glass-btn px-2.5 py-0.5 rounded-full text-on-glass-surface/95">
                              Preloved
                            </span>
                            <span className="liquid-glass-btn px-2.5 py-0.5 rounded-full text-on-glass-surface/95">
                              Jastip
                            </span>
                          </div>
                          <span className="liquid-glass-btn-accent px-2.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0">
                            Dasbor
                          </span>
                        </div>

                        {/* Hero Card with Liquid Glass & Shimmer My Diary */}
                        <div className="liquid-glass-nav absolute left-4 sm:left-6 top-[56%] -translate-y-1/2 z-10 max-w-[275px] rounded-xl p-3.5 text-on-glass-surface">
                          <p className="text-[9px] tracking-wide text-champagne-cream">
                            {isHolidayThemeInPreview && previewHolidaySpec
                              ? `${previewHolidaySpec.label} · ${previewHolidaySpec.fashionStyleName}`
                              : previewPreset.subtitle}
                          </p>
                          <div className="mt-1.5 flex items-center gap-2.5">
                            <img
                              src={balqisAnimePortraitImg}
                              alt="Balqis"
                              className="w-12 h-16 rounded-lg object-cover object-top border border-champagne-cream shrink-0 shadow-md"
                            />
                            <div className="min-w-0">
                              <p className="font-display italic text-base leading-tight text-champagne-cream">
                                Balqis
                              </p>
                              <p className="text-[10px] text-on-glass-surface/85 mt-0.5 line-clamp-2">
                                {isHolidayThemeInPreview && previewHolidaySpec
                                  ? previewHolidaySpec.defaultGreeting
                                  : previewPreset.name}
                              </p>
                              <span className="liquid-glass-btn-accent btn-shimmer inline-block mt-1.5 px-2.5 py-0.5 rounded-full text-[9px] font-semibold">
                                <span>My Diary ›</span>
                              </span>
                            </div>
                          </div>
                          <div className="mt-2.5 flex items-center gap-1.5">
                            <span className="liquid-glass-btn-accent px-2.5 py-1 rounded-full text-[10px] font-semibold">
                              <span>Start Shopping</span>
                            </span>
                            <span className="liquid-glass-btn px-2.5 py-1 rounded-full text-[10px] text-on-glass-surface">
                              <span>My Trip</span>
                            </span>
                          </div>
                        </div>

                        {/* Desktop Companion Cards */}
                        <div className="absolute right-3 bottom-3 sm:right-4 sm:bottom-4 z-10 flex items-center gap-2">
                          <div className="liquid-glass-btn rounded-lg p-1.5 pr-2.5 text-on-glass-surface flex items-center gap-2 max-w-[168px]">
                            <AtelierImage
                              src={previewCakeImg}
                              alt={previewCakeTitle}
                              className="w-9 h-9 rounded-md object-cover border border-champagne-cream/70 shrink-0"
                            />
                            <div className="min-w-0 leading-tight">
                              <span className="text-[8px] uppercase tracking-wider block text-champagne-cream">
                                Cake
                              </span>
                              <span className="text-[10px] font-semibold truncate block">
                                {previewCakeTitle}
                              </span>
                            </div>
                          </div>

                          <div className="liquid-glass-btn rounded-lg p-1.5 pr-2.5 text-on-glass-surface flex items-center gap-2 max-w-[168px]">
                            <AtelierImage
                              src={previewPonyImg}
                              alt={previewPonyTitle}
                              className="w-9 h-9 rounded-md object-cover border border-champagne-cream/70 shrink-0"
                            />
                            <div className="min-w-0 leading-tight">
                              <span className="text-[8px] uppercase tracking-wider block text-champagne-cream">
                                Little Pony
                              </span>
                              <span className="text-[10px] font-semibold truncate block">
                                {previewPonyTitle}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Desktop Catalog / Liquid Glass Card Preview */
                      <div className="relative overflow-hidden bg-light-surface text-light-on-surface p-4 flex flex-col gap-3">
                        {isHolidayThemeInPreview && (
                          <>
                            <HolidayBackdropLayer themeId={holPreviewThemeId} contained />
                            <HolidayAnimationOverlay
                              previewThemeId={holPreviewThemeId}
                              previewIntensity={holIntensity}
                              contained
                            />
                          </>
                        )}
                        <div className="relative z-10 flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/60">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-light-primary" />
                            <span className="font-headline text-sm font-semibold text-light-on-surface">
                              Pratinjau Katalog · Shop &amp; Preloved
                            </span>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-light-primary text-light-on-primary text-[10px] font-semibold">
                            Ready Stock
                          </span>
                        </div>
                        <div className="relative z-10 max-w-md mx-auto w-full rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/70 overflow-hidden shadow-md">
                          <div className="relative aspect-[4/3] w-full overflow-hidden bg-light-surface-container-low">
                            <AtelierImage
                              src={previewSampleProduct?.img || previewHeroDesktop}
                              alt={previewSampleProduct?.name || previewPreset.name}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-light-tertiary text-light-on-tertiary text-[10px] font-semibold shadow-sm">
                              Pre-Order
                            </span>
                            <div className="liquid-glass-card absolute bottom-2.5 inset-x-2.5 rounded-2xl p-3 flex flex-col gap-1.5">
                              <div className="relative z-10 flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-light-on-surface-variant truncate">
                                    {previewSampleProduct?.catLabel || 'Koleksi Atelier'}
                                  </p>
                                  <p className="font-headline text-sm font-bold text-light-on-surface truncate">
                                    {previewSampleProduct?.name || 'Kebaya Silk Couture'}
                                  </p>
                                </div>
                                <div className="text-right shrink-0">
                                  <p className="text-[9px] uppercase tracking-[0.1em] text-light-on-surface-variant">
                                    Harga
                                  </p>
                                  <p className="font-headline text-sm font-bold text-light-primary tabular-nums">
                                    {formatRp(previewSampleProduct?.price || 890000)}
                                  </p>
                                </div>
                              </div>
                              <div className="relative z-10 flex items-center justify-between pt-1 border-t border-light-on-surface/15 text-[10px] text-light-on-surface">
                                <span className="font-semibold">
                                  Stok: {previewSampleProduct?.stock ?? 5} pcs
                                </span>
                                <span className="font-mono font-semibold bg-light-surface-container-lowest/65 px-2 py-0.5 rounded-full border border-light-surface-container-lowest/80">
                                  SKU: {previewSampleProduct?.sku || 'BNA-001'}
                                </span>
                              </div>
                              <div className="relative z-10 flex justify-center pt-0.5">
                                <span className="btn-shimmer px-5 py-1.5 rounded-full bg-light-primary text-light-on-primary text-[11px] font-semibold shadow-md inline-flex items-center gap-1.5">
                                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                    shopping_cart
                                  </span>
                                  <span>Beli</span>
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="p-2.5 flex justify-center">
                            <span className="w-full py-1.5 rounded-full border border-light-outline-variant text-light-on-surface text-[11px] font-semibold text-center bg-light-surface-container-low">
                              Detail Produk
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="w-[268px] rounded-[28px] p-2 bg-neutral-900 shadow-2xl border-2 border-neutral-700">
                    <div
                      data-atelier-theme={previewPreset.id}
                      data-holiday-webapp-theme={isHolidayThemeInPreview ? holPreviewThemeId : undefined}
                      className="atelier-theme-scope relative aspect-[9/16] w-full rounded-[20px] overflow-hidden flex flex-col justify-between bg-glass-surface"
                    >
                      {themePreviewSurface === 'home' ? (
                        <>
                          <AtelierImage
                            src={previewHeroMobile}
                            alt={`Pratinjau Mobile ${
                              isHolidayThemeInPreview && previewHolidaySpec
                                ? previewHolidaySpec.label
                                : previewPreset.name
                            }`}
                            className={`absolute inset-0 ${previewHeroMobileClass}`}
                          />
                          <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-glass-surface/30 via-transparent to-glass-surface/80" />
                          {isHolidayThemeInPreview && (
                            <>
                              <HolidayBackdropLayer themeId={holPreviewThemeId} contained />
                              <HolidayAnimationOverlay
                                previewThemeId={holPreviewThemeId}
                                previewIntensity={holIntensity}
                                contained
                              />
                            </>
                          )}
                          <div className="liquid-glass-nav relative z-10 m-2.5 px-2.5 py-1.5 rounded-full flex items-center justify-between text-on-glass-surface text-[10px]">
                            <span className="font-display italic text-champagne-cream">Atelier</span>
                            <span className="opacity-85">Cari produk...</span>
                            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                              shopping_bag
                            </span>
                          </div>

                          <div className="liquid-glass-nav relative z-10 mx-2.5 p-2 rounded-lg max-w-[136px] flex flex-col items-center gap-1">
                            <img
                              src={balqisAnimePortraitImg}
                              alt="Balqis"
                              className="w-14 h-[74px] rounded-lg object-cover object-top border border-champagne-cream shadow-md"
                            />
                            <p className="font-display italic text-[11px] leading-tight text-champagne-cream">
                              Balqis
                            </p>
                            <span className="liquid-glass-btn-accent btn-shimmer inline-block px-2.5 py-0.5 rounded-full text-[9px] font-semibold">
                              <span>My Diary ›</span>
                            </span>
                          </div>

                          <div className="relative z-10 m-2.5 flex flex-col gap-1.5">
                            <div className="grid grid-cols-2 gap-1.5">
                              <div className="liquid-glass-btn rounded-lg p-1 text-on-glass-surface flex items-center gap-1.5">
                                <AtelierImage
                                  src={previewCakeImg}
                                  alt={previewCakeTitle}
                                  className="w-6 h-6 rounded-sm object-cover shrink-0 border border-champagne-cream/60"
                                />
                                <span className="text-[8px] font-medium truncate">
                                  {previewCakeTitle}
                                </span>
                              </div>
                              <div className="liquid-glass-btn rounded-lg p-1 text-on-glass-surface flex items-center gap-1.5">
                                <AtelierImage
                                  src={previewPonyImg}
                                  alt={previewPonyTitle}
                                  className="w-6 h-6 rounded-sm object-cover shrink-0 border border-champagne-cream/60"
                                />
                                <span className="text-[8px] font-medium truncate">
                                  {previewPonyTitle}
                                </span>
                              </div>
                            </div>

                            <div className="liquid-glass-nav rounded-lg px-2 py-1.5 text-on-glass-surface text-[10px] flex items-center justify-between">
                              <span>Hot Categories</span>
                              <span className="text-champagne-cream">Lihat ›</span>
                            </div>
                            <div className="liquid-glass-nav rounded-full px-3 py-1.5 flex items-center justify-around text-on-glass-surface text-[9px]">
                              <span className="liquid-glass-btn-accent px-2 py-0.5 rounded-full font-semibold">
                                Home
                              </span>
                              <span>Shop</span>
                              <span>Preloved</span>
                              <span>Hiburan</span>
                            </div>
                          </div>
                        </>
                      ) : (
                        /* Mobile Catalog / Liquid Glass Card Preview */
                        <div className="relative overflow-hidden w-full h-full bg-light-surface text-light-on-surface p-2.5 flex flex-col gap-2">
                          {isHolidayThemeInPreview && (
                            <>
                              <HolidayBackdropLayer themeId={holPreviewThemeId} contained />
                              <HolidayAnimationOverlay
                                previewThemeId={holPreviewThemeId}
                                previewIntensity={holIntensity}
                                contained
                              />
                            </>
                          )}
                          <div className="relative z-10 flex items-center justify-between px-1 pt-0.5">
                            <span className="font-headline text-xs font-semibold text-light-on-surface">
                              Shop &amp; Preloved
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-light-primary text-light-on-primary text-[9px] font-semibold">
                              Ready
                            </span>
                          </div>
                          <div className="relative z-10 flex-1 rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/70 overflow-hidden shadow-sm flex flex-col">
                            <div className="relative flex-1 overflow-hidden bg-light-surface-container-low">
                              <AtelierImage
                                src={previewSampleProduct?.img || previewHeroMobile}
                                alt={previewSampleProduct?.name || previewPreset.name}
                                className="w-full h-full object-cover"
                              />
                              <div className="liquid-glass-card absolute bottom-2 inset-x-2 rounded-xl p-2.5 flex flex-col gap-1.5">
                                <div className="relative z-10 flex items-start justify-between gap-1.5">
                                  <p className="font-headline text-xs font-bold text-light-on-surface leading-tight line-clamp-2">
                                    {previewSampleProduct?.name || 'Kebaya Silk Couture'}
                                  </p>
                                  <p className="font-headline text-xs font-bold text-light-primary tabular-nums shrink-0">
                                    {formatRp(previewSampleProduct?.price || 890000)}
                                  </p>
                                </div>
                                <div className="relative z-10 flex items-center justify-between pt-1 border-t border-light-on-surface/15 text-[9px] text-light-on-surface">
                                  <span className="font-semibold">
                                    Stok: {previewSampleProduct?.stock ?? 5}
                                  </span>
                                  <span className="font-mono bg-light-surface-container-lowest/65 px-1.5 py-0.5 rounded-full border border-light-surface-container-lowest/80">
                                    {previewSampleProduct?.sku || 'BNA-001'}
                                  </span>
                                </div>
                                <div className="relative z-10 flex justify-center">
                                  <span className="btn-shimmer px-4 py-1 rounded-full bg-light-primary text-light-on-primary text-[10px] font-semibold inline-flex items-center gap-1">
                                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                      shopping_cart
                                    </span>
                                    <span>Beli</span>
                                  </span>
                                </div>
                              </div>
                            </div>
                            <div className="p-2">
                              <span className="block w-full py-1.5 rounded-full border border-light-outline-variant text-light-on-surface text-[10px] font-semibold text-center bg-light-surface-container-low">
                                Detail Produk
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex items-center gap-1 shrink-0" title="Palet warna tema pratinjau">
                    {[bgHex, primaryHex, glassHex, accentHex].map((hex, idx) => (
                      <span
                        key={`${hex}-${idx}`}
                        style={{ backgroundColor: hex }}
                        className="w-4 h-4 rounded-full border border-light-outline-variant"
                      />
                    ))}
                  </div>
                  <p className="font-body text-label-sm text-light-on-surface truncate">
                    {isHolidayThemeInPreview && previewHolidaySpec ? (
                      <>
                        <strong>{previewHolidaySpec.webappThemeName}</strong>
                        <span className="text-light-primary font-medium">
                          {' '}
                          · Tema Libur: {previewHolidaySpec.label}
                        </span>
                      </>
                    ) : (
                      <>
                        <strong>{previewPreset.name}</strong>
                        <span className="text-light-on-surface-variant"> · Tema Dasar</span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      themePreviewSource === 'holiday'
                        ? applyPreviewedHolidayTheme()
                        : updateThemeId(previewPreset.id)
                    }
                    disabled={isPreviewActive}
                    className={`px-4 py-1.5 rounded-full font-body text-label-sm transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                      isPreviewActive
                        ? 'bg-champagne-cream text-on-champagne-cream cursor-default'
                        : 'btn-shimmer bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      {isPreviewActive ? 'check_circle' : 'palette'}
                    </span>
                    <span>
                      {isPreviewActive
                        ? 'Sudah Aktif di Webapp'
                        : themePreviewSource === 'holiday'
                          ? 'Terapkan Tema Libur Pratinjau'
                          : 'Terapkan Tema Pratinjau'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-5">
              {(Object.keys(WEBAPP_THEMES) as WebappThemeId[]).map((key) => {
                const preset = WEBAPP_THEMES[key];
                const isSelected = themeId === preset.id && !isHolidayOverridingLive;
                const isOverriddenByHoliday = themeId === preset.id && isHolidayOverridingLive;
                const isPreviewingCard =
                  themePreviewSource === 'base' && themePreviewId === preset.id;
                return (
                  <article
                    key={preset.id}
                    className={`rounded-lg border overflow-hidden flex flex-col justify-between transition-all ${
                      isSelected
                        ? 'bg-light-surface-container-low border-light-primary shadow-md'
                        : isPreviewingCard
                          ? 'bg-light-surface-container-lowest border-light-primary/80 shadow-sm'
                          : 'bg-light-surface-container-lowest border-light-outline-variant/80 hover:border-light-primary/60'
                    }`}
                  >
                    <div>
                      {/* Preview Desktop & Portrait Inset */}
                      <div className="relative aspect-[16/9] w-full overflow-hidden bg-glass-surface">
                        <AtelierImage
                          src={preset.heroDesktop}
                          alt={`Pratinjau ${preset.name}`}
                          className={preset.heroDesktopObjClass}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

                        {/* Mini Mobile Portrait Preview Inset */}
                        <div className="absolute right-3 bottom-3 w-12 h-20 rounded-md overflow-hidden border-2 border-white/85 shadow-lg bg-black/40">
                          <AtelierImage
                            src={preset.heroMobile}
                            alt={`Tampilan Mobile ${preset.name}`}
                            className={preset.heroMobileObjClass}
                          />
                        </div>

                        <div className="absolute left-3.5 bottom-3 right-18 text-white">
                          <p className="font-body text-[11px] text-white/80">
                            {preset.badge} · {preset.subtitle}
                          </p>
                          <h3 className="font-headline text-title-md text-white leading-snug">
                            {preset.name}
                          </h3>
                        </div>
                      </div>

                      <div className="p-4 flex flex-col gap-3">
                        <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
                          {preset.description}
                        </p>

                        {/* Swatches */}
                        <div className="flex items-center justify-between gap-3 pt-1">
                          <span className="font-body text-label-sm text-light-on-surface-variant">
                            Palet Warna Tema
                          </span>
                          <div className="flex items-center gap-1.5" aria-label={`Palet warna ${preset.name}`}>
                            {preset.swatches.map((hex, idx) => (
                              <span
                                key={`${hex}-${idx}`}
                                title={hex}
                                style={{ backgroundColor: hex }}
                                className="w-5 h-5 rounded-full border border-light-outline-variant shadow-xs"
                              />
                            ))}
                          </div>
                        </div>

                        {/* Matched Cake & Little Pony */}
                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-light-outline-variant/40">
                          <div className="flex items-center gap-2 p-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant/50 min-w-0">
                            <AtelierImage
                              src={preset.cakeImg}
                              alt={preset.cakeTitle}
                              className="w-9 h-9 rounded-md object-cover shrink-0 border border-light-outline-variant/70"
                            />
                            <div className="min-w-0">
                              <span className="font-body text-[10px] text-light-primary font-semibold block">
                                Cake
                              </span>
                              <span className="font-body text-[11px] text-light-on-surface truncate block">
                                {preset.cakeTitle}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 p-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant/50 min-w-0">
                            <AtelierImage
                              src={preset.ponyImg}
                              alt={preset.ponyTitle}
                              className="w-9 h-9 rounded-md object-cover shrink-0 border border-light-outline-variant/70"
                            />
                            <div className="min-w-0">
                              <span className="font-body text-[10px] text-light-primary font-semibold block">
                                Little Pony
                              </span>
                              <span className="font-body text-[11px] text-light-on-surface truncate block">
                                {preset.ponyTitle}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="px-4 pb-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setThemePreviewId(preset.id);
                          setThemePreviewSource('base');
                          scrollToThemePreview();
                        }}
                        className={`px-3.5 py-2.5 rounded-full border font-body text-label-sm transition-colors whitespace-nowrap shrink-0 ${
                          isPreviewingCard
                            ? 'bg-light-primary-container text-light-on-primary-container border-light-primary'
                            : 'bg-light-surface-container-high border-light-outline-variant text-light-on-surface hover:border-light-primary'
                        }`}
                      >
                        Pratinjau
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setThemePreviewId(preset.id);
                          setThemePreviewSource('base');
                          updateThemeId(preset.id);
                        }}
                        disabled={isSelected}
                        className={`flex-1 py-2.5 px-4 rounded-full font-body text-label-lg transition-colors inline-flex items-center justify-center gap-1.5 ${
                          isSelected
                            ? 'bg-champagne-cream text-on-champagne-cream cursor-default'
                            : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                          {isSelected ? 'check_circle' : 'palette'}
                        </span>
                        <span>
                          {isSelected
                            ? 'Tema Sedang Aktif'
                            : isOverriddenByHoliday
                              ? 'Tampilkan Tema Ini'
                              : 'Terapkan Tema Ini'}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Pengaturan Tema Webapp, Background & Animasi Hari Libur Nasional Indonesia */}
            {(() => {
              const todayKey = getWibTodayKey();
              const autoToday = resolveActiveHolidayCelebration({
                settings: {
                  enabled: true,
                  mode: 'auto',
                  manualThemeId: holManualThemeId,
                  includeObservances: holIncludeObservances,
                  showGreetingBanner: holShowGreeting,
                  syncBackground: holSyncBackground,
                  syncWebappTheme: holSyncWebappTheme,
                  intensity: holIntensity,
                },
                calendarEvents,
                dateKey: todayKey,
              });
              const simDateMatch = resolveActiveHolidayCelebration({
                settings: {
                  enabled: true,
                  mode: 'auto',
                  manualThemeId: holManualThemeId,
                  includeObservances: holIncludeObservances,
                  showGreetingBanner: holShowGreeting,
                  syncBackground: holSyncBackground,
                  syncWebappTheme: holSyncWebappTheme,
                  intensity: holIntensity,
                },
                calendarEvents,
                dateKey: holSimDateKey,
              });
              const nextHolidayMatch = findNextIndonesianHoliday(todayKey, holIncludeObservances);
              const selectedPreviewSpec =
                HOLIDAY_ANIMATION_THEMES[holPreviewThemeId] || HOLIDAY_ANIMATION_THEMES.natal;

              const handleSaveHolidayAnim = (e: React.FormEvent) => {
                e.preventDefault();
                updateHolidayAnimationSettings({
                  enabled: holEnabled,
                  mode: holMode,
                  manualThemeId: holManualThemeId,
                  includeObservances: holIncludeObservances,
                  showGreetingBanner: holShowGreeting,
                  syncBackground: holSyncBackground,
                  syncWebappTheme: holSyncWebappTheme,
                  intensity: holIntensity,
                });
                setHolSaved(true);
                window.setTimeout(() => setHolSaved(false), 2600);
              };

              const handleApplySelectedHolidayNow = () => {
                applyPreviewedHolidayTheme();
              };

              const handleSwitchToAutoCalendar = () => {
                setHolEnabled(true);
                setHolMode('auto');
                setHolSyncWebappTheme(true);
                setHolSyncBackground(true);
                updateHolidayAnimationSettings({
                  enabled: true,
                  mode: 'auto',
                  manualThemeId: holManualThemeId,
                  includeObservances: holIncludeObservances,
                  showGreetingBanner: holShowGreeting,
                  syncBackground: true,
                  syncWebappTheme: true,
                  intensity: holIntensity,
                });
                setHolSaved(true);
                window.setTimeout(() => setHolSaved(false), 2600);
              };

              const simHolidayChips = [
                { label: 'Natal', dateKey: '2026-12-25' },
                { label: 'Lebaran', dateKey: '2026-03-21' },
                { label: 'Nyepi', dateKey: '2026-03-19' },
                { label: 'Waisak', dateKey: '2026-05-31' },
                { label: 'Tahun Baru Cina', dateKey: '2026-02-17' },
                { label: 'Kemerdekaan RI', dateKey: '2026-08-17' },
              ];

              return (
                <form
                  onSubmit={handleSaveHolidayAnim}
                  className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/80 p-4 md:p-5 flex flex-col gap-4 shadow-sm"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="material-symbols-outlined text-[20px] text-light-primary shrink-0"
                          aria-hidden="true"
                        >
                          celebration
                        </span>
                        <h2 className="font-body text-title-md text-light-on-surface">
                          Tema Webapp, Background &amp; Animasi Hari Libur Nasional Indonesia
                        </h2>
                      </div>
                      <p className="font-body text-label-sm text-light-on-surface-variant">
                        Mengubah seluruh palet tema webapp, background atmosfer, dan animasi perayaan secara otomatis mengikuti tanggal kalender Indonesia (Natal, Lebaran, Nyepi, Waisak, Tahun Baru Cina, Kemerdekaan RI, dll.) atau dipilih langsung oleh admin.
                      </p>
                      <p className="font-body text-xs text-light-on-surface-variant pt-0.5 tabular-nums">
                        <span className="font-semibold text-light-on-surface">
                          Kalender Hari Ini ({formatIndonesianDateLabel(todayKey)}):
                        </span>{' '}
                        {autoToday ? (
                          <span className="text-light-primary font-semibold">
                            {autoToday.holidayName} · Tema {autoToday.theme.webappThemeName}
                          </span>
                        ) : nextHolidayMatch ? (
                          <span>
                            Bukan tanggal merah · Berikutnya:{' '}
                            <strong className="text-light-on-surface">
                              {nextHolidayMatch.holiday.name}
                            </strong>{' '}
                            ({formatShortIndonesianDate(nextHolidayMatch.holiday.date)})
                          </span>
                        ) : (
                          <span>Mengikuti kalender hari libur nasional Indonesia</span>
                        )}
                      </p>
                    </div>

                    <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 cursor-pointer shrink-0 min-h-[42px]">
                      <input
                        type="checkbox"
                        checked={holEnabled}
                        onChange={(e) => setHolEnabled(e.target.checked)}
                        className="w-4 h-4 accent-light-primary rounded"
                      />
                      <span className="font-body text-label-sm font-semibold text-light-on-surface whitespace-nowrap">
                        {holEnabled ? 'Tema Libur Aktif' : 'Tema Libur Nonaktif'}
                      </span>
                    </label>
                  </div>

                  {/* Mode & Intensitas */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-light-outline-variant/40">
                    <div className="flex flex-col gap-1.5">
                      <span className="font-body text-label-sm font-semibold text-light-on-surface-variant">
                        Mode Aktivasi Tema Hari Libur
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 rounded-2xl sm:rounded-full bg-light-surface-container-high border border-light-outline-variant/60">
                        {[
                          { id: 'auto' as const, label: 'Otomatis Kalender RI' },
                          { id: 'manual' as const, label: 'Dipilih Admin' },
                          { id: 'off' as const, label: 'Nonaktif' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setHolMode(opt.id)}
                            className={`min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-full font-body text-xs sm:text-label-sm font-semibold whitespace-nowrap transition-colors ${
                              holMode === opt.id
                                ? 'bg-light-primary text-light-on-primary shadow-sm'
                                : 'text-light-on-surface-variant hover:text-light-on-surface'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="font-body text-label-sm font-semibold text-light-on-surface-variant">
                        Intensitas Gerakan &amp; Partikel
                      </span>
                      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-light-surface-container-high border border-light-outline-variant/60">
                        {[
                          { id: 'halus' as const, label: 'Halus & Elegan' },
                          { id: 'meriah' as const, label: 'Meriah Perayaan' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setHolIntensity(opt.id)}
                            className={`min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-full font-body text-xs sm:text-label-sm font-semibold whitespace-nowrap transition-colors ${
                              holIntensity === opt.id
                                ? 'bg-light-primary text-light-on-primary shadow-sm'
                                : 'text-light-on-surface-variant hover:text-light-on-surface'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Simulasi Tanggal Kalender Hari Libur Indonesia */}
                  <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                          calendar_month
                        </span>
                        <span className="font-body text-label-sm font-semibold text-light-on-surface">
                          Uji Tanggal Kalender Indonesia (Otomatis Berubah Sesuai Tanggal)
                        </span>
                      </div>
                      <input
                        type="date"
                        value={holSimDateKey}
                        onChange={(e) => {
                          const nextDate = e.target.value;
                          if (!nextDate) return;
                          setHolSimDateKey(nextDate);
                          const match = resolveActiveHolidayCelebration({
                            settings: {
                              enabled: true,
                              mode: 'auto',
                              manualThemeId: holManualThemeId,
                              includeObservances: holIncludeObservances,
                              showGreetingBanner: holShowGreeting,
                              syncBackground: holSyncBackground,
                              syncWebappTheme: holSyncWebappTheme,
                              intensity: holIntensity,
                            },
                            calendarEvents,
                            dateKey: nextDate,
                          });
                          if (match) {
                            setHolPreviewThemeId(match.themeId);
                            setThemePreviewSource('holiday');
                          }
                        }}
                        aria-label="Simulasi tanggal kalender hari libur Indonesia"
                        className="px-3 py-1.5 rounded-lg bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-mono text-xs self-start sm:self-auto"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {simHolidayChips.map((chip) => {
                        const isSelectedChip = holSimDateKey === chip.dateKey;
                        return (
                          <button
                            key={chip.dateKey}
                            type="button"
                            onClick={() => {
                              setHolSimDateKey(chip.dateKey);
                              const match = resolveActiveHolidayCelebration({
                                settings: {
                                  enabled: true,
                                  mode: 'auto',
                                  manualThemeId: holManualThemeId,
                                  includeObservances: holIncludeObservances,
                                  showGreetingBanner: holShowGreeting,
                                  syncBackground: holSyncBackground,
                                  syncWebappTheme: holSyncWebappTheme,
                                  intensity: holIntensity,
                                },
                                calendarEvents,
                                dateKey: chip.dateKey,
                              });
                              if (match) {
                                setHolPreviewThemeId(match.themeId);
                                setThemePreviewSource('holiday');
                              }
                            }}
                            className={`px-2.5 py-1 rounded-full font-body text-[11px] font-medium border transition-colors whitespace-nowrap ${
                              isSelectedChip
                                ? 'bg-light-primary text-light-on-primary border-light-primary'
                                : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant/70 hover:border-light-primary'
                            }`}
                          >
                            {chip.label} ({formatShortIndonesianDate(chip.dateKey)})
                          </button>
                        );
                      })}
                    </div>
                    <p className="font-body text-xs text-light-on-surface-variant">
                      Hasil kalender pada <strong className="text-light-on-surface">{formatIndonesianDateLabel(holSimDateKey)}</strong>:{' '}
                      {simDateMatch ? (
                        <span className="text-light-primary font-semibold">
                          {simDateMatch.holidayName} ({simDateMatch.kindLabel}) → Palet Webapp {simDateMatch.theme.webappThemeName}
                        </span>
                      ) : (
                        <span>Hari biasa · Webapp menggunakan tema Fashion &amp; Style ({activeTheme.name})</span>
                      )}
                    </p>
                  </div>

                  {/* Pilihan Tema & Live Preview Stage */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                    <div className="lg:col-span-7 flex flex-col gap-2">
                      <span className="font-body text-label-sm font-semibold text-light-on-surface-variant">
                        Pilih Tema Libur Nasional Indonesia untuk Pratinjau atau Dipilih Admin (12 Tema)
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {HOLIDAY_ANIMATION_THEME_IDS.map((id) => {
                          const spec = HOLIDAY_ANIMATION_THEMES[id];
                          const isPreviewing = holPreviewThemeId === id;
                          const isManualTarget = holManualThemeId === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => {
                                setHolPreviewThemeId(id);
                                setHolManualThemeId(id);
                                setThemePreviewSource('holiday');
                              }}
                              className={`text-left rounded-xl p-2.5 border transition-colors flex items-center gap-2.5 min-h-[68px] ${
                                isPreviewing || (holMode === 'manual' && isManualTarget)
                                  ? 'bg-light-surface-container-lowest border-light-primary shadow-sm'
                                  : 'bg-light-surface-container-lowest/70 border-light-outline-variant/70 hover:border-light-primary/60'
                              }`}
                            >
                              <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-light-outline-variant/60 bg-glass-surface">
                                <AtelierImage
                                  src={spec.heroMobile}
                                  alt={`Lookbook ${spec.label}`}
                                  className={spec.heroMobileObjClass}
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="font-body text-label-sm font-semibold text-light-on-surface truncate">
                                  {spec.label}
                                </p>
                                <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                                  {spec.fashionStyleName}
                                </p>
                                <div className="flex items-center justify-between gap-2 mt-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <div className="flex items-center -space-x-1 shrink-0">
                                      <AtelierImage
                                        src={spec.cakeImg}
                                        alt={spec.cakeTitle}
                                        className="w-5 h-5 rounded-full object-cover border border-white shadow-xs"
                                      />
                                      <AtelierImage
                                        src={spec.ponyImg}
                                        alt={spec.ponyTitle}
                                        className="w-5 h-5 rounded-full object-cover border border-white shadow-xs"
                                      />
                                    </div>
                                    <span className="font-body text-[10px] text-light-on-surface-variant/80 truncate">
                                      {spec.webappThemeName}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                                    {spec.webappSwatches.map((hex, idx) => (
                                      <span
                                        key={`${hex}-${idx}`}
                                        style={{ backgroundColor: hex }}
                                        className="w-3 h-3 rounded-full border border-light-outline-variant"
                                      />
                                    ))}
                                  </div>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Live Contained Preview Box */}
                    <div className="lg:col-span-5 flex flex-col gap-2">
                      <span className="font-body text-label-sm font-semibold text-light-on-surface-variant">
                        Pratinjau Visual Wanita, Fashion Style, Background &amp; Animasi
                      </span>
                      <div
                        data-atelier-theme={previewPreset.id}
                        data-holiday-webapp-theme={holPreviewThemeId}
                        className="atelier-theme-scope relative flex-1 min-h-[310px] rounded-xl overflow-hidden border border-light-outline-variant/80 shadow-inner flex flex-col justify-end p-4 bg-glass-surface"
                      >
                        <AtelierImage
                          src={selectedPreviewSpec.heroDesktop}
                          alt={`Visual Fashion ${selectedPreviewSpec.label}`}
                          className={`absolute inset-0 ${selectedPreviewSpec.heroDesktopObjClass}`}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/15 pointer-events-none" />
                        {holSyncBackground && (
                          <HolidayBackdropLayer themeId={holPreviewThemeId} contained />
                        )}
                        <HolidayAnimationOverlay
                          previewThemeId={holPreviewThemeId}
                          previewIntensity={holIntensity}
                          contained
                        />
                        <div className="liquid-glass-nav relative z-10 rounded-xl p-3 text-on-glass-surface flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-[11px] text-champagne-cream min-w-0">
                              <span className="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">
                                {selectedPreviewSpec.bannerIcon}
                              </span>
                              <span className="font-semibold truncate">{selectedPreviewSpec.fashionStyleName}</span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {selectedPreviewSpec.webappSwatches.map((hex, idx) => (
                                <span
                                  key={`${hex}-${idx}`}
                                  style={{ backgroundColor: hex }}
                                  className="w-3.5 h-3.5 rounded-full border border-white/70"
                                />
                              ))}
                            </div>
                          </div>
                          <div>
                            <p className="font-headline text-title-md text-white leading-snug">
                              {selectedPreviewSpec.defaultGreeting}
                            </p>
                            <p className="font-body text-[11px] text-white/85 mt-0.5 leading-snug">
                              {selectedPreviewSpec.fashionStyleSummary}
                            </p>
                            <p className="font-body text-[10px] text-white/70 mt-1">
                              {selectedPreviewSpec.motifLabel} · {selectedPreviewSpec.exampleHolidays}
                            </p>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 border-t border-white/15">
                            <div className="flex items-center gap-2 p-1.5 rounded-lg bg-white/10 border border-white/15 min-w-0">
                              <AtelierImage
                                src={selectedPreviewSpec.cakeImg}
                                alt={selectedPreviewSpec.cakeTitle}
                                className="w-9 h-9 rounded-md object-cover shrink-0 border border-white/40"
                              />
                              <div className="min-w-0">
                                <p className="font-body text-[9px] uppercase tracking-wider text-white/75">
                                  Cake Tema
                                </p>
                                <p className="font-body text-[11px] font-semibold text-white truncate">
                                  {selectedPreviewSpec.cakeTitle}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 p-1.5 rounded-lg bg-white/10 border border-white/15 min-w-0">
                              <AtelierImage
                                src={selectedPreviewSpec.ponyImg}
                                alt={selectedPreviewSpec.ponyTitle}
                                className="w-9 h-9 rounded-md object-cover shrink-0 border border-white/40"
                              />
                              <div className="min-w-0">
                                <p className="font-body text-[9px] uppercase tracking-wider text-white/75">
                                  Little Pony
                                </p>
                                <p className="font-body text-[11px] font-semibold text-white truncate">
                                  {selectedPreviewSpec.ponyTitle}
                                </p>
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={handleApplySelectedHolidayNow}
                              className="liquid-glass-btn-accent btn-shimmer px-3 py-1.5 rounded-full font-body text-[11px] font-semibold whitespace-nowrap inline-flex items-center gap-1"
                            >
                              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                palette
                              </span>
                              <span>Terapkan Tema Libur Ini</span>
                            </button>
                            {holMode === 'manual' && (
                              <button
                                type="button"
                                onClick={handleSwitchToAutoCalendar}
                                className="px-2.5 py-1.5 rounded-full font-body text-[11px] font-medium border border-white/35 text-white hover:bg-white/15 transition-colors whitespace-nowrap"
                              >
                                Kembali ke Otomatis Kalender RI
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Opsi Tambahan & Tombol Simpan */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-light-outline-variant/40">
                    <label className="flex items-center gap-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 px-3 py-2.5 cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={holSyncWebappTheme}
                        onChange={(e) => setHolSyncWebappTheme(e.target.checked)}
                        className="w-4 h-4 accent-light-primary rounded shrink-0"
                      />
                      <span className="font-body text-label-sm text-light-on-surface">
                        Ubah Visual Wanita, Fashion &amp; Style serta Palet Webapp Mengikuti Hari Libur Nasional Indonesia
                      </span>
                    </label>
                    <label className="flex items-center gap-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 px-3 py-2.5 cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={holSyncBackground}
                        onChange={(e) => setHolSyncBackground(e.target.checked)}
                        className="w-4 h-4 accent-light-primary rounded shrink-0"
                      />
                      <span className="font-body text-label-sm text-light-on-surface">
                        Sesuaikan Background &amp; Atmosfer Webapp dengan Hari Libur Nasional
                      </span>
                    </label>
                    <label className="flex items-center gap-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 px-3 py-2.5 cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={holIncludeObservances}
                        onChange={(e) => setHolIncludeObservances(e.target.checked)}
                        className="w-4 h-4 accent-light-primary rounded shrink-0"
                      />
                      <span className="font-body text-label-sm text-light-on-surface">
                        Sertakan Hari Peringatan Nasional (Kartini, Batik, Hari Ibu, dll.) &amp; Hari Besar Lainnya
                      </span>
                    </label>
                    <label className="flex items-center gap-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 px-3 py-2.5 cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={holShowGreeting}
                        onChange={(e) => setHolShowGreeting(e.target.checked)}
                        className="w-4 h-4 accent-light-primary rounded shrink-0"
                      />
                      <span className="font-body text-label-sm text-light-on-surface">
                        Tampilkan Kartu Ucapan Perayaan Elegan di Halaman Publik
                      </span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                    <button
                      type="submit"
                      className="min-h-[44px] px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        save
                      </span>
                      <span>Simpan Pengaturan Tema Hari Libur</span>
                    </button>
                    {holSaved && (
                      <span className="font-body text-label-sm font-semibold text-emerald-700">
                        Pengaturan tema webapp hari libur tersimpan!
                      </span>
                    )}
                  </div>
                </form>
              );
            })()}
          </section>
          );
        })()}

        {/* TAB 9: Pengaturan Profil & Ganti Password */}
        {activeTab === 'profile' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6 items-start">
            {/* Card 1: Identitas Akun / Profil Owner */}
            {isOwnerSession ? (
              <form
                onSubmit={handleSaveProfile}
                className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                      account_circle
                    </span>
                    <h2 className="font-body text-title-md text-light-on-surface">
                      Pengaturan Profil Owner
                    </h2>
                  </div>
                  {profileSaved && (
                    <span className="px-2.5 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm">
                      Tersimpan
                    </span>
                  )}
                </div>

                {/* Upload Foto Profil */}
                <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col sm:flex-row sm:items-center gap-3.5">
                  <div className="relative w-20 h-20 rounded-full overflow-hidden border-2 border-champagne-cream shadow-md shrink-0 bg-light-surface-container-low mx-auto sm:mx-0">
                    <AtelierImage
                      src={profileAvatar}
                      alt={profileName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col gap-1.5 text-center sm:text-left">
                    <p className="font-body text-label-lg text-light-on-surface">
                      Foto Profil Admin
                    </p>
                    <p className="font-body text-label-sm text-light-on-surface-variant truncate">
                      {profileAvatarName}
                    </p>
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
                      <label
                        htmlFor="admin-avatar-upload"
                        className="cursor-pointer inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container transition-colors"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          photo_camera
                        </span>
                        <span>Upload Foto Profil</span>
                      </label>
                      <input
                        id="admin-avatar-upload"
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            readAvatarFile(file, (url, name) => {
                              setProfileAvatar(url);
                              setProfileAvatarName(name);
                            });
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setProfileAvatar(INITIAL_ADMIN_PROFILE.avatarUrl);
                          setProfileAvatarName('Foto Default Bunawan');
                        }}
                        className="px-3 py-1.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm hover:text-light-on-surface"
                      >
                        Reset Foto
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="admin-prof-name" className="font-body text-label-sm text-light-on-surface-variant">
                    Nama Tampilan Admin
                  </label>
                  <input
                    id="admin-prof-name"
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="admin-prof-email" className="font-body text-label-sm text-light-on-surface-variant">
                    Email / Username Login
                  </label>
                  <input
                    id="admin-prof-email"
                    type="email"
                    value={profileEmail}
                    onChange={(e) => setProfileEmail(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="admin-prof-role" className="font-body text-label-sm text-light-on-surface-variant">
                    Jabatan / Peran
                  </label>
                  <input
                    id="admin-prof-role"
                    type="text"
                    value={profileRole}
                    onChange={(e) => setProfileRole(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="submit"
                    className="flex-1 py-2.5 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      save
                    </span>
                    <span>Simpan Profil Owner</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('team')}
                    className="px-4 py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm hover:opacity-90 inline-flex items-center justify-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      group_add
                    </span>
                    <span>Akun Marketing &amp; Tim</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                      badge
                    </span>
                    <h2 className="font-body text-title-md text-light-on-surface">
                      Profil &amp; Job Desk Saya
                    </h2>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
                    {sessionRoleLabel}
                  </span>
                </div>

                <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-1.5">
                  <p className="font-body text-label-sm text-light-on-surface-variant">Nama Akun</p>
                  <p className="font-body text-title-md text-light-on-surface">{sessionDisplayName}</p>
                  <p className="font-body text-label-sm text-light-on-surface-variant mt-1">Email / Username Login</p>
                  <p className="font-mono text-mono-sm text-light-primary">{sessionEmailLabel}</p>
                  {activeAdminSession?.jobDeskSummary && (
                    <>
                      <p className="font-body text-label-sm text-light-on-surface-variant mt-1">
                        Uraian Job Desk
                      </p>
                      <p className="font-body text-body-md text-light-on-surface">
                        {activeAdminSession.jobDeskSummary}
                      </p>
                    </>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <p className="font-body text-label-sm text-light-on-surface-variant">
                    Modul yang Diizinkan untuk Akun Ini:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(activeAdminSession?.allowedTabs || [])
                      .filter((t) => t !== 'profile' && t !== 'team')
                      .map((t) => {
                        const mod = ADMIN_PERMISSION_MODULES.find((m) => m.id === t);
                        return (
                          <span
                            key={t}
                            className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-label-sm"
                          >
                            {mod?.label || t}
                          </span>
                        );
                      })}
                  </div>
                </div>
              </div>
            )}

            {/* Card 2: Ganti Password Akun */}
            <form
              onSubmit={handleChangePassword}
              className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                    key
                  </span>
                  <h2 className="font-body text-title-md text-light-on-surface">
                    {isOwnerSession ? 'Ganti Password Owner' : 'Ganti Password Akun Saya'}
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
                  Keamanan Akun
                </span>
              </div>

              <p className="font-body text-label-sm text-light-on-surface-variant">
                Perbarui kata sandi akun Anda secara berkala (minimal 6 karakter). Setelah disimpan, Anda akan otomatis logout dan diarahkan ke halaman Login Admin.
              </p>

              <div className="flex flex-col gap-1">
                <label htmlFor="admin-cur-pass" className="font-body text-label-sm text-light-on-surface-variant">
                  Password Saat Ini
                </label>
                <div className="relative flex items-center">
                  <input
                    id="admin-cur-pass"
                    type={showCurPass ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={currentPass}
                    onChange={(e) => setCurrentPass(e.target.value)}
                    placeholder="Masukkan password saat ini"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant pl-3 pr-10 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurPass((v) => !v)}
                    aria-label="Toggle lihat password saat ini"
                    className="absolute right-2.5 text-light-on-surface-variant hover:text-light-primary"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {showCurPass ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="admin-new-pass" className="font-body text-label-sm text-light-on-surface-variant">
                  Password Baru
                </label>
                <div className="relative flex items-center">
                  <input
                    id="admin-new-pass"
                    type={showNewPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant pl-3 pr-10 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass((v) => !v)}
                    aria-label="Toggle lihat password baru"
                    className="absolute right-2.5 text-light-on-surface-variant hover:text-light-primary"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {showNewPass ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="admin-conf-pass" className="font-body text-label-sm text-light-on-surface-variant">
                  Konfirmasi Password Baru
                </label>
                <div className="relative flex items-center">
                  <input
                    id="admin-conf-pass"
                    type={showConfPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPass}
                    onChange={(e) => setConfirmPass(e.target.value)}
                    placeholder="Ulangi password baru"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant pl-3 pr-10 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfPass((v) => !v)}
                    aria-label="Toggle lihat konfirmasi password"
                    className="absolute right-2.5 text-light-on-surface-variant hover:text-light-primary"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {showConfPass ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              {passError && (
                <p className="rounded-md bg-light-error-container text-light-on-error-container px-3 py-2 font-body text-label-sm">
                  {passError}
                </p>
              )}

              {passSuccess && (
                <p className="rounded-md bg-champagne-cream text-on-champagne-cream px-3 py-2 font-body text-label-sm">
                  {passSuccess}
                </p>
              )}

              <button
                type="submit"
                disabled={savingPass}
                className="w-full py-2.5 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  save
                </span>
                <span>{savingPass ? 'Menyimpan...' : 'Simpan Password Baru'}</span>
              </button>
            </form>

            {/* Card 3: Pengaturan & Reset Data Demo + Notifikasi Publik (Owner-only) */}
            {isOwnerSession && (
              <div className="md:col-span-2 rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                      database
                    </span>
                    <h2 className="font-body text-title-md text-light-on-surface">
                      Pengaturan Data Demo &amp; Publik
                    </h2>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-body text-label-sm ${
                      demoDataEnabled
                        ? 'bg-champagne-cream text-on-champagne-cream'
                        : 'bg-light-primary text-light-on-primary'
                    }`}
                  >
                    {demoDataEnabled ? 'Data Demo Aktif' : 'Mode Produksi · Demo Nonaktif'}
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                  {/* Toggle Aktif / Nonaktif Data Demo */}
                  <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 flex flex-col justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-body text-label-lg text-light-on-surface">
                          Status Data Demo
                        </p>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={demoDataEnabled}
                          aria-label="Toggle aktifkan atau nonaktifkan data demo"
                          onClick={() => {
                            setConfirmResetDemo(false);
                            setDemoDataEnabled(!demoDataEnabled);
                          }}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            demoDataEnabled ? 'bg-light-primary' : 'bg-light-outline-variant'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              demoDataEnabled ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                      <p className="font-body text-label-sm text-light-on-surface-variant leading-relaxed">
                        Nonaktifkan data demo saat toko siap live agar item contoh terhapus tanpa menghilangkan data asli/kustom yang sudah Anda input.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmResetDemo(false);
                        setDemoDataEnabled(!demoDataEnabled);
                      }}
                      className={`w-full py-2 rounded-full font-body text-label-sm transition-colors ${
                        demoDataEnabled
                          ? 'bg-light-surface-container-high text-light-on-surface hover:bg-light-outline-variant/40'
                          : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                      }`}
                    >
                      {demoDataEnabled ? 'Nonaktifkan Data Demo' : 'Aktifkan Data Demo'}
                    </button>
                  </div>

                  {/* Kosongkan Notifikasi Publik */}
                  <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 flex flex-col justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <p className="font-body text-label-lg text-light-on-surface">
                        Notifikasi Publik ({publicNotifications.length})
                      </p>
                      <p className="font-body text-label-sm text-light-on-surface-variant leading-relaxed">
                        Hapus seluruh riwayat pengumuman &amp; lonceng notifikasi pada halaman pengunjung publik.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={publicNotifications.length === 0}
                      onClick={clearPublicNotifications}
                      className="w-full py-2 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-label-sm hover:bg-light-outline-variant/40 disabled:opacity-45 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        notifications_off
                      </span>
                      <span>Kosongkan Notifikasi Publik</span>
                    </button>
                  </div>

                  {/* Reset Data Demo */}
                  <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 flex flex-col justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <p className="font-body text-label-lg text-light-on-surface">
                        Reset Data Demo
                      </p>
                      <p className="font-body text-label-sm text-light-on-surface-variant leading-relaxed">
                        Pulihkan katalog, trip jastip, video, dan pesanan contoh ke setelan awal tanpa mengubah akun &amp; API Anda.
                      </p>
                    </div>
                    {!confirmResetDemo ? (
                      <button
                        type="button"
                        onClick={() => setConfirmResetDemo(true)}
                        className="w-full py-2 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          restart_alt
                        </span>
                        <span>Reset Data Demo</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            resetDemoData();
                            setConfirmResetDemo(false);
                          }}
                          className="flex-1 py-2 rounded-full bg-light-error text-white font-body text-label-sm hover:opacity-90 transition-opacity"
                        >
                          Ya, Reset Sekarang
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetDemo(false)}
                          className="px-3.5 py-2 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm hover:text-light-on-surface"
                        >
                          Batal
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
        </main>
      </div>

      {/* Modal Pratinjau QRIS Toko */}
      {qrisPreviewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau QRIS Toko Bunawan Atelier"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white text-neutral-900 shadow-2xl border border-neutral-200 overflow-hidden flex flex-col">
            <div className="px-4 py-3 bg-glass-surface text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-body text-[11px] opacity-85">Pratinjau QRIS Toko</p>
                <h3 className="font-headline text-title-md truncate">
                  {rekHolder || 'Bunawan Atelier'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQrisPreviewOpen(false)}
                aria-label="Tutup pratinjau QRIS"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <div className="p-5 flex flex-col items-center gap-3 bg-neutral-50">
              <div className="w-full max-w-[260px] rounded-xl bg-white border border-neutral-200 p-3 shadow-sm">
                <img
                  src={
                    qrisImageUrl ||
                    generateFallbackQrisDataUrl({
                      rekHolder: rekHolder || 'Bunawan Atelier',
                      qrisFilename: qrisFilename || 'qris_bunawan_2026.png',
                    })
                  }
                  alt="Pratinjau Besar QRIS Toko"
                  className="w-full h-auto object-contain"
                />
              </div>
              <p className="font-mono text-xs text-neutral-600 text-center">
                {qrisFilename || 'qris_bunawan_2026.png'}
              </p>
              <button
                type="button"
                onClick={() => setQrisPreviewOpen(false)}
                className="w-full py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg"
              >
                Tutup Pratinjau
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
