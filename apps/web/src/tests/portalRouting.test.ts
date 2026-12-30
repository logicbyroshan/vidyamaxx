import { expect, it } from 'vitest';
import { moduleHosts, portalRedirect, preservePortalView } from '../layouts/portalRouting';
import { canAccessRoute } from '@vidyafloww/constants';

const api = 'https://api.vidyafloww.com/api/v1';
const main = 'https://vidyafloww.com';

it.each([...moduleHosts])('limits %s to authorized workspaces', (path, host) => {
  const school = 'https://school.vidyafloww.com';
  expect(portalRedirect(api, school, false, 'SCHOOL_ADMIN', path)).toBe(host + path);
  expect(portalRedirect(api, host, false, 'SCHOOL_ADMIN', path)).toBeNull();
  expect(portalRedirect(api, host, false, 'SCHOOL_ADMIN', '/students')).toBe(school + '/students');
  expect(portalRedirect(api, host, false, 'PARENT', path)).toBe(
    'https://portal.vidyafloww.com/',
  );
  expect(portalRedirect(api, host, true)).toBe(main + '/login');
  expect(canAccessRoute(path, 'PRINCIPAL')).toBe(!['/examinations', '/report-cards'].includes(path));
  expect(canAccessRoute(path, 'SCHOOL_EXECUTIVE')).toBe(!['/examinations', '/report-cards', '/scheduler'].includes(path));
  expect(canAccessRoute(path, 'SCHOOL_ADMIN')).toBe(false);
  expect(canAccessRoute(path, 'TEACHER')).toBe(['/leave', '/examinations', '/report-cards'].includes(path));
  expect(canAccessRoute(path, 'STUDENT')).toBe(false);
  expect(canAccessRoute(path, 'PARENT')).toBe(false);
  expect(canAccessRoute(path, 'PLATFORM_ADMIN')).toBe(false);
});

it.each([
  ['PLATFORM_ADMIN', 'admin'], ['PLATFORM_EXECUTIVE', 'admin'],
  ['SCHOOL_ADMIN', 'school'], ['SCHOOL_EXECUTIVE', 'school'],
  ['TEACHER', 'staff'], ['STUDENT', 'portal'], ['PARENT', 'portal'],
])('routes %s without forwarding session data', (role, host) => {
  const origin = 'https://' + host + '.vidyafloww.com';
  expect(portalRedirect(api, main, false, role)).toBe(origin + '/');
  expect(portalRedirect(api, origin, false, role)).toBeNull();
  expect(portalRedirect(api, origin, true)).toBe(main + '/login');
});

it('keeps local builds isolated and rejects unknown roles', () => {
  expect(portalRedirect(undefined, main, false, 'TEACHER')).toBeNull();
  expect(portalRedirect(api, main + '.invalid', false, 'TEACHER')).toBeNull();
  expect(portalRedirect(api, main, false, 'UNKNOWN')).toBe(main + '/login');
  expect(portalRedirect(api, main, true)).toBeNull();
});

it('preserves the selected subview when entering a module host and drops unrelated parameters', () => {
  const destination = portalRedirect(api, 'https://school.vidyafloww.com', false, 'SCHOOL_ADMIN', '/finance');
  expect(destination).toBe('https://pay.vidyafloww.com/finance');
  expect(preservePortalView(destination!, '/finance', '?view=collection&unexpected=example')).toBe(
    'https://pay.vidyafloww.com/finance?view=collection',
  );
  expect(preservePortalView(main + '/login', '/finance', '?view=collection')).toBe(main + '/login');
});

it('keeps a student or staff profile link when leaving a module host', () => {
  const profileId = '00000000-0000-4000-8000-000000000001';
  for (const directory of ['students', 'teachers']) {
    const path = `/${directory}/${profileId}`;
    expect(portalRedirect(api, 'https://pay.vidyafloww.com', false, 'SCHOOL_ADMIN', path)).toBe(
      `https://school.vidyafloww.com${path}`,
    );
  }
});
