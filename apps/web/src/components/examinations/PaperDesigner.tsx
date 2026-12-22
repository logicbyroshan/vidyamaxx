import * as React from 'react';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFDatePicker,
  VFEmptyState,
  VFInput,
  VFSelect,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import { escapeHtml } from '@vidyafloww/utils';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  FileText,
  ImagePlus,
  ListOrdered,
  Printer,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useGlobalStore } from '../../stores/globalStore';
import { useTranslation } from '../../hooks/useTranslation';
import { DiagramLibraryDrawer } from './DiagramLibraryDrawer';

type DesignerStep = 1 | 2 | 3;

interface PaperQuestion {
  id: string;
  section: string;
  prompt: string;
  marks: number;
  imageUrl?: string;
  imageCaption?: string;
  imageWidthPct?: number;
}

interface PaperFormatOptions {
  fontSize: 'compact' | 'standard' | 'large';
  spacing: 'tight' | 'normal' | 'spacious';
  showRollNo: boolean;
  showInstructions: boolean;
  showSections: boolean;
}

interface SavedPaperDraft {
  title: string;
  classNameLabel: string;
  subject: string;
  timeAllowed: string;
  examDate: string;
  instructions: string;
  questions: PaperQuestion[];
  format: PaperFormatOptions;
}

const DRAFT_STORAGE_KEY = 'vidyafloww-exam-paper-draft';

const DEFAULT_INSTRUCTIONS =
  '1. All questions are compulsory.\n2. Marks are indicated against each question.\n3. Draw neat labeled diagrams wherever required.';

const DEFAULT_FORMAT: PaperFormatOptions = {
  fontSize: 'standard',
  spacing: 'normal',
  showRollNo: true,
  showInstructions: true,
  showSections: true,
};

const DEFAULT_DRAFT: SavedPaperDraft = {
  title: 'Term 1 Examination',
  classNameLabel: 'Class 10 - A',
  subject: 'Mathematics',
  timeAllowed: '3 Hours',
  examDate: new Date().toISOString().slice(0, 10),
  instructions: DEFAULT_INSTRUCTIONS,
  format: DEFAULT_FORMAT,
  questions: [
    {
      id: 'q-1',
      section: 'Section A',
      prompt: 'State and prove the Basic Proportionality Theorem.',
      marks: 5,
    },
    {
      id: 'q-2',
      section: 'Section B',
      prompt: 'In the given right triangle ABC right-angled at B, find sin θ and cos θ.',
      marks: 3,
    },
  ],
};

function loadDraft(): SavedPaperDraft {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return DEFAULT_DRAFT;
    const parsed = JSON.parse(raw) as Partial<SavedPaperDraft>;
    const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : DEFAULT_DRAFT.questions;
    const questions: PaperQuestion[] = rawQuestions.map((q, idx) => ({
      id: q.id || `q-${idx + 1}`,
      section: q.section || 'Section A',
      prompt: q.prompt || '',
      marks: Math.max(1, Number(q.marks) || 1),
      imageUrl: q.imageUrl,
      imageCaption: q.imageCaption,
      imageWidthPct: q.imageWidthPct,
    }));
    return {
      title: parsed.title || DEFAULT_DRAFT.title,
      classNameLabel: parsed.classNameLabel || DEFAULT_DRAFT.classNameLabel,
      subject: parsed.subject || DEFAULT_DRAFT.subject,
      timeAllowed: parsed.timeAllowed || DEFAULT_DRAFT.timeAllowed,
      examDate: parsed.examDate || DEFAULT_DRAFT.examDate,
      instructions: typeof parsed.instructions === 'string' ? parsed.instructions : DEFAULT_INSTRUCTIONS,
      questions,
      format: {
        ...DEFAULT_FORMAT,
        ...(parsed.format || {}),
      },
    };
  } catch {
    return DEFAULT_DRAFT;
  }
}

