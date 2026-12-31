import { useMemo, useState } from 'react';
import {
  VFBadge,
  VFButton,
  VFCheckbox,
  VFInput,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  FileText,
  LayoutTemplate,
  Printer,
  RotateCcw,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import {
  ADMISSION_FORM_TEMPLATES,
  CBSE_ADMISSION_REFERENCE_URL,
  type AdmissionDocumentConfig,
  type AdmissionFieldConfig,
  type AdmissionFormDesign,
  type AdmissionFormMargin,
  type AdmissionFormPageMode,
} from '../../lib/admissionsFormConfig';
import { useTranslation } from '../../hooks/useTranslation';
import { escapeHtml, printHtmlViaIframe } from '../profile/types';

interface BuildPrintParams {
  schoolName: string;
  sessionLabel: string;
  design: AdmissionFormDesign;
  fields: AdmissionFieldConfig[];
  documents: AdmissionDocumentConfig[];
  hi?: boolean;
}

const MARGIN_MM: Record<AdmissionFormMargin, number> = {
  narrow: 9,
  normal: 13,
  wide: 17,
};

const PRINT_SECTION_DEFS: Array<{
  key: AdmissionFieldConfig['section'];
  titleEn: string;
  titleHi: string;
  pageInTwo: 1 | 2;
}> = [
  { key: 'candidate', titleEn: 'Candidate Details', titleHi: 'आवेदक विवरण', pageInTwo: 1 },
  { key: 'guardian', titleEn: 'Parent / Guardian Details', titleHi: 'अभिभावक विवरण', pageInTwo: 1 },
  { key: 'academic', titleEn: 'Academic & Previous School', titleHi: 'शैक्षणिक एवं पूर्व विद्यालय', pageInTwo: 2 },
  { key: 'address', titleEn: 'Residential Address', titleHi: 'आवासीय पता', pageInTwo: 2 },
  { key: 'custom', titleEn: 'Additional Information', titleHi: 'अतिरिक्त जानकारी', pageInTwo: 2 },
];

export function buildAdmissionFormPrintHtml({
  schoolName,
  sessionLabel,
  design,
  fields,
  documents,
  hi = false,
}: BuildPrintParams): string {
  const appFields = fields.filter((f) => f.target === 'application' && f.enabled);
  const hasPhoto = appFields.some((f) => f.type === 'photo');
  const enabledDocs = documents.filter((d) => d.enabled);
  const margin = MARGIN_MM[design.margin] ?? 13;
  const fontCss =
    design.fontFamily === 'serif'
      ? "'Georgia', 'Times New Roman', 'Anek Devanagari', serif"
      : "'Anek Devanagari', 'Segoe UI', Arial, sans-serif";
  const isCompact = design.templateId === 'compact' || design.pageMode === '1';
  const isBoxed = design.templateId === 'modern' || design.templateId === 'cbse';
  const accentColor =
    design.templateId === 'modern'
      ? '#1e293b'
      : design.templateId === 'cbse'
        ? '#0f172a'
        : '#c2410c';

  const renderSection = (secDef: (typeof PRINT_SECTION_DEFS)[number], num: number) => {
    const group = appFields.filter((f) => f.section === secDef.key && f.type !== 'photo');
    if (group.length === 0) return '';
    const title = `${num}. ${hi ? secDef.titleHi : secDef.titleEn}`;
    const cols = design.templateId === 'compact' ? 3 : 2;
    const rows = group
      .map((f) => {
        const lbl = `${escapeHtml(hi ? f.labelHi : f.label)}${f.required ? ' <span class="req">*</span>' : ''}`;
        const spanClass = f.type === 'textarea' ? 'full' : '';
        const fieldBox = isBoxed
          ? `<div class="cell-box ${f.type === 'textarea' ? 'tall' : ''}"></div>`
          : `<div class="cell-line ${f.type === 'textarea' ? 'tall' : ''}"></div>`;
        return `<div class="fld ${spanClass}"><div class="lbl">${lbl}</div>${fieldBox}</div>`;
      })
      .join('');
    return `
      <div class="sec">
        <div class="sec-t">${title}</div>
        <div class="grid" style="grid-template-columns: repeat(${cols}, minmax(0, 1fr));">${rows}</div>
      </div>`;
  };

  const renderHeader = (compactContinuation = false) => {
    const photoHtml =
      hasPhoto && !compactContinuation
        ? `<div class="photo">Paste Recent<br/>Passport Size<br/>Photograph</div>`
        : '';

    if (compactContinuation) {
      return `
        <div class="cont-hdr">
          <div class="cont-school">${escapeHtml(schoolName)}</div>
          <div class="cont-meta">${escapeHtml(design.formTitle)} · Session ${escapeHtml(sessionLabel)} · Page 2</div>
        </div>`;
    }

    if (design.templateId === 'modern') {
      return `
        <div class="hdr-modern">
          <div class="hdr-modern-text">
            <div class="school-mod">${escapeHtml(schoolName)}</div>
            ${design.subtitle.trim() ? `<div class="sub-mod">${escapeHtml(design.subtitle)}</div>` : ''}
            <div class="title-pill">${escapeHtml(design.formTitle)} · ${escapeHtml(sessionLabel)}</div>
          </div>
          ${photoHtml ? `<div class="photo-wrap-mod">${photoHtml}</div>` : ''}
        </div>`;
    }

    if (design.templateId === 'classic') {
      return `
        <div class="hdr-classic">
          <div class="hdr-classic-main">
            <div class="school-cls">${escapeHtml(schoolName)}</div>
            ${design.subtitle.trim() ? `<div class="sub">${escapeHtml(design.subtitle)}</div>` : ''}
            <div class="title-cls">${escapeHtml(design.formTitle)}</div>
            <div class="sess-cls">Academic Session: ${escapeHtml(sessionLabel)}</div>
          </div>
          ${photoHtml}
        </div>`;
    }

    return `
      <div class="hdr-cbse">
        <div class="hdr-cbse-main">
          <div class="school-cbse">${escapeHtml(schoolName)}</div>
          ${design.subtitle.trim() ? `<div class="sub">${escapeHtml(design.subtitle)}</div>` : ''}
          <div class="title-cbse">${escapeHtml(design.formTitle)} · Session ${escapeHtml(sessionLabel)}</div>
        </div>
        ${photoHtml}
      </div>`;
  };

  const formStripHtml = design.showFormNoStrip
    ? `
      <div class="meta-strip">
        <div><span class="ms-l">Form No.:</span> ________________</div>
        <div><span class="ms-l">Session:</span> <strong>${escapeHtml(sessionLabel)}</strong></div>
        <div><span class="ms-l">Class Applied:</span> ____________</div>
        <div><span class="ms-l">Date:</span> ___ / ___ / ______</div>
      </div>`
    : '';

  const instructionsHtml =
    design.showInstructions && design.instructions.trim()
      ? `<div class="instr"><strong>Instructions:</strong><div class="instr-b">${escapeHtml(design.instructions)}</div></div>`
      : '';

  const hasCbseDocs = enabledDocs.some((d) => d.cbseRule || d.requirement === 'conditional' || d.requiresCountersign);
  const docsHtml =
    design.showDocumentsChecklist && enabledDocs.length > 0
      ? `
        <div class="sec">
          <div class="sec-t">${hi ? 'दस्तावेज़ सूची (संलग्न प्रतियों पर टिक करें)' : 'Documents Checklist (Tick self-attested copies enclosed)'}</div>
          <div class="docs" style="grid-template-columns: repeat(${isCompact ? 3 : 2}, minmax(0, 1fr));">
            ${enabledDocs
              .map((d) => {
                const isCond = d.requirement === 'conditional';
                const tag = d.required
                  ? ' <strong class="req">*</strong>'
                  : isCond
                    ? ` <span class="doc-tag">(${hi ? 'शर्तीय' : 'Cond.'})</span>`
                    : '';
                const cs = d.requiresCountersign
                  ? ` <span class="doc-tag">${hi ? '[गैर-CBSE प्रतिहस्ताक्षर]' : '[Countersign if non-CBSE]'}</span>`
                  : '';
                return `<div class="doc"><span class="chk"></span><span>${escapeHtml(hi ? d.labelHi : d.label)}${tag}${cs}</span></div>`;
              })
              .join('')}
          </div>
          ${
            hasCbseDocs
              ? `<div class="doc-ref">${hi ? '* अनिवार्य · (शर्तीय) प्रवेश श्रेणी के अनुसार · संदर्भ:' : '* Mandatory · (Cond.) applicable by admission category · Ref:'} ${escapeHtml(CBSE_ADMISSION_REFERENCE_URL)}</div>`
              : ''
          }
        </div>`
      : '';

  const declarationHtml =
    design.showDeclaration && design.declaration.trim()
      ? `
        <div class="decl">
          <div class="decl-t">${hi ? 'अभिभावक घोषणा' : 'Declaration by Parent / Guardian'}</div>
          <div class="decl-b">${escapeHtml(design.declaration)}</div>
        </div>`
      : '';

  const signaturesHtml = `
    <div class="sigs">
      <div class="sig">Parent / Guardian Signature</div>
      <div class="sig">Student Signature (if applicable)</div>
      <div class="sig">Admissions Officer / Principal</div>
    </div>`;

  const officeBoxHtml = design.showOfficeUseBox
    ? `
      <div class="office">
        <div class="office-t">FOR OFFICE USE ONLY</div>
        <div class="office-grid">
          <div><span class="ms-l">Admission No.:</span> _____________</div>
          <div><span class="ms-l">Allotted Class/Sec:</span> __________</div>
          <div><span class="ms-l">Verified By:</span> _______________</div>
          <div><span class="ms-l">Fee Receipt No.:</span> ____________</div>
          <div><span class="ms-l">Date of Admission:</span> ___/___/___</div>
          <div><span class="ms-l">Status:</span> ☐ Approved &nbsp;☐ Waitlisted</div>
        </div>
      </div>`
    : '';

  let pagesHtml: string;
  if (design.pageMode === '1') {
    const sections = PRINT_SECTION_DEFS.map((s, idx) => renderSection(s, idx + 1)).join('');
    pagesHtml = `
      <div class="a4-sheet">
        <div class="sheet-frame">
          <div class="sheet-top">
            ${renderHeader(false)}
            ${formStripHtml}
            ${instructionsHtml}
            ${sections}
            ${docsHtml}
          </div>
          <div class="sheet-bottom">
            ${declarationHtml}
            ${signaturesHtml}
            ${officeBoxHtml}
            <div class="page-foot"><span>${escapeHtml(schoolName)} · Official Admission Form</span><span>Page 1 of 1</span></div>
          </div>
        </div>
      </div>`;
  } else {
    let idxCounter = 0;
    const page1Sections = PRINT_SECTION_DEFS.filter((s) => s.pageInTwo === 1)
      .map((s) => renderSection(s, ++idxCounter))
      .join('');
    const page2Sections = PRINT_SECTION_DEFS.filter((s) => s.pageInTwo === 2)
      .map((s) => renderSection(s, ++idxCounter))
      .join('');

    pagesHtml = `
      <div class="a4-sheet page-break">
        <div class="sheet-frame">
          <div class="sheet-top">
            ${renderHeader(false)}
            ${formStripHtml}
            ${instructionsHtml}
            ${page1Sections}
          </div>
          <div class="sheet-bottom">
            <div class="note-next">Please turn over / continue to Page 2 for Academic History, Address, Documents Checklist & Declaration.</div>
            <div class="page-foot"><span>${escapeHtml(schoolName)} · Official Admission Form</span><span>Page 1 of 2</span></div>
          </div>
        </div>
      </div>
      <div class="a4-sheet">
        <div class="sheet-frame">
          <div class="sheet-top">
            ${renderHeader(true)}
            ${page2Sections}
            ${docsHtml}
          </div>
          <div class="sheet-bottom">
            ${declarationHtml}
            ${signaturesHtml}
            ${officeBoxHtml}
            <div class="page-foot"><span>${escapeHtml(schoolName)} · Official Admission Form</span><span>Page 2 of 2</span></div>
          </div>
        </div>
      </div>`;
  }

  return `
    <style>
      @page { size: A4 portrait; margin: 0; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      html, body { margin: 0; padding: 0; background: #fff; font-family: ${fontCss}; color: #0f172a; }
      .a4-sheet { width: 210mm; height: 297mm; padding: ${margin}mm; display: flex; flex-direction: column; overflow: hidden; }
      .page-break { page-break-after: always; break-after: page; }
      .sheet-frame {
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        border: ${design.templateId === 'classic' ? '3px double #0f172a' : '1.2px solid #0f172a'};
        padding: ${isCompact ? '10px 13px' : '14px 18px'};
      }
      .sheet-top { display: flex; flex-direction: column; gap: ${isCompact ? '7px' : '11px'}; }
      .sheet-bottom { display: flex; flex-direction: column; gap: ${isCompact ? '7px' : '10px'}; margin-top: auto; padding-top: 8px; }
      .hdr-classic { display: flex; align-items: center; justify-content: space-between; gap: 14px; border-bottom: 2px solid #0f172a; padding-bottom: 9px; }
      .hdr-classic-main { flex: 1; text-align: center; }
      .school-cls { font-size: ${isCompact ? '18px' : '21px'}; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; line-height: 1.15; }
      .title-cls { font-size: ${isCompact ? '11.5px' : '13px'}; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: ${accentColor}; margin-top: 4px; }
      .sess-cls { font-size: 10px; font-weight: 700; color: #334155; margin-top: 2px; }
      .hdr-modern { display: flex; align-items: center; justify-content: space-between; gap: 12px; background: #1e293b; color: #fff; padding: ${isCompact ? '10px 13px' : '14px 16px'}; }
      .hdr-modern-text { flex: 1; }
      .school-mod { font-size: ${isCompact ? '17px' : '20px'}; font-weight: 800; letter-spacing: 0.02em; line-height: 1.15; }
      .sub-mod { font-size: 9.5px; color: #cbd5e1; margin-top: 2px; }
      .title-pill { display: inline-block; margin-top: 6px; padding: 2px 8px; background: #c2410c; color: #fff; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
      .photo-wrap-mod { background: #fff; padding: 2px; flex-shrink: 0; }
      .hdr-cbse { display: flex; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 2.5px solid #0f172a; padding-bottom: 8px; }
      .hdr-cbse-main { flex: 1; }
      .school-cbse { font-size: ${isCompact ? '17px' : '20px'}; font-weight: 900; text-transform: uppercase; letter-spacing: 0.03em; }
      .title-cbse { font-size: ${isCompact ? '10.5px' : '11.5px'}; font-weight: 800; text-transform: uppercase; color: #0f172a; margin-top: 4px; background: #e2e8f0; display: inline-block; padding: 2px 8px; border: 1px solid #94a3b8; }
      .sub { font-size: 9.5px; color: #475569; margin-top: 2px; }
      .cont-hdr { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1.5px solid #0f172a; padding-bottom: 5px; }
      .cont-school { font-size: 13px; font-weight: 800; text-transform: uppercase; }
      .cont-meta { font-size: 9.5px; color: #475569; font-weight: 600; }
      .photo { width: ${isCompact ? '74px' : '84px'}; height: ${isCompact ? '90px' : '104px'}; border: 1.2px dashed #64748b; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 8.5px; color: #475569; padding: 4px; line-height: 1.25; flex-shrink: 0; }
      .meta-strip { display: flex; justify-content: space-between; gap: 8px; font-size: 9.5px; padding: 5px 8px; border: 1px solid #cbd5e1; background: #f8fafc; }
      .ms-l { font-weight: 700; color: #334155; }
      .instr { border: 1px solid #cbd5e1; padding: ${isCompact ? '5px 8px' : '7px 10px'}; font-size: ${isCompact ? '8.5px' : '9.5px'}; background: #f8fafc; line-height: 1.35; }
      .instr-b { white-space: pre-wrap; margin-top: 2px; color: #334155; }
      .sec { display: flex; flex-direction: column; gap: ${isCompact ? '4px' : '6px'}; }
      .sec-t { font-size: ${isCompact ? '9px' : '10px'}; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; padding: ${isCompact ? '3px 7px' : '4px 9px'}; background: ${design.templateId === 'modern' ? '#f1f5f9' : '#f8fafc'}; border: 1px solid #cbd5e1; border-left: 3px solid ${accentColor}; }
      .grid { display: grid; gap: ${isCompact ? '5px 10px' : '8px 14px'}; }
      .fld.full { grid-column: 1 / -1; }
      .lbl { font-size: ${isCompact ? '8px' : '9px'}; font-weight: 700; color: #334155; margin-bottom: 2px; }
      .req { color: #c2410c; }
      .cell-line { border-bottom: 1px solid #94a3b8; height: ${isCompact ? '16px' : '21px'}; }
      .cell-line.tall { height: ${isCompact ? '28px' : '38px'}; }
      .cell-box { border: 1px solid #cbd5e1; background: #fff; height: ${isCompact ? '19px' : '24px'}; }
      .cell-box.tall { height: ${isCompact ? '32px' : '42px'}; }
      .docs { display: grid; gap: ${isCompact ? '4px 8px' : '6px 12px'}; font-size: ${isCompact ? '8.5px' : '9.5px'}; padding: 2px 2px; }
      .doc { display: flex; align-items: center; gap: 6px; }
      .doc-tag { font-size: 7.5px; color: #475569; font-weight: 600; }
      .doc-ref { font-size: 7.5px; color: #64748b; padding-top: 2px; }
      .chk { width: 10px; height: 10px; border: 1.2px solid #0f172a; display: inline-block; flex-shrink: 0; }
      .decl { border: 1px solid #cbd5e1; background: #f8fafc; padding: ${isCompact ? '5px 8px' : '7px 10px'}; }
      .decl-t { font-size: 9px; font-weight: 800; text-transform: uppercase; margin-bottom: 2px; }
      .decl-b { font-size: ${isCompact ? '8px' : '9px'}; line-height: 1.35; color: #334155; }
      .sigs { display: flex; justify-content: space-between; gap: 18px; padding-top: ${isCompact ? '16px' : '24px'}; font-size: ${isCompact ? '8.5px' : '9.5px'}; font-weight: 700; }
      .sig { flex: 1; border-top: 1px solid #0f172a; padding-top: 4px; text-align: center; }
      .office { border: 1.2px dashed #475569; padding: ${isCompact ? '5px 8px' : '7px 10px'}; background: #f8fafc; }
      .office-t { font-size: 8.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 4px; }
      .office-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px 10px; font-size: 8.5px; color: #334155; }
      .note-next { font-size: 9px; font-style: italic; color: #475569; text-align: center; border-top: 1px dashed #cbd5e1; padding-top: 6px; }
      .page-foot { display: flex; justify-content: space-between; border-top: 1px solid #cbd5e1; padding-top: 4px; font-size: 8px; font-weight: 600; color: #64748b; }
    </style>
    ${pagesHtml}
  `;
}

interface AdmissionFormDesignerProps {
  schoolName: string;
  sessionLabel: string;
  design: AdmissionFormDesign;
  onSaveDesign: (next: AdmissionFormDesign) => void;
  onResetDesign: () => void;
  fields: AdmissionFieldConfig[];
  onSaveFields: (next: AdmissionFieldConfig[]) => void;
  documents: AdmissionDocumentConfig[];
  onSaveDocuments: (next: AdmissionDocumentConfig[]) => void;
  onResetFieldsAndDocs: () => void;
  onBack: () => void;
  onShare: () => void;
  onConfigureFields?: () => void;
}

export function AdmissionFormDesigner({
  schoolName,
  sessionLabel,
  design,
  onSaveDesign,
  onResetDesign,
  fields,
  documents,
  onBack,
  onShare,
  onConfigureFields,
}: AdmissionFormDesignerProps) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);

  const [showPreview, setShowPreview] = useState(true);

  const updateDesign = <K extends keyof AdmissionFormDesign>(
    key: K,
    value: AdmissionFormDesign[K],
  ) => onSaveDesign({ ...design, [key]: value });

  const applyTemplate = (templateId: AdmissionFormDesign['templateId']) => {
    const meta = ADMISSION_FORM_TEMPLATES.find((tpl) => tpl.id === templateId);
    onSaveDesign({
      ...design,
      templateId,
      fontFamily: meta?.fontFamily ?? design.fontFamily,
      pageMode: meta?.recommendedPages ?? design.pageMode,
    });
  };

  const handlePrint = () => {
    const html = buildAdmissionFormPrintHtml({
      schoolName,
      sessionLabel,
      design,
      fields,
      documents,
      hi,
    });
    printHtmlViaIframe(html, `${design.formTitle || 'Admission Form'} - ${schoolName}`);
  };

  const appFields = useMemo(
    () => fields.filter((f) => f.target === 'application' && f.enabled),
    [fields],
  );
  const hasPhoto = appFields.some((f) => f.type === 'photo');
  const enabledDocs = useMemo(() => documents.filter((d) => d.enabled), [documents]);

  const isCompact = design.templateId === 'compact' || design.pageMode === '1';
  const isBoxed = design.templateId === 'modern' || design.templateId === 'cbse';
  const fontClass = design.fontFamily === 'serif' ? 'font-serif' : 'font-sans';
  const gridColsClass = design.templateId === 'compact' ? 'grid-cols-3' : 'grid-cols-2';
  const accentBorder =
    design.templateId === 'modern'
      ? 'border-l-slate-800'
      : design.templateId === 'cbse'
        ? 'border-l-slate-900'
        : 'border-l-orange-700';

  const renderPreviewSection = (secDef: (typeof PRINT_SECTION_DEFS)[number], num: number) => {
    const group = appFields.filter((f) => f.section === secDef.key && f.type !== 'photo');
    if (group.length === 0) return null;
    return (
      <div key={secDef.key} className="space-y-1">
        <div
          className={cn(
            'px-2 py-0.5 border border-slate-300 border-l-[3px] bg-slate-50 font-extrabold uppercase tracking-wider text-slate-800',
            accentBorder,
            isCompact ? 'text-[8px]' : 'text-[9px]',
          )}
        >
          {num}. {hi ? secDef.titleHi : secDef.titleEn}
        </div>
        <div className={cn('grid gap-x-3', isCompact ? 'gap-y-1.5' : 'gap-y-2', gridColsClass)}>
          {group.map((f) => (
            <div key={f.key} className={cn(f.type === 'textarea' && 'col-span-full')}>
              <p className={cn('font-bold text-slate-700 leading-tight', isCompact ? 'text-[7px]' : 'text-[8px]')}>
                {hi ? f.labelHi : f.label}
                {f.required && <span className="text-orange-700"> *</span>}
              </p>
              <div
                className={cn(
                  'mt-0.5 w-full',
                  isBoxed
                    ? 'border border-slate-300 bg-white'
                    : 'border-b border-slate-400',
                  f.type === 'textarea'
                    ? isCompact
                      ? 'h-5'
                      : 'h-7'
                    : isCompact
                      ? 'h-3'
                      : 'h-4',
                )}
              />
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderPreviewHeader = (continuation = false) => {
    if (continuation) {
      return (
        <div className="flex items-baseline justify-between border-b border-slate-900 pb-1">
          <span className="text-[11px] font-black uppercase tracking-wide">{schoolName}</span>
          <span className="text-[8px] font-semibold text-slate-500">
            {design.formTitle} · {sessionLabel} · Page 2
          </span>
        </div>
      );
    }

    const photoBox = hasPhoto ? (
      <div
        className={cn(
          'border border-dashed border-slate-400 bg-white flex items-center justify-center text-center text-[7px] text-slate-500 leading-tight shrink-0 px-1',
          isCompact ? 'w-[54px] h-[64px]' : 'w-[62px] h-[76px]',
        )}
      >
        Passport Photo
      </div>
    ) : null;

    if (design.templateId === 'modern') {
      return (
        <div className="bg-slate-800 text-white px-3 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className={cn('font-black tracking-wide leading-tight', isCompact ? 'text-xs' : 'text-sm')}>
              {schoolName}
            </p>
            {design.subtitle.trim() && (
              <p className="text-[8px] text-slate-300 mt-0.5">{design.subtitle}</p>
            )}
            <span className="inline-block mt-1.5 bg-orange-700 text-white text-[8px] font-bold uppercase tracking-wider px-2 py-0.5">
              {design.formTitle} · {sessionLabel}
            </span>
          </div>
          {photoBox}
        </div>
      );
    }

    if (design.templateId === 'classic') {
      return (
        <div className="flex items-center justify-between gap-3 border-b-2 border-slate-900 pb-2">
          <div className="flex-1 text-center">
            <p className={cn('font-black uppercase tracking-wider leading-tight', isCompact ? 'text-xs' : 'text-sm')}>
              {schoolName}
            </p>
            {design.subtitle.trim() && (
              <p className="text-[8px] text-slate-600 mt-0.5">{design.subtitle}</p>
            )}
            <p className="text-[9.5px] font-extrabold uppercase tracking-widest text-orange-700 mt-1">
              {design.formTitle}
            </p>
            <p className="text-[8px] font-bold text-slate-600">
              Academic Session: {sessionLabel}
            </p>
          </div>
          {photoBox}
        </div>
      );
    }

    return (
      <div className="flex items-center justify-between gap-3 border-b-2 border-slate-900 pb-2">
        <div className="flex-1 min-w-0">
          <p className={cn('font-black uppercase tracking-wide leading-tight', isCompact ? 'text-xs' : 'text-sm')}>
            {schoolName}
          </p>
          {design.subtitle.trim() && (
            <p className="text-[8px] text-slate-600 mt-0.5">{design.subtitle}</p>
          )}
          <span className="inline-block mt-1 bg-slate-200 border border-slate-400 px-2 py-0.5 text-[8px] font-extrabold uppercase">
            {design.formTitle} · {sessionLabel}
          </span>
        </div>
        {photoBox}
      </div>
    );
  };

  const renderPreviewMetaStrip = () =>
    design.showFormNoStrip ? (
      <div className="flex flex-wrap justify-between gap-2 px-2 py-1 border border-slate-300 bg-slate-50 text-[7.5px] text-slate-700">
        <span><strong>Form No.:</strong> _______</span>
        <span><strong>Session:</strong> {sessionLabel}</span>
        <span><strong>Class:</strong> _______</span>
        <span><strong>Date:</strong> __/__/____</span>
      </div>
    ) : null;

  const renderPreviewInstructions = () =>
    design.showInstructions && design.instructions.trim() ? (
      <div className="border border-slate-300 bg-slate-50/70 px-2 py-1.5 text-[7.5px] text-slate-700 leading-snug whitespace-pre-wrap">
        <strong className="text-slate-900">Instructions: </strong>
        {design.instructions}
      </div>
    ) : null;

  const renderPreviewDocs = () => {
    const hasCbse = enabledDocs.some((d) => d.cbseRule || d.requirement === 'conditional' || d.requiresCountersign);
    return design.showDocumentsChecklist && enabledDocs.length > 0 ? (
      <div className="space-y-1">
        <div
          className={cn(
            'px-2 py-0.5 border border-slate-300 border-l-[3px] bg-slate-50 font-extrabold uppercase tracking-wider text-slate-800',
            accentBorder,
            isCompact ? 'text-[8px]' : 'text-[9px]',
          )}
        >
          {t('Documents Checklist', 'दस्तावेज़ सूची')}
        </div>
        <div className={cn('grid gap-x-2 gap-y-1', isCompact ? 'grid-cols-3' : 'grid-cols-2')}>
          {enabledDocs.map((d) => (
            <div key={d.key} className="flex items-center gap-1.5 text-[7.5px] text-slate-800">
              <span className="h-2.5 w-2.5 border border-slate-900 inline-block shrink-0" />
              <span className="truncate">
                {hi ? d.labelHi : d.label}
                {d.required && <strong className="text-orange-700"> *</strong>}
                {!d.required && d.requirement === 'conditional' && (
                  <span className="text-[6.5px] text-slate-500"> ({t('Cond.', 'शर्तीय')})</span>
                )}
              </span>
            </div>
          ))}
        </div>
        {hasCbse && (
          <p className="text-[6.5px] text-slate-500">
            {t(
              '* Mandatory · (Cond.) by admission category · Non-CBSE TC may require countersignature · cbse.gov.in',
              '* अनिवार्य · (शर्तीय) प्रवेश श्रेणी अनुसार · गैर-CBSE TC पर प्रतिहस्ताक्षर लागू हो सकते हैं',
            )}
          </p>
        )}
      </div>
    ) : null;
  };

  const renderPreviewBottomBlock = () => (
    <div className="space-y-2 mt-auto pt-2">
      {design.showDeclaration && design.declaration.trim() && (
        <div className="border border-slate-300 bg-slate-50/80 px-2 py-1.5">
          <p className="text-[7.5px] font-extrabold uppercase text-slate-900">
            {t('Declaration by Parent / Guardian', 'अभिभावक घोषणा')}
          </p>
          <p className="text-[7px] text-slate-700 leading-snug mt-0.5">{design.declaration}</p>
        </div>
      )}
      <div className="flex justify-between gap-4 pt-4 text-[7.5px] font-bold text-slate-800">
        <div className="flex-1 border-t border-slate-900 pt-0.5 text-center">Parent / Guardian</div>
        <div className="flex-1 border-t border-slate-900 pt-0.5 text-center">Student</div>
        <div className="flex-1 border-t border-slate-900 pt-0.5 text-center">Principal / Officer</div>
      </div>
      {design.showOfficeUseBox && (
        <div className="border border-dashed border-slate-500 bg-slate-50/70 px-2 py-1.5">
          <p className="text-[7px] font-extrabold uppercase tracking-wider text-slate-800 mb-1">
            For Office Use Only
          </p>
          <div className="grid grid-cols-3 gap-x-2 gap-y-1 text-[7px] text-slate-600">
            <span>Adm. No.: ________</span>
            <span>Class/Sec: _______</span>
            <span>Verified: ________</span>
            <span>Receipt: _________</span>
            <span>Date: __/__/____</span>
            <span>☐ Approved ☐ Wait</span>
          </div>
        </div>
      )}
      <div className="flex justify-between border-t border-slate-300 pt-1 text-[7px] font-semibold text-slate-500">
        <span>{schoolName} · {design.formTitle}</span>
        <span>Page {design.pageMode === '1' ? '1 of 1' : '2 of 2'}</span>
      </div>
    </div>
  );

  let secIdx = 0;
  const sheetFrameClass = cn(
    'flex-1 flex flex-col justify-between p-3.5',
    design.templateId === 'classic'
      ? 'border-[3px] border-double border-slate-900'
      : 'border border-slate-900',
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Designer Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[4px] border border-border bg-white shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px] shrink-0"
            leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
            onClick={onBack}
          >
            {t('Back', 'वापस')}
          </VFButton>
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-foreground truncate">
            <LayoutTemplate className="h-4 w-4 text-primary shrink-0" />
            {t('Form Designer', 'फ़ॉर्म डिज़ाइनर')}
          </span>
          <span className="text-[11px] font-mono text-muted-foreground hidden sm:inline shrink-0">
            · {appFields.length} {t('fields', 'फ़ील्ड')} · {enabledDocs.length} {t('docs', 'दस्तावेज़')}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onConfigureFields && (
            <VFButton
              variant="outline"
              size="sm"
              className="h-8 rounded-[4px]"
              leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
              onClick={onConfigureFields}
            >
              {t('Fields', 'फ़ील्ड')}
            </VFButton>
          )}
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={showPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            onClick={() => setShowPreview((p) => !p)}
          >
            {showPreview ? t('Hide', 'छिपाएँ') : t('Preview', 'प्रीव्यू')}
          </VFButton>
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={onResetDesign}
          >
            {t('Reset', 'रीसेट')}
          </VFButton>
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<Share2 className="h-3.5 w-3.5" />}
            onClick={onShare}
          >
            {t('Share', 'शेयर')}
          </VFButton>
          <VFButton
            size="sm"
            className="h-8 rounded-[4px] font-bold"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            onClick={handlePrint}
          >
            {t('Print A4', 'प्रिंट A4')}
          </VFButton>
        </div>
      </div>

      {/* Split Workspace: Controls | Live Full-A4 Preview */}
      <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-3 overflow-hidden">
        {/* LEFT COLUMN */}
        <div
          className={cn(
            'min-h-0 overflow-y-auto no-scrollbar rounded-[4px] border border-border bg-white p-4 space-y-4',
            showPreview ? 'xl:col-span-5' : 'xl:col-span-12',
          )}
        >
          {/* Template & Layout Controls (reuses fields & docs configured in Configure Form) */}
              {/* Selectable Templates */}
              <div className="space-y-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
                  {t('Select Form Template', 'फ़ॉर्म टेम्पलेट चुनें')}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ADMISSION_FORM_TEMPLATES.map((tpl) => {
                    const active = design.templateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyTemplate(tpl.id)}
                        className={cn(
                          'text-left p-3 rounded-[4px] border transition-colors cursor-pointer space-y-1',
                          active
                            ? 'border-slate-900 bg-slate-50'
                            : 'border-slate-200 bg-white hover:border-slate-400',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-foreground">
                            {hi ? tpl.nameHi : tpl.name}
                          </span>
                          {active && <Check className="h-3.5 w-3.5 text-slate-900 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-snug">
                          {hi ? tpl.taglineHi : tpl.tagline}
                        </p>
                        <VFBadge variant="outline" className="rounded-[3px] text-[9px]">
                          {tpl.recommendedPages === '1'
                            ? t('Best on 1 A4 Page', '1 A4 पृष्ठ')
                            : t('Best on 2 A4 Pages', '2 A4 पृष्ठ')}
                        </VFBadge>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Page Count, Font & Margins */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-border">
                <div className="space-y-1.5">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {t('A4 Pages', 'A4 पृष्ठ संख्या')}
                  </p>
                  <div className="inline-flex w-full h-8 rounded-[4px] border border-border bg-slate-100 p-0.5 gap-0.5">
                    {(['1', '2'] as AdmissionFormPageMode[]).map((pm) => (
                      <button
                        key={pm}
                        type="button"
                        onClick={() => updateDesign('pageMode', pm)}
                        className={cn(
                          'flex-1 rounded-[3px] text-xs font-bold cursor-pointer',
                          design.pageMode === pm ? 'bg-white text-foreground shadow-xs' : 'text-muted-foreground',
                        )}
                      >
                        {pm} {pm === '1' ? t('Page', 'पृष्ठ') : t('Pages', 'पृष्ठ')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {t('Font Style', 'फ़ॉन्ट')}
                  </p>
                  <div className="inline-flex w-full h-8 rounded-[4px] border border-border bg-slate-100 p-0.5 gap-0.5">
                    {(['sans', 'serif'] as const).map((ff) => (
                      <button
                        key={ff}
                        type="button"
                        onClick={() => updateDesign('fontFamily', ff)}
                        className={cn(
                          'flex-1 rounded-[3px] text-xs font-bold cursor-pointer capitalize',
                          design.fontFamily === ff ? 'bg-white text-foreground shadow-xs' : 'text-muted-foreground',
                        )}
                      >
                        {ff === 'sans' ? t('Modern', 'मॉडर्न') : t('Classic', 'क्लासिक')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {t('Page Margin', 'मार्जिन')}
                  </p>
                  <div className="inline-flex w-full h-8 rounded-[4px] border border-border bg-slate-100 p-0.5 gap-0.5">
                    {(['narrow', 'normal', 'wide'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => updateDesign('margin', m)}
                        className={cn(
                          'flex-1 rounded-[3px] text-[11px] font-bold cursor-pointer',
                          design.margin === m ? 'bg-white text-foreground shadow-xs' : 'text-muted-foreground',
                        )}
                      >
                        {m === 'narrow' ? t('S', 'कम') : m === 'normal' ? t('M', 'मध्य') : t('L', 'अधिक')}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Header & Text Blocks */}
              <div className="space-y-3 pt-2 border-t border-border">
                <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
                  {t('Form Heading & Text', 'शीर्षक और विवरण')}
                </p>
                <VFInput
                  label={t('Form Title', 'फ़ॉर्म शीर्षक')}
                  value={design.formTitle}
                  onChange={(e) => updateDesign('formTitle', e.target.value)}
                />
                <VFInput
                  label={t('School Subtitle / Affiliation', 'उप-शीर्षक / पता')}
                  value={design.subtitle}
                  onChange={(e) => updateDesign('subtitle', e.target.value)}
                />
                <VFTextarea
                  label={t('Instructions', 'निर्देश')}
                  value={design.instructions}
                  onChange={(e) => updateDesign('instructions', e.target.value)}
                  rows={3}
                />
                <VFTextarea
                  label={t('Parent Declaration', 'अभिभावक घोषणा')}
                  value={design.declaration}
                  onChange={(e) => updateDesign('declaration', e.target.value)}
                  rows={3}
                />
              </div>

              {/* Visibility Toggles */}
              <div className="space-y-2.5 pt-2 border-t border-border">
                <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
                  {t('Include Sections', 'शामिल खंड')}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <VFCheckbox
                    label={t('Form No. & Session Strip', 'फ़ॉर्म क्र. व सत्र पट्टी')}
                    checked={design.showFormNoStrip}
                    onChange={() => updateDesign('showFormNoStrip', !design.showFormNoStrip)}
                  />
                  <VFCheckbox
                    label={t('Instructions Box', 'निर्देश बॉक्स')}
                    checked={design.showInstructions}
                    onChange={() => updateDesign('showInstructions', !design.showInstructions)}
                  />
                  <VFCheckbox
                    label={t('Documents Checklist', 'दस्तावेज़ सूची')}
                    checked={design.showDocumentsChecklist}
                    onChange={() => updateDesign('showDocumentsChecklist', !design.showDocumentsChecklist)}
                  />
                  <VFCheckbox
                    label={t('Parent Declaration', 'अभिभावक घोषणा')}
                    checked={design.showDeclaration}
                    onChange={() => updateDesign('showDeclaration', !design.showDeclaration)}
                  />
                  <VFCheckbox
                    label={t('For Office Use Only Box', 'कार्यालय उपयोग बॉक्स')}
                    checked={design.showOfficeUseBox}
                    onChange={() => updateDesign('showOfficeUseBox', !design.showOfficeUseBox)}
                  />
                </div>
              </div>
        </div>

        {/* RIGHT COLUMN: Live Full-A4 Preview */}
        {showPreview && (
          <div className="xl:col-span-7 min-h-0 flex flex-col bg-slate-100/90 border border-slate-200 rounded-[4px] overflow-hidden">
            <div className="px-3 py-2 bg-white border-b border-border flex items-center justify-between text-[11px] text-muted-foreground shrink-0">
              <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-700">
                <FileText className="h-3.5 w-3.5 text-primary" />
                {t('Live Full A4 Preview', 'लाइव पूर्ण A4 प्रीव्यू')}
              </span>
              <span className="font-mono font-bold text-foreground">
                A4 · {design.pageMode === '1' ? '1 Page' : '2 Pages'} · {appFields.length} {t('fields', 'फ़ील्ड')}
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-4 space-y-5 flex flex-col items-center">
              {design.pageMode === '1' ? (
                <div
                  className={cn(
                    'w-full max-w-[600px] aspect-[210/297] bg-white shadow-sm border border-slate-300 p-3 flex flex-col text-slate-900 shrink-0',
                    fontClass,
                  )}
                >
                  <div className={sheetFrameClass}>
                    <div className="space-y-2">
                      {renderPreviewHeader(false)}
                      {renderPreviewMetaStrip()}
                      {renderPreviewInstructions()}
                      {PRINT_SECTION_DEFS.map((s, idx) => renderPreviewSection(s, idx + 1))}
                      {renderPreviewDocs()}
                    </div>
                    {renderPreviewBottomBlock()}
                  </div>
                </div>
              ) : (
                <>
                  {/* PAGE 1 */}
                  <div className="w-full max-w-[600px] space-y-1 shrink-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Page 1 of 2 (A4)
                    </p>
                    <div
                      className={cn(
                        'w-full aspect-[210/297] bg-white shadow-sm border border-slate-300 p-3 flex flex-col text-slate-900',
                        fontClass,
                      )}
                    >
                      <div className={sheetFrameClass}>
                        <div className="space-y-2.5">
                          {renderPreviewHeader(false)}
                          {renderPreviewMetaStrip()}
                          {renderPreviewInstructions()}
                          {PRINT_SECTION_DEFS.filter((s) => s.pageInTwo === 1).map((s) =>
                            renderPreviewSection(s, ++secIdx),
                          )}
                        </div>
                        <div className="space-y-1.5 mt-auto pt-3">
                          <p className="text-[7.5px] italic text-slate-500 text-center border-t border-dashed border-slate-300 pt-1.5">
                            Continue on Page 2 for Academic History, Address, Documents Checklist & Declaration.
                          </p>
                          <div className="flex justify-between border-t border-slate-300 pt-1 text-[7px] font-semibold text-slate-500">
                            <span>{schoolName} · {design.formTitle}</span>
                            <span>Page 1 of 2</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* PAGE 2 */}
                  <div className="w-full max-w-[600px] space-y-1 shrink-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Page 2 of 2 (A4)
                    </p>
                    <div
                      className={cn(
                        'w-full aspect-[210/297] bg-white shadow-sm border border-slate-300 p-3 flex flex-col text-slate-900',
                        fontClass,
                      )}
                    >
                      <div className={sheetFrameClass}>
                        <div className="space-y-2.5">
                          {renderPreviewHeader(true)}
                          {PRINT_SECTION_DEFS.filter((s) => s.pageInTwo === 2).map((s) =>
                            renderPreviewSection(s, ++secIdx),
                          )}
                          {renderPreviewDocs()}
                        </div>
                        {renderPreviewBottomBlock()}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
