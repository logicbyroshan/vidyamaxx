import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCardContent,
  VFCardDescription,
  VFCardHeader,
  VFCardTitle,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import type {
  PayableInvoiceOption,
  PaymentGatewayOrderRecord,
} from './PaymentSandboxPanel';

const PAYMENT_ENDPOINTS = {
  ORDERS: '/api/v1/integrations/payment/orders/',
  VERIFY_CHECKOUT: (id: string) => `/api/v1/integrations/payment/orders/${id}/verify-checkout/`,
} as const;

const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

interface RazorpayCheckoutSuccessPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  handler: (response: RazorpayCheckoutSuccessPayload) => void;
  modal?: {
    ondismiss?: () => void;
  };
  theme?: {
    color?: string;
  };
  notes?: Record<string, string>;
}

interface RazorpayInstance {
  open: () => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayInstance;
  }
}

interface OrdersListResponse {
  success: boolean;
  sandbox_mode: boolean;
  razorpay_test_mode?: boolean;
  provider_readiness?: {
    active_mode: string;
    is_simulated: boolean;
    razorpay_test_mode_enabled: boolean;
    razorpay_credentials_configured: boolean;
    razorpay_webhook_secret_configured: boolean;
    live_keys_blocked: boolean;
    environment_blocker: string;
  };
  orders: PaymentGatewayOrderRecord[];
  available_invoices: PayableInvoiceOption[];
}

interface CreateTestOrderResponse {
  success: boolean;
  live_gateway: boolean;
  mode: string;
  key_id?: string;
  order_id: string;
  provider_order_id: string;
  amount_paise: number;
  currency: string;
  order: PaymentGatewayOrderRecord & { key_id?: string };
}

interface VerifyCheckoutResponse {
  success: boolean;
  mode: string;
  idempotent_replay: boolean;
  order: PaymentGatewayOrderRecord;
  receipt: { receipt_number: string } | null;
}

export interface RazorpayTestCheckoutPanelProps {
  schoolId?: string | null;
  membershipId?: string | null;
  branchId?: string | null;
  schoolName?: string;
  currency?: string;
}

let razorpayScriptPromise: Promise<void> | null = null;

