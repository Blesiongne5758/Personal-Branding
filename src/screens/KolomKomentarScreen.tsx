import React, { useEffect, useMemo, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { useAtelier } from '../context/AtelierContext';
import { formatRp, IMAGES } from '../data/initialData';

interface ShowcaseOption {
  key: string;
  type: 'Produk' | 'Jastip' | 'Preloved';
  title: string;
  price: string;
  img: string;
  targetScreen: 'detail' | 'jastip' | 'preloved';
  targetParams?: { productId?: number; tripKey?: string };
}

export function KolomKomentarScreen() {
  const {
    navigate,
    params,
    products,
    trips,
    preloved,
    commentsByItem,
    addComment,
    deleteComment,
    isAdminAuthed,
  } = useAtelier();

  const showcaseItems = useMemo<ShowcaseOption[]>(() => {
    const list: ShowcaseOption[] = [];

    products
      .filter((p) => p.showcase && p.active)
      .forEach((p) => {
        list.push({
          key: `prod-${p.id}`,
          type: 'Produk',
          title: p.name,
          price: formatRp(p.price),
          img: p.img,
          targetScreen: 'detail',
          targetParams: { productId: p.id },
        });
      });

    trips
      .filter((t) => t.showcase)
      .forEach((t) => {
        list.push({
          key: `jastip-${t.id}`,
          type: 'Jastip',
          title: `Jastip ${t.dest}`,
          price: `Fee ${formatRp(t.fee)}`,
          img: IMAGES.pony,
          targetScreen: 'jastip',
          targetParams: { tripKey: t.key },
        });
      });

    preloved
      .filter((p) => p.showcase)
      .forEach((p) => {
        list.push({
          key: `pre-${p.id}`,
          type: 'Preloved',
          title: `${p.name} (${p.cond})`,
          price: formatRp(p.price),
          img: p.img,
          targetScreen: 'preloved',
        });
      });

    if (list.length === 0 && products[0]) {
      list.push({
        key: `prod-${products[0].id}`,
        type: 'Produk',
        title: products[0].name,
        price: formatRp(products[0].price),
        img: products[0].img,
        targetScreen: 'detail',
        targetParams: { productId: products[0].id },
      });
    }
    return list;
  }, [products, trips, preloved]);

  const [activeKey, setActiveKey] = useState(
    params.showcaseKey || showcaseItems[0]?.key || 'prod-1'
  );

  useEffect(() => {
    if (params.showcaseKey) {
      setActiveKey(params.showcaseKey);
    }
  }, [params.showcaseKey]);

  const activeItem =
    showcaseItems.find((s) => s.key === activeKey) || showcaseItems[0] || null;

  const [username, setUsername] = useState('');
  const [commentText, setCommentText] = useState('');
  const [error, setError] = useState(false);
  const [moderationError, setModerationError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showCommentModal, setShowCommentModal] = useState(false);

  const activeComments = activeItem ? commentsByItem[activeItem.key] || [] : [];

  useEffect(() => {
    if (!showCommentModal) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowCommentModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showCommentModal]);

  const openCommentModal = () => {
    setError(false);
    setModerationError(null);
    setShowCommentModal(true);
  };

  const handleSend = () => {
    if (!activeItem) return;
    const u = username.trim().replace(/^@/, '');
    const t = commentText.trim();
    if (!u || !t) {
      setError(true);
      setModerationError(null);
      return;
    }
    setError(false);
    const res = addComment(activeItem.key, u, t);
    if (!res.allowed) {
      setModerationError(
        res.reason ||
          'Komentar ditahan oleh filter moderasi Balqis karena mengandung bahasa yang tidak pantas.'
      );
      return;
    }
    setModerationError(null);
    setCommentText('');
    setShowCommentModal(false);
  };

  const handleAdminDelete = async (commentId: string) => {
    if (!activeItem) return;
    setDeletingId(commentId);
    await deleteComment(activeItem.key, commentId);
    setDeletingId(null);
    setConfirmDeleteId(null);
  };

  if (!activeItem) {
    return (
      <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
        <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
          <div className="max-w-6xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center gap-2">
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
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">Interaksi Publik</p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Kolom Komentar
              </h1>
            </div>
          </div>
        </header>
        <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-12 flex flex-col items-center justify-center text-center gap-3 pb-48 md:pb-12">
          <span className="material-symbols-outlined text-[42px] text-light-primary" aria-hidden="true">
            forum
          </span>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Belum Ada Item Showcase
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Tambahkan atau aktifkan produk showcase di Admin untuk membuka kolom diskusi publik.
          </p>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg"
          >
            Kembali ke Beranda
          </button>
        </main>
        <MobileFloatingFooterDock activeScreen="komentar" variant="store" />
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header (Mobile) */}
      <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-6xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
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
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">Interaksi Publik</p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Kolom Komentar
              </h1>
            </div>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0 tabular-nums">
            {activeComments.length} Komentar
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 pt-3 md:pt-6 pb-48 md:pb-12 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5 lg:gap-8 items-start">
        <div className="md:col-span-5 flex flex-col gap-4">
        {/* TOP FRAME: Produk Showcase */}
        <section
          aria-label="Frame Produk Showcase"
          className="rounded-xl bg-glass-surface text-on-glass-surface p-3.5 shadow-md flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span
                className="material-symbols-outlined material-symbols-filled text-[16px] text-champagne-cream"
                aria-hidden="true"
              >
                auto_awesome
              </span>
              <h2 className="font-body text-title-md text-on-glass-surface">Produk Showcase</h2>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
              {activeItem.type}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <AtelierImage
              src={activeItem.img}
              alt={activeItem.title}
              className="w-20 h-20 rounded-lg object-cover border-2 border-champagne-cream shrink-0"
            />
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <h3 className="font-body text-title-md text-on-glass-surface leading-snug">
                {activeItem.title}
              </h3>
              <p className="font-body text-label-lg text-champagne-cream tabular-nums">
                {activeItem.price}
              </p>
              <button
                type="button"
                onClick={() => navigate(activeItem.targetScreen, activeItem.targetParams)}
                className="inline-flex w-fit items-center gap-1 px-3 py-1 rounded-full bg-light-primary-container text-on-glass-surface font-body text-label-sm mt-0.5 hover:opacity-95"
              >
                <span>Lihat Detail</span>
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>

          {/* Showcase Switcher Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-on-glass-surface/20">
            {showcaseItems.map((s) => {
              const isAct = s.key === activeItem.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setActiveKey(s.key)}
                  className={`shrink-0 px-2.5 py-1 rounded-full font-body text-label-sm transition-colors duration-state-change ${
                    isAct
                      ? 'bg-champagne-cream text-on-champagne-cream'
                      : 'bg-on-glass-surface/15 text-on-glass-surface hover:bg-on-glass-surface/25'
                  }`}
                >
                  {s.type}: {s.title.split(' ')[0]}
                </button>
              );
            })}
          </div>
        </section>

        {/* Action Bar: Tombol "Comment" untuk membuka form overlay */}
        <section
          aria-label="Aksi Tulis Komentar"
          className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-3.5 flex flex-col gap-3 shadow-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-body text-title-md text-light-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                  rate_review
                </span>
                <span>Bagikan Pertanyaan atau Ulasan</span>
              </p>
              <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                Tanyakan stok, ukuran, atau tinggalkan ulasan untuk {activeItem.title}.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 font-body text-[11px] text-light-primary shrink-0">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                verified_user
              </span>
              <span>Dijaga Balqis</span>
            </span>
          </div>

          <button
            type="button"
            onClick={openCommentModal}
            aria-haspopup="dialog"
            aria-expanded={showCommentModal}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg font-semibold shadow-md hover:bg-light-primary-container active:scale-[0.99] transition-all duration-state-change"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add_comment
            </span>
            <span>Comment</span>
          </button>
        </section>
        </div>

        {/* Daftar Komentar Publik */}
        <section aria-label="Daftar Komentar Publik" className="md:col-span-7 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-body text-title-md text-light-on-surface">Komentar Publik</h2>
            {isAdminAuthed && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-primary/10 border border-light-primary/30 font-body text-label-sm text-light-primary">
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  admin_panel_settings
                </span>
                <span>Moderasi Admin Aktif</span>
              </span>
            )}
          </div>
          {activeComments.length === 0 ? (
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-5 text-center flex flex-col items-center gap-3">
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Belum ada komentar untuk item ini. Jadilah yang pertama berkomentar!
              </p>
              <button
                type="button"
                onClick={openCommentModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm font-semibold hover:bg-light-primary-container transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  add_comment
                </span>
                <span>Comment</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {activeComments.map((c) => {
                const isConfirm = confirmDeleteId === c.id;
                const isDeleting = deletingId === c.id;
                return (
                  <article
                    key={c.id}
                    className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-3 shadow-sm flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-body text-label-lg text-light-primary">@{c.user}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-body text-label-sm text-light-on-surface-variant">
                          {c.time}
                        </span>
                        {isAdminAuthed &&
                          (isConfirm ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => void handleAdminDelete(c.id)}
                                className="px-2 py-0.5 rounded-full bg-light-error text-light-on-error font-body text-[11px] disabled:opacity-50"
                              >
                                {isDeleting ? 'Menghapus...' : 'Ya, Hapus'}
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
                              onClick={() => setConfirmDeleteId(c.id)}
                              aria-label={`Hapus komentar @${c.user}`}
                              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-light-error/10 text-light-error font-body text-[11px] hover:bg-light-error hover:text-light-on-error transition-colors"
                            >
                              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                delete
                              </span>
                              <span>Hapus</span>
                            </button>
                          ))}
                      </div>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface text-pretty">
                      {c.text}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Overlay Modal: Form Pengisian Komentar Publik */}
      {showCommentModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Form Pengisian Komentar Publik"
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowCommentModal(false);
            }
          }}
        >
          <div className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-light-surface text-light-on-surface border border-light-outline-variant shadow-2xl p-4 sm:p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-2 border-b border-light-outline-variant/50 pb-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-full bg-light-primary/10 text-light-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    add_comment
                  </span>
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="font-body text-[11px] font-semibold text-light-primary">
                      Kolom Komentar
                    </p>
                    <span className="inline-flex items-center gap-0.5 font-body text-[11px] text-light-primary">
                      ·
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                        verified_user
                      </span>
                      <span>Dijaga Balqis</span>
                    </span>
                  </div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Tulis Komentar
                  </h2>
                  <p className="font-body text-label-sm text-light-on-surface-variant truncate mt-0.5">
                    {activeItem.type}: {activeItem.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCommentModal(false)}
                aria-label="Tutup form komentar"
                className="w-8 h-8 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface-variant hover:text-light-primary shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex flex-col gap-3"
            >
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="comment-username"
                  className="font-body text-label-sm text-light-on-surface-variant"
                >
                  Nama Username *
                </label>
                <div className="flex items-center gap-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-2 focus-within:border-light-primary">
                  <span className="font-mono text-mono-sm text-light-primary">@</span>
                  <input
                    id="comment-username"
                    type="text"
                    autoFocus
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (moderationError) setModerationError(null);
                      if (error) setError(false);
                    }}
                    placeholder="contoh: nadia_putri"
                    className="w-full bg-transparent border-none p-0 font-body text-body-md text-light-on-surface focus:outline-none focus:ring-0"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="comment-text"
                  className="font-body text-label-sm text-light-on-surface-variant"
                >
                  Komentar Anda *
                </label>
                <textarea
                  id="comment-text"
                  rows={3}
                  value={commentText}
                  onChange={(e) => {
                    setCommentText(e.target.value);
                    if (moderationError) setModerationError(null);
                    if (error) setError(false);
                  }}
                  placeholder="Tanyakan stok, ukuran, atau beri ulasan untuk produk showcase..."
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              {error && (
                <p className="font-body text-label-sm text-light-error">
                  Mohon isi nama username dan komentar terlebih dahulu.
                </p>
              )}

              {moderationError && (
                <div
                  role="alert"
                  className="rounded-lg bg-light-error-container text-light-on-error-container border border-light-error/30 px-3 py-2 flex items-start gap-2"
                >
                  <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5" aria-hidden="true">
                    shield
                  </span>
                  <p className="font-body text-label-sm leading-snug">{moderationError}</p>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCommentModal(false)}
                  className="px-4 py-2.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm font-semibold hover:text-light-on-surface transition-colors"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg font-semibold hover:bg-light-primary-container transition-colors duration-state-change"
                >
                  Kirim Komentar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Floating Bottom Navigation Above Footer */}
      <MobileFloatingFooterDock activeScreen="komentar" variant="store" />
    </div>
  );
}
