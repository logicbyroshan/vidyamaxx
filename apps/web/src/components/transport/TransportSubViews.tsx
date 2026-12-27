import * as React from 'react';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import { escapeHtml } from '@vidyafloww/utils';
import {
  AlertTriangle,
  Bell,
  Bus,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  MapPin,
  Plus,
  Printer,
  RefreshCw,
  Ticket,
  Trash2,
  Users,
} from 'lucide-react';
import { printHtmlViaIframe } from '../profile/types';
import { useTranslation } from '../../hooks/useTranslation';
import { confirmAction, showCompletionModal, showErrorModal } from '../../lib/actionModal';
import type { TransportRouteMeta, TransportRouteRow, TransportRouteStatus } from '../../lib/transportMeta';

export type TransportView = 'overview' | 'routes' | 'passes' | 'map' | 'trips' | 'reports';

export interface TransportPassRow {
  id: string;
  route: string;
  admission_number: string;
  student_name: string;
  stop: string;
}

const STATUS_BADGE: Record<TransportRouteStatus, 'success' | 'warning' | 'danger'> = {
  Active: 'success',
  Delayed: 'warning',
  Maintenance: 'danger',
};

const ISSUE_REASONS = [
  'Traffic Delay',
  'Mechanical Breakdown',
  'Flat Tire',
  'Weather / Heavy Rain',
  'Driver Unavailable',
  'Road Block / Diversion',
];

