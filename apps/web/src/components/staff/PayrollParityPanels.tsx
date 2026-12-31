import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFConfirmDialog,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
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
  Calculator,
  Download,
  Landmark,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { showToast } from '../../layouts/ToastContainer';
import { useTranslation } from '../../hooks/useTranslation';
import { useGlobalStore } from '../../stores/globalStore';

const BASE = '/api/v1/staff/payroll';

export const PAYROLL_MONTHS: Array<{ value: number; en: string; hi: string }> = [
  { value: 1, en: 'January', hi: 'जनवरी' },
  { value: 2, en: 'February', hi: 'फरवरी' },
  { value: 3, en: 'March', hi: 'मार्च' },
  { value: 4, en: 'April', hi: 'अप्रैल' },
  { value: 5, en: 'May', hi: 'मई' },
  { value: 6, en: 'June', hi: 'जून' },
  { value: 7, en: 'July', hi: 'जुलाई' },
  { value: 8, en: 'August', hi: 'अगस्त' },
  { value: 9, en: 'September', hi: 'सितंबर' },
  { value: 10, en: 'October', hi: 'अक्टूबर' },
  { value: 11, en: 'November', hi: 'नवंबर' },
  { value: 12, en: 'December', hi: 'दिसंबर' },
];

interface SalaryHeadRow {
  id: string;
  code: string;
  name: string;
  head_type: 'EARNING' | 'DEDUCTION';
  calculation_type: 'FIXED' | 'PERCENTAGE' | string;
  formula_base: string;
  default_value: string;
  taxable: boolean;
  is_statutory: boolean;
}

interface SalaryStructureLineRow {
  id: string;
  salary_head_id: string;
  head_code: string;
  head_name: string;
  head_type: string;
  calculation_type: string;
  default_amount: string;
  percent: string;
}

interface SalaryStructureRow {
  id: string;
  code: string;
  name: string;
  salary_type_name: string;
  lines: SalaryStructureLineRow[];
}

interface PfEsicRow {
  id: string;
  effective_from: string;
  pf_enabled: boolean;
  pf_employee_rate: string;
  pf_employer_rate: string;
  pf_wage_ceiling: string;
  esic_enabled: boolean;
  esic_employee_rate: string;
  esic_employer_rate: string;
  esic_wage_ceiling: string;
  active: boolean;
}

interface IncomeTaxSlabRow {
  id: string;
  financial_year: string;
  regime: string;
  min_income: string;
  max_income: string | null;
  rate_percent: string;
  cess_percent: string;
  standard_deduction: string;
}

interface ProfessionalTaxSlabRow {
  id: string;
  state_name: string;
  min_monthly_gross: string;
  max_monthly_gross: string | null;
  tax_amount: string;
}

interface LoanRow {
  id: string;
  staff_id: string;
  employee_code: string;
  staff_name: string;
  loan_type: string;
  reference_code: string;
  principal_amount: string;
  tenure_months: number;
  monthly_installment: string;
  recovered_amount: string;
  balance_amount: string;
  status: string;
}

interface MonthlyAmountRow {
  id: string;
  staff_id: string;
  employee_code: string;
  staff_name: string;
  period_year: number;
  period_month: number;
  item_type: string;
  label: string;
  amount_inr: string;
}

interface StaffOption {
  id: string;
  employee_code: string;
  full_name: string;
}

interface StructureDraftLine {
  salary_head_id: string;
  calculation_type: 'FIXED' | 'PERCENTAGE';
  default_amount: string;
  percent: string;
}

const STANDARD_SALARY_HEADS: Array<{
  code: string;
  name: string;
  head_type: 'EARNING' | 'DEDUCTION';
  calculation_type: 'FIXED' | 'PERCENTAGE';
  formula_base: string;
  default_value: string;
  taxable: boolean;
  is_statutory: boolean;
  sort_order: number;
}> = [
  { code: 'BASIC', name: 'Basic Salary', head_type: 'EARNING', calculation_type: 'FIXED', formula_base: 'BASIC', default_value: '0', taxable: true, is_statutory: false, sort_order: 1 },
  { code: 'HRA', name: 'House Rent Allowance', head_type: 'EARNING', calculation_type: 'PERCENTAGE', formula_base: 'BASIC', default_value: '20', taxable: true, is_statutory: false, sort_order: 2 },
  { code: 'DA', name: 'Dearness Allowance', head_type: 'EARNING', calculation_type: 'PERCENTAGE', formula_base: 'BASIC', default_value: '10', taxable: true, is_statutory: false, sort_order: 3 },
  { code: 'CONV', name: 'Conveyance Allowance', head_type: 'EARNING', calculation_type: 'FIXED', formula_base: 'BASIC', default_value: '1600', taxable: false, is_statutory: false, sort_order: 4 },
  { code: 'MED', name: 'Medical Allowance', head_type: 'EARNING', calculation_type: 'FIXED', formula_base: 'BASIC', default_value: '1250', taxable: false, is_statutory: false, sort_order: 5 },
  { code: 'PF', name: 'Provident Fund (EPF)', head_type: 'DEDUCTION', calculation_type: 'PERCENTAGE', formula_base: 'BASIC', default_value: '12', taxable: false, is_statutory: true, sort_order: 10 },
  { code: 'ESIC', name: 'ESIC Contribution', head_type: 'DEDUCTION', calculation_type: 'PERCENTAGE', formula_base: 'GROSS', default_value: '0.75', taxable: false, is_statutory: true, sort_order: 11 },
  { code: 'PT', name: 'Professional Tax', head_type: 'DEDUCTION', calculation_type: 'FIXED', formula_base: 'GROSS', default_value: '200', taxable: false, is_statutory: true, sort_order: 12 },
];

function getErr(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message || fallback;
  if (err instanceof Error) return err.message || fallback;
  return fallback;
}

function fmtInr(value: string | number | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function usePayrollScopeKey() {
  const scope = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  return {
    tenantId: scope?.tenant_id ?? '',
    schoolId: scope?.school_id ?? '',
    branchId: branch ?? '',
    enabled: Boolean(scope?.school_id),
    key: [scope?.tenant_id, scope?.school_id, branch] as const,
  };
}

async function fetchAllStaffOptions(signal?: AbortSignal): Promise<StaffOption[]> {
  const collected: StaffOption[] = [];
  const seen = new Set<string>();
  const pageSize = 100;
  for (let page = 1; page <= 10; page += 1) {
    const res = await apiClient.get<{ count?: number; next?: string | null; results?: StaffOption[]; data?: StaffOption[] }>(
      '/api/v1/staff/',
      { params: { page, page_size: pageSize }, signal },
    );
    const items = extractApiList<StaffOption>(res);
    for (const item of items) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        collected.push(item);
      }
    }
    const payload = res.data;
    const hasNext = Boolean(payload && typeof payload === 'object' && payload.next);
    if (!hasNext && items.length < pageSize) break;
    if (items.length === 0) break;
  }
  return collected;
}

function formatCalcLabel(calcType: string, formulaBase: string, value: string, hi: boolean): string {
  if (calcType === 'PERCENTAGE') {
    const base = formulaBase === 'GROSS' ? (hi ? 'सकल' : 'Gross') : (hi ? 'मूल' : 'Basic');
    return `${value}% ${hi ? 'का' : 'of'} ${base}`;
  }
  return fmtInr(value);
}

function ErrorRetryBanner({
  message,
  onRetry,
  retryLabel,
}: {
  message: string;
  onRetry: () => void;
  retryLabel: string;
}) {
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-2 rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
    >
      <span>{message}</span>
      <VFButton
        size="sm"
        variant="outline"
        className="h-7 px-2 text-xs bg-white shrink-0"
        leftIcon={<RefreshCw className="h-3 w-3" />}
        onClick={onRetry}
      >
        {retryLabel}
      </VFButton>
    </div>
  );
}

