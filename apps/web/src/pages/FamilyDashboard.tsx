import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { apiClient } from '@vidyafloww/api';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import {
  VFAvatar,
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFPageContainer,
  VFSearchBar,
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
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  BookOpenCheck,
  Bus,
  Cake,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  GraduationCap,
  Heart,
  Home,
  IdCard,
  IndianRupee,
  Layers,
  Lock,
  Megaphone,
  MessageSquare,
  PlaySquare,
  Printer,
  RefreshCw,
  Users,
  Video,
} from 'lucide-react';
import { toast } from 'sonner';
import { DiscussionBoardPanel } from '../components/academics/DiscussionBoardPanel';
import { FamilyExamSeatsPanel } from '../components/examinations/FamilyExamSeatsPanel';
import { TransportFamilyLivePanel } from '../components/transport/TransportFamilyLivePanel';
import { BookPdfReader, type ReaderBookItem } from '../components/library/BookPdfReader';
import { useTranslation } from '../hooks/useTranslation';
import { useOptionalViewParam } from '../lib/useOptionalViewParam';
import { useGlobalStore } from '../stores/globalStore';

type PortalView =
  | 'overview'
  | 'exams'
  | 'fees'
  | 'circulars'
  | 'transport'
  | 'library'
  | 'content'
  | 'birthdays'
  | 'discussions';

type ContentTagKind = 'all' | 'youtube' | 'blog' | 'video' | 'pdf';

interface PortalInvoice {
  id?: string;
  invoice_number: string;
  net_assessed_fee_inr?: string;
  paid_amount_inr?: string;
  due_amount_inr: string;
  status?: string;
}

interface PortalChild {
  id: string;
  admission_number?: string;
  full_name: string;
  avatar_url?: string;
  class_section: string;
  roll_number?: string;
  house_name?: string;
  attendance_pct: string | null;
  gpa: string | null;
  fee_status?: string | null;
  library_loans?: { title: string; due_date: string }[];
  transport?: { route: string; stop: string } | null;
  hostel?: { block: string; room: string } | null;
  recent_attendance: { date: string; status: string }[];
  invoices: PortalInvoice[];
  exam_marks: {
    examination_code?: string;
    examination_name?: string;
    subject_name: string;
    obtained_marks: string;
    max_marks: string;
    grade?: string;
  }[];
}

interface PortalLibraryBook {
  id: string;
  isbn_or_code: string;
  title: string;
  author: string;
  category: string;
  total_copies: number;
  available_copies: number;
}

interface PortalResource {
  id: string;
  title: string;
  subject: string;
  class_label: string;
  resource_type: string;
  file_url: string;
  uploaded_by: string;
  note_body: string;
  pdf_name: string;
  has_pdf: boolean;
  created_at: string;
}

interface PortalBirthday {
  full_name: string;
  class_section: string;
  month_day: string;
  days_away: number;
  is_today: boolean;
  avatar_url?: string;
}

interface GradingBand {
  grade: string;
  min_pct?: number;
  minPct?: number;
  max_pct?: number;
  maxPct?: number;
  points?: number;
  gpa?: number;
  remark?: string;
  description?: string;
}

interface Overview {
  school_name?: string;
  children: PortalChild[];
  homework: { id?: string; class_section: string; title: string; subject: string; due_date: string | null; status?: string }[];
  events: { id?: string; title: string; category?: string; start_date: string | null; venue?: string }[];
  circulars: { id?: string; title: string; audience?: string; message_body: string; created_at?: string }[];
  library_catalog?: PortalLibraryBook[];
  e_content?: PortalResource[];
  class_birthdays?: PortalBirthday[];
  grading_scale?: GradingBand[];
}

const DEFAULT_GRADING_BANDS: GradingBand[] = [
  { grade: 'A1', min_pct: 91, max_pct: 100, points: 10, remark: 'Outstanding' },
  { grade: 'A2', min_pct: 81, max_pct: 90, points: 9, remark: 'Excellent' },
  { grade: 'B1', min_pct: 71, max_pct: 80, points: 8, remark: 'Very Good' },
  { grade: 'B2', min_pct: 61, max_pct: 70, points: 7, remark: 'Good' },
  { grade: 'C1', min_pct: 51, max_pct: 60, points: 6, remark: 'Above Average' },
  { grade: 'C2', min_pct: 41, max_pct: 50, points: 5, remark: 'Average' },
  { grade: 'D', min_pct: 33, max_pct: 40, points: 4, remark: 'Marginal Pass' },
  { grade: 'E', min_pct: 0, max_pct: 32, points: 0, remark: 'Needs Improvement' },
];

function normalizeClassLabel(label: string | null | undefined): string {
  return (label ?? '').replace(/^class\s+/i, '').trim().toLowerCase();
}

function classMatches(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizeClassLabel(a);
  const nb = normalizeClassLabel(b);
  return Boolean(na && nb && na === nb);
}

function parseView(raw: string | null): PortalView {
  if (
    raw === 'exams' ||
    raw === 'fees' ||
    raw === 'circulars' ||
    raw === 'transport' ||
    raw === 'library' ||
    raw === 'content' ||
    raw === 'birthdays' ||
    raw === 'discussions'
  ) {
    return raw;
  }
  return 'overview';
}

function attendanceTone(status: string): 'success' | 'danger' | 'warning' | 'outline' {
  const s = status.toLowerCase();
  if (s === 'present' || s === 'p') return 'success';
  if (s === 'absent' || s === 'a') return 'danger';
  if (s === 'late' || s === 'half day' || s === 'l') return 'warning';
  return 'outline';
}

function childFeeTotals(c: PortalChild) {
  const due = (c.invoices ?? []).reduce((sum, inv) => sum + (Number(inv.due_amount_inr) || 0), 0);
  const assessed = (c.invoices ?? []).reduce(
    (sum, inv) => sum + (Number(inv.net_assessed_fee_inr ?? inv.due_amount_inr) || 0),
    0,
  );
  const paid = (c.invoices ?? []).reduce((sum, inv) => sum + (Number(inv.paid_amount_inr ?? 0) || 0), 0);
  return { due, assessed, paid };
}

function classifyContentKind(r: PortalResource): Exclude<ContentTagKind, 'all'> {
  const url = (r.file_url || '').toLowerCase();
  const type = (r.resource_type || '').toLowerCase();
  if (url.includes('youtube.com') || url.includes('youtu.be') || type.includes('youtube')) {
    return 'youtube';
  }
  if (type.includes('blog') || type.includes('article') || type.includes('link')) {
    return 'blog';
  }
  if (type.includes('video') || url.endsWith('.mp4') || url.endsWith('.webm')) {
    return 'video';
  }
  return 'pdf';
}

function SectionHeader({
  icon,
  title,
  right,
}: {
  icon?: React.ReactNode;
  title: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="px-3 py-2 border-b border-border bg-slate-100/90 flex items-center justify-between gap-2">
      <h2 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2 min-w-0 truncate">
        {icon}
        <span className="truncate">{title}</span>
      </h2>
      {right}
    </div>
  );
}

