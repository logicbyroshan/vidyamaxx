import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { splitClassSection } from '@vidyafloww/utils';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCardContent,
  VFCardDescription,
  VFCardHeader,
  VFCardTitle,
  VFEmptyState,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
} from '@vidyafloww/ui';
import {
  Activity,
  Bell,
  CheckCircle2,
  CreditCard,
  Fingerprint,
  FlaskConical,
  Lock,
  Mail,
  MessageSquare,
  RefreshCw,
  Server,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import { PaymentSandboxPanel } from './integrations/PaymentSandboxPanel';
import { RazorpayTestCheckoutPanel } from './integrations/RazorpayTestCheckoutPanel';
import type { ChannelReadinessEntry, ChannelStatusPayload, NotificationChannel } from './communication/types';

interface SchoolProfile {
  id: string;
  name: string;
  short_code: string;
  timezone: string;
  currency: string;
  is_active: boolean;
}

interface FeeReceiptRecord {
  id: string;
  receipt_number: string;
  invoice: string;
  admission_number: string;
  student_name: string;
  amount_inr: string;
  payment_mode: string;
  period_label: string;
  paid_at: string;
  status: string;
  idempotency_key: string | null;
}

interface FeeInvoiceRecord {
  id: string;
  invoice_number: string;
  admission_number: string;
  student_name: string;
  class_section_label: string;
  net_assessed_fee_inr: string;
  paid_amount_inr: string;
  due_amount_inr: string;
  status: string;
  receipts: FeeReceiptRecord[];
}

interface AttendanceRecord {
  id: string;
  admission_number: string;
  student_name: string;
  roll_number: string;
  class_section_label: string;
  attendance_date: string;
  status: string;
  check_in_time: string;
  remarks: string;
  is_locked: boolean;
  created_at: string;
}

function isGatewayReceipt(receipt: FeeReceiptRecord): boolean {
  const mode = (receipt.payment_mode || '').toLowerCase();
  const num = (receipt.receipt_number || '').toUpperCase();
  const idem = (receipt.idempotency_key || '').toLowerCase();
  return (
    num.startsWith('GW-') ||
    idem.startsWith('webhook:') ||
    mode.includes('razorpay') ||
    mode.includes('cashfree') ||
    mode.includes('online') ||
    mode.includes('gateway') ||
    mode.includes('upi')
  );
}

function extractBiometricDeviceId(remarks: string | undefined): string | null {
  if (!remarks) return null;
  const match = remarks.match(/Biometric\s+Turnstile\s+([^\s,;]+)/i);
  if (match && match[1]) return match[1];
  if (remarks.toLowerCase().includes('biometric')) return 'Turnstile';
  return null;
}

export default function Integrations() {
  const { t, lang } = useTranslation();
  const hi = lang === 'hi';
  const membership = useGlobalStore((s) => s.activeMembership);
  const schoolId = membership?.school_id;
  const branch = useGlobalStore((s) => s.activeBranchId);
  const [activeTab, setActiveTab] = React.useState<string>('status');
  const [paymentSearch, setPaymentSearch] = React.useState('');
  const [biometricSearch, setBiometricSearch] = React.useState('');

  React.useEffect(() => {
    document.title = `${t('nav.integrations')} – AdarshFlow`;
  }, [t]);

  const schoolQuery = useQuery({
    queryKey: ['integrations-school', schoolId, membership?.id, branch],
    enabled: Boolean(schoolId),
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<{ school?: SchoolProfile; data?: SchoolProfile }>(
        API_ENDPOINTS.SCHOOLS.CURRENT,
        { signal }
      );
      return res.data.school ?? res.data.data ?? null;
    },
  });

  const invoicesQuery = useQuery({
    queryKey: ['integrations-finance-invoices', schoolId, membership?.id, branch],
    enabled: Boolean(schoolId),
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get(API_ENDPOINTS.FINANCE.INVOICES, { signal });
      return extractApiList<FeeInvoiceRecord>(res);
    },
  });

  const attendanceQuery = useQuery({
    queryKey: ['integrations-attendance-records', schoolId, membership?.id, branch],
    enabled: Boolean(schoolId),
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get(API_ENDPOINTS.ATTENDANCE.RECORDS, { signal });
      return extractApiList<AttendanceRecord>(res);
    },
  });

  const channelStatusQuery = useQuery({
    queryKey: ['integrations-channel-status', schoolId, membership?.id, branch],
    enabled: Boolean(schoolId),
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<ChannelStatusPayload>('/api/v1/notifications/channel-status/', {
        signal,
      });
      return res.data.channels;
    },
  });

  const currencyFmt = React.useMemo(
    () =>
      new Intl.NumberFormat(hi ? 'hi-IN' : 'en-IN', {
        style: 'currency',
        currency: schoolQuery.data?.currency || 'INR',
        maximumFractionDigits: 2,
      }),
    [hi, schoolQuery.data?.currency]
  );

  const formatDateTime = React.useCallback(
    (value: string | null | undefined) => {
      if (!value) return '—';
      const parsed = new Date(value);
      if (Number.isNaN(parsed.getTime())) return value;
      return parsed.toLocaleString(hi ? 'hi-IN' : 'en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    },
    [hi]
  );

  const formatDate = React.useCallback(
    (value: string | null | undefined) => {
      if (!value) return '—';
      const parsed = new Date(`${value}T00:00:00`);
      if (Number.isNaN(parsed.getTime())) return value;
      return parsed.toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { dateStyle: 'medium' });
    },
    [hi]
  );

  const gatewayReceipts = React.useMemo(() => {
    const invoices = invoicesQuery.data ?? [];
    const list: Array<FeeReceiptRecord & { invoice_number: string }> = [];
    for (const inv of invoices) {
      for (const rec of inv.receipts ?? []) {
        if (isGatewayReceipt(rec)) {
          list.push({ ...rec, invoice_number: inv.invoice_number });
        }
      }
    }
    return list.sort((a, b) => new Date(b.paid_at).getTime() - new Date(a.paid_at).getTime());
  }, [invoicesQuery.data]);

  const filteredGatewayReceipts = React.useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    if (!q) return gatewayReceipts;
    return gatewayReceipts.filter((rec) =>
      [
        rec.receipt_number,
        rec.student_name,
        rec.admission_number,
        rec.invoice_number,
        rec.payment_mode,
        rec.status,
      ].some((v) => String(v ?? '').toLowerCase().includes(q))
    );
  }, [gatewayReceipts, paymentSearch]);

  const totalOnlineCollected = React.useMemo(
    () =>
      gatewayReceipts.reduce((sum, rec) => {
        const amt = Number.parseFloat(rec.amount_inr);
        return Number.isFinite(amt) && rec.status.toUpperCase() !== 'REVERSED' ? sum + amt : sum;
      }, 0),
    [gatewayReceipts]
  );

  const biometricRecords = React.useMemo(() => {
    const rows = attendanceQuery.data ?? [];
    return rows
      .filter((row) => extractBiometricDeviceId(row.remarks) !== null)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [attendanceQuery.data]);

  const filteredBiometricRecords = React.useMemo(() => {
    const q = biometricSearch.trim().toLowerCase();
    if (!q) return biometricRecords;
    return biometricRecords.filter((rec) => {
      const devId = extractBiometricDeviceId(rec.remarks) ?? 'Turnstile';
      return [
        rec.admission_number,
        rec.student_name,
        rec.class_section_label,
        devId,
        rec.status,
        rec.attendance_date,
      ].some((v) => String(v ?? '').toLowerCase().includes(q));
    });
  }, [biometricRecords, biometricSearch]);

  const activeDevices = React.useMemo(() => {
    const map = new Map<string, { count: number; lastSeen: string }>();
    for (const row of biometricRecords) {
      const dev = extractBiometricDeviceId(row.remarks) ?? 'Turnstile';
      const existing = map.get(dev);
      if (!existing) {
        map.set(dev, { count: 1, lastSeen: row.created_at });
      } else {
        existing.count += 1;
      }
    }
    return Array.from(map.entries()).map(([deviceId, info]) => ({
      deviceId,
      count: info.count,
      lastSeen: info.lastSeen,
    }));
  }, [biometricRecords]);

  const isRefreshing =
    schoolQuery.isFetching ||
    invoicesQuery.isFetching ||
    attendanceQuery.isFetching ||
    channelStatusQuery.isFetching;

  const handleRefreshAll = React.useCallback(() => {
    void schoolQuery.refetch();
    void invoicesQuery.refetch();
    void attendanceQuery.refetch();
    void channelStatusQuery.refetch();
  }, [schoolQuery, invoicesQuery, attendanceQuery, channelStatusQuery]);

  const school = schoolQuery.data;

  const statusTabContent = (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <VFStatCard
          title={hi ? 'गेटवे शुल्क रसीदें' : 'Gateway Receipts'}
          value={gatewayReceipts.length}
          icon={<CreditCard className="h-5 w-5" />}
          accentColor="emerald"
          isLoading={invoicesQuery.isLoading}
        />
        <VFStatCard
          title={hi ? 'ऑनलाइन संग्रहण' : 'Online Collected'}
          value={currencyFmt.format(totalOnlineCollected)}
          icon={<CheckCircle2 className="h-5 w-5" />}
          accentColor="blue"
          isLoading={invoicesQuery.isLoading}
        />
        <VFStatCard
          title={hi ? 'बायोमेट्रिक पंच' : 'Biometric Punches'}
          value={biometricRecords.length}
          icon={<Fingerprint className="h-5 w-5" />}
          accentColor="indigo"
          isLoading={attendanceQuery.isLoading}
        />
        <VFStatCard
          title={hi ? 'सक्रिय गेट डिवाइस' : 'Active Gate Devices'}
          value={activeDevices.length}
          icon={<Server className="h-5 w-5" />}
          accentColor="amber"
          isLoading={attendanceQuery.isLoading}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <VFCard className="rounded-[4px]">
        <VFCardHeader className="border-b border-border/70 pb-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[4px] border border-emerald-200 bg-emerald-50 text-emerald-700">
                <CreditCard className="h-5 w-5" />
              </div>
              <div>
                <VFCardTitle>
                  {hi ? 'पेमेंट गेटवे एकीकरण' : 'Payment Gateway Integration'}
                </VFCardTitle>
                <VFCardDescription>
                  {hi
                    ? 'Razorpay और Cashfree ऑनलाइन शुल्क संग्रहण और वेबहुक सत्यापन'
                    : 'Razorpay & Cashfree online fee collection and webhook settlement'}
                </VFCardDescription>
              </div>
            </div>
            <VFBadge variant={invoicesQuery.isError ? 'warning' : 'success'}>
              {invoicesQuery.isError
                ? hi
                  ? 'सीमित पहुँच'
                  : 'Limited Access'
                : hi
                  ? 'सक्रिय (लोकल सैंडबॉक्स)'
                  : 'Active (Local Sandbox)'}
            </VFBadge>
          </div>
        </VFCardHeader>
        <VFCardContent className="space-y-4 pt-4 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-[4px] border border-border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">
                {hi ? 'समर्थित प्रदाता' : 'Supported Providers'}
              </p>
              <p className="mt-1 font-semibold">Razorpay · Cashfree · Sandbox UPI</p>
            </div>
            <div className="rounded-[4px] border border-border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">
                {hi ? 'वेबहुक सुरक्षा' : 'Webhook Verification'}
              </p>
              <p className="mt-1 flex items-center gap-1.5 font-semibold text-emerald-700">
                <ShieldCheck className="h-4 w-4" />
                HMAC-SHA256
              </p>
            </div>
            <div className="rounded-[4px] border border-border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">
                {hi ? 'ऑर्डर एंडपॉइंट' : 'Order Endpoint'}
              </p>
              <p className="mt-1 truncate font-mono text-xs">/api/v1/integrations/payment/orders/</p>
            </div>
            <div className="rounded-[4px] border border-border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">
                {hi ? 'वेबहुक एंडपॉइंट' : 'Webhook Endpoint'}
              </p>
              <p className="mt-1 truncate font-mono text-xs">/api/v1/integrations/payment/webhook/</p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-[4px] border border-border px-3 py-2.5">
            <span className="text-xs text-muted-foreground">
              {hi ? 'अंतिम गेटवे रसीद' : 'Latest Gateway Settlement'}
            </span>
            <span className="text-xs font-medium">
              {gatewayReceipts[0] ? formatDateTime(gatewayReceipts[0].paid_at) : hi ? 'कोई रिकॉर्ड नहीं' : 'No records yet'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-[4px] border border-sky-200 bg-sky-50/70 px-3 py-2.5">
            <span className="text-xs font-medium text-sky-900">
              {hi
                ? 'चेकआउट, विफलता रिकवरी, मिलान व रिफंड का परीक्षण करें'
                : 'Test checkout, failure recovery, reconciliation & refunds'}
            </span>
            <VFButton
              variant="outline"
              size="sm"
              className="rounded-[4px] shrink-0"
              onClick={() => setActiveTab('sandbox-checkout')}
              leftIcon={<FlaskConical className="h-3.5 w-3.5" />}
            >
              {hi ? 'सैंडबॉक्स खोलें' : 'Open Sandbox'}
            </VFButton>
          </div>
        </VFCardContent>
      </VFCard>

      <VFCard className="rounded-[4px]">
        <VFCardHeader className="border-b border-border/70 pb-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[4px] border border-blue-200 bg-blue-50 text-blue-700">
                <Fingerprint className="h-5 w-5" />
              </div>
              <div>
                <VFCardTitle>
                  {hi ? 'बायोमेट्रिक एवं RFID गेट' : 'Biometric & RFID Gate Sync'}
                </VFCardTitle>
                <VFCardDescription>
                  {hi
                    ? 'eSSL / ZKTeco / Matrix हार्डवेयर से स्वचालित उपस्थिति अंतर्ग्रहण'
                    : 'eSSL / ZKTeco / Matrix hardware attendance punch ingestion'}
                </VFCardDescription>
              </div>
            </div>
            <VFBadge variant={attendanceQuery.isError ? 'warning' : 'info'}>
              {attendanceQuery.isError
                ? hi
                  ? 'सीमित पहुँच'
                  : 'Limited Access'
                : hi
                  ? 'सिंक तैयार'
                  : 'Ingest Ready'}
            </VFBadge>
          </div>
        </VFCardHeader>
        <VFCardContent className="space-y-4 pt-4 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-[4px] border border-border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">
                {hi ? 'स्कूल शॉर्ट कोड' : 'School Routing Code'}
              </p>
              <p className="mt-1 font-mono font-semibold">{school?.short_code || '—'}</p>
            </div>
            <div className="rounded-[4px] border border-border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">
                {hi ? 'डिवाइस हस्ताक्षर' : 'Device Signature'}
              </p>
              <p className="mt-1 flex items-center gap-1.5 font-semibold text-blue-700">
                <ShieldCheck className="h-4 w-4" />
                HMAC-SHA256
              </p>
            </div>
            <div className="col-span-2 rounded-[4px] border border-border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">
                {hi ? 'पंच अंतर्ग्रहण एंडपॉइंट' : 'Punch Ingest Endpoint'}
              </p>
              <p className="mt-1 truncate font-mono text-xs">/api/v1/integrations/biometric/punch/</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border px-3 py-2.5">
            <span className="text-xs text-muted-foreground">
              {hi ? 'देखे गए सक्रिय टर्नस्टाइल' : 'Observed Active Devices'}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {activeDevices.length > 0 ? (
                activeDevices.map((dev) => (
                  <VFBadge key={dev.deviceId} variant="outline">
                    {dev.deviceId} ({dev.count})
                  </VFBadge>
                ))
              ) : (
                <span className="text-xs font-medium text-muted-foreground">
                  {hi ? 'अभी तक कोई डिवाइस पंच नहीं' : 'No device punches recorded yet'}
                </span>
              )}
            </div>
          </div>
        </VFCardContent>
      </VFCard>
      </div>

      <VFCard className="rounded-[4px]">
        <VFCardHeader className="border-b border-border/70 pb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[4px] border border-orange-200 bg-orange-50 text-primary">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div>
                <VFCardTitle>
                  {hi ? 'संदेश व सूचना माध्यम (Messaging & Notification Channels)' : 'Messaging & Notification Channels'}
                </VFCardTitle>
                <VFCardDescription>
                  {hi
                    ? 'Email SMTP, SMS TRAI DLT, Push, WhatsApp Cloud API व इन-ऐप की गैर-गोपनीय तैयारी और सैंडबॉक्स सूचना'
                    : 'Non-secret server configuration readiness & test-sandbox status for Email SMTP, SMS TRAI DLT, Push, and WhatsApp Cloud API'}
                </VFCardDescription>
              </div>
            </div>
            <a
              href="/communication"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[4px] border border-border bg-white hover:bg-slate-50 text-xs font-semibold text-foreground transition-colors"
            >
              <FlaskConical className="h-3.5 w-3.5 text-primary" />
              {hi ? 'डिलीवरी सैंडबॉक्स खोलें' : 'Open Delivery Sandbox'}
            </a>
          </div>
        </VFCardHeader>
        <VFCardContent className="space-y-4 pt-4 text-sm">
          <div className="flex items-start gap-2.5 rounded-[4px] border border-sky-200 bg-sky-50/70 px-3 py-2.5 text-xs text-sky-900">
            <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
            <span>
              {hi
                ? 'टेस्ट-सैंडबॉक्स सूचना: जब तक सर्वर एनवायरनमेंट में प्रदाता क्रेडेंशियल और लाइव फ़्लैग सेट नहीं किए जाते, SMS, ईमेल, पुश और WhatsApp अलर्ट केवल सहमति-आधारित स्थानीय सैंडबॉक्स में चलते हैं।'
                : 'Test-Sandbox Notice: Unless server provider credentials and explicit live/allowlist flags are configured, SMS, Email, Push, and WhatsApp run in consent-gated local sandbox mode and never dispatch live messages.'}
            </span>
          </div>

          {channelStatusQuery.isPending ? (
            <p className="text-xs text-muted-foreground">
              {hi ? 'माध्यम स्थिति लोड हो रही है...' : 'Loading channel readiness status...'}
            </p>
          ) : channelStatusQuery.isError ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {hi
                ? 'माध्यम स्थिति लोड नहीं हो सकी। सुनिश्चित करें कि आपके पास संचार देखने की अनुमति है।'
                : 'Unable to load messaging channel status. Verify communication permissions.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  {
                    key: 'email' as NotificationChannel,
                    title: hi ? 'ईमेल (SMTP)' : 'Email SMTP',
                    icon: <Mail className="h-4 w-4 text-blue-700" />,
                  },
                  {
                    key: 'sms' as NotificationChannel,
                    title: hi ? 'SMS (TRAI DLT)' : 'SMS TRAI DLT',
                    icon: <Smartphone className="h-4 w-4 text-emerald-700" />,
                  },
                  {
                    key: 'push' as NotificationChannel,
                    title: hi ? 'पुश अलर्ट' : 'Push Notifications',
                    icon: <Bell className="h-4 w-4 text-amber-700" />,
                  },
                  {
                    key: 'whatsapp' as NotificationChannel,
                    title: 'WhatsApp Cloud API',
                    icon: <MessageSquare className="h-4 w-4 text-emerald-700" />,
                  },
                ] as const
              ).map(({ key, title, icon }) => {
                const entry: ChannelReadinessEntry | undefined = channelStatusQuery.data?.[key];
                const badgeVariant = !entry
                  ? 'default'
                  : entry.ready || entry.mode === 'live' || entry.mode === 'live_smtp'
                    ? 'success'
                    : entry.mode === 'test_transport'
                      ? 'info'
                      : entry.mode === 'unconfigured'
                        ? 'danger'
                        : 'warning';
                const statusText = !entry
                  ? '—'
                  : entry.ready || entry.mode === 'live' || entry.mode === 'live_smtp'
                    ? hi ? 'सक्रिय' : 'Configured & Ready'
                    : entry.mode === 'test_transport'
                      ? hi ? 'टेस्ट ट्रांसपोर्ट' : 'Allowlisted Test Mode'
                      : entry.mode === 'unconfigured'
                        ? hi ? 'अकॉन्फ़िगर्ड' : 'Unconfigured'
                        : hi ? 'लोकल सैंडबॉक्स' : 'Local Sandbox';
                return (
                  <div
                    key={key}
                    className="rounded-[4px] border border-border bg-muted/20 p-3 space-y-2 flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-xs text-foreground">
                          {icon}
                          {title}
                        </span>
                        <VFBadge variant={badgeVariant}>{statusText}</VFBadge>
                      </div>
                      <p className="text-[11px] font-mono text-muted-foreground">
                        {entry?.provider || '—'} · {entry?.configured ? (hi ? 'क्रेडेंशियल सेट' : 'Credentials Present') : (hi ? 'क्रेडेंशियल अनुपस्थित' : 'Credentials Missing')}
                      </p>
                    </div>
                    {entry?.environment_blocker ? (
                      <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-[4px] p-2">
                        {entry.environment_blocker}
                      </p>
                    ) : (
                      <p className="text-[11px] text-emerald-700">
                        {hi ? 'प्रदाता डिलीवरी के लिए तैयार है।' : 'Provider ready for dispatch.'}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </VFCardContent>
      </VFCard>
    </div>
  );

  const paymentTabContent = invoicesQuery.isLoading ? (
    <VFLoadingTable rows={5} cols={6} />
  ) : invoicesQuery.isError ? (
    <VFEmptyState
      title={hi ? 'भुगतान रिकॉर्ड लोड नहीं हो सके' : 'Unable to load payment records'}
      description={
        hi
          ? 'सुनिश्चित करें कि आपके पास शुल्क और वित्त देखने की अनुमति है।'
          : 'Verify you have permission to view school fee invoices and receipts.'
      }
      primaryAction={{
        label: hi ? 'पुनः प्रयास करें' : 'Retry',
        onClick: () => void invoicesQuery.refetch(),
      }}
    />
  ) : gatewayReceipts.length === 0 ? (
    <VFEmptyState
      icon={<CreditCard className="h-6 w-6" />}
      title={hi ? 'कोई ऑनलाइन गेटवे रसीद नहीं' : 'No online gateway receipts yet'}
      description={
        hi
          ? 'जब भुगतान गेटवे वेबहुक द्वारा शुल्क रसीदें पोस्ट की जाएंगी, तो वे यहाँ दिखाई देंगी।'
          : 'Settled receipts from Razorpay, Cashfree, or UPI webhooks will appear here.'
      }
    />
  ) : (
    <VFCard
      bodyClassName="p-0"
      title={hi ? 'भुगतान रसीद लॉग' : 'Payment Gateway Receipts'}
      description={
        hi
          ? `कुल ${filteredGatewayReceipts.length} रसीदें`
          : `${filteredGatewayReceipts.length} settled receipt(s)`
      }
      actions={
        <VFSearchBar
          size="sm"
          showShortcut={false}
          className="sm:w-72"
          value={paymentSearch}
          onChange={setPaymentSearch}
          onSearch={setPaymentSearch}
          aria-label={hi ? 'भुगतान रसीद खोजें' : 'Search payment receipts'}
          placeholder={hi ? 'रसीद, छात्र, इनवॉइस या मोड खोजें' : 'Search receipt, student, invoice, or mode'}
        />
      }
    >
      {filteredGatewayReceipts.length === 0 ? (
        <div className="p-4">
          <VFEmptyState
            icon={<CreditCard className="h-6 w-6" />}
            title={hi ? 'कोई मेल खाती रसीद नहीं' : 'No matching gateway receipts'}
            description={
              hi
                ? 'किसी अन्य रसीद संख्या, छात्र नाम या इनवॉइस से खोजें।'
                : 'Try adjusting your search query for receipt number, student, or invoice.'
            }
          />
        </div>
      ) : (
        <VFTable containerClassName="border-0 rounded-none">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell>{hi ? 'रसीद संख्या' : 'Receipt #'}</VFTableHeaderCell>
              <VFTableHeaderCell>{hi ? 'छात्र / प्रवेश संख्या' : 'Student / Adm #'}</VFTableHeaderCell>
              <VFTableHeaderCell>{hi ? 'इनवॉइस' : 'Invoice #'}</VFTableHeaderCell>
              <VFTableHeaderCell>{hi ? 'भुगतान माध्यम' : 'Payment Mode'}</VFTableHeaderCell>
              <VFTableHeaderCell align="right">{hi ? 'राशि' : 'Amount'}</VFTableHeaderCell>
              <VFTableHeaderCell>{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
              <VFTableHeaderCell>{hi ? 'दिनांक व समय' : 'Settled At'}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {filteredGatewayReceipts.map((rec) => (
              <VFTableRow key={rec.id}>
                <VFTableCell className="font-mono text-xs font-semibold">
                  {rec.receipt_number}
                </VFTableCell>
                <VFTableCell>
                  <div className="font-medium">{rec.student_name}</div>
                  <div className="text-xs text-muted-foreground">{rec.admission_number}</div>
                </VFTableCell>
                <VFTableCell className="font-mono text-xs">{rec.invoice_number}</VFTableCell>
                <VFTableCell>{rec.payment_mode}</VFTableCell>
                <VFTableCell align="right" className="font-semibold">
                  {currencyFmt.format(Number.parseFloat(rec.amount_inr) || 0)}
                </VFTableCell>
                <VFTableCell>
                  <VFBadge variant={rec.status.toUpperCase() === 'REVERSED' ? 'danger' : 'success'}>
                    {rec.status}
                  </VFBadge>
                </VFTableCell>
                <VFTableCell className="text-xs text-muted-foreground">
                  {formatDateTime(rec.paid_at)}
                </VFTableCell>
              </VFTableRow>
            ))}
          </VFTableBody>
        </VFTable>
      )}
    </VFCard>
  );

  const biometricTabContent = attendanceQuery.isLoading ? (
    <VFLoadingTable rows={5} cols={6} />
  ) : attendanceQuery.isError ? (
    <VFEmptyState
      title={hi ? 'बायोमेट्रिक रिकॉर्ड लोड नहीं हो सके' : 'Unable to load biometric records'}
      description={
        hi
          ? 'उपस्थिति रिकॉर्ड प्राप्त करने में त्रुटि हुई। कृपया पुनः प्रयास करें।'
          : 'Could not retrieve attendance records for this school.'
      }
      primaryAction={{
        label: hi ? 'पुनः प्रयास करें' : 'Retry',
        onClick: () => void attendanceQuery.refetch(),
      }}
    />
  ) : biometricRecords.length === 0 ? (
    <VFEmptyState
      icon={<Fingerprint className="h-6 w-6" />}
      title={hi ? 'कोई बायोमेट्रिक पंच रिकॉर्ड नहीं' : 'No biometric punch records yet'}
      description={
        hi
          ? 'टर्नस्टाइल या RFID डिवाइस से प्राप्त उपस्थिति पंच यहाँ सूचीबद्ध होंगे।'
          : 'Attendance punches ingested from biometric turnstiles will appear here.'
      }
    />
  ) : (
    <VFCard
      bodyClassName="p-0"
      title={hi ? 'बायोमेट्रिक पंच लॉग' : 'Biometric Turnstile Logs'}
      description={
        hi
          ? `कुल ${filteredBiometricRecords.length} पंच रिकॉर्ड`
          : `${filteredBiometricRecords.length} punch record(s)`
      }
      actions={
        <VFSearchBar
          size="sm"
          showShortcut={false}
          className="sm:w-72"
          value={biometricSearch}
          onChange={setBiometricSearch}
          onSearch={setBiometricSearch}
          aria-label={hi ? 'बायोमेट्रिक रिकॉर्ड खोजें' : 'Search biometric logs'}
          placeholder={hi ? 'प्रवेश संख्या, छात्र, कक्षा या डिवाइस खोजें' : 'Search admission #, student, class, or device'}
        />
      }
    >
      {filteredBiometricRecords.length === 0 ? (
        <div className="p-4">
          <VFEmptyState
            icon={<Fingerprint className="h-6 w-6" />}
            title={hi ? 'कोई मेल खाता पंच रिकॉर्ड नहीं' : 'No matching biometric punches'}
            description={
              hi
                ? 'किसी अन्य छात्र, कक्षा या डिवाइस नाम से खोजें।'
                : 'Try adjusting your search query for admission number, student, or device.'
            }
          />
        </div>
      ) : (
        <VFTable containerClassName="border-0 rounded-none">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell>{hi ? 'प्रवेश संख्या' : 'Admission #'}</VFTableHeaderCell>
              <VFTableHeaderCell>{hi ? 'छात्र नाम' : 'Student Name'}</VFTableHeaderCell>
              <VFTableHeaderCell align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
              <VFTableHeaderCell align="center">{hi ? 'सेक्शन' : 'Section'}</VFTableHeaderCell>
              <VFTableHeaderCell>{hi ? 'डिवाइस' : 'Device'}</VFTableHeaderCell>
              <VFTableHeaderCell>{hi ? 'दिनांक' : 'Date'}</VFTableHeaderCell>
              <VFTableHeaderCell>{hi ? 'पंच समय' : 'Check-In'}</VFTableHeaderCell>
              <VFTableHeaderCell>{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {filteredBiometricRecords.map((rec) => {
              const devId = extractBiometricDeviceId(rec.remarks) ?? 'Turnstile';
              const parsed = splitClassSection(rec.class_section_label);
              return (
                <VFTableRow key={rec.id}>
                  <VFTableCell className="font-mono text-xs font-semibold">
                    {rec.admission_number}
                  </VFTableCell>
                  <VFTableCell className="font-medium text-slate-950 truncate">{rec.student_name}</VFTableCell>
                  <VFTableCell align="center" className="text-xs font-semibold text-slate-800">{parsed.className}</VFTableCell>
                  <VFTableCell align="center" className="font-mono text-xs text-slate-700">{parsed.section}</VFTableCell>
                  <VFTableCell>
                    <VFBadge variant="outline">{devId}</VFBadge>
                  </VFTableCell>
                  <VFTableCell className="text-xs">{formatDate(rec.attendance_date)}</VFTableCell>
                  <VFTableCell className="font-mono text-xs">{rec.check_in_time || '—'}</VFTableCell>
                  <VFTableCell>
                    <VFBadge variant={rec.status === 'Late' ? 'warning' : 'success'}>
                      {rec.status}
                    </VFBadge>
                  </VFTableCell>
                </VFTableRow>
              );
            })}
          </VFTableBody>
        </VFTable>
      )}
    </VFCard>
  );

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex items-center gap-2 min-w-0">
          {school?.name && (
            <span className="text-xs font-semibold text-muted-foreground truncate">
              {school.name}
            </span>
          )}
        </div>
        <VFButton
          variant="outline"
          size="sm"
          onClick={handleRefreshAll}
          disabled={isRefreshing}
          className="h-8 rounded-[4px]"
        >
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          {hi ? 'रीफ्रेश करें' : 'Refresh'}
        </VFButton>
      </VFPageToolbar>

      <div className="shrink-0 flex items-start gap-3 rounded-[4px] border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div>
          <span className="font-semibold">
            {hi ? 'क्रेडेंशियल सुरक्षा नीति:' : 'Credential Security Policy:'}{' '}
          </span>
          {hi
            ? 'API कुंजियाँ, वेबहुक सीक्रेट और बायोमेट्रिक डिवाइस हस्ताक्षर केवल सर्वर एनवायरनमेंट में सुरक्षित रहते हैं। यह पृष्ठ कोई क्रेडेंशियल प्रदर्शित या एकत्र नहीं करता है।'
            : 'Gateway API keys, webhook secrets, and biometric device HMAC secrets are managed exclusively on the server and are never displayed or collected in the browser.'}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-2">
      <VFTabs
        variant="top-bar"
        panelClassName="px-0 sm:px-0"
        activeTabId={activeTab}
        onTabChange={setActiveTab}
        items={[
          {
            id: 'status',
            label: hi ? 'एकीकरण स्थिति' : 'Integration Status',
            icon: <Activity className="h-4 w-4" />,
            content: statusTabContent,
          },
          {
            id: 'sandbox-checkout',
            label: hi ? 'भुगतान सैंडबॉक्स व रिफंड' : 'Sandbox, Reconciliation & Refunds',
            icon: <FlaskConical className="h-4 w-4" />,
            content: (
              <PaymentSandboxPanel
                schoolId={schoolId}
                membershipId={membership?.id}
                branchId={branch}
                currency={school?.currency || 'INR'}
              />
            ),
          },
          {
            id: 'razorpay-test-checkout',
            label: hi ? 'Razorpay टेस्ट चेकआउट' : 'Razorpay Test Checkout',
            icon: <CreditCard className="h-4 w-4" />,
            content: (
              <RazorpayTestCheckoutPanel
                schoolId={schoolId}
                membershipId={membership?.id}
                branchId={branch}
                schoolName={school?.name || 'AdarshFlow'}
                currency={school?.currency || 'INR'}
              />
            ),
          },
          {
            id: 'payment-records',
            label: hi ? 'भुगतान रसीद रिकॉर्ड' : 'Payment Records',
            icon: <CreditCard className="h-4 w-4" />,
            badge: gatewayReceipts.length,
            content: paymentTabContent,
          },
          {
            id: 'biometric-records',
            label: hi ? 'बायोमेट्रिक पंच रिकॉर्ड' : 'Biometric Records',
            icon: <Fingerprint className="h-4 w-4" />,
            badge: biometricRecords.length,
            content: biometricTabContent,
          },
        ]}
      />
      </div>
    </VFPageContainer>
  );
}
