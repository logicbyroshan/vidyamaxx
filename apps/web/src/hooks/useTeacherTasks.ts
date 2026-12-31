import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { useGlobalStore } from '../stores/globalStore';

export const TEACHER_TASK_KEYS = [
  'fees.collection',
  'fees.history',
  'admissions.enquiries',
  'academics.calendar',
  'timetable.substitutions',
] as const;

export type TeacherTaskKey = (typeof TEACHER_TASK_KEYS)[number];
export type TeacherTaskAction = 'view' | 'create' | 'edit';
export type TeacherTaskGrantMap = Partial<Record<TeacherTaskKey, TeacherTaskAction[]>>;

export interface TeacherTaskMeta {
  key: TeacherTaskKey;
  labelEn: string;
  labelHi: string;
  route: string;
  view?: string;
  allowedActions: TeacherTaskAction[];
}

export const TEACHER_TASK_CATALOG: Record<TeacherTaskKey, TeacherTaskMeta> = {
  'fees.collection': {
    key: 'fees.collection',
    labelEn: 'Fee Collection',
    labelHi: 'शुल्क संग्रह',
    route: '/finance',
    view: 'collection',
    allowedActions: ['view', 'create'],
  },
  'fees.history': {
    key: 'fees.history',
    labelEn: 'Fee History',
    labelHi: 'शुल्क इतिहास',
    route: '/finance',
    view: 'history',
    allowedActions: ['view'],
  },
  'admissions.enquiries': {
    key: 'admissions.enquiries',
    labelEn: 'Admission Enquiries',
    labelHi: 'प्रवेश पूछताछ',
    route: '/admissions',
    view: 'enquiries',
    allowedActions: ['view', 'create', 'edit'],
  },
  'academics.calendar': {
    key: 'academics.calendar',
    labelEn: 'Academic Calendar',
    labelHi: 'शैक्षणिक कैलेंडर',
    route: '/calendar',
    allowedActions: ['view', 'create', 'edit'],
  },
  'timetable.substitutions': {
    key: 'timetable.substitutions',
    labelEn: 'Timetable Substitutions',
    labelHi: 'समय-सारणी प्रतिस्थापन',
    route: '/timetable',
    view: 'grid',
    allowedActions: ['view', 'create', 'edit'],
  },
};

export interface TeacherTasksApiResponse {
  tasks: TeacherTaskGrantMap;
  available: TeacherTaskGrantMap;
}

const VALID_ACTIONS = new Set<TeacherTaskAction>(['view', 'create', 'edit']);

/**
 * Strictly sanitize a server-returned task map, failing closed on any unknown key,
 * unsupported action, or missing `view` prerequisite.
 */
export function sanitizeTeacherTaskMap(raw: unknown): TeacherTaskGrantMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const clean: TeacherTaskGrantMap = {};
  for (const key of TEACHER_TASK_KEYS) {
    const rawActions = (raw as Record<string, unknown>)[key];
    if (!Array.isArray(rawActions)) continue;
    const allowed = new Set(TEACHER_TASK_CATALOG[key].allowedActions);
    const filtered = rawActions.filter(
      (a): a is TeacherTaskAction =>
        typeof a === 'string' && VALID_ACTIONS.has(a as TeacherTaskAction) && allowed.has(a as TeacherTaskAction),
    );
    if (!filtered.includes('view')) continue;
    clean[key] = Array.from(new Set(filtered));
  }
  return clean;
}

export function hasTeacherTask(
  tasks: TeacherTaskGrantMap | null | undefined,
  key: TeacherTaskKey,
  action: TeacherTaskAction = 'view',
): boolean {
  if (!tasks || typeof tasks !== 'object') return false;
  const actions = tasks[key];
  if (!Array.isArray(actions) || !actions.includes('view')) return false;
  return actions.includes(action);
}

export function getTeacherTaskKeysForRoute(
  cleanRoute: string,
  view?: string | null,
): TeacherTaskKey[] {
  if (cleanRoute === '/finance') {
    if (view === 'history') return ['fees.history'];
    if (view === 'collection') return ['fees.collection'];
    if (!view) return ['fees.collection', 'fees.history'];
    return [];
  }
  if (cleanRoute === '/admissions' && view === 'enquiries') {
    return ['admissions.enquiries'];
  }
  if (cleanRoute === '/enquiries') {
    return ['admissions.enquiries'];
  }
  if (cleanRoute === '/calendar' && !view) {
    return ['academics.calendar'];
  }
  if (cleanRoute === '/timetable' && (view === 'grid' || view === 'substitutions' || !view)) {
    return ['timetable.substitutions'];
  }
  return [];
}

/**
 * Fetches branch-bound operational tasks for the active user/school/branch.
 * Always fails closed to `{}` while loading, errored, or without an active branch.
 */
export function useTeacherTasks() {
  const activeMembership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const activeBranchId = useGlobalStore((s) => s.activeBranchId);
  const currentUser = useGlobalStore((s) => s.currentUser);
  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const schoolId = activeMembership?.school_id ?? null;
  const branchId = activeBranchId ?? null;
  const userId = currentUser?.id ?? null;
  const shouldFetch = Boolean(
    schoolId &&
      branchId &&
      effectiveRoles.some(
        (r) => r === ROLES.TEACHER || r === ROLES.PRINCIPAL || r === ROLES.SCHOOL_EXECUTIVE,
      ),
  );

  const query = useQuery<TeacherTasksApiResponse>({
    queryKey: ['permissions', 'delegation-tasks', schoolId, branchId, userId, activeMembership?.id],
    enabled: shouldFetch,
    staleTime: 30_000,
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<{ tasks?: unknown; available?: unknown }>(
        '/api/v1/permissions/delegation/tasks/',
        { signal },
      );
      return {
        tasks: sanitizeTeacherTaskMap(res.data?.tasks),
        available: sanitizeTeacherTaskMap(res.data?.available),
      };
    },
  });

  const isSuccess = query.isSuccess && !query.isError;
  const tasks: TeacherTaskGrantMap = shouldFetch && isSuccess ? (query.data?.tasks ?? {}) : {};
  const available: TeacherTaskGrantMap = shouldFetch && isSuccess ? (query.data?.available ?? {}) : {};

  return {
    tasks,
    available,
    taskKeys: Object.keys(tasks) as TeacherTaskKey[],
    isLoading: shouldFetch ? query.isLoading : false,
    isError: shouldFetch ? query.isError : false,
    isKnown: shouldFetch ? isSuccess : true,
    refetch: query.refetch,
  };
}
