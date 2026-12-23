import { expect, it } from 'vitest';
import { moduleHosts, portalRedirect } from '../layouts/portalRouting';
import { canAccessRoute } from '@vidyafloww/constants';

const api = 'https://api.vidyafloww.com/api/v1';
const main = 'https://vidyafloww.com';

it.each([...moduleHosts])('limits %s to authorized workspaces', (path, host) => {
  const school = 'https://school.vidyafloww.com';
  expect(portalRedirect(api, school, false, 'SCHOOL_ADMIN', path)).toBe(host + path);
  expect(portalRedirect(api, host, false, 'SCHOOL_ADMIN', path)).toBeNull();
  expect(portalRedirect(api, host, false, 'SCHOOL_ADMIN', '/students')).toBe(school + '/students');
  expect(portalRedirect(api, host, false, 'PARENT', path)).toBe(
    ['/forms', '/messages'].includes(path) ? null : 'https://portal.vidyafloww.com/',
  );
  expect(portalRedirect(api, host, true)).toBe(main + '/login');
  expect(canAccessRoute(path, 'SCHOOL_ADMIN')).toBe(!['/library', '/hostel'].includes(path));
  expect(canAccessRoute(path, 'STAFF')).toBe(['/leave', '/tasks', '/examinations', '/online-exams', '/communication'].includes(path));
  expect(canAccessRoute(path, 'STUDENT')).toBe(['/forms', '/messages', '/online-exams'].includes(path));
  expect(canAccessRoute(path, 'PARENT')).toBe(['/forms', '/messages'].includes(path));
  expect(canAccessRoute(path, 'SUPER_ADMIN')).toBe(false);
});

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
