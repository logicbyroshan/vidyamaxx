export const MERGED_MODULE_VIEWS = {
  '/id-cards': { route: '/students', view: 'id-cards' },
  '/enquiries': { route: '/admissions', view: 'enquiries' },
  '/leave': { route: '/attendance', view: 'staff-leave' },
  '/payroll': { route: '/teachers', view: 'payroll' },
  '/calendar': { route: '/timetable', view: 'calendar' },
  '/academics': { route: '/timetable', view: 'academics' },
  '/scheduler': { route: '/timetable', view: 'auto-build' },
  '/report-cards': { route: '/examinations', view: 'report-cards' },
} as const;

export type MergedModulePath = keyof typeof MERGED_MODULE_VIEWS;

export function isMergedModulePath(path: string): path is MergedModulePath {
  return Object.prototype.hasOwnProperty.call(MERGED_MODULE_VIEWS, path);
}

export function mergedModuleForView(path: string, view: string | null): MergedModulePath | undefined {
  return (Object.keys(MERGED_MODULE_VIEWS) as MergedModulePath[]).find((legacy) => {
    const target = MERGED_MODULE_VIEWS[legacy];
    return target.route === path && target.view === view;
  });
}
