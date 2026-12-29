import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFBadge, VFCard, VFCardContent, VFCardHeader, VFCardTitle, cn } from '@vidyafloww/ui';
import { Bus, CheckCircle2, ExternalLink, MapPin, Navigation, ShieldAlert } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

const FAMILY_LIVE_URL = '/api/v1/operations/transport/family/live-tracking/';

type LocationSource = 'MANUAL' | 'BROWSER_GPS' | 'DEVICE';
type PickupEventType = 'ARRIVING' | 'BOARDED' | 'PICKED_UP' | 'DROPPED_OFF';

interface RawStop {
  name?: string;
  label?: string;
  stop_name?: string;
  time?: string;
  pickup_time?: string;
  drop_time?: string;
  lat?: number | string;
  lng?: number | string;
}

interface NormalizedStop {
  name: string;
  time?: string;
  lat?: number;
  lng?: number;
}

export interface FamilyLiveTrip {
  student_id: string;
  student_name: string;
  admission_number: string;
  stop: string;
  route_id: string;
  route_code: string;
  route_name: string;
  route_details?: {
    stops?: Array<string | RawStop>;
    morning_departure?: string;
    evening_departure?: string;
  };
  trip_id: string;
  direction: 'PICKUP' | 'DROPOFF';
  vehicle_number: string;
  driver_name: string;
  started_at: string;
  live_tracking_enabled: boolean;
  latest_location: {
    id: string;
    latitude: string;
    longitude: string;
    source: LocationSource;
    created_at: string;
  } | null;
  pickup_events: {
    id: string;
    event_type: PickupEventType;
    stop: string;
    created_at: string;
  }[];
}

interface FamilyLiveResponse {
  results: FamilyLiveTrip[];
  is_simulated_alerts?: boolean;
}

function normalizeStops(trip: FamilyLiveTrip, schoolLabel: string): NormalizedStop[] {
  const raw = Array.isArray(trip.route_details?.stops) ? trip.route_details!.stops! : [];
  const list: NormalizedStop[] = [];
  for (const s of raw) {
    if (typeof s === 'string') {
      const name = s.trim();
      if (name) list.push({ name });
    } else if (s && typeof s === 'object') {
      const name = (s.name || s.label || s.stop_name || '').trim();
      if (!name) continue;
      const latNum = s.lat !== undefined ? Number(s.lat) : NaN;
      const lngNum = s.lng !== undefined ? Number(s.lng) : NaN;
      list.push({
        name,
        time: (trip.direction === 'PICKUP' ? s.pickup_time : s.drop_time) || s.time || undefined,
        lat: Number.isFinite(latNum) ? latNum : undefined,
        lng: Number.isFinite(lngNum) ? lngNum : undefined,
      });
    }
  }
  // Ensure the student's assigned stop always appears cleanly even if route_details lacks stops.
  const hasStudentStop = list.some((s) => s.name.toLowerCase() === (trip.stop || '').trim().toLowerCase());
  if (trip.stop && !hasStudentStop) {
    list.push({ name: trip.stop });
  }
  if (trip.direction === 'DROPOFF') {
    list.unshift({ name: schoolLabel, time: trip.route_details?.evening_departure || undefined });
  } else {
    if (list.length > 0 && !list[0].time && trip.route_details?.morning_departure) {
      list[0].time = trip.route_details.morning_departure;
    }
    list.push({ name: schoolLabel });
  }
  return list;
}

function findCurrentStopIndex(trip: FamilyLiveTrip, stops: NormalizedStop[]): number {
  if (stops.length === 0) return -1;
  // 1. Prefer the latest pickup/drop-off event stop if matched.
  for (const ev of trip.pickup_events) {
    const evStop = (ev.stop || '').trim().toLowerCase();
    if (!evStop) continue;
    const idx = stops.findIndex((s) => s.name.toLowerCase() === evStop);
    if (idx >= 0) return idx;
  }
  // 2. Fall back to nearest stop using latest GPS coordinates when stops carry lat/lng.
  if (trip.latest_location) {
    const curLat = Number(trip.latest_location.latitude);
    const curLng = Number(trip.latest_location.longitude);
    if (Number.isFinite(curLat) && Number.isFinite(curLng)) {
      let bestIdx = -1;
      let bestDist = Infinity;
      stops.forEach((s, idx) => {
        if (s.lat !== undefined && s.lng !== undefined) {
          const d = (s.lat - curLat) ** 2 + (s.lng - curLng) ** 2;
          if (d < bestDist) {
            bestDist = d;
            bestIdx = idx;
          }
        }
      });
      if (bestIdx >= 0) return bestIdx;
    }
  }
  // 3. Default to first stop when trip just started.
  return 0;
}

