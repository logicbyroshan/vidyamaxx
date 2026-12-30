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

it('keeps report card and enquiries access distinct from their parent workspaces', () => {
  const reportCardsPath = mergedModuleForView('/examinations', 'report-cards')!;
  expect(reportCardsPath).toBe('/report-cards');
  expect(canAccessRouteForRoles(reportCardsPath, [ROLES.SCHOOL_EXECUTIVE], [])).toBe(false);
  expect(canAccessRouteForRoles(reportCardsPath, [ROLES.PRINCIPAL], [])).toBe(false);
  expect(canAccessRouteForRoles(reportCardsPath, [ROLES.TEACHER], [])).toBe(true);
  expect(canAccessRouteForRoles('/examinations', [ROLES.TEACHER], [])).toBe(true);

  const enquiriesPath = mergedModuleForView('/admissions', 'enquiries')!;
  expect(enquiriesPath).toBe('/enquiries');
  expect(canAccessRouteForRoles(enquiriesPath, [ROLES.SCHOOL_EXECUTIVE], [])).toBe(true);
  expect(canAccessRouteForRoles(enquiriesPath, [ROLES.TEACHER], [])).toBe(false);
  expect(canAccessRouteForRoles(enquiriesPath, [ROLES.STUDENT], [])).toBe(false);
});
