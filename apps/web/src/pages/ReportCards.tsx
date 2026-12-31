import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS, ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import {
  VFBadge,
  VFButton,
  VFCheckbox,
  VFConfirmDialog,
  VFDataTable,
  VFDatePicker,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFPageContainer,
  VFPageToolbar,
  VFPersonPhoto,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Edit3,
  Eye,
  FileSpreadsheet,
  LayoutTemplate,
  Layers,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { showToast } from '../layouts/ToastContainer';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import {
  computeReportSummary,
  makeReportSerial,
  parseReportCardCsv,
  REPORT_CARD_THEMES,
  type ReportCardRecord,
  type ReportCardStage,
  type SubjectMarkRow,
  renderReportCardsPrintHtml,
  useReportCards,
  useReportCardTemplate,
} from '../lib/reportCardEngine';
import { ReportCardTemplateForm } from '../components/report-cards/ReportCardTemplateForm';
import { useSchoolModuleSettings } from '../lib/schoolModules';
import { printHtmlViaIframe } from '../components/profile/types';

interface ApiStudent {
  id: string;
  admission_number: string;
  full_name: string;
  class_section_label?: string;
  roll_number?: string;
  avatar_url?: string;
}

interface ApiExamCycle {
  id: string;
  code: string;
  name: string;
  term_label?: string;
}

interface ApiExamMark {
  id: string;
  examination: string;
  student: string;
  admission_number: string;
  student_name: string;
  class_section_label?: string;
  subject_code: string;
  subject_name: string;
  theory_marks: string | number;
  max_theory_marks: string | number;
  practical_marks: string | number;
  max_practical_marks: string | number;
  is_absent?: boolean;
}

const STAGE_META: Record<
  ReportCardStage,
  { en: string; hi: string; badge: 'warning' | 'info' | 'primary' | 'success' }
> = {
  draft: { en: 'Draft', hi: 'ड्राफ्ट', badge: 'warning' },
  verified: { en: 'Verified', hi: 'सत्यापित', badge: 'info' },
  approved: { en: 'Approved', hi: 'स्वीकृत', badge: 'primary' },
  published: { en: 'Published', hi: 'प्रकाशित', badge: 'success' },
};

const NEXT_STAGE: Partial<Record<ReportCardStage, ReportCardStage>> = {
  draft: 'verified',
  verified: 'approved',
  approved: 'published',
};

const PREV_STAGE: Partial<Record<ReportCardStage, ReportCardStage>> = {
  verified: 'draft',
  approved: 'verified',
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function splitClassSection(label?: string): { cls: string; sec: string } {
  const clean = (label || '').replace(/^class\s+/i, '').trim();
  if (!clean) return { cls: '—', sec: '—' };
  const parts = clean.split(/[-–\s]+/).filter(Boolean);
  if (parts.length >= 2) return { cls: parts[0], sec: parts.slice(1).join('-') };
  return { cls: clean, sec: '—' };
}

function blankSubject(): SubjectMarkRow {
  return {
    id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    subject_code: 'SUB',
    subject_name: '',
    max_theory: 80,
    theory: 0,
    max_practical: 20,
    practical: 0,
    is_absent: false,
  };
}

export default function ReportCards() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const schoolId = membership?.school_id || 'default';
  const branch = useGlobalStore((s) => s.activeBranchId);
  const scope = [membership?.id, schoolId, branch].join('/');
  return <ReportCardsWorkspace key={scope} scope={scope} schoolId={schoolId} />;
}

function ReportCardsWorkspace({ scope, schoolId }: { scope: string; schoolId: string }) {
  const membership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const authStatus = useGlobalStore((s) => s.authStatus);
  const schoolProfileName = useGlobalStore((s) => s.schoolProfile?.name);
  const activeSession = useGlobalStore((s) => s.activeSession) || '2026-27';
  const schoolName = schoolProfileName || membership?.school_name || 'AdarshFlow School';
  const effectiveRoles = getEffectiveRoles(membership, memberships);
  const isDemo = effectiveRoles.includes(ROLES.DEMO);
  const moduleSettingsQuery = useSchoolModuleSettings(schoolId);
  const disabledModules = isDemo ? [] : (moduleSettingsQuery.data?.disabled ?? []);
  const moduleSettingsReady =
    isDemo || authStatus !== 'authenticated' || schoolId === 'platform' || !moduleSettingsQuery.isPending;
  const studentsEnabled = moduleSettingsReady && !disabledModules.includes('students');
  const examinationsEnabled = moduleSettingsReady && !disabledModules.includes('examinations');

  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);

  const [cards, setCards] = useReportCards(schoolId);
  const [template, setTemplate] = useReportCardTemplate(schoolId, schoolName, activeSession);

  const [tab, setTab] = React.useState<'records' | 'template' | 'bulk'>('records');
  const [stageFilter, setStageFilter] = React.useState<'ALL' | ReportCardStage>('ALL');
  const [examFilter, setExamFilter] = React.useState<string>('ALL');
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);

  // Single reused drawer for Create/Edit Marks or Preview
  const [drawerMode, setDrawerMode] = React.useState<'edit' | 'preview' | null>(null);
  const [previewCard, setPreviewCard] = React.useState<ReportCardRecord | null>(null);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<{
    student_id: string;
    full_name: string;
    admission_number: string;
    class_label: string;
    section_label: string;
    roll_number: string;
    avatar_url: string;
    exam_name: string;
    session: string;
    issue_date: string;
    attendance_pct: string;
    remarks: string;
    subjects: SubjectMarkRow[];
  }>({
    student_id: '',
    full_name: '',
    admission_number: '',
    class_label: '',
    section_label: '',
    roll_number: '',
    avatar_url: '',
    exam_name: 'Term 1 Examination',
    session: activeSession,
    issue_date: todayIso(),
    attendance_pct: '',
    remarks: '',
    subjects: [
      { id: 'def-1', subject_code: 'ENG', subject_name: 'English', max_theory: 80, theory: 0, max_practical: 20, practical: 0 },
      { id: 'def-2', subject_code: 'MAT', subject_name: 'Mathematics', max_theory: 80, theory: 0, max_practical: 20, practical: 0 },
      { id: 'def-3', subject_code: 'SCI', subject_name: 'Science', max_theory: 80, theory: 0, max_practical: 20, practical: 0 },
    ],
  });

  // Bulk / Sync state
  const [bulkSource, setBulkSource] = React.useState<'exam_sync' | 'csv'>('exam_sync');
  const [selectedCycleId, setSelectedCycleId] = React.useState('');
  const [csvPreview, setCsvPreview] = React.useState<ReportCardRecord[]>([]);
  const csvInputRef = React.useRef<HTMLInputElement | null>(null);

  // Confirmations
  const [confirmState, setConfirmState] = React.useState<{
    title: string;
    description: string;
    confirmLabel: string;
    variant?: 'primary' | 'danger';
    onConfirm: () => void;
  } | null>(null);

  const studentsQuery = useQuery({
    queryKey: ['report-cards-students', scope],
    enabled: studentsEnabled,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      extractApiList<ApiStudent>(await apiClient.get(API_ENDPOINTS.STUDENTS.LIST, { signal })),
  });

  const cyclesQuery = useQuery({
    queryKey: ['report-cards-cycles', scope],
    enabled: examinationsEnabled,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      extractApiList<ApiExamCycle>(await apiClient.get(API_ENDPOINTS.EXAMINATIONS.CYCLES, { signal })),
  });

  const marksQuery = useQuery({
    queryKey: ['report-cards-marks', scope],
    enabled: examinationsEnabled,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      extractApiList<ApiExamMark>(await apiClient.get(API_ENDPOINTS.EXAMINATIONS.MARKS, { signal })),
  });

  const students = studentsEnabled ? (studentsQuery.data ?? []) : [];
  const cycles = examinationsEnabled ? (cyclesQuery.data ?? []) : [];
  const allMarks = examinationsEnabled ? (marksQuery.data ?? []) : [];

  const didAutoDefaultCsvRef = React.useRef(false);
  React.useEffect(() => {
    if (!moduleSettingsReady) return;
    if (!examinationsEnabled) {
      if (!didAutoDefaultCsvRef.current) {
        didAutoDefaultCsvRef.current = true;
        setBulkSource('csv');
      }
    } else {
      didAutoDefaultCsvRef.current = false;
    }
  }, [moduleSettingsReady, examinationsEnabled]);

  React.useEffect(() => {
    if (!selectedCycleId && cycles.length > 0) {
      setSelectedCycleId(cycles[0].id);
    }
  }, [cycles, selectedCycleId]);

  React.useEffect(() => {
    setSelectedIds([]);
  }, [stageFilter, examFilter]);

  const examOptions = React.useMemo(() => {
    const names = Array.from(new Set(cards.map((c) => c.exam_name).filter(Boolean)));
    return names.sort();
  }, [cards]);

  const filteredCards = React.useMemo(
    () =>
      cards.filter((c) => {
        if (stageFilter !== 'ALL' && c.stage !== stageFilter) return false;
        if (examFilter !== 'ALL' && c.exam_name !== examFilter) return false;
        return true;
      }),
    [cards, stageFilter, examFilter],
  );

  // Build grouped preview from live backend examination marks for the selected cycle
  const syncableRecords = React.useMemo<ReportCardRecord[]>(() => {
    if (!selectedCycleId) return [];
    const cycle = cycles.find((x) => x.id === selectedCycleId);
    const examName = cycle?.name || 'Examination';
    const matchingMarks = allMarks.filter((m) => m.examination === selectedCycleId);
    const byStudent = new Map<string, ReportCardRecord>();
    const studentMap = new Map(students.map((s) => [s.id, s]));
    const now = new Date().toISOString();

    matchingMarks.forEach((m) => {
      const key = m.student || m.admission_number;
      let existing = byStudent.get(key);
      if (!existing) {
        const st = studentMap.get(m.student);
        const { cls, sec } = splitClassSection(m.class_section_label || st?.class_section_label);
        existing = {
          id: `rc-sync-${selectedCycleId}-${m.admission_number.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          serial_number: makeReportSerial(examName),
          student_id: m.student,
          full_name: m.student_name || st?.full_name || 'Student',
          admission_number: m.admission_number || st?.admission_number || '—',
          class_label: cls,
          section_label: sec,
          roll_number: st?.roll_number || '—',
          avatar_url: st?.avatar_url || '',
          exam_id: selectedCycleId,
          exam_name: examName,
          session: activeSession,
          issue_date: todayIso(),
          attendance_pct: null,
          remarks: '',
          subjects: [],
          stage: 'draft',
          source: 'exam_sync',
          updated_at: now,
        };
        byStudent.set(key, existing);
      }
      existing.subjects.push({
        id: m.id,
        subject_code: m.subject_code || 'SUB',
        subject_name: m.subject_name || m.subject_code || 'Subject',
        max_theory: Number(m.max_theory_marks) || 0,
        theory: Number(m.theory_marks) || 0,
        max_practical: Number(m.max_practical_marks) || 0,
        practical: Number(m.practical_marks) || 0,
        is_absent: Boolean(m.is_absent),
      });
    });

    return Array.from(byStudent.values());
  }, [selectedCycleId, cycles, allMarks, students, activeSession]);

  const moveStage = (ids: string[], nextStage: ReportCardStage) => {
    const now = new Date().toISOString();
    setCards(
      cards.map((c) => (ids.includes(c.id) ? { ...c, stage: nextStage, updated_at: now } : c)),
    );
    setSelectedIds([]);
    setConfirmState(null);
    showToast({ type: 'success', title: `${ids.length} ${tr('report card(s) moved to', 'रिपोर्ट कार्ड स्थानांतरित:')} ${hi ? STAGE_META[nextStage].hi : STAGE_META[nextStage].en}` });
  };

  const deleteCard = (id: string) => {
    setCards(cards.filter((c) => c.id !== id));
    setSelectedIds((prev) => prev.filter((x) => x !== id));
    setConfirmState(null);
    showToast({ type: 'success', title: tr('Report card deleted', 'रिपोर्ट कार्ड हटाया गया') });
  };

  const printCards = (list: ReportCardRecord[], markPublished = false) => {
    if (list.length === 0) return;
    printHtmlViaIframe(
      renderReportCardsPrintHtml(list, template),
      list.length === 1
        ? `Report Card - ${list[0].full_name}`
        : `Report Cards Batch (${list.length})`,
    );
    if (markPublished) {
      moveStage(
        list.map((c) => c.id),
        'published',
      );
    }
  };

  const openCreateDrawer = () => {
    setEditingId(null);
    setForm({
      student_id: '',
      full_name: '',
      admission_number: '',
      class_label: '',
      section_label: '',
      roll_number: '',
      avatar_url: '',
      exam_name: cycles[0]?.name || 'Term 1 Examination',
      session: activeSession,
      issue_date: todayIso(),
      attendance_pct: '',
      remarks: '',
      subjects: [
        { id: 'def-1', subject_code: 'ENG', subject_name: 'English', max_theory: 80, theory: 0, max_practical: 20, practical: 0 },
        { id: 'def-2', subject_code: 'MAT', subject_name: 'Mathematics', max_theory: 80, theory: 0, max_practical: 20, practical: 0 },
        { id: 'def-3', subject_code: 'SCI', subject_name: 'Science', max_theory: 80, theory: 0, max_practical: 20, practical: 0 },
      ],
    });
    setDrawerMode('edit');
  };

  const openEditDrawer = (card: ReportCardRecord) => {
    setEditingId(card.id);
    setForm({
      student_id: card.student_id || '',
      full_name: card.full_name,
      admission_number: card.admission_number,
      class_label: card.class_label,
      section_label: card.section_label,
      roll_number: card.roll_number,
      avatar_url: card.avatar_url,
      exam_name: card.exam_name,
      session: card.session,
      issue_date: card.issue_date,
      attendance_pct: card.attendance_pct !== null ? String(card.attendance_pct) : '',
      remarks: card.remarks,
      subjects: card.subjects.map((s) => ({ ...s })),
    });
    setDrawerMode('edit');
  };

  const handleSaveCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.full_name.trim() || !form.admission_number.trim()) {
      showToast({ type: 'error', title: tr('Student name and Admission No. are required.', 'छात्र का नाम और प्रवेश क्र. आवश्यक हैं।') });
      return;
    }
    const cleanSubjects = form.subjects.filter((s) => s.subject_name.trim().length > 0);
    if (cleanSubjects.length === 0) {
      showToast({ type: 'error', title: tr('Add at least one subject.', 'कम से कम एक विषय जोड़ें।') });
      return;
    }
    const attNum = form.attendance_pct.trim() ? Number(form.attendance_pct) : NaN;
    const now = new Date().toISOString();

    if (editingId) {
      setCards(
        cards.map((c) =>
          c.id === editingId
            ? {
                ...c,
                student_id: form.student_id || undefined,
                full_name: form.full_name.trim(),
                admission_number: form.admission_number.trim(),
                class_label: form.class_label.trim() || '—',
                section_label: form.section_label.trim() || '—',
                roll_number: form.roll_number.trim() || '—',
                avatar_url: form.avatar_url,
                exam_name: form.exam_name.trim() || 'Examination',
                session: form.session.trim() || activeSession,
                issue_date: form.issue_date || todayIso(),
                attendance_pct: Number.isFinite(attNum) ? Math.max(0, Math.min(100, attNum)) : null,
                remarks: form.remarks.trim(),
                subjects: cleanSubjects,
                updated_at: now,
              }
            : c,
        ),
      );
      showToast({ type: 'success', title: tr('Report card updated', 'रिपोर्ट कार्ड अपडेट हुआ') });
    } else {
      const next: ReportCardRecord = {
        id: `rc-${Date.now()}`,
        serial_number: makeReportSerial(form.exam_name),
        student_id: form.student_id || undefined,
        full_name: form.full_name.trim(),
        admission_number: form.admission_number.trim(),
        class_label: form.class_label.trim() || '—',
        section_label: form.section_label.trim() || '—',
        roll_number: form.roll_number.trim() || '—',
        avatar_url: form.avatar_url,
        exam_name: form.exam_name.trim() || 'Examination',
        session: form.session.trim() || activeSession,
        issue_date: form.issue_date || todayIso(),
        attendance_pct: Number.isFinite(attNum) ? Math.max(0, Math.min(100, attNum)) : null,
        remarks: form.remarks.trim(),
        subjects: cleanSubjects,
        stage: 'draft',
        source: 'manual',
        updated_at: now,
      };
      setCards([next, ...cards]);
      showToast({ type: 'success', title: tr('Report card created', 'रिपोर्ट कार्ड बन गया') });
    }
    setDrawerMode(null);
  };

  const handleImportRecords = (incoming: ReportCardRecord[]) => {
    if (incoming.length === 0) return;
    const byKey = new Map(
      cards.map((c) => [`${c.admission_number.toLowerCase()}::${c.exam_name.toLowerCase()}`, c]),
    );
    incoming.forEach((rec) => {
      const k = `${rec.admission_number.toLowerCase()}::${rec.exam_name.toLowerCase()}`;
      const existing = byKey.get(k);
      byKey.set(k, existing ? { ...rec, id: existing.id, serial_number: existing.serial_number, stage: existing.stage } : rec);
    });
    setCards(Array.from(byKey.values()));
    setCsvPreview([]);
    setTab('records');
    showToast({ type: 'success', title: `${incoming.length} ${tr('report card(s) synced', 'रिपोर्ट कार्ड सिंक हुए')}` });
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseReportCardCsv(String(reader.result || ''), activeSession);
      if (parsed.length === 0) {
        showToast({ type: 'error', title: tr('No valid rows found in CSV.', 'CSV में कोई मान्य पंक्ति नहीं मिली।') });
        return;
      }
      setCsvPreview(parsed);
      showToast({ type: 'success', title: `${parsed.length} ${tr('student report card(s) parsed', 'छात्र रिपोर्ट कार्ड पढ़े गए')}` });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const downloadSampleCsv = () => {
    const sample =
      'full_name,admission_number,class,section,roll_number,exam_name,subject,theory,max_theory,practical,max_practical,attendance_pct,remarks\n' +
      'Aarav Sharma,ADM-2026-101,10,A,01,Term 1 Examination,Mathematics,75,80,19,20,94.5,Very good progress\n' +
      'Aarav Sharma,ADM-2026-101,10,A,01,Term 1 Examination,Science,71,80,18,20,94.5,Very good progress\n' +
      'Ananya Verma,ADM-2026-102,10,A,02,Term 1 Examination,Mathematics,68,80,17,20,92.0,Consistent work\n';
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'report_cards_sample.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const updateSubject = (id: string, patch: Partial<SubjectMarkRow>) =>
    setForm((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));

  const formSummary = React.useMemo(() => computeReportSummary(form.subjects), [form.subjects]);

  const toggleSelect = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const selectedRecords = filteredCards.filter((c) => selectedIds.includes(c.id));
  const allFilteredSelected =
    filteredCards.length > 0 && selectedRecords.length === filteredCards.length;

  // Standard universal person-table column rule: Photo -> Name -> Adm No. -> Class -> ...
  const columns = [
    {
      header: (
        <VFCheckbox
          label=""
          aria-label={tr('Select all report cards', 'सभी रिपोर्ट कार्ड चुनें')}
          checked={allFilteredSelected}
          disabled={filteredCards.length === 0}
          onChange={() =>
            setSelectedIds((prev) =>
              allFilteredSelected
                ? prev.filter((id) => !filteredCards.some((c) => c.id === id))
                : Array.from(new Set([...prev, ...filteredCards.map((c) => c.id)])),
            )
          }
        />
      ) as unknown as string,
      accessorKey: 'select',
      sortable: false,
      width: 40,
      align: 'center' as const,
      cell: (r: ReportCardRecord) => (
        <VFCheckbox
          label=""
          checked={selectedIds.includes(r.id)}
          onChange={() => toggleSelect(r.id)}
        />
      ),
    },
    {
      header: tr('Photo', 'फ़ोटो'),
      accessorKey: 'avatar_url',
      width: '64px',
      align: 'center' as const,
      sortable: false,
      cell: (r: ReportCardRecord) => (
        <VFPersonPhoto
          src={r.avatar_url || undefined}
          name={r.full_name}
          size="sm"
        />
      ),
    },
    {
      header: tr('Student Name', 'छात्र का नाम'),
      accessorKey: 'full_name',
      cell: (r: ReportCardRecord) => (
        <button
          type="button"
          onClick={() => {
            setPreviewCard(r);
            setDrawerMode('preview');
          }}
          className="text-left text-xs font-semibold text-slate-900 hover:underline cursor-pointer truncate max-w-[180px] block"
        >
          {r.full_name}
        </button>
      ),
    },
    {
      header: tr('Adm No.', 'प्रवेश क्र.'),
      accessorKey: 'admission_number',
      cell: (r: ReportCardRecord) => (
        <span className="font-mono text-xs text-slate-700">{r.admission_number}</span>
      ),
    },
    {
      header: tr('Class', 'कक्षा'),
      accessorKey: 'class_label',
      align: 'center' as const,
      cell: (r: ReportCardRecord) => <span className="text-xs text-slate-800">{r.class_label}</span>,
    },
    {
      header: tr('Section', 'सेक्शन'),
      accessorKey: 'section_label',
      defaultVisible: false,
      align: 'center' as const,
      cell: (r: ReportCardRecord) => <span className="font-mono text-xs text-slate-700">{r.section_label}</span>,
    },
    {
      header: tr('Roll No.', 'रोल नं.'),
      accessorKey: 'roll_number',
      defaultVisible: false,
      align: 'center' as const,
      cell: (r: ReportCardRecord) => <span className="font-mono text-xs text-slate-700">{r.roll_number}</span>,
    },
    {
      header: tr('Exam Cycle', 'परीक्षा'),
      accessorKey: 'exam_name',
      cell: (r: ReportCardRecord) => (
        <span className="text-xs text-slate-700 truncate max-w-[150px] block">{r.exam_name}</span>
      ),
    },
    {
      header: tr('Total', 'कुल अंक'),
      accessorKey: 'total',
      align: 'center' as const,
      sortable: false,
      cell: (r: ReportCardRecord) => {
        const s = computeReportSummary(r.subjects);
        return (
          <span className="font-mono text-xs font-semibold text-slate-900">
            {s.total_obtained}/{s.total_max}
          </span>
        );
      },
    },
    {
      header: '%',
      accessorKey: 'percentage',
      align: 'center' as const,
      sortable: false,
      cell: (r: ReportCardRecord) => {
        const s = computeReportSummary(r.subjects);
        return <span className="font-mono text-xs text-slate-800">{s.percentage.toFixed(1)}%</span>;
      },
    },
    {
      header: tr('Grade', 'ग्रेड'),
      accessorKey: 'grade',
      align: 'center' as const,
      sortable: false,
      cell: (r: ReportCardRecord) => {
        const s = computeReportSummary(r.subjects);
        return <span className="font-mono text-xs font-bold text-slate-900">{s.overall_grade}</span>;
      },
    },
    {
      header: tr('Result', 'परिणाम'),
      accessorKey: 'result',
      align: 'center' as const,
      sortable: false,
      cell: (r: ReportCardRecord) => {
        const s = computeReportSummary(r.subjects);
        return (
          <VFBadge
            variant={s.result === 'PASS' ? 'success' : s.result === 'COMPARTMENT' ? 'warning' : 'danger'}
            className="rounded-[3px] text-[10px]"
          >
            {s.result}
          </VFBadge>
        );
      },
    },
    {
      header: tr('Status', 'स्थिति'),
      accessorKey: 'stage',
      align: 'center' as const,
      cell: (r: ReportCardRecord) => (
        <VFBadge variant={STAGE_META[r.stage].badge} className="rounded-[3px] text-[10px]">
          {hi ? STAGE_META[r.stage].hi : STAGE_META[r.stage].en}
        </VFBadge>
      ),
    },
    {
      header: tr('Action', 'कार्य'),
      accessorKey: 'action',
      align: 'right' as const,
      sortable: false,
      cell: (r: ReportCardRecord) => {
        const prevSt = PREV_STAGE[r.stage];
        return (
          <div className="inline-flex items-center gap-1">
            <VFButton
              size="icon"
              variant="outline"
              className="h-7 w-7 rounded-[4px]"
              title={tr('Preview Report Card', 'प्रीव्यू देखें')}
              onClick={() => {
                setPreviewCard(r);
                setDrawerMode('preview');
              }}
            >
              <Eye className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton
              size="icon"
              variant="outline"
              className="h-7 w-7 rounded-[4px]"
              title={tr('Edit Marks', 'अंक संपादित करें')}
              onClick={() => openEditDrawer(r)}
            >
              <Edit3 className="h-3.5 w-3.5" />
            </VFButton>
            {prevSt && (
              <VFButton
                size="icon"
                variant="outline"
                className="h-7 w-7 rounded-[4px]"
                title={tr('Move Back', 'वापस भेजें')}
                onClick={() =>
                  setConfirmState({
                    title: `${tr('Move back to', 'वापस भेजें:')} ${hi ? STAGE_META[prevSt].hi : STAGE_META[prevSt].en}?`,
                    description: `${r.full_name} (${r.admission_number})`,
                    confirmLabel: tr('Move Back', 'वापस भेजें'),
                    onConfirm: () => moveStage([r.id], prevSt),
                  })
                }
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </VFButton>
            )}
            {r.stage === 'draft' && (
              <VFButton
                size="sm"
                className="h-7 rounded-[4px] text-[11px] font-bold"
                leftIcon={<ShieldCheck className="h-3 w-3" />}
                onClick={() =>
                  setConfirmState({
                    title: tr('Verify Report Card?', 'रिपोर्ट कार्ड सत्यापित करें?'),
                    description: `${r.full_name} (${r.exam_name})`,
                    confirmLabel: tr('Verify', 'सत्यापित करें'),
                    onConfirm: () => moveStage([r.id], 'verified'),
                  })
                }
              >
                {tr('Verify', 'सत्यापित')}
              </VFButton>
            )}
            {r.stage === 'verified' && (
              <VFButton
                size="sm"
                className="h-7 rounded-[4px] text-[11px] font-bold"
                leftIcon={<CheckCircle2 className="h-3 w-3" />}
                onClick={() =>
                  setConfirmState({
                    title: tr('Approve for Printing?', 'प्रिंट हेतु स्वीकृत करें?'),
                    description: `${r.full_name} (${r.exam_name})`,
                    confirmLabel: tr('Approve', 'स्वीकृत करें'),
                    onConfirm: () => moveStage([r.id], 'approved'),
                  })
                }
              >
                {tr('Approve', 'स्वीकृत')}
              </VFButton>
            )}
            {r.stage === 'approved' && (
              <VFButton
                size="sm"
                className="h-7 rounded-[4px] text-[11px] font-bold"
                leftIcon={<Printer className="h-3 w-3" />}
                onClick={() =>
                  setConfirmState({
                    title: tr('Print & Publish Report Card?', 'प्रिंट कर प्रकाशित करें?'),
                    description: `${r.full_name} (${r.exam_name})`,
                    confirmLabel: tr('Print A4', 'A4 प्रिंट'),
                    onConfirm: () => printCards([r], true),
                  })
                }
              >
                {tr('Print', 'प्रिंट')}
              </VFButton>
            )}
            {r.stage === 'published' && (
              <VFButton
                size="sm"
                variant="outline"
                className="h-7 rounded-[4px] text-[11px] font-bold"
                leftIcon={<Printer className="h-3 w-3" />}
                onClick={() => printCards([r], false)}
              >
                {tr('Reprint', 'पुनः प्रिंट')}
              </VFButton>
            )}
            {r.stage === 'draft' && (
              <VFButton
                size="icon"
                variant="outline"
                className="h-7 w-7 rounded-[4px] text-destructive"
                title={tr('Delete', 'हटाएँ')}
                onClick={() =>
                  setConfirmState({
                    title: tr('Delete Report Card?', 'रिपोर्ट कार्ड हटाएँ?'),
                    description: `${r.full_name} (${r.admission_number})`,
                    confirmLabel: tr('Delete', 'हटाएँ'),
                    variant: 'danger',
                    onConfirm: () => deleteCard(r.id),
                  })
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
              </VFButton>
            )}
          </div>
        );
      },
    },
  ];

  const previewTheme = REPORT_CARD_THEMES[template.theme_id] ?? REPORT_CARD_THEMES.navy;
  const previewSummary = previewCard ? computeReportSummary(previewCard.subjects) : null;

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Unified h-8 Toolbar */}
      <VFPageToolbar>
        <VFTabs
          variant="pills"
          activeTabId={tab}
          onTabChange={(id) => setTab(id as 'records' | 'template' | 'bulk')}
          items={[
            { id: 'records', label: tr('Report Cards', 'रिपोर्ट कार्ड'), icon: <FileSpreadsheet className="h-3.5 w-3.5" /> },
            { id: 'template', label: tr('Template Form', 'टेम्पलेट फ़ॉर्म'), icon: <LayoutTemplate className="h-3.5 w-3.5" /> },
            { id: 'bulk', label: tr('Sync / Import', 'सिंक / इम्पोर्ट'), icon: <Layers className="h-3.5 w-3.5" /> },
          ]}
        />

        {tab === 'records' && (
          <div className="flex items-center gap-2 flex-wrap">
            {selectedRecords.length > 0 && (
              <>
                <VFButton
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-[4px] font-bold"
                  leftIcon={<Printer className="h-3.5 w-3.5" />}
                  onClick={() => printCards(selectedRecords, false)}
                >
                  {`${tr('Print A4', 'A4 प्रिंट')} (${selectedRecords.length})`}
                </VFButton>
                {stageFilter !== 'ALL' && NEXT_STAGE[stageFilter] && (
                  <VFButton
                    size="sm"
                    className="h-8 rounded-[4px] font-bold"
                    leftIcon={<Check className="h-3.5 w-3.5" />}
                    onClick={() => {
                      const nextSt = NEXT_STAGE[stageFilter]!;
                      setConfirmState({
                        title: `${tr('Move selected to', 'चयनित को भेजें:')} ${hi ? STAGE_META[nextSt].hi : STAGE_META[nextSt].en}?`,
                        description: `${selectedRecords.length} ${tr('report card(s)', 'रिपोर्ट कार्ड')}`,
                        confirmLabel: tr('Confirm', 'पुष्टि करें'),
                        onConfirm: () =>
                          moveStage(
                            selectedRecords.map((x) => x.id),
                            nextSt,
                          ),
                      });
                    }}
                  >
                    {`${hi ? STAGE_META[NEXT_STAGE[stageFilter]!].hi : STAGE_META[NEXT_STAGE[stageFilter]!].en} (${selectedRecords.length})`}
                  </VFButton>
                )}
              </>
            )}

            <VFSelect
              size="sm"
              value={stageFilter}
              onChange={(e) => setStageFilter(String(e.target.value) as 'ALL' | ReportCardStage)}
              className="w-[130px] h-8 text-xs"
              wrapperClassName="w-[130px]"
              options={[
                { value: 'ALL', label: tr('All Status', 'सभी स्थिति') },
                { value: 'draft', label: tr('Draft', 'ड्राफ्ट') },
                { value: 'verified', label: tr('Verified', 'सत्यापित') },
                { value: 'approved', label: tr('Approved', 'स्वीकृत') },
                { value: 'published', label: tr('Published', 'प्रकाशित') },
              ]}
            />

            {examOptions.length > 0 && (
              <VFSelect
                size="sm"
                value={examFilter}
                onChange={(e) => setExamFilter(String(e.target.value))}
                className="w-[170px] h-8 text-xs"
                wrapperClassName="w-[170px]"
                options={[
                  { value: 'ALL', label: tr('All Exams', 'सभी परीक्षाएँ') },
                  ...examOptions.map((n) => ({ value: n, label: n })),
                ]}
              />
            )}

            <VFButton
              size="sm"
              className="h-8 rounded-[4px] font-bold"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={openCreateDrawer}
            >
              {tr('Create Marksheet', 'मार्कशीट बनाएँ')}
            </VFButton>
          </div>
        )}
      </VFPageToolbar>

      {/* TAB 1: REPORT CARDS TABLE */}
      {tab === 'records' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <VFDataTable
            columns={columns}
            data={filteredCards}
            filterPlaceholder={tr('Search student, adm no., exam...', 'छात्र, प्रवेश क्र., परीक्षा खोजें...')}
            emptyTitle={tr('No report cards yet', 'अभी कोई रिपोर्ट कार्ड नहीं है')}
            emptyDescription={tr(
              'Create a marksheet manually, sync from Examination marks, or import CSV.',
              'स्वयं मार्कशीट बनाएँ, परीक्षा अंकों से सिंक करें, या CSV इम्पोर्ट करें।',
            )}
          />
        </div>
      )}

      {/* TAB 2: SIMPLE TEMPLATE FORM + LIVE A4 PREVIEW */}
      {tab === 'template' && (
        <ReportCardTemplateForm
          schoolName={schoolName}
          activeSession={activeSession}
          template={template}
          onSaveTemplate={setTemplate}
        />
      )}

      {/* TAB 3: SYNC FROM EXAM MARKS / CSV IMPORT */}
      {tab === 'bulk' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 overflow-hidden">
          <div className="lg:col-span-4 rounded-[4px] border border-border bg-white p-4 space-y-3 overflow-y-auto no-scrollbar">
            <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
              {tr('Data Source', 'डेटा स्रोत')}
            </p>
            <VFTabs
              variant="pills"
              activeTabId={bulkSource}
              onTabChange={(id) => setBulkSource(id as 'exam_sync' | 'csv')}
              items={[
                { id: 'exam_sync', label: tr('Exam Marks', 'परीक्षा अंक') },
                { id: 'csv', label: 'CSV Import' },
              ]}
            />

            {bulkSource === 'exam_sync' ? (
              <div className="space-y-3 pt-2 border-t border-border">
                <VFSelect
                  label={tr('Examination Cycle', 'परीक्षा चक्र')}
                  value={selectedCycleId}
                  disabled={!examinationsEnabled}
                  onChange={(e) => setSelectedCycleId(String(e.target.value))}
                  options={
                    !examinationsEnabled
                      ? [{ value: '', label: tr('Examinations module required for sync', 'सिंक हेतु परीक्षा मॉड्यूल आवश्यक है') }]
                      : cycles.length > 0
                        ? cycles.map((cy) => ({ value: cy.id, label: `${cy.name} (${cy.code})` }))
                        : [{ value: '', label: tr('No exam cycles found', 'कोई परीक्षा चक्र नहीं मिला') }]
                  }
                />
                <p className="text-xs text-muted-foreground">
                  {!examinationsEnabled
                    ? tr(
                        'Examinations module is not enabled on this plan. Use CSV Import or Create Marksheet to generate report cards.',
                        'इस प्लान में परीक्षा मॉड्यूल सक्रिय नहीं है। रिपोर्ट कार्ड बनाने के लिए CSV इम्पोर्ट या मैनुअल मार्कशीट का उपयोग करें।',
                      )
                    : tr(
                        'Pulls saved subject marks directly from the Examinations module and groups them per student.',
                        'एग्जाम्स मॉड्यूल से सहेजे गए विषय अंकों को छात्र के अनुसार एकत्र करता है।',
                      )}
                </p>
                <VFButton
                  className="w-full h-9 rounded-[4px] font-bold"
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                  disabled={!examinationsEnabled || syncableRecords.length === 0}
                  onClick={() => handleImportRecords(syncableRecords)}
                >
                  {`${tr('Generate', 'जनरेट करें')} ${syncableRecords.length} ${tr('Report Cards', 'रिपोर्ट कार्ड')}`}
                </VFButton>
              </div>
            ) : (
              <div className="space-y-2.5 pt-2 border-t border-border">
                <input ref={csvInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvUpload} />
                <VFButton
                  variant="outline"
                  size="sm"
                  className="w-full h-8 rounded-[4px]"
                  leftIcon={<Upload className="h-3.5 w-3.5" />}
                  onClick={() => csvInputRef.current?.click()}
                >
                  {tr('Choose CSV File', 'CSV फ़ाइल चुनें')}
                </VFButton>
                <VFButton
                  variant="ghost"
                  size="sm"
                  className="w-full h-7 rounded-[4px] text-[11px]"
                  leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
                  onClick={downloadSampleCsv}
                >
                  {tr('Download Sample CSV', 'नमूना CSV डाउनलोड करें')}
                </VFButton>
                <VFButton
                  className="w-full h-9 rounded-[4px] font-bold"
                  disabled={csvPreview.length === 0}
                  onClick={() => handleImportRecords(csvPreview)}
                >
                  {`${tr('Import', 'इम्पोर्ट करें')} ${csvPreview.length} ${tr('Report Cards', 'रिपोर्ट कार्ड')}`}
                </VFButton>
              </div>
            )}
          </div>

          <div className="lg:col-span-8 min-h-0 rounded-[4px] border border-border bg-white flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-border flex items-center justify-between shrink-0">
              <span className="text-xs font-black text-foreground">
                {bulkSource === 'exam_sync'
                  ? `${tr('Matched Students from Exam Marks', 'परीक्षा अंकों से मिले छात्र')} (${syncableRecords.length})`
                  : `${tr('CSV Preview', 'CSV प्रीव्यू')} (${csvPreview.length})`}
              </span>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden p-2 flex flex-col">
              {(bulkSource === 'exam_sync' ? syncableRecords : csvPreview).length === 0 ? (
                <div className="p-3.5">
                  <VFEmptyState
                    icon={<FileSpreadsheet className="h-5 w-5" />}
                    title={
                      bulkSource === 'exam_sync'
                        ? !examinationsEnabled
                          ? tr('Examinations module is not enabled', 'परीक्षा मॉड्यूल सक्रिय नहीं है')
                          : tr('No marks recorded for this exam cycle', 'इस परीक्षा चक्र के लिए कोई अंक नहीं मिले')
                        : tr('Upload a CSV file to preview', 'प्रीव्यू के लिए CSV फ़ाइल अपलोड करें')
                    }
                    description={
                      bulkSource === 'exam_sync'
                        ? !examinationsEnabled
                          ? tr('Switch to CSV Import or create marksheets manually from the Report Cards tab.', 'CSV इम्पोर्ट पर जाएँ या रिपोर्ट कार्ड टैब से स्वयं मार्कशीट बनाएँ।')
                          : tr('Enter marks in Examinations or switch to CSV Import.', 'एग्जाम्स में अंक दर्ज करें या CSV इम्पोर्ट चुनें।')
                        : tr('Multiple subject rows for the same admission number are grouped automatically.', 'एक ही प्रवेश क्र. के विषय स्वतः एकत्र होते हैं।')
                    }
                  />
                </div>
              ) : (
                <VFTable containerClassName="flex-1 min-h-0">
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell>{tr('Student Name', 'छात्र का नाम')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Adm No.', 'प्रवेश क्र.')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Class', 'कक्षा')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Subjects', 'विषय')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Total', 'कुल')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Grade', 'ग्रेड')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {(bulkSource === 'exam_sync' ? syncableRecords : csvPreview).map((rec) => {
                      const s = computeReportSummary(rec.subjects);
                      return (
                        <VFTableRow key={rec.id}>
                          <VFTableCell className="font-semibold text-foreground">{rec.full_name}</VFTableCell>
                          <VFTableCell className="font-mono text-muted-foreground">{rec.admission_number}</VFTableCell>
                          <VFTableCell className="text-muted-foreground">{rec.class_label}-{rec.section_label}</VFTableCell>
                          <VFTableCell className="font-mono text-muted-foreground">{rec.subjects.length}</VFTableCell>
                          <VFTableCell className="font-mono font-semibold text-foreground">
                            {s.total_obtained}/{s.total_max} ({s.percentage.toFixed(1)}%)
                          </VFTableCell>
                          <VFTableCell className="font-mono font-bold text-foreground">{s.overall_grade}</VFTableCell>
                        </VFTableRow>
                      );
                    })}
                  </VFTableBody>
                </VFTable>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SINGLE REUSED DRAWER: Create / Edit Marks OR Preview Report Card */}
      <VFDrawer
        isOpen={drawerMode !== null}
        onClose={() => setDrawerMode(null)}
        title={
          drawerMode === 'edit'
            ? editingId
              ? tr('Edit Marksheet', 'मार्कशीट संपादित करें')
              : tr('Create Marksheet', 'नई मार्कशीट बनाएँ')
            : previewCard
              ? `${previewCard.full_name} — ${previewCard.exam_name}`
              : ''
        }
        description={
          drawerMode === 'preview' && previewCard
            ? `${previewCard.serial_number} · ${previewCard.admission_number} · Class ${previewCard.class_label}-${previewCard.section_label}`
            : undefined
        }
        className={drawerMode === 'edit' ? 'max-w-3xl' : 'max-w-2xl'}
        bodyClassName="p-5 bg-slate-50/40"
        footerActions={
          drawerMode === 'edit' ? (
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="text-xs font-mono text-slate-700">
                <strong>{formSummary.total_obtained}/{formSummary.total_max}</strong> · {formSummary.percentage.toFixed(1)}% · Grade <strong>{formSummary.overall_grade}</strong> ({formSummary.result})
              </div>
              <div className="flex items-center gap-2">
                <VFButton variant="outline" size="sm" className="rounded-[4px]" onClick={() => setDrawerMode(null)}>
                  {tr('Cancel', 'रद्द करें')}
                </VFButton>
                <VFButton
                  size="sm"
                  type="submit"
                  form="report-card-edit-form"
                  className="rounded-[4px] font-bold"
                >
                  {editingId ? tr('Save Changes', 'बदलाव सेव करें') : tr('Create Marksheet', 'मार्कशीट सेव करें')}
                </VFButton>
              </div>
            </div>
          ) : drawerMode === 'preview' && previewCard ? (
            <div className="flex items-center justify-end gap-2 w-full">
              <VFButton
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                onClick={() => openEditDrawer(previewCard)}
              >
                {tr('Edit Marks', 'अंक संपादित करें')}
              </VFButton>
              <VFButton
                size="sm"
                className="rounded-[4px] font-bold"
                leftIcon={<Printer className="h-3.5 w-3.5" />}
                onClick={() => printCards([previewCard], previewCard.stage === 'approved')}
              >
                {tr('Print A4 PDF', 'A4 PDF प्रिंट')}
              </VFButton>
            </div>
          ) : undefined
        }
      >
        {drawerMode === 'edit' && (
          <form id="report-card-edit-form" onSubmit={handleSaveCard} className="space-y-2.5">
            <VFSelect
              label={tr('Select Student (Optional)', 'छात्र चुनें (वैकल्पिक)')}
              disabled={!studentsEnabled}
              value={form.student_id}
              onChange={(e) => {
                const sid = String(e.target.value);
                const s = students.find((x) => x.id === sid);
                const { cls, sec } = splitClassSection(s?.class_section_label);
                setForm((prev) => ({
                  ...prev,
                  student_id: sid,
                  full_name: s?.full_name || prev.full_name,
                  admission_number: s?.admission_number || prev.admission_number,
                  class_label: s ? cls : prev.class_label,
                  section_label: s ? sec : prev.section_label,
                  roll_number: s?.roll_number || prev.roll_number,
                  avatar_url: s?.avatar_url || prev.avatar_url,
                }));
              }}
              options={[
                {
                  value: '',
                  label: studentsEnabled
                    ? tr('-- Manual Entry --', '-- स्वयं भरें --')
                    : tr('-- Manual Entry (Students module not active) --', '-- स्वयं भरें (छात्र मॉड्यूल सक्रिय नहीं) --'),
                },
                ...students.map((s) => ({
                  value: s.id,
                  label: `${s.full_name} (${s.admission_number})`,
                })),
              ]}
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="col-span-2">
                <VFInput
                  label={tr('Student Name *', 'छात्र का नाम *')}
                  value={form.full_name}
                  onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
                />
              </div>
              <div className="col-span-2">
                <VFInput
                  label={tr('Admission No. *', 'प्रवेश क्र. *')}
                  value={form.admission_number}
                  onChange={(e) => setForm((p) => ({ ...p, admission_number: e.target.value }))}
                  className="font-mono"
                />
              </div>
              <VFInput
                label={tr('Class', 'कक्षा')}
                value={form.class_label}
                onChange={(e) => setForm((p) => ({ ...p, class_label: e.target.value }))}
              />
              <VFInput
                label={tr('Section', 'सेक्शन')}
                value={form.section_label}
                onChange={(e) => setForm((p) => ({ ...p, section_label: e.target.value }))}
              />
              <VFInput
                label={tr('Roll No.', 'रोल नं.')}
                value={form.roll_number}
                onChange={(e) => setForm((p) => ({ ...p, roll_number: e.target.value }))}
                className="font-mono"
              />
              <VFInput
                label={tr('Attendance %', 'उपस्थिति %')}
                type="number"
                value={form.attendance_pct}
                onChange={(e) => setForm((p) => ({ ...p, attendance_pct: e.target.value }))}
                placeholder="94.5"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <VFInput
                label={tr('Exam Name', 'परीक्षा नाम')}
                value={form.exam_name}
                onChange={(e) => setForm((p) => ({ ...p, exam_name: e.target.value }))}
              />
              <VFInput
                label={tr('Session', 'सत्र')}
                value={form.session}
                onChange={(e) => setForm((p) => ({ ...p, session: e.target.value }))}
              />
              <VFDatePicker
                label={tr('Issue Date', 'जारी तिथि')}
                value={form.issue_date}
                onChange={(e) => setForm((p) => ({ ...p, issue_date: e.target.value }))}
              />
            </div>

            {/* Subject Marks Editor */}
            <div className="rounded-[4px] border border-border bg-white overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 border-b border-border flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                  {tr('Subject Marks', 'विषयवार अंक')}
                </span>
                <VFButton
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 rounded-[3px] text-[11px]"
                  leftIcon={<Plus className="h-3 w-3" />}
                  onClick={() => setForm((p) => ({ ...p, subjects: [...p.subjects, blankSubject()] }))}
                >
                  {tr('Add Subject', 'विषय जोड़ें')}
                </VFButton>
              </div>
              <div className="p-2 space-y-2">
                <div className="grid grid-cols-12 gap-1.5 px-1 text-[10px] font-bold uppercase text-muted-foreground">
                  <div className="col-span-4">{tr('Subject', 'विषय')}</div>
                  <div className="col-span-1 text-center">M.Th</div>
                  <div className="col-span-2 text-center">Th</div>
                  <div className="col-span-1 text-center">M.Pr</div>
                  <div className="col-span-2 text-center">Pr</div>
                  <div className="col-span-1 text-center">AB</div>
                  <div className="col-span-1" />
                </div>
                {form.subjects.map((sub) => (
                  <div key={sub.id} className="grid grid-cols-12 gap-1.5 items-center">
                    <div className="col-span-4">
                      <VFInput
                        value={sub.subject_name}
                        placeholder="e.g. Mathematics"
                        onChange={(e) => updateSubject(sub.id, { subject_name: e.target.value })}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="col-span-1">
                      <VFInput
                        type="number"
                        value={String(sub.max_theory)}
                        onChange={(e) => updateSubject(sub.id, { max_theory: Number(e.target.value) })}
                        className="h-8 text-xs font-mono text-center px-1"
                      />
                    </div>
                    <div className="col-span-2">
                      <VFInput
                        type="number"
                        disabled={sub.is_absent}
                        value={String(sub.theory)}
                        onChange={(e) => updateSubject(sub.id, { theory: Number(e.target.value) })}
                        className="h-8 text-xs font-mono text-center px-1"
                      />
                    </div>
                    <div className="col-span-1">
                      <VFInput
                        type="number"
                        value={String(sub.max_practical)}
                        onChange={(e) => updateSubject(sub.id, { max_practical: Number(e.target.value) })}
                        className="h-8 text-xs font-mono text-center px-1"
                      />
                    </div>
                    <div className="col-span-2">
                      <VFInput
                        type="number"
                        disabled={sub.is_absent}
                        value={String(sub.practical)}
                        onChange={(e) => updateSubject(sub.id, { practical: Number(e.target.value) })}
                        className="h-8 text-xs font-mono text-center px-1"
                      />
                    </div>
                    <div className="col-span-1 flex justify-center">
                      <VFCheckbox
                        label=""
                        checked={Boolean(sub.is_absent)}
                        onChange={() => updateSubject(sub.id, { is_absent: !sub.is_absent })}
                      />
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <VFButton
                        type="button"
                        size="icon"
                        variant="outline"
                        className="h-7 w-7 rounded-[3px] text-destructive"
                        disabled={form.subjects.length <= 1}
                        onClick={() =>
                          setForm((p) => ({ ...p, subjects: p.subjects.filter((x) => x.id !== sub.id) }))
                        }
                      >
                        <Trash2 className="h-3 w-3" />
                      </VFButton>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <VFTextarea
              label={tr('Remarks', 'टिप्पणी')}
              value={form.remarks}
              onChange={(e) => setForm((p) => ({ ...p, remarks: e.target.value }))}
              rows={2}
              placeholder={template.default_remarks}
            />
          </form>
        )}

        {drawerMode === 'preview' && previewCard && previewSummary && (
          <div
            className="rounded-[4px] bg-white p-5 space-y-3 shadow-xs"
            style={{
              border: template.background_image ? '1px solid #cbd5e1' : `2px solid ${previewTheme.primary}`,
              backgroundImage: template.background_image ? `url(${template.background_image})` : undefined,
              backgroundSize: '100% 100%',
            }}
          >
            <div className="flex items-center justify-between border-b-2 pb-2" style={{ borderColor: previewTheme.primary }}>
              <div>
                <p className="text-sm font-black" style={{ color: previewTheme.primary }}>
                  {template.school_name}
                </p>
                <p className="text-[11px] text-slate-600">{template.report_title}</p>
              </div>
              <VFBadge variant={STAGE_META[previewCard.stage].badge} className="rounded-[3px] text-[10px]">
                {hi ? STAGE_META[previewCard.stage].hi : STAGE_META[previewCard.stage].en}
              </VFBadge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              <div><span className="text-[10px] text-muted-foreground block uppercase font-bold">{tr('Student', 'छात्र')}</span><strong>{previewCard.full_name}</strong></div>
              <div><span className="text-[10px] text-muted-foreground block uppercase font-bold">{tr('Adm No.', 'प्रवेश क्र.')}</span><span className="font-mono">{previewCard.admission_number}</span></div>
              <div><span className="text-[10px] text-muted-foreground block uppercase font-bold">{tr('Class', 'कक्षा')}</span>{previewCard.class_label} - {previewCard.section_label}</div>
              <div><span className="text-[10px] text-muted-foreground block uppercase font-bold">{tr('Roll No.', 'रोल नं.')}</span><span className="font-mono">{previewCard.roll_number}</span></div>
              <div><span className="text-[10px] text-muted-foreground block uppercase font-bold">{tr('Exam', 'परीक्षा')}</span>{previewCard.exam_name}</div>
              <div><span className="text-[10px] text-muted-foreground block uppercase font-bold">{tr('Attendance', 'उपस्थिति')}</span><span className="font-mono">{previewCard.attendance_pct !== null ? `${previewCard.attendance_pct}%` : '—'}</span></div>
            </div>

            <table className="w-full border-collapse text-xs">
              <thead>
                <tr style={{ backgroundColor: previewTheme.primary, color: '#fff' }}>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">{tr('Subject', 'विषय')}</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">Th</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">Pr</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">{tr('Total', 'कुल')}</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">{tr('Grade', 'ग्रेड')}</th>
                </tr>
              </thead>
              <tbody>
                {previewSummary.subjects.map((s) => (
                  <tr key={s.id}>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold">{s.subject_name}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">{s.is_absent ? 'AB' : `${s.theory}/${s.max_theory}`}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">{s.is_absent ? 'AB' : `${s.practical}/${s.max_practical}`}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono font-bold">{s.is_absent ? 'AB' : `${s.obtained}/${s.max_total}`}</td>
                    <td className={cn('border border-slate-300 px-2 py-1.5 text-center font-mono font-bold', s.passed ? 'text-emerald-700' : 'text-destructive')}>
                      {s.grade}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-[3px] border border-border bg-slate-50 py-1.5"><span className="block text-[9px] font-bold uppercase text-muted-foreground">{tr('Total', 'कुल')}</span><span className="font-mono text-xs font-black">{previewSummary.total_obtained}/{previewSummary.total_max}</span></div>
              <div className="rounded-[3px] border border-border bg-slate-50 py-1.5"><span className="block text-[9px] font-bold uppercase text-muted-foreground">%</span><span className="font-mono text-xs font-black">{previewSummary.percentage.toFixed(1)}%</span></div>
              <div className="rounded-[3px] border border-border bg-slate-50 py-1.5"><span className="block text-[9px] font-bold uppercase text-muted-foreground">{tr('Grade', 'ग्रेड')}</span><span className="text-xs font-black" style={{ color: previewTheme.primary }}>{previewSummary.overall_grade}</span></div>
              <div className="rounded-[3px] border border-border bg-slate-50 py-1.5"><span className="block text-[9px] font-bold uppercase text-muted-foreground">{tr('Result', 'परिणाम')}</span><span className={cn('text-xs font-black', previewSummary.result === 'PASS' ? 'text-emerald-700' : previewSummary.result === 'COMPARTMENT' ? 'text-amber-700' : 'text-destructive')}>{previewSummary.result}</span></div>
            </div>

            <p className="text-xs text-slate-700 border border-border rounded-[3px] px-3 py-2 bg-slate-50/50">
              <strong>{tr('Remarks:', 'टिप्पणी:')}</strong> {previewCard.remarks || template.default_remarks}
            </p>
          </div>
        )}
      </VFDrawer>

      {/* Confirmation Modal */}
      <VFConfirmDialog
        isOpen={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || tr('Confirm', 'पुष्टि करें')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
        variant={confirmState?.variant === 'danger' ? 'danger' : 'primary'}
        onConfirm={() => confirmState?.onConfirm()}
      />
    </VFPageContainer>
  );
}
