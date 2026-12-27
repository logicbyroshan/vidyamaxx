import * as React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  VFPageContainer,
  VFPageToolbar,
  VFCard,
  VFButton,
  VFBadge,
  VFCheckbox,
  VFDialog,
  VFDrawer,
  VFInput,
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableHead,
  VFTableHeaderCell,
  VFTableBody,
  VFTableRow,
  VFTableCell,
  cn,
} from '@vidyafloww/ui';
import {
  Award,
  Building2,
  Calendar,
  Check,
  Download,
  Edit3,
  Key,
  Lock,
  Plus,
  Receipt,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { getEffectiveRoles, ROLES } from '@vidyafloww/constants';
import { escapeCsvCell, escapeHtml } from '@vidyafloww/utils';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { apiClient, getAuthToken } from '@vidyafloww/api';

export const Route = createFileRoute('/license')({
  component: LicenseManagementPage,
});

type InvoiceStatus = 'Paid' | 'Processing' | 'Scheduled' | 'Failed';
type HistoryTab = 'ALL' | InvoiceStatus;

interface InvoiceRecord {
  id: string;
  invoiceNo: string;
  rawDate: string;
  date: string;
  amountValue: number;
  amount: string;
  description: string;
  method: string;
  status: InvoiceStatus;
}

interface SubscriptionPayload {
  id?: string;
  tenant_name?: string;
  tenant_gstin?: string;
  tenant_contact_email?: string;
  plan_code?: string;
  plan_name?: string;
  price_monthly_inr?: string | number;
  price_annual_inr?: string | number;
  max_schools?: number;
  max_students?: number;
  active_schools_count?: number;
  active_students_count?: number;
  license_key_prefix?: string;
  license_activated_at?: string | null;
  requires_activation?: boolean;
  status?: string;
  current_period_start?: string;
  current_period_end?: string;
  payment_method_brand?: string;
  payment_method_last4?: string;
  invoices?: Array<{
    id: string;
    invoice_number: string;
    billing_date: string;
    description: string;
    amount_inr: string;
    payment_method_label: string;
    status: string;
  }>;
}

const formatInr = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`;

const formatDisplayDate = (iso?: string | null): string => {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

function LicenseManagementPage() {
  const { activeMembership } = useGlobalStore();
  const scope = [activeMembership?.id, activeMembership?.tenant_id, activeMembership?.school_id].join('/');
  return <LicenseManagement key={scope} />;
}

function LicenseManagement() {
  const { schoolProfile, addNotification, activeMembership, memberships, currentUser } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const queryClient = useQueryClient();
  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const isPlatformAdmin = effectiveRoles.includes(ROLES.PLATFORM_ADMIN);
  const canActivate = isPlatformAdmin;
  const activateLabel = tr('Activate License', 'लाइसेंस सक्रिय करें');

  React.useEffect(() => {
    document.title = t('nav.license') + ' – VidyaFloww';
  }, [t]);

  const [isActivationOpen, setIsActivationOpen] = React.useState(false);
  const [activationKey, setActivationKey] = React.useState('');
  const [isActivating, setIsActivating] = React.useState(false);
  const [activationError, setActivationError] = React.useState(false);
  const [isUpdateCardModalOpen, setIsUpdateCardModalOpen] = React.useState(false);
  const [isPayEarlyModalOpen, setIsPayEarlyModalOpen] = React.useState(false);
  const [isProcessingPayment, setIsProcessingPayment] = React.useState(false);
  const [isCreateSubOpen, setIsCreateSubOpen] = React.useState(false);
  const [isCreatingSub, setIsCreatingSub] = React.useState(false);
  const [historyTab, setHistoryTab] = React.useState<HistoryTab>('ALL');
  const [historySearch, setHistorySearch] = React.useState('');

  const [availablePlans, setAvailablePlans] = React.useState<
    Array<{
      code: string;
      name: string;
      price_monthly_inr?: string | number;
      price_annual_inr?: string | number;
      max_schools?: number;
      max_students?: number;
    }>
  >([]);
  const [subForm, setSubForm] = React.useState({
    plan_code: 'ENTERPRISE_PLUS',
    school_name: '',
    school_short_code: '',
    city: '',
    platform_admin_email: currentUser?.email || '',
    platform_admin_name: currentUser?.full_name || '',
    billing_cycle: 'annual' as 'annual' | 'monthly',
    mark_platform_admin_as_school_admin: true,
  });
  const [dualAdminData, setDualAdminData] = React.useState<{
    platform_admins: Array<{
      user_id: string;
      email: string;
      full_name: string;
      school_admin_school_ids: string[];
    }>;
    schools: Array<{ id: string; name: string; short_code: string }>;
  } | null>(null);
  const [updatingDualKey, setUpdatingDualKey] = React.useState<string | null>(null);

  const [cardholderName, setCardholderName] = React.useState(schoolProfile.name || 'VidyaFloww International Academy');
  const [cardNumber, setCardNumber] = React.useState('•••• •••• •••• 4242');
  const [expiryDate, setExpiryDate] = React.useState('');
  const [subscriptionData, setSubscriptionData] = React.useState<SubscriptionPayload | null>(null);

  const loadSubscription = React.useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const res = await apiClient.get('/platform/subscription/');
      const sub: SubscriptionPayload | undefined = res.data?.subscription;
      if (sub) {
        setSubscriptionData(sub);
        if (sub.payment_method_last4) {
          setCardNumber(`•••• •••• •••• ${sub.payment_method_last4}`);
        }
        if (sub.tenant_name) {
          setCardholderName(sub.tenant_name);
        }
      }
    } catch (err) {
      addNotification({
        title: tr('Could Not Load Subscription', 'सदस्यता विवरण लोड नहीं हुआ'),
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addNotification, isHindi]);

  const loadPlatformAccessControls = React.useCallback(async () => {
    if (!getAuthToken() || !isPlatformAdmin) return;
    try {
      const [plansRes, dualRes] = await Promise.allSettled([
        apiClient.get('/platform/subscriptions/create/'),
        apiClient.get('/platform/dual-admin/'),
      ]);
      if (plansRes.status === 'fulfilled' && Array.isArray(plansRes.value.data?.plans)) {
        const plans = plansRes.value.data.plans;
        setAvailablePlans(plans);
        if (plans.length > 0) {
          setSubForm((prev) => ({
            ...prev,
            plan_code: plans.some((p: { code: string }) => p.code === prev.plan_code) ? prev.plan_code : plans[0].code,
          }));
        }
      }
      if (dualRes.status === 'fulfilled' && dualRes.value.data) {
        setDualAdminData({
          platform_admins: Array.isArray(dualRes.value.data.platform_admins) ? dualRes.value.data.platform_admins : [],
          schools: Array.isArray(dualRes.value.data.schools) ? dualRes.value.data.schools : [],
        });
      }
    } catch {
      // handled gracefully
    }
  }, [isPlatformAdmin]);

  React.useEffect(() => {
    void loadSubscription();
    void loadPlatformAccessControls();
  }, [loadSubscription, loadPlatformAccessControls]);

  const invoicesList: InvoiceRecord[] = React.useMemo(() => {
    const rows = subscriptionData?.invoices ?? [];
    return rows.map((inv) => {
      const raw = String(inv.status || '').toUpperCase();
      const normalizedStatus: InvoiceStatus =
        raw === 'FAILED'
          ? 'Failed'
          : raw === 'PROCESSING'
          ? 'Processing'
          : raw === 'SCHEDULED' || raw === 'PENDING'
          ? 'Scheduled'
          : 'Paid';
      const numeric = Number(inv.amount_inr || 0);
      return {
        id: inv.id,
        invoiceNo: inv.invoice_number,
        rawDate: inv.billing_date,
        date: formatDisplayDate(inv.billing_date),
        amountValue: numeric,
        amount: formatInr(numeric),
        description: inv.description,
        method: inv.payment_method_label || '—',
        status: normalizedStatus,
      };
    });
  }, [subscriptionData]);

  const statusCounts = React.useMemo(() => {
    const counts: Record<HistoryTab, number> = {
      ALL: invoicesList.length,
      Paid: 0,
      Processing: 0,
      Scheduled: 0,
      Failed: 0,
    };
    for (const inv of invoicesList) {
      counts[inv.status] += 1;
    }
    return counts;
  }, [invoicesList]);

  const filteredInvoices = React.useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return invoicesList.filter((inv) => {
      if (historyTab !== 'ALL' && inv.status !== historyTab) return false;
      if (!q) return true;
      return (
        inv.invoiceNo.toLowerCase().includes(q) ||
        inv.description.toLowerCase().includes(q) ||
        inv.method.toLowerCase().includes(q) ||
        inv.date.toLowerCase().includes(q)
      );
    });
  }, [invoicesList, historyTab, historySearch]);

  const totalPaidAmount = React.useMemo(
    () =>
      invoicesList
        .filter((inv) => inv.status === 'Paid')
        .reduce((sum, inv) => sum + inv.amountValue, 0),
    [invoicesList]
  );
  const latestInvoice = invoicesList[0] ?? null;

  // Derived real license & term metrics
  const subscriptionStatus = subscriptionData?.status?.toUpperCase();
  const todayIso = new Intl.DateTimeFormat('sv-SE').format(new Date());
  const isExpired = Boolean(subscriptionData?.current_period_end && subscriptionData.current_period_end < todayIso);
  const activationRequired = Boolean(subscriptionData?.requires_activation && !subscriptionData.license_activated_at);
  const isUsableSubscription = !isExpired && (subscriptionStatus === 'ACTIVE' || subscriptionStatus === 'TRIAL');
  const isActive = isUsableSubscription && !activationRequired;
  const statusLabel = isExpired
    ? tr('EXPIRED', 'समाप्त')
    : activationRequired
    ? tr('ACTIVATION REQUIRED', 'सक्रियण आवश्यक')
    : subscriptionData?.status || tr('UNAVAILABLE', 'उपलब्ध नहीं');

  const paymentBrand = (subscriptionData?.payment_method_brand || 'VISA').toUpperCase();
  const paymentLast4 = subscriptionData?.payment_method_last4 || '4242';
  const annualPrice = Number(subscriptionData?.price_annual_inr || 0);
  const monthlyPrice = Number(subscriptionData?.price_monthly_inr || 0);
  const maxSchools = subscriptionData?.max_schools ?? 0;
  const activeSchools = subscriptionData?.active_schools_count ?? 0;
  const maxStudents = subscriptionData?.max_students ?? 0;
  const activeStudents = subscriptionData?.active_students_count ?? 0;

  const schoolUsagePct = maxSchools > 0 ? Math.min(100, Math.round((activeSchools / maxSchools) * 100)) : 0;
  const studentUsagePct = maxStudents > 0 ? Math.min(100, Math.round((activeStudents / maxStudents) * 100)) : 0;

  const startDate = subscriptionData?.current_period_start ? new Date(subscriptionData.current_period_start) : null;
  const endDate = subscriptionData?.current_period_end ? new Date(subscriptionData.current_period_end) : null;
  const remainingDays =
    endDate && !Number.isNaN(endDate.getTime())
      ? Math.max(0, Math.ceil((endDate.getTime() - Date.now()) / 86400000))
      : null;
  const termProgressPct =
    startDate && endDate && !Number.isNaN(startDate.getTime()) && !Number.isNaN(endDate.getTime())
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(((Date.now() - startDate.getTime()) / Math.max(1, endDate.getTime() - startDate.getTime())) * 100)
          )
        )
      : 0;

  const renewalTermLabel = React.useMemo(() => {
    if (!endDate || Number.isNaN(endDate.getTime())) return '—';
    const nextStart = new Date(endDate.getTime() + 86400000);
    const nextEnd = new Date(nextStart);
    nextEnd.setFullYear(nextEnd.getFullYear() + 1);
    nextEnd.setDate(nextEnd.getDate() - 1);
    return `${nextStart.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} – ${nextEnd.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`;
  }, [endDate]);

  const closeActivation = () => {
    if (isActivating) return;
    setActivationKey('');
    setActivationError(false);
    setIsActivationOpen(false);
  };

  const handleActivate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const key = activationKey.trim();
    if (!key || !canActivate || isActivating) return;
    setIsActivating(true);
    setActivationError(false);
    try {
      await apiClient.post('/platform/subscription/activate/', { license_key: key });
      setActivationKey('');
      setIsActivationOpen(false);
      await Promise.all([
        loadSubscription(),
        queryClient.invalidateQueries({ queryKey: ['school-module-settings'] }),
      ]);
      addNotification({
        title: tr('License Activated', 'लाइसेंस सक्रिय हुआ'),
        description: tr('Plan module access has been refreshed.', 'प्लान के मॉड्यूल अपडेट हो गए हैं।'),
        type: 'success',
      });
    } catch {
      setActivationError(true);
    } finally {
      setIsActivating(false);
    }
  };

  const handleDownloadInvoice = (invoiceNo: string) => {
    const target = invoicesList.find((i) => i.invoiceNo === invoiceNo);
    const safeInvoiceNo = escapeHtml(invoiceNo);
    const safeFilePrefix = invoiceNo.replace(/[^A-Za-z0-9_-]/g, '_') || 'invoice';
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${safeInvoiceNo}</title><style>body{font-family:'Anek Devanagari',system-ui,-apple-system,sans-serif;padding:32px;color:#0f172a;max-width:680px;margin:auto}h1{font-size:20px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:20px}td,th{border:1px solid #cbd5e1;padding:10px;text-align:left;font-size:13px}th{background:#f8fafc;width:36%}</style></head><body><h1>VidyaFloww Tax Invoice — ${safeInvoiceNo}</h1><p>${escapeHtml(subscriptionData?.tenant_name || schoolProfile.name)}${subscriptionData?.tenant_gstin ? ` · GSTIN: ${escapeHtml(subscriptionData.tenant_gstin)}` : ''}</p><table><tr><th>License Prefix</th><td>${escapeHtml(subscriptionData?.license_key_prefix ?? '—')}</td></tr><tr><th>Billing Date</th><td>${escapeHtml(target?.date ?? '—')}</td></tr><tr><th>Description</th><td>${escapeHtml(target?.description ?? '—')}</td></tr><tr><th>Amount</th><td><strong>${escapeHtml(target?.amount ?? '—')}</strong></td></tr><tr><th>Payment Method</th><td>${escapeHtml(target?.method ?? '—')}</td></tr><tr><th>Status</th><td>${escapeHtml(target?.status ?? '—')}</td></tr></table></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeFilePrefix}.html`;
    a.click();
    URL.revokeObjectURL(url);
    addNotification({
      title: tr('Invoice Downloaded', 'इनवॉइस डाउनलोड हुआ'),
      description: `${safeFilePrefix}.html`,
      type: 'success',
    });
  };

  const handleDownloadAllInvoices = () => {
    if (filteredInvoices.length === 0) return;
    const csv = [
      ['Invoice #', 'Date', 'Description', 'Amount (INR)', 'Method', 'Status'].map(escapeCsvCell).join(','),
      ...filteredInvoices.map((inv) =>
        [inv.invoiceNo, inv.rawDate, inv.description, inv.amountValue, inv.method, inv.status].map(escapeCsvCell).join(',')
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `VidyaFloww_Invoices_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addNotification({
      title: tr('Invoices Exported', 'इनवॉइस एक्सपोर्ट हुए'),
      description: `${filteredInvoices.length} ${tr('records downloaded.', 'रिकॉर्ड डाउनलोड हुए।')}`,
      type: 'success',
    });
  };

  const handleSavePaymentMethod = async (silent = false): Promise<boolean> => {
    const digits = cardNumber.replace(/\D/g, '');
    const last4 = digits.slice(-4);
    if (last4.length !== 4) {
      addNotification({
        title: tr('Invalid Card', 'अमान्य कार्ड'),
        description: tr('Please enter a valid 4+ digit card number.', 'कृपया मान्य कार्ड नंबर दर्ज करें।'),
        type: 'error',
      });
      return false;
    }
    const detectedBrand = digits.startsWith('5') ? 'MASTERCARD' : digits.startsWith('3') ? 'AMEX' : 'VISA';
    try {
      await apiClient.post('/platform/subscription/payment-method/', {
        brand: detectedBrand,
        last4,
      });
      await loadSubscription();
      setIsUpdateCardModalOpen(false);
      if (!silent) {
        addNotification({
          title: tr('Payment Method Updated', 'भुगतान विधि अपडेट हुई'),
          description: `${detectedBrand} •••• ${last4}`,
          type: 'success',
        });
      }
      return true;
    } catch (err) {
      addNotification({
        title: tr('Update Failed', 'अपडेट विफल'),
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
      return false;
    }
  };

  const handleCreateSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subForm.school_name.trim() || !subForm.school_short_code.trim() || !subForm.platform_admin_email.trim()) {
      addNotification({
        title: tr('Missing Required Fields', 'अधूरी जानकारी'),
        description: tr('School name, code, and Platform Admin email are required.', 'स्कूल नाम, कोड और ईमेल आवश्यक हैं।'),
        type: 'error',
      });
      return;
    }
    setIsCreatingSub(true);
    try {
      const createRes = await apiClient.post<{ license_key?: string }>('/platform/subscriptions/create/', {
        plan_code: subForm.plan_code,
        school_name: subForm.school_name.trim(),
        school_short_code: subForm.school_short_code.trim().toUpperCase(),
        city: subForm.city.trim(),
        platform_admin_email: subForm.platform_admin_email.trim(),
        platform_admin_name: subForm.platform_admin_name.trim(),
        billing_cycle: subForm.billing_cycle,
        mark_platform_admin_as_school_admin: subForm.mark_platform_admin_as_school_admin,
      });
      const issuedKey = createRes.data?.license_key;
      setIsCreateSubOpen(false);
      setSubForm((prev) => ({ ...prev, school_name: '', school_short_code: '', city: '' }));
      await Promise.all([loadSubscription(), loadPlatformAccessControls()]);
      addNotification({
        title: tr('Subscription Created', 'सदस्यता तैयार हुई'),
        description: issuedKey
          ? `${tr('One-time License Key (save now):', 'एक बार दिखने वाली लाइसेंस कुंजी:')} ${issuedKey}`
          : tr('New school subscription provisioned successfully.', 'नई स्कूल सदस्यता सफलतापूर्वक जोड़ी गई।'),
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: tr('Subscription Creation Failed', 'सदस्यता निर्माण विफल'),
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setIsCreatingSub(false);
    }
  };

  const handleToggleDualAdmin = async (email: string, schoolId: string, nextValue: boolean) => {
    const key = `${email}:${schoolId}`;
    setUpdatingDualKey(key);
    try {
      await apiClient.put('/platform/dual-admin/', {
        email,
        school_id: schoolId,
        is_school_admin: nextValue,
      });
      await loadPlatformAccessControls();
      addNotification({
        title: tr('Combined Access Updated', 'संयुक्त एक्सेस अपडेट हुआ'),
        description: nextValue
          ? `${email} — ${tr('now has School Admin access too.', 'अब स्कूल एडमिन एक्सेस भी सक्रिय है।')}`
          : `${email} — ${tr('School Admin access removed.', 'स्कूल एडमिन भूमिका हटाई गई।')}`,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: tr('Update Failed', 'अपडेट विफल'),
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setUpdatingDualKey(null);
    }
  };

  const handleProcessEarlyPayment = async () => {
    setIsProcessingPayment(true);
    try {
      const ok = await handleSavePaymentMethod(true);
      if (!ok) return;
      setIsPayEarlyModalOpen(false);
      addNotification({
        title: tr('Renewal Request Logged', 'रिन्यूअल अनुरोध दर्ज'),
        description: tr(
          'Annual renewal request recorded against your active license.',
          'वार्षिक रिन्यूअल अनुरोध आपके सक्रिय लाइसेंस पर दर्ज हुआ।'
        ),
        type: 'success',
      });
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const historyTabs: Array<{ id: HistoryTab; label: string; count: number }> = [
    { id: 'ALL', label: tr('All', 'सभी'), count: statusCounts.ALL },
    { id: 'Paid', label: tr('Paid', 'भुगतान पूर्ण'), count: statusCounts.Paid },
    { id: 'Processing', label: tr('Processing', 'प्रक्रियाधीन'), count: statusCounts.Processing },
    { id: 'Scheduled', label: tr('Scheduled', 'निर्धारित'), count: statusCounts.Scheduled },
    { id: 'Failed', label: tr('Failed', 'विफल'), count: statusCounts.Failed },
  ];

  return (
    <VFPageContainer>
      {/* Top Toolbar — single canonical home for page-level actions (zero duplicates) */}
      <VFPageToolbar>
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <Award className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-extrabold text-foreground truncate">
            {tr('Software License & Billing', 'सॉफ्टवेयर लाइसेंस व बिलिंग')}
          </span>
          <VFBadge
            size="md"
            variant={isActive ? 'success' : isExpired ? 'danger' : 'warning'}
            className="font-mono"
          >
            {statusLabel}
          </VFBadge>
          {remainingDays !== null && !isExpired && (
            <VFBadge size="md" variant="outline" className="font-mono">
              {remainingDays} {tr('days left', 'दिन शेष')}
            </VFBadge>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {isPlatformAdmin && (
            <VFButton
              size="sm"
              variant="outline"
              onClick={() => setIsCreateSubOpen(true)}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              {tr('New Subscription', 'नई सदस्यता')}
            </VFButton>
          )}
          {canActivate && activationRequired && isUsableSubscription && (
            <VFButton
              size="sm"
              variant="outline"
              onClick={() => setIsActivationOpen(true)}
              leftIcon={<Key className="h-3.5 w-3.5" />}
            >
              {activateLabel}
            </VFButton>
          )}
          <VFButton
            size="sm"
            onClick={() => setIsPayEarlyModalOpen(true)}
            leftIcon={<Sparkles className="h-3.5 w-3.5" />}
          >
            {tr('Renew License', 'लाइसेंस रिन्यू करें')}
          </VFButton>
        </div>
      </VFPageToolbar>

      {/* 1. Official Software License Certificate */}
      <div className="rounded-[4px] border-2 border-slate-800 bg-white overflow-hidden shadow-xs">
        {/* Top institutional accent band */}
        <div className="h-1 bg-primary w-full" />

        {/* Inner framed certificate sheet */}
        <div className="m-2 rounded-[3px] border border-slate-300 bg-slate-50/40 p-2 space-y-2">
          {/* Certificate Header & Status Stamp */}
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-2 pb-2 border-b border-dashed border-slate-300">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="h-11 w-11 rounded-[4px] border-2 border-slate-800 bg-white flex items-center justify-center shrink-0">
                <ShieldCheck className={cn('h-6 w-6', isActive ? 'text-emerald-700' : 'text-amber-700')} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary leading-none">
                  {tr('Software License Certificate', 'सॉफ्टवेयर लाइसेंस प्रमाणपत्र')}
                </p>
                <h2 className="text-base sm:text-lg font-black text-slate-950 tracking-tight leading-tight mt-1 truncate">
                  {subscriptionData?.tenant_name || schoolProfile.name}
                </h2>
                <p className="text-[11px] font-mono text-slate-600 mt-0.5 truncate">
                  {[
                    subscriptionData?.tenant_gstin ? `GSTIN: ${subscriptionData.tenant_gstin}` : null,
                    subscriptionData?.plan_code ? `TIER: ${subscriptionData.plan_code}` : null,
                    schoolProfile.affiliation ? `AFF: ${schoolProfile.affiliation}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || tr('Institutional SaaS License', 'संस्थागत सास लाइसेंस')}
                </p>
              </div>
            </div>

            {/* Official Seal Stamp Box */}
            <div
              className={cn(
                'shrink-0 px-3 py-1.5 rounded-[4px] border-2 text-right font-mono',
                isActive
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                  : isExpired
                  ? 'border-rose-700 bg-rose-50 text-rose-950'
                  : 'border-amber-700 bg-amber-50 text-amber-950'
              )}
            >
              <span className="block text-[9.5px] font-bold uppercase tracking-widest opacity-80">
                {tr('Certificate ID', 'प्रमाणपत्र संख्या')}
              </span>
              <span className="block text-sm font-black tracking-wider leading-tight">
                {subscriptionData?.license_key_prefix || '—'}
              </span>
              <span className="block text-[9.5px] font-extrabold uppercase tracking-wider mt-0.5">
                {isActive
                  ? tr('VERIFIED & ACTIVE', 'सत्यापित व सक्रिय')
                  : statusLabel}
              </span>
            </div>
          </div>

          {/* Certificate Core Particulars (4 Equal Bordered Cells) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
            <div className="p-2 rounded-[4px] bg-white border border-slate-300 space-y-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <Building2 className="h-3 w-3 text-slate-500" />
                {tr('Licensed Organization', 'लाइसेंसधारक संस्था')}
              </span>
              <p className="text-xs font-extrabold text-slate-950 truncate">
                {subscriptionData?.tenant_name || schoolProfile.name}
              </p>
              <p className="text-[11px] font-mono text-muted-foreground truncate">
                {subscriptionData?.tenant_contact_email || '—'}
              </p>
            </div>

            <div className="p-2 rounded-[4px] bg-white border border-slate-300 space-y-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <Award className="h-3 w-3 text-primary" />
                {tr('Licensed Plan & Fee', 'प्लान व वार्षिक शुल्क')}
              </span>
              <p className="text-xs font-extrabold text-slate-950 truncate">
                {subscriptionData?.plan_name || '—'}
              </p>
              <p className="text-[11px] font-mono font-bold text-slate-700">
                {annualPrice > 0
                  ? `${formatInr(annualPrice)}/yr${monthlyPrice > 0 ? ` · ${formatInr(monthlyPrice)}/mo` : ''}`
                  : '—'}
              </p>
            </div>

            <div className="p-2 rounded-[4px] bg-white border border-slate-300 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <Calendar className="h-3 w-3 text-slate-500" />
                {tr('Validity Term', 'वैधता अवधि')}
              </span>
              <p className="text-xs font-mono font-extrabold text-slate-950">
                {formatDisplayDate(subscriptionData?.current_period_start)} → {formatDisplayDate(subscriptionData?.current_period_end)}
              </p>
              <div className="h-1.5 w-full rounded-[2px] bg-slate-200 overflow-hidden">
                <div
                  className={cn('h-full rounded-[2px]', isExpired ? 'bg-rose-600' : 'bg-emerald-600')}
                  style={{ width: `${termProgressPct}%` }}
                />
              </div>
            </div>

            <div className="p-2 rounded-[4px] bg-white border border-slate-300 space-y-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <Key className="h-3 w-3 text-primary" />
                {tr('Activation Status', 'सक्रियण स्थिति')}
              </span>
              <p className="text-xs font-extrabold text-slate-950">
                {subscriptionData?.license_activated_at
                  ? tr('Activated', 'सक्रिय')
                  : activationRequired
                  ? tr('Pending Key Entry', 'कुंजी प्रतीक्षित')
                  : tr('Managed Entitlement', 'प्रबंधित लाइसेंस')}
              </p>
              <p className="text-[11px] font-mono text-muted-foreground">
                {subscriptionData?.license_activated_at
                  ? formatDisplayDate(subscriptionData.license_activated_at)
                  : subscriptionData?.license_key_prefix || '—'}
              </p>
            </div>
          </div>

          {/* Quotas & Billing Instrument Row (real DB counts, single Manage Card button) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <div className="p-2 rounded-[4px] bg-white border border-slate-300 space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {tr('Campus Quota', 'कैंपस सीमा')}
                </span>
                <span className="font-mono font-black text-slate-950">
                  {activeSchools} / {maxSchools || '—'}
                </span>
              </div>
              <div className="h-2 w-full rounded-[2px] bg-slate-200 overflow-hidden">
                <div className="h-full bg-primary rounded-[2px]" style={{ width: `${schoolUsagePct}%` }} />
              </div>
            </div>

            <div className="p-2 rounded-[4px] bg-white border border-slate-300 space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {tr('Student Seat Quota', 'छात्र सीट सीमा')}
                </span>
                <span className="font-mono font-black text-slate-950">
                  {activeStudents.toLocaleString('en-IN')} / {maxStudents > 0 ? maxStudents.toLocaleString('en-IN') : '—'}
                </span>
              </div>
              <div className="h-2 w-full rounded-[2px] bg-slate-200 overflow-hidden">
                <div className="h-full bg-emerald-600 rounded-[2px]" style={{ width: `${studentUsagePct}%` }} />
              </div>
            </div>

            <div className="p-2 rounded-[4px] bg-white border border-slate-300 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="h-8 w-11 rounded-[4px] bg-slate-100 border border-slate-300 flex items-center justify-center text-[10px] font-black font-mono text-slate-900 shrink-0">
                  {paymentBrand.slice(0, 4)}
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block leading-none">
                    {tr('Billing Card', 'बिलिंग कार्ड')}
                  </span>
                  <span className="text-xs font-mono font-extrabold text-slate-950 truncate block mt-0.5">
                    •••• {paymentLast4}
                  </span>
                </div>
              </div>
              <VFButton
                size="sm"
                variant="outline"
                onClick={() => setIsUpdateCardModalOpen(true)}
                leftIcon={<Edit3 className="h-3.5 w-3.5" />}
              >
                {tr('Manage', 'बदलें')}
              </VFButton>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Platform Admin + School Admin Combined Access */}
      {isPlatformAdmin && dualAdminData && dualAdminData.platform_admins.length > 0 && dualAdminData.schools.length > 0 && (
        <VFCard
          title={
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-primary shrink-0" />
              <span>{tr('Dual Admin License Assignment', 'संयुक्त एडमिन लाइसेंस')}</span>
            </div>
          }
          description={tr(
            'Grant a Platform Admin email School Admin access on specific campuses.',
            'चयनित प्लेटफ़ॉर्म एडमिन ईमेल को स्कूल एडमिन पहुँच प्रदान करें।'
          )}
          className="bg-slate-50 border-border"
          bodyClassName="p-2 space-y-2"
        >
          {dualAdminData.platform_admins.map((admin) => (
            <div
              key={admin.user_id}
              className="p-2 rounded-[4px] bg-white border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-foreground truncate">{admin.full_name || admin.email}</p>
                <p className="text-[11px] font-mono text-muted-foreground truncate">{admin.email}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {dualAdminData.schools.map((school) => {
                  const checked = admin.school_admin_school_ids.includes(school.id);
                  const key = `${admin.email}:${school.id}`;
                  return (
                    <div key={school.id} className="px-2 py-1 rounded-[4px] border border-border bg-slate-50">
                      <VFCheckbox
                        label={`${school.short_code} · ${tr('School Admin', 'स्कूल एडमिन')}`}
                        checked={checked}
                        disabled={updatingDualKey === key}
                        onChange={(e) => void handleToggleDualAdmin(admin.email, school.id, e.target.checked)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </VFCard>
      )}

      {/* 3. Billing & Invoice History (Connected Folder-Tab Panel) */}
      <div className="flex flex-col flex-1 min-h-0">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-border shrink-0">
          <div
            role="tablist"
            aria-label={tr('Invoice History Status Tabs', 'इनवॉइस इतिहास स्थिति टैब')}
            className="flex items-end gap-1 overflow-x-auto no-scrollbar"
          >
            {historyTabs.map((tab) => {
              const active = historyTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setHistoryTab(tab.id)}
                  className={cn(
                    'relative -mb-px flex items-center gap-1.5 h-8 px-3 rounded-t-[4px] border text-xs font-bold whitespace-nowrap transition-colors cursor-pointer',
                    active
                      ? 'bg-white border-border border-b-white text-slate-950'
                      : 'bg-slate-100/80 border-transparent text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'px-1.5 py-0.5 rounded-[3px] font-mono text-[10px] leading-none border',
                      active
                        ? 'bg-orange-50 text-orange-900 border-orange-300'
                        : 'bg-white text-slate-600 border-slate-300'
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2 pb-1">
            <span className="text-[11px] font-mono font-bold text-slate-700 hidden sm:inline">
              {tr('Total Paid:', 'कुल भुगतान:')} <span className="text-emerald-800">{formatInr(totalPaidAmount)}</span>
            </span>
            {latestInvoice && (
              <span className="text-[11px] font-mono text-muted-foreground hidden md:inline">
                · {tr('Latest:', 'अंतिम:')} {latestInvoice.date}
              </span>
            )}
          </div>
        </div>

        <div className="bg-white border border-t-0 border-border rounded-b-[4px] overflow-hidden flex flex-col">
          {/* History Sub-Toolbar */}
          <div className="p-2 bg-slate-50 border-b border-border flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-1 min-w-[200px]">
              <Receipt className="h-4 w-4 text-primary shrink-0" />
              <span className="text-xs font-extrabold text-slate-900 whitespace-nowrap">
                {tr('Payment & Tax Invoice History', 'भुगतान व टैक्स इनवॉइस इतिहास')}
              </span>
              <VFSearchBar
                size="sm"
                value={historySearch}
                onChange={setHistorySearch}
                onSearch={setHistorySearch}
                placeholder={tr('Search invoice #, method...', 'इनवॉइस # या माध्यम खोजें...')}
                showShortcut={false}
                className="w-52 sm:w-64 ml-auto sm:ml-2"
              />
            </div>
            <VFButton
              size="sm"
              variant="outline"
              disabled={filteredInvoices.length === 0}
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={handleDownloadAllInvoices}
            >
              {tr('Export CSV', 'CSV एक्सपोर्ट')}
            </VFButton>
          </div>

          <VFTable containerClassName="border-0 rounded-none">
            <VFTableHead className="bg-slate-100">
              <VFTableRow>
                <VFTableHeaderCell sticky={false}>{tr('Invoice #', 'इनवॉइस #')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{t('col.date')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{t('col.description')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{tr('Method', 'माध्यम')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false} align="right">{t('col.amount')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false} align="center">{t('col.status')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false} align="center" className="w-24">{tr('Receipt', 'रसीद')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {filteredInvoices.length === 0 ? (
                <VFTableRow>
                  <VFTableCell colSpan={7} className="py-8 text-center text-xs text-muted-foreground">
                    {invoicesList.length === 0
                      ? tr('No tax invoices recorded for this license yet.', 'इस लाइसेंस के लिए अभी कोई इनवॉइस दर्ज नहीं है।')
                      : tr('No invoices match this filter.', 'इस फ़िल्टर से कोई इनवॉइस मेल नहीं खाता।')}
                  </VFTableCell>
                </VFTableRow>
              ) : (
                filteredInvoices.map((inv) => (
                  <VFTableRow key={inv.id} className="hover:bg-slate-50">
                    <VFTableCell className="font-mono font-bold text-slate-950">{inv.invoiceNo}</VFTableCell>
                    <VFTableCell className="font-mono text-slate-700 whitespace-nowrap">{inv.date}</VFTableCell>
                    <VFTableCell className="text-slate-900 font-medium max-w-[260px]" truncate title={inv.description}>
                      {inv.description}
                    </VFTableCell>
                    <VFTableCell className="font-mono text-muted-foreground whitespace-nowrap">{inv.method}</VFTableCell>
                    <VFTableCell align="right" className="font-mono font-black text-slate-950 whitespace-nowrap">
                      {inv.amount}
                    </VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge
                        variant={
                          inv.status === 'Paid'
                            ? 'success'
                            : inv.status === 'Failed'
                            ? 'danger'
                            : inv.status === 'Processing'
                            ? 'warning'
                            : 'outline'
                        }
                        className="font-mono gap-1"
                      >
                        {inv.status === 'Paid' && <Check className="h-3 w-3" />}
                        {inv.status}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell align="center">
                      <VFButton
                        size="sm"
                        variant="outline"
                        onClick={() => handleDownloadInvoice(inv.invoiceNo)}
                        leftIcon={<Download className="h-3.5 w-3.5 text-primary" />}
                      >
                        {tr('PDF/HTML', 'डाउनलोड')}
                      </VFButton>
                    </VFTableCell>
                  </VFTableRow>
                ))
              )}
            </VFTableBody>
          </VFTable>
        </div>
      </div>

      {/* 4. Renew License Dialog (uses real plan name, price, and next term) */}
      <VFDialog
        isOpen={isPayEarlyModalOpen}
        onClose={() => !isProcessingPayment && setIsPayEarlyModalOpen(false)}
        title={tr('Renew Software License', 'सॉफ्टवेयर लाइसेंस रिन्यू करें')}
        description={tr(
          'Extend institutional license coverage using your active billing card.',
          'सक्रिय बिलिंग कार्ड से अपनी संस्थागत लाइसेंस अवधि बढ़ाएँ।'
        )}
        className="max-w-md rounded-[4px]"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsPayEarlyModalOpen(false)}
              disabled={isProcessingPayment}
            >
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              variant="success"
              size="sm"
              onClick={handleProcessEarlyPayment}
              isLoading={isProcessingPayment}
              leftIcon={<Check className="h-3.5 w-3.5" />}
            >
              {annualPrice > 0
                ? tr(`Confirm (${formatInr(annualPrice)})`, `पुष्टि करें (${formatInr(annualPrice)})`)
                : tr('Confirm Renewal', 'रिन्यूअल की पुष्टि करें')}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-2 text-xs">
          <div className="p-2 rounded-[4px] bg-white border border-slate-300 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{tr('License ID', 'लाइसेंस आईडी')}</span>
              <span className="font-mono font-bold text-slate-950">{subscriptionData?.license_key_prefix || '—'}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{tr('Plan Tier', 'प्लान')}</span>
              <span className="font-bold text-slate-950 truncate">{subscriptionData?.plan_name || '—'}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{tr('Renewal Term', 'नई अवधि')}</span>
              <span className="font-mono font-bold text-slate-950">{renewalTermLabel}</span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-1.5">
              <span className="text-muted-foreground">{tr('Billing Card', 'बिलिंग कार्ड')}</span>
              <span className="font-mono font-bold text-slate-950">{paymentBrand} •••• {paymentLast4}</span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-1.5 text-sm font-black">
              <span className="text-slate-950">{tr('Annual Fee', 'वार्षिक शुल्क')}</span>
              <span className="text-emerald-800 font-mono">{annualPrice > 0 ? formatInr(annualPrice) : '—'}</span>
            </div>
          </div>
          <div className="p-2 rounded-[4px] bg-emerald-50 border border-emerald-300 flex items-center gap-2 text-[11px] text-emerald-900">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              {tr(
                'Early renewal logs an uninterrupted billing confirmation against your license.',
                'जल्दी रिन्यूअल करने पर बिना रुकावट सेवा जारी रहने की पुष्टि दर्ज होती है।'
              )}
            </span>
          </div>
        </div>
      </VFDialog>

      {/* 5. Activate License Drawer */}
      {canActivate && (
        <VFDrawer
          isOpen={isActivationOpen}
          onClose={closeActivation}
          title={activateLabel}
          className="max-w-md"
          bodyClassName="p-2"
          footerActions={
            <div className="flex items-center justify-end gap-2 w-full">
              <VFButton variant="outline" size="sm" onClick={closeActivation} disabled={isActivating}>
                {tr('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                type="submit"
                form="license-activation"
                size="sm"
                isLoading={isActivating}
                disabled={!activationKey.trim()}
              >
                {activateLabel}
              </VFButton>
            </div>
          }
        >
          <form id="license-activation" onSubmit={handleActivate} className="space-y-2">
            <VFInput
              label={tr('License Key', 'लाइसेंस कुंजी')}
              type="password"
              autoComplete="off"
              required
              maxLength={128}
              value={activationKey}
              disabled={isActivating}
              onChange={(event) => setActivationKey(event.target.value)}
            />
            {activationError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {tr(
                  'Could not activate the license. Check the key and plan status.',
                  'लाइसेंस सक्रिय नहीं हुआ। कुंजी और प्लान की स्थिति जाँचें।'
                )}
              </p>
            )}
          </form>
        </VFDrawer>
      )}

      {/* 6. Create Subscription Drawer */}
      {isPlatformAdmin && (
        <VFDrawer
          isOpen={isCreateSubOpen}
          onClose={() => !isCreatingSub && setIsCreateSubOpen(false)}
          title={tr('Create School Subscription', 'नई स्कूल सदस्यता बनाएँ')}
          description={tr(
            'Provision a subscription and optionally grant School Admin access.',
            'नई सदस्यता जोड़ें और चाहें तो स्कूल एडमिन पहुँच भी दें।'
          )}
          className="max-w-lg"
          bodyClassName="p-2"
          footerActions={
            <div className="flex items-center justify-end gap-2 w-full">
              <VFButton
                variant="outline"
                size="sm"
                disabled={isCreatingSub}
                onClick={() => setIsCreateSubOpen(false)}
              >
                {tr('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                type="submit"
                form="create-subscription-form"
                size="sm"
                isLoading={isCreatingSub}
              >
                {tr('Create Subscription', 'सदस्यता बनाएँ')}
              </VFButton>
            </div>
          }
        >
          <form id="create-subscription-form" onSubmit={handleCreateSubscription} className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <VFSelect
                label={tr('Subscription Plan', 'प्लान')}
                value={subForm.plan_code}
                onChange={(e) => setSubForm((prev) => ({ ...prev, plan_code: String(e.target.value) }))}
                options={(availablePlans.length > 0
                  ? availablePlans
                  : [{ code: 'ENTERPRISE_PLUS', name: 'Enterprise' }]
                ).map((p) => ({
                  value: p.code,
                  label: `${p.name} (${p.code})`,
                }))}
              />
              <VFSelect
                label={tr('Billing Cycle', 'बिलिंग चक्र')}
                value={subForm.billing_cycle}
                onChange={(e) =>
                  setSubForm((prev) => ({
                    ...prev,
                    billing_cycle: String(e.target.value) === 'monthly' ? 'monthly' : 'annual',
                  }))
                }
                options={[
                  { value: 'annual', label: tr('Annual', 'वार्षिक') },
                  { value: 'monthly', label: tr('Monthly', 'मासिक') },
                ]}
              />
            </div>

            <VFInput
              label={tr('School Name', 'विद्यालय का नाम')}
              required
              value={subForm.school_name}
              onChange={(e) => setSubForm((prev) => ({ ...prev, school_name: e.target.value }))}
              placeholder="e.g. VidyaFloww Academy North"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <VFInput
                label={tr('School Short Code', 'शॉर्ट कोड')}
                required
                value={subForm.school_short_code}
                onChange={(e) => setSubForm((prev) => ({ ...prev, school_short_code: e.target.value }))}
                placeholder="e.g. VFA-NORTH"
              />
              <VFInput
                label={tr('City', 'शहर')}
                value={subForm.city}
                onChange={(e) => setSubForm((prev) => ({ ...prev, city: e.target.value }))}
                placeholder="e.g. New Delhi"
              />
            </div>

            <VFInput
              label={tr('Platform Admin Email', 'प्लेटफॉर्म एडमिन ईमेल')}
              type="email"
              required
              value={subForm.platform_admin_email}
              onChange={(e) => setSubForm((prev) => ({ ...prev, platform_admin_email: e.target.value }))}
              placeholder="platform.admin@example.edu"
            />

            <VFInput
              label={tr('Platform Admin Full Name', 'प्लेटफॉर्म एडमिन नाम')}
              value={subForm.platform_admin_name}
              onChange={(e) => setSubForm((prev) => ({ ...prev, platform_admin_name: e.target.value }))}
              placeholder="Platform Administrator"
            />

            <div className="p-2 rounded-[4px] border border-border bg-slate-50">
              <VFCheckbox
                label={tr(
                  'Also mark this Platform Admin email as School Admin',
                  'इस प्लेटफॉर्म एडमिन ईमेल को स्कूल एडमिन भी चिह्नित करें'
                )}
                checked={subForm.mark_platform_admin_as_school_admin}
                onChange={(e) =>
                  setSubForm((prev) => ({
                    ...prev,
                    mark_platform_admin_as_school_admin: e.target.checked,
                  }))
                }
              />
            </div>
          </form>
        </VFDrawer>
      )}

      {/* 7. Update Billing Card Drawer */}
      <VFDrawer
        isOpen={isUpdateCardModalOpen}
        onClose={() => setIsUpdateCardModalOpen(false)}
        title={tr('Update Billing Card', 'बिलिंग कार्ड अपडेट करें')}
        description={tr('Save card summary for institutional billing.', 'संस्थागत बिलिंग के लिए कार्ड विवरण सहेजें।')}
        className="max-w-md"
        bodyClassName="p-2"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={() => setIsUpdateCardModalOpen(false)}>
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton size="sm" onClick={() => handleSavePaymentMethod(false)}>
              {tr('Save Card', 'कार्ड सहेजें')}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-2">
          <VFInput
            label={tr('Cardholder Name', 'कार्डधारक का नाम')}
            value={cardholderName}
            onChange={(e) => setCardholderName(e.target.value)}
            placeholder="Institution / Trust Name"
          />
          <VFInput
            label={tr('Card Number', 'कार्ड नंबर')}
            value={cardNumber}
            onChange={(e) => setCardNumber(e.target.value)}
            placeholder="16-Digit Corporate Card Number"
          />
          <VFInput
            label={tr('Expiry (MM/YY)', 'समाप्ति तिथि (MM/YY)')}
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            placeholder="MM/YY"
          />
          <div className="p-2 rounded-[4px] bg-slate-50 border border-slate-300 flex items-center gap-2 text-[11px] text-muted-foreground">
            <Lock className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
            <span>
              {tr(
                'Only card brand and last 4 digits are stored on the server.',
                'सर्वर पर केवल कार्ड ब्रांड और अंतिम 4 अंक सहेजे जाते हैं।'
              )}
            </span>
          </div>
        </div>
      </VFDrawer>
    </VFPageContainer>
  );
}
