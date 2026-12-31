import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { showToast } from '../layouts/ToastContainer';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFConfirmDialog,
  VFEmptyState,
  VFInput,
  VFLoadingSkeleton,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTextarea,
} from '@vidyafloww/ui';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';

type Question = { label: string; required: boolean; options: string[] };
type DraftQuestion = {
  label: string;
  required: boolean;
  type: 'text' | 'choice';
  choices: string;
};
type Survey = {
  id: string;
  title: string;
  audience: string;
  questions: Question[];
  closed: boolean;
  submitted: boolean;
  responses_count?: number;
};

const base = '/api/v1/forms/';
const blank = (): DraftQuestion => ({ label: '', required: true, type: 'text', choices: '' });

const ADMIN_ROLES: readonly string[] = [
  ROLES.SCHOOL_ADMIN,
  ROLES.PRINCIPAL,
  ROLES.SCHOOL_EXECUTIVE,
  ROLES.PLATFORM_ADMIN,
  ROLES.PLATFORM_EXECUTIVE,
];

export default function Forms() {
  const member = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const effectiveRoles = getEffectiveRoles(member, memberships);
  const admin = effectiveRoles.some((r) => ADMIN_ROLES.includes(r));
  const scope = [member?.id, member?.school_id, branch, member?.user_type].join('/');
  return member?.school_id ? (
    <Workspace key={scope} scope={scope} admin={admin} />
  ) : null;
}

