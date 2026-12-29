import { formatRp } from '../data/initialData';

export type WirelessPrinterMode = 'system' | 'bluetooth' | 'network' | 'rawbt';
export type PrinterPaperWidth = '58mm' | '80mm' | 'a4';
export type PrinterFontSize = 'small' | 'normal' | 'large';

export interface WirelessPrinterSettings {
  mode: WirelessPrinterMode;
  paperWidth: PrinterPaperWidth;
  fontSize: PrinterFontSize;
  copies: 1 | 2 | 3;
  bluetoothDeviceName: string;
  networkEndpoint: string;
  networkPort: string;
  networkTimeoutMs: number;
  showLogo: boolean;
  showBrandName: boolean;
  showAddress: boolean;
  showPhone: boolean;
  showQrCode: boolean;
  autoCut: boolean;
  autoPrintAfterSale: boolean;
  feedLines: number;
  footerText: string;
  customLogoUrl: string;
  customBrandName: string;
  customAddress: string;
  customPhone: string;
}

export interface PrintableReceiptLine {
  name: string;
  subtitle?: string;
  qty: number;
  unitPrice: number;
  total: number;
}

export interface PrintableReceiptPayload {
  brandName: string;
  logoUrl?: string;
  address?: string;
  city?: string;
  phone?: string;
  subtitle?: string;
  invoiceId: string;
  createdAt: string;
  cashierName?: string;
  customerName: string;
  items: PrintableReceiptLine[];
  extraLines?: PrintableReceiptLine[];
  subtotal: number;
  discountLabel?: string;
  discountAmount?: number;
  extraDiscounts?: Array<{ label: string; amount: number }>;
  taxLabel?: string;
  taxRatePercent?: number;
  taxAmount?: number;
  total: number;
  paymentLabel: string;
  cashReceived?: number;
  changeAmount?: number;
  notes?: string;
  footerText?: string;
  qrPayload?: string;
}

export const WIRELESS_PRINTER_STORAGE_KEY = 'bunawan_wireless_printer_settings_v1';
export const WIRELESS_PRINTER_EVENT = 'bunawan-wireless-printer-settings-updated';

export const DEFAULT_WIRELESS_PRINTER_SETTINGS: WirelessPrinterSettings = {
  mode: 'system',
  paperWidth: '80mm',
  fontSize: 'normal',
  copies: 1,
  bluetoothDeviceName: '',
  networkEndpoint: '',
  networkPort: '9100',
  networkTimeoutMs: 6000,
  showLogo: true,
  showBrandName: true,
  showAddress: true,
  showPhone: true,
  showQrCode: true,
  autoCut: true,
  autoPrintAfterSale: false,
  feedLines: 3,
  footerText: 'Terima kasih telah berbelanja!',
  customLogoUrl: '',
  customBrandName: '',
  customAddress: '',
  customPhone: '',
};

const BT_PRINTER_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
];

const BT_WRITE_CHAR_UUIDS = [
  '00002af1-0000-1000-8000-00805f9b34fb',
  'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
  '49535343-8841-43f4-a8d4-ecbe34729bb3',
  '0000ffe1-0000-1000-8000-00805f9b34fb',
  '0000ff02-0000-1000-8000-00805f9b34fb',
];

// Minimal Web Bluetooth typing without adding extra @types dependencies
interface BleCharacteristicLike {
  properties?: { write?: boolean; writeWithoutResponse?: boolean };
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue: (value: BufferSource) => Promise<void>;
}

interface BleServiceLike {
  getCharacteristic: (uuid: string) => Promise<BleCharacteristicLike>;
  getCharacteristics: () => Promise<BleCharacteristicLike[]>;
}

interface BleDeviceLike {
  name?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<{
      getPrimaryService: (uuid: string) => Promise<BleServiceLike>;
      getPrimaryServices: () => Promise<BleServiceLike[]>;
    }>;
    disconnect: () => void;
  };
}

let activeBtDevice: BleDeviceLike | null = null;
let activeBtChar: BleCharacteristicLike | null = null;

