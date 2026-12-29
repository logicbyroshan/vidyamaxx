import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { useDebounce } from '@vidyafloww/hooks';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFDatePicker,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFSearchBar,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  cn,
} from '@vidyafloww/ui';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import {
  LibraryOverviewView,
  type LibraryView,
} from '../components/library/LibrarySubViews';
import { LibraryBulkUpdateDrawer } from '../components/library/LibraryBulkUpdateDrawer';
import { LibraryMastersView } from '../components/library/LibraryMastersView';
import { LibraryReportsHubView } from '../components/library/LibraryReportsHubView';
import { LibraryVerificationView } from '../components/library/LibraryVerificationView';

const base = '/operations/library/';
const localDate = new Intl.DateTimeFormat('sv-SE');
type Section = 'search' | 'loans' | 'holds' | 'fines';
type Row = {
  id: string;
  title?: string;
  book_title?: string;
  isbn_or_code: string;
  author?: string;
  category?: string;
  total_copies?: number;
  available_copies?: number;
  admission_number?: string;
  student_name?: string;
  status?: string;
  returned_at?: string | null;
  due_date?: string;
  queue_position?: number | null;
  amount_inr?: string;
};
type Action =
  'add' | 'edit' | 'issue' | 'hold' | 'renew' | 'return' | 'cancel' | 'fulfill' | 'pay' | 'waive';
type Selection = { action: Action; row?: Row };
const formActions: Action[] = ['add', 'edit', 'issue', 'hold', 'renew', 'fulfill', 'pay', 'waive'];

function endpoint({ action, row }: Selection) {
  switch (action) {
    case 'add':
      return 'books/';
    case 'edit':
      return 'books/' + row?.id + '/';
    case 'issue':
      return 'loans/';
    case 'hold':
      return 'holds/';
    case 'renew':
    case 'return':
      return 'loans/' + row?.id + '/' + action + '/';
    case 'cancel':
    case 'fulfill':
      return 'holds/' + row?.id + '/' + action + '/';
    case 'pay':
    case 'waive':
      return 'fines/' + row?.id + '/' + action + '/';
  }
}

function Field({ label, name, ...props }: React.ComponentProps<'input'> & { label: string }) {
  return <VFInput label={label} name={name} {...props} />;
}

export default function Library({
  activeView: controlledView,
  onNavigateView,
}: {
  activeView?: LibraryView;
  onNavigateView?: (view: LibraryView) => void;
} = {}) {
  const membership = useGlobalStore((state) => state.activeMembership);
  const branch = useGlobalStore((state) => state.activeBranchId);
  const scope = [membership?.id, membership?.school_id, branch].join('/');
  return <LibraryRegister key={scope} scope={scope} controlledView={controlledView} onNavigateView={onNavigateView} />;
}

