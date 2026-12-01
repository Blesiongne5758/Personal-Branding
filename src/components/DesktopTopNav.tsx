import React from 'react';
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
  const { screen, navigate, cartCount, isAdminAuthed, adminProfile, aiSettings, showToast } =
    useAtelier();
  const { user, signingIn, signInWithGoogle, logout } = useAuth();
  const isHome = screen === 'home';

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
      <div className="max-w-7xl mx-auto px-4 lg:px-8 h-14 lg:h-16 flex items-center justify-between gap-3 lg:gap-6">
        {/* Zone 1: Brand Title */}
        <button
          type="button"
          onClick={() => navigate('home')}
          className={`font-display italic text-lg lg:text-xl tracking-tight whitespace-nowrap shrink-0 text-left ${
            isHome ? 'text-champagne-cream' : 'text-light-primary'
          }`}
        >
          Bunawan Atelier
        </button>

        {/* Zone 2: Single-line Navigation Links */}
        <nav aria-label="Navigasi Desktop" className="flex items-center gap-2 md:gap-3 lg:gap-5">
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

        {/* Zone 3: Actions (My AI + Google Account + Cart + Admin Profile) */}
        <div className="flex items-center gap-1.5 lg:gap-2.5 shrink-0">
          {aiSettings.enabled && (
            <button
              type="button"
              onClick={() => navigate('ai-assistant')}
              aria-label={aiSettings.assistantName}
              className={`inline-flex items-center gap-1 px-2.5 lg:px-3 py-1 rounded-full font-body text-[11px] lg:text-label-lg whitespace-nowrap shrink-0 border transition-colors ${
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
