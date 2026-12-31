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
  VFLoadingTable,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import { CheckCircle2, Plus, RefreshCw, Shield, SlidersHorizontal, UserCheck, UserX, AlertCircle, Ban } from 'lucide-react';
import { ROLES, type Role } from '@vidyafloww/constants';
import { useTranslation } from '../../hooks/useTranslation';
import { showToast } from '../../layouts/ToastContainer';
import { getEffectiveUserRoles, useGlobalStore } from '../../stores/globalStore';

interface ExecutiveRow {
  membership_id: string;
  user_id: string;
  full_name: string;
  email: string;
  is_active: boolean;
  unrestricted: boolean;
  modules: string[];
  actions: string[];
  created_at: string | null;
}

const MODULE_META: Array<{ id: string; en: string; hi: string; group: string }> = [
  { id: 'admissions', en: 'Admissions', hi: 'प्रवेश', group: 'School' },
  { id: 'students', en: 'Students', hi: 'छात्र', group: 'School' },
  { id: 'academics', en: 'Academics', hi: 'अकादमिक', group: 'Academic' },
  { id: 'timetable', en: 'Timetable', hi: 'समय-सारणी', group: 'Academic' },
  { id: 'teachers', en: 'Staff Directory', hi: 'स्टाफ सूची', group: 'Staff & HR' },
  { id: 'hr', en: 'HR & Attendance', hi: 'HR व उपस्थिति', group: 'Staff & HR' },
  { id: 'payroll', en: 'Payroll', hi: 'पेरोल', group: 'Staff & HR' },
  { id: 'finance', en: 'Fees & Finance', hi: 'फीस व वित्त', group: 'Finance' },
  { id: 'accounting', en: 'Accounting', hi: 'लेखांकन', group: 'Finance' },
  { id: 'reports', en: 'Reports', hi: 'रिपोर्ट', group: 'Common' },
  { id: 'tasks', en: 'Tasks', hi: 'कार्य', group: 'Common' },
  { id: 'school-profile', en: 'School Profile', hi: 'विद्यालय प्रोफ़ाइल', group: 'Common' },
  { id: 'help', en: 'Help & Support', hi: 'सहायता', group: 'Common' },
];

const ACTION_META: Array<{ id: string; en: string; hi: string }> = [
  { id: 'view', en: 'View', hi: 'देखें' },
  { id: 'create', en: 'Create', hi: 'बनाएँ' },
  { id: 'edit', en: 'Edit', hi: 'बदलें' },
  { id: 'delete', en: 'Delete', hi: 'हटाएँ' },
  { id: 'approve', en: 'Approve', hi: 'स्वीकृति' },
];

const ALL_MODULE_IDS = MODULE_META.map((m) => m.id);
const EXECUTIVE_MANAGER_ROLES: Role[] = [
  ROLES.PLATFORM_ADMIN,
  ROLES.PLATFORM_EXECUTIVE,
  ROLES.SCHOOL_ADMIN,
  ROLES.PRINCIPAL,
  ROLES.DEMO,
];

interface ExecutiveListResponse {
  results: ExecutiveRow[];
  available_modules?: string[];
  available_actions?: string[];
}

