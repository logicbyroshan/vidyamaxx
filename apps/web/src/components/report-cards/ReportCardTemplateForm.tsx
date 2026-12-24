import * as React from 'react';
import {
  VFButton,
  VFCheckbox,
  VFInput,
  VFSelect,
  VFTextarea,
} from '@vidyafloww/ui';
import { ImagePlus, Printer, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import {
  computeReportSummary,
  createDefaultReportCardTemplate,
  getReportFontCss,
  GRADING_SCALE,
  REPORT_CARD_THEMES,
  type ReportCardFontFamily,
  type ReportCardRecord,
  type ReportCardTemplateConfig,
  type ReportCardThemeId,
  renderReportCardsPrintHtml,
} from '../../lib/reportCardEngine';
import { useTranslation } from '../../hooks/useTranslation';
import { printHtmlViaIframe } from '../profile/types';

interface ReportCardTemplateFormProps {
  schoolName: string;
  activeSession: string;
  template: ReportCardTemplateConfig;
  onSaveTemplate: (next: ReportCardTemplateConfig) => void;
}

const SAMPLE_CARD: ReportCardRecord = {
  id: 'sample-rc',
  serial_number: 'RC-2026-0001',
  full_name: 'Aarav Sharma',
  admission_number: 'ADM-2026-101',
  class_label: '10',
  section_label: 'A',
  roll_number: '01',
  avatar_url: '',
  exam_name: 'Term 1 Examination',
  session: '2026-27',
  issue_date: new Date().toISOString().slice(0, 10),
  attendance_pct: 94.5,
  remarks: 'Shows strong analytical aptitude and consistent class participation.',
  stage: 'draft',
  source: 'manual',
  updated_at: new Date().toISOString(),
  subjects: [
    { id: 's1', subject_code: 'ENG', subject_name: 'English Language & Lit.', max_theory: 80, theory: 72, max_practical: 20, practical: 19 },
    { id: 's2', subject_code: 'HIN', subject_name: 'Hindi Course A', max_theory: 80, theory: 68, max_practical: 20, practical: 18 },
    { id: 's3', subject_code: 'MAT', subject_name: 'Mathematics Standard', max_theory: 80, theory: 75, max_practical: 20, practical: 20 },
    { id: 's4', subject_code: 'SCI', subject_name: 'Integrated Science', max_theory: 80, theory: 70, max_practical: 20, practical: 18 },
    { id: 's5', subject_code: 'SST', subject_name: 'Social Science', max_theory: 80, theory: 66, max_practical: 20, practical: 19 },
  ],
};

export function ReportCardTemplateForm({
  schoolName,
  activeSession,
  template,
  onSaveTemplate,
}: ReportCardTemplateFormProps) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);

  const [draft, setDraft] = React.useState<ReportCardTemplateConfig>(template);

  React.useEffect(() => {
    setDraft(template);
  }, [template]);

  const bgInputRef = React.useRef<HTMLInputElement | null>(null);
  const logoInputRef = React.useRef<HTMLInputElement | null>(null);
  const sigInputRef = React.useRef<HTMLInputElement | null>(null);

  const patch = (updates: Partial<ReportCardTemplateConfig>) =>
    setDraft((prev) => ({ ...prev, ...updates }));

  const readImageFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'background_image' | 'logo_image' | 'principal_signature_image',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      toast.error(tr('Image must be under 3 MB.', 'छवि 3 MB से कम होनी चाहिए।'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        patch({ [field]: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSave = () => {
    onSaveTemplate(draft);
    toast.success(tr('Report card template saved', 'रिपोर्ट कार्ड टेम्पलेट सेव हुआ'));
  };

  const handlePrintSample = () => {
    printHtmlViaIframe(
      renderReportCardsPrintHtml(
        [{ ...SAMPLE_CARD, session: draft.session_label || activeSession }],
        draft,
      ),
      `${draft.template_name || 'Report Card'} - Sample`,
    );
  };

  const handleReset = () => {
    setDraft(createDefaultReportCardTemplate(schoolName, activeSession));
  };

  const theme = REPORT_CARD_THEMES[draft.theme_id] ?? REPORT_CARD_THEMES.navy;
  const summary = computeReportSummary(SAMPLE_CARD.subjects);
  const hasBg = Boolean(draft.background_image);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Top Action Bar — h-8 locked */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[4px] border border-border bg-white shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-bold text-slate-900 truncate">
            {draft.template_name || tr('Report Card Template', 'रिपोर्ट कार्ड टेम्पलेट')}
          </span>
          <span className="rounded-[3px] border border-border bg-slate-50 px-2 py-0.5 text-[10px] font-mono font-semibold text-slate-600">
            A4 Portrait
          </span>
        </div>

        <div className="flex items-center gap-2">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={handleReset}
          >
            {tr('Reset', 'रीसेट')}
          </VFButton>
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            onClick={handlePrintSample}
          >
            {tr('Print Sample A4', 'नमूना A4 प्रिंट')}
          </VFButton>
          <VFButton
            size="sm"
            className="h-8 rounded-[4px] font-bold"
            leftIcon={<Save className="h-3.5 w-3.5" />}
            onClick={handleSave}
          >
            {tr('Save Template', 'टेम्पलेट सेव करें')}
          </VFButton>
        </div>
      </div>

      {/* Hidden file inputs */}
      <input ref={bgInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => readImageFile(e, 'background_image')} />
      <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => readImageFile(e, 'logo_image')} />
      <input ref={sigInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => readImageFile(e, 'principal_signature_image')} />

      {/* Form | Live A4 Preview */}
      <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-3 overflow-hidden">
        {/* LEFT: Simple Form */}
        <div className="xl:col-span-4 min-h-0 overflow-y-auto no-scrollbar rounded-[4px] border border-border bg-white p-4 space-y-3">
          {/* Upload custom letterhead / template */}
          <div className="p-3 rounded-[4px] border border-dashed border-slate-300 bg-slate-50/70 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
              {tr('Upload Marksheet Template / Letterhead', 'मार्कशीट टेम्पलेट अपलोड करें')}
            </p>
            {draft.background_image ? (
              <div className="flex items-center gap-2.5">
                <img
                  src={draft.background_image}
                  alt="Uploaded template"
                  className="h-14 w-11 rounded-[3px] border border-border object-cover shrink-0 bg-white"
                />
                <div className="flex items-center gap-1.5 flex-wrap">
                  <VFButton
                    variant="outline"
                    size="sm"
                    className="h-7 rounded-[3px] text-xs"
                    leftIcon={<ImagePlus className="h-3 w-3" />}
                    onClick={() => bgInputRef.current?.click()}
                  >
                    {tr('Replace', 'बदलें')}
                  </VFButton>
                  <VFButton
                    variant="outline"
                    size="sm"
                    className="h-7 rounded-[3px] text-xs text-destructive"
                    onClick={() => patch({ background_image: undefined })}
                  >
                    {tr('Remove', 'हटाएँ')}
                  </VFButton>
                </div>
              </div>
            ) : (
              <VFButton
                variant="outline"
                size="sm"
                className="w-full h-8 rounded-[4px] font-semibold"
                leftIcon={<ImagePlus className="h-3.5 w-3.5" />}
                onClick={() => bgInputRef.current?.click()}
              >
                {tr('Upload Template (PNG / JPG)', 'टेम्पलेट अपलोड करें (PNG / JPG)')}
              </VFButton>
            )}
          </div>

          <VFInput
            label={tr('School Name', 'विद्यालय का नाम')}
            value={draft.school_name}
            onChange={(e) => patch({ school_name: e.target.value })}
          />

          <VFInput
            label={tr('Affiliation / Subtitle', 'संबद्धता / उपशीर्षक')}
            value={draft.affiliation_text}
            onChange={(e) => patch({ affiliation_text: e.target.value })}
            placeholder="Affiliated to CBSE · School Code: 00000"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <VFInput
              label={tr('Template Name', 'टेम्पलेट नाम')}
              value={draft.template_name}
              onChange={(e) => patch({ template_name: e.target.value })}
            />
            <VFInput
              label={tr('Session', 'सत्र')}
              value={draft.session_label}
              onChange={(e) => patch({ session_label: e.target.value })}
            />
          </div>

          <VFInput
            label={tr('Report Card Heading', 'रिपोर्ट कार्ड शीर्षक')}
            value={draft.report_title}
            onChange={(e) => patch({ report_title: e.target.value })}
          />

          <div className="grid grid-cols-2 gap-2.5">
            <VFSelect
              label={tr('Color Theme', 'रंग थीम')}
              value={draft.theme_id}
              onChange={(e) => patch({ theme_id: String(e.target.value) as ReportCardThemeId })}
              options={(Object.keys(REPORT_CARD_THEMES) as ReportCardThemeId[]).map((id) => ({
                value: id,
                label: hi ? REPORT_CARD_THEMES[id].nameHi : REPORT_CARD_THEMES[id].name,
              }))}
            />
            <VFSelect
              label={tr('Font Style', 'फ़ॉन्ट')}
              value={draft.font_family}
              onChange={(e) => patch({ font_family: String(e.target.value) as ReportCardFontFamily })}
              options={[
                { value: 'mukta', label: 'Modern Mukta' },
                { value: 'georgia', label: 'Classic Georgia' },
                { value: 'serif', label: 'Times Serif' },
                { value: 'mono', label: 'Monospace' },
              ]}
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <VFButton
              variant="outline"
              size="sm"
              className="h-8 rounded-[4px]"
              leftIcon={<ImagePlus className="h-3.5 w-3.5" />}
              onClick={() => logoInputRef.current?.click()}
            >
              {draft.logo_image ? tr('Change Logo', 'लोगो बदलें') : tr('Upload Logo', 'लोगो अपलोड')}
            </VFButton>
            <VFButton
              variant="outline"
              size="sm"
              className="h-8 rounded-[4px]"
              leftIcon={<ImagePlus className="h-3.5 w-3.5" />}
              onClick={() => sigInputRef.current?.click()}
            >
              {draft.principal_signature_image
                ? tr('Change Sign', 'हस्ताक्षर बदलें')
                : tr('Principal Sign', 'प्राचार्य हस्ताक्षर')}
            </VFButton>
          </div>

          <div className="pt-2 border-t border-border space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {tr('Visible Sections', 'दिखने वाले भाग')}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <VFCheckbox
                label={tr('School Logo', 'विद्यालय लोगो')}
                checked={draft.show_logo}
                onChange={() => patch({ show_logo: !draft.show_logo })}
              />
              <VFCheckbox
                label={tr('Student Photo', 'छात्र फ़ोटो')}
                checked={draft.show_student_photo}
                onChange={() => patch({ show_student_photo: !draft.show_student_photo })}
              />
              <VFCheckbox
                label={tr('Attendance %', 'उपस्थिति %')}
                checked={draft.show_attendance}
                onChange={() => patch({ show_attendance: !draft.show_attendance })}
              />
              <VFCheckbox
                label={tr('Grading Scale', 'ग्रेडिंग स्केल')}
                checked={draft.show_grading_scale}
                onChange={() => patch({ show_grading_scale: !draft.show_grading_scale })}
              />
              <VFCheckbox
                label={tr('Class Teacher Sign', 'कक्षा शिक्षक')}
                checked={draft.show_class_teacher_sign}
                onChange={() => patch({ show_class_teacher_sign: !draft.show_class_teacher_sign })}
              />
              <VFCheckbox
                label={tr('Principal Sign', 'प्राचार्य हस्ताक्षर')}
                checked={draft.show_principal_sign}
                onChange={() => patch({ show_principal_sign: !draft.show_principal_sign })}
              />
              <VFCheckbox
                label={tr('Parent Sign', 'अभिभावक हस्ताक्षर')}
                checked={draft.show_parent_sign}
                onChange={() => patch({ show_parent_sign: !draft.show_parent_sign })}
              />
            </div>
          </div>

          <VFTextarea
            label={tr('Default Remarks', 'डिफ़ॉल्ट टिप्पणी')}
            value={draft.default_remarks}
            onChange={(e) => patch({ default_remarks: e.target.value })}
            rows={2}
            className="text-xs"
          />

          <VFInput
            label={tr('Footer Note', 'फ़ुटर नोट')}
            value={draft.footer_note}
            onChange={(e) => patch({ footer_note: e.target.value })}
          />
        </div>

        {/* RIGHT: Live A4 Portrait Preview */}
        <div className="xl:col-span-8 min-h-0 overflow-y-auto no-scrollbar rounded-[4px] border border-border bg-slate-100/80 p-4 flex justify-center items-start">
          <div
            className="w-full max-w-[680px] bg-white shadow-sm rounded-[2px] p-5 flex flex-col gap-3"
            style={{
              fontFamily: getReportFontCss(draft.font_family),
              backgroundImage: hasBg ? `url(${draft.background_image})` : undefined,
              backgroundSize: '100% 100%',
              backgroundRepeat: 'no-repeat',
              border: hasBg ? '1px solid #cbd5e1' : `2px solid ${theme.primary}`,
            }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between gap-3 pb-2.5"
              style={{ borderBottom: `2.5px solid ${theme.primary}` }}
            >
              <div className="flex items-center gap-3 min-w-0">
                {draft.show_logo &&
                  (draft.logo_image ? (
                    <img
                      src={draft.logo_image}
                      alt="School logo"
                      className="h-12 w-12 object-contain border border-border rounded-[3px] bg-white p-0.5 shrink-0"
                    />
                  ) : (
                    <div
                      className="h-11 w-11 rounded-[3px] text-white font-black text-sm flex items-center justify-center shrink-0"
                      style={{ backgroundColor: theme.primary }}
                    >
                      {(draft.school_name || 'VF').slice(0, 2).toUpperCase()}
                    </div>
                  ))}
                <div className="min-w-0">
                  <p className="text-base font-black leading-tight truncate" style={{ color: theme.primary }}>
                    {draft.school_name || 'VidyaFloww School'}
                  </p>
                  {draft.affiliation_text && (
                    <p className="text-[11px] text-slate-600 truncate">{draft.affiliation_text}</p>
                  )}
                </div>
              </div>
              <div className="text-right shrink-0">
                <span
                  className="inline-block px-2 py-0.5 rounded-[2px] text-[10px] font-black text-white tracking-wide"
                  style={{ backgroundColor: theme.accent }}
                >
                  SESSION {draft.session_label || activeSession}
                </span>
                <p className="text-[10px] font-mono text-slate-500 mt-1">{SAMPLE_CARD.serial_number}</p>
              </div>
            </div>

            {/* Title Banner */}
            <div
              className="text-center py-1.5 px-3 rounded-[2px] border text-[11px] font-black tracking-wider uppercase"
              style={{ backgroundColor: theme.tint, color: theme.primary, borderColor: `${theme.primary}33` }}
            >
              {draft.report_title} — {SAMPLE_CARD.exam_name.toUpperCase()}
            </div>

            {/* Student Box */}
            <div className="flex items-center gap-3 rounded-[2px] border border-slate-300 px-3 py-2.5 bg-white">
              <div className="flex-1 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
                <div>
                  <span className="block text-[9px] font-bold uppercase text-slate-500">Student Name</span>
                  <span className="font-bold text-slate-900">{SAMPLE_CARD.full_name}</span>
                </div>
                <div>
                  <span className="block text-[9px] font-bold uppercase text-slate-500">Admission No.</span>
                  <span className="font-mono font-semibold text-slate-800">{SAMPLE_CARD.admission_number}</span>
                </div>
                <div>
                  <span className="block text-[9px] font-bold uppercase text-slate-500">Class & Section</span>
                  <span className="font-semibold text-slate-800">
                    Class {SAMPLE_CARD.class_label} - {SAMPLE_CARD.section_label}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] font-bold uppercase text-slate-500">Roll No.</span>
                  <span className="font-mono font-semibold text-slate-800">{SAMPLE_CARD.roll_number}</span>
                </div>
              </div>
              {draft.show_student_photo && (
                <div className="h-[72px] w-[58px] rounded-[2px] border border-slate-300 bg-slate-100 flex items-center justify-center text-xs font-black text-slate-500 shrink-0">
                  AS
                </div>
              )}
            </div>

            {/* Marks Table */}
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr style={{ backgroundColor: theme.primary, color: '#fff' }}>
                  <th className="border border-slate-300 px-2 py-1.5 text-left font-bold uppercase text-[9.5px]">Subject</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center font-bold uppercase text-[9.5px]">Max Th.</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center font-bold uppercase text-[9.5px]">Theory</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center font-bold uppercase text-[9.5px]">Max Pr.</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center font-bold uppercase text-[9.5px]">Prac.</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center font-bold uppercase text-[9.5px]">Total</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center font-bold uppercase text-[9.5px]">Grade</th>
                </tr>
              </thead>
              <tbody>
                {summary.subjects.map((s, idx) => (
                  <tr key={s.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold text-slate-900">{s.subject_name}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-slate-600">{s.max_theory}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-slate-900">{s.theory}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-slate-600">{s.max_practical}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-slate-900">{s.practical}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono font-bold text-slate-900">
                      {s.obtained}/{s.max_total}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono font-bold text-emerald-700">
                      {s.grade}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ backgroundColor: theme.tint }}>
                  <td colSpan={5} className="border border-slate-300 px-2 py-1.5 font-bold text-slate-900">
                    Grand Total
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-center font-mono font-black text-slate-900">
                    {summary.total_obtained}/{summary.total_max}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-center font-mono font-black" style={{ color: theme.primary }}>
                    {summary.overall_grade}
                  </td>
                </tr>
              </tfoot>
            </table>

            {/* Summary Strip */}
            <div className="flex gap-2">
              <div className="flex-1 rounded-[2px] border border-slate-300 bg-slate-50 px-2 py-1.5 text-center">
                <p className="text-[9px] font-bold uppercase text-slate-500">Total</p>
                <p className="text-xs font-mono font-black text-slate-900">
                  {summary.total_obtained} / {summary.total_max}
                </p>
              </div>
              <div className="flex-1 rounded-[2px] border border-slate-300 bg-slate-50 px-2 py-1.5 text-center">
                <p className="text-[9px] font-bold uppercase text-slate-500">Percentage</p>
                <p className="text-xs font-mono font-black text-slate-900">{summary.percentage.toFixed(1)}%</p>
              </div>
              <div className="flex-1 rounded-[2px] border border-slate-300 bg-slate-50 px-2 py-1.5 text-center">
                <p className="text-[9px] font-bold uppercase text-slate-500">Grade</p>
                <p className="text-xs font-black" style={{ color: theme.primary }}>{summary.overall_grade}</p>
              </div>
              {draft.show_attendance && (
                <div className="flex-1 rounded-[2px] border border-slate-300 bg-slate-50 px-2 py-1.5 text-center">
                  <p className="text-[9px] font-bold uppercase text-slate-500">Attendance</p>
                  <p className="text-xs font-mono font-black text-slate-900">{SAMPLE_CARD.attendance_pct}%</p>
                </div>
              )}
              <div className="flex-1 rounded-[2px] border border-slate-300 bg-slate-50 px-2 py-1.5 text-center">
                <p className="text-[9px] font-bold uppercase text-slate-500">Result</p>
                <p className="text-xs font-black text-emerald-700">{summary.result}</p>
              </div>
            </div>

            {/* Remarks */}
            <div className="rounded-[2px] border border-slate-300 px-3 py-2 text-[11px] text-slate-800 bg-white">
              <strong>Remarks:</strong> {draft.default_remarks || SAMPLE_CARD.remarks}
            </div>

            {/* Grading Scale */}
            {draft.show_grading_scale && (
              <div className="rounded-[2px] border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-600 mb-1">Grading Scale</p>
                <div className="grid grid-cols-4 gap-x-3 gap-y-0.5 text-[10px] text-slate-700">
                  {GRADING_SCALE.map((g) => (
                    <span key={g.grade}>
                      <strong>{g.grade}</strong>: {g.range}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Signatures */}
            <div className="grid grid-cols-3 gap-6 pt-8 items-end">
              <div className="text-center">
                {draft.show_class_teacher_sign && (
                  <>
                    <div className="border-t border-slate-500 mb-1" />
                    <span className="text-[10px] font-bold uppercase text-slate-700">Class Teacher</span>
                  </>
                )}
              </div>
              <div className="text-center">
                {draft.show_parent_sign && (
                  <>
                    <div className="border-t border-slate-500 mb-1" />
                    <span className="text-[10px] font-bold uppercase text-slate-700">Parent / Guardian</span>
                  </>
                )}
              </div>
              <div className="text-center">
                {draft.show_principal_sign && (
                  <>
                    {draft.principal_signature_image && (
                      <img
                        src={draft.principal_signature_image}
                        alt="Principal Signature"
                        className="h-8 mx-auto mb-1 object-contain"
                      />
                    )}
                    <div className="border-t border-slate-500 mb-1" />
                    <span className="text-[10px] font-bold uppercase text-slate-700">Principal</span>
                  </>
                )}
              </div>
            </div>

            {draft.footer_note && (
              <p className="text-[9.5px] text-center text-slate-500 border-t border-slate-200 pt-2">
                {draft.footer_note}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
