export type ScreenId =
  | 'home'
  | 'etalase'
  | 'detail'
  | 'preloved'
  | 'cart'
  | 'checkout'
  | 'pemesan'
  | 'booking'
  | 'jastip'
  | 'mytrip'
  | 'komentar'
  | 'hiburan'
  | '3d-showroom'
  | 'ai-assistant'
  | 'download-apk'
  | 'my-diary'
  | 'kalender'
  | 'post-trip'
  | 'map-nav'
  | 'live-streaming'
  | 'login-admin'
  | 'admin'
  | 'kasir'
  | 'mitra-register'
  | 'mitra-panel';

export interface ScreenParams {
  cat?: string;
  sub?: string;
  productId?: number;
  tripKey?: string;
  postId?: string;
  query?: string;
  hiburanMode?: 'movies' | 'tv' | 'games' | 'songs';
  movieId?: number;
  gameId?: 'onet' | 'tetris' | 'mario' | 'pow' | 'mahjong' | 'othello';
  tvChannelId?: number;
  tvCategory?: string;
  autoPlay?: boolean;
  showcaseKey?: string;
  aiMode?: 'text' | 'live';
  autoStartLive?: boolean;
  navAutoStart?: boolean;
  destLat?: number;
  destLng?: number;
  destName?: string;
  adminTab?: AdminTab;
  agendaTab?: 'public' | 'personal';
  autoAction?: string;
}

export type CategoryId =
  | 'aksesori-kepala'
  | 'pakaian'
  | 'tas'
  | 'sepatu'
  | 'kecantikan'
  | 'food-cake'
  | 'jastip-pony';

export type ProductAvailability = 'ready' | 'preorder';

export interface Branch {
  id: string;
  code: string;
  name: string;
  address: string;
  city: string;
  phone: string;
  managerName: string;
  openingHours: string;
  isMain?: boolean;
  active: boolean;
  notes?: string;
  lat?: number;
  lng?: number;
}

export type SongFormat = 'mp3' | 'm4a' | 'wav' | 'ogg' | 'aac' | 'flac' | 'webm' | 'stream';

export interface SongItem {
  id: number;
  title: string;
  artist: string;
  audioUrl: string;
  format?: SongFormat;
  coverUrl?: string;
  duration?: string;
  genre?: string;
  published: boolean;
  addedBy?: 'admin' | 'buna';
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  catId: CategoryId;
  catLabel: string;
  sub: string;
  price: number;
  stock: number;
  branchStocks?: Record<string, number>;
  availability: ProductAvailability;
  active: boolean;
  showcase: boolean;
  spotlight?: boolean;
  rating: string;
  reviews: number;
  desc: string;
  material?: string;
  dimensions?: string;
  careNote?: string;
  editionLabel?: string;
  postedAt?: number;
  variants: string[];
  img: string;
  images?: string[];
  photoScaleMode?: DiaryPhotoScaleMode;
}

export interface PrelovedItem {
  id: number;
  name: string;
  cat: 'Tas' | 'Pakaian' | 'Sepatu' | 'Aksesoris';
  cond: string;
  price: number;
  sold: boolean;
  showcase: boolean;
  img: string;
  photoScaleMode?: DiaryPhotoScaleMode;
}

export interface CartItem {
  id: string;
  productId?: number;
  name: string;
  variant: string;
  price: number;
  qty: number;
  img: string;
}

export type OrderStatus = 'Booking' | 'Lunas';

export interface OrderRecord {
  id: string;
  status: OrderStatus;
  orderType?: 'cart' | 'booking' | 'jastip';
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
  total: number;
  items: string[];
  createdAt: string;
  shippingCourierId?: string;
  shippingCourierName?: string;
  shippingService?: string;
  shippingFee?: number;
  shippingStatus?: OrderShippingStatus;
  trackingNumber?: string;
  shippedAt?: string;
  offlinePending?: boolean;
  offlineQueuedAt?: string;
}

