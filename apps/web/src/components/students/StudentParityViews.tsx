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
// 3. Students / Activity: Generate Roll Numbers
// ============================================================================

interface RollPreviewItem {
  student_id: string;
  admission_number: string;
  full_name: string;
  class_section_label: string;
  previous_roll_number: string;
  new_roll_number: string;
}

export function StudentRollNumberView({ onUpdated }: { onUpdated?: () => void }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);

  const [sessionId, setSessionId] = React.useState('');
  const [classId, setClassId] = React.useState('');
  const [sectionId, setSectionId] = React.useState('');
  const [sortBy, setSortBy] = React.useState<'name' | 'admission_number' | 'existing'>('name');
  const [prefix, setPrefix] = React.useState('');
  const [startNum, setStartNum] = React.useState('1');
  const [padding, setPadding] = React.useState('2');
  const [perSection, setPerSection] = React.useState(true);
  const [step, setStep] = React.useState<'configure' | 'review'>('configure');
  const [loading, setLoading] = React.useState(false);
  const [previewRows, setPreviewRows] = React.useState<RollPreviewItem[]>([]);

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

  const runGenerate = async (dryRun: boolean) => {
    if (!classId && !sectionId) {
      showErrorModal({
        title: t('Class Required', 'कक्षा आवश्यक'),
        description: t('Select a class (and optionally a section) to generate roll numbers.', 'रोल नंबर बनाने के लिए कक्षा चुनें।'),
      });
      return;
    }
    if (!dryRun) {
      const ok = await confirmAction({
        title: t('Assign Roll Numbers?', 'रोल नंबर सहेजें?'),
        description: t(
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
      const res = await apiClient.post(ROLL_GEN_URL, {
        academic_session_id: sessionId || null,
        grade_class_id: classId || null,
        section_id: sectionId || null,
        sort_by: sortBy,
        prefix: prefix.trim(),
        start: Math.max(1, Number(startNum) || 1),
        padding: Math.max(0, Math.min(6, Number(padding) || 0)),
        per_section: perSection,
        dry_run: dryRun,
      });
      const data = res.data?.data || res.data;
      const items: RollPreviewItem[] = data.items || data.assignments || data.results || [];
      setPreviewRows(items);
      if (dryRun) {
        setStep('review');
      } else {
        showCompletionModal({
          title: t('Roll Numbers Generated', 'रोल नंबर सहेजे गए'),
          description: t(`Assigned roll numbers to ${data.updated_count ?? data.total_students ?? 0} student(s).`, `रोल नंबर सफलतापूर्वक अपडेट किए गए।`),
        });
        setPreviewRows([]);
        setStep('configure');
        onUpdated?.();
      }
    } catch (err) {
      showErrorModal({
        title: t('Generation Failed', 'प्रक्रिया विफल'),
        description: getErrMsg(err, 'Could not generate roll numbers.'),
      });
    } finally {
      setLoading(false);
    }
  };

  const changedCount = previewRows.filter(
    (r) => String(r.previous_roll_number || '') !== String(r.new_roll_number || '')
  ).length;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border border-border rounded-[4px] bg-slate-50/80 shrink-0">
        <div className="flex items-center gap-2 text-xs font-medium">
          <VFBadge variant={step === 'configure' ? 'info' : 'success'}>
            {t('1. Configure Rules', '1. नियम सेट करें')}
          </VFBadge>
          <span className="text-slate-400">→</span>
          <VFBadge variant={step === 'review' ? 'info' : 'outline'}>
            {t('2. Review & Confirm', '2. समीक्षा एवं पुष्टि')}
          </VFBadge>
        </div>
        {step === 'review' && (
          <span className="text-xs text-slate-600">
            {changedCount} / {previewRows.length} {t('roll number(s) will change', 'रोल नंबर बदलेंगे')}
          </span>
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
            label={t('Sort Order', 'क्रम')}
            size="sm"
            value={sortBy}
            onChange={(e) => setSortBy(String(e.target.value) as typeof sortBy)}
            options={[
              { value: 'name', label: t('Student Name (A-Z)', 'नाम (A-Z)') },
              { value: 'admission_number', label: t('Admission Number', 'प्रवेश क्रमांक') },
              { value: 'existing', label: t('Existing Roll', 'वर्तमान रोल') },
            ]}
          />
          <VFInput
            label={t('Prefix', 'उपसर्ग')}
            className="h-8 rounded-[4px] font-mono"
            placeholder="e.g. 10A-"
            value={prefix}
            onChange={(e) => setPrefix(e.target.value)}
          />
          <VFInput
            label={t('Start At', 'प्रारंभ')}
            type="number"
            min={1}
            className="h-8 rounded-[4px]"
            value={startNum}
            onChange={(e) => setStartNum(e.target.value)}
          />
          <VFInput
            label={t('Padding', 'पैडिंग')}
            type="number"
            min={0}
            max={6}
            className="h-8 rounded-[4px]"
            value={padding}
            onChange={(e) => setPadding(e.target.value)}
          />
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
          <VFCheckbox
            checked={perSection}
            onChange={(e) => setPerSection(e.target.checked)}
            label={t('Restart numbering per section', 'प्रत्येक सेक्शन में पुनः प्रारंभ करें')}
          />
          <VFButton size="sm" className="h-8 rounded-[4px]" isLoading={loading} onClick={() => void runGenerate(true)}>
            {t('Preview Roll Numbers', 'रोल नंबर पूर्वावलोकन')}
          </VFButton>
        </div>
      </VFCard>
      )}

      <VFCard className="flex-1 min-h-0 flex flex-col rounded-[4px]" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        {step === 'review' && (
          <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
            <div className="text-xs text-slate-700 font-medium">
              {t('Review proposed roll numbers before saving:', 'सहेजने से पहले प्रस्तावित रोल नंबर की समीक्षा करें:')}
            </div>
            <div className="flex items-center gap-2">
              <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => setStep('configure')}>
                {t('Back to Edit', 'वापस संपादित करें')}
              </VFButton>
              <VFButton
                size="sm"
                className="h-8 rounded-[4px]"
                leftIcon={<Hash className="h-3.5 w-3.5" />}
                isLoading={loading}
                disabled={previewRows.length === 0}
                onClick={() => void runGenerate(false)}
              >
                {t('Confirm & Apply', 'पुष्टि करें और लागू करें')}
              </VFButton>
            </div>
          </div>
        )}
        {previewRows.length === 0 ? (
          <VFEmptyState
            icon={<Hash className="h-8 w-8 text-slate-400" />}
            title={t('No Roll Preview Yet', 'अभी कोई पूर्वावलोकन नहीं')}
            description={t('Select a class and click Preview Roll Numbers to inspect generated roll numbers.', 'कक्षा चुनें और रोल नंबर देखने के लिए पूर्वावलोकन पर क्लिक करें।')}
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
                <VFTableHeaderCell sticky align="center">{t('Change', 'बदलाव')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {previewRows.map((row) => {
                const isChanged = String(row.previous_roll_number || '') !== String(row.new_roll_number || '');
                return (
                  <VFTableRow key={row.student_id}>
                    <VFTableCell className="font-mono text-xs">{row.admission_number}</VFTableCell>
                    <VFTableCell className="font-semibold text-slate-900">{row.full_name}</VFTableCell>
                    <VFTableCell className="text-xs">{row.class_section_label}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-slate-500">
                      {row.previous_roll_number || '—'}
                    </VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs font-bold text-blue-700">
                      {row.new_roll_number}
                    </VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={isChanged ? 'info' : 'outline'}>
                        {isChanged ? t('Updated', 'बदला') : t('Unchanged', 'अपरिवर्तित')}
                      </VFBadge>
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
// 4. Students / Activity: Student Gate-Pass Issue & Exit
// ============================================================================

export function StudentGatePassView({ students }: { students: BasicStudentRow[] }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();
  const schoolName = useGlobalStore((s) => s.schoolProfile?.name) || 'AdarshFlow School';

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [form, setForm] = React.useState({
    student_id: '',
    pass_type: 'early_exit',
    reason: '',
    pickup_person_name: '',
    pickup_relation: 'Parent',
    pickup_phone: '',
    expected_return_at: '',
    remarks: '',
  });

  const passesQuery = useQuery({
    queryKey: ['student-gate-passes', statusFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiClient.get(`${GATE_PASS_URL}?${params.toString()}`);
      return {
        items: extractApiList<GatePassRow>(res.data),
        summary: res.data?.summary || {},
      };
    },
  });

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.student_id || !form.reason.trim() || !form.pickup_person_name.trim()) return;
    setSaving(true);
    try {
      await apiClient.post(GATE_PASS_URL, {
        ...form,
        reason: form.reason.trim(),
        pickup_person_name: form.pickup_person_name.trim(),
        expected_return_at: form.expected_return_at || null,
      });
      setDrawerOpen(false);
      setForm({
        student_id: '',
        pass_type: 'early_exit',
        reason: '',
        pickup_person_name: '',
        pickup_relation: 'Parent',
        pickup_phone: '',
        expected_return_at: '',
        remarks: '',
      });
      await queryClient.invalidateQueries({ queryKey: ['student-gate-passes'] });
      showCompletionModal({
        title: t('Gate Pass Issued', 'गेट पास जारी'),
        description: t('The student gate pass has been issued.', 'छात्र गेट पास जारी कर दिया गया है।'),
      });
    } catch (err) {
      showErrorModal({
        title: t('Issue Failed', 'जारी करना विफल'),
        description: getErrMsg(err, 'Could not issue gate pass.'),
      });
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
    } catch (err) {
      showErrorModal({
        title: t('Action Failed', 'कार्रवाई विफल'),
        description: getErrMsg(err, 'Could not update gate pass.'),
      });
    }
  };

  const printGatePass = (gp: GatePassRow) => {
    printHtmlViaIframe(
      `<div style="font-family:sans-serif;padding:24px;max-width:520px;border:1px solid #0f172a">
        <h2 style="margin:0 0 4px">${escapeHtml(schoolName)}</h2>
        <p style="margin:0 0 12px;font-size:12px;color:#475569">STUDENT GATE PASS — <strong>${escapeHtml(gp.pass_number)}</strong></p>
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <tr><td style="padding:5px;border:1px solid #cbd5e1"><strong>Student</strong></td><td style="padding:5px;border:1px solid #cbd5e1">${escapeHtml(gp.student_name)} (${escapeHtml(gp.admission_number)})</td></tr>
          <tr><td style="padding:5px;border:1px solid #cbd5e1"><strong>Class</strong></td><td style="padding:5px;border:1px solid #cbd5e1">${escapeHtml(gp.class_section_label)}</td></tr>
          <tr><td style="padding:5px;border:1px solid #cbd5e1"><strong>Pass Type</strong></td><td style="padding:5px;border:1px solid #cbd5e1">${escapeHtml(gp.pass_type)}</td></tr>
          <tr><td style="padding:5px;border:1px solid #cbd5e1"><strong>Pickup Person</strong></td><td style="padding:5px;border:1px solid #cbd5e1">${escapeHtml(gp.pickup_person_name)} (${escapeHtml(gp.pickup_relation)}) ${escapeHtml(gp.pickup_phone)}</td></tr>
          <tr><td style="padding:5px;border:1px solid #cbd5e1"><strong>Reason</strong></td><td style="padding:5px;border:1px solid #cbd5e1">${escapeHtml(gp.reason)}</td></tr>
          <tr><td style="padding:5px;border:1px solid #cbd5e1"><strong>Status</strong></td><td style="padding:5px;border:1px solid #cbd5e1">${escapeHtml(gp.status.toUpperCase())}</td></tr>
          <tr><td style="padding:5px;border:1px solid #cbd5e1"><strong>Exit / Return</strong></td><td style="padding:5px;border:1px solid #cbd5e1">${escapeHtml(gp.actual_exit_at || '—')} / ${escapeHtml(gp.actual_return_at || '—')}</td></tr>
        </table>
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
          </div>
          <VFButton size="sm" className="h-8 rounded-[4px]" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setDrawerOpen(true)}>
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
                <VFTableHeaderCell sticky align="center">{t('Status', 'स्थिति')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="right">{t('Actions', 'कार्रवाई')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {rows.map((gp) => (
                <VFTableRow key={gp.id}>
                  <VFTableCell className="font-mono text-xs">{gp.pass_number}</VFTableCell>
                  <VFTableCell>
                    <div className="font-semibold text-slate-900">{gp.student_name}</div>
                    <div className="text-[11px] text-slate-500">{gp.admission_number} · {gp.class_section_label}</div>
                  </VFTableCell>
                  <VFTableCell className="text-xs">
                    <div className="font-medium text-slate-800">{gp.pickup_person_name}</div>
                    <div className="text-slate-500">{gp.pickup_relation} {gp.pickup_phone}</div>
                  </VFTableCell>
                  <VFTableCell className="text-xs text-slate-700 max-w-xs truncate">{gp.reason}</VFTableCell>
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
                            {t('Mark Exit', 'निकास दर्ज करें')}
                          </VFButton>
                          <VFButton size="icon" variant="outline" className="h-7 w-7 rounded-[4px] text-rose-600" title={t('Cancel', 'रद्द')} onClick={() => void handleTransition(gp, 'cancel')}>
                            <XCircle className="h-3.5 w-3.5" />
                          </VFButton>
                        </>
                      )}
                      {gp.status === 'exited' && (
                        <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs rounded-[4px]" leftIcon={<LogIn className="h-3 w-3" />} onClick={() => void handleTransition(gp, 'return')}>
                          {t('Mark Return', 'वापसी दर्ज करें')}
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
          <VFSelect
            label={t('Student', 'छात्र')}
            size="sm"
            value={form.student_id}
            onChange={(e) => {
              const sid = String(e.target.value);
              const stu = students.find((s) => s.id === sid);
              setForm((f) => ({
                ...f,
                student_id: sid,
                pickup_person_name: f.pickup_person_name || stu?.guardian || '',
                pickup_phone: f.pickup_phone || stu?.phone || '',
              }));
            }}
            options={[
              { value: '', label: t('Select Student...', 'छात्र चुनें...') },
              ...students.map((s) => ({ value: s.id, label: `${s.name} (${s.admNo})` })),
            ]}
          />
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
          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <VFButton type="button" variant="outline" size="sm" className="h-8 rounded-[4px]" onClick={() => setDrawerOpen(false)}>
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton type="submit" size="sm" className="h-8 rounded-[4px]" isLoading={saving}>
              {t('Issue Pass', 'पास जारी करें')}
            </VFButton>
          </div>
        </form>
      </VFDrawer>
    </div>
  );
}
