import { normalizeUserType, ROLE_TIERS, type UserTier } from '@vidyafloww/constants';

const DEFAULT_PORTAL_DOMAIN = 'vidyafloww.com';
const main = `https://${DEFAULT_PORTAL_DOMAIN}`;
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

export interface PortalRoutingConfig {
  apiOrigin?: string;
  mainPortalUrl?: string;
  portalDomain?: string;
}

function getViteEnv(): Record<string, string | undefined> {
  return (import.meta as unknown as { env?: Record<string, string | undefined> })?.env ?? {};
}

function normalizeHostDomain(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  return cleaned || undefined;
}

function rewritePortalOrigin(url: string, domain: string): string {
  if (domain === DEFAULT_PORTAL_DOMAIN) return url;
  return url.replace(`.${DEFAULT_PORTAL_DOMAIN}`, `.${domain}`);
}

export function preservePortalView(destination: string, pathname: string, search: string): string {
  const view = new URLSearchParams(search).get('view');
  if (!view || !/^[a-z][a-z0-9-]*$/.test(view)) return destination;

  const target = new URL(destination);
  if (target.pathname !== pathname || pathname === '/login') return destination;

  target.searchParams.set('view', view);
  return target.toString();
}

// Only switch origins when all portals use the same host-only API session.
export function portalRedirect(
  apiUrl: string | undefined,
  origin: string,
  login: boolean,
  userType?: string | null,
  pathname = '/',
  config?: PortalRoutingConfig,
) {
  const env = getViteEnv();
  const configuredMainUrl = (config?.mainPortalUrl || env.VITE_MAIN_PORTAL_URL)?.trim().replace(/\/+$/, '');
  const portalDomain =
    normalizeHostDomain(config?.portalDomain || env.VITE_PORTAL_DOMAIN) ||
    normalizeHostDomain(configuredMainUrl) ||
    DEFAULT_PORTAL_DOMAIN;
  const mainOrigin = configuredMainUrl || (portalDomain === DEFAULT_PORTAL_DOMAIN ? main : `https://${portalDomain}`);
  const expectedApiBase = (config?.apiOrigin || env.VITE_PORTAL_API_URL || `https://api.${portalDomain}/api/v1`)
    .trim()
    .replace(/\/+$/, '');
  const normalizedApiUrl = apiUrl?.replace(/\/+$/, '');
  const apiMatches =
    Boolean(normalizedApiUrl) &&
    (normalizedApiUrl === expectedApiBase ||
      (!expectedApiBase.endsWith('/api/v1') && normalizedApiUrl === `${expectedApiBase}/api/v1`));
  if (!apiMatches) return null;

  const activeModuleHosts =
    portalDomain === DEFAULT_PORTAL_DOMAIN
      ? moduleHosts
      : new Map([...moduleHosts].map(([path, host]) => [path, rewritePortalOrigin(host, portalDomain)]));
  const activePortals: Record<UserTier, string> =
    portalDomain === DEFAULT_PORTAL_DOMAIN
      ? portals
      : {
          platform: rewritePortalOrigin(portals.platform, portalDomain),
          school: rewritePortalOrigin(portals.school, portalDomain),
          teacher: rewritePortalOrigin(portals.teacher, portalDomain),
          end_user: rewritePortalOrigin(portals.end_user, portalDomain),
        };

  const modulePath = [...activeModuleHosts].find(([, host]) => host === origin)?.[0];
  if (!modulePath && origin !== mainOrigin && !Object.values(activePortals).includes(origin)) return null;
  if (login) return origin === mainOrigin ? null : mainOrigin + '/login';
  const role = normalizeUserType(userType);
  if (!role) return mainOrigin + '/login';
  if (role === 'DEMO') return null;
  const tier = ROLE_TIERS[role];
  const target = activePortals[tier];
  const familyModule = (path: string) =>
    path === '/forms' || path === '/messages' || (path === '/online-exams' && role === 'STUDENT');
  if (tier === 'school' || tier === 'teacher' ||
      (tier === 'end_user' && familyModule(pathname === '/' ? modulePath ?? '' : pathname))) {
    if (modulePath && pathname === '/') return origin + modulePath;
    const host = activeModuleHosts.get(pathname);
    if (host) return host === origin ? null : host + pathname;
  }
  if (target === origin) return null;
  const staticPath = /^\/[a-z]+(?:-[a-z]+)*$/.test(pathname);
  const profilePath = /^\/(?:students|teachers)\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(pathname);
  const safePath = (staticPath || profilePath) && !activeModuleHosts.has(pathname);
  return target + (modulePath && safePath ? pathname : '/');
}