export type OrderShippingStatus = 'menunggu' | 'dikemas' | 'dikirim' | 'selesai';

export type ShippingCourierCategory = 'ekspedisi' | 'instan' | 'cargo' | 'pickup';

export interface ShippingCourier {
  id: string;
  code: string;
  name: string;
  serviceName: string;
  category: ShippingCourierCategory;
  rate: number;
  estimatedDays: string;
  codSupported: boolean;
  insuranceAvailable: boolean;
  trackingUrlTemplate?: string;
  notes?: string;
  active: boolean;
  isDefault?: boolean;
}

export interface ShippingSettings {
  freeShippingEnabled: boolean;
  freeShippingMinSubtotal: number;
  defaultOriginBranchId?: string;
  senderName: string;
  senderPhone: string;
  pickupEnabled: boolean;
  defaultCourierId: string;
  handlingNote: string;
}

export interface TripStop {
  day: string;
  place: string;
  note: string;
}

export interface JastipTrip {
  id: number;
  key: string;
  country?: string;
  regionScope?: 'mancanegara' | 'domestik';
  city: string;
  dest: string;
  badge: string;
  spot: string;
  dates: string;
  closePo: string;
  eta: string;
  fee: number;
  open: boolean;
  showcase: boolean;
  x: number;
  y: number;
  lat: number;
  lng: number;
  storePlaceholder: string;
  stops: TripStop[];
}

export type MyTripDisplayMode = 'all' | 'mancanegara' | 'domestik';

export interface MyTripCountrySettings {
  displayMode?: MyTripDisplayMode;
  selectedCountries: string[];
  selectedDomesticCities?: string[];
  showCountryFilterOnPublicPage?: boolean;
}

export interface PublicTripPost {
  id: string;
  authorName: string;
  locationName: string;
  caption: string;
  photoUrl: string;
  lat: number;
  lng: number;
  accuracy?: number;
  coordSource: 'gps' | 'map';
  createdAt: string;
  timestamp: number;
}

export interface CustomMapDestination {
  id: string;
  name: string;
  subtitle: string;
  lat: number;
  lng: number;
  categoryLabel?: string;
  addedBy?: 'user' | 'balqis' | 'mitra';
  mitraId?: string;
  address?: string;
  createdAt?: string;
}

export interface MovieItem {
  id: number;
  title: string;
  genre: string;
  year: string;
  duration: string;
  totalTime: string;
  rating: string;
  featured: boolean;
  published: boolean;
  poster: string;
  streamUrl?: string;
  desc: string;
}

export type TvCategory =
  | 'Hiburan'
  | 'Berita'
  | 'Sains & Edukasi'
  | 'Musik'
  | 'Animasi'
  | 'Lifestyle';

export interface TvChannelItem {
  id: number;
  name: string;
  category: TvCategory;
  country: string;
  streamUrl: string;
  protocol: StreamProtocol;
  logo: string;
  live: boolean;
  published: boolean;
}

export interface CommentItem {
  id: string;
  user: string;
  time: string;
  text: string;
}

export interface HotCategoryConfig {
  id: CategoryId;
  shortLabel: string;
  adminLabel: string;
  active: boolean;
  img: string;
}

export interface PaymentSettings {
  bankName: string;
  rekNo: string;
  rekHolder: string;
  qrisFilename: string;
  qrisImageUrl?: string;
}

export type MapProviderPreset =
  | 'osm'
  | 'osm-hot'
  | 'carto-voyager'
  | 'carto-light'
  | 'carto-dark'
  | 'opentopo'
  | 'cyclosm'
  | 'esri-street'
  | 'esri-sat'
  | 'maptiler'
  | 'stadia'
  | 'thunderforest'
  | 'mapbox'
  | 'custom';

export interface MapApiSettings {
  provider: MapProviderPreset;
  tileUrl: string;
  apiKey: string;
  attribution: string;
  defaultZoom: number;
  showZoomControl: boolean;
  allowLayerSwitch: boolean;
}

