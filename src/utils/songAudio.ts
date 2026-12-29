import type { SongFormat, SongItem } from '../types/atelier';

const AUDIO_EXT_MAP: Array<[RegExp, SongFormat]> = [
  [/\.mp3(\?|$|#)/i, 'mp3'],
  [/\.m4a(\?|$|#)/i, 'm4a'],
  [/\.wav(\?|$|#)/i, 'wav'],
  [/\.ogg(\?|$|#)|\.oga(\?|$|#)/i, 'ogg'],
  [/\.aac(\?|$|#)/i, 'aac'],
  [/\.flac(\?|$|#)/i, 'flac'],
  [/\.webm(\?|$|#)|\.opus(\?|$|#)/i, 'webm'],
];

export function detectSongFormat(url: string): SongFormat {
  const clean = (url || '').trim();
  for (const [re, fmt] of AUDIO_EXT_MAP) {
    if (re.test(clean)) return fmt;
  }
  return 'stream';
}

export const SAFE_UPLOADED_SONG_PATH_RE =
  /^\/uploads\/songs\/song-\d+-[a-f0-9]{12}\.(mp3|wav|ogg|oga|m4a|aac|flac|webm|opus)$/i;

export function isSafeAudioUrl(url: string): boolean {
  const clean = (url || '').trim();
  if (!clean || clean.length > 1000) return false;
  if (SAFE_UPLOADED_SONG_PATH_RE.test(clean)) return true;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatAudioSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function normalizeSongList(raw: unknown): SongItem[] {
  if (!Array.isArray(raw)) return [];
  const out: SongItem[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const audioUrl = typeof obj.audioUrl === 'string' ? obj.audioUrl.trim() : '';
    if (!isSafeAudioUrl(audioUrl)) continue;
    const key = audioUrl.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const id = typeof obj.id === 'number' && Number.isFinite(obj.id) ? obj.id : Date.now() + out.length;
    const title =
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim().slice(0, 140)
        : 'Lagu Tanpa Judul';
    const artist =
      typeof obj.artist === 'string' && obj.artist.trim()
        ? obj.artist.trim().slice(0, 100)
        : 'Artis';
    const coverUrl =
      typeof obj.coverUrl === 'string' && /^https?:\/\//i.test(obj.coverUrl.trim())
        ? obj.coverUrl.trim().slice(0, 500)
        : undefined;
    const duration =
      typeof obj.duration === 'string' && obj.duration.trim()
        ? obj.duration.trim().slice(0, 24)
        : undefined;
    const genre =
      typeof obj.genre === 'string' && obj.genre.trim()
        ? obj.genre.trim().slice(0, 48)
        : 'Musik';
    const rawFormat = typeof obj.format === 'string' ? obj.format.toLowerCase() : '';
    const format: SongFormat = (
      ['mp3', 'm4a', 'wav', 'ogg', 'aac', 'flac', 'webm', 'stream'].includes(rawFormat)
        ? rawFormat
        : detectSongFormat(audioUrl)
    ) as SongFormat;
    out.push({
      id,
      title,
      artist,
      audioUrl,
      format,
      coverUrl,
      duration,
      genre,
      published: obj.published !== false,
      addedBy: obj.addedBy === 'admin' ? 'admin' : 'buna',
    });
    if (out.length >= 150) break;
  }
  return out;
}

export const DIRECT_AUDIO_URL_REGEX =
  /https?:\/\/[^\s"'<>]+\.(?:mp3|m4a|wav|ogg|oga|aac|flac|webm|opus)(?:\?[^\s"'<>]*)?/i;

export interface SongSearchResult {
  title: string;
  artist: string;
  audioUrl: string;
  format: SongFormat;
  coverUrl?: string;
  duration?: string;
  genre?: string;
  source: 'itunes' | 'archive';
}
