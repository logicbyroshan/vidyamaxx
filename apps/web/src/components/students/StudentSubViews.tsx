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
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Building2,
  Check,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Layers,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  buildTCPrintHtml,
  encodeTCReason,
  type TCCertificateRecord,
  TransferCertificatePreview,
} from '../certificates/TransferCertificatePreview';
import { printHtmlViaIframe } from '../profile/types';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { useTranslation } from '../../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { showToast } from '../../layouts/ToastContainer';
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
  onOpenSyllabus,
}: {
  students: BasicStudentRow[];
  onUpdated?: () => void;
  onOpenSyllabus?: (classId: string) => void;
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
                  {onOpenSyllabus && (
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-8"
                      leftIcon={<FileText className="h-3.5 w-3.5" />}
                      onClick={() => onOpenSyllabus(activeFilterClass.id)}
                    >
                      {hi ? 'पाठ्यक्रम' : 'Syllabus'}
                    </VFButton>
                  )}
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

interface ApiStudentItem {
  id: string;
  admission_number: string;
  full_name: string;
  date_of_birth?: string | null;
  class_section_label?: string;
  grade_class_name?: string;
  section_name?: string;
  roll_number?: string | number | null;
  house_name?: string;
  father_name?: string;
  guardian_name?: string;
  primary_guardian_name?: string;
  guardian_phone?: string;
  fee_status?: string;
  fee_dues_inr?: string | number;
  status: string;
  photo_url?: string;
  avatar_url?: string;
}

interface TargetEnrollmentInfo {
  enrollment_status: string;
  class_name: string;
  section_name: string;
}

interface ClearanceSummary {
  fee_dues_inr: number;
  fee_status: string;
  open_invoices_count: number;
  fee_dues_cleared: boolean;
  open_gate_passes_count: number;
  all_clear: boolean;
  active_tc: (TCCertificateRecord & { id?: string }) | null;
}

interface OverviewSummaryData {
  total: number;
  active: number;
  graduated: number;
  other: number;
  total_classes: number;
  total_sections: number;
  class_breakdown: Array<{
    id: string;
    name: string;
    stage: string;
    numeric_grade: number;
    total: number;
    active: number;
    sections: Array<{ id: string; name: string; total: number; active: number }>;
  }>;
  houses: Array<{ name: string; count: number }>;
}

async function fetchAllStudentsForScope(params: {
  gradeClassId?: string;
  sectionId?: string;
  status?: string;
  checkTargetSessionId?: string;
}): Promise<{ rows: ApiStudentItem[]; targetEnrolledMap: Record<string, TargetEnrollmentInfo> }> {
  const out: ApiStudentItem[] = [];
  const targetEnrolledMap: Record<string, TargetEnrollmentInfo> = {};
  let page = 1;
  let totalPages = 1;
  do {
    const q: Record<string, string | number> = { page, page_size: 100 };
    if (params.gradeClassId) q.grade_class = params.gradeClassId;
    if (params.sectionId) q.section = params.sectionId;
    if (params.status) q.status = params.status;
    if (params.checkTargetSessionId) q.check_target_session = params.checkTargetSessionId;
    const res = await apiClient.get(API_ENDPOINTS.STUDENTS.LIST, { params: q });
    const rows = extractApiList<ApiStudentItem>(res);
    out.push(...rows);
    const payload = res.data as {
      total_pages?: number;
      count?: number;
      target_session_enrolled_map?: Record<string, TargetEnrollmentInfo>;
    };
    if (payload?.target_session_enrolled_map) {
      Object.assign(targetEnrolledMap, payload.target_session_enrolled_map);
    }
    totalPages =
      typeof payload?.total_pages === 'number'
        ? payload.total_pages
        : Math.max(1, Math.ceil((payload?.count ?? out.length) / 100));
    page += 1;
  } while (page <= totalPages && page <= 30);
  return { rows: out, targetEnrolledMap };
}

// 2. Student Promotion (Explicit Two-Step: Configure → Preview & Confirm)
type PromotionOutcome = 'promote' | 'retain' | 'ineligible' | 'already-promoted';

export function StudentPromotionView({
  students: _students,
  onPromoted,
}: {
  students: BasicStudentRow[];
  onPromoted: () => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);

  const [step, setStep] = React.useState<'configure' | 'preview'>('configure');
  const [sourceSessionId, setSourceSessionId] = React.useState('');
  const [sourceClassId, setSourceClassId] = React.useState('');
  const [sourceSectionId, setSourceSectionId] = React.useState('');
  const [selectedExamCode, setSelectedExamCode] = React.useState('');
  const [minPct, setMinPct] = React.useState('33');
  const [holdBelowThreshold, setHoldBelowThreshold] = React.useState(true);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [manualOverride, setManualOverride] = React.useState(false);
  const [previewSearch, setPreviewSearch] = React.useState('');
  const [targetSessionId, setTargetSessionId] = React.useState('');
  const [targetClassId, setTargetClassId] = React.useState('');
  const [targetSectionId, setTargetSectionId] = React.useState('');
  const [remarks, setRemarks] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [lastRunSummary, setLastRunSummary] = React.useState<{
    promoted: number;
    skipped: number;
    failed: Array<{ name: string; admNo: string; error: string }>;
  } | null>(null);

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
  const scopeStudentsQuery = useQuery({
    queryKey: ['students-promotion-scope', sourceClassId, sourceSectionId, targetSessionId],
    enabled: Boolean(sourceClassId),
    queryFn: () =>
      fetchAllStudentsForScope({
        gradeClassId: sourceClassId,
        sectionId: sourceSectionId || undefined,
        checkTargetSessionId: targetSessionId || undefined,
      }),
  });

  const sessions = sessionsQuery.data ?? [];
  const classes = React.useMemo(
    () =>
      [...(classesQuery.data ?? [])].sort(
        (a, b) => (a.numeric_grade ?? a.numeric_order ?? 999) - (b.numeric_grade ?? b.numeric_order ?? 999)
      ),
    [classesQuery.data]
  );
  const examCycles = examCyclesQuery.data ?? [];

  // Default source session to current session once loaded
  React.useEffect(() => {
    if (!sourceSessionId && sessions.length > 0) {
      const current = sessions.find((s) => s.is_current) || sessions[0];
      setSourceSessionId(current.id);
    }
  }, [sessions, sourceSessionId]);

  const sourceSession = sessions.find((s) => s.id === sourceSessionId);
  const targetSession = sessions.find((s) => s.id === targetSessionId);
  const sourceClass = classes.find((c) => c.id === sourceClassId);
  const sourceSections = sourceClass?.sections ?? [];
  const targetClass = classes.find((c) => c.id === targetClassId);
  const targetSections = targetClass?.sections ?? [];
  const classStudents = scopeStudentsQuery.data?.rows ?? [];
  const targetEnrolledMap = scopeStudentsQuery.data?.targetEnrolledMap ?? {};

  // Auto-suggest next numeric grade as target class when source class changes
  React.useEffect(() => {
    if (!sourceClass) return;
    const srcGrade = sourceClass.numeric_grade ?? sourceClass.numeric_order;
    if (typeof srcGrade === 'number') {
      const next = classes.find(
        (c) => (c.numeric_grade ?? c.numeric_order ?? -1) === srcGrade + 1
      );
      if (next && !targetClassId) {
        setTargetClassId(next.id);
      }
    }
  }, [sourceClass, classes, targetClassId]);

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
    (s: ApiStudentItem): number | null => {
      if (marksPctByAdm.has(s.admission_number)) return marksPctByAdm.get(s.admission_number) ?? null;
      return null;
    },
    [marksPctByAdm]
  );

  const evalMarksStatus = React.useCallback(
    (s: ApiStudentItem): 'pass' | 'below' | 'missing' => {
      const pct = getStudentPct(s);
      if (pct === null) return 'missing';
      return pct >= thresholdNum ? 'pass' : 'below';
    },
    [getStudentPct, thresholdNum]
  );

  const isStatusIneligible = (s: ApiStudentItem) => {
    const st = String(s.status || '').toLowerCase();
    return st === 'withdrawn' || st === 'graduated' || st === 'suspended';
  };

  const getBaseOutcome = React.useCallback(
    (s: ApiStudentItem): PromotionOutcome => {
      if (targetSessionId && targetEnrolledMap[s.id]) return 'already-promoted';
      if (isStatusIneligible(s)) return 'ineligible';
      if (holdBelowThreshold && evalMarksStatus(s) === 'below') return 'retain';
      return 'promote';
    },
    [targetSessionId, targetEnrolledMap, holdBelowThreshold, evalMarksStatus]
  );

  const defaultPromoteIds = React.useMemo(
    () => classStudents.filter((s) => getBaseOutcome(s) === 'promote').map((s) => s.id),
    [classStudents, getBaseOutcome]
  );

  React.useEffect(() => {
    if (!sourceClassId) {
      setSelectedIds([]);
      setManualOverride(false);
      return;
    }
    setSelectedIds(defaultPromoteIds);
    setManualOverride(false);
  }, [sourceClassId, sourceSectionId, targetSessionId, thresholdNum, holdBelowThreshold, selectedExamCode, scopeStudentsQuery.data]);

  const getEffectiveOutcome = (s: ApiStudentItem): PromotionOutcome => {
    if (targetSessionId && targetEnrolledMap[s.id]) return 'already-promoted';
    if (isStatusIneligible(s)) return 'ineligible';
    return selectedIds.includes(s.id) ? 'promote' : 'retain';
  };

  const counts = React.useMemo(() => {
    let promote = 0;
    let retain = 0;
    let ineligible = 0;
    let alreadyPromoted = 0;
    let missingMarks = 0;
    let belowOverride = 0;
    for (const s of classStudents) {
      const outcome = getEffectiveOutcome(s);
      if (outcome === 'promote') promote += 1;
      else if (outcome === 'retain') retain += 1;
      else if (outcome === 'ineligible') ineligible += 1;
      else alreadyPromoted += 1;
      if (evalMarksStatus(s) === 'missing' && outcome !== 'ineligible' && outcome !== 'already-promoted') {
        missingMarks += 1;
      }
      if (outcome === 'promote' && evalMarksStatus(s) === 'below') belowOverride += 1;
    }
    return { promote, retain, ineligible, alreadyPromoted, missingMarks, belowOverride };
  }, [classStudents, selectedIds, targetSessionId, targetEnrolledMap, evalMarksStatus]);

  const validationWarnings = React.useMemo(() => {
    const warnings: string[] = [];
    if (sourceSessionId && targetSessionId && sourceSessionId === targetSessionId) {
      warnings.push(
        tr(
          'Source and target academic sessions are the same. Students already enrolled in this session will be marked Already Promoted.',
          'स्रोत और लक्ष्य शैक्षणिक सत्र समान हैं। पहले से नामांकित छात्र स्वतः छोड़े जाएँगे।'
        )
      );
    }
    if (sourceClassId && targetClassId && sourceClassId === targetClassId && sourceSessionId === targetSessionId) {
      warnings.push(
        tr(
          'Source and target class are identical within the same session.',
          'एक ही सत्र में स्रोत और लक्ष्य कक्षा समान हैं।'
        )
      );
    }
    if (counts.alreadyPromoted > 0) {
      warnings.push(
        tr(
          `${counts.alreadyPromoted} student(s) are already enrolled in ${targetSession?.name || 'target session'} and will be skipped idempotently.`,
          `${counts.alreadyPromoted} छात्र ${targetSession?.name || 'लक्ष्य सत्र'} में पहले से नामांकित हैं और दोहराए नहीं जाएँगे।`
        )
      );
    }
    if (counts.belowOverride > 0) {
      warnings.push(
        tr(
          `${counts.belowOverride} student(s) below ${thresholdNum}% are manually selected for promotion.`,
          `${thresholdNum}% से कम अंक वाले ${counts.belowOverride} छात्र मैनुअल रूप से पदोन्नति हेतु चुने गए हैं।`
        )
      );
    }
    if (counts.missingMarks > 0) {
      warnings.push(
        tr(
          `${counts.missingMarks} eligible student(s) have no recorded marks in the selected exam cycle.`,
          `${counts.missingMarks} योग्य छात्रों के चयनित परीक्षा में अंक दर्ज नहीं हैं।`
        )
      );
    }
    return warnings;
  }, [sourceSessionId, targetSessionId, sourceClassId, targetClassId, counts, targetSession?.name, thresholdNum, tr]);

  const filteredPreviewStudents = React.useMemo(() => {
    const q = previewSearch.trim().toLowerCase();
    if (!q) return classStudents;
    return classStudents.filter(
      (s) =>
        s.full_name.toLowerCase().includes(q) ||
        s.admission_number.toLowerCase().includes(q)
    );
  }, [classStudents, previewSearch]);

  const toggleId = (s: ApiStudentItem) => {
    if (isStatusIneligible(s) || (targetSessionId && targetEnrolledMap[s.id])) return;
    setManualOverride(true);
    setSelectedIds((prev) => (prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id]));
  };

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty: manualOverride && selectedIds.length > 0,
    enabled: !busy,
    description: tr(
      `You have custom overrides for ${selectedIds.length} student(s). Leaving now will reset your selection.`,
      `आपने ${selectedIds.length} छात्रों के चयन में बदलाव किया है। बाहर जाने पर यह रीसेट हो जाएगा।`
    ),
    onDiscard: () => {
      setSelectedIds([]);
      setManualOverride(false);
    },
  });

  const srcLabel = sourceSectionId
    ? `${sourceClass?.name || ''} · ${sourceSections.find((sec) => sec.id === sourceSectionId)?.name || ''}`
    : sourceClass?.name || '—';
  const tgtLabel = targetSectionId
    ? `${targetClass?.name || ''} · ${targetSections.find((sec) => sec.id === targetSectionId)?.name || ''}`
    : targetClass?.name || '—';

  const canProceedToPreview = Boolean(sourceClassId && targetSessionId && targetClassId);

  const handleOpenPreview = () => {
    if (!canProceedToPreview) {
      showToast({
        type: 'warning',
        title: tr('Incomplete Selection', 'चयन अधूरा'),
        description: tr(
          'Select source class, target session, and target class before previewing.',
          'पूर्वावलोकन से पहले स्रोत कक्षा, लक्ष्य सत्र और लक्ष्य कक्षा चुनें।'
        ),
      });
      return;
    }
    setLastRunSummary(null);
    setStep('preview');
  };

  const handlePromote = async () => {
    const promotableIds = selectedIds.filter((id) => {
      const stu = classStudents.find((s) => s.id === id);
      return stu && !isStatusIneligible(stu) && !(targetSessionId && targetEnrolledMap[stu.id]);
    });
    if (promotableIds.length === 0) {
      showToast({
        type: 'warning',
        title: tr('No Eligible Students Selected', 'कोई योग्य छात्र चयनित नहीं'),
        description: tr('Select at least one eligible student to promote.', 'कम से कम एक योग्य छात्र चुनें।'),
      });
      return;
    }

    const ok = await confirmAction({
      title: tr('Confirm Promotion Execution?', 'पदोन्नति की पुष्टि करें?'),
      description: tr(
        `Promote ${promotableIds.length} student(s) from ${srcLabel} (${sourceSession?.name || '—'}) to ${tgtLabel} (${targetSession?.name || '—'}). ${counts.retain} retained, ${counts.alreadyPromoted} already promoted.`,
        `${promotableIds.length} छात्र ${srcLabel} से ${tgtLabel} (${targetSession?.name || '—'}) में पदोन्नत होंगे। ${counts.retain} रोके जाएँगे।`
      ),
      confirmLabel: tr('Confirm & Execute', 'पुष्टि करें व चलाएँ'),
      cancelLabel: tr('Cancel', 'रद्द करें'),
      variant: counts.belowOverride > 0 ? 'warning' : 'success',
      details: [
        { label: tr('From', 'स्रोत'), value: `${srcLabel} (${sourceSession?.name || '—'})` },
        { label: tr('To', 'लक्ष्य'), value: `${tgtLabel} (${targetSession?.name || '—'})` },
        { label: tr('Promoting', 'पदोन्नत'), value: String(promotableIds.length), mono: true },
        { label: tr('Retained', 'रोके गए'), value: String(counts.retain), mono: true },
        { label: tr('Already Promoted', 'पहले से पदोन्नत'), value: String(counts.alreadyPromoted), mono: true },
      ],
    });
    if (!ok) return;

    setBusy(true);
    let promoted = 0;
    let skipped = 0;
    const failed: Array<{ name: string; admNo: string; error: string }> = [];

    for (const id of promotableIds) {
      const stu = classStudents.find((s) => s.id === id);
      try {
        const res = await apiClient.post(API_ENDPOINTS.STUDENTS.PROMOTE(id), {
          target_session_id: targetSessionId,
          target_grade_class_id: targetClassId,
          target_section_id: targetSectionId || null,
          remarks: remarks.trim() || `Promoted (min ${thresholdNum}%)`,
          idempotent: true,
        });
        if (res.data?.already_promoted) skipped += 1;
        else promoted += 1;
      } catch (err) {
        const e = err as { response?: { data?: { message?: string; code?: string } }; message?: string };
        const code = e?.response?.data?.code;
        if (code === 'ALREADY_ENROLLED_IN_SESSION') {
          skipped += 1;
        } else {
          failed.push({
            name: stu?.full_name || id,
            admNo: stu?.admission_number || '—',
            error: e?.response?.data?.message || e?.message || 'Promotion failed',
          });
        }
      }
    }

    setBusy(false);
    setManualOverride(false);
    setLastRunSummary({ promoted, skipped, failed });
    await scopeStudentsQuery.refetch();
    onPromoted();

    if (failed.length === 0) {
      showToast({
        type: 'success',
        title: tr('Promotion Completed', 'पदोन्नति पूर्ण'),
        description: tr(
          `${promoted} promoted, ${skipped} skipped (already enrolled).`,
          `${promoted} पदोन्नत, ${skipped} पहले से नामांकित।`
        ),
      });
      showCompletionModal({
        title: tr('Promotion Completed', 'पदोन्नति पूर्ण'),
        description: tr(
          `${promoted} student(s) promoted to ${tgtLabel} (${targetSession?.name || '—'}).`,
          `${promoted} छात्र सफलतापूर्वक पदोन्नत हो गए।`
        ),
        details: [
          { label: tr('Promoted', 'पदोन्नत'), value: String(promoted), mono: true },
          { label: tr('Skipped (Idempotent)', 'पहले से नामांकित'), value: String(skipped), mono: true },
          { label: tr('Retained', 'रोके गए'), value: String(counts.retain), mono: true },
        ],
      });
    } else {
      showToast({
        type: 'error',
        title: tr('Promotion Partially Failed', 'आंशिक त्रुटि'),
        description: `${promoted} promoted, ${skipped} skipped, ${failed.length} failed.`,
      });
      showErrorModal({
        title: tr('Promotion Partially Failed', 'आंशिक त्रुटि'),
        description: `${promoted} succeeded, ${skipped} skipped, ${failed.length} failed. Review the per-student errors in the summary banner.`,
      });
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Two-Step Progress Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border border-border rounded-[4px] bg-slate-50/80 shrink-0 flex-wrap">
        <div className="flex items-center gap-2 text-xs font-medium">
          <VFBadge variant={step === 'configure' ? 'info' : 'success'}>
            {tr('1. Configure Source & Target', '1. स्रोत एवं लक्ष्य सेट करें')}
          </VFBadge>
          <span className="text-slate-400">→</span>
          <VFBadge variant={step === 'preview' ? 'info' : 'outline'}>
            {tr('2. Preview Outcomes & Confirm', '2. पूर्वावलोकन एवं पुष्टि')}
          </VFBadge>
        </div>
        <div className="text-xs text-slate-600 font-medium">
          {sourceClassId ? `${srcLabel} → ${tgtLabel}` : tr('Select classes to begin', 'शुरू करने के लिए कक्षा चुनें')}
        </div>
      </div>

      {step === 'configure' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start max-w-5xl overflow-y-auto pb-4">
          <VFCard
            title={tr('1. Source Session, Class & Rules', '1. स्रोत सत्र, कक्षा एवं नियम')}
            bodyClassName="p-3.5 space-y-3"
          >
            <VFSelect
              size="sm"
              label={tr('Source Academic Session', 'स्रोत शैक्षणिक सत्र')}
              value={sourceSessionId}
              onChange={(e) => setSourceSessionId(String(e.target.value))}
              options={[
                { value: '', label: tr('Current / Active', 'वर्तमान / सक्रिय') },
                ...sessions.map((ses) => ({
                  value: ses.id,
                  label: `${ses.name || ses.label || ses.id}${ses.is_current ? ' (Current)' : ''}`,
                })),
              ]}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <VFSelect
                size="sm"
                label={tr('Source Class', 'स्रोत कक्षा')}
                value={sourceClassId}
                onChange={(e) => {
                  const nextId = String(e.target.value);
                  unsavedGuard.confirmAction(() => {
                    setSourceClassId(nextId);
                    setSourceSectionId('');
                    setTargetClassId('');
                    setTargetSectionId('');
                  });
                }}
                options={[
                  { value: '', label: tr('Select class...', 'कक्षा चुनें...') },
                  ...classes.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
              <VFSelect
                size="sm"
                label={tr('Section (Optional)', 'सेक्शन (वैकल्पिक)')}
                disabled={!sourceClassId || sourceSections.length === 0}
                value={sourceSectionId}
                onChange={(e) => setSourceSectionId(String(e.target.value))}
                options={[
                  { value: '', label: tr('All Sections', 'सभी सेक्शन') },
                  ...sourceSections.map((sec) => ({ value: sec.id, label: sec.name })),
                ]}
              />
            </div>

            <div className="rounded-[4px] border border-border bg-slate-50 p-3 space-y-2.5">
              <div className="text-[11px] font-black uppercase tracking-wide text-slate-700">
                {tr('Marks Eligibility Rule', 'अंक योग्यता नियम')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <VFSelect
                  size="sm"
                  label={tr('Exam Cycle', 'परीक्षा चक्र')}
                  value={selectedExamCode}
                  onChange={(e) => setSelectedExamCode(String(e.target.value))}
                  options={[
                    { value: '', label: tr('All Recorded Marks', 'सभी रिकॉर्ड अंक') },
                    ...examCycles.map((ec) => ({ value: ec.id, label: ec.name || ec.code || ec.id })),
                  ]}
                />
                <VFInput
                  label={tr('Minimum Marks %', 'न्यूनतम प्रतिशत (%)')}
                  type="number"
                  min={0}
                  max={100}
                  value={minPct}
                  onChange={(e) => setMinPct(e.target.value)}
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer pt-0.5">
                <input
                  type="checkbox"
                  checked={holdBelowThreshold}
                  onChange={(e) => setHoldBelowThreshold(e.target.checked)}
                  className="h-3.5 w-3.5 accent-orange-600"
                />
                <span>
                  {tr(
                    `Automatically retain students below ${thresholdNum}%`,
                    `${thresholdNum}% से कम अंक वाले छात्रों को स्वतः रोकें`
                  )}
                </span>
              </label>
            </div>
          </VFCard>

          <VFCard
            title={tr('2. Target Session & Class', '2. लक्ष्य सत्र एवं कक्षा')}
            bodyClassName="p-3.5 space-y-3"
          >
            <VFSelect
              size="sm"
              label={tr('Target Academic Session', 'लक्ष्य शैक्षणिक सत्र')}
              value={targetSessionId}
              onChange={(e) => setTargetSessionId(String(e.target.value))}
              options={[
                { value: '', label: tr('Select target session...', 'लक्ष्य सत्र चुनें...') },
                ...sessions.map((ses) => ({
                  value: ses.id,
                  label: `${ses.name || ses.label || ses.id}${ses.is_current ? ' (Current)' : ''}`,
                })),
              ]}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <VFSelect
                size="sm"
                label={tr('Target Class', 'लक्ष्य कक्षा')}
                value={targetClassId}
                onChange={(e) => {
                  setTargetClassId(String(e.target.value));
                  setTargetSectionId('');
                }}
                options={[
                  { value: '', label: tr('Select class...', 'कक्षा चुनें...') },
                  ...classes.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
              <VFSelect
                size="sm"
                label={tr('Target Section (Optional)', 'लक्ष्य सेक्शन (वैकल्पिक)')}
                disabled={targetSections.length === 0}
                value={targetSectionId}
                onChange={(e) => setTargetSectionId(String(e.target.value))}
                options={[
                  { value: '', label: tr('Auto / None', 'स्वतः / कोई नहीं') },
                  ...targetSections.map((sec) => ({ value: sec.id, label: sec.name })),
                ]}
              />
            </div>
            <VFInput
              label={tr('Promotion Remarks (Optional)', 'टिप्पणी (वैकल्पिक)')}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder={tr('e.g. Annual exam promotion 2026', 'जैसे: वार्षिक परीक्षा पदोन्नति')}
            />

            {sourceClassId && (
              <div className="rounded-[4px] border border-border bg-slate-50 px-3 py-2.5 grid grid-cols-4 gap-2 text-center">
                <div>
                  <div className="text-base font-black font-mono text-slate-900">{classStudents.length}</div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">{tr('Total', 'कुल')}</div>
                </div>
                <div>
                  <div className="text-base font-black font-mono text-emerald-700">{counts.promote}</div>
                  <div className="text-[10px] font-bold uppercase text-emerald-700">{tr('Promote', 'पदोन्नत')}</div>
                </div>
                <div>
                  <div className="text-base font-black font-mono text-amber-700">{counts.retain}</div>
                  <div className="text-[10px] font-bold uppercase text-amber-700">{tr('Retain', 'रोकें')}</div>
                </div>
                <div>
                  <div className="text-base font-black font-mono text-indigo-700">{counts.alreadyPromoted}</div>
                  <div className="text-[10px] font-bold uppercase text-indigo-700">{tr('Done', 'पूर्ण')}</div>
                </div>
              </div>
            )}

            <div className="pt-1">
              <VFButton
                className="w-full rounded-[4px]"
                disabled={!canProceedToPreview || scopeStudentsQuery.isLoading}
                isLoading={scopeStudentsQuery.isLoading}
                leftIcon={<Eye className="h-3.5 w-3.5" />}
                onClick={handleOpenPreview}
              >
                {tr('Preview Promotion Outcomes →', 'पदोन्नति परिणाम देखें →')}
              </VFButton>
            </div>
          </VFCard>
        </div>
      ) : (
        /* Step 2: Full Preview & Confirm Workspace */
        <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
          {/* Source → Target Summary + Counts */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2 shrink-0">
            <div className="col-span-2 lg:col-span-1 rounded-[4px] border border-border bg-white px-3 py-2 flex flex-col justify-center">
              <span className="text-[10px] font-bold uppercase text-slate-500">{tr('Route', 'मार्ग')}</span>
              <span className="text-xs font-black text-slate-900 truncate">{srcLabel} → {tgtLabel}</span>
              <span className="text-[10px] font-mono text-slate-600 truncate">
                {sourceSession?.name || '—'} → {targetSession?.name || '—'}
              </span>
            </div>
            <VFStatCard title={tr('Promote', 'पदोन्नत')} value={String(counts.promote)} accentColor="emerald" icon={<ArrowUpRight className="h-[18px] w-[18px]" />} />
            <VFStatCard title={tr('Retain', 'रोके गए')} value={String(counts.retain)} accentColor="amber" icon={<RotateCcw className="h-[18px] w-[18px]" />} />
            <VFStatCard title={tr('Already Promoted', 'पहले से पदोन्नत')} value={String(counts.alreadyPromoted)} accentColor="indigo" icon={<GraduationCap className="h-[18px] w-[18px]" />} />
            <VFStatCard title={tr('Ineligible', 'अयोग्य')} value={String(counts.ineligible)} accentColor="rose" icon={<UserX className="h-[18px] w-[18px]" />} />
          </div>

          {/* Validation Warnings */}
          {validationWarnings.length > 0 && (
            <div className="rounded-[4px] border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900 space-y-0.5 shrink-0">
              {validationWarnings.map((w, idx) => (
                <div key={idx} className="flex items-start gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Post-Run Per-Student Errors (if any) */}
          {lastRunSummary && lastRunSummary.failed.length > 0 && (
            <div className="rounded-[4px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 space-y-1 shrink-0 max-h-24 overflow-y-auto">
              <div className="font-bold">
                {tr(
                  `${lastRunSummary.failed.length} student(s) could not be promoted:`,
                  `${lastRunSummary.failed.length} छात्र पदोन्नत नहीं हो सके:`
                )}
              </div>
              {lastRunSummary.failed.map((f, i) => (
                <div key={i} className="font-mono text-[11px]">
                  • {f.name} ({f.admNo}): {f.error}
                </div>
              ))}
            </div>
          )}

          {/* Preview Outcomes Table */}
          <VFCard className="flex-1 min-h-0 flex flex-col rounded-[4px]" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
            <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                <VFSearchBar
                  value={previewSearch}
                  onChange={setPreviewSearch}
                  onSearch={setPreviewSearch}
                  placeholder={tr('Filter student or adm no...', 'नाम या प्रवेश क्र. खोजें...')}
                  className="w-56"
                />
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs rounded-[4px]"
                  onClick={() => {
                    setManualOverride(false);
                    setSelectedIds(defaultPromoteIds);
                  }}
                >
                  {tr('Reset to Rule', 'नियम लागू करें')}
                </VFButton>
              </div>
              <div className="flex items-center gap-2">
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px]"
                  leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                  onClick={() => setStep('configure')}
                >
                  {tr('Back to Rules', 'वापस नियम')}
                </VFButton>
                <VFButton
                  size="sm"
                  className="h-8 rounded-[4px]"
                  disabled={counts.promote === 0 || busy}
                  isLoading={busy}
                  leftIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
                  onClick={() => void handlePromote()}
                >
                  {tr(`Confirm & Promote (${counts.promote})`, `पुष्टि करें व पदोन्नत करें (${counts.promote})`)}
                </VFButton>
              </div>
            </div>

            {filteredPreviewStudents.length === 0 ? (
              <VFEmptyState
                icon={<GraduationCap className="h-8 w-8 text-slate-400" />}
                title={tr('No Students in Scope', 'इस कक्षा में कोई छात्र नहीं')}
                description={tr('Adjust your source class/section or search filter.', 'स्रोत कक्षा/सेक्शन या खोज फ़िल्टर बदलें।')}
              />
            ) : (
              <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell width="42px" align="center" sticky>{tr('Sel', 'चयन')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky>{tr('Student Name', 'छात्र नाम')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky>{tr('Adm No.', 'प्रवेश क्र.')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky>{tr('Current Status', 'वर्तमान स्थिति')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="center">{tr('Marks %', 'अंक %')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="center">{tr('Outcome', 'परिणाम')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky>{tr('Notes', 'टिप्पणी')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {filteredPreviewStudents.map((s) => {
                    const pct = getStudentPct(s);
                    const marksSt = evalMarksStatus(s);
                    const outcome = getEffectiveOutcome(s);
                    const enrolledInfo = targetEnrolledMap[s.id];
                    const locked = outcome === 'ineligible' || outcome === 'already-promoted';
                    const checked = outcome === 'promote';
                    return (
                      <VFTableRow
                        key={s.id}
                        className={cn(
                          outcome === 'already-promoted' && 'bg-indigo-50/40',
                          outcome === 'ineligible' && 'bg-rose-50/50',
                          outcome === 'retain' && 'bg-amber-50/40'
                        )}
                      >
                        <VFTableCell align="center">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={locked}
                            onChange={() => toggleId(s)}
                            aria-label={`Promote ${s.full_name}`}
                            className="h-3.5 w-3.5 rounded-[3px] border-slate-500 accent-orange-600 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          />
                        </VFTableCell>
                        <VFTableCell className="text-xs font-bold text-slate-900">{s.full_name}</VFTableCell>
                        <VFTableCell className="font-mono text-xs text-slate-700">{s.admission_number}</VFTableCell>
                        <VFTableCell>
                          <VFBadge variant={String(s.status).toLowerCase() === 'active' ? 'success' : 'outline'}>
                            {s.status}
                          </VFBadge>
                        </VFTableCell>
                        <VFTableCell align="center" className="font-mono text-xs font-black">
                          {pct !== null ? (
                            <span className={pct >= thresholdNum ? 'text-emerald-700' : 'text-rose-700'}>{pct}%</span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </VFTableCell>
                        <VFTableCell align="center">
                          {outcome === 'promote' ? (
                            <VFBadge variant="success">{tr('Promote', 'पदोन्नत')}</VFBadge>
                          ) : outcome === 'retain' ? (
                            <VFBadge variant="warning">{tr('Retain', 'रोकें')}</VFBadge>
                          ) : outcome === 'already-promoted' ? (
                            <VFBadge variant="info">{tr('Already Promoted', 'पहले से पदोन्नत')}</VFBadge>
                          ) : (
                            <VFBadge variant="danger">{tr('Ineligible', 'अयोग्य')}</VFBadge>
                          )}
                        </VFTableCell>
                        <VFTableCell className="text-[11px] text-slate-600">
                          {outcome === 'already-promoted' && enrolledInfo
                            ? `${enrolledInfo.class_name}${enrolledInfo.section_name ? `-${enrolledInfo.section_name}` : ''} (${enrolledInfo.enrollment_status})`
                            : outcome === 'ineligible'
                            ? tr(`Blocked (status: ${s.status})`, `अवरुद्ध (${s.status})`)
                            : outcome === 'promote' && marksSt === 'below'
                            ? tr(`Manual override (<${thresholdNum}%)`, `मैनुअल ओवरराइड`)
                            : marksSt === 'missing'
                            ? tr('No recorded marks', 'अंक दर्ज नहीं')
                            : '—'}
                        </VFTableCell>
                      </VFTableRow>
                    );
                  })}
                </VFTableBody>
              </VFTable>
            )}
          </VFCard>
        </div>
      )}

      <UnsavedChangesDialog guard={unsavedGuard} />
    </div>
  );
}

// 3. Transfer & Withdrawal (Clearance Checks + Persistent TC + Preview + Register)
export function StudentTransferView({
  students: _students,
  onUpdated,
}: {
  students: BasicStudentRow[];
  onUpdated: () => void;
}) {
  const { lang } = useTranslation();
  const { schoolProfile } = useGlobalStore();
  const schoolName = schoolProfile?.name || 'AdarshFlow School';
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);
  const today = new Date().toISOString().slice(0, 10);

  const [mode, setMode] = React.useState<'individual' | 'batch' | 'register'>('individual');

  // Individual TC state
  const [search, setSearch] = React.useState('');
  const [selectedStudent, setSelectedStudent] = React.useState<ApiStudentItem | null>(null);
  const [leavingDate, setLeavingDate] = React.useState(today);
  const [reason, setReason] = React.useState('Parent Relocation / Transfer');
  const [conduct, setConduct] = React.useState('Good');
  const [duesStatus, setDuesStatus] = React.useState<'Yes' | 'No'>('Yes');
  const [qualifiedProm, setQualifiedProm] = React.useState<'Yes' | 'No'>('Yes');
  const [tcRemarks, setTcRemarks] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [previewCert, setPreviewCert] = React.useState<TCCertificateRecord | null>(null);
  const [issuedCertForSelected, setIssuedCertForSelected] = React.useState<TCCertificateRecord | null>(null);

  // Batch Final-Class TC state
  const [batchClassId, setBatchClassId] = React.useState('');
  const [batchSectionId, setBatchSectionId] = React.useState('');
  const [batchDate, setBatchDate] = React.useState(today);
  const [batchReason, setBatchReason] = React.useState('Passed Final Class / Higher Studies');
  const [batchConduct, setBatchConduct] = React.useState('Good');
  const [batchDues, setBatchDues] = React.useState<'Yes' | 'No'>('Yes');
  const [batchQualified, setBatchQualified] = React.useState<'Yes' | 'No'>('Yes');
  const [batchRemarks, setBatchRemarks] = React.useState('');
  const [batchExcludedIds, setBatchExcludedIds] = React.useState<string[]>([]);
  const [batchPreviewOpen, setBatchPreviewOpen] = React.useState(false);
  const [batchBusy, setBatchBusy] = React.useState(false);

  // Register search
  const [regSearch, setRegSearch] = React.useState('');

  const summaryQuery = useQuery({
    queryKey: ['students-overview-summary'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/students/overview-summary/');
      return (res.data?.data ?? res.data) as OverviewSummaryData;
    },
  });

  const classesQuery = useQuery({
    queryKey: ['students-transfer-classes'],
    queryFn: async () => extractApiList<AcademicClassRow>(await apiClient.get(API_ENDPOINTS.ACADEMICS.CLASSES)),
  });

  const clearanceQuery = useQuery({
    queryKey: ['student-tc-clearance', selectedStudent?.id],
    enabled: Boolean(selectedStudent?.id),
    queryFn: async () => {
      const res = await apiClient.get(API_ENDPOINTS.STUDENTS.WITHDRAW(selectedStudent!.id));
      return (res.data?.clearance ?? res.data?.data) as ClearanceSummary;
    },
  });

  // Sync clearance defaults whenever live clearance finishes loading
  React.useEffect(() => {
    if (clearanceQuery.data) {
      setDuesStatus(clearanceQuery.data.fee_dues_cleared ? 'Yes' : 'No');
      setIssuedCertForSelected(clearanceQuery.data.active_tc || null);
    }
  }, [clearanceQuery.data]);

  const registerQuery = useQuery({
    queryKey: ['student-tc-register', regSearch],
    enabled: mode === 'register',
    queryFn: async () => {
      const params = new URLSearchParams({ event_type: 'WITHDRAWN' });
      if (regSearch.trim()) params.set('search', regSearch.trim());
      const res = await apiClient.get(`/api/v1/students/reports/transfers/?${params.toString()}`);
      return extractApiList<{
        event_id: string;
        event_date: string;
        admission_number: string;
        full_name: string;
        from_class_label: string;
        current_status: string;
        reason: string;
        tc_certificate: TCCertificateRecord | null;
      }>(res.data);
    },
  });

  const classes = React.useMemo(
    () =>
      [...(classesQuery.data ?? [])].sort(
        (a, b) => (b.numeric_grade ?? b.numeric_order ?? -1) - (a.numeric_grade ?? a.numeric_order ?? -1)
      ),
    [classesQuery.data]
  );

  React.useEffect(() => {
    if (!batchClassId && classes.length > 0) {
      setBatchClassId(classes[0].id);
    }
  }, [classes, batchClassId]);

  const searchQuery = useQuery({
    queryKey: ['students-tc-search', search],
    enabled: mode === 'individual' && search.trim().length >= 2,
    queryFn: async () => {
      const res = await apiClient.get(API_ENDPOINTS.STUDENTS.LIST, {
        params: { search: search.trim(), page_size: 10 },
      });
      return extractApiList<ApiStudentItem>(res);
    },
  });

  const batchStudentsQuery = useQuery({
    queryKey: ['students-tc-batch', batchClassId, batchSectionId],
    enabled: mode === 'batch' && Boolean(batchClassId),
    queryFn: () =>
      fetchAllStudentsForScope({
        gradeClassId: batchClassId,
        sectionId: batchSectionId || undefined,
        status: 'active',
      }),
  });

  const batchClass = classes.find((c) => c.id === batchClassId);
  const batchSections = batchClass?.sections ?? [];
  const batchAllStudents = batchStudentsQuery.data?.rows ?? [];
  const batchSelectedStudents = batchAllStudents.filter((s) => !batchExcludedIds.includes(s.id));

  const overview = summaryQuery.data;
  const totalCount = overview?.total ?? 0;
  const activeCount = overview?.active ?? 0;
  const graduatedCount = overview?.graduated ?? 0;
  const withdrawnCount = overview?.other ?? 0;

  const formatStudentClass = (s: ApiStudentItem) =>
    s.class_section_label || [s.grade_class_name, s.section_name].filter(Boolean).join(' - ') || '—';

  const buildDraftCert = (s: ApiStudentItem): TCCertificateRecord => {
    if (issuedCertForSelected && issuedCertForSelected.recipient_code === s.admission_number) {
      return issuedCertForSelected;
    }
    return {
      serial_number: `DRAFT-${new Date().getFullYear()}`,
      certificate_type: 'TC',
      recipient_code: s.admission_number,
      recipient_name: s.full_name,
      class_or_dept: formatStudentClass(s),
      issue_date: leavingDate,
      reason: encodeTCReason({
        dob: s.date_of_birth || '—',
        date_of_leaving: leavingDate,
        reason_for_leaving: reason,
        conduct,
        fee_dues_cleared: duesStatus,
        qualified_for_promotion: qualifiedProm,
      }),
      verification_hash: 'PENDING-ISSUE',
      status: 'Draft',
    };
  };

  const handlePrintCert = (cert: TCCertificateRecord) => {
    printHtmlViaIframe(buildTCPrintHtml(cert, schoolName), `${cert.serial_number} - Transfer Certificate`);
  };

  const handleSingleLifecycle = async (action: 'withdraw' | 'readmit') => {
    if (!selectedStudent) return;
    const clearance = clearanceQuery.data;
    const warnPending = action === 'withdraw' && clearance && !clearance.all_clear;
    const ok = await confirmAction({
      title:
        action === 'withdraw'
          ? tr('Issue TC & Withdraw Student?', 'TC जारी करें व छात्र को निकासित करें?')
          : tr('Re-Admit Student?', 'छात्र का पुनः प्रवेश करें?'),
      description: warnPending
        ? tr(
            `Clearance alert: Dues ₹${clearance.fee_dues_inr.toLocaleString('en-IN')}, Open Gate Passes: ${clearance.open_gate_passes_count}. Proceed anyway and persist TC for ${selectedStudent.full_name}?`,
            `चेतावनी: बकाया ₹${clearance.fee_dues_inr.toLocaleString('en-IN')}, खुले गेट पास: ${clearance.open_gate_passes_count}। क्या फिर भी TC जारी करें?`
          )
        : `${selectedStudent.full_name} (${selectedStudent.admission_number})`,
      confirmLabel: action === 'withdraw' ? tr('Issue TC & Withdraw', 'TC व निकास') : tr('Re-Admit', 'पुनः प्रवेश'),
      cancelLabel: tr('Cancel', 'रद्द करें'),
      variant: action === 'withdraw' ? 'danger' : 'success',
    });
    if (!ok) return;

    setBusy(true);
    try {
      const url =
        action === 'withdraw'
          ? API_ENDPOINTS.STUDENTS.WITHDRAW(selectedStudent.id)
          : API_ENDPOINTS.STUDENTS.READMIT(selectedStudent.id);
      const res = await apiClient.post(
        url,
        action === 'withdraw'
          ? {
              reason: reason.trim() || 'Parent Relocation / Transfer',
              leaving_date: leavingDate,
              conduct,
              fee_dues_cleared: duesStatus,
              qualified_for_promotion: qualifiedProm,
              dob: selectedStudent.date_of_birth || '',
              remarks: tcRemarks.trim(),
              issue_tc: true,
            }
          : { reason: 'Re-admitted' }
      );
      const cert = (res.data?.certificate ?? null) as TCCertificateRecord | null;
      setSelectedStudent({
        ...selectedStudent,
        status: action === 'withdraw' ? 'withdrawn' : 'active',
      });
      if (cert) {
        setIssuedCertForSelected(cert);
        setPreviewCert(cert);
      }
      void clearanceQuery.refetch();
      void summaryQuery.refetch();
      void registerQuery.refetch();
      onUpdated();

      if (action === 'withdraw') {
        showToast({
          type: 'success',
          title: tr('TC Persisted & Student Withdrawn', 'TC सहेजा गया व छात्र निकासित'),
          description: cert ? `${cert.serial_number} · ${selectedStudent.full_name}` : selectedStudent.full_name,
        });
        showRejectionModal({
          title: tr('TC Issued & Student Withdrawn', 'TC जारी एवं निकास दर्ज'),
          description: cert
            ? `${selectedStudent.full_name} withdrawn. Official TC ${cert.serial_number} saved.`
            : `${selectedStudent.full_name} has been marked withdrawn.`,
          details: [
            { label: tr('Admission No.', 'प्रवेश क्र.'), value: selectedStudent.admission_number, mono: true },
            ...(cert ? [{ label: tr('TC Number', 'TC क्र.'), value: cert.serial_number, mono: true }] : []),
          ],
        });
      } else {
        showToast({
          type: 'success',
          title: tr('Student Re-Admitted', 'छात्र पुनः प्रवेशित'),
          description: `${selectedStudent.full_name} restored to Active.`,
        });
        showCompletionModal({
          title: tr('Student Re-Admitted', 'छात्र पुनः प्रवेशित'),
          description: `${selectedStudent.full_name} has been restored to Active status.`,
          details: [{ label: tr('Admission No.', 'प्रवेश क्र.'), value: selectedStudent.admission_number, mono: true }],
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update student status.';
      showToast({ type: 'error', title: tr('Action Failed', 'कार्रवाई विफल'), description: msg });
      showErrorModal({ title: tr('Action Failed', 'कार्रवाई विफल'), description: msg });
    } finally {
      setBusy(false);
    }
  };

  const handlePrintBatchSheet = (list: ApiStudentItem[]) => {
    if (list.length === 0) return;
    const html = list
      .map((s, idx) => {
        const cert: TCCertificateRecord = {
          serial_number: `BATCH-${batchClass?.name || 'TC'}-${idx + 1}`,
          certificate_type: 'TC',
          recipient_code: s.admission_number,
          recipient_name: s.full_name,
          class_or_dept: formatStudentClass(s),
          issue_date: batchDate,
          reason: encodeTCReason({
            dob: s.date_of_birth || '—',
            date_of_leaving: batchDate,
            reason_for_leaving: batchReason,
            conduct: batchConduct,
            fee_dues_cleared: batchDues,
            qualified_for_promotion: batchQualified,
          }),
          verification_hash: 'BATCH-SHEET',
          status: 'Issued',
        };
        const brk = idx < list.length - 1 ? '<div style="page-break-after:always"></div>' : '';
        return buildTCPrintHtml(cert, schoolName) + brk;
      })
      .join('');
    printHtmlViaIframe(html, `Batch TC - ${batchClass?.name || 'Final Class'}`);
  };

  const handleBatchGenerateTC = async () => {
    if (batchSelectedStudents.length === 0) return;
    const ok = await confirmAction({
      title: tr('Generate Batch TC & Withdraw All?', 'सभी छात्रों के लिए TC जारी करें?'),
      description: tr(
        `This will mark ${batchSelectedStudents.length} active student(s) in ${batchClass?.name || 'selected class'} as withdrawn, persist TC certificates, and open a printable sheet.`,
        `${batchClass?.name || 'चयनित कक्षा'} के ${batchSelectedStudents.length} सक्रिय छात्र निकासित दर्ज होंगे और TC प्रमाण पत्र सहेजे जाएँगे।`
      ),
      confirmLabel: tr(`Issue ${batchSelectedStudents.length} TCs`, `${batchSelectedStudents.length} TC जारी करें`),
      cancelLabel: tr('Cancel', 'रद्द करें'),
      variant: 'danger',
      details: [
        { label: tr('Class', 'कक्षा'), value: batchClass?.name || '—' },
        { label: tr('Students', 'छात्र'), value: String(batchSelectedStudents.length), mono: true },
        { label: tr('Date', 'तिथि'), value: batchDate, mono: true },
      ],
    });
    if (!ok) return;

    setBatchBusy(true);
    let succeeded = 0;
    let failed = 0;
    const issuedCerts: TCCertificateRecord[] = [];
    for (const s of batchSelectedStudents) {
      try {
        const res = await apiClient.post(API_ENDPOINTS.STUDENTS.WITHDRAW(s.id), {
          reason: batchReason,
          leaving_date: batchDate,
          conduct: batchConduct,
          fee_dues_cleared: batchDues,
          qualified_for_promotion: batchQualified,
          dob: s.date_of_birth || '',
          remarks: batchRemarks.trim() || `Batch TC (${batchClass?.name || ''})`,
          issue_tc: true,
        });
        succeeded += 1;
        if (res.data?.certificate) issuedCerts.push(res.data.certificate as TCCertificateRecord);
      } catch {
        failed += 1;
      }
    }
    setBatchBusy(false);
    setBatchExcludedIds([]);
    void batchStudentsQuery.refetch();
    void summaryQuery.refetch();
    void registerQuery.refetch();
    onUpdated();

    if (issuedCerts.length > 0) {
      const html = issuedCerts
        .map(
          (cert, idx) =>
            buildTCPrintHtml(cert, schoolName) +
            (idx < issuedCerts.length - 1 ? '<div style="page-break-after:always"></div>' : '')
        )
        .join('');
      printHtmlViaIframe(html, `Batch TC - ${batchClass?.name || 'Final Class'}`);
    }

    if (failed === 0) {
      showToast({
        type: 'success',
        title: tr('Batch TC Issued', 'बैच TC जारी'),
        description: `${succeeded} TC certificate(s) persisted.`,
      });
      showCompletionModal({
        title: tr('Batch TC Issued', 'बैच TC जारी'),
        description: tr(
          `${succeeded} Transfer Certificate(s) generated and persisted.`,
          `${succeeded} TC जारी हुए और सहेजे गए।`
        ),
      });
    } else {
      showErrorModal({
        title: tr('Batch TC Partially Failed', 'कुछ TC जारी नहीं हो सके'),
        description: `${succeeded} issued, ${failed} failed.`,
      });
    }
  };

  const selectedStatus = String(selectedStudent?.status || '').toLowerCase();
  const clearance = clearanceQuery.data;
  const isHighestGrade = Boolean(batchClass && classes[0]?.id === batchClass.id);

  return (
    <div className="space-y-3 overflow-y-auto pb-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <VFStatCard title={tr('Total Records', 'कुल रिकॉर्ड')} value={String(totalCount)} accentColor="blue" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={tr('Active', 'सक्रिय')} value={String(activeCount)} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} />
        <VFStatCard title={tr('Graduated', 'उत्तीर्ण')} value={String(graduatedCount)} accentColor="indigo" icon={<GraduationCap className="h-[18px] w-[18px]" />} />
        <VFStatCard title={tr('Withdrawn / Other', 'निकासित / अन्य')} value={String(withdrawnCount)} accentColor="rose" icon={<UserX className="h-[18px] w-[18px]" />} />
      </div>

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <VFTabs
          variant="pills"
          activeTabId={mode}
          onTabChange={(id) => setMode(id as 'individual' | 'batch' | 'register')}
          items={[
            { id: 'individual', label: tr('Individual TC', 'व्यक्तिगत TC') },
            { id: 'batch', label: tr('Batch Final-Class TC', 'अंतिम कक्षा बैच TC') },
            { id: 'register', label: tr('Issued TC Register', 'जारी TC रजिस्टर') },
          ]}
        />
      </div>

      {mode === 'individual' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start max-w-5xl">
          <VFCard title={tr('1. Find Student & Clearance Checks', '1. छात्र खोजें व क्लियरेंस जाँच')} bodyClassName="p-3.5 space-y-3">
            <div className="relative">
              <VFSearchBar
                value={search}
                onChange={(v) => setSearch(v)}
                onSearch={(v) => setSearch(v)}
                placeholder={tr('Type student name or admission no...', 'नाम या प्रवेश क्रमांक लिखें...')}
                className="w-full"
              />
              {search.trim().length >= 2 && (
                <div className="mt-2 border border-border rounded-[4px] bg-white max-h-60 overflow-y-auto divide-y divide-border">
                  {searchQuery.isLoading ? (
                    <div className="p-3 text-xs text-slate-500">{tr('Searching...', 'खोज रहे हैं...')}</div>
                  ) : (searchQuery.data ?? []).length === 0 ? (
                    <div className="p-3 text-xs text-slate-500">{tr('No matching student found.', 'कोई छात्र नहीं मिला।')}</div>
                  ) : (
                    (searchQuery.data ?? []).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSelectedStudent(s);
                          setIssuedCertForSelected(null);
                          setSearch('');
                        }}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-blue-50/70 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <VFPersonPhoto src={s.photo_url || s.avatar_url} name={s.full_name} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">{s.full_name}</div>
                            <div className="text-[11px] font-mono text-slate-600">
                              {s.admission_number} · {formatStudentClass(s)}
                            </div>
                          </div>
                        </div>
                        <VFBadge variant={String(s.status).toLowerCase() === 'active' ? 'success' : String(s.status).toLowerCase() === 'withdrawn' ? 'danger' : 'outline'}>
                          {s.status}
                        </VFBadge>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {selectedStudent ? (
              <div className="space-y-2.5">
                <div className="rounded-[4px] border border-blue-200 bg-blue-50/60 p-3 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <VFPersonPhoto src={selectedStudent.photo_url || selectedStudent.avatar_url} name={selectedStudent.full_name} size="md" />
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-black text-slate-950 truncate">{selectedStudent.full_name}</div>
                      <div className="text-xs font-mono text-slate-700">
                        {tr('Adm No:', 'प्रवेश क्र.:')} {selectedStudent.admission_number}
                      </div>
                      <div className="text-xs text-slate-700">
                        {tr('Class:', 'कक्षा:')} <strong>{formatStudentClass(selectedStudent)}</strong>
                        {' · '}
                        {selectedStudent.primary_guardian_name || selectedStudent.father_name || selectedStudent.guardian_name || '—'}
                      </div>
                      <div className="pt-0.5 flex items-center gap-1.5 flex-wrap">
                        <VFBadge variant={selectedStatus === 'active' ? 'success' : selectedStatus === 'withdrawn' ? 'danger' : 'outline'}>
                          {selectedStudent.status}
                        </VFBadge>
                        {issuedCertForSelected && (
                          <VFBadge variant="info">{issuedCertForSelected.serial_number}</VFBadge>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStudent(null);
                      setIssuedCertForSelected(null);
                    }}
                    className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                    aria-label="Clear selected student"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Live Server Clearance Checklist */}
                <div className="rounded-[4px] border border-border bg-slate-50 p-2.5 space-y-1.5 text-xs">
                  <div className="font-bold text-slate-800 uppercase text-[10px] tracking-wider">
                    {tr('Clearance Checks', 'क्लियरेंस जाँच')}
                  </div>
                  {clearanceQuery.isLoading ? (
                    <div className="text-slate-500">{tr('Checking fee dues & gate passes...', 'शुल्क एवं गेट पास जाँच हो रही है...')}</div>
                  ) : clearance ? (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span>{tr('Fee Dues Clearance', 'शुल्क क्लियरेंस')}</span>
                        <VFBadge variant={clearance.fee_dues_cleared ? 'success' : 'danger'}>
                          {clearance.fee_dues_cleared
                            ? tr('Cleared (₹0)', 'चुकता (₹0)')
                            : tr(`Pending ₹${clearance.fee_dues_inr.toLocaleString('en-IN')}`, `बकाया ₹${clearance.fee_dues_inr.toLocaleString('en-IN')}`)}
                        </VFBadge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>{tr('Open Gate Passes', 'खुले गेट पास')}</span>
                        <VFBadge variant={clearance.open_gate_passes_count === 0 ? 'success' : 'warning'}>
                          {clearance.open_gate_passes_count === 0
                            ? tr('None', 'कोई नहीं')
                            : tr(`${clearance.open_gate_passes_count} Open`, `${clearance.open_gate_passes_count} खुले`)}
                        </VFBadge>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="rounded-[4px] border border-dashed border-slate-300 bg-slate-50/70 p-4 text-xs text-slate-600 flex items-center gap-2.5">
                <Search className="h-4 w-4 text-slate-400 shrink-0" />
                <span>
                  {tr(
                    'Search by student name or admission number (at least 2 characters) to run clearance checks and issue a persisted Transfer Certificate.',
                    'क्लियरेंस जाँच और TC जारी करने के लिए छात्र का नाम या प्रवेश क्रमांक खोजें।'
                  )}
                </span>
              </div>
            )}
          </VFCard>

          <VFCard title={tr('2. Transfer Certificate Form', '2. TC विवरण फ़ॉर्म')} bodyClassName="p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <VFInput
                label={tr('Date of Leaving', 'विद्यालय छोड़ने की तिथि')}
                type="date"
                value={leavingDate}
                onChange={(e) => setLeavingDate(e.target.value)}
              />
              <VFSelect
                size="sm"
                label={tr('Fee Dues Cleared', 'शुल्क देय चुकता')}
                value={duesStatus}
                onChange={(e) => setDuesStatus(String(e.target.value) as 'Yes' | 'No')}
                options={[
                  { value: 'Yes', label: tr('Yes — Cleared / No Dues', 'हाँ — सभी देय चुकता') },
                  { value: 'No', label: tr('No — Pending Dues', 'नहीं — बकाया शेष') },
                ]}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <VFInput
                label={tr('Reason for Leaving', 'कारण')}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <VFSelect
                size="sm"
                label={tr('Conduct / Character', 'आचरण')}
                value={conduct}
                onChange={(e) => setConduct(String(e.target.value))}
                options={[
                  { value: 'Very Good', label: tr('Very Good', 'अति उत्तम') },
                  { value: 'Good', label: tr('Good', 'उत्तम') },
                  { value: 'Satisfactory', label: tr('Satisfactory', 'संतोषजनक') },
                ]}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <VFSelect
                size="sm"
                label={tr('Qualified for Promotion', 'उच्च कक्षा हेतु योग्य')}
                value={qualifiedProm}
                onChange={(e) => setQualifiedProm(String(e.target.value) as 'Yes' | 'No')}
                options={[
                  { value: 'Yes', label: tr('Yes', 'हाँ') },
                  { value: 'No', label: tr('No', 'नहीं') },
                ]}
              />
              <VFInput
                label={tr('Remarks (Optional)', 'टिप्पणी (वैकल्पिक)')}
                value={tcRemarks}
                onChange={(e) => setTcRemarks(e.target.value)}
                placeholder={tr('Optional note...', 'वैकल्पिक टिप्पणी...')}
              />
            </div>
            <div className="flex items-center gap-2 flex-wrap pt-1">
              <VFButton
                variant="outline"
                disabled={!selectedStudent}
                leftIcon={<Eye className="h-3.5 w-3.5" />}
                onClick={() => selectedStudent && setPreviewCert(buildDraftCert(selectedStudent))}
              >
                {tr('Preview TC', 'TC पूर्वावलोकन')}
              </VFButton>
              {selectedStudent && selectedStatus === 'withdrawn' ? (
                <VFButton
                  variant="success"
                  isLoading={busy}
                  leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                  onClick={() => void handleSingleLifecycle('readmit')}
                >
                  {tr('Re-Admit Student', 'पुनः प्रवेश')}
                </VFButton>
              ) : (
                <VFButton
                  variant="danger"
                  disabled={!selectedStudent}
                  isLoading={busy}
                  leftIcon={<UserX className="h-3.5 w-3.5" />}
                  onClick={() => void handleSingleLifecycle('withdraw')}
                >
                  {tr('Issue TC & Withdraw', 'TC जारी करें व निकास')}
                </VFButton>
              )}
            </div>
          </VFCard>
        </div>
      ) : mode === 'batch' ? (
        <div className="max-w-3xl">
          <VFCard
            title={tr('Generate Batch TC for Final / Graduating Class', 'अंतिम कक्षा हेतु एक साथ TC जारी करें')}
            bodyClassName="p-3.5 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <VFSelect
                size="sm"
                label={tr('Target Class (Defaults to Highest Grade)', 'कक्षा (उच्चतम कक्षा स्वतः चयनित)')}
                value={batchClassId}
                onChange={(e) => {
                  setBatchClassId(String(e.target.value));
                  setBatchSectionId('');
                  setBatchExcludedIds([]);
                }}
                options={classes.map((c) => ({
                  value: c.id,
                  label: `${c.name}${classes[0]?.id === c.id ? ' (Final Class)' : ''}`,
                }))}
              />
              <VFSelect
                size="sm"
                label={tr('Section (Optional)', 'सेक्शन (वैकल्पिक)')}
                disabled={batchSections.length === 0}
                value={batchSectionId}
                onChange={(e) => {
                  setBatchSectionId(String(e.target.value));
                  setBatchExcludedIds([]);
                }}
                options={[
                  { value: '', label: tr('All Sections', 'सभी सेक्शन') },
                  ...batchSections.map((sec) => ({ value: sec.id, label: sec.name })),
                ]}
              />
            </div>

            <div className="rounded-[4px] border border-border bg-slate-50 px-3 py-2.5 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-xs">
                <GraduationCap className="h-4 w-4 text-indigo-600" />
                <span className="font-bold text-slate-900">
                  {batchStudentsQuery.isLoading
                    ? tr('Loading active students...', 'छात्र लोड हो रहे हैं...')
                    : tr(
                        `${batchSelectedStudents.length} of ${batchAllStudents.length} active student(s) selected`,
                        `${batchAllStudents.length} में से ${batchSelectedStudents.length} सक्रिय छात्र चयनित`
                      )}
                </span>
                {isHighestGrade && <VFBadge variant="info">{tr('Highest Grade', 'अंतिम कक्षा')}</VFBadge>}
              </div>
              <VFButton
                size="sm"
                variant="outline"
                disabled={batchAllStudents.length === 0}
                onClick={() => setBatchPreviewOpen(true)}
              >
                {tr(`Preview List (${batchAllStudents.length})`, `सूची देखें (${batchAllStudents.length})`)}
              </VFButton>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <VFInput
                label={tr('Date of Leaving', 'निकास तिथि')}
                type="date"
                value={batchDate}
                onChange={(e) => setBatchDate(e.target.value)}
              />
              <VFSelect
                size="sm"
                label={tr('Fee Dues Cleared', 'शुल्क स्थिति')}
                value={batchDues}
                onChange={(e) => setBatchDues(String(e.target.value) as 'Yes' | 'No')}
                options={[
                  { value: 'Yes', label: tr('Yes — Cleared / No Dues', 'हाँ — सभी देय चुकता') },
                  { value: 'No', label: tr('No — Pending Dues', 'नहीं — बकाया शेष') },
                ]}
              />
              <VFInput
                label={tr('Reason for Leaving', 'कारण')}
                value={batchReason}
                onChange={(e) => setBatchReason(e.target.value)}
              />
              <VFSelect
                size="sm"
                label={tr('General Conduct', 'आचरण')}
                value={batchConduct}
                onChange={(e) => setBatchConduct(String(e.target.value))}
                options={[
                  { value: 'Very Good', label: tr('Very Good', 'अति उत्तम') },
                  { value: 'Good', label: tr('Good', 'उत्तम') },
                  { value: 'Satisfactory', label: tr('Satisfactory', 'संतोषजनक') },
                ]}
              />
              <VFSelect
                size="sm"
                label={tr('Qualified for Promotion', 'उच्च कक्षा हेतु योग्य')}
                value={batchQualified}
                onChange={(e) => setBatchQualified(String(e.target.value) as 'Yes' | 'No')}
                options={[
                  { value: 'Yes', label: tr('Yes', 'हाँ') },
                  { value: 'No', label: tr('No', 'नहीं') },
                ]}
              />
              <VFInput
                label={tr('Common Remarks (Optional)', 'सामान्य टिप्पणी (वैकल्पिक)')}
                value={batchRemarks}
                onChange={(e) => setBatchRemarks(e.target.value)}
                placeholder={tr('e.g. Board Batch 2026', 'जैसे: बोर्ड बैच 2026')}
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap pt-1">
              <VFButton
                variant="outline"
                disabled={batchSelectedStudents.length === 0}
                leftIcon={<Printer className="h-3.5 w-3.5" />}
                onClick={() => handlePrintBatchSheet(batchSelectedStudents)}
              >
                {tr(`Print Draft Sheet (${batchSelectedStudents.length})`, `ड्राफ्ट शीट प्रिंट (${batchSelectedStudents.length})`)}
              </VFButton>
              <VFButton
                variant="danger"
                disabled={batchSelectedStudents.length === 0}
                isLoading={batchBusy}
                leftIcon={<FileText className="h-3.5 w-3.5" />}
                onClick={() => void handleBatchGenerateTC()}
              >
                {tr(`Generate Batch TC & Withdraw (${batchSelectedStudents.length})`, `बैच TC जारी व निकास (${batchSelectedStudents.length})`)}
              </VFButton>
            </div>
          </VFCard>
        </div>
      ) : (
        /* Persistent Issued TC Register */
        <VFCard className="rounded-[4px]" bodyClassName="p-0">
          <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap">
            <VFSearchBar
              value={regSearch}
              onChange={setRegSearch}
              onSearch={setRegSearch}
              placeholder={tr('Search student name or adm no...', 'नाम या प्रवेश क्र. खोजें...')}
              className="w-64"
            />
            <span className="text-xs text-slate-600 font-medium">
              {(registerQuery.data || []).length} {tr('record(s)', 'रिकॉर्ड')}
            </span>
          </div>
          {registerQuery.isLoading ? (
            <VFLoadingTable rows={5} />
          ) : (registerQuery.data || []).length === 0 ? (
            <VFEmptyState
              icon={<FileText className="h-8 w-8 text-slate-400" />}
              title={tr('No Withdrawn / TC Records Yet', 'अभी कोई जारी TC रिकॉर्ड नहीं')}
              description={tr('Issued Transfer Certificates will persist here for preview and reprinting.', 'जारी किए गए TC प्रमाण पत्र यहाँ सहेजे रहते हैं।')}
            />
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{tr('Date', 'तिथि')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('TC No.', 'TC क्र.')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Student', 'छात्र')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Class', 'कक्षा')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{tr('Certificate', 'प्रमाण पत्र')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {(registerQuery.data || []).map((row) => (
                  <VFTableRow key={row.event_id}>
                    <VFTableCell className="font-mono text-xs">{row.event_date}</VFTableCell>
                    <VFTableCell className="font-mono text-xs font-bold text-slate-900">
                      {row.tc_certificate?.serial_number || '—'}
                    </VFTableCell>
                    <VFTableCell>
                      <div className="font-semibold text-slate-900 text-xs">{row.full_name}</div>
                      <div className="font-mono text-[11px] text-slate-500">{row.admission_number}</div>
                    </VFTableCell>
                    <VFTableCell className="text-xs">{row.from_class_label || '—'}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={row.current_status === 'withdrawn' ? 'danger' : 'outline'}>
                        {row.current_status}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell align="right">
                      {row.tc_certificate ? (
                        <div className="flex items-center justify-end gap-1">
                          <VFButton
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs rounded-[4px]"
                            leftIcon={<Eye className="h-3 w-3" />}
                            onClick={() => setPreviewCert(row.tc_certificate)}
                          >
                            {tr('Preview', 'देखें')}
                          </VFButton>
                          <VFButton
                            size="icon"
                            variant="outline"
                            className="h-7 w-7 rounded-[4px]"
                            title={tr('Print TC', 'प्रिंट TC')}
                            onClick={() => handlePrintCert(row.tc_certificate!)}
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </VFButton>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}

      {/* Official TransferCertificatePreview Drawer */}
      <VFDrawer
        isOpen={Boolean(previewCert)}
        onClose={() => setPreviewCert(null)}
        title={previewCert ? `${tr('Transfer Certificate', 'स्थानांतरण प्रमाण पत्र')} — ${previewCert.serial_number}` : ''}
        description={tr('Official printable TC format backed by institutional certificate records.', 'आधिकारिक प्रिंट योग्य TC प्रारूप।')}
        className="max-w-2xl"
        bodyClassName="p-4"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton size="sm" variant="outline" className="rounded-[4px]" onClick={() => setPreviewCert(null)}>
              {tr('Close', 'बंद करें')}
            </VFButton>
            {previewCert && (
              <VFButton
                size="sm"
                className="rounded-[4px]"
                leftIcon={<Printer className="h-3.5 w-3.5" />}
                onClick={() => handlePrintCert(previewCert)}
              >
                {tr('Print TC', 'TC प्रिंट करें')}
              </VFButton>
            )}
          </div>
        }
      >
        {previewCert && (
          <TransferCertificatePreview
            cert={previewCert}
            schoolName={schoolName}
            lang={hi ? 'hi' : 'en'}
          />
        )}
      </VFDrawer>

      {/* Batch Preview Drawer */}
      <VFDrawer
        isOpen={batchPreviewOpen}
        onClose={() => setBatchPreviewOpen(false)}
        title={tr(`Batch TC Students — ${batchClass?.name || ''}`, `बैच TC छात्र — ${batchClass?.name || ''}`)}
        className="max-w-xl"
        footerActions={
          <div className="flex items-center justify-between w-full">
            <span className="text-xs text-slate-600">
              {batchSelectedStudents.length} / {batchAllStudents.length} {tr('included', 'शामिल')}
            </span>
            <VFButton size="sm" onClick={() => setBatchPreviewOpen(false)}>
              {tr('Done', 'पूर्ण')}
            </VFButton>
          </div>
        }
      >
        <div className="divide-y divide-border border border-border rounded-[4px]">
          {batchAllStudents.map((s) => {
            const excluded = batchExcludedIds.includes(s.id);
            return (
              <label key={s.id} className="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer hover:bg-slate-50">
                <div className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={!excluded}
                    onChange={(e) =>
                      setBatchExcludedIds((prev) =>
                        e.target.checked ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                      )
                    }
                    className="h-3.5 w-3.5"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">{s.full_name}</div>
                    <div className="text-[11px] font-mono text-slate-600">
                      {s.admission_number} · {formatStudentClass(s)}
                    </div>
                  </div>
                </div>
                <VFBadge variant={excluded ? 'outline' : 'success'}>{excluded ? tr('Skip', 'छोड़ें') : tr('Issue TC', 'TC जारी')}</VFBadge>
              </label>
            );
          })}
        </div>
      </VFDrawer>
    </div>
  );
}

// 4. Student Reports (Real Institutional Summary & Register Reports — Printable + CSV)
type ReportSubTab = 'class-strength' | 'houses' | 'siblings' | 'transfers' | 'gate-passes';

const REPORT_ENDPOINTS: Record<Exclude<ReportSubTab, 'class-strength'>, string> = {
  houses: '/api/v1/students/reports/houses/',
  siblings: '/api/v1/students/reports/siblings/',
  transfers: '/api/v1/students/reports/transfers/',
  'gate-passes': '/api/v1/students/reports/gate-passes/',
};

function wrapPrintableReport(title: string, subtitle: string, tableHtml: string): string {
  return `<div style="font-family:'Segoe UI',Arial,sans-serif;padding:24px;color:#0f172a">
    <div style="border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:flex-end">
      <div>
        <h2 style="margin:0;font-size:18px;letter-spacing:0.4px">${escapeHtml(title)}</h2>
        <div style="font-size:12px;color:#475569;margin-top:3px">${escapeHtml(subtitle)}</div>
      </div>
      <div style="font-size:11px;color:#64748b">Generated: ${escapeHtml(new Date().toLocaleDateString('en-IN'))}</div>
    </div>
    ${tableHtml}
    <div style="display:flex;justify-content:space-between;margin-top:38px;font-size:11px;color:#475569">
      <div style="border-top:1px solid #94a3b8;padding-top:5px;min-width:130px;text-align:center">Prepared By</div>
      <div style="border-top:1px solid #94a3b8;padding-top:5px;min-width:130px;text-align:center">Principal</div>
    </div>
  </div>`;
}

export function StudentReportsView({ students: _students }: { students: BasicStudentRow[] }) {
  const { lang } = useTranslation();
  const { activeSession } = useGlobalStore();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);

  const [reportTab, setReportTab] = React.useState<ReportSubTab>('class-strength');
  const [statusFilter, setStatusFilter] = React.useState('');
  const [searchQuery, setSearchQuery] = React.useState('');

  const overviewQuery = useQuery({
    queryKey: ['students-overview-summary'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/students/overview-summary/');
      return (res.data?.data ?? res.data) as OverviewSummaryData;
    },
  });

  const backendReportQuery = useQuery({
    queryKey: ['student-parity-report', reportTab, searchQuery, statusFilter],
    enabled: reportTab !== 'class-strength',
    queryFn: async () => {
      const endpoint = REPORT_ENDPOINTS[reportTab as Exclude<ReportSubTab, 'class-strength'>];
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (statusFilter) params.set('status', statusFilter);
      const res = await apiClient.get(`${endpoint}?${params.toString()}`);
      return res.data;
    },
  });

  const overview = overviewQuery.data;
  const classBreakdown = overview?.class_breakdown ?? [];
  const filteredClasses = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return classBreakdown;
    return classBreakdown.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.stage || '').toLowerCase().includes(q)
    );
  }, [classBreakdown, searchQuery]);

  const sumTotal = filteredClasses.reduce((acc, c) => acc + c.total, 0);
  const sumActive = filteredClasses.reduce((acc, c) => acc + c.active, 0);
  const sumOther = Math.max(0, sumTotal - sumActive);

  const reportRows: any[] = backendReportQuery.data?.results || backendReportQuery.data?.data || [];
  const reportSummary = backendReportQuery.data?.summary || {};

  const handleExportCsv = async () => {
    if (reportTab === 'class-strength') {
      const header = ['Class', 'Stage', 'Sections', 'Active Students', 'Other / Inactive', 'Total Students', 'Section Breakdown'];
      const rows = filteredClasses.map((c) => [
        c.name,
        c.stage || '',
        c.sections.length,
        c.active,
        Math.max(0, c.total - c.active),
        c.total,
        c.sections.map((s) => `${s.name}:${s.active}`).join(' | '),
      ]);
      rows.push(['TOTAL', '', filteredClasses.reduce((a, c) => a + c.sections.length, 0), sumActive, sumOther, sumTotal, '']);
      const csv = [header, ...rows]
        .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `class-strength-report-${activeSession.replace(/[^a-zA-Z0-9]/g, '_')}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showCompletionModal({
        title: tr('CSV Report Downloaded', 'रिपोर्ट डाउनलोड पूर्ण'),
        description: tr('Class Strength summary report exported to CSV.', 'कक्षा छात्र संख्या रिपोर्ट CSV में निर्यात हो गई।'),
      });
      return;
    }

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

  const handlePrintSheet = () => {
    const th = (label: string, align = 'left') =>
      `<th style="padding:7px 9px;border:1px solid #cbd5e1;background:#f1f5f9;text-align:${align};font-size:11px;text-transform:uppercase">${escapeHtml(label)}</th>`;
    const td = (val: string, align = 'left', bold = false) =>
      `<td style="padding:6px 9px;border:1px solid #cbd5e1;text-align:${align};font-size:12px;${bold ? 'font-weight:700;' : ''}">${escapeHtml(val)}</td>`;

    if (reportTab === 'class-strength') {
      const body = filteredClasses
        .map((c) => {
          const other = Math.max(0, c.total - c.active);
          const secSummary = c.sections.map((s) => `${s.name} (${s.active})`).join(', ') || '—';
          return `<tr>${td(c.name, 'left', true)}${td(c.stage || '—')}${td(secSummary)}${td(String(c.active), 'right')}${td(String(other), 'right')}${td(String(c.total), 'right', true)}</tr>`;
        })
        .join('');
      const foot = `<tr style="background:#f8fafc;font-weight:700">${td('GRAND TOTAL', 'left', true)}${td('—')}${td(`${filteredClasses.reduce((a, c) => a + c.sections.length, 0)} Sections`)}${td(String(sumActive), 'right', true)}${td(String(sumOther), 'right', true)}${td(String(sumTotal), 'right', true)}</tr>`;
      printHtmlViaIframe(
        wrapPrintableReport(
          'Class & Section Strength Summary',
          `Academic Session: ${activeSession}`,
          `<table style="width:100%;border-collapse:collapse"><thead><tr>${th('Class')}${th('Stage')}${th('Section Strength')}${th('Active', 'right')}${th('Other', 'right')}${th('Total', 'right')}</tr></thead><tbody>${body}${foot}</tbody></table>`
        ),
        'Class Strength Report'
      );
      return;
    }

    if (reportTab === 'houses') {
      const body = reportRows
        .map((r: any) =>
          `<tr>${td(r.house_name + (r.code ? ` (${r.code})` : ''), 'left', true)}${td(r.house_head_name || '—')}${td([r.captain_name, r.vice_captain_name].filter(Boolean).join(' / ') || '—')}${td(String(r.active_students ?? 0), 'right')}${td(`${r.male_count ?? 0}/${r.female_count ?? 0}/${r.other_count ?? 0}`, 'center')}${td(String(r.total_students ?? 0), 'right', true)}</tr>`
        )
        .join('');
      printHtmlViaIframe(
        wrapPrintableReport(
          'House Strength & Leadership Report',
          `Academic Session: ${activeSession}`,
          `<table style="width:100%;border-collapse:collapse"><thead><tr>${th('House')}${th('House Head')}${th('Captain / Vice-Captain')}${th('Active', 'right')}${th('B/G/O', 'center')}${th('Total', 'right')}</tr></thead><tbody>${body}</tbody></table>`
        ),
        'House Report'
      );
      return;
    }

    if (reportTab === 'siblings') {
      const body = reportRows
        .map((g: any) =>
          `<tr>${td(g.guardian_name || '—', 'left', true)}${td(g.guardian_phone || '—')}${td(String(g.sibling_count ?? 0), 'center')}${td((g.students || []).map((st: any) => `${st.full_name} (${st.admission_number}, ${st.class_section_label})`).join(' · '))}</tr>`
        )
        .join('');
      printHtmlViaIframe(
        wrapPrintableReport(
          'Sibling Groups Report',
          `Academic Session: ${activeSession}`,
          `<table style="width:100%;border-collapse:collapse"><thead><tr>${th('Guardian')}${th('Phone')}${th('Count', 'center')}${th('Students')}</tr></thead><tbody>${body}</tbody></table>`
        ),
        'Sibling Report'
      );
      return;
    }

    if (reportTab === 'transfers') {
      const body = reportRows
        .map((r: any) =>
          `<tr>${td(r.event_date || '—')}${td(r.event_type || '—')}${td(`${r.full_name || ''} (${r.admission_number || ''})`, 'left', true)}${td(`${r.from_class_label || '—'} → ${r.to_class_label || '—'}`)}${td(r.reason || '—')}</tr>`
        )
        .join('');
      printHtmlViaIframe(
        wrapPrintableReport(
          'Transfer / TC Register',
          `Academic Session: ${activeSession}`,
          `<table style="width:100%;border-collapse:collapse"><thead><tr>${th('Date')}${th('Event')}${th('Student')}${th('Movement')}${th('Reason')}</tr></thead><tbody>${body}</tbody></table>`
        ),
        'TC Register'
      );
      return;
    }

    const body = reportRows
      .map((r: any) =>
        `<tr>${td(r.pass_number || '—')}${td(r.issue_date || '—')}${td(`${r.student_name || ''} (${r.admission_number || ''})`, 'left', true)}${td(`${r.pickup_person_name || '—'}${r.pickup_phone ? ` (${r.pickup_phone})` : ''}`)}${td(r.status || '—', 'center')}</tr>`
      )
      .join('');
    printHtmlViaIframe(
      wrapPrintableReport(
        'Gate-Pass Issue Log',
        `Academic Session: ${activeSession}`,
        `<table style="width:100%;border-collapse:collapse"><thead><tr>${th('Pass No.')}${th('Date')}${th('Student')}${th('Pickup Person')}${th('Status', 'center')}</tr></thead><tbody>${body}</tbody></table>`
      ),
      'Gate-Pass Log'
    );
  };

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
            { id: 'class-strength', label: tr('Class Strength', 'कक्षा संख्या') },
            { id: 'houses', label: tr('House Report', 'हाउस रिपोर्ट') },
            { id: 'siblings', label: tr('Sibling Groups', 'भाई-बहन समूह') },
            { id: 'transfers', label: tr('TC / Transfer Register', 'TC / स्थानांतरण रजिस्टर') },
            { id: 'gate-passes', label: tr('Gate-Pass Log', 'गेट-पास लॉग') },
          ]}
        />
        <div className="flex items-center gap-2">
          <VFButton
            size="sm"
            variant="outline"
            className="h-8 rounded-[4px]"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            onClick={handlePrintSheet}
          >
            {tr('Print Report', 'प्रिंट रिपोर्ट')}
          </VFButton>
          <VFButton
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={() => void handleExportCsv()}
          >
            {tr('Export CSV', 'CSV डाउनलोड')}
          </VFButton>
        </div>
      </div>

      {reportTab === 'class-strength' ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
            <VFStatCard title={tr('Total Students', 'कुल छात्र')} value={String(overview?.total ?? 0)} accentColor="blue" icon={<Users className="h-[18px] w-[18px]" />} />
            <VFStatCard title={tr('Active Enrolled', 'सक्रिय नामांकन')} value={String(overview?.active ?? 0)} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} />
            <VFStatCard title={tr('Graduated', 'उत्तीर्ण')} value={String(overview?.graduated ?? 0)} accentColor="indigo" icon={<GraduationCap className="h-[18px] w-[18px]" />} />
            <VFStatCard
              title={tr('Classes / Sections', 'कक्षाएँ / सेक्शन')}
              value={`${overview?.total_classes ?? 0} / ${overview?.total_sections ?? 0}`}
              accentColor="amber"
              icon={<Layers className="h-[18px] w-[18px]" />}
            />
          </div>

          <VFCard className="flex-1 min-h-0 flex flex-col rounded-[4px]" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
            <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
              <VFSearchBar
                value={searchQuery}
                onChange={setSearchQuery}
                onSearch={setSearchQuery}
                placeholder={tr('Filter class or stage...', 'कक्षा या स्तर खोजें...')}
                className="w-60"
              />
              <span className="text-xs text-slate-600 font-medium">
                {tr('Session:', 'सत्र:')} <strong className="font-mono text-slate-900">{activeSession}</strong>
              </span>
            </div>

            {overviewQuery.isLoading ? (
              <VFLoadingTable rows={6} />
            ) : filteredClasses.length === 0 ? (
              <VFEmptyState
                icon={<FileSpreadsheet className="h-8 w-8 text-slate-400" />}
                title={tr('No Classes Found', 'कोई कक्षा नहीं मिली')}
                description={tr('Add classes or clear the filter to view strength summary.', 'फ़िल्टर हटाएँ या कक्षाएँ जोड़ें।')}
              />
            ) : (
              <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell sticky>{tr('Class', 'कक्षा')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky>{tr('Stage', 'स्तर')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky>{tr('Section-wise Active Strength', 'सेक्शन अनुसार संख्या')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="center">{tr('Active', 'सक्रिय')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="center">{tr('Other', 'अन्य')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="center">{tr('Total', 'कुल')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="right">{tr('Share', 'अनुपात')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {filteredClasses.map((c) => {
                    const other = Math.max(0, c.total - c.active);
                    const share = sumTotal > 0 ? ((c.total / sumTotal) * 100).toFixed(1) : '0.0';
                    return (
                      <VFTableRow key={c.id}>
                        <VFTableCell className="font-bold text-slate-950">{c.name}</VFTableCell>
                        <VFTableCell className="text-xs text-slate-600 capitalize">{c.stage || '—'}</VFTableCell>
                        <VFTableCell className="text-xs">
                          <div className="flex flex-wrap gap-1">
                            {c.sections.length === 0 ? (
                              <span className="text-slate-400">—</span>
                            ) : (
                              c.sections.map((sec) => (
                                <span
                                  key={sec.id}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] text-slate-800"
                                >
                                  {sec.name}: <strong>{sec.active}</strong>
                                </span>
                              ))
                            )}
                          </div>
                        </VFTableCell>
                        <VFTableCell align="center" className="font-mono text-xs font-bold text-emerald-700">{c.active}</VFTableCell>
                        <VFTableCell align="center" className="font-mono text-xs text-slate-500">{other}</VFTableCell>
                        <VFTableCell align="center" className="font-mono text-xs font-black text-slate-900">{c.total}</VFTableCell>
                        <VFTableCell align="right" className="font-mono text-xs text-slate-600">{share}%</VFTableCell>
                      </VFTableRow>
                    );
                  })}
                  <VFTableRow className="bg-slate-50 font-black border-t-2 border-slate-300">
                    <VFTableCell className="text-slate-950">{tr('GRAND TOTAL', 'कुल योग')}</VFTableCell>
                    <VFTableCell className="text-xs text-slate-600">—</VFTableCell>
                    <VFTableCell className="text-xs font-mono text-slate-700">
                      {filteredClasses.reduce((a, c) => a + c.sections.length, 0)} {tr('sections', 'सेक्शन')}
                    </VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-emerald-700">{sumActive}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-slate-600">{sumOther}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-slate-950">{sumTotal}</VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs text-slate-900">100%</VFTableCell>
                  </VFTableRow>
                </VFTableBody>
              </VFTable>
            )}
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
                  <VFTableHeaderCell sticky>{tr('From → To', 'कहाँ से → कहाँ')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Reason', 'कारण')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {reportRows.map((r: any, idx: number) => (
                  <VFTableRow key={`${r.admission_number}-${idx}`}>
                    <VFTableCell className="font-mono text-xs">{r.event_date}</VFTableCell>
                    <VFTableCell><VFBadge variant="outline">{r.event_type}</VFBadge></VFTableCell>
                    <VFTableCell className="font-semibold text-slate-900">
                      {r.full_name} <span className="font-mono text-xs text-slate-500">({r.admission_number})</span>
                    </VFTableCell>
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
                  <VFTableHeaderCell sticky>{tr('House Head', 'हाउस प्रमुख')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Captain / Vice-Captain', 'कैप्टन / वाइस-कैप्टन')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('Active / Total', 'सक्रिय / कुल')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('B / G / O', 'छात्र / छात्रा')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Class Breakdown', 'कक्षा विवरण')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {reportRows.map((r: any) => (
                  <VFTableRow key={r.house_name}>
                    <VFTableCell className="font-semibold text-slate-900">
                      <span className="inline-flex items-center gap-2">
                        {r.color_hex && (
                          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: r.color_hex }} />
                        )}
                        {r.house_name}
                        {r.code ? <span className="font-mono text-xs text-slate-500">({r.code})</span> : null}
                      </span>
                    </VFTableCell>
                    <VFTableCell className="text-xs text-slate-800">{r.house_head_name || '—'}</VFTableCell>
                    <VFTableCell className="text-xs text-slate-700">
                      {[r.captain_name, r.vice_captain_name].filter(Boolean).join(' / ') || '—'}
                    </VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs">
                      <span className="text-emerald-700 font-bold">{r.active_students}</span> / {r.total_students}
                    </VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs">
                      {r.male_count} / {r.female_count} / {r.other_count}
                    </VFTableCell>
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
                    <VFTableCell className="font-semibold text-slate-900">
                      {r.student_name} <span className="font-mono text-xs text-slate-500">({r.admission_number})</span>
                    </VFTableCell>
                    <VFTableCell className="text-xs">
                      {r.pickup_person_name} {r.pickup_phone ? `(${r.pickup_phone})` : ''}
                    </VFTableCell>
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
