import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  VFPageContainer,
  VFPageToolbar,
  VFCard,
  VFButton,
  VFBadge,
  cn,
} from '@vidyafloww/ui';
import {
  Users,
  UserPlus,
  Wallet,
  PhoneCall,
  ClipboardCheck,
  Megaphone,
  ListChecks,
  GraduationCap,
  CalendarCheck,
  FileSpreadsheet,
  Calendar,
  Search,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  ArrowUpRight,
  Banknote,
  Home,
  Layers,
  RotateCcw,
  Check,
  Plus,
  Trash2,
  UserCheck,
  MessageSquareWarning,
} from 'lucide-react';
import { useGlobalStore, getEffectiveUserRoles, DEFAULT_DASHBOARD_SHORTCUTS } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import { apiClient } from '@vidyafloww/api';
import { isDashboardRouteAccessible, ARCHIVED_SHORTCUTS } from '../components/dashboard/QuickActionsCard';
import { useSchoolModuleSettings } from '../lib/schoolModules';
import { showToast } from '../layouts/ToastContainer';

export const Route = createFileRoute('/shortcuts')({
  component: ShortcutsConfigPage,
});

export interface ShortcutAction {
  id: string;
  label: string;
  labelHi: string;
  desc: string;
  descHi: string;
  route: string;
  icon: any;
  category: 'Core' | 'Academic' | 'Finance' | 'Communication' | 'Operations' | 'System';
}

