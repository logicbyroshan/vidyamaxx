import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { escapeHtml } from '@vidyafloww/utils';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFInput,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import { ClipboardCheck, FileText, Printer } from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';

type Student = {
  id: string;
  admission_number: string;
  full_name: string;
  class_section_label: string;
};

type Row = {
  id: string;
  code: string;
  name: string;
  term_label: string;
  start_date: string;
  end_date: string;
  weightage_pct: number;
  is_marks_locked: boolean;
  is_published: boolean;
  status: string;
};

type Mark = {
  id: string;
  student_name: string;
  admission_number: string;
  class_section_label: string;
  subject_code: string;
  subject_name: string;
  theory_marks: string;
  max_theory_marks: string;
  practical_marks: string;
  max_practical_marks: string;
  total_marks: string;
  max_total_marks: string;
  grade: string;
  is_absent: boolean;
  is_locked: boolean;
  remarks: string;
};

type BankQuestion = {
  id: string;
  subject: string;
  class_section: string;
  topic: string;
  difficulty: string;
  prompt: string;
  choices: string[];
  marks: number;
};

const base = '/api/v1/examinations/';
const list = 'cycles/';
const QUESTION_BANK_URL = '/examinations/question-bank/';
const style =
  'w-full h-9 border border-border bg-background rounded-[4px] px-3 text-sm font-normal';

export default function Examinations() {
  const { lang } = useTranslation();
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);

  if (!membership?.school_id) {
    return (
      <VFPageContainer>
        <p className="text-sm text-muted-foreground">
          {lang === 'hi'
            ? 'परीक्षा एवं प्रश्न पत्र देखने के लिए कृपया एक विद्यालय चुनें।'
            : 'Please select a school to view examinations.'}
        </p>
      </VFPageContainer>
    );
  }

  return (
    <ExaminationsWorkspace
      key={JSON.stringify([
        membership.tenant_id,
        membership.school_id,
        membership.id,
        branch,
      ])}
    />
  );
}

