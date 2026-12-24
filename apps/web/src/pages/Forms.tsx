import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFButton, VFCard, VFPageContainer, VFPageToolbar } from '@vidyafloww/ui';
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
const input = 'w-full border border-border bg-background rounded-[4px] px-3 py-2 text-sm';
const blank = () => ({ label: '', required: true, choices: '' });

export default function Forms() {
  const member = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const scope = [member?.id, member?.school_id, branch, member?.user_type].join('/');
  return member?.school_id ? (
    <Workspace key={scope} scope={scope} admin={member.user_type === 'SCHOOL_ADMIN'} />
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
    save.reset();
    download.reset();
  }
  return (
    <VFPageContainer className="space-y-3">
      <VFPageToolbar>
        <div />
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
      <div className="grid grid-cols-[280px_1fr] gap-4 items-start">
        <VFCard className="divide-y divide-border">
          {forms.isPending ? (
            <p className="p-4">{t('Loading…', 'लोड हो रहा है…')}</p>
          ) : (
            !forms.data?.length && (
              <p className="p-4">{t('No forms available', 'कोई प्रपत्र उपलब्ध नहीं')}</p>
            )
          )}
          {forms.data?.map((f) => (
            <button
              type="button"
              className={
                'block w-full p-4 text-left break-words hover:bg-muted ' +
                (selected === f.id ? 'bg-muted' : '')
              }
              key={f.id}
              disabled={save.isPending}
              onClick={() => open(f.id)}
            >
              <strong>{f.title}</strong>
              <span className="block text-xs text-muted-foreground">
                {f.audience === 'PARENT' ? t('Parents', 'अभिभावक') : t('Students', 'विद्यार्थी')} ·{' '}
                {f.closed
                  ? t('Closed', 'बंद')
                  : f.submitted
                    ? t('Submitted', 'प्रस्तुत')
                    : t('Open', 'खुला')}
              </span>
            </button>
          ))}
        </VFCard>
        <VFCard className="p-5 space-y-4 min-w-0">
          {building && admin ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!invalid && title.trim())
                  save.mutate({ path: '', body: { title, audience, questions: draft } });
              }}
            >
              <label className="block">
                {t('Title', 'शीर्षक')}
                <input
                  className={input}
                  required
                  maxLength={180}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <label className="block">
                {t('Audience', 'समूह')}
                <select
                  className={input}
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                >
                  <option value="PARENT">{t('Parents', 'अभिभावक')}</option>
                  <option value="STUDENT">{t('Students', 'विद्यार्थी')}</option>
                </select>
              </label>
              {questions.map((q, i) => {
                const patch = (v: Partial<typeof q>) =>
                  setQuestions(questions.map((item, j) => (j === i ? { ...item, ...v } : item)));
                return (
                  <fieldset key={i} className="border border-border p-4 space-y-2 rounded-[4px]">
                    <label>
                      {t('Question', 'प्रश्न')} {i + 1}
                      <input
                        className={input}
                        required
                        maxLength={160}
                        value={q.label}
                        onChange={(e) => patch({ label: e.target.value })}
                      />
                    </label>
                    <label className="block text-sm">
                      {t(
                        'Choices, one per line (2–20). Leave blank for text.',
                        'विकल्प, प्रति पंक्ति एक (2–20)। लिखित उत्तर के लिए खाली छोड़ें।',
                      )}
                      <textarea
                        className={input}
                        value={q.choices}
                        onChange={(e) => patch({ choices: e.target.value })}
                      />
                    </label>
                    <div className="flex items-center justify-between">
                      <label>
                        <input
                          type="checkbox"
                          checked={q.required}
                          onChange={(e) => patch({ required: e.target.checked })}
                        />{' '}
                        {t('Required', 'अनिवार्य')}
                      </label>
                      <VFButton
                        type="button"
                        variant="outline"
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
                  variant="outline"
                  disabled={questions.length >= 30}
                  onClick={() => setQuestions([...questions, blank()])}
                >
                  {t('Add question', 'प्रश्न जोड़ें')}
                </VFButton>
                <VFButton type="submit" disabled={save.isPending || invalid || !title.trim()}>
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
                      disabled={download.isPending || !results.data?.length}
                      onClick={() => download.mutate()}
                    >
                      {t('Export CSV', 'CSV डाउनलोड करें')}
                    </VFButton>
                    {!active.closed && (
                      <VFButton
                        variant="outline"
                        disabled={save.isPending}
                        onClick={() => {
                          if (window.confirm(t('Close permanently?', 'स्थायी रूप से बंद करें?')))
                            save.mutate({ path: active.id + '/close/', body: {} });
                        }}
                      >
                        {t('Close form', 'प्रपत्र बंद करें')}
                      </VFButton>
                    )}
                  </div>
                  <p>
                    {t('Responses', 'उत्तर')} · {results.data?.length ?? '…'}
                  </p>
                  <div className="overflow-auto">
                    <table className="text-sm w-full">
                      <thead>
                        <tr>
                          {active.questions.map((q) => (
                            <th className="text-left p-2 min-w-40" key={q.label}>
                              {q.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {results.data?.map((row, i) => (
                          <tr className="border-t border-border" key={i}>
                            {row.map((cell, j) => (
                              <td className="p-2 break-words max-w-80" key={j}>
                                {cell || '—'}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : active.submitted ? (
                <p>{t('Response received', 'उत्तर प्राप्त हुआ')}</p>
              ) : (
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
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
                    const props = {
                      required: q.required,
                      className: input,
                      value: answers[i] ?? '',
                      onChange: (e: React.ChangeEvent<HTMLSelectElement | HTMLTextAreaElement>) => {
                        const next = [...answers];
                        next[i] = e.target.value;
                        setAnswers(next);
                      },
                    };
                    return (
                      <label key={i} className="block">
                        {q.label}
                        {q.required ? ' *' : ''}
                        {q.options.length ? (
                          <select {...props}>
                            <option value="">—</option>
                            {q.options.map((o) => (
                              <option key={o}>{o}</option>
                            ))}
                          </select>
                        ) : (
                          <textarea {...props} maxLength={1500} />
                        )}
                      </label>
                    );
                  })}
                  <VFButton type="submit" disabled={save.isPending}>
                    {t('Submit response', 'उत्तर भेजें')}
                  </VFButton>
                </form>
              )}
            </>
          ) : (
            <p>{t('Choose a form to open it.', 'खोलने के लिए प्रपत्र चुनें।')}</p>
          )}
        </VFCard>
      </div>
    </VFPageContainer>
  );
}
