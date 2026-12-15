import L from 'leaflet';
import React, { useEffect, useRef } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { MAP_PROVIDER_PRESETS } from '../data/initialData';

export type NavMapStyleMode = 'admin' | 'voyager' | 'night' | 'satellite';

export interface NavMapDestinationPin {
  id: string;
  name: string;
  categoryLabel: string;
  lat: number;
  lng: number;
  accentHex?: string;
}

interface NavigationLeafletMapProps {
  destinations: NavMapDestinationPin[];
  selectedDestinationId: string | null;
  onSelectDestination?: (id: string) => void;
  userCoords: { lat: number; lng: number } | null;
  userHeadingDeg?: number | null;
  headingUp?: boolean;
  vehicleSpeedKmh?: number;
  isMoving?: boolean;
  routePoints?: Array<[number, number]>;
  customPinCoords?: { lat: number; lng: number } | null;
  onPickMapPoint?: (lat: number, lng: number) => void;
  isNavigating?: boolean;
  followUser?: boolean;
  onUserPanMap?: () => void;
  mapStyle?: NavMapStyleMode;
  zoomControlSignal?: number;
  fitRouteSignal?: number;
  zoomDelta?: number;
}

const TILE_CONFIGS: Record<Exclude<NavMapStyleMode, 'admin'>, { url: string; attribution: string }> = {
  voyager: {
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    attribution: '© OpenStreetMap · CARTO',
  },
  night: {
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '© OpenStreetMap · CARTO Dark',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '© Esri World Imagery',
  },
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  const diff = ((toDeg - fromDeg + 540) % 360) - 180;
  return diff;
}

function computeVehicleNavigationZoom(speedKmh: number, isMoving: boolean): number {
  if (isMoving || speedKmh >= 3) {
    if (speedKmh <= 25) return 18;
    if (speedKmh <= 55) return 17.5;
    return 16.75;
  }
  return 16.5;
}

