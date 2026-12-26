import * as React from 'react';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFSearchBar,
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
  BedDouble,
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  LogOut,
  Plus,
  Printer,
  UserCheck,
  Users,
} from 'lucide-react';
import { printHtmlViaIframe } from '../profile/types';
import { useTranslation } from '../../hooks/useTranslation';
import { showCompletionModal } from '../../lib/actionModal';

export type HostelView = 'overview' | 'rooms' | 'allocations' | 'reports';

export interface HostelBedRow {
  id: string;
  block: string;
  room: string;
  label: string;
  occupant: {
    stay: string;
    name: string;
    admission_number: string;
    since: string;
  } | null;
}

// 1. Hostel Overview
export function HostelOverviewView({
  beds,
  isLoading,
  canCreate,
  onNavigateView,
  onAddBed,
  onSelectBed,
}: {
  beds: HostelBedRow[];
  isLoading?: boolean;
  canCreate?: boolean;
  onNavigateView: (view: HostelView) => void;
  onAddBed: () => void;
  onSelectBed: (bed: HostelBedRow) => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [filter, setFilter] = React.useState<'all' | 'occupied' | 'available'>('all');

  const total = beds.length;
  const occupiedCount = beds.filter((b) => Boolean(b.occupant)).length;
  const availableCount = total - occupiedCount;

  const blockMap = React.useMemo(() => {
    const map = new Map<string, { total: number; occupied: number; rooms: Set<string> }>();
    for (const b of beds) {
      const cur = map.get(b.block) ?? { total: 0, occupied: 0, rooms: new Set<string>() };
      cur.total += 1;
      if (b.occupant) cur.occupied += 1;
      cur.rooms.add(b.room);
      map.set(b.block, cur);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [beds]);

  const visibleBeds = React.useMemo(() => {
    if (filter === 'occupied') return beds.filter((b) => Boolean(b.occupant));
    if (filter === 'available') return beds.filter((b) => !b.occupant);
    return beds;
  }, [beds, filter]);

  const pct = (val: number) => (total > 0 ? Math.round((val / total) * 100) : 0);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
        <VFStatCard title={hi ? 'कुल बिस्तर' : 'Total Beds'} value={String(total)} accentColor="blue" icon={<BedDouble className="h-[18px] w-[18px]" />} isLoading={isLoading} />
        <VFStatCard title={hi ? 'भरे हुए' : 'Occupied'} value={String(occupiedCount)} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} isLoading={isLoading} />
        <VFStatCard title={hi ? 'उपलब्ध' : 'Available'} value={String(availableCount)} accentColor="amber" icon={<CheckCircle2 className="h-[18px] w-[18px]" />} isLoading={isLoading} />
        <VFStatCard title={hi ? 'ब्लॉक' : 'Hostel Blocks'} value={String(blockMap.length)} accentColor="indigo" icon={<Building2 className="h-[18px] w-[18px]" />} isLoading={isLoading} />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 overflow-hidden">
        <VFCard
          className="lg:col-span-8 min-h-0 h-full flex flex-col"
          title={hi ? 'कक्ष एवं बिस्तर स्थिति झलक' : 'Room & Bed Occupancy Snapshot'}
          actions={
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="inline-flex h-7 items-stretch rounded-[4px] border border-border overflow-hidden bg-white">
                {(['all', 'occupied', 'available'] as const).map((tab) => (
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
                      ? `${hi ? 'सभी' : 'All'} (${total})`
                      : tab === 'occupied'
                      ? `${hi ? 'भरे' : 'Occupied'} (${occupiedCount})`
                      : `${hi ? 'खाली' : 'Available'} (${availableCount})`}
                  </button>
                ))}
              </div>
              <VFButton size="sm" onClick={() => onNavigateView('rooms')}>
                {hi ? 'सभी देखें' : 'View All'}
              </VFButton>
            </div>
          }
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          {visibleBeds.length === 0 ? (
            <div className="p-8 flex-1 flex items-center justify-center">
              <VFEmptyState
                compact
                icon={<BedDouble className="h-5 w-5" />}
                title={hi ? 'कोई बिस्तर रिकॉर्ड नहीं' : 'No beds found'}
                description={hi ? 'कक्ष और बिस्तर जोड़ने के लिए Add Bed पर क्लिक करें।' : 'Register hostel blocks, rooms, and beds to start tracking occupancy.'}
                primaryAction={canCreate ? { label: hi ? 'बिस्तर जोड़ें' : 'Add Bed', onClick: onAddBed } : undefined}
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{hi ? 'ब्लॉक' : 'Block'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'कमरा' : 'Room'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'बिस्तर' : 'Bed'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'छात्र' : 'Occupant'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleBeds.slice(0, 14).map((bed) => (
                  <VFTableRow key={bed.id} className="cursor-pointer" onClick={() => onSelectBed(bed)}>
                    <VFTableCell className="font-bold text-slate-950">{bed.block}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs">{bed.room}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs font-bold">{bed.label}</VFTableCell>
                    <VFTableCell>
                      {bed.occupant ? (
                        <div>
                          <p className="font-bold text-slate-950">{bed.occupant.name}</p>
                          <p className="font-mono text-[11px] text-slate-600">{bed.occupant.admission_number}</p>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">—</span>
                      )}
                    </VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={bed.occupant ? 'outline' : 'success'}>
                        {bed.occupant ? (hi ? 'भरा' : 'Occupied') : hi ? 'उपलब्ध' : 'Available'}
                      </VFBadge>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>

        <div className="lg:col-span-4 min-h-0 h-full flex flex-col gap-2.5 overflow-hidden">
          <VFCard className="flex-1 min-h-0 flex flex-col" title={hi ? 'ब्लॉक-वार क्षमता' : 'Block Occupancy'} bodyClassName="p-3 space-y-2.5 overflow-y-auto no-scrollbar">
            {blockMap.length === 0 ? (
              <p className="text-xs text-slate-500">{hi ? 'कोई ब्लॉक दर्ज नहीं।' : 'No hostel blocks registered yet.'}</p>
            ) : (
              blockMap.map(([block, info]) => {
                const occPct = info.total > 0 ? Math.round((info.occupied / info.total) * 100) : 0;
                return (
                  <div key={block} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-950 truncate">{block}</span>
                      <span className="font-mono font-bold text-slate-800">
                        {info.occupied}/{info.total} <span className="text-slate-500 font-medium">({occPct}%)</span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-[3px] bg-slate-100 border border-border overflow-hidden">
                      <div className="h-full bg-slate-900" style={{ width: `${Math.max(info.occupied > 0 ? 8 : 0, occPct)}%` }} />
                    </div>
                    <p className="text-[10px] font-mono text-slate-600">{info.rooms.size} {hi ? 'कमरे' : 'rooms'}</p>
                  </div>
                );
              })
            )}
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'क्षमता अनुपात' : 'Capacity Mix'} bodyClassName="p-3 space-y-2">
            <div className="h-3 w-full rounded-[3px] overflow-hidden bg-slate-100 border border-border flex">
              {total > 0 && (
                <>
                  <div className="h-full bg-emerald-600" style={{ width: `${pct(occupiedCount)}%` }} />
                  <div className="h-full bg-amber-400" style={{ width: `${pct(availableCount)}%` }} />
                </>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="px-2 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between">
                <span className="font-semibold text-emerald-800">{hi ? 'भरे' : 'Occupied'}</span>
                <span className="font-mono font-bold">{pct(occupiedCount)}%</span>
              </div>
              <div className="px-2 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between">
                <span className="font-semibold text-amber-800">{hi ? 'उपलब्ध' : 'Available'}</span>
                <span className="font-mono font-bold">{pct(availableCount)}%</span>
              </div>
            </div>
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'त्वरित कार्य' : 'Quick Actions'} bodyClassName="p-2.5 grid grid-cols-2 gap-1.5">
            <VFButton size="sm" className="w-full justify-between" onClick={() => onNavigateView('rooms')}>
              <span>{hi ? 'कक्ष / बिस्तर' : 'Rooms & Beds'}</span>
              <BedDouble className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('allocations')}>
              <span>{hi ? 'आवंटन' : 'Allocations'}</span>
              <Users className="h-3.5 w-3.5" />
            </VFButton>
            {canCreate ? (
              <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={onAddBed}>
                <span>{hi ? 'बिस्तर जोड़ें' : 'Add Bed'}</span>
                <Plus className="h-3.5 w-3.5" />
              </VFButton>
            ) : (
              <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('rooms')}>
                <span>{hi ? 'रजिस्टर' : 'Register'}</span>
                <Building2 className="h-3.5 w-3.5" />
              </VFButton>
            )}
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

// 2. Hostel Allocations (Active Student Stays)
export function HostelAllocationsView({
  beds,
  canRelease,
  onCheckout,
}: {
  beds: HostelBedRow[];
  canRelease?: boolean;
  onCheckout: (bed: HostelBedRow) => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [search, setSearch] = React.useState('');

  const occupied = React.useMemo(
    () =>
      beds
        .filter((b) => Boolean(b.occupant))
        .filter((b) => {
          const q = search.trim().toLowerCase();
          if (!q) return true;
          return [b.block, b.room, b.label, b.occupant?.name, b.occupant?.admission_number]
            .some((v) => v?.toLowerCase().includes(q));
        }),
    [beds, search]
  );

  return (
    <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
      <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
        <VFSearchBar
          value={search}
          onChange={setSearch}
          onSearch={setSearch}
          placeholder={hi ? 'छात्र, प्रवेश क्र., ब्लॉक या कमरा खोजें...' : 'Search student, Adm No, block, or room...'}
          className="w-60 sm:w-72"
        />
        <VFBadge variant="outline" className="h-8 inline-flex items-center px-2.5 font-mono text-[11px]">
          {occupied.length} {hi ? 'आवंटित छात्र' : 'active stays'}
        </VFBadge>
      </div>
      {occupied.length === 0 ? (
        <div className="p-8 flex-1 flex items-center justify-center">
          <VFEmptyState
            compact
            icon={<Users className="h-5 w-5" />}
            title={hi ? 'कोई सक्रिय आवंटन नहीं' : 'No active student allocations'}
            description={hi ? 'Rooms & Beds में जाकर छात्रों का प्रवेश दर्ज करें।' : 'Check in students from Rooms & Beds to manage their stays here.'}
          />
        </div>
      ) : (
        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell sticky>{hi ? 'छात्र' : 'Student'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'ब्लॉक / कमरा / बिस्तर' : 'Location'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'प्रवेश तिथि' : 'Checked In'}</VFTableHeaderCell>
              {canRelease && <VFTableHeaderCell sticky align="right">{hi ? 'कार्रवाई' : 'Action'}</VFTableHeaderCell>}
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {occupied.map((bed) => (
              <VFTableRow key={bed.id}>
                <VFTableCell className="font-bold text-slate-950">{bed.occupant?.name}</VFTableCell>
                <VFTableCell className="font-mono text-xs">{bed.occupant?.admission_number}</VFTableCell>
                <VFTableCell className="font-mono text-xs font-bold text-slate-800">
                  {bed.block} / {bed.room} / {bed.label}
                </VFTableCell>
                <VFTableCell align="center" className="font-mono text-xs">
                  {bed.occupant?.since
                    ? new Date(bed.occupant.since).toLocaleDateString(hi ? 'hi-IN' : 'en-IN')
                    : '—'}
                </VFTableCell>
                {canRelease && (
                  <VFTableCell align="right">
                    <VFButton size="sm" variant="outline" leftIcon={<LogOut className="h-3.5 w-3.5" />} onClick={() => onCheckout(bed)}>
                      {hi ? 'प्रस्थान' : 'Check Out'}
                    </VFButton>
                  </VFTableCell>
                )}
              </VFTableRow>
            ))}
          </VFTableBody>
        </VFTable>
      )}
    </VFCard>
  );
}

// 3. Hostel Reports
export function HostelReportsView({ beds }: { beds: HostelBedRow[] }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';

  const blockSummary = React.useMemo(() => {
    const map = new Map<string, { rooms: Set<string>; total: number; occupied: number }>();
    for (const b of beds) {
      const cur = map.get(b.block) ?? { rooms: new Set<string>(), total: 0, occupied: 0 };
      cur.rooms.add(b.room);
      cur.total += 1;
      if (b.occupant) cur.occupied += 1;
      map.set(b.block, cur);
    }
    return Array.from(map.entries())
      .map(([block, v]) => ({
        block,
        rooms: v.rooms.size,
        total: v.total,
        occupied: v.occupied,
        available: v.total - v.occupied,
      }))
      .sort((a, b) => a.block.localeCompare(b.block));
  }, [beds]);

  const exportCsv = () => {
    const header = ['Block', 'Room', 'Bed', 'Status', 'Student', 'Admission No', 'Checked In'];
    const rows = beds.map((b) => [
      b.block,
      b.room,
      b.label,
      b.occupant ? 'Occupied' : 'Available',
      b.occupant?.name || '',
      b.occupant?.admission_number || '',
      b.occupant?.since ? b.occupant.since.slice(0, 10) : '',
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hostel-occupancy-report.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showCompletionModal({
      title: hi ? 'रिपोर्ट डाउनलोड पूर्ण' : 'CSV Exported',
      description: hi ? `${beds.length} बिस्तर रिकॉर्ड निर्यात हुए।` : `Exported ${beds.length} hostel bed record(s).`,
    });
  };

  const printSummary = () => {
    const rowsHtml = blockSummary
      .map(
        (r) =>
          `<tr><td style="padding:6px;border:1px solid #cbd5e1;font-weight:bold">${escapeHtml(r.block)}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:center">${r.rooms}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:center">${r.total}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:center">${r.occupied}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:center">${r.available}</td></tr>`
      )
      .join('');
    printHtmlViaIframe(
      `<div style="font-family:sans-serif;padding:24px"><h2>Hostel Occupancy Summary</h2><table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:12px"><thead><tr><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Block</th><th style="padding:6px;border:1px solid #cbd5e1">Rooms</th><th style="padding:6px;border:1px solid #cbd5e1">Total Beds</th><th style="padding:6px;border:1px solid #cbd5e1">Occupied</th><th style="padding:6px;border:1px solid #cbd5e1">Available</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`,
      'Hostel Report'
    );
  };

  return (
    <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
      <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
        <span className="text-xs font-bold text-slate-900">
          {hi ? 'ब्लॉक-वार छात्रावास रिपोर्ट' : 'Block-wise Occupancy Summary'}
        </span>
        <div className="flex items-center gap-2">
          <VFButton size="sm" variant="outline" className="h-8" leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={printSummary}>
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
            <VFTableHeaderCell sticky>{hi ? 'ब्लॉक' : 'Block'}</VFTableHeaderCell>
            <VFTableHeaderCell sticky align="center">{hi ? 'कमरे' : 'Rooms'}</VFTableHeaderCell>
            <VFTableHeaderCell sticky align="center">{hi ? 'कुल बिस्तर' : 'Total Beds'}</VFTableHeaderCell>
            <VFTableHeaderCell sticky align="center">{hi ? 'भरे' : 'Occupied'}</VFTableHeaderCell>
            <VFTableHeaderCell sticky align="center">{hi ? 'उपलब्ध' : 'Available'}</VFTableHeaderCell>
          </VFTableRow>
        </VFTableHead>
        <VFTableBody>
          {blockSummary.map((row) => (
            <VFTableRow key={row.block}>
              <VFTableCell className="font-bold text-slate-950">{row.block}</VFTableCell>
              <VFTableCell align="center" className="font-mono">{row.rooms}</VFTableCell>
              <VFTableCell align="center" className="font-mono font-bold">{row.total}</VFTableCell>
              <VFTableCell align="center" className="font-mono font-bold text-emerald-800">{row.occupied}</VFTableCell>
              <VFTableCell align="center" className="font-mono font-bold text-amber-800">{row.available}</VFTableCell>
            </VFTableRow>
          ))}
        </VFTableBody>
      </VFTable>
    </VFCard>
  );
}
