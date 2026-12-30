import * as React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import { API_ENDPOINTS, ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFPageContainer,
  VFPageToolbar,
  VFButton,
  VFBadge,
  VFDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTextarea,
  VFTabs,
  cn,
} from '@vidyafloww/ui';
import {
  MessageSquareWarning,
  CheckCircle2,
  Clock,
  Plus,
  Check,
  Building2,
  RefreshCw,
} from 'lucide-react';

export const Route = createFileRoute('/complaints')({
  component: ComplaintsManagementPage,
});

interface GrievanceTicket {
  id: string;
  complainantType: 'Parent' | 'Student' | 'Faculty' | 'Staff';
  complainantName: string;
  category: 'Transport' | 'Academics' | 'Hostel' | 'Fees & Accounts' | 'Facilities';
  subject: string;
  description: string;
  priority: 'Urgent' | 'High' | 'Medium' | 'Low';
  lodgedDate: string;
  assignedOfficer: string;
  status: 'Open' | 'In Progress' | 'Resolved';
  resolutionNotes?: string;
  expectedSLA: string;
}

function ComplaintsManagementPage() {
  const membership = useGlobalStore((state) => state.activeMembership);
  const branch = useGlobalStore((state) => state.activeBranchId);
  return <ComplaintsWorkspace key={`${membership?.id ?? ''}:${branch ?? ''}`} />;
}

