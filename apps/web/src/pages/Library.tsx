import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { useDebounce } from '@vidyafloww/hooks';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFDrawer,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFTable,
} from '@vidyafloww/ui';
import { toast } from 'sonner';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';

const base = '/operations/library/';
const fieldClass = 'h-9 rounded-[4px] border border-border bg-background px-2 text-sm';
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
  return (
    <label className="grid gap-1 text-sm font-medium">
      {label}
      <input className={fieldClass} name={name} {...props} />
    </label>
  );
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
    setSelection(undefined);
  };
  const open = (action: Action, row?: Row) => {
    update.reset();
    setSelection({ action, row });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selection) return;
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
    <VFPageContainer>
      <VFPageToolbar>
        <div className="flex gap-1" aria-label={tr('Library registers', 'पुस्तकालय रजिस्टर')}>
          {sections.map((item) => (
            <VFButton
              key={item}
              size="sm"
              variant={section === item ? 'primary' : 'ghost'}
              aria-pressed={section === item}
              onClick={() => {
                setSection(item);
                setSearch('');
              }}
            >
              {tabs[item]}
            </VFButton>
          ))}
        </div>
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
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <VFCard className="overflow-hidden">
          {records.isError ? (
            <div role="alert" className="flex items-center gap-3 p-4 text-sm">
              {tr('Library records could not be loaded.', 'पुस्तकालय रिकॉर्ड लोड नहीं हुए।')}
              <VFButton size="sm" variant="outline" onClick={() => void records.refetch()}>
                {tr('Retry', 'फिर प्रयास करें')}
              </VFButton>
            </div>
          ) : records.isPending || !records.data?.length ? (
            <p role="status" className="p-4 text-sm text-muted-foreground">
              {records.isPending
                ? tr('Loading library records…', 'पुस्तकालय रिकॉर्ड लोड हो रहे हैं…')
                : tr('No matching records.', 'कोई मेल खाता रिकॉर्ड नहीं मिला।')}
            </p>
          ) : (
            <VFTable>
              <thead>
                <tr className="border-b bg-muted/30">
                  {headers[section].map((title) => (
                    <th key={title} scope="col" className="px-3 py-2 text-left">
                      {title}
                    </th>
                  ))}
                  {showActions && (
                    <th scope="col" className="px-3 py-2 text-right">
                      {tr('Actions', 'कार्रवाई')}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {records.data.map((row) => (
                  <tr key={row.id} className="border-b last:border-0">
                    {cells(row).map((value, index) => (
                      <td key={index} className="px-3 py-2">
                        {value}
                      </td>
                    ))}
                    {showActions && <td className="px-3 py-2 text-right">{buttons(row)}</td>}
                  </tr>
                ))}
              </tbody>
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
                <Field
                  name="due_date"
                  label={dateLabel}
                  type="date"
                  required={selection.action === 'issue'}
                />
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