export function PaperDesigner() {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const { schoolProfile, addNotification } = useGlobalStore();

  const [step, setStep] = React.useState<DesignerStep>(1);
  const [draft, setDraft] = React.useState<SavedPaperDraft>(loadDraft);
  const [diagramTargetId, setDiagramTargetId] = React.useState<string | null>(null);

  const totalMarks = React.useMemo(
    () => draft.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0),
    [draft.questions],
  );

  const updateField = <K extends keyof SavedPaperDraft>(key: K, value: SavedPaperDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const updateFormat = <K extends keyof PaperFormatOptions>(key: K, value: PaperFormatOptions[K]) => {
    setDraft((prev) => ({
      ...prev,
      format: { ...prev.format, [key]: value },
    }));
  };

  const updateQuestion = (id: string, patch: Partial<PaperQuestion>) => {
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
    }));
  };

  const addQuestion = () => {
    const lastSection = draft.questions[draft.questions.length - 1]?.section || 'Section A';
    setDraft((prev) => ({
      ...prev,
      questions: [
        ...prev.questions,
        {
          id: `q-${Date.now()}`,
          section: lastSection,
          prompt: '',
          marks: 3,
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
        description: `${draft.title} (${totalMarks} ${t('marks', 'अंक')})`,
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

  const fontPx =
    draft.format.fontSize === 'compact' ? 12 : draft.format.fontSize === 'large' ? 15 : 13.5;
  const questionGapPx =
    draft.format.spacing === 'tight' ? 10 : draft.format.spacing === 'spacious' ? 22 : 15;

  const handlePrint = () => {
    const win = window.open('', '_blank', 'noopener,noreferrer');
    if (!win) return;

    let currentSec = '';
    const bodyHtml = draft.questions
      .map((q, idx) => {
        const secHtml =
          draft.format.showSections && q.section && q.section !== currentSec
            ? ((currentSec = q.section),
              `<h3 style="margin:18px 0 10px;padding-bottom:3px;border-bottom:1px solid #888;font-size:${fontPx - 0.5}px;text-transform:uppercase;letter-spacing:.5px;">${escapeHtml(q.section)}</h3>`)
            : '';
        const imgHtml = q.imageUrl
          ? `<div style="margin:8px 0;text-align:center;">
              <img src="${escapeHtml(q.imageUrl)}" alt="${escapeHtml(q.imageCaption || '')}" style="max-width:${q.imageWidthPct || 45}%;max-height:200px;object-fit:contain;" />
              ${q.imageCaption ? `<div style="font-size:11px;color:#555;margin-top:2px;">Fig: ${escapeHtml(q.imageCaption)}</div>` : ''}
            </div>`
          : '';
        return `${secHtml}
          <div style="margin-bottom:${questionGapPx}px;page-break-inside:avoid;">
            <div style="display:flex;justify-content:space-between;gap:12px;font-size:${fontPx}px;line-height:1.5;">
              <div><strong>Q${idx + 1}.</strong> ${escapeHtml(q.prompt || '(Question text)')}</div>
              <strong style="white-space:nowrap;">[${q.marks}]</strong>
            </div>
            ${imgHtml}
          </div>`;
      })
      .join('');

    const headerHtml = `<div style="text-align:center;border-bottom:2px solid #111;padding-bottom:10px;margin-bottom:12px;">
        <div style="font-size:20px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;">${escapeHtml(schoolProfile.name || 'VidyaFloww Academy')}</div>
        <div style="font-size:15px;font-weight:700;margin-top:4px;">${escapeHtml(draft.title)}</div>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:600;margin-bottom:8px;">
        <span>Class: ${escapeHtml(draft.classNameLabel)}</span>
        <span>Subject: ${escapeHtml(draft.subject)}</span>
        <span>Time: ${escapeHtml(draft.timeAllowed)}</span>
        <span>Max Marks: ${totalMarks}</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:10px;">
        <span>Date: ${escapeHtml(draft.examDate)}</span>
        ${draft.format.showRollNo ? '<span>Roll No.: _____________</span>' : ''}
      </div>
      ${
        draft.format.showInstructions && draft.instructions.trim()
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

  const steps: Array<{ id: DesignerStep; label: string; icon: React.ReactNode }> = [
    { id: 1, label: t('1. Paper Details', '1. पेपर विवरण'), icon: <FileText className="h-3.5 w-3.5" /> },
    { id: 2, label: t('2. Add Questions', '2. प्रश्न जोड़ें'), icon: <ListOrdered className="h-3.5 w-3.5" /> },
    { id: 3, label: t('3. Format & Print', '3. फ़ॉर्मेट और प्रिंट'), icon: <Printer className="h-3.5 w-3.5" /> },
  ];

  let previewSection = '';

  return (
    <div className="space-y-3">
      {/* ── Step-by-Step Progress Bar ── */}
      <VFCard bodyClassName="p-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          {steps.map((s) => {
            const isActive = step === s.id;
            const isDone = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={cn(
                  'px-3 py-1.5 rounded-[4px] border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer',
                  isActive
                    ? 'bg-primary text-white border-primary shadow-xs'
                    : isDone
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-white text-muted-foreground border-border hover:text-foreground hover:bg-slate-50',
                )}
              >
                {isDone ? <Check className="h-3.5 w-3.5" /> : s.icon}
                {s.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <VFBadge variant="outline" className="font-mono text-xs px-2.5 py-1">
            {draft.questions.length} Q · {totalMarks} {t('Marks', 'अंक')}
          </VFBadge>
          <VFButton
            size="sm"
            variant="outline"
            leftIcon={<Save className="h-3.5 w-3.5" />}
            onClick={saveDraft}
          >
            {t('Save Draft', 'ड्राफ्ट सहेजें')}
          </VFButton>
        </div>
      </VFCard>

      {/* ── STEP 1: Paper Details ── */}
      {step === 1 && (
        <VFCard bodyClassName="p-4 space-y-4 max-w-4xl">
          <div className="pb-2 border-b border-border/70">
            <h3 className="text-sm font-bold text-foreground">
              {t('Step 1 — Exam Paper Details', 'चरण 1 — परीक्षा पेपर विवरण')}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t(
                'Enter the heading details that will print at the top of your exam paper.',
                'वे शीर्षक विवरण भरें जो आपके परीक्षा पेपर के ऊपर प्रिंट होंगे।',
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <VFInput
              label={t('Exam Paper Title *', 'परीक्षा पेपर शीर्षक *')}
              value={draft.title}
              onChange={(e) => updateField('title', e.target.value)}
              placeholder="e.g. Term 1 Examination"
            />
            <VFInput
              label={t('Class / Section *', 'कक्षा / वर्ग *')}
              value={draft.classNameLabel}
              onChange={(e) => updateField('classNameLabel', e.target.value)}
              placeholder="e.g. Class 10 - A"
            />
            <VFInput
              label={t('Subject *', 'विषय *')}
              value={draft.subject}
              onChange={(e) => updateField('subject', e.target.value)}
              placeholder="e.g. Mathematics"
            />
            <VFInput
              label={t('Time Allowed', 'कुल समय')}
              value={draft.timeAllowed}
              onChange={(e) => updateField('timeAllowed', e.target.value)}
              placeholder="e.g. 3 Hours"
            />
            <div className="space-y-1">
              <label className="text-xs font-bold text-foreground">
                {t('Exam Date', 'परीक्षा तिथि')}
              </label>
              <VFDatePicker
                size="sm"
                placeholder={t('Select date', 'तिथि चुनें')}
                value={draft.examDate}
                onChange={(e) => updateField('examDate', e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-foreground">
                {t('School Name (Auto)', 'विद्यालय का नाम (ऑटो)')}
              </label>
              <div className="h-9 px-3 rounded-[4px] border border-border bg-slate-50 flex items-center text-xs font-semibold text-foreground truncate">
                {schoolProfile.name || 'VidyaFloww Academy'}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-foreground">
                {t('General Instructions', 'सामान्य निर्देश')}
              </label>
              <button
                type="button"
                onClick={() => updateField('instructions', DEFAULT_INSTRUCTIONS)}
                className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
              >
                {t('Reset Default', 'डिफ़ॉल्ट रखें')}
              </button>
            </div>
            <VFTextarea
              rows={3}
              value={draft.instructions}
              onChange={(e) => updateField('instructions', e.target.value)}
              placeholder={t('Write instructions printed below the header...', 'हेडर के नीचे छपने वाले निर्देश लिखें...')}
            />
          </div>

          <div className="flex items-center justify-end pt-3 border-t border-border/70">
            <VFButton
              size="sm"
              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
              onClick={() => setStep(2)}
            >
              {t('Next: Add Questions', 'अगला: प्रश्न जोड़ें')}
            </VFButton>
          </div>
        </VFCard>
      )}

      {/* ── STEP 2: Add Questions ── */}
      {step === 2 && (
        <div className="space-y-3 max-w-4xl">
          <div className="flex items-center justify-between gap-2 flex-wrap bg-white border border-border rounded-[4px] px-3.5 py-2.5">
            <div>
              <h3 className="text-sm font-bold text-foreground">
                {t('Step 2 — Add Questions & Diagrams', 'चरण 2 — प्रश्न और डायग्राम जोड़ें')}
              </h3>
              <p className="text-xs text-muted-foreground">
                {t(
                  'Group questions by section, set marks (auto-summed), and attach diagrams if needed.',
                  'प्रश्नों को सेक्शन में बाँटें, अंक सेट करें (कुल अंक अपने-आप जुड़ेंगे), और ज़रूरत हो तो डायग्राम जोड़ें।',
                )}
              </p>
            </div>
            <VFButton size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={addQuestion}>
              {t('Add Question', 'प्रश्न जोड़ें')}
            </VFButton>
          </div>

          {draft.questions.length === 0 ? (
            <VFEmptyState
              compact
              icon={<ListOrdered className="h-5 w-5" />}
              title={t('No questions added yet', 'अभी कोई प्रश्न नहीं जोड़ा गया')}
              description={t(
                'Add your first written exam question to build this paper.',
                'इस पेपर को बनाने के लिए पहला प्रश्न जोड़ें।',
              )}
              primaryAction={{
                label: t('Add Question', 'प्रश्न जोड़ें'),
                onClick: addQuestion,
              }}
            />
          ) : (
            <div className="space-y-2.5">
              {draft.questions.map((q, idx) => (
                <VFCard key={q.id} bodyClassName="p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                      <span className="font-mono text-xs font-black px-2 py-0.5 rounded-[3px] bg-slate-100 border border-border">
                        Q{idx + 1}
                      </span>
                      <input
                        type="text"
                        value={q.section}
                        onChange={(e) => updateQuestion(q.id, { section: e.target.value })}
                        placeholder="Section A"
                        className="h-7 px-2.5 rounded-[4px] border border-border text-xs font-semibold bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-primary w-44"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-muted-foreground">
                        {t('Marks:', 'अंक:')}
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={q.marks}
                        onChange={(e) =>
                          updateQuestion(q.id, { marks: Math.max(1, Number(e.target.value) || 1) })
                        }
                        className="h-7 w-14 px-2 rounded-[4px] border border-border font-mono text-xs font-bold text-center"
                      />
                      <button
                        type="button"
                        onClick={() => moveQuestion(idx, -1)}
                        disabled={idx === 0}
                        className="h-7 w-7 rounded-[4px] border border-border hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                        title={t('Move up', 'ऊपर करें')}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveQuestion(idx, 1)}
                        disabled={idx === draft.questions.length - 1}
                        className="h-7 w-7 rounded-[4px] border border-border hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                        title={t('Move down', 'नीचे करें')}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeQuestion(q.id)}
                        className="h-7 w-7 rounded-[4px] border border-rose-200 text-rose-700 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                        title={t('Remove question', 'प्रश्न हटाएं')}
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

                  {q.imageUrl && (
                    <div className="flex items-center gap-3 p-2 rounded-[4px] border border-border bg-slate-50">
                      <img
                        src={q.imageUrl}
                        alt={q.imageCaption || 'Diagram'}
                        className="h-16 w-24 object-contain bg-white border border-border/60 rounded-[3px] p-0.5 shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <input
                          type="text"
                          value={q.imageCaption || ''}
                          onChange={(e) => updateQuestion(q.id, { imageCaption: e.target.value })}
                          placeholder={t('Diagram caption', 'डायग्राम कैप्शन')}
                          className="h-7 w-full px-2 rounded-[4px] border border-border text-xs bg-white"
                        />
                        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                          <span>{t('Size:', 'आकार:')}</span>
                          <VFSelect
                            size="sm"
                            wrapperClassName="w-24"
                            value={String(q.imageWidthPct || 45)}
                            onChange={(e) =>
                              updateQuestion(q.id, { imageWidthPct: Number(e.target.value) })
                            }
                            options={[
                              { label: t('Small', 'छोटा'), value: '30' },
                              { label: t('Medium', 'मध्यम'), value: '45' },
                              { label: t('Large', 'बड़ा'), value: '70' },
                            ]}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateQuestion(q.id, { imageUrl: undefined, imageCaption: undefined })
                            }
                            className="text-rose-700 hover:underline font-semibold ml-auto cursor-pointer"
                          >
                            {t('Remove', 'हटाएं')}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-xs"
                      leftIcon={<ImagePlus className="h-3.5 w-3.5 text-primary" />}
                      onClick={() => setDiagramTargetId(q.id)}
                    >
                      {q.imageUrl
                        ? t('Change Diagram', 'डायग्राम बदलें')
                        : t('Add Diagram / Image', 'डायग्राम / चित्र जोड़ें')}
                    </VFButton>
                  </div>
                </VFCard>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <VFButton
              size="sm"
              variant="outline"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
              onClick={() => setStep(1)}
            >
              {t('Back: Paper Details', 'वापस: पेपर विवरण')}
            </VFButton>
            <div className="flex items-center gap-2">
              <VFButton
                size="sm"
                variant="outline"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={addQuestion}
              >
                {t('Add Question', 'प्रश्न जोड़ें')}
              </VFButton>
              <VFButton
                size="sm"
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                onClick={() => setStep(3)}
              >
                {t('Next: Format & Print', 'अगला: फ़ॉर्मेट और प्रिंट')}
              </VFButton>
            </div>
          </div>
        </div>
      )}

      {/* ── STEP 3: Format & Print ── */}
      {step === 3 && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
          {/* Simple Formatting Controls */}
          <VFCard className="xl:col-span-4" bodyClassName="p-4 space-y-4">
            <div className="pb-2 border-b border-border/70">
              <h3 className="text-sm font-bold text-foreground">
                {t('Step 3 — Format & Print', 'चरण 3 — फ़ॉर्मेट और प्रिंट')}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t('Adjust text size, spacing, and print sections before saving PDF.', 'PDF सेव करने से पहले टेक्स्ट आकार, स्पेसिंग और हेडर सेटिंग चुनें।')}
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-foreground">
                {t('Text Size', 'टेक्स्ट आकार')}
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'compact', label: t('Compact', 'छोटा') },
                  { id: 'standard', label: t('Standard', 'सामान्य') },
                  { id: 'large', label: t('Large', 'बड़ा') },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateFormat('fontSize', opt.id)}
                    className={cn(
                      'py-1.5 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
                      draft.format.fontSize === opt.id
                        ? 'bg-primary text-white border-primary'
                        : 'bg-white text-foreground border-border hover:bg-slate-50',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-foreground">
                {t('Question Spacing', 'प्रश्नों के बीच दूरी')}
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'tight', label: t('Tight', 'कम') },
                  { id: 'normal', label: t('Normal', 'सामान्य') },
                  { id: 'spacious', label: t('Spacious', 'ज़्यादा') },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateFormat('spacing', opt.id)}
                    className={cn(
                      'py-1.5 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
                      draft.format.spacing === opt.id
                        ? 'bg-primary text-white border-primary'
                        : 'bg-white text-foreground border-border hover:bg-slate-50',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1 border-t border-border/70">
              <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.format.showRollNo}
                  onChange={(e) => updateFormat('showRollNo', e.target.checked)}
                />
                {t('Show Roll No. line in header', 'हेडर में रोल नं. लाइन दिखाएं')}
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.format.showInstructions}
                  onChange={(e) => updateFormat('showInstructions', e.target.checked)}
                />
                {t('Show General Instructions box', 'सामान्य निर्देश बॉक्स दिखाएं')}
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.format.showSections}
                  onChange={(e) => updateFormat('showSections', e.target.checked)}
                />
                {t('Show Section headings', 'सेक्शन शीर्षक दिखाएं')}
              </label>
            </div>

            <div className="flex flex-col gap-2 pt-2 border-t border-border/70">
              <VFButton
                size="sm"
                leftIcon={<Printer className="h-3.5 w-3.5" />}
                disabled={draft.questions.length === 0}
                onClick={handlePrint}
              >
                {t('Print / Save PDF', 'प्रिंट / PDF सेव करें')}
              </VFButton>
              <VFButton
                size="sm"
                variant="outline"
                leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                onClick={() => setStep(2)}
              >
                {t('Back: Edit Questions', 'वापस: प्रश्न बदलें')}
              </VFButton>
            </div>
          </VFCard>

          {/* Clean A4 Printable Preview */}
          <div className="xl:col-span-8 min-w-0">
            <div className="bg-white border border-border rounded-[4px] shadow-xs p-6 space-y-3 text-slate-900 font-serif max-h-[calc(100vh-195px)] overflow-y-auto no-scrollbar">
              <div className="flex items-center justify-between text-[11px] font-sans text-muted-foreground pb-2 border-b border-border/60">
                <span className="flex items-center gap-1 font-semibold uppercase tracking-wider">
                  <FileText className="h-3.5 w-3.5" />
                  {t('A4 Print Preview', 'A4 प्रिंट प्रीव्यू')}
                </span>
                <span className="font-mono font-bold text-foreground">
                  {totalMarks} {t('marks', 'अंक')}
                </span>
              </div>

              <div className="space-y-2 border-b-2 border-slate-900 pb-2.5">
                <div className="text-center">
                  <p className="text-base font-black uppercase tracking-wide">
                    {schoolProfile.name || 'VidyaFloww Academy'}
                  </p>
                  <p className="text-sm font-bold mt-0.5">{draft.title}</p>
                </div>
                <div className="flex justify-between flex-wrap gap-2 text-xs font-semibold">
                  <span>Class: {draft.classNameLabel}</span>
                  <span>Subject: {draft.subject}</span>
                  <span>Time: {draft.timeAllowed}</span>
                  <span>Max Marks: {totalMarks}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span>Date: {draft.examDate}</span>
                  {draft.format.showRollNo && <span>Roll No.: _____________</span>}
                </div>
              </div>

              {draft.format.showInstructions && draft.instructions.trim() && (
                <div className="border border-slate-300 p-2.5 text-[11.5px] whitespace-pre-wrap leading-relaxed">
                  <strong>General Instructions:</strong> {draft.instructions}
                </div>
              )}

              <div style={{ fontSize: `${fontPx}px` }} className="pt-1">
                {draft.questions.map((q, idx) => {
                  const showSec =
                    draft.format.showSections && q.section && q.section !== previewSection;
                  if (showSec) previewSection = q.section;
                  return (
                    <div
                      key={q.id}
                      style={{ marginBottom: `${questionGapPx}px` }}
                      className="space-y-1.5"
                    >
                      {showSec && (
                        <p className="font-sans font-bold uppercase tracking-wider text-xs border-b border-slate-300 pb-0.5 pt-2">
                          {q.section}
                        </p>
                      )}
                      <div className="flex justify-between gap-3 leading-relaxed">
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
                            className="inline-block max-h-40 object-contain"
                          />
                          {q.imageCaption && (
                            <p className="text-[11px] text-slate-600 font-sans mt-0.5">
                              Fig: {q.imageCaption}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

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
