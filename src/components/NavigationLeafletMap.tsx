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

export interface NavMapAlternativeRoute {
  id: string;
  label: string;
  points: Array<[number, number]>;
  distanceMeters: number;
  durationSeconds: number;
}

interface NavigationLeafletMapProps {
  destinations: NavMapDestinationPin[];
  selectedDestinationId: string | null;
  onSelectDestination?: (id: string) => void;
  userCoords: { lat: number; lng: number } | null;
  userHeadingDeg?: number | null;
  puckHeadingDeg?: number | null;
  headingUp?: boolean;
  vehicleSpeedKmh?: number;
  isMoving?: boolean;
  routePoints?: Array<[number, number]>;
  passedRoutePoints?: Array<[number, number]>;
  alternativeRoutes?: NavMapAlternativeRoute[];
  onSelectAlternativeRoute?: (id: string) => void;
  isRouteLocked?: boolean;
  gpsAccuracyMeters?: number | null;
  customPinCoords?: { lat: number; lng: number } | null;
  onPickMapPoint?: (lat: number, lng: number) => void;
  isNavigating?: boolean;
  followUser?: boolean;
  onUserPanMap?: () => void;
  mapStyle?: NavMapStyleMode;
  zoomControlSignal?: number;
  fitRouteSignal?: number;
  zoomDelta?: number;
  routeDistanceLabel?: string;
  routeDurationLabel?: string;
  routeSource?: 'osrm' | 'direct';
  loadingRoute?: boolean;
  originLabel?: string;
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
  if (isMoving || speedKmh >= 2.5) {
    if (speedKmh <= 22) return 18.5;
    if (speedKmh <= 45) return 18.0;
    if (speedKmh <= 70) return 17.5;
    return 17.0;
  }
  return 18.25;
}

