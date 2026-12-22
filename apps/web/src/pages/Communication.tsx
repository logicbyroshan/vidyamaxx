import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BellRing, Megaphone, Plus, RefreshCw } from 'lucide-react';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFConfirmDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFTabs,
  VFTextarea,
} from '@vidyafloww/ui';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { DeliverySandboxPanel } from './communication/DeliverySandboxPanel';
import { formatCommunicationApiError } from './communication/types';

const path = '/engagement/circulars/';
const VALID_AUDIENCES = ['Parents', 'Students', 'Teachers', 'All'] as const;

type Notice = {
  id: string;
  title: string;
  circular_number: string;
  audience: string;
  message_body: string;
  status: string;
  channel: string;
  created_at?: string;
};

type CircularPayload = {
  circular_number: string;
  title: string;
  audience: string;
  message_body: string;
};

function audienceBadgeVariant(audience: string) {
  const norm = audience.toLowerCase();
  if (norm === 'all' || norm === 'everyone') return 'primary' as const;
  if (norm === 'teachers' || norm === 'staff' || norm === 'faculty') return 'info' as const;
  if (norm === 'parents') return 'secondary' as const;
  return 'default' as const;
}

function statusBadgeVariant(status: string) {
  return status.toLowerCase() === 'published' ? ('success' as const) : ('warning' as const);
}

export default function Communication() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const hasDivisionAccess = useGlobalStore((s) => s.hasDivisionAccess);

  if (!membership?.school_id) return null;

  const scopeKey = [membership.id, membership.school_id, branch].join('/');
  const isTeacher = membership.user_type === 'STAFF';
  const canEditCommunication = !isTeacher && hasDivisionAccess('communication', 'edit');

  return (
    <CommunicationHub
      key={scopeKey}
      scopeKey={scopeKey}
      scope={[membership.id, membership.school_id, branch]}
      canEditCommunication={canEditCommunication}
      isTeacher={isTeacher}
    />
  );
}

