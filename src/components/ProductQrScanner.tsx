import jsQR from 'jsqr';
import React, { useCallback, useEffect, useRef, useState } from 'react';

interface ProductQrScannerProps {
  onScan: (decodedText: string) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  lastScanNotice?: { text: string; ok: boolean } | null;
}

interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect: (source: ImageBitmapSource) => Promise<DetectedBarcode[]>;
}

interface WindowWithBarcodeDetector extends Window {
  BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorInstance;
}

function playScanBeep(success = true) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(success ? 880 : 320, ctx.currentTime);
    if (success) {
      osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.08);
    }
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 250);
  } catch {
    // ignore WebAudio failures when muted or blocked
  }
}

export function ProductQrScanner({
  onScan,
  soundEnabled,
  onToggleSound,
  lastScanNotice,
}: ProductQrScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafTimerRef = useRef<number | null>(null);
  const detectorRef = useRef<BarcodeDetectorInstance | null>(null);
  const onScanRef = useRef(onScan);
  const soundEnabledRef = useRef(soundEnabled);
  const lastCodeTimeRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const isScanningFrameRef = useRef(false);

  onScanRef.current = onScan;
  soundEnabledRef.current = soundEnabled;

  const [cameraActive, setCameraActive] = useState(false);
  const [startingCamera, setStartingCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const stopCamera = useCallback(() => {
    if (rafTimerRef.current !== null) {
      window.clearTimeout(rafTimerRef.current);
      rafTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      const videoEl = videoRef.current;
      videoEl.setAttribute('playsinline', 'true');
      if (videoEl.srcObject !== streamRef.current) {
        videoEl.srcObject = streamRef.current;
      }
      void videoEl.play().catch(() => {});
    }
  }, [cameraActive]);

  const emitDecodedCode = useCallback((rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) return;
    const now = Date.now();
    // 1.5s cooldown for identical QR code to avoid accidental burst duplicates
    if (
      lastCodeTimeRef.current.code === clean &&
      now - lastCodeTimeRef.current.at < 1500
    ) {
      return;
    }
    lastCodeTimeRef.current = { code: clean, at: now };
    if (soundEnabledRef.current) {
      playScanBeep(true);
    }
    onScanRef.current(clean);
  }, []);

  const scheduleNextFrame = useCallback(() => {
    rafTimerRef.current = window.setTimeout(async () => {
      const video = videoRef.current;
      const stream = streamRef.current;
      if (!video || !stream) return;

      if (
        !isScanningFrameRef.current &&
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      ) {
        isScanningFrameRef.current = true;
        try {
          let decoded: string | null = null;

          // Fast native BarcodeDetector when available
          if (detectorRef.current) {
            try {
              const found = await detectorRef.current.detect(video);
              const val = found.find((b) => Boolean(b.rawValue))?.rawValue;
              if (val) decoded = val;
            } catch {
              // fall back to jsQR below
            }
          }

          // Cross-browser reliable jsQR decoder on offscreen canvas
          if (!decoded) {
            if (!canvasRef.current) {
              canvasRef.current = document.createElement('canvas');
            }
            const canvas = canvasRef.current;
            const maxDim = 640;
            const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
            const w = Math.max(1, Math.round(video.videoWidth * scale));
            const h = Math.max(1, Math.round(video.videoHeight * scale));
            if (canvas.width !== w || canvas.height !== h) {
              canvas.width = w;
              canvas.height = h;
            }
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, w, h);
              const imgData = ctx.getImageData(0, 0, w, h);
              const result = jsQR(imgData.data, w, h, {
                inversionAttempts: 'attemptBoth',
              });
              if (result?.data) {
                decoded = result.data;
              }
            }
          }

          if (decoded) {
            emitDecodedCode(decoded);
          }
        } finally {
          isScanningFrameRef.current = false;
        }
      }

      if (streamRef.current) {
        scheduleNextFrame();
      }
    }, 150);
  }, [emitDecodedCode]);

  const startCamera = useCallback(
    async (overrideDeviceId?: string) => {
      if (typeof window !== 'undefined' && !window.isSecureContext) {
        setCameraError(
          'Akses kamera langsung memerlukan koneksi HTTPS yang aman. Gunakan tombol Scan Foto QR atau input SKU manual di bawah.'
        );
        return;
      }

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Browser atau perangkat ini tidak mendukung akses kamera langsung. Gunakan Scan Foto QR atau input SKU manual di bawah.'
        );
        return;
      }

      stopCamera();
      setStartingCamera(true);
      setCameraError(null);

      try {
        // Initialize native BarcodeDetector if available
        const win = window as WindowWithBarcodeDetector;
        if (typeof win.BarcodeDetector === 'function' && !detectorRef.current) {
          try {
            detectorRef.current = new win.BarcodeDetector({ formats: ['qr_code'] });
          } catch {
            detectorRef.current = null;
          }
        }

        const targetId = overrideDeviceId ?? selectedDeviceId;
        const primaryConstraints: MediaStreamConstraints = {
          audio: false,
          video: targetId
            ? { deviceId: { exact: targetId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : {
                facingMode: { ideal: 'environment' },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
        };

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(primaryConstraints);
        } catch (primaryErr: unknown) {
          const pName = primaryErr instanceof Error ? primaryErr.name : '';
          if (pName === 'OverconstrainedError' || pName === 'ConstraintNotSatisfiedError' || targetId) {
            // Retry with basic environment camera or generic video constraint
            try {
              stream = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: { facingMode: 'environment' },
              });
            } catch {
              stream = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: true,
              });
            }
          } else {
            throw primaryErr;
          }
        }

        streamRef.current = stream;

        // Enumerate devices once permission is granted
        try {
          const allDevices = await navigator.mediaDevices.enumerateDevices();
          const videoDevices = allDevices.filter((d) => d.kind === 'videoinput');
          setCameras(videoDevices);
          const activeTrack = stream.getVideoTracks()[0];
          const activeDeviceId = activeTrack?.getSettings()?.deviceId;
          if (activeDeviceId && !targetId) {
            setSelectedDeviceId(activeDeviceId);
          }
          // Check hardware torch support
          if (activeTrack && typeof activeTrack.getCapabilities === 'function') {
            const caps = activeTrack.getCapabilities() as MediaTrackCapabilities & {
              torch?: boolean;
            };
            setTorchSupported(Boolean(caps?.torch));
          }
        } catch {
          // ignore enumeration failures
        }

        const videoEl = videoRef.current;
        if (videoEl) {
          videoEl.setAttribute('playsinline', 'true');
          videoEl.srcObject = stream;
          await videoEl.play().catch(() => {});
        }

        setCameraActive(true);
        scheduleNextFrame();
      } catch (err: unknown) {
        stopCamera();
        const errName = err instanceof Error ? err.name : '';
        const msg = err instanceof Error ? err.message : '';
        if (
          errName === 'NotAllowedError' ||
          errName === 'PermissionDeniedError' ||
          /permission|denied|notallowed|policy/i.test(msg)
        ) {
          let blockedBySystem = false;
          try {
            if (navigator.permissions?.query) {
              const status = await navigator.permissions.query({
                name: 'camera' as PermissionName,
              });
              blockedBySystem = status.state === 'denied';
            }
          } catch {
            // ignore permissions query error
          }
          setCameraError(
            blockedBySystem
              ? 'Izin kamera diblokir di pengaturan browser/perangkat. Aktifkan izin Kamera pada ikon gembok/setelan situs browser (atau buka di tab browser penuh), lalu tekan Buka Kamera Scan. Sebagai alternatif cepat, gunakan Scan Foto QR.'
              : 'Izin kamera belum diberikan atau dibatasi oleh frame pratinjau. Klik Izinkan Kamera pada prompt browser atau gunakan tombol Scan Foto QR di atas.'
          );
        } else if (
          errName === 'NotFoundError' ||
          errName === 'DevicesNotFoundError' ||
          /notfound|devicenotfound/i.test(msg)
        ) {
          setCameraError(
            'Kamera perangkat tidak terdeteksi. Anda tetap bisa scan lewat Scan Foto QR atau ketik/scan SKU di bawah.'
          );
        } else if (
          errName === 'NotReadableError' ||
          errName === 'TrackStartError'
        ) {
          setCameraError(
            'Kamera sedang dipakai oleh aplikasi lain. Tutup aplikasi kamera lain lalu coba lagi, atau gunakan Scan Foto QR.'
          );
        } else {
          setCameraError(
            'Kamera belum dapat dibuka di perangkat ini. Anda dapat mengunggah foto QR atau memakai input SKU.'
          );
        }
      } finally {
        setStartingCamera(false);
      }
    },
    [scheduleNextFrame, selectedDeviceId, stopCamera]
  );

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const nextTorch = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: nextTorch } as MediaTrackConstraintSet],
      });
      setTorchOn(nextTorch);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleDecodeQrImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const maxDim = 1200;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const result = jsQR(imgData.data, w, h, {
          inversionAttempts: 'attemptBoth',
        });
        if (result?.data) {
          lastCodeTimeRef.current = { code: '', at: 0 };
          emitDecodedCode(result.data);
          setCameraError(null);
        } else {
          if (soundEnabledRef.current) playScanBeep(false);
          setCameraError('Kode QR tidak terbaca pada foto tersebut. Pastikan gambar QR jelas dan tidak buram.');
        }
      };
      img.onerror = () => {
        setCameraError('File gambar tidak dapat diproses.');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/80 p-3 sm:p-3.5 flex flex-col gap-3 min-w-0">
      {/* Scanner Controls Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2 min-w-0">
          <span className="material-symbols-outlined text-[20px] text-light-primary shrink-0 mt-0.5 sm:mt-0" aria-hidden="true">
            qr_code_scanner
          </span>
          <div className="min-w-0">
            <h3 className="font-body text-title-md text-light-on-surface truncate">
              Pemindai Kamera QR Produk
            </h3>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Arahkan label QR produk yang sudah dicetak ke kamera perangkat
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-body text-label-sm transition-colors whitespace-nowrap ${
              soundEnabled
                ? 'bg-light-surface-container-low border-light-primary/40 text-light-primary'
                : 'bg-light-surface-container-high border-light-outline-variant text-light-on-surface-variant'
            }`}
          >
            <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
              {soundEnabled ? 'volume_up' : 'volume_off'}
            </span>
            <span className="truncate">{soundEnabled ? 'Suara: Aktif' : 'Suara: Mati'}</span>
          </button>

          <label className="min-h-[40px] cursor-pointer inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:border-light-primary transition-colors whitespace-nowrap">
            <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
              upload_file
            </span>
            <span className="truncate">Scan Foto QR</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleDecodeQrImageFile(f);
                e.currentTarget.value = '';
              }}
            />
          </label>

          {torchSupported && cameraActive && (
            <button
              type="button"
              onClick={handleToggleTorch}
              aria-pressed={torchOn}
              className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-body text-label-sm transition-colors whitespace-nowrap ${
                torchOn
                  ? 'bg-champagne-cream border-light-secondary text-on-champagne-cream'
                  : 'bg-light-surface-container-high border-light-outline-variant text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                {torchOn ? 'flashlight_on' : 'flashlight_off'}
              </span>
              <span>Lampu</span>
            </button>
          )}

          {cameraActive ? (
            <button
              type="button"
              onClick={stopCamera}
              className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-error text-light-on-error font-body text-label-sm font-semibold hover:opacity-95 transition-opacity whitespace-nowrap ${
                torchSupported ? '' : 'col-span-2 sm:col-auto'
              }`}
            >
              <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                videocam_off
              </span>
              <span>Matikan Kamera</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startCamera()}
              disabled={startingCamera}
              className="col-span-2 sm:col-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-body text-label-sm font-semibold hover:bg-light-primary-container transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                photo_camera
              </span>
              <span>{startingCamera ? 'Membuka Kamera...' : 'Buka Kamera Scan'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Camera Selection Dropdown (when > 1 camera exists) */}
      {cameras.length > 1 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
          <label
            htmlFor="kasir-camera-select"
            className="font-body text-label-sm text-light-on-surface-variant shrink-0"
          >
            Pilih Kamera:
          </label>
          <select
            id="kasir-camera-select"
            value={selectedDeviceId}
            onChange={(e) => {
              const nextId = e.target.value;
              setSelectedDeviceId(nextId);
              if (cameraActive) {
                void startCamera(nextId);
              }
            }}
            className="w-full sm:flex-1 min-w-0 h-9 rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
          >
            {cameras.map((cam, idx) => (
              <option key={cam.deviceId || idx} value={cam.deviceId}>
                {cam.label || `Kamera ${idx + 1}`}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Live Camera Viewport */}
      <div className="relative w-full aspect-[4/3] sm:aspect-[16/9] min-h-[245px] sm:min-h-[220px] max-h-[360px] rounded-xl overflow-hidden bg-glass-surface border border-light-outline-variant/60 flex items-center justify-center">
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
        />

        {cameraActive ? (
          <>
            {/* Corner Targeting Frame */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-6 sm:pb-0">
              <div className="relative w-40 h-40 sm:w-52 sm:h-52">
                <span className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-champagne-cream rounded-tl-md" />
                <span className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-champagne-cream rounded-tr-md" />
                <span className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-champagne-cream rounded-bl-md" />
                <span className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-champagne-cream rounded-br-md" />
              </div>
            </div>
            <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 max-w-[calc(100%-24px)] px-3 py-1 rounded-md bg-black/75 text-white font-body text-[11px] truncate text-center">
              Kamera aktif · Posisikan QR di dalam bingkai
            </div>
          </>
        ) : (
          <div className="p-4 sm:p-5 text-center flex flex-col items-center gap-2.5 max-w-md">
            <div className="w-12 h-12 rounded-xl bg-champagne-cream/15 text-champagne-cream flex items-center justify-center">
              <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                qr_code_2
              </span>
            </div>
            <p className="font-body text-body-md text-on-glass-surface text-balance">
              Tekan <strong className="font-semibold">Buka Kamera Scan</strong> untuk memindai label QR produk langsung dari kamera HP atau webcam.
            </p>
            <button
              type="button"
              onClick={() => void startCamera()}
              disabled={startingCamera}
              className="mt-0.5 min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-champagne-cream text-on-champagne-cream font-body text-label-lg font-semibold hover:opacity-95 transition-opacity whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                photo_camera
              </span>
              <span>{startingCamera ? 'Membuka Kamera...' : 'Mulai Scan Kamera'}</span>
            </button>
          </div>
        )}
      </div>

      {cameraError && (
        <div
          role="alert"
          className="rounded-lg bg-light-error-container text-light-on-error-container px-3 py-2.5 font-body text-label-sm flex flex-col gap-2"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="leading-snug">{cameraError}</span>
            <button
              type="button"
              onClick={() => setCameraError(null)}
              className="font-semibold underline shrink-0"
            >
              Tutup
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void startCamera()}
              disabled={startingCamera}
              className="min-h-[34px] px-3 py-1 rounded-md bg-light-on-error-container text-light-error-container font-semibold inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                refresh
              </span>
              <span>{startingCamera ? 'Membuka...' : 'Coba Buka Kamera Lagi'}</span>
            </button>
            <label className="cursor-pointer min-h-[34px] px-3 py-1 rounded-md bg-white/85 text-neutral-900 font-semibold inline-flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                photo_camera
              </span>
              <span>Ambil / Pilih Foto QR</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleDecodeQrImageFile(f);
                  e.currentTarget.value = '';
                }}
              />
            </label>
          </div>
        </div>
      )}

      {lastScanNotice && (
        <div
          role="status"
          className={`rounded-lg px-3 py-2 font-body text-label-sm flex items-start sm:items-center gap-2 ${
            lastScanNotice.ok
              ? 'bg-light-primary/10 text-light-primary border border-light-primary/30'
              : 'bg-light-error-container text-light-on-error-container'
          }`}
        >
          <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true">
            {lastScanNotice.ok ? 'check_circle' : 'warning'}
          </span>
          <span className="leading-snug break-words">{lastScanNotice.text}</span>
        </div>
      )}
    </div>
  );
}
