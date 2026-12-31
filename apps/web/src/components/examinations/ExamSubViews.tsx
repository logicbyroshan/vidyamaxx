import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFDatePicker,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageToolbar,
  VFPieChart,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  cn,
} from '@vidyafloww/ui';
import { escapeHtml, splitClassSection } from '@vidyafloww/utils';
import {
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardEdit,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import { printHtmlViaIframe } from '../profile/types';
import { useTranslation } from '../../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import {
  confirmAction,
  showCompletionModal,
  showErrorModal,
} from '../../lib/actionModal';
import { useGlobalStore } from '../../stores/globalStore';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import {
  computeGradeFromBands,
  isPassingPercentage,
  loadGradeBands,
  resetGradeBands,
  saveGradeBands,
  type ExamView,
  type GradeBand,
} from './gradingConfig';

export interface ExamCycleSummary {
  id: string;
  code: string;
  name: string;
  term_label: string;
  start_date: string;
  end_date: string;
  weightage_pct: number;
  is_marks_locked: boolean;
  is_published: boolean;
  status: string;
}

interface ExamMarkRow {
  id: string;
  student_name: string;
  admission_number: string;
  class_section_label: string;
  subject_code: string;
  subject_name: string;
  theory_marks: string;
  max_theory_marks: string;
  practical_marks: string;
  max_practical_marks: string;
  total_marks: string;
  max_total_marks: string;
  grade: string;
  is_absent: boolean;
  is_locked: boolean;
  remarks: string;
}

interface SeatingPlanSummary {
  id: string;
  examination: string;
  exam_date: string;
  sitting: string;
  room: string;
  capacity: number;
  seat_count?: number;
  is_published?: boolean;
}

interface TimetableDraftRow {
  id: string;
  className: string;
  subject: string;
  examDate: string;
  timeSlot: string;
  room: string;
}

const BASE = '/api/v1/examinations/';

// 1. Examinations Overview
export function ExamsOverviewView({
  cycles,
  isLoading,
  onNavigateView,
  onOpenReportCards,
  canConfigure = true,
}: {
  cycles: ExamCycleSummary[];
  isLoading?: boolean;
  onNavigateView: (view: ExamView) => void;
  onOpenReportCards?: () => void;
  canConfigure?: boolean;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [filter, setFilter] = React.useState<'all' | 'open' | 'locked'>('all');

  const total = cycles.length;
  const lockedCount = cycles.filter((c) => c.is_marks_locked).length;
  const openCount = total - lockedCount;
  const publishedCount = cycles.filter((c) => c.is_published).length;

  const visibleCycles = React.useMemo(() => {
    if (filter === 'open') return cycles.filter((c) => !c.is_marks_locked);
    if (filter === 'locked') return cycles.filter((c) => c.is_marks_locked);
    return cycles;
  }, [cycles, filter]);

  const pct = (val: number) => (total > 0 ? Math.round((val / total) * 100) : 0);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
        <VFStatCard title={hi ? 'कुल परीक्षा चक्र' : 'Exam Cycles'} value={String(total)} accentColor="none" icon={<Calendar className="h-[18px] w-[18px]" />} isLoading={isLoading} />
        <VFStatCard title={hi ? 'अंक प्रविष्टि खुली' : 'Open for Marks'} value={String(openCount)} accentColor="none" icon={<Unlock className="h-[18px] w-[18px]" />} isLoading={isLoading} />
        <VFStatCard title={hi ? 'लॉक चक्र' : 'Locked Cycles'} value={String(lockedCount)} accentColor="none" icon={<Lock className="h-[18px] w-[18px]" />} isLoading={isLoading} />
        <VFStatCard title={hi ? 'प्रकाशित परिणाम' : 'Published'} value={String(publishedCount)} accentColor="none" icon={<CheckCircle2 className="h-[18px] w-[18px]" />} isLoading={isLoading} />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2 overflow-hidden">
        <VFCard
          className="lg:col-span-8 min-h-0 h-full flex flex-col"
          title={hi ? 'परीक्षा चक्र झलक' : 'Examination Cycles Snapshot'}
          actions={
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="inline-flex h-7 items-stretch rounded-[4px] border border-border overflow-hidden bg-white">
                {(['all', 'open', 'locked'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilter(tab)}
                    className={cn(
                      'h-full px-2.5 inline-flex items-center text-[11px] font-bold transition-colors border-r last:border-r-0 border-border whitespace-nowrap',
                      filter === tab ? 'bg-primary text-white' : 'bg-white text-slate-800 hover:bg-muted'
                    )}
                  >
                    {tab === 'all'
                      ? `${hi ? 'सभी' : 'All'} (${total})`
                      : tab === 'open'
                      ? `${hi ? 'खुली' : 'Open'} (${openCount})`
                      : `${hi ? 'लॉक' : 'Locked'} (${lockedCount})`}
                  </button>
                ))}
              </div>
              {canConfigure && (
                <VFButton size="sm" onClick={() => onNavigateView('config')}>
                  {hi ? 'कॉन्फ़िग खोलें' : 'Configure'}
                </VFButton>
              )}
            </div>
          }
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          {visibleCycles.length === 0 ? (
            <div className="p-8 flex-1 flex items-center justify-center">
              <VFEmptyState
                compact
                icon={<Calendar className="h-5 w-5" />}
                title={hi ? 'कोई परीक्षा चक्र नहीं मिला' : 'No examination cycles'}
                description={
                  canConfigure
                    ? hi
                      ? 'नई परीक्षा बनाने के लिए Exam Config खोलें।'
                      : 'Create your first exam cycle in Exam Config to start scheduling and marks entry.'
                    : hi
                      ? 'अभी कोई सक्रिय परीक्षा चक्र उपलब्ध नहीं है।'
                      : 'No examination cycles are available yet.'
                }
                primaryAction={
                  canConfigure
                    ? { label: hi ? 'परीक्षा कॉन्फ़िग' : 'Open Exam Config', onClick: () => onNavigateView('config') }
                    : undefined
                }
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{hi ? 'कोड' : 'Code'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'परीक्षा' : 'Examination'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'सत्र' : 'Term'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'प्रारंभ तिथि' : 'Start Date'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'अंतिम तिथि' : 'End Date'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'भार %' : 'Weight'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleCycles.map((cyc) => (
                  <VFTableRow key={cyc.id} className="cursor-pointer" onClick={() => onNavigateView('marks')}>
                    <VFTableCell className="font-mono text-xs font-bold text-slate-900">{cyc.code}</VFTableCell>
                    <VFTableCell className="font-bold text-slate-950">{cyc.name}</VFTableCell>
                    <VFTableCell align="center" className="text-xs text-slate-700">{cyc.term_label}</VFTableCell>
                    <VFTableCell className="font-mono text-xs text-slate-700 whitespace-nowrap">{cyc.start_date}</VFTableCell>
                    <VFTableCell className="font-mono text-xs text-slate-700 whitespace-nowrap">{cyc.end_date}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs font-bold">{cyc.weightage_pct}%</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={cyc.is_marks_locked ? 'danger' : 'success'}>
                        {cyc.is_marks_locked ? (hi ? 'लॉक' : 'Locked') : hi ? 'खुला' : 'Open'}
                      </VFBadge>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>

        <div className="lg:col-span-4 min-h-0 h-full flex flex-col gap-2 overflow-hidden">
          <VFCard className="flex-1 min-h-0 flex flex-col" title={hi ? 'परीक्षा कार्यप्रवाह' : 'Evaluation Workflow'} bodyClassName="p-2 space-y-2 overflow-y-auto no-scrollbar">
            {[
              ...(canConfigure ? [{ step: '1', label: hi ? 'परीक्षा चक्र बनाएँ' : 'Exam Configuration', view: 'config' as ExamView, badge: `${total}` }] : []),
              { step: '2', label: hi ? 'परीक्षा समय-सारणी' : 'Exam Timetable', view: 'timetable' as ExamView, badge: hi ? 'शेड्यूल' : 'Schedule' },
              { step: '3', label: hi ? 'अंक प्रविष्टि' : 'Marks Entry', view: 'marks' as ExamView, badge: `${openCount} ${hi ? 'खुली' : 'open'}` },
              ...(canConfigure ? [{ step: '4', label: hi ? 'ग्रेडिंग नियम' : 'Grading Scale', view: 'grading' as ExamView, badge: 'A1–E' }] : []),
              { step: '5', label: hi ? 'परिणाम विश्लेषण' : 'Result Analytics', view: 'analytics' as ExamView, badge: hi ? 'लाइव' : 'Live' },
            ].map((item, idx) => (
              <button
                key={item.step}
                type="button"
                onClick={() => onNavigateView(item.view)}
                className="w-full px-2.5 py-2 rounded-[4px] border border-border bg-white hover:bg-muted/40 flex items-center justify-between gap-2 text-left transition-colors"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="h-5 w-5 rounded-[3px] bg-primary text-white font-mono text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="text-xs font-bold text-slate-950 truncate">{item.label}</span>
                </span>
                <VFBadge variant="outline" className="font-mono text-[10px] shrink-0">{item.badge}</VFBadge>
              </button>
            ))}
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'स्थिति अनुपात' : 'Cycle Status Mix'} bodyClassName="p-2">
            <div className="flex items-center gap-3">
              <div className="w-[100px] shrink-0">
                <VFPieChart
                  data={[
                    { name: hi ? 'खुली' : 'Open', value: openCount, color: '#059669' },
                    { name: hi ? 'लॉक' : 'Locked', value: lockedCount, color: '#e11d48' },
                  ]}
                  height={100}
                  innerRadius={28}
                  outerRadius={44}
                  centerValue={total}
                  centerLabel={hi ? 'चक्र' : 'Cycles'}
                />
              </div>
              <div className="flex-1 min-w-0 divide-y divide-slate-200 text-xs">
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                    <span className="h-2 w-2 rounded-[2px] bg-emerald-600" />
                    {hi ? 'खुली' : 'Open'}
                  </span>
                  <span className="font-mono font-bold text-slate-900">{openCount} ({pct(openCount)}%)</span>
                </div>
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-rose-800">
                    <span className="h-2 w-2 rounded-[2px] bg-rose-600" />
                    {hi ? 'लॉक' : 'Locked'}
                  </span>
                  <span className="font-mono font-bold text-slate-900">{lockedCount} ({pct(lockedCount)}%)</span>
                </div>
              </div>
            </div>
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'त्वरित कार्य' : 'Quick Actions'} bodyClassName="p-2.5 grid grid-cols-2 gap-1.5">
            <VFButton size="sm" className="w-full justify-between" onClick={() => onNavigateView('marks')}>
              <span>{hi ? 'अंक प्रविष्टि' : 'Marks Entry'}</span>
              <ClipboardEdit className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('timetable')}>
              <span>{hi ? 'समय-सारणी' : 'Timetable'}</span>
              <Calendar className="h-3.5 w-3.5" />
            </VFButton>
            {onOpenReportCards && (
              <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={onOpenReportCards}>
                <span>{hi ? 'रिपोर्ट कार्ड' : 'Report Cards'}</span>
                <FileSpreadsheet className="h-3.5 w-3.5" />
              </VFButton>
            )}
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('analytics')}>
              <span>{hi ? 'विश्लेषण' : 'Analytics'}</span>
              <BarChart3 className="h-3.5 w-3.5" />
            </VFButton>
          </VFCard>
        </div>
      </div>
    </div>
  );
}

