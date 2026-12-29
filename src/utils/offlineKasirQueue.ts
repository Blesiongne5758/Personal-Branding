import type { ActiveAdminSession, Branch, OrderRecord, Product } from '../types/atelier';
import {
  getNormalizedBranchStocks,
  getProductBranchStock,
  sumBranchStocks,
} from './branchStock';

export const OFFLINE_KASIR_QUEUE_KEY = 'bunawan_offline_kasir_queue_v1';
export const OFFLINE_KASIR_SESSION_KEY = 'bunawan_kasir_offline_session_v1';
export const OFFLINE_KASIR_QUEUE_EVENT = 'bunawan-offline-kasir-queue-updated';

export type OfflineKasirSyncStatus = 'pending' | 'syncing' | 'error';

export interface OfflineKasirStockDelta {
  productId: number;
  branchId?: string;
  qty: number;
}

export interface OfflineKasirQueuedTx {
  queueId: string;
  order: OrderRecord;
  stockDeltas: OfflineKasirStockDelta[];
  createdAtIso: string;
  cashierName: string;
  branchTag: string;
  syncStatus: OfflineKasirSyncStatus;
  attempts: number;
  lastError?: string;
}

function emitQueueUpdated(queue: OfflineKasirQueuedTx[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(OFFLINE_KASIR_QUEUE_EVENT, {
        detail: { count: queue.length },
      })
    );
  } catch {
    // ignore event dispatch errors
  }
}

export function loadOfflineKasirQueue(): OfflineKasirQueuedTx[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_KASIR_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OfflineKasirQueuedTx =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as OfflineKasirQueuedTx).queueId === 'string' &&
        Boolean((item as OfflineKasirQueuedTx).order?.id) &&
        Array.isArray((item as OfflineKasirQueuedTx).stockDeltas)
    );
  } catch {
    return [];
  }
}

export function saveOfflineKasirQueue(items: OfflineKasirQueuedTx[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(OFFLINE_KASIR_QUEUE_KEY);
    } else {
      window.localStorage.setItem(OFFLINE_KASIR_QUEUE_KEY, JSON.stringify(items));
    }
  } catch {
    // ignore storage quota errors
  }
  emitQueueUpdated(items);
}

export function enqueueOfflineKasirTx(tx: {
  order: OrderRecord;
  stockDeltas: OfflineKasirStockDelta[];
  cashierName: string;
  branchTag: string;
  createdAtIso?: string;
  lastError?: string;
}): OfflineKasirQueuedTx[] {
  const existing = loadOfflineKasirQueue();
  const queueId = tx.order.id;
  const createdAtIso = tx.createdAtIso || new Date().toISOString();
  const cleanOrder: OrderRecord = {
    ...tx.order,
    offlinePending: true,
    offlineQueuedAt: tx.order.offlineQueuedAt || createdAtIso,
  };
  const entry: OfflineKasirQueuedTx = {
    queueId,
    order: cleanOrder,
    stockDeltas: tx.stockDeltas.filter((d) => d.qty > 0),
    createdAtIso,
    cashierName: tx.cashierName,
    branchTag: tx.branchTag,
    syncStatus: tx.lastError ? 'error' : 'pending',
    attempts: tx.lastError ? 1 : 0,
    lastError: tx.lastError,
  };
  const next = [entry, ...existing.filter((item) => item.queueId !== queueId)];
  saveOfflineKasirQueue(next);
  return next;
}

export function removeOfflineKasirTxs(queueIds: string[]): OfflineKasirQueuedTx[] {
  const idSet = new Set(queueIds);
  const next = loadOfflineKasirQueue().filter((item) => !idSet.has(item.queueId));
  saveOfflineKasirQueue(next);
  return next;
}

export function updateOfflineKasirQueueStatus(
  queueIds: string[],
  syncStatus: OfflineKasirSyncStatus,
  lastError?: string,
  incrementAttempts = false
): OfflineKasirQueuedTx[] {
  const idSet = new Set(queueIds);
  const next = loadOfflineKasirQueue().map((item) => {
    if (!idSet.has(item.queueId)) return item;
    return {
      ...item,
      syncStatus,
      attempts: incrementAttempts ? item.attempts + 1 : item.attempts,
      lastError: syncStatus === 'error' ? lastError : undefined,
    };
  });
  saveOfflineKasirQueue(next);
  return next;
}

