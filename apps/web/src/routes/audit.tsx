import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  VFPageContainer,
  VFPageToolbar,
  VFCard,
  VFButton,
  VFBadge,
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableHead,
  VFTableHeaderCell,
  VFTableBody,
  VFTableRow,
  VFTableCell,
  VFLoadingTableRows,
  VFModal,
  cn,
} from '@vidyafloww/ui';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  Shield,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { apiClient, getAuthToken } from '@vidyafloww/api';
import { ROLE_LABELS, ROLES, getUserTypeLabel } from '@vidyafloww/constants';
import { escapeCsvCell, formatAuditAction, formatAuditTarget } from '@vidyafloww/utils';

export const Route = createFileRoute('/audit')({
  component: AuditLogPage,
});

const AUDIT_PAGE_SIZE = 25;

interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  rawRole: string;
  rawId: string;
  schoolId: string | null;
  action: string;
  rawAction: string;
  target: string;
  category: 'Auth' | 'Students' | 'Exams' | 'Finance' | 'Settings' | 'Gate' | 'Permissions' | 'Storage';
  ip: string;
  status: 'Success' | 'Warning' | 'Blocked';
  metadata: Record<string, unknown>;
}

const ROLE_OPTIONS = [
  { label: 'All Roles', value: 'All' },
  { label: ROLE_LABELS[ROLES.PLATFORM_ADMIN], value: ROLES.PLATFORM_ADMIN },
  { label: ROLE_LABELS[ROLES.PLATFORM_EXECUTIVE], value: ROLES.PLATFORM_EXECUTIVE },
  { label: ROLE_LABELS[ROLES.SCHOOL_ADMIN], value: ROLES.SCHOOL_ADMIN },
  { label: ROLE_LABELS[ROLES.SCHOOL_EXECUTIVE], value: ROLES.SCHOOL_EXECUTIVE },
  { label: ROLE_LABELS[ROLES.TEACHER], value: ROLES.TEACHER },
  { label: ROLE_LABELS[ROLES.PARENT], value: ROLES.PARENT },
  { label: ROLE_LABELS[ROLES.STUDENT], value: ROLES.STUDENT },
  { label: ROLE_LABELS[ROLES.DEMO], value: ROLES.DEMO },
];

const CATEGORY_OPTIONS = [
  { label: 'All Categories', value: 'All' },
  { label: 'Authentication & Access', value: 'Auth' },
  { label: 'Admissions & Students', value: 'Students' },
  { label: 'Exams & Grades', value: 'Exams' },
  { label: 'Finance & Fees', value: 'Finance' },
  { label: 'Settings & Branding', value: 'Settings' },
  { label: 'Permissions & RBAC', value: 'Permissions' },
  { label: 'Storage & Files', value: 'Storage' },
  { label: 'Gate Biometrics', value: 'Gate' },
];

const STATUS_OPTIONS = [
  { label: 'All Statuses', value: 'All' },
  { label: 'Success (200 OK)', value: 'Success' },
  { label: 'Blocked (403 Forbidden)', value: 'Blocked' },
  { label: 'Warning (400 Alert)', value: 'Warning' },
];

function safeFormatMetadata(metadata: Record<string, unknown>): string {
  try {
    return JSON.stringify(metadata, null, 2);
  } catch {
    return '{}';
  }
}

