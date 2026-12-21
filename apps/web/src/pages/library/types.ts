export interface BookRecord {
  id: string;
  isbn_or_code: string;
  title: string;
  author: string;
  category: string;
  total_copies: number;
  available_copies: number;
  active_holds_count?: number;
}

export type FineStatus = 'unpaid' | 'paid' | 'waived';

export interface LoanRecord {
  id: string;
  book: string;
  title: string;
  isbn_or_code?: string;
  admission_number: string;
  student_name: string;
  due_date: string;
  returned_at: string | null;
  issued_on: string;
  renewals_count?: number;
  last_renewed_at?: string | null;
  fine_id?: string | null;
  fine_amount_inr?: string | null;
  fine_status?: FineStatus | null;
  fine_overdue_days?: number | null;
}

export interface LibraryFineRecord {
  id: string;
  loan: string;
  book_title: string;
  isbn_or_code: string;
  student: string;
  student_name: string;
  admission_number: string;
  due_date: string;
  returned_at: string | null;
  overdue_days: number;
  daily_rate_inr: string;
  amount_inr: string;
  status: FineStatus;
  paid_amount_inr: string;
  receipt_reference: string;
  settled_at: string | null;
  waiver_reason: string;
  notes: string;
  created_at: string;
}

export interface FinesListResponse {
  results: LibraryFineRecord[];
  total_unpaid_inr: string;
  total_paid_inr: string;
  total_waived_inr: string;
  summary: {
    total_unpaid_inr: string;
    total_paid_inr: string;
    total_waived_inr: string;
    counts: {
      unpaid: number;
      paid: number;
      waived: number;
      total: number;
    };
  };
}

export type ScanMode = 'lookup' | 'issue' | 'return';

export interface BarcodeScanResponse {
  mode: ScanMode;
  book: BookRecord;
  loan: LoanRecord | null;
  fine: LibraryFineRecord | null;
  active_loans: LoanRecord[];
  active_holds: Array<{
    id: string;
    student_name: string;
    admission_number: string;
    status: string;
    queue_position: number | null;
  }>;
}

export function localIsoDate(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function formatInr(value: string | number | null | undefined, locale: string): string {
  const num = Number(value ?? 0);
  return (Number.isFinite(num) ? num : 0).toLocaleString(locale, {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function extractApiError(error: unknown, fallback: string): string {
  const errObj = error as { response?: { data?: unknown } } | null;
  const data = errObj?.response?.data;
  if (!data) return fallback;
  if (typeof data === 'string') return data;
  if (Array.isArray(data) && data.length > 0) return String(data[0]);
  if (typeof data === 'object') {
    const record = data as Record<string, unknown>;
    if (typeof record.detail === 'string') return record.detail;
    if (typeof record.message === 'string') return record.message;
    for (const val of Object.values(record)) {
      if (typeof val === 'string' && val.trim()) return val;
      if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'string') return val[0];
    }
  }
  return fallback;
}
