import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageToolbar,
  VFPersonPhoto,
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
  cn,
} from '@vidyafloww/ui';
import { escapeHtml, splitClassSection } from '@vidyafloww/utils';
import {
  ArrowLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Building2,
  Check,
  Download,
  ExternalLink,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { printHtmlViaIframe } from '../profile/types';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { useTranslation } from '../../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import {
  confirmAction,
  showCompletionModal,
  showErrorModal,
  showRejectionModal,
} from '../../lib/actionModal';
import { useGlobalStore } from '../../stores/globalStore';

export interface BasicStudentRow {
  id: string;
  admNo: string;
  name: string;
  class: string;
  section?: string;
  roll?: string | number;
  house?: string;
  gender?: string;
  guardian?: string;
  phone?: string;
  status: string;
  avatarUrl?: string;
  gpa?: string | number;
}

interface AcademicSection {
  id: string;
  name: string;
  code?: string;
  capacity?: number;
  room_number?: string;
  class_teacher_id?: string | null;
  class_teacher_name?: string;
  student_count?: number;
}

interface AcademicClassRow {
  id: string;
  name: string;
  code?: string;
  stage?: string;
  class_mentor_name?: string;
  room_number?: string;
  numeric_grade?: number;
  numeric_order?: number;
  student_count?: number;
  sections?: AcademicSection[];
}

interface StaffOptionRow {
  id: string;
  full_name?: string;
  name?: string;
  designation?: string;
}

interface ExamCycleRow {
  id: string;
  name?: string;
  code?: string;
}

interface ExamMarkRow {
  admission_number?: string;
  examination?: string;
  examination_id?: string;
  examination_code?: string;
  examination_name?: string;
  total_marks?: string | number;
  obtained_marks?: string | number;
  max_total_marks?: string | number;
  max_marks?: string | number;
}

interface AcademicSessionRow {
  id: string;
  name?: string;
  label?: string;
  is_current?: boolean;
}

const CLASS_CARD_ACCENTS = [
  { header: 'bg-blue-50 border-blue-200', icon: 'bg-blue-600 text-white', bar: 'bg-blue-600' },
  { header: 'bg-emerald-50 border-emerald-200', icon: 'bg-emerald-600 text-white', bar: 'bg-emerald-600' },
  { header: 'bg-indigo-50 border-indigo-200', icon: 'bg-indigo-600 text-white', bar: 'bg-indigo-600' },
  { header: 'bg-amber-50 border-amber-200', icon: 'bg-amber-600 text-white', bar: 'bg-amber-600' },
  { header: 'bg-rose-50 border-rose-200', icon: 'bg-rose-600 text-white', bar: 'bg-rose-600' },
  { header: 'bg-teal-50 border-teal-200', icon: 'bg-teal-600 text-white', bar: 'bg-teal-600' },
];

