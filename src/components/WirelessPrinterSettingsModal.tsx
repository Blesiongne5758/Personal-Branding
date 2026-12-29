import React, { useRef, useState } from 'react';
import {
  compressLogoFileToDataUrl,
  disconnectBluetoothPrinter,
  getActiveBluetoothPrinterName,
  isWebBluetoothSupported,
  loadWirelessPrinterSettings,
  pairBluetoothPrinter,
  PrintableReceiptPayload,
  PrinterFontSize,
  PrinterPaperWidth,
  printReceiptWithWirelessPrinter,
  saveWirelessPrinterSettings,
  WirelessPrinterMode,
  WirelessPrinterSettings,
} from '../utils/wirelessPrinter';

interface WirelessPrinterSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onSaved?: (settings: WirelessPrinterSettings) => void;
  showToast: (msg: string) => void;
  defaultBrandName?: string;
  defaultLogoUrl?: string;
  defaultAddress?: string;
  defaultPhone?: string;
  allowCustomHeader?: boolean;
  headerNote?: string;
}

const MODE_OPTIONS: Array<{
  id: WirelessPrinterMode;
  label: string;
  desc: string;
  icon: string;
}> = [
  {
    id: 'system',
    label: 'AirPrint / Sistem',
    desc: 'Wi-Fi, Mopria, AirPrint & driver OS',
    icon: 'print',
  },
  {
    id: 'bluetooth',
    label: 'Bluetooth Thermal',
    desc: 'Web Bluetooth ESC/POS langsung',
    icon: 'bluetooth',
  },
  {
    id: 'network',
    label: 'Wi-Fi / LAN IP',
    desc: 'HTTP Print Bridge / IP printer',
    icon: 'wifi',
  },
  {
    id: 'rawbt',
    label: 'RawBT Android',
    desc: 'Intent thermal nirkabel Android',
    icon: 'smartphone',
  },
];

