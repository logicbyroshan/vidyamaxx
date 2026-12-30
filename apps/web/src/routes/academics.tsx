import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  VFPageContainer,
  VFPageToolbar,
  VFCard,
  VFBadge,
  VFButton,
  VFDataTable,
  VFEmptyState,
  VFSearchBar,
  VFSelect,
  VFInput,
  VFDatePicker,
  VFDrawer,
  VFTextarea,
  VFTabs,
  VFCheckbox,
  VFConfirmDialog,
} from '@vidyafloww/ui';
import {
  BookOpen,
  Book,
  Plus,
  Check,
  Grid,
  Download,
  Edit2,
  Trash2,
  Calendar,
  UserCheck,
  ClipboardCheck,
  Users,
  Megaphone,
  Clock,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { API_ENDPOINTS, ROLES, SUBSYSTEMS, getEffectiveRoles, getSubsystemUrl } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { AcademicsParityPanel } from '../components/academics/AcademicsParityPanel';
import { StudentSyllabusView } from '../components/academics/StudentSyllabusView';
import {
  ClassTeachersView,
  SubjectTeacherMatrixView,
} from '../components/academics/AcademicsConfigAndMatrixPanel';
import { StudentClassSectionView } from '../components/students/StudentSubViews';
import { StudentHousesView } from '../components/students/StudentHousesView';

export const Route = createFileRoute('/academics')({
  validateSearch: (search: Record<string, unknown>): { view?: string } => ({
    ...(typeof search.view === 'string' ? { view: search.view } : {}),
  }),
  component: AcademicsPage,
});

export interface PrescribedBook {
  id: string;
  title: string;
  publisher: string;
  type: 'Textbook' | 'Supplementary' | 'Lab Manual' | 'Exemplar' | 'Workbook';
  edition: string;
  code: string;
  isMandatory: boolean;
  digitalAccess: string;
  chapters: string[];
}

export interface ClassSubject {
  mappingId?: string;
  code: string;
  name: string;
  type: 'Core Compulsory' | 'Core Science' | 'Language & Comms' | 'Commerce Core' | 'Skill & IT' | 'Humanities Core' | 'Elective';
  weeklyPeriods: number;
  theoryMarks: number;
  internalMarks: number;
  teacherInCharge: string;
  syllabusChapters: number;
  book?: PrescribedBook;
  status?: 'Active' | 'Elective';
}

export interface ClassSectionInfo {
  id?: string;
  name: string;
  room_number?: string;
  class_teacher_id?: string | null;
}

export interface ClassProfile {
  serverId?: string;
  classCode?: string;
  classId: string;
  className: string;
  hindiClassName: string;
  stage: string;
  sections: string[];
  sectionDetails?: ClassSectionInfo[];
  classMentor: string;
  room: string;
  totalStudents: number;
  subjects: ClassSubject[];
}

export interface AcademicMilestone {
  id: string;
  gradeClassId?: string;
  classId: string;
  title: string;
  term: string;
  startDate: string;
  endDate: string;
  targetSyllabusCoverage: number;
  assessmentType: 'Mid-Term Exam' | 'Periodic Test' | 'Pre-Board Exam' | 'Final CBSE Board' | 'Internal Assessment & Practical';
  status: 'In Progress' | 'Upcoming' | 'Scheduled' | 'Completed';
  notes?: string;
}

const CURRICULUM_URL = '/api/v1/academics/curriculum/';

interface ClassTeacherNotes {
  monitors: string;
  roomNote: string;
  ptmNote: string;
  remarks: string;
}

interface SyllabusChapter {
  id: string;
  title: string;
  completed: boolean;
}

interface CurriculumSnapshot {
  chapters: Record<string, SyllabusChapter[]>;
  notes: Record<string, ClassTeacherNotes>;
  editable_subjects: string[];
  class_teacher_grades: string[];
}

export default function AcademicsPage() {
  const school = useGlobalStore((s) => s.activeMembership?.school_id ?? s.currentUser?.active_school_id);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const activeMembership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const hasStaffOrAdminRole =
    effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
    effectiveRoles.includes(ROLES.PRINCIPAL) ||
    effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) ||
    effectiveRoles.includes(ROLES.PLATFORM_ADMIN) ||
    effectiveRoles.includes(ROLES.PLATFORM_EXECUTIVE) ||
    effectiveRoles.includes(ROLES.TEACHER);
  const isStudentRole =
    !hasStaffOrAdminRole &&
    (effectiveRoles.includes(ROLES.STUDENT) || effectiveRoles.includes(ROLES.PARENT));
  const scope = JSON.stringify([school, branch, activeMembership?.id]);
  if (isStudentRole) {
    return <StudentSyllabusView key={scope} scope={scope} />;
  }
  return <AcademicsWorkspace key={scope} scope={scope} />;
}

