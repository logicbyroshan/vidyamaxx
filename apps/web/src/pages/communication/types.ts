import { ApiError } from '@vidyafloww/api';

export type TranslateFn = (en: string, hi: string) => string;

export type NotificationChannel = 'in_app' | 'email' | 'sms' | 'push' | 'whatsapp';

export type NotificationCategory =
  | 'reminder'
  | 'circular'
  | 'message_alert'
  | 'fee_reminder'
  | 'attendance_alert';

export type DeliveryStatus =
  | 'queued'
  | 'delivered'
  | 'failed'
  | 'blocked_no_consent'
  | 'exhausted';

export interface NotificationConsentState {
  id: string | null;
  user_id: string;
  full_name: string;
  email: string;
  phone: string;
  school_id: string;
  branch_id: string | null;
  has_saved_preference: boolean;
  in_app_enabled: boolean;
  email_enabled: boolean;
  sms_enabled: boolean;
  whatsapp_enabled: boolean;
  push_enabled: boolean;
  reminders_enabled: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
  consent_source: string;
  consent_updated_at: string | null;
}

export interface RecipientDirectoryEntry {
  user_id: string;
  membership_id: string;
  full_name: string;
  email: string;
  phone: string;
  user_type: string;
  branch_id: string | null;
  consent: NotificationConsentState;
}

export interface DeliveryAttemptRecord {
  id: string;
  recipient_user_id: string;
  recipient_name: string;
  recipient_email: string;
  channel: NotificationChannel;
  category: NotificationCategory;
  subject: string;
  message_body: string;
  status: DeliveryStatus;
  attempt_count: number;
  max_retries: number;
  is_simulated: boolean;
  simulated_provider_ref: string;
  last_error: string;
  idempotency_key: string;
  next_retry_at: string | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
  can_retry: boolean;
}

export interface DeliverySummaryCounts {
  total: number;
  queued: number;
  delivered: number;
  failed: number;
  blocked_no_consent: number;
  exhausted: number;
}

export interface ChannelReadinessEntry {
  channel: NotificationChannel;
  label: string;
  provider: string;
  configured: boolean;
  ready: boolean;
  mode: string;
  environment_blocker: string;
  details?: Record<string, unknown>;
}

export interface ChannelStatusPayload {
  success: boolean;
  channels: Record<NotificationChannel, ChannelReadinessEntry>;
}

export interface DeliveriesListPayload {
  success: boolean;
  simulation_only: boolean;
  whatsapp_test_transport?: {
    enabled: boolean;
    allowlist_configured: boolean;
    allowlist_suffix: string;
  };
  summary: DeliverySummaryCounts;
  recipients: RecipientDirectoryEntry[];
  results: DeliveryAttemptRecord[];
}

export function formatCommunicationApiError(
  error: unknown,
  t: TranslateFn,
  fallback: string,
): string {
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
            return msgs
              .filter(Boolean)
              .map((m) => (key === 'non_field_errors' ? m : `${key}: ${m}`));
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
