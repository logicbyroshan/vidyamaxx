import { useEffect, useState } from 'react';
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
  AlertCircle,
  ArrowRight,
  Award,
  Banknote,
  BookOpen,
  BookOpenCheck,
  Building2,
  Bus,
  Cake,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  ExternalLink,
  FileText,
  FlaskConical,
  Globe,
  GraduationCap,
  Heart,
  Home,
  IdCard,
  IndianRupee,
  Landmark,
  Layers,
  Lock,
  Megaphone,
  MessageSquare,
  Play,
  PlaySquare,
  Printer,
  Receipt,
  RefreshCw,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import { showToast } from '../layouts/ToastContainer';
import { DiscussionBoardPanel } from '../components/academics/DiscussionBoardPanel';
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

type ContentTagKind = 'all' | 'youtube' | 'blog' | 'video' | 'pdf' | 'pyq';

interface PortalFeeReceipt {
  id?: string;
  receipt_number: string;
  amount_inr: string;
  payment_mode?: string;
  period_label?: string;
  cashier_name?: string;
  paid_at?: string | null;
  status?: string;
}

interface PortalInvoice {
  id?: string;
  invoice_number: string;
  period_label?: string;
  payment_plan?: string;
  fee_name?: string;
  fee_category?: string;
  billing_frequency?: string;
  due_date?: string | null;
  created_at?: string | null;
  net_assessed_fee_inr?: string;
  late_fine_inr?: string;
  paid_amount_inr?: string;
  due_amount_inr: string;
  status?: string;
  latest_receipt_number?: string;
  latest_payment_mode?: string;
  latest_paid_at?: string | null;
  receipts?: PortalFeeReceipt[];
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
  const title = (r.title || '').toLowerCase();
  if (
    type.includes('pyq') ||
    type.includes('previous year') ||
    type.includes('past paper') ||
    type.includes('question paper') ||
    title.includes('pyq') ||
    title.includes('previous year') ||
    title.includes('past paper')
  ) {
    return 'pyq';
  }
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
    <div className="px-3 py-1.5 min-h-[2.5rem] border-b border-slate-200 bg-white flex items-center justify-between gap-2 shrink-0">
      <h2 className="text-[13px] font-black text-slate-950 tracking-tight leading-none flex items-center gap-2 min-w-0 truncate">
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

  const user = useGlobalStore((s) => s.currentUser);
  const membership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const activeSession = useGlobalStore((s) => s.activeSession);
  const academicSessions = useGlobalStore((s) => s.academicSessions);
  const effectiveRoles = getEffectiveRoles(membership, memberships);
  const isParent = effectiveRoles.includes(ROLES.PARENT);
  const isStudentOnly = effectiveRoles.includes(ROLES.STUDENT) && !isParent;
  const activeBranchId = useGlobalStore((s) => s.activeBranchId);
  const storageScope = `${membership?.school_id ?? 'anon'}:${user?.id ?? 'anon'}`;
  const accountScopeKey = `${membership?.school_id ?? 'anon'}:${activeBranchId ?? 'all'}:${user?.id ?? 'anon'}:${membership?.id ?? 'anon'}`;
  const admitStorageKey = `af:admitcards:v1:${storageScope}`;
  const paySlipsStorageKey = `af:payrequests:v1:${storageScope}`;
  const consumedStorageKey = `af:econtent:consumed:v1:${storageScope}`;

