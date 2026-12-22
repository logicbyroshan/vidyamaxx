export interface MyPayslipLineItem {
  id: string;
  payslip_id: string;
  item_type: 'EARNING' | 'DEDUCTION';
  label: string;
  amount_inr: string | number;
  notes?: string;
  created_at?: string;
}

export interface MyPayslip {
  id: string;
  payroll_run_id: string;
  staff_id: string;
  payslip_number: string;
  employee_code: string;
  staff_name: string;
  designation_title: string;
  department_name: string;
  bank_account_masked: string;
  base_salary_inr: string | number;
  total_earnings_inr: string | number;
  total_deductions_inr: string | number;
  net_pay_inr: string | number;
  remarks?: string;
  status: 'DRAFT' | 'FINALIZED';
  finalized_at?: string | null;
  period_year: number;
  period_month: number;
  period_label: string;
  run_status: string;
  school_name: string;
  branch_name?: string;
  line_items: MyPayslipLineItem[];
}

export interface MyStaffProfile {
  id: string;
  user_id: string | null;
  membership_id: string | null;
  employee_code: string;
  full_name: string;
  avatar_url?: string;
  designation_title: string;
  department_name: string;
  primary_subject?: string;
  secondary_subject?: string;
  qualification?: string;
  experience_years?: number;
  joining_date?: string;
  phone?: string;
  email?: string;
  class_mentor_label?: string;
  room_number?: string;
  weekly_periods_load?: number;
  max_weekly_periods?: number;
  employment_status?: string;
  base_salary_inr?: string | number;
  bank_account_masked?: string;
  school_name?: string;
  school_short_code?: string;
  branch_name?: string;
  branch_code?: string;
  branch_city?: string;
}

export function formatInr(value: string | number | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDisplayDate(iso?: string | null, lang: 'en' | 'hi' = 'en'): string {
  if (!iso) return '—';
  const normalized = iso.includes('T') ? iso : `${iso}T00:00:00`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function printHtmlViaIframe(html: string, title: string): void {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body>${html}</body></html>`);
  doc.close();

  let printed = false;
  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1000);
  };

  const triggerPrint = () => {
    if (printed || !iframe.parentNode || !iframe.contentWindow) return;
    printed = true;
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      cleanup();
    }
  };

  iframe.onload = triggerPrint;
  window.setTimeout(triggerPrint, 250);
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
