import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFPageContainer,
  VFPageToolbar,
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
  ExternalLink,
  FileText,
  GraduationCap,
  Home,
  IndianRupee,
  Layers,
  Megaphone,
  MessageSquare,
  RefreshCw,
} from 'lucide-react';
import { DiscussionBoardPanel } from '../components/academics/DiscussionBoardPanel';
import { FamilyExamSeatsPanel } from '../components/examinations/FamilyExamSeatsPanel';
import { TransportFamilyLivePanel } from '../components/transport/TransportFamilyLivePanel';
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

interface PortalInvoice {
  id?: string;
  invoice_number: string;
  net_assessed_fee_inr?: string;
  paid_amount_inr?: string;
  due_amount_inr: string;
  status?: string;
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
}

interface Overview {
  school_name?: string;
  children: {
    id: string;
    admission_number?: string;
    full_name: string;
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
  }[];
  homework: { id?: string; class_section: string; title: string; subject: string; due_date: string | null; status?: string }[];
  events: { id?: string; title: string; category?: string; start_date: string | null; venue?: string }[];
  circulars: { id?: string; title: string; audience?: string; message_body: string; created_at?: string }[];
  library_catalog?: PortalLibraryBook[];
  e_content?: PortalResource[];
  class_birthdays?: PortalBirthday[];
}

