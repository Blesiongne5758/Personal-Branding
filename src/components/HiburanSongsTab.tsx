import React, { useEffect, useMemo, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { SongItem } from '../types/atelier';
import {
  formatAudioSeconds,
  type SongSearchResult,
} from '../utils/songAudio';
import { emitSongsTabVisibility } from './GlobalSongPlayer';

export function HiburanSongsTab() {
  const {
    songs,
    activeSong,
    isSongPlaying,
    songAutoNext,
    songVolume,
    songCurrentTime,
    songDuration,
    setSongAutoNext,
    setSongVolume,
    playSong,
    toggleSongPlay,
    stopSong,
    nextSong,
    prevSong,
    seekSong,
    addPublicSong,
    addSong,
    isAdminAuthed,
    showToast,
  } = useAtelier();

  // Hide the floating mini-player while the full Lagu tab player card is visible
  useEffect(() => {
    emitSongsTabVisibility(true);
    return () => emitSongsTabVisibility(false);
  }, []);

  const publishedSongs = useMemo(() => songs.filter((s) => s.published), [songs]);

  const [filterQuery, setFilterQuery] = useState('');
  const [activeGenreFilter, setActiveGenreFilter] = useState<'Semua' | 'Indonesia' | 'Barat'>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SongSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const filteredSongs = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    return publishedSongs.filter((s) => {
      if (
        activeGenreFilter !== 'Semua' &&
        (s.genre || '').toLowerCase() !== activeGenreFilter.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        (s.genre || '').toLowerCase().includes(q) ||
        (s.format || '').toLowerCase().includes(q)
      );
    });
  }, [publishedSongs, filterQuery, activeGenreFilter]);

  const handleSearchSongs = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchError('Masukkan minimal 2 karakter judul lagu atau nama penyanyi.');
      return;
    }
    setIsSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/songs/search?q=${encodeURIComponent(q)}`);
      const data = (await res.json().catch(() => ({}))) as {
        items?: SongSearchResult[];
        error?: string;
      };
      if (!res.ok) {
        setSearchError(data.error || 'Gagal mencari lagu saat ini.');
        setSearchResults([]);
      } else {
        const items = Array.isArray(data.items) ? data.items : [];
        setSearchResults(items);
        if (items.length === 0) {
          setSearchError(`Belum menemukan tautan MP3/audio untuk "${q}".`);
        }
      }
    } catch {
      setSearchError('Tidak dapat terhubung ke server pencarian lagu.');
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleAddResult = (item: SongSearchResult, playImmediately: boolean) => {
    const fn = isAdminAuthed ? addSong : addPublicSong;
    const saved = fn({
      title: item.title,
      artist: item.artist,
      audioUrl: item.audioUrl,
      coverUrl: item.coverUrl,
      duration: item.duration,
      genre: item.genre || 'Musik',
      addedBy: isAdminAuthed ? 'admin' : 'buna',
    });
    if (!saved) return;
    if (playImmediately) {
      playSong(saved);
    } else if (!isAdminAuthed) {
      showToast(`"${saved.title}" ditambahkan ke Playlist Lagu`);
    }
  };

  return (
    <section
      aria-label="Pemutar Lagu MP3 dan Audio Bunawan Atelier"
      className="md:col-span-12 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
    >
      {/* Left: Now Playing Card + Online Search & Direct URL Adder */}
      <div className="lg:col-span-7 flex flex-col gap-4">
        <div className="rounded-2xl bg-glass-surface text-on-glass-surface p-5 md:p-6 shadow-xl border border-champagne-cream/25 overflow-hidden relative">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
            {/* Artwork / Vinyl Disc */}
            <div className="relative w-32 h-32 md:w-36 md:h-36 rounded-2xl overflow-hidden shrink-0 bg-white/10 border border-champagne-cream/30 shadow-lg flex items-center justify-center">
              {activeSong?.coverUrl ? (
                <img
                  src={activeSong.coverUrl}
                  alt={activeSong.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div
                  className={`w-24 h-24 rounded-full bg-gradient-to-br from-champagne-cream/30 to-white/10 border border-champagne-cream/40 flex items-center justify-center ${
                    isSongPlaying ? 'animate-spin' : ''
                  }`}
                  style={{ animationDuration: '6s' }}
                >
                  <span className="material-symbols-outlined text-[42px] text-champagne-cream" aria-hidden="true">
                    music_note
                  </span>
                </div>
              )}
              {activeSong && (
                <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/70 text-champagne-cream font-mono text-[10px] uppercase">
                  {(activeSong.format || 'audio').toUpperCase()}
                </span>
              )}
            </div>

            {/* Metadata & Controls */}
            <div className="flex-1 min-w-0 w-full text-center sm:text-left">
              <p className="font-body text-label-sm text-champagne-cream flex items-center justify-center sm:justify-start gap-1.5">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  graphic_eq
                </span>
                <span>Pemutar Lagu Lintas Halaman · MP3 / M4A / WAV / OGG / FLAC</span>
              </p>

              <h2 className="font-headline text-headline-md md:text-[26px] leading-tight text-white mt-1.5 truncate">
                {activeSong ? activeSong.title : 'Belum ada lagu diputar'}
              </h2>
              <p className="font-body text-body-sm text-white/75 mt-0.5 truncate">
                {activeSong
                  ? `${activeSong.artist}${activeSong.genre ? ` · ${activeSong.genre}` : ''}`
                  : 'Pilih lagu dari playlist, cari online, atau minta Buna memutar lewat suara.'}
              </p>

              {/* Progress Range */}
              <div className="mt-4">
                <input
                  type="range"
                  min={0}
                  max={songDuration > 0 ? songDuration : 100}
                  step={0.5}
                  value={songDuration > 0 ? Math.min(songCurrentTime, songDuration) : 0}
                  disabled={!activeSong || songDuration <= 0}
                  onChange={(e) => seekSong(Number(e.target.value))}
                  aria-label="Geser posisi pemutaran lagu"
                  className="w-full accent-champagne-cream cursor-pointer h-1.5 rounded-full disabled:opacity-40"
                />
                <div className="flex items-center justify-between text-[11px] font-mono text-white/70 mt-1">
                  <span>{formatAudioSeconds(songCurrentTime)}</span>
                  <span>
                    {songDuration > 0
                      ? formatAudioSeconds(songDuration)
                      : activeSong?.duration || '--:--'}
                  </span>
                </div>
              </div>

              {/* Transport Buttons */}
              <div className="mt-4 flex flex-wrap items-center justify-center sm:justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={prevSong}
                    disabled={publishedSongs.length === 0}
                    aria-label="Lagu sebelumnya"
                    className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white flex items-center justify-center transition-colors"
                  >
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                      skip_previous
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleSongPlay}
                    disabled={publishedSongs.length === 0}
                    aria-label={isSongPlaying ? 'Jeda lagu' : 'Putar lagu'}
                    className="w-12 h-12 rounded-full bg-champagne-cream hover:opacity-95 disabled:opacity-40 text-on-champagne-cream flex items-center justify-center shadow-lg transition-opacity"
                  >
                    <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                      {isSongPlaying ? 'pause' : 'play_arrow'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={nextSong}
                    disabled={publishedSongs.length === 0}
                    aria-label="Lagu berikutnya"
                    className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white flex items-center justify-center transition-colors"
                  >
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                      skip_next
                    </span>
                  </button>
                  {activeSong && (
                    <button
                      type="button"
                      onClick={stopSong}
                      aria-label="Hentikan lagu"
                      className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white/80 flex items-center justify-center transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        stop
                      </span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-[12px] text-white/85 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={songAutoNext}
                      onChange={(e) => setSongAutoNext(e.target.checked)}
                      className="rounded accent-champagne-cream"
                    />
                    <span>Auto-Next</span>
                  </label>

                  <div className="hidden sm:flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-white/75" aria-hidden="true">
                      {songVolume <= 0.01 ? 'volume_off' : songVolume < 0.5 ? 'volume_down' : 'volume_up'}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={songVolume}
                      onChange={(e) => setSongVolume(Number(e.target.value))}
                      aria-label="Volume pemutar lagu"
                      className="w-20 accent-champagne-cream cursor-pointer h-1.5"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-4 pt-3 border-t border-white/15 font-body text-[12px] text-white/80 flex items-center gap-2">
            <span className="material-symbols-outlined text-[16px] text-champagne-cream shrink-0" aria-hidden="true">
              tips_and_updates
            </span>
            <span>
              Lagu terus diputar saat Anda berpindah halaman. Cukup tahan gambar <strong>Buna</strong> 3 detik lalu katakan{' '}
              <em>&ldquo;putar lagu [judul]&rdquo;</em>, <em>&ldquo;jeda lagu&rdquo;</em>, atau <em>&ldquo;lagu berikutnya&rdquo;</em>.
            </span>
          </p>
        </div>

        {/* Search Online MP3 / Audio Links */}
        <div className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 md:p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="font-body text-title-md text-light-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                  travel_explore
                </span>
                <span>Cari Tautan Lagu Online (MP3 &amp; Audio)</span>
              </h3>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Mencari tautan audio dari Internet Archive (MP3 penuh) &amp; iTunes (M4A preview).
              </p>
            </div>
          </div>

          <form onSubmit={handleSearchSongs} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Contoh: lofi chill, jazz piano, acoustic guitar, lagu santai..."
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 font-body text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/40"
            />
            <button
              type="submit"
              disabled={isSearching}
              className="px-4 py-2.5 rounded-xl bg-light-primary text-light-on-primary font-body text-label-sm inline-flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-60 shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {isSearching ? 'hourglass_top' : 'search'}
              </span>
              <span>{isSearching ? 'Mencari...' : 'Cari Lagu'}</span>
            </button>
          </form>

          {searchError && (
            <p className="mt-2 font-body text-label-sm text-light-error">{searchError}</p>
          )}

          {searchResults.length > 0 && (
            <div className="mt-4 flex flex-col gap-2 max-h-80 overflow-y-auto pr-1">
              {searchResults.map((item, idx) => (
                <div
                  key={`${item.audioUrl}-${idx}`}
                  className="flex items-center gap-3 p-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant/40 hover:border-light-primary/50 transition-colors"
                >
                  <div className="w-11 h-11 rounded-lg overflow-hidden bg-light-surface-container-high shrink-0 flex items-center justify-center">
                    {item.coverUrl ? (
                      <img src={item.coverUrl} alt={item.title} className="w-full h-full object-cover" />
                    ) : (
                      <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
                        audio_file
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-body text-body-sm font-semibold text-light-on-surface truncate">
                      {item.title}
                    </p>
                    <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                      {item.artist} · {item.format.toUpperCase()}
                      {item.duration ? ` · ${item.duration}` : ''} ·{' '}
                      {item.source === 'archive' ? 'Archive MP3' : 'iTunes Preview'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleAddResult(item, true)}
                      className="px-2.5 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-body text-label-sm inline-flex items-center gap-1 hover:opacity-90"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        play_arrow
                      </span>
                      <span>Putar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddResult(item, false)}
                      title="Tambahkan ke Playlist"
                      className="px-2 py-1.5 rounded-lg bg-light-surface-container-high text-light-on-surface hover:bg-light-primary-container font-body text-label-sm inline-flex items-center"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        playlist_add
                      </span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: Playlist Lagu */}
      <div className="lg:col-span-5 rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 md:p-5 shadow-sm flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-headline text-headline-sm text-light-on-surface">
              Playlist Lagu ({publishedSongs.length})
            </h3>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Diisi oleh Buna &amp; Admin Bunawan Atelier
            </p>
          </div>
          {publishedSongs.length > 0 && (
            <button
              type="button"
              onClick={() => playSong(publishedSongs[0])}
              className="px-3 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm inline-flex items-center gap-1 hover:opacity-90 shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                play_arrow
              </span>
              <span>Putar Semua</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['Semua', 'Indonesia', 'Barat'] as const).map((g) => {
            const count =
              g === 'Semua'
                ? publishedSongs.length
                : publishedSongs.filter((s) => (s.genre || '').toLowerCase() === g.toLowerCase()).length;
            const active = activeGenreFilter === g;
            return (
              <button
                key={g}
                type="button"
                onClick={() => setActiveGenreFilter(g)}
                className={`px-3 py-1 rounded-full font-body text-[12px] transition-colors ${
                  active
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'bg-light-surface-container-high text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {g} ({count})
              </button>
            );
          })}
        </div>

        <input
          type="search"
          value={filterQuery}
          onChange={(e) => setFilterQuery(e.target.value)}
          placeholder="Filter judul, artis, format (mp3/m4a)..."
          className="w-full px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 font-body text-body-sm"
        />

        {filteredSongs.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-xl bg-light-surface-container-low border border-dashed border-light-outline-variant">
            <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant/60" aria-hidden="true">
              library_music
            </span>
            <p className="font-body text-body-sm text-light-on-surface mt-2">
              {publishedSongs.length === 0
                ? 'Playlist lagu masih kosong.'
                : 'Tidak ada lagu yang cocok dengan filter.'}
            </p>
            <p className="font-body text-label-sm text-light-on-surface-variant mt-1">
              Gunakan pencarian di sebelah kiri atau tahan gambar Buna 3 detik lalu katakan{' '}
              <em>&ldquo;cari lagu jazz santai&rdquo;</em>.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2 max-h-[520px] overflow-y-auto pr-1">
            {filteredSongs.map((song: SongItem) => {
              const isCurrent = activeSong?.id === song.id;
              return (
                <button
                  key={song.id}
                  type="button"
                  onClick={() => (isCurrent ? toggleSongPlay() : playSong(song))}
                  className={`w-full text-left flex items-center gap-3 p-2.5 rounded-xl border transition-all ${
                    isCurrent
                      ? 'bg-light-primary-container/60 border-light-primary shadow-sm'
                      : 'bg-light-surface-container-low border-light-outline-variant/40 hover:border-light-primary/40'
                  }`}
                >
                  <div className="relative w-12 h-12 rounded-lg overflow-hidden bg-light-surface-container-high shrink-0 flex items-center justify-center">
                    {song.coverUrl ? (
                      <img src={song.coverUrl} alt={song.title} className="w-full h-full object-cover" />
                    ) : (
                      <span className="material-symbols-outlined text-[22px] text-light-primary" aria-hidden="true">
                        music_note
                      </span>
                    )}
                    {isCurrent && (
                      <span className="absolute inset-0 bg-black/45 flex items-center justify-center text-white">
                        <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                          {isSongPlaying ? 'equalizer' : 'play_arrow'}
                        </span>
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="font-body text-body-sm font-semibold text-light-on-surface truncate">
                        {song.title}
                      </p>
                    </div>
                    <p className="font-body text-[11px] text-light-on-surface-variant truncate mt-0.5">
                      {song.artist}
                      {song.duration ? ` · ${song.duration}` : ''}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-light-surface-container-high text-light-on-surface-variant">
                        {(song.format || 'audio').toUpperCase()}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded ${
                          song.addedBy === 'admin'
                            ? 'bg-champagne-cream/50 text-on-champagne-cream'
                            : 'bg-light-primary/15 text-light-primary'
                        }`}
                      >
                        {song.addedBy === 'admin' ? 'Admin' : 'Buna'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