// 1. Transport Overview
export function TransportOverviewView({
  routes,
  passes,
  metaMap,
  isLoading,
  onNavigateView,
  onAddRoute,
  onOpenRoute,
  onOpenRiders,
  onReportIssue,
}: {
  routes: TransportRouteRow[];
  passes: TransportPassRow[];
  metaMap: Record<string, TransportRouteMeta>;
  isLoading?: boolean;
  onNavigateView: (view: TransportView) => void;
  onAddRoute: () => void;
  onOpenRoute: (route: TransportRouteRow) => void;
  onOpenRiders?: (route: TransportRouteRow) => void;
  onReportIssue?: (route: TransportRouteRow) => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [filter, setFilter] = React.useState<'all' | 'active' | 'delayed'>('all');

  const totalCapacity = routes.reduce((sum, r) => sum + (Number(r.capacity) || 0), 0);
  const totalAssigned = routes.reduce(
    (sum, r) => sum + (r.assigned_students_count || 0) + passes.filter((p) => p.route === r.id).length,
    0
  );
  const freeSeats = Math.max(0, totalCapacity - totalAssigned);

  const visibleRoutes = React.useMemo(() => {
    if (filter === 'active') return routes.filter((r) => (metaMap[r.id]?.status || 'Active') === 'Active');
    if (filter === 'delayed') return routes.filter((r) => (metaMap[r.id]?.status || 'Active') !== 'Active');
    return routes;
  }, [routes, metaMap, filter]);

  const activeCount = routes.filter((r) => (metaMap[r.id]?.status || 'Active') === 'Active').length;
  const issueCount = routes.length - activeCount;
  const pct = (val: number) => (totalCapacity > 0 ? Math.round((val / totalCapacity) * 100) : 0);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
        <VFStatCard title={hi ? 'कुल मार्ग' : 'Total Routes'} value={String(routes.length)} accentColor="blue" icon={<Bus className="h-[18px] w-[18px]" />} isLoading={isLoading} />
        <VFStatCard title={hi ? 'कुल क्षमता' : 'Total Seats'} value={String(totalCapacity)} accentColor="indigo" icon={<Users className="h-[18px] w-[18px]" />} isLoading={isLoading} />
        <VFStatCard title={hi ? 'आवंटित छात्र' : 'Assigned Riders'} value={String(totalAssigned)} accentColor="emerald" icon={<Ticket className="h-[18px] w-[18px]" />} isLoading={isLoading} />
        <VFStatCard
          title={issueCount > 0 ? (hi ? `अलर्ट (${issueCount} मार्ग)` : `Free Seats (${issueCount} alert)`) : hi ? 'खाली सीटें' : 'Free Seats'}
          value={String(freeSeats)}
          accentColor={issueCount > 0 ? 'rose' : 'amber'}
          icon={issueCount > 0 ? <AlertTriangle className="h-[18px] w-[18px]" /> : <CheckCircle2 className="h-[18px] w-[18px]" />}
          isLoading={isLoading}
        />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 overflow-hidden">
        <VFCard
          className="lg:col-span-8 min-h-0 h-full flex flex-col"
          title={hi ? 'बस मार्ग एवं छात्र विवरण' : 'Routes, Riders & Active Alerts'}
          actions={
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="inline-flex h-7 items-stretch rounded-[4px] border border-border overflow-hidden bg-white">
                {(['all', 'active', 'delayed'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilter(tab)}
                    className={cn(
                      'h-full px-2.5 inline-flex items-center text-[11px] font-bold transition-colors border-r last:border-r-0 border-border whitespace-nowrap',
                      filter === tab ? 'bg-secondary text-white' : 'bg-white text-slate-800 hover:bg-muted'
                    )}
                  >
                    {tab === 'all'
                      ? `${hi ? 'सभी' : 'All'} (${routes.length})`
                      : tab === 'active'
                      ? `${hi ? 'सक्रिय' : 'Active'} (${activeCount})`
                      : `${hi ? 'अलर्ट' : 'Alerts'} (${issueCount})`}
                  </button>
                ))}
              </div>
              <VFButton size="sm" onClick={() => onNavigateView('routes')}>
                {hi ? 'प्रबंधन' : 'Manage'}
              </VFButton>
            </div>
          }
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          {visibleRoutes.length === 0 ? (
            <div className="p-8 flex-1 flex items-center justify-center">
              <VFEmptyState
                compact
                icon={<Bus className="h-5 w-5" />}
                title={hi ? 'कोई परिवहन मार्ग नहीं मिला' : 'No transport routes yet'}
                description={hi ? 'पहला बस मार्ग जोड़ने के लिए Add Route दबाएँ।' : 'Add a bus route, vehicle, and driver to manage student transport.'}
                primaryAction={{ label: hi ? 'मार्ग जोड़ें' : 'Add Route', onClick: onAddRoute }}
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{hi ? 'मार्ग' : 'Route'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'वाहन / चालक' : 'Vehicle / Driver'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'छात्र' : 'Riders'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{hi ? 'त्वरित' : 'Action'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleRoutes.slice(0, 12).map((r) => {
                  const routePasses = passes.filter((p) => p.route === r.id);
                  const meta = metaMap[r.id];
                  const status = meta?.status || 'Active';
                  const hasReplacement = Boolean(meta?.replacementVehicle);
                  return (
                    <VFTableRow key={r.id}>
                      <VFTableCell className="cursor-pointer" onClick={() => onOpenRoute(r)}>
                        <p className="font-bold text-slate-950">{r.route_name}</p>
                        <p className="font-mono text-[11px] text-slate-600">
                          {r.route_code}
                          {meta?.delayReason ? ` · ${meta.delayReason}` : ''}
                        </p>
                      </VFTableCell>
                      <VFTableCell>
                        <p className="font-mono text-xs font-semibold text-slate-900">
                          {r.vehicle_number || '—'}
                          {hasReplacement && (
                            <span className="ml-1 text-orange-700 font-bold">→ {meta?.replacementVehicle}</span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {hasReplacement ? meta?.replacementDriver || r.driver_name : r.driver_name || '—'}
                        </p>
                      </VFTableCell>
                      <VFTableCell align="center">
                        <button
                          type="button"
                          onClick={() => (onOpenRiders ? onOpenRiders(r) : onNavigateView('passes'))}
                          className="px-2 py-0.5 rounded-[4px] border border-border bg-white hover:bg-secondary hover:text-white font-mono text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          {routePasses.length} / {r.capacity}
                        </button>
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant={STATUS_BADGE[status]}>
                          {status}
                          {status === 'Delayed' && meta?.delayEtaMinutes ? ` +${meta.delayEtaMinutes}m` : ''}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell align="right">
                        {onReportIssue && (
                          <VFButton
                            size="sm"
                            variant={status === 'Active' ? 'outline' : 'warning'}
                            leftIcon={<AlertTriangle className="h-3 w-3" />}
                            onClick={() => onReportIssue(r)}
                          >
                            {status === 'Active' ? (hi ? 'अलर्ट / बदलें' : 'Alert') : hi ? 'अपडेट' : 'Update'}
                          </VFButton>
                        )}
                      </VFTableCell>
                    </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>

        <div className="lg:col-span-4 min-h-0 h-full flex flex-col gap-2.5 overflow-hidden">
          <VFCard className="flex-1 min-h-0 flex flex-col" title={hi ? 'मार्ग सीट उपयोग' : 'Route Utilization'} bodyClassName="p-3 space-y-2.5 overflow-y-auto no-scrollbar">
            {routes.length === 0 ? (
              <p className="text-xs text-slate-500">{hi ? 'कोई मार्ग दर्ज नहीं।' : 'No routes configured yet.'}</p>
            ) : (
              routes.map((r) => {
                const used = (r.assigned_students_count || 0) + passes.filter((p) => p.route === r.id).length;
                const occPct = r.capacity > 0 ? Math.min(100, Math.round((used / r.capacity) * 100)) : 0;
                const meta = metaMap[r.id];
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => (onOpenRiders ? onOpenRiders(r) : onNavigateView('passes'))}
                    className="w-full text-left space-y-1 p-1.5 -mx-1.5 rounded-[4px] hover:bg-muted/40 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs gap-1">
                      <span className="font-bold text-slate-950 truncate">{r.route_code} · {r.route_name}</span>
                      <span className="font-mono font-bold text-slate-800 shrink-0">{used}/{r.capacity}</span>
                    </div>
                    <div className="h-2.5 w-full rounded-[3px] bg-slate-100 border border-border overflow-hidden">
                      <div
                        className={cn(
                          'h-full',
                          meta?.status === 'Maintenance' ? 'bg-rose-600' : meta?.status === 'Delayed' ? 'bg-amber-500' : 'bg-secondary'
                        )}
                        style={{ width: `${Math.max(used > 0 ? 8 : 0, occPct)}%` }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'सीट अनुपात' : 'Seat Mix'} bodyClassName="p-3 space-y-2">
            <div className="h-3 w-full rounded-[3px] overflow-hidden bg-slate-100 border border-border flex">
              {totalCapacity > 0 && (
                <>
                  <div className="h-full bg-emerald-600" style={{ width: `${pct(totalAssigned)}%` }} />
                  <div className="h-full bg-amber-400" style={{ width: `${pct(freeSeats)}%` }} />
                </>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="px-2 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between">
                <span className="font-semibold text-emerald-800">{hi ? 'आवंटित' : 'Used'}</span>
                <span className="font-mono font-bold">{pct(totalAssigned)}%</span>
              </div>
              <div className="px-2 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between">
                <span className="font-semibold text-amber-800">{hi ? 'खाली' : 'Free'}</span>
                <span className="font-mono font-bold">{pct(freeSeats)}%</span>
              </div>
            </div>
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'त्वरित कार्य' : 'Quick Actions'} bodyClassName="p-2.5 grid grid-cols-2 gap-1.5">
            <VFButton size="sm" className="w-full justify-between" onClick={() => onNavigateView('routes')}>
              <span>{hi ? 'मार्ग' : 'Routes'}</span>
              <Bus className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('passes')}>
              <span>{hi ? 'बस पास' : 'Bus Passes'}</span>
              <Ticket className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('map')}>
              <span>{hi ? 'लाइव मैप' : 'Live Map'}</span>
              <MapPin className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('reports')}>
              <span>{hi ? 'रिपोर्ट' : 'Reports'}</span>
              <FileSpreadsheet className="h-3.5 w-3.5" />
            </VFButton>
          </VFCard>
        </div>
      </div>
    </div>
  );
}

// 2. Student Bus Passes (Shows WHO travels by WHICH bus with Route Filter Pills)
export function TransportPassesView({
  routes,
  passes,
  metaMap,
  availability,
  isPending,
  onIssuePass,
  onReleasePass,
  onReportIssue,
}: {
  routes: TransportRouteRow[];
  passes: TransportPassRow[];
  metaMap: Record<string, TransportRouteMeta>;
  availability: { id: string; label: string; free: number }[];
  isPending?: boolean;
  onIssuePass: (routeId: string, admissionNo: string, stop: string) => void;
  onReleasePass: (pass: TransportPassRow) => void;
  onReportIssue?: (route: TransportRouteRow) => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [search, setSearch] = React.useState('');
  const [filterRouteId, setFilterRouteId] = React.useState<string>('ALL');
  const [routeId, setRouteId] = React.useState(routes[0]?.id || '');
  const [admNo, setAdmNo] = React.useState('');
  const [stop, setStop] = React.useState('');

  React.useEffect(() => {
    if (!routeId && routes[0]?.id) setRouteId(routes[0].id);
  }, [routeId, routes]);

  const routeById = React.useMemo(
    () => new Map(routes.map((r) => [r.id, r])),
    [routes]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return passes.filter((p) => {
      if (filterRouteId !== 'ALL' && p.route !== filterRouteId) return false;
      if (!q) return true;
      const rt = routeById.get(p.route);
      return [p.student_name, p.admission_number, p.stop, rt?.route_code || '', rt?.route_name || '']
        .some((v) => v.toLowerCase().includes(q));
    });
  }, [passes, search, filterRouteId, routeById]);

  const activeFilterRoute = filterRouteId !== 'ALL' ? routeById.get(filterRouteId) : undefined;
  const activeFilterMeta = activeFilterRoute ? metaMap[activeFilterRoute.id] : undefined;

  const handleSubmit = () => {
    if (!routeId || !admNo.trim()) return;
    onIssuePass(routeId, admNo.trim(), stop.trim());
    setAdmNo('');
    setStop('');
  };

  return (
    <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
      {/* Route Filter Pills: see exact riders per bus */}
      <div className="px-2.5 py-2 border-b border-border bg-white flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        <button
          type="button"
          onClick={() => setFilterRouteId('ALL')}
          className={cn(
            'h-7 px-2.5 rounded-[4px] border text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer',
            filterRouteId === 'ALL'
              ? 'bg-secondary text-white border-cyan-950/70'
              : 'bg-white text-slate-800 border-border hover:bg-muted'
          )}
        >
          {hi ? 'सभी बसें' : 'All Buses'} ({passes.length})
        </button>
        {routes.map((r) => {
          const count = passes.filter((p) => p.route === r.id).length;
          const st = metaMap[r.id]?.status || 'Active';
          const selected = filterRouteId === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setFilterRouteId(r.id);
                setRouteId(r.id);
              }}
              className={cn(
                'h-7 px-2.5 rounded-[4px] border text-[11px] font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                selected
                  ? 'bg-orange-600 text-white border-orange-700'
                  : 'bg-white text-slate-900 border-border hover:border-slate-900'
              )}
            >
              <Bus className="h-3 w-3" />
              <span>{r.route_code}</span>
              <span className={cn('font-mono px-1 rounded-[2px] text-[10px]', selected ? 'bg-white/25 text-white' : 'bg-muted text-slate-700')}>
                {count}
              </span>
              {st !== 'Active' && (
                <span className={cn('h-2 w-2 rounded-full', st === 'Maintenance' ? 'bg-rose-500' : 'bg-amber-400')} />
              )}
            </button>
          );
        })}
      </div>

      {/* Selected Bus Info & Active Delay/Replacement Banner */}
      {activeFilterRoute && (
        <div
          className={cn(
            'px-3 py-2 border-b border-border flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs',
            activeFilterMeta?.status === 'Maintenance'
              ? 'bg-rose-50'
              : activeFilterMeta?.status === 'Delayed'
              ? 'bg-amber-50'
              : 'bg-slate-50'
          )}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-extrabold text-slate-950">
              {activeFilterRoute.route_code} — {activeFilterRoute.route_name}
            </span>
            <VFBadge variant={STATUS_BADGE[activeFilterMeta?.status || 'Active']}>
              {activeFilterMeta?.status || 'Active'}
              {activeFilterMeta?.delayEtaMinutes ? ` (+${activeFilterMeta.delayEtaMinutes}m)` : ''}
            </VFBadge>
            <span className="font-mono text-slate-700">
              {activeFilterRoute.vehicle_number || '—'} · {activeFilterRoute.driver_name || '—'}
            </span>
            {activeFilterMeta?.replacementVehicle && (
              <VFBadge variant="warning" className="font-mono">
                {hi ? 'नई बस' : 'Replacement'}: {activeFilterMeta.replacementVehicle} ({activeFilterMeta.replacementDriver || 'Driver TBA'})
              </VFBadge>
            )}
            {activeFilterMeta?.delayReason && (
              <span className="text-amber-900 font-semibold">{activeFilterMeta.delayReason}</span>
            )}
          </div>
          {onReportIssue && (
            <VFButton
              size="sm"
              variant={activeFilterMeta?.status === 'Active' ? 'outline' : 'warning'}
              leftIcon={<AlertTriangle className="h-3.5 w-3.5" />}
              onClick={() => onReportIssue(activeFilterRoute)}
            >
              {hi ? 'बस समस्या / नई बस / सूचना' : 'Report Issue / Replace / Notify'}
            </VFButton>
          )}
        </div>
      )}

      {/* Issue Pass Form Bar */}
      <div className="p-2.5 border-b border-border bg-muted/20 flex flex-wrap items-end gap-2 shrink-0">
        <div className="w-56">
          <VFSelect
            size="sm"
            label={hi ? 'मार्ग' : 'Route'}
            value={routeId}
            onChange={(e) => setRouteId(String(e.target.value))}
            options={
              routes.length === 0
                ? [{ value: '', label: hi ? 'कोई मार्ग नहीं' : 'No Routes' }]
                : routes.map((r) => {
                    const free = availability.find((a) => a.id === r.id)?.free;
                    return {
                      value: r.id,
                      label: `${r.route_code} · ${r.route_name}${free !== undefined ? ` (${free} free)` : ''}`,
                    };
                  })
            }
          />
        </div>
        <div className="w-40">
          <VFInput
            label={hi ? 'प्रवेश क्र.' : 'Admission No.'}
            value={admNo}
            onChange={(e) => setAdmNo(e.target.value)}
            placeholder="ADM-2024-089"
          />
        </div>
        <div className="w-44">
          <VFInput
            label={hi ? 'स्टॉप' : 'Pickup Stop'}
            value={stop}
            onChange={(e) => setStop(e.target.value)}
            placeholder="e.g. Main Chowk"
          />
        </div>
        <VFButton
          size="sm"
          className="h-8"
          disabled={!routeId || !admNo.trim() || isPending}
          isLoading={isPending}
          leftIcon={<Plus className="h-3.5 w-3.5" />}
          onClick={handleSubmit}
        >
          {hi ? 'पास जारी करें' : 'Issue Pass'}
        </VFButton>
        <div className="ml-auto">
          <VFSearchBar
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            placeholder={hi ? 'छात्र या स्टॉप खोजें...' : 'Search riders...'}
            className="w-52"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 flex-1 flex items-center justify-center">
          <VFEmptyState
            compact
            icon={<Ticket className="h-5 w-5" />}
            title={hi ? 'कोई बस पास नहीं मिला' : 'No student riders on this bus'}
            description={hi ? 'ऊपर से मार्ग व प्रवेश संख्या भरकर पास जारी करें।' : 'Select a bus and enter a student admission number above to assign them.'}
          />
        </div>
      ) : (
        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell sticky>{hi ? 'छात्र' : 'Student'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'बस मार्ग' : 'Bus / Route'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'वाहन' : 'Vehicle'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'स्टॉप' : 'Stop'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="right">{hi ? 'हटाएँ' : 'Action'}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {filtered.map((p) => {
              const rt = routeById.get(p.route);
              const meta = rt ? metaMap[rt.id] : undefined;
              return (
                <VFTableRow key={p.id}>
                  <VFTableCell className="font-bold text-slate-950">{p.student_name}</VFTableCell>
                  <VFTableCell className="font-mono text-xs">{p.admission_number}</VFTableCell>
                  <VFTableCell className="font-mono text-xs font-bold">
                    {rt ? `${rt.route_code} · ${rt.route_name}` : '—'}
                  </VFTableCell>
                  <VFTableCell className="font-mono text-xs">
                    {rt?.vehicle_number || '—'}
                    {meta?.replacementVehicle && (
                      <span className="ml-1 text-orange-700 font-bold">→ {meta.replacementVehicle}</span>
                    )}
                  </VFTableCell>
                  <VFTableCell className="text-xs">{p.stop || '—'}</VFTableCell>
                  <VFTableCell align="right">
                    <VFButton size="sm" variant="outline" leftIcon={<Trash2 className="h-3.5 w-3.5 text-rose-700" />} onClick={() => onReleasePass(p)}>
                      {hi ? 'सीट खाली करें' : 'Release'}
                    </VFButton>
                  </VFTableCell>
                </VFTableRow>
              );
            })}
          </VFTableBody>
        </VFTable>
      )}
    </VFCard>
  );
}

// 3. Route Riders Roster Drawer (Quick view of who rides a specific bus)
export function RouteRidersDrawer({
  route,
  meta,
  passes,
  onClose,
  onReportIssue,
  onReleasePass,
}: {
  route: TransportRouteRow | null;
  meta?: TransportRouteMeta;
  passes: TransportPassRow[];
  onClose: () => void;
  onReportIssue: (route: TransportRouteRow) => void;
  onReleasePass: (pass: TransportPassRow) => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  if (!route) return null;
  const routePasses = passes.filter((p) => p.route === route.id);

  return (
    <VFDrawer
      isOpen
      onClose={onClose}
      title={`${route.route_code} — ${route.route_name}`}
      description={`${route.vehicle_number || 'No vehicle'} · ${route.driver_name || 'No driver'} (${routePasses.length}/${route.capacity} riders)`}
      footerActions={
        <div className="flex items-center justify-between w-full gap-2">
          <VFButton
            size="sm"
            variant="warning"
            leftIcon={<AlertTriangle className="h-3.5 w-3.5" />}
            onClick={() => {
              onClose();
              onReportIssue(route);
            }}
          >
            {hi ? 'देरी / नई बस / अलर्ट भेजें' : 'Report Delay / Replace Bus'}
          </VFButton>
          <VFButton size="sm" variant="outline" onClick={onClose}>
            {hi ? 'बंद करें' : 'Close'}
          </VFButton>
        </div>
      }
    >
      <div className="space-y-3">
        {(meta?.status !== 'Active' || meta?.replacementVehicle) && (
          <div className="p-2.5 rounded-[4px] border border-amber-500 bg-amber-50 text-xs space-y-1">
            <p className="font-bold text-amber-950">
              {meta?.status}{meta?.delayEtaMinutes ? ` (+${meta.delayEtaMinutes} min)` : ''}
              {meta?.delayReason ? ` — ${meta.delayReason}` : ''}
            </p>
            {meta?.replacementVehicle && (
              <p className="font-mono text-amber-900">
                {hi ? 'वैकल्पिक बस' : 'Replacement Bus'}: {meta.replacementVehicle}
                {meta.replacementDriver ? ` · ${meta.replacementDriver}` : ''}
                {meta.replacementPhone ? ` (${meta.replacementPhone})` : ''}
              </p>
            )}
          </div>
        )}

        {routePasses.length === 0 ? (
          <VFEmptyState
            compact
            icon={<Users className="h-5 w-5" />}
            title={hi ? 'इस बस में कोई छात्र पास नहीं' : 'No student passes assigned yet'}
            description={hi ? 'Bus Passes टैब से छात्रों को इस मार्ग पर जोड़ें।' : 'Issue passes in Bus Passes to track every rider on this bus.'}
          />
        ) : (
          <div className="rounded-[4px] border border-border overflow-hidden divide-y divide-border bg-white">
            {routePasses.map((p) => (
              <div key={p.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-slate-950 truncate">{p.student_name}</p>
                  <p className="font-mono text-[11px] text-slate-600 truncate">
                    {p.admission_number} · {p.stop || 'Stop TBA'}
                  </p>
                </div>
                <VFButton size="sm" variant="outline" onClick={() => onReleasePass(p)}>
                  {hi ? 'हटाएँ' : 'Release'}
                </VFButton>
              </div>
            ))}
          </div>
        )}
      </div>
    </VFDrawer>
  );
}

// 4. Bus Issue / Dispatch Replacement Bus / Notify Parents Drawer
export function BusIssueDrawer({
  route,
  meta,
  ridersCount,
  onClose,
  onSaveIncident,
}: {
  route: TransportRouteRow | null;
  meta?: TransportRouteMeta;
  ridersCount: number;
  onClose: () => void;
  onSaveIncident: (payload: {
    route: TransportRouteRow;
    nextMeta: TransportRouteMeta;
    notifyParents: boolean;
    alertTitle: string;
    alertBody: string;
  }) => Promise<void>;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';

  const [status, setStatus] = React.useState<TransportRouteStatus>(meta?.status === 'Active' ? 'Delayed' : meta?.status || 'Delayed');
  const [reason, setReason] = React.useState(meta?.delayReason || 'Traffic Delay');
  const [etaMins, setEtaMins] = React.useState(meta?.delayEtaMinutes ? String(meta.delayEtaMinutes) : '20');
  const [dispatchReplacement, setDispatchReplacement] = React.useState(Boolean(meta?.replacementVehicle));
  const [repVehicle, setRepVehicle] = React.useState(meta?.replacementVehicle || '');
  const [repDriver, setRepDriver] = React.useState(meta?.replacementDriver || '');
  const [repPhone, setRepPhone] = React.useState(meta?.replacementPhone || '');
  const [notifyParents, setNotifyParents] = React.useState(true);
  const [customMessage, setCustomMessage] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!route) return;
    setStatus(meta?.status === 'Active' ? 'Delayed' : meta?.status || 'Delayed');
    setReason(meta?.delayReason || 'Traffic Delay');
    setEtaMins(meta?.delayEtaMinutes ? String(meta.delayEtaMinutes) : '20');
    setDispatchReplacement(Boolean(meta?.replacementVehicle));
    setRepVehicle(meta?.replacementVehicle || '');
    setRepDriver(meta?.replacementDriver || '');
    setRepPhone(meta?.replacementPhone || '');
    setNotifyParents(true);
    setCustomMessage('');
  }, [route, meta]);

  if (!route) return null;

  const autoMessage =
    status === 'Active'
      ? hi
        ? `बस ${route.route_code} (${route.route_name}) अब सामान्य रूप से चल रही है।`
        : `Bus ${route.route_code} (${route.route_name}) has resumed normal service.`
      : dispatchReplacement && repVehicle.trim()
      ? hi
        ? `सूचना: बस ${route.route_code} (${route.route_name}) में ${reason} के कारण लगभग ${etaMins || '15'} मिनट की देरी है। वैकल्पिक बस ${repVehicle.trim()}${repDriver.trim() ? ` (चालक: ${repDriver.trim()}${repPhone.trim() ? `, ${repPhone.trim()}` : ''})` : ''} भेजी गई है।`
        : `Alert: Bus ${route.route_code} (${route.route_name}) is delayed by ~${etaMins || '15'} mins due to ${reason}. Replacement bus ${repVehicle.trim()}${repDriver.trim() ? ` (Driver: ${repDriver.trim()}${repPhone.trim() ? `, ${repPhone.trim()}` : ''})` : ''} has been dispatched.`
      : hi
      ? `सूचना: बस ${route.route_code} (${route.route_name}) ${reason} के कारण लगभग ${etaMins || '15'} मिनट देर से पहुँचेगी।`
      : `Alert: Bus ${route.route_code} (${route.route_name}) is running ~${etaMins || '15'} mins late due to ${reason}.`;

  const finalMessage = customMessage.trim() || autoMessage;

  const handleSubmit = async () => {
    const ok = await confirmAction({
      title:
        status === 'Active'
          ? hi
            ? 'बस स्थिति सामान्य करें?'
            : 'Restore Bus to Normal Service?'
          : hi
          ? 'बस अलर्ट सेव करें और अभिभावकों को सूचित करें?'
          : 'Update Bus Status & Alert Parents?',
      description: notifyParents
        ? hi
          ? `${route.route_code} अपडेट होगा और इन-ऐप अभिभावक सूचना प्रकाशित होगी। (SMS/WhatsApp प्रदाता सक्रिय नहीं है।)`
          : `${route.route_code} will be updated and an in-app parent alert circular will be published for ${ridersCount} rider(s). (External SMS/WhatsApp is not configured on this environment.)`
        : `${route.route_code} status will be updated to ${status}.`,
      confirmLabel: status === 'Active' ? (hi ? 'सामान्य करें' : 'Restore Normal') : hi ? 'सहेजें व भेजें' : 'Save & Dispatch',
      variant: status === 'Active' ? 'success' : 'warning',
    });
    if (!ok) return;

    setBusy(true);
    try {
      const nextMeta: TransportRouteMeta = {
        morningDeparture: meta?.morningDeparture || '',
        afternoonDeparture: meta?.afternoonDeparture || '',
        status,
        notes: meta?.notes || '',
        stops: meta?.stops || [],
        delayReason: status === 'Active' ? '' : reason.trim(),
        delayEtaMinutes: status === 'Active' ? null : Math.max(0, Number(etaMins) || 0),
        replacementVehicle: status === 'Active' || !dispatchReplacement ? '' : repVehicle.trim(),
        replacementDriver: status === 'Active' || !dispatchReplacement ? '' : repDriver.trim(),
        replacementPhone: status === 'Active' || !dispatchReplacement ? '' : repPhone.trim(),
        incidentReportedAt: status === 'Active' ? '' : new Date().toISOString(),
      };
      await onSaveIncident({
        route,
        nextMeta,
        notifyParents,
        alertTitle:
          status === 'Active'
            ? `Bus ${route.route_code} Back on Schedule`
            : dispatchReplacement && repVehicle.trim()
            ? `Replacement Bus Dispatched — ${route.route_code}`
            : `Bus Delay Alert — ${route.route_code} (${reason})`,
        alertBody: finalMessage,
      });
      onClose();
      showCompletionModal({
        title: status === 'Active' ? (hi ? 'मार्ग सामान्य किया गया' : 'Route Restored') : hi ? 'अलर्ट अपडेट पूर्ण' : 'Bus Alert Saved',
        description: notifyParents
          ? hi
            ? 'मार्ग की स्थिति सहेजी गई और इन-ऐप अभिभावक सूचना प्रकाशित हो गई।'
            : 'Route status updated and in-app parent delay circular published.'
          : hi
          ? 'मार्ग की स्थिति सफलतापूर्वक सहेजी गई।'
          : 'Route status updated cleanly.',
      });
    } catch (err) {
      showErrorModal({
        title: hi ? 'अपडेट विफल' : 'Could Not Save Alert',
        description: err instanceof Error ? err.message : 'Unable to save transport alert.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <VFDrawer
      isOpen
      onClose={onClose}
      title={hi ? `बस समस्या / नई बस — ${route.route_code}` : `Bus Alert & Replacement — ${route.route_code}`}
      description={`${route.route_name} · ${route.vehicle_number || '—'} · ${ridersCount} ${hi ? 'छात्र' : 'riders'}`}
      footerActions={
        <div className="flex items-center justify-end gap-2 w-full">
          <VFButton size="sm" variant="outline" onClick={onClose} disabled={busy}>
            {hi ? 'रद्द करें' : 'Cancel'}
          </VFButton>
          <VFButton
            size="sm"
            variant={status === 'Active' ? 'success' : 'warning'}
            isLoading={busy}
            leftIcon={status === 'Active' ? <RefreshCw className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
            onClick={() => void handleSubmit()}
          >
            {status === 'Active' ? (hi ? 'सामान्य करें' : 'Restore Active') : notifyParents ? (hi ? 'सहेजें व सूचना भेजें' : 'Save & Notify Parents') : hi ? 'केवल सहेजें' : 'Save Status'}
          </VFButton>
        </div>
      }
    >
      <div className="space-y-3">
        <VFSelect
          label={hi ? 'मार्ग स्थिति' : 'Route Status'}
          value={status}
          onChange={(e) => setStatus(String(e.target.value) as TransportRouteStatus)}
          options={[
            { value: 'Delayed', label: hi ? 'विलंबित (Delayed)' : 'Delayed (Running Late)' },
            { value: 'Maintenance', label: hi ? 'खराब / मरम्मत (Breakdown)' : 'Maintenance / Breakdown' },
            { value: 'Active', label: hi ? 'सामान्य (Resolved / Active)' : 'Active (Resolved / Back on Schedule)' },
          ]}
        />

        {status !== 'Active' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <VFSelect
                  label={hi ? 'समस्या / देरी का कारण' : 'Reason for Delay / Problem'}
                  value={ISSUE_REASONS.includes(reason) ? reason : 'Other'}
                  onChange={(e) => {
                    const v = String(e.target.value);
                    setReason(v === 'Other' ? '' : v);
                  }}
                  options={[
                    ...ISSUE_REASONS.map((item) => ({ value: item, label: item })),
                    { value: 'Other', label: hi ? 'अन्य कारण...' : 'Other (custom)...' },
                  ]}
                />
              </div>
              <VFInput
                label={hi ? 'देरी (मिनट)' : 'ETA Delay (mins)'}
                type="number"
                min={0}
                max={360}
                value={etaMins}
                onChange={(e) => setEtaMins(e.target.value)}
              />
            </div>

            {!ISSUE_REASONS.includes(reason) && (
              <VFInput
                label={hi ? 'कस्टम कारण लिखें' : 'Custom Reason'}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Waterlogging near main bridge"
              />
            )}

            <div className="rounded-[4px] border border-border bg-slate-50 p-3 space-y-2.5">
              <VFCheckbox
                label={hi ? 'वैकल्पिक (नई) बस भेजें' : 'Dispatch Replacement Bus'}
                checked={dispatchReplacement}
                onChange={(e) => setDispatchReplacement(e.target.checked)}
              />
              {dispatchReplacement && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <VFInput
                    label={hi ? 'नई बस नंबर' : 'Replacement Bus No.'}
                    value={repVehicle}
                    onChange={(e) => setRepVehicle(e.target.value)}
                    placeholder="e.g. MP-04-BUS-99"
                  />
                  <VFInput
                    label={hi ? 'चालक का नाम' : 'Replacement Driver'}
                    value={repDriver}
                    onChange={(e) => setRepDriver(e.target.value)}
                    placeholder="e.g. Rajesh Verma"
                  />
                  <div className="sm:col-span-2">
                    <VFInput
                      label={hi ? 'चालक फ़ोन नंबर' : 'Driver Phone'}
                      value={repPhone}
                      onChange={(e) => setRepPhone(e.target.value)}
                      placeholder="+91-9876543210"
                    />
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        <div className="rounded-[4px] border border-border bg-white p-3 space-y-2">
          <VFCheckbox
            label={hi ? 'अभिभावकों को इन-ऐप सूचना भेजें' : 'Publish Parent Delay Alert (In-App Circular)'}
            checked={notifyParents}
            onChange={(e) => setNotifyParents(e.target.checked)}
          />
          {notifyParents && (
            <>
              <VFTextarea
                label={hi ? 'अभिभावक संदेश (संपादित कर सकते हैं)' : 'Parent Message Preview'}
                value={customMessage || autoMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                rows={3}
              />
              <p className="text-[11px] text-slate-600">
                {hi
                  ? 'यह संदेश स्कूल के इन-ऐप सर्कुलर के रूप में प्रकाशित होता है। बाहरी SMS/WhatsApp अभी इस परिवेश में कॉन्फ़िगर नहीं है।'
                  : 'Published via real in-app circular broadcast. External SMS/WhatsApp provider is not configured here.'}
              </p>
            </>
          )}
        </div>
      </div>
    </VFDrawer>
  );
}

// 5. Transport Reports
export function TransportReportsView({
  routes,
  passes,
  metaMap,
}: {
  routes: TransportRouteRow[];
  passes: TransportPassRow[];
  metaMap: Record<string, TransportRouteMeta>;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';

  const summary = React.useMemo(
    () =>
      routes.map((r) => {
        const routePasses = passes.filter((p) => p.route === r.id).length;
        const used = (r.assigned_students_count || 0) + routePasses;
        const meta = metaMap[r.id];
        return {
          ...r,
          used,
          free: Math.max(0, r.capacity - used),
          status: meta?.status || 'Active',
          replacementVehicle: meta?.replacementVehicle || '',
          delayReason: meta?.delayReason || '',
        };
      }),
    [routes, passes, metaMap]
  );

  const exportCsv = () => {
    const header = ['Route Code', 'Route Name', 'Vehicle', 'Replacement Bus', 'Driver', 'Phone', 'Capacity', 'Used', 'Free', 'Status', 'Delay Reason'];
    const rows = summary.map((r) => [r.route_code, r.route_name, r.vehicle_number, r.replacementVehicle, r.driver_name, r.driver_phone, r.capacity, r.used, r.free, r.status, r.delayReason]);
    const csv = [header, ...rows]
      .map((line) => line.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'transport-routes-report.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showCompletionModal({
      title: hi ? 'रिपोर्ट डाउनलोड पूर्ण' : 'CSV Exported',
      description: hi ? `${summary.length} मार्ग रिकॉर्ड निर्यात हुए।` : `Exported ${summary.length} transport route record(s).`,
    });
  };

  const printReport = () => {
    const rowsHtml = summary
      .map(
        (r) =>
          `<tr><td style="padding:6px;border:1px solid #cbd5e1;font-family:monospace">${escapeHtml(r.route_code)}</td><td style="padding:6px;border:1px solid #cbd5e1;font-weight:bold">${escapeHtml(r.route_name)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(r.vehicle_number || '—')}${r.replacementVehicle ? ` → ${escapeHtml(r.replacementVehicle)}` : ''}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(r.driver_name || '—')}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:center">${r.used}/${r.capacity}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:center">${escapeHtml(r.status)}</td></tr>`
      )
      .join('');
    printHtmlViaIframe(
      `<div style="font-family:sans-serif;padding:24px"><h2>Transport Routes & Capacity Report</h2><table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:12px"><thead><tr><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Code</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Route</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Vehicle</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Driver</th><th style="padding:6px;border:1px solid #cbd5e1">Used/Cap</th><th style="padding:6px;border:1px solid #cbd5e1">Status</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`,
      'Transport Report'
    );
  };

  return (
    <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
      <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
        <span className="text-xs font-bold text-slate-900">
          {hi ? 'परिवहन मार्ग एवं सीट रिपोर्ट' : 'Route Utilization & Fleet Report'}
        </span>
        <div className="flex items-center gap-2">
          <VFButton size="sm" variant="outline" className="h-8" leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={printReport}>
            {hi ? 'प्रिंट' : 'Print'}
          </VFButton>
          <VFButton size="sm" className="h-8" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={exportCsv}>
            {hi ? 'CSV डाउनलोड' : 'Export CSV'}
          </VFButton>
        </div>
      </div>
      <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
        <VFTableHead>
          <VFTableRow>
            <VFTableHeaderCell sticky>{hi ? 'कोड' : 'Code'}</VFTableHeaderCell>
            <VFTableHeaderCell sticky>{hi ? 'मार्ग' : 'Route'}</VFTableHeaderCell>
            <VFTableHeaderCell sticky>{hi ? 'वाहन / नई बस' : 'Vehicle'}</VFTableHeaderCell>
            <VFTableHeaderCell sticky>{hi ? 'चालक' : 'Driver'}</VFTableHeaderCell>
            <VFTableHeaderCell sticky align="center">{hi ? 'आवंटित / कुल' : 'Used / Cap'}</VFTableHeaderCell>
            <VFTableHeaderCell sticky align="center">{hi ? 'खाली' : 'Free'}</VFTableHeaderCell>
            <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
          </VFTableRow>
        </VFTableHead>
        <VFTableBody>
          {summary.map((r) => (
            <VFTableRow key={r.id}>
              <VFTableCell className="font-mono text-xs font-bold">{r.route_code}</VFTableCell>
              <VFTableCell className="font-bold text-slate-950">{r.route_name}</VFTableCell>
              <VFTableCell className="font-mono text-xs">
                {r.vehicle_number || '—'}
                {r.replacementVehicle && (
                  <span className="ml-1 text-orange-700 font-bold">→ {r.replacementVehicle}</span>
                )}
              </VFTableCell>
              <VFTableCell className="text-xs">{r.driver_name || '—'}</VFTableCell>
              <VFTableCell align="center" className="font-mono font-bold">{r.used}/{r.capacity}</VFTableCell>
              <VFTableCell align="center" className="font-mono font-bold text-amber-800">{r.free}</VFTableCell>
              <VFTableCell align="center"><VFBadge variant={STATUS_BADGE[r.status]}>{r.status}</VFBadge></VFTableCell>
            </VFTableRow>
          ))}
        </VFTableBody>
      </VFTable>
    </VFCard>
  );
}
