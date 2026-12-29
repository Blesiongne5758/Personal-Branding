import React, { useEffect, useState } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  loadOfflineKasirQueue,
  OFFLINE_KASIR_QUEUE_EVENT,
} from '../utils/offlineKasirQueue';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [pendingCount, setPendingCount] = useState<number>(() => loadOfflineKasirQueue().length);

  useEffect(() => {
    const updateCount = () => {
      setPendingCount(loadOfflineKasirQueue().length);
    };
    window.addEventListener(OFFLINE_KASIR_QUEUE_EVENT, updateCount);
    window.addEventListener('storage', updateCount);
    return () => {
      window.removeEventListener(OFFLINE_KASIR_QUEUE_EVENT, updateCount);
      window.removeEventListener('storage', updateCount);
    };
  }, []);

  if (isOnline && pendingCount === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-full px-3.5 py-1.5 font-body text-xs font-semibold text-white shadow-lg ${
        isOnline ? 'bg-sky-600' : 'bg-amber-600'
      }`}
    >
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" aria-hidden="true" />
      <span>
        {isOnline
          ? `${pendingCount} transaksi kasir menunggu sinkron`
          : pendingCount > 0
            ? `Mode Offline · ${pendingCount} transaksi tersimpan di perangkat`
            : 'Mode Offline — Data cache perangkat aktif'}
      </span>
    </div>
  );
};
