/**
 * Helpers for parsing, embedding, and fetching thumbnails from YouTube URLs or IDs.
 */

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export function extractYouTubeVideoId(rawInput?: string | null): string | null {
  if (!rawInput) return null;
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(withProtocol);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');

    if (host === 'youtu.be') {
      const seg = url.pathname.split('/').filter(Boolean)[0];
      return seg && YOUTUBE_ID_REGEX.test(seg) ? seg : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const vParam = url.searchParams.get('v');
      if (vParam && YOUTUBE_ID_REGEX.test(vParam)) {
        return vParam;
      }

      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(parts[0])) {
        const candidate = parts[1];
        return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function extractYouTubePlaylistId(rawInput?: string | null): string | null {
  if (!rawInput) return null;
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(withProtocol);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com' ||
      host === 'youtu.be'
    ) {
      const listParam = url.searchParams.get('list')?.trim();
      if (listParam && /^[a-zA-Z0-9_-]{10,80}$/.test(listParam)) {
        return listParam;
      }
    }
  } catch {
    const m = trimmed.match(/[?&]list=([a-zA-Z0-9_-]{10,80})/);
    if (m?.[1]) return m[1];
  }

  return null;
}

export function isYouTubeUrl(rawInput?: string | null): boolean {
  return Boolean(extractYouTubeVideoId(rawInput) || extractYouTubePlaylistId(rawInput));
}

export function toYouTubeEmbedUrl(
  rawInput?: string | null,
  autoPlay = false,
  mute = false
): string | null {
  const id = extractYouTubeVideoId(rawInput);
  const playlistId = extractYouTubePlaylistId(rawInput);
  if (!id && !playlistId) return null;
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    enablejsapi: '1',
  });
  if (autoPlay) {
    params.set('autoplay', '1');
  }
  if (mute) {
    params.set('mute', '1');
  } else {
    params.set('mute', '0');
  }
  if (playlistId && !id) {
    params.set('listType', 'playlist');
    params.set('list', playlistId);
    params.set('loop', '1');
  } else if (playlistId) {
    params.set('list', playlistId);
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    params.set('origin', window.location.origin);
  }
  const basePath = id
    ? `https://www.youtube.com/embed/${id}`
    : 'https://www.youtube.com/embed/videoseries';
  return `${basePath}?${params.toString()}`;
}

export function toYouTubeThumbnailUrl(rawInput?: string | null): string | null {
  const id = extractYouTubeVideoId(rawInput);
  if (!id) return null;
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}
