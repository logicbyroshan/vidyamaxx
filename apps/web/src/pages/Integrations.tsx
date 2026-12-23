import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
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
  VFPageHeader,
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
  CheckCircle2,
  CreditCard,
  Fingerprint,
  FlaskConical,
  Lock,
  RefreshCw,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import { PaymentSandboxPanel } from './integrations/PaymentSandboxPanel';
import { RazorpayTestCheckoutPanel } from './integrations/RazorpayTestCheckoutPanel';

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

  React.useEffect(() => {
    document.title = `${t('nav.integrations')} – VidyaFloww`;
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
      return extractApiList<FeeInvoiceRecord>(res.data);
    },
  });

  const attendanceQuery = useQuery({
    queryKey: ['integrations-attendance-records', schoolId, membership?.id, branch],
    enabled: Boolean(schoolId),
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get(API_ENDPOINTS.ATTENDANCE.RECORDS, { signal });
      return extractApiList<AttendanceRecord>(res.data);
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
    schoolQuery.isFetching || invoicesQuery.isFetching || attendanceQuery.isFetching;

  const handleRefreshAll = React.useCallback(() => {
    void schoolQuery.refetch();
    void invoicesQuery.refetch();
    void attendanceQuery.refetch();
  }, [schoolQuery, invoicesQuery, attendanceQuery]);

  const school = schoolQuery.data;

  const statusTabContent = (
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
    <VFTable>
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
        {gatewayReceipts.map((rec) => (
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
    <VFTable>
      <VFTableHead>
        <VFTableRow>
          <VFTableHeaderCell>{hi ? 'प्रवेश संख्या' : 'Admission #'}</VFTableHeaderCell>
          <VFTableHeaderCell>{hi ? 'छात्र व कक्षा' : 'Student & Class'}</VFTableHeaderCell>
          <VFTableHeaderCell>{hi ? 'डिवाइस' : 'Device'}</VFTableHeaderCell>
          <VFTableHeaderCell>{hi ? 'दिनांक' : 'Date'}</VFTableHeaderCell>
          <VFTableHeaderCell>{hi ? 'पंच समय' : 'Check-In'}</VFTableHeaderCell>
          <VFTableHeaderCell>{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
        </VFTableRow>
      </VFTableHead>
      <VFTableBody>
        {biometricRecords.map((rec) => {
          const devId = extractBiometricDeviceId(rec.remarks) ?? 'Turnstile';
          return (
            <VFTableRow key={rec.id}>
              <VFTableCell className="font-mono text-xs font-semibold">
                {rec.admission_number}
              </VFTableCell>
              <VFTableCell>
                <div className="font-medium">{rec.student_name}</div>
                <div className="text-xs text-muted-foreground">{rec.class_section_label}</div>
              </VFTableCell>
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
  );

  return (
    <VFPageContainer className="overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-2">
      <VFPageHeader
        title={t('nav.integrations')}
        description={
          hi
            ? `${school?.name ? `${school.name} · ` : ''}पेमेंट गेटवे और बायोमेट्रिक हार्डवेयर एकीकरण की सुरक्षित रीड-ओनली स्थिति व रिकॉर्ड`
            : `${school?.name ? `${school.name} · ` : ''}Read-only status and live operational records for payment gateway & biometric integrations`
        }
        actions={
          <VFButton
            variant="outline"
            size="sm"
            onClick={handleRefreshAll}
            disabled={isRefreshing}
            className="rounded-[4px]"
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            {hi ? 'रीफ्रेश करें' : 'Refresh'}
          </VFButton>
        }
      />

      <div className="flex items-start gap-3 rounded-[4px] border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <VFStatCard
          title={hi ? 'गेटवे शुल्क रसीदें' : 'Gateway Receipts'}
          value={gatewayReceipts.length}
          icon={<CreditCard className="h-5 w-5" />}
          accentColor="emerald"
          isLoading={invoicesQuery.isLoading}
          description={hi ? 'ऑनलाइन / वेबहुक द्वारा निपटान' : 'Settled via online / webhook'}
        />
        <VFStatCard
          title={hi ? 'ऑनलाइन संग्रहण' : 'Online Collected'}
          value={currencyFmt.format(totalOnlineCollected)}
          icon={<CheckCircle2 className="h-5 w-5" />}
          accentColor="blue"
          isLoading={invoicesQuery.isLoading}
          description={hi ? 'सत्यापित गैर-उलट रसीदें' : 'Verified non-reversed receipts'}
        />
        <VFStatCard
          title={hi ? 'बायोमेट्रिक पंच' : 'Biometric Punches'}
          value={biometricRecords.length}
          icon={<Fingerprint className="h-5 w-5" />}
          accentColor="indigo"
          isLoading={attendanceQuery.isLoading}
          description={hi ? 'गेट टर्नस्टाइल उपस्थिति लॉग' : 'Gate turnstile attendance logs'}
        />
        <VFStatCard
          title={hi ? 'सक्रिय गेट डिवाइस' : 'Active Gate Devices'}
          value={activeDevices.length}
          icon={<Server className="h-5 w-5" />}
          accentColor="amber"
          isLoading={attendanceQuery.isLoading}
          description={
            school?.short_code
              ? `${hi ? 'स्कूल कोड' : 'School Code'}: ${school.short_code}`
              : hi
                ? 'स्कूल कोड लोड हो रहा है'
                : 'Loading school code'
          }
        />
      </div>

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
                schoolName={school?.name || 'VidyaFloww'}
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
