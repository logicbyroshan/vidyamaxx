import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingSkeleton,
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
} from '@vidyafloww/ui';
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  KeyRound,
  UserPlus,
  Users,
} from 'lucide-react';
import { ROLES, type Role } from '@vidyafloww/constants';
import { useTranslation } from '../../hooks/useTranslation';
import { showToast } from '../../layouts/ToastContainer';
import { getEffectiveUserRoles, useGlobalStore } from '../../stores/globalStore';

const ACCOUNT_ADMIN_ROLES: Role[] = [
  ROLES.PLATFORM_ADMIN,
  ROLES.PLATFORM_EXECUTIVE,
  ROLES.SCHOOL_ADMIN,
  ROLES.PRINCIPAL,
  ROLES.DEMO,
];

type AccountSubTab = 'bulk-login' | 'staff-credentials' | 'user-id-report';

interface EligibleRecord {
  entity_type: 'employee' | 'student';
  record_id: string;
  identifier: string;
  full_name: string;
  email: string;
  phone: string;
  branch_name: string;
  class_or_dept: string;
  has_login: boolean;
  erp_id: string;
}

interface BulkPreviewRow {
  record_id?: string;
  ref?: string;
  identifier?: string;
  full_name?: string;
  email?: string;
  phone?: string;
  status: string;
  erp_id?: string;
  reason?: string;
  errors?: string[];
}

interface StaffCredentialRow {
  staff_id: string;
  employee_code: string;
  full_name: string;
  department_name: string;
  designation_title: string;
  branch_name: string;
  user_id: string | null;
  erp_id: string;
  username: string;
  email: string;
  phone: string;
  is_active: boolean;
  has_usable_password: boolean;
  is_locked: boolean;
  login_status: string;
  reset_requested_at: string | null;
}

interface UserIdReportRow {
  entity_type: string;
  record_id: string;
  identifier: string;
  full_name: string;
  role: string;
  branch_name: string;
  class_or_dept: string;
  erp_id: string;
  username: string;
  email: string;
  login_status: string;
}

function statusBadgeVariant(status: string): 'success' | 'warning' | 'secondary' | 'outline' {
  if (status === 'active') return 'success';
  if (status === 'pending') return 'warning';
  if (status === 'inactive') return 'secondary';
  return 'outline';
}

