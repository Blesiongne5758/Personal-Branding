import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NavigationLeafletMap, NavMapStyleMode } from '../components/NavigationLeafletMap';
import { useAtelier } from '../context/AtelierContext';
import {
  extractTripCountry,
  isDomesticIndonesianTrip,
  MAP_PROVIDER_PRESETS,
} from '../data/initialData';
import { useScreenWakeLock } from '../hooks/useScreenWakeLock';
import {
  parseDirectGpsCoordinates,
  searchExternalGeocode,
} from '../lib/externalFashionSearch';
import { subscribeBalqisUiAction } from '../utils/balqisActions';

type DestinationCategoryFilter = 'all' | 'butik' | 'mitra' | 'domestik' | 'mancanegara' | 'spot';
type DistanceFilterMode = 'all' | '25km' | '100km';
type TravelMode = 'driving' | 'motorcycle' | 'walking';

interface NavDestination {
  id: string;
  name: string;
  subtitle: string;
  category: Exclude<DestinationCategoryFilter, 'all'> | 'custom';
  categoryLabel: string;
  lat: number;
  lng: number;
  accentHex: string;
}

interface RouteStep {
  instruction: string;
  roadName: string;
  distanceMeters: number;
  durationSeconds: number;
  maneuverType: string;
  maneuverModifier?: string;
  location: [number, number]; // [lat, lng]
}

interface ComputedRoute {
  id: string;
  label: string;
  source: 'osrm' | 'direct';
  points: Array<[number, number]>;
  distanceMeters: number;
  durationSeconds: number;
  steps: RouteStep[];
}

const DEFAULT_USER_ORIGIN = { lat: -6.2088, lng: 106.8456 };

const BOUTIQUE_DESTINATIONS: NavDestination[] = [
  {
    id: 'butik-thamrin',
    name: 'Bunawan Atelier Flagship Lounge',
    subtitle: 'Jl. M.H. Thamrin No. 28–30, Jakarta Pusat · Lounge & Fitting VIP',
    category: 'butik',
    categoryLabel: 'Butik Atelier',
    lat: -6.1931,
    lng: 106.822,
    accentHex: '#981652',
  },
  {
    id: 'butik-pi',
    name: 'Bunawan Private Corner · Plaza Indonesia',
    subtitle: 'Level 2 Luxury Atrium, Menteng, Jakarta Pusat',
    category: 'butik',
    categoryLabel: 'Butik Atelier',
    lat: -6.1938,
    lng: 106.8214,
    accentHex: '#981652',
  },
  {
    id: 'butik-senayan',
    name: 'Bunawan Couture Studio · Senayan City',
    subtitle: 'Jl. Asia Afrika Lot 19, Tanah Abang, Jakarta Selatan',
    category: 'butik',
    categoryLabel: 'Butik Atelier',
    lat: -6.2273,
    lng: 106.7975,
    accentHex: '#981652',
  },
  {
    id: 'butik-kemang',
    name: 'Bunawan Kemang Atelier & Pickup Hub',
    subtitle: 'Jl. Kemang Raya No. 45, Mampang Prapatan, Jakarta Selatan',
    category: 'butik',
    categoryLabel: 'Butik Atelier',
    lat: -6.2607,
    lng: 106.8141,
    accentHex: '#981652',
  },
];

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function computeBearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function normalizeAngleDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function shortestAngleDiffDeg(fromDeg: number, toDeg: number): number {
  return ((toDeg - fromDeg + 540) % 360) - 180;
}

function blendCircularAngleDeg(fromDeg: number, toDeg: number, weight: number): number {
  const diff = shortestAngleDiffDeg(fromDeg, toDeg);
  return normalizeAngleDeg(fromDeg + diff * weight);
}

interface RouteProjectionMatch {
  snappedLat: number;
  snappedLng: number;
  segmentIdx: number;
  fraction: number;
  lateralOffsetMeters: number;
  localBearingDeg: number;
  bearingDeg: number;
  traveledMeters: number;
  remainingMeters: number;
}

function buildRouteCumulativeMeters(points: Array<[number, number]>): number[] {
  if (points.length === 0) return [];
  const cum = [0];
  for (let i = 1; i < points.length; i += 1) {
    const segLen = haversineMeters(
      points[i - 1][0],
      points[i - 1][1],
      points[i][0],
      points[i][1]
    );
    cum.push(cum[i - 1] + segLen);
  }
  return cum;
}

function projectPointToRoutePolyline(
  user: { lat: number; lng: number },
  points: Array<[number, number]>,
  cumulativeMeters: number[],
  hintSegmentIdx = 0
): RouteProjectionMatch | null {
  if (points.length < 2) return null;

  const latRad = (user.lat * Math.PI) / 180;
  const mPerDegLat = 111132.92;
  const mPerDegLng = Math.max(1000, 111412.84 * Math.cos(latRad));

  const evaluateRange = (startIdx: number, endIdx: number) => {
    let bestSegIdx = startIdx;
    let bestT = 0;
    let bestLat = points[startIdx][0];
    let bestLng = points[startIdx][1];
    let bestDistMeters = Infinity;

    for (let i = startIdx; i <= endIdx; i += 1) {
      const aLat = points[i][0];
      const aLng = points[i][1];
      const bLat = points[i + 1][0];
      const bLng = points[i + 1][1];

      const ax = (aLng - user.lng) * mPerDegLng;
      const ay = (aLat - user.lat) * mPerDegLat;
      const bx = (bLng - user.lng) * mPerDegLng;
      const by = (bLat - user.lat) * mPerDegLat;

      const abx = bx - ax;
      const aby = by - ay;
      const abLenSq = abx * abx + aby * aby;

      let t = 0;
      if (abLenSq > 1e-6) {
        t = Math.max(0, Math.min(1, -(ax * abx + ay * aby) / abLenSq));
      }

      const qx = ax + abx * t;
      const qy = ay + aby * t;
      const dist = Math.hypot(qx, qy);

      if (dist < bestDistMeters) {
        bestDistMeters = dist;
        bestSegIdx = i;
        bestT = t;
        bestLat = aLat + (bLat - aLat) * t;
        bestLng = aLng + (bLng - aLng) * t;
      }
    }

    return {
      segIdx: bestSegIdx,
      t: bestT,
      lat: bestLat,
      lng: bestLng,
      distMeters: bestDistMeters,
    };
  };

  const maxSegIdx = points.length - 2;
  const globalBest = evaluateRange(0, maxSegIdx);
  let chosen = globalBest;

  if (hintSegmentIdx > 0 && hintSegmentIdx <= maxSegIdx) {
    const winStart = Math.max(0, hintSegmentIdx - 1);
    const winEnd = Math.min(maxSegIdx, hintSegmentIdx + 48);
    const forwardBest = evaluateRange(winStart, winEnd);
    if (forwardBest.distMeters <= globalBest.distMeters + 24) {
      chosen = forwardBest;
    }
  }

  const segStartCum = cumulativeMeters[chosen.segIdx] ?? 0;
  const segEndCum = cumulativeMeters[chosen.segIdx + 1] ?? segStartCum;
  const traveledMeters = segStartCum + (segEndCum - segStartCum) * chosen.t;
  const totalMeters = cumulativeMeters[cumulativeMeters.length - 1] ?? traveledMeters;
  const remainingMeters = Math.max(0, totalMeters - traveledMeters);

  // Strict local polyline tangent directly under the snapped point so vehicle triangle stays collinear
  const segStartPt = points[chosen.segIdx];
  const segEndPt = points[chosen.segIdx + 1];
  let tangentEndIdx = chosen.segIdx + 1;
  while (
    tangentEndIdx < points.length - 1 &&
    haversineMeters(chosen.lat, chosen.lng, points[tangentEndIdx][0], points[tangentEndIdx][1]) < 3
  ) {
    tangentEndIdx += 1;
  }
  const tangentEndPt = points[tangentEndIdx] || segEndPt;
  const localBearingDeg =
    haversineMeters(segStartPt[0], segStartPt[1], tangentEndPt[0], tangentEndPt[1]) >= 0.8
      ? computeBearingDeg(segStartPt[0], segStartPt[1], tangentEndPt[0], tangentEndPt[1])
      : computeBearingDeg(segStartPt[0], segStartPt[1], segEndPt[0], segEndPt[1]);

  // Smooth ~24m lookahead on polyline for camera heading-up orientation
  let aheadIdx = chosen.segIdx + 1;
  while (
    aheadIdx < points.length - 1 &&
    (cumulativeMeters[aheadIdx] ?? segEndCum) - traveledMeters < 24
  ) {
    aheadIdx += 1;
  }
  const aheadPt = points[aheadIdx] || segEndPt;
  const bearingDeg =
    haversineMeters(chosen.lat, chosen.lng, aheadPt[0], aheadPt[1]) >= 2
      ? computeBearingDeg(chosen.lat, chosen.lng, aheadPt[0], aheadPt[1])
      : localBearingDeg;

  return {
    snappedLat: Number(chosen.lat.toFixed(6)),
    snappedLng: Number(chosen.lng.toFixed(6)),
    segmentIdx: chosen.segIdx,
    fraction: chosen.t,
    lateralOffsetMeters: chosen.distMeters,
    localBearingDeg,
    bearingDeg,
    traveledMeters,
    remainingMeters,
  };
}

interface DeviceOrientationEventExtended extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

interface DeviceOrientationPermissionStatic {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

function extractDeviceCompassHeading(evt: DeviceOrientationEvent): {
  headingDeg: number;
  isAbsolute: boolean;
} | null {
  const ext = evt as DeviceOrientationEventExtended;
  if (typeof ext.webkitCompassHeading === 'number' && Number.isFinite(ext.webkitCompassHeading)) {
    return { headingDeg: normalizeAngleDeg(ext.webkitCompassHeading), isAbsolute: true };
  }
  if (typeof evt.alpha === 'number' && Number.isFinite(evt.alpha)) {
    const screenAngle =
      typeof window !== 'undefined' && window.screen?.orientation?.angle
        ? Number(window.screen.orientation.angle) || 0
        : 0;
    const rawHeading = 360 - evt.alpha + screenAngle;
    return { headingDeg: normalizeAngleDeg(rawHeading), isAbsolute: Boolean(evt.absolute) };
  }
  return null;
}

function cardinalDirectionId(deg: number): string {
  const dirs = ['Utara', 'Timur Laut', 'Timur', 'Tenggara', 'Selatan', 'Barat Daya', 'Barat', 'Barat Laut'];
  return dirs[Math.round(normalizeAngleDeg(deg) / 45) % 8];
}

function formatDistanceId(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 m';
  if (meters < 1000) return `${Math.round(meters)} m`;
  if (meters < 10000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters / 1000)} km`;
}

function formatDurationId(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '1 mnt';
  const totalMins = Math.max(1, Math.round(seconds / 60));
  if (totalMins < 60) return `${totalMins} mnt`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs} jam ${mins} mnt` : `${hrs} jam`;
}

function formatArrivalClock(seconds: number): string {
  const arrival = new Date(Date.now() + Math.max(60, seconds) * 1000);
  return arrival.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getManeuverIcon(type: string, modifier?: string): string {
  if (type === 'arrive') return 'flag';
  if (type === 'roundabout' || type === 'rotary') return 'roundabout_right';
  if (type === 'fork') {
    return modifier?.includes('left') ? 'fork_left' : 'fork_right';
  }
  if (modifier === 'uturn') return 'u_turn_left';
  if (modifier === 'sharp left') return 'turn_sharp_left';
  if (modifier === 'sharp right') return 'turn_sharp_right';
  if (modifier === 'slight left') return 'turn_slight_left';
  if (modifier === 'slight right') return 'turn_slight_right';
  if (modifier === 'left') return 'turn_left';
  if (modifier === 'right') return 'turn_right';
  return 'straight';
}

function translateManeuverId(type: string, modifier: string | undefined, roadName: string, destName: string): string {
  const street = roadName ? ` ke ${roadName}` : '';
  if (type === 'arrive') return `Anda telah tiba di ${destName}`;
  if (type === 'depart') return roadName ? `Mulai perjalanan menuju ${roadName}` : `Lurus mengikuti rute`;
  if (type === 'roundabout' || type === 'rotary') return `Masuk bundaran lalu keluar${street}`;
  if (type === 'merge') return `Gabung ke jalur${street}`;
  if (type === 'fork') {
    return modifier?.includes('left')
      ? `Ambil percabangan kiri${street}`
      : `Ambil percabangan kanan${street}`;
  }
  switch (modifier) {
    case 'uturn':
      return `Putar balik${street}`;
    case 'sharp left':
      return `Belok tajam ke kiri${street}`;
    case 'sharp right':
      return `Belok tajam ke kanan${street}`;
    case 'slight left':
      return `Serong ke kiri${street}`;
    case 'slight right':
      return `Serong ke kanan${street}`;
    case 'left':
      return `Belok kiri${street}`;
    case 'right':
      return `Belok kanan${street}`;
    default:
      return roadName ? `Lurus terus di ${roadName}` : 'Lurus terus mengikuti jalur';
  }
}

interface NavCompassRoseProps {
  headingDeg: number;
  headingUp: boolean;
  followUser: boolean;
  theme?: 'dark' | 'light';
  size?: number;
}

function NavCompassRose({
  headingDeg,
  headingUp,
  followUser,
  theme = 'dark',
  size = 48,
}: NavCompassRoseProps) {
  const isHeadingUpActive = headingUp && followUser;
  const dialRotDeg = isHeadingUpActive ? -headingDeg : 0;
  const lubberRotDeg = isHeadingUpActive ? 0 : headingDeg;
  const isDark = theme === 'dark';

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible"
      >
        {/* Outer compass ring */}
        <circle
          cx="32"
          cy="32"
          r="29"
          fill={isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 253, 248, 0.95)'}
          stroke={isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(152, 22, 82, 0.28)'}
          strokeWidth="1.5"
        />

        {/* Rotating cardinal dial (U/T/S/B + North needle) */}
        <g
          style={{
            transform: `rotate(${dialRotDeg}deg)`,
            transformOrigin: '32px 32px',
            transition: 'transform 0.2s linear',
          }}
        >
          {/* 12 compass graduation ticks */}
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
            const isMajor = deg % 90 === 0;
            return (
              <line
                key={deg}
                x1="32"
                y1={isMajor ? 5 : 6.5}
                x2="32"
                y2={isMajor ? 9.5 : 8.5}
                stroke={
                  deg === 0
                    ? '#E11D48'
                    : isDark
                      ? isMajor
                        ? 'rgba(255,255,255,0.7)'
                        : 'rgba(255,255,255,0.3)'
                      : isMajor
                        ? 'rgba(36,24,28,0.65)'
                        : 'rgba(36,24,28,0.28)'
                }
                strokeWidth={isMajor ? '1.6' : '1'}
                transform={`rotate(${deg} 32 32)`}
              />
            );
          })}

          {/* North (U), East (T), South (S), West (B) letters */}
          <text
            x="32"
            y="16.5"
            textAnchor="middle"
            fill="#FB7185"
            fontSize="8.5"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            U
          </text>
          <text
            x="49.5"
            y="34.8"
            textAnchor="middle"
            fill={isDark ? 'rgba(255,255,255,0.72)' : 'rgba(36,24,28,0.72)'}
            fontSize="7"
            fontWeight="700"
            fontFamily="system-ui, sans-serif"
          >
            T
          </text>
          <text
            x="32"
            y="53"
            textAnchor="middle"
            fill={isDark ? 'rgba(255,255,255,0.58)' : 'rgba(36,24,28,0.55)'}
            fontSize="7"
            fontWeight="700"
            fontFamily="system-ui, sans-serif"
          >
            S
          </text>
          <text
            x="14.5"
            y="34.8"
            textAnchor="middle"
            fill={isDark ? 'rgba(255,255,255,0.72)' : 'rgba(36,24,28,0.72)'}
            fontSize="7"
            fontWeight="700"
            fontFamily="system-ui, sans-serif"
          >
            B
          </text>

          {/* True North needle (crimson) + South tail */}
          <polygon points="32,19 34.4,32 29.6,32" fill="#E11D48" />
          <polygon
            points="32,45 34.4,32 29.6,32"
            fill={isDark ? 'rgba(255,255,255,0.28)' : 'rgba(100,116,139,0.42)'}
          />
        </g>

        {/* Forward Vehicle / Travel Direction Marker (points straight UP in Heading-Up mode) */}
        <g
          style={{
            transform: `rotate(${lubberRotDeg}deg)`,
            transformOrigin: '32px 32px',
            transition: 'transform 0.2s linear',
          }}
        >
          <polygon
            points="32,20 37,33 32,30.2 27,33"
            fill="#10B981"
            stroke={isDark ? '#022C22' : '#FFFFFF'}
            strokeWidth="1"
          />
        </g>

        <circle
          cx="32"
          cy="32"
          r="2.4"
          fill={isDark ? '#F8FAFC' : '#24181C'}
          stroke="#10B981"
          strokeWidth="1"
        />
      </svg>
    </div>
  );
}

