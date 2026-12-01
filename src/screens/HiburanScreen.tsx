import Hls from 'hls.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { useAtelier } from '../context/AtelierContext';

const GENRES = ['Semua', 'Fantasi', 'Animasi', 'Romantis', 'Dokumenter'] as const;
const TV_CATEGORIES = ['Semua', 'Hiburan', 'Berita', 'Sains & Edukasi', 'Musik', 'Animasi', 'Lifestyle'] as const;

export function HiburanScreen() {
  const { navigate, movies, tvChannels, movieApiSettings } = useAtelier();

  const canMovies = movieApiSettings.enableMovies;
  const canTv = movieApiSettings.enableLiveTv;

  const [mode, setMode] = useState<'movies' | 'tv'>(
    canMovies ? 'movies' : canTv ? 'tv' : 'movies'
  );

  useEffect(() => {
    if (mode === 'movies' && !canMovies && canTv) setMode('tv');
    if (mode === 'tv' && !canTv && canMovies) setMode('movies');
  }, [canMovies, canTv, mode]);

  const publishedMovies = useMemo(
    () => movies.filter((m) => m.published),
    [movies]
  );

  const publishedChannels = useMemo(
    () => tvChannels.filter((c) => c.published),
    [tvChannels]
  );

  const initialFeatured = useMemo(
    () => publishedMovies.find((m) => m.featured) || publishedMovies[0],
    [publishedMovies]
  );

  const [activeMovieId, setActiveMovieId] = useState<number>(initialFeatured?.id || 1);
  const [activeChannelId, setActiveChannelId] = useState<number>(publishedChannels[0]?.id || 101);
  const [activeGenre, setActiveGenre] = useState<string>('Semua');
  const [activeTvCat, setActiveTvCat] = useState<string>('Semua');
  const [fullscreen, setFullscreen] = useState<boolean>(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const activeMovie = useMemo(
    () => publishedMovies.find((m) => m.id === activeMovieId) || publishedMovies[0],
    [publishedMovies, activeMovieId]
  );

  const activeChannel = useMemo(
    () => publishedChannels.find((c) => c.id === activeChannelId) || publishedChannels[0],
    [publishedChannels, activeChannelId]
  );

  const resolvedMovieUrl = useMemo(() => {
    const raw = activeMovie?.streamUrl?.trim();
    if (!raw) return null;
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    const base = movieApiSettings.baseUrl.replace(/\/$/, '');
    const keyParam = movieApiSettings.apiKey
      ? `?api_key=${encodeURIComponent(movieApiSettings.apiKey)}`
      : '';
    return `${base}/${raw.replace(/^\//, '')}${keyParam}`;
  }, [activeMovie?.streamUrl, movieApiSettings.baseUrl, movieApiSettings.apiKey]);

  const activeMedia =
    mode === 'tv'
      ? activeChannel
        ? {
            title: activeChannel.name,
            subtitle: `${activeChannel.category} • ${activeChannel.country} • LIVE TV`,
            desc: 'Siaran Open-Source Free TV Streaming (HLS / Publik).',
            poster: activeChannel.logo,
            url: activeChannel.streamUrl,
            protocol: activeChannel.protocol,
            badge: 'LIVE TV',
          }
        : null
      : activeMovie
        ? {
            title: activeMovie.title,
            subtitle: `${activeMovie.genre} • ${activeMovie.year} • ${activeMovie.duration}`,
            desc: activeMovie.desc,
            poster: activeMovie.poster,
            url: resolvedMovieUrl,
            protocol: resolvedMovieUrl?.includes('.m3u8')
              ? 'hls'
              : movieApiSettings.protocol,
            badge: `★ ${activeMovie.rating}`,
          }
        : null;

  // Attach HLS.js or direct MP4 playback cleanly
  useEffect(() => {
    setStreamError(null);
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const videoEl = videoRef.current;
    const url = activeMedia?.url;
    if (!videoEl || !url || activeMedia?.protocol === 'embed') return;

    const isHls = activeMedia?.protocol === 'hls' || url.includes('.m3u8');

    if (isHls) {
      if (Hls.isSupported()) {
        const hls = new Hls({ enableWorker: true });
        hlsRef.current = hls;
        hls.loadSource(url);
        hls.attachMedia(videoEl);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (movieApiSettings.autoPlay) {
            videoEl.play().catch(() => {});
          }
        });
        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (data.fatal) {
            setStreamError('Stream HLS tidak dapat dimuat (blokir CORS/jaringan). Coba saluran lain.');
          }
        });
      } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
        videoEl.src = url;
        if (movieApiSettings.autoPlay) {
          videoEl.play().catch(() => {});
        }
      } else {
        setStreamError('Browser tidak mendukung pemutaran HLS.');
      }
    } else {
      videoEl.src = url;
      if (movieApiSettings.autoPlay) {
        videoEl.play().catch(() => {});
      }
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [activeMedia?.url, activeMedia?.protocol, movieApiSettings.autoPlay]);

  const filteredMovies = useMemo(
    () =>
      activeGenre === 'Semua'
        ? publishedMovies
        : publishedMovies.filter((m) => m.genre === activeGenre),
    [publishedMovies, activeGenre]
  );

  const filteredChannels = useMemo(
    () =>
      activeTvCat === 'Semua'
        ? publishedChannels
        : publishedChannels.filter((c) => c.category === activeTvCat),
    [publishedChannels, activeTvCat]
  );

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Header */}
      <header className="sticky md:static top-0 z-30 bg-light-surface/95 md:bg-transparent backdrop-blur-md border-b border-light-outline-variant/40">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-3 md:pt-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigate('home')}
              aria-label="Kembali ke Home Showcase"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">Aurelia Cinema &amp; TV</p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Hiburan &amp; Streaming
              </h1>
            </div>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0">
            {movieApiSettings.defaultQuality}
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-3 md:pt-6 pb-8 md:pb-12 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5 lg:gap-8 items-start">
        <div className="md:col-span-7 xl:col-span-8 flex flex-col gap-3.5">
        {/* Mode Switcher: Free Movie Streaming vs Open-Source Free TV Streaming */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-light-surface-container-high">
          {canMovies && (
            <button
              type="button"
              onClick={() => setMode('movies')}
              className={`py-1.5 px-3 rounded-full font-body text-label-sm inline-flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'movies'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant'
              } ${!canTv ? 'col-span-2' : ''}`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                movie
              </span>
              <span>Movie Streaming</span>
            </button>
          )}
          {canTv && (
            <button
              type="button"
              onClick={() => setMode('tv')}
              className={`py-1.5 px-3 rounded-full font-body text-label-sm inline-flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'tv'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant'
              } ${!canMovies ? 'col-span-2' : ''}`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                live_tv
              </span>
              <span>Free TV Live</span>
            </button>
          )}
        </div>

        {/* Active Video / TV Streaming Player */}
        {activeMedia && (
          <section
            aria-label="Pemutar Video Streaming"
            className="rounded-xl bg-glass-surface text-on-glass-surface p-3 flex flex-col gap-2.5 shadow-md"
          >
            <div
              className={`relative w-full rounded-lg overflow-hidden bg-light-inverse-surface transition-all ${
                fullscreen ? 'h-72 md:h-[380px] lg:h-[500px]' : 'h-48 sm:h-64 md:h-[290px] lg:h-[400px]'
              }`}
            >
              {activeMedia.url && activeMedia.protocol === 'embed' ? (
                <iframe
                  src={activeMedia.url}
                  title={activeMedia.title}
                  className="w-full h-full border-0"
                  allow="autoplay; fullscreen"
                  allowFullScreen
                />
              ) : activeMedia.url ? (
                <video
                  ref={videoRef}
                  poster={activeMedia.poster}
                  controls
                  playsInline
                  muted={movieApiSettings.autoPlay}
                  onError={() =>
                    setStreamError('Gagal memutar stream video/TV. Pilih judul atau saluran lain.')
                  }
                  className="w-full h-full object-cover bg-black"
                />
              ) : (
                <AtelierImage
                  src={activeMedia.poster}
                  alt={activeMedia.title}
                  className="w-full h-full object-cover"
                />
              )}

              {/* Top Overlay Badges */}
              <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
                <span
                  className={`px-2 py-0.5 rounded-full font-body text-[10px] font-semibold ${
                    mode === 'tv'
                      ? 'bg-light-error text-light-on-error'
                      : 'bg-champagne-cream text-on-champagne-cream'
                  }`}
                >
                  {mode === 'tv' ? '● LIVE FREE TV' : 'OPEN STREAM'}
                </span>
                <button
                  type="button"
                  onClick={() => setFullscreen((f) => !f)}
                  aria-label="Perbesar layar"
                  className="pointer-events-auto w-7 h-7 rounded-full bg-glass-surface/85 text-on-glass-surface flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    {fullscreen ? 'fullscreen_exit' : 'fullscreen'}
                  </span>
                </button>
              </div>
            </div>

            {streamError && (
              <div className="rounded-md bg-light-error-container text-light-on-error-container px-2.5 py-1.5 font-body text-label-sm flex items-center justify-between gap-2">
                <span>{streamError}</span>
                <button
                  type="button"
                  onClick={() => setStreamError(null)}
                  className="underline font-semibold shrink-0"
                >
                  Tutup
                </button>
              </div>
            )}

            <div className="flex flex-col gap-1 px-0.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-headline-md text-on-glass-surface truncate">
                  {activeMedia.title}
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-on-glass-surface/15 text-champagne-cream font-body text-label-sm shrink-0">
                  {activeMedia.badge}
                </span>
              </div>
              <p className="font-body text-label-sm text-champagne-cream">
                {activeMedia.subtitle}
              </p>
              <p className="font-body text-body-md text-on-glass-surface/90 text-pretty">
                {activeMedia.desc}
              </p>
            </div>
          </section>
        )}
        </div>

        <div className="md:col-span-5 xl:col-span-4 flex flex-col gap-3.5">
        {mode === 'movies' ? (
          <>
            {/* Genre Filter Chips */}
            <section
              aria-label="Filter Genre Film"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
            >
              {GENRES.map((genre) => {
                const isAct = genre === activeGenre;
                return (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => setActiveGenre(genre)}
                    className={`shrink-0 px-3.5 py-1.5 rounded-full font-body text-label-lg transition-colors ${
                      isAct
                        ? 'bg-light-primary text-light-on-primary shadow-sm'
                        : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
                    }`}
                  >
                    {genre}
                  </button>
                );
              })}
            </section>

            {/* Movie Catalog Grid */}
            <section aria-label="Daftar Film Streaming" className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-body text-title-md text-light-on-surface">
                  Koleksi Free Movie &amp; Video
                </h2>
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Ketuk untuk putar
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {filteredMovies.map((m) => {
                  const isAct = m.id === activeMovie?.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setActiveMovieId(m.id)}
                      className={`text-left rounded-lg bg-light-surface-container-lowest border overflow-hidden shadow-sm flex flex-col h-full ${
                        isAct
                          ? 'border-light-primary ring-1 ring-light-primary'
                          : 'border-light-outline-variant/60'
                      }`}
                    >
                      <div className="relative w-full h-28 bg-light-surface-container-low">
                        <AtelierImage
                          src={m.poster}
                          alt={m.title}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-glass-surface text-on-glass-surface font-body text-label-sm">
                          {m.duration}
                        </span>
                        {isAct && (
                          <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm">
                            Diputar
                          </span>
                        )}
                      </div>
                      <div className="p-2.5 flex flex-col gap-0.5 flex-1">
                        <span className="font-body text-label-sm text-light-primary">
                          {m.genre} • ★ {m.rating}
                        </span>
                        <h3 className="font-body text-title-md text-light-on-surface truncate">
                          {m.title}
                        </h3>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        ) : (
          <>
            {/* TV Category Chips */}
            <section
              aria-label="Filter Kategori TV"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
            >
              {TV_CATEGORIES.map((cat) => {
                const isAct = cat === activeTvCat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveTvCat(cat)}
                    className={`shrink-0 px-3.5 py-1.5 rounded-full font-body text-label-lg transition-colors ${
                      isAct
                        ? 'bg-light-primary text-light-on-primary shadow-sm'
                        : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </section>

            {/* Open-Source Free TV Channels List */}
            <section aria-label="Daftar Saluran TV Gratis" className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-body text-title-md text-light-on-surface">
                  Open-Source Free TV Channels
                </h2>
                <span className="font-body text-label-sm text-light-on-surface-variant tabular-nums">
                  {filteredChannels.length} saluran
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {filteredChannels.map((ch) => {
                  const isAct = ch.id === activeChannel?.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setActiveChannelId(ch.id)}
                      className={`text-left rounded-lg bg-light-surface-container-lowest border p-2.5 shadow-sm flex items-center gap-3 transition-colors ${
                        isAct
                          ? 'border-light-primary ring-1 ring-light-primary bg-light-surface-container-low'
                          : 'border-light-outline-variant/60'
                      }`}
                    >
                      <AtelierImage
                        src={ch.logo}
                        alt={ch.name}
                        className="w-12 h-12 rounded-md object-cover shrink-0 bg-light-surface-container-low"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded-full bg-light-error text-light-on-error font-body text-[9px] font-semibold">
                            LIVE
                          </span>
                          <span className="font-body text-label-sm text-light-primary truncate">
                            {ch.category} • {ch.country}
                          </span>
                        </div>
                        <h3 className="font-body text-title-md text-light-on-surface truncate mt-0.5">
                          {ch.name}
                        </h3>
                      </div>
                      <span
                        className={`material-symbols-outlined text-[22px] shrink-0 ${
                          isAct ? 'text-light-primary' : 'text-light-on-surface-variant'
                        }`}
                        aria-hidden="true"
                      >
                        {isAct ? 'graphic_eq' : 'play_circle'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}
        </div>
      </main>
    </div>
  );
}
