import React from 'react';
import { ScreenId } from '../types/atelier';
import { SharedBottomNav } from './SharedBottomNav';

interface MobileFloatingFooterDockProps {
  activeScreen: ScreenId;
  variant?: 'home' | 'store' | 'pemesan';
  footerClassName?: string;
  children?: React.ReactNode;
}

export function MobileFloatingFooterDock({
  activeScreen,
  variant = 'store',
  footerClassName = '',
  children,
}: MobileFloatingFooterDockProps) {
  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-40 pointer-events-none flex flex-col">
      {children ? (
        <footer
          className={`pointer-events-auto bg-light-surface/95 backdrop-blur-md border-t border-b border-light-outline-variant/50 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] ${footerClassName}`}
        >
          {children}
        </footer>
      ) : (
        <footer className="pointer-events-auto bg-light-surface/95 backdrop-blur-md border-t border-b border-light-outline-variant/50 px-4 py-1.5 flex items-center justify-between text-[11px] font-body text-light-on-surface-variant">
          <span className="font-medium text-light-primary">Bunawan Atelier</span>
          <span>Kurasi Eksklusif · Boutique</span>
        </footer>
      )}

      <div className="px-3 pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+28px)] flex justify-center">
        <SharedBottomNav
          activeScreen={activeScreen}
          variant={variant}
          className="w-full max-w-md pointer-events-auto"
        />
      </div>
    </div>
  );
}