function AuditLogPage() {
  const { addNotification } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  React.useEffect(() => { document.title = t('page.audit') + ' – VidyaFloww'; }, [t]);

  // Filters State
  const [searchQuery, setSearchQuery] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');
  const [selectedRoleFilter, setSelectedRoleFilter] = React.useState<string>('All');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = React.useState<string>('All');
  const [selectedStatusFilter, setSelectedStatusFilter] = React.useState<string>('All');

  // Pagination State
  const [page, setPage] = React.useState(1);
  const [totalCount, setTotalCount] = React.useState(0);
  const [hasNextPage, setHasNextPage] = React.useState(false);
  const [hasPreviousPage, setHasPreviousPage] = React.useState(false);

  // Detail modal state
  const [selectedLog, setSelectedLog] = React.useState<AuditLogEntry | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Live server audit log state (zero simulated/fake events)
  const [liveStreamLogs, setLiveStreamLogs] = React.useState<AuditLogEntry[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const fetchSeqRef = React.useRef(0);

  const fetchAuditEvents = React.useCallback(async () => {
    if (!getAuthToken()) {
      setIsLoadingLogs(false);
      return;
    }
    const seq = ++fetchSeqRef.current;
    setIsLoadingLogs(true);
    setLoadError(null);
    try {
      const params: Record<string, string> = {
        page: String(page),
        page_size: String(AUDIT_PAGE_SIZE),
      };
      if (selectedRoleFilter !== 'All') params.role = selectedRoleFilter;
      if (selectedCategoryFilter !== 'All') params.category = selectedCategoryFilter;
      if (selectedStatusFilter !== 'All') params.status = selectedStatusFilter;
      if (debouncedSearch) params.search = debouncedSearch;
      const res = await apiClient.get('/audit/events/', { params });
      if (seq !== fetchSeqRef.current) return;
      const payload = res.data;
      const rows = payload?.results ?? payload?.data ?? [];
      const count = typeof payload?.count === 'number'
        ? payload.count
        : (Array.isArray(rows) ? rows.length : 0);
      setTotalCount(count);
      setHasNextPage(Boolean(payload?.next));
      setHasPreviousPage(Boolean(payload?.previous));

      const validCategories = ['Auth', 'Students', 'Exams', 'Finance', 'Settings', 'Gate', 'Permissions', 'Storage'];
      const mapped: AuditLogEntry[] = (Array.isArray(rows) ? rows : []).map((r: Record<string, unknown>, idx: number) => {
        const rawId = String(r.id ?? `row-${idx}`);
        const rawRole = String(r.actor_role_label || '').trim().toUpperCase();
        const rawAction = String(r.action || 'EVENT');
        const metadata = (r.metadata_json && typeof r.metadata_json === 'object' && !Array.isArray(r.metadata_json))
          ? (r.metadata_json as Record<string, unknown>)
          : {};
        return {
          rawId,
          id: rawId.slice(0, 8).toUpperCase(),
          schoolId: r.school_id ? String(r.school_id) : null,
          timestamp: r.created_at ? new Date(String(r.created_at)).toLocaleString('en-IN') : '—',
          actor: String(r.actor_name || 'System'),
          rawRole,
          role: rawRole ? getUserTypeLabel(rawRole) : 'System',
          rawAction,
          action: formatAuditAction(rawAction),
          target: formatAuditTarget(String(r.target_type || 'Resource'), r.target_id ? String(r.target_id) : undefined),
          category: (validCategories.includes(String(r.category))
            ? String(r.category)
            : 'Settings') as AuditLogEntry['category'],
          ip: r.ip_address ? String(r.ip_address) : '—',
          status: (['Success', 'Warning', 'Blocked'].includes(String(r.status))
            ? String(r.status)
            : 'Success') as AuditLogEntry['status'],
          metadata,
        };
      });
      setLiveStreamLogs(mapped);
    } catch (err) {
      if (seq === fetchSeqRef.current) {
        setLoadError(err instanceof Error ? err.message : 'Unable to load audit events.');
      }
    } finally {
      if (seq === fetchSeqRef.current) {
        setIsLoadingLogs(false);
      }
    }
  }, [page, selectedRoleFilter, selectedCategoryFilter, selectedStatusFilter, debouncedSearch]);

  React.useEffect(() => {
    fetchAuditEvents();
  }, [fetchAuditEvents]);

  const handleExportAuditLogs = () => {
    const headers = ['Event ID', 'Timestamp', 'Actor', 'Role', 'Action', 'Target', 'Category', 'IP', 'Status'];
    const rows = filteredLogs.map((log) =>
      [log.id, log.timestamp, log.actor, log.role, log.action, log.target, log.category, log.ip, log.status]
        .map(escapeCsvCell)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vidyafloww-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    addNotification({
      title: 'Audit Log Exported',
      description: `Exported ${filteredLogs.length} audit event(s) from page ${page} as CSV.`,
      type: 'success',
    });
  };

  const handleResetFilters = () => {
    setSelectedRoleFilter('All');
    setSelectedCategoryFilter('All');
    setSelectedStatusFilter('All');
    setSearchQuery('');
    setDebouncedSearch('');
    setPage(1);
  };

  const hasActiveFilters = selectedRoleFilter !== 'All' || selectedCategoryFilter !== 'All' || selectedStatusFilter !== 'All' || Boolean(searchQuery);

  const filteredLogs = React.useMemo(() => {
    return liveStreamLogs.filter((log) => {
      const matchesRole =
        selectedRoleFilter === 'All' ||
        log.rawRole === selectedRoleFilter.toUpperCase();
      const matchesCategory = selectedCategoryFilter === 'All' || log.category === selectedCategoryFilter;
      const matchesStatus = selectedStatusFilter === 'All' || log.status === selectedStatusFilter;
      return matchesRole && matchesCategory && matchesStatus;
    });
  }, [liveStreamLogs, selectedRoleFilter, selectedCategoryFilter, selectedStatusFilter]);

  const totalPages = Math.max(1, Math.ceil(totalCount / AUDIT_PAGE_SIZE));
  const rangeStart = totalCount === 0 ? 0 : (page - 1) * AUDIT_PAGE_SIZE + 1;
  const rangeEnd = totalCount === 0 ? 0 : Math.min(totalCount, (page - 1) * AUDIT_PAGE_SIZE + liveStreamLogs.length);

  return (
    <VFPageContainer className="overflow-hidden space-y-3 sm:space-y-3.5 lg:space-y-4">
      {/* 1. Sleek Header Toolbar Box */}
      <VFPageToolbar>
        <div className="flex items-center gap-3">
          <Link to="/settings">
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 px-2.5 text-xs font-bold rounded-[4px]"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'सेटिंग्स' : 'Settings'}
            </VFButton>
          </Link>

          <VFBadge variant="outline" className="rounded-[3px] text-[10px] font-mono font-bold">
            {totalCount} {isHindi ? 'इवेंट्स' : 'Events'}
          </VFBadge>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <VFButton
            size="sm"
            variant="outline"
            onClick={fetchAuditEvents}
            disabled={isLoadingLogs}
            className="h-8 px-3 text-xs font-bold rounded-[4px]"
            leftIcon={<RotateCcw className={isLoadingLogs ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />}
          >
            {isHindi ? 'रिफ्रेश' : 'Refresh'}
          </VFButton>

          <Link to="/security">
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 px-3 text-xs font-bold rounded-[4px]"
              leftIcon={<Shield className="h-3.5 w-3.5 text-rose-700" />}
            >
              {isHindi ? 'सुरक्षा व अनुमतियां ↗' : 'Security & Roles ↗'}
            </VFButton>
          </Link>

          <VFButton
            size="sm"
            variant="outline"
            disabled={isLoadingLogs || filteredLogs.length === 0}
            onClick={handleExportAuditLogs}
            className="h-8 px-3.5 text-xs font-bold rounded-[4px]"
            leftIcon={<Download className="h-3.5 w-3.5" />}
          >
            {t('action.export')}
          </VFButton>
        </div>
      </VFPageToolbar>

      {/* 2. Interactive Global Search & VFSelect Dropdown Filters Bar */}
      <div className="p-2.5 rounded-[4px] bg-white border border-border/80 flex flex-wrap items-center justify-between gap-2.5 shrink-0 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          {/* Global VFSearchBar Search */}
          <div className="flex-1 min-w-[220px]">
            <VFSearchBar
              size="sm"
              value={searchQuery}
              onChange={setSearchQuery}
              onSearch={(val) => {
                setSearchQuery(val);
                setDebouncedSearch(val.trim());
                setPage(1);
              }}
              placeholder={isHindi ? "एक्टर, एक्शन, टारगेट, आईपी या इवेंट आईडी से खोजें..." : "Search logs by actor, action, target, type, or IP..."}
              showShortcut={false}
              className="w-full max-w-none"
            />
          </div>

          {/* Global VFSelect Role Filter */}
          <VFSelect
            size="sm"
            value={selectedRoleFilter}
            onChange={(e) => {
              setSelectedRoleFilter(String(e.target.value));
              setPage(1);
            }}
            options={ROLE_OPTIONS}
            className="w-40 shrink-0 bg-white border-border rounded-[4px]"
          />

          {/* Global VFSelect Category Filter */}
          <VFSelect
            size="sm"
            value={selectedCategoryFilter}
            onChange={(e) => {
              setSelectedCategoryFilter(String(e.target.value));
              setPage(1);
            }}
            options={CATEGORY_OPTIONS}
            className="w-40 shrink-0 bg-white border-border rounded-[4px]"
          />

          {/* Global VFSelect Status Filter */}
          <VFSelect
            size="sm"
            value={selectedStatusFilter}
            onChange={(e) => {
              setSelectedStatusFilter(String(e.target.value));
              setPage(1);
            }}
            options={STATUS_OPTIONS}
            className="w-36 shrink-0 bg-white border-border rounded-[4px]"
          />
        </div>

        {hasActiveFilters && (
          <VFButton
            size="sm"
            variant="outline"
            onClick={handleResetFilters}
            className="h-8 px-3 text-xs rounded-[4px]"
            leftIcon={<RotateCcw className="h-3 w-3" />}
          >
            {isHindi ? 'फ़िल्टर रीसेट करें' : 'Reset'}
          </VFButton>
        )}
      </div>

      {/* 3. Global VFTable Live Audit Logs with Category Tab Strip */}
      <VFCard
        className="bg-slate-50 border-border/90 flex-1 min-h-0 flex flex-col overflow-hidden"
        bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        <div
          role="tablist"
          aria-label={isHindi ? 'ऑडिट श्रेणी' : 'Audit categories'}
          className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-border bg-slate-50 px-2 pt-2 shrink-0"
        >
          {([
            { value: 'All', label: isHindi ? 'सभी' : 'All' },
            { value: 'Auth', label: isHindi ? 'ऑथ' : 'Auth' },
            { value: 'Students', label: isHindi ? 'छात्र' : 'Students' },
            { value: 'Exams', label: isHindi ? 'परीक्षा' : 'Exams' },
            { value: 'Finance', label: isHindi ? 'वित्त' : 'Finance' },
            { value: 'Settings', label: isHindi ? 'सेटिंग्स' : 'Settings' },
          ] as const).map((tab) => {
            const isSelected = selectedCategoryFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setSelectedCategoryFilter(tab.value);
                  setPage(1);
                }}
                className={cn(
                  'shrink-0 px-3 py-1.5 text-xs font-semibold border border-b-0 rounded-t-[4px] transition-colors cursor-pointer whitespace-nowrap',
                  isSelected
                    ? 'bg-white border-border text-primary -mb-px pb-[7px]'
                    : 'bg-transparent border-transparent text-muted-foreground hover:text-foreground hover:bg-white/60',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <VFTable containerClassName="border-0 rounded-none flex-1 min-h-0" className="w-full">
          <VFTableHead className="bg-slate-100">
            <VFTableRow>
              <VFTableHeaderCell>{isHindi ? 'इवेंट आईडी' : 'Event ID'}</VFTableHeaderCell>
              <VFTableHeaderCell>{isHindi ? 'समय व तारीख' : 'Timestamp'}</VFTableHeaderCell>
              <VFTableHeaderCell>{isHindi ? 'उपयोगकर्ता' : 'Actor Details'}</VFTableHeaderCell>
              <VFTableHeaderCell>{isHindi ? 'रोल' : 'Role Tier'}</VFTableHeaderCell>
              <VFTableHeaderCell>{isHindi ? 'कार्रवाई' : 'Action Performed'}</VFTableHeaderCell>
              <VFTableHeaderCell>{isHindi ? 'श्रेणी' : 'Category'}</VFTableHeaderCell>
              <VFTableHeaderCell>{isHindi ? 'टारगेट मॉड्यूल' : 'Target Scope'}</VFTableHeaderCell>
              <VFTableHeaderCell className="font-mono">{isHindi ? 'क्लाइंट आईपी' : 'Client IP'}</VFTableHeaderCell>
              <VFTableHeaderCell align="right">{t('col.status')}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {isLoadingLogs ? (
              <VFLoadingTableRows rows={8} cols={9} />
            ) : loadError ? (
              <VFTableRow>
                <VFTableCell colSpan={9} className="text-center py-12 text-rose-700 font-semibold">
                  {loadError}
                </VFTableCell>
              </VFTableRow>
            ) : filteredLogs.length > 0 ? (
              filteredLogs.map((log) => (
                <VFTableRow
                  key={log.rawId}
                  onClick={() => setSelectedLog(log)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedLog(log);
                    }
                  }}
                  tabIndex={0}
                  title={isHindi ? 'विवरण देखने के लिए क्लिक करें' : 'Click to inspect event metadata'}
                  className="hover:bg-slate-100 cursor-pointer focus-visible:outline-none focus-visible:bg-slate-100"
                >
                  <VFTableCell className="font-mono font-bold text-primary">{log.id}</VFTableCell>
                  <VFTableCell className="text-muted-foreground whitespace-nowrap">{log.timestamp}</VFTableCell>
                  <VFTableCell className="font-bold text-foreground">{log.actor}</VFTableCell>
                  <VFTableCell>
                    <VFBadge variant="outline" className="text-[10px] font-bold">
                      {log.role}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell className="font-semibold text-foreground">{log.action}</VFTableCell>
                  <VFTableCell>
                    <VFBadge variant="outline" className="text-[10px] font-mono">
                      {log.category}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell className="text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <span>{log.target}</span>
                      {log.schoolId === null && (
                        <VFBadge variant="outline" className="text-[9px] font-mono uppercase rounded-[2px]">
                          {isHindi ? 'टेनेंट' : 'Tenant'}
                        </VFBadge>
                      )}
                    </div>
                  </VFTableCell>
                  <VFTableCell className="font-mono text-[11px] text-foreground">{log.ip}</VFTableCell>
                  <VFTableCell align="right">
                    <VFBadge
                      variant={log.status === 'Success' ? 'success' : log.status === 'Blocked' ? 'danger' : 'warning'}
                      className="text-[10px] font-bold"
                    >
                      {log.status === 'Success'
                        ? (isHindi ? 'सफल' : 'Success')
                        : log.status === 'Blocked'
                        ? (isHindi ? 'ब्लॉक' : 'Blocked')
                        : (isHindi ? 'चेतावनी' : 'Warning')}
                    </VFBadge>
                  </VFTableCell>
                </VFTableRow>
              ))
            ) : (
              <VFTableRow>
                <VFTableCell colSpan={9} className="text-center py-12 text-muted-foreground font-semibold">
                  {isHindi ? 'वर्तमान फ़िल्टर से मेल खाता कोई सुरक्षा ऑडिट इवेंट नहीं मिला।' : 'No security audit events matching current filter criteria.'}
                </VFTableCell>
              </VFTableRow>
            )}
          </VFTableBody>
        </VFTable>

        {/* Pagination Footer */}
        <div className="px-3 py-2 border-t border-border bg-white flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
          <span className="text-muted-foreground font-medium">
            {totalCount === 0
              ? (isHindi ? '0 इवेंट्स' : 'Showing 0 events')
              : (isHindi
                  ? `${totalCount} में से ${rangeStart}–${rangeEnd} दिखा रहे हैं`
                  : `Showing ${rangeStart}–${rangeEnd} of ${totalCount} events`)}
          </span>
          <div className="flex items-center gap-2">
            <VFButton
              size="sm"
              variant="outline"
              disabled={isLoadingLogs || !hasPreviousPage || page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 px-2.5 text-xs font-bold rounded-[4px]"
              leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'पिछला' : 'Prev'}
            </VFButton>
            <span className="font-mono font-bold text-foreground px-1">
              {isHindi ? `पृष्ठ ${page} / ${totalPages}` : `Page ${page} / ${totalPages}`}
            </span>
            <VFButton
              size="sm"
              variant="outline"
              disabled={isLoadingLogs || !hasNextPage || page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="h-7 px-2.5 text-xs font-bold rounded-[4px]"
              rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'अगला' : 'Next'}
            </VFButton>
          </div>
        </div>
      </VFCard>

      {/* 4. Audit Event Metadata Detail Modal */}
      <VFModal
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={selectedLog ? `${selectedLog.action} (${selectedLog.id})` : 'Audit Event Details'}
        description={selectedLog ? `${selectedLog.timestamp} · ${selectedLog.rawAction}` : undefined}
        className="max-w-xl"
        footerActions={
          <VFButton
            size="sm"
            variant="outline"
            className="h-8 px-3 text-xs font-bold rounded-[4px]"
            onClick={() => setSelectedLog(null)}
          >
            {isHindi ? 'बंद करें' : 'Close'}
          </VFButton>
        }
      >
        {selectedLog && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-2 rounded-[4px] bg-slate-50 border border-border">
                <span className="text-[10px] font-bold uppercase text-muted-foreground block">
                  {isHindi ? 'उपयोगकर्ता' : 'Actor'}
                </span>
                <span className="font-bold text-foreground">{selectedLog.actor}</span>
              </div>
              <div className="p-2 rounded-[4px] bg-slate-50 border border-border">
                <span className="text-[10px] font-bold uppercase text-muted-foreground block">
                  {isHindi ? 'रोल' : 'Role'}
                </span>
                <span className="font-bold text-foreground">
                  {selectedLog.role}
                  {selectedLog.rawRole ? (
                    <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">({selectedLog.rawRole})</span>
                  ) : null}
                </span>
              </div>
              <div className="p-2 rounded-[4px] bg-slate-50 border border-border">
                <span className="text-[10px] font-bold uppercase text-muted-foreground block">
                  {isHindi ? 'टारगेट' : 'Target'}
                </span>
                <span className="font-semibold text-foreground break-all">{selectedLog.target}</span>
              </div>
              <div className="p-2 rounded-[4px] bg-slate-50 border border-border">
                <span className="text-[10px] font-bold uppercase text-muted-foreground block">
                  {isHindi ? 'क्लाइंट आईपी व दायरा' : 'IP & Scope'}
                </span>
                <span className="font-mono font-semibold text-foreground">
                  {selectedLog.ip} · {selectedLog.schoolId === null ? 'Tenant-wide' : 'School'}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase text-muted-foreground block">
                {isHindi ? 'मेटाडेटा (JSON)' : 'Event Metadata (JSON)'}
              </span>
              {Object.keys(selectedLog.metadata).length > 0 ? (
                <pre className="p-3 rounded-[4px] bg-slate-900 text-slate-100 font-mono text-[11px] leading-relaxed overflow-auto max-h-64 whitespace-pre-wrap break-all border border-border">
                  {safeFormatMetadata(selectedLog.metadata)}
                </pre>
              ) : (
                <div className="p-3 rounded-[4px] bg-slate-50 border border-dashed border-border text-muted-foreground">
                  {isHindi ? 'इस इवेंट के लिए कोई अतिरिक्त मेटाडेटा दर्ज नहीं है।' : 'No additional metadata recorded for this event.'}
                </div>
              )}
            </div>
          </div>
        )}
      </VFModal>
    </VFPageContainer>
  );
}
