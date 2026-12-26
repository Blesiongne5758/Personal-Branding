import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { subscribeBalqisUiAction } from '../utils/balqisActions';
import { parseProductQrPayload } from '../utils/productQr';
import { ProductQrScanner } from './ProductQrScanner';

type CameraMode = 'photo' | 'qr';
type FacingMode = 'environment' | 'user';

export function BalqisCameraModal() {
  const { products, navigate, showToast } = useAtelier();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<CameraMode>('photo');
  const [facing, setFacing] = useState<FacingMode>('environment');
  const [streamReady, setStreamReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [lastScanNotice, setLastScanNotice] = useState<{ text: string; ok: boolean } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopPhotoStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore track stop error
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStreamReady(false);
  }, []);

  const startPhotoStream = useCallback(
    async (targetFacing: FacingMode) => {
      stopPhotoStream();
      setCameraError(null);
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('Perangkat atau browser ini belum mendukung akses kamera.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: targetFacing } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setStreamReady(true);
      } catch {
        setCameraError('Izin kamera belum aktif atau kamera sedang digunakan aplikasi lain.');
      }
    },
    [stopPhotoStream]
  );

  useEffect(() => {
    return subscribeBalqisUiAction((evt) => {
      if (evt.type !== 'camera-control') return;
      if (evt.action === 'close') {
        stopPhotoStream();
        setCapturedUrl(null);
        setOpen(false);
        return;
      }
      const nextMode: CameraMode = evt.mode === 'qr' ? 'qr' : 'photo';
      const nextFacing: FacingMode = evt.facing === 'user' ? 'user' : 'environment';
      setCapturedUrl(null);
      setLastScanNotice(null);
      setMode(nextMode);
      setFacing(nextFacing);
      setOpen(true);
    });
  }, [stopPhotoStream]);

  useEffect(() => {
    if (!open || mode !== 'photo' || capturedUrl) {
      stopPhotoStream();
      return;
    }
    void startPhotoStream(facing);
    return () => {
      stopPhotoStream();
    };
  }, [open, mode, facing, capturedUrl, startPhotoStream, stopPhotoStream]);

  const handleClose = () => {
    stopPhotoStream();
    setCapturedUrl(null);
    setLastScanNotice(null);
    setOpen(false);
  };

  const handleFlipCamera = () => {
    setCapturedUrl(null);
    setFacing((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleSnapPhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (facing === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setCapturedUrl(canvas.toDataURL('image/jpeg', 0.92));
    showToast('Foto berhasil diambil');
  };

  const handleDownloadPhoto = () => {
    if (!capturedUrl) return;
    const link = document.createElement('a');
    link.href = capturedUrl;
    link.download = `bunawan-kamera-${Date.now()}.jpg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast('Foto disimpan ke perangkat');
  };

  const handleQrScan = (decodedText: string) => {
    const matchedProduct = parseProductQrPayload(decodedText, products);
    if (matchedProduct) {
      setLastScanNotice({ text: `QR ditemukan: ${matchedProduct.name}`, ok: true });
      showToast('QR produk berhasil dipindai');
      window.setTimeout(() => {
        handleClose();
        navigate('detail', { productId: matchedProduct.id });
      }, 350);
      return;
    }
    setLastScanNotice({ text: `Kode terbaca: ${decodedText}`, ok: false });
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kamera Perangkat Bunawan Atelier"
      className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-lg rounded-3xl overflow-hidden bg-glass-surface border border-champagne-cream/40 shadow-2xl text-on-glass-surface flex flex-col max-h-[92dvh]">
        <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-on-glass-surface/15">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-champagne-cream text-[20px]" aria-hidden="true">
              photo_camera
            </span>
            <span className="font-headline text-sm font-semibold truncate">
              {mode === 'qr' ? 'Kamera Scan QR Produk' : 'Kamera Perangkat'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCapturedUrl(null);
                setMode(mode === 'photo' ? 'qr' : 'photo');
              }}
              className="px-2.5 py-1 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 font-body text-[11px] font-semibold transition-colors"
            >
              {mode === 'photo' ? 'Mode QR' : 'Mode Foto'}
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Tutup kamera"
              className="w-8 h-8 rounded-full bg-on-glass-surface/15 hover:bg-rose-500/80 flex items-center justify-center transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>

        <div className="p-3 sm:p-4 overflow-y-auto flex-1 flex flex-col gap-3">
          {mode === 'qr' ? (
            <ProductQrScanner
              onScan={handleQrScan}
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((s) => !s)}
              lastScanNotice={lastScanNotice}
            />
          ) : (
            <>
              <div className="relative w-full aspect-[3/4] max-h-[58dvh] rounded-2xl overflow-hidden bg-black flex items-center justify-center">
                {capturedUrl ? (
                  <img
                    src={capturedUrl}
                    alt="Hasil jepretan kamera perangkat"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className={`w-full h-full object-cover ${facing === 'user' ? 'scale-x-[-1]' : ''}`}
                  />
                )}

                {!capturedUrl && !streamReady && !cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/80 bg-black/60">
                    <span className="material-symbols-outlined text-[28px] animate-pulse" aria-hidden="true">
                      videocam
                    </span>
                    <span className="font-body text-xs">Membuka kamera perangkat...</span>
                  </div>
                )}

                {cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center bg-black/85">
                    <span className="material-symbols-outlined text-[32px] text-rose-300" aria-hidden="true">
                      no_photography
                    </span>
                    <p className="font-body text-xs text-white/90 leading-relaxed">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => void startPhotoStream(facing)}
                      className="px-4 py-2 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-xs font-semibold"
                    >
                      Coba Buka Lagi
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-center gap-3">
                {capturedUrl ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setCapturedUrl(null)}
                      className="px-4 py-2.5 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 font-body text-xs font-semibold flex items-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        replay
                      </span>
                      <span>Ulangi</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPhoto}
                      className="px-5 py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-xs font-semibold flex items-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        download
                      </span>
                      <span>Simpan Foto</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleFlipCamera}
                      aria-label="Balik kamera depan atau belakang"
                      className="w-11 h-11 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 flex items-center justify-center transition-colors"
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        flip_camera_ios
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={!streamReady}
                      onClick={handleSnapPhoto}
                      aria-label="Ambil foto"
                      className="w-16 h-16 rounded-full bg-champagne-cream text-on-champagne-cream shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition-transform disabled:opacity-40"
                    >
                      <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                        camera
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClose}
                      aria-label="Tutup"
                      className="w-11 h-11 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 flex items-center justify-center transition-colors"
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        check
                      </span>
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
