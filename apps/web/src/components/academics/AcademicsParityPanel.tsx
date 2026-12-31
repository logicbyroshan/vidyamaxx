import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFDataTable,
  VFEmptyState,
  VFInput,
  VFSelect,
} from '@vidyafloww/ui';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { Layers, ListChecks, Plus, RefreshCw, Trash2, Users } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { showToast } from '../../layouts/ToastContainer';
import { confirmAction } from '../../lib/actionModal';

interface SubjectGroupRow {
  id: string;
  code: string;
  name: string;
  stream?: string | null;
  stream_name?: string;
  description?: string;
  sort_order: number;
  is_active: boolean;
}

interface StreamOption {
  id: string;
  code: string;
  name: string;
}

interface SubjectOption {
  id: string;
  code: string;
  name: string;
  is_elective: boolean;
}

interface GradeClassOption {
  id: string;
  code: string;
  name: string;
}

interface SectionOption {
  id: string;
  name: string;
  grade_class: string;
}

interface SessionOption {
  id: string;
  code: string;
  name: string;
  is_current?: boolean;
}

interface StudentOption {
  id: string;
  admission_number: string;
  full_name: string;
  class_section_label: string;
  current_roll_number?: string;
}

interface OptionalSubjectRow {
  id: string;
  student: string;
  student_name: string;
  admission_number: string;
  class_section_label: string;
  subject: string;
  subject_code: string;
  subject_name: string;
  subject_group_name?: string;
  session_name?: string;
  notes?: string;
}

interface RollPreviewRow {
  student_id: string;
  admission_number: string;
  full_name: string;
  class_section_label: string;
  old_roll_number: string;
  new_roll_number: string;
}

