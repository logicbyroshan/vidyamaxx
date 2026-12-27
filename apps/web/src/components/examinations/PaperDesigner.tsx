import * as React from 'react';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFDatePicker,
  VFDrawer,
  VFEmptyState,
  VFFormLabel,
  VFInput,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import { escapeHtml, isSafeImageUrl } from '@vidyafloww/utils';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  FolderOpen,
  ImagePlus,
  ListOrdered,
  Pencil,
  Plus,
  Printer,
  Save,
  Trash2,
} from 'lucide-react';
import { useGlobalStore } from '../../stores/globalStore';
import { useTranslation } from '../../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { DiagramLibraryDrawer, type EditableDiagramMeta } from './DiagramLibraryDrawer';

type DesignerStep = 1 | 2 | 3;
type ImagePlacement = 'below' | 'above' | 'side';
type ImageAlign = 'left' | 'center' | 'right';

interface PaperQuestion {
  id: string;
  section: string;
  prompt: string;
  marks: number;
  imageUrl?: string;
  imageCaption?: string;
  imageWidthPct?: number;
  imagePlacement?: ImagePlacement;
  imageAlign?: ImageAlign;
  diagramMeta?: EditableDiagramMeta;
}

interface PaperFormatOptions {
  fontFamily: 'serif' | 'sans';
  fontSize: 'compact' | 'standard' | 'large';
  spacing: 'tight' | 'normal' | 'spacious';
  margin: 'narrow' | 'normal' | 'wide';
  imageAlign: ImageAlign;
  showRollNo: boolean;
  showInstructions: boolean;
  showSections: boolean;
  showFooter: boolean;
  footerText: string;
}

interface SavedPaperDraft {
  id: string;
  updatedAt: string;
  title: string;
  classNameLabel: string;
  subject: string;
  timeAllowed: string;
  examDate: string;
  instructions: string;
  questions: PaperQuestion[];
  format: PaperFormatOptions;
}

const LEGACY_DRAFT_KEY = 'vidyafloww-exam-paper-draft';
const PAPERS_STORAGE_KEY = 'vidyafloww-exam-papers-v2';

const DEFAULT_INSTRUCTIONS =
  '1. All questions are compulsory.\n2. Marks are indicated against each question.\n3. Draw neat labeled diagrams wherever required.';

const DEFAULT_FORMAT: PaperFormatOptions = {
  fontFamily: 'serif',
  fontSize: 'standard',
  spacing: 'normal',
  margin: 'normal',
  imageAlign: 'center',
  showRollNo: true,
  showInstructions: true,
  showSections: true,
  showFooter: true,
  footerText: '*** Best of Luck ***',
};

function makeEmptyPaper(): SavedPaperDraft {
  return {
    id: `paper-${Date.now()}`,
    updatedAt: new Date().toISOString(),
    title: 'Term 1 Examination',
    classNameLabel: 'Class 10 - A',
    subject: 'Mathematics',
    timeAllowed: '3 Hours',
    examDate: new Date().toISOString().slice(0, 10),
    instructions: DEFAULT_INSTRUCTIONS,
    format: { ...DEFAULT_FORMAT },
    questions: [
      {
        id: `q-${Date.now()}-1`,
        section: 'Section A',
        prompt: 'State and prove the Basic Proportionality Theorem.',
        marks: 5,
      },
      {
        id: `q-${Date.now()}-2`,
        section: 'Section B',
        prompt: 'In the given right triangle ABC right-angled at B, find sin θ and cos θ.',
        marks: 3,
      },
    ],
  };
}

function normalizePaper(raw: Partial<SavedPaperDraft>, fallbackId?: string): SavedPaperDraft {
  const fallback = makeEmptyPaper();
  const rawQuestions = Array.isArray(raw.questions) ? raw.questions : fallback.questions;
  const questions: PaperQuestion[] = rawQuestions.map((q, idx) => ({
    id: q.id || `q-${idx + 1}`,
    section: q.section || 'Section A',
    prompt: q.prompt || '',
    marks: Math.max(0.5, Number(q.marks) || 1),
    imageUrl: q.imageUrl,
    imageCaption: q.imageCaption,
    imageWidthPct: q.imageWidthPct ?? 45,
    imagePlacement: q.imagePlacement || 'below',
    imageAlign: q.imageAlign,
    diagramMeta: q.diagramMeta,
  }));
  return {
    id: raw.id || fallbackId || `paper-${Date.now()}`,
    updatedAt: raw.updatedAt || new Date().toISOString(),
    title: typeof raw.title === 'string' ? raw.title : fallback.title,
    classNameLabel: typeof raw.classNameLabel === 'string' ? raw.classNameLabel : fallback.classNameLabel,
    subject: typeof raw.subject === 'string' ? raw.subject : fallback.subject,
    timeAllowed: typeof raw.timeAllowed === 'string' ? raw.timeAllowed : fallback.timeAllowed,
    examDate: typeof raw.examDate === 'string' ? raw.examDate : fallback.examDate,
    instructions: typeof raw.instructions === 'string' ? raw.instructions : DEFAULT_INSTRUCTIONS,
    questions,
    format: {
      ...DEFAULT_FORMAT,
      ...(raw.format || {}),
    },
  };
}

function loadSavedPapers(): SavedPaperDraft[] {
  try {
    const rawList = localStorage.getItem(PAPERS_STORAGE_KEY);
    if (rawList) {
      const parsed = JSON.parse(rawList) as Partial<SavedPaperDraft>[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((p, idx) => normalizePaper(p, `paper-saved-${idx}`));
      }
    }
    const legacyRaw = localStorage.getItem(LEGACY_DRAFT_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<SavedPaperDraft>;
      const migrated = normalizePaper(legacy, 'paper-migrated-1');
      localStorage.setItem(PAPERS_STORAGE_KEY, JSON.stringify([migrated]));
      return [migrated];
    }
  } catch {
    // Ignore storage read errors and fall back to default paper
  }
  return [];
}

function persistPapers(papers: SavedPaperDraft[]) {
  localStorage.setItem(PAPERS_STORAGE_KEY, JSON.stringify(papers));
}

