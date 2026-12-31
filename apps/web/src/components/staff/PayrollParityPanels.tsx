import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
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
  VFTabs,
} from '@vidyafloww/ui';
import { Calculator, Download, Landmark, Plus, RefreshCw, Trash2, Wallet } from 'lucide-react';
import { showToast } from '../../layouts/ToastContainer';
import { useTranslation } from '../../hooks/useTranslation';

const BASE = '/api/v1/staff/payroll';

interface SalaryHeadRow {
  id: string;
  code: string;
  name: string;
  head_type: 'EARNING' | 'DEDUCTION';
  calculation_type: string;
  default_value: string;
  taxable: boolean;
  is_statutory: boolean;
}

interface SalaryStructureRow {
  id: string;
  code: string;
  name: string;
  salary_type_name: string;
  lines: Array<{
    id: string;
    head_code: string;
    head_name: string;
    head_type: string;
    calculation_type: string;
    default_amount: string;
    percent: string;
  }>;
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

export function PayrollSetupPanel() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = React.useState<'heads' | 'structures' | 'loans' | 'monthly'>('heads');

  const staffQuery = useQuery({
    queryKey: ['hr-staff-options'],
    queryFn: async () =>
      extractApiList<StaffOption>(await apiClient.get('/api/v1/staff/', { params: { page: 1, page_size: 100 } })),
  });
  const headsQuery = useQuery({
    queryKey: ['payroll-heads'],
    queryFn: async () => extractApiList<SalaryHeadRow>(await apiClient.get(`${BASE}/heads/`)),
  });
  const structuresQuery = useQuery({
    queryKey: ['payroll-structures'],
    queryFn: async () => extractApiList<SalaryStructureRow>(await apiClient.get(`${BASE}/structures/`)),
  });
  const loansQuery = useQuery({
    queryKey: ['payroll-loans'],
    queryFn: async () => extractApiList<LoanRow>(await apiClient.get(`${BASE}/loans/`)),
  });
  const monthlyQuery = useQuery({
    queryKey: ['payroll-monthly-amounts'],
    queryFn: async () => extractApiList<MonthlyAmountRow>(await apiClient.get(`${BASE}/monthly-amounts/`)),
  });

  // ─── Salary Head Form ────────────────────────────────────────────────────
  const [headCode, setHeadCode] = React.useState('');
  const [headName, setHeadName] = React.useState('');
  const [headType, setHeadType] = React.useState<'EARNING' | 'DEDUCTION'>('EARNING');
  const [headCalc, setHeadCalc] = React.useState('FIXED');
  const [headDefault, setHeadDefault] = React.useState('0');

