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
  VFDialog,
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
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  FlaskConical,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Undo2,
  XCircle,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

const PAYMENT_SANDBOX_ENDPOINTS = {
  ORDERS: '/api/v1/integrations/payment/orders/',
  SIMULATE: (id: string) => `/api/v1/integrations/payment/orders/${id}/simulate/`,
  RECONCILE: (id: string) => `/api/v1/integrations/payment/orders/${id}/reconcile/`,
  RECONCILIATION: '/api/v1/integrations/payment/reconciliation/',
  REFUNDS: '/api/v1/integrations/payment/refunds/',
} as const;

export type PaymentProvider = 'razorpay' | 'cashfree' | 'sandbox_upi';
export type PaymentOrderStatus =
  | 'created'
  | 'paid'
  | 'failed'
  | 'partially_refunded'
  | 'refunded';
export type ReconciliationStatus = 'pending' | 'matched' | 'discrepancy';

export interface PayableInvoiceOption {
  id: string;
  invoice_number: string;
  admission_number: string;
  student_name: string;
  class_section_label: string;
  net_assessed_fee_inr: string;
  paid_amount_inr: string;
  due_amount_inr: string;
  status: string;
}

export interface PaymentGatewayOrderRecord {
  id: string;
  order_id: string;
  provider_order_id: string;
  provider_payment_id: string;
  provider: PaymentProvider;
  mode: string;
  is_sandbox: boolean;
  invoice: string;
  invoice_number: string;
  admission_number: string;
  student_name: string;
  class_section_label: string;
  invoice_due_amount_inr: string;
  invoice_status: string;
  amount_inr: string;
  amount_paise: number;
  currency: string;
  status: PaymentOrderStatus;
  reconciliation_status: ReconciliationStatus;
  attempt_count: number;
  failure_code: string;
  failure_reason: string;
  receipt: string | null;
  receipt_number: string;
  receipt_status: string;
  refunded_amount_inr: string;
  remaining_refundable_inr: string;
  settled_at: string | null;
  reconciled_at: string | null;
  reconciliation_notes: string;
  created_at: string;
  updated_at: string;
}

export interface PaymentRefundRecordItem {
  id: string;
  order: string;
  provider_order_id: string;
  provider: PaymentProvider;
  order_status: PaymentOrderStatus;
  invoice_id: string;
  invoice_number: string;
  student_name: string;
  admission_number: string;
  receipt: string | null;
  receipt_number: string;
  refund_reference: string;
  amount_inr: string;
  reason: string;
  status: 'processed' | 'failed';
  is_sandbox: boolean;
  idempotency_key: string;
  processed_at: string | null;
  created_at: string;
}

export interface ReconciliationSummaryData {
  total_orders: number;
  created_orders: number;
  paid_orders: number;
  failed_orders: number;
  partially_refunded_orders: number;
  refunded_orders: number;
  matched_count: number;
  pending_count: number;
  discrepancy_count: number;
  total_settled_inr: string;
  total_refunded_inr: string;
  net_settled_inr: string;
  net_reconciled_inr: string;
  discrepancies: PaymentGatewayOrderRecord[];
}

export interface PaymentProviderReadiness {
  active_mode: 'razorpay_test_mode' | 'local_sandbox_simulation' | 'unconfigured';
  is_simulated: boolean;
  sandbox_enabled: boolean;
  razorpay_test_mode_enabled: boolean;
  razorpay_credentials_configured: boolean;
  razorpay_webhook_secret_configured: boolean;
  live_keys_blocked: boolean;
  live_key_rejected?: boolean;
  environment_blocker: string;
}

interface OrdersListResponse {
  success: boolean;
  sandbox_mode: boolean;
  razorpay_test_mode?: boolean;
  provider_readiness?: PaymentProviderReadiness;
  orders: PaymentGatewayOrderRecord[];
  summary: Omit<ReconciliationSummaryData, 'discrepancies'>;
  available_invoices: PayableInvoiceOption[];
}

interface RefundsListResponse {
  success: boolean;
  sandbox_mode: boolean;
  refunds: PaymentRefundRecordItem[];
  summary: {
    total_refunds: number;
    processed_count: number;
    failed_count: number;
    total_refunded_inr: string;
  };
}

