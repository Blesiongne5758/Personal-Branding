import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { HolidayBackdropLayer } from '../components/HolidayBackdropLayer';
import { SharedBottomNav } from '../components/SharedBottomNav';
import { useAtelier } from '../context/AtelierContext';
import { useLongPressStandby } from '../hooks/useLongPressStandby';
import { formatRp, IMAGES } from '../data/initialData';
import { CategoryId, Product } from '../types/atelier';
import { getFrameScaleClass } from '../utils/imageTransform';
import { subscribeBalqisUiAction } from '../utils/balqisActions';
import { buildStandbyGreetingText, prefetchBalqisTts } from '../utils/stylistSpeech';

type ObjectKey = 'wanita' | 'cake' | 'pony';
type PartKey = 'topi' | 'kecantikan' | 'pakaian' | 'tas' | 'sepatu' | 'cake' | 'pony';

const OBJECT_MENUS: Record<
  ObjectKey,
  {
    badge: string;
    shortTab: string;
    seeAllCat: string;
    categories: { id: CategoryId; label: string; img: string }[];
  }
> = {
  wanita: {
    badge: 'Etalaseku',
    shortTab: 'Etalaseku',
    seeAllCat: 'all',
    categories: [
      { id: 'aksesori-kepala', label: 'Aksesoris', img: IMAGES.sunhat },
      { id: 'pakaian', label: 'Pakaian', img: IMAGES.dress },
      { id: 'tas', label: 'Tas', img: IMAGES.bag },
      { id: 'sepatu', label: 'Sepatu', img: IMAGES.heels },
      { id: 'kecantikan', label: 'Kecantikan', img: IMAGES.beauty },
    ],
  },
  cake: {
    badge: 'Cake & Beverage',
    shortTab: 'Cake',
    seeAllCat: 'food-cake',
    categories: [
      { id: 'food-cake', label: 'Layer Cake', img: IMAGES.cake },
      { id: 'food-cake', label: 'Macarons', img: IMAGES.cake },
      { id: 'food-cake', label: 'Cupcakes', img: IMAGES.cake },
      { id: 'food-cake', label: 'Hampers', img: IMAGES.cake },
    ],
  },
  pony: {
    badge: 'Little Pony',
    shortTab: 'Pony',
    seeAllCat: 'jastip-pony',
    categories: [
      { id: 'jastip-pony', label: 'Plushie Pony', img: IMAGES.pony },
      { id: 'jastip-pony', label: 'Figur Koleksi', img: IMAGES.pony },
      { id: 'jastip-pony', label: 'Jastip Jepang', img: IMAGES.pony },
      { id: 'jastip-pony', label: 'Limited Tiara', img: IMAGES.pony },
    ],
  },
};

const PART_CATEGORY_CONFIG: Record<
  PartKey,
  {
    catId: CategoryId;
    title: string;
    pos: string;
    fallbackImg: string;
  }
> = {
  topi: {
    catId: 'aksesori-kepala',
    title: 'Aksesoris Lainnya',
    pos: 'top-14 right-3 left-3',
    fallbackImg: IMAGES.sunhat,
  },
  kecantikan: {
    catId: 'kecantikan',
    title: 'Kecantikan',
    pos: 'top-24 right-3 left-3',
    fallbackImg: IMAGES.beauty,
  },
  pakaian: {
    catId: 'pakaian',
    title: 'Pakaian & Gaun',
    pos: 'top-32 right-3 left-3',
    fallbackImg: IMAGES.dress,
  },
  tas: {
    catId: 'tas',
    title: 'Tas & Clutch',
    pos: 'top-36 right-3 left-3',
    fallbackImg: IMAGES.bag,
  },
  sepatu: {
    catId: 'sepatu',
    title: 'Sepatu & Heels',
    pos: 'bottom-16 right-3 left-3',
    fallbackImg: IMAGES.heels,
  },
  cake: {
    catId: 'food-cake',
    title: 'Food & Cake',
    pos: 'bottom-16 right-3 left-3',
    fallbackImg: IMAGES.cake,
  },
  pony: {
    catId: 'jastip-pony',
    title: 'Jastip Pony',
    pos: 'bottom-16 right-3 left-3',
    fallbackImg: IMAGES.pony,
  },
};

