import Hls from 'hls.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { MahjongGame } from '../components/games/MahjongGame';
import { MarioBrosGame } from '../components/games/MarioBrosGame';
import { OnetGame } from '../components/games/OnetGame';
import { OthelloGame } from '../components/games/OthelloGame';
import { PowPetGame } from '../components/games/PowPetGame';
import { TetrisGame } from '../components/games/TetrisGame';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { useAtelier } from '../context/AtelierContext';
import { isYouTubeUrl, toYouTubeEmbedUrl, toYouTubeThumbnailUrl } from '../utils/youtube';

const TV_CATEGORIES = ['Semua', 'Indonesia', 'Hiburan', 'Berita', 'Sains & Edukasi', 'Musik', 'Animasi', 'Lifestyle'] as const;

export function HiburanScreen() {
  const { navigate, movies, tvChannels, movieApiSettings } = useAtelier();

  const canMovies = movieApiSettings.enableMovies;
  const canTv = movieApiSettings.enableLiveTv;

  const [mode, setMode] = useState<'movies' | 'tv' | 'games'>(
    canMovies ? 'movies' : canTv ? 'tv' : 'games'
  );
  const [activeGame, setActiveGame] = useState<'onet' | 'tetris' | 'mario' | 'pow' | 'mahjong' | 'othello'>('onet');

  useEffect(() => {
    if (mode === 'movies' && !canMovies) setMode(canTv ? 'tv' : 'games');
    if (mode === 'tv' && !canTv) setMode(canMovies ? 'movies' : 'games');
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
  const [activeChannelId, setActiveChannelId] = useState<number>(publishedChannels[0]?.id || 201);
  const [activeGenre, setActiveGenre] = useState<string>('Semua');
  const [activeTvCat, setActiveTvCat] = useState<string>('Semua');
  const [fullscreen, setFullscreen] = useState<boolean>(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const channelCategories = useMemo(() => {
    const unique = Array.from(
      new Set(publishedMovies.map((m) => m.genre.trim()).filter(Boolean))
    );
    return ['Semua', ...unique];
  }, [publishedMovies]);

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
    const ytEmbed = toYouTubeEmbedUrl(raw, movieApiSettings.autoPlay);
    if (ytEmbed) return ytEmbed;
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    const base = movieApiSettings.baseUrl.replace(/\/$/, '');
    const keyParam = movieApiSettings.apiKey
      ? `?api_key=${encodeURIComponent(movieApiSettings.apiKey)}`
      : '';
    return `${base}/${raw.replace(/^\//, '')}${keyParam}`;
  }, [activeMovie?.streamUrl, movieApiSettings.baseUrl, movieApiSettings.apiKey, movieApiSettings.autoPlay]);

  const activeMovieIsYouTube = isYouTubeUrl(activeMovie?.streamUrl);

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
            isYouTube: false,
          }
        : null
      : activeMovie
        ? {
            title: activeMovie.title,
            subtitle: `${activeMovie.genre} • ${activeMovie.year} • ${activeMovie.duration}`,
            desc: activeMovie.desc,
            poster: toYouTubeThumbnailUrl(activeMovie.streamUrl) || activeMovie.poster,
            url: resolvedMovieUrl,
            protocol: activeMovieIsYouTube
              ? ('embed' as const)
              : resolvedMovieUrl?.includes('.m3u8')
                ? ('hls' as const)
                : /\.(mp4|webm|ogg|mov)(\?|$)/i.test(resolvedMovieUrl || '')
                  ? ('mp4' as const)
                  : movieApiSettings.protocol,
            badge: activeMovieIsYouTube ? 'YouTube' : `★ ${activeMovie.rating}`,
            isYouTube: activeMovieIsYouTube,
          }
        : null;

  // Attach HLS.js or direct MP4 playback cleanly
  useEffect(() => {
    setStreamError(null);
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (mode === 'games') return;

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
  }, [mode, activeMedia?.url, activeMedia?.protocol, movieApiSettings.autoPlay]);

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
        : activeTvCat === 'Indonesia'
          ? publishedChannels.filter((c) => c.country.toLowerCase().includes('indonesia'))
          : publishedChannels.filter((c) => c.category === activeTvCat),
    [publishedChannels, activeTvCat]
  );

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header (Mobile) */}
      <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-7xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center justify-between gap-2">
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
              <p className="font-body text-label-sm text-light-primary">Bunawan My Channel &amp; TV</p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Hiburan &amp; Streaming
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('3d-showroom')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-glass-surface text-champagne-cream font-body text-label-sm hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                view_in_ar
              </span>
              <span className="hidden sm:inline">Atelier </span>
              <span>3D</span>
            </button>
            <span className="px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
              {mode === 'games' ? 'Game 4 Fun' : mode === 'movies' ? 'YouTube HD' : movieApiSettings.defaultQuality}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-3 md:pt-6 pb-48 md:pb-12 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5 lg:gap-8 items-start">
        {/* Top Mode Switcher: My Channel / Free TV Live / Game 4 Fun */}
        <div className="md:col-span-12">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 p-1 rounded-full bg-light-surface-container-high max-w-2xl">
            {canMovies && (
              <button
                type="button"
                onClick={() => setMode('movies')}
                className={`flex-1 py-2 px-3 rounded-full font-body text-label-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'movies'
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  smart_display
                </span>
                <span>My Channel</span>
              </button>
            )}
            {canTv && (
              <button
                type="button"
                onClick={() => setMode('tv')}
                className={`flex-1 py-2 px-3 rounded-full font-body text-label-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'tv'
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  live_tv
                </span>
                <span>Free TV Live</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMode('games')}
              className={`flex-1 py-2 px-3 rounded-full font-body text-label-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                mode === 'games'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                sports_esports
              </span>
              <span>Game 4 Fun</span>
            </button>
          </div>
        </div>

        {mode === 'games' ? (
          <section aria-label="Game 4 Fun Arcade" className="md:col-span-12 flex flex-col gap-4">
            {/* Game Selector Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-3.5 shadow-sm">
              <div>
                <p className="font-body text-label-sm text-light-primary">Game 4 Fun · Santai &amp; Seru</p>
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  Pilih Permainan Klasik Favoritmu
                </h2>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 p-1.5 rounded-2xl bg-light-surface-container-high w-full lg:w-auto">
                {(
                  [
                    { id: 'onet', label: 'Onet', icon: 'grid_view' },
                    { id: 'tetris', label: 'Tetris', icon: 'extension' },
                    { id: 'mario', label: 'Mario Bros', icon: 'directions_run' },
                    { id: 'pow', label: 'Pow Pet', icon: 'pets' },
                    { id: 'mahjong', label: 'Mahjong', icon: 'dashboard' },
                    { id: 'othello', label: 'Othello', icon: 'contrast' },
                  ] as const
                ).map((item) => {
                  const isAct = activeGame === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveGame(item.id)}
                      className={`px-3 py-1.5 rounded-xl font-body text-label-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        isAct
                          ? 'bg-glass-surface text-champagne-cream shadow-sm'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        {item.icon}
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {activeGame === 'onet' && <OnetGame />}
            {activeGame === 'tetris' && <TetrisGame />}
            {activeGame === 'mario' && <MarioBrosGame />}
            {activeGame === 'pow' && <PowPetGame />}
            {activeGame === 'mahjong' && <MahjongGame />}
            {activeGame === 'othello' && <OthelloGame />}
          </section>
        ) : (
          <>
        <div className="md:col-span-7 xl:col-span-8 flex flex-col gap-3.5">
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
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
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
                  {mode === 'tv'
                    ? '● LIVE FREE TV'
                    : activeMedia.isYouTube
                      ? '▶ MY CHANNEL YOUTUBE'
                      : '▶ MY CHANNEL'}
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
            {/* Channel Category Filter Chips */}
            <section
              aria-label="Filter Kategori My Channel"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
            >
              {channelCategories.map((genre) => {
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

            {/* My Channel YouTube Video Grid */}
            <section aria-label="Daftar Video My Channel YouTube" className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-body text-title-md text-light-on-surface">
                  Daftar Video My Channel (YouTube)
                </h2>
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Ketuk untuk putar
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {filteredMovies.map((m) => {
                  const isAct = m.id === activeMovie?.id;
                  const cardThumb = m.poster || toYouTubeThumbnailUrl(m.streamUrl) || '';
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
                          src={cardThumb}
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
          </>
        )}
      </main>

      {/* Mobile Floating Bottom Navigation Above Footer */}
      <MobileFloatingFooterDock activeScreen="hiburan" variant="home" />
    </div>
  );
}
