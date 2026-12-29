import React, { useMemo, useRef, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { SongItem } from '../types/atelier';
import {
  detectSongFormat,
  formatAudioSeconds,
  isSafeAudioUrl,
  SAFE_UPLOADED_SONG_PATH_RE,
  type SongSearchResult,
} from '../utils/songAudio';

const GENRE_PRESETS = ['Indonesia', 'Barat', 'Batak', 'Pop', 'Jazz', 'Akustik', 'Lofi', 'Musik'] as const;

function parseTitleArtistFromFileName(fileName: string): { title: string; artist: string } {
  const base = fileName.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const parts = base.split(/\s*-\s*/);
  if (parts.length >= 2) {
    const artist = parts[0].trim();
    const title = parts.slice(1).join(' - ').trim();
    if (artist && title) return { title, artist };
  }
  return { title: base || 'Lagu Upload', artist: 'Koleksi Bunawan' };
}

function readAudioFileDuration(file: File): Promise<string | undefined> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(undefined);
      return;
    }
    const objUrl = URL.createObjectURL(file);
    const audio = document.createElement('audio');
    const cleanup = () => {
      audio.onloadedmetadata = null;
      audio.onerror = null;
      URL.revokeObjectURL(objUrl);
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve(undefined);
    }, 3500);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? formatAudioSeconds(audio.duration) : undefined;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve(undefined);
    };
    audio.src = objUrl;
  });
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AdminSongsPanel() {
  const {
    songs,
    activeSong,
    isSongPlaying,
    addSong,
    updateSong,
    deleteSong,
    toggleSongPublished,
    uploadSongAudio,
    playSong,
    toggleSongPlay,
    navigate,
    showToast,
  } = useAtelier();

  const [sourceMode, setSourceMode] = useState<'upload' | 'url' | 'search'>('upload');

  // Upload from device state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadGenre, setUploadGenre] = useState<string>('Indonesia');
  const [uploadArtistOverride, setUploadArtistOverride] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatusMsg, setUploadStatusMsg] = useState<string | null>(null);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);

  // Search online state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SongSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Manual URL form state
  const [newUrl, setNewUrl] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newArtist, setNewArtist] = useState('');
  const [newGenre, setNewGenre] = useState('Indonesia');
  const [newCover, setNewCover] = useState('');
  const [newDuration, setNewDuration] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Playlist filter & edit state
  const [filterGenre, setFilterGenre] = useState<string>('Semua');
  const [filterText, setFilterText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [editingSongId, setEditingSongId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState({
    title: '',
    artist: '',
    genre: '',
    duration: '',
    audioUrl: '',
    coverUrl: '',
  });

  const filteredSongs = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return songs.filter((s) => {
      if (filterGenre === 'Lokal') {
        if (!SAFE_UPLOADED_SONG_PATH_RE.test(s.audioUrl)) return false;
      } else if (filterGenre === 'Lainnya') {
        if (['indonesia', 'barat'].includes((s.genre || '').toLowerCase())) return false;
      } else if (
        filterGenre !== 'Semua' &&
        (s.genre || '').toLowerCase() !== filterGenre.toLowerCase()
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
  }, [songs, filterGenre, filterText]);

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setIsUploading(true);
    setUploadErrors([]);
    const errs: string[] = [];
    let successCount = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setUploadStatusMsg(`Mengunggah (${i + 1}/${files.length}): ${file.name} (${formatBytes(file.size)})...`);
      const [uploadRes, duration] = await Promise.all([
        uploadSongAudio(file),
        readAudioFileDuration(file),
      ]);
      if (!uploadRes.ok || !uploadRes.url) {
        errs.push(`${file.name}: ${uploadRes.error || 'Gagal diunggah'}`);
        continue;
      }
      const parsed = parseTitleArtistFromFileName(file.name);
      const saved = addSong({
        title: parsed.title,
        artist: uploadArtistOverride.trim() || parsed.artist,
        audioUrl: uploadRes.url,
        duration,
        genre: uploadGenre.trim() || 'Musik',
        addedBy: 'admin',
      });
      if (saved) successCount += 1;
    }

    setIsUploading(false);
    setUploadErrors(errs);
    if (successCount > 0) {
      setUploadStatusMsg(`${successCount} file lagu berhasil diunggah & ditambahkan ke playlist.`);
      showToast(`${successCount} file lagu berhasil masuk playlist`);
    } else {
      setUploadStatusMsg(null);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchError('Masukkan minimal 2 karakter untuk mencari lagu.');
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
        setSearchError(data.error || 'Gagal mencari lagu.');
        setSearchResults([]);
      } else {
        const items = Array.isArray(data.items) ? data.items : [];
        setSearchResults(items);
        if (items.length === 0) {
          setSearchError(`Tidak ditemukan hasil audio untuk "${q}".`);
        }
      }
    } catch {
      setSearchError('Koneksi ke server pencarian lagu gagal.');
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    const url = newUrl.trim();
    if (!isSafeAudioUrl(url)) {
      setFormError('Masukkan URL audio http/https yang valid (.mp3, .m4a, .wav, .ogg, .aac, .flac, .webm, .opus).');
      return;
    }
    setFormError(null);
    const saved = addSong({
      title: newTitle.trim() || 'Lagu Audio',
      artist: newArtist.trim() || 'Artis',
      audioUrl: url,
      genre: newGenre.trim() || 'Musik',
      duration: newDuration.trim() || undefined,
      coverUrl: newCover.trim() && isSafeAudioUrl(newCover.trim()) ? newCover.trim() : undefined,
      addedBy: 'admin',
    });
    if (saved) {
      setNewUrl('');
      setNewTitle('');
      setNewArtist('');
      setNewCover('');
      setNewDuration('');
    }
  };

  const startEdit = (song: SongItem) => {
    setEditingSongId(song.id);
    setEditDraft({
      title: song.title,
      artist: song.artist,
      genre: song.genre || 'Musik',
      duration: song.duration || '',
      audioUrl: song.audioUrl,
      coverUrl: song.coverUrl || '',
    });
  };

  const saveEdit = (id: number) => {
    if (!isSafeAudioUrl(editDraft.audioUrl.trim())) {
      showToast('URL audio lagu tidak valid');
      return;
    }
    updateSong(id, {
      title: editDraft.title,
      artist: editDraft.artist,
      genre: editDraft.genre,
      duration: editDraft.duration,
      audioUrl: editDraft.audioUrl,
      coverUrl: editDraft.coverUrl,
    });
    setEditingSongId(null);
  };

  const uploadedCount = songs.filter((s) => SAFE_UPLOADED_SONG_PATH_RE.test(s.audioUrl)).length;

  return (
    <div className="flex flex-col gap-3">
      {/* Header & Source Mode Switcher */}
      <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-body text-title-md text-light-on-surface flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                library_music
              </span>
              <span>Manajemen Playlist Lagu (Admin)</span>
            </h2>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Kelola playlist lagu untuk Tab <strong>Lagu</strong> di halaman Hiburan: upload file MP3/M4A/WAV/OGG/AAC/FLAC/WebM/OPUS dari perangkat, tambahkan link URL sumber lagu, atau cari lagu online.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('hiburan', { hiburanMode: 'songs' })}
            className="px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm inline-flex items-center gap-1 hover:opacity-90 shrink-0"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              open_in_new
            </span>
            <span>Buka Tab Lagu</span>
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-full bg-light-surface-container-high w-fit">
          <button
            type="button"
            onClick={() => setSourceMode('upload')}
            className={`px-3 py-1.5 rounded-full font-body text-label-sm inline-flex items-center gap-1.5 transition-colors ${
              sourceMode === 'upload'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              upload_file
            </span>
            <span>Upload File Audio ({uploadedCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setSourceMode('url')}
            className={`px-3 py-1.5 rounded-full font-body text-label-sm inline-flex items-center gap-1.5 transition-colors ${
              sourceMode === 'url'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              link
            </span>
            <span>Tambah Link URL</span>
          </button>
          <button
            type="button"
            onClick={() => setSourceMode('search')}
            className={`px-3 py-1.5 rounded-full font-body text-label-sm inline-flex items-center gap-1.5 transition-colors ${
              sourceMode === 'search'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              travel_explore
            </span>
            <span>Cari Lagu Online</span>
          </button>
        </div>

        {/* Mode 1: Upload File dari Perangkat */}
        {sourceMode === 'upload' && (
          <div className="flex flex-col gap-3 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-body text-[11px] text-light-on-surface-variant mb-1">
                  Kategori / Genre default untuk file yang diunggah
                </label>
                <select
                  value={uploadGenre}
                  onChange={(e) => setUploadGenre(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-body-sm"
                >
                  {GENRE_PRESETS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-body text-[11px] text-light-on-surface-variant mb-1">
                  Artis default (opsional — otomatis dibaca dari nama file &ldquo;Artis - Judul&rdquo;)
                </label>
                <input
                  type="text"
                  value={uploadArtistOverride}
                  onChange={(e) => setUploadArtistOverride(e.target.value)}
                  placeholder="Kosongkan agar otomatis dari nama file"
                  className="w-full px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-body-sm"
                />
              </div>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => !isUploading && fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !isUploading) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (!isUploading && e.dataTransfer.files?.length) {
                  void handleUploadFiles(e.dataTransfer.files);
                }
              }}
              className={`rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-light-primary bg-light-primary-container/40'
                  : 'border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary/60'
              } ${isUploading ? 'opacity-70 pointer-events-none' : ''}`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".mp3,.m4a,.wav,.ogg,.oga,.aac,.flac,.webm,.opus,audio/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleUploadFiles(e.target.files);
                  }
                }}
              />
              <span className="material-symbols-outlined text-[36px] text-light-primary" aria-hidden="true">
                {isUploading ? 'cloud_upload' : 'audio_file'}
              </span>
              <p className="font-body text-body-sm font-semibold text-light-on-surface mt-1.5">
                {isUploading
                  ? 'Sedang mengunggah file lagu...'
                  : 'Klik untuk pilih file lagu atau seret & lepas ke sini'}
              </p>
              <p className="font-body text-[11px] text-light-on-surface-variant mt-1">
                Mendukung multi-upload format <strong>MP3, M4A, WAV, OGG, AAC, FLAC, WebM, OPUS</strong> (maks. 35 MB/file).
              </p>
            </div>

            {uploadStatusMsg && (
              <p className="font-body text-label-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                {uploadStatusMsg}
              </p>
            )}
            {uploadErrors.length > 0 && (
              <div className="font-body text-label-sm text-light-error bg-light-error-container/40 border border-light-error/30 rounded-lg px-3 py-2 flex flex-col gap-1">
                {uploadErrors.map((err, i) => (
                  <p key={i}>{err}</p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Mode 2: Tambah Link Sumber Lagu (URL Manual) */}
        {sourceMode === 'url' && (
          <form onSubmit={handleAddManual} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-1">
            <div className="sm:col-span-2 md:col-span-3 flex items-center justify-between">
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Tempel tautan langsung file audio atau stream HTTPS/HTTP.
              </span>
              {newUrl.trim() && isSafeAudioUrl(newUrl.trim()) && (
                <span className="px-2 py-0.5 rounded bg-light-primary/15 text-light-primary font-mono text-[10px] uppercase">
                  Format: {detectSongFormat(newUrl.trim())}
                </span>
              )}
            </div>
            <input
              id="admin-manual-song-url-input"
              type="url"
              required
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="https://... (mp3, m4a, wav, ogg, aac, flac, webm, opus)"
              className="sm:col-span-2 md:col-span-3 px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-body-sm"
            />
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Judul Lagu"
              className="px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-body-sm"
            />
            <input
              type="text"
              value={newArtist}
              onChange={(e) => setNewArtist(e.target.value)}
              placeholder="Artis / Penyanyi"
              className="px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-body-sm"
            />
            <select
              value={newGenre}
              onChange={(e) => setNewGenre(e.target.value)}
              className="px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-body-sm"
            >
              {GENRE_PRESETS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newDuration}
              onChange={(e) => setNewDuration(e.target.value)}
              placeholder="Durasi (opsional, mis 3:45)"
              className="px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-body-sm"
            />
            <input
              type="url"
              value={newCover}
              onChange={(e) => setNewCover(e.target.value)}
              placeholder="URL Cover Album (opsional)"
              className="sm:col-span-1 md:col-span-2 px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-body-sm"
            />
            {formError && (
              <p className="sm:col-span-2 md:col-span-3 font-body text-label-sm text-light-error">
                {formError}
              </p>
            )}
            <div className="sm:col-span-2 md:col-span-3 flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-body text-label-sm inline-flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  playlist_add
                </span>
                <span>Simpan Link ke Playlist</span>
              </button>
            </div>
          </form>
        )}

        {/* Mode 3: Cari Lagu Online */}
        {sourceMode === 'search' && (
          <div className="flex flex-col gap-3 pt-1">
            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari lagu online (contoh: jazz piano, acoustic chill, lagu batak)..."
                className="flex-1 px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-body-sm"
              />
              <button
                type="submit"
                disabled={isSearching}
                className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-body text-label-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-60 shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {isSearching ? 'hourglass_top' : 'search'}
                </span>
                <span>{isSearching ? 'Mencari...' : 'Cari Link Lagu'}</span>
              </button>
            </form>

            {searchError && (
              <p className="font-body text-label-sm text-light-error">{searchError}</p>
            )}

            {searchResults.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
                {searchResults.map((item, idx) => (
                  <div
                    key={`${item.audioUrl}-${idx}`}
                    className="flex items-center gap-2.5 p-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/50"
                  >
                    <div className="w-10 h-10 rounded overflow-hidden bg-light-surface-container-high shrink-0 flex items-center justify-center">
                      {item.coverUrl ? (
                        <img src={item.coverUrl} alt={item.title} className="w-full h-full object-cover" />
                      ) : (
                        <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                          audio_file
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-body text-label-sm font-semibold text-light-on-surface truncate">
                        {item.title}
                      </p>
                      <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                        {item.artist} · {item.format.toUpperCase()}
                        {item.duration ? ` · ${item.duration}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const added = addSong({
                          title: item.title,
                          artist: item.artist,
                          audioUrl: item.audioUrl,
                          coverUrl: item.coverUrl,
                          duration: item.duration,
                          genre: item.genre || 'Musik',
                          addedBy: 'admin',
                        });
                        if (added) showToast(`"${added.title}" masuk playlist`);
                      }}
                      className="px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-[11px] shrink-0"
                    >
                      + Tambah
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Existing Playlist Manager */}
      <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-body text-title-sm font-semibold text-light-on-surface">
            Daftar Lagu Tersimpan ({filteredSongs.length} / {songs.length})
          </h3>
          <input
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Cari judul, artis, format..."
            className="w-full sm:w-64 px-3 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-body-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['Semua', 'Indonesia', 'Barat', 'Lokal', 'Lainnya'] as const).map((cat) => {
            const count = songs.filter((s) => {
              if (cat === 'Semua') return true;
              if (cat === 'Lokal') return SAFE_UPLOADED_SONG_PATH_RE.test(s.audioUrl);
              if (cat === 'Lainnya') return !['indonesia', 'barat'].includes((s.genre || '').toLowerCase());
              return (s.genre || '').toLowerCase() === cat.toLowerCase();
            }).length;
            const active = filterGenre === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterGenre(cat)}
                className={`px-2.5 py-1 rounded-full font-body text-[11px] transition-colors ${
                  active
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'bg-light-surface-container-high text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {cat === 'Lokal' ? 'File Upload' : cat} ({count})
              </button>
            );
          })}
        </div>

        {filteredSongs.length === 0 ? (
          <p className="font-body text-body-sm text-light-on-surface-variant py-6 text-center">
            {songs.length === 0
              ? 'Belum ada lagu di playlist. Upload file audio, tambahkan link URL, atau cari lagu di atas.'
              : 'Tidak ada lagu yang cocok dengan filter.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[560px] overflow-y-auto pr-1">
            {filteredSongs.map((song) => {
              const isCurrent = activeSong?.id === song.id;
              const isUploaded = SAFE_UPLOADED_SONG_PATH_RE.test(song.audioUrl);
              const isEditing = editingSongId === song.id;
              return (
                <article
                  key={song.id}
                  className="p-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/50 flex flex-col gap-2"
                >
                  {isEditing ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editDraft.title}
                        onChange={(e) => setEditDraft((d) => ({ ...d, title: e.target.value }))}
                        placeholder="Judul lagu"
                        className="px-2.5 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant/70 font-body text-body-sm"
                      />
                      <input
                        type="text"
                        value={editDraft.artist}
                        onChange={(e) => setEditDraft((d) => ({ ...d, artist: e.target.value }))}
                        placeholder="Artis"
                        className="px-2.5 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant/70 font-body text-body-sm"
                      />
                      <select
                        value={editDraft.genre}
                        onChange={(e) => setEditDraft((d) => ({ ...d, genre: e.target.value }))}
                        className="px-2.5 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant/70 font-body text-body-sm"
                      >
                        {GENRE_PRESETS.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={editDraft.duration}
                        onChange={(e) => setEditDraft((d) => ({ ...d, duration: e.target.value }))}
                        placeholder="Durasi (mis 3:45)"
                        className="px-2.5 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant/70 font-body text-body-sm"
                      />
                      <input
                        type="text"
                        value={editDraft.audioUrl}
                        onChange={(e) => setEditDraft((d) => ({ ...d, audioUrl: e.target.value }))}
                        placeholder="URL Audio / /uploads/songs/..."
                        className="sm:col-span-2 px-2.5 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant/70 font-body text-[12px]"
                      />
                      <div className="sm:col-span-2 flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingSongId(null)}
                          className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-[11px]"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEdit(song.id)}
                          className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-[11px]"
                        >
                          Simpan
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => (isCurrent ? toggleSongPlay() : playSong(song))}
                        aria-label={isCurrent && isSongPlaying ? `Jeda ${song.title}` : `Putar ${song.title}`}
                        className="w-10 h-10 rounded-lg bg-light-primary text-light-on-primary flex items-center justify-center shrink-0"
                      >
                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                          {isCurrent && isSongPlaying ? 'pause' : 'play_arrow'}
                        </span>
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="font-body text-body-sm font-semibold text-light-on-surface truncate">
                          {song.title}
                        </p>
                        <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                          {song.artist}
                          {song.duration ? ` · ${song.duration}` : ''}
                        </p>
                        <div className="flex flex-wrap items-center gap-1 mt-0.5">
                          <span className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-mono text-[10px] uppercase text-light-on-surface-variant">
                            {(song.format || 'audio').toUpperCase()}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] ${
                              isUploaded
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-sky-100 text-sky-800'
                            }`}
                          >
                            {isUploaded ? 'File Upload' : 'Link URL'}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-light-primary/10 text-light-primary text-[10px]">
                            {song.genre || 'Musik'}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(song)}
                          aria-label={`Edit ${song.title}`}
                          className="px-2 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-[11px]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSongPublished(song.id)}
                          className={`px-2 py-0.5 rounded-full font-body text-[11px] ${
                            song.published
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-light-surface-container-high text-light-on-surface-variant'
                          }`}
                        >
                          {song.published ? 'Tayang' : 'Draf'}
                        </button>
                        {confirmDeleteId === song.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                deleteSong(song.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-0.5 rounded-full bg-light-error text-light-on-error font-body text-[11px]"
                            >
                              Ya
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-[11px]"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(song.id)}
                            className="px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-[11px]"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
