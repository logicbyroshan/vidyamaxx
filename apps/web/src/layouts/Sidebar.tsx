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
  Award,
  Plug,
  Banknote,
  ListPlus,
  BookOpen,
  Building2,
  Bus,
  CalendarRange,
  CalendarOff,
  ChevronDown,
  Clock,
  ListChecks,
  IdCard,
  Layers,
  LifeBuoy,
  ClipboardList,
  Calendar,
  CalendarCheck,
  CalendarDays,
  Gift,
  Search,
  Trophy,
  Utensils,
  FileSpreadsheet,
  GraduationCap,
  Key,
  LayoutDashboard,
  LayoutGrid,
  LucideIcon,
  MessageSquareWarning,
  Receipt,
  RotateCcw,
  Scale,
  School,
  ScrollText,
  Settings,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { getEffectiveUserRoles, useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { TranslationKey } from '../lib/i18n';
import {
  ROLES,
  type Role,
  formatEffectiveRoleLabels,
} from '@vidyafloww/constants';
import { useSchoolDisabledModules } from '../lib/schoolModules';
import { isWorkspaceTargetAllowed } from '../lib/workspaceAccess';

interface NavSubItem {
  id: string;
  labelEn: string;
  labelHi: string;
  route: string;
  search?: Record<string, string>;
  icon: LucideIcon;
  moduleId?: string;
  roles?: Role[];
}

interface NavItem {
  id: string;
  labelKey: TranslationKey;
  labelEn?: string;
  labelHi?: string;
  route: string;
  search?: Record<string, string>;
  roles?: Role[];
  icon: LucideIcon;
  children?: NavSubItem[];
}

interface NavGroup {
  id: string;
  labelKey?: TranslationKey;
  items: NavItem[];
}

const DEFAULT_ROUTE_VIEW: Record<string, string> = {
  '/attendance': 'overview',
  '/finance': 'overview',
  '/examinations': 'overview',
  '/admissions': 'overview',
  '/hostel': 'overview',
  '/transport': 'overview',
  '/library': 'overview',
  '/timetable': 'overview',
  '/teaching': 'planner',
  '/homework': 'give',
  '/accounting': 'journal',
  '/purchasing': 'purchase-orders',
  '/operations': 'visitors',
  '/certificates': 'issued',
  '/help': 'tickets',
};

const FAMILY_ROLES: Role[] = [ROLES.STUDENT, ROLES.PARENT];
const STAFF_EDIT_ROLES: Role[] = [ROLES.SCHOOL_ADMIN, ROLES.SCHOOL_EXECUTIVE, ROLES.TEACHER];
const ADMIN_EXEC_ROLES: Role[] = [ROLES.SCHOOL_ADMIN, ROLES.SCHOOL_EXECUTIVE];
const ADMIN_ONLY_ROLES: Role[] = [ROLES.SCHOOL_ADMIN];
const TEACHER_FAMILY_ROLES: Role[] = [ROLES.TEACHER, ROLES.STUDENT, ROLES.PARENT];

export const NAVIGATION_GROUPS: NavGroup[] = [
  {
    id: 'primary',
    items: [
      { id: 'dashboard', labelKey: 'nav.dashboard', route: '/', icon: LayoutDashboard },
    ],
  },
  {
    id: 'studentsAdmissions',
    labelKey: 'navGroup.studentsAdmissions',
    items: [
      {
        id: 'students',
        labelKey: 'nav.students',
        route: '/students',
        icon: GraduationCap,
        children: [
          { id: 'stu-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/students', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'students' },
          { id: 'stu-profile', labelEn: 'Profiles', labelHi: 'प्रोफ़ाइल', route: '/students', icon: GraduationCap, moduleId: 'students' },
          { id: 'stu-id-cards', labelEn: 'ID Cards', labelHi: 'पहचान पत्र', route: '/students', search: { view: 'id-cards' }, icon: IdCard, moduleId: 'id-cards' },
          { id: 'stu-classes', labelEn: 'Classes', labelHi: 'कक्षाएँ', route: '/students', search: { view: 'classes' }, icon: Layers, moduleId: 'students', roles: ADMIN_EXEC_ROLES },
          { id: 'stu-promotion', labelEn: 'Promotion', labelHi: 'पदोन्नति', route: '/students', search: { view: 'promotion' }, icon: ArrowUpRight, moduleId: 'students', roles: ADMIN_EXEC_ROLES },
          { id: 'stu-transfer', labelEn: 'Transfer', labelHi: 'स्थानांतरण', route: '/students', search: { view: 'transfer' }, icon: UserX, moduleId: 'students', roles: ADMIN_EXEC_ROLES },
          { id: 'stu-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/students', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'students', roles: ADMIN_EXEC_ROLES },
        ],
      },
      {
        id: 'admissions',
        labelKey: 'nav.admissions',
        route: '/admissions',
        icon: UserPlus,
        children: [
          { id: 'adm-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/admissions', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'admissions' },
          { id: 'adm-enroll', labelEn: 'Enroll Student', labelHi: 'छात्र नामांकन', route: '/admissions', search: { view: 'applications' }, icon: UserPlus, moduleId: 'admissions' },
          { id: 'adm-enquiries', labelEn: 'Enquiries', labelHi: 'पूछताछ', route: '/admissions', search: { view: 'enquiries' }, icon: PhoneCall, moduleId: 'enquiries' },
          { id: 'adm-configure', labelEn: 'Configure Form', labelHi: 'फ़ॉर्म फ़ील्ड्स', route: '/admissions', search: { view: 'configure' }, icon: SlidersHorizontal, moduleId: 'admissions' },
          { id: 'adm-designer', labelEn: 'Form Designer', labelHi: 'फ़ॉर्म डिज़ाइन', route: '/admissions', search: { view: 'designer' }, icon: ListPlus, moduleId: 'admissions' },
          { id: 'adm-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/admissions', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'admissions' },
        ],
      },
      { id: 'alumni', labelKey: 'nav.alumni', route: '/alumni', icon: GraduationCap },
    ],
  },
  {
    id: 'attendance',
    labelKey: 'navGroup.attendance',
    items: [
      {
        id: 'attendance',
        labelKey: 'nav.attendance',
        route: '/attendance',
        icon: CalendarCheck,
        children: [
          { id: 'att-family', labelEn: 'My Attendance', labelHi: 'मेरी उपस्थिति', route: '/attendance', search: { view: 'family' }, icon: UserCheck, moduleId: 'attendance', roles: FAMILY_ROLES },
          { id: 'att-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/attendance', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'attendance', roles: STAFF_EDIT_ROLES },
          { id: 'att-students', labelEn: 'Student Register', labelHi: 'छात्र रजिस्टर', route: '/attendance', search: { view: 'students' }, icon: UserCheck, moduleId: 'attendance', roles: STAFF_EDIT_ROLES },
          { id: 'att-student-leave', labelEn: 'Student Leave', labelHi: 'छात्र अवकाश', route: '/attendance', search: { view: 'student-leave' }, icon: CalendarOff, moduleId: 'attendance', roles: STAFF_EDIT_ROLES },
          { id: 'att-notifications', labelEn: 'Parent Alerts', labelHi: 'सूचनाएँ', route: '/attendance', search: { view: 'notifications' }, icon: Bell, moduleId: 'attendance', roles: STAFF_EDIT_ROLES },
          { id: 'att-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/attendance', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'attendance', roles: ADMIN_EXEC_ROLES },
        ],
      },
    ],
  },
  {
    id: 'timetableAcademics',
    labelKey: 'navGroup.timetableAcademics',
    items: [
      {
        id: 'timetable',
        labelKey: 'nav.timetable',
        route: '/timetable',
        icon: Calendar,
        children: [
          { id: 'tt-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/timetable', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'timetable', roles: ADMIN_EXEC_ROLES },
          { id: 'tt-session', labelEn: 'Academic Year', labelHi: 'शैक्षणिक वर्ष', route: '/timetable', search: { view: 'session' }, icon: Clock, moduleId: 'timetable', roles: ADMIN_EXEC_ROLES },
          { id: 'tt-calendar', labelEn: 'Yearly Calendar', labelHi: 'वार्षिक कैलेंडर', route: '/timetable', search: { view: 'calendar' }, icon: CalendarDays, moduleId: 'calendar' },
          { id: 'tt-academics', labelEn: 'Syllabus', labelHi: 'पाठ्यक्रम', route: '/timetable', search: { view: 'academics' }, icon: School, moduleId: 'academics' },
          { id: 'tt-subjects', labelEn: 'Class Subjects', labelHi: 'कक्षा विषय', route: '/timetable', search: { view: 'subjects' }, icon: BookOpen, moduleId: 'timetable', roles: ADMIN_EXEC_ROLES },
          { id: 'tt-teachers', labelEn: 'Teacher Map', labelHi: 'शिक्षक मैप', route: '/timetable', search: { view: 'teachers' }, icon: UserCheck, moduleId: 'timetable', roles: ADMIN_EXEC_ROLES },
          { id: 'tt-load', labelEn: 'Teacher Load', labelHi: 'शिक्षक भार', route: '/timetable', search: { view: 'load' }, icon: Users, moduleId: 'timetable', roles: ADMIN_EXEC_ROLES },
          { id: 'tt-grid', labelEn: 'Class Grid', labelHi: 'कक्षा ग्रिड', route: '/timetable', search: { view: 'grid' }, icon: Calendar, moduleId: 'timetable', roles: ADMIN_EXEC_ROLES },
          { id: 'tt-my', labelEn: 'My Timetable', labelHi: 'मेरी समय-सारणी', route: '/timetable', search: { view: 'grid' }, icon: Calendar, moduleId: 'timetable', roles: TEACHER_FAMILY_ROLES },
          { id: 'tt-auto', labelEn: 'Auto Build', labelHi: 'ऑटो बिल्ड', route: '/timetable', search: { view: 'auto-build' }, icon: CalendarRange, moduleId: 'scheduler' },
          { id: 'tt-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/timetable', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'timetable', roles: ADMIN_EXEC_ROLES },
        ],
      },
      {
        id: 'teaching',
        labelKey: 'nav.teaching',
        route: '/teaching',
        icon: BookOpen,
        children: [
          { id: 'tch-planner', labelEn: 'Lesson Plans', labelHi: 'पाठ योजना', route: '/teaching', search: { view: 'planner' }, icon: BookOpen, moduleId: 'teaching' },
          { id: 'tch-diary', labelEn: 'Class Diary', labelHi: 'कक्षा डायरी', route: '/teaching', search: { view: 'diary' }, icon: ClipboardList, moduleId: 'teaching' },
          { id: 'tch-notes', labelEn: 'Study Material', labelHi: 'अध्ययन सामग्री', route: '/teaching', search: { view: 'notes' }, icon: Layers, moduleId: 'teaching' },
          { id: 'tch-live', labelEn: 'Live Class', labelHi: 'लाइव क्लास', route: '/teaching', search: { view: 'live' }, icon: CalendarRange, moduleId: 'teaching' },
        ],
      },
      {
        id: 'homework',
        labelKey: 'nav.homework',
        route: '/homework',
        icon: ClipboardList,
        children: [
          { id: 'hw-give', labelEn: 'Homework', labelHi: 'होमवर्क', route: '/homework', search: { view: 'give' }, icon: ClipboardList, moduleId: 'homework' },
          { id: 'hw-review', labelEn: 'Submissions', labelHi: 'प्रस्तुतियाँ', route: '/homework', search: { view: 'review' }, icon: ClipboardCheck, moduleId: 'homework', roles: STAFF_EDIT_ROLES },
          { id: 'hw-my', labelEn: 'My Homework', labelHi: 'मेरा होमवर्क', route: '/homework', search: { view: 'review' }, icon: ClipboardCheck, moduleId: 'homework', roles: FAMILY_ROLES },
        ],
      },
      { id: 'fam-content', labelKey: 'nav.lms', labelEn: 'E-Content', labelHi: 'ई-सामग्री', route: '/', search: { view: 'content' }, roles: FAMILY_ROLES, icon: Layers },
      { id: 'fam-discussions', labelKey: 'nav.messages', labelEn: 'Discussions', labelHi: 'चर्चा मंच', route: '/', search: { view: 'discussions' }, roles: FAMILY_ROLES, icon: MessageSquare },
    ],
  },
  {
    id: 'assessments',
    labelKey: 'navGroup.assessments',
    items: [
      { id: 'fam-exams', labelKey: 'nav.examinations', labelEn: 'Exams & Marks', labelHi: 'परीक्षा व अंक', route: '/', search: { view: 'exams' }, roles: FAMILY_ROLES, icon: Award },
      {
        id: 'examinations',
        labelKey: 'nav.examinations',
        route: '/examinations',
        icon: ClipboardCheck,
        children: [
          { id: 'exm-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/examinations', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'examinations' },
          { id: 'exm-config', labelEn: 'Exam Config', labelHi: 'परीक्षा कॉन्फ़िग', route: '/examinations', search: { view: 'config' }, icon: SlidersHorizontal, moduleId: 'examinations', roles: ADMIN_EXEC_ROLES },
          { id: 'exm-timetable', labelEn: 'Timetable', labelHi: 'समय-सारणी', route: '/examinations', search: { view: 'timetable' }, icon: Calendar, moduleId: 'examinations' },
          { id: 'exm-marks', labelEn: 'Marks Entry', labelHi: 'अंक प्रविष्टि', route: '/examinations', search: { view: 'marks' }, icon: ListChecks, moduleId: 'examinations', roles: STAFF_EDIT_ROLES },
          { id: 'exm-grading', labelEn: 'Grading', labelHi: 'ग्रेडिंग', route: '/examinations', search: { view: 'grading' }, icon: Award, moduleId: 'examinations', roles: ADMIN_EXEC_ROLES },
          { id: 'exm-report-cards', labelEn: 'Report Cards', labelHi: 'रिपोर्ट कार्ड', route: '/examinations', search: { view: 'report-cards' }, icon: ClipboardList, moduleId: 'report-cards' },
          { id: 'exm-analytics', labelEn: 'Analytics', labelHi: 'परिणाम विश्लेषण', route: '/examinations', search: { view: 'analytics' }, icon: BarChart3, moduleId: 'examinations', roles: STAFF_EDIT_ROLES },
          { id: 'exm-promotion', labelEn: 'Promotion', labelHi: 'पदोन्नति', route: '/students', search: { view: 'promotion' }, icon: ArrowUpRight, moduleId: 'students', roles: ADMIN_EXEC_ROLES },
          { id: 'exm-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/examinations', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'examinations', roles: ADMIN_EXEC_ROLES },
        ],
      },
      {
        id: 'online-exams',
        labelKey: 'nav.online-exams',
        route: '/online-exams',
        icon: ClipboardCheck,
        children: [
          { id: 'oex-exams', labelEn: 'Tests & Quizzes', labelHi: 'टेस्ट व क्विज़', route: '/online-exams', search: { view: 'exams' }, icon: ClipboardCheck },
          { id: 'oex-bank', labelEn: 'Question Bank', labelHi: 'प्रश्न बैंक', route: '/online-exams', search: { view: 'question-bank' }, icon: ListChecks, roles: STAFF_EDIT_ROLES },
        ],
      },
    ],
  },
  {
    id: 'staffPayroll',
    labelKey: 'navGroup.staffPayroll',
    items: [
      {
        id: 'teachers',
        labelKey: 'nav.teachers',
        route: '/teachers',
        icon: Users,
        children: [
          { id: 'stf-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/teachers', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'teachers' },
          { id: 'stf-registration', labelEn: 'Directory & Onboarding', labelHi: 'स्टाफ सूची व भर्ती', route: '/teachers', icon: UserPlus, moduleId: 'teachers' },
          { id: 'stf-attendance', labelEn: 'Staff Attendance', labelHi: 'स्टाफ उपस्थिति', route: '/teachers', search: { view: 'attendance' }, icon: UserCheck, moduleId: 'teachers', roles: ADMIN_EXEC_ROLES },
          { id: 'stf-leave', labelEn: 'Staff Leave', labelHi: 'स्टाफ अवकाश', route: '/teachers', search: { view: 'leave' }, icon: CalendarOff, moduleId: 'leave', roles: STAFF_EDIT_ROLES },
          { id: 'stf-salary', labelEn: 'Staff Salary', labelHi: 'वेतन व पेरोल', route: '/teachers', search: { view: 'payroll' }, icon: Banknote, moduleId: 'payroll' },
          { id: 'stf-reports', labelEn: 'HR Reports', labelHi: 'HR रिपोर्ट', route: '/teachers', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'teachers' },
          { id: 'stf-roles', labelEn: 'Role Access', labelHi: 'भूमिकाएँ', route: '/teachers', search: { view: 'roles' }, icon: Shield, moduleId: 'teachers', roles: ADMIN_ONLY_ROLES },
        ],
      },
    ],
  },
  {
    id: 'feesAccounting',
    labelKey: 'navGroup.feesAccounting',
    items: [
      { id: 'fam-fees', labelKey: 'nav.finance', labelEn: 'Fees & Payments', labelHi: 'फीस व भुगतान', route: '/', search: { view: 'fees' }, roles: FAMILY_ROLES, icon: Wallet },
      {
        id: 'finance',
        labelKey: 'nav.finance',
        route: '/finance',
        icon: Wallet,
        children: [
          { id: 'fee-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/finance', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'finance' },
          { id: 'fee-structure', labelEn: 'Fee Structure', labelHi: 'शुल्क संरचना', route: '/finance', search: { view: 'structure' }, icon: Layers, moduleId: 'finance', roles: ADMIN_EXEC_ROLES },
          { id: 'fee-allocation', labelEn: 'Fee Allocation', labelHi: 'शुल्क आवंटन', route: '/finance', search: { view: 'allocation' }, icon: Award, moduleId: 'finance', roles: ADMIN_EXEC_ROLES },
          { id: 'fee-collection', labelEn: 'Fee Collection', labelHi: 'शुल्क संग्रह', route: '/finance', search: { view: 'collection' }, icon: Receipt, moduleId: 'finance', roles: ADMIN_EXEC_ROLES },
          { id: 'fee-refunds', labelEn: 'Refunds', labelHi: 'रिफ़ंड', route: '/finance', search: { view: 'refunds' }, icon: RotateCcw, moduleId: 'finance', roles: ADMIN_EXEC_ROLES },
          { id: 'fee-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/finance', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'finance', roles: ADMIN_EXEC_ROLES },
        ],
      },
      {
        id: 'accounting',
        labelKey: 'nav.accounting',
        route: '/accounting',
        icon: Scale,
        children: [
          { id: 'acc-journal', labelEn: 'Journal', labelHi: 'जर्नल', route: '/accounting', search: { view: 'journal' }, icon: ScrollText, moduleId: 'accounting' },
          { id: 'acc-ledger', labelEn: 'Ledger', labelHi: 'खाता बही', route: '/accounting', search: { view: 'ledger' }, icon: BookOpen, moduleId: 'accounting' },
          { id: 'acc-trial', labelEn: 'Trial Balance', labelHi: 'ट्रायल बैलेंस', route: '/accounting', search: { view: 'trial-balance' }, icon: Scale, moduleId: 'accounting' },
          { id: 'acc-accounts', labelEn: 'Accounts', labelHi: 'खाता सूची', route: '/accounting', search: { view: 'accounts' }, icon: Layers, moduleId: 'accounting' },
          { id: 'acc-periods', labelEn: 'Fiscal Periods', labelHi: 'वित्तीय अवधि', route: '/accounting', search: { view: 'periods' }, icon: CalendarDays, moduleId: 'accounting' },
          { id: 'acc-statements', labelEn: 'Statements', labelHi: 'विवरण', route: '/accounting', search: { view: 'statements' }, icon: FileSpreadsheet, moduleId: 'accounting' },
        ],
      },
    ],
  },
  {
    id: 'campus',
    labelKey: 'navGroup.campus',
    items: [
      { id: 'fam-transport', labelKey: 'nav.transport', labelEn: 'Live Bus', labelHi: 'लाइव बस', route: '/', search: { view: 'transport' }, roles: FAMILY_ROLES, icon: Bus },
      { id: 'fam-library', labelKey: 'nav.library', labelEn: 'E-Library', labelHi: 'ई-लाइब्रेरी', route: '/', search: { view: 'library' }, roles: FAMILY_ROLES, icon: BookOpen },
      { id: 'fam-birthdays', labelKey: 'nav.celebrations', labelEn: 'Class Birthdays', labelHi: 'कक्षा जन्मदिन', route: '/', search: { view: 'birthdays' }, roles: FAMILY_ROLES, icon: Gift },
      {
        id: 'transport',
        labelKey: 'nav.transport',
        route: '/transport',
        icon: Bus,
        children: [
          { id: 'trn-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/transport', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'transport' },
          { id: 'trn-routes', labelEn: 'Routes & Vehicles', labelHi: 'रूट व वाहन', route: '/transport', search: { view: 'routes' }, icon: Bus, moduleId: 'transport' },
          { id: 'trn-passes', labelEn: 'Bus Passes', labelHi: 'बस पास', route: '/transport', search: { view: 'passes' }, icon: IdCard, moduleId: 'transport' },
          { id: 'trn-map', labelEn: 'Route Map', labelHi: 'रूट मैप', route: '/transport', search: { view: 'map' }, icon: CalendarRange, moduleId: 'transport' },
          { id: 'trn-trips', labelEn: 'Trip Logs', labelHi: 'यात्रा लॉग', route: '/transport', search: { view: 'trips' }, icon: Clock, moduleId: 'transport' },
          { id: 'trn-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/transport', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'transport' },
        ],
      },
      {
        id: 'library',
        labelKey: 'nav.library',
        route: '/library',
        icon: BookOpen,
        children: [
          { id: 'lib-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/library', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'library' },
          { id: 'lib-catalog', labelEn: 'Book Catalog', labelHi: 'पुस्तक सूची', route: '/library', search: { view: 'catalog' }, icon: BookOpen, moduleId: 'library' },
          { id: 'lib-loans', labelEn: 'Issue & Return', labelHi: 'निर्गम व वापसी', route: '/library', search: { view: 'loans' }, icon: ClipboardList, moduleId: 'library' },
          { id: 'lib-holds', labelEn: 'Reservations', labelHi: 'आरक्षण', route: '/library', search: { view: 'holds' }, icon: CalendarCheck, moduleId: 'library' },
          { id: 'lib-fines', labelEn: 'Fines & Dues', labelHi: 'जुर्माना व बकाया', route: '/library', search: { view: 'fines' }, icon: Receipt, moduleId: 'library' },
          { id: 'lib-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/library', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'library' },
        ],
      },
      {
        id: 'hostel',
        labelKey: 'nav.hostel',
        route: '/hostel',
        icon: BedDouble,
        children: [
          { id: 'hst-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/hostel', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'hostel' },
          { id: 'hst-rooms', labelEn: 'Rooms & Beds', labelHi: 'कमरे व बिस्तर', route: '/hostel', search: { view: 'rooms' }, icon: BedDouble, moduleId: 'hostel' },
          { id: 'hst-allocations', labelEn: 'Allocations', labelHi: 'आवंटन', route: '/hostel', search: { view: 'allocations' }, icon: UserCheck, moduleId: 'hostel' },
          { id: 'hst-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/hostel', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'hostel' },
        ],
      },
      {
        id: 'purchasing',
        labelKey: 'nav.purchasing',
        route: '/purchasing',
        icon: ShoppingBag,
        children: [
          { id: 'pur-orders', labelEn: 'Purchase Orders', labelHi: 'खरीद आदेश', route: '/purchasing', search: { view: 'purchase-orders' }, icon: ShoppingBag, moduleId: 'purchasing' },
          { id: 'pur-stock', labelEn: 'Stock Issues', labelHi: 'स्टॉक निर्गम', route: '/purchasing', search: { view: 'stock-issues' }, icon: Layers, moduleId: 'purchasing' },
          { id: 'pur-maintenance', labelEn: 'Asset Maintenance', labelHi: 'संपत्ति रखरखाव', route: '/purchasing', search: { view: 'asset-maintenance' }, icon: SlidersHorizontal, moduleId: 'purchasing' },
          { id: 'pur-disposals', labelEn: 'Disposals', labelHi: 'निस्तारण', route: '/purchasing', search: { view: 'disposals' }, icon: UserX, moduleId: 'purchasing' },
        ],
      },
      {
        id: 'operations',
        labelKey: 'nav.operations',
        route: '/operations',
        icon: Building2,
        children: [
          { id: 'ops-visitors', labelEn: 'Visitors & Gate', labelHi: 'आगंतुक व गेट', route: '/operations', search: { view: 'visitors' }, icon: UserCheck, moduleId: 'operations' },
          { id: 'ops-inventory', labelEn: 'Inventory', labelHi: 'इन्वेंटरी', route: '/operations', search: { view: 'inventory' }, icon: Layers, moduleId: 'operations' },
          { id: 'ops-assets', labelEn: 'Fixed Assets', labelHi: 'स्थायी संपत्तियाँ', route: '/operations', search: { view: 'assets' }, icon: Building2, moduleId: 'operations' },
          { id: 'ops-events', labelEn: 'Events', labelHi: 'कार्यक्रम', route: '/operations', search: { view: 'events' }, icon: Calendar, moduleId: 'operations' },
          { id: 'ops-activities', labelEn: 'Activities', labelHi: 'गतिविधियाँ', route: '/operations', search: { view: 'activities' }, icon: Award, moduleId: 'operations' },
          { id: 'ops-health', labelEn: 'Health Desk', labelHi: 'स्वास्थ्य डेस्क', route: '/operations', search: { view: 'health' }, icon: Shield, moduleId: 'operations' },
          { id: 'ops-counselling', labelEn: 'Counselling', labelHi: 'काउंसलिंग', route: '/operations', search: { view: 'counselling' }, icon: MessageSquare, moduleId: 'operations' },
          { id: 'ops-documents', labelEn: 'Docs & Backup', labelHi: 'दस्तावेज़ व बैकअप', route: '/operations', search: { view: 'documents' }, icon: FileSpreadsheet, moduleId: 'operations' },
        ],
      },
      {
        id: 'certificates',
        labelKey: 'nav.certificates',
        route: '/certificates',
        icon: Award,
        children: [
          { id: 'cert-issued', labelEn: 'Certificates', labelHi: 'प्रमाणपत्र', route: '/certificates', search: { view: 'issued' }, icon: Award, moduleId: 'certificates' },
          { id: 'cert-studio', labelEn: 'Template Studio', labelHi: 'टेम्पलेट स्टूडियो', route: '/certificates', search: { view: 'studio' }, icon: SlidersHorizontal, moduleId: 'certificates' },
          { id: 'cert-bulk', labelEn: 'Bulk Generate', labelHi: 'थोक निर्माण', route: '/certificates', search: { view: 'bulk' }, icon: Layers, moduleId: 'certificates' },
        ],
      },
      { id: 'forms', labelKey: 'nav.forms', route: '/forms', icon: ListPlus },
      { id: 'celebrations', labelKey: 'nav.celebrations', route: '/celebrations', icon: Gift },
      { id: 'ptm', labelKey: 'nav.ptm', route: '/ptm', icon: Users },
      { id: 'lost-found', labelKey: 'nav.lost-found', route: '/lost-found', icon: Search },
      { id: 'achievements', labelKey: 'nav.achievements', route: '/achievements', icon: Trophy },
      { id: 'canteen', labelKey: 'nav.canteen', route: '/canteen', icon: Utensils },
    ],
  },
  {
    id: 'governance',
    labelKey: 'navGroup.governance',
    items: [
      { id: 'fam-circulars', labelKey: 'nav.notices', labelEn: 'Circulars', labelHi: 'नोटिस व परिपत्र', route: '/', search: { view: 'circulars' }, roles: FAMILY_ROLES, icon: Megaphone },
      { id: 'communication', labelKey: 'nav.communication', route: '/communication', icon: Megaphone },
      { id: 'messages', labelKey: 'nav.messages', route: '/messages', icon: MessageSquare },
      { id: 'complaints', labelKey: 'nav.complaints', route: '/complaints', icon: MessageSquareWarning },
      { id: 'surveys', labelKey: 'nav.surveys', route: '/surveys', icon: ClipboardList },
      { id: 'tasks', labelKey: 'nav.tasks', route: '/tasks', icon: ListChecks },
      { id: 'school-profile', labelKey: 'nav.schoolProfile', route: '/school-profile', icon: School },
      { id: 'statistics', labelKey: 'nav.statistics', route: '/statistics', icon: BarChart3 },
      { id: 'reports', labelKey: 'nav.reports', route: '/reports', icon: FileSpreadsheet },
      { id: 'integrations', labelKey: 'nav.integrations', route: '/integrations', icon: Plug },
      { id: 'modules', labelKey: 'nav.modules', route: '/modules', icon: SlidersHorizontal },
      { id: 'license', labelKey: 'nav.license', route: '/license', icon: Key },
      { id: 'security', labelKey: 'nav.security', route: '/security', icon: Shield },
      { id: 'audit', labelKey: 'nav.audit', route: '/audit', icon: ScrollText },
      { id: 'settings', labelKey: 'nav.settings', route: '/settings', icon: Settings },
    ],
  },
  {
    id: 'support',
    labelKey: 'navGroup.support',
    items: [
      {
        id: 'help',
        labelKey: 'nav.help',
        route: '/help',
        icon: LifeBuoy,
        children: [
          { id: 'hlp-tickets', labelEn: 'Tickets', labelHi: 'सहायता टिकट', route: '/help', search: { view: 'tickets' }, icon: MessageSquare },
          { id: 'hlp-access', labelEn: 'Support Access', labelHi: 'सपोर्ट एक्सेस', route: '/help', search: { view: 'access' }, icon: Shield },
        ],
      },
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

  const isSubItemAllowed = (sub: NavSubItem) =>
    isWorkspaceTargetAllowed(
      sub.route,
      {
        effectiveRoles,
        responsibilities,
        disabledModules,
        teacherModules,
      },
      {
        view: sub.search?.view ?? null,
        moduleId: sub.moduleId,
        allowedRoles: sub.roles,
      }
    );

  const visibleGroups = NAVIGATION_GROUPS.map((group) => ({
    ...group,
    items: group.items
      .map((item) => {
        if (item.roles && !effectiveRoles.some((r) => item.roles!.includes(r))) {
          return null;
        }
        if (item.children) {
          const allowedChildren = item.children.filter(isSubItemAllowed);
          if (allowedChildren.length === 0) return null;
          return { ...item, children: allowedChildren };
        }
        if (
          !isWorkspaceTargetAllowed(item.route, {
            effectiveRoles,
            responsibilities,
            disabledModules,
            teacherModules,
          })
        ) {
          return null;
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
      if (!currentView) {
        if (DEFAULT_ROUTE_VIEW[sub.route] === sub.search.view) return true;
        if (sub.id === 'tt-my' && sub.search.view === 'grid') return true;
        if (sub.id === 'att-family' && sub.search.view === 'family') return true;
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
  const MIN_EXPANDED_WIDTH = 148;
  const MAX_EXPANDED_WIDTH = 300;
  const collapsedWidth = 50; // 8px + 32px + 8px interior + 2px border-r = exact symmetry
  const measureRef = React.useRef<HTMLDivElement | null>(null);
  const [expandedWidth, setExpandedWidth] = React.useState<number>(196);

  const getNavLabel = React.useCallback(
    (item: NavItem) =>
      item.labelEn || item.labelHi
        ? isHindi
          ? item.labelHi || item.labelEn || t(item.labelKey)
          : item.labelEn || t(item.labelKey)
        : item.id === 'teachers'
        ? isHindi
          ? 'स्टाफ व HR'
          : 'Staff & HR'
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

    if (item.children && item.children.length === 1) {
      const single = item.children[0];
      const SingleIcon = single.icon;
      const singleLabel = isHindi ? single.labelHi : single.labelEn;
      const isActive = isSubItemActive(single);
      return (
        <Link
          key={item.id}
          to={single.route as never}
          search={(single.search ?? {}) as never}
          title={!sidebarExpanded ? singleLabel : undefined}
          className={cn(
            'flex items-center w-full h-[32px] px-[6px] justify-start rounded-[4px] border outline-none overflow-hidden transition-colors duration-200',
            isActive
              ? 'bg-primary border-orange-800 text-white font-bold shadow-sm'
              : 'border-transparent text-slate-900 hover:bg-orange-50/70 hover:border-orange-200 hover:text-slate-950 font-semibold'
          )}
        >
          <SingleIcon
            className={cn(
              'shrink-0 h-[18px] w-[18px] transition-colors duration-200',
              isActive ? 'text-white' : 'text-slate-700'
            )}
          />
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
            {singleLabel}
          </span>
        </Link>
      );
    }

    if (item.children && item.children.length > 1) {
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
                ? 'bg-primary border-orange-800 text-white font-bold shadow-sm'
                : 'border-transparent text-slate-900 hover:bg-orange-50/70 hover:border-orange-200 hover:text-slate-950 font-semibold'
            )}
          >
            <Icon
              className={cn(
                'shrink-0 h-[18px] w-[18px] transition-colors duration-200',
                childActive ? 'text-white' : 'text-slate-700'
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
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    const isActive = item.search?.view
      ? location.pathname === item.route && currentView === item.search.view
      : item.route === '/'
        ? (location.pathname === '/' ||
            location.pathname === '/dashboard' ||
            location.pathname.startsWith('/dashboard/')) &&
          !currentView
        : location.pathname === item.route || location.pathname.startsWith(`${item.route}/`);

    return (
      <Link
        key={item.id}
        to={(item.search?.view ? item.route : item.route === '/' ? '/dashboard' : item.route) as never}
        search={(item.search ?? {}) as never}
        title={!sidebarExpanded ? label : undefined}
        className={cn(
          'flex items-center w-full h-[32px] px-[6px] justify-start rounded-[4px] border outline-none overflow-hidden transition-colors duration-200',
          isActive
            ? 'bg-primary border-orange-800 text-white font-bold shadow-sm'
            : 'border-transparent text-slate-900 hover:bg-orange-50/70 hover:border-orange-200 hover:text-slate-950 font-semibold'
        )}
      >
        {/* Icon: always visible, fixed 18px, dead-centered inside 56px collapsed interior */}
        <Icon
          className={cn(
            'shrink-0 h-[18px] w-[18px] transition-colors duration-200',
            isActive ? 'text-white' : 'text-slate-700'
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
        <div className="flex items-center p-[8px]">
          <span className="h-[32px] w-[32px] shrink-0" />
          <span className="ml-2 text-[17px] font-black tracking-tight whitespace-nowrap">AdarshFlow</span>
        </div>
        {visibleGroups.flatMap((g) => g.items).map((item) => (
          <React.Fragment key={`m-${item.id}`}>
            <div className="flex items-center px-[14px] whitespace-nowrap">
              <span className="h-[18px] w-[18px] shrink-0" />
              <span className="ml-2 text-[13.5px] font-bold">
                {item.children && item.children.length === 1
                  ? isHindi
                    ? item.children[0].labelHi
                    : item.children[0].labelEn
                  : getNavLabel(item)}
              </span>
              {item.children && item.children.length > 1 && (
                <span className="ml-1.5 h-3.5 w-3.5 shrink-0" />
              )}
            </div>
            {item.children && item.children.length > 1 && item.children.map((sub) => (
              <div key={`m-${sub.id}`} className="flex items-center pl-[22px] pr-[18px] whitespace-nowrap">
                <span className="h-[18px] w-[18px] shrink-0" />
                <span className="ml-2 text-[13.5px] font-bold">{isHindi ? sub.labelHi : sub.labelEn}</span>
              </div>
            ))}
          </React.Fragment>
        ))}
        <div className="flex items-center p-[8px] whitespace-nowrap">
          <span className="h-[28px] w-[28px] shrink-0" />
          <div className="ml-2 flex flex-col justify-center">
            <span className="text-xs font-bold leading-[1.1]">{displayName}</span>
            <span className="text-[10.5px] font-semibold leading-[1.1]">{roleLabel}</span>
          </div>
        </div>
      </div>

      {/* Keep the logo aligned with the main header in both sidebar states (56px height, 8px uniform padding). */}
      <div className="flex h-[56px] items-center justify-start p-[8px] border-b-2 border-border bg-card relative shrink-0 overflow-hidden">
        {/* Logo: strictly centered horizontally & vertically with uniform 12px padding */}
        <div className="h-[32px] w-[32px] min-w-[32px] shrink-0 flex items-center justify-center overflow-hidden">
          <img src="/logo.png" alt="AdarshFlow Logo" className="h-[32px] w-[32px] object-contain" />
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
            Adarsh<span className="text-primary">Flow</span>
          </span>
        </div>
      </div>

      {/* ── STICKY PINNED DASHBOARD ── Always remains visible above scrollable module groups */}
      {dashboardItem && (
        <div className="shrink-0 p-[8px] border-b border-slate-300 bg-white">
          {renderNavItem(dashboardItem)}
        </div>
      )}

      {/* ── SCROLLABLE MODULE GROUPS ── 8px uniform padding + 32px item = 48px interior */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-[8px] bg-white">
        {scrollableGroups.map((group, groupIdx) => (
          <div key={group.id}>
            {/* Divider between operation groups */}
            {groupIdx > 0 && (
              <div className="h-[1px] bg-slate-300 my-1.5 -mx-[8px]" />
            )}

            <div className="flex flex-col gap-0.5">
              {group.items.map(renderNavItem)}
            </div>
          </div>
        ))}
      </div>

      {/* ── BOTTOM USER PROFILE CARD ── locked 32px height matching nav & header controls */}
      <div className="border-t-2 border-border bg-card shrink-0 p-[8px]">
        <Link
          to="/profile"
          className={cn(
            'flex items-center h-[32px] px-[2px] w-full justify-start overflow-hidden rounded-[4px] cursor-pointer transition-colors duration-200 border',
            location.pathname === '/profile'
              ? 'bg-primary border-orange-800 shadow-sm'
              : 'border-transparent hover:bg-orange-50/70'
          )}
          title={`${displayName} (${roleLabel})`}
        >
          {/* Avatar: crisp 28px square centered inside 32px control box */}
          <div className="h-[28px] w-[28px] min-w-[28px] max-w-[28px] shrink-0 flex items-center justify-center">
            <VFAvatar fallback={displayName} size="sm" className={cn('h-[28px] w-[28px] text-[11px] font-bold rounded-[4px] border', location.pathname === '/profile' ? 'bg-white text-primary border-white' : 'bg-orange-100 text-orange-900 border-orange-300')} />
          </div>

          {/* User info: fades and collapses smoothly */}
          <div
            aria-hidden={!sidebarExpanded}
            style={sidebarExpanded ? { maxWidth: `${expandedLabelMaxWidth}px` } : undefined}
            className={cn(
              'flex flex-col justify-center gap-0 min-w-0 overflow-hidden whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
              sidebarExpanded
                ? 'ml-2 opacity-100 flex-1 translate-x-0'
                : 'ml-0 opacity-0 flex-none max-w-0 -translate-x-1 pointer-events-none'
            )}
          >
            <p className={cn('text-xs font-bold truncate leading-[1.1] m-0', location.pathname === '/profile' ? 'text-white' : 'text-slate-950')}>{displayName}</p>
            <p className={cn('text-[10.5px] font-semibold truncate leading-[1.1] m-0', location.pathname === '/profile' ? 'text-orange-100' : 'text-slate-700')}>{roleLabel}</p>
          </div>
        </Link>
      </div>
    </aside>
  );
}
