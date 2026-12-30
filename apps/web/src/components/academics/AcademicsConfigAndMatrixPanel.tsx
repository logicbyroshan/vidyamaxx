import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFDataTable,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFSearchBar,
  VFSelect,
} from '@vidyafloww/ui';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import { BookOpen, Check, Edit2, Plus, Settings2, ShieldCheck, Users } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

interface StaffOption {
  id: string;
  employee_code: string;
  full_name: string;
  department_name?: string;
  primary_subject?: string;
}

interface SectionApiRow {
  id: string;
  grade_class: string;
  name: string;
  code: string;
  capacity: number;
  room_number: string;
  class_teacher_id: string | null;
}

interface ClassSubjectMappingRow {
  id: string;
  grade_class: string;
  subject: string;
  subject_code: string;
  subject_name: string;
  curriculum_tier: string;
  weekly_periods: number;
  theory_marks: number;
  internal_marks: number;
  teacher_in_charge: string;
  status: string;
}

interface GradeClassApiRow {
  id: string;
  code: string;
  name: string;
  stage: string;
  room_number: string;
  class_mentor_name: string;
  sections?: SectionApiRow[];
  subject_mappings?: ClassSubjectMappingRow[];
}

interface SubjectMasterRow {
  id: string;
  code: string;
  name: string;
  department_name?: string;
  curriculum_tier: string;
  is_elective: boolean;
}