export function isWebBluetoothSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'bluetooth' in navigator &&
    typeof (navigator as unknown as { bluetooth?: { requestDevice?: unknown } }).bluetooth
      ?.requestDevice === 'function'
  );
}

export function getActiveBluetoothPrinterName(): string | null {
  if (!activeBtDevice?.gatt?.connected) return null;
  return activeBtDevice.name || 'Printer Bluetooth';
}

export function loadWirelessPrinterSettings(): WirelessPrinterSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_WIRELESS_PRINTER_SETTINGS };
  try {
    const raw = window.localStorage.getItem(WIRELESS_PRINTER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_WIRELESS_PRINTER_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<WirelessPrinterSettings>;
    const mode: WirelessPrinterMode =
      parsed.mode === 'bluetooth' ||
      parsed.mode === 'network' ||
      parsed.mode === 'rawbt' ||
      parsed.mode === 'system'
        ? parsed.mode
        : 'system';
    const paperWidth: PrinterPaperWidth =
      parsed.paperWidth === '58mm' || parsed.paperWidth === '80mm' || parsed.paperWidth === 'a4'
        ? parsed.paperWidth
        : '80mm';
    const fontSize: PrinterFontSize =
      parsed.fontSize === 'small' || parsed.fontSize === 'large' || parsed.fontSize === 'normal'
        ? parsed.fontSize
        : 'normal';
    const copies = parsed.copies === 2 || parsed.copies === 3 ? parsed.copies : 1;
    const feedLines =
      typeof parsed.feedLines === 'number' && Number.isFinite(parsed.feedLines)
        ? Math.max(0, Math.min(8, Math.round(parsed.feedLines)))
        : 3;

    return {
      ...DEFAULT_WIRELESS_PRINTER_SETTINGS,
      ...parsed,
      mode,
      paperWidth,
      fontSize,
      copies,
      feedLines,
      bluetoothDeviceName: typeof parsed.bluetoothDeviceName === 'string' ? parsed.bluetoothDeviceName : '',
      networkEndpoint: typeof parsed.networkEndpoint === 'string' ? parsed.networkEndpoint : '',
      networkPort: typeof parsed.networkPort === 'string' ? parsed.networkPort : '9100',
      footerText:
        typeof parsed.footerText === 'string'
          ? parsed.footerText
          : DEFAULT_WIRELESS_PRINTER_SETTINGS.footerText,
      customLogoUrl: typeof parsed.customLogoUrl === 'string' ? parsed.customLogoUrl : '',
      customBrandName: typeof parsed.customBrandName === 'string' ? parsed.customBrandName : '',
      customAddress: typeof parsed.customAddress === 'string' ? parsed.customAddress : '',
      customPhone: typeof parsed.customPhone === 'string' ? parsed.customPhone : '',
    };
  } catch {
    return { ...DEFAULT_WIRELESS_PRINTER_SETTINGS };
  }
}

export function saveWirelessPrinterSettings(settings: WirelessPrinterSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WIRELESS_PRINTER_STORAGE_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent(WIRELESS_PRINTER_EVENT, { detail: settings }));
  } catch {
    // ignore storage errors
  }
}

export function compressLogoFileToDataUrl(file: File, maxDimension = 512): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Pilih file gambar (PNG, JPG, WebP, atau GIF).'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('Ukuran file logo maksimal 5 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Data gambar kosong.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung browser.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const keepPng = file.type === 'image/png' || file.type === 'image/webp';
        const output = keepPng
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', 0.86);
        resolve(output);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

