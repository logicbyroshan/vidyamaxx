import * as React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
  VFPagination,
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTextarea,
} from '@vidyafloww/ui';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { showToast } from '../layouts/ToastContainer';
import { useTranslation } from '../hooks/useTranslation';

export const Route = createFileRoute('/lost-found')({
  component: LostFoundPage,
});

interface LostFoundItem {
  id: string;
  item_code: string;
  item_name: string;
  report_type: 'lost' | 'found';
  category: string;
  location: string;
  reported_date: string;
  reported_by: string;
  contact_phone: string;
  description: string;
  status: 'open' | 'claimed' | 'returned' | 'archived';
  claimed_by: string;
  handover_date: string | null;
}

function LostFoundPage() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();

  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState('');
  const [isOpen, setIsOpen] = React.useState(false);
  const [deleteId, setDeleteId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({
    item_name: '',
    report_type: 'found' as 'lost' | 'found',
    category: 'Bottle / Lunchbox',
    location: '',
    reported_by: '',
    contact_phone: '',
    description: '',
  });

  const query = useQuery({
    queryKey: ['campus-life-lost-found', page, search, typeFilter],
    queryFn: async ({ signal }) => {
      const qs = new URLSearchParams({ page: String(page), page_size: '20' });
      if (search.trim()) qs.set('q', search.trim());
      if (typeFilter) qs.set('report_type', typeFilter);
      return (await apiClient.get<{ results: LostFoundItem[]; count: number }>(`/campus-life/lost-found/?${qs}`, { signal })).data;
    },
  });

  const items = query.data?.results ?? [];
  const totalCount = query.data?.count ?? 0;

  const handleSave = async () => {
    if (!form.item_name.trim() || !form.reported_by.trim()) {
      showToast({ type: 'error', title: tr('Item name and reporter are required.', 'वस्तु और रिपोर्टर नाम आवश्यक हैं।') });
      return;
    }
    try {
      await apiClient.post('/campus-life/lost-found/', form);
      showToast({ type: 'success', title: tr('Item logged.', 'वस्तु दर्ज की गई।') });
      setIsOpen(false);
      setForm({ item_name: '', report_type: 'found', category: 'Bottle / Lunchbox', location: '', reported_by: '', contact_phone: '', description: '' });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-lost-found'] });
    } catch {
      showToast({ type: 'error', title: tr('Could not save item.', 'वस्तु सहेजी नहीं जा सकी।') });
    }
  };

  const markReturned = async (id: string) => {
    try {
      await apiClient.patch(`/campus-life/lost-found/${id}/`, {
        status: 'returned',
        handover_date: new Date().toISOString().slice(0, 10),
      });
      showToast({ type: 'success', title: tr('Marked as returned.', 'वापस की गई चिह्नित।') });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-lost-found'] });
    } catch {
      showToast({ type: 'error', title: tr('Could not update status.', 'स्थिति अपडेट नहीं हो सकी।') });
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await apiClient.delete(`/campus-life/lost-found/${deleteId}/`);
      showToast({ type: 'success', title: tr('Item removed.', 'रिकॉर्ड हटाया गया।') });
      setDeleteId(null);
      await queryClient.invalidateQueries({ queryKey: ['campus-life-lost-found'] });
    } catch {
      showToast({ type: 'error', title: tr('Could not delete item.', 'रिकॉर्ड हटाया नहीं जा सका।') });
    }
  };

  return (
    <VFPageContainer className="space-y-2 p-2">
      <VFPageToolbar>
        <div className="min-w-0">
          <h1 className="text-sm font-bold text-foreground truncate">{tr('Lost & Found Desk', 'खोया-पाया डेस्क')}</h1>
          <p className="text-[11px] text-muted-foreground truncate">
            {tr('Register campus belongings and track claim handovers.', 'कैंपस में खोई व पाई वस्तुओं का रिकॉर्ड।')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <VFSelect
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(String(e.target.value));
              setPage(1);
            }}
            className="h-8 w-32 rounded-[4px] text-xs"
            options={[
              { value: '', label: tr('All Types', 'सभी प्रकार') },
              { value: 'found', label: tr('Found', 'मिली वस्तु') },
              { value: 'lost', label: tr('Lost', 'खोई वस्तु') },
            ]}
          />
          <VFSearchBar
            value={search}
            onSearch={(v) => {
              setSearch(v);
              setPage(1);
            }}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder={tr('Search item or location...', 'वस्तु या स्थान खोजें...')}
            className="w-56"
          />
          <VFButton size="sm" className="h-8 rounded-[4px]" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setIsOpen(true)}>
            {tr('Log Item', 'वस्तु दर्ज करें')}
          </VFButton>
        </div>
      </VFPageToolbar>

      <VFCard bodyClassName="p-2 space-y-2">
        {query.isLoading ? (
          <VFLoadingTable rows={6} cols={6} />
        ) : items.length === 0 ? (
          <VFEmptyState
            compact
            title={tr('No lost & found items recorded', 'कोई रिकॉर्ड नहीं मिला')}
            description={tr('Click "Log Item" to record a lost or found belonging.', 'नई वस्तु दर्ज करने के लिए "वस्तु दर्ज करें" पर क्लिक करें।')}
          />
        ) : (
          <div className="space-y-2">
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Item', 'वस्तु')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Type', 'प्रकार')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Category', 'श्रेणी')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Location', 'स्थान')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Reported By', 'रिपोर्टर')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Date', 'तिथि')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Action', 'कार्य')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {items.map((item) => (
                  <VFTableRow key={item.id}>
                    <VFTableCell className="font-mono text-xs text-muted-foreground">{item.item_code}</VFTableCell>
                    <VFTableCell className="font-semibold text-foreground">{item.item_name}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge size="md" variant={item.report_type === 'found' ? 'info' : 'warning'}>
                        {item.report_type}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell className="text-xs">{item.category}</VFTableCell>
                    <VFTableCell className="text-xs text-muted-foreground">{item.location}</VFTableCell>
                    <VFTableCell className="text-xs">{item.reported_by}</VFTableCell>
                    <VFTableCell align="center" className="text-xs tabular-nums">{item.reported_date}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge size="md" variant={item.status === 'returned' ? 'success' : 'outline'}>
                        {item.status}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell align="right">
                      <div className="inline-flex items-center gap-1">
                        {item.status === 'open' && (
                          <VFButton
                            size="icon"
                            variant="outline"
                            className="h-7 w-7 rounded-[4px]"
                            title={tr('Mark returned', 'वापस चिह्नित करें')}
                            onClick={() => void markReturned(item.id)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          </VFButton>
                        )}
                        <VFButton size="icon" variant="outline" className="h-7 w-7 rounded-[4px]" onClick={() => setDeleteId(item.id)}>
                          <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                        </VFButton>
                      </div>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
            <VFPagination currentPage={page} totalPages={Math.max(1, Math.ceil(totalCount / 20))} totalItems={totalCount} pageSize={20} onPageChange={setPage} />
          </div>
        )}
      </VFCard>

      <VFDrawer
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={tr('Log Lost or Found Item', 'खोई / पाई वस्तु दर्ज करें')}
        bodyClassName="p-3 space-y-2"
        footerActions={
          <div className="flex justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={() => setIsOpen(false)}>{tr('Cancel', 'रद्द करें')}</VFButton>
            <VFButton size="sm" onClick={() => void handleSave()}>{tr('Save Item', 'सहेजें')}</VFButton>
          </div>
        }
      >
        <VFSelect
          label={tr('Type', 'प्रकार')}
          value={form.report_type}
          onChange={(e) => setForm((p) => ({ ...p, report_type: String(e.target.value) as 'lost' | 'found' }))}
          options={[
            { value: 'found', label: tr('Found Item', 'मिली वस्तु') },
            { value: 'lost', label: tr('Lost Item', 'खोई वस्तु') },
          ]}
        />
        <VFInput label={tr('Item Name', 'वस्तु का नाम')} value={form.item_name} onChange={(e) => setForm((p) => ({ ...p, item_name: e.target.value }))} />
        <VFSelect
          label={tr('Category', 'श्रेणी')}
          value={form.category}
          onChange={(e) => setForm((p) => ({ ...p, category: String(e.target.value) }))}
          options={['ID Card', 'Bottle / Lunchbox', 'Uniform', 'Books / Stationery', 'Electronics', 'Valuables', 'Other'].map((c) => ({ value: c, label: c }))}
        />
        <VFInput label={tr('Location', 'स्थान')} value={form.location} onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))} />
        <VFInput label={tr('Reported By', 'रिपोर्टर')} value={form.reported_by} onChange={(e) => setForm((p) => ({ ...p, reported_by: e.target.value }))} />
        <VFInput label={tr('Contact Phone', 'फ़ोन')} value={form.contact_phone} onChange={(e) => setForm((p) => ({ ...p, contact_phone: e.target.value }))} />
        <VFTextarea label={tr('Description', 'विवरण')} rows={2} value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        onConfirm={() => void handleDelete()}
        title={tr('Delete item?', 'रिकॉर्ड हटाएँ?')}
        description={tr('This action cannot be undone.', 'यह क्रिया वापस नहीं हो सकती।')}
        confirmLabel={tr('Delete', 'हटाएँ')}
        variant="danger"
      />
    </VFPageContainer>
  );
}