export interface WebSocketSettings {
  enabled: boolean;
  url: string;
  channel: string;
  authToken: string;
  autoReconnect: boolean;
}

export type StreamProtocol = 'mp4' | 'hls' | 'embed';

export type StreamingProviderPreset =
  | 'opensource-tv-iptv'
  | 'opensource-archive-movies'
  | 'hls-live'
  | 'tmdb-vidsrc'
  | 'custom-api';

export interface MovieApiSettings {
  provider: StreamingProviderPreset;
  enableMovies: boolean;
  enableLiveTv: boolean;
  enableStreamRelay?: boolean;
  baseUrl: string;
  tvPlaylistUrl: string;
  apiKey: string;
  protocol: StreamProtocol;
  defaultQuality: '1080p HD' | '720p HD' | 'Auto';
  autoPlay: boolean;
  autoPlayNext?: boolean;
}

export interface AdminProfileSettings {
  displayName: string;
  email: string;
  role: string;
  avatarUrl: string;
  passwordHash: string;
  isDefaultPassword: boolean;
}

export type AdminTab =
  | 'notifications'
  | 'analytics'
  | 'sales-report'
  | 'orders'
  | 'whatsapp'
  | 'products'
  | 'branches'
  | 'shipping'
  | 'mitra'
  | 'kasir-qr'
  | 'marketing'
  | 'preloved'
  | 'jastip'
  | 'movies'
  | 'diary'
  | 'calendar'
  | 'payment'
  | 'integrations'
  | 'apk-apps'
  | 'ai'
  | 'theme'
  | 'team'
  | 'profile';

export type WhatsAppMessageSender = 'customer' | 'balqis' | 'admin' | 'system';

export interface WhatsAppProductRecommendation {
  id: number;
  name: string;
  price: number;
  img?: string;
  url: string;
  sku?: string;
  availability?: 'ready' | 'preorder';
}

export interface WhatsAppMessage {
  id: string;
  sender: WhatsAppMessageSender;
  text: string;
  timestamp: number;
  createdAt: string;
  mediaUrl?: string;
  mediaKind?: 'image' | 'qris';
  proofId?: string;
  orderId?: string;
  complaintTicketId?: string;
  recommendedProducts?: WhatsAppProductRecommendation[];
  deliveryStatus?: 'received' | 'sent' | 'logged' | 'failed';
  deliveryNote?: string;
}

export interface WhatsAppPaymentProof {
  id: string;
  phone: string;
  customerName: string;
  orderId: string;
  amount: number;
  paymentMethod: string;
  imageUrl: string;
  fileName?: string;
  note?: string;
  status: 'menunggu' | 'valid' | 'ditolak';
  uploadedAt: string;
  timestamp: number;
  validatedAt?: string;
  validatedBy?: string;
  rejectionReason?: string;
}

export interface WhatsAppOrderDraftItem {
  productId: number;
  name: string;
  variant: string;
  price: number;
  qty: number;
}

export interface WhatsAppOrderDraft {
  items: WhatsAppOrderDraftItem[];
  customerName?: string;
  address?: string;
  courierId?: string;
  courierName?: string;
  shippingService?: string;
  shippingFee?: number;
  paymentMethod?: 'Transfer Bank' | 'QRIS';
  orderId?: string;
  awaitingProof?: boolean;
  updatedAt?: string;
}

export interface WhatsAppConversation {
  phone: string;
  customerName: string;
  lastMessagePreview: string;
  lastMessageAt: string;
  lastTimestamp: number;
  unreadCount: number;
  balqisPaused: boolean;
  activeOrderId?: string;
  activeOrderStatus?: OrderStatus;
  draft?: WhatsAppOrderDraft;
  messages: WhatsAppMessage[];
}

export type WhatsAppGatewayProvider = 'waha' | 'evolution' | 'generic' | 'meta-cloud';