async function resolveWritableCharacteristic(device: BleDeviceLike): Promise<BleCharacteristicLike> {
  if (!device.gatt) {
    throw new Error('Perangkat Bluetooth tidak mendukung GATT.');
  }
  const server = device.gatt.connected ? await device.gatt.connect() : await device.gatt.connect();

  for (const svcUuid of BT_PRINTER_SERVICE_UUIDS) {
    try {
      const service = await server.getPrimaryService(svcUuid);
      for (const charUuid of BT_WRITE_CHAR_UUIDS) {
        try {
          const ch = await service.getCharacteristic(charUuid);
          if (
            ch.properties?.write ||
            ch.properties?.writeWithoutResponse ||
            typeof ch.writeValue === 'function'
          ) {
            return ch;
          }
        } catch {
          // try next characteristic
        }
      }
      const allChars = await service.getCharacteristics();
      const writable = allChars.find(
        (c) => c.properties?.writeWithoutResponse || c.properties?.write
      );
      if (writable) return writable;
    } catch {
      // try next service
    }
  }

  const services = await server.getPrimaryServices();
  for (const service of services) {
    try {
      const chars = await service.getCharacteristics();
      const writable = chars.find(
        (c) => c.properties?.writeWithoutResponse || c.properties?.write
      );
      if (writable) return writable;
    } catch {
      // continue searching
    }
  }

  throw new Error('Karakteristik tulis ESC/POS tidak ditemukan pada printer Bluetooth ini.');
}

export async function pairBluetoothPrinter(): Promise<{
  ok: boolean;
  deviceName?: string;
  error?: string;
}> {
  if (!isWebBluetoothSupported()) {
    return {
      ok: false,
      error:
        'Browser ini tidak mendukung Web Bluetooth. Gunakan Chrome/Edge di Android/Desktop atau pilih mode AirPrint / Sistem.',
    };
  }
  try {
    const bt = (
      navigator as unknown as {
        bluetooth: {
          requestDevice: (options: Record<string, unknown>) => Promise<BleDeviceLike>;
        };
      }
    ).bluetooth;
    const device = await bt.requestDevice({
      acceptAllDevices: true,
      optionalServices: BT_PRINTER_SERVICE_UUIDS,
    });
    const characteristic = await resolveWritableCharacteristic(device);
    activeBtDevice = device;
    activeBtChar = characteristic;
    return { ok: true, deviceName: device.name || 'Printer Bluetooth Thermal' };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal menghubungkan printer Bluetooth.';
    if (message.toLowerCase().includes('cancel')) {
      return { ok: false, error: 'Pemilihan printer Bluetooth dibatalkan.' };
    }
    return { ok: false, error: message };
  }
}

export function disconnectBluetoothPrinter(): void {
  try {
    if (activeBtDevice?.gatt?.connected) {
      activeBtDevice.gatt.disconnect();
    }
  } catch {
    // ignore disconnect errors
  }
  activeBtDevice = null;
  activeBtChar = null;
}

function getLineWidthChars(paperWidth: PrinterPaperWidth): number {
  if (paperWidth === '58mm') return 32;
  if (paperWidth === '80mm') return 48;
  return 48;
}

function formatPairLine(left: string, right: string, width: number): string {
  const cleanRight = right.slice(0, Math.floor(width * 0.55));
  const maxLeft = Math.max(4, width - cleanRight.length - 1);
  const cleanLeft = left.length > maxLeft ? left.slice(0, maxLeft) : left;
  const spaces = Math.max(1, width - cleanLeft.length - cleanRight.length);
  return `${cleanLeft}${' '.repeat(spaces)}${cleanRight}`;
}

