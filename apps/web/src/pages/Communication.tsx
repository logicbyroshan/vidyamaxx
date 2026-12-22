import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BellRing, Megaphone } from 'lucide-react';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { VFButton, VFCard, VFPageContainer, VFSelect, VFTabs } from '@vidyafloww/ui';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { DeliverySandboxPanel } from './communication/DeliverySandboxPanel';
import { formatCommunicationApiError } from './communication/types';

const field =
  'mt-1 block w-full rounded-[4px] border border-border bg-background px-3 py-2 text-sm';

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
  const hasDivisionAccess = useGlobalStore((s) => s.hasDivisionAccess);

  if (!membership?.school_id) return null;

  const scopeKey = [membership.id, membership.school_id, branch].join('/');
  const canEditCommunication = hasDivisionAccess('communication', 'edit');

  return (
    <CommunicationHub
      key={scopeKey}
      scopeKey={scopeKey}
      scope={[membership.id, membership.school_id, branch]}
      canEditCommunication={canEditCommunication}
    />
  );
}

function CommunicationHub({
  scopeKey,
  scope,
  canEditCommunication,
}: {
  scopeKey: string;
  scope: (string | null)[];
  canEditCommunication: boolean;
}) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const [activeTab, setActiveTab] = useState<string>('circulars');

  return (
    <VFPageContainer className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">
          {t('Communication', 'संचार')}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t(
            'Publish school circulars and test consent-aware notification delivery & retry workflows locally.',
            'स्कूल सूचनाएँ प्रकाशित करें और सहमति-आधारित सूचना डिलीवरी व पुनः प्रयास कार्यप्रवाह का स्थानीय रूप से परीक्षण करें।',
          )}
        </p>
      </div>

      <VFTabs
        variant="underline"
        activeTabId={activeTab}
        onTabChange={setActiveTab}
        items={[
          {
            id: 'circulars',
            label: t('Circulars', 'सूचनाएँ'),
            icon: <Megaphone className="h-4 w-4" />,
            content: <CircularsBoard scope={scope} />,
          },
          {
            id: 'delivery-sandbox',
            label: t(
              'Alerts, Consent & Retries (Sandbox)',
              'अलर्ट, सहमति व पुनः प्रयास (सैंडबॉक्स)',
            ),
            icon: <BellRing className="h-4 w-4" />,
            content: (
              <DeliverySandboxPanel scope={scopeKey} canEdit={canEditCommunication} />
            ),
          },
        ]}
      />
    </VFPageContainer>
  );
}

function CircularsBoard({ scope }: { scope: (string | null)[] }) {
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
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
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
          <div className="block">
            <span className="block mb-1">{t('Audience', 'प्राप्तकर्ता')}</span>
            <VFSelect
              name="audience"
              required
              placeholder={t('Select audience', 'समूह चुनें')}
              options={[
                { label: t('Parents', 'अभिभावक'), value: 'Parents' },
                { label: t('Students', 'विद्यार्थी'), value: 'Students' },
                { label: t('Everyone', 'सभी'), value: 'All' },
              ]}
            />
          </div>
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
              {formatCommunicationApiError(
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
      <VFCard className="lg:col-span-2" title={t('Circular register', 'सूचना रजिस्टर')}>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('Search circulars', 'सूचनाएँ खोजें')}
          className={field}
        />
        {list.isPending && <p className="py-3 text-sm">{t('Loading…', 'लोड हो रहा है…')}</p>}
        {list.isError && (
          <div className="space-y-2 py-3">
            <p role="alert" className="text-sm text-destructive">
              {formatCommunicationApiError(
                list.error,
                t,
                t('Could not load circulars.', 'सूचनाएँ लोड नहीं हो सकीं।'),
              )}
            </p>
            <VFButton onClick={() => list.refetch()}>{t('Retry', 'पुनः प्रयास करें')}</VFButton>
          </div>
        )}
        {rows?.length === 0 && (
          <p className="py-4 text-sm text-muted-foreground">
            {t('No circulars found', 'कोई सूचना नहीं मिली')}
          </p>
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
  );
}
