import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { apiClient } from '@vidyafloww/api';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { escapeHtml, printHtmlViaIframe } from '@vidyafloww/utils';
import {
  VFAvatar,
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFDrawer,
  VFEmptyState,
  VFPageContainer,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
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
  ChevronLeft,
  ChevronRight,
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
  Play,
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
import {
  YouTubeContentModal,
  getYouTubeThumbUrl,
  type WatchableContentItem,
} from '../components/content/YouTubeContentModal';
import { useTranslation } from '../hooks/useTranslation';
import { useOptionalViewParam } from '../lib/useOptionalViewParam';
import { useGlobalStore } from '../stores/globalStore';

type PortalView =
  | 'overview'
  | 'exams'
  | 'grading'
  | 'admit-card'
  | 'fees'
  | 'fee-history'
  | 'pay-fees'
  | 'circulars'
  | 'transport'
  | 'library'
  | 'content'
  | 'content-youtube'
  | 'content-video'
  | 'content-blog'
  | 'content-pdf'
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
  cover_url?: string;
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
    raw === 'grading' ||
    raw === 'admit-card' ||
    raw === 'fees' ||
    raw === 'fee-history' ||
    raw === 'pay-fees' ||
    raw === 'circulars' ||
    raw === 'transport' ||
    raw === 'library' ||
    raw === 'content' ||
    raw === 'content-youtube' ||
    raw === 'content-video' ||
    raw === 'content-blog' ||
    raw === 'content-pdf' ||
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

const BOOK_COVER_PALETTES = [
  { bg: 'from-slate-800 via-slate-900 to-slate-950', spine: 'bg-amber-500', accent: 'text-amber-300', rule: 'border-amber-400/50' },
  { bg: 'from-emerald-800 via-emerald-900 to-slate-950', spine: 'bg-emerald-400', accent: 'text-emerald-200', rule: 'border-emerald-400/50' },
  { bg: 'from-indigo-800 via-indigo-900 to-slate-950', spine: 'bg-sky-400', accent: 'text-sky-200', rule: 'border-sky-400/50' },
  { bg: 'from-rose-900 via-rose-950 to-slate-950', spine: 'bg-rose-400', accent: 'text-rose-200', rule: 'border-rose-400/50' },
  { bg: 'from-amber-800 via-stone-900 to-slate-950', spine: 'bg-orange-400', accent: 'text-amber-200', rule: 'border-amber-300/50' },
  { bg: 'from-teal-800 via-cyan-950 to-slate-950', spine: 'bg-teal-400', accent: 'text-teal-200', rule: 'border-teal-400/50' },
];

const SUBJECT_AVATAR_STYLES = [
  'bg-rose-100 text-rose-700 border-rose-200',
  'bg-blue-100 text-blue-700 border-blue-200',
  'bg-emerald-100 text-emerald-700 border-emerald-200',
  'bg-amber-100 text-amber-800 border-amber-200',
  'bg-indigo-100 text-indigo-700 border-indigo-200',
  'bg-purple-100 text-purple-700 border-purple-200',
];

function hashIndex(text: string, mod: number): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) {
    h = (h * 31 + text.charCodeAt(i)) >>> 0;
  }
  return h % mod;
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
    <div className="px-3 py-2 border-b border-border bg-white flex items-center justify-between gap-2">
      <h2 className="text-xs font-black uppercase tracking-wider text-slate-900 flex items-center gap-2 min-w-0 truncate">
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
  const [selectedPayInvoiceNos, setSelectedPayInvoiceNos] = useState<Record<string, boolean>>({});
  const [payMethod, setPayMethod] = useState<'upi' | 'card' | 'bank' | 'counter'>('upi');
  const [isPaySlipOpen, setIsPaySlipOpen] = useState(false);
  const [payRefCode, setPayRefCode] = useState('');
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryCategory, setLibraryCategory] = useState('all');
  const [libraryPage, setLibraryPage] = useState(1);
  const [readerBook, setReaderBook] = useState<ReaderBookItem | null>(null);
  const [activeWatchItem, setActiveWatchItem] = useState<WatchableContentItem | null>(null);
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

  const isExamsGroupView =
    activeView === 'exams' || activeView === 'grading' || activeView === 'admit-card';
  const isFeesGroupView =
    activeView === 'fees' || activeView === 'fee-history' || activeView === 'pay-fees';
  const isContentGroupView =
    activeView === 'content' ||
    activeView === 'content-youtube' ||
    activeView === 'content-video' ||
    activeView === 'content-blog' ||
    activeView === 'content-pdf';
  const effectiveContentKind: ContentTagKind =
    activeView === 'content-youtube'
      ? 'youtube'
      : activeView === 'content-video'
        ? 'video'
        : activeView === 'content-blog'
          ? 'blog'
          : activeView === 'content-pdf'
            ? 'pdf'
            : contentKindFilter;

  const activeSubjectItems = (selectedSubject ? scopedContent.filter((r) => (r.subject || tr('General', 'सामान्य')) === selectedSubject) : scopedContent)
    .filter((r) => effectiveContentKind === 'all' || classifyContentKind(r) === effectiveContentKind)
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
            ? 'flex flex-col gap-2 overflow-hidden'
            : 'overflow-y-auto no-scrollbar space-y-2',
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
                          'h-2 w-2 rounded-[2px] shrink-0',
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
        ) : isExamsGroupView ? (
          /* EXAMS: Controlled by Sidebar Dropdown (Exam Results, Grading System, Admit Card) */
          <div className="space-y-2">
            {activeView === 'exams' ? (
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
            ) : activeView === 'grading' ? (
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
        ) : isFeesGroupView ? (
          (() => {
            const dueInvoices = flatInvoices.filter((inv) => (Number(inv.due_amount_inr) || 0) > 0);
            const selectedDueInvoices = dueInvoices.filter((inv) => {
              const key = `${inv.childName}::${inv.invoice_number}`;
              return selectedPayInvoiceNos[key] ?? true;
            });
            const selectedPayTotal = selectedDueInvoices.reduce(
              (sum, inv) => sum + (Number(inv.due_amount_inr) || 0),
              0,
            );
            const allDueSelected = dueInvoices.length > 0 && selectedDueInvoices.length === dueInvoices.length;
            const methodLabels: Record<typeof payMethod, string> = {
              upi: 'UPI / QR',
              card: tr('Debit / Credit Card / NetBanking', 'कार्ड / नेटबैंकिंग'),
              bank: tr('Bank Transfer (NEFT / RTGS)', 'बैंक ट्रांसफर (NEFT / RTGS)'),
              counter: tr('School Fee Counter', 'स्कूल शुल्क काउंटर'),
            };
            const openPaySlip = () => {
              if (selectedDueInvoices.length === 0) return;
              const code = `AF-PAY-${Date.now().toString(36).toUpperCase().slice(-7)}`;
              setPayRefCode(code);
              setIsPaySlipOpen(true);
            };
            const handlePrintChallan = (invoicesToPrint: typeof flatInvoices, ref: string, isReceipt = false) => {
              const rowsHtml = invoicesToPrint
                .map((inv) => {
                  const assessed = Number(inv.net_assessed_fee_inr ?? inv.due_amount_inr) || 0;
                  const paid = Number(inv.paid_amount_inr ?? 0) || 0;
                  const due = Number(inv.due_amount_inr) || 0;
                  return `<tr>
                    <td style="padding:7px 9px;border:1px solid #cbd5e1;font-family:monospace;">${escapeHtml(inv.invoice_number)}</td>
                    <td style="padding:7px 9px;border:1px solid #cbd5e1;">${escapeHtml(inv.childName)} (${escapeHtml(inv.classSection)})</td>
                    <td style="padding:7px 9px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;">${escapeHtml(currency.format(assessed))}</td>
                    <td style="padding:7px 9px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;">${escapeHtml(currency.format(paid))}</td>
                    <td style="padding:7px 9px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:700;">${escapeHtml(currency.format(due))}</td>
                  </tr>`;
                })
                .join('');
              const totalDuePrint = invoicesToPrint.reduce((s, inv) => s + (Number(inv.due_amount_inr) || 0), 0);
              const totalPaidPrint = invoicesToPrint.reduce((s, inv) => s + (Number(inv.paid_amount_inr ?? 0) || 0), 0);
              printHtmlViaIframe(`<!doctype html><html><head><meta charset="utf-8" /><title>${escapeHtml(ref)}</title></head><body style="font-family:system-ui,sans-serif;padding:24px;color:#0f172a;">
                <div style="border-bottom:2px solid #c2410c;padding-bottom:10px;margin-bottom:16px;display:flex;justify-content:space-between;">
                  <div><h2 style="margin:0;font-size:18px;">${escapeHtml(data.school_name || 'AdarshFlow School')}</h2><div style="font-size:12px;color:#475569;">${isReceipt ? 'Fee Receipt / Invoice Statement' : 'Fee Payment Challan / Slip'}</div></div>
                  <div style="text-align:right;font-size:11px;"><div><strong>Ref:</strong> ${escapeHtml(ref)}</div><div><strong>Date:</strong> ${escapeHtml(new Date().toLocaleDateString('en-IN'))}</div>${!isReceipt ? `<div><strong>Mode:</strong> ${escapeHtml(methodLabels[payMethod])}</div>` : ''}</div>
                </div>
                <table style="width:100%;border-collapse:collapse;font-size:12px;">
                  <thead><tr style="background:#f8fafc;"><th style="padding:7px 9px;border:1px solid #cbd5e1;text-align:left;">Invoice #</th><th style="padding:7px 9px;border:1px solid #cbd5e1;text-align:left;">Student</th><th style="padding:7px 9px;border:1px solid #cbd5e1;text-align:right;">Assessed</th><th style="padding:7px 9px;border:1px solid #cbd5e1;text-align:right;">Paid</th><th style="padding:7px 9px;border:1px solid #cbd5e1;text-align:right;">Due</th></tr></thead>
                  <tbody>${rowsHtml}</tbody>
                </table>
                <div style="margin-top:14px;text-align:right;font-size:13px;"><strong>${isReceipt ? `Total Paid: ${escapeHtml(currency.format(totalPaidPrint))} · ` : ''}Total Payable Due: ${escapeHtml(currency.format(totalDuePrint))}</strong></div>
                <p style="margin-top:20px;font-size:11px;color:#475569;">Present this reference slip at the school fee counter or complete payment via the school's official payment portal for receipt confirmation.</p>
              </body></html>`);
            };

            return (
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <VFStatCard title={isAllMode ? tr('Combined Assessed', 'कुल संयुक्त शुल्क') : tr('Total Assessed', 'कुल शुल्क')} value={currency.format(totalFeeAssessed)} icon={<IndianRupee className="h-4 w-4" />} accentColor="blue" />
                  <VFStatCard title={tr('Total Paid', 'भुगतान राशि')} value={currency.format(totalFeePaid)} icon={<CalendarCheck className="h-4 w-4" />} accentColor="emerald" />
                  <VFStatCard title={isAllMode ? tr('Total Balance Due', 'कुल बकाया राशि') : tr('Balance Due', 'बकाया राशि')} value={currency.format(totalFeeDue)} icon={<IndianRupee className="h-4 w-4" />} accentColor="amber" />
                </div>

                {activeView === 'pay-fees' ? (
                  <>
                    <VFCard bodyClassName="p-0">
                      <SectionHeader
                        icon={<IndianRupee className="h-4 w-4 text-primary" />}
                        title={tr('Pending Fee Dues — Select & Pay', 'बकाया शुल्क चुनें व भुगतान करें')}
                        right={
                          dueInvoices.length > 0 ? (
                            <span className="text-xs font-mono font-bold text-amber-800">
                              {tr('Selected', 'चयनित')}: {currency.format(selectedPayTotal)}
                            </span>
                          ) : undefined
                        }
                      />
                      {dueInvoices.length === 0 ? (
                        <div className="p-6">
                          <VFEmptyState
                            compact
                            title={tr('All fees are cleared!', 'सभी शुल्क चुकता हैं!')}
                            description={tr('There are no pending fee invoices to pay right now.', 'अभी भुगतान के लिए कोई बकाया शुल्क बिल नहीं है।')}
                            primaryAction={{
                              label: tr('View Fee History', 'शुल्क इतिहास देखें'),
                              onClick: () => go('/', { view: 'fee-history' }),
                            }}
                          />
                        </div>
                      ) : (
                        <>
                          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                            <VFTableHead>
                              <VFTableRow>
                                <VFTableHeaderCell className="w-10" align="center">
                                  <VFCheckbox
                                    label=""
                                    aria-label={tr('Select all due invoices', 'सभी बकाया बिल चुनें')}
                                    checked={allDueSelected}
                                    onChange={(e) => {
                                      const next: Record<string, boolean> = {};
                                      dueInvoices.forEach((inv) => {
                                        next[`${inv.childName}::${inv.invoice_number}`] = e.target.checked;
                                      });
                                      setSelectedPayInvoiceNos(next);
                                    }}
                                  />
                                </VFTableHeaderCell>
                                {isAllMode && <VFTableHeaderCell>{tr('Child', 'बच्चा')}</VFTableHeaderCell>}
                                <VFTableHeaderCell>{tr('Invoice #', 'बिल नंबर')}</VFTableHeaderCell>
                                <VFTableHeaderCell>{tr('Assessed', 'कुल')}</VFTableHeaderCell>
                                <VFTableHeaderCell>{tr('Paid', 'भुगतान')}</VFTableHeaderCell>
                                <VFTableHeaderCell align="right">{tr('Amount Due', 'बकाया राशि')}</VFTableHeaderCell>
                              </VFTableRow>
                            </VFTableHead>
                            <VFTableBody>
                              {dueInvoices.map((inv, idx) => {
                                const key = `${inv.childName}::${inv.invoice_number}`;
                                const checked = selectedPayInvoiceNos[key] ?? true;
                                const due = Number(inv.due_amount_inr) || 0;
                                return (
                                  <VFTableRow key={`${key}-${idx}`}>
                                    <VFTableCell align="center">
                                      <VFCheckbox
                                        label=""
                                        aria-label={inv.invoice_number}
                                        checked={checked}
                                        onChange={(e) =>
                                          setSelectedPayInvoiceNos((prev) => ({
                                            ...prev,
                                            [key]: e.target.checked,
                                          }))
                                        }
                                      />
                                    </VFTableCell>
                                    {isAllMode && (
                                      <VFTableCell>
                                        <div className="font-bold text-xs text-foreground">{inv.childName}</div>
                                        <div className="text-[10.5px] text-muted-foreground">{inv.classSection}</div>
                                      </VFTableCell>
                                    )}
                                    <VFTableCell className="font-mono text-xs font-bold">{inv.invoice_number}</VFTableCell>
                                    <VFTableCell className="font-mono text-xs">{currency.format(Number(inv.net_assessed_fee_inr ?? inv.due_amount_inr) || 0)}</VFTableCell>
                                    <VFTableCell className="font-mono text-xs text-emerald-700">{currency.format(Number(inv.paid_amount_inr ?? 0) || 0)}</VFTableCell>
                                    <VFTableCell align="right" className="font-mono text-xs font-bold text-amber-700">{currency.format(due)}</VFTableCell>
                                  </VFTableRow>
                                );
                              })}
                            </VFTableBody>
                          </VFTable>

                          <div className="p-2.5 border-t border-border bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                            <div className="w-60">
                              <VFSelect
                                size="sm"
                                value={payMethod}
                                onChange={(e) => setPayMethod(String(e.target.value) as typeof payMethod)}
                                options={[
                                  { value: 'upi', label: 'UPI / QR' },
                                  { value: 'card', label: tr('Debit / Credit Card / NetBanking', 'कार्ड / नेटबैंकिंग') },
                                  { value: 'bank', label: tr('Bank Transfer (NEFT / RTGS)', 'बैंक ट्रांसफर (NEFT / RTGS)') },
                                  { value: 'counter', label: tr('School Fee Counter', 'स्कूल शुल्क काउंटर') },
                                ]}
                              />
                            </div>
                            <div className="flex items-center gap-2.5 ml-auto">
                              <div className="text-right">
                                <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Total Payable', 'कुल देय राशि')}</div>
                                <div className="text-sm font-black font-mono text-foreground">{currency.format(selectedPayTotal)}</div>
                              </div>
                              <VFButton
                                size="sm"
                                disabled={selectedDueInvoices.length === 0}
                                leftIcon={<IndianRupee className="h-3.5 w-3.5" />}
                                onClick={openPaySlip}
                              >
                                {tr('Generate Payment Slip', 'भुगतान पर्ची बनाएँ')}
                              </VFButton>
                            </div>
                          </div>
                        </>
                      )}
                    </VFCard>

                    <VFDrawer
                      isOpen={isPaySlipOpen}
                      onClose={() => setIsPaySlipOpen(false)}
                      title={tr('Fee Payment Slip & Instructions', 'शुल्क भुगतान पर्ची व निर्देश')}
                      className="max-w-md"
                      bodyClassName="p-3 space-y-2.5"
                      footerActions={
                        <div className="flex items-center justify-end gap-2 w-full">
                          <VFButton variant="outline" size="sm" onClick={() => setIsPaySlipOpen(false)}>
                            {tr('Close', 'बंद करें')}
                          </VFButton>
                          <VFButton
                            size="sm"
                            leftIcon={<Printer className="h-3.5 w-3.5" />}
                            onClick={() => handlePrintChallan(selectedDueInvoices, payRefCode, false)}
                          >
                            {tr('Print Slip / Challan', 'पर्ची / चालान प्रिंट')}
                          </VFButton>
                        </div>
                      }
                    >
                      <div className="rounded-[4px] border border-border bg-slate-50 p-2.5 text-xs space-y-1">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">{tr('Reference ID', 'संदर्भ क्र.')}</span>
                          <span className="font-mono font-bold text-primary">{payRefCode}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">{tr('Payment Mode', 'भुगतान माध्यम')}</span>
                          <span className="font-bold text-foreground">{methodLabels[payMethod]}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">{tr('Total Payable', 'कुल देय राशि')}</span>
                          <span className="font-mono font-black text-foreground">{currency.format(selectedPayTotal)}</span>
                        </div>
                      </div>
                      <div className="divide-y divide-border rounded-[4px] border border-border bg-white text-xs">
                        {selectedDueInvoices.map((inv, idx) => (
                          <div key={idx} className="px-2.5 py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-foreground">{inv.invoice_number}</div>
                              <div className="text-[11px] text-muted-foreground truncate">{inv.childName} · {inv.classSection}</div>
                            </div>
                            <span className="font-mono font-bold text-amber-700 shrink-0">
                              {currency.format(Number(inv.due_amount_inr) || 0)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        {tr(
                          'Online gateway settlement is verified by the school accounts office. Quote this Reference ID when paying via UPI, bank transfer, or at the school fee counter to receive your stamped receipt.',
                          'भुगतान का सत्यापन स्कूल लेखा कार्यालय द्वारा किया जाता है। रसीद प्राप्त करने के लिए UPI, बैंक ट्रांसफर या काउंटर पर यह संदर्भ क्रमांक दें।',
                        )}
                      </p>
                    </VFDrawer>
                  </>
                ) : (
                  <>
                    {isAllMode && (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                        {allChildren.map((c) => {
                          const totals = childFeeTotals(c);
                          return (
                            <VFCard key={c.id} bodyClassName="p-2.5 flex items-center justify-between gap-2">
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
                        title={isAllMode ? tr('All Children Fee History', 'सभी बच्चों का शुल्क इतिहास') : tr('Fee History & Receipts', 'शुल्क इतिहास व रसीदें')}
                        right={
                          <div className="flex items-center gap-2">
                            {flatInvoices.length > 0 && (
                              <VFButton
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                leftIcon={<Printer className="h-3.5 w-3.5" />}
                                onClick={() => handlePrintChallan(flatInvoices, `STMT-${Date.now().toString(36).toUpperCase().slice(-6)}`, true)}
                              >
                                {tr('Print Statement', 'विवरण प्रिंट')}
                              </VFButton>
                            )}
                          </div>
                        }
                      />
                      {flatInvoices.length === 0 ? (
                        <div className="p-6">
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
                  </>
                )}
              </div>
            );
          })()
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
                  <p className="p-4 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">{c.message_body}</p>
                </VFCard>
              ))
            )}
          </div>
        ) : activeView === 'transport' ? (
          <div className="flex-1 min-h-0 flex flex-col">
            <TransportFamilyLivePanel
              scope={`${membership?.id ?? ''}:${membership?.school_id ?? ''}:${activeBranchId ?? ''}:${focusedChild?.id ?? 'all'}`}
              showStudentName={isAllMode}
              assignedRoutes={scopeChildren.map((c) => ({
                id: c.id,
                label: isAllMode ? c.full_name : undefined,
                route: c.transport?.route ?? null,
                stop: c.transport?.stop ?? null,
              }))}
            />
          </div>
        ) : activeView === 'library' ? (
          /* E-LIBRARY: Editorial Bookstore / Reading Shelf Theme */
          <div className="space-y-3">
            {(() => {
              const allBooks = data.library_catalog ?? [];
              const totalAvailable = allBooks.filter((b) => b.available_copies > 0).length;
              const categories = Array.from(new Set(allBooks.map((b) => b.category).filter(Boolean)));
              const shelfBooks = filteredBooks.filter((b) => libraryCategory === 'all' || b.category === libraryCategory);
              return (
                <>
                  {/* Warm bookstore header */}
                  <div className="rounded-[4px] border border-amber-200/80 bg-gradient-to-r from-amber-50 via-stone-50 to-orange-50/70 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="h-11 w-11 rounded-[4px] bg-amber-900 text-amber-100 flex items-center justify-center shrink-0 shadow-sm">
                        <BookOpenCheck className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-sm sm:text-base font-black text-stone-900 tracking-tight">
                          {tr('E-Library', 'ई-लाइब्रेरी')}
                        </h2>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold">
                        <span className="rounded-[4px] border border-amber-200 bg-white/90 px-2.5 py-1 text-stone-800 font-mono">
                          {allBooks.length} {tr('Titles', 'पुस्तकें')}
                        </span>
                        <span className="rounded-[4px] border border-emerald-200 bg-emerald-50/90 px-2.5 py-1 text-emerald-800 font-mono">
                          {totalAvailable} {tr('Available', 'उपलब्ध')}
                        </span>
                        <span className="rounded-[4px] border border-amber-300 bg-amber-100/80 px-2.5 py-1 text-amber-900 font-mono">
                          {flatLoans.length} {tr('Borrowed', 'उधार')}
                        </span>
                      </div>
                      <VFSearchBar
                        size="sm"
                        showShortcut={false}
                        value={librarySearch}
                        onChange={(v) => {
                          setLibrarySearch(v);
                          setLibraryPage(1);
                        }}
                        onSearch={(v) => {
                          setLibrarySearch(v);
                          setLibraryPage(1);
                        }}
                        placeholder={tr('Search title, author…', 'पुस्तक या लेखक खोजें…')}
                        className="w-full sm:w-56 bg-white"
                      />
                    </div>
                  </div>

                  {/* Borrowed books strip */}
                  {flatLoans.length > 0 ? (
                    <VFCard bodyClassName="p-0 overflow-hidden border-amber-200/80">
                      <SectionHeader
                        icon={<BookOpen className="h-3.5 w-3.5 text-amber-800" />}
                        title={isAllMode ? tr('Borrowed Books (All Children)', 'उधार ली गई पुस्तकें') : tr('My Borrowed Books', 'उधार ली गई पुस्तकें')}
                        right={<VFBadge variant="warning" className="font-mono text-[10.5px]">{flatLoans.length}</VFBadge>}
                      />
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
                    </VFCard>
                  ) : (
                    <div className="rounded-[4px] border border-stone-200 bg-stone-50/80 px-4 py-2.5 flex items-center gap-2 text-xs text-stone-600">
                      <BookOpen className="h-3.5 w-3.5 text-amber-800 shrink-0" />
                      <span>{tr('No books are currently checked out from the school library.', 'अभी पुस्तकालय से कोई पुस्तक उधार नहीं है।')}</span>
                    </div>
                  )}

                  {/* Shelf category chips (sharp corners per ERP rules) */}
                  {categories.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setLibraryCategory('all');
                          setLibraryPage(1);
                        }}
                        className={cn(
                          'shrink-0 rounded-[3px] px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer border',
                          libraryCategory === 'all'
                            ? 'bg-stone-900 border-stone-900 text-amber-50'
                            : 'bg-white border-stone-300 text-stone-700 hover:bg-amber-50',
                        )}
                      >
                        {tr('All Shelves', 'सभी श्रेणियाँ')}
                      </button>
                      {categories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            setLibraryCategory(cat);
                            setLibraryPage(1);
                          }}
                          className={cn(
                            'shrink-0 rounded-[3px] px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer border',
                            libraryCategory === cat
                              ? 'bg-stone-900 border-stone-900 text-amber-50'
                              : 'bg-white border-stone-300 text-stone-700 hover:bg-amber-50',
                          )}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Vertical Physical Book-Cover Shelf */}
                  {(() => {
                    const BOOKS_PER_PAGE = 10;
                    const totalShelfPages = Math.max(1, Math.ceil(shelfBooks.length / BOOKS_PER_PAGE));
                    const safePage = Math.min(libraryPage, totalShelfPages);
                    const pagedBooks = shelfBooks.slice((safePage - 1) * BOOKS_PER_PAGE, safePage * BOOKS_PER_PAGE);

                    if (shelfBooks.length === 0) {
                      return (
                        <VFCard bodyClassName="p-8">
                          <VFEmptyState
                            compact
                            title={tr('No books match your search', 'कोई पुस्तक नहीं मिली')}
                            description={tr('Try another shelf category or search term.', 'दूसरी श्रेणी या शब्द आज़माएँ।')}
                          />
                        </VFCard>
                      );
                    }

                    return (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
                          {pagedBooks.map((book) => {
                            const palette = BOOK_COVER_PALETTES[hashIndex(book.title + book.category, BOOK_COVER_PALETTES.length)];
                            const openBook = () =>
                              setReaderBook({
                                title: book.title,
                                author: book.author,
                                category: book.category,
                                code: book.isbn_or_code,
                                coverUrl: book.cover_url,
                              });
                            return (
                              <div
                                key={book.id}
                                className="group rounded-[4px] border border-stone-200 bg-white overflow-hidden flex flex-col hover:border-amber-500 hover:shadow-lg transition-all duration-200"
                              >
                                <div className="p-2.5 pb-0 bg-gradient-to-b from-stone-100/80 to-white">
                                  <button
                                    type="button"
                                    onClick={openBook}
                                    className={cn(
                                      'relative aspect-[3/4] w-full rounded-r-[3px] rounded-l-[2px] border-r-[5px] border-b-[5px] border-r-stone-200 border-b-stone-300 shadow-[0_8px_18px_rgba(28,25,23,0.22)] text-white p-3 pl-5 flex flex-col justify-between text-left overflow-hidden cursor-pointer bg-gradient-to-br group-hover:-translate-y-0.5 transition-transform duration-200',
                                      palette.bg,
                                    )}
                                    style={{
                                      backgroundImage: book.cover_url ? `url(${book.cover_url})` : undefined,
                                      backgroundSize: 'cover',
                                      backgroundPosition: 'center',
                                    }}
                                  >
                                    {/* Cloth spine & double hinge crease */}
                                    <span className={cn('absolute inset-y-0 left-0 w-2.5', palette.spine)} />
                                    <span className="absolute inset-y-0 left-2.5 w-px bg-black/45" />
                                    <span className="absolute inset-y-0 left-[11px] w-px bg-white/15" />

                                    {book.cover_url && <span className="absolute inset-0 bg-slate-950/45" />}

                                    {/* Ornamental inner hardcover frame */}
                                    <div className={cn('relative z-10 h-full border p-2.5 flex flex-col justify-between rounded-[2px]', palette.rule)}>
                                      <div className="flex items-start justify-between gap-1.5">
                                        <span className={cn('text-[9px] font-black uppercase tracking-[0.14em] truncate', palette.accent)}>
                                          {book.category}
                                        </span>
                                      </div>

                                      <div className="my-auto text-center space-y-2 py-2">
                                        <div className={cn('mx-auto h-7 w-7 rounded-[2px] border flex items-center justify-center bg-white/5', palette.rule, palette.accent)}>
                                          <BookOpen className="h-3.5 w-3.5" />
                                        </div>
                                        <h3 className="font-serif text-[13px] font-bold leading-snug line-clamp-3 text-white">
                                          {book.title}
                                        </h3>
                                        <div className={cn('mx-auto w-8 border-t', palette.rule)} />
                                      </div>

                                      <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/15">
                                        <span className="text-[9.5px] font-semibold text-white/85 truncate uppercase tracking-wide">
                                          {book.author}
                                        </span>
                                        <span className="text-[8.5px] font-mono text-white/55 shrink-0">
                                          {book.isbn_or_code}
                                        </span>
                                      </div>
                                    </div>

                                    {/* Hover overlay (sharp corners) */}
                                    <div className="absolute inset-0 z-20 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                      <span className="inline-flex items-center gap-1.5 rounded-[3px] border border-amber-300 bg-amber-400 px-3 py-1.5 text-[11px] font-black uppercase tracking-wide text-stone-950 shadow-md">
                                        <BookOpen className="h-3.5 w-3.5" />
                                        {tr('Open Book', 'खोलें')}
                                      </span>
                                    </div>
                                  </button>
                                </div>

                                <div className="p-3 flex flex-col gap-2 flex-1 bg-white">
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-stone-900 truncate" title={book.title}>
                                      {book.title}
                                    </div>
                                    <div className="text-[11px] text-stone-500 truncate">{book.author}</div>
                                  </div>
                                  <div className="mt-auto pt-2 border-t border-stone-100 flex items-center justify-between gap-2">
                                    <VFBadge variant={book.available_copies > 0 ? 'success' : 'danger'} className="text-[10px] rounded-[3px]">
                                      {book.available_copies}/{book.total_copies}
                                    </VFBadge>
                                    <VFButton
                                      size="sm"
                                      variant="outline"
                                      className="h-7 px-2.5 rounded-[3px] text-[11px] font-bold border-amber-300 text-amber-900 hover:bg-amber-50"
                                      leftIcon={<BookOpen className="h-3 w-3" />}
                                      onClick={openBook}
                                    >
                                      {tr('Read', 'पढ़ें')}
                                    </VFButton>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {totalShelfPages > 1 && (
                          <div className="flex items-center justify-between gap-2 rounded-[4px] border border-stone-200 bg-white px-3 py-2">
                            <VFButton
                              size="sm"
                              variant="outline"
                              disabled={safePage <= 1}
                              className="h-7 rounded-[3px]"
                              leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                              onClick={() => setLibraryPage((p) => Math.max(1, p - 1))}
                            >
                              {tr('Previous Page', 'पिछला पृष्ठ')}
                            </VFButton>
                            <span className="text-xs font-mono font-bold text-stone-700">
                              {tr(`Shelf Page ${safePage} of ${totalShelfPages}`, `पृष्ठ ${safePage} / ${totalShelfPages}`)}
                            </span>
                            <VFButton
                              size="sm"
                              variant="outline"
                              disabled={safePage >= totalShelfPages}
                              className="h-7 rounded-[3px]"
                              rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                              onClick={() => setLibraryPage((p) => Math.min(totalShelfPages, p + 1))}
                            >
                              {tr('Next Page', 'अगला पृष्ठ')}
                            </VFButton>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </>
              );
            })()}
          </div>
        ) : isContentGroupView ? (
          /* E-CONTENT: Compact Filter Bar (No unwanted title header) + Dropdowns */
          <div className="space-y-2">
            {(() => {
              const targetId = focusedChild?.id ?? allChildren[0]?.id;
              const doneDict = targetId ? consumedMap[targetId] ?? {} : {};
              const completedCount = scopedContent.filter((r) => Boolean(doneDict[r.id])).length;
              const pct = scopedContent.length > 0 ? Math.round((completedCount / scopedContent.length) * 100) : 0;
              const watchableQueue: WatchableContentItem[] = activeSubjectItems.map((res) => ({
                ...res,
                kind: classifyContentKind(res),
              }));

              return (
                <>
                  {/* Compact toolbar: Subject dropdown + Type dropdown + Progress + Search */}
                  <div className="rounded-[4px] border border-border bg-white p-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="w-44 shrink-0">
                        <VFSelect
                          size="sm"
                          value={selectedSubject ?? '__all__'}
                          onChange={(e) => {
                            const val = String(e.target.value);
                            setSelectedSubject(val === '__all__' ? null : val);
                          }}
                          options={[
                            { value: '__all__', label: `${tr('All Subjects', 'सभी विषय')} (${scopedContent.length})` },
                            ...subjectGroups.map((g) => ({ value: g.subject, label: `${g.subject} (${g.items.length})` })),
                          ]}
                        />
                      </div>
                      <div className="w-36 shrink-0">
                        <VFSelect
                          size="sm"
                          value={effectiveContentKind}
                          onChange={(e) => {
                            const next = String(e.target.value) as ContentTagKind;
                            setContentKindFilter(next);
                            if (activeView !== 'content') {
                              go('/', {
                                view:
                                  next === 'youtube'
                                    ? 'content-youtube'
                                    : next === 'video'
                                      ? 'content-video'
                                      : next === 'blog'
                                        ? 'content-blog'
                                        : next === 'pdf'
                                          ? 'content-pdf'
                                          : 'content',
                              });
                            }
                          }}
                          options={[
                            { value: 'all', label: tr('All Types', 'सभी प्रकार') },
                            { value: 'youtube', label: 'YouTube' },
                            { value: 'video', label: tr('Videos', 'वीडियो') },
                            { value: 'blog', label: tr('Blogs', 'ब्लॉग') },
                            { value: 'pdf', label: tr('PDFs', 'PDF') },
                          ]}
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap ml-auto">
                      {scopedContent.length > 0 && (
                        <div className="flex items-center gap-2 rounded-[3px] border border-emerald-200 bg-emerald-50/70 px-2.5 h-8">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                          <div className="w-16 h-1.5 rounded-[2px] bg-emerald-200/80 overflow-hidden">
                            <div className="h-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-[11px] font-mono font-bold text-emerald-900 whitespace-nowrap">
                            {completedCount}/{scopedContent.length} ({pct}%)
                          </span>
                        </div>
                      )}
                      <VFSearchBar
                        size="sm"
                        showShortcut={false}
                        value={contentSearch}
                        onChange={setContentSearch}
                        onSearch={setContentSearch}
                        placeholder={tr('Search lessons, teachers…', 'पाठ या शिक्षक खोजें…')}
                        className="w-full sm:w-56"
                      />
                    </div>
                  </div>

                  {/* YouTube 16:9 Thumbnail Grid */}
                  {activeSubjectItems.length === 0 ? (
                    <VFCard bodyClassName="p-8">
                      <VFEmptyState
                        compact
                        title={
                          scopedContent.length === 0
                            ? tr('No lessons published yet', 'अभी कोई विषय सामग्री नहीं है')
                            : tr('No items match this filter', 'कोई सामग्री नहीं मिली')
                        }
                        description={
                          scopedContent.length === 0
                            ? tr(
                                'Teachers can tag YouTube videos, blogs, uploaded videos, and notes for your class.',
                                'शिक्षकों द्वारा जोड़े गए वीडियो, ब्लॉग व नोट्स यहाँ दिखेंगे।',
                              )
                            : tr('Try another subject chip, type filter, or search query.', 'दूसरा विषय या फ़िल्टर आज़माएँ।')
                        }
                      />
                    </VFCard>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                      {watchableQueue.map((res) => {
                        const meta = contentKindMeta[res.kind];
                        const isDone = Boolean(targetId && consumedMap[targetId]?.[res.id]);
                        const ytThumb = getYouTubeThumbUrl(res.file_url);
                        const avatarTone = SUBJECT_AVATAR_STYLES[hashIndex(res.subject || res.title, SUBJECT_AVATAR_STYLES.length)];

                        const thumbGradient =
                          res.kind === 'youtube'
                            ? 'from-rose-900 via-slate-900 to-black'
                            : res.kind === 'video'
                              ? 'from-blue-900 via-slate-900 to-black'
                              : res.kind === 'blog'
                                ? 'from-emerald-800 via-teal-950 to-slate-950'
                                : 'from-indigo-800 via-slate-900 to-slate-950';

                        const badgeBg =
                          res.kind === 'youtube'
                            ? 'bg-rose-600 text-white'
                            : res.kind === 'video'
                              ? 'bg-blue-600 text-white'
                              : res.kind === 'blog'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-indigo-600 text-white';

                        const handleOpenPrimary = () => {
                          markContentConsumed(targetId, res.id);
                          if (res.kind === 'youtube' || res.kind === 'video') {
                            setActiveWatchItem(res);
                          } else if (res.kind === 'pdf') {
                            setReaderBook({
                              title: res.title,
                              author: res.uploaded_by,
                              category: `${res.subject} · ${res.resource_type}`,
                              pdfUrl: res.file_url || undefined,
                              summary: res.note_body,
                            });
                          } else if (res.file_url) {
                            window.open(res.file_url, '_blank', 'noopener,noreferrer');
                          }
                        };

                        return (
                          <div
                            key={res.id}
                            className="group rounded-[4px] border border-border bg-white overflow-hidden flex flex-col hover:border-slate-300 hover:shadow-md transition-all"
                          >
                            {/* 16:9 Media Thumbnail */}
                            <button
                              type="button"
                              onClick={handleOpenPrimary}
                              className={cn(
                                'relative aspect-video w-full overflow-hidden bg-gradient-to-br text-white cursor-pointer',
                                thumbGradient,
                              )}
                            >
                              {ytThumb ? (
                                <img
                                  src={ytThumb}
                                  alt={res.title}
                                  className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-4">
                                  <div className="h-11 w-11 rounded-[4px] bg-white/15 backdrop-blur-[1px] flex items-center justify-center border border-white/25">
                                    {res.kind === 'video' ? (
                                      <Play className="h-5 w-5 fill-white text-white ml-0.5" />
                                    ) : res.kind === 'blog' ? (
                                      <Globe className="h-5 w-5 text-white" />
                                    ) : (
                                      <FileText className="h-5 w-5 text-white" />
                                    )}
                                  </div>
                                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-white/80 truncate max-w-full">
                                    {res.subject || tr('Study Material', 'अध्ययन सामग्री')}
                                  </span>
                                </div>
                              )}

                              {/* Hover play overlay */}
                              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                                {(res.kind === 'youtube' || res.kind === 'video') && (
                                  <span className="h-11 w-11 rounded-[4px] bg-rose-600/95 text-white flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100 transition-all">
                                    <Play className="h-5 w-5 fill-white ml-0.5" />
                                  </span>
                                )}
                              </div>

                              {/* Watched indicator */}
                              {isDone && (
                                <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-[4px] bg-emerald-600/95 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                                  <CheckCircle2 className="h-3 w-3" />
                                  {tr('Done', 'पूर्ण')}
                                </span>
                              )}

                              {/* Type corner chip */}
                              <span
                                className={cn(
                                  'absolute bottom-2 right-2 rounded-[3px] px-1.5 py-0.5 text-[9.5px] font-black uppercase tracking-wider shadow',
                                  badgeBg,
                                )}
                              >
                                {res.kind === 'youtube'
                                  ? 'YouTube'
                                  : res.kind === 'video'
                                    ? tr('Video', 'वीडियो')
                                    : res.kind === 'blog'
                                      ? tr('Blog', 'ब्लॉग')
                                      : 'PDF'}
                              </span>
                            </button>

                            {/* Card Meta Row (YouTube style) */}
                            <div className="p-3.5 flex flex-col flex-1 gap-2.5">
                              <div className="flex items-start gap-2.5">
                                <span
                                  className={cn(
                                    'h-8 w-8 rounded-[4px] border shrink-0 flex items-center justify-center text-[11px] font-black uppercase',
                                    avatarTone,
                                  )}
                                >
                                  {(res.subject || 'G').slice(0, 2)}
                                </span>
                                <div className="min-w-0 flex-1 space-y-1">
                                  <button
                                    type="button"
                                    onClick={handleOpenPrimary}
                                    className="text-left text-[13px] font-bold text-foreground leading-snug line-clamp-2 hover:text-primary cursor-pointer"
                                  >
                                    {res.title}
                                  </button>
                                  <div className="text-[11px] text-muted-foreground truncate">
                                    {res.uploaded_by}
                                  </div>
                                  <div className="text-[10.5px] text-muted-foreground flex items-center gap-1 flex-wrap">
                                    <span className="font-semibold text-slate-600">{res.subject}</span>
                                    <span>·</span>
                                    <span>{meta.label}</span>
                                    {res.created_at && (
                                      <>
                                        <span>·</span>
                                        <span>{formatDate(res.created_at)}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="mt-auto pt-2.5 border-t border-border/70 flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => markContentConsumed(targetId, res.id, true)}
                                  className={cn(
                                    'inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer',
                                    isDone ? 'text-emerald-700' : 'text-muted-foreground hover:text-foreground',
                                  )}
                                >
                                  <CheckCircle2 className={cn('h-3.5 w-3.5', isDone && 'fill-emerald-100')} />
                                  {isDone ? tr('Watched', 'पूर्ण') : tr('Mark done', 'पूर्ण करें')}
                                </button>
                                <button
                                  type="button"
                                  onClick={handleOpenPrimary}
                                  className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
                                >
                                  {res.kind === 'youtube' || res.kind === 'video' ? (
                                    <>
                                      <Play className="h-3 w-3" />
                                      {tr('Watch', 'देखें')}
                                    </>
                                  ) : res.kind === 'pdf' ? (
                                    <>
                                      <BookOpen className="h-3 w-3" />
                                      {tr('Read PDF', 'PDF पढ़ें')}
                                    </>
                                  ) : (
                                    <>
                                      <ExternalLink className="h-3 w-3" />
                                      {tr('Read Blog', 'लेख पढ़ें')}
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              );
            })()}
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

            {/* Top Row: My Information / Student Information + Quick Access */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2">
              <div className="lg:col-span-7">
                <VFCard bodyClassName="p-0 overflow-hidden" className="h-full">
                  <SectionHeader
                    icon={<IdCard className="h-3.5 w-3.5 text-primary" />}
                    title={
                      isParent
                        ? tr('Student Information', 'विद्यार्थी विवरण')
                        : tr('My Information', 'मेरी जानकारी')
                    }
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
                  <div className="p-2.5 space-y-2">
                    <div className="flex items-center gap-2.5">
                      <VFAvatar src={focusedChild.avatar_url || undefined} alt={focusedChild.full_name} fallback={focusedChild.full_name} size="lg" />
                      <div className="min-w-0">
                        <h3 className="text-sm font-black text-foreground truncate">{focusedChild.full_name}</h3>
                        <p className="text-xs text-muted-foreground truncate">{data.school_name || 'AdarshFlow'}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="rounded-[4px] border border-border bg-slate-50 px-2.5 py-1.5">
                        <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Class & Section', 'कक्षा व वर्ग')}</div>
                        <div className="font-bold text-foreground truncate">{focusedChild.class_section || '—'}</div>
                      </div>
                      <div className="rounded-[4px] border border-border bg-slate-50 px-2.5 py-1.5">
                        <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Admission #', 'प्रवेश क्र.')}</div>
                        <div className="font-mono font-bold text-foreground truncate">{focusedChild.admission_number || '—'}</div>
                      </div>
                      <div className="rounded-[4px] border border-border bg-slate-50 px-2.5 py-1.5">
                        <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Roll No.', 'रोल नंबर')}</div>
                        <div className="font-mono font-bold text-foreground truncate">{focusedChild.roll_number || '—'}</div>
                      </div>
                      <div className="rounded-[4px] border border-border bg-slate-50 px-2.5 py-1.5">
                        <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('House', 'सदन')}</div>
                        <div className="font-bold text-foreground truncate">{focusedChild.house_name || '—'}</div>
                      </div>
                    </div>
                    {(focusedChild.transport || focusedChild.hostel) && (
                      <div className="pt-1.5 border-t border-border/70 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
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
              </div>

              <div className="lg:col-span-5">
                <VFCard bodyClassName="p-0 overflow-hidden" className="h-full">
                  <SectionHeader
                    icon={<Layers className="h-3.5 w-3.5 text-primary" />}
                    title={tr('Quick Access', 'त्वरित पहुँच')}
                  />
                  <div className="p-2.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2">
                    {quickTiles.map((tile) => {
                      const Icon = tile.icon;
                      return (
                        <button
                          key={tile.view}
                          type="button"
                          onClick={() => go('/', { view: tile.view })}
                          className="flex items-center gap-2 p-2 rounded-[4px] border border-border bg-white hover:bg-slate-50 hover:border-primary/40 transition-colors text-left cursor-pointer"
                        >
                          <div className={cn('h-7 w-7 rounded-[4px] border flex items-center justify-center shrink-0', tile.accent)}>
                            <Icon className="h-3.5 w-3.5" />
                          </div>
                          <span className="text-xs font-bold text-foreground truncate">{tile.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </VFCard>
              </div>
            </div>

            {/* Vertically Stacked Sections: Recent Exam Marks, Circulars, Homework, and Events */}
            <div className="space-y-2">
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
                  <div className="p-4 text-xs text-muted-foreground">
                    {tr('Published exam results will show here.', 'प्रकाशित परीक्षा परिणाम यहाँ दिखेंगे।')}
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {focusedChild.exam_marks.slice(0, 5).map((m, idx) => {
                      const pct = Number(m.max_marks) > 0 ? Math.round((Number(m.obtained_marks) / Number(m.max_marks)) * 100) : 0;
                      return (
                        <div key={idx} className="px-3 py-2 flex items-center justify-between gap-3 hover:bg-slate-50">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-foreground truncate">{m.subject_name}</div>
                            <div className="text-[11px] text-muted-foreground truncate">{m.examination_name || '—'}</div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-xs font-bold">{m.obtained_marks}/{m.max_marks}</span>
                            <VFBadge variant={pct >= 75 ? 'success' : pct >= 40 ? 'warning' : 'danger'}>
                              {m.grade || `${pct}%`}
                            </VFBadge>
                          </div>
                        </div>
                      );
                    })}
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
                  <div className="p-4 text-xs text-muted-foreground">
                    {tr('No circulars published right now.', 'अभी कोई नोटिस प्रकाशित नहीं है।')}
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {data.circulars.slice(0, 4).map((c, idx) => (
                      <div key={c.id ?? idx} className="px-3 py-2 space-y-0.5 hover:bg-slate-50">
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
                  <div className="p-4 text-xs text-muted-foreground">
                    {tr('No active homework assigned for this class.', 'इस कक्षा के लिए कोई सक्रिय गृहकार्य नहीं है।')}
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {scopeHomework.slice(0, 5).map((hw, idx) => {
                      const kidTag = isAllMode ? findChildNamesForClass(hw.class_section).join(', ') : '';
                      return (
                        <div key={hw.id ?? idx} className="px-3 py-2 flex items-center justify-between gap-3 hover:bg-slate-50">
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
                {(data.events ?? []).length === 0 ? (
                  <div className="p-4 text-xs text-muted-foreground">
                    {tr('No upcoming events scheduled.', 'कोई आगामी कार्यक्रम निर्धारित नहीं है।')}
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {data.events.slice(0, 5).map((ev, idx) => (
                      <div key={ev.id ?? idx} className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50">
                        <span className="text-xs font-medium text-foreground truncate">{ev.title}</span>
                        <span className="text-[11px] font-mono text-muted-foreground shrink-0">{formatDate(ev.start_date)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </VFCard>
            </div>
          </>
        ) : null}
      </div>

      <BookPdfReader
        book={readerBook}
        isHindi={hi}
        onClose={() => setReaderBook(null)}
      />

      <YouTubeContentModal
        item={activeWatchItem}
        queue={scopedContent.map((r) => ({ ...r, kind: classifyContentKind(r) }))}
        isHindi={hi}
        consumedIds={
          (focusedChild?.id ?? allChildren[0]?.id)
            ? consumedMap[focusedChild?.id ?? allChildren[0]?.id] ?? {}
            : {}
        }
        onSelect={(next) => {
          const kidId = focusedChild?.id ?? allChildren[0]?.id;
          markContentConsumed(kidId, next.id);
          setActiveWatchItem(next);
        }}
        onToggleDone={(id) => {
          const kidId = focusedChild?.id ?? allChildren[0]?.id;
          markContentConsumed(kidId, id, true);
        }}
        onClose={() => setActiveWatchItem(null)}
      />
    </VFPageContainer>
  );
}
