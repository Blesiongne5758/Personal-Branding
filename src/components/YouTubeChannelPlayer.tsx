import React, { useEffect, useId, useRef, useState } from 'react';
import { extractYouTubePlaylistId, extractYouTubeVideoId } from '../utils/youtube';

interface YTPlayerInstance {
  destroy: () => void;
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  loadPlaylist: (config: { listType: 'playlist'; list: string; index?: number; startSeconds?: number }) => void;
  cuePlaylist: (config: { listType: 'playlist'; list: string; index?: number; startSeconds?: number }) => void;
  playVideo: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (volume: number) => void;
  getPlayerState: () => number;
}

interface YTNamespace {
  Player: new (
    elementId: string | HTMLElement,
    options: {
      videoId?: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { target: YTPlayerInstance; data: number }) => void;
        onError?: () => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    const timeoutId = window.setTimeout(() => {
      reject(new Error('Timeout loading YouTube Player API'));
    }, 12000);

    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeoutId);
      if (typeof previousReady === 'function') {
        try {
          previousReady();
        } catch {
          // ignore
        }
      }
      if (window.YT && typeof window.YT.Player === 'function') {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube API did not initialize'));
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src*="youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        ytApiPromise = null;
        reject(new Error('Failed to load YouTube IFrame API'));
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

interface YouTubeChannelPlayerProps {
  videoUrlOrId: string;
  title: string;
  autoPlay: boolean;
  onPlaying?: () => void;
  onEnded?: () => void;
  onError?: () => void;
}

export function YouTubeChannelPlayer({
  videoUrlOrId,
  title,
  autoPlay,
  onPlaying,
  onEnded,
  onError,
}: YouTubeChannelPlayerProps) {
  const videoId = extractYouTubeVideoId(videoUrlOrId) || '';
  const playlistId = extractYouTubePlaylistId(videoUrlOrId) || '';
  const mediaKey = videoId ? `v:${videoId}` : playlistId ? `p:${playlistId}` : '';
  const reactId = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const currentMediaKeyRef = useRef<string>(mediaKey);
  const onPlayingRef = useRef(onPlaying);
  const onEndedRef = useRef(onEnded);
  const onErrorRef = useRef(onError);
  const autoPlayRef = useRef(autoPlay);
  const endedTriggeredForRef = useRef<string | null>(null);
  const playbackCheckTimerRef = useRef<number | null>(null);

  const [needsAudioTap, setNeedsAudioTap] = useState(false);

  onPlayingRef.current = onPlaying;
  onEndedRef.current = onEnded;
  onErrorRef.current = onError;
  autoPlayRef.current = autoPlay;

  useEffect(() => {
    endedTriggeredForRef.current = null;
    setNeedsAudioTap(false);
    currentMediaKeyRef.current = mediaKey;

    if (playbackCheckTimerRef.current !== null) {
      window.clearTimeout(playbackCheckTimerRef.current);
      playbackCheckTimerRef.current = null;
    }

    if ((!videoId && !playlistId) || !containerRef.current) return;

    let cancelled = false;

    const schedulePlaybackVerification = (target: YTPlayerInstance) => {
      if (playbackCheckTimerRef.current !== null) {
        window.clearTimeout(playbackCheckTimerRef.current);
      }
      playbackCheckTimerRef.current = window.setTimeout(() => {
        if (cancelled) return;
        try {
          const st = target.getPlayerState();
          // 1 = PLAYING, 3 = BUFFERING
          if (autoPlayRef.current && st !== 1 && st !== 3) {
            target.playVideo();
            window.setTimeout(() => {
              if (cancelled) return;
              try {
                const retryState = target.getPlayerState();
                if (autoPlayRef.current && retryState !== 1 && retryState !== 3) {
                  setNeedsAudioTap(true);
                }
              } catch {
                // ignore
              }
            }, 600);
          } else if (target.isMuted()) {
            target.unMute();
            target.setVolume(100);
          }
        } catch {
          // ignore
        }
      }, 950);
    };

    // If player already exists and matches container, switch cleanly without re-creating iframe
    if (playerRef.current) {
      try {
        playerRef.current.unMute();
        playerRef.current.setVolume(100);
        if (videoId) {
          if (autoPlayRef.current) {
            playerRef.current.loadVideoById(videoId);
            schedulePlaybackVerification(playerRef.current);
          } else {
            playerRef.current.cueVideoById(videoId);
          }
        } else if (playlistId) {
          if (autoPlayRef.current) {
            playerRef.current.loadPlaylist({ listType: 'playlist', list: playlistId, index: 0 });
            schedulePlaybackVerification(playerRef.current);
          } else {
            playerRef.current.cuePlaylist({ listType: 'playlist', list: playlistId, index: 0 });
          }
        }
        return () => {
          cancelled = true;
          if (playbackCheckTimerRef.current !== null) {
            window.clearTimeout(playbackCheckTimerRef.current);
            playbackCheckTimerRef.current = null;
          }
        };
      } catch {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
    }

    const mountId = `yt-channel-player-${reactId}`;

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !containerRef.current) return;

        // Prepare fresh mount child div so YT replaces only that inner child cleanly
        containerRef.current.innerHTML = '';
        const mountEl = document.createElement('div');
        mountEl.id = mountId;
        mountEl.className = 'w-full h-full';
        containerRef.current.appendChild(mountEl);

        const origin =
          typeof window !== 'undefined' && window.location?.origin
            ? window.location.origin
            : undefined;

        const playerVars: Record<string, string | number> = {
          autoplay: autoPlayRef.current ? 1 : 0,
          mute: 0,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          enablejsapi: 1,
          ...(origin ? { origin } : {}),
        };
        if (!videoId && playlistId) {
          playerVars.listType = 'playlist';
          playerVars.list = playlistId;
        }

        const player = new YT.Player(mountEl, {
          ...(videoId ? { videoId } : {}),
          width: '100%',
          height: '100%',
          playerVars,
          events: {
            onReady: (event) => {
              if (cancelled) return;
              try {
                event.target.unMute();
                event.target.setVolume(100);
                if (autoPlayRef.current) {
                  event.target.playVideo();
                }
              } catch {
                // ignore
              }
              schedulePlaybackVerification(event.target);
            },
            onStateChange: (event) => {
              if (cancelled) return;
              // 1 = PLAYING, 0 = ENDED, 5 = CUED
              if (event.data === 1) {
                endedTriggeredForRef.current = null;
                setNeedsAudioTap(false);
                if (playbackCheckTimerRef.current !== null) {
                  window.clearTimeout(playbackCheckTimerRef.current);
                  playbackCheckTimerRef.current = null;
                }
                try {
                  if (event.target.isMuted()) {
                    event.target.unMute();
                  }
                  event.target.setVolume(100);
                } catch {
                  // ignore
                }
                onPlayingRef.current?.();
              } else if (event.data === 5 && autoPlayRef.current) {
                try {
                  event.target.unMute();
                  event.target.setVolume(100);
                  event.target.playVideo();
                } catch {
                  // ignore
                }
              } else if (event.data === 0) {
                const finishedKey = currentMediaKeyRef.current;
                if (endedTriggeredForRef.current !== finishedKey) {
                  endedTriggeredForRef.current = finishedKey;
                  onEndedRef.current?.();
                }
              }
            },
            onError: () => {
              if (!cancelled) {
                onErrorRef.current?.();
              }
            },
          },
        });

        playerRef.current = player;
      })
      .catch(() => {
        if (!cancelled) {
          onErrorRef.current?.();
        }
      });

    return () => {
      cancelled = true;
      if (playbackCheckTimerRef.current !== null) {
        window.clearTimeout(playbackCheckTimerRef.current);
        playbackCheckTimerRef.current = null;
      }
    };
  }, [mediaKey, videoId, playlistId, reactId]);

  useEffect(() => {
    if (!autoPlay || !playerRef.current) return;
    try {
      const st = playerRef.current.getPlayerState();
      if (st !== 1 && st !== 3) {
        playerRef.current.unMute();
        playerRef.current.setVolume(100);
        playerRef.current.playVideo();
      }
    } catch {
      // ignore
    }
  }, [autoPlay]);

  useEffect(() => {
    return () => {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
    };
  }, []);

  const handleManualUnmutePlay = () => {
    setNeedsAudioTap(false);
    const p = playerRef.current;
    if (!p) return;
    try {
      p.unMute();
      p.setVolume(100);
      p.playVideo();
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative w-full h-full bg-black">
      <div
        ref={containerRef}
        aria-label={title}
        className="w-full h-full [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:border-0"
      />
      {needsAudioTap && (
        <button
          type="button"
          onClick={handleManualUnmutePlay}
          className="absolute bottom-3 right-3 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shadow-lg hover:opacity-95 transition-opacity"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            volume_up
          </span>
          <span>Putar dengan Suara</span>
        </button>
      )}
    </div>
  );
}
