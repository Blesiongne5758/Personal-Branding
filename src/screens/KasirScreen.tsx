import React, { useMemo } from 'react';
import { KasirQrPosModule } from '../components/KasirQrPosModule';
import { useAtelier } from '../context/AtelierContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { resolveMainBranch } from '../utils/branchStock';

export function KasirScreen() {
  const {
    activeAdminSession,
    branches,
    logoutAdmin,
    navigate,
    showToast,
    offlineKasirPendingCount,
    isSyncingOfflineKasir,
    syncOfflineKasirQueue,
  } = useAtelier();
  const isOnline = useOnlineStatus();

  const assignedBranch = useMemo(() => {
    if (activeAdminSession?.assignedBranchId) {
      return branches.find((b) => b.id === activeAdminSession.assignedBranchId);
    }
    return resolveMainBranch(branches);
  }, [activeAdminSession?.assignedBranchId, branches]);

  const canAccessDashboard = useMemo(() => {
    if (!activeAdminSession) return false;
    if (activeAdminSession.accountType === 'owner') return true;
    return activeAdminSession.allowedTabs.some((t) => t !== 'kasir-qr');
  }, [activeAdminSession]);

  const handleLogout = () => {
    if (offlineKasirPendingCount > 0) {
      showToast(
        `${offlineKasirPendingCount} transaksi offline tetap aman tersimpan di perangkat untuk disinkronkan`
      );
    } else {
      showToast('Berhasil keluar dari halaman kasir');
    }
    logoutAdmin();
    navigate('login-admin');
  };

  return (
    <div className="min-h-screen w-full bg-light-surface text-light-on-surface flex flex-col">
      <header className="sticky top-0 z-30 bg-light-surface-container-lowest/95 backdrop-blur-md border-b border-light-outline-variant/80 px-3 sm:px-6 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-light-primary text-light-on-primary flex items-center justify-center shrink-0 shadow-sm">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                point_of_sale
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="font-headline text-base sm:text-lg text-light-on-surface font-semibold truncate">
                  Kasir Bunawan Atelier
                </h1>
                {assignedBranch && (
                  <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-champagne-cream/80 text-on-champagne-cream font-mono text-[10px] font-semibold shrink-0">
                    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                      storefront
                    </span>
                    {assignedBranch.name} ({assignedBranch.code})
                  </span>
                )}
              </div>
              <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                {activeAdminSession?.displayName || 'Staff Kasir'} ·{' '}
                {activeAdminSession?.role || 'Kasir & Point of Sale'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className={`inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-lg border font-body text-[11px] font-semibold whitespace-nowrap ${
                isSyncingOfflineKasir
                  ? 'bg-sky-50 border-sky-200 text-sky-800'
                  : !isOnline
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : offlineKasirPendingCount > 0
                      ? 'bg-sky-50 border-sky-200 text-sky-800'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isSyncingOfflineKasir
                    ? 'bg-sky-500 animate-pulse'
                    : !isOnline
                      ? 'bg-amber-500 animate-pulse'
                      : offlineKasirPendingCount > 0
                        ? 'bg-sky-500'
                        : 'bg-emerald-500'
                }`}
                aria-hidden="true"
              />
              <span>
                {isSyncingOfflineKasir
                  ? 'Menyinkronkan...'
                  : !isOnline
                    ? 'Mode Offline'
                    : offlineKasirPendingCount > 0
                      ? `${offlineKasirPendingCount} Antrean`
                      : 'Online'}
              </span>
            </div>

            {offlineKasirPendingCount > 0 && isOnline && (
              <button
                type="button"
                disabled={isSyncingOfflineKasir}
                onClick={() => void syncOfflineKasirQueue(true)}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-light-primary text-light-on-primary font-body text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap hover:opacity-90 disabled:opacity-60"
              >
                <span
                  className={`material-symbols-outlined text-[14px] ${
                    isSyncingOfflineKasir ? 'animate-spin' : ''
                  }`}
                  aria-hidden="true"
                >
                  sync
                </span>
                <span>Sinkronkan</span>
              </button>
            )}

            {canAccessDashboard && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-light-surface-container-high border border-light-outline-variant font-body text-label-sm font-semibold text-light-on-surface hover:border-light-primary inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  dashboard
                </span>
                <span>Dasbor</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-light-error-container text-light-on-error-container font-body text-label-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap hover:opacity-90"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                logout
              </span>
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-20">
        <KasirQrPosModule dedicatedPage />
      </main>
    </div>
  );
}
