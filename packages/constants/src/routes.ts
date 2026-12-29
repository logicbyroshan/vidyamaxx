/**
 * @vidyafloww/constants — Application Routes
 *
 * Centralized route definitions matching active TanStack Router routes in apps/web.
 */

export const ROUTES = {
  // Auth
  LOGIN: '/login',
  LOGOUT: '/login',

  // Dashboard
  HOME: '/',
  DASHBOARD: '/dashboard',

  // Core Management
  STUDENTS: '/students',
  STUDENT_DETAIL: (id: string) => `/students?student=${id}`,
  ATTENDANCE: '/attendance',
  TIMETABLE: '/timetable',
  CALENDAR: '/calendar',
  TEACHERS: '/teachers',
  STAFF: '/teachers',

  // Academics
  ACADEMICS: '/academics',
  TEACHING: '/teaching',
  HOMEWORK: '/homework',

  // Operations & Governance
  OPERATIONS: '/operations',
  CELEBRATIONS: '/celebrations',
  PTM: '/ptm',
  LOST_FOUND: '/lost-found',
  ACHIEVEMENTS: '/achievements',
  CANTEEN: '/canteen',
  STATISTICS: '/statistics',
  COMPLAINTS: '/complaints',
  SURVEYS: '/surveys',
  REPORTS: '/reports',
  LICENSE: '/license',
  SETTINGS: '/settings',
  SECURITY: '/security',
  AUDIT: '/audit',
  SHORTCUTS: '/shortcuts',
} as const;

export type Route = (typeof ROUTES)[keyof typeof ROUTES];