function wrapTextLines(text: string, width: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= width) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word.length > width ? word.slice(0, width) : word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function buildEscPosReceiptBytes(
  receipt: PrintableReceiptPayload,
  settings: WirelessPrinterSettings
): Uint8Array {
  const encoder = new TextEncoder();
  const width = getLineWidthChars(settings.paperWidth);
  const divider = '-'.repeat(width);
  const doubleDivider = '='.repeat(width);
  const chunks: number[] = [];

  const pushBytes = (...bytes: number[]) => {
    chunks.push(...bytes);
  };
  const pushText = (text: string) => {
    const safe = text.replace(/[^\x20-\x7E\n]/g, ' ');
    chunks.push(...encoder.encode(safe));
  };
  const pushLine = (text = '') => {
    pushText(`${text}\n`);
  };

  // ESC @ Initialize
  pushBytes(0x1b, 0x40);
  // Center align
  pushBytes(0x1b, 0x61, 0x01);

  if (settings.showBrandName && receipt.brandName) {
    pushBytes(0x1b, 0x45, 0x01); // Bold on
    pushBytes(0x1d, 0x21, settings.paperWidth === '58mm' ? 0x00 : 0x11); // Double size on 80mm
    pushLine(receipt.brandName.toUpperCase());
    pushBytes(0x1d, 0x21, 0x00); // Normal size
    pushBytes(0x1b, 0x45, 0x00); // Bold off
  }
  if (receipt.subtitle) {
    pushLine(receipt.subtitle);
  }
  if (settings.showAddress && (receipt.address || receipt.city)) {
    const addrText = [receipt.address, receipt.city].filter(Boolean).join(', ');
    wrapTextLines(addrText, width).forEach(pushLine);
  }
  if (settings.showPhone && receipt.phone) {
    pushLine(`Telp/WA: ${receipt.phone}`);
  }

  pushLine(doubleDivider);
  pushBytes(0x1b, 0x61, 0x00); // Left align
  pushLine(`Nota   : ${receipt.invoiceId}`);
  pushLine(`Waktu  : ${receipt.createdAt}`);
  if (receipt.cashierName) pushLine(`Kasir  : ${receipt.cashierName}`);
  pushLine(`Tamu   : ${receipt.customerName}`);
  pushLine(divider);

  for (const item of receipt.items) {
    wrapTextLines(item.name, width).forEach(pushLine);
    pushLine(
      formatPairLine(
        `${item.qty}x @ ${formatRp(item.unitPrice)}`,
        formatRp(item.total),
        width
      )
    );
  }

  if (receipt.extraLines && receipt.extraLines.length > 0) {
    pushLine(divider);
    for (const extra of receipt.extraLines) {
      wrapTextLines(extra.name, width).forEach(pushLine);
      pushLine(
        formatPairLine(
          `${extra.qty}x @ ${extra.unitPrice > 0 ? formatRp(extra.unitPrice) : 'Gratis'}`,
          extra.total > 0 ? formatRp(extra.total) : 'Gratis',
          width
        )
      );
    }
  }

  pushLine(divider);
  pushLine(formatPairLine('Subtotal', formatRp(receipt.subtotal), width));
  if (receipt.extraDiscounts && receipt.extraDiscounts.length > 0) {
    for (const d of receipt.extraDiscounts) {
      pushLine(formatPairLine(d.label, `-${formatRp(d.amount)}`, width));
    }
  } else if ((receipt.discountAmount || 0) > 0) {
    pushLine(
      formatPairLine(
        receipt.discountLabel || 'Diskon',
        `-${formatRp(receipt.discountAmount || 0)}`,
        width
      )
    );
  }
  if ((receipt.taxAmount || 0) > 0) {
    pushLine(
      formatPairLine(
        `${receipt.taxLabel || 'PPN'} (${receipt.taxRatePercent ?? 0}%)`,
        formatRp(receipt.taxAmount || 0),
        width
      )
    );
  }

  pushLine(divider);
  pushBytes(0x1b, 0x45, 0x01); // Bold on
  pushLine(formatPairLine('TOTAL', formatRp(receipt.total), width));
  pushBytes(0x1b, 0x45, 0x00); // Bold off
  pushLine(formatPairLine('Pembayaran', receipt.paymentLabel, width));
  if (typeof receipt.cashReceived === 'number') {
    pushLine(formatPairLine('Dibayar', formatRp(receipt.cashReceived), width));
  }
  if (typeof receipt.changeAmount === 'number') {
    pushLine(formatPairLine('Kembali', formatRp(receipt.changeAmount), width));
  }
  if (receipt.notes) {
    pushLine(divider);
    wrapTextLines(`Catatan: ${receipt.notes}`, width).forEach(pushLine);
  }

  const footer = receipt.footerText ?? settings.footerText;
  if (footer) {
    pushLine(doubleDivider);
    pushBytes(0x1b, 0x61, 0x01); // Center align
    wrapTextLines(footer, width).forEach(pushLine);
  }

  for (let i = 0; i < Math.max(1, settings.feedLines); i++) {
    pushLine('');
  }

  if (settings.autoCut) {
    // GS V 66 0 (partial cut)
    pushBytes(0x1d, 0x56, 0x42, 0x00);
  }

  return new Uint8Array(chunks);
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

async function writeBytesToBluetooth(bytes: Uint8Array): Promise<void> {
  if (!activeBtDevice || !activeBtChar) {
    const paired = await pairBluetoothPrinter();
    if (!paired.ok) {
      throw new Error(paired.error || 'Printer Bluetooth belum terhubung.');
    }
  }
  if (!activeBtChar) {
    throw new Error('Karakteristik printer Bluetooth tidak tersedia.');
  }
  const chunkSize = 20;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const slice = bytes.slice(offset, offset + chunkSize);
    if (activeBtChar.properties?.writeWithoutResponse && activeBtChar.writeValueWithoutResponse) {
      await activeBtChar.writeValueWithoutResponse(slice);
    } else {
      await activeBtChar.writeValue(slice);
    }
    if (offset + chunkSize < bytes.length) {
      await new Promise((r) => window.setTimeout(r, 12));
    }
  }
}

