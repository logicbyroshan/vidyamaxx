import * as React from 'react';
import {
  VFButton,
  VFCard,
  VFCheckbox,
  VFInput,
  VFSelect,
} from '@vidyafloww/ui';
import { escapeHtml } from '@vidyafloww/utils';
import { Printer, RotateCcw, Save } from 'lucide-react';
import { printHtmlViaIframe } from '../profile/types';
import { useTranslation } from '../../hooks/useTranslation';
import { showToast } from '../../layouts/ToastContainer';

export type ReceiptLayoutStyle = 'classic' | 'compact' | 'modern';
export type ReceiptCopyMode = 'student' | 'office' | 'dual';

export interface FeeReceiptDesignConfig {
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

export const DEFAULT_RECEIPT_DESIGN: FeeReceiptDesignConfig = {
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
    return { ...base, ...parsed };
  } catch {
    return base;
  }
}

export function saveFeeReceiptDesign(schoolId: string | null | undefined, config: FeeReceiptDesignConfig) {
  try {
    window.localStorage.setItem(storageKey(schoolId), JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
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

export function buildReceiptCopyHtml(
  items: PrintableReceiptItem[],
  design: FeeReceiptDesignConfig,
  copyLabel: string,
): string {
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
  const [config, setConfig] = React.useState<FeeReceiptDesignConfig>(() =>
    loadFeeReceiptDesign(schoolId, schoolName, defaultPrefix),
  );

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

  const update = <K extends keyof FeeReceiptDesignConfig>(key: K, value: FeeReceiptDesignConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = () => {
    saveFeeReceiptDesign(schoolId, config);
    showToast({
      type: 'success',
      title: t('Receipt design saved.', 'रसीद डिज़ाइन सहेजा गया।'),
    });
  };

  const handleReset = () => {
    const fresh: FeeReceiptDesignConfig = {
      ...DEFAULT_RECEIPT_DESIGN,
      schoolTitle: schoolName?.trim() || DEFAULT_RECEIPT_DESIGN.schoolTitle,
      receiptPrefix: defaultPrefix?.trim() || DEFAULT_RECEIPT_DESIGN.receiptPrefix,
    };
    setConfig(fresh);
    saveFeeReceiptDesign(schoolId, fresh);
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

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-3 overflow-hidden">
      {/* LEFT: Design Controls */}
      <VFCard
        className="xl:col-span-5 min-h-0 flex flex-col"
        title={t('Receipt Template Settings', 'रसीद टेम्पलेट सेटिंग्स')}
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
          <VFInput
            label={t('Receiver Signature Label', 'प्राप्तकर्ता हस्ताक्षर लेबल')}
            value={config.receiverSignatureLabel}
            onChange={(e) => update('receiverSignatureLabel', e.target.value)}
            className="h-8 rounded-[4px]"
          />
          <div className="sm:col-span-2">
            <VFInput
              label={t('Authorized Signature Label', 'अधिकृत हस्ताक्षर लेबल')}
              value={config.signatureLabel}
              onChange={(e) => update('signatureLabel', e.target.value)}
              className="h-8 rounded-[4px]"
            />
          </div>
        </div>

        <div className="rounded-[4px] border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            {t('Visible Fields', 'दिखने वाले फ़ील्ड')}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <VFCheckbox
              label={t('School Emblem', 'संस्था प्रतीक')}
              checked={config.showEmblem}
              onChange={(e) => update('showEmblem', e.target.checked)}
            />
            <VFCheckbox
              label={t('Admission No.', 'प्रवेश क्र.')}
              checked={config.showAdmissionNo}
              onChange={(e) => update('showAdmissionNo', e.target.checked)}
            />
            <VFCheckbox
              label={t('Roll No.', 'रोल क्र.')}
              checked={config.showRollNo}
              onChange={(e) => update('showRollNo', e.target.checked)}
            />
            <VFCheckbox
              label={t('Class & Section', 'कक्षा व वर्ग')}
              checked={config.showClassSection}
              onChange={(e) => update('showClassSection', e.target.checked)}
            />
            <VFCheckbox
              label={t('Payment Mode', 'भुगतान माध्यम')}
              checked={config.showPaymentMode}
              onChange={(e) => update('showPaymentMode', e.target.checked)}
            />
            <VFCheckbox
              label={t('Deposit Account', 'जमा खाता')}
              checked={config.showDepositAccount}
              onChange={(e) => update('showDepositAccount', e.target.checked)}
            />
            <VFCheckbox
              label={t('Cashier Name', 'कैशियर का नाम')}
              checked={config.showCashierName}
              onChange={(e) => update('showCashierName', e.target.checked)}
            />
            <VFCheckbox
              label={t('Amount in Words', 'शब्दों में राशि')}
              checked={config.showAmountInWords}
              onChange={(e) => update('showAmountInWords', e.target.checked)}
            />
            <VFCheckbox
              label={t('Receiver Signature', 'प्राप्तकर्ता हस्ताक्षर')}
              checked={config.showReceiverSign}
              onChange={(e) => update('showReceiverSign', e.target.checked)}
            />
            <VFCheckbox
              label={t('Authorized Signature', 'अधिकृत हस्ताक्षर')}
              checked={config.showAuthorizedSign}
              onChange={(e) => update('showAuthorizedSign', e.target.checked)}
            />
            <VFCheckbox
              label={t('Footer Note / Terms', 'फ़ुटर टिप्पणी')}
              checked={config.showFooterNote}
              onChange={(e) => update('showFooterNote', e.target.checked)}
            />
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
      </VFCard>

      {/* RIGHT: Live Printable Receipt Preview */}
      <VFCard
        className="xl:col-span-7 min-h-0 flex flex-col"
        title={t('Live Receipt Preview', 'लाइव रसीद पूर्वावलोकन')}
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
      </VFCard>
    </div>
  );
}
