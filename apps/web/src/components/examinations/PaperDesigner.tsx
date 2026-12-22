import * as React from 'react';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFInput,
  VFSelect,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import { escapeHtml } from '@vidyafloww/utils';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  FileText,
  ImagePlus,
  Plus,
  Printer,
  Save,
  Trash2,
} from 'lucide-react';
import { useGlobalStore } from '../../stores/globalStore';
import { useTranslation } from '../../hooks/useTranslation';
import { DiagramLibraryDrawer } from './DiagramLibraryDrawer';

type PaperTemplate = 'board' | 'unit-test' | 'worksheet';

interface PaperQuestion {
  id: string;
  section: string;
  prompt: string;
  marks: number;
  choices: string[];
  answerLines: number;
  imageUrl?: string;
  imageCaption?: string;
  imageWidthPct?: number;
}

interface SavedPaperDraft {
  template: PaperTemplate;
  title: string;
  classNameLabel: string;
  subject: string;
  timeAllowed: string;
  examDate: string;
  instructions: string;
  questions: PaperQuestion[];
}

const DRAFT_STORAGE_KEY = 'vidyafloww-exam-paper-draft';

const TEMPLATES: Array<{ id: PaperTemplate; name: string; desc: string }> = [
  { id: 'board', name: 'Board / Term Exam', desc: 'Formal letterhead, sections & roll no. box' },
  { id: 'unit-test', name: 'Unit / Class Test', desc: 'Compact single-page test with name line' },
  { id: 'worksheet', name: 'Worksheet / MCQ', desc: 'Clean structured options & answer blanks' },
];

const DEFAULT_DRAFT: SavedPaperDraft = {
  template: 'board',
  title: 'Term 1 Examination',
  classNameLabel: 'Class 10 - A',
  subject: 'Mathematics',
  timeAllowed: '3 Hours',
  examDate: new Date().toISOString().slice(0, 10),
  instructions:
    '1. All questions are compulsory.\n2. Marks are indicated against each question.\n3. Draw neat labeled diagrams wherever required.',
  questions: [
    {
      id: 'q-1',
      section: 'Section A — Objective',
      prompt: 'Find the roots of the quadratic equation x² - 5x + 6 = 0.',
      marks: 1,
      choices: ['2, 3', '-2, -3', '1, 6', '-1, -6'],
      answerLines: 0,
    },
    {
      id: 'q-2',
      section: 'Section B — Short Answer',
      prompt: 'In the given right triangle ABC right-angled at B, find sin θ and cos θ.',
      marks: 3,
      choices: [],
      answerLines: 3,
    },
  ],
};

function loadDraft(): SavedPaperDraft {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return DEFAULT_DRAFT;
    const parsed = JSON.parse(raw) as Partial<SavedPaperDraft>;
    if (!Array.isArray(parsed.questions)) return DEFAULT_DRAFT;
    return { ...DEFAULT_DRAFT, ...parsed };
  } catch {
    return DEFAULT_DRAFT;
  }
}

