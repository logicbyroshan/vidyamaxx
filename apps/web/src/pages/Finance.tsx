import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFPageContainer,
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

  const [selected, select] = useState('');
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
  const current = rows.data?.find((r) => r.id === selected);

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
    <label className="text-xs font-semibold space-y-1">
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

  const save = (path: string) => (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!write.isPending) write.mutate({ path, form: event.currentTarget });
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

  const layout = 'grid grid-cols-4 gap-3 items-end';
  const submit = (
    <VFButton type="submit" disabled={write.isPending}>
      {t('Save', 'सहेजें')}
    </VFButton>
  );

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
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-2">
        {/* Finance KPI Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <VFStatCard
            title={t('Total Assessed', 'कुल देय शुल्क')}
            value={`₹${(rows.data ?? []).reduce((a, r) => a + Number(r.net_assessed_fee_inr || 0), 0).toLocaleString('en-IN')}`}
            accentColor="blue"
            isLoading={rows.isLoading}
          />
          <VFStatCard
            title={t('Collected', 'एकत्रित शुल्क')}
            value={`₹${(rows.data ?? []).reduce((a, r) => a + Number(r.paid_amount_inr || 0), 0).toLocaleString('en-IN')}`}
            accentColor="emerald"
            isLoading={rows.isLoading}
          />
          <VFStatCard
            title={t('Outstanding Due', 'बकाया राशि')}
            value={`₹${(rows.data ?? []).reduce((a, r) => a + Number(r.due_amount_inr || 0), 0).toLocaleString('en-IN')}`}
            accentColor="amber"
            isLoading={rows.isLoading}
          />
          <VFStatCard
            title={t('Cleared Invoices', 'चुकता बिल')}
            value={`${(rows.data ?? []).filter((r) => r.status === 'Cleared').length} / ${(rows.data ?? []).length}`}
            accentColor="purple"
            isLoading={rows.isLoading}
          />
        </div>
        <VFCard className="p-4 space-y-3">
          <h2 className="font-semibold">{t('New invoice', 'नया बिल')}</h2>
          <form className={layout} onSubmit={save(list)}>
            {field('admission_number', t('Admission number', 'प्रवेश संख्या'))}
            {field('invoice_number', t('Invoice number', 'बिल संख्या'))}
            {field('gross_fee_inr', t('Gross fee (₹)', 'कुल शुल्क (₹)'), 'number')}
            {field(
              'scholarship_relief_inr',
              t('Scholarship relief (₹)', 'छात्रवृत्ति छूट (₹)'),
              'number',
              { required: false, defaultValue: '0.00', min: 0 },
            )}
            <div className="text-xs font-semibold space-y-1">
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
            {submit}
          </form>
        </VFCard>

        {write.isError && (
          <p role="alert" className="text-sm text-destructive">
            {write.error instanceof Error && write.error.message
              ? write.error.message
              : t(
                  'Could not save. Check the values and your permissions.',
                  'सहेजा नहीं गया। विवरण और अनुमतियाँ जाँचें।',
                )}
          </p>
        )}
        {!write.isError && write.data && (
          <p role="status" className="text-sm text-emerald-700">
            {t('Saved', 'सहेजा गया')}
          </p>
        )}

        <VFCard className="p-4 space-y-3">
          <input
            className={style}
            type="search"
            placeholder={t(
              'Search by invoice, student, admission number or class',
              'बिल, विद्यार्थी, प्रवेश संख्या या कक्षा से खोजें',
            )}
            value={search}
            onChange={(e) => filter(e.target.value)}
          />
          {rows.isError ? (
            <VFButton onClick={() => rows.refetch()}>
              {t('Retry', 'पुनः प्रयास')}
            </VFButton>
          ) : rows.isPending ? (
            <p className="text-sm">{t('Loading…', 'लोड हो रहा है…')}</p>
          ) : !visible?.length ? (
            <p className="text-sm">{t('No records', 'कोई रिकॉर्ड नहीं')}</p>
          ) : (
            <VFTable maxHeight={280}>
              <VFTableHead>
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
                    <VFTableHeaderCell key={label}>{label}</VFTableHeaderCell>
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
                        disabled={write.isPending}
                        onClick={() => {
                          write.reset();
                          setReversingId(null);
                          select(r.id);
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

        {current && (
          <VFCard key={current.id} className="space-y-4 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold">
                  {current.invoice_number} · {current.student_name} (
                  {current.admission_number})
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t('Gross', 'कुल')}: ₹{current.gross_fee_inr} ·{' '}
                  {t('Relief', 'छूट')}: ₹{current.scholarship_relief_inr} ·{' '}
                  {t('Net', 'शुद्ध')}: ₹{current.net_assessed_fee_inr} ·{' '}
                  {t('Due', 'बकाया')}: ₹{current.due_amount_inr}
                </p>
              </div>
              <VFBadge variant={statusTone(current.status)}>
                {statusLabel(current.status)}
              </VFBadge>
            </div>

            {current.receipts.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">
                  {t('Receipts', 'रसीदें')}
                </h3>
                {current.receipts.map((r) => (
                  <div
                    key={r.id ?? r.receipt_number}
                    className="border border-border rounded-[4px] p-2 text-sm space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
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
                            disabled={write.isPending}
                            onClick={() => {
                              write.reset();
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
                        className="flex gap-2 items-end"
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
                        <VFButton type="submit" disabled={write.isPending}>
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

            {Number(current.due_amount_inr) > 0 && (
              <form className={layout} onSubmit={save('collect/')}>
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
                {submit}
              </form>
            )}
          </VFCard>
        )}
      </div>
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
          setConfirmBusy(true);
          try {
            await pendingAction.run();
            setPendingAction(null);
          } finally {
            setConfirmBusy(false);
          }
        }}
      />
    </VFPageContainer>
  );
}