function ExaminationsWorkspace() {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const [activeTab, setActiveTab] = useState<'cycles' | 'paper-builder'>('cycles');

  return (
    <VFPageContainer className="overflow-y-auto no-scrollbar">
      <VFPageToolbar>
        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-[4px] border border-border/70">
          {([
            {
              id: 'cycles',
              label: t('Exam Papers & Marks', 'परीक्षा एवं अंक'),
              icon: <ClipboardCheck className="h-3.5 w-3.5" />,
            },
            {
              id: 'paper-builder',
              label: t('Paper Builder', 'प्रश्न पत्र निर्माता'),
              icon: <FileText className="h-3.5 w-3.5" />,
            },
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={cn(
                'px-3 py-1.5 text-xs font-bold rounded-[3px] transition-colors flex items-center gap-1.5 cursor-pointer',
                activeTab === item.id
                  ? 'bg-white text-foreground shadow-xs border border-border/80'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      </VFPageToolbar>

      {activeTab === 'paper-builder' ? <PaperBuilderPanel /> : <Ledger />}
    </VFPageContainer>
  );
}

function PaperBuilderPanel() {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const schoolProfile = useGlobalStore((s) => s.schoolProfile);
  const scope = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);

  const [paperTitle, setPaperTitle] = useState('Term 1 Examination Paper');
  const [paperClass, setPaperClass] = useState('Class 10-A');
  const [paperSubject, setPaperSubject] = useState('Mathematics');
  const [paperDuration, setPaperDuration] = useState('3 Hours');
  const [instructions, setInstructions] = useState(
    '1. All questions are compulsory.\n2. Marks are indicated against each question.\n3. Write neat and legible answers.',
  );
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const bankQuery = useQuery({
    queryKey: [QUESTION_BANK_URL, scope?.tenant_id, scope?.school_id, scope?.id, branch],
    gcTime: 0,
    enabled: Boolean(scope?.school_id),
    queryFn: async ({ signal }) =>
      extractApiList<BankQuestion>(await apiClient.get(QUESTION_BANK_URL, { signal })),
  });

  const questions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (bankQuery.data ?? []).filter((item) => {
      if (!q) return true;
      return (
        item.prompt.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.class_section.toLowerCase().includes(q)
      );
    });
  }, [bankQuery.data, search]);

  const selectedQuestions = useMemo(
    () => (bankQuery.data ?? []).filter((item) => selectedIds.includes(item.id)),
    [bankQuery.data, selectedIds],
  );

  const totalMarks = selectedQuestions.reduce((sum, q) => sum + (q.marks || 1), 0);

  const toggleQuestion = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handlePrintPaper = () => {
    if (selectedQuestions.length === 0) return;
    const printWin = window.open('', '_blank', 'noopener,noreferrer');
    if (!printWin) return;
    const questionHtml = selectedQuestions
      .map(
        (q, idx) => `
          <div style="margin-bottom:16px;page-break-inside:avoid;">
            <div style="display:flex;justify-content:space-between;gap:12px;font-weight:600;margin-bottom:6px;">
              <span>Q${idx + 1}. ${escapeHtml(q.prompt)}</span>
              <span style="white-space:nowrap;">[${escapeHtml(String(q.marks || 1))} mark${(q.marks || 1) > 1 ? 's' : ''}]</span>
            </div>
            ${
              q.choices?.length
                ? `<ol type="a" style="margin:4px 0 0 22px;padding:0;line-height:1.6;">
                    ${q.choices.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}
                   </ol>`
                : ''
            }
          </div>`,
      )
      .join('');
    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${escapeHtml(paperTitle)}</title>
          <style>
            body { font-family: Arial, sans-serif; color: #111; padding: 32px; max-width: 820px; margin: 0 auto; }
            .hdr { text-align: center; border-bottom: 2px solid #111; padding-bottom: 12px; margin-bottom: 16px; }
            .school { font-size: 20px; font-weight: 800; letter-spacing: 0.5px; text-transform: uppercase; }
            .title { font-size: 16px; font-weight: 700; margin-top: 6px; }
            .meta { display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; margin: 12px 0; }
            .inst { border: 1px solid #ccc; padding: 10px 14px; font-size: 12px; white-space: pre-wrap; margin-bottom: 20px; }
            @media print { body { padding: 16px; } }
          </style>
        </head>
        <body>
          <div class="hdr">
            <div class="school">${escapeHtml(schoolProfile.name || 'VidyaFloww Academy')}</div>
            <div class="title">${escapeHtml(paperTitle)}</div>
          </div>
          <div class="meta">
            <span>Class: ${escapeHtml(paperClass)}</span>
            <span>Subject: ${escapeHtml(paperSubject)}</span>
            <span>Time: ${escapeHtml(paperDuration)}</span>
            <span>Max Marks: ${escapeHtml(String(totalMarks))}</span>
          </div>
          <div class="inst"><strong>General Instructions:</strong>\n${escapeHtml(instructions)}</div>
          ${questionHtml}
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  return (
    <div className="space-y-3">
      <VFCard bodyClassName="space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="font-bold text-sm text-foreground">
              {t('Offline Exam Paper Details', 'ऑफ़लाइन प्रश्न पत्र विवरण')}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t(
                'Configure header details and select questions from your Question Bank to generate a printable exam paper.',
                'प्रिंट करने योग्य प्रश्न पत्र तैयार करने के लिए विवरण भरें और प्रश्न बैंक से प्रश्न चुनें।',
              )}
            </p>
          </div>
          <VFButton
            size="sm"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            disabled={selectedQuestions.length === 0}
            onClick={handlePrintPaper}
          >
            {t('Print Exam Paper', 'प्रश्न पत्र प्रिंट करें')} ({totalMarks} {t('marks', 'अंक')})
          </VFButton>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <VFInput
            label={t('Paper Title', 'पेपर शीर्षक')}
            value={paperTitle}
            onChange={(e) => setPaperTitle(e.target.value)}
          />
          <VFInput
            label={t('Class / Section', 'कक्षा / वर्ग')}
            value={paperClass}
            onChange={(e) => setPaperClass(e.target.value)}
          />
          <VFInput
            label={t('Subject', 'विषय')}
            value={paperSubject}
            onChange={(e) => setPaperSubject(e.target.value)}
          />
          <VFInput
            label={t('Time Allowed', 'समय अवधि')}
            value={paperDuration}
            onChange={(e) => setPaperDuration(e.target.value)}
          />
        </div>

        <VFTextarea
          label={t('General Instructions', 'सामान्य निर्देश')}
          rows={3}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
        />
      </VFCard>

      <VFCard bodyClassName="space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-sm text-foreground">
              {t('Select Questions from Bank', 'प्रश्न बैंक से प्रश्न चुनें')}
            </h3>
            <VFBadge variant="outline" className="text-xs">
              {selectedQuestions.length} {t('selected', 'चयनित')} · {totalMarks} {t('marks', 'अंक')}
            </VFBadge>
          </div>
          <div className="w-full sm:w-64">
            <VFSearchBar
              size="sm"
              showShortcut={false}
              value={search}
              onChange={(v) => setSearch(v)}
              onSearch={(v) => setSearch(v)}
              placeholder={t('Filter questions...', 'प्रश्न खोजें...')}
            />
          </div>
        </div>

        {bankQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">{t('Loading questions…', 'प्रश्न लोड हो रहे हैं…')}</p>
        ) : questions.length === 0 ? (
          <VFEmptyState
            compact
            icon={<FileText className="h-5 w-5" />}
            title={t('No Question Bank Items Found', 'प्रश्न बैंक में कोई प्रश्न नहीं मिला')}
            description={t(
              'Add questions under Tests & Quizzes → Question Bank to assemble printable exam papers here.',
              'प्रश्न पत्र तैयार करने के लिए टेस्ट और क्विज़ → प्रश्न बैंक में प्रश्न जोड़ें।',
            )}
          />
        ) : (
          <div className="space-y-2 max-h-[360px] overflow-y-auto no-scrollbar pr-1">
            {questions.map((q) => {
              const checked = selectedIds.includes(q.id);
              return (
                <label
                  key={q.id}
                  className={`flex items-start gap-3 p-3 rounded-[4px] border cursor-pointer transition-colors ${
                    checked ? 'bg-orange-50/60 border-primary/50' : 'bg-white border-border hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleQuestion(q.id)}
                    className="mt-1 h-4 w-4 rounded-sm border-border accent-primary"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">{q.prompt}</span>
                      <VFBadge variant="outline" className="text-[11px] shrink-0 font-mono">
                        {q.marks || 1}m
                      </VFBadge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {q.subject} · {q.class_section} · {q.topic || q.difficulty}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </VFCard>
    </div>
  );
}

function Ledger() {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const queryClient = useQueryClient();
  const scope = useGlobalStore((s) => s.activeMembership);
  const isTeacher = scope?.user_type === 'STAFF';
  const branch = useGlobalStore((s) => s.activeBranchId);
  const key = [base, scope?.tenant_id, scope?.school_id, scope?.id, branch];

  const [selected, select] = useState('');
  const [search, filter] = useState('');

  useEffect(() => {
    return () => {
      queryClient.removeQueries({ queryKey: [base] });
    };
  }, [queryClient]);

  const rows = useQuery({
    queryKey: key,
    gcTime: 0,
    enabled: Boolean(scope?.school_id),
    queryFn: async ({ signal }) =>
      extractApiList<Row>(await apiClient.get(base + list, { signal })),
  });
  const current = rows.data?.find((r) => r.id === selected);

  const marks = useQuery({
    queryKey: [...key, 'marks', selected],
    gcTime: 0,
    enabled: Boolean(scope?.school_id && current),
    queryFn: async ({ signal }) =>
      extractApiList<Mark>(
        await apiClient.get(base + 'marks/', {
          signal,
          params: { examination: selected },
        }),
      ),
  });

  const write = useMutation({
    retry: false,
    mutationFn: async ({
      form,
      path,
    }: {
      form: HTMLFormElement;
      path: string;
    }) => {
      const formData = new FormData(form);
      const fields = Object.fromEntries(formData) as Record<string, string>;

      if (path === list) {
        if (fields.end_date < fields.start_date) {
          throw new Error(
            t(
              'End date cannot be earlier than start date.',
              'समाप्ति तिथि आरंभ तिथि से पहले नहीं हो सकती।',
            ),
          );
        }
        const weightage = Number(fields.weightage_pct || '50');
        if (!Number.isFinite(weightage) || weightage < 0 || weightage > 100) {
          throw new Error(
            t(
              'Weightage must be between 0 and 100%.',
              'भारिता 0 और 100% के बीच होनी चाहिए।',
            ),
          );
        }
        await apiClient.post(base + list, {
          code: fields.code.trim(),
          name: fields.name.trim(),
          term_label: (fields.term_label || '').trim() || 'Term 1',
          start_date: fields.start_date,
          end_date: fields.end_date,
          weightage_pct: Math.round(weightage),
        });
      } else if (path.endsWith('/lock/')) {
        const nextLocked = fields.locked === 'true';
        if (
          !window.confirm(
            nextLocked
              ? t(
                  `Lock marks for "${current?.name}"? Marks cannot be edited while locked.`,
                  `क्या "${current?.name}" के अंक लॉक करें? लॉक रहने पर अंक बदले नहीं जा सकेंगे।`,
                )
              : t(
                  `Unlock marks for "${current?.name}"?`,
                  `क्या "${current?.name}" के अंक अनलॉक करें?`,
                ),
          )
        ) {
          return false;
        }
        await apiClient.post(base + path, { locked: nextLocked });
      } else if (path === 'marks/') {
        if (!current) {
          throw new Error(
            t('Select an examination cycle first.', 'पहले एक परीक्षा चुनें।'),
          );
        }
        if (current.is_marks_locked) {
          throw new Error(
            t(
              'Marks entry for this examination is locked.',
              'इस परीक्षा के लिए अंक प्रविष्टि लॉक है।',
            ),
          );
        }

        const admission = (fields.admission_number ?? '').trim();
        const candidates = extractApiList<Student>(
          await apiClient.get('/api/v1/students/', {
            params: { search: admission },
          }),
        ).filter((s) => s.admission_number.trim() === admission);
        const student = candidates[0];
        if (!student || candidates.length !== 1) {
          throw new Error(
            t(
              `Student not found for admission number "${admission}".`,
              `प्रवेश संख्या "${admission}" के लिए विद्यार्थी नहीं मिला।`,
            ),
          );
        }

        const isAbsent = formData.get('is_absent') === 'on';
        const maxTheory = Number(fields.max_theory_marks);
        const maxPractical = Number(fields.max_practical_marks);
        const theory = isAbsent ? 0 : Number(fields.theory_marks);
        const practical = isAbsent ? 0 : Number(fields.practical_marks);

        if (
          !Number.isFinite(maxTheory) ||
          !Number.isFinite(maxPractical) ||
          maxTheory + maxPractical <= 0
        ) {
          throw new Error(
            t(
              'Maximum total marks must be greater than zero.',
              'कुल पूर्णांक शून्य से अधिक होना चाहिए।',
            ),
          );
        }
        if (
          !Number.isFinite(theory) ||
          !Number.isFinite(practical) ||
          theory < 0 ||
          practical < 0 ||
          theory > maxTheory ||
          practical > maxPractical
        ) {
          throw new Error(
            t(
              'Obtained marks must be between 0 and the maximum marks.',
              'प्राप्तांक 0 और पूर्णांक के बीच होने चाहिए।',
            ),
          );
        }

        const classLabel = student.class_section_label || '10-A';
        if (
          !window.confirm(
            [
              student.full_name,
              admission,
              classLabel,
              fields.subject_name.trim(),
              isAbsent
                ? t('Absent', 'अनुपस्थित')
                : `${t('Theory', 'लिखित')}: ${theory}/${maxTheory}, ${t('Practical', 'प्रयोगात्मक')}: ${practical}/${maxPractical}`,
            ].join(' · '),
          )
        ) {
          return false;
        }

        await apiClient.post(base + 'marks/', {
          examination: current.id,
          student: student.id,
          admission_number: admission,
          student_name: student.full_name,
          class_section_label: classLabel,
          subject_code: fields.subject_code.trim(),
          subject_name: fields.subject_name.trim(),
          theory_marks: theory,
          max_theory_marks: maxTheory,
          practical_marks: practical,
          max_practical_marks: maxPractical,
          grade: isAbsent ? 'AB' : (fields.grade || '').trim() || 'A1',
          is_absent: isAbsent,
          remarks: (fields.remarks || '').trim(),
        });
      }
      return true;
    },
    onSuccess: async (changed) => {
      if (!changed) return;
      await Promise.all([rows.refetch(), current ? marks.refetch() : null]);
    },
  });

  const field = (
    name: string,
    label: string,
    type = 'text',
    extra?: {
      required?: boolean;
      defaultValue?: string;
      min?: number;
      max?: number;
      step?: number;
    },
  ) => (
    <label className="text-xs font-semibold space-y-1">
      <span>{label}</span>
      <input
        className={style}
        name={name}
        type={type}
        required={extra?.required ?? true}
        defaultValue={extra?.defaultValue}
        min={type === 'number' ? (extra?.min ?? 0) : undefined}
        max={type === 'number' ? extra?.max : undefined}
        step={type === 'number' ? (extra?.step ?? 0.01) : undefined}
      />
    </label>
  );

  const save = (path: string) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!write.isPending) write.mutate({ form: e.currentTarget, path });
  };

  const cycleStatusLabel = (status: string) => {
    if (status === 'Draft') return t('Draft', 'ड्राफ्ट');
    if (status === 'Scheduled') return t('Scheduled', 'निर्धारित');
    if (status === 'Completed') return t('Completed', 'पूर्ण');
    if (status === 'Published') return t('Published', 'प्रकाशित');
    return status;
  };

  const layout = 'grid grid-cols-2 md:grid-cols-4 gap-3 items-end';
  const submit = (
    <VFButton type="submit" disabled={write.isPending}>
      {t('Save', 'सहेजें')}
    </VFButton>
  );

  const visible = rows.data?.filter((row) =>
    [row.name, row.code, row.term_label]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );

  return (
    <div className="space-y-3">
      {!isTeacher && (
        <VFCard bodyClassName="space-y-3">
          <h2 className="font-bold text-sm text-foreground">
            {t('New Exam Paper / Cycle', 'नई परीक्षा / प्रश्न पत्र')}
          </h2>
          <form className={layout} onSubmit={save(list)}>
            {field('code', t('Code', 'कोड'))}
            {field('name', t('Paper / Exam Name', 'पेपर / परीक्षा का नाम'))}
            {field('term_label', t('Term', 'सत्र'), 'text', {
              defaultValue: 'Term 1',
            })}
            {field('weightage_pct', t('Weightage (%)', 'भारिता (%)'), 'number', {
              min: 0,
              max: 100,
              step: 1,
              defaultValue: '50',
            })}
            {field('start_date', t('Start', 'आरंभ'), 'date')}
            {field('end_date', t('End', 'समाप्ति'), 'date')}
            {submit}
          </form>
        </VFCard>
      )}

      {write.isError && (
        <p role="alert" className="text-sm text-destructive">
          {write.error instanceof Error && write.error.message
            ? write.error.message
            : t(
                'Could not save. Check the values and your permissions.',
                'सहेजा नहीं गया। विवरण और अनुमतियाँ जाँचें।',
              )}
        </p>
      )}
      {!write.isError && write.data && (
        <p role="status" className="text-sm text-emerald-700">
          {t('Saved', 'सहेजा गया')}
        </p>
      )}

      <VFCard bodyClassName="space-y-3">
        <VFSearchBar
          size="sm"
          showShortcut={false}
          placeholder={t(
            'Search by code, name or term',
            'कोड, नाम या सत्र से खोजें',
          )}
          value={search}
          onChange={(v) => filter(v)}
          onSearch={(v) => filter(v)}
        />
        {rows.isError ? (
          <VFButton onClick={() => rows.refetch()}>
            {t('Retry', 'पुनः प्रयास')}
          </VFButton>
        ) : rows.isPending ? (
          <p className="text-sm">{t('Loading…', 'लोड हो रहा है…')}</p>
        ) : !visible?.length ? (
          <VFEmptyState
            compact
            icon={<ClipboardCheck className="h-5 w-5" />}
            title={t('No exam papers scheduled', 'कोई परीक्षा निर्धारित नहीं है')}
            description={t(
              'Exam cycles and papers configured by the school admin appear here for marks entry.',
              'स्कूल एडमिन द्वारा बनाई गई परीक्षाएँ अंक प्रविष्टि के लिए यहाँ दिखेंगी।',
            )}
          />
        ) : (
          <VFTable maxHeight={280}>
            <VFTableHead>
              <VFTableRow>
                {[
                  t('Code', 'कोड'),
                  t('Exam Paper', 'परीक्षा / पेपर'),
                  t('Term', 'सत्र'),
                  t('Dates', 'तिथियाँ'),
                  t('Lock', 'लॉक'),
                  t('Details', 'विवरण'),
                ].map((label) => (
                  <VFTableHeaderCell key={label}>{label}</VFTableHeaderCell>
                ))}
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {visible.map((r) => (
                <VFTableRow key={r.id}>
                  <VFTableCell>{r.code}</VFTableCell>
                  <VFTableCell>
                    {r.name} ({cycleStatusLabel(r.status)})
                  </VFTableCell>
                  <VFTableCell>{r.term_label}</VFTableCell>
                  <VFTableCell>
                    {r.start_date} – {r.end_date}
                  </VFTableCell>
                  <VFTableCell>
                    <VFBadge variant={r.is_marks_locked ? 'danger' : 'success'}>
                      {r.is_marks_locked
                        ? t('Locked', 'लॉक')
                        : t('Open', 'खुला')}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell>
                    <VFButton
                      disabled={write.isPending}
                      onClick={() => {
                        write.reset();
                        select(r.id);
                      }}
                    >
                      {t('Open', 'खोलें')}
                    </VFButton>
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      {current && (
        <VFCard key={current.id} bodyClassName="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">
                {current.name} ({current.code})
              </h2>
              <p className="text-xs text-muted-foreground">
                {current.term_label} · {current.start_date} –{' '}
                {current.end_date} · {current.weightage_pct}%
              </p>
            </div>
            {!isTeacher && (
              <form onSubmit={save(`cycles/${current.id}/lock/`)}>
                <input
                  type="hidden"
                  name="locked"
                  value={String(!current.is_marks_locked)}
                />
                <VFButton type="submit" disabled={write.isPending}>
                  {current.is_marks_locked
                    ? t('Unlock marks', 'अंक अनलॉक करें')
                    : t('Lock marks', 'अंक लॉक करें')}
                </VFButton>
              </form>
            )}
          </div>

          {!current.is_marks_locked && (
            <form className={layout} onSubmit={save('marks/')}>
              {field('admission_number', t('Admission number', 'प्रवेश संख्या'))}
              {field('subject_code', t('Subject code', 'विषय कोड'))}
              {field('subject_name', t('Subject', 'विषय'))}
              {field('grade', t('Grade', 'ग्रेड'), 'text', {
                defaultValue: 'A1',
              })}
              {field('theory_marks', t('Theory', 'लिखित'), 'number', {
                defaultValue: '0',
              })}
              {field(
                'max_theory_marks',
                t('Theory maximum', 'लिखित पूर्णांक'),
                'number',
                { min: 0.01, defaultValue: '80' },
              )}
              {field(
                'practical_marks',
                t('Practical', 'प्रयोगात्मक'),
                'number',
                { defaultValue: '0' },
              )}
              {field(
                'max_practical_marks',
                t('Practical maximum', 'प्रयोगात्मक पूर्णांक'),
                'number',
                { defaultValue: '20' },
              )}
              {field('remarks', t('Remarks', 'टिप्पणी'), 'text', {
                required: false,
              })}
              <label className="flex items-center gap-2 text-xs font-semibold h-9">
                <input type="checkbox" name="is_absent" />
                {t('Absent', 'अनुपस्थित')}
              </label>
              {submit}
            </form>
          )}

          {marks.isError ? (
            <VFButton onClick={() => marks.refetch()}>
              {t('Retry', 'पुनः प्रयास')}
            </VFButton>
          ) : marks.isPending ? (
            <p className="text-sm">{t('Loading…', 'लोड हो रहा है…')}</p>
          ) : !marks.data?.length ? (
            <p className="text-sm text-muted-foreground">
              {t('No marks recorded yet.', 'अभी तक कोई अंक दर्ज नहीं हैं।')}
            </p>
          ) : (
            <VFTable maxHeight={280}>
              <VFTableHead>
                <VFTableRow>
                  {[
                    t('Admission', 'प्रवेश संख्या'),
                    t('Student', 'विद्यार्थी'),
                    t('Subject', 'विषय'),
                    t('Theory', 'लिखित'),
                    t('Practical', 'प्रयोगात्मक'),
                    t('Total', 'कुल'),
                    t('Grade', 'ग्रेड'),
                  ].map((label) => (
                    <VFTableHeaderCell key={label}>{label}</VFTableHeaderCell>
                  ))}
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {marks.data.map((m) => (
                  <VFTableRow key={m.id}>
                    <VFTableCell>{m.admission_number}</VFTableCell>
                    <VFTableCell>
                      {m.student_name}
                      {m.class_section_label
                        ? ` (${m.class_section_label})`
                        : ''}
                    </VFTableCell>
                    <VFTableCell>
                      {m.subject_name} ({m.subject_code})
                    </VFTableCell>
                    <VFTableCell>
                      {m.theory_marks}/{m.max_theory_marks}
                    </VFTableCell>
                    <VFTableCell>
                      {m.practical_marks}/{m.max_practical_marks}
                    </VFTableCell>
                    <VFTableCell>
                      {m.total_marks}/{m.max_total_marks}
                    </VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={m.is_absent ? 'danger' : 'default'}>
                        {m.is_absent ? t('Absent', 'अनुपस्थित') : m.grade}
                      </VFBadge>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}
    </div>
  );
}