export function ClassConfigurationsView() {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const qc = useQueryClient();

  const [search, setSearch] = React.useState('');
  const [editingRow, setEditingRow] = React.useState<
    (SectionApiRow & { className: string; classStage: string; subjectCount: number }) | null
  >(null);
  const [roomInput, setRoomInput] = React.useState('');
  const [capacityInput, setCapacityInput] = React.useState('40');
  const [teacherIdInput, setTeacherIdInput] = React.useState('');

  const classesQuery = useQuery({
    queryKey: ['academics', 'classes'],
    queryFn: async () =>
      extractApiList<GradeClassApiRow>(await apiClient.get('/api/v1/academics/classes/')),
  });

  const staffQuery = useQuery({
    queryKey: ['staff', 'all-for-academics'],
    queryFn: async () =>
      extractApiList<StaffOption>(
        await apiClient.get(API_ENDPOINTS.STAFF.LIST, { params: { page_size: 100 } }),
      ),
  });

  const updateSectionMutation = useMutation({
    mutationFn: async ({
      sectionId,
      payload,
    }: {
      sectionId: string;
      payload: { class_teacher_id?: string | null; room_number?: string; capacity?: number };
    }) => apiClient.patch(`/api/v1/academics/sections/${sectionId}/`, payload),
    onSuccess: async () => {
      toast.success(tr('Class configuration saved.', 'कक्षा कॉन्फ़िगरेशन सहेजा गया।'));
      setEditingRow(null);
      await qc.invalidateQueries({ queryKey: ['academics', 'classes'] });
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.message ||
          tr('Failed to update class configuration.', 'कॉन्फ़िगरेशन सहेजने में विफल।'),
      );
    },
  });

  const staffOptions = React.useMemo(
    () => [
      { label: tr('Unassigned', 'अनावंटित'), value: '' },
      ...(staffQuery.data ?? []).map((s) => ({
        label: `${s.full_name} (${s.employee_code})`,
        value: s.id,
      })),
    ],
    [staffQuery.data, isHindi],
  );

  const sectionRows = React.useMemo(() => {
    const rows: Array<
      SectionApiRow & { className: string; classStage: string; subjectCount: number }
    > = [];
    for (const cls of classesQuery.data ?? []) {
      const subjectCount = (cls.subject_mappings ?? []).length;
      for (const sec of cls.sections ?? []) {
        rows.push({
          ...sec,
          className: cls.name,
          classStage: cls.stage,
          subjectCount,
        });
      }
    }
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.className, r.name, r.classStage, r.room_number, r.code].join(' ').toLowerCase().includes(q),
    );
  }, [classesQuery.data, search]);

  const openDrawer = (
    row: SectionApiRow & { className: string; classStage: string; subjectCount: number },
  ) => {
    setEditingRow(row);
    setRoomInput(row.room_number || '');
    setCapacityInput(String(row.capacity || 40));
    setTeacherIdInput(row.class_teacher_id || '');
  };

  const columns = [
    {
      accessorKey: 'className',
      header: tr('Class & Section', 'कक्षा व सेक्शन'),
      cell: (r: SectionApiRow & { className: string; classStage: string; subjectCount: number }) => (
        <div>
          <div className="font-semibold text-xs text-foreground">
            {r.className} – {r.name}
          </div>
          <div className="text-[11px] text-muted-foreground font-mono">{r.code}</div>
        </div>
      ),
    },
    {
      accessorKey: 'classStage',
      header: tr('Wing / Stream', 'विंग / स्ट्रीम'),
      cell: (r: SectionApiRow & { classStage: string }) => (
        <VFBadge variant="secondary" className="text-[11px]">
          {r.classStage}
        </VFBadge>
      ),
    },
    {
      accessorKey: 'room_number',
      header: tr('Room Number', 'कमरा नंबर'),
      cell: (r: SectionApiRow) => (
        <span className="font-mono text-xs">{r.room_number || '—'}</span>
      ),
    },
    {
      accessorKey: 'capacity',
      header: tr('Max Capacity', 'अधिकतम क्षमता'),
      cell: (r: SectionApiRow) => (
        <span className="font-mono text-xs">
          {r.capacity} {tr('students', 'छात्र')}
        </span>
      ),
    },
    {
      accessorKey: 'class_teacher_id',
      header: tr('Class Teacher', 'क्लास टीचर'),
      cell: (r: SectionApiRow) => (
        <div className="min-w-[220px]">
          <VFSelect
            value={r.class_teacher_id || ''}
            onChange={(e) =>
              updateSectionMutation.mutate({
                sectionId: r.id,
                payload: { class_teacher_id: String(e.target.value) || null },
              })
            }
            options={staffOptions}
          />
        </div>
      ),
    },
    {
      accessorKey: 'subjectCount',
      header: tr('Mapped Subjects', 'मैप किए गए विषय'),
      cell: (r: SectionApiRow & { subjectCount: number }) => (
        <VFBadge variant="outline" className="font-mono text-xs">
          <BookOpen className="h-3 w-3 mr-1" />
          {r.subjectCount}
        </VFBadge>
      ),
    },
    {
      accessorKey: 'id',
      header: '',
      cell: (r: SectionApiRow & { className: string; classStage: string; subjectCount: number }) => (
        <VFButton
          size="sm"
          variant="outline"
          onClick={() => openDrawer(r)}
          leftIcon={<Edit2 className="h-3 w-3" />}
        >
          {tr('Configure', 'कॉन्फ़िगर')}
        </VFButton>
      ),
    },
  ];

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-4">
      <VFCard className="p-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-primary" />
              {tr('Class & Section Configurations', 'कक्षा व सेक्शन कॉन्फ़िगरेशन')}
            </h3>
            <p className="text-xs text-muted-foreground">
              {tr(
                'Manage Wing/Stage, Room Number, Max Capacity, and Class Teacher for every Class & Section.',
                'प्रत्येक कक्षा और सेक्शन के लिए विंग, कमरा नंबर, क्षमता और क्लास टीचर प्रबंधित करें।',
              )}
            </p>
          </div>
          <VFSearchBar
            size="sm"
            showShortcut={false}
            value={search}
            onSearch={setSearch}
            placeholder={tr('Search class, section, room...', 'कक्षा, सेक्शन या कमरा खोजें...')}
            className="max-w-xs"
          />
        </div>

        {sectionRows.length === 0 && !classesQuery.isLoading ? (
          <VFEmptyState
            compact
            icon={<ShieldCheck className="h-5 w-5" />}
            title={tr('No class sections found', 'कोई कक्षा सेक्शन नहीं मिला')}
            description={tr('Create classes and sections to configure them here.', 'कॉन्फ़िगर करने के लिए कक्षा और सेक्शन बनाएं।')}
          />
        ) : (
          <VFDataTable
            columns={columns}
            data={sectionRows}
            isLoading={classesQuery.isLoading}
          />
        )}
      </VFCard>

      <VFDrawer
        isOpen={Boolean(editingRow)}
        onClose={() => setEditingRow(null)}
        title={
          editingRow
            ? `${editingRow.className} – Section ${editingRow.name}`
            : tr('Configure Section', 'सेक्शन कॉन्फ़िगर करें')
        }
        description={tr(
          'Update room number, max capacity, and class teacher assignment.',
          'कमरा नंबर, अधिकतम क्षमता और क्लास टीचर असाइनमेंट अपडेट करें।',
        )}
        className="max-w-md"
        footerActions={
          <div className="flex justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={() => setEditingRow(null)}>
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              disabled={updateSectionMutation.isPending}
              onClick={() => {
                if (!editingRow) return;
                updateSectionMutation.mutate({
                  sectionId: editingRow.id,
                  payload: {
                    room_number: roomInput.trim(),
                    capacity: Math.max(1, Number(capacityInput) || 40),
                    class_teacher_id: teacherIdInput || null,
                  },
                });
              }}
              leftIcon={<Check className="h-3.5 w-3.5" />}
            >
              {tr('Save Configuration', 'कॉन्फ़िगरेशन सहेजें')}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-3 p-1">
          <VFInput
            label={tr('Room Number', 'कमरा नंबर')}
            value={roomInput}
            onChange={(e) => setRoomInput(e.target.value)}
            placeholder="e.g. Room 204"
          />
          <VFInput
            label={tr('Max Capacity', 'अधिकतम क्षमता')}
            type="number"
            value={capacityInput}
            onChange={(e) => setCapacityInput(e.target.value)}
          />
          <VFSelect
            label={tr('Class Teacher', 'क्लास टीचर')}
            value={teacherIdInput}
            onChange={(e) => setTeacherIdInput(String(e.target.value))}
            options={staffOptions}
          />
        </div>
      </VFDrawer>
    </div>
  );
}

