import L from 'leaflet';
import React, { useEffect, useRef, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { MAP_PROVIDER_PRESETS } from '../data/initialData';
import { JastipTrip, MapProviderPreset, PublicTripPost } from '../types/atelier';

interface OpenSourceMapProps {
  trips: JastipTrip[];
  selectedTripKey?: string;
  onSelectTrip?: (tripKey: string) => void;
  tripPosts?: PublicTripPost[];
  selectedTripPostId?: string | null;
  onSelectTripPost?: (postId: string) => void;
  showRoutes?: boolean;
  pickPinCoords?: { lat: number; lng: number } | null;
  pickPinLabel?: string;
  onPickLocation?: (lat: number, lng: number) => void;
  heightClass?: string;
  hideLayerSwitcher?: boolean;
}

const JAKARTA_COORDS: [number, number] = [-6.2088, 106.8456];

const QUICK_LAYER_PRESETS: { id: MapProviderPreset; short: string }[] = [
  { id: 'carto-voyager', short: 'Voyager' },
  { id: 'osm', short: 'OSM' },
  { id: 'opentopo', short: 'Topo' },
  { id: 'esri-sat', short: 'Satelit' },
];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeMarkerPhotoUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // invalid url
  }
  return '';
}

export function OpenSourceMap({
  trips,
  selectedTripKey,
  onSelectTrip,
  tripPosts = [],
  selectedTripPostId = null,
  onSelectTripPost,
  showRoutes = false,
  pickPinCoords = null,
  pickPinLabel = 'Pin Baru',
  onPickLocation,
  heightClass = 'h-48',
  hideLayerSwitcher = false,
}: OpenSourceMapProps) {
  const { mapSettings } = useAtelier();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const zoomControlRef = useRef<L.Control.Zoom | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [overrideLayer, setOverrideLayer] = useState<MapProviderPreset | null>(null);

  const onSelectRef = useRef(onSelectTrip);
  const onSelectPostRef = useRef(onSelectTripPost);
  const onPickRef = useRef(onPickLocation);
  onSelectRef.current = onSelectTrip;
  onSelectPostRef.current = onSelectTripPost;
  onPickRef.current = onPickLocation;

  useEffect(() => {
    setOverrideLayer(null);
  }, [mapSettings.provider, mapSettings.tileUrl]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [24, 105],
      zoom: mapSettings.defaultZoom || 3,
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: false,
    });

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    map.on('click', (evt: L.LeafletMouseEvent) => {
      if (onPickRef.current) {
        onPickRef.current(
          Number(evt.latlng.lat.toFixed(6)),
          Number(evt.latlng.lng.toFixed(6))
        );
      }
    });

    const rafId = window.requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
    });
    const timerId = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 200);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize({ animate: false });
      });
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      zoomControlRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Toggle Zoom Control dynamically from Admin setting
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (mapSettings.showZoomControl && !zoomControlRef.current) {
      zoomControlRef.current = L.control.zoom({ position: 'topleft' }).addTo(map);
    } else if (!mapSettings.showZoomControl && zoomControlRef.current) {
      map.removeControl(zoomControlRef.current);
      zoomControlRef.current = null;
    }
  }, [mapSettings.showZoomControl]);

  // Update tile layer when mapSettings or quick layer switcher change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    const activePreset = overrideLayer ? MAP_PROVIDER_PRESETS[overrideLayer] : null;
    const rawUrl =
      activePreset?.tileUrl ||
      mapSettings.tileUrl.trim() ||
      MAP_PROVIDER_PRESETS.osm.tileUrl;
    const resolvedUrl = rawUrl.replace('{apikey}', encodeURIComponent(mapSettings.apiKey.trim()));
    const attribution =
      activePreset?.attribution || mapSettings.attribution || '© OpenStreetMap contributors';

    const tileLayer = L.tileLayer(resolvedUrl, {
      attribution,
      maxZoom: 18,
    });
    tileLayer.addTo(map);
    tileLayerRef.current = tileLayer;
  }, [mapSettings.tileUrl, mapSettings.apiKey, mapSettings.attribution, overrideLayer]);

  // Render markers, routes, public trip photo posts, and picked pin
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (showRoutes) {
      const originIcon = L.divIcon({
        className: 'atelier-origin-pin',
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%)">
          <div style="width:22px;height:22px;border-radius:9999px;background:#F5DFBB;color:#241A00;border:2px solid #981652;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.25)">J</div>
          <span style="margin-top:2px;padding:1px 5px;border-radius:4px;background:#F5DFBB;color:#241A00;font-size:9px;font-weight:600;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,0.2)">Jakarta</span>
        </div>`,
        iconSize: [0, 0],
      });
      L.marker(JAKARTA_COORDS, { icon: originIcon, interactive: false }).addTo(group);
    }

    trips.forEach((t) => {
      const isActive =
        selectedTripKey && selectedTripKey !== 'all'
          ? t.key === selectedTripKey
          : selectedTripKey === 'all'
            ? false
            : t.key === trips[0]?.key;

      if (showRoutes) {
        L.polyline([JAKARTA_COORDS, [t.lat, t.lng]], {
          color: isActive ? '#981652' : '#B8336A',
          weight: isActive ? 2.4 : 1.5,
          dashArray: '5 5',
          opacity: isActive ? 0.9 : 0.45,
        }).addTo(group);
      }

      const bg = isActive ? '#981652' : t.open ? '#FFFFFF' : '#F9E3E7';
      const fg = isActive ? '#FFFFFF' : '#981652';
      const border = isActive ? '#F5DFBB' : '#981652';
      const labelBg = isActive ? '#981652' : 'rgba(255,255,255,0.95)';
      const labelFg = isActive ? '#FFFFFF' : '#24181C';
      const safeCity = escapeHtml(t.city || '');
      const safeDest = escapeHtml(t.dest || '');
      const safeSpot = escapeHtml(t.spot || '');

      const icon = L.divIcon({
        className: 'atelier-trip-pin',
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);cursor:pointer">
          <div style="width:${isActive ? 28 : 24}px;height:${isActive ? 28 : 24}px;border-radius:9999px;background:${bg};color:${fg};border:2px solid ${border};display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;box-shadow:0 2px 8px rgba(90,17,52,0.3)">★</div>
          <span style="margin-top:2px;padding:1px 6px;border-radius:4px;background:${labelBg};color:${labelFg};border:1px solid #DDBFC6;font-size:10px;font-weight:600;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,0.16)">${safeCity}</span>
        </div>`,
        iconSize: [0, 0],
      });

      const marker = L.marker([t.lat, t.lng], { icon });
      marker.on('click', () => {
        if (onSelectRef.current) onSelectRef.current(t.key);
      });
      marker.bindTooltip(`${safeDest} • ${safeSpot}`, { direction: 'top', offset: [0, -14] });
      marker.addTo(group);
    });

    tripPosts.forEach((post) => {
      if (!Number.isFinite(post.lat) || !Number.isFinite(post.lng)) return;
      const isActive = selectedTripPostId === post.id;
      const safePhoto = sanitizeMarkerPhotoUrl(post.photoUrl);
      const safeLoc = escapeHtml((post.locationName || 'Lokasi Trip').slice(0, 24));
      const safeAuthor = escapeHtml((post.authorName || 'Tamu').slice(0, 24));
      const size = isActive ? 44 : 36;
      const borderColor = isActive ? '#F5DFBB' : '#981652';
      const ringShadow = isActive
        ? '0 0 0 3px #981652, 0 6px 14px rgba(0,0,0,0.35)'
        : '0 3px 8px rgba(0,0,0,0.28)';

      const imgHtml = safePhoto
        ? `<img src="${escapeHtml(safePhoto)}" alt="${safeLoc}" draggable="false" style="width:100%;height:100%;object-fit:cover;display:block;pointer-events:none;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-user-drag:none" />`
        : `<span style="font-size:14px;font-weight:700;color:#981652">📷</span>`;

      const postIcon = L.divIcon({
        className: 'atelier-trip-post-pin',
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-86%);cursor:pointer">
          <div style="width:${size}px;height:${size}px;border-radius:12px;overflow:hidden;border:2.5px solid ${borderColor};background:#FFF8F6;display:flex;align-items:center;justify-content:center;box-shadow:${ringShadow}">${imgHtml}</div>
          <span style="margin-top:2px;padding:1px 6px;border-radius:4px;background:${isActive ? '#981652' : 'rgba(255,255,255,0.96)'};color:${isActive ? '#FFFFFF' : '#24181C'};border:1px solid #DDBFC6;font-size:9px;font-weight:600;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,0.18)">${safeLoc}</span>
        </div>`,
        iconSize: [0, 0],
      });

      const postMarker = L.marker([post.lat, post.lng], {
        icon: postIcon,
        zIndexOffset: isActive ? 900 : 400,
      });
      postMarker.on('click', (evt) => {
        L.DomEvent.stopPropagation(evt);
        if (onSelectPostRef.current) onSelectPostRef.current(post.id);
      });
      postMarker.bindTooltip(`@${safeAuthor} · ${safeLoc}`, {
        direction: 'top',
        offset: [0, -34],
      });
      postMarker.addTo(group);
    });

    if (pickPinCoords) {
      const safePinLabel = escapeHtml(pickPinLabel);
      const pickIcon = L.divIcon({
        className: 'atelier-new-pin',
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%)">
          <div style="width:28px;height:28px;border-radius:9999px;background:#F5DFBB;color:#981652;border:2.5px solid #981652;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700;box-shadow:0 2px 10px rgba(0,0,0,0.32)">+</div>
          <span style="margin-top:2px;padding:1px 6px;border-radius:4px;background:#5A1134;color:#FFFFFF;font-size:9px;font-weight:600;white-space:nowrap">${safePinLabel}</span>
        </div>`,
        iconSize: [0, 0],
      });
      L.marker([pickPinCoords.lat, pickPinCoords.lng], {
        icon: pickIcon,
        zIndexOffset: 1000,
      }).addTo(group);
    }
  }, [trips, selectedTripKey, tripPosts, selectedTripPostId, showRoutes, pickPinCoords, pickPinLabel]);

  // Smooth pan/fit when selected trip post, GPS pin, or trips change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (selectedTripPostId) {
      const chosenPost = tripPosts.find((p) => p.id === selectedTripPostId);
      if (chosenPost) {
        map.flyTo([chosenPost.lat, chosenPost.lng], Math.max(map.getZoom(), 14), {
          duration: 0.55,
        });
        return;
      }
    }

    if (pickPinCoords) {
      map.flyTo([pickPinCoords.lat, pickPinCoords.lng], Math.max(map.getZoom(), 15), {
        duration: 0.5,
      });
      return;
    }

    if (trips.length === 0 && tripPosts.length === 0) {
      map.setView(JAKARTA_COORDS, 11);
      return;
    }

    if (selectedTripKey && selectedTripKey !== 'all') {
      const target = trips.find((t) => t.key === selectedTripKey);
      if (target) {
        map.flyTo([target.lat, target.lng], Math.max(mapSettings.defaultZoom || 3, 4), {
          duration: 0.6,
        });
        return;
      }
    }

    const pts: [number, number][] = [
      ...trips.map((t): [number, number] => [t.lat, t.lng]),
      ...tripPosts
        .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
        .map((p): [number, number] => [p.lat, p.lng]),
    ];
    if (showRoutes) pts.push(JAKARTA_COORDS);
    if (pts.length === 1) {
      map.flyTo(pts[0], 13, { duration: 0.5 });
    } else if (pts.length > 1) {
      const bounds = L.latLngBounds(pts);
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: tripPosts.length > 0 && trips.length === 0 ? 14 : 6 });
    }
  }, [
    selectedTripPostId,
    selectedTripKey,
    trips.length,
    tripPosts.length,
    showRoutes,
    pickPinCoords?.lat,
    pickPinCoords?.lng,
  ]);

  const currentLayerId = overrideLayer || mapSettings.provider;

  return (
    <div
      className={`relative isolate w-full ${heightClass} rounded-xl overflow-hidden border border-light-outline-variant/60 bg-light-surface-container-lowest ${
        onPickLocation ? 'cursor-crosshair' : ''
      }`}
    >
      <div ref={containerRef} className="w-full h-full atelier-leaflet-map" />

      {!hideLayerSwitcher && mapSettings.allowLayerSwitch && (
        <div
          aria-label="Pilih Gaya Peta Open-Source"
          className="absolute top-2 right-2 z-20 flex flex-wrap justify-end items-center gap-1 max-w-[72%] rounded-full bg-light-surface/92 backdrop-blur-md border border-light-outline-variant/80 p-0.5 shadow-sm"
        >
          {QUICK_LAYER_PRESETS.map((layer) => {
            const isAct = currentLayerId === layer.id;
            return (
              <button
                key={layer.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOverrideLayer(layer.id);
                }}
                className={`px-2 py-0.5 rounded-full font-body text-[10px] font-semibold whitespace-nowrap transition-colors ${
                  isAct
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant hover:text-light-primary'
                }`}
              >
                {layer.short}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
