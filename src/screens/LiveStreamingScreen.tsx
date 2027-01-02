import Hls from 'hls.js';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { useAtelier } from '../context/AtelierContext';
import {
  IMAGES,
  classifyLiveStreamSource,
  formatRp,
  isSafeHttpUrl,
  normalizeTikTokHandle,
  toTikTokLiveWebUrl,
} from '../data/initialData';

interface LiveProbeState {
  status: 'live' | 'offline' | 'blocked' | 'not_found' | 'error';
  isLive: boolean;
  roomId: string | null;
  title: string | null;
  nickname: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  viewerCount: number | null;
  hlsPullUrl: string | null;
  flvPullUrl: string | null;
  message: string;
  checkedAt: string;
}

export function LiveStreamingScreen() {
  const {
    tiktokLiveSettings,
    discountVouchers,
    isAdminAuthed,
    goBack,
    navigate,
    showToast,
    bookingSettings,
  } = useAtelier();

  const [playerFrameMode, setPlayerFrameMode] = useState<'portrait' | 'wide'>('portrait');
  const [liveProbe, setLiveProbe] = useState<LiveProbeState | null>(null);
  const [probingLive, setProbingLive] = useState(false);
  const [hlsError, setHlsError] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(true);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const normalizedHandle = useMemo(
    () => normalizeTikTokHandle(tiktokLiveSettings.channelHandle),
    [tiktokLiveSettings.channelHandle]
  );

  const safeLiveUrl = isSafeHttpUrl(tiktokLiveSettings.liveUrl)
    ? tiktokLiveSettings.liveUrl
    : toTikTokLiveWebUrl(normalizedHandle);

  const checkTikTokStatus = useCallback(
    async (forceRefresh = false) => {
      setProbingLive(true);
      try {
        const res = await fetch(
          `/api/tiktok/live-status?handle=${encodeURIComponent(normalizedHandle)}&refresh=${
            forceRefresh ? '1' : '0'
          }`
        );
        if (!res.ok) return;
        const data = (await res.json()) as LiveProbeState;
        setLiveProbe(data);
        if (forceRefresh && data.message) {
          showToast(data.message);
        }
      } catch {
        // ignore transient network polling failure
      } finally {
        setProbingLive(false);
      }
    },
    [normalizedHandle, showToast]
  );

  useEffect(() => {
    if (tiktokLiveSettings.autoDetectLive === false) return;
    void checkTikTokStatus(false);
    const intervalId = window.setInterval(() => {
      void checkTikTokStatus(false);
    }, 30000);
    return () => window.clearInterval(intervalId);
  }, [checkTikTokStatus, tiktokLiveSettings.autoDetectLive]);

  const activeSource = useMemo(() => {
    const manualCandidates = [tiktokLiveSettings.streamUrl, tiktokLiveSettings.embedUrl]
      .map((s) => (s || '').trim())
      .filter(Boolean);

    for (const candidate of manualCandidates) {
      const classified = classifyLiveStreamSource(candidate);
      if (
        classified.kind === 'hls' ||
        classified.kind === 'video' ||
        classified.kind === 'youtube' ||
        classified.kind === 'tiktok-embed' ||
        classified.kind === 'iframe'
      ) {
        return classified;
      }
    }

    if (liveProbe?.hlsPullUrl) {
      const probeClassified = classifyLiveStreamSource(liveProbe.hlsPullUrl);
      if (probeClassified.playUrl) {
        return { kind: 'hls' as const, playUrl: liveProbe.hlsPullUrl, rawUrl: liveProbe.hlsPullUrl };
      }
    }

    return { kind: 'none' as const, playUrl: null, rawUrl: safeLiveUrl };
  }, [
    tiktokLiveSettings.streamUrl,
    tiktokLiveSettings.embedUrl,
    liveProbe?.hlsPullUrl,
    safeLiveUrl,
  ]);

  const isCurrentlyLive = Boolean(tiktokLiveSettings.isLiveNow || liveProbe?.isLive);

  // Attach HLS.js / native video player whenever activeSource is hls or video
  useEffect(() => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    setHlsError(null);

    const videoEl = videoRef.current;
    if (!videoEl || !activeSource.playUrl) return;
    if (activeSource.kind !== 'hls' && activeSource.kind !== 'video') return;

    if (activeSource.kind === 'video') {
      videoEl.src = activeSource.playUrl;
      videoEl.muted = isMuted;
      void videoEl.play().catch(() => {});
      return;
    }

    const proxiedUrl = `/api/tiktok/stream-proxy?url=${encodeURIComponent(activeSource.playUrl)}`;

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
      });
      hlsRef.current = hls;
      hls.loadSource(proxiedUrl);
      hls.attachMedia(videoEl);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setHlsError(null);
        videoEl.muted = isMuted;
        void videoEl.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_evt, errData) => {
        if (errData.fatal) {
          setHlsError('Siaran sedang menyambung ulang atau sesi TikTok Live telah berakhir.');
          hls.destroy();
        }
      });
      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    }

    if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
      videoEl.src = proxiedUrl;
      videoEl.muted = isMuted;
      void videoEl.play().catch(() => {});
    } else {
      setHlsError('Browser ini belum mendukung pemutar HLS siaran langsung.');
    }
  }, [activeSource.kind, activeSource.playUrl]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted]);

  const publishedSchedules = useMemo(
    () => tiktokLiveSettings.schedules.filter((item) => item.published),
    [tiktokLiveSettings.schedules]
  );

  const activeVouchers = useMemo(
    () => discountVouchers.filter((v) => v.active),
    [discountVouchers]
  );

  const handleCopyLiveUrl = async () => {
    try {
      await navigator.clipboard.writeText(safeLiveUrl);
      showToast('Tautan Live TikTok berhasil disalin');
    } catch {
      showToast('Salin tautan secara manual dari tombol TikTok');
    }
  };

  const effectiveDisplayName =
    liveProbe?.nickname || tiktokLiveSettings.channelDisplayName || 'Bunawan Atelier Official';

  const effectiveViewerLabel =
    typeof liveProbe?.viewerCount === 'number' && liveProbe.viewerCount > 0
      ? `${liveProbe.viewerCount.toLocaleString('id-ID')} penonton aktif`
      : tiktokLiveSettings.viewerCountLabel || 'TikTok Live Studio';

  const effectiveTitle =
    liveProbe?.isLive && liveProbe.title ? liveProbe.title : tiktokLiveSettings.streamTitle;

  const hasPlayablePlayer =
    activeSource.kind === 'hls' ||
    activeSource.kind === 'video' ||
    activeSource.kind === 'youtube' ||
    activeSource.kind === 'tiktok-embed' ||
    activeSource.kind === 'iframe';

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header */}
      <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-6xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => goBack('home')}
              aria-label="Kembali ke Beranda"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">
                Bunawan Atelier · Siaran Langsung
              </p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Live Streaming TikTok
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isCurrentlyLive ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-600 text-white font-body text-label-sm font-semibold shadow-sm">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" aria-hidden="true" />
                <span>LIVE</span>
              </span>
            ) : (
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Terjadwal
              </span>
            )}
            {isAdminAuthed && (
              <button
                type="button"
                onClick={() => navigate('admin', { adminTab: 'movies' })}
                className="hidden sm:inline-flex items-center gap-1 px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm hover:opacity-90"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  tune
                </span>
                <span>Atur di Admin</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 pt-3 md:pt-6 pb-36 md:pb-12 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
        {/* Broadcast Stage Column */}
        <section className="lg:col-span-7 flex flex-col gap-4">
          <div className="rounded-xl bg-glass-surface text-on-glass-surface border border-champagne-cream/40 overflow-hidden shadow-xl">
            {/* Studio Top Strip */}
            <div className="px-4 py-3 border-b border-on-glass-surface/15 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {liveProbe?.avatarUrl ? (
                  <img
                    src={liveProbe.avatarUrl}
                    alt={effectiveDisplayName}
                    className="w-9 h-9 rounded-full object-cover border border-champagne-cream/50 shrink-0"
                  />
                ) : (
                  <span className="w-9 h-9 rounded-full bg-champagne-cream/20 border border-champagne-cream/50 flex items-center justify-center text-champagne-cream shrink-0">
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      live_tv
                    </span>
                  </span>
                )}
                <div className="min-w-0">
                  <p className="font-body text-label-sm text-champagne-cream truncate">
                    {effectiveDisplayName} · {normalizedHandle}
                  </p>
                  <p className="font-body text-[11px] text-on-glass-surface/75 truncate tabular-nums">
                    {effectiveViewerLabel}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={probingLive}
                  onClick={() => void checkTikTokStatus(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-on-glass-surface/10 text-on-glass-surface font-body text-[11px] hover:bg-on-glass-surface/20 disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    refresh
                  </span>
                  <span>{probingLive ? 'Memeriksa...' : 'Segarkan'}</span>
                </button>

                {hasPlayablePlayer && (
                  <div className="inline-flex items-center gap-1 rounded-full bg-on-glass-surface/10 p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPlayerFrameMode('portrait')}
                      className={`px-2.5 py-1 rounded-full font-body text-[11px] transition-colors ${
                        playerFrameMode === 'portrait'
                          ? 'bg-champagne-cream text-on-champagne-cream font-semibold'
                          : 'text-on-glass-surface/80'
                      }`}
                    >
                      9:16
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlayerFrameMode('wide')}
                      className={`px-2.5 py-1 rounded-full font-body text-[11px] transition-colors ${
                        playerFrameMode === 'wide'
                          ? 'bg-champagne-cream text-on-champagne-cream font-semibold'
                          : 'text-on-glass-surface/80'
                      }`}
                    >
                      16:9
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Player Frame / Live Studio Preview */}
            <div className="p-4 bg-black/45">
              {activeSource.kind === 'hls' || activeSource.kind === 'video' ? (
                <div className="flex flex-col items-center gap-2.5">
                  <div
                    className={`relative mx-auto rounded-lg overflow-hidden border border-on-glass-surface/20 bg-black ${
                      playerFrameMode === 'portrait'
                        ? 'w-full max-w-[360px] aspect-[9/16]'
                        : 'w-full aspect-video'
                    }`}
                  >
                    <video
                      ref={videoRef}
                      controls
                      playsInline
                      autoPlay
                      muted={isMuted}
                      poster={liveProbe?.coverUrl || undefined}
                      className="w-full h-full object-contain bg-black"
                    />
                    {isMuted && !hlsError && (
                      <button
                        type="button"
                        onClick={() => setIsMuted(false)}
                        className="absolute top-3 right-3 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-black/75 border border-white/25 text-white font-body text-[11px] hover:bg-black/90"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          volume_off
                        </span>
                        <span>Aktifkan Suara</span>
                      </button>
                    )}
                    {hlsError && (
                      <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-5 text-center gap-3">
                        <p className="font-body text-label-lg text-white">{hlsError}</p>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => void checkTikTokStatus(true)}
                            className="px-4 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold"
                          >
                            Coba Sambung Ulang
                          </button>
                          <a
                            href={safeLiveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-4 py-1.5 rounded-full bg-white/15 border border-white/25 text-white font-body text-label-sm"
                          >
                            Buka di TikTok
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : activeSource.playUrl &&
                (activeSource.kind === 'youtube' ||
                  activeSource.kind === 'tiktok-embed' ||
                  activeSource.kind === 'iframe') ? (
                <div
                  className={`mx-auto rounded-lg overflow-hidden border border-on-glass-surface/20 bg-black ${
                    playerFrameMode === 'portrait'
                      ? 'w-full max-w-[360px] aspect-[9/16]'
                      : 'w-full aspect-video'
                  }`}
                >
                  <iframe
                    src={activeSource.playUrl}
                    title={`Siaran ${normalizedHandle}`}
                    className="w-full h-full border-0"
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                  />
                </div>
              ) : (
                <div className="relative rounded-xl overflow-hidden border border-champagne-cream/30 min-h-[300px] sm:min-h-[340px] flex flex-col justify-between p-5">
                  <AtelierImage
                    src={liveProbe?.coverUrl || IMAGES.hero}
                    alt="Panggung Live Streaming TikTok Bunawan Atelier"
                    className="absolute inset-0 w-full h-full object-cover opacity-35"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/45" />

                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-body text-label-sm text-champagne-cream">
                      {isCurrentlyLive && (
                        <span
                          className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {isCurrentlyLive
                          ? 'Sedang Live di TikTok'
                          : probingLive
                            ? 'Memeriksa siaran TikTok...'
                            : 'Panggung Siaran TikTok'}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-champagne-cream/90">
                      {normalizedHandle}
                    </span>
                  </div>

                  <div className="relative z-10 flex flex-col gap-2 my-4">
                    <h2 className="font-headline text-headline-md sm:text-headline-lg text-white leading-snug">
                      {effectiveTitle}
                    </h2>
                    <p className="font-body text-body-md text-white/85 max-w-xl leading-relaxed">
                      {liveProbe?.message || tiktokLiveSettings.streamDescription}
                    </p>
                  </div>

                  <div className="relative z-10 flex flex-wrap items-center gap-2.5">
                    <a
                      href={safeLiveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg font-semibold shadow-lg hover:opacity-95 transition-opacity"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        play_circle
                      </span>
                      <span>
                        {isCurrentlyLive
                          ? 'Tonton Siaran Langsung di TikTok'
                          : 'Buka Channel Live TikTok'}
                      </span>
                    </a>
                    <button
                      type="button"
                      disabled={probingLive}
                      onClick={() => void checkTikTokStatus(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/15 border border-white/25 text-white font-body text-label-sm hover:bg-white/25 transition-colors disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        sensors
                      </span>
                      <span>{probingLive ? 'Memeriksa...' : 'Cek Siaran Live'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyLiveUrl}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/15 border border-white/25 text-white font-body text-label-sm hover:bg-white/25 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        content_copy
                      </span>
                      <span>Salin Tautan</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Controls When Active Player Is Running */}
            {hasPlayablePlayer && (
              <div className="px-4 py-3 border-t border-on-glass-surface/15 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-body text-title-md text-champagne-cream truncate">
                      {effectiveTitle}
                    </h2>
                    <p className="font-body text-label-sm text-on-glass-surface/80">
                      {tiktokLiveSettings.streamDescription}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={safeLiveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold hover:opacity-90"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        open_in_new
                      </span>
                      <span>Buka TikTok</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyLiveUrl}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-on-glass-surface/15 text-on-glass-surface font-body text-label-sm hover:bg-on-glass-surface/25"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        content_copy
                      </span>
                      <span>Salin</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Broadcast Announcement & Live Vouchers */}
          {tiktokLiveSettings.announcement && (
            <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-3.5 flex items-start gap-2.5">
              <span
                className="material-symbols-outlined text-[20px] text-light-primary shrink-0 mt-0.5"
                aria-hidden="true"
              >
                campaign
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-body text-label-sm font-semibold text-light-on-surface">
                  Catatan Siaran Langsung
                </p>
                <p className="font-body text-body-md text-light-on-surface-variant mt-0.5">
                  {tiktokLiveSettings.announcement}
                </p>
              </div>
            </div>
          )}

          {activeVouchers.length > 0 && (
            <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 flex flex-col gap-2.5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-body text-title-md text-light-on-surface">
                  Voucher Promo Saat Ini
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('cart')}
                  className="font-body text-label-sm text-light-primary hover:underline shrink-0"
                >
                  Pakai di Keranjang
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeVouchers.map((voucher) => (
                  <div
                    key={voucher.id}
                    className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-mono-sm font-semibold text-light-primary truncate">
                        {voucher.code}
                      </p>
                      <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                        {voucher.title}
                        {voucher.minSubtotal > 0
                          ? ` · Min. ${formatRp(voucher.minSubtotal)}`
                          : ''}
                      </p>
                    </div>
                    <span className="font-body text-label-sm font-semibold text-light-on-surface tabular-nums shrink-0">
                      {voucher.discountType === 'percent'
                        ? `-${voucher.discountValue}%`
                        : `-${formatRp(voucher.discountValue)}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* TikTok Schedule & Quick Store Actions Column */}
        <aside className="lg:col-span-5 flex flex-col gap-4">
          <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 flex flex-col gap-3 shadow-sm">
            <div className="flex items-center justify-between gap-2 border-b border-light-outline-variant/40 pb-2.5">
              <div>
                <h2 className="font-body text-title-md text-light-on-surface">
                  Jadwal Live Streaming TikTok
                </h2>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Channel {normalizedHandle}
                </p>
              </div>
              <span className="font-body text-label-sm text-light-primary tabular-nums">
                {publishedSchedules.length} Sesi
              </span>
            </div>

            {publishedSchedules.length === 0 ? (
              <p className="font-body text-body-md text-light-on-surface-variant py-4 text-center">
                Belum ada jadwal siaran langsung yang ditayangkan Admin.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {publishedSchedules.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-body">
                      <span className="font-semibold text-light-primary">
                        {item.dayDateLabel}
                      </span>
                      <span className="text-light-on-surface-variant tabular-nums">
                        {item.timeLabel}
                      </span>
                    </div>
                    <h3 className="font-body text-title-md text-light-on-surface leading-snug">
                      {item.title}
                    </h3>
                    <p className="font-body text-label-sm text-light-on-surface-variant leading-relaxed">
                      {item.topic}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-body text-light-on-surface-variant">
                      <span>Host: {item.hostName}</span>
                      {item.featuredTag && (
                        <span className="text-light-primary font-medium">
                          {item.featuredTag}
                        </span>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-4 flex flex-col gap-2.5">
            <h2 className="font-body text-title-md text-light-on-surface">
              {bookingSettings.privateFittingEnabled
                ? 'Pintasan Belanja & Fitting'
                : 'Pintasan Belanja'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => navigate('etalase', { cat: 'all' })}
                className="w-full px-4 py-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-left flex items-center justify-between gap-2 hover:border-light-primary transition-colors"
              >
                <span className="inline-flex items-center gap-2 font-body text-label-lg text-light-on-surface">
                  <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                    storefront
                  </span>
                  <span>Lihat Etalase Produk</span>
                </span>
                <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant" aria-hidden="true">
                  chevron_right
                </span>
              </button>
              {bookingSettings.privateFittingEnabled && (
                <button
                  type="button"
                  onClick={() => navigate('booking')}
                  className="w-full px-4 py-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-left flex items-center justify-between gap-2 hover:border-light-primary transition-colors"
                >
                  <span className="inline-flex items-center gap-2 font-body text-label-lg text-light-on-surface">
                    <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                      calendar_month
                    </span>
                    <span>Booking Private Fitting</span>
                  </span>
                  <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('cart')}
                className="w-full px-4 py-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-left flex items-center justify-between gap-2 hover:border-light-primary transition-colors"
              >
                <span className="inline-flex items-center gap-2 font-body text-label-lg text-light-on-surface">
                  <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                    confirmation_number
                  </span>
                  <span>Klaim Voucher di Keranjang</span>
                </span>
                <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            </div>
          </div>
        </aside>
      </main>

      <MobileFloatingFooterDock activeScreen="etalase" variant="store" />
    </div>
  );
}