export function NavigationLeafletMap({
  destinations,
  selectedDestinationId,
  onSelectDestination,
  userCoords,
  userHeadingDeg = 0,
  headingUp = false,
  vehicleSpeedKmh = 0,
  isMoving = false,
  routePoints = [],
  customPinCoords = null,
  onPickMapPoint,
  isNavigating = false,
  followUser = false,
  onUserPanMap,
  mapStyle = 'admin',
  zoomControlSignal = 0,
  fitRouteSignal = 0,
  zoomDelta = 0,
}: NavigationLeafletMapProps) {
  const { mapSettings } = useAtelier();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const layersRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);

  const continuousRotationRef = useRef<number>(0);
  const manualZoomHoldUntilRef = useRef<number>(0);

  const onSelectDestRef = useRef(onSelectDestination);
  const onPickRef = useRef(onPickMapPoint);
  const onUserPanRef = useRef(onUserPanMap);
  onSelectDestRef.current = onSelectDestination;
  onPickRef.current = onPickMapPoint;
  onUserPanRef.current = onUserPanMap;

  const targetCompassRot =
    isNavigating && headingUp && followUser && Number.isFinite(userHeadingDeg)
      ? ((Number(userHeadingDeg) % 360) + 360) % 360
      : 0;

  if (targetCompassRot === 0 && !headingUp) {
    // Smoothly unwind toward nearest 360 multiple when returning to North-Up
    const mod = ((continuousRotationRef.current % 360) + 360) % 360;
    const delta = mod > 180 ? 360 - mod : -mod;
    continuousRotationRef.current += delta;
  } else {
    continuousRotationRef.current += shortestAngleDelta(
      continuousRotationRef.current,
      targetCompassRot
    );
  }
  const activeMapRotationDeg = continuousRotationRef.current;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialZoom = isNavigating
      ? computeVehicleNavigationZoom(vehicleSpeedKmh, isMoving)
      : Number.isFinite(mapSettings.defaultZoom)
        ? Math.min(18, Math.max(3, mapSettings.defaultZoom))
        : 12;

    const map = L.map(containerRef.current, {
      center: userCoords ? [userCoords.lat, userCoords.lng] : [-6.2088, 106.8456],
      zoom: initialZoom,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      zoomControl: false,
      attributionControl: !isNavigating,
      scrollWheelZoom: true,
    });

    const layers = L.layerGroup().addTo(map);
    const userLayer = L.layerGroup().addTo(map);
    mapRef.current = map;
    layersRef.current = layers;
    userLayerRef.current = userLayer;

    map.on('click', (evt: L.LeafletMouseEvent) => {
      onPickRef.current?.(
        Number(evt.latlng.lat.toFixed(6)),
        Number(evt.latlng.lng.toFixed(6))
      );
    });

    map.on('dragstart', () => {
      onUserPanRef.current?.();
    });

    const rafId = window.requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
    });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize({ animate: false });
      });
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      layersRef.current = null;
      userLayerRef.current = null;
    };
  }, []);

  // Tile style updates (synced with Admin mapSettings by default)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileRef.current) {
      map.removeLayer(tileRef.current);
      tileRef.current = null;
    }

    let cfg: { url: string; attribution: string };
    if (mapStyle === 'admin') {
      const preset = MAP_PROVIDER_PRESETS[mapSettings.provider] || MAP_PROVIDER_PRESETS['carto-voyager'];
      const rawUrl = (mapSettings.tileUrl || preset.tileUrl || '').trim();
      const apiKey = (mapSettings.apiKey || '').trim();
      if (!rawUrl || (rawUrl.includes('{apikey}') && !apiKey)) {
        cfg = {
          url: MAP_PROVIDER_PRESETS['carto-voyager'].tileUrl,
          attribution: MAP_PROVIDER_PRESETS['carto-voyager'].attribution,
        };
      } else {
        cfg = {
          url: rawUrl.includes('{apikey}')
            ? rawUrl.replace(/\{apikey\}/g, encodeURIComponent(apiKey))
            : rawUrl,
          attribution: (mapSettings.attribution || preset.attribution || '© OpenStreetMap').trim(),
        };
      }
    } else {
      cfg = TILE_CONFIGS[mapStyle] || TILE_CONFIGS.voyager;
    }

    const layer = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: 19,
    });
    layer.addTo(map);
    tileRef.current = layer;
  }, [mapStyle, mapSettings.provider, mapSettings.tileUrl, mapSettings.apiKey, mapSettings.attribution]);

  // Destinations, custom picked pin, and route line rendering
  useEffect(() => {
    const group = layersRef.current;
    if (!group) return;
    group.clearLayers();

    if (routePoints.length >= 2) {
      L.polyline(routePoints, {
        color: isNavigating ? '#0F172A' : '#5A1134',
        weight: isNavigating ? 10 : 6,
        opacity: 0.45,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(group);

      L.polyline(routePoints, {
        color: isNavigating ? '#10B981' : '#981652',
        weight: isNavigating ? 6 : 3.5,
        opacity: 0.96,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(group);
    }

    destinations.forEach((dest) => {
      const isSelected = dest.id === selectedDestinationId;
      if (isNavigating && !isSelected) return;

      const safeName = escapeHtml(dest.name);
      const safeCat = escapeHtml(dest.categoryLabel);
      const pinColor = isSelected ? '#981652' : dest.accentHex || '#5A1134';
      const icon = L.divIcon({
        className: 'atelier-nav-dest-pin',
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-88%) rotate(var(--atelier-map-counter-rot, 0deg));transition:transform 0.25s linear;cursor:pointer">
          <div style="width:${isSelected ? 34 : 26}px;height:${isSelected ? 34 : 26}px;border-radius:9999px;background:${pinColor};color:#FFFDF8;border:2.5px solid #F5DFBB;display:flex;align-items:center;justify-content:center;font-size:${isSelected ? 15 : 12}px;font-weight:700;box-shadow:0 4px 12px rgba(0,0,0,0.35)">${isSelected ? '★' : '•'}</div>
          <span style="margin-top:2px;padding:2px 7px;border-radius:6px;background:${isSelected ? '#981652' : 'rgba(255,255,255,0.95)'};color:${isSelected ? '#FFFFFF' : '#24181C'};border:1px solid #DDBFC6;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.2)">${safeName}</span>
        </div>`,
        iconSize: [0, 0],
      });

      const marker = L.marker([dest.lat, dest.lng], {
        icon,
        zIndexOffset: isSelected ? 800 : 200,
      });
      marker.on('click', (evt) => {
        L.DomEvent.stopPropagation(evt);
        onSelectDestRef.current?.(dest.id);
      });
      marker.bindTooltip(`${safeCat} · ${safeName}`, { direction: 'top', offset: [0, -28] });
      marker.addTo(group);
    });

    if (customPinCoords && !isNavigating) {
      const customIcon = L.divIcon({
        className: 'atelier-custom-nav-pin',
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-85%)">
          <div style="width:28px;height:28px;border-radius:9999px;background:#F5DFBB;color:#981652;border:2.5px solid #981652;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:700;box-shadow:0 3px 10px rgba(0,0,0,0.3)">+</div>
          <span style="margin-top:2px;padding:1px 6px;border-radius:4px;background:#24181C;color:#F5DFBB;font-size:9px;font-weight:600;white-space:nowrap">Pin Tujuan</span>
        </div>`,
        iconSize: [0, 0],
      });
      L.marker([customPinCoords.lat, customPinCoords.lng], {
        icon: customIcon,
        zIndexOffset: 900,
      }).addTo(group);
    }
  }, [destinations, selectedDestinationId, routePoints, customPinCoords, isNavigating]);

  // Live user GPS puck + road-aligned directional cone
  useEffect(() => {
    const userGroup = userLayerRef.current;
    if (!userGroup) return;
    userGroup.clearLayers();
    if (!userCoords) return;

    const heading = Number.isFinite(userHeadingDeg) ? Number(userHeadingDeg) : 0;
    const puckIcon = L.divIcon({
      className: 'atelier-live-user-puck',
      html: `<div style="position:relative;width:54px;height:54px;transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center">
        <div style="position:absolute;inset:0;transform:rotate(${heading}deg);transition:transform 0.22s linear;display:flex;align-items:flex-start;justify-content:center;pointer-events:none">
          <div style="width:30px;height:28px;background:linear-gradient(180deg, rgba(16,185,129,0.48) 0%, rgba(16,185,129,0.02) 100%);clip-path:polygon(15% 0%, 85% 0%, 58% 100%, 42% 100%)"></div>
        </div>
        <div style="position:absolute;inset:6px;border-radius:9999px;background:rgba(16,185,129,0.22);border:1.5px solid rgba(16,185,129,0.55)"></div>
        <div style="position:relative;width:30px;height:30px;border-radius:9999px;background:#0F172A;border:2.5px solid #34D399;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 12px rgba(0,0,0,0.5);transform:rotate(${heading}deg);transition:transform 0.22s linear">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="#34D399" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 2L19 20L12 16.5L5 20L12 2Z" />
          </svg>
        </div>
      </div>`,
      iconSize: [54, 54],
    });

    L.marker([userCoords.lat, userCoords.lng], {
      icon: puckIcon,
      zIndexOffset: 1200,
      interactive: false,
    }).addTo(userGroup);
  }, [userCoords?.lat, userCoords?.lng, userHeadingDeg]);

  // Auto-follow user & dynamically zoom in when vehicle is moving during active navigation
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (isNavigating && followUser && userCoords) {
      const hasManualZoomOverride = Date.now() < manualZoomHoldUntilRef.current;
      const currentZoom = map.getZoom();
      const targetAutoZoom = computeVehicleNavigationZoom(vehicleSpeedKmh, isMoving);
      const nextZoom = hasManualZoomOverride
        ? currentZoom
        : isMoving || vehicleSpeedKmh >= 3
          ? Math.max(currentZoom, targetAutoZoom)
          : Math.max(currentZoom, 16.5);

      map.setView([userCoords.lat, userCoords.lng], nextZoom, {
        animate: true,
        duration: 0.42,
      });
    }
  }, [isNavigating, followUser, userCoords?.lat, userCoords?.lng, vehicleSpeedKmh, isMoving]);

  // Fit bounds when destination or route overview is explicitly triggered
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (routePoints.length >= 2) {
      const bounds = L.latLngBounds(routePoints);
      map.fitBounds(bounds, {
        padding: isNavigating ? [80, 56] : [36, 36],
        maxZoom: 16,
      });
      return;
    }

    if (selectedDestinationId) {
      const dest = destinations.find((d) => d.id === selectedDestinationId);
      if (dest) {
        const pts: [number, number][] = [[dest.lat, dest.lng]];
        if (userCoords) pts.push([userCoords.lat, userCoords.lng]);
        if (pts.length === 1) {
          map.flyTo(pts[0], 14, { duration: 0.5 });
        } else {
          const distMeters = L.latLng(pts[0]).distanceTo(L.latLng(pts[1]));
          if (distMeters < 200) {
            map.flyTo(pts[0], 15, { duration: 0.5 });
          } else {
            map.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 15 });
          }
        }
      }
    }
  }, [selectedDestinationId, fitRouteSignal]);

  // Handle explicit zoom button triggers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || zoomControlSignal === 0) return;
    manualZoomHoldUntilRef.current = Date.now() + 8000;
    if (zoomDelta > 0) {
      map.zoomIn();
    } else if (zoomDelta < 0) {
      map.zoomOut();
    }
  }, [zoomControlSignal, zoomDelta]);

  const mapContainerStyle: React.CSSProperties | undefined = isNavigating
    ? ({
        width: '155vmax',
        height: '155vmax',
        position: 'absolute',
        left: '50%',
        top: '50%',
        transform: `translate(-50%, -50%) rotate(${-activeMapRotationDeg}deg)`,
        transition: 'transform 0.28s linear',
        '--atelier-map-counter-rot': `${activeMapRotationDeg}deg`,
      } as React.CSSProperties)
    : undefined;

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div
        ref={containerRef}
        style={mapContainerStyle}
        className={`${isNavigating ? '' : 'w-full h-full '}atelier-leaflet-map`}
      />
    </div>
  );
}