function LibraryRegister({
  scope,
  controlledView,
  onNavigateView,
}: {
  scope: string;
  controlledView?: LibraryView;
  onNavigateView?: (view: LibraryView) => void;
}) {
  const { lang } = useTranslation();
  const tr = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const client = useQueryClient();
  const canView = useGlobalStore((state) => state.hasDivisionAccess('library'));
  const canCreate = useGlobalStore((state) => state.hasDivisionAccess('library', 'create'));
  const canEdit = useGlobalStore((state) => state.hasDivisionAccess('library', 'edit'));
  const [localView, setLocalView] = useState<LibraryView>('overview');
  const activeView: LibraryView = controlledView ?? localView;
  const navigateLibraryView = (view: LibraryView) => {
    setSearch('');
    setStatusFilter('all');
    if (onNavigateView) onNavigateView(view);
    else setLocalView(view);
  };
  const section: Section =
    activeView === 'loans'
      ? 'loans'
      : activeView === 'holds'
      ? 'holds'
      : activeView === 'fines'
      ? 'fines'
      : 'search';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const query = useDebounce(search.trim());
  const [selection, setSelection] = useState<Selection>();
  const [selectedBookIds, setSelectedBookIds] = useState<string[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [dueDateError, setDueDateError] = useState<string | null>(null);
  const queryKey = ['library-register', scope];
  const needsSummary = activeView === 'overview' || activeView === 'reports';
  const isCustomView = activeView === 'masters' || activeView === 'verification';

  const booksAllQuery = useQuery({
    queryKey: [...queryKey, 'search-all'],
    enabled: canView && needsSummary,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Row[] }>(base + 'search/', { signal, params: { q: '' } })).data.results,
  });
  const loansAllQuery = useQuery({
    queryKey: [...queryKey, 'loans-all'],
    enabled: canView && needsSummary,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Row[] }>(base + 'loans/', { signal, params: { q: '' } })).data.results,
  });
  const holdsAllQuery = useQuery({
    queryKey: [...queryKey, 'holds-all'],
    enabled: canView && activeView === 'overview',
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Row[] }>(base + 'holds/', { signal, params: { q: '' } })).data.results,
  });
  const finesAllQuery = useQuery({
    queryKey: [...queryKey, 'fines-all'],
    enabled: canView && needsSummary,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Row[] }>(base + 'fines/', { signal, params: { q: '' } })).data.results,
  });

  const records = useQuery({
    queryKey: [...queryKey, section, query],
    enabled: canView && !needsSummary && !isCustomView,
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{ results: Row[] }>(base + section + '/', {
          signal,
          params: { q: query },
        })
      ).data.results,
  });
  const fail = tr(
    'Could not save the library change. Check the record and try again.',
    'पुस्तकालय में बदलाव सहेजा नहीं जा सका। रिकॉर्ड जाँचकर फिर प्रयास करें।',
  );
  const update = useMutation({
    mutationFn: async ({
      selected,
      payload,
    }: {
      selected: Selection;
      payload: Record<string, unknown>;
    }) => {
      const url = base + endpoint(selected);
      await (selected.action === 'edit'
        ? apiClient.patch(url, payload)
        : apiClient.post(url, payload));
    },
    onSuccess: () => {
      setSelection(undefined);
      void client.invalidateQueries({ queryKey });
      toast.success(tr('Library register updated.', 'पुस्तकालय रजिस्टर अपडेट हुआ।'));
    },
    onError: () => toast.error(fail),
  });
  const actionLabels: Record<Action, string> = {
    add: tr('Add book', 'पुस्तक जोड़ें'),
    edit: tr('Edit book', 'पुस्तक संपादित करें'),
    issue: tr('Issue', 'जारी करें'),
    hold: tr('Reserve', 'आरक्षित करें'),
    renew: tr('Renew', 'नवीनीकरण करें'),
    return: tr('Return', 'वापसी दर्ज करें'),
    cancel: tr('Cancel hold', 'आरक्षण रद्द करें'),
    fulfill: tr('Issue reserved book', 'आरक्षित पुस्तक जारी करें'),
    pay: tr('Record payment', 'भुगतान दर्ज करें'),
    waive: tr('Waive fine', 'जुर्माना माफ करें'),
  };
  const tabs = {
    search: tr('Catalogue', 'सूची'),
    loans: tr('Loans', 'उधार'),
    holds: tr('Reservations', 'आरक्षण'),
    fines: tr('Fines', 'जुर्माने'),
  };
  const close = () => {
    if (update.isPending) return;
    update.reset();
    setDueDate('');
    setDueDateError(null);
    setSelection(undefined);
  };
  const open = (action: Action, row?: Row) => {
    update.reset();
    setDueDate('');
    setDueDateError(null);
    setSelection({ action, row });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selection) return;
    if (selection.action === 'issue' && !dueDate) {
      setDueDateError(tr('Due date is required.', 'वापसी की तारीख आवश्यक है।'));
      return;
    }
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const payload = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''));
    if (selection.action === 'hold' || selection.action === 'issue')
      payload.book = selection.row?.id ?? '';
    update.mutate({ selected: selection, payload });
  };
  const buttons = (row: Row) => {
    const items: Action[] = [];
    if (section === 'search') {
      if (canEdit) items.push('edit');
      if (canCreate && (row.available_copies ?? 0) > 0) items.push('issue');
      if (canCreate) items.push('hold');
    }
    if (section === 'loans' && canEdit && !row.returned_at) items.push('renew', 'return');
    if (section === 'holds' && canEdit && ['waiting', 'ready'].includes(row.status ?? '')) {
      if (row.status === 'ready') items.push('fulfill');
      items.push('cancel');
    }
    if (section === 'fines' && canEdit && row.status === 'unpaid') items.push('pay', 'waive');
    return items.map((item) => (
      <VFButton key={item} size="sm" variant="ghost" onClick={() => open(item, row)}>
        {actionLabels[item]}
      </VFButton>
    ));
  };
  const statusLabels: Record<string, string> = {
    waiting: tr('Waiting', 'प्रतीक्षा में'),
    ready: tr('Ready', 'तैयार'),
    cancelled: tr('Cancelled', 'रद्द'),
    fulfilled: tr('Issued', 'जारी'),
    unpaid: tr('Unpaid', 'बकाया'),
    paid: tr('Paid', 'भुगतान हुआ'),
    waived: tr('Waived', 'माफ़'),
  };
  const showActions = canEdit || (section === 'search' && canCreate);
  const bookLabel = tr('Book', 'पुस्तक');
  const studentLabel = tr('Student', 'विद्यार्थी');
  const dateLabel = tr('Due date', 'वापसी की तारीख');
  const headers: Record<Section, string[]> = {
    search: [bookLabel, tr('Author', 'लेखक'), tr('Category', 'श्रेणी'), tr('Availability', 'उपलब्धता')],
    loans: [bookLabel, studentLabel, dateLabel, tr('Status', 'स्थिति')],
    holds: [bookLabel, studentLabel, tr('Queue', 'कतार'), tr('Status', 'स्थिति')],
    fines: [bookLabel, studentLabel, tr('Fine', 'जुर्माना'), tr('Status', 'स्थिति')],
  };
  const cells = (row: Row): ReactNode[] => {
    const book = (
      <>
        <span className="block font-bold text-slate-950">{row.title ?? row.book_title}</span>
        <span className="text-[11px] font-mono text-slate-600">{row.isbn_or_code}</span>
      </>
    );
    if (section === 'search') {
      const total = Math.max(1, row.total_copies ?? 0);
      const avail = row.available_copies ?? 0;
      const ratio = Math.round((avail / total) * 100);
      return [
        book,
        row.author || '—',
        <VFBadge variant="outline">{row.category || 'General'}</VFBadge>,
        <div className="w-32 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono font-bold">
            <span className={avail === 0 ? 'text-rose-700' : avail <= 2 ? 'text-amber-800' : 'text-emerald-800'}>
              {avail} / {row.total_copies ?? 0}
            </span>
            <span className="text-slate-500">{ratio}%</span>
          </div>
          <div className="h-2 w-full rounded-[3px] bg-slate-100 border border-border overflow-hidden">
            <div
              className={cn(
                'h-full',
                avail === 0 ? 'bg-rose-600' : avail <= 2 ? 'bg-amber-500' : 'bg-emerald-600'
              )}
              style={{ width: `${Math.max(avail > 0 ? 8 : 0, ratio)}%` }}
            />
          </div>
        </div>,
      ];
    }
    const student = (
      <>
        <span className="block font-medium text-slate-950">{row.student_name}</span>
        <span className="text-[11px] font-mono text-slate-600">{row.admission_number}</span>
      </>
    );
    if (section === 'loans') {
      const overdue =
        !row.returned_at && row.due_date && row.due_date < localDate.format(new Date());
      const status = row.returned_at
        ? tr('Returned', 'वापस')
        : overdue
          ? tr('Overdue', 'वापसी लंबित')
          : tr('On loan', 'उधार पर');
      return [
        book,
        student,
        <span className="font-mono text-xs">{row.due_date}</span>,
        <VFBadge variant={row.returned_at ? 'success' : overdue ? 'danger' : 'warning'}>{status}</VFBadge>,
      ];
    }
    const detail = section === 'holds' ? <span className="font-mono font-bold">{row.queue_position ?? '—'}</span> : <span className="font-mono font-bold">₹{row.amount_inr}</span>;
    const badgeVariant =
      row.status === 'paid' || row.status === 'ready' || row.status === 'fulfilled'
        ? 'success'
        : row.status === 'cancelled' || row.status === 'waived'
        ? 'danger'
        : 'warning';
    return [
      book,
      student,
      detail,
      <VFBadge variant={badgeVariant}>{statusLabels[row.status ?? ''] ?? '—'}</VFBadge>,
    ];
  };
  const todayIso = localDate.format(new Date());
  const rowStatusKey = (row: Row): string => {
    if (section === 'loans') {
      if (row.returned_at) return 'returned';
      return row.due_date && row.due_date < todayIso ? 'overdue' : 'active';
    }
    return row.status ?? '';
  };
  const filterOptions: Record<Section, Array<[string, string]>> = {
    search: [],
    loans: [
      ['all', tr('All', 'सभी')],
      ['active', tr('On loan', 'उधार पर')],
      ['overdue', tr('Overdue', 'वापसी लंबित')],
      ['returned', tr('Returned', 'वापस')],
    ],
    holds: [
      ['all', tr('All', 'सभी')],
      ['waiting', tr('Waiting', 'प्रतीक्षा में')],
      ['ready', tr('Ready', 'तैयार')],
      ['fulfilled', tr('Issued', 'जारी')],
      ['cancelled', tr('Cancelled', 'रद्द')],
    ],
    fines: [
      ['all', tr('All', 'सभी')],
      ['unpaid', tr('Unpaid', 'बकाया')],
      ['paid', tr('Paid', 'भुगतान हुआ')],
      ['waived', tr('Waived', 'माफ़')],
    ],
  };
  const visibleRows = (records.data ?? []).filter(
    (row) => section === 'search' || statusFilter === 'all' || rowStatusKey(row) === statusFilter,
  );
  const fineTotals = (records.data ?? []).reduce(
    (acc, row) => {
      const amount = Number(row.amount_inr ?? 0) || 0;
      if (row.status === 'unpaid') acc.unpaid += amount;
      else if (row.status === 'paid') acc.paid += amount;
      else if (row.status === 'waived') acc.waived += amount;
      return acc;
    },
    { unpaid: 0, paid: 0, waived: 0 },
  );
  const selectedRow = selection?.row;
  if (!canView)
    return (
      <VFPageContainer>
        <p role="status" className="p-4 text-sm text-muted-foreground">
          {tr(
            'Library access is unavailable for this account.',
            'इस खाते के लिए पुस्तकालय उपलब्ध नहीं है।',
          )}
        </p>
      </VFPageContainer>
    );

  const viewNavItems: Array<{ id: LibraryView; label: string }> = [
    { id: 'overview', label: tr('Overview', 'अवलोकन') },
    { id: 'catalog', label: tr('Catalog', 'सूची') },
    { id: 'loans', label: tr('Loans', 'उधार') },
    { id: 'holds', label: tr('Reservations', 'आरक्षण') },
    { id: 'fines', label: tr('Fines', 'जुर्माने') },
    { id: 'verification', label: tr('Book Verification', 'पुस्तक सत्यापन') },
    { id: 'masters', label: tr('Masters & Setup', 'मास्टर्स व सेटअप') },
    { id: 'reports', label: tr('Reports & Members', 'रिपोर्ट व सदस्य') },
  ];

  const toggleBookSelection = (id: string) => {
    setSelectedBookIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  return (
    <VFPageContainer className="overflow-hidden">
      <div className="flex items-center gap-1.5 flex-wrap pb-2.5 shrink-0">
        {viewNavItems.map((item) => (
          <VFButton
            key={item.id}
            size="sm"
            className="h-8 rounded-[4px]"
            variant={activeView === item.id ? 'primary' : 'outline'}
            onClick={() => navigateLibraryView(item.id)}
          >
            {item.label}
          </VFButton>
        ))}
      </div>
      {activeView === 'overview' ? (
        <LibraryOverviewView
          books={booksAllQuery.data ?? []}
          loans={loansAllQuery.data ?? []}
          holds={holdsAllQuery.data ?? []}
          fines={finesAllQuery.data ?? []}
          isLoading={booksAllQuery.isPending}
          onNavigateView={navigateLibraryView}
          onAddBook={canCreate ? () => open('add') : undefined}
          onIssueBook={canCreate ? (book) => open('issue', book) : undefined}
        />
      ) : activeView === 'masters' ? (
        <LibraryMastersView scope={scope} canCreate={canCreate} canEdit={canEdit} />
      ) : activeView === 'verification' ? (
        <LibraryVerificationView scope={scope} canCreate={canCreate} canEdit={canEdit} />
      ) : activeView === 'reports' ? (
        <LibraryReportsHubView
          scope={scope}
          books={booksAllQuery.data ?? []}
          loans={loansAllQuery.data ?? []}
          fines={finesAllQuery.data ?? []}
        />
      ) : (
        <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
          <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-2">
              <VFSearchBar
                size="sm"
                value={search}
                onChange={setSearch}
                onSearch={setSearch}
                showShortcut={false}
                placeholder={
                  section === 'search'
                    ? tr('Search title, barcode or ISBN…', 'शीर्षक, बारकोड या ISBN खोजें…')
                    : tr('Search book or student…', 'पुस्तक या विद्यार्थी खोजें…')
                }
                className="w-60 sm:w-72"
              />
              <VFBadge variant="outline" className="h-8 inline-flex items-center px-2.5 font-mono text-[11px]">
                {tabs[section]} · {visibleRows.length}
              </VFBadge>
              {section === 'fines' && (
                <VFBadge variant="outline" className="h-8 inline-flex items-center px-2.5 font-mono text-[11px]">
                  {tr('Unpaid', 'बकाया')} ₹{fineTotals.unpaid.toFixed(2)} · {tr('Paid', 'भुगतान')} ₹{fineTotals.paid.toFixed(2)} · {tr('Waived', 'माफ़')} ₹{fineTotals.waived.toFixed(2)}
                </VFBadge>
              )}
            </div>
            {filterOptions[section].length > 0 && (
              <div className="flex items-center gap-1" role="group" aria-label={tr('Status filter', 'स्थिति फ़िल्टर')}>
                {filterOptions[section].map(([value, label]) => (
                  <VFButton
                    key={value}
                    size="sm"
                    className="h-8"
                    variant={statusFilter === value ? 'primary' : 'outline'}
                    onClick={() => setStatusFilter(value)}
                  >
                    {label}
                  </VFButton>
                ))}
              </div>
            )}
            {section === 'search' && (canCreate || canEdit) && (
              <div className="flex items-center gap-1.5">
                {canEdit && selectedBookIds.length > 0 && (
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-[4px]"
                    onClick={() => setBulkOpen(true)}
                  >
                    {tr('Bulk Update', 'थोक अपडेट')} ({selectedBookIds.length})
                  </VFButton>
                )}
                {canCreate && (
                  <VFButton size="sm" className="h-8 rounded-[4px]" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => open('add')}>
                    {actionLabels.add}
                  </VFButton>
                )}
              </div>
            )}
          </div>
          {records.isError ? (
            <div role="alert" className="p-4">
              <VFEmptyState
                compact
                title={tr('Library records could not be loaded.', 'पुस्तकालय रिकॉर्ड लोड नहीं हुए।')}
                description={tr('Check your connection and try again.', 'अपना कनेक्शन जाँचें और फिर प्रयास करें।')}
                primaryAction={{
                  label: tr('Retry', 'फिर प्रयास करें'),
                  onClick: () => void records.refetch(),
                }}
              />
            </div>
          ) : records.isPending ? (
            <VFLoadingTable
              className="border-0 rounded-none"
              rows={5}
              cols={headers[section].length + (showActions ? 1 : 0)}
            />
          ) : !visibleRows.length ? (
            <div className="p-8 flex-1 flex items-center justify-center">
              <VFEmptyState
                compact
                title={tr('No matching records.', 'कोई मेल खाता रिकॉर्ड नहीं मिला।')}
                description={tr(
                  'Records for this library register will appear here.',
                  'इस पुस्तकालय रजिस्टर के रिकॉर्ड यहाँ दिखाई देंगे।',
                )}
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  {section === 'search' && canEdit && (
                    <VFTableHeaderCell scope="col" sticky className="w-9">
                      <input
                        type="checkbox"
                        aria-label={tr('Select all books', 'सभी पुस्तकें चुनें')}
                        checked={visibleRows.length > 0 && visibleRows.every((r) => selectedBookIds.includes(r.id))}
                        onChange={(e) =>
                          setSelectedBookIds(e.target.checked ? visibleRows.map((r) => r.id) : [])
                        }
                        className="h-3.5 w-3.5 rounded-[2px] border-border cursor-pointer"
                      />
                    </VFTableHeaderCell>
                  )}
                  {headers[section].map((title) => (
                    <VFTableHeaderCell key={title} scope="col" sticky>
                      {title}
                    </VFTableHeaderCell>
                  ))}
                  {showActions && (
                    <VFTableHeaderCell scope="col" align="right" sticky>
                      {tr('Actions', 'कार्रवाई')}
                    </VFTableHeaderCell>
                  )}
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleRows.map((row) => (
                  <VFTableRow key={row.id}>
                    {section === 'search' && canEdit && (
                      <VFTableCell className="w-9">
                        <input
                          type="checkbox"
                          aria-label={row.title ?? row.isbn_or_code}
                          checked={selectedBookIds.includes(row.id)}
                          onChange={() => toggleBookSelection(row.id)}
                          className="h-3.5 w-3.5 rounded-[2px] border-border cursor-pointer"
                        />
                      </VFTableCell>
                    )}
                    {cells(row).map((value, index) => (
                      <VFTableCell key={index}>{value}</VFTableCell>
                    ))}
                    {showActions && (
                      <VFTableCell align="right">
                        <div className="inline-flex items-center gap-1">{buttons(row)}</div>
                      </VFTableCell>
                    )}
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}
      {selection && formActions.includes(selection.action) && (
        <VFDrawer
          isOpen
          onClose={close}
          title={actionLabels[selection.action]}
          description={selectedRow?.title ?? selectedRow?.book_title}
          footerActions={
            <>
              <VFButton size="sm" variant="outline" onClick={close} disabled={update.isPending}>
                {tr('Close', 'बंद करें')}
              </VFButton>
              <VFButton
                size="sm"
                type="submit"
                form="library-record-form"
                isLoading={update.isPending}
              >
                {tr('Save', 'सहेजें')}
              </VFButton>
            </>
          }
        >
          <form id="library-record-form" onSubmit={submit}>
            <fieldset disabled={update.isPending} className="grid gap-4 p-4">
              {['add', 'edit'].includes(selection.action) && (
                <>
                  <Field
                    name="title"
                    label={tr('Title', 'शीर्षक')}
                    defaultValue={selectedRow?.title}
                    required
                    maxLength={200}
                  />
                  <Field
                    name="isbn_or_code"
                    label={tr('Barcode or ISBN', 'बारकोड या ISBN')}
                    defaultValue={selectedRow?.isbn_or_code}
                    required
                    maxLength={50}
                  />
                  <Field
                    name="author"
                    label={tr('Author', 'लेखक')}
                    defaultValue={selectedRow?.author}
                    maxLength={150}
                  />
                  <Field
                    name="category"
                    label={tr('Category', 'श्रेणी')}
                    defaultValue={selectedRow?.category}
                    maxLength={80}
                  />
                  <Field
                    name="total_copies"
                    label={tr('Total copies', 'कुल प्रतियाँ')}
                    type="number"
                    required
                    min={1}
                    defaultValue={selectedRow?.total_copies ?? 1}
                  />
                  {selection.action === 'edit' && (
                    <Field
                      name="available_copies"
                      label={tr('Available copies', 'उपलब्ध प्रतियाँ')}
                      type="number"
                      required
                      min={0}
                      defaultValue={selectedRow?.available_copies}
                    />
                  )}
                </>
              )}
              {['issue', 'hold'].includes(selection.action) && (
                <Field
                  name="admission_number"
                  label={tr('Student admission number', 'विद्यार्थी प्रवेश संख्या')}
                  required
                  maxLength={50}
                />
              )}
              {['issue', 'renew', 'fulfill'].includes(selection.action) && (
                <div>
                  <VFDatePicker
                    label={dateLabel}
                    required={selection.action === 'issue'}
                    value={dueDate}
                    error={dueDateError ?? undefined}
                    onChange={(e) => {
                      setDueDate(e.target.value);
                      setDueDateError(null);
                    }}
                  />
                  <input type="hidden" name="due_date" value={dueDate} />
                </div>
              )}
              {selection.action === 'pay' && (
                <Field
                  name="receipt_reference"
                  label={tr('Receipt reference', 'रसीद संदर्भ')}
                  maxLength={80}
                />
              )}
              {selection.action === 'waive' && (
                <Field name="waiver_reason" label={tr('Reason', 'कारण')} required maxLength={255} />
              )}
              {update.isError && (
                <p role="alert" className="text-sm text-destructive">
                  {fail}
                </p>
              )}
            </fieldset>
          </form>
        </VFDrawer>
      )}
      {selection && !formActions.includes(selection.action) && (
        <VFConfirmDialog
          isOpen
          onClose={close}
          title={actionLabels[selection.action]}
          description={selectedRow?.title ?? bookLabel}
          cancelLabel={tr('Back', 'वापस')}
          confirmLabel={actionLabels[selection.action]}
          onConfirm={() => update.mutate({ selected: selection, payload: {} })}
          isLoading={update.isPending}
        />
      )}
      <LibraryBulkUpdateDrawer
        isOpen={bulkOpen}
        onClose={() => setBulkOpen(false)}
        selectedBookIds={selectedBookIds}
        scope={scope}
      />
    </VFPageContainer>
  );
}
