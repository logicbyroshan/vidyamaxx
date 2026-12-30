import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFDataTable,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFSearchBar,
  VFSelect,
} from '@vidyafloww/ui';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import { BookOpen, Building2, Check, Edit2, Plus, ShieldCheck, Trash2, Users } from 'lucide-react';
import type { StaffRecord } from '../../lib/personProfiles';
import { useTranslation } from '../../hooks/useTranslation';

export interface DepartmentRecord {
  id: string;
  code: string;
  name: string;
  head_staff_name: string;
  head_name?: string;
  staff_count?: number;
  subject_count?: number;
}

interface SubjectOption {
  id: string;
  code: string;
  name: string;
  department_name?: string;
}

interface SectionRow {
  id: string;
  grade_class: string;
  name: string;
  code: string;
  capacity: number;
  room_number: string;
  class_teacher_id: string | null;
}

interface GradeClassRow {
  id: string;
  code: string;
  name: string;
  stage: string;
  sections?: SectionRow[];
  subject_mappings?: Array<{
    id: string;
    subject_code: string;
    subject_name: string;
    teacher_in_charge: string;
  }>;
}

export function StaffDepartmentsView({
  staff,
  onStaffUpdated,
}: {
  staff: StaffRecord[];
  onStaffUpdated: () => void | Promise<void>;
}) {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const qc = useQueryClient();

  const [search, setSearch] = React.useState('');
  const [isDrawerOpen, setIsDrawerOpen] = React.useState(false);
  const [editingDept, setEditingDept] = React.useState<DepartmentRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<DepartmentRecord | null>(null);

  const [deptCode, setDeptCode] = React.useState('');
  const [deptName, setDeptName] = React.useState('');
  const [deptHead, setDeptHead] = React.useState('');

  // Quick staff -> department assignment state
  const [assignStaffId, setAssignStaffId] = React.useState('');
  const [assignDeptName, setAssignDeptName] = React.useState('');

  const departmentsQuery = useQuery({
    queryKey: ['staff', 'departments'],
    queryFn: async () =>
      extractApiList<DepartmentRecord>(await apiClient.get('/api/v1/staff/departments/')),
  });

  const departments = React.useMemo(() => {
    const list = departmentsQuery.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((d) =>
      [d.code, d.name, d.head_staff_name].join(' ').toLowerCase().includes(q),
    );
  }, [departmentsQuery.data, search]);

  const openCreate = () => {
    setEditingDept(null);
    setDeptCode('');
    setDeptName('');
    setDeptHead('');
    setIsDrawerOpen(true);
  };

  const openEdit = (dept: DepartmentRecord) => {
    setEditingDept(dept);
    setDeptCode(dept.code);
    setDeptName(dept.name);
    setDeptHead(dept.head_staff_name || '');
    setIsDrawerOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        code: deptCode.trim().toUpperCase(),
        name: deptName.trim(),
        head_staff_name: deptHead.trim(),
      };
      if (editingDept) {
        return apiClient.patch(`/api/v1/staff/departments/${editingDept.id}/`, payload);
      }
      return apiClient.post('/api/v1/staff/departments/', payload);
    },
    onSuccess: async () => {
      toast.success(
        editingDept
          ? tr('Department updated.', 'विभाग अपडेट किया गया।')
          : tr('Department created.', 'नया विभाग बनाया गया।'),
      );
      setIsDrawerOpen(false);
      await qc.invalidateQueries({ queryKey: ['staff', 'departments'] });
      await qc.invalidateQueries({ queryKey: ['academics', 'departments'] });
      await onStaffUpdated();
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          tr('Failed to save department.', 'विभाग सहेजने में विफल।'),
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/api/v1/staff/departments/${id}/`),
    onSuccess: async () => {
      toast.success(tr('Department deleted.', 'विभाग हटाया गया।'));
      setDeleteTarget(null);
      await qc.invalidateQueries({ queryKey: ['staff', 'departments'] });
      await qc.invalidateQueries({ queryKey: ['academics', 'departments'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || tr('Failed to delete department.', 'विभाग हटाने में विफल।'));
    },
  });

  const assignStaffMutation = useMutation({
    mutationFn: async () =>
      apiClient.patch(API_ENDPOINTS.STAFF.DETAIL(assignStaffId), {
        department_name: assignDeptName,
      }),
    onSuccess: async () => {
      toast.success(tr('Staff member assigned to department.', 'स्टाफ को विभाग आवंटित किया गया।'));
      setAssignStaffId('');
      await qc.invalidateQueries({ queryKey: ['staff', 'departments'] });
      await onStaffUpdated();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || tr('Failed to assign department.', 'विभाग आवंटित करने में विफल।'));
    },
  });

  const staffHeadOptions = React.useMemo(
    () => [
      { label: tr('Unassigned', 'अनावंटित'), value: '' },
      ...staff.map((s) => ({
        label: `${s.name} (${s.code})`,
        value: s.name,
      })),
    ],
    [staff, isHindi],
  );

  const columns = [
    {
      accessorKey: 'code',
      header: tr('Code', 'कोड'),
      cell: (r: DepartmentRecord) => (
        <span className="font-mono text-xs font-bold text-foreground">{r.code}</span>
      ),
    },
    {
      accessorKey: 'name',
      header: tr('Department Name', 'विभाग का नाम'),
      cell: (r: DepartmentRecord) => (
        <div className="flex items-center gap-2">
          <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="font-semibold text-xs text-foreground">{r.name}</span>
        </div>
      ),
    },
    {
      accessorKey: 'head_staff_name',
      header: tr('Head of Department', 'विभागाध्यक्ष (HOD)'),
      cell: (r: DepartmentRecord) =>
        r.head_staff_name ? (
          <VFBadge variant="secondary" className="text-[11px]">
            {r.head_staff_name}
          </VFBadge>
        ) : (
          <span className="text-xs text-muted-foreground">{tr('Not assigned', 'निर्धारित नहीं')}</span>
        ),
    },
    {
      accessorKey: 'staff_count',
      header: tr('Staff', 'स्टाफ'),
      cell: (r: DepartmentRecord) => (
        <VFBadge variant="outline" className="font-mono text-xs">
          <Users className="h-3 w-3 mr-1" />
          {r.staff_count ?? 0}
        </VFBadge>
      ),
    },
    {
      accessorKey: 'subject_count',
      header: tr('Subjects', 'विषय'),
      cell: (r: DepartmentRecord) => (
        <VFBadge variant="outline" className="font-mono text-xs">
          <BookOpen className="h-3 w-3 mr-1" />
          {r.subject_count ?? 0}
        </VFBadge>
      ),
    },
    {
      accessorKey: 'id',
      header: '',
      cell: (r: DepartmentRecord) => (
        <div className="flex items-center justify-end gap-1">
          <VFButton size="icon" variant="ghost" onClick={() => openEdit(r)} title={tr('Edit', 'संपादित करें')}>
            <Edit2 className="h-3.5 w-3.5" />
          </VFButton>
          <VFButton
            size="icon"
            variant="ghost"
            onClick={() => setDeleteTarget(r)}
            title={tr('Delete', 'हटाएं')}
          >
            <Trash2 className="h-3.5 w-3.5 text-destructive" />
          </VFButton>
        </div>
      ),
    },
  ];

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-4">
      {/* Quick Assign Staff to Department */}
      <VFCard className="p-4">
        <div className="flex flex-col md:flex-row md:items-end gap-3 justify-between">
          <div className="space-y-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {tr('Assign Staff Member to Department', 'स्टाफ सदस्य को विभाग आवंटित करें')}
            </h3>
            <p className="text-xs text-muted-foreground">
              {tr(
                'Link any active staff member to a persisted school department.',
                'किसी भी सक्रिय स्टाफ सदस्य को स्कूल विभाग से जोड़ें।',
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[210px]">
              <VFSelect
                label={tr('Staff Member', 'स्टाफ सदस्य')}
                value={assignStaffId}
                onChange={(e) => setAssignStaffId(String(e.target.value))}
                options={[
                  { label: tr('Select staff...', 'स्टाफ चुनें...'), value: '' },
                  ...staff.map((s) => ({
                    label: `${s.name} (${s.department || 'Unassigned'})`,
                    value: s.id,
                  })),
                ]}
              />
            </div>
            <div className="min-w-[190px]">
              <VFSelect
                label={tr('Department', 'विभाग')}
                value={assignDeptName}
                onChange={(e) => setAssignDeptName(String(e.target.value))}
                options={[
                  { label: tr('Select department...', 'विभाग चुनें...'), value: '' },
                  ...(departmentsQuery.data ?? []).map((d) => ({
                    label: `${d.name} (${d.code})`,
                    value: d.name,
                  })),
                ]}
              />
            </div>
            <VFButton
              size="sm"
              disabled={!assignStaffId || !assignDeptName || assignStaffMutation.isPending}
              onClick={() => assignStaffMutation.mutate()}
              leftIcon={<Check className="h-3.5 w-3.5" />}
            >
              {tr('Assign', 'आवंटित करें')}
            </VFButton>
          </div>
        </div>
      </VFCard>

      {/* Departments Table */}
      <VFCard className="p-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <VFSearchBar
            size="sm"
            showShortcut={false}
            value={search}
            onSearch={setSearch}
            placeholder={tr('Search departments by name, code, or HOD...', 'विभाग खोजें...')}
            className="max-w-xs"
          />
          <VFButton size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>
            {tr('Add Department', 'नया विभाग')}
          </VFButton>
        </div>

        {departments.length === 0 && !departmentsQuery.isLoading ? (
          <VFEmptyState
            compact
            icon={<Building2 className="h-5 w-5" />}
            title={tr('No departments configured', 'कोई विभाग नहीं मिला')}
            description={tr(
              'Create academic and operational departments to organize staff and subjects.',
              'स्टाफ और विषयों को व्यवस्थित करने के लिए विभाग बनाएं।',
            )}
          />
        ) : (
          <VFDataTable
            columns={columns}
            data={departments}
            isLoading={departmentsQuery.isLoading}
          />
        )}
      </VFCard>

      <VFDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title={editingDept ? tr('Edit Department', 'विभाग संपादित करें') : tr('New Department', 'नया विभाग')}
        description={tr(
          'Manage department code, name, and Head of Department.',
          'विभाग कोड, नाम और विभागाध्यक्ष प्रबंधित करें।',
        )}
        className="max-w-md"
        footerActions={
          <div className="flex justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={() => setIsDrawerOpen(false)}>
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              disabled={!deptCode.trim() || !deptName.trim() || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
              leftIcon={<Check className="h-3.5 w-3.5" />}
            >
              {editingDept ? tr('Save Changes', 'बदलाव सहेजें') : tr('Create Department', 'विभाग बनाएं')}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-3 p-1">
          <VFInput
            label={tr('Department Code *', 'विभाग कोड *')}
            value={deptCode}
            onChange={(e) => setDeptCode(e.target.value.toUpperCase())}
            placeholder="e.g. SCI, MATH, HUM"
          />
          <VFInput
            label={tr('Department Name *', 'विभाग का नाम *')}
            value={deptName}
            onChange={(e) => setDeptName(e.target.value)}
            placeholder="e.g. Science & Mathematics"
          />
          <VFSelect
            label={tr('Head of Department (HOD)', 'विभागाध्यक्ष (HOD)')}
            value={deptHead}
            onChange={(e) => setDeptHead(String(e.target.value))}
            options={staffHeadOptions}
          />
        </div>
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        title={tr('Delete Department?', 'विभाग हटाएं?')}
        description={
          deleteTarget
            ? tr(
                `Remove department "${deleteTarget.name}" (${deleteTarget.code})? Linked subjects will remain intact.`,
                `क्या आप विभाग "${deleteTarget.name}" (${deleteTarget.code}) को हटाना चाहते हैं?`,
              )
            : ''
        }
        confirmLabel={tr('Delete', 'हटाएं')}
        variant="danger"
      />
    </div>
  );
}

export function StaffSubjectsAndClassTeacherView({
  staff,
  onStaffUpdated,
}: {
  staff: StaffRecord[];
  onStaffUpdated: () => void | Promise<void>;
}) {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const qc = useQueryClient();

  const [search, setSearch] = React.useState('');

  const subjectsQuery = useQuery({
    queryKey: ['academics', 'subjects-master'],
    queryFn: async () =>
      extractApiList<SubjectOption>(await apiClient.get('/api/v1/academics/subjects/')),
  });

  const classesQuery = useQuery({
    queryKey: ['academics', 'classes'],
    queryFn: async () =>
      extractApiList<GradeClassRow>(await apiClient.get('/api/v1/academics/classes/')),
  });

  const updateStaffSubjectMutation = useMutation({
    mutationFn: async ({
      staffId,
      field,
      value,
    }: {
      staffId: string;
      field: 'primary_subject' | 'secondary_subject';
      value: string;
    }) => apiClient.patch(API_ENDPOINTS.STAFF.DETAIL(staffId), { [field]: value }),
    onSuccess: async () => {
      toast.success(tr('Staff subject specialization updated.', 'स्टाफ विषय अपडेट किया गया।'));
      await onStaffUpdated();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || tr('Failed to update subject.', 'विषय अपडेट करने में विफल।'));
    },
  });

  const updateSectionTeacherMutation = useMutation({
    mutationFn: async ({ sectionId, teacherId }: { sectionId: string; teacherId: string | null }) =>
      apiClient.patch(`/api/v1/academics/sections/${sectionId}/`, {
        class_teacher_id: teacherId || null,
      }),
    onSuccess: async () => {
      toast.success(tr('Class teacher assignment saved.', 'क्लास टीचर असाइनमेंट सहेजा गया।'));
      await qc.invalidateQueries({ queryKey: ['academics', 'classes'] });
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.message || tr('Failed to assign class teacher.', 'क्लास टीचर असाइन करने में विफल।'),
      );
    },
  });

  const subjectOptions = React.useMemo(
    () => [
      { label: tr('Unassigned', 'अनावंटित'), value: '' },
      ...(subjectsQuery.data ?? []).map((s) => ({
        label: `${s.name} (${s.code})`,
        value: s.name,
      })),
    ],
    [subjectsQuery.data, isHindi],
  );

  const staffOptions = React.useMemo(
    () => [
      { label: tr('Unassigned', 'अनावंटित'), value: '' },
      ...staff.map((s) => ({
        label: `${s.name} (${s.code})`,
        value: s.id,
      })),
    ],
    [staff, isHindi],
  );

  // Build map of teacher name -> class-subject assignments
  const mappingsByTeacher = React.useMemo(() => {
    const map = new Map<string, string[]>();
    for (const cls of classesQuery.data ?? []) {
      for (const m of cls.subject_mappings ?? []) {
        const key = (m.teacher_in_charge || '').trim().toLowerCase();
        if (!key) continue;
        const arr = map.get(key) ?? [];
        arr.push(`${cls.name}: ${m.subject_name}`);
        map.set(key, arr);
      }
    }
    return map;
  }, [classesQuery.data]);

  const filteredStaff = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter((s) =>
      [s.name, s.code, s.department, s.subject, s.secondarySubject].join(' ').toLowerCase().includes(q),
    );
  }, [staff, search]);

  const flatSections = React.useMemo(() => {
    const rows: Array<SectionRow & { className: string; classStage: string }> = [];
    for (const cls of classesQuery.data ?? []) {
      for (const sec of cls.sections ?? []) {
        rows.push({
          ...sec,
          className: cls.name,
          classStage: cls.stage,
        });
      }
    }
    return rows;
  }, [classesQuery.data]);

  const staffColumns = [
    {
      accessorKey: 'name',
      header: tr('Staff Member', 'स्टाफ सदस्य'),
      cell: (r: StaffRecord) => (
        <div>
          <div className="font-semibold text-xs text-foreground">{r.name}</div>
          <div className="text-[11px] text-muted-foreground font-mono">
            {r.code} • {r.department}
          </div>
        </div>
      ),
    },
    {
      accessorKey: 'subject',
      header: tr('Primary Subject', 'मुख्य विषय'),
      cell: (r: StaffRecord) => (
        <div className="min-w-[180px]">
          <VFSelect
            value={r.subject || ''}
            onChange={(e) =>
              updateStaffSubjectMutation.mutate({
                staffId: r.id,
                field: 'primary_subject',
                value: String(e.target.value),
              })
            }
            options={
              r.subject && !subjectOptions.some((o) => o.value === r.subject)
                ? [...subjectOptions, { label: r.subject, value: r.subject }]
                : subjectOptions
            }
          />
        </div>
      ),
    },
    {
      accessorKey: 'secondarySubject',
      header: tr('Secondary Subject', 'द्वितीयक विषय'),
      cell: (r: StaffRecord) => (
        <div className="min-w-[180px]">
          <VFSelect
            value={r.secondarySubject || ''}
            onChange={(e) =>
              updateStaffSubjectMutation.mutate({
                staffId: r.id,
                field: 'secondary_subject',
                value: String(e.target.value),
              })
            }
            options={
              r.secondarySubject && !subjectOptions.some((o) => o.value === r.secondarySubject)
                ? [...subjectOptions, { label: r.secondarySubject, value: r.secondarySubject }]
                : subjectOptions
            }
          />
        </div>
      ),
    },
    {
      accessorKey: 'id',
      header: tr('Class-Subject Mappings', 'कक्षा-विषय आवंटन'),
      cell: (r: StaffRecord) => {
        const assigned = mappingsByTeacher.get(r.name.trim().toLowerCase()) ?? [];
        if (assigned.length === 0) {
          return <span className="text-xs text-muted-foreground">{tr('None mapped', 'कोई नहीं')}</span>;
        }
        return (
          <div className="flex flex-wrap gap-1 max-w-xs">
            {assigned.map((label) => (
              <VFBadge key={label} variant="outline" className="text-[10px]">
                {label}
              </VFBadge>
            ))}
          </div>
        );
      },
    },
  ];

  const sectionColumns = [
    {
      accessorKey: 'className',
      header: tr('Class & Section', 'कक्षा व सेक्शन'),
      cell: (r: SectionRow & { className: string; classStage: string }) => (
        <div>
          <div className="font-semibold text-xs text-foreground">
            {r.className} – {r.name}
          </div>
          <div className="text-[11px] text-muted-foreground">{r.classStage}</div>
        </div>
      ),
    },
    {
      accessorKey: 'room_number',
      header: tr('Room / Capacity', 'कमरा / क्षमता'),
      cell: (r: SectionRow) => (
        <span className="font-mono text-xs text-muted-foreground">
          {r.room_number || '—'} • {r.capacity} {tr('seats', 'सीट')}
        </span>
      ),
    },
    {
      accessorKey: 'class_teacher_id',
      header: tr('Class Teacher (Section)', 'क्लास टीचर'),
      cell: (r: SectionRow) => (
        <div className="min-w-[220px]">
          <VFSelect
            value={r.class_teacher_id || ''}
            onChange={(e) =>
              updateSectionTeacherMutation.mutate({
                sectionId: r.id,
                teacherId: String(e.target.value) || null,
              })
            }
            options={staffOptions}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-4">
      <VFCard className="p-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-primary" />
              {tr('Staff Subject Specializations', 'स्टाफ विषय विशेषज्ञता')}
            </h3>
            <p className="text-xs text-muted-foreground">
              {tr(
                'Assign primary and secondary subjects from live school Subjects.',
                'लाइव स्कूल विषयों से मुख्य और द्वितीयक विषय आवंटित करें।',
              )}
            </p>
          </div>
          <VFSearchBar
            size="sm"
            showShortcut={false}
            value={search}
            onSearch={setSearch}
            placeholder={tr('Search staff or subject...', 'स्टाफ या विषय खोजें...')}
            className="max-w-xs"
          />
        </div>
        <VFDataTable columns={staffColumns} data={filteredStaff} />
      </VFCard>

      <VFCard className="p-2.5 space-y-2">
        <div>
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            {tr('Section Class Teacher Assignments', 'सेक्शन क्लास टीचर आवंटन')}
          </h3>
          <p className="text-xs text-muted-foreground">
            {tr(
              'Assign or change the Class Teacher for each Class & Section directly.',
              'प्रत्येक कक्षा और सेक्शन के लिए सीधे क्लास टीचर नियुक्त करें।',
            )}
          </p>
        </div>
        {flatSections.length === 0 ? (
          <VFEmptyState
            compact
            icon={<ShieldCheck className="h-5 w-5" />}
            title={tr('No sections found', 'कोई सेक्शन नहीं मिला')}
            description={tr('Create classes and sections in Academics first.', 'पहले एकेडमिक्स में कक्षा और सेक्शन बनाएं।')}
          />
        ) : (
          <VFDataTable columns={sectionColumns} data={flatSections} isLoading={classesQuery.isLoading} />
        )}
      </VFCard>
    </div>
  );
}