function AcademicsWorkspace({ scope }: { scope: string }) {
  const { addNotification, activeMembership, memberships, currentUser } = useGlobalStore();
  const navigate = useNavigate();
  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const hasAdminOrExecRole =
    effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
    effectiveRoles.includes(ROLES.PRINCIPAL) ||
    effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) ||
    effectiveRoles.includes(ROLES.PLATFORM_ADMIN) ||
    effectiveRoles.includes(ROLES.PLATFORM_EXECUTIVE);
  const isTeacher =
    effectiveRoles.length > 0
      ? effectiveRoles.includes(ROLES.TEACHER) && !hasAdminOrExecRole
      : (activeMembership?.user_type || currentUser?.user_type) === ROLES.TEACHER;
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const currentTeacherName = (currentUser?.full_name || '').trim().toLowerCase();
  const currentTeacherId = currentUser?.id ? String(currentUser.id) : '';

  React.useEffect(() => {
    document.title = (isHindi ? 'अकादमिक्स' : 'Academics') + ' \u2013 AdarshFlow';
  }, [isHindi]);

  // Selected Class & Views (starts on Classes directory hub)
  const [openedClassId, setOpenedClassId] = React.useState<string | null>(null);
  const [classSearch, setClassSearch] = React.useState('');
  const [classFilterMode, setClassFilterMode] = React.useState<'all' | 'ct'>('all');
  const [selectedClassId, setSelectedClassId] = React.useState<string>('');
  const [activeView, setActiveView] = React.useState<'subjects' | 'overview' | 'class-teacher'>('subjects');
  const [classesData, setClassesData] = React.useState<Record<string, ClassProfile>>({});
  const [isLoadingClasses, setIsLoadingClasses] = React.useState<boolean>(true);
  const [teacherSubjectsByClass, setTeacherSubjectsByClass] = React.useState<Record<string, string[]>>({});
  const [loadedBackendClassKeys, setLoadedBackendClassKeys] = React.useState<string[]>([]);

  const queryClient = useQueryClient();
  const curriculumKey = ['academics-curriculum', scope] as const;
  const curriculum = useQuery({
    queryKey: curriculumKey,
    enabled: hasAdminOrExecRole || isTeacher,
    retry: false,
    queryFn: async ({ signal }) => (await apiClient.get<CurriculumSnapshot>(CURRICULUM_URL, { signal })).data,
  });
  const [isCtNotesDrawerOpen, setIsCtNotesDrawerOpen] = React.useState(false);
  const [ctNotesForm, setCtNotesForm] = React.useState<ClassTeacherNotes>({
    monitors: '',
    roomNote: '',
    ptmNote: '',
    remarks: '',
  });
  const [syllabusTarget, setSyllabusTarget] = React.useState<ClassSubject | null>(null);
  const [newChapterTitle, setNewChapterTitle] = React.useState('');
  const chapterSave = useMutation({
    mutationFn: async ({ id, chapters }: { id: string; chapters: SyllabusChapter[] }) =>
      (await apiClient.put<{ chapters: SyllabusChapter[] }>(`${CURRICULUM_URL}subjects/${id}/`, { chapters })).data,
    onSuccess: ({ chapters }, { id }) => {
      queryClient.setQueryData<CurriculumSnapshot>(curriculumKey, (previous) =>
        previous && { ...previous, chapters: { ...previous.chapters, [id]: chapters } },
      );
    },
    onError: () => toast.error(isHindi ? 'पाठ्यक्रम सहेजा नहीं जा सका।' : 'Could not save syllabus progress.'),
  });
  const noteSave = useMutation({
    mutationFn: async ({ id, content }: { id: string; content: ClassTeacherNotes }) =>
      (await apiClient.put<ClassTeacherNotes>(`${CURRICULUM_URL}class-notes/${id}/`, content)).data,
    onSuccess: (content, { id }) => {
      queryClient.setQueryData<CurriculumSnapshot>(curriculumKey, (previous) =>
        previous && { ...previous, notes: { ...previous.notes, [id]: content } },
      );
      setIsCtNotesDrawerOpen(false);
      toast.success(isHindi ? 'क्लास टीचर नोट्स सहेजे गए' : 'Class Teacher Notes Saved');
    },
    onError: () => toast.error(isHindi ? 'नोट्स सहेजे नहीं जा सके।' : 'Could not save class teacher notes.'),
  });

  const getChaptersForSubject = (sub: ClassSubject): SyllabusChapter[] => {
    const saved = sub.mappingId ? curriculum.data?.chapters[sub.mappingId] : undefined;
    if (saved) return saved;
    if (sub.book?.chapters?.length) {
      return sub.book.chapters.map((ch, idx) => ({ id: `ch-${idx}`, title: ch, completed: false }));
    }
    return Array.from({ length: Math.min(sub.syllabusChapters || 5, 12) }, (_, idx) => ({
      id: `ch-${idx}`,
      title: `Chapter ${idx + 1}`,
      completed: false,
    }));
  };
  const persistChapters = (sub: ClassSubject, chapters: SyllabusChapter[], clearTitle = false) => {
    if (!sub.mappingId || chapterSave.isPending) return;
    chapterSave.mutate({ id: sub.mappingId, chapters }, {
      onSuccess: () => { if (clearTitle) setNewChapterTitle(''); },
    });
  };

  const normalizeGradeKey = React.useCallback((raw?: string): string => {
    const cleaned = (raw || '').trim();
    if (!cleaned) return '';
    const withoutPrefix = cleaned.toLowerCase().startsWith('class ') ? cleaned.slice(6).trim() : cleaned;
    // Strip section suffix e.g. "10-A" -> "10", keep stream labels if present
    const dashMatch = withoutPrefix.match(/^(\d+)\s*[-]\s*[A-Za-z0-9]+$/);
    if (dashMatch) return `Class ${dashMatch[1]}`;
    return withoutPrefix.toLowerCase().startsWith('class') ? withoutPrefix : `Class ${withoutPrefix}`;
  }, []);

  const isClassTeacherForProfile = React.useCallback(
    (cls: ClassProfile) => Boolean(cls.serverId && curriculum.data?.class_teacher_grades.includes(cls.serverId)),
    [curriculum.data],
  );

  const getOwnedSectionLabels = React.useCallback(
    (cls: ClassProfile): string[] => (cls.sectionDetails || [])
      .filter((section) => currentTeacherId && section.class_teacher_id === currentTeacherId)
      .map((section) => `${cls.className}-${section.name}`),
    [currentTeacherId],
  );

  const canTeacherEditSubject = React.useCallback(
    (sub: ClassSubject): boolean => Boolean(sub.mappingId && curriculum.data?.editable_subjects.includes(sub.mappingId)),
    [curriculum.data],
  );

  const baseClassOptions = React.useMemo(() => {
    const keys = Array.from(new Set([...Object.keys(classesData)]));
    return keys.map((k) => {
      const prof = classesData[k];
      return {
        label: isHindi ? `${prof?.hindiClassName || k}` : `${prof?.className || k}`,
        value: k,
      };
    });
  }, [classesData, isHindi]);

  const classOptions = React.useMemo(() => {
    if (!isTeacher) {
      return baseClassOptions;
    }
    const relevantKeys = new Set<string>();
    for (const key of Object.keys(classesData)) {
      const prof = classesData[key];
      if (!prof) continue;
      if (isClassTeacherForProfile(prof)) relevantKeys.add(key);
      if (teacherSubjectsByClass[key]?.length) relevantKeys.add(key);
      if (prof.subjects.some((s) => currentTeacherName && (s.teacherInCharge || '').trim().toLowerCase() === currentTeacherName)) {
        relevantKeys.add(key);
      }
    }
    const finalKeys =
      relevantKeys.size > 0
        ? Array.from(relevantKeys)
        : loadedBackendClassKeys;

    return finalKeys.map((k) => {
      const prof = classesData[k];
      const baseLabel = isHindi ? prof?.hindiClassName || k : prof?.className || k;
      const ct = prof ? isClassTeacherForProfile(prof) : false;
      return {
        label: ct
          ? `${baseLabel} · ${isHindi ? 'क्लास टीचर' : 'Class Teacher'}`
          : baseLabel,
        value: k,
      };
    });
  }, [
    isTeacher,
    classesData,
    isClassTeacherForProfile,
    teacherSubjectsByClass,
    currentTeacherName,
    loadedBackendClassKeys,
    baseClassOptions,
    isHindi,
  ]);

  // Keep selectedClassId inside classOptions
  // Use useLocation() instead of Route.useSearch() so AcademicsPage also works safely
  // when embedded by AppShell under merged routes such as /timetable?view=academics.
  const location = useLocation();
  const searchView = React.useMemo(() => {
    try {
      return new URLSearchParams(location.searchStr || '').get('view') || undefined;
    } catch {
      return undefined;
    }
  }, [location.searchStr]);
  const validDirectoryTabs = [
    'classes',
    'class-teachers',
    'class-configs',
    'subject-matrix',
    'houses',
    'syllabus',
    'masters',
    'optional',
  ] as const;
  type DirectoryTab = (typeof validDirectoryTabs)[number];
  const [directoryTab, setDirectoryTab] = React.useState<DirectoryTab>(() =>
    validDirectoryTabs.includes(searchView as DirectoryTab) ? (searchView as DirectoryTab) : 'classes',
  );
  React.useEffect(() => {
    if (searchView && validDirectoryTabs.includes(searchView as DirectoryTab)) {
      setDirectoryTab(searchView as DirectoryTab);
      setOpenedClassId(null);
    }
  }, [searchView]);
  const liveStaffQuery = useQuery({
    queryKey: ['staff', 'all-for-academics'],
    queryFn: async () =>
      extractApiList<{ id: string; employee_code: string; full_name: string }>(
        await apiClient.get(API_ENDPOINTS.STAFF.LIST, { params: { page_size: 100 } }),
      ),
  });
  React.useEffect(() => {
    if (classOptions.length === 0) return;
    if (!classOptions.some((o) => o.value === selectedClassId)) {
      setSelectedClassId(classOptions[0].value);
    }
  }, [classOptions, selectedClassId]);

  const emptyClassProfile: ClassProfile = {
    classId: selectedClassId || '',
    className: selectedClassId || '',
    hindiClassName: selectedClassId || '',
    stage: '',
    sections: [],
    classMentor: '',
    room: '',
    totalStudents: 0,
    subjects: [],
  };
  const currentClassProfile: ClassProfile = classesData[selectedClassId] || emptyClassProfile;
  const hasSelectedClass = Boolean(classesData[selectedClassId]);
  const subjects = currentClassProfile.subjects;
  const isClassTeacherOfSelected = isClassTeacherForProfile(currentClassProfile);
  const ownedSections = getOwnedSectionLabels(currentClassProfile);
  const currentCtNotes: ClassTeacherNotes = (currentClassProfile.serverId && curriculum.data?.notes[currentClassProfile.serverId]) || {
    monitors: '',
    roomNote: currentClassProfile.room || '',
    ptmNote: '',
    remarks: '',
  };

  // Switch off Class Teacher tab automatically when moving to a class where user isn't Class Teacher
  React.useEffect(() => {
    if (activeView === 'class-teacher' && !isClassTeacherOfSelected) {
      setActiveView('subjects');
    }
  }, [activeView, isClassTeacherOfSelected]);

  const openCtNotesDrawer = () => {
    setCtNotesForm(currentCtNotes);
    setIsCtNotesDrawerOpen(true);
  };

  const saveCtNotes = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!currentClassProfile.serverId || !isClassTeacherOfSelected || noteSave.isPending) return;
    noteSave.mutate({ id: currentClassProfile.serverId, content: ctNotesForm });
  };

  // ─── 1. SUBJECT DRAWER STATE (ADD / EDIT) ──────────────────────────────────
  const [isSubjectDrawerOpen, setIsSubjectDrawerOpen] = React.useState(false);
  const [editingSubject, setEditingSubject] = React.useState<ClassSubject | null>(null);
  const [subjectForm, setSubjectForm] = React.useState({
    code: '',
    name: '',
    type: 'Core Compulsory' as ClassSubject['type'],
    weeklyPeriods: 5,
    theoryMarks: 80,
    internalMarks: 20,
    teacherInCharge: '',
    syllabusChapters: 12,
  });

  // ─── 2. CLASS TEACHER & DETAILS DRAWER STATE ───────────────────────────────
  const [isClassDetailsDrawerOpen, setIsClassDetailsDrawerOpen] = React.useState(false);
  const [classDetailsForm, setClassDetailsForm] = React.useState({
    classMentor: '',
    room: '',
    totalStudents: 114,
    stage: '',
  });

  // ─── 3. ACADEMIC MILESTONES STATE & DRAWER ─────────────────────────────────
  const [milestones, setMilestones] = React.useState<AcademicMilestone[]>([]);
  const [isMilestoneDrawerOpen, setIsMilestoneDrawerOpen] = React.useState(false);
  const [deleteSubjectTarget, setDeleteSubjectTarget] = React.useState<{ code: string; name: string; mappingId?: string } | null>(null);
  const [deleteMilestoneTarget, setDeleteMilestoneTarget] = React.useState<{ id: string; title: string } | null>(null);

  // Sync classes & milestones from Django backend API (/api/v1/academics/)
  React.useEffect(() => {
    let active = true;
    setIsLoadingClasses(true);
    (async () => {
      try {
        const res = await apiClient.get(API_ENDPOINTS.ACADEMICS.CLASSES);
        const rows = extractApiList<{
          id: string;
          code: string;
          name: string;
          hindi_name?: string;
          stage?: string;
          class_mentor_name?: string;
          room_number?: string;
          sections?: Array<{ id?: string; name: string; room_number?: string; class_teacher_id?: string | null }>;
          subject_mappings?: Array<{
            id: string;
            subject_code: string;
            subject_name: string;
            curriculum_tier: ClassSubject['type'];
            weekly_periods: number;
            theory_marks: number;
            internal_marks: number;
            teacher_in_charge: string;
            syllabus_chapters: number;
            prescribed_book_json?: PrescribedBook;
          }>;
        }>(res);
        if (active) {
          const next: Record<string, ClassProfile> = {};
          const loadedKeys: string[] = [];
          for (const c of rows) {
            const key = c.name || c.code;
            loadedKeys.push(key);
            next[key] = {
              serverId: c.id,
              classCode: c.code,
              classId: key,
              className: c.name,
              hindiClassName: c.hindi_name || c.name,
              stage: c.stage || 'Secondary Wing',
              classMentor: c.class_mentor_name || '',
              room: c.room_number || '',
              totalStudents: 0,
              sectionDetails: c.sections ?? [],
              sections: (c.sections ?? []).map((s) => `${c.name}-${s.name}`),
              subjects: (c.subject_mappings ?? []).map((m) => ({
                mappingId: m.id,
                code: m.subject_code,
                name: m.subject_name,
                type: m.curriculum_tier || 'Core Compulsory',
                weeklyPeriods: m.weekly_periods,
                theoryMarks: m.theory_marks,
                internalMarks: m.internal_marks,
                teacherInCharge: m.teacher_in_charge || '',
                syllabusChapters: m.syllabus_chapters || 12,
                book: m.prescribed_book_json?.title ? m.prescribed_book_json : undefined,
                status: 'Active',
              })),
            };
          }
          setClassesData(next);
          setLoadedBackendClassKeys(loadedKeys);
        }
      } catch {
        if (active) {
          setClassesData({});
          setLoadedBackendClassKeys([]);
        }
      } finally {
        if (active) {
          setIsLoadingClasses(false);
        }
      }
      if (isTeacher) {
        try {
          const ttRes = await apiClient.get(API_ENDPOINTS.TIMETABLE.ENTRIES);
          const ttRows = extractApiList<{ class_section_label?: string; subject_name?: string }>(ttRes);
          if (active) {
            const map: Record<string, string[]> = {};
            for (const row of ttRows) {
              const key = normalizeGradeKey(row.class_section_label);
              const subj = (row.subject_name || '').trim().toLowerCase();
              if (!key || !subj) continue;
              if (!map[key]) map[key] = [];
              if (!map[key].includes(subj)) map[key].push(subj);
            }
            setTeacherSubjectsByClass(map);
          }
        } catch {
          // Ignore timetable scoping error gracefully
        }
      }
      try {
        const msRes = await apiClient.get(API_ENDPOINTS.ACADEMICS.MILESTONES);
        const msRows = extractApiList<{
          id: string;
          grade_class?: string;
          class_code?: string;
          title: string;
          term: string;
          start_date: string;
          end_date: string;
          target_syllabus_coverage: number;
          assessment_type: AcademicMilestone['assessmentType'];
          status: AcademicMilestone['status'];
          notes?: string;
        }>(msRes);
        if (active) {
          setMilestones(
            msRows.map((m) => ({
              id: m.id,
              gradeClassId: m.grade_class,
              classId: m.class_code || m.grade_class || '',
              title: m.title,
              term: m.term,
              startDate: m.start_date,
              endDate: m.end_date,
              targetSyllabusCoverage: m.target_syllabus_coverage,
              assessmentType: m.assessment_type,
              status: m.status,
              notes: m.notes,
            }))
          );
        }
      } catch {
        if (active) {
          setMilestones([]);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [isTeacher, normalizeGradeKey]);
  const [editingMilestone, setEditingMilestone] = React.useState<AcademicMilestone | null>(null);
  const [milestoneForm, setMilestoneForm] = React.useState({
    title: '',
    term: 'Term 1',
    startDate: '',
    endDate: '',
    targetSyllabusCoverage: 50,
    assessmentType: 'Mid-Term Exam' as AcademicMilestone['assessmentType'],
    status: 'Upcoming' as AcademicMilestone['status'],
    notes: '',
  });

  // ─── HANDLERS: EXPORT ──────────────────────────────────────────────────────
  const handleExport = () => {
    const headers = ['Subject Code', 'Subject Name', 'Curriculum Tier', 'Weekly Periods', 'Theory Marks', 'Internal Marks', 'Faculty In-Charge', 'Chapters', 'Prescribed Book'];
    const escapeCell = (v: unknown) => {
      const s = String(v ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csvRows = [
      headers.map(escapeCell).join(','),
      ...subjects.map((sub) =>
        [
          sub.code,
          sub.name,
          sub.type,
          sub.weeklyPeriods,
          sub.theoryMarks,
          sub.internalMarks,
          sub.teacherInCharge,
          sub.syllabusChapters,
          sub.book?.title || '',
        ]
          .map(escapeCell)
          .join(',')
      ),
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Curriculum_${currentClassProfile.className.replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    addNotification({
      title: isHindi ? 'करिकुलम & सब्जेक्ट लिस्ट एक्सपोर्ट हुई' : 'Curriculum & Subject List Exported',
      description: isHindi
        ? `${currentClassProfile.className} की ${subjects.length} सब्जेक्ट्स CSV के रूप में डाउनलोड हुईं।`
        : `Downloaded ${subjects.length} curriculum subjects for ${currentClassProfile.className} as CSV.`,
      type: 'success',
    });
  };

  // ─── HANDLERS: SUBJECTS (ADD / EDIT / DELETE) ───────────────────────────────
  const handleOpenAddSubject = () => {
    setEditingSubject(null);
    setSubjectForm({
      code: `SUB-${selectedClassId.replace('Class ', '')}-`,
      name: '',
      type: 'Core Compulsory',
      weeklyPeriods: 5,
      theoryMarks: 80,
      internalMarks: 20,
      teacherInCharge: currentClassProfile.classMentor || '',
      syllabusChapters: 12,
    });
    setIsSubjectDrawerOpen(true);
  };

  const handleOpenEditSubject = (sub: ClassSubject) => {
    setEditingSubject(sub);
    setSubjectForm({
      code: sub.code,
      name: sub.name,
      type: sub.type,
      weeklyPeriods: sub.weeklyPeriods,
      theoryMarks: sub.theoryMarks,
      internalMarks: sub.internalMarks,
      teacherInCharge: sub.teacherInCharge,
      syllabusChapters: sub.syllabusChapters,
    });
    setIsSubjectDrawerOpen(true);
  };

  const handleSaveSubject = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!subjectForm.name.trim() || !hasSelectedClass) return;

    const code = subjectForm.code.trim() || `SUB-${selectedClassId.replace('Class ', '')}-${subjectForm.name.substring(0, 3).toUpperCase()}`;

    if (!editingSubject) {
      const duplicateExists = (classesData[selectedClassId]?.subjects || currentClassProfile.subjects).some(
        (s) => s.code.toLowerCase() === code.toLowerCase()
      );
      if (duplicateExists) {
        addNotification({
          title: isHindi ? 'डुप्लिकेट सब्जेक्ट कोड' : 'Duplicate Subject Code',
          description: isHindi
            ? `कोड "${code}" इस क्लास में पहले से मौजूद है।`
            : `Subject code "${code}" already exists in ${currentClassProfile.className}.`,
          type: 'warning',
        });
        return;
      }
    }

    try {
      const { data } = await apiClient.post<{ mapping: { id: string } }>(API_ENDPOINTS.ACADEMICS.CLASS_SUBJECTS, {
        grade_class_id: currentClassProfile.serverId,
        class_code: currentClassProfile.classCode || selectedClassId,
        subject_code: code,
        subject_name: subjectForm.name.trim(),
        curriculum_tier: subjectForm.type,
        weekly_periods: Number(subjectForm.weeklyPeriods) || 5,
        theory_marks: Number(subjectForm.theoryMarks) || 80,
        internal_marks: Number(subjectForm.internalMarks) || 20,
        teacher_in_charge: subjectForm.teacherInCharge.trim() || currentClassProfile.classMentor,
        syllabus_chapters: Number(subjectForm.syllabusChapters) || 12,
      });

      const mappingId = data.mapping?.id;
      if (editingSubject) {
        setClassesData((prev) => {
          const cls = prev[selectedClassId] || currentClassProfile;
          return {
            ...prev,
            [selectedClassId]: {
              ...cls,
              subjects: cls.subjects.map((s) =>
                s.code === editingSubject.code
                  ? {
                      ...s,
                      mappingId: mappingId || s.mappingId,
                      code,
                      name: subjectForm.name.trim(),
                      type: subjectForm.type,
                      weeklyPeriods: Number(subjectForm.weeklyPeriods) || 5,
                      theoryMarks: Number(subjectForm.theoryMarks) || 80,
                      internalMarks: Number(subjectForm.internalMarks) || 20,
                      teacherInCharge: subjectForm.teacherInCharge.trim() || cls.classMentor,
                      syllabusChapters: Number(subjectForm.syllabusChapters) || 12,
                    }
                  : s
              ),
            },
          };
        });
        addNotification({
          title: isHindi ? 'सब्जेक्ट अपडेट हुआ' : 'Subject Updated',
          description: `Subject "${subjectForm.name}" was successfully updated for ${currentClassProfile.className}.`,
          type: 'success',
        });
      } else {
        const newSubjectRecord: ClassSubject = {
          mappingId,
          code,
          name: subjectForm.name.trim(),
          type: subjectForm.type,
          weeklyPeriods: Number(subjectForm.weeklyPeriods) || 5,
          theoryMarks: Number(subjectForm.theoryMarks) || 80,
          internalMarks: Number(subjectForm.internalMarks) || 20,
          teacherInCharge: subjectForm.teacherInCharge.trim() || currentClassProfile.classMentor,
          syllabusChapters: Number(subjectForm.syllabusChapters) || 12,
          book: {
            id: `BK-${Date.now()}`,
            title: `${subjectForm.name.trim()} – Prescribed Curriculum`,
            publisher: 'NCERT / CBSE Publications',
            type: 'Textbook',
            edition: '2026–27 Official Edition',
            code: `CBSE-${code}`,
            isMandatory: true,
            digitalAccess: 'Available in Central E-Library Repository',
            chapters: [],
          },
          status: 'Active',
        };
        setClassesData((prev) => {
          const cls = prev[selectedClassId] || currentClassProfile;
          return {
            ...prev,
            [selectedClassId]: {
              ...cls,
              subjects: [...cls.subjects, newSubjectRecord],
            },
          };
        });
        addNotification({
          title: isHindi ? 'नया सब्जेक्ट ऐड हुआ' : 'Subject Added',
          description: `Subject "${newSubjectRecord.name}" added to ${currentClassProfile.className}.`,
          type: 'success',
        });
      }
      void queryClient.invalidateQueries({ queryKey: curriculumKey });
      setIsSubjectDrawerOpen(false);
    } catch {
      toast.error(isHindi ? 'विषय सर्वर पर सहेजा नहीं जा सका।' : 'Could not save the subject to the server.');
    }
  };

  const handleDeleteSubject = async (code: string, name: string, mappingId?: string) => {
    const resolvedMappingId =
      mappingId || currentClassProfile.subjects.find((s) => s.code === code)?.mappingId;
    if (!resolvedMappingId) {
      toast.error(isHindi ? 'विषय हटाया नहीं जा सका।' : 'Could not remove subject without server mapping.');
      return;
    }
    try {
      await apiClient.delete(`/api/v1/academics/class-subjects/${resolvedMappingId}/`);
      setClassesData((prev) => {
        const cls = prev[selectedClassId];
        if (!cls) return prev;
        return {
          ...prev,
          [selectedClassId]: {
            ...cls,
            subjects: cls.subjects.filter((s) => s.code !== code && s.mappingId !== resolvedMappingId),
          },
        };
      });
      void queryClient.invalidateQueries({ queryKey: curriculumKey });
      addNotification({
        title: isHindi ? 'सब्जेक्ट डिलीट हुआ' : 'Subject Removed',
        description: `Course "${name}" (${code}) was removed from ${currentClassProfile.className}.`,
        type: 'info',
      });
    } catch {
      toast.error(isHindi ? 'विषय सर्वर से हटाया नहीं जा सका।' : 'Could not delete the subject from the server.');
    }
  };

  // ─── HANDLERS: CLASS TEACHER / DETAILS ────────────────────────────────────
  const handleOpenClassDetailsDrawer = () => {
    setClassDetailsForm({
      classMentor: currentClassProfile.classMentor,
      room: currentClassProfile.room,
      totalStudents: currentClassProfile.totalStudents,
      stage: currentClassProfile.stage,
    });
    setIsClassDetailsDrawerOpen(true);
  };

  const handleSaveClassDetails = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!currentClassProfile.serverId) {
      toast.error(isHindi ? 'क्लास डेटा सर्वर से लिंक नहीं है।' : 'Class record is not synced with server.');
      return;
    }
    try {
      const payload = {
        class_mentor_name: classDetailsForm.classMentor.trim(),
        room_number: classDetailsForm.room.trim(),
        stage: classDetailsForm.stage.trim() || currentClassProfile.stage,
      };
      const res = await apiClient.patch<{
        grade_class?: { class_mentor_name?: string; room_number?: string; stage?: string };
        data?: { class_mentor_name?: string; room_number?: string; stage?: string };
      }>(`/api/v1/academics/classes/${currentClassProfile.serverId}/`, payload);
      const updated = res.data?.grade_class || res.data?.data;
      setClassesData((prev) => {
        const cls = prev[selectedClassId];
        if (!cls) return prev;
        return {
          ...prev,
          [selectedClassId]: {
            ...cls,
            classMentor: updated?.class_mentor_name ?? (payload.class_mentor_name || cls.classMentor),
            room: updated?.room_number ?? (payload.room_number || cls.room),
            totalStudents: Number(classDetailsForm.totalStudents) || cls.totalStudents,
            stage: updated?.stage ?? (payload.stage || cls.stage),
          },
        };
      });
      addNotification({
        title: isHindi ? 'क्लास डिटेल्स अपडेट हुई' : 'Class Details Updated',
        description: `Updated mentor and room allocation for ${currentClassProfile.className}.`,
        type: 'success',
      });
      setIsClassDetailsDrawerOpen(false);
    } catch {
      toast.error(isHindi ? 'क्लास विवरण सहेजा नहीं जा सका।' : 'Could not update class details on the server.');
    }
  };

  // ─── HANDLERS: MILESTONES ─────────────────────────────────────────────────
  const handleOpenAddMilestone = () => {
    setEditingMilestone(null);
    setMilestoneForm({
      title: '',
      term: 'Term 1',
      startDate: '2026-05-01',
      endDate: '2026-05-20',
      targetSyllabusCoverage: 25,
      assessmentType: 'Periodic Test',
      status: 'Upcoming',
      notes: '',
    });
    setIsMilestoneDrawerOpen(true);
  };

  const handleOpenEditMilestone = (ms: AcademicMilestone) => {
    setEditingMilestone(ms);
    setMilestoneForm({
      title: ms.title,
      term: ms.term,
      startDate: ms.startDate,
      endDate: ms.endDate,
      targetSyllabusCoverage: ms.targetSyllabusCoverage,
      assessmentType: ms.assessmentType,
      status: ms.status,
      notes: ms.notes || '',
    });
    setIsMilestoneDrawerOpen(true);
  };

  const handleSaveMilestone = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!milestoneForm.title.trim()) return;
    if (!currentClassProfile.serverId && !currentClassProfile.classCode) {
      toast.error(isHindi ? 'कृपया पहले एक कक्षा चुनें।' : 'Please select a valid class first.');
      return;
    }

    const requestBody = {
      ...(currentClassProfile.serverId ? { grade_class: currentClassProfile.serverId } : {}),
      ...(currentClassProfile.classCode ? { class_code: currentClassProfile.classCode } : {}),
      title: milestoneForm.title.trim(),
      term: milestoneForm.term,
      start_date: milestoneForm.startDate,
      end_date: milestoneForm.endDate,
      target_syllabus_coverage: Number(milestoneForm.targetSyllabusCoverage) || 0,
      assessment_type: milestoneForm.assessmentType,
      status: milestoneForm.status,
      notes: milestoneForm.notes.trim(),
    };

    try {
      if (editingMilestone) {
        const res = await apiClient.patch<{
          milestone?: {
            id: string;
            grade_class?: string;
            class_code?: string;
            title: string;
            term: string;
            start_date: string;
            end_date: string;
            target_syllabus_coverage: number;
            assessment_type: AcademicMilestone['assessmentType'];
            status: AcademicMilestone['status'];
            notes?: string;
          };
          data?: {
            id: string;
            grade_class?: string;
            class_code?: string;
            title: string;
            term: string;
            start_date: string;
            end_date: string;
            target_syllabus_coverage: number;
            assessment_type: AcademicMilestone['assessmentType'];
            status: AcademicMilestone['status'];
            notes?: string;
          };
        }>(`/api/v1/academics/milestones/${editingMilestone.id}/`, requestBody);
        const saved = res.data?.milestone || res.data?.data;
        setMilestones((prev) =>
          prev.map((m) =>
            m.id === editingMilestone.id
              ? {
                  ...m,
                  gradeClassId: saved?.grade_class ?? m.gradeClassId,
                  classId: saved?.class_code ?? m.classId,
                  title: saved?.title ?? requestBody.title,
                  term: saved?.term ?? requestBody.term,
                  startDate: saved?.start_date ?? requestBody.start_date,
                  endDate: saved?.end_date ?? requestBody.end_date,
                  targetSyllabusCoverage: saved?.target_syllabus_coverage ?? requestBody.target_syllabus_coverage,
                  assessmentType: saved?.assessment_type ?? requestBody.assessment_type,
                  status: saved?.status ?? requestBody.status,
                  notes: saved?.notes ?? requestBody.notes,
                }
              : m
          )
        );
        addNotification({
          title: isHindi ? 'माइलस्टोन अपडेट हुआ' : 'Milestone Updated',
          description: `Milestone "${requestBody.title}" updated successfully.`,
          type: 'success',
        });
      } else {
        const res = await apiClient.post<{
          milestone?: {
            id: string;
            grade_class?: string;
            class_code?: string;
            title: string;
            term: string;
            start_date: string;
            end_date: string;
            target_syllabus_coverage: number;
            assessment_type: AcademicMilestone['assessmentType'];
            status: AcademicMilestone['status'];
            notes?: string;
          };
          data?: {
            id: string;
            grade_class?: string;
            class_code?: string;
            title: string;
            term: string;
            start_date: string;
            end_date: string;
            target_syllabus_coverage: number;
            assessment_type: AcademicMilestone['assessmentType'];
            status: AcademicMilestone['status'];
            notes?: string;
          };
        }>(API_ENDPOINTS.ACADEMICS.MILESTONES, requestBody);
        const saved = res.data?.milestone || res.data?.data;
        if (saved) {
          const newMilestone: AcademicMilestone = {
            id: saved.id,
            gradeClassId: saved.grade_class ?? currentClassProfile.serverId,
            classId: saved.class_code || currentClassProfile.classCode || currentClassProfile.classId,
            title: saved.title,
            term: saved.term,
            startDate: saved.start_date,
            endDate: saved.end_date,
            targetSyllabusCoverage: saved.target_syllabus_coverage,
            assessmentType: saved.assessment_type,
            status: saved.status,
            notes: saved.notes,
          };
          setMilestones((prev) => [...prev, newMilestone]);
          addNotification({
            title: isHindi ? 'नया एकेडमिक माइलस्टोन ऐड हुआ' : 'Academic Milestone Created',
            description: `Milestone "${newMilestone.title}" added to academic roadmap.`,
            type: 'success',
          });
        }
      }
      setIsMilestoneDrawerOpen(false);
    } catch {
      toast.error(isHindi ? 'माइलस्टोन सर्वर पर सहेजा नहीं जा सका।' : 'Could not save milestone to the server.');
    }
  };

  const handleDeleteMilestone = async (id: string, title: string) => {
    try {
      await apiClient.delete(`/api/v1/academics/milestones/${id}/`);
      setMilestones((prev) => prev.filter((m) => m.id !== id));
      addNotification({
        title: isHindi ? 'माइलस्टोन डिलीट हुआ' : 'Milestone Deleted',
        description: `Academic milestone "${title}" was removed.`,
        type: 'info',
      });
    } catch {
      toast.error(isHindi ? 'माइलस्टोन सर्वर से हटाया नहीं जा सका।' : 'Could not delete milestone from the server.');
    }
  };

  // ─── MAIN SUBJECTS TABLE COLUMNS ───────────────────────────────────────────
  // Status column removed and replaced with Actions (Edit & Delete buttons)
  const subjectColumns = [
    {
      header: isHindi ? 'सब्जेक्ट कोड' : 'Subject Code',
      accessorKey: 'code',
      align: 'center' as const,
      className: 'w-32 text-center',
      cell: (r: ClassSubject) => (
        <span className="font-mono font-bold text-foreground bg-muted/60 px-2 py-0.5 rounded-[3px] border border-border text-xs">
          {r.code}
        </span>
      ),
    },
    {
      header: isHindi ? 'सब्जेक्ट & सिलेबस' : 'Subject & Syllabus',
      accessorKey: 'name',
      cell: (r: ClassSubject) => (
        <div className="py-0.5">
          <p className="font-bold text-foreground text-sm leading-tight">
            {r.name}
          </p>
          <p className="text-xs text-muted-foreground font-semibold mt-0.5">
            {r.syllabusChapters} {isHindi ? 'प्रिस्क्राइब्ड चैप्टर्स' : 'Prescribed Chapters'}
          </p>
        </div>
      ),
    },
    {
      header: isHindi ? 'करिकुलम टियर' : 'Curriculum Tier',
      accessorKey: 'type',
      align: 'center' as const,
      className: 'w-36 text-center',
      cell: (r: ClassSubject) => (
        <VFBadge
          variant={
            r.type.includes('Core')
              ? 'default'
              : r.type.includes('Skill')
              ? 'warning'
              : 'outline'
          }
          className="text-[11px] rounded-[3px]"
        >
          {r.type}
        </VFBadge>
      ),
    },
    {
      header: isHindi ? 'वीकली पीरियड्स' : 'Weekly Periods',
      accessorKey: 'weeklyPeriods',
      align: 'center' as const,
      className: 'w-32 text-center',
      cell: (r: ClassSubject) => (
        <div className="font-mono text-xs">
          <span className="font-black text-foreground">{r.weeklyPeriods}</span>{' '}
          <span className="text-muted-foreground text-[11px]">{isHindi ? 'पीरियड्स' : 'Periods/wk'}</span>
        </div>
      ),
    },
    {
      header: isHindi ? 'मार्क्स असेसमेंट स्कीम' : 'Assessment Scheme',
      accessorKey: 'theoryMarks',
      align: 'center' as const,
      className: 'w-36 text-center',
      cell: (r: ClassSubject) => (
        <div className="text-xs font-mono">
          <span className="font-bold text-emerald-700">{r.theoryMarks} Th</span>
          <span className="text-muted-foreground mx-1">/</span>
          <span className="font-bold text-sky-700">{r.internalMarks} Int</span>
        </div>
      ),
    },
    {
      header: isHindi ? 'सब्जेक्ट फैकल्टी / मेंटर' : 'Faculty / Mentor',
      accessorKey: 'teacherInCharge',
      cell: (r: ClassSubject) => (
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded-[4px] bg-slate-100 border border-border flex items-center justify-center text-foreground text-[10px] font-bold shrink-0">
            {r.teacherInCharge.replace('Dr. ', '').replace('Mrs. ', '').replace('Mr. ', '').replace('Ms. ', '').substring(0, 2)}
          </div>
          <span className="text-foreground text-xs font-semibold">{r.teacherInCharge}</span>
        </div>
      ),
    },
    {
      header: isHindi ? 'प्रिस्क्राइब्ड बुक (ई-लाइब्रेरी)' : 'Prescribed Book (E-Library)',
      accessorKey: 'book',
      sortable: false,
      cell: (r: ClassSubject) => {
        const bookTitle = r.book?.title || `${r.name} Textbook`;
        return (
          <a
            href={getSubsystemUrl(SUBSYSTEMS.ELIBRARY, '/')}
            target="_blank"
            rel="noreferrer"
            title={`${bookTitle} – ${isHindi ? 'ई-लाइब्रेरी में ओपन करें' : 'Open in E-Library'}`}
            className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[4px] bg-white hover:bg-slate-100 border border-border/70 hover:border-teal-500/60 text-xs font-semibold text-foreground transition-all cursor-pointer group max-w-sm text-left shadow-2xs"
          >
            <span className="truncate max-w-[220px]">{bookTitle}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-[3px] bg-teal-500/15 text-teal-700 border border-teal-500/30 font-bold shrink-0">
              {isHindi ? 'ई-लाइब्रेरी →' : 'E-Library →'}
            </span>
          </a>
        );
      },
    },
    {
      header: isHindi ? 'सिलेबस' : 'Syllabus',
      accessorKey: 'syllabus',
      align: 'center' as const,
      sortable: false,
      className: 'w-44 text-center',
      cell: (r: ClassSubject) => {
        const chs = getChaptersForSubject(r);
        const done = chs.filter((c) => c.completed).length;
        const pct = chs.length > 0 ? Math.round((done / chs.length) * 100) : 0;
        const canEdit = canTeacherEditSubject(r);
        return (
          <div className="flex flex-col items-center gap-1 min-w-[132px]">
            <div className="flex items-center justify-between w-full text-[11px] font-mono">
              <span className="font-bold text-foreground">{done}/{chs.length}</span>
              <span className="text-muted-foreground">{pct}%</span>
            </div>
            <div className="w-full h-1.5 rounded-[2px] bg-slate-200 overflow-hidden">
              <div className="h-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
            </div>
            <div className="flex items-center gap-1 mt-0.5">
              {isTeacher && (
                <VFBadge
                  variant={canEdit ? 'success' : 'default'}
                  className="text-[9px] min-h-[22px] px-1.5 rounded-[3px]"
                >
                  {canEdit ? (isHindi ? 'मेरा' : 'Mine') : (isHindi ? 'केवल देखें' : 'Read-only')}
                </VFBadge>
              )}
              <VFButton
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[11px] font-bold rounded-[3px]"
                onClick={() => {
                  setSyllabusTarget(r);
                  setNewChapterTitle('');
                }}
              >
                {canEdit
                  ? isHindi ? 'सेट करें' : 'Set'
                  : isHindi ? 'देखें' : 'View'}
              </VFButton>
            </div>
          </div>
        );
      },
    },
    ...(hasAdminOrExecRole
      ? [
          {
            header: isHindi ? 'एक्शंस' : 'Actions',
            accessorKey: 'actions',
            sortable: false,
            align: 'center' as const,
            className: 'w-24 text-center',
            cell: (r: ClassSubject) => (
              <div className="flex items-center gap-1.5 justify-center">
                <VFButton
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={() => handleOpenEditSubject(r)}
                  className="h-7 w-7 rounded-[4px]"
                  title={isHindi ? 'सब्जेक्ट डिटेल्स एडिट करें' : 'Edit Subject'}
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </VFButton>
                <VFButton
                  type="button"
                  size="icon"
                  variant="danger"
                  onClick={() => setDeleteSubjectTarget({ code: r.code, name: r.name, mappingId: r.mappingId })}
                  className="h-7 w-7 rounded-[4px]"
                  title={isHindi ? 'सब्जेक्ट डिलीट करें' : 'Delete Subject'}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </VFButton>
              </div>
            ),
          },
        ]
      : []),
  ];

  const openClassCard = (classId: string, initialTab: 'subjects' | 'class-teacher' = 'subjects') => {
    setSelectedClassId(classId);
    setOpenedClassId(classId);
    setActiveView(initialTab);
  };

  const getClassOverallProgress = (cls: ClassProfile): { done: number; total: number; pct: number } => {
    let done = 0;
    let total = 0;
    for (const sub of cls.subjects) {
      const chs = getChaptersForSubject(sub);
      done += chs.filter((c) => c.completed).length;
      total += chs.length;
    }
    return { done, total, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
  };

  const allClassCards = classOptions
    .map((opt) => ({
      opt,
      profile: classesData[opt.value],
    }))
    .filter((entry): entry is { opt: { label: string; value: string }; profile: ClassProfile } => Boolean(entry.profile));
  const classMilestones = milestones.filter(
    (ms) =>
      (currentClassProfile.serverId && ms.gradeClassId === currentClassProfile.serverId) ||
      (currentClassProfile.classCode && ms.classId === currentClassProfile.classCode) ||
      ms.classId === currentClassProfile.classId
  );
  const hasCtClasses = allClassCards.some(({ profile }) => isClassTeacherForProfile(profile));
  const hasNonCtClasses = allClassCards.some(({ profile }) => !isClassTeacherForProfile(profile));

  const filteredClassCards = allClassCards.filter(({ opt, profile }) => {
    if (classFilterMode === 'ct' && !isClassTeacherForProfile(profile)) return false;
    const q = classSearch.trim().toLowerCase();
    if (!q) return true;
    return [opt.label, profile.className, profile.stage, profile.classMentor, ...profile.sections]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  return (
    <VFPageContainer className="overflow-hidden">
      {!openedClassId ? (
        /* ──────────────────────────────────────────────────────────────────────────
           LEVEL 1: CLASSES DIRECTORY (Clean Main /academics Landing Page)
           ────────────────────────────────────────────────────────────────────────── */
        <>
          {((directoryTab === 'classes' && !hasAdminOrExecRole) || directoryTab === 'syllabus') && (
            <VFPageToolbar>
              <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
                <VFSearchBar
                  size="sm"
                  showShortcut={false}
                  value={classSearch}
                  onSearch={setClassSearch}
                  placeholder={isHindi ? 'कक्षा, सेक्शन या शिक्षक खोजें...' : 'Search classes, sections, or mentors...'}
                  className="max-w-xs"
                />
                {isTeacher && hasCtClasses && hasNonCtClasses && (
                  <VFTabs
                    variant="pills"
                    activeTabId={classFilterMode}
                    onTabChange={(id) => setClassFilterMode(id as 'all' | 'ct')}
                    items={[
                      {
                        id: 'all',
                        label: isHindi ? 'सभी' : 'All',
                      },
                      {
                        id: 'ct',
                        label: isHindi ? 'क्लास टीचर' : 'Class Teacher',
                        icon: <ShieldCheck className="h-3.5 w-3.5" />,
                      },
                    ]}
                  />
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <VFBadge variant="outline" className="font-mono text-xs h-7 px-2.5 rounded-[4px]">
                  {filteredClassCards.length} {isHindi ? 'कक्षाएँ' : filteredClassCards.length === 1 ? 'Class' : 'Classes'}
                </VFBadge>
              </div>
            </VFPageToolbar>
          )}

          {(directoryTab === 'classes' || directoryTab === 'class-configs') && hasAdminOrExecRole ? (
            <StudentClassSectionView
              students={[]}
              onOpenSyllabus={(clsId) => {
                const match = classOptions.find((opt) => {
                  const p = classesData[opt.value];
                  return p && (p.serverId === clsId || p.classId === clsId || p.classCode === clsId);
                });
                setDirectoryTab('syllabus');
                if (match) {
                  openClassCard(match.value, 'subjects');
                }
              }}
            />
          ) : directoryTab === 'class-teachers' && hasAdminOrExecRole ? (
            <ClassTeachersView />
          ) : directoryTab === 'subject-matrix' && hasAdminOrExecRole ? (
            <SubjectTeacherMatrixView />
          ) : directoryTab === 'houses' && hasAdminOrExecRole ? (
            <StudentHousesView />
          ) : directoryTab === 'masters' && hasAdminOrExecRole ? (
            <AcademicsParityPanel mode="masters" />
          ) : directoryTab === 'optional' && hasAdminOrExecRole ? (
            <AcademicsParityPanel mode="optional" />
          ) : (
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
            {isLoadingClasses ? (
              <div className="p-3 text-center text-xs text-muted-foreground">
                {isHindi ? 'कक्षाएँ लोड हो रही हैं...' : 'Loading classes...'}
              </div>
            ) : filteredClassCards.length === 0 ? (
              <VFEmptyState
                compact
                icon={<BookOpen className="h-5 w-5" />}
                title={isHindi ? 'कोई कक्षा नहीं मिली' : 'No classes found'}
                description={
                  isHindi
                    ? 'आपकी खोज से मेल खाने वाली कोई कक्षा नहीं मिली।'
                    : 'No classes match your current search or filter.'
                }
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {filteredClassCards.map(({ opt, profile }) => {
                  const isCt = isClassTeacherForProfile(profile);
                  const owned = getOwnedSectionLabels(profile);
                  const prog = getClassOverallProgress(profile);
                  const mineCount = isTeacher
                    ? profile.subjects.filter((s) => canTeacherEditSubject(s)).length
                    : profile.subjects.length;

                  return (
                    <div
                      key={opt.value}
                      role="button"
                      tabIndex={0}
                      onClick={() => openClassCard(opt.value, 'subjects')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openClassCard(opt.value, 'subjects');
                        }
                      }}
                      className="bg-white border border-border rounded-[4px] overflow-hidden flex flex-col hover:border-slate-400 transition-colors cursor-pointer text-left group"
                    >
                      <div className="p-2.5 space-y-2 flex-1">
                        {/* Header */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-base font-bold text-foreground truncate group-hover:text-primary transition-colors">
                              {isHindi ? profile.hindiClassName : profile.className}
                            </h3>
                            <p className="text-xs text-muted-foreground truncate mt-0.5">
                              {profile.stage}
                            </p>
                          </div>
                          {isCt && (
                            <VFBadge variant="primary" className="text-[10px] min-h-[22px] px-2 rounded-[3px] shrink-0">
                              <ShieldCheck className="h-3 w-3 mr-1" />
                              {isHindi ? 'क्लास टीचर' : 'Class Teacher'}
                            </VFBadge>
                          )}
                        </div>

                        {/* Crisp 3-Column Metrics Strip */}
                        <div className="grid grid-cols-3 divide-x divide-border border border-border rounded-[4px] bg-slate-50/70">
                          <div className="p-2 text-center min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                              {isHindi ? 'सेक्शन' : 'Sections'}
                            </p>
                            <p className="text-sm font-bold font-mono text-foreground mt-0.5">
                              {profile.sections.length}
                            </p>
                            <p className="text-[10px] text-muted-foreground truncate">
                              {profile.sections.map((s) => s.replace(/^Class\s+/i, '')).join(', ')}
                            </p>
                          </div>
                          <div className="p-2 text-center min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                              {isHindi ? 'विषय' : 'Subjects'}
                            </p>
                            <p className="text-sm font-bold font-mono text-foreground mt-0.5">
                              {profile.subjects.length}
                            </p>
                            <p className="text-[10px] text-emerald-700 font-semibold truncate">
                              {isTeacher ? `${mineCount} ${isHindi ? 'आपके' : 'yours'}` : (isHindi ? 'सक्रिय' : 'active')}
                            </p>
                          </div>
                          <div className="p-2 text-center min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                              {isHindi ? 'रूम' : 'Room'}
                            </p>
                            <p className="text-sm font-bold font-mono text-foreground mt-0.5 truncate">
                              {profile.room}
                            </p>
                            <p className="text-[10px] text-muted-foreground truncate">
                              {isCt && owned.length > 0 ? owned[0].replace(/^Class\s+/i, '') : `~${profile.totalStudents} ${isHindi ? 'छात्र' : 'stu'}`}
                            </p>
                          </div>
                        </div>

                        {/* Syllabus Progress */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-muted-foreground font-semibold">
                              {isHindi ? 'सिलेबस प्रगति' : 'Syllabus Coverage'}
                            </span>
                            <span className="font-mono font-bold text-foreground">
                              {prog.done}/{prog.total} ({prog.pct}%)
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-[2px] bg-slate-200 overflow-hidden">
                            <div className="h-full bg-emerald-600 transition-all" style={{ width: `${prog.pct}%` }} />
                          </div>
                        </div>

                        {/* Mentor Line */}
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-muted-foreground font-medium truncate">
                            {isHindi ? 'क्लास टीचर: ' : 'Mentor: '}
                            <span className="text-foreground font-semibold">{profile.classMentor}</span>
                          </span>
                        </div>
                      </div>

                      {/* Card Action Bar */}
                      <div className="px-3 py-2 bg-slate-50/80 border-t border-border flex items-center justify-between gap-2">
                        {isCt ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openClassCard(opt.value, 'class-teacher');
                            }}
                            className="h-7 px-2.5 rounded-[4px] border border-border bg-white hover:bg-slate-100 text-xs font-bold text-primary flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            {isHindi ? 'क्लास टीचर हब' : 'Class Teacher Hub'}
                          </button>
                        ) : (
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {isHindi ? 'विषय कक्षा' : 'Subject Class'}
                          </span>
                        )}
                        <span className="h-7 px-2.5 rounded-[4px] border border-border bg-white group-hover:border-primary group-hover:text-primary text-xs font-bold text-foreground flex items-center gap-1 transition-colors">
                          {isHindi ? 'खोलें' : 'Open Class'}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          )}
        </>
      ) : (
        /* ──────────────────────────────────────────────────────────────────────────
           LEVEL 2: INSIDE SELECTED CLASS (Subjects, Overview, Class Teacher)
           ────────────────────────────────────────────────────────────────────────── */
        <>
          <VFPageToolbar>
            {/* Left: Back to Classes + Class Name + View Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              <VFButton
                size="sm"
                variant="outline"
                onClick={() => setOpenedClassId(null)}
                className="h-8 px-2.5 text-xs font-bold rounded-[4px]"
                leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
              >
                {isHindi ? 'सभी कक्षाएँ' : 'All Classes'}
              </VFButton>

              <span className="text-sm font-bold text-foreground px-1">
                {isHindi ? currentClassProfile.hindiClassName : currentClassProfile.className}
              </span>

              <div className="h-5 w-[1px] bg-border/80 hidden sm:block" />

              {/* View Tab Switchers */}
              <VFTabs
                variant="pills"
                activeTabId={activeView}
                onTabChange={(id) => setActiveView(id as 'subjects' | 'overview' | 'class-teacher')}
                items={[
                  {
                    id: 'subjects',
                    label: isHindi ? 'सब्जेक्ट्स' : 'Subjects',
                    icon: <BookOpen className="h-3.5 w-3.5" />,
                  },
                  {
                    id: 'overview',
                    label: isHindi ? 'ओवरव्यू' : 'Overview',
                    icon: <Grid className="h-3.5 w-3.5" />,
                  },
                  ...(isClassTeacherOfSelected
                    ? [
                        {
                          id: 'class-teacher',
                          label: isHindi ? 'क्लास टीचर' : 'Class Teacher',
                          icon: <ShieldCheck className="h-3.5 w-3.5" />,
                        },
                      ]
                    : []),
                ]}
              />
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-2 shrink-0">
              {isClassTeacherOfSelected && (
                <VFBadge variant="primary" className="text-[11px] h-7 px-2.5 rounded-[4px] hidden md:inline-flex">
                  <ShieldCheck className="h-3 w-3 mr-1" />
                  {isHindi ? 'क्लास टीचर' : 'Class Teacher'}
                  {ownedSections.length > 0 ? `: ${ownedSections.join(', ')}` : ''}
                </VFBadge>
              )}
              {activeView === 'subjects' && (
                <>
                  <VFButton
                    size="sm"
                    variant="outline"
                    onClick={handleExport}
                    className="h-8 px-3 text-xs font-bold rounded-[4px]"
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                  >
                    {isHindi ? 'एक्सपोर्ट' : 'Export'}
                  </VFButton>
                  {hasAdminOrExecRole && (
                    <VFButton
                      size="sm"
                      onClick={handleOpenAddSubject}
                      className="h-8 px-3 text-xs font-bold shadow-xs rounded-[4px]"
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                    >
                      {isHindi ? 'न्यू सब्जेक्ट' : 'Add Subject'}
                    </VFButton>
                  )}
                </>
              )}
              {activeView === 'class-teacher' && isClassTeacherOfSelected && (
                <VFButton
                  size="sm"
                  variant="outline"
                  onClick={openCtNotesDrawer}
                  className="h-8 px-3 text-xs font-bold rounded-[4px]"
                  leftIcon={<Edit2 className="h-3.5 w-3.5" />}
                >
                  {isHindi ? 'क्लास नोट्स एडिट करें' : 'Edit Class Notes'}
                </VFButton>
              )}
            </div>
          </VFPageToolbar>

      {/* ──────────────────────────────────────────────────────────────────────────
          SUB-VIEW 1: SUBJECTS & CURRICULUM
          ────────────────────────────────────────────────────────────────────────── */}
      {activeView === 'subjects' && (
        <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
          {isTeacher && (
            <div className="bg-white border border-border rounded-[4px] px-3 py-2 flex items-center justify-between gap-2 flex-wrap text-xs shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                <VFBadge variant="success" className="text-[10px] min-h-[22px] px-2 rounded-[3px]">
                  {isHindi ? 'मेरा विषय' : 'Mine'}
                </VFBadge>
                <span className="text-muted-foreground">
                  {isHindi
                    ? 'आप केवल अपने आवंटित विषयों का सिलेबस बदल सकते हैं। अन्य विषय केवल देखने के लिए हैं।'
                    : 'You can edit syllabus only for your assigned subjects. Other subjects are read-only.'}
                </span>
              </div>
              {isClassTeacherOfSelected && (
                <button
                  type="button"
                  onClick={() => setActiveView('class-teacher')}
                  className="text-primary font-bold hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {isHindi ? 'क्लास टीचर टूल्स खोलें →' : 'Open Class Teacher Tools →'}
                </button>
              )}
            </div>
          )}
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            <VFDataTable
              columns={subjectColumns}
              data={subjects}
              showSearch={false}
              showColumnToggle={false}
            />
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          SUB-VIEW 2: CLASS OVERVIEW, SECTION-WISE PERIOD ALLOCATIONS & MILESTONES
          ────────────────────────────────────────────────────────────────────────── */}
      {activeView === 'overview' && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {/* Active Sections in Selected Class & Section-Wise Subject Period Allocation */}
          <VFCard
            title={`${currentClassProfile.className} ${isHindi ? 'सेक्शन्स' : 'Sections'}`}
            description={isHindi ? 'पीरियड्स अलॉटमेंट & मेंटर्स' : 'Period allocations & mentors'}
            className="bg-white border-border/80 md:col-span-2 rounded-[4px]"
            actions={
              hasAdminOrExecRole ? (
                <VFButton
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleOpenClassDetailsDrawer}
                  className="h-7 px-2.5 text-xs font-bold rounded-[4px]"
                  leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                >
                  {isHindi ? 'एडिट करें' : 'Edit Class'}
                </VFButton>
              ) : undefined
            }
          >
            <div className="space-y-2.5 pt-1">
              {currentClassProfile.sections.map((secName, idx) => {
                const totalWeeklyPeriods = subjects.reduce((sum, s) => sum + s.weeklyPeriods, 0);
                return (
                  <div
                    key={idx}
                    className="p-3 sm:p-3.5 rounded-[4px] bg-slate-100 border border-border/80 space-y-3"
                  >
                    {/* Section Header (Duplicate Update Button Removed!) */}
                    <div className="flex flex-wrap justify-between items-center gap-2 pb-2 border-b border-border/60">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-foreground text-sm tracking-wide">{secName}</span>
                        <VFBadge variant="outline" className="text-[10px] font-mono rounded-[3px]">
                          {currentClassProfile.room}
                        </VFBadge>
                        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-500/10 px-2 py-0.5 rounded-[3px] border border-emerald-500/25">
                          ~{Math.round(currentClassProfile.totalStudents / Math.max(1, currentClassProfile.sections.length))} {isHindi ? 'स्टूडेंट्स' : 'Students'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-semibold">
                        <span>{isHindi ? 'क्लास टीचर:' : 'Class Teacher:'}</span>
                        <span className="text-foreground font-bold">{currentClassProfile.classMentor}</span>
                      </div>
                    </div>

                    {/* Section Subject Period Allocation Breakdown */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                        <span>{isHindi ? 'पीरियड्स' : 'Periods'}</span>
                        <span className="font-mono text-foreground font-bold">
                          {totalWeeklyPeriods} {isHindi ? 'टोटल पीरियड्स/वीक' : 'Total Periods/wk'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {subjects.map((sub) => {
                          const percentage = totalWeeklyPeriods > 0 ? Math.round((sub.weeklyPeriods / totalWeeklyPeriods) * 100) : 0;
                          return (
                            <div
                              key={sub.code}
                              className="p-2 rounded-[3px] bg-white border border-border/60 flex items-center justify-between gap-2 group hover:border-slate-400 transition-colors"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1 mb-1">
                                  <span className="text-xs font-bold text-foreground truncate" title={sub.name}>
                                    {sub.name}
                                  </span>
                                  <span className="font-mono text-[11px] font-extrabold text-foreground shrink-0">
                                    {sub.weeklyPeriods} {isHindi ? 'प्र.' : 'p/w'}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <div className="flex-1 h-1.5 rounded-[2px] bg-muted/60 overflow-hidden">
                                    <div
                                      className="h-full bg-primary rounded-[2px] transition-all"
                                      style={{ width: `${Math.min(percentage, 100)}%` }}
                                    />
                                  </div>
                                  <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                                    {percentage}%
                                  </span>
                                </div>
                                <div className="flex items-center justify-between text-[10px] text-muted-foreground mt-1">
                                  <span className="truncate">{sub.teacherInCharge}</span>
                                  <span className="font-mono text-[9px] text-muted-foreground/70 shrink-0">
                                    {sub.theoryMarks}Th/{sub.internalMarks}Int
                                  </span>
                                </div>
                              </div>
                              {hasAdminOrExecRole && (
                                <VFButton
                                  type="button"
                                  size="icon"
                                  variant="outline"
                                  onClick={() => handleOpenEditSubject(sub)}
                                  className="h-7 w-7 rounded-[4px] shrink-0"
                                  title={isHindi ? 'एडिट करें' : 'Edit Subject'}
                                >
                                  <Edit2 className="h-3 w-3" />
                                </VFButton>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </VFCard>

          {/* Academic Calendar Milestones (Fully Interactive & Editable in Drawer) */}
          <VFCard
            title={isHindi ? 'माइलस्टोन्स' : 'Milestones'}
            description={isHindi ? 'सेशन रोडमैप' : 'Session roadmap'}
            className="bg-white border-border/80 rounded-[4px]"
            actions={
              hasAdminOrExecRole ? (
                <VFButton
                  size="sm"
                  onClick={handleOpenAddMilestone}
                  className="h-7 px-2.5 text-xs font-bold rounded-[3px] shadow-xs"
                  leftIcon={<Plus className="h-3 w-3" />}
                >
                  {isHindi ? 'न्यू माइलस्टोन' : 'Milestone'}
                </VFButton>
              ) : undefined
            }
          >
            <div className="space-y-3 text-xs pt-1">
              {classMilestones.length === 0 ? (
                <div className="p-2.5 rounded-[4px] bg-slate-100 border border-border/60 text-center space-y-1.5">
                  <p className="text-muted-foreground">{isHindi ? 'कोई एकेडमिक माइलस्टोन कॉन्फ़िगर नहीं है।' : 'No academic milestones configured.'}</p>
                  {hasAdminOrExecRole && (
                    <VFButton size="sm" onClick={handleOpenAddMilestone} className="text-xs rounded-[3px]">
                      {isHindi ? 'पहला माइलस्टोन क्रिएट करें' : 'Create First Milestone'}
                    </VFButton>
                  )}
                </div>
              ) : (
                classMilestones.map((ms) => (
                  <div
                    key={ms.id}
                    className="p-3 rounded-[4px] bg-slate-100 border border-border/70 space-y-2 relative group hover:border-slate-400 transition-colors"
                  >
                    {/* Top Row: Title & Badges */}
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <span className="font-bold text-foreground block text-xs leading-snug">
                          {ms.title}
                        </span>
                        <span className="text-[10px] text-muted-foreground font-semibold">
                          {ms.term} · {ms.assessmentType}
                        </span>
                      </div>
                      <VFBadge
                        variant={
                          ms.status === 'In Progress'
                            ? 'success'
                            : ms.status === 'Completed'
                            ? 'default'
                            : 'outline'
                        }
                        className="text-[10px] font-bold shrink-0 rounded-[3px]"
                      >
                        {isHindi && ms.status === 'In Progress'
                          ? 'सक्रिय'
                          : isHindi && ms.status === 'Upcoming'
                          ? 'आगामी'
                          : isHindi && ms.status === 'Scheduled'
                          ? 'शेड्यूल्ड'
                          : isHindi && ms.status === 'Completed'
                          ? 'पूर्ण'
                          : ms.status}
                      </VFBadge>
                    </div>

                    {/* Dates Row */}
                    <div className="flex items-center gap-1.5 text-muted-foreground font-mono text-[11px]">
                      <Calendar className="h-3 w-3 text-muted-foreground shrink-0" />
                      <span>{ms.startDate} – {ms.endDate}</span>
                    </div>

                    {/* Syllabus Target Bar */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-muted-foreground font-medium">
                          {isHindi ? 'टारगेट सिलेबस कवरेज:' : 'Target Syllabus Coverage:'}
                        </span>
                        <span className="font-bold text-foreground font-mono">{ms.targetSyllabusCoverage}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-[2px] bg-muted/60 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-[2px] transition-all"
                          style={{ width: `${ms.targetSyllabusCoverage}%` }}
                        />
                      </div>
                    </div>

                    {/* Notes if present */}
                    {ms.notes && (
                      <p className="text-[11px] text-muted-foreground/80 line-clamp-2 italic pt-0.5 border-t border-border/40">
                        {ms.notes}
                      </p>
                    )}

                    {/* Card Actions: Edit & Delete (Admin/School only) */}
                    {hasAdminOrExecRole && (
                      <div className="flex justify-end gap-1.5 pt-1.5 border-t border-border/50">
                        <VFButton
                          type="button"
                          size="icon"
                          variant="outline"
                          onClick={() => handleOpenEditMilestone(ms)}
                          className="h-7 w-7 rounded-[4px]"
                          title={isHindi ? 'माइलस्टोन एडिट करें' : 'Edit Milestone'}
                        >
                          <Edit2 className="h-3 w-3" />
                        </VFButton>
                        <VFButton
                          type="button"
                          size="icon"
                          variant="danger"
                          onClick={() => setDeleteMilestoneTarget({ id: ms.id, title: ms.title })}
                          className="h-7 w-7 rounded-[4px]"
                          title={isHindi ? 'माइलस्टोन डिलीट करें' : 'Delete Milestone'}
                        >
                          <Trash2 className="h-3 w-3" />
                        </VFButton>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </VFCard>
        </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          SUB-VIEW 2B: CLASS TEACHER DEDICATED HUB (Only for assigned class teacher)
          ────────────────────────────────────────────────────────────────────────── */}
      {activeView === 'class-teacher' && isClassTeacherOfSelected && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2 space-y-3">
          {/* Quick Class Actions */}
          <VFCard
            title={`${currentClassProfile.className} — ${isHindi ? 'क्लास टीचर हब' : 'Class Teacher Hub'}`}
            description={
              ownedSections.length > 0
                ? `${isHindi ? 'आवंटित सेक्शन:' : 'Responsible for:'} ${ownedSections.join(', ')}`
                : `${isHindi ? 'क्लास मेंटर:' : 'Class Mentor:'} ${currentClassProfile.classMentor}`
            }
          >
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => navigate({ to: '/attendance' })}
                className="p-3 rounded-[4px] border border-border bg-white hover:border-primary hover:bg-orange-50/40 text-left space-y-1 transition-colors cursor-pointer"
              >
                <ClipboardCheck className="h-4 w-4 text-primary" />
                <p className="text-xs font-bold text-foreground">{isHindi ? 'उपस्थिति दर्ज करें' : 'Take Attendance'}</p>
                <p className="text-[11px] text-muted-foreground">{isHindi ? 'दैनिक हाज़िरी और अवकाश' : 'Daily roll & on-leave'}</p>
              </button>
              <button
                type="button"
                onClick={() => navigate({ to: '/students' })}
                className="p-3 rounded-[4px] border border-border bg-white hover:border-primary hover:bg-orange-50/40 text-left space-y-1 transition-colors cursor-pointer"
              >
                <Users className="h-4 w-4 text-primary" />
                <p className="text-xs font-bold text-foreground">{isHindi ? 'कक्षा विद्यार्थी' : 'Class Students'}</p>
                <p className="text-[11px] text-muted-foreground">{isHindi ? 'विद्यार्थी सूची देखें' : 'View class roster'}</p>
              </button>
              <button
                type="button"
                onClick={() => navigate({ to: '/communication' })}
                className="p-3 rounded-[4px] border border-border bg-white hover:border-primary hover:bg-orange-50/40 text-left space-y-1 transition-colors cursor-pointer"
              >
                <Megaphone className="h-4 w-4 text-primary" />
                <p className="text-xs font-bold text-foreground">{isHindi ? 'कक्षा सूचना भेजें' : 'Send Class Notice'}</p>
                <p className="text-[11px] text-muted-foreground">{isHindi ? 'केवल आपकी कक्षा के विद्यार्थी' : 'Message your students'}</p>
              </button>
              <button
                type="button"
                onClick={() => navigate({ to: '/timetable' })}
                className="p-3 rounded-[4px] border border-border bg-white hover:border-primary hover:bg-orange-50/40 text-left space-y-1 transition-colors cursor-pointer"
              >
                <Clock className="h-4 w-4 text-primary" />
                <p className="text-xs font-bold text-foreground">{isHindi ? 'टाइमटेबल देखें' : 'View Timetable'}</p>
                <p className="text-[11px] text-muted-foreground">{isHindi ? 'पीरियड शेड्यूल' : 'Check daily schedule'}</p>
              </button>
            </div>
          </VFCard>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {/* Monitor Syllabus Across All Subjects in This Class */}
            <VFCard
              className="lg:col-span-2"
              title={isHindi ? 'सभी विषयों की सिलेबस प्रगति' : 'Class Syllabus Progress (All Subjects)'}
              description={isHindi ? 'अपने विषय एडिट करें, अन्य विषय देखें' : 'Edit your own subjects; monitor the rest read-only'}
            >
              <div className="space-y-2.5">
                {subjects.map((sub) => {
                  const chs = getChaptersForSubject(sub);
                  const done = chs.filter((c) => c.completed).length;
                  const pct = chs.length > 0 ? Math.round((done / chs.length) * 100) : 0;
                  const mine = canTeacherEditSubject(sub);
                  return (
                    <div
                      key={sub.code}
                      className="p-3 rounded-[4px] border border-border bg-slate-50 flex items-center justify-between gap-3 flex-wrap"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-foreground truncate">{sub.name}</span>
                          <VFBadge variant={mine ? 'success' : 'default'} className="text-[9px] min-h-[22px] px-1.5 rounded-[3px]">
                            {mine ? (isHindi ? 'मेरा विषय' : 'Mine') : (isHindi ? 'केवल देखें' : 'Read-only')}
                          </VFBadge>
                        </div>
                        <p className="text-[11px] text-muted-foreground">{sub.teacherInCharge}</p>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-[2px] bg-slate-200 overflow-hidden">
                            <div className="h-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="font-mono text-[11px] font-bold text-foreground shrink-0">
                            {done}/{chs.length} ({pct}%)
                          </span>
                        </div>
                      </div>
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-xs rounded-[4px]"
                        onClick={() => {
                          setSyllabusTarget(sub);
                          setNewChapterTitle('');
                        }}
                      >
                        {mine ? (isHindi ? 'अपडेट' : 'Update') : (isHindi ? 'देखें' : 'View')}
                      </VFButton>
                    </div>
                  );
                })}
              </div>
            </VFCard>

            {/* Class Leadership & Homeroom Notes */}
            <VFCard
              title={isHindi ? 'कक्षा प्रबंधन नोट्स' : 'Homeroom & Monitor Notes'}
              description={isHindi ? 'इस कक्षा के लिए विशेष नोट्स' : 'Saved for your class teacher duties'}
              actions={
                <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs rounded-[4px]" onClick={openCtNotesDrawer}>
                  {isHindi ? 'एडिट' : 'Edit'}
                </VFButton>
              }
            >
              <div className="space-y-3 text-xs">
                <div className="p-2.5 rounded-[4px] bg-slate-50 border border-border space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {isHindi ? 'क्लास मॉनिटर / CR' : 'Class Monitors / CR'}
                  </span>
                  <p className="font-semibold text-foreground">
                    {currentCtNotes.monitors || (isHindi ? 'अभी सेट नहीं किया गया' : 'Not assigned yet')}
                  </p>
                </div>
                <div className="p-2.5 rounded-[4px] bg-slate-50 border border-border space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {isHindi ? 'रूम / सीटिंग नोट' : 'Room / Seating Note'}
                  </span>
                  <p className="font-semibold text-foreground">
                    {currentCtNotes.roomNote || currentClassProfile.room}
                  </p>
                </div>
                <div className="p-2.5 rounded-[4px] bg-slate-50 border border-border space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {isHindi ? 'PTM / अभिभावक फॉलो-अप' : 'PTM / Parent Follow-up'}
                  </span>
                  <p className="text-slate-700 whitespace-pre-wrap">
                    {currentCtNotes.ptmNote || (isHindi ? 'कोई फॉलो-अप नोट नहीं' : 'No PTM reminders yet.')}
                  </p>
                </div>
                <div className="p-2.5 rounded-[4px] bg-slate-50 border border-border space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {isHindi ? 'क्लास रिमार्क्स' : 'General Class Remarks'}
                  </span>
                  <p className="text-slate-700 whitespace-pre-wrap">
                    {currentCtNotes.remarks || (isHindi ? 'कोई रिमार्क नहीं' : 'No remarks recorded.')}
                  </p>
                </div>
              </div>
            </VFCard>
          </div>
        </div>
      )}
        </>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          DRAWER 1: SUBJECT MANAGEMENT (ADD / EDIT) - NO BOOK CATALOGING (BELONGS IN E-LIBRARY)
          ────────────────────────────────────────────────────────────────────────── */}
      <VFDrawer
        isOpen={isSubjectDrawerOpen}
        onClose={() => setIsSubjectDrawerOpen(false)}
        title={
          editingSubject
            ? (isHindi ? 'सब्जेक्ट एडिट करें' : 'Edit Subject')
            : (isHindi ? 'ऐड सब्जेक्ट' : 'Add Subject')
        }
        description={
          isHindi
            ? 'सब्जेक्ट और पीरियड डिटेल्स।'
            : 'Subject details & periods.'
        }
        className="max-w-xl bg-slate-50 border-l border-border/90"
        bodyClassName="p-3 space-y-2.5 text-xs no-scrollbar"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs font-bold rounded-[4px]"
              onClick={() => setIsSubjectDrawerOpen(false)}
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              type="button"
              size="sm"
              className="h-8 px-4 text-xs font-bold rounded-[4px] shadow-xs"
              leftIcon={<Check className="h-3.5 w-3.5" />}
              onClick={handleSaveSubject}
            >
              {editingSubject ? (isHindi ? 'सेव करें' : 'Save Changes') : (isHindi ? 'ऐड करें' : 'Save Subject')}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleSaveSubject} className="space-y-3.5">
          {/* Section 1: Subject Identity & Workload */}
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-3">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? 'सब्जेक्ट डिटेल्स' : 'Subject Details'}
            </h4>

            <VFInput
              label={isHindi ? 'नेम' : 'Name'}
              required
              placeholder="e.g. Mathematics Standard, Science"
              value={subjectForm.name}
              onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
              className="bg-slate-100 border-border h-9 text-xs rounded-[4px]"
            />

            <div className="grid grid-cols-2 gap-3">
              <VFInput
                label={isHindi ? 'कोड' : 'Code'}
                required
                placeholder={`SUB-${selectedClassId.replace('Class ', '')}-MTH`}
                value={subjectForm.code}
                onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
                className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
              />
              <VFInput
                label={isHindi ? 'पीरियड्स *' : 'Periods/wk *'}
                type="number"
                min="1"
                max="12"
                value={String(subjectForm.weeklyPeriods)}
                onChange={(e) => setSubjectForm({ ...subjectForm, weeklyPeriods: Number(e.target.value) })}
                className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <VFSelect
                label={isHindi ? 'श्रेणी' : 'Type'}
                value={subjectForm.type}
                onChange={(e) => setSubjectForm({ ...subjectForm, type: e.target.value as any })}
                options={[
                  { label: 'Core Compulsory', value: 'Core Compulsory' },
                  { label: 'Core Science', value: 'Core Science' },
                  { label: 'Language & Comms', value: 'Language & Comms' },
                  { label: 'Commerce Core', value: 'Commerce Core' },
                  { label: 'Skill & IT', value: 'Skill & IT' },
                  { label: 'Elective', value: 'Elective' },
                  { label: 'Humanities Core', value: 'Humanities Core' },
                ]}
                className="bg-slate-100 border-border h-9 text-xs rounded-[4px] w-full"
              />
              <VFSelect
                label={isHindi ? 'मेंटर' : 'Teacher In Charge'}
                value={subjectForm.teacherInCharge}
                onChange={(e) => setSubjectForm({ ...subjectForm, teacherInCharge: String(e.target.value) })}
                options={[
                  { label: isHindi ? 'अनावंटित' : 'Unassigned', value: '' },
                  ...(liveStaffQuery.data ?? []).map((s) => ({
                    label: `${s.full_name} (${s.employee_code})`,
                    value: s.full_name,
                  })),
                  ...(subjectForm.teacherInCharge &&
                  !(liveStaffQuery.data ?? []).some((s) => s.full_name === subjectForm.teacherInCharge)
                    ? [{ label: subjectForm.teacherInCharge, value: subjectForm.teacherInCharge }]
                    : []),
                ]}
                className="bg-slate-100 border-border h-9 text-xs rounded-[4px] w-full"
              />
            </div>
          </div>

          {/* Section 2: Grading Structure & Chapters */}
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-3">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? 'मार्क्स & चैप्टर्स' : 'Marks & Chapters'}
            </h4>

            <div className="grid grid-cols-3 gap-3">
              <VFInput
                label={isHindi ? 'थ्योरी' : 'Theory'}
                type="number"
                value={String(subjectForm.theoryMarks)}
                onChange={(e) => setSubjectForm({ ...subjectForm, theoryMarks: Number(e.target.value) })}
                className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
              />
              <VFInput
                label={isHindi ? 'इंटरनल' : 'Internal'}
                type="number"
                value={String(subjectForm.internalMarks)}
                onChange={(e) => setSubjectForm({ ...subjectForm, internalMarks: Number(e.target.value) })}
                className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
              />
              <VFInput
                label={isHindi ? 'चैप्टर्स' : 'Chapters'}
                type="number"
                value={String(subjectForm.syllabusChapters)}
                onChange={(e) => setSubjectForm({ ...subjectForm, syllabusChapters: Number(e.target.value) })}
                className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
              />
            </div>

            <div className="p-2.5 rounded-[4px] bg-slate-100 border border-border/70 flex items-center justify-between text-xs">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <Book className="h-3.5 w-3.5 text-foreground/70" />
                {isHindi ? 'टेक्स्टबुक्स:' : 'Textbooks:'}
              </span>
              <a
                href={getSubsystemUrl(SUBSYSTEMS.ELIBRARY, '/')}
                target="_blank"
                rel="noreferrer"
                className="text-foreground hover:underline font-bold flex items-center gap-1 text-[11px]"
              >
                {isHindi ? 'ई-लाइब्रेरी →' : 'E-Library →'}
              </a>
            </div>
          </div>
        </form>
      </VFDrawer>

      {/* ──────────────────────────────────────────────────────────────────────────
          DRAWER 2: CLASS DETAILS & MENTOR UPDATE
          ────────────────────────────────────────────────────────────────────────── */}
      <VFDrawer
        isOpen={isClassDetailsDrawerOpen}
        onClose={() => setIsClassDetailsDrawerOpen(false)}
        title={isHindi ? `${currentClassProfile.className} – डिटेल्स` : `Edit Class: ${currentClassProfile.className}`}
        description={isHindi ? 'क्लास मेंटर, रूम और कैपेसिटी।' : 'Class mentor, room and capacity.'}
        className="max-w-lg bg-slate-50 border-l border-border/90"
        bodyClassName="p-3 space-y-2.5 text-xs no-scrollbar"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs font-bold rounded-[4px]"
              onClick={() => setIsClassDetailsDrawerOpen(false)}
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              type="button"
              size="sm"
              className="h-8 px-4 text-xs font-bold rounded-[4px] shadow-xs"
              leftIcon={<Check className="h-3.5 w-3.5" />}
              onClick={handleSaveClassDetails}
            >
              {isHindi ? 'सेव करें' : 'Save Details'}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleSaveClassDetails} className="space-y-3.5">
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-3">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? 'मेंटर & रूम' : 'Mentor & Room'}
            </h4>

            <VFSelect
              label={isHindi ? 'क्लास टीचर' : 'Class Mentor'}
              value={classDetailsForm.classMentor}
              onChange={(e) => setClassDetailsForm({ ...classDetailsForm, classMentor: String(e.target.value) })}
              options={[
                { label: isHindi ? 'अनावंटित' : 'Unassigned', value: '' },
                ...(liveStaffQuery.data ?? []).map((s) => ({
                  label: `${s.full_name} (${s.employee_code})`,
                  value: s.full_name,
                })),
                ...(classDetailsForm.classMentor &&
                !(liveStaffQuery.data ?? []).some((s) => s.full_name === classDetailsForm.classMentor)
                  ? [{ label: classDetailsForm.classMentor, value: classDetailsForm.classMentor }]
                  : []),
              ]}
              className="bg-slate-100 border-border h-9 text-xs rounded-[4px] w-full"
            />

            <VFInput
              label={isHindi ? 'रूम' : 'Room'}
              required
              placeholder="e.g. Room 201"
              value={classDetailsForm.room}
              onChange={(e) => setClassDetailsForm({ ...classDetailsForm, room: e.target.value })}
              className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
            />
          </div>

          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-3">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? 'कैपेसिटी & स्टेज' : 'Capacity & Stage'}
            </h4>

            <div className="grid grid-cols-2 gap-3">
              <VFInput
                label={isHindi ? 'टोटल स्टूडेंट्स' : 'Students'}
                type="number"
                value={String(classDetailsForm.totalStudents)}
                onChange={(e) => setClassDetailsForm({ ...classDetailsForm, totalStudents: Number(e.target.value) })}
                className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
              />

              <VFInput
                label={isHindi ? 'स्टेज' : 'Stage'}
                value={classDetailsForm.stage}
                onChange={(e) => setClassDetailsForm({ ...classDetailsForm, stage: e.target.value })}
                className="bg-slate-100 border-border h-9 text-xs rounded-[4px]"
              />
            </div>
          </div>
        </form>
      </VFDrawer>

      {/* ──────────────────────────────────────────────────────────────────────────
          DRAWER 3: ACADEMIC MILESTONES (CREATE & EDIT IN DRAWER)
          ────────────────────────────────────────────────────────────────────────── */}
      <VFDrawer
        isOpen={isMilestoneDrawerOpen}
        onClose={() => setIsMilestoneDrawerOpen(false)}
        title={
          editingMilestone
            ? (isHindi ? 'माइलस्टोन' : 'Edit Milestone')
            : (isHindi ? 'ऐड माइलस्टोन' : 'Add Milestone')
        }
        description={
          isHindi
            ? 'असेसमेंट & टाइमलाइन।'
            : 'Evaluation and timeline.'
        }
        className="max-w-xl bg-slate-50 border-l border-border/90"
        bodyClassName="p-3 space-y-2.5 text-xs no-scrollbar"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs font-bold rounded-[4px]"
              onClick={() => setIsMilestoneDrawerOpen(false)}
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              type="button"
              size="sm"
              className="h-8 px-4 text-xs font-bold rounded-[4px] shadow-xs"
              leftIcon={<Check className="h-3.5 w-3.5" />}
              onClick={handleSaveMilestone}
            >
              {editingMilestone ? (isHindi ? 'सेव करें' : 'Save Changes') : (isHindi ? 'ऐड करें' : 'Save Milestone')}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleSaveMilestone} className="space-y-3.5">
          {/* Card 1: Milestone Identity */}
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-3">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? 'माइलस्टोन डिटेल्स' : 'Milestone'}
            </h4>

            <VFInput
              label={isHindi ? 'टाइटल' : 'Title'}
              required
              placeholder="e.g. Term 1 Mid-Year Evaluation"
              value={milestoneForm.title}
              onChange={(e) => setMilestoneForm({ ...milestoneForm, title: e.target.value })}
              className="bg-slate-100 border-border h-9 text-xs rounded-[4px]"
            />

            <div className="grid grid-cols-2 gap-3">
              <VFSelect
                label={isHindi ? 'टर्म' : 'Term'}
                value={milestoneForm.term}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, term: String(e.target.value) })}
                options={[
                  { label: 'Term 1 (Mid-Year)', value: 'Term 1' },
                  { label: 'Term 2 (Final)', value: 'Term 2' },
                  { label: 'Periodic Test 1', value: 'Periodic Test 1' },
                  { label: 'Periodic Test 2', value: 'Periodic Test 2' },
                  { label: 'Pre-Board Examination', value: 'Pre-Board' },
                  { label: 'Final CBSE Board', value: 'Final Board' },
                ]}
                className="bg-slate-100 border-border h-9 text-xs rounded-[4px] w-full"
              />
              <VFSelect
                label={isHindi ? 'टाइप' : 'Type'}
                value={milestoneForm.assessmentType}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, assessmentType: e.target.value as any })}
                options={[
                  { label: 'Mid-Term Exam', value: 'Mid-Term Exam' },
                  { label: 'Periodic Test', value: 'Periodic Test' },
                  { label: 'Pre-Board Exam', value: 'Pre-Board Exam' },
                  { label: 'Final CBSE Board', value: 'Final CBSE Board' },
                  { label: 'Internal Assessment & Practical', value: 'Internal Assessment & Practical' },
                ]}
                className="bg-slate-100 border-border h-9 text-xs rounded-[4px] w-full"
              />
            </div>
          </div>

          {/* Card 2: Timeline & Coverage */}
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-3">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? 'टाइमलाइन & टारगेट' : 'Timeline & Target'}
            </h4>

            <div className="grid grid-cols-2 gap-3">
              <VFDatePicker
                label={isHindi ? 'स्टार्ट डेट' : 'Start Date'}
                required
                placeholder={isHindi ? 'तारीख चुनें' : 'Select date'}
                value={milestoneForm.startDate}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, startDate: e.target.value })}
              />
              <VFDatePicker
                label={isHindi ? 'एंड डेट' : 'End Date'}
                required
                placeholder={isHindi ? 'तारीख चुनें' : 'Select date'}
                value={milestoneForm.endDate}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, endDate: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <VFInput
                label={isHindi ? 'कवरेज (%)' : 'Coverage (%)'}
                type="number"
                min="0"
                max="100"
                value={String(milestoneForm.targetSyllabusCoverage)}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, targetSyllabusCoverage: Number(e.target.value) })}
                rightIcon={<span className="font-mono font-bold text-xs text-foreground">%</span>}
                className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
              />

              <VFSelect
                label={isHindi ? 'स्टेटस' : 'Status'}
                value={milestoneForm.status}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, status: e.target.value as any })}
                options={[
                  { label: 'Upcoming', value: 'Upcoming' },
                  { label: 'In Progress', value: 'In Progress' },
                  { label: 'Scheduled', value: 'Scheduled' },
                  { label: 'Completed', value: 'Completed' },
                ]}
                className="bg-slate-100 border-border h-9 text-xs rounded-[4px] w-full"
              />
            </div>
          </div>

          {/* Card 3: Scope Notes */}
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-2">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? 'गाइडलाइंस' : 'Guidelines'}
            </h4>
            <VFTextarea
              rows={3}
              placeholder="e.g. 50% prescribed syllabus coverage."
              value={milestoneForm.notes}
              onChange={(e) => setMilestoneForm({ ...milestoneForm, notes: e.target.value })}
              className="bg-slate-100 border-border text-xs rounded-[4px]"
            />
          </div>
        </form>
      </VFDrawer>

      {/* ─── CLASS TEACHER NOTES DRAWER ─── */}
      <VFDrawer
        isOpen={isCtNotesDrawerOpen}
        onClose={() => setIsCtNotesDrawerOpen(false)}
        title={isHindi ? 'क्लास टीचर नोट्स अपडेट करें' : 'Edit Class Teacher Notes'}
        description={`${currentClassProfile.className}${ownedSections.length ? ` · ${ownedSections.join(', ')}` : ''}`}
        className="max-w-md"
        bodyClassName="p-2.5 space-y-2"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton size="sm" variant="outline" onClick={() => setIsCtNotesDrawerOpen(false)}>
              {t('action.cancel')}
            </VFButton>
            <VFButton size="sm" disabled={noteSave.isPending} onClick={() => saveCtNotes()}>
              {isHindi ? 'नोट्स सहेजें' : 'Save Notes'}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={saveCtNotes} className="space-y-2">
          <VFInput
            label={isHindi ? 'क्लास मॉनिटर / CR नाम' : 'Class Monitors / CR Names'}
            value={ctNotesForm.monitors}
            onChange={(e) => setCtNotesForm({ ...ctNotesForm, monitors: e.target.value })}
            placeholder="e.g. Aarav Verma, Ananya Sharma"
          />
          <VFInput
            label={isHindi ? 'रूम / सीटिंग नोट' : 'Room / Seating Note'}
            value={ctNotesForm.roomNote}
            onChange={(e) => setCtNotesForm({ ...ctNotesForm, roomNote: e.target.value })}
            placeholder="e.g. Room 201 — Front row reserved for lab groups"
          />
          <VFTextarea
            label={isHindi ? 'PTM / अभिभावक फॉलो-अप' : 'PTM / Parent Follow-up Notes'}
            rows={3}
            value={ctNotesForm.ptmNote}
            onChange={(e) => setCtNotesForm({ ...ctNotesForm, ptmNote: e.target.value })}
            placeholder={isHindi ? 'अभिभावक बैठक के लिए मुख्य बिंदु...' : 'Points to discuss with parents...'}
          />
          <VFTextarea
            label={isHindi ? 'सामान्य कक्षा रिमार्क्स' : 'General Class Remarks'}
            rows={3}
            value={ctNotesForm.remarks}
            onChange={(e) => setCtNotesForm({ ...ctNotesForm, remarks: e.target.value })}
            placeholder={isHindi ? 'अनुशासन, प्रोजेक्ट्स या रिमाइंडर...' : 'Discipline, projects, or reminders...'}
          />
        </form>
      </VFDrawer>

      {/* ─── SET SYLLABUS & CHAPTER COMPLETION DRAWER ─── */}
      <VFDrawer
        isOpen={Boolean(syllabusTarget)}
        onClose={() => setSyllabusTarget(null)}
        title={syllabusTarget ? `${isHindi ? 'सिलेबस' : 'Syllabus'} · ${syllabusTarget.name}` : 'Syllabus'}
        description={
          syllabusTarget
            ? `${selectedClassId} · ${syllabusTarget.code}${!canTeacherEditSubject(syllabusTarget) ? (isHindi ? ' (केवल देखने के लिए)' : ' (Read-only)') : ''}`
            : ''
        }
        className="max-w-lg"
        bodyClassName="p-2.5 space-y-2"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton size="sm" variant="outline" onClick={() => setSyllabusTarget(null)}>
              {isHindi ? 'बंद करें' : 'Done'}
            </VFButton>
          </div>
        }
      >
        {syllabusTarget && (() => {
          const canEdit = canTeacherEditSubject(syllabusTarget);
          if (!curriculum.data) {
            return (
              <div role="status" className="space-y-2 text-xs text-muted-foreground">
                <p>{curriculum.isError
                  ? (isHindi ? 'पाठ्यक्रम लोड नहीं हो सका।' : 'Could not load the syllabus.')
                  : (isHindi ? 'पाठ्यक्रम लोड हो रहा है…' : 'Loading syllabus…')}</p>
                {curriculum.isError && (
                  <VFButton size="sm" variant="outline" onClick={() => void curriculum.refetch()}>
                    {isHindi ? 'फिर से कोशिश करें' : 'Try again'}
                  </VFButton>
                )}
              </div>
            );
          }
          const chs = getChaptersForSubject(syllabusTarget);
          const done = chs.filter((c) => c.completed).length;
          const pct = chs.length > 0 ? Math.round((done / chs.length) * 100) : 0;
          return (
            <div className="space-y-2">
              {!canEdit && (
                <div className="text-xs text-slate-700 bg-slate-100 border border-border rounded-[4px] px-3 py-2">
                  {isHindi
                    ? `यह विषय ${syllabusTarget.teacherInCharge} द्वारा पढ़ाया जाता है। आप प्रगति देख सकते हैं लेकिन बदलाव नहीं कर सकते।`
                    : `This subject is assigned to ${syllabusTarget.teacherInCharge}. You can monitor progress in read-only mode.`}
                </div>
              )}
              <div className="p-3 rounded-[4px] bg-slate-50 border border-border space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>{isHindi ? 'प्रगति' : 'Completion Progress'}</span>
                  <span className="font-mono text-emerald-700">{done} / {chs.length} ({pct}%)</span>
                </div>
                <div className="w-full h-2 rounded-[2px] bg-slate-200 overflow-hidden">
                  <div className="h-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
                </div>
              </div>

              {canEdit && (
                <div className="flex items-center gap-2">
                  <VFInput
                    value={newChapterTitle}
                    onChange={(e) => setNewChapterTitle(e.target.value)}
                    placeholder={isHindi ? 'नया चैप्टर / टॉपिक जोड़ें...' : 'Add chapter or topic…'}
                  />
                  <VFButton
                    size="sm"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    disabled={!newChapterTitle.trim() || chapterSave.isPending}
                    onClick={() => {
                      const next = [
                        ...chs,
                        { id: `ch-${Date.now()}`, title: newChapterTitle.trim(), completed: false },
                      ];
                      persistChapters(syllabusTarget, next, true);
                    }}
                  >
                    {isHindi ? 'जोड़ें' : 'Add'}
                  </VFButton>
                </div>
              )}

              <div className="space-y-1.5 max-h-[380px] overflow-y-auto no-scrollbar pr-1">
                {chs.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-[4px] border border-border bg-white hover:bg-slate-50"
                  >
                    <div className="min-w-0 flex-1">
                      <VFCheckbox
                        label={ch.title}
                        checked={ch.completed}
                        disabled={!canEdit || chapterSave.isPending}
                        onChange={() => {
                          if (!canEdit) return;
                          const next = chs.map((item) =>
                            item.id === ch.id ? { ...item, completed: !item.completed } : item,
                          );
                          persistChapters(syllabusTarget, next);
                        }}
                        className="accent-emerald-600"
                      />
                    </div>
                    {canEdit && (
                      <VFButton
                        type="button"
                        size="icon"
                        variant="danger"
                        disabled={chapterSave.isPending}
                        onClick={() => {
                          const next = chs.filter((item) => item.id !== ch.id);
                          persistChapters(syllabusTarget, next);
                        }}
                        className="h-7 w-7 rounded-[4px] shrink-0"
                        title={isHindi ? 'हटाएँ' : 'Remove'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </VFButton>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(deleteSubjectTarget)}
        onClose={() => setDeleteSubjectTarget(null)}
        onConfirm={() => {
          if (deleteSubjectTarget) {
            void handleDeleteSubject(deleteSubjectTarget.code, deleteSubjectTarget.name, deleteSubjectTarget.mappingId);
            setDeleteSubjectTarget(null);
          }
        }}
        variant="danger"
        title={isHindi ? 'सब्जेक्ट हटाएं?' : 'Remove Subject?'}
        description={
          deleteSubjectTarget
            ? isHindi
              ? `क्या आप वाकई "${deleteSubjectTarget.name}" (${deleteSubjectTarget.code}) को ${currentClassProfile.className} से हटाना चाहते हैं?`
              : `Are you sure you want to remove "${deleteSubjectTarget.name}" (${deleteSubjectTarget.code}) from ${currentClassProfile.className}?`
            : ''
        }
        confirmLabel={isHindi ? 'हटाएं' : 'Remove'}
        cancelLabel={t('action.cancel')}
      />

      <VFConfirmDialog
        isOpen={Boolean(deleteMilestoneTarget)}
        onClose={() => setDeleteMilestoneTarget(null)}
        onConfirm={() => {
          if (deleteMilestoneTarget) {
            void handleDeleteMilestone(deleteMilestoneTarget.id, deleteMilestoneTarget.title);
            setDeleteMilestoneTarget(null);
          }
        }}
        variant="danger"
        title={isHindi ? 'माइलस्टोन हटाएं?' : 'Delete Milestone?'}
        description={
          deleteMilestoneTarget
            ? isHindi
              ? `क्या आप वाकई माइलस्टोन "${deleteMilestoneTarget.title}" को हटाना चाहते हैं?`
              : `Are you sure you want to delete milestone "${deleteMilestoneTarget.title}"?`
            : ''
        }
        confirmLabel={isHindi ? 'हटाएं' : 'Delete'}
        cancelLabel={t('action.cancel')}
      />
    </VFPageContainer>
  );
}
