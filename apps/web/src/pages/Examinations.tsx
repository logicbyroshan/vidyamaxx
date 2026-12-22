import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  cn,
} from '@vidyafloww/ui';
import { ClipboardCheck, FileText } from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { PaperDesigner } from '../components/examinations/PaperDesigner';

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

const base = '/api/v1/examinations/';
const list = 'cycles/';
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
  const [activeTab, setActiveTab] = useState<'paper' | 'marks'>('paper');

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-[4px] border border-border/70">
          {([
            {
              id: 'paper',
              label: t('Paper Format & Designer', 'पेपर फ़ॉर्मेट और डिज़ाइनर'),
              icon: <FileText className="h-3.5 w-3.5" />,
            },
            {
              id: 'marks',
              label: t('Check & Marks', 'जाँच और अंक'),
              icon: <ClipboardCheck className="h-3.5 w-3.5" />,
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

      {activeTab === 'paper' ? (
        <PaperDesigner />
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
          <MarksLedger />
        </div>
      )}
    </VFPageContainer>
  );
}

function MarksLedger() {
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
            {t('New Exam Cycle', 'नई परीक्षा चक्र')}
          </h2>
          <form className={layout} onSubmit={save(list)}>
            {field('code', t('Code', 'कोड'))}
            {field('name', t('Exam Name', 'परीक्षा का नाम'))}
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
            title={t('No exams scheduled', 'कोई परीक्षा निर्धारित नहीं है')}
            description={t(
              'Exams configured by the school admin appear here for checking and marks entry.',
              'स्कूल एडमिन द्वारा बनाई गई परीक्षाएँ अंक प्रविष्टि के लिए यहाँ दिखेंगी।',
            )}
          />
        ) : (
          <VFTable maxHeight={280}>
            <VFTableHead>
              <VFTableRow>
                {[
                  t('Code', 'कोड'),
                  t('Exam', 'परीक्षा'),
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
