import { expect, it } from 'vitest';
import { portalRedirect } from '../layouts/portalRouting';

const api = 'https://api.vidyafloww.com/api/v1';
const main = 'https://vidyafloww.com';

it.each([
  ['SUPER_ADMIN', 'admin'], ['SUPER_EXECUTIVE', 'admin'],
  ['SCHOOL_ADMIN', 'school'], ['SCHOOL_EXECUTIVE', 'school'],
  ['STAFF', 'staff'], ['STUDENT', 'portal'], ['PARENT', 'portal'],
])('routes %s without forwarding session data', (role, host) => {
  const origin = 'https://' + host + '.vidyafloww.com';
  expect(portalRedirect(api, main, false, role)).toBe(origin + '/');
  expect(portalRedirect(api, origin, false, role)).toBeNull();
  expect(portalRedirect(api, origin, true)).toBe(main + '/login');
});

it('keeps local builds isolated and rejects unknown roles', () => {
  expect(portalRedirect(undefined, main, false, 'STAFF')).toBeNull();
  expect(portalRedirect(api, main + '.invalid', false, 'STAFF')).toBeNull();
  expect(portalRedirect(api, main, false, 'UNKNOWN')).toBe(main + '/login');
  expect(portalRedirect(api, main, true)).toBeNull();
});
