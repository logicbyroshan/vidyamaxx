import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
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
  VFTabs,
} from '@vidyafloww/ui';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  IndianRupee,
  Plus,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useGlobalStore } from '../../stores/globalStore';
import { useTranslation } from '../../hooks/useTranslation';
import {
  FineStatus,
  FinesListResponse,
  LibraryFineRecord,
  LoanRecord,
  extractApiError,
  formatInr,
  localIsoDate,
} from './types';

type FineFilter = 'all' | FineStatus;

export function FinesView() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);

  if (!membership?.school_id) return null;

  const tenantKey = [membership.id, membership.school_id, branch].join('/');
  return (
    <FinesContent
      key={tenantKey}
      membershipId={membership.id}
      schoolId={membership.school_id}
      branchId={branch}
    />
  );
}

function FinesContent({
  membershipId,
  schoolId,
  branchId,
}: {
  membershipId: string;
  schoolId: string;
  branchId: string | null;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const locale = hi ? 'hi-IN' : 'en-IN';
  const cache = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<FineFilter>('all');
  const [showAssessForm, setShowAssessForm] = useState(false);
  const [selectedLoanId, setSelectedLoanId] = useState('');
  const [dailyRate, setDailyRate] = useState('5.00');
  const [assessNotes, setAssessNotes] = useState('');

  // Inline settlement state (Collect Payment or Waive)
  const [activeAction, setActiveAction] = useState<{
    fineId: string;
    type: 'pay' | 'waive';
  } | null>(null);
  const [receiptRef, setReceiptRef] = useState('');
  const [waiverReason, setWaiverReason] = useState('');
  const [actionNotes, setActionNotes] = useState('');
  const [actionValidationError, setActionValidationError] = useState<string | null>(null);
  const [confirmWaiveOpen, setConfirmWaiveOpen] = useState(false);

  const finesQueryKey = ['library-fines', membershipId, schoolId, branchId];
  const loansQueryKey = ['library-loans', membershipId, schoolId, branchId];

  const finesQuery = useQuery({
    queryKey: finesQueryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<FinesListResponse>('/api/v1/operations/library/fines/', { signal })).data,
  });

  const loansQuery = useQuery({
    queryKey: loansQueryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: LoanRecord[] }>('/api/v1/operations/library/loans/', { signal }))
        .data.results,
  });

  const invalidateAll = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: finesQueryKey }),
      cache.invalidateQueries({ queryKey: loansQueryKey }),
    ]);
  };

  const assessMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post('/api/v1/operations/library/fines/', {
        loan: selectedLoanId,
        daily_rate_inr: dailyRate,
        notes: assessNotes.trim(),
      });
    },
    onSuccess: async () => {
      setShowAssessForm(false);
      setSelectedLoanId('');
      setDailyRate('5.00');
      setAssessNotes('');
      await invalidateAll();
    },
  });

  const payMutation = useMutation({
    mutationFn: async (fineId: string) => {
      await apiClient.post(`/api/v1/operations/library/fines/${fineId}/pay/`, {
        receipt_reference: receiptRef.trim(),
        notes: actionNotes.trim(),
      });
    },
    onSuccess: async () => {
      setActiveAction(null);
      setReceiptRef('');
      setActionNotes('');
      setActionValidationError(null);
      await invalidateAll();
    },
  });

  const waiveMutation = useMutation({
    mutationFn: async (fineId: string) => {
      await apiClient.post(`/api/v1/operations/library/fines/${fineId}/waive/`, {
        waiver_reason: waiverReason.trim(),
        notes: actionNotes.trim(),
      });
    },
    onSuccess: async () => {
      setConfirmWaiveOpen(false);
      setActiveAction(null);
      setWaiverReason('');
      setActionNotes('');
      setActionValidationError(null);
      await invalidateAll();
    },
    onError: () => {
      setConfirmWaiveOpen(false);
    },
  });

  const today = localIsoDate(0);
  const allFines = finesQuery.data?.results ?? [];
  const summary = finesQuery.data?.summary;

  const assessableLoans = (loansQuery.data ?? []).filter((loan) => {
    if (loan.fine_status === 'paid' || loan.fine_status === 'waived') return false;
    const compareDate = loan.returned_at ? loan.returned_at.slice(0, 10) : today;
    return loan.due_date.slice(0, 10) < compareDate;
  });

  const query = search.trim().toLowerCase();
  const visibleFines = allFines.filter((fine) => {
    if (statusFilter !== 'all' && fine.status !== statusFilter) return false;
    if (!query) return true;
    return [
      fine.student_name,
      fine.admission_number,
      fine.book_title,
      fine.isbn_or_code,
      fine.receipt_reference,
      fine.waiver_reason,
    ].some((val) =>
      String(val ?? '')
        .toLowerCase()
        .includes(query),
    );
  });

  const counts = summary?.counts ?? {
    unpaid: allFines.filter((f) => f.status === 'unpaid').length,
    paid: allFines.filter((f) => f.status === 'paid').length,
    waived: allFines.filter((f) => f.status === 'waived').length,
    total: allFines.length,
  };

  const filterButtons: { id: FineFilter; label: string; count: number }[] = [
    { id: 'all', label: hi ? 'सभी' : 'All', count: counts.total },
    { id: 'unpaid', label: hi ? 'अवैतनिक' : 'Unpaid', count: counts.unpaid },
    { id: 'paid', label: hi ? 'भुगतान किया गया' : 'Paid', count: counts.paid },
    { id: 'waived', label: hi ? 'माफ किया गया' : 'Waived', count: counts.waived },
  ];

  const openAction = (fine: LibraryFineRecord, type: 'pay' | 'waive') => {
    payMutation.reset();
    waiveMutation.reset();
    setActionValidationError(null);
    setReceiptRef('');
    setWaiverReason('');
    setActionNotes(fine.notes || '');
    setActiveAction({ fineId: fine.id, type });
  };

  const statusBadge = (status: FineStatus) => {
    if (status === 'paid') return <VFBadge variant="success">{hi ? 'भुगतान पूर्ण' : 'Paid'}</VFBadge>;
    if (status === 'waived') return <VFBadge variant="warning">{hi ? 'माफ' : 'Waived'}</VFBadge>;
    return <VFBadge variant="danger">{hi ? 'अवैतनिक' : 'Unpaid'}</VFBadge>;
  };

  const activeFine = activeAction ? allFines.find((f) => f.id === activeAction.fineId) : null;

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex flex-1 flex-wrap items-center gap-2 min-w-0">
          <VFSearchBar
            size="sm"
            showShortcut={false}
            className="sm:w-64 lg:w-72"
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            aria-label={hi ? 'जुर्माना खोजें' : 'Search fines'}
            placeholder={
              hi
                ? 'छात्र, प्रवेश संख्या, पुस्तक या रसीद खोजें'
                : 'Search student, admission no., book, or receipt'
            }
          />
          <VFTabs
            variant="pills"
            activeTabId={statusFilter}
            onTabChange={(id) => setStatusFilter(id as FineFilter)}
            items={filterButtons.map((btn) => ({
              id: btn.id,
              label: `${btn.label} (${btn.count})`,
            }))}
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            disabled={finesQuery.isFetching}
            onClick={() => void finesQuery.refetch()}
            leftIcon={<RefreshCw size={14} />}
          >
            {hi ? 'रीफ़्रेश करें' : 'Refresh'}
          </VFButton>
          <VFButton
            size="sm"
            className="h-8 rounded-[4px] font-bold"
            leftIcon={<Plus size={14} />}
            onClick={() => {
              assessMutation.reset();
              setShowAssessForm(true);
            }}
          >
            {hi ? 'अतिदेय जुर्माना लगाएँ' : 'Assess overdue fine'}
          </VFButton>
        </div>
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <VFStatCard
            title={hi ? 'अवैतनिक जुर्माना' : 'Unpaid Fines'}
            value={formatInr(finesQuery.data?.total_unpaid_inr ?? '0.00', locale)}
            accentColor="rose"
            isLoading={finesQuery.isLoading}
            icon={<AlertCircle size={18} />}
          />
          <VFStatCard
            title={hi ? 'एकत्रित जुर्माना' : 'Collected Fines'}
            value={formatInr(finesQuery.data?.total_paid_inr ?? '0.00', locale)}
            accentColor="emerald"
            isLoading={finesQuery.isLoading}
            icon={<CheckCircle2 size={18} />}
          />
          <VFStatCard
            title={hi ? 'माफ किया गया जुर्माना' : 'Waived Fines'}
            value={formatInr(finesQuery.data?.total_waived_inr ?? '0.00', locale)}
            accentColor="amber"
            isLoading={finesQuery.isLoading}
            icon={<ShieldCheck size={18} />}
          />
        </div>

        {activeAction && activeFine && (
          <VFCard
            accentColor={activeAction.type === 'pay' ? 'emerald' : 'amber'}
            title={
              activeAction.type === 'pay'
                ? hi
                  ? `भुगतान एकत्र करें — ${activeFine.student_name}`
                  : `Collect Payment — ${activeFine.student_name}`
                : hi
                  ? `जुर्माना माफ करें — ${activeFine.student_name}`
                  : `Waive Fine — ${activeFine.student_name}`
            }
            description={`${activeFine.book_title} (${activeFine.isbn_or_code}) · ${
              activeFine.overdue_days
            } ${hi ? 'दिन' : 'day(s)'} · ${formatInr(activeFine.amount_inr, locale)}`}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setActionValidationError(null);
                if (activeAction.type === 'pay') {
                  payMutation.mutate(activeAction.fineId);
                } else {
                  if (!waiverReason.trim()) {
                    setActionValidationError(
                      hi ? 'माफी का कारण आवश्यक है।' : 'Waiver reason is required.',
                    );
                    return;
                  }
                  setConfirmWaiveOpen(true);
                }
              }}
            >
              <fieldset
                disabled={payMutation.isPending || waiveMutation.isPending}
                className="grid grid-cols-1 gap-3 md:grid-cols-2"
              >
                {activeAction.type === 'pay' ? (
                  <VFInput
                    label={hi ? 'रसीद संदर्भ संख्या (वैकल्पिक)' : 'Receipt reference (optional)'}
                    type="text"
                    maxLength={80}
                    placeholder={hi ? 'जैसे RCPT-LIB-2026-01' : 'e.g. RCPT-LIB-2026-01'}
                    value={receiptRef}
                    onChange={(e) => setReceiptRef(e.target.value)}
                  />
                ) : (
                  <VFInput
                    label={hi ? 'माफी का कारण' : 'Waiver reason'}
                    required
                    type="text"
                    maxLength={255}
                    placeholder={
                      hi
                        ? 'जैसे चिकित्सा अवकाश / प्रधानाचार्य अनुमोदन'
                        : 'e.g. Medical leave / Principal approval'
                    }
                    value={waiverReason}
                    onChange={(e) => setWaiverReason(e.target.value)}
                  />
                )}

                <VFInput
                  label={hi ? 'अतिरिक्त टिप्पणी' : 'Additional notes'}
                  type="text"
                  maxLength={255}
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                />

                <div className="col-span-full flex items-center justify-end gap-2">
                  {(actionValidationError || payMutation.isError || waiveMutation.isError) && (
                    <span role="alert" className="mr-auto text-xs font-medium text-destructive">
                      {actionValidationError ||
                        extractApiError(
                          payMutation.error || waiveMutation.error,
                          hi ? 'कार्रवाई असफल रही।' : 'Unable to update fine.',
                        )}
                    </span>
                  )}
                  <VFButton
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setActiveAction(null);
                      setActionValidationError(null);
                    }}
                  >
                    {hi ? 'रद्द करें' : 'Cancel'}
                  </VFButton>
                  <VFButton
                    type="submit"
                    size="sm"
                    variant={activeAction.type === 'pay' ? 'success' : 'warning'}
                    isLoading={payMutation.isPending || waiveMutation.isPending}
                  >
                    {activeAction.type === 'pay'
                      ? hi
                        ? 'भुगतान दर्ज करें'
                        : 'Confirm Payment'
                      : hi
                        ? 'जुर्माना माफ करें'
                        : 'Confirm Waiver'}
                  </VFButton>
                </div>
              </fieldset>
            </form>
          </VFCard>
        )}

        <VFCard bodyClassName="p-0">
          {finesQuery.isError ? (
            <p role="alert" className="p-4 text-sm text-destructive">
              {hi ? 'जुर्माना सूची लोड नहीं हो सकी।' : 'Unable to load library fines.'}
            </p>
          ) : finesQuery.isLoading ? (
            <VFLoadingTable className="border-0 rounded-none" rows={5} cols={7} />
          ) : !visibleFines.length ? (
            <div className="p-4">
              <VFEmptyState
                icon={<IndianRupee size={22} />}
                title={hi ? 'कोई जुर्माना प्रविष्टि नहीं' : 'No fine records found'}
                description={
                  hi
                    ? 'अतिदेय पुस्तकों की वापसी पर जुर्माना स्वतः दर्ज होता है या ऊपर से जोड़ा जा सकता है।'
                    : 'Fines are created automatically when overdue books are returned, or can be assessed above.'
                }
              />
            </div>
          ) : (
            <VFTable containerClassName="border-0 rounded-none">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{hi ? 'छात्र' : 'Student'}</VFTableHeaderCell>
                  <VFTableHeaderCell>{hi ? 'पुस्तक' : 'Book'}</VFTableHeaderCell>
                  <VFTableHeaderCell>{hi ? 'अतिदेय दिन' : 'Overdue days'}</VFTableHeaderCell>
                  <VFTableHeaderCell>{hi ? 'राशि (₹)' : 'Amount'}</VFTableHeaderCell>
                  <VFTableHeaderCell>{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                  <VFTableHeaderCell>{hi ? 'निपटान विवरण' : 'Settlement'}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{hi ? 'कार्रवाई' : 'Actions'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleFines.map((fine) => (
                  <VFTableRow key={fine.id}>
                    <VFTableCell className="font-medium">
                      <div>{fine.student_name}</div>
                      <div className="text-xs text-muted-foreground">{fine.admission_number}</div>
                    </VFTableCell>
                    <VFTableCell>
                      <div className="font-medium">{fine.book_title}</div>
                      <div className="text-xs text-muted-foreground">
                        {fine.isbn_or_code} · {hi ? 'देय' : 'Due'} {fine.due_date}
                      </div>
                    </VFTableCell>
                    <VFTableCell>
                      <div>{fine.overdue_days}</div>
                      <div className="text-xs text-muted-foreground">
                        @{formatInr(fine.daily_rate_inr, locale)}/{hi ? 'दिन' : 'day'}
                      </div>
                    </VFTableCell>
                    <VFTableCell className="font-bold text-foreground">
                      {formatInr(fine.amount_inr, locale)}
                    </VFTableCell>
                    <VFTableCell>{statusBadge(fine.status)}</VFTableCell>
                    <VFTableCell className="text-xs text-muted-foreground">
                      {fine.status === 'paid' && (
                        <div>
                          <span className="font-semibold text-foreground">{fine.receipt_reference}</span>
                          {fine.settled_at && <div>{fine.settled_at.slice(0, 10)}</div>}
                        </div>
                      )}
                      {fine.status === 'waived' && (
                        <div title={fine.waiver_reason} className="max-w-[200px] truncate">
                          {fine.waiver_reason}
                        </div>
                      )}
                      {fine.status === 'unpaid' && '—'}
                    </VFTableCell>
                    <VFTableCell align="right">
                      {fine.status === 'unpaid' && (
                        <div className="inline-flex items-center gap-1.5">
                          <VFButton
                            size="sm"
                            variant="outline"
                            leftIcon={<IndianRupee size={13} />}
                            onClick={() => openAction(fine, 'pay')}
                          >
                            {hi ? 'भुगतान लें' : 'Collect'}
                          </VFButton>
                          <VFButton
                            size="sm"
                            variant="outline"
                            leftIcon={<Ban size={13} />}
                            onClick={() => openAction(fine, 'waive')}
                          >
                            {hi ? 'माफ करें' : 'Waive'}
                          </VFButton>
                        </div>
                      )}
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      </div>

      <VFDrawer
        isOpen={showAssessForm}
        onClose={() => {
          if (!assessMutation.isPending) {
            assessMutation.reset();
            setShowAssessForm(false);
          }
        }}
        title={hi ? 'अतिदेय निर्गमन पर जुर्माना लगाएँ' : 'Assess fine on overdue loan'}
        description={
          hi
            ? 'अतिदेय सक्रिय या वापस किए गए निर्गमन का चयन करें। दैनिक दर के अनुसार जुर्माना स्वतः गणना होगा।'
            : 'Select an overdue active or returned loan. Fine amount is calculated automatically from overdue days.'
        }
        className="max-w-lg"
        bodyClassName="p-5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              size="sm"
              variant="outline"
              disabled={assessMutation.isPending}
              onClick={() => {
                assessMutation.reset();
                setShowAssessForm(false);
              }}
            >
              {hi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            <VFButton
              type="submit"
              form="assess-fine-form"
              size="sm"
              isLoading={assessMutation.isPending}
              disabled={!selectedLoanId}
            >
              {hi ? 'जुर्माना गणना करें' : 'Assess fine'}
            </VFButton>
          </div>
        }
      >
        <form
          id="assess-fine-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!assessMutation.isPending && selectedLoanId) {
              assessMutation.mutate();
            }
          }}
        >
          <fieldset disabled={assessMutation.isPending} className="grid grid-cols-1 gap-4">
            <VFSelect
              label={hi ? 'अतिदेय निर्गमन' : 'Overdue loan'}
              required
              placeholder={
                assessableLoans.length
                  ? hi
                    ? 'अतिदेय निर्गमन चुनें'
                    : 'Select an overdue loan'
                  : hi
                    ? 'कोई पात्र अतिदेय निर्गमन नहीं'
                    : 'No eligible overdue loans'
              }
              value={selectedLoanId}
              onChange={(e) => setSelectedLoanId(String(e.target.value))}
              options={assessableLoans.map((loan) => ({
                value: loan.id,
                label: `${loan.student_name} (${loan.admission_number}) — ${loan.title} · ${hi ? 'देय' : 'Due'} ${loan.due_date}`,
              }))}
            />

            <VFInput
              label={hi ? 'दैनिक दर (₹)' : 'Daily rate (INR)'}
              type="number"
              step="0.01"
              min="0.01"
              required
              value={dailyRate}
              onChange={(e) => setDailyRate(e.target.value)}
            />

            <VFInput
              label={hi ? 'टिप्पणी (वैकल्पिक)' : 'Notes (optional)'}
              type="text"
              maxLength={255}
              placeholder={hi ? 'विलंब शुल्क टिप्पणी' : 'Late fee note'}
              value={assessNotes}
              onChange={(e) => setAssessNotes(e.target.value)}
            />

            {assessMutation.isError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {extractApiError(
                  assessMutation.error,
                  hi ? 'जुर्माना दर्ज नहीं हो सका।' : 'Unable to assess fine.',
                )}
              </p>
            )}
          </fieldset>
        </form>
      </VFDrawer>

      <VFConfirmDialog
        isOpen={confirmWaiveOpen}
        onClose={() => {
          if (!waiveMutation.isPending) setConfirmWaiveOpen(false);
        }}
        title={hi ? 'जुर्माना माफ करने की पुष्टि करें?' : 'Confirm Fine Waiver?'}
        description={
          activeFine
            ? `${activeFine.student_name} (${activeFine.admission_number}) · ${activeFine.book_title} · ${formatInr(activeFine.amount_inr, locale)}`
            : ''
        }
        confirmLabel={hi ? 'जुर्माना माफ करें' : 'Confirm Waiver'}
        cancelLabel={hi ? 'वापस' : 'Back'}
        variant="warning"
        isLoading={waiveMutation.isPending}
        onConfirm={() => {
          if (activeAction?.type === 'waive') {
            waiveMutation.mutate(activeAction.fineId);
          }
        }}
      />
    </VFPageContainer>
  );
}