export function FamilyDashboard() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const router = useRouter({ warn: false }) as {
    navigate?: (opts: { to: never; search?: never }) => void;
  } | null;
  const { view: urlView, setView } = useOptionalViewParam();
  const activeView = parseView(urlView);

  const membership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const isParent = getEffectiveRoles(membership, memberships).includes(ROLES.PARENT);
  const activeBranchId = useGlobalStore((s) => s.activeBranchId);

  const [selectedChildId, setSelectedChildId] = useState<string>('all');
  const [examSubTab, setExamSubTab] = useState<'marks' | 'grading' | 'hall-ticket'>('marks');
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryCategory, setLibraryCategory] = useState('all');
  const [readerBook, setReaderBook] = useState<ReaderBookItem | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [contentKindFilter, setContentKindFilter] = useState<ContentTagKind>('all');
  const [contentSearch, setContentSearch] = useState('');
  const [wishedNames, setWishedNames] = useState<string[]>([]);
  // 3-step Hall Ticket / Admit Card workflow state (student id -> confirmed step)
  const [hallTicketStep, setHallTicketStep] = useState<Record<string, 1 | 2 | 3>>({});
  const [hallTicketDeclared, setHallTicketDeclared] = useState<Record<string, boolean>>({});
  // E-Content consumption tracker persisted safely per school + student
  const [consumedMap, setConsumedMap] = useState<Record<string, Record<string, string>>>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('af:econtent:consumed:v1') : null;
      return raw ? (JSON.parse(raw) as Record<string, Record<string, string>>) : {};
    } catch {
      return {};
    }
  });
  const markContentConsumed = (studentId: string | undefined, resourceId: string, forceToggle = false) => {
    if (!studentId) return;
    setConsumedMap((prev) => {
      const forKid = { ...(prev[studentId] ?? {}) };
      if (forceToggle && forKid[resourceId]) {
        delete forKid[resourceId];
      } else {
        forKid[resourceId] = new Date().toISOString();
      }
      const next = { ...prev, [studentId]: forKid };
      try {
        window.localStorage.setItem('af:econtent:consumed:v1', JSON.stringify(next));
      } catch {
        // Ignore storage quota issues.
      }
      return next;
    });
  };

  const { data, isError, refetch, isFetching } = useQuery({
    queryKey: ['family-overview', membership?.id, membership?.school_id, activeBranchId],
    enabled: Boolean(membership?.school_id),
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<{ data: Overview }>('/api/v1/portal/overview/', {
        signal,
      });
      return response.data.data;
    },
  });

  const allChildren = data?.children ?? [];
  const hasMultipleChildren = isParent && allChildren.length > 1;
  const isAllMode = hasMultipleChildren && selectedChildId === 'all';
  const focusedChild = isAllMode
    ? undefined
    : allChildren.find((item) => item.id === selectedChildId) ?? allChildren[0];
  const scopeChildren = isAllMode ? allChildren : focusedChild ? [focusedChild] : [];

  const currency = new Intl.NumberFormat(hi ? 'hi-IN' : 'en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  });
  const formatDate = (value: string | null | undefined) => {
    if (!value) return '—';
    const d = value.includes('T') ? new Date(value) : new Date(value + 'T00:00:00');
    return Number.isNaN(d.getTime())
      ? value
      : d.toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { dateStyle: 'medium' });
  };

  const go = (to: string, search?: Record<string, string>) => {
    if (to === '/' && search?.view) {
      setView('/', search.view);
      return;
    }
    if (to === '/' && !search) {
      setView('/', 'overview');
      return;
    }
    router?.navigate?.({ to: to as never, search: search as never });
  };

  const scopeHomework = (data?.homework ?? []).filter((hw) =>
    scopeChildren.some((c) => classMatches(hw.class_section, c.class_section)),
  );
  const findChildNamesForClass = (classLabel: string) =>
    allChildren.filter((c) => classMatches(c.class_section, classLabel)).map((c) => c.full_name.split(' ')[0]);

  const totalFeeDue = scopeChildren.reduce((sum, c) => sum + childFeeTotals(c).due, 0);
  const totalFeeAssessed = scopeChildren.reduce((sum, c) => sum + childFeeTotals(c).assessed, 0);
  const totalFeePaid = scopeChildren.reduce((sum, c) => sum + childFeeTotals(c).paid, 0);
  const totalLoans = scopeChildren.reduce((sum, c) => sum + (c.library_loans?.length ?? 0), 0);

  const avgAttendance = (() => {
    const vals = scopeChildren
      .map((c) => (c.attendance_pct !== null && c.attendance_pct !== undefined ? Number(c.attendance_pct) : NaN))
      .filter((n) => !Number.isNaN(n));
    if (vals.length === 0) return null;
    return (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1).replace(/\.0$/, '');
  })();

  const quickTiles = [
    { label: tr('Live Bus', 'लाइव बस'), icon: Bus, view: 'transport' as PortalView, accent: 'text-amber-700 bg-amber-50 border-amber-200' },
    { label: tr('E-Library', 'ई-लाइब्रेरी'), icon: BookOpen, view: 'library' as PortalView, accent: 'text-blue-700 bg-blue-50 border-blue-200' },
    { label: tr('E-Content', 'ई-सामग्री'), icon: Layers, view: 'content' as PortalView, accent: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
    { label: tr('Birthdays', 'जन्मदिन'), icon: Cake, view: 'birthdays' as PortalView, accent: 'text-rose-700 bg-rose-50 border-rose-200' },
    { label: tr('Exams & Hall Ticket', 'परीक्षा व प्रवेश पत्र'), icon: GraduationCap, view: 'exams' as PortalView, accent: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
    { label: tr('Fees', 'फीस'), icon: IndianRupee, view: 'fees' as PortalView, accent: 'text-orange-700 bg-orange-50 border-orange-200' },
    { label: tr('Circulars', 'नोटिस'), icon: Megaphone, view: 'circulars' as PortalView, accent: 'text-cyan-700 bg-cyan-50 border-cyan-200' },
    { label: tr('Discussions', 'चर्चा मंच'), icon: MessageSquare, view: 'discussions' as PortalView, accent: 'text-purple-700 bg-purple-50 border-purple-200' },
  ];

  const todayIso = new Intl.DateTimeFormat('sv-SE').format(new Date());
  const filteredBooks = (data?.library_catalog ?? []).filter((b) => {
    const q = librarySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      b.category.toLowerCase().includes(q) ||
      b.isbn_or_code.toLowerCase().includes(q)
    );
  });

  const scopedContent = (data?.e_content ?? []).filter((r) => {
    if (isAllMode || !focusedChild) return true;
    const targetGrade = (normalizeClassLabel(focusedChild.class_section).match(/^\d+/) ?? [''])[0];
    return classMatches(r.class_label, focusedChild.class_section) || Boolean(targetGrade && r.class_label.includes(targetGrade));
  });

  // Group E-Content by Subject with YouTube / Blog / Video / PDF counts
  const subjectGroups = Array.from(
    scopedContent.reduce((acc, item) => {
      const key = item.subject || tr('General', 'सामान्य');
      const existing = acc.get(key) ?? { subject: key, items: [] as PortalResource[], youtube: 0, blog: 0, video: 0, pdf: 0 };
      const kind = classifyContentKind(item);
      existing.items.push(item);
      existing[kind] += 1;
      acc.set(key, existing);
      return acc;
    }, new Map<string, { subject: string; items: PortalResource[]; youtube: number; blog: number; video: number; pdf: number }>()).values(),
  ).sort((a, b) => a.subject.localeCompare(b.subject));

  const activeSubjectItems = (selectedSubject ? scopedContent.filter((r) => (r.subject || tr('General', 'सामान्य')) === selectedSubject) : scopedContent)
    .filter((r) => contentKindFilter === 'all' || classifyContentKind(r) === contentKindFilter)
    .filter((r) => {
      const q = contentSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.note_body.toLowerCase().includes(q) ||
        r.uploaded_by.toLowerCase().includes(q)
      );
    });

  const scopedBirthdays = (data?.class_birthdays ?? []).filter((b) =>
    isAllMode ? true : focusedChild ? classMatches(b.class_section, focusedChild.class_section) : true,
  );

  const flatInvoices = scopeChildren.flatMap((c) =>
    (c.invoices ?? []).map((inv) => ({ ...inv, childName: c.full_name, classSection: c.class_section })),
  );
  const flatMarks = scopeChildren.flatMap((c) =>
    (c.exam_marks ?? []).map((m) => ({ ...m, childName: c.full_name, classSection: c.class_section })),
  );
  const flatLoans = scopeChildren.flatMap((c) =>
    (c.library_loans ?? []).map((l) => ({ ...l, childName: c.full_name, classSection: c.class_section })),
  );

  const gradingBands: GradingBand[] =
    data?.grading_scale && data.grading_scale.length > 0 ? data.grading_scale : DEFAULT_GRADING_BANDS;

  const contentKindMeta: Record<Exclude<ContentTagKind, 'all'>, { label: string; icon: React.ReactNode; badgeClass: string }> = {
    youtube: {
      label: tr('YouTube Video', 'YouTube वीडियो'),
      icon: <PlaySquare className="h-4 w-4 text-rose-600" />,
      badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
    },
    blog: {
      label: tr('Blog / Article', 'ब्लॉग / लेख'),
      icon: <Globe className="h-4 w-4 text-emerald-700" />,
      badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    },
    video: {
      label: tr('Uploaded Video', 'अपलोड वीडियो'),
      icon: <Video className="h-4 w-4 text-blue-700" />,
      badgeClass: 'border-blue-200 bg-blue-50 text-blue-800',
    },
    pdf: {
      label: tr('Notes / PDF', 'नोट्स / PDF'),
      icon: <FileText className="h-4 w-4 text-indigo-700" />,
      badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-800',
    },
  };

  return (
    <VFPageContainer className="overflow-hidden">
      <div
        className={cn(
          'flex-1 min-h-0 pb-2',
          activeView === 'transport'
            ? 'flex flex-col gap-2.5 overflow-hidden'
            : 'overflow-y-auto no-scrollbar space-y-2.5',
        )}
      >
        {/* Prominent Multi-Child Switcher (shown ONLY when Parent has 2+ children in the same school) */}
        {hasMultipleChildren && (
          <div className="flex items-center justify-between gap-2 flex-wrap rounded-[4px] border border-border bg-slate-100/80 p-2">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setSelectedChildId('all')}
                className={cn(
                  'inline-flex items-center gap-2 px-3 py-1.5 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
                  isAllMode
                    ? 'bg-primary border-orange-800 text-white shadow-2xs'
                    : 'bg-card border-border text-foreground hover:border-primary/40',
                )}
              >
                <Users className="h-3.5 w-3.5" />
                {tr(`All Children (${allChildren.length})`, `सभी बच्चे (${allChildren.length})`)}
              </button>
              {allChildren.map((c) => {
                const isSelected = !isAllMode && focusedChild?.id === c.id;
                const feeDue = childFeeTotals(c).due;
                const attNum = c.attendance_pct !== null && c.attendance_pct !== undefined ? Number(c.attendance_pct) : null;
                const needsAttention = feeDue > 0 || (attNum !== null && attNum < 75);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedChildId(c.id)}
                    className={cn(
                      'inline-flex items-center gap-2 px-3 py-1.5 rounded-[4px] border text-xs transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-primary border-orange-800 text-white shadow-2xs'
                        : 'bg-card border-border text-foreground hover:border-primary/40',
                    )}
                  >
                    <span className="font-bold">{c.full_name}</span>
                    <span className={cn('text-[10.5px] font-mono', isSelected ? 'text-orange-100' : 'text-muted-foreground')}>
                      {c.class_section}
                    </span>
                    {needsAttention && (
                      <span
                        title={feeDue > 0 ? tr('Fees due', 'फीस बकाया') : tr('Low attendance', 'कम उपस्थिति')}
                        className={cn(
                          'h-2 w-2 rounded-full shrink-0',
                          attNum !== null && attNum < 75
                            ? isSelected ? 'bg-white' : 'bg-rose-500'
                            : isSelected ? 'bg-amber-200' : 'bg-amber-500',
                        )}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <VFButton
              size="sm"
              variant="outline"
              leftIcon={<RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />}
              disabled={isFetching || !membership?.school_id}
              onClick={() => void refetch()}
            >
              {tr('Refresh', 'रीफ़्रेश')}
            </VFButton>
          </div>
        )}

        {isError || !membership?.school_id ? (
          <VFCard className="border border-destructive/40" bodyClassName="p-3 space-y-3">
            <p role="alert" className="text-sm font-medium text-destructive">
              {tr('School records could not be loaded.', 'स्कूल रिकॉर्ड उपलब्ध नहीं हैं।')}
            </p>
            {membership?.school_id && (
              <VFButton size="sm" disabled={isFetching} onClick={() => void refetch()}>
                {tr('Retry', 'पुनः प्रयास करें')}
              </VFButton>
            )}
          </VFCard>
        ) : !data ? (
          <VFCard bodyClassName="p-3">
            <p role="status" className="text-sm text-muted-foreground">
              {tr('Loading records…', 'रिकॉर्ड लोड हो रहे हैं…')}
            </p>
          </VFCard>
        ) : allChildren.length === 0 ? (
          <VFCard bodyClassName="p-3">
            <VFEmptyState
              compact
              title={tr('No student linked', 'कोई विद्यार्थी जुड़ा नहीं है')}
              description={tr(
                'No student record is linked to this account yet. Please contact your school office.',
                'इस खाते से कोई विद्यार्थी नहीं जुड़ा है। स्कूल कार्यालय से संपर्क करें।',
              )}
            />
          </VFCard>
        ) : activeView === 'discussions' ? (
          <DiscussionBoardPanel compact />
        ) : activeView === 'exams' ? (
          /* EXAMS: Tabs for Marks, Grading System, and Printable Hall Ticket / Admit Card */
          <div className="space-y-2.5">
            <VFTabs
              variant="pills"
              activeTabId={examSubTab}
              onTabChange={(id) => setExamSubTab(id as 'marks' | 'grading' | 'hall-ticket')}
              items={[
                { id: 'marks', label: tr('Marks & Results', 'अंक व परिणाम'), icon: <Award className="h-3.5 w-3.5" /> },
                { id: 'grading', label: tr('Grading System', 'ग्रेडिंग प्रणाली'), icon: <GraduationCap className="h-3.5 w-3.5" /> },
                { id: 'hall-ticket', label: tr('Hall Ticket / Admit Card', 'प्रवेश पत्र / हॉल टिकट'), icon: <IdCard className="h-3.5 w-3.5" /> },
              ]}
            />

            {examSubTab === 'marks' ? (
              <>
                <VFCard bodyClassName="p-0">
                  <SectionHeader
                    icon={<Award className="h-4 w-4 text-primary" />}
                    title={tr('Published Exam Marks', 'प्रकाशित परीक्षा अंक')}
                    right={
                      !isAllMode && focusedChild ? (
                        <VFBadge variant="outline" className="font-mono text-[11px]">
                          GPA: {focusedChild.gpa ?? '—'}
                        </VFBadge>
                      ) : undefined
                    }
                  />
                  {flatMarks.length === 0 ? (
                    <div className="p-8">
                      <VFEmptyState
                        compact
                        title={tr('No published marks yet', 'अभी कोई प्रकाशित अंक नहीं हैं')}
                        description={tr('Results will appear here once your school publishes them.', 'स्कूल द्वारा परिणाम घोषित होने के बाद यहाँ दिखेंगे।')}
                      />
                    </div>
                  ) : (
                    <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                      <VFTableHead>
                        <VFTableRow>
                          {isAllMode && <VFTableHeaderCell>{tr('Child', 'बच्चा')}</VFTableHeaderCell>}
                          <VFTableHeaderCell>{tr('Subject', 'विषय')}</VFTableHeaderCell>
                          <VFTableHeaderCell>{tr('Examination', 'परीक्षा')}</VFTableHeaderCell>
                          <VFTableHeaderCell>{tr('Marks', 'अंक')}</VFTableHeaderCell>
                          <VFTableHeaderCell align="right">{tr('Grade', 'ग्रेड')}</VFTableHeaderCell>
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {flatMarks.map((m, idx) => {
                          const pct = Number(m.max_marks) > 0 ? Math.round((Number(m.obtained_marks) / Number(m.max_marks)) * 100) : 0;
                          return (
                            <VFTableRow key={idx}>
                              {isAllMode && (
                                <VFTableCell>
                                  <div className="font-bold text-xs text-foreground">{m.childName}</div>
                                  <div className="text-[10.5px] text-muted-foreground">{m.classSection}</div>
                                </VFTableCell>
                              )}
                              <VFTableCell className="font-bold text-foreground">{m.subject_name}</VFTableCell>
                              <VFTableCell className="text-xs text-muted-foreground">{m.examination_name || m.examination_code || '—'}</VFTableCell>
                              <VFTableCell>
                                <div className="flex items-center gap-2.5">
                                  <span className="font-mono text-xs font-bold">{m.obtained_marks} / {m.max_marks}</span>
                                  <div className="w-20 h-2 bg-slate-100 border border-border rounded-[3px] overflow-hidden">
                                    <div className={cn('h-full', pct >= 75 ? 'bg-emerald-600' : pct >= 40 ? 'bg-amber-500' : 'bg-rose-600')} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
                                  </div>
                                </div>
                              </VFTableCell>
                              <VFTableCell align="right">
                                <VFBadge variant={pct >= 75 ? 'success' : pct >= 40 ? 'warning' : 'danger'}>
                                  {m.grade || `${pct}%`}
                                </VFBadge>
                              </VFTableCell>
                            </VFTableRow>
                          );
                        })}
                      </VFTableBody>
                    </VFTable>
                  )}
                </VFCard>
                <FamilyExamSeatsPanel studentId={focusedChild?.id} />
              </>
            ) : examSubTab === 'grading' ? (
              <VFCard bodyClassName="p-0">
                <SectionHeader
                  icon={<GraduationCap className="h-4 w-4 text-primary" />}
                  title={tr('Official Grading System Scale', 'आधिकारिक ग्रेडिंग प्रणाली')}
                  right={
                    <VFBadge variant="outline" className="text-[10.5px]">
                      {data.grading_scale && data.grading_scale.length > 0
                        ? tr('School Scale', 'स्कूल स्केल')
                        : tr('Standard CBSE 8-Point Scale', 'मानक CBSE स्केल')}
                    </VFBadge>
                  }
                />
                <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell>{tr('Grade', 'ग्रेड')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Percentage Range', 'प्रतिशत सीमा')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Grade Point', 'ग्रेड पॉइंट')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="right">{tr('Remark', 'टिप्पणी')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {gradingBands.map((b, idx) => {
                      const min = b.min_pct ?? b.minPct ?? 0;
                      const max = b.max_pct ?? b.maxPct ?? 100;
                      const pts = b.points ?? b.gpa ?? '—';
                      return (
                        <VFTableRow key={`${b.grade}-${idx}`}>
                          <VFTableCell>
                            <VFBadge variant={min >= 71 ? 'success' : min >= 33 ? 'warning' : 'danger'} className="font-mono font-bold">
                              {b.grade}
                            </VFBadge>
                          </VFTableCell>
                          <VFTableCell className="font-mono text-xs">{min}% – {max}%</VFTableCell>
                          <VFTableCell className="font-mono text-xs font-bold">{pts}</VFTableCell>
                          <VFTableCell align="right" className="text-xs text-muted-foreground">
                            {b.remark || b.description || '—'}
                          </VFTableCell>
                        </VFTableRow>
                      );
                    })}
                  </VFTableBody>
                </VFTable>
              </VFCard>
            ) : (
              /* Hall Ticket / Admit Card — 3-Step Request Workflow with Fee Clearance Gate */
              <div className="space-y-2.5">
                {scopeChildren.map((c) => {
                  const fee = childFeeTotals(c);
                  const step = hallTicketStep[c.id] ?? 1;
                  const declared = Boolean(hallTicketDeclared[c.id]);
                  const feeCleared = fee.due <= 0;
                  return (
                    <VFCard key={c.id} bodyClassName="p-0" className="border border-slate-300">
                      <SectionHeader
                        icon={<IdCard className="h-4 w-4 text-primary" />}
                        title={
                          scopeChildren.length > 1
                            ? `${tr('Hall Ticket Request', 'प्रवेश पत्र आवेदन')} · ${c.full_name}`
                            : tr('Hall Ticket / Admit Card Request', 'परीक्षा प्रवेश पत्र / हॉल टिकट आवेदन')
                        }
                        right={
                          <div className="flex items-center gap-1.5 text-[10.5px] font-bold">
                            {[1, 2, 3].map((n) => (
                              <span
                                key={n}
                                className={cn(
                                  'px-2 py-0.5 rounded-[3px] border',
                                  step === n
                                    ? 'bg-primary text-white border-orange-800'
                                    : step > n
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                      : 'bg-white text-muted-foreground border-border',
                                )}
                              >
                                {tr(`Step ${n}`, `चरण ${n}`)}
                              </span>
                            ))}
                          </div>
                        }
                      />

                      {step === 1 && (
                        <div className="p-3 space-y-2.5">
                          <p className="text-xs text-muted-foreground">
                            {tr(
                              'Step 1: Verify your student details below before proceeding to the fee clearance check.',
                              'चरण 1: शुल्क जाँच से पहले नीचे दिए गए विद्यार्थी विवरण की पुष्टि करें।',
                            )}
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                            <div className="rounded-[4px] border border-border bg-muted/20 p-2">
                              <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Name', 'नाम')}</div>
                              <div className="font-bold text-foreground truncate">{c.full_name}</div>
                            </div>
                            <div className="rounded-[4px] border border-border bg-muted/20 p-2">
                              <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Adm No.', 'प्रवेश क्र.')}</div>
                              <div className="font-mono font-bold text-foreground">{c.admission_number || '—'}</div>
                            </div>
                            <div className="rounded-[4px] border border-border bg-muted/20 p-2">
                              <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Class', 'कक्षा')}</div>
                              <div className="font-bold text-foreground">{c.class_section}</div>
                            </div>
                            <div className="rounded-[4px] border border-border bg-muted/20 p-2">
                              <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Roll No.', 'रोल नंबर')}</div>
                              <div className="font-mono font-bold text-foreground">{c.roll_number || '—'}</div>
                            </div>
                          </div>
                          <label className="flex items-start gap-2 text-xs text-foreground cursor-pointer rounded-[4px] border border-border bg-slate-50 p-2.5">
                            <input
                              type="checkbox"
                              checked={declared}
                              onChange={(e) =>
                                setHallTicketDeclared((prev) => ({ ...prev, [c.id]: e.target.checked }))
                              }
                              className="mt-0.5"
                            />
                            <span>
                              {tr(
                                'I confirm the student name, class, and roll number above are correct for the examination admit card.',
                                'मैं पुष्टि करता हूँ कि ऊपर दिया गया नाम, कक्षा और रोल नंबर परीक्षा प्रवेश पत्र के लिए सही है।',
                              )}
                            </span>
                          </label>
                          <div className="flex justify-end">
                            <VFButton
                              size="sm"
                              disabled={!declared}
                              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                              onClick={() => setHallTicketStep((prev) => ({ ...prev, [c.id]: 2 }))}
                            >
                              {tr('Check Fee Clearance', 'शुल्क स्थिति जाँचें')}
                            </VFButton>
                          </div>
                        </div>
                      )}

                      {step === 2 && (
                        <div className="p-3 space-y-2.5">
                          <div
                            className={cn(
                              'rounded-[4px] border p-3 flex items-start gap-3',
                              feeCleared
                                ? 'border-emerald-300 bg-emerald-50'
                                : 'border-amber-300 bg-amber-50',
                            )}
                          >
                            {feeCleared ? (
                              <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
                            ) : (
                              <Lock className="h-5 w-5 text-amber-800 shrink-0 mt-0.5" />
                            )}
                            <div className="space-y-1 text-xs">
                              <div className="font-black text-foreground">
                                {feeCleared
                                  ? tr('Fee Clearance Verified — Ready to Generate Admit Card', 'शुल्क चुकता — प्रवेश पत्र तैयार है')
                                  : tr('Fee Clearance Required Before Admit Card Release', 'प्रवेश पत्र से पहले शुल्क भुगतान आवश्यक है')}
                              </div>
                              <p className="text-muted-foreground">
                                {feeCleared
                                  ? tr(
                                      'No pending fee balance was found for this student. You may proceed to view and print the hall ticket.',
                                      'इस विद्यार्थी का कोई शुल्क बकाया नहीं है। आप प्रवेश पत्र डाउनलोड कर सकते हैं।',
                                    )
                                  : tr(
                                      `Pending fee balance: ${currency.format(fee.due)}. Your school requires exam fee clearance before downloading the hall ticket. Clear dues at the fee counter or contact the school office.`,
                                      `बकाया शुल्क: ${currency.format(fee.due)}। प्रवेश पत्र डाउनलोड करने के लिए पहले शुल्क जमा करें।`,
                                    )}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <VFButton
                              size="sm"
                              variant="outline"
                              leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                              onClick={() => setHallTicketStep((prev) => ({ ...prev, [c.id]: 1 }))}
                            >
                              {tr('Back', 'पीछे')}
                            </VFButton>
                            {feeCleared ? (
                              <VFButton
                                size="sm"
                                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                                onClick={() => setHallTicketStep((prev) => ({ ...prev, [c.id]: 3 }))}
                              >
                                {tr('Generate Hall Ticket', 'प्रवेश पत्र बनाएँ')}
                              </VFButton>
                            ) : (
                              <VFButton
                                size="sm"
                                variant="primary"
                                onClick={() => go('/', { view: 'fees' })}
                              >
                                {tr('View Fees & Dues', 'फीस व बकाया देखें')}
                              </VFButton>
                            )}
                          </div>
                        </div>
                      )}

                      {step === 3 && (
                        <div className="p-3 space-y-2.5 bg-white">
                          <div className="flex items-start justify-between gap-2.5 border-b border-border pb-2 flex-wrap">
                            <div className="flex items-center gap-2.5">
                              <VFAvatar src={c.avatar_url || undefined} alt={c.full_name} fallback={c.full_name} size="lg" />
                              <div className="space-y-0.5">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-primary">
                                  {data.school_name || tr('School Examination Cell', 'परीक्षा विभाग')}
                                </div>
                                <h3 className="text-base font-black text-foreground">{c.full_name}</h3>
                                <p className="text-xs text-muted-foreground font-mono">
                                  {tr('Adm No.', 'प्रवेश क्र.')}: {c.admission_number || '—'} · {c.class_section}
                                  {c.roll_number ? ` · ${tr('Roll', 'रोल')}: ${c.roll_number}` : ''}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <VFBadge variant="success" className="text-[10.5px]">
                                {tr('Fee Cleared · Eligible', 'मान्य प्रवेश पत्र')}
                              </VFBadge>
                              <VFButton
                                size="sm"
                                variant="primary"
                                leftIcon={<Printer className="h-3.5 w-3.5" />}
                                onClick={() => window.print()}
                              >
                                {tr('Print / Save PDF', 'प्रिंट / PDF सेव करें')}
                              </VFButton>
                            </div>
                          </div>

                          <FamilyExamSeatsPanel studentId={c.id} />

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-border text-[11px] text-muted-foreground">
                            <div className="space-y-1">
                              <div className="font-bold text-foreground uppercase tracking-wider text-[10.5px]">
                                {tr('Instructions for Candidates', 'परीक्षार्थियों के लिए निर्देश')}
                              </div>
                              <p>• {tr('Carry this admit card and school ID card to the exam hall.', 'यह प्रवेश पत्र व स्कूल ID कार्ड साथ लाएँ।')}</p>
                              <p>• {tr('Report at least 20 minutes before exam start time.', 'परीक्षा शुरू होने से 20 मिनट पहले पहुँचें।')}</p>
                              <p>• {tr('Electronic gadgets and smartwatches are not allowed.', 'इलेक्ट्रॉनिक उपकरण व स्मार्टवॉच प्रतिबंधित हैं।')}</p>
                            </div>
                            <div className="flex items-end justify-end">
                              <div className="border-t border-slate-400 pt-1 px-6 text-center text-[11px] font-bold text-foreground">
                                {tr('Principal / Controller of Examinations', 'प्राचार्य / परीक्षा नियंत्रक')}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </VFCard>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeView === 'fees' ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <VFStatCard title={isAllMode ? tr('Combined Assessed', 'कुल संयुक्त शुल्क') : tr('Total Assessed', 'कुल शुल्क')} value={currency.format(totalFeeAssessed)} icon={<IndianRupee className="h-4 w-4" />} accentColor="blue" />
              <VFStatCard title={tr('Total Paid', 'भुगतान राशि')} value={currency.format(totalFeePaid)} icon={<CalendarCheck className="h-4 w-4" />} accentColor="emerald" />
              <VFStatCard title={isAllMode ? tr('Total Balance Due', 'कुल बकाया राशि') : tr('Balance Due', 'बकाया राशि')} value={currency.format(totalFeeDue)} icon={<IndianRupee className="h-4 w-4" />} accentColor="amber" />
            </div>

            {isAllMode && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {allChildren.map((c) => {
                  const totals = childFeeTotals(c);
                  return (
                    <VFCard key={c.id} bodyClassName="p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-foreground truncate">{c.full_name}</div>
                        <div className="text-[11px] text-muted-foreground">{c.class_section}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={cn('font-mono text-sm font-black', totals.due > 0 ? 'text-amber-700' : 'text-emerald-700')}>
                          {currency.format(totals.due)}
                        </div>
                        <div className="text-[10.5px] text-muted-foreground">
                          {totals.due > 0 ? tr('Due', 'बकाया') : tr('Cleared', 'चुकता')}
                        </div>
                      </div>
                    </VFCard>
                  );
                })}
              </div>
            )}

            <VFCard bodyClassName="p-0">
              <SectionHeader
                icon={<IndianRupee className="h-4 w-4 text-primary" />}
                title={isAllMode ? tr('All Children Fee Invoices', 'सभी बच्चों के फीस बिल') : tr('Fee Invoices', 'फीस बिल')}
                right={
                  <span className="text-[11px] text-muted-foreground hidden sm:inline">
                    {tr('Contact school office for receipts', 'रसीद के लिए कार्यालय से संपर्क करें')}
                  </span>
                }
              />
              {flatInvoices.length === 0 ? (
                <div className="p-8">
                  <VFEmptyState compact title={tr('No fee invoices', 'कोई फीस बिल नहीं है')} description={tr('No fee invoices are posted yet.', 'अभी कोई बिल उपलब्ध नहीं है।')} />
                </div>
              ) : (
                <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                  <VFTableHead>
                    <VFTableRow>
                      {isAllMode && <VFTableHeaderCell>{tr('Child', 'बच्चा')}</VFTableHeaderCell>}
                      <VFTableHeaderCell>{tr('Invoice #', 'बिल नंबर')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Assessed', 'कुल')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Paid', 'भुगतान')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Due', 'बकाया')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="right">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {flatInvoices.map((inv, idx) => {
                      const due = Number(inv.due_amount_inr) || 0;
                      return (
                        <VFTableRow key={`${inv.invoice_number}-${idx}`}>
                          {isAllMode && (
                            <VFTableCell>
                              <div className="font-bold text-xs text-foreground">{inv.childName}</div>
                              <div className="text-[10.5px] text-muted-foreground">{inv.classSection}</div>
                            </VFTableCell>
                          )}
                          <VFTableCell className="font-mono text-xs font-bold">{inv.invoice_number}</VFTableCell>
                          <VFTableCell className="font-mono text-xs">{currency.format(Number(inv.net_assessed_fee_inr ?? inv.due_amount_inr) || 0)}</VFTableCell>
                          <VFTableCell className="font-mono text-xs text-emerald-700">{currency.format(Number(inv.paid_amount_inr ?? 0) || 0)}</VFTableCell>
                          <VFTableCell className={cn('font-mono text-xs font-bold', due > 0 ? 'text-amber-700' : 'text-emerald-700')}>
                            {currency.format(due)}
                          </VFTableCell>
                          <VFTableCell align="right">
                            <VFBadge variant={due === 0 ? 'success' : 'warning'}>
                              {inv.status || (due === 0 ? tr('Paid', 'भुगतान हुआ') : tr('Pending', 'बकाया'))}
                            </VFBadge>
                          </VFTableCell>
                        </VFTableRow>
                      );
                    })}
                  </VFTableBody>
                </VFTable>
              )}
            </VFCard>
          </div>
        ) : activeView === 'circulars' ? (
          <div className="space-y-3">
            {(data.circulars ?? []).length === 0 ? (
              <VFCard bodyClassName="p-8">
                <VFEmptyState compact title={tr('No circulars yet', 'अभी कोई नोटिस नहीं है')} description={tr('School announcements will appear here.', 'स्कूल की ओर से जारी सूचनाएँ यहाँ दिखाई देंगी।')} />
              </VFCard>
            ) : (
              data.circulars.map((c, idx) => (
                <VFCard key={c.id ?? idx} bodyClassName="p-0 overflow-hidden">
                  <SectionHeader
                    icon={<Megaphone className="h-3.5 w-3.5 text-primary shrink-0" />}
                    title={c.title}
                    right={
                      <div className="flex items-center gap-1.5 shrink-0">
                        {c.audience && <VFBadge variant="outline">{c.audience}</VFBadge>}
                        {c.created_at && <span className="text-[11px] font-mono text-muted-foreground">{formatDate(c.created_at)}</span>}
                      </div>
                    }
                  />
                  <p className="p-3 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">{c.message_body}</p>
                </VFCard>
              ))
            )}
          </div>
        ) : activeView === 'transport' ? (
          <div className="flex-1 min-h-0 flex flex-col gap-2.5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 shrink-0">
              {scopeChildren.map((c) => (
                <VFCard key={c.id} bodyClassName="p-0 overflow-hidden">
                  <SectionHeader
                    icon={<Bus className="h-3.5 w-3.5 text-amber-700" />}
                    title={c.full_name}
                    right={<VFBadge variant="outline" className="text-[10.5px]">{c.class_section}</VFBadge>}
                  />
                  <div className="p-3 space-y-2.5">
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-[4px] border border-amber-200 bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                        <Bus className="h-4 w-4" />
                      </div>
                      <div className="text-xs space-y-0.5">
                        <div className="font-bold text-foreground">
                          {c.transport ? c.transport.route : tr('No bus pass assigned', 'कोई बस पास आवंटित नहीं')}
                        </div>
                        {c.transport && (
                          <div className="text-muted-foreground">{tr('Assigned Stop', 'आवंटित स्टॉप')}: {c.transport.stop}</div>
                        )}
                      </div>
                    </div>
                    {c.hostel && (
                      <div className="pt-2 border-t border-border/70 flex items-center gap-2 text-xs text-muted-foreground">
                        <Home className="h-3.5 w-3.5 text-blue-700" />
                        <span>{c.hostel.block} · {tr('Room', 'कमरा')} {c.hostel.room}</span>
                      </div>
                    )}
                  </div>
                </VFCard>
              ))}
            </div>
            <TransportFamilyLivePanel
              scope={`${membership?.id ?? ''}:${membership?.school_id ?? ''}:${activeBranchId ?? ''}:${focusedChild?.id ?? 'all'}`}
            />
          </div>
        ) : activeView === 'library' ? (
          <div className="space-y-2.5">
            <VFCard bodyClassName="p-0">
              <SectionHeader
                icon={<BookOpen className="h-4 w-4 text-primary" />}
                title={isAllMode ? tr('Borrowed Books (All Children)', 'उधार ली गई पुस्तकें') : tr('My Borrowed Books', 'उधार ली गई पुस्तकें')}
                right={<VFBadge variant="outline" className="font-mono text-[11px]">{flatLoans.length}</VFBadge>}
              />
              {flatLoans.length === 0 ? (
                <div className="p-6 text-xs text-muted-foreground">
                  {tr('No books are checked out right now.', 'अभी कोई पुस्तक जारी नहीं है।')}
                </div>
              ) : (
                <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                  <VFTableHead>
                    <VFTableRow>
                      {isAllMode && <VFTableHeaderCell>{tr('Child', 'बच्चा')}</VFTableHeaderCell>}
                      <VFTableHeaderCell>{tr('Book Title', 'पुस्तक')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Due Date', 'वापसी तिथि')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="right">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {flatLoans.map((loan, idx) => {
                      const overdue = loan.due_date < todayIso;
                      return (
                        <VFTableRow key={idx}>
                          {isAllMode && (
                            <VFTableCell>
                              <div className="font-bold text-xs text-foreground">{loan.childName}</div>
                              <div className="text-[10.5px] text-muted-foreground">{loan.classSection}</div>
                            </VFTableCell>
                          )}
                          <VFTableCell className="font-bold text-foreground">{loan.title}</VFTableCell>
                          <VFTableCell className="font-mono text-xs">{formatDate(loan.due_date)}</VFTableCell>
                          <VFTableCell align="right">
                            <VFBadge variant={overdue ? 'danger' : 'warning'}>
                              {overdue ? tr('Overdue', 'वापसी लंबित') : tr('On Loan', 'उधार पर')}
                            </VFBadge>
                          </VFTableCell>
                        </VFTableRow>
                      );
                    })}
                  </VFTableBody>
                </VFTable>
              )}
            </VFCard>

            <VFCard bodyClassName="p-0 overflow-hidden">
              <SectionHeader
                icon={<BookOpenCheck className="h-4 w-4 text-primary" />}
                title={tr('E-Library Shelf', 'ई-लाइब्रेरी संग्रह')}
                right={
                  <VFSearchBar
                    size="sm"
                    showShortcut={false}
                    value={librarySearch}
                    onChange={setLibrarySearch}
                    onSearch={setLibrarySearch}
                    placeholder={tr('Search title, author…', 'पुस्तक या लेखक खोजें…')}
                    className="w-56"
                  />
                }
              />
              <div className="p-3 space-y-2.5">
                {(() => {
                  const categories = Array.from(new Set((data.library_catalog ?? []).map((b) => b.category).filter(Boolean)));
                  const shelfBooks = filteredBooks.filter((b) => libraryCategory === 'all' || b.category === libraryCategory);
                  return (
                    <>
                      {categories.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <VFButton size="sm" className="h-7 text-xs" variant={libraryCategory === 'all' ? 'primary' : 'outline'} onClick={() => setLibraryCategory('all')}>
                            {tr('All Categories', 'सभी श्रेणियाँ')}
                          </VFButton>
                          {categories.map((cat) => (
                            <VFButton key={cat} size="sm" className="h-7 text-xs" variant={libraryCategory === cat ? 'primary' : 'outline'} onClick={() => setLibraryCategory(cat)}>
                              {cat}
                            </VFButton>
                          ))}
                        </div>
                      )}
                      {shelfBooks.length === 0 ? (
                        <div className="p-6 text-center text-xs text-muted-foreground">
                          {tr('No books match your search.', 'कोई पुस्तक नहीं मिली।')}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                          {shelfBooks.map((book) => (
                            <div
                              key={book.id}
                              className="group rounded-[4px] border border-border bg-white overflow-hidden flex flex-col hover:border-primary/50 hover:shadow-md transition-all"
                            >
                              <div className="h-24 bg-slate-800 text-white p-3 flex flex-col justify-between relative overflow-hidden">
                                <div className="absolute inset-y-0 left-0 w-1.5 bg-primary" />
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 pl-2 truncate">
                                  {book.category}
                                </span>
                                <h3 className="text-xs font-black leading-snug line-clamp-2 pl-2">
                                  {book.title}
                                </h3>
                              </div>
                              <div className="p-3 flex flex-col flex-1 gap-2">
                                <div className="min-w-0">
                                  <div className="text-[11px] font-semibold text-foreground truncate">{book.author}</div>
                                  <div className="text-[10px] font-mono text-muted-foreground">{book.isbn_or_code}</div>
                                </div>
                                <div className="mt-auto pt-2 border-t border-border/70 flex items-center justify-between gap-2">
                                  <VFBadge variant={book.available_copies > 0 ? 'success' : 'danger'} className="text-[10px]">
                                    {book.available_copies}/{book.total_copies}
                                  </VFBadge>
                                  <VFButton
                                    size="sm"
                                    variant="primary"
                                    className="h-7 px-2.5 text-xs"
                                    leftIcon={<BookOpen className="h-3 w-3" />}
                                    onClick={() =>
                                      setReaderBook({
                                        title: book.title,
                                        author: book.author,
                                        category: book.category,
                                        code: book.isbn_or_code,
                                      })
                                    }
                                  >
                                    {tr('Read Book', 'पढ़ें')}
                                  </VFButton>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </VFCard>
          </div>
        ) : activeView === 'content' ? (
          /* E-CONTENT: Parent Consumption Summary + Subjects Grid -> YouTube/Blogs/Videos/PDFs */
          <div className="space-y-2.5">
            {isParent && scopedContent.length > 0 && (() => {
              const targetId = focusedChild?.id ?? allChildren[0]?.id;
              const doneDict = targetId ? consumedMap[targetId] ?? {} : {};
              const completedCount = scopedContent.filter((r) => Boolean(doneDict[r.id])).length;
              const pct = Math.round((completedCount / scopedContent.length) * 100);
              return (
                <VFCard bodyClassName="p-0 overflow-hidden">
                  <SectionHeader
                    icon={<CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />}
                    title={tr('E-Content Consumption Progress', 'ई-सामग्री अध्ययन प्रगति')}
                    right={
                      <VFBadge variant={pct >= 70 ? 'success' : 'warning'} className="font-mono text-[10.5px]">
                        {completedCount} / {scopedContent.length} ({pct}%)
                      </VFBadge>
                    }
                  />
                  <div className="p-3 space-y-2">
                    <div className="h-2 w-full rounded-[3px] bg-slate-100 border border-border overflow-hidden">
                      <div className="h-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {tr(
                        'Tracks study notes, videos, and blogs opened or marked complete in this portal.',
                        'यहाँ दिखाया जाता है कि आपके बच्चे ने कितने नोट्स, वीडियो और ब्लॉग देखे या पूरे किए हैं।',
                      )}
                    </p>
                  </div>
                </VFCard>
              );
            })()}
            {!selectedSubject ? (
              subjectGroups.length === 0 ? (
                <VFCard bodyClassName="p-8">
                  <VFEmptyState
                    compact
                    title={tr('No subjects published yet', 'अभी कोई विषय सामग्री नहीं है')}
                    description={tr('Teachers can tag YouTube videos, blogs, uploaded videos, and notes for your class.', 'शिक्षकों द्वारा जोड़े गए वीडियो, ब्लॉग व नोट्स यहाँ दिखेंगे।')}
                  />
                </VFCard>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {subjectGroups.map((group) => (
                    <button
                      key={group.subject}
                      type="button"
                      onClick={() => {
                        setSelectedSubject(group.subject);
                        setContentKindFilter('all');
                        setContentSearch('');
                      }}
                      className="text-left cursor-pointer"
                    >
                      <VFCard className="h-full hover:border-primary/50 transition-colors" bodyClassName="p-0 overflow-hidden">
                        <SectionHeader
                          icon={<Layers className="h-3.5 w-3.5 text-primary" />}
                          title={group.subject}
                          right={<VFBadge variant="outline" className="font-mono text-[10.5px]">{group.items.length}</VFBadge>}
                        />
                        <div className="p-3 flex flex-wrap gap-1.5">
                          {group.youtube > 0 && (
                            <VFBadge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700 text-[10.5px] gap-1">
                              <PlaySquare className="h-3 w-3" /> {group.youtube} {tr('YouTube', 'YouTube')}
                            </VFBadge>
                          )}
                          {group.blog > 0 && (
                            <VFBadge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800 text-[10.5px] gap-1">
                              <Globe className="h-3 w-3" /> {group.blog} {tr('Blogs', 'ब्लॉग')}
                            </VFBadge>
                          )}
                          {group.video > 0 && (
                            <VFBadge variant="outline" className="border-blue-200 bg-blue-50 text-blue-800 text-[10.5px] gap-1">
                              <Video className="h-3 w-3" /> {group.video} {tr('Videos', 'वीडियो')}
                            </VFBadge>
                          )}
                          {group.pdf > 0 && (
                            <VFBadge variant="outline" className="border-indigo-200 bg-indigo-50 text-indigo-800 text-[10.5px] gap-1">
                              <FileText className="h-3 w-3" /> {group.pdf} {tr('Notes/PDF', 'नोट्स')}
                            </VFBadge>
                          )}
                        </div>
                      </VFCard>
                    </button>
                  ))}
                </div>
              )
            ) : (
              <>
                <div className="flex items-center justify-between gap-2.5 flex-wrap rounded-[4px] border border-border bg-slate-100/80 px-3 py-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <VFButton
                      size="sm"
                      variant="outline"
                      leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                      onClick={() => setSelectedSubject(null)}
                    >
                      {tr('Subjects', 'विषय')}
                    </VFButton>
                    <span className="text-sm font-black text-foreground">{selectedSubject}</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(
                      [
                        ['all', tr('All', 'सभी')],
                        ['youtube', tr('YouTube', 'YouTube')],
                        ['blog', tr('Blogs', 'ब्लॉग')],
                        ['video', tr('Videos', 'वीडियो')],
                        ['pdf', tr('PDFs/Notes', 'नोट्स')],
                      ] as const
                    ).map(([kind, label]) => (
                      <VFButton
                        key={kind}
                        size="sm"
                        className="h-7 px-2.5 text-xs"
                        variant={contentKindFilter === kind ? 'primary' : 'outline'}
                        onClick={() => setContentKindFilter(kind)}
                      >
                        {label}
                      </VFButton>
                    ))}
                    <VFSearchBar
                      size="sm"
                      showShortcut={false}
                      value={contentSearch}
                      onChange={setContentSearch}
                      onSearch={setContentSearch}
                      placeholder={tr('Search…', 'खोजें…')}
                      className="w-44"
                    />
                  </div>
                </div>

                {activeSubjectItems.length === 0 ? (
                  <VFCard bodyClassName="p-8">
                    <VFEmptyState compact title={tr('No items in this filter', 'कोई सामग्री नहीं मिली')} description={tr('Try another content type or search query.', 'दूसरा फ़िल्टर आज़माएँ।')} />
                  </VFCard>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                    {activeSubjectItems.map((res) => {
                      const kind = classifyContentKind(res);
                      const meta = contentKindMeta[kind];
                      const activeKidId = focusedChild?.id ?? allChildren[0]?.id;
                      const isDone = Boolean(activeKidId && consumedMap[activeKidId]?.[res.id]);
                      return (
                        <VFCard key={res.id} bodyClassName="p-0 flex flex-col h-full overflow-hidden">
                          <SectionHeader
                            icon={meta.icon}
                            title={res.title}
                            right={<VFBadge variant="outline" className={cn('shrink-0 text-[10px]', meta.badgeClass)}>{meta.label}</VFBadge>}
                          />
                          <div className="p-3 flex flex-col flex-1 gap-2.5">
                            <p className="text-[11px] font-medium text-muted-foreground">{res.class_label} · {res.uploaded_by}</p>
                            {res.note_body && (
                              <p className="text-xs text-slate-700 line-clamp-3 leading-relaxed flex-1">{res.note_body}</p>
                            )}
                            <div className="pt-2 border-t border-border/70 flex items-center justify-between gap-2 mt-auto flex-wrap">
                              <button
                                type="button"
                                onClick={() => markContentConsumed(activeKidId, res.id, true)}
                                className={cn(
                                  'inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer',
                                  isDone ? 'text-emerald-700' : 'text-muted-foreground hover:text-foreground',
                                )}
                              >
                                <CheckCircle2 className={cn('h-3.5 w-3.5', isDone && 'fill-emerald-100')} />
                                {isDone ? tr('Completed', 'पूर्ण') : tr('Mark done', 'पूर्ण करें')}
                              </button>
                              <div className="flex items-center gap-2">
                                {kind === 'pdf' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      markContentConsumed(activeKidId, res.id);
                                      setReaderBook({
                                        title: res.title,
                                        author: res.uploaded_by,
                                        category: `${res.subject} · ${res.resource_type}`,
                                        pdfUrl: res.file_url || undefined,
                                        summary: res.note_body,
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
                                  >
                                    <BookOpen className="h-3 w-3" />
                                    {tr('Read PDF', 'PDF पढ़ें')}
                                  </button>
                                )}
                                {kind !== 'pdf' && res.file_url && (
                                  <a
                                    href={res.file_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => markContentConsumed(activeKidId, res.id)}
                                    className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                                  >
                                    {kind === 'youtube' ? tr('Watch Video', 'वीडियो देखें') : kind === 'blog' ? tr('Read Blog', 'लेख पढ़ें') : tr('Open', 'खोलें')}
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        </VFCard>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        ) : activeView === 'birthdays' ? (
          /* CLASS BIRTHDAYS: Student images + Birthday Wish cards */
          scopedBirthdays.length === 0 ? (
            <VFCard bodyClassName="p-8">
              <VFEmptyState
                compact
                title={tr('No upcoming class birthdays', 'अगले 30 दिनों में कोई जन्मदिन नहीं')}
                description={tr('Classmates celebrating birthdays in the next 30 days will appear here.', 'अगले 30 दिनों में सहपाठियों के जन्मदिन यहाँ दिखेंगे।')}
              />
            </VFCard>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {scopedBirthdays.map((b, idx) => {
                const firstName = b.full_name.split(' ')[0];
                const wished = wishedNames.includes(b.full_name);
                return (
                  <VFCard
                    key={`${b.full_name}-${idx}`}
                    className={cn(b.is_today && 'border-amber-400 bg-amber-50/30')}
                    bodyClassName="p-0 overflow-hidden"
                  >
                    <SectionHeader
                      icon={<Cake className={cn('h-3.5 w-3.5', b.is_today ? 'text-amber-700' : 'text-rose-600')} />}
                      title={b.is_today ? tr(`Happy Birthday, ${firstName}!`, `जन्मदिन मुबारक, ${firstName}!`) : b.month_day}
                      right={
                        <VFBadge variant={b.is_today ? 'warning' : 'outline'} className="text-[10px]">
                          {b.is_today ? tr('Today!', 'आज!') : tr(`In ${b.days_away}d`, `${b.days_away} दिन में`)}
                        </VFBadge>
                      }
                    />
                    <div className="p-3 flex items-center gap-2.5">
                      <VFAvatar src={b.avatar_url || undefined} alt={b.full_name} fallback={b.full_name} size="lg" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-sm font-black text-foreground truncate">{b.full_name}</div>
                        <div className="text-[11px] text-muted-foreground">{b.class_section} · {b.month_day}</div>
                        <p className="text-[11px] text-slate-600 leading-snug">
                          {tr(
                            `Wishing ${firstName} a joyful year of learning and success!`,
                            `${firstName} को जन्मदिन की हार्दिक शुभकामनाएँ!`,
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="px-3 py-2 border-t border-border/70 bg-muted/20 flex justify-end">
                      <VFButton
                        size="sm"
                        variant={wished ? 'outline' : 'primary'}
                        disabled={wished}
                        leftIcon={<Heart className={cn('h-3.5 w-3.5', wished && 'fill-rose-500 text-rose-500')} />}
                        onClick={() => {
                          setWishedNames((prev) => [...prev, b.full_name]);
                          toast.success(tr(`Birthday wish sent for ${firstName}!`, `${firstName} को शुभकामना भेजी गई!`));
                        }}
                      >
                        {wished ? tr('Wish Sent', 'शुभकामना भेजी') : tr('Send Wish', 'शुभकामना दें')}
                      </VFButton>
                    </div>
                  </VFCard>
                );
              })}
            </div>
          )
        ) : isAllMode ? (
          /* MULTI-CHILD PARENT FAMILY OVERVIEW */
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button type="button" onClick={() => go('/attendance', { view: 'family' })} className="text-left cursor-pointer">
                <VFStatCard title={tr('Avg Attendance', 'औसत उपस्थिति')} value={avgAttendance !== null ? `${avgAttendance}%` : '—'} icon={<CalendarCheck className="h-4 w-4" />} accentColor="emerald" />
              </button>
              <button type="button" onClick={() => go('/', { view: 'fees' })} className="text-left cursor-pointer">
                <VFStatCard title={tr('Total Fees Due', 'कुल बकाया शुल्क')} value={currency.format(totalFeeDue)} icon={<IndianRupee className="h-4 w-4" />} accentColor="amber" />
              </button>
              <button type="button" onClick={() => go('/homework', { view: 'review' })} className="text-left cursor-pointer">
                <VFStatCard title={tr('Active Homework', 'कुल गृहकार्य')} value={scopeHomework.length} icon={<BookOpenCheck className="h-4 w-4" />} accentColor="purple" />
              </button>
              <button type="button" onClick={() => go('/', { view: 'library' })} className="text-left cursor-pointer">
                <VFStatCard title={tr('Children Enrolled', 'नामांकित बच्चे')} value={allChildren.length} description={`${totalLoans} ${tr('library books', 'पुस्तकें')}`} icon={<Users className="h-4 w-4" />} accentColor="blue" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {allChildren.map((c) => {
                const fee = childFeeTotals(c);
                const hwCount = (data.homework ?? []).filter((hw) => classMatches(hw.class_section, c.class_section)).length;
                const latestAtt = c.recent_attendance[0];
                const attPctNum = c.attendance_pct !== null && c.attendance_pct !== undefined ? Number(c.attendance_pct) : null;
                return (
                  <VFCard key={c.id} bodyClassName="p-0 overflow-hidden">
                    <SectionHeader
                      icon={<GraduationCap className="h-3.5 w-3.5 text-primary" />}
                      title={c.full_name}
                      right={latestAtt ? <VFBadge variant={attendanceTone(latestAtt.status)} className="text-[10px]">{latestAtt.status} · {formatDate(latestAtt.date)}</VFBadge> : undefined}
                    />
                    <div className="p-3 space-y-3">
                      <div className="flex items-center gap-3">
                        <VFAvatar src={c.avatar_url || undefined} alt={c.full_name} fallback={c.full_name} size="md" />
                        <div className="text-xs text-muted-foreground">
                          <div className="font-bold text-foreground">{c.class_section}</div>
                          <div>{[c.roll_number ? `Roll ${c.roll_number}` : '', c.house_name || ''].filter(Boolean).join(' · ') || c.admission_number}</div>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground font-medium">{tr('Attendance', 'उपस्थिति')}</span>
                          <span className="font-mono font-bold text-foreground">{attPctNum !== null ? `${c.attendance_pct}%` : '—'}</span>
                        </div>
                        <div className="h-2 w-full rounded-[3px] bg-slate-100 border border-border overflow-hidden">
                          <div
                            className={cn('h-full', attPctNum === null ? 'bg-slate-300' : attPctNum >= 85 ? 'bg-emerald-600' : attPctNum >= 75 ? 'bg-amber-500' : 'bg-rose-600')}
                            style={{ width: `${attPctNum !== null ? Math.min(100, Math.max(0, attPctNum)) : 0}%` }}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-[4px] border border-border bg-muted/20 p-2">
                          <div className="text-[10px] font-bold uppercase text-muted-foreground">GPA</div>
                          <div className="text-sm font-black font-mono text-foreground">{c.gpa ?? '—'}</div>
                        </div>
                        <div className="rounded-[4px] border border-border bg-muted/20 p-2">
                          <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Fees Due', 'बकाया')}</div>
                          <div className={cn('text-sm font-black font-mono', fee.due > 0 ? 'text-amber-700' : 'text-emerald-700')}>{currency.format(fee.due)}</div>
                        </div>
                        <div className="rounded-[4px] border border-border bg-muted/20 p-2">
                          <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Homework', 'गृहकार्य')}</div>
                          <div className="text-sm font-black font-mono text-foreground">{hwCount}</div>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-border flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <VFButton size="sm" variant="outline" onClick={() => { setSelectedChildId(c.id); go('/', { view: 'fees' }); }}>{tr('Fees', 'फीस')}</VFButton>
                          <VFButton size="sm" variant="outline" onClick={() => { setSelectedChildId(c.id); go('/', { view: 'exams' }); }}>{tr('Exams', 'परीक्षा')}</VFButton>
                        </div>
                        <VFButton size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />} onClick={() => setSelectedChildId(c.id)}>
                          {tr('Open Profile', 'पूरा देखें')}
                        </VFButton>
                      </div>
                    </div>
                  </VFCard>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
              <div className="lg:col-span-7 space-y-2.5">
                <VFCard bodyClassName="p-0 overflow-hidden">
                  <SectionHeader
                    icon={<Megaphone className="h-3.5 w-3.5 text-primary" />}
                    title={tr('Family Circulars & Notices', 'स्कूल नोटिस व परिपत्र')}
                    right={
                      <button
                        type="button"
                        onClick={() => go('/', { view: 'circulars' })}
                        className="text-[11px] font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        {tr('View all', 'सब देखें')}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    }
                  />
                  {(data.circulars ?? []).length === 0 ? (
                    <div className="p-6 text-xs text-muted-foreground">
                      {tr('No circulars published right now.', 'अभी कोई नोटिस प्रकाशित नहीं है।')}
                    </div>
                  ) : (
                    <div className="divide-y divide-border">
                      {data.circulars.slice(0, 4).map((c, idx) => (
                        <div key={c.id ?? idx} className="px-3 py-2 space-y-1 hover:bg-muted/20">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-foreground truncate">{c.title}</span>
                            {c.created_at && (
                              <span className="text-[10.5px] font-mono text-muted-foreground shrink-0">
                                {formatDate(c.created_at)}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground line-clamp-2">{c.message_body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </VFCard>

                {(data.events ?? []).length > 0 && (
                  <VFCard bodyClassName="p-0 overflow-hidden">
                    <SectionHeader
                      icon={<Calendar className="h-3.5 w-3.5 text-primary" />}
                      title={tr('Upcoming School Events', 'आगामी स्कूल कार्यक्रम')}
                      right={
                        <button
                          type="button"
                          onClick={() => go('/timetable', { view: 'calendar' })}
                          className="text-[11px] font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          {tr('Calendar', 'कैलेंडर')}
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      }
                    />
                    <div className="divide-y divide-border">
                      {data.events.slice(0, 3).map((ev, idx) => (
                        <div key={ev.id ?? idx} className="px-3 py-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-foreground truncate">{ev.title}</span>
                          <span className="text-[11px] font-mono text-muted-foreground shrink-0">{formatDate(ev.start_date)}</span>
                        </div>
                      ))}
                    </div>
                  </VFCard>
                )}
              </div>

              <div className="lg:col-span-5 space-y-2.5">
                <VFCard bodyClassName="p-0 overflow-hidden">
                  <SectionHeader
                    icon={<Layers className="h-3.5 w-3.5 text-primary" />}
                    title={tr('Quick Access', 'त्वरित पहुँच')}
                  />
                  <div className="p-3 grid grid-cols-2 gap-2.5">
                    {quickTiles.map((tile) => {
                      const Icon = tile.icon;
                      return (
                        <button
                          key={tile.view}
                          type="button"
                          onClick={() => go('/', { view: tile.view })}
                          className="flex items-center gap-2.5 p-2.5 rounded-[4px] border border-border bg-card hover:bg-muted/40 hover:border-primary/40 transition-colors text-left cursor-pointer"
                        >
                          <div className={cn('h-8 w-8 rounded-[4px] border flex items-center justify-center shrink-0', tile.accent)}>
                            <Icon className="h-4 w-4" />
                          </div>
                          <span className="text-xs font-bold text-foreground truncate">{tile.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </VFCard>
              </div>
            </div>
          </>
        ) : focusedChild ? (
          /* SINGLE STUDENT / CHILD OVERVIEW — 4 STAT CARDS + SHADED HEADERS + STUDENT INFO SECTION */
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button type="button" onClick={() => go('/attendance', { view: 'family' })} className="text-left cursor-pointer">
                <VFStatCard
                  title={tr('Attendance', 'उपस्थिति')}
                  value={focusedChild.attendance_pct !== null && focusedChild.attendance_pct !== undefined ? `${focusedChild.attendance_pct}%` : '—'}
                  icon={<CalendarCheck className="h-4 w-4" />}
                  accentColor="emerald"
                />
              </button>
              <button type="button" onClick={() => go('/', { view: 'exams' })} className="text-left cursor-pointer">
                <VFStatCard
                  title={tr('Academic GPA', 'ग्रेड औसत')}
                  value={focusedChild.gpa ?? '—'}
                  icon={<GraduationCap className="h-4 w-4" />}
                  accentColor="blue"
                />
              </button>
              <button type="button" onClick={() => go('/', { view: 'fees' })} className="text-left cursor-pointer">
                <VFStatCard
                  title={tr('Fees Due', 'बकाया शुल्क')}
                  value={currency.format(totalFeeDue)}
                  icon={<IndianRupee className="h-4 w-4" />}
                  accentColor="amber"
                />
              </button>
              <button type="button" onClick={() => go('/homework', { view: 'review' })} className="text-left cursor-pointer">
                <VFStatCard
                  title={tr('Homework', 'गृहकार्य')}
                  value={scopeHomework.length}
                  icon={<BookOpenCheck className="h-4 w-4" />}
                  accentColor="purple"
                />
              </button>
            </div>

            {isParent && focusedChild.recent_attendance.length > 0 && (
              <VFCard bodyClassName="px-3 py-2 flex items-center justify-between gap-3 flex-wrap">
                <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <CalendarCheck className="h-4 w-4 text-emerald-700" />
                  {tr('Recent Attendance', 'हाल की उपस्थिति')}
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {focusedChild.recent_attendance.slice(0, 7).map((a, idx) => (
                    <VFBadge key={`${a.date}-${idx}`} variant={attendanceTone(a.status)} className="font-mono text-[10.5px]">
                      {new Date(a.date + 'T00:00:00').toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { day: '2-digit', month: 'short' })} · {a.status}
                    </VFBadge>
                  ))}
                </div>
              </VFCard>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
              {/* Left Column */}
              <div className="lg:col-span-7 space-y-2.5">
                <VFCard bodyClassName="p-0 overflow-hidden">
                  <SectionHeader
                    icon={<BookOpenCheck className="h-3.5 w-3.5 text-primary" />}
                    title={tr('Upcoming Homework', 'आगामी गृहकार्य')}
                    right={
                      <button
                        type="button"
                        onClick={() => go('/homework', { view: 'review' })}
                        className="text-[11px] font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        {tr('View all', 'सब देखें')}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    }
                  />
                  {scopeHomework.length === 0 ? (
                    <div className="p-6 text-xs text-muted-foreground">
                      {tr('No active homework assigned for this class.', 'इस कक्षा के लिए कोई सक्रिय गृहकार्य नहीं है।')}
                    </div>
                  ) : (
                    <div className="divide-y divide-border">
                      {scopeHomework.slice(0, 4).map((hw, idx) => {
                        const kidTag = isAllMode ? findChildNamesForClass(hw.class_section).join(', ') : '';
                        return (
                          <div key={hw.id ?? idx} className="px-3 py-2 flex items-center justify-between gap-3 hover:bg-muted/20">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-foreground truncate">{hw.title}</div>
                              <div className="text-[11px] text-muted-foreground">{hw.subject}{kidTag ? ` · ${kidTag}` : ''}</div>
                            </div>
                            <VFBadge variant="outline" className="font-mono text-[10.5px] shrink-0">
                              {formatDate(hw.due_date)}
                            </VFBadge>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </VFCard>

                <VFCard bodyClassName="p-0 overflow-hidden">
                  <SectionHeader
                    icon={<Award className="h-3.5 w-3.5 text-primary" />}
                    title={tr('Recent Exam Marks', 'हाल के परीक्षा अंक')}
                    right={
                      <button
                        type="button"
                        onClick={() => go('/', { view: 'exams' })}
                        className="text-[11px] font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        {tr('View all', 'सब देखें')}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    }
                  />
                  {focusedChild.exam_marks.length === 0 ? (
                    <div className="p-6 text-xs text-muted-foreground">
                      {tr('Published exam results will show here.', 'प्रकाशित परीक्षा परिणाम यहाँ दिखेंगे।')}
                    </div>
                  ) : (
                    <div className="divide-y divide-border">
                      {focusedChild.exam_marks.slice(0, 5).map((m, idx) => (
                        <div key={idx} className="px-3 py-2 flex items-center justify-between gap-3 hover:bg-muted/20">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-foreground truncate">{m.subject_name}</div>
                            <div className="text-[11px] text-muted-foreground truncate">{m.examination_name || '—'}</div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-xs font-bold">{m.obtained_marks}/{m.max_marks}</span>
                            {m.grade && <VFBadge variant="outline">{m.grade}</VFBadge>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </VFCard>

                <VFCard bodyClassName="p-0 overflow-hidden">
                  <SectionHeader
                    icon={<Megaphone className="h-3.5 w-3.5 text-primary" />}
                    title={tr('Latest Circulars', 'नवीनतम नोटिस')}
                    right={
                      <button
                        type="button"
                        onClick={() => go('/', { view: 'circulars' })}
                        className="text-[11px] font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        {tr('View all', 'सब देखें')}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    }
                  />
                  {(data.circulars ?? []).length === 0 ? (
                    <div className="p-6 text-xs text-muted-foreground">
                      {tr('No circulars published right now.', 'अभी कोई नोटिस प्रकाशित नहीं है।')}
                    </div>
                  ) : (
                    <div className="divide-y divide-border">
                      {data.circulars.slice(0, 3).map((c, idx) => (
                        <div key={c.id ?? idx} className="px-3 py-2 space-y-1 hover:bg-muted/20">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-foreground truncate">{c.title}</span>
                            {c.created_at && (
                              <span className="text-[10.5px] font-mono text-muted-foreground shrink-0">
                                {formatDate(c.created_at)}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground line-clamp-2">{c.message_body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </VFCard>
              </div>

              {/* Right Column: Student Info Card + Quick Access + Events */}
              <div className="lg:col-span-5 space-y-2.5">
                <VFCard bodyClassName="p-0 overflow-hidden">
                  <SectionHeader
                    icon={<IdCard className="h-3.5 w-3.5 text-primary" />}
                    title={tr('Student Information', 'विद्यार्थी विवरण')}
                    right={
                      !hasMultipleChildren ? (
                        <VFButton
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-[11px]"
                          leftIcon={<RefreshCw className={cn('h-3 w-3', isFetching && 'animate-spin')} />}
                          disabled={isFetching}
                          onClick={() => void refetch()}
                        >
                          {tr('Refresh', 'रीफ़्रेश')}
                        </VFButton>
                      ) : undefined
                    }
                  />
                  <div className="p-3 space-y-3">
                    <div className="flex items-center gap-2.5">
                      <VFAvatar src={focusedChild.avatar_url || undefined} alt={focusedChild.full_name} fallback={focusedChild.full_name} size="lg" />
                      <div className="min-w-0">
                        <h3 className="text-sm font-black text-foreground truncate">{focusedChild.full_name}</h3>
                        <p className="text-xs text-muted-foreground truncate">{data.school_name || 'AdarshFlow'}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-[4px] border border-border bg-muted/20 px-2.5 py-2">
                        <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Class & Section', 'कक्षा व वर्ग')}</div>
                        <div className="font-bold text-foreground">{focusedChild.class_section || '—'}</div>
                      </div>
                      <div className="rounded-[4px] border border-border bg-muted/20 px-2.5 py-2">
                        <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Admission #', 'प्रवेश क्र.')}</div>
                        <div className="font-mono font-bold text-foreground">{focusedChild.admission_number || '—'}</div>
                      </div>
                      <div className="rounded-[4px] border border-border bg-muted/20 px-2.5 py-2">
                        <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Roll No.', 'रोल नंबर')}</div>
                        <div className="font-mono font-bold text-foreground">{focusedChild.roll_number || '—'}</div>
                      </div>
                      <div className="rounded-[4px] border border-border bg-muted/20 px-2.5 py-2">
                        <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('House', 'सदन')}</div>
                        <div className="font-bold text-foreground">{focusedChild.house_name || '—'}</div>
                      </div>
                    </div>
                    {(focusedChild.transport || focusedChild.hostel) && (
                      <div className="pt-2 border-t border-border/70 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                        {focusedChild.transport && (
                          <span className="inline-flex items-center gap-1">
                            <Bus className="h-3.5 w-3.5 text-amber-700" />
                            {focusedChild.transport.route} ({focusedChild.transport.stop})
                          </span>
                        )}
                        {focusedChild.hostel && (
                          <span className="inline-flex items-center gap-1">
                            <Home className="h-3.5 w-3.5 text-blue-700" />
                            {focusedChild.hostel.block} · {focusedChild.hostel.room}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </VFCard>

                <VFCard bodyClassName="p-0 overflow-hidden">
                  <SectionHeader
                    icon={<Layers className="h-3.5 w-3.5 text-primary" />}
                    title={tr('Quick Access', 'त्वरित पहुँच')}
                  />
                  <div className="p-3 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5">
                    {quickTiles.map((tile) => {
                      const Icon = tile.icon;
                      return (
                        <button
                          key={tile.view}
                          type="button"
                          onClick={() => go('/', { view: tile.view })}
                          className="flex items-center gap-2.5 p-2.5 rounded-[4px] border border-border bg-card hover:bg-muted/40 hover:border-primary/40 transition-colors text-left cursor-pointer"
                        >
                          <div className={cn('h-8 w-8 rounded-[4px] border flex items-center justify-center shrink-0', tile.accent)}>
                            <Icon className="h-4 w-4" />
                          </div>
                          <span className="text-xs font-bold text-foreground truncate">{tile.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </VFCard>

                {(data.events ?? []).length > 0 && (
                  <VFCard bodyClassName="p-0 overflow-hidden">
                    <SectionHeader
                      icon={<Calendar className="h-3.5 w-3.5 text-primary" />}
                      title={tr('Upcoming Events', 'आगामी कार्यक्रम')}
                      right={
                        <button
                          type="button"
                          onClick={() => go('/timetable', { view: 'calendar' })}
                          className="text-[11px] font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          {tr('Calendar', 'कैलेंडर')}
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      }
                    />
                    <div className="divide-y divide-border">
                      {data.events.slice(0, 3).map((ev, idx) => (
                        <div key={ev.id ?? idx} className="px-3 py-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-foreground truncate">{ev.title}</span>
                          <span className="text-[11px] font-mono text-muted-foreground shrink-0">{formatDate(ev.start_date)}</span>
                        </div>
                      ))}
                    </div>
                  </VFCard>
                )}
              </div>
            </div>
          </>
        ) : null}
      </div>

      <BookPdfReader
        book={readerBook}
        isHindi={hi}
        onClose={() => setReaderBook(null)}
      />
    </VFPageContainer>
  );
}
