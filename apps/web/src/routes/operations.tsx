import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFPageContainer,
  VFPageToolbar,
  VFCard,
  VFButton,
  VFBadge,
  VFDatePicker,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFSearchBar,
  VFDrawer,
  VFConfirmDialog,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
} from '@vidyafloww/ui';
import {
  Package,
  Wrench,
  IdCard,
  CalendarDays,
  Trophy,
  HeartPulse,
  ShieldAlert,
  FileCheck2,
  Plus,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { showErrorModal, showRejectionModal } from '../lib/actionModal';

export const Route = createFileRoute('/operations')({
  component: CampusOperationsHubPage,
});

type OpsTab =
  | 'inventory'
  | 'assets'
  | 'visitors'
  | 'events'
  | 'activities'
  | 'health'
  | 'counselling'
  | 'documents';

interface TabConfig {
  id: OpsTab;
  label: string;
  division: string;
  endpoint: string;
  canDelete: boolean;
  icon: React.ReactNode;
  columns: Array<{ key: string; label: string }>;
  fields: Array<{ name: string; label: string; placeholder: string; type?: string; defaultValue?: string }>;
}

const OPS_TABS: TabConfig[] = [
  {
    id: 'inventory',
    label: 'Inventory & Stores',
    division: 'Division #16',
    endpoint: '/operations/inventory/items/',
    canDelete: true,
    icon: <Package className="h-3.5 w-3.5" />,
    columns: [
      { key: 'sku_code', label: 'SKU' },
      { key: 'item_name', label: 'Item Name' },
      { key: 'category', label: 'Category' },
      { key: 'quantity_on_hand', label: 'Qty' },
      { key: 'reorder_threshold', label: 'Reorder At' },
    ],
    fields: [
      { name: 'sku_code', label: 'SKU Code', placeholder: 'INV-CHALK-01' },
      { name: 'item_name', label: 'Item Name', placeholder: 'Whiteboard Markers Box' },
      { name: 'category', label: 'Category', placeholder: 'Stationery', defaultValue: 'Stationery' },
      { name: 'quantity_on_hand', label: 'Quantity', placeholder: '50', type: 'number', defaultValue: '50' },
      { name: 'reorder_threshold', label: 'Reorder Threshold', placeholder: '10', type: 'number', defaultValue: '10' },
    ],
  },
  {
    id: 'assets',
    label: 'Assets & Maintenance',
    division: 'Division #17',
    endpoint: '/operations/assets/',
    canDelete: true,
    icon: <Wrench className="h-3.5 w-3.5" />,
    columns: [
      { key: 'asset_tag', label: 'Asset Tag' },
      { key: 'asset_name', label: 'Asset Name' },
      { key: 'location_room', label: 'Location' },
      { key: 'purchase_value_inr', label: 'Value (INR)' },
      { key: 'condition_status', label: 'Condition' },
    ],
    fields: [
      { name: 'asset_tag', label: 'Asset Tag', placeholder: 'AST-LAB-09' },
      { name: 'asset_name', label: 'Asset Name', placeholder: 'Smart Interactive Panel 75"' },
      { name: 'location_room', label: 'Location Room', placeholder: 'Physics Lab 1' },
      { name: 'purchase_value_inr', label: 'Purchase Value (INR)', placeholder: '125000.00', type: 'number', defaultValue: '85000.00' },
      { name: 'condition_status', label: 'Condition', placeholder: 'Operational', defaultValue: 'Operational' },
    ],
  },
  {
    id: 'visitors',
    label: 'Front Office Visitors',
    division: 'Division #26',
    endpoint: '/operations/front-office/visitors/',
    canDelete: true,
    icon: <IdCard className="h-3.5 w-3.5" />,
    columns: [
      { key: 'pass_number', label: 'Pass #' },
      { key: 'visitor_name', label: 'Visitor' },
      { key: 'visitor_phone', label: 'Phone' },
      { key: 'purpose', label: 'Purpose' },
      { key: 'person_to_meet', label: 'Meeting' },
      { key: 'status', label: 'Status' },
    ],
    fields: [
      { name: 'pass_number', label: 'Pass Number', placeholder: 'VP-2026-101' },
      { name: 'visitor_name', label: 'Visitor Name', placeholder: 'Rajesh Verma' },
      { name: 'visitor_phone', label: 'Phone', placeholder: '+91 98111 22334' },
      { name: 'purpose', label: 'Purpose', placeholder: 'Parent-Teacher Meeting', defaultValue: 'Parent-Teacher Meeting' },
      { name: 'person_to_meet', label: 'Person to Meet', placeholder: 'Principal Office', defaultValue: 'Principal Office' },
    ],
  },
  {
    id: 'events',
    label: 'Events & Calendar',
    division: 'Division #22',
    endpoint: '/operations/events/',
    canDelete: true,
    icon: <CalendarDays className="h-3.5 w-3.5" />,
    columns: [
      { key: 'title', label: 'Event Title' },
      { key: 'category', label: 'Category' },
      { key: 'start_date', label: 'Start Date' },
      { key: 'end_date', label: 'End Date' },
      { key: 'venue', label: 'Venue' },
    ],
    fields: [
      { name: 'title', label: 'Event Title', placeholder: 'Annual Science Exhibition' },
      { name: 'category', label: 'Category', placeholder: 'Academic', defaultValue: 'Academic' },
      { name: 'start_date', label: 'Start Date', placeholder: 'YYYY-MM-DD', type: 'date', defaultValue: new Date().toISOString().slice(0, 10) },
      { name: 'end_date', label: 'End Date', placeholder: 'YYYY-MM-DD', type: 'date', defaultValue: new Date().toISOString().slice(0, 10) },
      { name: 'venue', label: 'Venue', placeholder: 'Main Auditorium', defaultValue: 'Main Auditorium' },
    ],
  },
  {
    id: 'activities',
    label: 'Student Activities',
    division: 'Division #23',
    endpoint: '/operations/activities/',
    canDelete: true,
    icon: <Trophy className="h-3.5 w-3.5" />,
    columns: [
      { key: 'activity_name', label: 'Activity' },
      { key: 'club_or_house', label: 'Club / House' },
      { key: 'coordinator_name', label: 'Coordinator' },
      { key: 'participant_count', label: 'Participants' },
    ],
    fields: [
      { name: 'activity_name', label: 'Activity Name', placeholder: 'Inter-House Robotics Olympiad' },
      { name: 'club_or_house', label: 'Club or House', placeholder: 'Ashoka House', defaultValue: 'Ashoka House' },
      { name: 'coordinator_name', label: 'Coordinator', placeholder: 'Ms. Ananya Rao', defaultValue: 'Faculty Coordinator' },
      { name: 'participant_count', label: 'Participants', placeholder: '32', type: 'number', defaultValue: '25' },
    ],
  },
  {
    id: 'health',
    label: 'Student Health / Infirmary',
    division: 'Division #19',
    endpoint: '/engagement/health/visits/',
    canDelete: false,
    icon: <HeartPulse className="h-3.5 w-3.5" />,
    columns: [
      { key: 'admission_number', label: 'Adm No' },
      { key: 'student_name', label: 'Student' },
      { key: 'class_section_label', label: 'Class' },
      { key: 'visit_date', label: 'Date' },
      { key: 'symptoms', label: 'Symptoms' },
      { key: 'treatment_given', label: 'Treatment' },
    ],
    fields: [
      { name: 'admission_number', label: 'Admission Number', placeholder: 'ADM-2026-001' },
      { name: 'student_name', label: 'Student Name', placeholder: 'Aarav Sharma' },
      { name: 'class_section_label', label: 'Class', placeholder: 'Class 10-A', defaultValue: 'Class 10-A' },
      { name: 'visit_date', label: 'Visit Date', placeholder: 'YYYY-MM-DD', type: 'date', defaultValue: new Date().toISOString().slice(0, 10) },
      { name: 'symptoms', label: 'Symptoms', placeholder: 'Mild headache' },
      { name: 'treatment_given', label: 'Treatment Given', placeholder: 'Rest + hydration' },
    ],
  },
  {
    id: 'counselling',
    label: 'Confidential Counselling',
    division: 'Division #20 (RBAC Restricted)',
    endpoint: '/engagement/counselling/records/',
    canDelete: false,
    icon: <ShieldAlert className="h-3.5 w-3.5 text-rose-700" />,
    columns: [
      { key: 'admission_number', label: 'Adm No' },
      { key: 'student_name', label: 'Student' },
      { key: 'counsellor_name', label: 'Counsellor' },
      { key: 'session_date', label: 'Session Date' },
      { key: 'category', label: 'Category' },
      { key: 'confidential_notes', label: 'Notes' },
    ],
    fields: [
      { name: 'admission_number', label: 'Admission Number', placeholder: 'ADM-2026-001' },
      { name: 'student_name', label: 'Student Name', placeholder: 'Aarav Sharma' },
      { name: 'counsellor_name', label: 'Counsellor Name', placeholder: 'Dr. Kavita Iyer' },
      { name: 'session_date', label: 'Session Date', placeholder: 'YYYY-MM-DD', type: 'date', defaultValue: new Date().toISOString().slice(0, 10) },
      { name: 'category', label: 'Category', placeholder: 'Academic Guidance', defaultValue: 'Academic Guidance' },
      { name: 'confidential_notes', label: 'Confidential Notes', placeholder: 'Encrypted session observations...' },
    ],
  },
  {
    id: 'documents',
    label: 'Compliance Documents',
    division: 'Division #12',
    endpoint: '/operations/documents/',
    canDelete: true,
    icon: <FileCheck2 className="h-3.5 w-3.5" />,
    columns: [
      { key: 'owner_code', label: 'Owner Code' },
      { key: 'owner_name', label: 'Owner Name' },
      { key: 'document_name', label: 'Document' },
      { key: 'document_category', label: 'Category' },
      { key: 'verification_status', label: 'Status' },
    ],
    fields: [
      { name: 'owner_code', label: 'Owner Code', placeholder: 'ADM-2026-001' },
      { name: 'owner_name', label: 'Owner Name', placeholder: 'Aarav Sharma' },
      { name: 'document_name', label: 'Document Name', placeholder: 'Transfer Certificate (TC)' },
      { name: 'document_category', label: 'Category', placeholder: 'Academic', defaultValue: 'Academic' },
      { name: 'verification_status', label: 'Status', placeholder: 'Verified', defaultValue: 'Verified' },
    ],
  },
];

function CampusOperationsHubPage() {
  const { addNotification } = useGlobalStore();
  const location = useLocation();
  const navigate = useNavigate();
  const validOpsTabs = React.useMemo(
    () => new Set<OpsTab>(['inventory', 'assets', 'visitors', 'events', 'activities', 'health', 'counselling', 'documents']),
    []
  );
  const urlTab = React.useMemo<OpsTab>(() => {
    try {
      const v = new URLSearchParams(location.searchStr || '').get('view') as OpsTab | null;
      if (v && validOpsTabs.has(v)) return v;
    } catch {
      // ignore malformed query string
    }
    return 'inventory';
  }, [location.searchStr, validOpsTabs]);
  const [activeTab, setActiveTabState] = React.useState<OpsTab>(urlTab);
  React.useEffect(() => {
    setActiveTabState(urlTab);
  }, [urlTab]);
  const setActiveTab = React.useCallback(
    (next: OpsTab) => {
      setActiveTabState(next);
      navigate({ to: '/operations', search: { view: next } as never });
    },
    [navigate]
  );
  const [rows, setRows] = React.useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [formValues, setFormValues] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [pendingDeleteId, setPendingDeleteId] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const requestSeqRef = React.useRef(0);

  React.useEffect(() => {
    document.title = 'Campus Operations – AdarshFlow';
  }, []);

  const tabCfg = OPS_TABS.find((t) => t.id === activeTab) || OPS_TABS[0];

  const getTabDefaults = React.useCallback((cfg: TabConfig) => {
    const defaults: Record<string, string> = {};
    cfg.fields.forEach((f) => {
      defaults[f.name] = f.defaultValue ?? '';
    });
    return defaults;
  }, []);

  const loadData = React.useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.get(tabCfg.endpoint);
      if (seq !== requestSeqRef.current) return;
      setRows(extractApiList<Record<string, unknown>>(res));
    } catch (err: unknown) {
      if (seq !== requestSeqRef.current) return;
      setRows([]);
      const msg = err instanceof Error ? err.message : 'Unable to load records for this division.';
      setErrorMsg(msg);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [tabCfg.endpoint]);

  React.useEffect(() => {
    setFormValues(getTabDefaults(tabCfg));
    setPendingDeleteId(null);
    setIsCreateOpen(false);
    setSearchQuery('');
    loadData();
  }, [tabCfg, getTabDefaults, loadData]);

  const filteredRows = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      tabCfg.columns.some((col) => {
        const val = row[col.key];
        if (val === null || val === undefined) return false;
        return String(val).toLowerCase().includes(q);
      }),
    );
  }, [rows, searchQuery, tabCfg.columns]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      tabCfg.id === 'events' &&
      formValues.start_date &&
      formValues.end_date &&
      formValues.end_date < formValues.start_date
    ) {
      addNotification({
        title: 'Invalid Date Range',
        description: 'End date cannot be earlier than start date.',
        type: 'warning',
      });
      return;
    }
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {};
      tabCfg.fields.forEach((f) => {
        const val = formValues[f.name] ?? '';
        payload[f.name] = f.type === 'number' ? Math.max(0, Number(val || 0)) : val;
      });
      await apiClient.post(tabCfg.endpoint, payload);
      setFormValues(getTabDefaults(tabCfg));
      setIsCreateOpen(false);
      addNotification({
        title: `${tabCfg.label} Saved`,
        description: 'Record persisted to AdarshFlow database.',
        type: 'success',
      });
      await loadData();
    } catch (err: unknown) {
      addNotification({
        title: 'Save Rejected',
        description: err instanceof Error ? err.message : 'Permission or validation error.',
        type: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeleting(true);
    try {
      await apiClient.delete(`${tabCfg.endpoint}${id}/`);
      setRows((prev) => prev.filter((r) => String(r.id) !== id));
      setPendingDeleteId(null);
      showRejectionModal({
        title: 'Record Deleted',
        description: 'The selected record has been permanently removed.',
        details: [
          { label: 'Module', value: tabCfg.label },
          { label: 'Record ID', value: id.slice(0, 8), mono: true },
        ],
      });
    } catch (err: unknown) {
      setPendingDeleteId(null);
      showErrorModal({
        title: 'Delete Rejected',
        description: err instanceof Error ? err.message : 'Insufficient permission to delete this record.',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden bg-background">
      <VFTabs
        variant="top-bar"
        className="shrink-0"
        activeTabId={activeTab}
        onTabChange={(id) => setActiveTab(id as OpsTab)}
        items={OPS_TABS.map((t) => ({
          id: t.id,
          label: t.label,
          icon: t.icon,
        }))}
      />
      <VFPageContainer className="overflow-hidden">
        <VFPageToolbar>
          <div className="w-full sm:w-64">
            <VFSearchBar
              size="sm"
              showShortcut={false}
              value={searchQuery}
              onChange={(val) => setSearchQuery(val)}
              onSearch={(val) => setSearchQuery(val)}
              placeholder={`Search ${tabCfg.label}...`}
            />
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 rounded-[4px] shrink-0"
              onClick={loadData}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </VFButton>
            {tabCfg.fields.length > 0 && (
              <VFButton
                size="sm"
                variant="primary"
                className="h-8 rounded-[4px] font-bold shrink-0"
                onClick={() => setIsCreateOpen(true)}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
              >
                New Entry
              </VFButton>
            )}
          </div>
        </VFPageToolbar>
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
          <VFCard
            bodyClassName="p-0"
            title={
              <div className="flex items-center gap-2">
                {tabCfg.icon}
                <span>{tabCfg.label}</span>
                <VFBadge variant="outline" className="text-[10px] font-mono">{tabCfg.division}</VFBadge>
              </div>
            }
          >
            {errorMsg ? (
              <div className="p-4">
                <div role="alert" className="p-4 rounded-[4px] bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700">
                  <strong>Access / Server Notice:</strong> {errorMsg}
                </div>
              </div>
            ) : loading ? (
              <VFLoadingTable
                className="border-0 rounded-none"
                rows={5}
                cols={tabCfg.columns.length + (tabCfg.canDelete ? 1 : 0)}
              />
            ) : filteredRows.length === 0 ? (
              <div className="p-4">
                <VFEmptyState
                  icon={tabCfg.icon}
                  title={
                    rows.length === 0
                      ? `No ${tabCfg.label} records found`
                      : `No matching ${tabCfg.label} records`
                  }
                  description={
                    rows.length === 0
                      ? `Click "New Entry" to add a record for ${tabCfg.label}.`
                      : `No ${tabCfg.label} records match "${searchQuery.trim()}".`
                  }
                />
              </div>
            ) : (
              <VFTable containerClassName="border-0 rounded-none">
                <VFTableHead>
                  <VFTableRow>
                    {tabCfg.columns.map((c) => (
                      <VFTableHeaderCell key={c.key}>{c.label}</VFTableHeaderCell>
                    ))}
                    {tabCfg.canDelete && <VFTableHeaderCell align="right">Action</VFTableHeaderCell>}
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {filteredRows.map((r) => (
                    <VFTableRow key={String(r.id)}>
                      {tabCfg.columns.map((c) => {
                        const raw = r[c.key];
                        const display =
                          raw !== null && raw !== undefined && String(raw).trim() !== ''
                            ? String(raw)
                            : '—';
                        return (
                          <VFTableCell key={c.key} maxWidth={220} truncate title={display}>
                            {display}
                          </VFTableCell>
                        );
                      })}
                      {tabCfg.canDelete && (
                        <VFTableCell align="right">
                          <VFButton
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-[4px] text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                            onClick={() => setPendingDeleteId(String(r.id))}
                            title="Delete record"
                            aria-label="Delete record"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </VFButton>
                        </VFTableCell>
                      )}
                    </VFTableRow>
                  ))}
                </VFTableBody>
              </VFTable>
            )}
          </VFCard>
        </div>

        <VFDrawer
          isOpen={isCreateOpen}
          onClose={() => {
            if (!submitting) {
              setIsCreateOpen(false);
            }
          }}
          title={`New ${tabCfg.label} Entry`}
          description={tabCfg.division}
          className="max-w-lg"
          bodyClassName="p-4"
          footerActions={
            <div className="flex items-center justify-end gap-2 w-full">
              <VFButton
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                disabled={submitting}
                onClick={() => setIsCreateOpen(false)}
              >
                Cancel
              </VFButton>
              <VFButton
                type="submit"
                form="ops-create-form"
                variant="primary"
                size="sm"
                className="rounded-[4px]"
                isLoading={submitting}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
              >
                {submitting ? 'Saving...' : 'Create'}
              </VFButton>
            </div>
          }
        >
          <form id="ops-create-form" onSubmit={handleCreate} className="space-y-3">
            {tabCfg.fields.map((f) =>
              f.type === 'date' ? (
                <VFDatePicker
                  key={f.name}
                  label={f.label}
                  required
                  value={formValues[f.name] ?? ''}
                  placeholder={f.placeholder}
                  onChange={(e) => setFormValues((prev) => ({ ...prev, [f.name]: e.target.value }))}
                />
              ) : (
                <VFInput
                  key={f.name}
                  label={f.label}
                  type={f.type ?? 'text'}
                  min={f.type === 'number' ? 0 : undefined}
                  step={f.name === 'purchase_value_inr' ? '0.01' : undefined}
                  required
                  value={formValues[f.name] ?? ''}
                  onChange={(e) => setFormValues((prev) => ({ ...prev, [f.name]: e.target.value }))}
                  placeholder={f.placeholder}
                />
              ),
            )}
          </form>
        </VFDrawer>

        <VFConfirmDialog
          isOpen={Boolean(pendingDeleteId)}
          onClose={() => {
            if (!deleting) {
              setPendingDeleteId(null);
            }
          }}
          onConfirm={() => {
            if (pendingDeleteId) {
              void handleDelete(pendingDeleteId);
            }
          }}
          title={`Delete ${tabCfg.label} Record?`}
          description="This will permanently remove the selected record from the database."
          confirmLabel="Delete"
          cancelLabel="Cancel"
          variant="danger"
          isLoading={deleting}
        />
      </VFPageContainer>
    </div>
  );
}
