export type AccountType = 'ASSET' | 'LIABILITY' | 'INCOME' | 'EXPENSE' | 'EQUITY';

export type AccountingPeriodStatus = 'OPEN' | 'CLOSED';

export type AccountingPeriod = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  status: AccountingPeriodStatus;
  closed_at: string | null;
  closed_by_id: string | null;
  closed_by_name: string | null;
  closing_notes: string;
  reopened_at: string | null;
  reopen_reason: string;
  closing_total_debit_inr: string;
  closing_total_credit_inr: string;
  closing_net_surplus_inr: string;
  branch_id: string | null;
  created_at: string;
  updated_at: string;
};

export type StatementPeriodSummary = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  status: AccountingPeriodStatus;
};

export type StatementAccountRow = {
  account_id: string;
  account_code: string;
  account_name: string;
  debit_inr: string;
  credit_inr: string;
  net_amount_inr: string;
};

export type IncomeStatementResponse = {
  period: StatementPeriodSummary | null;
  date_from: string | null;
  date_to: string | null;
  income_rows: StatementAccountRow[];
  expense_rows: StatementAccountRow[];
  total_income_inr: string;
  total_expense_inr: string;
  net_surplus_inr: string;
  is_surplus: boolean;
};

export type BalanceSheetResponse = {
  period: StatementPeriodSummary | null;
  as_of: string | null;
  asset_rows: StatementAccountRow[];
  liability_rows: StatementAccountRow[];
  equity_rows: StatementAccountRow[];
  total_assets_inr: string;
  total_liabilities_inr: string;
  total_equity_inr: string;
  retained_surplus_inr: string;
  total_liabilities_and_equity_inr: string;
  difference_inr: string;
  is_balanced: boolean;
};

export const ACCOUNTING_BASE_URL = '/api/v1/accounting/';

export const ACCOUNTING_INPUT_CLASS =
  'h-9 w-full rounded-[4px] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary';

export function formatAccountingInr(value: string | number, lang: string = 'en'): string {
  const num = typeof value === 'number' ? value : Number(value || 0);
  const locale = lang === 'hi' ? 'hi-IN' : 'en-IN';
  if (!Number.isFinite(num)) return '₹0.00';
  const sign = num < 0 ? '-' : '';
  return `${sign}₹${Math.abs(num).toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function extractAccountingError(err: unknown, fallback: string): string {
  const data = (err as { response?: { data?: Record<string, unknown> } })?.response?.data;
  if (!data || typeof data !== 'object') return fallback;
  if (typeof data.detail === 'string' && data.detail.trim()) return data.detail;
  if (data.errors && typeof data.errors === 'object') {
    for (const val of Object.values(data.errors as Record<string, unknown>)) {
      if (typeof val === 'string' && val.trim()) return val;
      if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'string') return val[0];
    }
  }
  if (typeof data.message === 'string' && data.message.trim()) return data.message;
  for (const val of Object.values(data)) {
    if (typeof val === 'string' && val.trim()) return val;
    if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'string') return val[0];
  }
  return fallback;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadStatementCsv(filename: string, rows: Array<Array<string | number>>): void {
  const csvBody = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