export function TransportFamilyLivePanel({ scope }: { scope?: string }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hindi: string) => (hi ? hindi : en);

  const liveQuery = useQuery({
    queryKey: ['transport-family-live', scope ?? 'active'],
    refetchInterval: 20000,
    queryFn: async ({ signal }) =>
      (await apiClient.get<FamilyLiveResponse>(FAMILY_LIVE_URL, { signal })).data,
  });

  const dateTime = new Intl.DateTimeFormat(hi ? 'hi-IN' : 'en-IN', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
  const formatTime = (iso: string) => dateTime.format(new Date(iso));

  const sourceLabel = (source: LocationSource) => {
    if (source === 'BROWSER_GPS') return tr('Browser GPS', 'ब्राउज़र GPS');
    if (source === 'DEVICE') return tr('GPS Device', 'GPS डिवाइस');
    return tr('Manual', 'मैनुअल');
  };

  const eventLabel = (type: PickupEventType) => {
    switch (type) {
      case 'ARRIVING': return tr('Arriving', 'पहुँच रही है');
      case 'BOARDED': return tr('Boarded', 'सवार हुए');
      case 'PICKED_UP': return tr('Picked up', 'पिकअप हुआ');
      case 'DROPPED_OFF': return tr('Dropped off', 'ड्रॉप-ऑफ हुआ');
    }
  };

  const trips = liveQuery.data?.results ?? [];
  const schoolLabel = tr('School Campus', 'स्कूल कैंपस');

  return (
    <VFCard className="rounded-[4px] flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 flex flex-col">
      <VFCardHeader className="flex flex-row items-center justify-between gap-2 px-3 py-2 border-b border-border bg-slate-100/90 shrink-0">
        <VFCardTitle className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-800">
          <Bus className="h-4 w-4 text-primary" />
          <span>{tr('Live Transport Tracking (Map + Stop Progress)', 'लाइव बस ट्रैकिंग (मैप + स्टॉप प्रगति)')}</span>
        </VFCardTitle>
        <VFBadge variant={trips.length > 0 ? 'success' : 'outline'} className="rounded-[3px] text-[10px]">
          {trips.length > 0 ? tr(`${trips.length} Live Trip`, `${trips.length} लाइव`) : tr('Auto-refreshes every 20s', 'हर 20 सेकंड में अपडेट')}
        </VFBadge>
      </VFCardHeader>
      <VFCardContent className="p-3 space-y-2.5 flex-1 min-h-0 flex flex-col overflow-y-auto">
        {liveQuery.isPending ? (
          <p className="text-xs text-muted-foreground">
            {tr('Checking active trips…', 'सक्रिय यात्राएँ जाँची जा रही हैं…')}
          </p>
        ) : liveQuery.isError ? (
          <div className="flex items-center gap-2 rounded-[4px] border border-border bg-slate-50 p-3 text-xs text-muted-foreground">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>
              {tr(
                'Live transport tracking is currently unavailable for this school or account.',
                'इस स्कूल या खाते के लिए लाइव परिवहन ट्रैकिंग अभी उपलब्ध नहीं है।',
              )}
            </span>
          </div>
        ) : trips.length === 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 flex-1 min-h-[380px]">
            <div className="lg:col-span-7 rounded-[4px] border border-dashed border-border bg-slate-50/70 p-6 flex flex-col items-center justify-center text-center h-full gap-2">
              <MapPin className="h-7 w-7 text-muted-foreground/70" />
              <p className="text-xs font-bold text-foreground">
                {tr('Map Waiting for Active Bus Trip', 'सक्रिय बस यात्रा की प्रतीक्षा')}
              </p>
              <p className="text-[11px] text-muted-foreground max-w-sm">
                {tr(
                  'Live bus location on the map appears once the school starts your route trip and enables live tracking.',
                  'जैसे ही स्कूल बस यात्रा शुरू कर लाइव ट्रैकिंग चालू करेगा, मैप पर लोकेशन यहाँ दिखेगी।',
                )}
              </p>
            </div>
            <div className="lg:col-span-5 rounded-[4px] border border-dashed border-border bg-slate-50/70 p-3 flex flex-col justify-center gap-2 h-full">
              <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Navigation className="h-3.5 w-3.5 text-primary" />
                {tr('Step-by-Step Stop Progress', 'स्टॉप-दर-स्टॉप प्रगति बार')}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {tr(
                  'When the trip goes live, every stop along the route will show as Passed, Current Location, or Upcoming — with your stop highlighted.',
                  'यात्रा शुरू होने पर सभी स्टॉप क्रम से यहाँ दिखेंगे — बीत चुके, वर्तमान स्थान और आगामी स्टॉप।',
                )}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5 flex-1 min-h-0 flex flex-col">
            {trips.map((trip) => {
              const stops = normalizeStops(trip, schoolLabel);
              const currentIdx = findCurrentStopIndex(trip, stops);
              const lat = trip.latest_location ? Number(trip.latest_location.latitude) : null;
              const lng = trip.latest_location ? Number(trip.latest_location.longitude) : null;
              const hasCoords = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng);
              const osmUrl = hasCoords
                ? `https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.012}%2C${lat - 0.008}%2C${lng + 0.012}%2C${lat + 0.008}&layer=mapnik&marker=${lat}%2C${lng}`
                : null;
              const mapsLink = hasCoords ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}` : null;
              const progressPct = stops.length > 1 ? Math.round((Math.max(0, currentIdx) / (stops.length - 1)) * 100) : 0;

              return (
                <div
                  key={`${trip.trip_id}-${trip.student_id}`}
                  className="rounded-[4px] border border-border bg-white overflow-hidden flex-1 min-h-[420px] flex flex-col"
                >
                  {/* Trip Header */}
                  <div className="px-3 py-2 border-b border-border bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-foreground">
                        {trip.route_code} · {trip.route_name} ·{' '}
                        <span className="font-mono text-primary">{trip.vehicle_number}</span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {trip.student_name} · {tr('Stop', 'स्टॉप')}: <strong className="text-foreground">{trip.stop}</strong>
                        {trip.driver_name ? ` · ${tr('Driver', 'ड्राइवर')}: ${trip.driver_name}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <VFBadge variant="success" className="rounded-[3px] text-[10px]">
                        {tr('LIVE', 'लाइव')}
                      </VFBadge>
                      <VFBadge variant="secondary" className="rounded-[3px] text-[10px]">
                        {trip.direction === 'PICKUP' ? tr('Pickup', 'पिकअप') : tr('Drop-off', 'ड्रॉप-ऑफ')}
                      </VFBadge>
                    </div>
                  </div>

                  {/* 2-Part Body: Map (Left) + Step-by-Step Stop Progress Bar (Right) */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 divide-y lg:divide-y-0 lg:divide-x divide-border flex-1 min-h-0">
                    {/* Part 1: Live Map */}
                    <div className="lg:col-span-7 p-3 space-y-2.5 flex flex-col min-h-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-primary" />
                          {tr('Live Map Location', 'मैप पर लाइव स्थान')}
                        </span>
                        {mapsLink && (
                          <a
                            href={mapsLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                          >
                            {tr('Open Full Map', 'बड़ा मैप खोलें')}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>

                      {osmUrl ? (
                        <div className="rounded-[4px] border border-border overflow-hidden bg-slate-100 flex-1 min-h-[340px]">
                          <iframe
                            title={`Live map for ${trip.route_code}`}
                            src={osmUrl}
                            className="w-full h-full border-0"
                            loading="lazy"
                          />
                        </div>
                      ) : (
                        <div className="rounded-[4px] border border-dashed border-border bg-slate-50 flex-1 min-h-[340px] flex flex-col items-center justify-center p-3 text-center gap-1.5">
                          <MapPin className="h-6 w-6 text-muted-foreground" />
                          <span className="text-xs font-medium text-muted-foreground">
                            {tr('Waiting for the first GPS location ping…', 'पहले GPS लोकेशन सिग्नल की प्रतीक्षा…')}
                          </span>
                        </div>
                      )}

                      {trip.latest_location && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-50 border border-border rounded-[4px] px-2.5 py-1.5">
                          <span className="font-mono text-foreground">
                            {trip.latest_location.latitude}, {trip.latest_location.longitude}
                          </span>
                          <div className="flex items-center gap-2">
                            <VFBadge variant={trip.latest_location.source === 'BROWSER_GPS' ? 'info' : 'secondary'} className="text-[10px]">
                              {sourceLabel(trip.latest_location.source)}
                            </VFBadge>
                            <time dateTime={trip.latest_location.created_at} className="text-muted-foreground font-mono">
                              {formatTime(trip.latest_location.created_at)}
                            </time>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Part 2: Step-by-Step Stop Progress Bar */}
                    <div className="lg:col-span-5 p-3 space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <Navigation className="h-3.5 w-3.5 text-primary" />
                            {tr('Route Stop Progress', 'रूट स्टॉप प्रगति')}
                          </span>
                          <span className="font-mono font-bold text-foreground">{progressPct}%</span>
                        </div>
                        <div className="h-2 w-full rounded-[3px] bg-slate-100 border border-border overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all duration-500"
                            style={{ width: `${Math.max(progressPct, 6)}%` }}
                          />
                        </div>
                      </div>

                      <ol className="relative space-y-0">
                        {stops.map((stop, idx) => {
                          const isPassed = idx < currentIdx;
                          const isCurrent = idx === currentIdx;
                          const isStudentStop = stop.name.toLowerCase() === (trip.stop || '').trim().toLowerCase();
                          const isLast = idx === stops.length - 1;
                          return (
                            <li key={`${stop.name}-${idx}`} className="relative flex gap-3 pb-3.5 last:pb-0">
                              {!isLast && (
                                <span
                                  aria-hidden="true"
                                  className={cn(
                                    'absolute left-[11px] top-6 bottom-0 w-0.5',
                                    isPassed ? 'bg-emerald-500' : 'bg-border',
                                  )}
                                />
                              )}
                              <div
                                className={cn(
                                  'h-6 w-6 rounded-full border-2 flex items-center justify-center shrink-0 z-10',
                                  isPassed
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : isCurrent
                                      ? 'bg-primary border-orange-800 text-white ring-2 ring-orange-200'
                                      : 'bg-white border-slate-300 text-slate-400',
                                )}
                              >
                                {isPassed ? (
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                ) : isCurrent ? (
                                  <Bus className="h-3 w-3" />
                                ) : (
                                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1 pt-0.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span
                                    className={cn(
                                      'text-xs font-bold truncate',
                                      isCurrent
                                        ? 'text-primary'
                                        : isPassed
                                          ? 'text-emerald-900'
                                          : 'text-slate-700',
                                    )}
                                  >
                                    {stop.name}
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {isStudentStop && (
                                      <VFBadge variant="warning" className="text-[9.5px] px-1.5 py-0">
                                        {tr('Your Stop', 'आपका स्टॉप')}
                                      </VFBadge>
                                    )}
                                    {isCurrent && (
                                      <VFBadge variant="default" className="text-[9.5px] px-1.5 py-0">
                                        {tr('Bus Here', 'बस यहाँ')}
                                      </VFBadge>
                                    )}
                                    {stop.time && (
                                      <span className="text-[10.5px] font-mono text-muted-foreground">{stop.time}</span>
                                    )}
                                  </div>
                                </div>
                                <p className="text-[10.5px] text-muted-foreground">
                                  {isPassed
                                    ? tr('Passed', 'निकल चुकी')
                                    : isCurrent
                                      ? tr('Current active stop', 'वर्तमान सक्रिय स्टॉप')
                                      : tr('Upcoming', 'आने वाला स्टॉप')}
                                </p>
                              </div>
                            </li>
                          );
                        })}
                      </ol>

                      {trip.pickup_events.length > 0 && (
                        <div className="pt-2 border-t border-border space-y-1.5">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            {tr('Recent Alerts', 'हाल के अलर्ट')}
                          </p>
                          <div className="space-y-1">
                            {trip.pickup_events.slice(0, 3).map((ev) => (
                              <div key={ev.id} className="flex items-center justify-between gap-2 text-[11px] bg-muted/30 rounded-[3px] px-2 py-1">
                                <span className="font-medium text-foreground">
                                  {eventLabel(ev.event_type)}{ev.stop ? ` · ${ev.stop}` : ''}
                                </span>
                                <time dateTime={ev.created_at} className="text-muted-foreground font-mono text-[10px]">
                                  {formatTime(ev.created_at)}
                                </time>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </VFCardContent>
    </VFCard>
  );
}
