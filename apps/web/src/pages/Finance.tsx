import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  IndianRupee,
  Plus,
  Receipt as ReceiptIcon,
  RefreshCw,
} from 'lucide-react';
import { ApiError, apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFDrawer,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';

type Student = {
  id: string;
  admission_number: string;
  full_name: string;
  class_section_label: string;
};

type Receipt = {
  id: string;
  receipt_number: string;
  amount_inr: string;
  payment_mode: string;
  period_label: string;
  paid_at: string;
  status: 'ISSUED' | 'REVERSED' | string;
  reversal_reason: string;
};

type Row = {
  id: string;
  invoice_number: string;
  student_name: string;
  admission_number: string;
  class_section_label: string;
  payment_plan: string;
  gross_fee_inr: string;
  scholarship_relief_inr: string;
  net_assessed_fee_inr: string;
  paid_amount_inr: string;
  due_amount_inr: string;
  status: 'Cleared' | 'Pending' | 'Overdue' | string;
  receipts: Receipt[];
};

const base = '/api/v1/finance/';
const list = 'invoices/';
const style =
  'w-full h-9 border border-border bg-background rounded-[4px] px-3 text-sm font-normal';

export default function Finance() {
  const { lang } = useTranslation();
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);

  if (!membership?.school_id) {
    return (
      <VFPageContainer>
        <p className="text-sm text-muted-foreground">
          {lang === 'hi'
            ? 'शुल्क खाता देखने के लिए कृपया एक विद्यालय चुनें।'
            : 'Please select a school to view fees and payments.'}
        </p>
      </VFPageContainer>
    );
  }

  return (
    <Ledger
      key={JSON.stringify([
        membership.tenant_id,
        membership.school_id,
        membership.id,
        branch,
      ])}
    />
  );
}

