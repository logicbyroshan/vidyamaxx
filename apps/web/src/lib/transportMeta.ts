import { useEffect, useState } from 'react';

export type TransportRouteStatus = 'Active' | 'Delayed' | 'Maintenance';

export interface RouteStop {
  id: string;
  name: string;
  morningTime: string; // HH:MM
  afternoonTime: string; // HH:MM
  lat: number;
  lng: number;
}

export interface TransportRouteMeta {
  morningDeparture: string;
  afternoonDeparture: string;
  status: TransportRouteStatus;
  notes: string;
  stops: RouteStop[];
}

export interface TransportRouteRow {
  id: string;
  route_code: string;
  route_name: string;
  vehicle_number: string;
  driver_name: string;
  driver_phone: string;
  capacity: number;
  assigned_students_count: number;
}

export const ROUTE_COLORS = [
  '#ea580c', // orange
  '#2563eb', // blue
  '#059669', // emerald
  '#7c3aed', // violet
  '#dc2626', // rose
  '#0891b2', // cyan
];

export const DEFAULT_CAMPUS_CENTER = { lat: 28.6139, lng: 77.209 };

const EVENT_NAME = 'vidyafloww:transport-meta-changed';

function storageKey(schoolId: string): string {
  return `vidyafloww:transport-meta:${schoolId || 'default'}`;
}

export function buildDefaultMetaForRoute(routeId: string, index = 0): TransportRouteMeta {
  // Deterministic gentle spread around campus so multiple routes never stack on identical pins
  const offsetLat = ((index % 3) - 1) * 0.012;
  const offsetLng = (Math.floor(index / 3) - 0.5) * 0.018;
  const baseLat = DEFAULT_CAMPUS_CENTER.lat + offsetLat;
  const baseLng = DEFAULT_CAMPUS_CENTER.lng + offsetLng;

  return {
    morningDeparture: '06:50',
    afternoonDeparture: '14:15',
    status: 'Active',
    notes: '',
    stops: [
      {
        id: `${routeId}-s1`,
        name: index % 2 === 0 ? 'Sector 12 Main Chowk' : 'City Centre Crossing',
        morningTime: '06:55',
        afternoonTime: '14:48',
        lat: Number((baseLat + 0.018).toFixed(5)),
        lng: Number((baseLng - 0.022).toFixed(5)),
      },
      {
        id: `${routeId}-s2`,
        name: index % 2 === 0 ? 'Green Park Gate' : 'Civil Lines Market',
        morningTime: '07:10',
        afternoonTime: '14:35',
        lat: Number((baseLat + 0.008).toFixed(5)),
        lng: Number((baseLng - 0.009).toFixed(5)),
      },
      {
        id: `${routeId}-s3`,
        name: 'School Campus Gate',
        morningTime: '07:25',
        afternoonTime: '14:15',
        lat: Number(DEFAULT_CAMPUS_CENTER.lat.toFixed(5)),
        lng: Number(DEFAULT_CAMPUS_CENTER.lng.toFixed(5)),
      },
    ],
  };
}

export function loadTransportMetaMap(schoolId: string): Record<string, TransportRouteMeta> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(storageKey(schoolId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, TransportRouteMeta>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveTransportMetaMap(
  schoolId: string,
  map: Record<string, TransportRouteMeta>,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(schoolId), JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { schoolId } }));
}

export function useTransportMetaMap(schoolId: string): [
  Record<string, TransportRouteMeta>,
  (routeId: string, meta: TransportRouteMeta) => void,
  (routeId: string) => void,
] {
  const [map, setMap] = useState<Record<string, TransportRouteMeta>>(() =>
    loadTransportMetaMap(schoolId),
  );

  useEffect(() => {
    setMap(loadTransportMetaMap(schoolId));
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ schoolId: string }>).detail;
      if (!detail || detail.schoolId === schoolId) {
        setMap(loadTransportMetaMap(schoolId));
      }
    };
    window.addEventListener(EVENT_NAME, handler);
    return () => window.removeEventListener(EVENT_NAME, handler);
  }, [schoolId]);

  return [
    map,
    (routeId, meta) => {
      const next = { ...loadTransportMetaMap(schoolId), [routeId]: meta };
      setMap(next);
      saveTransportMetaMap(schoolId, next);
    },
    (routeId) => {
      const next = { ...loadTransportMetaMap(schoolId) };
      delete next[routeId];
      setMap(next);
      saveTransportMetaMap(schoolId, next);
    },
  ];
}

export function getRouteMeta(
  map: Record<string, TransportRouteMeta>,
  routeId: string,
  index = 0,
): TransportRouteMeta {
  return map[routeId] ?? buildDefaultMetaForRoute(routeId, index);
}
