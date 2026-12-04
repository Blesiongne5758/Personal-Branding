import React, { useState } from 'react';
import { AtelierModelId, AtelierShowroom3D, CameraPresetId } from '../components/three/AtelierShowroom3D';
import { useAtelier } from '../context/AtelierContext';

interface ShowroomItemMeta {
  id: AtelierModelId;
  title: string;
  cat: string;
  catId: string;
  subtitle: string;
}

const SHOWROOM_ITEMS: ShowroomItemMeta[] = [
  {
    id: 'handbag',
    title: 'Quilted Royal Handbag',
    cat: 'Tas',
    catId: 'tas',
    subtitle: 'Kulit quilted marun · Perangkat keras emas brushed',
  },
  {
    id: 'sunhat',
    title: 'Riviera Sunhat',
    cat: 'Aksesoris',
    catId: 'aksesori-kepala',
    subtitle: 'Anyaman jerami halus · Pita satin & bros mutiara',
  },
  {
    id: 'perfume',
    title: 'Bunawan Eau de Parfum',
    cat: 'Kecantikan',
    catId: 'kecantikan',
    subtitle: 'Flakon kristal faset · Plakat gading & tutup emas',
  },
  {
    id: 'cake',
    title: '3-Tier Royal Berry Cake',
    cat: 'Food & Cake',
    catId: 'food-cake',
    subtitle: 'Tiga tingkat frosting sampanye · Pedestal emas',
  },
];

export function Atelier3DScreen() {
  const { goBack, navigate } = useAtelier();
  const [modelId, setModelId] = useState<AtelierModelId>('handbag');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('default');
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [dockExpanded, setDockExpanded] = useState<boolean>(true);
  const [webglError, setWebglError] = useState<boolean>(false);

  const activeItem = SHOWROOM_ITEMS.find((item) => item.id === modelId) || SHOWROOM_ITEMS[0];

  return (
    <div className="relative w-full h-[100dvh] md:h-[calc(100vh-56px)] lg:h-[calc(100vh-64px)] overflow-hidden bg-[#F8F2F4] text-light-on-surface select-none">
      {/* Isolated Full-Viewport WebGL Stage (zero backdrop-filter anywhere in overlay) */}
      {webglError ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3">
          <span className="material-symbols-outlined text-[42px] text-light-primary" aria-hidden="true">
            view_in_ar
          </span>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Pratinjau 3D Tidak Tersedia di Perangkat Ini
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-sm">
            Browser perangkat Anda membatasi akselerasi grafis WebGL. Anda tetap dapat menjelajahi koleksi lengkap di Etalase Produk.
          </p>
          <button
            type="button"
            onClick={() => navigate('etalase', { cat: activeItem.catId })}
            className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg"
          >
            Buka Etalase Produk
          </button>
        </div>
      ) : (
        <AtelierShowroom3D
          modelId={modelId}
          cameraPreset={cameraPreset}
          autoRotate={autoRotate}
          onWebglError={() => setWebglError(true)}
        />
      )}

      {/* Top Left Back & Title Bar (solid opaque surface, zero blur) */}
      <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-light-surface border border-light-outline-variant/80 pl-1.5 pr-4 py-1.5 shadow-md">
          <button
            type="button"
            onClick={() => goBack('home')}
            aria-label="Kembali"
            className="w-8 h-8 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
          </button>
          <div className="min-w-0">
            <p className="font-body text-[10px] text-light-primary leading-none">
              Atelier 3D Showroom
            </p>
            <h1 className="font-headline text-sm md:text-base text-light-on-surface truncate leading-tight mt-0.5">
              {activeItem.title}
            </h1>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border font-body text-label-sm shadow-sm transition-colors ${
              autoRotate
                ? 'bg-light-primary text-light-on-primary border-light-primary'
                : 'bg-light-surface text-light-on-surface border-light-outline-variant'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              360
            </span>
            <span className="hidden sm:inline">{autoRotate ? 'Putar Otomatis' : 'Manual'}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('etalase', { cat: activeItem.catId })}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream border border-light-primary/30 font-body text-label-sm shadow-sm hover:opacity-95 transition-opacity"
          >
            <span>Lihat {activeItem.cat}</span>
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </div>
      </div>

      {/* Single Collapsible Bottom Control Dock (<= 15% viewport height, opaque surface) */}
      <div className="absolute bottom-3 inset-x-3 z-20 flex flex-col items-center pointer-events-none">
        <div className="pointer-events-auto w-full max-w-3xl rounded-2xl bg-light-surface border border-light-outline-variant/80 shadow-xl px-3 py-2 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="font-body text-label-sm text-light-on-surface-variant truncate">
              {activeItem.subtitle}
            </p>
            <div className="flex items-center gap-1.5 shrink-0">
              {(['default', 'closeup', 'top'] as CameraPresetId[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCameraPreset(preset)}
                  className={`px-2.5 py-1 rounded-full font-body text-[11px] transition-colors ${
                    cameraPreset === preset
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-high text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {preset === 'default' ? 'Sudut Utama' : preset === 'closeup' ? 'Detail' : 'Atas'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setDockExpanded((v) => !v)}
                aria-label={dockExpanded ? 'Sembunyikan pilihan koleksi' : 'Tampilkan pilihan koleksi'}
                className="w-7 h-7 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {dockExpanded ? 'expand_more' : 'expand_less'}
                </span>
              </button>
            </div>
          </div>

          {dockExpanded && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-0.5">
              {SHOWROOM_ITEMS.map((item) => {
                const selected = item.id === modelId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setModelId(item.id);
                      setCameraPreset('default');
                    }}
                    className={`shrink-0 px-3 py-1.5 rounded-xl font-body text-label-sm border transition-colors ${
                      selected
                        ? 'bg-glass-surface text-champagne-cream border-champagne-cream'
                        : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant/70 hover:border-light-primary'
                    }`}
                  >
                    {item.title}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
