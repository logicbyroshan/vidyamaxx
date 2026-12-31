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

export type ReceiptLayoutStyle =
  | 'royal-blue'
  | 'amber-wave'
  | 'vertical-violet'
  | 'minimal-academy'
  | 'classic'
  | 'compact'
  | 'modern';
export type ReceiptCopyMode = 'student' | 'office' | 'dual';
export type ReceiptDesignMode = 'builtin' | 'template';

export interface ReceiptTemplateField {
  id: string;
  key: string;
  label: string;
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
  logoImage: string;
  bannerPhotoImage: string;
  primaryColor: string;
  accentColor: string;
  schoolTitle: string;
  subtitle: string;
  address: string;
  contact: string;
  affiliationNo: string;
  receiptTitle: string;
  receiptPrefix: string;
  thankYouText: string;
  taxRatePct: string;
  layoutStyle: ReceiptLayoutStyle;
  copyMode: ReceiptCopyMode;
  showEmblem: boolean;
  showBannerPhoto: boolean;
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

export const TEMPLATE_PRESETS: Array<{
  id: ReceiptLayoutStyle;
  name: string;
  nameHi: string;
  primaryColor: string;
  accentColor: string;
  receiptTitle: string;
  description: string;
}> = [
  {
    id: 'royal-blue',
    name: 'Royal Blue',
    nameHi: 'रॉयल ब्लू',
    primaryColor: '#0072CE',
    accentColor: '#FFE600',
    receiptTitle: 'INVOICE',
    description: 'Blue canvas, yellow header bar & arch',
  },
  {
    id: 'amber-wave',
    name: 'Amber Wave',
    nameHi: 'एम्बर वेव',
    primaryColor: '#6D28D9',
    accentColor: '#FFC72C',
    receiptTitle: 'INVOICE',
    description: 'Curved banner, golden card & Thank You',
  },
  {
    id: 'vertical-violet',
    name: 'Vertical Violet',
    nameHi: 'वर्टिकल वायलेट',
    primaryColor: '#6D28D9',
    accentColor: '#0EA5E9',
    receiptTitle: 'INVOICE',
    description: 'Vertical side title & outlined box',
  },
  {
    id: 'minimal-academy',
    name: 'Minimal Academy',
    nameHi: 'मिनिमल एकेडमी',
    primaryColor: '#0F172A',
    accentColor: '#64748B',
    receiptTitle: 'SCHOOL FEE RECEIPT',
    description: 'Clean monochrome Swiss receipt',
  },
];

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
  logoImage: '',
  bannerPhotoImage: '',
  primaryColor: '#0072CE',
  accentColor: '#FFE600',
  schoolTitle: 'Trinity Convent Senior Secondary School',
  subtitle: 'CBSE Affiliated Co-Educational Institution',
  address: 'Vidisha, Madhya Pradesh',
  contact: 'accounts@school.edu.in',
  affiliationNo: '',
  receiptTitle: 'INVOICE',
  receiptPrefix: 'RCP',
  thankYouText: 'THANK YOU',
  taxRatePct: '0',
  layoutStyle: 'royal-blue',
  copyMode: 'student',
  showEmblem: true,
  showBannerPhoto: true,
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
  footerNote: 'This receipt confirms fee payment received. Fees once paid are subject to school refund rules.',
};

function storageKey(schoolId?: string | null) {
  return `adarshflow:fee-receipt-design:${schoolId || 'default'}`;
}

export function extractDepositAccount(periodLabel?: string | null): string {
  if (!periodLabel) return '';
  const match = periodLabel.match(/Account:\s*([^·|]+)/i);
  return match ? match[1].trim() : '';
}

