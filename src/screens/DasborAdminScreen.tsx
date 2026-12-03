import React, { useEffect, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { OpenSourceMap } from '../components/OpenSourceMap';
import { useAtelier } from '../context/AtelierContext';
import {
  formatRp,
  INITIAL_ADMIN_PROFILE,
  isSafeHttpUrl,
  MAP_PROVIDER_PRESETS,
  STREAMING_PROVIDER_PRESETS,
} from '../data/initialData';
import {
  AdminNotificationType,
  AiAssistantModel,
  AiAssistantThinking,
  AiAssistantTone,
  AppRequestStatus,
  MapProviderPreset,
  MovieApiSettings,
  MovieItem,
  PrelovedItem,
  ProductAvailability,
  StreamingProviderPreset,
  StreamProtocol,
  TvCategory,
} from '../types/atelier';

type AdminTab =
  | 'notifications'
  | 'orders'
  | 'products'
  | 'preloved'
  | 'jastip'
  | 'movies'
  | 'payment'
  | 'integrations'
  | 'apk-apps'
  | 'ai'
  | 'profile';
type OrderFilter = 'Semua' | 'Booking' | 'Lunas';
type NotifFilter = 'all' | AdminNotificationType;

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
    orders,
    products,
    preloved,
    hotCategories,
    trips,
    movies,
    tvChannels,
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
    addPreloved,
    updatePreloved,
    deletePreloved,
    togglePrelovedSold,
    togglePrelovedShowcase,
    addTrip,
    deleteTrip,
    toggleTripOpen,
    toggleTripShowcase,
    addMovie,
    deleteMovie,
    toggleMovieFeatured,
    toggleMoviePublished,
    addTvChannel,
    deleteTvChannel,
    toggleTvChannelPublished,
    importM3uPlaylist,
    updatePaymentSettings,
    updateMapSettings,
    updateWsSettings,
    connectWebSocket,
    disconnectWebSocket,
    updateMovieApiSettings,
    updateApkSettings,
    refreshAppRequests,
    updateAppRequestStatus,
    deleteAppRequest,
    updateAiSettings,
    resetAiSettings,
    updateAdminProfile,
    changeAdminPassword,
    logoutAdmin,
    saveAllAdminSettings,
  } = useAtelier();

  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('Semua');
  const [notifFilter, setNotifFilter] = useState<NotifFilter>('all');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // Inline edit product state
  const [editingProdId, setEditingProdId] = useState<number | null>(null);
  const [editProdName, setEditProdName] = useState('');
  const [editProdCat, setEditProdCat] = useState('Aksesoris Lainnya');
  const [editProdPrice, setEditProdPrice] = useState('');
  const [editProdStock, setEditProdStock] = useState('');

  // Inline edit preloved state
  const [editingPreId, setEditingPreId] = useState<number | null>(null);
  const [editPreName, setEditPreName] = useState('');
  const [editPreCat, setEditPreCat] = useState<PrelovedItem['cat']>('Tas');
  const [editPreCond, setEditPreCond] = useState('Like New 98%');
  const [editPrePrice, setEditPrePrice] = useState('');

  // Product form state
  const [newProdName, setNewProdName] = useState('');
  const [newProdCat, setNewProdCat] = useState('Aksesoris Lainnya');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdStock, setNewProdStock] = useState('');
  const [newProdAvail, setNewProdAvail] = useState<ProductAvailability>('ready');
  const [newProdImg, setNewProdImg] = useState<string | undefined>(undefined);
  const [newProdImgLabel, setNewProdImgLabel] = useState('Upload Foto');

  // Preloved form state
  const [newPreName, setNewPreName] = useState('');
  const [newPreCat, setNewPreCat] = useState<PrelovedItem['cat']>('Tas');
  const [newPreCond, setNewPreCond] = useState('Like New 98%');
  const [newPrePrice, setNewPrePrice] = useState('');
  const [newPreImg, setNewPreImg] = useState<string | undefined>(undefined);
  const [newPreImgLabel, setNewPreImgLabel] = useState('Upload Foto');

  // Jastip form & interactive Leaflet map pin state
  const [newPinCoords, setNewPinCoords] = useState<{ lat: number; lng: number }>({
    lat: 1.3048,
    lng: 103.8318,
  });
  const [newJastipDest, setNewJastipDest] = useState('');
  const [newJastipSpot, setNewJastipSpot] = useState('');
  const [newJastipPo, setNewJastipPo] = useState('');
  const [newJastipEta, setNewJastipEta] = useState('');
  const [newJastipFee, setNewJastipFee] = useState('');

  // Movie & TV form state
  const [mediaSubTab, setMediaSubTab] = useState<'movie' | 'tv'>('movie');
  const [newMovieTitle, setNewMovieTitle] = useState('');
  const [newMovieGenre, setNewMovieGenre] = useState<MovieItem['genre']>('Fantasi');
  const [newMovieDuration, setNewMovieDuration] = useState('');
  const [newMovieStream, setNewMovieStream] = useState('');
  const [newMoviePoster, setNewMoviePoster] = useState<string | undefined>(undefined);
  const [newMoviePosterLabel, setNewMoviePosterLabel] = useState('Upload Poster');

  const [newTvName, setNewTvName] = useState('');
  const [newTvCategory, setNewTvCategory] = useState<TvCategory>('Hiburan');
  const [newTvCountry, setNewTvCountry] = useState('Global');
  const [newTvStreamUrl, setNewTvStreamUrl] = useState('');
  const [newTvProtocol, setNewTvProtocol] = useState<StreamProtocol>('hls');

  // Payment settings form state
  const [bankName, setBankName] = useState(paymentSettings.bankName);
  const [rekNo, setRekNo] = useState(paymentSettings.rekNo);
  const [rekHolder, setRekHolder] = useState(paymentSettings.rekHolder);
  const [qrisFilename, setQrisFilename] = useState(paymentSettings.qrisFilename);
  const [qrisImageUrl, setQrisImageUrl] = useState<string | undefined>(paymentSettings.qrisImageUrl);
  const [paySaved, setPaySaved] = useState(false);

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
  const [movieBaseUrl, setMovieBaseUrl] = useState(movieApiSettings.baseUrl);
  const [tvPlaylistUrl, setTvPlaylistUrl] = useState(movieApiSettings.tvPlaylistUrl);
  const [movieApiKey, setMovieApiKey] = useState(movieApiSettings.apiKey);
  const [movieProtocol, setMovieProtocol] = useState<StreamProtocol>(movieApiSettings.protocol);
  const [movieQuality, setMovieQuality] = useState<MovieApiSettings['defaultQuality']>(
    movieApiSettings.defaultQuality
  );
  const [movieAutoPlay, setMovieAutoPlay] = useState(movieApiSettings.autoPlay);
  const [importingM3u, setImportingM3u] = useState(false);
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

  // My AI Assistant form state
  const [aiEnabled, setAiEnabled] = useState(aiSettings.enabled);
  const [aiName, setAiName] = useState(aiSettings.assistantName);
  const [aiTagline, setAiTagline] = useState(aiSettings.tagline);
  const [aiModel, setAiModel] = useState<AiAssistantModel>(aiSettings.model);
  const [aiThinking, setAiThinking] = useState<AiAssistantThinking>(aiSettings.thinkingLevel);
  const [aiTone, setAiTone] = useState<AiAssistantTone>(aiSettings.personaTone);
  const [aiWelcome, setAiWelcome] = useState(aiSettings.welcomeMessage);
  const [aiSystemPrompt, setAiSystemPrompt] = useState(aiSettings.systemPrompt);
  const [aiIncludeCatalog, setAiIncludeCatalog] = useState(aiSettings.includeCatalogContext);
  const [aiFloatingLauncher, setAiFloatingLauncher] = useState(aiSettings.showFloatingLauncher);
  const [aiQuickPromptsText, setAiQuickPromptsText] = useState(
    aiSettings.quickPrompts.join('\n')
  );
  const [aiSaved, setAiSaved] = useState(false);
  const [aiTestInput, setAiTestInput] = useState('Rekomendasikan tas dan gaun untuk pesta malam');
  const [aiTestReply, setAiTestReply] = useState<string | null>(null);
  const [aiTestError, setAiTestError] = useState<string | null>(null);
  const [aiTesting, setAiTesting] = useState(false);

  // APK Download & Client App Requests form state
  const [apkAppName, setApkAppName] = useState(apkSettings.appName);
  const [apkVersion, setApkVersion] = useState(apkSettings.version);
  const [apkFileSize, setApkFileSize] = useState(apkSettings.fileSize);
  const [apkUrl, setApkUrl] = useState(apkSettings.apkUrl);
  const [apkReleaseNotes, setApkReleaseNotes] = useState(apkSettings.releaseNotes);
  const [apkBrandPriceLabel, setApkBrandPriceLabel] = useState(apkSettings.brandPriceLabel);
  const [apkUrlError, setApkUrlError] = useState<string | null>(null);
  const [apkSaved, setApkSaved] = useState(false);
  const [appReqFilter, setAppReqFilter] = useState<'Semua' | AppRequestStatus>('Semua');

  useEffect(() => {
    setBankName(paymentSettings.bankName);
    setRekNo(paymentSettings.rekNo);
    setRekHolder(paymentSettings.rekHolder);
    setQrisFilename(paymentSettings.qrisFilename);
    setQrisImageUrl(paymentSettings.qrisImageUrl);
  }, [paymentSettings]);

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
    setMovieBaseUrl(movieApiSettings.baseUrl);
    setTvPlaylistUrl(movieApiSettings.tvPlaylistUrl);
    setMovieApiKey(movieApiSettings.apiKey);
    setMovieProtocol(movieApiSettings.protocol);
    setMovieQuality(movieApiSettings.defaultQuality);
    setMovieAutoPlay(movieApiSettings.autoPlay);
  }, [movieApiSettings]);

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
    setAiWelcome(aiSettings.welcomeMessage);
    setAiSystemPrompt(aiSettings.systemPrompt);
    setAiIncludeCatalog(aiSettings.includeCatalogContext);
    setAiFloatingLauncher(aiSettings.showFloatingLauncher);
    setAiQuickPromptsText(aiSettings.quickPrompts.join('\n'));
  }, [aiSettings]);

  useEffect(() => {
    setApkAppName(apkSettings.appName);
    setApkVersion(apkSettings.version);
    setApkFileSize(apkSettings.fileSize);
    setApkUrl(apkSettings.apkUrl);
    setApkReleaseNotes(apkSettings.releaseNotes);
    setApkBrandPriceLabel(apkSettings.brandPriceLabel);
  }, [apkSettings]);

  const bookingCount = orders.filter((o) => o.status === 'Booking').length;
  const lunasCount = orders.filter((o) => o.status === 'Lunas').length;
  const filteredOrders =
    orderFilter === 'Semua' ? orders : orders.filter((o) => o.status === orderFilter);

  const handleAddProduct = () => {
    addProduct({
      name: newProdName.trim() || 'Produk Baru Aurelia',
      catLabel: newProdCat,
      price: Number(newProdPrice) || 299000,
      stock: Number(newProdStock) || 10,
      availability: newProdAvail,
      img: newProdImg,
    });
    setNewProdName('');
    setNewProdPrice('');
    setNewProdStock('');
    setNewProdAvail('ready');
    setNewProdImg(undefined);
    setNewProdImgLabel('Upload Foto');
  };

  const handleAddPreloved = () => {
    addPreloved({
      name: newPreName.trim() || 'Barang Preloved Aurelia',
      cat: newPreCat,
      cond: newPreCond,
      price: Number(newPrePrice) || 350000,
      img: newPreImg,
    });
    setNewPreName('');
    setNewPrePrice('');
    setNewPreImg(undefined);
    setNewPreImgLabel('Upload Foto');
  };

  const handleAddTrip = () => {
    addTrip({
      dest: newJastipDest.trim() || 'Singapura',
      spot: newJastipSpot.trim() || 'Orchard Road',
      closePo: newJastipPo.trim() || '28 Des',
      eta: newJastipEta.trim() || '03 Jan',
      fee: Number(newJastipFee) || 35000,
      lat: newPinCoords.lat,
      lng: newPinCoords.lng,
    });
    setNewJastipDest('');
    setNewJastipSpot('');
    setNewJastipPo('');
    setNewJastipEta('');
    setNewJastipFee('');
  };

  const handleAddMovie = () => {
    addMovie({
      title: newMovieTitle.trim() || 'Film Baru Aurelia',
      genre: newMovieGenre,
      duration: newMovieDuration.trim() || '1j 40m',
      streamUrl: newMovieStream.trim() || undefined,
      poster: newMoviePoster,
    });
    setNewMovieTitle('');
    setNewMovieDuration('');
    setNewMovieStream('');
    setNewMoviePoster(undefined);
    setNewMoviePosterLabel('Upload Poster');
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
      baseUrl: movieBaseUrl.trim() || 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample',
      tvPlaylistUrl: tvPlaylistUrl.trim(),
      apiKey: movieApiKey.trim(),
      protocol: movieProtocol,
      defaultQuality: movieQuality,
      autoPlay: movieAutoPlay,
    });
    setStreamSaved(true);
    window.setTimeout(() => setStreamSaved(false), 2500);
  };

  const handleImportM3u = async () => {
    if (!tvPlaylistUrl.trim()) return;
    setImportingM3u(true);
    await importM3uPlaylist(tvPlaylistUrl);
    setImportingM3u(false);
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
    setPassError(null);
    setPassSuccess(null);
    if (newPass !== confirmPass) {
      setPassError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    const result = await changeAdminPassword(currentPass, newPass);
    if (!result.ok) {
      setPassError(result.error || 'Gagal mengganti kata sandi.');
      return;
    }
    setCurrentPass('');
    setNewPass('');
    setConfirmPass('');
    setPassSuccess('Kata sandi admin berhasil diperbarui & disimpan ke database.');
  };

  const buildAiPayload = () => ({
    enabled: aiEnabled,
    assistantName: aiName.trim() || 'My AI Stylist',
    tagline: aiTagline.trim() || 'Asisten Kurasi Produk, Jastip & Gaya Butik',
    model: aiModel,
    thinkingLevel: aiThinking,
    personaTone: aiTone,
    welcomeMessage:
      aiWelcome.trim() ||
      'Halo! Saya My AI Assistant dari Bunawan Atelier. Ada yang bisa saya bantu?',
    systemPrompt: aiSystemPrompt.trim(),
    includeCatalogContext: aiIncludeCatalog,
    showFloatingLauncher: aiFloatingLauncher,
    quickPrompts: aiQuickPromptsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 8),
  });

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
    try {
      const cfg = buildAiPayload();
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
          catalogSummary: cfg.includeCatalogContext
            ? products
                .filter((p) => p.active)
                .slice(0, 12)
                .map((p) => `- ${p.name} (${p.catLabel}) | ${formatRp(p.price)} | ${p.availability}`)
                .join('\n')
            : '',
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setAiTestError(data.error || 'Gagal mendapatkan respons uji coba AI.');
        return;
      }
      setAiTestReply(data.reply);
    } catch {
      setAiTestError('Tidak dapat terhubung ke endpoint server AI.');
    } finally {
      setAiTesting(false);
    }
  };

  const handleSaveApkSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = apkUrl.trim();
    if (trimmedUrl && !isSafeHttpUrl(trimmedUrl)) {
      setApkUrlError('Tautan APK wajib diawali http:// atau https://.');
      return;
    }
    setApkUrlError(null);
    updateApkSettings({
      appName: apkAppName.trim() || 'Bunawan Atelier Android',
      version: apkVersion.trim() || 'v2.4.0',
      fileSize: apkFileSize.trim() || '24 MB',
      apkUrl: trimmedUrl,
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

  const tabs: { id: AdminTab; label: string; icon: string }[] = [
    { id: 'notifications', label: 'Notifikasi', icon: 'notifications' },
    { id: 'orders', label: 'Pesanan', icon: 'receipt_long' },
    { id: 'products', label: 'Produk', icon: 'inventory_2' },
    { id: 'preloved', label: 'Preloved', icon: 'loyalty' },
    { id: 'jastip', label: 'Jastip', icon: 'flight_takeoff' },
    { id: 'movies', label: 'Film & TV', icon: 'live_tv' },
    { id: 'payment', label: 'QRIS/Rek', icon: 'qr_code_2' },
    { id: 'integrations', label: 'API & WS', icon: 'hub' },
    { id: 'apk-apps', label: 'APK & Klien', icon: 'android' },
    { id: 'ai', label: 'My AI', icon: 'auto_awesome' },
    { id: 'profile', label: 'Profil', icon: 'manage_accounts' },
  ];

  const filteredAdminNotifs =
    notifFilter === 'all'
      ? adminNotifications
      : adminNotifications.filter((n) => n.type === notifFilter);

  const notifCountsByType: Record<NotifFilter, number> = {
    all: adminNotifications.length,
    order: adminNotifications.filter((n) => n.type === 'order').length,
    comment: adminNotifications.filter((n) => n.type === 'comment').length,
    payment: adminNotifications.filter((n) => n.type === 'payment').length,
    booking: adminNotifications.filter((n) => n.type === 'booking').length,
    app_request: adminNotifications.filter((n) => n.type === 'app_request').length,
  };

  const freeMapPresets = (Object.keys(MAP_PROVIDER_PRESETS) as MapProviderPreset[]).filter(
    (k) => MAP_PROVIDER_PRESETS[k].group === 'Open-Source Free Map'
  );
  const otherMapPresets = (Object.keys(MAP_PROVIDER_PRESETS) as MapProviderPreset[]).filter(
    (k) => MAP_PROVIDER_PRESETS[k].group === 'Pilihan Map Lainnya'
  );

  const wsBadgeLabel =
    wsStatus === 'connected'
      ? 'Terhubung'
      : wsStatus === 'connecting'
        ? 'Menghubungkan'
        : wsStatus === 'error'
          ? 'Gagal'
          : 'Nonaktif';

  const activeTabLabel = tabs.find((t) => t.id === activeTab)?.label || 'Dasbor Admin';

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-glass-surface text-on-glass-surface sticky top-0 h-screen flex-col justify-between p-5 border-r border-on-glass-surface/10">
        <div className="flex flex-col gap-5 min-h-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-display italic text-xl text-champagne-cream leading-tight">
                Bunawan Atelier
              </p>
              <p className="font-body text-label-sm text-on-glass-surface/70">Admin Console</p>
            </div>
          </div>

          {/* Clickable Admin Profile Summary Card */}
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`w-full text-left rounded-xl p-2.5 border transition-colors flex items-center gap-2.5 ${
              activeTab === 'profile'
                ? 'bg-light-primary-container/80 border-champagne-cream'
                : 'bg-on-glass-surface/10 border-on-glass-surface/15 hover:bg-on-glass-surface/15'
            }`}
          >
            <AtelierImage
              src={adminProfile.avatarUrl}
              alt={adminProfile.displayName}
              className="w-10 h-10 rounded-full object-cover border-2 border-champagne-cream shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="font-body text-label-lg text-on-glass-surface truncate">
                {adminProfile.displayName}
              </p>
              <p className="font-body text-label-sm text-champagne-cream truncate">
                {adminProfile.role}
              </p>
            </div>
          </button>

          {/* Desktop Sidebar Navigation */}
          <nav aria-label="Navigasi Sidebar Admin" className="flex flex-col gap-1 overflow-y-auto no-scrollbar">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full px-3 py-2 rounded-lg font-body text-label-lg flex items-center justify-between gap-2 transition-colors ${
                    isActive
                      ? 'bg-champagne-cream text-on-champagne-cream shadow-sm'
                      : 'text-on-glass-surface/85 hover:bg-on-glass-surface/10 hover:text-on-glass-surface'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                      {tab.icon}
                    </span>
                    <span className="truncate">{tab.label}</span>
                  </span>
                  {tab.id === 'notifications' && unreadAdminNotifCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-light-error text-light-on-error font-mono text-[10px] leading-none tabular-nums shrink-0">
                      {unreadAdminNotifCount}
                    </span>
                  )}
                  {tab.id === 'apk-apps' && newAppRequestCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-mono text-[10px] leading-none tabular-nums shrink-0">
                      {newAppRequestCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-2 pt-3 border-t border-on-glass-surface/15">
          <button
            type="button"
            disabled={isSyncingAdmin}
            onClick={() => void saveAllAdminSettings()}
            className="w-full px-3 py-2 rounded-lg bg-champagne-cream text-on-champagne-cream hover:opacity-90 font-body text-label-lg flex items-center justify-center gap-2 transition-opacity disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              cloud_done
            </span>
            <span>{isSyncingAdmin ? 'Menyimpan...' : 'Simpan Semua'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="w-full px-3 py-2 rounded-lg bg-on-glass-surface/10 text-on-glass-surface hover:bg-on-glass-surface/20 font-body text-label-lg flex items-center gap-2 transition-colors"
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
            className="w-full px-3 py-2 rounded-lg bg-light-error-container/90 text-light-on-error-container hover:opacity-90 font-body text-label-lg flex items-center gap-2 transition-opacity"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              logout
            </span>
            <span>Keluar Sesi</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile & Tablet Floating Admin Header */}
        <header className="lg:hidden sticky top-2.5 z-40 mx-3 md:mx-4 mt-2.5 rounded-2xl bg-glass-surface/95 backdrop-blur-md border border-champagne-cream/35 text-on-glass-surface px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xl">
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
              <p className="font-body text-label-sm text-champagne-cream truncate">
                {adminProfile.displayName}
              </p>
              <h1 className="font-headline text-headline-md text-on-glass-surface truncate">
                Dasbor Admin
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              aria-label="Pusat Notifikasi Admin"
              className={`relative w-8 h-8 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                activeTab === 'notifications'
                  ? 'bg-champagne-cream text-on-champagne-cream'
                  : 'bg-on-glass-surface/15 text-on-glass-surface hover:bg-on-glass-surface/25'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                notifications
              </span>
              {unreadAdminNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-light-error text-light-on-error font-mono text-[10px] flex items-center justify-center tabular-nums">
                  {unreadAdminNotifCount}
                </span>
              )}
            </button>
            <button
              type="button"
              disabled={isSyncingAdmin}
              onClick={() => void saveAllAdminSettings()}
              title="Simpan semua ke Cloud SQL"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm shrink-0 hover:bg-light-primary-container transition-colors disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                save
              </span>
              <span>{isSyncingAdmin ? '...' : 'Simpan'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              aria-label="Pengaturan Profil Admin"
              className="w-8 h-8 rounded-full overflow-hidden border border-champagne-cream shrink-0"
            >
              <AtelierImage
                src={adminProfile.avatarUrl}
                alt={adminProfile.displayName}
                className="w-full h-full object-cover"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                logoutAdmin();
                navigate('login-admin');
              }}
              title="Keluar dari sesi Admin"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0 hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                lock
              </span>
              <span>Keluar</span>
            </button>
          </div>
        </header>

        {/* Desktop Workspace Top Bar */}
        <header className="hidden lg:flex sticky top-0 z-20 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant/40 px-8 py-4 items-center justify-between gap-4">
          <div>
            <p className="font-body text-label-sm text-light-primary">
              Panel Pengelola · Bunawan Atelier
            </p>
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              {activeTabLabel}
            </h1>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              aria-label="Pusat Notifikasi Admin"
              className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-body text-label-sm transition-colors ${
                activeTab === 'notifications'
                  ? 'bg-light-primary text-light-on-primary border-light-primary'
                  : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant/60 hover:border-light-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                notifications
              </span>
              <span>Notifikasi</span>
              {unreadAdminNotifCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-light-error text-light-on-error font-mono text-[10px] leading-none tabular-nums">
                  {unreadAdminNotifCount}
                </span>
              )}
            </button>
            <button
              type="button"
              disabled={isSyncingAdmin}
              onClick={() => void saveAllAdminSettings()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container transition-colors disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                cloud_done
              </span>
              <span>
                {isSyncingAdmin
                  ? 'Menyimpan...'
                  : lastSavedAt
                    ? 'Tersimpan · Simpan Ulang'
                    : 'Simpan Semua ke Database'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant/60 hover:border-light-primary transition-colors"
            >
              <AtelierImage
                src={adminProfile.avatarUrl}
                alt={adminProfile.displayName}
                className="w-6 h-6 rounded-full object-cover"
              />
              <span className="font-body text-label-sm text-light-on-surface">
                {adminProfile.email}
              </span>
            </button>
          </div>
        </header>

        {/* Admin Content */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 lg:px-8 pt-3 lg:pt-6 pb-10 flex flex-col gap-4">
          {/* Summary Metrics */}
          <section aria-label="Ringkasan Admin" className="grid grid-cols-3 md:grid-cols-4 gap-2.5 lg:gap-4">
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3">
              <p className="font-body text-label-sm text-light-on-surface-variant">Booking</p>
              <p className="font-body text-headline-md text-light-tertiary tabular-nums mt-0.5">
                {bookingCount}
              </p>
            </div>
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3">
              <p className="font-body text-label-sm text-light-on-surface-variant">Lunas</p>
              <p className="font-body text-headline-md text-light-primary tabular-nums mt-0.5">
                {lunasCount}
              </p>
            </div>
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3">
              <p className="font-body text-label-sm text-light-on-surface-variant">Produk</p>
              <p className="font-body text-headline-md text-light-on-surface tabular-nums mt-0.5">
                {products.length}
              </p>
            </div>
            <div className="hidden md:block rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3">
              <p className="font-body text-label-sm text-light-on-surface-variant">Trip &amp; Media</p>
              <p className="font-body text-headline-md text-light-on-surface tabular-nums mt-0.5">
                {trips.length} Trip · {movies.length + tvChannels.length} Stream
              </p>
            </div>
          </section>

          {/* Mobile Section Tabs */}
          <nav
            aria-label="Menu Dasbor Admin"
            className="lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-full bg-light-surface-container-high"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 py-1.5 px-3 rounded-full font-body text-label-sm text-center transition-colors duration-state-change whitespace-nowrap inline-flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.id === 'notifications' && unreadAdminNotifCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-light-error text-light-on-error font-mono text-[10px] leading-none tabular-nums">
                      {unreadAdminNotifCount}
                    </span>
                  )}
                  {tab.id === 'apk-apps' && newAppRequestCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-mono text-[10px] leading-none tabular-nums">
                      {newAppRequestCount}
                    </span>
                  )}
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
            </section>
          )}

          {/* TAB 1: Pesanan & Validasi Pembayaran */}
          {activeTab === 'orders' && (
            <section className="flex flex-col gap-3">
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
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newProdCat}
                    onChange={(e) => setNewProdCat(e.target.value)}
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
                  <input
                    type="number"
                    value={newProdPrice}
                    onChange={(e) => setNewProdPrice(e.target.value)}
                    placeholder="Harga (Rp)"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 items-center">
                  <input
                    type="number"
                    value={newProdStock}
                    onChange={(e) => setNewProdStock(e.target.value)}
                    placeholder="Stok (mis. 10)"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                  />
                  <label
                    htmlFor="new-prod-img"
                    className="cursor-pointer py-1.5 px-3 rounded-md bg-champagne-cream text-on-champagne-cream font-body text-label-sm text-center truncate"
                  >
                    <span>{newProdImgLabel}</span>
                    <input
                      id="new-prod-img"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) readImageFile(f, (url, name) => {
                          setNewProdImg(url);
                          setNewProdImgLabel(name);
                        });
                      }}
                    />
                  </label>
                </div>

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

            <div className="flex items-center justify-between px-1">
              <h3 className="font-body text-title-md text-light-on-surface">
                Semua Produk ({products.length})
              </h3>
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Ready / Pre-order &amp; Stok
              </span>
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
                      <AtelierImage
                        src={p.img}
                        alt={p.name}
                        className="w-16 h-16 rounded-md object-cover shrink-0 bg-light-surface-container-low"
                      />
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
                              onClick={() => updateProductStock(p.id, -1)}
                              aria-label="Kurangi stok"
                              className="w-6 h-6 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface"
                            >
                              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                remove
                              </span>
                            </button>
                            <span className="font-body text-label-sm tabular-nums px-1">
                              Stok: {p.stock}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateProductStock(p.id, 1)}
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

                    {isEditing && (
                      <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 p-2 flex flex-col gap-1.5">
                        <input
                          type="text"
                          value={editProdName}
                          onChange={(e) => setEditProdName(e.target.value)}
                          placeholder="Nama produk"
                          className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                        />
                        <div className="grid grid-cols-3 gap-1.5">
                          <select
                            value={editProdCat}
                            onChange={(e) => setEditProdCat(e.target.value)}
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
                        </div>
                        <div className="flex items-center justify-end gap-1.5">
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
                              updateProduct(p.id, {
                                name: editProdName.trim() || p.name,
                                catLabel: editProdCat,
                                price: Math.max(0, Number(editProdPrice) || p.price),
                                stock: Math.max(0, Number(editProdStock) || 0),
                              });
                              setEditingProdId(null);
                            }}
                            className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm"
                          >
                            Simpan
                          </button>
                        </div>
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
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingProdId(null);
                            } else {
                              setEditingProdId(p.id);
                              setEditProdName(p.name);
                              setEditProdCat(p.catLabel);
                              setEditProdPrice(String(p.price));
                              setEditProdStock(String(p.stock));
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
          </section>
        )}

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
                        });
                      }}
                    />
                  </label>
                </div>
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
                      <AtelierImage
                        src={p.img}
                        alt={p.name}
                        className="w-16 h-16 rounded-md object-cover shrink-0 bg-light-surface-container-low"
                      />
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
                        <div className="flex items-center justify-end gap-1.5">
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
                              });
                              setEditingPreId(null);
                            }}
                            className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm"
                          >
                            Simpan
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 4: Manajemen Pengaturan Jasa Titip (Open-Source Free Map) */}
        {activeTab === 'jastip' && (
          <section className="flex flex-col gap-3">
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-primary shrink-0"
                    aria-hidden="true"
                  >
                    map
                  </span>
                  <h2 className="font-body text-title-md text-light-on-surface truncate">
                    Peta Interaktif Lokasi Tujuan
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('integrations')}
                  className="px-2.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0 hover:opacity-90"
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
                Koordinat pin baru: Lat {newPinCoords.lat} • Lng {newPinCoords.lng} (ketuk peta untuk memindah)
              </p>
            </div>

            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
              <h2 className="font-body text-title-md text-light-on-surface">
                Tambah Jadwal &amp; Lokasi Tujuan
              </h2>
              <div className="flex flex-col gap-2">
                <input
                  type="text"
                  value={newJastipDest}
                  onChange={(e) => setNewJastipDest(e.target.value)}
                  placeholder="Negara / Kota (mis. Singapura)"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
                <input
                  type="text"
                  value={newJastipSpot}
                  onChange={(e) => setNewJastipSpot(e.target.value)}
                  placeholder="Area / Titik Belanja (mis. Orchard Road)"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newJastipPo}
                    onChange={(e) => setNewJastipPo(e.target.value)}
                    placeholder="Tutup PO (mis. 28 Des)"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newJastipEta}
                    onChange={(e) => setNewJastipEta(e.target.value)}
                    placeholder="Tiba (mis. 03 Jan)"
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>
                <input
                  type="number"
                  value={newJastipFee}
                  onChange={(e) => setNewJastipFee(e.target.value)}
                  placeholder="Fee Jasa Titip / Item (Rp)"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddTrip}
                  className="w-full py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors duration-state-change"
                >
                  + Simpan Trip &amp; Pin Peta
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between px-1">
              <h3 className="font-body text-title-md text-light-on-surface">
                Pengaturan Trip &amp; Lokasi Jastip
              </h3>
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Open / Tutup PO
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {trips.map((t) => (
                <article
                  key={t.id}
                  className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 shadow-sm flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-body text-title-md text-light-on-surface truncate">
                      {t.dest}
                    </h4>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleTripShowcase(t.id)}
                        className={`px-2 py-0.5 rounded-full font-body text-label-sm ${
                          t.showcase
                            ? 'bg-champagne-cream text-on-champagne-cream'
                            : 'bg-light-surface-container-high text-light-on-surface-variant'
                        }`}
                      >
                        {t.showcase ? '★ Showcase' : 'Showcase'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleTripOpen(t.id)}
                        className={`px-2.5 py-0.5 rounded-full font-body text-label-sm ${
                          t.open
                            ? 'bg-light-primary text-light-on-primary'
                            : 'bg-light-surface-container-high text-light-on-surface-variant'
                        }`}
                      >
                        {t.open ? 'Open PO' : 'Tutup PO'}
                      </button>
                    </div>
                  </div>
                  <p className="font-body text-label-sm text-light-on-surface-variant truncate tabular-nums">
                    Titik: {t.spot} • ({t.lat}, {t.lng})
                  </p>
                    <div className="flex items-center justify-between font-body text-label-sm text-light-on-surface-variant">
                    <span>
                      Tutup PO: {t.closePo} • Tiba: {t.eta}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-body text-label-lg text-light-primary tabular-nums">
                        Fee {formatRp(t.fee)}
                      </span>
                      {confirmDeleteKey === `trip-${t.id}` ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteTrip(t.id);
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
                          onClick={() => setConfirmDeleteKey(`trip-${t.id}`)}
                          aria-label={`Hapus trip ${t.dest}`}
                          className="px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* TAB 5: Manajemen Film & Open-Source Free TV Streaming */}
        {activeTab === 'movies' && (
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 rounded-full bg-light-surface-container-high p-1">
                <button
                  type="button"
                  onClick={() => setMediaSubTab('movie')}
                  className={`px-3 py-1 rounded-full font-body text-label-sm ${
                    mediaSubTab === 'movie'
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  Movie Video
                </button>
                <button
                  type="button"
                  onClick={() => setMediaSubTab('tv')}
                  className={`px-3 py-1 rounded-full font-body text-label-sm ${
                    mediaSubTab === 'tv'
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  Free TV Live ({tvChannels.length})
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
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
                  <h2 className="font-body text-title-md text-light-on-surface">
                    Tambah Film / Video Streaming
                  </h2>
                  <div className="flex flex-col gap-2">
                    <input
                      type="text"
                      value={newMovieTitle}
                      onChange={(e) => setNewMovieTitle(e.target.value)}
                      placeholder="Judul film (mis. The Enchanted Atelier)"
                      className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={newMovieGenre}
                        onChange={(e) => setNewMovieGenre(e.target.value as MovieItem['genre'])}
                        className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                      >
                        <option value="Fantasi">Fantasi</option>
                        <option value="Animasi">Animasi</option>
                        <option value="Romantis">Romantis</option>
                        <option value="Dokumenter">Dokumenter</option>
                      </select>
                      <input
                        type="text"
                        value={newMovieDuration}
                        onChange={(e) => setNewMovieDuration(e.target.value)}
                        placeholder="Durasi (mis. 1j 45m)"
                        className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2 items-center">
                      <input
                        type="text"
                        value={newMovieStream}
                        onChange={(e) => setNewMovieStream(e.target.value)}
                        placeholder="URL Video (.mp4 / .m3u8)"
                        className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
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
                    <button
                      type="button"
                      onClick={handleAddMovie}
                      className="w-full py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors duration-state-change"
                    >
                      + Tambah Film ke Hiburan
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
                        src={m.poster}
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
                              aria-label={`Hapus film ${m.title}`}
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
            ) : (
              <>
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
                  <h2 className="font-body text-title-md text-light-on-surface">
                    Tambah Saluran TV Streaming Gratis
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
            )}
          </section>
        )}

        {/* TAB 6: Pengaturan QRIS & No. Rekening */}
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

              <div className="flex items-center gap-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-2.5">
                <div className="w-16 h-16 rounded-md bg-light-surface-container-high flex items-center justify-center shrink-0 overflow-hidden">
                  {qrisImageUrl ? (
                    <img
                      src={qrisImageUrl}
                      alt="Pratinjau QRIS Toko"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="material-symbols-outlined text-[36px] text-light-primary" aria-hidden="true">
                      qr_code_2
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-body text-label-lg text-light-on-surface">Gambar QRIS Toko</p>
                  <p className="font-body text-label-sm text-light-on-surface-variant truncate">
                    {qrisFilename}
                  </p>
                </div>
                <label
                  htmlFor="admin-qris-upload"
                  className="cursor-pointer px-3 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0"
                >
                  Upload QRIS
                </label>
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
                className="w-full py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors duration-state-change"
              >
                Simpan QRIS &amp; No. Rekening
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
                className="w-full py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors"
              >
                {mapSaved ? '✓ Pengaturan Peta Tersimpan' : 'Simpan Pengaturan Peta'}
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
                  className="py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors"
                >
                  {wsSaved ? '✓ WebSocket Tersimpan' : 'Simpan WebSocket'}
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
                    Free TV &amp; Movie Streaming API
                  </h2>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm uppercase shrink-0">
                  {movieProtocol}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="stream-preset" className="font-body text-label-sm text-light-on-surface-variant">
                  Sumber Streaming (Open-Source Gratis / Pilihan Lain)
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
                    Movie Video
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

              <div className="flex flex-col gap-1">
                <label htmlFor="tv-m3u-url" className="font-body text-label-sm text-light-on-surface-variant">
                  URL Playlist M3U Open-Source Free TV (IPTV-org / Free-TV)
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="tv-m3u-url"
                    type="text"
                    value={tvPlaylistUrl}
                    onChange={(e) => setTvPlaylistUrl(e.target.value)}
                    placeholder="https://iptv-org.github.io/iptv/languages/eng.m3u"
                    className="flex-1 min-w-0 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={importingM3u}
                    onClick={handleImportM3u}
                    className="px-3 py-1.5 rounded-md bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0 hover:opacity-90 disabled:opacity-50"
                  >
                    {importingM3u ? '...' : 'Impor M3U'}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="movie-api-base" className="font-body text-label-sm text-light-on-surface-variant">
                  Base URL API Movie / CDN Video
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
                  API Key Streaming (Opsional — Kosongkan untuk Open-Source Gratis)
                </label>
                <input
                  id="movie-api-key"
                  type="password"
                  value={movieApiKey}
                  onChange={(e) => setMovieApiKey(e.target.value)}
                  placeholder="Opsional untuk TMDB / Private CDN"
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
                    <option value="embed">Embed Iframe API</option>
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
                  Auto-Play Saat Membuka Film / TV
                </label>
                <input
                  id="movie-autoplay"
                  type="checkbox"
                  checked={movieAutoPlay}
                  onChange={(e) => setMovieAutoPlay(e.target.checked)}
                  className="rounded text-light-primary focus:ring-light-primary"
                />
              </div>

              <button
                type="button"
                onClick={handleSaveMovieApi}
                className="w-full py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors"
              >
                {streamSaved ? '✓ Pengaturan Streaming Tersimpan' : 'Simpan Pengaturan TV & Movie Streaming'}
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
                    Tampilkan Tombol Melayang (Desktop &amp; Tablet)
                  </span>
                  <input
                    type="checkbox"
                    checked={aiFloatingLauncher}
                    onChange={(e) => setAiFloatingLauncher(e.target.checked)}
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
                  placeholder="Contoh: My AI Stylist"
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="ai-model" className="font-body text-label-sm text-light-on-surface-variant">
                    Model Gemini
                  </label>
                  <select
                    id="ai-model"
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value as AiAssistantModel)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Cerdas &amp; Seimbang)</option>
                    <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite (Super Cepat)</option>
                  </select>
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
                  className="flex-1 py-2.5 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors"
                >
                  Simpan Pengaturan My AI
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
                  <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 p-2.5 font-body text-label-sm text-light-on-surface whitespace-pre-wrap max-h-40 overflow-y-auto">
                    {aiTestReply}
                  </div>
                )}
              </div>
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
                Isi tautan file <span className="font-mono">.apk</span> (Google Drive, GitHub Releases, CDN, atau server hosting HTTPS). Tautan ini otomatis dipakai di halaman Download APK publik.
              </p>

              <div className="flex flex-col gap-1">
                <label htmlFor="apk-url" className="font-body text-label-sm text-light-on-surface-variant">
                  Tautan File APK (http:// atau https://)
                </label>
                <input
                  id="apk-url"
                  type="url"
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
                <label htmlFor="apk-app-name" className="font-body text-label-sm text-light-on-surface-variant">
                  Nama Aplikasi Android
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
                  className="flex-1 py-2.5 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors"
                >
                  Simpan Link APK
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

        {/* TAB 8: Pengaturan Profil Admin (Upload Foto Profil & Ganti Password) */}
        {activeTab === 'profile' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6 items-start">
            {/* Card 1: Foto Profil & Identitas Admin */}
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
                    Pengaturan Profil Admin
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
                        setProfileAvatarName('Foto Default Aurelia');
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

              <button
                type="submit"
                className="w-full py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors"
              >
                Simpan Profil Admin
              </button>
            </form>

            {/* Card 2: Ganti Password Admin */}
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
                    Ganti Password Admin
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
                  Keamanan Akun
                </span>
              </div>

              <p className="font-body text-label-sm text-light-on-surface-variant">
                Perbarui kata sandi akun pengelola secara berkala. Minimal 6 karakter.
              </p>

              <div className="flex flex-col gap-1">
                <label htmlFor="admin-cur-pass" className="font-body text-label-sm text-light-on-surface-variant">
                  Password Saat Ini
                </label>
                <div className="relative flex items-center">
                  <input
                    id="admin-cur-pass"
                    type={showCurPass ? 'text' : 'password'}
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
                className="w-full py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors"
              >
                Simpan Password Baru
              </button>
            </form>
          </section>
        )}
        </main>
      </div>
    </div>
  );
}