function ComplaintsWorkspace() {
  const { t, lang } = useTranslation();
  const { authStatus, activeMembership, memberships, addNotification, hasDivisionAccess } = useGlobalStore();
  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const hasAdminOrExec =
    effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
    effectiveRoles.includes(ROLES.PRINCIPAL) ||
    effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE);
  const isFamily =
    !hasAdminOrExec &&
    (effectiveRoles.includes(ROLES.PARENT) ||
      effectiveRoles.includes(ROLES.STUDENT) ||
      effectiveRoles.includes(ROLES.TEACHER));
  const canResolve =
    (hasAdminOrExec || !effectiveRoles.includes(ROLES.TEACHER)) &&
    hasDivisionAccess('complaints_grievances', 'edit');
  const isHindi = lang === 'hi';

  React.useEffect(() => {
    document.title = (isHindi ? 'शिकायतें व निवारण' : 'Complaints & Grievances') + ' – AdarshFlow';
  }, [isHindi]);

  const [activeTab, setActiveTab] = React.useState<'registry' | 'queue'>('registry');
  const [grievances, setGrievances] = React.useState<GrievanceTicket[]>([]);
  const [backendIdByCode, setBackendIdByCode] = React.useState<Record<string, string>>({});
  const [isLoadingGrievances, setIsLoadingGrievances] = React.useState<boolean>(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const addNotificationRef = React.useRef(addNotification);
  React.useEffect(() => {
    addNotificationRef.current = addNotification;
  }, [addNotification]);

  // Sync grievances from Django backend (/api/v1/engagement/complaints/)
  const loadGrievances = React.useCallback(async () => {
    setIsLoadingGrievances(true);
    setLoadError(null);
    try {
      const res = await apiClient.get(API_ENDPOINTS.ENGAGEMENT.COMPLAINTS);
      const rows = extractApiList<{
        id: string;
        ticket_number: string;
        complainant_type: string;
        complainant_name: string;
        category: string;
        subject: string;
        description: string;
        priority: string;
        assigned_officer: string;
        status: string;
        resolution_notes?: string;
        expected_sla: string;
        created_at?: string;
      }>(res);
      const idMap: Record<string, string> = {};
      const mapped: GrievanceTicket[] = rows.map((r) => {
        const displayId = r.ticket_number || r.id;
        idMap[displayId] = r.id;
        return {
          id: displayId,
          complainantType: (r.complainant_type as GrievanceTicket['complainantType']) || 'Parent',
          complainantName: r.complainant_name,
          category: (r.category as GrievanceTicket['category']) || 'Transport',
          subject: r.subject,
          description: r.description,
          priority: (r.priority as GrievanceTicket['priority']) || 'High',
          lodgedDate: r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN') : 'Synced',
          assignedOfficer: r.assigned_officer || 'Department In-Charge',
          status: (r.status as GrievanceTicket['status']) || 'Open',
          resolutionNotes: r.resolution_notes,
          expectedSLA: r.expected_sla || 'Within 48 Hours',
        };
      });
      setBackendIdByCode(idMap);
      setGrievances(mapped);
    } catch (err) {
      const status = (err as { status?: number } | null)?.status;
      // Avoid flashing a spurious error toast while the global auth handler redirects on 401.
      if (status === 401) return;
      const message = err instanceof Error ? err.message : (isHindi ? 'शिकायतें लोड नहीं हो सकीं।' : 'Unable to load complaints.');
      setLoadError(message);
      addNotificationRef.current({
        title: isHindi ? 'शिकायतें लोड नहीं हुईं' : 'Failed to Load Complaints',
        description: message,
        type: 'error',
      });
    } finally {
      setIsLoadingGrievances(false);
    }
  }, [isHindi]);

  React.useEffect(() => {
    if (authStatus !== 'authenticated') return;
    void loadGrievances();
  }, [authStatus, loadGrievances]);
  const [statusFilter, setStatusFilter] = React.useState<'All' | 'Open' | 'In Progress' | 'Resolved'>('All');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('All');
  const [searchGrievance, setSearchGrievance] = React.useState('');

  const [isLodgeModalOpen, setIsLodgeModalOpen] = React.useState(false);

  // Support direct task shortcut `/complaints?action=new`
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('action') === 'new') {
      setIsLodgeModalOpen(true);
    }
  }, []);
  const [viewingTicket, setViewingTicket] = React.useState<GrievanceTicket | null>(null);
  const [resolveTargetId, setResolveTargetId] = React.useState<string | null>(null);
  const [resolutionNotesInput, setResolutionNotesInput] = React.useState('');
  const [isResolving, setIsResolving] = React.useState(false);

  // New Grievance form
  const [complainantName, setComplainantName] = React.useState('');
  const [complainantType, setComplainantType] = React.useState<'Parent' | 'Student' | 'Faculty' | 'Staff'>('Parent');
  const [ticketCategory, setTicketCategory] = React.useState<'Transport' | 'Academics' | 'Hostel' | 'Fees & Accounts' | 'Facilities'>('Transport');
  const [ticketSubject, setTicketSubject] = React.useState('');
  const [ticketPriority, setTicketPriority] = React.useState<'Urgent' | 'High' | 'Medium' | 'Low'>('High');
  const [ticketDesc, setTicketDesc] = React.useState('');
  const [isSubmittingTicket, setIsSubmittingTicket] = React.useState(false);

  const slaByPriority: Record<'Urgent' | 'High' | 'Medium' | 'Low', string> = {
    Urgent: 'Within 24 Hours',
    High: 'Within 48 Hours',
    Medium: 'Within 72 Hours',
    Low: 'Within 5 Days',
  };

  const handleLodgeSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!ticketSubject.trim() || (!isFamily && !complainantName.trim())) {
      addNotification({
        title: isHindi ? 'आवश्यक फ़ील्ड खाली हैं' : 'Required Fields Missing',
        description: isHindi ? 'कृपया शिकायतकर्ता का नाम और विषय दर्ज करें।' : 'Please enter both complainant name and subject summary.',
        type: 'warning',
      });
      return;
    }
    if (isSubmittingTicket) return;
    setIsSubmittingTicket(true);

    const yr = new Date().getFullYear();
    const ticketNo = `TKT-${yr}-${Date.now().toString().slice(-4)}`;
    try {
      await apiClient.post(API_ENDPOINTS.ENGAGEMENT.COMPLAINTS, {
        ticket_number: ticketNo,
        ...(!isFamily && { complainant_type: complainantType, complainant_name: complainantName.trim() }),
        category: ticketCategory,
        subject: ticketSubject.trim(),
        description: ticketDesc.trim() || 'Details provided to grievance cell.',
        priority: ticketPriority,
        assigned_officer: 'Department In-Charge',
        status: 'Open',
        expected_sla: slaByPriority[ticketPriority],
      });
      await loadGrievances();
      setIsLodgeModalOpen(false);
      setComplainantName('');
      setTicketSubject('');
      setTicketDesc('');
      addNotification({
        title: isHindi ? 'शिकायत दर्ज हुई' : 'Grievance Registered',
        description: `Ticket ${ticketNo} persisted and routed to ${ticketCategory} department.`,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: 'Registration Failed',
        description: err instanceof Error ? err.message : 'Unable to register grievance ticket.',
        type: 'error',
      });
    } finally {
      setIsSubmittingTicket(false);
    }
  };

  const handleUpdateStatus = async (id: string, nextStatus: 'In Progress' | 'Resolved', notes?: string): Promise<boolean> => {
    if (!canResolve) return false;
    const uuid = backendIdByCode[id] ?? id;
    const cleanNotes = (notes ?? '').trim();
    try {
      await apiClient.patch(API_ENDPOINTS.ENGAGEMENT.COMPLAINT_DETAIL(uuid), {
        status: nextStatus,
        ...(cleanNotes ? { resolution_notes: cleanNotes } : {}),
      });
      setGrievances((prev) =>
        prev.map((g) =>
          g.id === id
            ? { ...g, status: nextStatus, ...(cleanNotes ? { resolutionNotes: cleanNotes } : {}) }
            : g
        )
      );
      if (viewingTicket?.id === id) {
        setViewingTicket((prev) =>
          prev ? { ...prev, status: nextStatus, ...(cleanNotes ? { resolutionNotes: cleanNotes } : {}) } : null
        );
      }
      addNotification({
        title:
          nextStatus === 'Resolved'
            ? isHindi ? 'शिकायत का समाधान हुआ' : 'Grievance Marked Resolved'
            : isHindi ? 'स्थिति अपडेट हुई' : 'Ticket Moved to In Progress',
        description: `Ticket ${id} updated in database.`,
        type: 'success',
      });
      return true;
    } catch (err) {
      addNotification({
        title: 'Update Failed',
        description: err instanceof Error ? err.message : 'Could not update grievance ticket.',
        type: 'error',
      });
      return false;
    }
  };

  const handleMarkResolved = (id: string, notes?: string) => handleUpdateStatus(id, 'Resolved', notes);

  return (
    <VFPageContainer className="overflow-hidden">
      {/* ── SINGLE UNIFIED TOOLBAR & HEADER ── */}
      <VFPageToolbar className="flex-wrap items-center justify-between gap-2.5">
        {/* Left: Tabs & Inline Dropdown Filters */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <VFTabs
            variant="pills"
            activeTabId={activeTab}
            onTabChange={(id) => setActiveTab(id as 'registry' | 'queue')}
            items={[
              {
                id: 'registry',
                buttonId: 'tab-registry',
                label: isFamily
                  ? isHindi
                    ? 'मेरी शिकायतें'
                    : 'My complaints'
                  : isHindi
                    ? 'शिकायत पंजिका'
                    : 'Grievance Registry',
                icon: <MessageSquareWarning className="h-3.5 w-3.5" />,
              },
              ...(!isFamily
                ? [
                    {
                      id: 'queue',
                      buttonId: 'tab-queue',
                      label: isHindi ? 'सक्रिय कतार व एसएलए' : 'Action Queue & SLA',
                      icon: <Clock className="h-3.5 w-3.5" />,
                    },
                  ]
                : []),
            ]}
          />

          {/* Inline Dropdown Filters (Moved into top bar) */}
          {activeTab === 'registry' && (
            <div className="flex items-center gap-2 animate-in fade-in duration-150">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground font-semibold">{isHindi ? 'स्थिति:' : 'Status:'}</span>
                <VFSelect
                  size="sm"
                  wrapperClassName="w-auto min-w-[116px]"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(String(e.target.value) as typeof statusFilter)}
                  options={[
                    { label: isHindi ? 'सभी' : 'All', value: 'All' },
                    { label: isHindi ? 'खुली' : 'Open', value: 'Open' },
                    { label: isHindi ? 'प्रगति पर' : 'In Progress', value: 'In Progress' },
                    { label: isHindi ? 'निस्तारित' : 'Resolved', value: 'Resolved' },
                  ]}
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground font-semibold">{isHindi ? 'विभाग:' : 'Dept:'}</span>
                <VFSelect
                  size="sm"
                  wrapperClassName="w-auto min-w-[146px]"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(String(e.target.value))}
                  options={[
                    { label: isHindi ? 'सभी विभाग' : 'All Departments', value: 'All' },
                    { label: 'Transport', value: 'Transport' },
                    { label: 'Academics', value: 'Academics' },
                    { label: 'Hostel', value: 'Hostel' },
                    { label: 'Fees & Accounts', value: 'Fees & Accounts' },
                    { label: 'Facilities', value: 'Facilities' },
                  ]}
                />
              </div>
            </div>
          )}
        </div>

        {/* Right: Search + Refresh + Lodge Grievance */}
        <div className="flex items-center gap-2 shrink-0 ml-auto">
          {activeTab === 'registry' && (
            <VFSearchBar
              size="sm"
              className="w-44 sm:w-56"
              value={searchGrievance}
              onSearch={setSearchGrievance}
              placeholder={isHindi ? 'टिकट या विषय खोजें...' : 'Search ticket or subject...'}
              showShortcut={false}
            />
          )}
          <VFButton
            size="sm"
            variant="outline"
            onClick={() => void loadGrievances()}
            className="h-8 px-2.5 text-xs rounded-[4px]"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            {isHindi ? 'रीफ़्रेश' : 'Refresh'}
          </VFButton>

          <VFButton
            size="sm"
            onClick={() => setIsLodgeModalOpen(true)}
            className="h-8 px-3 text-xs font-bold shadow-xs rounded-[4px]"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            {isHindi ? 'शिकायत दर्ज करें' : 'Lodge Grievance'}
          </VFButton>
        </div>
      </VFPageToolbar>

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 1: GRIEVANCE REGISTRY
          ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'registry' && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
          <div className="rounded-[4px] border border-border/90 bg-white overflow-hidden">
            {/* Clean Status Tab Strip Above Table */}
            <div
              role="tablist"
              aria-label={isHindi ? 'शिकायत स्थिति' : 'Complaint status'}
              className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-border bg-slate-50 px-2 pt-2"
            >
              {([
                { id: 'All', label: isHindi ? 'सभी' : 'All', count: grievances.length },
                { id: 'Open', label: isHindi ? 'खुली' : 'Open', count: grievances.filter((g) => g.status === 'Open').length },
                { id: 'In Progress', label: isHindi ? 'प्रगति पर' : 'In Progress', count: grievances.filter((g) => g.status === 'In Progress').length },
                { id: 'Resolved', label: isHindi ? 'निस्तारित' : 'Resolved', count: grievances.filter((g) => g.status === 'Resolved').length },
              ] as const).map((tab) => {
                const isSelected = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setStatusFilter(tab.id)}
                    className={cn(
                      'shrink-0 flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-b-0 rounded-t-[4px] transition-colors cursor-pointer whitespace-nowrap',
                      isSelected
                        ? 'bg-white border-border text-primary -mb-px pb-[9px]'
                        : 'bg-transparent border-transparent text-muted-foreground hover:text-foreground hover:bg-white/60',
                    )}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded-[2px] font-mono tabular-nums text-[10px] leading-none',
                        isSelected ? 'bg-primary/10 text-primary' : 'bg-slate-200/80 text-slate-700',
                      )}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Table */}
            <div className="p-2 bg-slate-50/50">
            <VFTable>
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell>{isHindi ? 'टिकट आईडी' : 'Ticket ID'}</VFTableHeaderCell>
                <VFTableHeaderCell>{isHindi ? 'शिकायतकर्ता' : 'Complainant'}</VFTableHeaderCell>
                <VFTableHeaderCell>{isHindi ? 'विभाग' : 'Category'}</VFTableHeaderCell>
                <VFTableHeaderCell>{isHindi ? 'विषय' : 'Subject'}</VFTableHeaderCell>
                <VFTableHeaderCell align="center">{isHindi ? 'प्राथमिकता' : 'Priority'}</VFTableHeaderCell>
                <VFTableHeaderCell align="center">{isHindi ? 'दर्ज तिथि' : 'Lodged'}</VFTableHeaderCell>
                <VFTableHeaderCell align="center">{t('col.status')}</VFTableHeaderCell>
                <VFTableHeaderCell align="center">{t('col.action')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {(() => {
                if (isLoadingGrievances && grievances.length === 0) {
                  return Array.from({ length: 4 }).map((_, idx) => (
                    <VFTableRow key={`sk-${idx}`}>
                      <VFTableCell colSpan={8} className="p-2">
                        <div className="h-8 w-full rounded-[4px] bg-slate-100 animate-pulse" />
                      </VFTableCell>
                    </VFTableRow>
                  ));
                }
                if (loadError && grievances.length === 0) {
                  return (
                    <VFTableRow>
                      <VFTableCell colSpan={8} className="p-3">
                        <VFEmptyState
                          compact
                          icon={<MessageSquareWarning className="h-5 w-5 text-rose-600" />}
                          title={isHindi ? 'शिकायतें लोड नहीं हो सकीं' : 'Failed to Load Complaints'}
                          description={loadError}
                          primaryAction={{
                            label: isHindi ? 'पुनः प्रयास करें' : 'Retry',
                            onClick: () => void loadGrievances(),
                          }}
                        />
                      </VFTableCell>
                    </VFTableRow>
                  );
                }
                const q = searchGrievance.trim().toLowerCase();
                const filtered = grievances
                  .filter((g) => (statusFilter === 'All' ? true : g.status === statusFilter))
                  .filter((g) => (categoryFilter === 'All' ? true : g.category === categoryFilter))
                  .filter(
                    (g) =>
                      !q ||
                      g.subject.toLowerCase().includes(q) ||
                      g.complainantName.toLowerCase().includes(q) ||
                      g.id.toLowerCase().includes(q)
                  );
                if (filtered.length === 0) {
                  return (
                    <VFTableRow>
                      <VFTableCell colSpan={8} className="p-3">
                        <VFEmptyState
                          compact
                          icon={<MessageSquareWarning className="h-5 w-5" />}
                          title={isHindi ? 'कोई शिकायत नहीं मिली' : 'No complaints found'}
                          description={isHindi ? 'नई शिकायत दर्ज करने के लिए "शिकायत दर्ज करें" दबाएं।' : 'Click "Lodge Grievance" to submit feedback or an issue.'}
                          primaryAction={{
                            label: isHindi ? 'शिकायत दर्ज करें' : 'Lodge Grievance',
                            onClick: () => setIsLodgeModalOpen(true),
                          }}
                        />
                      </VFTableCell>
                    </VFTableRow>
                  );
                }
                return filtered.map((item) => (
                  <VFTableRow key={item.id}>
                    <VFTableCell className="font-mono font-bold text-xs text-primary">{item.id}</VFTableCell>
                    <VFTableCell>
                      <div className="text-xs sm:text-sm font-bold text-foreground max-w-[170px] truncate" title={item.complainantName}>{item.complainantName}</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5 truncate max-w-[170px]">{item.complainantType}</div>
                    </VFTableCell>
                    <VFTableCell>
                      <VFBadge variant="outline" className="text-xs px-2 py-0.5 rounded-[4px]">{item.category}</VFBadge>
                    </VFTableCell>
                    <VFTableCell>
                      <div className="text-xs sm:text-sm font-bold text-foreground max-w-[240px] lg:max-w-[300px] truncate" title={item.subject}>{item.subject}</div>
                      <div className="text-[11px] text-muted-foreground truncate max-w-[240px] lg:max-w-[300px] mt-0.5" title={item.description}>{item.description}</div>
                    </VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge
                        variant={item.priority === 'Urgent' ? 'danger' : item.priority === 'High' ? 'warning' : 'outline'}
                        className="text-xs px-2 py-0.5 rounded-[4px]"
                      >
                        {item.priority}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-muted-foreground">{item.lodgedDate}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge
                        variant={item.status === 'Resolved' ? 'success' : item.status === 'In Progress' ? 'warning' : 'danger'}
                        className="text-xs px-2 py-0.5 rounded-[4px]"
                      >
                        {item.status}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell align="center">
                      <VFButton
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setViewingTicket(item)}
                        className="h-8 rounded-[4px]"
                      >
                        {isHindi ? 'डिटेल्स' : 'Details'}
                      </VFButton>
                    </VFTableCell>
                  </VFTableRow>
                ));
              })()}
            </VFTableBody>
          </VFTable>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 2: ACTION QUEUE & RESOLUTION SLA
          ────────────────────────────────────────────────────────────────────────── */}
      {!isFamily && activeTab === 'queue' && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2 space-y-4">
          <div className="border border-border/80 rounded-[4px] overflow-hidden bg-card">
            <div className="p-3.5 bg-white border-b border-border/80 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Clock className="h-4 w-4 text-amber-700" />
                  {isHindi ? 'तत्काल कार्रवाई योग्य लंबित शिकायतें' : 'Pending & Actionable Grievance Queue'}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {isHindi ? 'प्राथमिकता के आधार पर सीधे समाधान व हस्ताक्षर' : 'Active institutional tickets requiring departmental resolution'}
                </p>
              </div>
              <VFBadge variant="warning" className="font-mono text-xs px-2.5 py-1 rounded-[3px]">
                {grievances.filter((g) => g.status !== 'Resolved').length} {isHindi ? 'लंबित' : 'Pending Action'}
              </VFBadge>
            </div>

            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
              {grievances.filter((g) => g.status !== 'Resolved').length === 0 ? (
                <div className="md:col-span-2 p-8 rounded-[4px] border border-dashed border-border bg-white text-center text-xs text-muted-foreground">
                  {isHindi ? 'सभी शिकायतों का समाधान हो चुका है!' : 'All caught up — no pending grievances in the action queue.'}
                </div>
              ) : (
              grievances
                .filter((g) => g.status !== 'Resolved')
                .map((item) => (
                  <div key={item.id} className="p-3.5 rounded-[3px] border border-border/80 bg-white flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-mono font-bold text-xs text-primary">{item.id}</span>
                        <VFBadge
                          variant={item.priority === 'Urgent' ? 'danger' : item.priority === 'High' ? 'warning' : 'outline'}
                          className="text-xs px-2 py-0.5 rounded-[3px]"
                        >
                          {item.priority}
                        </VFBadge>
                      </div>
                      <h4 className="text-sm font-bold text-foreground line-clamp-1">{item.subject}</h4>
                      <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{item.description}</p>
                      <div className="mt-2.5 text-xs text-muted-foreground flex items-center justify-between border-t border-border/50 pt-2.5">
                        <span>By: <strong className="text-foreground">{item.complainantName}</strong></span>
                        <span className="font-mono text-primary font-bold text-xs">{item.category}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-border/60 pt-2.5 mt-3">
                      <span className="text-xs font-mono text-amber-700 flex items-center gap-1.5 font-medium">
                        <Clock className="h-3.5 w-3.5" />
                        SLA: {item.expectedSLA}
                      </span>
                      {canResolve && <VFButton
                        size="sm"
                        variant="success"
                        className="h-8 px-3 text-xs rounded-[4px] font-bold"
                        leftIcon={<Check className="h-3.5 w-3.5" />}
                        onClick={() => setResolveTargetId(item.id)}
                      >
                        {isHindi ? 'समाधान करें' : 'Mark Resolved'}
                      </VFButton>}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Department Breakdown & Resolution Analytics (Computed Live) */}
          {(() => {
            const total = grievances.length;
            const resolvedCount = grievances.filter((g) => g.status === 'Resolved').length;
            const openCount = grievances.filter((g) => g.status === 'Open').length;
            const inProgressCount = grievances.filter((g) => g.status === 'In Progress').length;
            const resolutionPct = total > 0 ? ((resolvedCount / total) * 100).toFixed(1) : '100.0';
            const deptCategories = ['Transport', 'Academics', 'Hostel', 'Fees & Accounts', 'Facilities'] as const;
            return (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="p-3.5 rounded-[4px] border border-border/80 bg-card space-y-2.5">
              <h5 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary" />
                Department Breakdown
              </h5>
              <div className="space-y-2 text-xs text-muted-foreground">
                {deptCategories.map((cat) => {
                  const cnt = grievances.filter((g) => g.category === cat).length;
                  const pct = total > 0 ? Math.round((cnt / total) * 100) : 0;
                  return (
                    <div key={cat} className="flex justify-between">
                      <span>{cat}</span>
                      <span className="font-bold text-foreground font-mono">{cnt} ({pct}%)</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-3.5 rounded-[4px] border border-border/80 bg-card space-y-2.5">
              <h5 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Clock className="h-4 w-4 text-emerald-700" />
                Queue Status Summary
              </h5>
              <div className="space-y-2 text-xs text-muted-foreground">
                <div className="flex justify-between"><span>Total Logged Tickets</span><span className="font-bold text-foreground font-mono">{total}</span></div>
                <div className="flex justify-between"><span>Open (Awaiting Action)</span><span className="font-bold text-rose-700 font-mono">{openCount}</span></div>
                <div className="flex justify-between"><span>In Progress</span><span className="font-bold text-amber-700 font-mono">{inProgressCount}</span></div>
                <div className="flex justify-between"><span>Resolved</span><span className="font-bold text-emerald-700 font-mono">{resolvedCount}</span></div>
              </div>
            </div>

            <div className="p-3.5 rounded-[4px] border border-border/80 bg-card space-y-2.5">
              <h5 className="text-sm font-bold text-foreground flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                Resolution Rate
              </h5>
              <div className="space-y-1.5 text-xs">
                <p className="text-emerald-700 font-mono font-bold text-base">{resolutionPct}% Resolved</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {total > 0
                    ? `${resolvedCount} of ${total} institutional tickets have been resolved (${total - resolvedCount} remaining in active queue).`
                    : 'No grievances logged in the institutional register yet.'}
                </p>
              </div>
            </div>
          </div>
            );
          })()}
        </div>
      )}

      {/* ── Lodge Grievance Dialog ── */}
      <VFDrawer
        isOpen={isLodgeModalOpen}
        onClose={() => setIsLodgeModalOpen(false)}
        title={isFamily ? (isHindi ? 'शिकायत दर्ज करें' : 'Submit a Complaint') : (isHindi ? 'नई शिकायत दर्ज करें' : 'Lodge New Institutional Grievance')}
        description={isFamily ? (isHindi ? 'श्रेणी चुनें और अपनी समस्या लिखें' : 'Select a category and describe your issue') : (isHindi ? 'डिपार्टमेंट, प्रायोरिटी और डिटेल्स एंटर करें' : 'Register an official stakeholder grievance with automatic SLA routing')}
        className="max-w-md"
        bodyClassName="p-2.5 sm:p-3 space-y-2"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsLodgeModalOpen(false)}
              className="rounded-[4px]"
            >
              {isHindi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            <VFButton
              size="sm"
              disabled={(!isFamily && !complainantName.trim()) || !ticketSubject.trim() || isSubmittingTicket}
              onClick={() => handleLodgeSubmit()}
              className="rounded-[4px]"
            >
              {isSubmittingTicket
                ? (isHindi ? 'सबमिट हो रहा है...' : 'Submitting...')
                : (isHindi ? 'शिकायत सबमिट करें' : 'Submit Grievance')}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleLodgeSubmit} className="space-y-3 py-1">
          {!isFamily && (
            <div className="grid grid-cols-2 gap-3">
              <VFSelect
                label={isHindi ? 'शिकायतकर्ता प्रकार' : 'Complainant Type'}
                size="sm"
                value={complainantType}
                onChange={(e) => setComplainantType(String(e.target.value) as typeof complainantType)}
                options={[
                  { label: 'Parent', value: 'Parent' },
                  { label: 'Student', value: 'Student' },
                  { label: 'Faculty', value: 'Faculty' },
                  { label: 'Staff', value: 'Staff' },
                ]}
              />
              <VFInput
                label={isHindi ? 'नाम व संपर्क' : 'Name & Ward'}
                required
                value={complainantName}
                onChange={(e) => setComplainantName(e.target.value)}
                placeholder="e.g. Ramesh Saxena"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <VFSelect
              label={isHindi ? 'संबंधित विभाग' : 'Department Category'}
              size="sm"
              value={ticketCategory}
              onChange={(e) => setTicketCategory(String(e.target.value) as typeof ticketCategory)}
              options={[
                { label: 'Transport', value: 'Transport' },
                { label: 'Academics', value: 'Academics' },
                { label: 'Hostel', value: 'Hostel' },
                { label: 'Fees & Accounts', value: 'Fees & Accounts' },
                { label: 'Facilities', value: 'Facilities' },
              ]}
            />
            <VFSelect
              label={isHindi ? 'प्राथमिकता' : 'Priority Level'}
              size="sm"
              value={ticketPriority}
              onChange={(e) => setTicketPriority(String(e.target.value) as typeof ticketPriority)}
              options={[
                { label: 'Urgent (24h)', value: 'Urgent' },
                { label: 'High (48h)', value: 'High' },
                { label: 'Medium (72h)', value: 'Medium' },
                { label: 'Low (5 Days)', value: 'Low' },
              ]}
            />
          </div>

          <VFInput
            label={isHindi ? 'शिकायत विषय' : 'Subject Summary'}
            required
            value={ticketSubject}
            onChange={(e) => setTicketSubject(e.target.value)}
            placeholder="e.g. Classroom projector issue"
          />

          <VFTextarea
            label={isHindi ? 'डिटेल्ड डिस्क्रिप्शन' : 'Detailed Description'}
            rows={4}
            value={ticketDesc}
            onChange={(e) => setTicketDesc(e.target.value)}
            placeholder="Provide specific dates, timings, room numbers, or details..."
          />
        </form>
      </VFDrawer>

      {/* ── View Grievance Details Modal ── */}
      {viewingTicket && (
        <VFDrawer
          isOpen={!!viewingTicket}
          onClose={() => setViewingTicket(null)}
          title={`${viewingTicket.id}: ${viewingTicket.subject}`}
          description={`By ${viewingTicket.complainantName} (${viewingTicket.complainantType}) · ${viewingTicket.category}`}
          className="max-w-lg"
          bodyClassName="p-2.5 sm:p-3 space-y-2"
          footerActions={
            <div className="flex items-center justify-between w-full">
              <VFBadge
                variant={viewingTicket.status === 'Resolved' ? 'success' : viewingTicket.status === 'In Progress' ? 'warning' : 'danger'}
                className="text-xs rounded-[3px]"
              >
                {viewingTicket.status}
              </VFBadge>
              <div className="flex items-center gap-2">
                {canResolve && viewingTicket.status !== 'Resolved' && (
                  <VFButton
                    size="sm"
                    variant="success"
                    className="rounded-[4px] text-xs font-bold"
                    onClick={() => setResolveTargetId(viewingTicket.id)}
                  >
                    {isHindi ? 'समाधान मार्क करें' : 'Mark Resolved'}
                  </VFButton>
                )}
                <VFButton
                  variant="outline"
                  size="sm"
                  onClick={() => setViewingTicket(null)}
                  className="rounded-[4px]"
                >
                  {isHindi ? 'बंद करें' : 'Close'}
                </VFButton>
              </div>
            </div>
          }
        >
          <div className="space-y-3 py-1 text-xs">
            <div className="p-3 rounded-[3px] bg-white border border-border/80 space-y-2">
              <p className="font-semibold text-foreground text-xs">{viewingTicket.description}</p>
              <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground pt-2.5 border-t border-border/60">
                <div>
                  <span className="block text-xs uppercase font-bold text-muted-foreground">Assigned Officer:</span>
                  <span className="text-foreground font-semibold">{viewingTicket.assignedOfficer}</span>
                </div>
                <div>
                  <span className="block text-xs uppercase font-bold text-muted-foreground">Target SLA:</span>
                  <span className="text-amber-700 font-mono font-bold">{viewingTicket.expectedSLA}</span>
                </div>
              </div>
            </div>

            {viewingTicket.resolutionNotes && (
              <div className="p-3 rounded-[3px] bg-emerald-50 border border-emerald-200 text-emerald-700 space-y-1">
                <span className="font-bold uppercase tracking-wider text-xs block">Official Redressal Notes:</span>
                <p className="text-xs">{viewingTicket.resolutionNotes}</p>
              </div>
            )}
          </div>
        </VFDrawer>
      )}

      <VFDialog
        isOpen={Boolean(resolveTargetId)}
        onClose={() => {
          if (!isResolving) {
            setResolveTargetId(null);
            setResolutionNotesInput('');
          }
        }}
        title={isHindi ? 'शिकायत समाधान की पुष्टि करें' : 'Resolve Grievance Ticket'}
        description={
          resolveTargetId
            ? isHindi
              ? `टिकट ${resolveTargetId} के लिए समाधान टिप्पणी दर्ज करें।`
              : `Enter resolution notes for ticket ${resolveTargetId} before closing.`
            : ''
        }
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              disabled={isResolving}
              onClick={() => {
                setResolveTargetId(null);
                setResolutionNotesInput('');
              }}
            >
              {isHindi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            {canResolve && resolveTargetId && (
              <VFButton
                variant="outline"
                size="sm"
                disabled={isResolving}
                onClick={async () => {
                  setIsResolving(true);
                  const ok = await handleUpdateStatus(resolveTargetId, 'In Progress', resolutionNotesInput);
                  setIsResolving(false);
                  if (ok) {
                    setResolveTargetId(null);
                    setResolutionNotesInput('');
                  }
                }}
              >
                {isHindi ? 'प्रगति पर रखें' : 'Mark In Progress'}
              </VFButton>
            )}
            <VFButton
              variant="primary"
              size="sm"
              isLoading={isResolving}
              disabled={!resolutionNotesInput.trim()}
              onClick={async () => {
                if (!resolveTargetId) return;
                setIsResolving(true);
                const ok = await handleMarkResolved(resolveTargetId, resolutionNotesInput);
                setIsResolving(false);
                if (ok) {
                  if (viewingTicket?.id === resolveTargetId) setViewingTicket(null);
                  setResolveTargetId(null);
                  setResolutionNotesInput('');
                }
              }}
            >
              {isHindi ? 'समाधान करें' : 'Mark Resolved'}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-foreground">
            {isHindi ? 'समाधान टिप्पणी *' : 'Resolution Notes *'}
          </label>
          <VFTextarea
            rows={3}
            value={resolutionNotesInput}
            onChange={(e) => setResolutionNotesInput(e.target.value)}
            placeholder={
              isHindi
                ? 'की गई कार्रवाई और अंतिम समाधान का संक्षिप्त विवरण लिखें...'
                : 'Describe the action taken and final resolution...'
            }
          />
        </div>
      </VFDialog>
    </VFPageContainer>
  );
}