export function HomeShowcaseScreen() {
  const {
    navigate,
    products,
    cartCount,
    publicNotifications,
    readPublicNotificationIds,
    unreadPublicNotifCount,
    markPublicNotificationRead,
    markAllPublicNotificationsRead,
    isAdminAuthed,
    adminProfile,
    aiSettings,
    aiStandbyActive,
    aiStandbySpeaking,
    toggleAiStandby,
    activeTheme,
    activeHolidayCelebration,
    holidayAnimationSettings,
    tiktokLiveSettings,
  } = useAtelier();
  const myAiHold = useLongPressStandby({
    durationMs: 3000,
    disabled: !aiSettings.enabled,
    onHoldWarmup: () => {
      if (!aiStandbyActive) {
        prefetchBalqisTts({
          text: buildStandbyGreetingText(aiSettings.assistantName),
          voiceName: 'Zephyr',
        });
      }
    },
    onLongPress: toggleAiStandby,
  });
  const myAiHoldWidthClass =
    myAiHold.holdProgress >= 85
      ? 'w-full'
      : myAiHold.holdProgress >= 60
        ? 'w-3/4'
        : myAiHold.holdProgress >= 35
          ? 'w-1/2'
          : myAiHold.holdProgress > 0
            ? 'w-1/4'
            : 'w-0';
  const [activeObject, setActiveObject] = useState<ObjectKey>('wanita');
  const [activeRadial, setActiveRadial] = useState<PartKey | null>(null);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [labelsVisible, setLabelsVisible] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [hotCatsOpen, setHotCatsOpen] = useState(true);
  const [hotCatsPaused, setHotCatsPaused] = useState(false);
  const [hotCatsActivityTick, setHotCatsActivityTick] = useState(0);
  const hotCatTouchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    return subscribeBalqisUiAction((evt) => {
      if (evt.type !== 'home-control') return;
      if (evt.objectKey) {
        setActiveObject(evt.objectKey);
        setActiveRadial(null);
      }
      if (typeof evt.labelsVisible === 'boolean') {
        setLabelsVisible(evt.labelsVisible);
      }
    });
  }, []);

  const newestProductsByCat = useMemo(() => {
    const map: Record<CategoryId, Product[]> = {
      'aksesori-kepala': [],
      pakaian: [],
      tas: [],
      sepatu: [],
      kecantikan: [],
      'food-cake': [],
      'jastip-pony': [],
    };
    const sorted = products
      .filter((p) => p.active)
      .slice()
      .sort((a, b) => (b.postedAt ?? b.id) - (a.postedAt ?? a.id));
    for (const p of sorted) {
      if (map[p.catId]) {
        map[p.catId].push(p);
      }
    }
    return map;
  }, [products]);

  const currentMenu = OBJECT_MENUS[activeObject];
  const radialMeta = activeRadial ? PART_CATEGORY_CONFIG[activeRadial] : null;
  const radialProducts = radialMeta ? newestProductsByCat[radialMeta.catId] || [] : [];

  useEffect(() => {
    if (!hotCatsOpen || hotCatsPaused) return;
    const timer = window.setTimeout(() => {
      setHotCatsOpen(false);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [hotCatsOpen, hotCatsPaused, hotCatsActivityTick]);

  const bumpHotCatsActivity = () => {
    setHotCatsActivityTick((n) => n + 1);
  };

  const handleHotCatsTouchStart = (e: React.TouchEvent) => {
    hotCatTouchStartXRef.current = e.touches[0]?.clientX ?? null;
    bumpHotCatsActivity();
  };

  const handleHotCatsTouchEnd = (e: React.TouchEvent) => {
    if (hotCatTouchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX === 'number') {
      const deltaX = endX - hotCatTouchStartXRef.current;
      if (deltaX < -32 && hotCatsOpen) {
        setHotCatsOpen(false);
      } else if (deltaX > 24 && !hotCatsOpen) {
        setHotCatsOpen(true);
        bumpHotCatsActivity();
      }
    }
    hotCatTouchStartXRef.current = null;
  };

  const handleHotspot = (obj: ObjectKey, part: PartKey) => {
    setActiveObject(obj);
    setActiveRadial((prev) => (prev === part ? null : part));
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate('etalase', { cat: 'all', query: searchQuery.trim() });
  };

  const holidayVisualTheme =
    activeHolidayCelebration && holidayAnimationSettings.syncWebappTheme
      ? activeHolidayCelebration.theme
      : null;
  const heroMobileSrc = holidayVisualTheme ? holidayVisualTheme.heroMobile : activeTheme.heroMobile;
  const heroDesktopSrc = holidayVisualTheme
    ? holidayVisualTheme.heroDesktop
    : activeTheme.heroDesktop;
  const heroMobileObjClass = holidayVisualTheme
    ? holidayVisualTheme.heroMobileObjClass
    : activeTheme.heroMobileObjClass;
  const heroDesktopObjClass = holidayVisualTheme
    ? holidayVisualTheme.heroDesktopObjClass
    : activeTheme.heroDesktopObjClass;
  const heroAltText =
    holidayVisualTheme && activeHolidayCelebration
      ? `Bunawan Atelier · ${activeHolidayCelebration.holidayName} · ${holidayVisualTheme.fashionStyleName}`
      : `Bunawan Atelier · ${activeTheme.name}`;

  const activeCakeTitle = holidayVisualTheme ? holidayVisualTheme.cakeTitle : activeTheme.cakeTitle;
  const activeCakeDesc = holidayVisualTheme
    ? holidayVisualTheme.cakeStyleDesc
    : activeTheme.cakeStyleDesc;
  const activeCakeImg = holidayVisualTheme ? holidayVisualTheme.cakeImg : activeTheme.cakeImg;
  const activePonyTitle = holidayVisualTheme ? holidayVisualTheme.ponyTitle : activeTheme.ponyTitle;
  const activePonyDesc = holidayVisualTheme
    ? holidayVisualTheme.ponyStyleDesc
    : activeTheme.ponyStyleDesc;
  const activePonyImg = holidayVisualTheme ? holidayVisualTheme.ponyImg : activeTheme.ponyImg;
  const activeCompanionPrimaryHex = holidayVisualTheme
    ? holidayVisualTheme.webappSwatches[1]
    : activeTheme.swatches[1];
  const activeCompanionAccentHex = holidayVisualTheme
    ? holidayVisualTheme.webappSwatches[3]
    : activeTheme.swatches[3];

  return (
    <div className="relative w-full min-h-[100dvh] md:min-h-[calc(100vh-56px)] lg:min-h-[calc(100vh-64px)] overflow-x-clip bg-glass-surface text-on-glass-surface flex flex-col justify-between">
      {/* Full-bleed Fantasy Scene (Portrait on Mobile, Landscape on Desktop) */}
      <div className="absolute inset-0 w-full h-full">
        <div className="md:hidden relative w-full h-full overflow-hidden">
          <AtelierImage
            src={heroMobileSrc}
            alt={heroAltText}
            loading="eager"
            fetchPriority="high"
            className={heroMobileObjClass}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-glass-surface/25 via-transparent to-glass-surface/65 pointer-events-none" />
        </div>
        <div className="hidden md:block relative w-full h-full overflow-hidden">
          <AtelierImage
            src={heroDesktopSrc}
            alt={heroAltText}
            loading="eager"
            fetchPriority="high"
            className={heroDesktopObjClass}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-glass-surface/55 via-glass-surface/15 to-transparent pointer-events-none" />
        </div>
        {activeHolidayCelebration && holidayAnimationSettings.syncBackground && (
          <HolidayBackdropLayer themeId={activeHolidayCelebration.themeId} />
        )}
      </div>

      {/* Mobile Floating Top App Bar */}
      <header className="md:hidden fixed top-2.5 inset-x-3 z-40 rounded-full bg-glass-surface/80 backdrop-blur-md border border-champagne-cream/35 px-2.5 py-1.5 shadow-2xl flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setProfileOpen((v) => !v);
            setNotifOpen(false);
            setQuickMenuOpen(false);
          }}
          aria-label="Profil Bunawan Atelier"
          className="flex items-center gap-1 shrink-0"
        >
          <AtelierImage
            src={adminProfile.avatarUrl}
            alt={adminProfile.displayName}
            className="w-9 h-9 rounded-full object-cover border-2 border-champagne-cream shadow-md"
          />
          <span className="w-5 h-5 rounded-full bg-glass-surface/75 backdrop-blur-md border border-on-glass-surface/30 flex items-center justify-center text-on-glass-surface">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              expand_more
            </span>
          </span>
        </button>

        <form
          onSubmit={handleSearchSubmit}
          className="flex-1 min-w-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-glass-surface/70 backdrop-blur-md border border-on-glass-surface/30"
        >
          <span
            className="material-symbols-outlined text-[16px] text-on-glass-surface/80 shrink-0"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search anything..."
            className="w-full bg-transparent border-none p-0 font-body text-label-lg text-on-glass-surface placeholder:text-on-glass-surface/80 focus:outline-none focus:ring-0"
          />
        </form>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
              setQuickMenuOpen(false);
            }}
            aria-label="Notifikasi"
            className="relative w-8 h-8 rounded-full bg-glass-surface/70 backdrop-blur-md border border-on-glass-surface/30 flex items-center justify-center hover:bg-light-primary-container/80 transition-colors"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              notifications
            </span>
            {unreadPublicNotifCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-light-error text-light-on-error font-mono text-label-sm flex items-center justify-center tabular-nums">
                {unreadPublicNotifCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => navigate('cart')}
            aria-label="Keranjang Belanja"
            className="relative w-8 h-8 rounded-full bg-glass-surface/70 backdrop-blur-md border border-on-glass-surface/30 flex items-center justify-center hover:bg-light-primary-container/80 transition-colors"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              shopping_bag
            </span>
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-light-error text-light-on-error font-mono text-label-sm flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen((v) => !v);
              setProfileOpen(false);
              setNotifOpen(false);
            }}
            aria-label="Menu"
            className="w-8 h-8 rounded-full bg-glass-surface/70 backdrop-blur-md border border-on-glass-surface/30 flex items-center justify-center hover:bg-light-primary-container/80 transition-colors"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              menu
            </span>
          </button>
        </div>
      </header>

      {/* Mobile Profile Popover */}
      {profileOpen && (
        <div className="md:hidden fixed top-[66px] left-3 z-50 w-64 rounded-xl bg-glass-surface/95 backdrop-blur-md border border-champagne-cream/60 p-3 shadow-2xl flex flex-col gap-1.5">
          <div className="flex items-center justify-between border-b border-on-glass-surface/15 pb-2 mb-0.5">
            <div>
              <p className="font-headline text-title-md text-champagne-cream">Bunawan Atelier</p>
              <p className="font-body text-label-sm text-on-glass-surface/80">
                {adminProfile.displayName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setProfileOpen(false)}
              aria-label="Tutup profil"
              className="w-6 h-6 rounded-full bg-on-glass-surface/15 flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[14px]">close</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setProfileOpen(false);
              navigate('map-nav');
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left hover:bg-light-primary-container/70 font-body text-label-lg"
          >
            <span className="material-symbols-outlined text-[17px] text-champagne-cream" aria-hidden="true">
              map
            </span>
            <span>Map &amp; Filter Tujuan</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setProfileOpen(false);
              navigate('map-nav', { navAutoStart: true });
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left hover:bg-light-primary-container/70 font-body text-label-lg"
          >
            <span className="material-symbols-outlined text-[17px] text-emerald-300" aria-hidden="true">
              navigation
            </span>
            <span>Navigasi Layar Penuh</span>
          </button>
          <div className="my-0.5 border-t border-on-glass-surface/15" />
          <button
            type="button"
            onClick={() => {
              setProfileOpen(false);
              navigate('live-streaming');
            }}
            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left hover:bg-light-primary-container/70 font-body text-label-lg"
          >
            <span className="inline-flex items-center gap-2">
              <span className="material-symbols-outlined text-[17px] text-rose-300" aria-hidden="true">
                live_tv
              </span>
              <span>Live Streaming TikTok</span>
            </span>
            {tiktokLiveSettings.isLiveNow && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-semibold">
                LIVE
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setProfileOpen(false);
              navigate('booking');
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left hover:bg-light-primary-container/70 font-body text-label-lg"
          >
            <span className="material-symbols-outlined text-[17px] text-champagne-cream" aria-hidden="true">
              calendar_month
            </span>
            <span>Booking Private Fitting</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setProfileOpen(false);
              navigate(isAdminAuthed ? 'admin' : 'login-admin');
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left hover:bg-light-primary-container/70 font-body text-label-lg"
          >
            <span className="material-symbols-outlined text-[17px] text-champagne-cream" aria-hidden="true">
              admin_panel_settings
            </span>
            <span>Panel Admin</span>
          </button>
        </div>
      )}

      {/* Mobile Notifications Popover (Public Updates Only: Produk Baru & Perjalanan Baru) */}
      {notifOpen && (
        <div className="md:hidden fixed top-[66px] right-3 z-50 w-72 rounded-xl bg-glass-surface/95 backdrop-blur-md border border-champagne-cream/60 p-3 shadow-2xl flex flex-col gap-2">
          <div className="flex items-center justify-between border-b border-on-glass-surface/15 pb-1.5 gap-2">
            <span className="font-body text-label-sm text-champagne-cream">
              Etalase &amp; Perjalanan Baru
            </span>
            <div className="flex items-center gap-1.5">
              {unreadPublicNotifCount > 0 && (
                <button
                  type="button"
                  onClick={markAllPublicNotificationsRead}
                  className="font-body text-[11px] text-champagne-cream/90 hover:underline"
                >
                  Tandai dibaca
                </button>
              )}
              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                aria-label="Tutup notifikasi"
                className="w-5 h-5 rounded-full bg-on-glass-surface/15 flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[13px]">close</span>
              </button>
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto flex flex-col gap-1.5 pr-0.5">
            {publicNotifications.length === 0 ? (
              <p className="font-body text-label-sm text-on-glass-surface/75 py-2 text-center">
                Belum ada pembaruan etalase atau perjalanan.
              </p>
            ) : (
              publicNotifications.slice(0, 8).map((item) => {
                const isRead = readPublicNotificationIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      markPublicNotificationRead(item.id);
                      setNotifOpen(false);
                      navigate(item.targetScreen, item.targetParams);
                    }}
                    className={`text-left p-2 rounded-lg transition-colors flex items-start gap-2 ${
                      isRead
                        ? 'bg-on-glass-surface/5 hover:bg-light-primary-container/50 opacity-80'
                        : 'bg-on-glass-surface/15 hover:bg-light-primary-container/70 border border-champagne-cream/35'
                    }`}
                  >
                    <span
                      className="material-symbols-outlined text-[16px] text-champagne-cream mt-0.5 shrink-0"
                      aria-hidden="true"
                    >
                      {item.type === 'new_product' ? 'shopping_bag' : 'flight_takeoff'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="font-body text-label-sm text-champagne-cream truncate">
                          {item.title}
                        </p>
                        {!isRead && (
                          <span className="w-1.5 h-1.5 rounded-full bg-champagne-cream shrink-0" />
                        )}
                      </div>
                      <p className="font-body text-[11px] text-on-glass-surface/90 line-clamp-2 mt-0.5">
                        {item.message}
                      </p>
                      <p className="font-body text-[10px] text-on-glass-surface/65 mt-0.5">
                        {item.createdAt}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Mobile Quick Navigation Drawer */}
      {quickMenuOpen && (
        <div className="md:hidden fixed top-[66px] right-3 z-50 w-52 rounded-xl bg-glass-surface/95 backdrop-blur-md border border-champagne-cream/60 p-2 shadow-2xl flex flex-col gap-1">
          <div className="flex items-center justify-between px-2 py-1 border-b border-on-glass-surface/15">
            <span className="font-body text-label-sm text-champagne-cream">Menu Pintasan</span>
            <button
              type="button"
              onClick={() => setQuickMenuOpen(false)}
              aria-label="Tutup menu"
              className="w-5 h-5 rounded-full bg-on-glass-surface/15 flex items-center justify-center text-on-glass-surface"
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              navigate('jastip');
            }}
            className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-on-glass-surface hover:bg-light-primary-container/70 font-body text-label-lg transition-colors duration-state-change text-left"
          >
            <span className="material-symbols-outlined text-[17px] text-champagne-cream" aria-hidden="true">
              flight_takeoff
            </span>
            <span>Pemesanan Jastip</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              navigate('mytrip');
            }}
            className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-on-glass-surface hover:bg-light-primary-container/70 font-body text-label-lg transition-colors duration-state-change text-left"
          >
            <span className="material-symbols-outlined text-[17px] text-champagne-cream" aria-hidden="true">
              map
            </span>
            <span>My Trip &amp; Jadwal</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              navigate('pemesan');
            }}
            className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-on-glass-surface hover:bg-light-primary-container/70 font-body text-label-lg transition-colors duration-state-change text-left"
          >
            <span className="material-symbols-outlined text-[17px] text-champagne-cream" aria-hidden="true">
              receipt_long
            </span>
            <span>Daftar Pemesan</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              navigate('live-streaming');
            }}
            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-on-glass-surface hover:bg-light-primary-container/70 font-body text-label-lg transition-colors duration-state-change text-left"
          >
            <span className="inline-flex items-center gap-2">
              <span className="material-symbols-outlined text-[17px] text-rose-300" aria-hidden="true">
                live_tv
              </span>
              <span>Live Streaming</span>
            </span>
            {tiktokLiveSettings.isLiveNow && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-semibold">
                LIVE
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              navigate('booking');
            }}
            className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-on-glass-surface hover:bg-light-primary-container/70 font-body text-label-lg transition-colors duration-state-change text-left"
          >
            <span className="material-symbols-outlined text-[17px] text-champagne-cream" aria-hidden="true">
              calendar_month
            </span>
            <span>Halaman Booking</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              navigate('my-diary');
            }}
            className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-on-glass-surface hover:bg-light-primary-container/70 font-body text-label-lg transition-colors duration-state-change text-left"
          >
            <span className="material-symbols-outlined text-[17px] text-champagne-cream" aria-hidden="true">
              auto_stories
            </span>
            <span>My Diary</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              navigate('kalender');
            }}
            className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-on-glass-surface hover:bg-light-primary-container/70 font-body text-label-lg transition-colors duration-state-change text-left"
          >
            <span className="material-symbols-outlined text-[17px] text-champagne-cream" aria-hidden="true">
              event_note
            </span>
            <span>Kalender &amp; Agenda</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              navigate('3d-showroom');
            }}
            className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-on-glass-surface hover:bg-light-primary-container/70 font-body text-label-lg transition-colors duration-state-change text-left"
          >
            <span className="material-symbols-outlined text-[17px] text-champagne-cream" aria-hidden="true">
              diamond
            </span>
            <span>High Value &amp; Branded</span>
          </button>
          {aiSettings.enabled && (
            <button
              type="button"
              {...myAiHold.bind}
              onClick={myAiHold.wrapClick(() => {
                setQuickMenuOpen(false);
                navigate('ai-assistant');
              })}
              title="Ketuk: Buka My AI · Tahan 3 detik: Standby Suara (ucapkan off/selesai untuk berhenti)"
              className={`relative overflow-hidden flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg font-body text-label-lg transition-all duration-state-change text-left select-none touch-none border ${
                myAiHold.isHolding
                  ? 'bg-pink-600/85 border-pink-300 text-white atelier-pink-neon-hold'
                  : aiStandbyActive && aiStandbySpeaking
                    ? 'bg-pink-600/90 border-pink-200 text-white atelier-pink-neon-speaking'
                    : aiStandbyActive
                      ? 'bg-pink-950/60 border-pink-400/75 text-pink-200 atelier-pink-neon-standby'
                      : 'border-transparent text-champagne-cream hover:bg-light-primary-container/70'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  {myAiHold.isHolding ? 'mic' : aiStandbyActive ? 'graphic_eq' : 'auto_awesome'}
                </span>
                <span>{aiSettings.assistantName}</span>
              </span>
              {myAiHold.isHolding ? (
                <span className="px-1.5 py-0.5 rounded-full bg-white/25 text-white text-[10px]">
                  {Math.max(1, Math.ceil((3000 * (100 - myAiHold.holdProgress)) / 100000))}d
                </span>
              ) : (
                aiStandbyActive && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      aiStandbySpeaking
                        ? 'bg-pink-300 text-pink-950 font-semibold'
                        : 'bg-pink-500/80 text-white'
                    }`}
                  >
                    {aiStandbySpeaking ? 'Bicara' : 'Standby'}
                  </span>
                )
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              navigate('download-apk');
            }}
            className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-emerald-300 hover:bg-light-primary-container/70 font-body text-label-lg transition-colors duration-state-change text-left"
          >
            <span className="material-symbols-outlined text-[17px] text-emerald-300" aria-hidden="true">
              install_mobile
            </span>
            <span>Install App &amp; APK</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              navigate(isAdminAuthed ? 'admin' : 'login-admin');
            }}
            className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-on-glass-surface hover:bg-light-primary-container/70 font-body text-label-lg transition-colors duration-state-change text-left"
          >
            <span className="material-symbols-outlined text-[17px] text-champagne-cream" aria-hidden="true">
              admin_panel_settings
            </span>
            <span>Dasbor Admin</span>
          </button>
        </div>
      )}

      {/* ==================== MOBILE STAGE (< md) ==================== */}
      <main className="md:hidden relative z-20 flex-1 w-full min-h-[400px] mt-[68px] mb-2">
        <div className="relative z-30 mx-2.5 mt-1.5 p-2.5 rounded-xl bg-glass-surface/45 backdrop-blur-[3px] border border-on-glass-surface/25 max-w-[156px] shadow-md">
          <h1 className="font-display text-[19px] leading-[23px] sm:text-[21px] sm:leading-[25px] font-bold italic text-champagne-cream drop-shadow-[0_2px_6px_rgba(36,16,24,0.85)] text-balance">
            Unleash Your Imagination
          </h1>
          <p className="font-body text-[11px] leading-tight font-medium text-on-glass-surface/95 mt-1 drop-shadow-sm truncate">
            {holidayVisualTheme
              ? holidayVisualTheme.fashionStyleName.split('·')[0].trim()
              : 'Shop · Explore · Enjoy'}
          </p>
          <button
            type="button"
            onClick={() => navigate('my-diary')}
            className="mt-2 cursor-pointer inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-champagne-cream/95 text-on-champagne-cream shadow-lg hover:opacity-95 active:scale-95 transition-transform duration-state-change whitespace-nowrap shrink-0"
          >
            <span className="font-body text-[11px] font-semibold leading-none">My Diary</span>
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </div>

        {/* Right-Side Mobile View Toggle (above Pakaian) */}
        <aside className="absolute right-2.5 top-[25%] flex flex-col gap-2 z-30">
          <button
            type="button"
            onClick={() => setLabelsVisible((v) => !v)}
            className={`w-11 py-1.5 rounded-lg backdrop-blur-md border flex flex-col items-center gap-0.5 text-on-glass-surface transition-colors duration-state-change ${
              labelsVisible
                ? 'bg-glass-surface/70 border-on-glass-surface/30 hover:bg-light-primary-container/80'
                : 'bg-light-primary-container/90 border-champagne-cream'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              visibility
            </span>
            <span className="font-body text-label-sm">View</span>
          </button>
        </aside>

        {/* Mobile My AI Button — tap to open chat, hold 3s to toggle always-standby voice */}
        {aiSettings.enabled && (
          <button
            type="button"
            {...myAiHold.bind}
            onClick={myAiHold.wrapClick(() => navigate('ai-assistant'))}
            aria-label={`Buka ${aiSettings.assistantName} atau tahan 3 detik untuk mode Standby Suara`}
            title="Ketuk: Buka My AI · Tahan 3 detik: Standby Suara Balqis"
            className={`absolute right-2.5 top-[53%] z-30 w-12 py-1.5 rounded-xl backdrop-blur-md border flex flex-col items-center gap-0.5 shadow-lg transition-all duration-state-change overflow-visible select-none touch-none ${
              myAiHold.isHolding
                ? 'bg-pink-600/90 border-pink-300 text-white scale-105 atelier-pink-neon-hold'
                : aiStandbyActive && aiStandbySpeaking
                  ? 'bg-pink-600/95 border-pink-200 text-white atelier-pink-neon-speaking'
                  : aiStandbyActive
                    ? 'bg-glass-surface/90 border-pink-400/80 text-pink-200 atelier-pink-neon-standby'
                    : 'bg-glass-surface/80 border-champagne-cream/60 text-champagne-cream hover:bg-light-primary-container/85'
            }`}
          >
            {(myAiHold.isHolding || (aiStandbyActive && aiStandbySpeaking)) && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-1.5 rounded-2xl border-2 border-pink-400/80 atelier-pink-neon-ring"
              />
            )}
            {myAiHold.isHolding && (
              <span className="pointer-events-none absolute bottom-0 left-0 right-0 h-1 overflow-hidden rounded-b-xl">
                <span
                  aria-hidden="true"
                  className={`block h-full bg-gradient-to-r from-pink-400 via-fuchsia-300 to-white transition-all duration-75 ${myAiHoldWidthClass}`}
                />
              </span>
            )}
            <div className="relative z-10 flex items-center justify-center">
              {aiStandbyActive && (
                <span
                  className={`absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full ${
                    aiStandbySpeaking
                      ? 'bg-pink-200 animate-ping'
                      : 'bg-pink-400 animate-pulse'
                  }`}
                  aria-hidden="true"
                />
              )}
              {aiStandbyActive && aiStandbySpeaking ? (
                <span className="inline-flex items-end gap-0.5 h-[18px] px-0.5" aria-hidden="true">
                  <span className="w-0.5 h-2.5 rounded-full bg-white atelier-pink-voice-bar" />
                  <span
                    className="w-0.5 h-4 rounded-full bg-pink-100 atelier-pink-voice-bar"
                    style={{ animationDelay: '0.16s' }}
                  />
                  <span
                    className="w-0.5 h-3 rounded-full bg-white atelier-pink-voice-bar"
                    style={{ animationDelay: '0.32s' }}
                  />
                </span>
              ) : (
                <span
                  className="material-symbols-outlined material-symbols-filled text-[18px]"
                  aria-hidden="true"
                >
                  {myAiHold.isHolding ? 'mic' : aiStandbyActive ? 'graphic_eq' : 'auto_awesome'}
                </span>
              )}
            </div>
            <span className="relative z-10 font-body text-[10px] leading-tight font-medium">
              {myAiHold.isHolding
                ? `${Math.max(1, Math.ceil((3000 * (100 - myAiHold.holdProgress)) / 100000))}d`
                : aiStandbyActive && aiStandbySpeaking
                  ? 'Bicara'
                  : aiStandbyActive
                    ? 'Standby'
                    : 'My AI'}
            </span>
          </button>
        )}

        {/* Mobile Interactive Object Hotspots */}
        <div
          className={`absolute inset-0 z-20 pointer-events-none transition-opacity duration-200 ${
            labelsVisible ? 'opacity-100' : 'opacity-20'
          }`}
        >
          {/* Aksesoris Lainnya — di depan topi tanpa menutupi objek wanita */}
          <button
            type="button"
            onClick={() => handleHotspot('wanita', 'topi')}
            aria-label="Pilih Aksesoris Lainnya"
            className="pointer-events-auto absolute top-[3%] right-3 flex items-center gap-1.5 group whitespace-nowrap"
          >
            <span className="w-8 h-8 rounded-full bg-glass-surface/85 backdrop-blur-md border-2 border-champagne-cream shadow-lg overflow-hidden p-0.5 group-hover:scale-105 transition-transform shrink-0">
              <AtelierImage
                src={newestProductsByCat['aksesori-kepala'][0]?.img || IMAGES.sunhat}
                alt="Aksesoris Lainnya"
                className="w-full h-full rounded-full object-cover"
              />
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-glass-surface/85 backdrop-blur-md border border-on-glass-surface/35 font-body text-[11px] text-on-glass-surface shadow-md">
              Aksesoris Lainnya ›
            </span>
          </button>

          {/* Kecantikan — di depan wajah tanpa menutupi wajah */}
          <button
            type="button"
            onClick={() => handleHotspot('wanita', 'kecantikan')}
            aria-label="Pilih Kecantikan"
            className="pointer-events-auto absolute top-[14%] right-3 flex items-center gap-1 group whitespace-nowrap"
          >
            <span className="w-8 h-8 rounded-full bg-glass-surface/80 backdrop-blur-md border border-on-glass-surface/50 shadow-md overflow-hidden p-0.5 group-hover:scale-105 transition-transform shrink-0">
              <AtelierImage
                src={newestProductsByCat.kecantikan[0]?.img || IMAGES.beauty}
                alt="Kecantikan"
                className="w-full h-full rounded-full object-cover"
              />
            </span>
            <span className="px-2 py-0.5 rounded-full bg-glass-surface/85 font-body text-[11px] text-on-glass-surface">
              Kecantikan
            </span>
          </button>

          {/* Pakaian */}
          <button
            type="button"
            onClick={() => handleHotspot('wanita', 'pakaian')}
            aria-label="Pilih Pakaian"
            className="pointer-events-auto absolute top-[40%] right-3 flex items-center gap-1 group whitespace-nowrap"
          >
            <span className="w-8 h-8 rounded-full bg-glass-surface/80 backdrop-blur-md border border-on-glass-surface/50 shadow-md overflow-hidden p-0.5 group-hover:scale-105 transition-transform shrink-0">
              <AtelierImage
                src={newestProductsByCat.pakaian[0]?.img || IMAGES.dress}
                alt="Pakaian"
                className="w-full h-full rounded-full object-cover"
              />
            </span>
            <span className="px-2 py-0.5 rounded-full bg-glass-surface/85 font-body text-[11px] text-on-glass-surface">
              Pakaian
            </span>
          </button>

          {/* Tas — digeser ke kanan jauh tanpa bertumpuk dengan Pakaian atau My AI */}
          <button
            type="button"
            onClick={() => handleHotspot('wanita', 'tas')}
            aria-label="Pilih Tas"
            className="pointer-events-auto absolute top-[50%] right-16 flex items-center gap-1 group whitespace-nowrap"
          >
            <span className="w-8 h-8 rounded-full bg-glass-surface/80 backdrop-blur-md border border-on-glass-surface/50 shadow-md overflow-hidden p-0.5 group-hover:scale-105 transition-transform shrink-0">
              <AtelierImage
                src={newestProductsByCat.tas[0]?.img || IMAGES.bag}
                alt="Tas"
                className="w-full h-full rounded-full object-cover"
              />
            </span>
            <span className="px-2 py-0.5 rounded-full bg-glass-surface/80 font-body text-[11px] text-on-glass-surface">
              Tas
            </span>
          </button>

          {/* Sepatu */}
          <button
            type="button"
            onClick={() => handleHotspot('wanita', 'sepatu')}
            aria-label="Pilih Sepatu"
            className="pointer-events-auto absolute top-[70%] right-4 flex items-center gap-1 group whitespace-nowrap"
          >
            <span className="w-8 h-8 rounded-full bg-glass-surface/80 backdrop-blur-md border border-on-glass-surface/50 shadow-md overflow-hidden p-0.5 group-hover:scale-105 transition-transform shrink-0">
              <AtelierImage
                src={newestProductsByCat.sepatu[0]?.img || IMAGES.heels}
                alt="Sepatu"
                className="w-full h-full rounded-full object-cover"
              />
            </span>
            <span className="px-2 py-0.5 rounded-full bg-glass-surface/85 font-body text-[11px] text-on-glass-surface">
              Sepatu
            </span>
          </button>

          {/* Non-overlapping Bottom Row for Theme-Matched Cake + Little Pony */}
          <div className="absolute bottom-2.5 inset-x-3 flex items-end justify-between gap-2 pointer-events-none">
            <button
              type="button"
              onClick={() => handleHotspot('cake', 'cake')}
              aria-label={`Lihat ${activeCakeTitle}`}
              style={{ borderColor: activeCompanionAccentHex }}
              className="pointer-events-auto -translate-y-11 inline-flex items-center gap-2 p-1.5 pr-2.5 rounded-xl bg-glass-surface/88 backdrop-blur-md border text-on-glass-surface shadow-xl hover:bg-light-primary-container/85 transition-colors duration-state-change max-w-[168px] text-left shrink-0"
            >
              <div
                className="relative w-9 h-9 rounded-lg overflow-hidden border shrink-0"
                style={{ borderColor: activeCompanionAccentHex }}
              >
                <AtelierImage
                  src={activeCakeImg}
                  alt={activeCakeTitle}
                  className="w-full h-full object-cover"
                />
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: activeCompanionPrimaryHex }}
                  className="absolute bottom-0.5 right-0.5 w-2 h-2 rounded-full border border-white/80"
                />
              </div>
              <div className="min-w-0 leading-tight">
                <span className="font-body text-[9px] uppercase tracking-wider text-champagne-cream block">
                  Food &amp; Cake ›
                </span>
                <span className="font-body text-[11px] font-semibold text-on-glass-surface truncate block">
                  {activeCakeTitle}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleHotspot('pony', 'pony')}
              aria-label={`Lihat ${activePonyTitle}`}
              style={{ borderColor: activeCompanionAccentHex }}
              className="pointer-events-auto inline-flex items-center gap-2 p-1.5 pr-2.5 rounded-xl bg-glass-surface/88 backdrop-blur-md border text-on-glass-surface shadow-xl hover:bg-light-primary-container/85 transition-colors duration-state-change max-w-[168px] text-left shrink-0"
            >
              <div
                className="relative w-9 h-9 rounded-lg overflow-hidden border shrink-0"
                style={{ borderColor: activeCompanionAccentHex }}
              >
                <AtelierImage
                  src={activePonyImg}
                  alt={activePonyTitle}
                  className="w-full h-full object-cover"
                />
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: activeCompanionPrimaryHex }}
                  className="absolute bottom-0.5 right-0.5 w-2 h-2 rounded-full border border-white/80"
                />
              </div>
              <div className="min-w-0 leading-tight">
                <span className="font-body text-[9px] uppercase tracking-wider text-champagne-cream block">
                  Little Pony ›
                </span>
                <span className="font-body text-[11px] font-semibold text-on-glass-surface truncate block">
                  {activePonyTitle}
                </span>
              </div>
            </button>
          </div>
        </div>
      </main>

      {/* Mobile Topmost New Product Preview Overlay (Always at very top, above header, hero & menu buttons) */}
      {radialMeta && (
        <>
          <button
            type="button"
            aria-label="Tutup pratinjau produk terbaru"
            onClick={() => setActiveRadial(null)}
            className="md:hidden fixed inset-0 z-[65] bg-glass-surface/40 backdrop-blur-[2px]"
          />
          <div
            role="dialog"
            aria-label={`Produk Terbaru ${radialMeta.title}`}
            className="md:hidden fixed top-[calc(env(safe-area-inset-top,0px)+10px)] inset-x-3 z-[70] p-3.5 rounded-2xl bg-glass-surface/98 backdrop-blur-md border border-champagne-cream/80 shadow-2xl max-w-md mx-auto max-h-[calc(100dvh-96px)] flex flex-col"
          >
            <div className="flex items-center justify-between gap-2 mb-2.5 pb-2 border-b border-on-glass-surface/15 shrink-0">
              <div className="min-w-0">
                <p className="font-body text-[10px] text-champagne-cream/90 uppercase tracking-wider">
                  Produk Terbaru
                </p>
                <span className="font-body text-title-md text-champagne-cream truncate block">
                  {radialMeta.title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveRadial(null)}
                aria-label="Tutup sub-menu"
                className="w-7 h-7 rounded-full bg-on-glass-surface/20 flex items-center justify-center text-on-glass-surface hover:bg-on-glass-surface/30 shrink-0"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            {(activeRadial === 'cake' || activeRadial === 'pony') && (
              <div className="mb-2.5 p-2 rounded-xl bg-on-glass-surface/10 border border-champagne-cream/40 flex items-center gap-2.5 shrink-0">
                <AtelierImage
                  src={activeRadial === 'cake' ? activeCakeImg : activePonyImg}
                  alt={activeRadial === 'cake' ? activeCakeTitle : activePonyTitle}
                  className="w-11 h-11 rounded-lg object-cover border border-champagne-cream/70 shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-body text-[11px] font-semibold text-champagne-cream truncate">
                    {activeRadial === 'cake' ? activeCakeTitle : activePonyTitle}
                  </p>
                  <p className="font-body text-[10px] text-on-glass-surface/85 line-clamp-2 leading-snug">
                    {activeRadial === 'cake' ? activeCakeDesc : activePonyDesc}
                  </p>
                </div>
              </div>
            )}
            {radialProducts.length === 0 ? (
              <p className="font-body text-label-sm text-on-glass-surface/80 py-4 text-center">
                Belum ada produk di kategori {radialMeta.title}.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 overflow-y-auto pr-0.5 flex-1">
                {radialProducts.slice(0, 4).map((prod, idx) => (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => {
                      setActiveRadial(null);
                      navigate('detail', { productId: prod.id });
                    }}
                    className="flex flex-col items-start gap-1 p-1.5 rounded-lg bg-on-glass-surface/10 hover:bg-light-primary-container/70 border border-on-glass-surface/15 transition-colors duration-state-change text-left"
                  >
                    <div className="relative w-full aspect-square rounded-md overflow-hidden border border-champagne-cream/50 bg-black/20 flex items-center justify-center p-1">
                      <AtelierImage
                        src={prod.img}
                        alt={prod.name}
                        className={`${getFrameScaleClass(prod.photoScaleMode)} rounded-sm`}
                      />
                      {idx === 0 && (
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[9px] font-semibold">
                          Terbaru
                        </span>
                      )}
                    </div>
                    <span className="font-body text-label-sm text-on-glass-surface line-clamp-1 w-full">
                      {prod.name}
                    </span>
                    <span className="font-body text-[11px] text-champagne-cream font-semibold tabular-nums">
                      {formatRp(prod.price)}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                const cat = radialMeta.catId;
                setActiveRadial(null);
                navigate('etalase', { cat });
              }}
              className="mt-2.5 w-full py-2 px-3 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1 hover:opacity-95 shrink-0"
            >
              <span>Lihat Semua ({radialProducts.length})</span>
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
        </>
      )}

      {/* ==================== TABLET & DESKTOP STAGE ==================== */}
      <main className="hidden md:grid relative z-20 flex-1 w-full max-w-7xl mx-auto px-5 lg:px-8 py-4 lg:py-7 grid-cols-12 items-center gap-4 lg:gap-8">
        {/* Left Editorial Hero Card */}
        <section
          aria-label="Bunawan Atelier Hero"
          className="col-span-5 xl:col-span-4 p-4 lg:p-7 rounded-xl bg-glass-surface/45 backdrop-blur-sm border border-on-glass-surface/25 shadow-2xl flex flex-col gap-3 lg:gap-4"
        >
          <p className="font-body text-label-sm text-champagne-cream tracking-wide drop-shadow-sm">
            {holidayVisualTheme && activeHolidayCelebration
              ? `${activeHolidayCelebration.holidayName} · ${holidayVisualTheme.fashionStyleName}`
              : 'Koleksi Kurasi · Jastip Resmi · Atelier Boutique'}
          </p>

          <h1 className="font-display text-[24px] leading-[30px] lg:text-display-lg italic text-champagne-cream drop-shadow-[0_2px_8px_rgba(36,16,24,0.8)] text-balance">
            Unleash Your Imagination
          </h1>

          <p className="font-body text-label-lg lg:text-body-md text-on-glass-surface/95 drop-shadow-sm text-pretty">
            Jelajahi etalase interaktif Bunawan Atelier, koleksi preloved terkurasi, jasa titip ke Mancanegara, hingga ruang hiburan streaming.
          </p>

          {/* Quick Product Search */}
          <form
            onSubmit={handleSearchSubmit}
            className="flex items-center gap-2 px-3.5 lg:px-4 py-1.5 lg:py-2 rounded-full bg-glass-surface/75 border border-on-glass-surface/30 focus-within:border-champagne-cream transition-colors"
          >
            <span
              className="material-symbols-outlined text-[18px] text-champagne-cream/90 shrink-0"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari produk atelier, tas, gaun..."
              className="w-full min-w-0 bg-transparent border-none p-0 font-body text-label-sm lg:text-label-lg text-on-glass-surface placeholder:text-on-glass-surface/70 focus:outline-none focus:ring-0"
            />
            <button
              type="submit"
              className="px-2.5 lg:px-3 py-1 rounded-full bg-light-primary-container text-on-glass-surface font-body text-label-sm whitespace-nowrap shrink-0 hover:bg-light-primary transition-colors"
            >
              Cari
            </button>
          </form>

          {/* Hero Primary & Secondary Actions */}
          <div className="flex flex-wrap items-center gap-2.5 lg:gap-3 pt-1">
            <button
              type="button"
              onClick={() => navigate('etalase', { cat: 'all' })}
              className="inline-flex items-center gap-1.5 lg:gap-2 px-4 lg:px-6 py-2 lg:py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream shadow-lg hover:opacity-95 transition-opacity duration-state-change whitespace-nowrap shrink-0"
            >
              <span className="font-body text-label-sm lg:text-label-lg">Start Shopping</span>
              <span className="material-symbols-outlined text-[16px] lg:text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
            <button
              type="button"
              onClick={() => navigate('mytrip')}
              className="inline-flex items-center gap-1.5 lg:gap-2 px-4 lg:px-5 py-2 lg:py-2.5 rounded-full bg-glass-surface/80 border border-champagne-cream/60 text-on-glass-surface font-body text-label-sm lg:text-label-lg hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              <span
                className="material-symbols-outlined text-[16px] lg:text-[18px] text-champagne-cream"
                aria-hidden="true"
              >
                map
              </span>
              <span>Lihat My Trip</span>
            </button>
          </div>

          {/* Quiet Inline Quick Access Links */}
          <div className="flex flex-wrap items-center gap-2 lg:gap-3 pt-2.5 lg:pt-3 border-t border-on-glass-surface/15 font-body text-[11px] lg:text-label-sm text-on-glass-surface/85">
            <button
              type="button"
              onClick={() => navigate('booking')}
              className="hover:text-champagne-cream transition-colors inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                calendar_month
              </span>
              <span>Booking Fitting</span>
            </button>
            <span aria-hidden="true" className="text-on-glass-surface/40">
              ·
            </span>
            <button
              type="button"
              onClick={() => navigate('pemesan')}
              className="hover:text-champagne-cream transition-colors inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                receipt_long
              </span>
              <span>Daftar Pemesan</span>
            </button>
            <span aria-hidden="true" className="text-on-glass-surface/40">
              ·
            </span>
            <button
              type="button"
              onClick={() => navigate('komentar')}
              className="hover:text-champagne-cream transition-colors inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                forum
              </span>
              <span>Komentar Showcase</span>
            </button>
            <span aria-hidden="true" className="text-on-glass-surface/40">
              ·
            </span>
            <button
              type="button"
              onClick={() => navigate('my-diary')}
              className="hover:text-champagne-cream transition-colors inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                auto_stories
              </span>
              <span>My Diary</span>
            </button>
            <span aria-hidden="true" className="text-on-glass-surface/40">
              ·
            </span>
            <button
              type="button"
              onClick={() => navigate('kalender')}
              className="hover:text-champagne-cream transition-colors inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                event_note
              </span>
              <span>Kalender</span>
            </button>
            <span aria-hidden="true" className="text-on-glass-surface/40">
              ·
            </span>
            <button
              type="button"
              onClick={() => navigate('3d-showroom')}
              className="hover:text-champagne-cream transition-colors inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                diamond
              </span>
              <span>High Value &amp; Branded</span>
            </button>
            {aiSettings.enabled && (
              <>
                <span aria-hidden="true" className="text-on-glass-surface/40">
                  ·
                </span>
                <button
                  type="button"
                  {...myAiHold.bind}
                  onClick={myAiHold.wrapClick(() => navigate('ai-assistant'))}
                  title="Ketuk: Buka My AI · Tahan 3 detik: Standby Suara"
                  className="text-champagne-cream hover:underline transition-colors inline-flex items-center gap-1 whitespace-nowrap select-none touch-none"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    {aiStandbyActive ? 'graphic_eq' : 'auto_awesome'}
                  </span>
                  <span>{aiStandbyActive ? `${aiSettings.assistantName} (Standby)` : aiSettings.assistantName}</span>
                </button>
              </>
            )}
            <span aria-hidden="true" className="text-on-glass-surface/40">
              ·
            </span>
            <button
              type="button"
              onClick={() => navigate('download-apk')}
              className="text-emerald-300 hover:underline transition-colors inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                android
              </span>
              <span>Download APK</span>
            </button>
          </div>
        </section>

        {/* Right Interactive Hotspots Stage */}
        <div className="col-span-7 xl:col-span-8 relative h-[440px] lg:h-[540px] flex items-center justify-center">
          {/* Tablet & Desktop Stage View Toggle */}
          <button
            type="button"
            onClick={() => setLabelsVisible((v) => !v)}
            className={`absolute top-0 right-0 z-30 inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-1 lg:py-1.5 rounded-full backdrop-blur-md border font-body text-[11px] lg:text-label-sm transition-colors duration-state-change whitespace-nowrap shrink-0 ${
              labelsVisible
                ? 'bg-glass-surface/75 border-on-glass-surface/30 text-on-glass-surface hover:bg-light-primary-container/80'
                : 'bg-light-primary-container border-champagne-cream text-on-glass-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[15px] lg:text-[16px]" aria-hidden="true">
              visibility
            </span>
            <span>{labelsVisible ? 'Sembunyikan Label' : 'Tampilkan Label'}</span>
          </button>

          <div
            className={`absolute inset-0 transition-opacity duration-200 ${
              labelsVisible ? 'opacity-100' : 'opacity-20'
            }`}
          >
            {/* Aksesoris Lainnya — di samping topi tanpa menutupi objek wanita */}
            <button
              type="button"
              onClick={() => handleHotspot('wanita', 'topi')}
              className="absolute top-[8%] right-2 lg:right-4 flex items-center gap-1.5 lg:gap-2 group whitespace-nowrap"
            >
              <span className="w-8 h-8 lg:w-10 lg:h-10 rounded-full bg-glass-surface/85 border-2 border-champagne-cream shadow-lg overflow-hidden p-0.5 group-hover:scale-105 transition-transform shrink-0">
                <AtelierImage
                  src={newestProductsByCat['aksesori-kepala'][0]?.img || IMAGES.sunhat}
                  alt="Aksesoris Lainnya"
                  className="w-full h-full rounded-full object-cover"
                />
              </span>
              <span className="px-2.5 lg:px-3 py-0.5 lg:py-1 rounded-full bg-glass-surface/85 border border-on-glass-surface/35 font-body text-[11px] lg:text-label-lg text-on-glass-surface shadow-md">
                Aksesoris Lainnya ›
              </span>
            </button>

            {/* Kecantikan — di pinggir kanan tanpa menutupi wajah wanita */}
            <button
              type="button"
              onClick={() => handleHotspot('wanita', 'kecantikan')}
              className="absolute top-[22%] right-1 lg:right-3 flex items-center gap-1.5 lg:gap-2 group whitespace-nowrap"
            >
              <span className="w-8 h-8 lg:w-10 lg:h-10 rounded-full bg-glass-surface/85 border border-on-glass-surface/60 shadow-lg overflow-hidden p-0.5 group-hover:scale-105 transition-transform shrink-0">
                <AtelierImage
                  src={newestProductsByCat.kecantikan[0]?.img || IMAGES.beauty}
                  alt="Kecantikan"
                  className="w-full h-full rounded-full object-cover"
                />
              </span>
              <span className="px-2.5 lg:px-3 py-0.5 lg:py-1 rounded-full bg-glass-surface/85 font-body text-[11px] lg:text-label-sm text-on-glass-surface">
                Kecantikan
              </span>
            </button>

            {/* Pakaian & Gaun — di samping kanan tanpa menutupi wanita */}
            <button
              type="button"
              onClick={() => handleHotspot('wanita', 'pakaian')}
              className="absolute top-[38%] right-1 lg:right-3 flex items-center gap-1.5 lg:gap-2 group whitespace-nowrap"
            >
              <span className="w-8 h-8 lg:w-10 lg:h-10 rounded-full bg-glass-surface/85 border border-on-glass-surface/60 shadow-lg overflow-hidden p-0.5 group-hover:scale-105 transition-transform shrink-0">
                <AtelierImage
                  src={newestProductsByCat.pakaian[0]?.img || IMAGES.dress}
                  alt="Pakaian & Gaun"
                  className="w-full h-full rounded-full object-cover"
                />
              </span>
              <span className="px-2.5 lg:px-3 py-0.5 lg:py-1 rounded-full bg-glass-surface/85 font-body text-[11px] lg:text-label-sm text-on-glass-surface">
                Pakaian &amp; Gaun
              </span>
            </button>

            {/* Tas & Clutch — di ujung kanan sejajar dengan hotspot kanan lainnya */}
            <button
              type="button"
              onClick={() => handleHotspot('wanita', 'tas')}
              className="absolute top-[54%] right-1 lg:right-3 flex items-center gap-1.5 lg:gap-2 group whitespace-nowrap"
            >
              <span className="w-8 h-8 lg:w-10 lg:h-10 rounded-full bg-glass-surface/85 border border-on-glass-surface/60 shadow-lg overflow-hidden p-0.5 group-hover:scale-105 transition-transform shrink-0">
                <AtelierImage
                  src={newestProductsByCat.tas[0]?.img || IMAGES.bag}
                  alt="Tas & Clutch"
                  className="w-full h-full rounded-full object-cover"
                />
              </span>
              <span className="px-2.5 lg:px-3 py-0.5 lg:py-1 rounded-full bg-glass-surface/85 font-body text-[11px] lg:text-label-sm text-on-glass-surface">
                Tas &amp; Clutch
              </span>
            </button>

            {/* Sepatu */}
            <button
              type="button"
              onClick={() => handleHotspot('wanita', 'sepatu')}
              className="absolute top-[68%] right-2 lg:right-4 flex items-center gap-1.5 lg:gap-2 group whitespace-nowrap"
            >
              <span className="w-8 h-8 lg:w-10 lg:h-10 rounded-full bg-glass-surface/85 border border-on-glass-surface/60 shadow-lg overflow-hidden p-0.5 group-hover:scale-105 transition-transform shrink-0">
                <AtelierImage
                  src={newestProductsByCat.sepatu[0]?.img || IMAGES.heels}
                  alt="Sepatu"
                  className="w-full h-full rounded-full object-cover"
                />
              </span>
              <span className="px-2.5 lg:px-3 py-0.5 lg:py-1 rounded-full bg-glass-surface/85 font-body text-[11px] lg:text-label-sm text-on-glass-surface">
                Sepatu &amp; Heels
              </span>
            </button>

            {/* Non-overlapping Bottom Row for Theme-Matched Cake + Little Pony */}
            <div className="absolute bottom-3 inset-x-4 flex items-end justify-between gap-3 pointer-events-none">
              <button
                type="button"
                onClick={() => handleHotspot('cake', 'cake')}
                aria-label={`Lihat ${activeCakeTitle}`}
                style={{ borderColor: activeCompanionAccentHex }}
                className="pointer-events-auto -translate-y-12 md:-translate-y-16 lg:-translate-y-36 xl:-translate-y-44 -translate-x-1 lg:-translate-x-2 inline-flex items-center gap-2.5 p-2 pr-3 rounded-xl bg-glass-surface/88 backdrop-blur-md border text-on-glass-surface shadow-2xl hover:bg-light-primary-container/90 transition-colors max-w-[230px] text-left shrink-0"
              >
                <div
                  className="relative w-11 h-11 lg:w-12 lg:h-12 rounded-lg overflow-hidden border shrink-0"
                  style={{ borderColor: activeCompanionAccentHex }}
                >
                  <AtelierImage
                    src={activeCakeImg}
                    alt={activeCakeTitle}
                    className="w-full h-full object-cover"
                  />
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: activeCompanionPrimaryHex }}
                    className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full border border-white/85"
                  />
                </div>
                <div className="min-w-0">
                  <span className="font-body text-[10px] uppercase tracking-wider text-champagne-cream block">
                    Food &amp; Cake ›
                  </span>
                  <span className="font-body text-label-sm font-semibold text-on-glass-surface truncate block">
                    {activeCakeTitle}
                  </span>
                  <span className="font-body text-[10px] text-on-glass-surface/80 line-clamp-1 block">
                    {activeCakeDesc}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleHotspot('pony', 'pony')}
                aria-label={`Lihat ${activePonyTitle}`}
                style={{ borderColor: activeCompanionAccentHex }}
                className="pointer-events-auto -translate-x-2 md:-translate-x-4 lg:-translate-x-32 xl:-translate-x-52 inline-flex items-center gap-2.5 p-2 pr-3 rounded-xl bg-glass-surface/88 backdrop-blur-md border text-on-glass-surface shadow-2xl hover:bg-light-primary-container/90 transition-colors max-w-[230px] text-left shrink-0"
              >
                <div
                  className="relative w-11 h-11 lg:w-12 lg:h-12 rounded-lg overflow-hidden border shrink-0"
                  style={{ borderColor: activeCompanionAccentHex }}
                >
                  <AtelierImage
                    src={activePonyImg}
                    alt={activePonyTitle}
                    className="w-full h-full object-cover"
                  />
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: activeCompanionPrimaryHex }}
                    className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full border border-white/85"
                  />
                </div>
                <div className="min-w-0">
                  <span className="font-body text-[10px] uppercase tracking-wider text-champagne-cream block">
                    Little Pony ›
                  </span>
                  <span className="font-body text-label-sm font-semibold text-on-glass-surface truncate block">
                    {activePonyTitle}
                  </span>
                  <span className="font-body text-[10px] text-on-glass-surface/80 line-clamp-1 block">
                    {activePonyDesc}
                  </span>
                </div>
              </button>
            </div>
          </div>

          {/* Desktop Circular Sub-Menu Floating Card (Produk Terbaru Kategori) */}
          {radialMeta && (
            <div className="absolute right-3 lg:right-4 top-12 lg:top-14 z-40 w-72 lg:w-80 p-3.5 lg:p-4 rounded-xl bg-glass-surface/95 backdrop-blur-md border border-champagne-cream/70 shadow-2xl">
              <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-on-glass-surface/15">
                <div className="min-w-0">
                  <p className="font-body text-[10px] text-champagne-cream/90 uppercase tracking-wider">
                    Produk Terbaru
                  </p>
                  <span className="font-body text-title-md text-champagne-cream truncate block">
                    {radialMeta.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveRadial(null)}
                  aria-label="Tutup sub-menu"
                  className="w-6 h-6 rounded-full bg-on-glass-surface/20 flex items-center justify-center text-on-glass-surface hover:bg-on-glass-surface/30 shrink-0"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
              {(activeRadial === 'cake' || activeRadial === 'pony') && (
                <div className="mb-2.5 p-2 rounded-lg bg-on-glass-surface/10 border border-champagne-cream/40 flex items-center gap-2.5">
                  <AtelierImage
                    src={activeRadial === 'cake' ? activeCakeImg : activePonyImg}
                    alt={activeRadial === 'cake' ? activeCakeTitle : activePonyTitle}
                    className="w-11 h-11 rounded-md object-cover border border-champagne-cream/70 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-body text-[11px] font-semibold text-champagne-cream truncate">
                      {activeRadial === 'cake' ? activeCakeTitle : activePonyTitle}
                    </p>
                    <p className="font-body text-[10px] text-on-glass-surface/85 line-clamp-2 leading-snug">
                      {activeRadial === 'cake' ? activeCakeDesc : activePonyDesc}
                    </p>
                  </div>
                </div>
              )}
              {radialProducts.length === 0 ? (
                <p className="font-body text-label-sm text-on-glass-surface/80 py-4 text-center">
                  Belum ada produk di kategori {radialMeta.title}.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 max-h-[300px] overflow-y-auto pr-0.5">
                  {radialProducts.slice(0, 4).map((prod, idx) => (
                    <button
                      key={prod.id}
                      type="button"
                      onClick={() => {
                        setActiveRadial(null);
                        navigate('detail', { productId: prod.id });
                      }}
                      className="flex flex-col items-start gap-1.5 p-2 rounded-lg bg-on-glass-surface/10 hover:bg-light-primary-container/70 border border-on-glass-surface/15 transition-colors duration-state-change text-left"
                    >
                      <div className="relative w-full aspect-square rounded-md overflow-hidden border border-champagne-cream/55 bg-black/20 flex items-center justify-center p-1">
                        <AtelierImage
                          src={prod.img}
                          alt={prod.name}
                          className={`${getFrameScaleClass(prod.photoScaleMode)} rounded-sm`}
                        />
                        {idx === 0 && (
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[9px] font-semibold">
                            Terbaru
                          </span>
                        )}
                      </div>
                      <span className="font-body text-label-sm text-on-glass-surface line-clamp-1 w-full">
                        {prod.name}
                      </span>
                      <span className="font-body text-[11px] text-champagne-cream font-semibold tabular-nums">
                        {formatRp(prod.price)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  const cat = radialMeta.catId;
                  setActiveRadial(null);
                  navigate('etalase', { cat });
                }}
                className="mt-3 w-full py-2 px-3 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95"
              >
                <span>Lihat Semua {radialMeta.title} ({radialProducts.length})</span>
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          )}
        </div>
      </main>

      {/* ==================== BOTTOM HOT CATEGORIES DOCK ==================== */}
      <footer className="relative z-30 w-full max-w-7xl mx-auto px-3 md:px-5 lg:px-8 pb-[calc(env(safe-area-inset-bottom,0px)+8px)] md:pb-4 lg:pb-5 flex flex-col gap-2">
        {/* Auto-Slide-Hide Left / Slide-Open Right Container */}
        <div
          onMouseEnter={() => setHotCatsPaused(true)}
          onMouseLeave={() => {
            setHotCatsPaused(false);
            bumpHotCatsActivity();
          }}
          onTouchStart={handleHotCatsTouchStart}
          onTouchEnd={handleHotCatsTouchEnd}
          className="relative w-full overflow-hidden flex flex-col items-start"
        >
          {/* Left-Corner Handle Tab when Hot Categories Slid Left (Hidden) */}
          <div
            className={`transition-all duration-500 ease-out ${
              !hotCatsOpen
                ? 'translate-x-0 opacity-100 max-h-14 pointer-events-auto'
                : '-translate-x-full opacity-0 max-h-0 pointer-events-none overflow-hidden'
            }`}
            aria-hidden={hotCatsOpen}
          >
            <button
              type="button"
              onClick={() => {
                setHotCatsOpen(true);
                bumpHotCatsActivity();
              }}
              aria-label="Buka Hot Categories ke kanan"
              title="Hot Categories"
              className="w-10 h-10 rounded-r-full rounded-l-lg bg-glass-surface/90 backdrop-blur-md border border-champagne-cream/55 text-champagne-cream shadow-xl hover:bg-light-primary-container transition-colors flex items-center justify-center"
            >
              <span
                className="material-symbols-outlined material-symbols-filled text-[20px]"
                aria-hidden="true"
              >
                local_fire_department
              </span>
            </button>
          </div>

          {/* Expandable / Slide-Right Open Hot Categories Bar */}
          <div
            className={`w-full transition-all duration-500 ease-out origin-left ${
              hotCatsOpen
                ? 'translate-x-0 opacity-100 max-h-[260px] pointer-events-auto'
                : '-translate-x-full opacity-0 max-h-0 pointer-events-none overflow-hidden'
            }`}
            aria-hidden={!hotCatsOpen}
          >
            {/* Tablet & Desktop Hot Categories Bar */}
            <section
              aria-label="Hot Categories Desktop"
              className="hidden md:flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 lg:gap-3 rounded-xl bg-glass-surface/85 backdrop-blur-md border border-on-glass-surface/25 px-3.5 lg:px-4 py-2.5 shadow-2xl"
            >
              <div className="flex items-center justify-between lg:justify-start gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  <span
                    className="material-symbols-outlined material-symbols-filled text-[18px] text-champagne-cream"
                    aria-hidden="true"
                  >
                    local_fire_department
                  </span>
                  <div className="leading-tight">
                    <h2 className="font-body text-title-md text-on-glass-surface leading-tight">
                      Hot Categories
                    </h2>
                    <span className="font-body text-[11px] text-champagne-cream">
                      {currentMenu.badge}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 p-1 rounded-lg bg-on-glass-surface/10">
                  {(['wanita', 'cake', 'pony'] as ObjectKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setActiveObject(key);
                        setActiveRadial(null);
                        bumpHotCatsActivity();
                      }}
                      className={`px-2.5 py-1 rounded-md font-body text-[11px] transition-colors whitespace-nowrap shrink-0 ${
                        activeObject === key
                          ? 'bg-champagne-cream text-on-champagne-cream font-semibold'
                          : 'text-on-glass-surface/80 hover:text-on-glass-surface'
                      }`}
                    >
                      {OBJECT_MENUS[key].shortTab}
                    </button>
                  ))}
                </div>
              </div>

              <div
                onScroll={bumpHotCatsActivity}
                className="flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar"
              >
                {currentMenu.categories.map((cat) => {
                  const themedCatImg =
                    cat.id === 'food-cake'
                      ? activeCakeImg
                      : cat.id === 'jastip-pony'
                        ? activePonyImg
                        : newestProductsByCat[cat.id]?.[0]?.img || cat.img;
                  const themedCatTitle =
                    cat.id === 'food-cake'
                      ? activeCakeTitle
                      : cat.id === 'jastip-pony'
                        ? activePonyTitle
                        : cat.label;
                  return (
                    <button
                      key={`${cat.id}-${cat.label}`}
                      type="button"
                      onClick={() => navigate('etalase', { cat: cat.id })}
                      title={themedCatTitle}
                      className="shrink-0 inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-glass-surface/75 border border-on-glass-surface/30 text-on-glass-surface hover:border-champagne-cream transition-colors duration-state-change"
                    >
                      <AtelierImage
                        src={themedCatImg}
                        alt={themedCatTitle}
                        className="w-7 h-7 rounded-sm object-cover shrink-0"
                      />
                      <span className="font-body text-label-sm lg:text-label-lg whitespace-nowrap">
                        {cat.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="self-end lg:self-auto flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate('etalase', { cat: currentMenu.seeAllCat })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm lg:text-label-lg hover:opacity-95 whitespace-nowrap"
                >
                  <span>Lihat Semua</span>
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setHotCatsOpen(false)}
                  aria-label="Sembunyikan Hot Categories ke pojok kiri"
                  title="Sembunyikan ke kiri"
                  className="w-8 h-8 rounded-full bg-on-glass-surface/15 text-champagne-cream hover:bg-on-glass-surface/25 flex items-center justify-center transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    chevron_left
                  </span>
                </button>
              </div>
            </section>

            {/* Mobile Hot Categories Dock */}
            <section
              aria-label="Hot Categories Mobile"
              className="md:hidden rounded-xl bg-glass-surface/80 backdrop-blur-md border border-on-glass-surface/30 p-2 shadow-xl"
            >
              <div className="flex items-center justify-between mb-1.5 px-1 gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="material-symbols-outlined material-symbols-filled text-[15px] text-champagne-cream shrink-0"
                    aria-hidden="true"
                  >
                    local_fire_department
                  </span>
                  <h2 className="font-body text-label-lg text-on-glass-surface truncate">
                    Hot Categories
                  </h2>
                  <span className="font-body text-[11px] text-champagne-cream truncate">
                    · {currentMenu.badge}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigate('etalase', { cat: currentMenu.seeAllCat })}
                    className="inline-flex items-center gap-0.5 font-body text-[11px] text-champagne-cream hover:underline whitespace-nowrap"
                  >
                    <span>See All</span>
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHotCatsOpen(false)}
                    aria-label="Sembunyikan Hot Categories ke pojok kiri"
                    className="w-6 h-6 rounded-full bg-on-glass-surface/15 text-champagne-cream flex items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      chevron_left
                    </span>
                  </button>
                </div>
              </div>

              <div
                onScroll={bumpHotCatsActivity}
                className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
              >
                {currentMenu.categories.map((cat) => {
                  const themedCatImg =
                    cat.id === 'food-cake'
                      ? activeCakeImg
                      : cat.id === 'jastip-pony'
                        ? activePonyImg
                        : newestProductsByCat[cat.id]?.[0]?.img || cat.img;
                  const themedCatTitle =
                    cat.id === 'food-cake'
                      ? activeCakeTitle
                      : cat.id === 'jastip-pony'
                        ? activePonyTitle
                        : cat.label;
                  return (
                    <button
                      key={`${cat.id}-${cat.label}`}
                      type="button"
                      onClick={() => navigate('etalase', { cat: cat.id })}
                      title={themedCatTitle}
                      className="shrink-0 w-[72px] min-w-0 rounded-md bg-glass-surface/65 border border-on-glass-surface/30 p-1.5 flex flex-col items-center gap-1 text-on-glass-surface hover:border-champagne-cream transition-colors duration-state-change"
                    >
                      <AtelierImage
                        src={themedCatImg}
                        alt={themedCatTitle}
                        className="w-9 h-9 rounded-sm object-cover"
                      />
                      <span className="font-body text-[10px] text-center leading-tight truncate w-full">
                        {cat.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>

        {/* Mobile Floating Bottom Navigation (Below Hot Categories Footer) */}
        <div className="md:hidden flex justify-center">
          <SharedBottomNav activeScreen="home" variant="home" className="w-full max-w-md" />
        </div>
      </footer>
    </div>
  );
}
