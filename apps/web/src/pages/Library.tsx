import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFPageContainer,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableHead,
  VFTableRow,
  VFTabs,
} from '@vidyafloww/ui';
import { BookOpen, IndianRupee, ListOrdered, Plus, RefreshCw, Repeat, RotateCw } from 'lucide-react';
import CampusRegister from './CampusRegister';
import { BarcodeScannerPanel } from './library/BarcodeScannerPanel';
import { FinesView } from './library/FinesView';
import { BookRecord, LibraryFineRecord, LoanRecord, formatInr, localIsoDate } from './library/types';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';

type HoldStatus = 'waiting' | 'ready' | 'fulfilled' | 'cancelled';

interface HoldRecord {
  id: string;
  book: string;
  title: string;
  isbn_or_code: string;
  available_copies: number;
  admission_number: string;
  student_name: string;
  status: HoldStatus;
  queue_position: number | null;
  created_at: string;
  ready_at: string | null;
  fulfilled_at: string | null;
  cancelled_at: string | null;
}

type LoanFilter = 'all' | 'active' | 'overdue' | 'returned';
type HoldFilter = 'all' | HoldStatus;

const MAX_RENEWALS = 2;

function isOverdue(loan: LoanRecord, today: string): boolean {
  return !loan.returned_at && loan.due_date.slice(0, 10) < today;
}

export default function Library() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';

  return (
    <VFTabs
      variant="top-bar"
      panelClassName="p-0 sm:p-0"
      defaultTabId="catalogue"
      items={[
        {
          id: 'catalogue',
          label: hi ? 'पुस्तकालय सूची' : 'Library catalogue',
          icon: <BookOpen size={15} />,
          content: (
            <CampusRegister
              title={['Library catalogue', 'पुस्तकालय सूची']}
              path="library/books"
              limit={['available_copies', 'total_copies']}
              fields={[
                ['isbn_or_code', 'ISBN / code', 'आईएसबीएन / कोड', 50],
                ['title', 'Title', 'शीर्षक', 200],
                ['author', 'Author', 'लेखक', 150],
                ['category', 'Category', 'श्रेणी', 80],
                ['total_copies', 'Total copies', 'कुल प्रतियाँ', 5, 'number'],
                ['available_copies', 'Available', 'उपलब्ध', 5, 'number'],
              ]}
            />
          ),
        },
        {
          id: 'circulation',
          label: hi ? 'निर्गमन एवं वापसी' : 'Circulation',
          icon: <Repeat size={15} />,
          content: <CirculationView />,
        },
        {
          id: 'holds',
          label: hi ? 'प्रतीक्षा सूची' : 'Holds queue',
          icon: <ListOrdered size={15} />,
          content: <HoldsView />,
        },
        {
          id: 'fines',
          label: hi ? 'जुर्माना' : 'Fines',
          icon: <IndianRupee size={15} />,
          content: <FinesView />,
        },
      ]}
    />
  );
}

function CirculationView() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);

  if (!membership?.school_id) return null;

  const tenantKey = [membership.id, membership.school_id, branch].join('/');
  return <CirculationContent key={tenantKey} membershipId={membership.id} schoolId={membership.school_id} branchId={branch} />;
}

