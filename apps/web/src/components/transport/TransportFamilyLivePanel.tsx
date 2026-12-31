import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFBadge, VFCard, cn } from '@vidyafloww/ui';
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

export interface AssignedRouteSummary {
  id: string;
  label?: string;
  route: string | null;
  stop: string | null;
}

interface TransportFamilyLivePanelProps {
  scope?: string;
  showStudentName?: boolean;
  assignedRoutes?: AssignedRouteSummary[];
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
  for (const ev of trip.pickup_events) {
    const evStop = (ev.stop || '').trim().toLowerCase();
    if (!evStop) continue;
    const idx = stops.findIndex((s) => s.name.toLowerCase() === evStop);
    if (idx >= 0) return idx;
  }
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
  return 0;
}

export function TransportFamilyLivePanel({
  scope,
  showStudentName = false,
  assignedRoutes = [],
}: TransportFamilyLivePanelProps) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hindi: string) => (hi ? hindi : en);
  const [activeTripIdx, setActiveTripIdx] = useState(0);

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
  const safeIdx = Math.min(activeTripIdx, Math.max(0, trips.length - 1));
  const trip = trips[safeIdx];

  const primaryAssigned = assignedRoutes[0];
  const hasAnyRoute = assignedRoutes.some((r) => Boolean(r.route));

  // Single clean outer card — NO nested box-inside-box around the map.
  return (
    <VFCard
      className="rounded-[4px] border border-border flex-1 min-h-[420px] flex flex-col overflow-hidden"
      bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      {/* Unified Header Bar */}
      <div className="px-3.5 py-2.5 border-b border-border bg-slate-100/90 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-8 w-8 rounded-[4px] border border-amber-300 bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
            <Bus className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            {trip ? (
              <>
                <div className="text-xs font-black text-slate-900 flex items-center gap-1.5 flex-wrap">
                  <span>{trip.route_code} · {trip.route_name}</span>
                  <span className="font-mono text-primary">{trip.vehicle_number}</span>
                </div>
                <div className="text-[11px] text-muted-foreground truncate">
                  {showStudentName ? `${trip.student_name} · ` : ''}
                  {tr('Stop', 'स्टॉप')}: <strong className="text-foreground">{trip.stop}</strong>
                  {trip.driver_name ? ` · ${tr('Driver', 'ड्राइवर')}: ${trip.driver_name}` : ''}
                </div>
              </>
            ) : (
              <>
                <div className="text-xs font-black uppercase tracking-wider text-slate-800">
                  {tr('Live Bus Tracking', 'लाइव बस ट्रैकिंग')}
                </div>
                <div className="text-[11px] text-muted-foreground truncate">
                  {hasAnyRoute
                    ? assignedRoutes
                        .filter((r) => r.route)
                        .map((r) => `${r.label ? `${r.label}: ` : ''}${r.route}${r.stop ? ` (${r.stop})` : ''}`)
                        .join(' · ')
                    : tr('No bus pass assigned', 'कोई बस पास आवंटित नहीं')}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          {trips.length > 1 && (
            <div className="inline-flex items-center rounded-[4px] border border-border bg-white overflow-hidden">
              {trips.map((tItem, i) => (
                <button
                  key={`${tItem.trip_id}-${tItem.student_id}`}
                  type="button"
                  onClick={() => setActiveTripIdx(i)}
                  className={cn(
                    'px-2.5 py-1 text-[10.5px] font-bold cursor-pointer',
                    i === safeIdx ? 'bg-primary text-white' : 'text-slate-700 hover:bg-slate-100',
                  )}
                >
                  {showStudentName ? tItem.student_name.split(' ')[0] : tItem.route_code}
                </button>
              ))}
            </div>
          )}

          {trip ? (
            <>
              <VFBadge variant="success" className="rounded-[4px] text-[10px]">
                {tr('LIVE', 'लाइव')}
              </VFBadge>
              <VFBadge variant="outline" className="rounded-[4px] text-[10px] bg-white">
                {trip.direction === 'PICKUP' ? tr('Pickup', 'पिकअप') : tr('Drop-off', 'ड्रॉप-ऑफ')}
              </VFBadge>
            </>
          ) : (
            <VFBadge variant="outline" className="rounded-[4px] text-[10px] bg-white">
              {tr('Auto-refresh 20s', 'हर 20 सेकंड अपडेट')}
            </VFBadge>
          )}
        </div>
      </div>

      {/* Main Split Body — edge-to-edge map + centered route timeline */}
      {liveQuery.isPending ? (
        <div className="flex-1 flex items-center justify-center p-3 text-xs text-muted-foreground">
          {tr('Checking active trips…', 'सक्रिय यात्राएँ जाँची जा रही हैं…')}
        </div>
      ) : liveQuery.isError ? (
        <div className="flex-1 flex items-center justify-center p-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              {tr(
                'Live transport tracking is currently unavailable for this school or account.',
                'इस स्कूल या खाते के लिए लाइव परिवहन ट्रैकिंग अभी उपलब्ध नहीं है।',
              )}
            </span>
          </div>
        </div>
      ) : !trip ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0 divide-y lg:divide-y-0 lg:divide-x divide-border">
          {/* Waiting Map Stage (flat, no nested box) */}
          <div className="lg:col-span-8 bg-slate-50/70 flex flex-col items-center justify-center p-4 text-center gap-2 min-h-[260px]">
            <div className="h-12 w-12 rounded-[4px] border border-border bg-white text-muted-foreground flex items-center justify-center">
              <MapPin className="h-6 w-6" />
            </div>
            <p className="text-sm font-bold text-foreground">
              {tr('Map Waiting for Active Bus Trip', 'सक्रिय बस यात्रा की प्रतीक्षा')}
            </p>
            <p className="text-xs text-muted-foreground max-w-sm leading-relaxed">
              {tr(
                'Live bus location appears directly here once the school starts your route trip and enables live tracking.',
                'जैसे ही स्कूल बस यात्रा शुरू कर लाइव ट्रैकिंग चालू करेगा, मैप पर लोकेशन यहाँ दिखेगी।',
              )}
            </p>
          </div>

          {/* Centered Idle Stop Progress */}
          <div className="lg:col-span-4 bg-white p-2.5 flex flex-col justify-center gap-2 min-h-[220px]">
            <div className="flex items-center justify-between text-xs border-b border-border pb-2">
              <span className="font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <Navigation className="h-3.5 w-3.5 text-primary" />
                {tr('Route Progress', 'रूट प्रगति')}
              </span>
              <span className="text-[10.5px] font-mono text-muted-foreground">{tr('Standby', 'प्रतीक्षा')}</span>
            </div>

            <ol className="flex flex-col py-1">
              {[
                { label: tr('Starting Point', 'प्रारंभिक स्टॉप'), sub: primaryAssigned?.route || tr('Route depot', 'रूट डिपो') },
                ...(primaryAssigned?.stop
                  ? [{ label: primaryAssigned.stop, sub: tr('Your assigned stop', 'आपका आवंटित स्टॉप'), highlight: true }]
                  : []),
                { label: schoolLabel, sub: tr('Destination', 'गंतव्य') },
              ].map((step, idx, arr) => {
                const isLast = idx === arr.length - 1;
                return (
                  <li key={`${step.label}-${idx}`} className="flex items-stretch gap-3">
                    <div className="w-7 shrink-0 flex flex-col items-center">
                      <span
                        className={cn(
                          'h-6 w-6 rounded-[4px] border-2 flex items-center justify-center shrink-0',
                          step.highlight
                            ? 'border-amber-500 bg-amber-50 text-amber-800'
                            : 'border-slate-300 bg-white text-slate-400',
                        )}
                      >
                        <span className="h-1.5 w-1.5 rounded-[1px] bg-current" />
                      </span>
                      {!isLast && <span className="w-[2px] flex-1 min-h-[28px] bg-border my-1" />}
                    </div>
                    <div className={cn('min-w-0 flex-1', !isLast && 'pb-5')}>
                      <div className="min-h-[24px] flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-800 truncate">{step.label}</span>
                        {step.highlight && (
                          <VFBadge variant="warning" className="rounded-[4px] text-[9.5px] px-1.5 py-0">
                            {tr('Your Stop', 'आपका स्टॉप')}
                          </VFBadge>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">{step.sub}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      ) : (() => {
        const stops = normalizeStops(trip, schoolLabel);
        const currentIdx = findCurrentStopIndex(trip, stops);
        const lat = trip.latest_location ? Number(trip.latest_location.latitude) : null;
        const lng = trip.latest_location ? Number(trip.latest_location.longitude) : null;
        const hasCoords = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng);
        const osmUrl = hasCoords
          ? `https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.012}%2C${lat - 0.008}%2C${lng + 0.012}%2C${lat + 0.008}&layer=mapnik&marker=${lat}%2C${lng}`
          : null;
        const mapsLink = hasCoords
          ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}`
          : null;
        const progressPct =
          stops.length > 1 ? Math.round((Math.max(0, currentIdx) / (stops.length - 1)) * 100) : 0;

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0 divide-y lg:divide-y-0 lg:divide-x divide-border">
            {/* Part 1: Full-Bleed Live Map (zero nested box/padding) */}
            <div className="lg:col-span-8 flex flex-col min-h-[340px] bg-slate-100">
              {osmUrl ? (
                <iframe
                  title={`Live map for ${trip.route_code}`}
                  src={osmUrl}
                  className="w-full flex-1 min-h-[300px] border-0"
                  loading="lazy"
                />
              ) : (
                <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center p-4 text-center gap-2 bg-slate-50">
                  <MapPin className="h-6 w-6 text-muted-foreground" />
                  <span className="text-xs font-medium text-muted-foreground">
                    {tr('Waiting for the first GPS location ping…', 'पहले GPS लोकेशन सिग्नल की प्रतीक्षा…')}
                  </span>
                </div>
              )}

              {/* Slim Map Footer Strip */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-t border-border bg-white text-[11px]">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  {trip.latest_location ? (
                    <>
                      <span className="font-mono font-semibold text-foreground">
                        {trip.latest_location.latitude}, {trip.latest_location.longitude}
                      </span>
                      <VFBadge
                        variant={trip.latest_location.source === 'BROWSER_GPS' ? 'info' : 'secondary'}
                        className="rounded-[4px] text-[10px]"
                      >
                        {sourceLabel(trip.latest_location.source)}
                      </VFBadge>
                      <time dateTime={trip.latest_location.created_at} className="text-muted-foreground font-mono">
                        {formatTime(trip.latest_location.created_at)}
                      </time>
                    </>
                  ) : (
                    <span className="text-muted-foreground">{tr('No GPS ping yet', 'अभी GPS सिग्नल नहीं मिला')}</span>
                  )}
                </div>
                {mapsLink && (
                  <a
                    href={mapsLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-primary hover:underline shrink-0"
                  >
                    {tr('Open Full Map', 'बड़ा मैप खोलें')}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>

            {/* Part 2: Pixel-Centered Vertical Route Progress */}
            <div className="lg:col-span-4 bg-white p-2.5 flex flex-col gap-2 overflow-y-auto min-h-0">
              <div className="space-y-2 shrink-0">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <Navigation className="h-3.5 w-3.5 text-primary" />
                    {tr('Route Progress', 'रूट प्रगति')}
                  </span>
                  <span className="font-mono font-black text-primary">{progressPct}%</span>
                </div>
                <div className="h-2 w-full rounded-[2px] bg-slate-100 border border-border overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all duration-500"
                    style={{ width: `${Math.max(progressPct, 6)}%` }}
                  />
                </div>
              </div>

              <ol className="flex flex-col flex-1">
                {stops.map((stop, idx) => {
                  const isPassed = idx < currentIdx;
                  const isCurrent = idx === currentIdx;
                  const isStudentStop = stop.name.toLowerCase() === (trip.stop || '').trim().toLowerCase();
                  const isLast = idx === stops.length - 1;
                  return (
                    <li key={`${stop.name}-${idx}`} className="flex items-stretch gap-3">
                      {/* Fixed-width flex rail guarantees exact horizontal centering */}
                      <div className="w-7 shrink-0 flex flex-col items-center">
                        <span
                          className={cn(
                            'h-7 w-7 rounded-[4px] border-2 flex items-center justify-center shrink-0',
                            isPassed
                              ? 'bg-emerald-600 border-emerald-700 text-white'
                              : isCurrent
                                ? 'bg-primary border-orange-800 text-white ring-2 ring-orange-200'
                                : 'bg-white border-slate-300 text-slate-400',
                          )}
                        >
                          {isPassed ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : isCurrent ? (
                            <Bus className="h-3.5 w-3.5" />
                          ) : (
                            <span className="h-1.5 w-1.5 rounded-[1px] bg-current" />
                          )}
                        </span>
                        {!isLast && (
                          <span
                            aria-hidden="true"
                            className={cn(
                              'w-[2px] flex-1 min-h-[22px] my-1',
                              isPassed ? 'bg-emerald-500' : 'bg-border',
                            )}
                          />
                        )}
                      </div>

                      <div className={cn('min-w-0 flex-1', !isLast && 'pb-4')}>
                        <div className="min-h-[28px] flex items-center justify-between gap-2 flex-wrap">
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
                              <VFBadge variant="warning" className="rounded-[4px] text-[9.5px] px-1.5 py-0">
                                {tr('Your Stop', 'आपका स्टॉप')}
                              </VFBadge>
                            )}
                            {isCurrent && (
                              <VFBadge variant="default" className="rounded-[4px] text-[9.5px] px-1.5 py-0">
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
                <div className="pt-3 border-t border-border space-y-1.5 shrink-0">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {tr('Recent Alerts', 'हाल के अलर्ट')}
                  </p>
                  <div className="space-y-1">
                    {trip.pickup_events.slice(0, 3).map((ev) => (
                      <div key={ev.id} className="flex items-center justify-between gap-2 text-[11px] bg-slate-50 border border-border rounded-[4px] px-2.5 py-1.5">
                        <span className="font-medium text-foreground truncate">
                          {eventLabel(ev.event_type)}{ev.stop ? ` · ${ev.stop}` : ''}
                        </span>
                        <time dateTime={ev.created_at} className="text-muted-foreground font-mono text-[10px] shrink-0">
                          {formatTime(ev.created_at)}
                        </time>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </VFCard>
  );
}
