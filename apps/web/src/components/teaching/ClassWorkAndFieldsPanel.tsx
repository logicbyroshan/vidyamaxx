import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFDataTable,
  VFDatePicker,
  VFEmptyState,
  VFInput,
  VFSelect,
} from '@vidyafloww/ui';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { Download, FileSpreadsheet, Plus, Settings2, Trash2 } from 'lucide-react';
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
  field_type: 'text' | 'textarea' | 'number' | 'select' | 'checkbox';
  options_json: string[];
  is_required: boolean;
  sort_order: number;
  is_active: boolean;
}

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

  // ── Daily Class-Work Register ──
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [cwClassFilter, setCwClassFilter] = React.useState('');
  const [cwStatusFilter, setCwStatusFilter] = React.useState('');

  const [entryDate, setEntryDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [periodLabel, setPeriodLabel] = React.useState('Period 1');
  const [classLabel, setClassLabel] = React.useState(() => classOptions[0]?.value || '');
  const [subjectName, setSubjectName] = React.useState(() => subjectOptions[0]?.value || '');
  const [teacherName, setTeacherName] = React.useState(() => currentUser?.full_name || '');
  const [topicCovered, setTopicCovered] = React.useState('');
  const [cwSummary, setCwSummary] = React.useState('');
  const [hwNote, setHwNote] = React.useState('');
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

  const classWorkQuery = useQuery({
    queryKey: ['teaching', 'class-work', dateFrom, dateTo, cwClassFilter, cwStatusFilter],
    enabled: mode === 'classwork',
    queryFn: async () => {
      const p = new URLSearchParams();
      if (dateFrom) p.set('date_from', dateFrom);
      if (dateTo) p.set('date_to', dateTo);
      if (cwClassFilter) p.set('class_section', cwClassFilter);
      if (cwStatusFilter) p.set('status', cwStatusFilter);
      return extractApiList<DailyClassWorkRow>(await apiClient.get(`/api/v1/teaching/class-work/?${p.toString()}`));
    },
  });

  const createCwMutation = useMutation({
    mutationFn: async () =>
      apiClient.post('/api/v1/teaching/class-work/', {
        entry_date: entryDate,
        period_label: periodLabel.trim(),
        class_section_label: classLabel.trim(),
        subject_name: subjectName.trim(),
        teacher_name: teacherName.trim(),
        topic_covered: topicCovered.trim(),
        classwork_summary: cwSummary.trim(),
        homework_note: hwNote.trim(),
        completion_status: cwStatus,
      }),
    onSuccess: () => {
      toast.success(tr('Class-work entry recorded.', 'क्लास-वर्क प्रविष्टि दर्ज की गई।'));
      setTopicCovered('');
      setCwSummary('');
      setHwNote('');
      qc.invalidateQueries({ queryKey: ['teaching', 'class-work'] });
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          tr('Failed to save class-work entry.', 'क्लास-वर्क सहेजने में विफल।')
      );
    },
  });

  const updateCwStatusMutation = useMutation({
    mutationFn: async ({ id, completion_status }: { id: string; completion_status: DailyClassWorkRow['completion_status'] }) =>
      apiClient.patch(`/api/v1/teaching/class-work/${id}/`, { completion_status }),
    onSuccess: () => {
      toast.success(tr('Status updated.', 'स्थिति अपडेट हुई।'));
      qc.invalidateQueries({ queryKey: ['teaching', 'class-work'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || err?.message || tr('Update failed.', 'अपडेट विफल रहा।'));
    },
  });

  const deleteCwMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/api/v1/teaching/class-work/${id}/`),
    onSuccess: () => {
      toast.success(tr('Entry removed.', 'प्रविष्टि हटाई गई।'));
      qc.invalidateQueries({ queryKey: ['teaching', 'class-work'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || err?.message || tr('Failed to remove entry.', 'हटाने में विफल।'));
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
      toast.error(tr('CSV export failed.', 'CSV निर्यात विफल रहा।'));
    }
  };

  // ── Lesson Plan Field Master ──
  const [fieldCode, setFieldCode] = React.useState('');
  const [fieldLabel, setFieldLabel] = React.useState('');
  const [fieldType, setFieldType] = React.useState<'text' | 'textarea' | 'number' | 'select' | 'checkbox'>('text');
  const [fieldOptionsCsv, setFieldOptionsCsv] = React.useState('');
  const [fieldRequired, setFieldRequired] = React.useState(false);

  const lpFieldsQuery = useQuery({
    queryKey: ['teaching', 'lesson-plan-fields'],
    enabled: mode === 'lp-fields',
    queryFn: async () =>
      extractApiList<LessonPlanFieldRow>(await apiClient.get('/api/v1/teaching/lesson-plan-fields/')),
  });

  const createFieldMutation = useMutation({
    mutationFn: async () =>
      apiClient.post('/api/v1/teaching/lesson-plan-fields/', {
        code: fieldCode.trim().toLowerCase().replace(/\s+/g, '_'),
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
      }),
    onSuccess: () => {
      toast.success(tr('Lesson plan field added.', 'लेसन प्लान फ़ील्ड जोड़ा गया।'));
      setFieldCode('');
      setFieldLabel('');
      setFieldOptionsCsv('');
      setFieldRequired(false);
      qc.invalidateQueries({ queryKey: ['teaching', 'lesson-plan-fields'] });
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          tr('Failed to create field.', 'फ़ील्ड बनाने में विफल।')
      );
    },
  });

  const deleteFieldMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/api/v1/teaching/lesson-plan-fields/${id}/`),
    onSuccess: () => {
      toast.success(tr('Field removed.', 'फ़ील्ड हटाया गया।'));
      qc.invalidateQueries({ queryKey: ['teaching', 'lesson-plan-fields'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || err?.message || tr('Failed to remove field.', 'फ़ील्ड हटाने में विफल।'));
    },
  });

  if (mode === 'lp-fields') {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2 pb-1">
        <VFCard bodyClassName="p-2 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-bold">{tr('Lesson Plan Field Master', 'लेसन प्लान फ़ील्ड मास्टर')}</h3>
            </div>
            <VFBadge variant="outline" className="text-[11px] rounded-[4px]">
              {(lpFieldsQuery.data || []).length} {tr('Fields', 'फ़ील्ड')}
            </VFBadge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <VFInput
              className="h-8"
              placeholder={tr('Code (e.g. learning_outcome)', 'कोड')}
              value={fieldCode}
              onChange={(e) => setFieldCode(e.target.value)}
            />
            <VFInput
              className="h-8"
              placeholder={tr('Label (e.g. Learning Outcome)', 'लेबल')}
              value={fieldLabel}
              onChange={(e) => setFieldLabel(e.target.value)}
            />
            <VFSelect
              size="sm"
              value={fieldType}
              onChange={(e) => setFieldType(String(e.target.value) as LessonPlanFieldRow['field_type'])}
              options={[
                { label: tr('Text', 'टेक्स्ट'), value: 'text' },
                { label: tr('Textarea', 'विस्तृत टेक्स्ट'), value: 'textarea' },
                { label: tr('Number', 'संख्या'), value: 'number' },
                { label: tr('Select', 'चयन सूची'), value: 'select' },
                { label: tr('Checkbox', 'चेकबॉक्स'), value: 'checkbox' },
              ]}
            />
            <VFInput
              className="h-8"
              placeholder={tr('Options (comma-sep for Select)', 'विकल्प (कॉमा से अलग)')}
              value={fieldOptionsCsv}
              onChange={(e) => setFieldOptionsCsv(e.target.value)}
              disabled={fieldType !== 'select'}
            />
            <div className="flex items-center justify-between gap-2">
              <VFCheckbox
                label={tr('Req', 'अनिवार्य')}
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
          <VFDataTable<LessonPlanFieldRow>
            data={lpFieldsQuery.data || []}
            showSearch={false}
            showColumnToggle={false}
            columns={[
              { accessorKey: 'code', header: tr('Code', 'कोड'), cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
              { accessorKey: 'label', header: tr('Label', 'लेबल'), cell: (r) => <span className="text-xs font-medium">{r.label}</span> },
              { accessorKey: 'field_type', header: tr('Type', 'प्रकार'), cell: (r) => <VFBadge variant="outline" className="text-[11px] rounded-[2px]">{r.field_type}</VFBadge> },
              { accessorKey: 'is_required', header: tr('Required', 'अनिवार्य'), cell: (r) => <span className="text-xs">{r.is_required ? tr('Yes', 'हाँ') : tr('No', 'नहीं')}</span> },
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
        </VFCard>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2 pb-1">
      <VFCard bodyClassName="p-2 space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-bold">{tr('Daily Class-Work Register & Report', 'दैनिक क्लास-वर्क रजिस्टर व रिपोर्ट')}</h3>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <VFDatePicker size="sm" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-36" />
            <VFDatePicker size="sm" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-36" />
            <VFSelect
              size="sm"
              value={cwClassFilter}
              onChange={(e) => setCwClassFilter(String(e.target.value))}
              options={[{ label: tr('All Classes', 'सभी कक्षाएँ'), value: '' }, ...classOptions]}
              wrapperClassName="w-36"
            />
            <VFSelect
              size="sm"
              value={cwStatusFilter}
              onChange={(e) => setCwStatusFilter(String(e.target.value))}
              options={[
                { label: tr('All Statuses', 'सभी स्थिति'), value: '' },
                { label: tr('Completed', 'पूर्ण'), value: 'Completed' },
                { label: tr('In Progress', 'प्रगति पर'), value: 'In Progress' },
                { label: tr('Pending', 'लंबित'), value: 'Pending' },
                { label: tr('Deferred', 'स्थगित'), value: 'Deferred' },
              ]}
              wrapperClassName="w-32"
            />
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 rounded-[4px]"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={handleExportCsv}
            >
              {tr('Export CSV', 'CSV निर्यात')}
            </VFButton>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1 border-t border-border/60">
          <VFDatePicker size="sm" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} />
          <VFInput className="h-8" placeholder={tr('Period (e.g. Period 2)', 'पीरियड')} value={periodLabel} onChange={(e) => setPeriodLabel(e.target.value)} />
          {classOptions.length > 0 ? (
            <VFSelect
              size="sm"
              value={classLabel}
              onChange={(e) => setClassLabel(String(e.target.value))}
              options={classOptions}
            />
          ) : (
            <VFInput className="h-8" placeholder={tr('Class-Section (e.g. Class 10-A) *', 'कक्षा-सेक्शन *')} value={classLabel} onChange={(e) => setClassLabel(e.target.value)} />
          )}
          {subjectOptions.length > 0 ? (
            <VFSelect
              size="sm"
              value={subjectName}
              onChange={(e) => setSubjectName(String(e.target.value))}
              options={subjectOptions}
            />
          ) : (
            <VFInput className="h-8" placeholder={tr('Subject *', 'विषय *')} value={subjectName} onChange={(e) => setSubjectName(e.target.value)} />
          )}
          <VFInput className="h-8" placeholder={tr('Teacher Name', 'शिक्षक का नाम')} value={teacherName} onChange={(e) => setTeacherName(e.target.value)} />
          <VFInput className="h-8" placeholder={tr('Topic Covered *', 'पढ़ाया गया विषय *')} value={topicCovered} onChange={(e) => setTopicCovered(e.target.value)} />
          <VFInput className="h-8" placeholder={tr('Classwork Summary', 'क्लासवर्क सारांश')} value={cwSummary} onChange={(e) => setCwSummary(e.target.value)} />
          <div className="flex gap-2">
            <VFSelect
              size="sm"
              value={cwStatus}
              onChange={(e) => setCwStatus(String(e.target.value) as DailyClassWorkRow['completion_status'])}
              options={[
                { label: tr('Completed', 'पूर्ण'), value: 'Completed' },
                { label: tr('In Progress', 'प्रगति पर'), value: 'In Progress' },
                { label: tr('Pending', 'लंबित'), value: 'Pending' },
                { label: tr('Deferred', 'स्थगित'), value: 'Deferred' },
              ]}
              wrapperClassName="w-28"
            />
            <VFButton
              size="sm"
              className="h-8 rounded-[4px] flex-1"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              disabled={!classLabel.trim() || !subjectName.trim() || !topicCovered.trim() || createCwMutation.isPending}
              onClick={() => createCwMutation.mutate()}
            >
              {tr('Log Entry', 'दर्ज करें')}
            </VFButton>
          </div>
        </div>

        {(classWorkQuery.data || []).length === 0 ? (
          <VFEmptyState
            compact
            icon={<FileSpreadsheet className="h-5 w-5" />}
            title={tr('No class-work entries yet', 'अभी कोई क्लास-वर्क प्रविष्टि नहीं')}
            description={tr('Log daily period class-work above or adjust your filters.', 'ऊपर दैनिक क्लास-वर्क दर्ज करें या फ़िल्टर बदलें।')}
          />
        ) : (
          <VFDataTable<DailyClassWorkRow>
            data={classWorkQuery.data || []}
            showSearch={false}
            showColumnToggle={false}
            columns={[
              { accessorKey: 'entry_date', header: tr('Date', 'दिनांक'), cell: (r) => <span className="font-mono text-xs">{r.entry_date}</span> },
              { accessorKey: 'period_label', header: tr('Period', 'पीरियड'), cell: (r) => <span className="text-xs">{r.period_label || '—'}</span> },
              { accessorKey: 'class_section_label', header: tr('Class', 'कक्षा'), cell: (r) => <span className="text-xs font-medium">{r.class_section_label}</span> },
              { accessorKey: 'subject_name', header: tr('Subject', 'विषय'), cell: (r) => <span className="text-xs">{r.subject_name}</span> },
              { accessorKey: 'topic_covered', header: tr('Topic', 'विषयवस्तु'), cell: (r) => <span className="text-xs font-semibold">{r.topic_covered}</span> },
              { accessorKey: 'teacher_name', header: tr('Teacher', 'शिक्षक'), cell: (r) => <span className="text-xs text-muted-foreground">{r.teacher_name || '—'}</span> },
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
                    options={[
                      { label: tr('Completed', 'पूर्ण'), value: 'Completed' },
                      { label: tr('In Progress', 'प्रगति पर'), value: 'In Progress' },
                      { label: tr('Pending', 'लंबित'), value: 'Pending' },
                      { label: tr('Deferred', 'स्थगित'), value: 'Deferred' },
                    ]}
                  />
                ),
              },
              {
                accessorKey: 'actions',
                header: '',
                sortable: false,
                cell: (r) => (
                  <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteCwMutation.mutate(r.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </VFButton>
                ),
              },
            ]}
          />
        )}
      </VFCard>
    </div>
  );
}