export function SalaryHeadsPanel() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const queryClient = useQueryClient();
  const scope = usePayrollScopeKey();
  const queryKey = ['payroll-heads', ...scope.key];

  const headsQuery = useQuery({
    queryKey,
    enabled: scope.enabled,
    queryFn: async ({ signal }) =>
      extractApiList<SalaryHeadRow>(await apiClient.get(`${BASE}/heads/`, { signal })),
  });

  const [headCode, setHeadCode] = React.useState('');
  const [headName, setHeadName] = React.useState('');
  const [headType, setHeadType] = React.useState<'EARNING' | 'DEDUCTION'>('EARNING');
  const [calcOption, setCalcOption] = React.useState<'FIXED' | 'PERCENT_BASIC' | 'PERCENT_GROSS'>('FIXED');
  const [headDefault, setHeadDefault] = React.useState('0');
  const [taxable, setTaxable] = React.useState(true);
  const [isStatutory, setIsStatutory] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState<SalaryHeadRow | null>(null);

  const createHead = useMutation({
    mutationFn: async () => {
      const numericVal = Number(headDefault || 0);
      if (!Number.isFinite(numericVal) || numericVal < 0) {
        throw new Error(tr('Default value must be zero or greater.', 'डिफ़ॉल्ट मान शून्य या अधिक होना चाहिए।'));
      }
      if (calcOption !== 'FIXED' && numericVal > 100) {
        throw new Error(tr('Percentage value must be between 0 and 100.', 'प्रतिशत मान 0 से 100 के बीच होना चाहिए।'));
      }
      const calculation_type = calcOption === 'FIXED' ? 'FIXED' : 'PERCENTAGE';
      const formula_base = calcOption === 'PERCENT_GROSS' ? 'GROSS' : 'BASIC';
      await apiClient.post(`${BASE}/heads/`, {
        code: headCode.trim().toUpperCase(),
        name: headName.trim(),
        head_type: headType,
        calculation_type,
        formula_base,
        default_value: numericVal.toFixed(2),
        taxable,
        is_statutory: isStatutory,
      });
    },
    onSuccess: () => {
      setHeadCode('');
      setHeadName('');
      setHeadDefault('0');
      setCalcOption('FIXED');
      setTaxable(true);
      setIsStatutory(false);
      void queryClient.invalidateQueries({ queryKey: ['payroll-heads'] });
      showToast({ type: 'success', title: tr('Salary head created.', 'वेतन मद बनाया गया।') });
    },
    onError: (err) => showToast({ type: 'error', title: getErr(err, tr('Failed to create salary head.', 'वेतन मद बनाने में विफल।')) }),
  });

  const seedStandardHeads = useMutation({
    mutationFn: async () => {
      const existing = new Set((headsQuery.data ?? []).map((h) => h.code.toUpperCase()));
      let createdCount = 0;
      for (const preset of STANDARD_SALARY_HEADS) {
        if (existing.has(preset.code)) continue;
        await apiClient.post(`${BASE}/heads/`, preset);
        createdCount += 1;
      }
      return createdCount;
    },
    onSuccess: (count) => {
      void queryClient.invalidateQueries({ queryKey: ['payroll-heads'] });
      if (count > 0) {
        showToast({
          type: 'success',
          title: tr(`Added ${count} standard salary heads.`, `${count} मानक वेतन मद जोड़े गए।`),
        });
      } else {
        showToast({
          type: 'info',
          title: tr('All standard salary heads already exist.', 'सभी मानक वेतन मद पहले से मौजूद हैं।'),
        });
      }
    },
    onError: (err) => showToast({ type: 'error', title: getErr(err, tr('Could not load standard heads.', 'मानक मद जोड़ने में विफल।')) }),
  });

  const deleteHead = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/heads/${id}/`),
    onSuccess: () => {
      setConfirmDelete(null);
      void queryClient.invalidateQueries({ queryKey: ['payroll-heads'] });
      showToast({ type: 'success', title: tr('Salary head removed.', 'वेतन मद हटाया गया।') });
    },
    onError: (err) => {
      setConfirmDelete(null);
      showToast({ type: 'error', title: getErr(err, tr('Failed to remove salary head.', 'वेतन मद हटाने में विफल।')) });
    },
  });

  return (
    <div className="space-y-3">
      <VFCard
        title={tr('Salary Head Master', 'वेतन मद मास्टर')}
        actions={
          <VFButton
            size="sm"
            variant="outline"
            className="h-8"
            isLoading={seedStandardHeads.isPending}
            leftIcon={<Sparkles className="h-3.5 w-3.5" />}
            onClick={() => seedStandardHeads.mutate()}
          >
            {tr('Load Standard Heads', 'मानक मद जोड़ें')}
          </VFButton>
        }
        bodyClassName="p-3 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
          <VFInput
            className="h-8"
            label={tr('Code', 'कोड')}
            placeholder="HRA"
            value={headCode}
            onChange={(e) => setHeadCode(e.target.value)}
          />
          <div className="md:col-span-2">
            <VFInput
              className="h-8"
              label={tr('Name', 'नाम')}
              placeholder="House Rent Allowance"
              value={headName}
              onChange={(e) => setHeadName(e.target.value)}
            />
          </div>
          <VFSelect
            size="sm"
            label={tr('Type', 'प्रकार')}
            value={headType}
            onChange={(e) => setHeadType(e.target.value as 'EARNING' | 'DEDUCTION')}
            options={[
              { value: 'EARNING', label: tr('Earning', 'आय') },
              { value: 'DEDUCTION', label: tr('Deduction', 'कटौती') },
            ]}
          />
          <VFSelect
            size="sm"
            label={tr('Calculation', 'गणना')}
            value={calcOption}
            onChange={(e) => setCalcOption(e.target.value as typeof calcOption)}
            options={[
              { value: 'FIXED', label: tr('Fixed Amount', 'निश्चित राशि') },
              { value: 'PERCENT_BASIC', label: tr('% of Basic', 'मूल का %') },
              { value: 'PERCENT_GROSS', label: tr('% of Gross', 'सकल का %') },
            ]}
          />
          <VFButton
            size="sm"
            className="h-8"
            isLoading={createHead.isPending}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            disabled={!headCode.trim() || !headName.trim()}
            onClick={() => createHead.mutate()}
          >
            {tr('Add Head', 'मद जोड़ें')}
          </VFButton>
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <div className="w-52">
            <VFInput
              className="h-8"
              type="number"
              min={0}
              step="0.01"
              label={
                calcOption === 'FIXED'
                  ? tr('Default Amount (INR)', 'डिफ़ॉल्ट राशि (₹)')
                  : tr('Default Percentage (%)', 'डिफ़ॉल्ट प्रतिशत (%)')
              }
              value={headDefault}
              onChange={(e) => setHeadDefault(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-4 h-8">
            <VFCheckbox
              label={tr('Taxable', 'कर योग्य')}
              checked={taxable}
              onChange={(e) => setTaxable(e.target.checked)}
            />
            <VFCheckbox
              label={tr('Statutory', 'वैधानिक')}
              checked={isStatutory}
              onChange={(e) => setIsStatutory(e.target.checked)}
            />
          </div>
        </div>

        {headsQuery.isError ? (
          <ErrorRetryBanner
            message={getErr(headsQuery.error, tr('Failed to load salary heads.', 'वेतन मद लोड नहीं हो सके।'))}
            retryLabel={tr('Retry', 'पुनः प्रयास')}
            onRetry={() => void headsQuery.refetch()}
          />
        ) : headsQuery.isLoading ? (
          <VFLoadingTable rows={4} cols={6} />
        ) : (headsQuery.data ?? []).length === 0 ? (
          <VFEmptyState
            compact
            title={tr('No salary heads configured', 'कोई वेतन मद नहीं')}
            description={tr(
              'Click "Load Standard Heads" to add Basic, HRA, DA, Conveyance, Medical, PF, ESIC, and PT, or add a custom head above.',
              'मानक मद जोड़ने के लिए ऊपर "मानक मद जोड़ें" पर क्लिक करें या कस्टम मद बनाएं।',
            )}
          />
        ) : (
          <VFTable>
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                <VFTableHeaderCell>{tr('Name', 'नाम')}</VFTableHeaderCell>
                <VFTableHeaderCell align="center">{tr('Type', 'प्रकार')}</VFTableHeaderCell>
                <VFTableHeaderCell align="center">{tr('Calculation', 'गणना')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('Default', 'डिफ़ॉल्ट')}</VFTableHeaderCell>
                <VFTableHeaderCell align="center">{tr('Flags', 'टैग')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('Action', 'कार्रवाई')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {(headsQuery.data ?? []).map((h) => (
                <VFTableRow key={h.id}>
                  <VFTableCell className="font-mono font-bold text-xs">{h.code}</VFTableCell>
                  <VFTableCell className="font-semibold">{h.name}</VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge variant={h.head_type === 'EARNING' ? 'success' : 'warning'}>
                      {h.head_type === 'EARNING' ? tr('Earning', 'आय') : tr('Deduction', 'कटौती')}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell align="center" className="text-xs">
                    {h.calculation_type === 'PERCENTAGE'
                      ? tr(`% of ${h.formula_base || 'BASIC'}`, `${h.formula_base || 'BASIC'} का %`)
                      : tr('Fixed', 'निश्चित')}
                  </VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs">
                    {formatCalcLabel(h.calculation_type, h.formula_base, h.default_value, hi)}
                  </VFTableCell>
                  <VFTableCell align="center">
                    <div className="flex items-center justify-center gap-1">
                      {h.taxable && <VFBadge variant="outline">{tr('Taxable', 'कर योग्य')}</VFBadge>}
                      {h.is_statutory && <VFBadge variant="info">{tr('Statutory', 'वैधानिक')}</VFBadge>}
                    </div>
                  </VFTableCell>
                  <VFTableCell align="right">
                    <VFButton
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-destructive"
                      aria-label={tr('Delete salary head', 'वेतन मद हटाएं')}
                      onClick={() => setConfirmDelete(h)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </VFButton>
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <VFConfirmDialog
        isOpen={Boolean(confirmDelete)}
        title={tr('Delete salary head', 'वेतन मद हटाएं')}
        description={
          confirmDelete
            ? tr(
                `Remove "${confirmDelete.name} (${confirmDelete.code})"? If used in a salary structure, it will be deactivated instead.`,
                `"${confirmDelete.name} (${confirmDelete.code})" हटाएं? यदि किसी संरचना में प्रयुक्त है तो इसे निष्क्रिय कर दिया जाएगा।`,
              )
            : ''
        }
        confirmLabel={tr('Delete', 'हटाएं')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
        variant="danger"
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && deleteHead.mutate(confirmDelete.id)}
      />
    </div>
  );
}

export function SalaryStructuresPanel() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const queryClient = useQueryClient();
  const scope = usePayrollScopeKey();

  const headsQuery = useQuery({
    queryKey: ['payroll-heads', ...scope.key],
    enabled: scope.enabled,
    queryFn: async ({ signal }) =>
      extractApiList<SalaryHeadRow>(await apiClient.get(`${BASE}/heads/`, { signal })),
  });
  const structuresQuery = useQuery({
    queryKey: ['payroll-structures', ...scope.key],
    enabled: scope.enabled,
    queryFn: async ({ signal }) =>
      extractApiList<SalaryStructureRow>(await apiClient.get(`${BASE}/structures/`, { signal })),
  });

  const [structCode, setStructCode] = React.useState('');
  const [structName, setStructName] = React.useState('');
  const [draftLines, setDraftLines] = React.useState<StructureDraftLine[]>([]);
  const [pickHeadId, setPickHeadId] = React.useState('');
  const [pickCalcType, setPickCalcType] = React.useState<'FIXED' | 'PERCENTAGE'>('FIXED');
  const [pickValue, setPickValue] = React.useState('0');
  const [confirmDelete, setConfirmDelete] = React.useState<SalaryStructureRow | null>(null);

  const headsById = React.useMemo(() => {
    const map = new Map<string, SalaryHeadRow>();
    for (const h of headsQuery.data ?? []) map.set(h.id, h);
    return map;
  }, [headsQuery.data]);

  const handleSelectHead = (headId: string) => {
    setPickHeadId(headId);
    const head = headsById.get(headId);
    if (head) {
      setPickCalcType(head.calculation_type === 'PERCENTAGE' ? 'PERCENTAGE' : 'FIXED');
      setPickValue(head.default_value || '0');
    }
  };

  const addLine = () => {
    if (!pickHeadId) return;
    if (draftLines.some((l) => l.salary_head_id === pickHeadId)) {
      showToast({ type: 'info', title: tr('That salary head is already added.', 'यह वेतन मद पहले से जोड़ा गया है।') });
      return;
    }
    const num = Number(pickValue || 0);
    if (!Number.isFinite(num) || num < 0) {
      showToast({ type: 'error', title: tr('Value must be zero or greater.', 'मान शून्य या अधिक होना चाहिए।') });
      return;
    }
    setDraftLines((prev) => [
      ...prev,
      {
        salary_head_id: pickHeadId,
        calculation_type: pickCalcType,
        default_amount: pickCalcType === 'FIXED' ? num.toFixed(2) : '0.00',
        percent: pickCalcType === 'PERCENTAGE' ? num.toFixed(2) : '0.00',
      },
    ]);
    setPickHeadId('');
    setPickValue('0');
  };

  const createStructure = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/structures/`, {
        code: structCode.trim().toUpperCase(),
        name: structName.trim(),
        line_inputs: draftLines.map((line, idx) => ({
          salary_head_id: line.salary_head_id,
          calculation_type: line.calculation_type,
          default_amount: line.default_amount,
          percent: line.percent,
          sort_order: (idx + 1) * 10,
        })),
      }),
    onSuccess: () => {
      setStructCode('');
      setStructName('');
      setDraftLines([]);
      void queryClient.invalidateQueries({ queryKey: ['payroll-structures'] });
      showToast({ type: 'success', title: tr('Salary structure created.', 'वेतन संरचना बनाई गई।') });
    },
    onError: (err) => showToast({ type: 'error', title: getErr(err, tr('Failed to create salary structure.', 'वेतन संरचना बनाने में विफल।')) }),
  });

  const deleteStructure = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/structures/${id}/`),
    onSuccess: () => {
      setConfirmDelete(null);
      void queryClient.invalidateQueries({ queryKey: ['payroll-structures'] });
      showToast({ type: 'success', title: tr('Salary structure removed.', 'वेतन संरचना हटाई गई।') });
    },
    onError: (err) => {
      setConfirmDelete(null);
      showToast({ type: 'error', title: getErr(err, tr('Failed to remove salary structure.', 'वेतन संरचना हटाने में विफल।')) });
    },
  });

  return (
    <div className="space-y-3">
      <VFCard title={tr('Salary Structure Master', 'वेतन संरचना मास्टर')} bodyClassName="p-3 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
          <VFInput
            className="h-8"
            label={tr('Structure Code', 'संरचना कोड')}
            placeholder="STD_TEACH"
            value={structCode}
            onChange={(e) => setStructCode(e.target.value)}
          />
          <div className="md:col-span-2">
            <VFInput
              className="h-8"
              label={tr('Structure Name', 'संरचना नाम')}
              placeholder="Standard Teaching Staff"
              value={structName}
              onChange={(e) => setStructName(e.target.value)}
            />
          </div>
          <VFButton
            size="sm"
            className="h-8"
            isLoading={createStructure.isPending}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            disabled={!structCode.trim() || !structName.trim()}
            onClick={() => createStructure.mutate()}
          >
            {tr('Save Structure', 'संरचना सहेजें')}
          </VFButton>
        </div>

        {/* Add multiple head lines builder */}
        <div className="rounded-[4px] border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
            {tr('Salary Components (Optional)', 'वेतन घटक (वैकल्पिक)')}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2 items-end">
            <div className="md:col-span-2">
              <VFSelect
                size="sm"
                label={tr('Salary Head', 'वेतन मद')}
                value={pickHeadId}
                onChange={(e) => handleSelectHead(String(e.target.value))}
                options={[
                  { value: '', label: tr('Choose salary head...', 'वेतन मद चुनें...') },
                  ...(headsQuery.data ?? []).map((h) => ({
                    value: h.id,
                    label: `${h.name} (${h.code} · ${h.head_type})`,
                  })),
                ]}
              />
            </div>
            <VFSelect
              size="sm"
              label={tr('Type', 'प्रकार')}
              value={pickCalcType}
              onChange={(e) => setPickCalcType(e.target.value as 'FIXED' | 'PERCENTAGE')}
              options={[
                { value: 'FIXED', label: tr('Fixed INR', 'निश्चित ₹') },
                { value: 'PERCENTAGE', label: tr('Percentage %', 'प्रतिशत %') },
              ]}
            />
            <VFInput
              className="h-8 bg-white"
              type="number"
              min={0}
              step="0.01"
              label={pickCalcType === 'FIXED' ? tr('Amount (₹)', 'राशि (₹)') : tr('Percent (%)', 'प्रतिशत (%)')}
              value={pickValue}
              onChange={(e) => setPickValue(e.target.value)}
            />
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 bg-white"
              disabled={!pickHeadId}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={addLine}
            >
              {tr('Add Line', 'घटक जोड़ें')}
            </VFButton>
          </div>

          {draftLines.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {draftLines.map((line) => {
                const head = headsById.get(line.salary_head_id);
                return (
                  <span
                    key={line.salary_head_id}
                    className="inline-flex items-center gap-1.5 rounded-[4px] border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    <span className="font-mono font-bold text-slate-900">{head?.code ?? 'HEAD'}</span>
                    <span className="text-slate-600">
                      {line.calculation_type === 'PERCENTAGE'
                        ? `${line.percent}%`
                        : fmtInr(line.default_amount)}
                    </span>
                    <button
                      type="button"
                      className="text-rose-600 hover:text-rose-800 cursor-pointer"
                      aria-label={tr('Remove component', 'घटक हटाएं')}
                      onClick={() =>
                        setDraftLines((prev) => prev.filter((l) => l.salary_head_id !== line.salary_head_id))
                      }
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {structuresQuery.isError ? (
          <ErrorRetryBanner
            message={getErr(structuresQuery.error, tr('Failed to load salary structures.', 'वेतन संरचना लोड नहीं हो सकी।'))}
            retryLabel={tr('Retry', 'पुनः प्रयास')}
            onRetry={() => void structuresQuery.refetch()}
          />
        ) : structuresQuery.isLoading ? (
          <VFLoadingTable rows={3} cols={4} />
        ) : (structuresQuery.data ?? []).length === 0 ? (
          <VFEmptyState
            compact
            title={tr('No salary structures yet', 'कोई वेतन संरचना नहीं')}
            description={tr(
              'Create reusable salary templates by combining your earning and deduction heads.',
              'आय और कटौती मदों को जोड़कर पुनः प्रयोज्य वेतन संरचना बनाएं।',
            )}
          />
        ) : (
          <VFTable>
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                <VFTableHeaderCell>{tr('Structure Name', 'संरचना नाम')}</VFTableHeaderCell>
                <VFTableHeaderCell>{tr('Components', 'घटक')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('Action', 'कार्रवाई')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {(structuresQuery.data ?? []).map((s) => (
                <VFTableRow key={s.id}>
                  <VFTableCell className="font-mono font-bold text-xs">{s.code}</VFTableCell>
                  <VFTableCell className="font-semibold">{s.name}</VFTableCell>
                  <VFTableCell className="text-xs">
                    {s.lines.length === 0 ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {s.lines.map((l) => (
                          <VFBadge
                            key={l.id}
                            variant={l.head_type === 'EARNING' ? 'success' : 'warning'}
                          >
                            {l.head_code}:{' '}
                            {l.calculation_type === 'PERCENTAGE'
                              ? `${l.percent}%`
                              : fmtInr(l.default_amount)}
                          </VFBadge>
                        ))}
                      </div>
                    )}
                  </VFTableCell>
                  <VFTableCell align="right">
                    <VFButton
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-destructive"
                      aria-label={tr('Delete salary structure', 'वेतन संरचना हटाएं')}
                      onClick={() => setConfirmDelete(s)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </VFButton>
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <VFConfirmDialog
        isOpen={Boolean(confirmDelete)}
        title={tr('Delete salary structure', 'वेतन संरचना हटाएं')}
        description={
          confirmDelete
            ? tr(`Remove salary structure "${confirmDelete.name} (${confirmDelete.code})"?`, `वेतन संरचना "${confirmDelete.name} (${confirmDelete.code})" हटाएं?`)
            : ''
        }
        confirmLabel={tr('Delete', 'हटाएं')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
        variant="danger"
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && deleteStructure.mutate(confirmDelete.id)}
      />
    </div>
  );
}

export function LoansAdvancesPanel() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const queryClient = useQueryClient();
  const scope = usePayrollScopeKey();

  const staffQuery = useQuery({
    queryKey: ['hr-staff-options-all', ...scope.key],
    enabled: scope.enabled,
    queryFn: ({ signal }) => fetchAllStaffOptions(signal),
  });
  const loansQuery = useQuery({
    queryKey: ['payroll-loans', ...scope.key],
    enabled: scope.enabled,
    queryFn: async ({ signal }) =>
      extractApiList<LoanRow>(await apiClient.get(`${BASE}/loans/`, { signal })),
  });

  const [loanStaffId, setLoanStaffId] = React.useState('');
  const [loanType, setLoanType] = React.useState('ADVANCE');
  const [loanRef, setLoanRef] = React.useState('');
  const [loanPrincipal, setLoanPrincipal] = React.useState('10000');
  const [loanTenure, setLoanTenure] = React.useState('5');
  const [confirmRepay, setConfirmRepay] = React.useState<LoanRow | null>(null);

  const estimatedEmi = React.useMemo(() => {
    const p = Number(loanPrincipal || 0);
    const t = Math.max(1, Number(loanTenure || 1));
    if (!Number.isFinite(p) || p <= 0) return '₹0.00';
    return fmtInr(p / t);
  }, [loanPrincipal, loanTenure]);

  const createLoan = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/loans/`, {
        staff_id: loanStaffId,
        loan_type: loanType,
        reference_code: loanRef.trim(),
        principal_amount: loanPrincipal,
        tenure_months: Math.max(1, Number(loanTenure || 1)),
        disbursed_date: new Date().toISOString().slice(0, 10),
      }),
    onSuccess: () => {
      setLoanRef('');
      void queryClient.invalidateQueries({ queryKey: ['payroll-loans'] });
      showToast({ type: 'success', title: tr('Loan/Advance recorded.', 'ऋण/अग्रिम दर्ज हुआ।') });
    },
    onError: (err) => showToast({ type: 'error', title: getErr(err, tr('Failed to save loan.', 'ऋण दर्ज करने में विफल।')) }),
  });

  const repayLoan = useMutation({
    mutationFn: async (loan: LoanRow) => {
      const emi = Number(loan.monthly_installment || 0);
      const bal = Number(loan.balance_amount || 0);
      const amount = Math.min(emi > 0 ? emi : bal, bal).toFixed(2);
      await apiClient.post(`${BASE}/loans/${loan.id}/repay/`, { amount, notes: 'Installment repayment' });
    },
    onSuccess: () => {
      setConfirmRepay(null);
      void queryClient.invalidateQueries({ queryKey: ['payroll-loans'] });
      showToast({ type: 'success', title: tr('EMI repayment recorded.', 'किस्त दर्ज की गई।') });
    },
    onError: (err) => {
      setConfirmRepay(null);
      showToast({ type: 'error', title: getErr(err, tr('Repayment failed.', 'किस्त दर्ज करने में विफल।')) });
    },
  });

  return (
    <div className="space-y-3">
      <VFCard title={tr('Employee Loans & Advances', 'कर्मचारी ऋण व अग्रिम')} bodyClassName="p-3 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
          <div className="md:col-span-2">
            <VFSelect
              size="sm"
              label={tr('Staff Member', 'स्टाफ सदस्य')}
              value={loanStaffId}
              onChange={(e) => setLoanStaffId(String(e.target.value))}
              options={[
                {
                  value: '',
                  label: staffQuery.isLoading
                    ? tr('Loading staff...', 'स्टाफ लोड हो रहे हैं...')
                    : tr(`Select staff (${(staffQuery.data ?? []).length})...`, `स्टाफ चुनें (${(staffQuery.data ?? []).length})...`),
                },
                ...(staffQuery.data ?? []).map((s) => ({
                  value: s.id,
                  label: `${s.full_name} (${s.employee_code})`,
                })),
              ]}
            />
          </div>
          <VFSelect
            size="sm"
            label={tr('Type', 'प्रकार')}
            value={loanType}
            onChange={(e) => setLoanType(String(e.target.value))}
            options={[
              { value: 'ADVANCE', label: tr('Salary Advance', 'वेतन अग्रिम') },
              { value: 'LOAN', label: tr('Staff Loan', 'स्टाफ ऋण') },
            ]}
          />
          <VFInput
            className="h-8"
            label={tr('Ref Code', 'संदर्भ कोड')}
            placeholder="ADV-2026-01"
            value={loanRef}
            onChange={(e) => setLoanRef(e.target.value)}
          />
          <VFInput
            className="h-8"
            type="number"
            min={1}
            label={tr('Principal (₹)', 'मूलधन (₹)')}
            value={loanPrincipal}
            onChange={(e) => setLoanPrincipal(e.target.value)}
          />
          <VFButton
            size="sm"
            className="h-8"
            isLoading={createLoan.isPending}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            disabled={!loanStaffId || !loanRef.trim()}
            onClick={() => createLoan.mutate()}
          >
            {tr('Add Loan', 'ऋण जोड़ें')}
          </VFButton>
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <div className="w-44">
            <VFInput
              className="h-8"
              type="number"
              min={1}
              max={240}
              label={tr('Tenure (Months)', 'अवधि (माह)')}
              value={loanTenure}
              onChange={(e) => setLoanTenure(e.target.value)}
            />
          </div>
          <div className="h-8 flex items-center text-xs text-slate-600">
            {tr('Estimated Monthly EMI:', 'अनुमानित मासिक किस्त:')}{' '}
            <span className="ml-1.5 font-mono font-bold text-slate-950">{estimatedEmi}</span>
          </div>
        </div>

        {loansQuery.isError ? (
          <ErrorRetryBanner
            message={getErr(loansQuery.error, tr('Failed to load loans.', 'ऋण सूची लोड नहीं हो सकी।'))}
            retryLabel={tr('Retry', 'पुनः प्रयास')}
            onRetry={() => void loansQuery.refetch()}
          />
        ) : loansQuery.isLoading ? (
          <VFLoadingTable rows={4} cols={8} />
        ) : (loansQuery.data ?? []).length === 0 ? (
          <VFEmptyState
            compact
            title={tr('No loans or advances recorded', 'कोई ऋण या अग्रिम दर्ज नहीं')}
            description={tr('Select a staff member above to record a salary advance or staff loan.', 'वेतन अग्रिम या ऋण दर्ज करने के लिए ऊपर स्टाफ चुनें।')}
          />
        ) : (
          <VFTable>
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell>{tr('Emp Code', 'आईडी')}</VFTableHeaderCell>
                <VFTableHeaderCell>{tr('Staff Name', 'स्टाफ')}</VFTableHeaderCell>
                <VFTableHeaderCell>{tr('Ref', 'संदर्भ')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('Principal', 'मूलधन')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('EMI', 'किस्त')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('Balance', 'शेष')}</VFTableHeaderCell>
                <VFTableHeaderCell align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('Repay', 'भुगतान')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {(loansQuery.data ?? []).map((l) => (
                <VFTableRow key={l.id}>
                  <VFTableCell className="font-mono text-xs text-muted-foreground">{l.employee_code}</VFTableCell>
                  <VFTableCell className="font-semibold">{l.staff_name}</VFTableCell>
                  <VFTableCell className="font-mono text-xs">{l.reference_code}</VFTableCell>
                  <VFTableCell align="right" className="font-mono">{fmtInr(l.principal_amount)}</VFTableCell>
                  <VFTableCell align="right" className="font-mono">{fmtInr(l.monthly_installment)}</VFTableCell>
                  <VFTableCell align="right" className="font-mono font-bold">{fmtInr(l.balance_amount)}</VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge variant={l.status === 'CLOSED' ? 'success' : 'info'}>{l.status}</VFBadge>
                  </VFTableCell>
                  <VFTableCell align="right">
                    {l.status !== 'CLOSED' && (
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="h-7 px-2"
                        disabled={repayLoan.isPending}
                        onClick={() => setConfirmRepay(l)}
                      >
                        {tr('Record EMI', 'किस्त दर्ज करें')}
                      </VFButton>
                    )}
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <VFConfirmDialog
        isOpen={Boolean(confirmRepay)}
        title={tr('Record EMI repayment', 'किस्त भुगतान दर्ज करें')}
        description={
          confirmRepay
            ? tr(
                `Record installment repayment for ${confirmRepay.staff_name} (${confirmRepay.reference_code})? Remaining balance: ${fmtInr(confirmRepay.balance_amount)}.`,
                `${confirmRepay.staff_name} (${confirmRepay.reference_code}) के लिए किस्त दर्ज करें? शेष राशि: ${fmtInr(confirmRepay.balance_amount)}।`,
              )
            : ''
        }
        confirmLabel={tr('Record EMI', 'किस्त दर्ज करें')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
        variant="primary"
        onClose={() => setConfirmRepay(null)}
        onConfirm={() => confirmRepay && repayLoan.mutate(confirmRepay)}
      />
    </div>
  );
}

export function MonthlyAmountsPanel() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const queryClient = useQueryClient();
  const scope = usePayrollScopeKey();
  const now = new Date();

  const staffQuery = useQuery({
    queryKey: ['hr-staff-options-all', ...scope.key],
    enabled: scope.enabled,
    queryFn: ({ signal }) => fetchAllStaffOptions(signal),
  });
  const monthlyQuery = useQuery({
    queryKey: ['payroll-monthly-amounts', ...scope.key],
    enabled: scope.enabled,
    queryFn: async ({ signal }) =>
      extractApiList<MonthlyAmountRow>(await apiClient.get(`${BASE}/monthly-amounts/`, { signal })),
  });

  const [maStaffId, setMaStaffId] = React.useState('');
  const [maYear, setMaYear] = React.useState(String(now.getFullYear()));
  const [maMonth, setMaMonth] = React.useState(String(now.getMonth() + 1));
  const [maType, setMaType] = React.useState<'EARNING' | 'DEDUCTION'>('EARNING');
  const [maLabel, setMaLabel] = React.useState('');
  const [maAmount, setMaAmount] = React.useState('1500');
  const [confirmDelete, setConfirmDelete] = React.useState<MonthlyAmountRow | null>(null);

  const createMonthly = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/monthly-amounts/`, {
        staff_id: maStaffId,
        period_year: Number(maYear),
        period_month: Number(maMonth),
        item_type: maType,
        label: maLabel.trim(),
        amount_inr: maAmount,
      }),
    onSuccess: () => {
      setMaLabel('');
      void queryClient.invalidateQueries({ queryKey: ['payroll-monthly-amounts'] });
      showToast({ type: 'success', title: tr('Monthly amount saved.', 'मासिक राशि सहेजी गई।') });
    },
    onError: (err) => showToast({ type: 'error', title: getErr(err, tr('Failed to save monthly override.', 'मासिक राशि सहेजने में विफल।')) }),
  });

  const deleteMonthly = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/monthly-amounts/${id}/`),
    onSuccess: () => {
      setConfirmDelete(null);
      void queryClient.invalidateQueries({ queryKey: ['payroll-monthly-amounts'] });
      showToast({ type: 'success', title: tr('Monthly override removed.', 'मासिक राशि हटाई गई।') });
    },
    onError: (err) => {
      setConfirmDelete(null);
      showToast({ type: 'error', title: getErr(err, tr('Failed to delete override.', 'हटाने में विफल।')) });
    },
  });

  return (
    <div className="space-y-3">
      <VFCard title={tr('Monthly Amount Settings (Overrides)', 'मासिक राशि सेटिंग्स')} bodyClassName="p-3 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
          <div className="md:col-span-2">
            <VFSelect
              size="sm"
              label={tr('Staff Member', 'स्टाफ सदस्य')}
              value={maStaffId}
              onChange={(e) => setMaStaffId(String(e.target.value))}
              options={[
                {
                  value: '',
                  label: staffQuery.isLoading
                    ? tr('Loading staff...', 'स्टाफ लोड हो रहे हैं...')
                    : tr(`Select staff (${(staffQuery.data ?? []).length})...`, `स्टाफ चुनें (${(staffQuery.data ?? []).length})...`),
                },
                ...(staffQuery.data ?? []).map((s) => ({
                  value: s.id,
                  label: `${s.full_name} (${s.employee_code})`,
                })),
              ]}
            />
          </div>
          <VFInput
            className="h-8"
            type="number"
            min={2000}
            max={2100}
            label={tr('Year', 'वर्ष')}
            value={maYear}
            onChange={(e) => setMaYear(e.target.value)}
          />
          <VFSelect
            size="sm"
            label={tr('Month', 'माह')}
            value={maMonth}
            onChange={(e) => setMaMonth(String(e.target.value))}
            options={PAYROLL_MONTHS.map((m) => ({ value: String(m.value), label: hi ? m.hi : m.en }))}
          />
          <VFSelect
            size="sm"
            label={tr('Type', 'प्रकार')}
            value={maType}
            onChange={(e) => setMaType(e.target.value as 'EARNING' | 'DEDUCTION')}
            options={[
              { value: 'EARNING', label: tr('Earning', 'आय') },
              { value: 'DEDUCTION', label: tr('Deduction', 'कटौती') },
            ]}
          />
          <VFButton
            size="sm"
            className="h-8"
            isLoading={createMonthly.isPending}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            disabled={!maStaffId || !maLabel.trim()}
            onClick={() => createMonthly.mutate()}
          >
            {tr('Add Override', 'जोड़ें')}
          </VFButton>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <VFInput
            className="h-8"
            label={tr('Label', 'विवरण')}
            placeholder="Exam Duty Allowance"
            value={maLabel}
            onChange={(e) => setMaLabel(e.target.value)}
          />
          <VFInput
            className="h-8"
            type="number"
            min={1}
            step="0.01"
            label={tr('Amount (₹)', 'राशि (₹)')}
            value={maAmount}
            onChange={(e) => setMaAmount(e.target.value)}
          />
        </div>

        {monthlyQuery.isError ? (
          <ErrorRetryBanner
            message={getErr(monthlyQuery.error, tr('Failed to load monthly amounts.', 'मासिक राशि लोड नहीं हो सकी।'))}
            retryLabel={tr('Retry', 'पुनः प्रयास')}
            onRetry={() => void monthlyQuery.refetch()}
          />
        ) : monthlyQuery.isLoading ? (
          <VFLoadingTable rows={4} cols={7} />
        ) : (monthlyQuery.data ?? []).length === 0 ? (
          <VFEmptyState
            compact
            title={tr('No monthly overrides configured', 'कोई मासिक राशि नहीं')}
            description={tr('Add one-off monthly allowances or deductions for specific staff members.', 'विशिष्ट स्टाफ के लिए मासिक भत्ते या कटौती जोड़ें।')}
          />
        ) : (
          <VFTable>
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell>{tr('Emp Code', 'आईडी')}</VFTableHeaderCell>
                <VFTableHeaderCell>{tr('Staff Name', 'स्टाफ')}</VFTableHeaderCell>
                <VFTableHeaderCell align="center">{tr('Period', 'अवधि')}</VFTableHeaderCell>
                <VFTableHeaderCell align="center">{tr('Type', 'प्रकार')}</VFTableHeaderCell>
                <VFTableHeaderCell>{tr('Label', 'विवरण')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('Amount', 'राशि')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('Action', 'कार्रवाई')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {(monthlyQuery.data ?? []).map((m) => (
                <VFTableRow key={m.id}>
                  <VFTableCell className="font-mono text-xs text-muted-foreground">{m.employee_code}</VFTableCell>
                  <VFTableCell className="font-semibold">{m.staff_name}</VFTableCell>
                  <VFTableCell align="center" className="font-mono text-xs">
                    {m.period_year}-{String(m.period_month).padStart(2, '0')}
                  </VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge variant={m.item_type === 'EARNING' ? 'success' : 'warning'}>
                      {m.item_type === 'EARNING' ? tr('Earning', 'आय') : tr('Deduction', 'कटौती')}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell>{m.label}</VFTableCell>
                  <VFTableCell align="right" className="font-mono font-bold">{fmtInr(m.amount_inr)}</VFTableCell>
                  <VFTableCell align="right">
                    <VFButton
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-destructive"
                      aria-label={tr('Delete override', 'हटाएं')}
                      onClick={() => setConfirmDelete(m)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </VFButton>
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <VFConfirmDialog
        isOpen={Boolean(confirmDelete)}
        title={tr('Delete monthly override', 'मासिक राशि हटाएं')}
        description={
          confirmDelete
            ? tr(`Remove "${confirmDelete.label}" (${fmtInr(confirmDelete.amount_inr)}) for ${confirmDelete.staff_name}?`, `${confirmDelete.staff_name} के लिए "${confirmDelete.label}" हटाएं?`)
            : ''
        }
        confirmLabel={tr('Delete', 'हटाएं')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
        variant="danger"
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && deleteMonthly.mutate(confirmDelete.id)}
      />
    </div>
  );
}

export function StatutoryTaxPanel() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const queryClient = useQueryClient();
  const scope = usePayrollScopeKey();

  const pfQuery = useQuery({
    queryKey: ['payroll-pf-esic', ...scope.key],
    enabled: scope.enabled,
    queryFn: async ({ signal }) =>
      extractApiList<PfEsicRow>(await apiClient.get(`${BASE}/statutory/pf-esic/`, { signal })),
  });
  const itQuery = useQuery({
    queryKey: ['payroll-income-tax', ...scope.key],
    enabled: scope.enabled,
    queryFn: async ({ signal }) =>
      extractApiList<IncomeTaxSlabRow>(await apiClient.get(`${BASE}/statutory/income-tax/`, { signal })),
  });
  const ptQuery = useQuery({
    queryKey: ['payroll-professional-tax', ...scope.key],
    enabled: scope.enabled,
    queryFn: async ({ signal }) =>
      extractApiList<ProfessionalTaxSlabRow>(await apiClient.get(`${BASE}/statutory/professional-tax/`, { signal })),
  });

  const [pfEnabled, setPfEnabled] = React.useState(true);
  const [pfEmpRate, setPfEmpRate] = React.useState('12.00');
  const [pfEmprRate, setPfEmprRate] = React.useState('12.00');
  const [pfCeiling, setPfCeiling] = React.useState('15000.00');
  const [esicEnabled, setEsicEnabled] = React.useState(true);
  const [esicEmpRate, setEsicEmpRate] = React.useState('0.75');
  const [esicEmprRate, setEsicEmprRate] = React.useState('3.25');
  const [esicCeiling, setEsicCeiling] = React.useState('21000.00');

  const savePfEsic = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/statutory/pf-esic/`, {
        effective_from: new Date().toISOString().slice(0, 10),
        pf_enabled: pfEnabled,
        pf_employee_rate: pfEmpRate,
        pf_employer_rate: pfEmprRate,
        pf_wage_ceiling: pfCeiling,
        esic_enabled: esicEnabled,
        esic_employee_rate: esicEmpRate,
        esic_employer_rate: esicEmprRate,
        esic_wage_ceiling: esicCeiling,
        active: true,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['payroll-pf-esic'] });
      showToast({ type: 'success', title: tr('PF/ESIC setting saved.', 'PF/ESIC सेटिंग सहेजी गई।') });
    },
    onError: (err) => showToast({ type: 'error', title: getErr(err, tr('Failed to save PF/ESIC setting.', 'PF/ESIC सेटिंग सहेजने में विफल।')) }),
  });

  const deletePfEsic = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/statutory/pf-esic/${id}/`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['payroll-pf-esic'] });
      showToast({ type: 'success', title: tr('PF/ESIC rule removed.', 'नियम हटाया गया।') });
    },
    onError: (err) => showToast({ type: 'error', title: getErr(err, tr('Delete failed.', 'हटाने में विफल।')) }),
  });

  const [itFy, setItFy] = React.useState('2026-27');
  const [itRegime, setItRegime] = React.useState('NEW');
  const [itMin, setItMin] = React.useState('400000');
  const [itMax, setItMax] = React.useState('800000');
  const [itRate, setItRate] = React.useState('5');

  const saveItSlab = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/statutory/income-tax/`, {
        financial_year: itFy,
        regime: itRegime,
        effective_from: '2026-04-01',
        min_income: itMin,
        max_income: itMax || null,
        rate_percent: itRate,
        cess_percent: '4.00',
        standard_deduction: '75000.00',
        active: true,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['payroll-income-tax'] });
      showToast({ type: 'success', title: tr('Income tax slab added.', 'आयकर स्लैब जोड़ा गया।') });
    },
    onError: (err) => showToast({ type: 'error', title: getErr(err, tr('Failed to add tax slab.', 'स्लैब जोड़ने में विफल।')) }),
  });

  const deleteItSlab = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/statutory/income-tax/${id}/`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['payroll-income-tax'] });
      showToast({ type: 'success', title: tr('Income tax slab removed.', 'स्लैब हटाया गया।') });
    },
    onError: (err) => showToast({ type: 'error', title: getErr(err, tr('Delete failed.', 'हटाने में विफल।')) }),
  });

  const [ptState, setPtState] = React.useState('Madhya Pradesh');
  const [ptMin, setPtMin] = React.useState('18750');
  const [ptTax, setPtTax] = React.useState('208');

  const savePtSlab = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/statutory/professional-tax/`, {
        state_name: ptState,
        effective_from: '2026-04-01',
        min_monthly_gross: ptMin,
        max_monthly_gross: null,
        tax_amount: ptTax,
        active: true,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['payroll-professional-tax'] });
      showToast({ type: 'success', title: tr('Professional tax slab added.', 'प्रोफेशनल टैक्स स्लैब जोड़ा गया।') });
    },
    onError: (err) => showToast({ type: 'error', title: getErr(err, tr('Failed to add PT slab.', 'PT स्लैब जोड़ने में विफल।')) }),
  });

  const deletePtSlab = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/statutory/professional-tax/${id}/`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['payroll-professional-tax'] });
      showToast({ type: 'success', title: tr('Professional tax slab removed.', 'PT स्लैब हटाया गया।') });
    },
    onError: (err) => showToast({ type: 'error', title: getErr(err, tr('Delete failed.', 'हटाने में विफल।')) }),
  });

  const [prevBasic, setPrevBasic] = React.useState('15000');
  const [prevGross, setPrevGross] = React.useState('50000');
  const [previewResult, setPreviewResult] = React.useState<Record<string, string> | null>(null);

  const runPreview = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<{ data: Record<string, string> }>(`${BASE}/statutory/preview/`, {
        monthly_basic: prevBasic,
        monthly_gross: prevGross,
        financial_year: itFy,
        regime: itRegime,
        state_name: ptState,
      });
      return res.data.data;
    },
    onSuccess: (data) => setPreviewResult(data),
    onError: (err) => showToast({ type: 'error', title: getErr(err, tr('Calculation failed.', 'गणना विफल हुई।')) }),
  });

  return (
    <div className="space-y-3">
      <VFCard
        title={tr('PF / ESIC Statutory Settings', 'PF / ESIC वैधानिक सेटिंग्स')}
        actions={
          <VFButton
            size="sm"
            className="h-8"
            isLoading={savePfEsic.isPending}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => savePfEsic.mutate()}
          >
            {tr('Save PF/ESIC', 'सहेजें')}
          </VFButton>
        }
        bodyClassName="p-3 space-y-3"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="rounded-[4px] border border-border bg-muted/10 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">{tr('Provident Fund (EPF)', 'भविष्य निधि (PF)')}</span>
              <VFCheckbox label={tr('PF Enabled', 'PF सक्रिय')} checked={pfEnabled} onChange={(e) => setPfEnabled(e.target.checked)} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <VFInput className="h-8" type="number" label={tr('Employee Rate (%)', 'कर्मचारी दर (%)')} value={pfEmpRate} onChange={(e) => setPfEmpRate(e.target.value)} />
              <VFInput className="h-8" type="number" label={tr('Employer Rate (%)', 'नियोक्ता दर (%)')} value={pfEmprRate} onChange={(e) => setPfEmprRate(e.target.value)} />
              <VFInput className="h-8" type="number" label={tr('Wage Ceiling (₹)', 'वेतन सीमा')} value={pfCeiling} onChange={(e) => setPfCeiling(e.target.value)} />
            </div>
          </div>

          <div className="rounded-[4px] border border-border bg-muted/10 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">{tr('Employee State Insurance (ESIC)', 'ESIC नियम')}</span>
              <VFCheckbox label={tr('ESIC Enabled', 'ESIC सक्रिय')} checked={esicEnabled} onChange={(e) => setEsicEnabled(e.target.checked)} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <VFInput className="h-8" type="number" label={tr('Employee Rate (%)', 'कर्मचारी दर (%)')} value={esicEmpRate} onChange={(e) => setEsicEmpRate(e.target.value)} />
              <VFInput className="h-8" type="number" label={tr('Employer Rate (%)', 'नियोक्ता दर (%)')} value={esicEmprRate} onChange={(e) => setEsicEmprRate(e.target.value)} />
              <VFInput className="h-8" type="number" label={tr('Wage Ceiling (₹)', 'वेतन सीमा')} value={esicCeiling} onChange={(e) => setEsicCeiling(e.target.value)} />
            </div>
          </div>
        </div>

        {pfQuery.isError ? (
          <ErrorRetryBanner
            message={getErr(pfQuery.error, tr('Failed to load PF/ESIC settings.', 'PF/ESIC सेटिंग लोड नहीं हो सकी।'))}
            retryLabel={tr('Retry', 'पुनः प्रयास')}
            onRetry={() => void pfQuery.refetch()}
          />
        ) : pfQuery.isLoading ? (
          <VFLoadingTable rows={2} cols={6} />
        ) : (pfQuery.data ?? []).length === 0 ? (
          <VFEmptyState compact title={tr('No PF/ESIC rule saved yet', 'अभी तक कोई PF/ESIC नियम सहेजा नहीं गया')} description="" />
        ) : (
          <VFTable>
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell>{tr('Effective From', 'प्रभावी तिथि')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('PF Emp %', 'PF कर्म. %')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('PF Empr %', 'PF नियो. %')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('PF Cap', 'PF सीमा')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('ESIC Emp %', 'ESIC कर्म. %')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('ESIC Empr %', 'ESIC नियो. %')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('ESIC Cap', 'ESIC सीमा')}</VFTableHeaderCell>
                <VFTableHeaderCell align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('Action', 'कार्रवाई')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {(pfQuery.data ?? []).map((rule) => (
                <VFTableRow key={rule.id}>
                  <VFTableCell className="font-mono text-xs">{rule.effective_from}</VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs">{rule.pf_enabled ? `${rule.pf_employee_rate}%` : '—'}</VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs">{rule.pf_enabled ? `${rule.pf_employer_rate}%` : '—'}</VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs">{rule.pf_enabled ? fmtInr(rule.pf_wage_ceiling) : '—'}</VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs">{rule.esic_enabled ? `${rule.esic_employee_rate}%` : '—'}</VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs">{rule.esic_enabled ? `${rule.esic_employer_rate}%` : '—'}</VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs">{rule.esic_enabled ? fmtInr(rule.esic_wage_ceiling) : '—'}</VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge variant={rule.active ? 'success' : 'outline'}>{rule.active ? tr('Active', 'सक्रिय') : tr('Inactive', 'निष्क्रिय')}</VFBadge>
                  </VFTableCell>
                  <VFTableCell align="right">
                    <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deletePfEsic.mutate(rule.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </VFButton>
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <VFCard title={tr('Income Tax Slabs', 'आयकर स्लैब')} bodyClassName="p-3 space-y-2.5">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end">
            <VFInput className="h-8" label={tr('FY', 'वित्त वर्ष')} value={itFy} onChange={(e) => setItFy(e.target.value)} />
            <VFSelect
              size="sm"
              label={tr('Regime', 'व्यवस्था')}
              value={itRegime}
              onChange={(e) => setItRegime(String(e.target.value))}
              options={[
                { value: 'NEW', label: 'New' },
                { value: 'OLD', label: 'Old' },
              ]}
            />
            <VFInput className="h-8" type="number" label={tr('Min', 'न्यूनतम')} value={itMin} onChange={(e) => setItMin(e.target.value)} />
            <VFInput className="h-8" type="number" label={tr('Max (opt)', 'अधिकतम')} value={itMax} onChange={(e) => setItMax(e.target.value)} />
            <VFInput className="h-8" type="number" label={tr('Rate %', 'दर %')} value={itRate} onChange={(e) => setItRate(e.target.value)} />
            <VFButton size="sm" className="h-8" isLoading={saveItSlab.isPending} onClick={() => saveItSlab.mutate()}>
              {tr('Add', 'जोड़ें')}
            </VFButton>
          </div>
          {itQuery.isError ? (
            <ErrorRetryBanner
              message={getErr(itQuery.error, tr('Failed to load income tax slabs.', 'आयकर स्लैब लोड नहीं हो सके।'))}
              retryLabel={tr('Retry', 'पुनः प्रयास')}
              onRetry={() => void itQuery.refetch()}
            />
          ) : (itQuery.data ?? []).length === 0 ? (
            <VFEmptyState compact title={tr('No income tax slabs yet', 'कोई आयकर स्लैब नहीं')} description="" />
          ) : (
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('FY', 'वित्त वर्ष')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Regime', 'व्यवस्था')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Min Income', 'न्यूनतम')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Max Income', 'अधिकतम')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Rate', 'दर')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Action', 'कार्रवाई')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {(itQuery.data ?? []).map((s) => (
                  <VFTableRow key={s.id}>
                    <VFTableCell className="font-mono text-xs font-semibold">{s.financial_year}</VFTableCell>
                    <VFTableCell className="text-xs">{s.regime}</VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs">{fmtInr(s.min_income)}</VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs">{s.max_income ? fmtInr(s.max_income) : '∞'}</VFTableCell>
                    <VFTableCell align="right" className="font-mono font-bold">{s.rate_percent}%</VFTableCell>
                    <VFTableCell align="right">
                      <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteItSlab.mutate(s.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </VFButton>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>

        <VFCard title={tr('Professional Tax Slabs', 'प्रोफेशनल टैक्स स्लैब')} bodyClassName="p-3 space-y-2.5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 items-end">
            <VFInput className="h-8" label={tr('State', 'राज्य')} value={ptState} onChange={(e) => setPtState(e.target.value)} />
            <VFInput className="h-8" type="number" label={tr('Min Gross', 'न्यूनतम सकल')} value={ptMin} onChange={(e) => setPtMin(e.target.value)} />
            <VFInput className="h-8" type="number" label={tr('Tax (₹)', 'कर')} value={ptTax} onChange={(e) => setPtTax(e.target.value)} />
            <VFButton size="sm" className="h-8" isLoading={savePtSlab.isPending} onClick={() => savePtSlab.mutate()}>
              {tr('Add', 'जोड़ें')}
            </VFButton>
          </div>
          {ptQuery.isError ? (
            <ErrorRetryBanner
              message={getErr(ptQuery.error, tr('Failed to load PT slabs.', 'PT स्लैब लोड नहीं हो सके।'))}
              retryLabel={tr('Retry', 'पुनः प्रयास')}
              onRetry={() => void ptQuery.refetch()}
            />
          ) : (ptQuery.data ?? []).length === 0 ? (
            <VFEmptyState compact title={tr('No professional tax slabs yet', 'कोई प्रोफेशनल टैक्स स्लैब नहीं')} description="" />
          ) : (
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('State', 'राज्य')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Min Gross', 'न्यूनतम सकल')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Tax', 'कर')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Action', 'कार्रवाई')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {(ptQuery.data ?? []).map((p) => (
                  <VFTableRow key={p.id}>
                    <VFTableCell className="text-xs font-semibold">{p.state_name}</VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs">{fmtInr(p.min_monthly_gross)}+</VFTableCell>
                    <VFTableCell align="right" className="font-mono font-bold">{fmtInr(p.tax_amount)}</VFTableCell>
                    <VFTableCell align="right">
                      <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deletePtSlab.mutate(p.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </VFButton>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      </div>

      <VFCard title={tr('Statutory Calculator Preview', 'वैधानिक कटौती पूर्वावलोकन')} bodyClassName="p-3 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 items-end">
          <VFInput className="h-8" type="number" label={tr('Monthly Basic (₹)', 'मासिक मूल वेतन')} value={prevBasic} onChange={(e) => setPrevBasic(e.target.value)} />
          <VFInput className="h-8" type="number" label={tr('Monthly Gross (₹)', 'मासिक सकल वेतन')} value={prevGross} onChange={(e) => setPrevGross(e.target.value)} />
          <VFButton
            size="sm"
            className="h-8"
            isLoading={runPreview.isPending}
            leftIcon={<Calculator className="h-3.5 w-3.5" />}
            onClick={() => runPreview.mutate()}
          >
            {tr('Calculate Deductions', 'गणना करें')}
          </VFButton>
        </div>
        {previewResult && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <VFStatCard title={tr('PF (Employee)', 'PF (कर्मचारी)')} value={fmtInr(previewResult.pf_employee)} accentColor="blue" icon={<Wallet className="h-4 w-4" />} />
            <VFStatCard title={tr('ESIC (Employee)', 'ESIC (कर्मचारी)')} value={fmtInr(previewResult.esic_employee)} accentColor="emerald" icon={<Wallet className="h-4 w-4" />} />
            <VFStatCard title={tr('Professional Tax', 'प्रोफेशनल टैक्स')} value={fmtInr(previewResult.professional_tax)} accentColor="amber" icon={<Landmark className="h-4 w-4" />} />
            <VFStatCard title={tr('Monthly TDS', 'मासिक TDS')} value={fmtInr(previewResult.monthly_tds)} accentColor="purple" icon={<Calculator className="h-4 w-4" />} />
          </div>
        )}
      </VFCard>
    </div>
  );
}

export function PayrollReportsPanel() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const scope = usePayrollScopeKey();
  const now = React.useMemo(() => new Date(), []);
  const [year, setYear] = React.useState(String(now.getFullYear()));
  const [month, setMonth] = React.useState(String(now.getMonth() + 1));

  const bankPayoutQuery = useQuery({
    queryKey: ['payroll-bank-payout', ...scope.key, year, month],
    enabled: scope.enabled,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<{
        data: {
          rows: Array<{
            payslip_number: string;
            employee_code: string;
            staff_name: string;
            department_name: string;
            bank_name: string;
            bank_ifsc: string;
            bank_account_masked: string;
            net_pay_inr: string;
            status: string;
          }>;
          total_net_pay_inr: string;
          count: number;
        };
      }>(`${BASE}/reports/bank-payout/`, { params: { year, month }, signal });
      return res.data.data;
    },
  });

  const consolidationQuery = useQuery({
    queryKey: ['payroll-consolidation', ...scope.key, year, month],
    enabled: scope.enabled,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<{
        data: {
          summary?: {
            run_count: number;
            staff_count: number;
            total_gross_inr: string;
            total_deductions_inr: string;
            total_net_pay_inr: string;
          };
          by_department: Array<{
            department_name: string;
            staff_count: number;
            base_salary_inr: string;
            total_earnings_inr: string;
            total_deductions_inr: string;
            net_pay_inr: string;
          }>;
          by_head?: Array<{
            item_type: string;
            label: string;
            amount_inr: string;
            count: number;
          }>;
        };
      }>(`${BASE}/reports/consolidation/`, { params: { year, month }, signal });
      return res.data.data;
    },
  });

  const downloadCsv = async (endpoint: string, filename: string) => {
    try {
      const res = await apiClient.get<string>(`${BASE}/reports/${endpoint}/`, {
        params: { year, month, export: 'csv' },
        responseType: 'text',
      });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast({ type: 'success', title: tr('CSV downloaded.', 'CSV डाउनलोड हुई।') });
    } catch (err) {
      showToast({ type: 'error', title: getErr(err, tr('CSV export failed.', 'CSV निर्यात विफल रहा।')) });
    }
  };

  const bankRows = bankPayoutQuery.data?.rows ?? [];
  const deptRows = consolidationQuery.data?.by_department ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1 min-w-[260px]">
          <VFStatCard
            title={tr('Staff in Period', 'कुल स्टाफ')}
            value={bankPayoutQuery.data?.count ?? 0}
            accentColor="blue"
            icon={<Users className="h-4 w-4" />}
          />
          <VFStatCard
            title={tr('Total Net Payout', 'कुल शुद्ध भुगतान')}
            value={fmtInr(bankPayoutQuery.data?.total_net_pay_inr)}
            accentColor="emerald"
            icon={<Wallet className="h-4 w-4" />}
          />
          <VFStatCard
            title={tr('Departments', 'विभाग')}
            value={deptRows.length}
            accentColor="amber"
            icon={<Landmark className="h-4 w-4" />}
          />
          <VFStatCard
            title={tr('Selected Period', 'चयनित अवधि')}
            value={`${PAYROLL_MONTHS.find((m) => String(m.value) === month)?.[hi ? 'hi' : 'en'] ?? month} ${year}`}
            accentColor="purple"
            icon={<Calculator className="h-4 w-4" />}
          />
        </div>
        <div className="flex items-end gap-2 shrink-0">
          <div className="w-24">
            <VFInput className="h-8" type="number" min={2000} max={2100} label={tr('Year', 'वर्ष')} value={year} onChange={(e) => setYear(e.target.value)} />
          </div>
          <div className="w-36">
            <VFSelect
              size="sm"
              label={tr('Month', 'माह')}
              value={month}
              onChange={(e) => setMonth(String(e.target.value))}
              options={PAYROLL_MONTHS.map((m) => ({ value: String(m.value), label: hi ? m.hi : m.en }))}
            />
          </div>
        </div>
      </div>

      <VFCard
        title={tr('Bank Payout Report', 'बैंक भुगतान रिपोर्ट')}
        actions={
          <VFButton
            size="sm"
            className="h-8"
            disabled={bankRows.length === 0}
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={() => void downloadCsv('bank-payout', `bank-payout-${year}-${month.padStart(2, '0')}.csv`)}
          >
            {tr('Export CSV', 'CSV निर्यात')}
          </VFButton>
        }
        bodyClassName="p-0"
      >
        {bankPayoutQuery.isError ? (
          <div className="p-3">
            <ErrorRetryBanner
              message={getErr(bankPayoutQuery.error, tr('Failed to load bank payout report.', 'बैंक भुगतान रिपोर्ट लोड नहीं हो सकी।'))}
              retryLabel={tr('Retry', 'पुनः प्रयास')}
              onRetry={() => void bankPayoutQuery.refetch()}
            />
          </div>
        ) : bankPayoutQuery.isLoading ? (
          <div className="p-3"><VFLoadingTable rows={4} cols={7} /></div>
        ) : bankRows.length === 0 ? (
          <div className="p-6">
            <VFEmptyState
              compact
              title={tr('No bank payout rows for selected period', 'चयनित अवधि के लिए कोई डेटा नहीं')}
              description={tr('Create a payroll run for this month in Runs & Payslips first.', 'पहले "वेतन रन व पेस्लिप" में इस माह का वेतन रन बनाएं।')}
            />
          </div>
        ) : (
          <VFTable>
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell>{tr('Payslip #', 'पेस्लिप #')}</VFTableHeaderCell>
                <VFTableHeaderCell>{tr('Emp Code', 'आईडी')}</VFTableHeaderCell>
                <VFTableHeaderCell>{tr('Staff Name', 'स्टाफ')}</VFTableHeaderCell>
                <VFTableHeaderCell>{tr('Bank', 'बैंक')}</VFTableHeaderCell>
                <VFTableHeaderCell>{tr('IFSC', 'IFSC')}</VFTableHeaderCell>
                <VFTableHeaderCell>{tr('Account', 'खाता')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('Net Pay', 'शुद्ध वेतन')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {bankRows.map((r) => (
                <VFTableRow key={r.payslip_number}>
                  <VFTableCell className="font-mono text-xs">{r.payslip_number}</VFTableCell>
                  <VFTableCell className="font-mono text-xs text-muted-foreground">{r.employee_code}</VFTableCell>
                  <VFTableCell className="font-semibold">{r.staff_name}</VFTableCell>
                  <VFTableCell className="text-xs">{r.bank_name || '—'}</VFTableCell>
                  <VFTableCell className="font-mono text-xs">{r.bank_ifsc || '—'}</VFTableCell>
                  <VFTableCell className="font-mono text-xs">{r.bank_account_masked || '—'}</VFTableCell>
                  <VFTableCell align="right" className="font-mono font-bold">{fmtInr(r.net_pay_inr)}</VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <VFCard
        title={tr('Salary Consolidation Report (Department Summary)', 'वेतन समेकन रिपोर्ट')}
        actions={
          <VFButton
            size="sm"
            className="h-8"
            disabled={deptRows.length === 0}
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={() => void downloadCsv('consolidation', `salary-consolidation-${year}-${month.padStart(2, '0')}.csv`)}
          >
            {tr('Export CSV', 'CSV निर्यात')}
          </VFButton>
        }
        bodyClassName="p-0"
      >
        {consolidationQuery.isError ? (
          <div className="p-3">
            <ErrorRetryBanner
              message={getErr(consolidationQuery.error, tr('Failed to load salary consolidation report.', 'वेतन समेकन रिपोर्ट लोड नहीं हो सकी।'))}
              retryLabel={tr('Retry', 'पुनः प्रयास')}
              onRetry={() => void consolidationQuery.refetch()}
            />
          </div>
        ) : consolidationQuery.isLoading ? (
          <div className="p-3"><VFLoadingTable rows={4} cols={5} /></div>
        ) : deptRows.length === 0 ? (
          <div className="p-6">
            <VFEmptyState
              compact
              title={tr('No consolidation rows for selected period', 'चयनित अवधि के लिए कोई डेटा नहीं')}
              description=""
            />
          </div>
        ) : (
          <VFTable>
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell>{tr('Department', 'विभाग')}</VFTableHeaderCell>
                <VFTableHeaderCell align="center">{tr('Staff', 'स्टाफ')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('Gross', 'सकल')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('Deductions', 'कटौती')}</VFTableHeaderCell>
                <VFTableHeaderCell align="right">{tr('Net Pay', 'शुद्ध वेतन')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {deptRows.map((d) => (
                <VFTableRow key={d.department_name}>
                  <VFTableCell className="font-semibold">{d.department_name}</VFTableCell>
                  <VFTableCell align="center">{d.staff_count}</VFTableCell>
                  <VFTableCell align="right" className="font-mono">{fmtInr(d.total_earnings_inr)}</VFTableCell>
                  <VFTableCell align="right" className="font-mono">{fmtInr(d.total_deductions_inr)}</VFTableCell>
                  <VFTableCell align="right" className="font-mono font-bold">{fmtInr(d.net_pay_inr)}</VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>
    </div>
  );
}
