import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  AlertTriangle,
  Archive,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  IndianRupee,
  Layers,
  Pencil,
  Plus,
  Printer,
  Receipt as ReceiptIcon,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { ApiError, apiClient, extractApiList } from '@vidyafloww/api';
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
} from '@vidyafloww/ui';
import { FeesOverviewView, type FeeView } from '../components/finance/FeesOverviewView';
import { printHtmlViaIframe } from '../components/profile/types';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';

type Student = {
  id: string;
  admission_number: string;
  full_name: string;
  class_section_label: string;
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
  code: string;
  label: string;
  amount_inr: string;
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
  const branch = useGlobalStore((s) => s.activeBranchId);

  const scopeKey = [scope?.tenant_id, scope?.school_id, scope?.id, branch];
  const invoicesKey = [BASE, 'invoices', ...scopeKey];
  const structuresKey = [BASE, 'structures', ...scopeKey];
  const ledgerKey = [BASE, 'ledger', ...scopeKey];
  const scholarshipsKey = [BASE, 'scholarships', ...scopeKey];

  const [localView, setLocalView] = useState<FeeView>('overview');
  const activeView: FeeView = controlledView ?? localView;
  const [search, setSearch] = useState('');
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const navigateFeeView = (view: FeeView) => {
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
  const [includeArchivedStructures, setIncludeArchivedStructures] = useState(false);
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<string>('ALL');

  // Drawers & selected items
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [isCreateInvoiceOpen, setIsCreateInvoiceOpen] = useState(false);

  // Support direct task shortcuts `/finance?action=collect` and `/finance?view=collection&adm=...`
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('action') === 'collect') {
      navigateFeeView('collection');
      setIsCreateInvoiceOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    enabled: Boolean(scope?.school_id),
    queryFn: async ({ signal }) =>
      extractApiList<InvoiceRow>(await apiClient.get(`${BASE}invoices/`, { signal })),
  });

  const structuresQuery = useQuery({
    queryKey: [...structuresKey, includeArchivedStructures],
    gcTime: 0,
    enabled: Boolean(scope?.school_id),
    queryFn: async ({ signal }) =>
      extractApiList<FeeStructureRow>(
        await apiClient.get(`${BASE}structures/`, {
          params: includeArchivedStructures ? { include_archived: 'true' } : undefined,
          signal,
        }),
      ),
  });

  const ledgerQuery = useQuery({
    queryKey: ledgerKey,
    gcTime: 0,
    enabled: Boolean(scope?.school_id) && activeView === 'reports',
    queryFn: async ({ signal }) =>
      extractApiList<LedgerRow>(await apiClient.get(`${BASE}ledger/`, { signal })),
  });

  const scholarshipsQuery = useQuery({
    queryKey: scholarshipsKey,
    gcTime: 0,
    enabled: Boolean(scope?.school_id) && (activeView === 'overview' || activeView === 'allocation' || activeView === 'reports'),
    queryFn: async ({ signal }) =>
      extractApiList<ScholarshipRow>(await apiClient.get(`${BASE}scholarships/`, { signal })),
  });

  const classesQuery = useQuery({
    queryKey: ['/api/v1/academics/classes/', ...scopeKey],
    gcTime: 60_000,
    enabled: Boolean(scope?.school_id),
    queryFn: async ({ signal }) =>
      extractApiList<GradeClassItem>(await apiClient.get('/api/v1/academics/classes/', { signal })),
  });

  const sessionsQuery = useQuery({
    queryKey: ['/api/v1/academics/sessions/', ...scopeKey],
    gcTime: 60_000,
    enabled: Boolean(scope?.school_id),
    queryFn: async ({ signal }) =>
      extractApiList<AcademicSessionItem>(await apiClient.get('/api/v1/academics/sessions/', { signal })),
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
      setSavedNotice(t('CSV exported.', 'सीएसवी निर्यात किया गया।'));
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
            await apiClient.post(`${BASE}collect/`, {
              invoice_id: currentInvoice.id,
              receipt_number: receiptNo,
              amount_inr: amount.toFixed(2),
              payment_mode: fields.payment_mode || 'UPI / QR Code',
              period_label: refParts.join(' · '),
              idempotency_key: `payment:${currentInvoice.id}:${receiptNo}`,
            });
            form.reset();
            await invalidateAllFinance();
            setSavedNotice(t('Payment recorded.', 'भुगतान दर्ज किया गया।'));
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

  const openStructureDrawer = (existing: FeeStructureRow | null) => {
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
      setStructName('');
      setStructCode('');
      setStructGradeId(firstClass?.id ?? '');
      setStructGradeLabel(firstClass?.name ?? 'Class 10');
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
      .filter((h) => h.code.trim() || h.label.trim())
      .map((h) => ({
        code: h.code.trim(),
        label: h.label.trim(),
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
      confirmText: editingStructure ? t('Update Structure', 'संरचना अपडेट करें') : t('Create Structure', 'संरचना बनाएँ'),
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
        trimmedAmt ? `₹${Number(trimmedAmt).toFixed(2)}` : t('Per structure policy', 'संरचना नीति के अनुसार'),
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
      row.class_section_label,
      row.period_label,
    ]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  });

  // Auto-open the matching unpaid invoice drawer when navigating from Student Profile / Global Search
  useEffect(() => {
    if (!initialAutoOpenInvoice || !initialSearch || didAutoOpenAdm) return;
    if (invoicesQuery.isPending || visibleInvoices.length === 0) return;
    const unpaid = visibleInvoices.find((inv) => Number(inv.due_amount_inr || 0) > 0);
    setSelectedInvoiceId((unpaid ?? visibleInvoices[0]).id);
    setDidAutoOpenAdm(true);
  }, [initialAutoOpenInvoice, initialSearch, didAutoOpenAdm, invoicesQuery.isPending, visibleInvoices]);

  const visibleStructures = (structuresQuery.data ?? []).filter((s) => {
    if (!search.trim()) return true;
    return [s.name, s.structure_code, s.grade_class_label, s.grade_class_name ?? '']
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  });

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
          invoice_id: inv.id,
        }))
      )
      .sort((a, b) => String(b.paid_at || '').localeCompare(String(a.paid_at || '')));
  }, [allInvoices]);

  const visibleReceipts = allReceipts.filter((rec) => {
    if (refundStatusFilter !== 'ALL' && rec.status !== refundStatusFilter) return false;
    if (!search.trim()) return true;
    return [rec.receipt_number, rec.invoice_number, rec.student_name, rec.admission_number, rec.payment_mode, rec.reversal_reason]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  });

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

  if (activeView === 'overview') {
    return (
      <VFPageContainer className="overflow-hidden">
        <FeesOverviewView
          invoices={allInvoices}
          structuresCount={(structuresQuery.data ?? []).length}
          discountsCount={(scholarshipsQuery.data ?? []).length}
          isLoading={invoicesQuery.isLoading}
          onNavigateView={navigateFeeView}
          onOpenInvoice={(invoiceId) => {
            setSelectedInvoiceId(invoiceId);
            setReversingId(null);
            navigateFeeView('collection');
          }}
        />
      </VFPageContainer>
    );
  }

  return (
    <VFPageContainer className="overflow-hidden">
      <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-y-auto no-scrollbar">
        {/* KPI Summary Strip */}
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
                : overdueCount > 0
                ? t(`Outstanding (${overdueCount} overdue)`, `बकाया (${overdueCount} अतिदेय)`)
                : t('Outstanding Due', 'बकाया राशि')
            }
            value={
              activeView === 'refunds'
                ? `₹${totalRefunded.toLocaleString('en-IN')}`
                : `₹${totalDue.toLocaleString('en-IN')}`
            }
            icon={activeView === 'refunds' ? <RotateCcw className="h-[18px] w-[18px]" /> : <Clock className="h-[18px] w-[18px]" />}
            accentColor={activeView === 'refunds' ? 'rose' : 'amber'}
            isLoading={invoicesQuery.isLoading}
          />
          <VFStatCard
            title={
              activeView === 'allocation'
                ? t('Discounts / Grants', 'छूट / छात्रवृत्तियाँ')
                : activeView === 'structure'
                ? t('Active Structures', 'सक्रिय संरचनाएँ')
                : t('Cleared Invoices', 'चुकता बिल')
            }
            value={
              activeView === 'allocation'
                ? String((scholarshipsQuery.data ?? []).length)
                : activeView === 'structure'
                ? String(activeStructures.length)
                : `${clearedCount} / ${allInvoices.length}`
            }
            icon={
              activeView === 'allocation' ? (
                <Award className="h-[18px] w-[18px]" />
              ) : activeView === 'structure' ? (
                <Layers className="h-[18px] w-[18px]" />
              ) : (
                <ReceiptIcon className="h-[18px] w-[18px]" />
              )
            }
            accentColor="purple"
            isLoading={invoicesQuery.isLoading}
          />
        </div>

        {/* Filter & Action Toolbar */}
        <VFPageToolbar>
          <VFSearchBar
            size="sm"
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            placeholder={
              activeView === 'structure'
                ? t('Search structure name, code or class', 'संरचना का नाम, कोड या कक्षा खोजें')
                : activeView === 'reports'
                  ? t('Search invoice, student, receipt or narration', 'बिल, विद्यार्थी, रसीद या विवरण खोजें')
                  : activeView === 'allocation'
                    ? t('Search student, scheme or agency', 'विद्यार्थी, योजना या एजेंसी खोजें')
                    : activeView === 'refunds'
                      ? t('Search receipt, invoice or student...', 'रसीद, बिल या विद्यार्थी खोजें...')
                      : t('Search invoice, student, admission number or period', 'बिल, विद्यार्थी, प्रवेश संख्या या अवधि खोजें')
            }
            showShortcut={false}
            className="w-full sm:w-72"
          />

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeView === 'collection' && (
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'ALL', label: t('All', 'सभी') },
                    { id: 'Pending', label: t('Pending', 'बकाया') },
                    { id: 'Overdue', label: t('Overdue', 'अतिदेय') },
                    { id: 'Cleared', label: t('Cleared', 'चुकता') },
                  ] as const
                ).map((item) => (
                  <VFButton
                    key={item.id}
                    size="sm"
                    variant={invoiceStatusFilter === item.id ? 'primary' : 'outline'}
                    className="h-8 rounded-[4px]"
                    onClick={() => setInvoiceStatusFilter(item.id)}
                  >
                    {item.label}
                  </VFButton>
                ))}
              </div>
            )}

            {activeView === 'refunds' && (
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'ALL', label: t('All', 'सभी') },
                    { id: 'ISSUED', label: t('Issued', 'जारी') },
                    { id: 'REVERSED', label: t('Refunded', 'रिफ़ंड') },
                  ] as const
                ).map((item) => (
                  <VFButton
                    key={item.id}
                    size="sm"
                    variant={refundStatusFilter === item.id ? 'primary' : 'outline'}
                    className="h-8 rounded-[4px]"
                    onClick={() => setRefundStatusFilter(item.id)}
                  >
                    {item.label}
                  </VFButton>
                ))}
              </div>
            )}

            {activeView === 'structure' && (
              <VFCheckbox
                label={t('Show archived', 'संग्रहीत दिखाएँ')}
                checked={includeArchivedStructures}
                onChange={(e) => setIncludeArchivedStructures(e.target.checked)}
              />
            )}

            {activeView === 'reports' && (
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

            {activeView === 'collection' && (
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
              </>
            )}

            {activeView === 'structure' && (
              <VFButton
                variant="primary"
                size="sm"
                className="h-8 rounded-[4px] font-bold"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => openStructureDrawer(null)}
              >
                {t('New Structure', 'नई संरचना')}
              </VFButton>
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

        {!isCreateInvoiceOpen && !currentInvoice && !isStructureDrawerOpen && !fineTargetInvoice && !isScholarshipDrawerOpen && activeError && (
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

        {/* FEE COLLECTION (Invoices & Overdue) */}
        {activeView === 'collection' && (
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
            <VFTable maxHeight="calc(100vh - 340px)">
              <VFTableHead>
                <VFTableRow>
                  {[
                    t('Invoice', 'बिल'),
                    t('Student', 'विद्यार्थी'),
                    t('Period / Due Date', 'अवधि / देय तिथि'),
                    t('Net (₹)', 'शुद्ध (₹)'),
                    t('Fine (₹)', 'विलंब शुल्क (₹)'),
                    t('Paid (₹)', 'भुगतान (₹)'),
                    t('Due (₹)', 'बकाया (₹)'),
                    t('Status', 'स्थिति'),
                    t('Actions', 'कार्रवाई'),
                  ].map((label) => (
                    <VFTableHeaderCell key={label}>{label}</VFTableHeaderCell>
                  ))}
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleInvoices.map((r) => (
                  <VFTableRow key={r.id}>
                    <VFTableCell className="font-mono font-semibold">{r.invoice_number}</VFTableCell>
                    <VFTableCell>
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
                          className="text-left group cursor-pointer"
                        >
                          <span className="font-semibold text-primary group-hover:underline">
                            {r.student_name}
                          </span>
                          <span className="text-slate-600">
                            {' '}· {r.admission_number}
                            {r.class_section_label ? ` (${r.class_section_label})` : ''}
                          </span>
                        </button>
                      ) : (
                        <>
                          {r.student_name} · {r.admission_number}
                          {r.class_section_label ? ` (${r.class_section_label})` : ''}
                        </>
                      )}
                    </VFTableCell>
                    <VFTableCell>
                      <span>{r.period_label || translatePaymentPlan(r.payment_plan)}</span>
                      {r.due_date && (
                        <span className="block text-[11px] text-muted-foreground font-mono">
                          {r.due_date}
                        </span>
                      )}
                    </VFTableCell>
                    <VFTableCell className="font-mono">{r.net_assessed_fee_inr}</VFTableCell>
                    <VFTableCell className="font-mono">{r.late_fine_inr || '0.00'}</VFTableCell>
                    <VFTableCell className="font-mono">{r.paid_amount_inr}</VFTableCell>
                    <VFTableCell className="font-mono font-bold">{r.due_amount_inr}</VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={statusTone(r.status)}>
                        {statusLabel(r.status)}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell>
                      <div className="flex items-center gap-1.5">
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="rounded-[4px]"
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
                            className="rounded-[4px]"
                            leftIcon={<AlertTriangle className="h-3 w-3" />}
                            onClick={() => openAssessFineDrawer(r)}
                          >
                            {t('Late Fine', 'विलंब शुल्क')}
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
            <VFTable maxHeight="calc(100vh - 300px)">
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

        {/* FEE STRUCTURE */}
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
            <VFLoadingTable rows={5} cols={7} />
          ) : visibleStructures.length === 0 ? (
            <VFEmptyState
              icon={<Layers className="h-5 w-5" />}
              title={t('No fee structures', 'कोई शुल्क संरचना नहीं')}
              description={t(
                'Create a configurable fee structure to generate class-wise invoices.',
                'कक्षावार बिल बनाने के लिए एक शुल्क संरचना बनाएँ।',
              )}
            />
          ) : (
            <VFTable maxHeight="calc(100vh - 340px)">
              <VFTableHead>
                <VFTableRow>
                  {[
                    t('Structure', 'संरचना'),
                    t('Class', 'कक्षा'),
                    t('Frequency', 'आवृत्ति'),
                    t('Annual Total (₹)', 'वार्षिक कुल (₹)'),
                    t('Period Charge (₹)', 'अवधि शुल्क (₹)'),
                    t('Late Fine Policy', 'विलंब शुल्क नीति'),
                    t('Status', 'स्थिति'),
                    t('Actions', 'कार्रवाई'),
                  ].map((label) => (
                    <VFTableHeaderCell key={label}>{label}</VFTableHeaderCell>
                  ))}
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleStructures.map((s) => (
                  <VFTableRow key={s.id}>
                    <VFTableCell>
                      <div className="font-semibold text-foreground">{s.name || s.grade_class_label}</div>
                      {s.structure_code && (
                        <div className="text-[11px] font-mono text-muted-foreground">{s.structure_code}</div>
                      )}
                    </VFTableCell>
                    <VFTableCell>
                      {s.grade_class_name || s.grade_class_label}
                      {s.academic_session_name ? ` · ${s.academic_session_name}` : ''}
                    </VFTableCell>
                    <VFTableCell>
                      {translateFrequency(s.billing_frequency)} · {t(`Due day ${s.due_day_of_month}`, `देय दिन ${s.due_day_of_month}`)}
                    </VFTableCell>
                    <VFTableCell className="font-mono font-bold">₹{s.annual_total_inr}</VFTableCell>
                    <VFTableCell className="font-mono">₹{s.period_gross_inr}</VFTableCell>
                    <VFTableCell>
                      {s.late_fine_enabled ? (
                        <VFBadge variant="warning">
                          {s.late_fine_type === 'daily'
                            ? t(`₹${s.late_fine_amount_inr}/day`, `₹${s.late_fine_amount_inr}/दिन`)
                            : t(`Flat ₹${s.late_fine_amount_inr}`, `निश्चित ₹${s.late_fine_amount_inr}`)}
                        </VFBadge>
                      ) : (
                        <VFBadge variant="secondary">{t('Disabled', 'निष्क्रिय')}</VFBadge>
                      )}
                    </VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={s.is_active ? 'success' : 'secondary'}>
                        {s.is_active ? t('Active', 'सक्रिय') : t('Archived', 'संग्रहीत')}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell>
                      <div className="flex items-center gap-1.5">
                        {s.is_active && (
                          <VFButton
                            size="sm"
                            variant="primary"
                            className="rounded-[4px]"
                            leftIcon={<FileSpreadsheet className="h-3 w-3" />}
                            onClick={() => openGenerateInvoicesDrawer(s)}
                          >
                            {t('Generate', 'बिल बनाएँ')}
                          </VFButton>
                        )}
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="rounded-[4px]"
                          leftIcon={<Pencil className="h-3 w-3" />}
                          onClick={() => openStructureDrawer(s)}
                        >
                          {t('Edit', 'संपादित')}
                        </VFButton>
                        {s.is_active && (
                          <VFButton
                            size="sm"
                            variant="danger"
                            className="rounded-[4px]"
                            leftIcon={<Archive className="h-3 w-3" />}
                            onClick={() => requestArchiveStructure(s)}
                          >
                            {t('Archive', 'संग्रहीत')}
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

        {/* REPORTS: Class-wise Summary + Transaction Ledger */}
        {activeView === 'reports' && (
          <div className="space-y-2.5">
            {classReportSummary.length > 0 && (
              <VFCard
                title={t('Class-wise Fee Summary', 'कक्षा-वार शुल्क सारांश')}
                bodyClassName="p-0 overflow-hidden"
              >
                <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell sticky={false}>{t('Class', 'कक्षा')}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky={false} align="center">{t('Invoices', 'बिल')}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky={false} align="right">{t('Assessed (₹)', 'देय (₹)')}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky={false} align="right">{t('Late Fines (₹)', 'विलंब शुल्क (₹)')}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky={false} align="right">{t('Collected (₹)', 'एकत्रित (₹)')}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky={false} align="right">{t('Due (₹)', 'बकाया (₹)')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {classReportSummary.map(([cls, info]) => (
                      <VFTableRow key={cls}>
                        <VFTableCell className="font-bold text-slate-950">{cls}</VFTableCell>
                        <VFTableCell align="center" className="font-mono">{info.invoices}</VFTableCell>
                        <VFTableCell align="right" className="font-mono">₹{info.assessed.toLocaleString('en-IN')}</VFTableCell>
                        <VFTableCell align="right" className="font-mono text-amber-800">₹{info.fines.toLocaleString('en-IN')}</VFTableCell>
                        <VFTableCell align="right" className="font-mono font-bold text-emerald-800">₹{info.collected.toLocaleString('en-IN')}</VFTableCell>
                        <VFTableCell align="right" className="font-mono font-bold text-slate-950">₹{info.due.toLocaleString('en-IN')}</VFTableCell>
                      </VFTableRow>
                    ))}
                  </VFTableBody>
                </VFTable>
              </VFCard>
            )}
            <div className="space-y-1.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 px-0.5 flex items-center gap-1.5">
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
            <div className="space-y-2.5">
              {/* Visual Ledger Summary Rail */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {[
                  {
                    label: t('Total Assessed', 'कुल देय शुल्क'),
                    value: `₹${totalAssessed.toLocaleString('en-IN')}`,
                    tone: 'border-border bg-white text-foreground',
                  },
                  {
                    label: t('Collected', 'संग्रहित'),
                    value: `₹${totalCollected.toLocaleString('en-IN')}`,
                    tone: 'border-emerald-300 bg-emerald-50/70 text-emerald-900',
                  },
                  {
                    label: t('Pending Due', 'बकाया राशि'),
                    value: `₹${totalDue.toLocaleString('en-IN')}`,
                    tone: 'border-rose-300 bg-rose-50/70 text-rose-900',
                  },
                  {
                    label: t('Scholarships', 'छात्रवृत्ति'),
                    value: String((scholarshipsQuery.data ?? []).length),
                    tone: 'border-amber-300 bg-amber-50/70 text-amber-900',
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className={`rounded-[4px] border px-3 py-2 flex items-baseline justify-between gap-2 ${stat.tone}`}
                  >
                    <span className="text-[11px] font-bold uppercase tracking-wide opacity-80">{stat.label}</span>
                    <span className="text-sm font-black font-mono tabular-nums truncate">{stat.value}</span>
                  </div>
                ))}
              </div>

              <VFTable maxHeight="calc(100vh - 390px)">
              <VFTableHead>
                <VFTableRow>
                  {[
                    t('Date', 'दिनांक'),
                    t('Type', 'प्रकार'),
                    t('Invoice / Student', 'बिल / विद्यार्थी'),
                    t('Receipt', 'रसीद'),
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
                    <VFTableCell className="font-mono text-xs">
                      {tx.created_at ? tx.created_at.slice(0, 10) : '—'}
                    </VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={txnTypeTone(tx.transaction_type)}>
                        {txnTypeLabel(tx.transaction_type)}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell>
                      <span className="font-mono font-semibold">{tx.invoice_number}</span>
                      <span className="block text-[11px] text-muted-foreground">
                        {tx.student_name} · {tx.admission_number}
                      </span>
                    </VFTableCell>
                    <VFTableCell className="font-mono">
                      {tx.receipt_number ? (
                        <div>
                          <span>{tx.receipt_number}</span>
                          {tx.payment_mode && (
                            <span className="block text-[11px] text-muted-foreground font-sans">
                              {translatePaymentMode(tx.payment_mode)}
                            </span>
                          )}
                        </div>
                      ) : (
                        '—'
                      )}
                    </VFTableCell>
                    <VFTableCell className="font-mono font-bold">₹{tx.amount_inr}</VFTableCell>
                    <VFTableCell maxWidth={280} truncate>
                      {tx.narration}
                    </VFTableCell>
                    <VFTableCell>
                      {tx.receipt ? (
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="rounded-[4px]"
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
          </div>
        )}

        {/* FEE ALLOCATION & DISCOUNTS */}
        {activeView === 'allocation' && (
          <div className="space-y-2.5">
            <VFCard
              title={t('Allocate Fee Structure to Class Invoices', 'शुल्क संरचना को कक्षा बिलों में आवंटित करें')}
              actions={
                <VFButton
                  size="sm"
                  variant="outline"
                  onClick={() => navigateFeeView('structure')}
                >
                  {t('Edit Structures', 'संरचना संपादित करें')}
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

            <div className="space-y-1.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 px-0.5 flex items-center gap-1.5">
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
            <VFTable maxHeight="calc(100vh - 340px)">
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
                {t('Save Structure', 'संरचना सहेजें')}
              </VFButton>
            </div>
          </div>
        }
      >
        <form id="finance-structure-form" className="space-y-2.5" onSubmit={submitStructureForm}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <VFInput
              label={t('Structure Name', 'संरचना का नाम')}
              value={structName}
              onChange={(e) => setStructName(e.target.value)}
              placeholder={t('e.g. Class 10 Regular Schedule', 'जैसे: कक्षा 10 नियमित शुल्क')}
              required
            />
            <VFInput
              label={t('Structure Code', 'संरचना कोड')}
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
              { label: t('Structure Default / Current', 'संरचना डिफ़ॉल्ट / वर्तमान'), value: '' },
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
