import React, { useEffect, useRef, useState } from 'react';
const balqisAnimePortraitImg = '/assets/aistudio/file_00000000f71092119b4d0cd5cf9b28cc_5a291c8b.png';
import { useAtelier } from '../context/AtelierContext';
import { MovieItem } from '../types/atelier';
import {
  BrowserSpeechRecognition,
  getSpeechRecognitionCtor,
  SpeakBrowserHandle,
  speakWithGeminiOrBrowser,
  unlockBrowserSpeech,
} from '../utils/stylistSpeech';
import {
  extractYouTubePlaylistId,
  extractYouTubeVideoId,
  toYouTubeThumbnailUrl,
} from '../utils/youtube';

interface YouTubeCandidate {
  videoId: string;
  title: string;
  watchUrl: string;
  thumbnail: string;
  channel?: string;
  duration?: string;
}

interface BalqisHiburanWelcomeProps {
  open: boolean;
  onClose: () => void;
  onVideoAddedAndPlay: (item: MovieItem) => void;
}

const WELCOME_SPEECH_TEXT = 'Anda ingin lagu apa? Tinggal sebutkan saja ya.';

export function BalqisHiburanWelcome({
  open,
  onClose,
  onVideoAddedAndPlay,
}: BalqisHiburanWelcomeProps) {
  const {
    aiSettings,
    aiStandbyActive,
    addPublicPlaylistItem,
    showToast,
  } = useAtelier();

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [results, setResults] = useState<YouTubeCandidate[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speakingGreeting, setSpeakingGreeting] = useState(false);

  const speakHandleRef = useRef<SpeakBrowserHandle | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const greetedForOpenRef = useRef(false);
  const openRef = useRef(open);
  openRef.current = open;
  const startStandbyListeningRef = useRef<() => void>(() => {});
  const handleSearchRef = useRef<(rawInput?: string, autoPickFirst?: boolean) => Promise<void>>(
    async () => {}
  );
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const stopGreetingSpeech = () => {
    speakHandleRef.current?.cancel();
    speakHandleRef.current = null;
    setSpeakingGreeting(false);
  };

  const stopListeningOnly = () => {
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    setListening(false);
  };

  const startStandbyListening = () => {
    if (!openRef.current || aiStandbyActive || recognitionRef.current) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    setErrorMsg(null);
    const rec = new Ctor();
    rec.lang = 'id-ID';
    rec.continuous = true;
    rec.interimResults = true;
    recognitionRef.current = rec;
    setListening(true);

    let finalText = '';
    let handled = false;
    const commitSpoken = (raw: string) => {
      if (handled || !openRef.current) return;
      const spoken = raw.trim();
      if (spoken.length < 2) return;
      handled = true;
      stopListeningOnly();
      if (/^(?:tutup|batal|selesai|keluar|close|cancel|off)\b/i.test(spoken)) {
        stopGreetingSpeech();
        onCloseRef.current();
        return;
      }
      const cleaned = spoken
        .replace(
          /^(?:hai|halo|buna|balqis|balkis|permisi|tolong|carikan|cari|putarkan|putar|mainkan|play|setel|mau|ingin|lagu|video)\s+/i,
          ''
        )
        .replace(/^(?:lagu|video|musik)\s+/i, '')
        .trim();
      const searchTerm = cleaned.length >= 2 ? cleaned : spoken;
      setQuery(searchTerm);
      void handleSearchRef.current(searchTerm, true);
    };

    rec.onresult = (evt) => {
      let combined = '';
      for (let i = 0; i < evt.results.length; i++) {
        const t = evt.results[i]?.[0]?.transcript || '';
        combined += ` ${t}`;
        if (evt.results[i]?.isFinal) finalText = combined.trim();
      }
      setQuery(combined.trim());
      if (finalText.trim().length >= 2) {
        commitSpoken(finalText);
      }
    };
    rec.onerror = (evt) => {
      recognitionRef.current = null;
      setListening(false);
      if (evt.error === 'not-allowed' || evt.error === 'service-not-allowed') {
        setErrorMsg('Izin mikrofon belum aktif. Ketuk ikon mikrofon atau ketik judul lagu.');
      }
    };
    rec.onend = () => {
      recognitionRef.current = null;
      setListening(false);
      if (!handled && openRef.current && finalText.trim().length >= 2) {
        commitSpoken(finalText);
      }
    };
    try {
      rec.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
    }
  };
  startStandbyListeningRef.current = startStandbyListening;

  const playGreetingSpeech = (autoListenAfter = false) => {
    if (aiStandbyActive) return;
    stopGreetingSpeech();
    stopListeningOnly();
    const balqisVoice = aiSettings.agentProfiles?.balqis?.voiceName || 'Kore';
    const handle = speakWithGeminiOrBrowser({
      text: WELCOME_SPEECH_TEXT,
      voiceName: balqisVoice,
      persona: 'balqis',
      rate: 1.0,
      onStart: () => setSpeakingGreeting(true),
      onEnd: () => {
        speakHandleRef.current = null;
        setSpeakingGreeting(false);
        if (autoListenAfter && openRef.current && !aiStandbyActive) {
          window.setTimeout(() => {
            startStandbyListeningRef.current();
          }, 120);
        }
      },
      onPlaybackBlocked: () => {
        setSpeakingGreeting(false);
        if (autoListenAfter && openRef.current && !aiStandbyActive) {
          startStandbyListeningRef.current();
        }
      },
    });
    if (handle.supported) {
      speakHandleRef.current = handle;
    } else if (autoListenAfter && openRef.current && !aiStandbyActive) {
      startStandbyListeningRef.current();
    }
  };

  useEffect(() => {
    if (!open) {
      greetedForOpenRef.current = false;
      stopGreetingSpeech();
      stopListeningOnly();
      return;
    }

    if (!greetedForOpenRef.current && !aiStandbyActive) {
      greetedForOpenRef.current = true;
      const timer = window.setTimeout(() => {
        playGreetingSpeech(true);
      }, 150);
      return () => {
        window.clearTimeout(timer);
      };
    }
  }, [open, aiStandbyActive]);

  useEffect(() => {
    return () => {
      stopGreetingSpeech();
      stopListeningOnly();
    };
  }, []);

  const addCandidateToPublicAndPlay = async (cand: YouTubeCandidate) => {
    setAddingKey(cand.videoId);
    setErrorMsg(null);
    stopGreetingSpeech();
    try {
      const { item, duplicate } = await addPublicPlaylistItem({
        title: cand.title,
        streamUrl: cand.watchUrl,
        genre: 'Musik / Hiburan',
        duration: cand.duration || 'YouTube',
        poster: cand.thumbnail || toYouTubeThumbnailUrl(cand.watchUrl) || undefined,
        channel: cand.channel,
        desc: `Ditambahkan ke Playlist Publik Bunawan Atelier oleh Buna · ${cand.channel || 'YouTube'}`,
      });
      showToast(
        duplicate
          ? `"${item.title}" sudah ada di playlist publik — diputar otomatis`
          : `"${item.title}" masuk playlist publik & diputar otomatis (Auto-Next Aktif)`
      );
      onVideoAddedAndPlay(item);
      setQuery('');
      setResults([]);
      onClose();
    } catch {
      setErrorMsg('Maaf, belum berhasil menambahkan lagu ke playlist publik. Coba lagi sebentar.');
    } finally {
      setAddingKey(null);
    }
  };

  const handleSearch = async (rawInput?: string, autoPickFirst = false) => {
    const clean = (rawInput ?? query).trim();
    if (!clean) {
      setErrorMsg('Silakan ketik judul lagu, nama penyanyi, atau tempel tautan YouTube.');
      return;
    }

    stopGreetingSpeech();
    setErrorMsg(null);

    const directVid = extractYouTubeVideoId(clean);
    const directPid = extractYouTubePlaylistId(clean);
    if (directVid || directPid) {
      const directUrl = directVid
        ? `https://www.youtube.com/watch?v=${directVid}`
        : `https://www.youtube.com/playlist?list=${directPid}`;
      setSearching(true);
      try {
        const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(directUrl)}`);
        const data = (await res.json().catch(() => ({}))) as { items?: YouTubeCandidate[] };
        const first = data.items?.[0] || {
          videoId: directVid || directPid || `yt-${Date.now()}`,
          title: directVid ? `Video YouTube (${directVid})` : `Playlist YouTube (${directPid})`,
          watchUrl: directUrl,
          thumbnail: directVid ? `https://i.ytimg.com/vi/${directVid}/hqdefault.jpg` : '',
          channel: directVid ? 'YouTube' : 'YouTube Playlist',
          duration: directVid ? 'YouTube' : 'Playlist',
        };
        await addCandidateToPublicAndPlay(first);
      } finally {
        setSearching(false);
      }
      return;
    }

    setSearching(true);
    try {
      const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(clean)}`);
      const data = (await res.json().catch(() => ({}))) as { items?: YouTubeCandidate[]; error?: string };
      const items = Array.isArray(data.items) ? data.items : [];
      if (items.length === 0) {
        setResults([]);
        setErrorMsg(`Lagu atau video "${clean}" belum ditemukan di YouTube. Coba kata kunci lain.`);
        return;
      }
      setResults(items);
      if (autoPickFirst) {
        await addCandidateToPublicAndPlay(items[0]);
      }
    } catch {
      setErrorMsg('Pencarian YouTube sedang sibuk. Silakan coba kembali.');
    } finally {
      setSearching(false);
    }
  };

  handleSearchRef.current = handleSearch;

  const handleVoicePick = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMsg('Pengenalan suara belum tersedia di browser ini. Silakan ketik judul lagu.');
      return;
    }

    stopGreetingSpeech();
    if (listening && recognitionRef.current) {
      stopListeningOnly();
      return;
    }

    startStandbyListening();
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="balqis-hiburan-welcome-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/70 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Header with Balqis portrait */}
        <div className="p-4 sm:p-5 bg-glass-surface text-on-glass-surface flex items-start gap-3.5 relative">
          <div className="relative shrink-0">
            <img
              src={balqisAnimePortraitImg}
              alt={aiSettings.assistantName || 'Buna'}
              className={`w-16 h-16 rounded-full object-cover object-top border-2 ${
                speakingGreeting ? 'border-champagne-cream ring-2 ring-champagne-cream/60' : 'border-champagne-cream/70'
              }`}
            />
            <span
              className={`absolute bottom-0 right-0 w-4 h-4 rounded-full border-2 border-glass-surface flex items-center justify-center ${
                speakingGreeting ? 'bg-champagne-cream animate-pulse' : 'bg-emerald-400'
              }`}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0 flex-1 pr-7">
            <p className="font-body text-[11px] text-champagne-cream font-medium tracking-wide uppercase">
              {aiSettings.assistantName || 'Buna'} · Kurator Musik Publik
            </p>
            <h2
              id="balqis-hiburan-welcome-title"
              className="font-headline text-headline-md text-on-glass-surface leading-snug"
            >
              Selamat Datang di Ruang Hiburan
            </h2>
            <p className="mt-1 font-body text-label-sm text-on-glass-surface/90 leading-relaxed">
              &ldquo;{WELCOME_SPEECH_TEXT}&rdquo;
            </p>
            {(listening || aiStandbyActive) && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 font-body text-[11px] text-emerald-300 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
                <span>Mode standby mendengarkan perintah...</span>
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              stopGreetingSpeech();
              onClose();
            }}
            aria-label="Tutup sambutan Buna"
            className="w-8 h-8 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 text-on-glass-surface flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 flex flex-col gap-3 overflow-y-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSearch(query, true);
            }}
            className="flex flex-col gap-2.5"
          >
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ketik judul lagu, artis, atau link YouTube..."
                  aria-label="Cari lagu atau tempel tautan YouTube"
                  className="w-full rounded-xl bg-light-surface-container-low border border-light-outline-variant px-3.5 py-2.5 pr-10 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
                <button
                  type="button"
                  onClick={handleVoicePick}
                  aria-label={listening ? 'Hentikan suara' : 'Sebutkan judul lagu ke Balqis'}
                  title="Sebutkan judul lagu ke Balqis"
                  className={`absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                    listening
                      ? 'bg-light-error text-light-on-error animate-pulse'
                      : 'text-light-primary hover:bg-light-primary-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {listening ? 'graphic_eq' : 'mic'}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={searching || addingKey !== null}
                className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-light-primary text-light-on-primary font-body text-label-lg font-semibold hover:opacity-95 disabled:opacity-60 transition-opacity"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  playlist_add
                </span>
                <span>{searching ? 'Mencari...' : 'Tambah & Putar Otomatis'}</span>
              </button>

              <button
                type="button"
                disabled={searching || addingKey !== null}
                onClick={() => void handleSearch(query, false)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-light-surface-container-high text-light-on-surface border border-light-outline-variant font-body text-label-sm font-medium hover:bg-light-primary-container disabled:opacity-60 transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  search
                </span>
                <span>Pilih Hasil</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  unlockBrowserSpeech();
                  if (speakingGreeting) stopGreetingSpeech();
                  else playGreetingSpeech(true);
                }}
                aria-label={speakingGreeting ? 'Hentikan suara sambutan' : 'Dengarkan sapaan Balqis'}
                className="w-10 h-10 rounded-xl bg-light-surface-container-high text-light-primary border border-light-outline-variant flex items-center justify-center hover:bg-light-primary-container transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {speakingGreeting ? 'volume_off' : 'volume_up'}
                </span>
              </button>
            </div>
          </form>

          {errorMsg && (
            <p className="rounded-lg bg-light-error-container text-light-on-error-container px-3 py-2 font-body text-label-sm">
              {errorMsg}
            </p>
          )}

          {results.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="font-body text-label-sm font-semibold text-light-on-surface">
                Pilih video YouTube untuk playlist publik:
              </p>
              <div className="flex flex-col gap-2 max-h-60 overflow-y-auto pr-0.5">
                {results.map((item) => {
                  const isBusy = addingKey === item.videoId;
                  return (
                    <button
                      key={item.videoId}
                      type="button"
                      disabled={addingKey !== null}
                      onClick={() => void addCandidateToPublicAndPlay(item)}
                      className="text-left rounded-xl bg-light-surface-container-low hover:bg-light-primary-container/50 border border-light-outline-variant/60 p-2 flex items-center gap-2.5 transition-colors disabled:opacity-60"
                    >
                      <div className="w-20 h-12 rounded-lg overflow-hidden bg-black shrink-0">
                        {item.thumbnail ? (
                          <img
                            src={item.thumbnail}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white/70">
                            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                              smart_display
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-body text-label-sm font-semibold text-light-on-surface line-clamp-1">
                          {item.title}
                        </p>
                        <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                          {item.channel || 'YouTube'} · {item.duration || 'YouTube'}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-[11px] font-semibold shrink-0">
                        {isBusy ? '...' : 'Putar'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-light-outline-variant/50 flex items-center justify-between gap-2">
            <span className="font-body text-[11px] text-light-on-surface-variant flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px] text-light-primary" aria-hidden="true">
                playlist_play
              </span>
              <span>Auto-Play &amp; Auto-Next aktif otomatis</span>
            </span>
            <button
              type="button"
              onClick={() => {
                stopGreetingSpeech();
                onClose();
              }}
              className="font-body text-label-sm font-semibold text-light-primary hover:underline shrink-0"
            >
              Lihat Playlist Sekarang
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
