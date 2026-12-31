import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { showToast } from '../../layouts/ToastContainer';
import { splitClassSection } from '@vidyafloww/utils';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFConfirmDialog,
  VFDataTable,
  VFDatePicker,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFSelect,
  VFTextarea,
} from '@vidyafloww/ui';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { Download, FileSpreadsheet, Info, Pencil, Plus, Settings2, Trash2 } from 'lucide-react';
import { useGlobalStore } from '../../stores/globalStore';
import { useTranslation } from '../../hooks/useTranslation';

export interface DailyClassWorkRow {
  id: string;
  entry_date: string;
  period_label: string;
  class_section_label: string;
  subject_name: string;
  teacher_name: string;
  topic_covered: string;
  classwork_summary: string;
  homework_note: string;
  completion_status: 'Completed' | 'In Progress' | 'Pending' | 'Deferred';
  remarks: string;
}

export interface LessonPlanFieldRow {
  id: string;
  code: string;
  label: string;
  field_type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox';
  options_json: string[];
  is_required: boolean;
  sort_order: number;
  is_active: boolean;
}

const PERIOD_OPTIONS = Array.from({ length: 8 }, (_, idx) => ({
  label: `Period ${idx + 1}`,
  value: `Period ${idx + 1}`,
}));

const STATUS_OPTIONS = (tr: (en: string, hi: string) => string) => [
  { label: tr('Completed', 'पूर्ण'), value: 'Completed' },
  { label: tr('In Progress', 'प्रगति पर'), value: 'In Progress' },
  { label: tr('Pending', 'लंबित'), value: 'Pending' },
  { label: tr('Deferred', 'स्थगित'), value: 'Deferred' },
];

