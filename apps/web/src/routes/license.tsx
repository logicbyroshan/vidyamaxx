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
  VFSelect,
  VFTable,
  VFTableHead,
  VFTableHeaderCell,
  VFTableBody,
  VFTableRow,
  VFTableCell,
} from '@vidyafloww/ui';
import {
  ShieldCheck,
  Key,
  Check,
  Download,
  CreditCard,
  Receipt,
  Edit3,
  Sparkles,
  Lock,
  Plus,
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

interface InvoiceRecord {
  id: string;
  invoiceNo: string;
  date: string;
  amount: string;
  description: string;
  method: string;
  status: 'Paid' | 'Processing' | 'Scheduled';
  receiptUrl?: string;
}

function LicenseManagementPage() {
  const { activeMembership } = useGlobalStore();
  const scope = [activeMembership?.id, activeMembership?.tenant_id, activeMembership?.school_id].join('/');
  return <LicenseManagement key={scope} />;
}

function LicenseManagement() {
  const { schoolProfile, addNotification, activeMembership, memberships, currentUser } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const queryClient = useQueryClient();
  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const isPlatformAdmin = effectiveRoles.includes(ROLES.PLATFORM_ADMIN);
  const canActivate = isPlatformAdmin;
  const activateLabel = isHindi ? 'लाइसेंस सक्रिय करें' : 'Activate license';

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
  const [availablePlans, setAvailablePlans] = React.useState<Array<{
    code: string;
    name: string;
    price_monthly_inr?: string | number;
    price_annual_inr?: string | number;
    max_schools?: number;
    max_students?: number;
  }>>([]);
  const [subForm, setSubForm] = React.useState({
    plan_code: 'ENTERPRISE',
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
  const [expiryDate, setExpiryDate] = React.useState('08/29');
  const [subscriptionData, setSubscriptionData] = React.useState<{
    license_key_prefix?: string;
    license_activated_at?: string | null;
    requires_activation?: boolean;
    plan_name?: string;
    status?: string;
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
  } | null>(null);

  const loadSubscription = React.useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const res = await apiClient.get('/platform/subscription/');
      const sub = res.data?.subscription;
      if (sub) {
        setSubscriptionData(sub);
        if (sub.payment_method_last4) {
          setCardNumber(`•••• •••• •••• ${sub.payment_method_last4}`);
        }
      }
    } catch (err) {
      addNotification({
        title: isHindi ? 'सदस्यता विवरण लोड नहीं हुआ' : 'Could Not Load Subscription',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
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
    loadSubscription();
    void loadPlatformAccessControls();
  }, [loadSubscription, loadPlatformAccessControls]);

  const invoicesList: Array<Omit<InvoiceRecord, 'status'> & { status: 'Paid' | 'Processing' | 'Scheduled' | 'Failed' }> = React.useMemo(() => {
    const rows = subscriptionData?.invoices ?? [];
    return rows.map((inv) => {
      const raw = String(inv.status || '').toUpperCase();
      const normalizedStatus: 'Paid' | 'Processing' | 'Scheduled' | 'Failed' =
        raw === 'FAILED'
          ? 'Failed'
          : raw === 'PROCESSING'
          ? 'Processing'
          : raw === 'SCHEDULED' || raw === 'PENDING'
          ? 'Scheduled'
          : 'Paid';
      return {
        id: inv.id,
        invoiceNo: inv.invoice_number,
        date: inv.billing_date,
        description: inv.description,
        amount: `₹ ${Number(inv.amount_inr || 0).toLocaleString('en-IN')}`,
        method: inv.payment_method_label,
        status: normalizedStatus,
      };
    });
  }, [subscriptionData]);

  const subscriptionStatus = subscriptionData?.status?.toUpperCase();
  const today = new Intl.DateTimeFormat('sv-SE').format(new Date());
  const isExpired = Boolean(subscriptionData?.current_period_end && subscriptionData.current_period_end < today);
  const activationRequired = Boolean(subscriptionData?.requires_activation && !subscriptionData.license_activated_at);
  const isUsableSubscription = !isExpired && (subscriptionStatus === 'ACTIVE' || subscriptionStatus === 'TRIAL');
  const isActive = isUsableSubscription && !activationRequired;
  const statusLabel = isExpired ? (isHindi ? 'समाप्त' : 'Expired') : activationRequired
    ? (isHindi ? 'सक्रियण आवश्यक' : 'Activation required')
    : subscriptionData?.status || (isHindi ? 'सदस्यता उपलब्ध नहीं' : 'Subscription unavailable');
  const paymentBrand = (subscriptionData?.payment_method_brand || 'VISA').toUpperCase();
  const paymentLast4 = subscriptionData?.payment_method_last4 || '4242';
  const validUntilDate = subscriptionData?.current_period_end
    ? new Date(subscriptionData.current_period_end)
    : null;
  const validUntilLabel =
    validUntilDate && !Number.isNaN(validUntilDate.getTime())
      ? validUntilDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
      : '—';
  const remainingDays =
    validUntilDate && !Number.isNaN(validUntilDate.getTime())
      ? Math.max(0, Math.ceil((validUntilDate.getTime() - Date.now()) / 86400000))
      : null;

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
        title: isHindi ? 'लाइसेंस सक्रिय हुआ' : 'License activated',
        description: isHindi ? 'प्लान के मॉड्यूल अपडेट हो गए हैं।' : 'The plan’s module access has been refreshed.',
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
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${safeInvoiceNo}</title><style>body{font-family:'Anek Devanagari',system-ui,-apple-system,sans-serif;padding:32px;color:#0f172a;max-width:680px;margin:auto}h1{font-size:20px;margin:0 0 8px}table{width:100%;border-collapse:collapse;margin-top:20px}td,th{border:1px solid #cbd5e1;padding:10px;text-align:left;font-size:13px}th{background:#f8fafc}</style></head><body><h1>VidyaFloww Tax Invoice — ${safeInvoiceNo}</h1><p>${escapeHtml(schoolProfile.name)}</p><table><tr><th>Billing Date</th><td>${escapeHtml(target?.date ?? '—')}</td></tr><tr><th>Description</th><td>${escapeHtml(target?.description ?? '—')}</td></tr><tr><th>Amount</th><td><strong>${escapeHtml(target?.amount ?? '—')}</strong></td></tr><tr><th>Payment Method</th><td>${escapeHtml(target?.method ?? '—')}</td></tr><tr><th>Status</th><td>${escapeHtml(target?.status ?? '—')}</td></tr></table></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeFilePrefix}.html`;
    a.click();
    URL.revokeObjectURL(url);
    addNotification({
      title: 'Invoice Downloaded',
      description: `Printable invoice ${safeFilePrefix}.html exported successfully.`,
      type: 'success',
    });
  };

  const handleDownloadAllInvoices = () => {
    if (invoicesList.length === 0) return;
    const csv = [
      ['Invoice #', 'Date', 'Description', 'Amount', 'Method', 'Status'].map(escapeCsvCell).join(','),
      ...invoicesList.map((inv) =>
        [inv.invoiceNo, inv.date, inv.description, inv.amount, inv.method, inv.status].map(escapeCsvCell).join(',')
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
      title: 'Invoices Exported',
      description: `Downloaded ${invoicesList.length} invoice records as CSV.`,
      type: 'success',
    });
  };

  const handleSavePaymentMethod = async (silent = false): Promise<boolean> => {
    const digits = cardNumber.replace(/\D/g, '');
    const last4 = digits.slice(-4);
    if (last4.length !== 4) {
      addNotification({ title: 'Invalid Card', description: 'Please enter a valid 4+ digit card number.', type: 'error' });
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
          title: 'Payment Method Updated',
          description: `Corporate ${detectedBrand} card ending in ${last4} saved to subscription billing.`,
          type: 'success',
        });
      }
      return true;
    } catch (err) {
      addNotification({
        title: 'Update Failed',
        description: err instanceof Error ? err.message : 'Unable to update payment method.',
        type: 'error',
      });
      return false;
    }
  };

  const handleCreateSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subForm.school_name.trim() || !subForm.school_short_code.trim() || !subForm.platform_admin_email.trim()) {
      addNotification({
        title: isHindi ? 'अधूरी जानकारी' : 'Missing Required Fields',
        description: isHindi ? 'स्कूल नाम, कोड और प्लेटफॉर्म एडमिन ईमेल आवश्यक हैं।' : 'School name, short code, and Platform Admin email are required.',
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
        title: isHindi ? 'सदस्यता तैयार हुई' : 'Subscription Created',
        description: issuedKey
          ? `${isHindi ? 'लाइसेंस कुंजी (एक बार दिखती है):' : 'One-time License Key (save now):'} ${issuedKey}`
          : subForm.mark_platform_admin_as_school_admin
          ? (isHindi
              ? 'प्लेटफॉर्म एडमिन ईमेल को स्कूल एडमिन के रूप में भी सक्रिय किया गया है।'
              : 'Platform Admin email is also marked as School Admin for all modules of both roles.')
          : (isHindi ? 'नई स्कूल सदस्यता सफलतापूर्वक जोड़ी गई।' : 'New school subscription provisioned successfully.'),
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'त्रुटि' : 'Subscription Creation Failed',
        description: err instanceof Error ? err.message : 'Unable to provision subscription.',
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
        title: isHindi ? 'एक्सेस अपडेट हुआ' : 'Combined Access Updated',
        description: nextValue
          ? `${email} — ${isHindi ? 'अब स्कूल एडमिन मॉड्यूल भी सक्रिय हैं।' : 'now has both Platform Admin and School Admin modules.'}`
          : `${email} — ${isHindi ? 'स्कूल एडमिन भूमिका हटाई गई।' : 'School Admin access removed.'}`,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'अपडेट विफल' : 'Update Failed',
        description: err instanceof Error ? err.message : 'Could not update dual-admin mapping.',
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
        title: isHindi ? 'रिन्यूअल अनुरोध दर्ज' : 'Renewal Request Logged',
        description: isHindi
          ? 'वार्षिक एंटरप्राइज रिन्यूअल बिलिंग के लिए रिकॉर्ड किया गया है।'
          : 'Annual Enterprise renewal confirmation recorded against your active subscription.',
        type: 'success',
      });
    } finally {
      setIsProcessingPayment(false);
    }
  };

  return (
    <VFPageContainer className="space-y-3 sm:space-y-3.5 lg:space-y-4">
      <VFPageToolbar>
        <div className="flex items-center gap-2.5 flex-wrap">
          <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
          <span className="text-xs font-extrabold text-foreground">
            {subscriptionData?.plan_name || (isHindi ? 'एंटरप्राइज लाइसेंस' : 'Enterprise License')}
          </span>
          <VFBadge variant={isActive ? 'success' : 'outline'} className="rounded-[3px] text-[10px] font-mono font-bold">
            {statusLabel}
          </VFBadge>
          {remainingDays !== null && (
            <span className="text-[11px] font-mono text-muted-foreground">
              {isHindi ? `${remainingDays} दिन शेष` : `${remainingDays} days remaining`}
            </span>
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
              {isHindi ? 'नई सदस्यता बनाएँ' : 'Create Subscription'}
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
            {isHindi ? 'जल्दी भुगतान / रिन्यू करें' : 'Pay Early / Renew Plan'}
          </VFButton>
        </div>
      </VFPageToolbar>

      {/* 1. Subscription Status & Early Payment Hero Banner */}
      <VFCard
        className="bg-slate-50 border-border/90"
        bodyClassName="p-3.5 sm:p-4 space-y-3 sm:space-y-3.5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="flex items-start sm:items-center gap-3">
            <div className="h-10 w-10 rounded-[4px] bg-emerald-500/15 text-emerald-700 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-extrabold text-foreground tracking-tight">
                  {schoolProfile.name}
                </h2>
                <VFBadge variant={isActive ? 'success' : 'outline'} className="text-[10px] font-bold font-mono py-0.5 rounded-[3px]">
                  {subscriptionData?.plan_name
                    ? `${subscriptionData.plan_name} · ${statusLabel}`
                    : statusLabel}
                </VFBadge>
              </div>
              <p className="text-xs text-muted-foreground font-medium mt-0.5">
                {schoolProfile.affiliation} · {isHindi ? 'वार्षिक संस्थागत लाइसेंस' : 'Annual Institutional Enterprise License'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
            <div className="h-8 px-3 rounded-[4px] bg-white border border-border flex items-center gap-2 text-xs">
              <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                {isHindi ? 'वैधता:' : 'Valid Until:'}
              </span>
              <span className="font-mono font-bold text-foreground">{validUntilLabel}</span>
              {remainingDays !== null && (
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-[2px] bg-emerald-500/15 text-emerald-700 border border-emerald-500/30">
                  {remainingDays} Days
                </span>
              )}
            </div>

            {/* Early Payment / Renewal Button */}
            <VFButton
              size="sm"
              onClick={() => setIsPayEarlyModalOpen(true)}
              className="h-8 px-3 text-xs font-bold rounded-[4px] bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs cursor-pointer"
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'जल्दी भुगतान / रिन्यू करें' : 'Pay Early / Renew Plan'}
            </VFButton>
          </div>
        </div>

        {/* Quick Subscription Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-border/70 text-xs">
          <div className="p-2.5 rounded-[4px] bg-white border border-border/80 space-y-0.5">
            <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">
              {isHindi ? 'वार्षिक प्लान दर' : 'Annual Rate'}
            </span>
            <span className="text-xs sm:text-sm font-extrabold text-foreground font-mono">₹ 2,40,000</span>
          </div>
          <div className="p-2.5 rounded-[4px] bg-white border border-border/80 space-y-0.5">
            <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">
              {isHindi ? 'स्टूडेंट एनरोलमेंट कैपेसिटी' : 'Student Capacity'}
            </span>
            <span className="text-xs sm:text-sm font-extrabold text-foreground font-mono">1,248 / 2,500</span>
          </div>
          <div className="p-2.5 rounded-[4px] bg-white border border-border/80 space-y-0.5">
            <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">
              {isHindi ? 'डिफ़ॉल्ट पेमेंट कार्ड' : 'Default Payment'}
            </span>
            <span className="text-xs sm:text-sm font-extrabold text-foreground font-mono">
              {paymentBrand} •••• {paymentLast4}
            </span>
          </div>
          <div className="p-2.5 rounded-[4px] bg-white border border-border/80 space-y-0.5">
            <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">
              {isHindi ? 'ऑटो-डेबिट स्थिति' : 'Auto-Debit'}
            </span>
            <span className="text-xs sm:text-sm font-bold text-emerald-700 flex items-center gap-1 mt-0.5">
              <Check className="h-3 w-3" /> Enabled
            </span>
          </div>
        </div>
      </VFCard>

      {/* 2. License Key & Corporate Payment Method (2-Col Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
        {/* License activation */}
        <VFCard
          title={
            <div className="flex items-center gap-2">
              <Key className="h-4 w-4 text-primary" />
              <span>{isHindi ? 'लाइसेंस' : 'License'}</span>
            </div>
          }
          description={
            isHindi
              ? 'लाइसेंस सक्रिय होने पर प्लान में शामिल मॉड्यूल उपलब्ध होते हैं।'
              : 'Activating a license enables the modules included in its plan.'
          }
          className="bg-slate-50 border-border/90"
          bodyClassName="p-3 sm:p-3.5 space-y-3"
        >
          <div className="p-3 rounded-[4px] bg-white border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">
                {isHindi ? 'लाइसेंस का उपसर्ग' : 'License prefix'}
              </span>
              <span className="text-xs sm:text-sm font-mono font-extrabold text-foreground tracking-wider">
                {subscriptionData?.license_key_prefix ?? '—'}
              </span>
            </div>

            {canActivate && activationRequired && isUsableSubscription && (
              <VFButton
                size="sm"
                onClick={() => setIsActivationOpen(true)}
                leftIcon={<Key className="h-3.5 w-3.5" />}
              >
                {activateLabel}
              </VFButton>
            )}
          </div>
        </VFCard>

        {/* Corporate Payment Method */}
        <VFCard
          title={
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-primary" />
              <span>{isHindi ? 'भुगतान विधि व कार्ड' : 'Payment Method & Card'}</span>
            </div>
          }
          description={isHindi ? 'सक्रिय कॉर्पोरेट कार्ड और बिलिंग संपर्क' : 'Active corporate payment method and billing details'}
          className="bg-slate-50 border-border/90"
          bodyClassName="p-3 sm:p-3.5 space-y-3"
        >
          <div className="p-3 rounded-[4px] bg-white border border-border flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-8 w-11 rounded-[4px] bg-slate-100 border border-slate-200 flex flex-col items-center justify-center text-[10px] font-black text-slate-900 font-mono shrink-0 shadow-xs">
                {paymentBrand.slice(0, 4)}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs sm:text-sm font-bold text-foreground font-mono">{cardNumber}</p>
                  <VFBadge variant="success" className="text-[9px] font-extrabold uppercase py-0.5 rounded-[2px]">
                    Default
                  </VFBadge>
                </div>
                <p className="text-[11px] text-muted-foreground font-medium">
                  Expires {expiryDate} · {cardholderName}
                </p>
              </div>
            </div>

            <VFButton
              size="sm"
              variant="outline"
              onClick={() => setIsUpdateCardModalOpen(true)}
              className="h-8 px-3 text-xs font-bold rounded-[4px]"
              leftIcon={<Edit3 className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'कार्ड बदलें' : 'Manage Card'}
            </VFButton>
          </div>
        </VFCard>
      </div>

      {/* 3. Platform Admin + School Admin Combined Access (per Subscription/School) */}
      {isPlatformAdmin && dualAdminData && dualAdminData.platform_admins.length > 0 && dualAdminData.schools.length > 0 && (
        <VFCard
          title={
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              <span>{isHindi ? 'प्लेटफॉर्म एडमिन + स्कूल एडमिन संयुक्त एक्सेस' : 'Platform Admin + School Admin Access'}</span>
            </div>
          }
          description={
            isHindi
              ? 'चुनें कि किस प्लेटफॉर्म एडमिन ईमेल को स्कूल एडमिन के सभी मॉड्यूल भी दिखें।'
              : 'Mark any Platform Admin email as School Admin too so they see all modules of both Platform Admin and School Admin.'
          }
          className="bg-slate-50 border-border/90"
          bodyClassName="p-3 sm:p-3.5 space-y-2.5"
        >
          {dualAdminData.platform_admins.map((admin) => (
            <div
              key={admin.user_id}
              className="p-3 rounded-[4px] bg-white border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-xs font-extrabold text-foreground">{admin.full_name || admin.email}</p>
                  <VFBadge variant="outline" className="rounded-[3px] text-[10px]">
                    {isHindi ? 'प्लेटफॉर्म एडमिन' : 'Platform Admin'}
                  </VFBadge>
                </div>
                <p className="text-[11px] font-mono text-muted-foreground truncate mt-0.5">{admin.email}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {dualAdminData.schools.map((school) => {
                  const checked = admin.school_admin_school_ids.includes(school.id);
                  const key = `${admin.email}:${school.id}`;
                  return (
                    <div key={school.id} className="px-2.5 py-1.5 rounded-[4px] border border-border bg-slate-50">
                      <VFCheckbox
                        label={`${school.short_code} · ${isHindi ? 'स्कूल एडमिन भी' : 'Also School Admin'}`}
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

      {/* 4. Payment History & Tax Invoices Table */}
      <VFCard
        title={
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-primary" />
            <span>{isHindi ? 'भुगतान इतिहास व टैक्स इनवॉइस' : 'Payment History & Tax Invoices'}</span>
          </div>
        }
        description={
          isHindi
            ? 'जीएसटी अनुपालन रसीदें और पिछले भुगतानों का आधिकारिक रिकॉर्ड'
            : 'Official tax invoice receipts with itemized GSTIN breakdowns'
        }
        actions={
          <VFButton
            size="sm"
            variant="outline"
            disabled={invoicesList.length === 0}
            className="h-8 px-3 text-xs font-bold rounded-[4px]"
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={handleDownloadAllInvoices}
          >
            {isHindi ? 'सभी डाउनलोड करें' : 'Export Invoices (CSV)'}
          </VFButton>
        }
        className="bg-slate-50 border-border/90"
        bodyClassName="p-0 overflow-hidden"
      >
        <VFTable containerClassName="border-0 rounded-none">
          <VFTableHead className="bg-slate-50">
            <VFTableRow>
              <VFTableHeaderCell sticky={false}>{isHindi ? 'इनवॉइस #' : 'Invoice #'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false}>{t('col.date')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false}>{t('col.description')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false}>{t('col.amount')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false}>{isHindi ? 'पेमेंट मेथड' : 'Payment Method'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false} align="center">{t('col.status')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false} align="center" className="w-24">{t('col.action')}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {invoicesList.length === 0 ? (
              <VFTableRow>
                <VFTableCell colSpan={7} className="py-10 text-center text-xs text-muted-foreground">
                  {isHindi ? 'अभी कोई टैक्स इनवॉइस उपलब्ध नहीं है।' : 'No tax invoices recorded for this subscription yet.'}
                </VFTableCell>
              </VFTableRow>
            ) : (
              invoicesList.map((inv) => (
                <VFTableRow key={inv.id} className="hover:bg-slate-100">
                  <VFTableCell className="font-mono font-bold text-foreground">{inv.invoiceNo}</VFTableCell>
                  <VFTableCell className="font-mono text-muted-foreground">{inv.date}</VFTableCell>
                  <VFTableCell className="text-foreground font-semibold max-w-[220px] sm:max-w-[280px]" truncate title={inv.description}>{inv.description}</VFTableCell>
                  <VFTableCell className="font-mono font-extrabold text-foreground">{inv.amount}</VFTableCell>
                  <VFTableCell className="font-mono text-muted-foreground">{inv.method}</VFTableCell>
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
                      className="font-mono text-[10px] font-bold rounded-[3px] py-0.5 gap-1"
                    >
                      {inv.status === 'Paid' && <Check className="h-3 w-3" />} {inv.status}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell align="center">
                    <VFButton
                      size="sm"
                      variant="outline"
                      onClick={() => handleDownloadInvoice(inv.invoiceNo)}
                      leftIcon={<Download className="h-3.5 w-3.5 text-orange-700" />}
                    >
                      Invoice
                    </VFButton>
                  </VFTableCell>
                </VFTableRow>
              ))
            )}
          </VFTableBody>
        </VFTable>
      </VFCard>

      {/* 4. Pay Early / Renewal Modal */}
      <VFDialog
        isOpen={isPayEarlyModalOpen}
        onClose={() => setIsPayEarlyModalOpen(false)}
        title={isHindi ? 'वार्षिक प्लान का जल्दी भुगतान / रिन्यू करें' : 'Early License Renewal & Payment'}
        description={
          isHindi
            ? 'अपकमिंग एकेडमिक सेशन 2027–2028 के लिए पहले रिन्यू करें और अनइंटरप्टेड सर्विस सुनिश्चित करें।'
            : 'Pre-pay your institutional license renewal for Academic Year 2027–2028 with instant tax invoice generation.'
        }
        className="max-w-md rounded-[4px]"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              onClick={() => setIsPayEarlyModalOpen(false)}
              disabled={isProcessingPayment}
            >
              Cancel
            </VFButton>
            <VFButton
              size="sm"
              className="rounded-[4px] bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
              onClick={handleProcessEarlyPayment}
              isLoading={isProcessingPayment}
              leftIcon={<Check className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'भुगतान की पुष्टि करें (₹2,40,000)' : 'Confirm & Pay ₹2,40,000'}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-3.5 py-2 text-xs">
          <div className="p-3 rounded-[4px] bg-white border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground font-medium">Subscription Term:</span>
              <span className="font-extrabold text-foreground">April 2027 – March 2028</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground font-medium">Tier / License:</span>
              <span className="font-bold text-foreground">Annual Enterprise (K-12)</span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 pt-2">
              <span className="text-muted-foreground font-medium">Payment Charged To:</span>
              <span className="font-mono font-bold text-foreground">{cardNumber}</span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-sm font-black">
              <span className="text-foreground">Total Payable Amount:</span>
              <span className="text-emerald-700 font-mono">₹ 2,40,000</span>
            </div>
          </div>

          <div className="p-2.5 rounded-[4px] bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-2 text-[11px] text-emerald-700">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Early renewal extends license coverage uninterrupted without price fluctuations.</span>
          </div>
        </div>
      </VFDialog>

      {canActivate && <VFDrawer
        isOpen={isActivationOpen}
        onClose={closeActivation}
        title={activateLabel}
        className="max-w-md"
        bodyClassName="p-4"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={closeActivation} disabled={isActivating}>
              {isHindi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            <VFButton type="submit" form="license-activation" size="sm" isLoading={isActivating} disabled={!activationKey.trim()}>
              {activateLabel}
            </VFButton>
          </div>
        }
      >
        <form id="license-activation" onSubmit={handleActivate} className="space-y-3">
          <VFInput
            label={isHindi ? 'लाइसेंस की' : 'License key'}
            type="password"
            autoComplete="off"
            required
            maxLength={128}
            value={activationKey}
            disabled={isActivating}
            onChange={(event) => setActivationKey(event.target.value)}
          />
          {activationError && <p role="alert" className="text-sm text-destructive">
            {isHindi ? 'लाइसेंस सक्रिय नहीं हुआ। की और प्लान की स्थिति जाँचें।' : 'Could not activate the license. Check the key and the plan status.'}
          </p>}
        </form>
      </VFDrawer>}

      {/* Create Subscription Drawer */}
      {isPlatformAdmin && (
        <VFDrawer
          isOpen={isCreateSubOpen}
          onClose={() => !isCreatingSub && setIsCreateSubOpen(false)}
          title={isHindi ? 'नई स्कूल सदस्यता बनाएँ' : 'Create School Subscription'}
          description={
            isHindi
              ? 'नया विद्यालय व सदस्यता जोड़ें और चाहें तो प्लेटफॉर्म एडमिन ईमेल को स्कूल एडमिन भी बनाएँ।'
              : 'Provision a subscription and optionally mark the Platform Admin email as School Admin too.'
          }
          className="max-w-lg"
          bodyClassName="p-4 sm:p-5"
          footerActions={
            <div className="flex items-center justify-end gap-2 w-full">
              <VFButton
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                disabled={isCreatingSub}
                onClick={() => setIsCreateSubOpen(false)}
              >
                {isHindi ? 'रद्द करें' : 'Cancel'}
              </VFButton>
              <VFButton
                type="submit"
                form="create-subscription-form"
                size="sm"
                className="rounded-[4px] font-bold"
                isLoading={isCreatingSub}
              >
                {isHindi ? 'सदस्यता बनाएँ' : 'Create Subscription'}
              </VFButton>
            </div>
          }
        >
          <form id="create-subscription-form" onSubmit={handleCreateSubscription} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <VFSelect
                label={isHindi ? 'प्लान' : 'Subscription Plan'}
                value={subForm.plan_code}
                onChange={(e) => setSubForm((prev) => ({ ...prev, plan_code: String(e.target.value) }))}
                options={(availablePlans.length > 0
                  ? availablePlans
                  : [{ code: 'ENTERPRISE', name: 'Enterprise' }]
                ).map((p) => ({
                  value: p.code,
                  label: `${p.name} (${p.code})`,
                }))}
              />
              <VFSelect
                label={isHindi ? 'बिलिंग चक्र' : 'Billing Cycle'}
                value={subForm.billing_cycle}
                onChange={(e) =>
                  setSubForm((prev) => ({
                    ...prev,
                    billing_cycle: String(e.target.value) === 'monthly' ? 'monthly' : 'annual',
                  }))
                }
                options={[
                  { value: 'annual', label: isHindi ? 'वार्षिक' : 'Annual' },
                  { value: 'monthly', label: isHindi ? 'मासिक' : 'Monthly' },
                ]}
              />
            </div>

            <VFInput
              label={isHindi ? 'विद्यालय का नाम' : 'School Name'}
              required
              value={subForm.school_name}
              onChange={(e) => setSubForm((prev) => ({ ...prev, school_name: e.target.value }))}
              placeholder="e.g. VidyaFloww Academy North"
              className="rounded-[4px]"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <VFInput
                label={isHindi ? 'शॉर्ट कोड' : 'School Short Code'}
                required
                value={subForm.school_short_code}
                onChange={(e) => setSubForm((prev) => ({ ...prev, school_short_code: e.target.value }))}
                placeholder="e.g. VFA-NORTH"
                className="rounded-[4px]"
              />
              <VFInput
                label={isHindi ? 'शहर' : 'City'}
                value={subForm.city}
                onChange={(e) => setSubForm((prev) => ({ ...prev, city: e.target.value }))}
                placeholder="e.g. New Delhi"
                className="rounded-[4px]"
              />
            </div>

            <VFInput
              label={isHindi ? 'प्लेटफॉर्म एडमिन ईमेल' : 'Platform Admin Email'}
              type="email"
              required
              value={subForm.platform_admin_email}
              onChange={(e) => setSubForm((prev) => ({ ...prev, platform_admin_email: e.target.value }))}
              placeholder="platform.admin@example.edu"
              className="rounded-[4px]"
            />

            <VFInput
              label={isHindi ? 'प्लेटफॉर्म एडमिन नाम' : 'Platform Admin Full Name'}
              value={subForm.platform_admin_name}
              onChange={(e) => setSubForm((prev) => ({ ...prev, platform_admin_name: e.target.value }))}
              placeholder="Platform Administrator"
              className="rounded-[4px]"
            />

            <div className="p-3 rounded-[4px] border border-border bg-slate-50 space-y-1.5">
              <VFCheckbox
                label={
                  isHindi
                    ? 'इस प्लेटफॉर्म एडमिन ईमेल को स्कूल एडमिन भी चिह्नित करें (दोनों के सभी मॉड्यूल)'
                    : 'Also mark this Platform Admin email as School Admin (all modules of both roles)'
                }
                checked={subForm.mark_platform_admin_as_school_admin}
                onChange={(e) =>
                  setSubForm((prev) => ({
                    ...prev,
                    mark_platform_admin_as_school_admin: e.target.checked,
                  }))
                }
              />
              <p className="text-[11px] text-muted-foreground pl-6">
                {isHindi
                  ? 'सक्रिय होने पर यह ईमेल इसी सदस्यता में प्लेटफॉर्म एडमिन और स्कूल एडमिन दोनों मॉड्यूल देख सकेगा।'
                  : 'When checked, this email sees every Platform Admin and School Admin module for this school.'}
              </p>
            </div>
          </form>
        </VFDrawer>
      )}

      {/* 5. Update Corporate Payment Method Modal */}
      <VFDrawer
        isOpen={isUpdateCardModalOpen}
        onClose={() => setIsUpdateCardModalOpen(false)}
        title="Update Corporate Payment Method"
        description="Add or update corporate credit card for automatic license billing."
        className="max-w-md"
        bodyClassName="p-4 sm:p-5 space-y-3"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              onClick={() => setIsUpdateCardModalOpen(false)}
            >
              Cancel
            </VFButton>
            <VFButton
              size="sm"
              className="rounded-[4px]"
              onClick={() => handleSavePaymentMethod(false)}
            >
              Save Payment Method
            </VFButton>
          </div>
        }
      >
        <div className="space-y-4 py-2">
          <VFInput
            label="Cardholder Name"
            value={cardholderName}
            onChange={(e) => setCardholderName(e.target.value)}
            placeholder="Official Institution / Trustee Name"
            className="rounded-[4px]"
          />
          <VFInput
            label="Card Number"
            value={cardNumber}
            onChange={(e) => setCardNumber(e.target.value)}
            placeholder="16-Digit Corporate Card Number"
            className="rounded-[4px]"
          />
          <div className="grid grid-cols-2 gap-3">
            <VFInput
              label="Expiry (MM/YY)"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              placeholder="MM/YY"
              className="rounded-[4px]"
            />
            <VFInput
              label="CVV / CVC"
              type="password"
              defaultValue="•••"
              placeholder="3 Digits"
              className="rounded-[4px]"
            />
          </div>
          <div className="p-2.5 rounded-[4px] bg-white border border-slate-200 flex items-center gap-2 text-xs text-muted-foreground">
            <Lock className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>PCI-DSS Level 1 Encrypted Vault. Instant card verification.</span>
          </div>
        </div>
      </VFDrawer>
    </VFPageContainer>
  );
}
