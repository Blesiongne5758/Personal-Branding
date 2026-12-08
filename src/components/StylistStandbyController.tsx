import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { formatRp } from '../data/initialData';
import { matchRecommendedProducts } from '../lib/productRecommendationMatcher';
import { formatStyleProfileContext, loadSavedStyleProfile } from '../lib/styleProfile';
import { Product } from '../types/atelier';
import { getFrameScaleClass } from '../utils/imageTransform';
import { parseStylistVoiceCommand } from '../utils/voiceCommands';
import { AtelierImage } from './AtelierImage';

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  0: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<BrowserSpeechRecognitionResult>;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/[*_`#>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP_STANDBY_PATTERN =
  /\b(matikan|nonaktifkan|hentikan|berhenti|tutup|stop)\s+(mode\s+)?standby\b|\bstandby\s+(off|mati)\b/i;

export function StylistStandbyController() {
  const {
    aiStandbyActive,
    setAiStandbyActive,
    aiSettings,
    products,
    preloved,
    trips,
    movies,
    paymentSettings,
    navigate,
    addComment,
    addToCart,
    showToast,
  } = useAtelier();

  const [standbyPhase, setStandbyPhase] = useState<'listening' | 'thinking' | 'speaking' | 'unsupported' | 'denied'>('listening');
  const [interimText, setInterimText] = useState('');
  const [lastHeardText, setLastHeardText] = useState('');
  const [lastReplyText, setLastReplyText] = useState('');
  const [matchedProducts, setMatchedProducts] = useState<Product[]>([]);
  const [minimized, setMinimized] = useState(false);

  const activeRef = useRef(aiStandbyActive);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const isSpeakingRef = useRef(false);
  const isProcessingRef = useRef(false);
  const fatalErrorRef = useRef(false);
  const processedIdxRef = useRef(0);
  const historyRef = useRef<{ role: 'user' | 'assistant'; text: string }[]>([]);

  useEffect(() => {
    activeRef.current = aiStandbyActive;
  }, [aiStandbyActive]);

  const catalogSummary = useMemo(() => {
    if (!aiSettings.includeCatalogContext) return '';

    const activeProducts = products
      .filter((p) => p.active)
      .slice(0, 24)
      .map(
        (p) =>
          `- ${p.name} (${p.catLabel} / ${p.sub}) | ${formatRp(p.price)} | ${
            p.availability === 'preorder' ? 'Pre-Order' : 'Ready Stock'
          } (Stok: ${p.stock})`
      );

    const activePreloved = preloved
      .filter((p) => !p.sold)
      .slice(0, 10)
      .map((p) => `- ${p.name} (${p.cat}, ${p.cond}) | ${formatRp(p.price)}`);

    const tripLines = trips.map(
      (t) =>
        `- ${t.dest} (${t.dates}, Tutup PO: ${t.closePo}, Tiba: ${t.eta}, Fee: ${formatRp(
          t.fee
        )}, Status: ${t.open ? 'Open PO' : 'Segera'})`
    );

    return [
      'PRODUK ETALASE:',
      ...activeProducts,
      '',
      'KOLEKSI PRELOVED TERSEDIA:',
      ...activePreloved,
      '',
      'JADWAL JASTIP:',
      ...tripLines,
      '',
      `PEMBAYARAN: Transfer Bank ${paymentSettings.bankName} atau QRIS (${paymentSettings.rekHolder}). Kode promo: BUNAWAN10 (diskon 10%). Private Fitting Booking DP Rp 150.000.`,
    ].join('\n');
  }, [aiSettings.includeCatalogContext, paymentSettings.bankName, paymentSettings.rekHolder, preloved, products, trips]);

  const stopRecognitionOnly = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // ignore stop errors
      }
    }
  }, []);

  const startRecognitionRef = useRef<() => void>(() => {});

  const speakStandbyReply = useCallback(
    (rawText: string, onDone?: () => void) => {
      const clean = cleanTextForSpeech(rawText);
      if (!clean || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        onDone?.();
        return;
      }

      isSpeakingRef.current = true;
      setStandbyPhase('speaking');
      stopRecognitionOnly();

      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = 'id-ID';
        utter.rate = 1.02;

        const finish = () => {
          isSpeakingRef.current = false;
          onDone?.();
          if (activeRef.current && !fatalErrorRef.current) {
            setStandbyPhase('listening');
            restartTimerRef.current = window.setTimeout(() => {
              startRecognitionRef.current();
            }, 320);
          }
        };

        utter.onend = finish;
        utter.onerror = finish;
        window.speechSynthesis.speak(utter);
      } catch {
        isSpeakingRef.current = false;
        onDone?.();
      }
    },
    [stopRecognitionOnly]
  );

  const handleSpokenUtterance = useCallback(
    async (utterance: string) => {
      const clean = utterance.trim();
      if (!clean || isProcessingRef.current || !activeRef.current) return;

      isProcessingRef.current = true;
      setLastHeardText(clean);
      setInterimText('');

      try {
        if (STOP_STANDBY_PATTERN.test(clean)) {
          setLastReplyText('Mode Standby AI Stylist dimatikan.');
          setAiStandbyActive(false);
          return;
        }

        const voiceCmd = parseStylistVoiceCommand(clean, { products, movies, preloved, trips });
        if (voiceCmd) {
          if (voiceCmd.kind === 'add-comment') {
            addComment(voiceCmd.showcaseKey, voiceCmd.authorName, voiceCmd.commentText);
            showToast('Komentar suara dipublikasikan');
          }
          if (voiceCmd.kind === 'search-product' && voiceCmd.matchedProductIds) {
            const hits = products.filter((p) => voiceCmd.matchedProductIds?.includes(p.id));
            setMatchedProducts(hits.slice(0, 2));
          } else {
            setMatchedProducts([]);
          }
          const stayInHud =
            voiceCmd.kind === 'search-product' && Boolean(voiceCmd.preferInlinePreview);
          if (!stayInHud) {
            navigate(voiceCmd.screen, voiceCmd.params);
          }
          setLastReplyText(voiceCmd.replyText);
          speakStandbyReply(voiceCmd.replyText);
          return;
        }

        setStandbyPhase('thinking');
        stopRecognitionOnly();

        const profileCtx = formatStyleProfileContext(loadSavedStyleProfile());
        const effectiveSystemPrompt = [aiSettings.systemPrompt, profileCtx].filter(Boolean).join('\n');

        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: [...historyRef.current.slice(-6), { role: 'user', text: clean }],
            settings: {
              assistantName: aiSettings.assistantName,
              model: aiSettings.model,
              thinkingLevel: aiSettings.thinkingLevel,
              personaTone: aiSettings.personaTone,
              systemPrompt: effectiveSystemPrompt,
              includeCatalogContext: aiSettings.includeCatalogContext,
            },
            catalogSummary,
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          reply?: string;
          error?: string;
        };

        const replyText =
          data.reply?.trim() ||
          data.error ||
          'Maaf, silakan ulangi pertanyaan Anda seputar fashion, pastry, jewelry, food, travelling, atau produk Bunawan Atelier.';

        const prodMatch = matchRecommendedProducts(clean, replyText, products, preloved, 2);
        setMatchedProducts(
          prodMatch.productIds.length > 0
            ? products.filter((p) => prodMatch.productIds.includes(p.id)).slice(0, 2)
            : []
        );

        historyRef.current = [
          ...historyRef.current.slice(-5),
          { role: 'user', text: clean },
          { role: 'assistant', text: replyText },
        ];
        setLastReplyText(replyText);
        speakStandbyReply(replyText);
      } catch {
        const fallback = 'Koneksi sedang sibuk. Silakan ucapkan pertanyaan Anda kembali.';
        setLastReplyText(fallback);
        speakStandbyReply(fallback);
      } finally {
        isProcessingRef.current = false;
      }
    },
    [
      addComment,
      aiSettings.assistantName,
      aiSettings.includeCatalogContext,
      aiSettings.model,
      aiSettings.personaTone,
      aiSettings.systemPrompt,
      aiSettings.thinkingLevel,
      catalogSummary,
      movies,
      navigate,
      preloved,
      products,
      setAiStandbyActive,
      showToast,
      speakStandbyReply,
      stopRecognitionOnly,
      trips,
    ]
  );

  const startRecognition = useCallback(() => {
    if (!activeRef.current || isSpeakingRef.current || isProcessingRef.current || fatalErrorRef.current) {
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      fatalErrorRef.current = true;
      setStandbyPhase('unsupported');
      return;
    }

    stopRecognitionOnly();
    processedIdxRef.current = 0;

    try {
      const recognition = new Ctor();
      recognition.lang = 'id-ID';
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event) => {
        if (!activeRef.current || isSpeakingRef.current || isProcessingRef.current) return;

        let interim = '';
        let newlyFinal = '';

        for (let i = Math.max(event.resultIndex, processedIdxRef.current); i < event.results.length; i++) {
          const item = event.results[i];
          const text = item?.[0]?.transcript || '';
          if (item?.isFinal) {
            newlyFinal += ` ${text}`;
            processedIdxRef.current = i + 1;
          } else {
            interim += ` ${text}`;
          }
        }

        setInterimText(interim.trim());

        const finalClean = newlyFinal.trim();
        if (finalClean) {
          void handleSpokenUtterance(finalClean);
        }
      };

      recognition.onerror = (evt) => {
        if (evt.error === 'not-allowed' || evt.error === 'service-not-allowed') {
          fatalErrorRef.current = true;
          setStandbyPhase('denied');
          showToast('Izin mikrofon diperlukan untuk mode Standby suara');
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        if (
          activeRef.current &&
          !isSpeakingRef.current &&
          !isProcessingRef.current &&
          !fatalErrorRef.current
        ) {
          restartTimerRef.current = window.setTimeout(() => {
            startRecognitionRef.current();
          }, 350);
        }
      };

      recognitionRef.current = recognition;
      setStandbyPhase('listening');
      recognition.start();
    } catch {
      if (activeRef.current && !fatalErrorRef.current) {
        restartTimerRef.current = window.setTimeout(() => {
          startRecognitionRef.current();
        }, 700);
      }
    }
  }, [handleSpokenUtterance, showToast, stopRecognitionOnly]);

  useEffect(() => {
    startRecognitionRef.current = startRecognition;
  }, [startRecognition]);

  useEffect(() => {
    if (!aiStandbyActive || !aiSettings.enabled) {
      fatalErrorRef.current = false;
      isSpeakingRef.current = false;
      isProcessingRef.current = false;
      stopRecognitionOnly();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setInterimText('');
      return;
    }

    fatalErrorRef.current = false;
    setMinimized(false);
    setStandbyPhase('listening');
    setLastReplyText(
      'Mode Standby aktif. Silakan beri perintah halaman atau tanya seputar fashion, pastry, jewelry, food & travelling.'
    );
    startRecognition();

    return () => {
      stopRecognitionOnly();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [aiSettings.enabled, aiStandbyActive, startRecognition, stopRecognitionOnly]);

  if (!aiStandbyActive || !aiSettings.enabled) return null;

  const statusLabel =
    standbyPhase === 'denied'
      ? 'Izin mikrofon ditolak'
      : standbyPhase === 'unsupported'
        ? 'Suara browser belum didukung'
        : standbyPhase === 'thinking'
          ? 'Memproses perintah & jawaban...'
          : standbyPhase === 'speaking'
            ? 'Menjawab lewat suara...'
            : 'Standby · Mendengarkan perintah...';

  return (
    <aside
      aria-label="Status Mode Standby AI Stylist"
      className="fixed bottom-[98px] md:bottom-5 right-3 left-3 md:left-auto md:w-[360px] z-[60] pointer-events-auto"
    >
      <div className="rounded-2xl bg-glass-surface/95 text-on-glass-surface border border-champagne-cream/60 backdrop-blur-lg shadow-2xl overflow-hidden">
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-light-primary-container/35 border-b border-champagne-cream/25">
          <div className="flex items-center gap-2 min-w-0">
            <span className="relative flex h-3 w-3 shrink-0">
              {standbyPhase === 'listening' && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              )}
              <span
                className={`relative inline-flex rounded-full h-3 w-3 ${
                  standbyPhase === 'denied' || standbyPhase === 'unsupported'
                    ? 'bg-rose-400'
                    : standbyPhase === 'speaking'
                      ? 'bg-champagne-cream'
                      : standbyPhase === 'thinking'
                        ? 'bg-amber-300'
                        : 'bg-emerald-400'
                }`}
              />
            </span>
            <div className="min-w-0">
              <p className="font-body text-label-sm font-semibold text-champagne-cream truncate">
                {aiSettings.assistantName} Standby
              </p>
              <p className="font-body text-[11px] text-on-glass-surface/85 truncate">{statusLabel}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setMinimized((m) => !m)}
              aria-label={minimized ? 'Perluas panel Standby' : 'Kecilkan panel Standby'}
              className="w-7 h-7 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 flex items-center justify-center text-on-glass-surface transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {minimized ? 'expand_less' : 'expand_more'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setAiStandbyActive(false)}
              aria-label="Matikan Mode Standby AI Stylist"
              className="px-2.5 py-1 rounded-full bg-rose-500/85 hover:bg-rose-500 text-white font-body text-[11px] font-medium transition-colors"
            >
              Matikan
            </button>
          </div>
        </div>

        {!minimized && (
          <div className="px-3.5 py-2.5 flex flex-col gap-2">
            {(interimText || lastHeardText) && (
              <div className="rounded-xl bg-on-glass-surface/10 px-2.5 py-1.5 border border-on-glass-surface/15">
                <p className="font-body text-[10px] uppercase tracking-wider text-champagne-cream/80">
                  {interimText ? 'Sedang didengar' : 'Ucapan terakhir'}
                </p>
                <p className="font-body text-label-sm text-on-glass-surface line-clamp-2">
                  “{interimText || lastHeardText}”
                </p>
              </div>
            )}

            {lastReplyText && (
              <p className="font-body text-label-sm text-on-glass-surface/90 leading-snug line-clamp-3">
                {lastReplyText}
              </p>
            )}

            {matchedProducts.length > 0 && (
              <div className="flex flex-col gap-1.5">
                {matchedProducts.map((prod) => (
                  <div
                    key={prod.id}
                    className="rounded-xl bg-on-glass-surface/10 border border-champagne-cream/30 p-2 flex items-center gap-2"
                  >
                    <div className="w-11 h-11 rounded-lg shrink-0 bg-glass-surface border border-champagne-cream/30 flex items-center justify-center p-0.5 overflow-hidden">
                      <AtelierImage
                        src={prod.img}
                        alt={prod.name}
                        className={`${getFrameScaleClass(prod.photoScaleMode)} rounded`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-body text-[11px] font-semibold text-on-glass-surface truncate">
                        {prod.name}
                      </p>
                      <p className="font-mono text-[10px] tabular-nums text-champagne-cream">
                        {formatRp(prod.price)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate('detail', { productId: prod.id })}
                        className="px-2 py-1 rounded-md bg-champagne-cream text-on-champagne-cream font-body text-[10px] font-semibold"
                      >
                        Lihat
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          addToCart({
                            productId: prod.id,
                            name: prod.name,
                            variant: prod.variants[0] || 'Standard',
                            price: prod.price,
                            qty: 1,
                            img: prod.img,
                          });
                          showToast(`${prod.name} masuk keranjang`);
                        }}
                        aria-label={`Tambah ${prod.name} ke keranjang`}
                        className="px-2 py-1 rounded-md bg-on-glass-surface/20 text-on-glass-surface font-body text-[10px] font-semibold"
                      >
                        +Tas
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="font-body text-[10px] text-champagne-cream/85 truncate">
                Topik: Fashion · Pastry · Jewelry · Food · Travel
              </span>
              <button
                type="button"
                onClick={() => navigate('ai-assistant')}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[11px] font-semibold hover:opacity-90"
              >
                <span>Buka Chat</span>
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                  open_in_new
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
