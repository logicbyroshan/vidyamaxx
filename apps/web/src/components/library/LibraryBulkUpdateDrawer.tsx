import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCheckbox,
  VFDrawer,
  VFInput,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import { toast } from 'sonner';
import { useTranslation } from '../../hooks/useTranslation';

const base = '/operations/library/';

interface MasterOption {
  id: string;
  name?: string;
  code?: string;
  label?: string;
}

interface BulkFieldDiff {
  field: string;
  label: string;
  current: string;
  proposed: string;
}

interface BulkPreviewRow {
  book_id: string;
  isbn_or_code: string;
  title: string;
  status: 'ok' | 'error';
  before_total?: number;
  before_available?: number;
  after_total?: number;
  after_available?: number;
  on_loan_count?: number;
  ready_holds_count?: number;
  field_diffs?: BulkFieldDiff[];
  error?: string | null;
}

interface BulkPreviewResponse {
  dry_run: boolean;
  total_count: number;
  valid_count: number;
  invalid_count: number;
  updated_count: number;
  rows: BulkPreviewRow[];
}

export function LibraryBulkUpdateDrawer({
  isOpen,
  onClose,
  selectedBookIds,
  scope,
}: {
  isOpen: boolean;
  onClose: () => void;
  selectedBookIds: string[];
  scope: string;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const client = useQueryClient();

  const [category, setCategory] = useState('');
  const [edition, setEdition] = useState('');
  const [publicationYear, setPublicationYear] = useState('');
  const [totalCopies, setTotalCopies] = useState('');
  const [authorRef, setAuthorRef] = useState('');
  const [publisherRef, setPublisherRef] = useState('');
  const [classificationRef, setClassificationRef] = useState('');
  const [languageRef, setLanguageRef] = useState('');
  const [rackShelfRef, setRackShelfRef] = useState('');
  const [adjustDelta, setAdjustDelta] = useState(true);
  const [step, setStep] = useState<'edit' | 'review'>('edit');
  const [preview, setPreview] = useState<BulkPreviewResponse | null>(null);

  const authorsQ = useQuery({
    queryKey: ['library-masters', scope, 'authors-opt'],
    enabled: isOpen,
    queryFn: async () => (await apiClient.get<{ results: MasterOption[] }>(base + 'authors/')).data.results,
  });
  const publishersQ = useQuery({
    queryKey: ['library-masters', scope, 'publishers-opt'],
    enabled: isOpen,
    queryFn: async () => (await apiClient.get<{ results: MasterOption[] }>(base + 'publishers/')).data.results,
  });
  const classesQ = useQuery({
    queryKey: ['library-masters', scope, 'classifications-opt'],
    enabled: isOpen,
    queryFn: async () => (await apiClient.get<{ results: MasterOption[] }>(base + 'classifications/')).data.results,
  });
  const langsQ = useQuery({
    queryKey: ['library-masters', scope, 'languages-opt'],
    enabled: isOpen,
    queryFn: async () => (await apiClient.get<{ results: MasterOption[] }>(base + 'languages/')).data.results,
  });
  const racksQ = useQuery({
    queryKey: ['library-masters', scope, 'racks-opt'],
    enabled: isOpen,
    queryFn: async () => (await apiClient.get<{ results: MasterOption[] }>(base + 'racks/')).data.results,
  });

  const buildUpdatesPayload = () => {
    const updates: Record<string, unknown> = {};
    if (category.trim()) updates.category = category.trim();
    if (edition.trim()) updates.edition = edition.trim();
    if (publicationYear.trim()) updates.publication_year = Number(publicationYear.trim());
    if (totalCopies.trim() !== '') updates.total_copies = Number(totalCopies.trim());
    if (authorRef) updates.author_ref = authorRef;
    if (publisherRef) updates.publisher_ref = publisherRef;
    if (classificationRef) updates.classification_ref = classificationRef;
    if (languageRef) updates.language_ref = languageRef;
    if (rackShelfRef) updates.rack_shelf_ref = rackShelfRef;
    return updates;
  };

  const bulkMutation = useMutation({
    mutationFn: async (dryRun: boolean) => {
      const updates = buildUpdatesPayload();
      return (
        await apiClient.post<BulkPreviewResponse>(base + 'books/bulk-update/', {
          book_ids: selectedBookIds,
          updates,
          dry_run: dryRun,
          adjust_available_by_delta: adjustDelta,
        })
      ).data;
    },
    onSuccess: (data) => {
      setPreview(data);
      if (data.dry_run) {
        setStep('review');
      } else {
        void client.invalidateQueries({ queryKey: ['library-register', scope] });
        toast.success(
          tr(
            `Updated ${data.updated_count} book(s) atomically.`,
            `${data.updated_count} पुस्तकें सफलतापूर्वक अपडेट हुईं।`,
          ),
        );
        setStep('edit');
        setPreview(null);
        onClose();
      }
    },
    onError: () => {
      toast.error(tr('Bulk update validation failed. Review the preview errors.', 'बल्क अपडेट विफल रहा।'));
    },
  });

  const hasAnyField = Object.keys(buildUpdatesPayload()).length > 0;
  const handleClose = () => {
    if (bulkMutation.isPending) return;
    setStep('edit');
    setPreview(null);
    onClose();
  };

  return (
    <VFDrawer
      isOpen={isOpen}
      onClose={handleClose}
      title={
        step === 'review'
          ? tr('Bulk Book Update — Check & Confirm', 'थोक पुस्तक अपडेट — जाँचें और पुष्टि करें')
          : tr('Bulk Book Update', 'थोक पुस्तक अपडेट')
      }
      description={tr(`${selectedBookIds.length} book(s) selected`, `${selectedBookIds.length} पुस्तकें चयनित`)}
      footerActions={
        step === 'review' ? (
          <>
            <VFButton
              size="sm"
              variant="outline"
              onClick={() => setStep('edit')}
              disabled={bulkMutation.isPending}
            >
              {tr('Back to Edit', 'संपादन पर लौटें')}
            </VFButton>
            <VFButton
              size="sm"
              disabled={!preview || preview.invalid_count > 0 || !hasAnyField || bulkMutation.isPending}
              isLoading={bulkMutation.isPending}
              onClick={() => bulkMutation.mutate(false)}
            >
              {tr('Confirm & Apply', 'पुष्टि करें व लागू करें')}
            </VFButton>
          </>
        ) : (
          <>
            <VFButton size="sm" variant="outline" onClick={handleClose} disabled={bulkMutation.isPending}>
              {tr('Close', 'बंद करें')}
            </VFButton>
            <VFButton
              size="sm"
              disabled={!hasAnyField || selectedBookIds.length === 0 || bulkMutation.isPending}
              isLoading={bulkMutation.isPending}
              onClick={() => bulkMutation.mutate(true)}
            >
              {tr('Review Changes (Dry Run)', 'बदलाव जाँचें (Dry Run)')}
            </VFButton>
          </>
        )
      }
    >
      <div className="p-4 space-y-4">
        {step === 'edit' ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <VFInput
            label={tr('Category', 'श्रेणी')}
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPreview(null);
            }}
            placeholder={tr('Leave blank to keep', 'अपरिवर्तित रखने हेतु खाली छोड़ें')}
          />
          <VFInput
            label={tr('Edition', 'संस्करण')}
            value={edition}
            onChange={(e) => {
              setEdition(e.target.value);
              setPreview(null);
            }}
          />
          <VFInput
            label={tr('Publication Year', 'प्रकाशन वर्ष')}
            type="number"
            min={1400}
            max={2200}
            value={publicationYear}
            onChange={(e) => {
              setPublicationYear(e.target.value);
              setPreview(null);
            }}
          />
          <VFInput
            label={tr('Total Copies', 'कुल प्रतियाँ')}
            type="number"
            min={0}
            value={totalCopies}
            onChange={(e) => {
              setTotalCopies(e.target.value);
              setPreview(null);
            }}
          />
          <VFSelect
            size="sm"
            label={tr('Author Master', 'लेखक मास्टर')}
            options={[{ label: tr('— Keep Existing —', '— यथावत रखें —'), value: '' }, ...(authorsQ.data ?? []).map((o) => ({ label: o.name ?? '', value: o.id }))]}
            value={authorRef}
            onChange={(e) => {
              setAuthorRef(String(e.target.value));
              setPreview(null);
            }}
          />
          <VFSelect
            size="sm"
            label={tr('Publisher Master', 'प्रकाशक मास्टर')}
            options={[{ label: tr('— Keep Existing —', '— यथावत रखें —'), value: '' }, ...(publishersQ.data ?? []).map((o) => ({ label: o.name ?? '', value: o.id }))]}
            value={publisherRef}
            onChange={(e) => {
              setPublisherRef(String(e.target.value));
              setPreview(null);
            }}
          />
          <VFSelect
            size="sm"
            label={tr('Classification', 'वर्गीकरण')}
            options={[{ label: tr('— Keep Existing —', '— यथावत रखें —'), value: '' }, ...(classesQ.data ?? []).map((o) => ({ label: `${o.code} - ${o.name}`, value: o.id }))]}
            value={classificationRef}
            onChange={(e) => {
              setClassificationRef(String(e.target.value));
              setPreview(null);
            }}
          />
          <VFSelect
            size="sm"
            label={tr('Language', 'भाषा')}
            options={[{ label: tr('— Keep Existing —', '— यथावत रखें —'), value: '' }, ...(langsQ.data ?? []).map((o) => ({ label: o.name ?? '', value: o.id }))]}
            value={languageRef}
            onChange={(e) => {
              setLanguageRef(String(e.target.value));
              setPreview(null);
            }}
          />
          <VFSelect
            size="sm"
            label={tr('Rack / Shelf', 'रैक / शेल्फ')}
            options={[{ label: tr('— Keep Existing —', '— यथावत रखें —'), value: '' }, ...(racksQ.data ?? []).map((o) => ({ label: o.label ?? '', value: o.id }))]}
            value={rackShelfRef}
            onChange={(e) => {
              setRackShelfRef(String(e.target.value));
              setPreview(null);
            }}
          />
        </div>

              <VFCheckbox
                label={tr('Adjust available copies by total delta', 'कुल परिवर्तन के अनुसार उपलब्ध प्रतियाँ समायोजित करें')}
                checked={adjustDelta}
                onChange={(e) => {
                  setAdjustDelta(e.target.checked);
                  setPreview(null);
                }}
              />
            </>
          ) : (
            preview && (
              <div className="space-y-3">
                <div className="rounded-[4px] border border-border bg-muted/20 p-3 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-900">
                    {tr('Review before commit (Check your answers)', 'लागू करने से पहले बदलावों की समीक्षा करें')}
                  </div>
                  <p className="text-xs text-slate-600">
                    {preview.invalid_count > 0
                      ? tr(
                          'One or more books failed stock/hold validation. Go back to edit before confirming.',
                          'एक या अधिक पुस्तकों में स्टॉक/आरक्षण सत्यापन त्रुटि है। कृपया संपादन पर लौटें।',
                        )
                      : tr(
                          'All selected books passed stock and reservation checks. Confirm below to apply changes atomically.',
                          'सभी चयनित पुस्तकें स्टॉक और आरक्षण जांच में उत्तीर्ण हैं। लागू करने के लिए पुष्टि करें।',
                        )}
                  </p>
                  <div className="flex items-center gap-2 pt-1 flex-wrap">
                    <VFBadge variant="outline">
                      {tr('Selected', 'चयनित')}: {preview.total_count}
                    </VFBadge>
                    <VFBadge variant="success">
                      {tr('Valid', 'मान्य')}: {preview.valid_count}
                    </VFBadge>
                    {preview.invalid_count > 0 && (
                      <VFBadge variant="danger">
                        {tr('Blocked', 'अवरुद्ध')}: {preview.invalid_count}
                      </VFBadge>
                    )}
                  </div>
                </div>

                <VFTable containerClassName="max-h-80">
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell>{tr('Book', 'पुस्तक')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Current → Proposed Values', 'वर्तमान → प्रस्तावित मान')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Stock & Hold Check', 'स्टॉक व आरक्षण जांच')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {preview.rows.map((r) => (
                      <VFTableRow key={r.book_id}>
                        <VFTableCell>
                          <span className="font-semibold block text-xs">{r.title || r.book_id}</span>
                          <span className="font-mono text-[11px] text-slate-500">{r.isbn_or_code}</span>
                        </VFTableCell>
                        <VFTableCell className="text-xs space-y-0.5">
                          {(r.field_diffs ?? []).length > 0 ? (
                            (r.field_diffs ?? []).map((d) => (
                              <div key={d.field} className="leading-tight">
                                <span className="text-slate-500">{d.label}:</span>{' '}
                                <span className="line-through text-slate-400">{d.current}</span>{' '}
                                <span className="font-semibold text-slate-900">→ {d.proposed}</span>
                              </div>
                            ))
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </VFTableCell>
                        <VFTableCell className="font-mono text-xs">
                          <div>
                            {r.before_total !== undefined
                              ? `${r.before_available}/${r.before_total} → ${r.after_available}/${r.after_total}`
                              : '—'}
                          </div>
                          {(r.on_loan_count !== undefined || r.ready_holds_count !== undefined) && (
                            <div className="text-[11px] text-slate-500">
                              {tr('Loans', 'उधार')}: {r.on_loan_count ?? 0} · {tr('Holds', 'आरक्षण')}: {r.ready_holds_count ?? 0}
                            </div>
                          )}
                        </VFTableCell>
                        <VFTableCell>
                          {r.status === 'ok' ? (
                            <VFBadge variant="success">{tr('Ready', 'तैयार')}</VFBadge>
                          ) : (
                            <span className="text-xs text-rose-700 font-medium">{r.error}</span>
                          )}
                        </VFTableCell>
                      </VFTableRow>
                    ))}
                  </VFTableBody>
                </VFTable>
              </div>
            )
          )}
      </div>
    </VFDrawer>
  );
}