export function AccountOperationsPanel() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const queryClient = useQueryClient();
  const { activeMembership, memberships, currentUser } = useGlobalStore();
  const effectiveRoles = getEffectiveUserRoles(activeMembership, memberships, currentUser?.user_type);
  const canManageAccounts = effectiveRoles.some((r) => ACCOUNT_ADMIN_ROLES.includes(r));

  const [subTab, setSubTab] = React.useState<AccountSubTab>('bulk-login');

  // Bulk Login Creation state
  const [bulkEntityType, setBulkEntityType] = React.useState<'employee' | 'student'>('employee');
  const [bulkSearch, setBulkSearch] = React.useState('');
  const [selectedIds, setSelectedIds] = React.useState<Record<string, boolean>>({});
  const [previewResult, setPreviewResult] = React.useState<{
    dry_run: boolean;
    created_count?: number;
    skipped_count?: number;
    error_count?: number;
    rows: BulkPreviewRow[];
  } | null>(null);

  // Staff Credential Update state
  const [staffSearch, setStaffSearch] = React.useState('');
  const [editingStaff, setEditingStaff] = React.useState<StaffCredentialRow | null>(null);
  const [credEmail, setCredEmail] = React.useState('');
  const [credPhone, setCredPhone] = React.useState('');
  const [credActive, setCredActive] = React.useState(true);
  const [credUnlock, setCredUnlock] = React.useState(false);

  // User ID Report state
  const [reportEntity, setReportEntity] = React.useState<'all' | 'employee' | 'student'>('all');
  const [reportStatus, setReportStatus] = React.useState<'all' | 'active' | 'pending' | 'inactive' | 'unlinked'>('all');
  const [reportSearch, setReportSearch] = React.useState('');

  const closeStaffDrawer = React.useCallback(() => {
    setEditingStaff(null);
    setCredEmail('');
    setCredPhone('');
    setCredActive(true);
    setCredUnlock(false);
  }, []);

  const eligibleQuery = useQuery({
    queryKey: ['accounts', 'eligible', activeMembership?.school_id, bulkEntityType, bulkSearch],
    enabled: canManageAccounts && subTab === 'bulk-login',
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/permissions/accounts/eligible/', {
        params: { entity_type: bulkEntityType, search: bulkSearch || undefined, page_size: 100 },
      });
      return (res.data?.results ?? []) as EligibleRecord[];
    },
  });

  const bulkCreateMutation = useMutation({
    mutationFn: async (dryRun: boolean) => {
      const ids = Object.entries(selectedIds)
        .filter(([, checked]) => checked)
        .map(([id]) => id);
      const res = await apiClient.post('/api/v1/permissions/accounts/bulk-create/', {
        entity_type: bulkEntityType,
        ids,
        dry_run: dryRun,
      });
      return res.data;
    },
    onSuccess: (data, dryRun) => {
      setPreviewResult(data);
      if (!dryRun) {
        setSelectedIds({});
        queryClient.invalidateQueries({ queryKey: ['accounts'] });
        showToast({
          type: 'success',
          title: tr(
            `Created ${data.created_count ?? 0} pending login account(s)`,
            `${data.created_count ?? 0} लंबित लॉगिन खाते बनाए गए`,
          ),
        });
      }
    },
    onError: (err: unknown) => {
      showToast({
        type: 'error',
        title: tr('Bulk login operation failed', 'बल्क लॉगिन प्रक्रिया विफल'),
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const staffCredQuery = useQuery({
    queryKey: ['accounts', 'staff', activeMembership?.school_id, staffSearch],
    enabled: canManageAccounts && subTab === 'staff-credentials',
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/permissions/accounts/staff/', {
        params: { search: staffSearch || undefined, page_size: 100 },
      });
      return (res.data?.results ?? []) as StaffCredentialRow[];
    },
  });

  const updateCredMutation = useMutation({
    mutationFn: async () => {
      if (!editingStaff) throw new Error('No staff selected');
      const res = await apiClient.post(
        `/api/v1/permissions/accounts/staff/${editingStaff.staff_id}/credentials/`,
        {
          ...(credEmail !== (editingStaff.email || '') ? { email: credEmail } : {}),
          ...(credPhone !== (editingStaff.phone || '') ? { phone: credPhone } : {}),
          ...(credActive !== editingStaff.is_active ? { is_active: credActive } : {}),
          ...(credUnlock ? { unlock: true } : {}),
        },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      closeStaffDrawer();
      showToast({
        type: 'success',
        title: tr('Staff credentials updated', 'स्टाफ क्रेडेंशियल अपडेट किए गए'),
      });
    },
    onError: (err: unknown) => {
      showToast({
        type: 'error',
        title: tr('Failed to update credentials', 'क्रेडेंशियल अपडेट करने में त्रुटि'),
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const userIdReportQuery = useQuery({
    queryKey: ['accounts', 'user-id-report', activeMembership?.school_id, reportEntity, reportStatus, reportSearch],
    enabled: canManageAccounts && subTab === 'user-id-report',
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/permissions/accounts/user-id-report/', {
        params: {
          entity_type: reportEntity,
          login_status: reportStatus,
          search: reportSearch || undefined,
          page_size: 100,
        },
      });
      return res.data as {
        results: UserIdReportRow[];
        count: number;
        summary: { total: number; active: number; pending: number; inactive: number; unlinked: number };
      };
    },
  });

  const handleDownloadCsv = async () => {
    try {
      const res = await apiClient.get('/api/v1/permissions/accounts/user-id-report/', {
        params: {
          entity_type: reportEntity,
          login_status: reportStatus,
          search: reportSearch.trim() || undefined,
          export: 'csv',
        },
        responseType: 'blob',
      });
      const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'user-id-report.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast({
        type: 'error',
        title: tr('CSV export failed', 'CSV निर्यात विफल'),
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const eligibleRows = eligibleQuery.data ?? [];
  const selectedCount = Object.values(selectedIds).filter(Boolean).length;
  const allSelected = eligibleRows.length > 0 && eligibleRows.every((r) => selectedIds[r.record_id]);

  if (!canManageAccounts) {
    return (
      <VFCard className="border border-border rounded-[4px]" bodyClassName="p-8">
        <VFEmptyState
          compact
          icon={<AlertCircle className="h-5 w-5 text-destructive" />}
          title={tr('Access Restricted', 'एक्सेस प्रतिबंधित')}
          description={tr(
            'Only School Admins, Principals, or Platform Administrators can manage accounts and credentials.',
            'केवल स्कूल एडमिन, प्रिंसिपल या प्लेटफ़ॉर्म एडमिन ही खाते व क्रेडेंशियल प्रबंधित कर सकते हैं।'
          )}
        />
      </VFCard>
    );
  }

  return (
    <div className="space-y-3">
      <VFTabs
        variant="pills"
        activeTabId={subTab}
        onTabChange={(id) => setSubTab(id as AccountSubTab)}
        items={[
          {
            id: 'bulk-login',
            label: tr('Bulk Login Creation', 'बल्क लॉगिन निर्माण'),
            icon: <UserPlus className="h-3.5 w-3.5" />,
          },
          {
            id: 'staff-credentials',
            label: tr('Staff Credentials', 'स्टाफ क्रेडेंशियल'),
            icon: <KeyRound className="h-3.5 w-3.5" />,
          },
          {
            id: 'user-id-report',
            label: tr('User ID Reports', 'यूज़र आईडी रिपोर्ट'),
            icon: <FileSpreadsheet className="h-3.5 w-3.5" />,
          },
        ]}
      />

      {subTab === 'bulk-login' && (
        <VFCard
          title={tr('Bulk Login Creation (Pending Reset-Token Flow)', 'बल्क लॉगिन निर्माण')}
          description={tr(
            'Select eligible users, run a dry-run check-answers review, then confirm to provision pending reset-token accounts (never stores or returns plaintext passwords).',
            'पात्र उपयोगकर्ता चुनें, ड्राई-रन समीक्षा देखें, और फिर लंबित रीसेट-टोकन खाते बनाने की पुष्टि करें (कोई प्लेनटेक्स्ट पासवर्ड नहीं)।',
          )}
          actions={
            !previewResult ? (
              <VFButton
                size="sm"
                className="h-8 rounded-[4px]"
                disabled={selectedCount === 0}
                isLoading={bulkCreateMutation.isPending}
                onClick={() => bulkCreateMutation.mutate(true)}
              >
                {tr(`Review & Dry-Run (${selectedCount})`, `समीक्षा व ड्राई-रन (${selectedCount})`)}
              </VFButton>
            ) : previewResult.dry_run ? (
              <div className="flex items-center gap-2">
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px]"
                  disabled={bulkCreateMutation.isPending}
                  onClick={() => setPreviewResult(null)}
                >
                  {tr('Back / Change Selection', 'वापस / चयन बदलें')}
                </VFButton>
                <VFButton
                  size="sm"
                  className="h-8 rounded-[4px]"
                  disabled={
                    previewResult.rows.filter((r) => r.status !== 'error' && r.status !== 'skipped').length === 0
                  }
                  isLoading={bulkCreateMutation.isPending}
                  onClick={() => bulkCreateMutation.mutate(false)}
                >
                  {tr('Confirm & Create Logins', 'पुष्टि करें और लॉगिन बनाएं')}
                </VFButton>
              </div>
            ) : (
              <VFButton
                size="sm"
                variant="outline"
                className="h-8 rounded-[4px]"
                onClick={() => setPreviewResult(null)}
              >
                {tr('Start Another Batch', 'नया बैच शुरू करें')}
              </VFButton>
            )
          }
          bodyClassName="p-2 space-y-3"
        >
          {!previewResult ? (
            <>
              <div className="flex items-center gap-2 flex-wrap">
                <VFSelect
                  value={bulkEntityType}
                  onChange={(val) => {
                    setBulkEntityType(String(val) as 'employee' | 'student');
                    setSelectedIds({});
                    setPreviewResult(null);
                  }}
                  options={[
                    { value: 'employee', label: tr('Unlinked Employees', 'बिना लॉगिन कर्मचारी') },
                    { value: 'student', label: tr('Unlinked Students', 'बिना लॉगिन छात्र') },
                  ]}
                  className="h-8 w-48 rounded-[4px]"
                />
                <VFSearchBar
                  size="sm"
                  showShortcut={false}
                  value={bulkSearch}
                  onChange={setBulkSearch}
                  onSearch={setBulkSearch}
                  placeholder={tr('Search by name, code, or email…', 'नाम, कोड या ईमेल से खोजें…')}
                  className="w-64"
                />
                <VFBadge variant="outline" className="ml-auto rounded-[4px] font-mono text-[11px]">
                  {tr('Step 1 of 2 · Select Eligible Users', 'चरण 1 / 2 · उपयोगकर्ता चुनें')}
                </VFBadge>
              </div>

              {eligibleQuery.isLoading ? (
                <VFLoadingSkeleton className="h-32 w-full" />
              ) : eligibleQuery.isError ? (
                <VFEmptyState
                  compact
                  icon={<AlertCircle className="h-5 w-5 text-destructive" />}
                  title={tr('Failed to load eligible accounts', 'पात्र खाते लोड नहीं हो सके')}
                  description={tr('Retry once the connection or permissions check succeeds.', 'कनेक्शन या अनुमति सत्यापन के बाद पुनः प्रयास करें।')}
                  primaryAction={{ label: tr('Retry', 'पुनः प्रयास'), onClick: () => void eligibleQuery.refetch() }}
                />
              ) : eligibleRows.length === 0 ? (
                <VFEmptyState
                  title={tr('No unlinked records found', 'कोई अनलिंक्ड रिकॉर्ड नहीं मिला')}
                  description={tr(
                    'All matching employees or students already have linked login accounts.',
                    'सभी मिलान करने वाले खातों के पास पहले से लॉगिन है।',
                  )}
                />
              ) : (
                <VFTable>
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell className="w-10">
                        <VFCheckbox
                          label=""
                          aria-label={tr('Select all', 'सभी चुनें')}
                          checked={allSelected}
                          onChange={(e) => {
                            const next: Record<string, boolean> = {};
                            if (e.target.checked) {
                              for (const r of eligibleRows) next[r.record_id] = true;
                            }
                            setSelectedIds(next);
                            setPreviewResult(null);
                          }}
                        />
                      </VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Identifier', 'कोड')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Full Name', 'पूरा नाम')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Dept / Class', 'विभाग / कक्षा')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Email', 'ईमेल')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Phone', 'फ़ोन')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {eligibleRows.map((row) => (
                      <VFTableRow key={row.record_id}>
                        <VFTableCell>
                          <VFCheckbox
                            label=""
                            aria-label={row.full_name}
                            checked={Boolean(selectedIds[row.record_id])}
                            onChange={(e) => {
                              setSelectedIds((prev) => ({ ...prev, [row.record_id]: e.target.checked }));
                              setPreviewResult(null);
                            }}
                          />
                        </VFTableCell>
                        <VFTableCell className="font-mono text-xs font-semibold">{row.identifier}</VFTableCell>
                        <VFTableCell className="text-xs font-medium">{row.full_name}</VFTableCell>
                        <VFTableCell className="text-xs text-muted-foreground">{row.class_or_dept || '—'}</VFTableCell>
                        <VFTableCell className="text-xs">{row.email || '—'}</VFTableCell>
                        <VFTableCell className="text-xs tabular-nums">{row.phone || '—'}</VFTableCell>
                      </VFTableRow>
                    ))}
                  </VFTableBody>
                </VFTable>
              )}
            </>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="rounded-[4px] border border-border bg-slate-50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <div className="font-bold text-sm text-foreground">
                      {previewResult.dry_run
                        ? tr('Check your answers before creating logins', 'लॉगिन बनाने से पहले विवरण जांचें')
                        : tr('Login Provisioning Complete', 'लॉगिन निर्माण पूर्ण')}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {tr(
                        'Accounts are provisioned with unusable passwords and pending reset-token activation. Plaintext passwords are never stored or returned.',
                        'खाते बिना प्लेनटेक्स्ट पासवर्ड के लंबित रीसेट-टोकन के साथ बनाए जाते हैं।',
                      )}
                    </p>
                  </div>
                  <VFBadge variant={previewResult.dry_run ? 'info' : 'success'} className="rounded-[4px]">
                    {previewResult.dry_run
                      ? tr('Step 2 of 2 · Dry-Run Review', 'चरण 2 / 2 · ड्राई-रन समीक्षा')
                      : tr('Committed', 'पुष्ट किया गया')}
                  </VFBadge>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <div className="rounded-[4px] border border-border bg-white p-2">
                    <div className="text-[10px] uppercase font-bold text-muted-foreground">
                      {tr('Entity Type', 'प्रकार')}
                    </div>
                    <div className="font-bold capitalize">
                      {bulkEntityType === 'employee' ? tr('Employees', 'कर्मचारी') : tr('Students', 'छात्र')}
                    </div>
                  </div>
                  <div className="rounded-[4px] border border-border bg-white p-2">
                    <div className="text-[10px] uppercase font-bold text-muted-foreground">
                      {tr('Selected', 'चयनित')}
                    </div>
                    <div className="font-bold tabular-nums">{previewResult.rows.length}</div>
                  </div>
                  <div className="rounded-[4px] border border-border bg-white p-2">
                    <div className="text-[10px] uppercase font-bold text-emerald-700">
                      {previewResult.dry_run ? tr('Ready to Create', 'बनाने के लिए तैयार') : tr('Created', 'बनाए गए')}
                    </div>
                    <div className="font-bold tabular-nums text-emerald-700">
                      {previewResult.dry_run
                        ? previewResult.rows.filter((r) => r.status !== 'error' && r.status !== 'skipped').length
                        : (previewResult.created_count ?? 0)}
                    </div>
                  </div>
                  <div className="rounded-[4px] border border-border bg-white p-2">
                    <div className="text-[10px] uppercase font-bold text-rose-700">
                      {tr('Skipped / Errors', 'छोड़े गए / त्रुटियाँ')}
                    </div>
                    <div className="font-bold tabular-nums text-rose-700">
                      {(previewResult.error_count ?? 0) + (previewResult.skipped_count ?? 0)}
                    </div>
                  </div>
                </div>
              </div>

              <VFTable>
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell>{tr('Identifier', 'कोड')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Full Name', 'पूरा नाम')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('ERP ID', 'ERP ID')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Notes / Errors', 'टिप्पणी / त्रुटियाँ')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {previewResult.rows.map((r, i) => (
                    <VFTableRow key={`${r.record_id || r.ref || i}`}>
                      <VFTableCell className="font-mono text-xs font-semibold">
                        {r.identifier || r.ref || '—'}
                      </VFTableCell>
                      <VFTableCell className="text-xs font-medium">{r.full_name || '—'}</VFTableCell>
                      <VFTableCell className="font-mono text-xs">{r.erp_id || '—'}</VFTableCell>
                      <VFTableCell>
                        <VFBadge
                          variant={r.status === 'error' || r.status === 'skipped' ? 'warning' : 'success'}
                          className="rounded-[2px]"
                        >
                          {r.status}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell className="text-xs">
                        {r.errors && r.errors.length > 0 ? (
                          <span className="text-rose-600">{r.errors.join(', ')}</span>
                        ) : r.reason ? (
                          <span className="text-muted-foreground">{r.reason}</span>
                        ) : (
                          <span className="text-emerald-700">
                            {tr('Pending reset-token ready', 'रीसेट-टोकन के लिए तैयार')}
                          </span>
                        )}
                      </VFTableCell>
                    </VFTableRow>
                  ))}
                </VFTableBody>
              </VFTable>
            </div>
          )}
        </VFCard>
      )}

      {subTab === 'staff-credentials' && (
        <VFCard
          title={tr('Staff Credential Maintenance', 'स्टाफ क्रेडेंशियल प्रबंधन')}
          description={tr(
            'Update login contact details, change account status, or clear a lockout.',
            'लॉगिन ईमेल/फ़ोन अपडेट करें, खाता अनलॉक करें या टोकन-आधारित पासवर्ड रीसेट ट्रिगर करें।',
          )}
          bodyClassName="p-2 space-y-2"
        >
          <VFSearchBar
            size="sm"
            showShortcut={false}
            value={staffSearch}
            onChange={setStaffSearch}
            onSearch={setStaffSearch}
            placeholder={tr('Search staff by name, code, ERP ID, or email…', 'नाम, कोड, ERP ID से खोजें…')}
            className="w-72"
          />

          {staffCredQuery.isLoading ? (
            <VFLoadingSkeleton className="h-32 w-full" />
          ) : staffCredQuery.isError ? (
            <VFEmptyState
              compact
              icon={<AlertCircle className="h-5 w-5 text-destructive" />}
              title={tr('Failed to load staff credentials', 'स्टाफ क्रेडेंशियल लोड नहीं हो सके')}
              description={tr('Retry once the connection or permissions check succeeds.', 'कनेक्शन या अनुमति सत्यापन के बाद पुनः प्रयास करें।')}
              primaryAction={{ label: tr('Retry', 'पुनः प्रयास'), onClick: () => void staffCredQuery.refetch() }}
            />
          ) : (staffCredQuery.data ?? []).length === 0 ? (
            <VFEmptyState
              title={tr('No staff records found', 'कोई स्टाफ रिकॉर्ड नहीं मिला')}
              description={tr('Adjust your search filter or add staff records first.', 'खोज फ़िल्टर बदलें या पहले स्टाफ रिकॉर्ड जोड़ें।')}
            />
          ) : (
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Name', 'नाम')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('ERP ID', 'ERP ID')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Email', 'ईमेल')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell className="text-right">{tr('Actions', 'कार्य')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {(staffCredQuery.data ?? []).map((row) => (
                  <VFTableRow key={row.staff_id}>
                    <VFTableCell className="font-mono text-xs font-semibold">{row.employee_code}</VFTableCell>
                    <VFTableCell className="text-xs font-medium">{row.full_name}</VFTableCell>
                    <VFTableCell className="font-mono text-xs">{row.erp_id || '—'}</VFTableCell>
                    <VFTableCell className="text-xs">{row.email || '—'}</VFTableCell>
                    <VFTableCell>
                      <div className="flex items-center gap-1">
                        <VFBadge variant={statusBadgeVariant(row.login_status)} className="rounded-[2px]">
                          {row.login_status}
                        </VFBadge>
                        {row.is_locked && (
                          <VFBadge variant="warning" className="rounded-[2px]">
                            {tr('Locked', 'लॉक्ड')}
                          </VFBadge>
                        )}
                      </div>
                    </VFTableCell>
                    <VFTableCell className="text-right">
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="h-7 rounded-[4px]"
                        disabled={!row.user_id}
                        onClick={() => {
                          setEditingStaff(row);
                          setCredEmail(row.email || '');
                          setCredPhone(row.phone || '');
                          setCredActive(row.is_active);
                          setCredUnlock(false);
                        }}
                      >
                        {row.user_id ? tr('Manage', 'प्रबंधित करें') : tr('Unlinked', 'लिंक नहीं')}
                      </VFButton>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}

      {subTab === 'user-id-report' && (
        <VFCard
          title={tr('Employee & Student User ID Report', 'कर्मचारी व छात्र यूज़र आईडी रिपोर्ट')}
          description={tr(
            'Audit login status, ERP IDs, usernames, and export formula-safe CSV reports.',
            'लॉगिन स्थिति, ERP ID और यूज़रनेम देखें तथा CSV रिपोर्ट निर्यात करें।',
          )}
          actions={
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 rounded-[4px]"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={handleDownloadCsv}
            >
              {tr('Export CSV', 'CSV निर्यात करें')}
            </VFButton>
          }
          bodyClassName="p-2 space-y-2"
        >
          <div className="flex items-center gap-2 flex-wrap">
            <VFSelect
              value={reportEntity}
              onChange={(val) => setReportEntity(String(val) as 'all' | 'employee' | 'student')}
              options={[
                { value: 'all', label: tr('All Users', 'सभी उपयोगकर्ता') },
                { value: 'employee', label: tr('Employees', 'कर्मचारी') },
                { value: 'student', label: tr('Students', 'छात्र') },
              ]}
              className="h-8 w-40 rounded-[4px]"
            />
            <VFSelect
              value={reportStatus}
              onChange={(val) =>
                setReportStatus(String(val) as 'all' | 'active' | 'pending' | 'inactive' | 'unlinked')
              }
              options={[
                { value: 'all', label: tr('All Statuses', 'सभी स्थितियाँ') },
                { value: 'active', label: tr('Active', 'सक्रिय') },
                { value: 'pending', label: tr('Pending Reset', 'रीसेट लंबित') },
                { value: 'inactive', label: tr('Inactive', 'निष्क्रिय') },
                { value: 'unlinked', label: tr('Unlinked', 'बिना लॉगिन') },
              ]}
              className="h-8 w-40 rounded-[4px]"
            />
            <VFSearchBar
              size="sm"
              showShortcut={false}
              value={reportSearch}
              onChange={setReportSearch}
              onSearch={setReportSearch}
              placeholder={tr('Search ERP ID, name, identifier…', 'ERP ID, नाम या कोड खोजें…')}
              className="w-64"
            />
            {userIdReportQuery.data?.summary && (
              <div className="flex items-center gap-1.5 ml-auto text-[11px]">
                <VFBadge variant="outline" className="rounded-[2px]">
                  <Users className="h-3 w-3 mr-1" />
                  {userIdReportQuery.data.summary.total}
                </VFBadge>
                <VFBadge variant="success" className="rounded-[2px]">
                  {tr('Active:', 'सक्रिय:')} {userIdReportQuery.data.summary.active}
                </VFBadge>
                <VFBadge variant="warning" className="rounded-[2px]">
                  {tr('Pending:', 'लंबित:')} {userIdReportQuery.data.summary.pending}
                </VFBadge>
              </div>
            )}
          </div>

          {userIdReportQuery.isLoading ? (
            <VFLoadingSkeleton className="h-36 w-full" />
          ) : userIdReportQuery.isError ? (
            <VFEmptyState
              compact
              icon={<AlertCircle className="h-5 w-5 text-destructive" />}
              title={tr('Failed to load user ID report', 'यूज़र आईडी रिपोर्ट लोड नहीं हो सकी')}
              description={tr('Retry once the connection or permissions check succeeds.', 'कनेक्शन या अनुमति सत्यापन के बाद पुनः प्रयास करें।')}
              primaryAction={{ label: tr('Retry', 'पुनः प्रयास'), onClick: () => void userIdReportQuery.refetch() }}
            />
          ) : (userIdReportQuery.data?.results ?? []).length === 0 ? (
            <VFEmptyState
              title={tr('No matching user IDs', 'कोई मिलान करने वाला यूज़र आईडी नहीं')}
              description={tr('Try changing the entity type or status filter.', 'उपयोगकर्ता प्रकार या स्थिति फ़िल्टर बदलकर देखें।')}
            />
          ) : (
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Type', 'प्रकार')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Identifier', 'कोड')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Full Name', 'नाम')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Dept / Class', 'विभाग / कक्षा')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('ERP ID', 'ERP ID')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Username', 'यूज़रनेम')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {(userIdReportQuery.data?.results ?? []).map((r) => (
                  <VFTableRow key={`${r.entity_type}-${r.record_id}`}>
                    <VFTableCell className="text-xs capitalize">{r.entity_type}</VFTableCell>
                    <VFTableCell className="font-mono text-xs font-semibold">{r.identifier}</VFTableCell>
                    <VFTableCell className="text-xs font-medium">{r.full_name}</VFTableCell>
                    <VFTableCell className="text-xs text-muted-foreground">{r.class_or_dept || '—'}</VFTableCell>
                    <VFTableCell className="font-mono text-xs">{r.erp_id || '—'}</VFTableCell>
                    <VFTableCell className="font-mono text-xs">{r.username || '—'}</VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={statusBadgeVariant(r.login_status)} className="rounded-[2px]">
                        {r.login_status}
                      </VFBadge>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}

      {/* Staff Credential Drawer */}
      <VFDrawer
        isOpen={Boolean(editingStaff)}
        onClose={closeStaffDrawer}
        title={
          editingStaff
            ? tr(`Credentials: ${editingStaff.full_name}`, `क्रेडेंशियल: ${editingStaff.full_name}`)
            : ''
        }
        description={tr(
          'Admin-initiated credential maintenance (no plaintext passwords).',
          'एडमिन द्वारा क्रेडेंशियल प्रबंधन।',
        )}
        className="max-w-md"
        bodyClassName="p-3 space-y-3 text-xs"
        footerActions={
          <div className="flex justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" className="h-8 rounded-[4px]" onClick={closeStaffDrawer}>
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              isLoading={updateCredMutation.isPending}
              onClick={() => updateCredMutation.mutate()}
            >
              {tr('Apply Changes', 'परिवर्तन लागू करें')}
            </VFButton>
          </div>
        }
      >
        <VFInput
          label={tr('Login Email', 'लॉगिन ईमेल')}
          type="email"
          value={credEmail}
          onChange={(e) => setCredEmail(e.target.value)}
          className="h-8 rounded-[4px]"
        />
        <VFInput
          label={tr('Login Phone', 'लॉगिन फ़ोन')}
          value={credPhone}
          onChange={(e) => setCredPhone(e.target.value)}
          className="h-8 rounded-[4px]"
        />
        <div className="p-2 rounded-[4px] border border-border bg-slate-50">
          <VFCheckbox
            label={tr('Account Active', 'खाता सक्रिय')}
            checked={credActive}
            onChange={(e) => setCredActive(e.target.checked)}
          />
        </div>
        <div className="p-2 rounded-[4px] border border-border bg-slate-50">
          <VFCheckbox
            label={tr('Unlock Account (Clear Lockout)', 'खाता अनलॉक करें')}
            checked={credUnlock}
            onChange={(e) => setCredUnlock(e.target.checked)}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          {tr(
            'Staff can reset their password using Forgot Password on the sign-in page.',
            'स्टाफ साइन-इन पेज पर पासवर्ड भूल गए विकल्प से अपना पासवर्ड रीसेट कर सकते हैं।',
          )}
        </p>
      </VFDrawer>
    </div>
  );
}
