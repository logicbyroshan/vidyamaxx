import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  FileText,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { ApiError, apiClient, extractApiList } from '@vidyafloww/api';
import { escapeHtml } from '@vidyafloww/utils';
import {
  VFBadge,
  VFButton,
  VFCard,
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
import {
  LoansAdvancesPanel,
  MonthlyAmountsPanel,
  PAYROLL_MONTHS,
  PayrollReportsPanel,
  SalaryHeadsPanel,
  SalaryStructuresPanel,
  StatutoryTaxPanel,
} from '../components/staff/PayrollParityPanels';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { showToast } from '../layouts/ToastContainer';
import { printHtmlViaIframe } from '../components/profile/types';

export type PayrollView =
  | 'runs'
  | 'heads'
  | 'structures'
  | 'loans'
  | 'monthly'
  | 'statutory'
  | 'reports';

type LineItem = {
  id: string;
  payslip_id: string;
  item_type: 'EARNING' | 'DEDUCTION';
  label: string;
  amount_inr: string;
  notes: string;
  created_at: string;
};

type Payslip = {
  id: string;
  payroll_run_id: string;
  staff_id: string;
  payslip_number: string;
  employee_code: string;
  staff_name: string;
  designation_title: string;
  department_name: string;
  bank_account_masked: string;
  base_salary_inr: string;
  total_earnings_inr: string;
  total_deductions_inr: string;
  net_pay_inr: string;
  remarks: string;
  status: 'DRAFT' | 'FINALIZED' | string;
  finalized_at: string | null;
  period_year: number;
  period_month: number;
  period_label: string;
  run_status: 'DRAFT' | 'FINALIZED' | string;
  school_name: string;
  branch_name: string;
  line_items: LineItem[];
};

type PayrollRunSummary = {
  id: string;
  school_id: string;
  branch_id: string | null;
  branch_name: string;
  period_year: number;
  period_month: number;
  period_label: string;
  status: 'DRAFT' | 'FINALIZED' | string;
  notes: string;
  total_staff_count: number;
  total_gross_inr: string;
  total_deductions_inr: string;
  total_net_pay_inr: string;
  finalized_at: string | null;
  finalized_by_id: string | null;
  finalized_by_name: string;
  created_at: string;
  updated_at: string;
};

type EligibleStaffOption = {
  id: string;
  employee_code: string;
  full_name: string;
  designation_title: string;
  department_name: string;
  base_salary_inr: string;
};

type PayrollRunDetailResponse = {
  success: boolean;
  data: PayrollRunSummary & { payslips: Payslip[] };
  eligible_unadded_staff?: EligibleStaffOption[];
};

const PAYROLL_BASE = '/api/v1/staff/payroll/';

function formatInr(value: string | number | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message || fallback;
  if (err instanceof Error) return err.message || fallback;
  return fallback;
}

function sanitizeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[\s]*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function buildSafeCsvFilename(periodLabel: string, branchName?: string): string {
  const slugify = (input: string) =>
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  const parts = ['payroll', slugify(branchName || ''), slugify(periodLabel)].filter(Boolean);
  return `${parts.join('-') || 'payroll-run'}.csv`;
}

function buildPrintablePayslipHtml(slip: Payslip): string {
  const earningsRows = [
    `<tr><td>Base Salary</td><td style="text-align:right;font-family:monospace;">${escapeHtml(formatInr(slip.base_salary_inr))}</td></tr>`,
    ...slip.line_items
      .filter((i) => i.item_type === 'EARNING')
      .map(
        (i) =>
          `<tr><td>${escapeHtml(i.label)}${i.notes ? ` <span style="color:#64748b;font-size:11px;">(${escapeHtml(i.notes)})</span>` : ''}</td><td style="text-align:right;font-family:monospace;">${escapeHtml(formatInr(i.amount_inr))}</td></tr>`,
      ),
  ].join('');
  const deductionRows = slip.line_items
    .filter((i) => i.item_type === 'DEDUCTION')
    .map(
      (i) =>
        `<tr><td>${escapeHtml(i.label)}${i.notes ? ` <span style="color:#64748b;font-size:11px;">(${escapeHtml(i.notes)})</span>` : ''}</td><td style="text-align:right;font-family:monospace;">${escapeHtml(formatInr(i.amount_inr))}</td></tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Payslip ${escapeHtml(slip.payslip_number)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; }
    .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 20px; max-width: 760px; margin: 0 auto; }
    .hdr { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
    .title { font-size: 18px; font-weight: 800; }
    .sub { font-size: 12px; color: #475569; margin-top: 2px; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 24px; font-size: 12px; margin-bottom: 16px; }
    .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; text-transform: uppercase; font-size: 11px; }
    .totals { margin-top: 16px; display: flex; justify-content: space-between; background: #f8fafc; border: 1px solid #cbd5e1; padding: 12px 16px; font-size: 13px; }
    .net { font-size: 16px; font-weight: 800; color: #065f46; }
    .sign { display: flex; justify-content: space-between; margin-top: 40px; font-size: 11px; color: #475569; }
    .sign div { border-top: 1px solid #94a3b8; width: 180px; text-align: center; padding-top: 4px; }
  </style>
</head>
<body>
  <div class="box">
    <div class="hdr">
      <div>
        <div class="title">${escapeHtml(slip.school_name || 'School Payroll')}</div>
        <div class="sub">${escapeHtml(slip.branch_name || '')}</div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:14px;font-weight:800;">SALARY SLIP</div>
        <div class="sub">${escapeHtml(slip.period_label)} · ${escapeHtml(slip.status)}</div>
      </div>
    </div>
    <div class="meta">
      <div><strong>Payslip #:</strong> ${escapeHtml(slip.payslip_number)}</div>
      <div><strong>Employee Code:</strong> ${escapeHtml(slip.employee_code)}</div>
      <div><strong>Staff Name:</strong> ${escapeHtml(slip.staff_name)}</div>
      <div><strong>Designation:</strong> ${escapeHtml(slip.designation_title || '—')}</div>
      <div><strong>Department:</strong> ${escapeHtml(slip.department_name || '—')}</div>
      <div><strong>Bank Account:</strong> ${escapeHtml(slip.bank_account_masked || '—')}</div>
    </div>
    <div class="cols">
      <table>
        <thead><tr><th>Earnings</th><th style="text-align:right;">Amount</th></tr></thead>
        <tbody>${earningsRows}</tbody>
      </table>
      <table>
        <thead><tr><th>Deductions</th><th style="text-align:right;">Amount</th></tr></thead>
        <tbody>${deductionRows || '<tr><td colspan="2" style="color:#64748b;">No deductions</td></tr>'}</tbody>
      </table>
    </div>
    <div class="totals">
      <div><strong>Total Earnings:</strong> ${escapeHtml(formatInr(slip.total_earnings_inr))}</div>
      <div><strong>Total Deductions:</strong> ${escapeHtml(formatInr(slip.total_deductions_inr))}</div>
      <div class="net">Net Pay: ${escapeHtml(formatInr(slip.net_pay_inr))}</div>
    </div>
    ${slip.remarks ? `<p style="font-size:11px;color:#475569;margin-top:10px;"><strong>Remarks:</strong> ${escapeHtml(slip.remarks)}</p>` : ''}
    <div class="sign">
      <div>Employee Signature</div>
      <div>Authorized Signatory</div>
    </div>
  </div>
</body>
</html>`;
}

export default function Payroll({ activeView = 'runs' }: { activeView?: PayrollView }) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const membership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const hasDivisionAccess = useGlobalStore((s) => s.hasDivisionAccess);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const effectiveRoles = getEffectiveRoles(membership, memberships);
  const canViewPayroll =
    effectiveRoles.includes(ROLES.DEMO) ||
    effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
    effectiveRoles.includes(ROLES.PRINCIPAL) ||
    (effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) && hasDivisionAccess('payroll', 'view'));

  if (!membership?.school_id) {
    return (
      <VFPageContainer>
        <VFCard className="p-3">
          <p className="text-sm text-muted-foreground">
            {t(
              'Please select a school to access the payroll ledger.',
              'वेतन लेजर देखने के लिए कृपया एक विद्यालय चुनें।',
            )}
          </p>
        </VFCard>
      </VFPageContainer>
    );
  }

  if (!canViewPayroll) {
    return (
      <VFPageContainer>
        <VFCard className="p-6 border border-border rounded-[4px]">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-base font-bold text-foreground">
                {t('Payroll Access Required', 'वेतन मॉड्यूल अनुमति आवश्यक')}
              </h2>
              <p className="text-sm text-muted-foreground">
                {t(
                  'Payroll ledger management and payslip finalization are restricted to School Administrators, Principals, and Executives with explicit Payroll access.',
                  'वेतन लेजर प्रबंधन और पेस्लिप को अंतिम रूप देना केवल विद्यालय प्रशासकों, प्रधानाचार्य और स्पष्ट वेतन अनुमति वाले एग्जीक्यूटिव तक सीमित है।',
                )}
              </p>
            </div>
          </div>
        </VFCard>
      </VFPageContainer>
    );
  }

  return (
    <PayrollWorkspace
      key={JSON.stringify([
        membership.tenant_id,
        membership.school_id,
        membership.id,
        branch,
      ])}
      activeView={activeView}
    />
  );
}

