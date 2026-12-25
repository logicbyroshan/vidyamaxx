import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFLoadingTable,
  VFPageToolbar,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  Landmark,
  RefreshCw,
  Scale,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  ACCOUNTING_BASE_URL,
  type AccountingPeriod,
  type BalanceSheetResponse,
  type IncomeStatementResponse,
  downloadStatementCsv,
  extractAccountingError,
  formatAccountingInr,
} from './types';

const FILTER_INPUT_CLASS =
  'h-8 w-full rounded-[4px] border border-border bg-background px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary';

type StatementViewMode = 'income' | 'balance-sheet';

interface FinancialStatementsTabProps {
  scopeKey: string;
  lang: string;
  periods: AccountingPeriod[];
  selectedPeriodId: string;
  onSelectPeriodId: (periodId: string) => void;
}

export function FinancialStatementsTab({
  scopeKey,
  lang,
  periods,
  selectedPeriodId,
  onSelectPeriodId,
}: FinancialStatementsTabProps) {
  const tr = (en: string, hi: string) => (lang === 'hi' ? hi : en);

  const [statementMode, setStatementMode] = useState<StatementViewMode>('income');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [asOfDate, setAsOfDate] = useState('');

  const dateRangeInvalid =
    !selectedPeriodId && Boolean(dateFrom) && Boolean(dateTo) && dateFrom > dateTo;

  const incomeStatementQuery = useQuery({
    queryKey: [
      'accounting',
      scopeKey,
      'income-statement',
      selectedPeriodId,
      selectedPeriodId ? '' : dateFrom,
      selectedPeriodId ? '' : dateTo,
    ],
    retry: false,
    gcTime: 0,
    enabled: !dateRangeInvalid,
    queryFn: async ({ signal }) => {
      const params: Record<string, string> = {};
      if (selectedPeriodId) {
        params.period_id = selectedPeriodId;
      } else {
        if (dateFrom) params.date_from = dateFrom;
        if (dateTo) params.date_to = dateTo;
      }
      return (
        await apiClient.get<IncomeStatementResponse>(
          `${ACCOUNTING_BASE_URL}statements/income-statement/`,
          { params, signal },
        )
      ).data;
    },
  });

  const balanceSheetQuery = useQuery({
    queryKey: [
      'accounting',
      scopeKey,
      'balance-sheet',
      selectedPeriodId,
      selectedPeriodId ? '' : asOfDate,
    ],
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const params: Record<string, string> = {};
      if (selectedPeriodId) {
        params.period_id = selectedPeriodId;
      } else if (asOfDate) {
        params.as_of = asOfDate;
      }
      return (
        await apiClient.get<BalanceSheetResponse>(
          `${ACCOUNTING_BASE_URL}statements/balance-sheet/`,
          { params, signal },
        )
      ).data;
    },
  });

  const handleRefresh = () => {
    void incomeStatementQuery.refetch();
    void balanceSheetQuery.refetch();
  };

  const handleExportCsv = () => {
    if (statementMode === 'income' && incomeStatementQuery.data) {
      const data = incomeStatementQuery.data;
      const suffix = data.period
        ? data.period.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
        : `${data.date_from || 'all'}_${data.date_to || 'all'}`;
      const rows: Array<Array<string | number>> = [
        [
          'Section',
          'Account Code',
          'Account Name',
          'Debit (INR)',
          'Credit (INR)',
          'Net Amount (INR)',
        ],
        ...data.income_rows.map((r) => [
          'INCOME',
          r.account_code,
          r.account_name,
          r.debit_inr,
          r.credit_inr,
          r.net_amount_inr,
        ]),
        ['TOTAL', '', 'Total Income', '', '', data.total_income_inr],
        ...data.expense_rows.map((r) => [
          'EXPENSE',
          r.account_code,
          r.account_name,
          r.debit_inr,
          r.credit_inr,
          r.net_amount_inr,
        ]),
        ['TOTAL', '', 'Total Expenditure', '', '', data.total_expense_inr],
        [
          'SUMMARY',
          '',
          data.is_surplus ? 'Net Surplus' : 'Net Deficit',
          '',
          '',
          data.net_surplus_inr,
        ],
      ];
      downloadStatementCsv(`income-statement-${suffix}.csv`, rows);
      return;
    }

    if (statementMode === 'balance-sheet' && balanceSheetQuery.data) {
      const data = balanceSheetQuery.data;
      const suffix = data.period
        ? data.period.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
        : data.as_of || 'all-dates';
      const rows: Array<Array<string | number>> = [
        [
          'Section',
          'Account Code',
          'Account Name',
          'Debit (INR)',
          'Credit (INR)',
          'Net Balance (INR)',
        ],
        ...data.asset_rows.map((r) => [
          'ASSET',
          r.account_code,
          r.account_name,
          r.debit_inr,
          r.credit_inr,
          r.net_amount_inr,
        ]),
        ['TOTAL', '', 'Total Assets', '', '', data.total_assets_inr],
        ...data.liability_rows.map((r) => [
          'LIABILITY',
          r.account_code,
          r.account_name,
          r.debit_inr,
          r.credit_inr,
          r.net_amount_inr,
        ]),
        ['TOTAL', '', 'Total Liabilities', '', '', data.total_liabilities_inr],
        ...data.equity_rows.map((r) => [
          'EQUITY',
          r.account_code,
          r.account_name,
          r.debit_inr,
          r.credit_inr,
          r.net_amount_inr,
        ]),
        ['EQUITY', '', 'Retained Surplus / (Deficit)', '', '', data.retained_surplus_inr],
        [
          'TOTAL',
          '',
          'Total Liabilities & Equity',
          '',
          '',
          data.total_liabilities_and_equity_inr,
        ],
        [
          'CHECK',
          '',
          data.is_balanced ? 'Balanced (Difference = 0.00)' : 'Out of Balance',
          '',
          '',
          data.difference_inr,
        ],
      ];
      downloadStatementCsv(`balance-sheet-${suffix}.csv`, rows);
    }
  };

  const canExport =
    (statementMode === 'income' && Boolean(incomeStatementQuery.data)) ||
    (statementMode === 'balance-sheet' && Boolean(balanceSheetQuery.data));

  const incomeData = incomeStatementQuery.data;
  const bsData = balanceSheetQuery.data;

  const equityPlusSurplus = bsData
    ? (Number(bsData.total_equity_inr || 0) + Number(bsData.retained_surplus_inr || 0)).toFixed(2)
    : '0.00';

  return (
    <div className="space-y-4">
      {/* Controls & Statement Switcher */}
      <VFPageToolbar className="sm:flex-col sm:items-stretch gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div
            role="tablist"
            aria-label={tr('Financial Statement View', 'वित्तीय विवरण चुनें')}
            className="inline-flex h-8 items-center rounded-[4px] border border-border bg-muted/40 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={statementMode === 'income'}
              onClick={() => setStatementMode('income')}
              className={
                statementMode === 'income'
                  ? 'inline-flex h-7 items-center gap-1.5 rounded-[4px] bg-primary px-3 text-xs font-bold text-primary-foreground transition-colors'
                  : 'inline-flex h-7 items-center gap-1.5 rounded-[4px] px-3 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors'
              }
            >
              <BarChart3 className="h-3.5 w-3.5" />
              {tr('Income & Expenditure (P&L)', 'आय एवं व्यय विवरण (P&L)')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statementMode === 'balance-sheet'}
              onClick={() => setStatementMode('balance-sheet')}
              className={
                statementMode === 'balance-sheet'
                  ? 'inline-flex h-7 items-center gap-1.5 rounded-[4px] bg-primary px-3 text-xs font-bold text-primary-foreground transition-colors'
                  : 'inline-flex h-7 items-center gap-1.5 rounded-[4px] px-3 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors'
              }
            >
              <Scale className="h-3.5 w-3.5" />
              {tr('Balance Sheet', 'तुलन पत्र (बैलेंस शीट)')}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={handleRefresh}
            >
              {tr('Refresh', 'रीलोड')}
            </VFButton>
            <VFButton
              type="button"
              variant="primary"
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              disabled={!canExport}
              onClick={handleExportCsv}
            >
              {tr('Export CSV', 'CSV निर्यात')}
            </VFButton>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <label className="grid gap-1 text-xs font-medium text-foreground md:col-span-2">
            {tr('Accounting Period', 'लेखांकन अवधि')}
            <select
              value={selectedPeriodId}
              onChange={(e) => onSelectPeriodId(e.target.value)}
              className={FILTER_INPUT_CLASS}
            >
              <option value="">
                {tr('Custom Date Range / All Dates', 'कस्टम तिथि सीमा / सभी तिथियाँ')}
              </option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.start_date} – {p.end_date}) [
                  {p.status === 'CLOSED' ? tr('Closed', 'बंद') : tr('Open', 'खुला')}]
                </option>
              ))}
            </select>
          </label>

          {!selectedPeriodId && statementMode === 'income' && (
            <>
              <label className="grid gap-1 text-xs font-medium text-foreground">
                {tr('From Date', 'आरंभ तिथि')}
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className={FILTER_INPUT_CLASS}
                />
              </label>
              <label className="grid gap-1 text-xs font-medium text-foreground">
                {tr('To Date', 'अंतिम तिथि')}
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className={FILTER_INPUT_CLASS}
                />
              </label>
            </>
          )}

          {!selectedPeriodId && statementMode === 'balance-sheet' && (
            <>
              <label className="grid gap-1 text-xs font-medium text-foreground">
                {tr('As Of Date', 'तिथि तक')}
                <input
                  type="date"
                  value={asOfDate}
                  onChange={(e) => setAsOfDate(e.target.value)}
                  className={FILTER_INPUT_CLASS}
                />
              </label>
              {asOfDate && (
                <VFButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setAsOfDate('')}
                >
                  {tr('Clear Date', 'तिथि हटाएँ')}
                </VFButton>
              )}
            </>
          )}

          {selectedPeriodId && (
            <div className="md:col-span-2 flex items-center justify-between gap-2 rounded-[4px] border border-border bg-muted/30 px-3 h-8 text-xs text-muted-foreground">
              <span>
                {tr(
                  'Statement dates locked to selected period.',
                  'विवरण तिथियाँ चयनित अवधि के अनुसार निर्धारित हैं।',
                )}
              </span>
              <VFButton
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs text-primary"
                onClick={() => onSelectPeriodId('')}
              >
                {tr('Clear', 'हटाएँ')}
              </VFButton>
            </div>
          )}
        </div>

        {dateRangeInvalid && (
          <div
            role="alert"
            className="rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive flex items-center gap-2"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>
              {tr(
                'From Date cannot be later than To Date.',
                'आरंभ तिथि अंतिम तिथि के बाद नहीं हो सकती।',
              )}
            </span>
          </div>
        )}
      </VFPageToolbar>

      {/* VIEW 1: INCOME & EXPENDITURE STATEMENT */}
      {statementMode === 'income' && (
        <div className="space-y-4">
          {incomeStatementQuery.isError && (
            <div
              role="alert"
              className="rounded-[4px] border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
            >
              {extractAccountingError(
                incomeStatementQuery.error,
                tr(
                  'Failed to load Income & Expenditure statement.',
                  'आय एवं व्यय विवरण लोड करने में विफल।',
                ),
              )}
            </div>
          )}

          {incomeStatementQuery.isLoading ? (
            <VFLoadingTable rows={5} cols={4} />
          ) : incomeData ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <VFStatCard
                  title={tr('Total Income', 'कुल आय')}
                  value={formatAccountingInr(incomeData.total_income_inr, lang)}
                  icon={<TrendingUp className="h-4 w-4" />}
                  accentColor="emerald"
                />
                <VFStatCard
                  title={tr('Total Expenditure', 'कुल व्यय')}
                  value={formatAccountingInr(incomeData.total_expense_inr, lang)}
                  icon={<TrendingDown className="h-4 w-4" />}
                  accentColor="rose"
                />
                <VFStatCard
                  title={
                    incomeData.is_surplus
                      ? tr('Net Surplus', 'शुद्ध अधिशेष')
                      : tr('Net Deficit', 'शुद्ध घाटा')
                  }
                  value={formatAccountingInr(incomeData.net_surplus_inr, lang)}
                  icon={<Scale className="h-4 w-4" />}
                  accentColor={incomeData.is_surplus ? 'indigo' : 'amber'}
                />
              </div>

              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border bg-card px-4 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {tr('Income & Expenditure Statement', 'आय एवं व्यय विवरण')}
                  </span>
                  <span>•</span>
                  <span>
                    {incomeData.period
                      ? `${incomeData.period.name} (${incomeData.period.start_date} → ${incomeData.period.end_date})`
                      : incomeData.date_from || incomeData.date_to
                        ? `${incomeData.date_from || '…'} → ${incomeData.date_to || '…'}`
                        : tr('All Posted Dates', 'सभी दर्ज तिथियाँ')}
                  </span>
                </div>
                <VFBadge variant={incomeData.is_surplus ? 'success' : 'warning'}>
                  {incomeData.is_surplus
                    ? tr('Net Surplus', 'शुद्ध अधिशेष')
                    : tr('Net Deficit', 'शुद्ध घाटा')}
                </VFBadge>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {/* Revenue / Income Card */}
                <VFCard className="p-0 overflow-hidden">
                  <div className="px-5 py-3 border-b border-border flex items-center justify-between">
                    <h3 className="text-sm font-bold text-foreground">
                      {tr('Income / Revenue', 'आय / राजस्व')}
                    </h3>
                    <VFBadge variant="success">
                      {formatAccountingInr(incomeData.total_income_inr, lang)}
                    </VFBadge>
                  </div>
                  {incomeData.income_rows.length === 0 ? (
                    <div className="p-4">
                      <VFEmptyState
                        title={tr('No income accounts', 'कोई आय खाता नहीं')}
                        description={tr(
                          'Add INCOME accounts in Chart of Accounts to track fee and revenue streams.',
                          'शुल्क और राजस्व ट्रैक करने के लिए खाता सूची में आय खाते जोड़ें।',
                        )}
                      />
                    </div>
                  ) : (
                    <VFTable>
                      <VFTableHead>
                        <VFTableRow>
                          <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                          <VFTableHeaderCell>{tr('Account', 'खाता')}</VFTableHeaderCell>
                          <VFTableHeaderCell className="text-right">
                            {tr('Net Income', 'शुद्ध आय')}
                          </VFTableHeaderCell>
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {incomeData.income_rows.map((row) => (
                          <VFTableRow key={row.account_id}>
                            <VFTableCell className="font-mono text-xs font-semibold">
                              {row.account_code}
                            </VFTableCell>
                            <VFTableCell className="text-sm">{row.account_name}</VFTableCell>
                            <VFTableCell className="text-right font-mono text-xs font-semibold">
                              {formatAccountingInr(row.net_amount_inr, lang)}
                            </VFTableCell>
                          </VFTableRow>
                        ))}
                        <VFTableRow className="bg-muted/40 font-bold">
                          <VFTableCell colSpan={2} className="text-sm font-bold">
                            {tr('Total Income', 'कुल आय')}
                          </VFTableCell>
                          <VFTableCell className="text-right font-mono text-xs font-bold">
                            {formatAccountingInr(incomeData.total_income_inr, lang)}
                          </VFTableCell>
                        </VFTableRow>
                      </VFTableBody>
                    </VFTable>
                  )}
                </VFCard>

                {/* Expenditure / Expense Card */}
                <VFCard className="p-0 overflow-hidden">
                  <div className="px-5 py-3 border-b border-border flex items-center justify-between">
                    <h3 className="text-sm font-bold text-foreground">
                      {tr('Expenditure / Expenses', 'व्यय / खर्च')}
                    </h3>
                    <VFBadge variant="danger">
                      {formatAccountingInr(incomeData.total_expense_inr, lang)}
                    </VFBadge>
                  </div>
                  {incomeData.expense_rows.length === 0 ? (
                    <div className="p-4">
                      <VFEmptyState
                        title={tr('No expense accounts', 'कोई व्यय खाता नहीं')}
                        description={tr(
                          'Add EXPENSE accounts in Chart of Accounts to track operational costs.',
                          'संचालन व्यय ट्रैक करने के लिए खाता सूची में व्यय खाते जोड़ें।',
                        )}
                      />
                    </div>
                  ) : (
                    <VFTable>
                      <VFTableHead>
                        <VFTableRow>
                          <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                          <VFTableHeaderCell>{tr('Account', 'खाता')}</VFTableHeaderCell>
                          <VFTableHeaderCell className="text-right">
                            {tr('Net Expense', 'शुद्ध व्यय')}
                          </VFTableHeaderCell>
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {incomeData.expense_rows.map((row) => (
                          <VFTableRow key={row.account_id}>
                            <VFTableCell className="font-mono text-xs font-semibold">
                              {row.account_code}
                            </VFTableCell>
                            <VFTableCell className="text-sm">{row.account_name}</VFTableCell>
                            <VFTableCell className="text-right font-mono text-xs font-semibold">
                              {formatAccountingInr(row.net_amount_inr, lang)}
                            </VFTableCell>
                          </VFTableRow>
                        ))}
                        <VFTableRow className="bg-muted/40 font-bold">
                          <VFTableCell colSpan={2} className="text-sm font-bold">
                            {tr('Total Expenditure', 'कुल व्यय')}
                          </VFTableCell>
                          <VFTableCell className="text-right font-mono text-xs font-bold">
                            {formatAccountingInr(incomeData.total_expense_inr, lang)}
                          </VFTableCell>
                        </VFTableRow>
                      </VFTableBody>
                    </VFTable>
                  )}
                </VFCard>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* VIEW 2: BALANCE SHEET */}
      {statementMode === 'balance-sheet' && (
        <div className="space-y-4">
          {balanceSheetQuery.isError && (
            <div
              role="alert"
              className="rounded-[4px] border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
            >
              {extractAccountingError(
                balanceSheetQuery.error,
                tr('Failed to load Balance Sheet.', 'तुलन पत्र लोड करने में विफल।'),
              )}
            </div>
          )}

          {balanceSheetQuery.isLoading ? (
            <VFLoadingTable rows={5} cols={4} />
          ) : bsData ? (
            <>
              {/* Accounting Equation Banner */}
              <div
                role="status"
                className={
                  bsData.is_balanced
                    ? 'flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-primary/30 bg-primary/10 px-4 py-2.5 text-xs text-primary'
                    : 'flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-xs text-destructive'
                }
              >
                <div className="flex flex-wrap items-center gap-2">
                  {bsData.is_balanced ? (
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  )}
                  <span className="font-bold">
                    {tr(
                      'Accounting Equation: Assets = Liabilities + Equity + Retained Surplus',
                      'लेखांकन समीकरण: संपत्ति = देयताएँ + पूंजी + संचित अधिशेष',
                    )}
                  </span>
                  {bsData.as_of && (
                    <span className="opacity-80">
                      ({tr('As of', 'तिथि तक')} {bsData.as_of})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {!bsData.is_balanced && (
                    <span className="font-mono font-bold">
                      {tr('Diff:', 'अंतर:')} {formatAccountingInr(bsData.difference_inr, lang)}
                    </span>
                  )}
                  <VFBadge variant={bsData.is_balanced ? 'success' : 'danger'}>
                    {bsData.is_balanced
                      ? tr('Balanced', 'संतुलित')
                      : tr('Out of Balance', 'असंतुलित')}
                  </VFBadge>
                </div>
              </div>

              {/* Balance Sheet Stat Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <VFStatCard
                  title={tr('Total Assets', 'कुल संपत्ति')}
                  value={formatAccountingInr(bsData.total_assets_inr, lang)}
                  icon={<Landmark className="h-4 w-4" />}
                  accentColor="blue"
                />
                <VFStatCard
                  title={tr('Total Liabilities', 'कुल देयताएँ')}
                  value={formatAccountingInr(bsData.total_liabilities_inr, lang)}
                  icon={<ShieldCheck className="h-4 w-4" />}
                  accentColor="amber"
                />
                <VFStatCard
                  title={tr('Equity + Retained Surplus', 'पूंजी + संचित अधिशेष')}
                  value={formatAccountingInr(equityPlusSurplus, lang)}
                  icon={<Wallet className="h-4 w-4" />}
                  accentColor="indigo"
                />
                <VFStatCard
                  title={tr('Liabilities & Equity', 'देयताएँ एवं पूंजी')}
                  value={formatAccountingInr(bsData.total_liabilities_and_equity_inr, lang)}
                  icon={
                    bsData.is_balanced ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <AlertTriangle className="h-4 w-4" />
                    )
                  }
                  accentColor={bsData.is_balanced ? 'emerald' : 'rose'}
                />
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                {/* Assets Card */}
                <VFCard className="p-0 overflow-hidden">
                  <div className="px-5 py-3 border-b border-border flex items-center justify-between">
                    <h3 className="text-sm font-bold text-foreground">
                      {tr('Assets', 'संपत्तियाँ')}
                    </h3>
                    <VFBadge variant="info">
                      {formatAccountingInr(bsData.total_assets_inr, lang)}
                    </VFBadge>
                  </div>
                  {bsData.asset_rows.length === 0 ? (
                    <div className="p-4">
                      <VFEmptyState
                        title={tr('No asset accounts', 'कोई संपत्ति खाता नहीं')}
                        description={tr(
                          'Add ASSET accounts such as Cash or Bank to populate the Balance Sheet.',
                          'तुलन पत्र के लिए नकद या बैंक जैसे संपत्ति खाते जोड़ें।',
                        )}
                      />
                    </div>
                  ) : (
                    <VFTable>
                      <VFTableHead>
                        <VFTableRow>
                          <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                          <VFTableHeaderCell>{tr('Account', 'खाता')}</VFTableHeaderCell>
                          <VFTableHeaderCell className="text-right">
                            {tr('Balance', 'शेष')}
                          </VFTableHeaderCell>
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {bsData.asset_rows.map((row) => (
                          <VFTableRow key={row.account_id}>
                            <VFTableCell className="font-mono text-xs font-semibold">
                              {row.account_code}
                            </VFTableCell>
                            <VFTableCell className="text-sm">{row.account_name}</VFTableCell>
                            <VFTableCell className="text-right font-mono text-xs font-semibold">
                              {formatAccountingInr(row.net_amount_inr, lang)}
                            </VFTableCell>
                          </VFTableRow>
                        ))}
                        <VFTableRow className="bg-muted/40 font-bold">
                          <VFTableCell colSpan={2} className="text-sm font-bold">
                            {tr('Total Assets', 'कुल संपत्ति')}
                          </VFTableCell>
                          <VFTableCell className="text-right font-mono text-xs font-bold">
                            {formatAccountingInr(bsData.total_assets_inr, lang)}
                          </VFTableCell>
                        </VFTableRow>
                      </VFTableBody>
                    </VFTable>
                  )}
                </VFCard>

                {/* Liabilities & Equity Card */}
                <div className="space-y-4">
                  <VFCard className="p-0 overflow-hidden">
                    <div className="px-5 py-3 border-b border-border flex items-center justify-between">
                      <h3 className="text-sm font-bold text-foreground">
                        {tr('Liabilities', 'देयताएँ')}
                      </h3>
                      <VFBadge variant="warning">
                        {formatAccountingInr(bsData.total_liabilities_inr, lang)}
                      </VFBadge>
                    </div>
                    {bsData.liability_rows.length === 0 ? (
                      <div className="p-5 text-xs text-muted-foreground">
                        {tr('No liability accounts recorded.', 'कोई देयता खाता दर्ज नहीं है।')}
                      </div>
                    ) : (
                      <VFTable>
                        <VFTableHead>
                          <VFTableRow>
                            <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                            <VFTableHeaderCell>{tr('Account', 'खाता')}</VFTableHeaderCell>
                            <VFTableHeaderCell className="text-right">
                              {tr('Balance', 'शेष')}
                            </VFTableHeaderCell>
                          </VFTableRow>
                        </VFTableHead>
                        <VFTableBody>
                          {bsData.liability_rows.map((row) => (
                            <VFTableRow key={row.account_id}>
                              <VFTableCell className="font-mono text-xs font-semibold">
                                {row.account_code}
                              </VFTableCell>
                              <VFTableCell className="text-sm">{row.account_name}</VFTableCell>
                              <VFTableCell className="text-right font-mono text-xs font-semibold">
                                {formatAccountingInr(row.net_amount_inr, lang)}
                              </VFTableCell>
                            </VFTableRow>
                          ))}
                          <VFTableRow className="bg-muted/40 font-bold">
                            <VFTableCell colSpan={2} className="text-sm font-bold">
                              {tr('Total Liabilities', 'कुल देयताएँ')}
                            </VFTableCell>
                            <VFTableCell className="text-right font-mono text-xs font-bold">
                              {formatAccountingInr(bsData.total_liabilities_inr, lang)}
                            </VFTableCell>
                          </VFTableRow>
                        </VFTableBody>
                      </VFTable>
                    )}
                  </VFCard>

                  <VFCard className="p-0 overflow-hidden">
                    <div className="px-5 py-3 border-b border-border flex items-center justify-between">
                      <h3 className="text-sm font-bold text-foreground">
                        {tr('Equity & Retained Surplus', 'पूंजी एवं संचित अधिशेष')}
                      </h3>
                      <VFBadge variant="secondary">
                        {formatAccountingInr(equityPlusSurplus, lang)}
                      </VFBadge>
                    </div>
                    <VFTable>
                      <VFTableHead>
                        <VFTableRow>
                          <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                          <VFTableHeaderCell>{tr('Account', 'खाता')}</VFTableHeaderCell>
                          <VFTableHeaderCell className="text-right">
                            {tr('Balance', 'शेष')}
                          </VFTableHeaderCell>
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {bsData.equity_rows.map((row) => (
                          <VFTableRow key={row.account_id}>
                            <VFTableCell className="font-mono text-xs font-semibold">
                              {row.account_code}
                            </VFTableCell>
                            <VFTableCell className="text-sm">{row.account_name}</VFTableCell>
                            <VFTableCell className="text-right font-mono text-xs font-semibold">
                              {formatAccountingInr(row.net_amount_inr, lang)}
                            </VFTableCell>
                          </VFTableRow>
                        ))}
                        <VFTableRow>
                          <VFTableCell className="font-mono text-xs text-muted-foreground">
                            —
                          </VFTableCell>
                          <VFTableCell className="text-sm font-medium">
                            {tr(
                              'Retained Surplus / (Deficit) from Income & Expenditure',
                              'आय एवं व्यय से संचित अधिशेष / (घाटा)',
                            )}
                          </VFTableCell>
                          <VFTableCell className="text-right font-mono text-xs font-semibold">
                            {formatAccountingInr(bsData.retained_surplus_inr, lang)}
                          </VFTableCell>
                        </VFTableRow>
                        <VFTableRow className="bg-muted/40 font-bold">
                          <VFTableCell colSpan={2} className="text-sm font-bold">
                            {tr('Total Liabilities & Equity', 'कुल देयताएँ एवं पूंजी')}
                          </VFTableCell>
                          <VFTableCell className="text-right font-mono text-xs font-bold">
                            {formatAccountingInr(bsData.total_liabilities_and_equity_inr, lang)}
                          </VFTableCell>
                        </VFTableRow>
                      </VFTableBody>
                    </VFTable>
                  </VFCard>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