function Workspace({ scope, admin }: { scope: string; admin: boolean }) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const cache = useQueryClient();
  const key = ['family-forms', scope];

  const forms = useQuery({
    queryKey: key,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Survey[] }>(base, { signal })).data.results,
  });

  const [selected, select] = useState('');
  const [building, build] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [builderAttempted, setBuilderAttempted] = useState(false);
  const [title, setTitle] = useState('');
  const [audience, setAudience] = useState('PARENT');
  const [questions, setQuestions] = useState<DraftQuestion[]>([blank()]);
  const [answers, setAnswers] = useState<string[]>([]);

  const active = forms.data?.find((row) => row.id === selected);

  const results = useQuery({
    queryKey: [...key, selected],
    enabled: admin && !!active && !building,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: string[][] }>(base + selected + '/results/', { signal })).data
        .results,
  });

  const save = useMutation({
    mutationFn: async ({
      method = 'post',
      path,
      body,
    }: {
      method?: 'post' | 'patch' | 'delete';
      path: string;
      body?: unknown;
    }) => {
      if (method === 'patch') {
        return apiClient.patch<Survey>(base + path, body);
      }
      if (method === 'delete') {
        return apiClient.delete(base + path);
      }
      return apiClient.post<Survey>(base + path, body);
    },
    onSuccess: async (res, variables) => {
      if (variables.method === 'delete') {
        select('');
        setConfirmDelete(false);
        showToast({ type: 'success', title: t('Form deleted', 'प्रपत्र हटाया गया') });
      } else if (!variables.path || variables.method === 'patch') {
        const savedId = (res?.data as Survey | undefined)?.id;
        if (savedId) {
          select(savedId);
        }
        setTitle('');
        setQuestions([blank()]);
        setEditingId(null);
        setBuilderAttempted(false);
        build(false);
        showToast({ type: 'success', title: variables.method === 'patch'
            ? t('Form updated', 'प्रपत्र अपडेट किया गया')
            : t('Form published', 'प्रपत्र प्रकाशित किया गया') });
      } else if (variables.path.endsWith('/respond/')) {
        setAnswers([]);
        setSubmitAttempted(false);
        showToast({ type: 'success', title: t('Response submitted', 'उत्तर सबमिट हो गया') });
      } else if (variables.path.endsWith('/close/')) {
        setConfirmClose(false);
        showToast({ type: 'success', title: t('Form closed', 'प्रपत्र बंद किया गया') });
      }
      await cache.invalidateQueries({ queryKey: key });
    },
    onError: (err) => {
      const msg =
        err instanceof Error
          ? err.message
          : t('Unable to complete this action.', 'कार्रवाई विफल रही।');
      showToast({ type: 'error', title: msg });
    },
  });

  const download = useMutation({
    mutationFn: async () => {
      const response = await apiClient.get<Blob>(base + selected + '/results/?download=csv', {
        responseType: 'blob',
      });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(response.data);
      const safeName = (active?.title || 'responses').replace(/[^a-zA-Z0-9_-]/g, '_');
      link.download = `${safeName}_responses.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    },
    onSuccess: () => {
      showToast({ type: 'success', title: t('CSV exported', 'CSV डाउनलोड हो गया') });
    },
    onError: () => {
      showToast({ type: 'error', title: t('Failed to export CSV', 'CSV डाउनलोड विफल') });
    },
  });

  const draft = questions.map((q) => ({
    label: q.label.trim(),
    required: q.required,
    options:
      q.type === 'choice'
        ? q.choices
            .split('\n')
            .map((o) => o.trim())
            .filter(Boolean)
        : [],
  }));

  const invalid =
    !title.trim() ||
    draft.some(
      (q, i) =>
        !q.label ||
        (questions[i].type === 'choice' && q.options.length < 2) ||
        q.options.length > 20 ||
        new Set(q.options).size !== q.options.length ||
        q.options.some((o) => o.length > 80),
    ) ||
    new Set(draft.map((q) => q.label.toLowerCase())).size !== draft.length;

  function open(id: string) {
    select(id);
    build(!id);
    if (!id) {
      setEditingId(null);
      setTitle('');
      setAudience('PARENT');
      setQuestions([blank()]);
    }
    setAnswers([]);
    setConfirmClose(false);
    setConfirmDelete(false);
    setSubmitAttempted(false);
    setBuilderAttempted(false);
    save.reset();
    download.reset();
  }

  function startEdit(form: Survey, asDuplicate = false) {
    setEditingId(asDuplicate ? null : form.id);
    setTitle(asDuplicate ? `${t('Copy of', 'प्रतिलिपि:')} ${form.title}`.slice(0, 180) : form.title);
    setAudience(form.audience);
    setQuestions(
      form.questions.map((q) => ({
        label: q.label,
        required: q.required,
        type: q.options.length > 0 ? 'choice' : 'text',
        choices: q.options.join('\n'),
      })),
    );
    setBuilderAttempted(false);
    build(true);
  }

  const audienceLabel = (aud: string) => {
    switch (aud) {
      case 'PARENT':
        return t('Parents', 'अभिभावक');
      case 'STUDENT':
        return t('Students', 'विद्यार्थी');
      case 'TEACHER':
        return t('Teachers', 'शिक्षक');
      case 'ALL':
        return t('All', 'सभी');
      default:
        return aud;
    }
  };

  const q = search.trim().toLowerCase();
  const visibleForms = (forms.data ?? []).filter(
    (f) => !q || f.title.toLowerCase().includes(q),
  );

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <VFSearchBar
          size="sm"
          className="w-full sm:w-64"
          value={search}
          onChange={setSearch}
          onSearch={setSearch}
          placeholder={t('Search forms…', 'प्रपत्र खोजें…')}
          showShortcut={false}
        />
        <div className="flex items-center gap-2">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            onClick={() => void cache.invalidateQueries({ queryKey: key })}
          >
            {t('Refresh', 'रीफ़्रेश')}
          </VFButton>
          {admin && (
            <VFButton
              size="sm"
              className="h-8 rounded-[4px] font-bold"
              disabled={save.isPending}
              onClick={() => open('')}
            >
              {t('New form', 'नया प्रपत्र')}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>

      {(forms.isError || results.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {t(
            'Unable to load forms. Refresh and check your permissions.',
            'प्रपत्र लोड नहीं हो सके। रीफ़्रेश करें और अनुमतियाँ जाँचें।',
          )}
        </p>
      )}

      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[280px_1fr] gap-2.5 overflow-hidden">
        <VFCard
          className="h-full min-h-0 flex flex-col overflow-hidden"
          bodyClassName="p-0 flex-1 min-h-0 overflow-y-auto no-scrollbar divide-y divide-border"
        >
          {forms.isPending ? (
            <div className="p-4 space-y-2.5">
              <VFLoadingSkeleton className="h-12 w-full" />
              <VFLoadingSkeleton className="h-12 w-full" />
              <VFLoadingSkeleton className="h-12 w-full" />
            </div>
          ) : (
            !visibleForms.length && (
              <div className="p-3">
                <VFEmptyState
                  compact
                  title={t('No forms available', 'कोई प्रपत्र उपलब्ध नहीं')}
                  description={
                    q
                      ? t('No forms match your search.', 'खोज से मेल खाने वाला कोई प्रपत्र नहीं मिला।')
                      : t(
                          'Forms published for your school will appear here.',
                          'आपके विद्यालय के लिए प्रकाशित प्रपत्र यहाँ दिखेंगे।',
                        )
                  }
                />
              </div>
            )
          )}
          {visibleForms.map((f) => (
            <button
              type="button"
              className={
                'block w-full p-3.5 text-left break-words hover:bg-muted/60 transition-colors cursor-pointer ' +
                (selected === f.id && !building ? 'bg-muted/80 border-l-2 border-l-primary' : '')
              }
              key={f.id}
              disabled={save.isPending}
              onClick={() => open(f.id)}
            >
              <strong className="text-sm leading-snug block">{f.title}</strong>
              <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                {admin && (
                  <>
                    <span className="text-[11px] text-muted-foreground">
                      {audienceLabel(f.audience)}
                    </span>
                    <span className="text-[11px] font-mono text-muted-foreground">
                      · {f.responses_count ?? 0} {t('resp', 'उत्तर')}
                    </span>
                  </>
                )}
                <VFBadge
                  variant={f.closed ? 'outline' : f.submitted ? 'success' : 'warning'}
                  className="text-[10px]"
                >
                  {f.closed
                    ? t('Closed', 'बंद')
                    : f.submitted
                      ? t('Submitted', 'प्रस्तुत')
                      : t('Open', 'खुला')}
                </VFBadge>
              </div>
            </button>
          ))}
        </VFCard>

        <VFCard
          className="h-full min-h-0 flex flex-col overflow-hidden min-w-0"
          bodyClassName="p-5 flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4"
        >
          {building && admin ? (
            <form
              className="space-y-2.5"
              onSubmit={(e) => {
                e.preventDefault();
                setBuilderAttempted(true);
                if (invalid) {
                  showToast({ type: 'warning', title: t(
                      'Please fix the highlighted form fields before saving.',
                      'सहेजने से पहले कृपया फ़ॉर्म की त्रुटियाँ ठीक करें।',
                    ) });
                  return;
                }
                if (editingId) {
                  save.mutate({
                    method: 'patch',
                    path: `${editingId}/`,
                    body: { title: title.trim(), audience, questions: draft },
                  });
                } else {
                  save.mutate({
                    method: 'post',
                    path: '',
                    body: { title: title.trim(), audience, questions: draft },
                  });
                }
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold">
                  {editingId
                    ? t('Edit Form', 'प्रपत्र संपादित करें')
                    : t('Create New Form', 'नया प्रपत्र बनाएँ')}
                </h2>
                {active && (
                  <VFButton
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-[4px]"
                    onClick={() => {
                      build(false);
                      setEditingId(null);
                    }}
                  >
                    {t('Cancel', 'रद्द करें')}
                  </VFButton>
                )}
              </div>

              <VFInput
                label={t('Title', 'शीर्षक')}
                required
                maxLength={180}
                value={title}
                error={
                  builderAttempted && !title.trim()
                    ? t('Title is required.', 'शीर्षक आवश्यक है।')
                    : undefined
                }
                onChange={(e) => setTitle(e.target.value)}
              />
              <VFSelect
                label={t('Audience', 'समूह')}
                size="sm"
                value={audience}
                onChange={(e) => setAudience(String(e.target.value))}
                options={[
                  { label: t('Parents', 'अभिभावक'), value: 'PARENT' },
                  { label: t('Students', 'विद्यार्थी'), value: 'STUDENT' },
                  { label: t('Teachers', 'शिक्षक'), value: 'TEACHER' },
                  { label: t('All Community', 'सभी'), value: 'ALL' },
                ]}
              />

              {questions.map((questionItem, i) => {
                const patch = (v: Partial<DraftQuestion>) =>
                  setQuestions(questions.map((item, j) => (j === i ? { ...item, ...v } : item)));
                const parsedOpts = questionItem.choices
                  .split('\n')
                  .map((o) => o.trim())
                  .filter(Boolean);
                const choiceError =
                  builderAttempted &&
                  questionItem.type === 'choice' &&
                  (parsedOpts.length < 2 || new Set(parsedOpts).size !== parsedOpts.length)
                    ? t(
                        'Provide at least 2 distinct choices (one per line).',
                        'कम से कम 2 अलग-अलग विकल्प दें (प्रति पंक्ति एक)।',
                      )
                    : undefined;
                return (
                  <fieldset key={i} className="border border-border p-4 space-y-3 rounded-[4px]">
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-3">
                      <VFInput
                        label={`${t('Question', 'प्रश्न')} ${i + 1}`}
                        required
                        maxLength={160}
                        value={questionItem.label}
                        error={
                          builderAttempted && !questionItem.label.trim()
                            ? t('Question label is required.', 'प्रश्न आवश्यक है।')
                            : undefined
                        }
                        onChange={(e) => patch({ label: e.target.value })}
                      />
                      <VFSelect
                        label={t('Answer type', 'उत्तर प्रकार')}
                        size="sm"
                        value={questionItem.type}
                        onChange={(e) =>
                          patch({ type: e.target.value === 'choice' ? 'choice' : 'text' })
                        }
                        options={[
                          { label: t('Free text', 'लिखित उत्तर'), value: 'text' },
                          { label: t('Multiple choice', 'बहुविकल्पीय'), value: 'choice' },
                        ]}
                      />
                    </div>
                    {questionItem.type === 'choice' && (
                      <VFTextarea
                        label={t(
                          'Choices, one per line (2–20)',
                          'विकल्प, प्रति पंक्ति एक (2–20)',
                        )}
                        rows={3}
                        value={questionItem.choices}
                        error={choiceError}
                        onChange={(e) => patch({ choices: e.target.value })}
                      />
                    )}
                    <div className="flex items-center justify-between">
                      <VFCheckbox
                        label={t('Required', 'अनिवार्य')}
                        checked={questionItem.required}
                        onChange={(e) => patch({ required: e.target.checked })}
                      />
                      <VFButton
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-[4px]"
                        disabled={questions.length === 1}
                        onClick={() => setQuestions(questions.filter((_, j) => i !== j))}
                      >
                        {t('Remove', 'हटाएँ')}
                      </VFButton>
                    </div>
                  </fieldset>
                );
              })}

              {builderAttempted && invalid && (
                <p className="text-sm text-destructive">
                  {t(
                    'Enter unique question labels and distinct choices up to 80 characters each.',
                    'अलग-अलग प्रश्न और अधिकतम 80 अक्षरों के अलग-अलग विकल्प लिखें।',
                  )}
                </p>
              )}

              <div className="flex gap-2">
                <VFButton
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px]"
                  disabled={questions.length >= 30}
                  onClick={() => setQuestions([...questions, blank()])}
                >
                  {t('Add question', 'प्रश्न जोड़ें')}
                </VFButton>
                <VFButton
                  type="submit"
                  size="sm"
                  className="h-8 rounded-[4px] font-bold"
                  isLoading={save.isPending}
                >
                  {editingId ? t('Save changes', 'बदलाव सहेजें') : t('Publish', 'प्रकाशित करें')}
                </VFButton>
              </div>
            </form>
          ) : active ? (
            <>
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div>
                  <h2 className="font-bold text-base break-words">{active.title}</h2>
                  <div className="mt-1 flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
                    <span>{audienceLabel(active.audience)}</span>
                    <VFBadge
                      variant={active.closed ? 'outline' : active.submitted ? 'success' : 'warning'}
                      className="text-[10px]"
                    >
                      {active.closed
                        ? t('Closed', 'बंद')
                        : active.submitted
                          ? t('Submitted', 'प्रस्तुत')
                          : t('Open', 'खुला')}
                    </VFBadge>
                  </div>
                </div>
              </div>

              {admin ? (
                <>
                  <div className="flex items-center gap-2 flex-wrap">
                    <VFButton
                      size="sm"
                      className="h-8 rounded-[4px] font-bold"
                      disabled={download.isPending || !results.data?.length}
                      onClick={() => download.mutate()}
                    >
                      {t('Export CSV', 'CSV डाउनलोड करें')}
                    </VFButton>
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-[4px]"
                      disabled={save.isPending}
                      onClick={() => startEdit(active, false)}
                    >
                      {t('Edit', 'संपादित करें')}
                    </VFButton>
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-[4px]"
                      disabled={save.isPending}
                      onClick={() => startEdit(active, true)}
                    >
                      {t('Duplicate', 'डुप्लिकेट')}
                    </VFButton>
                    {!active.closed ? (
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-[4px]"
                        disabled={save.isPending}
                        onClick={() => setConfirmClose(true)}
                      >
                        {t('Close form', 'प्रपत्र बंद करें')}
                      </VFButton>
                    ) : (
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-[4px]"
                        disabled={save.isPending}
                        onClick={() =>
                          save.mutate({
                            method: 'patch',
                            path: `${active.id}/`,
                            body: { closed: false },
                          })
                        }
                      >
                        {t('Reopen form', 'पुनः खोलें')}
                      </VFButton>
                    )}
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-[4px] text-destructive hover:text-destructive"
                      disabled={save.isPending}
                      onClick={() => setConfirmDelete(true)}
                    >
                      {t('Delete', 'हटाएँ')}
                    </VFButton>
                  </div>

                  <div className="flex items-center gap-2 text-sm font-medium">
                    <span>{t('Responses', 'उत्तर')}</span>
                    <VFBadge variant="outline" className="font-mono text-xs">
                      {results.data?.length ?? active.responses_count ?? 0}
                    </VFBadge>
                  </div>

                  {results.isPending ? (
                    <div className="space-y-2">
                      <VFLoadingSkeleton className="h-10 w-full" />
                      <VFLoadingSkeleton className="h-10 w-full" />
                    </div>
                  ) : !results.data?.length ? (
                    <VFEmptyState
                      compact
                      title={t('No responses yet', 'अभी तक कोई उत्तर नहीं')}
                      description={t(
                        'Submitted responses will appear in this matrix.',
                        'प्राप्त उत्तर इस तालिका में दिखेंगे।',
                      )}
                    />
                  ) : (
                    <VFTable>
                      <VFTableHead>
                        <VFTableRow>
                          <VFTableHeaderCell width="3rem" align="center">
                            #
                          </VFTableHeaderCell>
                          {active.questions.map((qItem) => (
                            <VFTableHeaderCell minWidth="10rem" key={qItem.label}>
                              {qItem.label}
                            </VFTableHeaderCell>
                          ))}
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {results.data.map((row, i) => (
                          <VFTableRow key={i}>
                            <VFTableCell align="center" className="font-mono text-xs text-muted-foreground">
                              {i + 1}
                            </VFTableCell>
                            {row.map((cell, j) => (
                              <VFTableCell
                                maxWidth="20rem"
                                className="whitespace-normal break-words"
                                key={j}
                              >
                                {cell || '—'}
                              </VFTableCell>
                            ))}
                          </VFTableRow>
                        ))}
                      </VFTableBody>
                    </VFTable>
                  )}
                </>
              ) : active.submitted ? (
                <div className="rounded-[4px] border border-emerald-200 bg-emerald-50/70 p-4 text-sm font-semibold text-emerald-900">
                  {t('Your response has been received. Thank you!', 'आपका उत्तर प्राप्त हो गया है। धन्यवाद!')}
                </div>
              ) : (
                <form
                  className="space-y-2.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const missingRequired = active.questions.some(
                      (qItem, i) => qItem.required && !(answers[i] ?? '').trim(),
                    );
                    if (missingRequired) {
                      setSubmitAttempted(true);
                      showToast({ type: 'warning', title: t('Please answer all required questions.', 'कृपया सभी अनिवार्य प्रश्नों के उत्तर दें।') });
                      return;
                    }
                    setSubmitAttempted(false);
                    save.mutate({
                      method: 'post',
                      path: active.id + '/respond/',
                      body: { answers: active.questions.map((_, i) => answers[i] ?? '') },
                    });
                  }}
                >
                  {active.questions.map((qItem, i) => {
                    const value = answers[i] ?? '';
                    const missingError =
                      submitAttempted && qItem.required && !value.trim()
                        ? t('This field is required.', 'यह फ़ील्ड आवश्यक है।')
                        : undefined;
                    const updateAnswer = (nextVal: string) => {
                      const next = [...answers];
                      next[i] = nextVal;
                      setAnswers(next);
                    };
                    return qItem.options.length ? (
                      <VFSelect
                        key={i}
                        label={qItem.label}
                        required={qItem.required}
                        size="sm"
                        value={value}
                        error={missingError}
                        onChange={(e) => updateAnswer(String(e.target.value))}
                        options={[
                          { label: '—', value: '' },
                          ...qItem.options.map((o) => ({ label: o, value: o })),
                        ]}
                      />
                    ) : (
                      <VFTextarea
                        key={i}
                        label={qItem.label}
                        required={qItem.required}
                        maxLength={1500}
                        rows={3}
                        value={value}
                        error={missingError}
                        onChange={(e) => updateAnswer(e.target.value)}
                      />
                    );
                  })}
                  <VFButton
                    type="submit"
                    size="sm"
                    className="h-8 rounded-[4px] font-bold"
                    isLoading={save.isPending}
                  >
                    {t('Submit response', 'उत्तर भेजें')}
                  </VFButton>
                </form>
              )}
            </>
          ) : (
            <VFEmptyState
              compact
              title={t('No form selected', 'कोई प्रपत्र चयनित नहीं')}
              description={t('Choose a form to open it.', 'खोलने के लिए प्रपत्र चुनें।')}
            />
          )}
        </VFCard>
      </div>

      <VFConfirmDialog
        isOpen={confirmClose}
        onClose={() => {
          if (!save.isPending) setConfirmClose(false);
        }}
        onConfirm={() => {
          if (!active) return;
          save.mutate({ method: 'post', path: active.id + '/close/', body: {} });
        }}
        variant="danger"
        isLoading={save.isPending}
        title={t('Close Form', 'प्रपत्र बंद करें')}
        description={t(
          'Stop accepting new responses for this form?',
          'इस प्रपत्र के लिए नए उत्तर स्वीकार करना बंद करें?',
        )}
        confirmLabel={t('Close form', 'प्रपत्र बंद करें')}
        cancelLabel={t('Cancel', 'रद्द करें')}
      />

      <VFConfirmDialog
        isOpen={confirmDelete}
        onClose={() => {
          if (!save.isPending) setConfirmDelete(false);
        }}
        onConfirm={() => {
          if (!active) return;
          save.mutate({ method: 'delete', path: `${active.id}/` });
        }}
        variant="danger"
        isLoading={save.isPending}
        title={t('Delete Form', 'प्रपत्र हटाएँ')}
        description={t(
          'Permanently delete this form and all collected responses?',
          'इस प्रपत्र और सभी एकत्रित उत्तरों को स्थायी रूप से हटाएँ?',
        )}
        confirmLabel={t('Delete', 'हटाएँ')}
        cancelLabel={t('Cancel', 'रद्द करें')}
      />
    </VFPageContainer>
  );
}
