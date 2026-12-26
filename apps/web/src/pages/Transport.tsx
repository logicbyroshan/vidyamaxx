import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFConfirmDialog,
  VFDataTable,
  VFDrawer,
  VFInput,
  VFPageContainer,
  VFPageToolbar,
  VFSelect,
  VFTabs,
} from '@vidyafloww/ui';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  MapPin,
  History,
  Pencil,
  Phone,
  Plus,
  Table2,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import {
  ROUTE_COLORS,
  type RouteStop,
  type TransportRouteMeta,
  type TransportRouteRow,
  type TransportRouteStatus,
} from '../lib/transportMeta';
import { RouteMapView } from '../components/transport/RouteMapView';
import { TripHistory } from '../components/transport/TripHistory';
import {
  BusIssueDrawer,
  RouteRidersDrawer,
  TransportOverviewView,
  TransportPassesView,
  TransportReportsView,
  type TransportView,
} from '../components/transport/TransportSubViews';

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

function createEmptyRouteMeta(): TransportRouteMeta {
  return {
    morningDeparture: '',
    afternoonDeparture: '',
    status: 'Active',
    notes: '',
    stops: [],
  };
}

export default function Transport({
  activeView: controlledView,
  onNavigateView,
}: {
  activeView?: TransportView;
  onNavigateView?: (view: TransportView) => void;
} = {}) {
  const membership = useGlobalStore((s) => s.activeMembership);
  const activeSchoolId = useGlobalStore((s) => s.currentUser?.active_school_id);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const schoolId = membership?.school_id || activeSchoolId;
  const scope = [membership?.id, schoolId, branch].join('/');
  return schoolId ? (
    <TransportWorkspace key={scope} scope={scope} controlledView={controlledView} onNavigateView={onNavigateView} />
  ) : null;
}

