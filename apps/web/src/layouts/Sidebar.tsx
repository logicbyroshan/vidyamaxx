import { useState } from 'react';
import { Link, useLocation } from '@tanstack/react-router';
import { cn, VFAvatar, VFButton, VFCheckbox, VFDrawer } from '@vidyafloww/ui';
import {
  BarChart3,
  UserPlus,
  Wallet,
  ClipboardCheck,
  Megaphone,
  MessageSquare,
  Bus,
  Award,
  Plug,
  Banknote,
  MonitorCheck,
  ListPlus,
  ShoppingCart,
  BookOpen,
  CalendarRange,
  CalendarOff,
  ListChecks,
  Contact,
  IdCard,
  ClipboardList,
  BookMarked,
  BookOpenCheck,
  Calendar,
  CalendarCheck,
  FileSpreadsheet,
  GraduationCap,
  Key,
  LayoutDashboard,
  LucideIcon,
  MessageSquareWarning,
  School,
  Settings,
  Users,
  Vote,
} from 'lucide-react';
import { hasCombinedPlatformScope, useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { TranslationKey } from '../lib/i18n';
import { canAccessRoute, getUserTypeLabel } from '@vidyafloww/constants';
import {
  ALWAYS_ENABLED_MODULE_IDS,
  setDisabledModules,
  useSchoolDisabledModules,
} from '../lib/schoolModules';

interface NavItem {
  id: string;
  labelKey: TranslationKey;
  route: string;
  icon: LucideIcon;
}

interface NavGroup {
  id: string;
  labelKey?: TranslationKey;
  items: NavItem[];
}

const NAVIGATION_GROUPS: NavGroup[] = [
  {
    id: 'primary',
    items: [
      { id: 'dashboard', labelKey: 'nav.dashboard', route: '/', icon: LayoutDashboard },
    ],
  },
  {
    id: 'core',
    labelKey: 'navGroup.core',
    items: [
      { id: 'students', labelKey: 'nav.students', route: '/students', icon: GraduationCap },
      { id: 'attendance', labelKey: 'nav.attendance', route: '/attendance', icon: CalendarCheck },
      { id: 'timetable', labelKey: 'nav.timetable', route: '/timetable', icon: Calendar },
      { id: 'teachers', labelKey: 'nav.teachers', route: '/teachers', icon: Users },
    ],
  },
  {
    id: 'academics',
    labelKey: 'navGroup.academics',
    items: [
      { id: 'academics', labelKey: 'nav.academics', route: '/academics', icon: School },
      { id: 'teaching', labelKey: 'nav.teaching', route: '/teaching', icon: BookOpenCheck },
      { id: 'homework', labelKey: 'nav.homework', route: '/homework', icon: BookMarked },
    ],
  },
  {
    id: 'assessments',
    labelKey: 'navGroup.assessments',
    items: [
      { id: 'examinations', labelKey: 'nav.examinations', route: '/examinations', icon: ClipboardCheck },
      { id: 'online-exams', labelKey: 'nav.online-exams', route: '/online-exams', icon: MonitorCheck },
      { id: 'scheduler', labelKey: 'nav.scheduler', route: '/scheduler', icon: CalendarRange },
    ],
  },
  {
    id: 'admissions',
    labelKey: 'navGroup.admissions',
    items: [
      { id: 'admissions', labelKey: 'nav.admissions', route: '/admissions', icon: UserPlus },
      { id: 'alumni', labelKey: 'nav.alumni', route: '/alumni', icon: Contact },
    ],
  },
  {
    id: 'documents',
    labelKey: 'navGroup.documents',
    items: [
      { id: 'certificates', labelKey: 'nav.certificates', route: '/certificates', icon: Award },
      { id: 'id-cards', labelKey: 'nav.id-cards', route: '/id-cards', icon: IdCard },
      { id: 'report-cards', labelKey: 'nav.report-cards', route: '/report-cards', icon: ClipboardList },
      { id: 'forms', labelKey: 'nav.forms', route: '/forms', icon: ListPlus },
    ],
  },
  {
    id: 'finance',
    labelKey: 'navGroup.finance',
    items: [
      { id: 'finance', labelKey: 'nav.finance', route: '/finance', icon: Wallet },
      { id: 'accounting', labelKey: 'nav.accounting', route: '/accounting', icon: BookOpen },
      { id: 'payroll', labelKey: 'nav.payroll', route: '/payroll', icon: Banknote },
      { id: 'purchasing', labelKey: 'nav.purchasing', route: '/purchasing', icon: ShoppingCart },
    ],
  },
  {
    id: 'campus',
    labelKey: 'navGroup.campus',
    items: [
      { id: 'transport', labelKey: 'nav.transport', route: '/transport', icon: Bus },
      { id: 'operations', labelKey: 'nav.operations', route: '/operations', icon: BookOpenCheck },
      { id: 'integrations', labelKey: 'nav.integrations', route: '/integrations', icon: Plug },
    ],
  },
  {
    id: 'communication',
    labelKey: 'navGroup.communication',
    items: [
      { id: 'communication', labelKey: 'nav.communication', route: '/communication', icon: Megaphone },
      { id: 'messages', labelKey: 'nav.messages', route: '/messages', icon: MessageSquare },
      { id: 'leave', labelKey: 'nav.leave', route: '/leave', icon: CalendarOff },
      { id: 'tasks', labelKey: 'nav.tasks', route: '/tasks', icon: ListChecks },
    ],
  },
  {
    id: 'insights',
    labelKey: 'navGroup.insights',
    items: [
      { id: 'statistics', labelKey: 'nav.statistics', route: '/statistics', icon: BarChart3 },
      { id: 'complaints', labelKey: 'nav.complaints', route: '/complaints', icon: MessageSquareWarning },
      { id: 'surveys', labelKey: 'nav.surveys', route: '/surveys', icon: Vote },
      { id: 'reports', labelKey: 'nav.reports', route: '/reports', icon: FileSpreadsheet },
    ],
  },
  {
    id: 'platform',
    labelKey: 'navGroup.platform',
    items: [
      { id: 'license', labelKey: 'nav.license', route: '/license', icon: Key },
      { id: 'security', labelKey: 'nav.security', route: '/security', icon: Key },
      { id: 'audit', labelKey: 'nav.audit', route: '/audit', icon: FileSpreadsheet },
      { id: 'settings', labelKey: 'nav.settings', route: '/settings', icon: Settings },
    ],
  },
];

export function Sidebar() {
  const { sidebarExpanded, currentUser, activeMembership, memberships, responsibilities, teacherModules, addNotification } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const location = useLocation();

  const userType = activeMembership?.user_type || currentUser?.user_type || 'STAFF';
  const displayName = currentUser?.full_name || 'Authenticated User';
  const roleLabel = getUserTypeLabel(userType);

  const combined = hasCombinedPlatformScope(activeMembership, memberships);
  const canManageModules =
    userType === 'SCHOOL_ADMIN' || userType === 'SUPER_ADMIN' || combined;
  const moduleScopeId = activeMembership?.school_id || 'platform';
  const disabledModules = useSchoolDisabledModules(moduleScopeId);

  const [isModuleDialogOpen, setIsModuleDialogOpen] = useState(false);
  const [draftDisabled, setDraftDisabled] = useState<string[]>([]);

  const allowedGroups = NAVIGATION_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) =>
        canAccessRoute(item.route, userType, responsibilities) ||
        (combined && ['/license', '/settings', '/security', '/audit'].includes(item.route))
    ),
  })).filter((group) => group.items.length > 0);

  // Every role sees ALL features allowed for their role (unless disabled for the school by an admin
  // or removed from this teacher's delegated module allowlist).
  const visibleGroups = allowedGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (ALWAYS_ENABLED_MODULE_IDS.has(item.id)) return true;
        if (disabledModules.includes(item.id)) return false;
        if (userType === 'STAFF' && teacherModules !== null) {
          return teacherModules.includes(item.id);
        }
        return true;
      }),
    }))
    .filter((group) => group.items.length > 0);

  const configurableGroups = NAVIGATION_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !ALWAYS_ENABLED_MODULE_IDS.has(item.id)),
  })).filter((group) => group.items.length > 0);

  function openModuleSettings() {
    setDraftDisabled(disabledModules);
    setIsModuleDialogOpen(true);
  }

  function toggleDraftModule(id: string) {
    setDraftDisabled((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function saveModuleSettings() {
    setDisabledModules(moduleScopeId, draftDisabled);
    setIsModuleDialogOpen(false);
    addNotification({
      title: isHindi ? 'मॉड्यूल सेटिंग्स सेव हुईं' : 'Module Visibility Updated',
      description: isHindi
        ? 'चयनित मॉड्यूल सभी भूमिकाओं के लिए अपडेट किए गए।'
        : 'Selected school modules updated for all roles.',
      type: 'success',
    });
  }

  // Compact sidebar widths; 57px collapsed = 56px interior + 1px border-r for exact integer left/right symmetry
  const expandedWidth = 192;
  const collapsedWidth = 57;

  return (
    <aside
      className="flex flex-col h-full bg-white border-r border-border transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] relative z-40 shrink-0 select-none overflow-hidden"
      style={{
        width: sidebarExpanded ? `${expandedWidth}px` : `${collapsedWidth}px`,
      }}
    >
      {/* Keep the logo aligned with the main header in both sidebar states. */}
      <div className="flex h-[72px] items-center justify-start px-3 border-b border-border bg-card relative shrink-0 overflow-hidden">
        {/* Logo: strictly centered at x = 28px in both states (zero horizontal jump) */}
        <div className="h-8 w-8 min-w-[32px] shrink-0 flex items-center justify-center overflow-hidden">
          <img src="/logo.png" alt="VidyaFlow Logo" className="h-8 w-8 object-contain" />
        </div>

        {/* Brand text: fades and collapses smoothly without unmounting mid-transition */}
        <div
          aria-hidden={!sidebarExpanded}
          className={cn(
            'flex flex-col min-w-0 overflow-hidden whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
            sidebarExpanded
              ? 'ml-2.5 opacity-100 max-w-[130px] translate-x-0'
              : 'ml-0 opacity-0 max-w-0 -translate-x-1 pointer-events-none'
          )}
        >
          <span className="text-[17px] font-black tracking-tight leading-none text-foreground">
            Vidya<span className="text-primary">Flow</span>
          </span>
        </div>
      </div>

      {/* ── NAV LIST ── px-2.5 (10px) left & right + 36px (h-9) square item = 56px interior */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar py-2.5 px-2.5">
        {visibleGroups.map((group, groupIdx) => (
          <div key={group.id}>
            {/* Divider between operation groups */}
            {groupIdx > 0 && (
              <div className="h-[1px] bg-border my-2 -mx-2.5" />
            )}

            {/* Operation group heading (shown when expanded only) */}
            {group.labelKey && sidebarExpanded && (
              <p className="px-2 pb-1 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap truncate">
                {t(group.labelKey)}
              </p>
            )}

            <div className="flex flex-col gap-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const label = t(item.labelKey);
                const isActive =
                  item.route === '/'
                    ? location.pathname === '/'
                    : location.pathname.startsWith(item.route);

                return (
                  <Link
                    key={item.id}
                    to={item.route === '/' ? '/dashboard' : item.route}
                    title={!sidebarExpanded ? label : undefined}
                    className={cn(
                      'flex items-center w-full h-9 px-2 justify-start rounded-[4px] border outline-none overflow-hidden transition-colors duration-200',
                      isActive
                        ? 'bg-orange-50 border-orange-200 text-orange-700 font-bold shadow-xs'
                        : 'border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
                    )}
                  >
                    {/* Icon: always visible, fixed 18px, 19px from left & right in collapsed mode */}
                    <Icon
                      className={cn(
                        'shrink-0 h-[18px] w-[18px] transition-colors duration-200',
                        isActive ? 'text-orange-600' : 'text-slate-500'
                      )}
                    />

                    {/* Label: smoothly fades and collapses width in sync with sidebar */}
                    <span
                      aria-hidden={!sidebarExpanded}
                      className={cn(
                        'text-[13px] leading-snug overflow-hidden font-[inherit] whitespace-nowrap truncate transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                        sidebarExpanded
                          ? 'ml-2 opacity-100 max-w-[126px] translate-x-0'
                          : 'ml-0 opacity-0 max-w-0 -translate-x-1 pointer-events-none'
                      )}
                    >
                      {label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* ── BOTTOM USER PROFILE CARD ── px-2.5 (10px) + px-[2px] keeps 32px avatar centered at 12px left & right */}
      <div className="border-t border-border bg-card shrink-0 py-2.5 px-2.5">
        {canManageModules && (
          <button
            type="button"
            onClick={openModuleSettings}
            className="mb-2 flex h-9 w-full items-center gap-2 rounded-[4px] px-2 text-xs font-semibold text-foreground hover:bg-slate-100/80 border border-transparent hover:border-border transition-colors cursor-pointer"
            title={isHindi ? 'मॉड्यूल सेटिंग्स' : 'Module settings'}
          >
            <Settings className="h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
            {sidebarExpanded && (
              <span className="truncate">{isHindi ? 'मॉड्यूल सेटिंग्स' : 'Module settings'}</span>
            )}
          </button>
        )}
        <Link
          to="/profile"
          className={cn(
            'flex items-center h-9 w-full px-[2px] justify-start overflow-hidden rounded-[4px] cursor-pointer transition-colors duration-200 border',
            location.pathname === '/profile'
              ? 'bg-orange-50 border-orange-200'
              : 'border-transparent hover:bg-slate-100/80'
          )}
          title={`${displayName} (${roleLabel})`}
        >
          {/* Avatar: strictly 32px, centered when collapsed without jumping */}
          <div className="h-8 w-8 min-w-[32px] max-w-[32px] shrink-0 flex items-center justify-center">
            <VFAvatar fallback={displayName} size="sm" className="h-8 w-8 text-xs font-bold rounded-[4px] bg-orange-50 text-orange-700 border border-orange-200" />
          </div>

          {/* User info: fades and collapses smoothly */}
          <div
            aria-hidden={!sidebarExpanded}
            className={cn(
              'flex flex-col min-w-0 overflow-hidden whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
              sidebarExpanded
                ? 'ml-2 opacity-100 flex-1 max-w-[126px] translate-x-0'
                : 'ml-0 opacity-0 flex-none max-w-0 -translate-x-1 pointer-events-none'
            )}
          >
            <p className="text-xs font-bold text-slate-900 truncate leading-none">{displayName}</p>
            <p className="text-[11px] text-slate-600 font-semibold truncate mt-1">{roleLabel}</p>
          </div>
        </Link>
      </div>

      {canManageModules && (
        <VFDrawer
          isOpen={isModuleDialogOpen}
          onClose={() => setIsModuleDialogOpen(false)}
          title={isHindi ? 'स्कूल मॉड्यूल एक्सेस नियंत्रण' : 'School Module Visibility'}
          description={
            isHindi
              ? 'चुनें कि इस स्कूल में शिक्षकों, छात्रों और कर्मचारियों को कौन-से मॉड्यूल दिखेंगे।'
              : 'Check or uncheck which modules should be enabled and visible for users in this school.'
          }
          className="max-w-xl"
          bodyClassName="p-4 sm:p-5"
          footerActions={
            <div className="flex items-center justify-between w-full">
              <VFButton
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                onClick={() => setDraftDisabled([])}
              >
                {isHindi ? 'सभी चालू करें' : 'Enable All'}
              </VFButton>
              <div className="flex items-center gap-2">
                <VFButton
                  variant="outline"
                  size="sm"
                  className="rounded-[4px]"
                  onClick={() => setIsModuleDialogOpen(false)}
                >
                  {isHindi ? 'रद्द करें' : 'Cancel'}
                </VFButton>
                <VFButton
                  size="sm"
                  className="rounded-[4px] font-bold"
                  onClick={saveModuleSettings}
                >
                  {isHindi ? 'सेव करें' : 'Save Changes'}
                </VFButton>
              </div>
            </div>
          }
        >
          <div className="max-h-[380px] overflow-y-auto no-scrollbar space-y-4 pr-1">
            {configurableGroups.map((group) => (
              <div key={group.id} className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground border-b border-border pb-1">
                  {group.labelKey ? t(group.labelKey) : group.id.replace(/-/g, ' ')}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {group.items.map((item) => {
                    const checked = !draftDisabled.includes(item.id);
                    const label = t(item.labelKey);
                    return (
                      <div
                        key={item.id}
                        className={cn(
                          'rounded-[4px] border px-2.5 py-2 transition-colors',
                          checked
                            ? 'bg-emerald-50/50 border-emerald-200'
                            : 'bg-slate-50 border-border opacity-75'
                        )}
                      >
                        <VFCheckbox
                          label={label}
                          checked={checked}
                          onChange={() => toggleDraftModule(item.id)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </VFDrawer>
      )}
    </aside>
  );
}