function formatTotalMarks(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function PaperDesigner() {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const { schoolProfile, addNotification } = useGlobalStore();

  const [savedPapers, setSavedPapers] = React.useState<SavedPaperDraft[]>(loadSavedPapers);
  const [draft, setDraft] = React.useState<SavedPaperDraft>(() => {
    const existing = loadSavedPapers();
    return existing[0] ? normalizePaper(existing[0]) : makeEmptyPaper();
  });
  const [step, setStep] = React.useState<DesignerStep>(1);
  const [showPreview, setShowPreview] = React.useState(true);
  const [isDirty, setIsDirty] = React.useState(false);
  const [step1Error, setStep1Error] = React.useState<string | null>(null);
  const [diagramTargetId, setDiagramTargetId] = React.useState<string | null>(null);
  const [diagramEditMeta, setDiagramEditMeta] = React.useState<EditableDiagramMeta | null>(null);
  const [isLibraryOpen, setIsLibraryOpen] = React.useState(false);
  const [deletePaperTarget, setDeletePaperTarget] = React.useState<SavedPaperDraft | null>(null);

  const totalMarks = React.useMemo(
    () => draft.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0),
    [draft.questions],
  );

  const sectionSummary = React.useMemo(() => {
    const map = new Map<string, { count: number; marks: number }>();
    for (const q of draft.questions) {
      const key = (q.section || 'General').trim() || 'General';
      const prev = map.get(key) || { count: 0, marks: 0 };
      map.set(key, { count: prev.count + 1, marks: prev.marks + (Number(q.marks) || 0) });
    }
    return Array.from(map.entries());
  }, [draft.questions]);

  const updateField = <K extends keyof SavedPaperDraft>(key: K, value: SavedPaperDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
    if (step1Error) setStep1Error(null);
  };

  const updateFormat = <K extends keyof PaperFormatOptions>(key: K, value: PaperFormatOptions[K]) => {
    setDraft((prev) => ({
      ...prev,
      format: { ...prev.format, [key]: value },
    }));
    setIsDirty(true);
  };

  const updateQuestion = (id: string, patch: Partial<PaperQuestion>) => {
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
    }));
    setIsDirty(true);
  };

  const addQuestion = (sectionOverride?: string, insertAfterIndex?: number) => {
    setDraft((prev) => {
      const refIdx =
        insertAfterIndex !== undefined ? insertAfterIndex : prev.questions.length - 1;
      const targetSection =
        sectionOverride || prev.questions[refIdx]?.section || 'Section A';
      const nextItem: PaperQuestion = {
        id: `q-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        section: targetSection,
        prompt: '',
        marks: 3,
      };
      const copy = [...prev.questions];
      if (insertAfterIndex !== undefined && insertAfterIndex >= 0 && insertAfterIndex < copy.length) {
        copy.splice(insertAfterIndex + 1, 0, nextItem);
      } else {
        copy.push(nextItem);
      }
      return { ...prev, questions: copy };
    });
    setIsDirty(true);
  };

  const duplicateQuestion = (index: number) => {
    setDraft((prev) => {
      const target = prev.questions[index];
      if (!target) return prev;
      const clone: PaperQuestion = {
        ...target,
        id: `q-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      };
      const next = [...prev.questions];
      next.splice(index + 1, 0, clone);
      return { ...prev, questions: next };
    });
    setIsDirty(true);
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
    setIsDirty(true);
  };

  const removeQuestion = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.id !== id),
    }));
    setIsDirty(true);
  };

  const validateDetails = (): boolean => {
    if (!draft.title.trim() || !draft.classNameLabel.trim() || !draft.subject.trim()) {
      setStep1Error(
        t(
          'Please fill in Paper Title, Class / Section, and Subject.',
          'कृपया पेपर शीर्षक, कक्षा / वर्ग, और विषय भरें।',
        ),
      );
      return false;
    }
    setStep1Error(null);
    return true;
  };

  const goToStep = (target: DesignerStep) => {
    if (target > 1 && !validateDetails()) {
      setStep(1);
      return;
    }
    setStep(target);
  };

  const saveCurrentPaper = (asCopy = false): boolean => {
    if (!validateDetails()) {
      setStep(1);
      return false;
    }
    const stamp = new Date().toISOString();
    const record: SavedPaperDraft = {
      ...draft,
      id: asCopy ? `paper-${Date.now()}` : draft.id,
      title: asCopy ? `${draft.title.trim()} (Copy)` : draft.title.trim(),
      updatedAt: stamp,
    };
    const nextList = [
      record,
      ...savedPapers.filter((p) => p.id !== record.id),
    ];
    try {
      persistPapers(nextList);
      setSavedPapers(nextList);
      setDraft(record);
      setIsDirty(false);
      addNotification({
        title: asCopy
          ? t('Saved as New Copy', 'नई कॉपी सहेजी गई')
          : t('Exam Paper Saved', 'परीक्षा पेपर सहेजा गया'),
        description: `${record.title} · ${formatTotalMarks(totalMarks)} ${t('marks', 'अंक')}`,
        type: 'success',
      });
      return true;
    } catch {
      addNotification({
        title: t('Save Failed', 'सहेजने में विफल'),
        description: t('Browser storage is full or unavailable.', 'ब्राउज़र स्टोरेज उपलब्ध नहीं है।'),
        type: 'error',
      });
      return false;
    }
  };

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty,
    title: t('Unsaved Exam Paper Changes', 'असहेजे परीक्षा पेपर बदलाव'),
    description: t(
      'You have unsaved changes in this exam paper. Save or discard them before leaving.',
      'इस परीक्षा पेपर में असहेजे बदलाव हैं। बाहर जाने से पहले सहेजें या छोड़ें।',
    ),
    onSaveAndLeave: async () => saveCurrentPaper(false),
    onDiscard: () => setIsDirty(false),
  });

  const startNewPaper = () => {
    unsavedGuard.confirmAction(() => {
      const fresh: SavedPaperDraft = {
        id: `paper-${Date.now()}`,
        updatedAt: new Date().toISOString(),
        title: '',
        classNameLabel: draft.classNameLabel || 'Class 10 - A',
        subject: draft.subject || 'Mathematics',
        timeAllowed: '3 Hours',
        examDate: new Date().toISOString().slice(0, 10),
        instructions: DEFAULT_INSTRUCTIONS,
        format: { ...DEFAULT_FORMAT },
        questions: [
          {
            id: `q-${Date.now()}-1`,
            section: 'Section A',
            prompt: '',
            marks: 5,
          },
        ],
      };
      setDraft(fresh);
      setStep(1);
      setStep1Error(null);
      setIsDirty(true);
    });
  };

  const handleLoadSaved = (paper: SavedPaperDraft) => {
    unsavedGuard.confirmAction(() => {
      setDraft(normalizePaper(paper));
      setIsDirty(false);
      setStep1Error(null);
      setIsLibraryOpen(false);
      addNotification({
        title: t('Paper Loaded', 'पेपर लोड हुआ'),
        description: paper.title,
        type: 'info',
      });
    });
  };

  const handleConfirmDeleteSaved = () => {
    if (!deletePaperTarget) return;
    const nextList = savedPapers.filter((p) => p.id !== deletePaperTarget.id);
    try {
      persistPapers(nextList);
      setSavedPapers(nextList);
      addNotification({
        title: t('Saved Paper Deleted', 'सहेजा गया पेपर हटाया गया'),
        description: deletePaperTarget.title,
        type: 'success',
      });
    } catch {
      // Ignore storage error
    }
    setDeletePaperTarget(null);
  };

  const openDiagramPicker = (question: PaperQuestion, editValues = false) => {
    setDiagramTargetId(question.id);
    setDiagramEditMeta(editValues && question.diagramMeta ? question.diagramMeta : null);
  };

  // Exact shared typography & spacing values for 1:1 preview ↔ print parity
  const fontPx =
    draft.format.fontSize === 'compact' ? 12 : draft.format.fontSize === 'large' ? 15 : 13.5;
  const questionGapPx =
    draft.format.spacing === 'tight' ? 10 : draft.format.spacing === 'spacious' ? 24 : 16;
  const marginMm =
    draft.format.margin === 'narrow' ? 10 : draft.format.margin === 'wide' ? 22 : 16;
  const previewPaddingPx =
    draft.format.margin === 'narrow' ? 20 : draft.format.margin === 'wide' ? 44 : 30;
  const fontCss =
    draft.format.fontFamily === 'sans'
      ? '"Anek Devanagari", system-ui, -apple-system, sans-serif'
      : '"Times New Roman", Georgia, serif';

  const buildPrintHtml = (): string => {
    let currentSec = '';
    const bodyHtml = draft.questions
      .map((q, idx) => {
        const secHtml =
          draft.format.showSections && q.section && q.section !== currentSec
            ? ((currentSec = q.section),
              `<h3 style="margin:18px 0 10px;padding-bottom:3px;border-bottom:1px solid #888;font-size:${Math.max(11, fontPx - 0.5)}px;text-transform:uppercase;letter-spacing:.5px;font-family:system-ui,sans-serif;">${escapeHtml(q.section)}</h3>`)
            : '';

        const effectiveAlign = q.imageAlign || draft.format.imageAlign;
        const effectiveWidth = q.imageWidthPct || 45;
        const placement = q.imagePlacement || 'below';

        const imgBlock =
          q.imageUrl && isSafeImageUrl(q.imageUrl)
            ? `<div style="margin:${placement === 'side' ? '0' : '8px 0'};text-align:${effectiveAlign};${placement === 'side' ? `width:${Math.min(55, Math.max(22, effectiveWidth))}%;flex-shrink:0;` : ''}">
              <img src="${escapeHtml(q.imageUrl)}" alt="${escapeHtml(q.imageCaption || '')}" style="max-width:${placement === 'side' ? '100%' : `${effectiveWidth}%`};max-height:220px;object-fit:contain;display:inline-block;" />
              ${q.imageCaption ? `<div style="font-size:11px;color:#555;margin-top:2px;font-family:system-ui,sans-serif;">Fig: ${escapeHtml(q.imageCaption)}</div>` : ''}
            </div>`
            : '';

        const promptHtml = `<div style="display:flex;justify-content:space-between;gap:12px;font-size:${fontPx}px;line-height:1.5;flex:1;">
            <div><strong>Q${idx + 1}.</strong> ${escapeHtml(q.prompt || '(Question text)')}</div>
            <strong style="white-space:nowrap;">[${formatTotalMarks(Number(q.marks) || 0)}]</strong>
          </div>`;

        if (q.imageUrl && placement === 'side') {
          return `${secHtml}
            <div style="margin-bottom:${questionGapPx}px;page-break-inside:avoid;display:flex;align-items:flex-start;gap:14px;">
              ${promptHtml}
              ${imgBlock}
            </div>`;
        }
        return `${secHtml}
          <div style="margin-bottom:${questionGapPx}px;page-break-inside:avoid;">
            ${placement === 'above' ? imgBlock : ''}
            ${promptHtml}
            ${placement === 'below' ? imgBlock : ''}
          </div>`;
      })
      .join('');

    const footerHtml =
      draft.format.showFooter && draft.format.footerText.trim()
        ? `<div style="margin-top:28px;padding-top:10px;border-top:1px solid #bbb;text-align:center;font-size:12px;font-weight:700;letter-spacing:.5px;">${escapeHtml(draft.format.footerText)}</div>`
        : '';

    return `<!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>${escapeHtml(draft.title || 'Exam Paper')}</title>
          <style>
            @page { size: A4; margin: ${marginMm}mm; }
            body { font-family: ${fontCss}; color: #111; max-width: 780px; margin: 0 auto; }
          </style>
        </head>
        <body>
          <div style="text-align:center;border-bottom:2px solid #111;padding-bottom:10px;margin-bottom:12px;">
            <div style="font-size:20px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;">${escapeHtml(schoolProfile.name || 'VidyaFloww Academy')}</div>
            <div style="font-size:15px;font-weight:700;margin-top:4px;">${escapeHtml(draft.title || 'Examination Paper')}</div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:600;margin-bottom:8px;flex-wrap:wrap;gap:8px;">
            <span>Class: ${escapeHtml(draft.classNameLabel)}</span>
            <span>Subject: ${escapeHtml(draft.subject)}</span>
            <span>Time: ${escapeHtml(draft.timeAllowed)}</span>
            <span>Max Marks: ${formatTotalMarks(totalMarks)}</span>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:10px;">
            <span>Date: ${escapeHtml(draft.examDate)}</span>
            ${draft.format.showRollNo ? '<span>Roll No.: _____________</span>' : ''}
          </div>
          ${
            draft.format.showInstructions && draft.instructions.trim()
              ? `<div style="border:1px solid #888;padding:8px 12px;font-size:11.5px;white-space:pre-wrap;margin-bottom:14px;"><strong>General Instructions:</strong>\n${escapeHtml(draft.instructions)}</div>`
              : ''
          }
          ${bodyHtml}
          ${footerHtml}
        </body>
      </html>`;
  };

  const handlePrint = () => {
    if (!validateDetails()) {
      setStep(1);
      return;
    }
    if (draft.questions.length === 0) {
      addNotification({
        title: t('Add Questions First', 'पहले प्रश्न जोड़ें'),
        description: t('Add at least one question before printing.', 'प्रिंट करने से पहले कम से कम एक प्रश्न जोड़ें।'),
        type: 'warning',
      });
      setStep(2);
      return;
    }

    const html = buildPrintHtml();
    try {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc || !iframe.contentWindow) {
        document.body.removeChild(iframe);
        throw new Error('iframe unavailable');
      }
      doc.open();
      doc.write(html);
      doc.close();

      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } finally {
          setTimeout(() => {
            if (document.body.contains(iframe)) document.body.removeChild(iframe);
          }, 1500);
        }
      }, 250);
    } catch {
      const win = window.open('', '_blank');
      if (!win) {
        addNotification({
          title: t('Print Blocked', 'प्रिंट ब्लॉक हुआ'),
          description: t('Please allow print or popups in your browser.', 'कृपया ब्राउज़र में प्रिंट की अनुमति दें।'),
          type: 'error',
        });
        return;
      }
      win.opener = null;
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 250);
    }
  };

  const steps: Array<{ id: DesignerStep; label: string; icon: React.ReactNode }> = [
    { id: 1, label: t('1. Details', '1. विवरण'), icon: <FileText className="h-3.5 w-3.5" /> },
    { id: 2, label: t('2. Questions', '2. प्रश्न'), icon: <ListOrdered className="h-3.5 w-3.5" /> },
    { id: 3, label: t('3. Format & Print', '3. फ़ॉर्मेट और प्रिंट'), icon: <Printer className="h-3.5 w-3.5" /> },
  ];

  const activeDiagramQuestion = diagramTargetId
    ? draft.questions.find((q) => q.id === diagramTargetId)
    : undefined;

  let previewSection = '';

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-3 overflow-hidden">
      {/* ── Compact Step & Actions Bar ── */}
      <div className="bg-white border border-border rounded-[4px] px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          {steps.map((s) => {
            const isActive = step === s.id;
            const isDone = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => goToStep(s.id)}
                className={cn(
                  'h-8 px-3 rounded-[4px] border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer',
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

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <VFBadge variant={isDirty ? 'warning' : 'outline'} className="font-mono text-xs px-2.5 h-7 rounded-[4px]">
            {draft.questions.length} Q · {formatTotalMarks(totalMarks)} {t('Marks', 'अंक')}
            {isDirty ? ' *' : ''}
          </VFBadge>
          <VFButton
            size="sm"
            variant="outline"
            className="h-8 rounded-[4px]"
            leftIcon={showPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            onClick={() => setShowPreview((v) => !v)}
          >
            {showPreview ? t('Hide Preview', 'प्रीव्यू छुपाएं') : t('Show Preview', 'प्रीव्यू देखें')}
          </VFButton>
          <VFButton
            size="sm"
            variant="outline"
            className="h-8 rounded-[4px]"
            leftIcon={<FolderOpen className="h-3.5 w-3.5" />}
            onClick={() => setIsLibraryOpen(true)}
          >
            {t('Saved', 'सहेजे गए')} ({savedPapers.length})
          </VFButton>
          <VFButton
            size="sm"
            variant="outline"
            className="h-8 rounded-[4px]"
            leftIcon={<FilePlus2 className="h-3.5 w-3.5" />}
            onClick={startNewPaper}
          >
            {t('New', 'नया')}
          </VFButton>
          <VFButton
            size="sm"
            variant="outline"
            className="h-8 rounded-[4px]"
            leftIcon={<Save className="h-3.5 w-3.5" />}
            onClick={() => saveCurrentPaper(false)}
          >
            {t('Save', 'सहेजें')}
          </VFButton>
          <VFButton
            size="sm"
            className="h-8 rounded-[4px] font-bold"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            onClick={handlePrint}
          >
            {t('Print / PDF', 'प्रिंट / PDF')}
          </VFButton>
        </div>
      </div>

      {/* ── Split Workspace: Step Editor | Toggleable Live A4 Preview ── */}
      <div
        className={cn(
          'grid gap-3 flex-1 min-h-0 overflow-hidden',
          showPreview ? 'grid-cols-1 xl:grid-cols-12' : 'grid-cols-1',
        )}
      >
        {/* LEFT COLUMN: Active Step Editor (scrolls independently) */}
        <div
          className={cn(
            'min-h-0 overflow-y-auto no-scrollbar pr-0.5 space-y-3 pb-2',
            showPreview && 'xl:col-span-6',
          )}
        >
          {/* STEP 1: Paper Details */}
          {step === 1 && (
            <VFCard bodyClassName="p-4 space-y-4">
              <div className="pb-2.5 border-b border-border/70">
                <h3 className="text-sm font-bold text-foreground">
                  {t('Step 1 — Paper Details', 'चरण 1 — पेपर विवरण')}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t(
                    'Fill in the heading details — toggle Live Preview anytime in the top bar.',
                    'शीर्षक विवरण भरें — ऊपर दिए गए बटन से कभी भी लाइव प्रीव्यू देखें या छुपाएं।',
                  )}
                </p>
              </div>

              {step1Error && (
                <p
                  role="alert"
                  className="text-xs font-medium text-destructive bg-rose-50 border border-rose-200 rounded-[4px] px-3 py-2"
                >
                  {step1Error}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
                <VFInput
                  label={t('Exam Paper Title', 'परीक्षा पेपर शीर्षक')}
                  required
                  value={draft.title}
                  onChange={(e) => updateField('title', e.target.value)}
                  placeholder="e.g. Term 1 Examination"
                />
                <VFInput
                  label={t('Class / Section', 'कक्षा / वर्ग')}
                  required
                  value={draft.classNameLabel}
                  onChange={(e) => updateField('classNameLabel', e.target.value)}
                  placeholder="e.g. Class 10 - A"
                />
                <VFInput
                  label={t('Subject', 'विषय')}
                  required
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
                <VFDatePicker
                  label={t('Exam Date', 'परीक्षा तिथि')}
                  placeholder={t('Select date', 'तिथि चुनें')}
                  value={draft.examDate}
                  onChange={(e) => updateField('examDate', e.target.value)}
                />
                <div className="w-full">
                  <VFFormLabel>{t('School Name (Auto)', 'विद्यालय का नाम (ऑटो)')}</VFFormLabel>
                  <div className="h-9 px-3 rounded-[4px] border border-border bg-slate-50 flex items-center text-sm font-medium text-slate-700 truncate">
                    {schoolProfile.name || 'VidyaFloww Academy'}
                  </div>
                </div>
              </div>

              <div className="w-full">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <VFFormLabel className="mb-0">
                    {t('General Instructions', 'सामान्य निर्देश')}
                  </VFFormLabel>
                  <button
                    type="button"
                    onClick={() => updateField('instructions', DEFAULT_INSTRUCTIONS)}
                    className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                  >
                    {t('Reset Default', 'डिफ़ॉल्ट रखें')}
                  </button>
                </div>
                <VFTextarea
                  rows={4}
                  value={draft.instructions}
                  onChange={(e) => updateField('instructions', e.target.value)}
                  placeholder={t('Write instructions printed below the header...', 'हेडर के नीचे छपने वाले निर्देश लिखें...')}
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-border/70">
                <button
                  type="button"
                  onClick={() => saveCurrentPaper(false)}
                  className="text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  {isDirty
                    ? t('Unsaved changes — click to save', 'असहेजे बदलाव — सहेजने के लिए क्लिक करें')
                    : t('All changes saved', 'सभी बदलाव सहेजे गए')}
                </button>
                <VFButton
                  size="sm"
                  className="h-8 rounded-[4px] font-bold"
                  rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                  onClick={() => goToStep(2)}
                >
                  {t('Next: Add Questions', 'अगला: प्रश्न जोड़ें')}
                </VFButton>
              </div>
            </VFCard>
          )}

          {/* STEP 2: Add Questions & Diagram Positioning */}
          {step === 2 && (
            <div className="space-y-2.5">
              <div className="bg-white border border-border rounded-[4px] p-3 flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    {t('Step 2 — Questions & Diagrams', 'चरण 2 — प्रश्न और डायग्राम')}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t(
                      'Insert questions anywhere, move sections, edit diagram values, resize, and choose placement.',
                      'कहीं भी प्रश्न जोड़ें, सेक्शन बदलें, डायग्राम वैल्यू एडिट करें, आकार और स्थान तय करें।',
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {['Section A', 'Section B', 'Section C'].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => addQuestion(sec)}
                      className="h-7 px-2 rounded-[4px] border border-border bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-foreground cursor-pointer"
                    >
                      + {sec}
                    </button>
                  ))}
                </div>
              </div>

              {sectionSummary.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap px-0.5">
                  {sectionSummary.map(([sec, info]) => (
                    <VFBadge key={sec} variant="default" className="font-mono text-[11px] min-h-[22px] px-2 rounded-[3px]">
                      {sec}: {info.count} Q ({formatTotalMarks(info.marks)}m)
                    </VFBadge>
                  ))}
                </div>
              )}

              {draft.questions.length === 0 ? (
                <VFEmptyState
                  compact
                  icon={<ListOrdered className="h-5 w-5" />}
                  title={t('No questions added yet', 'अभी कोई प्रश्न नहीं जोड़ा गया')}
                  description={t('Add your first exam question to build this paper.', 'पहला प्रश्न जोड़ें।')}
                  primaryAction={{
                    label: t('Add Question', 'प्रश्न जोड़ें'),
                    onClick: () => addQuestion(),
                  }}
                />
              ) : (
                <div className="space-y-2.5">
                  {draft.questions.map((q, idx) => {
                    const currentWidth = q.imageWidthPct ?? 45;
                    const currentPlacement = q.imagePlacement || 'below';
                    const currentAlign = q.imageAlign || draft.format.imageAlign;
                    return (
                      <VFCard key={q.id} bodyClassName="p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                            <span className="font-mono text-xs font-black px-2 py-0.5 rounded-[3px] bg-slate-100 border border-border shrink-0">
                              Q{idx + 1}
                            </span>
                            <input
                              type="text"
                              value={q.section}
                              onChange={(e) => updateQuestion(q.id, { section: e.target.value })}
                              placeholder="Section A"
                              className="h-7 px-2.5 rounded-[4px] border border-border text-xs font-semibold bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-primary w-40"
                            />
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="text-[11px] font-semibold text-muted-foreground mr-0.5">
                              {t('Marks:', 'अंक:')}
                            </span>
                            <input
                              type="number"
                              min={0.5}
                              max={100}
                              step={0.5}
                              value={q.marks}
                              onChange={(e) =>
                                updateQuestion(q.id, { marks: Math.max(0.5, Number(e.target.value) || 1) })
                              }
                              className="h-7 w-14 px-1.5 rounded-[4px] border border-border font-mono text-xs font-bold text-center"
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
                              onClick={() => duplicateQuestion(idx)}
                              className="h-7 w-7 rounded-[4px] border border-border hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                              title={t('Duplicate question', 'कॉपी बनाएं')}
                            >
                              <Copy className="h-3.5 w-3.5" />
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
                          <div className="p-2.5 rounded-[4px] border border-border bg-slate-50 space-y-2.5">
                            <div className="flex items-start gap-3">
                              <img
                                src={q.imageUrl}
                                alt={q.imageCaption || 'Diagram'}
                                className="h-16 w-24 object-contain bg-white border border-border/60 rounded-[3px] p-1 shrink-0"
                              />
                              <div className="flex-1 min-w-0 space-y-2">
                                <input
                                  type="text"
                                  value={q.imageCaption || ''}
                                  onChange={(e) => updateQuestion(q.id, { imageCaption: e.target.value })}
                                  placeholder={t('Diagram caption (e.g. Fig. 1: Triangle ABC)', 'डायग्राम कैप्शन')}
                                  className="h-7 w-full px-2 rounded-[4px] border border-border text-xs bg-white"
                                />
                                <div className="flex items-center gap-2 flex-wrap">
                                  {q.diagramMeta?.kind === 'custom-shape' && (
                                    <VFButton
                                      size="sm"
                                      variant="outline"
                                      className="h-7 px-2 text-[11px] rounded-[4px]"
                                      leftIcon={<Pencil className="h-3 w-3 text-orange-700" />}
                                      onClick={() => openDiagramPicker(q, true)}
                                    >
                                      {t('Edit Values', 'वैल्यू बदलें')}
                                    </VFButton>
                                  )}
                                  <VFButton
                                    size="sm"
                                    variant="outline"
                                    className="h-7 px-2 text-[11px] rounded-[4px]"
                                    leftIcon={<ImagePlus className="h-3 w-3" />}
                                    onClick={() => openDiagramPicker(q, false)}
                                  >
                                    {t('Replace', 'बदलें')}
                                  </VFButton>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateQuestion(q.id, {
                                        imageUrl: undefined,
                                        imageCaption: undefined,
                                        diagramMeta: undefined,
                                      })
                                    }
                                    className="text-[11px] text-rose-700 hover:underline font-semibold ml-auto cursor-pointer"
                                  >
                                    {t('Remove', 'हटाएं')}
                                  </button>
                                </div>
                              </div>
                            </div>

                            {/* Width slider + Placement + Alignment */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-border/70">
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                                  <span>{t('Width', 'चौड़ाई')}</span>
                                  <span className="font-mono">{currentWidth}%</span>
                                </div>
                                <input
                                  type="range"
                                  min={20}
                                  max={100}
                                  step={5}
                                  value={currentWidth}
                                  onChange={(e) =>
                                    updateQuestion(q.id, { imageWidthPct: Number(e.target.value) })
                                  }
                                  className="w-full accent-primary cursor-pointer"
                                />
                              </div>

                              <div className="space-y-1">
                                <span className="block text-[11px] font-semibold text-slate-700">
                                  {t('Position', 'स्थान')}
                                </span>
                                <div className="grid grid-cols-3 gap-1">
                                  {([
                                    { id: 'above', label: t('Top', 'ऊपर') },
                                    { id: 'below', label: t('Below', 'नीचे') },
                                    { id: 'side', label: t('Side', 'बगल') },
                                  ] as const).map((pos) => (
                                    <button
                                      key={pos.id}
                                      type="button"
                                      onClick={() => updateQuestion(q.id, { imagePlacement: pos.id })}
                                      className={cn(
                                        'h-6 rounded-[3px] border text-[10px] font-bold cursor-pointer',
                                        currentPlacement === pos.id
                                          ? 'bg-primary text-white border-primary'
                                          : 'bg-white text-slate-600 border-border hover:bg-slate-100',
                                      )}
                                    >
                                      {pos.label}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div className="space-y-1">
                                <span className="block text-[11px] font-semibold text-slate-700">
                                  {t('Align', 'संरेखण')}
                                </span>
                                <div className="grid grid-cols-3 gap-1">
                                  {([
                                    { id: 'left', label: t('Left', 'बाएँ') },
                                    { id: 'center', label: t('Ctr', 'मध्य') },
                                    { id: 'right', label: t('Right', 'दाएँ') },
                                  ] as const).map((al) => (
                                    <button
                                      key={al.id}
                                      type="button"
                                      onClick={() => updateQuestion(q.id, { imageAlign: al.id })}
                                      className={cn(
                                        'h-6 rounded-[3px] border text-[10px] font-bold cursor-pointer',
                                        currentAlign === al.id
                                          ? 'bg-primary text-white border-primary'
                                          : 'bg-white text-slate-600 border-border hover:bg-slate-100',
                                      )}
                                    >
                                      {al.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <VFButton
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs rounded-[4px]"
                            leftIcon={<ImagePlus className="h-3.5 w-3.5 text-orange-700" />}
                            onClick={() => openDiagramPicker(q, false)}
                          >
                            {q.imageUrl
                              ? t('Change Diagram', 'डायग्राम बदलें')
                              : t('Add Diagram / Image', 'डायग्राम / चित्र जोड़ें')}
                          </VFButton>
                          <button
                            type="button"
                            onClick={() => addQuestion(q.section, idx)}
                            className="text-[11px] font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            {t('Insert Q below', 'इसके नीचे प्रश्न जोड़ें')}
                          </button>
                        </div>
                      </VFCard>
                    );
                  })}
                </div>
              )}

              <div className="bg-white border border-border rounded-[4px] p-2.5 flex items-center justify-between gap-2 flex-wrap">
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px]"
                  leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                  onClick={() => goToStep(1)}
                >
                  {t('Back: Details', 'वापस: विवरण')}
                </VFButton>
                <div className="flex items-center gap-2">
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-[4px]"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => addQuestion()}
                  >
                    {t('Add Question', 'प्रश्न जोड़ें')}
                  </VFButton>
                  <VFButton
                    size="sm"
                    className="h-8 rounded-[4px] font-bold"
                    rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                    onClick={() => goToStep(3)}
                  >
                    {t('Next: Format & Print', 'अगला: फ़ॉर्मेट और प्रिंट')}
                  </VFButton>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Format & Print */}
          {step === 3 && (
            <VFCard bodyClassName="p-4 space-y-4">
              <div className="pb-2.5 border-b border-border/70">
                <h3 className="text-sm font-bold text-foreground">
                  {t('Step 3 — Format & Print', 'चरण 3 — फ़ॉर्मेट और प्रिंट')}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t(
                    'All formatting updates both the live preview and the printed A4 PDF identically.',
                    'सभी फ़ॉर्मेटिंग बदलाव लाइव प्रीव्यू और प्रिंटेड A4 PDF दोनों में एक जैसे दिखते हैं।',
                  )}
                </p>
              </div>

              <div className="space-y-1.5">
                <VFFormLabel className="mb-0">{t('Font Style', 'फ़ॉन्ट शैली')}</VFFormLabel>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { id: 'serif', label: t('Classic Exam (Serif)', 'क्लासिक परीक्षा (Serif)') },
                    { id: 'sans', label: t('Clean Modern (Sans)', 'आधुनिक (Sans / Anek)') },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateFormat('fontFamily', opt.id)}
                      className={cn(
                        'h-9 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
                        draft.format.fontFamily === opt.id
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
                <VFFormLabel className="mb-0">{t('Text Size', 'टेक्स्ट आकार')}</VFFormLabel>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'compact', label: t('Compact (12px)', 'छोटा (12px)') },
                    { id: 'standard', label: t('Standard (13.5px)', 'सामान्य (13.5px)') },
                    { id: 'large', label: t('Large (15px)', 'बड़ा (15px)') },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateFormat('fontSize', opt.id)}
                      className={cn(
                        'h-9 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <VFFormLabel className="mb-0">{t('Question Spacing', 'प्रश्नों के बीच दूरी')}</VFFormLabel>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { id: 'tight', label: t('Tight', 'कम') },
                      { id: 'normal', label: t('Normal', 'सामान्य') },
                      { id: 'spacious', label: t('Wide', 'ज़्यादा') },
                    ] as const).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateFormat('spacing', opt.id)}
                        className={cn(
                          'h-9 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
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

                <div className="space-y-1.5">
                  <VFFormLabel className="mb-0">{t('Page Margins', 'पेज मार्जिन')}</VFFormLabel>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { id: 'narrow', label: t('Narrow', 'कम') },
                      { id: 'normal', label: t('Normal', 'सामान्य') },
                      { id: 'wide', label: t('Wide', 'ज़्यादा') },
                    ] as const).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateFormat('margin', opt.id)}
                        className={cn(
                          'h-9 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
                          draft.format.margin === opt.id
                            ? 'bg-primary text-white border-primary'
                            : 'bg-white text-foreground border-border hover:bg-slate-50',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <VFFormLabel className="mb-0">{t('Default Diagram Alignment', 'डायग्राम डिफ़ॉल्ट संरेखण')}</VFFormLabel>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'left', label: t('Left', 'बाएँ') },
                    { id: 'center', label: t('Center', 'केंद्र') },
                    { id: 'right', label: t('Right', 'दाएँ') },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateFormat('imageAlign', opt.id)}
                      className={cn(
                        'h-9 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
                        draft.format.imageAlign === opt.id
                          ? 'bg-primary text-white border-primary'
                          : 'bg-white text-foreground border-border hover:bg-slate-50',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-border/70">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.format.showRollNo}
                    onChange={(e) => updateFormat('showRollNo', e.target.checked)}
                    className="h-4 w-4 rounded-[3px] accent-primary"
                  />
                  {t('Show Roll No. line in header', 'हेडर में रोल नं. लाइन दिखाएं')}
                </label>
                <label className="flex items-center gap-2.5 text-xs font-semibold text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.format.showInstructions}
                    onChange={(e) => updateFormat('showInstructions', e.target.checked)}
                    className="h-4 w-4 rounded-[3px] accent-primary"
                  />
                  {t('Show General Instructions box', 'सामान्य निर्देश बॉक्स दिखाएं')}
                </label>
                <label className="flex items-center gap-2.5 text-xs font-semibold text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.format.showSections}
                    onChange={(e) => updateFormat('showSections', e.target.checked)}
                    className="h-4 w-4 rounded-[3px] accent-primary"
                  />
                  {t('Show Section headings', 'सेक्शन शीर्षक दिखाएं')}
                </label>
                <label className="flex items-center gap-2.5 text-xs font-semibold text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.format.showFooter}
                    onChange={(e) => updateFormat('showFooter', e.target.checked)}
                    className="h-4 w-4 rounded-[3px] accent-primary"
                  />
                  {t('Show footer note at bottom', 'नीचे फुटर संदेश दिखाएं')}
                </label>
                {draft.format.showFooter && (
                  <VFInput
                    value={draft.format.footerText}
                    onChange={(e) => updateFormat('footerText', e.target.value)}
                    placeholder="*** Best of Luck ***"
                  />
                )}
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap pt-3 border-t border-border/70">
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px]"
                  leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                  onClick={() => goToStep(2)}
                >
                  {t('Back: Questions', 'वापस: प्रश्न')}
                </VFButton>
                <div className="flex items-center gap-2">
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-[4px]"
                    leftIcon={<Copy className="h-3.5 w-3.5" />}
                    onClick={() => saveCurrentPaper(true)}
                  >
                    {t('Save Copy', 'कॉपी सहेजें')}
                  </VFButton>
                  <VFButton
                    size="sm"
                    className="h-8 rounded-[4px] font-bold"
                    leftIcon={<Printer className="h-3.5 w-3.5" />}
                    onClick={handlePrint}
                  >
                    {t('Print / Save PDF', 'प्रिंट / PDF सेव करें')}
                  </VFButton>
                </div>
              </div>
            </VFCard>
          )}
        </div>

        {/* RIGHT COLUMN: Toggleable Live A4 Paper Preview */}
        {showPreview && (
          <div className="xl:col-span-6 min-h-0 flex flex-col bg-slate-100/80 border border-border rounded-[4px] overflow-hidden">
            <div className="px-3 py-2 bg-white border-b border-border flex items-center justify-between gap-2 text-[11px] text-muted-foreground shrink-0">
              <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-700">
                <FileText className="h-3.5 w-3.5 text-primary" />
                {t('Live A4 Paper Preview', 'लाइव A4 पेपर प्रीव्यू')}
              </span>
              <span className="font-mono font-bold text-foreground">
                {draft.questions.length} Q · {formatTotalMarks(totalMarks)} {t('marks', 'अंक')}
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-4 flex justify-center">
              <div
                style={{
                  fontFamily: fontCss,
                  padding: `${previewPaddingPx}px`,
                }}
                className="w-full max-w-[680px] min-h-[700px] h-fit bg-white border border-slate-300 shadow-sm rounded-[2px] text-slate-900 space-y-3"
              >
                {/* Paper Letterhead */}
                <div className="space-y-2 border-b-2 border-slate-900 pb-2.5">
                  <div className="text-center">
                    <p className="text-base sm:text-lg font-black uppercase tracking-wide">
                      {schoolProfile.name || 'VidyaFloww Academy'}
                    </p>
                    <p className="text-sm font-bold mt-0.5">
                      {draft.title || t('Examination Paper', 'परीक्षा प्रश्न पत्र')}
                    </p>
                  </div>
                  <div className="flex justify-between flex-wrap gap-2 text-xs font-semibold pt-1">
                    <span>Class: {draft.classNameLabel || '—'}</span>
                    <span>Subject: {draft.subject || '—'}</span>
                    <span>Time: {draft.timeAllowed || '—'}</span>
                    <span>Max Marks: {formatTotalMarks(totalMarks)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span>Date: {draft.examDate || '—'}</span>
                    {draft.format.showRollNo && <span>Roll No.: _____________</span>}
                  </div>
                </div>

                {/* Instructions */}
                {draft.format.showInstructions && draft.instructions.trim() && (
                  <div className="border border-slate-400 p-2.5 text-[11.5px] whitespace-pre-wrap leading-relaxed">
                    <strong>General Instructions:</strong>
                    {'\n'}
                    {draft.instructions}
                  </div>
                )}

                {/* Questions */}
                <div style={{ fontSize: `${fontPx}px` }} className="pt-1">
                  {draft.questions.length === 0 ? (
                    <p className="text-center text-xs text-slate-400 font-sans py-10">
                      {t('Add questions in Step 2 to preview them here.', 'प्रीव्यू देखने के लिए चरण 2 में प्रश्न जोड़ें।')}
                    </p>
                  ) : (
                    draft.questions.map((q, idx) => {
                      const showSec =
                        draft.format.showSections && q.section && q.section !== previewSection;
                      if (showSec) previewSection = q.section;
                      const effAlign = q.imageAlign || draft.format.imageAlign;
                      const effWidth = q.imageWidthPct ?? 45;
                      const placement = q.imagePlacement || 'below';
                      const alignClass =
                        effAlign === 'left'
                          ? 'text-left'
                          : effAlign === 'right'
                            ? 'text-right'
                            : 'text-center';

                      const diagramEl = q.imageUrl ? (
                        <div
                          className={cn(placement === 'side' ? 'shrink-0' : 'py-1', alignClass)}
                          style={
                            placement === 'side'
                              ? { width: `${Math.min(55, Math.max(22, effWidth))}%` }
                              : undefined
                          }
                        >
                          <img
                            src={q.imageUrl}
                            alt={q.imageCaption || 'Diagram'}
                            style={{ maxWidth: placement === 'side' ? '100%' : `${effWidth}%` }}
                            className="inline-block max-h-44 object-contain"
                          />
                          {q.imageCaption && (
                            <p className="text-[11px] text-slate-600 font-sans mt-0.5">
                              Fig: {q.imageCaption}
                            </p>
                          )}
                        </div>
                      ) : null;

                      const promptEl = (
                        <div className="flex justify-between gap-3 leading-relaxed flex-1 min-w-0">
                          <span>
                            <strong>Q{idx + 1}.</strong>{' '}
                            {q.prompt || (
                              <span className="text-slate-400 italic font-sans text-xs">
                                {t('(Enter question text)', '(प्रश्न लिखें)')}
                              </span>
                            )}
                          </span>
                          <strong className="shrink-0">[{formatTotalMarks(Number(q.marks) || 0)}]</strong>
                        </div>
                      );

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
                          {placement === 'side' && q.imageUrl ? (
                            <div className="flex items-start gap-3">
                              {promptEl}
                              {diagramEl}
                            </div>
                          ) : (
                            <>
                              {placement === 'above' && diagramEl}
                              {promptEl}
                              {placement === 'below' && diagramEl}
                            </>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Footer */}
                {draft.format.showFooter && draft.format.footerText.trim() && (
                  <div className="pt-4 mt-6 border-t border-slate-300 text-center text-xs font-bold tracking-wider">
                    {draft.format.footerText}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Saved Papers Drawer ── */}
      <VFDrawer
        isOpen={isLibraryOpen}
        onClose={() => setIsLibraryOpen(false)}
        title={t('Saved Exam Papers', 'सहेजे गए परीक्षा पेपर')}
        description={t(
          'Reopen any saved draft stored on this device.',
          'इस डिवाइस पर सहेजे गए किसी भी ड्राफ्ट को फिर से खोलें।',
        )}
        className="max-w-md"
        bodyClassName="p-4"
      >
        {savedPapers.length === 0 ? (
          <VFEmptyState
            compact
            icon={<FolderOpen className="h-5 w-5" />}
            title={t('No saved papers yet', 'अभी कोई पेपर सहेजा नहीं गया')}
            description={t(
              'Click "Save" to keep multiple exam papers for reuse or printing later.',
              'बाद में उपयोग या प्रिंट के लिए "सहेजें" पर क्लिक करें।',
            )}
          />
        ) : (
          <div className="space-y-2.5">
            {savedPapers.map((p) => {
              const pMarks = p.questions.reduce((s, q) => s + (Number(q.marks) || 0), 0);
              const isCurrent = p.id === draft.id;
              return (
                <div
                  key={p.id}
                  className={cn(
                    'border rounded-[4px] p-3 space-y-2 transition-colors',
                    isCurrent ? 'bg-orange-50/50 border-primary/50' : 'bg-white border-border',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-foreground truncate">{p.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {p.classNameLabel} · {p.subject} · {p.questions.length} Q · {formatTotalMarks(pMarks)}m
                      </p>
                    </div>
                    {isCurrent && (
                      <VFBadge variant="primary" className="text-[10px] min-h-[22px] px-1.5 rounded-[3px] shrink-0">
                        {t('Open', 'खुला')}
                      </VFBadge>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/60">
                    <span className="text-[11px] font-mono text-muted-foreground">
                      {new Date(p.updatedAt).toLocaleDateString()}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-xs rounded-[4px]"
                        onClick={() => handleLoadSaved(p)}
                      >
                        {t('Open', 'खोलें')}
                      </VFButton>
                      <VFButton
                        size="sm"
                        variant="danger"
                        className="h-7 px-2 rounded-[4px]"
                        onClick={() => setDeletePaperTarget(p)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </VFButton>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </VFDrawer>

      {/* ── Diagram Library Drawer ── */}
      <DiagramLibraryDrawer
        isOpen={Boolean(diagramTargetId)}
        initialMeta={diagramEditMeta}
        onClose={() => {
          setDiagramTargetId(null);
          setDiagramEditMeta(null);
        }}
        onInsert={(dataUrl, caption, meta) => {
          if (diagramTargetId) {
            updateQuestion(diagramTargetId, {
              imageUrl: dataUrl,
              imageCaption: caption,
              imageWidthPct: activeDiagramQuestion?.imageWidthPct ?? 45,
              imagePlacement: activeDiagramQuestion?.imagePlacement || 'below',
              diagramMeta: meta,
            });
          }
        }}
      />

      {/* ── Delete Saved Paper Confirm Modal ── */}
      <VFConfirmDialog
        isOpen={Boolean(deletePaperTarget)}
        onClose={() => setDeletePaperTarget(null)}
        onConfirm={handleConfirmDeleteSaved}
        title={t('Delete Saved Paper?', 'सहेजा गया पेपर हटाएं?')}
        description={
          deletePaperTarget
            ? `"${deletePaperTarget.title}" will be permanently removed from your saved papers.`
            : ''
        }
        confirmLabel={t('Delete', 'हटाएं')}
        variant="danger"
      />
      <UnsavedChangesDialog
        guard={unsavedGuard}
        saveLabel={t('Save & Leave', 'सहेजें और जाएँ')}
      />
    </div>
  );
}
