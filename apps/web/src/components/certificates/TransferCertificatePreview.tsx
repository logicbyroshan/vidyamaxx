import { escapeHtml } from '../profile/types';

export interface TCMetadata {
  dob: string;
  date_of_leaving: string;
  reason_for_leaving: string;
  conduct: string;
  fee_dues_cleared: 'Yes' | 'No';
  qualified_for_promotion: 'Yes' | 'No';
}

export interface TCCertificateRecord {
  serial_number: string;
  certificate_type: string;
  recipient_code: string;
  recipient_name: string;
  class_or_dept: string;
  issue_date: string;
  reason: string;
  verification_hash: string;
  status: string;
}

export function encodeTCReason(meta: TCMetadata): string {
  const clean = (v: string, maxLen: number) =>
    v.replace(/[|:\r\n]/g, ' ').trim().slice(0, maxLen);

  const parts = [
    'TC',
    `dob:${clean(meta.dob, 20) || '—'}`,
    `dol:${clean(meta.date_of_leaving, 20) || '—'}`,
    `rsn:${clean(meta.reason_for_leaving, 80) || 'Parent Transfer'}`,
    `cnd:${clean(meta.conduct, 30) || 'Good'}`,
    `dues:${meta.fee_dues_cleared === 'No' ? 'No' : 'Yes'}`,
    `prom:${meta.qualified_for_promotion === 'No' ? 'No' : 'Yes'}`,
  ];
  return parts.join('|').slice(0, 255);
}

export function parseTCReason(rawReason: string): TCMetadata {
  const fallback: TCMetadata = {
    dob: '—',
    date_of_leaving: '—',
    reason_for_leaving: rawReason && !rawReason.startsWith('TC|') ? rawReason : 'Parent Transfer',
    conduct: 'Good',
    fee_dues_cleared: 'Yes',
    qualified_for_promotion: 'Yes',
  };
  if (!rawReason || !rawReason.startsWith('TC|')) {
    return fallback;
  }
  const result: TCMetadata = { ...fallback };
  for (const segment of rawReason.split('|').slice(1)) {
    const idx = segment.indexOf(':');
    if (idx === -1) continue;
    const key = segment.slice(0, idx);
    const val = segment.slice(idx + 1).trim();
    if (key === 'dob' && val) result.dob = val;
    if (key === 'dol' && val) result.date_of_leaving = val;
    if (key === 'rsn' && val) result.reason_for_leaving = val;
    if (key === 'cnd' && val) result.conduct = val;
    if (key === 'dues') result.fee_dues_cleared = val === 'No' ? 'No' : 'Yes';
    if (key === 'prom') result.qualified_for_promotion = val === 'No' ? 'No' : 'Yes';
  }
  return result;
}

