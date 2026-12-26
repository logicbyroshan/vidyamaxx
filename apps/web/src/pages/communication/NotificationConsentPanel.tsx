import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCircle2, Clock, Info, ShieldCheck } from 'lucide-react';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFInput,
  VFLoadingCard,
  VFSwitch,
} from '@vidyafloww/ui';
import { useTranslation } from '../../hooks/useTranslation';
import {
  formatCommunicationApiError,
  type NotificationConsentState,
} from './types';

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const CONSENT_PATH = '/api/v1/notifications/consent/';

interface ConsentFormState {
  in_app_enabled: boolean;
  email_enabled: boolean;
  sms_enabled: boolean;
  whatsapp_enabled: boolean;
  push_enabled: boolean;
  reminders_enabled: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
}

const DEFAULT_FORM: ConsentFormState = {
  in_app_enabled: true,
  email_enabled: true,
  sms_enabled: false,
  whatsapp_enabled: false,
  push_enabled: false,
  reminders_enabled: true,
  quiet_hours_start: '',
  quiet_hours_end: '',
};

export function NotificationConsentPanel({ scope }: { scope: string }) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const queryClient = useQueryClient();
  const queryKey = ['notification-consent-self', scope];

  const [form, setForm] = useState<ConsentFormState>(DEFAULT_FORM);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const consentQuery = useQuery({
    queryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<{ success: boolean; data: NotificationConsentState }>(
        CONSENT_PATH,
        { signal },
      );
      return res.data.data;
    },
  });

  useEffect(() => {
    if (consentQuery.data) {
      setForm({
        in_app_enabled: consentQuery.data.in_app_enabled,
        email_enabled: consentQuery.data.email_enabled,
        sms_enabled: consentQuery.data.sms_enabled,
        whatsapp_enabled: consentQuery.data.whatsapp_enabled,
        push_enabled: consentQuery.data.push_enabled,
        reminders_enabled: consentQuery.data.reminders_enabled,
        quiet_hours_start: consentQuery.data.quiet_hours_start || '',
        quiet_hours_end: consentQuery.data.quiet_hours_end || '',
      });
    }
  }, [consentQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async (payload: ConsentFormState) => {
      const res = await apiClient.put<{ success: boolean; data: NotificationConsentState }>(
        CONSENT_PATH,
        { ...payload, consent_source: 'portal_self_service' },
      );
      return res.data.data;
    },
    onSuccess: async (updated) => {
      setValidationError(null);
      setSavedNotice(
        t(
          'Notification consent preferences saved.',
          'सूचना सहमति प्राथमिकताएँ सहेज ली गई हैं।',
        ),
      );
      queryClient.setQueryData(queryKey, updated);
      await queryClient.invalidateQueries({ queryKey: ['notification-deliveries'] });
    },
  });

  function handleSave(event: FormEvent) {
    event.preventDefault();
    setSavedNotice(null);

    const start = form.quiet_hours_start.trim();
    const end = form.quiet_hours_end.trim();

    if ((start && !end) || (!start && end)) {
      setValidationError(
        t(
          'Enter both quiet hours start and end times, or leave both blank.',
          'कृपया शांत समय की शुरुआत और समाप्ति दोनों भरें, या दोनों को खाली छोड़ें।',
        ),
      );
      return;
    }
    if (start && !HHMM_REGEX.test(start)) {
      setValidationError(
        t(
          'Quiet hours start must be in 24-hour HH:MM format (e.g. 21:00).',
          'शांत समय की शुरुआत 24-घंटे के HH:MM प्रारूप में होनी चाहिए (जैसे 21:00)।',
        ),
      );
      return;
    }
    if (end && !HHMM_REGEX.test(end)) {
      setValidationError(
        t(
          'Quiet hours end must be in 24-hour HH:MM format (e.g. 07:00).',
          'शांत समय की समाप्ति 24-घंटे के HH:MM प्रारूप में होनी चाहिए (जैसे 07:00)।',
        ),
      );
      return;
    }
    if (start && end && start === end) {
      setValidationError(
        t(
          'Quiet hours start and end cannot be the same time.',
          'शांत समय की शुरुआत और समाप्ति एक ही समय नहीं हो सकती।',
        ),
      );
      return;
    }

    setValidationError(null);
    saveMutation.mutate({
      ...form,
      quiet_hours_start: start,
      quiet_hours_end: end,
    });
  }

  function handleResetToServer() {
    setValidationError(null);
    setSavedNotice(null);
    saveMutation.reset();
    if (consentQuery.data) {
      setForm({
        in_app_enabled: consentQuery.data.in_app_enabled,
        email_enabled: consentQuery.data.email_enabled,
        sms_enabled: consentQuery.data.sms_enabled,
        whatsapp_enabled: consentQuery.data.whatsapp_enabled,
        push_enabled: consentQuery.data.push_enabled,
        reminders_enabled: consentQuery.data.reminders_enabled,
        quiet_hours_start: consentQuery.data.quiet_hours_start || '',
        quiet_hours_end: consentQuery.data.quiet_hours_end || '',
      });
    } else {
      setForm(DEFAULT_FORM);
    }
  }

  if (consentQuery.isPending) {
    return <VFLoadingCard />;
  }

  if (consentQuery.isError) {
    return (
      <VFCard
        title={t('Notification Preferences', 'सूचना प्राथमिकताएँ')}
      >
        <div className="space-y-3 py-2">
          <p role="alert" className="text-sm text-destructive">
            {formatCommunicationApiError(
              consentQuery.error,
              t,
              t(
                'Could not load your notification preferences.',
                'आपकी सूचना प्राथमिकताएँ लोड नहीं हो सकीं।',
              ),
            )}
          </p>
          <VFButton variant="outline" size="sm" onClick={() => consentQuery.refetch()}>
            {t('Retry', 'पुनः प्रयास करें')}
          </VFButton>
        </div>
      </VFCard>
    );
  }

  const updatedAtLabel = consentQuery.data?.consent_updated_at
    ? new Date(consentQuery.data.consent_updated_at).toLocaleString(
        lang === 'hi' ? 'hi-IN' : 'en-IN',
      )
    : t('Default policy active', 'डिफ़ॉल्ट नीति सक्रिय है');

  return (
    <div className="space-y-4">
      <div
        role="note"
        className="flex items-start gap-3 rounded-[4px] border border-border bg-muted/40 p-3.5 text-sm"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-semibold text-foreground">
            {t(
              'Explicit Opt-In Protection for SMS, Push & WhatsApp',
              'SMS, पुश और WhatsApp के लिए स्पष्ट सहमति सुरक्षा',
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {t(
              'SMS, Push, and WhatsApp alerts are disabled by default until you explicitly opt in. Any school alert or retry respects your live consent immediately.',
              'जब तक आप स्पष्ट रूप से सहमति नहीं देते, SMS, पुश और WhatsApp अलर्ट डिफ़ॉल्ट रूप से बंद रहते हैं। कोई भी स्कूल अलर्ट या पुनः प्रयास आपकी वर्तमान सहमति का तुरंत पालन करता है।',
            )}
          </p>
        </div>
      </div>

      <VFCard
        title={
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            {t('Channel Consent & Reminder Controls', 'माध्यम सहमति और रिमाइंडर नियंत्रण')}
          </span>
        }
        description={t(
          'Changes apply to your active school and branch immediately and are logged in the audit trail.',
          'बदलाव आपके सक्रिय स्कूल और शाखा पर तुरंत लागू होते हैं और ऑडिट लॉग में दर्ज किए जाते हैं।',
        )}
        actions={
          <VFBadge variant={consentQuery.data?.has_saved_preference ? 'success' : 'outline'}>
            {updatedAtLabel}
          </VFBadge>
        }
      >
        <form onSubmit={handleSave} noValidate className="space-y-5">
          <div className="divide-y divide-border rounded-[4px] border border-border bg-background">
            <div className="flex items-center justify-between gap-4 p-3.5">
              <div className="min-w-0 flex-1">
                <VFSwitch
                  checked={form.in_app_enabled}
                  onChange={(e) => {
                    setSavedNotice(null);
                    setForm((prev) => ({ ...prev, in_app_enabled: e.target.checked }));
                  }}
                  label={t('In-App Notifications', 'इन-ऐप सूचनाएँ')}
                  description={t(
                    'Show school alerts and announcements inside the VidyaFloww portal.',
                    'विद्याफ़्लो पोर्टल के अंदर स्कूल अलर्ट और घोषणाएँ दिखाएँ।',
                  )}
                />
              </div>
              <VFBadge variant={form.in_app_enabled ? 'success' : 'default'}>
                {form.in_app_enabled ? t('Enabled', 'सक्रिय') : t('Disabled', 'निष्क्रिय')}
              </VFBadge>
            </div>

            <div className="flex items-center justify-between gap-4 p-3.5">
              <div className="min-w-0 flex-1">
                <VFSwitch
                  checked={form.email_enabled}
                  onChange={(e) => {
                    setSavedNotice(null);
                    setForm((prev) => ({ ...prev, email_enabled: e.target.checked }));
                  }}
                  label={t('Email Notifications', 'ईमेल सूचनाएँ')}
                  description={t(
                    'Allow institutional notices and reminders to be delivered by email.',
                    'संस्थागत सूचनाएँ और रिमाइंडर ईमेल द्वारा प्राप्त करने की अनुमति दें।',
                  )}
                />
              </div>
              <VFBadge variant={form.email_enabled ? 'success' : 'default'}>
                {form.email_enabled ? t('Enabled', 'सक्रिय') : t('Disabled', 'निष्क्रिय')}
              </VFBadge>
            </div>

            <div className="flex items-center justify-between gap-4 p-3.5">
              <div className="min-w-0 flex-1">
                <VFSwitch
                  checked={form.sms_enabled}
                  onChange={(e) => {
                    setSavedNotice(null);
                    setForm((prev) => ({ ...prev, sms_enabled: e.target.checked }));
                  }}
                  label={t('SMS Alerts (Explicit Opt-In)', 'SMS अलर्ट (स्पष्ट सहमति)')}
                  description={t(
                    'Opt in to receive SMS delivery attempts for urgent alerts and reminders.',
                    'आवश्यक अलर्ट और रिमाइंडर के लिए SMS डिलीवरी प्राप्त करने की सहमति दें।',
                  )}
                />
              </div>
              <VFBadge variant={form.sms_enabled ? 'success' : 'warning'}>
                {form.sms_enabled ? t('Opted In', 'सहमति प्राप्त') : t('Opted Out', 'अस्वीकृत')}
              </VFBadge>
            </div>

            <div className="flex items-center justify-between gap-4 p-3.5">
              <div className="min-w-0 flex-1">
                <VFSwitch
                  checked={form.whatsapp_enabled}
                  onChange={(e) => {
                    setSavedNotice(null);
                    setForm((prev) => ({ ...prev, whatsapp_enabled: e.target.checked }));
                  }}
                  label={t('WhatsApp Alerts (Explicit Opt-In)', 'WhatsApp अलर्ट (स्पष्ट सहमति)')}
                  description={t(
                    'Opt in to receive WhatsApp delivery attempts for circulars and updates.',
                    'सूचनाओं और अपडेट के लिए WhatsApp डिलीवरी प्राप्त करने की सहमति दें।',
                  )}
                />
              </div>
              <VFBadge variant={form.whatsapp_enabled ? 'success' : 'warning'}>
                {form.whatsapp_enabled
                  ? t('Opted In', 'सहमति प्राप्त')
                  : t('Opted Out', 'अस्वीकृत')}
              </VFBadge>
            </div>

            <div className="flex items-center justify-between gap-4 p-3.5">
              <div className="min-w-0 flex-1">
                <VFSwitch
                  checked={form.push_enabled}
                  onChange={(e) => {
                    setSavedNotice(null);
                    setForm((prev) => ({ ...prev, push_enabled: e.target.checked }));
                  }}
                  label={t('Push Alerts (Explicit Opt-In)', 'पुश अलर्ट (स्पष्ट सहमति)')}
                  description={t(
                    'Opt in to receive browser or mobile push notifications for urgent alerts.',
                    'आवश्यक अलर्ट के लिए ब्राउज़र या मोबाइल पुश सूचनाएँ प्राप्त करने की सहमति दें।',
                  )}
                />
              </div>
              <VFBadge variant={form.push_enabled ? 'success' : 'warning'}>
                {form.push_enabled
                  ? t('Opted In', 'सहमति प्राप्त')
                  : t('Opted Out', 'अस्वीकृत')}
              </VFBadge>
            </div>

            <div className="flex items-center justify-between gap-4 p-3.5">
              <div className="min-w-0 flex-1">
                <VFSwitch
                  checked={form.reminders_enabled}
                  onChange={(e) => {
                    setSavedNotice(null);
                    setForm((prev) => ({ ...prev, reminders_enabled: e.target.checked }));
                  }}
                  label={t('School & Fee Reminders', 'स्कूल और शुल्क रिमाइंडर')}
                  description={t(
                    'Turning this off blocks reminder and fee reminder notifications across all channels.',
                    'इसे बंद करने पर सभी माध्यमों पर रिमाइंडर और शुल्क रिमाइंडर सूचनाएँ रुक जाएँगी।',
                  )}
                />
              </div>
              <VFBadge variant={form.reminders_enabled ? 'info' : 'danger'}>
                {form.reminders_enabled ? t('Allowed', 'अनुमत') : t('Blocked', 'अवरुद्ध')}
              </VFBadge>
            </div>
          </div>

          <div className="rounded-[4px] border border-border bg-muted/20 p-3.5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Clock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>{t('Optional Quiet Hours (24-hour HH:MM)', 'वैकल्पिक शांत समय (24-घंटे HH:MM)')}</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <VFInput
                label={t('Quiet Hours Start', 'शांत समय शुरुआत')}
                placeholder="21:00"
                maxLength={5}
                value={form.quiet_hours_start}
                onChange={(e) => {
                  setSavedNotice(null);
                  setValidationError(null);
                  setForm((prev) => ({ ...prev, quiet_hours_start: e.target.value }));
                }}
              />
              <VFInput
                label={t('Quiet Hours End', 'शांत समय समाप्ति')}
                placeholder="07:00"
                maxLength={5}
                value={form.quiet_hours_end}
                onChange={(e) => {
                  setSavedNotice(null);
                  setValidationError(null);
                  setForm((prev) => ({ ...prev, quiet_hours_end: e.target.value }));
                }}
              />
            </div>
          </div>

          {validationError && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {validationError}
            </p>
          )}
          {saveMutation.isError && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {formatCommunicationApiError(
                saveMutation.error,
                t,
                t(
                  'Could not save notification preferences. Please try again.',
                  'सूचना प्राथमिकताएँ सहेजी नहीं जा सकीं। कृपया पुनः प्रयास करें।',
                ),
              )}
            </p>
          )}
          {savedNotice && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-[4px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {savedNotice}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
            <VFButton
              type="button"
              variant="outline"
              onClick={handleResetToServer}
              disabled={saveMutation.isPending}
            >
              {t('Reset', 'रीसेट करें')}
            </VFButton>
            <VFButton
              type="submit"
              isLoading={saveMutation.isPending}
              leftIcon={<Bell className="h-3.5 w-3.5" />}
            >
              {t('Save Preferences', 'प्राथमिकताएँ सहेजें')}
            </VFButton>
          </div>
        </form>
      </VFCard>
    </div>
  );
}
