import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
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
} from '@vidyafloww/ui';
import { escapeHtml } from '@vidyafloww/utils';
import {
  ArrowUpRight,
  Building2,
  Check,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Layers,
  Printer,
  RotateCcw,
  Upload,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { printHtmlViaIframe } from '../profile/types';
import { useTranslation } from '../../hooks/useTranslation';
import { downloadStoredDocument } from '../../lib/personProfiles';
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
}

interface AcademicSection {
  id: string;
  name: string;
  capacity?: number;
  student_count?: number;
}

interface AcademicClassRow {
  id: string;
  name: string;
  code?: string;
  numeric_order?: number;
  sections?: AcademicSection[];
}

interface AcademicSessionRow {
  id: string;
  name?: string;
  label?: string;
  is_current?: boolean;
}

// 1. Class & Section Management
export function StudentClassSectionView({ students }: { students: BasicStudentRow[] }) {
  const navigate = useNavigate();
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [search, setSearch] = React.useState('');

  const classesQuery = useQuery({
    queryKey: ['students-classes-sections'],
    queryFn: async () => {
      const res = await apiClient.get(API_ENDPOINTS.ACADEMICS.CLASSES);
      return extractApiList<AcademicClassRow>(res);
    },
  });

  const classes = classesQuery.data ?? [];
  const totalSections = classes.reduce((sum, c) => sum + (c.sections?.length ?? 0), 0);

  const countFor = (className: string, sectionName?: string) => {
    const clsNorm = className.replace(/^class\s*/i, '').trim().toLowerCase();
    return students.filter((s) => {
      const sCls = String(s.class || '').replace(/^class\s*/i, '').trim().toLowerCase();
      if (sCls !== clsNorm) return false;
      if (sectionName) return String(s.section || '').trim().toLowerCase() === sectionName.trim().toLowerCase();
      return true;
    }).length;
  };

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.sections ?? []).some((sec) => sec.name.toLowerCase().includes(q))
    );
  }, [classes, search]);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard title={hi ? 'कुल कक्षाएँ' : 'Total Classes'} value={String(classes.length)} accentColor="blue" icon={<Layers className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'कुल अनुभाग' : 'Total Sections'} value={String(totalSections)} accentColor="indigo" icon={<Building2 className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'नामांकित छात्र' : 'Enrolled Students'} value={String(students.length)} accentColor="emerald" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard
          title={hi ? 'औसत / अनुभाग' : 'Avg per Section'}
          value={totalSections > 0 ? String(Math.round(students.length / totalSections)) : '0'}
          accentColor="amber"
          icon={<GraduationCap className="h-[18px] w-[18px]" />}
        />
      </div>

      <VFPageToolbar>
        <VFSearchBar
          value={search}
          onChange={setSearch}
          onSearch={setSearch}
          placeholder={hi ? 'कक्षा या अनुभाग खोजें...' : 'Search class or section...'}
          className="w-60 sm:w-72"
        />
        <VFButton
          size="sm"
          variant="outline"
          leftIcon={<ExternalLink className="h-3.5 w-3.5" />}
          onClick={() => navigate({ to: '/academics' })}
        >
          {hi ? 'अकादमिक में संरचना संपादित करें' : 'Manage Structure in Academics'}
        </VFButton>
      </VFPageToolbar>

      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        {classesQuery.isPending ? (
          <div className="p-4">
            <VFLoadingTable rows={5} cols={4} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8">
            <VFEmptyState
              title={hi ? 'कोई कक्षा रिकॉर्ड नहीं मिला' : 'No classes found'}
              description={hi ? 'अकादमिक मॉड्यूल में कक्षाएँ व अनुभाग जोड़ें।' : 'Add classes and sections from the Academics workspace.'}
            />
          </div>
        ) : (
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell sticky>{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'अनुभाग (छात्र संख्या)' : 'Sections & Strength'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'कुल अनुभाग' : 'Sections'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'कुल छात्र' : 'Students'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {filtered.map((cls) => {
                const secs = cls.sections ?? [];
                const total = countFor(cls.name);
                return (
                  <VFTableRow key={cls.id}>
                    <VFTableCell className="font-bold text-slate-950">{cls.name}</VFTableCell>
                    <VFTableCell>
                      {secs.length === 0 ? (
                        <span className="text-xs text-slate-500">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {secs.map((sec) => (
                            <VFBadge key={sec.id} variant="outline" className="font-mono text-[11px]">
                              {sec.name}: {sec.student_count ?? countFor(cls.name, sec.name)}
                            </VFBadge>
                          ))}
                        </div>
                      )}
                    </VFTableCell>
                    <VFTableCell align="center" className="font-mono font-bold text-slate-800">{secs.length}</VFTableCell>
                    <VFTableCell align="center" className="font-mono font-bold text-emerald-800">{total}</VFTableCell>
                  </VFTableRow>
                );
              })}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>
    </div>
  );
}

// 2. Student Promotion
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

  const sessions = sessionsQuery.data ?? [];
  const classes = classesQuery.data ?? [];
  const targetClass = classes.find((c) => c.id === targetClassId);
  const availableSections = targetClass?.sections ?? [];

  const classOptions = React.useMemo(
    () => Array.from(new Set(students.map((s) => s.class).filter(Boolean))).sort(),
    [students]
  );

  const eligible = React.useMemo(
    () =>
      students.filter((s) => {
        if (String(s.status).toLowerCase() !== 'active') return false;
        if (sourceClass && s.class !== sourceClass) return false;
        return true;
      }),
    [students, sourceClass]
  );

  const toggleId = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const handlePromote = async () => {
    if (selectedIds.length === 0 || !targetSessionId || !targetClassId) {
      showErrorModal({
        title: hi ? 'जानकारी अधूरी है' : 'Missing Selection',
        description: hi
          ? 'कृपया कम से कम एक छात्र, लक्ष्य सत्र और लक्ष्य कक्षा चुनें।'
          : 'Select at least one student, a target academic session, and a target class.',
      });
      return;
    }

    const ok = await confirmAction({
      title: hi ? 'चयनित छात्रों को पदोन्नत करें?' : 'Promote Selected Students?',
      description: hi
        ? `${selectedIds.length} छात्र को नई कक्षा व सत्र में पदोन्नत किया जाएगा।`
        : `Promote ${selectedIds.length} student(s) into ${targetClass?.name || 'the selected class'}.`,
      confirmLabel: hi ? 'पदोन्नत करें' : 'Promote Students',
      cancelLabel: hi ? 'रद्द करें' : 'Cancel',
      variant: 'success',
      details: [
        { label: hi ? 'चयनित छात्र' : 'Students', value: String(selectedIds.length), mono: true },
        { label: hi ? 'लक्ष्य कक्षा' : 'Target Class', value: targetClass?.name || '—' },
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
          remarks: remarks.trim(),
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
        details: [{ label: hi ? 'सफल' : 'Promoted', value: String(succeeded), mono: true }],
      });
    } else {
      showErrorModal({
        title: hi ? 'आंशिक त्रुटि' : 'Promotion Partially Failed',
        description: `${succeeded} succeeded, ${failed} failed. Verify target session enrollments.`,
      });
    }
  };

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-3 overflow-hidden">
      <VFCard
        className="lg:col-span-2 min-h-0 flex flex-col"
        title={hi ? `सक्रिय छात्र (${eligible.length})` : `Active Students (${eligible.length})`}
        actions={
          <div className="w-36">
            <VFSelect
              size="sm"
              value={sourceClass}
              onChange={(e) => {
                setSourceClass(String(e.target.value));
                setSelectedIds([]);
              }}
              options={[
                { value: '', label: hi ? 'सभी कक्षाएँ' : 'All Classes' },
                ...classOptions.map((c) => ({ value: c, label: `Class ${c}` })),
              ]}
            />
          </div>
        }
        bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
      >
        {eligible.length === 0 ? (
          <div className="p-8">
            <VFEmptyState
              title={hi ? 'कोई सक्रिय छात्र नहीं' : 'No active students'}
              description={hi ? 'पदोन्नति हेतु दूसरी कक्षा चुनें।' : 'Try selecting another source class.'}
            />
          </div>
        ) : (
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell width="44px" align="center" sticky>
                  <input
                    type="checkbox"
                    aria-label="Select all eligible students"
                    checked={selectedIds.length === eligible.length && eligible.length > 0}
                    onChange={(e) => setSelectedIds(e.target.checked ? eligible.map((s) => s.id) : [])}
                    className="h-3.5 w-3.5 rounded-xs border-slate-500"
                  />
                </VFTableHeaderCell>
                <VFTableHeaderCell width="64px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'छात्र' : 'Student'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'वर्तमान कक्षा' : 'Current Class'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'रोल' : 'Roll'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {eligible.map((s) => (
                <VFTableRow key={s.id}>
                  <VFTableCell align="center">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(s.id)}
                      onChange={() => toggleId(s.id)}
                      className="h-3.5 w-3.5 rounded-xs border-slate-500"
                    />
                  </VFTableCell>
                  <VFTableCell align="center">
                    <VFPersonPhoto src={s.avatarUrl} name={s.name} size="sm" />
                  </VFTableCell>
                  <VFTableCell>
                    <p className="text-xs font-bold text-slate-950">{s.name}</p>
                    <p className="text-[11px] font-mono text-slate-600">{s.admNo}</p>
                  </VFTableCell>
                  <VFTableCell align="center" className="text-xs text-slate-800">
                    {s.class}{s.section ? `-${s.section}` : ''}
                  </VFTableCell>
                  <VFTableCell align="center" className="font-mono text-xs text-slate-800">{s.roll ?? '—'}</VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <VFCard
        className="lg:self-start"
        title={hi ? 'पदोन्नति लक्ष्य' : 'Target Enrollment'}
        bodyClassName="p-3 space-y-3"
      >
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
          isLoading={busy}
          leftIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
          onClick={() => void handlePromote()}
        >
          {hi ? `चयनित (${selectedIds.length}) पदोन्नत करें` : `Promote ${selectedIds.length} Selected`}
        </VFButton>
      </VFCard>
    </div>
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
              <VFTableHeaderCell sticky>{hi ? 'छात्र' : 'Student'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="right">{hi ? 'कार्रवाई' : 'Actions'}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {filtered.map((s) => {
              const st = String(s.status || '').toLowerCase();
              return (
                <VFTableRow key={s.id}>
                  <VFTableCell align="center">
                    <VFPersonPhoto src={s.avatarUrl} name={s.name} size="sm" />
                  </VFTableCell>
                  <VFTableCell>
                    <p className="text-xs font-bold text-slate-950">{s.name}</p>
                    <p className="text-[11px] font-mono text-slate-600">{s.admNo}</p>
                  </VFTableCell>
                  <VFTableCell align="center" className="text-xs text-slate-800">{s.class}{s.section ? `-${s.section}` : ''}</VFTableCell>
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

// 4. Student Documents
export function StudentDocumentsView({ students }: { students: BasicStudentRow[] }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [selectedStudentId, setSelectedStudentId] = React.useState(students[0]?.id || '');
  const [docTitle, setDocTitle] = React.useState('');
  const [docCategory, setDocCategory] = React.useState('Identity KYC');
  const [docConfidential, setDocConfidential] = React.useState(false);
  const [docFile, setDocFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);

  React.useEffect(() => {
    if (!selectedStudentId && students[0]?.id) setSelectedStudentId(students[0].id);
  }, [selectedStudentId, students]);

  const docsQuery = useQuery({
    queryKey: ['student-docs-hub', selectedStudentId],
    enabled: Boolean(selectedStudentId),
    queryFn: async () => extractApiList<any>(await apiClient.get(`/students/${selectedStudentId}/documents/`)),
  });

  const docs = docsQuery.data ?? [];
  const activeStudent = students.find((s) => s.id === selectedStudentId);

  const handleUpload = async () => {
    if (!selectedStudentId || !docFile) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', docFile);
      fd.append('title', docTitle.trim() || docFile.name);
      fd.append('document_category', docCategory);
      fd.append('is_confidential', String(docConfidential));
      await apiClient.post(`/students/${selectedStudentId}/documents/`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setDocTitle('');
      setDocFile(null);
      setDocConfidential(false);
      await docsQuery.refetch();
      showCompletionModal({
        title: hi ? 'दस्तावेज़ अपलोड हुआ' : 'Document Uploaded',
        description: hi ? 'छात्र दस्तावेज़ सफलतापूर्वक सुरक्षित किया गया।' : 'Saved to the student dossier.',
        details: [
          { label: hi ? 'छात्र' : 'Student', value: activeStudent?.name || '—' },
          { label: hi ? 'श्रेणी' : 'Category', value: docCategory },
        ],
      });
    } catch (err) {
      showErrorModal({
        title: hi ? 'अपलोड विफल' : 'Upload Failed',
        description: err instanceof Error ? err.message : 'Unable to upload document.',
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <VFPageToolbar>
        <div className="w-72 sm:w-80">
          <VFSelect
            size="sm"
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(String(e.target.value))}
            options={students.map((s) => ({ value: s.id, label: `${s.name} (${s.admNo})` }))}
          />
        </div>
        <VFBadge variant="outline" className="font-mono text-[11px]">
          {docs.length} {hi ? 'दस्तावेज़' : 'documents'}
        </VFBadge>
      </VFPageToolbar>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-3 overflow-hidden">
        <VFCard
          className="lg:col-span-2 min-h-0 flex flex-col"
          title={activeStudent ? `${activeStudent.name} — ${hi ? 'दस्तावेज़' : 'Documents'}` : hi ? 'दस्तावेज़' : 'Documents'}
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          {docsQuery.isPending ? (
            <div className="p-4">
              <VFLoadingTable rows={4} cols={3} />
            </div>
          ) : docs.length === 0 ? (
            <div className="p-8">
              <VFEmptyState
                icon={<FileText className="h-5 w-5" />}
                title={hi ? 'कोई दस्तावेज़ नहीं मिला' : 'No documents uploaded'}
                description={hi ? 'दाएँ फ़ॉर्म से छात्र दस्तावेज़ अपलोड करें।' : 'Upload KYC, birth certificate, or transfer documents from the panel.'}
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{hi ? 'शीर्षक' : 'Title'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'श्रेणी' : 'Category'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{hi ? 'डाउनलोड' : 'Action'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {docs.map((doc: any) => (
                  <VFTableRow key={doc.id}>
                    <VFTableCell className="font-bold text-slate-950">{doc.title || doc.original_filename}</VFTableCell>
                    <VFTableCell><VFBadge variant="outline">{doc.document_category || 'General'}</VFBadge></VFTableCell>
                    <VFTableCell align="right">
                      <VFButton
                        size="sm"
                        variant="outline"
                        leftIcon={<Download className="h-3.5 w-3.5" />}
                        onClick={() => void downloadStoredDocument(doc)}
                      >
                        {hi ? 'डाउनलोड' : 'Download'}
                      </VFButton>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>

        <VFCard className="lg:self-start" title={hi ? 'नया दस्तावेज़ अपलोड करें' : 'Upload Document'} bodyClassName="p-3 space-y-3">
          <VFInput label={hi ? 'दस्तावेज़ शीर्षक' : 'Document Title'} value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="e.g. Birth Certificate" />
          <VFSelect
            label={hi ? 'श्रेणी' : 'Category'}
            value={docCategory}
            onChange={(e) => setDocCategory(String(e.target.value))}
            options={[
              { value: 'Identity KYC', label: 'Identity KYC' },
              { value: 'Transfer Certificate', label: 'Transfer Certificate' },
              { value: 'Academic Record', label: 'Academic Record' },
              { value: 'Medical Record', label: 'Medical Record' },
              { value: 'Other', label: 'Other' },
            ]}
          />
          <input
            type="file"
            onChange={(e) => setDocFile(e.target.files?.[0] || null)}
            className="w-full text-xs text-slate-800 file:mr-2 file:py-1 file:px-2.5 file:rounded-[4px] file:border file:border-slate-900 file:bg-slate-800 file:text-white file:text-xs file:font-bold file:cursor-pointer"
          />
          <VFCheckbox
            label={hi ? 'गोपनीय दस्तावेज़ (केवल एडमिन)' : 'Confidential (Admin only)'}
            checked={docConfidential}
            onChange={(e) => setDocConfidential(e.target.checked)}
          />
          <VFButton
            className="w-full"
            disabled={!docFile || !selectedStudentId}
            isLoading={uploading}
            leftIcon={<Upload className="h-3.5 w-3.5" />}
            onClick={() => void handleUpload()}
          >
            {hi ? 'अपलोड करें' : 'Upload Document'}
          </VFButton>
        </VFCard>
      </div>
    </div>
  );
}

// 5. Student Reports
export function StudentReportsView({ students }: { students: BasicStudentRow[] }) {
  const { lang } = useTranslation();
  const { activeSession } = useGlobalStore();
  const hi = lang === 'hi';
  const [classFilter, setClassFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');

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

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard title={hi ? 'चयनित छात्र' : 'Matched Students'} value={String(filtered.length)} accentColor="blue" icon={<FileSpreadsheet className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय' : 'Active'} value={String(activeCount)} accentColor="emerald" icon={<Check className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'उत्तीर्ण' : 'Graduated'} value={String(graduatedCount)} accentColor="indigo" icon={<GraduationCap className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सत्र' : 'Session'} value={activeSession} accentColor="amber" icon={<Layers className="h-[18px] w-[18px]" />} />
      </div>

      <VFPageToolbar>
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
          <VFButton size="sm" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={handleExportCsv}>
            {hi ? 'CSV डाउनलोड' : 'Export CSV'}
          </VFButton>
        </div>
      </VFPageToolbar>

      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell width="64px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'छात्र नाम' : 'Student'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'अभिभावक' : 'Guardian'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {filtered.map((s) => (
              <VFTableRow key={s.id}>
                <VFTableCell align="center">
                  <VFPersonPhoto src={s.avatarUrl} name={s.name} size="sm" />
                </VFTableCell>
                <VFTableCell className="font-bold text-slate-950">{s.name}</VFTableCell>
                <VFTableCell className="font-mono text-xs text-slate-800">{s.admNo}</VFTableCell>
                <VFTableCell align="center" className="text-xs text-slate-800">{s.class}{s.section ? `-${s.section}` : ''}</VFTableCell>
                <VFTableCell className="text-xs text-slate-700">{s.guardian || '—'}</VFTableCell>
                <VFTableCell align="center">
                  <VFBadge variant={String(s.status).toLowerCase() === 'active' ? 'success' : String(s.status).toLowerCase() === 'withdrawn' ? 'danger' : 'outline'}>
                    {s.status}
                  </VFBadge>
                </VFTableCell>
              </VFTableRow>
            ))}
          </VFTableBody>
        </VFTable>
      </VFCard>
    </div>
  );
}