function cleanParticulars(periodLabel?: string | null): string {
  return (periodLabel || 'Tuition Fee').replace(/\s*·\s*Account:[^·|]+/i, '').trim() || 'Tuition Fee';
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

function fmtInr(val: number): string {
  return `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function schoolInitials(name: string): string {
  const words = (name || 'AF').trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
}

function safeHex(val: string | undefined, fallback: string): string {
  return val && /^#[0-9a-fA-F]{3,8}$/.test(val.trim()) ? val.trim() : fallback;
}

export function resolveReceiptTokenMap(
  items: PrintableReceiptItem[],
  design: FeeReceiptDesignConfig,
): Record<string, string> {
  const first = items[0];
  const totalPaid = items.reduce((s, i) => s + Number(i.amount_inr || 0), 0);
  const totalRem = items.reduce((s, i) => s + Number(i.remaining_due_inr || 0), 0);
  const depositAccount = first.deposit_account || extractDepositAccount(first.period_label);

  return {
    receipt_number: items.map((i) => i.receipt_number).join(', '),
    receipt_date: (first.paid_at || new Date().toISOString()).slice(0, 10),
    invoice_number: items.map((i) => i.invoice_number).join(', '),
    student_name: first.student_name || '',
    admission_number: first.admission_number || '',
    roll_number: first.roll_number || '',
    class_section: first.class_section_label || '',
    period_label: items.map((i) => cleanParticulars(i.period_label)).join(', '),
    payment_mode: first.payment_mode || '',
    deposit_account: depositAccount || '',
    amount_inr: fmtInr(totalPaid),
    amount_words: amountToWordsInr(totalPaid),
    remaining_due: fmtInr(totalRem),
    cashier_name: first.cashier_name || 'Accounts Desk',
    school_name: design.schoolTitle || '',
    receiver_signature: design.receiverSignatureLabel || 'Receiver / Parent Signature',
    authorized_signature: design.signatureLabel || 'Authorized Signatory',
  };
}

function renderLogoHtml(design: FeeReceiptDesignConfig, bg: string, fg: string, size = 40, variant: 'solid' | 'outlined' | 'stacked' = 'solid'): string {
  if (!design.showEmblem) return '';
  if (design.logoImage) {
    return `<img src="${escapeHtml(design.logoImage)}" alt="Logo" style="width:${size}px;height:${size}px;object-fit:contain;border-radius:4px;background:#ffffff;padding:2px;flex-shrink:0" />`;
  }
  const init = escapeHtml(schoolInitials(design.schoolTitle));
  if (variant === 'stacked') {
    const a = init.slice(0, 1) || 'A';
    const b = init.slice(1, 2) || 'F';
    return `<div style="width:${size}px;height:${size}px;border:2.5px solid ${fg};border-radius:7px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:900;font-size:${Math.round(size * 0.3)}px;line-height:0.95;letter-spacing:1.2px;color:${fg};flex-shrink:0"><span>${a}${b}</span><span style="font-size:${Math.round(size * 0.16)}px;letter-spacing:0.6px;margin-top:1px;opacity:0.8">EST</span></div>`;
  }
  if (variant === 'outlined') {
    return `<div style="width:${size}px;height:${size}px;border:2px solid ${fg};border-radius:6px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:${Math.round(size * 0.34)}px;color:${fg};flex-shrink:0">${init}</div>`;
  }
  return `<div style="width:${size}px;height:${size}px;border-radius:7px;background:${bg};color:${fg};display:flex;align-items:center;justify-content:center;font-weight:900;font-size:${Math.round(size * 0.36)}px;letter-spacing:0.5px;flex-shrink:0">${init}</div>`;
}

function renderSignaturesHtml(design: FeeReceiptDesignConfig, color = '#334155', lineColor = '#334155', marginTop = 26): string {
  if (!design.showReceiverSign && !design.showAuthorizedSign) return '';
  return `
    <div style="margin-top:${marginTop}px;display:flex;justify-content:space-between;align-items:flex-end;gap:24px;position:relative;z-index:2">
      ${design.showReceiverSign ? `<div style="text-align:center;min-width:160px;border-top:1px solid ${lineColor};padding-top:4px;font-size:10.5px;font-weight:700;color:${color}">${escapeHtml(design.receiverSignatureLabel || 'Receiver / Parent Signature')}</div>` : '<div></div>'}
      ${design.showAuthorizedSign ? `<div style="text-align:center;min-width:160px;border-top:1px solid ${lineColor};padding-top:4px;font-size:10.5px;font-weight:700;color:${color}">${escapeHtml(design.signatureLabel || 'Authorized Signatory')}</div>` : '<div></div>'}
    </div>`;
}

// Crisp inline SVG decorative stationery marks
const SVG_PAPERCLIP = `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>`;
const SVG_SPARKLE = (c: string) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"><line x1="12" y1="2" x2="12" y2="8"/><line x1="12" y1="16" x2="12" y2="22"/><line x1="2" y1="12" x2="8" y2="12"/><line x1="16" y1="12" x2="22" y2="12"/><line x1="5" y1="5" x2="9" y2="9"/><line x1="15" y1="15" x2="19" y2="19"/><line x1="19" y1="5" x2="15" y2="9"/><line x1="9" y1="15" x2="5" y2="19"/></svg>`;
const SVG_RULER = (c: string) => `<svg width="36" height="36" viewBox="0 0 40 40" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"><polygon points="6,34 34,34 34,6"/><polygon points="22,28 28,28 28,22"/></svg>`;
const SVG_COMPASS = (c: string) => `<svg width="32" height="36" viewBox="0 0 36 40" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round"><circle cx="18" cy="9" r="3"/><line x1="16" y1="12" x2="8" y2="35"/><line x1="20" y1="12" x2="28" y2="35"/><path d="M11 25 Q18 28 25 25"/></svg>`;
const SVG_PENCIL = (c: string) => `<svg width="34" height="24" viewBox="0 0 38 24" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"><path d="M4 16 L28 4 L33 10 L9 22 L3 21 Z"/><line x1="24" y1="6" x2="29" y2="12"/></svg>`;

// ─── TEMPLATE 1: ROYAL BLUE ───
function buildRoyalBlueHtml(items: PrintableReceiptItem[], design: FeeReceiptDesignConfig, copyLabel: string): string {
  const first = items[0];
  const primary = safeHex(design.primaryColor, '#0072CE');
  const accent = safeHex(design.accentColor, '#FFE600');
  const totalPaid = items.reduce((s, i) => s + Number(i.amount_inr || 0), 0);
  const totalRem = items.reduce((s, i) => s + Number(i.remaining_due_inr || 0), 0);
  const depositAccount = first.deposit_account || extractDepositAccount(first.period_label);
  const dateStr = (first.paid_at || new Date().toISOString()).slice(0, 10);

  const rowsHtml = items
    .map(
      (item) => `
        <tr>
          <td style="padding:11px 10px;border-bottom:1px solid rgba(255,255,255,0.22);font-size:12px;color:#ffffff">
            <div style="font-weight:700">${escapeHtml(cleanParticulars(item.period_label))}</div>
            <div style="opacity:0.78;font-family:monospace;font-size:10px">${escapeHtml(item.invoice_number)}</div>
          </td>
          <td style="padding:11px 10px;border-bottom:1px solid rgba(255,255,255,0.22);text-align:right;font-family:monospace;font-size:12px;color:#ffffff">${escapeHtml(fmtInr(Number(item.amount_inr || 0)))}</td>
          <td style="padding:11px 10px;border-bottom:1px solid rgba(255,255,255,0.22);text-align:center;font-family:monospace;font-size:12px;color:#ffffff">1</td>
          <td style="padding:11px 10px;border-bottom:1px solid rgba(255,255,255,0.22);text-align:right;font-family:monospace;font-size:12px;font-weight:800;color:#ffffff">${escapeHtml(fmtInr(Number(item.amount_inr || 0)))}</td>
        </tr>`,
    )
    .join('');

  const studentMeta = [
    design.showAdmissionNo && first.admission_number ? `Adm: ${escapeHtml(first.admission_number)}` : '',
    design.showRollNo && first.roll_number ? `Roll: ${escapeHtml(first.roll_number)}` : '',
    design.showClassSection && first.class_section_label ? escapeHtml(first.class_section_label) : '',
  ].filter(Boolean).join(' · ');

  return `
    <div style="font-family:ui-sans-serif,system-ui,sans-serif;background:${primary};color:#ffffff;position:relative;overflow:hidden;border:1px solid #cbd5e1">
      <div style="position:absolute;left:43%;top:112px;transform:rotate(-22deg);opacity:0.9;pointer-events:none">${SVG_PAPERCLIP}</div>
      <div style="position:absolute;right:24%;bottom:125px;transform:rotate(14deg);opacity:0.9;pointer-events:none">${SVG_PAPERCLIP}</div>
      <div style="position:absolute;left:18%;bottom:110px;transform:rotate(38deg);opacity:0.75;pointer-events:none">${SVG_PAPERCLIP}</div>

      <div style="padding:28px 32px 16px 32px;position:relative;z-index:2">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px">
          <div style="display:flex;align-items:center;gap:11px;min-width:0">
            ${renderLogoHtml(design, '#ffffff', primary, 42)}
            <div style="min-width:0">
              <div style="font-size:15px;font-weight:900;letter-spacing:0.3px;line-height:1.12;color:#ffffff;text-transform:uppercase">${escapeHtml(design.schoolTitle)}</div>
              ${design.subtitle ? `<div style="font-size:10px;opacity:0.88;margin-top:2px">${escapeHtml(design.subtitle)}</div>` : ''}
            </div>
          </div>
          <div style="text-align:right;flex-shrink:0">
            <div style="font-size:36px;font-weight:900;letter-spacing:1.5px;color:${accent};line-height:0.92;text-shadow:0 2px 0 rgba(0,0,0,0.12)">${escapeHtml(design.receiptTitle || 'INVOICE')}</div>
            <div style="font-size:9px;font-weight:800;letter-spacing:0.8px;opacity:0.9;margin-top:5px">${escapeHtml(copyLabel)}</div>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;gap:16px;margin-top:24px;font-size:11.5px;line-height:1.55">
          <div>
            <div style="font-weight:700;opacity:0.88;font-size:10.5px;text-transform:uppercase;letter-spacing:0.4px">Invoice To:</div>
            <div style="font-size:14px;font-weight:900;margin-top:1px">${escapeHtml(first.student_name)}</div>
            ${studentMeta ? `<div style="font-size:10.5px;opacity:0.9;font-family:monospace">${studentMeta}</div>` : ''}
          </div>
          <div style="text-align:right;font-family:monospace;font-size:11px">
            <div><span style="opacity:0.8">Date:</span> <strong>${escapeHtml(dateStr)}</strong></div>
            <div><span style="opacity:0.8">Receipt No:</span> <strong>${escapeHtml(first.receipt_number)}</strong></div>
            ${design.showPaymentMode ? `<div><span style="opacity:0.8">Mode:</span> <strong>${escapeHtml(first.payment_mode)}</strong></div>` : ''}
            ${design.showDepositAccount && depositAccount ? `<div><span style="opacity:0.8">Account:</span> <strong>${escapeHtml(depositAccount)}</strong></div>` : ''}
          </div>
        </div>

        <table style="width:100%;border-collapse:collapse;margin-top:22px">
          <thead>
            <tr style="background:${accent};color:#0f172a">
              <th style="padding:9px 10px;text-align:left;font-size:11px;font-weight:900;letter-spacing:0.6px">PARTICULARS</th>
              <th style="padding:9px 10px;text-align:right;font-size:11px;font-weight:900;letter-spacing:0.6px">AMOUNT</th>
              <th style="padding:9px 10px;text-align:center;font-size:11px;font-weight:900;letter-spacing:0.6px">QTY</th>
              <th style="padding:9px 10px;text-align:right;font-size:11px;font-weight:900;letter-spacing:0.6px">TOTAL</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:18px;margin-top:20px">
          <div style="max-width:52%;font-size:10px;line-height:1.45">
            ${design.showFooterNote ? `<div style="font-size:12px;font-weight:900;color:${accent};margin-bottom:3px">Term &amp; Condition</div><div style="opacity:0.9">${escapeHtml(design.footerNote)}</div>` : ''}
            ${design.showAmountInWords ? `<div style="margin-top:6px;opacity:0.95"><strong>In Words:</strong> ${escapeHtml(amountToWordsInr(totalPaid))}</div>` : ''}
            ${design.contact || design.address ? `<div style="margin-top:8px;opacity:0.9;font-weight:600">${escapeHtml(design.contact || '')}${design.contact && design.address ? ' · ' : ''}${escapeHtml(design.address || '')}</div>` : ''}
          </div>
          <div style="min-width:225px">
            <div style="background:${accent};color:#0f172a;padding:9px 13px;display:flex;justify-content:space-between;align-items:center;font-weight:900;font-size:13px">
              <span>TOTAL</span>
              <span style="font-family:monospace">${items.length}</span>
              <span style="font-family:monospace">${escapeHtml(fmtInr(totalPaid))}</span>
            </div>
            ${totalRem > 0 ? `<div style="margin-top:6px;text-align:right;font-size:10.5px;font-family:monospace;color:${accent};font-weight:800">Balance Due: ${escapeHtml(fmtInr(totalRem))}</div>` : ''}
          </div>
        </div>

        ${renderSignaturesHtml(design, '#ffffff', 'rgba(255,255,255,0.7)', 24)}
      </div>

      <div style="position:relative;height:${design.showBannerPhoto && design.bannerPhotoImage ? '130px' : '64px'};margin-top:6px;overflow:hidden">
        <div style="position:absolute;left:-12%;right:-12%;bottom:-24px;height:155px;background:${accent};border-radius:50% 50% 0 0"></div>
        <div style="position:absolute;right:-3%;top:-14px;width:120px;height:120px;border:2px solid rgba(255,255,255,0.85);border-radius:50%;pointer-events:none"></div>
        ${design.showBannerPhoto && design.bannerPhotoImage ? `<img src="${escapeHtml(design.bannerPhotoImage)}" alt="Campus" style="position:relative;z-index:2;display:block;height:120px;margin:8px auto 0 auto;object-fit:contain;border-radius:4px" />` : `<div style="position:relative;z-index:2;text-align:center;padding-top:30px;font-size:11px;font-weight:900;color:#0f172a;letter-spacing:1.2px">${escapeHtml(design.thankYouText || 'THANK YOU')}</div>`}
      </div>
    </div>`;
}

// ─── TEMPLATE 2: AMBER WAVE ───
function buildAmberWaveHtml(items: PrintableReceiptItem[], design: FeeReceiptDesignConfig, copyLabel: string): string {
  const first = items[0];
  const primary = safeHex(design.primaryColor, '#6D28D9');
  const accent = safeHex(design.accentColor, '#FFC72C');
  const totalPaid = items.reduce((s, i) => s + Number(i.amount_inr || 0), 0);
  const totalRem = items.reduce((s, i) => s + Number(i.remaining_due_inr || 0), 0);
  const depositAccount = first.deposit_account || extractDepositAccount(first.period_label);
  const dateStr = (first.paid_at || new Date().toISOString()).slice(0, 10);

  const rowsHtml = items
    .map(
      (item, idx) => `
        <tr>
          <td style="padding:12px 10px;border-bottom:1px solid rgba(15,23,42,0.5);text-align:center;font-family:monospace;font-size:12px;font-weight:700">${String(idx + 1).padStart(2, '0')}</td>
          <td style="padding:12px 10px;border-bottom:1px solid rgba(15,23,42,0.5);text-align:center;font-size:12px;font-weight:600">${escapeHtml(cleanParticulars(item.period_label))}</td>
          <td style="padding:12px 10px;border-bottom:1px solid rgba(15,23,42,0.5);text-align:right;font-family:monospace;font-size:12px;font-weight:800">${escapeHtml(fmtInr(Number(item.amount_inr || 0)))}</td>
        </tr>`,
    )
    .join('');

  return `
    <div style="font-family:ui-sans-serif,system-ui,sans-serif;background:#ffffff;color:#0f172a;position:relative;overflow:hidden;border:1px solid #cbd5e1">
      <!-- Top curved photo arch -->
      <div style="position:relative;height:${design.showBannerPhoto && design.bannerPhotoImage ? '155px' : '82px'};overflow:hidden;background:linear-gradient(120deg, ${primary}1a, ${accent}48)">
        ${design.showBannerPhoto && design.bannerPhotoImage ? `<img src="${escapeHtml(design.bannerPhotoImage)}" alt="Banner" style="width:100%;height:100%;object-fit:cover;display:block" />` : `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;letter-spacing:2.5px;color:${primary};opacity:0.45;padding-bottom:18px">${escapeHtml(design.schoolTitle.toUpperCase())}</div>`}
        <div style="position:absolute;left:-14%;right:-14%;bottom:-62px;height:96px;background:#ffffff;border-radius:50%"></div>
      </div>

      <!-- Subtle stationery line art -->
      <div style="position:absolute;left:4px;top:92px;pointer-events:none;opacity:0.85">${SVG_PENCIL(primary)}</div>
      <div style="position:absolute;right:8px;top:86px;pointer-events:none;opacity:0.85">${SVG_RULER(primary)}</div>
      <div style="position:absolute;right:28%;top:148px;pointer-events:none;opacity:0.8">${SVG_SPARKLE('#14B8A6')}</div>
      <div style="position:absolute;left:8px;bottom:20px;pointer-events:none;opacity:0.75">${SVG_COMPASS('#10B981')}</div>
      <div style="position:absolute;left:45%;bottom:54px;pointer-events:none;opacity:0.7">${SVG_SPARKLE(primary)}</div>

      <div style="padding:4px 32px 26px 32px;position:relative;z-index:2">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
          ${renderLogoHtml(design, primary, '#ffffff', 30)}
          <div style="font-size:11px;font-weight:900;text-transform:uppercase;letter-spacing:0.4px;color:#0f172a">${escapeHtml(design.schoolTitle)}</div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-bottom:18px">
          <div>
            <div style="font-size:38px;font-weight:900;letter-spacing:1px;color:${primary};line-height:0.95">${escapeHtml(design.receiptTitle || 'INVOICE')}</div>
            <div style="font-size:9.5px;font-weight:700;color:#64748b;margin-top:4px;font-family:monospace">${escapeHtml(copyLabel)} · ${escapeHtml(first.receipt_number)} · ${escapeHtml(dateStr)}</div>
          </div>
          <div style="text-align:right;font-size:11px;line-height:1.48;color:#334155">
            <div style="font-weight:700;color:#0f172a">Billing To:</div>
            <div style="font-weight:900;color:#0f172a;font-size:12.5px">${escapeHtml(first.student_name)}</div>
            ${design.showAdmissionNo && first.admission_number ? `<div style="font-family:monospace;font-size:10.5px">Adm: ${escapeHtml(first.admission_number)}${design.showClassSection && first.class_section_label ? ` · ${escapeHtml(first.class_section_label)}` : ''}</div>` : ''}
            ${design.showPaymentMode ? `<div style="font-size:10px">${escapeHtml(first.payment_mode)}${design.showDepositAccount && depositAccount ? ` · ${escapeHtml(depositAccount)}` : ''}</div>` : ''}
          </div>
        </div>

        <!-- Golden Amber Rounded Card -->
        <div style="background:${accent};border-radius:14px;padding:18px 22px;box-shadow:0 1px 0 rgba(15,23,42,0.08)">
          <table style="width:100%;border-collapse:collapse;color:#0f172a">
            <thead>
              <tr>
                <th style="padding:6px 10px 10px 10px;border-bottom:1.5px solid #0f172a;text-align:center;font-size:11px;font-weight:900;letter-spacing:1.2px;width:72px">QTY.</th>
                <th style="padding:6px 10px 10px 10px;border-bottom:1.5px solid #0f172a;text-align:center;font-size:11px;font-weight:900;letter-spacing:1.2px">DESCRIPTION</th>
                <th style="padding:6px 10px 10px 10px;border-bottom:1.5px solid #0f172a;text-align:right;font-size:11px;font-weight:900;letter-spacing:1.2px;width:130px">PRICE</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <div style="display:flex;justify-content:flex-end;margin-top:12px">
            <div style="min-width:220px;font-size:12px">
              <div style="display:flex;justify-content:space-between;padding:5px 10px;border-bottom:1.5px solid rgba(15,23,42,0.55)">
                <span style="font-weight:700">Subtotal</span>
                <span style="font-family:monospace;font-weight:700">${escapeHtml(fmtInr(totalPaid))}</span>
              </div>
              <div style="display:flex;justify-content:space-between;padding:7px 10px;font-size:14px;font-weight:900">
                <span>Total</span>
                <span style="font-family:monospace">${escapeHtml(fmtInr(totalPaid))}</span>
              </div>
              ${totalRem > 0 ? `<div style="display:flex;justify-content:space-between;padding:2px 10px;font-size:10.5px;font-weight:700;color:#78350f"><span>Remaining</span><span style="font-family:monospace">${escapeHtml(fmtInr(totalRem))}</span></div>` : ''}
            </div>
          </div>
        </div>

        ${design.showAmountInWords ? `<div style="margin-top:10px;font-size:10.5px;color:#334155"><strong>Amount in words:</strong> ${escapeHtml(amountToWordsInr(totalPaid))}</div>` : ''}

        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:18px;margin-top:20px">
          <div style="font-size:26px;font-weight:900;color:${primary};opacity:0.78;line-height:0.98;letter-spacing:0.8px;max-width:42%;padding-left:22px">
            ${escapeHtml(design.thankYouText || 'THANK YOU')}
          </div>
          ${design.showFooterNote ? `<div style="max-width:52%;font-size:9.5px;color:#475569;line-height:1.45;text-align:right"><div style="font-weight:800;color:#0f172a;letter-spacing:0.5px;margin-bottom:2px">TERMS &amp; CONDITIONS:</div>${escapeHtml(design.footerNote)}</div>` : ''}
        </div>

        ${renderSignaturesHtml(design, '#334155', '#475569', 22)}
      </div>
    </div>`;
}

// ─── TEMPLATE 3: VERTICAL VIOLET ───
function buildVerticalVioletHtml(items: PrintableReceiptItem[], design: FeeReceiptDesignConfig, copyLabel: string): string {
  const first = items[0];
  const primary = safeHex(design.primaryColor, '#6D28D9');
  const accent = safeHex(design.accentColor, '#0EA5E9');
  const totalPaid = items.reduce((s, i) => s + Number(i.amount_inr || 0), 0);
  const totalRem = items.reduce((s, i) => s + Number(i.remaining_due_inr || 0), 0);
  const depositAccount = first.deposit_account || extractDepositAccount(first.period_label);
  const dateStr = (first.paid_at || new Date().toISOString()).slice(0, 10);

  const rowsHtml = items
    .map(
      (item, idx) => `
        <tr>
          <td style="padding:12px 10px;border-bottom:1px solid #cbd5e1;text-align:center;font-family:monospace;font-size:12px;font-weight:700">${String(idx + 1).padStart(2, '0')}</td>
          <td style="padding:12px 10px;border-bottom:1px solid #cbd5e1;text-align:center;font-size:12px">${escapeHtml(cleanParticulars(item.period_label))}</td>
          <td style="padding:12px 10px;border-bottom:1px solid #cbd5e1;text-align:right;font-family:monospace;font-size:12px;font-weight:800">${escapeHtml(fmtInr(Number(item.amount_inr || 0)))}</td>
        </tr>`,
    )
    .join('');

  return `
    <div style="font-family:ui-sans-serif,system-ui,sans-serif;background:#ffffff;color:#0f172a;position:relative;overflow:hidden;border:1px solid #cbd5e1">
      <!-- Subtle stationery line art -->
      <div style="position:absolute;left:16%;top:24px;pointer-events:none;opacity:0.85">${SVG_SPARKLE('#14B8A6')}</div>
      <div style="position:absolute;right:20px;top:14px;pointer-events:none;opacity:0.8">${SVG_PENCIL('#F59E0B')}</div>
      <div style="position:absolute;left:46%;bottom:110px;pointer-events:none;opacity:0.8">${SVG_RULER(primary)}</div>
      <div style="position:absolute;left:10px;bottom:85px;pointer-events:none;opacity:0.75">${SVG_COMPASS('#10B981')}</div>
      <div style="position:absolute;right:14%;bottom:125px;pointer-events:none;opacity:0.8">${SVG_SPARKLE(accent)}</div>

      <div style="padding:24px 30px 16px 30px;position:relative;z-index:2">
        <!-- Centered school brand -->
        <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;margin-bottom:18px">
          <div style="display:flex;align-items:center;gap:8px">
            ${renderLogoHtml(design, primary, '#ffffff', 32)}
            <div style="font-size:13.5px;font-weight:900;text-transform:uppercase;letter-spacing:0.6px">${escapeHtml(design.schoolTitle)}</div>
          </div>
          <div style="font-size:9.5px;color:#64748b;font-family:monospace">${escapeHtml(copyLabel)} · ${escapeHtml(first.receipt_number)} · ${escapeHtml(dateStr)}</div>
        </div>

        <!-- Vertical rotated title + Outlined rounded table card -->
        <div style="display:flex;align-items:stretch;gap:14px">
          <div style="display:flex;align-items:center;justify-content:center;width:48px;flex-shrink:0">
            <div style="writing-mode:vertical-rl;transform:rotate(180deg);font-size:38px;font-weight:900;letter-spacing:2.5px;color:${primary};line-height:0.95">${escapeHtml(design.receiptTitle || 'INVOICE')}</div>
          </div>
          <div style="flex:1;min-width:0;border:1.5px solid #475569;border-radius:14px;padding:16px 20px;background:#ffffff">
            <table style="width:100%;border-collapse:collapse">
              <thead>
                <tr>
                  <th style="padding:6px 10px 10px 10px;border-bottom:1.5px solid #64748b;text-align:center;font-size:10.5px;font-weight:900;letter-spacing:1.2px;width:62px">QTY.</th>
                  <th style="padding:6px 10px 10px 10px;border-bottom:1.5px solid #64748b;text-align:center;font-size:10.5px;font-weight:900;letter-spacing:1.2px">DESCRIPTION</th>
                  <th style="padding:6px 10px 10px 10px;border-bottom:1.5px solid #64748b;text-align:right;font-size:10.5px;font-weight:900;letter-spacing:1.2px;width:120px">PRICE</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
            <div style="display:flex;justify-content:flex-end;margin-top:12px">
              <div style="min-width:200px;font-size:11.5px">
                <div style="display:flex;justify-content:space-between;padding:4px 8px;border-bottom:1.5px solid #64748b">
                  <span style="font-weight:700">Subtotal</span>
                  <span style="font-family:monospace;font-weight:700">${escapeHtml(fmtInr(totalPaid))}</span>
                </div>
                <div style="display:flex;justify-content:space-between;padding:6px 8px;font-weight:900;font-size:13.5px">
                  <span>Total</span>
                  <span style="font-family:monospace">${escapeHtml(fmtInr(totalPaid))}</span>
                </div>
                ${totalRem > 0 ? `<div style="display:flex;justify-content:space-between;padding:2px 8px;font-size:10px;color:#b45309;font-weight:700"><span>Balance</span><span style="font-family:monospace">${escapeHtml(fmtInr(totalRem))}</span></div>` : ''}
              </div>
            </div>
          </div>
        </div>

        ${design.showAmountInWords ? `<div style="margin-top:12px;font-size:10.5px;color:#334155"><strong>Amount in words:</strong> ${escapeHtml(amountToWordsInr(totalPaid))}</div>` : ''}

        <!-- Terms left + Billing To right -->
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:20px;margin-top:20px;font-size:10.5px;line-height:1.48">
          <div style="max-width:48%;color:#475569">
            ${design.showFooterNote ? `<div style="font-weight:800;color:#0f172a;letter-spacing:0.4px;margin-bottom:2px">TERMS &amp; CONDITIONS:</div>${escapeHtml(design.footerNote)}` : ''}
          </div>
          <div style="text-align:right;color:#334155">
            <div style="font-weight:700;color:#0f172a">Billing To:</div>
            <div style="font-weight:900;color:#0f172a;font-size:12px">${escapeHtml(first.student_name)}</div>
            ${design.showAdmissionNo && first.admission_number ? `<div style="font-family:monospace">Adm: ${escapeHtml(first.admission_number)}${design.showClassSection && first.class_section_label ? ` · ${escapeHtml(first.class_section_label)}` : ''}</div>` : ''}
            ${design.showPaymentMode ? `<div>${escapeHtml(first.payment_mode)}${design.showDepositAccount && depositAccount ? ` · ${escapeHtml(depositAccount)}` : ''}</div>` : ''}
          </div>
        </div>

        ${renderSignaturesHtml(design, '#334155', '#475569', 24)}
      </div>

      <!-- Bottom curved arch -->
      <div style="position:relative;height:${design.showBannerPhoto && design.bannerPhotoImage ? '122px' : '50px'};overflow:hidden">
        <div style="position:absolute;left:-12%;right:-12%;bottom:-66px;height:160px;background:linear-gradient(120deg, ${primary}1c, ${accent}26);border-radius:50%"></div>
        ${design.showBannerPhoto && design.bannerPhotoImage ? `<img src="${escapeHtml(design.bannerPhotoImage)}" alt="Campus" style="position:relative;z-index:2;display:block;height:114px;margin:8px auto 0 auto;object-fit:contain;border-radius:6px" />` : `<div style="position:relative;z-index:2;text-align:center;padding-top:18px;font-size:10.5px;font-weight:900;color:${primary};letter-spacing:1.2px">${escapeHtml(design.thankYouText || 'THANK YOU')}</div>`}
      </div>
    </div>`;
}

// ─── TEMPLATE 4: MINIMAL ACADEMY ───
function buildMinimalAcademyHtml(items: PrintableReceiptItem[], design: FeeReceiptDesignConfig, copyLabel: string): string {
  const first = items[0];
  const ink = safeHex(design.primaryColor, '#0F172A');
  const subtotal = items.reduce((s, i) => s + Number(i.amount_inr || 0), 0);
  const taxPct = Math.max(0, Number(design.taxRatePct || 0));
  const taxAmt = Math.round(((subtotal * taxPct) / 100) * 100) / 100;
  const totalReceived = subtotal + taxAmt;
  const totalRem = items.reduce((s, i) => s + Number(i.remaining_due_inr || 0), 0);
  const depositAccount = first.deposit_account || extractDepositAccount(first.period_label);
  const dateStr = (first.paid_at || new Date().toISOString()).slice(0, 10);

  const rowsHtml = items
    .map(
      (item) => `
        <tr>
          <td style="padding:15px 4px;font-size:12.5px;color:${ink}">${escapeHtml(cleanParticulars(item.period_label))} <span style="color:#64748b;font-size:10.5px;font-family:monospace">(${escapeHtml(item.invoice_number)})</span></td>
          <td style="padding:15px 4px;text-align:right;font-family:monospace;font-size:12.5px;color:${ink}">${escapeHtml(fmtInr(Number(item.amount_inr || 0)))}</td>
          <td style="padding:15px 4px;text-align:right;font-family:monospace;font-size:12.5px;color:${ink}">${escapeHtml(fmtInr(Number(item.amount_inr || 0)))}</td>
        </tr>`,
    )
    .join('');

  return `
    <div style="font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;background:#ffffff;color:${ink};padding:32px 36px;border:1px solid #cbd5e1">
      <!-- Top Header -->
      <div style="display:flex;justify-content:space-between;align-items:center;gap:14px;padding-bottom:14px;border-bottom:1.5px solid ${ink}">
        <div style="display:flex;align-items:center;gap:12px;min-width:0">
          ${renderLogoHtml(design, ink, '#ffffff', 44, 'stacked')}
          <div style="font-size:14.5px;font-weight:800;letter-spacing:0.1px;color:${ink}">${escapeHtml(design.schoolTitle)}</div>
        </div>
        <div style="text-align:right;font-size:11.5px;color:#334155;flex-shrink:0">
          ${escapeHtml(design.contact || '')}
          ${design.affiliationNo ? `<div style="font-size:10px;color:#64748b;font-family:monospace">Aff. No: ${escapeHtml(design.affiliationNo)}</div>` : ''}
        </div>
      </div>

      <!-- Title & Meta -->
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:20px;margin:24px 0 26px 0">
        <div>
          <div style="font-size:22px;font-weight:900;letter-spacing:0.5px;text-transform:uppercase;color:${ink}">${escapeHtml(design.receiptTitle || 'SCHOOL FEE RECEIPT')}</div>
          <div style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.6px;margin-top:4px">${escapeHtml(copyLabel)}</div>
        </div>
        <div style="text-align:right;font-size:11.5px;line-height:1.85;color:#1e293b">
          <div><span style="color:#475569">Receipt No:</span> <strong style="font-family:monospace">${escapeHtml(first.receipt_number)}</strong></div>
          <div><span style="color:#475569">Student:</span> <strong>${escapeHtml(first.student_name)}</strong></div>
          ${design.showAdmissionNo && first.admission_number ? `<div><span style="color:#475569">Adm / Class:</span> <strong style="font-family:monospace">${escapeHtml(first.admission_number)}${design.showClassSection && first.class_section_label ? ` · ${escapeHtml(first.class_section_label)}` : ''}</strong></div>` : ''}
          <div><span style="color:#475569">Date:</span> <strong style="font-family:monospace">${escapeHtml(dateStr)}</strong></div>
        </div>
      </div>

      <!-- Minimalist Rule-only Table -->
      <table style="width:100%;border-collapse:collapse">
        <thead>
          <tr style="border-top:1.5px solid ${ink}">
            <th style="padding:12px 4px 10px 4px;text-align:left;font-size:10.5px;font-weight:900;letter-spacing:0.6px">ITEM DESCRIPTION</th>
            <th style="padding:12px 4px 10px 4px;text-align:right;font-size:10.5px;font-weight:900;letter-spacing:0.6px;width:130px">UNIT PRICE</th>
            <th style="padding:12px 4px 10px 4px;text-align:right;font-size:10.5px;font-weight:900;letter-spacing:0.6px;width:130px">TOTAL</th>
          </tr>
        </thead>
        <tbody style="border-bottom:1.5px solid ${ink}">${rowsHtml}</tbody>
      </table>

      <!-- Payment Info left + Totals right -->
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:24px;margin-top:22px;font-size:11.5px;line-height:1.65">
        <div style="color:#334155">
          <div style="font-weight:800;color:${ink};margin-bottom:6px">Payment Information:</div>
          ${design.showPaymentMode ? `<div>Payment Method: ${escapeHtml(first.payment_mode)}</div>` : ''}
          <div style="font-family:monospace">Ref: ${escapeHtml(first.receipt_number)}</div>
          ${design.showDepositAccount && depositAccount ? `<div>Account: ${escapeHtml(depositAccount)}</div>` : ''}
          ${design.showCashierName ? `<div>Cashier: ${escapeHtml(first.cashier_name || 'Accounts Desk')}</div>` : ''}
        </div>
        <div style="min-width:235px;text-align:right">
          <div style="display:flex;justify-content:space-between;padding:4px 0">
            <span style="color:#334155;letter-spacing:0.4px">SUBTOTAL</span>
            <span style="font-family:monospace">${escapeHtml(fmtInr(subtotal))}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:4px 0 10px 0;border-bottom:1px solid #94a3b8">
            <span style="color:#334155;letter-spacing:0.4px">TAX (${taxPct}%)</span>
            <span style="font-family:monospace">${escapeHtml(fmtInr(taxAmt))}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:10px 0 2px 0;font-size:13.5px;font-weight:900;color:${ink}">
            <span style="letter-spacing:0.4px">TOTAL RECEIVED</span>
            <span style="font-family:monospace">${escapeHtml(fmtInr(totalReceived))}</span>
          </div>
          ${totalRem > 0 ? `<div style="display:flex;justify-content:space-between;padding-top:4px;font-size:11px;color:#b45309;font-weight:700"><span>BALANCE DUE</span><span style="font-family:monospace">${escapeHtml(fmtInr(totalRem))}</span></div>` : ''}
        </div>
      </div>

      ${design.showAmountInWords ? `<div style="margin-top:16px;font-size:10.5px;color:#475569"><strong>Amount in words:</strong> ${escapeHtml(amountToWordsInr(totalReceived))}</div>` : ''}

      ${renderSignaturesHtml(design, '#334155', '#475569', 30)}

      <!-- Footer -->
      <div style="margin-top:26px;padding-top:12px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:flex-end;gap:20px;font-size:10.5px;color:#475569;line-height:1.45">
        <div style="max-width:58%">${design.showFooterNote ? escapeHtml(design.footerNote) : ''}</div>
        <div style="text-align:right">
          <div style="font-weight:700;color:${ink}">${escapeHtml(design.schoolTitle)}</div>
          <div>${escapeHtml(design.address || '')}</div>
        </div>
      </div>
    </div>`;
}

function buildCustomTemplateCopyHtml(items: PrintableReceiptItem[], design: FeeReceiptDesignConfig, copyLabel: string): string {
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
  switch (design.layoutStyle) {
    case 'royal-blue':
      return buildRoyalBlueHtml(items, design, copyLabel);
    case 'amber-wave':
      return buildAmberWaveHtml(items, design, copyLabel);
    case 'vertical-violet':
      return buildVerticalVioletHtml(items, design, copyLabel);
    case 'minimal-academy':
    case 'classic':
    case 'compact':
    case 'modern':
    default:
      return buildMinimalAcademyHtml(items, design, copyLabel);
  }
}

export function buildReceiptDocumentHtml(items: PrintableReceiptItem[], design: FeeReceiptDesignConfig): string {
  if (items.length === 0) return '';
  if (design.copyMode === 'dual') {
    return `<div style="max-width:780px;margin:0 auto;padding:16px">
      ${buildReceiptCopyHtml(items, design, 'STUDENT / PARENT COPY')}
      <div style="border-top:1px dashed #64748b;margin:18px 0"></div>
      ${buildReceiptCopyHtml(items, design, 'SCHOOL / OFFICE COPY')}
    </div>`;
  }
  const label = design.copyMode === 'office' ? 'SCHOOL / OFFICE COPY' : 'STUDENT / PARENT COPY';
  return `<div style="max-width:780px;margin:0 auto;padding:16px">${buildReceiptCopyHtml(items, design, label)}</div>`;
}

function MiniTemplatePreview({ presetId }: { presetId: ReceiptLayoutStyle }) {
  if (presetId === 'royal-blue') {
    return (
      <div className="h-14 w-full rounded-[3px] bg-[#0072CE] p-1.5 flex flex-col justify-between overflow-hidden relative">
        <div className="flex items-center justify-between">
          <span className="h-2 w-2 rounded-[1px] bg-white" />
          <span className="text-[7px] font-black text-[#FFE600] leading-none">INVOICE</span>
        </div>
        <div className="space-y-0.5">
          <div className="h-1.5 w-full bg-[#FFE600]" />
          <div className="h-[2px] w-4/5 bg-white/40" />
          <div className="h-[2px] w-3/5 bg-white/40" />
        </div>
        <div className="absolute -bottom-3 left-[-10%] right-[-10%] h-5 rounded-t-full bg-[#FFE600]" />
      </div>
    );
  }
  if (presetId === 'amber-wave') {
    return (
      <div className="h-14 w-full rounded-[3px] bg-white border border-slate-200 overflow-hidden flex flex-col justify-between">
        <div className="h-3.5 w-full bg-gradient-to-r from-violet-200 to-amber-200 rounded-b-[60%]" />
        <div className="px-1.5 space-y-0.5 flex-1 flex flex-col justify-center">
          <span className="text-[6.5px] font-black text-[#6D28D9] leading-none">INVOICE</span>
          <div className="h-5 w-full rounded-[3px] bg-[#FFC72C] p-0.5 flex flex-col justify-center gap-[2px]">
            <div className="h-[1.5px] w-full bg-slate-900/50" />
            <div className="h-[1.5px] w-3/4 bg-slate-900/40" />
          </div>
        </div>
        <div className="px-1.5 pb-1 text-[5px] font-black text-[#6D28D9]/80 leading-none">THANK YOU</div>
      </div>
    );
  }
  if (presetId === 'vertical-violet') {
    return (
      <div className="h-14 w-full rounded-[3px] bg-white border border-slate-200 overflow-hidden p-1.5 flex flex-col justify-between relative">
        <div className="mx-auto h-1 w-8 rounded-full bg-slate-300" />
        <div className="flex items-stretch gap-1 flex-1 my-1">
          <div className="w-2 rounded-[1px] bg-[#6D28D9]" />
          <div className="flex-1 rounded-[3px] border border-slate-500 p-1 flex flex-col justify-center gap-[2px]">
            <div className="h-[1.5px] w-full bg-slate-400" />
            <div className="h-[1.5px] w-2/3 bg-slate-300" />
          </div>
        </div>
        <div className="h-2.5 w-full bg-gradient-to-r from-violet-100 to-sky-100 rounded-t-[60%]" />
      </div>
    );
  }
  return (
    <div className="h-14 w-full rounded-[3px] bg-white border border-slate-300 p-1.5 flex flex-col justify-between">
      <div className="flex items-center justify-between border-b border-slate-900 pb-0.5">
        <span className="h-2 w-2.5 border border-slate-900 rounded-[1px]" />
        <span className="h-[2px] w-6 bg-slate-400" />
      </div>
      <div className="space-y-1">
        <div className="h-[2px] w-1/2 bg-slate-900" />
        <div className="border-y border-slate-900 py-0.5 space-y-[2px]">
          <div className="h-[1.5px] w-full bg-slate-300" />
          <div className="h-[1.5px] w-4/5 bg-slate-300" />
        </div>
      </div>
      <div className="flex justify-end">
        <div className="h-[2.5px] w-7 bg-slate-900" />
      </div>
    </div>
  );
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
  const logoInputRef = React.useRef<HTMLInputElement | null>(null);
  const bannerInputRef = React.useRef<HTMLInputElement | null>(null);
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
        amount_inr: '16500.00',
        remaining_due_inr: '0.00',
        paid_at: new Date().toISOString(),
        cashier_name: 'Accounts Desk',
        period_label: 'Class 10 Tuition Fee (Q2)',
      },
      {
        receipt_number: `${(config.receiptPrefix || 'RCP').toUpperCase()}-2026-0043`,
        invoice_number: 'INV-2026-0119',
        student_name: 'Aarav Sharma',
        admission_number: 'ADM-2026-089',
        roll_number: '14',
        class_section_label: 'Class 10-A',
        payment_mode: 'UPI / QR Code',
        deposit_account: 'HDFC Institutional Current Account',
        amount_inr: '1500.00',
        remaining_due_inr: '0.00',
        paid_at: new Date().toISOString(),
        cashier_name: 'Accounts Desk',
        period_label: 'Laboratory Fees',
      },
      {
        receipt_number: `${(config.receiptPrefix || 'RCP').toUpperCase()}-2026-0044`,
        invoice_number: 'INV-2026-0120',
        student_name: 'Aarav Sharma',
        admission_number: 'ADM-2026-089',
        roll_number: '14',
        class_section_label: 'Class 10-A',
        payment_mode: 'UPI / QR Code',
        deposit_account: 'HDFC Institutional Current Account',
        amount_inr: '1050.00',
        remaining_due_inr: '0.00',
        paid_at: new Date().toISOString(),
        cashier_name: 'Accounts Desk',
        period_label: 'Exam & Activity Fee',
      },
    ],
    [config.receiptPrefix],
  );

  const tokenMap = React.useMemo(() => resolveReceiptTokenMap(sampleItems, config), [sampleItems, config]);

  const update = <K extends keyof FeeReceiptDesignConfig>(key: K, value: FeeReceiptDesignConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const applyTemplatePreset = (preset: (typeof TEMPLATE_PRESETS)[number]) => {
    setConfig((prev) => ({
      ...prev,
      designMode: 'builtin',
      layoutStyle: preset.id,
      primaryColor: preset.primaryColor,
      accentColor: preset.accentColor,
      receiptTitle: preset.receiptTitle,
    }));
  };

  const readImageIntoKey = (
    event: React.ChangeEvent<HTMLInputElement>,
    target: 'logoImage' | 'bannerPhotoImage' | 'customTemplateImage',
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast({ type: 'error', title: t('Upload a PNG, JPG, or WEBP image.', 'कृपया PNG, JPG या WEBP इमेज अपलोड करें।') });
      return;
    }
    if (file.size > 3.5 * 1024 * 1024) {
      showToast({ type: 'error', title: t('Image must be under 3.5 MB.', 'इमेज 3.5 MB से छोटी होनी चाहिए।') });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      if (target === 'customTemplateImage') {
        setConfig((prev) => ({
          ...prev,
          designMode: 'template',
          customTemplateImage: dataUrl,
          customTemplateName: file.name,
        }));
        showToast({ type: 'success', title: t('Template uploaded. Drag keys on the preview.', 'टेम्पलेट अपलोड हुआ।') });
      } else {
        setConfig((prev) => ({ ...prev, [target]: dataUrl }));
        showToast({ type: 'success', title: t('Image updated.', 'इमेज अपडेट हुई।') });
      }
    };
    reader.readAsDataURL(file);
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
    if (!cleanKey) {
      showToast({ type: 'error', title: t('Enter a key name first.', 'पहले कुंजी नाम दर्ज करें।') });
      return;
    }
    const newField: ReceiptTemplateField = {
      id: `custom:${cleanKey}:${Date.now()}`,
      key: cleanKey,
      label: newKeyInput.trim(),
      customValue: newValInput.trim() || `{{${cleanKey}}}`,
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
    showToast(
      ok
        ? { type: 'success', title: t('Receipt design saved.', 'रसीद डिज़ाइन सहेजा गया।') }
        : { type: 'error', title: t('Could not save (images may be too large).', 'सहेज नहीं सके।') },
    );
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
    showToast({ type: 'info', title: t('Receipt design reset to defaults.', 'रसीद डिज़ाइन रीसेट हुआ।') });
  };

  const handlePrintSample = () => {
    printHtmlViaIframe(buildReceiptDocumentHtml(sampleItems, config), `Sample Receipt ${sampleItems[0].receipt_number}`);
  };

  const startDrag = (e: React.PointerEvent<HTMLDivElement>, field: ReceiptTemplateField) => {
    if (!canvasRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = canvasRef.current.getBoundingClientRect();
    const curX = (field.xPct / 100) * rect.width;
    const curY = (field.yPct / 100) * rect.height;
    dragStateRef.current = { id: field.id, offsetX: e.clientX - rect.left - curX, offsetY: e.clientY - rect.top - curY };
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

  const selectedField = config.templateFields.find((f) => f.id === selectedFieldId) ?? null;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden w-full">
      <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => readImageIntoKey(e, 'customTemplateImage')} />
      <input ref={logoInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => readImageIntoKey(e, 'logoImage')} />
      <input ref={bannerInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => readImageIntoKey(e, 'bannerPhotoImage')} />

      {/* Top Row: Always 4 Templates Side-by-Side (with miniature visual previews) */}
      <div className="rounded-[4px] border border-slate-200 bg-white p-2.5 shrink-0">
        <div className="grid grid-cols-4 gap-2">
          {TEMPLATE_PRESETS.map((preset) => {
            const active = config.designMode === 'builtin' && config.layoutStyle === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyTemplatePreset(preset)}
                className={cn(
                  'text-left rounded-[4px] border p-2 transition-colors cursor-pointer flex flex-col gap-1.5 min-w-0',
                  active
                    ? 'border-primary bg-orange-50/50 ring-1 ring-primary'
                    : 'border-slate-200 bg-slate-50/60 hover:border-slate-400',
                )}
              >
                <MiniTemplatePreview presetId={preset.id} />
                <div className="flex items-center justify-between gap-1 min-w-0">
                  <span className="text-[11px] font-black text-slate-950 truncate">
                    {lang === 'hi' ? preset.nameHi : preset.name}
                  </span>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <span className="h-2.5 w-2.5 rounded-[2px] border border-slate-300" style={{ background: preset.primaryColor }} />
                    <span className="h-2.5 w-2.5 rounded-[2px] border border-slate-300" style={{ background: preset.accentColor }} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Left Editor + Right Live Preview */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-2.5 overflow-hidden w-full">
        {/* LEFT: Controls */}
        <VFCard
          className="min-h-0 flex flex-col min-w-0"
          title={t('Customize Template', 'टेम्पलेट संपादित करें')}
          actions={
            <div className="flex items-center gap-1.5">
              <VFButton size="sm" variant="outline" className="h-7 px-2 rounded-[4px]" leftIcon={<RotateCcw className="h-3 w-3" />} onClick={handleReset}>
                {t('Reset', 'रीसेट')}
              </VFButton>
              <VFButton size="sm" variant="primary" className="h-7 px-2.5 rounded-[4px] font-bold" leftIcon={<Save className="h-3 w-3" />} onClick={handleSave}>
                {t('Save', 'सहेजें')}
              </VFButton>
            </div>
          }
          bodyClassName="p-3 overflow-y-auto flex-1 min-h-0 space-y-3"
        >
          {/* Mode Switch */}
          <div className="grid grid-cols-2 gap-1.5 rounded-[4px] border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => update('designMode', 'builtin')}
              className={cn(
                'h-7 rounded-[3px] text-xs font-bold transition-colors cursor-pointer',
                config.designMode === 'builtin' ? 'bg-white border border-slate-300 text-slate-950' : 'text-slate-600 hover:text-slate-900',
              )}
            >
              {t('4 Templates', '4 टेम्पलेट')}
            </button>
            <button
              type="button"
              onClick={() => update('designMode', 'template')}
              className={cn(
                'h-7 rounded-[3px] text-xs font-bold transition-colors cursor-pointer',
                config.designMode === 'template' ? 'bg-white border border-slate-300 text-slate-950' : 'text-slate-600 hover:text-slate-900',
              )}
            >
              {t('Upload Custom', 'कस्टम अपलोड')}
            </button>
          </div>

          <VFSelect
            label={t('Copy Mode', 'कॉपी प्रकार')}
            value={config.copyMode}
            onChange={(e) => update('copyMode', String(e.target.value) as ReceiptCopyMode)}
            className="h-8 rounded-[4px]"
            options={[
              { label: t('Student / Parent Copy', 'विद्यार्थी प्रति'), value: 'student' },
              { label: t('School / Office Copy', 'कार्यालय प्रति'), value: 'office' },
              { label: t('Dual Copy (Student + Office)', 'दोहरी प्रति (दोनों)'), value: 'dual' },
            ]}
          />

          {config.designMode === 'builtin' ? (
            <div className="space-y-3">
              {/* Brand Colors */}
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-2 rounded-[4px] border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                  <input
                    type="color"
                    value={config.primaryColor}
                    onChange={(e) => update('primaryColor', e.target.value)}
                    className="h-6 w-7 rounded-[2px] border border-slate-300 bg-white cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-slate-700 leading-tight">{t('Primary Color', 'मुख्य रंग')}</p>
                    <p className="text-[10px] font-mono text-slate-500">{config.primaryColor}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 rounded-[4px] border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                  <input
                    type="color"
                    value={config.accentColor}
                    onChange={(e) => update('accentColor', e.target.value)}
                    className="h-6 w-7 rounded-[2px] border border-slate-300 bg-white cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-slate-700 leading-tight">{t('Accent Color', 'हाइलाइट रंग')}</p>
                    <p className="text-[10px] font-mono text-slate-500">{config.accentColor}</p>
                  </div>
                </div>
              </div>

              {/* Optional Logo & Banner Photo Uploads */}
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-1">
                  <VFButton size="sm" variant="outline" className="h-8 flex-1 rounded-[4px] text-xs" leftIcon={<Upload className="h-3 w-3" />} onClick={() => logoInputRef.current?.click()}>
                    {config.logoImage ? t('Change Logo', 'लोगो बदलें') : t('Upload Logo', 'लोगो')}
                  </VFButton>
                  {config.logoImage && (
                    <VFButton size="sm" variant="outline" className="h-8 px-2 rounded-[4px] text-rose-700" onClick={() => update('logoImage', '')}>
                      <Trash2 className="h-3 w-3" />
                    </VFButton>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <VFButton size="sm" variant="outline" className="h-8 flex-1 rounded-[4px] text-xs" leftIcon={<ImagePlus className="h-3 w-3" />} onClick={() => bannerInputRef.current?.click()}>
                    {config.bannerPhotoImage ? t('Change Photo', 'फ़ोटो बदलें') : t('Upload Photo', 'फ़ोटो')}
                  </VFButton>
                  {config.bannerPhotoImage && (
                    <VFButton size="sm" variant="outline" className="h-8 px-2 rounded-[4px] text-rose-700" onClick={() => update('bannerPhotoImage', '')}>
                      <Trash2 className="h-3 w-3" />
                    </VFButton>
                  )}
                </div>
              </div>

              {/* Editable Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="sm:col-span-2">
                  <VFInput label={t('School Name', 'विद्यालय का नाम')} value={config.schoolTitle} onChange={(e) => update('schoolTitle', e.target.value)} className="h-8 rounded-[4px]" />
                </div>
                <div className="sm:col-span-2">
                  <VFInput label={t('Subtitle / Tagline', 'उपशीर्षक')} value={config.subtitle} onChange={(e) => update('subtitle', e.target.value)} className="h-8 rounded-[4px]" />
                </div>
                <VFInput label={t('Receipt Title', 'रसीद शीर्षक')} value={config.receiptTitle} onChange={(e) => update('receiptTitle', e.target.value)} className="h-8 rounded-[4px]" />
                <VFInput label={t('Receipt Prefix', 'रसीद प्रीफ़िक्स')} value={config.receiptPrefix} onChange={(e) => update('receiptPrefix', e.target.value.toUpperCase())} className="h-8 rounded-[4px] font-mono" />
                <VFInput label={t('Address / City', 'पता / शहर')} value={config.address} onChange={(e) => update('address', e.target.value)} className="h-8 rounded-[4px]" />
                <VFInput label={t('Email / Contact', 'ईमेल / संपर्क')} value={config.contact} onChange={(e) => update('contact', e.target.value)} className="h-8 rounded-[4px]" />
                <VFInput label={t('Thank You Text', 'धन्यवाद टेक्स्ट')} value={config.thankYouText} onChange={(e) => update('thankYouText', e.target.value)} className="h-8 rounded-[4px]" />
                <VFInput label={t('Tax % (Minimal)', 'टैक्स %')} type="number" min={0} max={28} step={0.5} value={config.taxRatePct} onChange={(e) => update('taxRatePct', e.target.value)} className="h-8 rounded-[4px] font-mono" />
                <VFInput label={t('Receiver Sign Label', 'प्राप्तकर्ता हस्ताक्षर')} value={config.receiverSignatureLabel} onChange={(e) => update('receiverSignatureLabel', e.target.value)} className="h-8 rounded-[4px]" />
                <VFInput label={t('Authorized Sign Label', 'अधिकृत हस्ताक्षर')} value={config.signatureLabel} onChange={(e) => update('signatureLabel', e.target.value)} className="h-8 rounded-[4px]" />
                <div className="sm:col-span-2">
                  <VFInput label={t('Terms / Footer Note', 'नियम / फ़ुटर टिप्पणी')} value={config.footerNote} onChange={(e) => update('footerNote', e.target.value)} className="h-8 rounded-[4px]" />
                </div>
              </div>

              <div className="rounded-[4px] border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">{t('Visible Sections', 'दिखने वाले भाग')}</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <VFCheckbox label={t('Logo / Emblem', 'लोगो')} checked={config.showEmblem} onChange={(e) => update('showEmblem', e.target.checked)} />
                  <VFCheckbox label={t('Photo Banner', 'फ़ोटो बैनर')} checked={config.showBannerPhoto} onChange={(e) => update('showBannerPhoto', e.target.checked)} />
                  <VFCheckbox label={t('Admission No.', 'प्रवेश क्र.')} checked={config.showAdmissionNo} onChange={(e) => update('showAdmissionNo', e.target.checked)} />
                  <VFCheckbox label={t('Class & Section', 'कक्षा')} checked={config.showClassSection} onChange={(e) => update('showClassSection', e.target.checked)} />
                  <VFCheckbox label={t('Payment Mode', 'भुगतान माध्यम')} checked={config.showPaymentMode} onChange={(e) => update('showPaymentMode', e.target.checked)} />
                  <VFCheckbox label={t('Deposit Account', 'जमा खाता')} checked={config.showDepositAccount} onChange={(e) => update('showDepositAccount', e.target.checked)} />
                  <VFCheckbox label={t('Amount in Words', 'शब्दों में राशि')} checked={config.showAmountInWords} onChange={(e) => update('showAmountInWords', e.target.checked)} />
                  <VFCheckbox label={t('Receiver Sign', 'प्राप्तकर्ता हस्ताक्षर')} checked={config.showReceiverSign} onChange={(e) => update('showReceiverSign', e.target.checked)} />
                  <VFCheckbox label={t('Authorized Sign', 'अधिकृत हस्ताक्षर')} checked={config.showAuthorizedSign} onChange={(e) => update('showAuthorizedSign', e.target.checked)} />
                  <VFCheckbox label={t('Terms & Footer', 'नियम / फ़ुटर')} checked={config.showFooterNote} onChange={(e) => update('showFooterNote', e.target.checked)} />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-[4px] border border-dashed border-slate-300 bg-slate-50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">
                      {config.customTemplateImage ? config.customTemplateName || t('Uploaded Template', 'अपलोड टेम्पलेट') : t('Upload blank receipt template', 'खाली रसीद टेम्पलेट अपलोड करें')}
                    </p>
                    <p className="text-[11px] text-slate-500">{t('PNG, JPG, or WEBP (max 3.5 MB).', 'PNG, JPG या WEBP (अधिकतम 3.5 MB)')}</p>
                  </div>
                  {config.customTemplateImage && (
                    <VFButton size="sm" variant="outline" className="h-7 px-2 rounded-[4px] text-rose-700" onClick={() => setConfig((prev) => ({ ...prev, customTemplateImage: '', customTemplateName: '' }))}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </VFButton>
                  )}
                </div>
                <VFButton size="sm" variant="outline" className="h-8 w-full rounded-[4px] bg-white font-semibold" leftIcon={<Upload className="h-3.5 w-3.5" />} onClick={() => fileInputRef.current?.click()}>
                  {config.customTemplateImage ? t('Replace Template Image', 'टेम्पलेट बदलें') : t('Choose Template Image', 'टेम्पलेट चुनें')}
                </VFButton>
              </div>

              {selectedField && (
                <div className="rounded-[4px] border border-primary/40 bg-orange-50/40 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black font-mono text-slate-950 truncate">{`{{${selectedField.key}}}`}</span>
                    <button type="button" className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer" onClick={() => removeField(selectedField.id)}>
                      {t('Remove', 'हटाएँ')}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <VFInput label="X %" type="number" min={0} max={92} step={0.5} value={String(selectedField.xPct)} onChange={(e) => updateField(selectedField.id, { xPct: Number(e.target.value) || 0 })} className="h-7 rounded-[4px] font-mono text-xs bg-white" />
                    <VFInput label="Y %" type="number" min={0} max={95} step={0.5} value={String(selectedField.yPct)} onChange={(e) => updateField(selectedField.id, { yPct: Number(e.target.value) || 0 })} className="h-7 rounded-[4px] font-mono text-xs bg-white" />
                    <VFInput label={t('Size', 'आकार')} type="number" min={8} max={28} value={String(selectedField.fontSize)} onChange={(e) => updateField(selectedField.id, { fontSize: Number(e.target.value) || 12 })} className="h-7 rounded-[4px] font-mono text-xs bg-white" />
                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-slate-700">{t('Color', 'रंग')}</span>
                      <input type="color" value={selectedField.color} onChange={(e) => updateField(selectedField.id, { color: e.target.value })} className="h-7 w-full rounded-[4px] border border-slate-300 bg-white cursor-pointer" />
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <VFCheckbox label={t('Bold', 'बोल्ड')} checked={selectedField.bold} onChange={(e) => updateField(selectedField.id, { bold: e.target.checked })} />
                    <VFCheckbox label={t('Visible', 'दिखाएँ')} checked={selectedField.visible} onChange={(e) => updateField(selectedField.id, { visible: e.target.checked })} />
                  </div>
                  {selectedField.customValue !== undefined && (
                    <VFInput label={t('Static Value', 'मान')} value={selectedField.customValue} onChange={(e) => updateField(selectedField.id, { customValue: e.target.value })} className="h-7 rounded-[4px] text-xs bg-white" />
                  )}
                </div>
              )}

              <div className="rounded-[4px] border border-slate-200 bg-white p-2.5 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">{t('Receipt Keys', 'रसीद कुंजियाँ')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {RECEIPT_TEMPLATE_TOKENS.map((tok) => {
                    const active = config.templateFields.some((f) => f.key === tok.key && f.visible);
                    return (
                      <button
                        key={tok.key}
                        type="button"
                        onClick={() => handleAddBuiltInToken(tok)}
                        className={cn(
                          'px-2 py-1 rounded-[3px] border text-[11px] font-mono font-semibold cursor-pointer',
                          active ? 'border-blue-300 bg-blue-50 text-blue-900' : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-400',
                        )}
                      >
                        {`{{${tok.key}}}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-[4px] border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">{t('Add Custom Key / Value', 'कस्टम कुंजी / मान')}</p>
                <div className="grid grid-cols-2 gap-2">
                  <VFInput placeholder="key" value={newKeyInput} onChange={(e) => setNewKeyInput(e.target.value)} className="h-8 rounded-[4px] font-mono text-xs bg-white" />
                  <VFInput placeholder="value" value={newValInput} onChange={(e) => setNewValInput(e.target.value)} className="h-8 rounded-[4px] text-xs bg-white" />
                </div>
                <VFButton size="sm" variant="outline" className="h-7 px-3 rounded-[4px] bg-white font-semibold" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={handleAddCustomKeyValue}>
                  {t('Add Key to Template', 'कुंजी जोड़ें')}
                </VFButton>
              </div>
            </div>
          )}
        </VFCard>

        {/* RIGHT: Live Preview / Canvas */}
        <VFCard
          className="min-h-0 flex flex-col min-w-0"
          title={config.designMode === 'template' ? t('Template Canvas (Drag keys)', 'टेम्पलेट कैनवास') : t('Live Receipt Preview', 'लाइव रसीद पूर्वावलोकन')}
          actions={
            <VFButton size="sm" variant="outline" className="h-7 px-2.5 rounded-[4px]" leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={handlePrintSample}>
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
                onPointerUp={() => { dragStateRef.current = null; }}
                onPointerLeave={() => { dragStateRef.current = null; }}
                className="relative w-full border border-slate-300 bg-white select-none overflow-hidden"
              >
                <img src={config.customTemplateImage} alt="Uploaded Fee Receipt Template" draggable={false} className="block w-full h-auto pointer-events-none" />
                {config.templateFields
                  .filter((f) => f.visible)
                  .map((field) => {
                    const isSel = field.id === selectedFieldId;
                    const val = field.customValue !== undefined && field.customValue !== '' ? field.customValue : (tokenMap[field.key] ?? `{{${field.key}}}`);
                    const isSig = field.key === 'receiver_signature' || field.key === 'authorized_signature';
                    return (
                      <div
                        key={field.id}
                        onPointerDown={(e) => startDrag(e, field)}
                        style={{ left: `${field.xPct}%`, top: `${field.yPct}%`, fontSize: `${field.fontSize}px`, fontWeight: field.bold ? 800 : 500, color: field.color }}
                        className={cn(
                          'absolute px-1 py-0.5 cursor-move whitespace-nowrap rounded-[2px] border',
                          isSel ? 'border-primary bg-orange-50/90 ring-1 ring-primary' : 'border-dashed border-blue-400/80 bg-white/70 hover:border-primary',
                          isSig && 'min-w-[130px] text-center border-t-2 border-t-slate-700',
                        )}
                      >
                        {val}
                      </div>
                    );
                  })}
              </div>
            ) : (
              <div className="h-full min-h-[300px] flex flex-col items-center justify-center rounded-[4px] border border-dashed border-slate-300 bg-white p-8 text-center gap-3">
                <ImagePlus className="h-8 w-8 text-slate-400" />
                <p className="text-sm font-bold text-slate-900">{t('No template image uploaded yet', 'अभी कोई टेम्पलेट इमेज अपलोड नहीं हुई')}</p>
                <VFButton size="sm" variant="primary" className="h-8 px-4 rounded-[4px] font-bold" leftIcon={<Upload className="h-3.5 w-3.5" />} onClick={() => fileInputRef.current?.click()}>
                  {t('Upload Receipt Template', 'रसीद टेम्पलेट अपलोड करें')}
                </VFButton>
              </div>
            )
          ) : (
            <div
              className="max-w-[700px] mx-auto w-full shadow-sm"
              // Rendered strictly with escapeHtml() inside all template builders
              dangerouslySetInnerHTML={{
                __html: buildReceiptCopyHtml(
                  sampleItems,
                  config,
                  config.copyMode === 'office' ? 'SCHOOL / OFFICE COPY' : 'STUDENT / PARENT COPY',
                ),
              }}
            />
          )}
        </VFCard>
      </div>
    </div>
  );
}
