import { normalizeUserType, ROLE_TIERS, type UserTier } from '@vidyafloww/constants';

const main = 'https://vidyafloww.com';
export const moduleHosts = new Map([
  ['/online-exams', 'https://online-exams.vidyafloww.com'],
  ['/forms', 'https://forms.vidyafloww.com'],
  ['/messages', 'https://messages.vidyafloww.com'],
  ['/purchasing', 'https://purchasing.vidyafloww.com'],
  ['/accounting', 'https://accounting.vidyafloww.com'],
  ['/scheduler', 'https://scheduler.vidyafloww.com'],
  ['/alumni', 'https://alumni.vidyafloww.com'],
  ['/id-cards', 'https://id-cards.vidyafloww.com'],
  ['/report-cards', 'https://report-cards.vidyafloww.com'],
  ['/leave', 'https://leave.vidyafloww.com'],
  ['/tasks', 'https://tasks.vidyafloww.com'],
  ['/payroll', 'https://payroll.vidyafloww.com'],
  ['/admissions', 'https://admissions.vidyafloww.com'],
  ['/enquiries', 'https://enquiries.vidyafloww.com'],
  ['/finance', 'https://pay.vidyafloww.com'],
  ['/examinations', 'https://exams.vidyafloww.com'],
  ['/communication', 'https://comms.vidyafloww.com'],
  ['/library', 'https://elibrary.vidyafloww.com'],
  ['/transport', 'https://transport.vidyafloww.com'],
  ['/hostel', 'https://hostel.vidyafloww.com'],
  ['/certificates', 'https://certificates.vidyafloww.com'],
  ['/integrations', 'https://integrations.vidyafloww.com'],
]);
const portals: Record<UserTier, string> = {
  platform: 'https://admin.vidyafloww.com',
  school: 'https://school.vidyafloww.com',
  teacher: 'https://staff.vidyafloww.com',
  end_user: 'https://portal.vidyafloww.com',
};

// Only switch origins when all portals use the same host-only API session.
export function portalRedirect(
  apiUrl: string | undefined,
  origin: string,
  login: boolean,
  userType?: string | null,
  pathname = '/',
) {
  if (apiUrl?.replace(/\/$/, '') !== 'https://api.vidyafloww.com/api/v1') return null;
  const modulePath = [...moduleHosts].find(([, host]) => host === origin)?.[0];
  if (!modulePath && origin !== main && !Object.values(portals).includes(origin)) return null;
  if (login) return origin === main ? null : main + '/login';
  const role = normalizeUserType(userType);
  if (!role) return main + '/login';
  const tier = ROLE_TIERS[role];
  const target = portals[tier];
  const familyModule = (path: string) =>
    path === '/forms' || path === '/messages' || (path === '/online-exams' && role === 'STUDENT');
  if (tier === 'school' || tier === 'teacher' ||
      (tier === 'end_user' && familyModule(pathname === '/' ? modulePath ?? '' : pathname))) {
    if (modulePath && pathname === '/') return origin + modulePath;
    const host = moduleHosts.get(pathname);
    if (host) return host === origin ? null : host + pathname;
  }
  if (target === origin) return null;
  const safePath = /^\/[a-z]+$/.test(pathname) && !moduleHosts.has(pathname);
  return target + (modulePath && safePath ? pathname : '/');
}
