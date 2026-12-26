import * as React from 'react';
import {
  VFBadge,
  VFButton,
  VFCard,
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
  cn,
} from '@vidyafloww/ui';
import { escapeHtml } from '@vidyafloww/utils';
import {
  Bus,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  MapPin,
  Plus,
  Printer,
  Ticket,
  Trash2,
  Users,
} from 'lucide-react';
import { printHtmlViaIframe } from '../profile/types';
import { useTranslation } from '../../hooks/useTranslation';
import { showCompletionModal } from '../../lib/actionModal';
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

// 1. Transport Overview
export function TransportOverviewView({
  routes,
  passes,
  metaMap,
  isLoading,
  onNavigateView,
  onAddRoute,
  onOpenRoute,
}: {
  routes: TransportRouteRow[];
  passes: TransportPassRow[];
  metaMap: Record<string, TransportRouteMeta>;
  isLoading?: boolean;
  onNavigateView: (view: TransportView) => void;
  onAddRoute: () => void;
  onOpenRoute: (route: TransportRouteRow) => void;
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
        <VFStatCard title={hi ? 'खाली सीटें' : 'Free Seats'} value={String(freeSeats)} accentColor="amber" icon={<CheckCircle2 className="h-[18px] w-[18px]" />} isLoading={isLoading} />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 overflow-hidden">
        <VFCard
          className="lg:col-span-8 min-h-0 h-full flex flex-col"
          title={hi ? 'बस मार्ग एवं क्षमता झलक' : 'Routes & Vehicle Snapshot'}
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
                      filter === tab ? 'bg-slate-900 text-white' : 'bg-white text-slate-800 hover:bg-muted'
                    )}
                  >
                    {tab === 'all'
                      ? `${hi ? 'सभी' : 'All'} (${routes.length})`
                      : tab === 'active'
                      ? `${hi ? 'सक्रिय' : 'Active'} (${activeCount})`
                      : `${hi ? 'विलंबित' : 'Alerts'} (${issueCount})`}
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
                  <VFTableHeaderCell sticky>{hi ? 'कोड' : 'Code'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'मार्ग' : 'Route'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'वाहन / चालक' : 'Vehicle / Driver'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'सीटें' : 'Seats'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleRoutes.slice(0, 12).map((r) => {
                  const used = (r.assigned_students_count || 0) + passes.filter((p) => p.route === r.id).length;
                  const status = metaMap[r.id]?.status || 'Active';
                  return (
                    <VFTableRow key={r.id} className="cursor-pointer" onClick={() => onOpenRoute(r)}>
                      <VFTableCell className="font-mono text-xs font-bold">{r.route_code}</VFTableCell>
                      <VFTableCell className="font-bold text-slate-950">{r.route_name}</VFTableCell>
                      <VFTableCell>
                        <p className="font-mono text-xs text-slate-900">{r.vehicle_number || '—'}</p>
                        <p className="text-[11px] text-slate-600">{r.driver_name || '—'}</p>
                      </VFTableCell>
                      <VFTableCell align="center" className="font-mono text-xs font-bold">
                        {used}/{r.capacity}
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant={STATUS_BADGE[status]}>{status}</VFBadge>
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
                return (
                  <div key={r.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-950 truncate">{r.route_code} · {r.route_name}</span>
                      <span className="font-mono font-bold text-slate-800">{used}/{r.capacity}</span>
                    </div>
                    <div className="h-2.5 w-full rounded-[3px] bg-slate-100 border border-border overflow-hidden">
                      <div className="h-full bg-slate-900" style={{ width: `${Math.max(used > 0 ? 8 : 0, occPct)}%` }} />
                    </div>
                  </div>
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

// 2. Student Bus Passes
export function TransportPassesView({
  routes,
  passes,
  availability,
  isPending,
  onIssuePass,
  onReleasePass,
}: {
  routes: TransportRouteRow[];
  passes: TransportPassRow[];
  availability: { id: string; label: string; free: number }[];
  isPending?: boolean;
  onIssuePass: (routeId: string, admissionNo: string, stop: string) => void;
  onReleasePass: (pass: TransportPassRow) => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [search, setSearch] = React.useState('');
  const [routeId, setRouteId] = React.useState(routes[0]?.id || '');
  const [admNo, setAdmNo] = React.useState('');
  const [stop, setStop] = React.useState('');

  React.useEffect(() => {
    if (!routeId && routes[0]?.id) setRouteId(routes[0].id);
  }, [routeId, routes]);

  const routeNameById = React.useMemo(
    () => new Map(routes.map((r) => [r.id, `${r.route_code} · ${r.route_name}`])),
    [routes]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return passes;
    return passes.filter((p) =>
      [p.student_name, p.admission_number, p.stop, routeNameById.get(p.route) || '']
        .some((v) => v.toLowerCase().includes(q))
    );
  }, [passes, search, routeNameById]);

  const handleSubmit = () => {
    if (!routeId || !admNo.trim()) return;
    onIssuePass(routeId, admNo.trim(), stop.trim());
    setAdmNo('');
    setStop('');
  };

  return (
    <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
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
            title={hi ? 'कोई बस पास जारी नहीं है' : 'No student bus passes yet'}
            description={hi ? 'ऊपर से मार्ग व प्रवेश संख्या भरकर पास जारी करें।' : 'Select a route and enter an admission number above to issue a pass.'}
          />
        </div>
      ) : (
        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell sticky>{hi ? 'छात्र' : 'Student'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'मार्ग' : 'Route'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'स्टॉप' : 'Stop'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="right">{hi ? 'रद्द करें' : 'Action'}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {filtered.map((p) => (
              <VFTableRow key={p.id}>
                <VFTableCell className="font-bold text-slate-950">{p.student_name}</VFTableCell>
                <VFTableCell className="font-mono text-xs">{p.admission_number}</VFTableCell>
                <VFTableCell className="font-mono text-xs">{routeNameById.get(p.route) || '—'}</VFTableCell>
                <VFTableCell className="text-xs">{p.stop || '—'}</VFTableCell>
                <VFTableCell align="right">
                  <VFButton size="sm" variant="outline" leftIcon={<Trash2 className="h-3.5 w-3.5 text-rose-700" />} onClick={() => onReleasePass(p)}>
                    {hi ? 'सीट खाली करें' : 'Release'}
                  </VFButton>
                </VFTableCell>
              </VFTableRow>
            ))}
          </VFTableBody>
        </VFTable>
      )}
    </VFCard>
  );
}

// 3. Transport Reports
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
        return {
          ...r,
          used,
          free: Math.max(0, r.capacity - used),
          status: metaMap[r.id]?.status || 'Active',
        };
      }),
    [routes, passes, metaMap]
  );

  const exportCsv = () => {
    const header = ['Route Code', 'Route Name', 'Vehicle', 'Driver', 'Phone', 'Capacity', 'Used', 'Free', 'Status'];
    const rows = summary.map((r) => [r.route_code, r.route_name, r.vehicle_number, r.driver_name, r.driver_phone, r.capacity, r.used, r.free, r.status]);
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
          `<tr><td style="padding:6px;border:1px solid #cbd5e1;font-family:monospace">${escapeHtml(r.route_code)}</td><td style="padding:6px;border:1px solid #cbd5e1;font-weight:bold">${escapeHtml(r.route_name)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(r.vehicle_number || '—')}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(r.driver_name || '—')}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:center">${r.used}/${r.capacity}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:center">${escapeHtml(r.status)}</td></tr>`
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
            <VFTableHeaderCell sticky>{hi ? 'वाहन' : 'Vehicle'}</VFTableHeaderCell>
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
              <VFTableCell className="font-mono text-xs">{r.vehicle_number || '—'}</VFTableCell>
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
