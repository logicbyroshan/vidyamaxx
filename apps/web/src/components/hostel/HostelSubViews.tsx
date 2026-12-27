import * as React from 'react';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFInput,
  VFPersonPhoto,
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
  BedDouble,
  Building2,
  CheckCircle2,
  DoorOpen,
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

export interface HostelStudentOption {
  admission_number: string;
  full_name: string;
  class_section_label?: string;
}

function getInitials(name?: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '');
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
        <VFStatCard title={hi ? 'भरे हुए' : 'Occupied'} value={`${occupiedCount} (${pct(occupiedCount)}%)`} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} isLoading={isLoading} />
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
                      filter === tab ? 'bg-primary text-white' : 'bg-white text-slate-800 hover:bg-muted'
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
                {hi ? 'सीट मैप खोलें' : 'Open Bed Map'}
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
                      <div
                        className={cn(
                          'h-full',
                          occPct >= 90 ? 'bg-rose-600' : occPct >= 50 ? 'bg-emerald-600' : 'bg-primary'
                        )}
                        style={{ width: `${Math.max(info.occupied > 0 ? 8 : 0, occPct)}%` }}
                      />
                    </div>
                    <p className="text-[10px] font-mono text-slate-600">
                      {info.rooms.size} {hi ? 'कमरे' : 'rooms'} · {info.total - info.occupied} {hi ? 'खाली' : 'free'}
                    </p>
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
              <span>{hi ? 'सीट मैप' : 'Bed Map'}</span>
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

