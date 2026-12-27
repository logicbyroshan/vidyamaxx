import * as React from 'react';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { cn, VFAvatar } from '@vidyafloww/ui';
import {
  ArrowUpRight,
  BarChart3,
  BedDouble,
  Bell,
  UserPlus,
  PhoneCall,
  Wallet,
  ClipboardCheck,
  Megaphone,
  MessageSquare,
  Bus,
  Building2,
  Award,
  Plug,
  Banknote,
  MonitorCheck,
  ListPlus,
  ShoppingCart,
  BookOpen,
  CalendarRange,
  CalendarOff,
  ChevronDown,
  Clock,
  ListChecks,
  Contact,
  IdCard,
  Layers,
  ClipboardList,
  BookMarked,
  BookOpenCheck,
  BookmarkCheck,
  Calendar,
  CalendarCheck,
  CalendarDays,
  FileSpreadsheet,
  GraduationCap,
  History,
  Key,
  LayoutDashboard,
  LayoutGrid,
  Library,
  LucideIcon,
  MapPin,
  MessageSquareWarning,
  Package,
  Receipt,
  RotateCcw,
  School,
  ScrollText,
  Settings,
  Shield,
  SlidersHorizontal,
  Ticket,
  UserCheck,
  Users,
  UserX,
  Vote,
} from 'lucide-react';
import { getEffectiveUserRoles, useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { TranslationKey } from '../lib/i18n';
import { mergedModuleForView } from '../lib/mergedModuleViews';
import {
  ROLES,
  canAccessRouteForRoles,
  formatEffectiveRoleLabels,
} from '@vidyafloww/constants';
import {
  ALWAYS_ENABLED_MODULE_IDS,
  useSchoolDisabledModules,
} from '../lib/schoolModules';

interface NavSubItem {
  id: string;
  labelEn: string;
  labelHi: string;
  route: string;
  search?: Record<string, string>;
  icon: LucideIcon;
  moduleId?: string;
}

interface NavItem {
  id: string;
  labelKey: TranslationKey;
  route: string;
  icon: LucideIcon;
  children?: NavSubItem[];
}

interface NavGroup {
  id: string;
  labelKey?: TranslationKey;
  items: NavItem[];
}

export const NAVIGATION_GROUPS: NavGroup[] = [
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
      {
        id: 'attendance',
        labelKey: 'nav.attendance',
        route: '/attendance',
        icon: CalendarCheck,
        children: [
          { id: 'att-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/attendance', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'attendance' },
          { id: 'att-students', labelEn: 'Students', labelHi: 'छात्र', route: '/attendance', search: { view: 'students' }, icon: UserCheck, moduleId: 'attendance' },
          { id: 'att-staff', labelEn: 'Staff', labelHi: 'स्टाफ', route: '/attendance', search: { view: 'staff' }, icon: Users, moduleId: 'attendance' },
          { id: 'att-student-leave', labelEn: 'Student Leave', labelHi: 'छात्र अवकाश', route: '/attendance', search: { view: 'student-leave' }, icon: CalendarOff, moduleId: 'attendance' },
          { id: 'att-staff-leave', labelEn: 'Staff Leave', labelHi: 'स्टाफ अवकाश', route: '/attendance', search: { view: 'staff-leave' }, icon: CalendarOff, moduleId: 'leave' },
          { id: 'att-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/attendance', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'attendance' },
          { id: 'att-notifications', labelEn: 'Parent Alerts', labelHi: 'सूचनाएँ', route: '/attendance', search: { view: 'notifications' }, icon: Bell, moduleId: 'attendance' },
        ],
      },
      {
        id: 'students',
        labelKey: 'nav.students',
        route: '/students',
        icon: GraduationCap,
        children: [
          { id: 'stu-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/students', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'students' },
          { id: 'stu-profile', labelEn: 'Profiles', labelHi: 'प्रोफ़ाइल', route: '/students', icon: GraduationCap, moduleId: 'students' },
          { id: 'stu-id-cards', labelEn: 'ID Cards', labelHi: 'पहचान पत्र', route: '/students', search: { view: 'id-cards' }, icon: IdCard, moduleId: 'id-cards' },
          { id: 'stu-classes', labelEn: 'Classes', labelHi: 'कक्षाएँ', route: '/students', search: { view: 'classes' }, icon: Layers, moduleId: 'students' },
          { id: 'stu-promotion', labelEn: 'Promotion', labelHi: 'पदोन्नति', route: '/students', search: { view: 'promotion' }, icon: ArrowUpRight, moduleId: 'students' },
          { id: 'stu-transfer', labelEn: 'Transfer', labelHi: 'स्थानांतरण', route: '/students', search: { view: 'transfer' }, icon: UserX, moduleId: 'students' },
          { id: 'stu-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/students', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'students' },
        ],
      },
      {
        id: 'teachers',
        labelKey: 'nav.teachers',
        route: '/teachers',
        icon: Users,
        children: [
          { id: 'stf-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/teachers', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'teachers' },
          { id: 'stf-registration', labelEn: 'Registration', labelHi: 'पंजीकरण', route: '/teachers', icon: UserPlus, moduleId: 'teachers' },
          { id: 'stf-salary', labelEn: 'Staff Salary', labelHi: 'वेतन', route: '/teachers', search: { view: 'payroll' }, icon: Banknote, moduleId: 'payroll' },
          { id: 'stf-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/teachers', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'teachers' },
          { id: 'stf-roles', labelEn: 'Role Access', labelHi: 'भूमिकाएँ', route: '/teachers', search: { view: 'roles' }, icon: Shield, moduleId: 'teachers' },
        ],
      },
      {
        id: 'timetable',
        labelKey: 'nav.timetable',
        route: '/timetable',
        icon: Calendar,
        children: [
          { id: 'tt-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/timetable', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'timetable' },
          { id: 'tt-session', labelEn: 'Academic Year', labelHi: 'शैक्षणिक वर्ष', route: '/timetable', search: { view: 'session' }, icon: Clock, moduleId: 'timetable' },
          { id: 'tt-calendar', labelEn: 'Yearly Calendar', labelHi: 'वार्षिक कैलेंडर', route: '/timetable', search: { view: 'calendar' }, icon: CalendarDays, moduleId: 'calendar' },
          { id: 'tt-academics', labelEn: 'Syllabus', labelHi: 'पाठ्यक्रम', route: '/timetable', search: { view: 'academics' }, icon: School, moduleId: 'academics' },
          { id: 'tt-subjects', labelEn: 'Class Subjects', labelHi: 'कक्षा विषय', route: '/timetable', search: { view: 'subjects' }, icon: BookOpen, moduleId: 'timetable' },
          { id: 'tt-teachers', labelEn: 'Teacher Map', labelHi: 'शिक्षक मैप', route: '/timetable', search: { view: 'teachers' }, icon: UserCheck, moduleId: 'timetable' },
          { id: 'tt-load', labelEn: 'Teacher Load', labelHi: 'शिक्षक भार', route: '/timetable', search: { view: 'load' }, icon: Users, moduleId: 'timetable' },
          { id: 'tt-grid', labelEn: 'Class Grid', labelHi: 'कक्षा ग्रिड', route: '/timetable', search: { view: 'grid' }, icon: Calendar, moduleId: 'timetable' },
          { id: 'tt-auto', labelEn: 'Auto Build', labelHi: 'ऑटो बिल्ड', route: '/timetable', search: { view: 'auto-build' }, icon: CalendarRange, moduleId: 'scheduler' },
          { id: 'tt-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/timetable', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'timetable' },
        ],
      },
    ],
  },
  {
    id: 'academics',
    labelKey: 'navGroup.academics',
    items: [
      { id: 'teaching', labelKey: 'nav.teaching', route: '/teaching', icon: BookOpenCheck },
      { id: 'homework', labelKey: 'nav.homework', route: '/homework', icon: BookMarked },
    ],
  },
  {
    id: 'assessments',
    labelKey: 'navGroup.assessments',
    items: [
      {
        id: 'examinations',
        labelKey: 'nav.examinations',
        route: '/examinations',
        icon: ClipboardCheck,
        children: [
          { id: 'exm-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/examinations', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'examinations' },
          { id: 'exm-config', labelEn: 'Exam Config', labelHi: 'परीक्षा कॉन्फ़िग', route: '/examinations', search: { view: 'config' }, icon: SlidersHorizontal, moduleId: 'examinations' },
          { id: 'exm-timetable', labelEn: 'Timetable', labelHi: 'समय-सारणी', route: '/examinations', search: { view: 'timetable' }, icon: Calendar, moduleId: 'examinations' },
          { id: 'exm-marks', labelEn: 'Marks Entry', labelHi: 'अंक प्रविष्टि', route: '/examinations', search: { view: 'marks' }, icon: ListChecks, moduleId: 'examinations' },
          { id: 'exm-grading', labelEn: 'Grading', labelHi: 'ग्रेडिंग', route: '/examinations', search: { view: 'grading' }, icon: Award, moduleId: 'examinations' },
          { id: 'exm-report-cards', labelEn: 'Report Cards', labelHi: 'रिपोर्ट कार्ड', route: '/examinations', search: { view: 'report-cards' }, icon: ClipboardList, moduleId: 'report-cards' },
          { id: 'exm-analytics', labelEn: 'Analytics', labelHi: 'परिणाम विश्लेषण', route: '/examinations', search: { view: 'analytics' }, icon: BarChart3, moduleId: 'examinations' },
          { id: 'exm-promotion', labelEn: 'Promotion', labelHi: 'पदोन्नति', route: '/students', search: { view: 'promotion' }, icon: ArrowUpRight, moduleId: 'students' },
          { id: 'exm-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/examinations', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'examinations' },
        ],
      },
      { id: 'online-exams', labelKey: 'nav.online-exams', route: '/online-exams', icon: MonitorCheck },
    ],
  },
  {
    id: 'admissions',
    labelKey: 'navGroup.admissions',
    items: [
      { id: 'admissions', labelKey: 'nav.admissions', route: '/admissions', icon: UserPlus },
      { id: 'enquiries', labelKey: 'nav.enquiries', route: '/enquiries', icon: PhoneCall },
      { id: 'alumni', labelKey: 'nav.alumni', route: '/alumni', icon: Contact },
    ],
  },
  {
    id: 'documents',
    labelKey: 'navGroup.documents',
    items: [
      { id: 'certificates', labelKey: 'nav.certificates', route: '/certificates', icon: Award },
      { id: 'forms', labelKey: 'nav.forms', route: '/forms', icon: ListPlus },
    ],
  },
  {
    id: 'finance',
    labelKey: 'navGroup.finance',
    items: [
      {
        id: 'finance',
        labelKey: 'nav.finance',
        route: '/finance',
        icon: Wallet,
        children: [
          { id: 'fee-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/finance', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'finance' },
          { id: 'fee-structure', labelEn: 'Fee Structure', labelHi: 'शुल्क संरचना', route: '/finance', search: { view: 'structure' }, icon: Layers, moduleId: 'finance' },
          { id: 'fee-allocation', labelEn: 'Fee Allocation', labelHi: 'शुल्क आवंटन', route: '/finance', search: { view: 'allocation' }, icon: Award, moduleId: 'finance' },
          { id: 'fee-collection', labelEn: 'Fee Collection', labelHi: 'शुल्क संग्रह', route: '/finance', search: { view: 'collection' }, icon: Receipt, moduleId: 'finance' },
          { id: 'fee-refunds', labelEn: 'Refunds', labelHi: 'रिफ़ंड', route: '/finance', search: { view: 'refunds' }, icon: RotateCcw, moduleId: 'finance' },
          { id: 'fee-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/finance', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'finance' },
        ],
      },
      { id: 'accounting', labelKey: 'nav.accounting', route: '/accounting', icon: BookOpen },
      { id: 'purchasing', labelKey: 'nav.purchasing', route: '/purchasing', icon: ShoppingCart },
    ],
  },
  {
    id: 'campus',
    labelKey: 'navGroup.campus',
    items: [
      {
        id: 'transport',
        labelKey: 'nav.transport',
        route: '/transport',
        icon: Bus,
        children: [
          { id: 'trn-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/transport', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'transport' },
          { id: 'trn-routes', labelEn: 'Routes', labelHi: 'मार्ग', route: '/transport', search: { view: 'routes' }, icon: Bus, moduleId: 'transport' },
          { id: 'trn-passes', labelEn: 'Bus Passes', labelHi: 'बस पास', route: '/transport', search: { view: 'passes' }, icon: Ticket, moduleId: 'transport' },
          { id: 'trn-map', labelEn: 'Live Map', labelHi: 'लाइव मैप', route: '/transport', search: { view: 'map' }, icon: MapPin, moduleId: 'transport' },
          { id: 'trn-trips', labelEn: 'Trip History', labelHi: 'यात्रा इतिहास', route: '/transport', search: { view: 'trips' }, icon: History, moduleId: 'transport' },
          { id: 'trn-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/transport', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'transport' },
        ],
      },
      {
        id: 'library',
        labelKey: 'nav.library',
        route: '/library',
        icon: Library,
        children: [
          { id: 'lib-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/library', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'library' },
          { id: 'lib-catalog', labelEn: 'Catalog', labelHi: 'पुस्तक सूची', route: '/library', search: { view: 'catalog' }, icon: BookOpen, moduleId: 'library' },
          { id: 'lib-loans', labelEn: 'Loans', labelHi: 'उधार', route: '/library', search: { view: 'loans' }, icon: BookMarked, moduleId: 'library' },
          { id: 'lib-holds', labelEn: 'Reservations', labelHi: 'आरक्षण', route: '/library', search: { view: 'holds' }, icon: BookmarkCheck, moduleId: 'library' },
          { id: 'lib-fines', labelEn: 'Fines', labelHi: 'जुर्माने', route: '/library', search: { view: 'fines' }, icon: Wallet, moduleId: 'library' },
          { id: 'lib-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/library', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'library' },
        ],
      },
      {
        id: 'hostel',
        labelKey: 'nav.hostel',
        route: '/hostel',
        icon: Building2,
        children: [
          { id: 'hst-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/hostel', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'hostel' },
          { id: 'hst-rooms', labelEn: 'Rooms & Beds', labelHi: 'कक्ष व बिस्तर', route: '/hostel', search: { view: 'rooms' }, icon: BedDouble, moduleId: 'hostel' },
          { id: 'hst-allocations', labelEn: 'Allocations', labelHi: 'आवंटन', route: '/hostel', search: { view: 'allocations' }, icon: Users, moduleId: 'hostel' },
          { id: 'hst-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/hostel', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'hostel' },
        ],
      },
      { id: 'operations', labelKey: 'nav.operations', route: '/operations', icon: Package },
      { id: 'integrations', labelKey: 'nav.integrations', route: '/integrations', icon: Plug },
    ],
  },
  {
    id: 'communication',
    labelKey: 'navGroup.communication',
    items: [
      { id: 'communication', labelKey: 'nav.communication', route: '/communication', icon: Megaphone },
      { id: 'messages', labelKey: 'nav.messages', route: '/messages', icon: MessageSquare },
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
      { id: 'modules', labelKey: 'nav.modules', route: '/modules', icon: SlidersHorizontal },
      { id: 'license', labelKey: 'nav.license', route: '/license', icon: Key },
      { id: 'security', labelKey: 'nav.security', route: '/security', icon: Shield },
      { id: 'audit', labelKey: 'nav.audit', route: '/audit', icon: ScrollText },
      { id: 'settings', labelKey: 'nav.settings', route: '/settings', icon: Settings },
    ],
  },
];