export function ClassWorkAndFieldsPanel({
  mode,
  classOptions,
  subjectOptions = [],
}: {
  mode: 'classwork' | 'lp-fields';
  classOptions: Array<{ label: string; value: string }>;
  subjectOptions?: Array<{ label: string; value: string }>;
}) {
  const { lang } = useTranslation();
  const { currentUser } = useGlobalStore();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const qc = useQueryClient();

  // ── Daily Class-Work Register State ──
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [cwClassFilter, setCwClassFilter] = React.useState('');
  const [cwStatusFilter, setCwStatusFilter] = React.useState('');
  const [isCwDrawerOpen, setIsCwDrawerOpen] = React.useState(false);
  const [editingCw, setEditingCw] = React.useState<DailyClassWorkRow | null>(null);
  const [deleteCwTarget, setDeleteCwTarget] = React.useState<DailyClassWorkRow | null>(null);

  const [entryDate, setEntryDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [periodLabel, setPeriodLabel] = React.useState('Period 1');
  const [classLabel, setClassLabel] = React.useState(() => classOptions[0]?.value || '');
  const [subjectName, setSubjectName] = React.useState(() => subjectOptions[0]?.value || '');
  const [teacherName, setTeacherName] = React.useState(() => currentUser?.full_name || '');
  const [topicCovered, setTopicCovered] = React.useState('');
  const [cwSummary, setCwSummary] = React.useState('');
  const [hwNote, setHwNote] = React.useState('');
  const [cwRemarks, setCwRemarks] = React.useState('');
  const [cwStatus, setCwStatus] = React.useState<DailyClassWorkRow['completion_status']>('Completed');

  React.useEffect(() => {
    if (!classLabel && classOptions.length > 0) setClassLabel(classOptions[0].value);
  }, [classLabel, classOptions]);

  React.useEffect(() => {
    if (!subjectName && subjectOptions.length > 0) setSubjectName(subjectOptions[0].value);
  }, [subjectName, subjectOptions]);

  React.useEffect(() => {
    if (!teacherName && currentUser?.full_name) setTeacherName(currentUser.full_name);
  }, [teacherName, currentUser?.full_name]);

  const openNewCw = () => {
    setEditingCw(null);
    setEntryDate(new Date().toISOString().slice(0, 10));
    setPeriodLabel('Period 1');
    setClassLabel(cwClassFilter || classOptions[0]?.value || '');
    setSubjectName(subjectOptions[0]?.value || '');
    setTeacherName(currentUser?.full_name || '');
    setTopicCovered('');
    setCwSummary('');
    setHwNote('');
    setCwRemarks('');
    setCwStatus('Completed');
    setIsCwDrawerOpen(true);
  };

  const openEditCw = (row: DailyClassWorkRow) => {
    setEditingCw(row);
    setEntryDate(row.entry_date);
    setPeriodLabel(row.period_label || 'Period 1');
    setClassLabel(row.class_section_label);
    setSubjectName(row.subject_name);
    setTeacherName(row.teacher_name || currentUser?.full_name || '');
    setTopicCovered(row.topic_covered);
    setCwSummary(row.classwork_summary || '');
    setHwNote(row.homework_note || '');
    setCwRemarks(row.remarks || '');
    setCwStatus(row.completion_status);
    setIsCwDrawerOpen(true);
  };

  const classWorkQuery = useQuery({
    queryKey: ['teaching', 'class-work', dateFrom, dateTo, cwClassFilter, cwStatusFilter],
    enabled: mode === 'classwork',
    queryFn: async ({ signal }) => {
      const p = new URLSearchParams({ page_size: '100' });
      if (dateFrom) p.set('date_from', dateFrom);
      if (dateTo) p.set('date_to', dateTo);
      if (cwClassFilter) p.set('class_section', cwClassFilter);
      if (cwStatusFilter) p.set('status', cwStatusFilter);
      return extractApiList<DailyClassWorkRow>(
        await apiClient.get(`/api/v1/teaching/class-work/?${p.toString()}`, { signal }),
      );
    },
  });

  const saveCwMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        entry_date: entryDate,
        period_label: periodLabel.trim() || 'Period 1',
        class_section_label: classLabel.trim(),
        subject_name: subjectName.trim(),
        teacher_name: teacherName.trim() || currentUser?.full_name || 'Faculty',
        topic_covered: topicCovered.trim(),
        classwork_summary: cwSummary.trim(),
        homework_note: hwNote.trim(),
        completion_status: cwStatus,
        remarks: cwRemarks.trim(),
      };
      if (editingCw) {
        return apiClient.patch(`/api/v1/teaching/class-work/${editingCw.id}/`, payload);
      }
      return apiClient.post('/api/v1/teaching/class-work/', payload);
    },
    onSuccess: () => {
      showToast({
        type: 'success',
        title: editingCw
          ? tr('Class-work entry updated.', 'क्लास-वर्क प्रविष्टि अपडेट हुई।')
          : tr('Class-work entry recorded.', 'क्लास-वर्क प्रविष्टि दर्ज की गई।'),
      });
      setIsCwDrawerOpen(false);
      setEditingCw(null);
      qc.invalidateQueries({ queryKey: ['teaching', 'class-work'] });
    },
    onError: (err: any) => {
      showToast({
        type: 'error',
        title:
          err?.response?.data?.message ||
          err?.message ||
          tr('Failed to save class-work entry.', 'क्लास-वर्क सहेजने में विफल।'),
      });
    },
  });

  const updateCwStatusMutation = useMutation({
    mutationFn: async ({ id, completion_status }: { id: string; completion_status: DailyClassWorkRow['completion_status'] }) =>
      apiClient.patch(`/api/v1/teaching/class-work/${id}/`, { completion_status }),
    onSuccess: () => {
      showToast({ type: 'success', title: tr('Status updated.', 'स्थिति अपडेट हुई।') });
      qc.invalidateQueries({ queryKey: ['teaching', 'class-work'] });
    },
    onError: (err: any) => {
      showToast({
        type: 'error',
        title: err?.response?.data?.message || err?.message || tr('Update failed.', 'अपडेट विफल रहा।'),
      });
    },
  });

  const deleteCwMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/api/v1/teaching/class-work/${id}/`),
    onSuccess: () => {
      showToast({ type: 'success', title: tr('Entry removed.', 'प्रविष्टि हटाई गई।') });
      setDeleteCwTarget(null);
      qc.invalidateQueries({ queryKey: ['teaching', 'class-work'] });
    },
    onError: (err: any) => {
      showToast({
        type: 'error',
        title: err?.response?.data?.message || err?.message || tr('Failed to remove entry.', 'हटाने में विफल।'),
      });
    },
  });

  const handleExportCsv = async () => {
    try {
      const p = new URLSearchParams();
      if (dateFrom) p.set('date_from', dateFrom);
      if (dateTo) p.set('date_to', dateTo);
      if (cwClassFilter) p.set('class_section', cwClassFilter);
      if (cwStatusFilter) p.set('status', cwStatusFilter);
      const res = await apiClient.get(`/api/v1/teaching/class-work/export/?${p.toString()}`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'daily-classwork-register.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      showToast({ type: 'error', title: tr('CSV export failed.', 'CSV निर्यात विफल रहा।') });
    }
  };

  // ── Lesson Plan Field Master State ──
  const [fieldCode, setFieldCode] = React.useState('');
  const [fieldLabel, setFieldLabel] = React.useState('');
  const [fieldType, setFieldType] = React.useState<LessonPlanFieldRow['field_type']>('text');
  const [fieldOptionsCsv, setFieldOptionsCsv] = React.useState('');
  const [fieldRequired, setFieldRequired] = React.useState(false);

  const lpFieldsQuery = useQuery({
    queryKey: ['teaching', 'lesson-plan-fields'],
    enabled: mode === 'lp-fields',
    queryFn: async ({ signal }) =>
      extractApiList<LessonPlanFieldRow>(
        await apiClient.get('/api/v1/teaching/lesson-plan-fields/', { signal, params: { page_size: 100 } }),
      ),
  });

  const createFieldMutation = useMutation({
    mutationFn: async () =>
      apiClient.post('/api/v1/teaching/lesson-plan-fields/', {
        code: fieldCode.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_'),
        label: fieldLabel.trim(),
        field_type: fieldType,
        options_json:
          fieldType === 'select'
            ? fieldOptionsCsv
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean)
            : [],
        is_required: fieldRequired,
        is_active: true,
      }),
    onSuccess: () => {
      showToast({ type: 'success', title: tr('Lesson plan field added.', 'लेसन प्लान फ़ील्ड जोड़ा गया।') });
      setFieldCode('');
      setFieldLabel('');
      setFieldOptionsCsv('');
      setFieldRequired(false);
      qc.invalidateQueries({ queryKey: ['teaching', 'lesson-plan-fields'] });
      qc.invalidateQueries({ queryKey: ['teaching', 'lesson-plan-fields', 'active'] });
    },
    onError: (err: any) => {
      showToast({
        type: 'error',
        title:
          err?.response?.data?.message ||
          err?.message ||
          tr('Failed to create field.', 'फ़ील्ड बनाने में विफल।'),
      });
    },
  });

  const patchFieldMutation = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<LessonPlanFieldRow> }) =>
      apiClient.patch(`/api/v1/teaching/lesson-plan-fields/${id}/`, patch),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['teaching', 'lesson-plan-fields'] });
      qc.invalidateQueries({ queryKey: ['teaching', 'lesson-plan-fields', 'active'] });
    },
  });

  const deleteFieldMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/api/v1/teaching/lesson-plan-fields/${id}/`),
    onSuccess: () => {
      showToast({ type: 'success', title: tr('Field removed.', 'फ़ील्ड हटाया गया।') });
      qc.invalidateQueries({ queryKey: ['teaching', 'lesson-plan-fields'] });
      qc.invalidateQueries({ queryKey: ['teaching', 'lesson-plan-fields', 'active'] });
    },
    onError: (err: any) => {
      showToast({
        type: 'error',
        title: err?.response?.data?.message || err?.message || tr('Failed to remove field.', 'फ़ील्ड हटाने में विफल।'),
      });
    },
  });

  if (mode === 'lp-fields') {
    return (
      <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
        <div className="shrink-0 flex items-center gap-2 px-3 py-2 rounded-[4px] border border-cyan-200 bg-cyan-50/70 text-xs text-cyan-950">
          <Info className="h-4 w-4 shrink-0 text-cyan-700" />
          <span>
            {tr(
              'Active custom fields defined here automatically appear inside the Lesson Plans create/edit form and details view.',
              'यहाँ बनाए गए सक्रिय फ़ील्ड्स स्वतः पाठ योजना (Lesson Plans) फ़ॉर्म और विवरण कार्ड में दिखाई देंगे।',
            )}
          </span>
        </div>

        <VFCard className="flex-1 min-h-0 flex flex-col overflow-hidden" bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="p-2.5 border-b border-border bg-muted/20 space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-bold">{tr('Lesson Plan Field Master', 'लेसन प्लान फ़ील्ड मास्टर')}</h3>
              </div>
              <VFBadge variant="outline" className="text-[11px] rounded-[4px]">
                {(lpFieldsQuery.data || []).length} {tr('Fields', 'फ़ील्ड')}
              </VFBadge>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 items-center">
              <VFInput
                className="h-8"
                placeholder={tr('Label (e.g. Learning Outcome)', 'लेबल (उदा. सीखने का परिणाम)')}
                value={fieldLabel}
                onChange={(e) => {
                  const lbl = e.target.value;
                  setFieldLabel(lbl);
                  if (!fieldCode || fieldCode === fieldLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')) {
                    setFieldCode(lbl.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 32));
                  }
                }}
              />
              <VFInput
                className="h-8 font-mono text-xs"
                placeholder={tr('Code (auto-generated)', 'कोड')}
                value={fieldCode}
                onChange={(e) => setFieldCode(e.target.value)}
              />
              <VFSelect
                size="sm"
                value={fieldType}
                onChange={(e) => setFieldType(String(e.target.value) as LessonPlanFieldRow['field_type'])}
                options={[
                  { label: tr('Short Text', 'टेक्स्ट'), value: 'text' },
                  { label: tr('Long Text', 'विस्तृत टेक्स्ट'), value: 'textarea' },
                  { label: tr('Number', 'संख्या'), value: 'number' },
                  { label: tr('Date', 'तिथि'), value: 'date' },
                  { label: tr('Dropdown', 'चयन सूची'), value: 'select' },
                  { label: tr('Checkbox', 'चेकबॉक्स'), value: 'checkbox' },
                ]}
              />
              <VFInput
                className="h-8"
                placeholder={tr('Options (comma-sep for Dropdown)', 'विकल्प (कॉमा से अलग)')}
                value={fieldOptionsCsv}
                onChange={(e) => setFieldOptionsCsv(e.target.value)}
                disabled={fieldType !== 'select'}
              />
              <div className="flex items-center justify-between gap-2">
                <VFCheckbox
                  label={tr('Required', 'अनिवार्य')}
                  checked={fieldRequired}
                  onChange={(e) => setFieldRequired(e.target.checked)}
                />
                <VFButton
                  size="sm"
                  className="h-8 rounded-[4px]"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  disabled={!fieldCode.trim() || !fieldLabel.trim() || createFieldMutation.isPending}
                  onClick={() => createFieldMutation.mutate()}
                >
                  {tr('Add Field', 'जोड़ें')}
                </VFButton>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto">
            {lpFieldsQuery.isError ? (
              <div role="alert" className="p-4 flex items-center justify-between gap-2 text-xs text-destructive">
                <span>{tr('Could not load lesson plan fields.', 'लेसन प्लान फ़ील्ड लोड नहीं हो सके।')}</span>
                <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => void lpFieldsQuery.refetch()}>
                  {tr('Retry', 'पुनः प्रयास')}
                </VFButton>
              </div>
            ) : (lpFieldsQuery.data || []).length === 0 ? (
              <div className="p-6">
                <VFEmptyState
                  compact
                  icon={<Settings2 className="h-5 w-5" />}
                  title={tr('No custom lesson plan fields yet', 'अभी कोई अतिरिक्त फ़ील्ड नहीं')}
                  description={tr(
                    'Add fields like "Teaching Aids", "Assessment Method", or "Learning Outcome" above.',
                    'ऊपर से "शिक्षण सामग्री", "मूल्यांकन विधि" या "सीखने का परिणाम" जैसे फ़ील्ड जोड़ें।',
                  )}
                />
              </div>
            ) : (
              <VFDataTable<LessonPlanFieldRow>
                data={lpFieldsQuery.data || []}
                showSearch={false}
                showColumnToggle={false}
                columns={[
                  { accessorKey: 'label', header: tr('Label', 'लेबल'), cell: (r) => <span className="text-xs font-bold">{r.label}</span> },
                  { accessorKey: 'code', header: tr('Code', 'कोड'), cell: (r) => <span className="font-mono text-xs text-muted-foreground">{r.code}</span> },
                  { accessorKey: 'field_type', header: tr('Type', 'प्रकार'), cell: (r) => <VFBadge variant="outline" className="text-[11px] rounded-[2px]">{r.field_type}</VFBadge> },
                  {
                    accessorKey: 'is_required',
                    header: tr('Required', 'अनिवार्य'),
                    cell: (r) => (
                      <button
                        type="button"
                        onClick={() => patchFieldMutation.mutate({ id: r.id, patch: { is_required: !r.is_required } })}
                        className="text-xs font-semibold cursor-pointer"
                      >
                        <VFBadge variant={r.is_required ? 'warning' : 'outline'} className="text-[10px]">
                          {r.is_required ? tr('Yes', 'हाँ') : tr('No', 'नहीं')}
                        </VFBadge>
                      </button>
                    ),
                  },
                  {
                    accessorKey: 'is_active',
                    header: tr('Active', 'सक्रिय'),
                    cell: (r) => (
                      <button
                        type="button"
                        onClick={() => patchFieldMutation.mutate({ id: r.id, patch: { is_active: !r.is_active } })}
                        className="text-xs font-semibold cursor-pointer"
                      >
                        <VFBadge variant={r.is_active ? 'success' : 'outline'} className="text-[10px]">
                          {r.is_active ? tr('Active', 'सक्रिय') : tr('Hidden', 'छिपा')}
                        </VFBadge>
                      </button>
                    ),
                  },
                  {
                    accessorKey: 'actions',
                    header: '',
                    sortable: false,
                    cell: (r) => (
                      <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteFieldMutation.mutate(r.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </VFButton>
                    ),
                  },
                ]}
              />
            )}
          </div>
        </VFCard>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      <VFCard className="flex-1 min-h-0 flex flex-col overflow-hidden" bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Clean Single Filter & Action Bar */}
        <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between flex-wrap gap-2 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-36">
              <VFDatePicker size="sm" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div className="w-36">
              <VFDatePicker size="sm" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
            <div className="w-36">
              <VFSelect
                size="sm"
                value={cwClassFilter}
                onChange={(e) => setCwClassFilter(String(e.target.value))}
                options={[{ label: tr('All Classes', 'सभी कक्षाएँ'), value: '' }, ...classOptions]}
              />
            </div>
            <div className="w-32">
              <VFSelect
                size="sm"
                value={cwStatusFilter}
                onChange={(e) => setCwStatusFilter(String(e.target.value))}
                options={[{ label: tr('All Status', 'सभी स्थिति'), value: '' }, ...STATUS_OPTIONS(tr)]}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 rounded-[4px]"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={handleExportCsv}
            >
              {tr('Export CSV', 'CSV निर्यात')}
            </VFButton>
            <VFButton
              size="sm"
              className="h-8 rounded-[4px] font-bold"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={openNewCw}
            >
              {tr('Log Class-Work', 'क्लास-वर्क दर्ज करें')}
            </VFButton>
          </div>
        </div>

        {/* Full-Height Register Table */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {classWorkQuery.isError ? (
            <div role="alert" className="p-4 flex items-center justify-between gap-2 text-xs text-destructive">
              <span>{tr('Could not load class-work register.', 'क्लास-वर्क रजिस्टर लोड नहीं हो सका।')}</span>
              <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => void classWorkQuery.refetch()}>
                {tr('Retry', 'पुनः प्रयास')}
              </VFButton>
            </div>
          ) : (classWorkQuery.data || []).length === 0 ? (
            <div className="p-8">
              <VFEmptyState
                compact
                icon={<FileSpreadsheet className="h-5 w-5" />}
                title={tr('No class-work entries yet', 'अभी कोई क्लास-वर्क प्रविष्टि नहीं')}
                description={tr('Click "Log Class-Work" to record today’s period work, summary, and homework note.', 'आज का पीरियड कार्य दर्ज करने के लिए "क्लास-वर्क दर्ज करें" पर क्लिक करें।')}
                primaryAction={{ label: tr('Log Class-Work', 'क्लास-वर्क दर्ज करें'), onClick: openNewCw }}
              />
            </div>
          ) : (
            <VFDataTable<DailyClassWorkRow>
              data={classWorkQuery.data || []}
              showSearch={false}
              showColumnToggle={false}
              columns={[
                { accessorKey: 'entry_date', header: tr('Date', 'दिनांक'), cell: (r) => <span className="font-mono text-xs whitespace-nowrap">{r.entry_date}</span> },
                { accessorKey: 'period_label', header: tr('Period', 'पीरियड'), cell: (r) => <span className="text-xs font-medium whitespace-nowrap">{r.period_label || '—'}</span> },
                { accessorKey: 'class_section_label', header: tr('Class', 'कक्षा'), cell: (r) => <VFBadge variant="outline" className="text-[11px] rounded-[3px]">{splitClassSection(r.class_section_label).className}</VFBadge> },
                { accessorKey: 'section', header: tr('Section', 'सेक्शन'), cell: (r) => <span className="text-xs text-muted-foreground">{splitClassSection(r.class_section_label).section}</span> },
                { accessorKey: 'subject_name', header: tr('Subject', 'विषय'), cell: (r) => <span className="text-xs font-medium">{r.subject_name}</span> },
                {
                  accessorKey: 'topic_covered',
                  header: tr('Topic Covered', 'पढ़ाया गया विषय'),
                  cell: (r) => <span className="text-xs font-bold text-foreground max-w-[200px] truncate block" title={r.topic_covered}>{r.topic_covered}</span>,
                },
                {
                  accessorKey: 'classwork_summary',
                  header: tr('Classwork Summary', 'सारांश'),
                  cell: (r) => <span className="text-xs text-muted-foreground max-w-[200px] truncate block" title={r.classwork_summary}>{r.classwork_summary || '—'}</span>,
                },
                {
                  accessorKey: 'homework_note',
                  header: tr('Homework Note', 'होमवर्क'),
                  cell: (r) => <span className="text-xs text-slate-700 max-w-[180px] truncate block" title={r.homework_note}>{r.homework_note || '—'}</span>,
                },
                {
                  accessorKey: 'completion_status',
                  header: tr('Status', 'स्थिति'),
                  cell: (r) => (
                    <VFSelect
                      size="sm"
                      value={r.completion_status}
                      wrapperClassName="w-28"
                      onChange={(e) =>
                        updateCwStatusMutation.mutate({
                          id: r.id,
                          completion_status: String(e.target.value) as DailyClassWorkRow['completion_status'],
                        })
                      }
                      options={STATUS_OPTIONS(tr)}
                    />
                  ),
                },
                {
                  accessorKey: 'actions',
                  header: tr('Action', 'कार्य'),
                  sortable: false,
                  cell: (r) => (
                    <div className="flex items-center gap-1">
                      <VFButton size="sm" variant="ghost" className="h-7 px-2" onClick={() => openEditCw(r)} title={tr('Edit', 'एडिट')}>
                        <Pencil className="h-3.5 w-3.5 text-slate-700" />
                      </VFButton>
                      <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => setDeleteCwTarget(r)} title={tr('Delete', 'हटाएँ')}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </VFButton>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </div>
      </VFCard>

      {/* Log / Edit Class-Work Drawer */}
      <VFDrawer
        isOpen={isCwDrawerOpen}
        onClose={() => {
          setIsCwDrawerOpen(false);
          setEditingCw(null);
        }}
        title={editingCw ? tr('Edit Class-Work Entry', 'क्लास-वर्क एडिट करें') : tr('Log Daily Class-Work', 'दैनिक क्लास-वर्क दर्ज करें')}
        description={tr('Record what was completed during this period along with homework follow-up.', 'इस पीरियड में पूरा हुआ कार्य व होमवर्क नोट दर्ज करें।')}
        className="max-w-md"
        bodyClassName="p-3 space-y-3"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton size="sm" variant="outline" onClick={() => setIsCwDrawerOpen(false)}>
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              className="font-bold"
              isLoading={saveCwMutation.isPending}
              disabled={!classLabel.trim() || !subjectName.trim() || !topicCovered.trim()}
              onClick={() => saveCwMutation.mutate()}
            >
              {editingCw ? tr('Update Entry', 'अपडेट करें') : tr('Save Entry', 'दर्ज करें')}
            </VFButton>
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-2.5">
          <VFDatePicker label={tr('Date', 'दिनांक')} value={entryDate} onChange={(e) => setEntryDate(e.target.value)} />
          <VFSelect
            label={tr('Period', 'पीरियड')}
            value={periodLabel}
            onChange={(e) => setPeriodLabel(String(e.target.value))}
            options={PERIOD_OPTIONS}
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {classOptions.length > 0 ? (
            <VFSelect label={tr('Class *', 'कक्षा *')} value={classLabel} onChange={(e) => setClassLabel(String(e.target.value))} options={classOptions} />
          ) : (
            <VFInput label={tr('Class *', 'कक्षा *')} value={classLabel} onChange={(e) => setClassLabel(e.target.value)} placeholder="Class 10-A" />
          )}
          {subjectOptions.length > 0 ? (
            <VFSelect label={tr('Subject *', 'विषय *')} value={subjectName} onChange={(e) => setSubjectName(String(e.target.value))} options={subjectOptions} />
          ) : (
            <VFInput label={tr('Subject *', 'विषय *')} value={subjectName} onChange={(e) => setSubjectName(e.target.value)} placeholder="Mathematics" />
          )}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <VFInput label={tr('Teacher', 'शिक्षक')} value={teacherName} onChange={(e) => setTeacherName(e.target.value)} />
          <VFSelect
            label={tr('Status', 'स्थिति')}
            value={cwStatus}
            onChange={(e) => setCwStatus(String(e.target.value) as DailyClassWorkRow['completion_status'])}
            options={STATUS_OPTIONS(tr)}
          />
        </div>
        <VFInput label={tr('Topic Covered *', 'पढ़ाया गया विषय *')} value={topicCovered} onChange={(e) => setTopicCovered(e.target.value)} placeholder="e.g. Quadratic Formula Derivation" />
        <VFTextarea label={tr('Classwork Summary', 'क्लासवर्क सारांश')} rows={3} value={cwSummary} onChange={(e) => setCwSummary(e.target.value)} placeholder={tr('Exercises or board work done in class…', 'कक्षा में कराए गए अभ्यास…')} />
        <VFInput label={tr('Homework Note', 'होमवर्क नोट')} value={hwNote} onChange={(e) => setHwNote(e.target.value)} placeholder="e.g. Ex 4.3 Q1–Q5" />
        <VFInput label={tr('Remarks', 'टिप्पणी')} value={cwRemarks} onChange={(e) => setCwRemarks(e.target.value)} placeholder={tr('Optional note…', 'वैकल्पिक टिप्पणी…')} />
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(deleteCwTarget)}
        onClose={() => setDeleteCwTarget(null)}
        onConfirm={() => deleteCwTarget && deleteCwMutation.mutate(deleteCwTarget.id)}
        title={tr('Remove Class-Work Entry?', 'क्लास-वर्क प्रविष्टि हटाएँ?')}
        description={deleteCwTarget ? `"${deleteCwTarget.topic_covered}" (${deleteCwTarget.entry_date})` : ''}
        confirmLabel={tr('Remove', 'हटाएँ')}
        variant="danger"
        isLoading={deleteCwMutation.isPending}
      />
    </div>
  );
}
