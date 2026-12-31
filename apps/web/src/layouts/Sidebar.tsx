import * as React from 'react';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { cn, VFAvatar } from '@vidyafloww/ui';
import {
  ArrowUpRight,
  BarChart3,
  Bell,
  UserPlus,
  PhoneCall,
  Wallet,
  ClipboardCheck,
  MessageSquare,
  Award,
  Banknote,
  ListPlus,
  BookOpen,
  Building2,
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
  FileSpreadsheet,
  GraduationCap,
  History,
  Home,
  Key,
  LayoutDashboard,
  LayoutGrid,
  LucideIcon,
  Receipt,
  RotateCcw,
  Scale,
  School,
  ScrollText,
  Settings,
  Shield,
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
import { useSchoolModuleSettings } from '../lib/schoolModules';
import { isWorkspaceTargetAllowed } from '../lib/workspaceAccess';
import {
  TEACHER_TASK_CATALOG,
  useTeacherTasks,
  type TeacherTaskKey,
} from '../hooks/useTeacherTasks';

const TEACHER_TASK_ICONS: Record<TeacherTaskKey, LucideIcon> = {
  'fees.collection': Wallet,
  'fees.history': Receipt,
  'admissions.enquiries': PhoneCall,
  'academics.calendar': CalendarDays,
  'timetable.substitutions': CalendarRange,
};

const TEACHER_TASK_MODULE_ID: Record<TeacherTaskKey, string> = {
  'fees.collection': 'finance',
  'fees.history': 'finance',
  'admissions.enquiries': 'enquiries',
  'academics.calendar': 'calendar',
  'timetable.substitutions': 'timetable',
};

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
  '/payroll': 'runs',
  '/examinations': 'overview',
  '/admissions': 'overview',
  '/timetable': 'overview',
  '/academics': 'classes',
  '/teaching': 'planner',
  '/homework': 'give',
  '/accounting': 'journal',
  '/reports': 'udise',
  '/purchasing': 'purchase-orders',
  '/operations': 'visitors',
  '/certificates': 'issued',
  '/help': 'tickets',
};

const FAMILY_ROLES: Role[] = [ROLES.STUDENT, ROLES.PARENT];
const STAFF_EDIT_ROLES: Role[] = [ROLES.TEACHER];
const ADMIN_EXEC_ROLES: Role[] = [ROLES.PRINCIPAL, ROLES.SCHOOL_EXECUTIVE];
const PRINCIPAL_ONLY_ROLES: Role[] = [ROLES.PRINCIPAL];
const ADMIN_ONLY_ROLES: Role[] = [ROLES.PRINCIPAL, ROLES.SCHOOL_ADMIN];
const EXEC_CONTROL_ROLES: Role[] = [ROLES.PLATFORM_ADMIN, ROLES.PLATFORM_EXECUTIVE, ROLES.SCHOOL_ADMIN, ROLES.PRINCIPAL];
const TEACHER_ONLY_ROLES: Role[] = [ROLES.TEACHER];
const TEACHER_FAMILY_ROLES: Role[] = [ROLES.TEACHER, ROLES.STUDENT, ROLES.PARENT];
const ALL_INSTITUTIONAL_REPORTS_ROLES: Role[] = [ROLES.PLATFORM_ADMIN, ROLES.PLATFORM_EXECUTIVE, ROLES.SCHOOL_ADMIN, ROLES.PRINCIPAL, ROLES.SCHOOL_EXECUTIVE];

