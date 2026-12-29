import Hls from 'hls.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { BalqisHiburanWelcome } from '../components/BalqisHiburanWelcome';
import { FreeTvVpnNoticeModal } from '../components/FreeTvVpnNoticeModal';
import { MahjongGame } from '../components/games/MahjongGame';
import { MarioBrosGame } from '../components/games/MarioBrosGame';
import { OnetGame } from '../components/games/OnetGame';
import { OthelloGame } from '../components/games/OthelloGame';
import { PowPetGame } from '../components/games/PowPetGame';
import { TetrisGame } from '../components/games/TetrisGame';
import { HiburanSongsTab } from '../components/HiburanSongsTab';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { YouTubeChannelPlayer } from '../components/YouTubeChannelPlayer';
import { useAtelier } from '../context/AtelierContext';
import { MovieItem } from '../types/atelier';
import {
  extractYouTubePlaylistId,
  extractYouTubeVideoId,
  isYouTubeUrl,
  toYouTubeThumbnailUrl,
} from '../utils/youtube';
import { subscribeBalqisUiAction } from '../utils/balqisActions';

const PLAYLIST_AUTONEXT_KEY = 'bunawan_playlist_autonext_v1';

function readAutoPlayNextPref(fallback: boolean): boolean {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(PLAYLIST_AUTONEXT_KEY);
    if (raw === '0') return false;
    if (raw === '1') return true;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function writeAutoPlayNextPref(value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PLAYLIST_AUTONEXT_KEY, value ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

const TV_CATEGORIES = ['Semua', 'Indonesia', 'Hiburan', 'Berita', 'Sains & Edukasi', 'Musik', 'Animasi', 'Lifestyle'] as const;
const FREE_TV_VPN_NOTICE_KEY = 'bunawan_free_tv_vpn_notice_seen_v1';

function readFreeTvVpnNoticeSeen(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(FREE_TV_VPN_NOTICE_KEY) === '1';
  } catch {
    return false;
  }
}

function markFreeTvVpnNoticeSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(FREE_TV_VPN_NOTICE_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function HiburanScreen() {
  const { navigate, params, movies, tvChannels, movieApiSettings, showToast } = useAtelier();

  const canMovies = movieApiSettings.enableMovies;
  const canTv = movieApiSettings.enableLiveTv;

  const initialMode =
    params.hiburanMode === 'songs'
      ? 'songs'
      : params.hiburanMode === 'movies' && canMovies
        ? 'movies'
        : params.hiburanMode === 'tv' && canTv
          ? 'tv'
          : params.hiburanMode === 'games'
            ? 'games'
            : canMovies
              ? 'movies'
              : canTv
                ? 'tv'
                : 'songs';

  const [mode, setMode] = useState<'movies' | 'tv' | 'songs' | 'games'>(initialMode);
  const [activeGame, setActiveGame] = useState<'onet' | 'tetris' | 'mario' | 'pow' | 'mahjong' | 'othello'>(
    params.gameId || 'onet'
  );

  const [hasSeenVpnNotice, setHasSeenVpnNotice] = useState<boolean>(readFreeTvVpnNoticeSeen);
  const [showVpnNotice, setShowVpnNotice] = useState<boolean>(false);
  const [showBalqisWelcome, setShowBalqisWelcome] = useState<boolean>(
    () => initialMode === 'movies' && !params.movieId
  );

  useEffect(() => {
    if (params.hiburanMode === 'songs') setMode('songs');
    else if (params.hiburanMode === 'movies' && canMovies) setMode('movies');
    else if (params.hiburanMode === 'tv' && canTv) setMode('tv');
    else if (params.hiburanMode === 'games') setMode('games');
    if (params.gameId) setActiveGame(params.gameId);
  }, [params.hiburanMode, params.gameId, canMovies, canTv]);

  useEffect(() => {
    if (mode === 'movies' && !canMovies) setMode(canTv ? 'tv' : 'games');
    if (mode === 'tv' && !canTv) setMode(canMovies ? 'movies' : 'games');
  }, [canMovies, canTv, mode]);

  useEffect(() => {
    if (mode === 'tv') {
      if (!hasSeenVpnNotice) {
        setShowVpnNotice(true);
        setHasSeenVpnNotice(true);
        markFreeTvVpnNoticeSeen();
      }
    } else if (showVpnNotice) {
      setShowVpnNotice(false);
    }
  }, [mode, hasSeenVpnNotice, showVpnNotice]);

  const handleCloseVpnNotice = () => {
    setShowVpnNotice(false);
    setHasSeenVpnNotice(true);
    markFreeTvVpnNoticeSeen();
  };

  const [tempYouTubeVideo, setTempYouTubeVideo] = useState<MovieItem | null>(null);

  const publishedMovies = useMemo(() => {
    const base = movies.filter((m) => m.published);
    if (!tempYouTubeVideo) return base;
    return [tempYouTubeVideo, ...base.filter((m) => m.id !== tempYouTubeVideo.id)];
  }, [movies, tempYouTubeVideo]);

  const publishedChannels = useMemo(
    () => tvChannels.filter((c) => c.published),
    [tvChannels]
  );

  const initialFeatured = useMemo(
    () => publishedMovies.find((m) => m.featured) || publishedMovies[0],
    [publishedMovies]
  );

  const [activeMovieId, setActiveMovieId] = useState<number>(
    params.movieId || initialFeatured?.id || 1
  );
  const [activeChannelId, setActiveChannelId] = useState<number>(
    params.tvChannelId || publishedChannels[0]?.id || 201
  );
  const [activeGenre, setActiveGenre] = useState<string>('Semua');
  const [activeTvCat, setActiveTvCat] = useState<string>(params.tvCategory || 'Semua');
  const [fullscreen, setFullscreen] = useState<boolean>(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [userStartedPlayback, setUserStartedPlayback] = useState<boolean>(
    Boolean(params.autoPlay)
  );

  useEffect(() => {
    if (typeof params.movieId === 'number' && params.movieId > 0) {
      setTempYouTubeVideo(null);
      setActiveGenre('Semua');
      setActiveMovieId(params.movieId);
    }
    if (typeof params.tvChannelId === 'number' && params.tvChannelId > 0) {
      setActiveChannelId(params.tvChannelId);
    }
    if (params.tvCategory) {
      setActiveTvCat(params.tvCategory);
    }
    if (params.autoPlay) {
      setUserStartedPlayback(true);
    }
  }, [params.movieId, params.tvChannelId, params.tvCategory, params.autoPlay]);

  useEffect(() => {
    return subscribeBalqisUiAction((evt) => {
      if (evt.type !== 'hiburan-control') return;
      if (evt.mode === 'songs') setMode('songs');
      else if (evt.mode === 'movies' && canMovies) setMode('movies');
      else if (evt.mode === 'tv' && canTv) setMode('tv');
      else if (evt.mode === 'games') setMode('games');
      if (evt.gameId) setActiveGame(evt.gameId);
      if (evt.tvCategory) setActiveTvCat(evt.tvCategory);
      if (typeof evt.tvChannelId === 'number' && evt.tvChannelId > 0) {
        setActiveChannelId(evt.tvChannelId);
        setUserStartedPlayback(true);
      }
      if (evt.tempVideo) {
        const tempId = -Date.now();
        const item: MovieItem = {
          id: tempId,
          title: evt.tempVideo.title,
          genre: evt.tempVideo.genre || 'Musik / Hiburan',
          year: '2026',
          duration: evt.tempVideo.duration || 'YouTube',
          totalTime: evt.tempVideo.duration || 'YouTube',
          rating: '5.0',
          featured: false,
          published: true,
          poster:
            evt.tempVideo.poster ||
            toYouTubeThumbnailUrl(evt.tempVideo.streamUrl) ||
            '',
          streamUrl: evt.tempVideo.streamUrl,
          desc: evt.tempVideo.desc || `Video YouTube diputar oleh Balqis AI`,
        };
        setTempYouTubeVideo(item);
        setActiveGenre('Semua');
        setActiveMovieId(tempId);
        setUserStartedPlayback(true);
        setAutoPlayNext(true);
        writeAutoPlayNextPref(true);
      } else if (typeof evt.movieId === 'number' && evt.movieId !== 0) {
        setTempYouTubeVideo(null);
        setActiveGenre('Semua');
        setActiveMovieId(evt.movieId);
        setUserStartedPlayback(true);
        if (evt.autoPlayNext !== false) {
          setAutoPlayNext(true);
          writeAutoPlayNextPref(true);
        }
      }
      if (typeof evt.autoPlayNext === 'boolean') {
        setAutoPlayNext(evt.autoPlayNext);
        writeAutoPlayNextPref(evt.autoPlayNext);
      }
      if (evt.movieAction === 'play') setUserStartedPlayback(true);
      else if (evt.movieAction === 'pause') setUserStartedPlayback(false);
      else if (evt.movieAction === 'next') handleAdvanceMovie(1);
      else if (evt.movieAction === 'prev') handleAdvanceMovie(-1);
    });
  });
  const [autoPlayNext, setAutoPlayNext] = useState<boolean>(() =>
    readAutoPlayNextPref(movieApiSettings.autoPlayNext !== false)
  );
  const [videoNeedsUnmute, setVideoNeedsUnmute] = useState<boolean>(false);
  const prevMovieCountRef = useRef<number>(movies.length);

  useEffect(() => {
    if (movies.length > prevMovieCountRef.current) {
      // Every newly added YouTube playlist item automatically follows autoplay & auto-next
      setAutoPlayNext(true);
      writeAutoPlayNextPref(true);
      setUserStartedPlayback(true);
    }
    prevMovieCountRef.current = movies.length;
  }, [movies.length]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const playerAnchorRef = useRef<HTMLDivElement | null>(null);
  const consecutiveErrorsRef = useRef<number>(0);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const [isPlayerFloating, setIsPlayerFloating] = useState<boolean>(false);
  const [floatingDismissed, setFloatingDismissed] = useState<boolean>(false);

  const channelCategories = useMemo(() => {
    const unique = Array.from(
      new Set(publishedMovies.map((m) => m.genre.trim()).filter(Boolean))
    );
    return ['Semua', ...unique];
  }, [publishedMovies]);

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

  useEffect(() => {
    if (filteredMovies.length > 0 && !filteredMovies.some((m) => m.id === activeMovieId)) {
      setActiveMovieId(filteredMovies[0].id);
    }
  }, [filteredMovies, activeMovieId]);

  useEffect(() => {
    if (filteredChannels.length > 0 && !filteredChannels.some((c) => c.id === activeChannelId)) {
      setActiveChannelId(filteredChannels[0].id);
    }
  }, [filteredChannels, activeChannelId]);

  const activeMovie = useMemo(
    () =>
      filteredMovies.find((m) => m.id === activeMovieId) ||
      publishedMovies.find((m) => m.id === activeMovieId) ||
      filteredMovies[0] ||
      publishedMovies[0],
    [filteredMovies, publishedMovies, activeMovieId]
  );

  const activeChannel = useMemo(
    () =>
      filteredChannels.find((c) => c.id === activeChannelId) ||
      publishedChannels.find((c) => c.id === activeChannelId) ||
      filteredChannels[0] ||
      publishedChannels[0],
    [filteredChannels, publishedChannels, activeChannelId]
  );

  const activePlaylist = filteredMovies.length > 0 ? filteredMovies : publishedMovies;

  const currentPlaylistIndex = useMemo(
    () => activePlaylist.findIndex((m) => m.id === activeMovie?.id),
    [activePlaylist, activeMovie?.id]
  );
  const safePlaylistIndex = currentPlaylistIndex >= 0 ? currentPlaylistIndex : 0;
  const nextMovie = useMemo(
    () =>
      activePlaylist.length > 1
        ? activePlaylist[(safePlaylistIndex + 1) % activePlaylist.length]
        : null,
    [activePlaylist, safePlaylistIndex]
  );

  const clearAutoAdvanceTimer = () => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearAutoAdvanceTimer();
    };
  }, []);

  const handleAdvanceMovie = (step: 1 | -1 = 1, fromAutoError = false) => {
    if (activePlaylist.length === 0) return;
    clearAutoAdvanceTimer();
    if (!fromAutoError) {
      consecutiveErrorsRef.current = 0;
      setStreamError(null);
    }
    setUserStartedPlayback(true);
    const currentIndex = activePlaylist.findIndex((m) => m.id === activeMovie?.id);
    const safeIdx = currentIndex >= 0 ? currentIndex : 0;
    const nextIndex = (safeIdx + step + activePlaylist.length) % activePlaylist.length;
    setActiveMovieId(activePlaylist[nextIndex].id);
  };

  const handlePlaybackError = (baseMessage: string) => {
    if (
      mode === 'movies' &&
      autoPlayNext &&
      activePlaylist.length > 1 &&
      consecutiveErrorsRef.current < activePlaylist.length - 1
    ) {
      consecutiveErrorsRef.current += 1;
      setStreamError(`${baseMessage} Otomatis lanjut ke video berikutnya...`);
      clearAutoAdvanceTimer();
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        handleAdvanceMovie(1, true);
      }, 950);
    } else {
      setStreamError(`${baseMessage} Silakan pilih video atau saluran lain.`);
    }
  };

  const resolvedMovieUrl = useMemo(() => {
    const raw = activeMovie?.streamUrl?.trim();
    if (!raw) return null;
    const ytId = extractYouTubeVideoId(raw);
    const ytPlaylistId = extractYouTubePlaylistId(raw);
    if (ytId || ytPlaylistId) return raw;
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    const base = movieApiSettings.baseUrl.replace(/\/$/, '');
    const keyParam = movieApiSettings.apiKey
      ? `?api_key=${encodeURIComponent(movieApiSettings.apiKey)}`
      : '';
    return `${base}/${raw.replace(/^\//, '')}${keyParam}`;
  }, [activeMovie?.streamUrl, movieApiSettings.baseUrl, movieApiSettings.apiKey]);

  const activeMovieIsYouTube = isYouTubeUrl(activeMovie?.streamUrl);

  const isStreamRelayActive = Boolean(movieApiSettings.enableStreamRelay);

  const toPlaybackUrl = (rawStreamUrl?: string | null, isEmbed = false): string | null => {
    if (!rawStreamUrl) return null;
    const clean = rawStreamUrl.trim();
    if (!clean) return null;
    if (isEmbed || clean.startsWith('/api/stream-proxy')) return clean;
    if (isStreamRelayActive && (clean.startsWith('http://') || clean.startsWith('https://'))) {
      return `/api/stream-proxy?url=${encodeURIComponent(clean)}`;
    }
    return clean;
  };

  const activeMedia =
    mode === 'tv'
      ? activeChannel
        ? {
            title: activeChannel.name,
            subtitle: `${activeChannel.category} • ${activeChannel.country} • LIVE TV`,
            desc: isStreamRelayActive
              ? 'Siaran Open-Source Free TV diputar melalui Server Stream Relay (anti-CORS).'
              : 'Siaran Open-Source Free TV Streaming (HLS / Publik).',
            poster: activeChannel.logo,
            url: toPlaybackUrl(
              activeChannel.streamUrl,
              activeChannel.protocol === 'embed'
            ),
            protocol: activeChannel.protocol,
            badge: 'LIVE TV',
            isYouTube: false,
          }
        : null
      : activeMovie
        ? (() => {
            const directProto = activeMovieIsYouTube
              ? ('embed' as const)
              : resolvedMovieUrl?.includes('.m3u8')
                ? ('hls' as const)
                : /\.(mp4|webm|ogg|mov)(\?|$)/i.test(resolvedMovieUrl || '')
                  ? ('mp4' as const)
                  : movieApiSettings.protocol;
            return {
              title: activeMovie.title,
              subtitle: `${activeMovie.genre} • ${activeMovie.year} • ${activeMovie.duration}`,
              desc: activeMovie.desc,
              poster: toYouTubeThumbnailUrl(activeMovie.streamUrl) || activeMovie.poster,
              url: toPlaybackUrl(
                resolvedMovieUrl,
                activeMovieIsYouTube || directProto === 'embed'
              ),
              protocol: directProto,
              badge: activeMovieIsYouTube ? 'YouTube' : `★ ${activeMovie.rating}`,
              isYouTube: activeMovieIsYouTube,
            };
          })()
        : null;

  // Attach HLS.js or direct MP4 playback cleanly with unmuted preference
  useEffect(() => {
    setStreamError(null);
    setVideoNeedsUnmute(false);
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (mode === 'games' || mode === 'songs') return;

    const videoEl = videoRef.current;
    const url = activeMedia?.url;
    if (!videoEl || !url || activeMedia?.protocol === 'embed') return;

    const shouldAutoPlay = movieApiSettings.autoPlay || userStartedPlayback;

    const tryPlayUnmutedFirst = () => {
      if (!shouldAutoPlay) return;
      videoEl.muted = false;
      videoEl.volume = 1;
      videoEl
        .play()
        .then(() => {
          setVideoNeedsUnmute(false);
        })
        .catch(() => {
          // If browser policy rejects unmuted autoplay on initial load, retry muted cleanly and offer unmute button
          videoEl.muted = true;
          videoEl
            .play()
            .then(() => {
              setVideoNeedsUnmute(true);
            })
            .catch(() => {});
        });
    };

    const isHls =
      activeMedia?.protocol === 'hls' ||
      url.includes('.m3u8') ||
      (activeChannel?.streamUrl?.includes('.m3u8') ?? false);

    if (isHls) {
      if (Hls.isSupported()) {
        const hls = new Hls({ enableWorker: true });
        hlsRef.current = hls;
        hls.loadSource(url);
        hls.attachMedia(videoEl);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          tryPlayUnmutedFirst();
        });
        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (data.fatal) {
            setStreamError(
              isStreamRelayActive
                ? 'Stream HLS tidak merespons dari sumber aslinya. Coba saluran lain.'
                : 'Stream HLS terblokir CORS/jaringan. Aktifkan Server Stream Relay di Admin atau coba saluran lain.'
            );
          }
        });
      } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
        videoEl.src = url;
        tryPlayUnmutedFirst();
      } else {
        setStreamError('Browser tidak mendukung pemutaran HLS.');
      }
    } else {
      videoEl.src = url;
      tryPlayUnmutedFirst();
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [
    mode,
    activeMedia?.url,
    activeMedia?.protocol,
    activeChannel?.streamUrl,
    movieApiSettings.autoPlay,
    userStartedPlayback,
    isStreamRelayActive,
  ]);

  const canFloatYouTube =
    mode === 'movies' && Boolean(activeMedia?.url && activeMedia.isYouTube) && !fullscreen;

  useEffect(() => {
    if (!canFloatYouTube) {
      setIsPlayerFloating(false);
      setFloatingDismissed(false);
      return;
    }
    const anchor = playerAnchorRef.current;
    if (!anchor || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const scrolledPast = !entry.isIntersecting && entry.boundingClientRect.bottom < 90;
        if (scrolledPast) {
          setIsPlayerFloating(true);
        } else if (entry.isIntersecting) {
          setIsPlayerFloating(false);
          setFloatingDismissed(false);
        }
      },
      {
        threshold: 0.12,
        rootMargin: '-56px 0px 0px 0px',
      }
    );
    observer.observe(anchor);
    return () => observer.disconnect();
  }, [canFloatYouTube, activeMedia?.url]);

  const isFloatingActive = canFloatYouTube && isPlayerFloating && !floatingDismissed;

  const scrollBackToPlayer = () => {
    setFloatingDismissed(false);
    playerAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header (Mobile) */}
      <header className="sticky md:static top-2 md:top-0 z-40 mx-3 md:mx-0 mt-2 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/95 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-md md:shadow-none">
        <div className="max-w-7xl mx-auto px-2.5 md:px-6 py-2 md:pt-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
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
            <div className="min-w-0 flex-1">
              <p className="font-body text-[11px] md:text-label-sm leading-tight text-light-primary truncate">
                Bunawan My Channel &amp; TV
              </p>
              <h1 className="font-headline text-[17px] leading-tight md:text-headline-lg text-light-on-surface truncate">
                Hiburan &amp; Streaming
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canMovies && (
              <button
                type="button"
                onClick={() => {
                  setMode('movies');
                  setShowBalqisWelcome(true);
                }}
                aria-label="Balqis Musik — minta Balqis putar dan tambahkan video YouTube"
                title="Balqis Musik"
                className="w-9 h-9 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center hover:opacity-95 transition-opacity shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  auto_awesome
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('3d-showroom')}
              aria-label="High Value & Branded"
              title="High Value"
              className="w-9 h-9 sm:w-auto sm:px-3 rounded-full bg-glass-surface text-champagne-cream font-body text-label-sm inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity shrink-0"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                diamond
              </span>
              <span className="hidden sm:inline">High Value</span>
            </button>
            <span
              role="img"
              aria-label={
                mode === 'songs'
                  ? 'MP3 & Audio'
                  : mode === 'games'
                    ? 'Game 4 Fun'
                    : mode === 'movies'
                      ? 'YouTube HD'
                      : movieApiSettings.defaultQuality
              }
              title={
                mode === 'songs'
                  ? 'MP3 & Audio'
                  : mode === 'games'
                    ? 'Game 4 Fun'
                    : mode === 'movies'
                      ? 'YouTube HD'
                      : movieApiSettings.defaultQuality
              }
              className="w-9 h-9 rounded-full bg-champagne-cream text-on-champagne-cream flex items-center justify-center shrink-0"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                {mode === 'songs'
                  ? 'music_note'
                  : mode === 'games'
                    ? 'sports_esports'
                    : mode === 'movies'
                      ? 'hd'
                      : 'high_quality'}
              </span>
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
            <button
              type="button"
              onClick={() => setMode('songs')}
              className={`flex-1 py-2 px-3 rounded-full font-body text-label-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                mode === 'songs'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                music_note
              </span>
              <span>Lagu</span>
            </button>
          </div>
        </div>

        {mode === 'songs' ? (
          <HiburanSongsTab />
        ) : mode === 'games' ? (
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
              ref={playerAnchorRef}
              className={`relative w-full rounded-lg transition-all ${
                fullscreen ? 'h-72 md:h-[380px] lg:h-[500px]' : 'h-48 sm:h-64 md:h-[290px] lg:h-[400px]'
              }`}
            >
              {/* Placeholder shown inline while YouTube player is floating */}
              <div
                aria-hidden={!isFloatingActive}
                className={
                  isFloatingActive
                    ? 'w-full h-full rounded-lg border border-dashed border-on-glass-surface/35 bg-on-glass-surface/10 flex flex-col items-center justify-center gap-2 p-4 text-center'
                    : 'hidden'
                }
              >
                <span className="material-symbols-outlined text-[28px] text-champagne-cream" aria-hidden="true">
                  picture_in_picture_alt
                </span>
                <p className="font-body text-label-sm text-on-glass-surface/90">
                  Pemutar YouTube sedang mengambang di kanan atas
                </p>
                <button
                  type="button"
                  onClick={scrollBackToPlayer}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold hover:opacity-95"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    vertical_align_top
                  </span>
                  <span>Kembalikan ke Atas</span>
                </button>
              </div>

              {/* Stable player stage — stays mounted so iframe playback never reloads */}
              <div
                key="hiburan-player-stage"
                className={
                  isFloatingActive
                    ? 'fixed z-40 top-[74px] md:top-[76px] right-3 md:right-5 w-[236px] sm:w-[280px] md:w-[340px] rounded-xl overflow-hidden bg-black border border-champagne-cream/70 shadow-2xl flex flex-col'
                    : 'relative w-full h-full rounded-lg overflow-hidden bg-light-inverse-surface'
                }
              >
                {isFloatingActive && (
                  <div className="px-2 py-1.5 bg-glass-surface/95 text-on-glass-surface border-b border-on-glass-surface/15 flex items-center justify-between gap-1.5 shrink-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-champagne-cream animate-pulse shrink-0" aria-hidden="true" />
                      <p className="font-body text-[11px] font-semibold truncate">
                        {activeMedia.title}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {activePlaylist.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleAdvanceMovie(-1)}
                            aria-label="Lagu sebelumnya"
                            className="w-6 h-6 rounded-full hover:bg-on-glass-surface/20 flex items-center justify-center"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              skip_previous
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAdvanceMovie(1)}
                            aria-label="Lagu berikutnya"
                            className="w-6 h-6 rounded-full hover:bg-on-glass-surface/20 flex items-center justify-center"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              skip_next
                            </span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={scrollBackToPlayer}
                        aria-label="Kembalikan pemutar ke atas"
                        title="Kembali ke atas"
                        className="w-6 h-6 rounded-full hover:bg-on-glass-surface/20 flex items-center justify-center"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          open_in_full
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFloatingDismissed(true)}
                        aria-label="Tutup pemutar mengambang"
                        title="Tutup mode mengambang"
                        className="w-6 h-6 rounded-full hover:bg-on-glass-surface/20 flex items-center justify-center"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          close
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                <div className={isFloatingActive ? 'relative w-full aspect-video bg-black' : 'relative w-full h-full'}>
              {activeMedia.url && activeMedia.isYouTube ? (
                <YouTubeChannelPlayer
                  videoUrlOrId={activeMedia.url}
                  title={activeMedia.title}
                  autoPlay={movieApiSettings.autoPlay || userStartedPlayback}
                  onPlaying={() => {
                    consecutiveErrorsRef.current = 0;
                    setStreamError(null);
                    setUserStartedPlayback(true);
                  }}
                  onEnded={() => {
                    if (autoPlayNext && activePlaylist.length > 1) {
                      const upcoming = activePlaylist[(safePlaylistIndex + 1) % activePlaylist.length];
                      if (upcoming) {
                        showToast(`Balqis memutar berikutnya: "${upcoming.title}"`);
                      }
                      handleAdvanceMovie(1);
                    }
                  }}
                  onError={() =>
                    handlePlaybackError('Video YouTube tidak tersedia atau dibatasi embed.')
                  }
                />
              ) : activeMedia.url && activeMedia.protocol === 'embed' ? (
                <iframe
                  src={activeMedia.url}
                  title={activeMedia.title}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              ) : activeMedia.url ? (
                <>
                  <video
                    ref={videoRef}
                    poster={activeMedia.poster}
                    controls
                    playsInline
                    onPlaying={() => {
                      consecutiveErrorsRef.current = 0;
                      setStreamError(null);
                      setUserStartedPlayback(true);
                    }}
                    onEnded={() => {
                      if (mode === 'movies' && autoPlayNext && activePlaylist.length > 1) {
                        handleAdvanceMovie(1);
                      }
                    }}
                    onVolumeChange={() => {
                      if (videoRef.current && !videoRef.current.muted) {
                        setVideoNeedsUnmute(false);
                      }
                    }}
                    onError={() =>
                      handlePlaybackError('Gagal memutar stream video/TV.')
                    }
                    className="w-full h-full object-cover bg-black"
                  />
                  {videoNeedsUnmute && (
                    <button
                      type="button"
                      onClick={() => {
                        if (videoRef.current) {
                          videoRef.current.muted = false;
                          videoRef.current.volume = 1;
                          videoRef.current.play().catch(() => {});
                        }
                        setVideoNeedsUnmute(false);
                      }}
                      className="absolute bottom-3 right-3 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shadow-lg hover:opacity-95"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        volume_up
                      </span>
                      <span>Aktifkan Suara</span>
                    </button>
                  )}
                </>
              ) : (
                <AtelierImage
                  src={activeMedia.poster}
                  alt={activeMedia.title}
                  className="w-full h-full object-cover"
                />
              )}

              {/* Top Overlay Badges */}
              {!isFloatingActive && (
                <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
                  <div className="flex items-center gap-1.5">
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
                    {mode === 'tv' && isStreamRelayActive && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-[10px] font-semibold">
                        <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                          shield
                        </span>
                        <span>Relay Proxy Aktif</span>
                      </span>
                    )}
                  </div>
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
              )}
                </div>
              </div>
            </div>

            {streamError && (
              <div className="rounded-md bg-light-error-container text-light-on-error-container px-2.5 py-1.5 font-body text-label-sm flex items-center justify-between gap-2">
                <span>{streamError}</span>
                <button
                  type="button"
                  onClick={() => {
                    clearAutoAdvanceTimer();
                    setStreamError(null);
                  }}
                  className="underline font-semibold shrink-0"
                >
                  Tutup
                </button>
              </div>
            )}

            <div className="flex flex-col gap-1.5 px-0.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-headline-md text-on-glass-surface truncate">
                  {activeMedia.title}
                </h2>
                <div className="flex items-center gap-1.5 shrink-0">
                  {mode === 'movies' && activePlaylist.length > 1 && (
                    <div className="inline-flex items-center gap-1">
                      <span className="font-body text-label-sm text-on-glass-surface/80 tabular-nums mr-0.5">
                        {safePlaylistIndex + 1}/{activePlaylist.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAdvanceMovie(-1)}
                        aria-label="Video sebelumnya"
                        className="w-7 h-7 rounded-full bg-on-glass-surface/15 text-on-glass-surface hover:bg-on-glass-surface/25 flex items-center justify-center transition-colors"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          skip_previous
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAdvanceMovie(1)}
                        aria-label="Video berikutnya"
                        className="w-7 h-7 rounded-full bg-on-glass-surface/15 text-on-glass-surface hover:bg-on-glass-surface/25 flex items-center justify-center transition-colors"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          skip_next
                        </span>
                      </button>
                    </div>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-on-glass-surface/15 text-champagne-cream font-body text-label-sm shrink-0">
                    {activeMedia.badge}
                  </span>
                </div>
              </div>
              <p className="font-body text-label-sm text-champagne-cream">
                {activeMedia.subtitle}
              </p>
              <p className="font-body text-body-md text-on-glass-surface/90 text-pretty">
                {activeMedia.desc}
              </p>

              {mode === 'movies' && nextMovie && (
                <div className="mt-1 pt-2 border-t border-on-glass-surface/15 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="material-symbols-outlined text-[16px] text-champagne-cream shrink-0" aria-hidden="true">
                      queue_music
                    </span>
                    <div className="min-w-0">
                      <p className="font-body text-[11px] text-on-glass-surface/75">
                        {autoPlayNext ? 'Otomatis diputar berikutnya' : 'Daftar video berikutnya'}
                      </p>
                      <p className="font-body text-label-sm text-on-glass-surface truncate">
                        {nextMovie.title}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setAutoPlayNext((prev) => {
                          const next = !prev;
                          writeAutoPlayNextPref(next);
                          return next;
                        })
                      }
                      aria-pressed={autoPlayNext}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-body text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        autoPlayNext
                          ? 'bg-champagne-cream/20 text-champagne-cream border border-champagne-cream/40'
                          : 'bg-on-glass-surface/10 text-on-glass-surface/80 border border-on-glass-surface/20'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                        {autoPlayNext ? 'playlist_play' : 'pause_circle'}
                      </span>
                      <span>{autoPlayNext ? 'Auto-Next: Aktif' : 'Auto-Next: Mati'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdvanceMovie(1)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[11px] font-semibold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
                    >
                      <span>Putar</span>
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        skip_next
                      </span>
                    </button>
                  </div>
                </div>
              )}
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
                  const isUpNext = autoPlayNext && nextMovie?.id === m.id && !isAct;
                  const cardThumb = m.poster || toYouTubeThumbnailUrl(m.streamUrl) || '';
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        clearAutoAdvanceTimer();
                        consecutiveErrorsRef.current = 0;
                        setStreamError(null);
                        setUserStartedPlayback(true);
                        setActiveMovieId(m.id);
                      }}
                      className={`text-left rounded-lg bg-light-surface-container-lowest border overflow-hidden shadow-sm flex flex-col h-full ${
                        isAct
                          ? 'border-light-primary ring-1 ring-light-primary'
                          : isUpNext
                            ? 'border-champagne-cream/80'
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
                        {isUpNext && (
                          <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
                            Berikutnya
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
                      onClick={() => {
                        setUserStartedPlayback(true);
                        setActiveChannelId(ch.id);
                      }}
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

      {/* Public One-Time Per-User VPN Information for International Free TV Live */}
      <FreeTvVpnNoticeModal open={showVpnNotice && mode === 'tv'} onClose={handleCloseVpnNotice} />

      {/* Balqis Welcome Prompt to Search/Add YouTube Song to Public Playlist & Auto-Play */}
      <BalqisHiburanWelcome
        open={showBalqisWelcome && mode === 'movies'}
        onClose={() => setShowBalqisWelcome(false)}
        onVideoAddedAndPlay={(item) => {
          setTempYouTubeVideo(null);
          setActiveGenre('Semua');
          setActiveMovieId(item.id);
          setAutoPlayNext(true);
          writeAutoPlayNextPref(true);
          setUserStartedPlayback(true);
        }}
      />
    </div>
  );
}
