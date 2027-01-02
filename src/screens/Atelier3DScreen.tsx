import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { formatRp } from '../data/initialData';
import { CategoryId } from '../types/atelier';
import { subscribeBalqisUiAction } from '../utils/balqisActions';

type LookCategory = 'all' | 'evening' | 'tailored' | 'modest';

interface BrandedOutfitLook {
  id: string;
  code: string;
  title: string;
  maisonLine: string;
  category: Exclude<LookCategory, 'all'>;
  categoryLabel: string;
  price: number;
  material: string;
  edition: string;
  img: string;
  description: string;
  highlights: string[];
  linkedCatId: CategoryId;
}

const LUXURY_STORE_BG = '/src/assets/images/luxury_outfit_store_bg_1796902599555.jpg';

const BRANDED_OUTFITS: BrandedOutfitLook[] = [
  {
    id: 'elysee-silk-gown',
    code: '01',
    title: 'Élysée Champagne Silk Gown',
    maisonLine: 'Haute Couture Salon',
    category: 'evening',
    categoryLabel: 'Evening & Gown',
    price: 14800000,
    material: '100% Mulberry Duchess Silk & Gesper Mutiara Emas',
    edition: 'Edisi Kurasi Terbatas · Ready & Made-to-Measure',
    img: '/src/assets/images/branded_haute_silk_gown_1796902601240.jpg',
    description:
      'Gaun malam sutera champagne dengan korset terstruktur dan lipatan drape asimetris yang dikunci bros mutiara emas buatan tangan.',
    highlights: [
      'Bustier terstruktur dengan tulang fleksibel lembut',
      'Kain sutera mulberry kilau satin alami kelas butik Paris',
      'Termasuk penyesuaian panjang & private fitting di atelier',
    ],
    linkedCatId: 'pakaian',
  },
  {
    id: 'saint-honore-tweed',
    code: '02',
    title: 'Saint-Honoré Bouclé Tweed Set',
    maisonLine: 'Parisian Tailored Edit',
    category: 'tailored',
    categoryLabel: 'Tailored & Tweed',
    price: 12500000,
    material: 'Lesage-Style Bouclé Tweed & Quilted Calfskin Bag',
    edition: 'Signature Boutique Ensemble',
    img: '/src/assets/images/branded_tweed_couture_set_1796902600786.jpg',
    description:
      'Setelan jaket tweed krem-burgundy berkancing crest emas brushed, dipadukan rok midi berbelahan rapi dan tas kulit quilted senada.',
    highlights: [
      'Tenunan bouclé benang metalik halus dengan furing sutra',
      'Kancing crest lapis emas muda tahan pudar',
      'Serasi dipadukan dengan koleksi Tas Quilted & Heels Atelier',
    ],
    linkedCatId: 'tas',
  },
  {
    id: 'rosewood-modest-couture',
    code: '03',
    title: 'Rosewood Satin Embroidered Couture',
    maisonLine: 'Modest High-Value Line',
    category: 'modest',
    categoryLabel: 'Modest & Heritage',
    price: 11200000,
    material: 'Heavy Silk Satin & Sulaman Kristal Tangan',
    edition: 'Private Trunk Show Capsule',
    img: '/src/assets/images/branded_silk_hijab_couture_1796902601235.jpg',
    description:
      'Ansambel kaftan sutra satin bernuansa dusty rosewood dengan detail sulaman kristal sampanye di bagian dada, selendang panjang, dan clutch gading.',
    highlights: [
      'Jatuh kain silk satin berlapis ganda yang sejuk dan elegan',
      'Sulaman payet & kristal Austria dirangkai manual',
      'Dilengkapi selendang satin serasi dan opsi padu-padan hijab',
    ],
    linkedCatId: 'pakaian',
  },
  {
    id: 'vendome-cashmere-coat',
    code: '04',
    title: 'Vendôme Double-Faced Cashmere',
    maisonLine: 'Executive Branded Capsule',
    category: 'tailored',
    categoryLabel: 'Tailored & Tweed',
    price: 16400000,
    material: '100% Inner Mongolian Cashmere & Cognac Top-Handle',
    edition: 'Atelier Collector Grade',
    img: '/src/assets/images/branded_cashmere_coat_look_1796902602779.jpg',
    description:
      'Mantel kasmir dua sisi warna camel-krem berpotongan arsitektural di atas blus sutra ikat pita dan celana wol lebar, lengkap dengan tas kulit cognac.',
    highlights: [
      'Jahitan tangan double-faced tanpa sambungan tebal di bagian dalam',
      'Ringan namun hangat untuk perjalanan mancanegara musim gugur/dingin',
      'Dapat dipesan khusus sesuai ukuran tinggi & bahu Anda',
    ],
    linkedCatId: 'tas',
  },
  {
    id: 'kraton-velvet-kebaya',
    code: '05',
    title: 'Kraton Velvet & Songket Archive',
    maisonLine: 'Heritage Bespoke Salon',
    category: 'modest',
    categoryLabel: 'Modest & Heritage',
    price: 13900000,
    material: 'French Silk Velvet, Renda Emas & Songket Tenun Tangan',
    edition: 'One-of-One Artisanal Heritage',
    img: '/src/assets/images/branded_velvet_kebaya_couture_1796902603465.jpg',
    description:
      'Kebaya beludru marun pekat bertatahkan renda brokat emas sampanye yang dipadukan kain songket tenun sutra asli dan clutch mutiara.',
    highlights: [
      'Beludru sutra Prancis lembut dengan kilau marun mendalam',
      'Motif renda emas dipayet tiga dimensi secara teliti',
      'Songket tenun tangan berserat benang emas klasik',
    ],
    linkedCatId: 'pakaian',
  },
  {
    id: 'atelier-royal-evening',
    code: '06',
    title: 'Atelier Royal Burgundy Gown & Heels',
    maisonLine: 'Maison Signature Gala',
    category: 'evening',
    categoryLabel: 'Evening & Gown',
    price: 11900000,
    material: 'Duchess Satin, Crystal Pump & Structured Silk',
    edition: 'Atelier Flagship Gala Selection',
    img: '/src/assets/images/atelier_dress_heels_1796284630854.jpg',
    description:
      'Gaun gala berpotongan anggun yang dikurasi bersama sepatu hak kristal champagne untuk tampilan karpet merah dan resepsi malam.',
    highlights: [
      'Paket kurasi serasi antara gaun malam dan stiletto kristal',
      'Finishing jahitan couture halus khas Bunawan Atelier',
      'Tersedia layanan konsultasi styling bersama Balqis',
    ],
    linkedCatId: 'sepatu',
  },
];