function TransportWorkspace({
  scope,
  controlledView,
  onNavigateView,
}: {
  scope: string;
  controlledView?: TransportView;
  onNavigateView?: (view: TransportView) => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();

  const [localView, setLocalView] = React.useState<TransportView>('overview');
  const activeView: TransportView = controlledView ?? localView;
  const navigateTransportView = (view: TransportView) => {
    if (onNavigateView) onNavigateView(view);
    else setLocalView(view);
  };
  const tab: 'table' | 'map' | 'trips' =
    activeView === 'map' ? 'map' : activeView === 'trips' ? 'trips' : 'table';
  const setTab = (next: 'table' | 'map' | 'trips') =>
    navigateTransportView(next === 'table' ? 'routes' : next);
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
    createEmptyRouteMeta(),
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
  const [ridersRoute, setRidersRoute] = React.useState<TransportRouteRow | null>(null);
  const [issueRoute, setIssueRoute] = React.useState<TransportRouteRow | null>(null);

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
  const metaMap = React.useMemo(() => Object.fromEntries(
    (routesQuery.data ?? []).map((route) => [
      route.id, { ...createEmptyRouteMeta(), ...route.route_details },
    ]),
  ), [routesQuery.data]);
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
        route_details: metaDraft,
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
    onSuccess: async () => {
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
    onSuccess: async () => {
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
    mutationFn: async (vars: { releaseId?: string; routeId?: string; admissionNo?: string; stop?: string }) => {
      if (vars.releaseId) {
        await apiClient.delete(`${PASSES_URL}${vars.releaseId}/`);
      } else {
        const targetRouteId = vars.routeId || editingRoute?.id;
        if (!targetRouteId) return;
        await apiClient.post(PASSES_URL, {
          route: targetRouteId,
          admission_number: (vars.admissionNo ?? passAdmNo).trim(),
          stop: (vars.stop ?? passStop).trim(),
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
    setMetaDraft(createEmptyRouteMeta());
    setPassAdmNo('');
    setPassStop('');
    setIsDrawerOpen(true);
  };

  const openEditDrawer = (route: TransportRouteRow) => {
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
    const m = metaMap[route.id] ?? createEmptyRouteMeta();
    setMetaDraft({ ...m, stops: m.stops.map((s) => ({ ...s })) });
    setPassAdmNo('');
    setPassStop(m.stops[0]?.name || '');
    setIsDrawerOpen(true);
  };

  const addStop = () => {
    const nextStop: RouteStop = {
      id: `stop-${Date.now()}`,
      name: '',
      morningTime: '',
      afternoonTime: '',
      lat: Number.NaN,
      lng: Number.NaN,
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

  const filteredRoutes = routes;

  // Prevent RouteMapView from falling back to fabricated default stops/timings
  const safeMapMeta = React.useMemo(() => {
    const out: Record<string, TransportRouteMeta> = { ...metaMap };
    routes.forEach((r) => {
      if (!out[r.id]) {
        out[r.id] = createEmptyRouteMeta();
      }
    });
    return out;
  }, [metaMap, routes]);

  const mapSelectedRoute =
    mapRouteId === 'ALL' ? null : routes.find((r) => r.id === mapRouteId) ?? null;
  const mapHasStops =
    mapRouteId === 'ALL'
      ? routes.some((r) => (safeMapMeta[r.id]?.stops.length ?? 0) > 0)
      : (safeMapMeta[mapRouteId]?.stops.length ?? 0) > 0;

  const editingPasses = editingRoute
    ? passResults.filter((p) => p.route === editingRoute.id)
    : [];
  const editingFreeSeats = editingRoute
    ? availability.find((a) => a.id === editingRoute.id)?.free ?? 0
    : 0;

  // Separate, crisp columns — extra columns live neatly in the Columns checkbox toggle
  const routeColumns = [
    {
      header: t('Code', 'कोड'),
      accessorKey: 'route_code',
      cell: (route: TransportRouteRow) => {
        const idx = routes.findIndex((r) => r.id === route.id);
        const color = ROUTE_COLORS[idx % ROUTE_COLORS.length];
        return (
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
            <span className="h-2.5 w-2.5 rounded-[2px] shrink-0" style={{ backgroundColor: color }} />
            {route.route_code}
          </span>
        );
      },
    },
    {
      header: t('Route', 'मार्ग'),
      accessorKey: 'route_name',
      cell: (route: TransportRouteRow) => (
        <button
          type="button"
          onClick={() => openEditDrawer(route)}
          className="text-left text-xs font-semibold text-slate-900 hover:underline cursor-pointer truncate max-w-[200px] block"
        >
          {route.route_name}
        </button>
      ),
    },
    {
      header: t('Vehicle No.', 'वाहन संख्या'),
      accessorKey: 'vehicle_number',
      cell: (route: TransportRouteRow) => (
        <span className="font-mono text-xs text-slate-700 whitespace-nowrap">{route.vehicle_number}</span>
      ),
    },
    {
      header: t('Driver Name', 'चालक का नाम'),
      accessorKey: 'driver_name',
      cell: (route: TransportRouteRow) => (
        <span className="text-xs font-medium text-slate-800 whitespace-nowrap">{route.driver_name}</span>
      ),
    },
    {
      header: t('Driver Phone', 'चालक फ़ोन'),
      accessorKey: 'driver_phone',
      defaultVisible: false,
      cell: (route: TransportRouteRow) =>
        route.driver_phone ? (
          <a
            href={`tel:${route.driver_phone}`}
            className="inline-flex items-center gap-1 text-xs font-mono text-primary hover:underline whitespace-nowrap"
          >
            <Phone className="h-3 w-3" />
            {route.driver_phone}
          </a>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      header: t('AM Departure', 'सुबह प्रस्थान'),
      accessorKey: 'morningDeparture',
      sortable: false,
      align: 'center' as const,
      cell: (route: TransportRouteRow) => {
        const meta = metaMap[route.id];
        return (
          <span className="font-mono text-xs text-slate-700">
            {meta?.morningDeparture || '—'}
          </span>
        );
      },
    },
    {
      header: t('PM Departure', 'दोपहर प्रस्थान'),
      accessorKey: 'afternoonDeparture',
      sortable: false,
      align: 'center' as const,
      defaultVisible: false,
      cell: (route: TransportRouteRow) => {
        const meta = metaMap[route.id];
        return (
          <span className="font-mono text-xs text-slate-700">
            {meta?.afternoonDeparture || '—'}
          </span>
        );
      },
    },
    {
      header: t('Stops', 'स्टॉप'),
      accessorKey: 'stops',
      align: 'center' as const,
      sortable: false,
      defaultVisible: false,
      cell: (route: TransportRouteRow) => {
        const meta = metaMap[route.id];
        return (
          <span className="font-mono text-xs text-slate-700">
            {meta?.stops.length ?? 0}
          </span>
        );
      },
    },
    {
      header: t('Seats', 'सीटें'),
      accessorKey: 'capacity',
      align: 'center' as const,
      cell: (route: TransportRouteRow) => {
        const passesCount = passResults.filter((p) => p.route === route.id).length;
        const usedSeats = (route.assigned_students_count || 0) + passesCount;
        return (
          <span className="font-mono text-xs text-slate-700 whitespace-nowrap">
            {usedSeats} / {route.capacity}
          </span>
        );
      },
    },
    {
      header: t('Status', 'स्थिति'),
      accessorKey: 'status',
      align: 'center' as const,
      sortable: false,
      cell: (route: TransportRouteRow) => {
        const meta = metaMap[route.id];
        if (!meta?.status) {
          return <span className="text-xs text-slate-400">—</span>;
        }
        return (
          <VFBadge variant={STATUS_BADGE[meta.status]}>
            {meta.status}
          </VFBadge>
        );
      },
    },
    {
      header: t('Action', 'कार्य'),
      accessorKey: 'action',
      align: 'center' as const,
      sortable: false,
      cell: (route: TransportRouteRow) => (
        <div className="inline-flex items-center gap-1">
          <VFButton
            size="icon"
            variant="outline"
            className="h-7 w-7 rounded-[4px]"
            title={t('View Riders on Bus', 'इस बस के छात्र देखें')}
            onClick={() => setRidersRoute(route)}
          >
            <Users className="h-3.5 w-3.5" />
          </VFButton>
          <VFButton
            size="icon"
            variant={metaMap[route.id]?.status && metaMap[route.id].status !== 'Active' ? 'warning' : 'outline'}
            className="h-7 w-7 rounded-[4px]"
            title={t('Report Delay / Replacement Bus', 'देरी / नई बस / अलर्ट')}
            onClick={() => setIssueRoute(route)}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
          </VFButton>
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
      ),
    },
  ];

  const viewSwitcher = (
    <VFTabs
      variant="pills"
      activeTabId={tab}
      onTabChange={(id) => setTab(id as 'table' | 'map' | 'trips')}
      items={[
        {
          id: 'table',
          label: t('Routes & Vehicles', 'मार्ग व वाहन'),
          icon: <Table2 className="h-3.5 w-3.5" />,
        },
        {
          id: 'map',
          label: t('Map View', 'मैप व्यू'),
          icon: <MapPin className="h-3.5 w-3.5" />,
        },
        {
          id: 'trips',
          label: t('Trips', 'यात्राएँ'),
          icon: <History className="h-3.5 w-3.5" />,
        },
      ]}
    />
  );

  return (
    <VFPageContainer className="overflow-hidden">
      {/* VIEW 0: OVERVIEW */}
      {activeView === 'overview' && (
        <TransportOverviewView
          routes={routes}
          passes={passResults}
          metaMap={metaMap}
          isLoading={routesQuery.isPending}
          onNavigateView={navigateTransportView}
          onAddRoute={openAddDrawer}
          onOpenRoute={(route) => openEditDrawer(route)}
          onOpenRiders={(route) => setRidersRoute(route)}
          onReportIssue={(route) => setIssueRoute(route)}
        />
      )}

      {/* VIEW 0B: STUDENT BUS PASSES */}
      {activeView === 'passes' && (
        <TransportPassesView
          routes={routes}
          passes={passResults}
          metaMap={metaMap}
          availability={availability}
          isPending={passMutation.isPending}
          onIssuePass={(routeId, admissionNo, stop) =>
            passMutation.mutate({ routeId, admissionNo, stop })
          }
          onReleasePass={(p) =>
            setConfirmState({
              title: t('Release Bus Pass?', 'बस पास रद्द करें?'),
              description: `${p.student_name} (${p.admission_number})`,
              confirmLabel: t('Release', 'सीट खाली करें'),
              onConfirm: () => passMutation.mutate({ releaseId: p.id }),
            })
          }
          onReportIssue={(route) => setIssueRoute(route)}
        />
      )}

      {/* VIEW 0C: REPORTS */}
      {activeView === 'reports' && (
        <TransportReportsView routes={routes} passes={passResults} metaMap={metaMap} />
      )}

      {/* VIEW 1: CLEAN STUDENTS-STYLE VFDataTable */}
      {activeView === 'routes' && (
        <VFDataTable
          columns={routeColumns}
          data={filteredRoutes}
          isLoading={routesQuery.isPending}
          filterPlaceholder={t('Search route, vehicle, driver...', 'मार्ग, वाहन या चालक खोजें...')}
          rightActions={
            <VFButton
              size="sm"
              className="h-8 rounded-[4px] font-bold"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={openAddDrawer}
            >
              {t('Add Route', 'नया मार्ग')}
            </VFButton>
          }
        />
      )}

      {/* VIEW 2: ROAD-FOLLOWING ROUTE MAP */}
      {activeView === 'map' && (
        <>
          <VFPageToolbar>
            {viewSwitcher}
            <VFButton
              size="sm"
              className="h-8 rounded-[4px] font-bold"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={openAddDrawer}
            >
              {t('Add Route', 'नया मार्ग')}
            </VFButton>
          </VFPageToolbar>
          {routes.length > 0 && !mapHasStops && (
            <div className="mb-2 flex items-center justify-between gap-3 rounded-[4px] border border-border bg-slate-50 px-3 py-2 text-xs text-muted-foreground">
              <span>
                {mapSelectedRoute
                  ? t(
                      'No stops or coordinates are configured for this route yet.',
                      'इस मार्ग के लिए अभी कोई स्टॉप या निर्देशांक कॉन्फ़िगर नहीं हैं।',
                    )
                  : t(
                      'No route stops or coordinates are configured yet. Edit a route to add stops and timings.',
                      'अभी कोई मार्ग स्टॉप या निर्देशांक कॉन्फ़िगर नहीं हैं। स्टॉप और समय जोड़ने के लिए किसी मार्ग को संपादित करें।',
                    )}
              </span>
              {mapSelectedRoute && (
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px] font-bold shrink-0"
                  onClick={() => openEditDrawer(mapSelectedRoute)}
                >
                  {t('Configure Stops', 'स्टॉप जोड़ें')}
                </VFButton>
              )}
            </div>
          )}
          <RouteMapView
            routes={routes}
            metaMap={safeMapMeta}
            selectedRouteId={mapRouteId}
            onSelectRoute={setMapRouteId}
            onEditRoute={openEditDrawer}
            onSaveMeta={async (id, details) => {
              await apiClient.patch(`${ROUTES_URL}${id}/`, { route_details: details });
              await queryClient.invalidateQueries({ queryKey: routesKey });
            }}
          />
        </>
      )}

      {activeView === 'trips' && <TripHistory routes={routes} scope={scope} switcher={viewSwitcher} />}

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
            const invalidStopIndex = metaDraft.stops.findIndex(
              (st) =>
                !st.name.trim() ||
                !Number.isFinite(st.lat) ||
                st.lat < -90 ||
                st.lat > 90 ||
                !Number.isFinite(st.lng) ||
                st.lng < -180 ||
                st.lng > 180,
            );
            if (invalidStopIndex !== -1) {
              setFormError(
                t(
                  `Stop ${invalidStopIndex + 1} needs a name and valid latitude/longitude coordinates.`,
                  `स्टॉप ${invalidStopIndex + 1} के लिए नाम और मान्य अक्षांश/देशांतर आवश्यक हैं।`,
                ),
              );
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
                className="h-8 rounded-[4px] font-bold"
                leftIcon={<Plus className="h-3 w-3" />}
                onClick={addStop}
              >
                {t('Add Stop', 'स्टॉप जोड़ें')}
              </VFButton>
            </div>

            <div className="space-y-2">
              {metaDraft.stops.length === 0 && (
                <div className="rounded-[4px] border border-dashed border-border bg-slate-50/60 px-3 py-4 text-center text-xs text-muted-foreground">
                  {t(
                    'No stops configured yet. Click "Add Stop" to enter real stop names, timings, and coordinates.',
                    'अभी कोई स्टॉप जोड़ा नहीं गया है। वास्तविक स्टॉप नाम, समय और निर्देशांक दर्ज करने के लिए "स्टॉप जोड़ें" पर क्लिक करें।',
                  )}
                </div>
              )}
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
                      className="h-8 w-8 rounded-[4px]"
                      disabled={idx === 0}
                      onClick={() => moveStop(idx, -1)}
                    >
                      <ArrowUp className="h-3 w-3" />
                    </VFButton>
                    <VFButton
                      type="button"
                      size="icon"
                      variant="outline"
                      className="h-8 w-8 rounded-[4px]"
                      disabled={idx === metaDraft.stops.length - 1}
                      onClick={() => moveStop(idx, 1)}
                    >
                      <ArrowDown className="h-3 w-3" />
                    </VFButton>
                    <VFButton
                      type="button"
                      size="icon"
                      variant="outline"
                      className="h-8 w-8 rounded-[4px] text-destructive"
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
                      className="h-8 text-xs font-mono"
                    />
                    <VFInput
                      type="time"
                      label={t('PM Drop', 'दोपहर')}
                      value={st.afternoonTime}
                      onChange={(e) => updateStop(st.id, { afternoonTime: e.target.value })}
                      className="h-8 text-xs font-mono"
                    />
                    <VFInput
                      type="number"
                      step="0.0001"
                      label="Lat"
                      value={Number.isFinite(st.lat) ? String(st.lat) : ''}
                      placeholder={t('Latitude', 'अक्षांश')}
                      onChange={(e) =>
                        updateStop(st.id, {
                          lat: e.target.value.trim() === '' ? Number.NaN : Number(e.target.value),
                        })
                      }
                      className="h-8 text-xs font-mono"
                    />
                    <VFInput
                      type="number"
                      step="0.0001"
                      label="Lng"
                      value={Number.isFinite(st.lng) ? String(st.lng) : ''}
                      placeholder={t('Longitude', 'देशांतर')}
                      onChange={(e) =>
                        updateStop(st.id, {
                          lng: e.target.value.trim() === '' ? Number.NaN : Number(e.target.value),
                        })
                      }
                      className="h-8 text-xs font-mono"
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
                <VFBadge variant={editingFreeSeats > 0 ? 'success' : 'danger'}>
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
                    placeholder={metaDraft.stops[0]?.name || t('Stop name', 'स्टॉप नाम')}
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
                        className="h-8 rounded-[4px] text-destructive"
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

      <RouteRidersDrawer
        route={ridersRoute}
        meta={ridersRoute ? metaMap[ridersRoute.id] : undefined}
        passes={passResults}
        onClose={() => setRidersRoute(null)}
        onReportIssue={(route) => setIssueRoute(route)}
        onReleasePass={(p) =>
          setConfirmState({
            title: t('Release Transport Pass?', 'परिवहन पास रद्द करें?'),
            description: `${p.student_name} (${p.admission_number})`,
            confirmLabel: t('Release', 'हटाएँ'),
            onConfirm: () => passMutation.mutate({ releaseId: p.id }),
          })
        }
      />

      <BusIssueDrawer
        route={issueRoute}
        meta={issueRoute ? metaMap[issueRoute.id] : undefined}
        ridersCount={issueRoute ? passResults.filter((p) => p.route === issueRoute.id).length : 0}
        onClose={() => setIssueRoute(null)}
        onSaveIncident={async ({ route, nextMeta, notifyParents, alertTitle, alertBody }) => {
          await apiClient.patch(`${ROUTES_URL}${route.id}/`, { route_details: nextMeta });
          await queryClient.invalidateQueries({ queryKey: routesKey });
          if (notifyParents) {
            const stamp = Date.now().toString().slice(-6);
            const codePart = route.route_code.replace(/[^A-Za-z0-9-]/g, '').slice(0, 20) || 'RT';
            const audience = `Bus ${codePart} Parents`.slice(0, 80);
            try {
              await apiClient.post('/api/v1/engagement/circulars/', {
                circular_number: `BUS-${codePart}-${stamp}`.slice(0, 50),
                title: alertTitle.slice(0, 200),
                audience,
                channel: 'In-App',
                message_body: alertBody,
                status: 'Published',
              });
            } catch {
              toast.warning(
                t(
                  'Route status saved, but the parent circular could not be published.',
                  'मार्ग स्थिति सेव हुई, लेकिन अभिभावक सूचना प्रकाशित नहीं हो सकी।',
                ),
              );
            }
          }
        }}
      />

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
