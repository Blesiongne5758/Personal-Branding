import React, { useMemo, useState } from 'react';
import { formatRp } from '../data/initialData';
import {
  buildProductShareText,
  buildProductShareUrl,
  copyTextToClipboard,
  ShareableProduct,
  triggerNativeShare,
} from '../utils/productShare';
import { getProductImages } from './ProductPhotoCarousel';
import { AtelierImage } from './AtelierImage';

interface ShareProductModalProps {
  product: ShareableProduct | null;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

export function ShareProductModal({ product, onClose, onNotify }: ShareProductModalProps) {
  const [copiedMode, setCopiedMode] = useState<'url' | 'caption' | null>(null);

  const shareUrl = useMemo(() => (product ? buildProductShareUrl(product) : ''), [product]);
  const shareText = useMemo(() => (product ? buildProductShareText(product) : ''), [product]);

  if (!product) return null;

  const previewImg = getProductImages(product)[0] || product.img;
  const statusLabel = product.availability === 'preorder' ? 'Pre-Order' : 'Ready Stock';
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(shareText);
  const encodedShortText = encodeURIComponent(
    `${product.name} (${formatRp(product.price)}) — Bunawan Atelier`
  );
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const markCopied = (mode: 'url' | 'caption', message: string) => {
    setCopiedMode(mode);
    onNotify?.(message);
    window.setTimeout(() => {
      setCopiedMode((prev) => (prev === mode ? null : prev));
    }, 2200);
  };

  const handleCopyUrl = async () => {
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      markCopied('url', 'Link produk disalin');
    } else {
      onNotify?.('Gagal menyalin link produk');
    }
  };

  const handleCopyCaption = async () => {
    const ok = await copyTextToClipboard(shareText);
    if (ok) {
      markCopied('caption', 'Teks & link produk disalin');
    } else {
      onNotify?.('Gagal menyalin teks produk');
    }
  };

  const handleNativeShare = async () => {
    const result = await triggerNativeShare({
      title: `${product.name} — Bunawan Atelier`,
      text: `${product.name} (${formatRp(product.price)} • ${statusLabel})`,
      url: shareUrl,
    });
    if (result === 'shared') {
      onNotify?.('Produk berhasil dibagikan');
      onClose();
    } else if (result === 'unsupported') {
      await handleCopyUrl();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-product-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-light-surface border border-light-outline-variant/70 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-light-outline-variant/50 flex items-center justify-between gap-2 bg-light-surface-container-low">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="material-symbols-outlined text-[20px] text-light-primary shrink-0"
              aria-hidden="true"
            >
              share
            </span>
            <h2
              id="share-product-title"
              className="font-headline text-title-md text-light-on-surface truncate"
            >
              Bagikan Produk Katalog
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog bagikan"
            className="w-8 h-8 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface-variant hover:text-light-on-surface shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3.5">
          {/* Product preview */}
          <div className="flex items-center gap-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant/50 p-2.5">
            <div className="w-16 h-16 rounded-lg overflow-hidden bg-light-surface-container-lowest border border-light-outline-variant/40 shrink-0 flex items-center justify-center p-1">
              <AtelierImage
                src={previewImg}
                alt={product.name}
                className="w-full h-full object-contain rounded-sm"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-body text-[11px] text-light-primary truncate">
                {product.catLabel} • {statusLabel}
              </p>
              <p className="font-body text-title-md text-light-on-surface line-clamp-1">
                {product.name}
              </p>
              <p className="font-body text-label-lg text-light-primary tabular-nums">
                {formatRp(product.price)}
              </p>
            </div>
          </div>

          {/* Direct URL field + Copy button */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="share-product-url-input"
              className="font-body text-label-sm text-light-on-surface-variant"
            >
              Link Produk Langsung
            </label>
            <div className="flex items-center gap-2">
              <input
                id="share-product-url-input"
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 min-w-0 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-mono text-[11px] text-light-on-surface focus:outline-none focus:border-light-primary"
              />
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className={`shrink-0 inline-flex items-center gap-1 px-3.5 py-2 rounded-lg font-body text-label-sm transition-colors ${
                  copiedMode === 'url'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {copiedMode === 'url' ? 'check' : 'content_copy'}
                </span>
                <span>{copiedMode === 'url' ? 'Disalin' : 'Salin'}</span>
              </button>
            </div>
          </div>

          {/* Primary actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {canNativeShare && (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="py-2.5 px-3 rounded-xl bg-champagne-cream text-on-champagne-cream font-body text-label-lg inline-flex items-center justify-center gap-1.5 hover:opacity-95 active:scale-[0.98] transition"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  ios_share
                </span>
                <span>Bagikan ke Aplikasi</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCopyCaption()}
              className={`py-2.5 px-3 rounded-xl border border-light-outline-variant font-body text-label-sm inline-flex items-center justify-center gap-1.5 transition ${
                canNativeShare ? '' : 'sm:col-span-2'
              } ${
                copiedMode === 'caption'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-light-surface-container-high text-light-on-surface hover:border-light-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                {copiedMode === 'caption' ? 'check' : 'description'}
              </span>
              <span>
                {copiedMode === 'caption' ? 'Teks + Link Disalin' : 'Salin Teks + Link'}
              </span>
            </button>
          </div>

          {/* Social & messaging quick links (no window.open) */}
          <div className="flex flex-col gap-1.5">
            <span className="font-body text-label-sm text-light-on-surface-variant">
              Kirim Langsung Ke
            </span>
            <div className="grid grid-cols-4 gap-2">
              <a
                href={`https://wa.me/?text=${encodedText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-1 py-2.5 px-1 rounded-xl bg-emerald-600/10 border border-emerald-600/25 text-emerald-700 hover:bg-emerald-600/20 transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  chat
                </span>
                <span className="font-body text-[11px] font-medium">WhatsApp</span>
              </a>
              <a
                href={`https://t.me/share/url?url=${encodedUrl}&text=${encodedShortText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-1 py-2.5 px-1 rounded-xl bg-sky-600/10 border border-sky-600/25 text-sky-700 hover:bg-sky-600/20 transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  send
                </span>
                <span className="font-body text-[11px] font-medium">Telegram</span>
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-1 py-2.5 px-1 rounded-xl bg-blue-600/10 border border-blue-600/25 text-blue-700 hover:bg-blue-600/20 transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  public
                </span>
                <span className="font-body text-[11px] font-medium">Facebook</span>
              </a>
              <a
                href={`https://twitter.com/intent/tweet?text=${encodedShortText}&url=${encodedUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-1 py-2.5 px-1 rounded-xl bg-light-surface-container-high border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  alternate_email
                </span>
                <span className="font-body text-[11px] font-medium">X</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
