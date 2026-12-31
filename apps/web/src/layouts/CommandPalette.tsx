import * as React from 'react';
import { Command } from 'cmdk';
import { motion, AnimatePresence } from 'framer-motion';
import { VFBadge } from '@vidyafloww/ui';
import { API_ENDPOINTS, MODULE_REGISTRY, ROLES } from '@vidyafloww/constants';
import { getEffectiveUserRoles, useGlobalStore } from '../stores/globalStore';
import { useSchoolModuleSettings } from '../lib/schoolModules';
import { isWorkspaceTargetAllowed } from '../lib/workspaceAccess';
import { apiClient, extractApiList, getAuthToken } from '@vidyafloww/api';
import {
  Search,
  LayoutDashboard,
  UserSquare,
  Users,
  GraduationCap,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  CalendarRange,
  BookOpen,
  BookOpenCheck,
  BookMarked,
  ClipboardList,
  FolderGit2,
  Laptop,
  Settings,
  Plus,
  ArrowRight,
  X,
  CreditCard,
  Bell,
  SlidersHorizontal,
  FileSpreadsheet,
  Building,
  Building2,
  School,
  BarChart3,
  MessageSquare,
  MessageSquareWarning,
  Vote,
  PhoneCall,
  IdCard,
  Banknote,
  Wallet,
  Scale,
  Bus,
  BedDouble,
  ShoppingBag,
  HeartPulse,
  Award,
  Megaphone,
  ListChecks,
  Plug,
  Key,
  Shield,
  ScrollText,
} from 'lucide-react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from '../hooks/useTranslation';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  UserSquare,
  Users,
  GraduationCap,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  CalendarRange,
  BookOpen,
  BookOpenCheck,
  BookMarked,
  ClipboardList,
  FolderGit2,
  Laptop,
  Settings,
  CreditCard,
  Bell,
  SlidersHorizontal,
  FileSpreadsheet,
  Building,
  Building2,
  School,
  BarChart3,
  MessageSquare,
  MessageSquareWarning,
  Vote,
  PhoneCall,
  IdCard,
  Banknote,
  Wallet,
  Scale,
  Bus,
  BedDouble,
  ShoppingBag,
  HeartPulse,
  Award,
  Megaphone,
  ListChecks,
  Plug,
  Key,
  Shield,
  ScrollText,
};

