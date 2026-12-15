import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GoogleMapsView } from '../components/GoogleMapsView';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { useAtelier } from '../context/AtelierContext';
import { subscribeBalqisUiAction } from '../utils/balqisActions';

type GpsPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported' | 'insecure';

interface CapturedCoords {
  lat: number;
  lng: number;
  accuracy?: number;
  capturedAt: string;
  source: 'gps' | 'map';
}

interface PhotoPreviewTarget {
  mode: 'post' | 'draft';
  postId?: string;
  photoUrl: string;
  title: string;
  authorName?: string;
  createdAt?: string;
  caption?: string;
  lat?: number;
  lng?: number;
  accuracy?: number;
  coordSource?: 'gps' | 'map';
}

export function PostTripMapScreen() {
  const {
    goBack,
    navigate,
    params,
    trips,
    tripPosts,
    uploadTripPostPhoto,
    addTripPost,
    deleteTripPost,
    refreshTripPosts,
    isAdminAuthed,
    showToast,
  } = useAtelier();

  const mapSectionRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedPostId, setSelectedPostId] = useState<string | null>(params.postId || null);
  const [searchQuery, setSearchQuery] = useState('');

  // Share Your Favorite Spot overlay modal state
  const [showShareModal, setShowShareModal] = useState(false);

  // Enlarged photo preview lightbox state
  const [photoPreview, setPhotoPreview] = useState<PhotoPreviewTarget | null>(null);
  const [isPhotoZoomed, setIsPhotoZoomed] = useState(false);

  // Composer form state
  const [authorName, setAuthorName] = useState('');
  const [locationName, setLocationName] = useState('');
  const [caption, setCaption] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [coords, setCoords] = useState<CapturedCoords | null>(null);

  // GPS status
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsPermStatus, setGpsPermStatus] = useState<GpsPermissionState>('prompt');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [brokenImageUrls, setBrokenImageUrls] = useState<Record<string, boolean>>({});
  const uploadedCacheRef = useRef<{ file: File; url: string } | null>(null);

  useEffect(() => {
    void refreshTripPosts();
  }, []);

  useEffect(() => {
    if (params.postId) {
      setSelectedPostId(params.postId);
    }
    if (params.autoAction === 'open-upload') {
      setShowShareModal(true);
    }
  }, [params.postId, params.autoAction]);

  useEffect(() => {
    return subscribeBalqisUiAction((evt) => {
      if (evt.type !== 'post-trip-control') return;
      if (evt.action === 'open-upload') {
        setShowShareModal(true);
      } else if (evt.action === 'capture-gps') {
        setShowShareModal(true);
        handleCaptureGps();
      }
    });
  });

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const applyCapturedPosition = (pos: GeolocationPosition, silentToast = false) => {
    const lat = Number(pos.coords.latitude.toFixed(6));
    const lng = Number(pos.coords.longitude.toFixed(6));
    const accuracy = Number.isFinite(pos.coords.accuracy)
      ? Math.round(pos.coords.accuracy)
      : undefined;
    const capturedAt = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setGpsPermStatus('granted');
    setGpsError(null);
    setCoords({ lat, lng, accuracy, capturedAt, source: 'gps' });
    setSelectedPostId(null);
    setLocatingGps(false);
    if (!silentToast) {
      showToast('Koordinat GPS perangkat berhasil diambil');
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    if (!window.isSecureContext) {
      setGpsPermStatus('insecure');
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsPermStatus('unsupported');
      return;
    }

    let cancelled = false;
    let statusObj: PermissionStatus | null = null;

    const handlePerm = () => {
      if (cancelled || !statusObj) return;
      setGpsPermStatus(statusObj.state);
      if (statusObj.state === 'granted') {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (!cancelled) applyCapturedPosition(pos, true);
          },
          () => {},
          { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
        );
      }
    };

    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          if (cancelled) return;
          statusObj = res;
          handlePerm();
          res.addEventListener?.('change', handlePerm);
        })
        .catch(() => {
          if (!cancelled) setGpsPermStatus('prompt');
        });
    }

    return () => {
      cancelled = true;
      statusObj?.removeEventListener?.('change', handlePerm);
    };
  }, []);

  const selectedPost = useMemo(
    () => tripPosts.find((p) => p.id === selectedPostId) || null,
    [tripPosts, selectedPostId]
  );

  const visiblePosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...tripPosts].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    if (!q) return sorted;
    return sorted.filter(
      (p) =>
        p.locationName.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        p.caption.toLowerCase().includes(q)
    );
  }, [tripPosts, searchQuery]);

  const activePreviewIndex = useMemo(() => {
    if (!photoPreview || photoPreview.mode !== 'post' || !photoPreview.postId) return -1;
    return visiblePosts.findIndex((p) => p.id === photoPreview.postId);
  }, [photoPreview, visiblePosts]);

  const openPostPhotoPreview = (post: (typeof tripPosts)[number]) => {
    setIsPhotoZoomed(false);
    setPhotoPreview({
      mode: 'post',
      postId: post.id,
      photoUrl: post.photoUrl,
      title: post.locationName,
      authorName: post.authorName,
      createdAt: post.createdAt,
      caption: post.caption,
      lat: post.lat,
      lng: post.lng,
      accuracy: post.accuracy,
      coordSource: post.coordSource,
    });
  };

  const openDraftPhotoPreview = () => {
    if (!previewUrl) return;
    setIsPhotoZoomed(false);
    setPhotoPreview({
      mode: 'draft',
      photoUrl: previewUrl,
      title: locationName.trim() || 'Pratinjau Foto Spot Favorit',
      authorName: authorName.trim() || undefined,
      caption: caption.trim() || undefined,
      lat: coords?.lat,
      lng: coords?.lng,
      accuracy: coords?.accuracy,
      coordSource: coords?.source,
    });
  };

  const navigatePreviewPost = (direction: -1 | 1) => {
    if (visiblePosts.length === 0 || activePreviewIndex === -1) return;
    const nextIdx = (activePreviewIndex + direction + visiblePosts.length) % visiblePosts.length;
    openPostPhotoPreview(visiblePosts[nextIdx]);
  };

  useEffect(() => {
    if (!photoPreview && !showShareModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (photoPreview) {
          setPhotoPreview(null);
          setIsPhotoZoomed(false);
        } else if (showShareModal) {
          setShowShareModal(false);
        }
        return;
      }
      if (photoPreview && photoPreview.mode === 'post') {
        if (e.key === 'ArrowLeft') {
          navigatePreviewPost(-1);
        } else if (e.key === 'ArrowRight') {
          navigatePreviewPost(1);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [photoPreview, showShareModal, activePreviewIndex, visiblePosts]);

  const handleCaptureGps = () => {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setGpsPermStatus('insecure');
      setGpsError(
        'Akses GPS otomatis memerlukan koneksi aman (HTTPS). Anda tetap dapat mengetuk peta di belakang layar untuk mendaftarkan koordinat lokasi foto.'
      );
      return;
    }
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsPermStatus('unsupported');
      setGpsError(
        'Browser atau perangkat Anda tidak mendukung akses GPS. Silakan ketuk titik lokasi langsung pada peta.'
      );
      return;
    }

    setLocatingGps(true);
    setGpsError(null);

    const handleFailure = (err: GeolocationPositionError) => {
      setLocatingGps(false);
      if (err.code === err.PERMISSION_DENIED) {
        setGpsPermStatus('denied');
        setGpsError(
          'Izin akses lokasi GPS ditolak browser. Aktifkan izin lokasi di pengaturan perangkat Anda atau ketuk peta untuk mendaftarkan pin.'
        );
      } else if (err.code === err.POSITION_UNAVAILABLE) {
        setGpsError(
          'Sinyal GPS tidak terdeteksi (misalnya di dalam ruangan). Coba ulangi atau ketuk peta untuk menempatkan koordinat foto.'
        );
      } else if (err.code === err.TIMEOUT) {
        setGpsError(
          'Waktu deteksi GPS habis. Coba ulangi di area terbuka atau ketuk peta secara langsung untuk memilih koordinat.'
        );
      } else {
        setGpsError('Gagal membaca koordinat GPS perangkat. Ketuk peta untuk menentukan titik.');
      }
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => applyCapturedPosition(pos, false),
      (err) => {
        if (err.code === err.TIMEOUT || err.code === err.POSITION_UNAVAILABLE) {
          navigator.geolocation.getCurrentPosition(
            (pos) => applyCapturedPosition(pos, false),
            handleFailure,
            { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
          );
          return;
        }
        handleFailure(err);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handlePickMapPoint = (lat: number, lng: number) => {
    const capturedAt = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setGpsError(null);
    setSelectedPostId(null);
    setCoords({ lat, lng, capturedAt, source: 'map' });
    showToast('Titik koordinat peta dipilih! Klik "Share your Favorite Spot" untuk posting foto.');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isImage =
      file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|heic|heif)$/i.test(file.name);
    if (!isImage) {
      setSubmitError('Pilih file foto yang valid (JPG, PNG, WebP, atau GIF).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setSubmitError('Ukuran file foto maksimal 15 MB.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    uploadedCacheRef.current = null;
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setSubmitError(null);
  };

  const handleSelectPostOnMap = (postId: string) => {
    setSelectedPostId(postId);
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleNavigateToPost = (lat: number, lng: number, locationName: string) => {
    navigate('map-nav', {
      destLat: lat,
      destLng: lng,
      destName: locationName,
      navAutoStart: true,
    });
  };

  const handlePickFromMapInModal = () => {
    setShowShareModal(false);
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast('Ketuk titik lokasi di peta, lalu buka "Share your Favorite Spot".');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!authorName.trim()) {
      setSubmitError('Masukkan nama atau username Anda terlebih dahulu.');
      return;
    }
    if (!locationName.trim()) {
      setSubmitError('Masukkan nama lokasi atau kota tempat foto diambil.');
      return;
    }
    if (!selectedFile) {
      setSubmitError('Pilih atau ambil foto perjalanan Anda terlebih dahulu.');
      return;
    }
    if (!coords) {
      setSubmitError(
        'Ambil koordinat GPS perangkat atau ketuk titik lokasi pada peta terlebih dahulu.'
      );
      return;
    }

    setSubmitting(true);
    try {
      let photoUrl =
        uploadedCacheRef.current?.file === selectedFile ? uploadedCacheRef.current.url : '';
      if (!photoUrl) {
        const uploadRes = await uploadTripPostPhoto(selectedFile);
        if (!uploadRes.ok || !uploadRes.url) {
          setSubmitError(uploadRes.error || 'Gagal mengunggah foto ke server.');
          return;
        }
        photoUrl = uploadRes.url;
        uploadedCacheRef.current = { file: selectedFile, url: photoUrl };
      }

      const saveRes = await addTripPost({
        authorName: authorName.trim(),
        locationName: locationName.trim(),
        caption: caption.trim(),
        photoUrl,
        lat: coords.lat,
        lng: coords.lng,
        accuracy: coords.accuracy,
        coordSource: coords.source,
      });

      if (!saveRes.ok || !saveRes.post) {
        setSubmitError(saveRes.error || 'Gagal menyimpan postingan foto trip ke peta.');
        return;
      }

      if (previewUrl) URL.revokeObjectURL(previewUrl);
      uploadedCacheRef.current = null;
      setSelectedFile(null);
      setPreviewUrl(null);
      setLocationName('');
      setCaption('');
      setSelectedPostId(saveRes.post.id);
      setShowShareModal(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminDelete = async (postId: string) => {
    setDeletingId(postId);
    const ok = await deleteTripPost(postId);
    setDeletingId(null);
    if (ok) {
      if (selectedPostId === postId) {
        setSelectedPostId(null);
      }
      if (photoPreview?.postId === postId) {
        setPhotoPreview(null);
      }
    }
  };

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Header */}
      <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-7xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => goBack('mytrip')}
              aria-label="Kembali ke My Trip"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">
                Peta Foto &amp; Koordinat GPS Publik
              </p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Post Trip Map
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
              {tripPosts.length} Foto Pin
            </span>
            <button
              type="button"
              onClick={() => navigate('mytrip')}
              className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm hover:border-light-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                flight_takeoff
              </span>
              <span>Jadwal Trip</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-3 md:pt-6 pb-48 md:pb-12 flex flex-col gap-5">
        {/* Default Full-Width Map View + "Share your Favorite Spot" Tab Action Below Map */}
        <section
          ref={mapSectionRef}
          aria-label="Peta Default Post Trip Publik"
          className="rounded-xl bg-glass-surface text-on-glass-surface p-3.5 md:p-5 flex flex-col gap-3.5 shadow-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="material-symbols-outlined text-[19px] text-champagne-cream shrink-0"
                aria-hidden="true"
              >
                explore
              </span>
              <h2 className="font-body text-title-md text-on-glass-surface truncate">
                Peta Lokasi Foto Pengunjung
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              {selectedPostId && (
                <button
                  type="button"
                  onClick={() => setSelectedPostId(null)}
                  className="px-2.5 py-0.5 rounded-full bg-light-surface/20 text-on-glass-surface border border-white/25 font-body text-[11px] hover:bg-light-surface/30 transition-colors"
                >
                  Tampilkan Semua Pin
                </button>
              )}
              <span className="px-2.5 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
                Peta Default Aktif
              </span>
            </div>
          </div>

          <GoogleMapsView
            trips={trips}
            tripPosts={tripPosts}
            selectedTripPostId={selectedPostId}
            onSelectTripPost={(id) => setSelectedPostId(id)}
            pickPinCoords={coords ? { lat: coords.lat, lng: coords.lng } : null}
            pickPinLabel={locationName.trim() || 'Pin GPS Saya'}
            onPickLocation={handlePickMapPoint}
            heightClass="h-72 sm:h-80 md:h-[440px]"
          />

          {/* Tab / Action Bar Directly Below Map: "Share your Favorite Spot" */}
          <div className="rounded-xl bg-light-surface/95 text-light-on-surface border border-champagne-cream/50 p-3 md:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            <div className="min-w-0">
              <p className="font-body text-label-sm font-semibold text-light-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                  add_location_alt
                </span>
                <span>Punya spot belanja atau destinasi favorit?</span>
              </p>
              <p className="font-body text-[11px] text-light-on-surface-variant mt-0.5">
                {coords
                  ? `Koordinat siap (${coords.lat}, ${coords.lng}). Lanjutkan unggah foto di formulir.`
                  : 'Ketuk foto pin pada peta untuk melihat detail, atau bagikan foto & koordinat spot Anda ke peta publik.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSubmitError(null);
                  setShowShareModal(true);
                }}
                aria-haspopup="dialog"
                aria-expanded={showShareModal}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg font-semibold shadow-md hover:bg-light-primary-container active:scale-[0.99] transition-all"
              >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  add_a_photo
                </span>
                <span>Share your Favorite Spot</span>
              </button>
            </div>
          </div>

          {/* Selected Photo Marker Detail Card */}
          {selectedPost && (
            <div className="rounded-xl bg-light-surface text-light-on-surface border border-light-outline-variant p-3 flex flex-col sm:flex-row gap-3 shadow-sm">
              <button
                type="button"
                onClick={() => openPostPhotoPreview(selectedPost)}
                aria-label={`Perbesar foto ${selectedPost.locationName}`}
                className="relative w-full sm:w-40 h-40 sm:h-28 rounded-lg overflow-hidden bg-light-surface-container-low shrink-0 group cursor-zoom-in text-left"
              >
                <img
                  src={selectedPost.photoUrl}
                  alt={selectedPost.locationName}
                  draggable={false}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 pointer-events-none select-none"
                />
                <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/65 text-white font-body text-[10px] font-semibold backdrop-blur-sm">
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    zoom_in
                  </span>
                  <span>Perbesar</span>
                </span>
              </button>
              <div className="flex-1 min-w-0 flex flex-col gap-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-headline text-title-md text-light-primary truncate">
                      {selectedPost.locationName}
                    </p>
                    <p className="font-body text-label-sm text-light-on-surface-variant">
                      oleh <span className="font-semibold text-light-on-surface">@{selectedPost.authorName}</span> · {selectedPost.createdAt}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPostId(null)}
                    aria-label="Tutup pratinjau pin"
                    className="w-7 h-7 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface-variant hover:text-light-primary shrink-0"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
                {selectedPost.caption && (
                  <p className="font-body text-body-sm text-light-on-surface line-clamp-2">
                    {selectedPost.caption}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1 mt-auto">
                  <span className="px-2 py-0.5 rounded bg-light-surface-container-low font-mono text-[11px] tabular-nums text-light-on-surface-variant">
                    {selectedPost.lat.toFixed(5)}, {selectedPost.lng.toFixed(5)}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-champagne-cream/70 text-on-champagne-cream font-body text-[11px]">
                    {selectedPost.coordSource === 'gps' ? 'GPS Perangkat' : 'Pin Peta'}
                    {typeof selectedPost.accuracy === 'number' ? ` · ±${selectedPost.accuracy} m` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleNavigateToPost(
                        selectedPost.lat,
                        selectedPost.lng,
                        selectedPost.locationName
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-[11px] font-semibold hover:bg-light-primary-container transition-colors"
                  >
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      navigation
                    </span>
                    <span>Navigasi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openPostPhotoPreview(selectedPost)}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-[11px] font-semibold hover:border-light-primary transition-colors"
                  >
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      zoom_in
                    </span>
                    <span>Preview Foto</span>
                  </button>
                  <a
                    href={`https://www.google.com/maps?q=${selectedPost.lat},${selectedPost.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-primary/10 text-light-primary font-body text-[11px] font-semibold hover:bg-light-primary/20 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      open_in_new
                    </span>
                    <span>Google Maps</span>
                  </a>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Public Trip Posts Gallery */}
        <section aria-label="Galeri Foto Trip Pengunjung" className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Jejak Foto Trip Pengguna
              </h2>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Ketuk foto untuk memperbesar tampilan (Foto Preview), atau klik &ldquo;Lihat Pin&rdquo; untuk menyorot lokasinya di peta.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <span
                className="material-symbols-outlined text-[17px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari lokasi atau pengirim..."
                className="w-full pl-9 pr-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-body text-label-sm text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </div>
          </div>

          {visiblePosts.length === 0 ? (
            <div className="rounded-xl bg-light-surface-container-low border border-dashed border-light-outline-variant p-6 text-center flex flex-col items-center gap-2">
              <span
                className="material-symbols-outlined text-[34px] text-light-primary/70"
                aria-hidden="true"
              >
                map
              </span>
              <p className="font-body text-title-md text-light-on-surface">
                {tripPosts.length === 0
                  ? 'Belum ada foto trip yang diposting ke peta'
                  : 'Tidak ada postingan yang cocok dengan pencarian'}
              </p>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Jadilah yang pertama mengambil koordinat GPS perangkat dan membagikan momen perjalanan Anda di peta!
              </p>
              <button
                type="button"
                onClick={() => setShowShareModal(true)}
                className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm font-semibold hover:bg-light-primary-container transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  add_a_photo
                </span>
                <span>Share your Favorite Spot</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 md:gap-4">
              {visiblePosts.map((post) => {
                const isSelected = selectedPostId === post.id;
                return (
                  <article
                    key={post.id}
                    className={`rounded-xl bg-light-surface-container-lowest border overflow-hidden shadow-sm flex flex-col transition-all ${
                      isSelected
                        ? 'border-light-primary ring-2 ring-light-primary/30'
                        : 'border-light-outline-variant/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openPostPhotoPreview(post)}
                      aria-label={`Perbesar foto ${post.locationName} oleh ${post.authorName}`}
                      className="relative w-full h-48 overflow-hidden bg-light-surface-container-low text-left group cursor-zoom-in"
                    >
                      {brokenImageUrls[post.photoUrl] ? (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-light-on-surface-variant">
                          <span className="material-symbols-outlined text-[30px]" aria-hidden="true">
                            image_not_supported
                          </span>
                          <span className="font-body text-[11px]">Foto tidak tersedia</span>
                        </div>
                      ) : (
                        <img
                          src={post.photoUrl}
                          alt={post.locationName}
                          draggable={false}
                          onError={() =>
                            setBrokenImageUrls((prev) =>
                              prev[post.photoUrl] ? prev : { ...prev, [post.photoUrl]: true }
                            )
                          }
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300 pointer-events-none select-none"
                        />
                      )}
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-light-surface/92 text-light-primary font-body text-[11px] font-semibold shadow-sm">
                        {post.coordSource === 'gps' ? 'GPS Perangkat' : 'Pin Peta'}
                      </span>
                      <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/65 text-white font-body text-[11px] font-semibold backdrop-blur-sm opacity-95 group-hover:bg-light-primary transition-colors">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          zoom_in
                        </span>
                        <span>Perbesar</span>
                      </span>
                    </button>

                    <div className="p-3.5 flex-1 flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-headline text-title-md text-light-on-surface truncate">
                            {post.locationName}
                          </h3>
                          <p className="font-body text-label-sm text-light-primary truncate">
                            @{post.authorName} · <span className="text-light-on-surface-variant">{post.createdAt}</span>
                          </p>
                        </div>
                      </div>

                      {post.caption && (
                        <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-3">
                          {post.caption}
                        </p>
                      )}

                      <div className="mt-auto pt-2 border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[11px] tabular-nums text-light-on-surface-variant">
                          {post.lat.toFixed(5)}, {post.lng.toFixed(5)}
                        </span>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleNavigateToPost(post.lat, post.lng, post.locationName)
                            }
                            aria-label={`Navigasi ke ${post.locationName}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-[11px] font-semibold hover:bg-light-primary-container transition-colors"
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              navigation
                            </span>
                            <span>Navigasi</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSelectPostOnMap(post.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-[11px] font-semibold hover:border-light-primary transition-colors"
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              location_on
                            </span>
                            <span>Lihat Pin</span>
                          </button>

                          {isAdminAuthed && (
                            <button
                              type="button"
                              disabled={deletingId === post.id}
                              onClick={() => void handleAdminDelete(post.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-red-700 font-body text-[11px] font-semibold hover:bg-red-100 disabled:opacity-50"
                            >
                              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                delete
                              </span>
                              <span>Hapus</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Overlay Modal: "Share your Favorite Spot" (Post Photo & Register Device GPS Form) */}
      {showShareModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share your Favorite Spot — Posting Foto Trip"
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowShareModal(false);
            }
          }}
        >
          <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-light-surface text-light-on-surface border border-light-outline-variant shadow-2xl p-4 sm:p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-2 border-b border-light-outline-variant/50 pb-3">
              <div className="flex items-start gap-2.5">
                <span className="w-9 h-9 rounded-full bg-light-primary/10 text-light-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    add_a_photo
                  </span>
                </span>
                <div>
                  <p className="font-body text-[11px] font-semibold text-light-primary">
                    Share your Favorite Spot
                  </p>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Posting Foto &amp; Koordinat GPS
                  </h2>
                  <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                    Foto dan lokasi koordinat Anda akan tampil pada peta publik dan dapat dilihat pengunjung lainnya.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                aria-label="Tutup formulir Share your Favorite Spot"
                className="w-8 h-8 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface-variant hover:text-light-primary shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              {/* Step 1: Device GPS Capture */}
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-body text-label-lg text-light-on-surface flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[17px] text-light-primary" aria-hidden="true">
                      my_location
                    </span>
                    1. Koordinat GPS Perangkat
                  </span>
                  {coords && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-body text-[10px] font-semibold">
                      Terekam
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCaptureGps}
                    disabled={locatingGps}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm font-semibold hover:bg-light-primary-container transition-colors disabled:opacity-60"
                  >
                    <span
                      className={`material-symbols-outlined text-[16px] ${locatingGps ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    >
                      {locatingGps ? 'progress_activity' : 'gps_fixed'}
                    </span>
                    <span>{locatingGps ? 'Mengambil GPS...' : 'Ambil GPS Perangkat'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePickFromMapInModal}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface border border-light-outline-variant text-light-on-surface font-body text-[11px] font-semibold hover:border-light-primary transition-colors"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      touch_app
                    </span>
                    <span>Pilih di Peta</span>
                  </button>

                  {coords && (
                    <button
                      type="button"
                      onClick={() => setCoords(null)}
                      className="px-2.5 py-1.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface-variant font-body text-[11px] hover:text-light-primary"
                    >
                      Reset Pin
                    </button>
                  )}
                </div>

                {coords ? (
                  <div className="rounded-md bg-light-surface border border-light-outline-variant/70 px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="font-mono tabular-nums text-light-on-surface">
                      Lat: <strong>{coords.lat}</strong> · Lng: <strong>{coords.lng}</strong>
                    </div>
                    <span className="font-body text-light-on-surface-variant">
                      {coords.source === 'gps' ? 'Dari GPS Perangkat' : 'Pin Manual Peta'}
                      {typeof coords.accuracy === 'number' ? ` (±${coords.accuracy}m)` : ''} · {coords.capturedAt}
                    </span>
                  </div>
                ) : (
                  <p className="font-body text-[11px] text-light-on-surface-variant">
                    {gpsPermStatus === 'denied'
                      ? 'Izin GPS ditolak. Aktifkan lokasi di browser atau klik "Pilih di Peta" untuk mengetuk langsung lokasi pada peta.'
                      : 'Tekan "Ambil GPS Perangkat" untuk koordinat saat ini, atau klik "Pilih di Peta" untuk menentukan titik.'}
                  </p>
                )}

                {gpsError && (
                  <p className="font-body text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                    {gpsError}
                  </p>
                )}
              </div>

              {/* Step 2: Upload / Camera Photo */}
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3 flex flex-col gap-2">
                <span className="font-body text-label-lg text-light-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[17px] text-light-primary" aria-hidden="true">
                    photo_camera
                  </span>
                  2. Foto Perjalanan
                </span>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {previewUrl ? (
                  <div className="relative rounded-lg overflow-hidden border border-light-outline-variant bg-black/5">
                    <button
                      type="button"
                      onClick={openDraftPhotoPreview}
                      aria-label="Perbesar pratinjau foto trip"
                      className="block w-full h-44 cursor-zoom-in"
                    >
                      <img
                        src={previewUrl}
                        alt="Pratinjau foto trip"
                        draggable={false}
                        className="w-full h-full object-cover pointer-events-none select-none"
                      />
                    </button>
                    <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={openDraftPhotoPreview}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/75 text-white font-body text-[11px] font-semibold shadow"
                      >
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          zoom_in
                        </span>
                        <span>Perbesar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-2.5 py-1 rounded-full bg-light-surface/95 text-light-on-surface font-body text-[11px] font-semibold shadow"
                      >
                        Ganti Foto
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (previewUrl) URL.revokeObjectURL(previewUrl);
                          setPreviewUrl(null);
                          setSelectedFile(null);
                        }}
                        className="px-2.5 py-1 rounded-full bg-red-600 text-white font-body text-[11px] font-semibold shadow"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="py-2.5 px-3 rounded-lg border border-dashed border-light-primary/60 bg-light-surface text-light-primary font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-light-primary/5 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                        photo_library
                      </span>
                      <span>Pilih Galeri</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="py-2.5 px-3 rounded-lg border border-dashed border-light-primary/60 bg-light-surface text-light-primary font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-light-primary/5 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                        camera_alt
                      </span>
                      <span>Ambil Kamera</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Step 3: Details */}
              <div className="flex flex-col gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Nama / Username Pengirim *
                  </span>
                  <input
                    type="text"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Contoh: Nadia_Atelier"
                    maxLength={60}
                    className="w-full px-3 py-2 rounded-lg bg-light-surface border border-light-outline-variant font-body text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Nama Lokasi / Spot *
                  </span>
                  <input
                    type="text"
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                    placeholder="Contoh: Ginza Six Tokyo / Senayan City Jakarta"
                    maxLength={100}
                    className="w-full px-3 py-2 rounded-lg bg-light-surface border border-light-outline-variant font-body text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Cerita / Catatan Foto (Opsional)
                  </span>
                  <textarea
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Ceritakan suasana atau rekomendasi spot belanja di lokasi ini..."
                    rows={2}
                    maxLength={400}
                    className="w-full px-3 py-2 rounded-lg bg-light-surface border border-light-outline-variant font-body text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary resize-none"
                  />
                </label>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-lg bg-red-50 border border-red-200 text-red-800 px-3 py-2 font-body text-label-sm"
                >
                  {submitError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowShareModal(false)}
                  className="px-4 py-2.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm font-semibold hover:text-light-on-surface transition-colors"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg font-semibold inline-flex items-center justify-center gap-2 hover:bg-light-primary-container transition-colors disabled:opacity-60 shadow-sm"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {submitting ? 'progress_activity' : 'add_location_alt'}
                  </span>
                  <span>{submitting ? 'Menyimpan ke Peta...' : 'Posting Foto ke Peta'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Enlarged Photo Preview Lightbox */}
      {photoPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview foto ${photoPreview.title}`}
          className="fixed inset-0 z-[80] flex flex-col bg-black/90 backdrop-blur-md text-white"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPhotoPreview(null);
              setIsPhotoZoomed(false);
            }
          }}
        >
          {/* Top Lightbox Header */}
          <div className="flex items-center justify-between gap-3 px-4 md:px-6 py-3 border-b border-white/15 bg-black/40">
            <div className="min-w-0">
              <h3 className="font-headline text-title-md md:text-title-lg text-champagne-cream truncate">
                {photoPreview.title}
              </h3>
              {(photoPreview.authorName || photoPreview.createdAt) && (
                <p className="font-body text-label-sm text-white/75 truncate">
                  {photoPreview.authorName ? `@${photoPreview.authorName}` : ''}
                  {photoPreview.authorName && photoPreview.createdAt ? ' · ' : ''}
                  {photoPreview.createdAt || ''}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsPhotoZoomed((prev) => !prev)}
                aria-label={isPhotoZoomed ? 'Perkecil tampilan foto' : 'Perbesar zoom foto'}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 font-body text-label-sm transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {isPhotoZoomed ? 'zoom_out' : 'zoom_in'}
                </span>
                <span className="hidden sm:inline">{isPhotoZoomed ? 'Normal' : 'Zoom 2x'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPhotoPreview(null);
                  setIsPhotoZoomed(false);
                }}
                aria-label="Tutup foto preview"
                className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          </div>

          {/* Center Image Stage */}
          <div
            className={`relative flex-1 min-h-0 flex p-3 md:p-6 ${
              isPhotoZoomed ? 'overflow-auto' : 'overflow-hidden items-center justify-center'
            }`}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setPhotoPreview(null);
                setIsPhotoZoomed(false);
              }
            }}
          >
            {photoPreview.mode === 'post' && visiblePosts.length > 1 && (
              <button
                type="button"
                onClick={() => navigatePreviewPost(-1)}
                aria-label="Foto sebelumnya"
                className="fixed left-3 md:left-5 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-black/60 border border-white/20 hover:bg-light-primary text-white flex items-center justify-center transition-colors"
              >
                <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                  chevron_left
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsPhotoZoomed((prev) => !prev)}
              aria-label={isPhotoZoomed ? 'Perkecil foto' : 'Perbesar foto'}
              className={`m-auto flex items-center justify-center rounded-xl transition-all duration-300 select-none ${
                isPhotoZoomed
                  ? 'w-[145vw] sm:w-auto sm:min-w-[85vw] max-w-none max-h-none cursor-zoom-out'
                  : 'max-h-[72vh] max-w-full cursor-zoom-in'
              }`}
            >
              <img
                src={photoPreview.photoUrl}
                alt={photoPreview.title}
                draggable={false}
                className={`rounded-xl shadow-2xl pointer-events-none select-none object-contain ${
                  isPhotoZoomed ? 'w-full h-auto' : 'max-h-[72vh] max-w-full w-auto'
                }`}
              />
            </button>

            {photoPreview.mode === 'post' && visiblePosts.length > 1 && (
              <button
                type="button"
                onClick={() => navigatePreviewPost(1)}
                aria-label="Foto berikutnya"
                className="fixed right-3 md:right-5 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-black/60 border border-white/20 hover:bg-light-primary text-white flex items-center justify-center transition-colors"
              >
                <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            )}
          </div>

          {/* Bottom Caption & Actions Footer */}
          <div className="px-4 md:px-6 py-3 border-t border-white/15 bg-black/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              {photoPreview.caption ? (
                <p className="font-body text-body-sm text-white/90">{photoPreview.caption}</p>
              ) : (
                <p className="font-body text-label-sm text-white/60">
                  Ketuk foto untuk memperbesar atau memperkecil tampilan preview.
                </p>
              )}
              {typeof photoPreview.lat === 'number' && typeof photoPreview.lng === 'number' && (
                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  <span className="px-2 py-0.5 rounded bg-white/10 font-mono text-[11px] tabular-nums text-white/85">
                    {photoPreview.lat.toFixed(5)}, {photoPreview.lng.toFixed(5)}
                  </span>
                  {photoPreview.coordSource && (
                    <span className="px-2 py-0.5 rounded bg-champagne-cream text-on-champagne-cream font-body text-[11px] font-semibold">
                      {photoPreview.coordSource === 'gps' ? 'GPS Perangkat' : 'Pin Peta'}
                      {typeof photoPreview.accuracy === 'number'
                        ? ` · ±${photoPreview.accuracy} m`
                        : ''}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {typeof photoPreview.lat === 'number' && typeof photoPreview.lng === 'number' && (
                <button
                  type="button"
                  onClick={() => {
                    const { lat, lng, title } = photoPreview;
                    setPhotoPreview(null);
                    setIsPhotoZoomed(false);
                    handleNavigateToPost(lat!, lng!, title);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm font-semibold hover:bg-light-primary-container transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    navigation
                  </span>
                  <span>Navigasi</span>
                </button>
              )}
              {photoPreview.mode === 'post' && photoPreview.postId && (
                <button
                  type="button"
                  onClick={() => {
                    const id = photoPreview.postId!;
                    setPhotoPreview(null);
                    setIsPhotoZoomed(false);
                    handleSelectPostOnMap(id);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white font-body text-label-sm font-semibold transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    location_on
                  </span>
                  <span>Lihat Pin di Peta</span>
                </button>
              )}
              {typeof photoPreview.lat === 'number' && typeof photoPreview.lng === 'number' && (
                <a
                  href={`https://www.google.com/maps?q=${photoPreview.lat},${photoPreview.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white font-body text-label-sm font-semibold transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    open_in_new
                  </span>
                  <span>Google Maps</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      <MobileFloatingFooterDock activeScreen="home" variant="home" />
    </div>
  );
}
