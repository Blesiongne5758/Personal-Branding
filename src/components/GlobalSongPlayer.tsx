import React, { useEffect, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { formatAudioSeconds } from '../utils/songAudio';

export function emitSongsTabVisibility(visible: boolean) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('bunawan-songs-tab-visible', { detail: { visible } }));
}

export function GlobalSongPlayer() {
  const {
    activeSong,
    isSongPlaying,
    songAutoNext,
    songVolume,
    songCurrentTime,
    songDuration,
    songMiniHidden,
    songAudioRef,
    setSongPlaybackTime,
    toggleSongPlay,
    pauseSong,
    stopSong,
    nextSong,
    prevSong,
    seekSong,
    navigate,
    showToast,
    setSongMiniHidden,
    aiStandbyActive,
  } = useAtelier();

  const [songsTabVisible, setSongsTabVisible] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const loadedUrlRef = React.useRef<string>('');

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ visible?: boolean }>).detail;
      setSongsTabVisible(Boolean(detail?.visible));
    };
    window.addEventListener('bunawan-songs-tab-visible', handler);
    return () => window.removeEventListener('bunawan-songs-tab-visible', handler);
  }, []);

  // Load new track when activeSong changes
  useEffect(() => {
    const audio = songAudioRef.current;
    if (!audio) return;
    if (!activeSong) {
      loadedUrlRef.current = '';
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      setIsBuffering(false);
      return;
    }
    if (loadedUrlRef.current !== activeSong.audioUrl) {
      loadedUrlRef.current = activeSong.audioUrl;
      audio.src = activeSong.audioUrl;
      audio.currentTime = 0;
      setSongPlaybackTime(0, 0);
      setIsBuffering(true);
    }
    audio.volume = songVolume;
    if (isSongPlaying) {
      audio.play().catch(() => {
        setIsBuffering(false);
        pauseSong();
        showToast('Ketuk tombol Putar pada pemutar lagu untuk memulai audio');
      });
    } else {
      audio.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSong?.id, activeSong?.audioUrl, isSongPlaying]);

  // Sync volume smoothly
  useEffect(() => {
    const audio = songAudioRef.current;
    if (audio) {
      audio.volume = songVolume;
    }
  }, [songVolume, songAudioRef]);

  // Media Session API for lock-screen / headset controls
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (!activeSong) {
      ms.metadata = null;
      return;
    }
    try {
      ms.metadata = new MediaMetadata({
        title: activeSong.title,
        artist: activeSong.artist,
        album: 'Bunawan Atelier · Tab Lagu',
        artwork: activeSong.coverUrl ? [{ src: activeSong.coverUrl, sizes: '512x512' }] : [],
      });
      ms.setActionHandler('play', () => {
        if (!isSongPlaying) toggleSongPlay();
      });
      ms.setActionHandler('pause', () => pauseSong());
      ms.setActionHandler('previoustrack', () => prevSong());
      ms.setActionHandler('nexttrack', () => nextSong());
    } catch {
      // ignore unsupported MediaSession handlers
    }
  }, [activeSong, isSongPlaying, toggleSongPlay, pauseSong, prevSong, nextSong]);

  const progressPct =
    songDuration > 0 ? Math.min(100, Math.max(0, (songCurrentTime / songDuration) * 100)) : 0;

  const showFloatingBar = Boolean(activeSong) && !songsTabVisible && !songMiniHidden;

  return (
    <>
      {/* Persistent global audio element — stays mounted across all pages */}
      <audio
        ref={songAudioRef}
        preload="metadata"
        className="hidden"
        onLoadStart={() => setIsBuffering(true)}
        onCanPlay={() => setIsBuffering(false)}
        onPlaying={() => setIsBuffering(false)}
        onWaiting={() => setIsBuffering(true)}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          setSongPlaybackTime(el.currentTime || 0, Number.isFinite(el.duration) ? el.duration : 0);
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          setSongPlaybackTime(el.currentTime || 0, Number.isFinite(el.duration) ? el.duration : 0);
        }}
        onEnded={() => {
          if (songAutoNext) {
            nextSong();
          } else {
            pauseSong();
            setSongPlaybackTime(0, songDuration);
          }
        }}
        onError={() => {
          setIsBuffering(false);
          if (activeSong) {
            showToast(`Gagal memutar "${activeSong.title}". Tautan audio tidak merespons.`);
            pauseSong();
          }
        }}
      />

      {showFloatingBar && activeSong && (
        <aside
          aria-label="Pemutar lagu mini Bunawan Atelier"
          className={`fixed left-3 right-3 md:left-5 md:right-auto md:w-[356px] z-[58] transition-all duration-200 ${
            aiStandbyActive ? 'bottom-[180px] md:bottom-[156px]' : 'bottom-[96px] md:bottom-5'
          }`}
        >
          <div className="rounded-2xl bg-glass-surface/95 text-on-glass-surface border border-champagne-cream/30 shadow-2xl backdrop-blur-xl overflow-hidden">
            {/* Slim clickable progress bar */}
            <div
              role="slider"
              aria-label="Posisi lagu"
              aria-valuemin={0}
              aria-valuemax={Math.round(songDuration || 0)}
              aria-valuenow={Math.round(songCurrentTime || 0)}
              tabIndex={0}
              onClick={(e) => {
                if (!songDuration) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                seekSong(ratio * songDuration);
              }}
              className="w-full h-1.5 bg-white/15 cursor-pointer relative"
            >
              <div
                className="h-full bg-champagne-cream transition-[width] duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="px-3 py-2.5 flex items-center gap-2.5">
              {/* Cover / Disc */}
              <button
                type="button"
                onClick={() => navigate('hiburan', { hiburanMode: 'songs' })}
                aria-label="Buka Tab Lagu di Hiburan"
                className="relative w-11 h-11 rounded-xl overflow-hidden shrink-0 bg-white/10 border border-white/15 flex items-center justify-center"
              >
                {activeSong.coverUrl ? (
                  <img
                    src={activeSong.coverUrl}
                    alt={activeSong.title}
                    className={`w-full h-full object-cover ${isSongPlaying ? 'scale-105' : ''}`}
                  />
                ) : (
                  <span
                    className={`material-symbols-outlined text-[22px] text-champagne-cream ${
                      isSongPlaying ? 'animate-pulse' : ''
                    }`}
                    aria-hidden="true"
                  >
                    music_note
                  </span>
                )}
                {isBuffering && isSongPlaying && (
                  <span className="absolute inset-0 bg-black/45 flex items-center justify-center">
                    <span className="w-4 h-4 rounded-full border-2 border-champagne-cream/30 border-t-champagne-cream animate-spin" />
                  </span>
                )}
              </button>

              {/* Title & Artist */}
              <button
                type="button"
                onClick={() => navigate('hiburan', { hiburanMode: 'songs' })}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="font-body text-[13px] font-semibold leading-tight text-white truncate">
                    {activeSong.title}
                  </p>
                  <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-champagne-cream/20 text-champagne-cream shrink-0">
                    {(activeSong.format || 'audio').toUpperCase()}
                  </span>
                </div>
                <p className="font-body text-[11px] text-white/75 truncate mt-0.5">
                  {activeSong.artist} · {formatAudioSeconds(songCurrentTime)} /{' '}
                  {songDuration > 0
                    ? formatAudioSeconds(songDuration)
                    : activeSong.duration || '--:--'}
                </p>
              </button>

              {/* Controls */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={prevSong}
                  aria-label="Lagu sebelumnya"
                  className="w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center text-white/90 transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    skip_previous
                  </span>
                </button>
                <button
                  type="button"
                  onClick={toggleSongPlay}
                  aria-label={isSongPlaying ? 'Jeda lagu' : 'Putar lagu'}
                  className="w-9 h-9 rounded-full bg-champagne-cream text-on-champagne-cream flex items-center justify-center shadow hover:opacity-95 transition-opacity"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {isSongPlaying ? 'pause' : 'play_arrow'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={nextSong}
                  aria-label="Lagu berikutnya"
                  className="w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center text-white/90 transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    skip_next
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSongMiniHidden(true)}
                  aria-label="Sembunyikan pemutar mini"
                  title="Sembunyikan (lagu tetap berputar)"
                  className="w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center text-white/65 transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    minimize
                  </span>
                </button>
                <button
                  type="button"
                  onClick={stopSong}
                  aria-label="Tutup & hentikan lagu"
                  title="Hentikan lagu"
                  className="w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center text-white/75 transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}
    </>
  );
}
