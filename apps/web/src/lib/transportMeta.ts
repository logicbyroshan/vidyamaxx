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
  replacementVehicle?: string;
  replacementDriver?: string;
  replacementPhone?: string;
  delayReason?: string;
  delayEtaMinutes?: number | null;
  incidentReportedAt?: string;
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
  route_details?: Partial<TransportRouteMeta>;
}

export const ROUTE_COLORS = [
  '#ea580c', // orange
  '#2563eb', // blue
  '#059669', // emerald
  '#7c3aed', // violet
  '#dc2626', // rose
  '#0891b2', // cyan
];

// Bhopal, Madhya Pradesh (School Campus near TT Nagar / New Market)
export const DEFAULT_CAMPUS_CENTER = { lat: 23.2367, lng: 77.4008 };

const EVENT_NAME = 'vidyafloww:transport-meta-changed';

function storageKey(schoolId: string): string {
  return `vidyafloww:transport-meta-v2:${schoolId || 'default'}`;
}

const BHOPAL_CORRIDORS: Array<Array<{ name: string; morningTime: string; afternoonTime: string; lat: number; lng: number }>> = [
  [
    { name: 'Rani Kamlapati (Habibganj)', morningTime: '06:50', afternoonTime: '14:50', lat: 23.2215, lng: 77.4398 },
    { name: 'MP Nagar Zone 1 (DB Mall)', morningTime: '07:02', afternoonTime: '14:38', lat: 23.2332, lng: 77.4344 },
    { name: 'Arera Colony E-4', morningTime: '07:12', afternoonTime: '14:28', lat: 23.2141, lng: 77.4307 },
    { name: 'School Campus (TT Nagar)', morningTime: '07:28', afternoonTime: '14:15', lat: 23.2367, lng: 77.4008 },
  ],
  [
    { name: 'Kolar Road (Bima Kunj)', morningTime: '06:48', afternoonTime: '14:55', lat: 23.1731, lng: 77.4196 },
    { name: 'Chuna Bhatti Square', morningTime: '07:00', afternoonTime: '14:42', lat: 23.1972, lng: 77.4092 },
    { name: 'New Market (TT Nagar)', morningTime: '07:16', afternoonTime: '14:26', lat: 23.2337, lng: 77.4017 },
    { name: 'School Campus (TT Nagar)', morningTime: '07:28', afternoonTime: '14:15', lat: 23.2367, lng: 77.4008 },
  ],
  [
    { name: 'Lalghati Circle', morningTime: '06:52', afternoonTime: '14:52', lat: 23.2842, lng: 77.3679 },
    { name: 'VIP Road (Upper Lake)', morningTime: '07:05', afternoonTime: '14:39', lat: 23.2649, lng: 77.3863 },
    { name: 'Polytechnic Square', morningTime: '07:18', afternoonTime: '14:25', lat: 23.2533, lng: 77.3976 },
    { name: 'School Campus (TT Nagar)', morningTime: '07:28', afternoonTime: '14:15', lat: 23.2367, lng: 77.4008 },
  ],
];

export function buildDefaultMetaForRoute(routeId: string, index = 0): TransportRouteMeta {
  const corridor = BHOPAL_CORRIDORS[index % BHOPAL_CORRIDORS.length];
  return {
    morningDeparture: corridor[0].morningTime,
    afternoonDeparture: '14:15',
    status: 'Active',
    notes: '',
    stops: corridor.map((st, sIdx) => ({
      id: `${routeId}-s${sIdx + 1}`,
      name: st.name,
      morningTime: st.morningTime,
      afternoonTime: st.afternoonTime,
      lat: st.lat,
      lng: st.lng,
    })),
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
