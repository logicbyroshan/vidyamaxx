import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  History,
  IndianRupee,
  Layers,
  Pencil,
  Plus,
  Printer,
  Receipt as ReceiptIcon,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { ApiError, apiClient, extractApiList } from '@vidyafloww/api';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { escapeHtml } from '@vidyafloww/utils';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFConfirmDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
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
import { FeesOverviewView, type FeeView } from '../components/finance/FeesOverviewView';
import { printHtmlViaIframe } from '../components/profile/types';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { hasTeacherTask, useTeacherTasks } from '../hooks/useTeacherTasks';
import { showToast } from '../layouts/ToastContainer';

type Student = {
  id: string;
  admission_number: string;
  full_name: string;
  current_roll_number?: string;
  class_section_label: string;
};

type StudentLookupSummary = {
  invoice_count: number;
  pending_count: number;
  overdue_count: number;
  cleared_count: number;
  total_gross_inr: string;
  total_concession_inr: string;
  total_assessed_inr: string;
  total_fines_inr: string;
  total_paid_inr: string;
  total_due_inr: string;
  overdue_due_inr: string;
  active_grants_count: number;
  active_waiver_inr: string;
};

type StudentLookupRow = {
  id: string;
  admission_number: string;
  full_name: string;
  roll_number: string;
  class_section_label: string;
  status?: string;
  summary: StudentLookupSummary;
};

type PaymentModeOption = {
  id: string;
  code: string;
  name: string;
  requires_reference: boolean;
  active: boolean;
};

type IssuedReceiptSummary = {
  receipt: Receipt;
  invoice_number: string;
  class_section_label: string;
  remaining_due_inr: string;
  invoice_status: string;
  idempotent_replay: boolean;
};

type GradeClassItem = {
  id: string;
  code: string;
  name: string;
  hindi_name?: string;
};

type AcademicSessionItem = {
  id: string;
  code: string;
  name: string;
  is_current: boolean;
};

type Receipt = {
  id: string;
  receipt_number: string;
  invoice: string;
  admission_number: string;
  student_name: string;
  amount_inr: string;
  payment_mode: string;
  period_label: string;
  cashier_name: string;
  paid_at: string;
  status: 'ISSUED' | 'REVERSED' | string;
  reversal_reason: string;
};

type PrintableReceiptPayload = {
  receipt: Receipt;
  invoice: {
    id: string;
    invoice_number: string;
    class_section_label: string;
    period_label: string;
    due_date: string | null;
    payment_plan: string;
    gross_fee_inr: string;
    scholarship_relief_inr: string;
    net_assessed_fee_inr: string;
    late_fine_inr: string;
    paid_amount_inr: string;
    due_amount_inr: string;
    status: string;
  };
  school: {
    name: string;
    short_code: string;
    city: string;
  };
  branch: {
    id: string;
    code: string;
    name: string;
  } | null;
};

type InvoiceRow = {
  id: string;
  invoice_number: string;
  student: string | null;
  fee_structure: string | null;
  fee_structure_name: string | null;
  academic_session: string | null;
  student_name: string;
  admission_number: string;
  roll_number?: string;
  class_section_label: string;
  payment_plan: string;
  period_label: string;
  due_date: string | null;
  gross_fee_inr: string;
  scholarship_relief_inr: string;
  net_assessed_fee_inr: string;
  late_fine_inr: string;
  late_fine_assessed_at: string | null;
  paid_amount_inr: string;
  due_amount_inr: string;
  status: 'Cleared' | 'Pending' | 'Overdue' | string;
  receipts: Receipt[];
};

type CustomFeeHead = {
  code?: string;
  label: string;
  category?: string;
  amount_inr: string | number;
};

type FeeStructureRow = {
  id: string;
  academic_session: string | null;
  academic_session_name: string | null;
  grade_class: string | null;
  grade_class_name: string | null;
  grade_class_label: string;
  name: string;
  structure_code: string;
  billing_frequency: 'monthly' | 'quarterly' | 'term' | 'annual';
  due_day_of_month: number;
  base_tuition_inr: string;
  lab_tech_fee_inr: string;
  transport_fee_inr: string;
  library_fee_inr: string;
  fee_heads_json: CustomFeeHead[];
  charge_category?: string;
  gst_rate_pct?: string;
  gst_mode?: 'exempt' | 'exclusive' | 'inclusive';
  annual_total_inr: string;
  period_gross_inr: string;
  late_fine_enabled: boolean;
  late_fine_grace_days: number;
  late_fine_type: 'flat' | 'daily';
  late_fine_amount_inr: string;
  late_fine_cap_inr: string;
  is_active: boolean;
  archived_at: string | null;
};

type LedgerRow = {
  id: string;
  invoice: string;
  invoice_number: string;
  admission_number: string;
  student_name: string;
  class_section_label: string;
  receipt: string | null;
  receipt_number: string | null;
  receipt_status: string | null;
  payment_mode: string | null;
  transaction_type: 'CREDIT_COLLECTION' | 'DEBIT_REVERSAL' | 'DEBIT_LATE_FINE' | string;
  amount_inr: string;
  narration: string;
  idempotency_key: string | null;
  created_at: string;
};

type ScholarshipRow = {
  id: string;
  student: string | null;
  admission_number: string;
  student_name: string;
  scheme_name: string;
  category: string;
  waiver_pct: number;
  waiver_amount_inr: string;
  funding_agency: string;
  sanction_ref: string;
  status: 'Pending' | 'Active Disbursed' | 'Revoked' | string;
  notes: string;
  created_at: string;
};

type PendingAction = {
  title: string;
  description: string;
  confirmText: string;
  variant: 'primary' | 'danger' | 'warning';
  run: () => Promise<void>;
};

const BASE = '/api/v1/finance/';

export default function Finance({
  activeView: controlledView,
  onNavigateView,
  initialSearch,
  initialAutoOpenInvoice,
}: {
  activeView?: FeeView;
  onNavigateView?: (view: FeeView) => void;
  initialSearch?: string;
  initialAutoOpenInvoice?: boolean;
} = {}) {
  const { lang } = useTranslation();
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);

  if (!membership?.school_id) {
    return (
      <VFPageContainer>
        <p className="text-sm text-muted-foreground">
          {lang === 'hi'
            ? 'शुल्क खाता देखने के लिए कृपया एक विद्यालय चुनें।'
            : 'Please select a school to view fees and payments.'}
        </p>
      </VFPageContainer>
    );
  }

  return (
    <FinanceWorkspace
      key={JSON.stringify([
        membership.tenant_id,
        membership.school_id,
        membership.id,
        branch,
      ])}
      controlledView={controlledView}
      onNavigateView={onNavigateView}
      initialSearch={initialSearch}
      initialAutoOpenInvoice={initialAutoOpenInvoice}
    />
  );
}