// 2. Exam Timetable (Real Seating Plan Dates + Printable Date-Sheet Draft)
export function ExamTimetableView({ cycles }: { cycles: ExamCycleSummary[] }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const scope = useGlobalStore((s) => s.activeMembership);
  const [selectedCycleId, setSelectedCycleId] = React.useState(cycles[0]?.id || '');

  React.useEffect(() => {
    if (!selectedCycleId && cycles[0]?.id) setSelectedCycleId(cycles[0].id);
  }, [selectedCycleId, cycles]);

  const [draftClass, setDraftClass] = React.useState('Class 10');
  const [draftSubject, setDraftSubject] = React.useState('');
  const [draftDate, setDraftDate] = React.useState('');
  const [draftTime, setDraftTime] = React.useState('09:00 AM – 12:00 PM');
  const [draftRoom, setDraftRoom] = React.useState('');
  const [savingSlot, setSavingSlot] = React.useState(false);

  // Read-only role detection: Teachers cannot set or delete the exam timetable
  const memberships = useGlobalStore((s) => s.memberships);
  const effectiveRoles = getEffectiveRoles(scope, memberships);
  const isTeacherOnly =
    effectiveRoles.includes(ROLES.TEACHER) &&
    !effectiveRoles.includes(ROLES.SCHOOL_ADMIN) &&
    !effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) &&
    !effectiveRoles.includes(ROLES.PRINCIPAL);

  const dateSheetQuery = useQuery({
    queryKey: ['exam-date-sheet', scope?.school_id, selectedCycleId, isTeacherOnly],
    enabled: Boolean(scope?.school_id && selectedCycleId),
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<{
        results?: Array<{
          id: string;
          class_section_label: string;
          subject_name: string;
          exam_date: string;
          start_time: string;
          end_time: string;
          room: string;
        }>;
        is_read_only?: boolean;
      }>(`${BASE}cycles/${selectedCycleId}/date-sheet/`, { signal });
      return {
        isReadOnly: Boolean(res.data.is_read_only) || isTeacherOnly,
        rows: (res.data.results ?? []).map((item) => ({
          id: item.id,
          className: item.class_section_label,
          subject: item.subject_name,
          examDate: item.exam_date,
          timeSlot: [item.start_time, item.end_time].filter(Boolean).join(' – ') || '09:00 AM – 12:00 PM',
          room: item.room || 'TBA',
        })),
      };
    },
  });

  const rows: TimetableDraftRow[] = dateSheetQuery.data?.rows ?? [];
  const isReadOnly = isTeacherOnly || Boolean(dateSheetQuery.data?.isReadOnly);

  const seatingQuery = useQuery({
    queryKey: ['exam-timetable-seating', scope?.school_id, selectedCycleId],
    enabled: Boolean(scope?.school_id) && !isReadOnly,
    queryFn: async ({ signal }) =>
      extractApiList<SeatingPlanSummary>(
        await apiClient.get(`${BASE}seating/`, {
          signal,
          params: { examination: selectedCycleId || undefined, page_size: 100 },
        }),
      ),
  });

  const cycleSeating = (seatingQuery.data ?? []).filter((p) => !selectedCycleId || p.examination === selectedCycleId);
  const activeCycle = cycles.find((c) => c.id === selectedCycleId);

  const handleAddSlot = async () => {
    if (!selectedCycleId || !draftSubject.trim() || !draftDate) {
      showErrorModal({
        title: hi ? 'जानकारी अधूरी है' : 'Missing Details',
        description: hi ? 'कृपया विषय और परीक्षा तिथि दर्ज करें।' : 'Enter both subject name and exam date.',
      });
      return;
    }
    const [startTime, endTime] = draftTime.split(/[–-]/).map((s) => s.trim());
    setSavingSlot(true);
    try {
      await apiClient.post(`${BASE}cycles/${selectedCycleId}/date-sheet/`, {
        class_section_label: draftClass.trim() || 'All',
        subject_name: draftSubject.trim(),
        exam_date: draftDate,
        start_time: startTime || '09:00 AM',
        end_time: endTime || '12:00 PM',
        room: draftRoom.trim() || 'TBA',
      });
      setDraftSubject('');
      setDraftRoom('');
      await dateSheetQuery.refetch();
    } catch (err) {
      showErrorModal({
        title: hi ? 'सहेजने में विफल' : 'Could Not Save Slot',
        description: err instanceof Error ? err.message : (hi ? 'कृपया पुनः प्रयास करें।' : 'Please try again.'),
      });
    } finally {
      setSavingSlot(false);
    }
  };

  const handleDeleteSlot = async (entryId: string) => {
    try {
      await apiClient.delete(`${BASE}date-sheet/${entryId}/`);
      await dateSheetQuery.refetch();
    } catch (err) {
      showErrorModal({
        title: hi ? 'हटाने में विफल' : 'Could Not Remove Slot',
        description: err instanceof Error ? err.message : (hi ? 'कृपया पुनः प्रयास करें।' : 'Please try again.'),
      });
    }
  };

  const handlePrint = () => {
    const bodyRows = rows
      .map(
        (r) =>
          `<tr><td style="padding:6px;border:1px solid #cbd5e1;font-family:monospace">${escapeHtml(r.examDate)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(r.className)}</td><td style="padding:6px;border:1px solid #cbd5e1;font-weight:bold">${escapeHtml(r.subject)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(r.timeSlot)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(r.room)}</td></tr>`
      )
      .join('');
    printHtmlViaIframe(
      `<div style="font-family:sans-serif;padding:24px"><h2>Exam Date-sheet: ${escapeHtml(activeCycle?.name || 'Examination')}</h2><p style="font-size:12px;color:#475569">${escapeHtml(activeCycle?.term_label || '')} · ${escapeHtml(activeCycle?.start_date || '')} to ${escapeHtml(activeCycle?.end_date || '')}</p><table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:12px"><thead><tr><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Date</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Class</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Subject</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Time</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Room</th></tr></thead><tbody>${bodyRows}</tbody></table></div>`,
      'Exam Timetable'
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      <VFPageToolbar>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="w-64">
            <VFSelect
              size="sm"
              value={selectedCycleId}
              onChange={(e) => setSelectedCycleId(String(e.target.value))}
              options={
                cycles.length === 0
                  ? [{ value: '', label: hi ? 'कोई चक्र नहीं' : 'No Exam Cycles' }]
                  : cycles.map((c) => ({ value: c.id, label: `${c.name} (${c.code})` }))
              }
            />
          </div>
          {activeCycle && (
            <VFBadge variant="outline" className="h-8 inline-flex items-center px-2.5 font-mono text-[11px]">
              {activeCycle.start_date} – {activeCycle.end_date}
            </VFBadge>
          )}
        </div>
        <VFButton size="sm" variant="outline" className="h-8" disabled={rows.length === 0} leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={handlePrint}>
          {hi ? 'डेट-शीट प्रिंट' : 'Print Date-sheet'}
        </VFButton>
      </VFPageToolbar>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2 overflow-hidden">
        <VFCard
          className={cn(isReadOnly ? 'lg:col-span-12' : 'lg:col-span-8', 'min-h-0 flex flex-col')}
          title={
            isReadOnly
              ? hi ? 'मेरे विषयों की परीक्षा समय-सारणी' : 'My Subject Exam Schedule'
              : hi ? 'परीक्षा डेट-शीट' : 'Exam Date-sheet Schedule'
          }
          bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          {!isReadOnly && (
            <div className="p-2.5 border-b border-border bg-muted/20 grid grid-cols-2 md:grid-cols-6 gap-2 items-end shrink-0">
              <VFInput label={hi ? 'कक्षा' : 'Class'} value={draftClass} onChange={(e) => setDraftClass(e.target.value)} placeholder="Class 10" />
              <VFInput label={hi ? 'विषय' : 'Subject'} value={draftSubject} onChange={(e) => setDraftSubject(e.target.value)} placeholder="Mathematics" />
              <VFDatePicker label={hi ? 'तिथि' : 'Date'} value={draftDate} onChange={(e) => setDraftDate(e.target.value)} />
              <VFInput label={hi ? 'समय' : 'Time'} value={draftTime} onChange={(e) => setDraftTime(e.target.value)} placeholder="09:00 - 12:00" />
              <VFInput label={hi ? 'कक्ष' : 'Room'} value={draftRoom} onChange={(e) => setDraftRoom(e.target.value)} placeholder="Hall A" />
              <VFButton size="sm" className="h-8" isLoading={savingSlot} leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => void handleAddSlot()}>
                {hi ? 'जोड़ें' : 'Add'}
              </VFButton>
            </div>
          )}
          {dateSheetQuery.isPending ? (
            <div className="p-3"><VFLoadingTable rows={5} cols={6} /></div>
          ) : dateSheetQuery.isError ? (
            <div role="alert" className="p-4 flex items-center justify-between gap-2 text-xs text-destructive">
              <span>{hi ? 'परीक्षा समय-सारणी लोड नहीं हो सकी।' : 'Could not load exam date-sheet.'}</span>
              <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => void dateSheetQuery.refetch()}>
                {hi ? 'पुनः प्रयास' : 'Retry'}
              </VFButton>
            </div>
          ) : rows.length === 0 ? (
            <div className="p-8 flex-1 flex items-center justify-center">
              <VFEmptyState
                compact
                icon={<Calendar className="h-5 w-5" />}
                title={
                  isReadOnly
                    ? hi ? 'आपके किसी विषय की परीक्षा निर्धारित नहीं है' : 'No exam slots scheduled for your subjects'
                    : hi ? 'कोई परीक्षा स्लॉट नहीं जोड़ा गया' : 'No exam slots scheduled yet'
                }
                description={
                  isReadOnly
                    ? hi ? 'विद्यालय प्रशासन द्वारा समय-सारणी प्रकाशित करने पर आपके विषयों की तिथियाँ यहाँ दिखेंगी।' : 'When school admin schedules exams for your assigned classes and subjects, they will appear here.'
                    : hi ? 'ऊपर से विषय, तिथि व समय जोड़कर प्रिंट करने योग्य डेट-शीट बनाएँ।' : 'Add subjects, dates, and timings above to build a printable exam date-sheet.'
                }
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{hi ? 'तिथि' : 'Date'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'सेक्शन' : 'Section'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'विषय' : 'Subject'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'समय' : 'Time'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'कक्ष' : 'Room'}</VFTableHeaderCell>
                  {!isReadOnly && (
                    <VFTableHeaderCell sticky align="right">{hi ? 'हटाएँ' : 'Remove'}</VFTableHeaderCell>
                  )}
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {rows.map((r) => {
                  const parsed = splitClassSection(r.className);
                  return (
                  <VFTableRow key={r.id}>
                    <VFTableCell className="font-mono text-xs font-bold">{r.examDate}</VFTableCell>
                    <VFTableCell align="center" className="text-xs font-semibold text-slate-800">{parsed.className}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-slate-700">{parsed.section}</VFTableCell>
                    <VFTableCell className="font-bold text-slate-950">{r.subject}</VFTableCell>
                    <VFTableCell className="text-xs">{r.timeSlot}</VFTableCell>
                    <VFTableCell className="text-xs font-mono">{r.room}</VFTableCell>
                    {!isReadOnly && (
                      <VFTableCell align="right">
                        <VFButton size="sm" variant="outline" onClick={() => void handleDeleteSlot(r.id)}>
                          <Trash2 className="h-3.5 w-3.5 text-rose-700" />
                        </VFButton>
                      </VFTableCell>
                    )}
                  </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
          )}
          <div className="px-3 py-1.5 border-t border-border bg-slate-50 text-[11px] text-slate-600 shrink-0">
            {isReadOnly
              ? hi ? 'केवल आपके आवंटित विषयों की परीक्षा तिथियाँ दिखाई जा रही हैं (केवल देखने हेतु)।' : 'Showing only exams scheduled for your assigned classes and subjects (read-only).'
              : hi ? 'नोट: डेट-शीट सर्वर डेटाबेस में सुरक्षित रूप से सहेजी जाती है।' : 'Synced: Date-sheet slots persist to the school database for this exam cycle.'}
          </div>
        </VFCard>

        {!isReadOnly && (
          <VFCard className="lg:col-span-4 min-h-0 flex flex-col" title={hi ? 'सीटिंग प्लान तिथियाँ (सर्वर)' : 'Seating Plan Sessions'} bodyClassName="p-0 flex-1 min-h-0 overflow-y-auto divide-y divide-border">
            {seatingQuery.isPending ? (
              <div className="p-3"><VFLoadingTable rows={4} cols={2} /></div>
            ) : cycleSeating.length === 0 ? (
              <div className="p-6 text-xs text-slate-600">
                {hi ? 'इस चक्र के लिए कोई सीटिंग प्लान नहीं मिला।' : 'No room seating plans published for this cycle yet.'}
              </div>
            ) : (
              cycleSeating.map((sp) => (
                <div key={sp.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-slate-950">{sp.room}</p>
                    <p className="font-mono text-[11px] text-slate-600">{sp.exam_date} · {sp.sitting}</p>
                  </div>
                  <VFBadge variant={sp.is_published ? 'success' : 'outline'} className="font-mono text-[10px]">
                    {sp.capacity} {hi ? 'सीट' : 'seats'}
                  </VFBadge>
                </div>
              ))
            )}
          </VFCard>
        )}
      </div>
    </div>
  );
}

// 3. Grading Scale Configuration
export function ExamGradingConfigView({
  onSaved,
}: {
  onSaved?: (bands: GradeBand[]) => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const schoolId = useGlobalStore((s) => s.activeMembership?.school_id);
  const initialBands = React.useMemo(() => loadGradeBands(schoolId), [schoolId]);
  const [savedBandsSnapshot, setSavedBandsSnapshot] = React.useState<GradeBand[]>(initialBands);
  const [bands, setBands] = React.useState<GradeBand[]>(initialBands);

  React.useEffect(() => {
    setSavedBandsSnapshot(initialBands);
    setBands(initialBands);
    if (!schoolId) return;
    let cancelled = false;
    apiClient
      .get<{ bands?: GradeBand[] }>(`${BASE}grading-scale/`)
      .then((res) => {
        if (!cancelled && Array.isArray(res.data?.bands) && res.data.bands.length > 0) {
          setSavedBandsSnapshot(res.data.bands);
          setBands(res.data.bands);
          saveGradeBands(schoolId, res.data.bands);
          onSaved?.(res.data.bands);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId, initialBands]);

  const isGradingDirty = React.useMemo(
    () => JSON.stringify(bands) !== JSON.stringify(savedBandsSnapshot),
    [bands, savedBandsSnapshot],
  );

  const saveBandsDirectly = React.useCallback((): boolean => {
    const cleaned = bands.filter((b) => b.grade.trim()).sort((a, b) => b.minPct - a.minPct);
    if (cleaned.length === 0) {
      showErrorModal({
        title: hi ? 'ग्रेड आवश्यक हैं' : 'At Least One Grade Required',
        description: hi ? 'कृपया कम से कम एक ग्रेड बैंड रखें।' : 'Define at least one grade band before saving.',
      });
      return false;
    }
    saveGradeBands(schoolId, cleaned);
    setSavedBandsSnapshot(cleaned);
    setBands(cleaned);
    onSaved?.(cleaned);
    if (schoolId) {
      apiClient.put(`${BASE}grading-scale/`, { bands: cleaned }).catch(() => {});
    }
    return true;
  }, [bands, hi, schoolId, onSaved]);

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty: isGradingDirty,
    title: hi ? 'असहेजे ग्रेडिंग स्केल बदलाव' : 'Unsaved Grading Scale Changes',
    description: hi
      ? 'ग्रेड बैंड में किए गए बदलाव अभी सहेजे नहीं गए हैं। बाहर जाने से पहले सहेजें या छोड़ें।'
      : 'You have unsaved changes to the grading scale. Save or discard them before leaving.',
    onSaveAndLeave: () => saveBandsDirectly(),
    onDiscard: () => setBands(savedBandsSnapshot),
  });

  const updateBand = (index: number, patch: Partial<GradeBand>) => {
    setBands((prev) => prev.map((b, i) => (i === index ? { ...b, ...patch } : b)));
  };

  const handleSave = async () => {
    const cleaned = bands.filter((b) => b.grade.trim()).sort((a, b) => b.minPct - a.minPct);
    if (cleaned.length === 0) {
      showErrorModal({
        title: hi ? 'ग्रेड आवश्यक हैं' : 'At Least One Grade Required',
        description: hi ? 'कृपया कम से कम एक ग्रेड बैंड रखें।' : 'Define at least one grade band before saving.',
      });
      return;
    }
    const ok = await confirmAction({
      title: hi ? 'ग्रेडिंग नियम सहेजें?' : 'Save Grading Scale?',
      description: hi
        ? 'अंक प्रविष्टि, परिणाम विश्लेषण और रिपोर्ट में यही ग्रेड सीमाएँ उपयोग होंगी।'
        : 'Updated thresholds will immediately apply across Marks Entry, Result Analytics, and Reports.',
      confirmLabel: hi ? 'सहेजें' : 'Save Scale',
      cancelLabel: hi ? 'रद्द करें' : 'Cancel',
      variant: 'success',
    });
    if (!ok) return;
    saveGradeBands(schoolId, cleaned);
    setSavedBandsSnapshot(cleaned);
    setBands(cleaned);
    onSaved?.(cleaned);
    if (schoolId) {
      apiClient.put(`${BASE}grading-scale/`, { bands: cleaned }).catch(() => {});
    }
    showCompletionModal({
      title: hi ? 'ग्रेडिंग स्केल सहेजा गया' : 'Grading Scale Saved',
      description: hi ? `${cleaned.length} ग्रेड बैंड सक्रिय किए गए।` : `${cleaned.length} grade bands are now active for this school.`,
    });
  };

  const handleReset = async () => {
    const ok = await confirmAction({
      title: hi ? 'डिफ़ॉल्ट CBSE स्केल पुनर्स्थापित करें?' : 'Reset to Default Scale?',
      description: hi ? 'A1–E मानक सीमाएँ वापस आ जाएँगी।' : 'Restore standard A1–E thresholds (Pass: 33%+).',
      confirmLabel: hi ? 'रीसेट करें' : 'Reset',
      variant: 'warning',
    });
    if (!ok) return;
    const defaults = resetGradeBands(schoolId);
    setSavedBandsSnapshot(defaults);
    setBands(defaults);
    onSaved?.(defaults);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-slate-700" />
            <span className="text-xs font-bold text-slate-900">
              {hi ? 'ग्रेड सीमाएँ और उत्तीर्ण नियम (CBSE मानक अनुकूलित)' : 'Configure Grade Bands, GPA Points & Pass Threshold'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <VFButton size="sm" variant="outline" leftIcon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => void handleReset()}>
              {hi ? 'डिफ़ॉल्ट' : 'Reset Default'}
            </VFButton>
            <VFButton
              size="sm"
              variant="outline"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setBands((prev) => [...prev, { grade: 'NEW', minPct: 0, maxPct: 0, gradePoint: 0, isPassing: false, remark: '' }])}
            >
              {hi ? 'बैंड जोड़ें' : 'Add Band'}
            </VFButton>
            <VFButton size="sm" leftIcon={<Save className="h-3.5 w-3.5" />} onClick={() => void handleSave()}>
              {hi ? 'स्केल सहेजें' : 'Save Scale'}
            </VFButton>
          </div>
        </div>
        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell sticky>{hi ? 'ग्रेड' : 'Grade'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'न्यूनतम %' : 'Min %'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'अधिकतम %' : 'Max %'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'ग्रेड पॉइंट' : 'GPA Point'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'परिणाम' : 'Pass?'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'टिप्पणी' : 'Remark'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="right">{hi ? 'हटाएँ' : 'Remove'}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {bands.map((band, idx) => (
              <VFTableRow key={`${idx}-${band.grade}`}>
                <VFTableCell>
                  <input
                    type="text"
                    value={band.grade}
                    onChange={(e) => updateBand(idx, { grade: e.target.value.toUpperCase() })}
                    className="h-8 w-20 rounded-[4px] border border-border px-2 font-mono text-xs font-bold text-slate-950"
                  />
                </VFTableCell>
                <VFTableCell align="center">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={band.minPct}
                    onChange={(e) => updateBand(idx, { minPct: Number(e.target.value) })}
                    className="h-8 w-20 rounded-[4px] border border-border px-2 font-mono text-xs text-center"
                  />
                </VFTableCell>
                <VFTableCell align="center">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={band.maxPct}
                    onChange={(e) => updateBand(idx, { maxPct: Number(e.target.value) })}
                    className="h-8 w-20 rounded-[4px] border border-border px-2 font-mono text-xs text-center"
                  />
                </VFTableCell>
                <VFTableCell align="center">
                  <input
                    type="number"
                    step={0.5}
                    min={0}
                    max={10}
                    value={band.gradePoint}
                    onChange={(e) => updateBand(idx, { gradePoint: Number(e.target.value) })}
                    className="h-8 w-20 rounded-[4px] border border-border px-2 font-mono text-xs text-center"
                  />
                </VFTableCell>
                <VFTableCell align="center">
                  <button
                    type="button"
                    onClick={() => updateBand(idx, { isPassing: !band.isPassing })}
                    className={cn(
                      'px-2.5 py-1 rounded-[4px] border text-[11px] font-bold transition-colors',
                      band.isPassing
                        ? 'bg-emerald-50 border-emerald-700 text-emerald-900'
                        : 'bg-rose-50 border-rose-700 text-rose-900'
                    )}
                  >
                    {band.isPassing ? (hi ? 'उत्तीर्ण' : 'Pass') : hi ? 'अनुत्तीर्ण' : 'Fail'}
                  </button>
                </VFTableCell>
                <VFTableCell>
                  <input
                    type="text"
                    value={band.remark}
                    onChange={(e) => updateBand(idx, { remark: e.target.value })}
                    className="h-8 w-44 rounded-[4px] border border-border px-2 text-xs"
                  />
                </VFTableCell>
                <VFTableCell align="right">
                  <VFButton size="sm" variant="outline" onClick={() => setBands((prev) => prev.filter((_, i) => i !== idx))}>
                    <Trash2 className="h-3.5 w-3.5 text-rose-700" />
                  </VFButton>
                </VFTableCell>
              </VFTableRow>
            ))}
          </VFTableBody>
        </VFTable>
        <div className="px-3 py-1.5 border-t border-border bg-slate-50 text-[11px] text-slate-600 shrink-0">
          {hi
            ? 'नोट: यह विद्यालय-स्तरीय ग्रेडिंग नियम इस ब्राउज़र में सहेजा जाता है और अंक प्रविष्टि, विश्लेषण व रिपोर्ट पर तुरंत लागू होता है।'
            : 'Note: Grading thresholds are stored per school locally and immediately drive Marks Entry, Result Analytics, and Reports.'}
        </div>
      </VFCard>
      <UnsavedChangesDialog
        guard={unsavedGuard}
        saveLabel={hi ? 'सहेजें और जाएँ' : 'Save & Leave'}
      />
    </div>
  );
}

// 4. Result Analytics (Computed from real StudentExamMark records, incl. Needs Attention)
export function ExamResultAnalyticsView({
  cycles,
  gradeBands,
}: {
  cycles: ExamCycleSummary[];
  gradeBands: GradeBand[];
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const scope = useGlobalStore((s) => s.activeMembership);
  const [selectedCycleId, setSelectedCycleId] = React.useState(cycles[0]?.id || '');
  const [classFilter, setClassFilter] = React.useState('');
  const [subjectFilter, setSubjectFilter] = React.useState('');
  const [attentionThreshold, setAttentionThreshold] = React.useState<'33' | '50' | '60'>('50');

  React.useEffect(() => {
    if (!selectedCycleId && cycles[0]?.id) setSelectedCycleId(cycles[0].id);
  }, [selectedCycleId, cycles]);

  const marksQuery = useQuery({
    queryKey: ['exam-analytics-marks', scope?.school_id, selectedCycleId],
    enabled: Boolean(scope?.school_id && selectedCycleId),
    queryFn: async ({ signal }) =>
      extractApiList<ExamMarkRow>(
        await apiClient.get(`${BASE}marks/`, {
          signal,
          params: { examination: selectedCycleId, scope: 'analytics' },
        }),
      ),
  });

  const allMarks = marksQuery.data ?? [];
  const classOptions = React.useMemo(
    () => Array.from(new Set(allMarks.map((m) => m.class_section_label).filter(Boolean))).sort(),
    [allMarks]
  );
  const subjectOptions = React.useMemo(
    () => Array.from(new Set(allMarks.map((m) => m.subject_name).filter(Boolean))).sort(),
    [allMarks]
  );

  const marks = React.useMemo(
    () =>
      allMarks.filter((m) => {
        if (classFilter && m.class_section_label !== classFilter) return false;
        if (subjectFilter && m.subject_name !== subjectFilter) return false;
        return true;
      }),
    [allMarks, classFilter, subjectFilter]
  );

  const thresholdNum = Number(attentionThreshold) || 50;
  const presentMarks = marks.filter((m) => !m.is_absent && Number(m.max_total_marks) > 0);
  const passedCount = presentMarks.filter((m) =>
    isPassingPercentage((Number(m.total_marks) / Number(m.max_total_marks)) * 100, gradeBands)
  ).length;
  const passRate = presentMarks.length > 0 ? Math.round((passedCount / presentMarks.length) * 100) : 0;
  const avgPct =
    presentMarks.length > 0
      ? Math.round(
          presentMarks.reduce((s, m) => s + (Number(m.total_marks) / Number(m.max_total_marks)) * 100, 0) /
            presentMarks.length
        )
      : 0;
  const uniqueStudents = new Set(marks.map((m) => m.admission_number)).size;

  const subjectStats = React.useMemo(() => {
    const map = new Map<string, { sumPct: number; count: number; pass: number }>();
    for (const m of presentMarks) {
      const p = (Number(m.total_marks) / Number(m.max_total_marks)) * 100;
      const cur = map.get(m.subject_name) ?? { sumPct: 0, count: 0, pass: 0 };
      cur.sumPct += p;
      cur.count += 1;
      if (isPassingPercentage(p, gradeBands)) cur.pass += 1;
      map.set(m.subject_name, cur);
    }
    return Array.from(map.entries())
      .map(([subject, v]) => ({
        subject,
        avg: Math.round(v.sumPct / v.count),
        passRate: Math.round((v.pass / v.count) * 100),
        count: v.count,
      }))
      .sort((a, b) => a.avg - b.avg);
  }, [presentMarks, gradeBands]);

  const gradeDist = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const m of marks) {
      const g = computeGradeFromBands(Number(m.total_marks), Number(m.max_total_marks), m.is_absent, gradeBands);
      map.set(g, (map.get(g) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [marks, gradeBands]);

  const studentAgg = React.useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        adm: string;
        cls: string;
        total: number;
        max: number;
        absentSubjects: string[];
        weakSubjects: Array<{ name: string; score: string; pct: number; failing: boolean }>;
      }
    >();
    for (const m of marks) {
      const cur = map.get(m.admission_number) ?? {
        name: m.student_name,
        adm: m.admission_number,
        cls: m.class_section_label,
        total: 0,
        max: 0,
        absentSubjects: [],
        weakSubjects: [],
      };
      if (m.is_absent) {
        cur.absentSubjects.push(m.subject_name);
      } else if (Number(m.max_total_marks) > 0) {
        const obtained = Number(m.total_marks);
        const mx = Number(m.max_total_marks);
        const p = Math.round((obtained / mx) * 100);
        cur.total += obtained;
        cur.max += mx;
        if (p < thresholdNum) {
          cur.weakSubjects.push({
            name: m.subject_name,
            score: `${obtained}/${mx}`,
            pct: p,
            failing: !isPassingPercentage(p, gradeBands),
          });
        }
      }
      map.set(m.admission_number, cur);
    }
    return Array.from(map.values()).map((s) => ({
      ...s,
      pct: s.max > 0 ? Math.round((s.total / s.max) * 100) : 0,
    }));
  }, [marks, thresholdNum, gradeBands]);

  const studentsNeedingAttention = React.useMemo(
    () =>
      studentAgg
        .filter((s) => s.absentSubjects.length > 0 || s.weakSubjects.length > 0 || (s.max > 0 && s.pct < thresholdNum))
        .sort((a, b) => {
          const aFail = a.weakSubjects.some((w) => w.failing) ? 0 : a.absentSubjects.length > 0 ? 1 : 2;
          const bFail = b.weakSubjects.some((w) => w.failing) ? 0 : b.absentSubjects.length > 0 ? 1 : 2;
          if (aFail !== bFail) return aFail - bFail;
          return a.pct - b.pct;
        }),
    [studentAgg, thresholdNum]
  );

  const topPerformers = React.useMemo(
    () =>
      studentAgg
        .filter((s) => s.max > 0)
        .sort((a, b) => b.pct - a.pct)
        .slice(0, 6),
    [studentAgg]
  );

  const maxGradeCount = Math.max(1, ...gradeDist.map(([, c]) => c));

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-y-auto no-scrollbar pb-2">
      <VFPageToolbar>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="w-56">
            <VFSelect
              size="sm"
              value={selectedCycleId}
              onChange={(e) => setSelectedCycleId(String(e.target.value))}
              options={
                cycles.length === 0
                  ? [{ value: '', label: hi ? 'कोई परीक्षा चक्र नहीं' : 'No Exam Cycles' }]
                  : cycles.map((c) => ({ value: c.id, label: `${c.name} (${c.code})` }))
              }
            />
          </div>
          <div className="w-36">
            <VFSelect
              size="sm"
              value={classFilter}
              onChange={(e) => setClassFilter(String(e.target.value))}
              options={[
                { value: '', label: hi ? 'सभी कक्षाएँ' : 'All Classes' },
                ...classOptions.map((c) => ({ value: c, label: c })),
              ]}
            />
          </div>
          <div className="w-40">
            <VFSelect
              size="sm"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(String(e.target.value))}
              options={[
                { value: '', label: hi ? 'सभी विषय' : 'All Subjects' },
                ...subjectOptions.map((s) => ({ value: s, label: s })),
              ]}
            />
          </div>
          <div className="w-44">
            <VFSelect
              size="sm"
              value={attentionThreshold}
              onChange={(e) => setAttentionThreshold(String(e.target.value) as '33' | '50' | '60')}
              options={[
                { value: '33', label: hi ? 'ध्यान: < 33% (अनुत्तीर्ण)' : 'Flag: < 33% (Failing)' },
                { value: '50', label: hi ? 'ध्यान: < 50% (कमज़ोर)' : 'Flag: < 50% (Needs Help)' },
                { value: '60', label: hi ? 'ध्यान: < 60% (निगरानी)' : 'Flag: < 60% (Watchlist)' },
              ]}
            />
          </div>
        </div>
        <VFBadge variant="outline" className="h-8 inline-flex items-center px-2.5 font-mono text-[11px]">
          {marks.length} {hi ? 'अंक प्रविष्टियाँ' : 'mark entries'}
        </VFBadge>
      </VFPageToolbar>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
        <VFStatCard title={hi ? 'मूल्यांकित छात्र' : 'Students Evaluated'} value={String(uniqueStudents)} accentColor="none" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'उत्तीर्ण दर' : 'Pass Rate'} value={`${passRate}%`} accentColor="none" icon={<CheckCircle2 className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'औसत प्रतिशत' : 'Average Score'} value={`${avgPct}%`} accentColor="none" icon={<BarChart3 className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'ध्यान देने योग्य छात्र' : 'Needs Attention'} value={String(studentsNeedingAttention.length)} accentColor="none" icon={<Award className="h-[18px] w-[18px]" />} />
      </div>

      {marksQuery.isPending ? (
        <VFCard bodyClassName="p-2.5"><VFLoadingTable rows={5} cols={4} /></VFCard>
      ) : marksQuery.isError ? (
        <VFCard bodyClassName="p-4">
          <div role="alert" className="flex items-center justify-between gap-2 text-xs text-destructive">
            <span>{hi ? 'परिणाम विश्लेषण डेटा लोड नहीं हो सका।' : 'Could not load result analytics.'}</span>
            <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => void marksQuery.refetch()}>
              {hi ? 'पुनः प्रयास' : 'Retry'}
            </VFButton>
          </div>
        </VFCard>
      ) : marks.length === 0 ? (
        <VFCard className="flex-1 flex items-center justify-center" bodyClassName="p-3">
          <VFEmptyState
            compact
            icon={<BarChart3 className="h-5 w-5" />}
            title={hi ? 'अभी कोई अंक उपलब्ध नहीं' : 'No marks recorded for this exam cycle'}
            description={hi ? 'परिणाम विश्लेषण देखने के लिए पहले Marks Entry में अंक सहेजें।' : 'Enter subject marks in Marks Entry to see pass rates, students needing attention, and top performers.'}
          />
        </VFCard>
      ) : (
        <div className="space-y-2 shrink-0">
          {/* Students Who Need More Attention */}
          <VFCard
            title={
              hi
                ? `अधिक ध्यान देने योग्य छात्र (${studentsNeedingAttention.length})`
                : `Students Who Need More Attention (${studentsNeedingAttention.length})`
            }
            actions={
              <VFBadge variant={studentsNeedingAttention.length > 0 ? 'danger' : 'success'} className="text-[11px]">
                {hi ? `< ${thresholdNum}% या अनुपस्थित` : `< ${thresholdNum}% or Absent`}
              </VFBadge>
            }
            bodyClassName="p-0 overflow-hidden"
          >
            {studentsNeedingAttention.length === 0 ? (
              <div className="p-4 text-xs text-emerald-800 bg-emerald-50/50 font-medium">
                {hi
                  ? `चयनित सीमा (< ${thresholdNum}%) में कोई भी छात्र पिछड़ता नहीं दिख रहा है।`
                  : `All evaluated students are scoring ${thresholdNum}% or above with no absences.`}
              </div>
            ) : (
              <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none max-h-[300px]">
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell sticky>{hi ? 'छात्र नाम' : 'Student Name'}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="center">{hi ? 'सेक्शन' : 'Section'}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="center">{hi ? 'कुल %' : 'Overall %'}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky>{hi ? 'कमज़ोर / अनुपस्थित विषय' : 'Subjects Needing Help'}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {studentsNeedingAttention.slice(0, 40).map((stu) => {
                    const parsed = splitClassSection(stu.cls);
                    const hasFail = stu.weakSubjects.some((w) => w.failing);
                    const hasAbsent = stu.absentSubjects.length > 0;
                    const focusSummary = [
                      ...stu.weakSubjects.map((w) => `${w.name} (${w.score})`),
                      ...stu.absentSubjects.map((s) => `${s} (AB)`),
                    ].join(', ');
                    return (
                      <VFTableRow key={stu.adm} className={hasFail ? 'bg-rose-50/35' : undefined}>
                        <VFTableCell className="font-bold text-slate-950">{stu.name}</VFTableCell>
                        <VFTableCell className="font-mono text-xs text-slate-700">{stu.adm}</VFTableCell>
                        <VFTableCell align="center" className="text-xs font-semibold text-slate-800">{parsed.className}</VFTableCell>
                        <VFTableCell align="center" className="text-xs text-slate-700">{parsed.section}</VFTableCell>
                        <VFTableCell align="center" className={cn('font-mono font-bold text-xs', hasFail ? 'text-rose-700' : 'text-amber-800')}>
                          {stu.max > 0 ? `${stu.pct}%` : 'AB'}
                        </VFTableCell>
                        <VFTableCell className="text-xs text-slate-800 max-w-[320px] truncate" title={focusSummary}>
                          {focusSummary || '—'}
                        </VFTableCell>
                        <VFTableCell align="center">
                          <VFBadge variant={hasFail ? 'danger' : hasAbsent ? 'warning' : 'outline'} className="text-[10px]">
                            {hasFail
                              ? hi ? 'अनुत्तीर्ण' : 'Failing'
                              : hasAbsent
                                ? hi ? 'अनुपस्थित' : 'Absent'
                                : hi ? 'अतिरिक्त ध्यान' : 'Needs Help'}
                          </VFBadge>
                        </VFTableCell>
                      </VFTableRow>
                    );
                  })}
                </VFTableBody>
              </VFTable>
            )}
          </VFCard>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2">
            <VFCard className="lg:col-span-7 flex flex-col" title={hi ? 'शीर्ष प्रदर्शन करने वाले छात्र' : 'Top Performers'} bodyClassName="p-0 overflow-hidden">
              <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell sticky align="center">#</VFTableHeaderCell>
                    <VFTableHeaderCell sticky>{hi ? 'छात्र नाम' : 'Student Name'}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="center">{hi ? 'सेक्शन' : 'Section'}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="right">{hi ? 'कुल' : 'Total'}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="center">{hi ? 'प्रतिशत' : 'Score %'}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky align="center">{hi ? 'ग्रेड' : 'Grade'}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {topPerformers.map((stu, idx) => {
                    const parsed = splitClassSection(stu.cls);
                    return (
                    <VFTableRow key={stu.adm}>
                      <VFTableCell align="center" className="font-mono font-bold text-slate-700">{idx + 1}</VFTableCell>
                      <VFTableCell className="font-bold text-slate-950 truncate">{stu.name}</VFTableCell>
                      <VFTableCell align="center" className="text-xs font-semibold text-slate-800">{parsed.className}</VFTableCell>
                      <VFTableCell align="center" className="text-xs text-slate-700">{parsed.section}</VFTableCell>
                      <VFTableCell align="right" className="font-mono text-xs">{stu.total}/{stu.max}</VFTableCell>
                      <VFTableCell align="center" className="font-mono font-bold">{stu.pct}%</VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant="success">{computeGradeFromBands(stu.total, stu.max, false, gradeBands)}</VFBadge>
                      </VFTableCell>
                    </VFTableRow>
                    );
                  })}
                </VFTableBody>
              </VFTable>
            </VFCard>

            <div className="lg:col-span-5 flex flex-col gap-2">
              <VFCard className="flex flex-col" title={hi ? 'विषय-वार औसत स्कोर' : 'Subject Averages'} bodyClassName="p-2.5 space-y-2">
                {subjectStats.map((s) => (
                  <div key={s.subject} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-950 truncate">{s.subject}</span>
                      <span className="font-mono font-bold text-slate-800">
                        {s.avg}% <span className="text-slate-500 font-medium">({s.passRate}% pass)</span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-[3px] bg-slate-100 border border-border overflow-hidden">
                      <div className={cn('h-full', s.avg < 50 ? 'bg-rose-600' : 'bg-primary')} style={{ width: `${Math.max(8, s.avg)}%` }} />
                    </div>
                  </div>
                ))}
              </VFCard>

              <VFCard className="shrink-0" title={hi ? 'ग्रेड वितरण' : 'Grade Distribution'} bodyClassName="p-2.5 space-y-1.5">
                {gradeDist.map(([grade, count]) => (
                  <div key={grade} className="flex items-center gap-2 text-xs">
                    <span className="w-8 font-mono font-bold text-slate-900">{grade}</span>
                    <div className="flex-1 h-2.5 rounded-[3px] bg-slate-100 border border-border overflow-hidden">
                      <div
                        className={cn('h-full', grade === 'AB' || grade === 'E' ? 'bg-rose-600' : 'bg-emerald-600')}
                        style={{ width: `${Math.max(8, Math.round((count / maxGradeCount) * 100))}%` }}
                      />
                    </div>
                    <span className="w-8 text-right font-mono font-bold">{count}</span>
                  </div>
                ))}
              </VFCard>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 5. Exam Reports (CSV + Print Register)
export function ExamReportsView({
  cycles,
  gradeBands,
}: {
  cycles: ExamCycleSummary[];
  gradeBands: GradeBand[];
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const scope = useGlobalStore((s) => s.activeMembership);
  const [selectedCycleId, setSelectedCycleId] = React.useState(cycles[0]?.id || '');
  const [classFilter, setClassFilter] = React.useState('');

  React.useEffect(() => {
    if (!selectedCycleId && cycles[0]?.id) setSelectedCycleId(cycles[0].id);
  }, [selectedCycleId, cycles]);

  const marksQuery = useQuery({
    queryKey: ['exam-reports-marks', scope?.school_id, selectedCycleId],
    enabled: Boolean(scope?.school_id && selectedCycleId),
    queryFn: async ({ signal }) =>
      extractApiList<ExamMarkRow>(
        await apiClient.get(`${BASE}marks/`, {
          signal,
          params: { examination: selectedCycleId },
        }),
      ),
  });

  const marks = marksQuery.data ?? [];
  const classes = React.useMemo(
    () => Array.from(new Set(marks.map((m) => m.class_section_label).filter(Boolean))).sort(),
    [marks]
  );
  const filtered = classFilter ? marks.filter((m) => m.class_section_label === classFilter) : marks;
  const activeCycle = cycles.find((c) => c.id === selectedCycleId);

  const exportCsv = () => {
    const header = ['Admission No', 'Student', 'Class', 'Subject', 'Theory', 'Practical', 'Total', 'Max', 'Grade', 'Absent', 'Remarks'];
    const rows = filtered.map((m) => [
      m.admission_number,
      m.student_name,
      m.class_section_label,
      m.subject_name,
      m.theory_marks,
      m.practical_marks,
      m.total_marks,
      m.max_total_marks,
      computeGradeFromBands(Number(m.total_marks), Number(m.max_total_marks), m.is_absent, gradeBands),
      m.is_absent ? 'Yes' : 'No',
      m.remarks,
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `exam-report-${(activeCycle?.code || 'cycle').replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showCompletionModal({
      title: hi ? 'रिपोर्ट डाउनलोड पूर्ण' : 'CSV Report Exported',
      description: hi ? `${filtered.length} अंक रिकॉर्ड डाउनलोड हुए।` : `Exported ${filtered.length} exam mark record(s).`,
    });
  };

  const printReport = () => {
    const rowsHtml = filtered
      .map(
        (m) =>
          `<tr><td style="padding:5px;border:1px solid #cbd5e1;font-family:monospace">${escapeHtml(m.admission_number)}</td><td style="padding:5px;border:1px solid #cbd5e1">${escapeHtml(m.student_name)}</td><td style="padding:5px;border:1px solid #cbd5e1">${escapeHtml(m.class_section_label)}</td><td style="padding:5px;border:1px solid #cbd5e1">${escapeHtml(m.subject_name)}</td><td style="padding:5px;border:1px solid #cbd5e1;text-align:center">${escapeHtml(m.total_marks)}/${escapeHtml(m.max_total_marks)}</td><td style="padding:5px;border:1px solid #cbd5e1;text-align:center;font-weight:bold">${escapeHtml(computeGradeFromBands(Number(m.total_marks), Number(m.max_total_marks), m.is_absent, gradeBands))}</td></tr>`
      )
      .join('');
    printHtmlViaIframe(
      `<div style="font-family:sans-serif;padding:24px"><h2>Exam Result Register — ${escapeHtml(activeCycle?.name || '')}</h2><table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:12px"><thead><tr><th style="padding:5px;border:1px solid #cbd5e1;text-align:left">Adm No</th><th style="padding:5px;border:1px solid #cbd5e1;text-align:left">Student</th><th style="padding:5px;border:1px solid #cbd5e1;text-align:left">Class</th><th style="padding:5px;border:1px solid #cbd5e1;text-align:left">Subject</th><th style="padding:5px;border:1px solid #cbd5e1">Marks</th><th style="padding:5px;border:1px solid #cbd5e1">Grade</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`,
      'Exam Result Report'
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-64">
              <VFSelect
                size="sm"
                value={selectedCycleId}
                onChange={(e) => setSelectedCycleId(String(e.target.value))}
                options={
                  cycles.length === 0
                    ? [{ value: '', label: hi ? 'कोई चक्र नहीं' : 'No Exam Cycles' }]
                    : cycles.map((c) => ({ value: c.id, label: `${c.name} (${c.code})` }))
                }
              />
            </div>
            <div className="w-40">
              <VFSelect
                size="sm"
                value={classFilter}
                onChange={(e) => setClassFilter(String(e.target.value))}
                options={[
                  { value: '', label: hi ? 'सभी कक्षाएँ' : 'All Classes' },
                  ...classes.map((c) => ({ value: c, label: c })),
                ]}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <VFButton size="sm" variant="outline" className="h-8" disabled={filtered.length === 0} leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={printReport}>
              {hi ? 'प्रिंट' : 'Print'}
            </VFButton>
            <VFButton size="sm" className="h-8" disabled={filtered.length === 0} leftIcon={<Download className="h-3.5 w-3.5" />} onClick={exportCsv}>
              {hi ? 'CSV डाउनलोड' : 'Export CSV'}
            </VFButton>
          </div>
        </div>
        {marksQuery.isPending ? (
          <div className="p-4"><VFLoadingTable rows={6} cols={7} /></div>
        ) : marksQuery.isError ? (
          <div role="alert" className="p-4 flex items-center justify-between gap-2 text-xs text-destructive">
            <span>{hi ? 'परीक्षा रिपोर्ट लोड नहीं हो सकी।' : 'Could not load exam report records.'}</span>
            <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => void marksQuery.refetch()}>
              {hi ? 'पुनः प्रयास' : 'Retry'}
            </VFButton>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 flex-1 flex items-center justify-center">
            <VFEmptyState
              compact
              icon={<FileSpreadsheet className="h-5 w-5" />}
              title={hi ? 'कोई रिपोर्ट रिकॉर्ड नहीं मिला' : 'No exam result records'}
              description={hi ? 'अन्य परीक्षा चक्र या कक्षा चुनें।' : 'Select a cycle with saved marks to print or export results.'}
            />
          </div>
        ) : (
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'छात्र नाम' : 'Student Name'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'सेक्शन' : 'Section'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'विषय' : 'Subject'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'अंक' : 'Marks'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'ग्रेड' : 'Grade'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {filtered.map((m) => {
                const g = computeGradeFromBands(Number(m.total_marks), Number(m.max_total_marks), m.is_absent, gradeBands);
                const parsed = splitClassSection(m.class_section_label);
                return (
                  <VFTableRow key={m.id}>
                    <VFTableCell className="font-mono text-xs">{m.admission_number}</VFTableCell>
                    <VFTableCell className="font-bold text-slate-950">{m.student_name}</VFTableCell>
                    <VFTableCell align="center" className="text-xs font-semibold text-slate-800">{parsed.className}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-slate-700">{parsed.section}</VFTableCell>
                    <VFTableCell className="text-xs">{m.subject_name}</VFTableCell>
                    <VFTableCell align="center" className="font-mono font-bold">
                      {m.is_absent ? 'AB' : `${m.total_marks}/${m.max_total_marks}`}
                    </VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={m.is_absent || g === 'E' ? 'danger' : 'success'}>{g}</VFBadge>
                    </VFTableCell>
                  </VFTableRow>
                );
              })}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>
    </div>
  );
}
