import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFDrawer,
  VFInput,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  cn,
} from '@vidyafloww/ui';
import {
  Crown,
  Home,
  Pencil,
  Plus,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import {
  confirmAction,
} from '../../lib/actionModal';
import { showToast } from '../../layouts/ToastContainer';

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
  house_name: string;
}

const HOUSE_COLORS = [
  '#2563eb',
  '#dc2626',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#0d9488',
  '#e11d48',
  '#4f46e5',
];

export function StudentHousesView({ onUpdated }: { onUpdated?: () => void }) {
  const queryClient = useQueryClient();
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);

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

  // Assign Students Drawer (search-on-demand — no repetitive full table on page)
  const [assignHouseTarget, setAssignHouseTarget] = React.useState<HouseSummaryRow | null>(null);
  const [assignSearch, setAssignSearch] = React.useState('');
  const [assignSelectedIds, setAssignSelectedIds] = React.useState<string[]>([]);
  const [assigning, setAssigning] = React.useState(false);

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
      const res = await apiClient.get(API_ENDPOINTS.STAFF.LIST, { params: { page_size: 100 } });
      return extractApiList<StaffOption>(res);
    },
  });

  const searchStudentsQuery = useQuery({
    queryKey: ['student-house-assign-search', assignSearch],
    enabled: Boolean(assignHouseTarget && assignSearch.trim().length >= 2),
    queryFn: async () => {
      const res = await apiClient.get(API_ENDPOINTS.STUDENTS.LIST, {
        params: { search: assignSearch.trim(), page_size: 20, status: 'active' },
      });
      return extractApiList<ApiStudentRow>(res);
    },
  });

  const houses = housesQuery.data ?? [];
  const configurableHouses = houses.filter((h) => h.house_name.toLowerCase() !== 'unassigned');
  const unassignedRow = houses.find((h) => h.house_name.toLowerCase() === 'unassigned');
  const totalStudents = houses.reduce((acc, h) => acc + h.total_students, 0);
  const assignedStudents = totalStudents - (unassignedRow?.total_students ?? 0);
  const staffOptions = staffQuery.data ?? [];
  const searchResults = searchStudentsQuery.data ?? [];

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['student-house-report-full'] });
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
      showToast({
        type: 'error',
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
      showToast({
        type: 'success',
        title: editingHouse?.id ? t('House Updated', 'हाउस अपडेट हुआ') : t('House Created', 'हाउस बनाया गया'),
        description: t(`Saved ${hName.trim()} settings and leadership.`, `${hName.trim()} की जानकारी सहेजी गई।`),
      });
    } catch (err: any) {
      showToast({
        type: 'error',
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
      await invalidateAll();
      showToast({
        type: 'success',
        title: t('House Deleted', 'हाउस हटाया गया'),
        description: t(`Removed "${h.house_name}".`, `"${h.house_name}" हटाया गया।`),
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Delete Failed', 'हटाने में त्रुटि'),
        description: err?.response?.data?.message || (err instanceof Error ? err.message : 'Unable to delete house.'),
      });
    }
  };

  const handleAssignToHouse = async () => {
    if (!assignHouseTarget || assignSelectedIds.length === 0) return;
    setAssigning(true);
    try {
      await apiClient.post('/api/v1/students/bulk-update/', {
        student_ids: assignSelectedIds,
        updates: { house_name: assignHouseTarget.house_name },
        dry_run: false,
        reason: `House assignment to ${assignHouseTarget.house_name}`,
      });
      const movedCount = assignSelectedIds.length;
      const targetName = assignHouseTarget.house_name;
      setAssignHouseTarget(null);
      setAssignSearch('');
      setAssignSelectedIds([]);
      await invalidateAll();
      showToast({
        type: 'success',
        title: t('Students Assigned', 'छात्र आवंटित हुए'),
        description: t(`Moved ${movedCount} student(s) to ${targetName}.`, `${movedCount} छात्र ${targetName} में जोड़े गए।`),
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Assignment Failed', 'आवंटन विफल'),
        description: err?.response?.data?.message || (err instanceof Error ? err.message : 'Unable to assign students.'),
      });
    } finally {
      setAssigning(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      {/* KPI Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
        <VFStatCard
          title={t('Configured Houses', 'कुल हाउस')}
          value={String(configurableHouses.length)}
          accentColor="none"
          icon={<Home className="h-[18px] w-[18px]" />}
          isLoading={housesQuery.isPending}
        />
        <VFStatCard
          title={t('Assigned Students', 'आवंटित छात्र')}
          value={assignedStudents.toLocaleString('en-IN')}
          accentColor="none"
          icon={<UserCheck className="h-[18px] w-[18px]" />}
          isLoading={housesQuery.isPending}
        />
        <VFStatCard
          title={t('Unassigned', 'बिना हाउस')}
          value={(unassignedRow?.total_students ?? 0).toLocaleString('en-IN')}
          accentColor="none"
          icon={<Users className="h-[18px] w-[18px]" />}
          isLoading={housesQuery.isPending}
        />
        <VFStatCard
          title={t('Heads Assigned', 'नियुक्त प्रमुख')}
          value={`${configurableHouses.filter((h) => Boolean(h.house_head_name)).length} / ${configurableHouses.length}`}
          accentColor="none"
          icon={<Crown className="h-[18px] w-[18px]" />}
          isLoading={housesQuery.isPending}
        />
      </div>

      {/* Action Toolbar */}
      <VFPageToolbar className="shrink-0">
        <div className="text-xs text-muted-foreground font-medium">
          {t(
            'Manage houses, assign a House Head, Captain, and Vice-Captain, or assign students directly to any house.',
            'हाउस प्रबंधित करें, हाउस प्रमुख, कप्तान व उप-कप्तान नियुक्त करें, और छात्रों को सीधे हाउस आवंटित करें।'
          )}
        </div>
        <VFButton
          size="sm"
          className="h-8 ml-auto"
          leftIcon={<Plus className="h-3.5 w-3.5" />}
          onClick={openCreateHouse}
        >
          {t('Add New House', 'नया हाउस जोड़ें')}
        </VFButton>
      </VFPageToolbar>

      {/* Full-Height House Cards Grid (no repetitive student list below) */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {housesQuery.isPending ? (
            [0, 1, 2, 3].map((i) => (
              <div key={i} className="h-52 rounded-[4px] border border-border bg-white animate-pulse" />
            ))
          ) : housesQuery.isError ? (
            <div className="col-span-full rounded-[4px] border border-border bg-white p-6 text-center space-y-2">
              <p className="text-sm font-bold text-foreground">
                {t('Could not load houses', 'हाउस लोड नहीं हो सके')}
              </p>
              <p className="text-xs text-muted-foreground">
                {t('Please try again in a moment.', 'कृपया कुछ देर बाद पुनः प्रयास करें।')}
              </p>
              <VFButton size="sm" variant="outline" onClick={() => void housesQuery.refetch()}>
                {t('Retry', 'पुनः प्रयास')}
              </VFButton>
            </div>
          ) : (
            <>
              {configurableHouses.map((h) => {
                const color = h.color_hex || '#64748b';
                const share = totalStudents > 0 ? Math.round((h.total_students / totalStudents) * 100) : 0;
                return (
                  <VFCard
                    key={h.house_name}
                    className="flex flex-col overflow-hidden rounded-[4px]"
                    bodyClassName="p-4 flex flex-col gap-3 flex-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="h-9 w-9 rounded-[4px] border border-border bg-slate-100 text-foreground flex items-center justify-center shrink-0">
                          <Home className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="h-2.5 w-2.5 rounded-[2px] border border-slate-300 shrink-0"
                              style={{ backgroundColor: color }}
                              aria-hidden="true"
                            />
                            <h3 className="text-base font-black text-foreground truncate leading-tight">
                              {h.house_name}
                            </h3>
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <VFBadge variant="outline" className="font-mono text-[10px] rounded-[4px]">{h.code}</VFBadge>
                            {totalStudents > 0 && (
                              <span className="font-mono text-[11px] text-muted-foreground">{share}%</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditHouse(h)}
                          className="h-7 w-7 rounded-[4px] border border-border bg-white hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center cursor-pointer"
                          title={t('Edit House & Leadership', 'हाउस व प्रमुख बदलें')}
                          aria-label={t('Edit House & Leadership', 'हाउस व प्रमुख बदलें')}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {h.id && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteHouse(h)}
                            className="h-7 w-7 rounded-[4px] border border-border bg-white hover:bg-slate-100 text-destructive inline-flex items-center justify-center cursor-pointer"
                            title={t('Delete House', 'हाउस हटाएँ')}
                            aria-label={t('Delete House', 'हाउस हटाएँ')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {h.motto && (
                      <p className="text-xs text-muted-foreground italic border-l-2 border-border pl-2.5">
                        "{h.motto}"
                      </p>
                    )}

                    {/* Leadership Block */}
                    <div className="space-y-1.5 text-xs bg-slate-50 rounded-[4px] border border-border/70 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground font-semibold">
                          <UserCheck className="h-3.5 w-3.5 text-muted-foreground" />
                          {t('House Head', 'हाउस प्रमुख')}
                        </span>
                        <span className="font-bold text-foreground truncate">
                          {h.house_head_name || t('Not assigned', 'नियुक्त नहीं')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground font-semibold">
                          <Crown className="h-3.5 w-3.5 text-muted-foreground" />
                          {t('Captain', 'कप्तान')}
                        </span>
                        <span className="font-semibold text-foreground truncate">
                          {h.captain_name || '—'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground font-semibold">
                          <Shield className="h-3.5 w-3.5 text-muted-foreground" />
                          {t('Vice-Captain', 'उप-कप्तान')}
                        </span>
                        <span className="font-semibold text-foreground truncate">
                          {h.vice_captain_name || '—'}
                        </span>
                      </div>
                    </div>

                    {/* Strength & Actions Footer */}
                    <div className="mt-auto pt-2 border-t border-border flex items-center justify-between gap-2">
                      <div>
                        <p className="font-mono text-sm font-black text-foreground">
                          {h.total_students.toLocaleString('en-IN')} <span className="text-[11px] font-medium text-muted-foreground">{t('students', 'छात्र')}</span>
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {t('Boys', 'छात्र')}: {h.male_count} · {t('Girls', 'छात्राएँ')}: {h.female_count}
                          {h.other_count > 0 ? ` · ${t('Other', 'अन्य')}: ${h.other_count}` : ''}
                        </p>
                      </div>
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs rounded-[4px]"
                        leftIcon={<UserPlus className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setAssignHouseTarget(h);
                          setAssignSearch('');
                          setAssignSelectedIds([]);
                        }}
                      >
                        {t('Assign Students', 'छात्र जोड़ें')}
                      </VFButton>
                    </div>
                  </VFCard>
                );
              })}

              <button
                type="button"
                onClick={openCreateHouse}
                className="min-h-[210px] rounded-[4px] border border-dashed border-slate-300 bg-slate-50/50 hover:bg-slate-100 hover:border-slate-400 p-4 flex flex-col items-center justify-center gap-2 text-sm font-bold text-slate-700 hover:text-foreground transition-colors cursor-pointer"
              >
                <Plus className="h-6 w-6" />
                <span>{t('Add New House', 'नया हाउस जोड़ें')}</span>
              </button>
            </>
          )}
        </div>
      </div>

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

      {/* Search & Assign Students to House Drawer */}
      <VFDrawer
        isOpen={Boolean(assignHouseTarget)}
        onClose={() => setAssignHouseTarget(null)}
        title={
          assignHouseTarget
            ? t(`Assign Students · ${assignHouseTarget.house_name}`, `छात्र जोड़ें · ${assignHouseTarget.house_name}`)
            : ''
        }
        description={t('Search by student name or admission number to assign them to this house.', 'छात्र का नाम या प्रवेश क्रमांक खोजकर इस हाउस में जोड़ें।')}
        className="max-w-md"
        bodyClassName="p-4 space-y-3"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={() => setAssignHouseTarget(null)}>
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              disabled={assignSelectedIds.length === 0}
              isLoading={assigning}
              onClick={() => void handleAssignToHouse()}
            >
              {t(`Assign (${assignSelectedIds.length})`, `आवंटित करें (${assignSelectedIds.length})`)}
            </VFButton>
          </div>
        }
      >
        <VFSearchBar
          size="sm"
          showShortcut={false}
          value={assignSearch}
          onChange={setAssignSearch}
          onSearch={setAssignSearch}
          placeholder={t('Type at least 2 characters (name / Adm No)...', 'कम से कम 2 अक्षर लिखें...')}
        />
        <div className="rounded-[4px] border border-border bg-white max-h-72 overflow-y-auto divide-y divide-border">
          {assignSearch.trim().length < 2 ? (
            <p className="p-4 text-xs text-muted-foreground text-center">
              {t('Search above to find students.', 'छात्र खोजने के लिए ऊपर टाइप करें।')}
            </p>
          ) : searchStudentsQuery.isPending ? (
            <p className="p-4 text-xs text-muted-foreground text-center">
              {t('Searching...', 'खोज रहे हैं...')}
            </p>
          ) : searchResults.length === 0 ? (
            <p className="p-4 text-xs text-muted-foreground text-center">
              {t('No matching students found.', 'कोई छात्र नहीं मिला।')}
            </p>
          ) : (
            searchResults.map((st) => {
              const checked = assignSelectedIds.includes(st.id);
              return (
                <div
                  key={st.id}
                  onClick={() =>
                    setAssignSelectedIds((prev) =>
                      prev.includes(st.id) ? prev.filter((id) => id !== st.id) : [...prev, st.id]
                    )
                  }
                  className={cn(
                    'flex items-center justify-between gap-2 px-3 py-2 cursor-pointer text-xs hover:bg-slate-50',
                    checked && 'bg-slate-100'
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div onClick={(e) => e.stopPropagation()}>
                      <VFCheckbox
                        label=""
                        checked={checked}
                        onChange={() =>
                          setAssignSelectedIds((prev) =>
                            prev.includes(st.id) ? prev.filter((id) => id !== st.id) : [...prev, st.id]
                          )
                        }
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-950 truncate">{st.full_name}</p>
                      <p className="font-mono text-[10.5px] text-muted-foreground">
                        {st.admission_number} · {st.class_section_label}
                      </p>
                    </div>
                  </div>
                  <VFBadge variant="outline" className="text-[10px] shrink-0">
                    {st.house_name || t('None', 'कोई नहीं')}
                  </VFBadge>
                </div>
              );
            })
          )}
        </div>
      </VFDrawer>
    </div>
  );
}
