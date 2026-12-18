import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  VFPageContainer,
  VFPageToolbar,
  VFCard,
  VFButton,
  VFBadge,
  VFSelect,
  VFInput,
  VFTable,
  VFTableHead,
  VFTableHeaderCell,
  VFTableBody,
  VFTableRow,
  VFTableCell,
} from '@vidyafloww/ui';
import {
  ArrowLeft,
  Search,
  Download,
  Terminal,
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

interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  rawId: string;
  action: string;
  target: string;
  category: 'Auth' | 'Students' | 'Exams' | 'Finance' | 'Settings' | 'Gate' | 'Permissions' | 'Storage';
  ip: string;
  status: 'Success' | 'Warning' | 'Blocked';
}

const ROLE_OPTIONS = [
  { label: 'All Roles', value: 'All' },
  { label: ROLE_LABELS[ROLES.SUPER_ADMIN], value: ROLES.SUPER_ADMIN },
  { label: ROLE_LABELS[ROLES.SUPER_EXECUTIVE], value: ROLES.SUPER_EXECUTIVE },
  { label: ROLE_LABELS[ROLES.SCHOOL_ADMIN], value: ROLES.SCHOOL_ADMIN },
  { label: ROLE_LABELS[ROLES.SCHOOL_EXECUTIVE], value: ROLES.SCHOOL_EXECUTIVE },
  { label: ROLE_LABELS[ROLES.STAFF], value: ROLES.STAFF },
  { label: ROLE_LABELS[ROLES.PARENT], value: ROLES.PARENT },
  { label: ROLE_LABELS[ROLES.STUDENT], value: ROLES.STUDENT },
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

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 300);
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
      const params: Record<string, string> = {};
      if (selectedCategoryFilter !== 'All') params.category = selectedCategoryFilter;
      if (selectedStatusFilter !== 'All') params.status = selectedStatusFilter;
      if (debouncedSearch) params.search = debouncedSearch;
      const res = await apiClient.get('/audit/events/', { params });
      if (seq !== fetchSeqRef.current) return;
      const rows = res.data?.results ?? res.data?.data ?? [];
      const validCategories = ['Auth', 'Students', 'Exams', 'Finance', 'Settings', 'Gate', 'Permissions', 'Storage'];
      const mapped: AuditLogEntry[] = (Array.isArray(rows) ? rows : []).map((r: Record<string, unknown>, idx: number) => {
        const rawId = String(r.id ?? `row-${idx}`);
        return {
          rawId,
          id: rawId.slice(0, 8).toUpperCase(),
          timestamp: r.created_at ? new Date(String(r.created_at)).toLocaleString('en-IN') : '—',
          actor: String(r.actor_name || 'System'),
          role: getUserTypeLabel(String(r.actor_role_label || 'STAFF')),
          action: formatAuditAction(String(r.action || 'EVENT')),
          target: formatAuditTarget(String(r.target_type || 'Resource'), r.target_id ? String(r.target_id) : undefined),
          category: (validCategories.includes(String(r.category))
            ? String(r.category)
            : 'Settings') as AuditLogEntry['category'],
          ip: r.ip_address ? String(r.ip_address) : '—',
          status: (['Success', 'Warning', 'Blocked'].includes(String(r.status))
            ? String(r.status)
            : 'Success') as AuditLogEntry['status'],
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
  }, [selectedCategoryFilter, selectedStatusFilter, debouncedSearch]);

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
      description: `Exported ${filteredLogs.length} audit event(s) as CSV.`,
      type: 'success',
    });
  };

  const handleResetFilters = () => {
    setSelectedRoleFilter('All');
    setSelectedCategoryFilter('All');
    setSelectedStatusFilter('All');
    setSearchQuery('');
  };

  const hasActiveFilters = selectedRoleFilter !== 'All' || selectedCategoryFilter !== 'All' || selectedStatusFilter !== 'All' || Boolean(searchQuery);

  const filteredLogs = React.useMemo(() => {
    return liveStreamLogs.filter((log) => {
      const matchesSearch =
        log.actor.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.target.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.ip.includes(searchQuery);

      const matchesRole = selectedRoleFilter === 'All' || log.role.toLowerCase().includes(selectedRoleFilter.toLowerCase());
      const matchesCategory = selectedCategoryFilter === 'All' || log.category === selectedCategoryFilter;
      const matchesStatus = selectedStatusFilter === 'All' || log.status === selectedStatusFilter;

      return matchesSearch && matchesRole && matchesCategory && matchesStatus;
    });
  }, [liveStreamLogs, searchQuery, selectedRoleFilter, selectedCategoryFilter, selectedStatusFilter]);

  return (
    <VFPageContainer className="space-y-3 sm:space-y-3.5 lg:space-y-4">
      {/* 1. Sleek Header Toolbar Box */}
      <VFPageToolbar>
        <div className="flex items-center gap-3">
          <Link to="/settings">
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 px-2.5 text-xs font-bold rounded-[4px] bg-white hover:bg-slate-100 border-border text-foreground"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'सेटिंग्स' : 'Settings'}
            </VFButton>
          </Link>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-white border border-border/80 text-xs font-mono font-bold text-foreground">
              <Terminal className="h-3.5 w-3.5 text-emerald-700" />
              <span>{isHindi ? 'ऑडिट लॉग रजिस्टर' : 'Audit Logs & Activity Trail'}</span>
            </div>
            <VFBadge variant="outline" className="text-[10px] font-mono font-bold">
              {filteredLogs.length} Events
            </VFBadge>
          </div>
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
          {/* Global VFInput Search */}
          <div className="flex-1 min-w-[220px]">
            <VFInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isHindi ? "एक्टर, एक्शन, टारगेट, आईपी या इवेंट आईडी से खोजें..." : "Search logs by actor, action, target, IP, or event ID..."}
              leftIcon={<Search className="h-3.5 w-3.5" />}
              className="bg-white border-border h-8 text-xs rounded-[4px]"
            />
          </div>

          {/* Global VFSelect Role Filter */}
          <VFSelect
            value={selectedRoleFilter}
            onChange={(e) => setSelectedRoleFilter(String(e.target.value))}
            options={ROLE_OPTIONS}
            className="w-40 shrink-0 bg-white border-border h-8 text-xs rounded-[4px]"
          />

          {/* Global VFSelect Category Filter */}
          <VFSelect
            value={selectedCategoryFilter}
            onChange={(e) => setSelectedCategoryFilter(String(e.target.value))}
            options={CATEGORY_OPTIONS}
            className="w-40 shrink-0 bg-white border-border h-8 text-xs rounded-[4px]"
          />

          {/* Global VFSelect Status Filter */}
          <VFSelect
            value={selectedStatusFilter}
            onChange={(e) => setSelectedStatusFilter(String(e.target.value))}
            options={STATUS_OPTIONS}
            className="w-36 shrink-0 bg-white border-border h-8 text-xs rounded-[4px]"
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

      {/* 3. Global VFTable Live Audit Logs */}
      <VFCard className="bg-slate-50 border-border/90" bodyClassName="p-0 overflow-x-auto no-scrollbar">
        <VFTable className="rounded-none border-0 w-full">
          <VFTableHead className="bg-slate-100">
            <VFTableRow>
              <VFTableHeaderCell className="py-3 px-4 text-xs font-bold text-muted-foreground">{isHindi ? 'इवेंट आईडी' : 'Event ID'}</VFTableHeaderCell>
              <VFTableHeaderCell className="py-3 px-3 text-xs font-bold text-muted-foreground">{isHindi ? 'समय व तारीख' : 'Timestamp'}</VFTableHeaderCell>
              <VFTableHeaderCell className="py-3 px-3 text-xs font-bold text-muted-foreground">{isHindi ? 'उपयोगकर्ता' : 'Actor Details'}</VFTableHeaderCell>
              <VFTableHeaderCell className="py-3 px-3 text-xs font-bold text-muted-foreground">{isHindi ? 'रोल' : 'Role Tier'}</VFTableHeaderCell>
              <VFTableHeaderCell className="py-3 px-3 text-xs font-bold text-muted-foreground">{isHindi ? 'कार्रवाई' : 'Action Performed'}</VFTableHeaderCell>
              <VFTableHeaderCell className="py-3 px-3 text-xs font-bold text-muted-foreground">{isHindi ? 'श्रेणी' : 'Category'}</VFTableHeaderCell>
              <VFTableHeaderCell className="py-3 px-3 text-xs font-bold text-muted-foreground">{isHindi ? 'टारगेट मॉड्यूल' : 'Target Scope'}</VFTableHeaderCell>
              <VFTableHeaderCell className="py-3 px-3 text-xs font-bold text-muted-foreground font-mono">{isHindi ? 'क्लाइंट आईपी' : 'Client IP'}</VFTableHeaderCell>
              <VFTableHeaderCell className="py-3 px-4 text-xs font-bold text-muted-foreground text-right">{t('col.status')}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {isLoadingLogs ? (
              <VFTableRow>
                <VFTableCell colSpan={9} className="text-center py-12 text-muted-foreground font-semibold">
                  {isHindi ? 'ऑडिट इवेंट्स लोड हो रहे हैं...' : 'Loading live audit events...'}
                </VFTableCell>
              </VFTableRow>
            ) : loadError ? (
              <VFTableRow>
                <VFTableCell colSpan={9} className="text-center py-12 text-rose-700 font-semibold">
                  {loadError}
                </VFTableCell>
              </VFTableRow>
            ) : filteredLogs.length > 0 ? (
              filteredLogs.map((log) => (
                <VFTableRow key={log.rawId} className="hover:bg-slate-100">
                  <VFTableCell className="py-3 px-4 font-mono font-bold text-primary text-xs">{log.id}</VFTableCell>
                  <VFTableCell className="py-3 px-3 text-muted-foreground whitespace-nowrap text-xs">{log.timestamp}</VFTableCell>
                  <VFTableCell className="py-3 px-3 font-bold text-foreground text-xs">{log.actor}</VFTableCell>
                  <VFTableCell className="py-3 px-3">
                    <VFBadge variant="outline" className="text-[10px] font-bold">
                      {log.role}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell className="py-3 px-3 font-semibold text-foreground text-xs">{log.action}</VFTableCell>
                  <VFTableCell className="py-3 px-3">
                    <VFBadge variant="outline" className="text-[10px] font-mono">
                      {log.category}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell className="py-3 px-3 text-muted-foreground text-xs">{log.target}</VFTableCell>
                  <VFTableCell className="py-3 px-3 font-mono text-[11px] text-foreground">{log.ip}</VFTableCell>
                  <VFTableCell className="py-3 px-4 text-right">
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
      </VFCard>
    </VFPageContainer>
  );
}