export function MapNavScreen() {
  const {
    goBack,
    params,
    trips,
    tripPosts,
    mapSettings,
    customMapDestinations,
    addCustomMapDestination,
    removeCustomMapDestination,
    updateCustomMapDestinationName,
    aiStandbySpeaking,
    showToast,
  } = useAtelier();

  const [categoryFilter, setCategoryFilter] = useState<DestinationCategoryFilter>('all');
  const [distanceFilter, setDistanceFilter] = useState<DistanceFilterMode>('all');
  const [searchText, setSearchText] = useState('');
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [remoteResults, setRemoteResults] = useState<NavDestination[]>([]);
  const [customDestination, setCustomDestination] = useState<NavDestination | null>(null);
  const [editingPinId, setEditingPinId] = useState<string | null>(null);
  const [editingPinName, setEditingPinName] = useState('');
  const [paramDestNameOverride, setParamDestNameOverride] = useState<string | null>(null);

  const [selectedDestId, setSelectedDestId] = useState<string>(() =>
    typeof params.destLat === 'number' &&
    typeof params.destLng === 'number' &&
    Number.isFinite(params.destLat) &&
    Number.isFinite(params.destLng)
      ? 'param-dest'
      : BOUTIQUE_DESTINATIONS[0].id
  );
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>(DEFAULT_USER_ORIGIN);
  const [hasRealGps, setHasRealGps] = useState(false);
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [liveSpeedKmh, setLiveSpeedKmh] = useState<number>(0);
  const [liveHeadingDeg, setLiveHeadingDeg] = useState<number>(0);
  const [deviceCompassDeg, setDeviceCompassDeg] = useState<number | null>(null);
  const [hasAbsoluteCompass, setHasAbsoluteCompass] = useState(false);

  // Route & Navigation State
  const [travelMode, setTravelMode] = useState<TravelMode>('driving');
  const [computedRoute, setComputedRoute] = useState<ComputedRoute | null>(null);
  const [alternativeRoutes, setAlternativeRoutes] = useState<ComputedRoute[]>([]);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [isRerouting, setIsRerouting] = useState(false);
  const [isOffRoute, setIsOffRoute] = useState(false);

  const [isNavigating, setIsNavigating] = useState(false);
  const [followUser, setFollowUser] = useState(true);
  const [overviewFollow, setOverviewFollow] = useState(false);
  const [headingUp, setHeadingUp] = useState(true);
  const [navMapStyle, setNavMapStyle] = useState<NavMapStyleMode>('admin');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [stepsDrawerOpen, setStepsDrawerOpen] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [zoomSignal, setZoomSignal] = useState(0);
  const [zoomDelta, setZoomDelta] = useState(0);
  const [previewStepsOpen, setPreviewStepsOpen] = useState(false);
  const mapSectionRef = useRef<HTMLElement | null>(null);
  const [fitSignal, setFitSignal] = useState(0);
  const [mobileSheetSnap, setMobileSheetSnap] = useState<'peek' | 'half' | 'full'>('peek');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const mobileSheetRef = useRef<HTMLDivElement | null>(null);
  const sheetDragRef = useRef<{
    startY: number;
    startHeight: number;
    pointerId: number;
    moved: boolean;
  } | null>(null);

  const adminMapLabel = useMemo(() => {
    const presetLabel = MAP_PROVIDER_PRESETS[mapSettings.provider]?.label;
    if (presetLabel) return presetLabel.split('(')[0].trim();
    return mapSettings.provider === 'custom' ? 'Peta Kustom Admin' : mapSettings.provider;
  }, [mapSettings.provider]);

  useEffect(() => {
    setNavMapStyle('admin');
  }, [mapSettings.provider, mapSettings.tileUrl]);

  const lastSpokenStepRef = useRef<string>('');
  const navSpeechActiveRef = useRef(false);
  const watchIdRef = useRef<number | null>(null);
  const autoStartedRef = useRef(false);
  const hasAbsoluteCompassRef = useRef(false);
  const hasRealGpsRef = useRef(false);
  const filteredGpsRef = useRef<{ lat: number; lng: number; ts: number; accuracy: number | null } | null>(null);
  const gpsCourseDegRef = useRef<number | null>(null);
  const routeLockSegIdxRef = useRef(0);
  const computedRouteRef = useRef<ComputedRoute | null>(null);
  const alternativeRoutesRef = useRef<ComputedRoute[]>([]);
  const travelModeRef = useRef<TravelMode>(travelMode);
  const isNavigatingRef = useRef(false);
  const offRouteSamplesRef = useRef<{ count: number; firstTs: number }>({ count: 0, firstTs: 0 });
  const lastRerouteAtRef = useRef<number>(0);
  const hasSyncedInitialGpsRouteRef = useRef<boolean>(false);
  const speakInstructionRef = useRef<(text: string) => void>(() => {});

  computedRouteRef.current = computedRoute;
  alternativeRoutesRef.current = alternativeRoutes;
  travelModeRef.current = travelMode;
  hasRealGpsRef.current = hasRealGps;
  isNavigatingRef.current = isNavigating;

  // Keep device screen awake while full-screen navigation is active
  const { wakeLockStatus, isScreenAwake } = useScreenWakeLock(isNavigating);

  // Assemble destination catalog
  const allDestinations = useMemo<NavDestination[]>(() => {
    const list: NavDestination[] = [...BOUTIQUE_DESTINATIONS];

    trips.forEach((t) => {
      const isDom = isDomesticIndonesianTrip(t);
      const country = extractTripCountry(t);
      list.push({
        id: `trip-${t.key}`,
        name: `${t.city} · ${t.dest}`,
        subtitle: `${t.spot} (${isDom ? 'Domestik RI' : country}) · ${t.dates}`,
        category: isDom ? 'domestik' : 'mancanegara',
        categoryLabel: isDom ? 'Domestik RI' : 'Mancanegara',
        lat: t.lat,
        lng: t.lng,
        accentHex: isDom ? '#047857' : '#7C3AED',
      });
    });

    tripPosts.forEach((p) => {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return;
      list.push({
        id: `post-${p.id}`,
        name: p.locationName,
        subtitle: `Spot oleh @${p.authorName}${p.caption ? ` · ${p.caption}` : ''}`,
        category: 'spot',
        categoryLabel: 'Spot Pengunjung',
        lat: p.lat,
        lng: p.lng,
        accentHex: '#B45309',
      });
    });

    customMapDestinations.forEach((cp) => {
      if (!Number.isFinite(cp.lat) || !Number.isFinite(cp.lng)) return;
      const isMitraPin = cp.addedBy === 'mitra' || cp.id.startsWith('custom-pin-mitra-');
      list.push({
        id: cp.id,
        name: cp.name,
        subtitle: cp.subtitle,
        category: isMitraPin ? 'mitra' : 'custom',
        categoryLabel: isMitraPin
          ? cp.categoryLabel || 'Mitra Bunawan'
          : cp.categoryLabel || (cp.addedBy === 'balqis' ? 'Pin Balqis AI' : 'Pin Tersimpan'),
        lat: cp.lat,
        lng: cp.lng,
        accentHex: isMitraPin ? '#0F766E' : '#981652',
      });
    });

    remoteResults.forEach((r) => {
      if (!list.some((existing) => existing.id === r.id)) {
        list.push(r);
      }
    });

    if (customDestination) {
      const alreadySaved = list.some(
        (existing) =>
          Math.abs(existing.lat - customDestination.lat) < 0.00025 &&
          Math.abs(existing.lng - customDestination.lng) < 0.00025
      );
      if (!alreadySaved) {
        list.unshift(customDestination);
      }
    }

    if (
      typeof params.destLat === 'number' &&
      typeof params.destLng === 'number' &&
      Number.isFinite(params.destLat) &&
      Number.isFinite(params.destLng)
    ) {
      const hasMatchingCustom = customMapDestinations.some(
        (cp) =>
          Math.abs(cp.lat - (params.destLat as number)) < 0.0003 &&
          Math.abs(cp.lng - (params.destLng as number)) < 0.0003
      );
      if (!hasMatchingCustom) {
        list.unshift({
          id: 'param-dest',
          name: paramDestNameOverride || params.destName || 'Tujuan Terpilih',
          subtitle: `Koordinat ${params.destLat.toFixed(4)}, ${params.destLng.toFixed(4)}`,
          category: 'custom',
          categoryLabel: 'Tujuan Pilihan',
          lat: params.destLat,
          lng: params.destLng,
          accentHex: '#981652',
        });
      }
    }

    return list;
  }, [
    trips,
    tripPosts,
    customMapDestinations,
    remoteResults,
    customDestination,
    params.destLat,
    params.destLng,
    params.destName,
    paramDestNameOverride,
  ]);

  // Enrich with distance from userCoords
  const destinationsWithDistance = useMemo(() => {
    return allDestinations.map((dest) => ({
      ...dest,
      distanceMeters: haversineMeters(userCoords.lat, userCoords.lng, dest.lat, dest.lng),
    }));
  }, [allDestinations, userCoords.lat, userCoords.lng]);

  // Filter destinations by category, distance, and search text
  const filteredDestinations = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return destinationsWithDistance
      .filter((d) => {
        if (categoryFilter !== 'all' && d.category !== categoryFilter && d.category !== 'custom') {
          return false;
        }
        if (distanceFilter === '25km' && d.distanceMeters > 25000 && d.category !== 'custom') {
          return false;
        }
        if (distanceFilter === '100km' && d.distanceMeters > 100000 && d.category !== 'custom') {
          return false;
        }
        if (q) {
          const hay = `${d.name} ${d.subtitle} ${d.categoryLabel}`.toLowerCase();
          return hay.includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        if (a.id === selectedDestId) return -1;
        if (b.id === selectedDestId) return 1;
        return a.distanceMeters - b.distanceMeters;
      });
  }, [destinationsWithDistance, categoryFilter, distanceFilter, searchText, selectedDestId]);

  const selectedDestination = useMemo(() => {
    return (
      destinationsWithDistance.find((d) => d.id === selectedDestId) ||
      filteredDestinations[0] ||
      destinationsWithDistance[0]
    );
  }, [destinationsWithDistance, filteredDestinations, selectedDestId]);

  const selectedDestinationRef = useRef(selectedDestination);
  selectedDestinationRef.current = selectedDestination;

  const requestSingleGps = useCallback(
    (silent = false) => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        if (!silent) showToast('GPS tidak didukung di browser ini — menggunakan posisi default Jakarta.');
        return;
      }
      setGpsLoading(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const nextCoords = {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
          };
          const acc =
            typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
              ? Math.max(1, Math.round(pos.coords.accuracy))
              : null;

          filteredGpsRef.current = {
            lat: nextCoords.lat,
            lng: nextCoords.lng,
            ts: Date.now(),
            accuracy: acc,
          };
          routeLockSegIdxRef.current = 0;
          setUserCoords(nextCoords);
          setGpsAccuracyMeters(acc);
          if (typeof pos.coords.heading === 'number' && Number.isFinite(pos.coords.heading)) {
            gpsCourseDegRef.current = normalizeAngleDeg(pos.coords.heading);
            setLiveHeadingDeg(normalizeAngleDeg(pos.coords.heading));
          }
          if (typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed)) {
            setLiveSpeedKmh(Math.max(0, Math.round(pos.coords.speed * 3.6)));
          }
          setHasRealGps(true);
          setGpsLoading(false);
          if (!silent && selectedDestinationRef.current) {
            void fetchRouteRef.current(
              nextCoords,
              selectedDestinationRef.current,
              travelModeRef.current,
              { silentReroute: true }
            );
          }
          if (!silent) showToast('Posisi GPS Anda diperbarui');
        },
        () => {
          setGpsLoading(false);
          if (!silent) {
            showToast('Sinyal GPS belum aktif. Menampilkan posisi awal Jakarta.');
          }
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 }
      );
    },
    [showToast]
  );

  // Initial quiet GPS check
  useEffect(() => {
    requestSingleGps(true);
  }, [requestSingleGps]);

  // Compute route between userCoords and selectedDestination
  const fetchRouteToDestination = useCallback(
    async (
      origin: { lat: number; lng: number },
      dest: NavDestination,
      mode: TravelMode,
      options?: { silentReroute?: boolean }
    ) => {
      const silentReroute = Boolean(options?.silentReroute);
      if (silentReroute) {
        setIsRerouting(true);
      } else {
        setLoadingRoute(true);
        // Clear previous route immediately so users never see a stale line when selecting a new address
        if (!isNavigatingRef.current) {
          setComputedRoute(null);
          setAlternativeRoutes([]);
        }
      }
      const profile = mode === 'walking' ? 'foot' : 'driving';
      const fallbackSpeedMps = mode === 'walking' ? 1.35 : mode === 'motorcycle' ? 11.5 : 10.0;

      try {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 7500);
        const url = `https://router.project-osrm.org/route/v1/${profile}/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson&steps=true&alternatives=3`;
        const res = await fetch(url, { signal: controller.signal });
        window.clearTimeout(timeoutId);

        if (res.ok) {
          const data = (await res.json()) as {
            code?: string;
            routes?: Array<{
              distance: number;
              duration: number;
              geometry?: { coordinates?: Array<[number, number]> };
              legs?: Array<{
                steps?: Array<{
                  distance: number;
                  duration: number;
                  name?: string;
                  maneuver?: {
                    type?: string;
                    modifier?: string;
                    location?: [number, number];
                  };
                }>;
              }>;
            }>;
          };

          const rawRoutes = (data.routes || []).filter(
            (r) => r?.geometry?.coordinates && r.geometry.coordinates.length >= 2
          );
          if (data.code === 'Ok' && rawRoutes.length > 0) {
            const parsedRoutes: ComputedRoute[] = rawRoutes.slice(0, 3).map((route, rIdx) => {
              const coords = route.geometry?.coordinates || [];
              const points: Array<[number, number]> = coords.map(([lng, lat]) => [lat, lng]);
              const rawSteps = route.legs?.[0]?.steps || [];
              const steps: RouteStep[] = rawSteps.map((s) => {
                const mType = s.maneuver?.type || 'continue';
                const mMod = s.maneuver?.modifier;
                const road = (s.name || '').trim();
                const loc = s.maneuver?.location;
                return {
                  instruction: translateManeuverId(mType, mMod, road, dest.name),
                  roadName: road || dest.name,
                  distanceMeters: s.distance || 0,
                  durationSeconds: s.duration || 0,
                  maneuverType: mType,
                  maneuverModifier: mMod,
                  location: loc ? [loc[1], loc[0]] : [dest.lat, dest.lng],
                };
              });

              const adjustedDuration =
                mode === 'motorcycle' ? Math.round(route.duration * 0.82) : Math.round(route.duration);

              return {
                id: `osrm-${rIdx}-${Date.now()}`,
                label: rIdx === 0 ? 'Rute Tercepat' : `Alternatif ${rIdx}`,
                source: 'osrm',
                points,
                distanceMeters: route.distance,
                durationSeconds: adjustedDuration,
                steps:
                  steps.length > 0
                    ? steps
                    : [
                        {
                          instruction: `Ikuti jalur menuju ${dest.name}`,
                          roadName: dest.name,
                          distanceMeters: route.distance,
                          durationSeconds: adjustedDuration,
                          maneuverType: 'depart',
                          location: [origin.lat, origin.lng],
                        },
                        {
                          instruction: `Anda tiba di ${dest.name}`,
                          roadName: dest.name,
                          distanceMeters: 0,
                          durationSeconds: 0,
                          maneuverType: 'arrive',
                          location: [dest.lat, dest.lng],
                        },
                      ],
              };
            });

            routeLockSegIdxRef.current = 0;
            offRouteSamplesRef.current = { count: 0, firstTs: 0 };

            setAlternativeRoutes(parsedRoutes);
            setComputedRoute(parsedRoutes[0]);
            setIsOffRoute(false);
            setActiveStepIdx(0);
            setLoadingRoute(false);
            setIsRerouting(false);
            if (!silentReroute && !isNavigatingRef.current) {
              setFitSignal((s) => s + 1);
            }
            return;
          }
        }
      } catch {
        // Fallback to direct geodesic leg cleanly
      }

      const directDist = haversineMeters(origin.lat, origin.lng, dest.lat, dest.lng);
      const bearing = computeBearingDeg(origin.lat, origin.lng, dest.lat, dest.lng);
      const estSeconds = Math.max(60, Math.round(directDist / fallbackSpeedMps));

      // Create intermediate interpolated points so route snapping stays dense on fallback lines
      const stepsCount = 24;
      const points: Array<[number, number]> = [];
      for (let i = 0; i <= stepsCount; i += 1) {
        const t = i / stepsCount;
        points.push([
          origin.lat + (dest.lat - origin.lat) * t,
          origin.lng + (dest.lng - origin.lng) * t,
        ]);
      }

      routeLockSegIdxRef.current = 0;
      offRouteSamplesRef.current = { count: 0, firstTs: 0 };

      const directRoute: ComputedRoute = {
        id: `direct-${Date.now()}`,
        label: 'Jalur Langsung',
        source: 'direct',
        points,
        distanceMeters: directDist,
        durationSeconds: estSeconds,
        steps: [
          {
            instruction: `Arahkan perjalanan ke ${cardinalDirectionId(bearing)} (${Math.round(bearing)}°) menuju ${dest.name}`,
            roadName: `Arah ${cardinalDirectionId(bearing)}`,
            distanceMeters: directDist,
            durationSeconds: estSeconds,
            maneuverType: 'depart',
            location: [origin.lat, origin.lng],
          },
          {
            instruction: `Anda telah tiba di ${dest.name}`,
            roadName: dest.name,
            distanceMeters: 0,
            durationSeconds: 0,
            maneuverType: 'arrive',
            location: [dest.lat, dest.lng],
          },
        ],
      };
      setAlternativeRoutes([directRoute]);
      setComputedRoute(directRoute);
      setIsOffRoute(false);
      setActiveStepIdx(0);
      setLoadingRoute(false);
      setIsRerouting(false);
      if (!silentReroute && !isNavigatingRef.current) {
        setFitSignal((s) => s + 1);
      }
    },
    []
  );

  const fetchRouteRef = useRef(fetchRouteToDestination);
  fetchRouteRef.current = fetchRouteToDestination;

  // Recompute route whenever destination or travel mode changes
  useEffect(() => {
    if (!selectedDestination) return;
    void fetchRouteToDestination(userCoords, selectedDestination, travelMode);
  }, [selectedDestination?.id, selectedDestination?.lat, selectedDestination?.lng, travelMode, fetchRouteToDestination]);

  // Recompute initial route as soon as first real GPS fix lands away from default Jakarta coordinate
  useEffect(() => {
    if (!hasRealGps || hasSyncedInitialGpsRouteRef.current || !selectedDestination) return;
    hasSyncedInitialGpsRouteRef.current = true;
    void fetchRouteToDestination(userCoords, selectedDestination, travelMode, {
      silentReroute: isNavigating,
    });
  }, [hasRealGps, selectedDestination, travelMode, isNavigating, userCoords, fetchRouteToDestination]);

  // Sync destination when explicit coordinates are passed in navigation params
  useEffect(() => {
    if (
      typeof params.destLat === 'number' &&
      typeof params.destLng === 'number' &&
      Number.isFinite(params.destLat) &&
      Number.isFinite(params.destLng)
    ) {
      const matchedSaved = customMapDestinations.find(
        (cp) =>
          Math.abs(cp.lat - (params.destLat as number)) < 0.0003 &&
          Math.abs(cp.lng - (params.destLng as number)) < 0.0003
      );
      setSelectedDestId(matchedSaved ? matchedSaved.id : 'param-dest');
      setFitSignal((s) => s + 1);
      if (params.navAutoStart) {
        setIsNavigating(true);
        setFollowUser(true);
      }
    }
  }, [params.destLat, params.destLng, params.navAutoStart, customMapDestinations]);

  // Auto-launch full-screen navigation when opened via dropdown "Navigasi" button or Post Trip post
  useEffect(() => {
    autoStartedRef.current = false;
  }, [params.destLat, params.destLng, params.navAutoStart]);

  useEffect(() => {
    if (params.navAutoStart && !autoStartedRef.current && selectedDestination) {
      autoStartedRef.current = true;
      if (params.destLat && params.destLng) {
        const matchedSaved = customMapDestinations.find(
          (cp) =>
            Math.abs(cp.lat - (params.destLat as number)) < 0.0003 &&
            Math.abs(cp.lng - (params.destLng as number)) < 0.0003
        );
        setSelectedDestId(matchedSaved ? matchedSaved.id : 'param-dest');
      }
      setIsNavigating(true);
      setFollowUser(true);
    }
  }, [params.navAutoStart, params.destLat, params.destLng, selectedDestination, customMapDestinations]);

  // Speak navigation guidance helper (never interrupts active Balqis Standby speech)
  const speakInstructionId = useCallback(
    (text: string) => {
      if (
        !voiceEnabled ||
        aiStandbySpeaking ||
        typeof window === 'undefined' ||
        !('speechSynthesis' in window)
      ) {
        return;
      }
      if (!text || lastSpokenStepRef.current === text) return;
      lastSpokenStepRef.current = text;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'id-ID';
        utter.rate = 1.02;
        navSpeechActiveRef.current = true;
        utter.onend = () => {
          navSpeechActiveRef.current = false;
        };
        utter.onerror = () => {
          navSpeechActiveRef.current = false;
        };
        window.speechSynthesis.speak(utter);
      } catch {
        navSpeechActiveRef.current = false;
      }
    },
    [voiceEnabled, aiStandbySpeaking]
  );
  speakInstructionRef.current = speakInstructionId;

  // Request iOS Safari compass permission when starting navigation or tapping compass
  const requestDeviceCompassAccess = useCallback(async () => {
    if (typeof window === 'undefined') return;
    const ctor = (
      window as unknown as {
        DeviceOrientationEvent?: DeviceOrientationPermissionStatic;
      }
    ).DeviceOrientationEvent;
    if (ctor && typeof ctor.requestPermission === 'function') {
      try {
        await ctor.requestPermission();
      } catch {
        // Permission dismissed or unavailable in embedded preview
      }
    }
  }, []);

  // Live device compass sensor (magnetometer / deviceorientationabsolute)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleOrientation = (evt: Event) => {
      const parsed = extractDeviceCompassHeading(evt as DeviceOrientationEvent);
      if (!parsed) return;
      if (parsed.isAbsolute) {
        hasAbsoluteCompassRef.current = true;
        setHasAbsoluteCompass(true);
      } else if (hasAbsoluteCompassRef.current) {
        return;
      }

      setDeviceCompassDeg((prev) =>
        prev === null ? parsed.headingDeg : blendCircularAngleDeg(prev, parsed.headingDeg, 0.28)
      );
    };

    window.addEventListener('deviceorientationabsolute', handleOrientation, true);
    window.addEventListener('deviceorientation', handleOrientation, true);

    return () => {
      window.removeEventListener('deviceorientationabsolute', handleOrientation, true);
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, []);

  // Precompute cumulative distance markers along the active route polyline
  const routeCumulativeMeters = useMemo(
    () => buildRouteCumulativeMeters(computedRoute?.points || []),
    [computedRoute?.points]
  );

  // Exact perpendicular projection of vehicle onto animated route line + monotonic segment lock
  const routeProjection = useMemo<RouteProjectionMatch | null>(() => {
    if (!computedRoute?.points || computedRoute.points.length < 2) return null;
    return projectPointToRoutePolyline(
      userCoords,
      computedRoute.points,
      routeCumulativeMeters,
      routeLockSegIdxRef.current
    );
  }, [userCoords.lat, userCoords.lng, computedRoute?.points, routeCumulativeMeters]);

  const routeLockToleranceMeters = isNavigating
    ? Math.min(115, Math.max(60, (gpsAccuracyMeters ?? 24) * 2.0))
    : Math.min(92, Math.max(48, (gpsAccuracyMeters ?? 24) * 1.75));

  const isRouteLocked = Boolean(
    routeProjection && routeProjection.lateralOffsetMeters <= routeLockToleranceMeters
  );

  useEffect(() => {
    if (isRouteLocked && routeProjection) {
      routeLockSegIdxRef.current = routeProjection.segmentIdx;
    }
  }, [isRouteLocked, routeProjection?.segmentIdx]);

  // Keep triangle marker strictly locked onto the route polyline while navigating (until alternative route replaces it)
  const lockedUserCoords = useMemo(() => {
    if (routeProjection && (isRouteLocked || (isNavigating && !isRerouting))) {
      return {
        lat: routeProjection.snappedLat,
        lng: routeProjection.snappedLng,
      };
    }
    return userCoords;
  }, [isRouteLocked, isNavigating, isRerouting, routeProjection?.snappedLat, routeProjection?.snappedLng, userCoords]);

  // Split route into passed trail behind vehicle + animated guide line ahead to destination
  const { passedRoutePoints, remainingRoutePoints } = useMemo(() => {
    const pts = computedRoute?.points || [];
    if (pts.length < 2 || !isRouteLocked || !routeProjection) {
      return {
        passedRoutePoints: [] as Array<[number, number]>,
        remainingRoutePoints: pts,
      };
    }

    const snapPt: [number, number] = [routeProjection.snappedLat, routeProjection.snappedLng];
    const passed = pts.slice(0, routeProjection.segmentIdx + 1);
    passed.push(snapPt);

    const remaining: Array<[number, number]> = [
      snapPt,
      ...pts.slice(routeProjection.segmentIdx + 1),
    ];

    return {
      passedRoutePoints: passed.length >= 2 ? passed : [],
      remainingRoutePoints: remaining.length >= 2 ? remaining : pts,
    };
  }, [computedRoute?.points, isRouteLocked, routeProjection]);

  const isVehicleMoving = liveSpeedKmh >= 2.5;

  // Always orient forward following the route lookahead tangent during navigation
  const navHeadingDeg = useMemo(() => {
    if (routeProjection && (isNavigating || isRouteLocked)) {
      if (isNavigating) {
        if (
          isVehicleMoving &&
          gpsCourseDegRef.current !== null &&
          Math.abs(shortestAngleDiffDeg(gpsCourseDegRef.current, routeProjection.bearingDeg)) <= 35
        ) {
          return blendCircularAngleDeg(
            gpsCourseDegRef.current,
            routeProjection.bearingDeg,
            0.90
          );
        }
        return routeProjection.bearingDeg;
      }

      if (isVehicleMoving) {
        if (
          gpsCourseDegRef.current !== null &&
          Math.abs(shortestAngleDiffDeg(gpsCourseDegRef.current, routeProjection.bearingDeg)) <= 70
        ) {
          return blendCircularAngleDeg(
            gpsCourseDegRef.current,
            routeProjection.bearingDeg,
            0.88
          );
        }
        return routeProjection.bearingDeg;
      }

      if (
        overviewFollow &&
        deviceCompassDeg !== null &&
        Math.abs(shortestAngleDiffDeg(deviceCompassDeg, routeProjection.bearingDeg)) <= 36
      ) {
        return blendCircularAngleDeg(deviceCompassDeg, routeProjection.bearingDeg, 0.72);
      }

      return routeProjection.bearingDeg;
    }

    if (isVehicleMoving && gpsCourseDegRef.current !== null) {
      return gpsCourseDegRef.current;
    }

    if (deviceCompassDeg !== null) {
      return deviceCompassDeg;
    }

    if (routeProjection && routeProjection.lateralOffsetMeters <= 140) {
      return routeProjection.bearingDeg;
    }

    if (selectedDestination) {
      return computeBearingDeg(
        lockedUserCoords.lat,
        lockedUserCoords.lng,
        selectedDestination.lat,
        selectedDestination.lng
      );
    }
    return normalizeAngleDeg(liveHeadingDeg);
  }, [
    liveHeadingDeg,
    isRouteLocked,
    routeProjection,
    isVehicleMoving,
    deviceCompassDeg,
    isNavigating,
    overviewFollow,
    selectedDestination,
    lockedUserCoords.lat,
    lockedUserCoords.lng,
  ]);

  // Strict local polyline tangent for triangle marker so triangle always stays collinear with route guide line
  const puckHeadingDeg = useMemo(() => {
    if (routeProjection && (isRouteLocked || isNavigating)) {
      return routeProjection.localBearingDeg;
    }
    return navHeadingDeg;
  }, [isRouteLocked, isNavigating, routeProjection?.localBearingDeg, navHeadingDeg]);

  // Cancel active route voice prompt cleanly when exiting navigation
  useEffect(() => {
    if (isNavigating) return;
    if (
      navSpeechActiveRef.current &&
      !aiStandbySpeaking &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      window.speechSynthesis.cancel();
      navSpeechActiveRef.current = false;
    }
  }, [isNavigating, aiStandbySpeaking]);

  // Always-on real-time device GPS watchPosition across both map preview & live navigation
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return;

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const nowTs = Date.now();
        const rawLat = pos.coords.latitude;
        const rawLng = pos.coords.longitude;
        if (!Number.isFinite(rawLat) || !Number.isFinite(rawLng)) return;

        const acc =
          typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
            ? Math.max(1, Math.round(pos.coords.accuracy))
            : null;

        const prev = filteredGpsRef.current;
        // Drop poor cell-tower fallback readings when a recent accurate GPS lock already exists
        if (
          prev &&
          acc !== null &&
          acc > 135 &&
          (prev.accuracy ?? 40) <= 65 &&
          nowTs - prev.ts < 25000
        ) {
          return;
        }

        let smoothedLat = rawLat;
        let smoothedLng = rawLng;
        let computedSpeedKmh: number | null =
          typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed)
            ? Math.max(0, Math.round(pos.coords.speed * 3.6))
            : null;
        let computedCourseDeg: number | null =
          typeof pos.coords.heading === 'number' && Number.isFinite(pos.coords.heading)
            ? normalizeAngleDeg(pos.coords.heading)
            : null;

        if (prev && hasRealGpsRef.current) {
          const dtSec = Math.max(0.05, (nowTs - prev.ts) / 1000);
          const movedMeters = haversineMeters(prev.lat, prev.lng, rawLat, rawLng);
          const speedMps = movedMeters / dtSec;

          // Reject impossible GPS glitch teleports
          if (dtSec < 10 && movedMeters > Math.max(95, (acc ?? 25) * 2.4) && speedMps > 70) {
            return;
          }

          if (dtSec >= 0.35) {
            if (computedSpeedKmh === null) {
              computedSpeedKmh = movedMeters >= 1.4 ? Math.round(speedMps * 3.6) : 0;
            }
            if (computedCourseDeg === null && movedMeters >= 2.2) {
              computedCourseDeg = computeBearingDeg(prev.lat, prev.lng, rawLat, rawLng);
            }
          }

          // Accuracy & speed-aware adaptive smoothing (snappy at speed, stable when idle)
          let alpha = acc === null ? 0.65 : acc <= 12 ? 0.86 : acc <= 25 ? 0.72 : acc <= 50 ? 0.54 : 0.38;
          if ((computedSpeedKmh ?? 0) < 3 && movedMeters < 3) {
            alpha *= 0.45;
          }
          smoothedLat = prev.lat + (rawLat - prev.lat) * alpha;
          smoothedLng = prev.lng + (rawLng - prev.lng) * alpha;
        }

        const nextCoords = {
          lat: Number(smoothedLat.toFixed(6)),
          lng: Number(smoothedLng.toFixed(6)),
        };

        filteredGpsRef.current = {
          lat: nextCoords.lat,
          lng: nextCoords.lng,
          ts: nowTs,
          accuracy: acc,
        };

        setGpsAccuracyMeters(acc);
        setUserCoords(nextCoords);
        setHasRealGps(true);

        if (computedSpeedKmh !== null) {
          setLiveSpeedKmh(computedSpeedKmh);
        } else if (prev && nowTs - prev.ts > 4500 && haversineMeters(prev.lat, prev.lng, nextCoords.lat, nextCoords.lng) < 1.5) {
          setLiveSpeedKmh(0);
        }

        const activeRoute = computedRouteRef.current;
        const activeDest = selectedDestinationRef.current;
        let matchedRoadBearing: number | null = null;

        if (activeRoute && activeRoute.points.length >= 2) {
          const cum = buildRouteCumulativeMeters(activeRoute.points);
          const proj = projectPointToRoutePolyline(
            nextCoords,
            activeRoute.points,
            cum,
            routeLockSegIdxRef.current
          );
          if (proj) {
            matchedRoadBearing = proj.bearingDeg;
            const offRouteLimit = Math.max(42, Math.min(72, (acc ?? 18) * 1.6));

            if (proj.lateralOffsetMeters <= Math.min(48, offRouteLimit)) {
              routeLockSegIdxRef.current = proj.segmentIdx;
              offRouteSamplesRef.current = { count: 0, firstTs: 0 };
              setIsOffRoute(false);
            } else if ((acc ?? 25) <= 45 && proj.lateralOffsetMeters > offRouteLimit) {
              // First check if vehicle already moved onto one of the available alternative routes
              const matchedAlt = alternativeRoutesRef.current.find((alt) => {
                if (!activeRoute || alt.id === activeRoute.id || alt.points.length < 2) return false;
                const altCum = buildRouteCumulativeMeters(alt.points);
                const altProj = projectPointToRoutePolyline(nextCoords, alt.points, altCum, 0);
                return Boolean(altProj && altProj.lateralOffsetMeters <= 38);
              });

              if (matchedAlt) {
                routeLockSegIdxRef.current = 0;
                offRouteSamplesRef.current = { count: 0, firstTs: 0 };
                setComputedRoute(matchedAlt);
                setIsOffRoute(false);
                setActiveStepIdx(0);
                setFollowUser(true);
                setHeadingUp(true);
                showToast(`Berpindah otomatis ke ${matchedAlt.label}`);
                if (isNavigatingRef.current) {
                  speakInstructionRef.current(`Berpindah ke ${matchedAlt.label}.`);
                }
              } else {
                const curOff = offRouteSamplesRef.current;
                const nextCount = curOff.count + 1;
                const firstTs = curOff.firstTs || nowTs;
                offRouteSamplesRef.current = { count: nextCount, firstTs };
                setIsOffRoute(true);

                if (
                  nextCount >= 2 &&
                  nowTs - firstTs >= 1800 &&
                  nowTs - lastRerouteAtRef.current >= 6000 &&
                  activeDest
                ) {
                  lastRerouteAtRef.current = nowTs;
                  offRouteSamplesRef.current = { count: 0, firstTs: 0 };
                  routeLockSegIdxRef.current = 0;
                  if (isNavigatingRef.current) {
                    showToast('Keluar jalur — menghitung rute alternatif...');
                    speakInstructionRef.current('Kendaraan keluar jalur. Menyiapkan rute alternatif.');
                  }
                  void fetchRouteRef.current(nextCoords, activeDest, travelModeRef.current, {
                    silentReroute: true,
                  });
                }
              }
            }
          }
        }

        if (computedCourseDeg !== null) {
          gpsCourseDegRef.current = computedCourseDeg;
          setLiveHeadingDeg(computedCourseDeg);
        } else if (matchedRoadBearing !== null) {
          setLiveHeadingDeg(matchedRoadBearing);
        } else if (activeDest) {
          setLiveHeadingDeg(
            computeBearingDeg(nextCoords.lat, nextCoords.lng, activeDest.lat, activeDest.lng)
          );
        }
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 500, timeout: 10000 }
    );

    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [showToast]);

  // Update active turn step & speak instruction as locked route position moves
  useEffect(() => {
    if (!isNavigating || !computedRoute || computedRoute.steps.length === 0) return;

    const steps = computedRoute.steps;
    let bestIdx = activeStepIdx;
    for (let i = activeStepIdx; i < steps.length; i += 1) {
      const d = haversineMeters(
        lockedUserCoords.lat,
        lockedUserCoords.lng,
        steps[i].location[0],
        steps[i].location[1]
      );
      if (d < 35 && i + 1 < steps.length) {
        bestIdx = i + 1;
      }
    }
    if (bestIdx !== activeStepIdx) {
      setActiveStepIdx(bestIdx);
    }

    const step = steps[bestIdx];
    if (step) {
      speakInstructionId(step.instruction);
    }
  }, [
    isNavigating,
    lockedUserCoords.lat,
    lockedUserCoords.lng,
    computedRoute,
    activeStepIdx,
    speakInstructionId,
  ]);

  const handleRemoteSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (q.length < 2) {
      showToast('Masukkan alamat, tempat, link Google Maps, atau koordinat GPS (contoh: -6.1754, 106.8272)');
      return;
    }

    setSearchingRemote(true);
    try {
      const directCoords = parseDirectGpsCoordinates(q);
      const serverRes = await fetch(`/api/map/geocode?q=${encodeURIComponent(q)}`).catch(() => null);
      if (serverRes && serverRes.ok) {
        const srvJson = (await serverRes.json().catch(() => ({}))) as {
          items?: Array<{
            id: string;
            name: string;
            subtitle: string;
            lat: number;
            lng: number;
          }>;
          results?: Array<{
            id: string;
            name: string;
            subtitle: string;
            lat: number;
            lng: number;
          }>;
        };
        const srvItems = Array.isArray(srvJson.items)
          ? srvJson.items
          : Array.isArray(srvJson.results)
            ? srvJson.results
            : [];
        if (srvItems.length > 0) {
          if (directCoords) {
            const saved = addCustomMapDestination({
              name: srvItems[0].name,
              subtitle: srvItems[0].subtitle,
              lat: srvItems[0].lat,
              lng: srvItems[0].lng,
              categoryLabel: 'Koordinat GPS',
              addedBy: 'user',
            });
            setSelectedDestId(saved.id);
            setOverviewFollow(false);
            setFitSignal((s) => s + 1);
            showToast(`Koordinat disimpan ke peta: ${saved.name}`);
            return;
          }
          const mapped: NavDestination[] = srvItems.map((item) => ({
            id: item.id,
            name: item.name,
            subtitle: item.subtitle,
            category: 'custom',
            categoryLabel: 'Hasil Pencarian',
            lat: Number(item.lat),
            lng: Number(item.lng),
            accentHex: '#981652',
          }));
          setRemoteResults(mapped);
          setSelectedDestId(mapped[0].id);
          setOverviewFollow(false);
          setFitSignal((s) => s + 1);
          showToast(`Ditemukan ${mapped.length} lokasi untuk "${q}"`);
          return;
        }
      }

      if (directCoords) {
        const saved = addCustomMapDestination({
          name: `Titik GPS (${directCoords.lat.toFixed(4)}, ${directCoords.lng.toFixed(4)})`,
          subtitle: `Koordinat GPS ${directCoords.lat.toFixed(5)}, ${directCoords.lng.toFixed(5)}`,
          lat: directCoords.lat,
          lng: directCoords.lng,
          categoryLabel: 'Koordinat GPS',
          addedBy: 'user',
        });
        setSelectedDestId(saved.id);
        setOverviewFollow(false);
        setFitSignal((s) => s + 1);
        showToast(`Koordinat GPS dipasang di peta: ${saved.lat.toFixed(4)}, ${saved.lng.toFixed(4)}`);
        return;
      }

      const fallbackItems = await searchExternalGeocode(q);
      if (fallbackItems && fallbackItems.length > 0) {
        const mapped: NavDestination[] = fallbackItems.map((item) => ({
          id: item.id,
          name: item.name,
          subtitle: item.subtitle,
          category: 'custom',
          categoryLabel: 'Hasil Pencarian',
          lat: Number(item.lat),
          lng: Number(item.lng),
          accentHex: '#981652',
        }));
        setRemoteResults(mapped);
        setSelectedDestId(mapped[0].id);
        setOverviewFollow(false);
        setFitSignal((s) => s + 1);
        showToast(`Ditemukan ${mapped.length} lokasi untuk "${q}"`);
        return;
      }

      showToast('Lokasi tidak ditemukan. Coba tempel koordinat GPS, link Google Maps, atau ketuk peta langsung.');
    } catch {
      showToast('Pencarian alamat online sedang sibuk. Anda dapat mengetuk peta atau tempel koordinat GPS.');
    } finally {
      setSearchingRemote(false);
    }
  };

  const handlePickMapPoint = (lat: number, lng: number) => {
    const saved = addCustomMapDestination({
      name: `Pin Tujuan (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      subtitle: 'Titik tujuan kustom yang dipilih langsung di peta',
      lat,
      lng,
      categoryLabel: 'Pin Peta',
      addedBy: 'user',
    });
    const custom: NavDestination = {
      id: saved.id,
      name: saved.name,
      subtitle: saved.subtitle,
      category: 'custom',
      categoryLabel: saved.categoryLabel || 'Pin Peta',
      lat: saved.lat,
      lng: saved.lng,
      accentHex: '#981652',
    };
    setCustomDestination(custom);
    setSelectedDestId(saved.id);
    showToast('Titik tujuan disimpan! Ketuk "Mulai Navigasi" untuk layar penuh.');
  };

  const handleSelectLocationForPreview = useCallback(
    (destId: string, options?: { scrollToMap?: boolean }) => {
      setOverviewFollow(false);
      setSelectedDestId(destId);
      setPreviewStepsOpen(false);
      setFitSignal((s) => s + 1);
      if (options?.scrollToMap) {
        if (typeof window !== 'undefined' && window.innerWidth < 768) {
          setMobileSheetSnap('peek');
        } else if (mapSectionRef.current) {
          mapSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    },
    []
  );

  const handleSelectAlternativeRoute = useCallback(
    (routeId: string) => {
      const target = alternativeRoutesRef.current.find((r) => r.id === routeId);
      if (!target) return;
      routeLockSegIdxRef.current = 0;
      offRouteSamplesRef.current = { count: 0, firstTs: 0 };
      setComputedRoute(target);
      setIsOffRoute(false);
      setActiveStepIdx(0);
      if (isNavigatingRef.current) {
        setFollowUser(true);
        setHeadingUp(true);
        speakInstructionId(`Menggunakan ${target.label}. ${target.steps[0]?.instruction || ''}`);
      } else {
        setOverviewFollow(false);
        setFitSignal((s) => s + 1);
      }
      showToast(`${target.label} dipilih (${formatDurationId(target.durationSeconds)} · ${formatDistanceId(target.distanceMeters)})`);
    },
    [showToast, speakInstructionId]
  );

  const handleStartFullScreenNav = () => {
    const activeDest = selectedDestinationRef.current;
    if (!activeDest) return;
    void requestDeviceCompassAccess();
    lastSpokenStepRef.current = '';
    routeLockSegIdxRef.current = 0;
    offRouteSamplesRef.current = { count: 0, firstTs: 0 };
    setIsOffRoute(false);
    setActiveStepIdx(0);
    setFollowUser(true);
    setHeadingUp(true);
    setIsNavigating(true);

    const firstInstruction =
      computedRoute?.steps[0]?.instruction || `Memulai navigasi menuju ${activeDest.name}`;
    speakInstructionId(firstInstruction);
  };

  const handleExitFullScreenNav = () => {
    setIsNavigating(false);
    setIsOffRoute(false);
    setStepsDrawerOpen(false);
    if (document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => {});
    }
    if (
      navSpeechActiveRef.current &&
      !aiStandbySpeaking &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      window.speechSynthesis.cancel();
      navSpeechActiveRef.current = false;
    }
  };

  useEffect(() => {
    return subscribeBalqisUiAction((evt) => {
      if (evt.type !== 'map-control') return;
      if (evt.travelMode) setTravelMode(evt.travelMode);
      if (evt.category) setCategoryFilter(evt.category);

      const hasExplicitCoords =
        typeof evt.destLat === 'number' &&
        Number.isFinite(evt.destLat) &&
        typeof evt.destLng === 'number' &&
        Number.isFinite(evt.destLng);

      if (evt.destId || hasExplicitCoords) {
        const matchedCustom = evt.destId
          ? customMapDestinations.find((d) => d.id === evt.destId)
          : hasExplicitCoords
            ? customMapDestinations.find(
                (cp) =>
                  Math.abs(cp.lat - (evt.destLat as number)) < 0.0003 &&
                  Math.abs(cp.lng - (evt.destLng as number)) < 0.0003
              )
            : undefined;
        if (matchedCustom) {
          setSelectedDestId(matchedCustom.id);
        } else if (hasExplicitCoords) {
          const fallbackId = evt.destId || `balqis-nav-${Date.now()}`;
          setCustomDestination({
            id: fallbackId,
            name: evt.destName || 'Tujuan Balqis AI',
            subtitle: `Koordinat ${(evt.destLat as number).toFixed(4)}, ${(evt.destLng as number).toFixed(4)}`,
            category: 'custom',
            categoryLabel: 'Pin Balqis AI',
            lat: evt.destLat as number,
            lng: evt.destLng as number,
            accentHex: '#981652',
          });
          setSelectedDestId(fallbackId);
        }
        setFitSignal((s) => s + 1);
      }

      if (evt.action === 'start-nav' || evt.startNav) {
        window.setTimeout(() => {
          handleStartFullScreenNav();
        }, hasExplicitCoords || evt.destId ? 140 : 0);
      } else if (evt.action === 'stop-nav') {
        handleExitFullScreenNav();
      } else if (evt.action === 'center-gps') {
        setFollowUser(true);
        requestSingleGps(false);
      } else if (evt.action === 'mute-voice') {
        setVoiceEnabled(false);
        if (
          navSpeechActiveRef.current &&
          !aiStandbySpeaking &&
          typeof window !== 'undefined' &&
          'speechSynthesis' in window
        ) {
          window.speechSynthesis.cancel();
          navSpeechActiveRef.current = false;
        }
        showToast('Suara pemandu navigasi dibisukan');
      } else if (evt.action === 'unmute-voice') {
        setVoiceEnabled(true);
        showToast('Suara pemandu navigasi diaktifkan');
      } else if (evt.action === 'toggle-voice') {
        setVoiceEnabled((prev) => !prev);
      }
    });
  });

  const toggleBrowserFullscreen = async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen restricted in embedded preview iframes — fixed 100dvh full-screen already covers viewport
      showToast('Mode navigasi layar penuh tetap aktif');
    }
  };

  const handleShareLiveLocation = async () => {
    if (!selectedDestination) return;
    const shareText = `Posisi saya (${userCoords.lat.toFixed(5)}, ${userCoords.lng.toFixed(
      5
    )}) menuju ${selectedDestination.name}: https://www.google.com/maps/dir/?api=1&origin=${userCoords.lat},${userCoords.lng}&destination=${selectedDestination.lat},${selectedDestination.lng}`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: `Navigasi Bunawan Atelier → ${selectedDestination.name}`,
          text: shareText,
        });
        return;
      }
    } catch {
      // user canceled share
    }

    try {
      await navigator.clipboard.writeText(shareText);
      showToast('Koordinat & rute navigasi disalin ke papan klip');
    } catch {
      showToast(`Posisi: ${userCoords.lat.toFixed(4)}, ${userCoords.lng.toFixed(4)}`);
    }
  };

  const remainingDistanceMeters = useMemo(() => {
    if (!selectedDestination) return 0;
    const directDist = haversineMeters(
      lockedUserCoords.lat,
      lockedUserCoords.lng,
      selectedDestination.lat,
      selectedDestination.lng
    );
    if (!computedRoute) return directDist;
    if (isRouteLocked && routeProjection) {
      return Math.max(0, Math.round(routeProjection.remainingMeters));
    }
    return Math.max(directDist, computedRoute.distanceMeters);
  }, [
    selectedDestination,
    lockedUserCoords.lat,
    lockedUserCoords.lng,
    computedRoute,
    isRouteLocked,
    routeProjection,
  ]);

  const remainingSeconds = useMemo(() => {
    if (!computedRoute) {
      const speed = travelMode === 'walking' ? 1.35 : travelMode === 'motorcycle' ? 11.5 : 10;
      return Math.round(remainingDistanceMeters / speed);
    }
    if (isRouteLocked && routeProjection) {
      const totalMeters =
        routeCumulativeMeters[routeCumulativeMeters.length - 1] || computedRoute.distanceMeters || 1;
      const ratio = Math.max(0, Math.min(1, routeProjection.remainingMeters / totalMeters));
      return Math.max(0, Math.round(computedRoute.durationSeconds * ratio));
    }
    return computedRoute.durationSeconds;
  }, [computedRoute, remainingDistanceMeters, travelMode, isRouteLocked, routeProjection, routeCumulativeMeters]);

  const currentStep = computedRoute?.steps[activeStepIdx] || computedRoute?.steps[0] || null;
  const upcomingStep =
    computedRoute?.steps[activeStepIdx + 1] ||
    (computedRoute?.steps.length && activeStepIdx + 1 < computedRoute.steps.length
      ? computedRoute.steps[activeStepIdx + 1]
      : null);

  const hasActiveMobileFilter =
    categoryFilter !== 'all' || distanceFilter !== 'all' || travelMode !== 'driving';

  const handleSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement | null)?.closest('button, a, input')) return;
    const el = mobileSheetRef.current;
    if (!el || typeof window === 'undefined' || window.innerWidth >= 768) return;
    sheetDragRef.current = {
      startY: e.clientY,
      startHeight: el.getBoundingClientRect().height,
      pointerId: e.pointerId,
      moved: false,
    };
    el.style.transition = 'none';
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = sheetDragRef.current;
    const el = mobileSheetRef.current;
    if (!drag || !el || drag.pointerId !== e.pointerId) return;
    const dy = drag.startY - e.clientY;
    if (Math.abs(dy) > 5) drag.moved = true;
    const vh = window.innerHeight;
    const nextH = Math.max(150, Math.min(vh * 0.85, drag.startHeight + dy));
    el.style.height = `${nextH}px`;
  };

  const handleSheetPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = sheetDragRef.current;
    const el = mobileSheetRef.current;
    if (!drag || !el || drag.pointerId !== e.pointerId) return;
    sheetDragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if capture already released
    }
    el.style.transition = '';
    const finalHeight = el.getBoundingClientRect().height;
    el.style.height = '';
    if (!drag.moved) {
      setMobileSheetSnap((prev) =>
        prev === 'peek' ? 'half' : prev === 'half' ? 'full' : 'peek'
      );
      return;
    }
    const vh = window.innerHeight;
    const peekPx = 212;
    const halfPx = vh * 0.54;
    const fullPx = vh * 0.82;
    const candidates: Array<{ snap: 'peek' | 'half' | 'full'; dist: number }> = [
      { snap: 'peek', dist: Math.abs(finalHeight - peekPx) },
      { snap: 'half', dist: Math.abs(finalHeight - halfPx) },
      { snap: 'full', dist: Math.abs(finalHeight - fullPx) },
    ];
    candidates.sort((a, b) => a.dist - b.dist);
    setMobileSheetSnap(candidates[0].snap);
  };

  const mobileSheetHeightClass =
    mobileSheetSnap === 'full'
      ? 'h-[82dvh]'
      : mobileSheetSnap === 'half'
        ? 'h-[54dvh]'
        : 'h-[212px]';

  return (
    <div className="w-full h-[100dvh] md:h-auto md:min-h-screen overflow-hidden md:overflow-visible bg-light-surface text-light-on-surface relative md:flex md:flex-col">
      {/* Desktop Header (hidden on mobile for full-screen map experience) */}
      <header className="hidden md:block border-b border-light-outline-variant/40 bg-transparent">
        <div className="max-w-7xl mx-auto px-6 py-4 pt-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => goBack('home')}
              aria-label="Kembali ke Beranda"
              title="Kembali ke Beranda"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary truncate">
                Bunawan Atelier · {adminMapLabel}
              </p>
              <h1 className="font-headline text-headline-lg text-light-on-surface truncate">
                Map &amp; Navigasi Tujuan
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={handleStartFullScreenNav}
            disabled={!selectedDestination}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-700 text-white font-body text-label-sm font-semibold shadow-md hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              navigation
            </span>
            <span>Navigasi Penuh</span>
          </button>
        </div>
      </header>

      {/* Search & Filter Tujuan Controls — floating translucent overlay on mobile, card on desktop */}
      <section
        aria-label="Filter Tujuan Peta"
        className="fixed md:static top-0 inset-x-0 z-30 md:z-auto px-2.5 pt-[calc(env(safe-area-inset-top,0px)+8px)] md:pt-5 md:px-6 md:max-w-7xl md:mx-auto md:w-full pointer-events-none md:pointer-events-auto"
      >
        <div className="pointer-events-auto rounded-2xl bg-light-surface/70 md:bg-light-surface-container-low/95 backdrop-blur-xl border border-white/60 md:border-light-outline-variant/70 p-1.5 md:p-4 flex flex-col gap-1.5 md:gap-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.14)] md:shadow-sm">
          <form onSubmit={handleRemoteSearch} className="flex items-center gap-1.5 md:gap-2">
            <button
              type="button"
              onClick={() => goBack('home')}
              aria-label="Kembali ke Beranda"
              title="Kembali ke Beranda"
              className="md:hidden w-9 h-9 rounded-xl bg-light-surface/75 border border-white/60 flex items-center justify-center text-light-on-surface hover:text-light-primary transition-colors shrink-0"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                arrow_back
              </span>
            </button>

            <div className="relative flex-1 min-w-0">
              <span
                className="hidden md:block material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Cari alamat, koordinat, atau link Maps..."
                className="w-full pl-3 md:pl-9 pr-2.5 md:pr-3 py-2 rounded-xl bg-light-surface/75 md:bg-light-surface border border-white/60 md:border-light-outline-variant font-body text-[13px] md:text-label-lg text-light-on-surface placeholder:text-light-on-surface-variant/80 focus:outline-none focus:border-light-primary"
              />
            </div>

            <div className="flex items-center gap-1 md:gap-2 shrink-0">
              <button
                type="submit"
                disabled={searchingRemote}
                aria-label={searchingRemote ? 'Mencari lokasi' : 'Cari Lokasi'}
                title="Cari Lokasi"
                className="w-9 h-9 md:w-auto md:h-auto md:px-4 md:py-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-light-primary/90 md:bg-light-primary text-light-on-primary font-body text-label-sm font-semibold hover:bg-light-primary-container transition-colors whitespace-nowrap disabled:opacity-60 shadow-sm"
              >
                <span
                  className={`material-symbols-outlined text-[18px] md:text-[16px] ${searchingRemote ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                >
                  {searchingRemote ? 'progress_activity' : 'travel_explore'}
                </span>
                <span className="hidden md:inline">{searchingRemote ? 'Mencari...' : 'Cari Lokasi'}</span>
              </button>

              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  searchText.trim() ||
                    (selectedDestination
                      ? `${selectedDestination.lat},${selectedDestination.lng}`
                      : `${userCoords.lat},${userCoords.lng}`)
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Buka di Google Maps"
                title="Buka pencarian koordinat di Google Maps"
                className="w-9 h-9 md:w-auto md:h-auto md:px-3 md:py-2 inline-flex items-center justify-center gap-1 rounded-xl bg-light-surface/75 md:bg-light-surface border border-white/60 md:border-light-outline-variant text-light-on-surface font-body text-label-sm font-semibold hover:border-light-primary transition-colors whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[17px] md:text-[16px] text-light-primary" aria-hidden="true">
                  open_in_new
                </span>
                <span className="hidden md:inline">Google Maps</span>
              </a>

              <button
                type="button"
                onClick={() => {
                  void requestDeviceCompassAccess();
                  setOverviewFollow(true);
                  setHeadingUp(true);
                  requestSingleGps(false);
                }}
                disabled={gpsLoading}
                aria-label={hasRealGps ? 'GPS Live aktif' : 'Ikuti posisi GPS real-time saya'}
                title={hasRealGps ? 'GPS Live' : 'GPS Saya'}
                className={`w-9 h-9 md:w-auto md:h-auto md:px-3 md:py-2 inline-flex items-center justify-center gap-1 rounded-xl border font-body text-label-sm font-semibold transition-colors whitespace-nowrap ${
                  overviewFollow
                    ? 'bg-emerald-600/90 text-white border-emerald-500/80 shadow-sm'
                    : 'bg-light-surface/75 md:bg-light-surface border-white/60 md:border-light-outline-variant text-light-on-surface hover:border-light-primary'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[18px] md:text-[16px] ${
                    overviewFollow ? 'text-white' : 'text-emerald-700'
                  } ${gpsLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                >
                  {gpsLoading ? 'progress_activity' : 'my_location'}
                </span>
                <span className="hidden md:inline">{hasRealGps ? 'GPS Live' : 'GPS Saya'}</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                aria-label="Filter jarak dan moda perjalanan"
                title="Filter jarak & moda"
                aria-expanded={mobileFiltersOpen}
                className={`md:hidden relative w-9 h-9 rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
                  mobileFiltersOpen || hasActiveMobileFilter
                    ? 'bg-light-primary/90 text-light-on-primary border-light-primary shadow-sm'
                    : 'bg-light-surface/75 border-white/60 text-light-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  tune
                </span>
                {hasActiveMobileFilter && !mobileFiltersOpen && (
                  <span
                    className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-champagne-cream"
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>
          </form>

          {/* Category Filter Tabs (always accessible, compact translucent strip on mobile) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { id: 'all', label: 'Semua', fullLabel: 'Semua Tujuan', icon: 'apps' },
                { id: 'butik', label: 'Butik', fullLabel: 'Butik Atelier', icon: 'storefront' },
                { id: 'mitra', label: 'Mitra', fullLabel: 'Mitra Usaha', icon: 'handshake' },
                { id: 'domestik', label: 'Domestik', fullLabel: 'Domestik RI', icon: 'location_city' },
                { id: 'mancanegara', label: 'Global', fullLabel: 'Mancanegara', icon: 'flight_takeoff' },
                { id: 'spot', label: 'Spot', fullLabel: 'Spot Pengunjung', icon: 'photo_camera' },
              ] as Array<{ id: DestinationCategoryFilter; label: string; fullLabel: string; icon: string }>
            ).map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`shrink-0 inline-flex items-center gap-1 px-2.5 md:px-3 py-1 md:py-1.5 rounded-full font-body text-[11px] md:text-label-sm font-semibold border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-light-primary/92 text-light-on-primary border-light-primary shadow-sm'
                      : 'bg-light-surface/65 md:bg-light-surface text-light-on-surface-variant border-white/55 md:border-light-outline-variant/70 hover:border-light-primary'
                  }`}
                >
                  <span className="material-symbols-outlined text-[13px] md:text-[14px]" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span className="md:hidden">{tab.label}</span>
                  <span className="hidden md:inline">{tab.fullLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Proximity Filter + Travel Mode Selector (collapsible on mobile, always shown on desktop) */}
          <div
            className={`${
              mobileFiltersOpen ? 'flex' : 'hidden md:flex'
            } flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-light-outline-variant/30`}
          >
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="hidden md:inline font-body text-[11px] font-semibold text-light-on-surface-variant">
                Jarak:
              </span>
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: '25km', label: '≤ 25 km' },
                  { id: '100km', label: '≤ 100 km' },
                ] as Array<{ id: DistanceFilterMode; label: string }>
              ).map((dist) => (
                <button
                  key={dist.id}
                  type="button"
                  onClick={() => setDistanceFilter(dist.id)}
                  className={`px-2.5 py-1 rounded-full font-body text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    distanceFilter === dist.id
                      ? 'bg-champagne-cream/95 text-on-champagne-cream shadow-xs'
                      : 'bg-light-surface/70 border border-white/55 md:border-light-outline-variant/70 text-light-on-surface-variant'
                  }`}
                >
                  {dist.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-0.5 rounded-xl bg-light-surface/70 md:bg-light-surface border border-white/55 md:border-light-outline-variant/70">
              {(
                [
                  { id: 'driving', label: 'Mobil', icon: 'directions_car' },
                  { id: 'motorcycle', label: 'Motor', icon: 'two_wheeler' },
                  { id: 'walking', label: 'Jalan', icon: 'directions_walk' },
                ] as Array<{ id: TravelMode; label: string; icon: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setTravelMode(m.id)}
                  aria-label={`Moda ${m.label}`}
                  title={m.label}
                  className={`inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg font-body text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    travelMode === m.id
                      ? 'bg-light-primary text-light-on-primary shadow-xs'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px] md:text-[14px]" aria-hidden="true">
                    {m.icon}
                  </span>
                  <span className="hidden md:inline">{m.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mobile Route Estimate Pill & Map Style Switcher (in normal flex flow below search panel — never overlaps) */}
        <div className="md:hidden mt-2.5 flex items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto rounded-full bg-light-surface/68 backdrop-blur-xl border border-white/60 px-2.5 py-1 shadow-md flex items-center gap-1.5 max-w-[54%] min-w-0">
            <span className="material-symbols-outlined text-[14px] text-light-primary shrink-0" aria-hidden="true">
              route
            </span>
            <span className="font-body text-[11px] font-semibold text-light-on-surface truncate tabular-nums">
              {selectedDestination && computedRoute
                ? `${formatDistanceId(computedRoute.distanceMeters)} · ${formatDurationId(computedRoute.durationSeconds)}`
                : `${filteredDestinations.length} Tujuan`}
            </span>
          </div>

          {mapSettings.allowLayerSwitch ? (
            <div className="pointer-events-auto flex items-center gap-0.5 rounded-full bg-light-surface/68 backdrop-blur-xl border border-white/60 p-0.5 shadow-md shrink-0">
              {(
                [
                  { id: 'admin', label: 'Peta Admin', icon: 'map' },
                  { id: 'voyager', label: 'Siang', icon: 'light_mode' },
                  { id: 'night', label: 'Malam', icon: 'dark_mode' },
                  { id: 'satellite', label: 'Satelit', icon: 'satellite_alt' },
                ] as Array<{ id: NavMapStyleMode; label: string; icon: string }>
              ).map((styleOpt) => (
                <button
                  key={styleOpt.id}
                  type="button"
                  onClick={() => setNavMapStyle(styleOpt.id)}
                  aria-label={`Gaya peta ${styleOpt.label}`}
                  title={styleOpt.label}
                  className={`w-7 h-7 rounded-full inline-flex items-center justify-center font-body text-[10px] font-semibold transition-colors whitespace-nowrap ${
                    navMapStyle === styleOpt.id
                      ? 'bg-light-primary text-light-on-primary shadow-xs'
                      : 'text-light-on-surface-variant hover:text-light-primary'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    {styleOpt.icon}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="pointer-events-auto rounded-full bg-light-surface/68 backdrop-blur-xl border border-white/60 px-2.5 py-1 shadow-md shrink-0">
              <span className="font-body text-[10px] font-semibold text-light-primary whitespace-nowrap">
                {adminMapLabel}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Interactive Map View (Leaflet.js) — full-screen edge-to-edge on mobile, framed card on desktop */}
      <section
        ref={mapSectionRef}
        aria-label="Peta Filter Tujuan Interaktif Leaflet.js"
        className="fixed md:relative inset-0 md:inset-auto z-0 md:z-auto w-full h-[100dvh] md:h-[450px] md:max-w-7xl md:mx-auto md:w-[calc(100%-3rem)] md:mt-3.5 rounded-none md:rounded-2xl overflow-hidden border-0 md:border md:border-light-outline-variant/80 shadow-none md:shadow-md bg-light-surface-container-lowest"
      >
        <NavigationLeafletMap
          destinations={filteredDestinations}
          selectedDestinationId={selectedDestination?.id || null}
          onSelectDestination={(id) => {
            handleSelectLocationForPreview(id);
          }}
          userCoords={lockedUserCoords}
          userHeadingDeg={navHeadingDeg}
          puckHeadingDeg={puckHeadingDeg}
          headingUp={headingUp}
          followUser={overviewFollow}
          vehicleSpeedKmh={liveSpeedKmh}
          isMoving={isVehicleMoving}
          onUserPanMap={() => setOverviewFollow(false)}
          routePoints={remainingRoutePoints}
          passedRoutePoints={passedRoutePoints}
          alternativeRoutes={alternativeRoutes.filter((r) => r.id !== computedRoute?.id)}
          onSelectAlternativeRoute={handleSelectAlternativeRoute}
          isRouteLocked={isRouteLocked}
          gpsAccuracyMeters={gpsAccuracyMeters}
          customPinCoords={
            customDestination && customDestination.id === selectedDestination?.id
              ? { lat: customDestination.lat, lng: customDestination.lng }
              : null
          }
          onPickMapPoint={handlePickMapPoint}
          mapStyle={navMapStyle}
          zoomControlSignal={zoomSignal}
          zoomDelta={zoomDelta}
          fitRouteSignal={fitSignal}
          routeDistanceLabel={computedRoute ? formatDistanceId(computedRoute.distanceMeters) : undefined}
          routeDurationLabel={computedRoute ? formatDurationId(computedRoute.durationSeconds) : undefined}
          routeSource={computedRoute?.source}
          loadingRoute={loadingRoute}
          originLabel={hasRealGps ? 'Titik Awal (GPS Live Anda)' : 'Titik Awal (Jakarta Pusat)'}
        />

        {/* Desktop Top Left Info Pill */}
        <div className="hidden md:flex absolute top-2.5 left-2.5 z-20 rounded-full bg-light-surface/68 backdrop-blur-xl border border-white/60 px-2.5 py-1 shadow-md items-center gap-1.5 max-w-[62%]">
          <span className="material-symbols-outlined text-[14px] text-light-primary shrink-0" aria-hidden="true">
            route
          </span>
          <span className="font-body text-[11px] font-semibold text-light-on-surface truncate tabular-nums">
            {selectedDestination && computedRoute
              ? `${formatDistanceId(computedRoute.distanceMeters)} · ${formatDurationId(computedRoute.durationSeconds)}`
              : `${filteredDestinations.length} Tujuan`}
          </span>
        </div>

        {/* Desktop Top Right Map Style Switcher (respects allowLayerSwitch) */}
        {mapSettings.allowLayerSwitch ? (
          <div className="hidden md:flex absolute top-2.5 right-2.5 z-20 items-center gap-1 rounded-full bg-light-surface/68 backdrop-blur-xl border border-white/60 p-0.5 shadow-md">
            {(
              [
                { id: 'admin', label: 'Peta Admin', icon: 'map' },
                { id: 'voyager', label: 'Siang', icon: 'light_mode' },
                { id: 'night', label: 'Malam', icon: 'dark_mode' },
                { id: 'satellite', label: 'Satelit', icon: 'satellite_alt' },
              ] as Array<{ id: NavMapStyleMode; label: string; icon: string }>
            ).map((styleOpt) => (
              <button
                key={styleOpt.id}
                type="button"
                onClick={() => setNavMapStyle(styleOpt.id)}
                aria-label={`Gaya peta ${styleOpt.label}`}
                title={styleOpt.label}
                className={`px-2.5 py-0.5 rounded-full inline-flex items-center justify-center font-body text-[10px] font-semibold transition-colors whitespace-nowrap ${
                  navMapStyle === styleOpt.id
                    ? 'bg-light-primary text-light-on-primary shadow-xs'
                    : 'text-light-on-surface-variant hover:text-light-primary'
                }`}
              >
                <span>{styleOpt.label}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="hidden md:block absolute top-2.5 right-2.5 z-20 rounded-full bg-light-surface/68 backdrop-blur-xl border border-white/60 px-2.5 py-1 shadow-md">
            <span className="font-body text-[10px] font-semibold text-light-primary whitespace-nowrap">
              {adminMapLabel}
            </span>
          </div>
        )}

        {/* Bottom Left Live Compass Visualization Widget (translucent, floats above peek sheet on mobile) */}
        <button
          type="button"
          onClick={() => {
            void requestDeviceCompassAccess();
            if (!overviewFollow) {
              setOverviewFollow(true);
              setHeadingUp(true);
              showToast('Kompas aktif: Arah gerak ke depan di atas layar');
            } else if (headingUp) {
              setHeadingUp(false);
              showToast('Orientasi peta: Utara di atas (North-Up)');
            } else {
              setOverviewFollow(false);
              setFitSignal((s) => s + 1);
              showToast('Menampilkan gambaran seluruh rute');
            }
          }}
          aria-label="Visualisasi kompas navigasi dan arah gerak peta"
          title="Kompas & orientasi peta"
          className={`absolute left-2.5 bottom-[224px] md:bottom-3 z-20 rounded-2xl backdrop-blur-xl border px-2 py-1.5 md:px-2.5 shadow-lg flex items-center gap-1.5 md:gap-2 transition-all duration-200 ${
            mobileSheetSnap !== 'peek' ? 'opacity-0 pointer-events-none md:opacity-100 md:pointer-events-auto' : 'opacity-100'
          } ${
            overviewFollow && headingUp
              ? 'bg-light-surface/72 border-emerald-600/70 ring-1 ring-emerald-500/30'
              : 'bg-light-surface/68 border-white/60 hover:border-light-primary'
          }`}
        >
          <NavCompassRose
            headingDeg={navHeadingDeg}
            headingUp={headingUp}
            followUser={overviewFollow}
            theme="light"
            size={36}
          />
          <div className="flex flex-col items-start text-left pr-0.5">
            <div className="flex items-center gap-1">
              <span className="font-mono text-[11px] md:text-[12px] font-bold text-light-on-surface tabular-nums leading-none">
                {Math.round(navHeadingDeg)}°
              </span>
              <span className="font-body text-[10px] font-semibold text-light-primary leading-none">
                {cardinalDirectionId(navHeadingDeg)}
              </span>
            </div>
            <span className="font-body text-[9px] font-semibold text-emerald-800 leading-tight mt-0.5">
              {overviewFollow && headingUp
                ? 'Arah Depan'
                : overviewFollow
                  ? 'Utara Atas'
                  : 'Ketuk: Kompas'}
            </span>
            <span className="font-mono text-[8.5px] text-light-on-surface-variant tabular-nums leading-none">
              {liveSpeedKmh > 0 ? `${liveSpeedKmh} km/j · ` : ''}
              {hasAbsoluteCompass || deviceCompassDeg !== null ? 'Sensor' : hasRealGps ? 'GPS' : 'Rute'}
            </span>
          </div>
        </button>

        {/* Right Bottom Zoom + Fit Route (translucent circular icon-only buttons) */}
        <div
          className={`absolute right-2.5 bottom-[224px] md:bottom-3 z-20 flex flex-col gap-1.5 transition-opacity duration-200 ${
            mobileSheetSnap !== 'peek' ? 'opacity-0 pointer-events-none md:opacity-100 md:pointer-events-auto' : 'opacity-100'
          }`}
        >
          {mapSettings.showZoomControl !== false && (
            <>
              <button
                type="button"
                onClick={() => {
                  setZoomDelta(1);
                  setZoomSignal((s) => s + 1);
                }}
                aria-label="Perbesar peta"
                title="Perbesar peta"
                className="w-9 h-9 rounded-full bg-light-surface/68 backdrop-blur-xl border border-white/60 text-light-on-surface shadow-md flex items-center justify-center hover:border-light-primary transition-colors"
              >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  add
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoomDelta(-1);
                  setZoomSignal((s) => s + 1);
                }}
                aria-label="Perkecil peta"
                title="Perkecil peta"
                className="w-9 h-9 rounded-full bg-light-surface/68 backdrop-blur-xl border border-white/60 text-light-on-surface shadow-md flex items-center justify-center hover:border-light-primary transition-colors"
              >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  remove
                </span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setOverviewFollow(false);
              setFitSignal((s) => s + 1);
            }}
            aria-label="Sesuaikan tampilan rute"
            title="Sesuaikan tampilan rute"
            className="w-9 h-9 rounded-full bg-light-surface/68 backdrop-blur-xl border border-white/60 text-light-primary shadow-md flex items-center justify-center hover:border-light-primary transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              fit_screen
            </span>
          </button>
        </div>
      </section>

      {/* Scrollable Bottom Sheet (mobile) / Standard Content Flow (desktop) */}
      <div
        ref={mobileSheetRef}
        className={`fixed md:static inset-x-0 bottom-0 md:inset-auto z-30 md:z-auto flex flex-col rounded-t-[26px] md:rounded-none bg-light-surface/76 md:bg-transparent backdrop-blur-2xl md:backdrop-blur-none border-t border-white/60 md:border-0 shadow-[0_-12px_40px_rgba(0,0,0,0.18)] md:shadow-none transition-[height] duration-300 ease-out md:transition-none md:h-auto md:max-w-7xl md:mx-auto md:w-full md:px-6 md:pt-4 md:pb-12 ${mobileSheetHeightClass}`}
      >
        {/* Mobile Drag Handle + Glanceable Peek Summary Bar */}
        <div
          onPointerDown={handleSheetPointerDown}
          onPointerMove={handleSheetPointerMove}
          onPointerUp={handleSheetPointerEnd}
          onPointerCancel={handleSheetPointerEnd}
          className="md:hidden shrink-0 touch-none cursor-grab active:cursor-grabbing px-3.5 pt-2 pb-2 border-b border-light-outline-variant/25"
        >
          <div className="w-10 h-1 rounded-full bg-light-on-surface-variant/35 mx-auto mb-2" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[11px] font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                  {selectedDestination
                    ? loadingRoute
                      ? 'Hitung...'
                      : `${formatDurationId(remainingSeconds)} · ${formatDistanceId(remainingDistanceMeters)}`
                    : `${filteredDestinations.length} Tujuan`}
                </span>
                {selectedDestination && (
                  <span className="font-body text-[10px] text-light-on-surface-variant truncate">
                    · Tiba ~{formatArrivalClock(remainingSeconds)}
                  </span>
                )}
              </div>
              <p className="font-headline text-[15px] leading-tight text-light-on-surface truncate mt-0.5">
                {selectedDestination ? selectedDestination.name : 'Pilih tujuan pada daftar'}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {selectedDestination && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setOverviewFollow(false);
                      setFitSignal((s) => s + 1);
                      setMobileSheetSnap('peek');
                    }}
                    aria-label="Lihat rute di peta"
                    title="Lihat rute di peta"
                    className="w-9 h-9 rounded-full bg-light-surface/75 border border-white/60 text-light-on-surface flex items-center justify-center shadow-sm"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      fit_screen
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStartFullScreenNav}
                    aria-label="Mulai navigasi layar penuh"
                    title="Mulai Navigasi"
                    className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-md hover:bg-emerald-500 active:scale-95 transition-all"
                  >
                    <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                      navigation
                    </span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() =>
                  setMobileSheetSnap((prev) => (prev === 'peek' ? 'half' : prev === 'half' ? 'full' : 'peek'))
                }
                aria-label={mobileSheetSnap === 'full' ? 'Kecilkan panel lokasi' : 'Perluas daftar lokasi'}
                title={mobileSheetSnap === 'full' ? 'Kecilkan panel' : 'Perluas daftar'}
                className="w-9 h-9 rounded-full bg-light-surface/75 border border-white/60 text-light-on-surface flex items-center justify-center shadow-sm"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {mobileSheetSnap === 'full' ? 'expand_more' : 'expand_less'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Inner Scrollable Content (Location Details + Route Steps + Destination List) */}
        <main className="flex-1 min-h-0 overflow-y-auto md:overflow-visible overscroll-y-contain px-3 md:px-0 pt-2.5 md:pt-0 pb-[calc(env(safe-area-inset-bottom,0px)+18px)] md:pb-0 flex flex-col gap-2.5 md:gap-3.5">
          {/* Active Selected Destination & Start Navigation Bar */}
          {selectedDestination && (
            <section
              aria-label="Ringkasan Tujuan Navigasi Terpilih"
              className="rounded-2xl bg-neutral-950/68 md:bg-glass-surface/90 backdrop-blur-xl text-on-glass-surface p-3 md:p-4 border border-champagne-cream/40 md:border-champagne-cream/55 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 md:gap-3"
            >
              <div className="min-w-0 flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-champagne-cream/90 text-on-champagne-cream font-body text-[10px] font-semibold">
                    {selectedDestination.categoryLabel}
                  </span>
                  <span className="font-mono text-[11px] text-champagne-cream/95 tabular-nums">
                    {formatDistanceId(remainingDistanceMeters)} · {loadingRoute ? 'Menghitung...' : formatDurationId(remainingSeconds)}
                  </span>
                  <span className="font-body text-[10px] text-on-glass-surface/75">
                    · Tiba ~{formatArrivalClock(remainingSeconds)}
                  </span>
                </div>
                <h2 className="font-headline text-[16px] md:text-title-md text-white truncate">
                  {selectedDestination.name}
                </h2>
                <p className="font-body text-[11px] md:text-label-sm text-on-glass-surface/85 line-clamp-1">
                  {selectedDestination.subtitle} · {selectedDestination.lat.toFixed(5)}, {selectedDestination.lng.toFixed(5)}
                </p>
                {computedRoute && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 font-body text-[10px] font-semibold">
                      {computedRoute.source === 'osrm' ? 'Rute Jalan' : 'Jalur Lurus'}
                    </span>
                    {computedRoute.steps.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPreviewStepsOpen((v) => !v)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 border border-white/20 text-champagne-cream font-body text-[10px] font-semibold hover:bg-white/20 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          {previewStepsOpen ? 'expand_less' : 'alt_route'}
                        </span>
                        <span>
                          {previewStepsOpen ? 'Tutup' : `${computedRoute.steps.length} Langkah`}
                        </span>
                      </button>
                    )}
                  </div>
                )}
                {alternativeRoutes.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
                    {alternativeRoutes.map((alt) => {
                      const isActive = computedRoute?.id === alt.id;
                      return (
                        <button
                          key={alt.id}
                          type="button"
                          onClick={() => handleSelectAlternativeRoute(alt.id)}
                          className={`shrink-0 px-2.5 py-1 rounded-full font-body text-[10px] font-semibold transition-colors whitespace-nowrap border ${
                            isActive
                              ? 'bg-emerald-500 text-neutral-950 border-emerald-300'
                              : 'bg-white/10 text-champagne-cream border-white/20 hover:bg-white/20'
                          }`}
                        >
                          {alt.label} · {formatDurationId(alt.durationSeconds)} ({formatDistanceId(alt.distanceMeters)})
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end sm:justify-start flex-wrap gap-1.5 md:gap-2 shrink-0">
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${selectedDestination.lat},${selectedDestination.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Buka di Google Maps"
                  title="Google Maps"
                  className="w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-2.5 rounded-full bg-white/12 border border-white/20 text-white font-body text-label-sm font-semibold hover:bg-white/22 transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[17px] sm:text-[15px]" aria-hidden="true">
                    open_in_new
                  </span>
                  <span className="hidden sm:inline">Google Maps</span>
                </a>
                {selectedDestination.category === 'custom' && !selectedDestination.id.startsWith('custom-pin-') && (
                  <button
                    type="button"
                    onClick={() => {
                      const saved = addCustomMapDestination({
                        name: selectedDestination.name,
                        subtitle: selectedDestination.subtitle,
                        lat: selectedDestination.lat,
                        lng: selectedDestination.lng,
                        categoryLabel: 'Pin Tersimpan',
                        addedBy: 'user',
                      });
                      setSelectedDestId(saved.id);
                      showToast(`"${saved.name}" ditambahkan ke peta webapp`);
                    }}
                    aria-label="Simpan ke Peta"
                    title="Simpan ke Peta"
                    className="w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[17px] sm:text-[15px]" aria-hidden="true">
                      bookmark_add
                    </span>
                    <span className="hidden sm:inline">Simpan ke Peta</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOverviewFollow(false);
                    setFitSignal((s) => s + 1);
                    setMobileSheetSnap('peek');
                  }}
                  aria-label="Lihat Rute"
                  title="Lihat Rute"
                  className="w-9 h-9 sm:w-auto sm:h-auto sm:px-3.5 sm:py-2.5 rounded-full bg-white/12 border border-white/20 text-white font-body text-label-sm font-semibold hover:bg-white/22 transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[17px] sm:text-[15px]" aria-hidden="true">
                    fit_screen
                  </span>
                  <span className="hidden sm:inline">Lihat Rute</span>
                </button>
                <button
                  type="button"
                  onClick={handleStartFullScreenNav}
                  aria-label="Mulai Navigasi"
                  title="Mulai Navigasi"
                  className="w-10 h-10 sm:w-auto sm:h-auto sm:px-5 sm:py-2.5 rounded-full bg-emerald-500 text-neutral-950 font-body text-label-lg font-bold shadow-xl hover:bg-emerald-400 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[20px] sm:text-[19px]" aria-hidden="true">
                    navigation
                  </span>
                  <span className="hidden sm:inline">Mulai Navigasi</span>
                </button>
              </div>
            </section>
          )}

          {/* Collapsible Pre-Navigation Turn-by-Turn Route Preview */}
          {selectedDestination && previewStepsOpen && computedRoute && computedRoute.steps.length > 0 && (
            <section
              aria-label="Rincian Langkah Rute Sebelum Navigasi"
              className="rounded-2xl bg-light-surface/72 md:bg-light-surface-container-low backdrop-blur-lg border border-white/60 md:border-light-outline-variant/80 p-3 md:p-4 shadow-sm flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                    alt_route
                  </span>
                  <h3 className="font-headline text-[14px] md:text-title-md text-light-on-surface truncate">
                    Pratinjau Rute ke {selectedDestination.name}
                  </h3>
                </div>
                <span className="font-mono text-[11px] font-semibold text-light-primary whitespace-nowrap">
                  {formatDistanceId(computedRoute.distanceMeters)} · {formatDurationId(computedRoute.durationSeconds)}
                </span>
              </div>
              <ol className="flex flex-col divide-y divide-light-outline-variant/35 max-h-52 overflow-y-auto pr-1">
                {computedRoute.steps.map((step, sIdx) => (
                  <li key={`${step.roadName}-${sIdx}`} className="py-2 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-light-primary/12 text-light-primary font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {sIdx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-body text-label-sm font-semibold text-light-on-surface">
                          {step.instruction}
                        </p>
                        {step.roadName && (
                          <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                            {step.roadName}
                          </p>
                        )}
                      </div>
                    </div>
                    {step.distanceMeters > 0 && (
                      <span className="font-mono text-[10.5px] text-light-on-surface-variant tabular-nums shrink-0">
                        {formatDistanceId(step.distanceMeters)}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Filtered Destinations Cards */}
          <section aria-label="Daftar Tujuan Tersaring" className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h2 className="font-headline text-[15px] md:text-headline-md text-light-on-surface">
                Daftar Tujuan ({filteredDestinations.length})
              </h2>
              {searchText && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchText('');
                    setRemoteResults([]);
                  }}
                  className="font-body text-label-sm text-light-primary hover:underline"
                >
                  Reset
                </button>
              )}
            </div>

            {filteredDestinations.length === 0 ? (
              <div className="rounded-2xl bg-light-surface/70 backdrop-blur-md border border-dashed border-light-outline-variant p-5 text-center flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-[32px] text-light-primary/70" aria-hidden="true">
                  location_off
                </span>
                <p className="font-body text-title-md text-light-on-surface">
                  Tidak ada tujuan yang cocok dengan filter ini
                </p>
                <p className="font-body text-label-sm text-light-on-surface-variant max-w-md">
                  Ubah filter kategori/jarak atau tekan tombol cari untuk menemukan alamat baru.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 md:gap-3">
                {filteredDestinations.map((dest) => {
                  const isSel = dest.id === selectedDestination?.id;
                  const isEditablePin = dest.category === 'custom' || dest.id.startsWith('custom-pin-');
                  const isEditingThis = editingPinId === dest.id;
                  const commitPinRename = () => {
                    const trimmed = editingPinName.trim().slice(0, 120);
                    if (!trimmed) {
                      showToast('Nama pin lokasi tidak boleh kosong');
                      return;
                    }
                    if (dest.id.startsWith('custom-pin-')) {
                      updateCustomMapDestinationName(dest.id, trimmed);
                    } else if (dest.id === 'param-dest') {
                      setParamDestNameOverride(trimmed);
                      showToast(`Nama pin diperbarui menjadi "${trimmed}"`);
                    } else {
                      setCustomDestination((prev) =>
                        prev && prev.id === dest.id ? { ...prev, name: trimmed } : prev
                      );
                      setRemoteResults((prev) =>
                        prev.map((item) => (item.id === dest.id ? { ...item, name: trimmed } : item))
                      );
                      showToast(`Nama pin diperbarui menjadi "${trimmed}"`);
                    }
                    setEditingPinId(null);
                    setEditingPinName('');
                  };
                  return (
                    <article
                      key={dest.id}
                      onClick={(e) => {
                        if (isEditingThis) return;
                        const target = e.target as HTMLElement | null;
                        if (target?.closest('button, input, form, a')) return;
                        handleSelectLocationForPreview(dest.id, { scrollToMap: true });
                      }}
                      className={`rounded-2xl border p-3 md:p-3.5 flex flex-col justify-between gap-2.5 md:gap-3 transition-all cursor-pointer backdrop-blur-md ${
                        isSel
                          ? 'bg-light-surface/85 md:bg-light-surface-container-low border-light-primary shadow-md ring-1 ring-light-primary/25'
                          : 'bg-light-surface/65 md:bg-light-surface-container-lowest border-white/60 md:border-light-outline-variant/70 hover:border-light-primary/50 hover:shadow-sm'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <span className="inline-block px-2 py-0.5 rounded-full bg-light-primary/10 text-light-primary font-body text-[10px] font-semibold">
                            {dest.categoryLabel}
                          </span>
                          {isEditingThis ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                commitPinRename();
                              }}
                              className="mt-1.5 flex items-center gap-1.5"
                            >
                              <input
                                type="text"
                                value={editingPinName}
                                onChange={(e) => setEditingPinName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') {
                                    setEditingPinId(null);
                                    setEditingPinName('');
                                  }
                                }}
                                maxLength={120}
                                autoFocus
                                aria-label="Edit nama pin lokasi"
                                placeholder="Nama pin lokasi..."
                                className="min-w-0 flex-1 px-2.5 py-1 rounded-lg bg-light-surface-container-lowest border border-light-primary text-light-on-surface font-body text-sm focus:outline-none focus:ring-2 focus:ring-light-primary/30"
                              />
                              <button
                                type="submit"
                                aria-label="Simpan nama pin"
                                title="Simpan nama"
                                className="w-7 h-7 rounded-lg bg-light-primary text-light-on-primary flex items-center justify-center shrink-0 hover:bg-light-primary-container transition-colors"
                              >
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                  check
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPinId(null);
                                  setEditingPinName('');
                                }}
                                aria-label="Batal edit nama pin"
                                title="Batal"
                                className="w-7 h-7 rounded-lg bg-light-surface-container-high text-light-on-surface-variant flex items-center justify-center shrink-0 hover:text-light-on-surface transition-colors"
                              >
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                  close
                                </span>
                              </button>
                            </form>
                          ) : (
                            <h3 className="font-headline text-[14.5px] md:text-title-md text-light-on-surface truncate mt-1">
                              {dest.name}
                            </h3>
                          )}
                          <p className="font-body text-[11.5px] md:text-label-sm text-light-on-surface-variant line-clamp-2 mt-0.5">
                            {dest.subtitle}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-lg font-mono text-[10.5px] md:text-[11px] font-semibold tabular-nums ${
                              isSel && computedRoute
                                ? 'bg-emerald-500/15 text-emerald-800 border border-emerald-500/35'
                                : 'bg-light-surface-container-high/80 text-light-on-surface'
                            }`}
                            title={isSel && computedRoute ? 'Jarak rute jalan hasil Leaflet.js' : 'Perkiraan jarak garis lurus dari titik awal'}
                          >
                            {isSel && loadingRoute
                              ? 'Hitung...'
                              : isSel && computedRoute
                                ? `${formatDistanceId(computedRoute.distanceMeters)}`
                                : formatDistanceId(dest.distanceMeters)}
                          </span>
                          {isEditablePin && !isEditingThis && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPinId(dest.id);
                                setEditingPinName(dest.name);
                              }}
                              aria-label={`Edit nama pin ${dest.name}`}
                              title="Edit nama pin"
                              className="w-7 h-7 rounded-lg bg-light-primary/10 hover:bg-light-primary/20 text-light-primary flex items-center justify-center transition-colors"
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                edit
                              </span>
                            </button>
                          )}
                          {dest.id.startsWith('custom-pin-') && (
                            <button
                              type="button"
                              onClick={() => removeCustomMapDestination(dest.id)}
                              aria-label={`Hapus pin ${dest.name}`}
                              title="Hapus pin tersimpan"
                              className="w-7 h-7 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 flex items-center justify-center transition-colors"
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                delete
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      {isSel && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-body text-emerald-800 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-2.5 py-1.5">
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            route
                          </span>
                          {loadingRoute ? (
                            <span>Menghitung jarak &amp; rute...</span>
                          ) : computedRoute ? (
                            <span>
                              <strong>{formatDistanceId(computedRoute.distanceMeters)}</strong> ·{' '}
                              <strong>{formatDurationId(computedRoute.durationSeconds)}</strong> (
                              {computedRoute.source === 'osrm' ? 'Rute Jalan' : 'Jalur Lurus'})
                            </span>
                          ) : (
                            <span>Menyiapkan pratinjau rute...</span>
                          )}
                        </div>
                      )}

                      <div className="flex items-center justify-end sm:justify-start gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectLocationForPreview(dest.id, { scrollToMap: true });
                          }}
                          aria-label={isSel ? 'Rute Aktif' : 'Lihat Rute'}
                          title={isSel ? 'Rute Aktif' : 'Lihat Rute'}
                          className={`w-9 h-9 sm:w-auto sm:h-auto sm:flex-1 sm:py-2 sm:px-3 rounded-full border font-body text-label-sm font-semibold transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                            isSel
                              ? 'bg-light-primary text-light-on-primary border-light-primary'
                              : 'bg-light-surface-container-high/80 border-light-outline-variant text-light-on-surface hover:border-light-primary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[17px] sm:text-[15px]" aria-hidden="true">
                            route
                          </span>
                          <span className="hidden sm:inline">{isSel ? 'Rute Aktif' : 'Lihat Rute'}</span>
                        </button>
                        {dest.category === 'custom' && !dest.id.startsWith('custom-pin-') && (
                          <button
                            type="button"
                            onClick={() => {
                              const saved = addCustomMapDestination({
                                name: dest.name,
                                subtitle: dest.subtitle,
                                lat: dest.lat,
                                lng: dest.lng,
                                categoryLabel: 'Pin Tersimpan',
                                addedBy: 'user',
                              });
                              setSelectedDestId(saved.id);
                              showToast(`Lokasi "${saved.name}" disimpan ke peta`);
                            }}
                            aria-label="Simpan permanen ke daftar pin peta"
                            title="Simpan Pin"
                            className="w-9 h-9 sm:w-auto sm:h-auto sm:py-2 sm:px-3 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <span className="material-symbols-outlined text-[16px] sm:text-[14px]" aria-hidden="true">
                              bookmark_add
                            </span>
                            <span className="hidden sm:inline">Simpan Pin</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            void requestDeviceCompassAccess();
                            setSelectedDestId(dest.id);
                            setFollowUser(true);
                            setHeadingUp(true);
                            setIsNavigating(true);
                          }}
                          aria-label={`Mulai navigasi ke ${dest.name}`}
                          title="Navigasi"
                          className="w-9 h-9 sm:w-auto sm:h-auto sm:flex-1 sm:py-2 sm:px-3 rounded-full bg-emerald-600 md:bg-emerald-700 text-white font-body text-label-sm font-semibold hover:bg-emerald-800 transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap shadow-sm"
                        >
                          <span className="material-symbols-outlined text-[17px] sm:text-[15px]" aria-hidden="true">
                            navigation
                          </span>
                          <span className="hidden sm:inline">Navigasi</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      </div>

      {/* ==================== FULL-SCREEN TURN-BY-TURN NAVIGATION OVERLAY ==================== */}
      {isNavigating && selectedDestination && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Navigasi Layar Penuh menuju ${selectedDestination.name}`}
          className="fixed inset-0 z-[95] w-screen h-[100dvh] bg-neutral-950 text-white flex flex-col overflow-hidden select-none"
        >
          {/* Full-screen Map Canvas Background */}
          <div className="absolute inset-0 w-full h-full z-0">
            <NavigationLeafletMap
              destinations={[selectedDestination]}
              selectedDestinationId={selectedDestination.id}
              userCoords={lockedUserCoords}
              userHeadingDeg={navHeadingDeg}
              puckHeadingDeg={puckHeadingDeg}
              headingUp={headingUp}
              vehicleSpeedKmh={liveSpeedKmh}
              isMoving={isVehicleMoving}
              routePoints={remainingRoutePoints}
              passedRoutePoints={passedRoutePoints}
              alternativeRoutes={alternativeRoutes.filter((r) => r.id !== computedRoute?.id)}
              onSelectAlternativeRoute={handleSelectAlternativeRoute}
              isRouteLocked={isRouteLocked}
              gpsAccuracyMeters={gpsAccuracyMeters}
              isNavigating
              followUser={followUser}
              onUserPanMap={() => setFollowUser(false)}
              mapStyle={navMapStyle}
              zoomControlSignal={zoomSignal}
              zoomDelta={zoomDelta}
              fitRouteSignal={fitSignal}
            />
          </div>

          {/* TOP HUD: Translucent Turn-by-Turn Banner + Compact Monitoring Indicators */}
          <div className="relative z-20 px-2.5 sm:px-3 pt-[calc(env(safe-area-inset-top,0px)+8px)] flex flex-col gap-1.5 pointer-events-none">
            {/* Primary Maneuver Banner (glassmorphic translucent) */}
            <div className="pointer-events-auto rounded-2xl bg-emerald-950/66 backdrop-blur-xl border border-emerald-300/35 shadow-2xl p-2.5 sm:p-3.5 flex items-center gap-2.5 sm:gap-3">
              <div className="w-11 h-11 sm:w-13 sm:h-13 rounded-xl bg-emerald-500/95 text-neutral-950 flex items-center justify-center shrink-0 shadow-lg">
                <span className="material-symbols-outlined text-[28px] sm:text-[32px] font-bold" aria-hidden="true">
                  {currentStep
                    ? getManeuverIcon(currentStep.maneuverType, currentStep.maneuverModifier)
                    : 'navigation'}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[17px] sm:text-headline-md font-bold text-emerald-300 tabular-nums leading-none">
                    {currentStep ? formatDistanceId(currentStep.distanceMeters) : formatDistanceId(remainingDistanceMeters)}
                  </span>
                  {upcomingStep && (
                    <span className="px-2 py-0.5 rounded-full bg-white/12 text-white/85 font-body text-[10px] truncate">
                      Lalu: {upcomingStep.roadName}
                    </span>
                  )}
                </div>
                <p className="font-body text-[13px] sm:text-title-md font-semibold text-white leading-snug line-clamp-2 mt-0.5">
                  {currentStep?.instruction || `Menuju ${selectedDestination.name}`}
                </p>
              </div>

              <button
                type="button"
                onClick={handleExitFullScreenNav}
                aria-label="Keluar dari navigasi layar penuh"
                title="Keluar navigasi"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-rose-600/85 hover:bg-rose-500 backdrop-blur-md border border-rose-300/35 text-white flex items-center justify-center shrink-0 shadow-md transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {/* Secondary Supporting Monitoring Indicators Strip + Icon-Only Audio/Fullscreen Controls */}
            <div className="flex items-center justify-between gap-1.5 px-0.5">
              <div className="pointer-events-auto flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar">
                {/* Screen Wake Lock Monitoring Indicator */}
                <div
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-neutral-950/55 backdrop-blur-xl border border-emerald-400/35 shadow-md"
                  aria-label={isScreenAwake ? 'Layar tetap menyala aktif' : 'Mode siaga layar'}
                  title={
                    wakeLockStatus === 'native'
                      ? 'Screen Wake Lock API aktif menjaga layar tetap menyala'
                      : 'Mode jaga layar aktif berjalan'
                  }
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isScreenAwake ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="material-symbols-outlined text-[13px] text-emerald-300" aria-hidden="true">
                    {isScreenAwake ? 'light_mode' : 'bedtime'}
                  </span>
                  <span className="hidden sm:inline font-body text-[10.5px] font-semibold text-emerald-200 whitespace-nowrap">
                    Layar Menyala
                  </span>
                </div>

                {/* GPS Route Lock / Rerouting Indicator */}
                <div
                  className={`shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-neutral-950/55 backdrop-blur-xl border shadow-md ${
                    isRerouting
                      ? 'border-amber-400/50 text-amber-200'
                      : isRouteLocked
                        ? 'border-emerald-400/40 text-emerald-200'
                        : 'border-amber-300/35 text-amber-100'
                  }`}
                  title={
                    isRerouting || isOffRoute
                      ? 'Menyiapkan rute alternatif'
                      : isRouteLocked
                        ? `Terkunci di rute${gpsAccuracyMeters ? ` (±${gpsAccuracyMeters} m)` : ''}`
                        : hasRealGps
                          ? 'Menyesuaikan rute dengan GPS'
                          : 'Mencari sinyal GPS'
                  }
                >
                  <span
                    className={`material-symbols-outlined text-[13px] ${isRerouting ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  >
                    {isRerouting ? 'sync' : isRouteLocked ? 'lock' : 'gps_fixed'}
                  </span>
                  <span className="font-mono sm:font-body text-[10px] sm:text-[10.5px] font-semibold whitespace-nowrap tabular-nums">
                    {isRerouting || isOffRoute ? (
                      <>
                        <span className="sm:hidden">Reroute</span>
                        <span className="hidden sm:inline">Menyiapkan Rute Alternatif</span>
                      </>
                    ) : isRouteLocked ? (
                      <>
                        <span className="sm:hidden">{gpsAccuracyMeters ? `±${gpsAccuracyMeters}m` : 'Lock'}</span>
                        <span className="hidden sm:inline">
                          {`Terkunci di Rute${gpsAccuracyMeters ? ` (±${gpsAccuracyMeters} m)` : ''}`}
                        </span>
                      </>
                    ) : hasRealGps ? (
                      <>
                        <span className="sm:hidden">GPS</span>
                        <span className="hidden sm:inline">Menyesuaikan Rute</span>
                      </>
                    ) : (
                      <>
                        <span className="sm:hidden">Cari GPS</span>
                        <span className="hidden sm:inline">Mencari GPS</span>
                      </>
                    )}
                  </span>
                </div>
              </div>

              {/* Icon-Only Voice & Fullscreen Controls */}
              <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const next = !voiceEnabled;
                    setVoiceEnabled(next);
                    if (!next && navSpeechActiveRef.current && !aiStandbySpeaking && 'speechSynthesis' in window) {
                      window.speechSynthesis.cancel();
                      navSpeechActiveRef.current = false;
                    }
                    showToast(next ? 'Panduan suara aktif' : 'Panduan suara dibisukan');
                  }}
                  aria-label={voiceEnabled ? 'Bisukan panduan suara' : 'Aktifkan panduan suara'}
                  title={voiceEnabled ? 'Suara aktif (ketuk untuk bisukan)' : 'Suara bisu (ketuk untuk aktifkan)'}
                  className={`w-8 h-8 rounded-full backdrop-blur-xl border flex items-center justify-center shadow-md transition-colors ${
                    voiceEnabled
                      ? 'bg-neutral-950/55 border-white/22 text-white hover:bg-neutral-900/70'
                      : 'bg-rose-950/68 border-rose-400/45 text-rose-200'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {voiceEnabled ? 'volume_up' : 'volume_off'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={toggleBrowserFullscreen}
                  aria-label="Perbesar layar penuh perangkat"
                  title="Layar penuh perangkat"
                  className="w-8 h-8 rounded-full bg-neutral-950/55 hover:bg-neutral-900/70 backdrop-blur-xl border border-white/22 text-white flex items-center justify-center shadow-md transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    fullscreen
                  </span>
                </button>
              </div>
            </div>

            {/* Alternative Routes Strip (cleanly separated so indicators never crowd) */}
            {alternativeRoutes.length > 1 && (
              <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar px-0.5">
                {alternativeRoutes.map((alt) => {
                  const isActive = computedRoute?.id === alt.id;
                  return (
                    <button
                      key={alt.id}
                      type="button"
                      onClick={() => handleSelectAlternativeRoute(alt.id)}
                      className={`shrink-0 px-2.5 py-1 rounded-full backdrop-blur-xl border font-body text-[10px] font-semibold whitespace-nowrap transition-colors shadow-sm ${
                        isActive
                          ? 'bg-emerald-500/90 text-neutral-950 border-emerald-300/80'
                          : 'bg-neutral-950/55 text-sky-200 border-sky-400/35 hover:bg-neutral-900/75'
                      }`}
                    >
                      {alt.label} · {formatDurationId(alt.durationSeconds)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT SIDE FLOATING MONITORING & ICON-ONLY MAP CONTROLS */}
          <div className="relative z-20 mt-auto mb-auto self-end mr-2.5 sm:mr-3 flex flex-col items-end gap-2 pointer-events-none">
            {/* Live Compass Rose Visualization + Speedometer + Heading-Up Toggle (translucent) */}
            <button
              type="button"
              onClick={() => {
                void requestDeviceCompassAccess();
                setHeadingUp((prev) => {
                  const next = !prev;
                  if (next) setFollowUser(true);
                  showToast(
                    next
                      ? 'Kompas ikut arah jalan (Arah Depan Atas) aktif'
                      : 'Arah peta Utara di atas (North-Up)'
                  );
                  return next;
                });
              }}
              aria-label="Visualisasi kompas navigasi dan arah peta"
              title="Ubah orientasi kompas peta"
              className={`pointer-events-auto rounded-2xl backdrop-blur-xl border px-2 py-1.5 sm:px-2.5 sm:py-2 flex flex-col items-center gap-0.5 sm:gap-1 shadow-xl transition-colors ${
                headingUp && followUser
                  ? 'bg-neutral-950/58 border-emerald-400/45'
                  : 'bg-neutral-950/52 border-white/20'
              }`}
            >
              <NavCompassRose
                headingDeg={navHeadingDeg}
                headingUp={headingUp}
                followUser={followUser}
                theme="dark"
                size={44}
              />
              <span className="font-mono text-[13px] sm:text-sm font-bold tabular-nums leading-none mt-0.5">
                {liveSpeedKmh}
              </span>
              <span className="font-body text-[8.5px] sm:text-[9px] text-white/75 uppercase tracking-wider leading-none">
                km/j · {cardinalDirectionId(navHeadingDeg)}
              </span>
              <span className="font-mono text-[8px] font-semibold text-emerald-300 leading-none">
                {headingUp && followUser ? `${Math.round(navHeadingDeg)}°` : 'N↑'}
              </span>
            </button>

            {/* Map Theme Switcher (icon-only, no text label) */}
            {mapSettings.allowLayerSwitch && (
              <button
                type="button"
                onClick={() =>
                  setNavMapStyle((prev) =>
                    prev === 'admin'
                      ? 'voyager'
                      : prev === 'voyager'
                        ? 'night'
                        : prev === 'night'
                          ? 'satellite'
                          : 'admin'
                  )
                }
                aria-label="Ubah mode peta Admin, Siang, Malam, atau Satelit"
                title={`Mode peta: ${
                  navMapStyle === 'admin'
                    ? 'Admin'
                    : navMapStyle === 'night'
                      ? 'Malam'
                      : navMapStyle === 'satellite'
                        ? 'Satelit'
                        : 'Siang'
                }`}
                className="pointer-events-auto w-10 h-10 rounded-full bg-neutral-950/58 hover:bg-neutral-900/75 backdrop-blur-xl border border-white/22 text-white flex items-center justify-center shadow-xl transition-colors"
              >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  {navMapStyle === 'admin'
                    ? 'map'
                    : navMapStyle === 'night'
                      ? 'dark_mode'
                      : navMapStyle === 'satellite'
                        ? 'satellite_alt'
                        : 'light_mode'}
                </span>
              </button>
            )}

            {/* Recenter GPS Follow Me */}
            <button
              type="button"
              onClick={() => {
                setFollowUser(true);
                requestSingleGps(true);
              }}
              aria-label="Ikuti posisi GPS saya"
              title="Ikuti posisi GPS"
              className={`pointer-events-auto w-10 h-10 rounded-full backdrop-blur-xl border flex items-center justify-center shadow-xl transition-colors ${
                followUser
                  ? 'bg-emerald-500/90 text-neutral-950 border-emerald-300/80'
                  : 'bg-neutral-950/58 text-white border-white/22 hover:bg-neutral-900/75'
              }`}
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                my_location
              </span>
            </button>

            {/* Route Overview */}
            <button
              type="button"
              onClick={() => {
                setFollowUser(false);
                setFitSignal((s) => s + 1);
              }}
              aria-label="Lihat seluruh rute"
              title="Lihat seluruh rute"
              className="pointer-events-auto w-10 h-10 rounded-full bg-neutral-950/58 hover:bg-neutral-900/75 backdrop-blur-xl border border-white/22 text-white flex items-center justify-center shadow-xl transition-colors"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                alt_route
              </span>
            </button>
          </div>

          {/* BOTTOM LIVE NAVIGATION DOCK + EXPANDABLE STEPS DRAWER (translucent glass) */}
          <div className="relative z-20 px-2.5 sm:px-3 pb-[calc(env(safe-area-inset-bottom,0px)+10px)] flex flex-col gap-1.5 pointer-events-none">
            {stepsDrawerOpen && computedRoute && (
              <div className="pointer-events-auto rounded-2xl bg-neutral-950/72 backdrop-blur-2xl border border-white/18 p-3 max-h-[36dvh] overflow-y-auto shadow-2xl flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/12">
                  <span className="font-body text-label-sm font-semibold text-emerald-300">
                    Langkah Rute ({computedRoute.steps.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setStepsDrawerOpen(false)}
                    aria-label="Tutup daftar langkah rute"
                    title="Tutup"
                    className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
                {computedRoute.steps.map((s, idx) => (
                  <div
                    key={`${s.roadName}-${idx}`}
                    className={`flex items-start gap-2.5 p-2 rounded-xl ${
                      idx === activeStepIdx
                        ? 'bg-emerald-500/20 border border-emerald-400/40'
                        : 'bg-white/6'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px] text-emerald-300 shrink-0 mt-0.5" aria-hidden="true">
                      {getManeuverIcon(s.maneuverType, s.maneuverModifier)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-body text-label-sm text-white leading-snug">{s.instruction}</p>
                      <p className="font-mono text-[10px] text-white/70 mt-0.5 tabular-nums">
                        {formatDistanceId(s.distanceMeters)} · {formatDurationId(s.durationSeconds)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pointer-events-auto rounded-2xl bg-neutral-950/60 backdrop-blur-2xl border border-white/18 p-3 shadow-2xl flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-headline text-[21px] sm:text-headline-md text-emerald-400 font-bold tabular-nums leading-none">
                      {formatDurationId(remainingSeconds)}
                    </span>
                    <span className="font-mono text-[12px] sm:text-label-sm text-white/85 tabular-nums">
                      ({formatDistanceId(remainingDistanceMeters)})
                    </span>
                  </div>
                  <p className="font-body text-[11px] text-white/78 truncate mt-0.5">
                    ~{formatArrivalClock(remainingSeconds)} ·{' '}
                    <strong className="text-white">{selectedDestination.name}</strong>
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleShareLiveLocation}
                    aria-label="Bagikan lokasi dan rute"
                    title="Bagikan lokasi"
                    className="w-9 h-9 rounded-full bg-white/12 hover:bg-white/22 border border-white/15 text-white flex items-center justify-center transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      share_location
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStepsDrawerOpen((v) => !v)}
                    aria-label="Lihat langkah rute"
                    title="Daftar langkah rute"
                    className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors ${
                      stepsDrawerOpen
                        ? 'bg-emerald-500 text-neutral-950 border-emerald-300'
                        : 'bg-white/12 hover:bg-white/22 border-white/15 text-white'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      format_list_numbered
                    </span>
                  </button>
                </div>
              </div>

              {/* Icon-Only Travel Mode Quick Switch + Stop Navigation Button */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/12">
                <div className="flex items-center gap-1 p-0.5 rounded-full bg-white/10 border border-white/10">
                  {(
                    [
                      { id: 'driving', label: 'Mobil', icon: 'directions_car' },
                      { id: 'motorcycle', label: 'Motor', icon: 'two_wheeler' },
                      { id: 'walking', label: 'Jalan Kaki', icon: 'directions_walk' },
                    ] as Array<{ id: TravelMode; label: string; icon: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setTravelMode(m.id)}
                      aria-label={`Moda perjalanan: ${m.label}`}
                      title={m.label}
                      className={`w-9 h-8 rounded-full flex items-center justify-center transition-colors ${
                        travelMode === m.id
                          ? 'bg-emerald-500/95 text-neutral-950 shadow-sm'
                          : 'text-white/80 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        {m.icon}
                      </span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleExitFullScreenNav}
                  aria-label="Selesai navigasi"
                  title="Selesai navigasi"
                  className="w-10 h-8 rounded-full bg-rose-600/85 hover:bg-rose-500 border border-rose-300/35 text-white flex items-center justify-center transition-colors shadow-md"
                >
                  <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                    stop_circle
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