export function buildTCPrintHtml(cert: TCCertificateRecord, schoolName: string): string {
  const meta = parseTCReason(cert.reason);
  const rows: Array<[string, string]> = [
    ['1. TC Number', cert.serial_number],
    ['2. Admission Number', cert.recipient_code || '—'],
    ['3. Name of Student', cert.recipient_name],
    ['4. Date of Birth', meta.dob],
    ['5. Class Last Studied', cert.class_or_dept || '—'],
    ['6. Date of Leaving', meta.date_of_leaving !== '—' ? meta.date_of_leaving : cert.issue_date],
    ['7. Reason for Leaving', meta.reason_for_leaving],
    ['8. Conduct & Character', meta.conduct],
    ['9. Fee Dues Cleared', meta.fee_dues_cleared],
    ['10. Qualified for Promotion to Higher Class', meta.qualified_for_promotion],
    ['11. Date of Issue of Certificate', cert.issue_date || '—'],
    ['12. Verification Code', cert.verification_hash || cert.serial_number],
  ];

  const rowsHtml = rows
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:9px 12px;border:1px solid #cbd5e1;font-weight:600;width:46%;color:#1e293b;background:#f8fafc;">${escapeHtml(label)}</td>
          <td style="padding:9px 12px;border:1px solid #cbd5e1;color:#0f172a;">${escapeHtml(value)}</td>
        </tr>`,
    )
    .join('');

  return `
    <style>
      @page { size: A4 portrait; margin: 14mm; }
      html, body { margin: 0; padding: 0; font-family: Georgia, 'Times New Roman', serif; color: #0f172a; background: #fff; }
      .tc-sheet { border: 3px double #1e293b; padding: 24px 28px; min-height: 255mm; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; }
      .tc-header { text-align: center; border-bottom: 2px solid #1e293b; padding-bottom: 14px; margin-bottom: 18px; }
      .tc-school { font-size: 22px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; margin: 0; }
      .tc-title { display: inline-block; margin-top: 10px; padding: 4px 18px; border: 1.5px solid #1e293b; font-size: 14px; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase; background: #f1f5f9; }
      .tc-meta-bar { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 14px; font-family: monospace; }
      table { width: 100%; border-collapse: collapse; font-size: 13px; }
      .tc-decl { margin-top: 18px; font-size: 12px; line-height: 1.6; color: #334155; }
      .tc-signs { display: flex; justify-content: space-between; margin-top: 56px; font-size: 12px; font-weight: 700; text-align: center; }
      .tc-sign-box { width: 28%; border-top: 1px solid #334155; padding-top: 6px; }
    </style>
    <div class="tc-sheet">
      <div>
        <div class="tc-header">
          <h1 class="tc-school">${escapeHtml(schoolName)}</h1>
          <div class="tc-title">Transfer Certificate</div>
        </div>
        <div class="tc-meta-bar">
          <span><strong>TC No.:</strong> ${escapeHtml(cert.serial_number)}</span>
          <span><strong>Adm. No.:</strong> ${escapeHtml(cert.recipient_code || '—')}</span>
          <span><strong>Status:</strong> ${escapeHtml(cert.status)}</span>
        </div>
        <table>
          <tbody>${rowsHtml}</tbody>
        </table>
        <p class="tc-decl">
          Certified that the above particulars are in accordance with the school admission register and academic records.
        </p>
      </div>
      <div class="tc-signs">
        <div class="tc-sign-box">Class Teacher</div>
        <div class="tc-sign-box">Checked By</div>
        <div class="tc-sign-box">Principal (With Seal)</div>
      </div>
    </div>
  `;
}

export function TransferCertificatePreview({
  cert,
  schoolName,
  lang = 'en',
}: {
  cert: TCCertificateRecord;
  schoolName: string;
  lang?: 'en' | 'hi';
}) {
  const hi = lang === 'hi';
  const meta = parseTCReason(cert.reason);
  const rows: Array<[string, string]> = [
    [hi ? 'TC क्रमांक' : 'TC Number', cert.serial_number],
    [hi ? 'प्रवेश क्रमांक' : 'Admission Number', cert.recipient_code || '—'],
    [hi ? 'छात्र का नाम' : 'Student Name', cert.recipient_name],
    [hi ? 'जन्म तिथि' : 'Date of Birth', meta.dob],
    [hi ? 'अंतिम कक्षा' : 'Class Last Studied', cert.class_or_dept || '—'],
    [hi ? 'विद्यालय छोड़ने की तिथि' : 'Date of Leaving', meta.date_of_leaving !== '—' ? meta.date_of_leaving : cert.issue_date],
    [hi ? 'कारण' : 'Reason for Leaving', meta.reason_for_leaving],
    [hi ? 'आचरण एवं चरित्र' : 'Conduct & Character', meta.conduct],
    [hi ? 'शुल्क देय चुकता' : 'Fee Dues Cleared', hi ? (meta.fee_dues_cleared === 'Yes' ? 'हाँ' : 'नहीं') : meta.fee_dues_cleared],
    [hi ? 'उच्च कक्षा हेतु योग्य' : 'Qualified for Promotion', hi ? (meta.qualified_for_promotion === 'Yes' ? 'हाँ' : 'नहीं') : meta.qualified_for_promotion],
    [hi ? 'जारी करने की तिथि' : 'Issue Date', cert.issue_date || '—'],
    [hi ? 'सत्यापन कोड' : 'Verification Hash', cert.verification_hash || cert.serial_number],
  ];

  return (
    <div className="rounded-[4px] border-2 border-slate-800 bg-white p-5 shadow-sm font-serif text-slate-900">
      <div className="border-b-2 border-slate-800 pb-3 mb-4 text-center relative">
        {cert.status && (
          <span
            className={`absolute right-0 top-0 rounded-[4px] border px-2 py-0.5 font-sans text-[10px] font-bold uppercase tracking-wider ${
              cert.status.toLowerCase() === 'revoked'
                ? 'border-rose-300 bg-rose-50 text-rose-700'
                : 'border-emerald-300 bg-emerald-50 text-emerald-700'
            }`}
          >
            {cert.status}
          </span>
        )}
        <h2 className="text-lg font-bold uppercase tracking-wide">{schoolName}</h2>
        <div className="inline-block mt-1.5 border border-slate-800 bg-slate-100 px-3 py-0.5 text-xs font-bold uppercase tracking-widest">
          {hi ? 'स्थानांतरण प्रमाण पत्र (TC)' : 'Transfer Certificate'}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-col border-b border-slate-200 pb-1">
            <span className="text-[10px] font-sans font-bold uppercase tracking-wider text-slate-500">
              {label}
            </span>
            <span className="font-semibold text-slate-900">{value}</span>
          </div>
        ))}
      </div>

      <div className="mt-8 grid grid-cols-3 gap-4 text-center text-[11px] font-sans font-semibold text-slate-700 pt-6">
        <div className="border-t border-slate-400 pt-1">{hi ? 'कक्षा शिक्षक' : 'Class Teacher'}</div>
        <div className="border-t border-slate-400 pt-1">{hi ? 'जाँचकर्ता' : 'Checked By'}</div>
        <div className="border-t border-slate-400 pt-1">{hi ? 'प्राचार्य (मुहर सहित)' : 'Principal (Seal)'}</div>
      </div>
    </div>
  );
}
