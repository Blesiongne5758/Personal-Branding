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
import {
  buildDiaryMediaStyle,
  clampPhotoZoom,
  getRotationTailwindClass,
} from '../utils/imageTransform';
import { subscribeBalqisUiAction } from '../utils/balqisActions';

export function MyDiaryScreen() {
  const { goBack, navigate, params, diaryPosts, diarySettings, adminProfile } = useAtelier();
  const [mediaFilter, setMediaFilter] = useState<'all' | DiaryMediaType>('all');
  const [brokenPostIds, setBrokenPostIds] = useState<Record<string, boolean>>({});
  const [lightboxPost, setLightboxPost] = useState<DiaryPost | null>(null);
  const [audioState, setAudioState] = useState<DiaryAudioState>(() => diaryAudioEngine.getState());
  const [activePostAudioId, setActivePostAudioId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = diaryAudioEngine.subscribe(setAudioState);
    return () => {
      unsub();
      diaryAudioEngine.stop();
    };
  }, []);

  useEffect(() => {
    if (!lightboxPost) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxPost(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPost]);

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

  const handleToggleDefaultBacksound = async () => {
    if (diarySettings.defaultMusicTrackId === 'none') return;
    if (audioState.playing && activePostAudioId === '__default__') {
      diaryAudioEngine.stop();
      setActivePostAudioId(null);
      return;
    }
    setActivePostAudioId('__default__');
    await diaryAudioEngine.play(
      diarySettings.defaultMusicTrackId,
      diarySettings.defaultCustomMusicUrl
    );
  };

  useEffect(() => {
    if (params.autoAction === 'play-music') {
      const track =
        diarySettings.defaultMusicTrackId !== 'none'
          ? diarySettings.defaultMusicTrackId
          : publishedPosts.find((p) => p.musicTrackId !== 'none')?.musicTrackId;
      if (track && track !== 'none') {
        setActivePostAudioId('__default__');
        void diaryAudioEngine.play(track, diarySettings.defaultCustomMusicUrl);
      }
    }
  }, [params.autoAction]);

  useEffect(() => {
    return subscribeBalqisUiAction((evt) => {
      if (evt.type !== 'diary-control') return;
      if (evt.action === 'set-filter' && evt.mediaFilter) {
        setMediaFilter(evt.mediaFilter);
      } else if (evt.action === 'stop-music') {
        diaryAudioEngine.stop();
        setActivePostAudioId(null);
      } else if (evt.action === 'toggle-music') {
        void handleToggleDefaultBacksound();
      } else if (evt.action === 'play-music') {
        const track =
          diarySettings.defaultMusicTrackId !== 'none'
            ? diarySettings.defaultMusicTrackId
            : publishedPosts.find((p) => p.musicTrackId !== 'none')?.musicTrackId;
        if (track && track !== 'none') {
          setActivePostAudioId('__default__');
          void diaryAudioEngine.play(track, diarySettings.defaultCustomMusicUrl);
        }
      }
    });
  });

  // Scale mode controlled from Admin per viewport: Mobile (<768px), Tablet (md), Desktop (lg+)
  const resolveViewportScales = (postOverride?: DiaryPost['photoScaleMode']) => ({
    mobile: postOverride || diarySettings.photoScaleMobile || 'full-frame',
    tablet: postOverride || diarySettings.photoScaleTablet || 'full-frame',
    desktop: postOverride || diarySettings.photoScaleDesktop || 'full-frame',
  });

  const buildPhotoScaleClass = (postOverride?: DiaryPost['photoScaleMode']) => {
    const scales = resolveViewportScales(postOverride);

    const mobileCls =
      scales.mobile === 'full-frame'
        ? 'w-full h-full max-w-full max-h-full object-cover rounded-none'
        : scales.mobile === 'shrink-fit'
        ? 'w-auto h-auto max-w-full max-h-full object-contain rounded-lg'
        : 'w-full h-full max-w-full max-h-full object-contain rounded-lg';

    const tabletCls =
      scales.tablet === 'full-frame'
        ? 'md:w-full md:h-full md:max-w-full md:max-h-full md:object-cover md:rounded-none'
        : scales.tablet === 'shrink-fit'
        ? 'md:w-auto md:h-auto md:max-w-full md:max-h-full md:object-contain md:rounded-lg'
        : 'md:w-full md:h-full md:max-w-full md:max-h-full md:object-contain md:rounded-lg';

    const desktopCls =
      scales.desktop === 'full-frame'
        ? 'lg:w-full lg:h-full lg:max-w-full lg:max-h-full lg:object-cover lg:rounded-none'
        : scales.desktop === 'shrink-fit'
        ? 'lg:w-auto lg:h-auto lg:max-w-full lg:max-h-full lg:object-contain lg:rounded-lg'
        : 'lg:w-full lg:h-full lg:max-w-full lg:max-h-full lg:object-contain lg:rounded-lg';

    return `${mobileCls} ${tabletCls} ${desktopCls}`;
  };

  const buildFramePaddingClass = (postOverride?: DiaryPost['photoScaleMode']) => {
    const scales = resolveViewportScales(postOverride);
    return [
      scales.mobile === 'full-frame' ? 'p-0' : 'p-2',
      scales.tablet === 'full-frame' ? 'md:p-0' : 'md:p-3',
      scales.desktop === 'full-frame' ? 'lg:p-0' : 'lg:p-4',
    ].join(' ');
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

          {diarySettings.defaultMusicTrackId !== 'none' &&
            (diarySettings.defaultMusicTrackId !== 'custom' ||
              Boolean(diarySettings.defaultCustomMusicUrl)) && (
              <button
                type="button"
                onClick={() => void handleToggleDefaultBacksound()}
                aria-label={
                  audioState.playing && activePostAudioId === '__default__'
                    ? 'Matikan backsound My Diary'
                    : 'Putar backsound My Diary'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-body text-label-sm border transition-colors whitespace-nowrap shrink-0 ${
                  audioState.playing && activePostAudioId === '__default__'
                    ? 'bg-light-primary text-light-on-primary border-light-primary shadow-sm'
                    : 'bg-light-surface-container-high text-light-on-surface border-light-outline-variant/60 hover:border-light-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  {audioState.playing && activePostAudioId === '__default__'
                    ? 'volume_up'
                    : 'music_note'}
                </span>
                <span>
                  {audioState.playing && activePostAudioId === '__default__'
                    ? 'Backsound Aktif'
                    : 'Putar Backsound'}
                </span>
              </button>
            )}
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
                  className={`px-3.5 py-1.5 rounded-lg font-body text-label-sm whitespace-nowrap shrink-0 transition-colors ${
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
            className="font-body text-label-sm text-light-primary hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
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
              const isBroken = Boolean(brokenPostIds[post.id]);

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

                  {/* Responsive Full Frame / Scale Max to Fit / Shrink to Fit Display Frame + Rotation + Admin Panning */}
                  {hasValidMedia && post.mediaType === 'photo' && (() => {
                    const scales = resolveViewportScales(post.photoScaleMode);
                    const allowPanZoom =
                      scales.mobile === 'full-frame' ||
                      scales.tablet === 'full-frame' ||
                      scales.desktop === 'full-frame';
                    const postScaleClass = buildPhotoScaleClass(post.photoScaleMode);
                    const framePaddingClass = buildFramePaddingClass(post.photoScaleMode);
                    const quarterTurn = post.rotation === 90 || post.rotation === 270;
                    const effectiveZoom = clampPhotoZoom(post.photoZoom, 100);
                    const rotClass =
                      allowPanZoom && effectiveZoom > 100
                        ? ''
                        : getRotationTailwindClass(post.rotation);
                    const mediaStyle = buildDiaryMediaStyle({
                      filterCss: getDiaryCssFilter(post.filterId),
                      rotation: post.rotation,
                      allowPanZoom,
                      offsetX: post.photoOffsetX,
                      offsetY: post.photoOffsetY,
                      zoom: effectiveZoom,
                    });
                    return (
                      <figure className="flex flex-col gap-1.5">
                        <div
                          className={`relative w-full h-[240px] sm:h-[300px] md:h-[390px] lg:h-[480px] xl:h-[520px] overflow-hidden rounded-xl bg-light-surface-container-high/80 border border-light-outline-variant/40 flex items-center justify-center ${framePaddingClass}`}
                        >
                          {isBroken ? (
                            <div
                              role="img"
                              aria-label={post.title}
                              className="w-full h-full rounded-lg bg-gradient-to-br from-glass-surface via-light-primary-container to-light-primary text-champagne-cream flex flex-col items-center justify-center gap-2 p-4 text-center"
                            >
                              <span className="material-symbols-outlined text-[32px]" aria-hidden="true">
                                photo
                              </span>
                              <span className="font-body text-label-sm">{post.title}</span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setLightboxPost(post)}
                              aria-label={`Perbesar foto ${post.title}`}
                              className="w-full h-full flex items-center justify-center cursor-zoom-in focus-visible:outline-2 focus-visible:outline-light-primary overflow-hidden"
                            >
                              <div
                                className={`flex items-center justify-center overflow-hidden ${
                                  quarterTurn
                                    ? 'h-full max-w-full max-h-full aspect-square'
                                    : 'w-full h-full'
                                }`}
                              >
                                <img
                                  src={post.mediaUrl}
                                  alt={post.title}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  draggable={false}
                                  onError={() =>
                                    setBrokenPostIds((prev) => ({ ...prev, [post.id]: true }))
                                  }
                                  style={mediaStyle}
                                  className={`${postScaleClass} ${rotClass} transition-all duration-300 pointer-events-none select-none`}
                                />
                              </div>
                            </button>
                          )}
                        </div>
                        {(filterMeta && filterMeta.id !== 'none') || !isBroken ? (
                          <figcaption className="flex flex-wrap items-center justify-between gap-2 font-body text-[11px] text-light-on-surface-variant">
                            <span>
                              {filterMeta && filterMeta.id !== 'none'
                                ? `Filter Foto: ${filterMeta.label}`
                                : ''}
                            </span>
                            {!isBroken && (
                              <button
                                type="button"
                                onClick={() => setLightboxPost(post)}
                                className="font-body text-[11px] text-light-primary hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                              >
                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                  zoom_in
                                </span>
                                <span>Lihat Penuh</span>
                              </button>
                            )}
                          </figcaption>
                        ) : null}
                      </figure>
                    );
                  })()}

                  {hasValidMedia && post.mediaType === 'video' && (
                    <figure className="flex flex-col gap-1.5">
                      <div className="w-full h-[240px] sm:h-[300px] md:h-[390px] lg:h-[480px] xl:h-[520px] overflow-hidden rounded-xl bg-black border border-light-outline-variant/40 flex items-center justify-center p-1.5 sm:p-2 md:p-3">
                        <video
                          src={post.mediaUrl}
                          controls
                          controlsList="nodownload noplaybackrate"
                          disablePictureInPicture
                          playsInline
                          preload="metadata"
                          onContextMenu={(e) => e.preventDefault()}
                          style={{ filter: getDiaryCssFilter(post.filterId) }}
                          className="w-full h-full object-contain rounded-lg select-none"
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

      {/* Fullscreen Responsive Lightbox */}
      {lightboxPost && lightboxPost.mediaUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxPost.title}
          onClick={() => setLightboxPost(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-3 sm:p-6 md:p-10"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl flex items-center justify-between gap-3 pb-3 text-white"
          >
            <div className="min-w-0">
              <p className="font-body text-[12px] text-white/70 truncate">
                {lightboxPost.createdAt}
                {lightboxPost.location ? ` · ${lightboxPost.location}` : ''}
              </p>
              <h2 className="font-headline text-title-md md:text-headline-md truncate">
                {lightboxPost.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setLightboxPost(null)}
              aria-label="Tutup tampilan penuh"
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 transition-colors"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl h-[70vh] sm:h-[74vh] md:h-[78vh] rounded-xl bg-black/60 border border-white/15 flex items-center justify-center p-2 sm:p-4 overflow-hidden"
          >
            <div
              className={`flex items-center justify-center overflow-hidden ${
                lightboxPost.rotation === 90 || lightboxPost.rotation === 270
                  ? 'h-full max-w-full max-h-full aspect-square'
                  : 'w-full h-full'
              }`}
            >
              <img
                src={lightboxPost.mediaUrl}
                alt={lightboxPost.title}
                referrerPolicy="no-referrer"
                draggable={false}
                style={{ filter: getDiaryCssFilter(lightboxPost.filterId) }}
                className={`w-full h-full object-contain rounded-lg pointer-events-none select-none ${getRotationTailwindClass(
                  lightboxPost.rotation
                )}`}
              />
            </div>
          </div>
        </div>
      )}

      <MobileFloatingFooterDock activeScreen="my-diary" variant="home" />
    </div>
  );
}