function CommunicationHub({
  scopeKey,
  scope,
  canEditCommunication,
  isTeacher,
}: {
  scopeKey: string;
  scope: (string | null)[];
  canEditCommunication: boolean;
  isTeacher: boolean;
}) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const [activeTab, setActiveTab] = useState<string>('circulars');

  if (isTeacher) {
    return (
      <VFPageContainer className="overflow-hidden">
        <CircularsBoard scope={scope} readOnly />
      </VFPageContainer>
    );
  }

  return (
    <VFPageContainer className="overflow-hidden">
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

function CircularsBoard({ scope, readOnly = false }: { scope: (string | null)[]; readOnly?: boolean }) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const addNotification = useGlobalStore((s) => s.addNotification);

  const [search, setSearch] = useState('');
  const [audienceFilter, setAudienceFilter] = useState('ALL');
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<CircularPayload | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [circularNumber, setCircularNumber] = useState('');
  const [title, setTitle] = useState('');
  const [audience, setAudience] = useState('All');
  const [messageBody, setMessageBody] = useState('');

  const list = useQuery({
    queryKey: [path, ...scope],
    gcTime: 0,
    queryFn: async ({ signal }) => extractApiList<Notice>(await apiClient.get(path, { signal })),
  });

  const resetForm = () => {
    setCircularNumber('');
    setTitle('');
    setAudience('All');
    setMessageBody('');
    setFormError(null);
  };

  const openCompose = () => {
    setFormError(null);
    if (!circularNumber.trim()) {
      setCircularNumber(`CIR-${new Date().getFullYear()}-${String((list.data?.length || 0) + 1).padStart(3, '0')}`);
    }
    setIsComposeOpen(true);
  };

  const publish = useMutation({
    mutationFn: async (payload: CircularPayload) => {
      await apiClient.post(path, { ...payload, channel: 'In-App', status: 'Published' });
    },
    onSuccess: async () => {
      setPendingPayload(null);
      setIsComposeOpen(false);
      resetForm();
      await list.refetch();
      addNotification({
        title: t('Circular Published', 'सूचना प्रकाशित हुई'),
        description: t('Your circular is now live for the selected audience.', 'सूचना चुने हुए समूह के लिए प्रकाशित हो गई है।'),
        type: 'success',
      });
    },
    onError: (err) => {
      setPendingPayload(null);
      setFormError(
        formatCommunicationApiError(
          err,
          t,
          t(
            'Could not publish. Check the fields and permissions.',
            'प्रकाशन विफल। विवरण और अनुमतियाँ जाँचें।',
          ),
        ),
      );
    },
  });

  function validateCircular(payload: CircularPayload): string | null {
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
    if (!VALID_AUDIENCES.includes(payload.audience as (typeof VALID_AUDIENCES)[number]))
      return t('Please select an audience.', 'कृपया प्राप्तकर्ता समूह चुनें।');
    if (!payload.message_body)
      return t('Message body is required.', 'संदेश आवश्यक है।');
    return null;
  }

  const handleRequestPublish = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const payload: CircularPayload = {
      circular_number: circularNumber.trim(),
      title: title.trim(),
      audience: audience.trim(),
      message_body: messageBody.trim(),
    };
    const err = validateCircular(payload);
    if (err) {
      setFormError(err);
      return;
    }
    setFormError(null);
    setPendingPayload(payload);
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (list.data ?? []).filter((n) => {
      if (audienceFilter !== 'ALL' && n.audience.toLowerCase() !== audienceFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return [n.title, n.circular_number, n.message_body, n.audience]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [list.data, search, audienceFilter]);

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-3">
      <VFPageToolbar>
        <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
          <VFSearchBar
            size="sm"
            value={search}
            onSearch={setSearch}
            placeholder={t('Search circulars...', 'सूचनाएँ खोजें...')}
            showShortcut={false}
            className="max-w-xs"
          />
          {!readOnly && (
            <VFSelect
              size="sm"
              aria-label={t('Filter by audience', 'प्राप्तकर्ता फ़िल्टर')}
              value={audienceFilter}
              onChange={(e) => setAudienceFilter(String(e.target.value))}
              wrapperClassName="w-36"
              options={[
                { label: t('All Audiences', 'सभी समूह'), value: 'ALL' },
                { label: t('Everyone', 'सभी'), value: 'All' },
                { label: t('Teachers', 'शिक्षक'), value: 'Teachers' },
                { label: t('Parents', 'अभिभावक'), value: 'Parents' },
                { label: t('Students', 'विद्यार्थी'), value: 'Students' },
              ]}
            />
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <VFButton
            size="sm"
            variant="outline"
            className="h-8 rounded-[4px]"
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${list.isFetching ? 'animate-spin' : ''}`} />}
            onClick={() => list.refetch()}
          >
            {t('Refresh', 'रीफ़्रेश')}
          </VFButton>
          {!readOnly && (
            <VFButton
              size="sm"
              variant="primary"
              className="h-8 rounded-[4px] font-bold"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={openCompose}
            >
              {t('New Circular', 'नई सूचना')}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
        {list.isPending && (
          <div className="bg-white border border-border rounded-[4px] p-6 text-sm text-muted-foreground">
            {t('Loading announcements…', 'घोषणाएँ लोड हो रही हैं…')}
          </div>
        )}

        {list.isError && (
          <div className="bg-white border border-rose-200 rounded-[4px] p-5 space-y-3">
            <p role="alert" className="text-sm text-destructive font-medium">
              {formatCommunicationApiError(
                list.error,
                t,
                t('Could not load circulars.', 'सूचनाएँ लोड नहीं हो सकीं।'),
              )}
            </p>
            <VFButton size="sm" variant="outline" onClick={() => list.refetch()}>
              {t('Retry', 'पुनः प्रयास करें')}
            </VFButton>
          </div>
        )}

        {!list.isPending && !list.isError && rows.length === 0 && (
          <VFEmptyState
            compact
            icon={<Megaphone className="h-5 w-5" />}
            title={t('No circulars found', 'कोई सूचना नहीं मिली')}
            description={
              readOnly
                ? t(
                    'Official announcements and circulars shared with teachers will appear here.',
                    'शिक्षकों के साथ साझा की गई आधिकारिक घोषणाएँ और सूचनाएँ यहाँ दिखाई देंगी।',
                  )
                : t(
                    'Publish a circular to notify parents, students, or teachers.',
                    'अभिभावकों, विद्यार्थियों या शिक्षकों को सूचित करने के लिए नई सूचना प्रकाशित करें।',
                  )
            }
            primaryAction={
              readOnly
                ? undefined
                : {
                    label: t('New Circular', 'नई सूचना'),
                    onClick: openCompose,
                  }
            }
          />
        )}

        {!list.isPending && !list.isError && rows.length > 0 && (
          <div className="space-y-2.5">
            {rows.map((n) => (
              <article
                key={n.id}
                className="bg-white border border-border rounded-[4px] p-4 space-y-2 break-words"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <VFBadge variant="outline" className="font-mono text-[11px] px-2 py-0.5 h-5 rounded-[3px]">
                      {n.circular_number}
                    </VFBadge>
                    <VFBadge
                      variant={audienceBadgeVariant(n.audience)}
                      className="text-[11px] px-2 py-0.5 h-5 rounded-[3px]"
                    >
                      {n.audience}
                    </VFBadge>
                    <VFBadge variant="default" className="text-[11px] px-2 py-0.5 h-5 rounded-[3px]">
                      {n.channel}
                    </VFBadge>
                  </div>
                  <VFBadge
                    variant={statusBadgeVariant(n.status)}
                    className="text-[11px] px-2 py-0.5 h-5 rounded-[3px]"
                  >
                    {n.status}
                  </VFBadge>
                </div>

                <h2 className="text-sm font-bold text-foreground">{n.title}</h2>
                <p className="whitespace-pre-wrap text-sm text-slate-700 leading-relaxed">
                  {n.message_body}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>

      {!readOnly && (
        <>
          <VFDrawer
            isOpen={isComposeOpen}
            onClose={() => {
              setIsComposeOpen(false);
              setFormError(null);
            }}
            title={t('New In-App Circular', 'नई ऐप सूचना')}
            description={t(
              'Broadcast an official announcement to parents, students, or teachers.',
              'अभिभावकों, विद्यार्थियों या शिक्षकों के लिए आधिकारिक सूचना जारी करें।',
            )}
            className="max-w-md"
            bodyClassName="p-4 sm:p-5"
            footerActions={
              <div className="flex items-center justify-end gap-2 w-full">
                <VFButton
                  variant="outline"
                  size="sm"
                  className="rounded-[4px]"
                  onClick={() => {
                    setIsComposeOpen(false);
                    setFormError(null);
                  }}
                >
                  {t('Cancel', 'रद्द करें')}
                </VFButton>
                <VFButton
                  variant="primary"
                  size="sm"
                  className="rounded-[4px] font-bold"
                  disabled={publish.isPending}
                  onClick={() => handleRequestPublish()}
                >
                  {t('Publish Circular', 'प्रकाशित करें')}
                </VFButton>
              </div>
            }
          >
            <form noValidate onSubmit={handleRequestPublish} className="space-y-3.5">
              <VFInput
                label={t('Circular Number *', 'सूचना क्रमांक *')}
                value={circularNumber}
                maxLength={50}
                onChange={(e) => {
                  setCircularNumber(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="CIR-2026-001"
              />
              <VFInput
                label={t('Title *', 'शीर्षक *')}
                value={title}
                maxLength={200}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={t('e.g. Staff Meeting Schedule', 'जैसे: शिक्षक बैठक सूचना')}
              />
              <VFSelect
                label={t('Audience *', 'प्राप्तकर्ता *')}
                size="sm"
                value={audience}
                onChange={(e) => {
                  setAudience(String(e.target.value));
                  if (formError) setFormError(null);
                }}
                options={[
                  { label: t('Everyone (All)', 'सभी'), value: 'All' },
                  { label: t('Teachers', 'शिक्षक'), value: 'Teachers' },
                  { label: t('Parents', 'अभिभावक'), value: 'Parents' },
                  { label: t('Students', 'विद्यार्थी'), value: 'Students' },
                ]}
              />
              <VFTextarea
                label={t('Message *', 'संदेश *')}
                rows={6}
                value={messageBody}
                onChange={(e) => {
                  setMessageBody(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={t(
                  'Write the full announcement message here...',
                  'पूरी घोषणा का संदेश यहाँ लिखें...',
                )}
              />
              {formError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-destructive bg-rose-50 border border-rose-200 rounded-[4px] px-3 py-2"
                >
                  {formError}
                </p>
              )}
            </form>
          </VFDrawer>

          <VFConfirmDialog
            isOpen={Boolean(pendingPayload)}
            onClose={() => setPendingPayload(null)}
            onConfirm={() => {
              if (pendingPayload) publish.mutate(pendingPayload);
            }}
            title={t('Publish Circular?', 'सूचना प्रकाशित करें?')}
            description={
              pendingPayload
                ? t(
                    `Send "${pendingPayload.title}" (${pendingPayload.circular_number}) to ${pendingPayload.audience}?`,
                    `"${pendingPayload.title}" (${pendingPayload.circular_number}) को ${pendingPayload.audience} समूह को भेजें?`,
                  )
                : ''
            }
            confirmLabel={t('Publish Now', 'अभी प्रकाशित करें')}
            isLoading={publish.isPending}
          />
        </>
      )}
    </div>
  );
}