// 2. Creative Theater-Seat-Booking Style Hostel Floor Plan & Live Booking Inspector
export function HostelRoomsGridView({
  beds,
  allBeds,
  studentOptions,
  canCreate,
  canRelease,
  isSaving,
  searchTerm,
  onAssignBed,
  onCheckOut,
}: {
  beds: HostelBedRow[];
  allBeds: HostelBedRow[];
  studentOptions: HostelStudentOption[];
  canCreate?: boolean;
  canRelease?: boolean;
  isSaving?: boolean;
  searchTerm?: string;
  onAssignBed: (bedId: string, admissionNumber: string) => void;
  onCheckOut: (bed: HostelBedRow) => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [selectedBedId, setSelectedBedId] = React.useState<string | null>(null);
  const [admInput, setAdmInput] = React.useState('');

  const selectedBed = React.useMemo(
    () => allBeds.find((b) => b.id === selectedBedId) ?? null,
    [allBeds, selectedBedId]
  );

  React.useEffect(() => {
    setAdmInput('');
  }, [selectedBedId]);

  const grouped = React.useMemo(() => {
    const blocks = new Map<string, Map<string, HostelBedRow[]>>();
    for (const b of beds) {
      const rooms = blocks.get(b.block) ?? new Map<string, HostelBedRow[]>();
      const list = rooms.get(b.room) ?? [];
      list.push(b);
      rooms.set(b.room, list);
      blocks.set(b.block, rooms);
    }
    return Array.from(blocks.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([block, rooms]) => ({
        block,
        rooms: Array.from(rooms.entries()).sort((a, b) => a[0].localeCompare(b[0])),
      }));
  }, [beds]);

  const roommates = React.useMemo(() => {
    if (!selectedBed) return [];
    return allBeds.filter(
      (b) => b.block === selectedBed.block && b.room === selectedBed.room && b.id !== selectedBed.id
    );
  }, [allBeds, selectedBed]);

  const q = (searchTerm || '').trim().toLowerCase();
  const daysStayed = (iso?: string) => {
    if (!iso) return 0;
    const ms = Date.now() - new Date(iso).getTime();
    return Math.max(0, Math.floor(ms / 86_400_000));
  };

  if (grouped.length === 0) {
    return (
      <div className="p-8 flex-1 flex items-center justify-center">
        <VFEmptyState
          compact
          icon={<BedDouble className="h-5 w-5" />}
          title={hi ? 'कोई कक्ष या बिस्तर नहीं मिला' : 'No rooms or beds match this filter'}
          description={hi ? 'फ़िल्टर बदलें या नया बिस्तर जोड़ें।' : 'Adjust filters or add a hostel bed to explore the interactive floor plan.'}
        />
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
      {/* LEFT: Architectural Floor Plan / Theater Seat Map */}
      <div className="lg:col-span-8 min-h-0 flex flex-col border-b lg:border-b-0 lg:border-r border-border overflow-hidden bg-slate-50/70">
        {/* Legend Bar */}
        <div className="px-3 py-2 border-b border-border bg-white flex flex-wrap items-center justify-between gap-2 shrink-0 text-[11px] font-bold text-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded-[3px] border-2 border-dashed border-emerald-600 bg-emerald-50 inline-block" />
              {hi ? 'उपलब्ध बिस्तर' : 'Available'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded-[3px] border border-slate-700 bg-slate-600 inline-block" />
              {hi ? 'भरा हुआ' : 'Occupied'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded-[3px] border-2 border-orange-600 bg-orange-500 inline-block" />
              {hi ? 'चयनित' : 'Selected'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded-[3px] bg-rose-600 inline-block" />
              {hi ? 'पूर्ण कक्ष' : 'Full Room'}
            </span>
          </div>
          <span className="text-[10px] uppercase tracking-wider text-slate-500 font-mono">
            {hi ? 'किसी भी बिस्तर पर क्लिक करें' : 'Click any bed seat to inspect / book'}
          </span>
        </div>

        {/* Scrollable Wing / Corridor Map */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-5">
          {grouped.map(({ block, rooms }) => {
            const blockBeds = rooms.flatMap(([, list]) => list);
            const blockOcc = blockBeds.filter((b) => Boolean(b.occupant)).length;
            const blockPct = blockBeds.length > 0 ? Math.round((blockOcc / blockBeds.length) * 100) : 0;

            return (
              <div key={block} className="space-y-2.5">
                {/* Corridor / Wing Header */}
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b-2 border-orange-800/70">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-[3px] bg-primary text-white text-[11px] font-extrabold uppercase tracking-wider">
                      {block}
                    </span>
                    <span className="text-xs font-bold text-slate-700 font-mono">
                      {rooms.length} {hi ? 'कक्ष' : 'rooms'} · {blockBeds.length - blockOcc} {hi ? 'खाली' : 'free'}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-extrabold text-slate-900">
                    {blockPct}% {hi ? 'भरा' : 'occupied'}
                  </span>
                </div>

                {/* Room Pods Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {rooms.map(([room, roomBeds]) => {
                    const occ = roomBeds.filter((b) => Boolean(b.occupant)).length;
                    const isFull = occ === roomBeds.length;
                    const roomPct = roomBeds.length > 0 ? Math.round((occ / roomBeds.length) * 100) : 0;

                    return (
                      <div
                        key={`${block}-${room}`}
                        className={cn(
                          'relative rounded-[6px] border-2 bg-white overflow-hidden transition-shadow',
                          isFull ? 'border-rose-700/80' : 'border-slate-800/80'
                        )}
                      >
                        {/* Architectural Doorway Notch */}
                        <div className="flex items-center justify-center bg-slate-100 border-b border-border py-0.5">
                          <span className="inline-flex items-center gap-1 text-[9px] font-mono font-bold uppercase tracking-widest text-slate-500">
                            <DoorOpen className="h-2.5 w-2.5" />
                            {hi ? 'प्रवेश' : 'Door'}
                          </span>
                        </div>

                        {/* Room Header Bar */}
                        <div className="px-2.5 py-1.5 border-b border-border flex items-center justify-between gap-2 bg-white">
                          <span className="text-xs font-extrabold text-slate-950 tracking-wide">
                            {hi ? `कक्ष ${room}` : `Room ${room}`}
                          </span>
                          <span
                            className={cn(
                              'px-1.5 py-0.5 rounded-[3px] font-mono text-[10px] font-bold',
                              isFull
                                ? 'bg-rose-600 text-white'
                                : occ > 0
                                ? 'bg-emerald-100 text-emerald-900 border border-emerald-400'
                                : 'bg-amber-100 text-amber-900 border border-amber-400'
                            )}
                          >
                            {isFull ? (hi ? 'पूर्ण' : 'FULL') : `${occ}/${roomBeds.length}`}
                          </span>
                        </div>

                        {/* Seat-Map Bed Tiles */}
                        <div className="p-2.5 grid grid-cols-2 gap-2">
                          {roomBeds.map((bed) => {
                            const isSelected = bed.id === selectedBedId;
                            const isSearchHit =
                              Boolean(q) &&
                              Boolean(
                                bed.occupant?.name?.toLowerCase().includes(q) ||
                                  bed.occupant?.admission_number?.toLowerCase().includes(q)
                              );
                            const occupied = Boolean(bed.occupant);

                            return (
                              <button
                                key={bed.id}
                                type="button"
                                onClick={() => setSelectedBedId(isSelected ? null : bed.id)}
                                title={
                                  occupied
                                    ? `${bed.label} — ${bed.occupant?.name} (${bed.occupant?.admission_number})`
                                    : `${bed.label} — Available (Click to assign)`
                                }
                                className={cn(
                                  'group relative p-2 rounded-[4px] flex flex-col items-center justify-center gap-1 text-center transition-all cursor-pointer min-h-[68px]',
                                  isSelected
                                    ? 'bg-orange-600 text-white border-2 border-orange-800 ring-2 ring-orange-300 shadow-md'
                                    : occupied
                                    ? isSearchHit
                                      ? 'bg-amber-400 text-slate-950 border-2 border-slate-950 ring-2 ring-amber-300'
                                      : 'bg-slate-600 text-white border border-slate-700 hover:bg-slate-700'
                                    : 'bg-emerald-50/70 text-emerald-950 border-2 border-dashed border-emerald-600 hover:bg-emerald-100 hover:border-emerald-800'
                                )}
                              >
                                <BedDouble
                                  className={cn(
                                    'h-4 w-4 shrink-0',
                                    isSelected ? 'text-white' : occupied ? (isSearchHit ? 'text-slate-950' : 'text-emerald-300') : 'text-emerald-700'
                                  )}
                                />
                                <span className="font-mono text-[11px] font-extrabold leading-none">
                                  {bed.label}
                                </span>
                                <span
                                  className={cn(
                                    'text-[9px] font-bold leading-none truncate max-w-full',
                                    isSelected ? 'text-orange-100' : occupied ? (isSearchHit ? 'text-slate-900' : 'text-slate-300') : 'text-emerald-800'
                                  )}
                                >
                                  {occupied ? getInitials(bed.occupant?.name).toUpperCase() : hi ? 'खाली' : 'OPEN'}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Subtle bottom fill bar */}
                        <div className="h-1.5 w-full bg-slate-100">
                          <div
                            className={cn('h-full transition-all', isFull ? 'bg-rose-600' : occ > 0 ? 'bg-emerald-600' : 'bg-amber-400')}
                            style={{ width: `${roomPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* RIGHT: Sticky Live Bed Booking / Occupant Inspector Sidebar */}
      <div className="lg:col-span-4 min-h-0 flex flex-col bg-white overflow-y-auto p-3.5 gap-3">
        {!selectedBed ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-4 space-y-3">
            <div className="h-14 w-14 rounded-[6px] border-2 border-dashed border-slate-400 bg-slate-50 flex items-center justify-center text-slate-700">
              <BedDouble className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-extrabold text-slate-950">
                {hi ? 'बिस्तर चुनें (सीट बुकिंग व्यू)' : 'Select a Bed on the Map'}
              </h4>
              <p className="text-xs text-slate-600 max-w-xs">
                {hi
                  ? 'बाईं ओर किसी भी खाली या भरे बिस्तर पर क्लिक करें — तुरंत छात्र विवरण देखें, प्रवेश दें या प्रस्थान दर्ज करें।'
                  : 'Click any open seat to check in a student directly, or click an occupied bed to inspect their stay, roommates, and check out.'}
              </p>
            </div>
            <div className="w-full pt-3 border-t border-border grid grid-cols-2 gap-2 text-xs">
              <div className="p-2 rounded-[4px] border border-border bg-emerald-50">
                <p className="text-[10px] uppercase font-bold text-emerald-800">{hi ? 'खाली बिस्तर' : 'Open Beds'}</p>
                <p className="text-lg font-mono font-extrabold text-emerald-950">
                  {allBeds.filter((b) => !b.occupant).length}
                </p>
              </div>
              <div className="p-2 rounded-[4px] border border-border bg-slate-50">
                <p className="text-[10px] uppercase font-bold text-slate-700">{hi ? 'आवंटित' : 'Occupied'}</p>
                <p className="text-lg font-mono font-extrabold text-slate-950">
                  {allBeds.filter((b) => Boolean(b.occupant)).length}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Selected Bed Ticket Header */}
            <div className="rounded-[4px] border-2 border-orange-800/70 bg-primary text-white p-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] uppercase tracking-wider font-bold text-orange-100">
                  {selectedBed.occupant ? (hi ? 'चयनित आवंटित बिस्तर' : 'Occupied Bed') : hi ? 'बुकिंग हेतु चयनित' : 'Selected Open Bed'}
                </p>
                <p className="text-base font-extrabold tracking-wide">
                  {selectedBed.block} · Room {selectedBed.room}
                </p>
              </div>
              <div className="px-2.5 py-1 rounded-[4px] bg-white/20 border border-white/30 text-white font-mono text-sm font-extrabold">
                {selectedBed.label}
              </div>
            </div>

            {selectedBed.occupant ? (
              /* OCCUPIED INSPECTOR */
              <div className="rounded-[4px] border border-border bg-white p-3 space-y-3">
                <div className="flex items-center gap-3">
                  <VFPersonPhoto name={selectedBed.occupant.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-slate-950 truncate">{selectedBed.occupant.name}</p>
                    <p className="font-mono text-xs text-slate-600">{selectedBed.occupant.admission_number}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2 rounded-[4px] border border-border bg-slate-50">
                    <p className="text-[10px] font-bold uppercase text-slate-500">{hi ? 'प्रवेश तिथि' : 'Checked In'}</p>
                    <p className="font-mono font-bold text-slate-900">
                      {new Date(selectedBed.occupant.since).toLocaleDateString(hi ? 'hi-IN' : 'en-IN')}
                    </p>
                  </div>
                  <div className="p-2 rounded-[4px] border border-border bg-slate-50">
                    <p className="text-[10px] font-bold uppercase text-slate-500">{hi ? 'कुल दिन' : 'Stay Duration'}</p>
                    <p className="font-mono font-bold text-slate-900">
                      {daysStayed(selectedBed.occupant.since)} {hi ? 'दिन' : 'days'}
                    </p>
                  </div>
                </div>
                {canRelease && (
                  <VFButton
                    className="w-full"
                    variant="danger"
                    isLoading={isSaving}
                    leftIcon={<LogOut className="h-3.5 w-3.5" />}
                    onClick={() => onCheckOut(selectedBed)}
                  >
                    {hi ? 'छात्र प्रस्थान दर्ज करें' : 'Check Out Student'}
                  </VFButton>
                )}
              </div>
            ) : (
              /* QUICK CHECK-IN BOOKING FORM */
              <div className="rounded-[4px] border border-border bg-emerald-50/40 p-3 space-y-3">
                <p className="text-xs font-extrabold text-emerald-950">
                  {hi ? 'इस बिस्तर पर छात्र का प्रवेश दर्ज करें' : 'Quick Check-In Student'}
                </p>
                {canCreate ? (
                  <>
                    {studentOptions.length > 0 && (
                      <VFSelect
                        label={hi ? 'छात्र चुनें (नामांकित सूची)' : 'Pick Enrolled Student'}
                        value={studentOptions.some((s) => s.admission_number === admInput) ? admInput : ''}
                        onChange={(e) => setAdmInput(String(e.target.value))}
                        placeholder={hi ? 'सूची से छात्र चुनें...' : 'Select student...'}
                        options={studentOptions.map((s) => ({
                          value: s.admission_number,
                          label: `${s.full_name} (${s.admission_number}${s.class_section_label ? ` · ${s.class_section_label}` : ''})`,
                        }))}
                      />
                    )}
                    <VFInput
                      label={hi ? 'या प्रवेश संख्या दर्ज करें' : 'Or Enter Admission No.'}
                      value={admInput}
                      onChange={(e) => setAdmInput(e.target.value)}
                      placeholder="ADM-2024-089"
                    />
                    <VFButton
                      className="w-full"
                      disabled={!admInput.trim() || isSaving}
                      isLoading={isSaving}
                      leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      onClick={() => {
                        if (admInput.trim()) onAssignBed(selectedBed.id, admInput.trim());
                      }}
                    >
                      {hi ? `बिस्तर ${selectedBed.label} बुक करें` : `Confirm Check-In (${selectedBed.label})`}
                    </VFButton>
                  </>
                ) : (
                  <p className="text-xs text-slate-600">
                    {hi ? 'इस खाते को छात्र प्रवेश की अनुमति नहीं है।' : 'You do not have permission to assign beds.'}
                  </p>
                )}
              </div>
            )}

            {/* Roommates Section */}
            {roommates.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                  {hi ? `इसी कक्ष के अन्य बिस्तर (${roommates.length})` : `Other Beds in Room ${selectedBed.room}`}
                </p>
                <div className="rounded-[4px] border border-border divide-y divide-border overflow-hidden">
                  {roommates.map((mate) => (
                    <button
                      key={mate.id}
                      type="button"
                      onClick={() => setSelectedBedId(mate.id)}
                      className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left text-xs hover:bg-muted/40 transition-colors cursor-pointer"
                    >
                      <span className="font-mono font-bold text-slate-900">{mate.label}</span>
                      {mate.occupant ? (
                        <span className="font-semibold text-slate-800 truncate flex-1 text-right">
                          {mate.occupant.name}
                        </span>
                      ) : (
                        <VFBadge variant="success" className="text-[10px]">
                          {hi ? 'खाली' : 'Open'}
                        </VFBadge>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// 3. Hostel Allocations (Active Student Stays)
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
            description={hi ? 'सीट मैप में जाकर छात्रों का प्रवेश दर्ज करें।' : 'Check in students from the Bed Map to manage their stays here.'}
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

// 4. Hostel Reports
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
