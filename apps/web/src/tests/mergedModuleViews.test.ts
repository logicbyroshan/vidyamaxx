import { expect, it } from 'vitest';
import { canAccessRouteForRoles, ROLES } from '@vidyafloww/constants';
import { isMergedModulePath, mergedModuleForView, MERGED_MODULE_VIEWS } from '../lib/mergedModuleViews';

it('maps consolidated views to their existing role and module permission paths', () => {
  for (const [legacy, target] of Object.entries(MERGED_MODULE_VIEWS)) {
    expect(isMergedModulePath(legacy)).toBe(true);
    expect(mergedModuleForView(target.route, target.view)).toBe(legacy);
  }
  expect(mergedModuleForView('/students', 'payroll')).toBeUndefined();
  expect(mergedModuleForView('/attendance', 'students')).toBeUndefined();
});

it('keeps report card access distinct from the examination workspace', () => {
  const path = mergedModuleForView('/examinations', 'report-cards')!;
  expect(canAccessRouteForRoles(path, [ROLES.SCHOOL_EXECUTIVE], [])).toBe(true);
  expect(canAccessRouteForRoles(path, [ROLES.TEACHER], [])).toBe(false);
  expect(canAccessRouteForRoles('/examinations', [ROLES.TEACHER], [])).toBe(true);
});
