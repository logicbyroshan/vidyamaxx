import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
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
type Survey = {
  id: string;
  title: string;
  audience: string;
  questions: Question[];
  closed: boolean;
  submitted: boolean;
};
const base = '/api/v1/forms/';
const blank = () => ({ label: '', required: true, choices: '' });

export default function Forms() {
  const member = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const effectiveRoles = getEffectiveRoles(member, memberships);
  const scope = [member?.id, member?.school_id, branch, member?.user_type].join('/');
  return member?.school_id ? (
    <Workspace key={scope} scope={scope} admin={effectiveRoles.includes(ROLES.SCHOOL_ADMIN)} />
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
  const [search, setSearch] = useState('');
  const [confirmClose, setConfirmClose] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [title, setTitle] = useState('');
  const [audience, setAudience] = useState('PARENT');
  const [questions, setQuestions] = useState([blank()]);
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
    mutationFn: async ({ path, body }: { path: string; body: unknown }) =>
      apiClient.post(base + path, body),
    onSuccess: async (_, variables) => {
      if (!variables.path) {
        setTitle('');
        setQuestions([blank()]);
        build(false);
      }
      setAnswers([]);
      await cache.invalidateQueries({ queryKey: key });
    },
  });
  const download = useMutation({
    mutationFn: async () => {
      const response = await apiClient.get<Blob>(base + selected + '/results/?download=csv', {
        responseType: 'blob',
      });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(response.data);
      link.download = 'responses.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    },
  });
  const draft = questions.map((q) => ({
    label: q.label.trim(),
    required: q.required,
    options: q.choices
      .split('\n')
      .map((o) => o.trim())
      .filter(Boolean),
  }));
  const invalid =
    draft.some(
      (q) =>
        !q.label ||
        q.options.length === 1 ||
        q.options.length > 20 ||
        new Set(q.options).size !== q.options.length ||
        q.options.some((o) => o.length > 80),
    ) || new Set(draft.map((q) => q.label.toLowerCase())).size !== draft.length;
  function open(id: string) {
    select(id);
    build(!id);
    setAnswers([]);
    setConfirmClose(false);
    setSubmitAttempted(false);
    save.reset();
    download.reset();
  }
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
      {(forms.isError || save.isError || download.isError || results.isError) && (
        <p role="alert" className="text-destructive">
          {t(
            'Unable to complete this action. Refresh and check form status and inputs.',
            'कार्रवाई विफल। रीफ़्रेश करें और प्रपत्र की स्थिति व जानकारी जाँचें।',
          )}
        </p>
      )}
      {save.isSuccess && <p role="status">{t('Saved successfully', 'सहेजा गया')}</p>}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[270px_1fr] gap-2.5 overflow-hidden">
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
                (selected === f.id ? 'bg-muted/80 border-l-2 border-l-primary' : '')
              }
              key={f.id}
              disabled={save.isPending}
              onClick={() => open(f.id)}
            >
              <strong className="text-sm leading-snug block">{f.title}</strong>
              <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                {admin && (
                  <span className="text-[11px] text-muted-foreground">
                    {f.audience === 'PARENT' ? t('Parents', 'अभिभावक') : t('Students', 'विद्यार्थी')}
                  </span>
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
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!invalid && title.trim())
                  save.mutate({ path: '', body: { title, audience, questions: draft } });
              }}
            >
              <VFInput
                label={t('Title', 'शीर्षक')}
                required
                maxLength={180}
                value={title}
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
                ]}
              />
              {questions.map((q, i) => {
                const patch = (v: Partial<typeof q>) =>
                  setQuestions(questions.map((item, j) => (j === i ? { ...item, ...v } : item)));
                return (
                  <fieldset key={i} className="border border-border p-4 space-y-3 rounded-[4px]">
                    <VFInput
                      label={`${t('Question', 'प्रश्न')} ${i + 1}`}
                      required
                      maxLength={160}
                      value={q.label}
                      onChange={(e) => patch({ label: e.target.value })}
                    />
                    <VFTextarea
                      label={t(
                        'Choices, one per line (2–20). Leave blank for text.',
                        'विकल्प, प्रति पंक्ति एक (2–20)। लिखित उत्तर के लिए खाली छोड़ें।',
                      )}
                      rows={3}
                      value={q.choices}
                      onChange={(e) => patch({ choices: e.target.value })}
                    />
                    <div className="flex items-center justify-between">
                      <VFCheckbox
                        label={t('Required', 'अनिवार्य')}
                        checked={q.required}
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
              {invalid && (
                <p className="text-sm text-muted-foreground">
                  {t(
                    'Enter unique questions and distinct choices up to 80 characters each.',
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
                  disabled={save.isPending || invalid || !title.trim()}
                >
                  {t('Publish', 'प्रकाशित करें')}
                </VFButton>
              </div>
            </form>
          ) : active ? (
            <>
              <h2 className="font-bold break-words">{active.title}</h2>
              {admin ? (
                <>
                  <div className="flex gap-2">
                    <VFButton
                      size="sm"
                      className="h-8 rounded-[4px] font-bold"
                      disabled={download.isPending || !results.data?.length}
                      onClick={() => download.mutate()}
                    >
                      {t('Export CSV', 'CSV डाउनलोड करें')}
                    </VFButton>
                    {!active.closed && (
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-[4px]"
                        disabled={save.isPending}
                        onClick={() => setConfirmClose(true)}
                      >
                        {t('Close form', 'प्रपत्र बंद करें')}
                      </VFButton>
                    )}
                  </div>
                  <p>
                    {t('Responses', 'उत्तर')} · {results.data?.length ?? '…'}
                  </p>
                  {results.isPending ? (
                    <div className="space-y-2">
                      <VFLoadingSkeleton className="h-10 w-full" />
                      <VFLoadingSkeleton className="h-10 w-full" />
                    </div>
                  ) : (
                    <VFTable>
                      <VFTableHead>
                        <VFTableRow>
                          {active.questions.map((q) => (
                            <VFTableHeaderCell minWidth="10rem" key={q.label}>
                              {q.label}
                            </VFTableHeaderCell>
                          ))}
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {results.data?.map((row, i) => (
                          <VFTableRow key={i}>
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
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const missingRequired = active.questions.some(
                      (q, i) => q.required && !(answers[i] ?? '').trim(),
                    );
                    if (missingRequired) {
                      setSubmitAttempted(true);
                      return;
                    }
                    setSubmitAttempted(false);
                    save.mutate({
                      path: active.id + '/respond/',
                      body: { answers: active.questions.map((_, i) => answers[i] ?? '') },
                    });
                  }}
                >
                  <p className="text-muted-foreground">
                    {t(
                      'One response per account. The school administrator can read your answers.',
                      'प्रति खाते एक उत्तर। विद्यालय प्रशासक आपके उत्तर पढ़ सकते हैं।',
                    )}
                  </p>
                  {active.questions.map((q, i) => {
                    const value = answers[i] ?? '';
                    const missingError =
                      submitAttempted && q.required && !value.trim()
                        ? t('This field is required.', 'यह फ़ील्ड आवश्यक है।')
                        : undefined;
                    const updateAnswer = (nextVal: string) => {
                      const next = [...answers];
                      next[i] = nextVal;
                      setAnswers(next);
                    };
                    return q.options.length ? (
                      <VFSelect
                        key={i}
                        label={q.label}
                        required={q.required}
                        size="sm"
                        value={value}
                        error={missingError}
                        onChange={(e) => updateAnswer(String(e.target.value))}
                        options={[
                          { label: '—', value: '' },
                          ...q.options.map((o) => ({ label: o, value: o })),
                        ]}
                      />
                    ) : (
                      <VFTextarea
                        key={i}
                        label={q.label}
                        required={q.required}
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
                    disabled={save.isPending}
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
          save.mutate(
            { path: active.id + '/close/', body: {} },
            {
              onSuccess: () => setConfirmClose(false),
            },
          );
        }}
        variant="danger"
        isLoading={save.isPending}
        title={t('Close Form Permanently', 'प्रपत्र स्थायी रूप से बंद करें')}
        description={t('Close permanently?', 'स्थायी रूप से बंद करें?')}
        confirmLabel={t('Close form', 'प्रपत्र बंद करें')}
        cancelLabel={t('Cancel', 'रद्द करें')}
      />
    </VFPageContainer>
  );
}
