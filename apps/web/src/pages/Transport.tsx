import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFConfirmDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  cn,
} from '@vidyafloww/ui';
import {
  ArrowDown,
  ArrowUp,
  Bus,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Table2,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import {
  buildDefaultMetaForRoute,
  DEFAULT_CAMPUS_CENTER,
  getRouteMeta,
  ROUTE_COLORS,
  type RouteStop,
  type TransportRouteMeta,
  type TransportRouteRow,
  type TransportRouteStatus,
  useTransportMetaMap,
} from '../lib/transportMeta';
import { RouteMapView } from '../components/transport/RouteMapView';

const ROUTES_URL = '/api/v1/operations/transport/routes/';
const PASSES_URL = '/api/v1/operations/transport/passes/';

interface PassesRoster {
  routes: { id: string; label: string; free: number }[];
  results: {
    id: string;
    route: string;
    admission_number: string;
    student_name: string;
    stop: string;
  }[];
}

const STATUS_BADGE: Record<TransportRouteStatus, 'success' | 'warning' | 'danger'> = {
  Active: 'success',
  Delayed: 'warning',
  Maintenance: 'danger',
};

export default function Transport() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const scope = [membership?.id, membership?.school_id, branch].join('/');
  return membership?.school_id ? (
    <TransportWorkspace key={scope} schoolId={membership.school_id} scope={scope} />
  ) : null;
}