export interface PaymentSandboxPanelProps {
  schoolId?: string | null;
  membershipId?: string | null;
  branchId?: string | null;
  currency?: string;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.message) {
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

function generateIdempotencyKey(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}:${randomPart}`;
}

export function PaymentSandboxPanel({
  schoolId,
  membershipId,
  branchId,
  currency = 'INR',
}: PaymentSandboxPanelProps) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = React.useCallback((enText: string, hiText: string) => (hi ? hiText : enText), [hi]);
  const queryClient = useQueryClient();

  // Filter states (non-empty sentinels for Radix Select compatibility)
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [reconFilter, setReconFilter] = React.useState<string>('all');

  // Create order form state
  const [selectedInvoiceId, setSelectedInvoiceId] = React.useState<string>('');
  const [orderAmount, setOrderAmount] = React.useState<string>('');
  const [provider, setProvider] = React.useState<PaymentProvider>('razorpay');
  const [formError, setFormError] = React.useState<string | null>(null);

  // Feedback banner state
  const [banner, setBanner] = React.useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Failure simulation modal state
  const [failTarget, setFailTarget] = React.useState<PaymentGatewayOrderRecord | null>(null);
  const [failureCode, setFailureCode] = React.useState<string>('INSUFFICIENT_FUNDS');
  const [failureReason, setFailureReason] = React.useState<string>(
    'Simulated issuer bank decline in local sandbox'
  );
  const [failModalError, setFailModalError] = React.useState<string | null>(null);

  // Refund modal state
  const [refundTarget, setRefundTarget] = React.useState<PaymentGatewayOrderRecord | null>(null);
  const [refundAmount, setRefundAmount] = React.useState<string>('');
  const [refundReason, setRefundReason] = React.useState<string>('');
  const [refundIdemKey, setRefundIdemKey] = React.useState<string>('');
  const [refundModalError, setRefundModalError] = React.useState<string | null>(null);

  // Track active per-row action so buttons show localized busy states
  const [busyOrderAction, setBusyOrderAction] = React.useState<string | null>(null);

  const currencyFmt = React.useMemo(
    () =>
      new Intl.NumberFormat(hi ? 'hi-IN' : 'en-IN', {
        style: 'currency',
        currency: currency || 'INR',
        maximumFractionDigits: 2,
      }),
    [hi, currency]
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

  const ordersQuery = useQuery({
    queryKey: [
      'integrations-payment-orders',
      schoolId,
      membershipId,
      branchId,
      statusFilter,
      reconFilter,
    ],
    enabled: Boolean(schoolId),
    retry: false,
    queryFn: async ({ signal }) => {
      const params: Record<string, string> = {};
      if (statusFilter !== 'all') params.status = statusFilter;
      if (reconFilter !== 'all') params.reconciliation_status = reconFilter;
      const res = await apiClient.get<OrdersListResponse>(PAYMENT_SANDBOX_ENDPOINTS.ORDERS, {
        params,
        signal,
      });
      return res.data;
    },
  });

  const reconciliationQuery = useQuery({
    queryKey: ['integrations-payment-reconciliation', schoolId, membershipId, branchId],
    enabled: Boolean(schoolId),
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<ReconciliationSummaryData & { data?: ReconciliationSummaryData }>(
        PAYMENT_SANDBOX_ENDPOINTS.RECONCILIATION,
        { signal }
      );
      return res.data.data ?? res.data;
    },
  });

  const refundsQuery = useQuery({
    queryKey: ['integrations-payment-refunds', schoolId, membershipId, branchId],
    enabled: Boolean(schoolId),
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<RefundsListResponse>(PAYMENT_SANDBOX_ENDPOINTS.REFUNDS, {
        signal,
      });
      return res.data;
    },
  });

  const availableInvoices = ordersQuery.data?.available_invoices ?? [];
  const orders = ordersQuery.data?.orders ?? [];
  const refunds = refundsQuery.data?.refunds ?? [];
  const reconSummary = reconciliationQuery.data;
  const readiness = ordersQuery.data?.provider_readiness;

  const selectedInvoice = React.useMemo(
    () => availableInvoices.find((inv) => inv.id === selectedInvoiceId) ?? null,
    [availableInvoices, selectedInvoiceId]
  );

  // Keep selected invoice valid when branch/school changes or after settlement clears an invoice
  React.useEffect(() => {
    if (selectedInvoiceId && !availableInvoices.some((inv) => inv.id === selectedInvoiceId)) {
      setSelectedInvoiceId('');
      setOrderAmount('');
    }
  }, [availableInvoices, selectedInvoiceId]);

  const invalidateAllPaymentQueries = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['integrations-payment-orders'] }),
      queryClient.invalidateQueries({ queryKey: ['integrations-payment-reconciliation'] }),
      queryClient.invalidateQueries({ queryKey: ['integrations-payment-refunds'] }),
      queryClient.invalidateQueries({ queryKey: ['integrations-finance-invoices'] }),
    ]);
  }, [queryClient]);

  const createOrderMutation = useMutation({
    mutationFn: async (payload: {
      invoice_id: string;
      amount_inr: string;
      provider: PaymentProvider;
    }) => {
      const res = await apiClient.post<{
        success: boolean;
        order: PaymentGatewayOrderRecord;
      }>(PAYMENT_SANDBOX_ENDPOINTS.ORDERS, payload);
      return res.data;
    },
    onSuccess: async (data) => {
      setFormError(null);
      setOrderAmount('');
      setSelectedInvoiceId('');
      setBanner({
        type: 'success',
        message: tr(
          `Sandbox order ${data.order.provider_order_id} created for ${currencyFmt.format(Number.parseFloat(data.order.amount_inr) || 0)}.`,
          `सैंडबॉक्स ऑर्डर ${data.order.provider_order_id} (${currencyFmt.format(Number.parseFloat(data.order.amount_inr) || 0)}) बनाया गया।`
        ),
      });
      await invalidateAllPaymentQueries();
    },
    onError: (err) => {
      const msg = getErrorMessage(
        err,
        tr('Failed to create sandbox payment order.', 'सैंडबॉक्स भुगतान ऑर्डर बनाने में त्रुटि हुई।')
      );
      setFormError(msg);
      setBanner({ type: 'error', message: msg });
    },
  });

  const simulateMutation = useMutation({
    mutationFn: async (payload: {
      orderId: string;
      outcome: 'succeeded' | 'failed' | 'retry';
      failure_code?: string;
      failure_reason?: string;
    }) => {
      setBusyOrderAction(`${payload.orderId}:${payload.outcome}`);
      const res = await apiClient.post<{
        success: boolean;
        idempotent_replay: boolean;
        order: PaymentGatewayOrderRecord;
        receipt: { receipt_number: string } | null;
      }>(PAYMENT_SANDBOX_ENDPOINTS.SIMULATE(payload.orderId), {
        outcome: payload.outcome,
        failure_code: payload.failure_code,
        failure_reason: payload.failure_reason,
      });
      return { outcome: payload.outcome, ...res.data };
    },
    onSuccess: async (data) => {
      setBusyOrderAction(null);
      setFailTarget(null);
      setFailModalError(null);
      if (data.outcome === 'succeeded') {
        setBanner({
          type: 'success',
          message: tr(
            `Order ${data.order.provider_order_id} settled in sandbox. Receipt ${data.receipt?.receipt_number ?? data.order.receipt_number} posted.`,
            `ऑर्डर ${data.order.provider_order_id} सैंडबॉक्स में सफलतापूर्वक निपटाया गया। रसीद ${data.receipt?.receipt_number ?? data.order.receipt_number} जारी हुई।`
          ),
        });
      } else if (data.outcome === 'failed') {
        setBanner({
          type: 'success',
          message: tr(
            `Order ${data.order.provider_order_id} marked failed (${data.order.failure_code}). Invoice balance remains unchanged.`,
            `ऑर्डर ${data.order.provider_order_id} विफल चिह्नित किया गया (${data.order.failure_code})। इनवॉइस शेष अपरिवर्तित है।`
          ),
        });
      } else {
        setBanner({
          type: 'success',
          message: tr(
            `Order ${data.order.provider_order_id} recovered for retry (Attempt #${data.order.attempt_count}).`,
            `ऑर्डर ${data.order.provider_order_id} पुनः प्रयास के लिए तैयार है (प्रयास #${data.order.attempt_count})।`
          ),
        });
      }
      await invalidateAllPaymentQueries();
    },
    onError: (err) => {
      setBusyOrderAction(null);
      const msg = getErrorMessage(
        err,
        tr('Sandbox simulation failed.', 'सैंडबॉक्स सिमुलेशन विफल रहा।')
      );
      if (failTarget) {
        setFailModalError(msg);
      }
      setBanner({ type: 'error', message: msg });
    },
  });

  const reconcileMutation = useMutation({
    mutationFn: async (orderId: string) => {
      setBusyOrderAction(`${orderId}:reconcile`);
      const res = await apiClient.post<{
        success: boolean;
        reconciliation_status: ReconciliationStatus;
        discrepancy: boolean;
        order: PaymentGatewayOrderRecord;
      }>(PAYMENT_SANDBOX_ENDPOINTS.RECONCILE(orderId), {});
      return res.data;
    },
    onSuccess: async (data) => {
      setBusyOrderAction(null);
      setBanner({
        type: data.discrepancy ? 'error' : 'success',
        message: data.discrepancy
          ? tr(
              `Discrepancy flagged on ${data.order.provider_order_id}: ${data.order.reconciliation_notes}`,
              `${data.order.provider_order_id} पर विसंगति मिली: ${data.order.reconciliation_notes}`
            )
          : tr(
              `Order ${data.order.provider_order_id} reconciled and matched with receipt ${data.order.receipt_number}.`,
              `ऑर्डर ${data.order.provider_order_id} का मिलान रसीद ${data.order.receipt_number} के साथ सत्यापित हो गया।`
            ),
      });
      await invalidateAllPaymentQueries();
    },
    onError: (err) => {
      setBusyOrderAction(null);
      setBanner({
        type: 'error',
        message: getErrorMessage(
          err,
          tr('Unable to reconcile payment order.', 'भुगतान ऑर्डर का मिलान नहीं हो सका।')
        ),
      });
    },
  });

  const refundMutation = useMutation({
    mutationFn: async (payload: {
      order_id: string;
      amount_inr: string;
      reason: string;
      idempotency_key: string;
    }) => {
      const res = await apiClient.post<{
        success: boolean;
        idempotent_replay: boolean;
        refund: PaymentRefundRecordItem;
        order: PaymentGatewayOrderRecord;
      }>(PAYMENT_SANDBOX_ENDPOINTS.REFUNDS, payload);
      return res.data;
    },
    onSuccess: async (data) => {
      setRefundTarget(null);
      setRefundAmount('');
      setRefundReason('');
      setRefundModalError(null);
      setBanner({
        type: 'success',
        message: tr(
          `Sandbox refund ${data.refund.refund_reference} (${currencyFmt.format(Number.parseFloat(data.refund.amount_inr) || 0)}) processed. Order is now ${data.order.status.replace('_', ' ')}.`,
          `सैंडबॉक्स रिफंड ${data.refund.refund_reference} (${currencyFmt.format(Number.parseFloat(data.refund.amount_inr) || 0)}) संसाधित हुआ।`
        ),
      });
      await invalidateAllPaymentQueries();
    },
    onError: (err) => {
      const msg = getErrorMessage(
        err,
        tr('Failed to process sandbox refund.', 'सैंडबॉक्स रिफंड संसाधित करने में त्रुटि हुई।')
      );
      setRefundModalError(msg);
      setBanner({ type: 'error', message: msg });
    },
  });

  const handleInvoiceChange = (invoiceId: string) => {
    setSelectedInvoiceId(invoiceId);
    setFormError(null);
    const inv = availableInvoices.find((row) => row.id === invoiceId);
    if (inv) {
      setOrderAmount(inv.due_amount_inr);
    }
  };

  const handleCreateOrderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBanner(null);

    if (!selectedInvoiceId || !selectedInvoice) {
      setFormError(
        tr('Please select an unpaid or partially paid invoice.', 'कृपया एक बकाया इनवॉइस चुनें।')
      );
      return;
    }
    const parsedAmt = Number.parseFloat(orderAmount);
    const maxDue = Number.parseFloat(selectedInvoice.due_amount_inr);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setFormError(
        tr('Order amount must be greater than zero.', 'ऑर्डर राशि शून्य से अधिक होनी चाहिए।')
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

    createOrderMutation.mutate({
      invoice_id: selectedInvoiceId,
      amount_inr: parsedAmt.toFixed(2),
      provider,
    });
  };

  const openFailModal = (order: PaymentGatewayOrderRecord) => {
    setFailTarget(order);
    setFailureCode('INSUFFICIENT_FUNDS');
    setFailureReason(
      tr(
        'Simulated issuer bank decline in local sandbox',
        'लोकल सैंडबॉक्स में सिम्युलेटेड बैंक अस्वीकृति'
      )
    );
    setFailModalError(null);
  };

  const handleConfirmFailure = (e: React.FormEvent) => {
    e.preventDefault();
    if (!failTarget) return;
    if (!failureReason.trim()) {
      setFailModalError(
        tr('Please enter a failure reason.', 'कृपया विफलता का कारण दर्ज करें।')
      );
      return;
    }
    simulateMutation.mutate({
      orderId: failTarget.id,
      outcome: 'failed',
      failure_code: failureCode.trim() || 'SANDBOX_DECLINED',
      failure_reason: failureReason.trim(),
    });
  };

  const openRefundModal = (order: PaymentGatewayOrderRecord) => {
    setRefundTarget(order);
    setRefundAmount(order.remaining_refundable_inr);
    setRefundReason('');
    setRefundIdemKey(generateIdempotencyKey(`refund-${order.id.slice(0, 8)}`));
    setRefundModalError(null);
  };

  const handleConfirmRefund = (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    setRefundModalError(null);

    const parsedAmt = Number.parseFloat(refundAmount);
    const maxRefundable = Number.parseFloat(refundTarget.remaining_refundable_inr);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setRefundModalError(
        tr('Refund amount must be greater than zero.', 'रिफंड राशि शून्य से अधिक होनी चाहिए।')
      );
      return;
    }
    if (Number.isFinite(maxRefundable) && parsedAmt > maxRefundable) {
      setRefundModalError(
        tr(
          `Refund exceeds remaining refundable balance (${currencyFmt.format(maxRefundable)}).`,
          `रिफंड शेष रिफंडेबल राशि (${currencyFmt.format(maxRefundable)}) से अधिक है।`
        )
      );
      return;
    }
    if (!refundReason.trim()) {
      setRefundModalError(
        tr('Refund reason is mandatory for audit compliance.', 'ऑडिट अनुपालन के लिए रिफंड कारण अनिवार्य है।')
      );
      return;
    }

    refundMutation.mutate({
      order_id: refundTarget.id,
      amount_inr: parsedAmt.toFixed(2),
      reason: refundReason.trim(),
      idempotency_key: refundIdemKey,
    });
  };

  const getOrderStatusBadge = (orderStatus: PaymentOrderStatus) => {
    switch (orderStatus) {
      case 'paid':
        return <VFBadge variant="success">{tr('Paid', 'भुगतान पूर्ण')}</VFBadge>;
      case 'created':
        return <VFBadge variant="info">{tr('Created', 'निर्मित')}</VFBadge>;
      case 'failed':
        return <VFBadge variant="danger">{tr('Failed', 'विफल')}</VFBadge>;
      case 'partially_refunded':
        return <VFBadge variant="warning">{tr('Partial Refund', 'आंशिक रिफंड')}</VFBadge>;
      case 'refunded':
        return <VFBadge variant="default">{tr('Refunded', 'रिफंड पूर्ण')}</VFBadge>;
      default:
        return <VFBadge variant="outline">{orderStatus}</VFBadge>;
    }
  };

  const getReconBadge = (statusVal: ReconciliationStatus) => {
    switch (statusVal) {
      case 'matched':
        return <VFBadge variant="success">{tr('Matched', 'मिलान पूर्ण')}</VFBadge>;
      case 'discrepancy':
        return <VFBadge variant="danger">{tr('Discrepancy', 'विसंगति')}</VFBadge>;
      default:
        return <VFBadge variant="warning">{tr('Pending', 'लंबित')}</VFBadge>;
    }
  };

  const getProviderLabel = (prov: PaymentProvider) => {
    if (prov === 'cashfree') return 'Cashfree Sandbox';
    if (prov === 'sandbox_upi') return 'Sandbox UPI';
    return 'Razorpay Sandbox';
  };

  const settledVolume = Number.parseFloat(reconSummary?.total_settled_inr ?? '0') || 0;
  const totalRefunded = Number.parseFloat(reconSummary?.total_refunded_inr ?? '0') || 0;
  const pendingOrFailedCount =
    (reconSummary?.created_orders ?? 0) + (reconSummary?.failed_orders ?? 0);
  const matchedCount = reconSummary?.matched_count ?? 0;
  const discrepancies = reconSummary?.discrepancies ?? [];

  const isAnyFetching =
    ordersQuery.isFetching || reconciliationQuery.isFetching || refundsQuery.isFetching;

  const handleRefreshSandbox = () => {
    void ordersQuery.refetch();
    void reconciliationQuery.refetch();
    void refundsQuery.refetch();
  };

  return (
    <div className="space-y-6">
      {/* Explicit Local Sandbox Mode Semantic Banner */}
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-sky-200 bg-sky-50/80 px-4 py-3 text-xs text-sky-900"
      >
        <div className="flex items-start gap-2.5">
          <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-bold text-sky-950">
                {tr(
                  'Local Sandbox Mode — Simulated Transactions Only (No Real Payments)',
                  'लोकल सैंडबॉक्स मोड — केवल सिम्युलेटेड लेनदेन (कोई वास्तविक भुगतान नहीं)'
                )}
              </p>
              <VFBadge variant={readiness?.is_simulated !== false ? 'info' : 'success'}>
                {readiness?.active_mode === 'razorpay_test_mode'
                  ? tr('Razorpay Test Mode Ready', 'Razorpay टेस्ट मोड तैयार')
                  : readiness?.active_mode === 'unconfigured'
                  ? tr('Provider Unconfigured', 'प्रदाता अपूर्ण')
                  : tr('Local Simulation Active', 'लोकल सिमुलेशन सक्रिय')}
              </VFBadge>
              {readiness && (
                <VFBadge variant="outline">
                  {readiness.razorpay_credentials_configured
                    ? tr('rzp_test_* Keys Loaded', 'rzp_test_* कुंजी लोड')
                    : tr('rzp_test_* Keys Unset', 'rzp_test_* कुंजी अनुपलब्ध')}
                </VFBadge>
              )}
            </div>
            <p className="text-sky-800">
              {tr(
                'All orders, checkout outcomes, reconciliations, and refunds execute deterministically inside AdarshFlow with zero outbound payment gateway network calls.',
                'सभी ऑर्डर, चेकआउट परिणाम, मिलान और रिफंड बिना किसी बाहरी पेमेंट गेटवे नेटवर्क कॉल के AdarshFlow के भीतर स्थानीय रूप से सिम्युलेट होते हैं।'
              )}
            </p>
            {readiness?.environment_blocker && (
              <p className="font-medium text-amber-900">{readiness.environment_blocker}</p>
            )}
          </div>
        </div>
        <VFButton
          variant="outline"
          size="sm"
          onClick={handleRefreshSandbox}
          disabled={isAnyFetching}
          className="rounded-[4px]"
        >
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isAnyFetching ? 'animate-spin' : ''}`} />
          {tr('Sync Sandbox', 'सिंक करें')}
        </VFButton>
      </div>

      {/* Operation Feedback Banner */}
      {banner && (
        <div
          role={banner.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-[4px] border px-4 py-2.5 text-xs font-medium ${
            banner.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'error' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            )}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-semibold underline-offset-2 hover:underline"
            aria-label={tr('Dismiss message', 'संदेश बंद करें')}
          >
            {tr('Dismiss', 'बंद करें')}
          </button>
        </div>
      )}

      {/* Sandbox KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <VFStatCard
          title={tr('Settled Sandbox Volume', 'निपटाया गया सैंडबॉक्स वॉल्यूम')}
          value={currencyFmt.format(settledVolume)}
          icon={<CreditCard className="h-5 w-5" />}
          accentColor="emerald"
          isLoading={reconciliationQuery.isLoading}
        />
        <VFStatCard
          title={tr('Pending / Failed Orders', 'लंबित / विफल ऑर्डर')}
          value={pendingOrFailedCount}
          icon={<Clock className="h-5 w-5" />}
          accentColor="amber"
          isLoading={reconciliationQuery.isLoading}
        />
        <VFStatCard
          title={tr('Reconciled Matched', 'सत्यापित मिलान')}
          value={matchedCount}
          icon={<ShieldCheck className="h-5 w-5" />}
          accentColor="blue"
          isLoading={reconciliationQuery.isLoading}
        />
        <VFStatCard
          title={tr('Total Refunded', 'कुल रिफंड राशि')}
          value={currencyFmt.format(totalRefunded)}
          icon={<Undo2 className="h-5 w-5" />}
          accentColor="rose"
          isLoading={reconciliationQuery.isLoading}
        />
      </div>

      {/* Discrepancy Alert Panel */}
      {discrepancies.length > 0 && (
        <div
          role="alert"
          className="rounded-[4px] border border-rose-200 bg-rose-50/70 p-4 text-xs text-rose-950"
        >
          <div className="flex items-center gap-2 font-bold text-rose-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>
              {tr(
                `${discrepancies.length} Reconciliation Discrepancy Flagged`,
                `${discrepancies.length} मिलान विसंगतियाँ चिह्नित`
              )}
            </span>
          </div>
          <ul className="mt-2 space-y-1.5 pl-6 list-disc">
            {discrepancies.map((item) => (
              <li key={item.id}>
                <span className="font-mono font-semibold">{item.provider_order_id}</span> (
                {item.invoice_number}): {item.reconciliation_notes}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Create Sandbox Order Form */}
      <VFCard className="rounded-[4px]">
        <VFCardHeader className="border-b border-border/70 pb-3">
          <VFCardTitle className="text-base">
            {tr('Create Sandbox Payment Order', 'सैंडबॉक्स भुगतान ऑर्डर बनाएँ')}
          </VFCardTitle>
          <VFCardDescription>
            {tr(
              'Select an unpaid or partially paid invoice in the active school & branch to initiate a simulated checkout order.',
              'सिम्युलेटेड चेकआउट ऑर्डर शुरू करने के लिए सक्रिय स्कूल व शाखा में बकाया इनवॉइस चुनें।'
            )}
          </VFCardDescription>
        </VFCardHeader>
        <VFCardContent className="pt-4">
          <form onSubmit={handleCreateOrderSubmit} className="space-y-4" noValidate>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="md:col-span-5">
                <VFSelect
                  id="sandbox-invoice-select"
                  label={tr('Payable Invoice', 'बकाया इनवॉइस')}
                  required
                  value={selectedInvoiceId}
                  onChange={(e) => handleInvoiceChange(String(e.target.value))}
                  placeholder={
                    availableInvoices.length === 0
                      ? tr('No payable invoices in scope', 'इस शाखा में कोई बकाया इनवॉइस नहीं')
                      : tr('Select student fee invoice...', 'छात्र शुल्क इनवॉइस चुनें...')
                  }
                  disabled={availableInvoices.length === 0 || createOrderMutation.isPending}
                  options={availableInvoices.map((inv) => ({
                    value: inv.id,
                    label: `${inv.invoice_number} · ${inv.student_name} (${tr('Due', 'बकाया')}: ${currencyFmt.format(Number.parseFloat(inv.due_amount_inr) || 0)})`,
                  }))}
                />
              </div>

              <div className="md:col-span-3">
                <VFInput
                  id="sandbox-order-amount"
                  label={tr('Amount (INR)', 'राशि (INR)')}
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={orderAmount}
                  onChange={(e) => {
                    setOrderAmount(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="0.00"
                  description={
                    selectedInvoice
                      ? tr(
                          `Max due: ${currencyFmt.format(Number.parseFloat(selectedInvoice.due_amount_inr) || 0)}`,
                          `अधिकतम बकाया: ${currencyFmt.format(Number.parseFloat(selectedInvoice.due_amount_inr) || 0)}`
                        )
                      : undefined
                  }
                />
              </div>

              <div className="md:col-span-2">
                <VFSelect
                  id="sandbox-provider-select"
                  label={tr('Provider', 'प्रदाता')}
                  required
                  value={provider}
                  onChange={(e) => setProvider(String(e.target.value) as PaymentProvider)}
                  options={[
                    { value: 'razorpay', label: 'Razorpay Sandbox' },
                    { value: 'cashfree', label: 'Cashfree Sandbox' },
                    { value: 'sandbox_upi', label: 'Sandbox UPI' },
                  ]}
                />
              </div>

              <div className="flex items-end md:col-span-2">
                <VFButton
                  type="submit"
                  variant="primary"
                  size="md"
                  className="w-full rounded-[4px]"
                  isLoading={createOrderMutation.isPending}
                  disabled={availableInvoices.length === 0}
                  leftIcon={<Plus className="h-4 w-4" />}
                >
                  {tr('Create Order', 'ऑर्डर बनाएँ')}
                </VFButton>
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-xs font-semibold text-destructive">
                {formError}
              </p>
            )}
          </form>
        </VFCardContent>
      </VFCard>

      {/* Orders & Reconciliation Table */}
      <VFCard className="rounded-[4px]">
        <VFCardHeader className="border-b border-border/70 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <VFCardTitle className="text-base">
                {tr('Sandbox Orders & Reconciliation', 'सैंडबॉक्स ऑर्डर व मिलान')}
              </VFCardTitle>
              <VFCardDescription>
                {tr(
                  'Simulate checkout success or decline, recover failed orders, reconcile against receipts, and issue refunds.',
                  'चेकआउट सफलता या विफलता सिम्युलेट करें, विफल ऑर्डर पुनः प्रयास करें, रसीद से मिलान करें और रिफंड जारी करें।'
                )}
              </VFCardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <VFSelect
                id="sandbox-status-filter"
                size="sm"
                className="w-40"
                value={statusFilter}
                onChange={(e) => setStatusFilter(String(e.target.value))}
                options={[
                  { value: 'all', label: tr('All Statuses', 'सभी स्थितियाँ') },
                  { value: 'created', label: tr('Created', 'निर्मित') },
                  { value: 'paid', label: tr('Paid', 'भुगतान पूर्ण') },
                  { value: 'failed', label: tr('Failed', 'विफल') },
                  { value: 'partially_refunded', label: tr('Partially Refunded', 'आंशिक रिफंड') },
                  { value: 'refunded', label: tr('Refunded', 'रिफंड पूर्ण') },
                ]}
              />
              <VFSelect
                id="sandbox-recon-filter"
                size="sm"
                className="w-44"
                value={reconFilter}
                onChange={(e) => setReconFilter(String(e.target.value))}
                options={[
                  { value: 'all', label: tr('All Reconciliation', 'सभी मिलान') },
                  { value: 'pending', label: tr('Pending', 'लंबित') },
                  { value: 'matched', label: tr('Matched', 'मिलान पूर्ण') },
                  { value: 'discrepancy', label: tr('Discrepancy', 'विसंगति') },
                ]}
              />
            </div>
          </div>
        </VFCardHeader>
        <VFCardContent className="p-0">
          {ordersQuery.isLoading ? (
            <div className="p-4">
              <VFLoadingTable rows={5} cols={7} />
            </div>
          ) : ordersQuery.isError ? (
            <div className="p-4">
              <VFEmptyState
                title={tr('Unable to load sandbox orders', 'सैंडबॉक्स ऑर्डर लोड नहीं हो सके')}
                description={tr(
                  'Verify you have Fees & Finance permission for this school and branch.',
                  'सुनिश्चित करें कि आपके पास इस स्कूल व शाखा के लिए शुल्क और वित्त की अनुमति है।'
                )}
                primaryAction={{
                  label: tr('Retry', 'पुनः प्रयास करें'),
                  onClick: () => void ordersQuery.refetch(),
                }}
              />
            </div>
          ) : orders.length === 0 ? (
            <div className="p-4">
              <VFEmptyState
                icon={<FlaskConical className="h-6 w-6" />}
                title={tr('No sandbox payment orders yet', 'अभी तक कोई सैंडबॉक्स ऑर्डर नहीं')}
                description={tr(
                  'Create a local sandbox order above to test checkout settlement, failure recovery, reconciliation, and refunds.',
                  'चेकआउट निपटान, विफलता रिकवरी, मिलान और रिफंड का परीक्षण करने के लिए ऊपर एक लोकल सैंडबॉक्स ऑर्डर बनाएँ।'
                )}
              />
            </div>
          ) : (
            <VFTable maxHeight={460}>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Order Ref', 'ऑर्डर संदर्भ')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Student Name', 'छात्र का नाम')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Adm No.', 'प्रवेश सं.')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Invoice No.', 'इनवॉइस सं.')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Provider', 'प्रदाता')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Amount', 'राशि')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Order Status', 'ऑर्डर स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Reconciliation', 'मिलान')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Actions', 'कार्य')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {orders.map((order) => {
                  const remaining = Number.parseFloat(order.remaining_refundable_inr) || 0;
                  const refunded = Number.parseFloat(order.refunded_amount_inr) || 0;
                  const canSettleOrFail = order.status === 'created';
                  const canRetry = order.status === 'failed';
                  const canReconcile =
                    order.status === 'paid' ||
                    order.status === 'partially_refunded' ||
                    order.status === 'refunded';
                  const canRefund =
                    (order.status === 'paid' || order.status === 'partially_refunded') &&
                    remaining > 0;

                  return (
                    <VFTableRow key={order.id}>
                      <VFTableCell>
                        <div className="font-mono text-xs font-semibold text-foreground">
                          {order.provider_order_id}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                          <span>
                            {tr('Attempt', 'प्रयास')} #{order.attempt_count}
                          </span>
                          {order.receipt_number && (
                            <span className="font-mono">· {order.receipt_number}</span>
                          )}
                        </div>
                      </VFTableCell>
                      <VFTableCell className="font-medium text-foreground">
                        {order.student_name}
                      </VFTableCell>
                      <VFTableCell className="font-mono text-xs text-muted-foreground">
                        {order.admission_number || '—'}
                      </VFTableCell>
                      <VFTableCell className="font-mono text-xs text-foreground">
                        {order.invoice_number || '—'}
                      </VFTableCell>
                      <VFTableCell>
                        <VFBadge variant="outline">{getProviderLabel(order.provider)}</VFBadge>
                      </VFTableCell>
                      <VFTableCell align="right">
                        <div className="font-semibold text-foreground">
                          {currencyFmt.format(Number.parseFloat(order.amount_inr) || 0)}
                        </div>
                        {refunded > 0 && (
                          <div className="text-[11px] text-rose-700">
                            {tr('Refunded', 'रिफंड')}: {currencyFmt.format(refunded)}
                          </div>
                        )}
                      </VFTableCell>
                      <VFTableCell>
                        <div className="space-y-1">
                          {getOrderStatusBadge(order.status)}
                          {order.status === 'failed' && order.failure_reason && (
                            <p
                              className="max-w-[200px] truncate text-[11px] text-rose-700"
                              title={`${order.failure_code}: ${order.failure_reason}`}
                            >
                              {order.failure_code}: {order.failure_reason}
                            </p>
                          )}
                        </div>
                      </VFTableCell>
                      <VFTableCell>
                        <div className="space-y-1">
                          {getReconBadge(order.reconciliation_status)}
                          {order.reconciliation_notes && (
                            <p
                              className="max-w-[210px] truncate text-[11px] text-muted-foreground"
                              title={order.reconciliation_notes}
                            >
                              {order.reconciliation_notes}
                            </p>
                          )}
                        </div>
                      </VFTableCell>
                      <VFTableCell align="right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {canSettleOrFail && (
                            <>
                              <VFButton
                                variant="success"
                                size="sm"
                                className="rounded-[4px]"
                                isLoading={busyOrderAction === `${order.id}:succeeded`}
                                disabled={Boolean(busyOrderAction)}
                                onClick={() =>
                                  simulateMutation.mutate({
                                    orderId: order.id,
                                    outcome: 'succeeded',
                                  })
                                }
                                leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                              >
                                {tr('Simulate Success', 'सफल सिम्युलेट')}
                              </VFButton>
                              <VFButton
                                variant="danger"
                                size="sm"
                                className="rounded-[4px]"
                                disabled={Boolean(busyOrderAction)}
                                onClick={() => openFailModal(order)}
                                leftIcon={<XCircle className="h-3.5 w-3.5" />}
                              >
                                {tr('Simulate Failure', 'विफल सिम्युलेट')}
                              </VFButton>
                            </>
                          )}

                          {canRetry && (
                            <VFButton
                              variant="warning"
                              size="sm"
                              className="rounded-[4px]"
                              isLoading={busyOrderAction === `${order.id}:retry`}
                              disabled={Boolean(busyOrderAction)}
                              onClick={() =>
                                simulateMutation.mutate({
                                  orderId: order.id,
                                  outcome: 'retry',
                                })
                              }
                              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                            >
                              {tr('Retry Order', 'पुनः प्रयास')}
                            </VFButton>
                          )}

                          {canReconcile && (
                            <VFButton
                              variant="outline"
                              size="sm"
                              className="rounded-[4px]"
                              isLoading={busyOrderAction === `${order.id}:reconcile`}
                              disabled={Boolean(busyOrderAction)}
                              onClick={() => reconcileMutation.mutate(order.id)}
                              leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}
                            >
                              {tr('Reconcile', 'मिलान करें')}
                            </VFButton>
                          )}

                          {canRefund && (
                            <VFButton
                              variant="danger"
                              size="sm"
                              className="rounded-[4px]"
                              disabled={Boolean(busyOrderAction)}
                              onClick={() => openRefundModal(order)}
                              leftIcon={<Undo2 className="h-3.5 w-3.5" />}
                            >
                              {tr('Refund', 'रिफंड')}
                            </VFButton>
                          )}
                        </div>
                      </VFTableCell>
                    </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
          )}
        </VFCardContent>
      </VFCard>

      {/* Refund Ledger Table */}
      <VFCard className="rounded-[4px]">
        <VFCardHeader className="border-b border-border/70 pb-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <VFCardTitle className="text-base">
                {tr('Sandbox Refund Ledger', 'सैंडबॉक्स रिफंड लेजर')}
              </VFCardTitle>
              <VFCardDescription>
                {tr(
                  'Audit-logged partial and full refunds linked to sandbox orders and fee receipts.',
                  'सैंडबॉक्स ऑर्डर और शुल्क रसीदों से जुड़े आंशिक व पूर्ण रिफंड का ऑडिट लॉग।'
                )}
              </VFCardDescription>
            </div>
            <VFBadge variant="outline">
              {refunds.length} {tr('Records', 'रिकॉर्ड')}
            </VFBadge>
          </div>
        </VFCardHeader>
        <VFCardContent className="p-0">
          {refundsQuery.isLoading ? (
            <div className="p-4">
              <VFLoadingTable rows={4} cols={6} />
            </div>
          ) : refundsQuery.isError ? (
            <div className="p-4">
              <VFEmptyState
                title={tr('Unable to load refund ledger', 'रिफंड लेजर लोड नहीं हो सका')}
                description={tr(
                  'Please retry or confirm your Fees & Finance access.',
                  'कृपया पुनः प्रयास करें या अपनी शुल्क व वित्त अनुमति जाँचें।'
                )}
                primaryAction={{
                  label: tr('Retry', 'पुनः प्रयास करें'),
                  onClick: () => void refundsQuery.refetch(),
                }}
              />
            </div>
          ) : refunds.length === 0 ? (
            <div className="p-4">
              <VFEmptyState
                icon={<Undo2 className="h-6 w-6" />}
                title={tr('No sandbox refunds processed yet', 'अभी तक कोई रिफंड संसाधित नहीं')}
                description={tr(
                  'Partial or full refunds issued against settled sandbox orders will be recorded here.',
                  'निपटाए गए सैंडबॉक्स ऑर्डर पर जारी किए गए आंशिक या पूर्ण रिफंड यहाँ दर्ज होंगे।'
                )}
              />
            </div>
          ) : (
            <VFTable maxHeight={360}>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Refund Ref', 'रिफंड संदर्भ')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Linked Order', 'संबंधित ऑर्डर')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Student / Invoice', 'छात्र / इनवॉइस')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Amount', 'राशि')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Reason', 'कारण')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Processed At', 'संसाधन समय')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {refunds.map((rfnd) => (
                  <VFTableRow key={rfnd.id}>
                    <VFTableCell className="font-mono text-xs font-semibold">
                      {rfnd.refund_reference}
                    </VFTableCell>
                    <VFTableCell>
                      <div className="font-mono text-xs">{rfnd.provider_order_id}</div>
                      {rfnd.receipt_number && (
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {rfnd.receipt_number}
                        </div>
                      )}
                    </VFTableCell>
                    <VFTableCell>
                      <div className="font-medium">{rfnd.student_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {rfnd.invoice_number} · {rfnd.admission_number}
                      </div>
                    </VFTableCell>
                    <VFTableCell align="right" className="font-semibold text-rose-700">
                      {currencyFmt.format(Number.parseFloat(rfnd.amount_inr) || 0)}
                    </VFTableCell>
                    <VFTableCell className="max-w-[240px] text-xs">{rfnd.reason}</VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={rfnd.status === 'processed' ? 'success' : 'danger'}>
                        {rfnd.status === 'processed'
                          ? tr('Processed', 'संसाधित')
                          : tr('Failed', 'विफल')}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell className="text-xs text-muted-foreground">
                      {formatDateTime(rfnd.processed_at || rfnd.created_at)}
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCardContent>
      </VFCard>

      {/* Simulate Failure Modal */}
      <VFDialog
        isOpen={Boolean(failTarget)}
        onClose={() => {
          setFailTarget(null);
          setFailModalError(null);
        }}
        title={tr('Simulate Checkout Failure', 'चेकआउट विफलता सिम्युलेट करें')}
        description={
          failTarget
            ? `${failTarget.provider_order_id} · ${failTarget.student_name} (${currencyFmt.format(Number.parseFloat(failTarget.amount_inr) || 0)})`
            : undefined
        }
        footerActions={
          <>
            <VFButton
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              onClick={() => setFailTarget(null)}
              disabled={simulateMutation.isPending}
            >
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              variant="danger"
              size="sm"
              className="rounded-[4px]"
              type="submit"
              form="sandbox-fail-form"
              isLoading={simulateMutation.isPending}
            >
              {tr('Mark Failed', 'विफल चिह्नित करें')}
            </VFButton>
          </>
        }
      >
        <form id="sandbox-fail-form" onSubmit={handleConfirmFailure} className="space-y-3">
          <VFSelect
            id="sandbox-failure-code"
            label={tr('Failure Code', 'विफलता कोड')}
            value={failureCode}
            onChange={(e) => setFailureCode(String(e.target.value))}
            options={[
              { value: 'INSUFFICIENT_FUNDS', label: 'INSUFFICIENT_FUNDS' },
              { value: 'UPI_COLLECT_EXPIRED', label: 'UPI_COLLECT_EXPIRED' },
              { value: 'ISSUER_BANK_TIMEOUT', label: 'ISSUER_BANK_TIMEOUT' },
              { value: 'SANDBOX_DECLINED', label: 'SANDBOX_DECLINED' },
            ]}
          />
          <VFTextarea
            id="sandbox-failure-reason"
            label={tr('Failure Reason', 'विफलता का कारण')}
            required
            value={failureReason}
            onChange={(e) => {
              setFailureReason(e.target.value);
              setFailModalError(null);
            }}
            placeholder={tr('Describe simulated decline reason...', 'सिम्युलेटेड अस्वीकृति का कारण लिखें...')}
          />
          {failModalError && (
            <p role="alert" className="text-xs font-semibold text-destructive">
              {failModalError}
            </p>
          )}
        </form>
      </VFDialog>

      {/* Sandbox Refund Modal */}
      <VFDialog
        isOpen={Boolean(refundTarget)}
        onClose={() => {
          setRefundTarget(null);
          setRefundModalError(null);
        }}
        title={tr('Process Sandbox Refund', 'सैंडबॉक्स रिफंड संसाधित करें')}
        description={
          refundTarget
            ? `${refundTarget.provider_order_id} · ${tr('Remaining refundable', 'शेष रिफंडेबल')}: ${currencyFmt.format(Number.parseFloat(refundTarget.remaining_refundable_inr) || 0)}`
            : undefined
        }
        footerActions={
          <>
            <VFButton
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              onClick={() => setRefundTarget(null)}
              disabled={refundMutation.isPending}
            >
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              variant="danger"
              size="sm"
              className="rounded-[4px]"
              type="submit"
              form="sandbox-refund-form"
              isLoading={refundMutation.isPending}
            >
              {tr('Confirm Refund', 'रिफंड की पुष्टि करें')}
            </VFButton>
          </>
        }
      >
        <form id="sandbox-refund-form" onSubmit={handleConfirmRefund} className="space-y-3">
          <VFInput
            id="sandbox-refund-amount"
            label={tr('Refund Amount (INR)', 'रिफंड राशि (INR)')}
            type="number"
            step="0.01"
            min="0.01"
            required
            value={refundAmount}
            onChange={(e) => {
              setRefundAmount(e.target.value);
              setRefundModalError(null);
            }}
            description={
              refundTarget
                ? tr(
                    `Full refund of ${currencyFmt.format(Number.parseFloat(refundTarget.remaining_refundable_inr) || 0)} automatically reverses the linked receipt.`,
                    `${currencyFmt.format(Number.parseFloat(refundTarget.remaining_refundable_inr) || 0)} का पूर्ण रिफंड संबंधित रसीद को स्वतः उलट देता है।`
                  )
                : undefined
            }
          />
          <VFTextarea
            id="sandbox-refund-reason"
            label={tr('Refund Reason', 'रिफंड कारण')}
            required
            value={refundReason}
            onChange={(e) => {
              setRefundReason(e.target.value);
              setRefundModalError(null);
            }}
            placeholder={tr(
              'e.g., Duplicate payment adjustment or fee concession credit',
              'उदा., डुप्लिकेट भुगतान समायोजन या शुल्क छूट क्रेडिट'
            )}
          />
          {refundModalError && (
            <p role="alert" className="text-xs font-semibold text-destructive">
              {refundModalError}
            </p>
          )}
        </form>
      </VFDialog>
    </div>
  );
}