  const [selectedChildId, setSelectedChildId] = useState<string>(isParent ? 'all' : '');
  const [knownChildrenState, setKnownChildrenState] = useState<{
    scope: string;
    items: PortalChild[];
  }>({ scope: accountScopeKey, items: [] });
  const [selectedExamKey, setSelectedExamKey] = useState<string>('');
  const [admitExamName, setAdmitExamName] = useState<string>('');
  const [admitSession, setAdmitSession] = useState<string>(activeSession || '2026-2027');
  const readScopedJson = <T,>(key: string, fallback: T): T => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  };
  type SavedAdmitCard = {
    id: string;
    studentId: string;
    studentName: string;
    admNo: string;
    classSection: string;
    rollNo: string;
    examName: string;
    session: string;
    issuedAt: string;
  };
  type SavedPaySlip = {
    refCode: string;
    createdAt: string;
    method: 'upi' | 'online' | 'rtgs' | 'cheque' | 'cash';
    instrumentRef?: string;
    totalAmount: number;
    items: Array<{
      studentId?: string;
      invoiceNumber: string;
      label: string;
      childName: string;
      classSection: string;
      amount: number;
    }>;
  };
  const [savedAdmitCards, setSavedAdmitCards] = useState<SavedAdmitCard[]>(() =>
    readScopedJson<SavedAdmitCard[]>(admitStorageKey, []),
  );
  const [selectedPayInvoiceNos, setSelectedPayInvoiceNos] = useState<Record<string, boolean>>({});
  const [activePayKeys, setActivePayKeys] = useState<string[] | null>(null);
  const [payMethod, setPayMethod] = useState<'upi' | 'online' | 'rtgs' | 'cheque' | 'cash'>('upi');
  const [payInstrumentRef, setPayInstrumentRef] = useState('');
  const [isPaySlipOpen, setIsPaySlipOpen] = useState(false);
  const [payRefCode, setPayRefCode] = useState('');
  const [savedPaySlips, setSavedPaySlips] = useState<SavedPaySlip[]>(() =>
    readScopedJson<SavedPaySlip[]>(paySlipsStorageKey, []),
  );
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryCategory, setLibraryCategory] = useState('all');
  const [libraryPage, setLibraryPage] = useState(1);
  const [readerBook, setReaderBook] = useState<ReaderBookItem | null>(null);
  const [activeWatchItem, setActiveWatchItem] = useState<WatchableContentItem | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [contentKindFilter, setContentKindFilter] = useState<ContentTagKind>('all');
  const [contentSearch, setContentSearch] = useState('');
  const [wishedNames, setWishedNames] = useState<string[]>([]);
  const [hallTicketDeclared, setHallTicketDeclared] = useState<Record<string, boolean>>({});
  // E-Content consumption tracker persisted strictly per school + user + student
  const [consumedMap, setConsumedMap] = useState<Record<string, Record<string, string>>>(() =>
    readScopedJson<Record<string, Record<string, string>>>(consumedStorageKey, {}),
  );

  // Reset all child- and account-scoped UI state whenever user/school/branch/membership changes.
  useEffect(() => {
    setSelectedChildId(isParent ? 'all' : '');
    setKnownChildrenState({ scope: accountScopeKey, items: [] });
    setSelectedExamKey('');
    setAdmitExamName('');
    setSelectedPayInvoiceNos({});
    setActivePayKeys(null);
    setIsPaySlipOpen(false);
    setPayRefCode('');
    setPayInstrumentRef('');
    setLibrarySearch('');
    setLibraryCategory('all');
    setLibraryPage(1);
    setReaderBook(null);
    setActiveWatchItem(null);
    setSelectedSubject(null);
    setContentKindFilter('all');
    setContentSearch('');
    setWishedNames([]);
    setHallTicketDeclared({});
    setSavedAdmitCards(readScopedJson<SavedAdmitCard[]>(admitStorageKey, []));
    setSavedPaySlips(readScopedJson<SavedPaySlip[]>(paySlipsStorageKey, []));
    setConsumedMap(readScopedJson<Record<string, Record<string, string>>>(consumedStorageKey, {}));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountScopeKey, isParent]);

  const handleSelectChild = (nextId: string) => {
    if (!isParent) return;
    if (nextId === selectedChildId) return;
    setSelectedChildId(nextId);
    setSelectedExamKey('');
    setAdmitExamName('');
    setSelectedPayInvoiceNos({});
    setActivePayKeys(null);
    setIsPaySlipOpen(false);
    setPayRefCode('');
    setPayInstrumentRef('');
    setReaderBook(null);
    setActiveWatchItem(null);
    setSelectedSubject(null);
    setHallTicketDeclared({});
  };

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
        window.localStorage.setItem(consumedStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota issues.
      }
      return next;
    });
  };

  const requestedStudentId =
    isParent && !isStudentOnly && selectedChildId && selectedChildId !== 'all'
      ? selectedChildId
      : undefined;

  const { data, isError, error, refetch, isFetching } = useQuery({
    queryKey: [
      'family-overview',
      membership?.school_id,
      activeBranchId,
      user?.id,
      membership?.id,
      requestedStudentId ?? 'all',
    ],
    enabled: Boolean(membership?.school_id),
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<{ data: Overview }>('/api/v1/portal/overview/', {
        signal,
        params: requestedStudentId ? { student_id: requestedStudentId } : undefined,
      });
      return response.data.data;
    },
  });

  useEffect(() => {
    if (data?.children && !requestedStudentId) {
      setKnownChildrenState({ scope: accountScopeKey, items: data.children });
    } else if (data?.children && knownChildrenState.scope !== accountScopeKey) {
      setKnownChildrenState({ scope: accountScopeKey, items: data.children });
    }
  }, [accountScopeKey, data?.children, knownChildrenState.scope, requestedStudentId]);

  const errorStatus = (error as { response?: { status?: number } } | null)?.response?.status;
  const isForbiddenError = errorStatus === 403;

  const allChildren = data?.children ?? [];
  const switcherChildren =
    knownChildrenState.scope === accountScopeKey && knownChildrenState.items.length > 0
      ? knownChildrenState.items
      : allChildren;
  const hasMultipleChildren = isParent && switcherChildren.length > 1;
  const isAllMode = isParent && allChildren.length > 1 && selectedChildId === 'all';
  const focusedChild = isAllMode
    ? undefined
    : !isParent || selectedChildId === 'all'
      ? allChildren.length === 1
        ? allChildren[0]
        : undefined
      : allChildren.find((item) => item.id === selectedChildId);
  const hasUnauthorizedChildSelection = Boolean(
    data &&
      allChildren.length > 0 &&
      isParent &&
      selectedChildId !== 'all' &&
      !focusedChild,
  );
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
  const totalLoans = scopeChildren.reduce((sum, c) => sum + (c.library_loans?.length ?? 0), 0);

  const avgAttendance = (() => {
    const vals = scopeChildren
      .map((c) => (c.attendance_pct !== null && c.attendance_pct !== undefined ? Number(c.attendance_pct) : NaN))
      .filter((n) => !Number.isNaN(n));
    if (vals.length === 0) return null;
    return (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1).replace(/\.0$/, '');
  })();

  const quickTiles: Array<{
    key: string;
    label: string;
    icon: typeof Bus;
    route: string;
    view: string;
    accent: string;
  }> = [
    { key: 'attendance', label: tr('Attendance', 'उपस्थिति'), icon: CalendarCheck, route: '/attendance', view: 'family', accent: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
    { key: 'leaves', label: tr('Leave Requests', 'अवकाश आवेदन'), icon: Calendar, route: '/attendance', view: 'leaves', accent: 'text-amber-700 bg-amber-50 border-amber-200' },
    { key: 'timetable', label: tr('Timetable', 'समय-सारणी'), icon: Clock, route: '/timetable', view: 'grid', accent: 'text-cyan-700 bg-cyan-50 border-cyan-200' },
    { key: 'homework', label: tr('Homework', 'होमवर्क'), icon: BookOpenCheck, route: '/homework', view: 'review', accent: 'text-purple-700 bg-purple-50 border-purple-200' },
    { key: 'fees', label: tr('Fees Status', 'फीस स्थिति'), icon: IndianRupee, route: '/', view: 'fees', accent: 'text-orange-700 bg-orange-50 border-orange-200' },
    { key: 'fee-history', label: tr('Fee History', 'शुल्क इतिहास'), icon: Receipt, route: '/', view: 'fee-history', accent: 'text-teal-700 bg-teal-50 border-teal-200' },
    { key: 'exams', label: tr('Exams & Results', 'परीक्षा परिणाम'), icon: GraduationCap, route: '/', view: 'exams', accent: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
    { key: 'circulars', label: tr('Circulars', 'सूचनाएँ'), icon: Megaphone, route: '/', view: 'circulars', accent: 'text-blue-700 bg-blue-50 border-blue-200' },
    { key: 'transport', label: tr('Live Bus', 'लाइव बस'), icon: Bus, route: '/', view: 'transport', accent: 'text-amber-700 bg-amber-50 border-amber-200' },
    { key: 'library', label: tr('E-Library', 'ई-लाइब्रेरी'), icon: BookOpen, route: '/', view: 'library', accent: 'text-blue-700 bg-blue-50 border-blue-200' },
    { key: 'content', label: tr('E-Content', 'ई-सामग्री'), icon: Layers, route: '/', view: 'content', accent: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
    { key: 'discussions', label: tr('Discussions', 'चर्चा मंच'), icon: MessageSquare, route: '/', view: 'discussions', accent: 'text-rose-700 bg-rose-50 border-rose-200' },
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

  // Group E-Content by Subject with YouTube / Blog / Video / PDF / PYQ counts
  const subjectGroups = Array.from(
    scopedContent.reduce((acc, item) => {
      const key = item.subject || tr('General', 'सामान्य');
      const existing = acc.get(key) ?? { subject: key, items: [] as PortalResource[], youtube: 0, blog: 0, video: 0, pdf: 0, pyq: 0 };
      const kind = classifyContentKind(item);
      existing.items.push(item);
      existing[kind] += 1;
      acc.set(key, existing);
      return acc;
    }, new Map<string, { subject: string; items: PortalResource[]; youtube: number; blog: number; video: number; pdf: number; pyq: number }>()).values(),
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
    pyq: {
      label: tr('PYQs / Past Papers', 'PYQ / पिछले प्रश्न-पत्र'),
      icon: <Award className="h-4 w-4 text-amber-700" />,
      badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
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
                onClick={() => handleSelectChild('all')}
                className={cn(
                  'inline-flex items-center gap-2 px-3 py-1.5 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
                  isAllMode
                    ? 'bg-primary border-orange-800 text-white shadow-2xs'
                    : 'bg-card border-border text-foreground hover:border-primary/40',
                )}
              >
                <Users className="h-3.5 w-3.5" />
                {tr(`All Children (${switcherChildren.length})`, `सभी बच्चे (${switcherChildren.length})`)}
              </button>
              {switcherChildren.map((c) => {
                const isSelected = selectedChildId === c.id;
                const feeDue = childFeeTotals(c).due;
                const attNum = c.attendance_pct !== null && c.attendance_pct !== undefined ? Number(c.attendance_pct) : null;
                const needsAttention = feeDue > 0 || (attNum !== null && attNum < 75);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectChild(c.id)}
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
          <VFCard className="border border-destructive/40" bodyClassName="p-2.5 space-y-2">
            <p role="alert" className="text-sm font-medium text-destructive">
              {isForbiddenError
                ? tr(
                    'Access denied. You do not have permission to view this student record.',
                    'पहुँच अस्वीकृत। आपको इस विद्यार्थी रिकॉर्ड को देखने की अनुमति नहीं है।',
                  )
                : tr('School records could not be loaded.', 'स्कूल रिकॉर्ड उपलब्ध नहीं हैं।')}
            </p>
            <div className="flex items-center gap-2">
              {isForbiddenError && isParent && selectedChildId !== 'all' && (
                <VFButton size="sm" variant="outline" onClick={() => handleSelectChild('all')}>
                  {tr('View Linked Children', 'जुड़े बच्चे देखें')}
                </VFButton>
              )}
              {membership?.school_id && (
                <VFButton size="sm" disabled={isFetching} onClick={() => void refetch()}>
                  {tr('Retry', 'पुनः प्रयास करें')}
                </VFButton>
              )}
            </div>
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
        ) : hasUnauthorizedChildSelection ? (
          <VFCard className="border border-destructive/40" bodyClassName="p-3 space-y-2">
            <VFEmptyState
              compact
              title={tr('Student access denied', 'विद्यार्थी पहुँच अस्वीकृत')}
              description={tr(
                'The selected student is not linked to your account.',
                'चयनित विद्यार्थी आपके खाते से जुड़ा नहीं है।',
              )}
            />
            {isParent && (
              <div className="flex justify-center">
                <VFButton size="sm" variant="outline" onClick={() => handleSelectChild('all')}>
                  {tr('Return to Linked Children', 'जुड़े बच्चों पर वापस जाएँ')}
                </VFButton>
              </div>
            )}
          </VFCard>
        ) : activeView === 'discussions' ? (
          <DiscussionBoardPanel compact />
        ) : isExamsGroupView ? (
          /* EXAMS: Controlled by Sidebar Dropdown (Exam Results, Grading System, Admit Card) */
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 flex-wrap rounded-[4px] border border-border bg-white p-1.5">
              {(
                [
                  { id: 'exams', label: tr('Exam Results', 'परीक्षा परिणाम') },
                  { id: 'grading', label: tr('Grading System', 'ग्रेडिंग प्रणाली') },
                  { id: 'admit-card', label: tr('Admit Card', 'प्रवेश पत्र') },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => go('/', { view: tab.id })}
                  className={cn(
                    'px-3 py-1 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
                    activeView === tab.id
                      ? 'bg-primary border-orange-800 text-white'
                      : 'bg-white border-border text-foreground hover:bg-slate-50',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {activeView === 'exams' ? (
              (() => {
                // Ensure a parent viewing "All Children" never mixes marks of 2 kids into one marksheet
                const studentForSheet = isAllMode ? undefined : focusedChild;
                const sheetMarksPool = studentForSheet
                  ? (studentForSheet.exam_marks ?? []).map((m) => ({
                      ...m,
                      childName: studentForSheet.full_name,
                      classSection: studentForSheet.class_section,
                    }))
                  : [];
                const examOptions = Array.from(
                  new Set(
                    sheetMarksPool
                      .map((m) => (m.examination_name || m.examination_code || '').trim())
                      .filter(Boolean),
                  ),
                );
                const activeExam =
                  selectedExamKey && examOptions.includes(selectedExamKey)
                    ? selectedExamKey
                    : examOptions[0] || '';
                const marksForExam = activeExam
                  ? sheetMarksPool.filter((m) => (m.examination_name || m.examination_code || '').trim() === activeExam)
                  : sheetMarksPool;
                const totalMax = marksForExam.reduce((sum, m) => sum + (Number(m.max_marks) || 0), 0);
                const totalObt = marksForExam.reduce((sum, m) => sum + (Number(m.obtained_marks) || 0), 0);
                const overallPct = totalMax > 0 ? ((totalObt / totalMax) * 100) : 0;
                const overallPctStr = overallPct.toFixed(2);
                const isPass = totalMax > 0 && overallPct >= 33 && marksForExam.every((m) => {
                  const mx = Number(m.max_marks) || 0;
                  return mx === 0 || (Number(m.obtained_marks) / mx) * 100 >= 33;
                });
                const resolvedBand = gradingBands.find((b) => {
                  const min = b.min_pct ?? b.minPct ?? 0;
                  const max = b.max_pct ?? b.maxPct ?? 100;
                  return overallPct >= min && overallPct <= max;
                });
                const overallGrade = resolvedBand?.grade || (isPass ? 'P' : 'F');
                const schoolTitle = data.school_name || 'AdarshFlow Institution';

                const handleExportEResult = () => {
                  const rowsHtml = marksForExam
                    .map(
                      (m, idx) => `<tr>
                        <td style="padding:8px 10px;border:1px solid #334155;text-align:center;">${idx + 1}</td>
                        <td style="padding:8px 10px;border:1px solid #334155;font-weight:600;">${escapeHtml(m.subject_name)}</td>
                        <td style="padding:8px 10px;border:1px solid #334155;text-align:center;font-family:monospace;">${escapeHtml(String(m.max_marks))}</td>
                        <td style="padding:8px 10px;border:1px solid #334155;text-align:center;font-family:monospace;font-weight:700;">${escapeHtml(String(m.obtained_marks))}</td>
                        <td style="padding:8px 10px;border:1px solid #334155;text-align:center;font-weight:700;">${escapeHtml(m.grade || '—')}</td>
                      </tr>`,
                    )
                    .join('');
                  printHtmlViaIframe(`<!doctype html><html><head><meta charset="utf-8" /><title>${escapeHtml(activeExam || 'Exam Result')} - ${escapeHtml(studentForSheet?.full_name || '')}</title></head>
                    <body style="font-family:system-ui,-apple-system,sans-serif;padding:24px;color:#0f172a;margin:0;">
                      <div style="border:2px solid #1e293b;padding:20px;max-width:780px;margin:0 auto;">
                        <div style="text-align:center;border-bottom:2px solid #1e293b;padding-bottom:12px;margin-bottom:14px;">
                          <h1 style="margin:0;font-size:20px;font-weight:900;letter-spacing:0.5px;text-transform:uppercase;">${escapeHtml(schoolTitle)}</h1>
                          <div style="font-size:12px;font-weight:700;margin-top:6px;text-transform:uppercase;color:#334155;">RESULT OF ${escapeHtml(activeExam || 'EXAMINATION')} · ${escapeHtml(activeSession || '2026-2027')}</div>
                        </div>
                        <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px;">
                          <tr>
                            <td style="padding:6px 10px;border:1px solid #475569;width:55%;"><strong>Student's Name :</strong> ${escapeHtml(studentForSheet?.full_name || '—')}</td>
                            <td style="padding:6px 10px;border:1px solid #475569;"><strong>Class :</strong> ${escapeHtml(studentForSheet?.class_section || '—')}</td>
                          </tr>
                          <tr>
                            <td style="padding:6px 10px;border:1px solid #475569;"><strong>Admission No :</strong> ${escapeHtml(studentForSheet?.admission_number || '—')}</td>
                            <td style="padding:6px 10px;border:1px solid #475569;"><strong>Roll No :</strong> ${escapeHtml(studentForSheet?.roll_number || '—')}</td>
                          </tr>
                          <tr>
                            <td style="padding:6px 10px;border:1px solid #475569;"><strong>Academic Year :</strong> ${escapeHtml(activeSession || '2026-2027')}</td>
                            <td style="padding:6px 10px;border:1px solid #475569;"><strong>House :</strong> ${escapeHtml(studentForSheet?.house_name || '—')}</td>
                          </tr>
                        </table>
                        <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
                          <thead>
                            <tr style="background:#475569;color:#ffffff;">
                              <th style="padding:8px 10px;border:1px solid #334155;width:48px;">SN</th>
                              <th style="padding:8px 10px;border:1px solid #334155;text-align:left;">SUBJECTS</th>
                              <th style="padding:8px 10px;border:1px solid #334155;width:130px;">MAX MARKS</th>
                              <th style="padding:8px 10px;border:1px solid #334155;width:130px;">OBTAINED</th>
                              <th style="padding:8px 10px;border:1px solid #334155;width:80px;">GRADE</th>
                            </tr>
                          </thead>
                          <tbody>${rowsHtml}</tbody>
                          <tfoot>
                            <tr style="background:#e0f2fe;">
                              <td colspan="5" style="padding:9px 10px;border:1px solid #334155;text-align:center;font-weight:800;font-size:13px;">Marks Obtained : ${totalObt} Out Of ${totalMax}</td>
                            </tr>
                          </tfoot>
                        </table>
                        <div style="margin-top:12px;border:1px solid #475569;background:#fefce8;padding:10px 14px;display:flex;justify-content:space-between;font-size:13px;font-weight:800;">
                          <span>Percentage : ${overallPctStr}%</span>
                          <span>Grade : ${escapeHtml(overallGrade)}</span>
                          <span style="color:${isPass ? '#047857' : '#be123c'};">Result : ${isPass ? 'PASS' : 'FAIL'}</span>
                        </div>
                        <div style="margin-top:16px;padding:8px 12px;border:1px solid #cbd5e1;background:#f8fafc;border-radius:4px;font-size:11px;color:#334155;display:flex;justify-content:space-between;align-items:center;">
                          <span><strong>Digitally Issued Result</strong> · ${escapeHtml(schoolTitle)}</span>
                          <span>Generated: ${escapeHtml(new Date().toLocaleDateString('en-IN'))}</span>
                        </div>
                        <p style="margin-top:10px;font-size:10px;color:#64748b;"><strong>Note:</strong> This is a computer-generated digital result for immediate student reference. No physical signature or office seal is required.</p>
                      </div>
                    </body></html>`);
                };

                if (isAllMode) {
                  return (
                    <VFCard bodyClassName="p-3 space-y-2.5">
                      <VFEmptyState
                        compact
                        title={tr('Select a child to view marksheet', 'अंकतालिका देखने के लिए बच्चा चुनें')}
                        description={tr(
                          'Exam results are displayed one student at a time so marks are never mixed.',
                          'अंक मिश्रित न हों, इसलिए परीक्षा परिणाम एक समय में एक ही बच्चे के दिखाए जाते हैं।',
                        )}
                      />
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {allChildren.map((c) => (
                          <VFButton
                            key={c.id}
                            size="sm"
                            variant="outline"
                            onClick={() => handleSelectChild(c.id)}
                          >
                            {c.full_name} ({c.class_section})
                          </VFButton>
                        ))}
                      </div>
                    </VFCard>
                  );
                }

                return (
                  <>
                    {/* Compact Header: Exam Dropdown + Export E-Result */}
                    <div className="rounded-[4px] border border-border bg-white p-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        {isAllMode && studentForSheet && (
                          <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-orange-200 bg-orange-50 px-2.5 h-8 text-xs font-bold text-orange-900">
                            <GraduationCap className="h-3.5 w-3.5 text-primary" />
                            {studentForSheet.full_name}
                          </span>
                        )}
                        <div className="w-64 sm:w-72 shrink-0">
                          <VFSelect
                            size="sm"
                            value={activeExam}
                            onChange={(e) => setSelectedExamKey(String(e.target.value))}
                            options={
                              examOptions.length > 0
                                ? examOptions.map((name) => ({ value: name, label: name }))
                                : [{ value: '', label: tr('No exams published yet', 'कोई परीक्षा प्रकाशित नहीं') }]
                            }
                            placeholder={tr('Select Examination', 'परीक्षा चुनें')}
                          />
                        </div>
                      </div>
                      <VFButton
                        size="sm"
                        disabled={marksForExam.length === 0}
                        leftIcon={<Printer className="h-3.5 w-3.5" />}
                        onClick={handleExportEResult}
                      >
                        {tr('Export E-Result', 'ई-रिजल्ट डाउनलोड')}
                      </VFButton>
                    </div>

                    {marksForExam.length === 0 ? (
                      <VFCard bodyClassName="p-3">
                        <VFEmptyState
                          compact
                          title={tr('No published marks yet', 'अभी कोई प्रकाशित अंक नहीं हैं')}
                          description={tr('Results will appear here once your school publishes them.', 'स्कूल द्वारा परिणाम घोषित होने के बाद यहाँ दिखेंगे।')}
                        />
                      </VFCard>
                    ) : (
                      /* Refined Institutional Marksheet View (full bordered official layout in Export E-Result) */
                      <VFCard className="border border-border bg-white overflow-hidden rounded-[4px] shadow-xs" bodyClassName="p-0">
                        {/* Clean Institutional Banner */}
                        <div className="bg-slate-50 border-b border-border px-4 py-3 text-center space-y-0.5">
                          <h2 className="text-lg font-black uppercase tracking-wide text-slate-950">
                            {schoolTitle}
                          </h2>
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                            {tr('Result of', 'परीक्षा परिणाम:')} {activeExam || tr('Examination', 'परीक्षा')} · {activeSession || '2026-2027'}
                          </p>
                        </div>

                        <div className="p-3 sm:p-3.5 space-y-3">
                          {/* Student Details Clean 2-Column Grid */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 rounded-[4px] border border-slate-200 bg-slate-50/40 overflow-hidden text-xs">
                            <div className="px-3 py-2 border-b border-slate-200 sm:border-r">
                              <span className="font-semibold text-slate-500">{tr("Student's Name", 'विद्यार्थी का नाम')} : </span>
                              <span className="font-black text-slate-950 uppercase">{studentForSheet?.full_name || '—'}</span>
                            </div>
                            <div className="px-3 py-2 border-b border-slate-200">
                              <span className="font-semibold text-slate-500">{tr('Class & Section', 'कक्षा व वर्ग')} : </span>
                              <span className="font-bold text-slate-950">{studentForSheet?.class_section || '—'}</span>
                            </div>
                            <div className="px-3 py-2 border-b border-slate-200 sm:border-r">
                              <span className="font-semibold text-slate-500">{tr('Admission No', 'प्रवेश क्रमांक')} : </span>
                              <span className="font-mono font-bold text-slate-950">{studentForSheet?.admission_number || '—'}</span>
                            </div>
                            <div className="px-3 py-2 border-b border-slate-200">
                              <span className="font-semibold text-slate-500">{tr('Roll No', 'रोल नंबर')} : </span>
                              <span className="font-mono font-bold text-slate-950">{studentForSheet?.roll_number || '—'}</span>
                            </div>
                            <div className="px-3 py-2 border-b sm:border-b-0 border-slate-200 sm:border-r">
                              <span className="font-semibold text-slate-500">{tr('Academic Year', 'शैक्षणिक सत्र')} : </span>
                              <span className="font-mono font-bold text-slate-950">{activeSession || '2026-2027'}</span>
                            </div>
                            <div className="px-3 py-2">
                              <span className="font-semibold text-slate-500">{tr('House', 'सदन')} : </span>
                              <span className="font-bold text-slate-950">{studentForSheet?.house_name || '—'}</span>
                            </div>
                          </div>

                          {/* Subject Marks Table */}
                          <div className="overflow-x-auto rounded-[4px] border border-slate-200">
                            <table className="w-full border-collapse text-xs">
                              <thead>
                                <tr className="bg-slate-700 text-white uppercase tracking-wider">
                                  <th className="py-2 px-2.5 border-r border-slate-600 text-center w-12 font-bold">SN</th>
                                  <th className="py-2 px-3 border-r border-slate-600 text-left font-bold">{tr('Subjects', 'विषय')}</th>
                                  <th className="py-2 px-2.5 border-r border-slate-600 text-center w-32 font-bold">{tr('Maximum Marks', 'अधिकतम अंक')}</th>
                                  <th className="py-2 px-2.5 border-r border-slate-600 text-center w-32 font-bold">{tr('Obtained Marks', 'प्राप्तांक')}</th>
                                  <th className="py-2 px-2.5 text-center w-24 font-bold">{tr('Grade', 'ग्रेड')}</th>
                                </tr>
                              </thead>
                              <tbody>
                                {marksForExam.map((m, idx) => (
                                  <tr key={idx} className={cn('border-t border-slate-200', idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70')}>
                                    <td className="py-2 px-2.5 border-r border-slate-200 text-center font-mono text-slate-600">{idx + 1}</td>
                                    <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-950">{m.subject_name}</td>
                                    <td className="py-2 px-2.5 border-r border-slate-200 text-center font-mono font-semibold text-slate-700">{m.max_marks}</td>
                                    <td className="py-2 px-2.5 border-r border-slate-200 text-center font-mono font-black text-slate-950">{m.obtained_marks}</td>
                                    <td className="py-2 px-2.5 text-center font-mono font-bold text-slate-900">{m.grade || '—'}</td>
                                  </tr>
                                ))}
                              </tbody>
                              <tfoot>
                                <tr className="bg-sky-50 border-t border-slate-300">
                                  <td colSpan={5} className="py-2 px-3 text-center text-sm font-black text-slate-950">
                                    {tr('Marks Obtained', 'कुल प्राप्तांक')} : {totalObt} {tr('Out Of', 'में से')} {totalMax}
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>

                          {/* Result Summary Strip */}
                          <div className="rounded-[4px] border border-amber-200 bg-amber-50/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-sm font-black">
                            <span className="text-slate-950 font-mono">
                              {tr('Percentage', 'प्रतिशत')} : {overallPctStr}%
                            </span>
                            <span className="text-slate-800 font-mono">
                              {tr('Grade', 'ग्रेड')} : {overallGrade}
                            </span>
                            <span className={cn('px-2.5 py-0.5 rounded-[3px] text-xs font-black', isPass ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white')}>
                              {tr('Result', 'परिणाम')} : {isPass ? tr('PASS', 'उत्तीर्ण') : tr('FAIL', 'अनुत्तीर्ण')}
                            </span>
                          </div>

                          {/* Digital Issuance Footer */}
                          <div className="rounded-[4px] border border-slate-200 bg-slate-50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                            <span>
                              <strong className="text-slate-800">{tr('Digitally Issued Result', 'डिजिटल रूप से जारी परिणाम')}</strong>
                              {' · '}
                              {schoolTitle}
                            </span>
                            <span className="font-medium">
                              {tr('Computer-generated · No physical seal or signature required', 'कंप्यूटर-जनित · मुहर या हस्ताक्षर की आवश्यकता नहीं')}
                            </span>
                          </div>
                        </div>
                      </VFCard>
                    )}
                  </>
                );
              })()
            ) : activeView === 'grading' ? (
              /* Clean Visual Grading Scale Table */
              <VFCard bodyClassName="p-0 overflow-hidden">
                <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell className="w-24" align="center">{tr('Grade', 'ग्रेड')}</VFTableHeaderCell>
                      <VFTableHeaderCell className="w-40">{tr('Score Range', 'अंक सीमा')}</VFTableHeaderCell>
                      <VFTableHeaderCell className="min-w-[180px]">{tr('Percentage Scale', 'प्रतिशत पैमाना')}</VFTableHeaderCell>
                      <VFTableHeaderCell className="w-28" align="center">{tr('Grade Point', 'ग्रेड पॉइंट')}</VFTableHeaderCell>
                      <VFTableHeaderCell className="w-32" align="center">{tr('Standing', 'स्थिति')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Description / Remark', 'विवरण / टिप्पणी')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {gradingBands.map((b, idx) => {
                      const min = b.min_pct ?? b.minPct ?? 0;
                      const max = b.max_pct ?? b.maxPct ?? 100;
                      const pts = b.points ?? b.gpa ?? '—';
                      const isTop = min >= 81;
                      const isGood = min >= 61 && min < 81;
                      const isMid = min >= 33 && min < 61;
                      const badgeCls = isTop
                        ? 'bg-emerald-600 text-white'
                        : isGood
                          ? 'bg-blue-600 text-white'
                          : isMid
                            ? 'bg-amber-600 text-white'
                            : 'bg-rose-600 text-white';
                      const barCls = isTop
                        ? 'bg-emerald-600'
                        : isGood
                          ? 'bg-blue-600'
                          : isMid
                            ? 'bg-amber-500'
                            : 'bg-rose-600';
                      const standing = isTop
                        ? { label: tr('Distinction', 'विशिष्ट'), variant: 'success' as const }
                        : isGood
                          ? { label: tr('First Div.', 'प्रथम श्रेणी'), variant: 'info' as const }
                          : isMid
                            ? { label: tr('Pass', 'उत्तीर्ण'), variant: 'warning' as const }
                            : { label: tr('Below Pass', 'सुधार आवश्यक'), variant: 'danger' as const };

                      return (
                        <VFTableRow key={`${b.grade}-${idx}`}>
                          <VFTableCell align="center">
                            <span className={cn('inline-flex items-center justify-center min-w-[44px] px-2.5 py-1 rounded-[3px] font-mono text-xs font-black', badgeCls)}>
                              {b.grade}
                            </span>
                          </VFTableCell>
                          <VFTableCell className="font-mono text-xs font-black text-slate-950 whitespace-nowrap">
                            {min}% – {max}%
                          </VFTableCell>
                          <VFTableCell>
                            <div className="w-full h-2.5 rounded-[2px] bg-slate-200/80 overflow-hidden relative">
                              <div
                                className={cn('h-full absolute top-0 rounded-[2px]', barCls)}
                                style={{ left: `${min}%`, width: `${Math.max(4, max - min)}%` }}
                              />
                            </div>
                          </VFTableCell>
                          <VFTableCell align="center" className="font-mono text-xs font-black text-slate-900">
                            {pts}
                          </VFTableCell>
                          <VFTableCell align="center">
                            <VFBadge variant={standing.variant}>{standing.label}</VFBadge>
                          </VFTableCell>
                          <VFTableCell className="text-xs font-medium text-slate-700">
                            {b.remark || b.description || '—'}
                          </VFTableCell>
                        </VFTableRow>
                      );
                    })}
                  </VFTableBody>
                </VFTable>
                <div className="px-3 py-2 border-t border-border bg-slate-50 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>
                      {tr(
                        'Minimum 33% marks are required in each subject to pass the examination.',
                        'परीक्षा में उत्तीर्ण होने के लिए प्रत्येक विषय में न्यूनतम 33% अंक आवश्यक हैं।',
                      )}
                    </span>
                  </div>
                  {!(data?.grading_scale && data.grading_scale.length > 0) && (
                    <span className="text-[11px] text-muted-foreground">
                      {tr('Standard reference grading scale', 'मानक संदर्भ ग्रेडिंग पैमाना')}
                    </span>
                  )}
                </div>
              </VFCard>
            ) : (
              /* Admit Card / Hall Ticket: Exam + Session Selector, Fee Clearance Check, Request & Saved Re-Downloads */
              (() => {
                const examList = Array.from(
                  new Set([
                    ...flatMarks.map((m) => (m.examination_name || m.examination_code || '').trim()).filter(Boolean),
                    'Mid-Term Examination',
                    'Annual Examination',
                    'Unit Test I',
                  ]),
                );
                const chosenExam = admitExamName || examList[0];
                const sessionList = academicSessions.length > 0 ? academicSessions : [activeSession || '2026-2027'];
                const chosenSession = admitSession || sessionList[0];

                const printSavedAdmitCard = (card: (typeof savedAdmitCards)[number]) => {
                  printHtmlViaIframe(`<!doctype html><html><head><meta charset="utf-8" /><title>Admit Card - ${escapeHtml(card.studentName)}</title></head>
                    <body style="font-family:system-ui,sans-serif;padding:24px;color:#0f172a;">
                      <div style="border:2px solid #1e293b;padding:20px;max-width:720px;margin:0 auto;">
                        <div style="text-align:center;border-bottom:2px solid #c2410c;padding-bottom:10px;margin-bottom:14px;">
                          <h1 style="margin:0;font-size:19px;text-transform:uppercase;">${escapeHtml(data.school_name || 'AdarshFlow School')}</h1>
                          <div style="font-size:12px;font-weight:700;color:#c2410c;margin-top:4px;">ADMIT CARD / HALL TICKET · ${escapeHtml(card.examName)} (${escapeHtml(card.session)})</div>
                        </div>
                        <table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:18px;">
                          <tr><td style="padding:7px 10px;border:1px solid #475569;"><strong>Student Name:</strong> ${escapeHtml(card.studentName)}</td><td style="padding:7px 10px;border:1px solid #475569;"><strong>Class:</strong> ${escapeHtml(card.classSection)}</td></tr>
                          <tr><td style="padding:7px 10px;border:1px solid #475569;"><strong>Admission No:</strong> ${escapeHtml(card.admNo)}</td><td style="padding:7px 10px;border:1px solid #475569;"><strong>Roll No:</strong> ${escapeHtml(card.rollNo)}</td></tr>
                          <tr><td style="padding:7px 10px;border:1px solid #475569;"><strong>Examination:</strong> ${escapeHtml(card.examName)}</td><td style="padding:7px 10px;border:1px solid #475569;"><strong>Session:</strong> ${escapeHtml(card.session)}</td></tr>
                        </table>
                        <div style="font-size:11px;color:#334155;margin-top:12px;line-height:1.6;">
                          <strong>Instructions:</strong>
                          <div>• Carry this admit card and school ID card to the examination hall.</div>
                          <div>• Report at least 20 minutes prior to the scheduled exam time.</div>
                          <div>• Electronic gadgets and smartwatches are strictly prohibited.</div>
                        </div>
                        <div style="margin-top:16px;padding:8px 12px;border:1px solid #cbd5e1;background:#f8fafc;border-radius:4px;font-size:11px;color:#334155;display:flex;justify-content:space-between;align-items:center;">
                          <span><strong>Digitally Issued Admit Card</strong> · Issued: ${escapeHtml(new Date(card.issuedAt).toLocaleDateString('en-IN'))}</span>
                          <span>No physical seal or signature required</span>
                        </div>
                      </div>
                    </body></html>`);
                };

                const saveAndDownload = (c: PortalChild) => {
                  const id = `${c.id}::${chosenExam}::${chosenSession}`;
                  const newCard = {
                    id,
                    studentId: c.id,
                    studentName: c.full_name,
                    admNo: c.admission_number || '—',
                    classSection: c.class_section || '—',
                    rollNo: c.roll_number || '—',
                    examName: chosenExam,
                    session: chosenSession,
                    issuedAt: new Date().toISOString(),
                  };
                  setSavedAdmitCards((prev) => {
                    const next = [newCard, ...prev.filter((item) => item.id !== id)];
                    try {
                      window.localStorage.setItem(admitStorageKey, JSON.stringify(next));
                    } catch {
                      // ignore storage error
                    }
                    return next;
                  });
                  showToast({
                    type: 'success',
                    title: tr('Admit card generated & saved!', 'प्रवेश पत्र तैयार व सेव हो गया!'),
                  });
                  printSavedAdmitCard(newCard);
                };

                const relevantSaved = savedAdmitCards.filter((card) =>
                  scopeChildren.some((c) => c.id === card.studentId),
                );

                return (
                  <div className="space-y-2">
                    {/* Select Exam & Session Toolbar */}
                    <div className="rounded-[4px] border border-border bg-white p-2 flex flex-wrap items-center gap-2">
                      <div className="w-60 shrink-0">
                        <VFSelect
                          size="sm"
                          value={chosenExam}
                          onChange={(e) => setAdmitExamName(String(e.target.value))}
                          options={examList.map((ex) => ({ value: ex, label: ex }))}
                          placeholder={tr('Select Examination', 'परीक्षा चुनें')}
                        />
                      </div>
                      <div className="w-40 shrink-0">
                        <VFSelect
                          size="sm"
                          value={chosenSession}
                          onChange={(e) => setAdmitSession(String(e.target.value))}
                          options={sessionList.map((sess) => ({ value: sess, label: sess }))}
                          placeholder={tr('Select Session', 'सत्र चुनें')}
                        />
                      </div>
                    </div>

                    {/* Fee Status & Request Cards */}
                    {scopeChildren.map((c) => {
                      const fee = childFeeTotals(c);
                      const feeCleared = fee.due <= 0;
                      const cardId = `${c.id}::${chosenExam}::${chosenSession}`;
                      const existing = savedAdmitCards.find((x) => x.id === cardId);
                      const declared = Boolean(hallTicketDeclared[cardId]);

                      return (
                        <VFCard key={c.id} bodyClassName="p-2.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <VFAvatar src={c.avatar_url || undefined} alt={c.full_name} fallback={c.full_name} size="md" />
                              <div className="min-w-0">
                                <div className="text-sm font-black text-foreground truncate">{c.full_name}</div>
                                <div className="text-xs text-muted-foreground font-mono">
                                  {chosenExam} · {chosenSession}
                                </div>
                              </div>
                            </div>
                            <VFBadge variant={feeCleared ? 'success' : 'warning'} className="text-[11px]">
                              {feeCleared
                                ? tr('Fees Cleared · Ready', 'शुल्क चुकता · तैयार')
                                : `${tr('Fee Due', 'बकाया शुल्क')}: ${currency.format(fee.due)}`}
                            </VFBadge>
                          </div>

                          {!feeCleared ? (
                            <div className="rounded-[4px] border border-amber-300 bg-amber-50 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 text-amber-950">
                                <Lock className="h-4 w-4 text-amber-700 shrink-0" />
                                <span>
                                  {tr(
                                    'Please clear pending fees before requesting or downloading your admit card.',
                                    'प्रवेश पत्र डाउनलोड करने से पहले कृपया बकाया शुल्क जमा करें।',
                                  )}
                                </span>
                              </div>
                              <VFButton size="sm" onClick={() => go('/', { view: 'pay-fees' })}>
                                {tr('Pay Fees', 'शुल्क भुगतान')}
                              </VFButton>
                            </div>
                          ) : existing ? (
                            <div className="rounded-[4px] border border-emerald-300 bg-emerald-50 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 text-emerald-950 font-semibold">
                                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                                <span>
                                  {tr('Admit card already generated & saved.', 'प्रवेश पत्र पहले से सेव है।')}
                                </span>
                              </div>
                              <VFButton
                                size="sm"
                                leftIcon={<Printer className="h-3.5 w-3.5" />}
                                onClick={() => printSavedAdmitCard(existing)}
                              >
                                {tr('Download / Print Again', 'फिर डाउनलोड / प्रिंट करें')}
                              </VFButton>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer rounded-[4px] border border-border bg-slate-50 p-2">
                                <input
                                  type="checkbox"
                                  checked={declared}
                                  onChange={(e) =>
                                    setHallTicketDeclared((prev) => ({ ...prev, [cardId]: e.target.checked }))
                                  }
                                />
                                <span>
                                  {tr(
                                    `I confirm student details (${c.full_name}, Adm: ${c.admission_number || '—'}, Roll: ${c.roll_number || '—'}) are correct for ${chosenExam}.`,
                                    `मैं पुष्टि करता हूँ कि ${chosenExam} के लिए विद्यार्थी विवरण सही है।`,
                                  )}
                                </span>
                              </label>
                              <div className="flex justify-end">
                                <VFButton
                                  size="sm"
                                  disabled={!declared}
                                  leftIcon={<IdCard className="h-3.5 w-3.5" />}
                                  onClick={() => saveAndDownload(c)}
                                >
                                  {tr('Request & Download Admit Card', 'प्रवेश पत्र प्राप्त करें')}
                                </VFButton>
                              </div>
                            </div>
                          )}
                        </VFCard>
                      );
                    })}

                    {/* Saved / Re-downloadable Admit Cards List */}
                    {relevantSaved.length > 0 && (
                      <VFCard bodyClassName="p-0 overflow-hidden">
                        <SectionHeader
                          icon={<IdCard className="h-3.5 w-3.5 text-primary" />}
                          title={tr('Saved Admit Cards (Re-download Anytime)', 'सेव किए गए प्रवेश पत्र')}
                        />
                        <div className="divide-y divide-border">
                          {relevantSaved.map((card) => (
                            <div key={card.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-slate-50">
                              <div className="min-w-0">
                                <div className="font-bold text-foreground truncate">{card.examName} · {card.session}</div>
                                <div className="text-[11px] text-muted-foreground font-mono">
                                  {card.studentName} · {tr('Issued', 'जारी')}: {new Date(card.issuedAt).toLocaleDateString('en-IN')}
                                </div>
                              </div>
                              <VFButton
                                size="sm"
                                variant="outline"
                                leftIcon={<Printer className="h-3.5 w-3.5" />}
                                onClick={() => printSavedAdmitCard(card)}
                              >
                                {tr('Download', 'डाउनलोड')}
                              </VFButton>
                            </div>
                          ))}
                        </div>
                      </VFCard>
                    )}
                  </div>
                );
              })()
            )}
          </div>
        ) : isFeesGroupView ? (
          (() => {
            type FlatInv = (typeof flatInvoices)[number];
            const invKey = (inv: FlatInv) => `${inv.childName}::${inv.invoice_number}`;
            const todayIso = new Date().toISOString().slice(0, 10);
            const currentCalMonth = new Date().getMonth(); // 0=Jan..11=Dec

            const ACADEMIC_MONTHS = [
              { key: 'apr', monthIndex: 3, shortEn: 'Apr', fullEn: 'April', shortHi: 'अप्रै', fullHi: 'अप्रैल' },
              { key: 'may', monthIndex: 4, shortEn: 'May', fullEn: 'May', shortHi: 'मई', fullHi: 'मई' },
              { key: 'jun', monthIndex: 5, shortEn: 'Jun', fullEn: 'June', shortHi: 'जून', fullHi: 'जून' },
              { key: 'jul', monthIndex: 6, shortEn: 'Jul', fullEn: 'July', shortHi: 'जुला', fullHi: 'जुलाई' },
              { key: 'aug', monthIndex: 7, shortEn: 'Aug', fullEn: 'August', shortHi: 'अग', fullHi: 'अगस्त' },
              { key: 'sep', monthIndex: 8, shortEn: 'Sep', fullEn: 'September', shortHi: 'सित', fullHi: 'सितंबर' },
              { key: 'oct', monthIndex: 9, shortEn: 'Oct', fullEn: 'October', shortHi: 'अक्टू', fullHi: 'अक्टूबर' },
              { key: 'nov', monthIndex: 10, shortEn: 'Nov', fullEn: 'November', shortHi: 'नव', fullHi: 'नवंबर' },
              { key: 'dec', monthIndex: 11, shortEn: 'Dec', fullEn: 'December', shortHi: 'दिस', fullHi: 'दिसंबर' },
              { key: 'jan', monthIndex: 0, shortEn: 'Jan', fullEn: 'January', shortHi: 'जन', fullHi: 'जनवरी' },
              { key: 'feb', monthIndex: 1, shortEn: 'Feb', fullEn: 'February', shortHi: 'फ़र', fullHi: 'फ़रवरी' },
              { key: 'mar', monthIndex: 2, shortEn: 'Mar', fullEn: 'March', shortHi: 'मार्च', fullHi: 'मार्च' },
            ];
            const academicPosByCal = new Map(ACADEMIC_MONTHS.map((m, idx) => [m.monthIndex, idx]));
            const currentAcademicPos = academicPosByCal.get(currentCalMonth) ?? 0;

            const classifyFeeHead = (inv: FlatInv) => {
              const hay = `${inv.fee_name ?? ''} ${inv.fee_category ?? ''} ${inv.period_label ?? ''} ${inv.payment_plan ?? ''}`.toLowerCase();
              if (/exam|board|assessment|test\s*fee|hall\s*ticket/.test(hay)) {
                return { kind: 'exam', label: tr('Exam Fee', 'परीक्षा शुल्क'), Icon: FileText, boxCls: 'bg-blue-50 text-blue-700 border-blue-200' };
              }
              if (/transport|bus|route|conveyance/.test(hay)) {
                return { kind: 'transport', label: tr('Transport Fee', 'परिवहन शुल्क'), Icon: Bus, boxCls: 'bg-teal-50 text-teal-700 border-teal-200' };
              }
              if (/hostel|boarding|mess|dorm/.test(hay)) {
                return { kind: 'hostel', label: tr('Hostel Fee', 'छात्रावास शुल्क'), Icon: Building2, boxCls: 'bg-purple-50 text-purple-700 border-purple-200' };
              }
              if (/lab|tech|computer|science|practical/.test(hay)) {
                return { kind: 'lab', label: tr('Lab & Tech Fee', 'लैब व तकनीक शुल्क'), Icon: FlaskConical, boxCls: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
              }
              if (/library|book/.test(hay)) {
                return { kind: 'library', label: tr('Library Fee', 'पुस्तकालय शुल्क'), Icon: BookOpenCheck, boxCls: 'bg-amber-50 text-amber-800 border-amber-200' };
              }
              if (/admission|registration|enrol/.test(hay)) {
                return { kind: 'admission', label: tr('Admission Fee', 'प्रवेश शुल्क'), Icon: IdCard, boxCls: 'bg-cyan-50 text-cyan-800 border-cyan-200' };
              }
              if (/annual|development|building|activity|sport|misc|other/.test(hay)) {
                return { kind: 'other', label: inv.fee_name || inv.fee_category || tr('Annual / Other Fee', 'वार्षिक / अन्य शुल्क'), Icon: Receipt, boxCls: 'bg-orange-50 text-orange-700 border-orange-200' };
              }
              return { kind: 'tuition', label: inv.fee_name || tr('Tuition Fee', 'शिक्षण शुल्क'), Icon: IndianRupee, boxCls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
            };

            const detectInvoiceMonths = (inv: FlatInv): { positions: number[]; span: 'single' | 'multi' | 'none' } => {
              const txt = `${inv.period_label ?? ''} ${inv.fee_name ?? ''}`.toLowerCase();
              const matched: number[] = [];
              ACADEMIC_MONTHS.forEach((m, pos) => {
                const re = new RegExp(`\\b(${m.shortEn.toLowerCase()}|${m.fullEn.toLowerCase()})\\b`);
                if (re.test(txt)) matched.push(pos);
              });
              if (matched.length === 1) return { positions: matched, span: 'single' };
              if (matched.length > 1) return { positions: matched, span: 'multi' };
              if (/\bq1\b|quarter\s*1|1st\s*quarter/.test(txt)) return { positions: [0, 1, 2], span: 'multi' };
              if (/\bq2\b|quarter\s*2|2nd\s*quarter/.test(txt)) return { positions: [3, 4, 5], span: 'multi' };
              if (/\bq3\b|quarter\s*3|3rd\s*quarter/.test(txt)) return { positions: [6, 7, 8], span: 'multi' };
              if (/\bq4\b|quarter\s*4|4th\s*quarter/.test(txt)) return { positions: [9, 10, 11], span: 'multi' };
              if (/term\s*1|1st\s*term|sem(ester)?\s*1|half\s*1/.test(txt)) return { positions: [0, 1, 2, 3, 4, 5], span: 'multi' };
              if (/term\s*2|2nd\s*term|sem(ester)?\s*2|half\s*2/.test(txt)) return { positions: [6, 7, 8, 9, 10, 11], span: 'multi' };
              if (/annual|yearly|full\s*year/.test(txt) || inv.billing_frequency === 'annual') {
                return { positions: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], span: 'multi' };
              }
              if (inv.due_date && (inv.billing_frequency === 'monthly' || /month/i.test(inv.payment_plan ?? ''))) {
                const dt = new Date(inv.due_date);
                if (!Number.isNaN(dt.getTime())) {
                  const pos = academicPosByCal.get(dt.getMonth());
                  if (pos !== undefined) return { positions: [pos], span: 'single' };
                }
              }
              return { positions: [], span: 'none' };
            };

            const getModeBadgeMeta = (rawMode?: string | null) => {
              const m = (rawMode ?? '').trim().toLowerCase();
              if (!m) return { label: '—', cls: 'bg-slate-50 text-slate-500 border-slate-200', Icon: null as typeof Wallet | null };
              if (/cash|counter/.test(m)) {
                return { label: tr('Cash', 'नकद'), cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', Icon: Banknote };
              }
              if (/cheq|check|dd|draft/.test(m)) {
                return { label: tr('Cheque', 'चेक'), cls: 'bg-sky-50 text-sky-700 border-sky-200', Icon: FileText };
              }
              if (/rtgs|neft|imps|bank|transfer/.test(m)) {
                return { label: 'RTGS / NEFT', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200', Icon: Landmark };
              }
              if (/upi|qr|gpay|phonepe|paytm/.test(m)) {
                return { label: 'UPI / QR', cls: 'bg-violet-50 text-violet-700 border-violet-200', Icon: Wallet };
              }
              if (/online|card|net\s*bank|razorpay|gateway|stripe/.test(m)) {
                return { label: tr('Online', 'ऑनलाइन'), cls: 'bg-blue-50 text-blue-700 border-blue-200', Icon: CreditCard };
              }
              return { label: rawMode || '—', cls: 'bg-slate-100 text-slate-700 border-slate-200', Icon: Receipt };
            };

            const dueInvoices = flatInvoices.filter((inv) => (Number(inv.due_amount_inr) || 0) > 0);
            const selectedDueInvoices = dueInvoices.filter((inv) => {
              const key = invKey(inv);
              return activePayKeys ? activePayKeys.includes(key) : (selectedPayInvoiceNos[key] ?? false);
            });
            const batchSelectedInvoices = dueInvoices.filter((inv) => selectedPayInvoiceNos[invKey(inv)] ?? false);
            const batchSelectedTotal = batchSelectedInvoices.reduce((s, inv) => s + (Number(inv.due_amount_inr) || 0), 0);
            const drawerInvoices = activePayKeys
              ? dueInvoices.filter((inv) => activePayKeys.includes(invKey(inv)))
              : selectedDueInvoices;
            const drawerPayTotal = drawerInvoices.reduce((s, inv) => s + (Number(inv.due_amount_inr) || 0), 0);

            const methodLabels: Record<typeof payMethod, string> = {
              upi: 'UPI / QR',
              online: tr('Online / Card / NetBanking', 'ऑनलाइन / कार्ड / नेटबैंकिंग'),
              rtgs: 'RTGS / NEFT',
              cheque: tr('Cheque / DD', 'चेक / डीडी'),
              cash: tr('Cash (School Counter)', 'नकद (स्कूल काउंटर)'),
            };
            const methodOptions: Array<{
              id: typeof payMethod;
              label: string;
              hint: string;
              Icon: typeof Wallet;
            }> = [
              { id: 'upi', label: 'UPI / QR', hint: tr('GPay, PhonePe, Paytm', 'GPay, PhonePe, Paytm'), Icon: Wallet },
              { id: 'online', label: tr('Online / Card', 'ऑनलाइन / कार्ड'), hint: tr('Debit/Credit/NetBanking', 'डेबिट/क्रेडिट/नेटबैंकिंग'), Icon: CreditCard },
              { id: 'rtgs', label: 'RTGS / NEFT', hint: tr('Bank transfer with UTR', 'UTR सहित बैंक ट्रांसफर'), Icon: Landmark },
              { id: 'cheque', label: tr('Cheque', 'चेक'), hint: tr('Bank cheque at office', 'कार्यालय में बैंक चेक'), Icon: FileText },
              { id: 'cash', label: tr('Cash', 'नकद'), hint: tr('School fee counter', 'स्कूल शुल्क काउंटर'), Icon: Banknote },
            ];

            const openPayDrawerForKeys = (keys: string[]) => {
              if (keys.length === 0) return;
              const code = `AF-PAY-${Date.now().toString(36).toUpperCase().slice(-7)}`;
              setActivePayKeys(keys);
              setPayRefCode(code);
              setPayInstrumentRef('');
              setIsPaySlipOpen(true);
            };

            const handlePrintChallan = (
              itemsToPrint: Array<{
                invoice_number: string;
                childName: string;
                classSection: string;
                label: string;
                assessed: number;
                paid: number;
                due: number;
                lateFine?: number;
                paymentMode?: string;
                dateStr?: string;
                receiptNumber?: string;
                cashierName?: string;
              }>,
              ref: string,
              opts: { isReceipt: boolean; modeLabel?: string; instrumentRef?: string },
            ) => {
              const rowsHtml = itemsToPrint
                .map(
                  (it) => `<tr>
                    <td style="padding:7px 9px;border:1px solid #cbd5e1;font-family:monospace;">${escapeHtml(it.receiptNumber || it.invoice_number)}</td>
                    <td style="padding:7px 9px;border:1px solid #cbd5e1;"><strong>${escapeHtml(it.label)}</strong><div style="font-size:10px;color:#64748b;">${escapeHtml(it.childName)} (${escapeHtml(it.classSection)}) · Inv: ${escapeHtml(it.invoice_number)}</div></td>
                    ${opts.isReceipt ? `<td style="padding:7px 9px;border:1px solid #cbd5e1;">${escapeHtml(it.paymentMode || '—')}</td><td style="padding:7px 9px;border:1px solid #cbd5e1;">${escapeHtml(it.dateStr || '—')}</td>` : ''}
                    <td style="padding:7px 9px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;">${escapeHtml(currency.format(it.assessed + (it.lateFine || 0)))}</td>
                    <td style="padding:7px 9px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;color:#047857;">${escapeHtml(currency.format(it.paid))}</td>
                    <td style="padding:7px 9px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:700;">${escapeHtml(currency.format(it.due))}</td>
                  </tr>`,
                )
                .join('');
              const totalPaidPrint = itemsToPrint.reduce((s, it) => s + it.paid, 0);
              const totalDuePrint = itemsToPrint.reduce((s, it) => s + it.due, 0);
              printHtmlViaIframe(`<!doctype html><html><head><meta charset="utf-8" /><title>${escapeHtml(ref)}</title></head><body style="font-family:system-ui,sans-serif;padding:24px;color:#0f172a;">
                <div style="border-bottom:2px solid #c2410c;padding-bottom:10px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:flex-start;">
                  <div><h2 style="margin:0;font-size:18px;">${escapeHtml(data.school_name || 'AdarshFlow School')}</h2><div style="font-size:12px;color:#475569;">${opts.isReceipt ? 'Official Fee Receipt / Statement' : 'Fee Payment Challan / Request Slip'}</div></div>
                  <div style="text-align:right;font-size:11px;line-height:1.6;"><div><strong>Ref:</strong> ${escapeHtml(ref)}</div><div><strong>Date:</strong> ${escapeHtml(new Date().toLocaleDateString('en-IN'))}</div>${opts.modeLabel ? `<div><strong>Mode:</strong> ${escapeHtml(opts.modeLabel)}</div>` : ''}${opts.instrumentRef ? `<div><strong>Txn / Cheque Ref:</strong> ${escapeHtml(opts.instrumentRef)}</div>` : ''}</div>
                </div>
                <table style="width:100%;border-collapse:collapse;font-size:12px;">
                  <thead><tr style="background:#f8fafc;">
                    <th style="padding:7px 9px;border:1px solid #cbd5e1;text-align:left;">${opts.isReceipt ? 'Receipt / Inv #' : 'Invoice #'}</th>
                    <th style="padding:7px 9px;border:1px solid #cbd5e1;text-align:left;">Fee Head &amp; Student</th>
                    ${opts.isReceipt ? '<th style="padding:7px 9px;border:1px solid #cbd5e1;text-align:left;">Mode</th><th style="padding:7px 9px;border:1px solid #cbd5e1;text-align:left;">Date</th>' : ''}
                    <th style="padding:7px 9px;border:1px solid #cbd5e1;text-align:right;">Assessed</th>
                    <th style="padding:7px 9px;border:1px solid #cbd5e1;text-align:right;">Paid</th>
                    <th style="padding:7px 9px;border:1px solid #cbd5e1;text-align:right;">Due</th>
                  </tr></thead>
                  <tbody>${rowsHtml}</tbody>
                </table>
                <div style="margin-top:14px;text-align:right;font-size:13px;"><strong>${opts.isReceipt ? `Total Paid: ${escapeHtml(currency.format(totalPaidPrint))} · ` : ''}Balance Due: ${escapeHtml(currency.format(totalDuePrint))}</strong></div>
                <div style="margin-top:18px;padding:8px 12px;border:1px solid #cbd5e1;background:#f8fafc;border-radius:4px;font-size:10.5px;color:#334155;display:flex;justify-content:space-between;"><span><strong>Digitally Generated</strong> · ${escapeHtml(data.school_name || 'AdarshFlow School')}</span><span>No physical seal or signature required</span></div>
                <p style="margin-top:8px;font-size:10.5px;color:#64748b;">${opts.isReceipt ? 'Computer-generated fee statement verified against the school fee ledger.' : 'Present this reference slip with your chosen payment mode (UPI, Online, RTGS/NEFT, Cheque, or Cash). Your official digital receipt will be issued after accounts verification.'}</p>
              </body></html>`);
            };

            const printSingleInvoiceReceipt = (inv: FlatInv, rec?: PortalFeeReceipt) => {
              const head = classifyFeeHead(inv);
              const label = inv.period_label ? `${head.label} · ${inv.period_label}` : head.label;
              const assessed = Number(inv.net_assessed_fee_inr ?? inv.due_amount_inr) || 0;
              const paid = rec ? Number(rec.amount_inr) || 0 : Number(inv.paid_amount_inr ?? 0) || 0;
              const due = Number(inv.due_amount_inr) || 0;
              const lateFine = Number(inv.late_fine_inr ?? 0) || 0;
              const modeRaw = rec?.payment_mode || inv.latest_payment_mode || '';
              const modeLabel = modeRaw ? getModeBadgeMeta(modeRaw).label : '—';
              const dateVal = rec?.paid_at || inv.latest_paid_at || inv.due_date || inv.created_at || '';
              handlePrintChallan(
                [
                  {
                    invoice_number: inv.invoice_number,
                    receiptNumber: rec?.receipt_number || inv.latest_receipt_number || undefined,
                    childName: inv.childName,
                    classSection: inv.classSection,
                    label,
                    assessed,
                    lateFine,
                    paid,
                    due,
                    paymentMode: modeLabel,
                    dateStr: dateVal ? formatDate(dateVal) : '—',
                    cashierName: rec?.cashier_name,
                  },
                ],
                rec?.receipt_number || inv.latest_receipt_number || inv.invoice_number,
                { isReceipt: true, modeLabel: modeRaw ? modeLabel : undefined },
              );
            };

            const generateAndSavePaySlip = () => {
              if (drawerInvoices.length === 0) return;
              const record = {
                refCode: payRefCode,
                createdAt: new Date().toISOString(),
                method: payMethod,
                instrumentRef: payInstrumentRef.trim() || undefined,
                totalAmount: drawerPayTotal,
                items: drawerInvoices.map((inv) => {
                  const head = classifyFeeHead(inv);
                  return {
                    studentId: scopeChildren.find((c) => c.full_name === inv.childName && c.class_section === inv.classSection)?.id,
                    invoiceNumber: inv.invoice_number,
                    label: inv.period_label ? `${head.label} · ${inv.period_label}` : head.label,
                    childName: inv.childName,
                    classSection: inv.classSection,
                    amount: Number(inv.due_amount_inr) || 0,
                  };
                }),
              };
              const next = [record, ...savedPaySlips.filter((s) => s.refCode !== payRefCode)].slice(0, 10);
              setSavedPaySlips(next);
              try {
                window.localStorage.setItem(paySlipsStorageKey, JSON.stringify(next));
              } catch {
                // Ignore storage quota issues.
              }
              handlePrintChallan(
                drawerInvoices.map((inv) => {
                  const head = classifyFeeHead(inv);
                  return {
                    invoice_number: inv.invoice_number,
                    childName: inv.childName,
                    classSection: inv.classSection,
                    label: inv.period_label ? `${head.label} · ${inv.period_label}` : head.label,
                    assessed: Number(inv.net_assessed_fee_inr ?? inv.due_amount_inr) || 0,
                    lateFine: Number(inv.late_fine_inr ?? 0) || 0,
                    paid: Number(inv.paid_amount_inr ?? 0) || 0,
                    due: Number(inv.due_amount_inr) || 0,
                  };
                }),
                payRefCode,
                { isReceipt: false, modeLabel: methodLabels[payMethod], instrumentRef: payInstrumentRef.trim() || undefined },
              );
              showToast({
                type: 'success',
                title: tr(`Payment slip ${payRefCode} generated`, `भुगतान पर्ची ${payRefCode} तैयार`),
              });
            };

            // Build 12-month cards + Exam & Other fee cards for Pay Fees view
            const singleMonthInvByPos = new Map<number, FlatInv[]>();
            const multiMonthCoveringByPos = new Map<number, FlatInv[]>();
            const otherFeeInvoices: FlatInv[] = [];

            flatInvoices.forEach((inv) => {
              const head = classifyFeeHead(inv);
              const { positions, span } = detectInvoiceMonths(inv);
              if (head.kind === 'tuition' && span === 'single' && positions.length === 1) {
                const pos = positions[0];
                const list = singleMonthInvByPos.get(pos) ?? [];
                list.push(inv);
                singleMonthInvByPos.set(pos, list);
              } else if (head.kind === 'tuition' && span === 'multi' && positions.length > 1) {
                positions.forEach((pos) => {
                  const list = multiMonthCoveringByPos.get(pos) ?? [];
                  list.push(inv);
                  multiMonthCoveringByPos.set(pos, list);
                });
                otherFeeInvoices.push(inv);
              } else {
                otherFeeInvoices.push(inv);
              }
            });

            // Build Fee History rows: one row per real receipt + any unpaid/receiptless invoice
            type HistoryRow = {
              rowKey: string;
              inv: FlatInv;
              rec?: PortalFeeReceipt;
              receiptNo: string;
              invoiceNo: string;
              feeHead: string;
              periodLabel: string;
              paymentModeRaw: string;
              dateIso: string | null;
              isDueDateLabel: boolean;
              assessed: number;
              paid: number;
              due: number;
              statusLabel: string;
              statusVariant: 'success' | 'warning' | 'danger' | 'default';
            };
            const historyRows: HistoryRow[] = [];
            flatInvoices.forEach((inv) => {
              const head = classifyFeeHead(inv);
              const periodLabel = inv.period_label || inv.payment_plan || '—';
              const assessed = Number(inv.net_assessed_fee_inr ?? inv.due_amount_inr) || 0;
              const totalPaid = Number(inv.paid_amount_inr ?? 0) || 0;
              const due = Number(inv.due_amount_inr) || 0;
              const receipts = inv.receipts ?? [];
              const isOverdue = due > 0 && Boolean(inv.due_date && inv.due_date < todayIso);

              if (receipts.length > 0) {
                receipts.forEach((rec, rIdx) => {
                  historyRows.push({
                    rowKey: `${invKey(inv)}-rec-${rec.receipt_number}-${rIdx}`,
                    inv,
                    rec,
                    receiptNo: rec.receipt_number,
                    invoiceNo: inv.invoice_number,
                    feeHead: head.label,
                    periodLabel: rec.period_label || periodLabel,
                    paymentModeRaw: rec.payment_mode || '',
                    dateIso: rec.paid_at || null,
                    isDueDateLabel: false,
                    assessed,
                    paid: Number(rec.amount_inr) || 0,
                    due: rIdx === 0 ? due : 0,
                    statusLabel: rIdx === 0 && due > 0 ? tr('Partial', 'आंशिक') : tr('Paid', 'भुगतान हुआ'),
                    statusVariant: rIdx === 0 && due > 0 ? 'warning' : 'success',
                  });
                });
                if (due > 0) {
                  historyRows.push({
                    rowKey: `${invKey(inv)}-due-bal`,
                    inv,
                    receiptNo: '—',
                    invoiceNo: inv.invoice_number,
                    feeHead: `${head.label} (${tr('Balance', 'बकाया')})`,
                    periodLabel,
                    paymentModeRaw: '',
                    dateIso: inv.due_date || inv.created_at || null,
                    isDueDateLabel: Boolean(inv.due_date),
                    assessed,
                    paid: totalPaid,
                    due,
                    statusLabel: isOverdue ? tr('Overdue', 'अतिदेय') : tr('Pending', 'बकाया'),
                    statusVariant: isOverdue ? 'danger' : 'warning',
                  });
                }
              } else {
                historyRows.push({
                  rowKey: `${invKey(inv)}-inv`,
                  inv,
                  receiptNo: '—',
                  invoiceNo: inv.invoice_number,
                  feeHead: head.label,
                  periodLabel,
                  paymentModeRaw: inv.latest_payment_mode || '',
                  dateIso: inv.latest_paid_at || inv.due_date || inv.created_at || null,
                  isDueDateLabel: !inv.latest_paid_at && Boolean(inv.due_date),
                  assessed,
                  paid: totalPaid,
                  due,
                  statusLabel:
                    due === 0
                      ? tr('Paid', 'भुगतान हुआ')
                      : totalPaid > 0
                        ? tr('Partial', 'आंशिक')
                        : isOverdue
                          ? tr('Overdue', 'अतिदेय')
                          : tr('Pending', 'बकाया'),
                  statusVariant: due === 0 ? 'success' : isOverdue ? 'danger' : 'warning',
                });
              }
            });
            historyRows.sort((a, b) => (b.dateIso ?? '').localeCompare(a.dateIso ?? ''));
            const totalFeeAssessed = scopeChildren.reduce((s, c) => s + childFeeTotals(c).assessed, 0);
            const totalFeePaid = scopeChildren.reduce((s, c) => s + childFeeTotals(c).paid, 0);
            const scopedSavedPaySlips = savedPaySlips.filter((slip) =>
              slip.items.every((it) =>
                scopeChildren.some((c) =>
                  it.studentId ? it.studentId === c.id : it.childName === c.full_name && it.classSection === c.class_section,
                ),
              ),
            );

            return (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap rounded-[4px] border border-border bg-white p-1.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(
                      [
                        { id: 'fee-history', label: tr('Fee History', 'शुल्क इतिहास') },
                        { id: 'pay-fees', label: tr('Pay Fees', 'शुल्क भुगतान') },
                      ] as const
                    ).map((tab) => {
                      const isActive =
                        tab.id === 'pay-fees'
                          ? activeView === 'pay-fees'
                          : activeView === 'fees' || activeView === 'fee-history';
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => go('/', { view: tab.id })}
                          className={cn(
                            'px-3 py-1 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
                            isActive
                              ? 'bg-primary border-orange-800 text-white'
                              : 'bg-white border-border text-foreground hover:bg-slate-50',
                          )}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <VFStatCard
                    title={tr('Total Assessed', 'कुल निर्धारित शुल्क')}
                    value={currency.format(totalFeeAssessed)}
                    icon={<Receipt className="h-4 w-4" />}
                    accentColor="blue"
                  />
                  <VFStatCard
                    title={tr('Total Paid', 'कुल भुगतान')}
                    value={currency.format(totalFeePaid)}
                    icon={<CheckCircle2 className="h-4 w-4" />}
                    accentColor="emerald"
                  />
                  <VFStatCard
                    title={tr('Balance Due', 'कुल बकाया')}
                    value={currency.format(totalFeeDue)}
                    icon={<IndianRupee className="h-4 w-4" />}
                    accentColor="amber"
                  />
                </div>
                {activeView === 'pay-fees' ? (
                  <>
                    {/* 1. Monthly Fee Cards (Apr - Mar) */}
                    <VFCard bodyClassName="p-0 overflow-hidden">
                      <SectionHeader
                        icon={<Calendar className="h-3.5 w-3.5 text-primary" />}
                        title={tr('Monthly Fee Schedule (Apr – Mar)', 'मासिक शुल्क अनुसूची (अप्रैल – मार्च)')}
                        right={
                          <div className="flex items-center gap-2">
                            <span className="hidden sm:inline text-[11px] text-muted-foreground">
                              {tr('Click any month to pay or print receipt', 'भुगतान या रसीद के लिए माह पर क्लिक करें')}
                            </span>
                            {dueInvoices.length > 0 && (
                              <VFButton
                                size="sm"
                                className="h-7 text-xs"
                                leftIcon={<IndianRupee className="h-3.5 w-3.5" />}
                                onClick={() => openPayDrawerForKeys(dueInvoices.map(invKey))}
                              >
                                {tr('Pay All Due', 'सभी बकाया भुगतान')} ({currency.format(totalFeeDue)})
                              </VFButton>
                            )}
                          </div>
                        }
                      />
                      <div className="p-2.5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
                        {ACADEMIC_MONTHS.map((m, pos) => {
                          const directInvs = singleMonthInvByPos.get(pos) ?? [];
                          const coveringInvs = multiMonthCoveringByPos.get(pos) ?? [];
                          const activeInvs = directInvs.length > 0 ? directInvs : coveringInvs;
                          const isCoveredByMulti = directInvs.length === 0 && coveringInvs.length > 0;
                          const hasAny = activeInvs.length > 0;

                          const monthDue = activeInvs.reduce((s, i) => s + (Number(i.due_amount_inr) || 0), 0);
                          const monthPaid = activeInvs.reduce((s, i) => s + (Number(i.paid_amount_inr ?? 0) || 0), 0);
                          const monthAssessed = activeInvs.reduce((s, i) => s + (Number(i.net_assessed_fee_inr ?? i.due_amount_inr) || 0), 0);
                          const dueInvsInMonth = activeInvs.filter((i) => (Number(i.due_amount_inr) || 0) > 0);
                          const isOverdue =
                            dueInvsInMonth.some((i) => Boolean(i.due_date && i.due_date < todayIso)) ||
                            (dueInvsInMonth.length > 0 && pos < currentAcademicPos);
                          const isCurrent = pos === currentAcademicPos;
                          const monthName = lang === 'hi' ? m.fullHi : m.fullEn;
                          const latestDate = activeInvs.find((i) => i.latest_paid_at)?.latest_paid_at;

                          let borderCls = 'border-slate-300 bg-white';
                          let headerCls = 'bg-slate-200 text-slate-800';
                          let statusText = pos < currentAcademicPos ? tr('Not Billed', 'बिल नहीं') : tr('Upcoming', 'आगामी');
                          let amountCls = 'text-slate-400';
                          let footerCls = 'text-slate-500';
                          let StatusIcon: typeof CheckCircle2 = Clock;

                          if (hasAny && monthDue === 0) {
                            borderCls = 'border-emerald-400 bg-white hover:border-emerald-600 cursor-pointer';
                            headerCls = 'bg-emerald-600 text-white';
                            statusText = isCoveredByMulti ? tr('Paid · Plan', 'चुकता · प्लान') : tr('Paid', 'भुगतान हुआ');
                            amountCls = 'text-emerald-800';
                            footerCls = 'text-emerald-700 font-bold';
                            StatusIcon = CheckCircle2;
                          } else if (hasAny && monthDue > 0 && isOverdue) {
                            borderCls = 'border-rose-400 bg-white hover:border-rose-600 cursor-pointer';
                            headerCls = 'bg-rose-600 text-white';
                            statusText = tr('Overdue', 'अतिदेय');
                            amountCls = 'text-rose-800';
                            footerCls = 'text-rose-700 font-bold';
                            StatusIcon = AlertCircle;
                          } else if (hasAny && monthDue > 0 && monthPaid > 0) {
                            borderCls = 'border-orange-400 bg-white hover:border-orange-600 cursor-pointer';
                            headerCls = 'bg-orange-600 text-white';
                            statusText = tr('Partial', 'आंशिक');
                            amountCls = 'text-orange-900';
                            footerCls = 'text-orange-700 font-bold';
                            StatusIcon = Clock;
                          } else if (hasAny && monthDue > 0) {
                            borderCls = 'border-amber-400 bg-white hover:border-amber-600 cursor-pointer';
                            headerCls = 'bg-amber-600 text-white';
                            statusText = isCurrent ? tr('Due Now', 'देय') : tr('Pending', 'बकाया');
                            amountCls = 'text-amber-950';
                            footerCls = 'text-amber-800 font-bold';
                            StatusIcon = Clock;
                          }

                          return (
                            <button
                              key={m.key}
                              type="button"
                              disabled={!hasAny}
                              onClick={() => {
                                if (!hasAny) return;
                                if (monthDue > 0) {
                                  openPayDrawerForKeys(dueInvsInMonth.map(invKey));
                                } else {
                                  printSingleInvoiceReceipt(activeInvs[0], activeInvs[0].receipts?.[0]);
                                }
                              }}
                              className={cn(
                                'text-left rounded-[4px] border overflow-hidden flex flex-col justify-between min-h-[108px] transition-colors shadow-2xs',
                                borderCls,
                                !hasAny && 'cursor-default',
                              )}
                            >
                              {/* Solid High-Contrast Month Header Strip */}
                              <div className={cn('px-2.5 py-1.5 flex items-center justify-between gap-1.5 w-full', headerCls)}>
                                <span className="text-xs font-black tracking-wide truncate">{monthName}</span>
                                <StatusIcon className="h-3.5 w-3.5 shrink-0" />
                              </div>

                              {/* Crisp White Body */}
                              <div className="px-2.5 py-2 flex-1 flex flex-col justify-between gap-1 w-full bg-white">
                                <div className="space-y-0.5">
                                  {hasAny ? (
                                    isCoveredByMulti ? (
                                      <div className="text-xs font-bold leading-snug text-slate-800 truncate">
                                        {activeInvs[0].period_label || activeInvs[0].payment_plan || tr('Annual/Term', 'वार्षिक/टर्म')}
                                      </div>
                                    ) : (
                                      <div className={cn('font-mono text-base font-black leading-tight', amountCls)}>
                                        {currency.format(monthDue > 0 ? monthDue : monthPaid || monthAssessed)}
                                      </div>
                                    )
                                  ) : (
                                    <div className="text-xs font-semibold text-slate-500">
                                      {isCurrent ? tr('Current Month', 'वर्तमान माह') : '—'}
                                    </div>
                                  )}
                                  {latestDate && monthDue === 0 && (
                                    <div className="text-[11px] font-medium text-slate-600 truncate">{formatDate(latestDate)}</div>
                                  )}
                                </div>

                                <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100">
                                  <span className={cn('text-[10.5px] uppercase tracking-wide font-extrabold', footerCls)}>
                                    {statusText}
                                  </span>
                                  {hasAny && !isCoveredByMulti && dueInvsInMonth.length > 0 && (
                                    <span className="text-[10.5px] font-black text-primary">{tr('Pay →', 'देय →')}</span>
                                  )}
                                  {hasAny && monthDue === 0 && (
                                    <span className="text-[10.5px] font-bold text-emerald-700">{tr('Receipt', 'रसीद')}</span>
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </VFCard>

                    {/* 2. Exam Fee & Other Charges Cards */}
                    <VFCard bodyClassName="p-0 overflow-hidden">
                      <SectionHeader
                        icon={<Receipt className="h-3.5 w-3.5 text-primary" />}
                        title={tr('Exam Fee & Other Charges', 'परीक्षा शुल्क व अन्य शुल्क')}
                        right={
                          otherFeeInvoices.length > 0 ? (
                            <span className="text-[11px] font-semibold text-muted-foreground">
                              {otherFeeInvoices.length} {tr('item(s)', 'मद')}
                            </span>
                          ) : undefined
                        }
                      />
                      {otherFeeInvoices.length === 0 ? (
                        <div className="p-4 text-center text-xs text-muted-foreground">
                          {tr('No separate exam fee or other fee invoices are posted right now.', 'अभी कोई अलग परीक्षा या अन्य शुल्क बिल जारी नहीं हुआ है।')}
                        </div>
                      ) : (
                        <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {otherFeeInvoices.map((inv, idx) => {
                            const key = invKey(inv);
                            const head = classifyFeeHead(inv);
                            const HeadIcon = head.Icon;
                            const due = Number(inv.due_amount_inr) || 0;
                            const paid = Number(inv.paid_amount_inr ?? 0) || 0;
                            const assessed = Number(inv.net_assessed_fee_inr ?? inv.due_amount_inr) || 0;
                            const isOverdue = due > 0 && Boolean(inv.due_date && inv.due_date < todayIso);
                            const isChecked = selectedPayInvoiceNos[key] ?? false;

                            return (
                              <div
                                key={`${key}-${idx}`}
                                className={cn(
                                  'rounded-[4px] border p-2.5 flex flex-col justify-between gap-2 transition-colors bg-white',
                                  due === 0
                                    ? 'border-emerald-200 bg-emerald-50/40'
                                    : isOverdue
                                      ? 'border-rose-300 bg-rose-50/35'
                                      : 'border-amber-300 bg-amber-50/30',
                                )}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-start gap-2 min-w-0">
                                    <div className={cn('h-8 w-8 rounded-[4px] border flex items-center justify-center shrink-0', head.boxCls)}>
                                      <HeadIcon className="h-4 w-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="text-xs font-extrabold text-foreground truncate">{head.label}</div>
                                      <div className="text-[11px] text-muted-foreground truncate">
                                        {inv.period_label || inv.payment_plan || inv.invoice_number}
                                      </div>
                                      {isAllMode && (
                                        <div className="text-[10.5px] font-semibold text-primary truncate">{inv.childName}</div>
                                      )}
                                    </div>
                                  </div>
                                  {due > 0 && (
                                    <VFCheckbox
                                      label=""
                                      aria-label={inv.invoice_number}
                                      checked={isChecked}
                                      onChange={(e) =>
                                        setSelectedPayInvoiceNos((prev) => ({ ...prev, [key]: e.target.checked }))
                                      }
                                    />
                                  )}
                                </div>

                                <div className="grid grid-cols-3 gap-1.5 rounded-[4px] border border-border/70 bg-white/80 px-2 py-1.5 text-[10.5px]">
                                  <div>
                                    <div className="text-muted-foreground">{tr('Total', 'कुल')}</div>
                                    <div className="font-mono font-bold text-foreground">{currency.format(assessed)}</div>
                                  </div>
                                  <div>
                                    <div className="text-muted-foreground">{tr('Paid', 'भुगतान')}</div>
                                    <div className="font-mono font-bold text-emerald-700">{currency.format(paid)}</div>
                                  </div>
                                  <div className="text-right">
                                    <div className="text-muted-foreground">{tr('Due', 'बकाया')}</div>
                                    <div className={cn('font-mono font-black', due > 0 ? 'text-amber-700' : 'text-emerald-700')}>
                                      {currency.format(due)}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between gap-2 pt-0.5">
                                  <div className="min-w-0 text-[10.5px] text-muted-foreground truncate">
                                    <span className="font-mono">{inv.invoice_number}</span>
                                    {inv.due_date && (
                                      <span> · {tr('Due', 'देय')} {formatDate(inv.due_date)}</span>
                                    )}
                                  </div>
                                  {due > 0 ? (
                                    <VFButton
                                      size="sm"
                                      className="h-7 px-2.5 text-xs shrink-0"
                                      onClick={() => openPayDrawerForKeys([key])}
                                    >
                                      {tr('Pay Now', 'भुगतान करें')}
                                    </VFButton>
                                  ) : (
                                    <VFButton
                                      size="sm"
                                      variant="outline"
                                      className="h-7 px-2.5 text-xs shrink-0"
                                      leftIcon={<Printer className="h-3 w-3" />}
                                      onClick={() => printSingleInvoiceReceipt(inv, inv.receipts?.[0])}
                                    >
                                      {tr('Receipt', 'रसीद')}
                                    </VFButton>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </VFCard>

                    {/* Batch Selected Bar */}
                    {batchSelectedInvoices.length > 0 && (
                      <div className="rounded-[4px] border border-primary/40 bg-primary/5 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-foreground">
                          {batchSelectedInvoices.length} {tr('fee item(s) selected', 'शुल्क चुने गए')} ·{' '}
                          <span className="font-mono font-black text-primary">{currency.format(batchSelectedTotal)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <VFButton
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => setSelectedPayInvoiceNos({})}
                          >
                            {tr('Clear', 'हटाएँ')}
                          </VFButton>
                          <VFButton
                            size="sm"
                            className="h-7 text-xs"
                            leftIcon={<IndianRupee className="h-3.5 w-3.5" />}
                            onClick={() => openPayDrawerForKeys(batchSelectedInvoices.map(invKey))}
                          >
                            {tr('Proceed to Pay', 'भुगतान हेतु आगे बढ़ें')}
                          </VFButton>
                        </div>
                      </div>
                    )}

                    {/* Recent Generated Payment Slips */}
                    {scopedSavedPaySlips.length > 0 && (
                      <VFCard bodyClassName="p-0 overflow-hidden">
                        <SectionHeader
                          icon={<Clock className="h-3.5 w-3.5 text-primary" />}
                          title={tr('Recent Payment Slips / Requests', 'हालिया भुगतान पर्चियाँ / अनुरोध')}
                        />
                        <div className="p-2.5">
                          <div className="divide-y divide-border rounded-[4px] border border-border bg-white">
                          {scopedSavedPaySlips.slice(0, 5).map((slip) => (
                            <div key={slip.refCode} className="px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-primary">{slip.refCode}</span>
                                  <VFBadge variant="outline" className="text-[10px]">{methodLabels[slip.method]}</VFBadge>
                                  <span className="text-[10.5px] text-muted-foreground">{formatDate(slip.createdAt)}</span>
                                </div>
                                <div className="text-[11px] text-muted-foreground truncate">
                                  {slip.items.map((it) => it.label).join(', ')}
                                  {slip.instrumentRef ? ` · Ref: ${slip.instrumentRef}` : ''}
                                </div>
                              </div>
                              <div className="flex items-center gap-2.5 shrink-0">
                                <span className="font-mono font-black text-foreground">{currency.format(slip.totalAmount)}</span>
                                <VFButton
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs"
                                  leftIcon={<Printer className="h-3 w-3" />}
                                  onClick={() =>
                                    handlePrintChallan(
                                      slip.items.map((it) => ({
                                        invoice_number: it.invoiceNumber,
                                        childName: it.childName,
                                        classSection: it.classSection,
                                        label: it.label,
                                        assessed: it.amount,
                                        paid: 0,
                                        due: it.amount,
                                      })),
                                      slip.refCode,
                                      { isReceipt: false, modeLabel: methodLabels[slip.method], instrumentRef: slip.instrumentRef },
                                    )
                                  }
                                >
                                  {tr('Re-print', 'पुनः प्रिंट')}
                                </VFButton>
                              </div>
                            </div>
                          ))}
                          </div>
                        </div>
                      </VFCard>
                    )}

                    {/* Pay Fee Drawer */}
                    <VFDrawer
                      isOpen={isPaySlipOpen}
                      onClose={() => setIsPaySlipOpen(false)}
                      title={tr('Pay Fees & Generate Challan', 'शुल्क भुगतान व चालान बनाएँ')}
                      className="max-w-lg"
                      bodyClassName="p-2.5 space-y-2"
                      footerActions={
                        <div className="flex items-center justify-end gap-2 w-full">
                          <VFButton variant="outline" size="sm" onClick={() => setIsPaySlipOpen(false)}>
                            {tr('Close', 'बंद करें')}
                          </VFButton>
                          <VFButton
                            size="sm"
                            disabled={drawerInvoices.length === 0}
                            leftIcon={<Printer className="h-3.5 w-3.5" />}
                            onClick={generateAndSavePaySlip}
                          >
                            {tr('Generate & Print Slip', 'पर्ची बनाएँ व प्रिंट करें')}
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
                          <span className="text-muted-foreground">{tr('Total Payable', 'कुल देय राशि')}</span>
                          <span className="font-mono text-sm font-black text-foreground">{currency.format(drawerPayTotal)}</span>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                          {tr('Selected Fee Item(s)', 'चयनित शुल्क')}
                        </div>
                        <div className="divide-y divide-border rounded-[4px] border border-border bg-white text-xs">
                          {drawerInvoices.map((inv, idx) => {
                            const head = classifyFeeHead(inv);
                            return (
                              <div key={idx} className="px-2.5 py-2 flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-bold text-foreground truncate">
                                    {head.label}
                                    {inv.period_label ? ` · ${inv.period_label}` : ''}
                                  </div>
                                  <div className="text-[10.5px] text-muted-foreground font-mono truncate">
                                    {inv.invoice_number} · {inv.childName}
                                  </div>
                                </div>
                                <span className="font-mono font-black text-amber-700 shrink-0">
                                  {currency.format(Number(inv.due_amount_inr) || 0)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                          {tr('Select Payment Mode', 'भुगतान माध्यम चुनें')}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                          {methodOptions.map(({ id, label, hint, Icon }) => {
                            const active = payMethod === id;
                            return (
                              <button
                                key={id}
                                type="button"
                                onClick={() => setPayMethod(id)}
                                className={cn(
                                  'text-left rounded-[4px] border p-2 transition-colors',
                                  active
                                    ? 'border-primary bg-primary/10 text-primary'
                                    : 'border-border bg-white hover:bg-slate-50 text-foreground',
                                )}
                              >
                                <div className="flex items-center gap-1.5">
                                  <Icon className="h-3.5 w-3.5 shrink-0" />
                                  <span className="text-xs font-bold">{label}</span>
                                </div>
                                <div className="text-[10px] text-muted-foreground mt-0.5 truncate">{hint}</div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {payMethod !== 'cash' && (
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-foreground">
                            {payMethod === 'rtgs'
                              ? tr('UTR / Bank Reference Number (optional)', 'UTR / बैंक संदर्भ क्रमांक (वैकल्पिक)')
                              : payMethod === 'cheque'
                                ? tr('Cheque / DD Number & Bank (optional)', 'चेक / डीडी क्रमांक व बैंक (वैकल्पिक)')
                                : tr('UPI / Transaction Reference (optional)', 'UPI / लेनदेन संदर्भ (वैकल्पिक)')}
                          </label>
                          <input
                            type="text"
                            value={payInstrumentRef}
                            onChange={(e) => setPayInstrumentRef(e.target.value)}
                            placeholder={
                              payMethod === 'cheque'
                                ? 'e.g. CHQ 448210 · SBI'
                                : payMethod === 'rtgs'
                                  ? 'e.g. UTR SBIN000123456'
                                  : 'e.g. 436123987654'
                            }
                            className="w-full h-8 rounded-[4px] border border-input bg-white px-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                          />
                        </div>
                      )}

                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        {tr(
                          'Online settlement is verified by the school accounts office. Quote the Reference ID when paying via UPI, Online, RTGS/NEFT, Cheque, or Cash at the counter to receive your stamped official receipt.',
                          'भुगतान का सत्यापन स्कूल लेखा कार्यालय द्वारा किया जाता है। रसीद प्राप्त करने के लिए UPI, ऑनलाइन, RTGS/NEFT, चेक या काउंटर पर यह संदर्भ क्रमांक दें।',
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

                    <VFCard bodyClassName="p-0 overflow-hidden">
                      {historyRows.length === 0 ? (
                        <div className="p-3">
                          <VFEmptyState compact title={tr('No fee records', 'कोई शुल्क रिकॉर्ड नहीं है')} description={tr('No fee invoices or receipts are posted yet.', 'अभी कोई बिल या रसीद उपलब्ध नहीं है।')} />
                        </div>
                      ) : (
                        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                          <VFTableHead>
                            <VFTableRow>
                              {isAllMode && <VFTableHeaderCell>{tr('Child', 'बच्चा')}</VFTableHeaderCell>}
                              {isAllMode && <VFTableHeaderCell>{tr('Class', 'कक्षा')}</VFTableHeaderCell>}
                              <VFTableHeaderCell>{tr('Receipt #', 'रसीद #')}</VFTableHeaderCell>
                              <VFTableHeaderCell>{tr('Invoice #', 'बिल #')}</VFTableHeaderCell>
                              <VFTableHeaderCell>{tr('Fee Head', 'शुल्क शीर्षक')}</VFTableHeaderCell>
                              <VFTableHeaderCell>{tr('Period', 'अवधि')}</VFTableHeaderCell>
                              <VFTableHeaderCell>{tr('Mode', 'माध्यम')}</VFTableHeaderCell>
                              <VFTableHeaderCell>{tr('Date', 'दिनांक')}</VFTableHeaderCell>
                              <VFTableHeaderCell align="right">{tr('Assessed', 'कुल')}</VFTableHeaderCell>
                              <VFTableHeaderCell align="right">{tr('Paid', 'भुगतान')}</VFTableHeaderCell>
                              <VFTableHeaderCell align="right">{tr('Due', 'बकाया')}</VFTableHeaderCell>
                              <VFTableHeaderCell align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                              <VFTableHeaderCell align="right">{tr('Statement', 'विवरण')}</VFTableHeaderCell>
                            </VFTableRow>
                          </VFTableHead>
                          <VFTableBody>
                            {historyRows.map((row) => {
                              const modeMeta = getModeBadgeMeta(row.paymentModeRaw);
                              const ModeIcon = modeMeta.Icon;
                              return (
                                <VFTableRow key={row.rowKey}>
                                  {isAllMode && (
                                    <VFTableCell className="font-bold text-xs text-foreground whitespace-nowrap">
                                      {row.inv.childName}
                                    </VFTableCell>
                                  )}
                                  {isAllMode && (
                                    <VFTableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                      {row.inv.classSection}
                                    </VFTableCell>
                                  )}
                                  <VFTableCell className="font-mono text-xs font-bold text-foreground whitespace-nowrap">
                                    {row.receiptNo}
                                  </VFTableCell>
                                  <VFTableCell className="font-mono text-xs text-muted-foreground whitespace-nowrap">
                                    {row.invoiceNo}
                                  </VFTableCell>
                                  <VFTableCell className="text-xs font-medium text-foreground whitespace-nowrap">
                                    {row.feeHead}
                                  </VFTableCell>
                                  <VFTableCell className="text-xs text-slate-700 whitespace-nowrap">
                                    {row.periodLabel}
                                  </VFTableCell>
                                  <VFTableCell>
                                    {row.paymentModeRaw ? (
                                      <span className={cn('inline-flex items-center gap-1 rounded-[3px] border px-1.5 py-0.5 text-[10.5px] font-semibold whitespace-nowrap', modeMeta.cls)}>
                                        {ModeIcon && <ModeIcon className="h-3 w-3 shrink-0" />}
                                        {modeMeta.label}
                                      </span>
                                    ) : (
                                      <span className="text-xs text-muted-foreground">—</span>
                                    )}
                                  </VFTableCell>
                                  <VFTableCell className="font-mono text-[11px] text-slate-700 whitespace-nowrap">
                                    {row.dateIso ? (
                                      <>
                                        {row.isDueDateLabel && <span className="text-muted-foreground mr-1">{tr('Due', 'देय')}:</span>}
                                        {formatDate(row.dateIso)}
                                      </>
                                    ) : (
                                      '—'
                                    )}
                                  </VFTableCell>
                                  <VFTableCell align="right" className="font-mono text-xs">{currency.format(row.assessed)}</VFTableCell>
                                  <VFTableCell align="right" className="font-mono text-xs text-emerald-700">{currency.format(row.paid)}</VFTableCell>
                                  <VFTableCell align="right" className={cn('font-mono text-xs font-bold', row.due > 0 ? 'text-amber-700' : 'text-emerald-700')}>
                                    {currency.format(row.due)}
                                  </VFTableCell>
                                  <VFTableCell align="center">
                                    <VFBadge variant={row.statusVariant}>
                                      {row.statusLabel}
                                    </VFBadge>
                                  </VFTableCell>
                                  <VFTableCell align="right">
                                    <VFButton
                                      size="sm"
                                      variant="outline"
                                      className="h-7 px-2 text-xs"
                                      leftIcon={<Printer className="h-3 w-3" />}
                                      onClick={() => printSingleInvoiceReceipt(row.inv, row.rec)}
                                    >
                                      {tr('Print', 'प्रिंट')}
                                    </VFButton>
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
          <div className="space-y-2">
            {(data.circulars ?? []).length === 0 ? (
              <VFCard bodyClassName="p-3">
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
                  <p className="p-2.5 sm:p-3 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">{c.message_body}</p>
                </VFCard>
              ))
            )}
          </div>
        ) : activeView === 'transport' ? (
          <div className="flex-1 min-h-0 flex flex-col">
            <TransportFamilyLivePanel
              scope={`${user?.id ?? ''}:${membership?.id ?? ''}:${membership?.school_id ?? ''}:${activeBranchId ?? ''}:${focusedChild?.id ?? 'all'}`}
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
          <div className="space-y-2">
            {(() => {
              const allBooks = data.library_catalog ?? [];
              const totalAvailable = allBooks.filter((b) => b.available_copies > 0).length;
              const categories = Array.from(new Set(allBooks.map((b) => b.category).filter(Boolean)));
              const shelfBooks = filteredBooks.filter((b) => libraryCategory === 'all' || b.category === libraryCategory);
              return (
                <>
                  {/* Warm bookstore header */}
                  <div className="rounded-[4px] border border-amber-200/80 bg-gradient-to-r from-amber-50 via-stone-50 to-orange-50/70 p-2.5 sm:p-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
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
                        title={
                          isAllMode
                            ? tr('Borrowed Books (All Children)', 'उधार ली गई पुस्तकें')
                            : isParent
                              ? tr("Child's Borrowed Books", 'बच्चे की उधार पुस्तकें')
                              : tr('My Borrowed Books', 'उधार ली गई पुस्तकें')
                        }
                        right={<VFBadge variant="warning" className="font-mono text-[10.5px]">{flatLoans.length}</VFBadge>}
                      />
                      <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                        <VFTableHead>
                          <VFTableRow>
                            {isAllMode && <VFTableHeaderCell>{tr('Child', 'बच्चा')}</VFTableHeaderCell>}
                            {isAllMode && <VFTableHeaderCell>{tr('Class', 'कक्षा')}</VFTableHeaderCell>}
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
                                  <VFTableCell className="font-bold text-xs text-foreground whitespace-nowrap">
                                    {loan.childName}
                                  </VFTableCell>
                                )}
                                {isAllMode && (
                                  <VFTableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                    {loan.classSection}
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
                    <div className="rounded-[4px] border border-stone-200 bg-stone-50/80 px-3 py-2 flex items-center gap-2 text-xs text-stone-600">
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
                        <VFCard bodyClassName="p-3">
                          <VFEmptyState
                            compact
                            title={tr('No books match your search', 'कोई पुस्तक नहीं मिली')}
                            description={tr('Try another shelf category or search term.', 'दूसरी श्रेणी या शब्द आज़माएँ।')}
                          />
                        </VFCard>
                      );
                    }

                    return (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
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
          /* E-CONTENT: Compact Filter Bar (No unwanted title header, no progress bar) + Dropdowns */
          <div className="space-y-2">
            {(() => {
              const targetId = focusedChild?.id;
              const watchableQueue: WatchableContentItem[] = activeSubjectItems.map((res) => ({
                ...res,
                kind: classifyContentKind(res),
              }));

              return (
                <>
                  {/* Compact toolbar: Subject dropdown + Type dropdown + Search */}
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
                      <div className="w-40 shrink-0">
                        <VFSelect
                          size="sm"
                          value={effectiveContentKind}
                          onChange={(e) => {
                            const next = String(e.target.value) as ContentTagKind;
                            setContentKindFilter(next);
                            if (activeView !== 'content') {
                              go('/', { view: 'content' });
                            }
                          }}
                          options={[
                            { value: 'all', label: tr('All Types', 'सभी प्रकार') },
                            { value: 'youtube', label: 'YouTube' },
                            { value: 'video', label: tr('Videos', 'वीडियो') },
                            { value: 'blog', label: tr('Blogs', 'ब्लॉग') },
                            { value: 'pdf', label: tr('PDFs', 'PDF') },
                            { value: 'pyq', label: tr('PYQs', 'PYQ') },
                          ]}
                        />
                      </div>
                    </div>
                    <VFSearchBar
                      size="sm"
                      showShortcut={false}
                      value={contentSearch}
                      onChange={setContentSearch}
                      onSearch={setContentSearch}
                      placeholder={tr('Search lessons, teachers…', 'पाठ या शिक्षक खोजें…')}
                      className="w-full sm:w-56 ml-auto"
                    />
                  </div>

                  {/* YouTube 16:9 Thumbnail Grid */}
                  {activeSubjectItems.length === 0 ? (
                    <VFCard bodyClassName="p-3">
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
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
                                : res.kind === 'pyq'
                                  ? 'from-amber-800 via-stone-900 to-slate-950'
                                  : 'from-indigo-800 via-slate-900 to-slate-950';

                        const badgeBg =
                          res.kind === 'youtube'
                            ? 'bg-rose-600 text-white'
                            : res.kind === 'video'
                              ? 'bg-blue-600 text-white'
                              : res.kind === 'blog'
                                ? 'bg-emerald-600 text-white'
                                : res.kind === 'pyq'
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-indigo-600 text-white';

                        const handleOpenPrimary = () => {
                          markContentConsumed(targetId, res.id);
                          if (res.kind === 'youtube' || res.kind === 'video') {
                            setActiveWatchItem(res);
                          } else if (res.kind === 'pdf' || res.kind === 'pyq') {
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
                            <div className="p-2.5 flex flex-col flex-1 gap-2">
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
            <VFCard bodyClassName="p-3">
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
                          showToast({
                            type: 'success',
                            title: tr(`Birthday wish sent for ${firstName}!`, `${firstName} को शुभकामना भेजी गई!`),
                          });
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
                      title={c.class_section || tr('Student', 'विद्यार्थी')}
                      right={latestAtt ? <VFBadge variant={attendanceTone(latestAtt.status)} className="text-[10px]">{latestAtt.status} · {formatDate(latestAtt.date)}</VFBadge> : undefined}
                    />
                    <div className="p-2.5 space-y-2">
                      <div className="flex items-center gap-3">
                        <VFAvatar src={c.avatar_url || undefined} alt={c.full_name} fallback={c.full_name} size="lg" />
                        <div className="min-w-0">
                          <h3 className="text-base font-black text-foreground leading-tight truncate">{c.full_name}</h3>
                          <div className="text-xs text-muted-foreground font-mono">
                            {[c.roll_number ? `Roll ${c.roll_number}` : '', c.house_name || ''].filter(Boolean).join(' · ') || c.admission_number}
                          </div>
                        </div>
                      </div>
                      {(c.transport || c.hostel) && (
                        <div className="space-y-1.5">
                          {c.transport && (
                            <button
                              type="button"
                              onClick={() => { handleSelectChild(c.id); go('/', { view: 'transport' }); }}
                              className="w-full text-left rounded-[4px] border border-amber-300 bg-amber-50/70 hover:bg-amber-50 px-2.5 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="h-7 w-7 rounded-[4px] bg-amber-600 text-white flex items-center justify-center shrink-0">
                                  <Bus className="h-3.5 w-3.5" />
                                </span>
                                <div className="min-w-0">
                                  <div className="text-[10px] font-bold uppercase tracking-wide text-amber-800">{tr('School Bus / Transport', 'स्कूल बस / परिवहन')}</div>
                                  <div className="text-xs font-black text-slate-950 truncate">{c.transport.route} · {c.transport.stop}</div>
                                </div>
                              </div>
                              <ArrowRight className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                            </button>
                          )}
                          {c.hostel && (
                            <div className="w-full rounded-[4px] border border-blue-200 bg-blue-50/60 px-2.5 py-2 flex items-center gap-2">
                              <span className="h-7 w-7 rounded-[4px] bg-blue-600 text-white flex items-center justify-center shrink-0">
                                <Home className="h-3.5 w-3.5" />
                              </span>
                              <div className="min-w-0">
                                <div className="text-[10px] font-bold uppercase tracking-wide text-blue-800">{tr('Hostel', 'छात्रावास')}</div>
                                <div className="text-xs font-black text-slate-950 truncate">{c.hostel.block} · {c.hostel.room}</div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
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
                          <VFButton size="sm" variant="outline" onClick={() => { handleSelectChild(c.id); go('/', { view: 'fees' }); }}>{tr('Fees', 'फीस')}</VFButton>
                          <VFButton size="sm" variant="outline" onClick={() => { handleSelectChild(c.id); go('/', { view: 'exams' }); }}>{tr('Exams', 'परीक्षा')}</VFButton>
                        </div>
                        <VFButton size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />} onClick={() => handleSelectChild(c.id)}>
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
                        className="inline-flex h-7 px-2.5 items-center justify-center gap-1 rounded-[4px] border border-border bg-white hover:bg-slate-50 hover:border-slate-400 text-[11px] font-bold text-slate-900 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        {tr('View all', 'सब देखें')}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    }
                  />
                  {(data.circulars ?? []).length === 0 ? (
                    <div className="p-3 text-xs text-muted-foreground">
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
                          className="inline-flex h-7 px-2.5 items-center justify-center gap-1 rounded-[4px] border border-border bg-white hover:bg-slate-50 hover:border-slate-400 text-[11px] font-bold text-slate-900 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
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
                  <div className="p-2.5 grid grid-cols-2 gap-2">
                    {quickTiles.map((tile) => {
                      const Icon = tile.icon;
                      return (
                        <button
                          key={tile.key}
                          type="button"
                          onClick={() => go(tile.route, { view: tile.view })}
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

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-start">
              {/* Left Column: Stacked Card-Tile Sections (Recent Exam Marks, Latest Circulars, Upcoming Homework, Upcoming Events) */}
              <div className="lg:col-span-8 space-y-2">
                <VFCard bodyClassName="p-0 overflow-hidden">
                  <SectionHeader
                    icon={<Award className="h-3.5 w-3.5 text-primary" />}
                    title={tr('Recent Exam Marks', 'हाल के परीक्षा अंक')}
                    right={
                      <button
                        type="button"
                        onClick={() => go('/', { view: 'exams' })}
                        className="inline-flex h-7 px-2.5 items-center justify-center gap-1 rounded-[4px] border border-border bg-white hover:bg-slate-50 hover:border-slate-400 text-[11px] font-bold text-slate-900 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        {tr('View all', 'सब देखें')}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    }
                  />
                  {focusedChild.exam_marks.length === 0 ? (
                    <div className="p-3 text-xs text-muted-foreground">
                      {tr('Published exam results will show here.', 'प्रकाशित परीक्षा परिणाम यहाँ दिखेंगे।')}
                    </div>
                  ) : (
                    <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {focusedChild.exam_marks.slice(0, 6).map((m, idx) => {
                        const pct = Number(m.max_marks) > 0 ? Math.round((Number(m.obtained_marks) / Number(m.max_marks)) * 100) : 0;
                        const barColor = pct >= 75 ? 'bg-emerald-600' : pct >= 40 ? 'bg-amber-500' : 'bg-rose-600';
                        return (
                          <div key={idx} className="rounded-[4px] border border-border bg-white p-2.5 space-y-1.5 hover:border-primary/40 transition-colors">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-black text-foreground truncate">{m.subject_name}</div>
                                <div className="text-[11px] text-muted-foreground truncate">{m.examination_name || '—'}</div>
                              </div>
                              <VFBadge variant={pct >= 75 ? 'success' : pct >= 40 ? 'warning' : 'danger'} className="shrink-0 font-mono">
                                {m.grade || `${pct}%`}
                              </VFBadge>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-0.5">
                              <div className="flex-1 h-1.5 rounded-[2px] bg-slate-100 overflow-hidden">
                                <div className={cn('h-full rounded-[2px]', barColor)} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
                              </div>
                              <span className="font-mono text-xs font-bold text-foreground shrink-0">
                                {m.obtained_marks}/{m.max_marks}
                              </span>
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
                        className="inline-flex h-7 px-2.5 items-center justify-center gap-1 rounded-[4px] border border-border bg-white hover:bg-slate-50 hover:border-slate-400 text-[11px] font-bold text-slate-900 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        {tr('View all', 'सब देखें')}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    }
                  />
                  {(data.circulars ?? []).length === 0 ? (
                    <div className="p-3 text-xs text-muted-foreground">
                      {tr('No circulars published right now.', 'अभी कोई नोटिस प्रकाशित नहीं है।')}
                    </div>
                  ) : (
                    <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {data.circulars.slice(0, 4).map((c, idx) => (
                        <div key={c.id ?? idx} className="rounded-[4px] border border-border bg-white p-2.5 space-y-1 hover:border-primary/40 transition-colors">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-black text-foreground line-clamp-1">{c.title}</span>
                            {c.created_at && (
                              <span className="px-1.5 py-0.5 rounded-[3px] bg-slate-100 border border-slate-200 text-[10px] font-mono text-slate-700 shrink-0">
                                {formatDate(c.created_at)}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground line-clamp-2 leading-snug">{c.message_body}</p>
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
                        className="inline-flex h-7 px-2.5 items-center justify-center gap-1 rounded-[4px] border border-border bg-white hover:bg-slate-50 hover:border-slate-400 text-[11px] font-bold text-slate-900 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        {tr('View all', 'सब देखें')}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    }
                  />
                  {scopeHomework.length === 0 ? (
                    <div className="p-3 text-xs text-muted-foreground">
                      {tr('No active homework assigned for this class.', 'इस कक्षा के लिए कोई सक्रिय गृहकार्य नहीं है।')}
                    </div>
                  ) : (
                    <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {scopeHomework.slice(0, 6).map((hw, idx) => {
                        const kidTag = isAllMode ? findChildNamesForClass(hw.class_section).join(', ') : '';
                        return (
                          <div key={hw.id ?? idx} className="rounded-[4px] border border-border bg-white p-2.5 flex flex-col justify-between gap-2 hover:border-primary/40 transition-colors">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="px-1.5 py-0.5 rounded-[3px] bg-orange-50 border border-orange-200 text-[10px] font-bold text-orange-800 truncate">
                                  {hw.subject}{kidTag ? ` · ${kidTag}` : ''}
                                </span>
                                <VFBadge variant="outline" className="font-mono text-[10px] shrink-0">
                                  {formatDate(hw.due_date)}
                                </VFBadge>
                              </div>
                              <div className="text-xs font-bold text-foreground line-clamp-2 leading-snug">{hw.title}</div>
                            </div>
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
                        className="inline-flex h-7 px-2.5 items-center justify-center gap-1 rounded-[4px] border border-border bg-white hover:bg-slate-50 hover:border-slate-400 text-[11px] font-bold text-slate-900 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        {tr('Calendar', 'कैलेंडर')}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    }
                  />
                  {(data.events ?? []).length === 0 ? (
                    <div className="p-3 text-xs text-muted-foreground">
                      {tr('No upcoming events scheduled.', 'कोई आगामी कार्यक्रम निर्धारित नहीं है।')}
                    </div>
                  ) : (
                    <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {data.events.slice(0, 6).map((ev, idx) => {
                        const d = ev.start_date ? new Date(`${ev.start_date.slice(0, 10)}T00:00:00`) : null;
                        const dayNum = d && !Number.isNaN(d.getTime()) ? String(d.getDate()).padStart(2, '0') : '--';
                        const monthShort =
                          d && !Number.isNaN(d.getTime())
                            ? d.toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { month: 'short' })
                            : '';
                        return (
                          <div key={ev.id ?? idx} className="rounded-[4px] border border-border bg-white p-2 flex items-center gap-2.5 hover:border-primary/40 transition-colors">
                            <div className="h-11 w-11 rounded-[4px] border border-emerald-200 bg-emerald-50 flex flex-col items-center justify-center shrink-0">
                              <span className="text-sm font-black font-mono leading-none text-emerald-900">{dayNum}</span>
                              <span className="text-[9.5px] font-bold uppercase text-emerald-700 leading-tight mt-0.5">{monthShort}</span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-foreground truncate">{ev.title}</div>
                              <div className="text-[11px] font-mono text-muted-foreground">{formatDate(ev.start_date)}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </VFCard>
              </div>

              {/* Right Column: My Information (top) + Quick Access (stacked below) */}
              <div className="lg:col-span-4 space-y-2">
                <VFCard bodyClassName="p-0 overflow-hidden">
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
                  <div className="p-2.5 space-y-2.5">
                    <div className="flex items-center gap-3">
                      <VFAvatar src={focusedChild.avatar_url || undefined} alt={focusedChild.full_name} fallback={focusedChild.full_name} size="lg" />
                      <div className="min-w-0">
                        <h3 className="text-lg font-black text-foreground leading-tight truncate">{focusedChild.full_name}</h3>
                        {focusedChild.admission_number && (
                          <p className="text-xs font-mono font-semibold text-muted-foreground truncate">
                            {tr('ID', 'क्र.')}: {focusedChild.admission_number}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-[4px] border border-border bg-slate-50 px-2.5 py-1.5">
                        <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Class & Section', 'कक्षा व वर्ग')}</div>
                        <div className="font-bold text-foreground truncate">{focusedChild.class_section || '—'}</div>
                      </div>
                      <div className="rounded-[4px] border border-border bg-slate-50 px-2.5 py-1.5">
                        <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Roll No.', 'रोल नंबर')}</div>
                        <div className="font-mono font-bold text-foreground truncate">{focusedChild.roll_number || '—'}</div>
                      </div>
                      <div className="col-span-2 rounded-[4px] border border-border bg-slate-50 px-2.5 py-1.5">
                        <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('House', 'सदन')}</div>
                        <div className="font-bold text-foreground truncate">{focusedChild.house_name || '—'}</div>
                      </div>
                    </div>
                    {(focusedChild.transport || focusedChild.hostel) && (
                      <div className="space-y-2">
                        {focusedChild.transport && (
                          <button
                            type="button"
                            onClick={() => go('/', { view: 'transport' })}
                            className="w-full text-left rounded-[4px] border border-amber-300 bg-amber-50/70 hover:bg-amber-50 px-2.5 py-2 flex items-center justify-between gap-2.5 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="h-8 w-8 rounded-[4px] bg-amber-600 text-white flex items-center justify-center shrink-0">
                                <Bus className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <div className="text-[10px] font-bold uppercase tracking-wide text-amber-800">{tr('School Bus / Transport', 'स्कूल बस / परिवहन')}</div>
                                <div className="text-xs font-black text-slate-950 truncate">
                                  {focusedChild.transport.route} · {focusedChild.transport.stop}
                                </div>
                              </div>
                            </div>
                            <ArrowRight className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                          </button>
                        )}
                        {focusedChild.hostel && (
                          <div className="w-full rounded-[4px] border border-blue-200 bg-blue-50/60 px-2.5 py-2 flex items-center gap-2.5">
                            <span className="h-8 w-8 rounded-[4px] bg-blue-600 text-white flex items-center justify-center shrink-0">
                              <Home className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-[10px] font-bold uppercase tracking-wide text-blue-800">{tr('Hostel', 'छात्रावास')}</div>
                              <div className="text-xs font-black text-slate-950 truncate">
                                {focusedChild.hostel.block} · {focusedChild.hostel.room}
                              </div>
                            </div>
                          </div>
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
                  <div className="p-2.5 grid grid-cols-2 gap-2">
                    {quickTiles.map((tile) => {
                      const Icon = tile.icon;
                      return (
                        <button
                          key={tile.key}
                          type="button"
                          onClick={() => go(tile.route, { view: tile.view })}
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
        consumedIds={focusedChild?.id ? consumedMap[focusedChild.id] ?? {} : {}}
        onSelect={(next) => {
          markContentConsumed(focusedChild?.id, next.id);
          setActiveWatchItem(next);
        }}
        onToggleDone={(id) => {
          markContentConsumed(focusedChild?.id, id, true);
        }}
        onClose={() => setActiveWatchItem(null)}
      />
    </VFPageContainer>
  );
}