function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout requires a browser environment.'));
  }
  if (window.Razorpay) {
    return Promise.resolve();
  }
  if (razorpayScriptPromise) {
    return razorpayScriptPromise;
  }

  razorpayScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_CHECKOUT_SCRIPT_URL}"]`
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          razorpayScriptPromise = null;
          reject(new Error('Failed to load Razorpay Checkout SDK.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      razorpayScriptPromise = null;
      reject(new Error('Failed to load Razorpay Checkout SDK.'));
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.message) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function generateIdempotencyKey(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}:${randomPart}`;
}

export function RazorpayTestCheckoutPanel({
  schoolId,
  membershipId,
  branchId,
  schoolName = 'AdarshFlow',
  currency = 'INR',
}: RazorpayTestCheckoutPanelProps) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = React.useCallback((enText: string, hiText: string) => (hi ? hiText : enText), [hi]);
  const queryClient = useQueryClient();

  const [selectedInvoiceId, setSelectedInvoiceId] = React.useState<string>('');
  const [amountInput, setAmountInput] = React.useState<string>('');
  const [formError, setFormError] = React.useState<string | null>(null);
  const [statusBanner, setStatusBanner] = React.useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isLaunchingModal, setIsLaunchingModal] = React.useState<boolean>(false);

  // Store session key_id by order UUID so user can re-open a dismissed modal
  const [sessionKeysByOrderId, setSessionKeysByOrderId] = React.useState<Record<string, string>>(
    {}
  );

  const currencyFmt = React.useMemo(
    () =>
      new Intl.NumberFormat(hi ? 'hi-IN' : 'en-IN', {
        style: 'currency',
        currency: currency || 'INR',
        maximumFractionDigits: 2,
      }),
    [hi, currency]
  );

  const ordersQuery = useQuery({
    queryKey: ['integrations-razorpay-test-orders', schoolId, membershipId, branchId],
    enabled: Boolean(schoolId),
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<OrdersListResponse>(PAYMENT_ENDPOINTS.ORDERS, {
        params: { provider: 'razorpay' },
        signal,
      });
      return res.data;
    },
  });

  const availableInvoices = ordersQuery.data?.available_invoices ?? [];
  const testOrders = React.useMemo(
    () => (ordersQuery.data?.orders ?? []).filter((o) => !o.is_sandbox),
    [ordersQuery.data?.orders]
  );
  const serverTestModeEnabled = Boolean(ordersQuery.data?.razorpay_test_mode);
  const readiness = ordersQuery.data?.provider_readiness;

  const selectedInvoice = React.useMemo(
    () => availableInvoices.find((inv) => inv.id === selectedInvoiceId) ?? null,
    [availableInvoices, selectedInvoiceId]
  );

  React.useEffect(() => {
    if (selectedInvoiceId && !availableInvoices.some((inv) => inv.id === selectedInvoiceId)) {
      setSelectedInvoiceId('');
      setAmountInput('');
    }
  }, [availableInvoices, selectedInvoiceId]);

  const invalidatePaymentQueries = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['integrations-razorpay-test-orders'] }),
      queryClient.invalidateQueries({ queryKey: ['integrations-payment-orders'] }),
      queryClient.invalidateQueries({ queryKey: ['integrations-payment-reconciliation'] }),
      queryClient.invalidateQueries({ queryKey: ['integrations-finance-invoices'] }),
    ]);
  }, [queryClient]);

  const verifyCheckoutMutation = useMutation({
    mutationFn: async (payload: {
      orderId: string;
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }) => {
      const res = await apiClient.post<VerifyCheckoutResponse>(
        PAYMENT_ENDPOINTS.VERIFY_CHECKOUT(payload.orderId),
        {
          razorpay_order_id: payload.razorpay_order_id,
          razorpay_payment_id: payload.razorpay_payment_id,
          razorpay_signature: payload.razorpay_signature,
        }
      );
      return res.data;
    },
    onSuccess: async (data) => {
      setStatusBanner({
        type: 'success',
        message: tr(
          `Razorpay Test payment verified! Order ${data.order.provider_order_id} settled with receipt ${data.receipt?.receipt_number ?? data.order.receipt_number}.`,
          `Razorpay टेस्ट भुगतान सत्यापित हुआ! ऑर्डर ${data.order.provider_order_id} रसीद ${data.receipt?.receipt_number ?? data.order.receipt_number} के साथ निपटाया गया।`
        ),
      });
      await invalidatePaymentQueries();
    },
    onError: (err) => {
      setStatusBanner({
        type: 'error',
        message: getErrorMessage(
          err,
          tr(
            'Signature verification failed. Invoice was not settled.',
            'हस्ताक्षर सत्यापन विफल रहा। इनवॉइस निपटाया नहीं गया।'
          )
        ),
      });
    },
  });

  const openRazorpayModal = React.useCallback(
    async (params: {
      orderUuid: string;
      keyId: string;
      providerOrderId: string;
      amountPaise: number;
      orderCurrency: string;
      invoiceNumber: string;
      invoiceId: string;
    }) => {
      setIsLaunchingModal(true);
      try {
        await loadRazorpayCheckoutScript();
        if (!window.Razorpay) {
          throw new Error(
            tr(
              'Razorpay Checkout SDK did not initialize in the browser.',
              'ब्राउज़र में Razorpay Checkout SDK लोड नहीं हो सका।'
            )
          );
        }

        const rzp = new window.Razorpay({
          key: params.keyId,
          amount: params.amountPaise,
          currency: params.orderCurrency || 'INR',
          name: schoolName || 'AdarshFlow',
          description: tr(
            `Test Fee Payment · Invoice ${params.invoiceNumber}`,
            `टेस्ट शुल्क भुगतान · इनवॉइस ${params.invoiceNumber}`
          ),
          order_id: params.providerOrderId,
          notes: {
            invoice_id: params.invoiceId,
            invoice_number: params.invoiceNumber,
          },
          handler: (response) => {
            verifyCheckoutMutation.mutate({
              orderId: params.orderUuid,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
          },
          modal: {
            ondismiss: () => {
              setStatusBanner({
                type: 'error',
                message: tr(
                  `Checkout modal closed before payment completion for ${params.providerOrderId}. You can re-launch checkout below.`,
                  `${params.providerOrderId} के लिए भुगतान पूर्ण होने से पहले चेकआउट बंद किया गया। आप नीचे से पुनः लॉन्च कर सकते हैं।`
                ),
              });
            },
          },
          theme: {
            color: '#0f172a',
          },
        });
        rzp.open();
      } catch (err) {
        setStatusBanner({
          type: 'error',
          message: getErrorMessage(
            err,
            tr('Unable to open Razorpay Test Checkout.', 'Razorpay टेस्ट चेकआउट खोलने में त्रुटि हुई।')
          ),
        });
      } finally {
        setIsLaunchingModal(false);
      }
    },
    [schoolName, tr, verifyCheckoutMutation]
  );

  const createTestOrderMutation = useMutation({
    mutationFn: async (payload: {
      invoice_id: string;
      amount_inr: string;
      idempotency_key: string;
    }) => {
      const res = await apiClient.post<CreateTestOrderResponse>(PAYMENT_ENDPOINTS.ORDERS, {
        invoice_id: payload.invoice_id,
        amount_inr: payload.amount_inr,
        provider: 'razorpay',
        sandbox: false,
        idempotency_key: payload.idempotency_key,
      });
      return res.data;
    },
    onSuccess: async (data) => {
      setFormError(null);
      if (data.key_id) {
        setSessionKeysByOrderId((prev) => ({ ...prev, [data.order_id]: data.key_id as string }));
      }
      await invalidatePaymentQueries();

      if (data.mode === 'razorpay_test' && data.key_id) {
        setStatusBanner({
          type: 'success',
          message: tr(
            `Test order ${data.provider_order_id} created. Opening Razorpay Test Checkout…`,
            `टेस्ट ऑर्डर ${data.provider_order_id} बन गया है। Razorpay टेस्ट चेकआउट खुल रहा है…`
          ),
        });
        await openRazorpayModal({
          orderUuid: data.order_id,
          keyId: data.key_id,
          providerOrderId: data.provider_order_id,
          amountPaise: data.amount_paise,
          orderCurrency: data.currency || 'INR',
          invoiceNumber: data.order.invoice_number,
          invoiceId: data.order.invoice,
        });
      } else {
        setStatusBanner({
          type: 'error',
          message: tr(
            'Server did not return Razorpay test mode credentials (mode="razorpay_test").',
            'सर्वर ने Razorpay टेस्ट मोड विवरण वापस नहीं किए।'
          ),
        });
      }
    },
    onError: (err) => {
      const msg = getErrorMessage(
        err,
        tr(
          'Failed to create Razorpay test order.',
          'Razorpay टेस्ट ऑर्डर बनाने में विफल।'
        )
      );
      setFormError(msg);
      setStatusBanner({ type: 'error', message: msg });
    },
  });

  const handleInvoiceChange = (invoiceId: string) => {
    setSelectedInvoiceId(invoiceId);
    setFormError(null);
    const inv = availableInvoices.find((item) => item.id === invoiceId);
    if (inv) {
      setAmountInput(inv.due_amount_inr);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setStatusBanner(null);

    if (!selectedInvoiceId || !selectedInvoice) {
      setFormError(
        tr('Please select an unpaid or partial invoice.', 'कृपया एक बकाया इनवॉइस चुनें।')
      );
      return;
    }

    const parsedAmt = Number.parseFloat(amountInput);
    const maxDue = Number.parseFloat(selectedInvoice.due_amount_inr);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setFormError(
        tr('Payment amount must be greater than zero.', 'भुगतान राशि शून्य से अधिक होनी चाहिए।')
      );
      return;
    }
    if (Number.isFinite(maxDue) && parsedAmt > maxDue) {
      setFormError(
        tr(
          `Amount cannot exceed invoice due balance (${currencyFmt.format(maxDue)}).`,
          `राशि इनवॉइस बकाया (${currencyFmt.format(maxDue)}) से अधिक नहीं हो सकती।`
        )
      );
      return;
    }

    createTestOrderMutation.mutate({
      invoice_id: selectedInvoiceId,
      amount_inr: parsedAmt.toFixed(2),
      idempotency_key: generateIdempotencyKey(`rzp-test-${selectedInvoiceId.slice(0, 8)}`),
    });
  };

  const isBusy =
    createTestOrderMutation.isPending ||
    verifyCheckoutMutation.isPending ||
    isLaunchingModal;

  return (
    <div className="space-y-6">
      {/* Explicit Razorpay Test Mode Banner */}
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs text-emerald-950"
      >
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <div className="space-y-1">
            <p className="font-bold">
              {tr(
                'Razorpay Test Mode (rzp_test_* Only — No Real Money)',
                'Razorpay टेस्ट मोड (केवल rzp_test_* — कोई वास्तविक धनराशि नहीं)'
              )}
            </p>
            <p className="text-emerald-900">
              {tr(
                'Orders are created against Razorpay Test API with strict rzp_test_* key enforcement. Live keys (rzp_live_*) are rejected by the backend, and checkout completions are verified via HMAC-SHA256 before posting FeeReceipts.',
                'ऑर्डर सख्त rzp_test_* कुंजी नियम के साथ Razorpay टेस्ट API पर बनाए जाते हैं। लाइव कुंजियाँ (rzp_live_*) बैकएंड द्वारा अस्वीकार की जाती हैं और रसीद जारी करने से पहले HMAC-SHA256 से सत्यापित की जाती हैं।'
              )}
            </p>
            {readiness && !readiness.razorpay_credentials_configured && readiness.environment_blocker && (
              <p className="font-medium text-amber-900">{readiness.environment_blocker}</p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <VFBadge variant={readiness?.razorpay_credentials_configured && serverTestModeEnabled ? 'success' : 'warning'}>
            {readiness?.razorpay_credentials_configured && serverTestModeEnabled
              ? tr('Test Mode + rzp_test_* Ready', 'टेस्ट मोड + rzp_test_* तैयार')
              : serverTestModeEnabled
              ? tr('Test Flag On (Keys Unset)', 'टेस्ट फ्लैग सक्रिय (कुंजी अनुपलब्ध)')
              : tr('Gateway Test Mode Unconfigured', 'गेटवे टेस्ट मोड अपूर्ण')}
          </VFBadge>
          {readiness && (
            <VFBadge variant={readiness.razorpay_webhook_secret_configured ? 'success' : 'outline'}>
              {readiness.razorpay_webhook_secret_configured
                ? tr('Webhook HMAC Set', 'वेबहुक HMAC सक्रिय')
                : tr('Webhook HMAC Unset', 'वेबहुक HMAC अनुपलब्ध')}
            </VFBadge>
          )}
          <VFButton
            type="button"
            variant="outline"
            size="sm"
            className="rounded-[4px]"
            onClick={() => void ordersQuery.refetch()}
            disabled={ordersQuery.isFetching}
          >
            <RefreshCw
              className={`mr-1.5 h-3.5 w-3.5 ${ordersQuery.isFetching ? 'animate-spin' : ''}`}
            />
            {tr('Refresh', 'रीफ्रेश')}
          </VFButton>
        </div>
      </div>

      {/* Feedback Status / Error Banner */}
      {statusBanner && (
        <div
          role={statusBanner.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2.5 rounded-[4px] border px-4 py-3 text-xs ${
            statusBanner.type === 'error'
              ? 'border-destructive/40 bg-destructive/10 text-destructive'
              : 'border-emerald-300 bg-emerald-50 text-emerald-900'
          }`}
        >
          {statusBanner.type === 'error' ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          )}
          <span className="font-medium">{statusBanner.message}</span>
        </div>
      )}

      {/* Create & Launch Razorpay Test Checkout Card */}
      <VFCard className="rounded-[4px]">
        <VFCardHeader className="border-b border-border/70 pb-4">
          <div className="flex items-center gap-2.5">
            <CreditCard className="h-5 w-5 text-primary" />
            <div>
              <VFCardTitle>
                {tr('Launch Razorpay Test Checkout', 'Razorpay टेस्ट चेकआउट लॉन्च करें')}
              </VFCardTitle>
              <VFCardDescription>
                {tr(
                  'Select an unpaid or partial student invoice to create a Razorpay Test Order and open the Checkout modal.',
                  'Razorpay टेस्ट ऑर्डर बनाने और चेकआउट मोडल खोलने के लिए एक बकाया छात्र इनवॉइस चुनें।'
                )}
              </VFCardDescription>
            </div>
          </div>
        </VFCardHeader>
        <VFCardContent className="pt-4">
          <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-6">
              <label
                htmlFor="rzp-test-invoice"
                className="mb-1.5 block text-xs font-medium text-foreground"
              >
                {tr('Payable Student Invoice', 'भुगतान योग्य छात्र इनवॉइस')}
              </label>
              <VFSelect
                id="rzp-test-invoice"
                value={selectedInvoiceId}
                onChange={(e) => handleInvoiceChange(String(e.target.value))}
                disabled={ordersQuery.isLoading || availableInvoices.length === 0 || isBusy}
                className="rounded-[4px]"
                placeholder={availableInvoices.length === 0
                    ? tr('No unpaid invoices available', 'कोई बकाया इनवॉइस उपलब्ध नहीं')
                    : tr('Select an invoice…', 'इनवॉइस चुनें…')}
                options={availableInvoices.map((invoice) => ({
                  value: invoice.id,
                  label: `${invoice.invoice_number} · ${invoice.student_name} (${tr('Due', 'बकाया')}: ${currencyFmt.format(Number.parseFloat(invoice.due_amount_inr) || 0)})`,
                }))}
              />
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="rzp-test-amount"
                className="mb-1.5 block text-xs font-medium text-foreground"
              >
                {tr('Amount (INR)', 'राशि (INR)')}
              </label>
              <VFInput
                id="rzp-test-amount"
                type="number"
                step="0.01"
                min="0.01"
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  setFormError(null);
                }}
                placeholder="0.00"
                disabled={!selectedInvoice || isBusy}
                className="rounded-[4px]"
              />
            </div>

            <div className="flex items-end md:col-span-3">
              <VFButton
                type="submit"
                variant="primary"
                className="w-full rounded-[4px]"
                disabled={isBusy || availableInvoices.length === 0}
              >
                <ExternalLink className="mr-1.5 h-4 w-4" />
                {createTestOrderMutation.isPending
                  ? tr('Creating Order…', 'ऑर्डर बन रहा है…')
                  : verifyCheckoutMutation.isPending
                    ? tr('Verifying Payment…', 'सत्यापन हो रहा है…')
                    : isLaunchingModal
                      ? tr('Opening Checkout…', 'चेकआउट खुल रहा है…')
                      : tr('Pay with Razorpay Test', 'Razorpay टेस्ट से भुगतान करें')}
              </VFButton>
            </div>

            {formError && (
              <div
                role="alert"
                className="md:col-span-12 flex items-center gap-2 rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
          </form>
        </VFCardContent>
      </VFCard>

      {/* Razorpay Test Orders Table */}
      <VFCard className="rounded-[4px]">
        <VFCardHeader className="border-b border-border/70 pb-4">
          <VFCardTitle>
            {tr('Razorpay Test Checkout Orders', 'Razorpay टेस्ट चेकआउट ऑर्डर')}
          </VFCardTitle>
          <VFCardDescription>
            {tr(
              'Orders created with is_sandbox=false (rzp_test_*). Completed checkouts are verified via HMAC-SHA256.',
              'is_sandbox=false (rzp_test_*) के साथ बनाए गए ऑर्डर। पूर्ण चेकआउट HMAC-SHA256 से सत्यापित होते हैं।'
            )}
          </VFCardDescription>
        </VFCardHeader>
        <VFCardContent className="pt-4">
          {ordersQuery.isLoading ? (
            <VFLoadingTable rows={4} cols={6} />
          ) : ordersQuery.isError ? (
            <VFEmptyState
              title={tr('Unable to load Razorpay test orders', 'Razorpay टेस्ट ऑर्डर लोड नहीं हो सके')}
              description={getErrorMessage(
                ordersQuery.error,
                tr(
                  'Ensure you have Fees & Finance permission.',
                  'सुनिश्चित करें कि आपके पास शुल्क व वित्त अनुमति है।'
                )
              )}
              primaryAction={{
                label: tr('Retry', 'पुनः प्रयास'),
                onClick: () => void ordersQuery.refetch(),
              }}
            />
          ) : testOrders.length === 0 ? (
            <VFEmptyState
              icon={<CreditCard className="h-6 w-6" />}
              title={tr('No Razorpay Test orders yet', 'अभी तक कोई Razorpay टेस्ट ऑर्डर नहीं')}
              description={tr(
                'Create a Razorpay Test order above to launch the Checkout modal.',
                'चेकआउट मोडल लॉन्च करने के लिए ऊपर एक Razorpay टेस्ट ऑर्डर बनाएं।'
              )}
            />
          ) : (
            <VFTable maxHeight={420}>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Provider Order ID', 'प्रदाता ऑर्डर ID')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Invoice No.', 'इनवॉइस सं.')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Student Name', 'छात्र का नाम')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Amount', 'राशि')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Receipt', 'रसीद')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Action', 'कार्रवाई')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {testOrders.map((order) => {
                  const sessionKey = sessionKeysByOrderId[order.id];
                  const canReopen = order.status === 'created' && Boolean(sessionKey);
                  return (
                    <VFTableRow key={order.id}>
                      <VFTableCell className="font-mono text-xs font-semibold">
                        <div>{order.provider_order_id}</div>
                        {order.provider_payment_id && (
                          <div className="text-[11px] font-normal text-muted-foreground">
                            {order.provider_payment_id}
                          </div>
                        )}
                      </VFTableCell>
                      <VFTableCell className="font-mono text-xs font-medium text-foreground">
                        {order.invoice_number || '—'}
                      </VFTableCell>
                      <VFTableCell className="text-xs text-foreground">
                        {order.student_name || '—'}
                      </VFTableCell>
                      <VFTableCell align="right" className="font-semibold">
                        {currencyFmt.format(Number.parseFloat(order.amount_inr) || 0)}
                      </VFTableCell>
                      <VFTableCell>
                        <VFBadge
                          variant={
                            order.status === 'paid'
                              ? 'success'
                              : order.status === 'failed'
                                ? 'danger'
                                : order.status === 'created'
                                  ? 'info'
                                  : 'warning'
                          }
                        >
                          {order.status}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell className="font-mono text-xs">
                        {order.receipt_number || '—'}
                      </VFTableCell>
                      <VFTableCell align="right">
                        {canReopen ? (
                          <VFButton
                            type="button"
                            variant="outline"
                            size="sm"
                            className="rounded-[4px]"
                            disabled={isBusy}
                            onClick={() =>
                              void openRazorpayModal({
                                orderUuid: order.id,
                                keyId: sessionKey,
                                providerOrderId: order.provider_order_id,
                                amountPaise: order.amount_paise,
                                orderCurrency: order.currency,
                                invoiceNumber: order.invoice_number,
                                invoiceId: order.invoice,
                              })
                            }
                          >
                            <ExternalLink className="mr-1 h-3.5 w-3.5" />
                            {tr('Resume Checkout', 'चेकआउट खोलें')}
                          </VFButton>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </VFTableCell>
                    </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
          )}
        </VFCardContent>
      </VFCard>
    </div>
  );
}