const CATEGORY_TABS: Array<{ id: LookCategory; label: string }> = [
  { id: 'all', label: 'Semua Koleksi' },
  { id: 'evening', label: 'Evening & Gown' },
  { id: 'tailored', label: 'Tailored & Tweed' },
  { id: 'modest', label: 'Modest & Heritage' },
];

function normalizeAngleDiff(angle: number): number {
  let a = ((angle % 360) + 360) % 360;
  if (a > 180) a -= 360;
  return a;
}

export function Atelier3DScreen() {
  const { goBack, navigate, bookingSettings } = useAtelier();
  const [categoryFilter, setCategoryFilter] = useState<LookCategory>('all');
  const [autoSpin, setAutoSpin] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return true;
  });
  const [spinSpeed, setSpinSpeed] = useState<'gentle' | 'runway'>('gentle');
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [inspectLook, setInspectLook] = useState<BrandedOutfitLook | null>(null);
  const [bgLoaded, setBgLoaded] = useState<boolean>(true);
  const [stageWidth, setStageWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startAngle: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startAngle: 0,
    moved: false,
  });

  const targetAngleRef = useRef<number | null>(null);

  const visibleLooks = useMemo(() => {
    if (categoryFilter === 'all') return BRANDED_OUTFITS;
    return BRANDED_OUTFITS.filter((item) => item.category === categoryFilter);
  }, [categoryFilter]);

  const count = visibleLooks.length;
  const stepAngle = count > 0 ? 360 / count : 360;

  useEffect(() => {
    const onResize = () => setStageWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    setRotationDeg(0);
    targetAngleRef.current = null;
  }, [categoryFilter]);

  useEffect(() => {
    if (!inspectLook) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectLook(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectLook]);

  // Smooth RAF loop for continuous Circle Spin + easing when jumping to a card
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (!dragRef.current.active && !inspectLook) {
        if (targetAngleRef.current !== null) {
          setRotationDeg((prev) => {
            const diff = targetAngleRef.current! - prev;
            if (Math.abs(diff) < 0.25) {
              const settled = targetAngleRef.current!;
              targetAngleRef.current = null;
              return settled;
            }
            return prev + diff * Math.min(1, dt * 8.5);
          });
        } else if (autoSpin) {
          const degPerSec = spinSpeed === 'runway' ? 24 : 11;
          setRotationDeg((prev) => prev - degPerSec * dt);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [autoSpin, spinSpeed, inspectLook]);

  // Determine which look is currently closest to the front of the circle (0 deg)
  const activeIndex = useMemo(() => {
    if (count === 0) return 0;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < count; i++) {
      const worldAngle = normalizeAngleDiff(i * stepAngle + rotationDeg);
      const dist = Math.abs(worldAngle);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return bestIdx;
  }, [count, stepAngle, rotationDeg]);

  const activeLook = visibleLooks[activeIndex] || BRANDED_OUTFITS[0];

  const orbitRadius = useMemo(() => {
    if (stageWidth < 480) return count <= 2 ? 135 : 175;
    if (stageWidth < 768) return count <= 2 ? 175 : 225;
    if (stageWidth < 1100) return count <= 2 ? 235 : 280;
    return count <= 2 ? 260 : 345;
  }, [stageWidth, count]);

  const cardWidth = stageWidth < 640 ? 188 : stageWidth < 1024 ? 226 : 254;
  const cardHeight = Math.round(cardWidth * 1.28);

  const snapToIndex = (index: number) => {
    if (count === 0) return;
    const baseTarget = -index * stepAngle;
    const k = Math.round((rotationDeg - baseTarget) / 360);
    targetAngleRef.current = baseTarget + k * 360;
  };

  const stepCircle = (direction: -1 | 1) => {
    if (count === 0) return;
    const nextIdx = (activeIndex + direction + count) % count;
    // Choose nearest rotational direction
    const currentNormalized = rotationDeg;
    const desiredStep = -direction * stepAngle;
    const currentSnap = -activeIndex * stepAngle;
    const k = Math.round((currentNormalized - currentSnap) / 360);
    targetAngleRef.current = currentSnap + k * 360 + desiredStep;
    void nextIdx;
  };

  useEffect(() => {
    return subscribeBalqisUiAction((evt) => {
      if (evt.type !== '3d-control') return;
      if (typeof evt.autoSpin === 'boolean') setAutoSpin(evt.autoSpin);
      if (evt.category) setCategoryFilter(evt.category);
      if (evt.step) stepCircle(evt.step);
    });
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    targetAngleRef.current = null;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startAngle: rotationDeg,
      moved: false,
    };
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    if (Math.abs(dx) > 5) {
      dragRef.current.moved = true;
    }
    const sensitivity = stageWidth < 640 ? 0.42 : 0.3;
    setRotationDeg(dragRef.current.startAngle + dx * sensitivity);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (dragRef.current.moved && !autoSpin) {
      snapToIndex(activeIndex);
    }
  };

  return (
    <div className="relative w-full min-h-[100dvh] md:min-h-[calc(100vh-56px)] lg:min-h-[calc(100vh-64px)] overflow-hidden bg-[#1B0E12] text-[#FBF6F0] flex flex-col justify-between select-none">
      {/* Luxurious Outfit Store Backdrop Image + Architectural Scrim */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
        {bgLoaded ? (
          <img
            src={LUXURY_STORE_BG}
            alt="Interior butik pakaian mewah dengan lantai marmer dan lampu gantung kristal"
            loading="eager"
            decoding="async"
            fetchPriority="high"
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setBgLoaded(false)}
            className="w-full h-full object-cover scale-[1.06] transition-transform duration-300 ease-out pointer-events-none select-none"
            style={{
              transform: `scale(1.06) translate3d(${Math.sin((rotationDeg * Math.PI) / 180) * -14}px, 0, 0)`,
            }}
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#2B121B] via-[#1B0E12] to-[#3A2218]" />
        )}

        {/* Measured multi-stop scrim preserving warm boutique lighting while keeping 4.5:1+ legibility */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#14090D]/80 via-[#180C10]/45 to-[#12080B]/92"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(245,223,187,0.16),transparent_62%)]"
        />
      </div>

      {/* Top Bar: Back + Page Identity + Category Filter & Spin Controls */}
      <header className="relative z-20 w-full max-w-7xl mx-auto px-4 md:px-8 pt-3 md:pt-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => goBack('home')}
              aria-label="Kembali ke beranda"
              className="w-10 h-10 rounded-full bg-[#241319]/85 border border-[#F5DFBB]/30 flex items-center justify-center text-[#F5DFBB] hover:bg-[#3A1E28] hover:border-[#F5DFBB]/60 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#F5DFBB]"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>

            <div className="min-w-0">
              <p className="font-body text-xs text-[#F5DFBB]/85 tracking-wide truncate">
                Bunawan Atelier · Curated Luxury Maison
              </p>
              <h1 className="font-headline text-xl sm:text-2xl lg:text-3xl text-[#FFF8F2] leading-tight truncate">
                High Value &amp; Branded
              </h1>
            </div>
          </div>

          {/* Mobile quick Spin toggle */}
          <button
            type="button"
            onClick={() => setAutoSpin((v) => !v)}
            className={`lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border font-body text-xs whitespace-nowrap shrink-0 transition-colors ${
              autoSpin
                ? 'bg-[#F5DFBB] text-[#241A00] border-[#F5DFBB]'
                : 'bg-[#241319]/85 text-[#FFF8F2] border-[#F5DFBB]/35'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              {autoSpin ? 'pause_circle' : '360'}
            </span>
            <span>{autoSpin ? 'Putar' : 'Manual'}</span>
          </button>
        </div>

        {/* Interactive Category Tabs + Spin Controls */}
        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2">
          <div
            role="tablist"
            aria-label="Filter kategori koleksi High Value"
            className="flex items-center gap-1 p-1 rounded-xl bg-[#1D0F14]/85 border border-[#F5DFBB]/25 overflow-x-auto no-scrollbar max-w-full"
          >
            {CATEGORY_TABS.map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg font-body text-xs whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#F5DFBB] text-[#241A00] font-semibold'
                      : 'text-[#FBF6F0]/80 hover:text-[#FFF8F2] hover:bg-white/10'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="hidden lg:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setAutoSpin((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border font-body text-xs whitespace-nowrap shrink-0 transition-colors ${
                autoSpin
                  ? 'bg-[#F5DFBB] text-[#241A00] border-[#F5DFBB] font-semibold'
                  : 'bg-[#1D0F14]/85 text-[#FBF6F0] border-[#F5DFBB]/30 hover:border-[#F5DFBB]/60'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {autoSpin ? 'pause' : '360'}
              </span>
              <span>{autoSpin ? 'Putar Otomatis' : 'Putar Manual'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSpinSpeed((s) => (s === 'gentle' ? 'runway' : 'gentle'))}
              disabled={!autoSpin}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#1D0F14]/85 border border-[#F5DFBB]/30 text-[#F5DFBB] font-body text-xs whitespace-nowrap shrink-0 hover:border-[#F5DFBB]/60 disabled:opacity-45 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                speed
              </span>
              <span>{spinSpeed === 'gentle' ? 'Mode Salon' : 'Mode Runway'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Centerpiece: 3D Circle Spin Showcase */}
      <main className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 flex flex-col items-center justify-center py-4">
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={(e) => {
            if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
              targetAngleRef.current = null;
              setRotationDeg((prev) => prev - e.deltaX * 0.25);
            }
          }}
          aria-label="Circle Spin Showcase — geser ke kiri atau kanan untuk memutar koleksi busana mewah"
          className={`relative w-full flex items-center justify-center touch-pan-y ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          style={{
            height: `${Math.max(cardHeight + 68, 360)}px`,
            perspective: '1350px',
          }}
        >
          {/* Ambient Orbital Pedestal Ring Under the Circle Spin */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 bottom-2 -translate-x-1/2 rounded-full border border-[#F5DFBB]/35"
            style={{
              width: `${Math.min(stageWidth - 32, orbitRadius * 2.1)}px`,
              height: '92px',
              transform: 'rotateX(74deg)',
              boxShadow:
                '0 0 60px rgba(245, 223, 187, 0.2), inset 0 0 36px rgba(245, 223, 187, 0.14)',
            }}
          />

          {/* Left / Right Spin Navigation Arrows */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              stepCircle(-1);
            }}
            aria-label="Putar ke busana sebelumnya"
            className="absolute left-0 sm:left-2 lg:left-6 z-30 w-11 h-11 rounded-full bg-[#1C0E13]/85 border border-[#F5DFBB]/40 text-[#F5DFBB] flex items-center justify-center hover:bg-[#F5DFBB] hover:text-[#241A00] transition-colors shadow-lg focus-visible:outline-2 focus-visible:outline-[#F5DFBB]"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              chevron_left
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              stepCircle(1);
            }}
            aria-label="Putar ke busana berikutnya"
            className="absolute right-0 sm:right-2 lg:right-6 z-30 w-11 h-11 rounded-full bg-[#1C0E13]/85 border border-[#F5DFBB]/40 text-[#F5DFBB] flex items-center justify-center hover:bg-[#F5DFBB] hover:text-[#241A00] transition-colors shadow-lg focus-visible:outline-2 focus-visible:outline-[#F5DFBB]"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              chevron_right
            </span>
          </button>

          {/* 3D Orbital Stage */}
          <div
            className="relative flex items-center justify-center"
            style={{
              width: `${cardWidth}px`,
              height: `${cardHeight}px`,
              transformStyle: 'preserve-3d',
            }}
          >
            {visibleLooks.map((look, index) => {
              const thetaDeg = index * stepAngle + rotationDeg;
              const signedAngle = normalizeAngleDiff(thetaDeg);
              const absAngle = Math.abs(signedAngle);
              const isFront = index === activeIndex && absAngle < 42;
              const rad = (thetaDeg * Math.PI) / 180;
              const depthFactor = (Math.cos(rad) + 1) / 2; // 1 = front, 0 = back
              const scale = 0.72 + depthFactor * 0.34;
              const opacity = 0.28 + depthFactor * 0.72;
              const zIndex = Math.round(depthFactor * 40) + (isFront ? 15 : 0);

              return (
                <div
                  key={look.id}
                  onClick={() => {
                    if (dragRef.current.moved) return;
                    if (isFront) {
                      setInspectLook(look);
                    } else {
                      snapToIndex(index);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (isFront) setInspectLook(look);
                      else snapToIndex(index);
                    }
                  }}
                  aria-label={`${look.title} — ${formatRp(look.price)}`}
                  style={{
                    width: `${cardWidth}px`,
                    height: `${cardHeight}px`,
                    transform: `rotateY(${thetaDeg}deg) translateZ(${orbitRadius}px) scale(${scale})`,
                    opacity,
                    zIndex,
                  }}
                  className={`absolute inset-0 rounded-2xl overflow-hidden cursor-pointer transition-[box-shadow,border-color] duration-200 focus-visible:outline-2 focus-visible:outline-[#F5DFBB] ${
                    isFront
                      ? 'border-2 border-[#F5DFBB] shadow-[0_28px_60px_rgba(0,0,0,0.65)]'
                      : 'border border-white/20 shadow-[0_16px_36px_rgba(0,0,0,0.45)]'
                  }`}
                >
                  <img
                    src={look.img}
                    alt={look.title}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none select-none"
                  />
                  {/* Subtle editorial gradient scrim at bottom of card */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#12070B]/92 via-[#12070B]/20 to-transparent"
                  />

                  <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4 text-left flex flex-col gap-1">
                    <div className="flex items-center gap-1.5 font-body text-[11px] text-[#F5DFBB]/90 truncate">
                      <span className="font-mono tabular-nums">{look.code}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{look.categoryLabel}</span>
                    </div>
                    <h2 className="font-headline text-base sm:text-lg text-[#FFF8F2] leading-snug line-clamp-1">
                      {look.title}
                    </h2>
                    <p className="font-mono text-xs sm:text-sm text-[#F5DFBB] tabular-nums">
                      {formatRp(look.price)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Circle Index Dots / Quick Jump Selector */}
        <div
          aria-label="Pilih posisi koleksi pada lingkaran putar"
          className="mt-1 flex items-center gap-2"
        >
          {visibleLooks.map((look, index) => {
            const active = index === activeIndex;
            return (
              <button
                key={look.id}
                type="button"
                onClick={() => snapToIndex(index)}
                aria-label={`Putar ke ${look.title}`}
                className={`px-2.5 py-1 rounded-full font-mono text-[11px] tabular-nums transition-colors ${
                  active
                    ? 'bg-[#F5DFBB] text-[#241A00] font-semibold'
                    : 'bg-[#211117]/80 text-[#FBF6F0]/75 border border-[#F5DFBB]/25 hover:text-[#FFF8F2]'
                }`}
              >
                {look.code}
              </button>
            );
          })}
        </div>
      </main>

      {/* Bottom Curated Look Spotlight Bar (Active Centerpiece Details + Actions) */}
      <section
        aria-label="Detail Koleksi Aktif"
        className="relative z-20 w-full max-w-6xl mx-auto px-4 md:px-8 pb-4 md:pb-6"
      >
        <div className="rounded-2xl bg-[#1D0F14]/90 border border-[#F5DFBB]/30 px-4 py-3.5 sm:px-6 sm:py-4 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0 flex-1 flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2 font-body text-xs text-[#F5DFBB]/90">
              <span className="font-mono tabular-nums">{activeLook.code}</span>
              <span aria-hidden="true">·</span>
              <span>{activeLook.maisonLine}</span>
              <span aria-hidden="true">·</span>
              <span>{activeLook.material}</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h3 className="font-headline text-lg sm:text-xl text-[#FFF8F2] truncate">
                {activeLook.title}
              </h3>
              <span className="font-mono text-sm sm:text-base text-[#F5DFBB] tabular-nums">
                {formatRp(activeLook.price)}
              </span>
            </div>
            <p className="font-body text-xs sm:text-sm text-[#FBF6F0]/80 line-clamp-2 max-w-2xl">
              {activeLook.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setInspectLook(activeLook)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F5DFBB] text-[#241A00] font-body text-xs font-semibold hover:bg-[#fae8cb] transition-colors whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                visibility
              </span>
              <span>Detail Koleksi</span>
            </button>

            {bookingSettings.privateFittingEnabled && (
              <button
                type="button"
                onClick={() => navigate('booking')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#981652] text-white font-body text-xs font-semibold hover:bg-[#b8336a] transition-colors whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  event_available
                </span>
                <span>Private Fitting</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('etalase', { cat: activeLook.linkedCatId })}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white/10 border border-[#F5DFBB]/35 text-[#FFF8F2] font-body text-xs hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Buka Etalase</span>
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Detail Inspection Modal */}
      {inspectLook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail ${inspectLook.title}`}
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectLook(null);
          }}
        >
          <div className="w-full sm:max-w-3xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#1D0F14] text-[#FFF8F2] border border-[#F5DFBB]/35 shadow-2xl grid grid-cols-1 sm:grid-cols-12 overflow-hidden">
            <div className="sm:col-span-5 bg-[#140A0D] min-h-[260px]">
              <img
                src={inspectLook.img}
                alt={inspectLook.title}
                referrerPolicy="no-referrer"
                draggable={false}
                className="w-full h-full object-cover pointer-events-none select-none"
              />
            </div>

            <div className="sm:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 font-body text-xs text-[#F5DFBB]">
                      <span className="font-mono tabular-nums">{inspectLook.code}</span>
                      <span aria-hidden="true">·</span>
                      <span>{inspectLook.maisonLine}</span>
                    </div>
                    <h2 className="font-headline text-2xl text-[#FFF8F2] mt-1 leading-snug">
                      {inspectLook.title}
                    </h2>
                    <p className="font-mono text-base text-[#F5DFBB] tabular-nums mt-1">
                      {formatRp(inspectLook.price)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setInspectLook(null)}
                    aria-label="Tutup detail koleksi"
                    className="w-9 h-9 rounded-full bg-white/10 text-[#FBF6F0] hover:bg-white/20 flex items-center justify-center shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>

                <p className="font-body text-sm text-[#FBF6F0]/85 leading-relaxed">
                  {inspectLook.description}
                </p>

                <div className="border-t border-[#F5DFBB]/20 pt-3 flex flex-col gap-1.5 text-xs text-[#FBF6F0]/80">
                  <p>
                    <span className="text-[#F5DFBB]">Material:</span> {inspectLook.material}
                  </p>
                  <p>
                    <span className="text-[#F5DFBB]">Ketersediaan:</span> {inspectLook.edition}
                  </p>
                </div>

                <ul className="flex flex-col gap-1.5 pt-1 text-xs text-[#FBF6F0]/85 list-disc pl-4">
                  {inspectLook.highlights.map((hl) => (
                    <li key={hl}>{hl}</li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#F5DFBB]/20">
                {bookingSettings.privateFittingEnabled && (
                  <button
                    type="button"
                    onClick={() => {
                      setInspectLook(null);
                      navigate('booking');
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F5DFBB] text-[#241A00] font-body text-xs font-semibold hover:bg-[#fae8cb] transition-colors whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      event_available
                    </span>
                    <span>Booking Private Fitting</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const cat = inspectLook.linkedCatId;
                    setInspectLook(null);
                    navigate('etalase', { cat });
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#981652] text-white font-body text-xs font-semibold hover:bg-[#b8336a] transition-colors whitespace-nowrap"
                >
                  <span>Lihat di Etalase</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setInspectLook(null);
                    navigate('ai-assistant');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-full bg-white/10 text-[#FFF8F2] font-body text-xs hover:bg-white/15 transition-colors whitespace-nowrap"
                >
                  <span>Konsultasi Balqis</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
