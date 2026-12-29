import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { useDebounce } from '@vidyafloww/hooks';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import { AlertTriangle, Barcode, CheckCircle2, ClipboardCheck, Plus, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../../hooks/useTranslation';

const base = '/operations/library/';

interface VerificationSession {
  id: string;
  session_code: string;
  title: string;
  started_on: string;
  completed_at: string | null;
  status: 'draft' | 'in_progress' | 'completed';
  notes: string;
  expected_titles: number;
  verified_titles: number;
  pending_titles: number;
  expected_copies: number;
  counted_copies: number;
  missing_copies: number;
  damaged_copies: number;
  variance_copies: number;
}

interface VerificationItem {
  id: string;
  book: string;
  isbn_or_code: string;
  title: string;
  author: string;
  category: string;
  rack_shelf: string;
  expected_copies: number;
  counted_copies: number;
  missing_copies: number;
  damaged_copies: number;
  variance: number;
  status: 'pending' | 'verified' | 'missing' | 'damaged' | 'discrepancy';
  scanned_at: string | null;
  notes: string;
}

export function LibraryVerificationView({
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
  const client = useQueryClient();

  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [createOpen, setCreateOpen] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [scanCode, setScanCode] = useState('');
  const [itemFilter, setItemFilter] = useState('all');
  const [search, setSearch] = useState('');
  const q = useDebounce(search.trim());
  const [editingItem, setEditingItem] = useState<VerificationItem | null>(null);
  const [itemStatus, setItemStatus] = useState<string>('');

  const sessionsQuery = useQuery({
    queryKey: ['library-verifications', scope],
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: VerificationSession[] }>(base + 'verifications/', { signal })).data.results,
  });

  const sessions = sessionsQuery.data ?? [];
  const activeSessionId = selectedSessionId || sessions[0]?.id || '';

  const detailQuery = useQuery({
    queryKey: ['library-verification-detail', scope, activeSessionId, itemFilter, q],
    enabled: Boolean(activeSessionId),
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{ data: VerificationSession; items: VerificationItem[] }>(
          base + `verifications/${activeSessionId}/`,
          {
            signal,
            params: {
              ...(itemFilter !== 'all' ? { status: itemFilter } : {}),
              ...(q ? { q } : {}),
            },
          },
        )
      ).data,
  });

  const createSessionMutation = useMutation({
    mutationFn: async (payload: { session_code?: string; title: string; notes?: string }) =>
      (await apiClient.post<{ data: VerificationSession }>(base + 'verifications/', payload)).data.data,
    onSuccess: (created) => {
      setCreateOpen(false);
      setSelectedSessionId(created.id);
      void client.invalidateQueries({ queryKey: ['library-verifications', scope] });
      toast.success(tr('Verification session started.', 'सत्यापन सत्र शुरू हुआ।'));
    },
    onError: () => toast.error(tr('Could not start verification session.', 'सत्यापन सत्र शुरू नहीं हो सका।')),
  });

  const recordMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) =>
      (await apiClient.post(base + `verifications/${activeSessionId}/record/`, payload)).data,
    onSuccess: () => {
      setEditingItem(null);
      setScanCode('');
      void client.invalidateQueries({ queryKey: ['library-verifications', scope] });
      void client.invalidateQueries({ queryKey: ['library-verification-detail', scope, activeSessionId] });
      toast.success(tr('Verification count recorded.', 'सत्यापन गणना दर्ज हुई।'));
    },
    onError: () => toast.error(tr('Book barcode not found in this session.', 'इस सत्र में पुस्तक बारकोड नहीं मिला।')),
  });

  const completeMutation = useMutation({
    mutationFn: async () =>
      (await apiClient.post(base + `verifications/${activeSessionId}/complete/`, {})).data,
    onSuccess: () => {
      setCompleteOpen(false);
      void client.invalidateQueries({ queryKey: ['library-verifications', scope] });
      void client.invalidateQueries({ queryKey: ['library-verification-detail', scope, activeSessionId] });
      toast.success(tr('Verification session completed & audited.', 'सत्यापन सत्र पूर्ण और ऑडिट किया गया।'));
    },
    onError: () => toast.error(tr('Could not complete verification session.', 'सत्यापन सत्र पूर्ण नहीं हो सका।')),
  });

  const activeSession = detailQuery.data?.data ?? sessions.find((s) => s.id === activeSessionId);
  const items = detailQuery.data?.items ?? [];
  const isCompleted = activeSession?.status === 'completed';

  const statusBadge = (st: VerificationItem['status']) => {
    switch (st) {
      case 'verified':
        return <VFBadge variant="success">{tr('Verified', 'सत्यापित')}</VFBadge>;
      case 'missing':
        return <VFBadge variant="danger">{tr('Missing', 'गुम')}</VFBadge>;
      case 'damaged':
        return <VFBadge variant="danger">{tr('Damaged', 'क्षतिग्रस्त')}</VFBadge>;
      case 'discrepancy':
        return <VFBadge variant="warning">{tr('Variance', 'अंतर')}</VFBadge>;
      default:
        return <VFBadge variant="outline">{tr('Pending', 'लंबित')}</VFBadge>;
    }
  };

  const handleQuickScan = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = scanCode.trim();
    if (!cleaned || !activeSessionId) return;
    recordMutation.mutate({ isbn_or_code: cleaned });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="flex items-center justify-between gap-2 flex-wrap shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          {sessions.length > 0 && (
            <div className="w-72">
              <VFSelect
                size="sm"
                options={sessions.map((s) => ({
                  label: `${s.session_code} — ${s.title} (${s.status})`,
                  value: s.id,
                }))}
                value={activeSessionId}
                onChange={(e) => setSelectedSessionId(String(e.target.value))}
              />
            </div>
          )}
          {activeSession && (
            <VFBadge variant={isCompleted ? 'success' : 'warning'} className="h-8 inline-flex items-center px-2.5">
              {isCompleted ? tr('Completed & Locked', 'पूर्ण एवं लॉक') : tr('In Progress', 'प्रगति पर')}
            </VFBadge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {canEdit && activeSession && !isCompleted && (
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 rounded-[4px]"
              leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}
              onClick={() => setCompleteOpen(true)}
            >
              {tr('Complete Verification', 'सत्यापन पूर्ण करें')}
            </VFButton>
          )}
          {canCreate && (
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setCreateOpen(true)}
            >
              {tr('New Verification Session', 'नया सत्यापन सत्र')}
            </VFButton>
          )}
        </div>
      </div>

      {activeSession && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
          <VFStatCard
            title={tr('Expected Copies', 'अपेक्षित प्रतियाँ')}
            value={`${activeSession.expected_copies} (${activeSession.expected_titles} ${tr('titles', 'शीर्षक')})`}
            accentColor="blue"
            icon={<ClipboardCheck className="h-[18px] w-[18px]" />}
          />
          <VFStatCard
            title={tr('Counted Copies', 'गिनती की गई प्रतियाँ')}
            value={String(activeSession.counted_copies)}
            accentColor="emerald"
            icon={<CheckCircle2 className="h-[18px] w-[18px]" />}
          />
          <VFStatCard
            title={tr('Missing / Damaged', 'गुम / क्षतिग्रस्त')}
            value={`${activeSession.missing_copies} / ${activeSession.damaged_copies}`}
            accentColor="rose"
            icon={<AlertTriangle className="h-[18px] w-[18px]" />}
          />
          <VFStatCard
            title={tr('Stock Variance', 'स्टॉक अंतर')}
            value={`${activeSession.variance_copies >= 0 ? '+' : ''}${activeSession.variance_copies}`}
            accentColor={activeSession.variance_copies === 0 ? 'indigo' : 'amber'}
            icon={<Barcode className="h-[18px] w-[18px]" />}
          />
        </div>
      )}

      {!activeSession ? (
        <VFCard className="flex-1 min-h-0 flex items-center justify-center">
          <VFEmptyState
            compact
            icon={<ClipboardCheck className="h-5 w-5" />}
            title={tr('No verification sessions yet.', 'अभी कोई सत्यापन सत्र नहीं है।')}
            description={tr('Start a physical stock-take session to verify catalog copies and record variances.', 'स्टॉक सत्यापन शुरू करें और अंतर दर्ज करें।')}
            primaryAction={canCreate ? { label: tr('New Verification Session', 'नया सत्यापन सत्र'), onClick: () => setCreateOpen(true) } : undefined}
          />
        </VFCard>
      ) : (
        <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
          <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-2 flex-wrap">
              <VFSearchBar
                size="sm"
                value={search}
                onChange={setSearch}
                onSearch={setSearch}
                showShortcut={false}
                placeholder={tr('Filter by title or ISBN…', 'शीर्षक या ISBN से खोजें…')}
                className="w-56"
              />
              {canEdit && !isCompleted && (
                <form onSubmit={handleQuickScan} className="flex items-center gap-1.5">
                  <VFInput
                    value={scanCode}
                    onChange={(e) => setScanCode(e.target.value)}
                    placeholder={tr('Scan barcode / ISBN to verify…', 'सत्यापित करने हेतु बारकोड स्कैन करें…')}
                    className="w-56 h-8"
                  />
                  <VFButton type="submit" size="sm" className="h-8 rounded-[4px]" isLoading={recordMutation.isPending}>
                    {tr('Verify Scan', 'स्कैन दर्ज करें')}
                  </VFButton>
                </form>
              )}
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {(['all', 'pending', 'verified', 'discrepancy', 'missing', 'damaged'] as const).map((st) => (
                <VFButton
                  key={st}
                  size="sm"
                  className="h-8 rounded-[4px]"
                  variant={itemFilter === st ? 'primary' : 'outline'}
                  onClick={() => setItemFilter(st)}
                >
                  {st === 'all'
                    ? tr('All', 'सभी')
                    : st === 'pending'
                      ? tr('Pending', 'लंबित')
                      : st === 'verified'
                        ? tr('Verified', 'सत्यापित')
                        : st === 'discrepancy'
                          ? tr('Variance', 'अंतर')
                          : st === 'missing'
                            ? tr('Missing', 'गुम')
                            : tr('Damaged', 'क्षतिग्रस्त')}
                </VFButton>
              ))}
            </div>
          </div>

          {detailQuery.isPending ? (
            <VFLoadingTable className="border-0 rounded-none" rows={5} cols={7} />
          ) : items.length === 0 ? (
            <div className="p-8 flex-1 flex items-center justify-center">
              <VFEmptyState
                compact
                title={tr('No verification items match this filter.', 'इस फ़िल्टर से कोई आइटम नहीं मिला।')}
                description={tr('Try switching the status filter or clearing the search query.', 'स्थिति फ़िल्टर बदलें या खोज साफ़ करें।')}
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{tr('Book', 'पुस्तक')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Rack / Shelf', 'रैक / शेल्फ')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('Expected', 'अपेक्षित')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('Counted', 'गिनती')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('Missing / Damaged', 'गुम / क्षतिग्रस्त')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('Variance', 'अंतर')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                  {canEdit && !isCompleted && <VFTableHeaderCell sticky align="right">{tr('Actions', 'कार्रवाई')}</VFTableHeaderCell>}
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {items.map((item) => (
                  <VFTableRow key={item.id}>
                    <VFTableCell>
                      <span className="font-bold text-slate-950 block">{item.title}</span>
                      <span className="font-mono text-[11px] text-slate-600">{item.isbn_or_code}</span>
                    </VFTableCell>
                    <VFTableCell className="font-mono text-xs">{item.rack_shelf || '—'}</VFTableCell>
                    <VFTableCell align="center" className="font-mono">{item.expected_copies}</VFTableCell>
                    <VFTableCell align="center" className="font-mono font-bold">{item.counted_copies}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs">
                      {item.missing_copies} / {item.damaged_copies}
                    </VFTableCell>
                    <VFTableCell
                      align="center"
                      className={
                        item.variance < 0
                          ? 'font-mono font-bold text-rose-700'
                          : item.variance > 0
                            ? 'font-mono font-bold text-amber-700'
                            : 'font-mono font-bold text-slate-600'
                      }
                    >
                      {item.variance >= 0 ? `+${item.variance}` : item.variance}
                    </VFTableCell>
                    <VFTableCell>{statusBadge(item.status)}</VFTableCell>
                    {canEdit && !isCompleted && (
                      <VFTableCell align="right">
                        <VFButton
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setItemStatus('');
                            setEditingItem(item);
                          }}
                        >
                          {tr('Record', 'दर्ज करें')}
                        </VFButton>
                      </VFTableCell>
                    )}
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}

      {createOpen && (
        <VFDrawer
          isOpen
          onClose={() => !createSessionMutation.isPending && setCreateOpen(false)}
          title={tr('Start Stock Verification Session', 'स्टॉक सत्यापन सत्र शुरू करें')}
          footerActions={
            <>
              <VFButton size="sm" variant="outline" onClick={() => setCreateOpen(false)}>
                {tr('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton size="sm" type="submit" form="verification-create-form" isLoading={createSessionMutation.isPending}>
                {tr('Start Session', 'सत्र शुरू करें')}
              </VFButton>
            </>
          }
        >
          <form
            id="verification-create-form"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              createSessionMutation.mutate({
                session_code: String(fd.get('session_code') || '').trim(),
                title: String(fd.get('title') || 'Physical Stock Verification').trim(),
                notes: String(fd.get('notes') || '').trim(),
              });
            }}
          >
            <div className="grid gap-3.5 p-4">
              <VFInput name="session_code" label={tr('Session Code (optional)', 'सत्र कोड (वैकल्पिक)')} maxLength={40} placeholder="VER-2026-01" />
              <VFInput name="title" label={tr('Session Title', 'सत्र शीर्षक')} required defaultValue="Annual Physical Stock Verification" maxLength={160} />
              <VFInput name="notes" label={tr('Notes', 'टिप्पणी')} maxLength={255} />
            </div>
          </form>
        </VFDrawer>
      )}

      {editingItem && (
        <VFDrawer
          isOpen
          onClose={() => !recordMutation.isPending && setEditingItem(null)}
          title={tr('Record Book Verification', 'पुस्तक सत्यापन दर्ज करें')}
          description={`${editingItem.title} (${editingItem.isbn_or_code})`}
          footerActions={
            <>
              <VFButton size="sm" variant="outline" onClick={() => setEditingItem(null)}>
                {tr('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton size="sm" type="submit" form="verification-item-form" isLoading={recordMutation.isPending}>
                {tr('Save Count', 'गणना सहेजें')}
              </VFButton>
            </>
          }
        >
          <form
            id="verification-item-form"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              recordMutation.mutate({
                book_id: editingItem.book,
                counted_copies: Number(fd.get('counted_copies') || 0),
                missing_copies: Number(fd.get('missing_copies') || 0),
                damaged_copies: Number(fd.get('damaged_copies') || 0),
                status: itemStatus,
                notes: String(fd.get('notes') || '').trim(),
              });
            }}
          >
            <div className="grid gap-3.5 p-4">
              <VFInput
                name="counted_copies"
                label={tr('Counted Copies', 'गिनती की गई प्रतियाँ')}
                type="number"
                min={0}
                required
                defaultValue={editingItem.counted_copies || editingItem.expected_copies}
              />
              <VFInput
                name="missing_copies"
                label={tr('Missing Copies', 'गुम प्रतियाँ')}
                type="number"
                min={0}
                defaultValue={editingItem.missing_copies}
              />
              <VFInput
                name="damaged_copies"
                label={tr('Damaged Copies', 'क्षतिग्रस्त प्रतियाँ')}
                type="number"
                min={0}
                defaultValue={editingItem.damaged_copies}
              />
              <VFSelect
                size="sm"
                label={tr('Status Override (optional)', 'स्थिति (वैकल्पिक)')}
                options={[
                  { label: tr('Auto-detect from counts', 'स्वतः निर्धारित'), value: '' },
                  { label: tr('Verified', 'सत्यापित'), value: 'verified' },
                  { label: tr('Discrepancy', 'अंतर'), value: 'discrepancy' },
                  { label: tr('Missing', 'गुम'), value: 'missing' },
                  { label: tr('Damaged', 'क्षतिग्रस्त'), value: 'damaged' },
                ]}
                value={itemStatus}
                onChange={(e) => setItemStatus(String(e.target.value))}
              />
              <VFInput name="notes" label={tr('Audit Notes', 'ऑडिट टिप्पणी')} defaultValue={editingItem.notes} maxLength={255} />
            </div>
          </form>
        </VFDrawer>
      )}

      {completeOpen && activeSession && (
        <VFConfirmDialog
          isOpen
          onClose={() => !completeMutation.isPending && setCompleteOpen(false)}
          title={tr('Complete & Lock Verification Session?', 'सत्यापन सत्र पूर्ण और लॉक करें?')}
          description={tr(
            `Expected ${activeSession.expected_copies} copies, counted ${activeSession.counted_copies} copies (Missing: ${activeSession.missing_copies}, Damaged: ${activeSession.damaged_copies}, Net variance: ${activeSession.variance_copies >= 0 ? '+' : ''}${activeSession.variance_copies}, Pending titles: ${activeSession.pending_titles}). Completed sessions are locked and cannot be edited.`,
            `अपेक्षित ${activeSession.expected_copies} प्रतियाँ, गिनती ${activeSession.counted_copies} प्रतियाँ (गुम: ${activeSession.missing_copies}, क्षतिग्रस्त: ${activeSession.damaged_copies}, शुद्ध अंतर: ${activeSession.variance_copies >= 0 ? '+' : ''}${activeSession.variance_copies}, लंबित शीर्षक: ${activeSession.pending_titles})। पूर्ण सत्र लॉक हो जाते हैं और संपादित नहीं किए जा सकते।`,
          )}
          confirmLabel={tr('Complete & Lock', 'पूर्ण और लॉक करें')}
          cancelLabel={tr('Cancel', 'रद्द करें')}
          onConfirm={() => completeMutation.mutate()}
          isLoading={completeMutation.isPending}
        />
      )}
    </div>
  );
}