function PayrollWorkspace({ activeView }: { activeView: PayrollView }) {
  if (activeView !== 'runs') {
    return (
      <VFPageContainer className="overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-3">
          {activeView === 'heads' && <SalaryHeadsPanel />}
          {activeView === 'structures' && <SalaryStructuresPanel />}
          {activeView === 'loans' && <LoansAdvancesPanel />}
          {activeView === 'monthly' && <MonthlyAmountsPanel />}
          {activeView === 'statutory' && <StatutoryTaxPanel />}
          {activeView === 'reports' && <PayrollReportsPanel />}
        </div>
      </VFPageContainer>
    );
  }

  return <PayrollLedger />;
}

function PayrollLedger() {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const queryClient = useQueryClient();
  const scope = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const hasDivisionAccess = useGlobalStore((s) => s.hasDivisionAccess);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const effRoles = getEffectiveRoles(scope, memberships);
  const isFullPayrollAdmin =
    effRoles.includes(ROLES.DEMO) ||
    effRoles.includes(ROLES.SCHOOL_ADMIN) ||
    effRoles.includes(ROLES.PRINCIPAL);
  const canCreate = isFullPayrollAdmin || hasDivisionAccess('payroll', 'create');
  const canEdit = isFullPayrollAdmin || hasDivisionAccess('payroll', 'edit');
  const canDelete = isFullPayrollAdmin || hasDivisionAccess('payroll', 'delete');
  const canApprove = isFullPayrollAdmin || hasDivisionAccess('payroll', 'approve');

  const now = new Date();
  const [periodMonth, setPeriodMonth] = useState<number>(now.getMonth() + 1);
  const [periodYear, setPeriodYear] = useState<number>(now.getFullYear());
  const [runNotes, setRunNotes] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<
    | { type: 'finalize'; run: PayrollRunSummary }
    | { type: 'delete-run'; run: PayrollRunSummary }
    | { type: 'remove'; payslipId: string; item: LineItem }
    | null
  >(null);
  const [selectedRunId, setSelectedRunId] = useState<string>('');
  const [selectedPayslipId, setSelectedPayslipId] = useState<string>('');
  const [staffSearch, setStaffSearch] = useState('');
  const [addStaffId, setAddStaffId] = useState('');

  // Manual line item form state
  const [itemType, setItemType] = useState<'EARNING' | 'DEDUCTION'>('EARNING');
  const [itemLabel, setItemLabel] = useState('');
  const [itemAmount, setItemAmount] = useState('');
  const [itemNotes, setItemNotes] = useState('');

  // Draft payslip base salary / remarks edit state
  const [editBaseSalary, setEditBaseSalary] = useState('');
  const [editRemarks, setEditRemarks] = useState('');

  const runsQueryKey = [
    PAYROLL_BASE,
    'runs',
    scope?.tenant_id,
    scope?.school_id,
    scope?.id,
    branch,
  ];
  const runDetailQueryKey = [
    PAYROLL_BASE,
    'run-detail',
    selectedRunId,
    scope?.tenant_id,
    scope?.school_id,
    branch,
  ];

  useEffect(() => {
    return () => {
      queryClient.removeQueries({ queryKey: [PAYROLL_BASE] });
    };
  }, [queryClient]);

  const runsQuery = useQuery({
    queryKey: runsQueryKey,
    gcTime: 0,
    enabled: Boolean(scope?.school_id),
    queryFn: async ({ signal }) =>
      extractApiList<PayrollRunSummary>(
        await apiClient.get(`${PAYROLL_BASE}runs/`, {
          params: { page: 1, page_size: 100 },
          signal,
        }),
      ),
  });

  useEffect(() => {
    const runs = runsQuery.data ?? [];
    if (!selectedRunId && runs.length > 0) {
      setSelectedRunId(runs[0].id);
    } else if (selectedRunId && runs.length > 0 && !runs.some((r) => r.id === selectedRunId)) {
      setSelectedRunId(runs[0].id);
    } else if (runs.length === 0 && selectedRunId) {
      setSelectedRunId('');
    }
  }, [runsQuery.data, selectedRunId]);

  const runDetailQuery = useQuery({
    queryKey: runDetailQueryKey,
    gcTime: 0,
    enabled: Boolean(scope?.school_id && selectedRunId),
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<PayrollRunDetailResponse>(
        `${PAYROLL_BASE}runs/${selectedRunId}/`,
        { signal },
      );
      return res.data;
    },
  });

  const activeRun = runDetailQuery.data?.data ?? null;
  const unaddedStaff = runDetailQuery.data?.eligible_unadded_staff ?? [];
  const payslips = activeRun?.payslips ?? [];

  const filteredPayslips = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    if (!q) return payslips;
    return payslips.filter(
      (p) =>
        p.staff_name.toLowerCase().includes(q) ||
        p.employee_code.toLowerCase().includes(q) ||
        p.designation_title.toLowerCase().includes(q) ||
        p.department_name.toLowerCase().includes(q) ||
        p.payslip_number.toLowerCase().includes(q),
    );
  }, [payslips, staffSearch]);

  const selectedPayslip = useMemo(
    () => payslips.find((p) => p.id === selectedPayslipId) ?? null,
    [payslips, selectedPayslipId],
  );

  useEffect(() => {
    if (selectedPayslip) {
      setEditBaseSalary(selectedPayslip.base_salary_inr);
      setEditRemarks(selectedPayslip.remarks || '');
    } else {
      setEditBaseSalary('');
      setEditRemarks('');
    }
  }, [selectedPayslip]);

  useEffect(() => {
    if (selectedPayslipId && !payslips.some((p) => p.id === selectedPayslipId)) {
      setSelectedPayslipId(payslips[0]?.id ?? '');
    } else if (!selectedPayslipId && payslips.length > 0) {
      setSelectedPayslipId(payslips[0].id);
    }
  }, [payslips, selectedPayslipId]);

  const invalidatePayroll = async () => {
    await queryClient.invalidateQueries({ queryKey: [PAYROLL_BASE] });
  };

  const createRunMutation = useMutation({
    retry: false,
    mutationFn: async () => {
      const res = await apiClient.post<PayrollRunDetailResponse>(`${PAYROLL_BASE}runs/`, {
        period_year: periodYear,
        period_month: periodMonth,
        notes: runNotes.trim(),
      });
      return res.data.data;
    },
    onSuccess: async (created) => {
      setCreateOpen(false);
      setRunNotes('');
      await invalidatePayroll();
      setSelectedRunId(created.id);
      showToast({
        type: 'success',
        title: t(
          `Draft payroll run created for ${created.period_label} (${created.total_staff_count} payslips).`,
          `${created.period_label} के लिए ड्राफ्ट वेतन रन बनाया गया (${created.total_staff_count} पेस्लिप)।`,
        ),
      });
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: getErrorMessage(err, t('Failed to create payroll run.', 'वेतन रन बनाने में विफल।')),
      });
    },
  });

  const deleteRunMutation = useMutation({
    retry: false,
    mutationFn: async (runId: string) => {
      await apiClient.delete(`${PAYROLL_BASE}runs/${runId}/`);
    },
    onSuccess: async () => {
      setSelectedRunId('');
      setSelectedPayslipId('');
      showToast({
        type: 'success',
        title: t('Draft payroll run deleted.', 'ड्राफ्ट वेतन रन हटाया गया।'),
      });
      await invalidatePayroll();
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: getErrorMessage(err, t('Failed to delete draft run.', 'ड्राफ्ट रन हटाने में विफल।')),
      });
    },
  });

  const addPayslipMutation = useMutation({
    retry: false,
    mutationFn: async (staffId: string) => {
      await apiClient.post(`${PAYROLL_BASE}runs/${selectedRunId}/payslips/`, {
        staff_id: staffId,
      });
    },
    onSuccess: async () => {
      setAddStaffId('');
      showToast({
        type: 'success',
        title: t('Staff payslip added to draft run.', 'स्टाफ पेस्लिप ड्राफ्ट रन में जोड़ी गई।'),
      });
      await invalidatePayroll();
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: getErrorMessage(err, t('Could not add payslip.', 'पेस्लिप जोड़ने में विफल।')),
      });
    },
  });

  const updatePayslipMutation = useMutation({
    retry: false,
    mutationFn: async () => {
      if (!selectedPayslip) return;
      const numericBase = Number(editBaseSalary);
      if (!Number.isFinite(numericBase) || numericBase < 0) {
        throw new Error(
          t('Base salary must be zero or greater.', 'मूल वेतन शून्य या उससे अधिक होना चाहिए।'),
        );
      }
      await apiClient.patch(`${PAYROLL_BASE}payslips/${selectedPayslip.id}/`, {
        base_salary_inr: numericBase.toFixed(2),
        remarks: editRemarks.trim(),
      });
    },
    onSuccess: async () => {
      showToast({
        type: 'success',
        title: t('Payslip updated.', 'पेस्लिप अपडेट हो गई।'),
      });
      await invalidatePayroll();
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: getErrorMessage(err, t('Failed to update payslip.', 'पेस्लिप अपडेट करने में विफल।')),
      });
    },
  });

  const addLineItemMutation = useMutation({
    retry: false,
    mutationFn: async () => {
      if (!selectedPayslip) return;
      const cleanLabel = itemLabel.trim();
      const numericAmount = Number(itemAmount);
      if (!cleanLabel) {
        throw new Error(t('Enter a line item label.', 'विवरण (लेबल) दर्ज करें।'));
      }
      if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        throw new Error(t('Amount must be greater than zero.', 'राशि शून्य से अधिक होनी चाहिए।'));
      }
      await apiClient.post(`${PAYROLL_BASE}payslips/${selectedPayslip.id}/line-items/`, {
        item_type: itemType,
        label: cleanLabel,
        amount_inr: numericAmount.toFixed(2),
        notes: itemNotes.trim(),
      });
    },
    onSuccess: async () => {
      setItemLabel('');
      setItemAmount('');
      setItemNotes('');
      showToast({
        type: 'success',
        title: t('Manual adjustment added to payslip.', 'मैनुअल समायोजन पेस्लिप में जोड़ा गया।'),
      });
      await invalidatePayroll();
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: getErrorMessage(err, t('Failed to add line item.', 'समायोजन जोड़ने में विफल।')),
      });
    },
  });

  const deleteLineItemMutation = useMutation({
    retry: false,
    mutationFn: async ({ payslipId, itemId }: { payslipId: string; itemId: string }) => {
      await apiClient.delete(`${PAYROLL_BASE}payslips/${payslipId}/line-items/${itemId}/`);
    },
    onSuccess: async () => {
      showToast({
        type: 'success',
        title: t('Line item removed.', 'आइटम हटा दिया गया।'),
      });
      await invalidatePayroll();
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: getErrorMessage(err, t('Failed to remove line item.', 'आइटम हटाने में विफल।')),
      });
    },
  });

  const finalizeRunMutation = useMutation({
    retry: false,
    mutationFn: async (runId: string) => {
      await apiClient.post(`${PAYROLL_BASE}runs/${runId}/finalize/`, {});
    },
    onSuccess: async () => {
      showToast({
        type: 'success',
        title: t(
          'Payroll run finalized and locked. No money transfers were initiated.',
          'वेतन रन अंतिम रूप से लॉक हो गया। कोई धन हस्तांतरण शुरू नहीं किया गया।',
        ),
      });
      await invalidatePayroll();
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: getErrorMessage(err, t('Failed to finalize payroll run.', 'वेतन रन को अंतिम रूप देने में विफल।')),
      });
    },
  });

  const handleCreateRun = (e: FormEvent) => {
    e.preventDefault();
    if (createRunMutation.isPending) return;
    createRunMutation.mutate();
  };

  const handleAddLineItem = (e: FormEvent) => {
    e.preventDefault();
    addLineItemMutation.mutate();
  };

  const handleUpdatePayslip = (e: FormEvent) => {
    e.preventDefault();
    updatePayslipMutation.mutate();
  };

  const confirmAction = () => {
    if (!confirmation || finalizeRunMutation.isPending || deleteLineItemMutation.isPending || deleteRunMutation.isPending) return;
    if (confirmation.type === 'finalize') finalizeRunMutation.mutate(confirmation.run.id);
    else if (confirmation.type === 'delete-run') deleteRunMutation.mutate(confirmation.run.id);
    else deleteLineItemMutation.mutate({ payslipId: confirmation.payslipId, itemId: confirmation.item.id });
    setConfirmation(null);
  };

  const confirmationTitle =
    confirmation?.type === 'finalize'
      ? t('Finalize payroll run', 'वेतन रन अंतिम करें')
      : confirmation?.type === 'delete-run'
        ? t('Delete draft payroll run', 'ड्राफ्ट वेतन रन हटाएं')
        : t('Remove adjustment', 'समायोजन हटाएं');

  const confirmationDescription =
    confirmation?.type === 'finalize'
      ? t(
          `${confirmation.run.period_label} · ${confirmation.run.total_staff_count} payslips · ${formatInr(confirmation.run.total_net_pay_inr)} net payable. Finalizing locks all payslips permanently.`,
          `${confirmation.run.period_label} · ${confirmation.run.total_staff_count} पेस्लिप · ${formatInr(confirmation.run.total_net_pay_inr)} शुद्ध देय। अंतिम रूप देने पर सभी पेस्लिप स्थायी रूप से लॉक होंगी।`,
        )
      : confirmation?.type === 'delete-run'
        ? t(
            `Delete draft run "${confirmation.run.period_label}" and all its ${confirmation.run.total_staff_count} draft payslips?`,
            `ड्राफ्ट रन "${confirmation.run.period_label}" और इसकी सभी ${confirmation.run.total_staff_count} ड्राफ्ट पेस्लिप हटाएं?`,
          )
        : confirmation?.type === 'remove'
          ? t(
              `Remove “${confirmation.item.label}” and recalculate this payslip?`,
              `“${confirmation.item.label}” हटाकर पेस्लिप की पुनर्गणना करें?`,
            )
          : '';

  const isDraftRun = activeRun?.status === 'DRAFT';
  const canExportCsv = Boolean(activeRun && activeRun.status === 'FINALIZED' && payslips.length > 0);

  const handleExportCsv = () => {
    if (!activeRun || activeRun.status !== 'FINALIZED' || payslips.length === 0) return;

    const headers = [
      t('Payslip Number', 'पेस्लिप संख्या'),
      t('Employee Code', 'कर्मचारी कोड'),
      t('Staff Name', 'स्टाफ का नाम'),
      t('Designation', 'पद'),
      t('Department', 'विभाग'),
      t('Branch', 'शाखा'),
      t('Period', 'अवधि'),
      t('Base Salary (INR)', 'मूल वेतन (INR)'),
      t('Total Earnings (INR)', 'कुल आय (INR)'),
      t('Total Deductions (INR)', 'कुल कटौती (INR)'),
      t('Net Pay (INR)', 'शुद्ध वेतन (INR)'),
      t('Status', 'स्थिति'),
      t('Finalized At', 'अंतिम तिथि'),
      t('Remarks', 'टिप्पणी'),
    ];

    const rows = payslips.map((slip) => [
      slip.payslip_number,
      slip.employee_code,
      slip.staff_name,
      slip.designation_title,
      slip.department_name,
      slip.branch_name || activeRun.branch_name,
      slip.period_label || activeRun.period_label,
      slip.base_salary_inr,
      slip.total_earnings_inr,
      slip.total_deductions_inr,
      slip.net_pay_inr,
      slip.status === 'FINALIZED' ? t('Finalized', 'अंतिम') : slip.status,
      slip.finalized_at || activeRun.finalized_at || '',
      slip.remarks,
    ]);

    const csvLines = [
      headers.map(sanitizeCsvCell).join(','),
      ...rows.map((row) => row.map(sanitizeCsvCell).join(',')),
    ];
    const csvContent = `\uFEFF${csvLines.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildSafeCsvFilename(activeRun.period_label, activeRun.branch_name);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast({
      type: 'success',
      title: t(
        `Exported ${payslips.length} finalized payslips to UTF-8 CSV.`,
        `${payslips.length} अंतिम पेस्लिप UTF-8 CSV में निर्यात की गईं।`,
      ),
    });
  };

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <span className="text-xs text-muted-foreground">
          {runsQuery.isSuccess &&
            t(
              `${runsQuery.data.length} branch payroll runs`,
              `${runsQuery.data.length} शाखा वेतन रन`,
            )}
        </span>
        {canCreate && (
          <VFButton
            size="sm"
            className="h-8"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setCreateOpen(true)}
          >
            {t('Create Draft Run', 'ड्राफ्ट रन बनाएं')}
          </VFButton>
        )}
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-3">
        {runsQuery.isError && (
          <VFCard className="p-4 border border-destructive/40 rounded-[4px] flex items-center justify-between gap-3">
            <p className="text-sm text-destructive">
              {getErrorMessage(
                runsQuery.error,
                t('Unable to load payroll runs.', 'वेतन रन लोड करने में असमर्थ।'),
              )}
            </p>
            <VFButton
              size="sm"
              variant="outline"
              className="h-8"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void runsQuery.refetch()}
            >
              {t('Retry', 'पुनः प्रयास')}
            </VFButton>
          </VFCard>
        )}

        {runDetailQuery.isError && (
          <VFCard className="p-4 border border-destructive/40 rounded-[4px] flex items-center justify-between gap-3">
            <p className="text-sm text-destructive">
              {getErrorMessage(
                runDetailQuery.error,
                t('Unable to load selected payroll run details.', 'वेतन रन विवरण लोड करने में असमर्थ।'),
              )}
            </p>
            <VFButton
              size="sm"
              variant="outline"
              className="h-8"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void runDetailQuery.refetch()}
            >
              {t('Retry', 'पुनः प्रयास')}
            </VFButton>
          </VFCard>
        )}

        {activeRun && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <VFStatCard
              title={t('Staff Payslips', 'स्टाफ पेस्लिप')}
              value={activeRun.total_staff_count}
              icon={<Users className="h-4 w-4" />}
              accentColor="blue"
            />
            <VFStatCard
              title={t('Total Gross Earnings', 'कुल सकल आय')}
              value={formatInr(activeRun.total_gross_inr)}
              icon={<Wallet className="h-4 w-4" />}
              accentColor="emerald"
            />
            <VFStatCard
              title={t('Total Deductions', 'कुल कटौती')}
              value={formatInr(activeRun.total_deductions_inr)}
              icon={<FileText className="h-4 w-4" />}
              accentColor="amber"
            />
            <VFStatCard
              title={t('Total Net Payable', 'कुल शुद्ध देय')}
              value={formatInr(activeRun.total_net_pay_inr)}
              icon={<CheckCircle2 className="h-4 w-4" />}
              accentColor="purple"
            />
          </div>
        )}

        {runsQuery.isLoading ? (
          <VFLoadingTable rows={4} cols={8} />
        ) : (runsQuery.data ?? []).length === 0 ? (
          <VFCard className="p-6">
            <VFEmptyState
              title={t('No payroll runs yet', 'अभी तक कोई वेतन रन नहीं')}
              description={t(
                'Create a monthly draft run to automatically generate payslips for all active branch staff.',
                'सभी सक्रिय शाखा स्टाफ के लिए पेस्लिप बनाने हेतु मासिक ड्राफ्ट रन बनाएं।',
              )}
              primaryAction={
                canCreate
                  ? {
                      label: t('Create Draft Run', 'ड्राफ्ट रन बनाएं'),
                      onClick: () => setCreateOpen(true),
                    }
                  : undefined
              }
            />
          </VFCard>
        ) : (
          <VFTable>
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell>{t('Period', 'अवधि')}</VFTableHeaderCell>
                <VFTableHeaderCell>{t('Branch', 'शाखा')}</VFTableHeaderCell>
                <VFTableHeaderCell>{t('Status', 'स्थिति')}</VFTableHeaderCell>
                <VFTableHeaderCell align="center">{t('Staff', 'स्टाफ')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{t('Gross', 'सकल')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{t('Deductions', 'कटौती')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{t('Net Payable', 'शुद्ध देय')}</VFTableHeaderCell>
                <VFTableHeaderCell>{t('Finalized By', 'अंतिम स्वीकृति')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{t('Action', 'कार्रवाई')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {(runsQuery.data ?? []).map((run) => {
                const isSelected = run.id === selectedRunId;
                return (
                  <VFTableRow
                    key={run.id}
                    onClick={() => setSelectedRunId(run.id)}
                    className={`cursor-pointer ${
                      isSelected ? 'bg-primary/10' : 'hover:bg-muted/40'
                    }`}
                  >
                    <VFTableCell className="font-semibold">{run.period_label}</VFTableCell>
                    <VFTableCell className="text-xs text-muted-foreground">{run.branch_name || '—'}</VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={run.status === 'FINALIZED' ? 'success' : 'warning'}>
                        {run.status === 'FINALIZED'
                          ? t('Finalized', 'अंतिम')
                          : t('Draft', 'ड्राफ्ट')}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell align="center">{run.total_staff_count}</VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs">{formatInr(run.total_gross_inr)}</VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs">{formatInr(run.total_deductions_inr)}</VFTableCell>
                    <VFTableCell align="right" className="font-mono font-bold">{formatInr(run.total_net_pay_inr)}</VFTableCell>
                    <VFTableCell className="text-xs text-muted-foreground">
                      {run.finalized_by_name || '—'}
                    </VFTableCell>
                    <VFTableCell align="right">
                      {run.status === 'DRAFT' && canDelete ? (
                        <VFButton
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-destructive"
                          aria-label={t('Delete draft run', 'ड्राफ्ट रन हटाएं')}
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmation({ type: 'delete-run', run });
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </VFButton>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </VFTableCell>
                  </VFTableRow>
                );
              })}
            </VFTableBody>
          </VFTable>
        )}

        {activeRun && (
          <div className="grid grid-cols-12 gap-4 items-start">
            <VFCard className="col-span-12 lg:col-span-7 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-foreground">
                      {activeRun.period_label} — {t('Payslips', 'पेस्लिप')}
                    </h2>
                    <VFBadge variant={isDraftRun ? 'warning' : 'success'}>
                      {isDraftRun ? t('Draft', 'ड्राफ्ट') : t('Finalized', 'अंतिम')}
                    </VFBadge>
                  </div>
                  {activeRun.notes ? (
                    <p className="text-xs text-muted-foreground mt-0.5">{activeRun.notes}</p>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  <VFButton
                    variant="outline"
                    size="sm"
                    onClick={handleExportCsv}
                    disabled={!canExportCsv}
                    title={
                      isDraftRun
                        ? t('Finalize the payroll run to export CSV.', 'CSV निर्यात करने के लिए वेतन रन को अंतिम रूप दें।')
                        : t('Export finalized payroll run as UTF-8 CSV.', 'अंतिम वेतन रन को UTF-8 CSV के रूप में निर्यात करें।')
                    }
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                  >
                    {t('Export CSV', 'CSV निर्यात')}
                  </VFButton>
                  {isDraftRun && canApprove ? (
                    <VFButton
                      variant="success"
                      size="sm"
                      className="h-8"
                      onClick={() => setConfirmation({ type: 'finalize', run: activeRun })}
                      isLoading={finalizeRunMutation.isPending}
                      disabled={payslips.length === 0}
                      leftIcon={<Lock className="h-3.5 w-3.5" />}
                    >
                      {t('Finalize Run', 'रन अंतिम करें')}
                    </VFButton>
                  ) : !isDraftRun ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <Lock className="h-3.5 w-3.5" />
                      {t('Locked Ledger', 'लॉक लेजर')}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <VFSearchBar
                  value={staffSearch}
                  onSearch={setStaffSearch}
                  showShortcut={false}
                  aria-label={t('Filter staff', 'स्टाफ खोजें')}
                  placeholder={t('Filter staff by name, code, or dept...', 'नाम, कोड या विभाग से खोजें...')}
                  className="max-w-xs"
                />

                {isDraftRun && canCreate && unaddedStaff.length > 0 && (
                  <div className="flex items-center gap-2 ml-auto">
                    <VFSelect
                      size="sm"
                      value={addStaffId}
                      onChange={(e) => setAddStaffId(String(e.target.value))}
                      className="w-52"
                      placeholder={t('Add branch staff...', 'शाखा स्टाफ जोड़ें...')}
                      options={[
                        { value: '', label: t('Add branch staff...', 'शाखा स्टाफ जोड़ें...') },
                        ...unaddedStaff.map((s) => ({
                          value: s.id,
                          label: `${s.employee_code} · ${s.full_name}`,
                        })),
                      ]}
                    />
                    <VFButton
                      variant="outline"
                      size="sm"
                      disabled={!addStaffId}
                      isLoading={addPayslipMutation.isPending}
                      onClick={() => addStaffId && addPayslipMutation.mutate(addStaffId)}
                      leftIcon={<UserPlus className="h-3.5 w-3.5" />}
                    >
                      {t('Add', 'जोड़ें')}
                    </VFButton>
                  </div>
                )}
              </div>

              {filteredPayslips.length === 0 ? (
                <VFEmptyState
                  title={t('No payslips in this run', 'इस रन में कोई पेस्लिप नहीं')}
                  description={t(
                    'Ensure active staff exist in this branch or add an eligible staff member above.',
                    'सुनिश्चित करें कि इस शाखा में सक्रिय स्टाफ मौजूद हैं या ऊपर से स्टाफ जोड़ें।',
                  )}
                />
              ) : (
                <VFTable>
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell>{t('Emp ID', 'कोड')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{t('Staff Name', 'स्टाफ')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{t('Designation', 'पद')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="right">{t('Base', 'मूल वेतन')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="right">{t('Earnings', 'आय')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="right">{t('Deductions', 'कटौती')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="right">{t('Net Pay', 'शुद्ध वेतन')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {filteredPayslips.map((slip) => {
                      const active = slip.id === selectedPayslipId;
                      return (
                        <VFTableRow
                          key={slip.id}
                          onClick={() => setSelectedPayslipId(slip.id)}
                          className={`cursor-pointer ${
                            active ? 'bg-primary/10' : 'hover:bg-muted/40'
                          }`}
                        >
                          <VFTableCell className="font-mono text-xs text-muted-foreground">{slip.employee_code}</VFTableCell>
                          <VFTableCell className="font-semibold text-foreground">{slip.staff_name}</VFTableCell>
                          <VFTableCell className="text-xs text-muted-foreground">{slip.designation_title || slip.department_name || '—'}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs">{formatInr(slip.base_salary_inr)}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
                            {formatInr(slip.total_earnings_inr)}
                          </VFTableCell>
                          <VFTableCell align="right" className="font-mono text-xs text-amber-600 dark:text-amber-400">
                            {formatInr(slip.total_deductions_inr)}
                          </VFTableCell>
                          <VFTableCell align="right" className="font-mono font-bold">
                            {formatInr(slip.net_pay_inr)}
                          </VFTableCell>
                        </VFTableRow>
                      );
                    })}
                  </VFTableBody>
                </VFTable>
              )}
            </VFCard>

            <VFCard className="col-span-12 lg:col-span-5 p-4 space-y-4">
              {!selectedPayslip ? (
                <VFEmptyState
                  title={t('Select a payslip', 'एक पेस्लिप चुनें')}
                  description={t(
                    'Click any staff row on the left to inspect breakdown or add manual earnings and deductions.',
                    'विवरण देखने या मैनुअल आय/कटौती जोड़ने के लिए बाईं ओर किसी भी स्टाफ पंक्ति पर क्लिक करें।',
                  )}
                />
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-foreground">
                          {selectedPayslip.staff_name}
                        </h3>
                        <VFBadge
                          variant={selectedPayslip.status === 'FINALIZED' ? 'success' : 'warning'}
                        >
                          {selectedPayslip.status === 'FINALIZED'
                            ? t('Finalized', 'अंतिम')
                            : t('Draft', 'ड्राफ्ट')}
                        </VFBadge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {selectedPayslip.payslip_number} · {selectedPayslip.employee_code}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {selectedPayslip.designation_title}
                        {selectedPayslip.department_name
                          ? ` · ${selectedPayslip.department_name}`
                          : ''}
                        {selectedPayslip.bank_account_masked
                          ? ` · ${t('A/C', 'खाता')}: ${selectedPayslip.bank_account_masked}`
                          : ''}
                      </p>
                    </div>
                    <VFButton
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        printHtmlViaIframe(
                          buildPrintablePayslipHtml(selectedPayslip),
                          `Payslip ${selectedPayslip.payslip_number}`,
                        )
                      }
                      leftIcon={<Printer className="h-3.5 w-3.5" />}
                    >
                      {t('Print', 'प्रिंट')}
                    </VFButton>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-[4px] border border-border bg-muted/20 p-3 text-center">
                    <div>
                      <div className="text-[11px] text-muted-foreground">{t('Total Earnings', 'कुल आय')}</div>
                      <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                        {formatInr(selectedPayslip.total_earnings_inr)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">{t('Deductions', 'कटौती')}</div>
                      <div className="text-sm font-bold text-amber-600 dark:text-amber-400">
                        {formatInr(selectedPayslip.total_deductions_inr)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">{t('Net Pay', 'शुद्ध वेतन')}</div>
                      <div className="text-sm font-bold text-foreground">
                        {formatInr(selectedPayslip.net_pay_inr)}
                      </div>
                    </div>
                  </div>

                  {isDraftRun && canEdit ? (
                    <form
                      onSubmit={handleUpdatePayslip}
                      className="space-y-2.5 rounded-[4px] border border-border p-3"
                    >
                      <div className="text-xs font-bold text-foreground">
                        {t('Base Salary & Remarks', 'मूल वेतन एवं टिप्पणी')}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <VFInput
                          label={t('Base Salary (₹)', 'मूल वेतन (₹)')}
                          type="number"
                          step="0.01"
                          min="0"
                          value={editBaseSalary}
                          onChange={(e) => setEditBaseSalary(e.target.value)}
                          required
                        />
                        <VFInput
                          label={t('Remarks', 'टिप्पणी')}
                          type="text"
                          value={editRemarks}
                          onChange={(e) => setEditRemarks(e.target.value)}
                          placeholder={t('Optional ledger note', 'वैकल्पिक टिप्पणी')}
                        />
                      </div>
                      <div className="flex justify-end">
                        <VFButton
                          type="submit"
                          variant="outline"
                          size="sm"
                          isLoading={updatePayslipMutation.isPending}
                        >
                          {t('Save Payslip Base', 'मूल वेतन सहेजें')}
                        </VFButton>
                      </div>
                    </form>
                  ) : (
                    <div className="rounded-[4px] border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                        <Lock className="h-3.5 w-3.5" />
                        {t('Finalized payslip — locked against edits.', 'अंतिम पेस्लिप — बदलाव के लिए लॉक है।')}
                      </div>
                      <div className="text-muted-foreground">
                        {t('Base Salary', 'मूल वेतन')}: {formatInr(selectedPayslip.base_salary_inr)}
                        {selectedPayslip.remarks ? ` · ${selectedPayslip.remarks}` : ''}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="text-xs font-bold text-foreground">
                      {t('Manual Earnings & Deductions', 'मैनुअल आय एवं कटौती')}
                    </div>

                    {selectedPayslip.line_items.length === 0 ? (
                      <p className="text-xs text-muted-foreground rounded-[4px] border border-dashed border-border p-3">
                        {t(
                          'No manual earnings or deductions recorded on this payslip.',
                          'इस पेस्लिप पर कोई मैनुअल आय या कटौती दर्ज नहीं है।',
                        )}
                      </p>
                    ) : (
                      <div className="divide-y divide-border rounded-[4px] border border-border">
                        {selectedPayslip.line_items.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <VFBadge variant={item.item_type === 'EARNING' ? 'success' : 'warning'}>
                                  {item.item_type === 'EARNING' ? t('Earning', 'आय') : t('Deduction', 'कटौती')}
                                </VFBadge>
                                <span className="font-semibold text-foreground truncate">
                                  {item.label}
                                </span>
                              </div>
                              {item.notes ? (
                                <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                                  {item.notes}
                                </p>
                              ) : null}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`font-bold ${
                                  item.item_type === 'EARNING'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {item.item_type === 'EARNING' ? '+' : '-'}
                                {formatInr(item.amount_inr)}
                              </span>
                              {isDraftRun && canDelete && (
                                <VFButton
                                  variant="ghost"
                                  size="icon"
                                  aria-label={t('Remove item', 'आइटम हटाएं')}
                                  disabled={deleteLineItemMutation.isPending}
                                  onClick={() =>
                                    setConfirmation({ type: 'remove', payslipId: selectedPayslip.id, item })
                                  }
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                </VFButton>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {isDraftRun && canCreate && (
                    <form
                      onSubmit={handleAddLineItem}
                      className="space-y-2.5 rounded-[4px] border border-border p-3 bg-muted/10"
                    >
                      <div className="text-xs font-bold text-foreground">
                        {t('Add Manual Adjustment', 'मैनुअल समायोजन जोड़ें')}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <VFSelect
                          label={t('Type', 'प्रकार')}
                          value={itemType}
                          onChange={(e) =>
                            setItemType(String(e.target.value) as 'EARNING' | 'DEDUCTION')
                          }
                          options={[
                            { value: 'EARNING', label: t('Earning (+)', 'आय (+)') },
                            { value: 'DEDUCTION', label: t('Deduction (-)', 'कटौती (-)') },
                          ]}
                        />
                        <VFInput
                          label={t('Amount (₹)', 'राशि (₹)')}
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={itemAmount}
                          onChange={(e) => setItemAmount(e.target.value)}
                          placeholder="0.00"
                          required
                        />
                      </div>
                      <VFInput
                        label={t('Label', 'विवरण')}
                        type="text"
                        value={itemLabel}
                        onChange={(e) => setItemLabel(e.target.value)}
                        placeholder={t('e.g. HRA Allowance, PF, Leave Deduction', 'उदा. आवास भत्ता, पीएफ, अवकाश कटौती')}
                        required
                      />
                      <VFInput
                        label={t('Notes (Optional)', 'टिप्पणी (वैकल्पिक)')}
                        type="text"
                        value={itemNotes}
                        onChange={(e) => setItemNotes(e.target.value)}
                        placeholder={t('Reference or reason', 'संदर्भ या कारण')}
                      />
                      <VFButton
                        type="submit"
                        variant="primary"
                        size="sm"
                        isLoading={addLineItemMutation.isPending}
                        leftIcon={<Plus className="h-3.5 w-3.5" />}
                        className="w-full"
                      >
                        {t('Add to Payslip', 'पेस्लिप में जोड़ें')}
                      </VFButton>
                    </form>
                  )}
                </>
              )}
            </VFCard>
          </div>
        )}
      </div>

      <VFDrawer
        isOpen={createOpen}
        onClose={() => !createRunMutation.isPending && setCreateOpen(false)}
        title={t('Create Draft Run', 'ड्राफ्ट रन बनाएं')}
        footerActions={
          <>
            <VFButton
              size="sm"
              variant="outline"
              disabled={createRunMutation.isPending}
              onClick={() => setCreateOpen(false)}
            >
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton size="sm" type="submit" form="payroll-run-form" isLoading={createRunMutation.isPending}>
              {t('Create draft', 'ड्राफ्ट बनाएं')}
            </VFButton>
          </>
        }
      >
        <form id="payroll-run-form" onSubmit={handleCreateRun} className="space-y-3">
          <VFSelect
            label={t('Payroll month', 'वेतन माह')}
            value={String(periodMonth)}
            onChange={(e) => setPeriodMonth(Number(e.target.value))}
            options={PAYROLL_MONTHS.map((m) => ({ value: String(m.value), label: lang === 'hi' ? m.hi : m.en }))}
          />
          <VFInput
            label={t('Year', 'वर्ष')}
            type="number"
            min={2000}
            max={2100}
            value={periodYear}
            onChange={(e) => setPeriodYear(Number(e.target.value))}
          />
          <VFInput
            label={t('Ledger notes (optional)', 'लेजर टिप्पणी (वैकल्पिक)')}
            value={runNotes}
            onChange={(e) => setRunNotes(e.target.value)}
          />
        </form>
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(confirmation)}
        title={confirmationTitle}
        description={confirmationDescription}
        confirmLabel={
          confirmation?.type === 'finalize'
            ? t('Finalize', 'अंतिम करें')
            : confirmation?.type === 'delete-run'
              ? t('Delete Run', 'रन हटाएं')
              : t('Remove', 'हटाएं')
        }
        cancelLabel={t('Cancel', 'रद्द करें')}
        variant={confirmation?.type === 'finalize' ? 'warning' : 'danger'}
        onClose={() => setConfirmation(null)}
        onConfirm={confirmAction}
      />
    </VFPageContainer>
  );
}