function CirculationContent({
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
  const [bookSearch, setBookSearch] = useState('');
  const [filter, setFilter] = useState<LoanFilter>('all');
  const [showIssueForm, setShowIssueForm] = useState(false);
  const [bookId, setBookId] = useState('');
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [dueDate, setDueDate] = useState(() => localIsoDate(14));
  const [lastReturnedFine, setLastReturnedFine] = useState<LibraryFineRecord | null>(null);

  const booksScope = [membershipId, schoolId, branchId, 'library/books'].join('/');
  const booksQueryKey = ['campus-register', booksScope];
  const loansQueryKey = ['library-loans', membershipId, schoolId, branchId];
  const holdsQueryKey = ['library-holds', membershipId, schoolId, branchId];
  const finesQueryKey = ['library-fines', membershipId, schoolId, branchId];

  const loans = useQuery({
    queryKey: loansQueryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: LoanRecord[] }>('/api/v1/operations/library/loans/', { signal })).data.results,
  });

  const books = useQuery({
    queryKey: booksQueryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: BookRecord[] }>('/api/v1/operations/library/books/', { signal })).data.results,
  });

  const invalidateAll = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: loansQueryKey }),
      cache.invalidateQueries({ queryKey: holdsQueryKey }),
      cache.invalidateQueries({ queryKey: finesQueryKey }),
      cache.invalidateQueries({ queryKey: ['campus-register'] }),
    ]);
  };

  const issueLoan = useMutation({
    mutationFn: async () => {
      await apiClient.post('/api/v1/operations/library/loans/', {
        book: bookId,
        admission_number: admissionNumber.trim(),
        due_date: dueDate,
      });
    },
    onSuccess: async () => {
      setShowIssueForm(false);
      setBookId('');
      setBookSearch('');
      setAdmissionNumber('');
      setDueDate(localIsoDate(14));
      await invalidateAll();
    },
  });

  const returnLoan = useMutation({
    mutationFn: async (loanId: string) => {
      const res = await apiClient.post<{ data: LoanRecord; fine?: LibraryFineRecord | null }>(
        `/api/v1/operations/library/loans/${loanId}/return/`,
        {},
      );
      return res.data;
    },
    onSuccess: async (payload) => {
      setLastReturnedFine(payload.fine ?? null);
      await invalidateAll();
    },
  });

  const renewLoan = useMutation({
    mutationFn: async (loanId: string) => {
      await apiClient.post(`/api/v1/operations/library/loans/${loanId}/renew/`, {});
    },
    onSuccess: invalidateAll,
  });

  const today = localIsoDate(0);
  const allLoans = loans.data ?? [];
  const overdueCount = allLoans.filter((loan) => isOverdue(loan, today)).length;
  const activeCount = allLoans.filter((loan) => !loan.returned_at).length;
  const returnedCount = allLoans.filter((loan) => Boolean(loan.returned_at)).length;

  const query = search.trim().toLowerCase();
  const visibleLoans = allLoans.filter((loan) => {
    const overdue = isOverdue(loan, today);
    if (filter === 'active' && loan.returned_at) return false;
    if (filter === 'overdue' && !overdue) return false;
    if (filter === 'returned' && !loan.returned_at) return false;
    if (!query) return true;
    return [loan.title, loan.isbn_or_code, loan.admission_number, loan.student_name, loan.issued_on, loan.due_date].some(
      (val) =>
        String(val ?? '')
          .toLowerCase()
          .includes(query),
    );
  });

  const bookFilter = bookSearch.trim().toLowerCase();
  const availableBooks = (books.data ?? []).filter((book) => {
    if (!bookFilter) return true;
    return (
      book.title.toLowerCase().includes(bookFilter) ||
      book.isbn_or_code.toLowerCase().includes(bookFilter)
    );
  });

  const inputClass =
    'w-full rounded-[4px] border border-border bg-background px-3 py-2 text-sm font-normal focus:outline-primary';

  const openIssueForm = () => {
    issueLoan.reset();
    setShowIssueForm(true);
  };

  const closeIssueForm = () => {
    issueLoan.reset();
    setBookSearch('');
    setShowIssueForm(false);
  };

  const filterButtons: { id: LoanFilter; label: string; count: number }[] = [
    { id: 'all', label: hi ? 'सभी' : 'All', count: allLoans.length },
    { id: 'active', label: hi ? 'जारी' : 'Active', count: activeCount },
    { id: 'overdue', label: hi ? 'अतिदेय' : 'Overdue', count: overdueCount },
    { id: 'returned', label: hi ? 'वापस' : 'Returned', count: returnedCount },
  ];

  return (
    <VFPageContainer className="overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <VFStatCard
          title={hi ? 'पुस्तक शीर्षक' : 'Catalog Titles'}
          value={(books.data ?? []).length}
          accentColor="blue"
          isLoading={books.isLoading}
        />
        <VFStatCard
          title={hi ? 'सक्रिय निर्गमन' : 'Active Loans'}
          value={activeCount}
          accentColor="amber"
          isLoading={loans.isLoading}
        />
        <VFStatCard
          title={hi ? 'अतिदेय' : 'Overdue'}
          value={overdueCount}
          accentColor="purple"
          isLoading={loans.isLoading}
        />
        <VFStatCard
          title={hi ? 'वापस प्राप्त' : 'Returned'}
          value={returnedCount}
          accentColor="emerald"
          isLoading={loans.isLoading}
        />
      </div>
      <div className="flex items-center justify-end gap-2">
        <VFButton
          variant="outline"
          size="sm"
          className="h-8 rounded-[4px]"
          disabled={loans.isFetching}
          onClick={() => void loans.refetch()}
          leftIcon={<RefreshCw size={14} />}
        >
          {hi ? 'रीफ़्रेश करें' : 'Refresh'}
        </VFButton>
        <VFButton
          size="sm"
          className="h-8 rounded-[4px] font-bold"
          leftIcon={<Plus size={14} />}
          disabled={showIssueForm || books.isLoading}
          onClick={openIssueForm}
        >
          {hi ? 'पुस्तक जारी करें' : 'Issue book'}
        </VFButton>
      </div>

      <BarcodeScannerPanel onCirculationChanged={invalidateAll} />

      {lastReturnedFine && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <span>
            {hi
              ? `अतिदेय वापसी पर जुर्माना दर्ज किया गया: ${lastReturnedFine.student_name} (${lastReturnedFine.admission_number}) — ${lastReturnedFine.overdue_days} दिन, ${formatInr(lastReturnedFine.amount_inr, locale)}`
              : `Overdue fine automatically assessed on return: ${lastReturnedFine.student_name} (${lastReturnedFine.admission_number}) — ${lastReturnedFine.overdue_days} day(s), ${formatInr(lastReturnedFine.amount_inr, locale)}`}
          </span>
          <VFButton size="sm" variant="outline" onClick={() => setLastReturnedFine(null)}>
            {hi ? 'बंद करें' : 'Dismiss'}
          </VFButton>
        </div>
      )}

      {showIssueForm && (
        <VFCard title={hi ? 'पुस्तक जारी करें' : 'Issue book'}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!issueLoan.isPending && bookId && admissionNumber.trim() && dueDate) {
                issueLoan.mutate();
              }
            }}
          >
            <fieldset disabled={issueLoan.isPending} className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <label className="grid gap-1 text-sm font-semibold">
                {hi ? 'शीर्षक / बारकोड खोजें' : 'Filter by title / barcode'}
                <input
                  type="search"
                  className={inputClass}
                  placeholder={hi ? 'शीर्षक या बारकोड टाइप करें' : 'Type title or barcode'}
                  value={bookSearch}
                  onChange={(e) => setBookSearch(e.target.value)}
                />
              </label>

              <div className="grid gap-1 text-sm font-semibold">
                <span>{hi ? 'पुस्तक' : 'Book'}</span>
                <VFSelect
                  required
                  value={bookId}
                  onChange={(e) => setBookId(String(e.target.value))}
                  placeholder={hi ? 'पुस्तक चुनें' : 'Select a book'}
                  options={availableBooks.map((book) => {
                    const available = Number(book.available_copies);
                    return {
                      label: `${book.title} (${book.isbn_or_code}) — ${available}/${book.total_copies}`,
                      value: book.id,
                      disabled: available <= 0,
                    };
                  })}
                />
              </div>

              <label className="grid gap-1 text-sm font-semibold">
                {hi ? 'प्रवेश संख्या' : 'Admission number'}
                <input
                  className={inputClass}
                  required
                  type="text"
                  pattern=".*\S.*"
                  maxLength={64}
                  placeholder={hi ? 'जैसे ADM-2026-001' : 'e.g. ADM-2026-001'}
                  value={admissionNumber}
                  onChange={(e) => setAdmissionNumber(e.target.value)}
                />
              </label>

              <label className="grid gap-1 text-sm font-semibold">
                {hi ? 'देय तिथि' : 'Due date'}
                <input
                  className={inputClass}
                  required
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </label>

              <div className="col-span-full flex items-center justify-end gap-2">
                {issueLoan.isError && (
                  <span role="alert" className="mr-auto text-sm text-destructive">
                    {hi
                      ? 'पुस्तक जारी नहीं हो सकी। प्रवेश संख्या, उपलब्ध प्रतियाँ, प्रतीक्षा सूची और अनुमति जाँचें।'
                      : 'Unable to issue book. Check admission number, availability, holds queue, and permissions.'}
                  </span>
                )}
                <VFButton type="button" variant="outline" onClick={closeIssueForm}>
                  {hi ? 'रद्द करें' : 'Cancel'}
                </VFButton>
                <VFButton type="submit" disabled={issueLoan.isPending || !bookId}>
                  {hi ? 'जारी करें' : 'Issue'}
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
            className={inputClass + ' max-w-sm'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={hi ? 'निर्गमन खोजें' : 'Search loans'}
            placeholder={
              hi
                ? 'पुस्तक, बारकोड, छात्र या प्रवेश संख्या खोजें'
                : 'Search title, barcode, student, or admission no.'
            }
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {filterButtons.map((btn) => (
              <VFButton
                key={btn.id}
                size="sm"
                variant={filter === btn.id ? 'primary' : 'outline'}
                onClick={() => setFilter(btn.id)}
              >
                {btn.label} ({btn.count})
              </VFButton>
            ))}
          </div>
        </div>

        {returnLoan.isError && (
          <p role="alert" className="mb-3 text-sm text-destructive">
            {hi ? 'पुस्तक वापसी दर्ज नहीं हो सकी।' : 'Unable to mark book as returned.'}
          </p>
        )}

        {renewLoan.isError && (
          <p role="alert" className="mb-3 text-sm text-destructive">
            {hi
              ? 'नवीनीकरण नहीं हो सका। अधिकतम सीमा या सक्रिय प्रतीक्षा सूची जाँचें।'
              : 'Unable to renew loan. Check renewal limit or active holds.'}
          </p>
        )}

        {loans.isError ? (
          <p role="alert">{hi ? 'निर्गमन डेटा लोड नहीं हुआ।' : 'Unable to load loans.'}</p>
        ) : loans.isLoading ? (
          <p>{hi ? 'लोड हो रहा है…' : 'Loading…'}</p>
        ) : !visibleLoans.length ? (
          <p>{hi ? 'कोई निर्गमन प्रविष्टि नहीं मिली।' : 'No loan records found.'}</p>
        ) : (
          <VFTable>
            <VFTableHead>
              <tr>
                <th className="p-3">{hi ? 'पुस्तक' : 'Book'}</th>
                <th className="p-3">{hi ? 'प्रवेश संख्या' : 'Admission no.'}</th>
                <th className="p-3">{hi ? 'छात्र' : 'Student'}</th>
                <th className="p-3">{hi ? 'जारी तिथि' : 'Issued on'}</th>
                <th className="p-3">{hi ? 'देय तिथि' : 'Due date'}</th>
                <th className="p-3">{hi ? 'स्थिति' : 'Status'}</th>
                <th className="p-3 text-right">{hi ? 'कार्रवाई' : 'Action'}</th>
              </tr>
            </VFTableHead>
            <VFTableBody>
              {visibleLoans.map((loan) => {
                const overdue = isOverdue(loan, today);
                const returned = Boolean(loan.returned_at);
                const renewalsCount = loan.renewals_count ?? 0;
                const returningThis = returnLoan.isPending && returnLoan.variables === loan.id;
                const renewingThis = renewLoan.isPending && renewLoan.variables === loan.id;

                return (
                  <VFTableRow key={loan.id} className={overdue ? 'bg-destructive/10' : undefined}>
                    <td className="p-3 font-medium">
                      <div>{loan.title}</div>
                      {loan.isbn_or_code && (
                        <div className="text-xs text-muted-foreground">{loan.isbn_or_code}</div>
                      )}
                    </td>
                    <td className="p-3">{loan.admission_number}</td>
                    <td className="p-3">{loan.student_name}</td>
                    <td className="p-3">{loan.issued_on?.slice(0, 10)}</td>
                    <td className="p-3">
                      <div>{loan.due_date?.slice(0, 10)}</div>
                      {renewalsCount > 0 && (
                        <div className="text-xs text-muted-foreground">
                          {hi ? `नवीनीकरण: ${renewalsCount}/${MAX_RENEWALS}` : `Renewed ${renewalsCount}/${MAX_RENEWALS}`}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {returned ? (
                          <VFBadge variant="success">{hi ? 'वापस' : 'Returned'}</VFBadge>
                        ) : overdue ? (
                          <VFBadge variant="danger">{hi ? 'अतिदेय' : 'Overdue'}</VFBadge>
                        ) : (
                          <VFBadge variant="info">{hi ? 'जारी' : 'Issued'}</VFBadge>
                        )}
                        {loan.fine_id && loan.fine_amount_inr && (
                          <VFBadge
                            variant={
                              loan.fine_status === 'paid'
                                ? 'success'
                                : loan.fine_status === 'waived'
                                  ? 'warning'
                                  : 'danger'
                            }
                          >
                            {hi ? 'जुर्माना ' : 'Fine '}
                            {formatInr(loan.fine_amount_inr, locale)}
                            {loan.fine_status === 'paid'
                              ? hi
                                ? ' · भुगतान'
                                : ' · Paid'
                              : loan.fine_status === 'waived'
                                ? hi
                                  ? ' · माफ'
                                  : ' · Waived'
                                : ''}
                          </VFBadge>
                        )}
                      </div>
                    </td>
                    <td className="p-2 text-right">
                      {!returned && (
                        <div className="inline-flex items-center gap-1.5">
                          <VFButton
                            size="sm"
                            variant="outline"
                            disabled={renewLoan.isPending || returnLoan.isPending || renewalsCount >= MAX_RENEWALS}
                            leftIcon={<RotateCw size={13} />}
                            onClick={() => renewLoan.mutate(loan.id)}
                          >
                            {renewingThis
                              ? hi
                                ? 'नवीनीकरण…'
                                : 'Renewing…'
                              : hi
                                ? 'नवीनीकरण'
                                : 'Renew'}
                          </VFButton>
                          <VFButton
                            size="sm"
                            variant="outline"
                            disabled={returnLoan.isPending || renewLoan.isPending}
                            onClick={() => returnLoan.mutate(loan.id)}
                          >
                            {returningThis
                              ? hi
                                ? 'दर्ज हो रहा है…'
                                : 'Returning…'
                              : hi
                                ? 'वापस करें'
                                : 'Return'}
                          </VFButton>
                        </div>
                      )}
                    </td>
                  </VFTableRow>
                );
              })}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>
      </div>
    </VFPageContainer>
  );
}

function HoldsView() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);

  if (!membership?.school_id) return null;

  const tenantKey = [membership.id, membership.school_id, branch].join('/');
  return <HoldsContent key={tenantKey} membershipId={membership.id} schoolId={membership.school_id} branchId={branch} />;
}

function HoldsContent({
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
  const cache = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<HoldFilter>('all');
  const [showHoldForm, setShowHoldForm] = useState(false);
  const [bookSearch, setBookSearch] = useState('');
  const [bookId, setBookId] = useState('');
  const [admissionNumber, setAdmissionNumber] = useState('');

  const holdsQueryKey = ['library-holds', membershipId, schoolId, branchId];
  const loansQueryKey = ['library-loans', membershipId, schoolId, branchId];
  const searchQueryKey = ['library-search', membershipId, schoolId, branchId, bookSearch.trim()];

  const holds = useQuery({
    queryKey: holdsQueryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: HoldRecord[] }>('/api/v1/operations/library/holds/', { signal })).data.results,
  });

  const books = useQuery({
    queryKey: searchQueryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{ results: BookRecord[] }>('/api/v1/operations/library/search/', {
          params: bookSearch.trim() ? { q: bookSearch.trim() } : undefined,
          signal,
        })
      ).data.results,
  });

  const invalidateAll = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: holdsQueryKey }),
      cache.invalidateQueries({ queryKey: loansQueryKey }),
      cache.invalidateQueries({ queryKey: ['library-search'] }),
      cache.invalidateQueries({ queryKey: ['campus-register'] }),
    ]);
  };

  const placeHold = useMutation({
    mutationFn: async () => {
      await apiClient.post('/api/v1/operations/library/holds/', {
        book: bookId,
        admission_number: admissionNumber.trim(),
      });
    },
    onSuccess: async () => {
      setShowHoldForm(false);
      setBookId('');
      setBookSearch('');
      setAdmissionNumber('');
      await invalidateAll();
    },
  });

  const fulfillHold = useMutation({
    mutationFn: async (holdId: string) => {
      await apiClient.post(`/api/v1/operations/library/holds/${holdId}/fulfill/`, {});
    },
    onSuccess: invalidateAll,
  });

  const cancelHold = useMutation({
    mutationFn: async (holdId: string) => {
      await apiClient.post(`/api/v1/operations/library/holds/${holdId}/cancel/`, {});
    },
    onSuccess: invalidateAll,
  });

  const allHolds = holds.data ?? [];
  const query = search.trim().toLowerCase();
  const visibleHolds = allHolds.filter((hold) => {
    if (statusFilter !== 'all' && hold.status !== statusFilter) return false;
    if (!query) return true;
    return [hold.title, hold.isbn_or_code, hold.admission_number, hold.student_name, hold.status].some((val) =>
      String(val ?? '')
        .toLowerCase()
        .includes(query),
    );
  });

  const countByStatus = (status: HoldStatus) => allHolds.filter((h) => h.status === status).length;
  const filterButtons: { id: HoldFilter; label: string; count: number }[] = [
    { id: 'all', label: hi ? 'सभी' : 'All', count: allHolds.length },
    { id: 'waiting', label: hi ? 'प्रतीक्षारत' : 'Waiting', count: countByStatus('waiting') },
    { id: 'ready', label: hi ? 'उपलब्ध' : 'Ready', count: countByStatus('ready') },
    { id: 'fulfilled', label: hi ? 'पूर्ण' : 'Fulfilled', count: countByStatus('fulfilled') },
    { id: 'cancelled', label: hi ? 'रद्द' : 'Cancelled', count: countByStatus('cancelled') },
  ];

  const inputClass =
    'w-full rounded-[4px] border border-border bg-background px-3 py-2 text-sm font-normal focus:outline-primary';

  const statusBadge = (status: HoldStatus) => {
    if (status === 'ready') return <VFBadge variant="success">{hi ? 'उपलब्ध' : 'Ready'}</VFBadge>;
    if (status === 'waiting') return <VFBadge variant="warning">{hi ? 'प्रतीक्षारत' : 'Waiting'}</VFBadge>;
    if (status === 'fulfilled') return <VFBadge variant="info">{hi ? 'पूर्ण' : 'Fulfilled'}</VFBadge>;
    return <VFBadge variant="default">{hi ? 'रद्द' : 'Cancelled'}</VFBadge>;
  };

  return (
    <VFPageContainer className="overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
      <div className="flex items-center justify-end gap-2">
        <VFButton
          variant="outline"
          size="sm"
          className="h-8 rounded-[4px]"
          disabled={holds.isFetching}
          onClick={() => void holds.refetch()}
          leftIcon={<RefreshCw size={14} />}
        >
          {hi ? 'रीफ़्रेश करें' : 'Refresh'}
        </VFButton>
        <VFButton
          size="sm"
          leftIcon={<Plus size={14} />}
          disabled={showHoldForm}
          onClick={() => {
            placeHold.reset();
            setShowHoldForm(true);
          }}
        >
          {hi ? 'होल्ड जोड़ें' : 'Place hold'}
        </VFButton>
      </div>

      {showHoldForm && (
        <VFCard title={hi ? 'नया होल्ड जोड़ें' : 'Place hold'}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!placeHold.isPending && bookId && admissionNumber.trim()) {
                placeHold.mutate();
              }
            }}
          >
            <fieldset disabled={placeHold.isPending} className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <label className="grid gap-1 text-sm font-semibold">
                {hi ? 'शीर्षक या बारकोड खोजें' : 'Search title or barcode'}
                <input
                  type="search"
                  className={inputClass}
                  placeholder={hi ? 'शीर्षक या बारकोड टाइप करें' : 'Type title or barcode'}
                  value={bookSearch}
                  onChange={(e) => setBookSearch(e.target.value)}
                />
              </label>

              <div className="grid gap-1 text-sm font-semibold">
                <span>{hi ? 'पुस्तक' : 'Book'}</span>
                <VFSelect
                  required
                  value={bookId}
                  onChange={(e) => setBookId(String(e.target.value))}
                  placeholder={hi ? 'पुस्तक चुनें' : 'Select a book'}
                  options={(books.data ?? []).map((book) => ({
                    label: `${book.title} (${book.isbn_or_code}) — ${book.available_copies}/${book.total_copies}`,
                    value: book.id,
                  }))}
                />
              </div>

              <label className="grid gap-1 text-sm font-semibold">
                {hi ? 'प्रवेश संख्या' : 'Admission number'}
                <input
                  className={inputClass}
                  required
                  type="text"
                  pattern=".*\S.*"
                  maxLength={64}
                  placeholder={hi ? 'जैसे ADM-2026-001' : 'e.g. ADM-2026-001'}
                  value={admissionNumber}
                  onChange={(e) => setAdmissionNumber(e.target.value)}
                />
              </label>

              <div className="col-span-full flex items-center justify-end gap-2">
                {placeHold.isError && (
                  <span role="alert" className="mr-auto text-sm text-destructive">
                    {hi
                      ? 'होल्ड नहीं जुड़ सका। छात्र की प्रवेश संख्या, सक्रिय निर्गमन या डुप्लिकेट होल्ड जाँचें।'
                      : 'Unable to place hold. Check admission number, active loans, or duplicate holds.'}
                  </span>
                )}
                <VFButton
                  type="button"
                  variant="outline"
                  onClick={() => {
                    placeHold.reset();
                    setBookSearch('');
                    setShowHoldForm(false);
                  }}
                >
                  {hi ? 'रद्द करें' : 'Cancel'}
                </VFButton>
                <VFButton type="submit" disabled={placeHold.isPending || !bookId}>
                  {hi ? 'होल्ड जोड़ें' : 'Place hold'}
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
            className={inputClass + ' max-w-sm'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={hi ? 'प्रतीक्षा सूची खोजें' : 'Search holds'}
            placeholder={
              hi
                ? 'पुस्तक, बारकोड, छात्र या प्रवेश संख्या खोजें'
                : 'Search title, barcode, student, or admission no.'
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

        {(fulfillHold.isError || cancelHold.isError) && (
          <p role="alert" className="mb-3 text-sm text-destructive">
            {hi
              ? 'होल्ड स्थिति अपडेट नहीं हो सकी। उपलब्ध प्रतियाँ और कतार क्रम जाँचें।'
              : 'Unable to update hold. Check available copies and queue order.'}
          </p>
        )}

        {holds.isError ? (
          <p role="alert">{hi ? 'प्रतीक्षा सूची लोड नहीं हुई।' : 'Unable to load holds queue.'}</p>
        ) : holds.isLoading ? (
          <p>{hi ? 'लोड हो रहा है…' : 'Loading…'}</p>
        ) : !visibleHolds.length ? (
          <p>{hi ? 'कोई होल्ड प्रविष्टि नहीं मिली।' : 'No hold records found.'}</p>
        ) : (
          <VFTable>
            <VFTableHead>
              <tr>
                <th className="p-3">{hi ? 'कतार' : 'Queue'}</th>
                <th className="p-3">{hi ? 'पुस्तक' : 'Book'}</th>
                <th className="p-3">{hi ? 'प्रवेश संख्या' : 'Admission no.'}</th>
                <th className="p-3">{hi ? 'छात्र' : 'Student'}</th>
                <th className="p-3">{hi ? 'स्थिति' : 'Status'}</th>
                <th className="p-3 text-right">{hi ? 'कार्रवाई' : 'Action'}</th>
              </tr>
            </VFTableHead>
            <VFTableBody>
              {visibleHolds.map((hold) => {
                const isActive = hold.status === 'waiting' || hold.status === 'ready';
                const fulfillingThis = fulfillHold.isPending && fulfillHold.variables === hold.id;
                const cancellingThis = cancelHold.isPending && cancelHold.variables === hold.id;

                return (
                  <VFTableRow key={hold.id}>
                    <td className="p-3 font-semibold">
                      {hold.queue_position ? `#${hold.queue_position}` : '—'}
                    </td>
                    <td className="p-3 font-medium">
                      <div>{hold.title}</div>
                      <div className="text-xs text-muted-foreground">{hold.isbn_or_code}</div>
                    </td>
                    <td className="p-3">{hold.admission_number}</td>
                    <td className="p-3">{hold.student_name}</td>
                    <td className="p-3">{statusBadge(hold.status)}</td>
                    <td className="p-2 text-right">
                      {isActive && (
                        <div className="inline-flex items-center gap-1.5">
                          <VFButton
                            size="sm"
                            variant="outline"
                            disabled={
                              fulfillHold.isPending ||
                              cancelHold.isPending ||
                              hold.available_copies <= 0
                            }
                            onClick={() => fulfillHold.mutate(hold.id)}
                          >
                            {fulfillingThis
                              ? hi
                                ? 'जारी हो रहा है…'
                                : 'Issuing…'
                              : hi
                                ? 'पुस्तक जारी करें'
                                : 'Fulfill'}
                          </VFButton>
                          <VFButton
                            size="sm"
                            variant="outline"
                            disabled={cancelHold.isPending || fulfillHold.isPending}
                            onClick={() => cancelHold.mutate(hold.id)}
                          >
                            {cancellingThis
                              ? hi
                                ? 'रद्द हो रहा है…'
                                : 'Cancelling…'
                              : hi
                                ? 'रद्द करें'
                                : 'Cancel'}
                          </VFButton>
                        </div>
                      )}
                    </td>
                  </VFTableRow>
                );
              })}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>
      </div>
    </VFPageContainer>
  );
}
