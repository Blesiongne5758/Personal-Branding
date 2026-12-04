import React, { useEffect, useMemo, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { useAtelier } from '../context/AtelierContext';
import {
  DIARY_PHOTO_FILTERS,
  getDiaryCssFilter,
  isSafeMediaUrl,
} from '../data/initialData';
import { DiaryMediaType, DiaryPost } from '../types/atelier';
import { diaryAudioEngine, DiaryAudioState } from '../utils/diaryAudioPlayer';

export function MyDiaryScreen() {
  const { goBack, navigate, diaryPosts, diarySettings, adminProfile } = useAtelier();
  const [mediaFilter, setMediaFilter] = useState<'all' | DiaryMediaType>('all');
  const [audioState, setAudioState] = useState<DiaryAudioState>(() => diaryAudioEngine.getState());
  const [activePostAudioId, setActivePostAudioId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = diaryAudioEngine.subscribe(setAudioState);
    return () => {
      unsub();
      diaryAudioEngine.stop();
    };
  }, []);

  const publishedPosts = useMemo(
    () =>
      diaryPosts
        .filter((p) => p.published)
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)),
    [diaryPosts]
  );

  const visiblePosts = useMemo(() => {
    if (mediaFilter === 'all') return publishedPosts;
    return publishedPosts.filter((p) => p.mediaType === mediaFilter);
  }, [publishedPosts, mediaFilter]);

  const photoCount = useMemo(
    () => publishedPosts.filter((p) => p.mediaType === 'photo').length,
    [publishedPosts]
  );
  const videoCount = useMemo(
    () => publishedPosts.filter((p) => p.mediaType === 'video').length,
    [publishedPosts]
  );

  const handleTogglePostBacksound = async (post: DiaryPost) => {
    if (post.musicTrackId === 'none') return;
    if (audioState.playing && activePostAudioId === post.id) {
      diaryAudioEngine.stop();
      setActivePostAudioId(null);
      return;
    }
    setActivePostAudioId(post.id);
    await diaryAudioEngine.play(post.musicTrackId, post.customMusicUrl);
  };

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Sticky Contextual Header */}
      <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-5xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => goBack('home')}
              aria-label="Kembali"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary truncate">
                Jurnal Harian · {publishedPosts.length} Cerita
              </p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                My Diary
              </h1>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 md:px-6 pt-5 pb-48 md:pb-14 flex flex-col gap-6">
        {/* Editorial Cover */}
        <section
          aria-label="Profil Jurnal My Diary"
          className="rounded-2xl bg-gradient-to-br from-glass-surface via-[#341622] to-[#4a1e30] text-on-glass-surface p-4 sm:p-5 md:p-7 border border-champagne-cream/35 shadow-xl overflow-hidden"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <AtelierImage
              src={adminProfile.avatarUrl}
              alt={adminProfile.displayName}
              className="w-14 h-14 md:w-16 md:h-16 rounded-full object-cover border-2 border-champagne-cream/70 shrink-0 shadow-md"
            />
            <div className="min-w-0 flex-1">
              <p className="font-body text-label-sm text-champagne-cream/90 truncate">
                {adminProfile.displayName} · {adminProfile.role}
              </p>
              <h2 className="font-display italic text-headline-md md:text-display-sm text-champagne-cream mt-0.5 text-balance">
                {diarySettings.headerTitle || 'My Diary · Jurnal Harian.'}
              </h2>
              <p className="font-body text-body-md text-on-glass-surface/90 mt-1.5 leading-relaxed max-w-2xl">
                {diarySettings.headerSubtitle}
              </p>
            </div>
          </div>
        </section>

        {/* Media Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter media My Diary"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-light-surface-container-high border border-light-outline-variant/50"
          >
            {[
              { id: 'all' as const, label: `Semua (${publishedPosts.length})` },
              { id: 'photo' as const, label: `Foto (${photoCount})` },
              { id: 'video' as const, label: `Video (${videoCount})` },
            ].map((tab) => {
              const active = mediaFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMediaFilter(tab.id)}
                  className={`px-3.5 py-1.5 rounded-lg font-body text-label-sm transition-colors ${
                    active
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => navigate('etalase', { cat: 'all' })}
            className="font-body text-label-sm text-light-primary hover:underline inline-flex items-center gap-1"
          >
            <span>Jelajahi Etalase</span>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </div>

        {/* Feed Postingan Final My Diary */}
        {visiblePosts.length === 0 ? (
          <div className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant/60 p-8 text-center flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-[34px] text-light-primary/70" aria-hidden="true">
              auto_stories
            </span>
            <p className="font-headline text-title-md text-light-on-surface">
              Belum ada postingan pada kategori ini
            </p>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
              Kurator dapat mengunggah foto, video, dan cerita terbaru beserta backsound melalui Dasbor Admin.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6">
            {visiblePosts.map((post) => {
              const hasValidMedia =
                post.mediaType !== 'text' && post.mediaUrl && isSafeMediaUrl(post.mediaUrl);
              const filterMeta = DIARY_PHOTO_FILTERS.find((f) => f.id === post.filterId);
              const hasBacksound = post.musicTrackId !== 'none';
              const isThisPostSoundOn = audioState.playing && activePostAudioId === post.id;

              return (
                <article
                  key={post.id}
                  className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant/60 p-4 md:p-6 shadow-sm flex flex-col gap-4"
                >
                  {/* Author & Quiet Sound Mute/Unmute Indicator */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <AtelierImage
                        src={adminProfile.avatarUrl}
                        alt={adminProfile.displayName}
                        className="w-10 h-10 rounded-full object-cover border border-light-outline-variant shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-body text-label-lg text-light-on-surface truncate">
                          {adminProfile.displayName}
                        </p>
                        <p className="font-body text-[12px] text-light-on-surface-variant truncate">
                          {post.createdAt}
                          {post.location ? ` · ${post.location}` : ''}
                          {post.mood ? ` · ${post.mood}` : ''}
                        </p>
                      </div>
                    </div>

                    {hasBacksound && (
                      <button
                        type="button"
                        onClick={() => void handleTogglePostBacksound(post)}
                        aria-label={
                          isThisPostSoundOn
                            ? 'Matikan suara backsound postingan'
                            : 'Nyalakan suara backsound postingan'
                        }
                        title={isThisPostSoundOn ? 'Matikan suara' : 'Nyalakan suara backsound'}
                        className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors shrink-0 ${
                          isThisPostSoundOn
                            ? 'bg-light-primary text-light-on-primary border-light-primary shadow-sm'
                            : 'bg-light-surface-container-high text-light-on-surface-variant border-light-outline-variant/60 hover:text-light-primary hover:border-light-primary'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          {isThisPostSoundOn ? 'volume_up' : 'volume_off'}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Filtered Photo or Video */}
                  {hasValidMedia && post.mediaType === 'photo' && (
                    <figure className="flex flex-col gap-1.5">
                      <div className="w-full overflow-hidden rounded-xl bg-light-surface-container-high border border-light-outline-variant/40">
                        <img
                          src={post.mediaUrl}
                          alt={post.title}
                          loading="lazy"
                          style={{ filter: getDiaryCssFilter(post.filterId) }}
                          className="w-full max-h-[520px] object-cover transition-all duration-300"
                        />
                      </div>
                      {filterMeta && filterMeta.id !== 'none' && (
                        <figcaption className="font-body text-[11px] text-light-on-surface-variant">
                          Filter Foto: {filterMeta.label}
                        </figcaption>
                      )}
                    </figure>
                  )}

                  {hasValidMedia && post.mediaType === 'video' && (
                    <figure className="flex flex-col gap-1.5">
                      <div className="w-full overflow-hidden rounded-xl bg-black border border-light-outline-variant/40">
                        <video
                          src={post.mediaUrl}
                          controls
                          playsInline
                          preload="metadata"
                          style={{ filter: getDiaryCssFilter(post.filterId) }}
                          className="w-full max-h-[520px] object-contain"
                        />
                      </div>
                      {filterMeta && filterMeta.id !== 'none' && (
                        <figcaption className="font-body text-[11px] text-light-on-surface-variant">
                          Filter Video: {filterMeta.label}
                        </figcaption>
                      )}
                    </figure>
                  )}

                  {/* Headline & Story */}
                  <div className="flex flex-col gap-2">
                    <h3 className="font-headline text-title-lg md:text-headline-md text-light-on-surface text-balance">
                      {post.title}
                    </h3>
                    {post.caption && (
                      <p className="font-body text-body-md text-light-on-surface/90 leading-relaxed whitespace-pre-line">
                        {post.caption}
                      </p>
                    )}
                  </div>

                  {/* Quiet Editorial Link */}
                  <div className="pt-3 border-t border-light-outline-variant/40 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => navigate('jastip')}
                      className="font-body text-label-sm text-light-primary hover:underline inline-flex items-center gap-1"
                    >
                      <span>Lihat Jastip &amp; Kurasi</span>
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        chevron_right
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <MobileFloatingFooterDock activeScreen="my-diary" variant="home" />
    </div>
  );
}