export function SubjectTeacherMatrixView() {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const qc = useQueryClient();

  const [search, setSearch] = React.useState('');
  const [quickClassId, setQuickClassId] = React.useState('');
  const [quickSubjectId, setQuickSubjectId] = React.useState('');
  const [quickTeacherName, setQuickTeacherName] = React.useState('');

  const classesQuery = useQuery({
    queryKey: ['academics', 'classes'],
    queryFn: async () =>
      extractApiList<GradeClassApiRow>(await apiClient.get('/api/v1/academics/classes/')),
  });

  const subjectsQuery = useQuery({
    queryKey: ['academics', 'subjects-master'],
    queryFn: async () =>
      extractApiList<SubjectMasterRow>(await apiClient.get('/api/v1/academics/subjects/')),
  });

  const staffQuery = useQuery({
    queryKey: ['staff', 'all-for-academics'],
    queryFn: async () =>
      extractApiList<StaffOption>(
        await apiClient.get(API_ENDPOINTS.STAFF.LIST, { params: { page_size: 100 } }),
      ),
  });

  const assignTeacherMutation = useMutation({
    mutationFn: async ({
      mappingId,
      teacherInCharge,
    }: {
      mappingId: string;
      teacherInCharge: string;
    }) =>
      apiClient.patch(`/api/v1/academics/class-subjects/${mappingId}/`, {
        teacher_in_charge: teacherInCharge,
      }),
    onSuccess: async () => {
      toast.success(tr('Subject teacher updated.', 'विषय शिक्षक अपडेट किया गया।'));
      await qc.invalidateQueries({ queryKey: ['academics', 'classes'] });
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.message || tr('Failed to assign teacher.', 'शिक्षक असाइन करने में विफल।'),
      );
    },
  });

  const quickMapMutation = useMutation({
    mutationFn: async () => {
      const subj = (subjectsQuery.data ?? []).find((s) => s.id === quickSubjectId);
      if (!subj || !quickClassId) throw new Error('Select both class and subject.');
      return apiClient.post('/api/v1/academics/class-subjects/', {
        grade_class_id: quickClassId,
        subject_code: subj.code,
        subject_name: subj.name,
        curriculum_tier: subj.curriculum_tier,
        teacher_in_charge: quickTeacherName,
      });
    },
    onSuccess: async () => {
      toast.success(tr('Subject mapped to class with teacher.', 'विषय और शिक्षक कक्षा से जोड़े गए।'));
      setQuickClassId('');
      setQuickSubjectId('');
      setQuickTeacherName('');
      await qc.invalidateQueries({ queryKey: ['academics', 'classes'] });
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.message || tr('Failed to map subject.', 'विषय मैप करने में विफल।'),
      );
    },
  });

  const teacherOptions = React.useMemo(
    () => [
      { label: tr('Unassigned', 'अनावंटित'), value: '' },
      ...(staffQuery.data ?? []).map((s) => ({
        label: `${s.full_name} (${s.employee_code})`,
        value: s.full_name,
      })),
    ],
    [staffQuery.data, isHindi],
  );

  const matrixRows = React.useMemo(() => {
    const rows: Array<{
      id: string;
      subjectCode: string;
      subjectName: string;
      tier: string;
      className: string;
      classCode: string;
      weeklyPeriods: number;
      teacherInCharge: string;
    }> = [];

    for (const cls of classesQuery.data ?? []) {
      for (const m of cls.subject_mappings ?? []) {
        rows.push({
          id: m.id,
          subjectCode: m.subject_code,
          subjectName: m.subject_name,
          tier: m.curriculum_tier,
          className: cls.name,
          classCode: cls.code,
          weeklyPeriods: m.weekly_periods,
          teacherInCharge: m.teacher_in_charge || '',
        });
      }
    }

    const q = search.trim().toLowerCase();
    const filtered = q
      ? rows.filter((r) =>
          [r.subjectCode, r.subjectName, r.className, r.teacherInCharge, r.tier]
            .join(' ')
            .toLowerCase()
            .includes(q),
        )
      : rows;

    return filtered.sort((a, b) => a.subjectCode.localeCompare(b.subjectCode));
  }, [classesQuery.data, search]);

  const columns = [
    {
      accessorKey: 'subjectName',
      header: tr('Subject', 'विषय'),
      cell: (r: (typeof matrixRows)[number]) => (
        <div>
          <div className="font-semibold text-xs text-foreground">{r.subjectName}</div>
          <div className="text-[11px] text-muted-foreground font-mono">
            {r.subjectCode} • {r.tier}
          </div>
        </div>
      ),
    },
    {
      accessorKey: 'className',
      header: tr('Mapped Class', 'मैप की गई कक्षा'),
      cell: (r: (typeof matrixRows)[number]) => (
        <VFBadge variant="secondary" className="text-xs">
          {r.className}
        </VFBadge>
      ),
    },
    {
      accessorKey: 'weeklyPeriods',
      header: tr('Periods / Wk', 'पीरियड / सप्ताह'),
      cell: (r: (typeof matrixRows)[number]) => (
        <span className="font-mono text-xs">{r.weeklyPeriods}</span>
      ),
    },
    {
      accessorKey: 'teacherInCharge',
      header: tr('Assigned Teacher', 'नियुक्त शिक्षक'),
      cell: (r: (typeof matrixRows)[number]) => {
        const hasExisting =
          r.teacherInCharge &&
          !teacherOptions.some((opt) => opt.value === r.teacherInCharge);
        const options = hasExisting
          ? [...teacherOptions, { label: r.teacherInCharge, value: r.teacherInCharge }]
          : teacherOptions;
        return (
          <div className="min-w-[230px]">
            <VFSelect
              value={r.teacherInCharge}
              onChange={(e) =>
                assignTeacherMutation.mutate({
                  mappingId: r.id,
                  teacherInCharge: String(e.target.value),
                })
              }
              options={options}
            />
          </div>
        );
      },
    },
  ];

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-4">
      {/* Quick Map Subject -> Class -> Teacher */}
      <VFCard className="p-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {tr('Quick Map Subject & Teacher to Class', 'कक्षा में विषय व शिक्षक जोड़ें')}
            </h3>
            <p className="text-xs text-muted-foreground">
              {tr(
                'Link any master subject to a class and assign its teacher in one step.',
                'किसी भी विषय को कक्षा और शिक्षक से एक क्लिक में जोड़ें।',
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[170px]">
              <VFSelect
                label={tr('Subject', 'विषय')}
                value={quickSubjectId}
                onChange={(e) => setQuickSubjectId(String(e.target.value))}
                options={[
                  { label: tr('Select subject...', 'विषय चुनें...'), value: '' },
                  ...(subjectsQuery.data ?? []).map((s) => ({
                    label: `${s.name} (${s.code})`,
                    value: s.id,
                  })),
                ]}
              />
            </div>
            <div className="min-w-[160px]">
              <VFSelect
                label={tr('Class', 'कक्षा')}
                value={quickClassId}
                onChange={(e) => setQuickClassId(String(e.target.value))}
                options={[
                  { label: tr('Select class...', 'कक्षा चुनें...'), value: '' },
                  ...(classesQuery.data ?? []).map((c) => ({
                    label: c.name,
                    value: c.id,
                  })),
                ]}
              />
            </div>
            <div className="min-w-[200px]">
              <VFSelect
                label={tr('Teacher', 'शिक्षक')}
                value={quickTeacherName}
                onChange={(e) => setQuickTeacherName(String(e.target.value))}
                options={teacherOptions}
              />
            </div>
            <VFButton
              size="sm"
              disabled={!quickSubjectId || !quickClassId || quickMapMutation.isPending}
              onClick={() => quickMapMutation.mutate()}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              {tr('Map Subject', 'मैप करें')}
            </VFButton>
          </div>
        </div>
      </VFCard>

      <VFCard className="p-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              {tr('Subject & Teacher Matrix', 'विषय व शिक्षक मैट्रिक्स')}
            </h3>
            <p className="text-xs text-muted-foreground">
              {tr(
                '1-click teacher assignment across every Subject and Class mapping.',
                'प्रत्येक विषय और कक्षा मैपिंग के लिए 1-क्लिक शिक्षक आवंटन।',
              )}
            </p>
          </div>
          <VFSearchBar
            size="sm"
            showShortcut={false}
            value={search}
            onSearch={setSearch}
            placeholder={tr('Search subject, class, or teacher...', 'विषय, कक्षा या शिक्षक खोजें...')}
            className="max-w-xs"
          />
        </div>

        {matrixRows.length === 0 && !classesQuery.isLoading ? (
          <VFEmptyState
            compact
            icon={<BookOpen className="h-5 w-5" />}
            title={tr('No subject mappings found', 'कोई विषय मैपिंग नहीं मिली')}
            description={tr(
              'Map subjects to classes above to assign teachers.',
              'शिक्षक नियुक्त करने के लिए ऊपर कक्षा में विषय मैप करें।',
            )}
          />
        ) : (
          <VFDataTable
            columns={columns}
            data={matrixRows}
            isLoading={classesQuery.isLoading}
          />
        )}
      </VFCard>
    </div>
  );
}
