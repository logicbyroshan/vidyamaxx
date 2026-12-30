import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFDrawer,
  VFInput,
  VFPersonPhoto,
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
import { splitClassSection } from '@vidyafloww/utils';
import {
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  Crown,
  Home,
  Pencil,
  Plus,
  Shield,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import {
  confirmAction,
  showCompletionModal,
  showErrorModal,
} from '../../lib/actionModal';

interface HouseSummaryRow {
  id?: string | null;
  house_name: string;
  code: string;
  color_hex: string;
  motto?: string;
  house_head_id?: string | null;
  house_head_name?: string;
  captain_name?: string;
  vice_captain_name?: string;
  total_students: number;
  active_students: number;
  male_count: number;
  female_count: number;
  other_count: number;
}

interface StaffOption {
  id: string;
  full_name: string;
  designation_title?: string;
}

interface ApiStudentRow {
  id: string;
  admission_number: string;
  full_name: string;
  class_section_label: string;
  current_roll_number: string;
  primary_guardian_name: string;
  house_name: string;
  gender: string;
  status: string;
  avatar_url?: string;
}

const PAGE_SIZE = 20;

const HOUSE_COLORS = [
  '#2563eb', // Blue
  '#dc2626', // Red
  '#059669', // Emerald
  '#d97706', // Amber
  '#7c3aed', // Violet
  '#0d9488', // Teal
  '#e11d48', // Rose
  '#4f46e5', // Indigo
];

export function StudentHousesView({ onUpdated }: { onUpdated?: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);

  const [selectedHouse, setSelectedHouse] = React.useState<string>('');
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);

  // Assign House Drawer
  const [assignDrawerOpen, setAssignDrawerOpen] = React.useState(false);
  const [targetHouse, setTargetHouse] = React.useState('');
  const [assigning, setAssigning] = React.useState(false);

  // Create / Edit House Drawer
  const [houseDrawerOpen, setHouseDrawerOpen] = React.useState(false);
  const [editingHouse, setEditingHouse] = React.useState<HouseSummaryRow | null>(null);
  const [hName, setHName] = React.useState('');
  const [hCode, setHCode] = React.useState('');
  const [hColor, setHColor] = React.useState('#2563eb');
  const [hMotto, setHMotto] = React.useState('');
  const [hHeadId, setHHeadId] = React.useState('');
  const [hCaptain, setHCaptain] = React.useState('');
  const [hViceCaptain, setHViceCaptain] = React.useState('');
  const [savingHouse, setSavingHouse] = React.useState(false);

  const housesQuery = useQuery({
    queryKey: ['student-house-report-full'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/students/reports/houses/');
      return extractApiList<HouseSummaryRow>(res.data);
    },
  });

  const staffQuery = useQuery({
    queryKey: ['student-houses-staff'],
    queryFn: async () => {
      const res = await apiClient.get(API_ENDPOINTS.STAFF.LIST);
      return extractApiList<StaffOption>(res);
    },
  });

  const studentsQuery = useQuery({
    queryKey: ['student-house-roster', selectedHouse, search, page],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        page,
        page_size: PAGE_SIZE,
      };
      if (selectedHouse) params.house = selectedHouse;
      if (search.trim()) params.search = search.trim();
      const res = await apiClient.get(API_ENDPOINTS.STUDENTS.LIST, { params });
      const rows = extractApiList<ApiStudentRow>(res);
      const payload = res.data as { count?: number; total_pages?: number };
      const count = typeof payload?.count === 'number' ? payload.count : rows.length;
      const totalPages =
        typeof payload?.total_pages === 'number'
          ? payload.total_pages
          : Math.max(1, Math.ceil(count / PAGE_SIZE));
      return { rows, count, totalPages };
    },
  });

  const houses = housesQuery.data ?? [];
  const configurableHouses = houses.filter((h) => h.house_name.toLowerCase() !== 'unassigned');
  const staffOptions = staffQuery.data ?? [];
  const rows = studentsQuery.data?.rows ?? [];
  const totalItems = studentsQuery.data?.count ?? 0;
  const totalPages = studentsQuery.data?.totalPages ?? 1;
  const startIdx = totalItems === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endIdx = Math.min(totalItems, page * PAGE_SIZE);

  const visibleIds = rows.map((r) => r.id);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['student-house-report-full'] });
    await queryClient.invalidateQueries({ queryKey: ['student-house-roster'] });
    await queryClient.invalidateQueries({ queryKey: ['students-overview-summary'] });
    onUpdated?.();
  };

  const openCreateHouse = () => {
    setEditingHouse(null);
    setHName('');
    setHCode('');
    setHColor(HOUSE_COLORS[configurableHouses.length % HOUSE_COLORS.length]);
    setHMotto('');
    setHHeadId('');
    setHCaptain('');
    setHViceCaptain('');
    setHouseDrawerOpen(true);
  };

  const openEditHouse = (h: HouseSummaryRow) => {
    setEditingHouse(h);
    setHName(h.house_name);
    setHCode(h.code);
    setHColor(h.color_hex || '#2563eb');
    setHMotto(h.motto || '');
    setHHeadId(h.house_head_id || '');
    setHCaptain(h.captain_name || '');
    setHViceCaptain(h.vice_captain_name || '');
    setHouseDrawerOpen(true);
  };

  const handleSaveHouse = async () => {
    if (!hName.trim()) {
      showErrorModal({
        title: t('House Name Required', 'हाउस नाम आवश्यक'),
        description: t('Please enter a house name.', 'कृपया हाउस का नाम दर्ज करें।'),
      });
      return;
    }
    setSavingHouse(true);
    const chosenStaff = staffOptions.find((s) => s.id === hHeadId);
    const payload = {
      name: hName.trim(),
      code: hCode.trim() || undefined,
      color_hex: hColor || '#2563eb',
      motto: hMotto.trim(),
      house_head_id: hHeadId || null,
      house_head_name: chosenStaff?.full_name || '',
      captain_name: hCaptain.trim(),
      vice_captain_name: hViceCaptain.trim(),
    };
    try {
      if (editingHouse?.id) {
        await apiClient.patch(`/api/v1/students/houses/${editingHouse.id}/`, payload);
      } else {
        await apiClient.post('/api/v1/students/houses/', payload);
      }
      setHouseDrawerOpen(false);
      await invalidateAll();
      showCompletionModal({
        title: editingHouse?.id ? t('House Updated', 'हाउस अपडेट हुआ') : t('House Created', 'हाउस बनाया गया'),
        description: t(`Saved ${hName.trim()} settings and leadership.`, `${hName.trim()} की जानकारी सहेजी गई।`),
      });
    } catch (err: any) {
      showErrorModal({
        title: t('Save Failed', 'सहेजने में त्रुटि'),
        description: err?.response?.data?.message || (err instanceof Error ? err.message : 'Unable to save house.'),
      });
    } finally {
      setSavingHouse(false);
    }
  };

  const handleDeleteHouse = async (h: HouseSummaryRow) => {
    if (!h.id) return;
    const ok = await confirmAction({
      title: t('Delete House?', 'हाउस हटाएँ?'),
      description: t(
        `Remove "${h.house_name}". Students in this house will become Unassigned.`,
        `"${h.house_name}" हटाएँ। इसके छात्र बिना हाउस के हो जाएँगे।`
      ),
      confirmLabel: t('Delete House', 'हटाएँ'),
      cancelLabel: t('Cancel', 'रद्द करें'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/api/v1/students/houses/${h.id}/`);
      if (selectedHouse.toLowerCase() === h.house_name.toLowerCase()) setSelectedHouse('');
      await invalidateAll();
    } catch (err) {
      showErrorModal({
        title: t('Delete Failed', 'हटाने में त्रुटि'),
        description: err instanceof Error ? err.message : 'Unable to delete house.',
      });
    }
  };

  const handleAssignHouse = async () => {
    if (selectedIds.length === 0 || !targetHouse) return;
    setAssigning(true);
    try {
      await apiClient.post('/api/v1/students/bulk-update/', {
        student_ids: selectedIds,
        updates: { house_name: targetHouse },
        dry_run: false,
        reason: `House assignment to ${targetHouse}`,
      });
      const movedCount = selectedIds.length;
      setSelectedIds([]);
      setAssignDrawerOpen(false);
      await invalidateAll();
      showCompletionModal({
        title: t('House Assigned', 'हाउस आवंटित हुआ'),
        description: t(`Moved ${movedCount} student(s) to ${targetHouse}.`, `${movedCount} छात्र ${targetHouse} में जोड़े गए।`),
      });
    } catch (err) {
      showErrorModal({
        title: t('Update Failed', 'अपडेट विफल'),
        description: err instanceof Error ? err.message : 'Unable to assign house.',
      });
    } finally {
      setAssigning(false);
    }
  };

  const selectedStudentsList = rows.filter((r) => selectedIds.includes(r.id));

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      {/* House Cards Grid with Leadership & Edit Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
        {housesQuery.isPending ? (
          [0, 1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-[4px] border border-border bg-white animate-pulse" />
          ))
        ) : (
          <>
            {houses.map((h) => {
              const isSelected = selectedHouse.toLowerCase() === h.house_name.toLowerCase();
              const color = h.color_hex || '#2563eb';
              const isUnassigned = h.house_name.toLowerCase() === 'unassigned';
              return (
                <div
                  key={h.house_name}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setSelectedHouse(isSelected ? '' : h.house_name);
                    setPage(1);
                    setSelectedIds([]);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setSelectedHouse(isSelected ? '' : h.house_name);
                      setPage(1);
                      setSelectedIds([]);
                    }
                  }}
                  className={cn(
                    'text-left rounded-[4px] border bg-white p-3 transition-all cursor-pointer flex flex-col gap-2 relative overflow-hidden',
                    isSelected
                      ? 'border-primary ring-1 ring-primary/30 bg-orange-50/20'
                      : 'border-border hover:border-slate-400'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-7 w-7 rounded-[4px] flex items-center justify-center shrink-0 text-white"
                        style={{ backgroundColor: color }}
                      >
                        <Home className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-black text-slate-950 truncate leading-tight">{h.house_name}</p>
                        <span className="font-mono text-[10px] font-bold text-muted-foreground">{h.code}</span>
                      </div>
                    </div>
                    {!isUnassigned && (
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => openEditHouse(h)}
                          className="h-6 w-6 rounded-[4px] border border-border bg-white hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center cursor-pointer"
                          title={t('Edit House & Head', 'हाउस व प्रमुख बदलें')}
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        {h.id && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteHouse(h)}
                            className="h-6 w-6 rounded-[4px] border border-border bg-white hover:bg-rose-50 hover:border-rose-300 text-rose-600 inline-flex items-center justify-center cursor-pointer"
                            title={t('Delete House', 'हाउस हटाएँ')}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {h.motto && (
                    <p className="text-[11px] text-muted-foreground truncate italic">"{h.motto}"</p>
                  )}

                  {!isUnassigned && (
                    <div className="space-y-1 text-[11px] bg-slate-50/80 rounded-[4px] border border-border/60 px-2 py-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-muted-foreground font-semibold shrink-0">
                          <UserCheck className="h-3 w-3 text-primary" />
                          {t('Head', 'प्रमुख')}
                        </span>
                        <span className="font-bold text-slate-900 truncate">
                          {h.house_head_name || t('Not set', 'तय नहीं')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-muted-foreground font-semibold shrink-0">
                          <Crown className="h-3 w-3 text-amber-600" />
                          {t('Captain', 'कप्तान')}
                        </span>
                        <span className="font-semibold text-slate-800 truncate">
                          {h.captain_name || '—'}
                        </span>
                      </div>
                      {h.vice_captain_name && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-muted-foreground font-semibold shrink-0">
                            <Shield className="h-3 w-3 text-slate-500" />
                            {t('Vice Capt.', 'उप-कप्तान')}
                          </span>
                          <span className="font-semibold text-slate-800 truncate">{h.vice_captain_name}</span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100 mt-auto">
                    <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                      <Users className="h-3.5 w-3.5 text-slate-500" />
                      <span className="font-mono">{h.total_students.toLocaleString('en-IN')}</span>
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      B: {h.male_count} · G: {h.female_count}
                    </span>
                  </div>
                </div>
              );
            })}
            <button
              type="button"
              onClick={openCreateHouse}
              className="min-h-[120px] rounded-[4px] border border-dashed border-slate-300 bg-slate-50/50 hover:bg-orange-50/40 hover:border-primary/60 p-3 flex flex-col items-center justify-center gap-1.5 text-xs font-bold text-slate-700 hover:text-primary transition-colors cursor-pointer"
            >
              <Plus className="h-5 w-5" />
              <span>{t('Add New House', 'नया हाउस जोड़ें')}</span>
            </button>
          </>
        )}
      </div>

      {/* Filter + Move Button + Paginated Table */}
      <VFCard className="flex-1 min-h-0 flex flex-col overflow-hidden" bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="p-2.5 border-b border-border bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <VFSearchBar
              size="sm"
              showShortcut={false}
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              onSearch={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder={t('Search student name or Adm No...', 'छात्र नाम या प्रवेश क्र. खोजें...')}
              className="w-60 sm:w-72"
            />
            <div className="w-44">
              <VFSelect
                size="sm"
                value={selectedHouse}
                onChange={(e) => {
                  setSelectedHouse(String(e.target.value));
                  setPage(1);
                  setSelectedIds([]);
                }}
                options={[
                  { value: '', label: t('All Houses', 'सभी हाउस') },
                  ...houses.map((h) => ({ value: h.house_name, label: `${h.house_name} (${h.total_students})` })),
                ]}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {selectedIds.length > 0 && (
              <VFButton
                size="sm"
                leftIcon={<ArrowRightLeft className="h-3.5 w-3.5" />}
                onClick={() => {
                  setTargetHouse(configurableHouses[0]?.house_name || '');
                  setAssignDrawerOpen(true);
                }}
              >
                {t(`Move to House (${selectedIds.length})`, `हाउस बदलें (${selectedIds.length})`)}
              </VFButton>
            )}
            <VFButton
              size="sm"
              variant="outline"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={openCreateHouse}
            >
              {t('Add House', 'हाउस जोड़ें')}
            </VFButton>
          </div>
        </div>

        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell sticky width="44px" align="center">
                <VFCheckbox
                  label=""
                  checked={allSelected}
                  onChange={(e) => setSelectedIds(e.target.checked ? visibleIds : [])}
                />
              </VFTableHeaderCell>
              <VFTableHeaderCell sticky width="60px" align="center">{t('Photo', 'फ़ोटो')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{t('Student Name', 'छात्र नाम')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{t('Adm No.', 'प्रवेश क्र.')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{t('Class-Sec', 'कक्षा-सेक्शन')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{t('Roll', 'रोल')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{t('House', 'हाउस')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{t('Status', 'स्थिति')}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {studentsQuery.isPending ? (
              Array.from({ length: 8 }).map((_, i) => (
                <VFTableRow key={`hsk-${i}`}>
                  <VFTableCell colSpan={8} className="p-2">
                    <div className="h-6 rounded-[4px] bg-slate-100 animate-pulse" />
                  </VFTableCell>
                </VFTableRow>
              ))
            ) : rows.length === 0 ? (
              <VFTableRow>
                <VFTableCell colSpan={8} className="py-8 text-center text-xs text-muted-foreground">
                  {t('No students found for this house.', 'इस हाउस के लिए कोई छात्र नहीं मिला।')}
                </VFTableCell>
              </VFTableRow>
            ) : (
              rows.map((s) => {
                const checked = selectedIds.includes(s.id);
                const parsed = splitClassSection(s.class_section_label);
                const houseMeta = houses.find(
                  (h) => h.house_name.toLowerCase() === String(s.house_name || '').toLowerCase()
                );
                return (
                  <VFTableRow
                    key={s.id}
                    className={cn('cursor-pointer', checked && 'bg-orange-50/70')}
                    onClick={() =>
                      navigate({
                        to: '/students/$studentId',
                        params: { studentId: encodeURIComponent(s.id) },
                      })
                    }
                  >
                    <VFTableCell align="center" onClick={(e) => e.stopPropagation()}>
                      <VFCheckbox
                        label=""
                        checked={checked}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                          )
                        }
                      />
                    </VFTableCell>
                    <VFTableCell align="center">
                      <VFPersonPhoto src={s.avatar_url} name={s.full_name} size="sm" />
                    </VFTableCell>
                    <VFTableCell className="font-bold text-slate-950 truncate">{s.full_name}</VFTableCell>
                    <VFTableCell className="font-mono text-xs text-slate-700">{s.admission_number}</VFTableCell>
                    <VFTableCell align="center" className="text-xs font-semibold text-slate-800">
                      {parsed.className}{parsed.section ? `-${parsed.section}` : ''}
                    </VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-slate-800">
                      {s.current_roll_number || '—'}
                    </VFTableCell>
                    <VFTableCell>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                        <span
                          className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                          style={{ backgroundColor: houseMeta?.color_hex || '#64748b' }}
                        />
                        {s.house_name || t('Unassigned', 'बिना हाउस')}
                      </span>
                    </VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={String(s.status).toLowerCase() === 'active' ? 'success' : 'outline'}>
                        {s.status}
                      </VFBadge>
                    </VFTableCell>
                  </VFTableRow>
                );
              })
            )}
          </VFTableBody>
        </VFTable>

        <div className="shrink-0 px-3 py-1.5 border-t border-border bg-slate-50/80 flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground font-medium">
            {totalItems > 0
              ? `${startIdx}–${endIdx} / ${totalItems.toLocaleString('en-IN')}`
              : t('0 students', '0 छात्र')}
          </span>
          <div className="flex items-center gap-1.5">
            <VFButton
              size="sm"
              variant="outline"
              className="h-7 px-2"
              disabled={page <= 1 || studentsQuery.isFetching}
              leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              {t('Prev', 'पिछला')}
            </VFButton>
            <span className="px-2 font-mono text-[11px] font-bold text-slate-800 whitespace-nowrap">
              {page} / {totalPages}
            </span>
            <VFButton
              size="sm"
              variant="outline"
              className="h-7 px-2"
              disabled={page >= totalPages || studentsQuery.isFetching}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <span className="inline-flex items-center gap-1">
                {t('Next', 'अगला')}
                <ChevronRight className="h-3.5 w-3.5" />
              </span>
            </VFButton>
          </div>
        </div>
      </VFCard>

      {/* Create / Edit House Drawer */}
      <VFDrawer
        isOpen={houseDrawerOpen}
        onClose={() => setHouseDrawerOpen(false)}
        title={
          editingHouse
            ? t(`Edit House · ${editingHouse.house_name}`, `हाउस संपादित करें · ${editingHouse.house_name}`)
            : t('Create New House', 'नया हाउस बनाएँ')
        }
        className="max-w-md"
        bodyClassName="p-4 space-y-3"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={() => setHouseDrawerOpen(false)}>
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton size="sm" isLoading={savingHouse} onClick={() => void handleSaveHouse()}>
              {editingHouse ? t('Save Changes', 'बदलाव सहेजें') : t('Create House', 'हाउस बनाएँ')}
            </VFButton>
          </div>
        }
      >
        <VFInput
          label={t('House Name', 'हाउस नाम')}
          value={hName}
          onChange={(e) => setHName(e.target.value)}
          placeholder={t('e.g. Tagore House', 'जैसे टैगोर हाउस')}
        />
        <VFInput
          label={t('House Code', 'हाउस कोड')}
          value={hCode}
          onChange={(e) => setHCode(e.target.value.toUpperCase())}
          placeholder={t('e.g. TAGORE', 'जैसे TAGORE')}
        />
        <VFInput
          label={t('Motto', 'आदर्श वाक्य')}
          value={hMotto}
          onChange={(e) => setHMotto(e.target.value)}
          placeholder={t('e.g. Truth & Courage', 'जैसे सत्य और साहस')}
        />
        <div className="space-y-1.5">
          <p className="text-xs font-bold text-slate-700">{t('House Color', 'हाउस रंग')}</p>
          <div className="flex items-center gap-2 flex-wrap">
            {HOUSE_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setHColor(hex)}
                className={cn(
                  'h-7 w-7 rounded-[4px] border-2 cursor-pointer transition-transform',
                  hColor === hex ? 'border-slate-950 scale-110' : 'border-transparent'
                )}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>
        <VFSelect
          label={t('House Head / Master (Staff)', 'हाउस प्रमुख / मास्टर')}
          value={hHeadId}
          onChange={(e) => setHHeadId(String(e.target.value))}
          options={[
            { value: '', label: t('Select staff member...', 'शिक्षक चुनें...') },
            ...staffOptions.map((st) => ({
              value: st.id,
              label: st.designation_title ? `${st.full_name} (${st.designation_title})` : st.full_name,
            })),
          ]}
        />
        <VFInput
          label={t('House Captain', 'हाउस कप्तान')}
          value={hCaptain}
          onChange={(e) => setHCaptain(e.target.value)}
          placeholder={t('Student leader name', 'छात्र नेता का नाम')}
        />
        <VFInput
          label={t('Vice-Captain', 'उप-कप्तान')}
          value={hViceCaptain}
          onChange={(e) => setHViceCaptain(e.target.value)}
          placeholder={t('Vice-captain name (optional)', 'उप-कप्तान का नाम (वैकल्पिक)')}
        />
      </VFDrawer>

      {/* Move Selected Students to House Drawer */}
      <VFDrawer
        isOpen={assignDrawerOpen}
        onClose={() => setAssignDrawerOpen(false)}
        title={t(`Move ${selectedIds.length} Student(s) to House`, `${selectedIds.length} छात्रों को हाउस में भेजें`)}
        className="max-w-md"
        bodyClassName="p-4 space-y-3"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={() => setAssignDrawerOpen(false)}>
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              disabled={!targetHouse}
              isLoading={assigning}
              leftIcon={<ArrowRightLeft className="h-3.5 w-3.5" />}
              onClick={() => void handleAssignHouse()}
            >
              {t('Confirm Move', 'स्थानांतरित करें')}
            </VFButton>
          </div>
        }
      >
        <div className="rounded-[4px] border border-border bg-slate-50 p-2.5 max-h-44 overflow-y-auto space-y-1">
          {selectedStudentsList.map((st) => (
            <div key={st.id} className="flex items-center justify-between text-xs gap-2">
              <span className="font-semibold text-slate-900 truncate">{st.full_name}</span>
              <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                {st.house_name || t('Unassigned', 'बिना हाउस')}
              </span>
            </div>
          ))}
        </div>
        <VFSelect
          label={t('Target House', 'लक्ष्य हाउस')}
          value={targetHouse}
          onChange={(e) => setTargetHouse(String(e.target.value))}
          options={[
            { value: '', label: t('Select destination house...', 'हाउस चुनें...') },
            ...configurableHouses.map((h) => ({
              value: h.house_name,
              label: `${h.house_name} (${h.total_students})`,
            })),
          ]}
        />
      </VFDrawer>
    </div>
  );
}