export function Sidebar() {
  const { sidebarExpanded, currentUser, activeMembership, memberships, responsibilities, teacherModules } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const location = useLocation();
  const navigate = useNavigate();
  const currentView = React.useMemo(() => {
    try {
      return new URLSearchParams(location.searchStr || '').get('view') || '';
    } catch {
      return '';
    }
  }, [location.searchStr]);

  const effectiveRoles = getEffectiveUserRoles(
    activeMembership,
    memberships,
    currentUser?.user_type,
  );
  const displayName = currentUser?.full_name || 'Authenticated User';
  const roleLabel = formatEffectiveRoleLabels(effectiveRoles);

  const moduleScopeId = activeMembership?.school_id || currentUser?.active_school_id || 'platform';
  const disabledModules = useSchoolDisabledModules(moduleScopeId);
  const applyTeacherModuleFilter =
    effectiveRoles.includes(ROLES.TEACHER) &&
    !effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) &&
    !effectiveRoles.includes(ROLES.SCHOOL_ADMIN) &&
    teacherModules !== null;

  const isSubItemAllowed = (sub: NavSubItem) => {
    const permissionPath = mergedModuleForView(sub.route, sub.search?.view ?? null) ?? sub.route;
    if (!canAccessRouteForRoles(permissionPath, effectiveRoles, responsibilities)) return false;
    const mid = sub.moduleId || sub.route.replace(/^\//, '');
    if (ALWAYS_ENABLED_MODULE_IDS.has(mid)) return true;
    if (disabledModules.includes(mid)) return false;
    if (applyTeacherModuleFilter) return teacherModules.includes(mid);
    return true;
  };

  const visibleGroups = NAVIGATION_GROUPS.map((group) => ({
    ...group,
    items: group.items
      .map((item) => {
        if (item.children) {
          const allowedChildren = item.children.filter(isSubItemAllowed);
          if (allowedChildren.length === 0) return null;
          return { ...item, children: allowedChildren };
        }
        if (!canAccessRouteForRoles(item.route, effectiveRoles, responsibilities)) return null;
        if (!ALWAYS_ENABLED_MODULE_IDS.has(item.id)) {
          if (disabledModules.includes(item.id)) return null;
          if (applyTeacherModuleFilter && !teacherModules.includes(item.id)) return null;
        }
        return item;
      })
      .filter((x): x is NavItem => x !== null),
  })).filter((group) => group.items.length > 0);

  const dashboardItem =
    visibleGroups
      .find((group) => group.id === 'primary')
      ?.items.find((item) => item.id === 'dashboard') ?? null;

  const scrollableGroups = visibleGroups.filter((group) => group.id !== 'primary');

  const isSubItemActive = (sub: NavSubItem) => {
    if (sub.search?.view) {
      if (location.pathname !== sub.route) return false;
      if (
        sub.search.view === 'overview' &&
        !currentView &&
        (sub.route === '/attendance' ||
          sub.route === '/finance' ||
          sub.route === '/examinations' ||
          sub.route === '/hostel' ||
          sub.route === '/transport' ||
          sub.route === '/library' ||
          sub.route === '/timetable')
      ) {
        return true;
      }
      return currentView === sub.search.view;
    }
    if (sub.route === '/students' || sub.route === '/teachers') {
      const hasView = Boolean(currentView);
      return (location.pathname === sub.route || location.pathname.startsWith(`${sub.route}/`)) && !hasView;
    }
    return location.pathname === sub.route || location.pathname.startsWith(`${sub.route}/`);
  };

  // Single-open accordion: at most ONE dropdown module can be open at any time.
  const [openDropdownId, setOpenDropdownId] = React.useState<string | null>(null);

  React.useEffect(() => {
    let matchedId: string | null = null;
    for (const group of scrollableGroups) {
      for (const item of group.items) {
        if (item.children && item.children.some(isSubItemActive)) {
          matchedId = item.id;
          break;
        }
      }
      if (matchedId) break;
    }
    setOpenDropdownId(matchedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, currentView]);

  // Dynamic fit-content width measured from the widest visible label/control in the active
  // language & role tier, clamped cleanly so it frees maximum workspace without clipping.
  const MIN_EXPANDED_WIDTH = 156;
  const MAX_EXPANDED_WIDTH = 264;
  const collapsedWidth = 58; // 12px + 32px + 12px interior + 2px border-r = exact symmetry
  const measureRef = React.useRef<HTMLDivElement | null>(null);
  const [expandedWidth, setExpandedWidth] = React.useState<number>(196);

  const getNavLabel = React.useCallback(
    (item: NavItem) =>
      item.id === 'teachers'
        ? isHindi
          ? 'स्टाफ'
          : 'Staff'
        : item.id === 'finance'
        ? isHindi
          ? 'शुल्क'
          : 'Fees'
        : t(item.labelKey),
    [isHindi, t]
  );

  const navSignature = React.useMemo(
    () =>
      [
        lang,
        displayName,
        roleLabel,
        visibleGroups
          .map((g) =>
            g.items
              .map(
                (item) =>
                  `${item.id}:${getNavLabel(item)}:${(item.children ?? [])
                    .map((c) => (isHindi ? c.labelHi : c.labelEn))
                    .join(',')}`
              )
              .join('|')
          )
          .join(';'),
      ].join('#'),
    [lang, isHindi, displayName, roleLabel, visibleGroups, getNavLabel]
  );

  React.useLayoutEffect(() => {
    const computeWidth = () => {
      const node = measureRef.current;
      if (!node) return;
      const measured = Math.ceil(node.getBoundingClientRect().width);
      // Add 2px right border + 2px subpixel buffer to prevent ellipsis on the widest label
      const next = Math.min(MAX_EXPANDED_WIDTH, Math.max(MIN_EXPANDED_WIDTH, measured + 4));
      setExpandedWidth((prev) => (prev === next ? prev : next));
    };

    computeWidth();
    window.addEventListener('resize', computeWidth);
    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) computeWidth();
      });
    }
    return () => {
      cancelled = true;
      window.removeEventListener('resize', computeWidth);
    };
  }, [navSignature]);

  const expandedLabelMaxWidth = Math.max(88, expandedWidth - 44);

  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const label = getNavLabel(item);

    if (item.children && item.children.length > 0) {
      const childActive = item.children.some(isSubItemActive);
      const isOpen = openDropdownId === item.id;

      return (
        <div key={item.id} className="flex flex-col">
          <button
            type="button"
            title={!sidebarExpanded ? label : undefined}
            onClick={() => {
              if (!sidebarExpanded) {
                const first = item.children![0];
                navigate({
                  to: first.route as never,
                  search: (first.search ?? {}) as never,
                });
                return;
              }
              setOpenDropdownId((prev) => (prev === item.id ? null : item.id));
            }}
            className={cn(
              'flex items-center w-full h-[32px] px-[6px] justify-start rounded-[4px] border outline-none overflow-hidden transition-colors duration-200 cursor-pointer',
              childActive
                ? 'bg-secondary border-cyan-950/70 text-white font-bold shadow-sm'
                : 'border-transparent text-slate-900 hover:bg-slate-100 hover:border-slate-300 hover:text-slate-950 font-semibold'
            )}
          >
            <Icon
              className={cn(
                'shrink-0 h-[18px] w-[18px] transition-colors duration-200',
                childActive ? 'text-orange-300' : 'text-slate-800'
              )}
            />
            <span
              aria-hidden={!sidebarExpanded}
              style={sidebarExpanded ? { maxWidth: `${expandedLabelMaxWidth}px` } : undefined}
              className={cn(
                'text-[13.5px] leading-snug overflow-hidden font-[inherit] whitespace-nowrap truncate transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] text-left flex-1',
                sidebarExpanded
                  ? 'ml-2 opacity-100 translate-x-0'
                  : 'ml-0 opacity-0 max-w-0 -translate-x-1 pointer-events-none'
              )}
            >
              {label}
            </span>
            {sidebarExpanded && (
              <ChevronDown
                className={cn(
                  'h-3.5 w-3.5 shrink-0 transition-transform duration-200',
                  childActive ? 'text-orange-300' : 'text-slate-600',
                  isOpen && 'rotate-180'
                )}
              />
            )}
          </button>

          {sidebarExpanded && isOpen && (
            <div className="mt-1 mb-1.5 ml-1 p-1 rounded-[4px] border border-border bg-muted/50 flex flex-col gap-0.5">
              {item.children.map((sub) => {
                const SubIcon = sub.icon;
                const active = isSubItemActive(sub);
                return (
                  <Link
                    key={sub.id}
                    to={sub.route as never}
                    search={(sub.search ?? {}) as never}
                    className={cn(
                      'flex items-center gap-2 h-[32px] px-[6px] rounded-[3px] border text-[13.5px] whitespace-nowrap truncate transition-colors',
                      active
                        ? 'bg-white border-orange-500 text-orange-950 font-bold shadow-2xs'
                        : 'border-transparent text-slate-800 hover:bg-white/80 hover:border-slate-300 hover:text-slate-950 font-semibold'
                    )}
                  >
                    <SubIcon className={cn('h-[18px] w-[18px] shrink-0', active ? 'text-orange-700' : 'text-slate-600')} />
                    <span className="truncate">{isHindi ? sub.labelHi : sub.labelEn}</span>
                    {active && <span className="ml-auto h-1.5 w-1.5 rounded-[1px] bg-orange-600 shrink-0" />}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    const isActive =
      item.route === '/'
        ? location.pathname === '/' ||
          location.pathname === '/dashboard' ||
          location.pathname.startsWith('/dashboard/')
        : location.pathname === item.route || location.pathname.startsWith(`${item.route}/`);

    return (
      <Link
        key={item.id}
        to={item.route === '/' ? '/dashboard' : item.route}
        title={!sidebarExpanded ? label : undefined}
        className={cn(
          'flex items-center w-full h-[32px] px-[6px] justify-start rounded-[4px] border outline-none overflow-hidden transition-colors duration-200',
          isActive
            ? 'bg-secondary border-cyan-950/70 text-white font-bold shadow-sm'
            : 'border-transparent text-slate-900 hover:bg-slate-100 hover:border-slate-300 hover:text-slate-950 font-semibold'
        )}
      >
        {/* Icon: always visible, fixed 18px, dead-centered inside 56px collapsed interior */}
        <Icon
          className={cn(
            'shrink-0 h-[18px] w-[18px] transition-colors duration-200',
            isActive ? 'text-orange-300' : 'text-slate-800'
          )}
        />

        {/* Label: smoothly fades and collapses width in sync with sidebar */}
        <span
          aria-hidden={!sidebarExpanded}
          style={sidebarExpanded ? { maxWidth: `${expandedLabelMaxWidth}px` } : undefined}
          className={cn(
            'text-[13.5px] leading-snug overflow-hidden font-[inherit] whitespace-nowrap truncate transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
            sidebarExpanded
              ? 'ml-2 opacity-100 translate-x-0'
              : 'ml-0 opacity-0 max-w-0 -translate-x-1 pointer-events-none'
          )}
        >
          {label}
        </span>
      </Link>
    );
  };

  return (
    <aside
      data-sidebar-width={sidebarExpanded ? expandedWidth : collapsedWidth}
      className="flex flex-col h-full bg-card border-r-2 border-border transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] relative z-40 shrink-0 select-none overflow-hidden shadow-sm"
      style={{
        width: sidebarExpanded ? `${expandedWidth}px` : `${collapsedWidth}px`,
      }}
    >
      {/* Off-screen fit-content measurer mirroring active language, font, and visible nav items */}
      <div
        ref={measureRef}
        aria-hidden="true"
        className="fixed -top-[9999px] -left-[9999px] w-max pointer-events-none invisible flex flex-col"
      >
        <div className="flex items-center p-[12px]">
          <span className="h-[32px] w-[32px] shrink-0" />
          <span className="ml-2 text-[17px] font-black tracking-tight whitespace-nowrap">VidyaFlow</span>
        </div>
        {visibleGroups.flatMap((g) => g.items).map((item) => (
          <React.Fragment key={`m-${item.id}`}>
            <div className="flex items-center px-[18px] whitespace-nowrap">
              <span className="h-[18px] w-[18px] shrink-0" />
              <span className="ml-2 text-[13.5px] font-bold">{getNavLabel(item)}</span>
              {item.children && item.children.length > 0 && (
                <span className="ml-1.5 h-3.5 w-3.5 shrink-0" />
              )}
            </div>
            {item.children?.map((sub) => (
              <div key={`m-${sub.id}`} className="flex items-center pl-[28px] pr-[24px] whitespace-nowrap">
                <span className="h-[18px] w-[18px] shrink-0" />
                <span className="ml-2 text-[13.5px] font-bold">{isHindi ? sub.labelHi : sub.labelEn}</span>
                <span className="ml-2 h-1.5 w-1.5 shrink-0" />
              </div>
            ))}
          </React.Fragment>
        ))}
        <div className="flex items-center p-[12px] whitespace-nowrap">
          <span className="h-[30px] w-[30px] shrink-0" />
          <div className="ml-2 flex flex-col">
            <span className="text-xs font-bold leading-none">{displayName}</span>
            <span className="text-[10.5px] font-semibold mt-0.5">{roleLabel}</span>
          </div>
        </div>
      </div>

      {/* Keep the logo aligned with the main header in both sidebar states (56px height, 12px all-4-side padding). */}
      <div className="flex h-[56px] items-center justify-start p-[12px] border-b-2 border-border bg-card relative shrink-0 overflow-hidden">
        {/* Logo: strictly centered horizontally & vertically with uniform 12px padding */}
        <div className="h-[32px] w-[32px] min-w-[32px] shrink-0 flex items-center justify-center overflow-hidden">
          <img src="/logo.png" alt="VidyaFlow Logo" className="h-[32px] w-[32px] object-contain" />
        </div>

        {/* Brand text: fades and collapses smoothly without unmounting mid-transition */}
        <div
          aria-hidden={!sidebarExpanded}
          style={sidebarExpanded ? { maxWidth: `${expandedLabelMaxWidth}px` } : undefined}
          className={cn(
            'flex flex-col min-w-0 overflow-hidden whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
            sidebarExpanded
              ? 'ml-2 opacity-100 translate-x-0'
              : 'ml-0 opacity-0 max-w-0 -translate-x-1 pointer-events-none'
          )}
        >
          <span className="text-[17px] font-black tracking-tight leading-none text-foreground">
            Vidya<span className="text-primary">Flow</span>
          </span>
        </div>
      </div>

      {/* ── STICKY PINNED DASHBOARD ── Always remains visible above scrollable module groups */}
      {dashboardItem && (
        <div className="shrink-0 p-[12px] border-b border-slate-300 bg-white">
          {renderNavItem(dashboardItem)}
        </div>
      )}

      {/* ── SCROLLABLE MODULE GROUPS ── 12px on all 4 sides + 32px item = 56px interior */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-[12px] bg-white">
        {scrollableGroups.map((group, groupIdx) => (
          <div key={group.id}>
            {/* Divider between operation groups */}
            {groupIdx > 0 && (
              <div className="h-[1px] bg-slate-300 my-1.5 -mx-[12px]" />
            )}

            <div className="flex flex-col gap-0.5">
              {group.items.map(renderNavItem)}
            </div>
          </div>
        ))}
      </div>

      {/* ── BOTTOM USER PROFILE CARD ── 12px on all 4 sides keeps 32px item dead-center */}
      <div className="border-t-2 border-border bg-card shrink-0 p-[12px]">
        <Link
          to="/profile"
          className={cn(
            'flex items-center h-[32px] w-full justify-start overflow-hidden rounded-[4px] cursor-pointer transition-colors duration-200 border',
            location.pathname === '/profile'
              ? 'bg-secondary border-cyan-950/70 shadow-sm'
              : 'border-transparent hover:bg-slate-200/70'
          )}
          title={`${displayName} (${roleLabel})`}
        >
          {/* Avatar: fills 30px inner height cleanly inside h-[32px] bordered link */}
          <div className="h-[30px] w-[30px] min-w-[30px] max-w-[30px] shrink-0 flex items-center justify-center">
            <VFAvatar fallback={displayName} size="sm" className={cn('h-[30px] w-[30px] text-[11px] font-bold rounded-[4px] border', location.pathname === '/profile' ? 'bg-orange-600 text-white border-orange-400' : 'bg-secondary text-white border-cyan-950/70')} />
          </div>

          {/* User info: fades and collapses smoothly */}
          <div
            aria-hidden={!sidebarExpanded}
            style={sidebarExpanded ? { maxWidth: `${expandedLabelMaxWidth}px` } : undefined}
            className={cn(
              'flex flex-col min-w-0 overflow-hidden whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
              sidebarExpanded
                ? 'ml-2 opacity-100 flex-1 translate-x-0'
                : 'ml-0 opacity-0 flex-none max-w-0 -translate-x-1 pointer-events-none'
            )}
          >
            <p className={cn('text-xs font-bold truncate leading-none', location.pathname === '/profile' ? 'text-white' : 'text-slate-950')}>{displayName}</p>
            <p className={cn('text-[10.5px] font-semibold truncate mt-0.5', location.pathname === '/profile' ? 'text-orange-300' : 'text-slate-700')}>{roleLabel}</p>
          </div>
        </Link>
      </div>
    </aside>
  );
}