export const ALL_SHORTCUT_ACTIONS: ShortcutAction[] = [
  { id: 'enroll-student', label: 'Enroll Student', labelHi: 'छात्र नामांकन', desc: 'Open new admission application form', descHi: 'नया प्रवेश आवेदन फ़ॉर्म खोलें', route: '/admissions?view=applications&action=apply', icon: UserPlus, category: 'Core' },
  { id: 'collect-fee', label: 'Collect Fee', labelHi: 'शुल्क जमा करें', desc: 'Create invoice or collect student fee', descHi: 'बिल बनाएँ या छात्र शुल्क जमा करें', route: '/finance?action=collect', icon: Wallet, category: 'Finance' },
  { id: 'mark-attendance', label: 'Mark Attendance', labelHi: 'उपस्थिति दर्ज करें', desc: 'Take today’s class attendance roll call', descHi: 'आज की कक्षा उपस्थिति दर्ज करें', route: '/attendance?view=students', icon: CalendarCheck, category: 'Core' },
  { id: 'log-enquiry', label: 'Log Enquiry', labelHi: 'पूछताछ दर्ज करें', desc: 'Add a new parent admission enquiry', descHi: 'नई प्रवेश पूछताछ दर्ज करें', route: '/admissions?view=enquiries&action=new-enquiry', icon: PhoneCall, category: 'Core' },
  { id: 'add-staff', label: 'Add Staff', labelHi: 'स्टाफ जोड़ें', desc: 'Onboard a new teacher or staff member', descHi: 'नए शिक्षक या स्टाफ सदस्य को जोड़ें', route: '/teachers?action=add', icon: Users, category: 'Academic' },
  { id: 'enter-marks', label: 'Enter Marks', labelHi: 'अंक दर्ज करें', desc: 'Record subject marks for an exam cycle', descHi: 'परीक्षा चक्र के लिए विषय अंक दर्ज करें', route: '/examinations?view=marks', icon: ClipboardCheck, category: 'Academic' },
  { id: 'assign-proxy', label: 'Assign Proxy', labelHi: 'प्रॉक्सी लगाएँ', desc: 'Allocate substitute teacher for absent faculty', descHi: 'अनुपस्थित शिक्षक के स्थान पर प्रॉक्सी लगाएँ', route: '/timetable?view=grid&action=proxy', icon: Calendar, category: 'Academic' },
  { id: 'send-notice', label: 'Send Notice', labelHi: 'सूचना भेजें', desc: 'Broadcast circular to parents or staff', descHi: 'अभिभावकों या स्टाफ को सूचना भेजें', route: '/communication?action=compose', icon: Megaphone, category: 'Communication' },
  { id: 'issue-id-card', label: 'Issue ID Card', labelHi: 'पहचान पत्र बनाएँ', desc: 'Generate and print student ID cards', descHi: 'छात्र पहचान पत्र बनाएँ व प्रिंट करें', route: '/students?view=id-cards', icon: GraduationCap, category: 'Core' },
  { id: 'create-task', label: 'New Task', labelHi: 'नया कार्य', desc: 'Open task board to track follow-ups', descHi: 'फॉलो-अप ट्रैक करने के लिए कार्य बोर्ड खोलें', route: '/tasks?action=new', icon: ListChecks, category: 'Operations' },
  { id: 'lodge-complaint', label: 'Log Complaint', labelHi: 'शिकायत दर्ज करें', desc: 'Record a grievance ticket for tracking', descHi: 'ट्रैकिंग हेतु नई शिकायत दर्ज करें', route: '/complaints?action=new', icon: MessageSquareWarning, category: 'Operations' },
  { id: 'export-report', label: 'Export Report', labelHi: 'रिपोर्ट डाउनलोड', desc: 'Open custom CSV/HTML report builder', descHi: 'कस्टम रिपोर्ट बिल्डर खोलें', route: '/reports?action=new', icon: FileSpreadsheet, category: 'Operations' },
  { id: 'student-promotion', label: 'Promote Students', labelHi: 'छात्र पदोन्नति', desc: 'Promote students across classes and sessions', descHi: 'छात्रों को अगली कक्षा व सत्र में पदोन्नत करें', route: '/students?view=promotion', icon: ArrowUpRight, category: 'Core' },
  { id: 'student-directory', label: 'Student Directory', labelHi: 'छात्र निर्देशिका', desc: 'Browse enrolled student roster & profiles', descHi: 'नामांकित छात्रों की सूची व प्रोफ़ाइल देखें', route: '/students?view=profile', icon: GraduationCap, category: 'Core' },
  { id: 'classes-houses', label: 'Classes & Houses', labelHi: 'कक्षाएँ व हाउस', desc: 'Manage school houses and class assignments', descHi: 'विद्यालय हाउस व कक्षा आवंटन प्रबंधित करें', route: '/academics?view=houses', icon: Home, category: 'Academic' },
  { id: 'staff-attendance', label: 'Staff Attendance', labelHi: 'स्टाफ उपस्थिति', desc: 'Monitor daily staff attendance & punch logs', descHi: 'दैनिक स्टाफ उपस्थिति व पंच लॉग देखें', route: '/teachers?view=attendance', icon: UserCheck, category: 'Academic' },
  { id: 'staff-payroll', label: 'Staff Payroll', labelHi: 'स्टाफ पेरोल', desc: 'Open monthly staff payroll & salary runs', descHi: 'मासिक स्टाफ पेरोल व वेतन प्रविष्टियाँ खोलें', route: '/payroll', icon: Banknote, category: 'Finance' },
  { id: 'fee-structure', label: 'Fee Structure', labelHi: 'शुल्क संरचना', desc: 'Configure class-wise fee heads & schedules', descHi: 'कक्षावार शुल्क मद व संरचना कॉन्फ़िगर करें', route: '/finance?view=structure', icon: Layers, category: 'Finance' },
  { id: 'attendance-reports', label: 'Attendance Reports', labelHi: 'उपस्थिति रिपोर्ट', desc: 'Review school-wide attendance analytics', descHi: 'संपूर्ण विद्यालय उपस्थिति विश्लेषण देखें', route: '/reports?view=attendance-reports', icon: CalendarCheck, category: 'Operations' },
  { id: 'exam-reports', label: 'Exam Reports', labelHi: 'परीक्षा रिपोर्ट', desc: 'Review institutional examination reports', descHi: 'संस्थागत परीक्षा रिपोर्ट देखें', route: '/reports?view=exam-reports', icon: ClipboardCheck, category: 'Academic' },
];