// 1. Class & Section Management (Cards Grid + Create Class + Add Section + View/Move Students Drawer)
export function StudentClassSectionView({
  students,
  onUpdated,
}: {
  students: BasicStudentRow[];
  onUpdated?: () => void;
}) {
  const navigate = useNavigate();
  const { lang } = useTranslation();
  const hi = lang === 'hi';

  const [classSearch, setClassSearch] = React.useState('');
  const [studentSearch, setStudentSearch] = React.useState('');
  const [classStudentPage, setClassStudentPage] = React.useState(1);
  const [openedClassId, setOpenedClassId] = React.useState<string>('');
  const [openedSectionId, setOpenedSectionId] = React.useState<string>('');
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [targetClassId, setTargetClassId] = React.useState('');
  const [targetSectionId, setTargetSectionId] = React.useState('');
  const [moveReason, setMoveReason] = React.useState('');
  const [moving, setMoving] = React.useState(false);
  const [moveDrawerOpen, setMoveDrawerOpen] = React.useState(false);

  // Create / Edit Class Drawer
  const [classDrawerOpen, setClassDrawerOpen] = React.useState(false);
  const [editingClass, setEditingClass] = React.useState<AcademicClassRow | null>(null);
  const [newClassName, setNewClassName] = React.useState('');
  const [newClassCode, setNewClassCode] = React.useState('');
  const [newClassNumeric, setNewClassNumeric] = React.useState('');
  const [newClassStage, setNewClassStage] = React.useState('Secondary');
  const [newClassMentor, setNewClassMentor] = React.useState('');
  const [newClassRoom, setNewClassRoom] = React.useState('');
  const [newClassSections, setNewClassSections] = React.useState('A, B');
  const [savingClass, setSavingClass] = React.useState(false);

  // Add / Edit Section Drawer
  const [sectionDrawerOpen, setSectionDrawerOpen] = React.useState(false);
  const [editingSection, setEditingSection] = React.useState<AcademicSection | null>(null);
  const [secClassId, setSecClassId] = React.useState('');
  const [secName, setSecName] = React.useState('');
  const [secCapacity, setSecCapacity] = React.useState('40');
  const [secRoom, setSecRoom] = React.useState('');
  const [secTeacherId, setSecTeacherId] = React.useState('');
  const [savingSec, setSavingSec] = React.useState(false);

  const classesQuery = useQuery({
    queryKey: ['students-classes-sections'],
    queryFn: async () => {
      const res = await apiClient.get(API_ENDPOINTS.ACADEMICS.CLASSES);
      return extractApiList<AcademicClassRow>(res);
    },
  });

  const staffQuery = useQuery({
    queryKey: ['students-classes-staff'],
    queryFn: async () => {
      const res = await apiClient.get(API_ENDPOINTS.STAFF.LIST);
      return extractApiList<StaffOptionRow>(res);
    },
  });

  const classes = classesQuery.data ?? [];
  const staffOptions = staffQuery.data ?? [];

  const normClass = (val: string) => String(val || '').replace(/^class\s*/i, '').trim().toLowerCase();

  const matchesClassSection = (student: BasicStudentRow, cls: AcademicClassRow, sec?: AcademicSection | null) => {
    const sCls = normClass(student.class);
    const cName = normClass(cls.name);
    const cNum = cls.numeric_grade !== null && cls.numeric_grade !== undefined ? String(cls.numeric_grade) : '';
    const classMatches = sCls === cName || (Boolean(cNum) && (sCls === cNum || sCls.startsWith(`${cNum} `)));
    if (!classMatches) return false;
    if (sec) {
      return String(student.section || '').trim().toLowerCase() === sec.name.trim().toLowerCase();
    }
    return true;
  };

  const activeStudents = React.useMemo(
    () => students.filter((s) => String(s.status || '').toLowerCase() === 'active'),
    [students]
  );

  const countFor = (cls: AcademicClassRow, sec?: AcademicSection) => {
    if (sec && typeof sec.student_count === 'number') return sec.student_count;
    if (!sec && typeof cls.student_count === 'number') return cls.student_count;
    return activeStudents.filter((s) => matchesClassSection(s, cls, sec)).length;
  };

  const filteredClasses = React.useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.class_mentor_name || '').toLowerCase().includes(q) ||
        (c.room_number || '').toLowerCase().includes(q) ||
        (c.sections ?? []).some(
          (sec) =>
            sec.name.toLowerCase().includes(q) ||
            (sec.class_teacher_name || '').toLowerCase().includes(q) ||
            (sec.room_number || '').toLowerCase().includes(q)
        )
    );
  }, [classes, classSearch]);

  const activeFilterClass = classes.find((c) => c.id === openedClassId) || null;
  const activeFilterSection = activeFilterClass?.sections?.find((sec) => sec.id === openedSectionId) || null;

  const CLASS_PAGE_SIZE = 20;
  const classStudentsQuery = useQuery({
    queryKey: ['students-class-section-roster', openedClassId, openedSectionId, studentSearch, classStudentPage],
    enabled: Boolean(openedClassId),
    queryFn: async () => {
      const params: Record<string, string | number> = {
        grade_class: openedClassId,
        status: 'active',
        page: classStudentPage,
        page_size: CLASS_PAGE_SIZE,
      };
      if (openedSectionId) params.section = openedSectionId;
      if (studentSearch.trim()) params.search = studentSearch.trim();
      const res = await apiClient.get(API_ENDPOINTS.STUDENTS.LIST, { params });
      const rawRows = extractApiList<Record<string, unknown>>(res);
      const mapped: BasicStudentRow[] = rawRows.map((r) => {
        const parsed = splitClassSection(String(r.class_section_label || ''));
        return {
          id: String(r.id || ''),
          admNo: String(r.admission_number || ''),
          name: String(r.full_name || ''),
          class: parsed.className,
          section: parsed.section,
          roll: r.current_roll_number ? String(r.current_roll_number) : undefined,
          house: String(r.house_name || ''),
          guardian: String(r.primary_guardian_name || ''),
          status: String(r.status || 'active'),
          avatarUrl: r.avatar_url ? String(r.avatar_url) : undefined,
        };
      });
      const payload = res.data as { count?: number; total_pages?: number };
      const count = typeof payload?.count === 'number' ? payload.count : mapped.length;
      const totalPages =
        typeof payload?.total_pages === 'number'
          ? payload.total_pages
          : Math.max(1, Math.ceil(count / CLASS_PAGE_SIZE));
      return { rows: mapped, count, totalPages };
    },
  });

  const filteredStudents = React.useMemo(() => {
    if (openedClassId) return classStudentsQuery.data?.rows ?? [];
    return [];
  }, [openedClassId, classStudentsQuery.data]);
  const classStudentTotal = classStudentsQuery.data?.count ?? 0;
  const classStudentTotalPages = classStudentsQuery.data?.totalPages ?? 1;

  const targetClass = classes.find((c) => c.id === targetClassId) || null;
  const targetSections = targetClass?.sections ?? [];

  React.useEffect(() => {
    if (targetClass && !targetSections.some((sec) => sec.id === targetSectionId)) {
      setTargetSectionId(targetSections[0]?.id || '');
    } else if (!targetClass) {
      setTargetSectionId('');
    }
  }, [targetClass, targetSections, targetSectionId]);

  const visibleIds = filteredStudents.map((s) => s.id);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const toggleAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const toggleOne = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const openClassPage = (classId: string, sectionId = '') => {
    setOpenedClassId(classId);
    setOpenedSectionId(sectionId);
    setSelectedIds([]);
    setStudentSearch('');
    setClassStudentPage(1);
  };

  const openCreateClass = () => {
    setEditingClass(null);
    setNewClassName('');
    setNewClassCode('');
    setNewClassNumeric(String(classes.length + 1));
    setNewClassStage('Secondary');
    setNewClassMentor('');
    setNewClassRoom('');
    setNewClassSections('');
    setClassDrawerOpen(true);
  };

  const openEditClass = (cls: AcademicClassRow) => {
    setEditingClass(cls);
    setNewClassName(cls.name || '');
    setNewClassCode(cls.code || '');
    setNewClassNumeric(cls.numeric_grade !== undefined && cls.numeric_grade !== null ? String(cls.numeric_grade) : '');
    setNewClassStage(cls.stage || 'Secondary');
    setNewClassMentor(cls.class_mentor_name || '');
    setNewClassRoom(cls.room_number || '');
    setNewClassSections('');
    setClassDrawerOpen(true);
  };

  const handleSaveClass = async () => {
    const trimmedName = newClassName.trim();
    const numeric = Number(newClassNumeric);
    const code = (newClassCode.trim() || `CLS-${trimmedName.replace(/\s+/g, '-').toUpperCase()}`).slice(0, 30);
    if (!trimmedName) {
      showErrorModal({
        title: hi ? 'जानकारी अधूरी है' : 'Missing Class Name',
        description: hi ? 'कृपया कक्षा का नाम दर्ज करें (जैसे Class 10 या Nursery)।' : 'Enter a class name (e.g. Class 10 or Nursery).',
      });
      return;
    }

    if (editingClass) {
      const ok = await confirmAction({
        title: hi ? 'कक्षा अपडेट करें?' : `Update ${editingClass.name}?`,
        description: hi
          ? `${trimmedName} की जानकारी अपडेट की जाएगी।`
          : `Save changes to ${trimmedName}.`,
        confirmLabel: hi ? 'सहेजें' : 'Save Changes',
        cancelLabel: hi ? 'रद्द करें' : 'Cancel',
        variant: 'success',
      });
      if (!ok) return;

      setSavingClass(true);
      try {
        await apiClient.patch(API_ENDPOINTS.ACADEMICS.CLASS_DETAIL(editingClass.id), {
          name: trimmedName,
          code,
          numeric_grade: Number.isFinite(numeric) && numeric >= 0 ? numeric : 0,
          stage: newClassStage,
          class_mentor_name: newClassMentor.trim(),
          room_number: newClassRoom.trim(),
        });
        setClassDrawerOpen(false);
        await classesQuery.refetch();
        showCompletionModal({
          title: hi ? 'कक्षा अपडेट हुई' : 'Class Updated',
          description: `${trimmedName} details have been updated.`,
        });
      } catch (err) {
        showErrorModal({
          title: hi ? 'अपडेट विफल' : 'Update Failed',
          description: err instanceof Error ? err.message : 'Unable to update class.',
        });
      } finally {
        setSavingClass(false);
      }
      return;
    }

    const sectionNames = newClassSections
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    const ok = await confirmAction({
      title: hi ? 'नई कक्षा बनाएँ?' : 'Create New Class?',
      description: hi
        ? `${trimmedName} कक्षा ${sectionNames.length > 0 ? `अनुभाग (${sectionNames.join(', ')}) के साथ` : ''} बनाई जाएगी।`
        : `Create "${trimmedName}"${sectionNames.length > 0 ? ` with section(s) ${sectionNames.join(', ')}` : ' (class-level teacher)'}.`,
      confirmLabel: hi ? 'कक्षा बनाएँ' : 'Create Class',
      cancelLabel: hi ? 'रद्द करें' : 'Cancel',
      variant: 'success',
      details: [
        { label: hi ? 'कक्षा' : 'Class', value: trimmedName },
        { label: hi ? 'कोड' : 'Code', value: code, mono: true },
        { label: hi ? 'अनुभाग' : 'Sections', value: sectionNames.join(', ') || (hi ? 'कोई नहीं' : 'None') },
      ],
    });
    if (!ok) return;

    setSavingClass(true);
    try {
      await apiClient.post(API_ENDPOINTS.ACADEMICS.CLASSES, {
        name: trimmedName,
        code,
        numeric_grade: Number.isFinite(numeric) && numeric >= 0 ? numeric : 0,
        stage: newClassStage,
        class_mentor_name: sectionNames.length === 0 ? newClassMentor.trim() : '',
        room_number: newClassRoom.trim(),
        display_order: Number.isFinite(numeric) ? numeric : classes.length + 1,
        section_names: sectionNames,
      });
      setClassDrawerOpen(false);
      await classesQuery.refetch();
      showCompletionModal({
        title: hi ? 'नई कक्षा बन गई' : 'Class Created',
        description: hi
          ? `${trimmedName} सफलतापूर्वक जोड़ी गई।`
          : `${trimmedName} has been added successfully.`,
        details: [
          { label: hi ? 'कक्षा' : 'Class', value: trimmedName },
          { label: hi ? 'अनुभाग' : 'Sections', value: sectionNames.join(', ') || '—' },
        ],
      });
    } catch (err) {
      showErrorModal({
        title: hi ? 'कक्षा नहीं बन सकी' : 'Could Not Create Class',
        description: err instanceof Error ? err.message : 'Class code may already exist.',
      });
    } finally {
      setSavingClass(false);
    }
  };

  const handleDeleteClass = async (cls: AcademicClassRow) => {
    const enrolled = countFor(cls);
    const ok = await confirmAction({
      title: hi ? 'कक्षा हटाएँ?' : `Delete ${cls.name}?`,
      description:
        enrolled > 0
          ? hi
            ? `चेतावनी: इस कक्षा में ${enrolled} सक्रिय छात्र हैं। हटाने से पहले छात्रों को अन्य कक्षा में भेजें।`
            : `Warning: ${enrolled} active student(s) are currently in this class. Move them before deleting if needed.`
          : hi
            ? `${cls.name} और इसके अनुभाग हटाए जाएँगे।`
            : `This will permanently remove ${cls.name} and its empty sections.`,
      confirmLabel: hi ? 'हटाएँ' : 'Delete Class',
      cancelLabel: hi ? 'रद्द करें' : 'Cancel',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await apiClient.delete(API_ENDPOINTS.ACADEMICS.CLASS_DETAIL(cls.id));
      if (openedClassId === cls.id) {
        setOpenedClassId('');
        setOpenedSectionId('');
      }
      await classesQuery.refetch();
      showCompletionModal({
        title: hi ? 'कक्षा हटाई गई' : 'Class Deleted',
        description: `${cls.name} has been removed.`,
      });
    } catch (err) {
      showErrorModal({
        title: hi ? 'हटाने में त्रुटि' : 'Delete Failed',
        description: err instanceof Error ? err.message : 'Unable to delete class.',
      });
    }
  };

  const openAddSection = (classId?: string) => {
    setEditingSection(null);
    setSecClassId(classId || openedClassId || classes[0]?.id || '');
    setSecName('');
    setSecCapacity('40');
    setSecRoom('');
    setSecTeacherId('');
    setSectionDrawerOpen(true);
  };

  const openEditSection = (cls: AcademicClassRow, sec: AcademicSection) => {
    setEditingSection(sec);
    setSecClassId(cls.id);
    setSecName(sec.name || '');
    setSecCapacity(String(sec.capacity ?? 40));
    setSecRoom(sec.room_number || '');
    setSecTeacherId(sec.class_teacher_id ? String(sec.class_teacher_id) : '');
    setSectionDrawerOpen(true);
  };

  const handleSaveSection = async () => {
    const cls = classes.find((c) => c.id === secClassId);
    const trimmedName = secName.trim().toUpperCase();
    if (!cls || !trimmedName) {
      showErrorModal({
        title: hi ? 'जानकारी अधूरी है' : 'Missing Details',
        description: hi ? 'कृपया कक्षा और अनुभाग का नाम दर्ज करें।' : 'Select a class and enter a section name (e.g. A, B, C).',
      });
      return;
    }

    const ok = await confirmAction({
      title: editingSection
        ? hi ? 'अनुभाग अपडेट करें?' : `Update Section ${editingSection.name}?`
        : hi ? 'नया अनुभाग जोड़ें?' : 'Create Section?',
      description: editingSection
        ? hi
          ? `${cls.name} · Sec ${trimmedName} की जानकारी और कक्षा शिक्षक अपडेट किया जाएगा।`
          : `Save changes to ${cls.name} · Section ${trimmedName}.`
        : hi
          ? `${cls.name} में अनुभाग ${trimmedName} जोड़ा जाएगा।`
          : `Add Section ${trimmedName} to ${cls.name}.`,
      confirmLabel: editingSection ? (hi ? 'सहेजें' : 'Save Section') : (hi ? 'अनुभाग बनाएँ' : 'Create Section'),
      cancelLabel: hi ? 'रद्द करें' : 'Cancel',
      variant: 'success',
    });
    if (!ok) return;

    const gradeNum = cls.numeric_grade ?? (normClass(cls.name) || cls.code || 'CLS');
    const code = `${gradeNum}-${trimmedName}`.slice(0, 40);
    setSavingSec(true);
    try {
      if (editingSection) {
        await apiClient.patch(API_ENDPOINTS.ACADEMICS.SECTION_DETAIL(editingSection.id), {
          grade_class: cls.id,
          name: trimmedName,
          capacity: Math.max(1, Number(secCapacity) || 40),
          room_number: secRoom.trim(),
          class_teacher_id: secTeacherId || null,
        });
      } else {
        await apiClient.post(API_ENDPOINTS.ACADEMICS.SECTIONS, {
          grade_class: cls.id,
          name: trimmedName,
          code,
          capacity: Math.max(1, Number(secCapacity) || 40),
          room_number: secRoom.trim(),
          class_teacher_id: secTeacherId || null,
        });
      }
      setSectionDrawerOpen(false);
      await classesQuery.refetch();
      showCompletionModal({
        title: editingSection
          ? hi ? 'अनुभाग अपडेट हुआ' : 'Section Updated'
          : hi ? 'नया अनुभाग जोड़ा गया' : 'Section Created',
        description: hi
          ? `${cls.name} · Sec ${trimmedName} सफलतापूर्वक सहेजा गया।`
          : `Section ${trimmedName} in ${cls.name} has been saved.`,
      });
    } catch (err) {
      showErrorModal({
        title: hi ? 'अनुभाग सहेजा नहीं जा सका' : 'Could Not Save Section',
        description: err instanceof Error ? err.message : 'Section may already exist for this class.',
      });
    } finally {
      setSavingSec(false);
    }
  };

  const handleDeleteSection = async (cls: AcademicClassRow, sec: AcademicSection) => {
    const enrolled = countFor(cls, sec);
    const ok = await confirmAction({
      title: hi ? 'अनुभाग हटाएँ?' : `Delete Section ${sec.name}?`,
      description:
        enrolled > 0
          ? hi
            ? `${cls.name} · Sec ${sec.name} में ${enrolled} सक्रिय छात्र हैं।`
            : `Warning: ${enrolled} student(s) are currently in ${cls.name} · Sec ${sec.name}.`
          : hi
            ? `${cls.name} से अनुभाग ${sec.name} हटाया जाएगा।`
            : `Remove Section ${sec.name} from ${cls.name}.`,
      confirmLabel: hi ? 'हटाएँ' : 'Delete Section',
      cancelLabel: hi ? 'रद्द करें' : 'Cancel',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await apiClient.delete(API_ENDPOINTS.ACADEMICS.SECTION_DETAIL(sec.id));
      await classesQuery.refetch();
    } catch (err) {
      showErrorModal({
        title: hi ? 'हटाने में त्रुटि' : 'Delete Failed',
        description: err instanceof Error ? err.message : 'Unable to delete section.',
      });
    }
  };

  const handleMoveStudents = async () => {
    if (selectedIds.length === 0 || !targetClass) {
      showErrorModal({
        title: hi ? 'चयन अधूरा है' : 'Selection Required',
        description: hi
          ? 'कृपया स्थानांतरण हेतु कम से कम एक छात्र और लक्ष्य कक्षा चुनें।'
          : 'Select at least one student and a target class to move them into.',
      });
      return;
    }

    const targetSecObj = targetSections.find((sec) => sec.id === targetSectionId) || null;
    const targetLabel = targetSecObj ? `${targetClass.name} · Section ${targetSecObj.name}` : targetClass.name;

    const ok = await confirmAction({
      title: hi ? 'छात्रों को नई कक्षा / अनुभाग में भेजें?' : 'Move Selected Students?',
      description: hi
        ? `${selectedIds.length} छात्र को ${targetLabel} में स्थानांतरित किया जाएगा।`
        : `Move ${selectedIds.length} student(s) into ${targetLabel}. Their active enrollment and history will stay updated.`,
      confirmLabel: hi ? 'स्थानांतरित करें' : 'Move Students',
      cancelLabel: hi ? 'रद्द करें' : 'Cancel',
      variant: 'warning',
      details: [
        { label: hi ? 'छात्र संख्या' : 'Students', value: String(selectedIds.length), mono: true },
        { label: hi ? 'लक्ष्य' : 'Destination', value: targetLabel },
      ],
    });
    if (!ok) return;

    setMoving(true);
    try {
      const res = await apiClient.post(API_ENDPOINTS.STUDENTS.ASSIGN_SECTION, {
        student_ids: selectedIds,
        target_grade_class_id: targetClass.id,
        target_section_id: targetSecObj?.id || null,
        reason: moveReason.trim(),
      });
      const payload = res?.data?.data ?? res?.data ?? {};
      const movedCount = Number(payload.moved_count ?? selectedIds.length);
      const skippedCount = Number(payload.skipped_count ?? 0);

      setSelectedIds([]);
      setMoveReason('');
      setMoveDrawerOpen(false);
      await classesQuery.refetch();
      await classStudentsQuery.refetch();
      onUpdated?.();

      showCompletionModal({
        title: hi ? 'छात्र स्थानांतरण पूर्ण' : 'Students Moved',
        description:
          skippedCount > 0
            ? hi
              ? `${movedCount} छात्र स्थानांतरित हुए, ${skippedCount} पहले से इसी अनुभाग में थे।`
              : `Moved ${movedCount} student(s) to ${targetLabel}. ${skippedCount} were already in that section.`
            : hi
            ? `${movedCount} छात्र सफलतापूर्वक ${targetLabel} में भेजे गए।`
            : `Successfully moved ${movedCount} student(s) into ${targetLabel}.`,
        details: [
          { label: hi ? 'स्थानांतरित' : 'Moved', value: String(movedCount), mono: true },
          { label: hi ? 'लक्ष्य' : 'Target', value: targetLabel },
        ],
      });
    } catch (err) {
      showErrorModal({
        title: hi ? 'स्थानांतरण विफल' : 'Move Failed',
        description: err instanceof Error ? err.message : 'Unable to move selected students.',
      });
    } finally {
      setMoving(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      {activeFilterClass ? (
        /* ── DEDICATED FULL-PAGE CLASS & SECTION VIEW ── */
        (() => {
          const secs = activeFilterClass.sections ?? [];
          const hasSections = secs.length > 0;
          const totalClsCount = countFor(activeFilterClass);
          const displayTeacher = activeFilterSection
            ? activeFilterSection.class_teacher_name || (hi ? 'नियुक्त नहीं' : 'Not assigned')
            : !hasSections
              ? activeFilterClass.class_mentor_name || (hi ? 'नियुक्त नहीं' : 'Not assigned')
              : '';
          const displayRoom = activeFilterSection
            ? activeFilterSection.room_number || activeFilterClass.room_number || '—'
            : activeFilterClass.room_number || '—';
          const displayCap = activeFilterSection
            ? activeFilterSection.capacity ?? 40
            : secs.reduce((sum, s) => sum + (Number(s.capacity) || 40), 0);

          return (
            <>
              {/* Unified Clean Top Bar */}
              <VFPageToolbar className="shrink-0 flex-wrap gap-2">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="h-8 px-2.5 shrink-0"
                    leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                    onClick={() => {
                      setOpenedClassId('');
                      setOpenedSectionId('');
                      setSelectedIds([]);
                    }}
                  >
                    {hi ? 'कक्षाएँ' : 'Classes'}
                  </VFButton>
                  <div className="min-w-0 flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm sm:text-base font-black text-slate-950 truncate leading-tight">
                      {activeFilterClass.name}
                    </h2>
                    {activeFilterClass.stage && (
                      <VFBadge variant="outline" className="text-[10px]">{activeFilterClass.stage}</VFBadge>
                    )}
                    <span className="hidden md:inline-flex items-center gap-3 text-xs text-slate-700 pl-2 border-l border-border">
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5 text-primary" />
                        <strong className="text-slate-950">{displayTeacher}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Building2 className="h-3.5 w-3.5 text-slate-500" />
                        {displayRoom}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono font-bold">
                        <Users className="h-3.5 w-3.5 text-emerald-600" />
                        {classStudentTotal}{displayCap > 0 ? `/${displayCap}` : ''}
                      </span>
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 sm:ml-auto flex-wrap">
                  {activeFilterSection ? (
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-8"
                      leftIcon={<Pencil className="h-3.5 w-3.5" />}
                      onClick={() => openEditSection(activeFilterClass, activeFilterSection)}
                    >
                      {hi ? 'अनुभाग / शिक्षक' : 'Edit Section'}
                    </VFButton>
                  ) : !hasSections ? (
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-8"
                      leftIcon={<Pencil className="h-3.5 w-3.5" />}
                      onClick={() => openEditClass(activeFilterClass)}
                    >
                      {hi ? 'कक्षा / शिक्षक' : 'Edit Class'}
                    </VFButton>
                  ) : null}
                  <VFButton
                    size="sm"
                    className="h-8"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => openAddSection(activeFilterClass.id)}
                  >
                    {hi ? 'अनुभाग जोड़ें' : 'Add Section'}
                  </VFButton>
                </div>
              </VFPageToolbar>

              {/* Full-Height Student Roster Table Card with Sleek Section Tabs */}
              <VFCard className="flex-1 min-h-0 flex flex-col overflow-hidden" bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden">
                {hasSections && (
                  <div className="px-2.5 border-b border-border bg-white flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenedSectionId('');
                        setSelectedIds([]);
                        setClassStudentPage(1);
                      }}
                      className={cn(
                        'inline-flex items-center gap-1.5 px-3 py-2.5 text-xs border-b-2 transition-colors whitespace-nowrap cursor-pointer',
                        !openedSectionId
                          ? 'border-primary text-primary font-black'
                          : 'border-transparent text-slate-600 hover:text-slate-950 font-semibold',
                      )}
                    >
                      <span>{hi ? 'सभी अनुभाग' : 'All'}</span>
                      <span
                        className={cn(
                          'px-1.5 py-0.5 rounded-[3px] font-mono text-[10px] font-bold leading-none',
                          !openedSectionId ? 'bg-orange-100 text-orange-900' : 'bg-slate-100 text-slate-600',
                        )}
                      >
                        {totalClsCount}
                      </span>
                    </button>
                    {secs.map((sec) => {
                      const secCount = countFor(activeFilterClass, sec);
                      const active = openedSectionId === sec.id;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => {
                            setOpenedSectionId(sec.id);
                            setSelectedIds([]);
                            setClassStudentPage(1);
                          }}
                          className={cn(
                            'inline-flex items-center gap-1.5 px-3 py-2.5 text-xs border-b-2 transition-colors whitespace-nowrap cursor-pointer',
                            active
                              ? 'border-primary text-primary font-black'
                              : 'border-transparent text-slate-600 hover:text-slate-950 font-semibold',
                          )}
                        >
                          <span>{hi ? `सेक्शन ${sec.name}` : `Section ${sec.name}`}</span>
                          <span
                            className={cn(
                              'px-1.5 py-0.5 rounded-[3px] font-mono text-[10px] font-bold leading-none',
                              active ? 'bg-orange-100 text-orange-900' : 'bg-slate-100 text-slate-600',
                            )}
                          >
                            {secCount}{sec.capacity ? `/${sec.capacity}` : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="px-2.5 py-2 border-b border-border bg-slate-50/70 flex items-center justify-between gap-2 shrink-0 flex-wrap">
                  <VFSearchBar
                    size="sm"
                    showShortcut={false}
                    value={studentSearch}
                    onChange={(v) => {
                      setStudentSearch(v);
                      setClassStudentPage(1);
                    }}
                    onSearch={(v) => {
                      setStudentSearch(v);
                      setClassStudentPage(1);
                    }}
                    placeholder={hi ? 'छात्र नाम या प्रवेश क्र. खोजें...' : 'Search student name or Adm No...'}
                    className="w-60 sm:w-72"
                  />
                  <div className="flex items-center gap-2 flex-wrap">
                    {selectedIds.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setSelectedIds([])}
                          className="text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          {hi ? 'चयन हटाएँ' : 'Clear'}
                        </button>
                        <VFButton
                          size="sm"
                          className="h-8"
                          leftIcon={<ArrowRightLeft className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setTargetClassId(activeFilterClass.id);
                            const altSec = secs.find((sec) => sec.id !== openedSectionId);
                            setTargetSectionId(altSec?.id || secs[0]?.id || '');
                            setMoveDrawerOpen(true);
                          }}
                        >
                          {hi ? `सेक्शन बदलें (${selectedIds.length})` : `Move to Section (${selectedIds.length})`}
                        </VFButton>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto">
                  {filteredStudents.length === 0 ? (
                    <div className="p-4">
                      <VFEmptyState
                        compact
                        title={hi ? 'इस अनुभाग में कोई छात्र नहीं है' : 'No students in this class/section'}
                        description={hi ? 'इस कक्षा/अनुभाग में अभी कोई सक्रिय छात्र नहीं है।' : 'No active students are currently enrolled here.'}
                      />
                    </div>
                  ) : (
                    <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                      <VFTableHead>
                        <VFTableRow>
                          <VFTableHeaderCell width="40px" align="center" sticky>
                            <input
                              type="checkbox"
                              checked={allVisibleSelected}
                              onChange={toggleAllVisible}
                              aria-label="Select all students"
                              className="h-4 w-4 rounded-[3px] border border-border accent-orange-600 cursor-pointer align-middle"
                            />
                          </VFTableHeaderCell>
                          <VFTableHeaderCell width="56px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
                          <VFTableHeaderCell sticky>{hi ? 'छात्र नाम' : 'Student Name'}</VFTableHeaderCell>
                          <VFTableHeaderCell sticky>{hi ? 'अभिभावक' : 'Father / Guardian'}</VFTableHeaderCell>
                          <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
                          <VFTableHeaderCell sticky align="center">{hi ? 'सेक्शन' : 'Sec'}</VFTableHeaderCell>
                          <VFTableHeaderCell sticky align="center">{hi ? 'रोल' : 'Roll'}</VFTableHeaderCell>
                          <VFTableHeaderCell sticky align="right">{hi ? 'प्रोफ़ाइल' : 'Profile'}</VFTableHeaderCell>
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {filteredStudents.map((s) => {
                          const checked = selectedIds.includes(s.id);
                          const parsed = s.section ? { className: s.class || '—', section: s.section } : splitClassSection(s.class);
                          return (
                            <VFTableRow
                              key={s.id}
                              className={cn('cursor-pointer', checked && 'bg-orange-50/70')}
                              onClick={() => toggleOne(s.id)}
                            >
                              <VFTableCell align="center" onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleOne(s.id)}
                                  aria-label={`Select ${s.name}`}
                                  className="h-4 w-4 rounded-[3px] border border-border accent-orange-600 cursor-pointer align-middle"
                                />
                              </VFTableCell>
                              <VFTableCell align="center">
                                <VFPersonPhoto src={s.avatarUrl} name={s.name} size="sm" />
                              </VFTableCell>
                              <VFTableCell className="font-bold text-slate-950 truncate">{s.name}</VFTableCell>
                              <VFTableCell className="text-xs text-slate-700 truncate">{s.guardian || '—'}</VFTableCell>
                              <VFTableCell className="font-mono text-xs text-slate-700">{s.admNo}</VFTableCell>
                              <VFTableCell align="center" className="font-mono text-xs text-slate-700">{parsed.section || '—'}</VFTableCell>
                              <VFTableCell align="center" className="font-mono text-slate-800">{s.roll ?? '—'}</VFTableCell>
                              <VFTableCell align="right" onClick={(e) => e.stopPropagation()}>
                                <VFButton
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-xs"
                                  leftIcon={<ExternalLink className="h-3 w-3" />}
                                  onClick={() =>
                                    navigate({
                                      to: '/students/$studentId',
                                      params: { studentId: encodeURIComponent(s.id || s.admNo) },
                                    })
                                  }
                                >
                                  {hi ? 'खोलें' : 'Open'}
                                </VFButton>
                              </VFTableCell>
                            </VFTableRow>
                          );
                        })}
                      </VFTableBody>
                    </VFTable>
                  )}
                </div>

                {/* Pagination Bar inside Class/Section View */}
                {classStudentTotal > 0 && (
                  <div className="shrink-0 px-3 py-1.5 border-t border-border bg-white flex items-center justify-between gap-2 text-xs">
                    <span className="text-muted-foreground font-medium">
                      {hi
                        ? `${(classStudentPage - 1) * CLASS_PAGE_SIZE + 1}–${Math.min(classStudentTotal, classStudentPage * CLASS_PAGE_SIZE)} / ${classStudentTotal} छात्र`
                        : `Showing ${(classStudentPage - 1) * CLASS_PAGE_SIZE + 1}–${Math.min(classStudentTotal, classStudentPage * CLASS_PAGE_SIZE)} of ${classStudentTotal}`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="h-7 px-2"
                        disabled={classStudentPage <= 1 || classStudentsQuery.isFetching}
                        onClick={() => setClassStudentPage((p) => Math.max(1, p - 1))}
                      >
                        {hi ? 'पिछला' : 'Prev'}
                      </VFButton>
                      <span className="px-2 font-mono text-[11px] font-bold text-slate-800 whitespace-nowrap">
                        {classStudentPage} / {classStudentTotalPages}
                      </span>
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="h-7 px-2"
                        disabled={classStudentPage >= classStudentTotalPages || classStudentsQuery.isFetching}
                        onClick={() => setClassStudentPage((p) => Math.min(classStudentTotalPages, p + 1))}
                      >
                        {hi ? 'अगला' : 'Next'}
                      </VFButton>
                    </div>
                  </div>
                )}
              </VFCard>
            </>
          );
        })()
      ) : (
        /* ── CLASSES & SECTIONS CARDS GRID ── */
        <>
          <VFPageToolbar>
            <VFSearchBar
              size="sm"
              showShortcut={false}
              value={classSearch}
              onChange={setClassSearch}
              onSearch={setClassSearch}
              placeholder={hi ? 'कक्षा, अनुभाग, शिक्षक या कक्ष खोजें...' : 'Search classes, sections, teacher, or room...'}
              className="w-full sm:w-80"
            />
            <div className="flex items-center gap-1.5 sm:ml-auto flex-wrap">
              <VFButton
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={openCreateClass}
              >
                {hi ? 'नई कक्षा बनाएँ' : 'Create Class'}
              </VFButton>
            </div>
          </VFPageToolbar>

          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
            {classesQuery.isPending ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-52 rounded-[4px] border border-border bg-white animate-pulse" />
                ))}
              </div>
            ) : filteredClasses.length === 0 ? (
              <VFCard bodyClassName="p-3.5">
                <VFEmptyState
                  compact
                  title={hi ? 'कोई कक्षा नहीं मिली' : 'No classes found'}
                  description={hi ? 'नई कक्षा बनाने के लिए "Create Class" दबाएँ।' : 'Click "Create Class" to add your first class and sections.'}
                  primaryAction={{
                    label: hi ? 'नई कक्षा बनाएँ' : 'Create Class',
                    onClick: openCreateClass,
                  }}
                />
              </VFCard>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {filteredClasses.map((cls, idx) => {
                  const accent = CLASS_CARD_ACCENTS[idx % CLASS_CARD_ACCENTS.length];
                  const secs = cls.sections ?? [];
                  const hasSections = secs.length > 0;
                  const totalClsCount = countFor(cls);
                  const totalCap = secs.reduce((sum, s) => sum + (Number(s.capacity) || 40), 0);

                  return (
                    <VFCard key={cls.id} bodyClassName="p-0 flex flex-col h-full overflow-hidden">
                      {/* Card Header Band */}
                      <div className={cn('px-3 py-2 border-b flex items-center justify-between gap-2', accent.header)}>
                        <button
                          type="button"
                          onClick={() => openClassPage(cls.id)}
                          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                        >
                          <span className={cn('h-9 w-9 rounded-[4px] flex items-center justify-center shrink-0 shadow-xs', accent.icon)}>
                            <GraduationCap className="h-4.5 w-4.5" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="text-base font-black text-slate-950 truncate leading-tight">{cls.name}</h3>
                            <div className="text-[10.5px] font-bold text-slate-600 uppercase tracking-wide truncate">
                              {[cls.stage, cls.code].filter(Boolean).join(' · ') || trLabel(hi, 'Class', 'कक्षा')}
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openAddSection(cls.id)}
                            title={hi ? 'अनुभाग जोड़ें' : 'Add Section'}
                            className="h-7 px-2 rounded-[4px] border border-slate-300 bg-white text-[11px] font-bold text-slate-800 hover:bg-primary hover:text-white hover:border-primary inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>{hi ? 'अनुभाग' : 'Sec'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditClass(cls)}
                            title={hi ? 'कक्षा संपादित करें' : 'Edit Class'}
                            className="h-7 w-7 rounded-[4px] border border-slate-300 bg-white text-slate-600 hover:bg-slate-800 hover:text-white hover:border-slate-800 inline-flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteClass(cls)}
                            title={hi ? 'कक्षा हटाएँ' : 'Delete Class'}
                            className="h-7 w-7 rounded-[4px] border border-slate-300 bg-white text-slate-500 hover:bg-rose-600 hover:text-white hover:border-rose-600 inline-flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <UserX className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Body: Per-Section Class Teachers OR Class-Level Teacher (when no sections) */}
                      <div className="p-2.5 flex-1 space-y-1.5 bg-white">
                        {hasSections ? (
                          secs.map((sec) => {
                            const secCount = countFor(cls, sec);
                            const cap = Math.max(1, Number(sec.capacity) || 40);
                            const fillPct = Math.min(100, Math.round((secCount / cap) * 100));
                            const teacher = sec.class_teacher_name || '';
                            const room = sec.room_number || cls.room_number || '—';

                            return (
                              <div
                                key={sec.id}
                                onClick={() => openClassPage(cls.id, sec.id)}
                                className="group rounded-[4px] border border-border bg-white hover:border-primary/50 hover:bg-orange-50/30 p-2 cursor-pointer transition-colors space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="px-2 py-0.5 rounded-[3px] bg-slate-800 text-white font-mono text-[11px] font-black shrink-0">
                                      Sec {sec.name}
                                    </span>
                                    <span
                                      className={cn(
                                        'text-xs font-bold truncate',
                                        teacher ? 'text-slate-900' : 'text-amber-700 italic',
                                      )}
                                      title={teacher || 'Assign Class Teacher'}
                                    >
                                      {teacher || (hi ? 'शिक्षक नियुक्त करें' : 'No class teacher')}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span className="text-[11px] font-mono text-slate-600">
                                      {hi ? 'कक्ष' : 'Rm'} {room}
                                    </span>
                                    <span className="font-mono text-xs font-black text-slate-950">
                                      {secCount}/{cap}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openEditSection(cls, sec);
                                      }}
                                      title={hi ? 'शिक्षक / अनुभाग संपादित करें' : 'Edit Section & Class Teacher'}
                                      className="h-5 w-5 rounded-[3px] text-slate-400 hover:bg-slate-800 hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
                                    >
                                      <Pencil className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleDeleteSection(cls, sec);
                                      }}
                                      title={hi ? 'अनुभाग हटाएँ' : 'Delete Section'}
                                      className="h-5 w-5 rounded-[3px] text-slate-400 hover:bg-rose-600 hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
                                    >
                                      ×
                                    </button>
                                  </div>
                                </div>
                                <div className="w-full h-1.5 rounded-[2px] bg-slate-100 overflow-hidden">
                                  <div className={cn('h-full', accent.bar)} style={{ width: `${fillPct}%` }} />
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          /* Single Class (No Sections): Class itself holds the Class Teacher */
                          <div className="rounded-[4px] border border-border bg-slate-50/70 p-2.5 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <UserCheck className="h-4 w-4 text-primary shrink-0" />
                                <div className="min-w-0">
                                  <div className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                                    {hi ? 'कक्षा शिक्षक' : 'Class Teacher'}
                                  </div>
                                  <div className={cn('text-xs font-black truncate', cls.class_mentor_name ? 'text-slate-950' : 'text-amber-700 italic')}>
                                    {cls.class_mentor_name || (hi ? 'नियुक्त नहीं' : 'Not assigned')}
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => openEditClass(cls)}
                                className="text-[11px] font-bold text-primary hover:underline shrink-0 cursor-pointer"
                              >
                                {cls.class_mentor_name ? (hi ? 'बदलें' : 'Edit') : (hi ? 'नियुक्त करें' : 'Assign')}
                              </button>
                            </div>
                            <div className="flex items-center justify-between pt-1.5 border-t border-border/80 text-xs">
                              <span className="inline-flex items-center gap-1 text-slate-700">
                                <Building2 className="h-3.5 w-3.5 text-slate-500" />
                                {hi ? 'कक्ष' : 'Room'} <strong className="font-mono">{cls.room_number || '—'}</strong>
                              </span>
                              <span className="inline-flex items-center gap-1 font-mono font-black text-slate-950">
                                <Users className="h-3.5 w-3.5 text-primary" />
                                {totalClsCount} {hi ? 'छात्र' : 'students'}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Card Footer: Open Dedicated Class Page */}
                      <button
                        type="button"
                        onClick={() => openClassPage(cls.id)}
                        className="w-full px-3 py-2 bg-slate-50 hover:bg-orange-50 border-t border-border flex items-center justify-between text-xs font-bold text-slate-800 hover:text-primary transition-colors cursor-pointer"
                      >
                        <span>
                          {hasSections
                            ? hi
                              ? `${secs.length} अनुभाग · ${totalClsCount}${totalCap > 0 ? `/${totalCap}` : ''} छात्र`
                              : `${secs.length} Section(s) · ${totalClsCount}${totalCap > 0 ? `/${totalCap}` : ''} Students`
                            : hi
                              ? `कक्षा खोलें (${totalClsCount} छात्र)`
                              : `Open Class (${totalClsCount} Students)`}
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </VFCard>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* Move / Trade Students Between Sections Drawer */}
      <VFDrawer
        isOpen={moveDrawerOpen}
        onClose={() => setMoveDrawerOpen(false)}
        title={
          hi
            ? `${selectedIds.length} छात्र का सेक्शन बदलें`
            : `Move ${selectedIds.length} Student(s) to Another Section`
        }
        description={
          hi
            ? 'चयनित छात्रों को वर्तमान अनुभाग से नई कक्षा या अनुभाग में स्थानांतरित करें।'
            : 'Transfer the selected student(s) from their current section to the destination class and section.'
        }
        className="max-w-md"
        bodyClassName="p-4 space-y-3"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton size="sm" variant="outline" onClick={() => setMoveDrawerOpen(false)}>
              {hi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            <VFButton
              size="sm"
              disabled={selectedIds.length === 0 || !targetClassId}
              isLoading={moving}
              leftIcon={<ArrowRightLeft className="h-3.5 w-3.5" />}
              onClick={() => void handleMoveStudents()}
            >
              {hi ? `स्थानांतरित करें (${selectedIds.length})` : `Confirm Move (${selectedIds.length})`}
            </VFButton>
          </div>
        }
      >
        <div className="rounded-[4px] border border-border bg-slate-50 p-2.5 space-y-1.5 max-h-44 overflow-y-auto">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            {hi ? 'चयनित छात्र' : 'Selected Students'} ({selectedIds.length})
          </p>
          {filteredStudents
            .filter((s) => selectedIds.includes(s.id))
            .map((s) => {
              const p = s.section ? { className: s.class || '—', section: s.section } : splitClassSection(s.class);
              return (
                <div key={s.id} className="flex items-center justify-between gap-2 text-xs py-1 border-t border-slate-200/70 first:border-t-0">
                  <span className="font-semibold text-slate-900 truncate">{s.name}</span>
                  <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                    {p.className}{p.section ? `-${p.section}` : ''}
                  </span>
                </div>
              );
            })}
        </div>

        <VFSelect
          label={hi ? 'लक्ष्य कक्षा' : 'Destination Class'}
          value={targetClassId}
          onChange={(e) => {
            const nextId = String(e.target.value);
            setTargetClassId(nextId);
            const nextCls = classes.find((c) => c.id === nextId);
            const nextSecs = nextCls?.sections ?? [];
            setTargetSectionId(nextSecs[0]?.id || '');
          }}
          options={[
            { value: '', label: hi ? 'कक्षा चुनें...' : 'Select class...' },
            ...classes.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />

        <VFSelect
          label={hi ? 'लक्ष्य अनुभाग (Section)' : 'Destination Section'}
          disabled={!targetClass}
          value={targetSectionId}
          onChange={(e) => setTargetSectionId(String(e.target.value))}
          options={
            targetSections.length === 0
              ? [{ value: '', label: hi ? 'कोई अनुभाग नहीं' : 'No Section' }]
              : targetSections.map((sec) => ({
                  value: sec.id,
                  label: `Section ${sec.name} (${countFor(targetClass!, sec)}/${sec.capacity ?? 40})`,
                }))
          }
        />

        <VFInput
          label={hi ? 'कारण / टिप्पणी (वैकल्पिक)' : 'Reason / Note (Optional)'}
          value={moveReason}
          onChange={(e) => setMoveReason(e.target.value)}
          placeholder={hi ? 'जैसे: अभिभावक अनुरोध, अनुभाग संतुलन...' : 'e.g. Parent request, section balancing...'}
        />
      </VFDrawer>

      {/* Create / Edit Class Drawer */}
      <VFDrawer
        isOpen={classDrawerOpen}
        onClose={() => setClassDrawerOpen(false)}
        title={editingClass ? (hi ? `${editingClass.name} संपादित करें` : `Edit ${editingClass.name}`) : (hi ? 'नई कक्षा बनाएँ' : 'Create New Class')}
        description={
          editingClass
            ? hi ? 'कक्षा का नाम, कक्ष संख्या और (यदि अनुभाग नहीं है) कक्षा शिक्षक अपडेट करें।' : 'Update class details, room number, and class teacher.'
            : hi ? 'नई कक्षा जोड़ें। यदि अनुभाग हों तो कॉमा से अलग लिखें, वरना खाली छोड़ें।' : 'Add a class. Leave Initial Sections blank if this class has no sections and only one class teacher.'
        }
        bodyClassName="p-3 space-y-2.5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton size="sm" variant="outline" onClick={() => setClassDrawerOpen(false)}>
              {hi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            <VFButton
              size="sm"
              isLoading={savingClass}
              disabled={!newClassName.trim()}
              leftIcon={editingClass ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              onClick={() => void handleSaveClass()}
            >
              {editingClass ? (hi ? 'सहेजें' : 'Save Changes') : (hi ? 'कक्षा बनाएँ' : 'Create Class')}
            </VFButton>
          </div>
        }
      >
        <VFInput
          label={hi ? 'कक्षा का नाम' : 'Class Name'}
          value={newClassName}
          onChange={(e) => setNewClassName(e.target.value)}
          placeholder="e.g. Class 10 or Nursery"
        />
        <div className="grid grid-cols-2 gap-2">
          <VFInput
            label={hi ? 'कोड (वैकल्पिक)' : 'Code (Optional)'}
            value={newClassCode}
            onChange={(e) => setNewClassCode(e.target.value)}
            placeholder="e.g. CLS-10"
          />
          <VFInput
            label={hi ? 'क्रम / ग्रेड संख्या' : 'Numeric Grade'}
            type="number"
            min={0}
            max={20}
            value={newClassNumeric}
            onChange={(e) => setNewClassNumeric(e.target.value)}
          />
        </div>
        <VFSelect
          label={hi ? 'स्तर / चरण' : 'Stage'}
          value={newClassStage}
          onChange={(e) => setNewClassStage(String(e.target.value))}
          options={[
            { value: 'Foundational', label: 'Foundational (Pre-Primary)' },
            { value: 'Primary', label: 'Primary (1–5)' },
            { value: 'Middle', label: 'Middle (6–8)' },
            { value: 'Secondary', label: 'Secondary (9–10)' },
            { value: 'Senior Secondary', label: 'Senior Secondary (11–12)' },
          ]}
        />
        <div className="grid grid-cols-2 gap-2">
          <VFSelect
            label={hi ? 'कक्षा शिक्षक (जब अनुभाग न हों)' : 'Class Teacher (if no sections)'}
            value={newClassMentor}
            onChange={(e) => setNewClassMentor(String(e.target.value))}
            options={[
              { value: '', label: hi ? 'कोई चयन नहीं' : 'Unassigned' },
              ...staffOptions.map((st) => {
                const name = st.full_name || st.name || st.id;
                return { value: name, label: `${name}${st.designation ? ` · ${st.designation}` : ''}` };
              }),
            ]}
          />
          <VFInput
            label={hi ? 'कक्ष संख्या' : 'Room No.'}
            value={newClassRoom}
            onChange={(e) => setNewClassRoom(e.target.value)}
            placeholder="e.g. 204"
          />
        </div>
        {!editingClass && (
          <VFInput
            label={hi ? 'प्रारंभिक अनुभाग (वैकल्पिक)' : 'Initial Sections (optional, comma-separated)'}
            value={newClassSections}
            onChange={(e) => setNewClassSections(e.target.value)}
            placeholder="e.g. A, B (leave blank for single class)"
          />
        )}
      </VFDrawer>

      {/* Add / Edit Section Drawer */}
      <VFDrawer
        isOpen={sectionDrawerOpen}
        onClose={() => setSectionDrawerOpen(false)}
        title={
          editingSection
            ? hi ? `अनुभाग ${editingSection.name} संपादित करें` : `Edit Section ${editingSection.name}`
            : hi ? 'नया अनुभाग जोड़ें' : 'Add Section to Class'
        }
        description={hi ? 'अनुभाग का कक्षा शिक्षक, क्षमता और कक्ष संख्या निर्धारित करें।' : 'Assign the class teacher, room number, and capacity for this section.'}
        bodyClassName="p-3 space-y-2.5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton size="sm" variant="outline" onClick={() => setSectionDrawerOpen(false)}>
              {hi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            <VFButton
              size="sm"
              isLoading={savingSec}
              disabled={!secClassId || !secName.trim()}
              leftIcon={editingSection ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              onClick={() => void handleSaveSection()}
            >
              {editingSection ? (hi ? 'सहेजें' : 'Save Section') : (hi ? 'अनुभाग बनाएँ' : 'Create Section')}
            </VFButton>
          </div>
        }
      >
        <VFSelect
          label={hi ? 'कक्षा' : 'Class'}
          value={secClassId}
          disabled={Boolean(editingSection)}
          onChange={(e) => setSecClassId(String(e.target.value))}
          options={classes.map((c) => ({ value: c.id, label: c.name }))}
        />
        <VFInput
          label={hi ? 'अनुभाग का नाम' : 'Section Name'}
          value={secName}
          onChange={(e) => setSecName(e.target.value)}
          placeholder="e.g. A, B, C"
        />
        <VFSelect
          label={hi ? 'कक्षा शिक्षक' : 'Class Teacher'}
          value={secTeacherId}
          onChange={(e) => setSecTeacherId(String(e.target.value))}
          options={[
            { value: '', label: hi ? 'कोई चयन नहीं' : 'Unassigned' },
            ...staffOptions.map((st) => ({
              value: st.id,
              label: `${st.full_name || st.name || st.id}${st.designation ? ` · ${st.designation}` : ''}`,
            })),
          ]}
        />
        <div className="grid grid-cols-2 gap-2">
          <VFInput
            label={hi ? 'अधिकतम क्षमता' : 'Capacity'}
            type="number"
            min={1}
            max={200}
            value={secCapacity}
            onChange={(e) => setSecCapacity(e.target.value)}
          />
          <VFInput
            label={hi ? 'कक्ष संख्या' : 'Room Number'}
            value={secRoom}
            onChange={(e) => setSecRoom(e.target.value)}
            placeholder="e.g. 204"
          />
        </div>
      </VFDrawer>
    </div>
  );
}

function trLabel(hi: boolean, en: string, hiText: string) {
  return hi ? hiText : en;
}

// 2. Student Promotion (Class-first + Marks-based Minimum % Rule + Confirm Modal)
export function StudentPromotionView({
  students,
  onPromoted,
}: {
  students: BasicStudentRow[];
  onPromoted: () => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [sourceClass, setSourceClass] = React.useState('');
  const [sourceSection, setSourceSection] = React.useState('');
  const [selectedExamCode, setSelectedExamCode] = React.useState('');
  const [minPct, setMinPct] = React.useState('33');
  const [holdBelowThreshold, setHoldBelowThreshold] = React.useState(true);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [targetSessionId, setTargetSessionId] = React.useState('');
  const [targetClassId, setTargetClassId] = React.useState('');
  const [targetSectionId, setTargetSectionId] = React.useState('');
  const [remarks, setRemarks] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const sessionsQuery = useQuery({
    queryKey: ['students-promotion-sessions'],
    queryFn: async () => extractApiList<AcademicSessionRow>(await apiClient.get(API_ENDPOINTS.ACADEMICS.SESSIONS)),
  });
  const classesQuery = useQuery({
    queryKey: ['students-promotion-classes'],
    queryFn: async () => extractApiList<AcademicClassRow>(await apiClient.get(API_ENDPOINTS.ACADEMICS.CLASSES)),
  });
  const examCyclesQuery = useQuery({
    queryKey: ['students-promotion-exam-cycles'],
    queryFn: async () => extractApiList<ExamCycleRow>(await apiClient.get(API_ENDPOINTS.EXAMINATIONS.CYCLES)),
  });
  const marksQuery = useQuery({
    queryKey: ['students-promotion-marks', selectedExamCode],
    queryFn: async () => {
      const res = await apiClient.get(
        API_ENDPOINTS.EXAMINATIONS.MARKS,
        selectedExamCode ? { params: { examination: selectedExamCode } } : undefined
      );
      return extractApiList<ExamMarkRow>(res);
    },
  });

  const sessions = sessionsQuery.data ?? [];
  const classes = classesQuery.data ?? [];
  const examCycles = examCyclesQuery.data ?? [];
  const targetClass = classes.find((c) => c.id === targetClassId);
  const availableSections = targetClass?.sections ?? [];

  const classOptions = React.useMemo(
    () => Array.from(new Set(students.map((s) => s.class).filter(Boolean))).sort(),
    [students]
  );
  const sectionOptions = React.useMemo(() => {
    if (!sourceClass) return [];
    return Array.from(
      new Set(
        students
          .filter((s) => s.class === sourceClass && s.section)
          .map((s) => String(s.section))
      )
    ).sort();
  }, [students, sourceClass]);

  const marksPctByAdm = React.useMemo(() => {
    const totals = new Map<string, { obt: number; max: number }>();
    for (const m of marksQuery.data ?? []) {
      const adm = String(m.admission_number || '').trim();
      if (!adm) continue;
      if (selectedExamCode && String(m.examination || m.examination_id || '') !== selectedExamCode) {
        continue;
      }
      const prev = totals.get(adm) ?? { obt: 0, max: 0 };
      prev.obt += Number(m.total_marks ?? m.obtained_marks ?? 0) || 0;
      prev.max += Number(m.max_total_marks ?? m.max_marks ?? 0) || 0;
      totals.set(adm, prev);
    }
    const pctMap = new Map<string, number>();
    totals.forEach((v, adm) => {
      if (v.max > 0) pctMap.set(adm, Number(((v.obt / v.max) * 100).toFixed(1)));
    });
    return pctMap;
  }, [marksQuery.data, selectedExamCode]);

  const thresholdNum = Math.max(0, Math.min(100, Number(minPct) || 0));

  const getStudentPct = React.useCallback(
    (s: BasicStudentRow): number | null => {
      if (marksPctByAdm.has(s.admNo)) return marksPctByAdm.get(s.admNo) ?? null;
      return null;
    },
    [marksPctByAdm]
  );

  // ONLY show students after a source Class is selected
  const classStudents = React.useMemo(() => {
    if (!sourceClass) return [];
    return students.filter((s) => {
      if (String(s.status).toLowerCase() !== 'active') return false;
      if (s.class !== sourceClass) return false;
      if (sourceSection && String(s.section || '') !== sourceSection) return false;
      return true;
    });
  }, [students, sourceClass, sourceSection]);

  const evalStatus = React.useCallback(
    (s: BasicStudentRow): 'pass' | 'below' | 'missing' => {
      const pct = getStudentPct(s);
      if (pct === null) return 'missing';
      return pct >= thresholdNum ? 'pass' : 'below';
    },
    [getStudentPct, thresholdNum]
  );

  const eligiblePassIds = React.useMemo(
    () =>
      classStudents
        .filter((s) => {
          const st = evalStatus(s);
          return holdBelowThreshold ? st !== 'below' : true;
        })
        .map((s) => s.id),
    [classStudents, evalStatus, holdBelowThreshold]
  );

  const passCount = classStudents.filter((s) => evalStatus(s) === 'pass').length;
  const belowCount = classStudents.filter((s) => evalStatus(s) === 'below').length;
  const missingCount = classStudents.filter((s) => evalStatus(s) === 'missing').length;

  // Auto-apply threshold whenever source class/section/threshold/toggle changes
  React.useEffect(() => {
    if (!sourceClass) {
      setSelectedIds([]);
      return;
    }
    setSelectedIds(eligiblePassIds);
  }, [sourceClass, sourceSection, thresholdNum, holdBelowThreshold, selectedExamCode]);

  const toggleId = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty: selectedIds.length > 0,
    enabled: !busy,
    description: hi
      ? `पदोन्नति के लिए ${selectedIds.length} छात्र चयनित हैं लेकिन अभी सबमिट नहीं किए गए हैं। बाहर जाने पर यह चयन हट जाएगा।`
      : `You have ${selectedIds.length} student(s) selected for promotion that have not been submitted yet. Leaving now will clear your selection.`,
    onDiscard: () => setSelectedIds([]),
  });

  const handlePromote = async () => {
    if (!sourceClass || selectedIds.length === 0 || !targetSessionId || !targetClassId) {
      showErrorModal({
        title: hi ? 'जानकारी अधूरी है' : 'Missing Selection',
        description: hi
          ? 'कृपया स्रोत कक्षा, कम से कम एक छात्र, लक्ष्य सत्र और लक्ष्य कक्षा चुनें।'
          : 'Select a source class, at least one student, a target academic session, and a target class.',
      });
      return;
    }

    const retainedCount = classStudents.length - selectedIds.length;
    const overriddenCount = classStudents.filter(
      (s) => selectedIds.includes(s.id) && evalStatus(s) === 'below'
    ).length;

    const ok = await confirmAction({
      title: hi ? 'चयनित छात्रों को पदोन्नत करें?' : 'Confirm Student Promotion?',
      description:
        overriddenCount > 0
          ? hi
            ? `ध्यान दें: ${overriddenCount} छात्र ${thresholdNum}% से कम अंक वाले चुने गए हैं। क्या आप आगे बढ़ना चाहते हैं?`
            : `Note: ${overriddenCount} selected student(s) scored below ${thresholdNum}%. Proceed with promotion?`
          : hi
            ? `${selectedIds.length} छात्र को ${sourceClass} से ${targetClass?.name || 'लक्ष्य कक्षा'} में पदोन्नत किया जाएगा।`
            : `Promote ${selectedIds.length} student(s) from ${sourceClass} to ${targetClass?.name || 'target class'}.`,
      confirmLabel: hi ? 'पदोन्नत करें' : 'Confirm & Promote',
      cancelLabel: hi ? 'रद्द करें' : 'Cancel',
      variant: overriddenCount > 0 ? 'warning' : 'success',
      details: [
        { label: hi ? 'स्रोत' : 'From', value: sourceSection ? `${sourceClass} · Sec ${sourceSection}` : sourceClass },
        { label: hi ? 'लक्ष्य' : 'To', value: targetClass?.name || '—' },
        { label: hi ? 'पदोन्नत' : 'Promoting', value: String(selectedIds.length), mono: true },
        { label: hi ? 'रोके गए' : 'Retained', value: String(retainedCount), mono: true },
      ],
    });
    if (!ok) return;

    setBusy(true);
    let succeeded = 0;
    let failed = 0;
    for (const id of selectedIds) {
      try {
        await apiClient.post(API_ENDPOINTS.STUDENTS.PROMOTE(id), {
          target_session_id: targetSessionId,
          target_grade_class_id: targetClassId,
          target_section_id: targetSectionId || null,
          remarks: remarks.trim() || `Promoted (min ${thresholdNum}%)`,
        });
        succeeded += 1;
      } catch {
        failed += 1;
      }
    }
    setBusy(false);
    setSelectedIds([]);
    onPromoted();

    if (failed === 0) {
      showCompletionModal({
        title: hi ? 'पदोन्नति पूर्ण' : 'Promotion Completed',
        description: hi
          ? `${succeeded} छात्र सफलतापूर्वक पदोन्नत हो गए।`
          : `${succeeded} student(s) promoted to ${targetClass?.name || 'target class'}.`,
        details: [
          { label: hi ? 'पदोन्नत' : 'Promoted', value: String(succeeded), mono: true },
          { label: hi ? 'रोके गए' : 'Retained', value: String(retainedCount), mono: true },
        ],
      });
    } else {
      showErrorModal({
        title: hi ? 'आंशिक त्रुटि' : 'Promotion Partially Failed',
        description: `${succeeded} succeeded, ${failed} failed. Verify target session enrollments.`,
      });
    }
  };

  return (
    <>
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-2.5 overflow-hidden">
      <VFCard
        className="lg:col-span-2 min-h-0 flex flex-col"
        title={
          sourceClass
            ? hi
              ? `${sourceClass} (${classStudents.length} छात्र)`
              : `${sourceClass}${sourceSection ? ` · Sec ${sourceSection}` : ''} (${classStudents.length} Students)`
            : hi
              ? 'पदोन्नति हेतु कक्षा चुनें'
              : 'Select Class for Promotion'
        }
        actions={
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="w-36">
              <VFSelect
                size="sm"
                value={sourceClass}
                onChange={(e) => {
                  const nextClass = String(e.target.value);
                  unsavedGuard.confirmAction(() => {
                    setSourceClass(nextClass);
                    setSourceSection('');
                  });
                }}
                options={[
                  { value: '', label: hi ? 'कक्षा चुनें...' : 'Select Class...' },
                  ...classOptions.map((c) => ({ value: c, label: c })),
                ]}
              />
            </div>
            {sectionOptions.length > 0 && (
              <div className="w-28">
                <VFSelect
                  size="sm"
                  value={sourceSection}
                  onChange={(e) => setSourceSection(String(e.target.value))}
                  options={[
                    { value: '', label: hi ? 'सभी सेक्शन' : 'All Sec' },
                    ...sectionOptions.map((sec) => ({ value: sec, label: `Sec ${sec}` })),
                  ]}
                />
              </div>
            )}
          </div>
        }
        bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
      >
        {/* Marks Rule Summary Strip */}
        {sourceClass && classStudents.length > 0 && (
          <div className="px-2.5 py-1.5 border-b border-border bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 flex-wrap">
              <VFBadge variant="success">{hi ? 'उत्तीर्ण' : 'Eligible'}: {passCount}</VFBadge>
              <VFBadge variant="danger">{hi ? `${thresholdNum}% से कम` : `< ${thresholdNum}% Held`}: {belowCount}</VFBadge>
              {missingCount > 0 && <VFBadge variant="outline">{hi ? 'अंक नहीं' : 'No Marks'}: {missingCount}</VFBadge>}
            </div>
            <div className="flex items-center gap-1.5">
              <VFButton size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => setSelectedIds(eligiblePassIds)}>
                {hi ? 'योग्य चुनें' : 'Select Eligible'}
              </VFButton>
              <VFButton size="sm" variant="ghost" className="h-6 px-2 text-[11px]" onClick={() => setSelectedIds([])}>
                {hi ? 'हटाएँ' : 'Clear'}
              </VFButton>
            </div>
          </div>
        )}

        {!sourceClass ? (
          <div className="p-4 flex-1 flex items-center justify-center">
            <VFEmptyState
              compact
              icon={<GraduationCap className="h-5 w-5 text-primary" />}
              title={hi ? 'पहले स्रोत कक्षा चुनें' : 'Select a source class first'}
              description={
                hi
                  ? 'सभी छात्र एक साथ नहीं दिखाए जाते। ऊपर कक्षा चुनें ताकि अंक-आधारित पदोन्नति लागू हो सके।'
                  : 'Choose a specific class above to load its students and apply minimum marks rules before promoting.'
              }
            />
          </div>
        ) : classStudents.length === 0 ? (
          <div className="p-4">
            <VFEmptyState
              compact
              title={hi ? 'कोई सक्रिय छात्र नहीं' : 'No active students'}
              description={hi ? 'इस कक्षा/सेक्शन में कोई सक्रिय छात्र नहीं मिला।' : 'No active students found in this class/section.'}
            />
          </div>
        ) : (
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell width="40px" align="center" sticky>
                  <input
                    type="checkbox"
                    aria-label="Select all eligible students"
                    checked={selectedIds.length === classStudents.length && classStudents.length > 0}
                    onChange={(e) => setSelectedIds(e.target.checked ? classStudents.map((s) => s.id) : [])}
                    className="h-3.5 w-3.5 rounded-xs border-slate-500"
                  />
                </VFTableHeaderCell>
                <VFTableHeaderCell width="56px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'छात्र नाम' : 'Student Name'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'सेक्शन' : 'Sec'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'रोल' : 'Roll'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'अंक %' : 'Marks %'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Rule'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {classStudents.map((s) => {
                const parsed = s.section ? { className: s.class || '—', section: s.section } : splitClassSection(s.class);
                const pct = getStudentPct(s);
                const st = evalStatus(s);
                const checked = selectedIds.includes(s.id);
                return (
                  <VFTableRow
                    key={s.id}
                    className={cn(
                      st === 'below' && 'bg-rose-50/60',
                      checked && st !== 'below' && 'bg-emerald-50/40'
                    )}
                  >
                    <VFTableCell align="center">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleId(s.id)}
                        className="h-3.5 w-3.5 rounded-xs border-slate-500"
                      />
                    </VFTableCell>
                    <VFTableCell align="center">
                      <VFPersonPhoto src={s.avatarUrl} name={s.name} size="sm" />
                    </VFTableCell>
                    <VFTableCell className="text-xs font-bold text-slate-950 truncate">{s.name}</VFTableCell>
                    <VFTableCell className="font-mono text-xs text-slate-700">{s.admNo}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-slate-700">{parsed.section}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-slate-800">{s.roll ?? '—'}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs font-black">
                      {pct !== null ? (
                        <span className={pct >= thresholdNum ? 'text-emerald-700' : 'text-rose-700'}>{pct}%</span>
                      ) : (
                        <span className="text-slate-400 font-medium">—</span>
                      )}
                    </VFTableCell>
                    <VFTableCell align="center">
                      {st === 'pass' ? (
                        <VFBadge variant="success">{hi ? 'योग्य' : 'Eligible'}</VFBadge>
                      ) : st === 'below' ? (
                        <VFBadge variant="danger">{hi ? 'रोकें' : `Retain (<${thresholdNum}%)`}</VFBadge>
                      ) : (
                        <VFBadge variant="outline">{hi ? 'अंक नहीं' : 'No Marks'}</VFBadge>
                      )}
                    </VFTableCell>
                  </VFTableRow>
                );
              })}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <VFCard
        className="lg:self-start"
        title={hi ? 'नियम एवं पदोन्नति लक्ष्य' : 'Rules & Target Class'}
        bodyClassName="p-2.5 space-y-2.5"
      >
        <div className="rounded-[4px] border border-border bg-slate-50 p-2.5 space-y-2">
          <div className="text-[11px] font-black uppercase tracking-wide text-slate-700">
            {hi ? 'अंक-आधारित योग्यता नियम' : 'Marks Eligibility Rule'}
          </div>
          <VFSelect
            size="sm"
            label={hi ? 'परीक्षा चक्र' : 'Exam Cycle'}
            value={selectedExamCode}
            onChange={(e) => setSelectedExamCode(String(e.target.value))}
            options={[
              { value: '', label: hi ? 'सभी रिकॉर्ड किए गए अंक' : 'All Recorded Marks' },
              ...examCycles.map((ec) => ({ value: ec.id, label: ec.name || ec.code || ec.id })),
            ]}
          />
          <VFInput
            label={hi ? 'न्यूनतम प्रतिशत (%)' : 'Minimum Marks % to Promote'}
            type="number"
            min={0}
            max={100}
            value={minPct}
            onChange={(e) => setMinPct(e.target.value)}
          />
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={holdBelowThreshold}
              onChange={(e) => setHoldBelowThreshold(e.target.checked)}
              className="h-3.5 w-3.5 accent-orange-600"
            />
            <span>
              {hi
                ? `${thresholdNum}% से कम अंक वाले छात्रों को रोकें`
                : `Auto-hold students below ${thresholdNum}%`}
            </span>
          </label>
        </div>

        <VFSelect
          label={hi ? 'लक्ष्य शैक्षणिक सत्र' : 'Target Academic Session'}
          value={targetSessionId}
          onChange={(e) => setTargetSessionId(String(e.target.value))}
          options={[
            { value: '', label: hi ? 'सत्र चुनें...' : 'Select session...' },
            ...sessions.map((ses) => ({
              value: ses.id,
              label: ses.name || ses.label || ses.id,
            })),
          ]}
        />
        <VFSelect
          label={hi ? 'लक्ष्य कक्षा' : 'Target Class'}
          value={targetClassId}
          onChange={(e) => {
            setTargetClassId(String(e.target.value));
            setTargetSectionId('');
          }}
          options={[
            { value: '', label: hi ? 'कक्षा चुनें...' : 'Select class...' },
            ...classes.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        {availableSections.length > 0 && (
          <VFSelect
            label={hi ? 'अनुभाग (वैकल्पिक)' : 'Target Section (Optional)'}
            value={targetSectionId}
            onChange={(e) => setTargetSectionId(String(e.target.value))}
            options={[
              { value: '', label: hi ? 'स्वतः / कोई नहीं' : 'Auto / None' },
              ...availableSections.map((sec) => ({ value: sec.id, label: sec.name })),
            ]}
          />
        )}
        <VFInput
          label={hi ? 'टिप्पणी (वैकल्पिक)' : 'Promotion Remarks (Optional)'}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder={hi ? 'वार्षिक परीक्षा उत्तीर्ण...' : 'Annual promotion...'}
        />
        <VFButton
          className="w-full"
          disabled={!sourceClass || selectedIds.length === 0 || !targetSessionId || !targetClassId}
          isLoading={busy}
          leftIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
          onClick={() => void handlePromote()}
        >
          {hi ? `चयनित (${selectedIds.length}) पदोन्नत करें` : `Promote ${selectedIds.length} Selected`}
        </VFButton>
      </VFCard>
    </div>
    <UnsavedChangesDialog guard={unsavedGuard} />
    </>
  );
}

// 3. Transfer & Withdrawal
export function StudentTransferView({
  students,
  onUpdated,
}: {
  students: BasicStudentRow[];
  onUpdated: () => void;
}) {
  const { lang } = useTranslation();
  const { activeSession } = useGlobalStore();
  const hi = lang === 'hi';
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'active' | 'withdrawn' | 'graduated'>('all');
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const st = String(s.status || '').toLowerCase();
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.admNo.toLowerCase().includes(q);
    });
  }, [students, search, statusFilter]);

  const activeCount = students.filter((s) => String(s.status).toLowerCase() === 'active').length;
  const withdrawnCount = students.filter((s) => String(s.status).toLowerCase() === 'withdrawn').length;
  const graduatedCount = students.filter((s) => String(s.status).toLowerCase() === 'graduated').length;

  const handleLifecycle = async (s: BasicStudentRow, action: 'withdraw' | 'readmit') => {
    const ok = await confirmAction({
      title:
        action === 'withdraw'
          ? hi ? 'छात्र को स्थानांतरित / वापस लें?' : 'Withdraw Student / Issue TC?'
          : hi ? 'छात्र का पुनः प्रवेश करें?' : 'Re-Admit Student?',
      description: `${s.name} (${s.admNo})`,
      confirmLabel: action === 'withdraw' ? (hi ? 'निकास दर्ज करें' : 'Withdraw Student') : (hi ? 'पुनः प्रवेश' : 'Re-Admit'),
      cancelLabel: hi ? 'रद्द करें' : 'Cancel',
      variant: action === 'withdraw' ? 'danger' : 'success',
    });
    if (!ok) return;

    setBusyId(s.id);
    try {
      const url = action === 'withdraw' ? API_ENDPOINTS.STUDENTS.WITHDRAW(s.id) : API_ENDPOINTS.STUDENTS.READMIT(s.id);
      await apiClient.post(url, { reason: action === 'withdraw' ? 'Transfer / Withdrawal' : 'Re-admitted' });
      onUpdated();
      if (action === 'withdraw') {
        showRejectionModal({
          title: hi ? 'छात्र निकास दर्ज हुआ' : 'Student Withdrawn',
          description: `${s.name} has been marked withdrawn and recorded in history.`,
          details: [{ label: hi ? 'प्रवेश क्र.' : 'Admission No.', value: s.admNo, mono: true }],
        });
      } else {
        showCompletionModal({
          title: hi ? 'छात्र पुनः प्रवेशित' : 'Student Re-Admitted',
          description: `${s.name} has been restored to Active enrollment.`,
          details: [{ label: hi ? 'प्रवेश क्र.' : 'Admission No.', value: s.admNo, mono: true }],
        });
      }
    } catch (err) {
      showErrorModal({
        title: hi ? 'कार्रवाई विफल' : 'Action Failed',
        description: err instanceof Error ? err.message : 'Unable to update student status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handlePrintTC = (s: BasicStudentRow) => {
    printHtmlViaIframe(
      `<div style="font-family:sans-serif;padding:28px;border:2px solid #0f172a">
        <h2 style="text-align:center;margin:0 0 12px">TRANSFER CERTIFICATE (TC)</h2>
        <p><strong>Student Name:</strong> ${escapeHtml(s.name)}</p>
        <p><strong>Admission No:</strong> ${escapeHtml(s.admNo)}</p>
        <p><strong>Class / Section:</strong> ${escapeHtml(s.class)} (${escapeHtml(s.section || 'A')})</p>
        <p><strong>Guardian:</strong> ${escapeHtml(s.guardian || '—')}</p>
        <p><strong>Status:</strong> ${escapeHtml(s.status)}</p>
        <p><strong>Academic Session:</strong> ${escapeHtml(activeSession)}</p>
      </div>`,
      `TC - ${s.name}`
    );
    showCompletionModal({
      title: hi ? 'TC प्रिंट तैयार' : 'Transfer Certificate Ready',
      description: `Print dialog opened for ${s.name} (${s.admNo}).`,
    });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard title={hi ? 'कुल रिकॉर्ड' : 'Total Records'} value={String(students.length)} accentColor="blue" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय' : 'Active'} value={String(activeCount)} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'उत्तीर्ण' : 'Graduated'} value={String(graduatedCount)} accentColor="indigo" icon={<GraduationCap className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'निकासित' : 'Withdrawn'} value={String(withdrawnCount)} accentColor="rose" icon={<UserX className="h-[18px] w-[18px]" />} />
      </div>

      <VFPageToolbar>
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
          <VFSearchBar
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            placeholder={hi ? 'छात्र नाम या प्रवेश क्रमांक...' : 'Search student name or adm no...'}
            className="w-60 sm:w-72"
          />
          <div className="w-40">
            <VFSelect
              size="sm"
              value={statusFilter}
              onChange={(e) => setStatusFilter(String(e.target.value) as typeof statusFilter)}
              options={[
                { value: 'all', label: hi ? 'सभी स्थिति' : 'All Statuses' },
                { value: 'active', label: hi ? 'सक्रिय' : 'Active' },
                { value: 'graduated', label: hi ? 'उत्तीर्ण' : 'Graduated' },
                { value: 'withdrawn', label: hi ? 'निकासित' : 'Withdrawn' },
              ]}
            />
          </div>
        </div>
      </VFPageToolbar>

      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell width="64px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'छात्र नाम' : 'Student Name'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'सेक्शन' : 'Section'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="right">{hi ? 'कार्रवाई' : 'Actions'}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {filtered.map((s) => {
              const st = String(s.status || '').toLowerCase();
              const parsed = s.section ? { className: s.class || '—', section: s.section } : splitClassSection(s.class);
              return (
                <VFTableRow key={s.id}>
                  <VFTableCell align="center">
                    <VFPersonPhoto src={s.avatarUrl} name={s.name} size="sm" />
                  </VFTableCell>
                  <VFTableCell className="text-xs font-bold text-slate-950 truncate">{s.name}</VFTableCell>
                  <VFTableCell className="font-mono text-xs text-slate-700">{s.admNo}</VFTableCell>
                  <VFTableCell align="center" className="text-xs font-semibold text-slate-800">{parsed.className}</VFTableCell>
                  <VFTableCell align="center" className="font-mono text-xs text-slate-700">{parsed.section}</VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge variant={st === 'withdrawn' ? 'danger' : st === 'active' ? 'success' : 'outline'}>
                      {s.status}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell align="right">
                    <div className="inline-flex items-center gap-1.5">
                      <VFButton size="sm" variant="outline" leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={() => handlePrintTC(s)}>
                        TC
                      </VFButton>
                      {st === 'withdrawn' ? (
                        <VFButton
                          size="sm"
                          variant="success"
                          isLoading={busyId === s.id}
                          leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                          onClick={() => void handleLifecycle(s, 'readmit')}
                        >
                          {hi ? 'पुनः प्रवेश' : 'Re-Admit'}
                        </VFButton>
                      ) : (
                        <VFButton
                          size="sm"
                          variant="danger"
                          isLoading={busyId === s.id}
                          leftIcon={<UserX className="h-3.5 w-3.5" />}
                          onClick={() => void handleLifecycle(s, 'withdraw')}
                        >
                          {hi ? 'निकास' : 'Withdraw'}
                        </VFButton>
                      )}
                    </div>
                  </VFTableCell>
                </VFTableRow>
              );
            })}
          </VFTableBody>
        </VFTable>
      </VFCard>
    </div>
  );
}

// 4. Student Reports (Roster + Sibling, Transfer, House, Gate-Pass History)
type ReportSubTab = 'roster' | 'siblings' | 'transfers' | 'houses' | 'gate-passes';

const REPORT_ENDPOINTS: Record<Exclude<ReportSubTab, 'roster'>, string> = {
  siblings: '/api/v1/students/reports/siblings/',
  transfers: '/api/v1/students/reports/transfers/',
  houses: '/api/v1/students/reports/houses/',
  'gate-passes': '/api/v1/students/reports/gate-passes/',
};

export function StudentReportsView({ students }: { students: BasicStudentRow[] }) {
  const { lang } = useTranslation();
  const { activeSession } = useGlobalStore();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);

  const [reportTab, setReportTab] = React.useState<ReportSubTab>('roster');
  const [classFilter, setClassFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');
  const [searchQuery, setSearchQuery] = React.useState('');

  const classOptions = React.useMemo(
    () => Array.from(new Set(students.map((s) => s.class).filter(Boolean))).sort(),
    [students]
  );

  const filtered = React.useMemo(
    () =>
      students.filter((s) => {
        if (classFilter && s.class !== classFilter) return false;
        if (statusFilter && String(s.status).toLowerCase() !== statusFilter) return false;
        return true;
      }),
    [students, classFilter, statusFilter]
  );

  const activeCount = filtered.filter((s) => String(s.status).toLowerCase() === 'active').length;
  const graduatedCount = filtered.filter((s) => String(s.status).toLowerCase() === 'graduated').length;

  const backendReportQuery = useQuery({
    queryKey: ['student-parity-report', reportTab, searchQuery, statusFilter],
    enabled: reportTab !== 'roster',
    queryFn: async () => {
      const endpoint = REPORT_ENDPOINTS[reportTab as Exclude<ReportSubTab, 'roster'>];
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (statusFilter) params.set('status', statusFilter);
      const res = await apiClient.get(`${endpoint}?${params.toString()}`);
      return res.data;
    },
  });

  const handleBackendCsvExport = async () => {
    if (reportTab === 'roster') return handleExportCsv();
    try {
      const endpoint = REPORT_ENDPOINTS[reportTab];
      const params = new URLSearchParams({ export: 'csv' });
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (statusFilter) params.set('status', statusFilter);
      const res = await apiClient.get(`${endpoint}?${params.toString()}`, { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reportTab}-report.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showCompletionModal({
        title: tr('CSV Report Downloaded', 'रिपोर्ट डाउनलोड पूर्ण'),
        description: tr(`Exported ${reportTab} report to CSV.`, `${reportTab} रिपोर्ट CSV में निर्यात हो गई।`),
      });
    } catch {
      showErrorModal({
        title: tr('Export Failed', 'निर्यात विफल'),
        description: tr('Could not export CSV report.', 'CSV रिपोर्ट निर्यात नहीं हो सकी।'),
      });
    }
  };

  const handleExportCsv = () => {
    const header = ['Admission No', 'Student Name', 'Class', 'Section', 'Roll No', 'Guardian', 'Phone', 'Status'];
    const rows = filtered.map((s) => [s.admNo, s.name, s.class, s.section || '', s.roll ?? '', s.guardian || '', s.phone || '', s.status]);
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `student-report-${activeSession.replace(/[^a-zA-Z0-9]/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showCompletionModal({
      title: hi ? 'रिपोर्ट डाउनलोड पूर्ण' : 'CSV Report Downloaded',
      description: hi ? `${filtered.length} छात्र रिकॉर्ड CSV में निर्यात हो गए।` : `Exported ${filtered.length} student record(s) to CSV.`,
      details: [{ label: hi ? 'सत्र' : 'Session', value: activeSession, mono: true }],
    });
  };

  const reportRows: any[] = backendReportQuery.data?.results || backendReportQuery.data?.data || [];
  const reportSummary = backendReportQuery.data?.summary || {};

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="flex items-center justify-between gap-2 flex-wrap shrink-0">
        <VFTabs
          variant="pills"
          activeTabId={reportTab}
          onTabChange={(id) => {
            setReportTab(id as ReportSubTab);
            setStatusFilter('');
            setSearchQuery('');
          }}
          items={[
            { id: 'roster', label: tr('Roster Report', 'रोस्टर रिपोर्ट') },
            { id: 'siblings', label: tr('Sibling Report', 'भाई-बहन रिपोर्ट') },
            { id: 'transfers', label: tr('Transfer Report', 'स्थानांतरण रिपोर्ट') },
            { id: 'houses', label: tr('House Report', 'हाउस रिपोर्ट') },
            { id: 'gate-passes', label: tr('Gate-Pass History', 'गेट-पास इतिहास') },
          ]}
        />
        <VFButton size="sm" className="h-8 rounded-[4px]" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={() => void handleBackendCsvExport()}>
          {tr('Export CSV', 'CSV डाउनलोड')}
        </VFButton>
      </div>

      {reportTab === 'roster' ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
            <VFStatCard title={hi ? 'चयनित छात्र' : 'Matched Students'} value={String(filtered.length)} accentColor="blue" icon={<FileSpreadsheet className="h-[18px] w-[18px]" />} />
            <VFStatCard title={hi ? 'सक्रिय' : 'Active'} value={String(activeCount)} accentColor="emerald" icon={<Check className="h-[18px] w-[18px]" />} />
            <VFStatCard title={hi ? 'उत्तीर्ण' : 'Graduated'} value={String(graduatedCount)} accentColor="indigo" icon={<GraduationCap className="h-[18px] w-[18px]" />} />
            <VFStatCard title={hi ? 'सत्र' : 'Session'} value={activeSession} accentColor="amber" icon={<Layers className="h-[18px] w-[18px]" />} />
          </div>

          <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
            <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="w-36">
                  <VFSelect
                    size="sm"
                    value={classFilter}
                    onChange={(e) => setClassFilter(String(e.target.value))}
                    options={[
                      { value: '', label: hi ? 'सभी कक्षाएँ' : 'All Classes' },
                      ...classOptions.map((c) => ({ value: c, label: `Class ${c}` })),
                    ]}
                  />
                </div>
                <div className="w-36">
                  <VFSelect
                    size="sm"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(String(e.target.value))}
                    options={[
                      { value: '', label: hi ? 'सभी स्थिति' : 'All Statuses' },
                      { value: 'active', label: hi ? 'सक्रिय' : 'Active' },
                      { value: 'graduated', label: hi ? 'उत्तीर्ण' : 'Graduated' },
                      { value: 'withdrawn', label: hi ? 'निकासित' : 'Withdrawn' },
                    ]}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-8"
                  leftIcon={<Printer className="h-3.5 w-3.5" />}
                  onClick={() => {
                    const rowsHtml = filtered
                      .map((s) => `<tr><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.admNo)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.name)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.class)}-${escapeHtml(s.section || '')}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.status)}</td></tr>`)
                      .join('');
                    printHtmlViaIframe(
                      `<div style="font-family:sans-serif;padding:24px"><h2>Student Roster Report (${escapeHtml(activeSession)})</h2><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Adm No</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Name</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Class</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Status</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`,
                      'Student Report'
                    );
                  }}
                >
                  {hi ? 'प्रिंट' : 'Print'}
                </VFButton>
              </div>
            </div>
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell width="64px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'छात्र नाम' : 'Student Name'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'पिता / अभिभावक' : 'Father / Guardian'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'सेक्शन' : 'Section'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {filtered.map((s) => {
                  const parsed = s.section ? { className: s.class || '—', section: s.section } : splitClassSection(s.class);
                  return (
                  <VFTableRow key={s.id}>
                    <VFTableCell align="center">
                      <VFPersonPhoto src={s.avatarUrl} name={s.name} size="sm" />
                    </VFTableCell>
                    <VFTableCell className="font-bold text-slate-950 truncate">{s.name}</VFTableCell>
                    <VFTableCell className="text-xs text-slate-700 truncate">{s.guardian || '—'}</VFTableCell>
                    <VFTableCell className="font-mono text-xs text-slate-800">{s.admNo}</VFTableCell>
                    <VFTableCell align="center" className="text-xs font-semibold text-slate-800">{parsed.className}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-slate-700">{parsed.section}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={String(s.status).toLowerCase() === 'active' ? 'success' : String(s.status).toLowerCase() === 'withdrawn' ? 'danger' : 'outline'}>
                        {s.status}
                      </VFBadge>
                    </VFTableCell>
                  </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
          </VFCard>
        </>
      ) : (
        <VFCard className="flex-1 min-h-0 flex flex-col rounded-[4px]" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
          <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-2 flex-wrap">
              <VFSearchBar
                value={searchQuery}
                onChange={(v) => setSearchQuery(v)}
                onSearch={(v) => setSearchQuery(v)}
                placeholder={tr('Filter report...', 'रिपोर्ट खोजें...')}
                className="w-60"
              />
              {reportTab === 'gate-passes' && (
                <div className="w-36">
                  <VFSelect
                    size="sm"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(String(e.target.value))}
                    options={[
                      { value: '', label: tr('All Statuses', 'सभी स्थिति') },
                      { value: 'issued', label: 'Issued' },
                      { value: 'exited', label: 'Exited' },
                      { value: 'returned', label: 'Returned' },
                      { value: 'cancelled', label: 'Cancelled' },
                    ]}
                  />
                </div>
              )}
            </div>
            <div className="text-xs text-slate-600 font-medium">
              {reportTab === 'siblings' && `${reportSummary.total_families ?? reportRows.length} ${tr('sibling groups', 'परिवार समूह')}`}
              {reportTab === 'transfers' && `${reportRows.length} ${tr('transfer events', 'स्थानांतरण प्रविष्टियाँ')}`}
              {reportTab === 'houses' && `${reportSummary.total_houses ?? reportRows.length} ${tr('houses', 'हाउस')}`}
              {reportTab === 'gate-passes' && `${reportSummary.total ?? reportRows.length} ${tr('gate passes', 'गेट पास')}`}
            </div>
          </div>

          {backendReportQuery.isLoading ? (
            <VFLoadingTable rows={5} />
          ) : reportRows.length === 0 ? (
            <VFEmptyState
              icon={<FileSpreadsheet className="h-8 w-8 text-slate-400" />}
              title={tr('No Matching Records', 'कोई रिकॉर्ड नहीं मिला')}
              description={tr('Adjust filters or record data to view this report.', 'फ़िल्टर बदलें या डेटा दर्ज करें।')}
            />
          ) : reportTab === 'siblings' ? (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{tr('Guardian', 'अभिभावक')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Phone', 'फ़ोन')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('Siblings', 'संख्या')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Students', 'छात्र')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {reportRows.map((grp: any, idx: number) => (
                  <VFTableRow key={`${grp.guardian_phone}-${idx}`}>
                    <VFTableCell className="font-semibold text-slate-900">{grp.guardian_name || '—'}</VFTableCell>
                    <VFTableCell className="font-mono text-xs">{grp.guardian_phone || '—'}</VFTableCell>
                    <VFTableCell align="center"><VFBadge variant="info">{grp.sibling_count}</VFBadge></VFTableCell>
                    <VFTableCell className="text-xs">
                      {(grp.students || []).map((st: any) => `${st.full_name} (${st.admission_number}, ${st.class_section_label})`).join(' · ')}
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          ) : reportTab === 'transfers' ? (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{tr('Date', 'तिथि')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Event', 'प्रकार')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Student', 'छात्र')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('From -> To', 'कहाँ से -> कहाँ')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Reason', 'कारण')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {reportRows.map((r: any, idx: number) => (
                  <VFTableRow key={`${r.admission_number}-${idx}`}>
                    <VFTableCell className="font-mono text-xs">{r.event_date}</VFTableCell>
                    <VFTableCell><VFBadge variant="outline">{r.event_type}</VFBadge></VFTableCell>
                    <VFTableCell className="font-semibold text-slate-900">{r.full_name} <span className="font-mono text-xs text-slate-500">({r.admission_number})</span></VFTableCell>
                    <VFTableCell className="text-xs">{r.from_class_label || '—'} → {r.to_class_label || '—'}</VFTableCell>
                    <VFTableCell className="text-xs text-slate-600">{r.reason || '—'}</VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          ) : reportTab === 'houses' ? (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{tr('House', 'हाउस')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('Total', 'कुल')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('Active', 'सक्रिय')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('M / F / O', 'छात्र / छात्रा')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Class Breakdown', 'कक्षा विवरण')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {reportRows.map((r: any) => (
                  <VFTableRow key={r.house_name}>
                    <VFTableCell className="font-semibold text-slate-900">{r.house_name} {r.code ? <span className="font-mono text-xs text-slate-500">({r.code})</span> : null}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs">{r.total_students}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-emerald-700">{r.active_students}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs">{r.male_count} / {r.female_count} / {r.other_count}</VFTableCell>
                    <VFTableCell className="text-xs text-slate-600">
                      {(r.class_breakdown || []).map((b: any) => `${b.class_section_label}: ${b.count}`).join(', ') || '—'}
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{tr('Pass No.', 'पास क्र.')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Date', 'तिथि')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Student', 'छात्र')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Pickup Person', 'लेने वाले व्यक्ति')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {reportRows.map((r: any) => (
                  <VFTableRow key={r.id}>
                    <VFTableCell className="font-mono text-xs">{r.pass_number}</VFTableCell>
                    <VFTableCell className="font-mono text-xs">{r.issue_date}</VFTableCell>
                    <VFTableCell className="font-semibold text-slate-900">{r.student_name} <span className="font-mono text-xs text-slate-500">({r.admission_number})</span></VFTableCell>
                    <VFTableCell className="text-xs">{r.pickup_person_name} {r.pickup_phone ? `(${r.pickup_phone})` : ''}</VFTableCell>
                    <VFTableCell align="center"><VFBadge variant="outline">{r.status}</VFBadge></VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}
    </div>
  );
}
