import React from 'react';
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
  const { navigate } = useAtelier();

  const items: NavItem[] =
    variant === 'home'
      ? [
          { id: 'home', label: 'Home', icon: 'home' },
          { id: 'komentar', label: 'Features', icon: 'star' },
          { id: 'etalase', label: 'Shop', icon: 'shopping_bag', params: { cat: 'all' } },
          { id: 'preloved', label: 'Preloved', icon: 'loyalty' },
          { id: 'hiburan', label: 'Hiburan', icon: 'movie' },
          { id: 'download-apk', label: 'APK', icon: 'android' },
        ]
      : variant === 'pemesan'
        ? [
            { id: 'home', label: 'Home', icon: 'home' },
            { id: 'etalase', label: 'Shop', icon: 'shopping_bag', params: { cat: 'all' } },
            { id: 'pemesan', label: 'Pemesan', icon: 'receipt_long' },
            { id: 'booking', label: 'Booking', icon: 'calendar_month' },
            { id: 'download-apk', label: 'APK', icon: 'android' },
          ]
        : [
            { id: 'home', label: 'Home', icon: 'home' },
            { id: 'komentar', label: 'Features', icon: 'star' },
            { id: 'etalase', label: 'Shop', icon: 'shopping_bag', params: { cat: 'all' } },
            { id: 'preloved', label: 'Preloved', icon: 'loyalty' },
            { id: 'pemesan', label: 'Pemesan', icon: 'receipt_long' },
            { id: 'download-apk', label: 'APK', icon: 'android' },
          ];

  return (
    <nav
      aria-label="Navigasi Utama"
      className={`rounded-full bg-glass-surface/92 backdrop-blur-lg border border-champagne-cream/40 px-1.5 sm:px-2 py-1.5 flex items-center justify-around shadow-2xl ${className}`}
    >
      {items.map((item) => {
        const isActive = item.id === activeScreen;
        return (
          <button
            key={`${item.id}-${item.label}`}
            type="button"
            onClick={() => navigate(item.id, item.params)}
            className={`flex flex-col items-center gap-0.5 transition-colors duration-state-change whitespace-nowrap shrink-0 ${
              isActive
                ? 'px-2.5 sm:px-3 py-1 rounded-full bg-light-primary-container text-on-glass-surface shadow-md'
                : 'px-1.5 sm:px-2.5 py-1 text-on-glass-surface/80 hover:text-on-glass-surface'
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
  );
}
