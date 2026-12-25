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
  VFPageToolbar,
  VFSearchBar,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
} from '@vidyafloww/ui';
import { toast } from 'sonner';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';

const base = '/operations/library/';
const localDate = new Intl.DateTimeFormat('sv-SE');
const sections = ['search', 'loans', 'holds', 'fines'] as const;
type Section = (typeof sections)[number];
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

export default function Library() {
  const membership = useGlobalStore((state) => state.activeMembership);
  const branch = useGlobalStore((state) => state.activeBranchId);
  const scope = [membership?.id, membership?.school_id, branch].join('/');
  return <LibraryRegister key={scope} scope={scope} />;
}

function LibraryRegister({ scope }: { scope: string }) {
  const { lang } = useTranslation();
  const tr = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const client = useQueryClient();
  const canView = useGlobalStore((state) => state.hasDivisionAccess('library'));
  const canCreate = useGlobalStore((state) => state.hasDivisionAccess('library', 'create'));
  const canEdit = useGlobalStore((state) => state.hasDivisionAccess('library', 'edit'));
  const [section, setSection] = useState<Section>('search');
  const [search, setSearch] = useState('');
  const query = useDebounce(search.trim());
  const [selection, setSelection] = useState<Selection>();
  const [dueDate, setDueDate] = useState('');
  const [dueDateError, setDueDateError] = useState<string | null>(null);
  const queryKey = ['library-register', scope];
  const records = useQuery({
    queryKey: [...queryKey, section, query],
    enabled: canView,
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
    search: [bookLabel, tr('Author', 'लेखक'), tr('Copies available', 'उपलब्ध प्रतियाँ')],
    loans: [bookLabel, studentLabel, dateLabel, tr('Status', 'स्थिति')],
    holds: [bookLabel, studentLabel, tr('Queue', 'कतार'), tr('Status', 'स्थिति')],
    fines: [bookLabel, studentLabel, tr('Fine', 'जुर्माना'), tr('Status', 'स्थिति')],
  };
  const cells = (row: Row): ReactNode[] => {
    const book = (
      <>
        <span className="block font-medium">{row.title ?? row.book_title}</span>
        <span className="text-xs text-muted-foreground">{row.isbn_or_code}</span>
      </>
    );
    if (section === 'search')
      return [book, row.author || '—', `${row.available_copies} / ${row.total_copies}`];
    const student = (
      <>
        <span className="block">{row.student_name}</span>
        <span className="text-xs text-muted-foreground">{row.admission_number}</span>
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
      return [book, student, row.due_date, <VFBadge variant="outline">{status}</VFBadge>];
    }
    const detail = section === 'holds' ? (row.queue_position ?? '—') : `₹${row.amount_inr}`;
    return [
      book,
      student,
      detail,
      <VFBadge variant="outline">{statusLabels[row.status ?? ''] ?? '—'}</VFBadge>,
    ];
  };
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

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <VFTabs
          variant="pills"
          aria-label={tr('Library registers', 'पुस्तकालय रजिस्टर')}
          activeTabId={section}
          onTabChange={(id) => {
            setSection(id as Section);
            setSearch('');
          }}
          items={sections.map((item) => ({
            id: item,
            label: tabs[item],
          }))}
        />
        <div className="ml-auto flex items-center gap-2">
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
          />
          {section === 'search' && canCreate && (
            <VFButton size="sm" onClick={() => open('add')}>
              {actionLabels.add}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>
      <div className="min-h-0 flex-1 overflow-y-auto no-scrollbar">
        <VFCard bodyClassName="p-0" className="overflow-hidden">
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
          ) : !records.data?.length ? (
            <div className="p-4">
              <VFEmptyState
                title={tr('No matching records.', 'कोई मेल खाता रिकॉर्ड नहीं मिला।')}
                description={tr(
                  'Records for this library register will appear here.',
                  'इस पुस्तकालय रजिस्टर के रिकॉर्ड यहाँ दिखाई देंगे।',
                )}
              />
            </div>
          ) : (
            <VFTable containerClassName="border-0 rounded-none">
              <VFTableHead>
                <VFTableRow>
                  {headers[section].map((title) => (
                    <VFTableHeaderCell key={title} scope="col">
                      {title}
                    </VFTableHeaderCell>
                  ))}
                  {showActions && (
                    <VFTableHeaderCell scope="col" align="right">
                      {tr('Actions', 'कार्रवाई')}
                    </VFTableHeaderCell>
                  )}
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {records.data.map((row) => (
                  <VFTableRow key={row.id}>
                    {cells(row).map((value, index) => (
                      <VFTableCell key={index}>{value}</VFTableCell>
                    ))}
                    {showActions && <VFTableCell align="right">{buttons(row)}</VFTableCell>}
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      </div>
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
    </VFPageContainer>
  );
}
