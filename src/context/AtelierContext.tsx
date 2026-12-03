import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  hashAdminPassword,
  IMAGES,
  INITIAL_ADMIN_PROFILE,
  INITIAL_AI_ASSISTANT_SETTINGS,
  INITIAL_CART,
  INITIAL_COMMENTS,
  INITIAL_HOT_CATEGORIES,
  INITIAL_MAP_SETTINGS,
  INITIAL_MOVIE_API_SETTINGS,
  INITIAL_MOVIES,
  INITIAL_ORDERS,
  INITIAL_PAYMENT_SETTINGS,
  INITIAL_PRELOVED,
  INITIAL_PRODUCTS,
  INITIAL_TRIPS,
  INITIAL_TV_CHANNELS,
  INITIAL_WS_SETTINGS,
} from '../data/initialData';
import {
  AdminProfileSettings,
  AiAssistantSettings,
  CartItem,
  CategoryId,
  CheckoutContext,
  CommentItem,
  HotCategoryConfig,
  JastipTrip,
  MapApiSettings,
  MovieApiSettings,
  MovieItem,
  OrderRecord,
  PaymentSettings,
  PrelovedItem,
  Product,
  ProductAvailability,
  ScreenId,
  ScreenParams,
  StreamProtocol,
  TvCategory,
  TvChannelItem,
  WebSocketSettings,
} from '../types/atelier';

const STORAGE_KEY = 'bunawan_atelier_state_v1';

export type WsConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

interface PersistedState {
  products: Product[];
  preloved: PrelovedItem[];
  cart: CartItem[];
  orders: OrderRecord[];
  trips: JastipTrip[];
  movies: MovieItem[];
  tvChannels: TvChannelItem[];
  commentsByItem: Record<string, CommentItem[]>;
  hotCategories: HotCategoryConfig[];
  paymentSettings: PaymentSettings;
  mapSettings: MapApiSettings;
  wsSettings: WebSocketSettings;
  movieApiSettings: MovieApiSettings;
  adminProfile: AdminProfileSettings;
  aiSettings: AiAssistantSettings;
  favorites: string[];
  promoCode: string;
}

const CITY_COORD_FALLBACK: Record<string, { lat: number; lng: number }> = {
  tokyo: { lat: 35.6595, lng: 139.7004 },
  seoul: { lat: 37.5636, lng: 126.9826 },
  paris: { lat: 48.8698, lng: 2.3319 },
  singapura: { lat: 1.3048, lng: 103.8318 },
};

function migrateTrips(rawTrips?: JastipTrip[]): JastipTrip[] {
  if (!rawTrips?.length) return INITIAL_TRIPS;
  return rawTrips.map((t) => {
    if (typeof t.lat === 'number' && typeof t.lng === 'number') return t;
    const match = CITY_COORD_FALLBACK[t.key] || CITY_COORD_FALLBACK[t.city?.toLowerCase() || ''];
    if (match) return { ...t, lat: match.lat, lng: match.lng };
    const lat = Number((55 - ((t.y || 45) / 100) * 90).toFixed(4));
    const lng = Number((((t.x || 70) / 100) * 280 - 100).toFixed(4));
    return { ...t, lat, lng };
  });
}

function isExpiredAidaUrl(url?: string): boolean {
  return Boolean(url && url.includes('lh3.googleusercontent.com/aida/'));
}

function migrateProducts(rawProducts?: Product[]): Product[] {
  if (!rawProducts?.length) return INITIAL_PRODUCTS;
  return rawProducts.map((p, idx) => {
    const seedMatch = INITIAL_PRODUCTS.find((ip) => ip.id === p.id) || INITIAL_PRODUCTS[idx % INITIAL_PRODUCTS.length];
    return {
      ...p,
      img: !p.img || isExpiredAidaUrl(p.img) ? seedMatch?.img || IMAGES.bag : p.img,
      availability: p.availability || (p.catId === 'jastip-pony' ? 'preorder' : 'ready'),
    };
  });
}

