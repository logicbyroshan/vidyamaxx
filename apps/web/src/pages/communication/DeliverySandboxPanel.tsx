import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  FlaskConical,
  RefreshCw,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTextarea,
} from '@vidyafloww/ui';
import { useTranslation } from '../../hooks/useTranslation';
import {
  formatCommunicationApiError,
  type ChannelReadinessEntry,
  type ChannelStatusPayload,
  type DeliveriesListPayload,
  type DeliveryAttemptRecord,
  type DeliveryStatus,
  type NotificationCategory,
  type NotificationChannel,
} from './types';

const DELIVERIES_PATH = '/api/v1/notifications/deliveries/';
const CHANNEL_STATUS_PATH = '/api/v1/notifications/channel-status/';

function statusBadgeVariant(
  status: DeliveryStatus,
): 'success' | 'warning' | 'danger' | 'info' | 'default' {
  switch (status) {
    case 'delivered':
      return 'success';
    case 'failed':
      return 'warning';
    case 'blocked_no_consent':
      return 'danger';
    case 'exhausted':
      return 'default';
    case 'queued':
    default:
      return 'info';
  }
}

export function DeliverySandboxPanel({
  scope,
  canEdit,
}: {
  scope: string;
  canEdit: boolean;
}) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const queryClient = useQueryClient();

  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [recipientUserId, setRecipientUserId] = useState<string>('');
  const [channel, setChannel] = useState<NotificationChannel>('email');
  const [category, setCategory] = useState<NotificationCategory>('reminder');
  const [subject, setSubject] = useState<string>('');
  const [messageBody, setMessageBody] = useState<string>('');
  const [maxRetries, setMaxRetries] = useState<string>('3');
  const [simulateFailure, setSimulateFailure] = useState<boolean>(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>('');

  const [formError, setFormError] = useState<string | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [retryTargetId, setRetryTargetId] = useState<string | null>(null);

  const queryKey = [
    'notification-deliveries',
    scope,
    channelFilter,
    statusFilter,
    categoryFilter,
  ];

  const deliveriesQuery = useQuery({
    queryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const params: Record<string, string> = {};
      if (channelFilter !== 'all') params.channel = channelFilter;
      if (statusFilter !== 'all') params.status = statusFilter;
      if (categoryFilter !== 'all') params.category = categoryFilter;
      const res = await apiClient.get<DeliveriesListPayload>(DELIVERIES_PATH, {
        params,
        signal,
      });
      return res.data;
    },
  });

  const channelStatusQuery = useQuery({
    queryKey: ['notification-channel-status', scope],
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<ChannelStatusPayload>(CHANNEL_STATUS_PATH, { signal });
      return res.data.channels;
    },
  });

  const recipients = deliveriesQuery.data?.recipients ?? [];
  const selectedRecipient = useMemo(
    () => recipients.find((r) => r.user_id === recipientUserId) ?? null,
    [recipients, recipientUserId],
  );

  const dispatchMutation = useMutation({
    mutationFn: async (payload: {
      recipient_user_id: string;
      channel: NotificationChannel;
      category: NotificationCategory;
      subject: string;
      message_body: string;
      max_retries: number;
      simulate_failure: boolean;
      idempotency_key: string;
    }) => {
      const res = await apiClient.post<{
        success: boolean;
        idempotent_replay: boolean;
        data: DeliveryAttemptRecord;
      }>(DELIVERIES_PATH, payload);
      return res.data;
    },
    onSuccess: async (res) => {
      setFormError(null);
      const attempt = res.data;
      if (res.idempotent_replay) {
        setFeedbackNotice(
          t(
            `Idempotent replay returned existing attempt (${attempt.status}).`,
            `आइडेम्पोटेंट रिप्ले ने मौजूदा प्रयास (${attempt.status}) लौटाया।`,
          ),
        );
      } else if (attempt.status === 'blocked_no_consent') {
        setFeedbackNotice(
          t(
            'Delivery blocked: recipient has not opted in for this channel or reminder category.',
            'डिलीवरी अवरुद्ध: प्राप्तकर्ता ने इस माध्यम या रिमाइंडर श्रेणी के लिए सहमति नहीं दी है।',
          ),
        );
      } else if (attempt.status === 'failed') {
        setFeedbackNotice(
          t(
            'Simulated failure recorded. You can retry delivery from the table below.',
            'सिम्युलेटेड विफलता दर्ज हुई। आप नीचे दी गई तालिका से पुनः प्रयास कर सकते हैं।',
          ),
        );
      } else {
        setFeedbackNotice(
          t(
            `Simulated delivery succeeded (${attempt.simulated_provider_ref}).`,
            `सिम्युलेटेड डिलीवरी सफल रही (${attempt.simulated_provider_ref})।`,
          ),
        );
      }
      setSubject('');
      setMessageBody('');
      setIdempotencyKey('');
      await queryClient.invalidateQueries({ queryKey: ['notification-deliveries'] });
    },
  });

  const retryMutation = useMutation({
    mutationFn: async ({
      id,
      simulateFail,
    }: {
      id: string;
      simulateFail: boolean;
    }) => {
      setRetryTargetId(id);
      const res = await apiClient.post<{
        success: boolean;
        data: DeliveryAttemptRecord;
      }>(`${DELIVERIES_PATH}${id}/retry/`, {
        simulate_failure: simulateFail,
      });
      return res.data.data;
    },
    onSuccess: async (attempt) => {
      if (attempt.status === 'blocked_no_consent') {
        setFeedbackNotice(
          t(
            'Retry blocked: recipient revoked consent since the initial attempt.',
            'पुनः प्रयास अवरुद्ध: प्रारंभिक प्रयास के बाद प्राप्तकर्ता ने सहमति वापस ले ली है।',
          ),
        );
      } else if (attempt.status === 'delivered') {
        setFeedbackNotice(
          t(
            `Retry succeeded on attempt ${attempt.attempt_count}/${attempt.max_retries} (${attempt.simulated_provider_ref}).`,
            `प्रयास ${attempt.attempt_count}/${attempt.max_retries} पर पुनः प्रयास सफल रहा (${attempt.simulated_provider_ref})।`,
          ),
        );
      } else if (attempt.status === 'exhausted') {
        setFeedbackNotice(
          t(
            `Retry budget exhausted (${attempt.attempt_count}/${attempt.max_retries}).`,
            `पुनः प्रयास सीमा समाप्त हो गई (${attempt.attempt_count}/${attempt.max_retries})।`,
          ),
        );
      } else {
        setFeedbackNotice(
          t(
            `Retry failed (attempt ${attempt.attempt_count}/${attempt.max_retries}).`,
            `पुनः प्रयास विफल रहा (प्रयास ${attempt.attempt_count}/${attempt.max_retries})।`,
          ),
        );
      }
      await queryClient.invalidateQueries({ queryKey: ['notification-deliveries'] });
    },
    onSettled: () => {
      setRetryTargetId(null);
    },
  });

  function formatStatusLabel(status: DeliveryStatus): string {
    switch (status) {
      case 'delivered':
        return t('Delivered', 'डिलीवर हुआ');
      case 'failed':
        return t('Failed (Retryable)', 'विफल (पुनः प्रयास योग्य)');
      case 'blocked_no_consent':
        return t('Blocked (No Consent)', 'अवरुद्ध (सहमति नहीं)');
      case 'exhausted':
        return t('Exhausted', 'सीमा समाप्त');
      case 'queued':
      default:
        return t('Queued', 'कतारबद्ध');
    }
  }

  function formatChannelLabel(ch: NotificationChannel): string {
    switch (ch) {
      case 'in_app':
        return t('In-App', 'इन-ऐप');
      case 'email':
        return t('Email', 'ईमेल');
      case 'sms':
        return 'SMS';
      case 'push':
        return t('Push', 'पुश अलर्ट');
      case 'whatsapp':
        return 'WhatsApp';
    }
  }

  function formatReadinessModeLabel(entry: ChannelReadinessEntry): {
    label: string;
    variant: 'success' | 'warning' | 'danger' | 'info' | 'default';
  } {
    if (entry.ready || entry.mode === 'active' || entry.mode === 'live' || entry.mode === 'live_smtp') {
      return { label: t('Ready', 'तैयार'), variant: 'success' };
    }
    if (entry.mode === 'test_transport') {
      return { label: t('Test Transport', 'टेस्ट ट्रांसपोर्ट'), variant: 'info' };
    }
    if (entry.mode === 'unconfigured') {
      return { label: t('Unconfigured', 'अकॉन्फ़िगर्ड'), variant: 'danger' };
    }
    return { label: t('Sandbox Only', 'केवल सैंडबॉक्स'), variant: 'warning' };
  }

  function formatCategoryLabel(cat: NotificationCategory): string {
    switch (cat) {
      case 'reminder':
        return t('Reminder', 'रिमाइंडर');
      case 'fee_reminder':
        return t('Fee Reminder', 'शुल्क रिमाइंडर');
      case 'attendance_alert':
        return t('Attendance Alert', 'उपस्थिति अलर्ट');
      case 'circular':
        return t('Circular', 'सूचना');
      case 'message_alert':
        return t('Message Alert', 'संदेश अलर्ट');
    }
  }

  function handleDispatch(event: FormEvent) {
    event.preventDefault();
    setFeedbackNotice(null);

    if (!recipientUserId) {
      setFormError(t('Please select a branch recipient.', 'कृपया शाखा का प्राप्तकर्ता चुनें।'));
      return;
    }
    const cleanSubject = subject.trim();
    const cleanBody = messageBody.trim();
    if (!cleanSubject) {
      setFormError(t('Subject is required.', 'विषय आवश्यक है।'));
      return;
    }
    if (!cleanBody) {
      setFormError(t('Message body is required.', 'संदेश आवश्यक है।'));
      return;
    }
    const parsedMaxRetries = Number.parseInt(maxRetries, 10);
    if (Number.isNaN(parsedMaxRetries) || parsedMaxRetries < 1 || parsedMaxRetries > 10) {
      setFormError(
        t('Max retries must be between 1 and 10.', 'अधिकतम पुनः प्रयास 1 से 10 के बीच होने चाहिए।'),
      );
      return;
    }

    setFormError(null);
    dispatchMutation.reset();
    dispatchMutation.mutate({
      recipient_user_id: recipientUserId,
      channel,
      category,
      subject: cleanSubject,
      message_body: cleanBody,
      max_retries: parsedMaxRetries,
      simulate_failure: simulateFailure,
      idempotency_key: idempotencyKey.trim(),
    });
  }

  const summary = deliveriesQuery.data?.summary ?? {
    total: 0,
    queued: 0,
    delivered: 0,
    failed: 0,
    blocked_no_consent: 0,
    exhausted: 0,
  };
  const attempts = deliveriesQuery.data?.results ?? [];

  const recipientOptions = recipients.map((r) => ({
    value: r.user_id,
    label: `${r.full_name} (${r.user_type})`,
  }));

  return (
    <div className="space-y-4">
      <div
        role="note"
        className="flex items-start gap-3 rounded-[4px] border border-sky-200 bg-sky-50/70 p-3.5 text-sm"
      >
        <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-bold text-sky-950">
            {t(
              'Local Delivery Simulation — No External SMS / Email / WhatsApp Sent',
              'स्थानीय डिलीवरी सिमुलेशन — कोई बाहरी SMS / ईमेल / WhatsApp नहीं भेजा जाता',
            )}
          </p>
          <p className="text-xs text-sky-900/80">
            {t(
              'All dispatches and retries execute deterministically inside VidyaFloww to verify live opt-in consent, backoff retry recovery, exhaustion, and audit logging without contacting any external provider.',
              'सभी डिस्पैच और पुनः प्रयास बिना किसी बाहरी प्रदाता से संपर्क किए लाइव सहमति, पुनः प्रयास रिकवरी, सीमा समाप्ति और ऑडिट लॉगिंग की जाँच के लिए विद्याफ़्लो के अंदर स्थानीय रूप से चलते हैं।',
            )}
          </p>
        </div>
      </div>

      <VFCard
        title={t('Channel Readiness & Sandbox / Credential Blockers', 'माध्यम तैयारी व सैंडबॉक्स / क्रेडेंशियल स्थिति')}
        description={t(
          'Live server readiness across In-App, Email, SMS, Push, and WhatsApp. Secrets and keys are never exposed.',
          'इन-ऐप, ईमेल, SMS, पुश और WhatsApp की लाइव सर्वर तैयारी। सीक्रेट्स व कुंजियाँ कभी प्रदर्शित नहीं की जातीं।',
        )}
        actions={
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            onClick={() => void channelStatusQuery.refetch()}
            isLoading={channelStatusQuery.isFetching}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            {t('Check Status', 'स्थिति जाँचें')}
          </VFButton>
        }
      >
        {channelStatusQuery.isPending ? (
          <p className="text-xs text-muted-foreground">
            {t('Checking channel readiness…', 'माध्यम तैयारी जाँची जा रही है…')}
          </p>
        ) : channelStatusQuery.isError ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {formatCommunicationApiError(
              channelStatusQuery.error,
              t,
              t('Could not load channel readiness status.', 'माध्यम स्थिति लोड नहीं हो सकी।'),
            )}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {(['in_app', 'email', 'sms', 'push', 'whatsapp'] as NotificationChannel[]).map((ch) => {
              const entry = channelStatusQuery.data?.[ch];
              if (!entry) return null;
              const badge = formatReadinessModeLabel(entry);
              return (
                <div
                  key={ch}
                  className="rounded-[4px] border border-border bg-muted/20 p-2.5 space-y-1.5 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-foreground truncate">
                      {formatChannelLabel(ch)}
                    </span>
                    <VFBadge variant={badge.variant} className="shrink-0">
                      {badge.label}
                    </VFBadge>
                  </div>
                  <p className="text-[11px] font-mono text-muted-foreground truncate">
                    {entry.provider}
                  </p>
                  {entry.environment_blocker ? (
                    <p
                      className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-[3px] px-1.5 py-1 line-clamp-3"
                      title={entry.environment_blocker}
                    >
                      {entry.environment_blocker}
                    </p>
                  ) : (
                    <p className="text-[11px] text-emerald-700">
                      {t('Operational for delivery.', 'डिलीवरी के लिए सक्रिय।')}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </VFCard>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <VFStatCard
          title={t('Delivered', 'डिलीवर हुए')}
          value={summary.delivered}
          accentColor="emerald"
          isLoading={deliveriesQuery.isPending}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <VFStatCard
          title={t('Failed / Retryable', 'विफल / पुनः प्रयास योग्य')}
          value={summary.failed}
          accentColor="amber"
          isLoading={deliveriesQuery.isPending}
          icon={<AlertTriangle className="h-5 w-5" />}
        />
        <VFStatCard
          title={t('Blocked (No Consent)', 'अवरुद्ध (सहमति नहीं)')}
          value={summary.blocked_no_consent}
          accentColor="rose"
          isLoading={deliveriesQuery.isPending}
          icon={<Ban className="h-5 w-5" />}
        />
        <VFStatCard
          title={t('Exhausted', 'सीमा समाप्त')}
          value={summary.exhausted}
          accentColor="none"
          isLoading={deliveriesQuery.isPending}
          icon={<XCircle className="h-5 w-5" />}
        />
      </div>

      {deliveriesQuery.isError && (
        <VFCard>
          <div className="flex flex-wrap items-center justify-between gap-3 py-1">
            <p role="alert" className="text-sm font-medium text-destructive">
              {formatCommunicationApiError(
                deliveriesQuery.error,
                t,
                t(
                  'Could not load simulated delivery records.',
                  'सिम्युलेटेड डिलीवरी रिकॉर्ड लोड नहीं हो सके।',
                ),
              )}
            </p>
            <VFButton variant="outline" size="sm" onClick={() => deliveriesQuery.refetch()}>
              {t('Retry', 'पुनः प्रयास करें')}
            </VFButton>
          </div>
        </VFCard>
      )}

      {feedbackNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-[4px] border border-border bg-muted/40 px-3.5 py-2.5 text-sm font-medium text-foreground"
        >
          <span>{feedbackNotice}</span>
          <VFButton
            variant="ghost"
            size="sm"
            onClick={() => setFeedbackNotice(null)}
            aria-label={t('Dismiss notice', 'सूचना बंद करें')}
          >
            {t('Dismiss', 'बंद करें')}
          </VFButton>
        </div>
      )}

      {retryMutation.isError && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {formatCommunicationApiError(
            retryMutation.error,
            t,
            t('Retry request failed.', 'पुनः प्रयास विफल रहा।'),
          )}
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <VFCard
          className="lg:col-span-4"
          title={t('Dispatch Simulated Reminder', 'सिम्युलेटेड रिमाइंडर भेजें')}
          description={t(
            'Checks active branch membership & live consent before simulated dispatch.',
            'सिम्युलेटेड डिस्पैच से पहले सक्रिय शाखा सदस्यता और लाइव सहमति की जाँच करता है।',
          )}
        >
          <form onSubmit={handleDispatch} noValidate className="space-y-3">
            <VFSelect
              label={t('Branch Recipient', 'शाखा प्राप्तकर्ता')}
              required
              placeholder={
                recipients.length === 0
                  ? t('No recipients in branch', 'शाखा में कोई प्राप्तकर्ता नहीं')
                  : t('Select recipient', 'प्राप्तकर्ता चुनें')
              }
              options={recipientOptions}
              value={recipientUserId || undefined}
              disabled={recipients.length === 0 || dispatchMutation.isPending}
              onChange={(e) => {
                setRecipientUserId(String(e.target.value));
                setFormError(null);
              }}
            />

            {selectedRecipient && (
              <div className="space-y-1.5 rounded-[4px] border border-border bg-muted/30 p-2.5">
                <p className="text-xs font-semibold text-muted-foreground">
                  {t('Live Recipient Consent', 'प्राप्तकर्ता की वर्तमान सहमति')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <VFBadge variant={selectedRecipient.consent.in_app_enabled ? 'success' : 'default'}>
                    {t('In-App', 'इन-ऐप')}:{' '}
                    {selectedRecipient.consent.in_app_enabled ? t('On', 'चालू') : t('Off', 'बंद')}
                  </VFBadge>
                  <VFBadge variant={selectedRecipient.consent.email_enabled ? 'success' : 'default'}>
                    {t('Email', 'ईमेल')}:{' '}
                    {selectedRecipient.consent.email_enabled ? t('On', 'चालू') : t('Off', 'बंद')}
                  </VFBadge>
                  <VFBadge variant={selectedRecipient.consent.sms_enabled ? 'success' : 'warning'}>
                    SMS: {selectedRecipient.consent.sms_enabled ? t('Opt-In', 'सहमति') : t('Off', 'बंद')}
                  </VFBadge>
                  <VFBadge variant={selectedRecipient.consent.push_enabled ? 'success' : 'warning'}>
                    {t('Push', 'पुश')}:{' '}
                    {selectedRecipient.consent.push_enabled ? t('Opt-In', 'सहमति') : t('Off', 'बंद')}
                  </VFBadge>
                  <VFBadge
                    variant={selectedRecipient.consent.whatsapp_enabled ? 'success' : 'warning'}
                  >
                    WhatsApp:{' '}
                    {selectedRecipient.consent.whatsapp_enabled
                      ? t('Opt-In', 'सहमति')
                      : t('Off', 'बंद')}
                  </VFBadge>
                  <VFBadge
                    variant={selectedRecipient.consent.reminders_enabled ? 'info' : 'danger'}
                  >
                    {t('Reminders', 'रिमाइंडर')}:{' '}
                    {selectedRecipient.consent.reminders_enabled ? t('On', 'चालू') : t('Blocked', 'बंद')}
                  </VFBadge>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <VFSelect
                label={t('Channel', 'माध्यम')}
                required
                value={channel}
                onChange={(e) => setChannel(String(e.target.value) as NotificationChannel)}
                options={[
                  { value: 'in_app', label: t('In-App', 'इन-ऐप') },
                  { value: 'email', label: t('Email', 'ईमेल') },
                  { value: 'sms', label: 'SMS' },
                  { value: 'push', label: t('Push', 'पुश अलर्ट') },
                  { value: 'whatsapp', label: 'WhatsApp' },
                ]}
              />
              <VFSelect
                label={t('Category', 'श्रेणी')}
                required
                value={category}
                onChange={(e) => setCategory(String(e.target.value) as NotificationCategory)}
                options={[
                  { value: 'reminder', label: t('Reminder', 'रिमाइंडर') },
                  { value: 'fee_reminder', label: t('Fee Reminder', 'शुल्क रिमाइंडर') },
                  { value: 'attendance_alert', label: t('Attendance Alert', 'उपस्थिति अलर्ट') },
                  { value: 'circular', label: t('Circular', 'सूचना') },
                  { value: 'message_alert', label: t('Message Alert', 'संदेश अलर्ट') },
                ]}
              />
            </div>

            <VFInput
              label={t('Subject', 'विषय')}
              required
              maxLength={200}
              value={subject}
              placeholder={t('e.g. Monthly tuition fee reminder', 'जैसे मासिक शुल्क रिमाइंडर')}
              onChange={(e) => {
                setSubject(e.target.value);
                setFormError(null);
              }}
            />

            <VFTextarea
              label={t('Message Body', 'संदेश विवरण')}
              required
              rows={4}
              maxLength={2000}
              value={messageBody}
              placeholder={t(
                'Enter notification message for local simulation…',
                'स्थानीय सिमुलेशन के लिए सूचना संदेश लिखें…',
              )}
              onChange={(e) => {
                setMessageBody(e.target.value);
                setFormError(null);
              }}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <VFInput
                label={t('Max Retries', 'अधिकतम पुनः प्रयास')}
                type="number"
                min={1}
                max={10}
                value={maxRetries}
                onChange={(e) => setMaxRetries(e.target.value)}
              />
              <VFInput
                label={t('Idempotency Key', 'आइडेम्पोटेंसी कुंजी')}
                maxLength={120}
                value={idempotencyKey}
                placeholder={t('Optional', 'वैकल्पिक')}
                onChange={(e) => setIdempotencyKey(e.target.value)}
              />
            </div>

            <VFCheckbox
              checked={simulateFailure}
              onChange={(e) => setSimulateFailure(e.target.checked)}
              label={t(
                'Simulate provider failure (test retry flow)',
                'प्रदाता विफलता सिम्युलेट करें (पुनः प्रयास परीक्षण)',
              )}
            />

            {formError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {formError}
              </p>
            )}
            {dispatchMutation.isError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {formatCommunicationApiError(
                  dispatchMutation.error,
                  t,
                  t(
                    'Could not dispatch simulated notification.',
                    'सिम्युलेटेड सूचना नहीं भेजी जा सकी।',
                  ),
                )}
              </p>
            )}

            <VFButton
              type="submit"
              size="sm"
              className="w-full h-9 rounded-[4px] font-bold"
              isLoading={dispatchMutation.isPending}
              leftIcon={<Send className="h-3.5 w-3.5" />}
            >
              {t('Dispatch Simulated Alert', 'सिम्युलेटेड अलर्ट भेजें')}
            </VFButton>
          </form>
        </VFCard>

        <VFCard
          className="lg:col-span-8"
          title={t('Simulated Delivery Ledger', 'सिम्युलेटेड डिलीवरी रजिस्टर')}
          description={t(
            'Branch-scoped delivery log with consent enforcement and atomic retry actions.',
            'सहमति प्रवर्तन और एटॉमिक पुनः प्रयास के साथ शाखा-स्तरीय डिलीवरी लॉग।',
          )}
          actions={
            <VFButton
              variant="outline"
              size="sm"
              className="h-8 rounded-[4px]"
              onClick={() => deliveriesQuery.refetch()}
              isLoading={deliveriesQuery.isFetching}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              {t('Refresh', 'रीफ़्रेश')}
            </VFButton>
          }
        >
          <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <VFSelect
              size="sm"
              label={t('Channel', 'माध्यम')}
              value={channelFilter}
              onChange={(e) => setChannelFilter(String(e.target.value))}
              options={[
                { value: 'all', label: t('All Channels', 'सभी माध्यम') },
                { value: 'in_app', label: t('In-App', 'इन-ऐप') },
                { value: 'email', label: t('Email', 'ईमेल') },
                { value: 'sms', label: 'SMS' },
                { value: 'push', label: t('Push', 'पुश अलर्ट') },
                { value: 'whatsapp', label: 'WhatsApp' },
              ]}
            />
            <VFSelect
              size="sm"
              label={t('Status', 'स्थिति')}
              value={statusFilter}
              onChange={(e) => setStatusFilter(String(e.target.value))}
              options={[
                { value: 'all', label: t('All Statuses', 'सभी स्थितियाँ') },
                { value: 'delivered', label: t('Delivered', 'डिलीवर हुआ') },
                { value: 'failed', label: t('Failed', 'विफल') },
                { value: 'blocked_no_consent', label: t('Blocked (No Consent)', 'अवरुद्ध (सहमति नहीं)') },
                { value: 'exhausted', label: t('Exhausted', 'सीमा समाप्त') },
              ]}
            />
            <VFSelect
              size="sm"
              label={t('Category', 'श्रेणी')}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(String(e.target.value))}
              options={[
                { value: 'all', label: t('All Categories', 'सभी श्रेणियाँ') },
                { value: 'reminder', label: t('Reminder', 'रिमाइंडर') },
                { value: 'fee_reminder', label: t('Fee Reminder', 'शुल्क रिमाइंडर') },
                { value: 'attendance_alert', label: t('Attendance Alert', 'उपस्थिति अलर्ट') },
                { value: 'circular', label: t('Circular', 'सूचना') },
                { value: 'message_alert', label: t('Message Alert', 'संदेश अलर्ट') },
              ]}
            />
          </div>

          {deliveriesQuery.isPending ? (
            <VFLoadingTable rows={5} cols={5} />
          ) : attempts.length === 0 ? (
            <VFEmptyState
              title={t('No simulated deliveries yet', 'अभी कोई सिम्युलेटेड डिलीवरी नहीं है')}
              description={t(
                'Dispatch a simulated reminder on the left to verify consent gating and retry handling.',
                'सहमति नियंत्रण और पुनः प्रयास जाँचने के लिए बाईं ओर से एक सिम्युलेटेड रिमाइंडर भेजें।',
              )}
            />
          ) : (
            <VFTable>
              <VFTableHead className="static">
                <VFTableRow>
                  <VFTableHeaderCell sticky={false}>{t('Recipient & Subject', 'प्राप्तकर्ता व विषय')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false}>{t('Channel', 'माध्यम')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false}>{t('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false} align="center">{t('Attempts', 'प्रयास')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false}>{t('Reference / Error', 'संदर्भ / त्रुटि')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false} align="right">{t('Actions', 'कार्रवाई')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {attempts.map((row) => {
                  const isRetryingRow = retryMutation.isPending && retryTargetId === row.id;
                  return (
                    <VFTableRow key={row.id}>
                      <VFTableCell className="whitespace-normal max-w-[220px]">
                        <div className="space-y-0.5 max-w-[220px] min-w-0">
                          <p className="font-bold text-foreground truncate" title={row.recipient_name}>
                            {row.recipient_name}
                          </p>
                          <p className="text-xs font-medium text-muted-foreground truncate" title={row.subject}>
                            {row.subject}
                          </p>
                          <p className="text-[11px] font-normal text-muted-foreground">
                            {new Date(row.created_at).toLocaleString(
                              lang === 'hi' ? 'hi-IN' : 'en-IN',
                            )}
                          </p>
                        </div>
                      </VFTableCell>
                      <VFTableCell>
                        <div className="flex flex-col gap-1">
                          <VFBadge variant="outline">{formatChannelLabel(row.channel)}</VFBadge>
                          <span className="text-[11px] font-normal text-muted-foreground">
                            {formatCategoryLabel(row.category)}
                          </span>
                        </div>
                      </VFTableCell>
                      <VFTableCell>
                        <VFBadge variant={statusBadgeVariant(row.status)}>
                          {formatStatusLabel(row.status)}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell align="center">
                        <div className="flex flex-col items-center">
                          <span className="font-mono text-xs font-bold">
                            {row.attempt_count} / {row.max_retries}
                          </span>
                          {row.next_retry_at && (
                            <span className="text-[10px] font-normal text-muted-foreground">
                              {t('Next:', 'अगला:')}{' '}
                              {new Date(row.next_retry_at).toLocaleTimeString(
                                lang === 'hi' ? 'hi-IN' : 'en-IN',
                                { hour: '2-digit', minute: '2-digit' },
                              )}
                            </span>
                          )}
                        </div>
                      </VFTableCell>
                      <VFTableCell className="whitespace-normal max-w-[220px]">
                        {row.simulated_provider_ref ? (
                          <span className="font-mono text-xs text-emerald-700">
                            {row.simulated_provider_ref}
                          </span>
                        ) : row.last_error ? (
                          <span
                            className="text-xs font-normal text-destructive line-clamp-2"
                            title={row.last_error}
                          >
                            {row.last_error}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </VFTableCell>
                      <VFTableCell align="right">
                        {row.can_retry && canEdit ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <VFButton
                              size="sm"
                              variant="primary"
                              isLoading={isRetryingRow}
                              disabled={retryMutation.isPending}
                              onClick={() =>
                                retryMutation.mutate({ id: row.id, simulateFail: false })
                              }
                              leftIcon={<RotateCcw className="h-3 w-3" />}
                            >
                              {t('Retry', 'पुनः प्रयास')}
                            </VFButton>
                            <VFButton
                              size="sm"
                              variant="outline"
                              disabled={retryMutation.isPending}
                              onClick={() =>
                                retryMutation.mutate({ id: row.id, simulateFail: true })
                              }
                              title={t(
                                'Simulate another failed retry to test backoff & exhaustion',
                                'बैकऑफ़ और सीमा समाप्ति जाँचने के लिए विफल पुनः प्रयास सिम्युलेट करें',
                              )}
                            >
                              {t('Fail', 'विफल')}
                            </VFButton>
                          </div>
                        ) : (
                          <span className="text-xs font-normal text-muted-foreground">—</span>
                        )}
                      </VFTableCell>
                    </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      </div>
    </div>
  );
}
