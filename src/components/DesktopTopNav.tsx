import React, { useEffect, useRef, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { ScreenId } from '../types/atelier';
import { AtelierImage } from './AtelierImage';
import { PWAInstallButton } from './PWAInstallButton';

interface DesktopNavLink {
  id: ScreenId;
  label: string;
  params?: { cat?: string };
  collapseOnTablet?: boolean;
}

const PRIMARY_LINKS: DesktopNavLink[] = [
  { id: 'home', label: 'Home' },
  { id: 'etalase', label: 'Shop', params: { cat: 'all' } },
  { id: 'preloved', label: 'Preloved' },
  { id: 'jastip', label: 'Jastip' },
  { id: 'my-diary', label: 'My Diary', collapseOnTablet: true },
  { id: 'kalender', label: 'Kalender', collapseOnTablet: true },
];

const SECONDARY_LINKS: DesktopNavLink[] = [
  { id: 'mytrip', label: 'My Trip' },
  { id: '3d-showroom', label: 'High Value' },
  { id: 'komentar', label: 'Komentar' },
  { id: 'hiburan', label: 'Hiburan' },
  { id: 'live-streaming', label: 'Live TikTok' },
];

export function DesktopTopNav() {
  const {
    screen,
    navigate,
    cartCount,
    publicNotifications,
    readPublicNotificationIds,
    unreadPublicNotifCount,
    markPublicNotificationRead,
    markAllPublicNotificationsRead,
    isAdminAuthed,
    activeAdminSession,
    isEligibleForAgenda,
    adminProfile,
    tiktokLiveSettings,
    bookingSettings,
  } = useAtelier();
  const [notifOpen, setNotifOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [brandMenuOpen, setBrandMenuOpen] = useState(false);
  const notifContainerRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const brandMenuRef = useRef<HTMLDivElement | null>(null);
  const isHome = screen === 'home';

  useEffect(() => {
    if (!notifOpen && !moreMenuOpen && !brandMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (notifOpen && notifContainerRef.current && !notifContainerRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
      if (brandMenuOpen && brandMenuRef.current && !brandMenuRef.current.contains(target)) {
        setBrandMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [notifOpen, moreMenuOpen, brandMenuOpen]);

  const isSecondaryActive =
    SECONDARY_LINKS.some((l) => l.id === screen) ||
    PRIMARY_LINKS.some((l) => l.collapseOnTablet && l.id === screen);

  return (
    <header
      className={`hidden md:block sticky top-0 z-40 w-full border-b transition-colors ${
        isHome
          ? 'liquid-glass-nav border-white/25 text-on-glass-surface'
          : 'backdrop-blur-md bg-light-surface/95 text-light-on-surface border-light-outline-variant/40'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3 lg:px-8 h-14 lg:h-16 flex items-center justify-between gap-2 lg:gap-6">
        {/* Zone 1: Brand Title & Quick Menu */}
        <div ref={brandMenuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setBrandMenuOpen((prev) => !prev)}
            aria-expanded={brandMenuOpen}
            aria-haspopup="menu"
            className={`inline-flex items-center gap-2 font-display italic text-[16px] lg:text-xl tracking-tight whitespace-nowrap shrink-0 text-left ${
              isHome
                ? 'liquid-glass-btn rounded-full pl-1.5 pr-3 py-1 text-champagne-cream'
                : 'text-light-primary'
            }`}
          >
            <img
              src="/icon.svg"
              alt="Logo Bunawan"
              draggable={false}
              className="w-7 h-7 lg:w-8 lg:h-8 rounded-full bg-[#11110F] object-contain border border-[#C6A15B]/60 shadow-sm shrink-0 pointer-events-none select-none"
            />
            <span>Bunawan Atelier</span>
            {tiktokLiveSettings.isLiveNow && (
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" aria-hidden="true" />
            )}
            <span className="material-symbols-outlined text-[17px] opacity-80" aria-hidden="true">
              {brandMenuOpen ? 'expand_less' : 'expand_more'}
            </span>
          </button>

          {brandMenuOpen && (
            <div
              role="menu"
              className={`absolute left-0 mt-2 w-64 rounded-xl shadow-2xl border p-2 z-50 flex flex-col gap-1 ${
                isHome
                  ? 'bg-glass-surface/95 backdrop-blur-md border-champagne-cream/55 text-on-glass-surface'
                  : 'bg-light-surface border-light-outline-variant text-light-on-surface'
              }`}
            >
              <div
                className={`px-2.5 py-1.5 border-b mb-0.5 flex items-center gap-2.5 ${
                  isHome ? 'border-on-glass-surface/15' : 'border-light-outline-variant/50'
                }`}
              >
                <img
                  src="/icon.svg"
                  alt="Logo Bunawan"
                  draggable={false}
                  className="w-9 h-9 rounded-lg bg-[#11110F] object-contain border border-[#C6A15B]/50 shrink-0 pointer-events-none select-none"
                />
                <div className="min-w-0">
                  <p
                    className={`font-headline text-title-md ${
                      isHome ? 'text-champagne-cream' : 'text-light-primary'
                    }`}
                  >
                    Bunawan Atelier
                  </p>
                  <p className="font-body text-[11px] opacity-75 truncate">
                    {adminProfile.displayName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setBrandMenuOpen(false);
                  navigate('home');
                }}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left font-body text-label-lg transition-colors ${
                  isHome ? 'hover:bg-on-glass-surface/15' : 'hover:bg-light-surface-container-high'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  home
                </span>
                <span>Beranda Showcase</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setBrandMenuOpen(false);
                  navigate('live-streaming');
                }}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left font-body text-label-lg transition-colors ${
                  screen === 'live-streaming'
                    ? isHome
                      ? 'bg-champagne-cream text-on-champagne-cream font-semibold'
                      : 'bg-light-primary text-light-on-primary font-semibold'
                    : isHome
                      ? 'hover:bg-on-glass-surface/15'
                      : 'hover:bg-light-surface-container-high'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <span className="material-symbols-outlined text-[17px] text-rose-400" aria-hidden="true">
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
              {bookingSettings.privateFittingEnabled && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setBrandMenuOpen(false);
                    navigate('booking');
                  }}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left font-body text-label-lg transition-colors ${
                    isHome ? 'hover:bg-on-glass-surface/15' : 'hover:bg-light-surface-container-high'
                  }`}
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    calendar_month
                  </span>
                  <span>Booking Private Fitting</span>
                </button>
              )}
              {isEligibleForAgenda && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setBrandMenuOpen(false);
                    navigate('kalender', { agendaTab: 'personal' });
                  }}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left font-body text-label-lg transition-colors ${
                    isHome ? 'hover:bg-on-glass-surface/15' : 'hover:bg-light-surface-container-high'
                  }`}
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    event_note
                  </span>
                  <span>Agenda Harian Saya</span>
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setBrandMenuOpen(false);
                  navigate('map-nav');
                }}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left font-body text-label-lg transition-colors ${
                  isHome ? 'hover:bg-on-glass-surface/15' : 'hover:bg-light-surface-container-high'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  map
                </span>
                <span>Map &amp; Filter Tujuan</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setBrandMenuOpen(false);
                  navigate('map-nav', { navAutoStart: true });
                }}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left font-body text-label-lg transition-colors ${
                  isHome ? 'hover:bg-on-glass-surface/15' : 'hover:bg-light-surface-container-high'
                }`}
              >
                <span className="material-symbols-outlined text-[17px] text-emerald-500" aria-hidden="true">
                  navigation
                </span>
                <span>Navigasi Layar Penuh</span>
              </button>
              <div
                className={`my-0.5 border-t ${
                  isHome ? 'border-on-glass-surface/15' : 'border-light-outline-variant/50'
                }`}
              />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setBrandMenuOpen(false);
                  navigate('mitra-register');
                }}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left font-body text-label-lg transition-colors ${
                  screen === 'mitra-register'
                    ? isHome
                      ? 'bg-champagne-cream text-on-champagne-cream font-semibold'
                      : 'bg-light-primary text-light-on-primary font-semibold'
                    : isHome
                      ? 'hover:bg-on-glass-surface/15'
                      : 'hover:bg-light-surface-container-high'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  how_to_reg
                </span>
                <span>Pendaftaran Mitra</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setBrandMenuOpen(false);
                  navigate('mitra-panel');
                }}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left font-body text-label-lg transition-colors ${
                  screen === 'mitra-panel'
                    ? isHome
                      ? 'bg-champagne-cream text-on-champagne-cream font-semibold'
                      : 'bg-light-primary text-light-on-primary font-semibold'
                    : isHome
                      ? 'hover:bg-on-glass-surface/15'
                      : 'hover:bg-light-surface-container-high'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  handshake
                </span>
                <span>Panel Mitra</span>
              </button>
              <div
                className={`my-0.5 border-t ${
                  isHome ? 'border-on-glass-surface/15' : 'border-light-outline-variant/50'
                }`}
              />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setBrandMenuOpen(false);
                  navigate(isAdminAuthed ? 'admin' : 'login-admin');
                }}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left font-body text-label-lg transition-colors ${
                  isHome ? 'hover:bg-on-glass-surface/15' : 'hover:bg-light-surface-container-high'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  admin_panel_settings
                </span>
                <span>Panel Admin</span>
              </button>
            </div>
          )}
        </div>

        {/* Zone 2: Single-line Navigation Links (auto-collapses secondary links below xl so preview panes never overflow) */}
        <nav aria-label="Navigasi Desktop" className="flex items-center gap-1.5 lg:gap-2 min-w-0">
          {PRIMARY_LINKS.map((link) => {
            const active = screen === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => navigate(link.id, link.params)}
                className={`${
                  link.collapseOnTablet ? 'hidden lg:inline-flex' : 'inline-flex'
                } font-body text-[12px] lg:text-label-lg whitespace-nowrap shrink-0 transition-colors ${
                  isHome
                    ? active
                      ? 'liquid-glass-btn-accent rounded-full px-3 py-1 font-semibold'
                      : 'liquid-glass-btn rounded-full px-2.5 lg:px-3 py-1 text-on-glass-surface/95'
                    : active
                      ? 'py-1 border-b-2 text-light-primary border-light-primary'
                      : 'py-1 border-b-2 text-light-on-surface-variant border-transparent hover:text-light-on-surface hover:border-light-outline-variant'
                }`}
              >
                <span>{link.label}</span>
              </button>
            );
          })}

          {SECONDARY_LINKS.map((link) => {
            const active = screen === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => navigate(link.id, link.params)}
                className={`hidden xl:inline-flex font-body text-label-lg whitespace-nowrap shrink-0 transition-colors ${
                  isHome
                    ? active
                      ? 'liquid-glass-btn-accent rounded-full px-3 py-1 font-semibold'
                      : 'liquid-glass-btn rounded-full px-3 py-1 text-on-glass-surface/95'
                    : active
                      ? 'py-1 border-b-2 text-light-primary border-light-primary'
                      : 'py-1 border-b-2 text-light-on-surface-variant border-transparent hover:text-light-on-surface hover:border-light-outline-variant'
                }`}
              >
                <span>{link.label}</span>
              </button>
            );
          })}

          <div ref={moreMenuRef} className="relative xl:hidden shrink-0">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              aria-expanded={moreMenuOpen}
              className={`inline-flex items-center gap-0.5 font-body text-[12px] lg:text-label-lg whitespace-nowrap shrink-0 transition-colors ${
                isHome
                  ? isSecondaryActive
                    ? 'liquid-glass-btn-accent rounded-full px-3 py-1 font-semibold'
                    : 'liquid-glass-btn rounded-full px-2.5 lg:px-3 py-1 text-on-glass-surface/95'
                  : isSecondaryActive
                    ? 'py-1 border-b-2 text-light-primary border-light-primary'
                    : 'py-1 border-b-2 text-light-on-surface-variant border-transparent hover:text-light-on-surface'
              }`}
            >
              <span>Lainnya</span>
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                {moreMenuOpen ? 'expand_less' : 'expand_more'}
              </span>
            </button>

            {moreMenuOpen && (
              <div
                className={`absolute left-0 mt-2 w-48 rounded-xl shadow-2xl border p-1.5 z-50 flex flex-col gap-0.5 ${
                  isHome
                    ? 'bg-glass-surface/95 backdrop-blur-md border-champagne-cream/50 text-on-glass-surface'
                    : 'bg-light-surface border-light-outline-variant text-light-on-surface'
                }`}
              >
                {PRIMARY_LINKS.filter((l) => l.collapseOnTablet).map((link) => {
                  const active = screen === link.id;
                  return (
                    <button
                      key={link.id}
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        navigate(link.id, link.params);
                      }}
                      className={`lg:hidden w-full text-left px-3 py-1.5 rounded-lg font-body text-label-sm transition-colors whitespace-nowrap ${
                        active
                          ? isHome
                            ? 'bg-champagne-cream text-on-champagne-cream font-semibold'
                            : 'bg-light-primary text-light-on-primary font-semibold'
                          : isHome
                            ? 'hover:bg-on-glass-surface/15'
                            : 'hover:bg-light-surface-container-high'
                      }`}
                    >
                      {link.label}
                    </button>
                  );
                })}
                {SECONDARY_LINKS.map((link) => {
                  const active = screen === link.id;
                  return (
                    <button
                      key={link.id}
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        navigate(link.id, link.params);
                      }}
                      className={`w-full text-left px-3 py-1.5 rounded-lg font-body text-label-sm transition-colors whitespace-nowrap ${
                        active
                          ? isHome
                            ? 'bg-champagne-cream text-on-champagne-cream font-semibold'
                            : 'bg-light-primary text-light-on-primary font-semibold'
                          : isHome
                            ? 'hover:bg-on-glass-surface/15'
                            : 'hover:bg-light-surface-container-high'
                      }`}
                    >
                      {link.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Zone 3: Actions (Install + Notifications + Cart + Admin Profile) */}
        <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
          <PWAInstallButton variant="compact" />

          {/* Public Notification Bell (Produk Baru & Perjalanan Baru) */}
          <div ref={notifContainerRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifikasi Etalase & Perjalanan"
              className={`w-8 h-8 lg:w-9 lg:h-9 rounded-full flex items-center justify-center transition-colors ${
                isHome
                  ? 'liquid-glass-btn text-on-glass-surface'
                  : 'bg-light-surface-container-high text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container'
              }`}
            >
              <span className="material-symbols-outlined text-[18px] lg:text-[19px]" aria-hidden="true">
                notifications
              </span>
            </button>
            {unreadPublicNotifCount > 0 && (
              <span className="pointer-events-none absolute -top-1 -right-1 z-10 w-4 h-4 rounded-full bg-light-error text-light-on-error font-mono text-[10px] flex items-center justify-center tabular-nums">
                {unreadPublicNotifCount}
              </span>
            )}

            {notifOpen && (
              <div
                className={`absolute right-0 mt-2 w-80 rounded-xl shadow-2xl border p-3 z-50 flex flex-col gap-2 ${
                  isHome
                    ? 'bg-glass-surface/95 backdrop-blur-md border-champagne-cream/55 text-on-glass-surface'
                    : 'bg-light-surface border-light-outline-variant text-light-on-surface'
                }`}
              >
                <div
                  className={`flex items-center justify-between gap-2 pb-2 border-b ${
                    isHome ? 'border-on-glass-surface/15' : 'border-light-outline-variant/50'
                  }`}
                >
                  <span
                    className={`font-body text-label-sm ${
                      isHome ? 'text-champagne-cream' : 'text-light-primary'
                    }`}
                  >
                    Etalase &amp; Perjalanan Baru
                  </span>
                  <div className="flex items-center gap-2">
                    {unreadPublicNotifCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllPublicNotificationsRead}
                        className={`font-body text-[11px] hover:underline ${
                          isHome ? 'text-champagne-cream' : 'text-light-primary'
                        }`}
                      >
                        Tandai semua dibaca
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      aria-label="Tutup notifikasi"
                      className={`w-5 h-5 rounded-full flex items-center justify-center ${
                        isHome ? 'bg-on-glass-surface/15' : 'bg-light-surface-container-high'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                        close
                      </span>
                    </button>
                  </div>
                </div>

                <div className="max-h-72 overflow-y-auto flex flex-col gap-1.5 pr-0.5">
                  {publicNotifications.length === 0 ? (
                    <p className="font-body text-label-sm opacity-75 py-4 text-center">
                      Belum ada produk baru atau perjalanan baru saat ini.
                    </p>
                  ) : (
                    publicNotifications.slice(0, 10).map((item) => {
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
                          className={`text-left p-2.5 rounded-lg transition-colors flex items-start gap-2.5 ${
                            isHome
                              ? isRead
                                ? 'bg-on-glass-surface/5 hover:bg-light-primary-container/50 opacity-80'
                                : 'bg-on-glass-surface/15 hover:bg-light-primary-container/70 border border-champagne-cream/35'
                              : isRead
                                ? 'bg-light-surface-container-low/60 hover:bg-light-surface-container-high opacity-80'
                                : 'bg-light-surface-container-low hover:bg-light-surface-container-high border border-light-primary/35'
                          }`}
                        >
                          <span
                            className={`material-symbols-outlined text-[18px] mt-0.5 shrink-0 ${
                              isHome ? 'text-champagne-cream' : 'text-light-primary'
                            }`}
                            aria-hidden="true"
                          >
                            {item.type === 'new_product' ? 'shopping_bag' : 'flight_takeoff'}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p
                                className={`font-body text-label-sm truncate ${
                                  isHome ? 'text-champagne-cream' : 'text-light-primary'
                                }`}
                              >
                                {item.title}
                              </p>
                              {!isRead && (
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    isHome ? 'bg-champagne-cream' : 'bg-light-primary'
                                  }`}
                                />
                              )}
                            </div>
                            <p className="font-body text-[12px] leading-snug line-clamp-2 mt-0.5">
                              {item.message}
                            </p>
                            <p className="font-body text-[10px] opacity-65 mt-1">{item.createdAt}</p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => navigate('cart')}
              aria-label="Keranjang Belanja"
              className={`w-8 h-8 lg:w-9 lg:h-9 rounded-full flex items-center justify-center transition-colors ${
                isHome
                  ? 'liquid-glass-btn text-on-glass-surface'
                  : 'bg-light-surface-container-high text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container'
              }`}
            >
              <span className="material-symbols-outlined text-[18px] lg:text-[19px]" aria-hidden="true">
                shopping_bag
              </span>
            </button>
            {cartCount > 0 && (
              <span className="pointer-events-none absolute -top-1 -right-1 z-10 w-4 h-4 rounded-full bg-light-primary text-light-on-primary font-mono text-[10px] flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate(isAdminAuthed ? 'admin' : 'login-admin')}
            className={`inline-flex items-center gap-1.5 lg:gap-2 pl-1.5 pr-2.5 lg:pr-3.5 py-1 rounded-full font-body text-[11px] lg:text-label-lg whitespace-nowrap shrink-0 transition-colors ${
              isHome
                ? 'liquid-glass-btn-accent font-semibold'
                : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
            }`}
          >
            <AtelierImage
              src={adminProfile.avatarUrl}
              alt={isAdminAuthed ? activeAdminSession?.displayName || adminProfile.displayName : adminProfile.displayName}
              className="w-5 h-5 lg:w-6 lg:h-6 rounded-full object-cover border border-white/60"
            />
            <span className="max-w-[130px] truncate">
              {isAdminAuthed
                ? activeAdminSession?.accountType === 'staff'
                  ? activeAdminSession.displayName
                  : 'Dasbor Admin'
                : 'Admin'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