function migratePreloved(rawPreloved?: PrelovedItem[]): PrelovedItem[] {
  if (!rawPreloved?.length) return INITIAL_PRELOVED;
  return rawPreloved.map((p, idx) => {
    const seedMatch = INITIAL_PRELOVED.find((ip) => ip.id === p.id) || INITIAL_PRELOVED[idx % INITIAL_PRELOVED.length];
    return {
      ...p,
      img: !p.img || isExpiredAidaUrl(p.img) ? seedMatch?.img || IMAGES.bag : p.img,
    };
  });
}

function migrateMovies(rawMovies?: MovieItem[]): MovieItem[] {
  if (!rawMovies?.length) return INITIAL_MOVIES;
  return rawMovies.map((m, idx) => {
    const seedMatch = INITIAL_MOVIES.find((im) => im.id === m.id) || INITIAL_MOVIES[idx % INITIAL_MOVIES.length];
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

function migrateTvChannels(rawChannels?: TvChannelItem[]): TvChannelItem[] {
  if (!rawChannels?.length) return INITIAL_TV_CHANNELS;
  return rawChannels.map((c, idx) => ({
    ...c,
    logo: !c.logo || isExpiredAidaUrl(c.logo) ? INITIAL_TV_CHANNELS[idx % INITIAL_TV_CHANNELS.length]?.logo || IMAGES.hero : c.logo,
  }));
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      const mergedProfile = { ...INITIAL_ADMIN_PROFILE, ...(parsed.adminProfile || {}) };
      if (!mergedProfile.avatarUrl || isExpiredAidaUrl(mergedProfile.avatarUrl)) {
        mergedProfile.avatarUrl = INITIAL_ADMIN_PROFILE.avatarUrl;
      }
      return {
        products: migrateProducts(parsed.products),
        preloved: migratePreloved(parsed.preloved),
        cart: Array.isArray(parsed.cart)
          ? parsed.cart.map((c) => ({
              ...c,
              img: !c.img || isExpiredAidaUrl(c.img) ? IMAGES.bag : c.img,
            }))
          : INITIAL_CART,
        orders: parsed.orders?.length ? parsed.orders : INITIAL_ORDERS,
        trips: migrateTrips(parsed.trips),
        movies: migrateMovies(parsed.movies),
        tvChannels: migrateTvChannels(parsed.tvChannels),
        commentsByItem: parsed.commentsByItem || INITIAL_COMMENTS,
        hotCategories: migrateHotCategories(parsed.hotCategories),
        paymentSettings: parsed.paymentSettings || INITIAL_PAYMENT_SETTINGS,
        mapSettings: { ...INITIAL_MAP_SETTINGS, ...(parsed.mapSettings || {}) },
        wsSettings: { ...INITIAL_WS_SETTINGS, ...(parsed.wsSettings || {}) },
        movieApiSettings: { ...INITIAL_MOVIE_API_SETTINGS, ...(parsed.movieApiSettings || {}) },
        adminProfile: mergedProfile,
        aiSettings: { ...INITIAL_AI_ASSISTANT_SETTINGS, ...(parsed.aiSettings || {}) },
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
        promoCode: parsed.promoCode || '',
      };
    }
  } catch {
    // Fallback to initial seed data
  }
  return {
    products: INITIAL_PRODUCTS,
    preloved: INITIAL_PRELOVED,
    cart: INITIAL_CART,
    orders: INITIAL_ORDERS,
    trips: INITIAL_TRIPS,
    movies: INITIAL_MOVIES,
    tvChannels: INITIAL_TV_CHANNELS,
    commentsByItem: INITIAL_COMMENTS,
    hotCategories: INITIAL_HOT_CATEGORIES,
    paymentSettings: INITIAL_PAYMENT_SETTINGS,
    mapSettings: INITIAL_MAP_SETTINGS,
    wsSettings: INITIAL_WS_SETTINGS,
    movieApiSettings: INITIAL_MOVIE_API_SETTINGS,
    adminProfile: INITIAL_ADMIN_PROFILE,
    aiSettings: INITIAL_AI_ASSISTANT_SETTINGS,
    favorites: [],
    promoCode: '',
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

  products: Product[];
  preloved: PrelovedItem[];
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  promoCode: string;
  promoDiscount: number;
  shippingFee: number;
  cartTotal: number;
  orders: OrderRecord[];
  trips: JastipTrip[];
  movies: MovieItem[];
  tvChannels: TvChannelItem[];
  commentsByItem: Record<string, CommentItem[]>;
  hotCategories: HotCategoryConfig[];
  paymentSettings: PaymentSettings;
  mapSettings: MapApiSettings;
  wsSettings: WebSocketSettings;
  wsStatus: WsConnectionStatus;
  wsLastEvent: string | null;
  movieApiSettings: MovieApiSettings;
  adminProfile: AdminProfileSettings;
  aiSettings: AiAssistantSettings;
  favorites: string[];
  checkoutContext: CheckoutContext | null;
  setCheckoutContext: (ctx: CheckoutContext | null) => void;
  isAdminAuthed: boolean;
  setIsAdminAuthed: (val: boolean) => void;

  toastMessage: string | null;
  showToast: (msg: string) => void;

  addToCart: (item: Omit<CartItem, 'id'>) => void;
  updateCartQty: (id: string, delta: number) => void;
  removeFromCart: (id: string) => void;
  applyPromoCode: (code: string) => boolean;
  toggleFavorite: (key: string) => void;

  submitOrder: (customer: {
    name: string;
    wa: string;
    email: string;
    address: string;
    payment: string;
    proof: string;
  }) => OrderRecord;

  addComment: (showcaseKey: string, user: string, text: string) => void;

  // Admin actions
  validateOrderPayment: (id: string) => void;
  addProduct: (p: {
    name: string;
    catLabel: string;
    price: number;
    stock: number;
    availability: ProductAvailability;
    img?: string;
  }) => void;
  toggleProductActive: (id: number) => void;
  toggleProductShowcase: (id: number) => void;
  setProductAvailability: (id: number, availability: ProductAvailability) => void;
  updateProductStock: (id: number, delta: number) => void;

  addPreloved: (p: { name: string; cat: PrelovedItem['cat']; cond: string; price: number; img?: string }) => void;
  togglePrelovedSold: (id: number) => void;
  togglePrelovedShowcase: (id: number) => void;

  toggleHotCategory: (id: CategoryId) => void;

  addTrip: (t: {
    dest: string;
    spot: string;
    closePo: string;
    eta: string;
    fee: number;
    lat: number;
    lng: number;
  }) => void;
  toggleTripOpen: (id: number) => void;
  toggleTripShowcase: (id: number) => void;

  addMovie: (m: { title: string; genre: MovieItem['genre']; duration: string; streamUrl?: string; poster?: string }) => void;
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
  toggleTvChannelPublished: (id: number) => void;
  importM3uPlaylist: (playlistUrl: string) => Promise<number>;

  updatePaymentSettings: (settings: PaymentSettings) => void;
  updateMapSettings: (settings: MapApiSettings) => void;
  updateWsSettings: (settings: WebSocketSettings) => void;
  connectWebSocket: (override?: WebSocketSettings) => void;
  disconnectWebSocket: () => void;
  updateMovieApiSettings: (settings: MovieApiSettings) => void;
  updateAiSettings: (settings: AiAssistantSettings) => void;
  resetAiSettings: () => void;
  updateAdminProfile: (profile: {
    displayName: string;
    email: string;
    role: string;
    avatarUrl: string;
  }) => void;
  changeAdminPassword: (
    currentPassword: string,
    newPassword: string
  ) => { ok: boolean; error?: string };
  verifyAdminLogin: (
    identifier: string,
    password: string
  ) => { ok: boolean; error?: string };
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

export function AtelierProvider({ children }: { children: React.ReactNode }) {
  const { user, getIdToken } = useAuth();
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const [history, setHistory] = useState<NavEntry[]>([{ screen: 'home', params: {} }]);
  const [checkoutContext, setCheckoutContext] = useState<CheckoutContext | null>(null);
  const [isAdminAuthed, setIsAdminAuthed] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>('disconnected');
  const [wsLastEvent, setWsLastEvent] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  // Hydrate public comments from Cloud SQL silently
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
          const nextMap: Record<string, CommentItem[]> = { ...prev.commentsByItem };
          for (const row of data.comments!) {
            const existing = nextMap[row.showcaseKey] || [];
            if (!existing.some((c) => c.id === row.id)) {
              nextMap[row.showcaseKey] = [
                { id: row.id, user: row.user, time: row.time, text: row.text },
                ...existing,
              ];
            }
          }
          return { ...prev, commentsByItem: nextMap };
        });
      } catch {
        // Ignore network fetch error in background hydration
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Hydrate authenticated user orders and favorites from Cloud SQL silently
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const res = await fetch('/api/db/bootstrap', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          orders?: OrderRecord[];
          favorites?: string[];
        };
        if (cancelled) return;
        setState((prev) => {
          const mergedOrders = [...prev.orders];
          for (const dbOrder of data.orders || []) {
            const idx = mergedOrders.findIndex((o) => o.id === dbOrder.id);
            if (idx >= 0) {
              mergedOrders[idx] = dbOrder;
            } else {
              mergedOrders.unshift(dbOrder);
            }
          }
          const mergedFavs = Array.from(
            new Set([...prev.favorites, ...(data.favorites || [])])
          );
          return { ...prev, orders: mergedOrders, favorites: mergedFavs };
        });
      } catch {
        // Ignore background hydration failure
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.uid, getIdToken]);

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

  const current = history[history.length - 1];

  const navigate = (screen: ScreenId, params: ScreenParams = {}) => {
    setHistory((prev) => [...prev.slice(-18), { screen, params }]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = (fallback: ScreenId = 'home') => {
    setHistory((prev) => {
      if (prev.length > 1) return prev.slice(0, -1);
      return [{ screen: fallback, params: {} }];
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    if (state.promoCode.trim().toUpperCase() === 'AURELIA10') {
      return Math.round(cartSubtotal * 0.1);
    }
    return 0;
  }, [state.promoCode, cartSubtotal]);

  const shippingFee = cartSubtotal > 0 ? 25000 : 0;
  const cartTotal = Math.max(0, cartSubtotal - promoDiscount + shippingFee);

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

  const removeFromCart = (id: string) => {
    setState((prev) => ({
      ...prev,
      cart: prev.cart.filter((c) => c.id !== id),
    }));
  };

  const applyPromoCode = (code: string): boolean => {
    const normalized = code.trim().toUpperCase();
    setState((prev) => ({ ...prev, promoCode: normalized }));
    if (normalized === 'AURELIA10') {
      showToast('Kode promo AURELIA10 diterapkan (Diskon 10%)');
      return true;
    }
    if (!normalized) {
      showToast('Kode promo dihapus');
      return false;
    }
    showToast('Kode promo tidak valid. Coba AURELIA10');
    return false;
  };

  const toggleFavorite = (key: string) => {
    let nextIsFavorite = true;
    setState((prev) => {
      const exists = prev.favorites.includes(key);
      nextIsFavorite = !exists;
      const next = exists
        ? prev.favorites.filter((f) => f !== key)
        : [...prev.favorites, key];
      return { ...prev, favorites: next };
    });
    if (user) {
      void (async () => {
        const token = await getIdToken();
        if (!token) return;
        await fetch('/api/db/favorites/toggle', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ key, isFavorite: nextIsFavorite }),
        }).catch(() => {});
      })();
    }
  };

  const submitOrder = (customer: {
    name: string;
    wa: string;
    email: string;
    address: string;
    payment: string;
    proof: string;
  }): OrderRecord => {
    const activeCtx = checkoutContext;
    const orderItems =
      activeCtx?.items?.length
        ? activeCtx.items
        : state.cart.map((c) => `${c.name} (${c.qty}x)`);
    const orderTotal = activeCtx ? activeCtx.total : cartTotal;

    const nextNumber = state.orders.length + 10;
    const newOrder: OrderRecord = {
      id: `ORD-2026-0${nextNumber}`,
      status: 'Booking',
      name: customer.name,
      wa: customer.wa,
      email: customer.email,
      address: customer.address,
      payment: customer.payment,
      proof: customer.proof || 'bukti_bayar.jpg',
      total: orderTotal,
      items: orderItems.length ? orderItems : ['Pesanan Custom Bunawan Atelier (1x)'],
      createdAt: 'Baru saja',
    };

    setState((prev) => ({
      ...prev,
      orders: [newOrder, ...prev.orders],
      cart: !activeCtx || activeCtx.mode === 'cart' ? [] : prev.cart,
      promoCode: !activeCtx || activeCtx.mode === 'cart' ? '' : prev.promoCode,
    }));
    setCheckoutContext(null);
    showToast('Pesanan berhasil dicatat dengan status Booking');

    if (user) {
      void (async () => {
        const token = await getIdToken();
        if (!token) return;
        await fetch('/api/db/orders', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(newOrder),
        }).catch(() => {});
      })();
    }

    return newOrder;
  };

  const addComment = (showcaseKey: string, userName: string, text: string) => {
    const newComment: CommentItem = {
      id: `c-${Date.now()}`,
      user: userName.replace(/^@/, ''),
      time: 'Baru saja',
      text,
    };
    setState((prev) => ({
      ...prev,
      commentsByItem: {
        ...prev.commentsByItem,
        [showcaseKey]: [newComment, ...(prev.commentsByItem[showcaseKey] || [])],
      },
    }));
    showToast('Komentar berhasil dikirim');

    if (user) {
      void (async () => {
        const token = await getIdToken();
        if (!token) return;
        await fetch('/api/db/comments', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            id: newComment.id,
            showcaseKey,
            user: newComment.user,
            time: newComment.time,
            text: newComment.text,
          }),
        }).catch(() => {});
      })();
    }
  };

  const validateOrderPayment = (id: string) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === id ? { ...o, status: 'Lunas' } : o)),
    }));
    showToast(`Pesanan ${id} divalidasi menjadi Lunas`);

    if (user) {
      void (async () => {
        const token = await getIdToken();
        if (!token) return;
        await fetch(`/api/db/orders/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status: 'Lunas' }),
        }).catch(() => {});
      })();
    }
  };

  const addProduct = (p: {
    name: string;
    catLabel: string;
    price: number;
    stock: number;
    availability: ProductAvailability;
    img?: string;
  }) => {
    const catId = CAT_LABEL_TO_ID[p.catLabel] || 'aksesori-kepala';
    const newProd: Product = {
      id: Date.now(),
      sku: `SKU-AT-${Math.floor(100 + Math.random() * 899)}`,
      name: p.name,
      catId,
      catLabel: p.catLabel,
      sub: 'Semua',
      price: p.price,
      stock: p.stock,
      availability: p.availability,
      active: true,
      showcase: false,
      rating: '5.0',
      reviews: 1,
      desc: `${p.name} koleksi terbaru Bunawan Atelier dengan kualitas kurasi premium.`,
      variants: ['Signature', 'Champagne'],
      img: p.img || INITIAL_PRODUCTS[0].img,
    };
    setState((prev) => ({ ...prev, products: [newProd, ...prev.products] }));
    showToast(`${p.name} (${p.availability === 'preorder' ? 'Pre-order' : 'Ready'}) ditambahkan ke Etalase`);
  };

  const toggleProductActive = (id: number) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === id ? { ...p, active: !p.active } : p)),
    }));
  };

  const toggleProductShowcase = (id: number) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === id ? { ...p, showcase: !p.showcase } : p)),
    }));
  };

  const setProductAvailability = (id: number, availability: ProductAvailability) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === id ? { ...p, availability } : p)),
    }));
    showToast(
      `Status ketersediaan diubah ke ${availability === 'preorder' ? 'Pre-Order' : 'Ready'}`
    );
  };

  const updateProductStock = (id: number, delta: number) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === id && p.stock + delta >= 0 ? { ...p, stock: p.stock + delta } : p
      ),
    }));
  };

  const addPreloved = (p: {
    name: string;
    cat: PrelovedItem['cat'];
    cond: string;
    price: number;
    img?: string;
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
    };
    setState((prev) => ({ ...prev, preloved: [newItem, ...prev.preloved] }));
    showToast(`${p.name} ditambahkan ke Preloved`);
  };

  const togglePrelovedSold = (id: number) => {
    setState((prev) => ({
      ...prev,
      preloved: prev.preloved.map((p) => (p.id === id ? { ...p, sold: !p.sold } : p)),
    }));
  };

  const togglePrelovedShowcase = (id: number) => {
    setState((prev) => ({
      ...prev,
      preloved: prev.preloved.map((p) => (p.id === id ? { ...p, showcase: !p.showcase } : p)),
    }));
  };

  const toggleHotCategory = (id: CategoryId) => {
    setState((prev) => ({
      ...prev,
      hotCategories: prev.hotCategories.map((hc) =>
        hc.id === id ? { ...hc, active: !hc.active } : hc
      ),
    }));
  };

  const addTrip = (t: {
    dest: string;
    spot: string;
    closePo: string;
    eta: string;
    fee: number;
    lat: number;
    lng: number;
  }) => {
    const cityName = t.dest.split('(')[0].trim().split(' ')[0];
    const key = cityName.toLowerCase().replace(/[^a-z0-9]/g, '') + '-' + Date.now().toString().slice(-3);
    const x = Math.max(8, Math.min(92, Math.round(((t.lng + 180) / 360) * 100)));
    const y = Math.max(12, Math.min(88, Math.round(((90 - t.lat) / 180) * 100)));

    const newTrip: JastipTrip = {
      id: Date.now(),
      key,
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
    setState((prev) => ({ ...prev, trips: [newTrip, ...prev.trips] }));
    showToast(`Trip ${t.dest} & pin peta berhasil disimpan`);
  };

  const toggleTripOpen = (id: number) => {
    setState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) => (t.id === id ? { ...t, open: !t.open } : t)),
    }));
  };

  const toggleTripShowcase = (id: number) => {
    setState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) => (t.id === id ? { ...t, showcase: !t.showcase } : t)),
    }));
  };

  const addMovie = (m: {
    title: string;
    genre: MovieItem['genre'];
    duration: string;
    streamUrl?: string;
    poster?: string;
  }) => {
    const newMovie: MovieItem = {
      id: Date.now(),
      title: m.title,
      genre: m.genre,
      year: '2026',
      duration: m.duration,
      totalTime: '01:40:00',
      rating: '4.9',
      featured: false,
      published: true,
      poster: m.poster || INITIAL_MOVIES[0].poster,
      streamUrl: m.streamUrl,
      desc: `Tayangan eksklusif Bunawan Atelier: ${m.title}.`,
    };
    setState((prev) => ({ ...prev, movies: [newMovie, ...prev.movies] }));
    showToast(`Film "${m.title}" ditambahkan ke Hiburan`);
  };

  const toggleMovieFeatured = (id: number) => {
    setState((prev) => ({
      ...prev,
      movies: prev.movies.map((m) => ({ ...m, featured: m.id === id })),
    }));
  };

  const toggleMoviePublished = (id: number) => {
    setState((prev) => ({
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
    setState((prev) => ({ ...prev, tvChannels: [newChannel, ...prev.tvChannels] }));
    showToast(`Saluran TV "${newChannel.name}" ditambahkan`);
  };

  const toggleTvChannelPublished = (id: number) => {
    setState((prev) => ({
      ...prev,
      tvChannels: prev.tvChannels.map((c) =>
        c.id === id ? { ...c, published: !c.published } : c
      ),
    }));
  };

  const importM3uPlaylist = async (playlistUrl: string): Promise<number> => {
    try {
      const res = await fetch(playlistUrl.trim());
      if (!res.ok) throw new Error('HTTP error');
      const text = await res.text();
      const lines = text.split(/\r?\n/);
      const parsed: TvChannelItem[] = [];
      let pendingName = '';

      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        if (line.startsWith('#EXTINF')) {
          const commaIdx = line.lastIndexOf(',');
          pendingName = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : 'Live TV Channel';
        } else if (line.startsWith('https://') && line.includes('.m3u8')) {
          parsed.push({
            id: Date.now() + parsed.length + 1,
            name: pendingName || `Open TV ${parsed.length + 1}`,
            category: 'Hiburan',
            country: 'IPTV-org',
            streamUrl: line,
            protocol: 'hls',
            logo: IMAGES.hero,
            live: true,
            published: true,
          });
          pendingName = '';
          if (parsed.length >= 6) break;
        }
      }

      if (parsed.length > 0) {
        setState((prev) => ({
          ...prev,
          tvChannels: [...parsed, ...prev.tvChannels.slice(0, 12)],
        }));
        showToast(`${parsed.length} saluran open-source dari M3U berhasil diimpor`);
        return parsed.length;
      }
      showToast('Tidak ditemukan stream HTTPS .m3u8 pada playlist');
      return 0;
    } catch {
      showToast('Gagal mengimpor playlist M3U (cek CORS atau URL)');
      return 0;
    }
  };

  const updatePaymentSettings = (settings: PaymentSettings) => {
    setState((prev) => ({ ...prev, paymentSettings: settings }));
    showToast('Pengaturan QRIS & No. Rekening berhasil disimpan');
  };

  const updateMapSettings = (settings: MapApiSettings) => {
    setState((prev) => ({ ...prev, mapSettings: settings }));
    showToast('Pengaturan peta open-source disimpan');
  };

  const updateWsSettings = (settings: WebSocketSettings) => {
    setState((prev) => ({ ...prev, wsSettings: settings }));
    showToast('Pengaturan WebSocket berhasil disimpan');
  };

  const updateMovieApiSettings = (settings: MovieApiSettings) => {
    setState((prev) => ({ ...prev, movieApiSettings: settings }));
    showToast('Pengaturan TV & Movie Streaming API disimpan');
  };

  const updateAiSettings = (settings: AiAssistantSettings) => {
    setState((prev) => ({ ...prev, aiSettings: settings }));
    showToast('Pengaturan My AI Assistant berhasil disimpan');
  };

  const resetAiSettings = () => {
    setState((prev) => ({ ...prev, aiSettings: INITIAL_AI_ASSISTANT_SETTINGS }));
    showToast('Pengaturan My AI Assistant dikembalikan ke default');
  };

  const updateAdminProfile = (profile: {
    displayName: string;
    email: string;
    role: string;
    avatarUrl: string;
  }) => {
    setState((prev) => ({
      ...prev,
      adminProfile: {
        ...prev.adminProfile,
        displayName: profile.displayName.trim() || prev.adminProfile.displayName,
        email: profile.email.trim() || prev.adminProfile.email,
        role: profile.role.trim() || prev.adminProfile.role,
        avatarUrl: profile.avatarUrl || INITIAL_ADMIN_PROFILE.avatarUrl,
      },
    }));
    showToast('Profil admin berhasil diperbarui');
  };

  const changeAdminPassword = (
    currentPassword: string,
    newPassword: string
  ): { ok: boolean; error?: string } => {
    if (!currentPassword) {
      return { ok: false, error: 'Masukkan kata sandi saat ini terlebih dahulu.' };
    }
    if (hashAdminPassword(currentPassword) !== state.adminProfile.passwordHash) {
      return { ok: false, error: 'Kata sandi saat ini tidak sesuai.' };
    }
    if (newPassword.length < 6) {
      return { ok: false, error: 'Kata sandi baru minimal 6 karakter.' };
    }
    if (newPassword === currentPassword) {
      return { ok: false, error: 'Kata sandi baru harus berbeda dari yang lama.' };
    }
    setState((prev) => ({
      ...prev,
      adminProfile: {
        ...prev.adminProfile,
        passwordHash: hashAdminPassword(newPassword),
        isDefaultPassword: false,
      },
    }));
    showToast('Kata sandi admin berhasil diubah');
    return { ok: true };
  };

  const verifyAdminLogin = (
    identifier: string,
    password: string
  ): { ok: boolean; error?: string } => {
    const cleanId = identifier.trim().toLowerCase();
    if (!cleanId || !password) {
      return { ok: false, error: 'Email dan kata sandi wajib diisi.' };
    }
    const emailMatches = cleanId === state.adminProfile.email.trim().toLowerCase();
    const passMatches = hashAdminPassword(password) === state.adminProfile.passwordHash;
    if (!emailMatches || !passMatches) {
      return { ok: false, error: 'Email atau kata sandi admin tidak sesuai.' };
    }
    return { ok: true };
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(loadInitialState());
    showToast('Data demo berhasil direset');
  };

  return (
    <AtelierContext.Provider
      value={{
        screen: current.screen,
        params: current.params,
        navigate,
        goBack,
        products: state.products,
        preloved: state.preloved,
        cart: state.cart,
        cartCount,
        cartSubtotal,
        promoCode: state.promoCode,
        promoDiscount,
        shippingFee,
        cartTotal,
        orders: state.orders,
        trips: state.trips,
        movies: state.movies,
        tvChannels: state.tvChannels,
        commentsByItem: state.commentsByItem,
        hotCategories: state.hotCategories,
        paymentSettings: state.paymentSettings,
        mapSettings: state.mapSettings,
        wsSettings: state.wsSettings,
        wsStatus,
        wsLastEvent,
        movieApiSettings: state.movieApiSettings,
        adminProfile: state.adminProfile,
        aiSettings: state.aiSettings,
        favorites: state.favorites,
        checkoutContext,
        setCheckoutContext,
        isAdminAuthed,
        setIsAdminAuthed,
        toastMessage,
        showToast,
        addToCart,
        updateCartQty,
        removeFromCart,
        applyPromoCode,
        toggleFavorite,
        submitOrder,
        addComment,
        validateOrderPayment,
        addProduct,
        toggleProductActive,
        toggleProductShowcase,
        setProductAvailability,
        updateProductStock,
        addPreloved,
        togglePrelovedSold,
        togglePrelovedShowcase,
        toggleHotCategory,
        addTrip,
        toggleTripOpen,
        toggleTripShowcase,
        addMovie,
        toggleMovieFeatured,
        toggleMoviePublished,
        addTvChannel,
        toggleTvChannelPublished,
        importM3uPlaylist,
        updatePaymentSettings,
        updateMapSettings,
        updateWsSettings,
        connectWebSocket,
        disconnectWebSocket,
        updateMovieApiSettings,
        updateAiSettings,
        resetAiSettings,
        updateAdminProfile,
        changeAdminPassword,
        verifyAdminLogin,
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
