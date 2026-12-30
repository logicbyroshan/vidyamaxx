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
  VFEmptyState,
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
import { ChevronLeft, ChevronRight, Home, Users } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import {
  confirmAction,
  showCompletionModal,
  showErrorModal,
} from '../../lib/actionModal';

interface HouseSummaryRow {
  house_name: string;
  code: string;
  color_hex: string;
  motto?: string;
  total_students: number;
  active_students: number;
  male_count: number;
  female_count: number;
  other_count: number;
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
  const [targetHouse, setTargetHouse] = React.useState('');
  const [assigning, setAssigning] = React.useState(false);

  const housesQuery = useQuery({
    queryKey: ['student-house-report-full'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/students/reports/houses/');
      return extractApiList<HouseSummaryRow>(res.data);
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
  const rows = studentsQuery.data?.rows ?? [];
  const totalItems = studentsQuery.data?.count ?? 0;
  const totalPages = studentsQuery.data?.totalPages ?? 1;
  const startIdx = totalItems === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endIdx = Math.min(totalItems, page * PAGE_SIZE);

  const visibleIds = rows.map((r) => r.id);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const handleAssignHouse = async () => {
    if (selectedIds.length === 0 || !targetHouse) return;
    const ok = await confirmAction({
      title: t('Assign House?', 'हाउस आवंटित करें?'),
      description: t(
        `Move ${selectedIds.length} selected student(s) to ${targetHouse}.`,
        `${selectedIds.length} चयनित छात्रों को ${targetHouse} में स्थानांतरित करें।`
      ),
      confirmLabel: t('Assign House', 'आवंटित करें'),
      cancelLabel: t('Cancel', 'रद्द करें'),
      variant: 'warning',
    });
    if (!ok) return;
    setAssigning(true);
    try {
      await apiClient.post('/api/v1/students/bulk-update/', {
        student_ids: selectedIds,
        updates: { house_name: targetHouse },
        dry_run: false,
        reason: `House assignment to ${targetHouse}`,
      });
      setSelectedIds([]);
      await queryClient.invalidateQueries({ queryKey: ['student-house-report-full'] });
      await queryClient.invalidateQueries({ queryKey: ['student-house-roster'] });
      await queryClient.invalidateQueries({ queryKey: ['students-overview-summary'] });
      onUpdated?.();
      showCompletionModal({
        title: t('House Updated', 'हाउस अपडेट हुआ'),
        description: t(`Assigned ${selectedIds.length} student(s) to ${targetHouse}.`, `${selectedIds.length} छात्र ${targetHouse} में जोड़े गए।`),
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

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      {/* House Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
        {housesQuery.isPending ? (
          [0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-[4px] border border-border bg-white animate-pulse" />
          ))
        ) : houses.length === 0 ? (
          <div className="col-span-full">
            <VFEmptyState
              compact
              icon={<Home className="h-5 w-5" />}
              title={t('No Houses Configured', 'कोई हाउस कॉन्फ़िगर नहीं है')}
              description={t('Assign a house to students to see house-wise counts here.', 'हाउस वार संख्या देखने के लिए छात्रों को हाउस आवंटित करें।')}
            />
          </div>
        ) : (
          houses.map((h) => {
            const isSelected = selectedHouse.toLowerCase() === h.house_name.toLowerCase();
            const color = h.color_hex || '#2563eb';
            return (
              <button
                key={h.house_name}
                type="button"
                onClick={() => {
                  setSelectedHouse(isSelected ? '' : h.house_name);
                  setPage(1);
                  setSelectedIds([]);
                }}
                className={cn(
                  'text-left rounded-[4px] border bg-white p-3 transition-all cursor-pointer flex flex-col justify-between gap-1.5',
                  isSelected
                    ? 'border-primary ring-1 ring-primary/30 bg-orange-50/30'
                    : 'border-border hover:border-slate-400'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-3.5 w-3.5 rounded-[3px] shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    <span className="text-sm font-black text-slate-950 truncate">{h.house_name}</span>
                  </div>
                  <VFBadge variant={isSelected ? 'warning' : 'outline'} className="font-mono text-[10px]">
                    {h.code}
                  </VFBadge>
                </div>
                {h.motto && (
                  <p className="text-[11px] text-muted-foreground truncate italic">"{h.motto}"</p>
                )}
                <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                  <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                    <Users className="h-3.5 w-3.5 text-slate-500" />
                    <span className="font-mono">{h.total_students.toLocaleString('en-IN')}</span>
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    B: {h.male_count} · G: {h.female_count}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Filter + Bulk Assign Bar + Paginated Table */}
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
              <>
                <div className="w-44">
                  <VFSelect
                    size="sm"
                    value={targetHouse}
                    onChange={(e) => setTargetHouse(String(e.target.value))}
                    options={[
                      { value: '', label: t('Move to House...', 'हाउस चुनें...') },
                      ...houses.map((h) => ({ value: h.house_name, label: h.house_name })),
                    ]}
                  />
                </div>
                <VFButton
                  size="sm"
                  disabled={!targetHouse}
                  isLoading={assigning}
                  onClick={() => void handleAssignHouse()}
                >
                  {t(`Assign (${selectedIds.length})`, `आवंटित करें (${selectedIds.length})`)}
                </VFButton>
              </>
            )}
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
                const houseMeta = houses.find((h) => h.house_name.toLowerCase() === String(s.house_name || '').toLowerCase());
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
                    <VFTableCell className="text-[13px] font-bold text-slate-950 truncate">{s.full_name}</VFTableCell>
                    <VFTableCell className="font-mono text-xs text-slate-700">{s.admission_number}</VFTableCell>
                    <VFTableCell align="center" className="text-xs font-semibold text-slate-800">
                      {parsed.className}{parsed.section ? `-${parsed.section}` : ''}
                    </VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-slate-700">{s.current_roll_number || '—'}</VFTableCell>
                    <VFTableCell>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                        <span
                          className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                          style={{ backgroundColor: houseMeta?.color_hex || '#94a3b8' }}
                        />
                        {s.house_name || 'Unassigned'}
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
              ? hi
                ? `${startIdx}–${endIdx} / ${totalItems.toLocaleString('en-IN')} छात्र`
                : `Showing ${startIdx.toLocaleString('en-IN')}–${endIdx.toLocaleString('en-IN')} of ${totalItems.toLocaleString('en-IN')}`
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
    </div>
  );
}
