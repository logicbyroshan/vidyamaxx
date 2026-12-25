import { useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge, VFButton, VFConfirmDialog, VFDataTable, VFDrawer, VFInput, VFSelect,
} from '@vidyafloww/ui';
import { Bell, MapPin, Plus, Radio, ShieldOff } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../../hooks/useTranslation';
import { useGlobalStore } from '../../stores/globalStore';
import type { TransportRouteRow } from '../../lib/transportMeta';

const tripsUrl = '/api/v1/operations/transport/trips/';
const pageSize = 25;

type Direction = 'PICKUP' | 'DROPOFF';
type LocationSource = 'MANUAL' | 'BROWSER_GPS' | 'DEVICE';
type PickupEventType = 'ARRIVING' | 'BOARDED' | 'PICKED_UP' | 'DROPPED_OFF';

type Trip = {
  id: string;
  route_name: string;
  direction: Direction;
  vehicle_number: string;
  driver_name: string;
  live_tracking_enabled: boolean;
  tracking_revoked_at: string | null;
  created_at: string;
  ended_at: string | null;
};

type Location = {
  id: string;
  latitude: string;
  longitude: string;
  source: LocationSource;
  created_at: string;
};

type Rider = {
  id: string;
  student: string;
  admission_number: string;
  student_name: string;
  stop: string;
};

type PickupEvent = {
  id: string;
  student: string;
  student_name: string;
  admission_number: string;
  stop: string;
  event_type: PickupEventType;
  notified_count: number;
  created_at: string;
};

type Page<T> = { results: T[]; count: number };
type Drawer =
  | { mode: 'start' }
  | { mode: 'history'; tripId: string; ended: boolean; routeName: string; liveEnabled: boolean }
  | { mode: 'pickup'; tripId: string; ended: boolean; routeName: string };

