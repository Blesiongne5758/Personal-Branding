import { formatRp } from '../data/initialData';
import { Product } from '../types/atelier';

export type ShareableProduct = Pick<
  Product,
  'id' | 'sku' | 'name' | 'price' | 'availability' | 'catLabel' | 'desc' | 'img' | 'images'
>;

export function buildProductShareUrl(product: Pick<Product, 'id' | 'sku'>): string {
  const query = new URLSearchParams();
  query.set('pid', String(product.id));
  if (product.sku && product.sku.trim()) {
    query.set('sku', product.sku.trim());
  }
  if (typeof window === 'undefined') {
    return `/?${query.toString()}`;
  }
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  return `${baseUrl}?${query.toString()}`;
}

export function buildProductShareText(product: ShareableProduct): string {
  const url = buildProductShareUrl(product);
  const statusLabel = product.availability === 'preorder' ? 'Pre-Order' : 'Ready Stock';
  const lines = [
    `*${product.name}* — Bunawan Atelier`,
    `Harga: ${formatRp(product.price)} (${statusLabel})`,
  ];
  if (product.catLabel) {
    lines.push(`Kategori: ${product.catLabel}`);
  }
  if (product.sku && product.sku.trim()) {
    lines.push(`SKU: ${product.sku.trim()}`);
  }
  lines.push('', 'Lihat detail & pesan di sini:', url);
  return lines.join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback to execCommand below
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function triggerNativeShare(payload: {
  title: string;
  text: string;
  url: string;
}): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unsupported';
  }
  try {
    await navigator.share(payload);
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}
