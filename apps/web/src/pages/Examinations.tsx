import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS, ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFConfirmDialog,
  VFDatePicker,
  VFEmptyState,
  VFInput,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
  cn,
} from '@vidyafloww/ui';
import { ClipboardEdit, FileText, LayoutGrid, Lock, Save, Unlock } from 'lucide-react';
import { useGlobalStore, getEffectiveUserRoles } from '../stores/globalStore';
import { useSchoolDisabledModules } from '../lib/schoolModules';
import { isWorkspaceTargetAllowed } from '../lib/workspaceAccess';
import { useTranslation } from '../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { PaperDesigner } from '../components/examinations/PaperDesigner';
import { ExamSeatingWorkspace, useSeatingAccess } from '../components/examinations/ExamSeatingWorkspace';
import { ExamSetupAndMastersPanel } from '../components/examinations/ExamSetupAndMastersPanel';
import { ExamResultsAndTemplatesPanel } from '../components/examinations/ExamResultsAndTemplatesPanel';
import {
  ExamGradingConfigView,
  ExamReportsView,
  ExamResultAnalyticsView,
  ExamsOverviewView,
  ExamTimetableView,
} from '../components/examinations/ExamSubViews';
import {
  computeGradeFromBands,
  loadGradeBands,
  type ExamView,
  type GradeBand,
} from '../components/examinations/gradingConfig';

type StudentRow = {
  id: string;
  admission_number: string;
  roll_number?: string;
  full_name: string;
  class_section_label: string;
};

type ExamCycleRow = {
  id: string;
  code: string;
  name: string;
  term_label: string;
  start_date: string;
  end_date: string;
  weightage_pct: number;
  is_marks_locked: boolean;
  is_published: boolean;
  status: string;
};

type SavedMark = {
  id: string;
  student_name: string;
  admission_number: string;
  class_section_label: string;
  subject_code: string;
  subject_name: string;
  theory_marks: string;
  max_theory_marks: string;
  practical_marks: string;
  max_practical_marks: string;
  total_marks: string;
  max_total_marks: string;
  grade: string;
  is_absent: boolean;
  is_locked: boolean;
  remarks: string;
};

type TimetableSlot = {
  class_section_label?: string;
  subject_name?: string;
  subject_code?: string;
};

type DraftMarkEntry = {
  theory: string;
  practical: string;
  isAbsent: boolean;
  remarks: string;
};

const base = '/api/v1/examinations/';
const listPath = 'cycles/';

function normalizeClassLabel(raw?: string): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return '';
  return cleaned.toLowerCase().startsWith('class ') ? cleaned.slice(6).trim() : cleaned;
}

function makeSubjectCode(name: string): string {
  const clean = name.replace(/[^A-Za-z0-9]+/g, '').slice(0, 6).toUpperCase();
  return `SUB-${clean || 'GEN'}`;
}

export default function Examinations({
  activeView: controlledView,
  onNavigateView,
  onOpenReportCards,
}: {
  activeView?: ExamView;
  onNavigateView?: (view: ExamView) => void;
  onOpenReportCards?: () => void;
} = {}) {
  const { lang } = useTranslation();
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);

  if (!membership?.school_id) {
    return (
      <VFPageContainer>
        <VFEmptyState
          icon={<ClipboardEdit className="h-5 w-5" />}
          title={lang === 'hi' ? 'विद्यालय चयनित नहीं है' : 'No school selected'}
          description={
            lang === 'hi'
              ? 'परीक्षा एवं प्रश्न पत्र देखने के लिए कृपया एक विद्यालय चुनें।'
              : 'Please select a school to view examinations.'
          }
        />
      </VFPageContainer>
    );
  }

  return (
    <ExaminationsWorkspace
      key={JSON.stringify([
        membership.tenant_id,
        membership.school_id,
        membership.id,
        branch,
      ])}
      controlledView={controlledView}
      onNavigateView={onNavigateView}
      onOpenReportCards={onOpenReportCards}
    />
  );
}

