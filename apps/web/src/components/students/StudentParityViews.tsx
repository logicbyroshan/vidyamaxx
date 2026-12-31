import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
} from '@vidyafloww/ui';
import { escapeHtml } from '@vidyafloww/utils';
import {
  Bus,
  CheckCircle2,
  DoorOpen,
  Edit3,
  Hash,
  Home,
  Layers,
  LogIn,
  LogOut,
  Plus,
  Printer,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { BasicStudentRow } from './StudentSubViews';
import { printHtmlViaIframe } from '../profile/types';
import { useTranslation } from '../../hooks/useTranslation';
import { showToast } from '../../layouts/ToastContainer';
import {
  confirmAction,
  showCompletionModal,
  showErrorModal,
} from '../../lib/actionModal';
import { useGlobalStore } from '../../stores/globalStore';

const TYPE_MASTER_URL = '/api/v1/students/masters/types/';
const REF_VALUES_URL = '/api/v1/students/masters/references/';
const BULK_UPDATE_URL = '/api/v1/students/bulk-update/';
const ROLL_GEN_URL = '/api/v1/students/roll-numbers/generate/';
const GATE_PASS_URL = '/api/v1/students/gate-passes/';
const HOUSE_REPORT_URL = '/api/v1/students/reports/houses/';

interface StudentTypeMasterRow {
  id: string;
  code: string;
  name: string;
  description: string;
  sort_order: number;
  is_active: boolean;
}

type RefCategory =
  | 'religion'
  | 'subcategory'
  | 'guardian_qualification'
  | 'guardian_occupation';

interface StudentReferenceValueRow {
  id: string;
  category: RefCategory;
  code: string;
  label: string;
  description: string;
  sort_order: number;
  is_active: boolean;
}

interface GatePassRow {
  id: string;
  pass_number: string;
  student: string;
  student_name: string;
  admission_number: string;
  class_section_label: string;
  house_name: string;
  pass_type: string;
  reason: string;
  pickup_person_name: string;
  pickup_relation: string;
  pickup_phone: string;
  issued_by_name: string;
  issue_date: string;
  expected_exit_at: string | null;
  expected_return_at: string | null;
  actual_exit_at: string | null;
  actual_return_at: string | null;
  status: 'issued' | 'exited' | 'returned' | 'cancelled' | string;
  remarks: string;
}

function getErrMsg(err: unknown, fallback: string): string {
  const e = err as { response?: { data?: { message?: string; detail?: string } }; message?: string };
  return e?.response?.data?.message || e?.response?.data?.detail || e?.message || fallback;
}

// ============================================================================
// 1. Students / Master: Student Types & Reference-Value Masters
// ============================================================================

export function StudentMastersView({
  onOpenDossierConfig,
}: {
  onOpenDossierConfig?: () => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();

  const [masterTab, setMasterTab] = React.useState<'types' | RefCategory | 'houses'>('types');
  const [search, setSearch] = React.useState('');
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [editingType, setEditingType] = React.useState<StudentTypeMasterRow | null>(null);
  const [editingRef, setEditingRef] = React.useState<StudentReferenceValueRow | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [form, setForm] = React.useState({
    code: '',
    label: '',
    description: '',
    sort_order: '0',
    is_active: true,
  });

  const typesQuery = useQuery({
    queryKey: ['student-type-masters'],
    queryFn: async () => {
      const res = await apiClient.get(TYPE_MASTER_URL);
      return extractApiList<StudentTypeMasterRow>(res.data);
    },
  });

  const refsQuery = useQuery({
    queryKey: ['student-reference-values', masterTab],
    enabled: masterTab !== 'types' && masterTab !== 'houses',
    queryFn: async () => {
      const res = await apiClient.get(`${REF_VALUES_URL}?category=${masterTab}`);
      return extractApiList<StudentReferenceValueRow>(res.data);
    },
  });

  const housesQuery = useQuery({
    queryKey: ['student-house-summary'],
    enabled: masterTab === 'houses',
    queryFn: async () => {
      const res = await apiClient.get(HOUSE_REPORT_URL);
      return extractApiList<{ house_name: string; code: string; total_students: number; active_students: number }>(res.data);
    },
  });

  const openCreateDrawer = () => {
    setEditingType(null);
    setEditingRef(null);
    setForm({ code: '', label: '', description: '', sort_order: '0', is_active: true });
    setDrawerOpen(true);
  };

  const openEditType = (row: StudentTypeMasterRow) => {
    setEditingType(row);
    setEditingRef(null);
    setForm({
      code: row.code,
      label: row.name,
      description: row.description || '',
      sort_order: String(row.sort_order ?? 0),
      is_active: row.is_active,
    });
    setDrawerOpen(true);
  };

  const openEditRef = (row: StudentReferenceValueRow) => {
    setEditingRef(row);
    setEditingType(null);
    setForm({
      code: row.code,
      label: row.label,
      description: row.description || '',
      sort_order: String(row.sort_order ?? 0),
      is_active: row.is_active,
    });
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.label.trim()) return;
    setSaving(true);
    try {
      const sortOrder = Math.max(0, Number(form.sort_order) || 0);
      if (masterTab === 'types') {
        const payload = {
          code: form.code.trim(),
          name: form.label.trim(),
          description: form.description.trim(),
          sort_order: sortOrder,
          is_active: form.is_active,
        };
        if (editingType) {
          await apiClient.patch(`${TYPE_MASTER_URL}${editingType.id}/`, payload);
        } else {
          await apiClient.post(TYPE_MASTER_URL, payload);
        }
        await queryClient.invalidateQueries({ queryKey: ['student-type-masters'] });
      } else if (masterTab !== 'houses') {
        const payload = {
          category: masterTab,
          code: form.code.trim(),
          label: form.label.trim(),
          description: form.description.trim(),
          sort_order: sortOrder,
          is_active: form.is_active,
        };
        if (editingRef) {
          await apiClient.patch(`${REF_VALUES_URL}${editingRef.id}/`, payload);
        } else {
          await apiClient.post(REF_VALUES_URL, payload);
        }
        await queryClient.invalidateQueries({ queryKey: ['student-reference-values', masterTab] });
      }
      setDrawerOpen(false);
      showCompletionModal({
        title: t('Master Saved', 'मास्टर सहेजा गया'),
        description: t('The master record has been saved.', 'मास्टर रिकॉर्ड सहेज लिया गया है।'),
      });
    } catch (err) {
      showErrorModal({
        title: t('Save Failed', 'सहेजना विफल'),
        description: getErrMsg(err, 'Could not save master entry.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (row: StudentTypeMasterRow | StudentReferenceValueRow) => {
    try {
      if (masterTab === 'types') {
        await apiClient.patch(`${TYPE_MASTER_URL}${row.id}/`, { is_active: !row.is_active });
        await queryClient.invalidateQueries({ queryKey: ['student-type-masters'] });
      } else {
        await apiClient.patch(`${REF_VALUES_URL}${row.id}/`, { is_active: !row.is_active });
        await queryClient.invalidateQueries({ queryKey: ['student-reference-values', masterTab] });
      }
    } catch (err) {
      showErrorModal({
        title: t('Update Failed', 'अपडेट विफल'),
        description: getErrMsg(err, 'Could not update status.'),
      });
    }
  };

  const handleDelete = async (row: StudentTypeMasterRow | StudentReferenceValueRow, title: string) => {
    const ok = await confirmAction({
      title: t('Delete Master Entry?', 'मास्टर प्रविष्टि हटाएँ?'),
      description: t(`Remove "${title}" from this master list?`, `क्या आप "${title}" को हटाना चाहते हैं?`),
      confirmLabel: t('Delete', 'हटाएँ'),
      cancelLabel: t('Cancel', 'रद्द करें'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      if (masterTab === 'types') {
        await apiClient.delete(`${TYPE_MASTER_URL}${row.id}/`);
        await queryClient.invalidateQueries({ queryKey: ['student-type-masters'] });
      } else {
        await apiClient.delete(`${REF_VALUES_URL}${row.id}/`);
        await queryClient.invalidateQueries({ queryKey: ['student-reference-values', masterTab] });
      }
    } catch (err) {
      showErrorModal({
        title: t('Delete Blocked', 'हटाना अवरुद्ध'),
        description: getErrMsg(err, 'Cannot delete this entry.'),
      });
    }
  };

  const filteredTypes = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return (typesQuery.data || []).filter(
      (r) => !q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)
    );
  }, [typesQuery.data, search]);

  const filteredRefs = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return (refsQuery.data || []).filter(
      (r) => !q || r.label.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)
    );
  }, [refsQuery.data, search]);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="flex items-center justify-between gap-2 flex-wrap shrink-0">
        <VFTabs
          variant="pills"
          activeTabId={masterTab}
          onTabChange={(v) => {
            setMasterTab(v as typeof masterTab);
            setSearch('');
          }}
          items={[
            { id: 'types', label: t('Student Types', 'छात्र प्रकार') },
            { id: 'religion', label: t('Religion', 'धर्म') },
            { id: 'subcategory', label: t('Subcategory', 'उप-श्रेणी') },
            { id: 'guardian_qualification', label: t('Guardian Qualifications', 'अभिभावक योग्यता') },
            { id: 'guardian_occupation', label: t('Guardian Occupations', 'अभिभावक व्यवसाय') },
            { id: 'houses', label: t('Houses, Transport & Dossier', 'हाउस, परिवहन एवं डोज़ियर') },
          ]}
        />
        {masterTab !== 'houses' && (
          <div className="flex items-center gap-2">
            <VFSearchBar
              value={search}
              onChange={(v) => setSearch(v)}
              onSearch={(v) => setSearch(v)}
              placeholder={t('Search master...', 'खोजें...')}
              className="w-52"
            />
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={openCreateDrawer}
            >
              {t('Add Entry', 'नई प्रविष्टि')}
            </VFButton>
          </div>
        )}
      </div>

      {masterTab === 'houses' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 flex-1 min-h-0 overflow-y-auto">
          <VFCard title={t('Configured Houses', 'कॉन्फ़िगर किए गए हाउस')} className="rounded-[4px]">
            <div className="space-y-2">
              {(housesQuery.data || []).length === 0 ? (
                <p className="text-xs text-slate-500">
                  {t('Houses are synced from Campus Setup & Student Roster.', 'हाउस कैंपस सेटअप और छात्र रोस्टर से सिंक होते हैं।')}
                </p>
              ) : (
                (housesQuery.data || []).map((h) => (
                  <div
                    key={h.house_name}
                    className="flex items-center justify-between px-3 py-2 border border-border rounded-[4px] bg-slate-50/60"
                  >
                    <div className="flex items-center gap-2">
                      <Home className="h-4 w-4 text-slate-500" />
                      <span className="text-sm font-semibold text-slate-900">{h.house_name}</span>
                      {h.code && <VFBadge variant="outline">{h.code}</VFBadge>}
                    </div>
                    <span className="text-xs font-mono text-slate-600">
                      {h.active_students} / {h.total_students} {t('active', 'सक्रिय')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </VFCard>

          <VFCard title={t('Transport Routes & Dossier Setup', 'परिवहन मार्ग एवं डोज़ियर सेटअप')} className="rounded-[4px]">
            <div className="space-y-3 text-xs text-slate-700">
              <div className="p-3 border border-border rounded-[4px] bg-slate-50/60 flex items-start gap-2.5">
                <Bus className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900">{t('Transport Routes & Bus Stops', 'परिवहन मार्ग एवं बस स्टॉप')}</p>
                  <p className="text-slate-600 mt-0.5">
                    {t(
                      'Transport opt-in, route labels, and bus stops can be updated individually or in bulk via the Bulk Update tab.',
                      'परिवहन विकल्प, रूट और बस स्टॉप को बल्क अपडेट टैब से अपडेट किया जा सकता है।'
                    )}
                  </p>
                </div>
              </div>
              <div className="p-3 border border-border rounded-[4px] bg-slate-50/60 flex items-center justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <Settings className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-900">{t('Dossier Field Configuration', 'डोज़ियर फ़ील्ड कॉन्फ़िगरेशन')}</p>
                    <p className="text-slate-600 mt-0.5">
                      {t('Customize visible & custom fields on student profiles.', 'छात्र प्रोफ़ाइल पर दृश्यमान और कस्टम फ़ील्ड प्रबंधित करें।')}
                    </p>
                  </div>
                </div>
                {onOpenDossierConfig && (
                  <VFButton size="sm" variant="outline" className="h-8 rounded-[4px] shrink-0" onClick={onOpenDossierConfig}>
                    {t('Configure', 'कॉन्फ़िगर करें')}
                  </VFButton>
                )}
              </div>
            </div>
          </VFCard>
        </div>
      ) : (
        <VFCard className="flex-1 min-h-0 flex flex-col rounded-[4px]" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
          {(masterTab === 'types' ? typesQuery.isLoading : refsQuery.isLoading) ? (
            <VFLoadingTable rows={5} />
          ) : (masterTab === 'types' ? filteredTypes.length === 0 : filteredRefs.length === 0) ? (
            <VFEmptyState
              icon={<SlidersHorizontal className="h-8 w-8 text-slate-400" />}
              title={t('No master entries yet', 'अभी कोई मास्टर प्रविष्टि नहीं')}
              description={t('Add your first school-scoped value to use across Admissions and Bulk Update.', 'प्रवेश और बल्क अपडेट में उपयोग करने के लिए पहली प्रविष्टि जोड़ें।')}
            />
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky width="120px">{t('Code', 'कोड')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Name / Label', 'नाम / लेबल')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Description', 'विवरण')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center" width="90px">{t('Order', 'क्रम')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center" width="110px">{t('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right" width="160px">{t('Actions', 'कार्रवाई')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {masterTab === 'types'
                  ? filteredTypes.map((row) => (
                      <VFTableRow key={row.id}>
                        <VFTableCell className="font-mono text-xs">{row.code}</VFTableCell>
                        <VFTableCell className="font-semibold text-slate-900">{row.name}</VFTableCell>
                        <VFTableCell className="text-xs text-slate-600">{row.description || '—'}</VFTableCell>
                        <VFTableCell align="center" className="font-mono text-xs">{row.sort_order}</VFTableCell>
                        <VFTableCell align="center">
                          <button type="button" onClick={() => void handleToggleActive(row)}>
                            <VFBadge variant={row.is_active ? 'success' : 'outline'}>
                              {row.is_active ? t('Active', 'सक्रिय') : t('Inactive', 'निष्क्रिय')}
                            </VFBadge>
                          </button>
                        </VFTableCell>
                        <VFTableCell align="right">
                          <div className="flex items-center justify-end gap-1">
                            <VFButton size="icon" variant="outline" className="h-7 w-7 rounded-[4px]" onClick={() => openEditType(row)}>
                              <Edit3 className="h-3.5 w-3.5" />
                            </VFButton>
                            <VFButton size="icon" variant="outline" className="h-7 w-7 rounded-[4px] text-rose-600" onClick={() => void handleDelete(row, row.name)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </VFButton>
                          </div>
                        </VFTableCell>
                      </VFTableRow>
                    ))
                  : filteredRefs.map((row) => (
                      <VFTableRow key={row.id}>
                        <VFTableCell className="font-mono text-xs">{row.code}</VFTableCell>
                        <VFTableCell className="font-semibold text-slate-900">{row.label}</VFTableCell>
                        <VFTableCell className="text-xs text-slate-600">{row.description || '—'}</VFTableCell>
                        <VFTableCell align="center" className="font-mono text-xs">{row.sort_order}</VFTableCell>
                        <VFTableCell align="center">
                          <button type="button" onClick={() => void handleToggleActive(row)}>
                            <VFBadge variant={row.is_active ? 'success' : 'outline'}>
                              {row.is_active ? t('Active', 'सक्रिय') : t('Inactive', 'निष्क्रिय')}
                            </VFBadge>
                          </button>
                        </VFTableCell>
                        <VFTableCell align="right">
                          <div className="flex items-center justify-end gap-1">
                            <VFButton size="icon" variant="outline" className="h-7 w-7 rounded-[4px]" onClick={() => openEditRef(row)}>
                              <Edit3 className="h-3.5 w-3.5" />
                            </VFButton>
                            <VFButton size="icon" variant="outline" className="h-7 w-7 rounded-[4px] text-rose-600" onClick={() => void handleDelete(row, row.label)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </VFButton>
                          </div>
                        </VFTableCell>
                      </VFTableRow>
                    ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}

      <VFDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingType || editingRef ? t('Edit Master Entry', 'मास्टर प्रविष्टि संपादित करें') : t('Add Master Entry', 'नई मास्टर प्रविष्टि जोड़ें')}
      >
        <form onSubmit={handleSave} className="space-y-3 p-1">
          <VFInput
            label={t('Name / Label', 'नाम / लेबल')}
            required
            className="h-8 rounded-[4px]"
            value={form.label}
            onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
            placeholder={t('e.g. Day Scholar', 'जैसे: डे स्कॉलर')}
          />
          <VFInput
            label={t('Code (optional)', 'कोड (वैकल्पिक)')}
            className="h-8 rounded-[4px] font-mono"
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
            placeholder={t('Auto-generated if blank', 'खाली छोड़ने पर स्वतः बनेगा')}
          />
          <VFInput
            label={t('Description', 'विवरण')}
            className="h-8 rounded-[4px]"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
          <VFInput
            label={t('Sort Order', 'क्रम संख्या')}
            type="number"
            min={0}
            className="h-8 rounded-[4px]"
            value={form.sort_order}
            onChange={(e) => setForm((f) => ({ ...f, sort_order: e.target.value }))}
          />
          <div className="pt-1">
            <VFCheckbox
              checked={form.is_active}
              onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              label={t('Active', 'सक्रिय')}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <VFButton type="button" variant="outline" size="sm" className="h-8 rounded-[4px]" onClick={() => setDrawerOpen(false)}>
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton type="submit" size="sm" className="h-8 rounded-[4px]" isLoading={saving}>
              {t('Save', 'सहेजें')}
            </VFButton>
          </div>
        </form>
      </VFDrawer>
    </div>
  );
}

// ============================================================================
// 2. Students / Activity: Bulk Student Update (beyond section assignment)
// ============================================================================

interface BulkPreviewRow {
  student_id: string;
  admission_number?: string;
  full_name?: string;
  valid: boolean;
  errors?: string[];
  changes?: Record<string, { before: unknown; after: unknown }>;
}

export function StudentBulkUpdateView({
  students: _students,
  onUpdated,
}: {
  students: BasicStudentRow[];
  onUpdated?: () => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);

  type BulkStudentMini = {
    id: string;
    admission_number: string;
    full_name: string;
    class_section_label: string;
    house_name: string;
    status: string;
  };
  type ClassWithSections = {
    id: string;
    name: string;
    sections?: Array<{ id: string; name: string }>;
  };

  const [scopeMode, setScopeMode] = React.useState<'class' | 'search'>('class');
  const [classIdFilter, setClassIdFilter] = React.useState('');
  const [sectionIdFilter, setSectionIdFilter] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [pickedStudents, setPickedStudents] = React.useState<BulkStudentMini[]>([]);
  const [reviewScopeOpen, setReviewScopeOpen] = React.useState(false);

  const [houseName, setHouseName] = React.useState('');
  const [transportFlag, setTransportFlag] = React.useState<'' | 'true' | 'false'>('');
  const [statusVal, setStatusVal] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [step, setStep] = React.useState<'configure' | 'review'>('configure');
  const [loading, setLoading] = React.useState(false);
  const [previewResult, setPreviewResult] = React.useState<{
    total_rows?: number;
    changed_count?: number;
    updated_count?: number;
    error_count: number;
    rows: BulkPreviewRow[];
  } | null>(null);

  const classesQuery = useQuery({
    queryKey: ['bulk-update-classes'],
    queryFn: async () => {
      const res = await apiClient.get(API_ENDPOINTS.ACADEMICS.CLASSES);
      return extractApiList<ClassWithSections>(res);
    },
  });

  const housesQuery = useQuery({
    queryKey: ['bulk-update-houses'],
    queryFn: async () => {
      const res = await apiClient.get(HOUSE_REPORT_URL);
      return extractApiList<{ house_name: string }>(res.data);
    },
  });

  const classScopeQuery = useQuery({
    queryKey: ['bulk-update-class-scope', classIdFilter, sectionIdFilter],
    enabled: scopeMode === 'class' && Boolean(classIdFilter),
    queryFn: async () => {
      const out: BulkStudentMini[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const params: Record<string, string | number> = {
          page,
          page_size: 100,
          grade_class: classIdFilter,
        };
        if (sectionIdFilter) params.section = sectionIdFilter;
        const res = await apiClient.get(API_ENDPOINTS.STUDENTS.LIST, { params });
        const rows = extractApiList<BulkStudentMini>(res);
        out.push(...rows);
        const payload = res.data as { count?: number; total_pages?: number };
        totalPages =
          typeof payload?.total_pages === 'number'
            ? payload.total_pages
            : Math.max(1, Math.ceil((payload?.count ?? out.length) / 100));
        page += 1;
      } while (page <= totalPages && page <= 30);
      return out;
    },
  });

  const searchQuery = useQuery({
    queryKey: ['bulk-update-search', search],
    enabled: scopeMode === 'search' && search.trim().length >= 2,
    queryFn: async () => {
      const res = await apiClient.get(API_ENDPOINTS.STUDENTS.LIST, {
        params: { search: search.trim(), page_size: 15 },
      });
      return extractApiList<BulkStudentMini>(res);
    },
  });

  const classes = classesQuery.data ?? [];
  const selectedClass = classes.find((c) => c.id === classIdFilter);
  const classSections = selectedClass?.sections ?? [];
  const classMatchedStudents = classScopeQuery.data ?? [];
  const targetStudents = scopeMode === 'class' ? classMatchedStudents : pickedStudents;
  const targetIds = targetStudents.map((s) => s.id);

  const buildUpdatesPayload = () => {
    const updates: Record<string, unknown> = {};
    if (houseName.trim()) updates.house_name = houseName.trim();
    if (transportFlag === 'true') updates.transport_opted = true;
    if (transportFlag === 'false') updates.transport_opted = false;
    if (statusVal) updates.status = statusVal;
    return updates;
  };

  const runBulk = async (dryRun: boolean) => {
    const updates = buildUpdatesPayload();
    if (targetIds.length === 0 || Object.keys(updates).length === 0) {
      showErrorModal({
        title: t('Selection Required', 'चयन आवश्यक'),
        description: t(
          'Select target students (by class or search) and at least one field to update.',
          'लक्ष्य छात्र (कक्षा या खोज द्वारा) और कम से कम एक फ़ील्ड चुनें।'
        ),
      });
      return;
    }
    if (!dryRun) {
      const ok = await confirmAction({
        title: t('Apply Bulk Update?', 'बल्क अपडेट लागू करें?'),
        description: t(
          `Update ${Object.keys(updates).length} field(s) across ${targetIds.length} student(s).`,
          `${targetIds.length} छात्रों में ${Object.keys(updates).length} फ़ील्ड अपडेट किए जाएँगे।`
        ),
        confirmLabel: t('Apply Update', 'अपडेट लागू करें'),
        cancelLabel: t('Cancel', 'रद्द करें'),
        variant: 'warning',
      });
      if (!ok) return;
    }
    setLoading(true);
    try {
      const res = await apiClient.post(BULK_UPDATE_URL, {
        student_ids: targetIds,
        updates,
        dry_run: dryRun,
        reason: reason.trim(),
      });
      const data = res.data?.data || res.data;
      setPreviewResult(data);
      if (dryRun) {
        setStep('review');
      } else {
        showCompletionModal({
          title: t('Bulk Update Applied', 'बल्क अपडेट पूर्ण'),
          description: t(
            `Updated ${data.updated_count ?? data.changed_count ?? 0} student(s).`,
            `${data.updated_count ?? data.changed_count ?? 0} छात्र अपडेट किए गए।`
          ),
        });
        setPickedStudents([]);
        setPreviewResult(null);
        setStep('configure');
        void classScopeQuery.refetch();
        onUpdated?.();
      }
    } catch (err) {
      showErrorModal({
        title: t('Bulk Update Failed', 'बल्क अपडेट विफल'),
        description: getErrMsg(err, 'Could not process bulk update.'),
      });
    } finally {
      setLoading(false);
    }
  };

  const validPreviewCount = (previewResult?.rows || []).filter((r) => r.valid).length;
  const hasAnyUpdateField = Object.keys(buildUpdatesPayload()).length > 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border border-border rounded-[4px] bg-slate-50/80 shrink-0">
        <div className="flex items-center gap-2 text-xs font-medium">
          <VFBadge variant={step === 'configure' ? 'info' : 'success'}>
            {t('1. Scope & Fields', '1. दायरा एवं फ़ील्ड')}
          </VFBadge>
          <span className="text-slate-400">→</span>
          <VFBadge variant={step === 'review' ? 'info' : 'outline'}>
            {t('2. Review & Apply', '2. समीक्षा एवं लागू')}
          </VFBadge>
        </div>
        <span className="text-xs text-slate-700 font-semibold">
          {targetIds.length} {t('student(s) targeted', 'छात्र लक्षित')}
        </span>
      </div>

      {step === 'configure' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start max-w-5xl overflow-y-auto pb-4">
          {/* Left: Choose Target Scope (No permanent roster table!) */}
          <VFCard title={t('1. Select Target Students', '1. लक्ष्य छात्र चुनें')} bodyClassName="p-3.5 space-y-3">
            <VFTabs
              variant="pills"
              activeTabId={scopeMode}
              onTabChange={(id) => setScopeMode(id as 'class' | 'search')}
              items={[
                { id: 'class', label: t('By Class / Section', 'कक्षा / सेक्शन से') },
                { id: 'search', label: t('Search Specific', 'नाम से खोजें') },
              ]}
            />

            {scopeMode === 'class' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <VFSelect
                    label={t('Class', 'कक्षा')}
                    size="sm"
                    value={classIdFilter}
                    onChange={(e) => {
                      setClassIdFilter(String(e.target.value));
                      setSectionIdFilter('');
                    }}
                    options={[
                      { value: '', label: t('Select class...', 'कक्षा चुनें...') },
                      ...classes.map((c) => ({ value: c.id, label: c.name })),
                    ]}
                  />
                  <VFSelect
                    label={t('Section (Optional)', 'सेक्शन (वैकल्पिक)')}
                    size="sm"
                    disabled={!classIdFilter || classSections.length === 0}
                    value={sectionIdFilter}
                    onChange={(e) => setSectionIdFilter(String(e.target.value))}
                    options={[
                      { value: '', label: t('All Sections', 'सभी सेक्शन') },
                      ...classSections.map((sec) => ({ value: sec.id, label: sec.name })),
                    ]}
                  />
                </div>

                {classIdFilter ? (
                  <div className="rounded-[4px] border border-border bg-slate-50 px-3 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <Users className="h-4 w-4 text-primary" />
                      <span className="font-bold text-slate-900">
                        {classScopeQuery.isLoading
                          ? t('Loading matched students...', 'छात्र लोड हो रहे हैं...')
                          : t(
                              `${classMatchedStudents.length} student(s) matched`,
                              `${classMatchedStudents.length} छात्र मिले`
                            )}
                      </span>
                    </div>
                    <VFButton
                      size="sm"
                      variant="outline"
                      disabled={classMatchedStudents.length === 0}
                      onClick={() => setReviewScopeOpen(true)}
                    >
                      {t('View List', 'सूची देखें')}
                    </VFButton>
                  </div>
                ) : (
                  <div className="rounded-[4px] border border-dashed border-slate-300 bg-slate-50/70 p-3 text-xs text-slate-600">
                    {t(
                      'Select a class (and optional section) to apply the update to all students in that group.',
                      'किसी समूह के सभी छात्रों को अपडेट करने के लिए कक्षा चुनें।'
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <VFSearchBar
                  value={search}
                  onChange={setSearch}
                  onSearch={setSearch}
                  placeholder={t('Type at least 2 chars to search...', 'खोजने के लिए कम से कम 2 अक्षर लिखें...')}
                  className="w-full"
                />
                {search.trim().length >= 2 && (
                  <div className="border border-border rounded-[4px] bg-white max-h-48 overflow-y-auto divide-y divide-border">
                    {searchQuery.isLoading ? (
                      <div className="p-2.5 text-xs text-slate-500">{t('Searching...', 'खोज रहे हैं...')}</div>
                    ) : (searchQuery.data ?? []).length === 0 ? (
                      <div className="p-2.5 text-xs text-slate-500">{t('No students found.', 'कोई छात्र नहीं मिला।')}</div>
                    ) : (
                      (searchQuery.data ?? []).map((s) => {
                        const already = pickedStudents.some((p) => p.id === s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() =>
                              setPickedStudents((prev) =>
                                already ? prev.filter((p) => p.id !== s.id) : [...prev, s]
                              )
                            }
                            className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-blue-50/70 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">{s.full_name}</div>
                              <div className="text-[11px] font-mono text-slate-600">
                                {s.admission_number} · {s.class_section_label || '—'}
                              </div>
                            </div>
                            <VFBadge variant={already ? 'success' : 'outline'}>
                              {already ? t('Added', 'जोड़ा गया') : t('Add', 'जोड़ें')}
                            </VFBadge>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                {pickedStudents.length > 0 ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-600 font-semibold">
                      <span>{pickedStudents.length} {t('selected', 'चयनित')}</span>
                      <button
                        type="button"
                        onClick={() => setPickedStudents([])}
                        className="text-rose-600 hover:underline cursor-pointer"
                      >
                        {t('Clear all', 'सभी हटाएँ')}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                      {pickedStudents.map((p) => (
                        <span
                          key={p.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-blue-50 border border-blue-200 text-xs text-blue-900 font-medium"
                        >
                          {p.full_name}
                          <button
                            type="button"
                            onClick={() => setPickedStudents((prev) => prev.filter((x) => x.id !== p.id))}
                            className="hover:text-rose-600 cursor-pointer"
                            aria-label={`Remove ${p.full_name}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[4px] border border-dashed border-slate-300 bg-slate-50/70 p-3 text-xs text-slate-600 flex items-center gap-2">
                    <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{t('Search and pick individual students to update.', 'अलग-अलग छात्र चुनने के लिए खोजें।')}</span>
                  </div>
                )}
              </div>
            )}
          </VFCard>

          {/* Right: Fields to Update */}
          <VFCard title={t('2. Fields to Update', '2. अपडेट किए जाने वाले फ़ील्ड')} bodyClassName="p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <VFSelect
                label={t('House', 'हाउस')}
                size="sm"
                value={houseName}
                onChange={(e) => setHouseName(String(e.target.value))}
                options={[
                  { value: '', label: t('No change', 'कोई बदलाव नहीं') },
                  ...(housesQuery.data || []).map((h) => ({ value: h.house_name, label: h.house_name })),
                ]}
              />
              <VFSelect
                label={t('Transport', 'परिवहन')}
                size="sm"
                value={transportFlag}
                onChange={(e) => setTransportFlag(String(e.target.value) as '' | 'true' | 'false')}
                options={[
                  { value: '', label: t('No change', 'कोई बदलाव नहीं') },
                  { value: 'true', label: t('Opted In', 'हाँ') },
                  { value: 'false', label: t('Opted Out', 'नहीं') },
                ]}
              />
            </div>
            <VFSelect
              label={t('Status', 'स्थिति')}
              size="sm"
              value={statusVal}
              onChange={(e) => setStatusVal(String(e.target.value))}
              options={[
                { value: '', label: t('No change', 'कोई बदलाव नहीं') },
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
              ]}
            />
            <VFInput
              label={t('Audit Reason (optional)', 'कारण (वैकल्पिक)')}
              className="h-8 rounded-[4px]"
              placeholder={t('e.g. Annual house reshuffle', 'जैसे: वार्षिक हाउस बदलाव')}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <div className="pt-1 flex items-center justify-end gap-2">
              <VFButton
                className="w-full"
                isLoading={loading}
                disabled={targetIds.length === 0 || !hasAnyUpdateField}
                onClick={() => void runBulk(true)}
              >
                {t(`Preview Changes (${targetIds.length})`, `बदलाव पूर्वावलोकन (${targetIds.length})`)}
              </VFButton>
            </div>
          </VFCard>

          {/* Optional Drawer to inspect matched class students */}
          <VFDrawer
            isOpen={reviewScopeOpen}
            onClose={() => setReviewScopeOpen(false)}
            title={t(`Matched Students — ${selectedClass?.name || ''}`, `चयनित छात्र — ${selectedClass?.name || ''}`)}
            className="max-w-xl"
            footerActions={
              <VFButton size="sm" onClick={() => setReviewScopeOpen(false)}>
                {t('Close', 'बंद करें')}
              </VFButton>
            }
          >
            <div className="divide-y divide-border border border-border rounded-[4px]">
              {classMatchedStudents.map((s) => (
                <div key={s.id} className="px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">{s.full_name}</div>
                    <div className="text-[11px] font-mono text-slate-600">
                      {s.admission_number} · {s.class_section_label || '—'} · {s.house_name || 'No House'}
                    </div>
                  </div>
                  <VFBadge variant={String(s.status).toLowerCase() === 'active' ? 'success' : 'outline'}>
                    {s.status}
                  </VFBadge>
                </div>
              ))}
            </div>
          </VFDrawer>
        </div>
      ) : (
        <VFCard className="flex-1 min-h-0 flex flex-col rounded-[4px]" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
          <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
            <div className="text-xs text-slate-700 font-medium">
              {t('Review proposed updates:', 'प्रस्तावित बदलाव की समीक्षा करें:')}{' '}
              <span className="font-semibold text-emerald-700">{previewResult?.changed_count ?? validPreviewCount} {t('ready', 'तैयार')}</span>
              {(previewResult?.error_count ?? 0) > 0 && (
                <span className="ml-2 font-semibold text-rose-600">· {previewResult?.error_count} {t('errors', 'त्रुटियाँ')}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => setStep('configure')}>
                {t('Back to Edit', 'वापस संपादित करें')}
              </VFButton>
              <VFButton
                size="sm"
                className="h-8 rounded-[4px]"
                isLoading={loading}
                disabled={validPreviewCount === 0}
                onClick={() => void runBulk(false)}
              >
                {t('Confirm & Apply', 'पुष्टि करें और लागू करें')}
              </VFButton>
            </div>
          </div>
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell sticky>{t('Adm No.', 'प्रवेश क्र.')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{t('Student Name', 'छात्र नाम')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{t('Current → Proposed Values', 'वर्तमान → प्रस्तावित मान')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{t('Validation', 'सत्यापन')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {(previewResult?.rows || []).map((r) => (
                <VFTableRow key={r.student_id}>
                  <VFTableCell className="font-mono text-xs">{r.admission_number || '—'}</VFTableCell>
                  <VFTableCell className="font-semibold text-slate-900">{r.full_name || r.student_id}</VFTableCell>
                  <VFTableCell className="text-xs">
                    {Object.entries(r.changes || {}).length === 0 ? (
                      <span className="text-slate-400">{t('No change', 'कोई बदलाव नहीं')}</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(r.changes || {}).map(([k, v]) => (
                          <span key={k} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px]">
                            <span className="text-slate-600">{k}:</span>
                            <span className="text-slate-500">{String(v.before ?? '—')}</span>
                            <span className="text-slate-400">→</span>
                            <span className="font-semibold text-blue-700">{String(v.after ?? '—')}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </VFTableCell>
                  <VFTableCell align="center">
                    {r.valid ? (
                      <VFBadge variant="success">{t('Valid', 'मान्य')}</VFBadge>
                    ) : (
                      <span className="text-xs text-rose-600 font-medium">{(r.errors || []).join(', ')}</span>
                    )}
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        </VFCard>
      )}
    </div>
  );
}

// ============================================================================
// 3. Students / Activity: Generate Roll Numbers (Auto + Manual + Duplicate Check)
// ============================================================================

interface RollPreviewItem {
  student_id: string;
  admission_number: string;
  full_name: string;
  class_section_label: string;
  section_group?: string;
  previous_roll_number: string;
  new_roll_number: string;
  has_duplicate?: boolean;
}

export function StudentRollNumberView({ onUpdated }: { onUpdated?: () => void }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);

  const [sessionId, setSessionId] = React.useState('');
  const [classId, setClassId] = React.useState('');
  const [sectionId, setSectionId] = React.useState('');
  const [sortBy, setSortBy] = React.useState<'name' | 'admission_number' | 'existing' | 'manual'>('name');
  const [prefix, setPrefix] = React.useState('');
  const [startNum, setStartNum] = React.useState('1');
  const [padding, setPadding] = React.useState('2');
  const [perSection, setPerSection] = React.useState(true);
  const [step, setStep] = React.useState<'configure' | 'review'>('configure');
  const [loading, setLoading] = React.useState(false);
  const [previewRows, setPreviewRows] = React.useState<RollPreviewItem[]>([]);
  const [manualEdits, setManualEdits] = React.useState<Record<string, string>>({});
  const [inlineEditActive, setInlineEditActive] = React.useState(false);

  const sessionsQuery = useQuery({
    queryKey: ['roll-gen-sessions'],
    queryFn: async () => {
      const res = await apiClient.get(API_ENDPOINTS.ACADEMICS.SESSIONS);
      return extractApiList<{ id: string; name: string; is_current?: boolean }>(res.data);
    },
  });

  const classesQuery = useQuery({
    queryKey: ['roll-gen-classes'],
    queryFn: async () => {
      const res = await apiClient.get(API_ENDPOINTS.ACADEMICS.CLASSES);
      return extractApiList<{ id: string; name: string; sections?: { id: string; name: string }[] }>(res.data);
    },
  });

  const selectedClass = React.useMemo(
    () => (classesQuery.data || []).find((c) => c.id === classId),
    [classesQuery.data, classId]
  );

  // Live duplicate detection per section group
  const effectiveRows = React.useMemo(() => {
    const counts = new Map<string, number>();
    const withValues = previewRows.map((row) => {
      const proposed =
        inlineEditActive || sortBy === 'manual'
          ? (manualEdits[row.student_id] ?? row.new_roll_number ?? '').trim()
          : (row.new_roll_number ?? '').trim();
      const group = perSection && !sectionId ? (row.section_group || row.class_section_label || 'ALL') : 'ALL';
      if (proposed) {
        const key = `${group}::${proposed.toLowerCase()}`;
        counts.set(key, (counts.get(key) || 0) + 1);
      }
      return { ...row, proposed, group };
    });
    return withValues.map((r) => {
      const key = `${r.group}::${r.proposed.toLowerCase()}`;
      const isDuplicate = Boolean(r.proposed) && (counts.get(key) || 0) > 1;
      return { ...r, isDuplicate };
    });
  }, [previewRows, manualEdits, inlineEditActive, sortBy, perSection, sectionId]);

  const duplicateCount = React.useMemo(
    () => effectiveRows.filter((r) => r.isDuplicate).length,
    [effectiveRows]
  );

  const duplicateRollLabels = React.useMemo(() => {
    const set = new Set<string>();
    for (const r of effectiveRows) {
      if (r.isDuplicate && r.proposed) set.add(r.proposed);
    }
    return Array.from(set);
  }, [effectiveRows]);

  const runGenerate = async (dryRun: boolean) => {
    if (!classId && !sectionId) {
      showToast({
        type: 'warning',
        title: t('Class Required', 'कक्षा आवश्यक'),
        description: t('Select a class (and optionally a section) first.', 'पहले कक्षा (और वैकल्पिक रूप से सेक्शन) चुनें।'),
      });
      return;
    }

    const useManualCommit = !dryRun && (sortBy === 'manual' || inlineEditActive);
    if (!dryRun && duplicateCount > 0) {
      showToast({
        type: 'error',
        title: t('Duplicate Roll Numbers', 'डुप्लिकेट रोल नंबर'),
        description: t(
          `Resolve duplicate value(s): ${duplicateRollLabels.slice(0, 4).join(', ')}`,
          `इन डुप्लिकेट रोल नंबर को ठीक करें: ${duplicateRollLabels.slice(0, 4).join(', ')}`
        ),
      });
      return;
    }

    if (!dryRun) {
      const ok = await confirmAction({
        title: t('Save Roll Numbers?', 'रोल नंबर सहेजें?'),
        description: useManualCommit
          ? t(
              `Persist ${effectiveRows.filter((r) => r.proposed !== (r.previous_roll_number || '')).length} roll number change(s) to student records and enrollments.`,
              `छात्र रिकॉर्ड एवं नामांकन में ${effectiveRows.filter((r) => r.proposed !== (r.previous_roll_number || '')).length} रोल नंबर बदलाव सहेजे जाएँगे।`
            )
          : t(
              `Apply generated roll numbers starting at ${Math.max(1, Number(startNum) || 1)} to this class${sectionId ? ' section' : ''}.`,
              `चुनी हुई कक्षा में ${Math.max(1, Number(startNum) || 1)} से नए रोल नंबर सहेजे जाएँगे।`
            ),
        confirmLabel: t('Save Roll Numbers', 'रोल नंबर सहेजें'),
        cancelLabel: t('Cancel', 'रद्द करें'),
        variant: 'warning',
      });
      if (!ok) return;
    }

    setLoading(true);
    try {
      const payload: Record<string, unknown> = {
        academic_session_id: sessionId || null,
        grade_class_id: classId || null,
        section_id: sectionId || null,
        sort_by: useManualCommit ? 'manual' : sortBy,
        prefix: prefix.trim(),
        start: Math.max(1, Number(startNum) || 1),
        padding: Math.max(0, Math.min(6, Number(padding) || 0)),
        per_section: perSection,
        dry_run: dryRun,
      };
      if (useManualCommit) {
        payload.assignments = effectiveRows.map((r) => ({
          student_id: r.student_id,
          roll_number: r.proposed,
        }));
      }

      const res = await apiClient.post(ROLL_GEN_URL, payload);
      const data = res.data?.data || res.data;
      const items: RollPreviewItem[] = data.items || data.assignments || data.results || [];

      if (dryRun) {
        setPreviewRows(items);
        const initEdits: Record<string, string> = {};
        for (const it of items) {
          initEdits[it.student_id] = it.new_roll_number || '';
        }
        setManualEdits(initEdits);
        setInlineEditActive(sortBy === 'manual');
        setStep('review');
        showToast({
          type: (data.duplicate_count || 0) > 0 ? 'warning' : 'info',
          title: t('Preview Ready', 'पूर्वावलोकन तैयार'),
          description: t(
            `Loaded ${items.length} student(s)${(data.duplicate_count || 0) > 0 ? ` — ${data.duplicate_count} duplicate(s) found.` : '.'}`,
            `${items.length} छात्र लोड हुए।`
          ),
        });
      } else {
        const updated = Number(data.updated_count ?? 0);
        showToast({
          type: 'success',
          title: t('Roll Numbers Saved', 'रोल नंबर सहेजे गए'),
          description: t(
            `Updated ${updated} of ${data.total_students ?? items.length} student(s).`,
            `${data.total_students ?? items.length} में से ${updated} छात्र अपडेट किए गए।`
          ),
        });
        showCompletionModal({
          title: t('Roll Numbers Saved', 'रोल नंबर सहेजे गए'),
          description: t(
            `Persisted roll numbers for ${data.total_students ?? items.length} student(s) (${updated} updated).`,
            `${updated} छात्रों के रोल नंबर सफलतापूर्वक अपडेट किए गए।`
          ),
        });
        setPreviewRows([]);
        setManualEdits({});
        setInlineEditActive(false);
        setStep('configure');
        onUpdated?.();
      }
    } catch (err) {
      const msg = getErrMsg(err, 'Could not generate roll numbers.');
      showToast({ type: 'error', title: t('Roll Number Error', 'रोल नंबर त्रुटि'), description: msg });
      showErrorModal({
        title: t('Generation Failed', 'प्रक्रिया विफल'),
        description: msg,
      });
    } finally {
      setLoading(false);
    }
  };

  const changedCount = effectiveRows.filter(
    (r) => String(r.previous_roll_number || '') !== String(r.proposed || '')
  ).length;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border border-border rounded-[4px] bg-slate-50/80 shrink-0">
        <div className="flex items-center gap-2 text-xs font-medium">
          <VFBadge variant={step === 'configure' ? 'info' : 'success'}>
            {t('1. Configure Mode', '1. मोड एवं नियम')}
          </VFBadge>
          <span className="text-slate-400">→</span>
          <VFBadge variant={step === 'review' ? 'info' : 'outline'}>
            {t('2. Preview, Edit & Save', '2. पूर्वावलोकन एवं सहेजें')}
          </VFBadge>
        </div>
        {step === 'review' && (
          <div className="flex items-center gap-2 text-xs">
            {duplicateCount > 0 && (
              <VFBadge variant="danger">
                {duplicateCount} {t('duplicate(s)', 'डुप्लिकेट')}
              </VFBadge>
            )}
            <span className="text-slate-700 font-semibold">
              {changedCount} / {effectiveRows.length} {t('will change', 'बदलेंगे')}
            </span>
          </div>
        )}
      </div>

      {step === 'configure' && (
      <VFCard className="shrink-0 rounded-[4px]" bodyClassName="p-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 items-end">
          <VFSelect
            label={t('Session', 'सत्र')}
            size="sm"
            value={sessionId}
            onChange={(e) => setSessionId(String(e.target.value))}
            options={[
              { value: '', label: t('Active / Any', 'सक्रिय / कोई भी') },
              ...(sessionsQuery.data || []).map((s) => ({ value: s.id, label: s.name })),
            ]}
          />
          <VFSelect
            label={t('Class', 'कक्षा')}
            size="sm"
            value={classId}
            onChange={(e) => {
              setClassId(String(e.target.value));
              setSectionId('');
            }}
            options={[
              { value: '', label: t('Select Class', 'कक्षा चुनें') },
              ...(classesQuery.data || []).map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
          <VFSelect
            label={t('Section', 'सेक्शन')}
            size="sm"
            value={sectionId}
            onChange={(e) => setSectionId(String(e.target.value))}
            options={[
              { value: '', label: t('All Sections', 'सभी सेक्शन') },
              ...(selectedClass?.sections || []).map((sec) => ({ value: sec.id, label: sec.name })),
            ]}
          />
          <VFSelect
            label={t('Assignment Mode', 'निर्धारण मोड')}
            size="sm"
            value={sortBy}
            onChange={(e) => setSortBy(String(e.target.value) as typeof sortBy)}
            options={[
              { value: 'name', label: t('Alphabetical (A-Z)', 'वर्णमाला (A-Z)') },
              { value: 'admission_number', label: t('Admission Number', 'प्रवेश क्रमांक') },
              { value: 'existing', label: t('Existing Order', 'वर्तमान क्रम') },
              { value: 'manual', label: t('Manual Edit', 'मैनुअल संपादन') },
            ]}
          />
          <VFInput
            label={t('Prefix', 'उपसर्ग')}
            className="h-8 rounded-[4px] font-mono"
            placeholder="e.g. 10A-"
            disabled={sortBy === 'manual'}
            value={prefix}
            onChange={(e) => setPrefix(e.target.value)}
          />
          <VFInput
            label={t('Start At', 'प्रारंभ')}
            type="number"
            min={1}
            className="h-8 rounded-[4px]"
            disabled={sortBy === 'manual'}
            value={startNum}
            onChange={(e) => setStartNum(e.target.value)}
          />
          <VFInput
            label={t('Padding', 'पैडिंग')}
            type="number"
            min={0}
            max={6}
            className="h-8 rounded-[4px]"
            disabled={sortBy === 'manual'}
            value={padding}
            onChange={(e) => setPadding(e.target.value)}
          />
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
          <VFCheckbox
            checked={perSection}
            onChange={(e) => setPerSection(e.target.checked)}
            label={t('Scope numbering & duplicate checks per section', 'प्रत्येक सेक्शन में अलग क्रम व डुप्लिकेट जाँच')}
          />
          <VFButton size="sm" className="h-8 rounded-[4px]" isLoading={loading} onClick={() => void runGenerate(true)}>
            {sortBy === 'manual'
              ? t('Load Students to Edit', 'संपादन हेतु छात्र लोड करें')
              : t('Preview Roll Numbers', 'रोल नंबर पूर्वावलोकन')}
          </VFButton>
        </div>
      </VFCard>
      )}

      <VFCard className="flex-1 min-h-0 flex flex-col rounded-[4px]" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        {step === 'review' && (
          <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-2 flex-wrap text-xs text-slate-700 font-medium">
              <span>{t('Review proposed roll numbers before saving:', 'सहेजने से पहले प्रस्तावित रोल नंबर की समीक्षा करें:')}</span>
              {sortBy !== 'manual' && (
                <VFCheckbox
                  checked={inlineEditActive}
                  onChange={(e) => setInlineEditActive(e.target.checked)}
                  label={t('Allow manual tweaks', 'मैनुअल बदलाव')}
                />
              )}
            </div>
            <div className="flex items-center gap-2">
              <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => setStep('configure')}>
                {t('Back to Rules', 'वापस नियम')}
              </VFButton>
              <VFButton
                size="sm"
                className="h-8 rounded-[4px]"
                leftIcon={<Hash className="h-3.5 w-3.5" />}
                isLoading={loading}
                disabled={effectiveRows.length === 0 || duplicateCount > 0}
                onClick={() => void runGenerate(false)}
              >
                {t('Confirm & Save', 'पुष्टि करें और सहेजें')}
              </VFButton>
            </div>
          </div>
        )}

        {step === 'review' && duplicateCount > 0 && (
          <div className="px-3 py-2 border-b border-rose-200 bg-rose-50 text-xs text-rose-800 font-semibold shrink-0">
            {t(
              `Duplicate roll numbers detected (${duplicateRollLabels.join(', ')}). Fix highlighted rows before saving.`,
              `डुप्लिकेट रोल नंबर मिले (${duplicateRollLabels.join(', ')})। सहेजने से पहले लाल पंक्तियाँ ठीक करें।`
            )}
          </div>
        )}

        {effectiveRows.length === 0 ? (
          <VFEmptyState
            icon={<Hash className="h-8 w-8 text-slate-400" />}
            title={t('No Roll Preview Yet', 'अभी कोई पूर्वावलोकन नहीं')}
            description={t('Select a class and mode (Alphabetical, Admission Number, or Manual), then click Preview.', 'कक्षा और मोड चुनें, फिर पूर्वावलोकन पर क्लिक करें।')}
          />
        ) : (
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell sticky>{t('Adm No.', 'प्रवेश क्र.')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{t('Student Name', 'छात्र नाम')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{t('Class-Sec', 'कक्षा-सेक्शन')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{t('Current Roll', 'वर्तमान रोल')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{t('Proposed Roll', 'प्रस्तावित रोल')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{t('Status', 'स्थिति')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {effectiveRows.map((row) => {
                const isChanged = String(row.previous_roll_number || '') !== String(row.proposed || '');
                const editable = sortBy === 'manual' || inlineEditActive;
                return (
                  <VFTableRow key={row.student_id} className={row.isDuplicate ? 'bg-rose-50/70' : undefined}>
                    <VFTableCell className="font-mono text-xs">{row.admission_number}</VFTableCell>
                    <VFTableCell className="font-semibold text-slate-900">{row.full_name}</VFTableCell>
                    <VFTableCell className="text-xs">{row.class_section_label}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-slate-500">
                      {row.previous_roll_number || '—'}
                    </VFTableCell>
                    <VFTableCell align="center">
                      {editable ? (
                        <input
                          type="text"
                          maxLength={20}
                          value={manualEdits[row.student_id] ?? row.proposed}
                          onChange={(e) =>
                            setManualEdits((prev) => ({ ...prev, [row.student_id]: e.target.value }))
                          }
                          aria-label={`Roll number for ${row.full_name}`}
                          className={`h-7 w-28 px-2 text-center font-mono text-xs font-bold rounded-[4px] border bg-white focus:outline-none focus:ring-1 ${
                            row.isDuplicate
                              ? 'border-rose-500 text-rose-700 focus:ring-rose-500'
                              : 'border-slate-300 text-blue-700 focus:ring-primary'
                          }`}
                        />
                      ) : (
                        <span className={`font-mono text-xs font-bold ${row.isDuplicate ? 'text-rose-700' : 'text-blue-700'}`}>
                          {row.proposed || '—'}
                        </span>
                      )}
                    </VFTableCell>
                    <VFTableCell align="center">
                      {row.isDuplicate ? (
                        <VFBadge variant="danger">{t('Duplicate', 'डुप्लिकेट')}</VFBadge>
                      ) : isChanged ? (
                        <VFBadge variant="info">{t('Updated', 'बदला')}</VFBadge>
                      ) : (
                        <VFBadge variant="outline">{t('Unchanged', 'अपरिवर्तित')}</VFBadge>
                      )}
                    </VFTableCell>
                  </VFTableRow>
                );
              })}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>
    </div>
  );
}

// ============================================================================
// 4. Students / Activity: Student Gate-Pass Issue, Lookup, Exit & Return
// ============================================================================

interface GatePassStudentOption {
  id: string;
  admission_number: string;
  full_name: string;
  class_section_label: string;
  primary_guardian_name?: string;
  guardian_phone?: string;
  status: string;
}

function formatGateTimestamp(val: string | null): string {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function StudentGatePassView({ students: _students }: { students: BasicStudentRow[] }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();
  const schoolName = useGlobalStore((s) => s.schoolProfile?.name) || 'AdarshFlow School';

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');
  const [dateFilter, setDateFilter] = React.useState('');
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  // Live student lookup (not restricted to page-1 paginated prop!)
  const [studentQueryText, setStudentQueryText] = React.useState('');
  const [selectedStudent, setSelectedStudent] = React.useState<GatePassStudentOption | null>(null);
  const [pickupVerified, setPickupVerified] = React.useState(false);

  const [form, setForm] = React.useState({
    student_id: '',
    pass_type: 'early_exit',
    reason: '',
    pickup_person_name: '',
    pickup_relation: 'Parent',
    pickup_phone: '',
    expected_exit_at: '',
    expected_return_at: '',
    remarks: '',
  });

  const passesQuery = useQuery({
    queryKey: ['student-gate-passes', statusFilter, dateFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (dateFilter) params.set('date', dateFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiClient.get(`${GATE_PASS_URL}?${params.toString()}`);
      return {
        items: extractApiList<GatePassRow>(res.data),
        summary: res.data?.summary || {},
      };
    },
  });

  const studentLookupQuery = useQuery({
    queryKey: ['gate-pass-student-lookup', studentQueryText],
    enabled: drawerOpen && studentQueryText.trim().length >= 2,
    queryFn: async () => {
      const res = await apiClient.get(API_ENDPOINTS.STUDENTS.LIST, {
        params: { search: studentQueryText.trim(), status: 'active', page_size: 15 },
      });
      return extractApiList<GatePassStudentOption>(res);
    },
  });

  const resetIssueForm = () => {
    setSelectedStudent(null);
    setStudentQueryText('');
    setPickupVerified(false);
    setForm({
      student_id: '',
      pass_type: 'early_exit',
      reason: '',
      pickup_person_name: '',
      pickup_relation: 'Parent',
      pickup_phone: '',
      expected_exit_at: '',
      expected_return_at: '',
      remarks: '',
    });
  };

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.student_id || !form.reason.trim() || !form.pickup_person_name.trim()) {
      showToast({
        type: 'warning',
        title: t('Missing Details', 'जानकारी अधूरी'),
        description: t('Select a student and provide pickup person and reason.', 'छात्र, लेने वाले व्यक्ति और कारण भरें।'),
      });
      return;
    }
    if (!pickupVerified) {
      showToast({
        type: 'warning',
        title: t('Verification Required', 'सत्यापन आवश्यक'),
        description: t('Confirm guardian/pickup person identity verification before issuing.', 'पास जारी करने से पहले अभिभावक पहचान सत्यापित करें।'),
      });
      return;
    }
    setSaving(true);
    try {
      const verificationNote = `[Verified Pickup ID: ${form.pickup_person_name.trim()}${form.pickup_phone.trim() ? ` / ${form.pickup_phone.trim()}` : ''}]`;
      const combinedRemarks = [verificationNote, form.remarks.trim()].filter(Boolean).join(' ');
      const res = await apiClient.post(GATE_PASS_URL, {
        ...form,
        reason: form.reason.trim(),
        pickup_person_name: form.pickup_person_name.trim(),
        expected_exit_at: form.expected_exit_at ? new Date(form.expected_exit_at).toISOString() : null,
        expected_return_at: form.expected_return_at ? new Date(form.expected_return_at).toISOString() : null,
        remarks: combinedRemarks,
      });
      const created = res.data?.data as GatePassRow | undefined;
      setDrawerOpen(false);
      resetIssueForm();
      await queryClient.invalidateQueries({ queryKey: ['student-gate-passes'] });
      showToast({
        type: 'success',
        title: t('Gate Pass Issued', 'गेट पास जारी'),
        description: created
          ? `${created.pass_number} · ${created.student_name}`
          : t('The student gate pass has been issued.', 'छात्र गेट पास जारी कर दिया गया है।'),
      });
    } catch (err) {
      const msg = getErrMsg(err, 'Could not issue gate pass.');
      showToast({ type: 'error', title: t('Issue Failed', 'जारी करना विफल'), description: msg });
      showErrorModal({ title: t('Issue Failed', 'जारी करना विफल'), description: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleTransition = async (gp: GatePassRow, action: 'exit' | 'return' | 'cancel') => {
    const labelMap = {
      exit: t('Mark Gate Exit?', 'गेट निकासी दर्ज करें?'),
      return: t('Mark Student Returned?', 'वापसी दर्ज करें?'),
      cancel: t('Cancel Gate Pass?', 'गेट पास रद्द करें?'),
    };
    const ok = await confirmAction({
      title: labelMap[action],
      description: `${gp.pass_number} · ${gp.student_name} (${gp.class_section_label})`,
      confirmLabel: action === 'cancel' ? t('Cancel Pass', 'पास रद्द करें') : t('Confirm', 'पुष्टि करें'),
      cancelLabel: t('Close', 'बंद करें'),
      variant: action === 'cancel' ? 'danger' : 'warning',
    });
    if (!ok) return;
    try {
      await apiClient.post(`${GATE_PASS_URL}${gp.id}/`, { action });
      await queryClient.invalidateQueries({ queryKey: ['student-gate-passes'] });
      showToast({
        type: 'success',
        title: t('Gate Pass Updated', 'गेट पास अपडेट हुआ'),
        description: `${gp.pass_number} → ${action.toUpperCase()}`,
      });
    } catch (err) {
      const msg = getErrMsg(err, 'Could not update gate pass.');
      showToast({ type: 'error', title: t('Action Failed', 'कार्रवाई विफल'), description: msg });
      showErrorModal({ title: t('Action Failed', 'कार्रवाई विफल'), description: msg });
    }
  };

  const printGatePass = (gp: GatePassRow) => {
    printHtmlViaIframe(
      `<div style="font-family:sans-serif;padding:24px;max-width:540px;border:2px solid #0f172a">
        <div style="border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center">
          <div>
            <h2 style="margin:0;font-size:18px">${escapeHtml(schoolName)}</h2>
            <p style="margin:2px 0 0;font-size:11px;color:#475569;text-transform:uppercase;letter-spacing:0.8px">Student Gate Pass</p>
          </div>
          <div style="text-align:right;font-family:monospace;font-size:12px">
            <div><strong>${escapeHtml(gp.pass_number)}</strong></div>
            <div>${escapeHtml(gp.issue_date)}</div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <tr><td style="padding:6px 8px;border:1px solid #cbd5e1;background:#f8fafc;width:36%"><strong>Student</strong></td><td style="padding:6px 8px;border:1px solid #cbd5e1">${escapeHtml(gp.student_name)} (${escapeHtml(gp.admission_number)})</td></tr>
          <tr><td style="padding:6px 8px;border:1px solid #cbd5e1;background:#f8fafc"><strong>Class / Section</strong></td><td style="padding:6px 8px;border:1px solid #cbd5e1">${escapeHtml(gp.class_section_label || '—')}</td></tr>
          <tr><td style="padding:6px 8px;border:1px solid #cbd5e1;background:#f8fafc"><strong>Pass Type</strong></td><td style="padding:6px 8px;border:1px solid #cbd5e1">${escapeHtml(gp.pass_type.replace(/_/g, ' ').toUpperCase())}</td></tr>
          <tr><td style="padding:6px 8px;border:1px solid #cbd5e1;background:#f8fafc"><strong>Pickup Person</strong></td><td style="padding:6px 8px;border:1px solid #cbd5e1">${escapeHtml(gp.pickup_person_name)} (${escapeHtml(gp.pickup_relation || 'Guardian')}) ${escapeHtml(gp.pickup_phone || '')}</td></tr>
          <tr><td style="padding:6px 8px;border:1px solid #cbd5e1;background:#f8fafc"><strong>Reason</strong></td><td style="padding:6px 8px;border:1px solid #cbd5e1">${escapeHtml(gp.reason)}</td></tr>
          <tr><td style="padding:6px 8px;border:1px solid #cbd5e1;background:#f8fafc"><strong>Issued By</strong></td><td style="padding:6px 8px;border:1px solid #cbd5e1">${escapeHtml(gp.issued_by_name || '—')}</td></tr>
          <tr><td style="padding:6px 8px;border:1px solid #cbd5e1;background:#f8fafc"><strong>Actual Exit</strong></td><td style="padding:6px 8px;border:1px solid #cbd5e1">${escapeHtml(formatGateTimestamp(gp.actual_exit_at))}</td></tr>
          <tr><td style="padding:6px 8px;border:1px solid #cbd5e1;background:#f8fafc"><strong>Actual Return</strong></td><td style="padding:6px 8px;border:1px solid #cbd5e1">${escapeHtml(formatGateTimestamp(gp.actual_return_at))}</td></tr>
          <tr><td style="padding:6px 8px;border:1px solid #cbd5e1;background:#f8fafc"><strong>Status</strong></td><td style="padding:6px 8px;border:1px solid #cbd5e1"><strong>${escapeHtml(gp.status.toUpperCase())}</strong></td></tr>
          ${gp.remarks ? `<tr><td style="padding:6px 8px;border:1px solid #cbd5e1;background:#f8fafc"><strong>Remarks</strong></td><td style="padding:6px 8px;border:1px solid #cbd5e1">${escapeHtml(gp.remarks)}</td></tr>` : ''}
        </table>
        <div style="display:flex;justify-content:space-between;margin-top:36px;font-size:11px;color:#334155">
          <div style="border-top:1px solid #64748b;padding-top:4px;min-width:120px;text-align:center">Pickup Signature</div>
          <div style="border-top:1px solid #64748b;padding-top:4px;min-width:120px;text-align:center">Gate Security</div>
          <div style="border-top:1px solid #64748b;padding-top:4px;min-width:120px;text-align:center">Authorised Sign</div>
        </div>
      </div>`,
      `Gate Pass ${gp.pass_number}`
    );
  };

  const summary = passesQuery.data?.summary || {};
  const rows = passesQuery.data?.items || [];

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
        <VFStatCard title={t('Total Passes', 'कुल पास')} value={String(summary.total ?? rows.length)} accentColor="blue" icon={<DoorOpen className="h-[18px] w-[18px]" />} />
        <VFStatCard title={t('Issued', 'जारी')} value={String(summary.issued ?? 0)} accentColor="amber" icon={<Layers className="h-[18px] w-[18px]" />} />
        <VFStatCard title={t('Exited', 'बाहर गए')} value={String(summary.exited ?? 0)} accentColor="indigo" icon={<LogOut className="h-[18px] w-[18px]" />} />
        <VFStatCard title={t('Returned', 'वापस लौटे')} value={String(summary.returned ?? 0)} accentColor="emerald" icon={<CheckCircle2 className="h-[18px] w-[18px]" />} />
      </div>

      <VFCard className="flex-1 min-h-0 flex flex-col rounded-[4px]" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <VFSearchBar
              value={search}
              onChange={(v) => setSearch(v)}
              onSearch={(v) => setSearch(v)}
              placeholder={t('Search pass, student, guardian...', 'पास, छात्र या अभिभावक खोजें...')}
              className="w-60"
            />
            <div className="w-36">
              <VFSelect
                size="sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(String(e.target.value))}
                options={[
                  { value: '', label: t('All Statuses', 'सभी स्थिति') },
                  { value: 'issued', label: t('Issued', 'जारी') },
                  { value: 'exited', label: t('Exited', 'बाहर') },
                  { value: 'returned', label: t('Returned', 'लौटे') },
                  { value: 'cancelled', label: t('Cancelled', 'रद्द') },
                ]}
              />
            </div>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label={t('Filter by date', 'तिथि से फ़िल्टर करें')}
              className="h-8 px-2 text-xs rounded-[4px] border border-border bg-white text-slate-800"
            />
            {(dateFilter || statusFilter || search) && (
              <VFButton
                size="sm"
                variant="ghost"
                className="h-8 text-xs rounded-[4px]"
                onClick={() => {
                  setDateFilter('');
                  setStatusFilter('');
                  setSearch('');
                }}
              >
                {t('Reset', 'रीसेट')}
              </VFButton>
            )}
          </div>
          <VFButton
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => {
              resetIssueForm();
              setDrawerOpen(true);
            }}
          >
            {t('Issue Gate Pass', 'गेट पास जारी करें')}
          </VFButton>
        </div>

        {passesQuery.isLoading ? (
          <VFLoadingTable rows={5} />
        ) : rows.length === 0 ? (
          <VFEmptyState
            icon={<DoorOpen className="h-8 w-8 text-slate-400" />}
            title={t('No Gate Passes', 'कोई गेट पास नहीं')}
            description={t('Issue a gate pass to track student early exits and returns.', 'छात्र के बाहर जाने और लौटने को ट्रैक करने के लिए गेट पास जारी करें।')}
          />
        ) : (
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell sticky>{t('Pass No.', 'पास क्र.')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{t('Student', 'छात्र')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{t('Pickup Person', 'लेने वाले व्यक्ति')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{t('Reason', 'कारण')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{t('Exit / Return', 'निकास / वापसी')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{t('Status', 'स्थिति')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="right">{t('Actions', 'कार्रवाई')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {rows.map((gp) => (
                <VFTableRow key={gp.id}>
                  <VFTableCell>
                    <div className="font-mono text-xs font-bold text-slate-900">{gp.pass_number}</div>
                    <div className="font-mono text-[10px] text-slate-500">{gp.issue_date}</div>
                  </VFTableCell>
                  <VFTableCell>
                    <div className="font-semibold text-slate-900">{gp.student_name}</div>
                    <div className="text-[11px] text-slate-500">{gp.admission_number} · {gp.class_section_label}</div>
                  </VFTableCell>
                  <VFTableCell className="text-xs">
                    <div className="font-medium text-slate-800">{gp.pickup_person_name}</div>
                    <div className="text-slate-500">{gp.pickup_relation} {gp.pickup_phone}</div>
                  </VFTableCell>
                  <VFTableCell className="text-xs text-slate-700 max-w-xs truncate" title={gp.reason}>{gp.reason}</VFTableCell>
                  <VFTableCell className="text-[11px] font-mono text-slate-600">
                    <div>↗ {formatGateTimestamp(gp.actual_exit_at)}</div>
                    <div>↙ {formatGateTimestamp(gp.actual_return_at)}</div>
                  </VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge
                      variant={
                        gp.status === 'returned'
                          ? 'success'
                          : gp.status === 'exited'
                          ? 'warning'
                          : gp.status === 'cancelled'
                          ? 'danger'
                          : 'outline'
                      }
                    >
                      {gp.status}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell align="right">
                    <div className="flex items-center justify-end gap-1">
                      {gp.status === 'issued' && (
                        <>
                          <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs rounded-[4px]" leftIcon={<LogOut className="h-3 w-3" />} onClick={() => void handleTransition(gp, 'exit')}>
                            {t('Exit', 'निकास')}
                          </VFButton>
                          <VFButton size="icon" variant="outline" className="h-7 w-7 rounded-[4px] text-rose-600" title={t('Cancel', 'रद्द')} onClick={() => void handleTransition(gp, 'cancel')}>
                            <XCircle className="h-3.5 w-3.5" />
                          </VFButton>
                        </>
                      )}
                      {gp.status === 'exited' && (
                        <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs rounded-[4px]" leftIcon={<LogIn className="h-3 w-3" />} onClick={() => void handleTransition(gp, 'return')}>
                          {t('Return', 'वापसी')}
                        </VFButton>
                      )}
                      <VFButton size="icon" variant="outline" className="h-7 w-7 rounded-[4px]" title={t('Print', 'प्रिंट')} onClick={() => printGatePass(gp)}>
                        <Printer className="h-3.5 w-3.5" />
                      </VFButton>
                    </div>
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <VFDrawer isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} title={t('Issue Student Gate Pass', 'छात्र गेट पास जारी करें')}>
        <form onSubmit={handleIssue} className="space-y-3 p-1">
          {/* Live Student Search Lookup */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              {t('Student Lookup', 'छात्र खोजें')} <span className="text-rose-600">*</span>
            </label>
            {selectedStudent ? (
              <div className="rounded-[4px] border border-blue-200 bg-blue-50/60 p-2.5 flex items-start justify-between gap-2">
                <div className="min-w-0 text-xs">
                  <div className="font-bold text-slate-950 truncate">{selectedStudent.full_name}</div>
                  <div className="font-mono text-[11px] text-slate-700">
                    {selectedStudent.admission_number} · {selectedStudent.class_section_label || '—'}
                  </div>
                  {(selectedStudent.primary_guardian_name || selectedStudent.guardian_phone) && (
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {t('Record Guardian:', 'अभिभावक रिकॉर्ड:')} {selectedStudent.primary_guardian_name || '—'}{' '}
                      {selectedStudent.guardian_phone ? `(${selectedStudent.guardian_phone})` : ''}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStudent(null);
                    setForm((f) => ({ ...f, student_id: '' }));
                    setPickupVerified(false);
                  }}
                  className="text-slate-500 hover:text-slate-900 p-0.5 cursor-pointer"
                  aria-label="Clear student"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <>
                <VFSearchBar
                  value={studentQueryText}
                  onChange={setStudentQueryText}
                  onSearch={setStudentQueryText}
                  placeholder={t('Type name or admission no. (min 2 chars)...', 'नाम या प्रवेश क्र. लिखें...')}
                  className="w-full"
                />
                {studentQueryText.trim().length >= 2 && (
                  <div className="border border-border rounded-[4px] bg-white max-h-48 overflow-y-auto divide-y divide-border">
                    {studentLookupQuery.isLoading ? (
                      <div className="p-2.5 text-xs text-slate-500">{t('Searching...', 'खोज रहे हैं...')}</div>
                    ) : (studentLookupQuery.data || []).length === 0 ? (
                      <div className="p-2.5 text-xs text-slate-500">{t('No active student found.', 'कोई सक्रिय छात्र नहीं मिला।')}</div>
                    ) : (
                      (studentLookupQuery.data || []).map((stu) => (
                        <button
                          key={stu.id}
                          type="button"
                          onClick={() => {
                            setSelectedStudent(stu);
                            setStudentQueryText('');
                            setForm((f) => ({
                              ...f,
                              student_id: stu.id,
                              pickup_person_name: stu.primary_guardian_name || '',
                              pickup_phone: stu.guardian_phone || '',
                            }));
                          }}
                          className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-blue-50/70 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">{stu.full_name}</div>
                            <div className="text-[11px] font-mono text-slate-600">
                              {stu.admission_number} · {stu.class_section_label || '—'}
                            </div>
                          </div>
                          <VFBadge variant="outline">{t('Select', 'चुनें')}</VFBadge>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <VFSelect
            label={t('Pass Type', 'पास प्रकार')}
            size="sm"
            value={form.pass_type}
            onChange={(e) => setForm((f) => ({ ...f, pass_type: String(e.target.value) }))}
            options={[
              { value: 'early_exit', label: t('Early Exit', 'शीघ्र निकास') },
              { value: 'temporary_leave', label: t('Temporary Leave', 'अस्थायी अवकाश') },
              { value: 'medical', label: t('Medical', 'चिकित्सा') },
              { value: 'official_duty', label: t('Official Duty', 'आधिकारिक कार्य') },
            ]}
          />
          <VFInput
            label={t('Pickup Person / Guardian', 'लेने वाले व्यक्ति / अभिभावक')}
            required
            className="h-8 rounded-[4px]"
            value={form.pickup_person_name}
            onChange={(e) => setForm((f) => ({ ...f, pickup_person_name: e.target.value }))}
          />
          <div className="grid grid-cols-2 gap-2">
            <VFInput
              label={t('Relation', 'संबंध')}
              className="h-8 rounded-[4px]"
              value={form.pickup_relation}
              onChange={(e) => setForm((f) => ({ ...f, pickup_relation: e.target.value }))}
            />
            <VFInput
              label={t('Phone', 'फ़ोन')}
              className="h-8 rounded-[4px]"
              value={form.pickup_phone}
              onChange={(e) => setForm((f) => ({ ...f, pickup_phone: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <VFInput
              label={t('Expected Exit (opt.)', 'अपेक्षित निकास')}
              type="datetime-local"
              className="h-8 rounded-[4px]"
              value={form.expected_exit_at}
              onChange={(e) => setForm((f) => ({ ...f, expected_exit_at: e.target.value }))}
            />
            <VFInput
              label={t('Expected Return (opt.)', 'अपेक्षित वापसी')}
              type="datetime-local"
              className="h-8 rounded-[4px]"
              value={form.expected_return_at}
              onChange={(e) => setForm((f) => ({ ...f, expected_return_at: e.target.value }))}
            />
          </div>
          <VFInput
            label={t('Reason', 'कारण')}
            required
            className="h-8 rounded-[4px]"
            value={form.reason}
            onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
          />
          <VFInput
            label={t('Remarks', 'टिप्पणी')}
            className="h-8 rounded-[4px]"
            value={form.remarks}
            onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))}
          />
          <div className="rounded-[4px] border border-amber-200 bg-amber-50/70 p-2.5">
            <VFCheckbox
              checked={pickupVerified}
              onChange={(e) => setPickupVerified(e.target.checked)}
              label={t(
                'Guardian / pickup person identity and phone verified',
                'लेने वाले व्यक्ति / अभिभावक की पहचान व फ़ोन सत्यापित किया गया'
              )}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <VFButton type="button" variant="outline" size="sm" className="h-8 rounded-[4px]" onClick={() => setDrawerOpen(false)}>
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton type="submit" size="sm" className="h-8 rounded-[4px]" isLoading={saving} disabled={!selectedStudent || !pickupVerified}>
              {t('Issue Pass', 'पास जारी करें')}
            </VFButton>
          </div>
        </form>
      </VFDrawer>
    </div>
  );
}