export type WhatsAppGatewaySessionState =
  | 'unconfigured'
  | 'STOPPED'
  | 'STARTING'
  | 'SCAN_QR_CODE'
  | 'WORKING'
  | 'FAILED';

export interface WhatsAppGatewayStatusPayload {
  provider: WhatsAppGatewayProvider;
  sessionName: string;
  configured: boolean;
  state: WhatsAppGatewaySessionState;
  connectedPhone?: string;
  connectedName?: string;
  message?: string;
  qrSupported: boolean;
  checkedAt: string;
}

export interface WhatsAppSettings {
  autoReplyEnabled: boolean;
  nonCashOnly: boolean;
  requireProofBeforeValidate: boolean;
  autoCreateOrders: boolean;
  businessPhone: string;
  publicBaseUrl: string;
  welcomeNote: string;
  gatewayProvider?: WhatsAppGatewayProvider;
  gatewaySessionName?: string;
  updatedAt?: string;
}

export interface WhatsAppEnvStatus {
  cloudApiConfigured: boolean;
  accessTokenSet: boolean;
  phoneNumberIdSet: boolean;
  verifyTokenSet: boolean;
  appSecretSet: boolean;
  webhookPath: string;
  gatewayConfigured: boolean;
  gatewayUrlSet: boolean;
  gatewayApiKeySet: boolean;
  gatewaySessionSet: boolean;
  gatewayWebhookSecretSet: boolean;
  gatewayWebhookPath: string;
  gatewayHostMasked?: string;
}

export type WhatsAppComplaintCategory =
  | 'produk'
  | 'pengiriman'
  | 'pembayaran'
  | 'pelayanan'
  | 'lainnya';

export type WhatsAppComplaintPriority = 'rendah' | 'sedang' | 'tinggi';

export type WhatsAppComplaintStatus =
  | 'baru'
  | 'diproses'
  | 'terverifikasi'
  | 'selesai'
  | 'ditolak';

export interface WhatsAppComplaintHistoryEntry {
  at: string;
  actor: string;
  status: WhatsAppComplaintStatus;
  note: string;
}

export interface WhatsAppComplaintTicket {
  ticketId: string;
  phone: string;
  customerName: string;
  orderId?: string;
  category: WhatsAppComplaintCategory;
  priority: WhatsAppComplaintPriority;
  subject: string;
  description: string;
  evidenceUrl?: string;
  status: WhatsAppComplaintStatus;
  verificationNote?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  validationNote?: string;
  validatedBy?: string;
  validatedAt?: string;
  resolutionSummary?: string;
  createdAt: string;
  updatedAt: string;
  timestamp: number;
  history: WhatsAppComplaintHistoryEntry[];
}

export interface WhatsAppComplaintReportSummary {
  total: number;
  byStatus: Record<WhatsAppComplaintStatus, number>;
  byCategory: Record<WhatsAppComplaintCategory, number>;
  byPriority: Record<WhatsAppComplaintPriority, number>;
  pendingCount: number;
  resolvedCount: number;
  resolutionRate: number;
}

export interface WhatsAppCustomerRecord {
  phone: string;
  name: string;
  source: 'whatsapp' | 'admin' | 'order';
  nameConfirmedByCustomer: boolean;
  address?: string;
  notes?: string;
  totalOrders: number;
  totalComplaints: number;
  lastOrderId?: string;
  lastTicketId?: string;
  lastContactAt: string;
  createdAt: string;
  updatedAt: string;
  timestamp: number;
}

export type AdminJobDeskKey =
  | 'owner'
  | 'cashier'
  | 'marketing'
  | 'finance-orders'
  | 'catalog-curator'
  | 'content-media'
  | 'jastip-ops'
  | 'custom';

export interface AdminJobDeskPreset {
  key: Exclude<AdminJobDeskKey, 'owner'>;
  label: string;
  roleTitle: string;
  summary: string;
  icon: string;
  defaultTabs: Exclude<AdminTab, 'team'>[];
}