function ExaminationsWorkspace({
  controlledView,
  onNavigateView,
  onOpenReportCards,
}: {
  controlledView?: ExamView;
  onNavigateView?: (view: ExamView) => void;
  onOpenReportCards?: () => void;
}) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const scope = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const currentUser = useGlobalStore((s) => s.currentUser);
  const responsibilities = useGlobalStore((s) => s.responsibilities);
  const teacherModules = useGlobalStore((s) => s.teacherModules);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const effectiveRoles = getEffectiveUserRoles(scope, memberships, currentUser?.user_type);
  const disabledModules = useSchoolDisabledModules(scope?.school_id || currentUser?.active_school_id || 'platform');
  const canOpenReportCards = isWorkspaceTargetAllowed('/report-cards', {
    effectiveRoles,
    responsibilities,
    disabledModules,
    teacherModules,
  });
  const canConfigureExams = isWorkspaceTargetAllowed(
    '/examinations',
    {
      effectiveRoles,
      responsibilities,
      disabledModules,
      teacherModules,
    },
    { view: 'config' },
  );

  const [localView, setLocalView] = useState<ExamView>('overview');
  const activeView: ExamView = controlledView ?? localView;
  const navigateExamView = (view: ExamView) => {
    if (onNavigateView) onNavigateView(view);
    else setLocalView(view);
  };

  const [configSubTab, setConfigSubTab] = useState<'cycles' | 'paper' | 'seating' | 'copy-setup'>('cycles');
  const [gradingSubTab, setGradingSubTab] = useState<'scale' | 'masters' | 'result-setup'>('scale');
  const [marksSubTab, setMarksSubTab] = useState<'marks' | 'attendance' | 'health' | 'remarks'>('marks');
  const [reportsSubTab, setReportsSubTab] = useState<'reports' | 'consolidated' | 'admit-cards' | 'templates'>('reports');
  const [gradeBands, setGradeBands] = useState<GradeBand[]>(() => loadGradeBands(scope?.school_id));
  const confirmMarksLeaveRef = useRef<((action: () => void) => void) | null>(null);
  const canViewSeating = useSeatingAccess();

  const cyclesQuery = useQuery({
    queryKey: [base, scope?.tenant_id, scope?.school_id, scope?.id, branch],
    gcTime: 0,
    enabled: Boolean(scope?.school_id),
    queryFn: async ({ signal }) =>
      extractApiList<ExamCycleRow>(await apiClient.get(base + listPath, { signal })),
  });
  const cycles = cyclesQuery.data ?? [];

  if (activeView === 'overview') {
    return (
      <VFPageContainer className="overflow-hidden">
        <ExamsOverviewView
          cycles={cycles}
          isLoading={cyclesQuery.isLoading}
          onNavigateView={navigateExamView}
          canConfigure={canConfigureExams}
          onOpenReportCards={
            canOpenReportCards && onOpenReportCards
              ? () => {
                  onOpenReportCards();
                }
              : undefined
          }
        />
      </VFPageContainer>
    );
  }

  if (activeView === 'timetable') {
    return (
      <VFPageContainer className="overflow-hidden">
        <ExamTimetableView cycles={cycles} />
      </VFPageContainer>
    );
  }

  if (activeView === 'grading') {
    return (
      <VFPageContainer className="overflow-hidden">
        <VFPageToolbar>
          <VFTabs
            variant="pills"
            activeTabId={gradingSubTab}
            onTabChange={(id) => setGradingSubTab(id as 'scale' | 'masters' | 'result-setup')}
            items={[
              { id: 'scale', label: t('Grading Scale', 'ग्रेडिंग स्केल') },
              { id: 'masters', label: t('Grade Remarks & Divisions', 'ग्रेड टिप्पणी व श्रेणी') },
              { id: 'result-setup', label: t('Result Types & Formulas', 'परिणाम प्रकार व सूत्र') },
            ]}
          />
        </VFPageToolbar>
        {gradingSubTab === 'scale' ? (
          <ExamGradingConfigView onSaved={setGradeBands} />
        ) : (
          <ExamSetupAndMastersPanel mode={gradingSubTab} cycles={cycles} />
        )}
      </VFPageContainer>
    );
  }

  if (activeView === 'analytics') {
    return (
      <VFPageContainer className="overflow-hidden">
        <ExamResultAnalyticsView cycles={cycles} gradeBands={gradeBands} />
      </VFPageContainer>
    );
  }

  if (activeView === 'reports') {
    return (
      <VFPageContainer className="overflow-hidden">
        <VFPageToolbar>
          <VFTabs
            variant="pills"
            activeTabId={reportsSubTab}
            onTabChange={(id) => setReportsSubTab(id as 'reports' | 'consolidated' | 'admit-cards' | 'templates')}
            items={[
              { id: 'reports', label: t('Exam Reports', 'परीक्षा रिपोर्ट') },
              { id: 'consolidated', label: t('Consolidated Results', 'समेकित परिणाम') },
              { id: 'admit-cards', label: t('Batch Admit Cards', 'बैच प्रवेश पत्र') },
              { id: 'templates', label: t('Exam Templates', 'परीक्षा टेम्पलेट') },
            ]}
          />
        </VFPageToolbar>
        {reportsSubTab === 'reports' ? (
          <ExamReportsView cycles={cycles} gradeBands={gradeBands} />
        ) : (
          <ExamResultsAndTemplatesPanel mode={reportsSubTab} cycles={cycles} />
        )}
      </VFPageContainer>
    );
  }

  if (activeView === 'marks') {
    return (
      <VFPageContainer className="overflow-hidden">
        <VFPageToolbar>
          <VFTabs
            variant="pills"
            activeTabId={marksSubTab}
            onTabChange={(id) => setMarksSubTab(id as 'marks' | 'attendance' | 'health' | 'remarks')}
            items={[
              { id: 'marks', label: t('Marks Entry', 'अंक प्रविष्टि') },
              { id: 'attendance', label: t('Result Attendance', 'परिणाम उपस्थिति') },
              { id: 'health', label: t('Exam Health', 'परीक्षा स्वास्थ्य') },
              { id: 'remarks', label: t('Result Remarks', 'परिणाम टिप्पणी') },
            ]}
          />
        </VFPageToolbar>
        {marksSubTab === 'marks' ? (
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
            <MarksEntryWorkspace gradeBands={gradeBands} confirmLeaveRef={confirmMarksLeaveRef} />
          </div>
        ) : (
          <ExamSetupAndMastersPanel mode={marksSubTab} cycles={cycles} />
        )}
      </VFPageContainer>
    );
  }

  const configTabs = (
    <VFTabs
      variant="pills"
      activeTabId={configSubTab}
      onTabChange={(id) => {
        const next = id as 'cycles' | 'paper' | 'seating' | 'copy-setup';
        if (next === configSubTab) return;
        if (configSubTab === 'cycles' && confirmMarksLeaveRef.current) {
          confirmMarksLeaveRef.current(() => setConfigSubTab(next));
        } else {
          setConfigSubTab(next);
        }
      }}
      items={[
        { id: 'cycles', label: t('Exam Cycles', 'परीक्षा चक्र'), icon: <ClipboardEdit className="h-3.5 w-3.5" /> },
        { id: 'paper', label: t('Paper Format & Designer', 'पेपर फ़ॉर्मेट और डिज़ाइनर'), icon: <FileText className="h-3.5 w-3.5" /> },
        { id: 'copy-setup', label: t('Copy Prior Setup', 'पिछला सेटअप कॉपी'), icon: <LayoutGrid className="h-3.5 w-3.5" /> },
        ...(canViewSeating
          ? [{ id: 'seating', label: t('Seating Plans', 'बैठक योजनाएँ'), icon: <LayoutGrid className="h-3.5 w-3.5" /> }]
          : []),
      ]}
    />
  );

  if (configSubTab === 'seating' && canViewSeating) {
    return (
      <VFPageContainer className="overflow-hidden">
        <ExamSeatingWorkspace tabs={configTabs} />
      </VFPageContainer>
    );
  }

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>{configTabs}</VFPageToolbar>
      {configSubTab === 'paper' ? (
        <PaperDesigner />
      ) : configSubTab === 'copy-setup' ? (
        <ExamSetupAndMastersPanel mode="copy-setup" cycles={cycles} />
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
          <MarksEntryWorkspace gradeBands={gradeBands} confirmLeaveRef={confirmMarksLeaveRef} />
        </div>
      )}
    </VFPageContainer>
  );
}