export const NAVIGATION_GROUPS: NavGroup[] = [
  {
    id: 'primary',
    items: [
      { id: 'dashboard', labelKey: 'nav.dashboard', route: '/', icon: LayoutDashboard },
    ],
  },
  // 1. Admissions, Students & Attendance together
  {
    id: 'studentsAdmissions',
    labelKey: 'navGroup.studentsAdmissions',
    items: [
      {
        id: 'admissions',
        labelKey: 'nav.admissions',
        route: '/admissions',
        icon: UserPlus,
        children: [
          { id: 'adm-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/admissions', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'admissions' },
          { id: 'adm-enroll', labelEn: 'Enroll Student', labelHi: 'छात्र नामांकन', route: '/admissions', search: { view: 'applications' }, icon: UserPlus, moduleId: 'admissions' },
          { id: 'adm-enquiries', labelEn: 'Enquiries', labelHi: 'पूछताछ', route: '/admissions', search: { view: 'enquiries' }, icon: PhoneCall, moduleId: 'enquiries' },
          { id: 'adm-configure', labelEn: 'Configure Form', labelHi: 'फ़ॉर्म फ़ील्ड्स', route: '/admissions', search: { view: 'configure' }, icon: SlidersHorizontal, moduleId: 'admissions', roles: PRINCIPAL_ONLY_ROLES },
          { id: 'adm-designer', labelEn: 'Form Designer', labelHi: 'फ़ॉर्म डिज़ाइन', route: '/admissions', search: { view: 'designer' }, icon: ListPlus, moduleId: 'admissions', roles: PRINCIPAL_ONLY_ROLES },
          { id: 'adm-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/admissions', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'admissions' },
        ],
      },
      {
        id: 'students',
        labelKey: 'nav.students',
        route: '/students',
        icon: GraduationCap,
        children: [
          { id: 'stu-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/students', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'students' },
          { id: 'stu-profile', labelEn: 'Directory', labelHi: 'छात्र निर्देशिका', route: '/students', icon: GraduationCap, moduleId: 'students' },
          { id: 'stu-promotion', labelEn: 'Promotion', labelHi: 'पदोन्नति', route: '/students', search: { view: 'promotion' }, icon: ArrowUpRight, moduleId: 'students', roles: ADMIN_EXEC_ROLES },
          { id: 'stu-transfer', labelEn: 'Transfer / TC', labelHi: 'स्थानांतरण / TC', route: '/students', search: { view: 'transfer' }, icon: UserX, moduleId: 'students', roles: ADMIN_EXEC_ROLES },
          { id: 'stu-bulk-update', labelEn: 'Bulk Update', labelHi: 'बल्क अपडेट', route: '/students', search: { view: 'bulk-update' }, icon: SlidersHorizontal, moduleId: 'students', roles: PRINCIPAL_ONLY_ROLES },
          { id: 'stu-roll-numbers', labelEn: 'Roll Numbers', labelHi: 'रोल नंबर', route: '/students', search: { view: 'roll-numbers' }, icon: ListChecks, moduleId: 'students', roles: ADMIN_EXEC_ROLES },
          { id: 'stu-gate-pass', labelEn: 'Gate Pass', labelHi: 'गेट पास', route: '/students', search: { view: 'gate-pass' }, icon: IdCard, moduleId: 'students', roles: ADMIN_EXEC_ROLES },
          { id: 'stu-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/students', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'students', roles: ADMIN_EXEC_ROLES },
        ],
      },
      {
        id: 'attendance',
        labelKey: 'nav.attendance',
        route: '/attendance',
        icon: CalendarCheck,
        children: [
          { id: 'att-family', labelEn: 'My Attendance', labelHi: 'मेरी उपस्थिति', route: '/attendance', search: { view: 'family' }, icon: UserCheck, moduleId: 'attendance', roles: FAMILY_ROLES },
          { id: 'att-family-leaves', labelEn: 'Leave Applications', labelHi: 'अवकाश आवेदन', route: '/attendance', search: { view: 'leaves' }, icon: CalendarOff, moduleId: 'attendance', roles: FAMILY_ROLES },
          { id: 'att-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/attendance', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'attendance', roles: TEACHER_ONLY_ROLES },
          { id: 'att-students', labelEn: 'Student Register', labelHi: 'छात्र रजिस्टर', route: '/attendance', search: { view: 'students' }, icon: UserCheck, moduleId: 'attendance', roles: TEACHER_ONLY_ROLES },
          { id: 'att-student-leave', labelEn: 'Student Leave', labelHi: 'छात्र अवकाश', route: '/attendance', search: { view: 'student-leave' }, icon: CalendarOff, moduleId: 'attendance', roles: STAFF_EDIT_ROLES },
          { id: 'att-notifications', labelEn: 'Parent Alerts', labelHi: 'सूचनाएँ', route: '/attendance', search: { view: 'notifications' }, icon: Bell, moduleId: 'attendance', roles: STAFF_EDIT_ROLES },
          { id: 'att-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/attendance', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'attendance', roles: TEACHER_ONLY_ROLES },
        ],
      },
    ],
  },
  // 2. Academics, Timetable & Teaching (Teaching is Teacher-only)
  {
    id: 'timetableAcademics',
    labelKey: 'navGroup.timetableAcademics',
    items: [
      {
        id: 'academics',
        labelKey: 'nav.academics',
        route: '/academics',
        icon: School,
        children: [
          { id: 'acad-admin-classes', labelEn: 'Classes', labelHi: 'कक्षाएँ', route: '/academics', search: { view: 'classes' }, icon: Layers, moduleId: 'academics', roles: ADMIN_EXEC_ROLES },
          { id: 'acad-class-teachers', labelEn: 'Class Teachers', labelHi: 'क्लास टीचर', route: '/academics', search: { view: 'class-teachers' }, icon: UserCheck, moduleId: 'academics', roles: ADMIN_EXEC_ROLES },
          { id: 'acad-matrix', labelEn: 'Subject Teachers', labelHi: 'विषय व शिक्षक', route: '/academics', search: { view: 'subject-matrix' }, icon: Users, moduleId: 'academics', roles: ADMIN_EXEC_ROLES },
          { id: 'acad-houses', labelEn: 'Houses', labelHi: 'हाउस', route: '/academics', search: { view: 'houses' }, icon: Home, moduleId: 'academics', roles: ADMIN_EXEC_ROLES },
          { id: 'acad-admin-syllabus', labelEn: 'Syllabus', labelHi: 'पाठ्यक्रम', route: '/academics', search: { view: 'syllabus' }, icon: BookOpen, moduleId: 'academics', roles: ADMIN_EXEC_ROLES },
          { id: 'acad-optional', labelEn: 'Optional Subjects', labelHi: 'वैकल्पिक विषय', route: '/academics', search: { view: 'optional' }, icon: ClipboardCheck, moduleId: 'academics', roles: ADMIN_EXEC_ROLES },
          { id: 'acad-classes', labelEn: 'My Academics', labelHi: 'मेरे विषय व कक्षाएँ', route: '/academics', search: { view: 'classes' }, icon: BookOpen, moduleId: 'academics', roles: TEACHER_ONLY_ROLES },
          { id: 'acad-syllabus', labelEn: 'Syllabus', labelHi: 'पाठ्यक्रम', route: '/academics', search: { view: 'classes' }, icon: BookOpen, moduleId: 'academics', roles: FAMILY_ROLES },
        ],
      },
      {
        id: 'timetable',
        labelKey: 'nav.timetable',
        route: '/timetable',
        icon: Calendar,
        children: [
          { id: 'tt-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/timetable', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'timetable', roles: ADMIN_EXEC_ROLES },
          { id: 'tt-session', labelEn: 'Academic Year', labelHi: 'शैक्षणिक वर्ष', route: '/timetable', search: { view: 'session' }, icon: Clock, moduleId: 'timetable', roles: PRINCIPAL_ONLY_ROLES },
          { id: 'tt-calendar', labelEn: 'Yearly Calendar', labelHi: 'वार्षिक कैलेंडर', route: '/timetable', search: { view: 'calendar' }, icon: CalendarDays, moduleId: 'calendar' },
          { id: 'tt-subjects', labelEn: 'Class Subjects', labelHi: 'कक्षा विषय', route: '/timetable', search: { view: 'subjects' }, icon: BookOpen, moduleId: 'timetable', roles: PRINCIPAL_ONLY_ROLES },
          { id: 'tt-teachers', labelEn: 'Teacher Map', labelHi: 'शिक्षक मैप', route: '/timetable', search: { view: 'teachers' }, icon: UserCheck, moduleId: 'timetable', roles: PRINCIPAL_ONLY_ROLES },
          { id: 'tt-load', labelEn: 'Teacher Load', labelHi: 'शिक्षक भार', route: '/timetable', search: { view: 'load' }, icon: Users, moduleId: 'timetable', roles: PRINCIPAL_ONLY_ROLES },
          { id: 'tt-grid', labelEn: 'Class Grid', labelHi: 'कक्षा ग्रिड', route: '/timetable', search: { view: 'grid' }, icon: Calendar, moduleId: 'timetable', roles: ADMIN_EXEC_ROLES },
          { id: 'tt-my', labelEn: 'My Timetable', labelHi: 'मेरी समय-सारणी', route: '/timetable', search: { view: 'grid' }, icon: Calendar, moduleId: 'timetable', roles: TEACHER_FAMILY_ROLES },
          { id: 'tt-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/timetable', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'timetable', roles: ADMIN_EXEC_ROLES },
        ],
      },
      {
        id: 'teaching',
        labelKey: 'nav.teaching',
        route: '/teaching',
        roles: TEACHER_ONLY_ROLES,
        icon: BookOpen,
        children: [
          { id: 'tch-planner', labelEn: 'Lesson Plans', labelHi: 'पाठ योजना', route: '/teaching', search: { view: 'planner' }, icon: BookOpen, moduleId: 'teaching' },
          { id: 'tch-homework', labelEn: 'Homework', labelHi: 'होमवर्क', route: '/teaching', search: { view: 'homework' }, icon: ClipboardList, moduleId: 'homework' },
          { id: 'tch-diary', labelEn: 'Class Diary', labelHi: 'कक्षा डायरी', route: '/teaching', search: { view: 'diary' }, icon: ClipboardList, moduleId: 'teaching' },
          { id: 'tch-classwork', labelEn: 'Class-Work Register', labelHi: 'क्लास-वर्क रजिस्टर', route: '/teaching', search: { view: 'classwork' }, icon: ListChecks, moduleId: 'teaching' },
          { id: 'tch-lp-fields', labelEn: 'Lesson Plan Fields', labelHi: 'लेसन प्लान फ़ील्ड्स', route: '/teaching', search: { view: 'lp-fields' }, icon: SlidersHorizontal, moduleId: 'teaching' },
          { id: 'tch-notes', labelEn: 'Study Material', labelHi: 'अध्ययन सामग्री', route: '/teaching', search: { view: 'notes' }, icon: Layers, moduleId: 'teaching' },
          { id: 'tch-live', labelEn: 'Live Class', labelHi: 'लाइव क्लास', route: '/teaching', search: { view: 'live' }, icon: CalendarRange, moduleId: 'teaching' },
        ],
      },
      { id: 'fam-content', labelKey: 'nav.lms', labelEn: 'E-Content', labelHi: 'ई-सामग्री', route: '/', search: { view: 'content' }, roles: FAMILY_ROLES, icon: Layers },
    ],
  },
  // 3. Examinations (separate)
  {
    id: 'assessments',
    labelKey: 'navGroup.assessments',
    items: [
      {
        id: 'fam-exams',
        labelKey: 'nav.examinations',
        labelEn: 'Exams & Marks',
        labelHi: 'परीक्षा व अंक',
        route: '/',
        roles: FAMILY_ROLES,
        icon: Award,
        children: [
          { id: 'fam-exams-results', labelEn: 'Exam Results', labelHi: 'परीक्षा परिणाम', route: '/', search: { view: 'exams' }, roles: FAMILY_ROLES, icon: Award },
          { id: 'fam-exams-grading', labelEn: 'Grading System', labelHi: 'ग्रेडिंग प्रणाली', route: '/', search: { view: 'grading' }, roles: FAMILY_ROLES, icon: GraduationCap },
          { id: 'fam-exams-admit', labelEn: 'Admit Card', labelHi: 'प्रवेश पत्र', route: '/', search: { view: 'admit-card' }, roles: FAMILY_ROLES, icon: IdCard },
        ],
      },
      {
        id: 'examinations',
        labelKey: 'nav.examinations',
        route: '/examinations',
        roles: TEACHER_ONLY_ROLES,
        icon: ClipboardCheck,
        children: [
          { id: 'exm-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/examinations', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'examinations' },
          { id: 'exm-config', labelEn: 'Exam Config', labelHi: 'परीक्षा कॉन्फ़िग', route: '/examinations', search: { view: 'config' }, icon: SlidersHorizontal, moduleId: 'examinations', roles: TEACHER_ONLY_ROLES },
          { id: 'exm-timetable', labelEn: 'Timetable', labelHi: 'समय-सारणी', route: '/examinations', search: { view: 'timetable' }, icon: Calendar, moduleId: 'examinations' },
          { id: 'exm-marks', labelEn: 'Marks Entry', labelHi: 'अंक प्रविष्टि', route: '/examinations', search: { view: 'marks' }, icon: ListChecks, moduleId: 'examinations', roles: STAFF_EDIT_ROLES },
          { id: 'exm-grading', labelEn: 'Grading', labelHi: 'ग्रेडिंग', route: '/examinations', search: { view: 'grading' }, icon: Award, moduleId: 'examinations', roles: TEACHER_ONLY_ROLES },
          { id: 'exm-report-cards', labelEn: 'Report Cards', labelHi: 'रिपोर्ट कार्ड', route: '/examinations', search: { view: 'report-cards' }, icon: ClipboardList, moduleId: 'report-cards' },
          { id: 'exm-analytics', labelEn: 'Analytics', labelHi: 'परिणाम विश्लेषण', route: '/examinations', search: { view: 'analytics' }, icon: BarChart3, moduleId: 'examinations', roles: STAFF_EDIT_ROLES },
          { id: 'exm-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/examinations', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'examinations', roles: TEACHER_ONLY_ROLES },
        ],
      },
    ],
  },
  // 4. Staff, HR & Payroll (separate)
  {
    id: 'staffPayroll',
    labelKey: 'navGroup.staffPayroll',
    items: [
      {
        id: 'teachers',
        labelKey: 'nav.teachers',
        labelEn: 'Staff',
        labelHi: 'स्टाफ',
        route: '/teachers',
        icon: Users,
        children: [
          { id: 'stf-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/teachers', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'teachers' },
          { id: 'stf-directory', labelEn: 'Staff Directory', labelHi: 'स्टाफ सूची', route: '/teachers', icon: UserPlus, moduleId: 'teachers' },
          { id: 'stf-departments', labelEn: 'Departments', labelHi: 'विभाग', route: '/teachers', search: { view: 'departments' }, icon: Building2, moduleId: 'teachers' },
          { id: 'stf-subjects', labelEn: 'Subject Specializations', labelHi: 'विषय विशेषज्ञता', route: '/teachers', search: { view: 'subjects' }, icon: BookOpen, moduleId: 'teachers' },
          { id: 'stf-roles', labelEn: 'Role Access', labelHi: 'भूमिकाएँ', route: '/teachers', search: { view: 'roles' }, icon: Shield, moduleId: 'teachers', roles: ADMIN_ONLY_ROLES },
        ],
      },
      {
        id: 'hr',
        labelKey: 'nav.teachers',
        labelEn: 'HR & Attendance',
        labelHi: 'HR व उपस्थिति',
        route: '/teachers',
        icon: UserCheck,
        children: [
          { id: 'hr-masters', labelEn: 'HR Masters & Geofence', labelHi: 'HR मास्टर्स व जियोफ़ेंस', route: '/teachers', search: { view: 'masters' }, icon: SlidersHorizontal, moduleId: 'teachers', roles: PRINCIPAL_ONLY_ROLES },
          { id: 'hr-attendance', labelEn: 'Staff Attendance & Punch', labelHi: 'स्टाफ उपस्थिति व पंच', route: '/teachers', search: { view: 'attendance' }, icon: UserCheck, moduleId: 'teachers', roles: ADMIN_EXEC_ROLES },
          { id: 'hr-bulk-updates', labelEn: 'Bulk Updates', labelHi: 'थोक अपडेट', route: '/teachers', search: { view: 'bulk-updates' }, icon: ListChecks, moduleId: 'teachers', roles: PRINCIPAL_ONLY_ROLES },
          { id: 'hr-leave', labelEn: 'Staff Leave', labelHi: 'स्टाफ अवकाश', route: '/leave', icon: CalendarOff, moduleId: 'leave', roles: ADMIN_EXEC_ROLES },
          { id: 'hr-reports', labelEn: 'HR Reports', labelHi: 'HR रिपोर्ट', route: '/teachers', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'teachers', roles: ADMIN_EXEC_ROLES },
        ],
      },
      {
        id: 'payroll',
        labelKey: 'nav.payroll',
        labelEn: 'Payroll',
        labelHi: 'पेरोल',
        route: '/payroll',
        icon: Banknote,
        children: [
          { id: 'pay-runs', labelEn: 'Runs & Payslips', labelHi: 'वेतन रन व पेस्लिप', route: '/payroll', search: { view: 'runs' }, icon: Banknote, moduleId: 'payroll', roles: ADMIN_EXEC_ROLES },
          { id: 'pay-heads', labelEn: 'Salary Heads', labelHi: 'वेतन मद', route: '/payroll', search: { view: 'heads' }, icon: ListPlus, moduleId: 'payroll', roles: ADMIN_EXEC_ROLES },
          { id: 'pay-structures', labelEn: 'Salary Structures', labelHi: 'वेतन संरचना', route: '/payroll', search: { view: 'structures' }, icon: Layers, moduleId: 'payroll', roles: ADMIN_EXEC_ROLES },
          { id: 'pay-loans', labelEn: 'Loans & Advances', labelHi: 'ऋण व अग्रिम', route: '/payroll', search: { view: 'loans' }, icon: Wallet, moduleId: 'payroll', roles: ADMIN_EXEC_ROLES },
          { id: 'pay-monthly', labelEn: 'Monthly Amounts', labelHi: 'मासिक राशि', route: '/payroll', search: { view: 'monthly' }, icon: SlidersHorizontal, moduleId: 'payroll', roles: ADMIN_EXEC_ROLES },
          { id: 'pay-statutory', labelEn: 'Statutory & Tax', labelHi: 'वैधानिक व कर', route: '/payroll', search: { view: 'statutory' }, icon: Scale, moduleId: 'payroll', roles: ADMIN_EXEC_ROLES },
          { id: 'pay-reports', labelEn: 'Reports', labelHi: 'रिपोर्ट', route: '/payroll', search: { view: 'reports' }, icon: FileSpreadsheet, moduleId: 'payroll', roles: ADMIN_EXEC_ROLES },
        ],
      },
    ],
  },
  // 5. Fees & Accounting (separate)
  {
    id: 'feesAccounting',
    labelKey: 'navGroup.feesAccounting',
    items: [
      {
        id: 'fam-fees',
        labelKey: 'nav.finance',
        labelEn: 'Fees & Payments',
        labelHi: 'फीस व भुगतान',
        route: '/',
        roles: FAMILY_ROLES,
        icon: Wallet,
        children: [
          { id: 'fam-fees-history', labelEn: 'Fee History', labelHi: 'शुल्क इतिहास', route: '/', search: { view: 'fee-history' }, roles: FAMILY_ROLES, icon: Receipt },
          { id: 'fam-fees-pay', labelEn: 'Pay Fees', labelHi: 'शुल्क भुगतान', route: '/', search: { view: 'pay-fees' }, roles: FAMILY_ROLES, icon: Banknote },
        ],
      },
      {
        id: 'finance',
        labelKey: 'nav.finance',
        route: '/finance',
        icon: Wallet,
        children: [
          { id: 'fee-overview', labelEn: 'Overview', labelHi: 'अवलोकन', route: '/finance', search: { view: 'overview' }, icon: LayoutGrid, moduleId: 'finance' },
          { id: 'fee-structure', labelEn: 'Fee Structure', labelHi: 'शुल्क संरचना', route: '/finance', search: { view: 'structure' }, icon: Layers, moduleId: 'finance', roles: ADMIN_EXEC_ROLES },
          { id: 'fee-collection', labelEn: 'Fee Collection', labelHi: 'शुल्क संग्रह', route: '/finance', search: { view: 'collection' }, icon: Receipt, moduleId: 'finance', roles: ADMIN_EXEC_ROLES },
          { id: 'fee-invoices', labelEn: 'All Invoices', labelHi: 'सभी बिल', route: '/finance', search: { view: 'invoices' }, icon: ClipboardList, moduleId: 'finance', roles: ADMIN_EXEC_ROLES },
          { id: 'fee-history', labelEn: 'Payment History', labelHi: 'भुगतान इतिहास', route: '/finance', search: { view: 'history' }, icon: History, moduleId: 'finance', roles: ADMIN_EXEC_ROLES },
          { id: 'fee-refunds', labelEn: 'Refunds', labelHi: 'रिफ़ंड', route: '/finance', search: { view: 'refunds' }, icon: RotateCcw, moduleId: 'finance', roles: PRINCIPAL_ONLY_ROLES },
          { id: 'fee-receipt-design', labelEn: 'Receipt Design', labelHi: 'रसीद डिज़ाइन', route: '/finance', search: { view: 'receipt-design' }, icon: ScrollText, moduleId: 'finance', roles: ADMIN_EXEC_ROLES },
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
          { id: 'acc-accounts', labelEn: 'Accounts', labelHi: 'खाता सूची', route: '/accounting', search: { view: 'accounts' }, icon: Layers, moduleId: 'accounting', roles: PRINCIPAL_ONLY_ROLES },
          { id: 'acc-periods', labelEn: 'Fiscal Periods', labelHi: 'वित्तीय अवधि', route: '/accounting', search: { view: 'periods' }, icon: CalendarDays, moduleId: 'accounting', roles: PRINCIPAL_ONLY_ROLES },
          { id: 'acc-statements', labelEn: 'Statements', labelHi: 'विवरण', route: '/accounting', search: { view: 'statements' }, icon: FileSpreadsheet, moduleId: 'accounting' },
        ],
      },
    ],
  },
  // 6. Reports (standalone single group)
  {
    id: 'reportsGroup',
    labelKey: 'nav.reports',
    items: [
      {
        id: 'reports',
        labelKey: 'nav.reports',
        route: '/reports',
        icon: FileSpreadsheet,
        children: [
          { id: 'rep-attendance', labelEn: 'Attendance Reports', labelHi: 'उपस्थिति रिपोर्ट', route: '/reports', search: { view: 'attendance-reports' }, icon: CalendarCheck, moduleId: 'reports', roles: ALL_INSTITUTIONAL_REPORTS_ROLES },
          { id: 'rep-exams', labelEn: 'Examination Reports', labelHi: 'परीक्षा रिपोर्ट', route: '/reports', search: { view: 'exam-reports' }, icon: ClipboardCheck, moduleId: 'reports', roles: PRINCIPAL_ONLY_ROLES },
          { id: 'rep-udise', labelEn: 'UDISE+', labelHi: 'UDISE+', route: '/reports', search: { view: 'udise' }, icon: Building2, moduleId: 'reports' },
          { id: 'rep-cbse', labelEn: 'CBSE', labelHi: 'CBSE', route: '/reports', search: { view: 'cbse' }, icon: Shield, moduleId: 'reports' },
          { id: 'rep-mpbse', labelEn: 'MP Board', labelHi: 'MP बोर्ड', route: '/reports', search: { view: 'mpbse' }, icon: School, moduleId: 'reports' },
          { id: 'rep-rte', labelEn: 'RTE & TC', labelHi: 'RTE व TC', route: '/reports', search: { view: 'rte' }, icon: Scale, moduleId: 'reports' },
          { id: 'rep-filings', labelEn: 'Filing Log', labelHi: 'फाइलिंग लॉग', route: '/reports', search: { view: 'filings' }, icon: ClipboardList, moduleId: 'reports' },
          { id: 'rep-masters', labelEn: 'Masters', labelHi: 'मास्टर्स', route: '/reports', search: { view: 'masters' }, icon: Settings, moduleId: 'reports', roles: ADMIN_EXEC_ROLES },
        ],
      },
    ],
  },
  // 7. School Profile, Settings & Help/Support together
  {
    id: 'support',
    labelKey: 'navGroup.governance',
    items: [
      { id: 'school-profile', labelKey: 'nav.schoolProfile', route: '/school-profile', icon: School },
      { id: 'tasks', labelKey: 'nav.tasks', labelEn: 'Tasks & Approvals', labelHi: 'कार्य व स्वीकृति', route: '/tasks', icon: ListChecks },
      { id: 'modules', labelKey: 'nav.modules', route: '/modules', icon: SlidersHorizontal },
      { id: 'license', labelKey: 'nav.license', route: '/license', icon: Key },
      { id: 'security', labelKey: 'nav.security', labelEn: 'Executive Control', labelHi: 'एग्ज़ीक्यूटिव नियंत्रण', route: '/security', roles: EXEC_CONTROL_ROLES, icon: Shield },
      { id: 'audit', labelKey: 'nav.audit', route: '/audit', icon: ScrollText },
      { id: 'settings', labelKey: 'nav.settings', route: '/settings', icon: Settings },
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
  const { sidebarExpanded, currentUser, activeMembership, memberships, responsibilities, teacherModules, executiveAccess } = useGlobalStore();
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
  const isDemo = effectiveRoles.includes(ROLES.DEMO);
  const needsModuleSettings = !isDemo && moduleScopeId !== 'platform';
  const moduleSettingsQuery = useSchoolModuleSettings(moduleScopeId);
  const teacherTasksState = useTeacherTasks();
  const moduleAccessKnown = !needsModuleSettings || moduleSettingsQuery.isSuccess;
  const disabledModules = isDemo ? [] : (moduleSettingsQuery.data?.disabled ?? []);
  const resolvedTeacherTasks = teacherTasksState.isError ? {} : teacherTasksState.tasks;

  const isTeacherOnlyRole =
    !isDemo &&
    effectiveRoles.includes(ROLES.TEACHER) &&
    !effectiveRoles.includes(ROLES.SCHOOL_ADMIN) &&
    !effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) &&
    !effectiveRoles.includes(ROLES.PRINCIPAL) &&
    !effectiveRoles.includes(ROLES.PLATFORM_ADMIN) &&
    !effectiveRoles.includes(ROLES.PLATFORM_EXECUTIVE);

  const isSubItemAllowed = (sub: NavSubItem) =>
    isWorkspaceTargetAllowed(
      sub.route,
      {
        effectiveRoles,
        responsibilities,
        disabledModules,
        teacherModules,
        executiveAccess,
        teacherTasks: resolvedTeacherTasks,
        moduleAccessKnown,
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
        // For teacher-only users, delegated finance/admissions tasks render strictly in
        // the compact Branch Tasks section so narrow grants never leak sibling sub-items.
        if (isTeacherOnlyRole && (item.id === 'finance' || item.id === 'admissions')) {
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
            executiveAccess,
            teacherTasks: resolvedTeacherTasks,
            moduleAccessKnown,
          })
        ) {
          return null;
        }
        return item;
      })
      .filter((x): x is NavItem => x !== null),
  })).filter((group) => group.items.length > 0);

  const branchTaskItems = React.useMemo(() => {
    if (!isTeacherOnlyRole || !teacherTasksState.isKnown || !moduleAccessKnown) return [];
    return teacherTasksState.taskKeys
      .map((key) => TEACHER_TASK_CATALOG[key])
      .filter((meta) => meta && !disabledModules.includes(TEACHER_TASK_MODULE_ID[meta.key]));
  }, [isTeacherOnlyRole, teacherTasksState.isKnown, teacherTasksState.taskKeys, moduleAccessKnown, disabledModules]);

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

  const isParentOnly =
    effectiveRoles.includes(ROLES.PARENT) &&
    !effectiveRoles.includes(ROLES.STUDENT) &&
    !effectiveRoles.includes(ROLES.SCHOOL_ADMIN) &&
    !effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) &&
    !effectiveRoles.includes(ROLES.TEACHER);

  const isTeacherOnly =
    effectiveRoles.includes(ROLES.TEACHER) &&
    !effectiveRoles.includes(ROLES.SCHOOL_ADMIN) &&
    !effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) &&
    !effectiveRoles.includes(ROLES.PRINCIPAL) &&
    !effectiveRoles.includes(ROLES.PLATFORM_ADMIN) &&
    !effectiveRoles.includes(ROLES.PLATFORM_EXECUTIVE) &&
    !effectiveRoles.includes(ROLES.DEMO);

  const getSubLabel = React.useCallback(
    (sub: NavSubItem) => {
      if (isParentOnly) {
        if (sub.id === 'att-family') return isHindi ? 'उपस्थिति' : 'Attendance';
        if (sub.id === 'tt-my') return isHindi ? 'समय-सारणी' : 'Timetable';
      }
      if (isTeacherOnly) {
        if (sub.id === 'stu-overview') return isHindi ? 'मेरी कक्षा अवलोकन' : 'Overview';
        if (sub.id === 'stu-profile') return isHindi ? 'मेरे छात्र' : 'My Students';
        if (sub.id === 'acad-classes') return isHindi ? 'मेरा अकादमिक' : 'My Academics';
        if (sub.id === 'att-students') return isHindi ? 'कक्षा रजिस्टर' : 'Class Register';
        if (sub.id === 'att-student-leave') return isHindi ? 'छात्र अवकाश' : 'Student Leaves';
        if (sub.id === 'att-teacher-self') return isHindi ? 'मेरी उपस्थिति' : 'My Attendance';
        if (sub.id === 'tt-my') return isHindi ? 'मेरी समय-सारणी' : 'My Timetable';
      }
      return isHindi ? sub.labelHi : sub.labelEn;
    },
    [isHindi, isParentOnly, isTeacherOnly]
  );

  const getNavLabel = React.useCallback(
    (item: NavItem) => {
      if (isTeacherOnly) {
        if (item.id === 'students') return isHindi ? 'मेरे छात्र' : 'My Students';
        if (item.id === 'timetable') return isHindi ? 'मेरी समय-सारणी' : 'My Timetable';
        if (item.id === 'attendance') return isHindi ? 'उपस्थिति' : 'Attendance';
      }
      return item.labelEn || item.labelHi
        ? isHindi
          ? item.labelHi || item.labelEn || t(item.labelKey)
          : item.labelEn || t(item.labelKey)
        : item.id === 'teachers'
        ? isHindi
          ? 'स्टाफ'
          : 'Staff'
        : item.id === 'finance'
        ? isHindi
          ? 'शुल्क'
          : 'Fees'
        : t(item.labelKey);
    },
    [isHindi, isTeacherOnly, t]
  );

  const navSignature = React.useMemo(
    () =>
      [
        lang,
        displayName,
        roleLabel,
        branchTaskItems.map((meta) => `${meta.key}:${isHindi ? meta.labelHi : meta.labelEn}`).join(','),
        visibleGroups
          .map((g) =>
            g.items
              .map(
                (item) =>
                  `${item.id}:${getNavLabel(item)}:${(item.children ?? [])
                    .map((c) => getSubLabel(c))
                    .join(',')}`
              )
              .join('|')
          )
          .join(';'),
      ].join('#'),
    [lang, displayName, roleLabel, branchTaskItems, visibleGroups, getNavLabel, getSubLabel]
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
      const singleLabel = getSubLabel(single);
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
            <div className="mt-1 mb-1.5 ml-1 p-1 rounded-[4px] border border-slate-200 bg-slate-50 flex flex-col gap-0.5">
              {item.children.map((sub) => {
                const SubIcon = sub.icon;
                const active = isSubItemActive(sub);
                return (
                  <Link
                    key={sub.id}
                    to={sub.route as never}
                    search={(sub.search ?? {}) as never}
                    className={cn(
                      'flex items-center gap-2 h-8 px-[6px] rounded-[3px] border text-[13.5px] whitespace-nowrap truncate transition-colors',
                      active
                        ? 'bg-white border-slate-300 text-slate-950 font-bold shadow-2xs'
                        : 'border-transparent text-slate-700 hover:bg-white hover:border-slate-200 hover:text-slate-950 font-medium'
                    )}
                  >
                    <SubIcon className={cn('h-[18px] w-[18px] shrink-0', active ? 'text-slate-900' : 'text-slate-500')} />
                    <span className="truncate">{getSubLabel(sub)}</span>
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
      className="flex flex-col h-full bg-white border-r border-slate-300 transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] relative z-40 shrink-0 select-none overflow-hidden shadow-xs"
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
                  ? getSubLabel(item.children[0])
                  : getNavLabel(item)}
              </span>
              {item.children && item.children.length > 1 && (
                <span className="ml-1.5 h-3.5 w-3.5 shrink-0" />
              )}
            </div>
            {item.children && item.children.length > 1 && item.children.map((sub) => (
              <div key={`m-${sub.id}`} className="flex items-center pl-[22px] pr-[18px] whitespace-nowrap">
                <span className="h-[18px] w-[18px] shrink-0" />
                <span className="ml-2 text-[13.5px] font-bold">{getSubLabel(sub)}</span>
              </div>
            ))}
          </React.Fragment>
        ))}
        {branchTaskItems.map((meta) => (
          <div key={`m-task-${meta.key}`} className="flex items-center px-[14px] whitespace-nowrap">
            <span className="h-[18px] w-[18px] shrink-0" />
            <span className="ml-2 text-[13.5px] font-bold">{isHindi ? meta.labelHi : meta.labelEn}</span>
          </div>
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

        {branchTaskItems.length > 0 && (
          <div>
            <div className="h-[1px] bg-slate-300 my-1.5 -mx-[8px]" />
            {sidebarExpanded && (
              <div className="px-[6px] pt-0.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 select-none truncate">
                {isHindi ? 'शाखा कार्य' : 'Branch Tasks'}
              </div>
            )}
            <div className="flex flex-col gap-0.5">
              {branchTaskItems.map((meta) => {
                const TaskIcon = TEACHER_TASK_ICONS[meta.key];
                const taskLabel = isHindi ? meta.labelHi : meta.labelEn;
                const isTaskActive = meta.view
                  ? location.pathname === meta.route && currentView === meta.view
                  : location.pathname === meta.route;
                return (
                  <Link
                    key={meta.key}
                    to={meta.route as never}
                    search={(meta.view ? { view: meta.view } : {}) as never}
                    title={!sidebarExpanded ? taskLabel : undefined}
                    className={cn(
                      'flex items-center w-full h-8 px-[6px] justify-start rounded-[4px] border outline-none overflow-hidden transition-colors duration-200',
                      isTaskActive
                        ? 'bg-white border-slate-300 text-slate-950 font-bold shadow-2xs'
                        : 'border-transparent text-slate-700 hover:bg-slate-50 hover:border-slate-200 hover:text-slate-950 font-medium'
                    )}
                  >
                    <TaskIcon
                      className={cn(
                        'shrink-0 h-[18px] w-[18px] transition-colors duration-200',
                        isTaskActive ? 'text-slate-900' : 'text-slate-600'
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
                      {taskLabel}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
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