export function PaperDesigner() {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const { schoolProfile, addNotification } = useGlobalStore();

  const [draft, setDraft] = React.useState<SavedPaperDraft>(loadDraft);
  const [showPreview, setShowPreview] = React.useState(true);
  const [diagramTargetId, setDiagramTargetId] = React.useState<string | null>(null);

  const totalMarks = React.useMemo(
    () => draft.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0),
    [draft.questions],
  );

  const updateField = <K extends keyof SavedPaperDraft>(key: K, value: SavedPaperDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const updateQuestion = (id: string, patch: Partial<PaperQuestion>) => {
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
    }));
  };

  const addQuestion = (isMcq = false) => {
    const lastSection = draft.questions[draft.questions.length - 1]?.section || 'Section A';
    setDraft((prev) => ({
      ...prev,
      questions: [
        ...prev.questions,
        {
          id: `q-${Date.now()}`,
          section: lastSection,
          prompt: '',
          marks: isMcq ? 1 : 3,
          choices: isMcq ? ['', '', '', ''] : [],
          answerLines: isMcq ? 0 : 2,
        },
      ],
    }));
  };

  const moveQuestion = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= draft.questions.length) return;
    setDraft((prev) => {
      const copy = [...prev.questions];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return { ...prev, questions: copy };
    });
  };

  const removeQuestion = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.id !== id),
    }));
  };

  const saveDraft = () => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
      addNotification({
        title: t('Paper Draft Saved', 'पेपर ड्राफ्ट सहेजा गया'),
        description: `${draft.title} (${totalMarks} marks)`,
        type: 'success',
      });
    } catch {
      addNotification({
        title: t('Save Failed', 'सहेजने में विफल'),
        description: t('Browser storage is unavailable.', 'ब्राउज़र स्टोरेज उपलब्ध नहीं है।'),
        type: 'error',
      });
    }
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'noopener,noreferrer');
    if (!win) return;

    let currentSec = '';
    const bodyHtml = draft.questions
      .map((q, idx) => {
        const secHtml =
          draft.template !== 'unit-test' && q.section && q.section !== currentSec
            ? ((currentSec = q.section),
              `<h3 style="margin:18px 0 10px;padding-bottom:3px;border-bottom:1px solid #999;font-size:13px;text-transform:uppercase;letter-spacing:.5px;">${escapeHtml(q.section)}</h3>`)
            : '';
        const imgHtml = q.imageUrl
          ? `<div style="margin:8px 0;text-align:center;">
              <img src="${escapeHtml(q.imageUrl)}" alt="${escapeHtml(q.imageCaption || '')}" style="max-width:${q.imageWidthPct || 45}%;max-height:200px;object-fit:contain;" />
              ${q.imageCaption ? `<div style="font-size:11px;color:#555;margin-top:2px;">Fig: ${escapeHtml(q.imageCaption)}</div>` : ''}
            </div>`
          : '';
        const choicesHtml = q.choices.length
          ? `<ol type="a" style="margin:6px 0 0 22px;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:4px 16px;font-size:13px;">
              ${q.choices.map((c) => `<li>${escapeHtml(c || '______')}</li>`).join('')}
            </ol>`
          : '';
        const linesHtml =
          draft.template !== 'board' && q.answerLines > 0
            ? Array.from({ length: q.answerLines })
                .map(() => `<div style="border-bottom:1px dotted #999;height:20px;"></div>`)
                .join('')
            : '';
        return `${secHtml}
          <div style="margin-bottom:14px;page-break-inside:avoid;">
            <div style="display:flex;justify-content:space-between;gap:12px;font-size:13.5px;line-height:1.5;">
              <div><strong>Q${idx + 1}.</strong> ${escapeHtml(q.prompt || '(Question text)')}</div>
              <strong style="white-space:nowrap;">[${q.marks}]</strong>
            </div>
            ${imgHtml}
            ${choicesHtml}
            ${linesHtml}
          </div>`;
      })
      .join('');

    const headerHtml =
      draft.template === 'unit-test'
        ? `<div style="border:1.5px solid #111;padding:10px 14px;margin-bottom:14px;">
            <div style="display:flex;justify-content:space-between;align-items:baseline;">
              <strong style="font-size:16px;">${escapeHtml(schoolProfile.name || 'VidyaFloww Academy')} — ${escapeHtml(draft.title)}</strong>
              <span style="font-size:12px;font-weight:700;">Max Marks: ${totalMarks}</span>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:12px;margin-top:6px;">
              <span>Class: <strong>${escapeHtml(draft.classNameLabel)}</strong></span>
              <span>Subject: <strong>${escapeHtml(draft.subject)}</strong></span>
              <span>Time: <strong>${escapeHtml(draft.timeAllowed)}</strong></span>
              <span>Date: <strong>${escapeHtml(draft.examDate)}</strong></span>
            </div>
            <div style="font-size:12px;margin-top:8px;padding-top:6px;border-top:1px dashed #666;">
              Name: _________________________ &nbsp;&nbsp; Roll No.: _________
            </div>
          </div>`
        : `<div style="text-align:center;border-bottom:2px solid #111;padding-bottom:10px;margin-bottom:12px;">
            <div style="font-size:20px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;">${escapeHtml(schoolProfile.name || 'VidyaFloww Academy')}</div>
            <div style="font-size:15px;font-weight:700;margin-top:4px;">${escapeHtml(draft.title)}</div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:600;margin-bottom:10px;">
            <span>Class: ${escapeHtml(draft.classNameLabel)}</span>
            <span>Subject: ${escapeHtml(draft.subject)}</span>
            <span>Time: ${escapeHtml(draft.timeAllowed)}</span>
            <span>Max Marks: ${totalMarks}</span>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:10px;">
            <span>Date: ${escapeHtml(draft.examDate)}</span>
            <span>Roll No.: _____________</span>
          </div>
          ${
            draft.instructions.trim()
              ? `<div style="border:1px solid #888;padding:8px 12px;font-size:11.5px;white-space:pre-wrap;margin-bottom:14px;"><strong>General Instructions:</strong>\n${escapeHtml(draft.instructions)}</div>`
              : ''
          }`;

    win.document.write(`<!DOCTYPE html>
      <html>
        <head>
          <title>${escapeHtml(draft.title)}</title>
          <style>
            @page { size: A4; margin: 16mm; }
            body { font-family: "Times New Roman", Georgia, serif; color: #111; max-width: 780px; margin: 0 auto; }
          </style>
        </head>
        <body>
          ${headerHtml}
          ${bodyHtml}
          <script>window.onload = function(){ window.print(); };</script>
        </body>
      </html>`);
    win.document.close();
  };

  // Group preview section headings smoothly
  let previewSection = '';

  return (
    <div className="space-y-3">
      {/* Compact Template & Actions Strip */}
      <VFCard bodyClassName="p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          {TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => updateField('template', tpl.id)}
              className={cn(
                'px-3 py-1.5 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
                draft.template === tpl.id
                  ? 'bg-primary text-white border-primary shadow-xs'
                  : 'bg-white text-foreground border-border hover:bg-slate-50',
              )}
              title={tpl.desc}
            >
              {tpl.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <VFBadge variant="outline" className="font-mono text-xs px-2.5 py-1">
            {draft.questions.length} Q · {totalMarks} {t('Marks', 'अंक')}
          </VFBadge>
          <VFButton
            size="sm"
            variant="outline"
            leftIcon={<Eye className="h-3.5 w-3.5" />}
            onClick={() => setShowPreview((v) => !v)}
          >
            {showPreview ? t('Hide Preview', 'प्रीव्यू छुपाएँ') : t('Preview', 'प्रीव्यू')}
          </VFButton>
          <VFButton
            size="sm"
            variant="outline"
            leftIcon={<Save className="h-3.5 w-3.5" />}
            onClick={saveDraft}
          >
            {t('Save Draft', 'सहेजें')}
          </VFButton>
          <VFButton
            size="sm"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            disabled={draft.questions.length === 0}
            onClick={handlePrint}
          >
            {t('Print / PDF', 'प्रिंट / PDF')}
          </VFButton>
        </div>
      </VFCard>

      {/* Main Split Workspace: Editor | Live A4 Preview */}
      <div className={cn('grid gap-3', showPreview ? 'grid-cols-1 xl:grid-cols-12' : 'grid-cols-1')}>
        {/* Left: Paper Editor */}
        <div className={cn('space-y-3 min-w-0', showPreview && 'xl:col-span-7')}>
          {/* Paper Header Fields */}
          <VFCard bodyClassName="p-3 space-y-2.5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <VFInput
                label={t('Paper Title', 'पेपर शीर्षक')}
                value={draft.title}
                onChange={(e) => updateField('title', e.target.value)}
              />
              <VFInput
                label={t('Class / Section', 'कक्षा / वर्ग')}
                value={draft.classNameLabel}
                onChange={(e) => updateField('classNameLabel', e.target.value)}
              />
              <VFInput
                label={t('Subject', 'विषय')}
                value={draft.subject}
                onChange={(e) => updateField('subject', e.target.value)}
              />
              <VFInput
                label={t('Time Allowed', 'समय')}
                value={draft.timeAllowed}
                onChange={(e) => updateField('timeAllowed', e.target.value)}
              />
            </div>
            {draft.template !== 'unit-test' && (
              <VFTextarea
                label={t('General Instructions', 'सामान्य निर्देश')}
                rows={2}
                value={draft.instructions}
                onChange={(e) => updateField('instructions', e.target.value)}
              />
            )}
          </VFCard>

          {/* Questions List */}
          <div className="space-y-2.5">
            {draft.questions.map((q, idx) => (
              <VFCard key={q.id} bodyClassName="p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                    <span className="font-mono text-xs font-black px-2 py-0.5 rounded-[3px] bg-slate-100 border border-border">
                      Q{idx + 1}
                    </span>
                    <input
                      type="text"
                      value={q.section}
                      onChange={(e) => updateQuestion(q.id, { section: e.target.value })}
                      placeholder="Section name"
                      className="h-7 px-2 rounded-[4px] border border-border text-xs font-semibold bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-primary w-48"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-muted-foreground">Marks:</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={q.marks}
                      onChange={(e) => updateQuestion(q.id, { marks: Math.max(1, Number(e.target.value) || 1) })}
                      className="h-7 w-14 px-2 rounded-[4px] border border-border font-mono text-xs font-bold text-center"
                    />
                    <button
                      type="button"
                      onClick={() => moveQuestion(idx, -1)}
                      disabled={idx === 0}
                      className="h-7 w-7 rounded-[4px] border border-border hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                      title="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveQuestion(idx, 1)}
                      disabled={idx === draft.questions.length - 1}
                      className="h-7 w-7 rounded-[4px] border border-border hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                      title="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeQuestion(q.id)}
                      className="h-7 w-7 rounded-[4px] border border-rose-200 text-rose-700 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                      title="Remove question"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <VFTextarea
                  rows={2}
                  value={q.prompt}
                  onChange={(e) => updateQuestion(q.id, { prompt: e.target.value })}
                  placeholder={t('Write your question here…', 'यहाँ प्रश्न लिखें…')}
                />

                {/* MCQ Options if enabled */}
                {q.choices.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.choices.map((c, cIdx) => (
                      <input
                        key={cIdx}
                        type="text"
                        value={c}
                        onChange={(e) => {
                          const nextChoices = [...q.choices];
                          nextChoices[cIdx] = e.target.value;
                          updateQuestion(q.id, { choices: nextChoices });
                        }}
                        placeholder={`Option (${String.fromCharCode(97 + cIdx)})`}
                        className="h-8 px-2.5 rounded-[4px] border border-border text-xs bg-white focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                    ))}
                  </div>
                )}

                {/* Attached Diagram */}
                {q.imageUrl && (
                  <div className="flex items-center gap-3 p-2 rounded-[4px] border border-border bg-slate-50">
                    <img src={q.imageUrl} alt={q.imageCaption || 'Diagram'} className="h-16 w-24 object-contain bg-white border border-border/60 rounded-[3px] p-0.5 shrink-0" />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <input
                        type="text"
                        value={q.imageCaption || ''}
                        onChange={(e) => updateQuestion(q.id, { imageCaption: e.target.value })}
                        placeholder="Diagram caption"
                        className="h-7 w-full px-2 rounded-[4px] border border-border text-xs bg-white"
                      />
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        <span>Size:</span>
                        <VFSelect
                          size="sm"
                          wrapperClassName="w-24"
                          value={String(q.imageWidthPct || 45)}
                          onChange={(e) => updateQuestion(q.id, { imageWidthPct: Number(e.target.value) })}
                          options={[
                            { label: 'Small', value: '30' },
                            { label: 'Medium', value: '45' },
                            { label: 'Large', value: '70' },
                          ]}
                        />
                        <button
                          type="button"
                          onClick={() => updateQuestion(q.id, { imageUrl: undefined, imageCaption: undefined })}
                          className="text-rose-700 hover:underline font-semibold ml-auto cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Question Toolbar */}
                <div className="flex items-center gap-2 flex-wrap pt-1">
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="h-7 px-2.5 text-xs"
                    leftIcon={<ImagePlus className="h-3.5 w-3.5 text-primary" />}
                    onClick={() => setDiagramTargetId(q.id)}
                  >
                    {q.imageUrl ? t('Change Diagram', 'डायग्राम बदलें') : t('Add Diagram / Image', 'डायग्राम / चित्र जोड़ें')}
                  </VFButton>
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="h-7 px-2.5 text-xs"
                    onClick={() =>
                      updateQuestion(q.id, {
                        choices: q.choices.length > 0 ? [] : ['', '', '', ''],
                      })
                    }
                  >
                    {q.choices.length > 0 ? t('Switch to Written', 'लिखित प्रश्न') : t('Add MCQ Options', 'MCQ विकल्प')}
                  </VFButton>
                </div>
              </VFCard>
            ))}

            {/* Add Question Bar */}
            <div className="flex items-center gap-2">
              <VFButton
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => addQuestion(false)}
              >
                {t('Add Question', 'प्रश्न जोड़ें')}
              </VFButton>
              <VFButton
                size="sm"
                variant="outline"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => addQuestion(true)}
              >
                {t('Add MCQ', 'MCQ जोड़ें')}
              </VFButton>
            </div>
          </div>
        </div>

        {/* Right: Live A4 Printable Preview */}
        {showPreview && (
          <div className="xl:col-span-5 min-w-0">
            <div className="sticky top-0 bg-white border border-border rounded-[4px] shadow-xs p-5 space-y-3 text-slate-900 font-serif max-h-[calc(100vh-190px)] overflow-y-auto no-scrollbar">
              <div className="flex items-center justify-between text-[11px] font-sans text-muted-foreground pb-2 border-b border-border/60">
                <span className="flex items-center gap-1 font-semibold uppercase tracking-wider">
                  <FileText className="h-3.5 w-3.5" />
                  A4 Live Preview ({TEMPLATES.find((tpl) => tpl.id === draft.template)?.name})
                </span>
                <span className="font-mono font-bold text-foreground">{totalMarks} marks</span>
              </div>

              {/* Header */}
              {draft.template === 'unit-test' ? (
                <div className="border border-slate-900 p-2.5 text-xs space-y-1">
                  <div className="flex justify-between gap-2 font-bold text-sm">
                    <span>{schoolProfile.name || 'VidyaFloww Academy'} — {draft.title}</span>
                    <span className="shrink-0">{totalMarks}m</span>
                  </div>
                  <div className="flex justify-between flex-wrap gap-2 text-[11px]">
                    <span>{draft.classNameLabel}</span>
                    <span>{draft.subject}</span>
                    <span>{draft.timeAllowed}</span>
                    <span>{draft.examDate}</span>
                  </div>
                  <div className="pt-1 border-t border-dashed border-slate-400 text-[11px]">
                    Name: ___________________ &nbsp; Roll: _____
                  </div>
                </div>
              ) : (
                <div className="space-y-2 border-b-2 border-slate-900 pb-2">
                  <div className="text-center">
                    <p className="text-sm font-black uppercase tracking-wide">
                      {schoolProfile.name || 'VidyaFloww Academy'}
                    </p>
                    <p className="text-xs font-bold mt-0.5">{draft.title}</p>
                  </div>
                  <div className="flex justify-between text-[11px] font-semibold">
                    <span>Class: {draft.classNameLabel}</span>
                    <span>{draft.subject}</span>
                    <span>Time: {draft.timeAllowed}</span>
                    <span>Marks: {totalMarks}</span>
                  </div>
                </div>
              )}

              {draft.template !== 'unit-test' && draft.instructions.trim() && (
                <div className="border border-slate-300 p-2 text-[11px] whitespace-pre-wrap leading-relaxed">
                  <strong>Instructions:</strong> {draft.instructions}
                </div>
              )}

              {/* Preview Questions */}
              <div className="space-y-3 pt-1">
                {draft.questions.map((q, idx) => {
                  const showSec =
                    draft.template !== 'unit-test' && q.section && q.section !== previewSection;
                  if (showSec) previewSection = q.section;
                  return (
                    <div key={q.id} className="space-y-1.5 text-xs">
                      {showSec && (
                        <p className="font-sans font-bold uppercase tracking-wider text-[11px] border-b border-slate-300 pb-0.5 pt-1">
                          {q.section}
                        </p>
                      )}
                      <div className="flex justify-between gap-2 leading-relaxed">
                        <span>
                          <strong>Q{idx + 1}.</strong> {q.prompt || '(Question text)'}
                        </span>
                        <strong className="shrink-0">[{q.marks}]</strong>
                      </div>
                      {q.imageUrl && (
                        <div className="text-center py-1">
                          <img
                            src={q.imageUrl}
                            alt={q.imageCaption || 'Diagram'}
                            style={{ maxWidth: `${q.imageWidthPct || 45}%` }}
                            className="inline-block max-h-36 object-contain"
                          />
                          {q.imageCaption && (
                            <p className="text-[10px] text-slate-600 font-sans mt-0.5">
                              Fig: {q.imageCaption}
                            </p>
                          )}
                        </div>
                      )}
                      {q.choices.length > 0 && (
                        <ol className="list-[lower-alpha] pl-5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
                          {q.choices.map((c, i) => (
                            <li key={i}>{c || '______'}</li>
                          ))}
                        </ol>
                      )}
                      {draft.template !== 'board' && q.answerLines > 0 && (
                        <div className="space-y-3 pt-1">
                          {Array.from({ length: q.answerLines }).map((_, li) => (
                            <div key={li} className="border-b border-dotted border-slate-400" />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      <DiagramLibraryDrawer
        isOpen={Boolean(diagramTargetId)}
        onClose={() => setDiagramTargetId(null)}
        onInsert={(dataUrl, caption) => {
          if (diagramTargetId) {
            updateQuestion(diagramTargetId, {
              imageUrl: dataUrl,
              imageCaption: caption,
              imageWidthPct: 45,
            });
          }
        }}
      />
    </div>
  );
}
