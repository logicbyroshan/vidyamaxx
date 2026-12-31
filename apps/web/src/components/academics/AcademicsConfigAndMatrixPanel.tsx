import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  VFTabs,
  cn,
} from '@vidyafloww/ui';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import {
  BookOpen,
  Check,
  CheckCircle2,
  DoorOpen,
  ExternalLink,
  Layers,
  Pencil,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { confirmAction } from '../../lib/actionModal';
import { showToast } from '../../layouts/ToastContainer';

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
  class_teacher_name?: string;
  student_count?: number;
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
  syllabus_chapters?: number;
  teacher_in_charge: string;
  status: string;
}

interface GradeClassApiRow {
  id: string;
  code: string;
  name: string;
  stage: string;
  numeric_grade?: number;
  room_number: string;
  class_mentor_name: string;
  student_count?: number;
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

const CURRICULUM_TIERS = [
  'Core Compulsory',
  'Core Science',
  'Language & Comms',
  'Commerce Core',
  'Humanities Core',
  'Skill & IT',
  'Elective',
];

// ============================================================================
// 1. Class Teachers View (Dedicated Box/Card Grid in Academics)
// ============================================================================

export function ClassTeachersView() {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [search, setSearch] = React.useState('');
  const [filterMode, setFilterMode] = React.useState<'all' | 'assigned' | 'unassigned'>('all');
  const [savingSectionId, setSavingSectionId] = React.useState<string | null>(null);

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

  const updateTeacherMutation = useMutation({
    mutationFn: async ({ sectionId, teacherId }: { sectionId: string; teacherId: string | null }) => {
      setSavingSectionId(sectionId);
      return apiClient.patch(`/api/v1/academics/sections/${sectionId}/`, {
        class_teacher_id: teacherId || null,
      });
    },
    onSuccess: async () => {
      showToast({ type: 'success', title: tr('Class teacher updated.', 'क्लास टीचर अपडेट किया गया।') });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['academics', 'classes'] }),
        qc.invalidateQueries({ queryKey: ['academics-curriculum'] }),
        qc.invalidateQueries({ queryKey: ['students-classes-sections'] }),
      ]);
    },
    onError: (err: any) => {
      showToast({
        type: 'error',
        title: tr('Update Failed', 'अपडेट विफल'),
        description:
          err?.response?.data?.message ||
          tr('Failed to update class teacher.', 'क्लास टीचर अपडेट करने में विफल।'),
      });
    },
    onSettled: () => setSavingSectionId(null),
  });

  const staffOptions = React.useMemo(
    () => [
      { label: tr('— Unassigned —', '— अनावंटित —'), value: '' },
      ...(staffQuery.data ?? []).map((s) => ({
        label: s.employee_code ? `${s.full_name} (${s.employee_code})` : s.full_name,
        value: s.id,
      })),
    ],
    [staffQuery.data, isHindi],
  );

  const sortedClasses = React.useMemo(
    () =>
      [...(classesQuery.data ?? [])].sort(
        (a, b) => (a.numeric_grade ?? 999) - (b.numeric_grade ?? 999),
      ),
    [classesQuery.data],
  );

  const allSections = React.useMemo(
    () => sortedClasses.flatMap((c) => c.sections ?? []),
    [sortedClasses],
  );
  const totalSections = allSections.length;
  const assignedSections = allSections.filter((s) => Boolean(s.class_teacher_id)).length;
  const unassignedSections = Math.max(0, totalSections - assignedSections);
  const coveragePct = totalSections > 0 ? Math.round((assignedSections / totalSections) * 100) : 0;

  const filteredClasses = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedClasses
      .map((cls) => {
        const secs = (cls.sections ?? []).filter((sec) => {
          if (filterMode === 'assigned' && !sec.class_teacher_id) return false;
          if (filterMode === 'unassigned' && sec.class_teacher_id) return false;
          if (!q) return true;
          return [
            cls.name,
            cls.stage,
            sec.name,
            sec.room_number,
            sec.class_teacher_name || '',
            cls.class_mentor_name || '',
          ]
            .join(' ')
            .toLowerCase()
            .includes(q);
        });
        const classMatches =
          !q || [cls.name, cls.stage, cls.class_mentor_name].join(' ').toLowerCase().includes(q);
        if (secs.length === 0 && (filterMode !== 'all' || !classMatches)) return null;
        return { ...cls, filteredSections: secs };
      })
      .filter((c): c is GradeClassApiRow & { filteredSections: SectionApiRow[] } => Boolean(c));
  }, [sortedClasses, search, filterMode]);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard
          title={tr('Total Sections', 'कुल सेक्शन')}
          value={String(totalSections)}
          accentColor="none"
          icon={<Layers className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={tr('Assigned', 'आवंटित')}
          value={String(assignedSections)}
          accentColor="none"
          icon={<UserCheck className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={tr('Unassigned', 'अनावंटित')}
          value={String(unassignedSections)}
          accentColor="none"
          icon={<ShieldAlert className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={tr('Coverage', 'कवरेज')}
          value={`${coveragePct}%`}
          accentColor="none"
          icon={<ShieldCheck className="h-[18px] w-[18px]" />}
        />
      </div>

      <div className="flex items-center justify-between gap-2.5 flex-wrap shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
          <VFSearchBar
            size="sm"
            showShortcut={false}
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            placeholder={tr('Search class, section, room, or teacher...', 'कक्षा, सेक्शन या शिक्षक खोजें...')}
            className="w-64 sm:w-72"
          />
          <VFTabs
            variant="pills"
            activeTabId={filterMode}
            onTabChange={(id) => setFilterMode(id as typeof filterMode)}
            items={[
              { id: 'all', label: tr(`All (${totalSections})`, `सभी (${totalSections})`) },
              { id: 'assigned', label: tr(`Assigned (${assignedSections})`, `आवंटित (${assignedSections})`) },
              { id: 'unassigned', label: tr(`Unassigned (${unassignedSections})`, `अनावंटित (${unassignedSections})`) },
            ]}
          />
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pb-4">
        {classesQuery.isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-44 rounded-[4px] border border-border bg-white animate-pulse" />
            ))}
          </div>
        ) : classesQuery.isError ? (
          <VFEmptyState
            icon={<ShieldAlert className="h-7 w-7 text-muted-foreground" />}
            title={tr('Could not load classes', 'कक्षाएँ लोड नहीं हो सकीं')}
            description={tr('Please try again in a moment.', 'कृपया कुछ देर बाद पुनः प्रयास करें।')}
            primaryAction={{ label: tr('Retry', 'पुनः प्रयास'), onClick: () => void classesQuery.refetch() }}
          />
        ) : filteredClasses.length === 0 ? (
          <VFEmptyState
            icon={<ShieldCheck className="h-7 w-7 text-slate-400" />}
            title={tr('No matching class sections', 'कोई सेक्शन नहीं मिला')}
            description={tr(
              'Adjust your filter or create classes & sections in the Classes tab.',
              'फ़िल्टर बदलें या कक्षाएँ टैब में सेक्शन जोड़ें।',
            )}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredClasses.map((cls) => {
              const assignedInClass = cls.filteredSections.filter((s) => Boolean(s.class_teacher_id)).length;
              return (
                <VFCard
                  key={cls.id}
                  className="flex flex-col rounded-[4px]"
                  bodyClassName="p-3 space-y-2.5 flex-1 flex flex-col"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-black text-foreground truncate">{cls.name}</h3>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <VFBadge variant="outline" className="text-[10px] rounded-[4px]">
                          {cls.stage || 'General'}
                        </VFBadge>
                        {typeof cls.student_count === 'number' && (
                          <span className="text-[11px] text-muted-foreground font-mono">
                            {cls.student_count} {tr('students', 'छात्र')}
                          </span>
                        )}
                      </div>
                    </div>
                    <VFBadge
                      variant="outline"
                      className="text-[10px] shrink-0 font-mono rounded-[4px]"
                    >
                      {assignedInClass}/{cls.filteredSections.length}
                    </VFBadge>
                  </div>

                  {cls.filteredSections.length === 0 ? (
                    <div className="rounded-[4px] border border-dashed border-border bg-slate-50/70 p-3 text-xs text-muted-foreground text-center">
                      {tr('No sections added yet', 'अभी कोई सेक्शन नहीं है')}
                    </div>
                  ) : (
                    <div className="space-y-2 flex-1">
                      {cls.filteredSections.map((sec) => {
                        const hasTeacher = Boolean(sec.class_teacher_id);
                        return (
                          <div
                            key={sec.id}
                            className="rounded-[4px] border border-border bg-slate-50/70 p-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="px-1.5 py-0.5 rounded-[4px] bg-white border border-border font-black text-[11px] text-foreground">
                                  {tr('Sec', 'सेक्शन')} {sec.name}
                                </span>
                                {sec.room_number && (
                                  <span className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground font-mono">
                                    <DoorOpen className="h-3 w-3 text-muted-foreground" />
                                    {sec.room_number}
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                                {sec.student_count ?? 0}/{sec.capacity || 40}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <div className="flex-1 min-w-0">
                                <VFSelect
                                  size="sm"
                                  value={sec.class_teacher_id || ''}
                                  disabled={savingSectionId === sec.id}
                                  onChange={(e) =>
                                    updateTeacherMutation.mutate({
                                      sectionId: sec.id,
                                      teacherId: String(e.target.value) || null,
                                    })
                                  }
                                  options={staffOptions}
                                />
                              </div>
                              {hasTeacher && sec.class_teacher_id && (
                                <VFButton
                                  size="icon"
                                  variant="outline"
                                  className="h-8 w-8 shrink-0 bg-white"
                                  title={tr('Open Staff Profile', 'स्टाफ प्रोफ़ाइल खोलें')}
                                  aria-label={tr('Open Staff Profile', 'स्टाफ प्रोफ़ाइल खोलें')}
                                  onClick={() =>
                                    navigate({
                                      to: '/teachers/$staffId',
                                      params: { staffId: String(sec.class_teacher_id) },
                                    })
                                  }
                                >
                                  <ExternalLink className="h-3.5 w-3.5 text-slate-600" />
                                </VFButton>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </VFCard>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// Keep alias for any legacy import
export const ClassConfigurationsView = ClassTeachersView;

// ============================================================================
// 2. Subject & Teacher Mapping (Box/Card Grid by Class + Clean Mapping Form Drawer)
// ============================================================================

export function SubjectTeacherMatrixView() {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [search, setSearch] = React.useState('');
  const [classFilter, setClassFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'assigned' | 'unassigned'>('all');

  // Mapping Drawer state (Create or Edit)
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [editingMapping, setEditingMapping] = React.useState<
    (ClassSubjectMappingRow & { className: string }) | null
  >(null);
  const [subjectMode, setSubjectMode] = React.useState<'existing' | 'new'>('existing');
  const [formClassId, setFormClassId] = React.useState('');
  const [formSubjectId, setFormSubjectId] = React.useState('');
  const [formCustomCode, setFormCustomCode] = React.useState('');
  const [formCustomName, setFormCustomName] = React.useState('');
  const [formTier, setFormTier] = React.useState('Core Compulsory');
  const [formTeacherName, setFormTeacherName] = React.useState('');
  const [formPeriods, setFormPeriods] = React.useState('6');
  const [formTheoryMarks, setFormTheoryMarks] = React.useState('80');
  const [formInternalMarks, setFormInternalMarks] = React.useState('20');
  const [formChapters, setFormChapters] = React.useState('12');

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

  const sortedClasses = React.useMemo(
    () =>
      [...(classesQuery.data ?? [])].sort(
        (a, b) => (a.numeric_grade ?? 999) - (b.numeric_grade ?? 999),
      ),
    [classesQuery.data],
  );

  const teacherOptions = React.useMemo(
    () => [
      { label: tr('— Unassigned —', '— अनावंटित —'), value: '' },
      ...(staffQuery.data ?? []).map((s) => ({
        label: s.employee_code ? `${s.full_name} (${s.employee_code})` : s.full_name,
        value: s.full_name,
      })),
    ],
    [staffQuery.data, isHindi],
  );

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editingMapping) {
        return apiClient.patch(`/api/v1/academics/class-subjects/${editingMapping.id}/`, {
          teacher_in_charge: formTeacherName,
          weekly_periods: Math.max(1, Number(formPeriods) || 6),
          theory_marks: Math.max(0, Number(formTheoryMarks) || 0),
          internal_marks: Math.max(0, Number(formInternalMarks) || 0),
          syllabus_chapters: Math.max(1, Number(formChapters) || 12),
        });
      }
      if (!formClassId) throw new Error(tr('Please select a class.', 'कृपया कक्षा चुनें।'));
      let subjectCode = '';
      let subjectName = '';
      let tier = formTier;
      if (subjectMode === 'existing') {
        const subj = (subjectsQuery.data ?? []).find((s) => s.id === formSubjectId);
        if (!subj) throw new Error(tr('Please select a subject.', 'कृपया विषय चुनें।'));
        subjectCode = subj.code;
        subjectName = subj.name;
        tier = subj.curriculum_tier || formTier;
      } else {
        subjectCode = formCustomCode.trim().toUpperCase();
        subjectName = formCustomName.trim();
        if (!subjectCode || !subjectName) {
          throw new Error(tr('Enter subject code and name.', 'विषय कोड और नाम दर्ज करें।'));
        }
      }
      return apiClient.post('/api/v1/academics/class-subjects/', {
        grade_class_id: formClassId,
        subject_code: subjectCode,
        subject_name: subjectName,
        curriculum_tier: tier,
        teacher_in_charge: formTeacherName,
        weekly_periods: Math.max(1, Number(formPeriods) || 6),
        theory_marks: Math.max(0, Number(formTheoryMarks) || 0),
        internal_marks: Math.max(0, Number(formInternalMarks) || 0),
        syllabus_chapters: Math.max(1, Number(formChapters) || 12),
      });
    },
    onSuccess: async () => {
      showToast({
        type: 'success',
        title: editingMapping
          ? tr('Subject-teacher mapping updated.', 'विषय-शिक्षक मैपिंग अपडेट हुई।')
          : tr('Subject mapped to class.', 'विषय कक्षा में जोड़ा गया।'),
      });
      setDrawerOpen(false);
      setEditingMapping(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['academics', 'classes'] }),
        qc.invalidateQueries({ queryKey: ['academics', 'subjects-master'] }),
        qc.invalidateQueries({ queryKey: ['academics-curriculum'] }),
      ]);
    },
    onError: (err: any) => {
      showToast({
        type: 'error',
        title: tr('Save Failed', 'सहेजने में विफल'),
        description:
          err?.response?.data?.message ||
          err?.message ||
          tr('Failed to save mapping.', 'मैपिंग सहेजने में विफल।'),
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (mappingId: string) =>
      apiClient.delete(`/api/v1/academics/class-subjects/${mappingId}/`),
    onSuccess: async () => {
      showToast({ type: 'success', title: tr('Subject removed from class.', 'विषय कक्षा से हटाया गया।') });
      setDrawerOpen(false);
      setEditingMapping(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['academics', 'classes'] }),
        qc.invalidateQueries({ queryKey: ['academics-curriculum'] }),
      ]);
    },
    onError: (err: any) => {
      showToast({
        type: 'error',
        title: tr('Remove Failed', 'हटाने में विफल'),
        description:
          err?.response?.data?.message ||
          tr('Failed to remove mapping.', 'मैपिंग हटाने में विफल।'),
      });
    },
  });

  const openCreateDrawer = (presetClassId = '') => {
    setEditingMapping(null);
    setSubjectMode((subjectsQuery.data ?? []).length > 0 ? 'existing' : 'new');
    setFormClassId(presetClassId || classFilter || sortedClasses[0]?.id || '');
    setFormSubjectId('');
    setFormCustomCode('');
    setFormCustomName('');
    setFormTier('Core Compulsory');
    setFormTeacherName('');
    setFormPeriods('6');
    setFormTheoryMarks('80');
    setFormInternalMarks('20');
    setFormChapters('12');
    setDrawerOpen(true);
  };

  const openEditDrawer = (cls: GradeClassApiRow, m: ClassSubjectMappingRow) => {
    setEditingMapping({ ...m, className: cls.name });
    setFormClassId(cls.id);
    setFormTeacherName(m.teacher_in_charge || '');
    setFormPeriods(String(m.weekly_periods ?? 6));
    setFormTheoryMarks(String(m.theory_marks ?? 80));
    setFormInternalMarks(String(m.internal_marks ?? 20));
    setFormChapters(String(m.syllabus_chapters ?? 12));
    setDrawerOpen(true);
  };

  const handleDeleteMapping = async () => {
    if (!editingMapping) return;
    const ok = await confirmAction({
      title: tr('Remove Subject Mapping?', 'विषय मैपिंग हटाएँ?'),
      description: tr(
        `Remove ${editingMapping.subject_name} from ${editingMapping.className}?`,
        `${editingMapping.className} से ${editingMapping.subject_name} हटाएँ?`,
      ),
      confirmLabel: tr('Remove', 'हटाएँ'),
      cancelLabel: tr('Cancel', 'रद्द करें'),
      variant: 'danger',
    });
    if (!ok) return;
    deleteMutation.mutate(editingMapping.id);
  };

  // KPIs across all classes
  const allMappings = React.useMemo(
    () => sortedClasses.flatMap((c) => c.subject_mappings ?? []),
    [sortedClasses],
  );
  const totalMappings = allMappings.length;
  const assignedCount = allMappings.filter((m) => Boolean((m.teacher_in_charge || '').trim())).length;
  const unassignedCount = Math.max(0, totalMappings - assignedCount);
  const activeTeachersCount = new Set(
    allMappings.map((m) => (m.teacher_in_charge || '').trim()).filter(Boolean),
  ).size;

  const filteredClassBoxes = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedClasses
      .filter((cls) => (!classFilter ? true : cls.id === classFilter))
      .map((cls) => {
        const mappings = (cls.subject_mappings ?? []).filter((m) => {
          const isAssigned = Boolean((m.teacher_in_charge || '').trim());
          if (statusFilter === 'assigned' && !isAssigned) return false;
          if (statusFilter === 'unassigned' && isAssigned) return false;
          if (!q) return true;
          return [cls.name, m.subject_name, m.subject_code, m.teacher_in_charge, m.curriculum_tier]
            .join(' ')
            .toLowerCase()
            .includes(q);
        });
        if (q && mappings.length === 0 && !cls.name.toLowerCase().includes(q)) return null;
        if (statusFilter !== 'all' && mappings.length === 0) return null;
        return { ...cls, filteredMappings: mappings };
      })
      .filter(
        (c): c is GradeClassApiRow & { filteredMappings: ClassSubjectMappingRow[] } => Boolean(c),
      );
  }, [sortedClasses, search, classFilter, statusFilter]);

  const effectiveTeacherOptions = React.useMemo(() => {
    if (formTeacherName && !teacherOptions.some((o) => o.value === formTeacherName)) {
      return [...teacherOptions, { label: formTeacherName, value: formTeacherName }];
    }
    return teacherOptions;
  }, [teacherOptions, formTeacherName]);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard
          title={tr('Total Mappings', 'कुल मैपिंग')}
          value={String(totalMappings)}
          accentColor="none"
          icon={<BookOpen className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={tr('Teachers Assigned', 'शिक्षक आवंटित')}
          value={String(assignedCount)}
          accentColor="none"
          icon={<CheckCircle2 className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={tr('Unassigned', 'अनावंटित')}
          value={String(unassignedCount)}
          accentColor="none"
          icon={<ShieldAlert className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={tr('Active Teachers', 'सक्रिय शिक्षक')}
          value={String(activeTeachersCount)}
          accentColor="none"
          icon={<Users className="h-[18px] w-[18px]" />}
        />
      </div>

      <div className="flex items-center justify-between gap-2.5 flex-wrap shrink-0">
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
          <VFSearchBar
            size="sm"
            showShortcut={false}
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            placeholder={tr('Search class, subject, or teacher...', 'कक्षा, विषय या शिक्षक खोजें...')}
            className="w-60 sm:w-64"
          />
          <div className="w-40">
            <VFSelect
              size="sm"
              value={classFilter}
              onChange={(e) => setClassFilter(String(e.target.value))}
              options={[
                { label: tr('All Classes', 'सभी कक्षाएँ'), value: '' },
                ...sortedClasses.map((c) => ({ label: c.name, value: c.id })),
              ]}
            />
          </div>
          <VFTabs
            variant="pills"
            activeTabId={statusFilter}
            onTabChange={(id) => setStatusFilter(id as typeof statusFilter)}
            items={[
              { id: 'all', label: tr('All', 'सभी') },
              { id: 'assigned', label: tr('Assigned', 'आवंटित') },
              { id: 'unassigned', label: tr('Unassigned', 'अनावंटित') },
            ]}
          />
        </div>
        <VFButton
          size="sm"
          leftIcon={<Plus className="h-3.5 w-3.5" />}
          onClick={() => openCreateDrawer()}
        >
          {tr('Map Subject & Teacher', 'विषय व शिक्षक जोड़ें')}
        </VFButton>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pb-4">
        {classesQuery.isLoading ? (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-52 rounded-[4px] border border-border bg-white animate-pulse" />
            ))}
          </div>
        ) : classesQuery.isError ? (
          <VFEmptyState
            icon={<ShieldAlert className="h-7 w-7 text-muted-foreground" />}
            title={tr('Could not load subject mappings', 'विषय मैपिंग लोड नहीं हो सकी')}
            description={tr('Please try again in a moment.', 'कृपया कुछ देर बाद पुनः प्रयास करें।')}
            primaryAction={{ label: tr('Retry', 'पुनः प्रयास'), onClick: () => void classesQuery.refetch() }}
          />
        ) : filteredClassBoxes.length === 0 ? (
          <VFEmptyState
            icon={<BookOpen className="h-7 w-7 text-slate-400" />}
            title={tr('No subject-teacher mappings found', 'कोई विषय-शिक्षक मैपिंग नहीं मिली')}
            description={tr(
              'Click "Map Subject & Teacher" to link subjects and teachers to classes.',
              'कक्षा में विषय व शिक्षक जोड़ने के लिए ऊपर बटन पर क्लिक करें।',
            )}
          />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {filteredClassBoxes.map((cls) => {
              const totalPeriods = cls.filteredMappings.reduce(
                (acc, m) => acc + (Number(m.weekly_periods) || 0),
                0,
              );
              return (
                <VFCard
                  key={cls.id}
                  className="flex flex-col rounded-[4px]"
                  bodyClassName="p-3 space-y-2.5 flex-1 flex flex-col"
                >
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-border/70">
                    <div className="min-w-0 flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-black text-foreground truncate">{cls.name}</h3>
                      <VFBadge variant="outline" className="text-[10px] rounded-[4px]">
                        {cls.stage || 'General'}
                      </VFBadge>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        {cls.filteredMappings.length} {tr('subjects', 'विषय')} · {totalPeriods} {tr('p/wk', 'पीरियड')}
                      </span>
                    </div>
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs shrink-0 rounded-[4px]"
                      leftIcon={<Plus className="h-3 w-3" />}
                      onClick={() => openCreateDrawer(cls.id)}
                    >
                      {tr('Add', 'जोड़ें')}
                    </VFButton>
                  </div>

                  {cls.filteredMappings.length === 0 ? (
                    <div className="rounded-[4px] border border-dashed border-border bg-slate-50/70 p-4 text-xs text-muted-foreground text-center flex-1 flex items-center justify-center">
                      {tr('No subjects mapped to this class yet.', 'इस कक्षा में अभी कोई विषय मैप नहीं है।')}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {cls.filteredMappings.map((m) => {
                        const teacher = (m.teacher_in_charge || '').trim();
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => openEditDrawer(cls, m)}
                            className={cn(
                              'group text-left rounded-[4px] border p-2.5 transition-colors cursor-pointer space-y-1.5',
                              teacher
                                ? 'border-border bg-white hover:border-slate-400 hover:bg-slate-50'
                                : 'border-dashed border-slate-300 bg-slate-50/60 hover:border-slate-500',
                            )}
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-foreground truncate">
                                  {m.subject_name}
                                </div>
                                <div className="text-[10px] font-mono text-muted-foreground">
                                  {m.subject_code} · {m.weekly_periods} {tr('p/wk', 'पी/स')} · {m.theory_marks}+{m.internal_marks}
                                </div>
                              </div>
                              <Pencil className="h-3 w-3 text-slate-400 group-hover:text-foreground shrink-0 mt-0.5 transition-colors" />
                            </div>
                            <div className="flex items-center gap-1.5 pt-0.5">
                              {teacher ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-slate-100 border border-border text-[11px] font-semibold text-foreground truncate max-w-full">
                                  <UserCheck className="h-3 w-3 shrink-0 text-muted-foreground" />
                                  <span className="truncate">{teacher}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-white border border-dashed border-slate-300 text-[11px] font-medium text-muted-foreground">
                                  <ShieldAlert className="h-3 w-3 shrink-0" />
                                  {tr('Assign Teacher', 'शिक्षक चुनें')}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </VFCard>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Subject-Teacher Mapping Drawer */}
      <VFDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={
          editingMapping
            ? tr(
                `Edit ${editingMapping.subject_name} · ${editingMapping.className}`,
                `${editingMapping.subject_name} संपादित करें`,
              )
            : tr('Map Subject & Teacher to Class', 'कक्षा में विषय व शिक्षक जोड़ें')
        }
        description={
          editingMapping
            ? tr('Reassign teacher, update weekly periods, or remove mapping.', 'शिक्षक बदलें, पीरियड अपडेट करें या हटाएँ।')
            : tr('Pick an existing subject or create a new one, then assign a teacher.', 'मौजूदा या नया विषय चुनें और शिक्षक नियुक्त करें।')
        }
        className="max-w-md"
        footerActions={
          <div className="flex items-center justify-between gap-2 w-full">
            {editingMapping ? (
              <VFButton
                size="sm"
                variant="danger"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                isLoading={deleteMutation.isPending}
                onClick={() => void handleDeleteMapping()}
              >
                {tr('Remove', 'हटाएँ')}
              </VFButton>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <VFButton size="sm" variant="outline" onClick={() => setDrawerOpen(false)}>
                {tr('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                size="sm"
                leftIcon={<Check className="h-3.5 w-3.5" />}
                isLoading={saveMutation.isPending}
                onClick={() => saveMutation.mutate()}
              >
                {editingMapping ? tr('Save Changes', 'बदलाव सहेजें') : tr('Map Subject', 'मैप करें')}
              </VFButton>
            </div>
          </div>
        }
      >
        <div className="space-y-3 p-1">
          {!editingMapping && (
            <>
              <VFSelect
                label={tr('Class', 'कक्षा')}
                value={formClassId}
                onChange={(e) => setFormClassId(String(e.target.value))}
                options={[
                  { label: tr('Select class...', 'कक्षा चुनें...'), value: '' },
                  ...sortedClasses.map((c) => ({ label: c.name, value: c.id })),
                ]}
              />

              <VFTabs
                variant="pills"
                activeTabId={subjectMode}
                onTabChange={(id) => setSubjectMode(id as 'existing' | 'new')}
                items={[
                  { id: 'existing', label: tr('Existing Subject', 'मौजूदा विषय') },
                  { id: 'new', label: tr('New Subject', 'नया विषय') },
                ]}
              />

              {subjectMode === 'existing' ? (
                <VFSelect
                  label={tr('Subject', 'विषय')}
                  value={formSubjectId}
                  onChange={(e) => setFormSubjectId(String(e.target.value))}
                  options={[
                    { label: tr('Select subject...', 'विषय चुनें...'), value: '' },
                    ...(subjectsQuery.data ?? []).map((s) => ({
                      label: `${s.name} (${s.code})`,
                      value: s.id,
                    })),
                  ]}
                />
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  <VFInput
                    label={tr('Code', 'कोड')}
                    value={formCustomCode}
                    onChange={(e) => setFormCustomCode(e.target.value)}
                    placeholder="MATH"
                  />
                  <div className="col-span-2">
                    <VFInput
                      label={tr('Subject Name', 'विषय का नाम')}
                      value={formCustomName}
                      onChange={(e) => setFormCustomName(e.target.value)}
                      placeholder="Mathematics"
                    />
                  </div>
                </div>
              )}

              <VFSelect
                label={tr('Curriculum Category', 'विषय श्रेणी')}
                value={formTier}
                onChange={(e) => setFormTier(String(e.target.value))}
                options={CURRICULUM_TIERS.map((tier) => ({ label: tier, value: tier }))}
              />
            </>
          )}

          <div className="flex items-end gap-1.5">
            <div className="flex-1 min-w-0">
              <VFSelect
                label={tr('Assigned Subject Teacher', 'नियुक्त विषय शिक्षक')}
                value={formTeacherName}
                onChange={(e) => setFormTeacherName(String(e.target.value))}
                options={effectiveTeacherOptions}
              />
            </div>
            {(() => {
              const matched = (staffQuery.data ?? []).find(
                (s) => s.full_name.trim().toLowerCase() === formTeacherName.trim().toLowerCase(),
              );
              return matched ? (
                <VFButton
                  size="icon"
                  variant="outline"
                  className="h-9 w-9 shrink-0"
                  title={tr('Open Staff Profile', 'स्टाफ प्रोफ़ाइल खोलें')}
                  aria-label={tr('Open Staff Profile', 'स्टाफ प्रोफ़ाइल खोलें')}
                  onClick={() => {
                    setDrawerOpen(false);
                    void navigate({
                      to: '/teachers/$staffId',
                      params: { staffId: String(matched.id) },
                    });
                  }}
                >
                  <ExternalLink className="h-3.5 w-3.5 text-slate-700" />
                </VFButton>
              ) : null;
            })()}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <VFInput
              label={tr('Weekly Periods', 'साप्ताहिक पीरियड')}
              type="number"
              min={1}
              max={20}
              value={formPeriods}
              onChange={(e) => setFormPeriods(e.target.value)}
            />
            <VFInput
              label={tr('Syllabus Chapters', 'अध्याय संख्या')}
              type="number"
              min={1}
              max={60}
              value={formChapters}
              onChange={(e) => setFormChapters(e.target.value)}
            />
            <VFInput
              label={tr('Theory Marks', 'सैद्धांतिक अंक')}
              type="number"
              min={0}
              max={200}
              value={formTheoryMarks}
              onChange={(e) => setFormTheoryMarks(e.target.value)}
            />
            <VFInput
              label={tr('Internal / Practical', 'आंतरिक / प्रैक्टिकल')}
              type="number"
              min={0}
              max={100}
              value={formInternalMarks}
              onChange={(e) => setFormInternalMarks(e.target.value)}
            />
          </div>
        </div>
      </VFDrawer>
    </div>
  );
}
