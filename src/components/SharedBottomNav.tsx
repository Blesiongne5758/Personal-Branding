import React, { useRef } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { ScreenId } from '../types/atelier';

interface NavItem {
  id: ScreenId;
  label: string;
  icon: string;
  params?: { cat?: string };
}

interface SharedBottomNavProps {
  activeScreen: ScreenId;
  variant?: 'home' | 'store' | 'pemesan';
  className?: string;
}

export function SharedBottomNav({
  activeScreen,
  variant = 'store',
  className = '',
}: SharedBottomNavProps) {
  const {
    navigate,
    isBottomNavOpen,
    setIsBottomNavOpen,
  } = useAtelier();
  const touchStartYRef = useRef<number | null>(null);

  const items: NavItem[] =
    variant === 'home'
      ? [
          { id: 'home', label: 'Home', icon: 'home' },
          { id: 'etalase', label: 'Shop', icon: 'shopping_bag', params: { cat: 'all' } },
          { id: 'preloved', label: 'Preloved', icon: 'loyalty' },
          { id: 'hiburan', label: 'Hiburan', icon: 'movie' },
          { id: 'komentar', label: 'Shout', icon: 'campaign' },
        ]
      : variant === 'pemesan'
        ? [
            { id: 'home', label: 'Home', icon: 'home' },
            { id: 'etalase', label: 'Shop', icon: 'shopping_bag', params: { cat: 'all' } },
            { id: 'pemesan', label: 'Pemesan', icon: 'receipt_long' },
            { id: 'booking', label: 'Booking', icon: 'calendar_month' },
          ]
        : [
            { id: 'home', label: 'Home', icon: 'home' },
            { id: 'etalase', label: 'Shop', icon: 'shopping_bag', params: { cat: 'all' } },
            { id: 'preloved', label: 'Preloved', icon: 'loyalty' },
            { id: 'pemesan', label: 'Pemesan', icon: 'receipt_long' },
            { id: 'komentar', label: 'Shout', icon: 'campaign' },
          ];

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY;
    if (typeof endY === 'number') {
      const deltaY = endY - touchStartYRef.current;
      if (deltaY > 24 && isBottomNavOpen) {
        setIsBottomNavOpen(false);
      } else if (deltaY < -24 && !isBottomNavOpen) {
        setIsBottomNavOpen(true);
      }
    }
    touchStartYRef.current = null;
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`flex flex-col items-center ${className}`}
    >
      <div className="pointer-events-auto flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setIsBottomNavOpen((v) => !v)}
          aria-expanded={isBottomNavOpen}
          aria-label={isBottomNavOpen ? 'Tutup bilah navigasi' : 'Buka bilah navigasi'}
          className={`inline-flex items-center gap-1 rounded-full border backdrop-blur-lg transition-all duration-300 ease-out active:scale-95 ${
            isBottomNavOpen
              ? 'mb-1 px-3 py-0.5 bg-glass-surface/85 border-champagne-cream/40 text-champagne-cream/90 shadow-md hover:text-champagne-cream'
              : 'px-4 py-1.5 bg-glass-surface/92 border-champagne-cream/55 text-champagne-cream shadow-2xl hover:bg-light-primary-container'
          }`}
        >
          <span className="w-6 h-1 rounded-full bg-champagne-cream/70" aria-hidden="true" />
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            {isBottomNavOpen ? 'keyboard_arrow_down' : 'keyboard_arrow_up'}
          </span>
          {!isBottomNavOpen && (
            <span className="font-body text-label-sm font-medium pr-0.5">Menu</span>
          )}
        </button>
      </div>

      <div
        className={`w-full overflow-hidden transition-all duration-300 ease-out ${
          isBottomNavOpen
            ? 'max-h-24 opacity-100 translate-y-0 pointer-events-auto'
            : 'max-h-0 opacity-0 translate-y-6 pointer-events-none'
        }`}
        aria-hidden={!isBottomNavOpen}
      >
        <nav
          aria-label="Navigasi Utama"
          className="w-full overflow-x-auto no-scrollbar rounded-full bg-glass-surface/92 backdrop-blur-lg border border-champagne-cream/40 px-1.5 sm:px-2 py-1.5 flex items-center justify-between sm:justify-around shadow-2xl"
        >
          {items.map((item) => {
            const isActive = item.id === activeScreen;
            return (
              <button
                key={`${item.id}-${item.label}`}
                type="button"
                tabIndex={isBottomNavOpen ? 0 : -1}
                onClick={() => navigate(item.id, item.params)}
                className={`flex flex-col items-center gap-0.5 transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'px-2 sm:px-2.5 py-1 rounded-full bg-light-primary-container text-on-glass-surface shadow-md'
                    : 'px-1.5 sm:px-2 py-1 text-on-glass-surface/80 hover:text-on-glass-surface'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[19px] sm:text-[20px] ${
                    isActive ? 'material-symbols-filled' : ''
                  }`}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                <span className="font-body text-[10px] sm:text-label-sm">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