export function NavigationLeafletMap({
  destinations,
  selectedDestinationId,
  onSelectDestination,
  userCoords,
  userHeadingDeg = 0,
  puckHeadingDeg = null,
  headingUp = false,
  vehicleSpeedKmh = 0,
  isMoving = false,
  routePoints = [],
  passedRoutePoints = [],
  alternativeRoutes = [],
  onSelectAlternativeRoute,
  isRouteLocked = false,
  gpsAccuracyMeters = null,
  customPinCoords = null,
  onPickMapPoint,
  isNavigating = false,
  followUser = false,
  onUserPanMap,
  mapStyle = 'admin',
  zoomControlSignal = 0,
  fitRouteSignal = 0,
  zoomDelta = 0,
  routeDistanceLabel,
  routeDurationLabel,
  routeSource,
  loadingRoute = false,
  originLabel = 'Titik Awal (GPS Anda)',
}: NavigationLeafletMapProps) {
  const { mapSettings } = useAtelier();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const layersRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const renderedCoordsRef = useRef<{ lat: number; lng: number } | null>(null);
  const markerAnimRafRef = useRef<number | null>(null);
  const continuousPuckHeadingRef = useRef<number>(0);

  const continuousRotationRef = useRef<number>(0);
  const manualZoomHoldUntilRef = useRef<number>(0);
  const hasEnteredNavViewRef = useRef<boolean>(false);

  const onSelectDestRef = useRef(onSelectDestination);
  const onPickRef = useRef(onPickMapPoint);
  const onUserPanRef = useRef(onUserPanMap);
  const onSelectAltRouteRef = useRef(onSelectAlternativeRoute);
  onSelectDestRef.current = onSelectDestination;
  onPickRef.current = onPickMapPoint;
  onUserPanRef.current = onUserPanMap;
  onSelectAltRouteRef.current = onSelectAlternativeRoute;

  const rotateForHeadingUp = Boolean(headingUp && followUser && Number.isFinite(userHeadingDeg));
  const targetCompassRot = rotateForHeadingUp
    ? ((Number(userHeadingDeg) % 360) + 360) % 360
    : 0;

  if (!rotateForHeadingUp) {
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

    const routeLayer = L.layerGroup().addTo(map);
    const layers = L.layerGroup().addTo(map);
    const userLayer = L.layerGroup().addTo(map);
    mapRef.current = map;
    routeLayerRef.current = routeLayer;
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
      if (markerAnimRafRef.current !== null) {
        window.cancelAnimationFrame(markerAnimRafRef.current);
        markerAnimRafRef.current = null;
      }
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      routeLayerRef.current = null;
      layersRef.current = null;
      userLayerRef.current = null;
      userMarkerRef.current = null;
      renderedCoordsRef.current = null;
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

    let tileErrors = 0;
    let fallbackApplied = false;
    const layer = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: 19,
    });
    layer.on('tileerror', () => {
      tileErrors += 1;
      if (tileErrors >= 4 && !fallbackApplied && !cfg.url.includes('tile.openstreetmap.org')) {
        fallbackApplied = true;
        if (tileRef.current) {
          map.removeLayer(tileRef.current);
        }
        const osmFallback = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap contributors',
          maxZoom: 19,
        });
        osmFallback.addTo(map);
        tileRef.current = osmFallback;
      }
    });
    layer.addTo(map);
    tileRef.current = layer;
  }, [mapStyle, mapSettings.provider, mapSettings.tileUrl, mapSettings.apiKey, mapSettings.attribution]);

  // Animated primary route polyline + clickable alternative routes + traversed trail behind vehicle
  useEffect(() => {
    const routeGroup = routeLayerRef.current;
    if (!routeGroup) return;
    routeGroup.clearLayers();

    // Draw alternative routes underneath primary guide line so driver can tap to switch
    alternativeRoutes.forEach((alt) => {
      if (!alt.points || alt.points.length < 2) return;
      const altCasing = L.polyline(alt.points, {
        color: isNavigating ? '#1E293B' : '#475569',
        weight: isNavigating ? 9 : 6,
        opacity: 0.45,
        lineJoin: 'round',
        lineCap: 'round',
        interactive: true,
      });
      const altLine = L.polyline(alt.points, {
        color: isNavigating ? '#93C5FD' : '#64748B',
        weight: isNavigating ? 5 : 3.5,
        opacity: 0.78,
        dashArray: '8 8',
        lineJoin: 'round',
        lineCap: 'round',
        interactive: true,
      });
      const handlePickAlt = (evt: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(evt);
        onSelectAltRouteRef.current?.(alt.id);
      };
      altCasing.on('click', handlePickAlt);
      altLine.on('click', handlePickAlt);
      altLine.bindTooltip(escapeHtml(alt.label), { sticky: true });
      altCasing.addTo(routeGroup);
      altLine.addTo(routeGroup);
    });

    if (passedRoutePoints.length >= 2) {
      L.polyline(passedRoutePoints, {
        color: isNavigating ? '#334155' : '#9D6B80',
        weight: isNavigating ? 7 : 4,
        opacity: 0.42,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(routeGroup);
    }

    if (routePoints.length >= 2) {
      // High-contrast casing
      L.polyline(routePoints, {
        color: isNavigating ? '#064E3B' : '#5A1134',
        weight: isNavigating ? 12 : 7,
        opacity: 0.56,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(routeGroup);

      // Core route path
      L.polyline(routePoints, {
        color: isNavigating ? '#10B981' : '#981652',
        weight: isNavigating ? 7.5 : 4.5,
        opacity: 0.98,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(routeGroup);

      // Animated directional flow dashes pointing toward destination
      L.polyline(routePoints, {
        color: isNavigating ? '#A7F3D0' : '#FCE7F3',
        weight: isNavigating ? 3.5 : 2.5,
        opacity: isNavigating ? 0.95 : 0.85,
        lineJoin: 'round',
        lineCap: 'round',
        className: isNavigating ? 'atelier-nav-route-flow' : 'atelier-nav-route-preview-flow',
      }).addTo(routeGroup);

      // Midpoint distance & ETA badge on the interactive Leaflet map during pre-navigation preview
      if (!isNavigating && (routeDistanceLabel || routeDurationLabel)) {
        const midIdx = Math.floor(routePoints.length / 2);
        const midPt = routePoints[midIdx];
        if (midPt) {
          const safeDist = escapeHtml(routeDistanceLabel || '');
          const safeDur = escapeHtml(routeDurationLabel || '');
          const badgePrefix = routeSource === 'direct' ? 'Jalur Lurus · ' : '';
          const badgeIcon = loadingRoute ? '⏳' : routeSource === 'direct' ? '📏' : '🛣️';
          const badgeHtml = `<div style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:9999px;background:rgba(15,23,42,0.92);color:#FFFFFF;border:1.5px solid #F5DFBB;box-shadow:0 4px 14px rgba(0,0,0,0.35);font-size:11px;font-weight:700;white-space:nowrap;transform:translate(-50%,-50%);pointer-events:none">
            <span>${badgeIcon}</span>
            <span>${badgePrefix}${safeDist}${safeDist && safeDur ? ' · ' : ''}${safeDur}</span>
          </div>`;
          L.marker(midPt, {
            icon: L.divIcon({
              className: 'atelier-route-midpoint-badge',
              html: badgeHtml,
              iconSize: [0, 0],
            }),
            interactive: false,
            zIndexOffset: 950,
          }).addTo(routeGroup);
        }
      }
    }
  }, [routePoints, passedRoutePoints, alternativeRoutes, isNavigating, routeDistanceLabel, routeDurationLabel, routeSource, loadingRoute]);

  // Destination & custom pin rendering
  useEffect(() => {
    const group = layersRef.current;
    if (!group) return;
    group.clearLayers();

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
      if (!isNavigating) {
        const routeInfoLine =
          isSelected && routeDistanceLabel
            ? `<div style="margin-top:4px;font-size:11px;font-weight:700;color:#047857">${routeSource === 'direct' ? 'Jalur Lurus: ' : 'Rute Jalan: '}${escapeHtml(routeDistanceLabel)}${routeDurationLabel ? ` · ${escapeHtml(routeDurationLabel)}` : ''}</div>`
            : '';
        marker.bindPopup(
          `<div style="min-width:155px;font-family:inherit;line-height:1.35">
            <div style="font-size:10px;font-weight:700;color:#981652;text-transform:uppercase">${safeCat}</div>
            <div style="font-size:12.5px;font-weight:700;color:#1F1619;margin-top:1px">${safeName}</div>
            <div style="font-size:10px;color:#574A4E;margin-top:2px">${dest.lat.toFixed(5)}, ${dest.lng.toFixed(5)}</div>
            ${routeInfoLine}
          </div>`,
          { offset: [0, -24], closeButton: false }
        );
      }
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
  }, [destinations, selectedDestinationId, customPinCoords, isNavigating, routeDistanceLabel, routeDurationLabel, routeSource]);

  // Persistent route-locked GPS puck + rAF glide + smooth heading rotation (zero marker flicker)
  useEffect(() => {
    const userGroup = userLayerRef.current;
    if (!userGroup) return;

    if (!userCoords) {
      userGroup.clearLayers();
      userMarkerRef.current = null;
      renderedCoordsRef.current = null;
      return;
    }

    const rawHeading = Number.isFinite(puckHeadingDeg)
      ? Number(puckHeadingDeg)
      : Number.isFinite(userHeadingDeg)
        ? Number(userHeadingDeg)
        : 0;
    continuousPuckHeadingRef.current += shortestAngleDelta(
      continuousPuckHeadingRef.current,
      ((rawHeading % 360) + 360) % 360
    );
    const heading = continuousPuckHeadingRef.current;

    const ringBorder = isRouteLocked
      ? 'rgba(52, 211, 153, 0.85)'
      : gpsAccuracyMeters && gpsAccuracyMeters > 55
        ? 'rgba(251, 191, 36, 0.78)'
        : 'rgba(16, 185, 129, 0.6)';
    const ringFill = isRouteLocked ? 'rgba(16, 185, 129, 0.22)' : 'rgba(251, 191, 36, 0.16)';
    const arrowColor = isRouteLocked ? '#34D399' : '#FBBF24';

    if (!userMarkerRef.current) {
      const puckIcon = L.divIcon({
        className: 'atelier-live-user-puck',
        html: `<div style="position:relative;width:52px;height:52px;display:flex;align-items:center;justify-content:center;pointer-events:none">
          <div class="atelier-puck-cone" style="position:absolute;inset:0;transform:rotate(${heading}deg);transition:transform 0.2s linear;display:flex;align-items:flex-start;justify-content:center;pointer-events:none">
            <div style="width:26px;height:26px;background:linear-gradient(180deg, rgba(16,185,129,0.5) 0%, rgba(16,185,129,0.02) 100%);clip-path:polygon(18% 0%, 82% 0%, 58% 100%, 42% 100%)"></div>
          </div>
          <div class="atelier-puck-halo" style="position:absolute;inset:7px;border-radius:9999px;background:${ringFill};border:1.5px solid ${ringBorder}"></div>
          <div class="atelier-puck-arrow" style="position:relative;width:30px;height:30px;border-radius:9999px;background:#0F172A;border:2.5px solid ${arrowColor};display:flex;align-items:center;justify-content:center;box-shadow:0 3px 12px rgba(0,0,0,0.5);transform:rotate(${heading}deg);transition:transform 0.2s linear">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="${arrowColor}" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 2.5L19.2 19.5L12 16L4.8 19.5L12 2.5Z" />
            </svg>
          </div>
        </div>`,
        iconSize: [52, 52],
        iconAnchor: [26, 26],
      });

      const marker = L.marker([userCoords.lat, userCoords.lng], {
        icon: puckIcon,
        zIndexOffset: 1200,
        interactive: !isNavigating,
      }).addTo(userGroup);
      if (!isNavigating) {
        marker.bindTooltip(escapeHtml(originLabel), { direction: 'top', offset: [0, -22] });
      }
      userMarkerRef.current = marker;
      renderedCoordsRef.current = { lat: userCoords.lat, lng: userCoords.lng };
      return;
    }

    // Update heading rotation & lock halo in-place without recreating marker
    const el = userMarkerRef.current.getElement();
    if (el) {
      const coneEl = el.querySelector<HTMLElement>('.atelier-puck-cone');
      const arrowEl = el.querySelector<HTMLElement>('.atelier-puck-arrow');
      const haloEl = el.querySelector<HTMLElement>('.atelier-puck-halo');
      if (coneEl) coneEl.style.transform = `rotate(${heading}deg)`;
      if (arrowEl) {
        arrowEl.style.transform = `rotate(${heading}deg)`;
        arrowEl.style.borderColor = arrowColor;
        const svgPath = arrowEl.querySelector('path');
        if (svgPath) svgPath.setAttribute('fill', arrowColor);
      }
      if (haloEl) {
        haloEl.style.background = ringFill;
        haloEl.style.borderColor = ringBorder;
      }
    }

    const from = renderedCoordsRef.current || userCoords;
    const to = userCoords;
    const jumpMeters = L.latLng(from.lat, from.lng).distanceTo(L.latLng(to.lat, to.lng));

    if (markerAnimRafRef.current !== null) {
      window.cancelAnimationFrame(markerAnimRafRef.current);
      markerAnimRafRef.current = null;
    }

    if ((isRouteLocked && jumpMeters > 24) || jumpMeters < 0.3 || jumpMeters > 350) {
      userMarkerRef.current.setLatLng([to.lat, to.lng]);
      renderedCoordsRef.current = { lat: to.lat, lng: to.lng };
      return;
    }

    const startTime = performance.now();
    const durationMs = 190;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const lat = from.lat + (to.lat - from.lat) * progress;
      const lng = from.lng + (to.lng - from.lng) * progress;
      userMarkerRef.current?.setLatLng([lat, lng]);
      renderedCoordsRef.current = { lat, lng };
      if (progress < 1) {
        markerAnimRafRef.current = window.requestAnimationFrame(tick);
      } else {
        markerAnimRafRef.current = null;
      }
    };
    markerAnimRafRef.current = window.requestAnimationFrame(tick);
  }, [userCoords?.lat, userCoords?.lng, userHeadingDeg, puckHeadingDeg, isRouteLocked, gpsAccuracyMeters]);

  // Keep Leaflet viewport bounds synced when switching between North-Up box and 176vmax Heading-Up pane
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const raf = window.requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [rotateForHeadingUp, isNavigating]);

  // Auto-follow user & maintain zoomed-in street-level view throughout the entire trip
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !followUser || !userCoords) return;

    const shouldFollowAndZoom = isNavigating || isMoving || vehicleSpeedKmh >= 2.5 || headingUp;
    if (!shouldFollowAndZoom) return;

    const enteringNav = isNavigating && !hasEnteredNavViewRef.current;
    hasEnteredNavViewRef.current = isNavigating;

    const hasManualZoomOverride = !enteringNav && Date.now() < manualZoomHoldUntilRef.current;
    const currentZoom = map.getZoom();
    const targetAutoZoom = computeVehicleNavigationZoom(vehicleSpeedKmh, isMoving);
    const nextZoom = hasManualZoomOverride
      ? isNavigating
        ? Math.max(17.0, currentZoom)
        : currentZoom
      : isNavigating
        ? targetAutoZoom
        : isMoving || vehicleSpeedKmh >= 2.5
          ? targetAutoZoom
          : Math.max(currentZoom, 17.0);

    map.setView([userCoords.lat, userCoords.lng], nextZoom, {
      animate: !enteringNav,
      duration: 0.22,
      easeLinearity: 0.95,
    });
  }, [isNavigating, followUser, headingUp, userCoords?.lat, userCoords?.lng, vehicleSpeedKmh, isMoving]);

  // Fit bounds ONLY outside active turn-by-turn navigation so map never zooms out mid-journey
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (isNavigating && followUser) {
      return;
    }

    if (routePoints.length >= 2) {
      const bounds = L.latLngBounds(routePoints);
      map.fitBounds(bounds, {
        padding: isNavigating ? [80, 56] : [54, 48],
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

  // Handle explicit zoom button triggers (restores zoomed-in auto-scale briefly afterwards)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || zoomControlSignal === 0) return;
    manualZoomHoldUntilRef.current = Date.now() + (isNavigating ? 4000 : 8000);
    if (zoomDelta > 0) {
      map.zoomIn();
    } else if (zoomDelta < 0) {
      map.zoomOut();
    }
  }, [zoomControlSignal, zoomDelta, isNavigating]);

  const mapContainerStyle: React.CSSProperties | undefined = rotateForHeadingUp
    ? ({
        width: '176vmax',
        height: '176vmax',
        position: 'absolute',
        left: '50%',
        top: isNavigating ? '64%' : '56%',
        transform: `translate(-50%, -50%) rotate(${-activeMapRotationDeg}deg)`,
        transition: 'transform 0.2s linear',
        '--atelier-map-counter-rot': `${activeMapRotationDeg}deg`,
      } as React.CSSProperties)
    : undefined;

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div
        ref={containerRef}
        style={mapContainerStyle}
        className={`${rotateForHeadingUp ? '' : 'w-full h-full '}atelier-leaflet-map`}
      />
      {loadingRoute && !isNavigating && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute top-12 left-1/2 -translate-x-1/2 z-[1000] px-3 py-1 rounded-full bg-slate-900/90 text-white border border-amber-200/60 shadow-lg flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap"
        >
          <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Menghitung jarak &amp; rute jalan...</span>
        </div>
      )}
    </div>
  );
}