const MAX_SHORTCUTS = 12;

function ShortcutsConfigPage() {
  const {
    dashboardShortcuts,
    setDashboardShortcuts,
    resetDashboardShortcuts,
    activeMembership,
    memberships,
    currentUser,
    responsibilities,
    teacherModules,
    executiveAccess,
  } = useGlobalStore();
  const effectiveRoles = getEffectiveUserRoles(activeMembership, memberships, currentUser?.user_type);
  const schoolScopeId = activeMembership?.school_id || currentUser?.active_school_id || 'platform';
  const moduleSettingsQuery = useSchoolModuleSettings(schoolScopeId);
  const disabledModules = moduleSettingsQuery.data?.disabled ?? [];
  const moduleAccessKnown =
    schoolScopeId === 'platform' ||
    (moduleSettingsQuery.isSuccess &&
      !moduleSettingsQuery.isError &&
      Array.isArray(moduleSettingsQuery.data?.disabled));
  const accessibleShortcuts = React.useMemo(
    () =>
      ALL_SHORTCUT_ACTIONS.filter((action) => {
        const [pathname, queryStr = ''] = action.route.split('?');
        const params = new URLSearchParams(queryStr);
        const view = params.get('view');
        const queryAction = params.get('action');
        const archived = ARCHIVED_SHORTCUTS.find((s) => s.id === action.id);
        return isDashboardRouteAccessible(
          pathname,
          {
            effectiveRoles,
            responsibilities,
            disabledModules,
            teacherModules,
            executiveAccess,
            moduleAccessKnown,
          },
          { moduleId: archived?.moduleId, view, action: queryAction }
        );
      }),
    [effectiveRoles, responsibilities, disabledModules, teacherModules, executiveAccess, moduleAccessKnown]
  );
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';

  React.useEffect(() => {
    document.title = (isHindi ? 'शॉर्टकट्स' : 'Quick Actions') + ' – AdarshFlow';
  }, [isHindi]);

  const [selectedIds, setSelectedIds] = React.useState<string[]>(
    dashboardShortcuts && dashboardShortcuts.length > 0 ? dashboardShortcuts.slice(0, MAX_SHORTCUTS) : DEFAULT_DASHBOARD_SHORTCUTS.slice(0, MAX_SHORTCUTS)
  );
  const [searchQuery, setSearchQuery] = React.useState('');
  const [saveToast, setSaveToast] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const triggerSaveToast = () => {
    setSaveToast(true);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setSaveToast(false), 3000);
  };

  // Sync state if store updates
  React.useEffect(() => {
    if (dashboardShortcuts && dashboardShortcuts.length > 0) {
      setSelectedIds(dashboardShortcuts.slice(0, MAX_SHORTCUTS));
    }
  }, [dashboardShortcuts]);

  const accessibleIdSet = React.useMemo(
    () => new Set(accessibleShortcuts.map((a) => a.id)),
    [accessibleShortcuts],
  );
  const visibleSelectedIds = React.useMemo(
    () => selectedIds.filter((id) => accessibleIdSet.has(id)),
    [selectedIds, accessibleIdSet],
  );

  // Reordering handlers (operate strictly on visible accessible IDs)
  const handleMove = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= visibleSelectedIds.length) return;
    const next = [...visibleSelectedIds];
    const temp = next[index];
    next[index] = next[targetIndex];
    next[targetIndex] = temp;
    setSelectedIds(next);
  };

  const handleRemove = (id: string) => {
    setSelectedIds((prev) => prev.filter((item) => item !== id));
  };

  const handleAdd = (id: string) => {
    if (visibleSelectedIds.length >= MAX_SHORTCUTS) {
      showToast({
        title: isHindi ? 'मैक्सिमम लिमिट (12)' : 'Maximum 12 shortcuts allowed.',
        type: 'warning',
      });
      return;
    }
    if (!visibleSelectedIds.includes(id)) {
      setSelectedIds([...visibleSelectedIds, id]);
    }
  };

  const handleSave = async () => {
    if (visibleSelectedIds.length === 0) {
      showToast({
        title: isHindi ? 'कम से कम 1 शॉर्टकट चुनें' : 'Select at least 1 shortcut.',
        type: 'warning',
      });
      return;
    }
    if (isSaving) return;
    setIsSaving(true);
    try {
      await apiClient.patch(API_ENDPOINTS.AUTH.ME, {
        preferences: { dashboardShortcuts: visibleSelectedIds },
      });
      setDashboardShortcuts(visibleSelectedIds);
      setSelectedIds(visibleSelectedIds);
      triggerSaveToast();
      showToast({
        title: isHindi ? 'शॉर्टकट्स सेव हुए।' : 'Quick shortcuts saved.',
        type: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save shortcuts to server.';
      showToast({ title: msg, type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async () => {
    if (isSaving) return;
    const defaults = DEFAULT_DASHBOARD_SHORTCUTS.filter((id) => accessibleIdSet.has(id)).slice(0, MAX_SHORTCUTS);
    const nextIds = defaults.length > 0 ? defaults : accessibleShortcuts.slice(0, MAX_SHORTCUTS).map((a) => a.id);
    setIsSaving(true);
    try {
      await apiClient.patch(API_ENDPOINTS.AUTH.ME, {
        preferences: { dashboardShortcuts: DEFAULT_DASHBOARD_SHORTCUTS.slice(0, MAX_SHORTCUTS) },
      });
      resetDashboardShortcuts();
      setSelectedIds(nextIds);
      triggerSaveToast();
      showToast({
        title: isHindi ? 'डिफ़ॉल्ट शॉर्टकट्स रीस्टोर हुए।' : 'Default shortcuts restored.',
        type: 'info',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to persist default shortcuts.';
      showToast({ title: msg, type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  // 1. Active items in sequence
  const activeShortcutObjects = visibleSelectedIds
    .map((id) => accessibleShortcuts.find((a) => a.id === id))
    .filter((a): a is ShortcutAction => Boolean(a));

  // 2. All shortcuts sorted: active ones on top, inactive ones below
  const sortedAllShortcuts = React.useMemo(() => {
    return [...accessibleShortcuts].sort((a, b) => {
      const aActive = visibleSelectedIds.includes(a.id);
      const bActive = visibleSelectedIds.includes(b.id);
      if (aActive && !bActive) return -1;
      if (!aActive && bActive) return 1;
      if (aActive && bActive) {
        return visibleSelectedIds.indexOf(a.id) - visibleSelectedIds.indexOf(b.id);
      }
      return 0;
    });
  }, [visibleSelectedIds, accessibleShortcuts]);

  // Filtered list for left side
  const filteredSortedShortcuts = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return sortedAllShortcuts.filter((a) => {
      return (
        !query ||
        a.label.toLowerCase().includes(query) ||
        a.labelHi.toLowerCase().includes(query) ||
        a.desc.toLowerCase().includes(query) ||
        a.descHi.toLowerCase().includes(query) ||
        a.category.toLowerCase().includes(query)
      );
    });
  }, [sortedAllShortcuts, searchQuery]);

  return (
    <VFPageContainer className="overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
      {/* Compact h-8 Toolbar */}
      <VFPageToolbar>
        <div className="flex items-center gap-2">
          <Link to="/">
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 rounded-[4px] cursor-pointer"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
            >
              {t('nav.dashboard')}
            </VFButton>
          </Link>
          <VFBadge variant="primary" className="rounded-[3px] text-[10px] font-bold font-mono">
            {visibleSelectedIds.length} / {MAX_SHORTCUTS} {isHindi ? 'एक्टिव' : 'Active'}
          </VFBadge>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <VFButton
            size="sm"
            variant="outline"
            onClick={handleReset}
            className="h-8 rounded-[4px]"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
          >
            {isHindi ? 'डिफ़ॉल्ट रीसेट करें' : 'Reset Defaults'}
          </VFButton>
          <VFButton
            size="sm"
            onClick={handleSave}
            disabled={isSaving || visibleSelectedIds.length === 0}
            className="h-8 rounded-[4px] px-4 text-xs font-bold cursor-pointer"
            leftIcon={<Check className="h-3.5 w-3.5" />}
          >
            {isSaving ? (isHindi ? 'सेव हो रहा है...' : 'Saving...') : t('action.saveChanges')}
          </VFButton>
        </div>
      </VFPageToolbar>

      {/* Save Notification Banner */}
      {saveToast && (
        <div className="p-3 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 text-xs font-bold flex items-center justify-between animate-in fade-in slide-in-from-top-2 duration-200 shrink-0">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" />
            <span>{isHindi ? 'डैशबोर्ड क्विक एक्शन शॉर्टकट्स सफलतापूर्वक अपडेट हुए!' : 'Dashboard quick action shortcuts updated successfully! Changes are live on your home workspace.'}</span>
          </div>
          <Link to="/" className="underline text-emerald-700 hover:text-slate-900 font-black">
            {isHindi ? 'डैशबोर्ड पर जाएं →' : 'Go to Dashboard →'}
          </Link>
        </div>
      )}

      {/* Main Full-Width Split Layout: Left Pool (All with Active sorted on top) + Right Dashboard Grid (12 Slots) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
        
        {/* LEFT COLUMN: All Shortcuts Pool (Active on Top with Remove, Inactive below with Add) (6 Cols) */}
        <div className="lg:col-span-6 flex flex-col min-h-0">
          <VFCard
            title={
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-foreground">
                  {isHindi ? 'अवेलेबल एक्शंस पूल' : 'Available Actions Pool'}
                </span>
                <VFBadge variant="outline" className="text-[11px] font-mono font-bold bg-white">
                  {filteredSortedShortcuts.length} {isHindi ? 'मॉड्यूल्स' : 'Modules'}
                </VFBadge>
              </div>
            }
            description={
              isHindi
                ? 'एक्टिव शॉर्टकट्स टॉप पर दिखते हैं। कस्टमाइज़ करने के लिए ऐड या रिमूव पर क्लिक करें।'
                : 'Active shortcuts appear at the top. Click Add or Remove to customize your launchpad.'
            }
            className="h-full flex flex-col min-h-0 bg-slate-50 border-border/90"
            bodyClassName="p-3.5 flex flex-col flex-1 min-h-0 space-y-3 overflow-hidden"
          >
            {/* Full Width Search Bar */}
            <div className="relative shrink-0">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 z-10 text-slate-500 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isHindi ? "एक्शन मॉड्यूल्स सर्च करें..." : "Search action modules by title or keyword..."}
                className="w-full pl-8 pr-3 h-9 rounded-[4px] bg-white border border-border text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition-colors"
              />
            </div>

            {/* List of All Modules — Natural page flow */}
            <div className="space-y-2">
              {filteredSortedShortcuts.length === 0 ? (
                <div className="p-6 rounded-[4px] border border-dashed border-border bg-white text-center space-y-2">
                  <p className="text-xs text-muted-foreground">
                    {isHindi ? 'खोज से मेल खाता कोई शॉर्टकट नहीं मिला।' : 'No shortcut modules match your search.'}
                  </p>
                  <VFButton size="sm" variant="outline" onClick={() => setSearchQuery('')}>
                    {isHindi ? 'खोज साफ़ करें' : 'Clear Search'}
                  </VFButton>
                </div>
              ) : (
              filteredSortedShortcuts.map((action) => {
                const Icon = action.icon;
                const isActive = visibleSelectedIds.includes(action.id);
                const activeIndex = visibleSelectedIds.indexOf(action.id);

                return (
                  <div
                    key={action.id}
                    className={cn(
                      "p-2.5 rounded-[4px] border transition-all flex items-center justify-between gap-3 shadow-xs",
                      isActive
                        ? "bg-white border-slate-200 hover:border-slate-300"
                        : "bg-slate-50 border-border/60 hover:border-border opacity-75 hover:opacity-100"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {/* Status indicator or Position Tag */}
                      {isActive ? (
                        <span className="h-6 w-6 rounded bg-slate-100 border border-slate-300 text-[11px] font-mono font-black text-primary flex items-center justify-center shrink-0 shadow-2xs">
                          {activeIndex + 1}
                        </span>
                      ) : (
                        <span className="h-6 w-6 rounded bg-slate-100 border border-border text-[10px] font-mono text-muted-foreground flex items-center justify-center shrink-0">
                          +
                        </span>
                      )}

                      {/* Icon box (matching dashboard sleek colors) */}
                      <div className={cn(
                        "h-8 w-8 rounded-[4px] flex items-center justify-center shrink-0 shadow-xs border transition-colors",
                        isActive
                          ? "bg-orange-500/15 border-orange-500/30 text-orange-700"
                          : "bg-white border-border text-muted-foreground"
                      )}>
                        <Icon className="h-4 w-4" />
                      </div>

                      {/* Info */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className={cn("text-xs font-bold truncate", isActive ? "text-foreground" : "text-muted-foreground")}>
                            {isHindi ? action.labelHi : action.label}
                          </p>
                          <span className="text-[9px] font-mono text-muted-foreground uppercase px-1.5 py-0.5 rounded bg-slate-100 border border-border/70">
                            {action.category}
                          </span>
                        </div>
                        <p className="text-[10px] text-muted-foreground truncate">{isHindi ? action.descHi : action.desc}</p>
                      </div>
                    </div>

                    {/* Action Button: Remove if Active, Add if Inactive */}
                    <div className="shrink-0 flex items-center gap-1.5">
                      {isActive ? (
                        <button
                          onClick={() => handleRemove(action.id)}
                          className="h-7 px-2.5 text-[11px] font-bold text-rose-700 hover:text-rose-700 hover:bg-rose-500/10 rounded-md border border-rose-500/30 transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                          title={isHindi ? "शॉर्टकट रिमूव करें" : "Remove from quick actions"}
                        >
                          <Trash2 className="h-3 w-3" /> {isHindi ? 'रिमूव करें' : 'Remove'}
                        </button>
                      ) : (
                        <button
                          onClick={() => handleAdd(action.id)}
                          disabled={visibleSelectedIds.length >= MAX_SHORTCUTS}
                          className={cn(
                            "h-7 px-2.5 text-[11px] font-bold rounded-md border flex items-center gap-1 transition-colors shadow-2xs",
                            visibleSelectedIds.length >= MAX_SHORTCUTS
                              ? "opacity-30 border-border text-muted-foreground cursor-not-allowed"
                              : "text-primary hover:bg-primary/10 border-primary/40 cursor-pointer"
                          )}
                          title={selectedIds.length >= MAX_SHORTCUTS ? (isHindi ? "मैक्सिमम 12 शॉर्टकट्स की लिमिट पूरी हुई" : "Max 12 shortcuts reached") : (isHindi ? "क्विक एक्शन में ऐड करें" : "Add to quick actions")}
                        >
                          <Plus className="h-3 w-3" /> {isHindi ? 'ऐड करें' : 'Add'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
              )}
            </div>
          </VFCard>
        </div>

        {/* RIGHT COLUMN: Active Launchpad Preview (Max 12 Slots, Exact Dashboard Styling) (6 Cols) */}
        <div className="lg:col-span-6 flex flex-col min-h-0">
          <VFCard
            title={
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-foreground">
                  {isHindi ? 'डैशबोर्ड क्विक एक्शंस लॉन्चपैड' : 'Dashboard Quick Actions Launchpad'}
                </span>
                <VFBadge variant="success" className="text-[11px] font-mono font-bold">
                  {visibleSelectedIds.length} / {MAX_SHORTCUTS} {isHindi ? 'स्लॉट्स' : 'Slots'}
                </VFBadge>
              </div>
            }
            description={
              isHindi
                ? 'आपके 12-स्लॉट लॉन्चपैड का लाइव प्रीव्यू। रीऑर्डर करने के लिए एरो कंट्रोल्स यूज़ करें।'
                : 'Live preview of your 12-slot launchpad. Use the arrow controls or remove buttons to adjust.'
            }
            className="h-full flex flex-col min-h-0 bg-slate-50 border-border/90"
            bodyClassName="p-2 flex flex-col flex-1 min-h-0 space-y-2 overflow-hidden"
          >
            {/* 12-Slot Dashboard Grid Preview (4 cols on large screens, 3 cols on medium) */}
            <div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {/* Active items */}
                {activeShortcutObjects.map((action, idx) => {
                  const Icon = action.icon;
                  return (
                    <div
                      key={action.id}
                      className="p-2 rounded-[4px] border border-border/80 bg-white hover:bg-slate-100 hover:border-slate-300 transition-all flex flex-col items-center justify-between text-center group shadow-xs select-none min-h-[104px] relative overflow-hidden"
                    >
                      {/* Top bar with sequence number & reorder controls */}
                      <div className="w-full flex items-center justify-between text-[10px] text-muted-foreground mb-1">
                        <span className="font-mono font-black text-primary px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200">
                          #{idx + 1}
                        </span>
                        <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => handleMove(idx, 'up')}
                            disabled={idx === 0}
                            className={cn(
                              "p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-slate-100 cursor-pointer",
                              idx === 0 && "opacity-20 cursor-not-allowed"
                            )}
                            title={isHindi ? "ऊपर मूव करें" : "Move left/up"}
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMove(idx, 'down')}
                            disabled={idx === visibleSelectedIds.length - 1}
                            className={cn(
                              "p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-slate-100 cursor-pointer",
                              idx === visibleSelectedIds.length - 1 && "opacity-20 cursor-not-allowed"
                            )}
                            title={isHindi ? "नीचे मूव करें" : "Move right/down"}
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      {/* Icon container (matching dashboard orange glassmorphic styling) */}
                      <div className="h-9 w-9 rounded-[4px] flex items-center justify-center border border-orange-500/25 bg-gradient-to-b from-orange-500/15 via-orange-500/10 to-orange-600/5 text-orange-700 mb-1 group-hover:scale-105 group-hover:bg-orange-500/20 group-hover:border-orange-500/50 group-hover:text-orange-700 transition-all shrink-0 shadow-xs">
                        <Icon className="h-[18px] w-[18px]" />
                      </div>

                      {/* Label */}
                      <p className="text-xs font-bold text-foreground group-hover:text-slate-900 transition-colors leading-snug w-full text-center truncate px-1">
                        {isHindi ? action.labelHi : action.label}
                      </p>

                      {/* Remove button */}
                      <button
                        type="button"
                        onClick={() => handleRemove(action.id)}
                        className="mt-1 text-[10px] font-semibold text-muted-foreground hover:text-rose-700 transition-colors cursor-pointer"
                        title={isHindi ? "रिमूव करें" : "Remove shortcut"}
                      >
                        {isHindi ? 'रिमूव करें' : 'Remove'}
                      </button>
                    </div>
                  );
                })}

                {/* Available empty placeholder slots if < 12 */}
                {Array.from({ length: Math.max(0, MAX_SHORTCUTS - activeShortcutObjects.length) }).map((_, emptyIdx) => {
                  const slotNum = activeShortcutObjects.length + emptyIdx + 1;
                  return (
                    <div
                      key={`empty-${emptyIdx}`}
                      className="p-3 rounded-[4px] border border-dashed border-border bg-slate-50 flex flex-col items-center justify-center text-center select-none min-h-[108px] text-muted-foreground space-y-1"
                    >
                      <div className="h-8 w-8 rounded-[4px] border border-dashed border-border/60 flex items-center justify-center text-xs font-mono font-bold">
                        {slotNum}
                      </div>
                      <span className="text-[10px] font-semibold">
                        {isHindi ? 'अवेलेबल स्लॉट' : 'Available Slot'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </VFCard>
        </div>

      </div>
      </div>
    </VFPageContainer>
  );
}
