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
import { CheckCircle2, Plus, Shield, SlidersHorizontal, UserCheck, UserX } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { useGlobalStore } from '../../stores/globalStore';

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
  { id: 'attendance', en: 'Attendance', hi: 'उपस्थिति', group: 'School' },
  { id: 'academics', en: 'Academics', hi: 'अकादमिक', group: 'Academic' },
  { id: 'timetable', en: 'Timetable', hi: 'समय-सारणी', group: 'Academic' },
  { id: 'examinations', en: 'Examinations', hi: 'परीक्षाएँ', group: 'Academic' },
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
const ALL_ACTION_IDS = ACTION_META.map((a) => a.id);

export function ExecutiveControlPanel() {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const { activeMembership, addNotification } = useGlobalStore();
  const qc = useQueryClient();

  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newEmail, setNewEmail] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [newUnrestricted, setNewUnrestricted] = React.useState(true);
  const [newModules, setNewModules] = React.useState<string[]>(ALL_MODULE_IDS);
  const [newActions, setNewActions] = React.useState<string[]>(ALL_ACTION_IDS);

  const [editing, setEditing] = React.useState<ExecutiveRow | null>(null);
  const [editUnrestricted, setEditUnrestricted] = React.useState(true);
  const [editModules, setEditModules] = React.useState<string[]>(ALL_MODULE_IDS);
  const [editActions, setEditActions] = React.useState<string[]>(ALL_ACTION_IDS);

  const execQuery = useQuery({
    queryKey: ['school-executives', activeMembership?.school_id],
    enabled: Boolean(activeMembership?.school_id),
    queryFn: async () => {
      const res = await apiClient.get<{ results: ExecutiveRow[] }>('/api/v1/permissions/executives/');
      return res.data.results ?? [];
    },
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      apiClient.post('/api/v1/permissions/executives/', {
        full_name: newName.trim(),
        email: newEmail.trim(),
        password: newPassword.trim() || undefined,
        unrestricted: newUnrestricted,
        modules: newUnrestricted ? undefined : newModules,
        actions: newUnrestricted ? undefined : newActions,
      }),
    onSuccess: () => {
      setIsCreateOpen(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewUnrestricted(true);
      setNewModules(ALL_MODULE_IDS);
      setNewActions(ALL_ACTION_IDS);
      qc.invalidateQueries({ queryKey: ['school-executives'] });
      addNotification({
        title: tr('School Executive Ready', 'स्कूल एग्ज़ीक्यूटिव तैयार'),
        description: tr('Account created and permissions saved.', 'खाता बनाया गया और अनुमतियाँ सहेजी गईं।'),
        type: 'success',
      });
    },
    onError: (err: any) => {
      addNotification({
        title: tr('Failed to Create Executive', 'बनाने में विफल'),
        description: err?.response?.data?.message || err?.message || 'Unable to save executive.',
        type: 'error',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ membershipId, payload }: { membershipId: string; payload: Record<string, any> }) =>
      apiClient.patch(`/api/v1/permissions/executives/${membershipId}/`, payload),
    onSuccess: () => {
      setEditing(null);
      qc.invalidateQueries({ queryKey: ['school-executives'] });
      addNotification({
        title: tr('Executive Access Updated', 'अनुमतियाँ अपडेट हुईं'),
        description: tr('Changes apply immediately to this School Executive.', 'बदलाव तुरंत इस एग्ज़ीक्यूटिव पर लागू होंगे।'),
        type: 'success',
      });
    },
    onError: (err: any) => {
      addNotification({
        title: tr('Update Failed', 'अपडेट विफल'),
        description: err?.response?.data?.message || err?.message || 'Unable to update executive.',
        type: 'error',
      });
    },
  });

  const openConfigure = (row: ExecutiveRow) => {
    setEditing(row);
    setEditUnrestricted(row.unrestricted);
    setEditModules(row.unrestricted ? [...ALL_MODULE_IDS] : [...row.modules]);
    setEditActions(row.unrestricted ? [...ALL_ACTION_IDS] : [...row.actions]);
  };

  const toggleItem = (list: string[], setList: (next: string[]) => void, id: string) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const applyPreset = (
    preset: 'full' | 'academic' | 'finance' | 'readonly',
    setUnrestricted: (v: boolean) => void,
    setMods: (v: string[]) => void,
    setActs: (v: string[]) => void,
  ) => {
    if (preset === 'full') {
      setUnrestricted(true);
      setMods([...ALL_MODULE_IDS]);
      setActs([...ALL_ACTION_IDS]);
    } else if (preset === 'academic') {
      setUnrestricted(false);
      setMods(['admissions', 'students', 'attendance', 'academics', 'timetable', 'examinations', 'reports', 'tasks']);
      setActs(['view', 'create', 'edit', 'approve']);
    } else if (preset === 'finance') {
      setUnrestricted(false);
      setMods(['students', 'finance', 'accounting', 'payroll', 'reports', 'tasks']);
      setActs(['view', 'create', 'edit', 'approve']);
    } else {
      setUnrestricted(false);
      setMods([...ALL_MODULE_IDS]);
      setActs(['view']);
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
              setMods([...ALL_MODULE_IDS]);
              setActs([...ALL_ACTION_IDS]);
            }
          }}
        />
        <div className="flex items-center gap-1.5 flex-wrap">
          <VFButton size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => applyPreset('full', setUnrestricted, setMods, setActs)}>
            {tr('Full', 'पूर्ण')}
          </VFButton>
          <VFButton size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => applyPreset('academic', setUnrestricted, setMods, setActs)}>
            {tr('Academic', 'अकादमिक')}
          </VFButton>
          <VFButton size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => applyPreset('finance', setUnrestricted, setMods, setActs)}>
            {tr('Finance', 'वित्त')}
          </VFButton>
          <VFButton size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => applyPreset('readonly', setUnrestricted, setMods, setActs)}>
            {tr('Read Only', 'केवल देखें')}
          </VFButton>
        </div>
      </div>

      {!unrestricted && (
        <>
          <div className="rounded-[4px] border border-border bg-slate-50 p-2.5 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
              {tr('Allowed Actions', 'अनुमत कार्य')}
            </p>
            <div className="flex flex-wrap gap-3">
              {ACTION_META.map((a) => (
                <VFCheckbox
                  key={a.id}
                  label={tr(a.en, a.hi)}
                  checked={acts.includes(a.id)}
                  onChange={() => toggleItem(acts, setActs, a.id)}
                />
              ))}
            </div>
          </div>

          <div className="rounded-[4px] border border-border bg-white p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                {tr(`Allowed Modules (${mods.length}/${ALL_MODULE_IDS.length})`, `अनुमत मॉड्यूल (${mods.length}/${ALL_MODULE_IDS.length})`)}
              </p>
              <button
                type="button"
                className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                onClick={() => setMods(mods.length === ALL_MODULE_IDS.length ? [] : [...ALL_MODULE_IDS])}
              >
                {mods.length === ALL_MODULE_IDS.length ? tr('Clear all', 'सभी हटाएँ') : tr('Select all', 'सभी चुनें')}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {MODULE_META.map((m) => (
                <div key={m.id} className="rounded-[4px] border border-border/70 px-2 py-1.5 bg-slate-50/50">
                  <VFCheckbox
                    label={tr(m.en, m.hi)}
                    checked={mods.includes(m.id)}
                    onChange={() => toggleItem(mods, setMods, m.id)}
                  />
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );

  const rows = execQuery.data ?? [];

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      <VFCard
        className="flex-1 min-h-0 flex flex-col overflow-hidden"
        title={
          <div className="flex items-center gap-2 min-w-0">
            <Shield className="h-4 w-4 text-primary shrink-0" />
            <span className="truncate">{tr('School Executive Control', 'स्कूल एग्ज़ीक्यूटिव नियंत्रण')}</span>
            <VFBadge variant="secondary" className="font-mono text-[10px] shrink-0">
              {rows.length}
            </VFBadge>
          </div>
        }
        actions={
          <VFButton
            size="sm"
            className="h-7 px-2.5 text-xs font-bold rounded-[4px]"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setIsCreateOpen(true)}
          >
            {tr('Add Executive', 'एग्ज़ीक्यूटिव जोड़ें')}
          </VFButton>
        }
        bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        <div className="px-3 py-2 border-b border-border bg-cyan-50/60 text-xs text-cyan-950 shrink-0">
          {tr(
            'Both School Admin and Principal can create, enable/disable, and toggle exact modules & actions for School Executives. Unrestricted executives have the same full school access as the Principal.',
            'स्कूल एडमिन और प्रिंसिपल दोनों स्कूल एग्ज़ीक्यूटिव बना सकते हैं, सक्रिय/निष्क्रिय कर सकते हैं, और उनके मॉड्यूल व कार्य नियंत्रित कर सकते हैं।',
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto">
          {execQuery.isPending ? (
            <div className="p-3"><VFLoadingTable rows={4} cols={5} /></div>
          ) : rows.length === 0 ? (
            <div className="p-8">
              <VFEmptyState
                compact
                icon={<Shield className="h-5 w-5" />}
                title={tr('No School Executives yet', 'अभी कोई स्कूल एग्ज़ीक्यूटिव नहीं है')}
                description={tr('Create a School Executive account and assign full or custom module access.', 'नया स्कूल एग्ज़ीक्यूटिव खाता बनाएँ और मॉड्यूल अनुमतियाँ तय करें।')}
                primaryAction={{ label: tr('Add Executive', 'एग्ज़ीक्यूटिव जोड़ें'), onClick: () => setIsCreateOpen(true) }}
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
                {rows.map((row) => (
                  <VFTableRow key={row.membership_id}>
                    <VFTableCell className="font-bold text-slate-950">{row.full_name}</VFTableCell>
                    <VFTableCell className="font-mono text-xs text-muted-foreground">{row.email}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={row.is_active ? 'success' : 'danger'} className="text-[10px]">
                        {row.is_active ? tr('Active', 'सक्रिय') : tr('Disabled', 'बंद')}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell>
                      {row.unrestricted ? (
                        <VFBadge variant="primary" className="text-[10px] gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          {tr('Full School Access', 'पूर्ण स्कूल एक्सेस')}
                        </VFBadge>
                      ) : (
                        <VFBadge variant="outline" className="text-[10px] font-mono">
                          {row.modules.length}/{ALL_MODULE_IDS.length} {tr('modules', 'मॉड्यूल')}
                        </VFBadge>
                      )}
                    </VFTableCell>
                    <VFTableCell className="text-xs text-slate-700 capitalize">
                      {row.unrestricted ? tr('All actions', 'सभी कार्य') : (row.actions.join(', ') || '—')}
                    </VFTableCell>
                    <VFTableCell align="right">
                      <div className="inline-flex items-center gap-1.5">
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          leftIcon={<SlidersHorizontal className="h-3 w-3" />}
                          onClick={() => openConfigure(row)}
                        >
                          {tr('Configure', 'सेट करें')}
                        </VFButton>
                        <VFButton
                          size="sm"
                          variant={row.is_active ? 'danger' : 'success'}
                          className="h-7 px-2 text-xs"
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
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </div>
      </VFCard>

      {/* Create Executive Drawer */}
      <VFDrawer
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title={tr('Add School Executive', 'नया स्कूल एग्ज़ीक्यूटिव')}
        description={tr('Create a new executive login or grant School Executive role to an existing school user.', 'नया एग्ज़ीक्यूटिव खाता बनाएँ या मौजूदा स्टाफ को यह भूमिका दें।')}
        className="max-w-xl"
        bodyClassName="p-3 space-y-3"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton size="sm" variant="outline" onClick={() => setIsCreateOpen(false)}>
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              className="font-bold"
              isLoading={createMutation.isPending}
              disabled={!newName.trim() || !newEmail.trim()}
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
        onClose={() => setEditing(null)}
        title={editing ? tr(`Configure Access — ${editing.full_name}`, `अनुमतियाँ — ${editing.full_name}`) : ''}
        description={editing?.email || ''}
        className="max-w-xl"
        bodyClassName="p-3 space-y-3"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton size="sm" variant="outline" onClick={() => setEditing(null)}>
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              className="font-bold"
              isLoading={updateMutation.isPending}
              onClick={() =>
                editing &&
                updateMutation.mutate({
                  membershipId: editing.membership_id,
                  payload: {
                    unrestricted: editUnrestricted,
                    modules: editUnrestricted ? [] : editModules,
                    actions: editUnrestricted ? [] : editActions,
                  },
                })
              }
            >
              {tr('Save Access', 'अनुमतियाँ सहेजें')}
            </VFButton>
          </div>
        }
      >
        {renderToggleMatrix(editUnrestricted, setEditUnrestricted, editModules, setEditModules, editActions, setEditActions)}
      </VFDrawer>
    </div>
  );
}