export function WirelessPrinterSettingsModal({
  open,
  onClose,
  onSaved,
  showToast,
  defaultBrandName = 'BUNAWAN ATELIER',
  defaultLogoUrl = '',
  defaultAddress = '',
  defaultPhone = '',
  allowCustomHeader = true,
  headerNote,
}: WirelessPrinterSettingsModalProps) {
  const [settings, setSettings] = useState<WirelessPrinterSettings>(() =>
    loadWirelessPrinterSettings()
  );
  const [pairingBt, setPairingBt] = useState(false);
  const [testingPrint, setTestingPrint] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [activeBtName, setActiveBtName] = useState<string | null>(() =>
    getActiveBluetoothPrinterName()
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const btSupported = isWebBluetoothSupported();

  const patch = (next: Partial<WirelessPrinterSettings>) => {
    setSettings((prev) => ({ ...prev, ...next }));
  };

  const handleSave = () => {
    saveWirelessPrinterSettings(settings);
    onSaved?.(settings);
    showToast('Pengaturan universal wireless printer berhasil disimpan');
    onClose();
  };

  const handlePairBluetooth = async () => {
    setPairingBt(true);
    try {
      const res = await pairBluetoothPrinter();
      if (!res.ok) {
        showToast(res.error || 'Gagal menghubungkan printer Bluetooth');
        return;
      }
      const deviceName = res.deviceName || 'Printer Bluetooth';
      setActiveBtName(deviceName);
      patch({ mode: 'bluetooth', bluetoothDeviceName: deviceName });
      saveWirelessPrinterSettings({
        ...settings,
        mode: 'bluetooth',
        bluetoothDeviceName: deviceName,
      });
      showToast(`Terhubung ke printer Bluetooth: ${deviceName}`);
    } finally {
      setPairingBt(false);
    }
  };

  const handleDisconnectBluetooth = () => {
    disconnectBluetoothPrinter();
    setActiveBtName(null);
    showToast('Koneksi printer Bluetooth diputus');
  };

  const handleLogoUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingLogo(true);
    try {
      const dataUrl = await compressLogoFileToDataUrl(file, 480);
      patch({ customLogoUrl: dataUrl });
      showToast('Logo struk berhasil diunggah');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Gagal memuat file logo');
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const previewLogoUrl = (allowCustomHeader && settings.customLogoUrl) || defaultLogoUrl;
  const previewBrandName =
    (allowCustomHeader && settings.customBrandName.trim()) || defaultBrandName;
  const previewAddress =
    (allowCustomHeader && settings.customAddress.trim()) || defaultAddress;
  const previewPhone = (allowCustomHeader && settings.customPhone.trim()) || defaultPhone;

  const handleTestPrint = async () => {
    setTestingPrint(true);
    try {
      saveWirelessPrinterSettings(settings);
      const samplePayload: PrintableReceiptPayload = {
        brandName: previewBrandName,
        logoUrl: previewLogoUrl || undefined,
        address: previewAddress || 'Jl. Contoh Usaha No. 1, Jakarta',
        phone: previewPhone || undefined,
        subtitle: 'TES CETAK PRINTER WIRELESS',
        invoiceId: 'TEST-PRINT-001',
        createdAt: new Date().toLocaleString('id-ID'),
        cashierName: 'Pengujian Printer',
        customerName: 'Pelanggan Tes',
        items: [
          {
            name: 'Produk Contoh Atelier',
            qty: 1,
            unitPrice: 125000,
            total: 125000,
          },
        ],
        subtotal: 125000,
        total: 125000,
        paymentLabel: 'Tunai',
        cashReceived: 150000,
        changeAmount: 25000,
        notes: `Mode: ${settings.mode.toUpperCase()} · Kertas: ${settings.paperWidth}`,
        footerText: settings.footerText,
      };
      const result = await printReceiptWithWirelessPrinter(samplePayload, settings);
      showToast(result.message);
    } finally {
      setTestingPrint(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan Universal Wireless Printer"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-3xl max-h-[92vh] rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-light-outline-variant/70 flex items-center justify-between gap-3 bg-light-surface-container-low">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                print_connect
              </span>
            </div>
            <div className="min-w-0">
              <h2 className="font-headline text-title-md text-light-on-surface truncate">
                Pengaturan Universal Wireless Printer
              </h2>
              <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                Mendukung Bluetooth ESC/POS, Wi-Fi/LAN IP, RawBT Android, AirPrint &amp; Mopria
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan printer"
            className="w-9 h-9 rounded-full bg-light-surface-container-high hover:bg-light-outline-variant/40 flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 flex flex-col gap-4">
            {/* Mode Koneksi */}
            <div className="flex flex-col gap-2">
              <p className="font-body text-label-sm font-semibold text-light-primary uppercase tracking-wide">
                1. Mode Koneksi Wireless
              </p>
              <div className="grid grid-cols-2 gap-2">
                {MODE_OPTIONS.map((opt) => {
                  const selected = settings.mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => patch({ mode: opt.id })}
                      className={`p-2.5 rounded-xl border text-left transition-colors flex items-start gap-2 ${
                        selected
                          ? 'bg-light-primary-container/60 border-light-primary text-light-on-surface'
                          : 'bg-light-surface-container-low border-light-outline-variant/70 hover:border-light-primary/50 text-light-on-surface-variant'
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-[18px] mt-0.5 shrink-0 ${
                          selected ? 'text-light-primary' : ''
                        }`}
                        aria-hidden="true"
                      >
                        {opt.icon}
                      </span>
                      <div className="min-w-0">
                        <p className="font-body text-xs font-semibold text-light-on-surface leading-tight">
                          {opt.label}
                        </p>
                        <p className="font-body text-[10px] text-light-on-surface-variant leading-tight mt-0.5">
                          {opt.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {settings.mode === 'bluetooth' && (
                <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-body text-xs font-semibold text-light-on-surface">
                        {activeBtName
                          ? `Terhubung: ${activeBtName}`
                          : settings.bluetoothDeviceName
                            ? `Terakhir: ${settings.bluetoothDeviceName}`
                            : 'Belum ada printer Bluetooth terhubung'}
                      </p>
                      <p className="font-body text-[10px] text-light-on-surface-variant">
                        {btSupported
                          ? 'Pastikan printer thermal Bluetooth menyala & dalam jangkauan.'
                          : 'Web Bluetooth tidak didukung di browser ini — gunakan Chrome/Edge atau mode AirPrint/Sistem.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={pairingBt || !btSupported}
                        onClick={() => void handlePairBluetooth()}
                        className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-body text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          bluetooth_searching
                        </span>
                        <span>{pairingBt ? 'Mencari...' : activeBtName ? 'Ganti' : 'Hubungkan'}</span>
                      </button>
                      {activeBtName && (
                        <button
                          type="button"
                          onClick={handleDisconnectBluetooth}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-body text-[11px] font-semibold"
                        >
                          Putus
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {settings.mode === 'network' && (
                <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="sm:col-span-2 flex flex-col gap-1">
                    <span className="font-body text-[11px] font-semibold text-light-on-surface">
                      IP / URL Print Bridge Wi-Fi / LAN
                    </span>
                    <input
                      type="text"
                      value={settings.networkEndpoint}
                      onChange={(e) => patch({ networkEndpoint: e.target.value })}
                      placeholder="192.168.1.50 atau http://localhost:3333/print"
                      className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-xs"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-body text-[11px] font-semibold text-light-on-surface">
                      Port
                    </span>
                    <input
                      type="text"
                      value={settings.networkPort}
                      onChange={(e) => patch({ networkPort: e.target.value })}
                      placeholder="9100"
                      className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-xs"
                    />
                  </label>
                </div>
              )}

              {settings.mode === 'rawbt' && (
                <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-3 font-body text-[11px] text-light-on-surface-variant">
                  Cocok untuk Android dengan aplikasi <strong>RawBT Print Service</strong> — meneruskan perintah ESC/POS ke printer Bluetooth, Wi-Fi, atau USB.
                </div>
              )}
            </div>

            {/* Ukuran & Opsi Cetak */}
            <div className="flex flex-col gap-2">
              <p className="font-body text-label-sm font-semibold text-light-primary uppercase tracking-wide">
                2. Kertas &amp; Opsi Cetak
              </p>
              <div className="grid grid-cols-3 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-[11px] text-light-on-surface-variant">
                    Lebar Kertas
                  </span>
                  <select
                    value={settings.paperWidth}
                    onChange={(e) =>
                      patch({ paperWidth: e.target.value as PrinterPaperWidth })
                    }
                    className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-xs"
                  >
                    <option value="58mm">Thermal 58mm</option>
                    <option value="80mm">Thermal 80mm</option>
                    <option value="a4">Kertas A4</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-[11px] text-light-on-surface-variant">
                    Ukuran Huruf
                  </span>
                  <select
                    value={settings.fontSize}
                    onChange={(e) => patch({ fontSize: e.target.value as PrinterFontSize })}
                    className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-xs"
                  >
                    <option value="small">Kecil</option>
                    <option value="normal">Normal</option>
                    <option value="large">Besar</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-[11px] text-light-on-surface-variant">
                    Salinan
                  </span>
                  <select
                    value={settings.copies}
                    onChange={(e) =>
                      patch({
                        copies: (Number(e.target.value) === 2
                          ? 2
                          : Number(e.target.value) === 3
                            ? 3
                            : 1) as 1 | 2 | 3,
                      })
                    }
                    className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-xs"
                  >
                    <option value={1}>1 rangkap</option>
                    <option value={2}>2 rangkap</option>
                    <option value={3}>3 rangkap</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="inline-flex items-center gap-2 font-body text-xs text-light-on-surface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoCut}
                    onChange={(e) => patch({ autoCut: e.target.checked })}
                  />
                  <span>Potong kertas otomatis</span>
                </label>
                <label className="inline-flex items-center gap-2 font-body text-xs text-light-on-surface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoPrintAfterSale}
                    onChange={(e) => patch({ autoPrintAfterSale: e.target.checked })}
                  />
                  <span>Cetak otomatis selesai bayar</span>
                </label>
              </div>
            </div>

            {/* Format Header Struk */}
            <div className="flex flex-col gap-2">
              <p className="font-body text-label-sm font-semibold text-light-primary uppercase tracking-wide">
                3. Format Header Struk Belanja
              </p>
              <div className="flex flex-wrap gap-3">
                <label className="inline-flex items-center gap-1.5 font-body text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showLogo}
                    onChange={(e) => patch({ showLogo: e.target.checked })}
                  />
                  <span>Logo</span>
                </label>
                <label className="inline-flex items-center gap-1.5 font-body text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showBrandName}
                    onChange={(e) => patch({ showBrandName: e.target.checked })}
                  />
                  <span>Brand Usaha</span>
                </label>
                <label className="inline-flex items-center gap-1.5 font-body text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showAddress}
                    onChange={(e) => patch({ showAddress: e.target.checked })}
                  />
                  <span>Alamat Usaha</span>
                </label>
                <label className="inline-flex items-center gap-1.5 font-body text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showPhone}
                    onChange={(e) => patch({ showPhone: e.target.checked })}
                  />
                  <span>Telp / WA</span>
                </label>
                <label className="inline-flex items-center gap-1.5 font-body text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showQrCode}
                    onChange={(e) => patch({ showQrCode: e.target.checked })}
                  />
                  <span>QR Struk</span>
                </label>
              </div>

              {headerNote && (
                <p className="font-body text-[11px] text-light-on-surface-variant bg-light-surface-container-low rounded-lg px-2.5 py-1.5 border border-light-outline-variant/60">
                  {headerNote}
                </p>
              )}

              {allowCustomHeader && (
                <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {settings.customLogoUrl ? (
                      <img
                        src={settings.customLogoUrl}
                        alt="Logo struk"
                        className="w-12 h-12 rounded-lg object-contain bg-white border border-light-outline-variant p-1"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-light-surface-container-high border border-dashed border-light-outline-variant flex items-center justify-center text-light-on-surface-variant">
                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                          image
                        </span>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => void handleLogoUpload(e.target.files?.[0] || null)}
                      />
                      <button
                        type="button"
                        disabled={uploadingLogo}
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary font-body text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          upload
                        </span>
                        <span>{uploadingLogo ? 'Memproses...' : 'Upload Logo Struk'}</span>
                      </button>
                      {settings.customLogoUrl && (
                        <button
                          type="button"
                          onClick={() => patch({ customLogoUrl: '' })}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-body text-[11px]"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={settings.customBrandName}
                      onChange={(e) => patch({ customBrandName: e.target.value })}
                      placeholder={`Brand usaha (default: ${defaultBrandName})`}
                      className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-xs"
                    />
                    <input
                      type="text"
                      value={settings.customPhone}
                      onChange={(e) => patch({ customPhone: e.target.value })}
                      placeholder="No. Telp / WA usaha"
                      className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-xs"
                    />
                  </div>
                  <input
                    type="text"
                    value={settings.customAddress}
                    onChange={(e) => patch({ customAddress: e.target.value })}
                    placeholder="Alamat usaha pada header struk (opsional override cabang)"
                    className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-xs"
                  />
                </div>
              )}

              <input
                type="text"
                value={settings.footerText}
                onChange={(e) => patch({ footerText: e.target.value })}
                placeholder="Catatan kaki struk (contoh: Terima kasih telah berbelanja!)"
                className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 font-body text-xs"
              />
            </div>
          </div>

          {/* Live Receipt Header Preview */}
          <div className="lg:col-span-5 flex flex-col gap-2">
            <p className="font-body text-label-sm font-semibold text-light-on-surface-variant uppercase tracking-wide">
              Pratinjau Format Struk ({settings.paperWidth})
            </p>
            <div className="rounded-xl bg-stone-100 border border-stone-200 p-4 flex justify-center">
              <div
                className={`w-full bg-white text-neutral-900 rounded-lg shadow-sm border border-neutral-200 p-3.5 flex flex-col gap-2 ${
                  settings.paperWidth === '58mm' ? 'max-w-[220px]' : 'max-w-[280px]'
                }`}
              >
                <div className="text-center border-b border-dashed border-neutral-300 pb-2.5 flex flex-col items-center gap-0.5">
                  {settings.showLogo && previewLogoUrl && (
                    <img
                      src={previewLogoUrl}
                      alt="Pratinjau Logo"
                      className="w-12 h-12 object-contain rounded mb-1"
                    />
                  )}
                  {settings.showBrandName && (
                    <p className="font-headline text-sm font-bold leading-tight">
                      {previewBrandName}
                    </p>
                  )}
                  {settings.showAddress && previewAddress && (
                    <p className="font-body text-[10px] text-neutral-500 leading-snug">
                      {previewAddress}
                    </p>
                  )}
                  {settings.showPhone && previewPhone && (
                    <p className="font-body text-[10px] text-neutral-500">
                      Telp/WA: {previewPhone}
                    </p>
                  )}
                  <p className="font-mono text-[9px] text-neutral-400 mt-1">
                    POS-2026-0001 · Contoh Nota
                  </p>
                </div>

                <div className="flex justify-between text-[11px]">
                  <span>Contoh Produk × 1</span>
                  <span className="font-mono">Rp125.000</span>
                </div>
                <div className="border-t border-dashed border-neutral-300 pt-1.5 flex justify-between font-bold text-xs">
                  <span>TOTAL</span>
                  <span className="font-mono">Rp125.000</span>
                </div>
                {settings.footerText && (
                  <p className="text-center text-[10px] text-neutral-500 pt-1.5 border-t border-dashed border-neutral-300">
                    {settings.footerText}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-5 py-3 border-t border-light-outline-variant/70 bg-light-surface-container-low flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={testingPrint}
            onClick={() => void handleTestPrint()}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-champagne-cream text-on-champagne-cream border border-light-outline-variant/70 font-body text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              receipt_long
            </span>
            <span>{testingPrint ? 'Mencetak...' : 'Cetak Tes'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-light-surface-container-high font-body text-xs font-semibold text-light-on-surface"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[38px] px-4 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-body text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                save
              </span>
              <span>Simpan Pengaturan</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