export function CommandPalette({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { lang } = useTranslation();
  const { currentUser, activeMembership, memberships, responsibilities, teacherModules, executiveAccess } = useGlobalStore();
  const effectiveRoles = React.useMemo(
    () => getEffectiveUserRoles(activeMembership, memberships, currentUser?.user_type),
    [activeMembership, memberships, currentUser?.user_type],
  );
  const isHindi = lang === 'hi';
  const [search, setSearch] = React.useState('');
  const [activeCategory, setActiveCategory] = React.useState<'all' | 'modules' | 'actions'>('all');
  const [liveRecords, setLiveRecords] = React.useState<
    Array<{
      id: string;
      label: string;
      sublabel: string;
      route: string;
      search?: Record<string, string>;
      type: 'Student' | 'Faculty' | 'Class';
      admNo?: string;
      searchTokens: string;
    }>
  >([]);
  const [isSearchingLive, setIsSearchingLive] = React.useState(false);

  const moduleScopeId = activeMembership?.school_id || currentUser?.active_school_id || 'platform';
  const isDemo = effectiveRoles.includes(ROLES.DEMO);
  const needsModuleSettings = !isDemo && moduleScopeId !== 'platform';
  const moduleSettingsQuery = useSchoolModuleSettings(moduleScopeId);
  const moduleAccessKnown = !needsModuleSettings || moduleSettingsQuery.isSuccess;
  const disabledModules = React.useMemo(
    () => (isDemo ? [] : (moduleSettingsQuery.data?.disabled ?? [])),
    [isDemo, moduleSettingsQuery.data?.disabled],
  );

  const canCollectFees = React.useMemo(
    () =>
      isWorkspaceTargetAllowed(
        '/finance',
        { effectiveRoles, responsibilities, disabledModules, teacherModules, executiveAccess, moduleAccessKnown },
        { view: 'collection', moduleId: 'finance' },
      ),
    [effectiveRoles, responsibilities, disabledModules, teacherModules, executiveAccess, moduleAccessKnown],
  );

  const canOpenPayroll = React.useMemo(
    () =>
      isWorkspaceTargetAllowed(
        '/teachers',
        { effectiveRoles, responsibilities, disabledModules, teacherModules, executiveAccess, moduleAccessKnown },
        { view: 'payroll', moduleId: 'payroll' },
      ),
    [effectiveRoles, responsibilities, disabledModules, teacherModules, executiveAccess, moduleAccessKnown],
  );

  // Reset search when closed
  React.useEffect(() => {
    if (!isOpen) {
      setSearch('');
      setLiveRecords([]);
      setIsSearchingLive(false);
    }
  }, [isOpen]);

  // Debounced, abortable, permission-gated bounded live search against Django endpoints
  React.useEffect(() => {
    const trimmed = search.trim();
    if (!isOpen || !getAuthToken() || trimmed.length < 2) {
      setLiveRecords([]);
      setIsSearchingLive(false);
      return;
    }
    const accessContext = {
      effectiveRoles,
      responsibilities,
      disabledModules,
      teacherModules,
      executiveAccess,
      moduleAccessKnown,
    };
    const canSearchStudents = isWorkspaceTargetAllowed('/students', accessContext, { moduleId: 'students' });
    const canSearchStaff = isWorkspaceTargetAllowed('/teachers', accessContext, { moduleId: 'teachers' });
    const canSearchClasses = isWorkspaceTargetAllowed('/academics', accessContext, { moduleId: 'academics' });
    if (!canSearchStudents && !canSearchStaff && !canSearchClasses) {
      setLiveRecords([]);
      setIsSearchingLive(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setIsSearchingLive(true);
    const timer = setTimeout(async () => {
      try {
        const [stuRes, staffRes, classRes] = await Promise.allSettled([
          canSearchStudents
            ? apiClient.get(API_ENDPOINTS.STUDENTS.LIST, {
                params: { search: trimmed, page_size: 8 },
                signal: controller.signal,
              })
            : Promise.resolve(null),
          canSearchStaff
            ? apiClient.get(API_ENDPOINTS.STAFF.LIST, {
                params: { search: trimmed, page_size: 6 },
                signal: controller.signal,
              })
            : Promise.resolve(null),
          canSearchClasses
            ? apiClient.get(API_ENDPOINTS.ACADEMICS.CLASSES, {
                params: { search: trimmed, page_size: 20 },
                signal: controller.signal,
              })
            : Promise.resolve(null),
        ]);
        if (cancelled || controller.signal.aborted) return;
        const found: Array<{
          id: string;
          label: string;
          sublabel: string;
          route: string;
          search?: Record<string, string>;
          type: 'Student' | 'Faculty' | 'Class';
          admNo?: string;
          searchTokens: string;
        }> = [];
        if (stuRes.status === 'fulfilled' && stuRes.value) {
          const rows = extractApiList<Record<string, unknown>>(stuRes.value);
          for (const s of rows.slice(0, 6)) {
            const fullName = String(s.full_name || '');
            const admNo = String(s.admission_number || '');
            const clsLabel = String(s.class_section_label || '—');
            const guardian = String(s.primary_guardian_name || '—');
            const phone = String(s.primary_guardian_phone || s.guardian_phone || '');
            found.push({
              id: `stu-${String(s.id)}`,
              label: admNo ? `${fullName} (${admNo})` : fullName,
              sublabel: `${clsLabel} · ${isHindi ? 'अभिभावक' : 'Guardian'}: ${guardian}${phone ? ` · ${phone}` : ''}`,
              route: `/students/${encodeURIComponent(String(s.id))}`,
              type: 'Student',
              admNo,
              searchTokens: `${trimmed} ${fullName} ${admNo} ${clsLabel} ${guardian} ${phone}`,
            });
          }
        }
        if (staffRes.status === 'fulfilled' && staffRes.value) {
          const rows = extractApiList<Record<string, unknown>>(staffRes.value);
          for (const st of rows.slice(0, 5)) {
            const fullName = String(st.full_name || '');
            const empCode = String(st.employee_code || '');
            const desig = String(st.designation_title || 'Staff');
            const dept = String(st.department_name || 'General');
            found.push({
              id: `staff-${String(st.id)}`,
              label: empCode ? `${fullName} (${empCode})` : fullName,
              sublabel: `${desig} · ${dept}`,
              route: `/teachers/${encodeURIComponent(String(st.id))}`,
              type: 'Faculty',
              searchTokens: `${trimmed} ${fullName} ${empCode} ${desig} ${dept}`,
            });
          }
        }
        if (classRes.status === 'fulfilled' && classRes.value) {
          const qLower = trimmed.toLowerCase();
          const rows = extractApiList<Record<string, unknown>>(classRes.value);
          for (const cls of rows) {
            const clsName = String(cls.name || '');
            const stage = String(cls.stage || '');
            const mentor = String(cls.class_mentor_name || '');
            if (
              clsName.toLowerCase().includes(qLower) ||
              stage.toLowerCase().includes(qLower) ||
              mentor.toLowerCase().includes(qLower)
            ) {
              found.push({
                id: `cls-${String(cls.id)}`,
                label: clsName,
                sublabel: `${stage || 'Class'}${mentor ? ` · Mentor: ${mentor}` : ''}`,
                route: '/academics',
                search: { view: 'classes' },
                type: 'Class',
                searchTokens: `${trimmed} ${clsName} ${stage} ${mentor}`,
              });
            }
            if (found.filter((f) => f.type === 'Class').length >= 4) break;
          }
        }
        setLiveRecords(found);
      } catch {
        if (!cancelled && !controller.signal.aborted) setLiveRecords([]);
      } finally {
        if (!cancelled && !controller.signal.aborted) setIsSearchingLive(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [search, isOpen, effectiveRoles, responsibilities, disabledModules, teacherModules, executiveAccess, moduleAccessKnown, isHindi]);

  const commands = React.useMemo(() => {
    const parseTarget = (targetRoute: string, explicitId?: string) => {
      const [pathname, queryStr = ''] = targetRoute.split('?');
      const view = new URLSearchParams(queryStr).get('view');
      return { pathname: pathname || '/', view, moduleId: explicitId };
    };

    const moduleCommands = MODULE_REGISTRY.map((mod) => {
      const target = parseTarget(mod.route, mod.id);
      return {
        id: mod.id,
        icon: ICON_MAP[mod.iconName] || LayoutDashboard,
        label: `Go to ${mod.code}. ${mod.label}`,
        sublabel: `Open ${mod.label} module`,
        route: target.pathname,
        view: target.view,
        moduleId: target.moduleId,
        category: 'modules' as const,
        categoryLabel: 'Module',
        shortcut: `⌘${mod.code}`,
        onSelect: () => {
          navigate({
            to: target.pathname as never,
            search: (target.view ? { view: target.view } : {}) as never,
          });
          onClose();
        },
      };
    });

    const actionCommands = [
      {
        id: 'act-add-staff',
        icon: Users,
        label: 'Onboard / Manage Staff & HR',
        sublabel: 'Create staff profile, subjects, payroll & attendance',
        route: '/teachers',
        view: null as string | null,
        moduleId: 'teachers',
        category: 'actions' as const,
        categoryLabel: 'Action',
        shortcut: 'Shift+H',
        onSelect: () => {
          navigate({ to: '/teachers', search: { action: 'add' } as never });
          onClose();
        },
      },
      {
        id: 'act-class-teachers',
        icon: Shield,
        label: 'Assign Class Teachers',
        sublabel: 'Manage class & section teachers in Academics',
        route: '/academics',
        view: 'class-teachers' as string | null,
        moduleId: 'academics',
        category: 'actions' as const,
        categoryLabel: 'Action',
        shortcut: 'Shift+C',
        onSelect: () => {
          navigate({ to: '/academics', search: { view: 'class-teachers' } as never });
          onClose();
        },
      },
      {
        id: 'act-subject-teachers',
        icon: BookOpen,
        label: 'Assign Subject Teachers',
        sublabel: 'Map subjects & teachers per class in Academics',
        route: '/academics',
        view: 'subject-matrix' as string | null,
        moduleId: 'academics',
        category: 'actions' as const,
        categoryLabel: 'Action',
        shortcut: 'Shift+B',
        onSelect: () => {
          navigate({ to: '/academics', search: { view: 'subject-matrix' } as never });
          onClose();
        },
      },
      {
        id: 'act-collect-fee',
        icon: CreditCard,
        label: 'Collect Fee Payment',
        sublabel: 'Open Fee Collection counter & receipts',
        route: '/finance',
        view: 'collection' as string | null,
        moduleId: 'fees',
        category: 'actions' as const,
        categoryLabel: 'Action',
        shortcut: 'Shift+F',
        onSelect: () => {
          navigate({ to: '/finance', search: { view: 'collection' } as never });
          onClose();
        },
      },
      {
        id: 'act-new-admit',
        icon: Plus,
        label: 'Student Directory & Records',
        sublabel: 'View enrolled student roster & profiles',
        route: '/students',
        view: null as string | null,
        moduleId: 'students',
        category: 'actions' as const,
        categoryLabel: 'Action',
        shortcut: 'Shift+S',
        onSelect: () => {
          navigate({ to: '/students' });
          onClose();
        },
      },
      {
        id: 'act-enquiries',
        icon: PhoneCall,
        label: 'Admission Enquiries & Leads',
        sublabel: 'Track parent follow-ups & admissions funnel',
        route: '/admissions',
        view: 'enquiries' as string | null,
        moduleId: 'enquiries',
        category: 'actions' as const,
        categoryLabel: 'Action',
        shortcut: 'Shift+E',
        onSelect: () => {
          navigate({ to: '/admissions', search: { view: 'enquiries' } as never });
          onClose();
        },
      },
      {
        id: 'act-report-cards',
        icon: ClipboardList,
        label: 'Report Cards & Templates',
        sublabel: 'Generate, verify & print A4 marksheets',
        route: '/examinations',
        view: 'report-cards' as string | null,
        moduleId: 'report-cards',
        category: 'actions' as const,
        categoryLabel: 'Action',
        shortcut: 'Shift+M',
        onSelect: () => {
          navigate({ to: '/examinations', search: { view: 'report-cards' } as never });
          onClose();
        },
      },
      {
        id: 'act-attendance-mark',
        icon: CalendarCheck,
        label: 'Mark Daily Student Attendance',
        sublabel: 'Take roll call for classes today',
        route: '/attendance',
        view: 'students' as string | null,
        moduleId: 'attendance',
        category: 'actions' as const,
        categoryLabel: 'Action',
        shortcut: 'Shift+T',
        onSelect: () => {
          navigate({ to: '/attendance', search: { view: 'students' } as never });
          onClose();
        },
      },
      {
        id: 'act-shortcuts',
        icon: SlidersHorizontal,
        label: 'Configure Quick Shortcuts',
        sublabel: 'Customize institutional actions dashboard grid',
        route: '/shortcuts',
        view: null as string | null,
        moduleId: 'shortcuts',
        category: 'actions' as const,
        categoryLabel: 'Action',
        shortcut: 'Shift+K',
        onSelect: () => {
          navigate({ to: '/shortcuts' });
          onClose();
        },
      },
      {
        id: 'act-reports-compliance',
        icon: FileSpreadsheet,
        label: 'Generate Compliance & CBSE Reports',
        sublabel: 'Download official rosters & audit summaries',
        route: '/reports',
        view: null as string | null,
        moduleId: 'reports',
        category: 'actions' as const,
        categoryLabel: 'Action',
        shortcut: 'Shift+R',
        onSelect: () => {
          navigate({ to: '/reports' });
          onClose();
        },
      },
      {
        id: 'act-settings',
        icon: Settings,
        label: 'School Settings & Identity',
        sublabel: 'Update school name, logo preset and branding',
        route: '/settings',
        view: null as string | null,
        moduleId: 'settings',
        category: 'actions' as const,
        categoryLabel: 'Action',
        shortcut: 'Shift+O',
        onSelect: () => {
          navigate({ to: '/settings' });
          onClose();
        },
      },
    ];

    return [...moduleCommands, ...actionCommands].filter((cmd) =>
      isWorkspaceTargetAllowed(
        cmd.route,
        {
          effectiveRoles,
          responsibilities,
          disabledModules,
          teacherModules,
          executiveAccess,
          moduleAccessKnown,
        },
        {
          view: cmd.view,
          moduleId: cmd.moduleId,
        }
      )
    );
  }, [navigate, onClose, effectiveRoles, responsibilities, disabledModules, teacherModules, executiveAccess, moduleAccessKnown]);

  // Filter commands by active category tab
  const filteredCommands = React.useMemo(() => {
    if (activeCategory === 'all') return commands;
    return commands.filter((c) => c.category === activeCategory);
  }, [commands, activeCategory]);

  // Lock body scrolling when search drawer is open
  React.useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  // Close on Escape
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex flex-col justify-start select-none">
        {/* Frosted Dark Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-900/35 backdrop-blur-sm z-40"
        />

        {/* Top-Down Search Drawer Container (slides smoothly from top edge) */}
        <motion.div
          initial={{ y: -60, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -60, opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-50 w-full max-w-4xl mx-auto bg-white border-b border-x border-border rounded-b-md shadow-2xl overflow-hidden flex flex-col"
        >
          <Command
            className="w-full flex flex-col"
            label="Top Search Drawer"
          >
            {/* Top Search Input Row */}
            <div className="flex items-center gap-3 px-5 py-3.5 border-b border-border bg-slate-50/80">
              <Search className="h-[18px] w-[18px] text-slate-600 shrink-0" />
              <Command.Input
                value={search}
                onValueChange={setSearch}
                className="flex-1 h-9 bg-transparent outline-none text-sm text-foreground placeholder:text-muted-foreground font-medium border-none focus:ring-0"
                placeholder={isHindi ? "स्टूडेंट, टीचर, ERP मॉड्यूल, एक्शन या शॉर्टकट सर्च करें..." : "Search students, faculty, ERP modules, actions, shortcuts..."}
                autoFocus
              />

              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-xs text-muted-foreground hover:text-foreground px-1.5 py-0.5 rounded bg-muted/40 cursor-pointer"
                >
                  {isHindi ? 'क्लियर' : 'Clear'}
                </button>
              )}

              {/* Category Quick Filter Chips */}
              <div className="hidden sm:flex items-center gap-1.5 shrink-0 pl-2 border-l border-border/60">
                {(['all', 'modules', 'actions'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`px-2.5 py-1 rounded-[4px] text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
                      activeCategory === cat
                        ? 'bg-white text-foreground border border-border shadow-xs'
                        : 'text-muted-foreground hover:text-foreground hover:bg-slate-100'
                    }`}
                  >
                    {cat === 'all' ? (isHindi ? 'सभी' : 'All') : cat === 'modules' ? (isHindi ? 'मॉड्यूल' : 'Modules') : (isHindi ? 'एक्शन' : 'Actions')}
                  </button>
                ))}
              </div>

              {/* Close Button */}
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors shrink-0 ml-1 cursor-pointer"
                title={isHindi ? "क्लोज़ (Esc)" : "Close search (Esc)"}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Command List */}
            <Command.List className="max-h-[380px] overflow-y-auto p-3 space-y-1 no-scrollbar">
              <Command.Empty className="py-12 text-center text-xs text-muted-foreground space-y-1.5">
                <Search className="h-8 w-8 text-slate-400 mx-auto mb-2" />
                <p className="font-bold text-foreground text-sm">{isHindi ? "कोई रिजल्ट नहीं मिला" : "No matching results found"}</p>
                <p className="text-xs text-muted-foreground">{isHindi ? "स्टूडेंट्स, अटेंडेंस, टीचर्स, रिपोर्ट्स या सेटिंग्स सर्च करके देखें" : 'Try searching for "Students", "Attendance", "Teachers", "Reports" or "Settings"'}</p>
              </Command.Empty>

              {isSearchingLive && (
                <div className="px-3 py-2 text-xs text-muted-foreground flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full border-2 border-primary border-t-transparent animate-spin inline-block" />
                  <span>{isHindi ? 'रिकॉर्ड खोजे जा रहे हैं...' : 'Searching students, staff & classes...'}</span>
                </div>
              )}

              {liveRecords.length > 0 && (
                <Command.Group
                  heading={isHindi ? 'लाइव डेटाबेस रिजल्ट्स' : 'Live Institutional Records'}
                  className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-extrabold [&_[cmdk-group-heading]]:text-primary [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-widest mb-2"
                >
                  {liveRecords.map((rec) => (
                    <Command.Item
                      key={rec.id}
                      value={`${rec.label} ${rec.sublabel} ${rec.type} ${rec.searchTokens}`}
                      onSelect={() => {
                        navigate({
                          to: rec.route as never,
                          search: (rec.search ?? {}) as never,
                        });
                        onClose();
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-[4px] transition-all outline-none text-xs text-left cursor-pointer border border-transparent data-[selected=true]:bg-slate-100 data-[selected=true]:border-border text-foreground hover:bg-slate-50"
                    >
                      <div className="h-8 w-8 rounded-[4px] flex items-center justify-center shrink-0 bg-orange-50 border border-orange-200 text-primary">
                        {rec.type === 'Student' ? (
                          <GraduationCap className="h-4 w-4" />
                        ) : rec.type === 'Faculty' ? (
                          <Users className="h-4 w-4" />
                        ) : (
                          <School className="h-4 w-4" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-foreground truncate leading-tight">{rec.label}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{rec.sublabel}</p>
                      </div>
                      {rec.type === 'Faculty' && canOpenPayroll && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate({
                              to: '/teachers' as never,
                              search: { view: 'payroll' } as never,
                            });
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 h-6 px-2 rounded-[4px] bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-800 text-[10px] font-bold shrink-0 cursor-pointer"
                          title={isHindi ? 'पेरोल खोलें' : 'Open Staff Payroll'}
                        >
                          <Banknote className="h-3 w-3" />
                          {isHindi ? 'वेतन' : 'Payroll'}
                        </button>
                      )}
                      {rec.type === 'Student' && rec.admNo && canCollectFees && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate({
                              to: '/finance' as never,
                              search: { view: 'collection', adm: rec.admNo } as never,
                            });
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 h-6 px-2 rounded-[4px] bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10px] font-bold shrink-0 cursor-pointer"
                          title={isHindi ? 'इस छात्र का शुल्क जमा करें' : 'Collect fee for this student'}
                        >
                          <CreditCard className="h-3 w-3" />
                          {isHindi ? 'फीस भरें' : 'Pay Fee'}
                        </button>
                      )}
                      <VFBadge variant="outline" className="text-[10px] font-semibold px-2 py-0.5 bg-slate-50 shrink-0">
                        {rec.type}
                      </VFBadge>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              <Command.Group
                heading={activeCategory === 'all' ? (isHindi ? 'क्विक नेविगेशन व एक्शन्स' : 'Quick Navigation & ERP Actions') : activeCategory === 'modules' ? (isHindi ? 'ERP मॉड्यूल' : 'ERP Modules') : (isHindi ? 'इंस्टीट्यूशनल एक्शन्स' : 'Institutional Actions')}
                className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-extrabold [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-widest"
              >
                {filteredCommands.map((cmd) => {
                  const Icon = cmd.icon;
                  return (
                    <Command.Item
                      key={cmd.id}
                      value={`${cmd.label} ${cmd.sublabel} ${cmd.category}`}
                      onSelect={cmd.onSelect}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-[4px] transition-all outline-none text-xs text-left cursor-pointer border border-transparent data-[selected=true]:bg-slate-100 data-[selected=true]:border-border data-[selected=true]:shadow-xs text-foreground hover:bg-slate-50"
                    >
                      <div className="h-8 w-8 rounded-[4px] flex items-center justify-center shrink-0 bg-slate-100 border border-border text-slate-700">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-foreground truncate leading-tight">{cmd.label}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{cmd.sublabel}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono text-muted-foreground bg-slate-100 px-1.5 py-0.5 rounded border border-border">
                          {cmd.shortcut}
                        </span>
                        <VFBadge variant="outline" className="text-[10px] font-semibold px-2 py-0.5 bg-slate-50">
                          {cmd.categoryLabel}
                        </VFBadge>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                      </div>
                    </Command.Item>
                  );
                })}
              </Command.Group>
            </Command.List>

            {/* Bottom Footer Bar with Shortcuts Info */}
            <div className="px-5 py-2.5 bg-slate-50 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5 text-[11px]">
                  <kbd className="px-1.5 py-0.5 rounded bg-white border border-border font-mono text-[10px] font-bold text-foreground">↑↓</kbd> {isHindi ? 'नेविगेट' : 'Navigate'}
                </span>
                <span className="flex items-center gap-1.5 text-[11px]">
                  <kbd className="px-1.5 py-0.5 rounded bg-white border border-border font-mono text-[10px] font-bold text-foreground">↵</kbd> {isHindi ? 'खोलें' : 'Open'}
                </span>
                <span className="flex items-center gap-1.5 text-[11px]">
                  <kbd className="px-1.5 py-0.5 rounded bg-white border border-border font-mono text-[10px] font-bold text-foreground">Esc</kbd> {isHindi ? 'बंद करें' : 'Close Drawer'}
                </span>
              </div>

              <span className="text-[11px] font-semibold text-muted-foreground hidden sm:inline">
                {isHindi ? 'कभी भी ' : 'Press '}<kbd className="px-1 py-0.2 bg-white border border-border rounded font-mono text-[10px] text-foreground">Ctrl+K</kbd>{isHindi ? ' दबाएं' : ' anytime'}
              </span>
            </div>
          </Command>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