function Ledger() {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const queryClient = useQueryClient();
  const scope = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const key = [base, scope?.tenant_id, scope?.school_id, scope?.id, branch];

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [search, filter] = useState('');
  const [reversingId, setReversingId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    title: string;
    description: string;
    confirmText: string;
    variant: 'primary' | 'danger';
    run: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      queryClient.removeQueries({ queryKey: [base] });
    };
  }, [queryClient]);

  const rows = useQuery({
    queryKey: key,
    gcTime: 0,
    enabled: Boolean(scope?.school_id),
    queryFn: async ({ signal }) =>
      extractApiList<Row>(await apiClient.get(base + list, { signal })),
  });
  const current = rows.data?.find((r) => r.id === selectedId);

  const write = useMutation({
    retry: false,
    mutationFn: async ({
      form,
      path,
    }: {
      form: HTMLFormElement;
      path: string;
    }) => {
      const fields = Object.fromEntries(new FormData(form)) as Record<
        string,
        string
      >;

      if (path === list) {
        const admission = (fields.admission_number ?? '').trim();
        const candidates = extractApiList<Student>(
          await apiClient.get('/api/v1/students/', {
            params: { search: admission },
          }),
        ).filter((s) => s.admission_number.trim() === admission);
        const student = candidates[0];
        if (!student || candidates.length !== 1) {
          throw new Error(
            t(
              `Student not found for admission number "${admission}".`,
              `प्रवेश संख्या "${admission}" के लिए विद्यार्थी नहीं मिला।`,
            ),
          );
        }

        const gross = Number(fields.gross_fee_inr);
        const relief = Number(fields.scholarship_relief_inr || '0');
        if (!Number.isFinite(gross) || gross <= 0) {
          throw new Error(
            t(
              'Gross fee must be greater than zero.',
              'कुल शुल्क शून्य से अधिक होना चाहिए।',
            ),
          );
        }
        if (!Number.isFinite(relief) || relief < 0 || relief > gross) {
          throw new Error(
            t(
              'Scholarship relief cannot exceed gross fee.',
              'छात्रवृत्ति छूट कुल शुल्क से अधिक नहीं हो सकती।',
            ),
          );
        }

        const netAssessed = (gross - relief).toFixed(2);
        const classLabel = student.class_section_label || '10-A';

        setPendingAction({
          title: t('Create Fee Invoice?', 'बिल बनाने की पुष्टि करें?'),
          description: [student.full_name, admission, classLabel, `₹${netAssessed}`].join(' · '),
          confirmText: t('Create Invoice', 'बिल बनाएँ'),
          variant: 'primary',
          run: async () => {
            await apiClient.post(base + list, {
              invoice_number: fields.invoice_number.trim(),
              student: student.id,
              admission_number: admission,
              student_name: student.full_name,
              class_section_label: classLabel,
              payment_plan: fields.payment_plan || 'Monthly Installments',
              gross_fee_inr: gross.toFixed(2),
              scholarship_relief_inr: relief.toFixed(2),
              net_assessed_fee_inr: netAssessed,
              paid_amount_inr: '0.00',
              due_amount_inr: netAssessed,
              status: Number(netAssessed) <= 0 ? 'Cleared' : 'Pending',
            });
            form.reset();
            await queryClient.invalidateQueries({ queryKey: key });
            setIsCreateOpen(false);
            setSavedNotice(t('Invoice created.', 'बिल बनाया गया।'));
          },
        });
        return false;
      } else if (path === 'collect/') {
        if (!current) {
          throw new Error(t('Select an invoice first.', 'पहले एक बिल चुनें।'));
        }
        const amount = Number(fields.amount_inr);
        const due = Number(current.due_amount_inr);
        if (!Number.isFinite(amount) || amount <= 0 || amount > due) {
          throw new Error(
            t(
              `Payment amount must be between ₹0.01 and ₹${current.due_amount_inr}.`,
              `भुगतान राशि ₹0.01 और ₹${current.due_amount_inr} के बीच होनी चाहिए।`,
            ),
          );
        }
        const receiptNo = fields.receipt_number.trim();
        setPendingAction({
          title: t('Record Payment?', 'भुगतान दर्ज करें?'),
          description: [current.student_name, current.invoice_number, receiptNo, `₹${amount.toFixed(2)}`].join(' · '),
          confirmText: t('Record Payment', 'भुगतान दर्ज करें'),
          variant: 'primary',
          run: async () => {
            await apiClient.post(base + 'collect/', {
              invoice_id: current.id,
              receipt_number: receiptNo,
              amount_inr: amount.toFixed(2),
              payment_mode: fields.payment_mode || 'UPI / QR Code',
              period_label: (fields.period_label || '').trim() || 'Installment Payment',
              idempotency_key: `payment:${current.id}:${receiptNo}`,
            });
            form.reset();
            await queryClient.invalidateQueries({ queryKey: key });
            setSavedNotice(t('Payment recorded.', 'भुगतान दर्ज किया गया।'));
          },
        });
        return false;
      } else if (path.startsWith('receipts/') && path.endsWith('/reverse/')) {
        const reason = (fields.reason ?? '').trim();
        if (!reason) {
          throw new Error(
            t(
              'A reversal reason is required.',
              'रसीद वापस करने का कारण आवश्यक है।',
            ),
          );
        }
        setPendingAction({
          title: t('Reverse Receipt?', 'क्या यह रसीद वापस (रिवर्स) करें?'),
          description: [current?.invoice_number ?? '', reason].filter(Boolean).join(' · '),
          confirmText: t('Reverse Receipt', 'रसीद वापस करें'),
          variant: 'danger',
          run: async () => {
            await apiClient.post(base + path, { reason });
            setReversingId(null);
            form.reset();
            await queryClient.invalidateQueries({ queryKey: key });
            setSavedNotice(t('Receipt reversed.', 'रसीद वापस की गई।'));
          },
        });
        return false;
      }

      form.reset();
      return true;
    },
    onSuccess: async (saved) => {
      if (saved) await rows.refetch();
    },
  });

  const field = (
    name: string,
    label: string,
    type = 'text',
    options?: {
      max?: string;
      min?: number;
      required?: boolean;
      defaultValue?: string;
    },
  ) => (
    <label className="block text-xs font-semibold space-y-1">
      {label}
      <input
        required={options?.required ?? true}
        className={style}
        name={name}
        type={type}
        max={options?.max}
        min={
          type === 'number'
            ? (options?.min ??
              (name === 'gross_fee_inr' || name === 'amount_inr' ? 0.01 : 0))
            : undefined
        }
        step={type === 'number' ? 0.01 : undefined}
        defaultValue={options?.defaultValue}
      />
    </label>
  );

  const formatError = (err: unknown): string => {
    const fallback = t(
      'Could not save. Check the values and your permissions.',
      'सहेजा नहीं गया। विवरण और अनुमतियाँ जाँचें।',
    );
    if (err instanceof ApiError) {
      const fieldMsgs = err.errors
        ? Object.entries(err.errors)
            .flatMap(([k, v]) => {
              const msgs = Array.isArray(v) ? v : [String(v)];
              return msgs
                .filter(Boolean)
                .map((m) => (k === 'non_field_errors' ? m : `${k}: ${m}`));
            })
            .join(' · ')
        : '';
      const baseMsg =
        err.message && err.message !== 'An API error occurred.' ? err.message : '';
      if (baseMsg && fieldMsgs) return `${baseMsg} (${fieldMsgs})`;
      if (fieldMsgs) return fieldMsgs;
      if (baseMsg) return baseMsg;
    } else if (err instanceof Error && err.message) {
      return err.message;
    }
    return fallback;
  };

  const activeError = confirmError ?? (write.isError ? formatError(write.error) : null);

  const save = (path: string) => (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!write.isPending && !confirmBusy) {
      setConfirmError(null);
      setSavedNotice(null);
      write.mutate({ path, form: event.currentTarget });
    }
  };

  const statusLabel = (status: string) => {
    if (status === 'Cleared') return t('Cleared', 'चुकता');
    if (status === 'Overdue') return t('Overdue', 'अतिदेय');
    if (status === 'Pending') return t('Pending', 'बकाया');
    if (status === 'ISSUED') return t('Issued', 'जारी');
    if (status === 'REVERSED') return t('Reversed', 'वापस (रिवर्स)');
    return status;
  };

  const statusTone = (status: string) => {
    if (status === 'Cleared' || status === 'ISSUED') return 'success';
    if (status === 'Overdue' || status === 'REVERSED') return 'danger';
    return 'warning';
  };

  const visible = rows.data?.filter((row) =>
    [
      row.student_name,
      row.invoice_number,
      row.admission_number,
      row.class_section_label,
    ]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <VFSearchBar
          size="sm"
          value={search}
          onChange={filter}
          onSearch={filter}
          placeholder={t(
            'Search by invoice, student, admission number or class',
            'बिल, विद्यार्थी, प्रवेश संख्या या कक्षा से खोजें',
          )}
          showShortcut={false}
          className="w-full sm:w-80"
        />
        <div className="flex items-center gap-2 shrink-0">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            isLoading={rows.isFetching}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => rows.refetch()}
          >
            {t('Refresh', 'रीफ़्रेश')}
          </VFButton>
          <VFButton
            variant="primary"
            size="sm"
            className="h-8 rounded-[4px] font-bold"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => {
              write.reset();
              setConfirmError(null);
              setSavedNotice(null);
              setIsCreateOpen(true);
            }}
          >
            {t('New Invoice', 'नया बिल')}
          </VFButton>
        </div>
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
        {/* Finance KPI Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <VFStatCard
            title={t('Total Assessed', 'कुल देय शुल्क')}
            value={`₹${(rows.data ?? []).reduce((a, r) => a + Number(r.net_assessed_fee_inr || 0), 0).toLocaleString('en-IN')}`}
            icon={<IndianRupee className="h-4 w-4" />}
            accentColor="blue"
            isLoading={rows.isLoading}
          />
          <VFStatCard
            title={t('Collected', 'एकत्रित शुल्क')}
            value={`₹${(rows.data ?? []).reduce((a, r) => a + Number(r.paid_amount_inr || 0), 0).toLocaleString('en-IN')}`}
            icon={<CheckCircle2 className="h-4 w-4" />}
            accentColor="emerald"
            isLoading={rows.isLoading}
          />
          <VFStatCard
            title={t('Outstanding Due', 'बकाया राशि')}
            value={`₹${(rows.data ?? []).reduce((a, r) => a + Number(r.due_amount_inr || 0), 0).toLocaleString('en-IN')}`}
            icon={<Clock className="h-4 w-4" />}
            accentColor="amber"
            isLoading={rows.isLoading}
          />
          <VFStatCard
            title={t('Cleared Invoices', 'चुकता बिल')}
            value={`${(rows.data ?? []).filter((r) => r.status === 'Cleared').length} / ${(rows.data ?? []).length}`}
            icon={<ReceiptIcon className="h-4 w-4" />}
            accentColor="purple"
            isLoading={rows.isLoading}
          />
        </div>

        {!isCreateOpen && !current && activeError && (
          <p
            role="alert"
            className="text-xs font-medium text-destructive bg-rose-50 border border-rose-200 rounded-[4px] px-3 py-2"
          >
            {activeError}
          </p>
        )}
        {!current && savedNotice && !activeError && (
          <p
            role="status"
            className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-[4px] px-3 py-2"
          >
            {savedNotice}
          </p>
        )}

        <VFCard bodyClassName="p-3 space-y-3">
          {rows.isError ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p role="alert" className="text-sm text-destructive">
                {t('Could not load fee invoices.', 'शुल्क बिल लोड नहीं हो सके।')}
              </p>
              <VFButton size="sm" variant="outline" className="rounded-[4px]" onClick={() => rows.refetch()}>
                {t('Retry', 'पुनः प्रयास')}
              </VFButton>
            </div>
          ) : rows.isPending ? (
            <p className="text-sm text-muted-foreground">{t('Loading…', 'लोड हो रहा है…')}</p>
          ) : !visible?.length ? (
            <p className="text-sm text-muted-foreground">{t('No records', 'कोई रिकॉर्ड नहीं')}</p>
          ) : (
            <VFTable>
              <VFTableHead className="static">
                <VFTableRow>
                  {[
                    t('Invoice', 'बिल'),
                    t('Student', 'विद्यार्थी'),
                    t('Net (₹)', 'शुद्ध (₹)'),
                    t('Paid (₹)', 'भुगतान (₹)'),
                    t('Due (₹)', 'बकाया (₹)'),
                    t('Status', 'स्थिति'),
                    t('Details', 'विवरण'),
                  ].map((label) => (
                    <VFTableHeaderCell sticky={false} key={label}>{label}</VFTableHeaderCell>
                  ))}
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visible.map((r) => (
                  <VFTableRow key={r.id}>
                    <VFTableCell>{r.invoice_number}</VFTableCell>
                    <VFTableCell>
                      {r.student_name} · {r.admission_number}
                      {r.class_section_label ? ` (${r.class_section_label})` : ''}
                    </VFTableCell>
                    <VFTableCell>{r.net_assessed_fee_inr}</VFTableCell>
                    <VFTableCell>{r.paid_amount_inr}</VFTableCell>
                    <VFTableCell>{r.due_amount_inr}</VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={statusTone(r.status)}>
                        {statusLabel(r.status)}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell>
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="rounded-[4px]"
                        disabled={write.isPending || confirmBusy}
                        onClick={() => {
                          write.reset();
                          setConfirmError(null);
                          setSavedNotice(null);
                          setReversingId(null);
                          setSelectedId(r.id);
                        }}
                      >
                        {t('Open', 'खोलें')}
                      </VFButton>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      </div>

      <VFDrawer
        isOpen={isCreateOpen}
        onClose={() => {
          if (!confirmBusy) {
            setIsCreateOpen(false);
            write.reset();
            setConfirmError(null);
          }
        }}
        title={t('New Invoice', 'नया बिल')}
        description={t(
          'Create a fee invoice for an enrolled student.',
          'नामांकित विद्यार्थी के लिए शुल्क बिल बनाएँ।',
        )}
        className="max-w-lg"
        bodyClassName="p-4 sm:p-5 space-y-4"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              disabled={write.isPending || confirmBusy}
              onClick={() => {
                setIsCreateOpen(false);
                write.reset();
                setConfirmError(null);
              }}
            >
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="submit"
              form="finance-create-invoice-form"
              variant="primary"
              size="sm"
              className="rounded-[4px] font-bold"
              isLoading={write.isPending}
              disabled={write.isPending || confirmBusy}
            >
              {t('Save', 'सहेजें')}
            </VFButton>
          </div>
        }
      >
        <form
          id="finance-create-invoice-form"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
          onSubmit={save(list)}
        >
          {field('admission_number', t('Admission number', 'प्रवेश संख्या'))}
          {field('invoice_number', t('Invoice number', 'बिल संख्या'))}
          {field('gross_fee_inr', t('Gross fee (₹)', 'कुल शुल्क (₹)'), 'number')}
          {field(
            'scholarship_relief_inr',
            t('Scholarship relief (₹)', 'छात्रवृत्ति छूट (₹)'),
            'number',
            { required: false, defaultValue: '0.00', min: 0 },
          )}
          <div className="text-xs font-semibold space-y-1 sm:col-span-2">
            <span className="block">{t('Payment plan', 'भुगतान योजना')}</span>
            <VFSelect
              name="payment_plan"
              size="sm"
              defaultValue="Monthly Installments"
              options={[
                { label: t('Monthly Installments', 'मासिक किस्तें'), value: 'Monthly Installments' },
                { label: t('Quarterly', 'त्रैमासिक'), value: 'Quarterly' },
                { label: t('Term-wise', 'सत्रवार'), value: 'Term-wise' },
                { label: t('Annual', 'वार्षिक'), value: 'Annual' },
              ]}
            />
          </div>
        </form>
        {activeError && (
          <p
            role="alert"
            className="text-xs font-medium text-destructive bg-rose-50 border border-rose-200 rounded-[4px] px-3 py-2"
          >
            {activeError}
          </p>
        )}
      </VFDrawer>

      <VFDrawer
        isOpen={Boolean(current)}
        onClose={() => {
          if (!confirmBusy) {
            setSelectedId(null);
            setReversingId(null);
            write.reset();
            setConfirmError(null);
          }
        }}
        title={current ? `${current.invoice_number} · ${current.student_name}` : ''}
        description={
          current
            ? [
                current.admission_number,
                current.class_section_label,
                current.payment_plan,
              ]
                .filter(Boolean)
                .join(' · ')
            : undefined
        }
        headerActions={
          current ? (
            <VFBadge variant={statusTone(current.status)}>
              {statusLabel(current.status)}
            </VFBadge>
          ) : undefined
        }
        className="max-w-2xl"
        bodyClassName="p-4 sm:p-5 space-y-4"
        footerActions={
          <div className="flex items-center justify-end w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              disabled={confirmBusy}
              onClick={() => {
                setSelectedId(null);
                setReversingId(null);
                write.reset();
                setConfirmError(null);
              }}
            >
              {t('Close', 'बंद करें')}
            </VFButton>
          </div>
        }
      >
        {current && (
          <div key={current.id} className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-[4px] border border-border bg-muted/30 p-3">
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground">
                  {t('Gross', 'कुल')}
                </p>
                <p className="text-sm font-bold text-foreground">
                  ₹{current.gross_fee_inr}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground">
                  {t('Relief', 'छूट')}
                </p>
                <p className="text-sm font-bold text-foreground">
                  ₹{current.scholarship_relief_inr}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground">
                  {t('Net', 'शुद्ध')}
                </p>
                <p className="text-sm font-bold text-foreground">
                  ₹{current.net_assessed_fee_inr}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground">
                  {t('Due', 'बकाया')}
                </p>
                <p className="text-sm font-bold text-foreground">
                  ₹{current.due_amount_inr}
                </p>
              </div>
            </div>

            {activeError && (
              <p
                role="alert"
                className="text-xs font-medium text-destructive bg-rose-50 border border-rose-200 rounded-[4px] px-3 py-2"
              >
                {activeError}
              </p>
            )}
            {savedNotice && !activeError && (
              <p
                role="status"
                className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-[4px] px-3 py-2"
              >
                {savedNotice}
              </p>
            )}

            <div className="space-y-2">
              <h3 className="text-sm font-semibold">
                {t('Receipts', 'रसीदें')}
              </h3>
              {current.receipts.length > 0 ? (
                <div className="space-y-2">
                  {current.receipts.map((r) => (
                    <div
                      key={r.id ?? r.receipt_number}
                      className="border border-border rounded-[4px] p-3 text-sm space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span>
                          {r.receipt_number} · ₹{r.amount_inr} · {r.payment_mode}
                          {r.period_label ? ` · ${r.period_label}` : ''}
                        </span>
                        <div className="flex items-center gap-2">
                          <VFBadge variant={statusTone(r.status)}>
                            {statusLabel(r.status)}
                          </VFBadge>
                          {r.status === 'ISSUED' && r.id && (
                            <VFButton
                              size="sm"
                              variant="outline"
                              className="rounded-[4px]"
                              disabled={write.isPending || confirmBusy}
                              onClick={() => {
                                write.reset();
                                setConfirmError(null);
                                setSavedNotice(null);
                                setReversingId(
                                  reversingId === r.id ? null : r.id,
                                );
                              }}
                            >
                              {t('Reverse', 'वापस करें')}
                            </VFButton>
                          )}
                        </div>
                      </div>
                      {r.status === 'REVERSED' && r.reversal_reason && (
                        <p className="text-xs text-muted-foreground">
                          {t('Reason', 'कारण')}: {r.reversal_reason}
                        </p>
                      )}
                      {reversingId === r.id && (
                        <form
                          className="flex flex-col sm:flex-row gap-2 sm:items-end pt-1"
                          onSubmit={save(`receipts/${r.id}/reverse/`)}
                        >
                          <label className="flex-1 text-xs font-semibold space-y-1">
                            {t('Reversal reason', 'वापसी का कारण')}
                            <input
                              required
                              name="reason"
                              maxLength={255}
                              className={style}
                              placeholder={t(
                                'e.g. Cheque/UPI dishonoured',
                                'जैसे: चेक/यूपीआई अस्वीकृत',
                              )}
                            />
                          </label>
                          <VFButton
                            type="submit"
                            size="sm"
                            variant="danger"
                            className="rounded-[4px] font-bold"
                            disabled={write.isPending || confirmBusy}
                          >
                            {t('Confirm reversal', 'वापसी की पुष्टि करें')}
                          </VFButton>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {t('No receipts recorded yet.', 'अभी तक कोई रसीद दर्ज नहीं है।')}
                </p>
              )}
            </div>

            {Number(current.due_amount_inr) > 0 && (
              <div className="border border-border rounded-[4px] p-3.5 space-y-3 bg-card">
                <h3 className="text-sm font-semibold">
                  {t('Record Payment', 'भुगतान दर्ज करें')}
                </h3>
                <form
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                  onSubmit={save('collect/')}
                >
                  {field('receipt_number', t('Receipt number', 'रसीद संख्या'))}
                  {field('amount_inr', t('Payment (₹)', 'भुगतान (₹)'), 'number', {
                    max: current.due_amount_inr,
                    min: 0.01,
                  })}
                  <div className="text-xs font-semibold space-y-1">
                    <span className="block">{t('Payment method', 'भुगतान विधि')}</span>
                    <VFSelect
                      name="payment_mode"
                      size="sm"
                      defaultValue="UPI / QR Code"
                      options={[
                        { label: t('UPI / QR Code', 'यूपीआई / क्यूआर कोड'), value: 'UPI / QR Code' },
                        { label: t('Cash', 'नकद'), value: 'Cash' },
                        { label: t('NEFT / Bank Transfer', 'एनईएफटी / बैंक ट्रांसफर'), value: 'NEFT / Bank Transfer' },
                        { label: t('Cheque / DD', 'चेक / डीडी'), value: 'Cheque / DD' },
                        { label: t('Card', 'कार्ड'), value: 'Card' },
                      ]}
                    />
                  </div>
                  {field('period_label', t('Period', 'अवधि'), 'text', {
                    required: false,
                    defaultValue: 'Installment Payment',
                  })}
                  <div className="sm:col-span-2 flex justify-end pt-1">
                    <VFButton
                      type="submit"
                      size="sm"
                      variant="primary"
                      className="rounded-[4px] font-bold"
                      isLoading={write.isPending}
                      disabled={write.isPending || confirmBusy}
                    >
                      {t('Save', 'सहेजें')}
                    </VFButton>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(pendingAction)}
        onClose={() => {
          if (!confirmBusy) setPendingAction(null);
        }}
        title={pendingAction?.title || ''}
        description={pendingAction?.description || ''}
        confirmLabel={pendingAction?.confirmText || t('Confirm', 'पुष्टि करें')}
        cancelLabel={t('Cancel', 'रद्द करें')}
        variant={pendingAction?.variant || 'primary'}
        isLoading={confirmBusy}
        onConfirm={async () => {
          if (!pendingAction) return;
          setConfirmError(null);
          setConfirmBusy(true);
          try {
            await pendingAction.run();
            setPendingAction(null);
          } catch (err) {
            setPendingAction(null);
            setConfirmError(formatError(err));
          } finally {
            setConfirmBusy(false);
          }
        }}
      />
    </VFPageContainer>
  );
}