export function ExecutiveControlPanel() {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const { activeMembership, memberships, currentUser } = useGlobalStore();
  const effectiveRoles = getEffectiveUserRoles(activeMembership, memberships, currentUser?.user_type);
  const canManageExecutives = effectiveRoles.some((r) => EXECUTIVE_MANAGER_ROLES.includes(r));
  const qc = useQueryClient();

  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newEmail, setNewEmail] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [newUnrestricted, setNewUnrestricted] = React.useState(false);
  const [newModules, setNewModules] = React.useState<string[]>([]);
  const [newActions, setNewActions] = React.useState<string[]>(['view']);

  const [editing, setEditing] = React.useState<ExecutiveRow | null>(null);
  const [editUnrestricted, setEditUnrestricted] = React.useState(false);
  const [editModules, setEditModules] = React.useState<string[]>([]);
  const [editActions, setEditActions] = React.useState<string[]>([]);

  const resetCreateDraft = React.useCallback(() => {
    setNewName('');
    setNewEmail('');
    setNewPassword('');
    setNewUnrestricted(false);
    setNewModules([]);
    setNewActions(['view']);
  }, []);

  const resetEditDraft = React.useCallback(() => {
    setEditing(null);
    setEditUnrestricted(false);
    setEditModules([]);
    setEditActions([]);
  }, []);

  const execQuery = useQuery({
    queryKey: ['school-executives', activeMembership?.school_id],
    enabled: Boolean(activeMembership?.school_id) && canManageExecutives,
    queryFn: async () => {
      const res = await apiClient.get<ExecutiveListResponse>('/api/v1/permissions/executives/', {
        params: { page_size: 100 },
      });
      return res.data;
    },
  });

  const allowedModuleMeta = React.useMemo(() => {
    const serverModules = execQuery.data?.available_modules;
    if (Array.isArray(serverModules)) {
      const allowedSet = new Set(serverModules);
      return MODULE_META.filter((m) => allowedSet.has(m.id));
    }
    return execQuery.isSuccess ? MODULE_META : [];
  }, [execQuery.data?.available_modules, execQuery.isSuccess]);

  const allowedActionMeta = React.useMemo(() => {
    const serverActions = execQuery.data?.available_actions;
    if (Array.isArray(serverActions)) {
      const allowedSet = new Set(serverActions);
      return ACTION_META.filter((a) => allowedSet.has(a.id));
    }
    return execQuery.isSuccess ? ACTION_META : [];
  }, [execQuery.data?.available_actions, execQuery.isSuccess]);

  const allowedModuleIds = React.useMemo(() => allowedModuleMeta.map((m) => m.id), [allowedModuleMeta]);
  const allowedActionIds = React.useMemo(() => allowedActionMeta.map((a) => a.id), [allowedActionMeta]);

  const createMutation = useMutation({
    mutationFn: async () => {
      const filteredModules = newModules.filter((m) => allowedModuleIds.includes(m));
      const filteredActions = newActions.filter((a) => allowedActionIds.includes(a));
      return apiClient.post('/api/v1/permissions/executives/', {
        full_name: newName.trim(),
        email: newEmail.trim(),
        password: newPassword.trim() || undefined,
        unrestricted: newUnrestricted,
        modules: newUnrestricted ? undefined : filteredModules,
        actions: newUnrestricted ? undefined : filteredActions,
      });
    },
    onSuccess: () => {
      setIsCreateOpen(false);
      resetCreateDraft();
      qc.invalidateQueries({ queryKey: ['school-executives'] });
      showToast({
        title: tr('School Executive Ready', 'स्कूल एग्ज़ीक्यूटिव तैयार'),
        description: tr('Account created and permissions saved.', 'खाता बनाया गया और अनुमतियाँ सहेजी गईं।'),
        type: 'success',
      });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message ||
        (err instanceof Error ? err.message : 'Unable to save executive.');
      showToast({
        title: tr('Failed to Create Executive', 'बनाने में विफल'),
        description: msg,
        type: 'error',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ membershipId, payload }: { membershipId: string; payload: Record<string, unknown> }) =>
      apiClient.patch(`/api/v1/permissions/executives/${membershipId}/`, payload),
    onSuccess: () => {
      resetEditDraft();
      qc.invalidateQueries({ queryKey: ['school-executives'] });
      showToast({
        title: tr('Executive Access Updated', 'अनुमतियाँ अपडेट हुईं'),
        description: tr('Changes apply immediately to this School Executive.', 'बदलाव तुरंत इस एग्ज़ीक्यूटिव पर लागू होंगे।'),
        type: 'success',
      });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message ||
        (err instanceof Error ? err.message : 'Unable to update executive.');
      showToast({
        title: tr('Update Failed', 'अपडेट विफल'),
        description: msg,
        type: 'error',
      });
    },
  });

  const openCreate = () => {
    resetCreateDraft();
    setIsCreateOpen(true);
  };

  const openConfigure = (row: ExecutiveRow) => {
    setEditing(row);
    const isUnrestricted = Boolean(row.unrestricted);
    setEditUnrestricted(isUnrestricted);
    setEditModules(
      isUnrestricted
        ? [...allowedModuleIds]
        : Array.isArray(row.modules)
          ? row.modules.filter((m) => allowedModuleIds.includes(m))
          : [],
    );
    setEditActions(
      isUnrestricted
        ? [...allowedActionIds]
        : Array.isArray(row.actions)
          ? row.actions.filter((a) => allowedActionIds.includes(a))
          : [],
    );
  };

  const toggleItem = (list: string[], setList: (next: string[]) => void, id: string) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const applyPreset = (
    preset: 'full' | 'academic' | 'finance' | 'readonly' | 'revoke',
    setUnrestricted: (v: boolean) => void,
    setMods: (v: string[]) => void,
    setActs: (v: string[]) => void,
  ) => {
    const intersect = (items: string[], allowed: string[]) => items.filter((id) => allowed.includes(id));
    if (preset === 'full') {
      setUnrestricted(true);
      setMods([...allowedModuleIds]);
      setActs([...allowedActionIds]);
    } else if (preset === 'academic') {
      setUnrestricted(false);
      setMods(intersect(['admissions', 'students', 'academics', 'timetable', 'reports', 'tasks'], allowedModuleIds));
      setActs(intersect(['view', 'create', 'edit', 'approve'], allowedActionIds));
    } else if (preset === 'finance') {
      setUnrestricted(false);
      setMods(intersect(['students', 'finance', 'accounting', 'payroll', 'reports', 'tasks'], allowedModuleIds));
      setActs(intersect(['view', 'create', 'edit', 'approve'], allowedActionIds));
    } else if (preset === 'readonly') {
      setUnrestricted(false);
      setMods([...allowedModuleIds]);
      setActs(intersect(['view'], allowedActionIds));
    } else {
      setUnrestricted(false);
      setMods([]);
      setActs([]);
    }
  };

  const renderToggleMatrix = (
    unrestricted: boolean,
    setUnrestricted: (v: boolean) => void,
    mods: string[],
    setMods: (v: string[]) => void,
    acts: string[],
    setActs: (v: string[]) => void,
  ) => (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <VFCheckbox
          label={tr('Full Unrestricted Access (same as Principal)', 'पूर्ण असीमित एक्सेस (प्रिंसिपल के समान)')}
          checked={unrestricted}
          onChange={(e) => {
            const next = e.target.checked;
            setUnrestricted(next);
            if (next) {
              setMods([...allowedModuleIds]);
              setActs([...allowedActionIds]);
            } else {
              const nextMods = mods.filter((m) => allowedModuleIds.includes(m));
              const nextActs = acts.filter((a) => allowedActionIds.includes(a));
              setMods(nextMods);
              setActs(nextActs.length > 0 ? nextActs : ['view'].filter((a) => allowedActionIds.includes(a)));
            }
          }}
        />
        <div className="flex items-center gap-1.5 flex-wrap">
          <VFButton size="sm" variant="outline" className="h-7 text-[11px] rounded-[4px]" onClick={() => applyPreset('academic', setUnrestricted, setMods, setActs)}>
            {tr('Academic', 'अकादमिक')}
          </VFButton>
          <VFButton size="sm" variant="outline" className="h-7 text-[11px] rounded-[4px]" onClick={() => applyPreset('finance', setUnrestricted, setMods, setActs)}>
            {tr('Finance', 'वित्त')}
          </VFButton>
          <VFButton size="sm" variant="outline" className="h-7 text-[11px] rounded-[4px]" onClick={() => applyPreset('readonly', setUnrestricted, setMods, setActs)}>
            {tr('Read Only', 'केवल देखें')}
          </VFButton>
          <VFButton
            size="sm"
            variant="danger"
            className="h-7 text-[11px] rounded-[4px]"
            leftIcon={<Ban className="h-3 w-3" />}
            onClick={() => applyPreset('revoke', setUnrestricted, setMods, setActs)}
          >
            {tr('Revoke All', 'सभी हटाएँ')}
          </VFButton>
        </div>
      </div>

      {!unrestricted && (
        <>
          <div className="rounded-[4px] border border-border bg-slate-50 p-2.5 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
              {tr('Allowed Actions', 'अनुमत कार्य')}
            </p>
            {allowedActionMeta.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {tr('No actions are currently available within your authority.', 'आपके अधिकार क्षेत्र में कोई कार्य उपलब्ध नहीं है।')}
              </p>
            ) : (
              <div className="flex flex-wrap gap-3">
                {allowedActionMeta.map((a) => (
                  <VFCheckbox
                    key={a.id}
                    label={tr(a.en, a.hi)}
                    checked={acts.includes(a.id)}
                    onChange={() => toggleItem(acts, setActs, a.id)}
                  />
                ))}
              </div>
            )}
            {acts.length === 1 && acts[0] === 'view' && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-[4px] px-2 py-1">
                {tr(
                  'Read-only grant: executive can only view selected modules and cannot create, edit, delete, or approve.',
                  'केवल-पठन अनुमति: एग्ज़ीक्यूटिव केवल चयनित मॉड्यूल देख सकते हैं, बदलाव नहीं कर सकते।'
                )}
              </p>
            )}
          </div>

          <div className="rounded-[4px] border border-border bg-white p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                {tr(
                  `Allowed Modules (${mods.length}/${allowedModuleIds.length})`,
                  `अनुमत मॉड्यूल (${mods.length}/${allowedModuleIds.length})`,
                )}
              </p>
              {allowedModuleIds.length > 0 && (
                <button
                  type="button"
                  className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                  onClick={() => setMods(mods.length === allowedModuleIds.length ? [] : [...allowedModuleIds])}
                >
                  {mods.length === allowedModuleIds.length ? tr('Clear all', 'सभी हटाएँ') : tr('Select all', 'सभी चुनें')}
                </button>
              )}
            </div>
            {allowedModuleMeta.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {tr('No modules are currently available within your authority.', 'आपके अधिकार क्षेत्र में कोई मॉड्यूल उपलब्ध नहीं है।')}
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {allowedModuleMeta.map((m) => (
                  <div key={m.id} className="rounded-[4px] border border-border/70 px-2 py-1.5 bg-slate-50/50">
                    <VFCheckbox
                      label={tr(m.en, m.hi)}
                      checked={mods.includes(m.id)}
                      onChange={() => toggleItem(mods, setMods, m.id)}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {(mods.length === 0 || acts.length === 0) && (
            <div className="rounded-[4px] border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900 flex items-start gap-2">
              <AlertCircle className="h-3.5 w-3.5 text-amber-700 shrink-0 mt-0.5" />
              <span>
                {tr(
                  'No active module/action access selected. To immediately block sign-in for this executive, also use Disable (Revoke) on their row.',
                  'कोई सक्रिय मॉड्यूल/कार्य नहीं चुना गया। इस एग्ज़ीक्यूटिव का लॉगिन तुरंत रोकने के लिए उनकी पंक्ति पर "बंद करें (रद्द)" भी उपयोग करें।'
                )}
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );

  if (!canManageExecutives) {
    return (
      <VFCard className="border border-border rounded-[4px]" bodyClassName="p-8">
        <VFEmptyState
          compact
          icon={<AlertCircle className="h-5 w-5 text-destructive" />}
          title={tr('Access Restricted', 'एक्सेस प्रतिबंधित')}
          description={tr(
            'Only School Admins, Principals, or Platform Administrators can manage School Executive accounts and delegation.',
            'केवल स्कूल एडमिन, प्रिंसिपल या प्लेटफ़ॉर्म एडमिन ही स्कूल एग्ज़ीक्यूटिव खाते व अनुमतियाँ प्रबंधित कर सकते हैं।'
          )}
        />
      </VFCard>
    );
  }

  const rows = Array.isArray(execQuery.data?.results) ? execQuery.data.results : [];
  const createSelectionValid =
    Boolean(newName.trim()) &&
    Boolean(newEmail.trim()) &&
    execQuery.isSuccess &&
    (newUnrestricted || (newModules.length > 0 && newActions.length > 0));

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      <div className="flex items-center justify-end gap-2 shrink-0">
        <VFButton
          size="sm"
          variant="outline"
          className="h-8 px-2.5 text-xs rounded-[4px]"
          leftIcon={<RefreshCw className={execQuery.isFetching ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />}
          disabled={execQuery.isFetching}
          onClick={() => void execQuery.refetch()}
        >
          {tr('Refresh', 'रिफ़्रेश')}
        </VFButton>
        <VFBadge variant="secondary" className="font-mono text-[10px]">
          {rows.length} {tr('executives', 'एग्ज़ीक्यूटिव')}
        </VFBadge>
        <VFButton
          size="sm"
          className="h-8 px-3 text-xs font-bold rounded-[4px]"
          leftIcon={<Plus className="h-3.5 w-3.5" />}
          disabled={!execQuery.isSuccess}
          onClick={openCreate}
        >
          {tr('Add Executive', 'एग्ज़ीक्यूटिव जोड़ें')}
        </VFButton>
      </div>
      <VFCard
        className="flex-1 min-h-0 flex flex-col overflow-hidden border border-border rounded-[4px]"
        bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        <div className="flex-1 min-h-0 overflow-y-auto">
          {execQuery.isPending ? (
            <div className="p-3"><VFLoadingTable rows={4} cols={6} /></div>
          ) : execQuery.isError ? (
            <div className="p-8">
              <VFEmptyState
                compact
                icon={<AlertCircle className="h-5 w-5 text-destructive" />}
                title={tr('Unable to load executive permissions', 'एग्ज़ीक्यूटिव अनुमतियाँ लोड नहीं हो सकीं')}
                description={tr(
                  'Executive delegation controls are disabled until server permissions can be verified. Please retry.',
                  'सर्वर अनुमतियाँ सत्यापित होने तक नियंत्रण बंद हैं। कृपया पुनः प्रयास करें।'
                )}
                primaryAction={{ label: tr('Retry', 'पुनः प्रयास'), onClick: () => void execQuery.refetch() }}
              />
            </div>
          ) : rows.length === 0 ? (
            <div className="p-8">
              <VFEmptyState
                compact
                icon={<Shield className="h-5 w-5" />}
                title={tr('No School Executives yet', 'अभी कोई स्कूल एग्ज़ीक्यूटिव नहीं है')}
                description={tr('Create a School Executive account and assign least-privilege module access.', 'नया स्कूल एग्ज़ीक्यूटिव खाता बनाएँ और आवश्यक मॉड्यूल अनुमतियाँ तय करें।')}
                primaryAction={{ label: tr('Add Executive', 'एग्ज़ीक्यूटिव जोड़ें'), onClick: openCreate }}
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{tr('Executive Name', 'नाम')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Email', 'ईमेल')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Module Access', 'मॉड्यूल एक्सेस')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Actions', 'अनुमत कार्य')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{tr('Control', 'नियंत्रण')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {rows.map((row) => {
                  const rowMods = Array.isArray(row.modules) ? row.modules : [];
                  const rowActs = Array.isArray(row.actions) ? row.actions : [];
                  const isViewOnly = !row.unrestricted && rowActs.length === 1 && rowActs[0] === 'view';
                  return (
                    <VFTableRow key={row.membership_id}>
                      <VFTableCell className="font-bold text-slate-950">{row.full_name}</VFTableCell>
                      <VFTableCell className="font-mono text-xs text-muted-foreground">{row.email}</VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant={row.is_active ? 'success' : 'danger'} className="text-[10px] rounded-[3px]">
                          {row.is_active ? tr('Active', 'सक्रिय') : tr('Revoked', 'बंद')}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell>
                        {row.unrestricted ? (
                          <VFBadge variant="primary" className="text-[10px] gap-1 rounded-[3px]">
                            <CheckCircle2 className="h-3 w-3" />
                            {tr('Full School Access', 'पूर्ण स्कूल एक्सेस')}
                          </VFBadge>
                        ) : rowMods.length === 0 ? (
                          <VFBadge variant="outline" className="text-[10px] text-muted-foreground rounded-[3px]">
                            {tr('No Modules', 'कोई मॉड्यूल नहीं')}
                          </VFBadge>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1" title={rowMods.join(', ')}>
                            <VFBadge variant="outline" className="text-[10px] font-mono rounded-[3px]">
                              {rowMods.length}/{allowedModuleIds.length || ALL_MODULE_IDS.length}
                            </VFBadge>
                            {rowMods.slice(0, 2).map((mod) => (
                              <VFBadge key={mod} variant="secondary" className="text-[10px] rounded-[3px]">
                                {mod}
                              </VFBadge>
                            ))}
                            {rowMods.length > 2 && (
                              <span className="text-[10px] text-muted-foreground font-mono">+{rowMods.length - 2}</span>
                            )}
                          </div>
                        )}
                      </VFTableCell>
                      <VFTableCell className="text-xs text-slate-700 capitalize">
                        {row.unrestricted ? (
                          tr('All actions', 'सभी कार्य')
                        ) : isViewOnly ? (
                          <VFBadge variant="warning" className="text-[10px] rounded-[3px] normal-case">
                            {tr('View only', 'केवल देखें')}
                          </VFBadge>
                        ) : (
                          rowActs.join(', ') || '—'
                        )}
                      </VFTableCell>
                      <VFTableCell align="right">
                        <div className="inline-flex items-center gap-1.5">
                          <VFButton
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs rounded-[4px]"
                            leftIcon={<SlidersHorizontal className="h-3 w-3" />}
                            onClick={() => openConfigure(row)}
                          >
                            {tr('Configure', 'सेट करें')}
                          </VFButton>
                          <VFButton
                            size="sm"
                            variant={row.is_active ? 'danger' : 'success'}
                            className="h-7 px-2 text-xs rounded-[4px]"
                            leftIcon={row.is_active ? <UserX className="h-3 w-3" /> : <UserCheck className="h-3 w-3" />}
                            disabled={updateMutation.isPending}
                            onClick={() =>
                              updateMutation.mutate({
                                membershipId: row.membership_id,
                                payload: { is_active: !row.is_active },
                              })
                            }
                          >
                            {row.is_active ? tr('Disable', 'बंद करें') : tr('Enable', 'चालू करें')}
                          </VFButton>
                        </div>
                      </VFTableCell>
                    </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
          )}
        </div>
      </VFCard>

      {/* Create Executive Drawer */}
      <VFDrawer
        isOpen={isCreateOpen}
        onClose={() => {
          setIsCreateOpen(false);
          resetCreateDraft();
        }}
        title={tr('Add School Executive', 'नया स्कूल एग्ज़ीक्यूटिव')}
        description={tr('Create a new executive login or grant scoped School Executive access to an existing school user.', 'नया एग्ज़ीक्यूटिव खाता बनाएँ या मौजूदा स्टाफ को सीमित अनुमतियाँ दें।')}
        className="max-w-xl"
        bodyClassName="p-3 space-y-3"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              size="sm"
              variant="outline"
              className="rounded-[4px]"
              onClick={() => {
                setIsCreateOpen(false);
                resetCreateDraft();
              }}
            >
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              className="font-bold rounded-[4px]"
              isLoading={createMutation.isPending}
              disabled={!createSelectionValid}
              onClick={() => createMutation.mutate()}
            >
              {tr('Save Executive', 'सहेजें')}
            </VFButton>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <VFInput label={tr('Full Name *', 'पूरा नाम *')} value={newName} onChange={(e) => setNewName(e.target.value)} />
          <VFInput label={tr('Email *', 'ईमेल *')} type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
        </div>
        <VFInput
          label={tr('Initial Password (required for new users)', 'प्रारंभिक पासवर्ड (नए खाते के लिए)')}
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="Min 6 characters"
        />
        {renderToggleMatrix(newUnrestricted, setNewUnrestricted, newModules, setNewModules, newActions, setNewActions)}
      </VFDrawer>

      {/* Configure Executive Access Drawer */}
      <VFDrawer
        isOpen={Boolean(editing)}
        onClose={resetEditDraft}
        title={editing ? tr(`Configure Access — ${editing.full_name}`, `अनुमतियाँ — ${editing.full_name}`) : ''}
        description={editing?.email || ''}
        className="max-w-xl"
        bodyClassName="p-3 space-y-3"
        footerActions={
          <div className="flex items-center justify-between gap-2 w-full">
            <div>
              {editing?.is_active && (
                <VFButton
                  size="sm"
                  variant="danger"
                  className="rounded-[4px]"
                  leftIcon={<UserX className="h-3 w-3" />}
                  disabled={updateMutation.isPending}
                  onClick={() =>
                    editing &&
                    updateMutation.mutate({
                      membershipId: editing.membership_id,
                      payload: { is_active: false },
                    })
                  }
                >
                  {tr('Revoke Login', 'लॉगिन रद्द करें')}
                </VFButton>
              )}
            </div>
            <div className="flex items-center gap-2">
              <VFButton size="sm" variant="outline" className="rounded-[4px]" onClick={resetEditDraft}>
                {tr('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                size="sm"
                className="font-bold rounded-[4px]"
                isLoading={updateMutation.isPending}
                disabled={!execQuery.isSuccess}
                onClick={() =>
                  editing &&
                  updateMutation.mutate({
                    membershipId: editing.membership_id,
                    payload: {
                      unrestricted: editUnrestricted,
                      modules: editUnrestricted ? [] : editModules.filter((m) => allowedModuleIds.includes(m)),
                      actions: editUnrestricted ? [] : editActions.filter((a) => allowedActionIds.includes(a)),
                    },
                  })
                }
              >
                {tr('Save Access', 'अनुमतियाँ सहेजें')}
              </VFButton>
            </div>
          </div>
        }
      >
        {renderToggleMatrix(editUnrestricted, setEditUnrestricted, editModules, setEditModules, editActions, setEditActions)}
      </VFDrawer>
    </div>
  );
}
