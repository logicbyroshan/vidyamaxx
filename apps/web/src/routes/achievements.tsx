import * as React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { splitClassSection } from '@vidyafloww/utils';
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
import { Plus, Trash2 } from 'lucide-react';
import { showToast } from '../layouts/ToastContainer';
import { useTranslation } from '../hooks/useTranslation';

export const Route = createFileRoute('/achievements')({
  component: AchievementsPage,
});

interface Achievement {
  id: string;
  title: string;
  recipient_type: 'student' | 'staff' | 'team';
  recipient_name: string;
  recipient_code: string;
  class_or_dept: string;
  category: string;
  level: string;
  award_rank: string;
  event_name: string;
  achieved_date: string;
}

function AchievementsPage() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();

  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState('');
  const [levelFilter, setLevelFilter] = React.useState('');
  const [isOpen, setIsOpen] = React.useState(false);
  const [deleteId, setDeleteId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({
    title: '',
    recipient_type: 'student' as 'student' | 'staff' | 'team',
    recipient_name: '',
    class_or_dept: '',
    category: 'Academic',
    level: 'school',
    award_rank: '1st Place',
    event_name: '',
    achieved_date: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const query = useQuery({
    queryKey: ['campus-life-achievements', page, search, levelFilter],
    queryFn: async ({ signal }) => {
      const qs = new URLSearchParams({ page: String(page), page_size: '20' });
      if (search.trim()) qs.set('q', search.trim());
      if (levelFilter) qs.set('level', levelFilter);
      return (await apiClient.get<{ results: Achievement[]; count: number }>(`/campus-life/achievements/?${qs}`, { signal })).data;
    },
  });

  const rows = query.data?.results ?? [];
  const totalCount = query.data?.count ?? 0;

  const handleSave = async () => {
    if (!form.title.trim() || !form.recipient_name.trim()) {
      showToast({ type: 'error', title: tr('Title and recipient name are required.', 'शीर्षक और नाम आवश्यक हैं।') });
      return;
    }
    try {
      await apiClient.post('/campus-life/achievements/', form);
      showToast({ type: 'success', title: tr('Achievement added.', 'उपलब्धि जोड़ी गई।') });
      setIsOpen(false);
      setForm({ title: '', recipient_type: 'student', recipient_name: '', class_or_dept: '', category: 'Academic', level: 'school', award_rank: '1st Place', event_name: '', achieved_date: new Date().toISOString().slice(0, 10), notes: '' });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-achievements'] });
    } catch {
      showToast({ type: 'error', title: tr('Could not save achievement.', 'उपलब्धि सहेजी नहीं जा सकी।') });
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await apiClient.delete(`/campus-life/achievements/${deleteId}/`);
      showToast({ type: 'success', title: tr('Achievement removed.', 'रिकॉर्ड हटाया गया।') });
      setDeleteId(null);
      await queryClient.invalidateQueries({ queryKey: ['campus-life-achievements'] });
    } catch {
      showToast({ type: 'error', title: tr('Could not delete achievement.', 'रिकॉर्ड हटाया नहीं जा सका।') });
    }
  };

  return (
    <VFPageContainer className="space-y-2 p-2">
      <VFPageToolbar>
        <div className="min-w-0">
          <h1 className="text-sm font-bold text-foreground truncate">{tr('Achievements & Awards', 'उपलब्धियाँ व पुरस्कार')}</h1>
          <p className="text-[11px] text-muted-foreground truncate">
            {tr('Institutional hall of fame for student, staff, and team awards.', 'छात्र, स्टाफ व टीम पुरस्कारों का रिकॉर्ड।')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <VFSelect
            value={levelFilter}
            onChange={(e) => {
              setLevelFilter(String(e.target.value));
              setPage(1);
            }}
            className="h-8 w-36 rounded-[4px] text-xs"
            options={[
              { value: '', label: tr('All Levels', 'सभी स्तर') },
              { value: 'school', label: tr('School', 'विद्यालय') },
              { value: 'district', label: tr('District', 'जिला') },
              { value: 'state', label: tr('State', 'राज्य') },
              { value: 'national', label: tr('National', 'राष्ट्रीय') },
              { value: 'international', label: tr('International', 'अंतर्राष्ट्रीय') },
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
            placeholder={tr('Search award, student, event...', 'पुरस्कार, नाम खोजें...')}
            className="w-56"
          />
          <VFButton size="sm" className="h-8 rounded-[4px]" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setIsOpen(true)}>
            {tr('Add Award', 'पुरस्कार जोड़ें')}
          </VFButton>
        </div>
      </VFPageToolbar>

      <VFCard bodyClassName="p-2 space-y-2">
        {query.isLoading ? (
          <VFLoadingTable rows={6} cols={6} />
        ) : rows.length === 0 ? (
          <VFEmptyState
            compact
            title={tr('No achievements logged yet', 'अभी कोई उपलब्धि दर्ज नहीं है')}
            description={tr('Click "Add Award" to record a student, staff, or team milestone.', 'नई उपलब्धि जोड़ने के लिए "पुरस्कार जोड़ें" दबाएँ।')}
          />
        ) : (
          <div className="space-y-2">
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Award Title', 'पुरस्कार शीर्षक')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Recipient', 'विजेता')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Class / Dept', 'कक्षा / विभाग')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Section', 'सेक्शन')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Category', 'श्रेणी')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Level', 'स्तर')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Rank', 'स्थान')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Date', 'तिथि')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Action', 'कार्य')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {rows.map((r) => {
                  const cs = r.recipient_type === 'student' ? splitClassSection(r.class_or_dept) : { className: r.class_or_dept || '—', section: '—' };
                  return (
                    <VFTableRow key={r.id}>
                      <VFTableCell className="font-semibold text-foreground">{r.title}</VFTableCell>
                      <VFTableCell className="text-xs">{r.recipient_name}</VFTableCell>
                      <VFTableCell align="center" className="text-xs">{cs.className}</VFTableCell>
                      <VFTableCell align="center" className="text-xs text-muted-foreground">{cs.section}</VFTableCell>
                      <VFTableCell align="center"><VFBadge size="md" variant="outline">{r.category}</VFBadge></VFTableCell>
                      <VFTableCell align="center"><VFBadge size="md" variant="info">{r.level}</VFBadge></VFTableCell>
                      <VFTableCell align="center"><VFBadge size="md" variant="success">{r.award_rank}</VFBadge></VFTableCell>
                      <VFTableCell align="center" className="text-xs tabular-nums">{r.achieved_date}</VFTableCell>
                      <VFTableCell align="right">
                        <VFButton size="icon" variant="outline" className="h-7 w-7 rounded-[4px]" onClick={() => setDeleteId(r.id)}>
                          <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                        </VFButton>
                      </VFTableCell>
                    </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
            <VFPagination currentPage={page} totalPages={Math.max(1, Math.ceil(totalCount / 20))} totalItems={totalCount} pageSize={20} onPageChange={setPage} />
          </div>
        )}
      </VFCard>

      <VFDrawer
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={tr('Add Achievement / Award', 'पुरस्कार / उपलब्धि जोड़ें')}
        bodyClassName="p-3 space-y-2"
        footerActions={
          <div className="flex justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={() => setIsOpen(false)}>{tr('Cancel', 'रद्द करें')}</VFButton>
            <VFButton size="sm" onClick={() => void handleSave()}>{tr('Save Award', 'सहेजें')}</VFButton>
          </div>
        }
      >
        <VFInput label={tr('Award Title', 'शीर्षक')} value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} />
        <VFSelect
          label={tr('Recipient Type', 'प्रकार')}
          value={form.recipient_type}
          onChange={(e) => setForm((p) => ({ ...p, recipient_type: String(e.target.value) as 'student' | 'staff' | 'team' }))}
          options={[
            { value: 'student', label: tr('Student', 'छात्र') },
            { value: 'staff', label: tr('Staff', 'स्टाफ') },
            { value: 'team', label: tr('Team / House', 'टीम') },
          ]}
        />
        <VFInput label={tr('Recipient Name', 'नाम')} value={form.recipient_name} onChange={(e) => setForm((p) => ({ ...p, recipient_name: e.target.value }))} />
        <VFInput label={tr('Class-Section / Dept', 'कक्षा / विभाग')} placeholder="10-A" value={form.class_or_dept} onChange={(e) => setForm((p) => ({ ...p, class_or_dept: e.target.value }))} />
        <div className="grid grid-cols-2 gap-2">
          <VFSelect
            label={tr('Category', 'श्रेणी')}
            value={form.category}
            onChange={(e) => setForm((p) => ({ ...p, category: String(e.target.value) }))}
            options={['Academic', 'Sports', 'Cultural', 'Olympiad', 'Leadership', 'Science & Tech'].map((c) => ({ value: c, label: c }))}
          />
          <VFSelect
            label={tr('Level', 'स्तर')}
            value={form.level}
            onChange={(e) => setForm((p) => ({ ...p, level: String(e.target.value) }))}
            options={['school', 'district', 'state', 'national', 'international'].map((l) => ({ value: l, label: l }))}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <VFInput label={tr('Award / Rank', 'स्थान / पदक')} value={form.award_rank} onChange={(e) => setForm((p) => ({ ...p, award_rank: e.target.value }))} />
          <VFInput type="date" label={tr('Date', 'तिथि')} value={form.achieved_date} onChange={(e) => setForm((p) => ({ ...p, achieved_date: e.target.value }))} />
        </div>
        <VFTextarea label={tr('Notes', 'विवरण')} rows={2} value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} />
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        onConfirm={() => void handleDelete()}
        title={tr('Delete achievement?', 'रिकॉर्ड हटाएँ?')}
        description={tr('This action cannot be undone.', 'यह क्रिया वापस नहीं हो सकती।')}
        confirmLabel={tr('Delete', 'हटाएँ')}
        variant="danger"
      />
    </VFPageContainer>
  );
}
