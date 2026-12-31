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
  VFSwitch,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import { Plus, Trash2 } from 'lucide-react';
import { showToast } from '../layouts/ToastContainer';
import { useTranslation } from '../hooks/useTranslation';

export const Route = createFileRoute('/canteen')({
  component: CanteenMenuPage,
});

interface MenuItem {
  id: string;
  day_of_week: string;
  meal_type: 'breakfast' | 'lunch' | 'snack';
  item_name: string;
  description: string;
  price_inr: string;
  is_veg: boolean;
  allergens: string;
  is_available: boolean;
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function CanteenMenuPage() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();

  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState('');
  const [dayFilter, setDayFilter] = React.useState('');
  const [isOpen, setIsOpen] = React.useState(false);
  const [deleteId, setDeleteId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({
    day_of_week: 'Monday',
    meal_type: 'lunch' as 'breakfast' | 'lunch' | 'snack',
    item_name: '',
    description: '',
    price_inr: '40',
    is_veg: true,
    allergens: '',
    is_available: true,
  });

  const query = useQuery({
    queryKey: ['campus-life-canteen', page, search, dayFilter],
    queryFn: async ({ signal }) => {
      const qs = new URLSearchParams({ page: String(page), page_size: '20' });
      if (search.trim()) qs.set('q', search.trim());
      if (dayFilter) qs.set('day_of_week', dayFilter);
      return (await apiClient.get<{ results: MenuItem[]; count: number }>(`/campus-life/canteen/?${qs}`, { signal })).data;
    },
  });

  const items = query.data?.results ?? [];
  const totalCount = query.data?.count ?? 0;

  const handleSave = async () => {
    if (!form.item_name.trim()) {
      showToast({ type: 'error', title: tr('Item name is required.', 'व्यंजन का नाम आवश्यक है।') });
      return;
    }
    try {
      await apiClient.post('/campus-life/canteen/', {
        ...form,
        price_inr: Number(form.price_inr) || 0,
      });
      showToast({ type: 'success', title: tr('Menu item added.', 'मेन्यू आइटम जोड़ा गया।') });
      setIsOpen(false);
      setForm({ day_of_week: 'Monday', meal_type: 'lunch', item_name: '', description: '', price_inr: '40', is_veg: true, allergens: '', is_available: true });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-canteen'] });
    } catch {
      showToast({ type: 'error', title: tr('Could not save menu item.', 'मेन्यू आइटम सहेजा नहीं जा सका।') });
    }
  };

  const toggleAvailability = async (item: MenuItem) => {
    try {
      await apiClient.patch(`/campus-life/canteen/${item.id}/`, { is_available: !item.is_available });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-canteen'] });
    } catch {
      showToast({ type: 'error', title: tr('Could not update availability.', 'उपलब्धता अपडेट नहीं हो सकी।') });
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await apiClient.delete(`/campus-life/canteen/${deleteId}/`);
      showToast({ type: 'success', title: tr('Menu item removed.', 'आइटम हटाया गया।') });
      setDeleteId(null);
      await queryClient.invalidateQueries({ queryKey: ['campus-life-canteen'] });
    } catch {
      showToast({ type: 'error', title: tr('Could not delete item.', 'आइटम हटाया नहीं जा सका।') });
    }
  };

  return (
    <VFPageContainer className="space-y-2 p-2">
      <VFPageToolbar>
        <div className="min-w-0">
          <h1 className="text-sm font-bold text-foreground truncate">{tr('Canteen & Meal Menu', 'कैंटीन व भोजन मेन्यू')}</h1>
          <p className="text-[11px] text-muted-foreground truncate">
            {tr('Manage weekly cafeteria menus, pricing, and dietary labels.', 'साप्ताहिक भोजन सूची, मूल्य और आहार जानकारी।')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <VFSelect
            value={dayFilter}
            onChange={(e) => {
              setDayFilter(String(e.target.value));
              setPage(1);
            }}
            className="h-8 w-36 rounded-[4px] text-xs"
            options={[
              { value: '', label: tr('All Days', 'सभी दिन') },
              ...DAYS.map((d) => ({ value: d, label: d })),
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
            placeholder={tr('Search meal item...', 'भोजन खोजें...')}
            className="w-52"
          />
          <VFButton size="sm" className="h-8 rounded-[4px]" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setIsOpen(true)}>
            {tr('Add Item', 'आइटम जोड़ें')}
          </VFButton>
        </div>
      </VFPageToolbar>

      <VFCard bodyClassName="p-2 space-y-2">
        {query.isLoading ? (
          <VFLoadingTable rows={6} cols={6} />
        ) : items.length === 0 ? (
          <VFEmptyState
            compact
            title={tr('No canteen items scheduled', 'कोई मेन्यू आइटम नहीं मिला')}
            description={tr('Click "Add Item" to build the weekly cafeteria schedule.', 'साप्ताहिक मेन्यू बनाने के लिए "आइटम जोड़ें" दबाएँ।')}
          />
        ) : (
          <div className="space-y-2">
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Day', 'दिन')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Meal', 'भोजन')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Item Name', 'व्यंजन')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Diet', 'प्रकार')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Price', 'मूल्य')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Allergens', 'एलर्जी')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Available', 'उपलब्ध')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Action', 'कार्य')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {items.map((item) => (
                  <VFTableRow key={item.id}>
                    <VFTableCell className="font-semibold text-foreground">{item.day_of_week}</VFTableCell>
                    <VFTableCell align="center"><VFBadge size="md" variant="outline">{item.meal_type}</VFBadge></VFTableCell>
                    <VFTableCell className="text-xs font-medium">{item.item_name}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge size="md" variant={item.is_veg ? 'success' : 'danger'}>
                        {item.is_veg ? tr('Veg', 'शाकाहारी') : tr('Non-Veg', 'मांसाहारी')}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell align="right" className="text-xs tabular-nums font-semibold">
                      ₹{Number(item.price_inr || 0).toFixed(0)}
                    </VFTableCell>
                    <VFTableCell className="text-xs text-muted-foreground">{item.allergens || '—'}</VFTableCell>
                    <VFTableCell align="center">
                      <VFSwitch label="" checked={item.is_available} onChange={() => void toggleAvailability(item)} />
                    </VFTableCell>
                    <VFTableCell align="right">
                      <VFButton size="icon" variant="outline" className="h-7 w-7 rounded-[4px]" onClick={() => setDeleteId(item.id)}>
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </VFButton>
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
        title={tr('Add Canteen Menu Item', 'नया मेन्यू आइटम जोड़ें')}
        bodyClassName="p-3 space-y-2"
        footerActions={
          <div className="flex justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={() => setIsOpen(false)}>{tr('Cancel', 'रद्द करें')}</VFButton>
            <VFButton size="sm" onClick={() => void handleSave()}>{tr('Save Item', 'सहेजें')}</VFButton>
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-2">
          <VFSelect
            label={tr('Day', 'दिन')}
            value={form.day_of_week}
            onChange={(e) => setForm((p) => ({ ...p, day_of_week: String(e.target.value) }))}
            options={DAYS.map((d) => ({ value: d, label: d }))}
          />
          <VFSelect
            label={tr('Meal Type', 'भोजन')}
            value={form.meal_type}
            onChange={(e) => setForm((p) => ({ ...p, meal_type: String(e.target.value) as 'breakfast' | 'lunch' | 'snack' }))}
            options={[
              { value: 'breakfast', label: tr('Breakfast', 'नाश्ता') },
              { value: 'lunch', label: tr('Lunch', 'दोपहर का भोजन') },
              { value: 'snack', label: tr('Evening Snack', 'शाम का नाश्ता') },
            ]}
          />
        </div>
        <VFInput label={tr('Item Name', 'व्यंजन')} value={form.item_name} onChange={(e) => setForm((p) => ({ ...p, item_name: e.target.value }))} />
        <VFInput label={tr('Description', 'विवरण')} value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
        <div className="grid grid-cols-2 gap-2">
          <VFInput type="number" label={tr('Price (INR)', 'मूल्य (₹)')} value={form.price_inr} onChange={(e) => setForm((p) => ({ ...p, price_inr: e.target.value }))} />
          <VFInput label={tr('Allergens', 'एलर्जी टैग')} value={form.allergens} onChange={(e) => setForm((p) => ({ ...p, allergens: e.target.value }))} />
        </div>
        <div className="flex items-center justify-between pt-1">
          <span className="text-xs font-medium text-foreground">{tr('Vegetarian Item', 'शाकाहारी')}</span>
          <VFSwitch label="" checked={form.is_veg} onChange={(e) => setForm((p) => ({ ...p, is_veg: e.target.checked }))} />
        </div>
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        onConfirm={() => void handleDelete()}
        title={tr('Delete menu item?', 'आइटम हटाएँ?')}
        description={tr('This action cannot be undone.', 'यह क्रिया वापस नहीं हो सकती।')}
        confirmLabel={tr('Delete', 'हटाएँ')}
        variant="danger"
      />
    </VFPageContainer>
  );
}