export interface AdminStaffAccount {
  id: string;
  displayName: string;
  email: string;
  jobDeskKey: Exclude<AdminJobDeskKey, 'owner'>;
  jobDeskTitle: string;
  jobDeskSummary: string;
  allowedTabs: Exclude<AdminTab, 'team'>[];
  assignedBranchId?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActiveAdminSession {
  accountType: 'owner' | 'staff';
  staffId?: string;
  email: string;
  displayName: string;
  role: string;
  jobDeskKey: AdminJobDeskKey;
  jobDeskSummary: string;
  allowedTabs: AdminTab[];
  assignedBranchId?: string;
}

export type AiAssistantModel =
  | 'xai-grok'
  | 'gemini-4-hydrogen'
  | 'gemini-3.5-flash-lite'
  | 'openrouter';

export type AiAssistantTone = 'ramah-butik' | 'profesional' | 'playful-kawaii' | 'ringkas';

export type AiAssistantThinking = 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';

export type AiAssistantVoiceName = 'Zephyr' | 'Kore' | 'Puck' | 'Charon' | 'Fenrir';

export type AiAgentId = 'buna' | 'balqis' | 'whatsapp';

export type AiVoicePace = 'halus-pelan' | 'hangat-normal' | 'ceria-mengalir';

export type AiCharacterArchetype =
  | 'lembut-hangat'
  | 'bersahabat-ceria'
  | 'elegan-tenang'
  | 'empatik-sabar'
  | 'profesional-ramah';

export interface AiAgentRoleJob {
  id: string;
  title: string;
  description: string;
  enabled: boolean;
  isCustom?: boolean;
}

export interface AiAgentCharacterProfile {
  id: AiAgentId;
  displayName: string;
  engineLabel: string;
  archetype: AiCharacterArchetype;
  speakingStyle: string;
  characterTraits: string;
  greetingStyle?: string;
  voiceName?: AiAssistantVoiceName;
  voicePace?: AiVoicePace;
  roleJobs: AiAgentRoleJob[];
}

export interface AiAssistantSettings {
  enabled: boolean;
  assistantName: string;
  tagline: string;
  model: AiAssistantModel;
  thinkingLevel: AiAssistantThinking;
  personaTone: AiAssistantTone;
  voiceName?: AiAssistantVoiceName;
  welcomeMessage: string;
  systemPrompt: string;
  includeCatalogContext: boolean;
  showFloatingLauncher: boolean;
  quickPrompts: string[];
  agentProfiles?: Partial<Record<AiAgentId, AiAgentCharacterProfile>>;
}

export interface AiChatSource {
  title: string;
  url: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  time: string;
  modelUsed?: string;
  agentRole?: 'stylist' | 'customer-care' | 'admin';
  agentName?: string;
  engineProvider?: string;
  error?: boolean;
  recommendedProductIds?: number[];
  recommendedPrelovedIds?: number[];
  sources?: AiChatSource[];
}

export interface CheckoutContext {
  mode: 'cart' | 'booking' | 'jastip';
  title: string;
  items: string[];
  total: number;
}

export type AdminNotificationType = 'order' | 'comment' | 'payment' | 'booking' | 'app_request';

export interface AdminNotificationItem {
  id: string;
  type: AdminNotificationType;
  title: string;
  message: string;
  actor: string;
  createdAt: string;
  timestamp: number;
  read: boolean;
  refId?: string;
  targetTab?: 'orders' | 'whatsapp' | 'komentar' | 'apk-apps' | 'mitra';
}

export type PublicNotificationType = 'new_product' | 'new_trip';

export interface PublicNotificationItem {
  id: string;
  type: PublicNotificationType;
  title: string;
  message: string;
  createdAt: string;
  timestamp: number;
  targetScreen: 'detail' | 'etalase' | 'mytrip' | 'jastip';
  targetParams?: { productId?: number; cat?: string; tripKey?: string };
}

export interface ApkSettings {
  appName: string;
  version: string;
  fileSize: string;
  apkUrl: string;
  iosUrl?: string;
  releaseNotes: string;
  brandPriceLabel: string;
}

export type AppRequestStatus = 'Baru' | 'Diproses' | 'Selesai';

export interface AppPurchaseRequest {
  id: string;
  status: AppRequestStatus;
  clientName: string;
  brandName: string;
  whatsapp: string;
  email: string;
  businessType: string;
  packageChoice: string;
  notes: string;
  createdAt: string;
}

export type DiaryFilterId =
  | 'none'
  | 'warm-golden'
  | 'rose-atelier'
  | 'bw-noir'
  | 'vintage-film'
  | 'cool-mist'
  | 'vivid-glam'
  | 'soft-dream';

export type DiaryMusicTrackId =
  | 'none'
  | 'morning-atelier'
  | 'paris-rain-lofi'
  | 'sakura-breeze'
  | 'sunset-terrace'
  | 'midnight-velvet'
  | 'happy-stroll'
  | 'custom';

export type DiaryMediaType = 'photo' | 'video' | 'text';

export type DiaryPhotoScaleMode = 'full-frame' | 'scale-fit' | 'shrink-fit';
export type DiaryPhotoRotation = 0 | 90 | 180 | 270;

export interface DiaryPost {
  id: string;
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
  published: boolean;
  createdAt: string;
  timestamp: number;
}

export interface DiarySettings {
  headerTitle: string;
  headerSubtitle: string;
  defaultMusicTrackId: DiaryMusicTrackId;
  defaultCustomMusicUrl?: string;
  defaultCustomMusicLabel?: string;
  photoScaleMobile?: DiaryPhotoScaleMode;
  photoScaleTablet?: DiaryPhotoScaleMode;
  photoScaleDesktop?: DiaryPhotoScaleMode;
  fullFrameDefaultApplied?: boolean;
}

export type WebappThemeId =
  | 'royal-atelier'
  | 'kebaya-joglo-pink'
  | 'sakura-blush-pink'
  | 'kebaya-joglo-champagne'
  | 'hijab-modern-luxury'
  | 'hijab-karir-office'
  | 'non-hijab-karir-office'
  | 'paris-haute-couture'
  | 'korean-street-chic'
  | 'resort-old-money';

export interface WebappThemePreset {
  id: WebappThemeId;
  name: string;
  subtitle: string;
  description: string;
  badge: string;
  heroMobile: string;
  heroDesktop: string;
  heroMobileObjClass: string;
  heroDesktopObjClass: string;
  swatches: [string, string, string, string];
  cakeTitle: string;
  cakeStyleDesc: string;
  cakeImg: string;
  ponyTitle: string;
  ponyStyleDesc: string;
  ponyImg: string;
}

export type ActivityLogCategory = 'admin' | 'order' | 'catalog' | 'visitor' | 'team';

export interface ActivityLogEntry {
  id: string;
  category: ActivityLogCategory;
  actor: string;
  actorRole: string;
  action: string;
  detail: string;
  target?: string;
  ipAddress?: string;
  country?: string;
  countryCode?: string;
  createdAt: string;
  timestamp: number;
}

export interface ActiveVisitorSession {
  visitorCode: string;
  screen: string;
  screenLabel: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  browserLabel: string;
  ipAddress?: string;
  country?: string;
  countryCode?: string;
  pagesViewed: number;
  connectedAtLabel: string;
  lastSeenAgoSec: number;
}

export interface DailyAnalyticsPoint {
  date: string;
  label: string;
  pageviews: number;
  uniqueVisitors: number;
  orders: number;
  revenue: number;
}

export interface VisitorVisitEntry {
  id: string;
  visitorCode: string;
  eventType: string;
  screen: string;
  screenLabel: string;
  detail: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  browserLabel: string;
  ipAddress?: string;
  country?: string;
  countryCode?: string;
  createdAt: string;
  timestamp: number;
}

export interface VisitorAnalyticsData {
  summary: {
    activeVisitorsNow: number;
    todayPageviews: number;
    todayUniqueVisitors: number;
    totalPageviews: number;
    totalUniqueVisitors: number;
    productViewsTotal: number;
    cartAddsTotal: number;
    totalOrders: number;
    totalRevenue: number;
    conversionRatePct: number;
    lunasCount: number;
    bookingCount: number;
  };
  activeVisitors: ActiveVisitorSession[];
  dailySeries: DailyAnalyticsPoint[];
  topScreens: Array<{
    screen: string;
    label: string;
    count: number;
    sharePct: number;
  }>;
  topProducts: Array<{
    productId: number;
    name: string;
    views: number;
    cartAdds: number;
  }>;
  deviceBreakdown: {
    mobile: number;
    tablet: number;
    desktop: number;
  };
  recentVisits: VisitorVisitEntry[];
  activityLogs: ActivityLogEntry[];
}

export type CalendarEventCategory =
  | 'open-po'
  | 'diskon'
  | 'acara'
  | 'kegiatan'
  | 'libur-kustom';

export type CalendarActionTarget =
  | 'none'
  | 'etalase'
  | 'preloved'
  | 'jastip'
  | 'booking'
  | 'my-diary';

export interface CalendarEventItem {
  id: string;
  title: string;
  category: CalendarEventCategory;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  timeLabel?: string;
  location?: string;
  description: string;
  highlightBadge?: string; // e.g. Promo code or Kuota note
  actionTarget?: CalendarActionTarget;
  featured: boolean;
  published: boolean;
  createdAt: string;
  timestamp: number;
}

export interface CalendarSettings {
  headerTitle: string;
  headerSubtitle: string;
  showNationalHolidays: boolean;
  showObservances: boolean;
}

export type IndonesianHolidayKind = 'libur-nasional' | 'cuti-bersama' | 'peringatan';

export interface IndonesianHolidayEntry {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  kind: IndonesianHolidayKind;
  description?: string;
}

export type HolidayAnimationThemeId =
  | 'new-year'
  | 'imlek'
  | 'islamic-lantern'
  | 'nyepi'
  | 'idul-fitri'
  | 'paskah'
  | 'waisak'
  | 'kemerdekaan'
  | 'natal'
  | 'kasih-sayang'
  | 'wanita-kartini-ibu'
  | 'batik-bumi';

export type HolidayAnimationMode = 'auto' | 'manual' | 'off';
export type HolidayAnimationIntensity = 'halus' | 'meriah';

export interface HolidayAnimationSettings {
  enabled: boolean;
  mode: HolidayAnimationMode;
  manualThemeId: HolidayAnimationThemeId;
  includeObservances: boolean;
  showGreetingBanner: boolean;
  syncBackground: boolean;
  syncWebappTheme: boolean;
  intensity: HolidayAnimationIntensity;
}

export interface BookingDateOption {
  id: string;
  day: string;
  date: string;
  enabled: boolean;
}

export interface BookingSettings {
  privateFittingEnabled: boolean;
  customCakeEnabled: boolean;
  jastipPonyEnabled: boolean;
  dpAmount: number;
  availableDates: BookingDateOption[];
  availableTimes: string[];
  locationNote: string;
  closedMessage: string;
}

export interface KasirTaxSettings {
  enabled: boolean;
  ratePercent: number;
  label: string;
}

export type VoucherDiscountType = 'percent' | 'fixed';

export type VoucherKind = 'promo' | 'voucher' | 'diskon';

export interface DiscountVoucher {
  id: string;
  code: string;
  title: string;
  kind?: VoucherKind;
  discountType: VoucherDiscountType;
  discountValue: number;
  minSubtotal: number;
  maxDiscount?: number;
  branchIds?: string[];
  active: boolean;
  expiresAt?: string;
  description?: string;
  createdAt: string;
}

export interface TikTokLiveScheduleItem {
  id: string;
  title: string;
  dayDateLabel: string;
  timeLabel: string;
  hostName: string;
  topic: string;
  featuredTag?: string;
  published: boolean;
}

export interface TikTokLiveSettings {
  channelHandle: string;
  channelDisplayName: string;
  liveUrl: string;
  embedUrl?: string;
  streamUrl?: string;
  autoDetectLive?: boolean;
  lastSyncedAt?: string;
  streamTitle: string;
  streamDescription: string;
  isLiveNow: boolean;
  viewerCountLabel?: string;
  announcement?: string;
  schedules: TikTokLiveScheduleItem[];
}

export type MitraAccountStatus = 'pending' | 'approved' | 'rejected';

export interface MitraAccount {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  personalAddress: string;
  businessName: string;
  businessCategory: string;
  businessAddress: string;
  businessCity: string;
  businessDescription: string;
  logoUrl?: string;
  receiptFooterNote?: string;
  bankInfo?: string;
  username: string;
  status: MitraAccountStatus;
  active: boolean;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  approvedBy?: string;
}

export interface MitraProduct {
  id: string;
  mitraId: string;
  mitraName: string;
  sku: string;
  name: string;
  category: string;
  costPrice: number;
  sellPrice: number;
  marginAmount: number;
  marginPercent: number;
  stock: number;
  unit: string;
  description: string;
  imageUrl?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MitraOrderItem {
  productId: string;
  name: string;
  sku: string;
  qty: number;
  costPrice: number;
  sellPrice: number;
  lineTotal: number;
}

export type MitraRole = 'owner' | 'cashier';

export interface MitraCashierAccount {
  id: string;
  mitraId: string;
  mitraName: string;
  fullName: string;
  username: string;
  email?: string;
  phone?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MitraOrderRecord {
  id: string;
  mitraId: string;
  mitraName: string;
  cashierId?: string;
  cashierName?: string;
  cashierUsername?: string;
  customerName: string;
  customerPhone?: string;
  items: MitraOrderItem[];
  subtotal: number;
  discountAmount: number;
  ppnEnabled: boolean;
  ppnRate: number;
  ppnAmount: number;
  total: number;
  paymentMethod: 'Tunai' | 'Non Tunai';
  cashReceived: number;
  changeAmount: number;
  notes?: string;
  createdAt: string;
  timestamp: number;
}

export type DailyAgendaCategory =
  | 'meeting'
  | 'tugas'
  | 'fitting'
  | 'followup'
  | 'pengiriman'
  | 'konten'
  | 'pribadi'
  | 'lainnya';

export type DailyAgendaPriority = 'rendah' | 'normal' | 'tinggi';
export type DailyAgendaStatus = 'terjadwal' | 'berjalan' | 'selesai' | 'batal';

export interface DailyAgendaItem {
  id: string;
  ownerKey: string;
  ownerName: string;
  ownerRole: string;
  accountKind: 'owner' | 'staff' | 'mitra';
  date: string; // YYYY-MM-DD (WIB)
  startTime: string; // HH:mm
  endTime?: string; // HH:mm
  title: string;
  notes?: string;
  location?: string;
  category: DailyAgendaCategory;
  priority: DailyAgendaPriority;
  status: DailyAgendaStatus;
  createdByBuna?: boolean;
  visibility?: 'pribadi' | 'tim';
  createdAt: string;
  updatedAt: string;
}

export interface OnlineAccountEntry {
  actorKey: string;
  accountKind: 'owner' | 'staff' | 'mitra';
  displayName: string;
  roleLabel: string;
  businessName?: string;
  isCashier: boolean;
  currentScreen?: string;
  lastSeenAt: number;
  isSelf?: boolean;
}