export function TripHistory({ routes, scope, switcher }: {
  routes: TransportRouteRow[];
  scope: string;
  switcher: ReactNode;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hindi: string) => hi ? hindi : en;
  const canStartOrLog = useGlobalStore((s) => s.hasDivisionAccess('transport', 'create'));
  const canEnd = useGlobalStore((s) => s.hasDivisionAccess('transport', 'edit'));
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [pointPage, setPointPage] = useState(1);
  const [drawer, setDrawer] = useState<Drawer | null>(null);
  const [ending, setEnding] = useState<Trip | null>(null);
  const [revoking, setRevoking] = useState<Trip | null>(null);
  const [confirmingPickup, setConfirmingPickup] = useState(false);

  const [routeId, setRouteId] = useState('');
  const [direction, setDirection] = useState<Direction>('PICKUP');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [locationSource, setLocationSource] = useState<LocationSource>('MANUAL');
  const [locationError, setLocationError] = useState('');
  const locationRequest = useRef(0);
  const [finishError, setFinishError] = useState('');

  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [eventType, setEventType] = useState<PickupEventType>('PICKED_UP');
  const [pickupStop, setPickupStop] = useState('');
  const [pickupError, setPickupError] = useState('');

  const key = ['transport-trips', scope];
  const tripId = drawer && drawer.mode !== 'start' ? drawer.tripId : null;
  const pointKey = ['transport-trip-locations', scope, tripId];
  const pickupKey = ['transport-trip-pickups', scope, tripId];
  const ridersKey = ['transport-trip-riders', scope, tripId];

  const trips = useQuery({
    queryKey: [...key, page],
    queryFn: async ({ signal }) => (await apiClient.get<Page<Trip>>(tripsUrl, {
      signal, params: { limit: pageSize, offset: (page - 1) * pageSize },
    })).data,
  });

  const points = useQuery({
    queryKey: [...pointKey, pointPage],
    enabled: drawer?.mode === 'history' && Boolean(tripId),
    refetchInterval: drawer?.mode === 'history' && !drawer.ended ? 15000 : false,
    queryFn: async ({ signal }) => (await apiClient.get<Page<Location>>(`${tripsUrl}${tripId}/locations/`, {
      signal, params: { limit: pageSize, offset: (pointPage - 1) * pageSize },
    })).data,
  });

  const riders = useQuery({
    queryKey: ridersKey,
    enabled: drawer?.mode === 'pickup' && Boolean(tripId),
    queryFn: async ({ signal }) => (await apiClient.get<{ results: Rider[] }>(`${tripsUrl}${tripId}/riders/`, {
      signal,
    })).data,
  });

  const pickupEvents = useQuery({
    queryKey: pickupKey,
    enabled: drawer?.mode === 'pickup' && Boolean(tripId),
    queryFn: async ({ signal }) => (await apiClient.get<Page<PickupEvent>>(`${tripsUrl}${tripId}/pickup-events/`, {
      signal, params: { limit: 50, offset: 0 },
    })).data,
  });

  const start = useMutation({
    mutationFn: () => apiClient.post(tripsUrl, { route: routeId, direction }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: key });
      setPage(1);
      setDrawer(null);
    },
  });

  const finish = useMutation({
    mutationFn: (id: string) => apiClient.patch(`${tripsUrl}${id}/`, {}),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: key });
      setEnding(null);
    },
    onError: () => setFinishError(tr('Could not end the trip. Try again.', 'यात्रा समाप्त नहीं हुई। पुनः प्रयास करें।')),
  });

  const toggleTracking = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      apiClient.patch<Trip>(`${tripsUrl}${id}/tracking/`, { live_tracking_enabled: enabled }),
    onSuccess: async (res, vars) => {
      await queryClient.invalidateQueries({ queryKey: key });
      setRevoking(null);
      if (drawer?.mode === 'history' && drawer.tripId === vars.id) {
        setDrawer({ ...drawer, liveEnabled: res.data.live_tracking_enabled });
      }
      toast.success(
        vars.enabled
          ? tr('Live tracking enabled for linked families.', 'जुड़े परिवारों के लिए लाइव ट्रैकिंग चालू की गई।')
          : tr('Live tracking revoked.', 'लाइव ट्रैकिंग बंद की गई।'),
      );
    },
    onError: () => {
      toast.error(tr('Could not update live tracking status.', 'लाइव ट्रैकिंग स्थिति अपडेट नहीं हुई।'));
    },
  });

  const logPoint = useMutation({
    mutationFn: () => apiClient.post(`${tripsUrl}${tripId}/locations/`, {
      latitude,
      longitude,
      source: locationSource,
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: pointKey });
      setPointPage(1);
      setLatitude('');
      setLongitude('');
      setLocationSource('MANUAL');
    },
  });

  const recordPickup = useMutation({
    mutationFn: () => apiClient.post(`${tripsUrl}${tripId}/pickup-events/`, {
      student: selectedStudentId,
      event_type: eventType,
      stop: pickupStop.trim(),
    }),
    onSuccess: async (res) => {
      setConfirmingPickup(false);
      setPickupError('');
      await queryClient.invalidateQueries({ queryKey: pickupKey });
      const delivery = (res.data as { delivery?: { notified_count: number; blocked_no_consent_count: number } }).delivery;
      toast.success(
        tr(
          `Pickup alert recorded locally (${delivery?.notified_count ?? 0} notified, ${delivery?.blocked_no_consent_count ?? 0} blocked by consent).`,
          `पिकअप अलर्ट स्थानीय रूप से दर्ज (${delivery?.notified_count ?? 0} सूचित, ${delivery?.blocked_no_consent_count ?? 0} सहमति से रोके गए)।`,
        ),
      );
    },
    onError: (err: unknown) => {
      setConfirmingPickup(false);
      const status = (err as { response?: { status?: number }; status?: number })?.response?.status
        ?? (err as { status?: number })?.status;
      if (status === 409) {
        setPickupError(
          tr(
            'Duplicate alert blocked: this event was already recorded for this student on this trip.',
            'डुप्लीकेट अलर्ट रोका गया: इस यात्रा में इस छात्र के लिए यह घटना पहले ही दर्ज है।',
          ),
        );
      } else {
        setPickupError(
          tr(
            'Could not record pickup event. Verify active student pass on this route.',
            'पिकअप घटना दर्ज नहीं हुई। इस मार्ग पर सक्रिय छात्र पास जाँचें।',
          ),
        );
      }
    },
  });

  const showStart = () => {
    start.reset();
    setRouteId('');
    setDirection('PICKUP');
    setDrawer({ mode: 'start' });
  };

  const showHistory = (trip: Trip) => {
    locationRequest.current += 1;
    logPoint.reset();
    setPointPage(1);
    setLatitude('');
    setLongitude('');
    setLocationSource('MANUAL');
    setLocationError('');
    setDrawer({
      mode: 'history',
      tripId: trip.id,
      ended: Boolean(trip.ended_at),
      routeName: trip.route_name,
      liveEnabled: trip.live_tracking_enabled && !trip.tracking_revoked_at,
    });
  };

  const showPickupDrawer = (trip: Trip) => {
    recordPickup.reset();
    setSelectedStudentId('');
    setEventType('PICKED_UP');
    setPickupStop('');
    setPickupError('');
    setConfirmingPickup(false);
    setDrawer({
      mode: 'pickup',
      tripId: trip.id,
      ended: Boolean(trip.ended_at),
      routeName: trip.route_name,
    });
  };

  const locationAvailable = drawer?.mode === 'history' && !drawer.ended && canStartOrLog;
  const pickupAvailable = drawer?.mode === 'pickup' && !drawer.ended && canStartOrLog;
  const dateTime = new Intl.DateTimeFormat(hi ? 'hi-IN' : 'en-IN', { dateStyle: 'short', timeStyle: 'short' });
  const timeLabel = (value: string) => dateTime.format(new Date(value));

  const sourceLabel = (source: LocationSource) => {
    if (source === 'BROWSER_GPS') return tr('Browser GPS', 'ब्राउज़र GPS');
    if (source === 'DEVICE') return tr('External GPS Device', 'बाहरी GPS डिवाइस');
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

  const useBrowserGps = () => {
    const request = ++locationRequest.current;
    setLocationError('');
    if (!navigator.geolocation) {
      setLocationError(
        tr(
          'Browser GPS is unavailable on this device. Enter coordinates manually.',
          'इस डिवाइस पर ब्राउज़र GPS उपलब्ध नहीं है। निर्देशांक मैनुअल रूप से दर्ज करें।',
        ),
      );
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== locationRequest.current) return;
        setLatitude(coords.latitude.toFixed(6));
        setLongitude(coords.longitude.toFixed(6));
        setLocationSource('BROWSER_GPS');
      },
      () => {
        if (request === locationRequest.current) {
          setLocationError(
            tr(
              'Browser GPS permission denied or unavailable. Enter coordinates manually.',
              'ब्राउज़र GPS अनुमति अस्वीकृत या अनुपलब्ध। निर्देशांक मैनुअल दर्ज करें।',
            ),
          );
        }
      },
      { timeout: 10000, enableHighAccuracy: true },
    );
  };

  const submitStart = (event: FormEvent) => {
    event.preventDefault();
    if (routeId && !start.isPending) start.mutate();
  };

  const submitPoint = (event: FormEvent) => {
    event.preventDefault();
    if (tripId && latitude && longitude && !logPoint.isPending) logPoint.mutate();
  };

  const submitPickup = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedStudentId) {
      setPickupError(tr('Select a student with an active pass.', 'सक्रिय पास वाला छात्र चुनें।'));
      return;
    }
    setPickupError('');
    setConfirmingPickup(true);
  };

  const selectedRider = (riders.data?.results ?? []).find((r) => r.student === selectedStudentId);

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border bg-slate-50 px-3 py-2 text-xs text-muted-foreground">
        <span>
          {tr(
            'Tracking uses opt-in Browser GPS or manual coordinates. Pickup alerts are local consent-aware simulated notifications (not external GPS hardware or SMS/WhatsApp provider delivery).',
            'ट्रैकिंग ऑप्ट-इन ब्राउज़र GPS या मैनुअल निर्देशांक का उपयोग करती है। पिकअप अलर्ट स्थानीय सहमति-आधारित सिम्युलेटेड सूचनाएँ हैं (बाहरी GPS हार्डवेयर या SMS/WhatsApp प्रदाता डिलीवरी नहीं)।',
          )}
        </span>
        <VFBadge variant="warning" className="rounded-[3px] text-[10px] shrink-0">
          {tr('Browser GPS / Local Alerts', 'ब्राउज़र GPS / स्थानीय अलर्ट')}
        </VFBadge>
      </div>
      <VFDataTable
        data={trips.data?.results ?? []}
        isLoading={trips.isPending}
        showSearch={false}
        showColumnToggle={false}
        emptyTitle={tr('No trips recorded', 'कोई यात्रा दर्ज नहीं है')}
        rightActions={
          <>
            {switcher}
            {canStartOrLog && <VFButton size="sm" className="h-8 rounded-[4px]" disabled={!routes.length} leftIcon={<Plus size={14} />} onClick={showStart}>
              {tr('Start trip', 'यात्रा शुरू करें')}
            </VFButton>}
          </>
        }
        pagination={{
          currentPage: page, totalPages: Math.max(1, Math.ceil((trips.data?.count ?? 0) / pageSize)),
          totalItems: trips.data?.count ?? 0, pageSize, onPageChange: setPage,
        }}
        columns={[
          { accessorKey: 'route_name', header: tr('Route', 'मार्ग') },
          { accessorKey: 'direction', header: tr('Direction', 'दिशा'), cell: (trip) => trip.direction === 'PICKUP' ? tr('Pickup', 'पिकअप') : tr('Drop-off', 'ड्रॉप-ऑफ') },
          { accessorKey: 'vehicle_number', header: tr('Vehicle', 'वाहन') },
          { accessorKey: 'driver_name', header: tr('Driver', 'चालक') },
          { accessorKey: 'created_at', header: tr('Started', 'शुरुआत'), cell: (trip) => timeLabel(trip.created_at) },
          {
            accessorKey: 'live_tracking_enabled',
            header: tr('Live Tracking', 'लाइव ट्रैकिंग'),
            sortable: false,
            cell: (trip) => {
              const live = trip.live_tracking_enabled && !trip.tracking_revoked_at && !trip.ended_at;
              return live ? (
                <VFBadge variant="success" className="rounded-[3px] text-[10px]">
                  {tr('Live', 'लाइव')}
                </VFBadge>
              ) : trip.tracking_revoked_at ? (
                <VFBadge variant="warning" className="rounded-[3px] text-[10px]">
                  {tr('Revoked', 'बंद')}
                </VFBadge>
              ) : (
                <VFBadge variant="secondary" className="rounded-[3px] text-[10px]">
                  {tr('Off', 'बंद')}
                </VFBadge>
              );
            },
          },
          {
            accessorKey: 'ended_at', header: tr('Ended', 'समाप्त'),
            cell: (trip) => trip.ended_at ? timeLabel(trip.ended_at) : <VFBadge variant="success" className="rounded-[3px]">{tr('In progress', 'जारी')}</VFBadge>,
          },
          {
            accessorKey: 'actions', header: tr('Actions', 'कार्य'), sortable: false,
            cell: (trip) => {
              const live = trip.live_tracking_enabled && !trip.tracking_revoked_at && !trip.ended_at;
              return (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <VFButton variant="outline" size="sm" className="rounded-[4px]" onClick={() => showHistory(trip)}>
                    {tr('Locations', 'स्थान')}
                  </VFButton>
                  <VFButton
                    variant="outline"
                    size="sm"
                    className="rounded-[4px]"
                    leftIcon={<Bell size={12} />}
                    onClick={() => showPickupDrawer(trip)}
                  >
                    {tr('Pickup Alerts', 'पिकअप अलर्ट')}
                  </VFButton>
                  {!trip.ended_at && canEnd && (
                    live ? (
                      <VFButton
                        variant="outline"
                        size="sm"
                        className="rounded-[4px] text-amber-700"
                        leftIcon={<ShieldOff size={12} />}
                        onClick={() => setRevoking(trip)}
                      >
                        {tr('Revoke Tracking', 'ट्रैकिंग बंद करें')}
                      </VFButton>
                    ) : (
                      <VFButton
                        variant="outline"
                        size="sm"
                        className="rounded-[4px]"
                        leftIcon={<Radio size={12} />}
                        disabled={toggleTracking.isPending}
                        onClick={() => toggleTracking.mutate({ id: trip.id, enabled: true })}
                      >
                        {tr('Enable Live Tracking', 'लाइव ट्रैकिंग चालू करें')}
                      </VFButton>
                    )
                  )}
                  {!trip.ended_at && canEnd && (
                    <VFButton variant="outline" size="sm" className="rounded-[4px]" onClick={() => {
                      setFinishError('');
                      setEnding(trip);
                    }}>
                      {tr('End trip', 'यात्रा समाप्त करें')}
                    </VFButton>
                  )}
                </div>
              );
            },
          },
        ]}
      />
      {trips.isError && <p role="alert" className="p-3 text-xs text-destructive">{tr('Trip history could not be loaded.', 'यात्रा इतिहास लोड नहीं हुआ।')}</p>}

      <VFDrawer
        isOpen={Boolean(drawer)}
        onClose={() => {
          locationRequest.current += 1;
          setDrawer(null);
        }}
        title={
          drawer?.mode === 'history'
            ? drawer.routeName
            : drawer?.mode === 'pickup'
              ? `${drawer.routeName} · ${tr('Pickup Alerts', 'पिकअप अलर्ट')}`
              : tr('Start trip', 'यात्रा शुरू करें')
        }
        description={
          drawer?.mode === 'history'
            ? tr('Location history & Browser GPS capture', 'स्थान इतिहास व ब्राउज़र GPS कैप्चर')
            : drawer?.mode === 'pickup'
              ? tr('Deduplicated pickup/drop-off events with local consent-aware family alerts.', 'स्थानीय सहमति-आधारित पारिवारिक अलर्ट के साथ डुप्लीकेट-मुक्त पिकअप/ड्रॉप-ऑफ घटनाएँ।')
              : tr('Select the route and direction.', 'मार्ग और दिशा चुनें।')
        }
        footerActions={
          drawer?.mode === 'start' ? (
            <VFButton size="sm" className="rounded-[4px]" type="submit" form="transport-trip-start" disabled={!routeId || start.isPending}>
              {tr('Start trip', 'यात्रा शुरू करें')}
            </VFButton>
          ) : locationAvailable ? (
            <VFButton size="sm" className="rounded-[4px]" type="submit" form="transport-trip-location" disabled={!latitude || !longitude || logPoint.isPending}>
              {tr('Save location', 'स्थान सहेजें')}
            </VFButton>
          ) : pickupAvailable ? (
            <VFButton size="sm" className="rounded-[4px]" type="submit" form="transport-pickup-form" disabled={!selectedStudentId || recordPickup.isPending}>
              {tr('Record & Notify Family', 'दर्ज करें और परिवार को सूचित करें')}
            </VFButton>
          ) : null
        }
      >
        {drawer?.mode === 'start' ? (
          <form id="transport-trip-start" className="space-y-3" onSubmit={submitStart}>
            <VFSelect label={tr('Route', 'मार्ग')} value={routeId}
              options={routes.map((route) => ({ value: route.id, label: `${route.route_code} · ${route.route_name}` }))}
              onChange={(event) => setRouteId(String(event.target.value))} />
            <VFSelect label={tr('Direction', 'दिशा')} value={direction}
              options={[{ value: 'PICKUP', label: tr('Pickup', 'पिकअप') }, { value: 'DROPOFF', label: tr('Drop-off', 'ड्रॉप-ऑफ') }]}
              onChange={(event) => setDirection(event.target.value === 'DROPOFF' ? 'DROPOFF' : 'PICKUP')} />
            {start.isError && <p role="alert" className="text-xs text-destructive">{tr('Could not start the trip. Check whether this route already has an open trip.', 'यात्रा शुरू नहीं हुई। देखें कि इस मार्ग पर यात्रा पहले से जारी है या नहीं।')}</p>}
          </form>
        ) : drawer?.mode === 'history' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-[4px] border border-border bg-slate-50 px-3 py-2 text-xs">
              <span className="font-medium text-foreground">
                {drawer.liveEnabled
                  ? tr('Family live view: Enabled', 'परिवार लाइव व्यू: चालू')
                  : tr('Family live view: Off / Revoked', 'परिवार लाइव व्यू: बंद')}
              </span>
              <VFBadge variant={drawer.liveEnabled ? 'success' : 'secondary'} className="rounded-[3px] text-[10px]">
                {sourceLabel(locationSource)}
              </VFBadge>
            </div>
            {locationAvailable && (
              <form id="transport-trip-location" className="space-y-3" onSubmit={submitPoint}>
                <div className="grid grid-cols-2 gap-3">
                  <VFInput
                    label={tr('Latitude', 'अक्षांश')}
                    type="number"
                    min={-90}
                    max={90}
                    step="0.000001"
                    required
                    value={latitude}
                    onChange={(event) => {
                      setLatitude(event.target.value);
                      setLocationSource('MANUAL');
                    }}
                  />
                  <VFInput
                    label={tr('Longitude', 'देशांतर')}
                    type="number"
                    min={-180}
                    max={180}
                    step="0.000001"
                    required
                    value={longitude}
                    onChange={(event) => {
                      setLongitude(event.target.value);
                      setLocationSource('MANUAL');
                    }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {tr(
                    'Browser GPS is an opt-in capture from this browser only (not external vehicle GPS hardware).',
                    'ब्राउज़र GPS केवल इस ब्राउज़र से ऑप्ट-इन कैप्चर है (बाहरी वाहन GPS हार्डवेयर नहीं)।',
                  )}
                </p>
                <VFButton
                  variant="outline"
                  size="sm"
                  className="rounded-[4px]"
                  type="button"
                  leftIcon={<MapPin size={14} />}
                  onClick={useBrowserGps}
                >
                  {tr('Capture Browser GPS', 'ब्राउज़र GPS लें')}
                </VFButton>
                {(locationError || logPoint.isError) && (
                  <p role="alert" className="text-xs text-destructive">
                    {locationError || tr('Could not save the location.', 'स्थान सहेजा नहीं गया।')}
                  </p>
                )}
              </form>
            )}
            {points.isPending ? (
              <p className="text-xs text-muted-foreground">{tr('Loading locations…', 'स्थान लोड हो रहे हैं…')}</p>
            ) : points.isError ? (
              <p role="alert" className="text-xs text-destructive">{tr('Could not load locations.', 'स्थान लोड नहीं हुए।')}</p>
            ) : points.data.results.length === 0 ? (
              <p className="text-xs text-muted-foreground">{tr('No locations recorded.', 'कोई स्थान दर्ज नहीं है।')}</p>
            ) : (
              <>
                <ul className="divide-y rounded-[4px] border text-xs">
                  {points.data.results.map((point) => (
                    <li key={point.id} className="flex items-center justify-between gap-2 p-3">
                      <div className="space-y-0.5">
                        <div className="font-mono">{point.latitude}, {point.longitude}</div>
                        <VFBadge
                          variant={point.source === 'BROWSER_GPS' ? 'info' : point.source === 'DEVICE' ? 'success' : 'secondary'}
                          className="rounded-[3px] text-[10px]"
                        >
                          {sourceLabel(point.source)}
                        </VFBadge>
                      </div>
                      <time dateTime={point.created_at} className="text-muted-foreground">{timeLabel(point.created_at)}</time>
                    </li>
                  ))}
                </ul>
                {points.data.count > pageSize && <div className="flex justify-between">
                  <VFButton variant="outline" size="sm" className="rounded-[4px]" disabled={pointPage <= 1} onClick={() => setPointPage(pointPage - 1)}>{tr('Previous', 'पिछला')}</VFButton>
                  <VFButton variant="outline" size="sm" className="rounded-[4px]" disabled={pointPage * pageSize >= points.data.count} onClick={() => setPointPage(pointPage + 1)}>{tr('Next', 'अगला')}</VFButton>
                </div>}
              </>
            )}
          </div>
        ) : drawer?.mode === 'pickup' ? (
          <div className="space-y-4">
            <div className="rounded-[4px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {tr(
                'Local simulated alerts only: dispatches consent-aware in-app notifications exclusively to linked family members. Duplicate events for the same student and trip are blocked.',
                'केवल स्थानीय सिम्युलेटेड अलर्ट: केवल जुड़े परिवार के सदस्यों को सहमति-आधारित इन-ऐप सूचनाएँ भेजता है। एक ही छात्र और यात्रा की डुप्लीकेट घटनाएँ रोकी जाती हैं।',
              )}
            </div>
            {pickupAvailable && (
              <form id="transport-pickup-form" className="space-y-3" onSubmit={submitPickup}>
                <VFSelect
                  label={tr('Rider (active pass on route)', 'छात्र (इस मार्ग पर सक्रिय पास)')}
                  value={selectedStudentId}
                  options={[
                    { value: '', label: tr('Select student…', 'छात्र चुनें…') },
                    ...(riders.data?.results ?? []).map((r) => ({
                      value: r.student,
                      label: `${r.student_name} (${r.admission_number}) · ${r.stop}`,
                    })),
                  ]}
                  onChange={(event) => {
                    const nextId = String(event.target.value);
                    setSelectedStudentId(nextId);
                    const match = (riders.data?.results ?? []).find((r) => r.student === nextId);
                    setPickupStop(match?.stop ?? '');
                  }}
                />
                <VFSelect
                  label={tr('Event Type', 'घटना प्रकार')}
                  value={eventType}
                  options={[
                    { value: 'ARRIVING', label: tr('Arriving at stop', 'स्टॉप पर पहुँच रही है') },
                    { value: 'BOARDED', label: tr('Boarded bus', 'बस में सवार हुए') },
                    { value: 'PICKED_UP', label: tr('Picked up', 'पिकअप हुआ') },
                    { value: 'DROPPED_OFF', label: tr('Dropped off', 'ड्रॉप-ऑफ हुआ') },
                  ]}
                  onChange={(event) => setEventType(String(event.target.value) as PickupEventType)}
                />
                <VFInput
                  label={tr('Stop (optional)', 'स्टॉप (वैकल्पिक)')}
                  value={pickupStop}
                  onChange={(event) => setPickupStop(event.target.value)}
                  placeholder={selectedRider?.stop ?? ''}
                />
                {pickupError && <p role="alert" className="text-xs text-destructive">{pickupError}</p>}
              </form>
            )}

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {tr('Recorded Events', 'दर्ज घटनाएँ')}
              </p>
              {pickupEvents.isPending ? (
                <p className="text-xs text-muted-foreground">{tr('Loading events…', 'घटनाएँ लोड हो रही हैं…')}</p>
              ) : pickupEvents.isError ? (
                <p role="alert" className="text-xs text-destructive">{tr('Could not load pickup events.', 'पिकअप घटनाएँ लोड नहीं हुईं।')}</p>
              ) : pickupEvents.data.results.length === 0 ? (
                <p className="text-xs text-muted-foreground">{tr('No pickup events recorded for this trip.', 'इस यात्रा के लिए कोई पिकअप घटना दर्ज नहीं है।')}</p>
              ) : (
                <ul className="divide-y rounded-[4px] border text-xs">
                  {pickupEvents.data.results.map((ev) => (
                    <li key={ev.id} className="flex items-start justify-between gap-2 p-3">
                      <div className="space-y-0.5">
                        <div className="font-semibold text-foreground">{ev.student_name} <span className="font-mono text-muted-foreground">({ev.admission_number})</span></div>
                        <div className="flex items-center gap-2">
                          <VFBadge variant="info" className="rounded-[3px] text-[10px]">{eventLabel(ev.event_type)}</VFBadge>
                          {ev.stop && <span className="text-muted-foreground">{ev.stop}</span>}
                          <span className="text-muted-foreground">· {tr(`${ev.notified_count} notified`, `${ev.notified_count} सूचित`)}</span>
                        </div>
                      </div>
                      <time dateTime={ev.created_at} className="text-muted-foreground whitespace-nowrap">{timeLabel(ev.created_at)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(ending)}
        onClose={() => { if (!finish.isPending) setEnding(null); }}
        onConfirm={() => { if (ending && !finish.isPending) finish.mutate(ending.id); }}
        title={tr('End this trip?', 'यह यात्रा समाप्त करें?')}
        description={finishError || tr('Closing the trip stops further location updates and revokes live tracking.', 'यात्रा बंद करने के बाद स्थान अपडेट रुक जाते हैं और लाइव ट्रैकिंग बंद हो जाती है।')}
        confirmLabel={tr('End trip', 'यात्रा समाप्त करें')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
        variant="warning"
        isLoading={finish.isPending}
      />

      <VFConfirmDialog
        isOpen={Boolean(revoking)}
        onClose={() => { if (!toggleTracking.isPending) setRevoking(null); }}
        onConfirm={() => {
          if (revoking && !toggleTracking.isPending) {
            toggleTracking.mutate({ id: revoking.id, enabled: false });
          }
        }}
        title={tr('Revoke live tracking?', 'लाइव ट्रैकिंग बंद करें?')}
        description={tr(
          'Linked parents and students will immediately lose live trip visibility until you enable it again.',
          'जुड़े माता-पिता और छात्र तुरंत लाइव यात्रा स्थिति नहीं देख पाएँगे जब तक आप इसे पुनः चालू न करें।',
        )}
        confirmLabel={tr('Revoke Tracking', 'ट्रैकिंग बंद करें')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
        variant="warning"
        isLoading={toggleTracking.isPending}
      />

      <VFConfirmDialog
        isOpen={confirmingPickup}
        onClose={() => { if (!recordPickup.isPending) setConfirmingPickup(false); }}
        onConfirm={() => { if (!recordPickup.isPending) recordPickup.mutate(); }}
        title={tr('Record pickup alert & notify family?', 'पिकअप अलर्ट दर्ज करें और परिवार को सूचित करें?')}
        description={tr(
          `This records '${eventLabel(eventType)}' for ${selectedRider?.student_name ?? 'the selected student'} and sends local consent-aware in-app alerts ONLY to their linked family users.`,
          `यह ${selectedRider?.student_name ?? 'चयनित छात्र'} के लिए '${eventLabel(eventType)}' दर्ज करेगा और केवल जुड़े परिवार सदस्यों को स्थानीय सहमति-आधारित इन-ऐप अलर्ट भेजेगा।`,
        )}
        confirmLabel={tr('Record & Notify', 'दर्ज करें और सूचित करें')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
        variant="primary"
        isLoading={recordPickup.isPending}
      />
    </>
  );
}
