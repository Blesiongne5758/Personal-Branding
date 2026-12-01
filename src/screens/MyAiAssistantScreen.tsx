import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { useAtelier } from '../context/AtelierContext';
import { formatRp } from '../data/initialData';
import { AiChatMessage } from '../types/atelier';

function formatNowTime(): string {
  const now = new Date();
  return now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export function MyAiAssistantScreen() {
  const {
    goBack,
    navigate,
    aiSettings,
    products,
    preloved,
    trips,
    paymentSettings,
    showToast,
  } = useAtelier();

  const [messages, setMessages] = useState<AiChatMessage[]>(() => [
    {
      id: 'welcome-msg',
      role: 'assistant',
      text: aiSettings.welcomeMessage,
      time: formatNowTime(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollBottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome-msg') {
        return [{ ...prev[0], text: aiSettings.welcomeMessage }];
      }
      return prev;
    });
  }, [aiSettings.welcomeMessage]);

  useEffect(() => {
    scrollBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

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
      `PEMBAYARAN: Transfer Bank ${paymentSettings.bankName} atau QRIS (${paymentSettings.rekHolder}). Kode promo: AURELIA10 (diskon 10%). Private Fitting Booking DP Rp 150.000.`,
    ].join('\n');
  }, [aiSettings.includeCatalogContext, products, preloved, trips, paymentSettings]);

  const sendMessage = async (textOverride?: string) => {
    const clean = (textOverride ?? input).trim();
    if (!clean || loading || !aiSettings.enabled) return;

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
      time: formatNowTime(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!textOverride) setInput('');
    setLoading(true);

    try {
      const apiMessages = nextMessages
        .filter((m) => m.id !== 'welcome-msg' && !m.error)
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: apiMessages,
          settings: {
            assistantName: aiSettings.assistantName,
            model: aiSettings.model,
            thinkingLevel: aiSettings.thinkingLevel,
            personaTone: aiSettings.personaTone,
            systemPrompt: aiSettings.systemPrompt,
            includeCatalogContext: aiSettings.includeCatalogContext,
          },
          catalogSummary,
        }),
      });

      const data = (await res.json()) as { reply?: string; modelUsed?: string; error?: string };

      const replyText = data.reply;
      if (!res.ok || !replyText) {
        const errText =
          data.error || 'Terjadi kendala saat menghubungi layanan My AI Assistant.';
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            text: errText,
            time: formatNowTime(),
            error: true,
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          time: formatNowTime(),
          modelUsed: data.modelUsed,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: 'Koneksi ke server AI terputus. Pastikan server berjalan dan periksa jaringan Anda.',
          time: formatNowTime(),
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleClearChat = () => {
    setMessages([
      {
        id: 'welcome-msg',
        role: 'assistant',
        text: aiSettings.welcomeMessage,
        time: formatNowTime(),
      },
    ]);
    showToast('Percakapan AI dimulai ulang');
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // clipboard fallback
    }
  };

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header (Mobile) */}
      <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-7xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => goBack('home')}
              aria-label="Kembali"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary truncate">
                {aiSettings.tagline}
              </p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                {aiSettings.assistantName}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClearChat}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0 hover:opacity-90 transition-opacity"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              refresh
            </span>
            <span>Chat Baru</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-3 md:pt-6 pb-32 md:pb-12 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5 lg:gap-8 items-start">
        {/* Left Sidebar: Assistant Identity & Quick Prompts */}
        <aside className="md:col-span-5 lg:col-span-4 flex flex-col gap-3.5">
          <section className="rounded-xl bg-glass-surface text-on-glass-surface p-4 shadow-md flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-champagne-cream text-on-champagne-cream flex items-center justify-center shrink-0 shadow-md">
                <span
                  className="material-symbols-outlined material-symbols-filled text-[22px]"
                  aria-hidden="true"
                >
                  auto_awesome
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="font-body text-title-md text-on-glass-surface truncate">
                  {aiSettings.assistantName}
                </h2>
                <p className="font-body text-label-sm text-champagne-cream truncate">
                  {aiSettings.model === 'gemini-3.1-flash-lite'
                    ? 'Gemini 3.1 Flash Lite · Cepat'
                    : 'Gemini 4 Hydrogen · Cerdas'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-0.5 rounded-full bg-on-glass-surface/15 text-on-glass-surface font-body text-label-sm">
                {aiSettings.includeCatalogContext ? 'Sinkron Katalog Live' : 'Mode Umum'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
                {aiSettings.enabled ? 'Aktif' : 'Nonaktif'}
              </span>
            </div>
          </section>

          {/* Quick Prompts */}
          {aiSettings.enabled && aiSettings.quickPrompts.length > 0 && (
            <section
              aria-label="Pertanyaan Cepat"
              className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-3.5 flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-body text-title-md text-light-on-surface">
                  Saran Pertanyaan Cepat
                </h2>
                <span className="font-body text-label-sm text-light-primary">Ketuk tanya</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {aiSettings.quickPrompts.map((prompt, idx) => (
                  <button
                    key={`${idx}-${prompt}`}
                    type="button"
                    disabled={loading}
                    onClick={() => sendMessage(prompt)}
                    className="text-left px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 hover:border-light-primary font-body text-label-sm text-light-on-surface transition-colors flex items-center justify-between gap-2 disabled:opacity-60"
                  >
                    <span className="leading-snug">{prompt}</span>
                    <span
                      className="material-symbols-outlined text-[15px] text-light-primary shrink-0"
                      aria-hidden="true"
                    >
                      send
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Direct Store Shortcuts */}
          <section className="hidden md:flex flex-col gap-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 p-3.5">
            <h2 className="font-body text-label-lg text-light-on-surface">Akses Cepat Toko</h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => navigate('etalase', { cat: 'all' })}
                className="px-3 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 hover:border-light-primary font-body text-label-sm text-light-on-surface text-left"
              >
                Semua Produk
              </button>
              <button
                type="button"
                onClick={() => navigate('preloved')}
                className="px-3 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 hover:border-light-primary font-body text-label-sm text-light-on-surface text-left"
              >
                Koleksi Preloved
              </button>
              <button
                type="button"
                onClick={() => navigate('jastip')}
                className="px-3 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 hover:border-light-primary font-body text-label-sm text-light-on-surface text-left"
              >
                Pemesanan Jastip
              </button>
              <button
                type="button"
                onClick={() => navigate('booking')}
                className="px-3 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 hover:border-light-primary font-body text-label-sm text-light-on-surface text-left"
              >
                Private Fitting
              </button>
            </div>
          </section>
        </aside>

        {/* Right Chat Stage */}
        <section
          aria-label="Ruang Percakapan My AI Assistant"
          className="md:col-span-7 lg:col-span-8 rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 shadow-sm flex flex-col min-h-[420px] md:h-[calc(100vh-180px)] overflow-hidden"
        >
          {!aiSettings.enabled ? (
            <div className="flex-1 p-6 flex flex-col items-center justify-center text-center gap-3">
              <span className="material-symbols-outlined text-[42px] text-light-primary" aria-hidden="true">
                smart_toy
              </span>
              <h2 className="font-headline text-headline-md text-light-on-surface">
                My AI Assistant Sedang Dinonaktifkan
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
                Fitur asisten AI saat ini sedang dijeda dari pengaturan Admin. Anda tetap dapat menjelajahi katalog produk dan layanan kami.
              </p>
              <button
                type="button"
                onClick={() => navigate('etalase', { cat: 'all' })}
                className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg"
              >
                Jelajahi Produk
              </button>
            </div>
          ) : (
            <>
              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto p-3.5 md:p-5 flex flex-col gap-3">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <article
                      key={msg.id}
                      className={`flex flex-col max-w-[88%] md:max-w-[80%] ${
                        isUser ? 'self-end items-end' : 'self-start items-start'
                      }`}
                    >
                      <div
                        className={`rounded-2xl px-3.5 py-2.5 shadow-sm whitespace-pre-wrap font-body text-body-md leading-relaxed ${
                          isUser
                            ? 'bg-light-primary text-light-on-primary rounded-br-sm'
                            : msg.error
                              ? 'bg-light-error-container text-light-on-error-container border border-light-error/30 rounded-bl-sm'
                              : 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant/60 rounded-bl-sm'
                        }`}
                      >
                        {msg.text}
                      </div>
                      <div className="flex items-center gap-2 mt-1 px-1">
                        <span className="font-body text-[10px] text-light-on-surface-variant">
                          {isUser ? 'Anda' : aiSettings.assistantName} · {msg.time}
                        </span>
                        {!isUser && !msg.error && (
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.text)}
                            className="font-body text-[10px] text-light-primary hover:underline"
                          >
                            {copiedId === msg.id ? 'Tersalin' : 'Salin'}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}

                {loading && (
                  <div className="self-start flex items-center gap-2 px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-light-surface-container-lowest border border-light-outline-variant/60">
                    <span
                      className="material-symbols-outlined text-[18px] text-light-primary animate-spin"
                      aria-hidden="true"
                    >
                      progress_activity
                    </span>
                    <span className="font-body text-label-sm text-light-on-surface-variant">
                      {aiSettings.assistantName} sedang menyiapkan jawaban...
                    </span>
                  </div>
                )}

                <div ref={scrollBottomRef} />
              </div>

              {/* Input Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage();
                }}
                className="border-t border-light-outline-variant/60 bg-light-surface-container-lowest p-3 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={loading}
                  placeholder={`Tanyakan sesuatu ke ${aiSettings.assistantName}...`}
                  aria-label="Tulis pesan untuk My AI Assistant"
                  className="flex-1 min-w-0 rounded-full bg-light-surface-container-low border border-light-outline-variant px-4 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-50 shrink-0"
                >
                  <span>Kirim</span>
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    send
                  </span>
                </button>
              </form>
            </>
          )}
        </section>
      </main>

      {/* Mobile Floating Bottom Navigation Below Footer */}
      <MobileFloatingFooterDock activeScreen="ai-assistant" variant="home" />
    </div>
  );
}
