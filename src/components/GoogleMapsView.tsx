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
import { JastipTrip } from '../types/atelier';
import { OpenSourceMap } from './OpenSourceMap';

interface GoogleMapsViewProps {
  trips: JastipTrip[];
  selectedTripKey?: string;
  onSelectTrip?: (tripKey: string) => void;
  showRoutes?: boolean;
  pickPinCoords?: { lat: number; lng: number } | null;
  onPickLocation?: (lat: number, lng: number) => void;
  heightClass?: string;
}

const JAKARTA_COORDS = { lat: -6.2088, lng: 106.8456 };
const MAPS_ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

function TripMapOverlays({
  trips,
  selectedTripKey,
  showRoutes,
}: {
  trips: JastipTrip[];
  selectedTripKey?: string;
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
    if (!map || trips.length === 0) return;

    if (selectedTripKey && selectedTripKey !== 'all') {
      const target = trips.find((t) => t.key === selectedTripKey);
      if (target) {
        map.panTo({ lat: target.lat, lng: target.lng });
        map.setZoom(5);
      }
      return;
    }

    if (!coreLib) return;
    const bounds = new coreLib.LatLngBounds();
    if (showRoutes) {
      bounds.extend(JAKARTA_COORDS);
    }
    trips.forEach((t) => bounds.extend({ lat: t.lat, lng: t.lng }));
    map.fitBounds(bounds, 44);
  }, [map, coreLib, trips, selectedTripKey, showRoutes]);

  return null;
}

export function GoogleMapsView({
  trips,
  selectedTripKey,
  onSelectTrip,
  showRoutes = false,
  pickPinCoords = null,
  onPickLocation,
  heightClass = 'h-56 md:h-72 lg:h-80',
}: GoogleMapsViewProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || '';
  const [infoTripKey, setInfoTripKey] = useState<string | null>(null);

  const selectedTrip = useMemo(
    () => trips.find((t) => t.key === infoTripKey) || null,
    [trips, infoTripKey]
  );

  if (!apiKey) {
    return (
      <OpenSourceMap
        trips={trips}
        selectedTripKey={selectedTripKey}
        onSelectTrip={onSelectTrip}
        showRoutes={showRoutes}
        pickPinCoords={pickPinCoords}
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
              onPickLocation(Number(latLng.lat.toFixed(4)), Number(latLng.lng.toFixed(4)));
            }
          }}
        >
          <TripMapOverlays
            trips={trips}
            selectedTripKey={selectedTripKey}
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

          {pickPinCoords && (
            <AdvancedMarker position={pickPinCoords} title="Lokasi Pin Trip Baru">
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
        </GoogleMap>
      </APIProvider>
    </div>
  );
}