export function AcademicsParityPanel({ mode }: { mode: 'masters' | 'optional' }) {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const qc = useQueryClient();

  const classesQuery = useQuery({
    queryKey: ['academics', 'classes'],
    queryFn: async () => extractApiList<GradeClassOption>(await apiClient.get('/api/v1/academics/classes/')),
  });
  const sectionsQuery = useQuery({
    queryKey: ['academics', 'sections'],
    queryFn: async () => extractApiList<SectionOption>(await apiClient.get('/api/v1/academics/sections/')),
  });
  const sessionsQuery = useQuery({
    queryKey: ['academics', 'sessions'],
    queryFn: async () => extractApiList<SessionOption>(await apiClient.get('/api/v1/academics/sessions/')),
  });
  const streamsQuery = useQuery({
    queryKey: ['academics', 'streams'],
    queryFn: async () => extractApiList<StreamOption>(await apiClient.get('/api/v1/academics/streams/')),
  });
  const subjectGroupsQuery = useQuery({
    queryKey: ['academics', 'subject-groups'],
    queryFn: async () => extractApiList<SubjectGroupRow>(await apiClient.get('/api/v1/academics/subject-groups/')),
  });

  // ── Masters Mode: Subject Groups + Bulk Roll-Number Generation ──
  const [groupCode, setGroupCode] = React.useState('');
  const [groupName, setGroupName] = React.useState('');
  const [groupStream, setGroupStream] = React.useState('');
  const [groupDesc, setGroupDesc] = React.useState('');

  const createGroupMutation = useMutation({
    mutationFn: async () =>
      apiClient.post('/api/v1/academics/subject-groups/', {
        code: groupCode.trim().toUpperCase(),
        name: groupName.trim(),
        stream: groupStream || null,
        description: groupDesc.trim(),
      }),
    onSuccess: () => {
      showToast({ type: 'success', title: tr('Subject group created.', 'सब्जेक्ट ग्रुप बनाया गया।') });
      setGroupCode('');
      setGroupName('');
      setGroupDesc('');
      qc.invalidateQueries({ queryKey: ['academics', 'subject-groups'] });
    },
    onError: (err: any) => {
      showToast({
        type: 'error',
        title: tr('Create Failed', 'बनाने में विफल'),
        description: err?.response?.data?.message || tr('Failed to create subject group.', 'सब्जेक्ट ग्रुप बनाने में विफल।'),
      });
    },
  });

  const deleteGroupMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/api/v1/academics/subject-groups/${id}/`),
    onSuccess: () => {
      showToast({ type: 'success', title: tr('Subject group removed.', 'सब्जेक्ट ग्रुप हटाया गया।') });
      qc.invalidateQueries({ queryKey: ['academics', 'subject-groups'] });
    },
    onError: (err: any) => {
      showToast({
        type: 'error',
        title: tr('Remove Failed', 'हटाने में विफल'),
        description: err?.response?.data?.message || tr('Failed to remove subject group.', 'सब्जेक्ट ग्रुप हटाने में विफल।'),
      });
    },
  });

  const [rollClassId, setRollClassId] = React.useState('');
  const [rollSectionId, setRollSectionId] = React.useState('');
  const [rollSessionId, setRollSessionId] = React.useState('');
  const [rollSortBy, setRollSortBy] = React.useState<'name' | 'admission_number' | 'existing'>('name');
  const [rollPrefix, setRollPrefix] = React.useState('');
  const [rollStart, setRollStart] = React.useState('1');
  const [rollPadding, setRollPadding] = React.useState('2');
  const [rollPerSection, setRollPerSection] = React.useState(true);
  const [rollPreview, setRollPreview] = React.useState<RollPreviewRow[] | null>(null);
  const [rollCommitted, setRollCommitted] = React.useState(false);

  const clearRollPreview = () => {
    setRollPreview(null);
    setRollCommitted(false);
  };

  const rollGenerateMutation = useMutation({
    mutationFn: async (dryRun: boolean) => {
      const res = await apiClient.post('/api/v1/students/roll-numbers/generate/', {
        academic_session_id: rollSessionId || null,
        grade_class_id: rollClassId || null,
        section_id: rollSectionId || null,
        sort_by: rollSortBy,
        prefix: rollPrefix.trim(),
        start: Number(rollStart) || 1,
        padding: Number(rollPadding) || 0,
        per_section: rollPerSection,
        dry_run: dryRun,
      });
      return { dryRun, data: res.data };
    },
    onSuccess: ({ dryRun, data }) => {
      const rows = (data?.results || data?.preview || data?.data?.results || []) as RollPreviewRow[];
      setRollPreview(rows);
      setRollCommitted(!dryRun);
      if (dryRun) {
        showToast({
          type: 'info',
          title: tr(`Preview ready for ${rows.length} student(s). Review before confirming.`, `${rows.length} छात्रों का पूर्वावलोकन तैयार है।`),
        });
      } else {
        showToast({
          type: 'success',
          title: tr(`Generated roll numbers for ${data?.updated_count ?? rows.length} student(s).`, `${data?.updated_count ?? rows.length} छात्रों के रोल नंबर जनरेट किए गए।`),
        });
      }
    },
    onError: (err: any) => {
      showToast({
        type: 'error',
        title: tr('Generation Failed', 'जनरेशन विफल'),
        description: err?.response?.data?.message || tr('Roll number generation failed.', 'रोल नंबर जनरेट करने में विफल।'),
      });
    },
  });

  // ── Optional Subjects Mode: Allotment + Report ──
  const [filterClassId, setFilterClassId] = React.useState('');
  const [selectedSessionId, setSelectedSessionId] = React.useState('');
  const [selectedGroupId, setSelectedGroupId] = React.useState('');
  const [selectedStudentIds, setSelectedStudentIds] = React.useState<string[]>([]);
  const [selectedSubjectIds, setSelectedSubjectIds] = React.useState<string[]>([]);
  const [allotmentNotes, setAllotmentNotes] = React.useState('');

  const subjectsQuery = useQuery({
    queryKey: ['academics', 'subjects-master'],
    enabled: mode === 'optional',
    queryFn: async () => extractApiList<SubjectOption>(await apiClient.get('/api/v1/academics/subjects/')),
  });
  const studentsQuery = useQuery({
    queryKey: ['academics', 'students-for-optional', filterClassId],
    enabled: mode === 'optional',
    queryFn: async () => {
      const url = filterClassId
        ? `/api/v1/students/?grade_class=${filterClassId}&page_size=200`
        : '/api/v1/students/?page_size=200';
      return extractApiList<StudentOption>(await apiClient.get(url));
    },
  });
  const optionalReportQuery = useQuery({
    queryKey: ['academics', 'optional-report', filterClassId, selectedSessionId],
    enabled: mode === 'optional',
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filterClassId) params.set('grade_class', filterClassId);
      if (selectedSessionId) params.set('academic_session', selectedSessionId);
      const res = await apiClient.get(`/api/v1/academics/optional-subjects/report/?${params.toString()}`);
      return res.data as {
        total_allotments: number;
        summary: Array<{ subject_id: string; subject__code: string; subject__name: string; student_count: number }>;
        results: OptionalSubjectRow[];
      };
    },
  });

  const bulkOptionalMutation = useMutation({
    mutationFn: async (action: 'assign' | 'remove') =>
      apiClient.post('/api/v1/academics/optional-subjects/bulk/', {
        action,
        student_ids: selectedStudentIds,
        subject_ids: selectedSubjectIds,
        academic_session: selectedSessionId || null,
        subject_group: selectedGroupId || null,
        notes: allotmentNotes.trim(),
      }),
    onSuccess: (res: any, action) => {
      const count = action === 'assign' ? res?.data?.assigned_count : res?.data?.removed_count;
      showToast({
        type: 'success',
        title:
          action === 'assign'
            ? tr(`Assigned ${count ?? 0} optional subject allotment(s).`, `${count ?? 0} वैकल्पिक विषय आवंटित किए गए।`)
            : tr(`Removed ${count ?? 0} optional subject allotment(s).`, `${count ?? 0} वैकल्पिक विषय हटाए गए।`),
      });
      qc.invalidateQueries({ queryKey: ['academics', 'optional-report'] });
    },
    onError: (err: any) => {
      showToast({
        type: 'error',
        title: tr('Action Failed', 'क्रिया विफल'),
        description: err?.response?.data?.message || tr('Optional subject action failed.', 'वैकल्पिक विषय क्रिया विफल रही।'),
      });
    },
  });

  const filteredSections = (sectionsQuery.data || []).filter((s) => !rollClassId || s.grade_class === rollClassId);

  if (mode === 'masters') {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {/* Subject Groups Master */}
          <VFCard className="p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-bold">{tr('Subject Groups Master', 'सब्जेक्ट ग्रुप मास्टर')}</h3>
              </div>
              <VFBadge variant="outline" className="text-[11px] rounded-[4px]">
                {(subjectGroupsQuery.data || []).length} {tr('Groups', 'ग्रुप')}
              </VFBadge>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <VFInput
                className="h-8"
                placeholder={tr('Code (e.g. GRP-SCI)', 'कोड (जैसे GRP-SCI)')}
                value={groupCode}
                onChange={(e) => setGroupCode(e.target.value)}
              />
              <VFInput
                className="h-8"
                placeholder={tr('Group Name', 'ग्रुप का नाम')}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
              />
              <VFSelect
                size="sm"
                value={groupStream}
                onChange={(e) => setGroupStream(String(e.target.value))}
                options={[
                  { label: tr('All Streams', 'सभी स्ट्रीम'), value: '' },
                  ...(streamsQuery.data || []).map((st) => ({ label: `${st.code} — ${st.name}`, value: st.id })),
                ]}
              />
              <div className="flex gap-2">
                <VFInput
                  className="h-8 flex-1"
                  placeholder={tr('Description', 'विवरण')}
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                />
                <VFButton
                  size="sm"
                  className="h-8 rounded-[4px] shrink-0"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  disabled={!groupCode.trim() || !groupName.trim() || createGroupMutation.isPending}
                  onClick={() => createGroupMutation.mutate()}
                >
                  {tr('Add', 'जोड़ें')}
                </VFButton>
              </div>
            </div>
            <VFDataTable<SubjectGroupRow>
              data={subjectGroupsQuery.data || []}
              showSearch={false}
              showColumnToggle={false}
              columns={[
                { accessorKey: 'code', header: tr('Code', 'कोड'), cell: (r) => <span className="font-mono text-xs font-semibold">{r.code}</span> },
                { accessorKey: 'name', header: tr('Name', 'नाम'), cell: (r) => <span className="text-xs font-medium">{r.name}</span> },
                { accessorKey: 'stream_name', header: tr('Stream', 'स्ट्रीम'), cell: (r) => <span className="text-xs text-muted-foreground">{r.stream_name || '—'}</span> },
                {
                  accessorKey: 'actions',
                  header: '',
                  sortable: false,
                  cell: (r) => (
                    <VFButton
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-destructive"
                      title={tr('Delete subject group', 'सब्जेक्ट ग्रुप हटाएँ')}
                      aria-label={tr('Delete subject group', 'सब्जेक्ट ग्रुप हटाएँ')}
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: tr('Remove Subject Group?', 'सब्जेक्ट ग्रुप हटाएँ?'),
                          description: tr(`Delete "${r.name}" (${r.code})?`, `"${r.name}" (${r.code}) हटाएँ?`),
                          confirmLabel: tr('Remove', 'हटाएँ'),
                          cancelLabel: tr('Cancel', 'रद्द करें'),
                          variant: 'danger',
                        });
                        if (ok) deleteGroupMutation.mutate(r.id);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </VFButton>
                  ),
                },
              ]}
            />
          </VFCard>

          {/* Bulk Roll-Number Generation */}
          <VFCard className="p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-bold">{tr('Bulk Roll-Number Generation', 'बल्क रोल नंबर जनरेशन')}</h3>
              </div>
              {rollPreview && !rollCommitted && (
                <VFBadge variant="primary" className="text-[11px] rounded-[4px]">
                  {tr('Step 2: Review Before Commit', 'चरण 2: पुष्टि से पहले समीक्षा')}
                </VFBadge>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <VFSelect
                size="sm"
                value={rollClassId}
                onChange={(e) => {
                  setRollClassId(String(e.target.value));
                  setRollSectionId('');
                  clearRollPreview();
                }}
                options={[
                  { label: tr('Select Class *', 'कक्षा चुनें *'), value: '' },
                  ...(classesQuery.data || []).map((c) => ({ label: c.name, value: c.id })),
                ]}
              />
              <VFSelect
                size="sm"
                value={rollSectionId}
                onChange={(e) => {
                  setRollSectionId(String(e.target.value));
                  clearRollPreview();
                }}
                options={[
                  { label: tr('All Sections', 'सभी सेक्शन'), value: '' },
                  ...filteredSections.map((s) => ({ label: s.name, value: s.id })),
                ]}
              />
              <VFSelect
                size="sm"
                value={rollSessionId}
                onChange={(e) => {
                  setRollSessionId(String(e.target.value));
                  clearRollPreview();
                }}
                options={[
                  { label: tr('Active Session', 'सक्रिय सत्र'), value: '' },
                  ...(sessionsQuery.data || []).map((s) => ({ label: s.name, value: s.id })),
                ]}
              />
              <VFSelect
                size="sm"
                value={rollSortBy}
                onChange={(e) => {
                  setRollSortBy(String(e.target.value) as 'name' | 'admission_number' | 'existing');
                  clearRollPreview();
                }}
                options={[
                  { label: tr('Sort: Name (A-Z)', 'क्रम: नाम (A-Z)'), value: 'name' },
                  { label: tr('Sort: Admission No.', 'क्रम: प्रवेश संख्या'), value: 'admission_number' },
                  { label: tr('Sort: Existing Roll', 'क्रम: वर्तमान रोल'), value: 'existing' },
                ]}
              />
              <VFInput
                className="h-8"
                placeholder={tr('Prefix (e.g. 10A-)', 'प्रीफिक्स')}
                value={rollPrefix}
                onChange={(e) => {
                  setRollPrefix(e.target.value);
                  clearRollPreview();
                }}
              />
              <div className="grid grid-cols-2 gap-1.5">
                <VFInput
                  className="h-8"
                  type="number"
                  placeholder={tr('Start', 'प्रारंभ')}
                  value={rollStart}
                  onChange={(e) => {
                    setRollStart(e.target.value);
                    clearRollPreview();
                  }}
                />
                <VFInput
                  className="h-8"
                  type="number"
                  placeholder={tr('Pad', 'पैड')}
                  value={rollPadding}
                  onChange={(e) => {
                    setRollPadding(e.target.value);
                    clearRollPreview();
                  }}
                />
              </div>
            </div>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <VFCheckbox
                label={tr('Reset counter per section', 'प्रत्येक सेक्शन के लिए रीसेट करें')}
                checked={rollPerSection}
                onChange={(e) => {
                  setRollPerSection(e.target.checked);
                  clearRollPreview();
                }}
              />
              <div className="flex items-center gap-2">
                {rollPreview && !rollCommitted ? (
                  <>
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-[4px]"
                      onClick={clearRollPreview}
                    >
                      {tr('Change Settings', 'सेटिंग्स बदलें')}
                    </VFButton>
                    <VFButton
                      size="sm"
                      className="h-8 rounded-[4px]"
                      leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                      disabled={rollPreview.length === 0 || rollGenerateMutation.isPending}
                      onClick={() => rollGenerateMutation.mutate(false)}
                    >
                      {tr('Confirm & Generate Roll Numbers', 'पुष्टि करें व रोल नंबर जनरेट करें')}
                    </VFButton>
                  </>
                ) : (
                  <VFButton
                    size="sm"
                    className="h-8 rounded-[4px]"
                    disabled={(!rollClassId && !rollSectionId) || rollGenerateMutation.isPending}
                    onClick={() => rollGenerateMutation.mutate(true)}
                  >
                    {tr('Preview Roll Numbers (Dry-Run)', 'रोल नंबर पूर्वावलोकन (Dry-Run)')}
                  </VFButton>
                )}
              </div>
            </div>

            {rollPreview && (
              <div className="border border-border rounded-[4px] p-3 bg-muted/20 space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                  <span className="font-bold">
                    {rollCommitted
                      ? tr('Committed Roll-Number Summary', 'सहेजा गया रोल नंबर सारांश')
                      : tr('Check Answers: Roll-Number Preview Summary', 'उत्तर जाँचें: रोल नंबर पूर्वावलोकन सारांश')}
                  </span>
                  <div className="flex items-center gap-2">
                    <VFBadge variant="outline" className="text-[11px] rounded-[4px]">
                      {tr('Students', 'छात्र')}: {rollPreview.length}
                    </VFBadge>
                    <VFBadge variant="outline" className="text-[11px] rounded-[4px]">
                      {tr('Will Change', 'बदलाव')}: {rollPreview.filter((r) => (r.old_roll_number || '') !== r.new_roll_number).length}
                    </VFBadge>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] border-t border-border/60 pt-2">
                  <div>
                    <span className="text-muted-foreground block">{tr('Class', 'कक्षा')}</span>
                    <span className="font-medium">{(classesQuery.data || []).find((c) => c.id === rollClassId)?.name || tr('All', 'सभी')}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">{tr('Sort Order', 'क्रम')}</span>
                    <span className="font-medium">{rollSortBy}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">{tr('Prefix / Start', 'प्रीफिक्स / प्रारंभ')}</span>
                    <span className="font-mono font-medium">{rollPrefix || '—'} / {rollStart}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">{tr('Per Section Reset', 'सेक्शन रीसेट')}</span>
                    <span className="font-medium">{rollPerSection ? tr('Yes', 'हाँ') : tr('No', 'नहीं')}</span>
                  </div>
                </div>
              </div>
            )}

            <VFDataTable<RollPreviewRow>
              data={rollPreview || []}
              showSearch={false}
              showColumnToggle={false}
              columns={[
                { accessorKey: 'admission_number', header: tr('Adm No.', 'प्रवेश सं.'), cell: (r) => <span className="font-mono text-xs">{r.admission_number}</span> },
                { accessorKey: 'full_name', header: tr('Student', 'छात्र'), cell: (r) => <span className="text-xs font-medium">{r.full_name}</span> },
                { accessorKey: 'old_roll_number', header: tr('Old Roll', 'पुराना रोल'), cell: (r) => <span className="text-xs text-muted-foreground">{r.old_roll_number || '—'}</span> },
                { accessorKey: 'new_roll_number', header: tr('New Roll', 'नया रोल'), cell: (r) => <VFBadge variant="outline" className="font-mono text-xs rounded-[4px]">{r.new_roll_number}</VFBadge> },
                {
                  accessorKey: 'diff_status',
                  header: tr('Change', 'बदलाव'),
                  sortable: false,
                  cell: (r) => {
                    const changed = (r.old_roll_number || '') !== r.new_roll_number;
                    return (
                      <VFBadge variant="outline" className="text-[10px] rounded-[4px]">
                        {rollCommitted
                          ? tr('Saved', 'सहेजा गया')
                          : changed
                          ? tr('Will Update', 'अपडेट होगा')
                          : tr('Unchanged', 'अपरिवर्तित')}
                      </VFBadge>
                    );
                  },
                },
              ]}
            />
          </VFCard>
        </div>
      </div>
    );
  }

  // ── Optional Subjects Allotment & Report ──
  const students = studentsQuery.data || [];
  const subjects = subjectsQuery.data || [];
  const report = optionalReportQuery.data;

  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const toggleSubject = (id: string) => {
    setSelectedSubjectIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-4">
      <VFCard className="p-2.5 space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-bold">{tr('Per-Student Optional Subject Allotment', 'छात्र-वार वैकल्पिक विषय आवंटन')}</h3>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <VFSelect
              size="sm"
              value={filterClassId}
              onChange={(e) => setFilterClassId(String(e.target.value))}
              options={[
                { label: tr('All Classes', 'सभी कक्षाएँ'), value: '' },
                ...(classesQuery.data || []).map((c) => ({ label: c.name, value: c.id })),
              ]}
              wrapperClassName="w-36"
            />
            <VFSelect
              size="sm"
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(String(e.target.value))}
              options={[
                { label: tr('All Sessions', 'सभी सत्र'), value: '' },
                ...(sessionsQuery.data || []).map((s) => ({ label: s.name, value: s.id })),
              ]}
              wrapperClassName="w-36"
            />
            <VFSelect
              size="sm"
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(String(e.target.value))}
              options={[
                { label: tr('Subject Group (opt)', 'सब्जेक्ट ग्रुप'), value: '' },
                ...(subjectGroupsQuery.data || []).map((g) => ({ label: g.name, value: g.id })),
              ]}
              wrapperClassName="w-40"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="border border-border rounded-[4px] p-2.5 max-h-56 overflow-y-auto space-y-1">
            <div className="flex items-center justify-between pb-1 border-b border-border/60 mb-1">
              <span className="text-xs font-bold">{tr(`Students (${selectedStudentIds.length} selected)`, `छात्र (${selectedStudentIds.length} चयनित)`)}</span>
              <button
                type="button"
                className="text-[11px] text-primary hover:underline"
                onClick={() =>
                  setSelectedStudentIds(
                    selectedStudentIds.length === students.length ? [] : students.map((s) => s.id)
                  )
                }
              >
                {selectedStudentIds.length === students.length ? tr('Clear', 'साफ़ करें') : tr('Select All', 'सभी चुनें')}
              </button>
            </div>
            {students.map((stu) => (
              <div key={stu.id} className="flex items-center justify-between gap-2 text-xs py-0.5">
                <VFCheckbox
                  label={`${stu.admission_number} — ${stu.full_name}`}
                  checked={selectedStudentIds.includes(stu.id)}
                  onChange={() => toggleStudent(stu.id)}
                />
                <span className="text-[11px] text-muted-foreground shrink-0">{stu.class_section_label}</span>
              </div>
            ))}
          </div>

          <div className="border border-border rounded-[4px] p-2.5 max-h-56 overflow-y-auto space-y-1">
            <div className="flex items-center justify-between pb-1 border-b border-border/60 mb-1">
              <span className="text-xs font-bold">{tr(`Subjects (${selectedSubjectIds.length} selected)`, `विषय (${selectedSubjectIds.length} चयनित)`)}</span>
            </div>
            {subjects.map((subj) => (
              <div key={subj.id} className="flex items-center justify-between gap-2 text-xs py-0.5">
                <VFCheckbox
                  label={`${subj.code} — ${subj.name}`}
                  checked={selectedSubjectIds.includes(subj.id)}
                  onChange={() => toggleSubject(subj.id)}
                />
                {subj.is_elective && (
                  <VFBadge variant="outline" className="text-[10px] rounded-[4px] shrink-0">
                    {tr('Elective', 'वैकल्पिक')}
                  </VFBadge>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-2">
          <VFInput
            placeholder={tr('Optional notes (e.g. Board elective choice)', 'नोट्स (वैकल्पिक)')}
            value={allotmentNotes}
            onChange={(e) => setAllotmentNotes(e.target.value)}
            className="h-8 max-w-sm"
          />
          <div className="flex items-center gap-2">
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 rounded-[4px]"
              disabled={!selectedStudentIds.length || !selectedSubjectIds.length || bulkOptionalMutation.isPending}
              onClick={() => bulkOptionalMutation.mutate('remove')}
            >
              {tr('Remove Selected', 'चयनित हटाएँ')}
            </VFButton>
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              disabled={!selectedStudentIds.length || !selectedSubjectIds.length || bulkOptionalMutation.isPending}
              onClick={() => bulkOptionalMutation.mutate('assign')}
            >
              {tr('Assign Selected', 'चयनित आवंटित करें')}
            </VFButton>
          </div>
        </div>
      </VFCard>

      {/* Optional Subject List Report */}
      <VFCard className="p-2.5 space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-sm font-bold">{tr('Optional Subject List Report', 'वैकल्पिक विषय सूची रिपोर्ट')}</h3>
          <div className="flex items-center gap-1.5 flex-wrap">
            {(report?.summary || []).map((item) => (
              <VFBadge key={item.subject_id} variant="outline" className="text-[11px] rounded-[4px]">
                {item.subject__code}: {item.student_count}
              </VFBadge>
            ))}
          </div>
        </div>
        {(report?.results || []).length === 0 ? (
          <VFEmptyState
            compact
            icon={<ListChecks className="h-5 w-5" />}
            title={tr('No optional subject allotments', 'कोई वैकल्पिक विषय आवंटन नहीं')}
            description={tr('Select students and subjects above to allot optional subjects.', 'वैकल्पिक विषय आवंटित करने के लिए ऊपर छात्र और विषय चुनें।')}
          />
        ) : (
          <VFDataTable<OptionalSubjectRow>
            data={report?.results || []}
            showSearch={false}
            showColumnToggle={false}
            columns={[
              { accessorKey: 'admission_number', header: tr('Adm No.', 'प्रवेश सं.'), cell: (r) => <span className="font-mono text-xs">{r.admission_number}</span> },
              { accessorKey: 'student_name', header: tr('Student', 'छात्र'), cell: (r) => <span className="text-xs font-medium">{r.student_name}</span> },
              { accessorKey: 'class_section_label', header: tr('Class', 'कक्षा'), cell: (r) => <span className="text-xs">{r.class_section_label}</span> },
              { accessorKey: 'subject_name', header: tr('Subject', 'विषय'), cell: (r) => <span className="text-xs font-semibold">{r.subject_code} — {r.subject_name}</span> },
              { accessorKey: 'subject_group_name', header: tr('Group', 'ग्रुप'), cell: (r) => <span className="text-xs text-muted-foreground">{r.subject_group_name || '—'}</span> },
            ]}
          />
        )}
      </VFCard>
    </div>
  );
}
