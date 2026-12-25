import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFBadge, VFCard, VFCardContent, VFCardHeader, VFCardTitle } from '@vidyafloww/ui';
import { Bus, MapPin, ShieldAlert } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

const FAMILY_LIVE_URL = '/api/v1/operations/transport/family/live-tracking/';

type LocationSource = 'MANUAL' | 'BROWSER_GPS' | 'DEVICE';
type PickupEventType = 'ARRIVING' | 'BOARDED' | 'PICKED_UP' | 'DROPPED_OFF';

export interface FamilyLiveTrip {
  student_id: string;
  student_name: string;
  admission_number: string;
  stop: string;
  route_id: string;
  route_code: string;
  route_name: string;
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
    if (source === 'DEVICE') return tr('External GPS Device', 'बाहरी GPS डिवाइस');
    return tr('Manual Entry', 'मैनुअल प्रविष्टि');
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

  return (
    <VFCard className="rounded-[4px]">
      <VFCardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <VFCardTitle className="flex items-center gap-2 text-sm font-bold">
          <Bus className="h-4 w-4 text-primary" />
          <span>{tr('Live Transport Tracking', 'लाइव परिवहन ट्रैकिंग')}</span>
        </VFCardTitle>
        <VFBadge variant="warning" className="rounded-[3px] text-[10px]">
          {tr('Browser GPS / Local Alerts', 'ब्राउज़र GPS / स्थानीय अलर्ट')}
        </VFBadge>
      </VFCardHeader>
      <VFCardContent className="space-y-3">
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
          <div className="rounded-[4px] border border-dashed border-border bg-slate-50/70 p-4 text-xs text-muted-foreground">
            {tr(
              'No live-tracked trip is active right now. Trips appear only when the school explicitly enables live tracking and has not revoked it.',
              'अभी कोई लाइव-ट्रैक की गई यात्रा सक्रिय नहीं है। यात्रा केवल तभी दिखती है जब स्कूल स्पष्ट रूप से लाइव ट्रैकिंग चालू करता है।',
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {trips.map((trip) => (
              <div
                key={`${trip.trip_id}-${trip.student_id}`}
                className="rounded-[4px] border border-border bg-white p-3 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-foreground">
                      {trip.student_name}{' '}
                      <span className="font-mono font-normal text-muted-foreground">
                        ({trip.admission_number})
                      </span>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {trip.route_code} · {trip.route_name} · {trip.vehicle_number} · {trip.stop}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <VFBadge variant="success" className="rounded-[3px] text-[10px]">
                      {tr('Live', 'लाइव')}
                    </VFBadge>
                    <VFBadge variant="secondary" className="rounded-[3px] text-[10px]">
                      {trip.direction === 'PICKUP' ? tr('Pickup', 'पिकअप') : tr('Drop-off', 'ड्रॉप-ऑफ')}
                    </VFBadge>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border bg-slate-50 px-2.5 py-2 text-xs">
                  {trip.latest_location ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 font-mono text-foreground">
                        <MapPin className="h-3.5 w-3.5 text-primary" />
                        {trip.latest_location.latitude}, {trip.latest_location.longitude}
                      </span>
                      <div className="flex items-center gap-2">
                        <VFBadge
                          variant={trip.latest_location.source === 'BROWSER_GPS' ? 'info' : 'secondary'}
                          className="rounded-[3px] text-[10px]"
                        >
                          {sourceLabel(trip.latest_location.source)}
                        </VFBadge>
                        <time
                          dateTime={trip.latest_location.created_at}
                          className="text-[11px] text-muted-foreground"
                        >
                          {formatTime(trip.latest_location.created_at)}
                        </time>
                      </div>
                    </>
                  ) : (
                    <span className="text-muted-foreground">
                      {tr('Waiting for the first recorded location…', 'पहले दर्ज स्थान की प्रतीक्षा…')}
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {tr('Pickup & Drop-off Timeline', 'पिकअप व ड्रॉप-ऑफ टाइमलाइन')}
                  </p>
                  {trip.pickup_events.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground">
                      {tr('No pickup alerts recorded yet.', 'अभी कोई पिकअप अलर्ट दर्ज नहीं है।')}
                    </p>
                  ) : (
                    <ul className="divide-y rounded-[4px] border border-border text-[11px]">
                      {trip.pickup_events.map((ev) => (
                        <li key={ev.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                          <div className="flex items-center gap-2">
                            <VFBadge variant="info" className="rounded-[3px] text-[10px]">
                              {eventLabel(ev.event_type)}
                            </VFBadge>
                            {ev.stop && <span className="text-muted-foreground">{ev.stop}</span>}
                          </div>
                          <time dateTime={ev.created_at} className="text-muted-foreground whitespace-nowrap">
                            {formatTime(ev.created_at)}
                          </time>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </VFCardContent>
    </VFCard>
  );
}