function normalizeClassLabel(label: string | null | undefined): string {
  return (label ?? '').replace(/^class\s+/i, '').trim().toLowerCase();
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
  const activeBranchId = useGlobalStore((s) => s.activeBranchId);
  const [selected, setSelected] = useState('');
  const [librarySearch, setLibrarySearch] = useState('');
  const [contentSearch, setContentSearch] = useState('');
  const [contentSubject, setContentSubject] = useState('all');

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

  const child = data?.children.find((item) => item.id === selected) ?? data?.children[0];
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

  const classHomework = (data?.homework ?? []).filter(
    (item) =>
      Boolean(child?.class_section) &&
      normalizeClassLabel(item.class_section) === normalizeClassLabel(child?.class_section),
  );
  const totalFeeDue = (child?.invoices ?? []).reduce((sum, inv) => sum + (Number(inv.due_amount_inr) || 0), 0);
  const totalFeeAssessed = (child?.invoices ?? []).reduce(
    (sum, inv) => sum + (Number(inv.net_assessed_fee_inr ?? inv.due_amount_inr) || 0),
    0,
  );
  const totalFeePaid = (child?.invoices ?? []).reduce((sum, inv) => sum + (Number(inv.paid_amount_inr ?? 0) || 0), 0);

  const viewTitles: Record<PortalView, { title: string; desc: string }> = {
    overview: {
      title: child ? child.full_name : tr('Student Portal', 'विद्यार्थी पोर्टल'),
      desc: child
        ? [child.class_section, child.roll_number ? `Roll ${child.roll_number}` : '', child.house_name || '']
            .filter(Boolean)
            .join(' · ')
        : tr('Your school day at a glance', 'आपकी स्कूल जानकारी एक नज़र में'),
    },
    exams: {
      title: tr('Exams, Marks & Seating', 'परीक्षा, अंक व बैठने की व्यवस्था'),
      desc: tr('Published results and exam hall seat assignments.', 'प्रकाशित परिणाम और परीक्षा कक्ष सीटें।'),
    },
    fees: {
      title: tr('Fees & Payments', 'फीस व भुगतान'),
      desc: tr('Invoice summary, paid amount, and pending balance.', 'शुल्क बिल, भुगतान राशि और बकाया विवरण।'),
    },
    circulars: {
      title: tr('Circulars & Notices', 'नोटिस व परिपत्र'),
      desc: tr('Official announcements shared with your class and family.', 'आपकी कक्षा और परिवार के लिए स्कूल सूचनाएँ।'),
    },
    transport: {
      title: tr('Live Bus & Transport', 'लाइव बस व परिवहन'),
      desc: tr('Assigned route, stop, and real-time pickup/drop tracking.', 'आवंटित बस रूट, स्टॉप और लाइव स्थिति।'),
    },
    library: {
      title: tr('E-Library & Issued Books', 'ई-लाइब्रेरी व जारी पुस्तकें'),
      desc: tr('Check your borrowed books, due dates, and search the catalog.', 'उधार ली गई पुस्तकें और उपलब्ध सूची खोजें।'),
    },
    content: {
      title: tr('E-Content & Study Notes', 'ई-सामग्री व अध्ययन नोट्स'),
      desc: tr('Notes, worksheets, and videos shared by your teachers.', 'शिक्षकों द्वारा साझा नोट्स, वर्कशीट और वीडियो।'),
    },
    birthdays: {
      title: tr('Class Birthdays', 'कक्षा जन्मदिन'),
      desc: tr('Upcoming birthdays of your classmates in the next 30 days.', 'अगले 30 दिनों में सहपाठियों के जन्मदिन।'),
    },
    discussions: {
      title: tr('Discussion Board', 'चर्चा मंच'),
      desc: tr('Ask doubts and read moderated updates from your teachers.', 'सवाल पूछें और शिक्षकों के मार्गदर्शन पढ़ें।'),
    },
  };

  const quickTiles = [
    { label: tr('Live Bus', 'लाइव बस'), icon: Bus, view: 'transport' as PortalView, accent: 'text-amber-700 bg-amber-50 border-amber-200' },
    { label: tr('E-Library', 'ई-लाइब्रेरी'), icon: BookOpen, view: 'library' as PortalView, accent: 'text-blue-700 bg-blue-50 border-blue-200' },
    { label: tr('E-Content', 'ई-सामग्री'), icon: Layers, view: 'content' as PortalView, accent: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
    { label: tr('Birthdays', 'जन्मदिन'), icon: Cake, view: 'birthdays' as PortalView, accent: 'text-rose-700 bg-rose-50 border-rose-200' },
    { label: tr('Exam Seats', 'परीक्षा सीट'), icon: GraduationCap, view: 'exams' as PortalView, accent: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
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

  const allContent = data?.e_content ?? [];
  const contentSubjects = Array.from(new Set(allContent.map((r) => r.subject).filter(Boolean)));
  const filteredContent = allContent.filter((r) => {
    if (contentSubject !== 'all' && r.subject !== contentSubject) return false;
    const q = contentSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      r.title.toLowerCase().includes(q) ||
      r.subject.toLowerCase().includes(q) ||
      r.note_body.toLowerCase().includes(q) ||
      r.uploaded_by.toLowerCase().includes(q)
    );
  });

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex items-center gap-2.5 min-w-0">
          {activeView !== 'overview' && (
            <VFButton
              size="sm"
              variant="outline"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
              onClick={() => go('/')}
            >
              {tr('Dashboard', 'डैशबोर्ड')}
            </VFButton>
          )}
          <div className="min-w-0">
            <h1 className="text-sm font-black text-foreground truncate">{viewTitles[activeView].title}</h1>
            <p className="text-[11px] text-muted-foreground truncate">{viewTitles[activeView].desc}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {data && data.children.length > 1 && (
            <VFSelect
              wrapperClassName="w-auto min-w-[200px]"
              value={child?.id ?? ''}
              onChange={(event) => setSelected(String(event.target.value))}
              options={data.children.map((item) => ({
                label: `${item.full_name} · ${item.class_section}`,
                value: item.id,
              }))}
            />
          )}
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
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-4">
        {isError || !membership?.school_id ? (
          <VFCard className="border border-destructive/40" bodyClassName="p-5 space-y-3">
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
          <VFCard bodyClassName="p-5">
            <p role="status" className="text-sm text-muted-foreground">
              {tr('Loading records…', 'रिकॉर्ड लोड हो रहे हैं…')}
            </p>
          </VFCard>
        ) : !child ? (
          <VFCard bodyClassName="p-5">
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
          <div className="space-y-4">
            <VFCard bodyClassName="p-0">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Award className="h-4 w-4 text-primary" />
                  {tr('Published Exam Marks', 'प्रकाशित परीक्षा अंक')}
                </h2>
                <VFBadge variant="outline" className="font-mono text-[11px]">
                  {tr('GPA', 'GPA')}: {child.gpa ?? '—'}
                </VFBadge>
              </div>
              {child.exam_marks.length === 0 ? (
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
                      <VFTableHeaderCell>{tr('Subject', 'विषय')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Examination', 'परीक्षा')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Marks', 'अंक')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="right">{tr('Grade', 'ग्रेड')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {child.exam_marks.map((m, idx) => {
                      const pct = Number(m.max_marks) > 0 ? Math.round((Number(m.obtained_marks) / Number(m.max_marks)) * 100) : 0;
                      return (
                        <VFTableRow key={idx}>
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
            <FamilyExamSeatsPanel studentId={child.id} />
          </div>
        ) : activeView === 'fees' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <VFStatCard title={tr('Total Assessed', 'कुल शुल्क')} value={currency.format(totalFeeAssessed)} icon={<IndianRupee className="h-4 w-4" />} accentColor="blue" />
              <VFStatCard title={tr('Total Paid', 'भुगतान राशि')} value={currency.format(totalFeePaid)} icon={<CalendarCheck className="h-4 w-4" />} accentColor="emerald" />
              <VFStatCard title={tr('Balance Due', 'बकाया राशि')} value={currency.format(totalFeeDue)} icon={<IndianRupee className="h-4 w-4" />} accentColor="amber" />
            </div>
            <VFCard bodyClassName="p-0">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-foreground">{tr('Fee Invoices', 'फीस बिल')}</h2>
                <span className="text-[11px] text-muted-foreground">
                  {tr('Visit the school fee counter or contact your school for payment receipts.', 'भुगतान रसीद के लिए स्कूल कार्यालय से संपर्क करें।')}
                </span>
              </div>
              {child.invoices.length === 0 ? (
                <div className="p-8">
                  <VFEmptyState compact title={tr('No fee invoices', 'कोई फीस बिल नहीं है')} description={tr('No fee invoices are posted for this student yet.', 'इस विद्यार्थी के लिए कोई बिल उपलब्ध नहीं है।')} />
                </div>
              ) : (
                <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell>{tr('Invoice #', 'बिल नंबर')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Assessed', 'कुल')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Paid', 'भुगतान')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Due', 'बकाया')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="right">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {child.invoices.map((inv) => {
                      const due = Number(inv.due_amount_inr) || 0;
                      return (
                        <VFTableRow key={inv.invoice_number}>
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
                <VFEmptyState compact title={tr('No circulars yet', 'अभी कोई नोटिस नहीं है')} description={tr('School announcements for your class will appear here.', 'स्कूल की ओर से जारी सूचनाएँ यहाँ दिखाई देंगी।')} />
              </VFCard>
            ) : (
              data.circulars.map((c, idx) => (
                <VFCard key={c.id ?? idx} bodyClassName="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <Megaphone className="h-4 w-4 text-primary shrink-0" />
                      {c.title}
                    </h3>
                    <div className="flex items-center gap-1.5">
                      {c.audience && <VFBadge variant="outline">{c.audience}</VFBadge>}
                      {c.created_at && <span className="text-[11px] font-mono text-muted-foreground">{formatDate(c.created_at)}</span>}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed">{c.message_body}</p>
                </VFCard>
              ))
            )}
          </div>
        ) : activeView === 'transport' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <VFCard bodyClassName="p-4 flex items-start gap-3">
                <div className="h-10 w-10 rounded-[4px] border border-amber-200 bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                  <Bus className="h-5 w-5" />
                </div>
                <div className="space-y-0.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {tr('Assigned Bus Route', 'आवंटित बस रूट')}
                  </div>
                  <div className="text-sm font-bold text-foreground">
                    {child.transport ? child.transport.route : tr('No bus pass assigned', 'कोई बस पास आवंटित नहीं')}
                  </div>
                  {child.transport && (
                    <div className="text-xs text-muted-foreground">{tr('Stop', 'स्टॉप')}: {child.transport.stop}</div>
                  )}
                </div>
              </VFCard>
              {child.hostel && (
                <VFCard bodyClassName="p-4 flex items-start gap-3">
                  <div className="h-10 w-10 rounded-[4px] border border-blue-200 bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                    <Home className="h-5 w-5" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      {tr('Hostel Allocation', 'हॉस्टल आवंटन')}
                    </div>
                    <div className="text-sm font-bold text-foreground">{child.hostel.block}</div>
                    <div className="text-xs text-muted-foreground">{tr('Room', 'कमरा')}: {child.hostel.room}</div>
                  </div>
                </VFCard>
              )}
            </div>
            <TransportFamilyLivePanel scope={`${membership?.id ?? ''}:${membership?.school_id ?? ''}:${activeBranchId ?? ''}:${child.id}`} />
          </div>
        ) : activeView === 'library' ? (
          <div className="space-y-4">
            <VFCard bodyClassName="p-0">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-primary" />
                  {tr('My Borrowed Books', 'उधार ली गई पुस्तकें')}
                </h2>
                <VFBadge variant="outline" className="font-mono text-[11px]">
                  {(child.library_loans ?? []).length}
                </VFBadge>
              </div>
              {(child.library_loans ?? []).length === 0 ? (
                <div className="p-6 text-xs text-muted-foreground">
                  {tr('You do not have any books checked out right now.', 'अभी आपके नाम पर कोई पुस्तक जारी नहीं है।')}
                </div>
              ) : (
                <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell>{tr('Book Title', 'पुस्तक')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Due Date', 'वापसी तिथि')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="right">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {(child.library_loans ?? []).map((loan, idx) => {
                      const overdue = loan.due_date < todayIso;
                      return (
                        <VFTableRow key={idx}>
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

            <VFCard bodyClassName="p-0">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-sm font-bold text-foreground">{tr('Browse Library Catalog', 'पुस्तकालय सूची खोजें')}</h2>
                <VFSearchBar
                  size="sm"
                  showShortcut={false}
                  value={librarySearch}
                  onChange={setLibrarySearch}
                  onSearch={setLibrarySearch}
                  placeholder={tr('Search title, author or category…', 'पुस्तक, लेखक या श्रेणी खोजें…')}
                  className="w-64"
                />
              </div>
              {filteredBooks.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  {tr('No books match your search.', 'कोई पुस्तक नहीं मिली।')}
                </div>
              ) : (
                <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell>{tr('Book', 'पुस्तक')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Author', 'लेखक')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Category', 'श्रेणी')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="right">{tr('Available', 'उपलब्ध')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {filteredBooks.map((book) => (
                      <VFTableRow key={book.id}>
                        <VFTableCell>
                          <div className="font-bold text-foreground">{book.title}</div>
                          <div className="text-[11px] font-mono text-muted-foreground">{book.isbn_or_code}</div>
                        </VFTableCell>
                        <VFTableCell className="text-xs">{book.author}</VFTableCell>
                        <VFTableCell><VFBadge variant="outline">{book.category}</VFBadge></VFTableCell>
                        <VFTableCell align="right">
                          <VFBadge variant={book.available_copies > 0 ? 'success' : 'danger'}>
                            {book.available_copies} / {book.total_copies}
                          </VFBadge>
                        </VFTableCell>
                      </VFTableRow>
                    ))}
                  </VFTableBody>
                </VFTable>
              )}
            </VFCard>
          </div>
        ) : activeView === 'content' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2.5 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <VFButton size="sm" className="h-8" variant={contentSubject === 'all' ? 'primary' : 'outline'} onClick={() => setContentSubject('all')}>
                  {tr('All Subjects', 'सभी विषय')}
                </VFButton>
                {contentSubjects.map((subj) => (
                  <VFButton key={subj} size="sm" className="h-8" variant={contentSubject === subj ? 'primary' : 'outline'} onClick={() => setContentSubject(subj)}>
                    {subj}
                  </VFButton>
                ))}
              </div>
              <VFSearchBar
                size="sm"
                showShortcut={false}
                value={contentSearch}
                onChange={setContentSearch}
                onSearch={setContentSearch}
                placeholder={tr('Search notes or videos…', 'नोट्स या वीडियो खोजें…')}
                className="w-60"
              />
            </div>
            {filteredContent.length === 0 ? (
              <VFCard bodyClassName="p-8">
                <VFEmptyState
                  compact
                  title={tr('No study material yet', 'अभी कोई ई-सामग्री नहीं है')}
                  description={tr('Notes, worksheets, and videos uploaded by teachers for your class will appear here.', 'शिक्षकों द्वारा साझा अध्ययन सामग्री यहाँ दिखाई देगी।')}
                />
              </VFCard>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {filteredContent.map((res) => (
                  <VFCard key={res.id} bodyClassName="p-4 flex flex-col gap-2.5 h-full">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="h-9 w-9 shrink-0 rounded-[4px] border border-border bg-indigo-50 text-indigo-700 flex items-center justify-center">
                          <FileText className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-foreground leading-snug">{res.title}</h3>
                          <p className="text-[11px] text-muted-foreground">{res.subject} · {res.class_label}</p>
                        </div>
                      </div>
                      <VFBadge variant="outline" className="shrink-0 text-[10px]">{res.resource_type}</VFBadge>
                    </div>
                    {res.note_body && (
                      <p className="text-xs text-muted-foreground line-clamp-3 leading-relaxed flex-1">{res.note_body}</p>
                    )}
                    <div className="pt-2 border-t border-border/70 flex items-center justify-between gap-2 mt-auto">
                      <span className="text-[11px] text-muted-foreground truncate">{res.uploaded_by} · {formatDate(res.created_at)}</span>
                      {res.file_url && (
                        <a
                          href={res.file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline shrink-0"
                        >
                          {tr('Open', 'खोलें')}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </VFCard>
                ))}
              </div>
            )}
          </div>
        ) : activeView === 'birthdays' ? (
          (data.class_birthdays ?? []).length === 0 ? (
            <VFCard bodyClassName="p-8">
              <VFEmptyState
                compact
                title={tr('No upcoming class birthdays', 'अगले 30 दिनों में कोई जन्मदिन नहीं')}
                description={tr('Classmates celebrating birthdays in the next 30 days will appear here.', 'अगले 30 दिनों में सहपाठियों के जन्मदिन यहाँ दिखेंगे।')}
              />
            </VFCard>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {(data.class_birthdays ?? []).map((b, idx) => (
                <VFCard
                  key={`${b.full_name}-${idx}`}
                  className={cn(b.is_today && 'border-amber-400 bg-amber-50/40')}
                  bodyClassName="p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        'h-10 w-10 rounded-[4px] border flex items-center justify-center shrink-0',
                        b.is_today
                          ? 'bg-amber-100 border-amber-300 text-amber-800'
                          : 'bg-rose-50 border-rose-200 text-rose-700',
                      )}
                    >
                      <Cake className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-foreground truncate">{b.full_name}</div>
                      <div className="text-[11px] text-muted-foreground">{b.class_section}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-xs font-bold text-foreground">{b.month_day}</div>
                    <VFBadge variant={b.is_today ? 'warning' : 'outline'} className="text-[10px] mt-0.5">
                      {b.is_today ? tr('Today!', 'आज!') : tr(`In ${b.days_away}d`, `${b.days_away} दिन में`)}
                    </VFBadge>
                  </div>
                </VFCard>
              ))}
            </div>
          )
        ) : (
          /* CLEAN, SPACIOUS OVERVIEW — NO TABS, 4 STAT CARDS, BALANCED 2-COL GRID */
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <button type="button" onClick={() => go('/attendance', { view: 'family' })} className="text-left cursor-pointer">
                <VFStatCard
                  title={tr('Attendance', 'उपस्थिति')}
                  value={child.attendance_pct !== null && child.attendance_pct !== undefined ? `${child.attendance_pct}%` : '—'}
                  icon={<CalendarCheck className="h-4 w-4" />}
                  accentColor="emerald"
                />
              </button>
              <button type="button" onClick={() => go('/', { view: 'exams' })} className="text-left cursor-pointer">
                <VFStatCard
                  title={tr('Academic GPA', 'ग्रेड औसत')}
                  value={child.gpa ?? '—'}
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
                  value={classHomework.length}
                  icon={<BookOpenCheck className="h-4 w-4" />}
                  accentColor="purple"
                />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left Column */}
              <div className="lg:col-span-7 space-y-4">
                <VFCard bodyClassName="p-0">
                  <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                    <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <BookOpenCheck className="h-4 w-4 text-primary" />
                      {tr('Upcoming Homework', 'आगामी गृहकार्य')}
                    </h2>
                    <button
                      type="button"
                      onClick={() => go('/homework', { view: 'review' })}
                      className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      {tr('View all', 'सब देखें')}
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                  {classHomework.length === 0 ? (
                    <div className="p-6 text-xs text-muted-foreground">
                      {tr('No active homework assigned for your class.', 'आपकी कक्षा के लिए कोई सक्रिय गृहकार्य नहीं है।')}
                    </div>
                  ) : (
                    <div className="divide-y divide-border">
                      {classHomework.slice(0, 4).map((hw, idx) => (
                        <div key={hw.id ?? idx} className="px-4 py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-foreground truncate">{hw.title}</div>
                            <div className="text-[11px] text-muted-foreground">{hw.subject}</div>
                          </div>
                          <VFBadge variant="outline" className="font-mono text-[10.5px] shrink-0">
                            {formatDate(hw.due_date)}
                          </VFBadge>
                        </div>
                      ))}
                    </div>
                  )}
                </VFCard>

                <VFCard bodyClassName="p-0">
                  <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                    <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <Award className="h-4 w-4 text-primary" />
                      {tr('Recent Exam Marks', 'हाल के परीक्षा अंक')}
                    </h2>
                    <button
                      type="button"
                      onClick={() => go('/', { view: 'exams' })}
                      className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      {tr('View all', 'सब देखें')}
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                  {child.exam_marks.length === 0 ? (
                    <div className="p-6 text-xs text-muted-foreground">
                      {tr('Published exam results will show here.', 'प्रकाशित परीक्षा परिणाम यहाँ दिखेंगे।')}
                    </div>
                  ) : (
                    <div className="divide-y divide-border">
                      {child.exam_marks.slice(0, 5).map((m, idx) => (
                        <div key={idx} className="px-4 py-3 flex items-center justify-between gap-3">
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
              </div>

              {/* Right Column */}
              <div className="lg:col-span-5 space-y-4">
                <VFCard bodyClassName="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-foreground">{tr('Quick Access', 'त्वरित पहुँच')}</h2>
                    <span className="text-[11px] text-muted-foreground">{tr('Jump to any section', 'सीधे खोलें')}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5">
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

                <VFCard bodyClassName="p-0">
                  <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                    <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <Megaphone className="h-4 w-4 text-primary" />
                      {tr('Latest Circulars', 'नवीनतम नोटिस')}
                    </h2>
                    <button
                      type="button"
                      onClick={() => go('/', { view: 'circulars' })}
                      className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      {tr('View all', 'सब देखें')}
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                  {(data.circulars ?? []).length === 0 ? (
                    <div className="p-6 text-xs text-muted-foreground">
                      {tr('No circulars published right now.', 'अभी कोई नोटिस प्रकाशित नहीं है।')}
                    </div>
                  ) : (
                    <div className="divide-y divide-border">
                      {data.circulars.slice(0, 3).map((c, idx) => (
                        <div key={c.id ?? idx} className="px-4 py-3 space-y-1">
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
                  <VFCard bodyClassName="p-0">
                    <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                      <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-primary" />
                        {tr('Upcoming Events', 'आगामी कार्यक्रम')}
                      </h2>
                      <button
                        type="button"
                        onClick={() => go('/timetable', { view: 'calendar' })}
                        className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        {tr('Calendar', 'कैलेंडर')}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="divide-y divide-border">
                      {data.events.slice(0, 3).map((ev, idx) => (
                        <div key={ev.id ?? idx} className="px-4 py-2.5 flex items-center justify-between gap-2">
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
        )}
      </div>
    </VFPageContainer>
  );
}