function MarksEntryWorkspace({
  gradeBands,
  confirmLeaveRef,
}: {
  gradeBands: GradeBand[];
  confirmLeaveRef?: React.MutableRefObject<((action: () => void) => void) | null>;
}) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const queryClient = useQueryClient();
  const scope = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const addNotification = useGlobalStore((s) => s.addNotification);
  const effectiveRoles = getEffectiveRoles(scope, memberships);
  const isTeacher =
    effectiveRoles.includes(ROLES.TEACHER) &&
    !effectiveRoles.includes(ROLES.SCHOOL_ADMIN) &&
    !effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const key = [base, scope?.tenant_id, scope?.school_id, scope?.id, branch];

  const [selectedCycleId, setSelectedCycleId] = useState('');
  const [search, setSearch] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [maxTheory, setMaxTheory] = useState('80');
  const [maxPractical, setMaxPractical] = useState('20');
  const [draftMarks, setDraftMarks] = useState<Record<string, DraftMarkEntry>>({});
  const [loadedMarksKey, setLoadedMarksKey] = useState('');
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [confirmLockOpen, setConfirmLockOpen] = useState(false);

  // Admin create-cycle fields
  const [cycleCode, setCycleCode] = useState('');
  const [cycleName, setCycleName] = useState('');
  const [cycleTerm, setCycleTerm] = useState('Term 1');
  const [cycleWeightage, setCycleWeightage] = useState('50');
  const [cycleStart, setCycleStart] = useState('');
  const [cycleEnd, setCycleEnd] = useState('');

  useEffect(() => {
    return () => {
      queryClient.removeQueries({ queryKey: [base] });
    };
  }, [queryClient]);

  const cyclesQuery = useQuery({
    queryKey: key,
    gcTime: 0,
    enabled: Boolean(scope?.school_id),
    queryFn: async ({ signal }) =>
      extractApiList<ExamCycleRow>(await apiClient.get(base + listPath, { signal })),
  });

  const currentCycle = cyclesQuery.data?.find((r) => r.id === selectedCycleId);

  // Fetch teacher's assigned classes & subjects from timetable
  const timetableQuery = useQuery({
    queryKey: [API_ENDPOINTS.TIMETABLE.ENTRIES, 'marks-scope', scope?.id, branch],
    gcTime: 0,
    enabled: Boolean(scope?.school_id),
    queryFn: async ({ signal }) =>
      extractApiList<TimetableSlot>(await apiClient.get(API_ENDPOINTS.TIMETABLE.ENTRIES, { signal })),
  });

  // Fetch scoped students roster
  const studentsQuery = useQuery({
    queryKey: ['/api/v1/students/', 'marks-roster', scope?.id, branch],
    gcTime: 0,
    enabled: Boolean(scope?.school_id),
    queryFn: async ({ signal }) =>
      extractApiList<StudentRow>(await apiClient.get('/api/v1/students/', { signal })),
  });

  // Existing saved marks for selected exam cycle
  const marksQuery = useQuery({
    queryKey: [...key, 'marks', selectedCycleId],
    gcTime: 0,
    enabled: Boolean(scope?.school_id && currentCycle),
    queryFn: async ({ signal }) =>
      extractApiList<SavedMark>(
        await apiClient.get(base + 'marks/', {
          signal,
          params: { examination: selectedCycleId },
        }),
      ),
  });

  // Build available class & subject pairs strictly scoped for teachers
  const { classOptions, subjectsByClass, codeBySubject } = useMemo(() => {
    const classSet = new Set<string>();
    const subjMap = new Map<string, Set<string>>();
    const codes = new Map<string, string>();

    const register = (rawClass?: string, rawSubject?: string, rawCode?: string) => {
      const cls = normalizeClassLabel(rawClass);
      const subj = (rawSubject || '').trim();
      if (cls) classSet.add(cls);
      if (cls && subj) {
        if (!subjMap.has(cls)) subjMap.set(cls, new Set());
        subjMap.get(cls)!.add(subj);
      }
      if (subj && rawCode && rawCode.trim()) {
        codes.set(subj.toLowerCase(), rawCode.trim());
      }
    };

    for (const slot of timetableQuery.data ?? []) {
      register(slot.class_section_label, slot.subject_name, slot.subject_code);
    }

    // For admins (or if teacher has no timetable slots yet), also include student classes
    if (!isTeacher || classSet.size === 0) {
      for (const stu of studentsQuery.data ?? []) {
        register(stu.class_section_label);
      }
    }

    // Include subjects already recorded on this exam for admin visibility
    if (!isTeacher) {
      for (const m of marksQuery.data ?? []) {
        register(m.class_section_label, m.subject_name, m.subject_code);
      }
    } else {
      for (const m of marksQuery.data ?? []) {
        if (m.subject_name && m.subject_code) {
          codes.set(m.subject_name.trim().toLowerCase(), m.subject_code.trim());
        }
      }
    }

    const sortedClasses = Array.from(classSet).sort();
    return {
      classOptions: sortedClasses.map((c) => ({ label: `Class ${c}`, value: c })),
      subjectsByClass: subjMap,
      codeBySubject: codes,
    };
  }, [timetableQuery.data, studentsQuery.data, marksQuery.data, isTeacher]);

  const subjectOptions = useMemo(() => {
    const set = subjectsByClass.get(selectedClass);
    const list = set ? Array.from(set).sort() : [];
    return list.map((s) => ({ label: s, value: s }));
  }, [subjectsByClass, selectedClass]);

  // Auto-select first class and subject
  useEffect(() => {
    if (!selectedClass && classOptions.length > 0) {
      setSelectedClass(classOptions[0].value);
    } else if (selectedClass && classOptions.length > 0 && !classOptions.some((o) => o.value === selectedClass)) {
      setSelectedClass(classOptions[0].value);
    }
  }, [classOptions, selectedClass]);

  useEffect(() => {
    if (subjectOptions.length === 0) return;
    if (!selectedSubject || !subjectOptions.some((o) => o.value === selectedSubject)) {
      setSelectedSubject(subjectOptions[0].value);
    }
  }, [subjectOptions, selectedSubject]);

  // Students belonging to selected class
  const classStudents = useMemo(() => {
    if (!selectedClass) return [];
    const targetNorm = normalizeClassLabel(selectedClass).toLowerCase();
    return (studentsQuery.data ?? [])
      .filter((s) => normalizeClassLabel(s.class_section_label).toLowerCase() === targetNorm)
      .sort((a, b) => (a.roll_number || a.admission_number).localeCompare(b.roll_number || b.admission_number, undefined, { numeric: true }));
  }, [studentsQuery.data, selectedClass]);

  const activeMarksKey = currentCycle && selectedClass && selectedSubject
    ? `${currentCycle.id}|${normalizeClassLabel(selectedClass).toLowerCase()}|${selectedSubject.trim().toLowerCase()}`
    : '';

  const savedMarksSnapshot = useMemo(() => {
    const snapshot: Record<string, DraftMarkEntry> = {};
    if (!currentCycle || !selectedClass || !selectedSubject) return snapshot;
    const targetCls = normalizeClassLabel(selectedClass).toLowerCase();
    const targetSubj = selectedSubject.trim().toLowerCase();
    for (const m of marksQuery.data ?? []) {
      const mCls = normalizeClassLabel(m.class_section_label).toLowerCase();
      const mSubj = (m.subject_name || '').trim().toLowerCase();
      if (mCls === targetCls && mSubj === targetSubj) {
        snapshot[m.admission_number] = {
          theory: String(Number(m.theory_marks)),
          practical: String(Number(m.practical_marks)),
          isAbsent: Boolean(m.is_absent),
          remarks: m.remarks || '',
        };
      }
    }
    return snapshot;
  }, [currentCycle, selectedClass, selectedSubject, marksQuery.data]);

  // Sync existing saved marks into draft inputs whenever exam / class / subject changes
  useEffect(() => {
    if (!currentCycle || !selectedClass || !selectedSubject) {
      setDraftMarks({});
      setLoadedMarksKey('');
      return;
    }
    const targetCls = normalizeClassLabel(selectedClass).toLowerCase();
    const targetSubj = selectedSubject.trim().toLowerCase();
    let loadedMaxTh = '';
    let loadedMaxPr = '';

    for (const m of marksQuery.data ?? []) {
      const mCls = normalizeClassLabel(m.class_section_label).toLowerCase();
      const mSubj = (m.subject_name || '').trim().toLowerCase();
      if (mCls === targetCls && mSubj === targetSubj) {
        if (!loadedMaxTh && m.max_theory_marks) loadedMaxTh = String(Number(m.max_theory_marks));
        if (!loadedMaxPr && m.max_practical_marks) loadedMaxPr = String(Number(m.max_practical_marks));
      }
    }
    setDraftMarks(savedMarksSnapshot);
    setLoadedMarksKey(activeMarksKey);
    if (loadedMaxTh) setMaxTheory(loadedMaxTh);
    if (loadedMaxPr) setMaxPractical(loadedMaxPr);
  }, [currentCycle?.id, selectedClass, selectedSubject, marksQuery.data, savedMarksSnapshot, activeMarksKey]);

  const hasUnsavedMarks = useMemo(() => {
    if (!currentCycle || currentCycle.is_marks_locked || marksQuery.isPending) return false;
    if (!activeMarksKey || loadedMarksKey !== activeMarksKey) return false;
    const keys = new Set<string>([
      ...Object.keys(draftMarks),
      ...Object.keys(savedMarksSnapshot),
    ]);
    for (const k of keys) {
      const d = draftMarks[k] || { theory: '', practical: '', isAbsent: false, remarks: '' };
      const s = savedMarksSnapshot[k] || { theory: '', practical: '', isAbsent: false, remarks: '' };
      if (
        String(d.theory ?? '').trim() !== String(s.theory ?? '').trim() ||
        String(d.practical ?? '').trim() !== String(s.practical ?? '').trim() ||
        Boolean(d.isAbsent) !== Boolean(s.isAbsent) ||
        String(d.remarks ?? '').trim() !== String(s.remarks ?? '').trim()
      ) {
        return true;
      }
    }
    return false;
  }, [currentCycle, marksQuery.isPending, activeMarksKey, loadedMarksKey, draftMarks, savedMarksSnapshot]);

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty: hasUnsavedMarks,
    title: t('Unsaved Marks Changes', 'असहेजे अंक बदलाव'),
    description: t(
      'You have unsaved marks in this sheet. Save or discard your edits before switching or leaving.',
      'इस शीट में असहेजे अंक हैं। बदलने या बाहर जाने से पहले अपने बदलाव सहेजें या छोड़ें।',
    ),
    onDiscard: () => setDraftMarks(savedMarksSnapshot),
  });

  useEffect(() => {
    if (!confirmLeaveRef) return;
    confirmLeaveRef.current = unsavedGuard.confirmAction;
    return () => {
      confirmLeaveRef.current = null;
    };
  }, [confirmLeaveRef, unsavedGuard.confirmAction]);

  const maxThNum = Math.max(0, Number(maxTheory) || 0);
  const maxPrNum = Math.max(0, Number(maxPractical) || 0);
  const maxTotalNum = maxThNum + maxPrNum;

  const updateStudentMark = (admissionNo: string, patch: Partial<DraftMarkEntry>) => {
    setDraftMarks((prev) => {
      const cur = prev[admissionNo] || { theory: '', practical: '', isAbsent: false, remarks: '' };
      return {
        ...prev,
        [admissionNo]: { ...cur, ...patch },
      };
    });
  };

  const enteredCount = useMemo(
    () =>
      classStudents.filter((s) => {
        const d = draftMarks[s.admission_number];
        return d && (d.isAbsent || d.theory !== '' || d.practical !== '');
      }).length,
    [classStudents, draftMarks],
  );

  // Admin create exam cycle
  const createCycleMutation = useMutation({
    mutationFn: async () => {
      if (!cycleCode.trim() || !cycleName.trim() || !cycleStart || !cycleEnd) {
        throw new Error(t('Fill in code, name, start date, and end date.', 'कोड, नाम, आरंभ और समाप्ति तिथि भरें।'));
      }
      if (cycleEnd < cycleStart) {
        throw new Error(t('End date cannot be earlier than start date.', 'समाप्ति तिथि आरंभ तिथि से पहले नहीं हो सकती।'));
      }
      await apiClient.post(base + listPath, {
        code: cycleCode.trim(),
        name: cycleName.trim(),
        term_label: cycleTerm.trim() || 'Term 1',
        start_date: cycleStart,
        end_date: cycleEnd,
        weightage_pct: Math.min(100, Math.max(0, Math.round(Number(cycleWeightage) || 50))),
      });
    },
    onSuccess: async () => {
      setCycleCode('');
      setCycleName('');
      setCycleStart('');
      setCycleEnd('');
      await cyclesQuery.refetch();
      addNotification({
        title: t('Exam Cycle Created', 'परीक्षा चक्र बना दिया गया'),
        description: t('Teachers can now enter subject marks.', 'अब शिक्षक विषय अंक दर्ज कर सकते हैं।'),
        type: 'success',
      });
    },
    onError: (err) => {
      addNotification({
        title: t('Create Failed', 'बनाने में विफल'),
        description: err instanceof Error ? err.message : t('Could not create exam cycle.', 'परीक्षा नहीं बन सकी।'),
        type: 'error',
      });
    },
  });

  // Admin publish results
  const publishMutation = useMutation({
    mutationFn: async () => {
      if (!currentCycle) return;
      await apiClient.post(`${base}cycles/${currentCycle.id}/lock/`, {
        locked: true,
        publish: true,
      });
    },
    onSuccess: async () => {
      await cyclesQuery.refetch();
      if (currentCycle) await marksQuery.refetch();
      addNotification({
        title: t('Results Published', 'परिणाम प्रकाशित किए गए'),
        description: currentCycle?.name || '',
        type: 'success',
      });
    },
    onError: (err) => {
      addNotification({
        title: t('Publish Failed', 'प्रकाशन विफल'),
        description: err instanceof Error ? err.message : t('Could not publish results.', 'परिणाम प्रकाशित नहीं हो सके।'),
        type: 'error',
      });
    },
  });

  // Admin lock / unlock cycle
  const lockMutation = useMutation({
    mutationFn: async () => {
      if (!currentCycle) return;
      await apiClient.post(`${base}cycles/${currentCycle.id}/lock/`, {
        locked: !currentCycle.is_marks_locked,
      });
    },
    onSuccess: async () => {
      setConfirmLockOpen(false);
      await cyclesQuery.refetch();
      if (currentCycle) await marksQuery.refetch();
      addNotification({
        title: currentCycle?.is_marks_locked
          ? t('Marks Unlocked', 'अंक अनलॉक हुए')
          : t('Marks Locked', 'अंक लॉक हुए'),
        description: currentCycle?.name || '',
        type: 'success',
      });
    },
  });

  // Save marks batch for selected class & subject
  const saveMarksMutation = useMutation({
    mutationFn: async () => {
      if (!currentCycle) throw new Error(t('Select an exam first.', 'पहले एक परीक्षा चुनें।'));
      if (currentCycle.is_marks_locked) throw new Error(t('Marks entry is locked.', 'अंक प्रविष्टि लॉक है।'));
      if (!selectedSubject.trim()) throw new Error(t('Select or enter a subject.', 'विषय चुनें।'));
      if (maxTotalNum <= 0) throw new Error(t('Max marks must be greater than zero.', 'पूर्णांक शून्य से अधिक होना चाहिए।'));

      const subjName = selectedSubject.trim();
      const subjCode = codeBySubject.get(subjName.toLowerCase()) || makeSubjectCode(subjName);
      const toSave = classStudents.filter((s) => {
        const d = draftMarks[s.admission_number];
        return d && (d.isAbsent || d.theory !== '' || d.practical !== '');
      });
      if (toSave.length === 0) {
        throw new Error(t('Enter marks for at least one student.', 'कम से कम एक विद्यार्थी के अंक दर्ज करें।'));
      }

      const bulkEntries = toSave.map((stu) => {
        const d = draftMarks[stu.admission_number];
        const th = d.isAbsent ? 0 : Number(d.theory || 0);
        const pr = d.isAbsent ? 0 : Number(d.practical || 0);
        if (!d.isAbsent && (th < 0 || th > maxThNum || pr < 0 || pr > maxPrNum)) {
          throw new Error(
            t(
              `Invalid marks for ${stu.full_name}. Theory max: ${maxThNum}, Practical max: ${maxPrNum}.`,
              `${stu.full_name} के अंक मान्य सीमा से बाहर हैं।`,
            ),
          );
        }
        const total = th + pr;
        const grade = computeGradeFromBands(total, maxTotalNum, d.isAbsent, gradeBands);
        return {
          admission_number: stu.admission_number,
          student_name: stu.full_name,
          class_section_label: normalizeClassLabel(stu.class_section_label) || selectedClass,
          subject_code: subjCode,
          subject_name: subjName,
          theory_marks: th,
          max_theory_marks: maxThNum,
          practical_marks: pr,
          max_practical_marks: maxPrNum,
          grade,
          is_absent: d.isAbsent,
          remarks: (d.remarks || '').trim(),
        };
      });
      await apiClient.post(base + 'marks/bulk/', {
        examination: currentCycle.id,
        entries: bulkEntries,
      });
      return bulkEntries.length;
    },
    onSuccess: async (count) => {
      setConfirmSaveOpen(false);
      await marksQuery.refetch();
      addNotification({
        title: t('Marks Saved', 'अंक सहेजे गए'),
        description: t(
          `Saved ${selectedSubject} marks for ${count} student(s) in Class ${selectedClass}.`,
          `कक्षा ${selectedClass} के ${count} विद्यार्थी(यों) के ${selectedSubject} अंक सहेजे गए।`,
        ),
        type: 'success',
      });
    },
    onError: (err) => {
      setConfirmSaveOpen(false);
      addNotification({
        title: t('Save Failed', 'सहेजने में विफल'),
        description: err instanceof Error ? err.message : t('Could not save marks.', 'अंक सहेजे नहीं जा सके।'),
        type: 'error',
      });
    },
  });

  const visibleCycles = cyclesQuery.data?.filter((row) =>
    [row.name, row.code, row.term_label].join(' ').toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="space-y-3">
      {/* Admin-only Exam Cycle Creator */}
      {!isTeacher && (
        <VFCard bodyClassName="p-3.5 space-y-3">
          <h2 className="font-bold text-sm text-foreground">
            {t('New Exam Cycle', 'नई परीक्षा चक्र')}
          </h2>
          <form
            className="grid grid-cols-2 md:grid-cols-6 gap-2.5 items-end"
            onSubmit={(e) => {
              e.preventDefault();
              createCycleMutation.mutate();
            }}
          >
            <VFInput label={t('Code', 'कोड')} value={cycleCode} onChange={(e) => setCycleCode(e.target.value)} placeholder="TERM-1" />
            <VFInput label={t('Exam Name', 'परीक्षा का नाम')} value={cycleName} onChange={(e) => setCycleName(e.target.value)} placeholder="Term 1 Exam" />
            <VFInput label={t('Term', 'सत्र')} value={cycleTerm} onChange={(e) => setCycleTerm(e.target.value)} />
            <VFInput label={t('Weight %', 'भारिता %')} type="number" value={cycleWeightage} onChange={(e) => setCycleWeightage(e.target.value)} />
            <VFDatePicker
              label={t('Start', 'आरंभ')}
              value={cycleStart}
              onChange={(e) => setCycleStart(e.target.value)}
            />
            <VFDatePicker
              label={t('End', 'समाप्ति')}
              value={cycleEnd}
              onChange={(e) => setCycleEnd(e.target.value)}
            />
            <div className="col-span-2 md:col-span-6 flex justify-end">
              <VFButton type="submit" size="sm" isLoading={createCycleMutation.isPending}>
                {t('Create Exam Cycle', 'परीक्षा बनाएं')}
              </VFButton>
            </div>
          </form>
        </VFCard>
      )}

      {/* Exam Cycles List */}
      <VFCard bodyClassName="p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <VFSearchBar
            size="sm"
            showShortcut={false}
            placeholder={t('Search exam by code, name, or term…', 'परीक्षा खोजें…')}
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            className="max-w-xs"
          />
          {cyclesQuery.data && cyclesQuery.data.length > 0 && (
            <span className="text-xs text-muted-foreground font-medium">
              {t('Select an exam below to enter subject marks', 'विषय अंक दर्ज करने के लिए नीचे से परीक्षा चुनें')}
            </span>
          )}
        </div>

        {cyclesQuery.isError ? (
          <VFButton size="sm" variant="outline" onClick={() => cyclesQuery.refetch()}>
            {t('Retry', 'पुनः प्रयास')}
          </VFButton>
        ) : cyclesQuery.isPending ? (
          <p className="text-sm text-muted-foreground py-2">{t('Loading exams…', 'लोड हो रहा है…')}</p>
        ) : !visibleCycles?.length ? (
          <VFEmptyState
            compact
            icon={<ClipboardEdit className="h-5 w-5" />}
            title={t('No exams scheduled', 'कोई परीक्षा निर्धारित नहीं है')}
            description={t(
              'Exams created by the school admin appear here for subject marks entry.',
              'स्कूल एडमिन द्वारा बनाई गई परीक्षाएँ अंक प्रविष्टि के लिए यहाँ दिखेंगी।',
            )}
          />
        ) : (
          <VFTable>
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell sticky={false}>{t('Code', 'कोड')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{t('Exam', 'परीक्षा')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{t('Term', 'सत्र')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{t('Dates', 'तिथियाँ')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{t('Status', 'स्थिति')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{t('Action', 'कार्य')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {visibleCycles.map((r) => {
                const active = r.id === selectedCycleId;
                return (
                  <VFTableRow key={r.id} className={active ? 'bg-orange-50/60' : undefined}>
                    <VFTableCell className="font-mono text-xs font-bold">{r.code}</VFTableCell>
                    <VFTableCell className="font-semibold text-sm">{r.name}</VFTableCell>
                    <VFTableCell className="text-xs">{r.term_label}</VFTableCell>
                    <VFTableCell className="font-mono text-xs">
                      {r.start_date} – {r.end_date}
                    </VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={r.is_marks_locked ? 'danger' : 'success'} className="text-[11px] min-h-[22px] px-2 rounded-[3px]">
                        {r.is_marks_locked ? t('Locked', 'लॉक') : t('Open', 'खुला')}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell>
                      <VFButton
                        size="sm"
                        variant={active ? 'primary' : 'outline'}
                        className="h-7 px-3 text-xs rounded-[4px]"
                        onClick={() => {
                          if (r.id === selectedCycleId) return;
                          unsavedGuard.confirmAction(() => setSelectedCycleId(r.id));
                        }}
                      >
                        {active
                          ? t('Selected', 'चयनित')
                          : r.is_marks_locked
                            ? t('View Marks', 'अंक देखें')
                            : t('Fill Marks', 'अंक भरें')}
                      </VFButton>
                    </VFTableCell>
                  </VFTableRow>
                );
              })}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      {/* Subject Marks Entry Sheet */}
      {currentCycle && (
        <VFCard bodyClassName="p-4 space-y-3.5">
          {/* Sheet Header */}
          <div className="flex items-center justify-between gap-3 flex-wrap pb-2.5 border-b border-border/70">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-bold text-sm text-foreground">
                  {currentCycle.name} ({currentCycle.code})
                </h2>
                <VFBadge variant={currentCycle.is_marks_locked ? 'danger' : 'success'} className="text-[10px] min-h-[22px] px-2 rounded-[3px]">
                  {currentCycle.is_marks_locked ? t('Locked (Read-only)', 'लॉक (केवल देखें)') : t('Open for Entry', 'प्रविष्टि के लिए खुला')}
                </VFBadge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {currentCycle.term_label} · {currentCycle.start_date} – {currentCycle.end_date} · {currentCycle.weightage_pct}%
              </p>
            </div>

            {!isTeacher && (
              <div className="flex items-center gap-2 shrink-0">
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px]"
                  leftIcon={currentCycle.is_marks_locked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  onClick={() => setConfirmLockOpen(true)}
                >
                  {currentCycle.is_marks_locked ? t('Unlock Marks', 'अंक अनलॉक करें') : t('Lock Marks', 'अंक लॉक करें')}
                </VFButton>
                <VFButton
                  size="sm"
                  variant="primary"
                  className="h-8 rounded-[4px]"
                  isLoading={publishMutation.isPending}
                  onClick={() => publishMutation.mutate()}
                >
                  {t('Publish Results', 'परिणाम प्रकाशित करें')}
                </VFButton>
              </div>
            )}
          </div>

          {/* Class, Subject & Max Marks Controls */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <VFSelect
              label={isTeacher ? t('Your Class', 'आपकी कक्षा') : t('Class / Section', 'कक्षा / वर्ग')}
              value={selectedClass}
              onChange={(e) => {
                const next = String(e.target.value);
                if (next === selectedClass) return;
                unsavedGuard.confirmAction(() => setSelectedClass(next));
              }}
              placeholder={t('Select class', 'कक्षा चुनें')}
              options={classOptions}
            />
            {subjectOptions.length > 0 ? (
              <VFSelect
                label={isTeacher ? t('Your Subject', 'आपका विषय') : t('Subject', 'विषय')}
                value={selectedSubject}
                onChange={(e) => {
                  const next = String(e.target.value);
                  if (next === selectedSubject) return;
                  unsavedGuard.confirmAction(() => setSelectedSubject(next));
                }}
                placeholder={t('Select subject', 'विषय चुनें')}
                options={subjectOptions}
              />
            ) : (
              <VFInput
                label={t('Subject', 'विषय')}
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                placeholder="e.g. Mathematics"
              />
            )}
            <VFInput
              label={t('Max Theory', 'लिखित पूर्णांक')}
              type="number"
              min="0"
              disabled={currentCycle.is_marks_locked}
              value={maxTheory}
              onChange={(e) => setMaxTheory(e.target.value)}
            />
            <VFInput
              label={t('Max Practical', 'प्रयोगात्मक पूर्णांक')}
              type="number"
              min="0"
              disabled={currentCycle.is_marks_locked}
              value={maxPractical}
              onChange={(e) => setMaxPractical(e.target.value)}
            />
            <div className="flex items-center justify-between gap-2 h-9 px-3 rounded-[4px] border border-border bg-slate-50 text-xs">
              <span className="text-muted-foreground font-semibold">{t('Total Max', 'कुल पूर्णांक')}</span>
              <span className="font-mono font-bold text-foreground">{maxTotalNum}</span>
            </div>
          </div>

          {/* Student Roster Marks Grid */}
          {studentsQuery.isPending || marksQuery.isPending ? (
            <p className="text-sm text-muted-foreground py-4">{t('Loading student list…', 'विद्यार्थी सूची लोड हो रही है…')}</p>
          ) : !selectedClass ? (
            <VFEmptyState
              compact
              icon={<ClipboardEdit className="h-5 w-5" />}
              title={t('Select a class', 'कक्षा चुनें')}
              description={t('Pick one of your assigned classes to fill marks.', 'अंक भरने के लिए अपनी कक्षा चुनें।')}
            />
          ) : classStudents.length === 0 ? (
            <VFEmptyState
              compact
              icon={<ClipboardEdit className="h-5 w-5" />}
              title={t('No students found in this class', 'इस कक्षा में कोई विद्यार्थी नहीं मिला')}
              description={t(
                `No students are currently mapped to Class ${selectedClass}.`,
                `कक्षा ${selectedClass} में अभी कोई विद्यार्थी दर्ज नहीं है।`,
              )}
            />
          ) : (
            <>
              <VFTable>
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell sticky={false}>{t('Roll / Adm', 'रोल / प्रवेश')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false}>{t('Student Name', 'विद्यार्थी का नाम')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false} className="text-center">{`${t('Theory', 'लिखित')} (/${maxThNum})`}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false} className="text-center">{`${t('Practical', 'प्रयोगात्मक')} (/${maxPrNum})`}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false} className="text-center">{t('Total', 'कुल')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false} className="text-center">{t('Grade', 'ग्रेड')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false} className="text-center">{t('Absent', 'अनुपस्थित')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false}>{t('Remarks', 'टिप्पणी')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {classStudents.map((stu, rowIdx) => {
                    const entry = draftMarks[stu.admission_number] || {
                      theory: '',
                      practical: '',
                      isAbsent: false,
                      remarks: '',
                    };
                    const thVal = entry.isAbsent ? 0 : Number(entry.theory || 0);
                    const prVal = entry.isAbsent ? 0 : Number(entry.practical || 0);
                    const hasAny = entry.isAbsent || entry.theory !== '' || entry.practical !== '';
                    const totalVal = thVal + prVal;
                    const failThreshold = maxTotalNum * 0.33;
                    const isFailing = !entry.isAbsent && hasAny && totalVal < failThreshold;
                    const gradeVal = hasAny ? computeGradeFromBands(totalVal, maxTotalNum, entry.isAbsent, gradeBands) : '—';
                    const isInvalid =
                      !entry.isAbsent &&
                      ((entry.theory !== '' && (thVal < 0 || thVal > maxThNum)) ||
                        (entry.practical !== '' && (prVal < 0 || prVal > maxPrNum)));

                    const handleMarkKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, col: 'th' | 'pr') => {
                      if (e.key === 'ArrowDown' || e.key === 'Enter') {
                        e.preventDefault();
                        const next = document.querySelector<HTMLInputElement>(`input[data-mark-cell="${col}-${rowIdx + 1}"]`);
                        next?.focus();
                        next?.select();
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        const prev = document.querySelector<HTMLInputElement>(`input[data-mark-cell="${col}-${rowIdx - 1}"]`);
                        prev?.focus();
                        prev?.select();
                      } else if (e.key === 'ArrowRight' && col === 'th') {
                        const pr = document.querySelector<HTMLInputElement>(`input[data-mark-cell="pr-${rowIdx}"]`);
                        if (pr) {
                          e.preventDefault();
                          pr.focus();
                          pr.select();
                        }
                      } else if (e.key === 'ArrowLeft' && col === 'pr') {
                        const th = document.querySelector<HTMLInputElement>(`input[data-mark-cell="th-${rowIdx}"]`);
                        if (th) {
                          e.preventDefault();
                          th.focus();
                          th.select();
                        }
                      }
                    };

                    return (
                      <VFTableRow key={stu.id} className={isInvalid ? 'bg-rose-50/70' : isFailing ? 'bg-rose-50/35' : undefined}>
                        <VFTableCell className="font-mono text-xs text-muted-foreground whitespace-nowrap">
                          {stu.roll_number || stu.admission_number}
                        </VFTableCell>
                        <VFTableCell className="font-semibold text-sm text-foreground whitespace-nowrap">
                          {stu.full_name}
                        </VFTableCell>
                        <VFTableCell className="text-center">
                          <input
                            data-mark-cell={`th-${rowIdx}`}
                            type="number"
                            min={0}
                            max={maxThNum}
                            step={0.5}
                            disabled={currentCycle.is_marks_locked || entry.isAbsent}
                            value={entry.isAbsent ? '0' : entry.theory}
                            onChange={(e) => updateStudentMark(stu.admission_number, { theory: e.target.value })}
                            onKeyDown={(e) => handleMarkKeyDown(e, 'th')}
                            placeholder="—"
                            className={cn(
                              'h-8 w-20 rounded-[4px] border bg-white text-center font-mono text-xs font-bold focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50',
                              !entry.isAbsent && entry.theory !== '' && (thVal < 0 || thVal > maxThNum)
                                ? 'border-rose-500 text-rose-700'
                                : isFailing
                                  ? 'border-rose-300 text-rose-700'
                                  : 'border-border',
                            )}
                          />
                        </VFTableCell>
                        <VFTableCell className="text-center">
                          <input
                            data-mark-cell={`pr-${rowIdx}`}
                            type="number"
                            min={0}
                            max={maxPrNum}
                            step={0.5}
                            disabled={currentCycle.is_marks_locked || entry.isAbsent}
                            value={entry.isAbsent ? '0' : entry.practical}
                            onChange={(e) => updateStudentMark(stu.admission_number, { practical: e.target.value })}
                            onKeyDown={(e) => handleMarkKeyDown(e, 'pr')}
                            placeholder="—"
                            className={cn(
                              'h-8 w-20 rounded-[4px] border bg-white text-center font-mono text-xs font-bold focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50',
                              !entry.isAbsent && entry.practical !== '' && (prVal < 0 || prVal > maxPrNum)
                                ? 'border-rose-500 text-rose-700'
                                : isFailing
                                  ? 'border-rose-300 text-rose-700'
                                  : 'border-border',
                            )}
                          />
                        </VFTableCell>
                        <VFTableCell className={cn('text-center font-mono text-xs font-bold', isFailing && 'text-rose-700')}>
                          {entry.isAbsent ? 'AB' : hasAny ? `${totalVal}/${maxTotalNum}` : '—'}
                        </VFTableCell>
                        <VFTableCell className="text-center">
                          <VFBadge
                            variant={entry.isAbsent ? 'danger' : gradeVal === 'E' ? 'warning' : hasAny ? 'success' : 'default'}
                            className="text-[11px] min-h-[22px] px-2 rounded-[3px]"
                          >
                            {gradeVal}
                          </VFBadge>
                        </VFTableCell>
                        <VFTableCell className="text-center">
                          <VFCheckbox
                            label=""
                            aria-label={t('Mark absent', 'अनुपस्थित चिह्नित करें')}
                            disabled={currentCycle.is_marks_locked}
                            checked={entry.isAbsent}
                            onChange={(e) =>
                              updateStudentMark(stu.admission_number, {
                                isAbsent: e.target.checked,
                                theory: e.target.checked ? '0' : entry.theory,
                                practical: e.target.checked ? '0' : entry.practical,
                              })
                            }
                            className="accent-rose-600"
                          />
                        </VFTableCell>
                        <VFTableCell>
                          <input
                            type="text"
                            disabled={currentCycle.is_marks_locked}
                            value={entry.remarks}
                            onChange={(e) => updateStudentMark(stu.admission_number, { remarks: e.target.value })}
                            placeholder={t('Optional…', 'वैकल्पिक…')}
                            className="h-8 w-36 rounded-[4px] border border-border bg-white px-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50"
                          />
                        </VFTableCell>
                      </VFTableRow>
                    );
                  })}
                </VFTableBody>
              </VFTable>

              {!currentCycle.is_marks_locked && (
                <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-border/70">
                  <span className="text-xs text-muted-foreground font-medium">
                    {t(
                      `Filled: ${enteredCount} / ${classStudents.length} students`,
                      `भरे गए: ${enteredCount} / ${classStudents.length} विद्यार्थी`,
                    )}
                  </span>
                  <VFButton
                    size="sm"
                    className="h-8 rounded-[4px] font-bold"
                    leftIcon={<Save className="h-3.5 w-3.5" />}
                    disabled={enteredCount === 0 || !selectedSubject.trim() || saveMarksMutation.isPending}
                    onClick={() => setConfirmSaveOpen(true)}
                  >
                    {t(`Save Marks (${enteredCount})`, `अंक सहेजें (${enteredCount})`)}
                  </VFButton>
                </div>
              )}
            </>
          )}
        </VFCard>
      )}

      {/* Save Marks Confirm Modal */}
      <VFConfirmDialog
        isOpen={confirmSaveOpen}
        onClose={() => setConfirmSaveOpen(false)}
        onConfirm={() => saveMarksMutation.mutate()}
        title={t('Save Subject Marks?', 'विषय अंक सहेजें?')}
        description={
          currentCycle
            ? t(
                `Save ${selectedSubject} marks for ${enteredCount} student(s) in Class ${selectedClass} (${currentCycle.name})?`,
                `कक्षा ${selectedClass} के ${enteredCount} विद्यार्थी(यों) के ${selectedSubject} अंक (${currentCycle.name}) सहेजें?`,
              )
            : ''
        }
        confirmLabel={t('Save Marks', 'अंक सहेजें')}
        isLoading={saveMarksMutation.isPending}
      />

      {/* Lock / Unlock Confirm Modal */}
      <VFConfirmDialog
        isOpen={confirmLockOpen}
        onClose={() => setConfirmLockOpen(false)}
        onConfirm={() => lockMutation.mutate()}
        title={
          currentCycle?.is_marks_locked
            ? t('Unlock Exam Marks?', 'परीक्षा अंक अनलॉक करें?')
            : t('Lock Exam Marks?', 'परीक्षा अंक लॉक करें?')
        }
        description={
          currentCycle?.is_marks_locked
            ? t(
                `Allow teachers to edit marks again for "${currentCycle?.name}"?`,
                `"${currentCycle?.name}" के लिए शिक्षकों को फिर से अंक बदलने की अनुमति दें?`,
              )
            : t(
                `Lock marks for "${currentCycle?.name}"? Teachers will not be able to edit marks while locked.`,
                `"${currentCycle?.name}" के अंक लॉक करें? लॉक रहने पर अंक बदले नहीं जा सकेंगे।`,
              )
        }
        confirmLabel={currentCycle?.is_marks_locked ? t('Unlock', 'अनलॉक करें') : t('Lock', 'लॉक करें')}
        variant={currentCycle?.is_marks_locked ? 'primary' : 'danger'}
        isLoading={lockMutation.isPending}
      />

      <UnsavedChangesDialog guard={unsavedGuard} />
    </div>
  );
}
