import { type FormEvent, useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFDialog,
  VFDrawer,
  VFEmptyState,
  VFLoadingTable,
  VFPageToolbar,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  Lock,
  Plus,
  Unlock,
} from 'lucide-react';
import {
  ACCOUNTING_BASE_URL,
  ACCOUNTING_INPUT_CLASS,
  type AccountingPeriod,
  extractAccountingError,
  formatAccountingInr,
} from './types';

interface AccountingPeriodsTabProps {
  lang: string;
  periods: AccountingPeriod[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRefresh: () => void;
  onFeedback: (feedback: { kind: 'success' | 'error'; message: string } | null) => void;
  onOpenStatements: (periodId: string) => void;
}

export function AccountingPeriodsTab({
  lang,
  periods,
  isLoading,
  isError,
  error,
  onRefresh,
  onFeedback,
  onOpenStatements,
}: AccountingPeriodsTabProps) {
  const tr = (en: string, hi: string) => (lang === 'hi' ? hi : en);

  // Create period drawer & form state
  const [isCreateDrawerOpen, setIsCreateDrawerOpen] = useState(false);
  const [periodName, setPeriodName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Close period modal state
  const [closingPeriod, setClosingPeriod] = useState<AccountingPeriod | null>(null);
  const [closingNotes, setClosingNotes] = useState('');
  const [closeError, setCloseError] = useState<string | null>(null);

  // Reopen period modal state
  const [reopeningPeriod, setReopeningPeriod] = useState<AccountingPeriod | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [reopenError, setReopenError] = useState<string | null>(null);

  const stats = useMemo(() => {
    let openCount = 0;
    let closedCount = 0;
    for (const p of periods) {
      if (p.status === 'CLOSED') closedCount += 1;
      else openCount += 1;
    }
    return { total: periods.length, openCount, closedCount };
  }, [periods]);

  const createPeriodMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<AccountingPeriod>(`${ACCOUNTING_BASE_URL}periods/`, {
          name: periodName.trim(),
          start_date: startDate,
          end_date: endDate,
        })
      ).data,
    onSuccess: (created) => {
      setPeriodName('');
      setStartDate('');
      setEndDate('');
      setFormError(null);
      setIsCreateDrawerOpen(false);
      onFeedback({
        kind: 'success',
        message: tr(
          `Accounting period "${created.name}" (${created.start_date} to ${created.end_date}) created.`,
          `लेखांकन अवधि "${created.name}" (${created.start_date} से ${created.end_date}) बनाई गई।`,
        ),
      });
      onRefresh();
    },
    onError: (err) => {
      const msg = extractAccountingError(
        err,
        tr('Unable to create accounting period.', 'लेखांकन अवधि बनाने में त्रुटि हुई।'),
      );
      setFormError(msg);
      onFeedback({ kind: 'error', message: msg });
    },
  });

  const closePeriodMutation = useMutation({
    mutationFn: async ({ id, notes }: { id: string; notes: string }) =>
      (
        await apiClient.post<AccountingPeriod>(`${ACCOUNTING_BASE_URL}periods/${id}/close/`, {
          closing_notes: notes.trim(),
        })
      ).data,
    onSuccess: (closed) => {
      setClosingPeriod(null);
      setClosingNotes('');
      setCloseError(null);
      onFeedback({
        kind: 'success',
        message: tr(
          `Accounting period "${closed.name}" closed and locked. Postings within this range are now frozen.`,
          `लेखांकन अवधि "${closed.name}" बंद और लॉक कर दी गई है। इस अवधि में नई प्रविष्टियाँ अब प्रतिबंधित हैं।`,
        ),
      });
      onRefresh();
    },
    onError: (err) => {
      const msg = extractAccountingError(
        err,
        tr('Unable to close accounting period.', 'लेखांकन अवधि बंद करने में त्रुटि हुई।'),
      );
      setCloseError(msg);
    },
  });

  const reopenPeriodMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) =>
      (
        await apiClient.post<AccountingPeriod>(`${ACCOUNTING_BASE_URL}periods/${id}/reopen/`, {
          reason: reason.trim(),
        })
      ).data,
    onSuccess: (reopened) => {
      setReopeningPeriod(null);
      setReopenReason('');
      setReopenError(null);
      onFeedback({
        kind: 'success',
        message: tr(
          `Accounting period "${reopened.name}" reopened for adjustments.`,
          `लेखांकन अवधि "${reopened.name}" समायोजन के लिए पुनः खोली गई।`,
        ),
      });
      onRefresh();
    },
    onError: (err) => {
      const msg = extractAccountingError(
        err,
        tr('Unable to reopen accounting period.', 'लेखांकन अवधि पुनः खोलने में त्रुटि हुई।'),
      );
      setReopenError(msg);
    },
  });

  const handleCreateSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    onFeedback(null);

    if (!periodName.trim()) {
      setFormError(tr('Period name is required.', 'अवधि का नाम आवश्यक है।'));
      return;
    }
    if (!startDate || !endDate) {
      setFormError(
        tr('Both start date and end date are required.', 'आरंभ और समाप्ति दोनों तिथियाँ आवश्यक हैं।'),
      );
      return;
    }
    if (endDate < startDate) {
      setFormError(
        tr(
          'End date cannot be earlier than start date.',
          'समाप्ति तिथि आरंभ तिथि से पहले नहीं हो सकती।',
        ),
      );
      return;
    }
    createPeriodMutation.mutate();
  };

  return (
    <div className="space-y-4">
      <VFPageToolbar>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-bold text-foreground">
            {tr('Accounting Periods', 'लेखांकन अवधियाँ')}
          </h2>
          <span className="text-xs text-muted-foreground">
            ({periods.length} {tr('periods', 'अवधियाँ')})
          </span>
        </div>
        <VFButton
          type="button"
          variant="primary"
          size="sm"
          leftIcon={<Plus className="h-3.5 w-3.5" />}
          onClick={() => {
            setFormError(null);
            setIsCreateDrawerOpen(true);
          }}
        >
          {tr('Create Period', 'अवधि बनाएँ')}
        </VFButton>
      </VFPageToolbar>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <VFStatCard
          title={tr('Total Periods', 'कुल अवधियाँ')}
          value={stats.total}
          icon={<Calendar className="h-5 w-5" />}
          accentColor="blue"
          isLoading={isLoading}
        />
        <VFStatCard
          title={tr('Open Periods', 'खुली अवधियाँ')}
          value={stats.openCount}
          icon={<Unlock className="h-5 w-5" />}
          accentColor="emerald"
          isLoading={isLoading}
        />
        <VFStatCard
          title={tr('Closed Periods', 'बंद अवधियाँ')}
          value={stats.closedCount}
          icon={<Lock className="h-5 w-5" />}
          accentColor="amber"
          isLoading={isLoading}
        />
      </div>

      {/* Create Period Drawer */}
      <VFDrawer
        isOpen={isCreateDrawerOpen}
        onClose={() => {
          if (createPeriodMutation.isPending) return;
          setIsCreateDrawerOpen(false);
          setFormError(null);
        }}
        title={tr('Create Accounting Period', 'नई लेखांकन अवधि बनाएँ')}
        description={tr(
          'Define non-overlapping fiscal quarters or months. Closing a period freezes all journal postings and reversals inside its date range.',
          'गैर-ओवरलैपिंग वित्तीय तिमाही या माह निर्धारित करें। अवधि बंद करने पर उस अवधि की सभी जर्नल प्रविष्टियाँ और प्रति-प्रविष्टियाँ लॉक हो जाती हैं।',
        )}
        className="max-w-lg"
        bodyClassName="p-4 space-y-4"
        footerActions={
          <>
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              disabled={createPeriodMutation.isPending}
              onClick={() => {
                setIsCreateDrawerOpen(false);
                setFormError(null);
              }}
            >
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="submit"
              form="create-period-form"
              variant="primary"
              size="sm"
              isLoading={createPeriodMutation.isPending}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              {tr('Create Period', 'अवधि बनाएँ')}
            </VFButton>
          </>
        }
      >
        {formError && (
          <div
            role="alert"
            className="rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive flex items-center gap-2"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form
          id="create-period-form"
          className="space-y-4"
          onSubmit={handleCreateSubmit}
          noValidate
        >
          <label className="grid gap-1 text-xs font-medium text-foreground">
            {tr('Period Name', 'अवधि का नाम')}
            <input
              type="text"
              required
              maxLength={120}
              placeholder={tr('e.g. FY 2026-27 Q1', 'उदा. वित्त वर्ष 2026-27 तिमाही 1')}
              value={periodName}
              onChange={(e) => {
                setPeriodName(e.target.value);
                if (formError) setFormError(null);
              }}
              className={ACCOUNTING_INPUT_CLASS}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-foreground">
            {tr('Start Date', 'आरंभ तिथि')}
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (formError) setFormError(null);
              }}
              className={ACCOUNTING_INPUT_CLASS}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-foreground">
            {tr('End Date', 'समाप्ति तिथि')}
            <input
              type="date"
              required
              min={startDate || undefined}
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                if (formError) setFormError(null);
              }}
              className={ACCOUNTING_INPUT_CLASS}
            />
          </label>
        </form>
      </VFDrawer>

      {/* Error State */}
      {isError && (
        <div
          role="alert"
          className="rounded-[4px] border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
        >
          {extractAccountingError(
            error,
            tr('Failed to load accounting periods.', 'लेखांकन अवधियाँ लोड करने में विफल।'),
          )}
        </div>
      )}

      {/* Periods Table */}
      <VFCard className="p-0 overflow-hidden">
        <div className="px-5 py-3 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground">
            {tr('Fiscal Close Periods', 'वित्तीय समापन अवधियाँ')}
          </h3>
          <span className="text-xs text-muted-foreground">
            {periods.length} {tr('periods', 'अवधियाँ')}
          </span>
        </div>

        {isLoading ? (
          <div className="p-4">
            <VFLoadingTable rows={4} cols={6} />
          </div>
        ) : periods.length === 0 ? (
          <div className="p-4">
            <VFEmptyState
              icon={<Calendar className="h-5 w-5" />}
              title={tr('No accounting periods configured', 'कोई लेखांकन अवधि कॉन्फ़िगर नहीं है')}
              description={tr(
                'Create your first accounting period above to enable period locking and period-scoped financial statements.',
                'अवधि लॉकिंग और वित्तीय विवरण तैयार करने के लिए ऊपर पहली लेखांकन अवधि बनाएँ।',
              )}
            />
          </div>
        ) : (
          <VFTable>
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell>{tr('Period', 'अवधि')}</VFTableHeaderCell>
                <VFTableHeaderCell>{tr('Date Range', 'तिथि सीमा')}</VFTableHeaderCell>
                <VFTableHeaderCell>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                <VFTableHeaderCell className="text-right">
                  {tr('Closing Debits / Credits', 'समापन डेबिट / क्रेडिट')}
                </VFTableHeaderCell>
                <VFTableHeaderCell className="text-right">
                  {tr('Closing Net Surplus', 'समापन शुद्ध अधिशेष')}
                </VFTableHeaderCell>
                <VFTableHeaderCell className="text-right">
                  {tr('Actions', 'कार्य')}
                </VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {periods.map((period) => {
                const isClosed = period.status === 'CLOSED';
                const surplusVal = Number(period.closing_net_surplus_inr || 0);
                return (
                  <VFTableRow key={period.id}>
                    <VFTableCell>
                      <div className="text-sm font-semibold text-foreground">{period.name}</div>
                      {isClosed && period.closing_notes && (
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {tr('Note:', 'टिप्पणी:')} {period.closing_notes}
                        </div>
                      )}
                      {isClosed && period.closed_by_name && (
                        <div className="text-[11px] text-muted-foreground">
                          {tr('Closed by', 'बंद करने वाले:')} {period.closed_by_name}
                        </div>
                      )}
                      {!isClosed && period.reopen_reason && (
                        <div className="text-xs text-amber-700 mt-0.5">
                          {tr('Reopened:', 'पुनः खोला गया:')} {period.reopen_reason}
                        </div>
                      )}
                    </VFTableCell>
                    <VFTableCell className="font-mono text-xs whitespace-nowrap">
                      {period.start_date} &rarr; {period.end_date}
                    </VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={isClosed ? 'warning' : 'success'}>
                        {isClosed ? (
                          <Lock className="h-3 w-3 mr-1" />
                        ) : (
                          <Unlock className="h-3 w-3 mr-1" />
                        )}
                        {isClosed ? tr('Closed', 'बंद') : tr('Open', 'खुला')}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell className="text-right font-mono text-xs">
                      {isClosed ? (
                        <div>
                          <div>
                            {tr('Dr:', 'डे.:')}{' '}
                            {formatAccountingInr(period.closing_total_debit_inr, lang)}
                          </div>
                          <div className="text-muted-foreground">
                            {tr('Cr:', 'क्रे.:')}{' '}
                            {formatAccountingInr(period.closing_total_credit_inr, lang)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </VFTableCell>
                    <VFTableCell className="text-right font-mono text-xs font-semibold">
                      {isClosed ? (
                        <span className={surplusVal >= 0 ? 'text-emerald-700' : 'text-destructive'}>
                          {formatAccountingInr(period.closing_net_surplus_inr, lang)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </VFTableCell>
                    <VFTableCell className="text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <VFButton
                          type="button"
                          variant="outline"
                          size="sm"
                          leftIcon={<BarChart3 className="h-3.5 w-3.5" />}
                          onClick={() => onOpenStatements(period.id)}
                          aria-label={tr(
                            `View financial statements for ${period.name}`,
                            `${period.name} के वित्तीय विवरण देखें`,
                          )}
                        >
                          {tr('Statements', 'विवरण')}
                        </VFButton>
                        {!isClosed ? (
                          <VFButton
                            type="button"
                            variant="warning"
                            size="sm"
                            leftIcon={<Lock className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setClosingPeriod(period);
                              setClosingNotes('');
                              setCloseError(null);
                            }}
                          >
                            {tr('Close Period', 'अवधि बंद करें')}
                          </VFButton>
                        ) : (
                          <VFButton
                            type="button"
                            variant="outline"
                            size="sm"
                            leftIcon={<Unlock className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setReopeningPeriod(period);
                              setReopenReason('');
                              setReopenError(null);
                            }}
                          >
                            {tr('Reopen Period', 'पुनः खोलें')}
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
      </VFCard>

      {/* Close Period Dialog */}
      <VFDialog
        isOpen={Boolean(closingPeriod)}
        onClose={() => {
          if (closePeriodMutation.isPending) return;
          setClosingPeriod(null);
          setCloseError(null);
        }}
        title={tr('Close Accounting Period', 'लेखांकन अवधि बंद करें')}
        description={
          closingPeriod
            ? tr(
                `Lock "${closingPeriod.name}" (${closingPeriod.start_date} to ${closingPeriod.end_date}) and freeze all journal entries in this date range.`,
                `"${closingPeriod.name}" (${closingPeriod.start_date} से ${closingPeriod.end_date}) को लॉक करें और इस अवधि की सभी प्रविष्टियाँ फ्रीज करें।`,
              )
            : undefined
        }
        footerActions={
          <>
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              disabled={closePeriodMutation.isPending}
              onClick={() => {
                setClosingPeriod(null);
                setCloseError(null);
              }}
            >
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="button"
              variant="warning"
              size="sm"
              leftIcon={<Lock className="h-3.5 w-3.5" />}
              isLoading={closePeriodMutation.isPending}
              onClick={() => {
                if (!closingPeriod) return;
                setCloseError(null);
                closePeriodMutation.mutate({
                  id: closingPeriod.id,
                  notes: closingNotes,
                });
              }}
            >
              {tr('Confirm Close', 'बंद करने की पुष्टि करें')}
            </VFButton>
          </>
        }
      >
        <div className="space-y-3">
          {closeError && (
            <div
              role="alert"
              className="rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {closeError}
            </div>
          )}
          <div className="rounded-[4px] border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            {tr(
              'Closing verifies that trial balance debits equal credits for this period, records a closing surplus snapshot, and blocks new postings or reversals inside the period.',
              'अवधि बंद करने से पहले तलपट के डेबिट और क्रेडिट का संतुलन जाँचा जाएगा, समापन अधिशेष सहेजा जाएगा, और इस अवधि में नई प्रविष्टियाँ या प्रति-प्रविष्टियाँ अवरुद्ध हो जाएँगी।',
            )}
          </div>
          <label className="grid gap-1 text-xs font-medium text-foreground">
            {tr('Closing Notes (Optional)', 'समापन टिप्पणी (वैकल्पिक)')}
            <input
              type="text"
              maxLength={255}
              value={closingNotes}
              onChange={(e) => setClosingNotes(e.target.value)}
              placeholder={tr(
                'e.g. Q1 audit review completed',
                'उदा. तिमाही 1 ऑडिट समीक्षा पूर्ण',
              )}
              className={ACCOUNTING_INPUT_CLASS}
            />
          </label>
        </div>
      </VFDialog>

      {/* Reopen Period Dialog */}
      <VFDialog
        isOpen={Boolean(reopeningPeriod)}
        onClose={() => {
          if (reopenPeriodMutation.isPending) return;
          setReopeningPeriod(null);
          setReopenError(null);
        }}
        title={tr('Reopen Closed Period', 'बंद अवधि पुनः खोलें')}
        description={
          reopeningPeriod
            ? tr(
                `Provide an audit reason to reopen "${reopeningPeriod.name}" (${reopeningPeriod.start_date} to ${reopeningPeriod.end_date}).`,
                `"${reopeningPeriod.name}" (${reopeningPeriod.start_date} से ${reopeningPeriod.end_date}) को पुनः खोलने के लिए ऑडिट कारण दर्ज करें।`,
              )
            : undefined
        }
        footerActions={
          <>
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              disabled={reopenPeriodMutation.isPending}
              onClick={() => {
                setReopeningPeriod(null);
                setReopenError(null);
              }}
            >
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="button"
              variant="primary"
              size="sm"
              leftIcon={<Unlock className="h-3.5 w-3.5" />}
              isLoading={reopenPeriodMutation.isPending}
              onClick={() => {
                if (!reopeningPeriod) return;
                if (!reopenReason.trim()) {
                  setReopenError(
                    tr(
                      'A reopen reason is required.',
                      'पुनः खोलने का कारण अनिवार्य है।',
                    ),
                  );
                  return;
                }
                setReopenError(null);
                reopenPeriodMutation.mutate({
                  id: reopeningPeriod.id,
                  reason: reopenReason,
                });
              }}
            >
              {tr('Confirm Reopen', 'पुनः खोलने की पुष्टि करें')}
            </VFButton>
          </>
        }
      >
        <div className="space-y-3">
          {reopenError && (
            <div
              role="alert"
              className="rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {reopenError}
            </div>
          )}
          <div className="rounded-[4px] border border-amber-300 bg-amber-50/70 p-3 text-xs text-amber-800">
            {tr(
              'Reopening lifts the posting lock for this period and records a finance audit warning event.',
              'पुनः खोलने से इस अवधि का प्रविष्टि लॉक हट जाएगा और वित्त ऑडिट चेतावनी दर्ज की जाएगी।',
            )}
          </div>
          <label className="grid gap-1 text-xs font-medium text-foreground">
            {tr('Reopen Reason (Required)', 'पुनः खोलने का कारण (अनिवार्य)')}
            <input
              type="text"
              required
              maxLength={255}
              value={reopenReason}
              onChange={(e) => {
                setReopenReason(e.target.value);
                if (reopenError) setReopenError(null);
              }}
              placeholder={tr(
                'e.g. Post auditor adjusting voucher',
                'उदा. ऑडिटर समायोजन वाउचर दर्ज करने हेतु',
              )}
              className={ACCOUNTING_INPUT_CLASS}
            />
          </label>
        </div>
      </VFDialog>
    </div>
  );
}
