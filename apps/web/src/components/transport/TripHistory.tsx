import { useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge, VFButton, VFConfirmDialog, VFDataTable, VFDrawer, VFInput, VFSelect,
} from '@vidyafloww/ui';
import { Plus } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { useGlobalStore } from '../../stores/globalStore';
import type { TransportRouteRow } from '../../lib/transportMeta';

const tripsUrl = '/api/v1/operations/transport/trips/';
const pageSize = 25;

type Direction = 'PICKUP' | 'DROPOFF';
type Trip = {
  id: string;
  route_name: string;
  direction: Direction;
  vehicle_number: string;
  driver_name: string;
  created_at: string;
  ended_at: string | null;
};
type Location = { id: string; latitude: string; longitude: string; created_at: string };
type Page<T> = { results: T[]; count: number };
type Drawer = { mode: 'start' } | { mode: 'history'; tripId: string; ended: boolean; routeName: string };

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
  const [routeId, setRouteId] = useState('');
  const [direction, setDirection] = useState<Direction>('PICKUP');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [locationError, setLocationError] = useState('');
  const locationRequest = useRef(0);
  const [finishError, setFinishError] = useState('');
  const key = ['transport-trips', scope];
  const tripId = drawer?.mode === 'history' ? drawer.tripId : null;
  const pointKey = ['transport-trip-locations', scope, tripId];
  const trips = useQuery({
    queryKey: [...key, page],
    queryFn: async ({ signal }) => (await apiClient.get<Page<Trip>>(tripsUrl, {
      signal, params: { limit: pageSize, offset: (page - 1) * pageSize },
    })).data,
  });
  const points = useQuery({
    queryKey: [...pointKey, pointPage],
    enabled: Boolean(tripId),
    refetchInterval: drawer?.mode === 'history' && !drawer.ended ? 15000 : false,
    queryFn: async ({ signal }) => (await apiClient.get<Page<Location>>(`${tripsUrl}${tripId}/locations/`, {
      signal, params: { limit: pageSize, offset: (pointPage - 1) * pageSize },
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
  const logPoint = useMutation({
    mutationFn: () => apiClient.post(`${tripsUrl}${tripId}/locations/`, { latitude, longitude }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: pointKey });
      setPointPage(1);
      setLatitude('');
      setLongitude('');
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
    setLocationError('');
    setDrawer({ mode: 'history', tripId: trip.id, ended: Boolean(trip.ended_at), routeName: trip.route_name });
  };
  const locationAvailable = drawer?.mode === 'history' && !drawer.ended && canStartOrLog;
  const dateTime = new Intl.DateTimeFormat(hi ? 'hi-IN' : 'en-IN', { dateStyle: 'short', timeStyle: 'short' });
  const timeLabel = (value: string) => dateTime.format(new Date(value));
  const useDeviceLocation = () => {
    const request = ++locationRequest.current;
    setLocationError('');
    if (!navigator.geolocation) {
      setLocationError(tr('Device location is unavailable.', 'डिवाइस का स्थान उपलब्ध नहीं है।'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== locationRequest.current) return;
        setLatitude(coords.latitude.toFixed(6));
        setLongitude(coords.longitude.toFixed(6));
      },
      () => {
        if (request === locationRequest.current) {
          setLocationError(tr('Could not read device location. Enter coordinates manually.', 'स्थान नहीं मिला। निर्देशांक दर्ज करें।'));
        }
      },
      { timeout: 10000 },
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

  return (
    <>
      <VFDataTable
        data={trips.data?.results ?? []}
        isLoading={trips.isPending}
        showSearch={false}
        showColumnToggle={false}
        emptyTitle={tr('No trips recorded', 'कोई यात्रा दर्ज नहीं है')}
        rightActions={
          <>
            {switcher}
            {canStartOrLog && <VFButton size="sm" className="h-8" disabled={!routes.length} leftIcon={<Plus size={14} />} onClick={showStart}>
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
            accessorKey: 'ended_at', header: tr('Ended', 'समाप्त'),
            cell: (trip) => trip.ended_at ? timeLabel(trip.ended_at) : <VFBadge variant="success">{tr('In progress', 'जारी')}</VFBadge>,
          },
          {
            accessorKey: 'actions', header: tr('Actions', 'कार्य'), sortable: false,
            cell: (trip) => (
              <div className="flex items-center gap-2">
                <VFButton variant="outline" size="sm" onClick={() => showHistory(trip)}>{tr('Locations', 'स्थान')}</VFButton>
                {!trip.ended_at && canEnd && <VFButton variant="outline" size="sm" onClick={() => {
                  setFinishError('');
                  setEnding(trip);
                }}>{tr('End trip', 'यात्रा समाप्त करें')}</VFButton>}
              </div>
            ),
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
        title={drawer?.mode === 'history' ? drawer.routeName : tr('Start trip', 'यात्रा शुरू करें')}
        description={drawer?.mode === 'history' ? tr('Location history', 'स्थान इतिहास') : tr('Select the route and direction.', 'मार्ग और दिशा चुनें।')}
        footerActions={
          drawer?.mode === 'start' ? (
            <VFButton size="sm" type="submit" form="transport-trip-start" disabled={!routeId || start.isPending}>
              {tr('Start trip', 'यात्रा शुरू करें')}
            </VFButton>
          ) : locationAvailable ? (
            <VFButton size="sm" type="submit" form="transport-trip-location" disabled={!latitude || !longitude || logPoint.isPending}>
              {tr('Save location', 'स्थान सहेजें')}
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
            {locationAvailable && (
              <form id="transport-trip-location" className="space-y-3" onSubmit={submitPoint}>
                <div className="grid grid-cols-2 gap-3">
                  <VFInput label={tr('Latitude', 'अक्षांश')} type="number" min={-90} max={90} step="0.000001" required
                    value={latitude} onChange={(event) => setLatitude(event.target.value)} />
                  <VFInput label={tr('Longitude', 'देशांतर')} type="number" min={-180} max={180} step="0.000001" required
                    value={longitude} onChange={(event) => setLongitude(event.target.value)} />
                </div>
                <p className="text-xs text-muted-foreground">{tr('Use device location only when this device is in the vehicle.', 'डिवाइस का स्थान तभी लें जब वह वाहन में हो।')}</p>
                <VFButton variant="outline" size="sm" type="button" onClick={useDeviceLocation}>{tr('Use device location', 'डिवाइस का स्थान लें')}</VFButton>
                {(locationError || logPoint.isError) && <p role="alert" className="text-xs text-destructive">{locationError || tr('Could not save the location.', 'स्थान सहेजा नहीं गया।')}</p>}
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
                    <li key={point.id} className="flex justify-between gap-2 p-3">
                      <span className="font-mono">{point.latitude}, {point.longitude}</span>
                      <time dateTime={point.created_at}>{timeLabel(point.created_at)}</time>
                    </li>
                  ))}
                </ul>
                {points.data.count > pageSize && <div className="flex justify-between">
                  <VFButton variant="outline" size="sm" disabled={pointPage <= 1} onClick={() => setPointPage(pointPage - 1)}>{tr('Previous', 'पिछला')}</VFButton>
                  <VFButton variant="outline" size="sm" disabled={pointPage * pageSize >= points.data.count} onClick={() => setPointPage(pointPage + 1)}>{tr('Next', 'अगला')}</VFButton>
                </div>}
              </>
            )}
          </div>
        ) : null}
      </VFDrawer>
      <VFConfirmDialog
        isOpen={Boolean(ending)}
        onClose={() => { if (!finish.isPending) setEnding(null); }}
        onConfirm={() => { if (ending && !finish.isPending) finish.mutate(ending.id); }}
        title={tr('End this trip?', 'यह यात्रा समाप्त करें?')}
        description={finishError || tr('Closing the trip stops further location updates.', 'यात्रा बंद करने के बाद स्थान दर्ज नहीं किए जा सकते।')}
        confirmLabel={tr('End trip', 'यात्रा समाप्त करें')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
        variant="warning"
        isLoading={finish.isPending}
      />
    </>
  );
}
