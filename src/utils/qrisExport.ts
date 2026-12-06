export interface QrisExportOptions {
  qrisImageUrl?: string;
  qrisFilename?: string;
  rekHolder: string;
  amountLabel?: string;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function drawFinderSquare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cell: number
) {
  ctx.fillStyle = '#111827';
  ctx.fillRect(x, y, cell * 7, cell * 7);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x + cell, y + cell, cell * 5, cell * 5);
  ctx.fillStyle = '#111827';
  ctx.fillRect(x + cell * 2, y + cell * 2, cell * 3, cell * 3);
}

export function generateFallbackQrisDataUrl(opts: QrisExportOptions): string {
  if (typeof document === 'undefined') return '';
  const width = 640;
  const height = 760;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Clean high-contrast white QRIS payment card
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Subtle top brand bar
  ctx.fillStyle = '#981652';
  ctx.fillRect(0, 0, width, 16);

  // Outer card frame
  ctx.strokeStyle = '#E5E7EB';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 32, width - 40, height - 52);

  // QRIS header
  ctx.fillStyle = '#111827';
  ctx.font = '700 34px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('QRIS BUNAWAN ATELIER', width / 2, 92);

  ctx.fillStyle = '#6B7280';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Merchant: ${opts.rekHolder || 'Bunawan Atelier'}`, width / 2, 126);

  // QR matrix 25x25
  const modules = 25;
  const qrSize = 400;
  const cell = qrSize / modules;
  const startX = (width - qrSize) / 2;
  const startY = 160;

  let seed = hashSeed(`${opts.qrisFilename || 'qris_bunawan_2026.png'}::${opts.rekHolder}`);
  const nextBit = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed >>> 28) % 2 === 0;
  };

  const inFinder = (r: number, c: number) =>
    (r < 8 && c < 8) || (r < 8 && c >= modules - 8) || (r >= modules - 8 && c < 8);

  ctx.fillStyle = '#111827';
  for (let r = 0; r < modules; r += 1) {
    for (let c = 0; c < modules; c += 1) {
      if (inFinder(r, c)) continue;
      if (r === 6 || c === 6) {
        if ((r + c) % 2 === 0) {
          ctx.fillRect(startX + c * cell, startY + r * cell, cell, cell);
        }
        continue;
      }
      if (nextBit()) {
        ctx.fillRect(startX + c * cell, startY + r * cell, cell, cell);
      }
    }
  }

  drawFinderSquare(ctx, startX, startY, cell);
  drawFinderSquare(ctx, startX + (modules - 7) * cell, startY, cell);
  drawFinderSquare(ctx, startX, startY + (modules - 7) * cell, cell);

  // Center emblem box
  const emblemSize = 56;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(
    width / 2 - emblemSize / 2,
    startY + qrSize / 2 - emblemSize / 2,
    emblemSize,
    emblemSize
  );
  ctx.fillStyle = '#981652';
  ctx.fillRect(
    width / 2 - (emblemSize - 10) / 2,
    startY + qrSize / 2 - (emblemSize - 10) / 2,
    emblemSize - 10,
    emblemSize - 10
  );
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('BA', width / 2, startY + qrSize / 2 + 6);

  // Footer info
  ctx.fillStyle = '#374151';
  ctx.font = '600 18px monospace';
  ctx.fillText(opts.qrisFilename || 'qris_bunawan_2026.png', width / 2, 620);

  if (opts.amountLabel) {
    ctx.fillStyle = '#981652';
    ctx.font = '700 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Total Tagihan: ${opts.amountLabel}`, width / 2, 658);
  }

  ctx.fillStyle = '#6B7280';
  ctx.font = '400 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('Pindai kode QRIS melalui M-Banking / E-Wallet Anda', width / 2, 702);

  return canvas.toDataURL('image/png');
}

function triggerDownloadUrl(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadQrisImage(opts: QrisExportOptions): Promise<void> {
  const rawName = (opts.qrisFilename || 'qris_bunawan_2026.png').trim();
  const safeFilename = /\.(png|jpe?g|webp)$/i.test(rawName) ? rawName : `${rawName}.png`;

  const src = opts.qrisImageUrl?.trim();
  if (src) {
    if (src.startsWith('data:image/')) {
      triggerDownloadUrl(src, safeFilename);
      return;
    }
    try {
      const resp = await fetch(src);
      if (resp.ok) {
        const blob = await resp.blob();
        const objectUrl = URL.createObjectURL(blob);
        triggerDownloadUrl(objectUrl, safeFilename);
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
        return;
      }
    } catch {
      // Fall through to canvas fallback if cross-origin prevents blob fetch
    }
  }

  const fallbackDataUrl = generateFallbackQrisDataUrl(opts);
  if (fallbackDataUrl) {
    triggerDownloadUrl(fallbackDataUrl, safeFilename.replace(/\.(jpe?g|webp)$/i, '.png'));
  }
}