export async function printReceiptWithWirelessPrinter(
  receipt: PrintableReceiptPayload,
  settings: WirelessPrinterSettings,
  onSystemPrintFallback?: () => void
): Promise<{ ok: boolean; mode: WirelessPrinterMode; message: string }> {
  const effectiveCopies = Math.max(1, Math.min(3, settings.copies || 1));

  if (settings.mode === 'bluetooth') {
    try {
      const bytes = buildEscPosReceiptBytes(receipt, settings);
      for (let i = 0; i < effectiveCopies; i++) {
        await writeBytesToBluetooth(bytes);
      }
      return {
        ok: true,
        mode: 'bluetooth',
        message: `Struk terkirim ke printer Bluetooth (${activeBtDevice?.name || 'Thermal'})`,
      };
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal mencetak lewat Bluetooth.';
      return { ok: false, mode: 'bluetooth', message: msg };
    }
  }

  if (settings.mode === 'rawbt') {
    try {
      const bytes = buildEscPosReceiptBytes(receipt, settings);
      const b64 = uint8ToBase64(bytes);
      const link = document.createElement('a');
      link.href = `rawbt:base64,${b64}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return {
        ok: true,
        mode: 'rawbt',
        message: 'Perintah cetak dikirim ke aplikasi RawBT Android',
      };
    } catch {
      return {
        ok: false,
        mode: 'rawbt',
        message: 'Gagal membuka intent RawBT. Pastikan RawBT terpasang di Android.',
      };
    }
  }

  if (settings.mode === 'network') {
    const rawEndpoint = settings.networkEndpoint.trim();
    if (!rawEndpoint) {
      return {
        ok: false,
        mode: 'network',
        message: 'Masukkan IP atau URL Print Bridge Wi-Fi/LAN di pengaturan printer.',
      };
    }
    const targetUrl = /^https?:\/\//i.test(rawEndpoint)
      ? rawEndpoint
      : `http://${rawEndpoint}${settings.networkPort ? `:${settings.networkPort}` : ''}/print`;
    const bytes = buildEscPosReceiptBytes(receipt, settings);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), settings.networkTimeoutMs || 6000);
    try {
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          copies: effectiveCopies,
          paperWidth: settings.paperWidth,
          rawBase64: uint8ToBase64(bytes),
          receipt,
        }),
      });
      if (!res.ok) {
        return {
          ok: false,
          mode: 'network',
          message: `Server printer merespons HTTP ${res.status}. Periksa koneksi Wi-Fi / bridge.`,
        };
      }
      return {
        ok: true,
        mode: 'network',
        message: `Struk terkirim ke printer Wi-Fi/LAN (${targetUrl})`,
      };
    } catch {
      return {
        ok: false,
        mode: 'network',
        message: `Printer Wi-Fi/LAN (${targetUrl}) tidak dapat dijangkau. Gunakan mode AirPrint/Sistem bila mencetak lewat driver OS.`,
      };
    } finally {
      window.clearTimeout(timer);
    }
  }

  if (onSystemPrintFallback) {
    onSystemPrintFallback();
    return {
      ok: true,
      mode: 'system',
      message: 'Membuka dialog cetak wireless sistem (AirPrint / Mopria / Wi-Fi)...',
    };
  }

  openStandalonePrintWindow(receipt, settings);
  return {
    ok: true,
    mode: 'system',
    message: 'Membuka dialog cetak wireless sistem...',
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function openStandalonePrintWindow(
  receipt: PrintableReceiptPayload,
  settings: WirelessPrinterSettings
): void {
  const widthCss =
    settings.paperWidth === '58mm' ? '54mm' : settings.paperWidth === '80mm' ? '74mm' : '180mm';
  const baseFontPx = settings.fontSize === 'small' ? 10 : settings.fontSize === 'large' ? 13 : 11;
  const addressLine = [receipt.address, receipt.city].filter(Boolean).join(', ');
  const footer = receipt.footerText ?? settings.footerText;

  const itemsHtml = receipt.items
    .map(
      (it) => `
      <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px;">
        <div>
          <div style="font-weight:600;">${escapeHtml(it.name)}</div>
          <div style="font-family:monospace;font-size:${baseFontPx - 1}px;color:#444;">
            ${it.qty}x @ ${formatRp(it.unitPrice)}
          </div>
        </div>
        <div style="font-weight:600;white-space:nowrap;font-family:monospace;">${formatRp(it.total)}</div>
      </div>`
    )
    .join('');

  const extrasHtml =
    receipt.extraLines && receipt.extraLines.length > 0
      ? `<div style="border-top:1px dotted #aaa;margin-top:6px;padding-top:6px;">
          ${receipt.extraLines
            .map(
              (ex) => `
              <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:3px;">
                <div>${escapeHtml(ex.name)} (${ex.qty}x)</div>
                <div style="font-family:monospace;">${ex.total > 0 ? formatRp(ex.total) : 'Gratis'}</div>
              </div>`
            )
            .join('')}
        </div>`
      : '';

  const discountsHtml =
    receipt.extraDiscounts && receipt.extraDiscounts.length > 0
      ? receipt.extraDiscounts
          .map(
            (d) =>
              `<div style="display:flex;justify-content:space-between;"><span>${escapeHtml(d.label)}</span><span style="font-family:monospace;">-${formatRp(d.amount)}</span></div>`
          )
          .join('')
      : (receipt.discountAmount || 0) > 0
        ? `<div style="display:flex;justify-content:space-between;"><span>${escapeHtml(receipt.discountLabel || 'Diskon')}</span><span style="font-family:monospace;">-${formatRp(receipt.discountAmount || 0)}</span></div>`
        : '';

  const taxHtml =
    (receipt.taxAmount || 0) > 0
      ? `<div style="display:flex;justify-content:space-between;"><span>${escapeHtml(receipt.taxLabel || 'PPN')} (${receipt.taxRatePercent ?? 0}%)</span><span style="font-family:monospace;">${formatRp(receipt.taxAmount || 0)}</span></div>`
      : '';

  const logoHtml =
    settings.showLogo && receipt.logoUrl
      ? `<img src="${escapeHtml(receipt.logoUrl)}" alt="Logo" style="max-width:64px;max-height:64px;object-fit:contain;margin:0 auto 6px;display:block;border-radius:6px;" />`
      : '';

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(receipt.invoiceId)}</title>
  <style>
    @page { margin: 4mm; size: ${settings.paperWidth === 'a4' ? 'A4' : `${settings.paperWidth} auto`}; }
    body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #111; }
    .receipt { width: ${widthCss}; margin: 0 auto; font-size: ${baseFontPx}px; line-height: 1.35; }
    .center { text-align: center; }
    .sep { border-top: 1px dashed #666; margin: 8px 0; }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="center">
      ${logoHtml}
      ${settings.showBrandName ? `<div style="font-weight:700;font-size:${baseFontPx + 3}px;">${escapeHtml(receipt.brandName)}</div>` : ''}
      ${receipt.subtitle ? `<div style="font-size:${baseFontPx - 1}px;color:#555;">${escapeHtml(receipt.subtitle)}</div>` : ''}
      ${settings.showAddress && addressLine ? `<div style="font-size:${baseFontPx - 1}px;color:#444;margin-top:2px;">${escapeHtml(addressLine)}</div>` : ''}
      ${settings.showPhone && receipt.phone ? `<div style="font-size:${baseFontPx - 1}px;color:#444;">Telp/WA: ${escapeHtml(receipt.phone)}</div>` : ''}
    </div>
    <div class="sep"></div>
    <div style="font-family:monospace;font-size:${baseFontPx - 1}px;">${escapeHtml(receipt.invoiceId)}</div>
    <div style="font-size:${baseFontPx - 1}px;color:#444;">${escapeHtml(receipt.createdAt)}${receipt.cashierName ? ` · Kasir: ${escapeHtml(receipt.cashierName)}` : ''}</div>
    <div>Pelanggan: ${escapeHtml(receipt.customerName)}</div>
    <div class="sep"></div>
    ${itemsHtml}
    ${extrasHtml}
    <div class="sep"></div>
    <div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span style="font-family:monospace;">${formatRp(receipt.subtotal)}</span></div>
    ${discountsHtml}
    ${taxHtml}
    <div style="display:flex;justify-content:space-between;font-weight:700;font-size:${baseFontPx + 2}px;border-top:1px solid #222;padding-top:4px;margin-top:4px;">
      <span>TOTAL</span>
      <span style="font-family:monospace;">${formatRp(receipt.total)}</span>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:2px;"><span>${escapeHtml(receipt.paymentLabel)}</span><span style="font-family:monospace;">${typeof receipt.cashReceived === 'number' ? formatRp(receipt.cashReceived) : '-'}</span></div>
    ${typeof receipt.changeAmount === 'number' ? `<div style="display:flex;justify-content:space-between;font-weight:600;"><span>Kembalian</span><span style="font-family:monospace;">${formatRp(receipt.changeAmount)}</span></div>` : ''}
    ${receipt.notes ? `<div class="sep"></div><div style="font-size:${baseFontPx - 1}px;">Catatan: ${escapeHtml(receipt.notes)}</div>` : ''}
    ${footer ? `<div class="sep"></div><div class="center" style="font-size:${baseFontPx - 1}px;color:#444;">${escapeHtml(footer)}</div>` : ''}
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 2000);
    }
  }, 250);
}

