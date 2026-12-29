import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageToolbar,
  VFPersonPhoto,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
  cn,
} from '@vidyafloww/ui';
import { escapeHtml, splitClassSection } from '@vidyafloww/utils';
import {
  ArrowRightLeft,
  ArrowUpRight,
  Building2,
  Check,
  Download,
  ExternalLink,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  Plus,
  Printer,
  RotateCcw,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { printHtmlViaIframe } from '../profile/types';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { useTranslation } from '../../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import {
  confirmAction,
  showCompletionModal,
  showErrorModal,
  showRejectionModal,
} from '../../lib/actionModal';
import { useGlobalStore } from '../../stores/globalStore';

export interface BasicStudentRow {
  id: string;
  admNo: string;
  name: string;
  class: string;
  section?: string;
  roll?: string | number;
  house?: string;
  gender?: string;
  guardian?: string;
  phone?: string;
  status: string;
  avatarUrl?: string;
}

interface AcademicSection {
  id: string;
  name: string;
  code?: string;
  capacity?: number;
  room_number?: string;
  student_count?: number;
}

interface AcademicClassRow {
  id: string;
  name: string;
  code?: string;
  numeric_grade?: number;
  numeric_order?: number;
  sections?: AcademicSection[];
}

interface AcademicSessionRow {
  id: string;
  name?: string;
  label?: string;
  is_current?: boolean;
}

