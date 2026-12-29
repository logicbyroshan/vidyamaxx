import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { useDebounce } from '@vidyafloww/hooks';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFConfirmDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  cn,
} from '@vidyafloww/ui';
import { Barcode, BookOpen, Hash, Layers, Plus, Settings2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../../hooks/useTranslation';

const base = '/operations/library/';

type MasterTab =
  | 'authors'
  | 'publishers'
  | 'distributors'
  | 'classifications'
  | 'accessions'
  | 'languages'
  | 'racks'
  | 'policies'
  | 'barcode';

type AnyRow = Record<string, unknown> & { id: string };

interface FieldConfig {
  name: string;
  label: string;
  labelHi: string;
  group?: string;
  groupHi?: string;
  type?: 'text' | 'number' | 'email' | 'url' | 'date' | 'checkbox' | 'select';
  required?: boolean;
  maxLength?: number;
  min?: number;
  step?: string;
  defaultValue?: string | number | boolean;
  options?: Array<{ label: string; value: string }>;
}

interface MasterTabConfig {
  endpoint: string;
  label: string;
  labelHi: string;
  columns: Array<{ key: string; label: string; labelHi: string; mono?: boolean }>;
  fields: FieldConfig[];
}

const MASTER_CONFIGS: Record<
  Exclude<MasterTab, 'accessions' | 'barcode'>,
  MasterTabConfig
> = {
  authors: {
    endpoint: 'authors/',
    label: 'Author Master',
    labelHi: 'लेखक मास्टर',
    columns: [
      { key: 'code', label: 'Code', labelHi: 'कोड', mono: true },
      { key: 'name', label: 'Author Name', labelHi: 'लेखक का नाम' },
      { key: 'nationality', label: 'Nationality', labelHi: 'राष्ट्रीयता' },
      { key: 'is_active', label: 'Status', labelHi: 'स्थिति' },
    ],
    fields: [
      { name: 'code', label: 'Author Code', labelHi: 'लेखक कोड', maxLength: 40 },
      { name: 'name', label: 'Author Name', labelHi: 'लेखक का नाम', required: true, maxLength: 150 },
      { name: 'nationality', label: 'Nationality', labelHi: 'राष्ट्रीयता', maxLength: 80 },
      { name: 'notes', label: 'Notes', labelHi: 'टिप्पणी', maxLength: 255 },
      { name: 'is_active', label: 'Active', labelHi: 'सक्रिय', type: 'checkbox', defaultValue: true },
    ],
  },
  publishers: {
    endpoint: 'publishers/',
    label: 'Publisher Master',
    labelHi: 'प्रकाशक मास्टर',
    columns: [
      { key: 'code', label: 'Code', labelHi: 'कोड', mono: true },
      { key: 'name', label: 'Publisher Name', labelHi: 'प्रकाशक का नाम' },
      { key: 'city', label: 'City', labelHi: 'शहर' },
      { key: 'contact_email', label: 'Email', labelHi: 'ईमेल' },
      { key: 'is_active', label: 'Status', labelHi: 'स्थिति' },
    ],
    fields: [
      { name: 'code', label: 'Publisher Code', labelHi: 'प्रकाशक कोड', maxLength: 40 },
      { name: 'name', label: 'Publisher Name', labelHi: 'प्रकाशक का नाम', required: true, maxLength: 150 },
      { name: 'city', label: 'City', labelHi: 'शहर', maxLength: 100 },
      { name: 'website', label: 'Website', labelHi: 'वेबसाइट', type: 'url' },
      { name: 'contact_email', label: 'Contact Email', labelHi: 'ईमेल', type: 'email' },
      { name: 'is_active', label: 'Active', labelHi: 'सक्रिय', type: 'checkbox', defaultValue: true },
    ],
  },
  distributors: {
    endpoint: 'distributors/',
    label: 'Distributor Master',
    labelHi: 'वितरक मास्टर',
    columns: [
      { key: 'code', label: 'Code', labelHi: 'कोड', mono: true },
      { key: 'name', label: 'Distributor Name', labelHi: 'वितरक का नाम' },
      { key: 'contact_person', label: 'Contact Person', labelHi: 'संपर्क व्यक्ति' },
      { key: 'phone', label: 'Phone', labelHi: 'फ़ोन', mono: true },
      { key: 'city', label: 'City', labelHi: 'शहर' },
      { key: 'is_active', label: 'Status', labelHi: 'स्थिति' },
    ],
    fields: [
      { name: 'code', label: 'Distributor Code', labelHi: 'वितरक कोड', maxLength: 40 },
      { name: 'name', label: 'Distributor Name', labelHi: 'वितरक का नाम', required: true, maxLength: 150 },
      { name: 'contact_person', label: 'Contact Person', labelHi: 'संपर्क व्यक्ति', maxLength: 120 },
      { name: 'phone', label: 'Phone', labelHi: 'फ़ोन', maxLength: 30 },
      { name: 'email', label: 'Email', labelHi: 'ईमेल', type: 'email' },
      { name: 'city', label: 'City', labelHi: 'शहर', maxLength: 100 },
      { name: 'is_active', label: 'Active', labelHi: 'सक्रिय', type: 'checkbox', defaultValue: true },
    ],
  },
  classifications: {
    endpoint: 'classifications/',
    label: 'Classification Master',
    labelHi: 'वर्गीकरण मास्टर',
    columns: [
      { key: 'code', label: 'Class Code', labelHi: 'वर्गीकरण कोड', mono: true },
      { key: 'name', label: 'Name', labelHi: 'नाम' },
      { key: 'description', label: 'Description', labelHi: 'विवरण' },
      { key: 'is_active', label: 'Status', labelHi: 'स्थिति' },
    ],
    fields: [
      { name: 'code', label: 'Classification Code (e.g. DDC 530)', labelHi: 'वर्गीकरण कोड', required: true, maxLength: 40 },
      { name: 'name', label: 'Classification Name', labelHi: 'वर्गीकरण नाम', required: true, maxLength: 120 },
      { name: 'description', label: 'Description', labelHi: 'विवरण', maxLength: 255 },
      { name: 'is_active', label: 'Active', labelHi: 'सक्रिय', type: 'checkbox', defaultValue: true },
    ],
  },
  languages: {
    endpoint: 'languages/',
    label: 'Language Master',
    labelHi: 'भाषा मास्टर',
    columns: [
      { key: 'code', label: 'Code', labelHi: 'कोड', mono: true },
      { key: 'name', label: 'Language', labelHi: 'भाषा' },
      { key: 'is_active', label: 'Status', labelHi: 'स्थिति' },
    ],
    fields: [
      { name: 'code', label: 'Language Code (e.g. EN, HI)', labelHi: 'भाषा कोड', required: true, maxLength: 20 },
      { name: 'name', label: 'Language Name', labelHi: 'भाषा नाम', required: true, maxLength: 80 },
      { name: 'is_active', label: 'Active', labelHi: 'सक्रिय', type: 'checkbox', defaultValue: true },
    ],
  },
  racks: {
    endpoint: 'racks/',
    label: 'Rack / Shelf Master',
    labelHi: 'रैक / शेल्फ मास्टर',
    columns: [
      { key: 'label', label: 'Rack / Shelf', labelHi: 'रैक / शेल्फ', mono: true },
      { key: 'wing_or_floor', label: 'Wing / Floor', labelHi: 'विंग / मंज़िल' },
      { key: 'capacity', label: 'Capacity', labelHi: 'क्षमता', mono: true },
      { key: 'is_active', label: 'Status', labelHi: 'स्थिति' },
    ],
    fields: [
      { name: 'rack_code', label: 'Rack Code', labelHi: 'रैक कोड', required: true, maxLength: 40 },
      { name: 'shelf_code', label: 'Shelf Code', labelHi: 'शेल्फ कोड', required: true, maxLength: 40 },
      { name: 'wing_or_floor', label: 'Wing / Floor', labelHi: 'विंग / मंज़िल', maxLength: 80 },
      { name: 'capacity', label: 'Capacity', labelHi: 'क्षमता', type: 'number', min: 1, defaultValue: 50 },
      { name: 'notes', label: 'Notes', labelHi: 'टिप्पणी', maxLength: 255 },
      { name: 'is_active', label: 'Active', labelHi: 'सक्रिय', type: 'checkbox', defaultValue: true },
    ],
  },
  policies: {
    endpoint: 'member-policies/',
    label: 'Member Policy',
    labelHi: 'सदस्य नीति',
    columns: [
      { key: 'borrower_type_label', label: 'Member Type', labelHi: 'सदस्य प्रकार' },
      { key: 'max_books', label: 'Max Books', labelHi: 'अधिकतम पुस्तकें', mono: true },
      { key: 'loan_days', label: 'Loan Days', labelHi: 'उधार दिवस', mono: true },
      { key: 'max_renewals', label: 'Max Renewals', labelHi: 'अधिकतम नवीनीकरण', mono: true },
      { key: 'fine_per_day_inr', label: 'Fine / Day (₹)', labelHi: 'दैनिक जुर्माना (₹)', mono: true },
      { key: 'grace_days', label: 'Grace Days', labelHi: 'छूट दिवस', mono: true },
      { key: 'is_active', label: 'Status', labelHi: 'स्थिति' },
    ],
    fields: [
      {
        name: 'borrower_type',
        label: 'Borrower Type',
        labelHi: 'उधारकर्ता प्रकार',
        group: 'Borrowing Limits',
        groupHi: 'उधार सीमा',
        type: 'select',
        required: true,
        options: [
          { label: 'Student', value: 'student' },
          { label: 'Staff', value: 'staff' },
        ],
      },
      { name: 'max_books', label: 'Max Books', labelHi: 'अधिकतम पुस्तकें', group: 'Borrowing Limits', groupHi: 'उधार सीमा', type: 'number', required: true, min: 1, defaultValue: 3 },
      { name: 'loan_days', label: 'Loan Days', labelHi: 'उधार दिवस', group: 'Borrowing Limits', groupHi: 'उधार सीमा', type: 'number', required: true, min: 1, defaultValue: 14 },
      { name: 'max_renewals', label: 'Max Renewals', labelHi: 'अधिकतम नवीनीकरण', group: 'Borrowing Limits', groupHi: 'उधार सीमा', type: 'number', required: true, min: 0, defaultValue: 2 },
      { name: 'fine_per_day_inr', label: 'Fine per Day (INR)', labelHi: 'दैनिक जुर्माना (₹)', group: 'Overdue & Fine Rules', groupHi: 'विलंब व जुर्माना नियम', type: 'number', required: true, min: 0, step: '0.01', defaultValue: '5.00' },
      { name: 'grace_days', label: 'Grace Days', labelHi: 'छूट दिवस', group: 'Overdue & Fine Rules', groupHi: 'विलंब व जुर्माना नियम', type: 'number', required: true, min: 0, defaultValue: 0 },
      { name: 'notes', label: 'Notes', labelHi: 'टिप्पणी', group: 'Notes & Status', groupHi: 'टिप्पणी व स्थिति', maxLength: 255 },
      { name: 'is_active', label: 'Active', labelHi: 'सक्रिय', group: 'Notes & Status', groupHi: 'टिप्पणी व स्थिति', type: 'checkbox', defaultValue: true },
    ],
  },
};

const TAB_ITEMS: Array<{ id: MasterTab; label: string; labelHi: string }> = [
  { id: 'authors', label: 'Authors', labelHi: 'लेखक' },
  { id: 'publishers', label: 'Publishers', labelHi: 'प्रकाशक' },
  { id: 'distributors', label: 'Distributors', labelHi: 'वितरक' },
  { id: 'classifications', label: 'Classifications', labelHi: 'वर्गीकरण' },
  { id: 'accessions', label: 'Accession Master', labelHi: 'अभिग्रहण मास्टर' },
  { id: 'languages', label: 'Languages', labelHi: 'भाषाएँ' },
  { id: 'racks', label: 'Rack / Shelf', labelHi: 'रैक / शेल्फ' },
  { id: 'policies', label: 'Member Policy', labelHi: 'सदस्य नीति' },
  { id: 'barcode', label: 'Barcode Setup', labelHi: 'बारकोड सेटअप' },
];

export function LibraryMastersView({
  scope,
  canCreate,
  canEdit,
}: {
  scope: string;
  canCreate: boolean;
  canEdit: boolean;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const [activeTab, setActiveTab] = useState<MasterTab>('authors');

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
        {TAB_ITEMS.map((tab) => (
          <VFButton
            key={tab.id}
            size="sm"
            className="h-8 rounded-[4px]"
            variant={activeTab === tab.id ? 'primary' : 'outline'}
            onClick={() => setActiveTab(tab.id)}
          >
            {tr(tab.label, tab.labelHi)}
          </VFButton>
        ))}
      </div>

      {activeTab === 'barcode' ? (
        <BarcodeSetupPanel scope={scope} canEdit={canEdit} tr={tr} />
      ) : activeTab === 'accessions' ? (
        <AccessionMasterPanel scope={scope} canCreate={canCreate} canEdit={canEdit} tr={tr} />
      ) : (
        <GenericMasterPanel
          key={activeTab}
          scope={scope}
          tabKey={activeTab}
          config={MASTER_CONFIGS[activeTab]}
          canCreate={canCreate}
          canEdit={canEdit}
          tr={tr}
        />
      )}
    </div>
  );
}

function GenericMasterPanel({
  scope,
  tabKey,
  config,
  canCreate,
  canEdit,
  tr,
}: {
  scope: string;
  tabKey: string;
  config: MasterTabConfig;
  canCreate: boolean;
  canEdit: boolean;
  tr: (en: string, hi: string) => string;
}) {
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const q = useDebounce(search.trim());
  const [editing, setEditing] = useState<{ mode: 'create' | 'edit'; row?: AnyRow } | null>(null);
  const [deleting, setDeleting] = useState<AnyRow | null>(null);
  const [selectValues, setSelectValues] = useState<Record<string, string>>({});
  const [checkboxValues, setCheckboxValues] = useState<Record<string, boolean>>({});

  const queryKey = ['library-masters', scope, tabKey, q];
  const listQuery = useQuery({
    queryKey,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: AnyRow[] }>(base + config.endpoint, { signal, params: { q } })).data.results,
  });

  const saveMutation = useMutation({
    mutationFn: async ({ mode, id, payload }: { mode: 'create' | 'edit'; id?: string; payload: Record<string, unknown> }) => {
      if (mode === 'edit' && id) {
        return (await apiClient.patch(base + config.endpoint + id + '/', payload)).data;
      }
      return (await apiClient.post(base + config.endpoint, payload)).data;
    },
    onSuccess: () => {
      setEditing(null);
      void client.invalidateQueries({ queryKey: ['library-masters', scope, tabKey] });
      toast.success(tr('Master record saved.', 'मास्टर रिकॉर्ड सहेजा गया।'));
    },
    onError: () => {
      toast.error(tr('Could not save record. Check unique code/name and try again.', 'रिकॉर्ड सहेजा नहीं जा सका।'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(base + config.endpoint + id + '/');
    },
    onSuccess: () => {
      setDeleting(null);
      void client.invalidateQueries({ queryKey: ['library-masters', scope, tabKey] });
      toast.success(tr('Record deleted.', 'रिकॉर्ड हटाया गया।'));
    },
    onError: () => {
      toast.error(tr('Cannot delete record (it may be linked to books).', 'रिकॉर्ड हटाया नहीं जा सका।'));
    },
  });

  const openDrawer = (mode: 'create' | 'edit', row?: AnyRow) => {
    const nextSel: Record<string, string> = {};
    const nextChk: Record<string, boolean> = {};
    for (const f of config.fields) {
      if (f.type === 'select') {
        nextSel[f.name] = String((row?.[f.name] ?? f.options?.[0]?.value ?? '') || '');
      }
      if (f.type === 'checkbox') {
        nextChk[f.name] = row ? Boolean(row[f.name]) : Boolean(f.defaultValue ?? true);
      }
    }
    setSelectValues(nextSel);
    setCheckboxValues(nextChk);
    setEditing({ mode, row });
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editing) return;
    const fd = new FormData(e.currentTarget);
    const payload: Record<string, unknown> = {};
    for (const f of config.fields) {
      if (f.type === 'checkbox') {
        payload[f.name] = Boolean(checkboxValues[f.name]);
      } else if (f.type === 'select') {
        payload[f.name] = selectValues[f.name] ?? '';
      } else {
        const raw = String(fd.get(f.name) ?? '').trim();
        if (f.type === 'number') {
          payload[f.name] = raw === '' ? null : Number(raw);
        } else {
          payload[f.name] = raw;
        }
      }
    }
    saveMutation.mutate({ mode: editing.mode, id: editing.row?.id, payload });
  };

  const rows = listQuery.data ?? [];

  return (
    <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
      <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
        <div className="flex items-center gap-2">
          <VFSearchBar
            size="sm"
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            showShortcut={false}
            placeholder={tr('Search master records…', 'मास्टर रिकॉर्ड खोजें…')}
            className="w-60 sm:w-72"
          />
          <VFBadge variant="outline" className="h-8 inline-flex items-center px-2.5 font-mono text-[11px]">
            {tr(config.label, config.labelHi)} · {rows.length}
          </VFBadge>
        </div>
        {canCreate && (
          <VFButton
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => openDrawer('create')}
          >
            {tr('Add Record', 'रिकॉर्ड जोड़ें')}
          </VFButton>
        )}
      </div>

      {listQuery.isPending ? (
        <VFLoadingTable className="border-0 rounded-none" rows={5} cols={config.columns.length + (canEdit ? 1 : 0)} />
      ) : rows.length === 0 ? (
        <div className="p-8 flex-1 flex items-center justify-center">
          <VFEmptyState
            compact
            icon={<Layers className="h-5 w-5" />}
            title={tr('No records found.', 'कोई रिकॉर्ड नहीं मिला।')}
            description={tr('Create your first master record to organize the library catalog.', 'पुस्तकालय सूची व्यवस्थित करने के लिए रिकॉर्ड जोड़ें।')}
            primaryAction={canCreate ? { label: tr('Add Record', 'रिकॉर्ड जोड़ें'), onClick: () => openDrawer('create') } : undefined}
          />
        </div>
      ) : (
        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
          <VFTableHead>
            <VFTableRow>
              {config.columns.map((col) => (
                <VFTableHeaderCell key={col.key} sticky>
                  {tr(col.label, col.labelHi)}
                </VFTableHeaderCell>
              ))}
              {canEdit && (
                <VFTableHeaderCell sticky align="right">
                  {tr('Actions', 'कार्रवाई')}
                </VFTableHeaderCell>
              )}
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {rows.map((row) => (
              <VFTableRow key={row.id}>
                {config.columns.map((col) => {
                  const val = row[col.key];
                  if (col.key === 'is_active') {
                    return (
                      <VFTableCell key={col.key}>
                        <VFBadge variant={val ? 'success' : 'outline'}>
                          {val ? tr('Active', 'सक्रिय') : tr('Inactive', 'निष्क्रिय')}
                        </VFBadge>
                      </VFTableCell>
                    );
                  }
                  return (
                    <VFTableCell key={col.key} className={cn(col.mono && 'font-mono text-xs')}>
                      {val === null || val === undefined || val === '' ? '—' : String(val)}
                    </VFTableCell>
                  );
                })}
                {canEdit && (
                  <VFTableCell align="right">
                    <div className="inline-flex items-center gap-1">
                      <VFButton size="sm" variant="ghost" onClick={() => openDrawer('edit', row)}>
                        {tr('Edit', 'संपादित')}
                      </VFButton>
                      <VFButton
                        size="sm"
                        variant="ghost"
                        aria-label={tr('Delete', 'हटाएँ')}
                        onClick={() => setDeleting(row)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </VFButton>
                    </div>
                  </VFTableCell>
                )}
              </VFTableRow>
            ))}
          </VFTableBody>
        </VFTable>
      )}

      {editing && (
        <VFDrawer
          isOpen
          onClose={() => !saveMutation.isPending && setEditing(null)}
          title={editing.mode === 'create' ? tr('Add Record', 'रिकॉर्ड जोड़ें') : tr('Edit Record', 'रिकॉर्ड संपादित करें')}
          description={tr(config.label, config.labelHi)}
          footerActions={
            <>
              <VFButton size="sm" variant="outline" onClick={() => setEditing(null)} disabled={saveMutation.isPending}>
                {tr('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton size="sm" type="submit" form="library-master-form" isLoading={saveMutation.isPending}>
                {tr('Save', 'सहेजें')}
              </VFButton>
            </>
          }
        >
          <form id="library-master-form" onSubmit={handleSubmit}>
            <fieldset disabled={saveMutation.isPending} className="grid gap-4 p-4">
              {(() => {
                const renderField = (f: FieldConfig) => {
                  if (f.type === 'checkbox') {
                    return (
                      <VFCheckbox
                        key={f.name}
                        label={tr(f.label, f.labelHi)}
                        checked={Boolean(checkboxValues[f.name])}
                        onChange={(e) => setCheckboxValues((prev) => ({ ...prev, [f.name]: e.target.checked }))}
                      />
                    );
                  }
                  if (f.type === 'select') {
                    return (
                      <VFSelect
                        key={f.name}
                        size="sm"
                        label={tr(f.label, f.labelHi)}
                        required={f.required}
                        options={f.options ?? []}
                        value={selectValues[f.name] ?? ''}
                        onChange={(e) => setSelectValues((prev) => ({ ...prev, [f.name]: String(e.target.value) }))}
                      />
                    );
                  }
                  return (
                    <VFInput
                      key={f.name}
                      name={f.name}
                      label={tr(f.label, f.labelHi)}
                      type={f.type ?? 'text'}
                      required={f.required}
                      maxLength={f.maxLength}
                      min={f.min}
                      step={f.step}
                      defaultValue={
                        editing.row?.[f.name] !== undefined && editing.row?.[f.name] !== null
                          ? String(editing.row[f.name])
                          : f.defaultValue !== undefined
                            ? String(f.defaultValue)
                            : ''
                      }
                    />
                  );
                };

                const hasGroups = config.fields.some((f) => Boolean(f.group));
                if (!hasGroups) {
                  return config.fields.map(renderField);
                }
                const groups: Array<{ title: string; items: FieldConfig[] }> = [];
                for (const f of config.fields) {
                  const title = tr(f.group ?? 'General', f.groupHi ?? 'सामान्य');
                  const existing = groups.find((g) => g.title === title);
                  if (existing) existing.items.push(f);
                  else groups.push({ title, items: [f] });
                }
                return groups.map((g) => (
                  <div key={g.title} className="rounded-[4px] border border-border p-3 space-y-3 bg-muted/10">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                      {g.title}
                    </h4>
                    <div className="grid gap-3">{g.items.map(renderField)}</div>
                  </div>
                ));
              })()}
            </fieldset>
          </form>
        </VFDrawer>
      )}

      {deleting && (
        <VFConfirmDialog
          isOpen
          onClose={() => !deleteMutation.isPending && setDeleting(null)}
          title={tr('Delete master record?', 'मास्टर रिकॉर्ड हटाएँ?')}
          description={String(deleting.name ?? deleting.code ?? deleting.label ?? deleting.id)}
          confirmLabel={tr('Delete', 'हटाएँ')}
          cancelLabel={tr('Cancel', 'रद्द करें')}
          onConfirm={() => deleteMutation.mutate(deleting.id)}
          isLoading={deleteMutation.isPending}
        />
      )}
    </VFCard>
  );
}

function AccessionMasterPanel({
  scope,
  canCreate,
  canEdit,
  tr,
}: {
  scope: string;
  canCreate: boolean;
  canEdit: boolean;
  tr: (en: string, hi: string) => string;
}) {
  const client = useQueryClient();
  const [subMode, setSubMode] = useState<'register' | 'series'>('register');
  const [search, setSearch] = useState('');
  const q = useDebounce(search.trim());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [seriesDrawerOpen, setSeriesDrawerOpen] = useState(false);
  const [generatedNumber, setGeneratedNumber] = useState('');
  const [selectedSeriesId, setSelectedSeriesId] = useState('');
  const [selectedCondition, setSelectedCondition] = useState('good');

  const seriesQuery = useQuery({
    queryKey: ['library-masters', scope, 'accession-series'],
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: AnyRow[] }>(base + 'accession-series/', { signal })).data.results,
  });

  const accessionsQuery = useQuery({
    queryKey: ['library-masters', scope, 'accessions', q],
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: AnyRow[] }>(base + 'accessions/', { signal, params: { q } })).data.results,
  });

  const nextNumberMutation = useMutation({
    mutationFn: async (commit: boolean) =>
      (
        await apiClient.post<{ data: { accession_number: string; series_id?: string; prefix?: string; sequence_number?: number } }>(
          base + 'accessions/next-number/',
          { series_id: selectedSeriesId || null, commit },
        )
      ).data.data,
    onSuccess: (data) => {
      setGeneratedNumber(data.accession_number);
      void client.invalidateQueries({ queryKey: ['library-masters', scope, 'accession-series'] });
    },
    onError: () => toast.error(tr('Could not generate accession number.', 'अभिग्रहण संख्या नहीं बन सकी।')),
  });

  const createAccessionMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) =>
      (await apiClient.post(base + 'accessions/', payload)).data,
    onSuccess: () => {
      setDrawerOpen(false);
      setGeneratedNumber('');
      void client.invalidateQueries({ queryKey: ['library-masters', scope, 'accessions'] });
      toast.success(tr('Accession entry recorded.', 'अभिग्रहण प्रविष्टि दर्ज हुई।'));
    },
    onError: () => toast.error(tr('Could not save accession entry.', 'अभिग्रहण प्रविष्टि सहेजी नहीं जा सकी।')),
  });

  const createSeriesMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) =>
      (await apiClient.post(base + 'accession-series/', payload)).data,
    onSuccess: () => {
      setSeriesDrawerOpen(false);
      void client.invalidateQueries({ queryKey: ['library-masters', scope, 'accession-series'] });
      toast.success(tr('Accession series created.', 'अभिग्रहण श्रृंखला बनाई गई।'));
    },
    onError: () => toast.error(tr('Could not create accession series.', 'अभिग्रहण श्रृंखला नहीं बन सकी।')),
  });

  const seriesRows = seriesQuery.data ?? [];
  const accessionRows = accessionsQuery.data ?? [];

  return (
    <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
      <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
        <div className="flex items-center gap-2">
          <div className="inline-flex h-8 rounded-[4px] border border-border overflow-hidden bg-white">
            <button
              type="button"
              onClick={() => setSubMode('register')}
              className={cn(
                'px-3 text-xs font-semibold border-r border-border',
                subMode === 'register' ? 'bg-primary text-white' : 'bg-white text-slate-800 hover:bg-muted',
              )}
            >
              {tr('Accession Register', 'अभिग्रहण रजिस्टर')} ({accessionRows.length})
            </button>
            <button
              type="button"
              onClick={() => setSubMode('series')}
              className={cn(
                'px-3 text-xs font-semibold',
                subMode === 'series' ? 'bg-primary text-white' : 'bg-white text-slate-800 hover:bg-muted',
              )}
            >
              {tr('Numbering Series', 'श्रृंखला सेटअप')} ({seriesRows.length})
            </button>
          </div>
          {subMode === 'register' && (
            <VFSearchBar
              size="sm"
              value={search}
              onChange={setSearch}
              onSearch={setSearch}
              showShortcut={false}
              placeholder={tr('Search accession no, title, source…', 'अभिग्रहण संख्या या शीर्षक खोजें…')}
              className="w-60"
            />
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {canCreate && subMode === 'register' && (
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setGeneratedNumber('');
                setDrawerOpen(true);
              }}
            >
              {tr('New Accession', 'नया अभिग्रहण')}
            </VFButton>
          )}
          {canCreate && subMode === 'series' && (
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setSeriesDrawerOpen(true)}
            >
              {tr('New Series', 'नई श्रृंखला')}
            </VFButton>
          )}
        </div>
      </div>

      {subMode === 'series' ? (
        seriesRows.length === 0 ? (
          <div className="p-8 flex-1 flex items-center justify-center">
            <VFEmptyState
              compact
              icon={<Hash className="h-5 w-5" />}
              title={tr('No accession series configured.', 'कोई अभिग्रहण श्रृंखला नहीं मिली।')}
              description={tr('Create an accession numbering series to auto-generate register numbers.', 'अभिग्रहण संख्या स्वतः बनाने हेतु श्रृंखला जोड़ें।')}
            />
          </div>
        ) : (
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell sticky>{tr('Series Name', 'श्रृंखला नाम')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{tr('Prefix', 'उपसर्ग')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{tr('Padding', 'अंक')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{tr('Next Sequence', 'अगला क्रम')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{tr('Next Preview', 'पूर्वावलोकन')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {seriesRows.map((s) => (
                <VFTableRow key={s.id}>
                  <VFTableCell className="font-semibold">{String(s.name)}</VFTableCell>
                  <VFTableCell className="font-mono text-xs">{String(s.prefix)}</VFTableCell>
                  <VFTableCell className="font-mono text-xs">{String(s.padding)}</VFTableCell>
                  <VFTableCell className="font-mono text-xs">{String(s.next_sequence)}</VFTableCell>
                  <VFTableCell className="font-mono text-xs font-bold text-primary">{String(s.next_preview)}</VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )
      ) : accessionRows.length === 0 ? (
        <div className="p-8 flex-1 flex items-center justify-center">
          <VFEmptyState
            compact
            icon={<BookOpen className="h-5 w-5" />}
            title={tr('No accession entries yet.', 'अभी कोई अभिग्रहण प्रविष्टि नहीं है।')}
            description={tr('Record accession entries for newly acquired library books.', 'नई पुस्तकों के अभिग्रहण रिकॉर्ड दर्ज करें।')}
            primaryAction={canCreate ? { label: tr('New Accession', 'नया अभिग्रहण'), onClick: () => setDrawerOpen(true) } : undefined}
          />
        </div>
      ) : (
        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell sticky>{tr('Accession No', 'अभिग्रहण संख्या')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{tr('Book / Note', 'पुस्तक / विवरण')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{tr('Source', 'स्रोत')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{tr('Cost (₹)', 'मूल्य (₹)')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{tr('Condition', 'स्थिति')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{tr('Acquired On', 'प्राप्ति तिथि')}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {accessionRows.map((row) => (
              <VFTableRow key={row.id}>
                <VFTableCell className="font-mono text-xs font-bold">{String(row.accession_number)}</VFTableCell>
                <VFTableCell>{String(row.book_title || row.title_note || '—')}</VFTableCell>
                <VFTableCell>{String(row.source || '—')}</VFTableCell>
                <VFTableCell className="font-mono text-xs">₹{String(row.cost_inr ?? '0.00')}</VFTableCell>
                <VFTableCell>
                  <VFBadge variant={row.condition === 'good' ? 'success' : row.condition === 'damaged' ? 'danger' : 'outline'}>
                    {String(row.condition)}
                  </VFBadge>
                </VFTableCell>
                <VFTableCell className="font-mono text-xs">{String(row.acquired_on)}</VFTableCell>
              </VFTableRow>
            ))}
          </VFTableBody>
        </VFTable>
      )}

      {drawerOpen && (
        <VFDrawer
          isOpen
          onClose={() => !createAccessionMutation.isPending && setDrawerOpen(false)}
          title={tr('New Accession Entry', 'नई अभिग्रहण प्रविष्टि')}
          footerActions={
            <>
              <VFButton size="sm" variant="outline" onClick={() => setDrawerOpen(false)}>
                {tr('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton size="sm" type="submit" form="accession-entry-form" isLoading={createAccessionMutation.isPending}>
                {tr('Save', 'सहेजें')}
              </VFButton>
            </>
          }
        >
          <form
            id="accession-entry-form"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              createAccessionMutation.mutate({
                series: selectedSeriesId || null,
                accession_number: String(fd.get('accession_number') || '').trim(),
                title_note: String(fd.get('title_note') || '').trim(),
                source: String(fd.get('source') || 'Purchase').trim(),
                cost_inr: String(fd.get('cost_inr') || '0.00'),
                condition: selectedCondition,
              });
            }}
          >
            <div className="grid gap-3.5 p-4">
              {seriesRows.length > 0 && (
                <VFSelect
                  size="sm"
                  label={tr('Accession Series', 'अभिग्रहण श्रृंखला')}
                  options={[{ label: tr('Default Series', 'डिफ़ॉल्ट श्रृंखला'), value: '' }, ...seriesRows.map((s) => ({ label: `${s.name} (${s.prefix})`, value: s.id }))]}
                  value={selectedSeriesId}
                  onChange={(e) => setSelectedSeriesId(String(e.target.value))}
                />
              )}
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <VFInput
                    name="accession_number"
                    label={tr('Accession Number', 'अभिग्रहण संख्या')}
                    required
                    value={generatedNumber}
                    onChange={(e) => setGeneratedNumber(e.target.value)}
                    maxLength={60}
                  />
                </div>
                {canEdit && (
                  <VFButton
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-9 rounded-[4px]"
                    isLoading={nextNumberMutation.isPending}
                    onClick={() => nextNumberMutation.mutate(true)}
                  >
                    {tr('Auto-Generate', 'स्वतः बनाएँ')}
                  </VFButton>
                )}
              </div>
              <VFInput name="title_note" label={tr('Title / Description', 'शीर्षक / विवरण')} maxLength={200} />
              <VFInput name="source" label={tr('Source / Vendor', 'स्रोत / विक्रेता')} defaultValue="Purchase" maxLength={120} />
              <VFInput name="cost_inr" label={tr('Cost (INR)', 'मूल्य (₹)')} type="number" step="0.01" min={0} defaultValue="0.00" />
              <VFSelect
                size="sm"
                label={tr('Condition', 'स्थिति')}
                options={[
                  { label: tr('Good', 'अच्छा'), value: 'good' },
                  { label: tr('Fair', 'ठीक'), value: 'fair' },
                  { label: tr('Damaged', 'क्षतिग्रस्त'), value: 'damaged' },
                  { label: tr('Lost', 'गुम'), value: 'lost' },
                ]}
                value={selectedCondition}
                onChange={(e) => setSelectedCondition(String(e.target.value))}
              />
            </div>
          </form>
        </VFDrawer>
      )}

      {seriesDrawerOpen && (
        <VFDrawer
          isOpen
          onClose={() => !createSeriesMutation.isPending && setSeriesDrawerOpen(false)}
          title={tr('New Accession Series', 'नई अभिग्रहण श्रृंखला')}
          footerActions={
            <>
              <VFButton size="sm" variant="outline" onClick={() => setSeriesDrawerOpen(false)}>
                {tr('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton size="sm" type="submit" form="accession-series-form" isLoading={createSeriesMutation.isPending}>
                {tr('Save', 'सहेजें')}
              </VFButton>
            </>
          }
        >
          <form
            id="accession-series-form"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              createSeriesMutation.mutate({
                name: String(fd.get('name') || '').trim(),
                prefix: String(fd.get('prefix') || 'ACC-').trim(),
                padding: Number(fd.get('padding') || 5),
                next_sequence: Number(fd.get('next_sequence') || 1),
                description: String(fd.get('description') || '').trim(),
              });
            }}
          >
            <div className="grid gap-3.5 p-4">
              <VFInput name="name" label={tr('Series Name', 'श्रृंखला नाम')} required maxLength={100} />
              <VFInput name="prefix" label={tr('Prefix', 'उपसर्ग')} required defaultValue="ACC-" maxLength={20} />
              <VFInput name="padding" label={tr('Zero Padding', 'अंक लंबाई')} type="number" min={1} max={12} defaultValue={5} />
              <VFInput name="next_sequence" label={tr('Next Sequence', 'अगला क्रम')} type="number" min={1} defaultValue={1} />
              <VFInput name="description" label={tr('Description', 'विवरण')} maxLength={255} />
            </div>
          </form>
        </VFDrawer>
      )}
    </VFCard>
  );
}

function BarcodeSetupPanel({
  scope,
  canEdit,
  tr,
}: {
  scope: string;
  canEdit: boolean;
  tr: (en: string, hi: string) => string;
}) {
  const client = useQueryClient();
  const [allocatedCode, setAllocatedCode] = useState('');
  const [includeSchool, setIncludeSchool] = useState<boolean | null>(null);
  const [includeBranch, setIncludeBranch] = useState<boolean | null>(null);

  const setupQuery = useQuery({
    queryKey: ['library-masters', scope, 'barcode-setup'],
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{
          data: {
            id: string;
            prefix: string;
            format_pattern: string;
            padding: number;
            next_sequence: number;
            include_school_code: boolean;
            include_branch_code: boolean;
            preview: string;
          };
        }>(base + 'barcode-setup/', { signal })
      ).data.data,
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) =>
      (await apiClient.patch(base + 'barcode-setup/', payload)).data.data,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['library-masters', scope, 'barcode-setup'] });
      toast.success(tr('Barcode setup updated.', 'बारकोड सेटअप अपडेट हुआ।'));
    },
    onError: () => toast.error(tr('Could not update barcode setup.', 'बारकोड सेटअप सहेजा नहीं जा सका।')),
  });

  const allocateMutation = useMutation({
    mutationFn: async () =>
      (await apiClient.post<{ data: { barcode: string } }>(base + 'barcode-setup/allocate/', { commit: true })).data.data,
    onSuccess: (res) => {
      setAllocatedCode(res.barcode);
      void client.invalidateQueries({ queryKey: ['library-masters', scope, 'barcode-setup'] });
      toast.success(tr('Allocated barcode: ', 'आवंटित बारकोड: ') + res.barcode);
    },
    onError: () => toast.error(tr('Could not allocate barcode.', 'बारकोड आवंटित नहीं हो सका।')),
  });

  const setup = setupQuery.data;
  const schoolChecked = includeSchool ?? setup?.include_school_code ?? true;
  const branchChecked = includeBranch ?? setup?.include_branch_code ?? false;

  return (
    <VFCard
      className="flex-1 min-h-0 flex flex-col"
      title={tr('Library Barcode Setup', 'पुस्तकालय बारकोड सेटअप')}
      actions={
        setup && (
          <VFBadge variant="outline" className="font-mono text-xs">
            {tr('Preview:', 'पूर्वावलोकन:')} {setup.preview}
          </VFBadge>
        )
      }
      bodyClassName="p-4 overflow-y-auto"
    >
      {setupQuery.isPending || !setup ? (
        <VFLoadingTable rows={3} cols={2} />
      ) : (
        <form
          className="max-w-2xl space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            saveMutation.mutate({
              prefix: String(fd.get('prefix') || 'LIB').trim(),
              format_pattern: String(fd.get('format_pattern') || '{PREFIX}-{SCHOOL}-{SEQ}').trim(),
              padding: Number(fd.get('padding') || 5),
              next_sequence: Number(fd.get('next_sequence') || 1),
              include_school_code: schoolChecked,
              include_branch_code: branchChecked,
            });
          }}
        >
          <div className="rounded-[4px] border border-border p-3.5 space-y-3 bg-muted/10">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                {tr('1. Pattern & Prefix', '1. पैटर्न व उपसर्ग')}
              </h4>
              <p className="text-[11px] text-slate-500">
                {tr('Available tokens: {PREFIX}, {SCHOOL}, {BRANCH}, {SEQ}', 'उपलब्ध टोकन: {PREFIX}, {SCHOOL}, {BRANCH}, {SEQ}')}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <VFInput name="prefix" label={tr('Prefix', 'उपसर्ग')} defaultValue={setup.prefix} required maxLength={20} disabled={!canEdit} />
              <VFInput
                name="format_pattern"
                label={tr('Format Pattern', 'फ़ॉर्मेट पैटर्न')}
                defaultValue={setup.format_pattern}
                required
                maxLength={80}
                disabled={!canEdit}
              />
            </div>
          </div>

          <div className="rounded-[4px] border border-border p-3.5 space-y-3 bg-muted/10">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
              {tr('2. Sequence & Padding', '2. क्रम व अंक लंबाई')}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <VFInput name="padding" label={tr('Sequence Padding (1-12)', 'अंक लंबाई (1-12)')} type="number" min={1} max={12} defaultValue={setup.padding} required disabled={!canEdit} />
              <VFInput name="next_sequence" label={tr('Next Sequence', 'अगला क्रम')} type="number" min={1} defaultValue={setup.next_sequence} required disabled={!canEdit} />
            </div>
          </div>

          <div className="rounded-[4px] border border-border p-3.5 space-y-2.5 bg-muted/10">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
              {tr('3. Tenant Identifiers', '3. स्कूल व शाखा कोड')}
            </h4>
            <div className="flex flex-wrap gap-6 pt-0.5">
              <VFCheckbox
                label={tr('Include School Code', 'स्कूल कोड शामिल करें')}
                checked={schoolChecked}
                disabled={!canEdit}
                onChange={(e) => setIncludeSchool(e.target.checked)}
              />
              <VFCheckbox
                label={tr('Include Branch Code', 'शाखा कोड शामिल करें')}
                checked={branchChecked}
                disabled={!canEdit}
                onChange={(e) => setIncludeBranch(e.target.checked)}
              />
            </div>
          </div>
          <div className="flex items-center gap-2 pt-2 flex-wrap">
            {canEdit && (
              <>
                <VFButton type="submit" size="sm" className="h-8 rounded-[4px]" leftIcon={<Settings2 className="h-3.5 w-3.5" />} isLoading={saveMutation.isPending}>
                  {tr('Save Setup', 'सेटअप सहेजें')}
                </VFButton>
                <VFButton
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px]"
                  leftIcon={<Barcode className="h-3.5 w-3.5" />}
                  isLoading={allocateMutation.isPending}
                  onClick={() => allocateMutation.mutate()}
                >
                  {tr('Allocate Next Barcode', 'अगला बारकोड आवंटित करें')}
                </VFButton>
              </>
            )}
            {allocatedCode && (
              <VFBadge variant="success" className="font-mono text-xs">
                {allocatedCode}
              </VFBadge>
            )}
          </div>
        </form>
      )}
    </VFCard>
  );
}
