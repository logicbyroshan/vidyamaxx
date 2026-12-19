import { normalizeUserType, ROLE_TIERS, type UserTier } from '@vidyafloww/constants';

const main = 'https://vidyafloww.com';
const portals: Record<UserTier, string> = {
  platform: 'https://admin.vidyafloww.com',
  school: 'https://school.vidyafloww.com',
  staff: 'https://staff.vidyafloww.com',
  end_user: 'https://portal.vidyafloww.com',
};

// Only switch origins when all portals use the same host-only API session.
export function portalRedirect(
  apiUrl: string | undefined,
  origin: string,
  login: boolean,
  userType?: string | null,
) {
  if (apiUrl?.replace(/\/$/, '') !== 'https://api.vidyafloww.com/api/v1') return null;
  if (origin !== main && !Object.values(portals).includes(origin)) return null;
  if (login) return origin === main ? null : main + '/login';
  const role = normalizeUserType(userType);
  if (!role) return main + '/login';
  const target = portals[ROLE_TIERS[role]];
  return target === origin ? null : target + '/';
}