  const createHead = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/heads/`, {
        code: headCode.trim().toUpperCase(),
        name: headName.trim(),
        head_type: headType,
        calculation_type: headCalc,
        default_value: headDefault || '0',
      }),
    onSuccess: () => {
      setHeadCode('');
      setHeadName('');
      queryClient.invalidateQueries({ queryKey: ['payroll-heads'] });
      showToast({ type: 'success', title: tr('Salary head created.', 'वेतन मद बनाया गया।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message }),
  });

  const deleteHead = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/heads/${id}/`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['payroll-heads'] }),
    onError: (err: Error) => showToast({ type: 'error', title: err.message }),
  });

  // ─── Salary Structure Form ───────────────────────────────────────────────
  const [structCode, setStructCode] = React.useState('');
  const [structName, setStructName] = React.useState('');
  const [structHeadId, setStructHeadId] = React.useState('');
  const [structAmt, setStructAmt] = React.useState('25000');

  const createStructure = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/structures/`, {
        code: structCode.trim().toUpperCase(),
        name: structName.trim(),
        line_inputs: structHeadId
          ? [{ salary_head_id: structHeadId, calculation_type: 'FIXED', default_amount: structAmt || '0', percent: '0', sort_order: 1 }]
          : [],
      }),
    onSuccess: () => {
      setStructCode('');
      setStructName('');
      queryClient.invalidateQueries({ queryKey: ['payroll-structures'] });
      showToast({ type: 'success', title: tr('Salary structure created.', 'वेतन संरचना बनाई गई।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message }),
  });

  const deleteStructure = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/structures/${id}/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payroll-structures'] });
      showToast({ type: 'success', title: tr('Salary structure removed.', 'वेतन संरचना हटाई गई।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message }),
  });

  // ─── Loan / Advance Form ─────────────────────────────────────────────────
  const [loanStaffId, setLoanStaffId] = React.useState('');
  const [loanType, setLoanType] = React.useState('ADVANCE');
  const [loanRef, setLoanRef] = React.useState('');
  const [loanPrincipal, setLoanPrincipal] = React.useState('10000');
  const [loanTenure, setLoanTenure] = React.useState('5');

  const createLoan = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/loans/`, {
        staff_id: loanStaffId,
        loan_type: loanType,
        reference_code: loanRef.trim(),
        principal_amount: loanPrincipal,
        tenure_months: Number(loanTenure || 1),
        disbursed_date: new Date().toISOString().slice(0, 10),
      }),
    onSuccess: () => {
      setLoanRef('');
      queryClient.invalidateQueries({ queryKey: ['payroll-loans'] });
      showToast({ type: 'success', title: tr('Loan/Advance recorded.', 'ऋण/अग्रिम दर्ज हुआ।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message }),
  });

  const repayLoan = useMutation({
    mutationFn: async ({ id, amount }: { id: string; amount: string }) =>
      apiClient.post(`${BASE}/loans/${id}/repay/`, { amount, notes: 'Installment repayment' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payroll-loans'] });
      showToast({ type: 'success', title: tr('Repayment recorded.', 'किस्त दर्ज की गई।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message }),
  });

  // ─── Monthly Amount Form ─────────────────────────────────────────────────
  const [maStaffId, setMaStaffId] = React.useState('');
  const [maYear, setMaYear] = React.useState(String(new Date().getFullYear()));
  const [maMonth, setMaMonth] = React.useState(String(new Date().getMonth() + 1));
  const [maType, setMaType] = React.useState<'EARNING' | 'DEDUCTION'>('EARNING');
  const [maLabel, setMaLabel] = React.useState('');
  const [maAmount, setMaAmount] = React.useState('1500');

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
      queryClient.invalidateQueries({ queryKey: ['payroll-monthly-amounts'] });
      showToast({ type: 'success', title: tr('Monthly amount saved.', 'मासिक राशि सहेजी गई।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message }),
  });

  const deleteMonthly = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/monthly-amounts/${id}/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payroll-monthly-amounts'] });
      showToast({ type: 'success', title: tr('Monthly override removed.', 'मासिक राशि हटाई गई।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message }),
  });

  return (
    <div className="space-y-3">
      <VFTabs
        variant="pills"
        activeTabId={subTab}
        onTabChange={(id) => setSubTab(id as typeof subTab)}
        items={[
          { id: 'heads', label: tr('Salary Head Master', 'वेतन मद मास्टर') },
          { id: 'structures', label: tr('Salary Structure Master', 'वेतन संरचना मास्टर') },
          { id: 'loans', label: tr('Loans & Advances', 'ऋण व अग्रिम') },
          { id: 'monthly', label: tr('Monthly Amount Settings', 'मासिक राशि सेटिंग्स') },
        ]}
      />

      {subTab === 'heads' && (
        <VFCard title={tr('Salary Head Master', 'वेतन मद मास्टर')} bodyClassName="p-3 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
            <VFInput className="h-8" label={tr('Code', 'कोड')} placeholder="HRA" value={headCode} onChange={(e) => setHeadCode(e.target.value)} />
            <div className="md:col-span-2">
              <VFInput className="h-8" label={tr('Name', 'नाम')} placeholder="House Rent Allowance" value={headName} onChange={(e) => setHeadName(e.target.value)} />
            </div>
            <VFSelect
              size="sm"
              label={tr('Type', 'प्रकार')}
              value={headType}
              onChange={(e) => setHeadType(e.target.value as 'EARNING' | 'DEDUCTION')}
              options={[
                { value: 'EARNING', label: 'Earning' },
                { value: 'DEDUCTION', label: 'Deduction' },
              ]}
            />
            <VFSelect
              size="sm"
              label={tr('Calculation', 'गणना')}
              value={headCalc}
              onChange={(e) => setHeadCalc(String(e.target.value))}
              options={[
                { value: 'FIXED', label: 'Fixed' },
                { value: 'PERCENT_OF_BASIC', label: '% of Basic' },
                { value: 'PERCENT_OF_GROSS', label: '% of Gross' },
              ]}
            />
            <VFButton size="sm" className="h-8" leftIcon={<Plus className="h-3.5 w-3.5" />} disabled={!headCode || !headName} onClick={() => createHead.mutate()}>
              {tr('Add Head', 'मद जोड़ें')}
            </VFButton>
          </div>
          <div className="max-w-xs">
            <VFInput className="h-8" type="number" label={tr('Default Value (INR / %)', 'डिफ़ॉल्ट मान')} value={headDefault} onChange={(e) => setHeadDefault(e.target.value)} />
          </div>

          {headsQuery.isError ? (
            <div role="alert" className="flex items-center justify-between gap-2 rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <span>{tr('Failed to load salary heads.', 'वेतन मद लोड नहीं हो सके।')}</span>
              <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs bg-white" leftIcon={<RefreshCw className="h-3 w-3" />} onClick={() => void headsQuery.refetch()}>
                {tr('Retry', 'पुनः प्रयास')}
              </VFButton>
            </div>
          ) : headsQuery.isLoading ? (
            <VFLoadingTable rows={3} cols={5} />
          ) : (headsQuery.data ?? []).length === 0 ? (
            <VFEmptyState compact description="" title={tr('No salary heads configured', 'कोई वेतन मद नहीं')} />
          ) : (
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Name', 'नाम')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Type', 'प्रकार')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Calc', 'गणना')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Default', 'डिफ़ॉल्ट')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Action', 'कार्रवाई')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {(headsQuery.data ?? []).map((h) => (
                  <VFTableRow key={h.id}>
                    <VFTableCell className="font-mono font-bold text-xs">{h.code}</VFTableCell>
                    <VFTableCell className="font-semibold">{h.name}</VFTableCell>
                    <VFTableCell align="center"><VFBadge variant={h.head_type === 'EARNING' ? 'success' : 'warning'}>{h.head_type}</VFBadge></VFTableCell>
                    <VFTableCell align="center" className="text-xs">{h.calculation_type}</VFTableCell>
                    <VFTableCell align="right" className="font-mono">{h.default_value}</VFTableCell>
                    <VFTableCell align="right">
                      <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteHead.mutate(h.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </VFButton>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}

      {subTab === 'structures' && (
        <VFCard title={tr('Salary Structure Master', 'वेतन संरचना मास्टर')} bodyClassName="p-3 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2 items-end">
            <VFInput className="h-8" label={tr('Code', 'कोड')} placeholder="STD_TEACH" value={structCode} onChange={(e) => setStructCode(e.target.value)} />
            <VFInput className="h-8" label={tr('Structure Name', 'संरचना नाम')} placeholder="Standard Teaching" value={structName} onChange={(e) => setStructName(e.target.value)} />
            <VFSelect
              size="sm"
              label={tr('Primary Head', 'मुख्य मद')}
              value={structHeadId}
              onChange={(e) => setStructHeadId(String(e.target.value))}
              options={[
                { value: '', label: tr('Optional head...', 'मद चुनें...') },
                ...(headsQuery.data ?? []).map((h) => ({ value: h.id, label: `${h.name} (${h.code})` })),
              ]}
            />
            <VFInput className="h-8" type="number" label={tr('Amount (INR)', 'राशि')} value={structAmt} onChange={(e) => setStructAmt(e.target.value)} />
            <VFButton size="sm" className="h-8" leftIcon={<Plus className="h-3.5 w-3.5" />} disabled={!structCode || !structName} onClick={() => createStructure.mutate()}>
              {tr('Create Structure', 'संरचना बनाएं')}
            </VFButton>
          </div>
          {(structuresQuery.data ?? []).length === 0 ? (
            <VFEmptyState compact description="" title={tr('No salary structures yet', 'कोई वेतन संरचना नहीं')} />
          ) : (
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Name', 'नाम')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Lines', 'मदें')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Action', 'कार्रवाई')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {(structuresQuery.data ?? []).map((s) => (
                  <VFTableRow key={s.id}>
                    <VFTableCell className="font-mono font-bold text-xs">{s.code}</VFTableCell>
                    <VFTableCell className="font-semibold">{s.name}</VFTableCell>
                    <VFTableCell className="text-xs">{s.lines.map((l) => `${l.head_code}: ₹${l.default_amount}`).join(', ') || '—'}</VFTableCell>
                    <VFTableCell align="right">
                      <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteStructure.mutate(s.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </VFButton>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}

      {subTab === 'loans' && (
        <VFCard title={tr('Employee Loan & Advance Setup', 'कर्मचारी ऋण व अग्रिम सेटअप')} bodyClassName="p-3 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
            <div className="md:col-span-2">
              <VFSelect
                size="sm"
                label={tr('Staff', 'स्टाफ')}
                value={loanStaffId}
                onChange={(e) => setLoanStaffId(String(e.target.value))}
                options={[{ value: '', label: tr('Select staff...', 'स्टाफ चुनें...') }, ...(staffQuery.data ?? []).map((s) => ({ value: s.id, label: `${s.full_name} (${s.employee_code})` }))]}
              />
            </div>
            <VFSelect
              size="sm"
              label={tr('Type', 'प्रकार')}
              value={loanType}
              onChange={(e) => setLoanType(String(e.target.value))}
              options={[
                { value: 'ADVANCE', label: 'Salary Advance' },
                { value: 'LOAN', label: 'Staff Loan' },
              ]}
            />
            <VFInput className="h-8" label={tr('Ref Code', 'संदर्भ कोड')} placeholder="ADV-2026-01" value={loanRef} onChange={(e) => setLoanRef(e.target.value)} />
            <VFInput className="h-8" type="number" label={tr('Principal (INR)', 'मूलधन')} value={loanPrincipal} onChange={(e) => setLoanPrincipal(e.target.value)} />
            <VFButton size="sm" className="h-8" leftIcon={<Plus className="h-3.5 w-3.5" />} disabled={!loanStaffId || !loanRef} onClick={() => createLoan.mutate()}>
              {tr('Add Loan', 'ऋण जोड़ें')}
            </VFButton>
          </div>
          <div className="max-w-xs">
            <VFInput className="h-8" type="number" label={tr('Tenure (Months)', 'अवधि (माह)')} value={loanTenure} onChange={(e) => setLoanTenure(e.target.value)} />
          </div>

          {(loansQuery.data ?? []).length === 0 ? (
            <VFEmptyState compact description="" title={tr('No loans or advances recorded', 'कोई ऋण या अग्रिम दर्ज नहीं')} />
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
                    <VFTableCell align="right" className="font-mono">₹{l.principal_amount}</VFTableCell>
                    <VFTableCell align="right" className="font-mono">₹{l.monthly_installment}</VFTableCell>
                    <VFTableCell align="right" className="font-mono font-bold">₹{l.balance_amount}</VFTableCell>
                    <VFTableCell align="center"><VFBadge variant={l.status === 'CLOSED' ? 'success' : 'info'}>{l.status}</VFBadge></VFTableCell>
                    <VFTableCell align="right">
                      {l.status !== 'CLOSED' && (
                        <VFButton size="sm" variant="outline" className="h-7 px-2" onClick={() => repayLoan.mutate({ id: l.id, amount: l.monthly_installment })}>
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
      )}

      {subTab === 'monthly' && (
        <VFCard title={tr('Monthly Amount Settings (Overrides)', 'मासिक राशि सेटिंग्स')} bodyClassName="p-3 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
            <div className="md:col-span-2">
              <VFSelect
                size="sm"
                label={tr('Staff', 'स्टाफ')}
                value={maStaffId}
                onChange={(e) => setMaStaffId(String(e.target.value))}
                options={[{ value: '', label: tr('Select staff...', 'स्टाफ चुनें...') }, ...(staffQuery.data ?? []).map((s) => ({ value: s.id, label: `${s.full_name} (${s.employee_code})` }))]}
              />
            </div>
            <VFInput className="h-8" type="number" label={tr('Year', 'वर्ष')} value={maYear} onChange={(e) => setMaYear(e.target.value)} />
            <VFInput className="h-8" type="number" min={1} max={12} label={tr('Month', 'माह')} value={maMonth} onChange={(e) => setMaMonth(e.target.value)} />
            <VFSelect
              size="sm"
              label={tr('Type', 'प्रकार')}
              value={maType}
              onChange={(e) => setMaType(e.target.value as 'EARNING' | 'DEDUCTION')}
              options={[
                { value: 'EARNING', label: 'Earning' },
                { value: 'DEDUCTION', label: 'Deduction' },
              ]}
            />
            <VFButton size="sm" className="h-8" leftIcon={<Plus className="h-3.5 w-3.5" />} disabled={!maStaffId || !maLabel} onClick={() => createMonthly.mutate()}>
              {tr('Add Override', 'जोड़ें')}
            </VFButton>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <VFInput className="h-8" label={tr('Label', 'विवरण')} placeholder="Exam Duty Allowance" value={maLabel} onChange={(e) => setMaLabel(e.target.value)} />
            <VFInput className="h-8" type="number" label={tr('Amount (INR)', 'राशि')} value={maAmount} onChange={(e) => setMaAmount(e.target.value)} />
          </div>
          {(monthlyQuery.data ?? []).length === 0 ? (
            <VFEmptyState compact description="" title={tr('No monthly overrides configured', 'कोई मासिक राशि नहीं')} />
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
                    <VFTableCell align="center" className="font-mono text-xs">{m.period_year}-{String(m.period_month).padStart(2, '0')}</VFTableCell>
                    <VFTableCell align="center"><VFBadge variant={m.item_type === 'EARNING' ? 'success' : 'warning'}>{m.item_type}</VFBadge></VFTableCell>
                    <VFTableCell>{m.label}</VFTableCell>
                    <VFTableCell align="right" className="font-mono font-bold">₹{m.amount_inr}</VFTableCell>
                    <VFTableCell align="right">
                      <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteMonthly.mutate(m.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </VFButton>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}
    </div>
  );
}

export function StatutoryTaxPanel() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const queryClient = useQueryClient();

  const pfQuery = useQuery({
    queryKey: ['payroll-pf-esic'],
    queryFn: async () => extractApiList<PfEsicRow>(await apiClient.get(`${BASE}/statutory/pf-esic/`)),
  });
  const itQuery = useQuery({
    queryKey: ['payroll-income-tax'],
    queryFn: async () => extractApiList<IncomeTaxSlabRow>(await apiClient.get(`${BASE}/statutory/income-tax/`)),
  });
  const ptQuery = useQuery({
    queryKey: ['payroll-professional-tax'],
    queryFn: async () => extractApiList<ProfessionalTaxSlabRow>(await apiClient.get(`${BASE}/statutory/professional-tax/`)),
  });

  // PF/ESIC Form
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
      queryClient.invalidateQueries({ queryKey: ['payroll-pf-esic'] });
      showToast({ type: 'success', title: tr('PF/ESIC setting saved.', 'PF/ESIC सेटिंग सहेजी गई।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message }),
  });

  const deletePfEsic = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/statutory/pf-esic/${id}/`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['payroll-pf-esic'] }),
    onError: (err: Error) => showToast({ type: 'error', title: err.message }),
  });

  // Income Tax Slab Form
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
      queryClient.invalidateQueries({ queryKey: ['payroll-income-tax'] });
      showToast({ type: 'success', title: tr('Income tax slab added.', 'आयकर स्लैब जोड़ा गया।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message }),
  });

  const deleteItSlab = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/statutory/income-tax/${id}/`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['payroll-income-tax'] }),
    onError: (err: Error) => showToast({ type: 'error', title: err.message }),
  });

  // Professional Tax Slab Form
  const [ptState, setPtState] = React.useState('Maharashtra');
  const [ptMin, setPtMin] = React.useState('15000');
  const [ptTax, setPtTax] = React.useState('200');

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
      queryClient.invalidateQueries({ queryKey: ['payroll-professional-tax'] });
      showToast({ type: 'success', title: tr('Professional tax slab added.', 'प्रोफेशनल टैक्स स्लैब जोड़ा गया।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message }),
  });

  const deletePtSlab = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/statutory/professional-tax/${id}/`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['payroll-professional-tax'] }),
    onError: (err: Error) => showToast({ type: 'error', title: err.message }),
  });

  // Statutory Preview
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
    onError: (err: Error) => showToast({ type: 'error', title: err.message }),
  });

  return (
    <div className="space-y-3">
      <VFCard
        title={tr('PF / ESIC Statutory Settings', 'PF / ESIC वैधानिक सेटिंग्स')}
        actions={
          <VFButton size="sm" className="h-8" leftIcon={<Plus className="h-3.5 w-3.5" />} disabled={savePfEsic.isPending} onClick={() => savePfEsic.mutate()}>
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
              <VFInput className="h-8" type="number" label={tr('Wage Ceiling (INR)', 'वेतन सीमा')} value={pfCeiling} onChange={(e) => setPfCeiling(e.target.value)} />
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
              <VFInput className="h-8" type="number" label={tr('Wage Ceiling (INR)', 'वेतन सीमा')} value={esicCeiling} onChange={(e) => setEsicCeiling(e.target.value)} />
            </div>
          </div>
        </div>

        {(pfQuery.data ?? []).length > 0 && (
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
                  <VFTableCell align="right" className="font-mono text-xs">{rule.pf_enabled ? `₹${rule.pf_wage_ceiling}` : '—'}</VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs">{rule.esic_enabled ? `${rule.esic_employee_rate}%` : '—'}</VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs">{rule.esic_enabled ? `${rule.esic_employer_rate}%` : '—'}</VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs">{rule.esic_enabled ? `₹${rule.esic_wage_ceiling}` : '—'}</VFTableCell>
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
            <VFButton size="sm" className="h-8" onClick={() => saveItSlab.mutate()}>{tr('Add', 'जोड़ें')}</VFButton>
          </div>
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
                  <VFTableCell align="right" className="font-mono text-xs">{s.min_income}</VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs">{s.max_income || '∞'}</VFTableCell>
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
        </VFCard>

        <VFCard title={tr('Professional Tax Slabs', 'प्रोफेशनल टैक्स स्लैब')} bodyClassName="p-3 space-y-2.5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 items-end">
            <VFInput className="h-8" label={tr('State', 'राज्य')} value={ptState} onChange={(e) => setPtState(e.target.value)} />
            <VFInput className="h-8" type="number" label={tr('Min Gross', 'न्यूनतम सकल')} value={ptMin} onChange={(e) => setPtMin(e.target.value)} />
            <VFInput className="h-8" type="number" label={tr('Tax (INR)', 'कर')} value={ptTax} onChange={(e) => setPtTax(e.target.value)} />
            <VFButton size="sm" className="h-8" onClick={() => savePtSlab.mutate()}>{tr('Add', 'जोड़ें')}</VFButton>
          </div>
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
                  <VFTableCell align="right" className="font-mono text-xs">₹{p.min_monthly_gross}+</VFTableCell>
                  <VFTableCell align="right" className="font-mono font-bold">₹{p.tax_amount}</VFTableCell>
                  <VFTableCell align="right">
                    <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deletePtSlab.mutate(p.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </VFButton>
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        </VFCard>
      </div>

      <VFCard title={tr('Statutory Calculator Preview', 'वैधानिक कटौती पूर्वावलोकन')} bodyClassName="p-3 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 items-end">
          <VFInput className="h-8" type="number" label={tr('Monthly Basic (INR)', 'मासिक मूल वेतन')} value={prevBasic} onChange={(e) => setPrevBasic(e.target.value)} />
          <VFInput className="h-8" type="number" label={tr('Monthly Gross (INR)', 'मासिक सकल वेतन')} value={prevGross} onChange={(e) => setPrevGross(e.target.value)} />
          <VFButton size="sm" className="h-8" leftIcon={<Calculator className="h-3.5 w-3.5" />} onClick={() => runPreview.mutate()}>
            {tr('Calculate Deductions', 'गणना करें')}
          </VFButton>
        </div>
        {previewResult && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <VFStatCard title="PF (Employee)" value={`₹${previewResult.pf_employee ?? '0.00'}`} accentColor="none" icon={<Wallet className="h-4 w-4" />} />
            <VFStatCard title="ESIC (Employee)" value={`₹${previewResult.esic_employee ?? '0.00'}`} accentColor="none" icon={<Wallet className="h-4 w-4" />} />
            <VFStatCard title="Professional Tax" value={`₹${previewResult.professional_tax ?? '0.00'}`} accentColor="none" icon={<Landmark className="h-4 w-4" />} />
            <VFStatCard title="Monthly TDS" value={`₹${previewResult.monthly_tds ?? '0.00'}`} accentColor="none" icon={<Calculator className="h-4 w-4" />} />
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
  const now = React.useMemo(() => new Date(), []);
  const [year, setYear] = React.useState(String(now.getFullYear()));
  const [month, setMonth] = React.useState(String(now.getMonth() + 1));

  const bankPayoutQuery = useQuery({
    queryKey: ['payroll-bank-payout', year, month],
    queryFn: async () => {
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
        };
      }>(`${BASE}/reports/bank-payout/`, { params: { year, month } });
      return res.data.data;
    },
  });

  const consolidationQuery = useQuery({
    queryKey: ['payroll-consolidation', year, month],
    queryFn: async () => {
      const res = await apiClient.get<{
        data: {
          by_department: Array<{
            department_name: string;
            staff_count: number;
            base_salary_inr: string;
            total_earnings_inr: string;
            total_deductions_inr: string;
            net_pay_inr: string;
          }>;
        };
      }>(`${BASE}/reports/consolidation/`, { params: { year, month } });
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
      showToast({ type: 'error', title: err instanceof Error ? err.message : tr('CSV export failed.', 'CSV निर्यात विफल रहा।') });
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 justify-end">
        <div className="w-24">
          <VFInput className="h-8" type="number" label={tr('Year', 'वर्ष')} value={year} onChange={(e) => setYear(e.target.value)} />
        </div>
        <div className="w-24">
          <VFInput className="h-8" type="number" min={1} max={12} label={tr('Month', 'माह')} value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
      </div>

      <VFCard
        title={tr('Bank Payout Report', 'बैंक भुगतान रिपोर्ट')}
        actions={
          <VFButton size="sm" className="h-8" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={() => downloadCsv('bank-payout', `bank-payout-${year}-${month}.csv`)}>
            {tr('Export CSV', 'CSV निर्यात')}
          </VFButton>
        }
        bodyClassName="p-0"
      >
        {bankPayoutQuery.isError ? (
          <div role="alert" className="m-3 flex items-center justify-between gap-2 rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <span>{tr('Failed to load bank payout report.', 'बैंक भुगतान रिपोर्ट लोड नहीं हो सकी।')}</span>
            <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs bg-white" leftIcon={<RefreshCw className="h-3 w-3" />} onClick={() => void bankPayoutQuery.refetch()}>
              {tr('Retry', 'पुनः प्रयास')}
            </VFButton>
          </div>
        ) : (bankPayoutQuery.data?.rows ?? []).length === 0 ? (
          <div className="p-6"><VFEmptyState compact description="" title={tr('No bank payout rows for selected period', 'चयनित अवधि के लिए कोई डेटा नहीं')} /></div>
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
              {(bankPayoutQuery.data?.rows ?? []).map((r) => (
                <VFTableRow key={r.payslip_number}>
                  <VFTableCell className="font-mono text-xs">{r.payslip_number}</VFTableCell>
                  <VFTableCell className="font-mono text-xs text-muted-foreground">{r.employee_code}</VFTableCell>
                  <VFTableCell className="font-semibold">{r.staff_name}</VFTableCell>
                  <VFTableCell className="text-xs">{r.bank_name || '—'}</VFTableCell>
                  <VFTableCell className="font-mono text-xs">{r.bank_ifsc || '—'}</VFTableCell>
                  <VFTableCell className="font-mono text-xs">{r.bank_account_masked || '—'}</VFTableCell>
                  <VFTableCell align="right" className="font-mono font-bold">₹{r.net_pay_inr}</VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <VFCard
        title={tr('Salary Consolidation Report (Department Summary)', 'वेतन समेकन रिपोर्ट')}
        actions={
          <VFButton size="sm" className="h-8" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={() => downloadCsv('consolidation', `salary-consolidation-${year}-${month}.csv`)}>
            {tr('Export CSV', 'CSV निर्यात')}
          </VFButton>
        }
        bodyClassName="p-0"
      >
        {consolidationQuery.isError ? (
          <div role="alert" className="m-3 flex items-center justify-between gap-2 rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <span>{tr('Failed to load salary consolidation report.', 'वेतन समेकन रिपोर्ट लोड नहीं हो सकी।')}</span>
            <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs bg-white" leftIcon={<RefreshCw className="h-3 w-3" />} onClick={() => void consolidationQuery.refetch()}>
              {tr('Retry', 'पुनः प्रयास')}
            </VFButton>
          </div>
        ) : (consolidationQuery.data?.by_department ?? []).length === 0 ? (
          <div className="p-6"><VFEmptyState compact description="" title={tr('No consolidation rows for selected period', 'चयनित अवधि के लिए कोई डेटा नहीं')} /></div>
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
              {(consolidationQuery.data?.by_department ?? []).map((d) => (
                <VFTableRow key={d.department_name}>
                  <VFTableCell className="font-semibold">{d.department_name}</VFTableCell>
                  <VFTableCell align="center">{d.staff_count}</VFTableCell>
                  <VFTableCell align="right" className="font-mono">₹{d.total_earnings_inr}</VFTableCell>
                  <VFTableCell align="right" className="font-mono">₹{d.total_deductions_inr}</VFTableCell>
                  <VFTableCell align="right" className="font-mono font-bold">₹{d.net_pay_inr}</VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>
    </div>
  );
}
