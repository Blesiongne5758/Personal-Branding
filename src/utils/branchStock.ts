import { Branch, Product } from '../types/atelier';

export function resolveMainBranch(branches: Branch[]): Branch | undefined {
  if (!branches.length) return undefined;
  return (
    branches.find((b) => b.isMain && b.active) ||
    branches.find((b) => b.isMain) ||
    branches.find((b) => b.active) ||
    branches[0]
  );
}

export function sanitizeBranchList(raw: unknown, fallback: Branch[]): Branch[] {
  if (!Array.isArray(raw)) return fallback;
  const cleaned: Branch[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const b = item as Partial<Branch>;
    const id = typeof b.id === 'string' && b.id.trim() ? b.id.trim().slice(0, 48) : '';
    const name = typeof b.name === 'string' && b.name.trim() ? b.name.trim().slice(0, 80) : '';
    if (!id || !name || seenIds.has(id)) continue;
    seenIds.add(id);
    const code =
      typeof b.code === 'string' && b.code.trim()
        ? b.code.trim().toUpperCase().slice(0, 12)
        : id.slice(0, 6).toUpperCase();
    cleaned.push({
      id,
      code,
      name,
      address: typeof b.address === 'string' ? b.address.trim().slice(0, 240) : '',
      city: typeof b.city === 'string' ? b.city.trim().slice(0, 80) : '',
      phone: typeof b.phone === 'string' ? b.phone.trim().slice(0, 40) : '',
      managerName: typeof b.managerName === 'string' ? b.managerName.trim().slice(0, 80) : '',
      openingHours:
        typeof b.openingHours === 'string' && b.openingHours.trim()
          ? b.openingHours.trim().slice(0, 80)
          : '09.00 - 21.00 WIB',
      isMain: Boolean(b.isMain),
      active: b.active !== false,
      notes: typeof b.notes === 'string' && b.notes.trim() ? b.notes.trim().slice(0, 240) : undefined,
      lat: typeof b.lat === 'number' && Number.isFinite(b.lat) ? b.lat : undefined,
      lng: typeof b.lng === 'number' && Number.isFinite(b.lng) ? b.lng : undefined,
    });
  }
  if (cleaned.length === 0) return fallback;
  if (!cleaned.some((b) => b.isMain)) {
    cleaned[0] = { ...cleaned[0], isMain: true };
  }
  return cleaned;
}

export function getProductBranchStock(
  product: Pick<Product, 'stock' | 'branchStocks'>,
  branchId: string,
  branches: Branch[]
): number {
  const map = product.branchStocks;
  if (map && typeof map === 'object' && Object.prototype.hasOwnProperty.call(map, branchId)) {
    const val = Number(map[branchId]);
    return Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
  }
  const hasAnyBranchEntries =
    map && typeof map === 'object' && Object.keys(map).length > 0;
  if (!hasAnyBranchEntries) {
    const main = resolveMainBranch(branches);
    if (main && main.id === branchId) {
      return Math.max(0, Math.floor(Number(product.stock) || 0));
    }
  }
  return 0;
}

export function getNormalizedBranchStocks(
  product: Pick<Product, 'stock' | 'branchStocks'>,
  branches: Branch[]
): Record<string, number> {
  const next: Record<string, number> = {};
  for (const b of branches) {
    next[b.id] = getProductBranchStock(product, b.id, branches);
  }
  return next;
}

export function sumBranchStocks(
  branchStocks: Record<string, number> | undefined,
  branches: Branch[],
  fallbackStock = 0
): number {
  if (!branches.length) return Math.max(0, Math.floor(Number(fallbackStock) || 0));
  if (!branchStocks || typeof branchStocks !== 'object') {
    return Math.max(0, Math.floor(Number(fallbackStock) || 0));
  }
  const hasAnyBranchKey = branches.some((b) =>
    Object.prototype.hasOwnProperty.call(branchStocks, b.id)
  );
  if (!hasAnyBranchKey) {
    return Math.max(0, Math.floor(Number(fallbackStock) || 0));
  }
  return branches.reduce((sum, b) => {
    const val = Number(branchStocks[b.id]);
    return sum + (Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0);
  }, 0);
}

export function buildBranchLabel(branches: Branch[], branchId?: string): string {
  if (!branchId) return 'Semua Cabang';
  const match = branches.find((b) => b.id === branchId);
  return match ? `${match.name} (${match.code})` : 'Semua Cabang';
}
