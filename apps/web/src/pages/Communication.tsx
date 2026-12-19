import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError, apiClient, extractApiList } from '@vidyafloww/api';
import { VFButton, VFCard, VFPageContainer } from '@vidyafloww/ui';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';

const field =
  'mt-1 block w-full rounded-[4px] border border-border bg-background px-3 py-2 text-sm';

type TranslateFn = (en: string, hi: string) => string;

function formatApiError(error: unknown, t: TranslateFn, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 403) {
      return t(
        'You do not have permission to perform this action.',
        'आपको यह कार्य करने की अनुमति नहीं है।',
      );
    }
    const fieldMessages = error.errors
      ? Object.entries(error.errors)
          .flatMap(([key, val]) => {
            const msgs = Array.isArray(val) ? val : [String(val)];
            return msgs.filter(Boolean).map((m) => (key === 'non_field_errors' ? m : `${key}: ${m}`));
          })
          .join(' · ')
      : '';
    const base =
      error.message && error.message !== 'An API error occurred.' ? error.message : '';
    if (base && fieldMessages) return `${base} (${fieldMessages})`;
    if (fieldMessages) return fieldMessages;
    if (base) return base;
  } else if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

const path = '/engagement/circulars/';
type Notice = {
  id: string;
  title: string;
  circular_number: string;
  audience: string;
  message_body: string;
  status: string;
  channel: string;
};

export default function Communication() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  return membership?.school_id ? (
    <Board
      key={[membership.id, branch].join('/')}
      scope={[membership.id, membership.school_id, branch]}
    />
  ) : null;
}

function Board({ scope }: { scope: (string | null)[] }) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const [search, setSearch] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const list = useQuery({
    queryKey: [path, ...scope],
    gcTime: 0,
    queryFn: async ({ signal }) => extractApiList<Notice>(await apiClient.get(path, { signal })),
  });
  const publish = useMutation({
    mutationFn: async ({
      form,
      payload,
    }: {
      form: HTMLFormElement;
      payload: Record<string, string>;
    }) => {
      await apiClient.post(path, { ...payload, channel: 'In-App', status: 'Published' });
      form.reset();
    },
    onSuccess: async () => {
      setFormError(null);
      await list.refetch();
    },
  });
  function validateCircular(payload: Record<string, string>): string | null {
    if (!payload.circular_number)
      return t('Circular number is required.', 'सूचना क्रमांक आवश्यक है।');
    if (payload.circular_number.length > 50)
      return t(
        'Circular number must be 50 characters or fewer.',
        'सूचना क्रमांक 50 अक्षरों से अधिक नहीं होना चाहिए।',
      );
    if (!payload.title) return t('Title is required.', 'शीर्षक आवश्यक है।');
    if (payload.title.length > 200)
      return t('Title must be 200 characters or fewer.', 'शीर्षक 200 अक्षरों से अधिक नहीं होना चाहिए।');
    if (!['Parents', 'Students', 'All'].includes(payload.audience))
      return t('Please select an audience.', 'कृपया प्राप्तकर्ता समूह चुनें।');
    if (!payload.message_body)
      return t('Message body is required.', 'संदेश आवश्यक है।');
    return null;
  }
  const rows = list.data?.filter((n) =>
    [n.title, n.circular_number, n.message_body]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  return (
    <VFPageContainer className="space-y-4">
      <h1 className="text-2xl font-bold">{t('Communication', 'संचार')}</h1>
      <div className="grid grid-cols-3 gap-4 items-start">
        <VFCard title={t('New in-app circular', 'नई ऐप सूचना')}>
          <form
            noValidate
            className="space-y-3 text-sm"
            onChange={() => {
              if (formError) setFormError(null);
            }}
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const payload: Record<string, string> = {};
              for (const [k, v] of new FormData(form).entries()) {
                if (typeof v === 'string') payload[k] = v.trim();
              }
              const err = validateCircular(payload);
              if (err) {
                setFormError(err);
                return;
              }
              setFormError(null);
              if (
                window.confirm(
                  t(
                    'Publish this circular to the selected audience?',
                    'चुने हुए समूह के लिए सूचना प्रकाशित करें?',
                  ),
                )
              ) {
                publish.reset();
                publish.mutate({ form, payload });
              }
            }}
          >
            <label className="block">
              {t('Circular number', 'सूचना क्रमांक')}
              <input className={field} name="circular_number" maxLength={50} required />
            </label>
            <label className="block">
              {t('Title', 'शीर्षक')}
              <input className={field} name="title" maxLength={200} required />
            </label>
            <label className="block">
              {t('Audience', 'प्राप्तकर्ता')}
              <select required name="audience" className={field}>
                <option value="">{t('Select audience', 'समूह चुनें')}</option>
                <option value="Parents">{t('Parents', 'अभिभावक')}</option>
                <option value="Students">{t('Students', 'विद्यार्थी')}</option>
                <option value="All">{t('Everyone', 'सभी')}</option>
              </select>
            </label>
            <label className="block">
              {t('Message', 'संदेश')}
              <textarea className={field} name="message_body" rows={6} required />
            </label>
            {formError && (
              <p role="alert" className="text-destructive">
                {formError}
              </p>
            )}
            <VFButton type="submit" disabled={publish.isPending}>
              {t('Publish', 'प्रकाशित करें')}
            </VFButton>
            {publish.isError && (
              <p role="alert" className="text-destructive">
                {formatApiError(
                  publish.error,
                  t,
                  t(
                    'Could not publish. Check the fields and permissions.',
                    'प्रकाशन विफल। विवरण और अनुमतियाँ जाँचें।',
                  ),
                )}
              </p>
            )}
            {publish.isSuccess && (
              <p role="status">{t('Circular published', 'सूचना प्रकाशित हुई')}</p>
            )}
          </form>
        </VFCard>
        <VFCard className="col-span-2" title={t('Circular register', 'सूचना रजिस्टर')}>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search circulars', 'सूचनाएँ खोजें')}
            className={field}
          />
          {list.isPending && <p>{t('Loading…', 'लोड हो रहा है…')}</p>}
          {list.isError && (
            <div className="space-y-2 py-3">
              <p role="alert" className="text-sm text-destructive">
                {formatApiError(
                  list.error,
                  t,
                  t('Could not load circulars.', 'सूचनाएँ लोड नहीं हो सकीं।'),
                )}
              </p>
              <VFButton onClick={() => list.refetch()}>{t('Retry', 'पुनः प्रयास करें')}</VFButton>
            </div>
          )}
          {rows?.length === 0 && (
            <p className="py-4">{t('No circulars found', 'कोई सूचना नहीं मिली')}</p>
          )}
          {rows?.map((n) => (
            <article key={n.id} className="border-b border-border py-4 break-words">
              <p className="text-xs text-muted-foreground">
                {n.circular_number} · {n.audience} · {n.channel} · {n.status}
              </p>
              <h2 className="font-bold">{n.title}</h2>
              <p className="whitespace-pre-wrap text-sm">{n.message_body}</p>
            </article>
          ))}
        </VFCard>
      </div>
    </VFPageContainer>
  );
}
