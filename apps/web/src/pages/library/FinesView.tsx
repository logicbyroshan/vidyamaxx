import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFLoadingTable,
  VFPageContainer,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableHead,
  VFTableRow,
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

const INPUT_CLASS =
  'w-full rounded-[4px] border border-border bg-background px-3 py-2 text-sm font-normal text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary';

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
      setActiveAction(null);
      setWaiverReason('');
      setActionNotes('');
      setActionValidationError(null);
      await invalidateAll();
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
    <VFPageContainer className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold text-foreground">
          {hi ? 'पुस्तकालय जुर्माना खाता' : 'Library fines ledger'}
        </h1>
        <VFButton
          variant="outline"
          size="sm"
          disabled={finesQuery.isFetching}
          onClick={() => void finesQuery.refetch()}
          leftIcon={<RefreshCw size={14} />}
        >
          {hi ? 'रीफ़्रेश करें' : 'Refresh'}
        </VFButton>
        <VFButton
          size="sm"
          leftIcon={<Plus size={14} />}
          disabled={showAssessForm}
          onClick={() => {
            assessMutation.reset();
            setShowAssessForm(true);
          }}
        >
          {hi ? 'अतिदेय जुर्माना लगाएँ' : 'Assess overdue fine'}
        </VFButton>
      </header>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <VFStatCard
          title={hi ? 'अवैतनिक जुर्माना' : 'Unpaid Fines'}
          value={formatInr(finesQuery.data?.total_unpaid_inr ?? '0.00', locale)}
          accentColor="rose"
          showTopBar
          isLoading={finesQuery.isLoading}
          icon={<AlertCircle size={18} />}
        />
        <VFStatCard
          title={hi ? 'एकत्रित जुर्माना' : 'Collected Fines'}
          value={formatInr(finesQuery.data?.total_paid_inr ?? '0.00', locale)}
          accentColor="emerald"
          showTopBar
          isLoading={finesQuery.isLoading}
          icon={<CheckCircle2 size={18} />}
        />
        <VFStatCard
          title={hi ? 'माफ किया गया जुर्माना' : 'Waived Fines'}
          value={formatInr(finesQuery.data?.total_waived_inr ?? '0.00', locale)}
          accentColor="amber"
          showTopBar
          isLoading={finesQuery.isLoading}
          icon={<ShieldCheck size={18} />}
        />
      </div>

      {showAssessForm && (
        <VFCard
          title={hi ? 'अतिदेय निर्गमन पर जुर्माना लगाएँ' : 'Assess fine on overdue loan'}
          description={
            hi
              ? 'अतिदेय सक्रिय या वापस किए गए निर्गमन का चयन करें। दैनिक दर के अनुसार जुर्माना स्वतः गणना होगा।'
              : 'Select an overdue active or returned loan. Fine amount is calculated automatically from overdue days.'
          }
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!assessMutation.isPending && selectedLoanId) {
                assessMutation.mutate();
              }
            }}
          >
            <fieldset disabled={assessMutation.isPending} className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <label className="grid gap-1 text-xs font-semibold md:col-span-6">
                <span>{hi ? 'अतिदेय निर्गमन' : 'Overdue loan'}</span>
                <select
                  className={INPUT_CLASS}
                  required
                  value={selectedLoanId}
                  onChange={(e) => setSelectedLoanId(e.target.value)}
                >
                  <option value="">
                    {assessableLoans.length
                      ? hi
                        ? 'अतिदेय निर्गमन चुनें'
                        : 'Select an overdue loan'
                      : hi
                        ? 'कोई पात्र अतिदेय निर्गमन नहीं'
                        : 'No eligible overdue loans'}
                  </option>
                  {assessableLoans.map((loan) => (
                    <option key={loan.id} value={loan.id}>
                      {loan.student_name} ({loan.admission_number}) — {loan.title} ·{' '}
                      {hi ? 'देय' : 'Due'} {loan.due_date}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold md:col-span-2">
                <span>{hi ? 'दैनिक दर (₹)' : 'Daily rate (INR)'}</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  className={INPUT_CLASS}
                  value={dailyRate}
                  onChange={(e) => setDailyRate(e.target.value)}
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold md:col-span-4">
                <span>{hi ? 'टिप्पणी (वैकल्पिक)' : 'Notes (optional)'}</span>
                <input
                  type="text"
                  maxLength={255}
                  className={INPUT_CLASS}
                  placeholder={hi ? 'विलंब शुल्क टिप्पणी' : 'Late fee note'}
                  value={assessNotes}
                  onChange={(e) => setAssessNotes(e.target.value)}
                />
              </label>

              <div className="col-span-full flex items-center justify-end gap-2">
                {assessMutation.isError && (
                  <span role="alert" className="mr-auto text-xs font-medium text-destructive">
                    {extractApiError(
                      assessMutation.error,
                      hi ? 'जुर्माना दर्ज नहीं हो सका।' : 'Unable to assess fine.',
                    )}
                  </span>
                )}
                <VFButton
                  type="button"
                  variant="outline"
                  onClick={() => {
                    assessMutation.reset();
                    setShowAssessForm(false);
                  }}
                >
                  {hi ? 'रद्द करें' : 'Cancel'}
                </VFButton>
                <VFButton
                  type="submit"
                  isLoading={assessMutation.isPending}
                  disabled={!selectedLoanId}
                >
                  {hi ? 'जुर्माना गणना करें' : 'Assess fine'}
                </VFButton>
              </div>
            </fieldset>
          </form>
        </VFCard>
      )}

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
                waiveMutation.mutate(activeAction.fineId);
              }
            }}
          >
            <fieldset
              disabled={payMutation.isPending || waiveMutation.isPending}
              className="grid grid-cols-1 gap-3 md:grid-cols-2"
            >
              {activeAction.type === 'pay' ? (
                <label className="grid gap-1 text-xs font-semibold">
                  <span>{hi ? 'रसीद संदर्भ संख्या (वैकल्पिक)' : 'Receipt reference (optional)'}</span>
                  <input
                    type="text"
                    maxLength={80}
                    className={INPUT_CLASS}
                    placeholder={hi ? 'जैसे RCPT-LIB-2026-01' : 'e.g. RCPT-LIB-2026-01'}
                    value={receiptRef}
                    onChange={(e) => setReceiptRef(e.target.value)}
                  />
                </label>
              ) : (
                <label className="grid gap-1 text-xs font-semibold">
                  <span>{hi ? 'माफी का कारण *' : 'Waiver reason *'}</span>
                  <input
                    type="text"
                    required
                    maxLength={255}
                    className={INPUT_CLASS}
                    placeholder={
                      hi
                        ? 'जैसे चिकित्सा अवकाश / प्रधानाचार्य अनुमोदन'
                        : 'e.g. Medical leave / Principal approval'
                    }
                    value={waiverReason}
                    onChange={(e) => setWaiverReason(e.target.value)}
                  />
                </label>
              )}

              <label className="grid gap-1 text-xs font-semibold">
                <span>{hi ? 'अतिरिक्त टिप्पणी' : 'Additional notes'}</span>
                <input
                  type="text"
                  maxLength={255}
                  className={INPUT_CLASS}
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                />
              </label>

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

      <VFCard>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <input
            type="search"
            className={`${INPUT_CLASS} max-w-sm`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={hi ? 'जुर्माना खोजें' : 'Search fines'}
            placeholder={
              hi
                ? 'छात्र, प्रवेश संख्या, पुस्तक या रसीद खोजें'
                : 'Search student, admission no., book, or receipt'
            }
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {filterButtons.map((btn) => (
              <VFButton
                key={btn.id}
                size="sm"
                variant={statusFilter === btn.id ? 'primary' : 'outline'}
                onClick={() => setStatusFilter(btn.id)}
              >
                {btn.label} ({btn.count})
              </VFButton>
            ))}
          </div>
        </div>

        {finesQuery.isError ? (
          <p role="alert" className="p-3 text-sm text-destructive">
            {hi ? 'जुर्माना सूची लोड नहीं हो सकी।' : 'Unable to load library fines.'}
          </p>
        ) : finesQuery.isLoading ? (
          <VFLoadingTable rows={5} cols={7} />
        ) : !visibleFines.length ? (
          <VFEmptyState
            icon={<IndianRupee size={22} />}
            title={hi ? 'कोई जुर्माना प्रविष्टि नहीं' : 'No fine records found'}
            description={
              hi
                ? 'अतिदेय पुस्तकों की वापसी पर जुर्माना स्वतः दर्ज होता है या ऊपर से जोड़ा जा सकता है।'
                : 'Fines are created automatically when overdue books are returned, or can be assessed above.'
            }
          />
        ) : (
          <VFTable>
            <VFTableHead>
              <tr>
                <th className="p-3">{hi ? 'छात्र' : 'Student'}</th>
                <th className="p-3">{hi ? 'पुस्तक' : 'Book'}</th>
                <th className="p-3">{hi ? 'अतिदेय दिन' : 'Overdue days'}</th>
                <th className="p-3">{hi ? 'राशि (₹)' : 'Amount'}</th>
                <th className="p-3">{hi ? 'स्थिति' : 'Status'}</th>
                <th className="p-3">{hi ? 'निपटान विवरण' : 'Settlement'}</th>
                <th className="p-3 text-right">{hi ? 'कार्रवाई' : 'Actions'}</th>
              </tr>
            </VFTableHead>
            <VFTableBody>
              {visibleFines.map((fine) => (
                <VFTableRow key={fine.id}>
                  <td className="p-3 font-medium">
                    <div>{fine.student_name}</div>
                    <div className="text-xs text-muted-foreground">{fine.admission_number}</div>
                  </td>
                  <td className="p-3">
                    <div className="font-medium">{fine.book_title}</div>
                    <div className="text-xs text-muted-foreground">
                      {fine.isbn_or_code} · {hi ? 'देय' : 'Due'} {fine.due_date}
                    </div>
                  </td>
                  <td className="p-3">
                    <div>{fine.overdue_days}</div>
                    <div className="text-xs text-muted-foreground">
                      @{formatInr(fine.daily_rate_inr, locale)}/{hi ? 'दिन' : 'day'}
                    </div>
                  </td>
                  <td className="p-3 font-bold text-foreground">
                    {formatInr(fine.amount_inr, locale)}
                  </td>
                  <td className="p-3">{statusBadge(fine.status)}</td>
                  <td className="p-3 text-xs text-muted-foreground">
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
                  </td>
                  <td className="p-2 text-right">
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
                  </td>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>
    </VFPageContainer>
  );
}
