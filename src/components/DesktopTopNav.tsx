import React, { useEffect, useRef, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { useAuth } from '../context/AuthContext';
import { ScreenId } from '../types/atelier';
import { AtelierImage } from './AtelierImage';

interface DesktopNavLink {
  id: ScreenId;
  label: string;
  params?: { cat?: string };
}

const LINKS: DesktopNavLink[] = [
  { id: 'home', label: 'Home' },
  { id: 'etalase', label: 'Shop', params: { cat: 'all' } },
  { id: 'preloved', label: 'Preloved' },
  { id: 'jastip', label: 'Jastip' },
  { id: 'mytrip', label: 'My Trip' },
  { id: '3d-showroom', label: 'Atelier 3D' },
  { id: 'komentar', label: 'Komentar' },
  { id: 'hiburan', label: 'Hiburan' },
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
    adminProfile,
    aiSettings,
    showToast,
  } = useAtelier();
  const { user, signingIn, signInWithGoogle, logout } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const notifContainerRef = useRef<HTMLDivElement | null>(null);
  const isHome = screen === 'home';

  useEffect(() => {
    if (!notifOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [notifOpen]);

  const handleGoogleSignIn = async () => {
    const signedUser = await signInWithGoogle();
    if (signedUser) {
      showToast(`Selamat datang, ${signedUser.displayName || signedUser.email || 'Member'}`);
    }
  };

  return (
    <header
      className={`hidden md:block sticky top-0 z-40 w-full backdrop-blur-md border-b transition-colors ${
        isHome
          ? 'bg-glass-surface/90 text-on-glass-surface border-on-glass-surface/15'
          : 'bg-light-surface/95 text-light-on-surface border-light-outline-variant/40'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3 lg:px-8 h-14 lg:h-16 flex items-center justify-between gap-2 lg:gap-5">
        {/* Zone 1: Brand Title */}
        <button
          type="button"
          onClick={() => navigate('home')}
          className={`font-display italic text-base lg:text-xl tracking-tight whitespace-nowrap shrink-0 text-left ${
            isHome ? 'text-champagne-cream' : 'text-light-primary'
          }`}
        >
          Bunawan Atelier
        </button>

        {/* Zone 2: Single-line Navigation Links */}
        <nav aria-label="Navigasi Desktop" className="flex items-center gap-2 lg:gap-4">
          {LINKS.map((link) => {
            const active = screen === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => navigate(link.id, link.params)}
                className={`font-body text-[11px] lg:text-label-lg whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  active
                    ? isHome
                      ? 'text-champagne-cream border-champagne-cream'
                      : 'text-light-primary border-light-primary'
                    : isHome
                      ? 'text-on-glass-surface/85 border-transparent hover:text-on-glass-surface hover:border-on-glass-surface/30'
                      : 'text-light-on-surface-variant border-transparent hover:text-light-on-surface hover:border-light-outline-variant'
                }`}
              >
                {link.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Actions (Download APK + My AI + Google Account + Cart + Admin Profile) */}
        <div className="flex items-center gap-1 lg:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('download-apk')}
            aria-label="Download APK Android"
            title="Download Aplikasi Android (APK)"
            className={`inline-flex items-center gap-1 px-2 lg:px-3 py-1 rounded-full font-body text-[11px] lg:text-label-lg whitespace-nowrap shrink-0 border transition-colors ${
              screen === 'download-apk'
                ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                : isHome
                  ? 'bg-emerald-500/20 text-champagne-cream border-emerald-400/60 hover:bg-emerald-500/35'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
              className="w-4 h-4 shrink-0"
            >
              <path d="M17.6 9.48l1.84-3.18a.49.49 0 0 0-.18-.67.49.49 0 0 0-.67.18l-1.87 3.23A11.43 11.43 0 0 0 12 8c-1.73 0-3.36.38-4.72 1.04L5.41 5.81a.49.49 0 0 0-.67-.18.49.49 0 0 0-.18.67L6.4 9.48A10.78 10.78 0 0 0 1 18h22a10.78 10.78 0 0 0-5.4-8.52zM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z" />
            </svg>
            <span className="hidden xl:inline">Download APK</span>
            <span className="xl:hidden">APK</span>
          </button>

          {aiSettings.enabled && (
            <button
              type="button"
              onClick={() => navigate('ai-assistant')}
              aria-label={aiSettings.assistantName}
              className={`inline-flex items-center gap-1 px-2 lg:px-3 py-1 rounded-full font-body text-[11px] lg:text-label-lg whitespace-nowrap shrink-0 border transition-colors ${
                screen === 'ai-assistant'
                  ? 'bg-light-primary text-light-on-primary border-light-primary shadow-sm'
                  : isHome
                    ? 'bg-on-glass-surface/15 text-champagne-cream border-champagne-cream/50 hover:bg-on-glass-surface/25'
                    : 'bg-light-surface-container-high text-light-primary border-light-outline-variant/70 hover:border-light-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                auto_awesome
              </span>
              <span>My AI</span>
            </button>
          )}

          {user ? (
            <button
              type="button"
              onClick={() => void logout()}
              title={`Masuk sebagai ${user.displayName || user.email} — klik untuk keluar`}
              className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full font-body text-[11px] whitespace-nowrap shrink-0 border transition-colors ${
                isHome
                  ? 'bg-on-glass-surface/15 text-on-glass-surface border-on-glass-surface/30 hover:bg-on-glass-surface/25'
                  : 'bg-light-surface-container-high text-light-on-surface border-light-outline-variant/70 hover:border-light-primary'
              }`}
            >
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Akun Google'}
                  className="w-5 h-5 rounded-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  account_circle
                </span>
              )}
              <span className="hidden xl:inline max-w-[92px] truncate">
                {user.displayName?.split(' ')[0] || 'Akun'}
              </span>
              <span className="material-symbols-outlined text-[13px] opacity-80" aria-hidden="true">
                logout
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleGoogleSignIn()}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-body text-[11px] whitespace-nowrap shrink-0 border transition-colors disabled:opacity-60 ${
                isHome
                  ? 'bg-on-glass-surface/15 text-on-glass-surface border-on-glass-surface/30 hover:bg-on-glass-surface/25'
                  : 'bg-light-surface-container-high text-light-on-surface border-light-outline-variant/70 hover:border-light-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                login
              </span>
              <span>{signingIn ? '...' : 'Masuk'}</span>
            </button>
          )}

          {/* Public Notification Bell (Produk Baru & Perjalanan Baru) */}
          <div ref={notifContainerRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifikasi Etalase & Perjalanan"
              className={`relative w-8 h-8 lg:w-9 lg:h-9 rounded-full flex items-center justify-center transition-colors ${
                isHome
                  ? 'bg-on-glass-surface/15 text-on-glass-surface hover:bg-on-glass-surface/25'
                  : 'bg-light-surface-container-high text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container'
              }`}
            >
              <span className="material-symbols-outlined text-[18px] lg:text-[19px]" aria-hidden="true">
                notifications
              </span>
              {unreadPublicNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-light-error text-light-on-error font-mono text-[10px] flex items-center justify-center tabular-nums">
                  {unreadPublicNotifCount}
                </span>
              )}
            </button>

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

          <button
            type="button"
            onClick={() => navigate('cart')}
            aria-label="Keranjang Belanja"
            className={`relative w-8 h-8 lg:w-9 lg:h-9 rounded-full flex items-center justify-center transition-colors ${
              isHome
                ? 'bg-on-glass-surface/15 text-on-glass-surface hover:bg-on-glass-surface/25'
                : 'bg-light-surface-container-high text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container'
            }`}
          >
            <span className="material-symbols-outlined text-[18px] lg:text-[19px]" aria-hidden="true">
              shopping_bag
            </span>
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-light-primary text-light-on-primary font-mono text-[10px] flex items-center justify-center tabular-nums">
              {cartCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate(isAdminAuthed ? 'admin' : 'login-admin')}
            className={`inline-flex items-center gap-1.5 lg:gap-2 pl-1.5 pr-2.5 lg:pr-3.5 py-1 rounded-full font-body text-[11px] lg:text-label-lg whitespace-nowrap shrink-0 transition-colors ${
              isHome
                ? 'bg-champagne-cream text-on-champagne-cream hover:opacity-95'
                : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
            }`}
          >
            <AtelierImage
              src={adminProfile.avatarUrl}
              alt={adminProfile.displayName}
              className="w-5 h-5 lg:w-6 lg:h-6 rounded-full object-cover border border-white/40"
            />
            <span>
              {isAdminAuthed ? (
                <>
                  <span className="hidden lg:inline">Dasbor </span>Admin
                </>
              ) : (
                'Admin'
              )}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