export function getOfflineKasirPendingIdSet(): Set<string> {
  return new Set(loadOfflineKasirQueue().map((item) => item.order.id));
}

export function mergeQueuedOrdersIntoList(
  serverOrders: OrderRecord[],
  queue: OfflineKasirQueuedTx[] = loadOfflineKasirQueue(),
  options?: { stripOfflineFlags?: boolean }
): OrderRecord[] {
  if (queue.length === 0) return serverOrders;
  const serverIds = new Set(serverOrders.map((o) => o.id));
  const pendingOrders: OrderRecord[] = [];
  for (const item of queue) {
    if (serverIds.has(item.order.id)) continue;
    if (options?.stripOfflineFlags) {
      const { offlinePending: _pending, offlineQueuedAt: _queuedAt, ...cleanOrder } = item.order;
      pendingOrders.push(cleanOrder);
    } else {
      pendingOrders.push({
        ...item.order,
        offlinePending: true,
        offlineQueuedAt: item.order.offlineQueuedAt || item.createdAtIso,
      });
    }
  }
  return pendingOrders.length > 0 ? [...pendingOrders, ...serverOrders] : serverOrders;
}

export function applyPendingStockDeltasToProducts(
  products: Product[],
  branches: Branch[],
  serverOrderIds: Set<string>,
  queue: OfflineKasirQueuedTx[] = loadOfflineKasirQueue()
): Product[] {
  const unsynced = queue.filter((item) => !serverOrderIds.has(item.order.id));
  if (unsynced.length === 0) return products;

  const branchDeltaMap = new Map<string, number>();
  const globalDeltaMap = new Map<number, number>();

  for (const item of unsynced) {
    for (const delta of item.stockDeltas) {
      if (delta.qty <= 0) continue;
      if (delta.branchId) {
        const key = `${delta.productId}::${delta.branchId}`;
        branchDeltaMap.set(key, (branchDeltaMap.get(key) || 0) + delta.qty);
      } else {
        globalDeltaMap.set(delta.productId, (globalDeltaMap.get(delta.productId) || 0) + delta.qty);
      }
    }
  }

  return products.map((product) => {
    const globalQty = globalDeltaMap.get(product.id) || 0;
    let nextProduct = product;
    let branchChanged = false;
    let normalized = null as Record<string, number> | null;

    for (const branch of branches) {
      const deltaQty = branchDeltaMap.get(`${product.id}::${branch.id}`) || 0;
      if (deltaQty <= 0) continue;
      if (!normalized) {
        normalized = { ...getNormalizedBranchStocks(product, branches) };
      }
      const currentStock = getProductBranchStock(product, branch.id, branches);
      normalized[branch.id] = Math.max(0, currentStock - deltaQty);
      branchChanged = true;
    }

    if (branchChanged && normalized) {
      nextProduct = {
        ...nextProduct,
        branchStocks: normalized,
        stock: sumBranchStocks(normalized, branches, nextProduct.stock),
      };
    }

    if (globalQty > 0) {
      nextProduct = {
        ...nextProduct,
        stock: Math.max(0, nextProduct.stock - globalQty),
      };
    }

    return nextProduct;
  });
}

export function saveCachedKasirSession(session: ActiveAdminSession): void {
  if (typeof window === 'undefined') return;
  try {
    const safeSnapshot: ActiveAdminSession = {
      accountType: session.accountType,
      staffId: session.staffId,
      email: session.email,
      displayName: session.displayName,
      role: session.role,
      jobDeskKey: session.jobDeskKey,
      jobDeskSummary: session.jobDeskSummary,
      allowedTabs: Array.isArray(session.allowedTabs) ? session.allowedTabs : [],
      assignedBranchId: session.assignedBranchId ?? undefined,
    };
    window.localStorage.setItem(OFFLINE_KASIR_SESSION_KEY, JSON.stringify(safeSnapshot));
  } catch {
    // ignore storage errors
  }
}

export function loadCachedKasirSession(): ActiveAdminSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(OFFLINE_KASIR_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveAdminSession> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!parsed.accountType || !parsed.displayName || !Array.isArray(parsed.allowedTabs)) {
      return null;
    }
    return parsed as ActiveAdminSession;
  } catch {
    return null;
  }
}

export function clearCachedKasirSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(OFFLINE_KASIR_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}