// 1. Class & Section Management (Divide classes into sections & move students)
export function StudentClassSectionView({
  students,
  onUpdated,
}: {
  students: BasicStudentRow[];
  onUpdated?: () => void;
}) {
  const navigate = useNavigate();
  const { lang } = useTranslation();
  const hi = lang === 'hi';

  const [classSearch, setClassSearch] = React.useState('');
  const [studentSearch, setStudentSearch] = React.useState('');
  const [filterClassId, setFilterClassId] = React.useState<string>('');
  const [filterSectionId, setFilterSectionId] = React.useState<string>('');
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [targetClassId, setTargetClassId] = React.useState('');
  const [targetSectionId, setTargetSectionId] = React.useState('');
  const [moveReason, setMoveReason] = React.useState('');
  const [moving, setMoving] = React.useState(false);

  const [addSectionOpen, setAddSectionOpen] = React.useState(false);
  const [newSecClassId, setNewSecClassId] = React.useState('');
  const [newSecName, setNewSecName] = React.useState('');
  const [newSecCapacity, setNewSecCapacity] = React.useState('40');
  const [newSecRoom, setNewSecRoom] = React.useState('');
  const [creatingSec, setCreatingSec] = React.useState(false);

  const classesQuery = useQuery({
    queryKey: ['students-classes-sections'],
    queryFn: async () => {
      const res = await apiClient.get(API_ENDPOINTS.ACADEMICS.CLASSES);
      return extractApiList<AcademicClassRow>(res);
    },
  });

  const classes = classesQuery.data ?? [];
  const totalSections = classes.reduce((sum, c) => sum + (c.sections?.length ?? 0), 0);

  const normClass = (val: string) => String(val || '').replace(/^class\s*/i, '').trim().toLowerCase();

  const matchesClassSection = (student: BasicStudentRow, cls: AcademicClassRow, sec?: AcademicSection | null) => {
    const sCls = normClass(student.class);
    const cName = normClass(cls.name);
    const cNum = cls.numeric_grade !== null && cls.numeric_grade !== undefined ? String(cls.numeric_grade) : '';
    const classMatches = sCls === cName || (Boolean(cNum) && (sCls === cNum || sCls.startsWith(`${cNum} `)));
    if (!classMatches) return false;
    if (sec) {
      return String(student.section || '').trim().toLowerCase() === sec.name.trim().toLowerCase();
    }
    return true;
  };

  const activeStudents = React.useMemo(
    () => students.filter((s) => String(s.status || '').toLowerCase() === 'active'),
    [students]
  );

  const countFor = (cls: AcademicClassRow, sec?: AcademicSection) =>
    activeStudents.filter((s) => matchesClassSection(s, cls, sec)).length;

  const filteredClasses = React.useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.sections ?? []).some((sec) => sec.name.toLowerCase().includes(q))
    );
  }, [classes, classSearch]);

  const activeFilterClass = classes.find((c) => c.id === filterClassId) || null;
  const activeFilterSection = activeFilterClass?.sections?.find((sec) => sec.id === filterSectionId) || null;

  const filteredStudents = React.useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return activeStudents.filter((s) => {
      if (activeFilterClass && !matchesClassSection(s, activeFilterClass, activeFilterSection)) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.admNo.toLowerCase().includes(q) ||
        `${s.class}-${s.section || ''}`.toLowerCase().includes(q)
      );
    });
  }, [activeStudents, activeFilterClass, activeFilterSection, studentSearch]);

  const targetClass = classes.find((c) => c.id === targetClassId) || null;
  const targetSections = targetClass?.sections ?? [];

  React.useEffect(() => {
    if (targetClass && !targetSections.some((sec) => sec.id === targetSectionId)) {
      setTargetSectionId(targetSections[0]?.id || '');
    } else if (!targetClass) {
      setTargetSectionId('');
    }
  }, [targetClass, targetSections, targetSectionId]);

  const visibleIds = filteredStudents.map((s) => s.id);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const toggleAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const toggleOne = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const openAddSection = (classId?: string) => {
    setNewSecClassId(classId || activeFilterClass?.id || classes[0]?.id || '');
    setNewSecName('');
    setNewSecCapacity('40');
    setNewSecRoom('');
    setAddSectionOpen(true);
  };

  const handleCreateSection = async () => {
    const cls = classes.find((c) => c.id === newSecClassId);
    const trimmedName = newSecName.trim().toUpperCase();
    if (!cls || !trimmedName) {
      showErrorModal({
        title: hi ? 'जानकारी अधूरी है' : 'Missing Details',
        description: hi ? 'कृपया कक्षा और अनुभाग का नाम दर्ज करें।' : 'Select a class and enter a section name (e.g. A, B, C).',
      });
      return;
    }

    const gradeNum = cls.numeric_grade ?? (normClass(cls.name) || cls.code || 'CLS');
    const code = `${gradeNum}-${trimmedName}`.slice(0, 40);
    setCreatingSec(true);
    try {
      await apiClient.post(API_ENDPOINTS.ACADEMICS.SECTIONS, {
        grade_class: cls.id,
        name: trimmedName,
        code,
        capacity: Math.max(1, Number(newSecCapacity) || 40),
        room_number: newSecRoom.trim(),
      });
      setAddSectionOpen(false);
      await classesQuery.refetch();
      showCompletionModal({
        title: hi ? 'नया अनुभाग जोड़ा गया' : 'Section Created',
        description: hi
          ? `${cls.name} में अनुभाग ${trimmedName} सफलतापूर्वक बन गया।`
          : `Section ${trimmedName} has been added to ${cls.name}.`,
        details: [
          { label: hi ? 'कक्षा' : 'Class', value: cls.name },
          { label: hi ? 'अनुभाग' : 'Section', value: trimmedName, mono: true },
          { label: hi ? 'क्षमता' : 'Capacity', value: String(Math.max(1, Number(newSecCapacity) || 40)), mono: true },
        ],
      });
    } catch (err) {
      showErrorModal({
        title: hi ? 'अनुभाग नहीं बन सका' : 'Could Not Create Section',
        description: err instanceof Error ? err.message : 'Section may already exist for this class.',
      });
    } finally {
      setCreatingSec(false);
    }
  };

  const handleMoveStudents = async () => {
    if (selectedIds.length === 0 || !targetClass) {
      showErrorModal({
        title: hi ? 'चयन अधूरा है' : 'Selection Required',
        description: hi
          ? 'कृपया स्थानांतरण हेतु कम से कम एक छात्र और लक्ष्य कक्षा चुनें।'
          : 'Select at least one student and a target class to move them into.',
      });
      return;
    }

    const targetSecObj = targetSections.find((sec) => sec.id === targetSectionId) || null;
    const targetLabel = targetSecObj ? `${targetClass.name} · Section ${targetSecObj.name}` : targetClass.name;

    const ok = await confirmAction({
      title: hi ? 'छात्रों को नई कक्षा / अनुभाग में भेजें?' : 'Move Selected Students?',
      description: hi
        ? `${selectedIds.length} छात्र को ${targetLabel} में स्थानांतरित किया जाएगा।`
        : `Move ${selectedIds.length} student(s) into ${targetLabel}. Their active enrollment and history will stay updated.`,
      confirmLabel: hi ? 'स्थानांतरित करें' : 'Move Students',
      cancelLabel: hi ? 'रद्द करें' : 'Cancel',
      variant: 'warning',
      details: [
        { label: hi ? 'छात्र संख्या' : 'Students', value: String(selectedIds.length), mono: true },
        { label: hi ? 'लक्ष्य' : 'Destination', value: targetLabel },
      ],
    });
    if (!ok) return;

    setMoving(true);
    try {
      const res = await apiClient.post(API_ENDPOINTS.STUDENTS.ASSIGN_SECTION, {
        student_ids: selectedIds,
        target_grade_class_id: targetClass.id,
        target_section_id: targetSecObj?.id || null,
        reason: moveReason.trim(),
      });
      const payload = res?.data?.data ?? res?.data ?? {};
      const movedCount = Number(payload.moved_count ?? selectedIds.length);
      const skippedCount = Number(payload.skipped_count ?? 0);

      setSelectedIds([]);
      setMoveReason('');
      await classesQuery.refetch();
      onUpdated?.();

      showCompletionModal({
        title: hi ? 'छात्र स्थानांतरण पूर्ण' : 'Students Moved',
        description:
          skippedCount > 0
            ? hi
              ? `${movedCount} छात्र स्थानांतरित हुए, ${skippedCount} पहले से इसी अनुभाग में थे।`
              : `Moved ${movedCount} student(s) to ${targetLabel}. ${skippedCount} were already in that section.`
            : hi
            ? `${movedCount} छात्र सफलतापूर्वक ${targetLabel} में भेजे गए।`
            : `Successfully moved ${movedCount} student(s) into ${targetLabel}.`,
        details: [
          { label: hi ? 'स्थानांतरित' : 'Moved', value: String(movedCount), mono: true },
          { label: hi ? 'लक्ष्य' : 'Target', value: targetLabel },
        ],
      });
    } catch (err) {
      showErrorModal({
        title: hi ? 'स्थानांतरण विफल' : 'Move Failed',
        description: err instanceof Error ? err.message : 'Unable to move selected students.',
      });
    } finally {
      setMoving(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
        <VFStatCard title={hi ? 'कुल कक्षाएँ' : 'Total Classes'} value={String(classes.length)} accentColor="blue" icon={<Layers className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'कुल अनुभाग' : 'Total Sections'} value={String(totalSections)} accentColor="indigo" icon={<Building2 className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय छात्र' : 'Active Students'} value={String(activeStudents.length)} accentColor="emerald" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard
          title={hi ? 'औसत / अनुभाग' : 'Avg per Section'}
          value={totalSections > 0 ? String(Math.round(activeStudents.length / totalSections)) : '0'}
          accentColor="amber"
          icon={<GraduationCap className="h-[18px] w-[18px]" />}
        />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 overflow-hidden">
        {/* Left: Divide Classes & Filter by Section */}
        <VFCard
          className="lg:col-span-4 min-h-0 h-full flex flex-col"
          title={hi ? 'कक्षाएँ एवं अनुभाग' : 'Classes & Sections'}
          actions={
            <div className="flex items-center gap-1.5">
              <VFButton size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => openAddSection()}>
                {hi ? 'अनुभाग जोड़ें' : 'Add Section'}
              </VFButton>
            </div>
          }
          bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="p-2.5 border-b border-border flex items-center gap-2 shrink-0 bg-muted/20">
            <VFSearchBar
              value={classSearch}
              onChange={setClassSearch}
              onSearch={setClassSearch}
              placeholder={hi ? 'कक्षा खोजें...' : 'Filter classes...'}
              className="flex-1 min-w-0"
            />
            {filterClassId && (
              <VFButton
                size="sm"
                variant="outline"
                onClick={() => {
                  setFilterClassId('');
                  setFilterSectionId('');
                  setSelectedIds([]);
                }}
              >
                {hi ? 'सभी' : 'All'}
              </VFButton>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border">
            {classesQuery.isPending ? (
              <div className="p-3">
                <VFLoadingTable rows={5} cols={2} />
              </div>
            ) : filteredClasses.length === 0 ? (
              <div className="p-6">
                <VFEmptyState
                  compact
                  title={hi ? 'कोई कक्षा नहीं मिली' : 'No classes found'}
                  description={hi ? 'अकादमिक मॉड्यूल में कक्षाएँ जोड़ें।' : 'Add classes in Academics first.'}
                  primaryAction={{
                    label: hi ? 'अकादमिक खोलें' : 'Open Academics',
                    onClick: () => navigate({ to: '/academics' }),
                  }}
                />
              </div>
            ) : (
              filteredClasses.map((cls) => {
                const secs = cls.sections ?? [];
                const totalClsCount = countFor(cls);
                const isClassSelected = filterClassId === cls.id && !filterSectionId;
                return (
                  <div
                    key={cls.id}
                    className={cn(
                      'p-2.5 transition-colors',
                      filterClassId === cls.id ? 'bg-orange-50/60' : 'bg-white hover:bg-muted/25'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <button
                        type="button"
                        onClick={() => {
                          setFilterClassId(cls.id);
                          setFilterSectionId('');
                          setSelectedIds([]);
                        }}
                        className={cn(
                          'flex items-center gap-2 text-left rounded-[4px] px-1.5 py-0.5 transition-colors',
                          isClassSelected
                            ? 'bg-primary text-white font-bold'
                            : 'text-slate-950 font-bold hover:bg-muted'
                        )}
                      >
                        <span className="text-[13px]">{cls.name}</span>
                        <span
                          className={cn(
                            'font-mono text-[11px] px-1.5 rounded-[3px]',
                            isClassSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700 border border-border/50'
                          )}
                        >
                          {totalClsCount}
                        </span>
                      </button>
                      <button
                        type="button"
                        title={hi ? `${cls.name} में नया अनुभाग जोड़ें` : `Add section to ${cls.name}`}
                        onClick={() => openAddSection(cls.id)}
                        className="h-6 px-2 rounded-[4px] border border-border bg-white text-[11px] font-bold text-slate-800 hover:bg-primary hover:text-white inline-flex items-center gap-1 transition-colors"
                      >
                        <Plus className="h-3 w-3" />
                        <span>{hi ? 'अनुभाग' : 'Sec'}</span>
                      </button>
                    </div>

                    {secs.length === 0 ? (
                      <p className="text-[11px] text-slate-500 pl-1.5">
                        {hi ? 'कोई अनुभाग नहीं — जोड़ने के लिए + Sec दबाएँ।' : 'No sections yet — click + Sec to divide this class.'}
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 pl-1">
                        {secs.map((sec) => {
                          const secCount = countFor(cls, sec);
                          const isSecActive = filterClassId === cls.id && filterSectionId === sec.id;
                          return (
                            <button
                              key={sec.id}
                              type="button"
                              onClick={() => {
                                setFilterClassId(cls.id);
                                setFilterSectionId(sec.id);
                                setSelectedIds([]);
                              }}
                              className={cn(
                                'px-2 py-1 rounded-[4px] border text-[11px] font-bold font-mono inline-flex items-center gap-1.5 transition-colors',
                                isSecActive
                                  ? 'bg-orange-600 text-white border-orange-700'
                                  : 'bg-white text-slate-900 border-border hover:border-slate-900 hover:bg-slate-50'
                              )}
                            >
                              <span>Sec {sec.name}</span>
                              <span
                                className={cn(
                                  'px-1 rounded-[2px] text-[10px]',
                                  isSecActive ? 'bg-white/25 text-white' : 'bg-muted text-slate-700'
                                )}
                              >
                                {secCount}/{sec.capacity ?? 40}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </VFCard>

        {/* Right: Select & Move Students Between Classes / Sections */}
        <VFCard
          className="lg:col-span-8 min-h-0 h-full flex flex-col"
          title={
            activeFilterClass
              ? activeFilterSection
                ? `${activeFilterClass.name} — Section ${activeFilterSection.name} (${filteredStudents.length})`
                : `${activeFilterClass.name} (${filteredStudents.length})`
              : hi
              ? `सभी सक्रिय छात्र (${filteredStudents.length})`
              : `All Active Students (${filteredStudents.length})`
          }
          actions={
            <div className="flex items-center gap-2">
              {selectedIds.length > 0 && (
                <VFBadge variant="warning" className="font-mono">
                  {selectedIds.length} {hi ? 'चयनित' : 'selected'}
                </VFBadge>
              )}
              <VFButton
                size="sm"
                variant="outline"
                leftIcon={<ExternalLink className="h-3.5 w-3.5" />}
                onClick={() => navigate({ to: '/academics' })}
              >
                {hi ? 'अकादमिक' : 'Academics'}
              </VFButton>
            </div>
          }
          bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="p-2.5 border-b border-border flex items-center justify-between gap-2 shrink-0 bg-muted/20 flex-wrap">
            <VFSearchBar
              value={studentSearch}
              onChange={setStudentSearch}
              onSearch={setStudentSearch}
              placeholder={hi ? 'छात्र नाम या प्रवेश क्र. खोजें...' : 'Search student name or Adm No...'}
              className="w-60 sm:w-72"
            />
            <span className="text-xs font-semibold text-slate-600">
              {hi
                ? 'छात्रों को चुनें और नीचे नई कक्षा/अनुभाग में भेजें।'
                : 'Tick students below and move them to any class & section.'}
            </span>
          </div>

          {filteredStudents.length === 0 ? (
            <div className="p-8 flex-1 flex items-center justify-center">
              <VFEmptyState
                compact
                title={hi ? 'इस अनुभाग में कोई छात्र नहीं है' : 'No students in this selection'}
                description={
                  hi
                    ? 'बाईं ओर कोई अन्य कक्षा चुनें या अन्य छात्रों को इस अनुभाग में स्थानांतरित करें।'
                    : 'Pick another class/section on the left or clear the filter to move students here.'
                }
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell width="44px" align="center" sticky>
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleAllVisible}
                      aria-label="Select all students"
                      className="h-4 w-4 rounded-[3px] border border-border accent-orange-600 cursor-pointer align-middle"
                    />
                  </VFTableHeaderCell>
                  <VFTableHeaderCell width="64px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'छात्र नाम' : 'Student Name'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'पिता / अभिभावक' : 'Father / Guardian'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'सेक्शन' : 'Section'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'रोल' : 'Roll'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {filteredStudents.map((s) => {
                  const checked = selectedIds.includes(s.id);
                  const parsed = s.section ? { className: s.class || '—', section: s.section } : splitClassSection(s.class);
                  return (
                    <VFTableRow
                      key={s.id}
                      className={cn('cursor-pointer', checked && 'bg-orange-50/70')}
                      onClick={() => toggleOne(s.id)}
                    >
                      <VFTableCell align="center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOne(s.id)}
                          aria-label={`Select ${s.name}`}
                          className="h-4 w-4 rounded-[3px] border border-border accent-orange-600 cursor-pointer align-middle"
                        />
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFPersonPhoto src={s.avatarUrl} name={s.name} size="sm" />
                      </VFTableCell>
                      <VFTableCell className="font-bold text-slate-950 truncate">{s.name}</VFTableCell>
                      <VFTableCell className="text-xs text-slate-700 truncate">{s.guardian || '—'}</VFTableCell>
                      <VFTableCell className="font-mono text-xs text-slate-800">{s.admNo}</VFTableCell>
                      <VFTableCell align="center" className="text-xs font-semibold text-slate-800">{parsed.className}</VFTableCell>
                      <VFTableCell align="center" className="font-mono text-xs text-slate-700">{parsed.section}</VFTableCell>
                      <VFTableCell align="center" className="font-mono text-slate-800">{s.roll ?? '—'}</VFTableCell>
                    </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
          )}

          {/* Bottom Move Action Bar */}
          <div className="p-2.5 border-t border-border bg-slate-50 shrink-0 flex flex-wrap items-center gap-2">
            <div className="w-40">
              <VFSelect
                size="sm"
                value={targetClassId}
                onChange={(e) => setTargetClassId(String(e.target.value))}
                options={[
                  { value: '', label: hi ? 'लक्ष्य कक्षा चुनें' : 'Target Class' },
                  ...classes.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            </div>
            <div className="w-36">
              <VFSelect
                size="sm"
                disabled={!targetClass}
                value={targetSectionId}
                onChange={(e) => setTargetSectionId(String(e.target.value))}
                options={
                  targetSections.length === 0
                    ? [{ value: '', label: hi ? 'कोई अनुभाग नहीं' : 'No Section' }]
                    : [
                        ...targetSections.map((sec) => ({
                          value: sec.id,
                          label: `Section ${sec.name}`,
                        })),
                      ]
                }
              />
            </div>
            <div className="flex-1 min-w-[160px]">
              <VFInput
                value={moveReason}
                onChange={(e) => setMoveReason(e.target.value)}
                placeholder={hi ? 'कारण / टिप्पणी (वैकल्पिक)...' : 'Reason / note (optional)...'}
                className="h-8 text-xs"
              />
            </div>
            <VFButton
              size="sm"
              disabled={selectedIds.length === 0 || !targetClassId}
              isLoading={moving}
              leftIcon={<ArrowRightLeft className="h-3.5 w-3.5" />}
              onClick={() => void handleMoveStudents()}
            >
              {hi
                ? `स्थानांतरित करें (${selectedIds.length})`
                : `Move Selected (${selectedIds.length})`}
            </VFButton>
          </div>
        </VFCard>
      </div>

      {/* Add Section Drawer */}
      <VFDrawer
        isOpen={addSectionOpen}
        onClose={() => setAddSectionOpen(false)}
        title={hi ? 'नया अनुभाग जोड़ें' : 'Divide Class — Add Section'}
        description={
          hi
            ? 'किसी कक्षा में नया अनुभाग (जैसे A, B, C, D) बनाएँ ताकि छात्र बाँटे जा सकें।'
            : 'Create a new section (e.g. A, B, C, D) to divide students within a class.'
        }
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton size="sm" variant="outline" onClick={() => setAddSectionOpen(false)}>
              {hi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            <VFButton
              size="sm"
              isLoading={creatingSec}
              disabled={!newSecClassId || !newSecName.trim()}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => void handleCreateSection()}
            >
              {hi ? 'अनुभाग बनाएँ' : 'Create Section'}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-3">
          <VFSelect
            label={hi ? 'कक्षा' : 'Class'}
            value={newSecClassId}
            onChange={(e) => setNewSecClassId(String(e.target.value))}
            options={classes.map((c) => ({ value: c.id, label: c.name }))}
          />
          <VFInput
            label={hi ? 'अनुभाग का नाम' : 'Section Name'}
            value={newSecName}
            onChange={(e) => setNewSecName(e.target.value)}
            placeholder="e.g. C or Rose"
          />
          <VFInput
            label={hi ? 'अधिकतम क्षमता' : 'Capacity'}
            type="number"
            min={1}
            max={200}
            value={newSecCapacity}
            onChange={(e) => setNewSecCapacity(e.target.value)}
          />
          <VFInput
            label={hi ? 'कक्ष संख्या (वैकल्पिक)' : 'Room Number (Optional)'}
            value={newSecRoom}
            onChange={(e) => setNewSecRoom(e.target.value)}
            placeholder="e.g. Room 204"
          />
        </div>
      </VFDrawer>
    </div>
  );
}

// 2. Student Promotion
export function StudentPromotionView({
  students,
  onPromoted,
}: {
  students: BasicStudentRow[];
  onPromoted: () => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [sourceClass, setSourceClass] = React.useState('');
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [targetSessionId, setTargetSessionId] = React.useState('');
  const [targetClassId, setTargetClassId] = React.useState('');
  const [targetSectionId, setTargetSectionId] = React.useState('');
  const [remarks, setRemarks] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const sessionsQuery = useQuery({
    queryKey: ['students-promotion-sessions'],
    queryFn: async () => extractApiList<AcademicSessionRow>(await apiClient.get(API_ENDPOINTS.ACADEMICS.SESSIONS)),
  });
  const classesQuery = useQuery({
    queryKey: ['students-promotion-classes'],
    queryFn: async () => extractApiList<AcademicClassRow>(await apiClient.get(API_ENDPOINTS.ACADEMICS.CLASSES)),
  });

  const sessions = sessionsQuery.data ?? [];
  const classes = classesQuery.data ?? [];
  const targetClass = classes.find((c) => c.id === targetClassId);
  const availableSections = targetClass?.sections ?? [];

  const classOptions = React.useMemo(
    () => Array.from(new Set(students.map((s) => s.class).filter(Boolean))).sort(),
    [students]
  );

  const eligible = React.useMemo(
    () =>
      students.filter((s) => {
        if (String(s.status).toLowerCase() !== 'active') return false;
        if (sourceClass && s.class !== sourceClass) return false;
        return true;
      }),
    [students, sourceClass]
  );

  const toggleId = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty: selectedIds.length > 0,
    enabled: !busy,
    description: hi
      ? `पदोन्नति के लिए ${selectedIds.length} छात्र चयनित हैं लेकिन अभी सबमिट नहीं किए गए हैं। बाहर जाने पर यह चयन हट जाएगा।`
      : `You have ${selectedIds.length} student(s) selected for promotion that have not been submitted yet. Leaving now will clear your selection.`,
    onDiscard: () => setSelectedIds([]),
  });

  const handlePromote = async () => {
    if (selectedIds.length === 0 || !targetSessionId || !targetClassId) {
      showErrorModal({
        title: hi ? 'जानकारी अधूरी है' : 'Missing Selection',
        description: hi
          ? 'कृपया कम से कम एक छात्र, लक्ष्य सत्र और लक्ष्य कक्षा चुनें।'
          : 'Select at least one student, a target academic session, and a target class.',
      });
      return;
    }

    const ok = await confirmAction({
      title: hi ? 'चयनित छात्रों को पदोन्नत करें?' : 'Promote Selected Students?',
      description: hi
        ? `${selectedIds.length} छात्र को नई कक्षा व सत्र में पदोन्नत किया जाएगा।`
        : `Promote ${selectedIds.length} student(s) into ${targetClass?.name || 'the selected class'}.`,
      confirmLabel: hi ? 'पदोन्नत करें' : 'Promote Students',
      cancelLabel: hi ? 'रद्द करें' : 'Cancel',
      variant: 'success',
      details: [
        { label: hi ? 'चयनित छात्र' : 'Students', value: String(selectedIds.length), mono: true },
        { label: hi ? 'लक्ष्य कक्षा' : 'Target Class', value: targetClass?.name || '—' },
      ],
    });
    if (!ok) return;

    setBusy(true);
    let succeeded = 0;
    let failed = 0;
    for (const id of selectedIds) {
      try {
        await apiClient.post(API_ENDPOINTS.STUDENTS.PROMOTE(id), {
          target_session_id: targetSessionId,
          target_grade_class_id: targetClassId,
          target_section_id: targetSectionId || null,
          remarks: remarks.trim(),
        });
        succeeded += 1;
      } catch {
        failed += 1;
      }
    }
    setBusy(false);
    setSelectedIds([]);
    onPromoted();

    if (failed === 0) {
      showCompletionModal({
        title: hi ? 'पदोन्नति पूर्ण' : 'Promotion Completed',
        description: hi
          ? `${succeeded} छात्र सफलतापूर्वक पदोन्नत हो गए।`
          : `${succeeded} student(s) promoted to ${targetClass?.name || 'target class'}.`,
        details: [{ label: hi ? 'सफल' : 'Promoted', value: String(succeeded), mono: true }],
      });
    } else {
      showErrorModal({
        title: hi ? 'आंशिक त्रुटि' : 'Promotion Partially Failed',
        description: `${succeeded} succeeded, ${failed} failed. Verify target session enrollments.`,
      });
    }
  };

  return (
    <>
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-3 overflow-hidden">
      <VFCard
        className="lg:col-span-2 min-h-0 flex flex-col"
        title={hi ? `सक्रिय छात्र (${eligible.length})` : `Active Students (${eligible.length})`}
        actions={
          <div className="w-36">
            <VFSelect
              size="sm"
              value={sourceClass}
              onChange={(e) => {
                const nextClass = String(e.target.value);
                unsavedGuard.confirmAction(() => {
                  setSourceClass(nextClass);
                  setSelectedIds([]);
                });
              }}
              options={[
                { value: '', label: hi ? 'सभी कक्षाएँ' : 'All Classes' },
                ...classOptions.map((c) => ({ value: c, label: `Class ${c}` })),
              ]}
            />
          </div>
        }
        bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
      >
        {eligible.length === 0 ? (
          <div className="p-8">
            <VFEmptyState
              title={hi ? 'कोई सक्रिय छात्र नहीं' : 'No active students'}
              description={hi ? 'पदोन्नति हेतु दूसरी कक्षा चुनें।' : 'Try selecting another source class.'}
            />
          </div>
        ) : (
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell width="44px" align="center" sticky>
                  <input
                    type="checkbox"
                    aria-label="Select all eligible students"
                    checked={selectedIds.length === eligible.length && eligible.length > 0}
                    onChange={(e) => setSelectedIds(e.target.checked ? eligible.map((s) => s.id) : [])}
                    className="h-3.5 w-3.5 rounded-xs border-slate-500"
                  />
                </VFTableHeaderCell>
                <VFTableHeaderCell width="64px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'छात्र नाम' : 'Student Name'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'सेक्शन' : 'Section'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'रोल' : 'Roll'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {eligible.map((s) => {
                const parsed = s.section ? { className: s.class || '—', section: s.section } : splitClassSection(s.class);
                return (
                <VFTableRow key={s.id}>
                  <VFTableCell align="center">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(s.id)}
                      onChange={() => toggleId(s.id)}
                      className="h-3.5 w-3.5 rounded-xs border-slate-500"
                    />
                  </VFTableCell>
                  <VFTableCell align="center">
                    <VFPersonPhoto src={s.avatarUrl} name={s.name} size="sm" />
                  </VFTableCell>
                  <VFTableCell className="text-xs font-bold text-slate-950 truncate">{s.name}</VFTableCell>
                  <VFTableCell className="font-mono text-xs text-slate-700">{s.admNo}</VFTableCell>
                  <VFTableCell align="center" className="text-xs font-semibold text-slate-800">{parsed.className}</VFTableCell>
                  <VFTableCell align="center" className="font-mono text-xs text-slate-700">{parsed.section}</VFTableCell>
                  <VFTableCell align="center" className="font-mono text-xs text-slate-800">{s.roll ?? '—'}</VFTableCell>
                </VFTableRow>
                );
              })}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <VFCard
        className="lg:self-start"
        title={hi ? 'पदोन्नति लक्ष्य' : 'Target Enrollment'}
        bodyClassName="p-3 space-y-3"
      >
        <VFSelect
          label={hi ? 'लक्ष्य शैक्षणिक सत्र' : 'Target Academic Session'}
          value={targetSessionId}
          onChange={(e) => setTargetSessionId(String(e.target.value))}
          options={[
            { value: '', label: hi ? 'सत्र चुनें...' : 'Select session...' },
            ...sessions.map((ses) => ({
              value: ses.id,
              label: ses.name || ses.label || ses.id,
            })),
          ]}
        />
        <VFSelect
          label={hi ? 'लक्ष्य कक्षा' : 'Target Class'}
          value={targetClassId}
          onChange={(e) => {
            setTargetClassId(String(e.target.value));
            setTargetSectionId('');
          }}
          options={[
            { value: '', label: hi ? 'कक्षा चुनें...' : 'Select class...' },
            ...classes.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        {availableSections.length > 0 && (
          <VFSelect
            label={hi ? 'अनुभाग (वैकल्पिक)' : 'Target Section (Optional)'}
            value={targetSectionId}
            onChange={(e) => setTargetSectionId(String(e.target.value))}
            options={[
              { value: '', label: hi ? 'स्वतः / कोई नहीं' : 'Auto / None' },
              ...availableSections.map((sec) => ({ value: sec.id, label: sec.name })),
            ]}
          />
        )}
        <VFInput
          label={hi ? 'टिप्पणी (वैकल्पिक)' : 'Promotion Remarks (Optional)'}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder={hi ? 'वार्षिक परीक्षा उत्तीर्ण...' : 'Annual promotion...'}
        />
        <VFButton
          className="w-full"
          isLoading={busy}
          leftIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
          onClick={() => void handlePromote()}
        >
          {hi ? `चयनित (${selectedIds.length}) पदोन्नत करें` : `Promote ${selectedIds.length} Selected`}
        </VFButton>
      </VFCard>
    </div>
    <UnsavedChangesDialog guard={unsavedGuard} />
    </>
  );
}

// 3. Transfer & Withdrawal
export function StudentTransferView({
  students,
  onUpdated,
}: {
  students: BasicStudentRow[];
  onUpdated: () => void;
}) {
  const { lang } = useTranslation();
  const { activeSession } = useGlobalStore();
  const hi = lang === 'hi';
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'active' | 'withdrawn' | 'graduated'>('all');
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const st = String(s.status || '').toLowerCase();
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.admNo.toLowerCase().includes(q);
    });
  }, [students, search, statusFilter]);

  const activeCount = students.filter((s) => String(s.status).toLowerCase() === 'active').length;
  const withdrawnCount = students.filter((s) => String(s.status).toLowerCase() === 'withdrawn').length;
  const graduatedCount = students.filter((s) => String(s.status).toLowerCase() === 'graduated').length;

  const handleLifecycle = async (s: BasicStudentRow, action: 'withdraw' | 'readmit') => {
    const ok = await confirmAction({
      title:
        action === 'withdraw'
          ? hi ? 'छात्र को स्थानांतरित / वापस लें?' : 'Withdraw Student / Issue TC?'
          : hi ? 'छात्र का पुनः प्रवेश करें?' : 'Re-Admit Student?',
      description: `${s.name} (${s.admNo})`,
      confirmLabel: action === 'withdraw' ? (hi ? 'निकास दर्ज करें' : 'Withdraw Student') : (hi ? 'पुनः प्रवेश' : 'Re-Admit'),
      cancelLabel: hi ? 'रद्द करें' : 'Cancel',
      variant: action === 'withdraw' ? 'danger' : 'success',
    });
    if (!ok) return;

    setBusyId(s.id);
    try {
      const url = action === 'withdraw' ? API_ENDPOINTS.STUDENTS.WITHDRAW(s.id) : API_ENDPOINTS.STUDENTS.READMIT(s.id);
      await apiClient.post(url, { reason: action === 'withdraw' ? 'Transfer / Withdrawal' : 'Re-admitted' });
      onUpdated();
      if (action === 'withdraw') {
        showRejectionModal({
          title: hi ? 'छात्र निकास दर्ज हुआ' : 'Student Withdrawn',
          description: `${s.name} has been marked withdrawn and recorded in history.`,
          details: [{ label: hi ? 'प्रवेश क्र.' : 'Admission No.', value: s.admNo, mono: true }],
        });
      } else {
        showCompletionModal({
          title: hi ? 'छात्र पुनः प्रवेशित' : 'Student Re-Admitted',
          description: `${s.name} has been restored to Active enrollment.`,
          details: [{ label: hi ? 'प्रवेश क्र.' : 'Admission No.', value: s.admNo, mono: true }],
        });
      }
    } catch (err) {
      showErrorModal({
        title: hi ? 'कार्रवाई विफल' : 'Action Failed',
        description: err instanceof Error ? err.message : 'Unable to update student status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handlePrintTC = (s: BasicStudentRow) => {
    printHtmlViaIframe(
      `<div style="font-family:sans-serif;padding:28px;border:2px solid #0f172a">
        <h2 style="text-align:center;margin:0 0 12px">TRANSFER CERTIFICATE (TC)</h2>
        <p><strong>Student Name:</strong> ${escapeHtml(s.name)}</p>
        <p><strong>Admission No:</strong> ${escapeHtml(s.admNo)}</p>
        <p><strong>Class / Section:</strong> ${escapeHtml(s.class)} (${escapeHtml(s.section || 'A')})</p>
        <p><strong>Guardian:</strong> ${escapeHtml(s.guardian || '—')}</p>
        <p><strong>Status:</strong> ${escapeHtml(s.status)}</p>
        <p><strong>Academic Session:</strong> ${escapeHtml(activeSession)}</p>
      </div>`,
      `TC - ${s.name}`
    );
    showCompletionModal({
      title: hi ? 'TC प्रिंट तैयार' : 'Transfer Certificate Ready',
      description: `Print dialog opened for ${s.name} (${s.admNo}).`,
    });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard title={hi ? 'कुल रिकॉर्ड' : 'Total Records'} value={String(students.length)} accentColor="blue" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय' : 'Active'} value={String(activeCount)} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'उत्तीर्ण' : 'Graduated'} value={String(graduatedCount)} accentColor="indigo" icon={<GraduationCap className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'निकासित' : 'Withdrawn'} value={String(withdrawnCount)} accentColor="rose" icon={<UserX className="h-[18px] w-[18px]" />} />
      </div>

      <VFPageToolbar>
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
          <VFSearchBar
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            placeholder={hi ? 'छात्र नाम या प्रवेश क्रमांक...' : 'Search student name or adm no...'}
            className="w-60 sm:w-72"
          />
          <div className="w-40">
            <VFSelect
              size="sm"
              value={statusFilter}
              onChange={(e) => setStatusFilter(String(e.target.value) as typeof statusFilter)}
              options={[
                { value: 'all', label: hi ? 'सभी स्थिति' : 'All Statuses' },
                { value: 'active', label: hi ? 'सक्रिय' : 'Active' },
                { value: 'graduated', label: hi ? 'उत्तीर्ण' : 'Graduated' },
                { value: 'withdrawn', label: hi ? 'निकासित' : 'Withdrawn' },
              ]}
            />
          </div>
        </div>
      </VFPageToolbar>

      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell width="64px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'छात्र नाम' : 'Student Name'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'सेक्शन' : 'Section'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="right">{hi ? 'कार्रवाई' : 'Actions'}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {filtered.map((s) => {
              const st = String(s.status || '').toLowerCase();
              const parsed = s.section ? { className: s.class || '—', section: s.section } : splitClassSection(s.class);
              return (
                <VFTableRow key={s.id}>
                  <VFTableCell align="center">
                    <VFPersonPhoto src={s.avatarUrl} name={s.name} size="sm" />
                  </VFTableCell>
                  <VFTableCell className="text-xs font-bold text-slate-950 truncate">{s.name}</VFTableCell>
                  <VFTableCell className="font-mono text-xs text-slate-700">{s.admNo}</VFTableCell>
                  <VFTableCell align="center" className="text-xs font-semibold text-slate-800">{parsed.className}</VFTableCell>
                  <VFTableCell align="center" className="font-mono text-xs text-slate-700">{parsed.section}</VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge variant={st === 'withdrawn' ? 'danger' : st === 'active' ? 'success' : 'outline'}>
                      {s.status}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell align="right">
                    <div className="inline-flex items-center gap-1.5">
                      <VFButton size="sm" variant="outline" leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={() => handlePrintTC(s)}>
                        TC
                      </VFButton>
                      {st === 'withdrawn' ? (
                        <VFButton
                          size="sm"
                          variant="success"
                          isLoading={busyId === s.id}
                          leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                          onClick={() => void handleLifecycle(s, 'readmit')}
                        >
                          {hi ? 'पुनः प्रवेश' : 'Re-Admit'}
                        </VFButton>
                      ) : (
                        <VFButton
                          size="sm"
                          variant="danger"
                          isLoading={busyId === s.id}
                          leftIcon={<UserX className="h-3.5 w-3.5" />}
                          onClick={() => void handleLifecycle(s, 'withdraw')}
                        >
                          {hi ? 'निकास' : 'Withdraw'}
                        </VFButton>
                      )}
                    </div>
                  </VFTableCell>
                </VFTableRow>
              );
            })}
          </VFTableBody>
        </VFTable>
      </VFCard>
    </div>
  );
}

// 4. Student Reports (Roster + Sibling, Transfer, House, Gate-Pass History)
type ReportSubTab = 'roster' | 'siblings' | 'transfers' | 'houses' | 'gate-passes';

const REPORT_ENDPOINTS: Record<Exclude<ReportSubTab, 'roster'>, string> = {
  siblings: '/api/v1/students/reports/siblings/',
  transfers: '/api/v1/students/reports/transfers/',
  houses: '/api/v1/students/reports/houses/',
  'gate-passes': '/api/v1/students/reports/gate-passes/',
};

export function StudentReportsView({ students }: { students: BasicStudentRow[] }) {
  const { lang } = useTranslation();
  const { activeSession } = useGlobalStore();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);

  const [reportTab, setReportTab] = React.useState<ReportSubTab>('roster');
  const [classFilter, setClassFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');
  const [searchQuery, setSearchQuery] = React.useState('');

  const classOptions = React.useMemo(
    () => Array.from(new Set(students.map((s) => s.class).filter(Boolean))).sort(),
    [students]
  );

  const filtered = React.useMemo(
    () =>
      students.filter((s) => {
        if (classFilter && s.class !== classFilter) return false;
        if (statusFilter && String(s.status).toLowerCase() !== statusFilter) return false;
        return true;
      }),
    [students, classFilter, statusFilter]
  );

  const activeCount = filtered.filter((s) => String(s.status).toLowerCase() === 'active').length;
  const graduatedCount = filtered.filter((s) => String(s.status).toLowerCase() === 'graduated').length;

  const backendReportQuery = useQuery({
    queryKey: ['student-parity-report', reportTab, searchQuery, statusFilter],
    enabled: reportTab !== 'roster',
    queryFn: async () => {
      const endpoint = REPORT_ENDPOINTS[reportTab as Exclude<ReportSubTab, 'roster'>];
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (statusFilter) params.set('status', statusFilter);
      const res = await apiClient.get(`${endpoint}?${params.toString()}`);
      return res.data;
    },
  });

  const handleBackendCsvExport = async () => {
    if (reportTab === 'roster') return handleExportCsv();
    try {
      const endpoint = REPORT_ENDPOINTS[reportTab];
      const params = new URLSearchParams({ export: 'csv' });
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (statusFilter) params.set('status', statusFilter);
      const res = await apiClient.get(`${endpoint}?${params.toString()}`, { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reportTab}-report.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showCompletionModal({
        title: tr('CSV Report Downloaded', 'रिपोर्ट डाउनलोड पूर्ण'),
        description: tr(`Exported ${reportTab} report to CSV.`, `${reportTab} रिपोर्ट CSV में निर्यात हो गई।`),
      });
    } catch {
      showErrorModal({
        title: tr('Export Failed', 'निर्यात विफल'),
        description: tr('Could not export CSV report.', 'CSV रिपोर्ट निर्यात नहीं हो सकी।'),
      });
    }
  };

  const handleExportCsv = () => {
    const header = ['Admission No', 'Student Name', 'Class', 'Section', 'Roll No', 'Guardian', 'Phone', 'Status'];
    const rows = filtered.map((s) => [s.admNo, s.name, s.class, s.section || '', s.roll ?? '', s.guardian || '', s.phone || '', s.status]);
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `student-report-${activeSession.replace(/[^a-zA-Z0-9]/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showCompletionModal({
      title: hi ? 'रिपोर्ट डाउनलोड पूर्ण' : 'CSV Report Downloaded',
      description: hi ? `${filtered.length} छात्र रिकॉर्ड CSV में निर्यात हो गए।` : `Exported ${filtered.length} student record(s) to CSV.`,
      details: [{ label: hi ? 'सत्र' : 'Session', value: activeSession, mono: true }],
    });
  };

  const reportRows: any[] = backendReportQuery.data?.results || backendReportQuery.data?.data || [];
  const reportSummary = backendReportQuery.data?.summary || {};

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="flex items-center justify-between gap-2 flex-wrap shrink-0">
        <VFTabs
          variant="pills"
          activeTabId={reportTab}
          onTabChange={(id) => {
            setReportTab(id as ReportSubTab);
            setStatusFilter('');
            setSearchQuery('');
          }}
          items={[
            { id: 'roster', label: tr('Roster Report', 'रोस्टर रिपोर्ट') },
            { id: 'siblings', label: tr('Sibling Report', 'भाई-बहन रिपोर्ट') },
            { id: 'transfers', label: tr('Transfer Report', 'स्थानांतरण रिपोर्ट') },
            { id: 'houses', label: tr('House Report', 'हाउस रिपोर्ट') },
            { id: 'gate-passes', label: tr('Gate-Pass History', 'गेट-पास इतिहास') },
          ]}
        />
        <VFButton size="sm" className="h-8 rounded-[4px]" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={() => void handleBackendCsvExport()}>
          {tr('Export CSV', 'CSV डाउनलोड')}
        </VFButton>
      </div>

      {reportTab === 'roster' ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
            <VFStatCard title={hi ? 'चयनित छात्र' : 'Matched Students'} value={String(filtered.length)} accentColor="blue" icon={<FileSpreadsheet className="h-[18px] w-[18px]" />} />
            <VFStatCard title={hi ? 'सक्रिय' : 'Active'} value={String(activeCount)} accentColor="emerald" icon={<Check className="h-[18px] w-[18px]" />} />
            <VFStatCard title={hi ? 'उत्तीर्ण' : 'Graduated'} value={String(graduatedCount)} accentColor="indigo" icon={<GraduationCap className="h-[18px] w-[18px]" />} />
            <VFStatCard title={hi ? 'सत्र' : 'Session'} value={activeSession} accentColor="amber" icon={<Layers className="h-[18px] w-[18px]" />} />
          </div>

          <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
            <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="w-36">
                  <VFSelect
                    size="sm"
                    value={classFilter}
                    onChange={(e) => setClassFilter(String(e.target.value))}
                    options={[
                      { value: '', label: hi ? 'सभी कक्षाएँ' : 'All Classes' },
                      ...classOptions.map((c) => ({ value: c, label: `Class ${c}` })),
                    ]}
                  />
                </div>
                <div className="w-36">
                  <VFSelect
                    size="sm"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(String(e.target.value))}
                    options={[
                      { value: '', label: hi ? 'सभी स्थिति' : 'All Statuses' },
                      { value: 'active', label: hi ? 'सक्रिय' : 'Active' },
                      { value: 'graduated', label: hi ? 'उत्तीर्ण' : 'Graduated' },
                      { value: 'withdrawn', label: hi ? 'निकासित' : 'Withdrawn' },
                    ]}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-8"
                  leftIcon={<Printer className="h-3.5 w-3.5" />}
                  onClick={() => {
                    const rowsHtml = filtered
                      .map((s) => `<tr><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.admNo)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.name)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.class)}-${escapeHtml(s.section || '')}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.status)}</td></tr>`)
                      .join('');
                    printHtmlViaIframe(
                      `<div style="font-family:sans-serif;padding:24px"><h2>Student Roster Report (${escapeHtml(activeSession)})</h2><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Adm No</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Name</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Class</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Status</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`,
                      'Student Report'
                    );
                  }}
                >
                  {hi ? 'प्रिंट' : 'Print'}
                </VFButton>
              </div>
            </div>
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell width="64px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'छात्र नाम' : 'Student Name'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'पिता / अभिभावक' : 'Father / Guardian'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'सेक्शन' : 'Section'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {filtered.map((s) => {
                  const parsed = s.section ? { className: s.class || '—', section: s.section } : splitClassSection(s.class);
                  return (
                  <VFTableRow key={s.id}>
                    <VFTableCell align="center">
                      <VFPersonPhoto src={s.avatarUrl} name={s.name} size="sm" />
                    </VFTableCell>
                    <VFTableCell className="font-bold text-slate-950 truncate">{s.name}</VFTableCell>
                    <VFTableCell className="text-xs text-slate-700 truncate">{s.guardian || '—'}</VFTableCell>
                    <VFTableCell className="font-mono text-xs text-slate-800">{s.admNo}</VFTableCell>
                    <VFTableCell align="center" className="text-xs font-semibold text-slate-800">{parsed.className}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-slate-700">{parsed.section}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={String(s.status).toLowerCase() === 'active' ? 'success' : String(s.status).toLowerCase() === 'withdrawn' ? 'danger' : 'outline'}>
                        {s.status}
                      </VFBadge>
                    </VFTableCell>
                  </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
          </VFCard>
        </>
      ) : (
        <VFCard className="flex-1 min-h-0 flex flex-col rounded-[4px]" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
          <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-2 flex-wrap">
              <VFSearchBar
                value={searchQuery}
                onChange={(v) => setSearchQuery(v)}
                onSearch={(v) => setSearchQuery(v)}
                placeholder={tr('Filter report...', 'रिपोर्ट खोजें...')}
                className="w-60"
              />
              {reportTab === 'gate-passes' && (
                <div className="w-36">
                  <VFSelect
                    size="sm"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(String(e.target.value))}
                    options={[
                      { value: '', label: tr('All Statuses', 'सभी स्थिति') },
                      { value: 'issued', label: 'Issued' },
                      { value: 'exited', label: 'Exited' },
                      { value: 'returned', label: 'Returned' },
                      { value: 'cancelled', label: 'Cancelled' },
                    ]}
                  />
                </div>
              )}
            </div>
            <div className="text-xs text-slate-600 font-medium">
              {reportTab === 'siblings' && `${reportSummary.total_families ?? reportRows.length} ${tr('sibling groups', 'परिवार समूह')}`}
              {reportTab === 'transfers' && `${reportRows.length} ${tr('transfer events', 'स्थानांतरण प्रविष्टियाँ')}`}
              {reportTab === 'houses' && `${reportSummary.total_houses ?? reportRows.length} ${tr('houses', 'हाउस')}`}
              {reportTab === 'gate-passes' && `${reportSummary.total ?? reportRows.length} ${tr('gate passes', 'गेट पास')}`}
            </div>
          </div>

          {backendReportQuery.isLoading ? (
            <VFLoadingTable rows={5} />
          ) : reportRows.length === 0 ? (
            <VFEmptyState
              icon={<FileSpreadsheet className="h-8 w-8 text-slate-400" />}
              title={tr('No Matching Records', 'कोई रिकॉर्ड नहीं मिला')}
              description={tr('Adjust filters or record data to view this report.', 'फ़िल्टर बदलें या डेटा दर्ज करें।')}
            />
          ) : reportTab === 'siblings' ? (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{tr('Guardian', 'अभिभावक')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Phone', 'फ़ोन')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('Siblings', 'संख्या')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Students', 'छात्र')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {reportRows.map((grp: any, idx: number) => (
                  <VFTableRow key={`${grp.guardian_phone}-${idx}`}>
                    <VFTableCell className="font-semibold text-slate-900">{grp.guardian_name || '—'}</VFTableCell>
                    <VFTableCell className="font-mono text-xs">{grp.guardian_phone || '—'}</VFTableCell>
                    <VFTableCell align="center"><VFBadge variant="info">{grp.sibling_count}</VFBadge></VFTableCell>
                    <VFTableCell className="text-xs">
                      {(grp.students || []).map((st: any) => `${st.full_name} (${st.admission_number}, ${st.class_section_label})`).join(' · ')}
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          ) : reportTab === 'transfers' ? (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{tr('Date', 'तिथि')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Event', 'प्रकार')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Student', 'छात्र')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('From -> To', 'कहाँ से -> कहाँ')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Reason', 'कारण')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {reportRows.map((r: any, idx: number) => (
                  <VFTableRow key={`${r.admission_number}-${idx}`}>
                    <VFTableCell className="font-mono text-xs">{r.event_date}</VFTableCell>
                    <VFTableCell><VFBadge variant="outline">{r.event_type}</VFBadge></VFTableCell>
                    <VFTableCell className="font-semibold text-slate-900">{r.full_name} <span className="font-mono text-xs text-slate-500">({r.admission_number})</span></VFTableCell>
                    <VFTableCell className="text-xs">{r.from_class_label || '—'} → {r.to_class_label || '—'}</VFTableCell>
                    <VFTableCell className="text-xs text-slate-600">{r.reason || '—'}</VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          ) : reportTab === 'houses' ? (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{tr('House', 'हाउस')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('Total', 'कुल')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('Active', 'सक्रिय')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('M / F / O', 'छात्र / छात्रा')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Class Breakdown', 'कक्षा विवरण')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {reportRows.map((r: any) => (
                  <VFTableRow key={r.house_name}>
                    <VFTableCell className="font-semibold text-slate-900">{r.house_name} {r.code ? <span className="font-mono text-xs text-slate-500">({r.code})</span> : null}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs">{r.total_students}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-emerald-700">{r.active_students}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs">{r.male_count} / {r.female_count} / {r.other_count}</VFTableCell>
                    <VFTableCell className="text-xs text-slate-600">
                      {(r.class_breakdown || []).map((b: any) => `${b.class_section_label}: ${b.count}`).join(', ') || '—'}
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{tr('Pass No.', 'पास क्र.')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Date', 'तिथि')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Student', 'छात्र')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{tr('Pickup Person', 'लेने वाले व्यक्ति')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {reportRows.map((r: any) => (
                  <VFTableRow key={r.id}>
                    <VFTableCell className="font-mono text-xs">{r.pass_number}</VFTableCell>
                    <VFTableCell className="font-mono text-xs">{r.issue_date}</VFTableCell>
                    <VFTableCell className="font-semibold text-slate-900">{r.student_name} <span className="font-mono text-xs text-slate-500">({r.admission_number})</span></VFTableCell>
                    <VFTableCell className="text-xs">{r.pickup_person_name} {r.pickup_phone ? `(${r.pickup_phone})` : ''}</VFTableCell>
                    <VFTableCell align="center"><VFBadge variant="outline">{r.status}</VFBadge></VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}
    </div>
  );
}
