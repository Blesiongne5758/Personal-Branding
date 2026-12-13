import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatRp } from '../data/initialData';
import { JastipTrip, PublicTripPost } from '../types/atelier';
import { OpenSourceMap } from './OpenSourceMap';

interface GoogleMapsViewProps {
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
}

const JAKARTA_COORDS = { lat: -6.2088, lng: 106.8456 };
const MAPS_ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

function TripMapOverlays({
  trips,
  tripPosts,
  selectedTripKey,
  selectedTripPostId,
  pickPinCoords,
  showRoutes,
}: {
  trips: JastipTrip[];
  tripPosts: PublicTripPost[];
  selectedTripKey?: string;
  selectedTripPostId?: string | null;
  pickPinCoords?: { lat: number; lng: number } | null;
  showRoutes: boolean;
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const coreLib = useMapsLibrary('core');
  const polylinesRef = useRef<Array<{ setMap: (m: unknown) => void }>>([]);

  useEffect(() => {
    polylinesRef.current.forEach((line) => line.setMap(null));
    polylinesRef.current = [];

    if (!map || !mapsLib || !showRoutes) return;

    const circlePath =
      (
        window as unknown as {
          google?: { maps?: { SymbolPath?: { CIRCLE: number } } };
        }
      ).google?.maps?.SymbolPath?.CIRCLE ?? 0;

    const lines = trips.map((trip) => {
      const isSelected =
        selectedTripKey && selectedTripKey !== 'all'
          ? trip.key === selectedTripKey
          : trip.key === trips[0]?.key;

      const line = new mapsLib.Polyline({
        path: [JAKARTA_COORDS, { lat: trip.lat, lng: trip.lng }],
        geodesic: true,
        strokeOpacity: 0,
        icons: [
          {
            icon: {
              path: circlePath,
              fillOpacity: isSelected ? 0.95 : 0.55,
              fillColor: isSelected ? '#981652' : '#B8336A',
              strokeOpacity: 0,
              scale: isSelected ? 3 : 2,
            },
            offset: '0',
            repeat: '12px',
          },
        ],
      });
      line.setMap(map);
      return line;
    });

    polylinesRef.current = lines;

    return () => {
      lines.forEach((line) => line.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, mapsLib, trips, selectedTripKey, showRoutes]);

  useEffect(() => {
    if (!map) return;

    if (selectedTripPostId) {
      const targetPost = tripPosts.find((p) => p.id === selectedTripPostId);
      if (targetPost) {
        map.panTo({ lat: targetPost.lat, lng: targetPost.lng });
        map.setZoom(14);
        return;
      }
    }

    if (pickPinCoords) {
      map.panTo(pickPinCoords);
      map.setZoom(15);
      return;
    }

    if (trips.length === 0 && tripPosts.length === 0) return;

    if (selectedTripKey && selectedTripKey !== 'all') {
      const target = trips.find((t) => t.key === selectedTripKey);
      if (target) {
        map.panTo({ lat: target.lat, lng: target.lng });
        map.setZoom(5);
        return;
      }
    }

    if (!coreLib) return;
    const bounds = new coreLib.LatLngBounds();
    if (showRoutes) {
      bounds.extend(JAKARTA_COORDS);
    }
    trips.forEach((t) => bounds.extend({ lat: t.lat, lng: t.lng }));
    tripPosts.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
    map.fitBounds(bounds, 44);
  }, [
    map,
    coreLib,
    trips,
    tripPosts,
    selectedTripKey,
    selectedTripPostId,
    pickPinCoords?.lat,
    pickPinCoords?.lng,
    showRoutes,
  ]);

  return null;
}

export function GoogleMapsView({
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
  heightClass = 'h-56 md:h-72 lg:h-80',
}: GoogleMapsViewProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || '';
  const [infoTripKey, setInfoTripKey] = useState<string | null>(null);
  const [infoPostId, setInfoPostId] = useState<string | null>(null);

  const selectedTrip = useMemo(
    () => trips.find((t) => t.key === infoTripKey) || null,
    [trips, infoTripKey]
  );

  const selectedPost = useMemo(
    () => tripPosts.find((p) => p.id === (selectedTripPostId || infoPostId)) || null,
    [tripPosts, selectedTripPostId, infoPostId]
  );

  if (!apiKey) {
    return (
      <OpenSourceMap
        trips={trips}
        selectedTripKey={selectedTripKey}
        onSelectTrip={onSelectTrip}
        tripPosts={tripPosts}
        selectedTripPostId={selectedTripPostId}
        onSelectTripPost={onSelectTripPost}
        showRoutes={showRoutes}
        pickPinCoords={pickPinCoords}
        pickPinLabel={pickPinLabel}
        onPickLocation={onPickLocation}
        heightClass={heightClass}
      />
    );
  }

  return (
    <div
      className={`relative w-full ${heightClass} rounded-lg overflow-hidden border border-light-outline-variant/60 bg-light-surface-container-lowest`}
    >
      <APIProvider apiKey={apiKey} language="id" region="ID">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={MAPS_ATTRIBUTION_IDS}
          defaultCenter={JAKARTA_COORDS}
          defaultZoom={3}
          gestureHandling="cooperative"
          disableDefaultUI={false}
          streetViewControl={false}
          mapTypeControl={false}
          style={{ width: '100%', height: '100%' }}
          onClick={(evt) => {
            const latLng = evt.detail?.latLng;
            if (onPickLocation && latLng) {
              onPickLocation(Number(latLng.lat.toFixed(6)), Number(latLng.lng.toFixed(6)));
            }
          }}
        >
          <TripMapOverlays
            trips={trips}
            tripPosts={tripPosts}
            selectedTripKey={selectedTripKey}
            selectedTripPostId={selectedTripPostId}
            pickPinCoords={pickPinCoords}
            showRoutes={showRoutes}
          />

          {showRoutes && (
            <AdvancedMarker position={JAKARTA_COORDS} title="Jakarta — Titik Keberangkatan Atelier">
              <Pin
                background="#F5DFBB"
                borderColor="#981652"
                glyphColor="#5A1134"
                glyphText="JKT"
              />
            </AdvancedMarker>
          )}

          {trips.map((trip) => {
            const isSelected =
              selectedTripKey && selectedTripKey !== 'all'
                ? trip.key === selectedTripKey
                : false;

            return (
              <AdvancedMarker
                key={trip.id}
                position={{ lat: trip.lat, lng: trip.lng }}
                title={`${trip.dest} — ${trip.spot}`}
                onClick={() => {
                  setInfoPostId(null);
                  setInfoTripKey(trip.key);
                  onSelectTrip?.(trip.key);
                }}
              >
                <div className="flex flex-col items-center cursor-pointer">
                  <Pin
                    background={isSelected ? '#981652' : trip.open ? '#B8336A' : '#5A1134'}
                    borderColor="#F5DFBB"
                    glyphColor="#FFFFFF"
                    scale={isSelected ? 1.15 : 0.95}
                  />
                  <span
                    className={`mt-0.5 px-1.5 py-0.5 rounded font-body text-[10px] font-semibold shadow-sm whitespace-nowrap ${
                      isSelected
                        ? 'bg-light-primary text-light-on-primary'
                        : 'bg-light-surface text-light-on-surface border border-light-outline-variant'
                    }`}
                  >
                    {trip.city}
                  </span>
                </div>
              </AdvancedMarker>
            );
          })}

          {tripPosts.map((post) => {
            const isActive = selectedTripPostId === post.id;
            return (
              <AdvancedMarker
                key={post.id}
                position={{ lat: post.lat, lng: post.lng }}
                title={`@${post.authorName} · ${post.locationName}`}
                onClick={() => {
                  setInfoTripKey(null);
                  setInfoPostId(post.id);
                  onSelectTripPost?.(post.id);
                }}
              >
                <div className="flex flex-col items-center cursor-pointer">
                  <div
                    className={`w-10 h-10 rounded-xl overflow-hidden border-2 bg-light-surface shadow-md ${
                      isActive ? 'border-champagne-cream ring-2 ring-light-primary scale-110' : 'border-light-primary'
                    }`}
                  >
                    <img
                      src={post.photoUrl}
                      alt={post.locationName}
                      draggable={false}
                      className="w-full h-full object-cover pointer-events-none select-none"
                    />
                  </div>
                  <span
                    className={`mt-0.5 px-1.5 py-0.5 rounded font-body text-[10px] font-semibold shadow-sm whitespace-nowrap ${
                      isActive
                        ? 'bg-light-primary text-light-on-primary'
                        : 'bg-light-surface text-light-on-surface border border-light-outline-variant'
                    }`}
                  >
                    {post.locationName}
                  </span>
                </div>
              </AdvancedMarker>
            );
          })}

          {pickPinCoords && (
            <AdvancedMarker position={pickPinCoords} title={pickPinLabel}>
              <Pin
                background="#F5DFBB"
                borderColor="#981652"
                glyphColor="#981652"
                glyphText="+"
                scale={1.1}
              />
            </AdvancedMarker>
          )}

          {selectedTrip && (
            <InfoWindow
              position={{ lat: selectedTrip.lat, lng: selectedTrip.lng }}
              onCloseClick={() => setInfoTripKey(null)}
            >
              <div className="p-1 max-w-[200px] text-light-on-surface">
                <p className="font-headline text-sm font-semibold text-light-primary">
                  {selectedTrip.dest}
                </p>
                <p className="font-body text-xs text-light-on-surface-variant mt-0.5">
                  {selectedTrip.spot}
                </p>
                <p className="font-body text-[11px] mt-1">
                  {selectedTrip.dates} · Fee {formatRp(selectedTrip.fee)}
                </p>
              </div>
            </InfoWindow>
          )}

          {selectedPost && (
            <InfoWindow
              position={{ lat: selectedPost.lat, lng: selectedPost.lng }}
              onCloseClick={() => setInfoPostId(null)}
            >
              <div className="p-1 max-w-[210px] text-light-on-surface">
                <img
                  src={selectedPost.photoUrl}
                  alt={selectedPost.locationName}
                  draggable={false}
                  className="w-full h-24 object-cover rounded mb-1.5 pointer-events-none select-none"
                />
                <p className="font-headline text-xs font-semibold text-light-primary">
                  {selectedPost.locationName}
                </p>
                <p className="font-body text-[11px] text-light-on-surface-variant">
                  oleh @{selectedPost.authorName}
                </p>
                {selectedPost.caption && (
                  <p className="font-body text-[11px] mt-1 line-clamp-2">{selectedPost.caption}</p>
                )}
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </APIProvider>
    </div>
  );
}