function FinanceWorkspace({
  controlledView,
  onNavigateView,
  initialSearch,
  initialAutoOpenInvoice,
}: {
  controlledView?: FeeView;
  onNavigateView?: (view: FeeView) => void;
  initialSearch?: string;
  initialAutoOpenInvoice?: boolean;
}) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const scope = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const branch = useGlobalStore((s) => s.activeBranchId);

  const effectiveRoles = getEffectiveRoles(scope, memberships);
  const isTeacherTaskOnly =
    effectiveRoles.includes(ROLES.TEACHER) &&
    !effectiveRoles.some(
      (r) =>
        r === ROLES.PLATFORM_ADMIN ||
        r === ROLES.PLATFORM_EXECUTIVE ||
        r === ROLES.SCHOOL_ADMIN ||
        r === ROLES.SCHOOL_EXECUTIVE ||
        r === ROLES.PRINCIPAL ||
        r === ROLES.DEMO,
    );
  const canManageStructure = effectiveRoles.some(
    (r) =>
      r === ROLES.PRINCIPAL ||
      r === ROLES.SCHOOL_EXECUTIVE ||
      r === ROLES.SCHOOL_ADMIN ||
      r === ROLES.DEMO,
  );
  const teacherTasksState = useTeacherTasks();
  const canTaskCollectionView =
    !isTeacherTaskOnly || hasTeacherTask(teacherTasksState.tasks, 'fees.collection', 'view');
  const canTaskCollectionCreate =
    !isTeacherTaskOnly || hasTeacherTask(teacherTasksState.tasks, 'fees.collection', 'create');
  const canTaskHistoryView =
    !isTeacherTaskOnly || hasTeacherTask(teacherTasksState.tasks, 'fees.history', 'view');
  const hasAnyTeacherFinanceTask = canTaskCollectionView || canTaskHistoryView;
  const teacherTasksReady =
    !isTeacherTaskOnly || (!teacherTasksState.isLoading && teacherTasksState.isKnown);

  const scopeKey = [scope?.tenant_id, scope?.school_id, scope?.id, branch];
  const invoicesKey = [BASE, 'invoices', ...scopeKey];
  const structuresKey = [BASE, 'structures', ...scopeKey];
  const ledgerKey = [BASE, 'ledger', ...scopeKey];
  const scholarshipsKey = [BASE, 'scholarships', ...scopeKey];

  const [localView, setLocalView] = useState<FeeView>('overview');
  const requestedView: FeeView = controlledView ?? localView;
  const activeView: FeeView = isTeacherTaskOnly
    ? requestedView === 'history' && canTaskHistoryView
      ? 'history'
      : requestedView === 'collection' && canTaskCollectionView
        ? 'collection'
        : canTaskCollectionView
          ? 'collection'
          : 'history'
    : requestedView;
  const [search, setSearch] = useState('');
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const navigateFeeView = (view: FeeView) => {
    if (isTeacherTaskOnly) {
      if (view === 'collection' && !canTaskCollectionView) return;
      if (view === 'history' && !canTaskHistoryView) return;
      if (view !== 'collection' && view !== 'history') return;
    }
    setSearch('');
    setConfirmError(null);
    setSavedNotice(null);
    if (onNavigateView) {
      onNavigateView(view);
    } else {
      setLocalView(view);
    }
  };
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<string>('ALL');
  const [refundStatusFilter, setRefundStatusFilter] = useState<'ALL' | 'ISSUED' | 'REVERSED'>('ALL');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'ALL' | 'ISSUED' | 'REVERSED'>('ALL');
  const [selectedStructureKey, setSelectedStructureKey] = useState<string | null>(null);
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<string>('ALL');
  const [activeReportTab, setActiveReportTab] = useState<
    'class-summary' | 'defaulters' | 'payment-modes' | 'concessions' | 'ledger'
  >('class-summary');
  const [collectionClassFilter, setCollectionClassFilter] = useState<string>('ALL');

  // Student-first Fee Collection state (table list -> separate full-page form on Collect Fee)
  const [collectionFormOpen, setCollectionFormOpen] = useState(false);
  const [studentLookupText, setStudentLookupText] = useState('');
  const [debouncedLookup, setDebouncedLookup] = useState('');
  const [lookupDropdownOpen, setLookupDropdownOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<StudentLookupRow | null>(null);
  const [showClearedForStudent, setShowClearedForStudent] = useState(false);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [collectAmountInput, setCollectAmountInput] = useState('');
  const [collectReceiptInput, setCollectReceiptInput] = useState('');
  const [collectPaymentMode, setCollectPaymentMode] = useState('UPI / QR Code');
  const [collectPeriodInput, setCollectPeriodInput] = useState('');
  const [collectInstrumentRef, setCollectInstrumentRef] = useState('');
  const [collectBankName, setCollectBankName] = useState('');
  const [collectIdempotencyKey, setCollectIdempotencyKey] = useState('');
  const [collectSubmitting, setCollectSubmitting] = useState(false);
  const [lastIssuedReceipts, setLastIssuedReceipts] = useState<IssuedReceiptSummary[]>([]);

  const makeSuggestedReceiptNo = (prefix = 'RCP') => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const rand = String(Math.floor(1000 + Math.random() * 9000));
    return `${prefix}-${y}${m}${d}-${rand}`;
  };

  const makeIdempotencyKey = (seed = 'col') => {
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 12)
        : Math.random().toString(36).slice(2, 14);
    return `fee:${seed}:${Date.now()}:${rand}`;
  };

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedLookup(studentLookupText.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [studentLookupText]);

  // Drawers & selected items
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [isCreateInvoiceOpen, setIsCreateInvoiceOpen] = useState(false);

  // Support direct task shortcuts `/finance?action=collect` and `/finance?view=collection&adm=...`
  useEffect(() => {
    if (isTeacherTaskOnly) return;
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('action') === 'collect') {
      navigateFeeView('collection');
      setIsCreateInvoiceOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTeacherTaskOnly]);

  const [didAutoOpenAdm, setDidAutoOpenAdm] = useState(false);
  useEffect(() => {
    if (initialSearch) {
      setSearch(initialSearch);
      setDidAutoOpenAdm(false);
    }
  }, [initialSearch]);
  const [reversingId, setReversingId] = useState<string | null>(null);
  const [fineTargetInvoice, setFineTargetInvoice] = useState<InvoiceRow | null>(null);
  const [fineAmountInput, setFineAmountInput] = useState('');
  const [fineForceOverdue, setFineForceOverdue] = useState(false);
  const [fineNarration, setFineNarration] = useState('');

  // Fee Structure drawer state
  const [isStructureDrawerOpen, setIsStructureDrawerOpen] = useState(false);
  const [editingStructure, setEditingStructure] = useState<FeeStructureRow | null>(null);
  const [structName, setStructName] = useState('');
  const [structCode, setStructCode] = useState('');
  const [structGradeId, setStructGradeId] = useState('');
  const [structGradeLabel, setStructGradeLabel] = useState('');
  const [structSessionId, setStructSessionId] = useState('');
  const [structFrequency, setStructFrequency] = useState<'monthly' | 'quarterly' | 'term' | 'annual'>('monthly');
  const [structDueDay, setStructDueDay] = useState('10');
  const [structTuition, setStructTuition] = useState('42000.00');
  const [structLab, setStructLab] = useState('5000.00');
  const [structTransport, setStructTransport] = useState('4500.00');
  const [structLibrary, setStructLibrary] = useState('2500.00');
  const [structCustomHeads, setStructCustomHeads] = useState<CustomFeeHead[]>([]);
  const [structChargeCategory, setStructChargeCategory] = useState('Tuition & Academic');
  const [structGstRate, setStructGstRate] = useState('0');
  const [structGstMode, setStructGstMode] = useState<'exempt' | 'exclusive' | 'inclusive'>('exempt');
  const [structLateFineEnabled, setStructLateFineEnabled] = useState(false);
  const [structGraceDays, setStructGraceDays] = useState('5');
  const [structFineType, setStructFineType] = useState<'flat' | 'daily'>('flat');
  const [structFineAmount, setStructFineAmount] = useState('0.00');
  const [structFineCap, setStructFineCap] = useState('0.00');

  // Generate Invoices drawer state
  const [generateTargetStructure, setGenerateTargetStructure] = useState<FeeStructureRow | null>(null);
  const [genPeriodLabel, setGenPeriodLabel] = useState('');
  const [genDueDate, setGenDueDate] = useState('');
  const [genSessionId, setGenSessionId] = useState('');

  // Scholarship drawer state
  const [isScholarshipDrawerOpen, setIsScholarshipDrawerOpen] = useState(false);

  // Printable receipt drawer state
  const [printableReceipt, setPrintableReceipt] = useState<PrintableReceiptPayload | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);

  // Confirmation & feedback
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  useEffect(() => {
    return () => {
      queryClient.removeQueries({ queryKey: [BASE] });
    };
  }, [queryClient]);

  const invoicesQuery = useQuery({
    queryKey: invoicesKey,
    gcTime: 0,
    enabled: Boolean(scope?.school_id) && teacherTasksReady && hasAnyTeacherFinanceTask,
    queryFn: async ({ signal }) =>
      extractApiList<InvoiceRow>(await apiClient.get(`${BASE}invoices/`, { signal })),
  });

  const structuresQuery = useQuery({
    queryKey: structuresKey,
    gcTime: 0,
    enabled: Boolean(scope?.school_id) && !isTeacherTaskOnly,
    queryFn: async ({ signal }) =>
      extractApiList<FeeStructureRow>(
        await apiClient.get(`${BASE}structures/`, { signal }),
      ),
  });

  const ledgerQuery = useQuery({
    queryKey: ledgerKey,
    gcTime: 0,
    enabled: Boolean(scope?.school_id) && !isTeacherTaskOnly && activeView === 'reports',
    queryFn: async ({ signal }) =>
      extractApiList<LedgerRow>(await apiClient.get(`${BASE}ledger/`, { signal })),
  });

  const scholarshipsQuery = useQuery({
    queryKey: scholarshipsKey,
    gcTime: 0,
    enabled:
      Boolean(scope?.school_id) &&
      !isTeacherTaskOnly &&
      (activeView === 'overview' || activeView === 'allocation' || activeView === 'reports'),
    queryFn: async ({ signal }) =>
      extractApiList<ScholarshipRow>(await apiClient.get(`${BASE}scholarships/`, { signal })),
  });

  const classesQuery = useQuery({
    queryKey: ['/api/v1/academics/classes/', ...scopeKey],
    gcTime: 60_000,
    enabled: Boolean(scope?.school_id) && !isTeacherTaskOnly,
    queryFn: async ({ signal }) =>
      extractApiList<GradeClassItem>(await apiClient.get('/api/v1/academics/classes/', { signal })),
  });

  const sessionsQuery = useQuery({
    queryKey: ['/api/v1/academics/sessions/', ...scopeKey],
    gcTime: 60_000,
    enabled: Boolean(scope?.school_id) && !isTeacherTaskOnly,
    queryFn: async ({ signal }) =>
      extractApiList<AcademicSessionItem>(await apiClient.get('/api/v1/academics/sessions/', { signal })),
  });

  const paymentModesQuery = useQuery({
    queryKey: [BASE, 'payment-modes', ...scopeKey],
    gcTime: 60_000,
    enabled:
      Boolean(scope?.school_id) &&
      teacherTasksReady &&
      activeView === 'collection' &&
      canTaskCollectionView &&
      canTaskCollectionCreate,
    queryFn: async ({ signal }) =>
      extractApiList<PaymentModeOption>(
        await apiClient.get(`${BASE}payment-modes/`, { params: { active: 'true' }, signal }),
      ),
  });

  const receiptSetupQuery = useQuery({
    queryKey: [BASE, 'receipt-setup', ...scopeKey],
    gcTime: 60_000,
    enabled:
      Boolean(scope?.school_id) &&
      teacherTasksReady &&
      activeView === 'collection' &&
      canTaskCollectionView &&
      canTaskCollectionCreate,
    queryFn: async ({ signal }) => {
      const resp = await apiClient.get<{ data?: { prefix?: string }; prefix?: string }>(
        `${BASE}receipt-setup/`,
        { signal },
      );
      return resp.data?.data ?? resp.data;
    },
  });

  const receiptPrefix = (receiptSetupQuery.data?.prefix || 'RCP').trim().toUpperCase() || 'RCP';

  const studentLookupQuery = useQuery({
    queryKey: [BASE, 'students-lookup', debouncedLookup, ...scopeKey],
    gcTime: 30_000,
    enabled:
      Boolean(scope?.school_id) &&
      teacherTasksReady &&
      activeView === 'collection' &&
      canTaskCollectionView &&
      debouncedLookup.length >= 1,
    queryFn: async ({ signal }) =>
      extractApiList<StudentLookupRow>(
        await apiClient.get(`${BASE}students/lookup/`, {
          params: { search: debouncedLookup, limit: 20 },
          signal,
        }),
      ),
  });

  const selectedStudentInvoicesQuery = useQuery({
    queryKey: [BASE, 'student-invoices', selectedStudent?.id ?? '', selectedStudent?.admission_number ?? '', ...scopeKey],
    gcTime: 0,
    enabled:
      Boolean(scope?.school_id) &&
      teacherTasksReady &&
      activeView === 'collection' &&
      canTaskCollectionView &&
      Boolean(selectedStudent),
    queryFn: async ({ signal }) => {
      const params: Record<string, string> = {};
      if (selectedStudent?.id && !selectedStudent.id.startsWith('local:')) {
        params.student_id = selectedStudent.id;
      } else if (selectedStudent?.admission_number) {
        params.admission_number = selectedStudent.admission_number;
      }
      return extractApiList<InvoiceRow>(await apiClient.get(`${BASE}invoices/`, { params, signal }));
    },
  });

  const currentInvoice = invoicesQuery.data?.find((r) => r.id === selectedInvoiceId) ?? null;

  const invalidateAllFinance = async () => {
    await queryClient.invalidateQueries({ queryKey: [BASE] });
  };

  const formatError = (err: unknown): string => {
    const fallback = t(
      'Could not complete the operation. Verify values and permissions.',
      'कार्य पूरा नहीं हो सका। विवरण और अनुमतियाँ जाँचें।',
    );
    if (err instanceof ApiError) {
      const fieldMsgs = err.errors
        ? Object.entries(err.errors)
            .flatMap(([k, v]) => {
              const msgs = Array.isArray(v) ? v : [String(v)];
              return msgs
                .filter(Boolean)
                .map((m) => (k === 'non_field_errors' ? m : `${k}: ${m}`));
            })
            .join(' · ')
        : '';
      const baseMsg =
        err.message && err.message !== 'An API error occurred.' ? err.message : '';
      if (baseMsg && fieldMsgs) return `${baseMsg} (${fieldMsgs})`;
      if (fieldMsgs) return fieldMsgs;
      if (baseMsg) return baseMsg;
    } else if (err instanceof Error && err.message) {
      return err.message;
    }
    return fallback;
  };

  const translatePaymentMode = (mode: string) => {
    switch (mode) {
      case 'UPI / QR Code':
        return t('UPI / QR Code', 'यूपीआई / क्यूआर कोड');
      case 'Cash':
        return t('Cash', 'नकद');
      case 'NEFT / Bank Transfer':
        return t('NEFT / Bank Transfer', 'एनईएफटी / बैंक ट्रांसफर');
      case 'Cheque / DD':
        return t('Cheque / DD', 'चेक / डीडी');
      case 'Cheque':
        return t('Cheque', 'चेक');
      case 'RTGS':
        return 'RTGS';
      case 'NEFT':
        return 'NEFT';
      case 'Demand Draft (DD)':
        return t('Demand Draft (DD)', 'डिमांड ड्राफ्ट (DD)');
      case 'Card':
      case 'Card / POS':
        return t('Card / POS', 'कार्ड / POS');
      default:
        return mode;
    }
  };

  const translatePaymentPlan = (plan: string) => {
    switch (plan) {
      case 'Monthly Installments':
      case 'Monthly':
        return t('Monthly', 'मासिक');
      case 'Quarterly':
        return t('Quarterly', 'त्रैमासिक');
      case 'Term-wise':
      case 'Term':
        return t('Term-wise', 'सत्रवार');
      case 'Annual':
        return t('Annual', 'वार्षिक');
      default:
        return plan;
    }
  };

  const translateFrequency = (freq: string) => {
    switch (freq) {
      case 'monthly':
        return t('Monthly', 'मासिक');
      case 'quarterly':
        return t('Quarterly', 'त्रैमासिक');
      case 'term':
        return t('Term-wise', 'सत्रवार');
      case 'annual':
        return t('Annual', 'वार्षिक');
      default:
        return freq;
    }
  };

  const statusLabel = (status: string) => {
    if (status === 'Cleared') return t('Cleared', 'चुकता');
    if (status === 'Overdue') return t('Overdue', 'अतिदेय');
    if (status === 'Pending') return t('Pending', 'बकाया');
    if (status === 'ISSUED') return t('Issued', 'जारी');
    if (status === 'REVERSED') return t('Reversed', 'वापस (रिवर्स)');
    if (status === 'Active Disbursed') return t('Active Disbursed', 'सक्रिय वितरित');
    if (status === 'Revoked') return t('Revoked', 'निरस्त');
    return status;
  };

  const statusTone = (status: string): 'success' | 'danger' | 'warning' | 'secondary' => {
    if (status === 'Cleared' || status === 'ISSUED' || status === 'Active Disbursed') return 'success';
    if (status === 'Overdue' || status === 'REVERSED' || status === 'Revoked') return 'danger';
    return 'warning';
  };

  const txnTypeLabel = (txnType: string) => {
    if (txnType === 'CREDIT_COLLECTION') return t('Fee Collection', 'शुल्क संग्रह');
    if (txnType === 'DEBIT_REVERSAL') return t('Receipt Reversal', 'रसीद वापसी');
    if (txnType === 'DEBIT_LATE_FINE') return t('Late Fine', 'विलंब शुल्क');
    return txnType;
  };

  const txnTypeTone = (txnType: string): 'success' | 'danger' | 'warning' => {
    if (txnType === 'CREDIT_COLLECTION') return 'success';
    if (txnType === 'DEBIT_REVERSAL') return 'danger';
    return 'warning';
  };

  const openReceiptViewer = async (receiptId: string) => {
    setReceiptLoading(true);
    setConfirmError(null);
    try {
      const resp = await apiClient.get<{ data: PrintableReceiptPayload }>(`${BASE}receipts/${receiptId}/`);
      setPrintableReceipt(resp.data.data);
    } catch (err) {
      setConfirmError(formatError(err));
    } finally {
      setReceiptLoading(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setConfirmError(null);
    try {
      const params: Record<string, string> = {};
      if (invoiceStatusFilter !== 'ALL') params.status = invoiceStatusFilter;
      if (search.trim()) params.search = search.trim();
      const resp = await apiClient.get<Blob>(`${BASE}invoices/export/`, {
        params,
        responseType: 'blob',
      });
      const blobUrl = window.URL.createObjectURL(new Blob([resp.data], { type: 'text/csv;charset=utf-8;' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', 'fee-invoices.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
      showToast({ title: t('CSV exported.', 'सीएसवी निर्यात किया गया।'), type: 'success' });
    } catch (err) {
      setConfirmError(formatError(err));
    } finally {
      setExportingCsv(false);
    }
  };

  const writeMutation = useMutation({
    retry: false,
    mutationFn: async ({
      form,
      path,
    }: {
      form: HTMLFormElement;
      path: string;
    }) => {
      const fields = Object.fromEntries(new FormData(form)) as Record<string, string>;

      if (path === 'invoices/') {
        const admission = (fields.admission_number ?? '').trim();
        const candidates = extractApiList<Student>(
          await apiClient.get('/api/v1/students/', {
            params: { search: admission },
          }),
        ).filter((s) => s.admission_number.trim() === admission);
        const student = candidates[0];
        if (!student || candidates.length !== 1) {
          throw new Error(
            t(
              `Student not found for admission number "${admission}".`,
              `प्रवेश संख्या "${admission}" के लिए विद्यार्थी नहीं मिला।`,
            ),
          );
        }

        const gross = Number(fields.gross_fee_inr);
        const relief = Number(fields.scholarship_relief_inr || '0');
        if (!Number.isFinite(gross) || gross <= 0) {
          throw new Error(
            t('Gross fee must be greater than zero.', 'कुल शुल्क शून्य से अधिक होना चाहिए।'),
          );
        }
        if (!Number.isFinite(relief) || relief < 0 || relief > gross) {
          throw new Error(
            t(
              'Scholarship relief cannot exceed gross fee.',
              'छात्रवृत्ति छूट कुल शुल्क से अधिक नहीं हो सकती।',
            ),
          );
        }

        const netAssessed = (gross - relief).toFixed(2);
        const classLabel = student.class_section_label || '10-A';

        setPendingAction({
          title: t('Create Fee Invoice?', 'बिल बनाने की पुष्टि करें?'),
          description: [student.full_name, admission, classLabel, `₹${netAssessed}`].join(' · '),
          confirmText: t('Create Invoice', 'बिल बनाएँ'),
          variant: 'primary',
          run: async () => {
            await apiClient.post(`${BASE}invoices/`, {
              invoice_number: fields.invoice_number.trim(),
              student: student.id,
              admission_number: admission,
              student_name: student.full_name,
              class_section_label: classLabel,
              payment_plan: fields.payment_plan || 'Monthly Installments',
              period_label: (fields.period_label || '').trim(),
              due_date: fields.due_date || null,
              gross_fee_inr: gross.toFixed(2),
              scholarship_relief_inr: relief.toFixed(2),
            });
            form.reset();
            await invalidateAllFinance();
            setIsCreateInvoiceOpen(false);
            setSavedNotice(t('Invoice created.', 'बिल बनाया गया।'));
          },
        });
        return false;
      }

      if (path === 'collect/') {
        if (isTeacherTaskOnly && !canTaskCollectionCreate) {
          throw new Error(
            t('You have view-only access to fee collection.', 'आपको शुल्क संग्रह की केवल देखने की अनुमति है।'),
          );
        }
        if (!currentInvoice) {
          throw new Error(t('Select an invoice first.', 'पहले एक बिल चुनें।'));
        }
        const amount = Number(fields.amount_inr);
        const due = Number(currentInvoice.due_amount_inr);
        if (!Number.isFinite(amount) || amount <= 0 || amount > due) {
          throw new Error(
            t(
              `Payment amount must be between ₹0.01 and ₹${currentInvoice.due_amount_inr}.`,
              `भुगतान राशि ₹0.01 और ₹${currentInvoice.due_amount_inr} के बीच होनी चाहिए।`,
            ),
          );
        }
        const receiptNo = fields.receipt_number.trim();
        setPendingAction({
          title: t('Record Payment?', 'भुगतान दर्ज करें?'),
          description: [
            currentInvoice.student_name,
            currentInvoice.invoice_number,
            receiptNo,
            `₹${amount.toFixed(2)}`,
          ].join(' · '),
          confirmText: t('Record Payment', 'भुगतान दर्ज करें'),
          variant: 'primary',
          run: async () => {
            const refParts = [
              (fields.period_label || '').trim() || 'Installment Payment',
              (fields.instrument_ref || '').trim() ? `Ref: ${fields.instrument_ref.trim()}` : '',
              (fields.bank_name || '').trim() ? `Bank: ${fields.bank_name.trim()}` : '',
            ].filter(Boolean);
            const resp = await apiClient.post<{
              receipt?: Receipt;
              data?: { receipt?: Receipt };
            }>(`${BASE}collect/`, {
              invoice_id: currentInvoice.id,
              receipt_number: receiptNo,
              amount_inr: amount.toFixed(2),
              payment_mode: fields.payment_mode || 'UPI / QR Code',
              period_label: refParts.join(' · '),
              idempotency_key: `payment:${currentInvoice.id}:${receiptNo}`,
            });
            const createdReceipt = resp.data?.data?.receipt ?? resp.data?.receipt;
            form.reset();
            await invalidateAllFinance();
            setSavedNotice(t('Payment recorded.', 'भुगतान दर्ज किया गया।'));
            if (createdReceipt?.id) {
              void openReceiptViewer(createdReceipt.id);
            }
          },
        });
        return false;
      }

      if (path.startsWith('receipts/') && path.endsWith('/reverse/')) {
        const reason = (fields.reason ?? '').trim();
        if (!reason) {
          throw new Error(t('A reversal reason is required.', 'रसीद वापस करने का कारण आवश्यक है।'));
        }
        setPendingAction({
          title: t('Reverse Receipt?', 'क्या यह रसीद वापस (रिवर्स) करें?'),
          description: [currentInvoice?.invoice_number ?? '', reason].filter(Boolean).join(' · '),
          confirmText: t('Reverse Receipt', 'रसीद वापस करें'),
          variant: 'danger',
          run: async () => {
            await apiClient.post(`${BASE}${path}`, { reason });
            setReversingId(null);
            form.reset();
            await invalidateAllFinance();
            setSavedNotice(t('Receipt reversed.', 'रसीद वापस की गई।'));
          },
        });
        return false;
      }

      if (path === 'scholarships/') {
        const admission = (fields.admission_number ?? '').trim();
        const candidates = extractApiList<Student>(
          await apiClient.get('/api/v1/students/', {
            params: { search: admission },
          }),
        ).filter((s) => s.admission_number.trim() === admission);
        const student = candidates[0];
        if (!student || candidates.length !== 1) {
          throw new Error(
            t(
              `Student not found for admission number "${admission}".`,
              `प्रवेश संख्या "${admission}" के लिए विद्यार्थी नहीं मिला।`,
            ),
          );
        }
        const waiverPct = Number(fields.waiver_pct || '0');
        const waiverAmt = Number(fields.waiver_amount_inr || '0');
        if (!Number.isFinite(waiverPct) || waiverPct < 0 || waiverPct > 100) {
          throw new Error(t('Waiver % must be between 0 and 100.', 'छूट प्रतिशत 0 और 100 के बीच होना चाहिए।'));
        }
        if (!Number.isFinite(waiverAmt) || waiverAmt < 0) {
          throw new Error(t('Waiver amount cannot be negative.', 'छूट राशि ऋणात्मक नहीं हो सकती।'));
        }

        const schemeName = (fields.scheme_name ?? '').trim();
        setPendingAction({
          title: t('Create Scholarship Grant?', 'छात्रवृत्ति अनुदान बनाएँ?'),
          description: [student.full_name, admission, schemeName, `₹${waiverAmt.toFixed(2)}`].join(' · '),
          confirmText: t('Save Grant', 'अनुदान सहेजें'),
          variant: 'primary',
          run: async () => {
            await apiClient.post(`${BASE}scholarships/`, {
              student: student.id,
              admission_number: admission,
              student_name: student.full_name,
              scheme_name: schemeName,
              category: (fields.category || '').trim() || 'Academic Merit',
              waiver_pct: Math.round(waiverPct),
              waiver_amount_inr: waiverAmt.toFixed(2),
              funding_agency: (fields.funding_agency || '').trim() || 'AdarshFlow Foundation Trust',
              sanction_ref: (fields.sanction_ref || '').trim(),
              status: fields.status || 'Active Disbursed',
              notes: (fields.notes || '').trim(),
            });
            form.reset();
            await invalidateAllFinance();
            setIsScholarshipDrawerOpen(false);
            setSavedNotice(t('Scholarship grant recorded.', 'छात्रवृत्ति अनुदान दर्ज किया गया।'));
          },
        });
        return false;
      }

      return true;
    },
    onSuccess: async (saved) => {
      if (saved) await invoicesQuery.refetch();
    },
  });

  const openStructureDrawer = (
    existing: FeeStructureRow | null,
    presetClass?: { id: string; label: string },
  ) => {
    setConfirmError(null);
    setSavedNotice(null);
    setEditingStructure(existing);
    if (existing) {
      setStructName(existing.name || '');
      setStructCode(existing.structure_code || '');
      setStructGradeId(existing.grade_class || '');
      setStructGradeLabel(existing.grade_class_label || '');
      setStructSessionId(existing.academic_session || '');
      setStructFrequency(existing.billing_frequency || 'monthly');
      setStructDueDay(String(existing.due_day_of_month ?? 10));
      setStructTuition(existing.base_tuition_inr || '0.00');
      setStructLab(existing.lab_tech_fee_inr || '0.00');
      setStructTransport(existing.transport_fee_inr || '0.00');
      setStructLibrary(existing.library_fee_inr || '0.00');
      setStructCustomHeads(Array.isArray(existing.fee_heads_json) ? existing.fee_heads_json : []);
      setStructChargeCategory(existing.charge_category || 'Tuition & Academic');
      setStructGstRate(String(Number(existing.gst_rate_pct ?? 0)));
      setStructGstMode(existing.gst_mode || 'exempt');
      setStructLateFineEnabled(Boolean(existing.late_fine_enabled));
      setStructGraceDays(String(existing.late_fine_grace_days ?? 5));
      setStructFineType(existing.late_fine_type || 'flat');
      setStructFineAmount(existing.late_fine_amount_inr || '0.00');
      setStructFineCap(existing.late_fine_cap_inr || '0.00');
    } else {
      const currentSess = sessionsQuery.data?.find((s) => s.is_current) ?? sessionsQuery.data?.[0];
      const firstClass = classesQuery.data?.[0];
      const targetId = presetClass?.id ?? firstClass?.id ?? '';
      const targetLabel = presetClass?.label ?? firstClass?.name ?? 'Class 10';
      setStructName(presetClass ? `${targetLabel} Fee Structure` : '');
      setStructCode('');
      setStructGradeId(targetId);
      setStructGradeLabel(targetLabel);
      setStructSessionId(currentSess?.id ?? '');
      setStructFrequency('monthly');
      setStructDueDay('10');
      setStructTuition('42000.00');
      setStructLab('5000.00');
      setStructTransport('4500.00');
      setStructLibrary('2500.00');
      setStructCustomHeads([]);
      setStructChargeCategory('Tuition & Academic');
      setStructGstRate('0');
      setStructGstMode('exempt');
      setStructLateFineEnabled(false);
      setStructGraceDays('5');
      setStructFineType('flat');
      setStructFineAmount('0.00');
      setStructFineCap('0.00');
    }
    setIsStructureDrawerOpen(true);
  };

  const liveStructureTotals = useMemo(() => {
    const std =
      (Number(structTuition) || 0) +
      (Number(structLab) || 0) +
      (Number(structTransport) || 0) +
      (Number(structLibrary) || 0);
    const custom = structCustomHeads.reduce((acc, h) => acc + (Number(h.amount_inr) || 0), 0);
    const subtotal = Math.max(0, std + custom);
    const gstPct = structGstMode === 'exclusive' ? Math.max(0, Number(structGstRate) || 0) : 0;
    const gstAmt = (subtotal * gstPct) / 100;
    const annual = subtotal + gstAmt;
    const divisor = structFrequency === 'monthly' ? 12 : structFrequency === 'quarterly' ? 4 : structFrequency === 'term' ? 2 : 1;
    return {
      annual: annual.toFixed(2),
      period: (annual / divisor).toFixed(2),
      gst: gstAmt.toFixed(2),
    };
  }, [structTuition, structLab, structTransport, structLibrary, structCustomHeads, structFrequency, structGstMode, structGstRate]);

  const submitStructureForm = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setConfirmError(null);
    setSavedNotice(null);
    const cleanedHeads = structCustomHeads
      .filter((h) => (h.code || '').trim() || h.label.trim())
      .map((h) => ({
        code: (h.code || h.label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 16) || 'FEE').trim(),
        label: h.label.trim(),
        ...(h.category ? { category: h.category } : {}),
        amount_inr: Number(h.amount_inr || 0).toFixed(2),
      }));
    for (const h of cleanedHeads) {
      if (!h.code || !h.label || Number(h.amount_inr) < 0) {
        setConfirmError(
          t(
            'Each custom fee head must have a valid code, label, and non-negative amount.',
            'प्रत्येक कस्टम शुल्क शीर्ष में मान्य कोड, नाम और गैर-ऋणात्मक राशि होनी चाहिए।',
          ),
        );
        return;
      }
    }

    const payload = {
      name: structName.trim(),
      structure_code: structCode.trim(),
      grade_class: structGradeId || null,
      grade_class_label: structGradeLabel.trim() || 'Class 10',
      academic_session: structSessionId || null,
      billing_frequency: structFrequency,
      due_day_of_month: Math.min(31, Math.max(1, Number(structDueDay) || 10)),
      base_tuition_inr: Number(structTuition || 0).toFixed(2),
      lab_tech_fee_inr: Number(structLab || 0).toFixed(2),
      transport_fee_inr: Number(structTransport || 0).toFixed(2),
      library_fee_inr: Number(structLibrary || 0).toFixed(2),
      fee_heads_json: cleanedHeads,
      charge_category: structChargeCategory,
      gst_rate_pct: Number(structGstRate || 0).toFixed(2),
      gst_mode: structGstMode,
      late_fine_enabled: structLateFineEnabled,
      late_fine_grace_days: Math.max(0, Number(structGraceDays) || 0),
      late_fine_type: structFineType,
      late_fine_amount_inr: Number(structFineAmount || 0).toFixed(2),
      late_fine_cap_inr: Number(structFineCap || 0).toFixed(2),
    };

    const label = payload.name || payload.grade_class_label;
    setPendingAction({
      title: editingStructure
        ? t('Update Fee Structure?', 'शुल्क संरचना अपडेट करें?')
        : t('Create Fee Structure?', 'शुल्क संरचना बनाएँ?'),
      description: [label, translateFrequency(payload.billing_frequency), `₹${liveStructureTotals.annual}`].join(' · '),
      confirmText: editingStructure ? t('Update Fee Structure', 'शुल्क संरचना अपडेट करें') : t('Create Fee Structure', 'शुल्क संरचना बनाएँ'),
      variant: 'primary',
      run: async () => {
        if (editingStructure) {
          await apiClient.patch(`${BASE}structures/${editingStructure.id}/`, payload);
          setSavedNotice(t('Fee structure updated.', 'शुल्क संरचना अपडेट की गई।'));
        } else {
          await apiClient.post(`${BASE}structures/`, payload);
          setSavedNotice(t('Fee structure created.', 'शुल्क संरचना बनाई गई।'));
        }
        await invalidateAllFinance();
        setIsStructureDrawerOpen(false);
        setEditingStructure(null);
      },
    });
  };

  const requestArchiveStructure = (structure: FeeStructureRow) => {
    setConfirmError(null);
    setPendingAction({
      title: t('Archive Fee Structure?', 'शुल्क संरचना संग्रहीत करें?'),
      description: [
        structure.name || structure.grade_class_label,
        structure.structure_code,
        t('Existing invoices will be preserved.', 'मौजूदा बिल सुरक्षित रहेंगे।'),
      ]
        .filter(Boolean)
        .join(' · '),
      confirmText: t('Archive', 'संग्रहीत करें'),
      variant: 'danger',
      run: async () => {
        await apiClient.delete(`${BASE}structures/${structure.id}/`);
        await invalidateAllFinance();
        setSavedNotice(t('Fee structure archived.', 'शुल्क संरचना संग्रहीत की गई।'));
      },
    });
  };

  const openGenerateInvoicesDrawer = (structure: FeeStructureRow) => {
    setConfirmError(null);
    setSavedNotice(null);
    setGenerateTargetStructure(structure);
    const now = new Date();
    const defaultPeriod = `${now.toLocaleString('en-US', { month: 'short' })} ${now.getFullYear()}`;
    setGenPeriodLabel(defaultPeriod);
    const dd = String(Math.min(28, Math.max(1, structure.due_day_of_month || 10))).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    setGenDueDate(`${now.getFullYear()}-${mm}-${dd}`);
    setGenSessionId(structure.academic_session || '');
  };

  const submitGenerateInvoices = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!generateTargetStructure) return;
    const period = genPeriodLabel.trim();
    if (!period) {
      setConfirmError(t('Period label is required.', 'अवधि लेबल आवश्यक है।'));
      return;
    }
    setPendingAction({
      title: t('Generate Bulk Fee Invoices?', 'थोक शुल्क बिल बनाएँ?'),
      description: [
        generateTargetStructure.name || generateTargetStructure.grade_class_label,
        period,
        `₹${generateTargetStructure.period_gross_inr}`,
      ].join(' · '),
      confirmText: t('Generate Invoices', 'बिल बनाएँ'),
      variant: 'primary',
      run: async () => {
        const resp = await apiClient.post<{
          created_count: number;
          skipped_count: number;
        }>(`${BASE}structures/${generateTargetStructure.id}/generate-invoices/`, {
          period_label: period,
          due_date: genDueDate || null,
          academic_session: genSessionId || null,
        });
        await invalidateAllFinance();
        setGenerateTargetStructure(null);
        setSavedNotice(
          t(
            `Generated ${resp.data.created_count} invoices (${resp.data.skipped_count} duplicates skipped).`,
            `${resp.data.created_count} बिल बनाए गए (${resp.data.skipped_count} डुप्लिकेट छोड़े गए)।`,
          ),
        );
      },
    });
  };

  const openAssessFineDrawer = (inv: InvoiceRow) => {
    setConfirmError(null);
    setSavedNotice(null);
    setFineTargetInvoice(inv);
    setFineAmountInput('');
    setFineForceOverdue(false);
    setFineNarration('');
  };

  const submitAssessFine = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!fineTargetInvoice) return;
    setConfirmError(null);
    const trimmedAmt = fineAmountInput.trim();
    if (trimmedAmt && (!Number.isFinite(Number(trimmedAmt)) || Number(trimmedAmt) <= 0)) {
      setConfirmError(t('Late fine amount must be greater than zero.', 'विलंब शुल्क राशि शून्य से अधिक होनी चाहिए।'));
      return;
    }
    const idempKey = `ui-fine:${fineTargetInvoice.id}:${new Date().toISOString().slice(0, 10)}:${trimmedAmt || 'policy'}`;
    setPendingAction({
      title: t('Assess Late Fine?', 'विलंब शुल्क लागू करें?'),
      description: [
        fineTargetInvoice.invoice_number,
        fineTargetInvoice.student_name,
        trimmedAmt ? `₹${Number(trimmedAmt).toFixed(2)}` : t('Per fee structure policy', 'शुल्क संरचना नीति के अनुसार'),
      ].join(' · '),
      confirmText: t('Assess Fine', 'शुल्क लागू करें'),
      variant: 'warning',
      run: async () => {
        const resp = await apiClient.post<{ idempotent_replay?: boolean }>(
          `${BASE}invoices/${fineTargetInvoice.id}/assess-late-fine/`,
          {
            amount_inr: trimmedAmt ? Number(trimmedAmt).toFixed(2) : null,
            force_overdue: fineForceOverdue,
            narration: fineNarration.trim(),
            idempotency_key: idempKey,
          },
        );
        await invalidateAllFinance();
        setFineTargetInvoice(null);
        setSavedNotice(
          resp.data.idempotent_replay
            ? t('Late fine was already assessed for this cycle (idempotent replay).', 'इस चक्र के लिए विलंब शुल्क पहले ही लागू किया जा चुका है।')
            : t('Late fine assessed and logged to ledger.', 'विलंब शुल्क लागू कर बहीखाते में दर्ज किया गया।'),
        );
      },
    });
  };

  const saveForm = (path: string) => (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!writeMutation.isPending && !confirmBusy) {
      setConfirmError(null);
      setSavedNotice(null);
      writeMutation.mutate({ path, form: event.currentTarget });
    }
  };

  const activeError = confirmError ?? (writeMutation.isError ? formatError(writeMutation.error) : null);

  const allInvoices = invoicesQuery.data ?? [];
  const visibleInvoices = allInvoices.filter((row) => {
    if (invoiceStatusFilter !== 'ALL' && row.status !== invoiceStatusFilter) return false;
    if (!search.trim()) return true;
    return [
      row.student_name,
      row.invoice_number,
      row.admission_number,
      row.roll_number ?? '',
      row.class_section_label,
      row.period_label,
    ]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  });

  // Auto-open/select the matching student or invoice when navigating from Student Profile / Global Search
  useEffect(() => {
    if (!initialAutoOpenInvoice || !initialSearch || didAutoOpenAdm) return;
    if (invoicesQuery.isPending || visibleInvoices.length === 0) return;
    const matchInv = visibleInvoices.find((inv) => Number(inv.due_amount_inr || 0) > 0) ?? visibleInvoices[0];
    setStudentLookupText(matchInv.admission_number || matchInv.student_name);
    setCollectionFormOpen(true);
    setSelectedStudent({
      id: matchInv.student ? String(matchInv.student) : `local:${matchInv.admission_number}`,
      admission_number: matchInv.admission_number,
      full_name: matchInv.student_name,
      roll_number: matchInv.roll_number || '',
      class_section_label: matchInv.class_section_label || '',
      summary: {
        invoice_count: 0,
        pending_count: 0,
        overdue_count: 0,
        cleared_count: 0,
        total_gross_inr: '0.00',
        total_concession_inr: '0.00',
        total_assessed_inr: '0.00',
        total_fines_inr: '0.00',
        total_paid_inr: '0.00',
        total_due_inr: '0.00',
        overdue_due_inr: '0.00',
        active_grants_count: 0,
        active_waiver_inr: '0.00',
      },
    });
    if (Number(matchInv.due_amount_inr || 0) > 0) {
      setSelectedInvoiceIds([matchInv.id]);
      setCollectAmountInput(Number(matchInv.due_amount_inr).toFixed(2));
      setCollectPeriodInput(matchInv.period_label || '');
      setCollectReceiptInput(makeSuggestedReceiptNo(receiptPrefix));
      setCollectIdempotencyKey(makeIdempotencyKey(matchInv.admission_number || 'stu'));
    }
    setDidAutoOpenAdm(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAutoOpenInvoice, initialSearch, didAutoOpenAdm, invoicesQuery.isPending, visibleInvoices]);

  const visibleLedger = (ledgerQuery.data ?? []).filter((tx) => {
    if (ledgerTypeFilter !== 'ALL' && tx.transaction_type !== ledgerTypeFilter) return false;
    if (!search.trim()) return true;
    return [
      tx.invoice_number,
      tx.student_name,
      tx.admission_number,
      tx.receipt_number ?? '',
      tx.narration,
    ]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  });

  const visibleScholarships = (scholarshipsQuery.data ?? []).filter((s) => {
    if (!search.trim()) return true;
    return [s.student_name, s.admission_number, s.scheme_name, s.category, s.funding_agency]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  });

  const totalAssessed = allInvoices.reduce(
    (a, r) => a + Number(r.net_assessed_fee_inr || 0) + Number(r.late_fine_inr || 0),
    0,
  );
  const totalCollected = allInvoices.reduce((a, r) => a + Number(r.paid_amount_inr || 0), 0);
  const totalDue = allInvoices.reduce((a, r) => a + Number(r.due_amount_inr || 0), 0);
  const overdueCount = allInvoices.filter((r) => r.status === 'Overdue').length;
  const clearedCount = allInvoices.filter((r) => r.status === 'Cleared').length;

  const allReceipts = useMemo(() => {
    return allInvoices
      .flatMap((inv) =>
        (inv.receipts ?? []).map((rec) => ({
          ...rec,
          invoice_number: inv.invoice_number,
          class_section_label: inv.class_section_label,
          roll_number: inv.roll_number || '',
          invoice_id: inv.id,
        }))
      )
      .sort((a, b) => String(b.paid_at || '').localeCompare(String(a.paid_at || '')));
  }, [allInvoices]);

  const visibleReceipts = allReceipts.filter((rec) => {
    if (refundStatusFilter !== 'ALL' && rec.status !== refundStatusFilter) return false;
    if (!search.trim()) return true;
    return [
      rec.receipt_number,
      rec.invoice_number,
      rec.student_name,
      rec.admission_number,
      rec.roll_number,
      rec.payment_mode,
      rec.reversal_reason,
    ]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  });

  const visibleHistoryReceipts = allReceipts.filter((rec) => {
    if (historyStatusFilter !== 'ALL' && rec.status !== historyStatusFilter) return false;
    if (!search.trim()) return true;
    return [
      rec.receipt_number,
      rec.invoice_number,
      rec.student_name,
      rec.admission_number,
      rec.roll_number,
      rec.payment_mode,
      rec.period_label,
      rec.cashier_name,
    ]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  });

  // Build quick-pick student roster from scoped invoices (overdue first, then pending balance)
  const quickPickStudents = useMemo<StudentLookupRow[]>(() => {
    const map = new Map<
      string,
      {
        id: string;
        admission_number: string;
        full_name: string;
        roll_number: string;
        class_section_label: string;
        invoice_count: number;
        pending_count: number;
        overdue_count: number;
        cleared_count: number;
        gross: number;
        concession: number;
        assessed: number;
        fines: number;
        paid: number;
        due: number;
        overdueDue: number;
      }
    >();
    for (const inv of allInvoices) {
      const key = inv.student ? String(inv.student) : `local:${inv.admission_number}`;
      const existing = map.get(key) ?? {
        id: key,
        admission_number: inv.admission_number,
        full_name: inv.student_name,
        roll_number: inv.roll_number || '',
        class_section_label: inv.class_section_label || '',
        invoice_count: 0,
        pending_count: 0,
        overdue_count: 0,
        cleared_count: 0,
        gross: 0,
        concession: 0,
        assessed: 0,
        fines: 0,
        paid: 0,
        due: 0,
        overdueDue: 0,
      };
      existing.invoice_count += 1;
      if (inv.status === 'Pending') existing.pending_count += 1;
      if (inv.status === 'Overdue') {
        existing.overdue_count += 1;
        existing.overdueDue += Number(inv.due_amount_inr || 0);
      }
      if (inv.status === 'Cleared') existing.cleared_count += 1;
      existing.gross += Number(inv.gross_fee_inr || 0);
      existing.concession += Number(inv.scholarship_relief_inr || 0);
      existing.assessed += Number(inv.net_assessed_fee_inr || 0) + Number(inv.late_fine_inr || 0);
      existing.fines += Number(inv.late_fine_inr || 0);
      existing.paid += Number(inv.paid_amount_inr || 0);
      existing.due += Number(inv.due_amount_inr || 0);
      if (!existing.roll_number && inv.roll_number) existing.roll_number = inv.roll_number;
      map.set(key, existing);
    }
    return Array.from(map.values())
      .map((s) => ({
        id: s.id,
        admission_number: s.admission_number,
        full_name: s.full_name,
        roll_number: s.roll_number,
        class_section_label: s.class_section_label,
        summary: {
          invoice_count: s.invoice_count,
          pending_count: s.pending_count,
          overdue_count: s.overdue_count,
          cleared_count: s.cleared_count,
          total_gross_inr: s.gross.toFixed(2),
          total_concession_inr: s.concession.toFixed(2),
          total_assessed_inr: s.assessed.toFixed(2),
          total_fines_inr: s.fines.toFixed(2),
          total_paid_inr: s.paid.toFixed(2),
          total_due_inr: s.due.toFixed(2),
          overdue_due_inr: s.overdueDue.toFixed(2),
          active_grants_count: 0,
          active_waiver_inr: '0.00',
        },
      }))
      .sort((a, b) => {
        if (b.summary.overdue_count !== a.summary.overdue_count) {
          return b.summary.overdue_count - a.summary.overdue_count;
        }
        return Number(b.summary.total_due_inr) - Number(a.summary.total_due_inr);
      });
  }, [allInvoices]);

  const mergedLookupResults = useMemo<StudentLookupRow[]>(() => {
    const q = debouncedLookup.toLowerCase();
    if (!q) return quickPickStudents.slice(0, 12);
    const byKey = new Map<string, StudentLookupRow>();
    for (const row of studentLookupQuery.data ?? []) {
      byKey.set(row.id, row);
    }
    for (const row of quickPickStudents) {
      const hay = [row.full_name, row.admission_number, row.roll_number, row.class_section_label]
        .join(' ')
        .toLowerCase();
      if (hay.includes(q) && !byKey.has(row.id)) {
        const matchedByAdm = Array.from(byKey.values()).some(
          (r) => r.admission_number === row.admission_number,
        );
        if (!matchedByAdm) byKey.set(row.id, row);
      }
    }
    return Array.from(byKey.values()).slice(0, 20);
  }, [debouncedLookup, studentLookupQuery.data, quickPickStudents]);

  const filteredQuickPick = useMemo(() => {
    const q = studentLookupText.trim().toLowerCase();
    if (!q) return quickPickStudents;
    return quickPickStudents.filter((s) =>
      [s.full_name, s.admission_number, s.roll_number, s.class_section_label]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [studentLookupText, quickPickStudents]);

  const filteredCollectionStudents = useMemo(
    () =>
      filteredQuickPick.filter((stu) =>
        collectionClassFilter === 'ALL'
          ? true
          : (stu.class_section_label || '').trim() === collectionClassFilter,
      ),
    [filteredQuickPick, collectionClassFilter],
  );

  const selectedStudentInvoices = useMemo<InvoiceRow[]>(() => {
    if (!selectedStudent) return [];
    const fetched = selectedStudentInvoicesQuery.data;
    if (fetched) return fetched;
    return allInvoices.filter(
      (inv) =>
        (selectedStudent.id && !selectedStudent.id.startsWith('local:') && String(inv.student) === selectedStudent.id) ||
        inv.admission_number === selectedStudent.admission_number,
    );
  }, [selectedStudent, selectedStudentInvoicesQuery.data, allInvoices]);

  const selectedStudentSummary = useMemo<StudentLookupSummary>(() => {
    const list = selectedStudentInvoices;
    if (list.length === 0 && selectedStudent) return selectedStudent.summary;
    let pending = 0;
    let overdue = 0;
    let cleared = 0;
    let gross = 0;
    let concession = 0;
    let assessed = 0;
    let fines = 0;
    let paid = 0;
    let due = 0;
    let overdueDue = 0;
    for (const inv of list) {
      if (inv.status === 'Pending') pending += 1;
      if (inv.status === 'Overdue') {
        overdue += 1;
        overdueDue += Number(inv.due_amount_inr || 0);
      }
      if (inv.status === 'Cleared') cleared += 1;
      gross += Number(inv.gross_fee_inr || 0);
      concession += Number(inv.scholarship_relief_inr || 0);
      assessed += Number(inv.net_assessed_fee_inr || 0) + Number(inv.late_fine_inr || 0);
      fines += Number(inv.late_fine_inr || 0);
      paid += Number(inv.paid_amount_inr || 0);
      due += Number(inv.due_amount_inr || 0);
    }
    return {
      invoice_count: list.length,
      pending_count: pending,
      overdue_count: overdue,
      cleared_count: cleared,
      total_gross_inr: gross.toFixed(2),
      total_concession_inr: concession.toFixed(2),
      total_assessed_inr: assessed.toFixed(2),
      total_fines_inr: fines.toFixed(2),
      total_paid_inr: paid.toFixed(2),
      total_due_inr: due.toFixed(2),
      overdue_due_inr: overdueDue.toFixed(2),
      active_grants_count: selectedStudent?.summary.active_grants_count ?? 0,
      active_waiver_inr: selectedStudent?.summary.active_waiver_inr ?? '0.00',
    };
  }, [selectedStudentInvoices, selectedStudent]);

  const unpaidStudentInvoices = useMemo(
    () => selectedStudentInvoices.filter((inv) => Number(inv.due_amount_inr || 0) > 0),
    [selectedStudentInvoices],
  );

  const selectedStudentReceipts = useMemo(() => {
    if (!selectedStudent) return [];
    const adm = (selectedStudent.admission_number || '').trim().toLowerCase();
    return allReceipts.filter((rec) => {
      if (adm && (rec.admission_number || '').trim().toLowerCase() === adm) return true;
      return false;
    });
  }, [allReceipts, selectedStudent]);

  const classStructureCards = useMemo(() => {
    const structures = structuresQuery.data ?? [];
    const classes = classesQuery.data ?? [];
    const NON_CLASS_STAGE_LABELS = new Set([
      'foundational',
      'foundation',
      'preparatory',
      'primary',
      'middle',
      'secondary',
      'senior secondary',
      'senior-secondary',
    ]);
    const entries: Array<{
      key: string;
      classId: string | null;
      classLabel: string;
      structure: FeeStructureRow | null;
    }> = [];
    const matchedIds = new Set<string>();

    for (const cls of classes) {
      const clsLabel = (cls.name || cls.code || '').trim();
      if (!clsLabel) continue;
      const matching = structures.filter(
        (s) =>
          (s.grade_class && s.grade_class === cls.id) ||
          (s.grade_class_name || s.grade_class_label || '').trim().toLowerCase() === clsLabel.toLowerCase(),
      );
      if (matching.length === 0) {
        entries.push({ key: `cls:${cls.id}`, classId: cls.id, classLabel: clsLabel, structure: null });
      } else {
        for (const s of matching) {
          matchedIds.add(s.id);
          entries.push({ key: `str:${s.id}`, classId: cls.id, classLabel: clsLabel, structure: s });
        }
      }
    }

    for (const s of structures) {
      if (matchedIds.has(s.id)) continue;
      const label = (s.grade_class_name || s.grade_class_label || '').trim();
      if (!s.grade_class && NON_CLASS_STAGE_LABELS.has(label.toLowerCase())) continue;
      entries.push({
        key: `str:${s.id}`,
        classId: s.grade_class,
        classLabel: label || t('Class', 'कक्षा'),
        structure: s,
      });
    }

    return entries.sort((a, b) => a.classLabel.localeCompare(b.classLabel, undefined, { numeric: true }));
  }, [structuresQuery.data, classesQuery.data, lang]);

  const activeStructureEntry = useMemo(
    () =>
      selectedStructureKey
        ? classStructureCards.find((entry) => entry.key === selectedStructureKey) ?? null
        : null,
    [classStructureCards, selectedStructureKey],
  );

  const visibleStudentInvoices = useMemo(
    () => (showClearedForStudent ? selectedStudentInvoices : unpaidStudentInvoices),
    [showClearedForStudent, selectedStudentInvoices, unpaidStudentInvoices],
  );

  const selectedUnpaidInvoices = useMemo(
    () => unpaidStudentInvoices.filter((inv) => selectedInvoiceIds.includes(inv.id)),
    [unpaidStudentInvoices, selectedInvoiceIds],
  );

  const selectedTotalDue = useMemo(
    () => selectedUnpaidInvoices.reduce((sum, inv) => sum + Number(inv.due_amount_inr || 0), 0),
    [selectedUnpaidInvoices],
  );

  const activePaymentModeOptions = useMemo(() => {
    const standard = [
      { label: t('UPI / QR Code', 'यूपीआई / क्यूआर कोड'), value: 'UPI / QR Code', requiresRef: false },
      { label: t('Cash', 'नकद'), value: 'Cash', requiresRef: false },
      { label: t('Cheque', 'चेक'), value: 'Cheque', requiresRef: true },
      { label: 'RTGS', value: 'RTGS', requiresRef: true },
      { label: 'NEFT', value: 'NEFT', requiresRef: true },
      { label: t('Demand Draft (DD)', 'डिमांड ड्राफ्ट (DD)'), value: 'Demand Draft (DD)', requiresRef: true },
      { label: t('Card / POS', 'कार्ड / POS'), value: 'Card / POS', requiresRef: true },
    ];
    const fromApi = (paymentModesQuery.data ?? [])
      .filter((m) => m.active)
      .map((m) => ({ label: m.name, value: m.name, requiresRef: Boolean(m.requires_reference) }));
    if (fromApi.length === 0) return standard;
    const seen = new Set(fromApi.map((o) => o.value));
    return [...fromApi, ...standard.filter((s) => !seen.has(s.value))];
  }, [paymentModesQuery.data, lang]);

  const selectedModeRequiresRef = useMemo(
    () => activePaymentModeOptions.find((m) => m.value === collectPaymentMode)?.requiresRef ?? false,
    [activePaymentModeOptions, collectPaymentMode],
  );

  const handleSelectStudent = (stu: StudentLookupRow) => {
    setSelectedStudent(stu);
    setLookupDropdownOpen(false);
    setConfirmError(null);
    setSavedNotice(null);
    setLastIssuedReceipts([]);
    setShowClearedForStudent(false);
    setSelectedInvoiceIds([]);
    setCollectAmountInput('');
    setCollectInstrumentRef('');
    setCollectBankName('');
    setCollectPeriodInput('');
    setCollectReceiptInput(makeSuggestedReceiptNo(receiptPrefix));
    setCollectIdempotencyKey(makeIdempotencyKey(stu.admission_number || 'stu'));
    setCollectionFormOpen(true);
  };

  const handleClearStudent = () => {
    setSelectedStudent(null);
    setCollectionFormOpen(false);
    setLookupDropdownOpen(false);
    setSelectedInvoiceIds([]);
    setCollectAmountInput('');
    setCollectInstrumentRef('');
    setCollectBankName('');
    setCollectPeriodInput('');
    setLastIssuedReceipts([]);
    setConfirmError(null);
  };

  const focusCollectFeeForm = () => {
    // Open the dedicated Fee Collection page with NO default student pre-selected
    // so the clerk explicitly searches/picks the student inside the page.
    setSelectedStudent(null);
    setSelectedInvoiceIds([]);
    setCollectAmountInput('');
    setCollectInstrumentRef('');
    setCollectBankName('');
    setCollectPeriodInput('');
    setLastIssuedReceipts([]);
    setConfirmError(null);
    setSavedNotice(null);
    setStudentLookupText('');
    setLookupDropdownOpen(false);
    setCollectReceiptInput(makeSuggestedReceiptNo(receiptPrefix));
    setCollectIdempotencyKey(makeIdempotencyKey('stu'));
    setCollectionFormOpen(true);
  };

  const toggleInvoiceSelection = (inv: InvoiceRow) => {
    if (Number(inv.due_amount_inr || 0) <= 0) return;
    setConfirmError(null);
    setSelectedInvoiceIds((prev) => {
      const next = prev.includes(inv.id) ? prev.filter((id) => id !== inv.id) : [...prev, inv.id];
      if (next.length === 1) {
        const only = unpaidStudentInvoices.find((i) => i.id === next[0]);
        if (only) {
          setCollectAmountInput(Number(only.due_amount_inr).toFixed(2));
          setCollectPeriodInput(only.period_label || '');
        }
      } else if (next.length > 1) {
        const sum = unpaidStudentInvoices
          .filter((i) => next.includes(i.id))
          .reduce((acc, i) => acc + Number(i.due_amount_inr || 0), 0);
        setCollectAmountInput(sum.toFixed(2));
        setCollectPeriodInput(t('Multi-invoice Settlement', 'बहु-बिल भुगतान'));
      } else {
        setCollectAmountInput('');
        setCollectPeriodInput('');
      }
      return next;
    });
  };

  const handleSelectAllUnpaid = () => {
    if (selectedUnpaidInvoices.length === unpaidStudentInvoices.length) {
      setSelectedInvoiceIds([]);
      setCollectAmountInput('');
      setCollectPeriodInput('');
      return;
    }
    const ids = unpaidStudentInvoices.map((i) => i.id);
    const total = unpaidStudentInvoices.reduce((acc, i) => acc + Number(i.due_amount_inr || 0), 0);
    setSelectedInvoiceIds(ids);
    setCollectAmountInput(total.toFixed(2));
    setCollectPeriodInput(
      ids.length === 1
        ? unpaidStudentInvoices[0]?.period_label || ''
        : t('Multi-invoice Settlement', 'बहु-बिल भुगतान'),
    );
  };

  const printIssuedReceipts = (items: IssuedReceiptSummary[]) => {
    if (items.length === 0) return;
    const rowsHtml = items
      .map(
        (item) => `
          <tr>
            <td style="padding:6px 8px;border:1px solid #cbd5e1;font-family:monospace;font-weight:bold">${escapeHtml(item.receipt.receipt_number)}</td>
            <td style="padding:6px 8px;border:1px solid #cbd5e1;font-family:monospace">${escapeHtml(item.invoice_number)}</td>
            <td style="padding:6px 8px;border:1px solid #cbd5e1">${escapeHtml(item.receipt.payment_mode)}</td>
            <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:bold">₹${escapeHtml(item.receipt.amount_inr)}</td>
            <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace">₹${escapeHtml(item.remaining_due_inr)}</td>
          </tr>`,
      )
      .join('');
    const totalPaid = items.reduce((s, i) => s + Number(i.receipt.amount_inr || 0), 0);
    const first = items[0];
    printHtmlViaIframe(
      `<div style="font-family:sans-serif;padding:24px;max-width:720px;margin:0 auto">
        <div style="border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:flex-start">
          <div>
            <h2 style="margin:0;font-size:18px">Fee Payment Receipt</h2>
            <p style="margin:4px 0 0;font-size:12px;color:#475569">${escapeHtml(first.receipt.student_name)} · ${escapeHtml(first.receipt.admission_number)}${first.class_section_label ? ` (${escapeHtml(first.class_section_label)})` : ''}</p>
          </div>
          <div style="text-align:right;font-size:12px;color:#475569">
            <div>Date: ${escapeHtml((first.receipt.paid_at || new Date().toISOString()).slice(0, 10))}</div>
            <div>Cashier: ${escapeHtml(first.receipt.cashier_name || 'Accounts Desk')}</div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <thead>
            <tr style="background:#f1f5f9">
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:left">Receipt No.</th>
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:left">Invoice</th>
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:left">Mode</th>
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right">Paid (₹)</th>
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right">Remaining Due (₹)</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div style="margin-top:14px;text-align:right;font-size:14px;font-weight:bold">Total Collected: ₹${totalPaid.toFixed(2)}</div>
      </div>`,
      `Fee Receipt ${first.receipt.receipt_number}`,
    );
  };

  const submitStudentCollection = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setConfirmError(null);
    setSavedNotice(null);
    const failToast = (msg: string) => {
      setConfirmError(msg);
      showToast({ type: 'error', title: msg });
    };
    if (isTeacherTaskOnly && !canTaskCollectionCreate) {
      failToast(
        t('You have view-only access to fee collection.', 'आपको शुल्क संग्रह की केवल देखने की अनुमति है।'),
      );
      return;
    }
    if (!selectedStudent) {
      failToast(t('Select a student first.', 'पहले एक विद्यार्थी चुनें।'));
      return;
    }
    if (selectedUnpaidInvoices.length === 0) {
      failToast(t('Select at least one unpaid invoice.', 'कम से कम एक बकाया बिल चुनें।'));
      return;
    }
    const baseReceiptNo = collectReceiptInput.trim();
    if (!baseReceiptNo) {
      failToast(t('Receipt number is required.', 'रसीद संख्या आवश्यक है।'));
      return;
    }
    if (selectedModeRequiresRef && !collectInstrumentRef.trim()) {
      failToast(
        t(
          `Reference / UTR / Cheque number is required for ${collectPaymentMode}.`,
          `${collectPaymentMode} के लिए संदर्भ / UTR / चेक संख्या आवश्यक है।`,
        ),
      );
      return;
    }
    const isMulti = selectedUnpaidInvoices.length > 1;
    const singleAmt = Number(collectAmountInput);
    if (!isMulti) {
      const due = Number(selectedUnpaidInvoices[0].due_amount_inr);
      if (!Number.isFinite(singleAmt) || singleAmt <= 0 || singleAmt > due) {
        failToast(
          t(
            `Payment amount must be between ₹0.01 and ₹${due.toFixed(2)}.`,
            `भुगतान राशि ₹0.01 और ₹${due.toFixed(2)} के बीच होनी चाहिए।`,
          ),
        );
        return;
      }
    }
    const idempBase = collectIdempotencyKey.trim() || makeIdempotencyKey(selectedStudent.admission_number);
    const totalToCollect = isMulti ? selectedTotalDue : singleAmt;
    const refParts = [
      collectPeriodInput.trim() || (isMulti ? 'Multi-invoice Settlement' : selectedUnpaidInvoices[0].period_label || 'Installment Payment'),
      collectInstrumentRef.trim() ? `Ref: ${collectInstrumentRef.trim()}` : '',
      collectBankName.trim() ? `Bank: ${collectBankName.trim()}` : '',
    ].filter(Boolean);
    const narrationLabel = refParts.join(' · ');

    setPendingAction({
      title: isMulti
        ? t(`Record Payment for ${selectedUnpaidInvoices.length} Invoices?`, `${selectedUnpaidInvoices.length} बिलों का भुगतान दर्ज करें?`)
        : t('Record Payment?', 'भुगतान दर्ज करें?'),
      description: [
        selectedStudent.full_name,
        selectedStudent.admission_number,
        isMulti ? `${baseReceiptNo}-01..${String(selectedUnpaidInvoices.length).padStart(2, '0')}` : baseReceiptNo,
        translatePaymentMode(collectPaymentMode),
        `₹${totalToCollect.toFixed(2)}`,
      ].join(' · '),
      confirmText: t('Confirm & Issue Receipt', 'पुष्टि करें और रसीद जारी करें'),
      variant: 'primary',
      run: async () => {
        setCollectSubmitting(true);
        const issued: IssuedReceiptSummary[] = [];
        try {
          const payments = selectedUnpaidInvoices.map((invoice, index) => ({
            invoice_id: invoice.id,
            receipt_number: isMulti ? `${baseReceiptNo}-${String(index + 1).padStart(2, '0')}` : baseReceiptNo,
            amount_inr: isMulti ? Number(invoice.due_amount_inr).toFixed(2) : singleAmt.toFixed(2),
            payment_mode: collectPaymentMode,
            period_label: narrationLabel,
            idempotency_key: isMulti ? `${idempBase}:${invoice.id}` : idempBase,
          }));
          type CollectionResult = { receipt: Receipt; invoice: InvoiceRow; idempotent_replay: boolean };
          const resp = await apiClient.post<{ data: CollectionResult | CollectionResult[] }>(
            `${BASE}collect/`,
            isMulti ? { payments } : payments[0],
          );
          const results = Array.isArray(resp.data.data) ? resp.data.data : [resp.data.data];
          for (const result of results) {
            issued.push({
              receipt: result.receipt,
              invoice_number: result.invoice.invoice_number,
              class_section_label: result.invoice.class_section_label,
              remaining_due_inr: result.invoice.due_amount_inr,
              invoice_status: result.invoice.status,
              idempotent_replay: result.idempotent_replay,
            });
          }
          setLastIssuedReceipts(issued);
          setSelectedInvoiceIds([]);
          setCollectAmountInput('');
          setCollectInstrumentRef('');
          setCollectBankName('');
          setCollectReceiptInput(makeSuggestedReceiptNo(receiptPrefix));
          setCollectIdempotencyKey(makeIdempotencyKey(selectedStudent.admission_number || 'stu'));
          await invalidateAllFinance();
          showToast({
            type: 'success',
            title:
              issued.length === 1
                ? t(
                    `Receipt ${issued[0].receipt.receipt_number} issued.`,
                    `रसीद ${issued[0].receipt.receipt_number} जारी हुई।`,
                  )
                : t(
                    `Recorded ${issued.length} payments successfully.`,
                    `${issued.length} भुगतान सफलतापूर्वक दर्ज किए गए।`,
                  ),
          });
        } finally {
          setCollectSubmitting(false);
        }
      },
    });
  };

  const paymentModeSummary = useMemo(() => {
    const map = new Map<string, { count: number; total: number; reversed: number }>();
    for (const rec of allReceipts) {
      const mode = rec.payment_mode || 'Other';
      const cur = map.get(mode) ?? { count: 0, total: 0, reversed: 0 };
      if (rec.status === 'REVERSED') {
        cur.reversed += Number(rec.amount_inr || 0);
      } else {
        cur.count += 1;
        cur.total += Number(rec.amount_inr || 0);
      }
      map.set(mode, cur);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].total - a[1].total);
  }, [allReceipts]);

  const defaulterInvoices = useMemo(
    () =>
      allInvoices
        .filter((inv) => Number(inv.due_amount_inr || 0) > 0)
        .sort((a, b) => Number(b.due_amount_inr || 0) - Number(a.due_amount_inr || 0)),
    [allInvoices],
  );

  const classReportSummary = useMemo(() => {
    const map = new Map<string, { invoices: number; assessed: number; collected: number; due: number; fines: number }>();
    for (const inv of allInvoices) {
      const label = inv.class_section_label || 'General';
      const cur = map.get(label) ?? { invoices: 0, assessed: 0, collected: 0, due: 0, fines: 0 };
      cur.invoices += 1;
      cur.assessed += Number(inv.net_assessed_fee_inr || 0);
      cur.fines += Number(inv.late_fine_inr || 0);
      cur.collected += Number(inv.paid_amount_inr || 0);
      cur.due += Number(inv.due_amount_inr || 0);
      map.set(label, cur);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [allInvoices]);

  const activeStructures = (structuresQuery.data ?? []).filter((s) => s.is_active);
  const totalRefunded = allReceipts
    .filter((r) => r.status === 'REVERSED')
    .reduce((sum, r) => sum + Number(r.amount_inr || 0), 0);

  const handlePrintFeeSummary = () => {
    const rowsHtml = classReportSummary
      .map(
        ([cls, info]) =>
          `<tr><td style="padding:6px;border:1px solid #cbd5e1;font-weight:bold">${escapeHtml(cls)}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:center">${info.invoices}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:right">₹${info.assessed.toLocaleString('en-IN')}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:right">₹${info.fines.toLocaleString('en-IN')}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:right">₹${info.collected.toLocaleString('en-IN')}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:right">₹${info.due.toLocaleString('en-IN')}</td></tr>`
      )
      .join('');
    printHtmlViaIframe(
      `<div style="font-family:sans-serif;padding:24px"><h2>Fee Collection Summary</h2><p style="font-size:12px;color:#475569">Total Assessed: ₹${totalAssessed.toLocaleString('en-IN')} · Collected: ₹${totalCollected.toLocaleString('en-IN')} · Due: ₹${totalDue.toLocaleString('en-IN')} · Refunded/Reversed: ₹${totalRefunded.toLocaleString('en-IN')}</p><table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:12px"><thead><tr><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Class</th><th style="padding:6px;border:1px solid #cbd5e1">Invoices</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:right">Assessed</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:right">Late Fines</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:right">Collected</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:right">Due</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`,
      'Fee Collection Summary'
    );
  };

  if (isTeacherTaskOnly && teacherTasksState.isLoading) {
    return (
      <VFPageContainer className="overflow-hidden">
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-8 text-center">
          <p className="text-sm font-medium text-muted-foreground">
            {t('Checking assigned branch task access...', 'शाखा कार्य अनुमतियाँ जाँची जा रही हैं...')}
          </p>
        </div>
      </VFPageContainer>
    );
  }

  if (isTeacherTaskOnly && !hasAnyTeacherFinanceTask) {
    return (
      <VFPageContainer className="overflow-hidden">
        <div className="flex-1 min-h-0 flex items-center justify-center p-6">
          <VFEmptyState
            icon={<ShieldAlert className="h-5 w-5" />}
            title={t('Access Restricted', 'पहुँच प्रतिबंधित')}
            description={t(
              'You do not have assigned branch task access to Fee Collection or Fee History for the active branch.',
              'इस सक्रिय शाखा के लिए आपको शुल्क संग्रह या शुल्क इतिहास का कार्य आवंटित नहीं किया गया है।',
            )}
          />
        </div>
      </VFPageContainer>
    );
  }

  if (!isTeacherTaskOnly && activeView === 'overview') {
    return (
      <VFPageContainer className="overflow-hidden">
        <FeesOverviewView
          invoices={allInvoices}
          classes={classesQuery.data ?? []}
          structuresCount={(structuresQuery.data ?? []).length}
          discountsCount={(scholarshipsQuery.data ?? []).length}
          isLoading={invoicesQuery.isLoading}
          onNavigateView={navigateFeeView}
          onCollectForStudent={(admNo) => {
            const matchInv =
              allInvoices.find(
                (i) => i.admission_number === admNo && Number(i.due_amount_inr || 0) > 0,
              ) ?? allInvoices.find((i) => i.admission_number === admNo);
            if (matchInv) {
              handleSelectStudent({
                id: matchInv.student ? String(matchInv.student) : `local:${matchInv.admission_number}`,
                admission_number: matchInv.admission_number,
                full_name: matchInv.student_name,
                roll_number: matchInv.roll_number || '',
                class_section_label: matchInv.class_section_label || '',
                summary: {
                  invoice_count: 0,
                  pending_count: 0,
                  overdue_count: 0,
                  cleared_count: 0,
                  total_gross_inr: '0.00',
                  total_concession_inr: '0.00',
                  total_assessed_inr: '0.00',
                  total_fines_inr: '0.00',
                  total_paid_inr: '0.00',
                  total_due_inr: '0.00',
                  overdue_due_inr: '0.00',
                  active_grants_count: 0,
                  active_waiver_inr: '0.00',
                },
              });
            }
            navigateFeeView('collection');
          }}
        />
      </VFPageContainer>
    );
  }

  return (
    <VFPageContainer className="overflow-hidden">
      <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
        {/* KPI Summary Strip (hidden on Fee Collection & Fee Structure so pages stay clean) */}
        {activeView !== 'collection' && activeView !== 'structure' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
          <VFStatCard
            title={t('Total Assessed', 'कुल देय शुल्क')}
            value={`₹${totalAssessed.toLocaleString('en-IN')}`}
            icon={<IndianRupee className="h-[18px] w-[18px]" />}
            accentColor="blue"
            isLoading={invoicesQuery.isLoading}
          />
          <VFStatCard
            title={t('Collected', 'एकत्रित शुल्क')}
            value={`₹${totalCollected.toLocaleString('en-IN')}`}
            icon={<CheckCircle2 className="h-[18px] w-[18px]" />}
            accentColor="emerald"
            isLoading={invoicesQuery.isLoading}
          />
          <VFStatCard
            title={
              activeView === 'refunds'
                ? t('Refunded / Reversed', 'रिफ़ंड / रिवर्स')
                : activeView === 'history'
                  ? t('Issued Receipts', 'जारी रसीदें')
                  : overdueCount > 0
                    ? t(`Outstanding (${overdueCount} overdue)`, `बकाया (${overdueCount} अतिदेय)`)
                    : t('Outstanding Due', 'बकाया राशि')
            }
            value={
              activeView === 'refunds'
                ? `₹${totalRefunded.toLocaleString('en-IN')}`
                : activeView === 'history'
                  ? String(allReceipts.filter((r) => r.status === 'ISSUED').length)
                  : `₹${totalDue.toLocaleString('en-IN')}`
            }
            icon={
              activeView === 'refunds' ? (
                <RotateCcw className="h-[18px] w-[18px]" />
              ) : activeView === 'history' ? (
                <History className="h-[18px] w-[18px]" />
              ) : (
                <Clock className="h-[18px] w-[18px]" />
              )
            }
            accentColor={activeView === 'refunds' ? 'rose' : activeView === 'history' ? 'emerald' : 'amber'}
            isLoading={invoicesQuery.isLoading}
          />
          <VFStatCard
            title={
              activeView === 'allocation'
                ? t('Discounts / Grants', 'छूट / छात्रवृत्तियाँ')
                : activeView === 'history'
                  ? t('Total Receipts', 'कुल रसीदें')
                  : t('Cleared Invoices', 'चुकता बिल')
            }
            value={
              activeView === 'allocation'
                ? String((scholarshipsQuery.data ?? []).length)
                : activeView === 'history'
                  ? String(allReceipts.length)
                  : `${clearedCount} / ${allInvoices.length}`
            }
            icon={
              activeView === 'allocation' ? (
                <Award className="h-[18px] w-[18px]" />
              ) : (
                <ReceiptIcon className="h-[18px] w-[18px]" />
              )
            }
            accentColor="purple"
            isLoading={invoicesQuery.isLoading}
          />
        </div>
        )}

        {/* Filter & Action Toolbar (hidden inside separate Fee Collection form page & Fee Structure page) */}
        {activeView !== 'structure' && !(activeView === 'collection' && collectionFormOpen) && (
        <VFPageToolbar>
          {activeView === 'collection' ? (
            <div className="relative w-full sm:w-[420px]">
              <div className="relative flex items-center">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={studentLookupText}
                  onFocus={() => setLookupDropdownOpen(true)}
                  onChange={(e) => {
                    setStudentLookupText(e.target.value);
                    setLookupDropdownOpen(true);
                  }}
                  placeholder={t(
                    'Lookup student by name, admission no., or roll no...',
                    'नाम, प्रवेश संख्या या रोल नंबर से विद्यार्थी खोजें...',
                  )}
                  className="h-8 w-full rounded-[4px] border border-border bg-white pl-8 pr-8 text-xs font-medium text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary"
                />
                {studentLookupText && (
                  <button
                    type="button"
                    aria-label={t('Clear search', 'खोज साफ़ करें')}
                    onClick={() => {
                      setStudentLookupText('');
                      setLookupDropdownOpen(false);
                    }}
                    className="absolute right-2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {lookupDropdownOpen && (
                <div className="absolute z-40 left-0 right-0 mt-1 rounded-[4px] border border-border bg-white shadow-sm overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-slate-50 border-b border-border flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                    <span>
                      {debouncedLookup
                        ? t('Matching Students', 'मिलान किए गए विद्यार्थी')
                        : t('Quick Pick (Overdue / Pending First)', 'त्वरित चयन (अतिदेय / बकाया पहले)')}
                    </span>
                    <button
                      type="button"
                      className="text-primary hover:underline"
                      onClick={() => setLookupDropdownOpen(false)}
                    >
                      {t('Close', 'बंद करें')}
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-border">
                    {studentLookupQuery.isFetching && debouncedLookup ? (
                      <div className="p-3 text-xs text-muted-foreground">
                        {t('Searching students...', 'विद्यार्थी खोजे जा रहे हैं...')}
                      </div>
                    ) : mergedLookupResults.length === 0 ? (
                      <div className="p-3 text-xs text-muted-foreground">
                        {t(
                          'No students matched that name, admission number, or roll number.',
                          'इस नाम, प्रवेश संख्या या रोल नंबर से कोई विद्यार्थी नहीं मिला।',
                        )}
                      </div>
                    ) : (
                      mergedLookupResults.map((stu) => (
                        <button
                          key={stu.id}
                          type="button"
                          onClick={() => handleSelectStudent(stu)}
                          className="w-full px-3 py-2 text-left hover:bg-orange-50/75 transition-colors flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-950 truncate">{stu.full_name}</p>
                            <p className="text-[11px] font-mono text-slate-600 truncate">
                              {t('Adm', 'प्रवेश')}: {stu.admission_number}
                              {stu.roll_number ? ` · ${t('Roll', 'रोल')}: ${stu.roll_number}` : ''}
                              {stu.class_section_label ? ` · ${stu.class_section_label}` : ''}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-xs font-mono font-bold text-slate-950">
                              ₹{Number(stu.summary.total_due_inr || 0).toLocaleString('en-IN')}
                            </p>
                            <VFBadge
                              variant={
                                stu.summary.overdue_count > 0
                                  ? 'danger'
                                  : Number(stu.summary.total_due_inr || 0) > 0
                                    ? 'warning'
                                    : 'success'
                              }
                              className="rounded-[2px]"
                            >
                              {stu.summary.overdue_count > 0
                                ? t(`${stu.summary.overdue_count} Overdue`, `${stu.summary.overdue_count} अतिदेय`)
                                : Number(stu.summary.total_due_inr || 0) > 0
                                  ? t('Pending', 'बकाया')
                                  : t('Cleared', 'चुकता')}
                            </VFBadge>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <VFSearchBar
              size="sm"
              value={search}
              onChange={setSearch}
              onSearch={setSearch}
              placeholder={
                activeView === 'reports'
                  ? t('Search invoice, student, receipt or narration', 'बिल, विद्यार्थी, रसीद या विवरण खोजें')
                  : activeView === 'allocation'
                    ? t('Search student, scheme or agency', 'विद्यार्थी, योजना या एजेंसी खोजें')
                    : activeView === 'refunds' || activeView === 'history'
                      ? t('Search receipt, invoice, name, adm or roll no...', 'रसीद, बिल, नाम, प्रवेश या रोल क्र. खोजें...')
                      : t('Search invoice, name, admission or roll no...', 'बिल, नाम, प्रवेश या रोल क्र. खोजें...')
              }
              showShortcut={false}
              className="w-full sm:w-80"
            />
          )}

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeView === 'invoices' && (
              <VFSelect
                size="sm"
                className="w-40"
                value={invoiceStatusFilter}
                onChange={(e) => setInvoiceStatusFilter(String(e.target.value))}
                options={[
                  { label: t('All Statuses', 'सभी स्थितियाँ'), value: 'ALL' },
                  { label: t('Pending', 'बकाया'), value: 'Pending' },
                  { label: t('Overdue', 'अतिदेय'), value: 'Overdue' },
                  { label: t('Cleared', 'चुकता'), value: 'Cleared' },
                ]}
              />
            )}

            {activeView === 'history' && (
              <VFSelect
                size="sm"
                className="w-40"
                value={historyStatusFilter}
                onChange={(e) =>
                  setHistoryStatusFilter(String(e.target.value) as 'ALL' | 'ISSUED' | 'REVERSED')
                }
                options={[
                  { label: t('All Receipts', 'सभी रसीदें'), value: 'ALL' },
                  { label: t('Issued', 'जारी'), value: 'ISSUED' },
                  { label: t('Reversed', 'वापस'), value: 'REVERSED' },
                ]}
              />
            )}

            {activeView === 'refunds' && (
              <VFSelect
                size="sm"
                className="w-40"
                value={refundStatusFilter}
                onChange={(e) =>
                  setRefundStatusFilter(String(e.target.value) as 'ALL' | 'ISSUED' | 'REVERSED')
                }
                options={[
                  { label: t('All Receipts', 'सभी रसीदें'), value: 'ALL' },
                  { label: t('Issued', 'जारी'), value: 'ISSUED' },
                  { label: t('Refunded', 'रिफ़ंड'), value: 'REVERSED' },
                ]}
              />
            )}

            {activeView === 'collection' && (
              <VFSelect
                size="sm"
                className="w-44"
                value={collectionClassFilter}
                onChange={(e) => setCollectionClassFilter(String(e.target.value))}
                options={[
                  { label: t('All Classes', 'सभी कक्षाएँ'), value: 'ALL' },
                  ...Array.from(
                    new Set(
                      quickPickStudents
                        .map((s) => (s.class_section_label || '').trim())
                        .filter(Boolean),
                    ),
                  )
                    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
                    .map((cls) => ({ label: cls, value: cls })),
                ]}
              />
            )}

            {activeView === 'reports' && (
              <VFSelect
                size="sm"
                className="w-52"
                value={activeReportTab}
                onChange={(e) =>
                  setActiveReportTab(
                    String(e.target.value) as
                      | 'class-summary'
                      | 'defaulters'
                      | 'payment-modes'
                      | 'concessions'
                      | 'ledger',
                  )
                }
                options={[
                  { label: t('Class-wise Summary', 'कक्षा-वार सारांश'), value: 'class-summary' },
                  { label: t('Defaulters / Pending Dues', 'बकायेदार / देय सूची'), value: 'defaulters' },
                  { label: t('Payment Mode Summary', 'भुगतान माध्यम सारांश'), value: 'payment-modes' },
                  { label: t('Concessions & Scholarships', 'छूट व छात्रवृत्तियाँ'), value: 'concessions' },
                  { label: t('Transaction Ledger', 'लेन-देन बहीखाता'), value: 'ledger' },
                ]}
              />
            )}

            {activeView === 'reports' && activeReportTab === 'ledger' && (
              <VFSelect
                size="sm"
                className="w-44"
                value={ledgerTypeFilter}
                onChange={(e) => setLedgerTypeFilter(String(e.target.value))}
                options={[
                  { label: t('All Transactions', 'सभी लेन-देन'), value: 'ALL' },
                  { label: t('Fee Collection', 'शुल्क संग्रह'), value: 'CREDIT_COLLECTION' },
                  { label: t('Receipt Reversal', 'रसीद वापसी'), value: 'DEBIT_REVERSAL' },
                  { label: t('Late Fine', 'विलंब शुल्क'), value: 'DEBIT_LATE_FINE' },
                ]}
              />
            )}

            <VFButton
              variant="outline"
              size="sm"
              className="h-8 rounded-[4px]"
              isLoading={
                invoicesQuery.isFetching ||
                structuresQuery.isFetching ||
                ledgerQuery.isFetching ||
                scholarshipsQuery.isFetching
              }
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={invalidateAllFinance}
            >
              {t('Refresh', 'रीफ़्रेश')}
            </VFButton>

            {activeView === 'reports' && (
              <>
                <VFButton
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-[4px]"
                  leftIcon={<Printer className="h-3.5 w-3.5" />}
                  onClick={handlePrintFeeSummary}
                >
                  {t('Print Summary', 'प्रिंट')}
                </VFButton>
                <VFButton
                  variant="primary"
                  size="sm"
                  className="h-8 rounded-[4px]"
                  isLoading={exportingCsv}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                  onClick={handleExportCsv}
                >
                  {t('Export CSV', 'सीएसवी निर्यात')}
                </VFButton>
              </>
            )}

            {(activeView === 'collection' || activeView === 'invoices') && (
              <>
                <VFButton
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-[4px]"
                  isLoading={exportingCsv}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                  onClick={handleExportCsv}
                >
                  {t('Export CSV', 'सीएसवी निर्यात')}
                </VFButton>
                {activeView === 'collection' && (
                  isTeacherTaskOnly && canTaskCollectionView && !canTaskCollectionCreate ? (
                    <VFBadge variant="secondary" className="rounded-[3px] text-[11px]">
                      {t('View Only', 'केवल देखें')}
                    </VFBadge>
                  ) : (
                    <VFButton
                      variant="primary"
                      size="sm"
                      className="h-8 rounded-[4px] font-bold"
                      leftIcon={<IndianRupee className="h-3.5 w-3.5" />}
                      onClick={focusCollectFeeForm}
                    >
                      {t('Collect Fee', 'शुल्क जमा करें')}
                    </VFButton>
                  )
                )}
                {activeView === 'invoices' && (
                <VFButton
                  variant="primary"
                  size="sm"
                  className="h-8 rounded-[4px] font-bold"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => {
                    writeMutation.reset();
                    setConfirmError(null);
                    setSavedNotice(null);
                    setIsCreateInvoiceOpen(true);
                  }}
                >
                  {t('New Invoice', 'नया बिल')}
                </VFButton>
                )}
              </>
            )}

            {activeView === 'allocation' && (
              <VFButton
                variant="primary"
                size="sm"
                className="h-8 rounded-[4px] font-bold"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  writeMutation.reset();
                  setConfirmError(null);
                  setSavedNotice(null);
                  setIsScholarshipDrawerOpen(true);
                }}
              >
                {t('Add Discount', 'छूट जोड़ें')}
              </VFButton>
            )}
          </div>
        </VFPageToolbar>
        )}

        {activeView !== 'collection' && !isCreateInvoiceOpen && !currentInvoice && !isStructureDrawerOpen && !fineTargetInvoice && !isScholarshipDrawerOpen && activeError && (
          <p
            role="alert"
            className="text-xs font-medium text-destructive bg-rose-50 border border-rose-200 rounded-[4px] px-3 py-2"
          >
            {activeError}
          </p>
        )}
        {!currentInvoice && savedNotice && !activeError && (
          <p
            role="status"
            className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-[4px] px-3 py-2"
          >
            {savedNotice}
          </p>
        )}

        {/* FEE COLLECTION — TABLE LIST BY DEFAULT, SEPARATE PAGE WHEN COLLECT FEE PRESSED */}
        {activeView === 'collection' && !collectionFormOpen && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {invoicesQuery.isError ? (
              <VFCard bodyClassName="p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p role="alert" className="text-sm text-destructive">
                    {t('Could not load student fee accounts.', 'विद्यार्थी शुल्क खाते लोड नहीं हो सके।')}
                  </p>
                  <VFButton size="sm" variant="outline" className="rounded-[4px]" onClick={() => invoicesQuery.refetch()}>
                    {t('Retry', 'पुनः प्रयास')}
                  </VFButton>
                </div>
              </VFCard>
            ) : invoicesQuery.isPending ? (
              <VFLoadingTable rows={8} cols={7} />
            ) : filteredCollectionStudents.length === 0 ? (
              <VFEmptyState
                icon={<UserCheck className="h-5 w-5" />}
                title={t('No students found', 'कोई विद्यार्थी नहीं मिला')}
                description={t(
                  'Try another search or class filter, or generate invoices from Fee Structure.',
                  'अन्य खोज या कक्षा फ़िल्टर आज़माएँ, या शुल्क संरचना से बिल बनाएँ।',
                )}
                primaryAction={{
                  label: t('Open Fee Structure', 'शुल्क संरचना खोलें'),
                  onClick: () => navigateFeeView('structure'),
                }}
              />
            ) : (
              <VFTable containerClassName="flex-1 min-h-0">
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell sticky>{t('Student', 'विद्यार्थी')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky>{t('Adm No.', 'प्रवेश क्र.')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky>{t('Roll No.', 'रोल क्र.')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky>{t('Class', 'कक्षा')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="right">{t('Paid (₹)', 'भुगतान (₹)')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="right">{t('Pending Due (₹)', 'बकाया (₹)')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="center">{t('Status', 'स्थिति')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="right">{t('Action', 'कार्य')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {filteredCollectionStudents.map((stu) => {
                    const hasDue = Number(stu.summary.total_due_inr || 0) > 0;
                    return (
                      <VFTableRow
                        key={stu.id}
                        className="cursor-pointer"
                        onClick={() => handleSelectStudent(stu)}
                      >
                        <VFTableCell className="font-bold text-slate-950">{stu.full_name}</VFTableCell>
                        <VFTableCell className="font-mono text-xs text-slate-700">{stu.admission_number}</VFTableCell>
                        <VFTableCell className="font-mono text-xs text-slate-700">{stu.roll_number || '—'}</VFTableCell>
                        <VFTableCell className="text-xs">{stu.class_section_label || '—'}</VFTableCell>
                        <VFTableCell align="right" className="font-mono text-xs text-emerald-700">
                          ₹{Number(stu.summary.total_paid_inr || 0).toLocaleString('en-IN')}
                        </VFTableCell>
                        <VFTableCell align="right" className="font-mono text-xs font-bold text-slate-950">
                          ₹{Number(stu.summary.total_due_inr || 0).toLocaleString('en-IN')}
                        </VFTableCell>
                        <VFTableCell align="center">
                          <VFBadge
                            variant={
                              stu.summary.overdue_count > 0
                                ? 'danger'
                                : hasDue
                                  ? 'warning'
                                  : 'success'
                            }
                            className="rounded-[2px]"
                          >
                            {stu.summary.overdue_count > 0
                              ? t(`${stu.summary.overdue_count} Overdue`, `${stu.summary.overdue_count} अतिदेय`)
                              : hasDue
                                ? t(`${stu.summary.pending_count} Pending`, `${stu.summary.pending_count} बकाया`)
                                : t('Cleared', 'चुकता')}
                          </VFBadge>
                        </VFTableCell>
                        <VFTableCell align="right" onClick={(e) => e.stopPropagation()}>
                          <VFButton
                            size="sm"
                            variant={hasDue ? 'primary' : 'outline'}
                            className="h-7 px-2.5 rounded-[4px] font-semibold"
                            onClick={() => handleSelectStudent(stu)}
                          >
                            {hasDue ? t('Collect Fee', 'शुल्क जमा करें') : t('View', 'देखें')}
                          </VFButton>
                        </VFTableCell>
                      </VFTableRow>
                    );
                  })}
                </VFTableBody>
              </VFTable>
            )}
          </div>
        )}

        {/* SEPARATE FEE COLLECTION FORM PAGE — Student Picker + Left(Dues & History) + Right(Payment Form), No Stat Cards */}
        {activeView === 'collection' && collectionFormOpen && (
          <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-y-auto no-scrollbar pr-0.5">
            {/* Compact Top Bar: Back + Student Search/Select Picker + Selected Student Info */}
            <div className="rounded-[4px] border border-slate-200 bg-white px-3 py-2 shrink-0 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-8 px-2.5 rounded-[4px] shrink-0"
                  leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                  onClick={handleClearStudent}
                >
                  {t('Back', 'वापस')}
                </VFButton>

                <div className="relative w-full sm:w-[360px]">
                  <div className="relative flex items-center">
                    <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 pointer-events-none" />
                    <input
                      type="text"
                      value={studentLookupText}
                      onFocus={() => setLookupDropdownOpen(true)}
                      onChange={(e) => {
                        setStudentLookupText(e.target.value);
                        setLookupDropdownOpen(true);
                      }}
                      placeholder={t(
                        'Search & select student (name, adm no., roll)...',
                        'विद्यार्थी खोजें और चुनें (नाम, प्रवेश क्र., रोल)...',
                      )}
                      className="h-8 w-full rounded-[4px] border border-border bg-white pl-8 pr-8 text-xs font-medium text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary"
                    />
                    {studentLookupText && (
                      <button
                        type="button"
                        aria-label={t('Clear search', 'खोज साफ़ करें')}
                        onClick={() => {
                          setStudentLookupText('');
                          setLookupDropdownOpen(false);
                        }}
                        className="absolute right-2 text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {lookupDropdownOpen && (
                    <div className="absolute z-40 left-0 right-0 mt-1 rounded-[4px] border border-border bg-white shadow-sm overflow-hidden">
                      <div className="px-2.5 py-1.5 bg-slate-50 border-b border-border flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                        <span>
                          {debouncedLookup
                            ? t('Matching Students', 'मिलान किए गए विद्यार्थी')
                            : t('Select Student', 'विद्यार्थी चुनें')}
                        </span>
                        <button
                          type="button"
                          className="text-primary hover:underline"
                          onClick={() => setLookupDropdownOpen(false)}
                        >
                          {t('Close', 'बंद करें')}
                        </button>
                      </div>
                      <div className="max-h-64 overflow-y-auto divide-y divide-border">
                        {studentLookupQuery.isFetching && debouncedLookup ? (
                          <div className="p-3 text-xs text-muted-foreground">
                            {t('Searching students...', 'विद्यार्थी खोजे जा रहे हैं...')}
                          </div>
                        ) : mergedLookupResults.length === 0 ? (
                          <div className="p-3 text-xs text-muted-foreground">
                            {t('No matching students found.', 'कोई मिलान विद्यार्थी नहीं मिला।')}
                          </div>
                        ) : (
                          mergedLookupResults.map((stu) => (
                            <button
                              key={stu.id}
                              type="button"
                              onClick={() => {
                                handleSelectStudent(stu);
                                setStudentLookupText('');
                              }}
                              className="w-full px-3 py-2 text-left hover:bg-orange-50/75 transition-colors flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-950 truncate">{stu.full_name}</p>
                                <p className="text-[11px] font-mono text-slate-600 truncate">
                                  {stu.admission_number}
                                  {stu.roll_number ? ` · ${t('Roll', 'रोल')}: ${stu.roll_number}` : ''}
                                  {stu.class_section_label ? ` · ${stu.class_section_label}` : ''}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-xs font-mono font-bold text-slate-950">
                                  ₹{Number(stu.summary.total_due_inr || 0).toLocaleString('en-IN')}
                                </p>
                                <VFBadge
                                  variant={
                                    stu.summary.overdue_count > 0
                                      ? 'danger'
                                      : Number(stu.summary.total_due_inr || 0) > 0
                                        ? 'warning'
                                        : 'success'
                                  }
                                  className="rounded-[2px]"
                                >
                                  {stu.summary.overdue_count > 0
                                    ? t('Overdue', 'अतिदेय')
                                    : Number(stu.summary.total_due_inr || 0) > 0
                                      ? t('Pending', 'बकाया')
                                      : t('Cleared', 'चुकता')}
                                </VFBadge>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {selectedStudent && (
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="text-sm font-black text-slate-950 truncate">{selectedStudent.full_name}</span>
                    <span className="text-xs font-mono text-slate-600">
                      {selectedStudent.admission_number}
                      {selectedStudent.roll_number ? ` · ${t('Roll', 'रोल')}: ${selectedStudent.roll_number}` : ''}
                      {selectedStudent.class_section_label ? ` · ${selectedStudent.class_section_label}` : ''}
                    </span>
                    <VFBadge
                      variant={
                        selectedStudentSummary.overdue_count > 0
                          ? 'danger'
                          : Number(selectedStudentSummary.total_due_inr) > 0
                            ? 'warning'
                            : 'success'
                      }
                      className="rounded-[2px]"
                    >
                      {selectedStudentSummary.overdue_count > 0
                        ? `${selectedStudentSummary.overdue_count} ${t('Overdue', 'अतिदेय')}`
                        : Number(selectedStudentSummary.total_due_inr) > 0
                          ? t('Pending', 'बकाया')
                          : t('Cleared', 'चुकता')}
                    </VFBadge>
                  </div>
                )}
              </div>

              {selectedStudent && (
                <div className="flex items-center gap-1.5 shrink-0">
                  {!selectedStudent.id.startsWith('local:') && (
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 rounded-[4px]"
                      rightIcon={<ExternalLink className="h-3 w-3" />}
                      onClick={() =>
                        void navigate({
                          to: '/students/$studentId',
                          params: { studentId: selectedStudent.id },
                        })
                      }
                    >
                      {t('Profile', 'प्रोफ़ाइल')}
                    </VFButton>
                  )}
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 rounded-[4px]"
                    title={t('Change student', 'विद्यार्थी बदलें')}
                    onClick={() => {
                      setSelectedStudent(null);
                      setSelectedInvoiceIds([]);
                      setCollectAmountInput('');
                      setLastIssuedReceipts([]);
                      setLookupDropdownOpen(true);
                    }}
                  >
                    <X className="h-3 w-3" />
                  </VFButton>
                </div>
              )}
            </div>

            {/* Issued Receipt Summary */}
            {lastIssuedReceipts.length > 0 && (
              <VFCard
                className="w-full shrink-0"
                title={
                  lastIssuedReceipts.length === 1
                    ? t('Receipt Issued', 'रसीद जारी')
                    : t(`${lastIssuedReceipts.length} Receipts Issued`, `${lastIssuedReceipts.length} रसीदें जारी`)
                }
                actions={
                  <div className="flex items-center gap-1.5">
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-7 rounded-[4px]"
                      leftIcon={<Printer className="h-3.5 w-3.5" />}
                      onClick={() => printIssuedReceipts(lastIssuedReceipts)}
                    >
                      {t('Print', 'प्रिंट')}
                    </VFButton>
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-7 rounded-[4px]"
                      onClick={() => setLastIssuedReceipts([])}
                    >
                      {t('Dismiss', 'बंद करें')}
                    </VFButton>
                  </div>
                }
                bodyClassName="p-0"
              >
                <div className="divide-y divide-slate-200">
                  {lastIssuedReceipts.map((item) => (
                    <div key={item.receipt.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-mono font-bold text-slate-950 truncate">
                          {item.receipt.receipt_number}
                          {item.idempotent_replay && (
                            <span className="ml-2 text-[10px] font-sans text-amber-700">
                              ({t('Replayed', 'दोहराई गई')})
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {item.invoice_number} · {translatePaymentMode(item.receipt.payment_mode)} · {t('Rem. Due', 'शेष')}: ₹{item.remaining_due_inr}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-sm font-black text-emerald-700">₹{item.receipt.amount_inr}</span>
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 rounded-[4px]"
                          isLoading={receiptLoading}
                          onClick={() => openReceiptViewer(item.receipt.id)}
                        >
                          {t('View', 'देखें')}
                        </VFButton>
                      </div>
                    </div>
                  ))}
                </div>
              </VFCard>
            )}

            {/* Two-Column Split: LEFT = Student Dues & Payment History | RIGHT = Payment Form */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5 flex-1 min-h-0">
              {/* LEFT SIDE: Student Dues + Payment History */}
              <div className="xl:col-span-6 min-w-0 flex flex-col gap-2.5">
                <VFCard
                  className="w-full"
                  title={
                    selectedStudent
                      ? `${t('Pending Dues', 'बकाया बिल')} (${visibleStudentInvoices.length})`
                      : t('Pending Dues', 'बकाया बिल')
                  }
                  actions={
                    selectedStudent ? (
                      <div className="flex items-center gap-2 flex-wrap">
                        <VFCheckbox
                          label={t('Show cleared', 'चुकता दिखाएँ')}
                          checked={showClearedForStudent}
                          onChange={(e) => setShowClearedForStudent(e.target.checked)}
                        />
                        {unpaidStudentInvoices.length > 0 && (
                          <VFButton
                            size="sm"
                            variant="outline"
                            className="h-7 rounded-[4px]"
                            onClick={handleSelectAllUnpaid}
                          >
                            {selectedUnpaidInvoices.length === unpaidStudentInvoices.length
                              ? t('Clear', 'हटाएँ')
                              : t(`Select All (${unpaidStudentInvoices.length})`, `सभी चुनें (${unpaidStudentInvoices.length})`)}
                          </VFButton>
                        )}
                      </div>
                    ) : undefined
                  }
                  bodyClassName="p-0"
                >
                  {!selectedStudent ? (
                    <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                      {t('Search and select a student above to view their pending dues and payment history.', 'बकाया बिल और भुगतान इतिहास देखने के लिए ऊपर से विद्यार्थी खोजें और चुनें।')}
                    </div>
                  ) : selectedStudentInvoicesQuery.isLoading && selectedStudentInvoices.length === 0 ? (
                    <div className="p-2.5">
                      <VFLoadingTable rows={4} cols={5} />
                    </div>
                  ) : visibleStudentInvoices.length === 0 ? (
                    <div className="px-3 py-4 text-xs text-muted-foreground">
                      {showClearedForStudent
                        ? t('No invoices found for this student.', 'इस विद्यार्थी के लिए कोई बिल नहीं मिला।')
                        : t('No pending or overdue invoices. Toggle "Show cleared" to view paid invoices.', 'कोई बकाया बिल नहीं है। चुकता बिल देखने के लिए "चुकता दिखाएँ" चुनें।')}
                    </div>
                  ) : (
                    <VFTable
                      className="border-0 shadow-none"
                      containerClassName="border-0 rounded-none shadow-none max-h-[260px] overflow-y-auto"
                    >
                      <VFTableHead>
                        <VFTableRow>
                          <VFTableHeaderCell width={36} align="center">
                            <input
                              type="checkbox"
                              aria-label={t('Select all unpaid invoices', 'सभी बकाया बिल चुनें')}
                              checked={
                                unpaidStudentInvoices.length > 0 &&
                                selectedUnpaidInvoices.length === unpaidStudentInvoices.length
                              }
                              onChange={handleSelectAllUnpaid}
                              className="h-3.5 w-3.5 rounded-[2px] border-border accent-primary cursor-pointer"
                            />
                          </VFTableHeaderCell>
                          <VFTableHeaderCell>{t('Invoice #', 'बिल क्र.')}</VFTableHeaderCell>
                          <VFTableHeaderCell>{t('Period', 'अवधि')}</VFTableHeaderCell>
                          <VFTableHeaderCell align="right">{t('Due (₹)', 'बकाया (₹)')}</VFTableHeaderCell>
                          <VFTableHeaderCell align="center">{t('Status', 'स्थिति')}</VFTableHeaderCell>
                          <VFTableHeaderCell align="right">{t('Action', 'कार्य')}</VFTableHeaderCell>
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {visibleStudentInvoices.map((inv) => {
                          const isUnpaid = Number(inv.due_amount_inr || 0) > 0;
                          const isChecked = selectedInvoiceIds.includes(inv.id);
                          return (
                            <VFTableRow
                              key={inv.id}
                              className={cn(
                                isUnpaid ? 'cursor-pointer' : 'opacity-75',
                                isChecked && '!bg-orange-50',
                              )}
                              onClick={() => isUnpaid && toggleInvoiceSelection(inv)}
                            >
                              <VFTableCell align="center" onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  disabled={!isUnpaid}
                                  checked={isChecked}
                                  onChange={() => toggleInvoiceSelection(inv)}
                                  aria-label={`${t('Select invoice', 'बिल चुनें')} ${inv.invoice_number}`}
                                  className="h-3.5 w-3.5 rounded-[2px] border-border accent-primary cursor-pointer disabled:opacity-40"
                                />
                              </VFTableCell>
                              <VFTableCell className="font-mono font-bold text-xs text-slate-950">
                                {inv.invoice_number}
                              </VFTableCell>
                              <VFTableCell className="text-xs text-muted-foreground">
                                {inv.period_label || translatePaymentPlan(inv.payment_plan)}
                                {inv.due_date ? ` · ${inv.due_date}` : ''}
                              </VFTableCell>
                              <VFTableCell align="right" className="font-mono text-xs font-bold text-slate-950">
                                ₹{inv.due_amount_inr}
                              </VFTableCell>
                              <VFTableCell align="center">
                                <VFBadge variant={statusTone(inv.status)} className="rounded-[2px]">
                                  {statusLabel(inv.status)}
                                </VFBadge>
                              </VFTableCell>
                              <VFTableCell align="right" onClick={(e) => e.stopPropagation()}>
                                <div className="inline-flex items-center gap-1">
                                  {isUnpaid && (
                                    <VFButton
                                      size="sm"
                                      variant="warning"
                                      className="h-7 px-2 rounded-[4px]"
                                      title={t('Assess Late Fine', 'विलंब शुल्क लागू करें')}
                                      onClick={() => openAssessFineDrawer(inv)}
                                    >
                                      <AlertTriangle className="h-3 w-3" />
                                    </VFButton>
                                  )}
                                  <VFButton
                                    size="sm"
                                    variant="outline"
                                    className="h-7 px-2 rounded-[4px]"
                                    onClick={() => {
                                      writeMutation.reset();
                                      setConfirmError(null);
                                      setReversingId(null);
                                      setSelectedInvoiceId(inv.id);
                                    }}
                                  >
                                    {t('Open', 'खोलें')}
                                  </VFButton>
                                </div>
                              </VFTableCell>
                            </VFTableRow>
                          );
                        })}
                      </VFTableBody>
                    </VFTable>
                  )}
                </VFCard>

                {/* Student Payment History Card */}
                <VFCard
                  className="w-full"
                  title={
                    selectedStudent
                      ? `${t('Payment History', 'भुगतान इतिहास')} (${selectedStudentReceipts.length})`
                      : t('Payment History', 'भुगतान इतिहास')
                  }
                  bodyClassName="p-0"
                >
                  {!selectedStudent ? (
                    <div className="px-3 py-4 text-xs text-muted-foreground">
                      {t('Select a student to view previous receipts.', 'पिछली रसीदें देखने के लिए विद्यार्थी चुनें।')}
                    </div>
                  ) : selectedStudentReceipts.length === 0 ? (
                    <div className="px-3 py-4 text-xs text-muted-foreground">
                      {t('No payments recorded for this student yet.', 'इस विद्यार्थी के लिए अभी कोई भुगतान दर्ज नहीं है।')}
                    </div>
                  ) : (
                    <VFTable
                      className="border-0 shadow-none"
                      containerClassName="border-0 rounded-none shadow-none max-h-[240px] overflow-y-auto"
                    >
                      <VFTableHead>
                        <VFTableRow>
                          <VFTableHeaderCell>{t('Receipt #', 'रसीद क्र.')}</VFTableHeaderCell>
                          <VFTableHeaderCell>{t('Mode', 'माध्यम')}</VFTableHeaderCell>
                          <VFTableHeaderCell>{t('Date', 'तिथि')}</VFTableHeaderCell>
                          <VFTableHeaderCell align="right">{t('Amount (₹)', 'राशि (₹)')}</VFTableHeaderCell>
                          <VFTableHeaderCell align="center">{t('Status', 'स्थिति')}</VFTableHeaderCell>
                          <VFTableHeaderCell align="right">{t('View', 'देखें')}</VFTableHeaderCell>
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {selectedStudentReceipts.map((rec) => (
                          <VFTableRow key={rec.id}>
                            <VFTableCell className="font-mono text-xs font-bold text-slate-950">
                              {rec.receipt_number}
                            </VFTableCell>
                            <VFTableCell className="text-xs">{translatePaymentMode(rec.payment_mode)}</VFTableCell>
                            <VFTableCell className="font-mono text-[11px] text-slate-600">
                              {rec.paid_at ? String(rec.paid_at).slice(0, 10) : '—'}
                            </VFTableCell>
                            <VFTableCell align="right" className="font-mono text-xs font-bold text-emerald-700">
                              ₹{rec.amount_inr}
                            </VFTableCell>
                            <VFTableCell align="center">
                              <VFBadge
                                variant={rec.status === 'ISSUED' ? 'success' : 'secondary'}
                                className="rounded-[2px]"
                              >
                                {rec.status}
                              </VFBadge>
                            </VFTableCell>
                            <VFTableCell align="right">
                              <VFButton
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 rounded-[4px]"
                                onClick={() => openReceiptViewer(rec.id)}
                              >
                                {t('View', 'देखें')}
                              </VFButton>
                            </VFTableCell>
                          </VFTableRow>
                        ))}
                      </VFTableBody>
                    </VFTable>
                  )}
                </VFCard>
              </div>

              {/* RIGHT SIDE: Payment Form */}
              <div id="collect-fee-form" className="xl:col-span-6 min-w-0">
                <VFCard
                  className="w-full"
                  title={t('Payment Details', 'भुगतान विवरण')}
                  actions={
                    <div className="flex items-center gap-2">
                      {isTeacherTaskOnly && canTaskCollectionView && !canTaskCollectionCreate ? (
                        <VFBadge variant="secondary" className="rounded-[3px] text-[10px]">
                          {t('View Only', 'केवल देखें')}
                        </VFBadge>
                      ) : selectedUnpaidInvoices.length > 0 ? (
                        <VFBadge variant="outline" className="rounded-[3px] font-mono">
                          {selectedUnpaidInvoices.length} {t('selected', 'चयनित')} · ₹{selectedTotalDue.toFixed(2)}
                        </VFBadge>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">
                          {t('Select invoice(s) to collect', 'बिल चुनें')}
                        </span>
                      )}
                    </div>
                  }
                  bodyClassName="p-3.5 space-y-3"
                >
                  <form className="space-y-3" onSubmit={submitStudentCollection}>
                    {selectedUnpaidInvoices.length > 1 && (
                      <div className="rounded-[4px] border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-mono space-y-1">
                        {selectedUnpaidInvoices.map((inv, idx) => (
                          <div key={inv.id} className="flex items-center justify-between gap-2">
                            <span className="truncate text-slate-700">
                              {inv.invoice_number} → {collectReceiptInput.trim() || receiptPrefix}-{String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="font-bold text-slate-950 shrink-0">₹{Number(inv.due_amount_inr).toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <VFInput
                        name="receipt_number"
                        label={
                          selectedUnpaidInvoices.length > 1
                            ? t('Receipt Prefix / Base No. *', 'रसीद बेस संख्या *')
                            : t('Receipt Number *', 'रसीद संख्या *')
                        }
                        value={collectReceiptInput}
                        onChange={(e) => setCollectReceiptInput(e.target.value)}
                        placeholder={`${receiptPrefix}-2026-0001`}
                        className="h-8 rounded-[4px] font-mono"
                      />

                      <div>
                        <VFInput
                          label={t('Amount (₹) *', 'भुगतान राशि (₹) *')}
                          type="number"
                          min={0.01}
                          step={0.01}
                          max={selectedTotalDue > 0 ? selectedTotalDue.toFixed(2) : undefined}
                          value={
                            selectedUnpaidInvoices.length > 1
                              ? selectedTotalDue.toFixed(2)
                              : collectAmountInput
                          }
                          readOnly={selectedUnpaidInvoices.length > 1}
                          onChange={(e) => setCollectAmountInput(e.target.value)}
                          placeholder="0.00"
                          className="h-8 rounded-[4px] font-mono font-bold"
                        />
                        {selectedUnpaidInvoices.length === 1 && (
                          <button
                            type="button"
                            className="mt-1 text-[11px] font-semibold text-primary hover:underline"
                            onClick={() => setCollectAmountInput(selectedTotalDue.toFixed(2))}
                          >
                            {t(`Fill full due (₹${selectedTotalDue.toFixed(2)})`, `पूरी राशि भरें (₹${selectedTotalDue.toFixed(2)})`)}
                          </button>
                        )}
                      </div>

                      <VFSelect
                        label={t('Payment Mode *', 'भुगतान माध्यम *')}
                        value={collectPaymentMode}
                        onChange={(e) => setCollectPaymentMode(String(e.target.value))}
                        className="h-8 rounded-[4px]"
                        options={activePaymentModeOptions.map((o) => ({
                          label: o.label,
                          value: o.value,
                        }))}
                      />

                      <VFInput
                        label={
                          selectedModeRequiresRef
                            ? t('Reference / UTR / Cheque No. *', 'संदर्भ / UTR / चेक सं. *')
                            : t('Reference / UTR / Cheque No.', 'संदर्भ / UTR / चेक सं.')
                        }
                        value={collectInstrumentRef}
                        onChange={(e) => setCollectInstrumentRef(e.target.value)}
                        placeholder={t('UTR / Cheque / Card ref', 'UTR / चेक / कार्ड संदर्भ')}
                        className="h-8 rounded-[4px] font-mono"
                      />

                      <VFInput
                        label={t('Bank Name (optional)', 'बैंक का नाम (वैकल्पिक)')}
                        value={collectBankName}
                        onChange={(e) => setCollectBankName(e.target.value)}
                        placeholder={t('e.g. SBI, HDFC', 'जैसे: SBI, HDFC')}
                        className="h-8 rounded-[4px]"
                      />

                      <VFInput
                        label={t('Period / Note', 'अवधि / टिप्पणी')}
                        value={collectPeriodInput}
                        onChange={(e) => setCollectPeriodInput(e.target.value)}
                        placeholder={t('Installment Payment', 'किस्त भुगतान')}
                        className="h-8 rounded-[4px]"
                      />
                    </div>

                    <div className="rounded-[4px] border border-slate-200 bg-slate-50 p-2 flex items-end gap-2">
                      <div className="flex-1 min-w-0">
                        <VFInput
                          label={t('Idempotency Key', 'इडेम्पोटेंसी कुंजी')}
                          value={collectIdempotencyKey}
                          onChange={(e) => setCollectIdempotencyKey(e.target.value)}
                          placeholder={`${selectedStudent?.admission_number || 'stu'}-...`}
                          className="h-7 rounded-[4px] font-mono text-[11px] bg-white"
                        />
                      </div>
                      <VFButton
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 rounded-[4px] shrink-0"
                        title={t('Generate new key', 'नई कुंजी बनाएँ')}
                        onClick={() =>
                          setCollectIdempotencyKey(makeIdempotencyKey(selectedStudent?.admission_number || 'stu'))
                        }
                      >
                        <RefreshCw className="h-3 w-3" />
                      </VFButton>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                      <VFButton
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-[4px]"
                        onClick={() => {
                          setSelectedInvoiceIds([]);
                          setCollectAmountInput('');
                          setCollectInstrumentRef('');
                          setCollectBankName('');
                          setCollectPeriodInput('');
                          setCollectReceiptInput(makeSuggestedReceiptNo(receiptPrefix));
                          setCollectIdempotencyKey(makeIdempotencyKey(selectedStudent?.admission_number || 'stu'));
                        }}
                      >
                        {t('Reset', 'रीसेट')}
                      </VFButton>
                      <VFButton
                        type="submit"
                        variant="primary"
                        size="sm"
                        className="h-8 rounded-[4px] font-bold"
                        isLoading={collectSubmitting || confirmBusy}
                        disabled={collectSubmitting || confirmBusy || (isTeacherTaskOnly && !canTaskCollectionCreate)}
                        leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      >
                        {selectedUnpaidInvoices.length > 1
                          ? t(`Collect ₹${selectedTotalDue.toFixed(2)}`, `₹${selectedTotalDue.toFixed(2)} जमा करें`)
                          : t('Collect Fee', 'शुल्क जमा करें')}
                      </VFButton>
                    </div>
                  </form>
                </VFCard>
              </div>
            </div>
          </div>
        )}

        {/* DEDICATED ALL INVOICES SUB-OPTION PAGE (Full-height list) */}
        {activeView === 'invoices' && (
          invoicesQuery.isError ? (
            <VFCard bodyClassName="p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p role="alert" className="text-sm text-destructive">
                  {t('Could not load fee invoices.', 'शुल्क बिल लोड नहीं हो सके।')}
                </p>
                <VFButton size="sm" variant="outline" className="rounded-[4px]" onClick={() => invoicesQuery.refetch()}>
                  {t('Retry', 'पुनः प्रयास')}
                </VFButton>
              </div>
            </VFCard>
          ) : invoicesQuery.isPending ? (
            <VFLoadingTable rows={6} cols={8} />
          ) : visibleInvoices.length === 0 ? (
            <VFEmptyState
              icon={<ReceiptIcon className="h-5 w-5" />}
              title={t('No invoices found', 'कोई बिल नहीं मिला')}
              description={t(
                'No fee invoices match your current filter.',
                'वर्तमान फ़िल्टर से कोई शुल्क बिल नहीं मिला।',
              )}
            />
          ) : (
            <VFTable containerClassName="flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{t('Invoice #', 'बिल क्र.')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Student', 'विद्यार्थी')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Adm No.', 'प्रवेश क्र.')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Class', 'कक्षा')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Roll No.', 'रोल क्र.')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Period', 'अवधि')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Due Date', 'देय तिथि')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{t('Net (₹)', 'शुद्ध (₹)')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{t('Fine (₹)', 'दंड (₹)')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{t('Paid (₹)', 'भुगतान (₹)')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{t('Due (₹)', 'बकाया (₹)')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{t('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{t('Actions', 'कार्रवाई')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleInvoices.map((r) => (
                  <VFTableRow key={r.id}>
                    <VFTableCell className="font-mono text-xs font-bold text-slate-950">{r.invoice_number}</VFTableCell>
                    <VFTableCell className="font-semibold text-slate-950">
                      {r.student ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void navigate({
                              to: '/students/$studentId',
                              params: { studentId: String(r.student) },
                            });
                          }}
                          className="text-left text-primary hover:underline cursor-pointer"
                        >
                          {r.student_name}
                        </button>
                      ) : (
                        r.student_name
                      )}
                    </VFTableCell>
                    <VFTableCell className="font-mono text-xs text-slate-700">{r.admission_number}</VFTableCell>
                    <VFTableCell className="text-xs text-slate-800">{r.class_section_label || '—'}</VFTableCell>
                    <VFTableCell className="font-mono text-xs text-slate-700">{r.roll_number || '—'}</VFTableCell>
                    <VFTableCell className="text-xs text-slate-700">{r.period_label || translatePaymentPlan(r.payment_plan)}</VFTableCell>
                    <VFTableCell className="font-mono text-xs text-slate-600">{r.due_date || '—'}</VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs">₹{Number(r.net_assessed_fee_inr || 0).toLocaleString('en-IN')}</VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs text-amber-700">₹{Number(r.late_fine_inr || 0).toLocaleString('en-IN')}</VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs text-emerald-700 font-semibold">₹{Number(r.paid_amount_inr || 0).toLocaleString('en-IN')}</VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs font-bold text-slate-950">₹{Number(r.due_amount_inr || 0).toLocaleString('en-IN')}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={statusTone(r.status)} className="rounded-[3px]">
                        {statusLabel(r.status)}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell align="right">
                      <div className="inline-flex items-center gap-1">
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 rounded-[4px]"
                          disabled={writeMutation.isPending || confirmBusy}
                          onClick={() => {
                            writeMutation.reset();
                            setConfirmError(null);
                            setSavedNotice(null);
                            setReversingId(null);
                            setSelectedInvoiceId(r.id);
                          }}
                        >
                          {t('Open', 'खोलें')}
                        </VFButton>
                        {Number(r.due_amount_inr) > 0 && (
                          <VFButton
                            size="sm"
                            variant="warning"
                            className="h-7 px-2 rounded-[4px]"
                            title={t('Assess Late Fine', 'विलंब शुल्क लागू करें')}
                            onClick={() => openAssessFineDrawer(r)}
                          >
                            <AlertTriangle className="h-3 w-3" />
                          </VFButton>
                        )}
                      </div>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )
        )}

        {/* SEPARATE FEE PAYMENT & RECEIPT HISTORY SUB-OPTION PAGE */}
        {activeView === 'history' && (
          allReceipts.length === 0 ? (
            <VFEmptyState
              icon={<History className="h-5 w-5" />}
              title={t('No payment history yet', 'अभी कोई भुगतान इतिहास नहीं है')}
              description={t(
                'Once payments are collected, immutable receipts and history appear separately here.',
                'भुगतान दर्ज होने के बाद सभी रसीदें और भुगतान इतिहास यहाँ अलग से दिखाई देंगे।',
              )}
              primaryAction={{
                label: t('Collect Fees', 'शुल्क संग्रह'),
                onClick: () => navigateFeeView('collection'),
              }}
            />
          ) : (
            <VFTable containerClassName="flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{t('Receipt #', 'रसीद क्र.')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Invoice #', 'बिल क्र.')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Student', 'विद्यार्थी')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Adm No.', 'प्रवेश क्र.')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Class', 'कक्षा')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Roll No.', 'रोल क्र.')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Mode', 'माध्यम')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Reference', 'संदर्भ')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{t('Amount (₹)', 'राशि (₹)')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Cashier', 'कैशियर')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Date', 'दिनांक')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{t('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{t('Actions', 'कार्य')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleHistoryReceipts.map((rec) => (
                  <VFTableRow key={rec.id}>
                    <VFTableCell className="font-mono text-xs font-bold text-slate-950">{rec.receipt_number}</VFTableCell>
                    <VFTableCell className="font-mono text-xs text-slate-700">{rec.invoice_number}</VFTableCell>
                    <VFTableCell className="font-semibold text-slate-950">{rec.student_name}</VFTableCell>
                    <VFTableCell className="font-mono text-xs text-slate-700">{rec.admission_number}</VFTableCell>
                    <VFTableCell className="text-xs text-slate-700">{rec.class_section_label || '—'}</VFTableCell>
                    <VFTableCell className="font-mono text-xs text-slate-700">{rec.roll_number || '—'}</VFTableCell>
                    <VFTableCell className="text-xs font-medium text-slate-800">{translatePaymentMode(rec.payment_mode)}</VFTableCell>
                    <VFTableCell className="text-xs text-muted-foreground max-w-[180px] truncate">{rec.period_label || '—'}</VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs font-bold text-emerald-700">₹{Number(rec.amount_inr || 0).toLocaleString('en-IN')}</VFTableCell>
                    <VFTableCell className="text-xs text-slate-700">{rec.cashier_name || '—'}</VFTableCell>
                    <VFTableCell className="font-mono text-xs text-slate-600">{rec.paid_at ? rec.paid_at.slice(0, 10) : '—'}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={statusTone(rec.status)} className="rounded-[3px]">
                        {statusLabel(rec.status)}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell align="right">
                      <div className="inline-flex items-center gap-1">
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 rounded-[4px]"
                          leftIcon={<Printer className="h-3 w-3" />}
                          onClick={() => openReceiptViewer(rec.id)}
                        >
                          {t('Receipt', 'रसीद')}
                        </VFButton>
                        {rec.status === 'ISSUED' && canManageStructure && (
                          <VFButton
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 rounded-[4px] text-rose-700"
                            onClick={() => {
                              writeMutation.reset();
                              setConfirmError(null);
                              setSavedNotice(null);
                              setSelectedInvoiceId(rec.invoice_id);
                              setReversingId(rec.id);
                            }}
                          >
                            {t('Reverse', 'वापस')}
                          </VFButton>
                        )}
                      </div>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )
        )}

        {/* REFUNDS & RECEIPT REVERSALS */}
        {activeView === 'refunds' && (
          allReceipts.length === 0 ? (
            <VFEmptyState
              icon={<RotateCcw className="h-5 w-5" />}
              title={t('No payment receipts yet', 'अभी कोई भुगतान रसीद नहीं है')}
              description={t(
                'Collected receipts appear here where authorized staff can view or issue a refund/reversal.',
                'एकत्रित रसीदें यहाँ दिखती हैं जहाँ अधिकृत स्टाफ उन्हें देख या वापस (रिफ़ंड) कर सकता है।'
              )}
              primaryAction={{
                label: t('Open Fee Collection', 'शुल्क संग्रह खोलें'),
                onClick: () => navigateFeeView('collection'),
              }}
            />
          ) : (
            <VFTable containerClassName="flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  {[
                    t('Receipt No.', 'रसीद क्र.'),
                    t('Invoice', 'बिल'),
                    t('Student', 'विद्यार्थी'),
                    t('Mode', 'माध्यम'),
                    t('Amount (₹)', 'राशि (₹)'),
                    t('Date', 'दिनांक'),
                    t('Status', 'स्थिति'),
                    t('Actions', 'कार्रवाई'),
                  ].map((label) => (
                    <VFTableHeaderCell key={label}>{label}</VFTableHeaderCell>
                  ))}
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleReceipts.map((rec) => (
                  <VFTableRow key={rec.id}>
                    <VFTableCell className="font-mono font-bold text-slate-950">{rec.receipt_number}</VFTableCell>
                    <VFTableCell className="font-mono text-xs">{rec.invoice_number}</VFTableCell>
                    <VFTableCell>
                      <p className="font-bold text-slate-950">{rec.student_name}</p>
                      <p className="text-[11px] font-mono text-slate-600">{rec.admission_number} · {rec.class_section_label}</p>
                    </VFTableCell>
                    <VFTableCell className="text-xs">{translatePaymentMode(rec.payment_mode)}</VFTableCell>
                    <VFTableCell className="font-mono font-bold">₹{rec.amount_inr}</VFTableCell>
                    <VFTableCell className="font-mono text-xs">{rec.paid_at ? rec.paid_at.slice(0, 10) : '—'}</VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={statusTone(rec.status)}>{statusLabel(rec.status)}</VFBadge>
                      {rec.reversal_reason && (
                        <span className="block text-[10px] text-rose-700 mt-0.5 max-w-[180px] truncate">{rec.reversal_reason}</span>
                      )}
                    </VFTableCell>
                    <VFTableCell>
                      <div className="flex items-center gap-1.5">
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="rounded-[4px]"
                          leftIcon={<Printer className="h-3 w-3" />}
                          onClick={() => openReceiptViewer(rec.id)}
                        >
                          {t('Receipt', 'रसीद')}
                        </VFButton>
                        {rec.status === 'ISSUED' && (
                          <VFButton
                            size="sm"
                            variant="danger"
                            className="rounded-[4px]"
                            leftIcon={<RotateCcw className="h-3 w-3" />}
                            onClick={() => {
                              writeMutation.reset();
                              setConfirmError(null);
                              setSavedNotice(null);
                              setSelectedInvoiceId(rec.invoice_id);
                              setReversingId(rec.id);
                            }}
                          >
                            {t('Refund', 'रिफ़ंड')}
                          </VFButton>
                        )}
                      </div>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )
        )}

        {/* FEE STRUCTURE — CLEAN CLASS CARDS + SEPARATE SINGLE-CLASS DETAIL PAGE (NO TOP BAR) */}
        {activeView === 'structure' && (
          structuresQuery.isError ? (
            <VFCard bodyClassName="p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p role="alert" className="text-sm text-destructive">
                  {t('Could not load fee structures.', 'शुल्क संरचनाएँ लोड नहीं हो सकीं।')}
                </p>
                <VFButton size="sm" variant="outline" className="rounded-[4px]" onClick={() => structuresQuery.refetch()}>
                  {t('Retry', 'पुनः प्रयास')}
                </VFButton>
              </div>
            </VFCard>
          ) : structuresQuery.isPending ? (
            <VFLoadingTable rows={5} cols={4} />
          ) : activeStructureEntry && activeStructureEntry.structure ? (
            (() => {
              const s = activeStructureEntry.structure;
              const headRows: Array<{ label: string; category: string; amount: string }> = [
                { label: t('Tuition Fee', 'शिक्षण शुल्क'), category: t('Tuition', 'शिक्षण'), amount: s.base_tuition_inr || '0.00' },
                { label: t('Lab / Tech Fee', 'लैब / टेक शुल्क'), category: t('Academic', 'शैक्षणिक'), amount: s.lab_tech_fee_inr || '0.00' },
                { label: t('Transport Fee', 'परिवहन शुल्क'), category: t('Facility', 'सुविधा'), amount: s.transport_fee_inr || '0.00' },
                { label: t('Library Fee', 'पुस्तकालय शुल्क'), category: t('Facility', 'सुविधा'), amount: s.library_fee_inr || '0.00' },
              ].filter((row) => Number(row.amount) > 0 || row.category === t('Tuition', 'शिक्षण'));

              if (Array.isArray(s.fee_heads_json)) {
                for (const head of s.fee_heads_json) {
                  if (!head?.label) continue;
                  const normalizedLabel = head.label.trim().toLowerCase();
                  if (headRows.some((r) => r.label.trim().toLowerCase() === normalizedLabel)) continue;
                  headRows.push({
                    label: head.label,
                    category: head.category || t('Additional', 'अतिरिक्त'),
                    amount: Number(head.amount_inr || 0).toFixed(2),
                  });
                }
              }

              return (
                <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto pr-0.5">
                  {/* Single-Class Header with Back + Actions */}
                  <div className="rounded-[4px] border border-slate-200 bg-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="h-8 px-2.5 rounded-[4px] shrink-0"
                        leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                        onClick={() => setSelectedStructureKey(null)}
                      >
                        {t('Back', 'वापस')}
                      </VFButton>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-base font-black text-slate-950 truncate">
                            {activeStructureEntry.classLabel}
                          </h2>
                          <VFBadge variant={s.is_active ? 'success' : 'secondary'} className="rounded-[3px]">
                            {s.is_active ? t('Active', 'सक्रिय') : t('Archived', 'संग्रहीत')}
                          </VFBadge>
                        </div>
                        <p className="text-xs text-slate-600 truncate">
                          {s.name || s.grade_class_label}
                          {s.academic_session_name ? ` · ${s.academic_session_name}` : ''}
                          {` · ${t(`Due day ${s.due_day_of_month}`, `देय दिन ${s.due_day_of_month}`)}`}
                        </p>
                      </div>
                    </div>

                    {canManageStructure && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {s.is_active && (
                          <VFButton
                            size="sm"
                            variant="primary"
                            className="h-8 px-3 rounded-[4px] font-bold"
                            leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
                            onClick={() => openGenerateInvoicesDrawer(s)}
                          >
                            {t('Generate Invoices', 'बिल बनाएँ')}
                          </VFButton>
                        )}
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-8 px-3 rounded-[4px] font-semibold"
                          leftIcon={<Pencil className="h-3.5 w-3.5" />}
                          onClick={() => openStructureDrawer(s)}
                        >
                          {t('Edit', 'संपादित करें')}
                        </VFButton>
                        {s.is_active && (
                          <VFButton
                            size="sm"
                            variant="danger"
                            className="h-8 px-2.5 rounded-[4px]"
                            leftIcon={<Archive className="h-3.5 w-3.5" />}
                            onClick={() => requestArchiveStructure(s)}
                          >
                            {t('Archive', 'संग्रहीत')}
                          </VFButton>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 3 Colored Summary Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 shrink-0">
                    <div className="rounded-[4px] border border-blue-200 bg-blue-50 px-3.5 py-3">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-blue-700">
                        {t('Annual Total Fee', 'वार्षिक कुल शुल्क')}
                      </p>
                      <p className="mt-1 text-xl font-black font-mono tabular-nums text-blue-950">
                        ₹{Number(s.annual_total_inr || 0).toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="rounded-[4px] border border-emerald-200 bg-emerald-50 px-3.5 py-3">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                        {translateFrequency(s.billing_frequency)} {t('Installment', 'किस्त')}
                      </p>
                      <p className="mt-1 text-xl font-black font-mono tabular-nums text-emerald-950">
                        ₹{Number(s.period_gross_inr || 0).toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div
                      className={
                        s.late_fine_enabled
                          ? 'rounded-[4px] border border-amber-200 bg-amber-50 px-3.5 py-3'
                          : 'rounded-[4px] border border-slate-200 bg-slate-50 px-3.5 py-3'
                      }
                    >
                      <p
                        className={
                          s.late_fine_enabled
                            ? 'text-[11px] font-bold uppercase tracking-wide text-amber-700'
                            : 'text-[11px] font-bold uppercase tracking-wide text-slate-600'
                        }
                      >
                        {t('Late Fine Policy', 'विलंब शुल्क नीति')}
                      </p>
                      <p
                        className={
                          s.late_fine_enabled
                            ? 'mt-1 text-xl font-black font-mono tabular-nums text-amber-950'
                            : 'mt-1 text-xl font-bold text-slate-500'
                        }
                      >
                        {s.late_fine_enabled
                          ? s.late_fine_type === 'daily'
                            ? `₹${Number(s.late_fine_amount_inr || 0).toLocaleString('en-IN')}/day`
                            : `₹${Number(s.late_fine_amount_inr || 0).toLocaleString('en-IN')}`
                          : t('Disabled', 'बंद')}
                      </p>
                      {s.late_fine_enabled && (
                        <p className="mt-0.5 text-[11px] font-mono text-amber-800">
                          {t(`Grace: ${s.late_fine_grace_days} days`, `छूट अवधि: ${s.late_fine_grace_days} दिन`)}
                          {Number(s.late_fine_cap_inr || 0) > 0
                            ? ` · ${t('Max Cap', 'अधिकतम')}: ₹${Number(s.late_fine_cap_inr).toLocaleString('en-IN')}`
                            : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Full Itemized Fee Breakdown Table */}
                  <VFCard
                    className="w-full"
                    title={`${activeStructureEntry.classLabel} — ${t('Fee Breakdown', 'शुल्क विवरण')}`}
                    actions={
                      <span className="text-xs font-mono text-slate-500">
                        {s.structure_code || t('Annual Schedule', 'वार्षिक तालिका')}
                      </span>
                    }
                    bodyClassName="p-0"
                  >
                    <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                      <VFTableHead>
                        <VFTableRow>
                          <VFTableHeaderCell>{t('Fee Component', 'शुल्क मद')}</VFTableHeaderCell>
                          <VFTableHeaderCell>{t('Category', 'श्रेणी')}</VFTableHeaderCell>
                          <VFTableHeaderCell align="right">{t('Annual Amount (₹)', 'वार्षिक राशि (₹)')}</VFTableHeaderCell>
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {headRows.map((row, idx) => (
                          <VFTableRow key={`${row.label}-${idx}`}>
                            <VFTableCell className="font-semibold text-slate-950">{row.label}</VFTableCell>
                            <VFTableCell>
                              <VFBadge variant="outline" className="rounded-[3px] text-[10px]">
                                {row.category}
                              </VFBadge>
                            </VFTableCell>
                            <VFTableCell align="right" className="font-mono font-bold text-slate-950">
                              ₹{Number(row.amount || 0).toLocaleString('en-IN')}
                            </VFTableCell>
                          </VFTableRow>
                        ))}
                        <VFTableRow className="!bg-slate-50">
                          <VFTableCell className="font-black text-slate-950">
                            {t('Total Annual Fee', 'कुल वार्षिक शुल्क')}
                          </VFTableCell>
                          <VFTableCell className="text-xs text-slate-600">
                            {translateFrequency(s.billing_frequency)}
                          </VFTableCell>
                          <VFTableCell align="right" className="font-mono text-sm font-black text-blue-950">
                            ₹{Number(s.annual_total_inr || 0).toLocaleString('en-IN')}
                          </VFTableCell>
                        </VFTableRow>
                      </VFTableBody>
                    </VFTable>
                  </VFCard>
                </div>
              );
            })()
          ) : classStructureCards.length === 0 ? (
            <VFEmptyState
              icon={<Layers className="h-5 w-5" />}
              title={t('No classes found', 'कोई कक्षा नहीं मिली')}
              description={t(
                'Add classes in Academics to configure class-wise fee structures.',
                'कक्षा-वार शुल्क संरचना तय करने के लिए अकादमिक में कक्षाएँ जोड़ें।',
              )}
            />
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {classStructureCards.map((entry) => {
                  const s = entry.structure;
                  if (!s) {
                    return (
                      <button
                        key={entry.key}
                        type="button"
                        onClick={() => {
                          if (canManageStructure) {
                            openStructureDrawer(
                              null,
                              entry.classId ? { id: entry.classId, label: entry.classLabel } : undefined,
                            );
                          }
                        }}
                        className="text-left rounded-[4px] border border-dashed border-slate-300 bg-slate-50/70 hover:border-slate-400 p-3 flex flex-col gap-2.5 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-black text-slate-950 truncate">{entry.classLabel}</span>
                          <VFBadge variant="secondary" className="rounded-[3px] shrink-0">
                            {t('Not Set', 'सेट नहीं')}
                          </VFBadge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {canManageStructure
                            ? t('Click to define class fee structure.', 'शुल्क संरचना तय करने के लिए क्लिक करें।')
                            : t('No fee structure configured yet.', 'अभी शुल्क संरचना तय नहीं है।')}
                        </p>
                      </button>
                    );
                  }

                  const extraHeadsCount = Array.isArray(s.fee_heads_json) ? s.fee_heads_json.length : 0;
                  const activeHeadsCount =
                    1 +
                    (Number(s.lab_tech_fee_inr || 0) > 0 ? 1 : 0) +
                    (Number(s.transport_fee_inr || 0) > 0 ? 1 : 0) +
                    (Number(s.library_fee_inr || 0) > 0 ? 1 : 0) +
                    extraHeadsCount;

                  return (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => setSelectedStructureKey(entry.key)}
                      className="text-left rounded-[4px] border border-slate-200 bg-white hover:border-slate-400 transition-colors p-3 flex flex-col gap-2.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-black text-slate-950 truncate">{entry.classLabel}</span>
                        <span className="inline-flex items-center rounded-[3px] border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold font-mono text-slate-700 whitespace-nowrap shrink-0">
                          {activeHeadsCount} {t('heads', 'मदें')}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        <div className="rounded-[3px] border border-blue-200 bg-blue-50 px-2 py-2 min-w-0">
                          <p className="text-[9px] font-bold uppercase tracking-wide text-blue-700 truncate">
                            {t('Annual', 'वार्षिक')}
                          </p>
                          <p className="mt-0.5 text-xs font-black font-mono tabular-nums text-blue-950 truncate">
                            ₹{Number(s.annual_total_inr || 0).toLocaleString('en-IN')}
                          </p>
                        </div>
                        <div className="rounded-[3px] border border-emerald-200 bg-emerald-50 px-2 py-2 min-w-0">
                          <p className="text-[9px] font-bold uppercase tracking-wide text-emerald-700 truncate">
                            {translateFrequency(s.billing_frequency)}
                          </p>
                          <p className="mt-0.5 text-xs font-black font-mono tabular-nums text-emerald-950 truncate">
                            ₹{Number(s.period_gross_inr || 0).toLocaleString('en-IN')}
                          </p>
                        </div>
                        <div
                          className={
                            s.late_fine_enabled
                              ? 'rounded-[3px] border border-amber-200 bg-amber-50 px-2 py-2 min-w-0'
                              : 'rounded-[3px] border border-slate-200 bg-slate-50 px-2 py-2 min-w-0'
                          }
                        >
                          <p
                            className={
                              s.late_fine_enabled
                                ? 'text-[9px] font-bold uppercase tracking-wide text-amber-700 truncate'
                                : 'text-[9px] font-bold uppercase tracking-wide text-slate-600 truncate'
                            }
                          >
                            {t('Late Fine', 'विलंब शुल्क')}
                          </p>
                          <p
                            className={
                              s.late_fine_enabled
                                ? 'mt-0.5 text-xs font-black font-mono tabular-nums text-amber-950 truncate'
                                : 'mt-0.5 text-xs font-bold text-slate-500 truncate'
                            }
                          >
                            {s.late_fine_enabled
                              ? s.late_fine_type === 'daily'
                                ? `₹${Number(s.late_fine_amount_inr || 0).toLocaleString('en-IN')}/d`
                                : `₹${Number(s.late_fine_amount_inr || 0).toLocaleString('en-IN')}`
                              : t('Off', 'बंद')}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )
        )}

        {/* REPORTS: 5 Relevant School Fee Reports */}
        {activeView === 'reports' && (
          <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
            {activeReportTab === 'class-summary' && (
              <VFCard
                className="flex-1 min-h-0 flex flex-col"
                title={t('Class-wise Fee Collection Summary', 'कक्षा-वार शुल्क संग्रह सारांश')}
                actions={
                  <VFBadge variant="outline" className="rounded-[3px] font-mono">
                    {classReportSummary.length} {t('classes', 'कक्षाएँ')}
                  </VFBadge>
                }
                bodyClassName="p-0 overflow-hidden flex-1 min-h-0 flex flex-col"
              >
                <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell sticky>{t('Class', 'कक्षा')}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky align="right">{t('Invoices', 'बिल')}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky align="right">{t('Assessed (₹)', 'देय (₹)')}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky align="right">{t('Late Fines (₹)', 'दंड (₹)')}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky align="right">{t('Collected (₹)', 'एकत्रित (₹)')}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky align="right">{t('Remaining (₹)', 'शेष (₹)')}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky align="right">{t('Rate %', 'दर %')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {classReportSummary.map(([cls, info]) => {
                      const total = info.assessed + info.fines;
                      const pct = total > 0 ? Math.round((info.collected / total) * 100) : 0;
                      return (
                        <VFTableRow key={cls}>
                          <VFTableCell className="font-bold text-slate-950">{cls}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs">{info.invoices}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs">₹{info.assessed.toLocaleString('en-IN')}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs text-amber-800">₹{info.fines.toLocaleString('en-IN')}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs font-bold text-emerald-700">₹{info.collected.toLocaleString('en-IN')}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs font-bold text-slate-950">₹{info.due.toLocaleString('en-IN')}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs font-bold">{pct}%</VFTableCell>
                        </VFTableRow>
                      );
                    })}
                  </VFTableBody>
                </VFTable>
              </VFCard>
            )}

            {activeReportTab === 'defaulters' && (
              <VFCard
                className="flex-1 min-h-0 flex flex-col"
                title={t('Defaulters & Pending Dues Report', 'बकायेदार व लंबित शुल्क रिपोर्ट')}
                actions={
                  <VFBadge variant="danger" className="rounded-[3px] font-mono">
                    {defaulterInvoices.length} {t('pending', 'बकाया')} · ₹{totalDue.toLocaleString('en-IN')}
                  </VFBadge>
                }
                bodyClassName="p-0 overflow-hidden flex-1 min-h-0 flex flex-col"
              >
                {defaulterInvoices.length === 0 ? (
                  <div className="p-8 flex items-center justify-center flex-1">
                    <VFEmptyState
                      compact
                      icon={<CheckCircle2 className="h-5 w-5" />}
                      title={t('Zero pending dues', 'कोई बकाया नहीं')}
                      description={t('All invoices are fully settled.', 'सभी बिल चुकता हैं।')}
                    />
                  </div>
                ) : (
                  <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
                    <VFTableHead>
                      <VFTableRow>
                        <VFTableHeaderCell sticky>{t('Student', 'विद्यार्थी')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky>{t('Adm No.', 'प्रवेश क्र.')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky>{t('Class', 'कक्षा')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky>{t('Roll No.', 'रोल क्र.')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky>{t('Invoice #', 'बिल क्र.')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky>{t('Due Date', 'देय तिथि')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky align="right">{t('Fine (₹)', 'दंड (₹)')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky align="right">{t('Pending Due (₹)', 'बकाया (₹)')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky align="center">{t('Status', 'स्थिति')}</VFTableHeaderCell>
                      </VFTableRow>
                    </VFTableHead>
                    <VFTableBody>
                      {defaulterInvoices.map((inv) => (
                        <VFTableRow key={inv.id}>
                          <VFTableCell className="font-bold text-slate-950">{inv.student_name}</VFTableCell>
                          <VFTableCell className="font-mono text-xs">{inv.admission_number}</VFTableCell>
                          <VFTableCell className="text-xs">{inv.class_section_label || '—'}</VFTableCell>
                          <VFTableCell className="font-mono text-xs">{inv.roll_number || '—'}</VFTableCell>
                          <VFTableCell className="font-mono text-xs">{inv.invoice_number}</VFTableCell>
                          <VFTableCell className="font-mono text-xs">{inv.due_date || '—'}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs text-amber-700">₹{Number(inv.late_fine_inr || 0).toLocaleString('en-IN')}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs font-bold text-rose-700">₹{Number(inv.due_amount_inr || 0).toLocaleString('en-IN')}</VFTableCell>
                          <VFTableCell align="center">
                            <VFBadge variant={statusTone(inv.status)} className="rounded-[3px]">{statusLabel(inv.status)}</VFBadge>
                          </VFTableCell>
                        </VFTableRow>
                      ))}
                    </VFTableBody>
                  </VFTable>
                )}
              </VFCard>
            )}

            {activeReportTab === 'payment-modes' && (
              <VFCard
                className="flex-1 min-h-0 flex flex-col"
                title={t('Collection by Payment Mode', 'भुगतान माध्यम के अनुसार संग्रह')}
                bodyClassName="p-0 overflow-hidden flex-1 min-h-0 flex flex-col"
              >
                {paymentModeSummary.length === 0 ? (
                  <div className="p-8 flex items-center justify-center flex-1">
                    <VFEmptyState
                      compact
                      icon={<IndianRupee className="h-5 w-5" />}
                      title={t('No payments recorded', 'अभी कोई भुगतान दर्ज नहीं')}
                      description={t('Payment mode totals appear after receipts are issued.', 'रसीद जारी होने के बाद भुगतान माध्यमवार योग यहाँ दिखेगा।')}
                    />
                  </div>
                ) : (
                  <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
                    <VFTableHead>
                      <VFTableRow>
                        <VFTableHeaderCell sticky>{t('Payment Mode', 'भुगतान माध्यम')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky align="right">{t('Issued Receipts', 'जारी रसीदें')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky align="right">{t('Collected (₹)', 'एकत्रित (₹)')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky align="right">{t('Reversed (₹)', 'वापस (₹)')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky align="right">{t('Share %', 'हिस्सा %')}</VFTableHeaderCell>
                      </VFTableRow>
                    </VFTableHead>
                    <VFTableBody>
                      {paymentModeSummary.map(([mode, stats]) => (
                        <VFTableRow key={mode}>
                          <VFTableCell className="font-bold text-slate-950">{translatePaymentMode(mode)}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs">{stats.count}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs font-bold text-emerald-700">₹{stats.total.toLocaleString('en-IN')}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs text-rose-700">₹{stats.reversed.toLocaleString('en-IN')}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs font-bold">
                            {totalCollected > 0 ? Math.round((stats.total / totalCollected) * 100) : 0}%
                          </VFTableCell>
                        </VFTableRow>
                      ))}
                    </VFTableBody>
                  </VFTable>
                )}
              </VFCard>
            )}

            {activeReportTab === 'concessions' && (
              <VFCard
                className="flex-1 min-h-0 flex flex-col"
                title={t('Concessions & Scholarships Report', 'छूट व छात्रवृत्ति रिपोर्ट')}
                actions={
                  <VFBadge variant="outline" className="rounded-[3px] font-mono">
                    {(scholarshipsQuery.data ?? []).length} {t('grants', 'अनुदान')}
                  </VFBadge>
                }
                bodyClassName="p-0 overflow-hidden flex-1 min-h-0 flex flex-col"
              >
                {(scholarshipsQuery.data ?? []).length === 0 ? (
                  <div className="p-8 flex items-center justify-center flex-1">
                    <VFEmptyState
                      compact
                      icon={<Award className="h-5 w-5" />}
                      title={t('No concessions or scholarships', 'कोई छूट या छात्रवृत्ति नहीं')}
                      description={t('Recorded student grants and waivers appear in this report.', 'दर्ज छात्रवृत्तियाँ और छूट यहाँ दिखेंगी।')}
                    />
                  </div>
                ) : (
                  <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
                    <VFTableHead>
                      <VFTableRow>
                        <VFTableHeaderCell sticky>{t('Student', 'विद्यार्थी')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky>{t('Adm No.', 'प्रवेश क्र.')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky>{t('Scheme', 'योजना')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky>{t('Category', 'श्रेणी')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky align="right">{t('Waiver %', 'छूट %')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky align="right">{t('Waiver (₹)', 'छूट (₹)')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky>{t('Funding Agency', 'वित्तपोषण एजेंसी')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky align="center">{t('Status', 'स्थिति')}</VFTableHeaderCell>
                      </VFTableRow>
                    </VFTableHead>
                    <VFTableBody>
                      {(scholarshipsQuery.data ?? []).map((g) => (
                        <VFTableRow key={g.id}>
                          <VFTableCell className="font-bold text-slate-950">{g.student_name}</VFTableCell>
                          <VFTableCell className="font-mono text-xs">{g.admission_number}</VFTableCell>
                          <VFTableCell className="text-xs font-medium">{g.scheme_name}</VFTableCell>
                          <VFTableCell className="text-xs">{g.category}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs">{g.waiver_pct}%</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs font-bold">₹{Number(g.waiver_amount_inr || 0).toLocaleString('en-IN')}</VFTableCell>
                          <VFTableCell className="text-xs">{g.funding_agency}</VFTableCell>
                          <VFTableCell align="center">
                            <VFBadge variant={statusTone(g.status)} className="rounded-[3px]">{statusLabel(g.status)}</VFBadge>
                          </VFTableCell>
                        </VFTableRow>
                      ))}
                    </VFTableBody>
                  </VFTable>
                )}
              </VFCard>
            )}

            {activeReportTab === 'ledger' && (
            <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-hidden">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 px-0.5 flex items-center gap-1.5 shrink-0">
                <BookOpen className="h-3.5 w-3.5" />
                {t('Immutable Transaction Ledger', 'लेन-देन बहीखाता')}
              </h3>
          {ledgerQuery.isError ? (
            <VFCard bodyClassName="p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p role="alert" className="text-sm text-destructive">
                  {t('Could not load transaction ledger.', 'लेन-देन बहीखाता लोड नहीं हो सका।')}
                </p>
                <VFButton size="sm" variant="outline" className="rounded-[4px]" onClick={() => ledgerQuery.refetch()}>
                  {t('Retry', 'पुनः प्रयास')}
                </VFButton>
              </div>
            </VFCard>
          ) : ledgerQuery.isPending ? (
            <VFLoadingTable rows={6} cols={7} />
          ) : visibleLedger.length === 0 ? (
            <VFEmptyState
              icon={<BookOpen className="h-5 w-5" />}
              title={t('No ledger entries', 'कोई बहीखाता प्रविष्टि नहीं')}
              description={t(
                'Fee collections, receipt reversals, and late fine assessments appear here.',
                'शुल्क संग्रह, रसीद वापसी और विलंब शुल्क की प्रविष्टियाँ यहाँ दिखेंगी।',
              )}
            />
          ) : (
            <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
              <VFTable containerClassName="flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  {[
                    t('Date', 'दिनांक'),
                    t('Type', 'प्रकार'),
                    t('Invoice #', 'बिल क्र.'),
                    t('Student', 'विद्यार्थी'),
                    t('Receipt #', 'रसीद क्र.'),
                    t('Amount (₹)', 'राशि (₹)'),
                    t('Narration', 'विवरण'),
                    t('View', 'देखें'),
                  ].map((label) => (
                    <VFTableHeaderCell key={label}>{label}</VFTableHeaderCell>
                  ))}
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleLedger.map((tx) => (
                  <VFTableRow key={tx.id}>
                    <VFTableCell className="font-mono text-xs">{tx.created_at ? tx.created_at.slice(0, 10) : '—'}</VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={txnTypeTone(tx.transaction_type)} className="rounded-[3px]">
                        {txnTypeLabel(tx.transaction_type)}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell className="font-mono text-xs font-semibold">{tx.invoice_number}</VFTableCell>
                    <VFTableCell className="text-xs font-medium text-slate-950">{tx.student_name}</VFTableCell>
                    <VFTableCell className="font-mono text-xs">{tx.receipt_number || '—'}</VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs font-bold">₹{tx.amount_inr}</VFTableCell>
                    <VFTableCell maxWidth={260} truncate className="text-xs">{tx.narration}</VFTableCell>
                    <VFTableCell>
                      {tx.receipt ? (
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 rounded-[4px]"
                          isLoading={receiptLoading}
                          leftIcon={<Printer className="h-3 w-3" />}
                          onClick={() => openReceiptViewer(tx.receipt!)}
                        >
                          {t('Receipt', 'रसीद')}
                        </VFButton>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
            </div>
          )}
            </div>
            )}
          </div>
        )}

        {/* FEE ALLOCATION & DISCOUNTS */}
        {activeView === 'allocation' && (
          <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
            <VFCard
              className="shrink-0"
              title={t('Allocate Fee Structure to Class Invoices', 'शुल्क संरचना को कक्षा बिलों में आवंटित करें')}
              actions={
                <VFButton
                  size="sm"
                  variant="outline"
                  className="rounded-[4px]"
                  onClick={() => navigateFeeView('structure')}
                >
                  {t('Edit Fee Structures', 'शुल्क संरचनाएँ संपादित करें')}
                </VFButton>
              }
              bodyClassName="p-3"
            >
              {activeStructures.length === 0 ? (
                <p className="text-xs text-slate-600">
                  {t('No active fee structures yet. Create one in Fee Structure first.', 'अभी कोई सक्रिय शुल्क संरचना नहीं है। पहले शुल्क संरचना बनाएँ।')}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {activeStructures.map((st) => (
                    <div
                      key={st.id}
                      className="rounded-[4px] border border-border bg-white p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-950 truncate">{st.name || st.grade_class_label}</p>
                        <p className="text-[11px] font-mono text-slate-600 truncate">
                          {st.grade_class_name || st.grade_class_label} · ₹{st.period_gross_inr} ({translateFrequency(st.billing_frequency)})
                        </p>
                      </div>
                      <VFButton
                        size="sm"
                        className="shrink-0"
                        leftIcon={<FileSpreadsheet className="h-3 w-3" />}
                        onClick={() => openGenerateInvoicesDrawer(st)}
                      >
                        {t('Allocate', 'आवंटित')}
                      </VFButton>
                    </div>
                  ))}
                </div>
              )}
            </VFCard>

            <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-hidden">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 px-0.5 flex items-center gap-1.5 shrink-0">
                <Award className="h-3.5 w-3.5" />
                {t('Student Discounts, Concessions & Scholarships', 'छात्र छूट व छात्रवृत्तियाँ')}
              </h3>
          {scholarshipsQuery.isError ? (
            <VFCard bodyClassName="p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p role="alert" className="text-sm text-destructive">
                  {t('Could not load scholarships.', 'छात्रवृत्तियाँ लोड नहीं हो सकीं।')}
                </p>
                <VFButton size="sm" variant="outline" className="rounded-[4px]" onClick={() => scholarshipsQuery.refetch()}>
                  {t('Retry', 'पुनः प्रयास')}
                </VFButton>
              </div>
            </VFCard>
          ) : scholarshipsQuery.isPending ? (
            <VFLoadingTable rows={5} cols={6} />
          ) : visibleScholarships.length === 0 ? (
            <VFEmptyState
              icon={<Award className="h-5 w-5" />}
              title={t('No scholarship grants', 'कोई छात्रवृत्ति अनुदान नहीं')}
              description={t(
                'Active disbursed scholarships are automatically deducted during bulk invoice generation.',
                'सक्रिय वितरित छात्रवृत्तियाँ थोक बिल निर्माण के दौरान स्वतः घटाई जाती हैं।',
              )}
            />
          ) : (
            <VFTable containerClassName="flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  {[
                    t('Student', 'विद्यार्थी'),
                    t('Scheme', 'योजना'),
                    t('Category', 'श्रेणी'),
                    t('Waiver', 'छूट'),
                    t('Funding Agency', 'वित्तपोषण एजेंसी'),
                    t('Status', 'स्थिति'),
                  ].map((label) => (
                    <VFTableHeaderCell key={label}>{label}</VFTableHeaderCell>
                  ))}
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleScholarships.map((g) => (
                  <VFTableRow key={g.id}>
                    <VFTableCell>
                      {g.student_name} · <span className="font-mono">{g.admission_number}</span>
                    </VFTableCell>
                    <VFTableCell className="font-semibold">{g.scheme_name}</VFTableCell>
                    <VFTableCell>{g.category}</VFTableCell>
                    <VFTableCell className="font-mono">
                      ₹{g.waiver_amount_inr} ({g.waiver_pct}%)
                    </VFTableCell>
                    <VFTableCell>{g.funding_agency}</VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={statusTone(g.status)}>{statusLabel(g.status)}</VFBadge>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
            </div>
          </div>
        )}
      </div>

      {/* CREATE INVOICE DRAWER */}
      <VFDrawer
        isOpen={isCreateInvoiceOpen}
        onClose={() => {
          if (!confirmBusy) {
            setIsCreateInvoiceOpen(false);
            writeMutation.reset();
            setConfirmError(null);
          }
        }}
        title={t('New Invoice', 'नया बिल')}
        description={t(
          'Create a fee invoice for an enrolled student.',
          'नामांकित विद्यार्थी के लिए शुल्क बिल बनाएँ।',
        )}
        className="max-w-lg"
        bodyClassName="p-2.5 sm:p-3 space-y-2.5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              disabled={writeMutation.isPending || confirmBusy}
              onClick={() => {
                setIsCreateInvoiceOpen(false);
                writeMutation.reset();
                setConfirmError(null);
              }}
            >
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="submit"
              form="finance-create-invoice-form"
              variant="primary"
              size="sm"
              className="rounded-[4px] font-bold"
              isLoading={writeMutation.isPending}
              disabled={writeMutation.isPending || confirmBusy}
            >
              {t('Save', 'सहेजें')}
            </VFButton>
          </div>
        }
      >
        <form
          id="finance-create-invoice-form"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
          onSubmit={saveForm('invoices/')}
        >
          <VFInput
            label={t('Admission number', 'प्रवेश संख्या')}
            name="admission_number"
            list="vf-finance-admission-suggestions"
            placeholder={t('Search or type adm no.', 'प्रवेश क्र. खोजें या लिखें')}
            required
          />
          <datalist id="vf-finance-admission-suggestions">
            {Array.from(
              new Map(
                allInvoices
                  .filter((inv) => inv.admission_number)
                  .map((inv) => [inv.admission_number, inv.student_name || '']),
              ).entries(),
            ).map(([admNo, name]) => (
              <option key={admNo} value={admNo}>
                {name ? `${admNo} — ${name}` : admNo}
              </option>
            ))}
          </datalist>
          <VFInput label={t('Invoice number', 'बिल संख्या')} name="invoice_number" required />
          <VFInput
            label={t('Gross fee (₹)', 'कुल शुल्क (₹)')}
            name="gross_fee_inr"
            type="number"
            min={0.01}
            step={0.01}
            required
          />
          <VFInput
            label={t('Scholarship relief (₹)', 'छात्रवृत्ति छूट (₹)')}
            name="scholarship_relief_inr"
            type="number"
            min={0}
            step={0.01}
            defaultValue="0.00"
          />
          <VFInput
            label={t('Period label', 'अवधि लेबल')}
            name="period_label"
            placeholder={t('e.g. May 2026', 'जैसे: मई 2026')}
          />
          <VFInput label={t('Due date', 'देय तिथि')} name="due_date" type="date" />
          <VFSelect
            label={t('Payment plan', 'भुगतान योजना')}
            name="payment_plan"
            wrapperClassName="sm:col-span-2"
            defaultValue="Monthly Installments"
            options={[
              { label: t('Monthly Installments', 'मासिक किस्तें'), value: 'Monthly Installments' },
              { label: t('Quarterly', 'त्रैमासिक'), value: 'Quarterly' },
              { label: t('Term-wise', 'सत्रवार'), value: 'Term-wise' },
              { label: t('Annual', 'वार्षिक'), value: 'Annual' },
            ]}
          />
        </form>
        {activeError && (
          <p
            role="alert"
            className="text-xs font-medium text-destructive bg-rose-50 border border-rose-200 rounded-[4px] px-3 py-2"
          >
            {activeError}
          </p>
        )}
      </VFDrawer>

      {/* INVOICE DETAIL & COLLECTION DRAWER */}
      <VFDrawer
        isOpen={Boolean(currentInvoice)}
        onClose={() => {
          if (!confirmBusy) {
            setSelectedInvoiceId(null);
            setReversingId(null);
            writeMutation.reset();
            setConfirmError(null);
          }
        }}
        title={currentInvoice ? `${currentInvoice.invoice_number} · ${currentInvoice.student_name}` : ''}
        description={
          currentInvoice
            ? [
                currentInvoice.admission_number,
                currentInvoice.class_section_label,
                currentInvoice.period_label || translatePaymentPlan(currentInvoice.payment_plan),
                currentInvoice.due_date ? `${t('Due', 'देय')}: ${currentInvoice.due_date}` : '',
              ]
                .filter(Boolean)
                .join(' · ')
            : undefined
        }
        headerActions={
          currentInvoice ? (
            <div className="flex items-center gap-1.5">
              {currentInvoice.student && (
                <VFButton
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-xs rounded-[4px]"
                  rightIcon={<ExternalLink className="h-3 w-3" />}
                  onClick={() => {
                    const stuId = String(currentInvoice.student);
                    setSelectedInvoiceId(null);
                    void navigate({
                      to: '/students/$studentId',
                      params: { studentId: stuId },
                    });
                  }}
                >
                  {t('Profile', 'प्रोफ़ाइल')}
                </VFButton>
              )}
              <VFBadge variant={statusTone(currentInvoice.status)}>
                {statusLabel(currentInvoice.status)}
              </VFBadge>
            </div>
          ) : undefined
        }
        className="max-w-2xl"
        bodyClassName="p-2.5 sm:p-3 space-y-2.5"
        footerActions={
          <div className="flex items-center justify-between gap-2 w-full">
            <div>
              {currentInvoice && Number(currentInvoice.due_amount_inr) > 0 && (
                <VFButton
                  type="button"
                  variant="warning"
                  size="sm"
                  className="rounded-[4px]"
                  leftIcon={<AlertTriangle className="h-3.5 w-3.5" />}
                  onClick={() => openAssessFineDrawer(currentInvoice)}
                >
                  {t('Assess Late Fine', 'विलंब शुल्क लागू करें')}
                </VFButton>
              )}
            </div>
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              disabled={confirmBusy}
              onClick={() => {
                setSelectedInvoiceId(null);
                setReversingId(null);
                writeMutation.reset();
                setConfirmError(null);
              }}
            >
              {t('Close', 'बंद करें')}
            </VFButton>
          </div>
        }
      >
        {currentInvoice && (
          <div key={currentInvoice.id} className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 rounded-[4px] border border-border bg-muted/30 p-3">
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground">{t('Gross', 'कुल')}</p>
                <p className="text-sm font-bold text-foreground font-mono">₹{currentInvoice.gross_fee_inr}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground">{t('Relief', 'छूट')}</p>
                <p className="text-sm font-bold text-foreground font-mono">₹{currentInvoice.scholarship_relief_inr}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground">{t('Net', 'शुद्ध')}</p>
                <p className="text-sm font-bold text-foreground font-mono">₹{currentInvoice.net_assessed_fee_inr}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground">{t('Late Fine', 'विलंब शुल्क')}</p>
                <p className="text-sm font-bold text-amber-700 font-mono">₹{currentInvoice.late_fine_inr || '0.00'}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground">{t('Due', 'बकाया')}</p>
                <p className="text-sm font-bold text-foreground font-mono">₹{currentInvoice.due_amount_inr}</p>
              </div>
            </div>

            {activeError && (
              <p
                role="alert"
                className="text-xs font-medium text-destructive bg-rose-50 border border-rose-200 rounded-[4px] px-3 py-2"
              >
                {activeError}
              </p>
            )}
            {savedNotice && !activeError && (
              <p
                role="status"
                className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-[4px] px-3 py-2"
              >
                {savedNotice}
              </p>
            )}

            <div className="space-y-2">
              <h3 className="text-sm font-semibold">{t('Receipts', 'रसीदें')}</h3>
              {currentInvoice.receipts.length > 0 ? (
                <div className="space-y-2">
                  {currentInvoice.receipts.map((r) => (
                    <div
                      key={r.id ?? r.receipt_number}
                      className="border border-border rounded-[4px] p-3 text-sm space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span>
                          <span className="font-mono font-semibold">{r.receipt_number}</span> · ₹{r.amount_inr} ·{' '}
                          {translatePaymentMode(r.payment_mode)}
                          {r.period_label ? ` · ${r.period_label}` : ''}
                        </span>
                        <div className="flex items-center gap-2">
                          <VFBadge variant={statusTone(r.status)}>
                            {statusLabel(r.status)}
                          </VFBadge>
                          {r.id && (
                            <VFButton
                              size="sm"
                              variant="outline"
                              className="rounded-[4px]"
                              leftIcon={<Printer className="h-3 w-3" />}
                              onClick={() => openReceiptViewer(r.id)}
                            >
                              {t('Print', 'प्रिंट')}
                            </VFButton>
                          )}
                          {r.status === 'ISSUED' && r.id && (
                            <VFButton
                              size="sm"
                              variant="outline"
                              className="rounded-[4px]"
                              disabled={writeMutation.isPending || confirmBusy}
                              onClick={() => {
                                writeMutation.reset();
                                setConfirmError(null);
                                setSavedNotice(null);
                                setReversingId(reversingId === r.id ? null : r.id);
                              }}
                            >
                              {t('Reverse', 'वापस करें')}
                            </VFButton>
                          )}
                        </div>
                      </div>
                      {r.status === 'REVERSED' && r.reversal_reason && (
                        <p className="text-xs text-muted-foreground">
                          {t('Reason', 'कारण')}: {r.reversal_reason}
                        </p>
                      )}
                      {reversingId === r.id && (
                        <form
                          className="flex flex-col sm:flex-row gap-2 sm:items-end pt-1"
                          onSubmit={saveForm(`receipts/${r.id}/reverse/`)}
                        >
                          <div className="flex-1">
                            <VFInput
                              label={t('Reversal reason', 'वापसी का कारण')}
                              required
                              name="reason"
                              maxLength={255}
                              placeholder={t(
                                'e.g. Cheque/UPI dishonoured',
                                'जैसे: चेक/यूपीआई अस्वीकृत',
                              )}
                            />
                          </div>
                          <VFButton
                            type="submit"
                            size="sm"
                            variant="danger"
                            className="rounded-[4px] font-bold"
                            disabled={writeMutation.isPending || confirmBusy}
                          >
                            {t('Confirm reversal', 'वापसी की पुष्टि करें')}
                          </VFButton>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {t('No receipts recorded yet.', 'अभी तक कोई रसीद दर्ज नहीं है।')}
                </p>
              )}
            </div>

            {Number(currentInvoice.due_amount_inr) > 0 && (
              <div className="border border-border rounded-[4px] p-3.5 space-y-3 bg-card">
                <h3 className="text-sm font-semibold">{t('Record Payment', 'भुगतान दर्ज करें')}</h3>
                <form
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                  onSubmit={saveForm('collect/')}
                >
                  <VFInput label={t('Receipt number', 'रसीद संख्या')} name="receipt_number" required />
                  <VFInput
                    label={t('Payment (₹)', 'भुगतान (₹)')}
                    name="amount_inr"
                    type="number"
                    min={0.01}
                    max={currentInvoice.due_amount_inr}
                    step={0.01}
                    required
                  />
                  <VFSelect
                    label={t('Payment method', 'भुगतान विधि')}
                    name="payment_mode"
                    defaultValue="UPI / QR Code"
                    options={[
                      { label: t('UPI / QR Code', 'यूपीआई / क्यूआर कोड'), value: 'UPI / QR Code' },
                      { label: t('Cash', 'नकद'), value: 'Cash' },
                      { label: t('Cheque', 'चेक'), value: 'Cheque' },
                      { label: 'RTGS', value: 'RTGS' },
                      { label: 'NEFT', value: 'NEFT' },
                      { label: t('Demand Draft (DD)', 'डिमांड ड्राफ्ट (DD)'), value: 'Demand Draft (DD)' },
                      { label: t('Cheque / DD', 'चेक / डीडी'), value: 'Cheque / DD' },
                      { label: t('Card / POS', 'कार्ड / POS'), value: 'Card / POS' },
                    ]}
                  />
                  <VFInput
                    label={t('Period', 'अवधि')}
                    name="period_label"
                    defaultValue={currentInvoice.period_label || t('Installment Payment', 'किस्त भुगतान')}
                  />
                  <VFInput
                    label={t('Cheque / UTR / Ref No.', 'चेक / UTR / संदर्भ सं.')}
                    name="instrument_ref"
                    placeholder={t('Cheque no. or RTGS/NEFT UTR', 'चेक सं. या RTGS/NEFT UTR')}
                  />
                  <VFInput
                    label={t('Bank Name (for Cheque/RTGS)', 'बैंक का नाम')}
                    name="bank_name"
                    placeholder={t('e.g. SBI, HDFC', 'जैसे: SBI, HDFC')}
                  />
                  <div className="sm:col-span-2 flex justify-end pt-1">
                    <VFButton
                      type="submit"
                      size="sm"
                      variant="primary"
                      className="rounded-[4px] font-bold"
                      isLoading={writeMutation.isPending}
                      disabled={writeMutation.isPending || confirmBusy}
                    >
                      {t('Save', 'सहेजें')}
                    </VFButton>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}
      </VFDrawer>

      {/* ASSESS LATE FINE DRAWER */}
      <VFDrawer
        isOpen={Boolean(fineTargetInvoice)}
        onClose={() => {
          if (!confirmBusy) setFineTargetInvoice(null);
        }}
        title={t('Assess Late Fine', 'विलंब शुल्क लागू करें')}
        description={
          fineTargetInvoice
            ? `${fineTargetInvoice.invoice_number} · ${fineTargetInvoice.student_name}`
            : undefined
        }
        className="max-w-md"
        bodyClassName="p-2.5 sm:p-3 space-y-2.5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              disabled={confirmBusy}
              onClick={() => setFineTargetInvoice(null)}
            >
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="submit"
              form="finance-assess-fine-form"
              variant="warning"
              size="sm"
              className="rounded-[4px] font-bold"
              disabled={confirmBusy}
            >
              {t('Assess Fine', 'शुल्क लागू करें')}
            </VFButton>
          </div>
        }
      >
        {fineTargetInvoice && (
          <form id="finance-assess-fine-form" className="space-y-2" onSubmit={submitAssessFine}>
            <div className="rounded-[4px] border border-border bg-muted/30 p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t('Current Due', 'वर्तमान बकाया')}</span>
                <span className="font-mono font-bold">₹{fineTargetInvoice.due_amount_inr}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t('Existing Late Fine', 'पूर्व विलंब शुल्क')}</span>
                <span className="font-mono font-semibold">₹{fineTargetInvoice.late_fine_inr || '0.00'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t('Due Date', 'देय तिथि')}</span>
                <span className="font-mono">{fineTargetInvoice.due_date || t('Not set', 'निर्धारित नहीं')}</span>
              </div>
            </div>

            <VFInput
              label={t('Fine Amount (₹, optional if policy enabled)', 'विलंब शुल्क (₹, नीति सक्रिय होने पर वैकल्पिक)')}
              type="number"
              min={0.01}
              step={0.01}
              value={fineAmountInput}
              onChange={(e) => setFineAmountInput(e.target.value)}
              placeholder={t('Leave blank to apply structure policy', 'संरचना नीति लागू करने हेतु खाली छोड़ें')}
            />
            <VFInput
              label={t('Narration / Note', 'टिप्पणी / विवरण')}
              value={fineNarration}
              onChange={(e) => setFineNarration(e.target.value)}
              placeholder={t('e.g. Overdue fee penalty', 'जैसे: अतिदेय शुल्क दंड')}
            />
            <VFCheckbox
              label={t('Force overdue assessment (override grace period)', 'अनुग्रह अवधि के बाहर जबरन अतिदेय शुल्क लागू करें')}
              checked={fineForceOverdue}
              onChange={(e) => setFineForceOverdue(e.target.checked)}
            />
            {activeError && (
              <p
                role="alert"
                className="text-xs font-medium text-destructive bg-rose-50 border border-rose-200 rounded-[4px] px-3 py-2"
              >
                {activeError}
              </p>
            )}
          </form>
        )}
      </VFDrawer>

      {/* FEE STRUCTURE CREATE / EDIT DRAWER */}
      <VFDrawer
        isOpen={isStructureDrawerOpen}
        onClose={() => {
          if (!confirmBusy) {
            setIsStructureDrawerOpen(false);
            setEditingStructure(null);
          }
        }}
        title={
          editingStructure
            ? t('Edit Fee Structure', 'शुल्क संरचना संपादित करें')
            : t('New Fee Structure', 'नई शुल्क संरचना')
        }
        description={t(
          'Configure fee heads, billing cycle, and opt-in late fine rules.',
          'शुल्क मद, बिलिंग चक्र और वैकल्पिक विलंब शुल्क नियम कॉन्फ़िगर करें।',
        )}
        className="max-w-2xl"
        bodyClassName="p-2.5 sm:p-3 space-y-2.5"
        footerActions={
          <div className="flex items-center justify-between w-full">
            <div className="text-xs text-muted-foreground">
              {t('Annual Total', 'वार्षिक कुल')}: <span className="font-mono font-bold text-foreground">₹{liveStructureTotals.annual}</span>
              {' · '}
              {t('Per Cycle', 'प्रति चक्र')}: <span className="font-mono font-bold text-foreground">₹{liveStructureTotals.period}</span>
            </div>
            <div className="flex items-center gap-2">
              <VFButton
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                disabled={confirmBusy}
                onClick={() => {
                  setIsStructureDrawerOpen(false);
                  setEditingStructure(null);
                }}
              >
                {t('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                type="submit"
                form="finance-structure-form"
                variant="primary"
                size="sm"
                className="rounded-[4px] font-bold"
                disabled={confirmBusy}
              >
                {t('Save Fee Structure', 'शुल्क संरचना सहेजें')}
              </VFButton>
            </div>
          </div>
        }
      >
        <form id="finance-structure-form" className="space-y-2.5" onSubmit={submitStructureForm}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <VFInput
              label={t('Fee Structure Name', 'शुल्क संरचना का नाम')}
              value={structName}
              onChange={(e) => setStructName(e.target.value)}
              placeholder={t('e.g. Class 10 Fee Structure', 'जैसे: कक्षा 10 शुल्क संरचना')}
              required
            />
            <VFInput
              label={t('Fee Structure Code', 'शुल्क संरचना कोड')}
              value={structCode}
              onChange={(e) => setStructCode(e.target.value)}
              placeholder="FEE-CLS10-26"
            />
            <VFSelect
              label={t('Grade Class', 'कक्षा')}
              value={structGradeId}
              onChange={(e) => {
                const val = String(e.target.value);
                setStructGradeId(val);
                const found = classesQuery.data?.find((c) => c.id === val);
                if (found) setStructGradeLabel(found.name);
              }}
              options={[
                { label: t('Custom / Label only', 'कस्टम / केवल लेबल'), value: '' },
                ...(classesQuery.data ?? []).map((c) => ({
                  label: lang === 'hi' && c.hindi_name ? c.hindi_name : c.name,
                  value: c.id,
                })),
              ]}
            />
            <VFInput
              label={t('Class Label', 'कक्षा लेबल')}
              value={structGradeLabel}
              onChange={(e) => setStructGradeLabel(e.target.value)}
              required
            />
            <VFSelect
              label={t('Academic Session', 'शैक्षणिक सत्र')}
              value={structSessionId}
              onChange={(e) => setStructSessionId(String(e.target.value))}
              options={[
                { label: t('Default / Unspecified', 'डिफ़ॉल्ट / अनिर्दिष्ट'), value: '' },
                ...(sessionsQuery.data ?? []).map((s) => ({
                  label: s.name,
                  value: s.id,
                })),
              ]}
            />
            <div className="grid grid-cols-2 gap-2">
              <VFSelect
                label={t('Billing Cycle', 'बिलिंग चक्र')}
                value={structFrequency}
                onChange={(e) =>
                  setStructFrequency(e.target.value as FeeStructureRow['billing_frequency'])
                }
                options={[
                  { label: t('Monthly', 'मासिक'), value: 'monthly' },
                  { label: t('Quarterly', 'त्रैमासिक'), value: 'quarterly' },
                  { label: t('Term-wise', 'सत्रवार'), value: 'term' },
                  { label: t('Annual', 'वार्षिक'), value: 'annual' },
                ]}
              />
              <VFInput
                label={t('Due Day', 'देय दिन')}
                type="number"
                min={1}
                max={31}
                value={structDueDay}
                onChange={(e) => setStructDueDay(e.target.value)}
                required
              />
            </div>
            <VFSelect
              label={t('Charge Category', 'शुल्क श्रेणी')}
              value={structChargeCategory}
              onChange={(e) => setStructChargeCategory(String(e.target.value))}
              options={[
                { label: t('Tuition & Academic', 'शिक्षण व शैक्षणिक'), value: 'Tuition & Academic' },
                { label: t('Lab & Practical', 'प्रयोगशाला व प्रैक्टिकल'), value: 'Lab & Practical' },
                { label: t('Transport & Fleet', 'परिवहन शुल्क'), value: 'Transport & Fleet' },
                { label: t('Hostel & Mess', 'हॉस्टल व मेस'), value: 'Hostel & Mess' },
                { label: t('Exam & Miscellaneous', 'परीक्षा व अन्य शुल्क'), value: 'Exam & Miscellaneous' },
              ]}
            />
            <div className="grid grid-cols-2 gap-2">
              <VFSelect
                label={t('GST Applicability', 'GST लागू')}
                value={structGstMode}
                onChange={(e) => setStructGstMode(e.target.value as 'exempt' | 'exclusive' | 'inclusive')}
                options={[
                  { label: t('Exempt (0%)', 'कर मुक्त (0%)'), value: 'exempt' },
                  { label: t('Exclusive (+GST)', 'अतिरिक्त (+GST)'), value: 'exclusive' },
                  { label: t('Inclusive of GST', 'GST सहित'), value: 'inclusive' },
                ]}
              />
              <VFSelect
                label={t('GST Rate (%)', 'GST दर (%)')}
                value={structGstRate}
                disabled={structGstMode === 'exempt'}
                onChange={(e) => setStructGstRate(String(e.target.value))}
                options={[
                  { label: '0%', value: '0' },
                  { label: '5%', value: '5' },
                  { label: '12%', value: '12' },
                  { label: '18%', value: '18' },
                ]}
              />
            </div>
          </div>

          <div className="border border-border rounded-[4px] p-3 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {t('Standard Fee Heads (Annual ₹)', 'मानक शुल्क मद (वार्षिक ₹)')}
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <VFInput
                label={t('Tuition', 'शिक्षण शुल्क')}
                type="number"
                min={0}
                step={0.01}
                value={structTuition}
                onChange={(e) => setStructTuition(e.target.value)}
              />
              <VFInput
                label={t('Lab & Tech', 'प्रयोगशाला')}
                type="number"
                min={0}
                step={0.01}
                value={structLab}
                onChange={(e) => setStructLab(e.target.value)}
              />
              <VFInput
                label={t('Transport', 'परिवहन')}
                type="number"
                min={0}
                step={0.01}
                value={structTransport}
                onChange={(e) => setStructTransport(e.target.value)}
              />
              <VFInput
                label={t('Library', 'पुस्तकालय')}
                type="number"
                min={0}
                step={0.01}
                value={structLibrary}
                onChange={(e) => setStructLibrary(e.target.value)}
              />
            </div>
          </div>

          <div className="border border-border rounded-[4px] p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {t('Custom Fee Heads', 'अतिरिक्त शुल्क मद')}
              </h4>
              <VFButton
                type="button"
                size="sm"
                variant="outline"
                className="rounded-[4px]"
                leftIcon={<Plus className="h-3 w-3" />}
                onClick={() =>
                  setStructCustomHeads((prev) => [...prev, { code: '', label: '', amount_inr: '0.00' }])
                }
              >
                {t('Add Head', 'मद जोड़ें')}
              </VFButton>
            </div>
            {structCustomHeads.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t('No custom heads added.', 'कोई अतिरिक्त शुल्क मद नहीं जोड़ा गया।')}
              </p>
            ) : (
              <div className="space-y-2">
                {structCustomHeads.map((head, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                    <div className="col-span-3">
                      <VFInput
                        label={idx === 0 ? t('Code', 'कोड') : undefined}
                        placeholder="EXAM"
                        value={head.code}
                        onChange={(e) =>
                          setStructCustomHeads((prev) =>
                            prev.map((h, i) => (i === idx ? { ...h, code: e.target.value } : h)),
                          )
                        }
                      />
                    </div>
                    <div className="col-span-5">
                      <VFInput
                        label={idx === 0 ? t('Label', 'नाम') : undefined}
                        placeholder={t('Exam Fee', 'परीक्षा शुल्क')}
                        value={head.label}
                        onChange={(e) =>
                          setStructCustomHeads((prev) =>
                            prev.map((h, i) => (i === idx ? { ...h, label: e.target.value } : h)),
                          )
                        }
                      />
                    </div>
                    <div className="col-span-3">
                      <VFInput
                        label={idx === 0 ? t('Amount (₹)', 'राशि (₹)') : undefined}
                        type="number"
                        min={0}
                        step={0.01}
                        value={head.amount_inr}
                        onChange={(e) =>
                          setStructCustomHeads((prev) =>
                            prev.map((h, i) => (i === idx ? { ...h, amount_inr: e.target.value } : h)),
                          )
                        }
                      />
                    </div>
                    <div className="col-span-1 flex justify-end pb-0.5">
                      <VFButton
                        type="button"
                        size="sm"
                        variant="danger"
                        className="rounded-[4px] px-2"
                        aria-label={t('Remove head', 'मद हटाएँ')}
                        onClick={() =>
                          setStructCustomHeads((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </VFButton>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border border-border rounded-[4px] p-3 space-y-3">
            <VFCheckbox
              label={t('Enable opt-in late fine policy', 'वैकल्पिक विलंब शुल्क नीति सक्रिय करें')}
              checked={structLateFineEnabled}
              onChange={(e) => setStructLateFineEnabled(e.target.checked)}
            />
            {structLateFineEnabled && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <VFInput
                  label={t('Grace Days', 'अनुग्रह दिवस')}
                  type="number"
                  min={0}
                  value={structGraceDays}
                  onChange={(e) => setStructGraceDays(e.target.value)}
                />
                <VFSelect
                  label={t('Fine Type', 'दंड प्रकार')}
                  value={structFineType}
                  onChange={(e) => setStructFineType(e.target.value as 'flat' | 'daily')}
                  options={[
                    { label: t('Flat', 'निश्चित'), value: 'flat' },
                    { label: t('Daily', 'दैनिक'), value: 'daily' },
                  ]}
                />
                <VFInput
                  label={t('Fine Amount (₹)', 'शुल्क राशि (₹)')}
                  type="number"
                  min={0}
                  step={0.01}
                  value={structFineAmount}
                  onChange={(e) => setStructFineAmount(e.target.value)}
                />
                <VFInput
                  label={t('Max Cap (₹)', 'अधिकतम सीमा (₹)')}
                  type="number"
                  min={0}
                  step={0.01}
                  value={structFineCap}
                  onChange={(e) => setStructFineCap(e.target.value)}
                />
              </div>
            )}
          </div>

          {activeError && (
            <p
              role="alert"
              className="text-xs font-medium text-destructive bg-rose-50 border border-rose-200 rounded-[4px] px-3 py-2"
            >
              {activeError}
            </p>
          )}
        </form>
      </VFDrawer>

      {/* GENERATE INVOICES FROM STRUCTURE DRAWER */}
      <VFDrawer
        isOpen={Boolean(generateTargetStructure)}
        onClose={() => {
          if (!confirmBusy) setGenerateTargetStructure(null);
        }}
        title={t('Generate Class Invoices', 'कक्षा बिल बनाएँ')}
        description={
          generateTargetStructure
            ? `${generateTargetStructure.name || generateTargetStructure.grade_class_label} · ₹${generateTargetStructure.period_gross_inr}`
            : undefined
        }
        className="max-w-md"
        bodyClassName="p-2.5 sm:p-3 space-y-2.5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              disabled={confirmBusy}
              onClick={() => setGenerateTargetStructure(null)}
            >
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="submit"
              form="finance-generate-invoices-form"
              variant="primary"
              size="sm"
              className="rounded-[4px] font-bold"
              disabled={confirmBusy}
            >
              {t('Generate Invoices', 'बिल बनाएँ')}
            </VFButton>
          </div>
        }
      >
        <form id="finance-generate-invoices-form" className="space-y-2" onSubmit={submitGenerateInvoices}>
          <VFInput
            label={t('Period Label', 'अवधि लेबल')}
            value={genPeriodLabel}
            onChange={(e) => setGenPeriodLabel(e.target.value)}
            required
          />
          <VFInput
            label={t('Due Date', 'देय तिथि')}
            type="date"
            value={genDueDate}
            onChange={(e) => setGenDueDate(e.target.value)}
          />
          <VFSelect
            label={t('Academic Session', 'शैक्षणिक सत्र')}
            value={genSessionId}
            onChange={(e) => setGenSessionId(String(e.target.value))}
            options={[
              { label: t('Fee Structure Default / Current', 'शुल्क संरचना डिफ़ॉल्ट / वर्तमान'), value: '' },
              ...(sessionsQuery.data ?? []).map((s) => ({
                label: s.name,
                value: s.id,
              })),
            ]}
          />
          <p className="text-xs text-muted-foreground">
            {t(
              'Active scholarship grants are automatically applied. Duplicate invoices for the same student and period are skipped safely.',
              'सक्रिय छात्रवृत्ति अनुदान स्वतः घटाए जाएंगे। एक ही विद्यार्थी व अवधि के डुप्लिकेट बिल सुरक्षित रूप से छोड़े जाएंगे।',
            )}
          </p>
          {activeError && (
            <p
              role="alert"
              className="text-xs font-medium text-destructive bg-rose-50 border border-rose-200 rounded-[4px] px-3 py-2"
            >
              {activeError}
            </p>
          )}
        </form>
      </VFDrawer>

      {/* NEW SCHOLARSHIP GRANT DRAWER */}
      <VFDrawer
        isOpen={isScholarshipDrawerOpen}
        onClose={() => {
          if (!confirmBusy) {
            setIsScholarshipDrawerOpen(false);
            writeMutation.reset();
            setConfirmError(null);
          }
        }}
        title={t('New Scholarship Grant', 'नया छात्रवृत्ति अनुदान')}
        description={t(
          'Assign a fee waiver grant to an enrolled student.',
          'नामांकित विद्यार्थी को शुल्क छूट अनुदान आवंटित करें।',
        )}
        className="max-w-lg"
        bodyClassName="p-2.5 sm:p-3 space-y-2.5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              disabled={writeMutation.isPending || confirmBusy}
              onClick={() => {
                setIsScholarshipDrawerOpen(false);
                writeMutation.reset();
                setConfirmError(null);
              }}
            >
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="submit"
              form="finance-create-scholarship-form"
              variant="primary"
              size="sm"
              className="rounded-[4px] font-bold"
              isLoading={writeMutation.isPending}
              disabled={writeMutation.isPending || confirmBusy}
            >
              {t('Save', 'सहेजें')}
            </VFButton>
          </div>
        }
      >
        <form
          id="finance-create-scholarship-form"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
          onSubmit={saveForm('scholarships/')}
        >
          <VFInput
            label={t('Admission number', 'प्रवेश संख्या')}
            name="admission_number"
            list="vf-finance-scholarship-adm-suggestions"
            placeholder={t('Search or type adm no.', 'प्रवेश क्र. खोजें या लिखें')}
            required
          />
          <datalist id="vf-finance-scholarship-adm-suggestions">
            {Array.from(
              new Map(
                allInvoices
                  .filter((inv) => inv.admission_number)
                  .map((inv) => [inv.admission_number, inv.student_name || '']),
              ).entries(),
            ).map(([admNo, name]) => (
              <option key={admNo} value={admNo}>
                {name ? `${admNo} — ${name}` : admNo}
              </option>
            ))}
          </datalist>
          <VFInput label={t('Scheme name', 'योजना का नाम')} name="scheme_name" required />
          <VFInput
            label={t('Category', 'श्रेणी')}
            name="category"
            defaultValue="Academic Merit"
          />
          <VFInput
            label={t('Funding agency', 'वित्तपोषण एजेंसी')}
            name="funding_agency"
            defaultValue="AdarshFlow Foundation Trust"
          />
          <VFInput
            label={t('Waiver (%)', 'छूट (%)')}
            name="waiver_pct"
            type="number"
            min={0}
            max={100}
            defaultValue="50"
          />
          <VFInput
            label={t('Annual waiver amount (₹)', 'वार्षिक छूट राशि (₹)')}
            name="waiver_amount_inr"
            type="number"
            min={0}
            step={0.01}
            defaultValue="0.00"
          />
          <VFInput label={t('Sanction ref', 'स्वीकृति संदर्भ')} name="sanction_ref" />
          <VFSelect
            label={t('Status', 'स्थिति')}
            name="status"
            defaultValue="Active Disbursed"
            options={[
              { label: t('Active Disbursed', 'सक्रिय वितरित'), value: 'Active Disbursed' },
              { label: t('Pending', 'लंबित'), value: 'Pending' },
            ]}
          />
        </form>
        {activeError && (
          <p
            role="alert"
            className="text-xs font-medium text-destructive bg-rose-50 border border-rose-200 rounded-[4px] px-3 py-2"
          >
            {activeError}
          </p>
        )}
      </VFDrawer>

      {/* PRINTABLE RECEIPT VIEWER DRAWER */}
      <VFDrawer
        isOpen={Boolean(printableReceipt)}
        onClose={() => setPrintableReceipt(null)}
        title={
          printableReceipt
            ? `${t('Receipt', 'रसीद')} · ${printableReceipt.receipt.receipt_number}`
            : ''
        }
        description={printableReceipt?.school.name}
        className="max-w-lg"
        bodyClassName="p-2.5 sm:p-3 space-y-2.5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              leftIcon={<Printer className="h-3.5 w-3.5" />}
              onClick={() => window.print()}
            >
              {t('Print Receipt', 'रसीद प्रिंट करें')}
            </VFButton>
            <VFButton
              type="button"
              variant="primary"
              size="sm"
              className="rounded-[4px]"
              onClick={() => setPrintableReceipt(null)}
            >
              {t('Close', 'बंद करें')}
            </VFButton>
          </div>
        }
      >
        {printableReceipt && (
          <div className="border border-border rounded-[4px] p-4 space-y-3 bg-white">
            <div className="border-b border-border pb-3 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-foreground">{printableReceipt.school.name}</h3>
                <p className="text-xs text-muted-foreground">
                  {printableReceipt.school.city}
                  {printableReceipt.branch ? ` · ${printableReceipt.branch.name}` : ''}
                </p>
              </div>
              <VFBadge variant={statusTone(printableReceipt.receipt.status)}>
                {statusLabel(printableReceipt.receipt.status)}
              </VFBadge>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-muted-foreground">{t('Receipt No', 'रसीद संख्या')}:</span>
                <p className="font-mono font-bold">{printableReceipt.receipt.receipt_number}</p>
              </div>
              <div>
                <span className="text-muted-foreground">{t('Invoice No', 'बिल संख्या')}:</span>
                <p className="font-mono font-bold">{printableReceipt.invoice.invoice_number}</p>
              </div>
              <div>
                <span className="text-muted-foreground">{t('Student', 'विद्यार्थी')}:</span>
                <p className="font-semibold">
                  {printableReceipt.receipt.student_name} ({printableReceipt.receipt.admission_number})
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">{t('Class', 'कक्षा')}:</span>
                <p className="font-semibold">{printableReceipt.invoice.class_section_label}</p>
              </div>
              <div>
                <span className="text-muted-foreground">{t('Payment Mode', 'भुगतान माध्यम')}:</span>
                <p className="font-semibold">{translatePaymentMode(printableReceipt.receipt.payment_mode)}</p>
              </div>
              <div>
                <span className="text-muted-foreground">{t('Period', 'अवधि')}:</span>
                <p className="font-semibold">{printableReceipt.receipt.period_label}</p>
              </div>
              <div>
                <span className="text-muted-foreground">{t('Paid Amount', 'भुगतान राशि')}:</span>
                <p className="font-mono font-black text-emerald-700 text-sm">
                  ₹{printableReceipt.receipt.amount_inr}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">{t('Remaining Due', 'शेष बकाया')}:</span>
                <p className="font-mono font-bold">₹{printableReceipt.invoice.due_amount_inr}</p>
              </div>
            </div>
            {printableReceipt.receipt.reversal_reason && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-[4px] p-2">
                {t('Reversal Reason', 'वापसी का कारण')}: {printableReceipt.receipt.reversal_reason}
              </p>
            )}
          </div>
        )}
      </VFDrawer>

      {/* CONFIRMATION DIALOG */}
      <VFConfirmDialog
        isOpen={Boolean(pendingAction)}
        onClose={() => {
          if (!confirmBusy) setPendingAction(null);
        }}
        title={pendingAction?.title || ''}
        description={pendingAction?.description || ''}
        confirmLabel={pendingAction?.confirmText || t('Confirm', 'पुष्टि करें')}
        cancelLabel={t('Cancel', 'रद्द करें')}
        variant={pendingAction?.variant || 'primary'}
        isLoading={confirmBusy}
        onConfirm={async () => {
          if (!pendingAction) return;
          setConfirmError(null);
          setConfirmBusy(true);
          try {
            await pendingAction.run();
            setPendingAction(null);
          } catch (err) {
            setPendingAction(null);
            setConfirmError(formatError(err));
          } finally {
            setConfirmBusy(false);
          }
        }}
      />
    </VFPageContainer>
  );
}