export async function exportReceiptPayloadPng(
  receipt: PrintableReceiptPayload,
  settings?: Partial<WirelessPrinterSettings>
): Promise<void> {
  const showLogo = settings?.showLogo !== false;
  const showBrand = settings?.showBrandName !== false;
  const showAddress = settings?.showAddress !== false;
  const showPhone = settings?.showPhone !== false;

  const width = 680;
  let loadedLogo: HTMLImageElement | null = null;
  if (showLogo && receipt.logoUrl) {
    loadedLogo = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = receipt.logoUrl!;
    });
  }

  const addressLine = [receipt.address, receipt.city].filter(Boolean).join(', ');
  const headerExtra =
    (loadedLogo ? 96 : 0) +
    (showAddress && addressLine ? 28 : 0) +
    (showPhone && receipt.phone ? 26 : 0);
  const itemsHeight = Math.max(1, receipt.items.length + (receipt.extraLines?.length || 0)) * 56;
  const notesExtra = receipt.notes ? 36 : 0;
  const height = 430 + headerExtra + itemsHeight + notesExtra;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#981652';
  ctx.fillRect(0, 0, width, 12);

  let y = 42;
  ctx.textAlign = 'center';
  if (loadedLogo) {
    const scale = Math.min(82 / Math.max(loadedLogo.width, 1), 82 / Math.max(loadedLogo.height, 1));
    const drawW = loadedLogo.width * scale;
    const drawH = loadedLogo.height * scale;
    ctx.drawImage(loadedLogo, (width - drawW) / 2, y, drawW, drawH);
    y += drawH + 18;
  }

  if (showBrand) {
    ctx.fillStyle = '#111827';
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(receipt.brandName.toUpperCase(), width / 2, y + 12);
    y += 34;
  }
  if (receipt.subtitle) {
    ctx.fillStyle = '#6B7280';
    ctx.font = '500 17px system-ui, sans-serif';
    ctx.fillText(receipt.subtitle, width / 2, y + 6);
    y += 24;
  }
  if (showAddress && addressLine) {
    ctx.fillStyle = '#4B5563';
    ctx.font = '400 15px system-ui, sans-serif';
    ctx.fillText(addressLine.slice(0, 72), width / 2, y + 6);
    y += 24;
  }
  if (showPhone && receipt.phone) {
    ctx.fillStyle = '#4B5563';
    ctx.font = '400 15px system-ui, sans-serif';
    ctx.fillText(`Telp / WA: ${receipt.phone}`, width / 2, y + 6);
    y += 24;
  }

  ctx.strokeStyle = '#D1D5DB';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(40, y + 8);
  ctx.lineTo(width - 40, y + 8);
  ctx.stroke();

  y += 38;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#374151';
  ctx.font = '600 17px monospace';
  ctx.fillText(`No. Nota  : ${receipt.invoiceId}`, 44, y);
  y += 26;
  ctx.font = '400 16px system-ui, sans-serif';
  ctx.fillText(`Waktu     : ${receipt.createdAt}`, 44, y);
  y += 24;
  if (receipt.cashierName) {
    ctx.fillText(`Kasir     : ${receipt.cashierName}`, 44, y);
    y += 24;
  }
  ctx.fillText(`Pelanggan : ${receipt.customerName}`, 44, y);
  y += 20;

  ctx.beginPath();
  ctx.moveTo(40, y + 6);
  ctx.lineTo(width - 40, y + 6);
  ctx.stroke();
  y += 34;

  const drawRow = (item: PrintableReceiptLine) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#111827';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(item.name.slice(0, 42), 44, y);
    y += 23;
    ctx.fillStyle = '#6B7280';
    ctx.font = '400 16px monospace';
    ctx.fillText(`${item.qty}x @ ${formatRp(item.unitPrice)}`, 44, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#111827';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(formatRp(item.total), width - 44, y);
    y += 33;
  };
  receipt.items.forEach(drawRow);
  (receipt.extraLines || []).forEach(drawRow);

  ctx.beginPath();
  ctx.moveTo(40, y);
  ctx.lineTo(width - 40, y);
  ctx.stroke();
  y += 28;

  const drawSummary = (label: string, value: string, bold = false) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = bold ? '#111827' : '#374151';
    ctx.font = `${bold ? '700 22px' : '400 17px'} system-ui, sans-serif`;
    ctx.fillText(label, 44, y);
    ctx.textAlign = 'right';
    ctx.fillText(value, width - 44, y);
    y += bold ? 32 : 26;
  };

  drawSummary('Subtotal', formatRp(receipt.subtotal));
  if ((receipt.discountAmount || 0) > 0) {
    drawSummary(receipt.discountLabel || 'Diskon', `-${formatRp(receipt.discountAmount || 0)}`);
  }
  if ((receipt.taxAmount || 0) > 0) {
    drawSummary(
      `${receipt.taxLabel || 'PPN'} (${receipt.taxRatePercent ?? 0}%)`,
      formatRp(receipt.taxAmount || 0)
    );
  }
  drawSummary('TOTAL', formatRp(receipt.total), true);
  drawSummary(
    receipt.paymentLabel,
    typeof receipt.cashReceived === 'number' ? formatRp(receipt.cashReceived) : '-'
  );
  if (typeof receipt.changeAmount === 'number') {
    drawSummary('Kembalian', formatRp(receipt.changeAmount));
  }
  if (receipt.notes) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#4B5563';
    ctx.font = '400 15px system-ui, sans-serif';
    ctx.fillText(`Catatan: ${receipt.notes.slice(0, 62)}`, 44, y + 6);
    y += 28;
  }

  const footer = receipt.footerText ?? settings?.footerText;
  if (footer) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6B7280';
    ctx.font = '500 15px system-ui, sans-serif';
    ctx.fillText(footer.slice(0, 68), width / 2, Math.min(height - 22, y + 22));
  }

  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = `Struk_${receipt.invoiceId.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