function TransportWorkspace({ schoolId, scope }: { schoolId: string; scope: string }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();

  const [metaMap, saveRouteMeta, deleteRouteMeta] = useTransportMetaMap(schoolId);
  const [tab, setTab] = React.useState<'table' | 'map'>('table');
  const [search, setSearch] = React.useState('');
  const [mapRouteId, setMapRouteId] = React.useState<string | 'ALL'>('ALL');

  // Reused single drawer for Add / Edit Route + Stops + Student Passes
  const [isDrawerOpen, setIsDrawerOpen] = React.useState(false);
  const [editingRoute, setEditingRoute] = React.useState<TransportRouteRow | null>(null);
  const [routeForm, setRouteForm] = React.useState({
    route_code: '',
    route_name: '',
    vehicle_number: '',
    driver_name: '',
    driver_phone: '',
    capacity: '40',
    assigned_students_count: '0',
  });
  const [metaDraft, setMetaDraft] = React.useState<TransportRouteMeta>(() =>
    buildDefaultMetaForRoute('draft', 0),
  );
  const [passAdmNo, setPassAdmNo] = React.useState('');
  const [passStop, setPassStop] = React.useState('');
  const [formError, setFormError] = React.useState<string | null>(null);

  const [confirmState, setConfirmState] = React.useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  const routesKey = ['transport-routes', scope];
  const passesKey = ['transport-passes', scope];

  const routesQuery = useQuery({
    queryKey: routesKey,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      extractApiList<TransportRouteRow>(await apiClient.get(ROUTES_URL, { signal })),
  });

  const passesQuery = useQuery({
    queryKey: passesKey,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      (await apiClient.get<PassesRoster>(PASSES_URL, { signal })).data,
  });

  const routes = routesQuery.data ?? [];
  const passResults = passesQuery.data?.results ?? [];
  const availability = passesQuery.data?.routes ?? [];

  const saveRouteMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        route_code: routeForm.route_code.trim(),
        route_name: routeForm.route_name.trim(),
        vehicle_number: routeForm.vehicle_number.trim(),
        driver_name: routeForm.driver_name.trim(),
        driver_phone: routeForm.driver_phone.trim(),
        capacity: Math.max(1, Number(routeForm.capacity) || 40),
        assigned_students_count: Math.max(0, Number(routeForm.assigned_students_count) || 0),
      };
      if (editingRoute) {
        const res = await apiClient.patch<{ data?: TransportRouteRow }>(
          `${ROUTES_URL}${editingRoute.id}/`,
          payload,
        );
        return res.data?.data ?? { ...editingRoute, ...payload };
      }
      const res = await apiClient.post<{ data?: TransportRouteRow }>(ROUTES_URL, payload);
      return res.data?.data ?? null;
    },
    onSuccess: async (saved) => {
      if (saved?.id) {
        saveRouteMeta(saved.id, metaDraft);
      }
      setFormError(null);
      setIsDrawerOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: routesKey }),
        queryClient.invalidateQueries({ queryKey: passesKey }),
      ]);
      toast.success(
        editingRoute
          ? t('Route updated', 'मार्ग अपडेट हो गया')
          : t('Route created', 'नया मार्ग जोड़ा गया'),
      );
    },
    onError: () => {
      setFormError(
        t(
          'Could not save route. Check capacity, reserved seats, and unique fields.',
          'मार्ग सेव नहीं हो सका। सीट क्षमता और विवरण जाँचें।',
        ),
      );
    },
  });

  const deleteRouteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`${ROUTES_URL}${id}/`);
      return id;
    },
    onSuccess: async (id) => {
      deleteRouteMeta(id);
      setConfirmState(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: routesKey }),
        queryClient.invalidateQueries({ queryKey: passesKey }),
      ]);
      toast.success(t('Route deleted', 'मार्ग हटा दिया गया'));
    },
    onError: () => {
      setConfirmState(null);
      toast.error(
        t(
          'Cannot delete a route that still has active student passes.',
          'सक्रिय छात्र पास वाले मार्ग को हटाया नहीं जा सकता।',
        ),
      );
    },
  });

  const passMutation = useMutation({
    mutationFn: async ({ releaseId }: { releaseId?: string }) => {
      if (releaseId) {
        await apiClient.delete(`${PASSES_URL}${releaseId}/`);
      } else if (editingRoute) {
        await apiClient.post(PASSES_URL, {
          route: editingRoute.id,
          admission_number: passAdmNo.trim(),
          stop: passStop.trim(),
        });
      }
    },
    onSuccess: async (_d, vars) => {
      if (!vars.releaseId) {
        setPassAdmNo('');
        setPassStop('');
      }
      setConfirmState(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: passesKey }),
        queryClient.invalidateQueries({ queryKey: routesKey }),
      ]);
      toast.success(
        vars.releaseId
          ? t('Seat released', 'सीट खाली की गई')
          : t('Transport pass issued', 'परिवहन पास जारी हुआ'),
      );
    },
    onError: () => {
      setConfirmState(null);
      toast.error(
        t(
          'Pass action failed. Check admission number, existing pass, and free seats.',
          'पास जारी नहीं हो सका। प्रवेश क्रमांक और खाली सीटें जाँचें।',
        ),
      );
    },
  });

  const openAddDrawer = () => {
    setEditingRoute(null);
    setFormError(null);
    setRouteForm({
      route_code: `RT-${String(routes.length + 1).padStart(2, '0')}`,
      route_name: '',
      vehicle_number: '',
      driver_name: '',
      driver_phone: '',
      capacity: '40',
      assigned_students_count: '0',
    });
    setMetaDraft(buildDefaultMetaForRoute(`draft-${Date.now()}`, routes.length));
    setPassAdmNo('');
    setPassStop('');
    setIsDrawerOpen(true);
  };

  const openEditDrawer = (route: TransportRouteRow) => {
    const idx = routes.findIndex((r) => r.id === route.id);
    setEditingRoute(route);
    setFormError(null);
    setRouteForm({
      route_code: route.route_code,
      route_name: route.route_name,
      vehicle_number: route.vehicle_number,
      driver_name: route.driver_name,
      driver_phone: route.driver_phone,
      capacity: String(route.capacity),
      assigned_students_count: String(route.assigned_students_count),
    });
    const m = getRouteMeta(metaMap, route.id, idx);
    setMetaDraft({ ...m, stops: m.stops.map((s) => ({ ...s })) });
    setPassAdmNo('');
    setPassStop(m.stops[0]?.name || '');
    setIsDrawerOpen(true);
  };

  const addStop = () => {
    const last = metaDraft.stops[metaDraft.stops.length - 1];
    const nextStop: RouteStop = {
      id: `stop-${Date.now()}`,
      name: `Stop ${metaDraft.stops.length + 1}`,
      morningTime: '07:15',
      afternoonTime: '14:30',
      lat: Number(((last?.lat ?? DEFAULT_CAMPUS_CENTER.lat) + 0.005).toFixed(5)),
      lng: Number(((last?.lng ?? DEFAULT_CAMPUS_CENTER.lng) + 0.005).toFixed(5)),
    };
    setMetaDraft((prev) => ({ ...prev, stops: [...prev.stops, nextStop] }));
  };

  const updateStop = (id: string, patch: Partial<RouteStop>) => {
    setMetaDraft((prev) => ({
      ...prev,
      stops: prev.stops.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const moveStop = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= metaDraft.stops.length) return;
    setMetaDraft((prev) => {
      const next = [...prev.stops];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...prev, stops: next };
    });
  };

  const filteredRoutes = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return routes;
    return routes.filter((r) =>
      [r.route_code, r.route_name, r.vehicle_number, r.driver_name, r.driver_phone]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [routes, search]);

  const editingPasses = editingRoute
    ? passResults.filter((p) => p.route === editingRoute.id)
    : [];
  const editingFreeSeats = editingRoute
    ? availability.find((a) => a.id === editingRoute.id)?.free ?? 0
    : 0;

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Unified Two-View Toolbar */}
      <VFPageToolbar>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex h-8 items-center gap-0.5 rounded-[4px] border border-border/80 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setTab('table')}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded-[3px] px-3 text-xs font-bold cursor-pointer whitespace-nowrap',
                tab === 'table'
                  ? 'bg-white text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span>{t('Routes & Vehicles', 'मार्ग व वाहन')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('map')}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded-[3px] px-3 text-xs font-bold cursor-pointer whitespace-nowrap',
                tab === 'map'
                  ? 'bg-white text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <MapPin className="h-3.5 w-3.5" />
              <span>{t('Map View', 'मैप व्यू')}</span>
            </button>
          </div>

          {tab === 'table' && (
            <VFSearchBar
              value={search}
              onChange={(v) => setSearch(v)}
              onSearch={(v) => setSearch(v)}
              placeholder={t('Search route, vehicle, driver...', 'मार्ग, वाहन या चालक खोजें...')}
              className="w-52 sm:w-64"
            />
          )}
        </div>

        <VFButton
          size="sm"
          className="h-8 rounded-[4px] font-bold"
          leftIcon={<Plus className="h-3.5 w-3.5" />}
          onClick={openAddDrawer}
        >
          {t('Add Route', 'नया मार्ग')}
        </VFButton>
      </VFPageToolbar>

      {/* VIEW 1: TABLE FORMAT */}
      {tab === 'table' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {routesQuery.isPending ? (
            <div className="rounded-[4px] border border-border bg-white p-4">
              <VFLoadingTable rows={5} cols={7} />
            </div>
          ) : filteredRoutes.length === 0 ? (
            <div className="rounded-[4px] border border-border bg-white p-8">
              <VFEmptyState
                icon={<Bus className="h-5 w-5" />}
                title={t('No routes found', 'कोई परिवहन मार्ग नहीं मिला')}
                description={t(
                  'Add a bus route with vehicle, driver, timings, and stops.',
                  'वाहन, चालक, समय और स्टॉप के साथ नया बस मार्ग जोड़ें।',
                )}
              />
            </div>
          ) : (
            <VFTable containerClassName="flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{t('Code', 'कोड')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Route', 'मार्ग')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Vehicle No.', 'वाहन संख्या')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Driver & Phone', 'चालक व फ़ोन')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Timing', 'समय')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Stops', 'स्टॉप')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Seats', 'सीटें')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell className="text-right">{t('Actions', 'कार्य')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {filteredRoutes.map((route) => {
                  const idx = routes.findIndex((r) => r.id === route.id);
                  const meta = getRouteMeta(metaMap, route.id, idx);
                  const color = ROUTE_COLORS[idx % ROUTE_COLORS.length];
                  const passesCount = passResults.filter((p) => p.route === route.id).length;
                  const usedSeats = (route.assigned_students_count || 0) + passesCount;

                  return (
                    <VFTableRow key={route.id}>
                      <VFTableCell className="whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 font-mono font-bold text-foreground">
                          <span
                            className="h-2.5 w-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: color }}
                          />
                          {route.route_code}
                        </span>
                      </VFTableCell>
                      <VFTableCell className="font-bold text-foreground">
                        {route.route_name}
                      </VFTableCell>
                      <VFTableCell className="font-mono text-foreground whitespace-nowrap">
                        {route.vehicle_number}
                      </VFTableCell>
                      <VFTableCell className="whitespace-nowrap">
                        <p className="font-semibold text-foreground">{route.driver_name}</p>
                        {route.driver_phone && (
                          <a
                            href={`tel:${route.driver_phone}`}
                            className="inline-flex items-center gap-1 text-[11px] font-mono text-primary hover:underline"
                          >
                            <Phone className="h-3 w-3" />
                            {route.driver_phone}
                          </a>
                        )}
                      </VFTableCell>
                      <VFTableCell className="font-mono text-xs text-muted-foreground whitespace-nowrap">
                        <div>AM {meta.morningDeparture}</div>
                        <div>PM {meta.afternoonDeparture}</div>
                      </VFTableCell>
                      <VFTableCell className="font-mono font-semibold text-foreground whitespace-nowrap">
                        {meta.stops.length}
                      </VFTableCell>
                      <VFTableCell className="font-mono font-semibold text-foreground whitespace-nowrap">
                        {usedSeats} / {route.capacity}
                      </VFTableCell>
                      <VFTableCell className="whitespace-nowrap">
                        <VFBadge variant={STATUS_BADGE[meta.status]} className="rounded-[3px] text-[10px]">
                          {meta.status}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <VFButton
                            size="icon"
                            variant="outline"
                            className="h-7 w-7 rounded-[4px]"
                            title={t('View / Edit Route', 'मार्ग देखें / बदलें')}
                            onClick={() => openEditDrawer(route)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </VFButton>
                          <VFButton
                            size="icon"
                            variant="outline"
                            className="h-7 w-7 rounded-[4px]"
                            title={t('View on Map', 'मैप पर देखें')}
                            onClick={() => {
                              setMapRouteId(route.id);
                              setTab('map');
                            }}
                          >
                            <MapPin className="h-3.5 w-3.5" />
                          </VFButton>
                          <VFButton
                            size="icon"
                            variant="outline"
                            className="h-7 w-7 rounded-[4px] text-destructive"
                            title={t('Delete Route', 'मार्ग हटाएँ')}
                            onClick={() =>
                              setConfirmState({
                                title: t('Delete Transport Route?', 'परिवहन मार्ग हटाएँ?'),
                                description: `${route.route_code} · ${route.route_name}`,
                                confirmLabel: t('Delete', 'हटाएँ'),
                                onConfirm: () => deleteRouteMutation.mutate(route.id),
                              })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </VFButton>
                        </div>
                      </VFTableCell>
                    </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
          )}
        </div>
      )}

      {/* VIEW 2: OPENSTREETMAP ROUTE MAP */}
      {tab === 'map' && (
        <RouteMapView
          routes={routes}
          metaMap={metaMap}
          selectedRouteId={mapRouteId}
          onSelectRoute={setMapRouteId}
          onEditRoute={openEditDrawer}
          onSaveMeta={saveRouteMeta}
        />
      )}

      {/* REUSED DRAWER: ADD / EDIT ROUTE + STOPS + STUDENT PASSES */}
      <VFDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title={
          editingRoute
            ? `${editingRoute.route_code} — ${editingRoute.route_name}`
            : t('Add Transport Route', 'नया परिवहन मार्ग जोड़ें')
        }
        description={t(
          'Manage vehicle, driver, timings, ordered stops, and student passes.',
          'वाहन, चालक, समय, स्टॉप क्रम और छात्र पास प्रबंधित करें।',
        )}
        className="max-w-2xl"
        bodyClassName="p-5 bg-slate-50/40"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              onClick={() => setIsDrawerOpen(false)}
            >
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              type="submit"
              form="transport-route-form"
              className="rounded-[4px] font-bold"
              disabled={saveRouteMutation.isPending}
            >
              {saveRouteMutation.isPending
                ? t('Saving...', 'सेव हो रहा है...')
                : t('Save Route', 'मार्ग सेव करें')}
            </VFButton>
          </div>
        }
      >
        <form
          id="transport-route-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!routeForm.route_code.trim() || !routeForm.route_name.trim()) {
              setFormError(t('Route code and name are required.', 'मार्ग कोड और नाम आवश्यक हैं।'));
              return;
            }
            saveRouteMutation.mutate();
          }}
          className="space-y-4"
        >
          {formError && (
            <div className="p-3 rounded-[4px] border border-destructive/30 bg-destructive/10 text-xs text-destructive">
              {formError}
            </div>
          )}

          {/* Vehicle & Driver */}
          <div className="rounded-[4px] border border-border bg-white p-4 space-y-3">
            <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
              {t('Vehicle, Driver & Timing', 'वाहन, चालक एवं समय')}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <VFInput
                label={t('Route Code *', 'मार्ग कोड *')}
                value={routeForm.route_code}
                onChange={(e) => setRouteForm((p) => ({ ...p, route_code: e.target.value }))}
                className="font-mono"
              />
              <VFInput
                label={t('Route Name *', 'मार्ग का नाम *')}
                value={routeForm.route_name}
                onChange={(e) => setRouteForm((p) => ({ ...p, route_name: e.target.value }))}
              />
              <VFInput
                label={t('Vehicle Number', 'वाहन संख्या')}
                value={routeForm.vehicle_number}
                onChange={(e) => setRouteForm((p) => ({ ...p, vehicle_number: e.target.value }))}
                placeholder="DL-01-PC-4021"
                className="font-mono"
              />
              <VFSelect
                label={t('Status', 'स्थिति')}
                value={metaDraft.status}
                onChange={(e) =>
                  setMetaDraft((p) => ({ ...p, status: String(e.target.value) as TransportRouteStatus }))
                }
                options={[
                  { value: 'Active', label: t('Active', 'सक्रिय') },
                  { value: 'Delayed', label: t('Delayed', 'विलंबित') },
                  { value: 'Maintenance', label: t('Maintenance', 'मरम्मत') },
                ]}
              />
              <VFInput
                label={t('Driver Name', 'चालक का नाम')}
                value={routeForm.driver_name}
                onChange={(e) => setRouteForm((p) => ({ ...p, driver_name: e.target.value }))}
              />
              <VFInput
                label={t('Driver Phone', 'चालक फ़ोन')}
                type="tel"
                value={routeForm.driver_phone}
                onChange={(e) => setRouteForm((p) => ({ ...p, driver_phone: e.target.value }))}
                className="font-mono"
              />
              <VFInput
                label={t('Morning Departure', 'सुबह प्रस्थान')}
                type="time"
                value={metaDraft.morningDeparture}
                onChange={(e) => setMetaDraft((p) => ({ ...p, morningDeparture: e.target.value }))}
              />
              <VFInput
                label={t('Afternoon Departure', 'दोपहर प्रस्थान')}
                type="time"
                value={metaDraft.afternoonDeparture}
                onChange={(e) => setMetaDraft((p) => ({ ...p, afternoonDeparture: e.target.value }))}
              />
              <VFInput
                label={t('Total Seat Capacity', 'कुल सीटें')}
                type="number"
                value={routeForm.capacity}
                onChange={(e) => setRouteForm((p) => ({ ...p, capacity: e.target.value }))}
              />
              <VFInput
                label={t('Other Reserved Seats', 'अन्य आरक्षित सीटें')}
                type="number"
                value={routeForm.assigned_students_count}
                onChange={(e) =>
                  setRouteForm((p) => ({ ...p, assigned_students_count: e.target.value }))
                }
              />
            </div>
          </div>

          {/* Ordered Stops Editor */}
          <div className="rounded-[4px] border border-border bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
                {t('Route Stops & Timings', 'स्टॉप क्रम व समय')} ({metaDraft.stops.length})
              </p>
              <VFButton
                type="button"
                size="sm"
                variant="outline"
                className="h-7 rounded-[3px] text-[11px] font-bold"
                leftIcon={<Plus className="h-3 w-3" />}
                onClick={addStop}
              >
                {t('Add Stop', 'स्टॉप जोड़ें')}
              </VFButton>
            </div>

            <div className="space-y-2">
              {metaDraft.stops.map((st, idx) => (
                <div
                  key={st.id}
                  className="p-2.5 rounded-[4px] border border-border bg-slate-50/60 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="h-5 w-5 rounded-[3px] bg-slate-900 text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <VFInput
                      value={st.name}
                      onChange={(e) => updateStop(st.id, { name: e.target.value })}
                      placeholder={t('Stop name', 'स्टॉप नाम')}
                      className="h-8 text-xs font-semibold flex-1"
                    />
                    <VFButton
                      type="button"
                      size="icon"
                      variant="outline"
                      className="h-7 w-7 rounded-[3px]"
                      disabled={idx === 0}
                      onClick={() => moveStop(idx, -1)}
                    >
                      <ArrowUp className="h-3 w-3" />
                    </VFButton>
                    <VFButton
                      type="button"
                      size="icon"
                      variant="outline"
                      className="h-7 w-7 rounded-[3px]"
                      disabled={idx === metaDraft.stops.length - 1}
                      onClick={() => moveStop(idx, 1)}
                    >
                      <ArrowDown className="h-3 w-3" />
                    </VFButton>
                    <VFButton
                      type="button"
                      size="icon"
                      variant="outline"
                      className="h-7 w-7 rounded-[3px] text-destructive"
                      onClick={() =>
                        setMetaDraft((p) => ({
                          ...p,
                          stops: p.stops.filter((x) => x.id !== st.id),
                        }))
                      }
                    >
                      <Trash2 className="h-3 w-3" />
                    </VFButton>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pl-7">
                    <VFInput
                      type="time"
                      label={t('AM Pickup', 'सुबह')}
                      value={st.morningTime}
                      onChange={(e) => updateStop(st.id, { morningTime: e.target.value })}
                      className="h-7 text-[11px] font-mono"
                    />
                    <VFInput
                      type="time"
                      label={t('PM Drop', 'दोपहर')}
                      value={st.afternoonTime}
                      onChange={(e) => updateStop(st.id, { afternoonTime: e.target.value })}
                      className="h-7 text-[11px] font-mono"
                    />
                    <VFInput
                      type="number"
                      step="0.0001"
                      label="Lat"
                      value={String(st.lat)}
                      onChange={(e) => updateStop(st.id, { lat: Number(e.target.value) || 0 })}
                      className="h-7 text-[11px] font-mono"
                    />
                    <VFInput
                      type="number"
                      step="0.0001"
                      label="Lng"
                      value={String(st.lng)}
                      onChange={(e) => updateStop(st.id, { lng: Number(e.target.value) || 0 })}
                      className="h-7 text-[11px] font-mono"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Student Passes (live backend for existing route) */}
          {editingRoute && (
            <div className="rounded-[4px] border border-border bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
                  {t('Student Passes', 'छात्र पास')} ({editingPasses.length})
                </p>
                <VFBadge variant={editingFreeSeats > 0 ? 'success' : 'danger'} className="rounded-[3px] text-[10px]">
                  {editingFreeSeats} {t('seats free', 'सीट खाली')}
                </VFBadge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                <div className="sm:col-span-4">
                  <VFInput
                    label={t('Admission No.', 'प्रवेश क्र.')}
                    value={passAdmNo}
                    onChange={(e) => setPassAdmNo(e.target.value)}
                    placeholder="ADM-2026-001"
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-5">
                  <VFInput
                    label={t('Stop', 'स्टॉप')}
                    value={passStop}
                    onChange={(e) => setPassStop(e.target.value)}
                    placeholder={metaDraft.stops[0]?.name || 'Campus Gate'}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="sm:col-span-3">
                  <VFButton
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full h-8 rounded-[4px] text-xs font-bold"
                    disabled={passMutation.isPending || !passAdmNo.trim() || !passStop.trim() || editingFreeSeats <= 0}
                    onClick={() => passMutation.mutate({})}
                  >
                    {t('Issue Pass', 'पास जारी')}
                  </VFButton>
                </div>
              </div>

              {editingPasses.length > 0 && (
                <div className="divide-y divide-border border border-border rounded-[4px] text-xs">
                  {editingPasses.map((p) => (
                    <div key={p.id} className="px-3 py-2 flex items-center justify-between gap-2">
                      <span className="truncate">
                        <strong className="font-mono">{p.admission_number}</strong> · {p.student_name} ·{' '}
                        <span className="text-muted-foreground">{p.stop}</span>
                      </span>
                      <VFButton
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-6 rounded-[3px] text-[10px] text-destructive"
                        onClick={() =>
                          setConfirmState({
                            title: t('Release Transport Pass?', 'परिवहन पास रद्द करें?'),
                            description: `${p.student_name} (${p.admission_number})`,
                            confirmLabel: t('Release', 'रद्द करें'),
                            onConfirm: () => passMutation.mutate({ releaseId: p.id }),
                          })
                        }
                      >
                        {t('Release', 'हटाएँ')}
                      </VFButton>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </form>
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || t('Confirm', 'पुष्टि करें')}
        cancelLabel={t('Cancel', 'रद्द करें')}
        variant="danger"
        onConfirm={() => confirmState?.onConfirm()}
      />
    </VFPageContainer>
  );
}
