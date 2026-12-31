import * as React from 'react';
import {
  VFButton,
  VFCard,
  VFCheckbox,
  VFInput,
  VFSelect,
  cn,
} from '@vidyafloww/ui';
import { escapeHtml } from '@vidyafloww/utils';
import { ImagePlus, Plus, Printer, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import { printHtmlViaIframe } from '../profile/types';
import { useTranslation } from '../../hooks/useTranslation';
import { showToast } from '../../layouts/ToastContainer';

export type ReceiptLayoutStyle = 'classic' | 'compact' | 'modern';
export type ReceiptCopyMode = 'student' | 'office' | 'dual';
export type ReceiptDesignMode = 'builtin' | 'template';

export interface ReceiptTemplateField {
  id: string;
  key: string;
  label: string;
  /** Optional static value for custom keys (used when key is not one of the dynamic receipt tokens) */
  customValue?: string;
  xPct: number;
  yPct: number;
  fontSize: number;
  bold: boolean;
  color: string;
  visible: boolean;
}

export interface FeeReceiptDesignConfig {
  designMode: ReceiptDesignMode;
  customTemplateImage: string;
  customTemplateName: string;
  templateFields: ReceiptTemplateField[];
  schoolTitle: string;
  subtitle: string;
  address: string;
  contact: string;
  affiliationNo: string;
  receiptTitle: string;
  receiptPrefix: string;
  layoutStyle: ReceiptLayoutStyle;
  copyMode: ReceiptCopyMode;
  showEmblem: boolean;
  showAdmissionNo: boolean;
  showRollNo: boolean;
  showClassSection: boolean;
  showPaymentMode: boolean;
  showDepositAccount: boolean;
  showCashierName: boolean;
  showAmountInWords: boolean;
  showReceiverSign: boolean;
  receiverSignatureLabel: string;
  showAuthorizedSign: boolean;
  signatureLabel: string;
  showFooterNote: boolean;
  footerNote: string;
}

export interface PrintableReceiptItem {
  receipt_number: string;
  invoice_number: string;
  student_name: string;
  admission_number: string;
  roll_number?: string;
  class_section_label?: string;
  payment_mode: string;
  deposit_account?: string;
  amount_inr: string;
  remaining_due_inr: string;
  paid_at?: string;
  cashier_name?: string;
  period_label?: string;
}

export const RECEIPT_TEMPLATE_TOKENS: Array<{
  key: string;
  label: string;
  defaultX: number;
  defaultY: number;
  bold?: boolean;
  fontSize?: number;
}> = [
  { key: 'receipt_number', label: 'Receipt #', defaultX: 16, defaultY: 22, bold: true, fontSize: 13 },
  { key: 'receipt_date', label: 'Date', defaultX: 74, defaultY: 22, fontSize: 12 },
  { key: 'student_name', label: 'Student Name', defaultX: 16, defaultY: 32, bold: true, fontSize: 14 },
  { key: 'admission_number', label: 'Admission No.', defaultX: 60, defaultY: 32, fontSize: 12 },
  { key: 'class_section', label: 'Class & Section', defaultX: 16, defaultY: 40, fontSize: 12 },
  { key: 'roll_number', label: 'Roll No.', defaultX: 60, defaultY: 40, fontSize: 12 },
  { key: 'invoice_number', label: 'Invoice #', defaultX: 16, defaultY: 50, fontSize: 12 },
  { key: 'period_label', label: 'Particulars / Period', defaultX: 44, defaultY: 50, fontSize: 12 },
  { key: 'payment_mode', label: 'Payment Mode', defaultX: 16, defaultY: 60, fontSize: 12 },
  { key: 'deposit_account', label: 'Deposit Account', defaultX: 48, defaultY: 60, fontSize: 12 },
  { key: 'amount_inr', label: 'Paid Amount (₹)', defaultX: 72, defaultY: 68, bold: true, fontSize: 15 },
  { key: 'amount_words', label: 'Amount in Words', defaultX: 16, defaultY: 74, fontSize: 11 },
  { key: 'remaining_due', label: 'Remaining Due (₹)', defaultX: 72, defaultY: 78, fontSize: 12 },
  { key: 'cashier_name', label: 'Cashier', defaultX: 16, defaultY: 82, fontSize: 11 },
  { key: 'receiver_signature', label: 'Receiver Signature', defaultX: 12, defaultY: 91, fontSize: 11, bold: true },
  { key: 'authorized_signature', label: 'Authorized Signature', defaultX: 68, defaultY: 91, fontSize: 11, bold: true },
];

export const DEFAULT_TEMPLATE_FIELDS: ReceiptTemplateField[] = RECEIPT_TEMPLATE_TOKENS
  .filter((t) =>
    [
      'receipt_number',
      'receipt_date',
      'student_name',
      'admission_number',
      'class_section',
      'payment_mode',
      'deposit_account',
      'amount_inr',
      'amount_words',
      'receiver_signature',
      'authorized_signature',
    ].includes(t.key),
  )
  .map((t) => ({
    id: `tok:${t.key}`,
    key: t.key,
    label: t.label,
    xPct: t.defaultX,
    yPct: t.defaultY,
    fontSize: t.fontSize ?? 12,
    bold: Boolean(t.bold),
    color: '#0f172a',
    visible: true,
  }));

export const DEFAULT_RECEIPT_DESIGN: FeeReceiptDesignConfig = {
  designMode: 'builtin',
  customTemplateImage: '',
  customTemplateName: '',
  templateFields: DEFAULT_TEMPLATE_FIELDS,
  schoolTitle: 'Trinity Convent Senior Secondary School',
  subtitle: 'CBSE Affiliated Co-Educational Institution',
  address: 'Vidisha, Madhya Pradesh',
  contact: 'Accounts Office',
  affiliationNo: '',
  receiptTitle: 'FEE PAYMENT RECEIPT',
  receiptPrefix: 'RCP',
  layoutStyle: 'classic',
  copyMode: 'dual',
  showEmblem: true,
  showAdmissionNo: true,
  showRollNo: true,
  showClassSection: true,
  showPaymentMode: true,
  showDepositAccount: true,
  showCashierName: true,
  showAmountInWords: true,
  showReceiverSign: true,
  receiverSignatureLabel: 'Receiver / Parent Signature',
  showAuthorizedSign: true,
  signatureLabel: 'Authorized Signatory',
  showFooterNote: true,
  footerNote: 'This is a computer-generated fee receipt. Fees once paid are subject to school refund rules.',
};

function storageKey(schoolId?: string | null) {
  return `adarshflow:fee-receipt-design:${schoolId || 'default'}`;
}

export function extractDepositAccount(periodLabel?: string | null): string {
  if (!periodLabel) return '';
  const match = periodLabel.match(/Account:\s*([^·|]+)/i);
  return match ? match[1].trim() : '';
}

export function loadFeeReceiptDesign(
  schoolId?: string | null,
  fallbackSchoolName?: string,
  fallbackPrefix?: string,
): FeeReceiptDesignConfig {
  const base: FeeReceiptDesignConfig = {
    ...DEFAULT_RECEIPT_DESIGN,
    schoolTitle: fallbackSchoolName?.trim() || DEFAULT_RECEIPT_DESIGN.schoolTitle,
    receiptPrefix: fallbackPrefix?.trim() || DEFAULT_RECEIPT_DESIGN.receiptPrefix,
  };
  try {
    const raw = window.localStorage.getItem(storageKey(schoolId));
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<FeeReceiptDesignConfig>;
    return {
      ...base,
      ...parsed,
      templateFields:
        Array.isArray(parsed.templateFields) && parsed.templateFields.length > 0
          ? parsed.templateFields
          : DEFAULT_TEMPLATE_FIELDS,
    };
  } catch {
    return base;
  }
}

export function saveFeeReceiptDesign(
  schoolId: string | null | undefined,
  config: FeeReceiptDesignConfig,
): boolean {
  try {
    window.localStorage.setItem(storageKey(schoolId), JSON.stringify(config));
    return true;
  } catch {
    return false;
  }
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (!h) return twoDigits(rem);
  return rem ? `${ONES[h]} Hundred ${twoDigits(rem)}` : `${ONES[h]} Hundred`;
}

export function amountToWordsInr(amount: number): string {
  const num = Math.floor(Math.abs(amount || 0));
  if (num === 0) return 'Zero Rupees Only';
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const rest = num % 1000;
  const parts: string[] = [];
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return `${parts.join(' ')} Rupees Only`;
}

function schoolInitials(name: string): string {
  const words = (name || 'AF')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
}

export function resolveReceiptTokenMap(
  items: PrintableReceiptItem[],
  design: FeeReceiptDesignConfig,
): Record<string, string> {
  const first = items[0];
  const totalPaid = items.reduce((s, i) => s + Number(i.amount_inr || 0), 0);
  const totalRem = items.reduce((s, i) => s + Number(i.remaining_due_inr || 0), 0);
  const depositAccount = first.deposit_account || extractDepositAccount(first.period_label);
  const cleanParticulars = items
    .map((i) => (i.period_label || 'Tuition Fee').replace(/\s*·\s*Account:[^·|]+/i, '').trim() || 'Tuition Fee')
    .join(', ');

  return {
    receipt_number: items.map((i) => i.receipt_number).join(', '),
    receipt_date: (first.paid_at || new Date().toISOString()).slice(0, 10),
    invoice_number: items.map((i) => i.invoice_number).join(', '),
    student_name: first.student_name || '',
    admission_number: first.admission_number || '',
    roll_number: first.roll_number || '',
    class_section: first.class_section_label || '',
    period_label: cleanParticulars,
    payment_mode: first.payment_mode || '',
    deposit_account: depositAccount || '',
    amount_inr: `₹${totalPaid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
    amount_words: amountToWordsInr(totalPaid),
    remaining_due: `₹${totalRem.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
    cashier_name: first.cashier_name || 'Accounts Desk',
    school_name: design.schoolTitle || '',
    receiver_signature: design.receiverSignatureLabel || 'Receiver / Parent Signature',
    authorized_signature: design.signatureLabel || 'Authorized Signatory',
  };
}

function buildCustomTemplateCopyHtml(
  items: PrintableReceiptItem[],
  design: FeeReceiptDesignConfig,
  copyLabel: string,
): string {
  const tokenMap = resolveReceiptTokenMap(items, design);
  const overlays = (design.templateFields || [])
    .filter((f) => f.visible)
    .map((f) => {
      const value = f.customValue !== undefined && f.customValue !== '' ? f.customValue : (tokenMap[f.key] ?? `{{${f.key}}}`);
      const isSig = f.key === 'receiver_signature' || f.key === 'authorized_signature';
      return `<div style="position:absolute;left:${Number(f.xPct)}%;top:${Number(f.yPct)}%;font-size:${Number(f.fontSize || 12)}px;font-weight:${f.bold ? '800' : '500'};color:${escapeHtml(f.color || '#0f172a')};white-space:nowrap;line-height:1.2;${isSig ? 'border-top:1px solid #334155;padding-top:3px;min-width:130px;text-align:center;' : ''}">${escapeHtml(value)}</div>`;
    })
    .join('');

  return `
    <div style="position:relative;width:100%;font-family:ui-sans-serif,system-ui,sans-serif;border:1px solid #cbd5e1;background:#ffffff;overflow:hidden;margin-bottom:14px">
      <img src="${escapeHtml(design.customTemplateImage)}" alt="Fee Receipt Template" style="display:block;width:100%;height:auto" />
      <div style="position:absolute;top:6px;right:8px;font-size:9.5px;font-weight:800;letter-spacing:0.6px;background:rgba(255,255,255,0.9);border:1px solid #334155;padding:2px 7px;color:#0f172a">${escapeHtml(copyLabel)}</div>
      ${overlays}
    </div>`;
}

export function buildReceiptCopyHtml(
  items: PrintableReceiptItem[],
  design: FeeReceiptDesignConfig,
  copyLabel: string,
): string {
  if (design.designMode === 'template' && design.customTemplateImage) {
    return buildCustomTemplateCopyHtml(items, design, copyLabel);
  }
  const first = items[0];
  const totalPaid = items.reduce((s, i) => s + Number(i.amount_inr || 0), 0);
  const totalRem = items.reduce((s, i) => s + Number(i.remaining_due_inr || 0), 0);
  const depositAccount = first.deposit_account || extractDepositAccount(first.period_label);
  const isCompact = design.layoutStyle === 'compact';
  const isModern = design.layoutStyle === 'modern';
  const pad = isCompact ? '14px 16px' : '22px 24px';
  const headerStyles = isModern
    ? 'background:#0f172a;color:#ffffff;padding:14px 16px;margin:-22px -24px 14px -24px;'
    : 'border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:14px;';
  const compactHeaderAdjust = isModern && isCompact ? 'margin:-14px -16px 12px -16px;padding:12px 14px;' : headerStyles;
  const metaColor = isModern ? '#cbd5e1' : '#475569';
  const emblemBg = isModern ? 'background:#ffffff;color:#0f172a;' : 'background:#0f172a;color:#ffffff;';

  const rowsHtml = items
    .map(
      (item, index) => `
        <tr>
          <td style="padding:7px 8px;border:1px solid #cbd5e1;text-align:center;color:#475569;font-family:monospace">${index + 1}</td>
          <td style="padding:7px 8px;border:1px solid #cbd5e1;font-family:monospace;font-weight:700">${escapeHtml(item.receipt_number)}</td>
          <td style="padding:7px 8px;border:1px solid #cbd5e1;font-family:monospace">${escapeHtml(item.invoice_number)}</td>
          <td style="padding:7px 8px;border:1px solid #cbd5e1">${escapeHtml((item.period_label || 'Tuition Fee').replace(/\s*·\s*Account:[^·|]+/i, '').trim() || 'Tuition Fee')}</td>
          ${design.showPaymentMode ? `<td style="padding:7px 8px;border:1px solid #cbd5e1">${escapeHtml(item.payment_mode)}</td>` : ''}
          <td style="padding:7px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:700">₹${escapeHtml(Number(item.amount_inr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }))}</td>
        </tr>`,
    )
    .join('');

  const studentBits: string[] = [];
  if (design.showAdmissionNo && first.admission_number) studentBits.push(`<div><span style="color:#64748b">Adm No:</span> <strong>${escapeHtml(first.admission_number)}</strong></div>`);
  if (design.showRollNo && first.roll_number) studentBits.push(`<div><span style="color:#64748b">Roll No:</span> <strong>${escapeHtml(first.roll_number)}</strong></div>`);
  if (design.showClassSection && first.class_section_label) studentBits.push(`<div><span style="color:#64748b">Class:</span> <strong>${escapeHtml(first.class_section_label)}</strong></div>`);

  const receiptBits: string[] = [
    `<div><span style="color:#64748b">Date:</span> <strong>${escapeHtml((first.paid_at || new Date().toISOString()).slice(0, 10))}</strong></div>`,
  ];
  if (design.showCashierName) {
    receiptBits.push(`<div><span style="color:#64748b">Cashier:</span> <strong>${escapeHtml(first.cashier_name || 'Accounts Desk')}</strong></div>`);
  }
  if (design.showDepositAccount && depositAccount) {
    receiptBits.push(`<div><span style="color:#64748b">Account:</span> <strong>${escapeHtml(depositAccount)}</strong></div>`);
  }

  return `
    <div style="font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;border:1.5px solid #334155;padding:${pad};background:#ffffff;color:#0f172a;overflow:hidden">
      <div style="${compactHeaderAdjust}display:flex;justify-content:space-between;align-items:flex-start;gap:14px">
        <div style="display:flex;align-items:center;gap:12px;min-width:0">
          ${design.showEmblem ? `<div style="width:42px;height:42px;border-radius:4px;${emblemBg}display:flex;align-items:center;justify-content:center;font-weight:900;font-size:15px;letter-spacing:1px;flex-shrink:0">${escapeHtml(schoolInitials(design.schoolTitle))}</div>` : ''}
          <div style="min-width:0">
            <div style="font-size:${isCompact ? '15px' : '18px'};font-weight:900;letter-spacing:0.2px;line-height:1.2">${escapeHtml(design.schoolTitle)}</div>
            ${design.subtitle ? `<div style="font-size:11px;color:${metaColor};margin-top:2px">${escapeHtml(design.subtitle)}</div>` : ''}
            <div style="font-size:10.5px;color:${metaColor};margin-top:2px">
              ${escapeHtml(design.address)}${design.contact ? ` · ${escapeHtml(design.contact)}` : ''}${design.affiliationNo ? ` · Aff. No.: ${escapeHtml(design.affiliationNo)}` : ''}
            </div>
          </div>
        </div>
        <div style="text-align:right;flex-shrink:0">
          <div style="font-size:10.5px;font-weight:800;letter-spacing:0.8px;border:1px solid ${isModern ? '#64748b' : '#0f172a'};padding:3px 9px;display:inline-block">${escapeHtml(design.receiptTitle)}</div>
          <div style="font-size:10px;color:${metaColor};margin-top:5px;font-weight:700;letter-spacing:0.4px">${escapeHtml(copyLabel)}</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;border:1px solid #cbd5e1;background:#f8fafc;padding:9px 12px;margin-bottom:12px;font-size:11.5px;line-height:1.55">
        <div>
          <div style="font-size:13px;font-weight:900;color:#0f172a;margin-bottom:2px">${escapeHtml(first.student_name)}</div>
          ${studentBits.join('')}
        </div>
        <div style="text-align:right;font-family:ui-monospace,monospace;font-size:11px">
          ${receiptBits.join('')}
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:11.5px">
        <thead>
          <tr style="background:#f1f5f9">
            <th style="padding:7px 8px;border:1px solid #cbd5e1;text-align:center;width:36px">#</th>
            <th style="padding:7px 8px;border:1px solid #cbd5e1;text-align:left">Receipt #</th>
            <th style="padding:7px 8px;border:1px solid #cbd5e1;text-align:left">Invoice #</th>
            <th style="padding:7px 8px;border:1px solid #cbd5e1;text-align:left">Particulars</th>
            ${design.showPaymentMode ? '<th style="padding:7px 8px;border:1px solid #cbd5e1;text-align:left">Mode</th>' : ''}
            <th style="padding:7px 8px;border:1px solid #cbd5e1;text-align:right">Amount (₹)</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
        <tfoot>
          <tr style="background:#f0fdf4">
            <td colspan="${design.showPaymentMode ? 5 : 4}" style="padding:8px 8px;border:1px solid #cbd5e1;font-weight:800;text-align:right;color:#065f46">Total Collected</td>
            <td style="padding:8px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:900;font-size:13.5px;color:#065f46">₹${totalPaid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
          </tr>
          ${totalRem > 0 ? `<tr style="background:#fffbeb"><td colspan="${design.showPaymentMode ? 5 : 4}" style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-size:11px;font-weight:700;color:#92400e">Remaining Balance</td><td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-size:11.5px;color:#92400e;font-weight:800">₹${totalRem.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td></tr>` : ''}
        </tfoot>
      </table>

      ${design.showAmountInWords ? `<div style="margin-top:10px;padding:7px 10px;border:1px solid #e2e8f0;background:#f8fafc;font-size:11px;color:#334155"><strong>Amount in words:</strong> ${escapeHtml(amountToWordsInr(totalPaid))}</div>` : ''}

      <div style="margin-top:30px;display:flex;justify-content:space-between;align-items:flex-end;gap:24px">
        ${design.showReceiverSign ? `<div style="text-align:center;min-width:170px;border-top:1px solid #334155;padding-top:5px;font-size:11px;font-weight:700;color:#334155">${escapeHtml(design.receiverSignatureLabel || 'Receiver / Parent Signature')}</div>` : '<div></div>'}
        ${design.showAuthorizedSign ? `<div style="text-align:center;min-width:170px;border-top:1px solid #334155;padding-top:5px;font-size:11px;font-weight:700;color:#334155">${escapeHtml(design.signatureLabel || 'Authorized Signatory')}</div>` : '<div></div>'}
      </div>

      ${design.showFooterNote && design.footerNote ? `<div style="margin-top:14px;padding-top:8px;border-top:1px dashed #cbd5e1;font-size:10px;color:#64748b;text-align:center">${escapeHtml(design.footerNote)}</div>` : ''}
    </div>`;
}

export function buildReceiptDocumentHtml(items: PrintableReceiptItem[], design: FeeReceiptDesignConfig): string {
  if (items.length === 0) return '';
  if (design.copyMode === 'dual') {
    return `<div style="max-width:780px;margin:0 auto;padding:16px">
      ${buildReceiptCopyHtml(items, design, 'STUDENT / PARENT COPY')}
      <div style="border-top:1px dashed #64748b;margin:18px 0;text-align:center;font-size:9.5px;color:#64748b;letter-spacing:1px"></div>
      ${buildReceiptCopyHtml(items, design, 'SCHOOL / OFFICE COPY')}
    </div>`;
  }
  const label = design.copyMode === 'office' ? 'SCHOOL / OFFICE COPY' : 'STUDENT / PARENT COPY';
  return `<div style="max-width:780px;margin:0 auto;padding:16px">${buildReceiptCopyHtml(items, design, label)}</div>`;
}

export function FeeReceiptDesigner({
  schoolId,
  schoolName,
  defaultPrefix,
}: {
  schoolId?: string | null;
  schoolName?: string;
  defaultPrefix?: string;
}) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const canvasRef = React.useRef<HTMLDivElement | null>(null);
  const dragStateRef = React.useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);

  const [config, setConfig] = React.useState<FeeReceiptDesignConfig>(() =>
    loadFeeReceiptDesign(schoolId, schoolName, defaultPrefix),
  );
  const [selectedFieldId, setSelectedFieldId] = React.useState<string | null>(null);
  const [newKeyInput, setNewKeyInput] = React.useState('');
  const [newValInput, setNewValInput] = React.useState('');

  React.useEffect(() => {
    setConfig(loadFeeReceiptDesign(schoolId, schoolName, defaultPrefix));
  }, [schoolId, schoolName, defaultPrefix]);

  const sampleItems = React.useMemo<PrintableReceiptItem[]>(
    () => [
      {
        receipt_number: `${(config.receiptPrefix || 'RCP').toUpperCase()}-2026-0042`,
        invoice_number: 'INV-2026-0118',
        student_name: 'Aarav Sharma',
        admission_number: 'ADM-2026-089',
        roll_number: '14',
        class_section_label: 'Class 10-A',
        payment_mode: 'UPI / QR Code',
        deposit_account: 'HDFC Institutional Current Account',
        amount_inr: '15000.00',
        remaining_due_inr: '8200.00',
        paid_at: new Date().toISOString(),
        cashier_name: 'Accounts Desk',
        period_label: 'Quarterly Fee (Q2)',
      },
    ],
    [config.receiptPrefix],
  );

  const tokenMap = React.useMemo(
    () => resolveReceiptTokenMap(sampleItems, config),
    [sampleItems, config],
  );

  const update = <K extends keyof FeeReceiptDesignConfig>(key: K, value: FeeReceiptDesignConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const updateField = (id: string, patch: Partial<ReceiptTemplateField>) => {
    setConfig((prev) => ({
      ...prev,
      templateFields: prev.templateFields.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  };

  const removeField = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      templateFields: prev.templateFields.filter((f) => f.id !== id),
    }));
    if (selectedFieldId === id) setSelectedFieldId(null);
  };

  const handleUploadTemplate = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast({
        type: 'error',
        title: t('Upload a PNG, JPG, or WEBP template image.', 'कृपया PNG, JPG या WEBP इमेज अपलोड करें।'),
      });
      return;
    }
    if (file.size > 3.5 * 1024 * 1024) {
      showToast({
        type: 'error',
        title: t('Template image must be under 3.5 MB.', 'टेम्पलेट इमेज 3.5 MB से छोटी होनी चाहिए।'),
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setConfig((prev) => ({
        ...prev,
        designMode: 'template',
        customTemplateImage: dataUrl,
        customTemplateName: file.name,
      }));
      showToast({
        type: 'success',
        title: t('Receipt template uploaded. Drag fields into place and save.', 'टेम्पलेट अपलोड हुआ। फ़ील्ड सेट करें और सहेजें।'),
      });
    };
    reader.readAsDataURL(file);
  };

  const handleAddBuiltInToken = (tok: (typeof RECEIPT_TEMPLATE_TOKENS)[number]) => {
    const existing = config.templateFields.find((f) => f.key === tok.key && !f.customValue);
    if (existing) {
      updateField(existing.id, { visible: true });
      setSelectedFieldId(existing.id);
      return;
    }
    const newField: ReceiptTemplateField = {
      id: `tok:${tok.key}:${Date.now()}`,
      key: tok.key,
      label: tok.label,
      xPct: tok.defaultX,
      yPct: tok.defaultY,
      fontSize: tok.fontSize ?? 12,
      bold: Boolean(tok.bold),
      color: '#0f172a',
      visible: true,
    };
    setConfig((prev) => ({ ...prev, templateFields: [...prev.templateFields, newField] }));
    setSelectedFieldId(newField.id);
  };

  const handleAddCustomKeyValue = () => {
    const cleanKey = newKeyInput.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    const cleanVal = newValInput.trim();
    if (!cleanKey) {
      showToast({ type: 'error', title: t('Enter a key name first.', 'पहले कुंजी नाम दर्ज करें।') });
      return;
    }
    const newField: ReceiptTemplateField = {
      id: `custom:${cleanKey}:${Date.now()}`,
      key: cleanKey,
      label: newKeyInput.trim(),
      customValue: cleanVal || `{{${cleanKey}}}`,
      xPct: 20,
      yPct: 50,
      fontSize: 12,
      bold: false,
      color: '#0f172a',
      visible: true,
    };
    setConfig((prev) => ({ ...prev, templateFields: [...prev.templateFields, newField] }));
    setSelectedFieldId(newField.id);
    setNewKeyInput('');
    setNewValInput('');
  };

  const handleSave = () => {
    const ok = saveFeeReceiptDesign(schoolId, config);
    if (ok) {
      showToast({
        type: 'success',
        title: t('Receipt design saved.', 'रसीद डिज़ाइन सहेजा गया।'),
      });
    } else {
      showToast({
        type: 'error',
        title: t('Could not save (template image may be too large for browser storage).', 'सहेज नहीं सके (इमेज बहुत बड़ी हो सकती है)।'),
      });
    }
  };

  const handleReset = () => {
    const fresh: FeeReceiptDesignConfig = {
      ...DEFAULT_RECEIPT_DESIGN,
      schoolTitle: schoolName?.trim() || DEFAULT_RECEIPT_DESIGN.schoolTitle,
      receiptPrefix: defaultPrefix?.trim() || DEFAULT_RECEIPT_DESIGN.receiptPrefix,
    };
    setConfig(fresh);
    saveFeeReceiptDesign(schoolId, fresh);
    setSelectedFieldId(null);
    showToast({
      type: 'info',
      title: t('Receipt design reset to defaults.', 'रसीद डिज़ाइन डिफ़ॉल्ट पर रीसेट हुआ।'),
    });
  };

  const handlePrintSample = () => {
    printHtmlViaIframe(
      buildReceiptDocumentHtml(sampleItems, config),
      `Sample Receipt ${sampleItems[0].receipt_number}`,
    );
  };

  const startDrag = (e: React.PointerEvent<HTMLDivElement>, field: ReceiptTemplateField) => {
    if (!canvasRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = canvasRef.current.getBoundingClientRect();
    const curX = (field.xPct / 100) * rect.width;
    const curY = (field.yPct / 100) * rect.height;
    dragStateRef.current = {
      id: field.id,
      offsetX: e.clientX - rect.left - curX,
      offsetY: e.clientY - rect.top - curY,
    };
    setSelectedFieldId(field.id);
  };

  const onDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const nextX = ((e.clientX - rect.left - dragStateRef.current.offsetX) / rect.width) * 100;
    const nextY = ((e.clientY - rect.top - dragStateRef.current.offsetY) / rect.height) * 100;
    updateField(dragStateRef.current.id, {
      xPct: Math.round(Math.max(0, Math.min(92, nextX)) * 10) / 10,
      yPct: Math.round(Math.max(0, Math.min(95, nextY)) * 10) / 10,
    });
  };

  const endDrag = () => {
    dragStateRef.current = null;
  };

  const selectedField = config.templateFields.find((f) => f.id === selectedFieldId) ?? null;

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-3 overflow-hidden w-full">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleUploadTemplate}
      />

      {/* LEFT: Mode Switch + Template Upload & Keys OR Built-in Settings */}
      <VFCard
        className="min-h-0 flex flex-col min-w-0"
        title={t('Receipt Design', 'रसीद डिज़ाइन')}
        actions={
          <div className="flex items-center gap-1.5">
            <VFButton
              size="sm"
              variant="outline"
              className="h-7 px-2 rounded-[4px]"
              leftIcon={<RotateCcw className="h-3 w-3" />}
              onClick={handleReset}
            >
              {t('Reset', 'रीसेट')}
            </VFButton>
            <VFButton
              size="sm"
              variant="primary"
              className="h-7 px-2.5 rounded-[4px] font-bold"
              leftIcon={<Save className="h-3 w-3" />}
              onClick={handleSave}
            >
              {t('Save', 'सहेजें')}
            </VFButton>
          </div>
        }
        bodyClassName="p-3 overflow-y-auto flex-1 min-h-0 space-y-3"
      >
        {/* Design Mode Toggle */}
        <div className="grid grid-cols-2 gap-1.5 rounded-[4px] border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => update('designMode', 'template')}
            className={cn(
              'h-7 rounded-[3px] text-xs font-bold transition-colors cursor-pointer',
              config.designMode === 'template'
                ? 'bg-white border border-slate-300 text-slate-950'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            {t('Upload Template', 'टेम्पलेट अपलोड')}
          </button>
          <button
            type="button"
            onClick={() => update('designMode', 'builtin')}
            className={cn(
              'h-7 rounded-[3px] text-xs font-bold transition-colors cursor-pointer',
              config.designMode === 'builtin'
                ? 'bg-white border border-slate-300 text-slate-950'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            {t('Built-in Design', 'बिल्ट-इन डिज़ाइन')}
          </button>
        </div>

        {/* Copy Mode (applies to both) */}
        <VFSelect
          label={t('Copy Mode', 'कॉपी प्रकार')}
          value={config.copyMode}
          onChange={(e) => update('copyMode', String(e.target.value) as ReceiptCopyMode)}
          className="h-8 rounded-[4px]"
          options={[
            { label: t('Dual Copy (Student + Office)', 'दोहरी प्रति (दोनों)'), value: 'dual' },
            { label: t('Student / Parent Copy', 'विद्यार्थी प्रति'), value: 'student' },
            { label: t('School / Office Copy', 'कार्यालय प्रति'), value: 'office' },
          ]}
        />

        {config.designMode === 'template' ? (
          <div className="space-y-3">
            {/* Upload Box */}
            <div className="rounded-[4px] border border-dashed border-slate-300 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    {config.customTemplateImage
                      ? config.customTemplateName || t('Uploaded Receipt Template', 'अपलोड किया गया टेम्पलेट')
                      : t('Upload your Fee Receipt Template', 'अपना रसीद टेम्पलेट अपलोड करें')}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {t('PNG, JPG, or WEBP (max 3.5 MB). Drag keys on the preview.', 'PNG, JPG या WEBP (अधिकतम 3.5 MB)')}
                  </p>
                </div>
                {config.customTemplateImage && (
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 rounded-[4px] text-rose-700 shrink-0"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        customTemplateImage: '',
                        customTemplateName: '',
                      }))
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </VFButton>
                )}
              </div>
              <VFButton
                size="sm"
                variant="outline"
                className="h-8 w-full rounded-[4px] bg-white font-semibold"
                leftIcon={config.customTemplateImage ? <ImagePlus className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" />}
                onClick={() => fileInputRef.current?.click()}
              >
                {config.customTemplateImage
                  ? t('Replace Template Image', 'टेम्पलेट बदलें')
                  : t('Choose Template Image', 'टेम्पलेट इमेज चुनें')}
              </VFButton>
            </div>

            {/* Selected Field Controls */}
            {selectedField && (
              <div className="rounded-[4px] border border-primary/40 bg-orange-50/40 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black font-mono text-slate-950 truncate">
                    {`{{${selectedField.key}}}`}
                  </span>
                  <button
                    type="button"
                    className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                    onClick={() => removeField(selectedField.id)}
                  >
                    {t('Remove', 'हटाएँ')}
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <VFInput
                    label="X %"
                    type="number"
                    min={0}
                    max={92}
                    step={0.5}
                    value={String(selectedField.xPct)}
                    onChange={(e) => updateField(selectedField.id, { xPct: Number(e.target.value) || 0 })}
                    className="h-7 rounded-[4px] font-mono text-xs bg-white"
                  />
                  <VFInput
                    label="Y %"
                    type="number"
                    min={0}
                    max={95}
                    step={0.5}
                    value={String(selectedField.yPct)}
                    onChange={(e) => updateField(selectedField.id, { yPct: Number(e.target.value) || 0 })}
                    className="h-7 rounded-[4px] font-mono text-xs bg-white"
                  />
                  <VFInput
                    label={t('Size', 'आकार')}
                    type="number"
                    min={8}
                    max={28}
                    value={String(selectedField.fontSize)}
                    onChange={(e) => updateField(selectedField.id, { fontSize: Number(e.target.value) || 12 })}
                    className="h-7 rounded-[4px] font-mono text-xs bg-white"
                  />
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-slate-700">{t('Color', 'रंग')}</span>
                    <input
                      type="color"
                      value={selectedField.color}
                      onChange={(e) => updateField(selectedField.id, { color: e.target.value })}
                      className="h-7 w-full rounded-[4px] border border-slate-300 bg-white cursor-pointer"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  <VFCheckbox
                    label={t('Bold', 'बोल्ड')}
                    checked={selectedField.bold}
                    onChange={(e) => updateField(selectedField.id, { bold: e.target.checked })}
                  />
                  <VFCheckbox
                    label={t('Visible', 'दिखाएँ')}
                    checked={selectedField.visible}
                    onChange={(e) => updateField(selectedField.id, { visible: e.target.checked })}
                  />
                </div>
                {selectedField.customValue !== undefined && (
                  <VFInput
                    label={t('Static Value', 'मान')}
                    value={selectedField.customValue}
                    onChange={(e) => updateField(selectedField.id, { customValue: e.target.value })}
                    className="h-7 rounded-[4px] text-xs bg-white"
                  />
                )}
              </div>
            )}

            {/* Dynamic Keys Picker */}
            <div className="rounded-[4px] border border-slate-200 bg-white p-2.5 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                {t('Receipt Keys (Click to add / focus)', 'रसीद कुंजियाँ (जोड़ने के लिए क्लिक करें)')}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {RECEIPT_TEMPLATE_TOKENS.map((tok) => {
                  const active = config.templateFields.some((f) => f.key === tok.key && f.visible);
                  return (
                    <button
                      key={tok.key}
                      type="button"
                      onClick={() => handleAddBuiltInToken(tok)}
                      className={cn(
                        'px-2 py-1 rounded-[3px] border text-[11px] font-mono font-semibold transition-colors cursor-pointer',
                        active
                          ? 'border-blue-300 bg-blue-50 text-blue-900'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-400',
                      )}
                    >
                      {`{{${tok.key}}}`}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Add Custom Key-Value Pair */}
            <div className="rounded-[4px] border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                {t('Add Custom Key / Value', 'कस्टम कुंजी / मान जोड़ें')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <VFInput
                  placeholder={t('Key (e.g. affiliation_no)', 'कुंजी (जैसे affiliation_no)')}
                  value={newKeyInput}
                  onChange={(e) => setNewKeyInput(e.target.value)}
                  className="h-8 rounded-[4px] font-mono text-xs bg-white"
                />
                <VFInput
                  placeholder={t('Value (e.g. 1030123)', 'मान (जैसे 1030123)')}
                  value={newValInput}
                  onChange={(e) => setNewValInput(e.target.value)}
                  className="h-8 rounded-[4px] text-xs bg-white"
                />
              </div>
              <VFButton
                size="sm"
                variant="outline"
                className="h-7 px-3 rounded-[4px] bg-white font-semibold"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={handleAddCustomKeyValue}
              >
                {t('Add Key to Template', 'टेम्पलेट में कुंजी जोड़ें')}
              </VFButton>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="sm:col-span-2">
                <VFInput
                  label={t('School / Header Title', 'विद्यालय का नाम / शीर्षक')}
                  value={config.schoolTitle}
                  onChange={(e) => update('schoolTitle', e.target.value)}
                  className="h-8 rounded-[4px]"
                />
              </div>
              <div className="sm:col-span-2">
                <VFInput
                  label={t('Subtitle / Tagline', 'उपशीर्षक')}
                  value={config.subtitle}
                  onChange={(e) => update('subtitle', e.target.value)}
                  className="h-8 rounded-[4px]"
                />
              </div>
              <VFInput
                label={t('Address / City', 'पता / शहर')}
                value={config.address}
                onChange={(e) => update('address', e.target.value)}
                className="h-8 rounded-[4px]"
              />
              <VFInput
                label={t('Contact / Phone', 'संपर्क / फ़ोन')}
                value={config.contact}
                onChange={(e) => update('contact', e.target.value)}
                className="h-8 rounded-[4px]"
              />
              <VFInput
                label={t('Affiliation / Reg. No.', 'संबद्धता / पंजीयन सं.')}
                value={config.affiliationNo}
                onChange={(e) => update('affiliationNo', e.target.value)}
                placeholder="e.g. 1030123"
                className="h-8 rounded-[4px] font-mono"
              />
              <VFInput
                label={t('Receipt Prefix', 'रसीद प्रीफ़िक्स')}
                value={config.receiptPrefix}
                onChange={(e) => update('receiptPrefix', e.target.value.toUpperCase())}
                className="h-8 rounded-[4px] font-mono"
              />
              <VFInput
                label={t('Receipt Title', 'रसीद शीर्षक')}
                value={config.receiptTitle}
                onChange={(e) => update('receiptTitle', e.target.value)}
                className="h-8 rounded-[4px]"
              />
              <VFSelect
                label={t('Layout Style', 'लेआउट शैली')}
                value={config.layoutStyle}
                onChange={(e) => update('layoutStyle', String(e.target.value) as ReceiptLayoutStyle)}
                className="h-8 rounded-[4px]"
                options={[
                  { label: t('Classic (Bordered)', 'क्लासिक'), value: 'classic' },
                  { label: t('Compact (Slip)', 'कॉम्पैक्ट'), value: 'compact' },
                  { label: t('Modern (Dark Header)', 'मॉडर्न'), value: 'modern' },
                ]}
              />
              <VFInput
                label={t('Receiver Signature Label', 'प्राप्तकर्ता हस्ताक्षर लेबल')}
                value={config.receiverSignatureLabel}
                onChange={(e) => update('receiverSignatureLabel', e.target.value)}
                className="h-8 rounded-[4px]"
              />
              <VFInput
                label={t('Authorized Signature Label', 'अधिकृत हस्ताक्षर लेबल')}
                value={config.signatureLabel}
                onChange={(e) => update('signatureLabel', e.target.value)}
                className="h-8 rounded-[4px]"
              />
            </div>

            <div className="rounded-[4px] border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                {t('Visible Fields', 'दिखने वाले फ़ील्ड')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <VFCheckbox label={t('School Emblem', 'संस्था प्रतीक')} checked={config.showEmblem} onChange={(e) => update('showEmblem', e.target.checked)} />
                <VFCheckbox label={t('Admission No.', 'प्रवेश क्र.')} checked={config.showAdmissionNo} onChange={(e) => update('showAdmissionNo', e.target.checked)} />
                <VFCheckbox label={t('Roll No.', 'रोल क्र.')} checked={config.showRollNo} onChange={(e) => update('showRollNo', e.target.checked)} />
                <VFCheckbox label={t('Class & Section', 'कक्षा व वर्ग')} checked={config.showClassSection} onChange={(e) => update('showClassSection', e.target.checked)} />
                <VFCheckbox label={t('Payment Mode', 'भुगतान माध्यम')} checked={config.showPaymentMode} onChange={(e) => update('showPaymentMode', e.target.checked)} />
                <VFCheckbox label={t('Deposit Account', 'जमा खाता')} checked={config.showDepositAccount} onChange={(e) => update('showDepositAccount', e.target.checked)} />
                <VFCheckbox label={t('Cashier Name', 'कैशियर का नाम')} checked={config.showCashierName} onChange={(e) => update('showCashierName', e.target.checked)} />
                <VFCheckbox label={t('Amount in Words', 'शब्दों में राशि')} checked={config.showAmountInWords} onChange={(e) => update('showAmountInWords', e.target.checked)} />
                <VFCheckbox label={t('Receiver Signature', 'प्राप्तकर्ता हस्ताक्षर')} checked={config.showReceiverSign} onChange={(e) => update('showReceiverSign', e.target.checked)} />
                <VFCheckbox label={t('Authorized Signature', 'अधिकृत हस्ताक्षर')} checked={config.showAuthorizedSign} onChange={(e) => update('showAuthorizedSign', e.target.checked)} />
                <VFCheckbox label={t('Footer Note / Terms', 'फ़ुटर टिप्पणी')} checked={config.showFooterNote} onChange={(e) => update('showFooterNote', e.target.checked)} />
              </div>
            </div>

            {config.showFooterNote && (
              <VFInput
                label={t('Footer Declaration / Note', 'फ़ुटर घोषणा / टिप्पणी')}
                value={config.footerNote}
                onChange={(e) => update('footerNote', e.target.value)}
                className="h-8 rounded-[4px]"
              />
            )}
          </div>
        )}
      </VFCard>

      {/* RIGHT: Live Preview / Drag-and-Drop Template Canvas */}
      <VFCard
        className="min-h-0 flex flex-col min-w-0"
        title={
          config.designMode === 'template'
            ? t('Template Canvas (Drag keys to position)', 'टेम्पलेट कैनवास (कुंजियाँ खींचकर सेट करें)')
            : t('Live Receipt Preview', 'लाइव रसीद पूर्वावलोकन')
        }
        actions={
          <VFButton
            size="sm"
            variant="outline"
            className="h-7 px-2.5 rounded-[4px]"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            onClick={handlePrintSample}
          >
            {t('Print Sample', 'नमूना प्रिंट')}
          </VFButton>
        }
        bodyClassName="p-4 overflow-y-auto flex-1 min-h-0 bg-slate-100"
      >
        {config.designMode === 'template' ? (
          config.customTemplateImage ? (
            <div
              ref={canvasRef}
              onPointerMove={onDragMove}
              onPointerUp={endDrag}
              onPointerLeave={endDrag}
              className="relative w-full border border-slate-300 bg-white select-none overflow-hidden"
            >
              <img
                src={config.customTemplateImage}
                alt="Uploaded Fee Receipt Template"
                draggable={false}
                className="block w-full h-auto pointer-events-none"
              />
              {config.templateFields
                .filter((f) => f.visible)
                .map((field) => {
                  const isSel = field.id === selectedFieldId;
                  const val =
                    field.customValue !== undefined && field.customValue !== ''
                      ? field.customValue
                      : (tokenMap[field.key] ?? `{{${field.key}}}`);
                  const isSig =
                    field.key === 'receiver_signature' || field.key === 'authorized_signature';
                  return (
                    <div
                      key={field.id}
                      onPointerDown={(e) => startDrag(e, field)}
                      style={{
                        left: `${field.xPct}%`,
                        top: `${field.yPct}%`,
                        fontSize: `${field.fontSize}px`,
                        fontWeight: field.bold ? 800 : 500,
                        color: field.color,
                      }}
                      className={cn(
                        'absolute px-1 py-0.5 cursor-move whitespace-nowrap rounded-[2px] border',
                        isSel
                          ? 'border-primary bg-orange-50/90 ring-1 ring-primary'
                          : 'border-dashed border-blue-400/80 bg-white/70 hover:border-primary',
                        isSig && 'min-w-[130px] text-center border-t-2 border-t-slate-700',
                      )}
                      title={`{{${field.key}}}`}
                    >
                      {val}
                    </div>
                  );
                })}
            </div>
          ) : (
            <div className="h-full min-h-[300px] flex flex-col items-center justify-center rounded-[4px] border border-dashed border-slate-300 bg-white p-8 text-center gap-3">
              <ImagePlus className="h-8 w-8 text-slate-400" />
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {t('No template image uploaded yet', 'अभी कोई टेम्पलेट इमेज अपलोड नहीं हुई')}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {t(
                    'Upload your blank school fee receipt (PNG/JPG/WEBP), then place dynamic keys like {{student_name}}, {{amount_inr}}, and {{receiver_signature}} anywhere on it.',
                    'अपनी खाली शुल्क रसीद अपलोड करें और उस पर {{student_name}}, {{amount_inr}}, {{receiver_signature}} जैसी कुंजियाँ रखें।',
                  )}
                </p>
              </div>
              <VFButton
                size="sm"
                variant="primary"
                className="h-8 px-4 rounded-[4px] font-bold"
                leftIcon={<Upload className="h-3.5 w-3.5" />}
                onClick={() => fileInputRef.current?.click()}
              >
                {t('Upload Receipt Template', 'रसीद टेम्पलेट अपलोड करें')}
              </VFButton>
            </div>
          )
        ) : (
          <div
            className="w-full"
            // Rendered strictly with escapeHtml() inside buildReceiptCopyHtml
            dangerouslySetInnerHTML={{
              __html: buildReceiptCopyHtml(
                sampleItems,
                config,
                config.copyMode === 'office'
                  ? 'SCHOOL / OFFICE COPY'
                  : config.copyMode === 'dual'
                    ? 'STUDENT / PARENT COPY (+ OFFICE COPY ON PRINT)'
                    : 'STUDENT / PARENT COPY',
              ),
            }}
          />
        )}
      </VFCard>
    </div>
  );
}
