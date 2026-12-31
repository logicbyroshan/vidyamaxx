import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  VFBadge,
  VFButton,
  VFCheckbox,
  VFDrawer,
  VFEmptyState,
  cn,
} from '@vidyafloww/ui';
import {
  AlertCircle,
  Ban,
  Check,
  ClipboardCheck,
  LayoutGrid,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiClient } from '@vidyafloww/api';
import {
  API_ENDPOINTS,
  TEACHER_ASSIGNABLE_MODULES,
} from '@vidyafloww/constants';
import {
  TEACHER_TASK_CATALOG,
  TEACHER_TASK_KEYS,
  sanitizeTeacherTaskMap,
  type TeacherTaskAction,
  type TeacherTaskGrantMap,
  type TeacherTaskKey,
} from '../../hooks/useTeacherTasks';
import { useTranslation } from '../../hooks/useTranslation';
import { showToast } from '../../layouts/ToastContainer';
import { useGlobalStore } from '../../stores/globalStore';

const TASK_ACTION_LABELS: Record<TeacherTaskAction, { en: string; hi: string }> = {
  view: { en: 'View', hi: 'देखें' },
  create: { en: 'Create', hi: 'बनाएँ' },
  edit: { en: 'Edit', hi: 'बदलें' },
};

function sortActions(actions: Iterable<TeacherTaskAction>): TeacherTaskAction[] {
  const order: TeacherTaskAction[] = ['view', 'create', 'edit'];
  const set = new Set(actions);
  return order.filter((a) => set.has(a));
}

function isTaskFullyAdministerable(
  current: TeacherTaskGrantMap,
  available: TeacherTaskGrantMap,
  key: TeacherTaskKey,
): boolean {
  const currentActions = current[key] ?? [];
  if (currentActions.length === 0) return true;
  const availSet = new Set(available[key] ?? []);
  return currentActions.every((a) => availSet.has(a));
}

interface BranchOperationalTasksSectionProps {
  membershipId: string;
  teacherName: string;
  onSaved?: () => void;
}

function BranchOperationalTasksSection({
  membershipId,
  teacherName,
  onSaved,
}: BranchOperationalTasksSectionProps) {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const queryClient = useQueryClient();
  const activeBranchId = useGlobalStore((s) => s.activeBranchId);

  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [serverTasks, setServerTasks] = React.useState<TeacherTaskGrantMap>({});
  const [availableTasks, setAvailableTasks] = React.useState<TeacherTaskGrantMap>({});
  const [draftTasks, setDraftTasks] = React.useState<TeacherTaskGrantMap>({});

  const resetState = React.useCallback(() => {
    setServerTasks({});
    setAvailableTasks({});
    setDraftTasks({});
  }, []);

  const loadTasks = React.useCallback(async () => {
    if (!membershipId || !activeBranchId) {
      resetState();
      setLoadError(false);
      setErrorMessage('');
      return;
    }
    setLoading(true);
    setLoadError(false);
    setErrorMessage('');
    resetState();
    try {
      const res = await apiClient.get<{ tasks?: unknown; available?: unknown }>(
        `/api/v1/permissions/delegation/tasks/${membershipId}/`,
      );
      const cleanTasks = sanitizeTeacherTaskMap(res.data?.tasks);
      const cleanAvailable = sanitizeTeacherTaskMap(res.data?.available);
      setServerTasks(cleanTasks);
      setAvailableTasks(cleanAvailable);
      setDraftTasks(cleanTasks);
    } catch (err: unknown) {
      resetState();
      setLoadError(true);
      const msg =
        (err as { response?: { data?: { message?: string; detail?: string } } })?.response?.data?.message ||
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        tr(
          'Unable to load branch operational tasks for this teacher.',
          'इस शिक्षक के लिए शाखा कार्य लोड नहीं हो सके।',
        );
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  }, [membershipId, activeBranchId, resetState]);

  React.useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const hasAnyAvailable = TEACHER_TASK_KEYS.some((k) => (availableTasks[k] ?? []).length > 0);
  const hasAnyRevokable = TEACHER_TASK_KEYS.some(
    (k) =>
      (draftTasks[k] ?? []).length > 0 &&
      (availableTasks[k] ?? []).length > 0 &&
      isTaskFullyAdministerable(serverTasks, availableTasks, k),
  );

  const toggleAction = (key: TeacherTaskKey, action: TeacherTaskAction) => {
    const availActions = availableTasks[key] ?? [];
    if (!availActions.includes(action)) return;
    if (!isTaskFullyAdministerable(serverTasks, availableTasks, key)) return;

    setDraftTasks((prev) => {
      const next: TeacherTaskGrantMap = { ...prev };
      const current = new Set<TeacherTaskAction>(prev[key] ?? []);
      if (current.has(action)) {
        if (action === 'view') {
          // Unchecking view auto-unchecks dependent actions (create/edit)
          delete next[key];
          return next;
        }
        current.delete(action);
      } else {
        current.add(action);
        // Checking create/edit auto-checks view prerequisite
        if ((action === 'create' || action === 'edit') && availActions.includes('view')) {
          current.add('view');
        }
      }
      if (!current.has('view') || current.size === 0) {
        delete next[key];
      } else {
        next[key] = sortActions(current);
      }
      return next;
    });
  };

  const handleRevokeAdministered = () => {
    setDraftTasks((prev) => {
      const next: TeacherTaskGrantMap = {};
      for (const key of TEACHER_TASK_KEYS) {
        const existingServer = serverTasks[key] ?? [];
        const existingDraft = prev[key] ?? [];
        if (existingServer.length > 0 && !isTaskFullyAdministerable(serverTasks, availableTasks, key)) {
          // Preserve out-of-authority grants untouched
          next[key] = [...existingServer];
        } else if (existingDraft.length > 0 && (availableTasks[key] ?? []).length === 0) {
          next[key] = [...existingDraft];
        }
      }
      return next;
    });
  };

  const handleSaveTasks = async () => {
    if (!activeBranchId || loadError || loading || !hasAnyAvailable) return;
    setSaving(true);
    try {
      const payload: TeacherTaskGrantMap = {};
      for (const key of TEACHER_TASK_KEYS) {
        if ((serverTasks[key] ?? []).length > 0 && !isTaskFullyAdministerable(serverTasks, availableTasks, key)) {
          // Always preserve existing grants outside the actor's authority untouched
          payload[key] = sortActions(serverTasks[key] ?? []);
          continue;
        }
        const availSet = new Set(availableTasks[key] ?? []);
        const selected = (draftTasks[key] ?? []).filter((a) => availSet.has(a));
        if (selected.includes('view') && selected.length > 0) {
          payload[key] = sortActions(selected);
        }
      }

      const res = await apiClient.put<{ tasks?: unknown; available?: unknown }>(
        `/api/v1/permissions/delegation/tasks/${membershipId}/`,
        { tasks: payload },
      );
      const cleanTasks = sanitizeTeacherTaskMap(res.data?.tasks);
      const cleanAvailable = sanitizeTeacherTaskMap(res.data?.available);
      setServerTasks(cleanTasks);
      setAvailableTasks(cleanAvailable);
      setDraftTasks(cleanTasks);
      await queryClient.invalidateQueries({ queryKey: ['permissions', 'delegation-tasks'] });
      showToast({
        title: tr('Branch Tasks Saved', 'शाखा कार्य सेव हुए'),
        description: `${teacherName} — ${tr('operational tasks updated.', 'शाखा कार्य अनुमतियाँ अपडेट हुईं।')}`,
        type: 'success',
      });
      onSaved?.();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string; detail?: string } } })?.response?.data?.message ||
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        tr('Could not update branch operational tasks.', 'शाखा कार्य अपडेट नहीं हो सके।');
      showToast({
        title: tr('Task Update Rejected', 'कार्य अपडेट अस्वीकृत'),
        description: msg,
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-[4px] border border-border bg-white overflow-hidden">
      <div className="px-4 py-2.5 bg-slate-50 border-b border-border flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-primary" />
          <h4 className="text-xs font-black uppercase tracking-wider text-foreground">
            {tr('Branch Operational Tasks', 'शाखा संचालन कार्य')}
          </h4>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {!loadError && hasAnyRevokable && (
            <button
              type="button"
              onClick={handleRevokeAdministered}
              className="inline-flex items-center gap-1 h-7 px-2 rounded-[4px] border border-rose-200 bg-rose-50 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <Ban className="h-3 w-3" />
              {tr('Revoke Administered Tasks', 'प्रशासित कार्य हटाएँ')}
            </button>
          )}
          <VFButton
            size="sm"
            variant="outline"
            className="h-7 px-2 rounded-[4px]"
            disabled={loading || !activeBranchId}
            leftIcon={<RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} />}
            onClick={() => void loadTasks()}
          >
            {tr('Refresh', 'रिफ़्रेश')}
          </VFButton>
          <VFButton
            size="sm"
            className="h-7 px-2.5 rounded-[4px] font-bold"
            disabled={!activeBranchId || loading || loadError || saving || !hasAnyAvailable}
            leftIcon={<Check className="h-3 w-3" />}
            onClick={() => void handleSaveTasks()}
          >
            {saving ? tr('Saving...', 'सेव हो रहा है...') : tr('Save Tasks', 'कार्य सेव करें')}
          </VFButton>
        </div>
      </div>

      <div className="p-3 space-y-2">
        {!activeBranchId ? (
          <p className="text-xs text-muted-foreground">
            {tr(
              'Select an active school branch to manage branch operational task grants.',
              'शाखा कार्य अनुमतियाँ प्रबंधित करने के लिए एक सक्रिय शाखा चुनें।',
            )}
          </p>
        ) : loading ? (
          <p className="text-xs text-muted-foreground">
            {tr('Loading branch operational tasks...', 'शाखा कार्य लोड हो रहे हैं...')}
          </p>
        ) : loadError ? (
          <div className="p-2.5 rounded-[4px] border border-destructive/40 bg-destructive/5 flex items-center justify-between gap-2 text-xs text-destructive">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <p>{errorMessage}</p>
            </div>
            <VFButton size="sm" variant="outline" className="h-7 rounded-[4px] shrink-0" onClick={() => void loadTasks()}>
              {tr('Retry', 'पुनः प्रयास')}
            </VFButton>
          </div>
        ) : (
          <div className="space-y-2">
            {!hasAnyAvailable && (
              <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-[4px] px-2.5 py-1.5">
                {tr(
                  'Your current role or scope cannot administer branch operational tasks.',
                  'आपकी वर्तमान भूमिका या दायरे में शाखा कार्य आवंटित करने का अधिकार नहीं है।',
                )}
              </p>
            )}
            {TEACHER_TASK_KEYS.map((key) => {
              const meta = TEACHER_TASK_CATALOG[key];
              const availActions = availableTasks[key] ?? [];
              const serverActions = serverTasks[key] ?? [];
              const draftActions = draftTasks[key] ?? [];
              const administerable = isTaskFullyAdministerable(serverTasks, availableTasks, key);
              const outOfAuthorityActions = serverActions.filter((a) => !availActions.includes(a));
              const hasOutOfAuthority = outOfAuthorityActions.length > 0;
              const visibleActions = hasOutOfAuthority
                ? sortActions([...availActions, ...serverActions])
                : availActions;

              return (
                <div
                  key={key}
                  className={cn(
                    'p-2.5 rounded-[4px] border flex flex-wrap items-center justify-between gap-2',
                    draftActions.length > 0
                      ? 'bg-orange-50/40 border-orange-200'
                      : 'bg-slate-50/50 border-border',
                  )}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-foreground">
                        {tr(meta.labelEn, meta.labelHi)}
                      </span>
                      {hasOutOfAuthority && (
                        <VFBadge variant="outline" className="rounded-[3px] text-[10px] text-amber-800 border-amber-300 bg-amber-50">
                          <Lock className="h-2.5 w-2.5 mr-1" />
                          {tr('Outside your authority (preserved)', 'आपके अधिकार से बाहर (सुरक्षित)')}
                        </VFBadge>
                      )}
                    </div>
                    <p className="text-[10px] font-mono text-muted-foreground">{key}</p>
                  </div>

                  {visibleActions.length === 0 ? (
                    <span className="text-[11px] text-muted-foreground">
                      {tr('Unavailable', 'उपलब्ध नहीं')}
                    </span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      {visibleActions.map((action) => {
                        const checked = draftActions.includes(action);
                        const locked = hasOutOfAuthority || !administerable || !availActions.includes(action);
                        return (
                          <VFCheckbox
                            key={action}
                            label={tr(TASK_ACTION_LABELS[action].en, TASK_ACTION_LABELS[action].hi)}
                            checked={checked}
                            disabled={locked}
                            onChange={() => toggleAction(key, action)}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface ClassSectionOption {
  id: string;
  name: string;
  code: string;
}

interface AssignableClassOption {
  id: string;
  name: string;
  code: string;
  can_assign_whole_class: boolean;
  sections: ClassSectionOption[];
}

interface DelegationTarget {
  membership_id: string;
  user_id: string;
  full_name: string;
  email: string;
  user_type: 'SCHOOL_EXECUTIVE' | 'TEACHER';
  is_school_executive?: boolean;
  class_scope: {
    restricted: boolean;
    grade_class_ids: string[];
    section_ids: string[];
  };
  teacher_modules: string[] | null;
}

interface AccessDelegationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  defaultFilter?: 'all' | 'SCHOOL_EXECUTIVE' | 'TEACHER';
  initialTargetEmail?: string;
  onSaved?: () => void;
}

export function AccessDelegationDrawer({
  isOpen,
  onClose,
  defaultFilter = 'all',
  initialTargetEmail,
  onSaved,
}: AccessDelegationDrawerProps) {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);

  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [actorRole, setActorRole] = React.useState<string>('');
  const [actorRestricted, setActorRestricted] = React.useState(true);
  const [targets, setTargets] = React.useState<DelegationTarget[]>([]);
  const [assignableClasses, setAssignableClasses] = React.useState<AssignableClassOption[]>([]);
  const [assignableTeacherModules, setAssignableTeacherModules] = React.useState<string[]>([]);
  const [roleFilter, setRoleFilter] = React.useState<'all' | 'SCHOOL_EXECUTIVE' | 'TEACHER'>(defaultFilter);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  // Draft state for selected target
  const [allClassesMode, setAllClassesMode] = React.useState(false);
  const [selectedGradeIds, setSelectedGradeIds] = React.useState<string[]>([]);
  const [selectedSectionIds, setSelectedSectionIds] = React.useState<string[]>([]);
  const [customModulesMode, setCustomModulesMode] = React.useState(false);
  const [selectedModules, setSelectedModules] = React.useState<string[]>([]);
  const [alsoSchoolExecutive, setAlsoSchoolExecutive] = React.useState(false);

  const resetDraft = React.useCallback(() => {
    setAllClassesMode(false);
    setSelectedGradeIds([]);
    setSelectedSectionIds([]);
    setCustomModulesMode(false);
    setSelectedModules([]);
    setAlsoSchoolExecutive(false);
  }, []);

  const isAdmin =
    actorRole === 'SCHOOL_ADMIN' ||
    actorRole === 'PLATFORM_ADMIN' ||
    actorRole === 'PRINCIPAL';

  const allowedModuleOptions = React.useMemo(() => {
    const allowedSet = new Set(assignableTeacherModules);
    return TEACHER_ASSIGNABLE_MODULES.filter((m) => allowedSet.has(m.id));
  }, [assignableTeacherModules]);

  const allowedModuleIds = React.useMemo(
    () => allowedModuleOptions.map((m) => m.id),
    [allowedModuleOptions],
  );

  const loadTargets = React.useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await apiClient.get<{
        actor_role: string;
        actor_restricted: boolean;
        targets: DelegationTarget[];
        assignable_classes: AssignableClassOption[];
        assignable_teacher_modules?: string[];
      }>(API_ENDPOINTS.PERMISSIONS.DELEGATION_TARGETS, {
        params: { page_size: 100 },
      });
      const data = res.data;
      const role = typeof data?.actor_role === 'string' ? data.actor_role : '';
      const rawTargets = Array.isArray(data?.targets) ? data.targets : [];
      const rawClasses = Array.isArray(data?.assignable_classes) ? data.assignable_classes : [];
      const rawModules = Array.isArray(data?.assignable_teacher_modules)
        ? data.assignable_teacher_modules.filter((m): m is string => typeof m === 'string')
        : [];
      const actorIsAdmin =
        role === 'SCHOOL_ADMIN' || role === 'PLATFORM_ADMIN' || role === 'PRINCIPAL';
      const normalizedTargets = rawTargets
        .filter((t) => actorIsAdmin || t.user_type === 'TEACHER')
        .map((t) => ({
          ...t,
          class_scope: t.class_scope
            ? {
                restricted: Boolean(t.class_scope.restricted),
                grade_class_ids: Array.isArray(t.class_scope.grade_class_ids)
                  ? t.class_scope.grade_class_ids
                  : [],
                section_ids: Array.isArray(t.class_scope.section_ids)
                  ? t.class_scope.section_ids
                  : [],
              }
            : { restricted: true, grade_class_ids: [], section_ids: [] },
          teacher_modules: Array.isArray(t.teacher_modules) ? t.teacher_modules : null,
        }));

      setActorRole(role);
      setActorRestricted(Boolean(data?.actor_restricted) || !actorIsAdmin);
      setTargets(normalizedTargets);
      setAssignableClasses(rawClasses);
      setAssignableTeacherModules(rawModules);

      setSelectedId((prev) => {
        if (initialTargetEmail) {
          const matchedByEmail = normalizedTargets.find(
            (r) => r.email && r.email.toLowerCase() === initialTargetEmail.toLowerCase(),
          );
          if (matchedByEmail) return matchedByEmail.membership_id;
        }
        if (prev && normalizedTargets.some((r) => r.membership_id === prev)) return prev;
        const preferred =
          defaultFilter !== 'all'
            ? normalizedTargets.find((r) => r.user_type === defaultFilter)
            : normalizedTargets[0];
        return preferred?.membership_id ?? normalizedTargets[0]?.membership_id ?? null;
      });
    } catch {
      // Fail closed: clear stale authority state so nothing can be edited or saved
      setLoadError(true);
      setActorRole('');
      setActorRestricted(true);
      setTargets([]);
      setAssignableClasses([]);
      setAssignableTeacherModules([]);
      setSelectedId(null);
      resetDraft();
      showToast({
        title: tr('Failed to load access settings', 'एक्सेस सेटिंग्स लोड नहीं हुईं'),
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [defaultFilter, initialTargetEmail, resetDraft]);

  React.useEffect(() => {
    if (isOpen) {
      setRoleFilter(defaultFilter);
      void loadTargets();
    } else {
      setSelectedId(null);
      resetDraft();
    }
  }, [isOpen, defaultFilter, loadTargets, resetDraft]);

  const selectedTarget = React.useMemo(
    () => targets.find((t) => t.membership_id === selectedId) ?? null,
    [targets, selectedId]
  );

  React.useEffect(() => {
    if (!selectedTarget) {
      resetDraft();
      return;
    }
    const isExecTarget =
      selectedTarget.user_type === 'SCHOOL_EXECUTIVE' || Boolean(selectedTarget.is_school_executive);
    setAlsoSchoolExecutive(isAdmin && Boolean(selectedTarget.is_school_executive));
    setAllClassesMode(isAdmin && !actorRestricted && isExecTarget && !selectedTarget.class_scope.restricted);
    setSelectedGradeIds([...(selectedTarget.class_scope.grade_class_ids || [])]);
    setSelectedSectionIds([...(selectedTarget.class_scope.section_ids || [])]);
    if (selectedTarget.teacher_modules !== null) {
      setCustomModulesMode(true);
      setSelectedModules([...selectedTarget.teacher_modules]);
    } else {
      setCustomModulesMode(false);
      setSelectedModules([...allowedModuleIds]);
    }
  }, [selectedTarget, isAdmin, actorRestricted, allowedModuleIds, resetDraft]);

  const filteredTargets = React.useMemo(() => {
    const scoped = isAdmin ? targets : targets.filter((t) => t.user_type === 'TEACHER');
    if (roleFilter === 'all') return scoped;
    return scoped.filter((t) => t.user_type === roleFilter);
  }, [targets, roleFilter, isAdmin]);

  const wholeClassIds = React.useMemo(
    () => new Set(assignableClasses.filter((gc) => gc.can_assign_whole_class).map((gc) => gc.id)),
    [assignableClasses],
  );
  const assignableSectionIds = React.useMemo(
    () => new Set(assignableClasses.flatMap((gc) => gc.sections.map((s) => s.id))),
    [assignableClasses],
  );
  const hasOutOfScopeAssignments = React.useMemo(() => {
    if (!selectedTarget || !actorRestricted) return false;
    const gOut = (selectedTarget.class_scope.grade_class_ids || []).some((id) => !wholeClassIds.has(id));
    const sOut = (selectedTarget.class_scope.section_ids || []).some((id) => !assignableSectionIds.has(id));
    return gOut || sOut;
  }, [selectedTarget, actorRestricted, wholeClassIds, assignableSectionIds]);

  const toggleGrade = (gradeId: string, sectionIdsOfGrade: string[]) => {
    if (!wholeClassIds.has(gradeId)) return;
    setSelectedGradeIds((prev) => {
      if (prev.includes(gradeId)) {
        return prev.filter((id) => id !== gradeId);
      }
      // Selecting whole grade supersedes individual sections in that grade
      setSelectedSectionIds((sPrev) => sPrev.filter((sid) => !sectionIdsOfGrade.includes(sid)));
      return [...prev, gradeId];
    });
  };

  const toggleSection = (sectionId: string, parentGradeId: string) => {
    if (selectedGradeIds.includes(parentGradeId)) return;
    if (!assignableSectionIds.has(sectionId)) return;
    setSelectedSectionIds((prev) =>
      prev.includes(sectionId) ? prev.filter((id) => id !== sectionId) : [...prev, sectionId]
    );
  };

  const toggleModule = (modId: string) => {
    if (!allowedModuleIds.includes(modId)) return;
    setSelectedModules((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId]
    );
  };

  const handleRevokeClasses = () => {
    setAllClassesMode(false);
    setSelectedGradeIds([]);
    setSelectedSectionIds([]);
  };

  const handleSave = async () => {
    if (!selectedTarget || loadError || loading || hasOutOfScopeAssignments) return;
    setSaving(true);
    try {
      const effectiveExec =
        isAdmin &&
        (selectedTarget.user_type === 'SCHOOL_EXECUTIVE' ||
          (selectedTarget.user_type === 'TEACHER' && alsoSchoolExecutive));
      const safeAllClasses = effectiveExec && !actorRestricted && allClassesMode;
      const safeGradeIds = safeAllClasses ? [] : selectedGradeIds.filter((id) => wholeClassIds.has(id));
      const safeSectionIds = safeAllClasses ? [] : selectedSectionIds.filter((id) => assignableSectionIds.has(id));
      const payload: Record<string, unknown> = {
        all_classes: safeAllClasses,
        grade_class_ids: safeGradeIds,
        section_ids: safeSectionIds,
      };
      if (selectedTarget.user_type === 'TEACHER') {
        payload.teacher_modules = customModulesMode
          ? selectedModules.filter((id) => allowedModuleIds.includes(id))
          : null;
        if (isAdmin) {
          payload.also_school_executive = alsoSchoolExecutive;
        }
      }

      await apiClient.put(
        API_ENDPOINTS.PERMISSIONS.DELEGATION_UPDATE(selectedTarget.membership_id),
        payload
      );

      showToast({
        title: tr('Access & Permissions Saved', 'एक्सेस एवं अनुमतियाँ सेव हुईं'),
        description: `${selectedTarget.full_name} — ${tr('updated successfully.', 'सफलतापूर्वक अपडेट किया गया।')}`,
        type: 'success',
      });
      await loadTargets();
      onSaved?.();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        tr('Could not update access permissions.', 'अनुमतियाँ अपडेट नहीं हो सकीं।');
      showToast({
        title: tr('Update Rejected', 'अपडेट अस्वीकृत'),
        description: msg,
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const scopeBadge = (t: DelegationTarget) => {
    if ((t.user_type === 'SCHOOL_EXECUTIVE' || t.is_school_executive) && !t.class_scope.restricted) {
      return (
        <VFBadge variant="success" className="rounded-[3px] text-[10px]">
          {tr('All Students', 'सभी छात्र')}
        </VFBadge>
      );
    }
    const gCnt = t.class_scope.grade_class_ids.length;
    const sCnt = t.class_scope.section_ids.length;
    if (gCnt === 0 && sCnt === 0) {
      return (
        <VFBadge variant="outline" className="rounded-[3px] text-[10px] text-muted-foreground">
          {tr('No Classes', 'कोई कक्षा नहीं')}
        </VFBadge>
      );
    }
    const parts = [];
    if (gCnt > 0) parts.push(`${gCnt} ${tr('Class', 'कक्षा')}${gCnt > 1 ? (isHindi ? '' : 'es') : ''}`);
    if (sCnt > 0) parts.push(`${sCnt} ${tr('Sec', 'सेक्शन')}`);
    return (
      <VFBadge variant="warning" className="rounded-[3px] text-[10px]">
        {parts.join(' · ')}
      </VFBadge>
    );
  };

  return (
    <VFDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={tr('Class Access & Teacher Modules', 'कक्षा एक्सेस एवं शिक्षक मॉड्यूल')}
      description={
        isAdmin
          ? tr(
              'Control which classes Executives and Teachers can view, and add/remove Teacher modules.',
              'एक्जीक्यूटिव व शिक्षकों के लिए कक्षा एक्सेस और शिक्षक मॉड्यूल नियंत्रित करें।'
            )
          : tr(
              'Assign Teachers only classes you can view, and add/remove Teacher modules.',
              'शिक्षकों को केवल आपकी दृश्य कक्षाएँ आवंटित करें और उनके मॉड्यूल जोड़ें/हटाएं।'
            )
      }
      className="max-w-4xl"
      footerActions={
        <div className="flex items-center justify-between w-full gap-2">
          <VFButton
            variant="outline"
            size="sm"
            className="rounded-[4px]"
            leftIcon={<RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />}
            disabled={loading}
            onClick={() => void loadTargets()}
          >
            {tr('Refresh', 'रिफ़्रेश')}
          </VFButton>
          <div className="flex items-center gap-2">
            <VFButton variant="outline" size="sm" className="rounded-[4px]" onClick={onClose}>
              {tr('Close', 'बंद करें')}
            </VFButton>
            <VFButton
              size="sm"
              className="rounded-[4px] font-bold"
              disabled={!selectedTarget || loadError || loading || saving || hasOutOfScopeAssignments}
              leftIcon={<Check className="h-3.5 w-3.5" />}
              onClick={() => void handleSave()}
            >
              {saving ? tr('Saving...', 'सेव हो रहा है...') : tr('Save Access', 'एक्सेस सेव करें')}
            </VFButton>
          </div>
        </div>
      }
    >
      <div className="space-y-2.5">
        {loadError && (
          <div className="p-3 rounded-[4px] border border-destructive/40 bg-destructive/5 flex items-center justify-between gap-2.5 text-xs text-destructive">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <p>
                {tr(
                  'Failed to verify delegation permissions. Editing is locked until access settings load successfully.',
                  'अनुमति सेटिंग्स सत्यापित नहीं हो सकीं। लोड होने तक संपादन बंद है।'
                )}
              </p>
            </div>
            <VFButton size="sm" variant="outline" className="h-7 rounded-[4px] shrink-0" onClick={() => void loadTargets()}>
              {tr('Retry', 'पुनः प्रयास')}
            </VFButton>
          </div>
        )}

        {!loadError && actorRestricted && (
          <div className="p-3 rounded-[4px] border border-amber-300 bg-amber-50 flex items-start gap-2.5 text-xs text-amber-900">
            <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <p>
              {tr(
                'Your Executive account is restricted to specific classes by the School Admin. You can only assign those same classes/sections to Teachers.',
                'आपका एक्जीक्यूटिव खाता स्कूल एडमिन द्वारा सीमित कक्षाओं तक प्रतिबंधित है। आप शिक्षकों को केवल वही कक्षाएँ दे सकते हैं।'
              )}
            </p>
          </div>
        )}

        {hasOutOfScopeAssignments && (
          <div className="p-3 rounded-[4px] border border-amber-300 bg-amber-50 flex items-start gap-2.5 text-xs text-amber-900">
            <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <p>
              {tr(
                'This account holds class/section assignments outside your delegated scope. Only a School Admin or Principal can modify this record.',
                'इस खाते के पास आपके दायरे से बाहर की कक्षा/सेक्शन अनुमतियाँ हैं। केवल स्कूल एडमिन या प्रिंसिपल इसमें बदलाव कर सकते हैं।'
              )}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-h-[420px]">
          {/* Left: Accounts List */}
          <div className="md:col-span-4 rounded-[4px] border border-border bg-slate-50/60 flex flex-col overflow-hidden">
            <div className="p-2.5 border-b border-border bg-white flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                {tr('Accounts', 'खाते')}
              </span>
              {isAdmin && (
                <div className="inline-flex h-7 items-center gap-0.5 rounded-[4px] border border-border bg-slate-100 p-0.5">
                  {(['all', 'SCHOOL_EXECUTIVE', 'TEACHER'] as const).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setRoleFilter(key)}
                      className={cn(
                        'h-6 px-2 rounded-[3px] text-[10px] font-bold cursor-pointer',
                        roleFilter === key ? 'bg-white text-foreground shadow-xs' : 'text-muted-foreground'
                      )}
                    >
                      {key === 'all'
                        ? tr('All', 'सभी')
                        : key === 'SCHOOL_EXECUTIVE'
                        ? tr('Exec', 'एक्जी')
                        : tr('Teacher', 'शिक्षक')}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar p-2 space-y-1.5">
              {loading && targets.length === 0 ? (
                <p className="text-xs text-muted-foreground p-4 text-center">
                  {tr('Loading accounts...', 'खाते लोड हो रहे हैं...')}
                </p>
              ) : filteredTargets.length === 0 ? (
                <VFEmptyState
                  compact
                  title={tr('No accounts found', 'कोई खाता नहीं मिला')}
                  description={tr('No active staff or executive memberships in this school.', 'इस स्कूल में कोई सक्रिय खाता नहीं।')}
                />
              ) : (
                filteredTargets.map((t) => {
                  const active = t.membership_id === selectedId;
                  return (
                    <button
                      key={t.membership_id}
                      type="button"
                      onClick={() => setSelectedId(t.membership_id)}
                      className={cn(
                        'w-full text-left p-2.5 rounded-[4px] border transition-colors cursor-pointer space-y-1.5',
                        active
                          ? 'bg-orange-50 border-orange-300 shadow-xs'
                          : 'bg-white border-border hover:bg-slate-50'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-black text-foreground truncate">{t.full_name}</p>
                        <VFBadge variant="outline" className="rounded-[3px] text-[9px] shrink-0">
                          {t.user_type === 'SCHOOL_EXECUTIVE'
                            ? tr('School Executive', 'स्कूल एक्जीक्यूटिव')
                            : t.is_school_executive
                            ? tr('Teacher + Exec', 'शिक्षक + एक्जी')
                            : tr('Teacher', 'शिक्षक')}
                        </VFBadge>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">{t.email}</p>
                      <div className="flex flex-wrap gap-1">
                        {scopeBadge(t)}
                        {t.user_type === 'TEACHER' && t.teacher_modules !== null && (
                          <VFBadge variant="secondary" className="rounded-[3px] text-[10px]">
                            {t.teacher_modules.length} {tr('Mod', 'मॉड्यूल')}
                          </VFBadge>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Class Scope + Teacher Modules */}
          <div className="md:col-span-8 space-y-4">
            {!selectedTarget ? (
              <VFEmptyState
                title={tr('Select an account', 'एक खाता चुनें')}
                description={tr('Pick an Executive or Teacher from the left to configure access.', 'एक्सेस सेट करने के लिए बाईं ओर से एक खाता चुनें।')}
              />
            ) : (
              <>
                {/* Combined Teacher + School Executive Access Toggle */}
                {selectedTarget.user_type === 'TEACHER' && isAdmin && (
                  <div className="rounded-[4px] border border-border bg-white p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-foreground">
                          {tr('School Executive Access (Optional)', 'स्कूल एक्जीक्यूटिव एक्सेस (वैकल्पिक)')}
                        </h4>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {tr(
                            'Mark this Teacher email as School Executive too so they unlock all School Executive modules alongside Teacher modules.',
                            'इस शिक्षक ईमेल को स्कूल एक्जीक्यूटिव भी चिह्नित करें ताकि उन्हें शिक्षक मॉड्यूल के साथ सभी स्कूल एक्जीक्यूटिव मॉड्यूल मिलें।'
                          )}
                        </p>
                      </div>
                      {alsoSchoolExecutive && (
                        <VFBadge variant="success" className="rounded-[3px] text-[10px] shrink-0">
                          {tr('Teacher + School Executive', 'शिक्षक + स्कूल एक्जीक्यूटिव')}
                        </VFBadge>
                      )}
                    </div>
                    <VFCheckbox
                      label={tr('Also grant School Executive role to this email', 'इस ईमेल को स्कूल एक्जीक्यूटिव भूमिका भी प्रदान करें')}
                      checked={alsoSchoolExecutive}
                      onChange={(e) => setAlsoSchoolExecutive(e.target.checked)}
                    />
                  </div>
                )}

                {/* Class / Section Scope Card */}
                <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-border flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-primary" />
                      <h4 className="text-xs font-black uppercase tracking-wider text-foreground">
                        {tr('Student Class & Section Access', 'छात्र कक्षा एवं सेक्शन एक्सेस')}
                      </h4>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {(selectedTarget.user_type === 'SCHOOL_EXECUTIVE' || alsoSchoolExecutive) && isAdmin && !actorRestricted ? (
                        <div className="inline-flex h-7 items-center gap-0.5 rounded-[4px] border border-border bg-white p-0.5">
                          <button
                            type="button"
                            onClick={() => setAllClassesMode(true)}
                            className={cn(
                              'h-6 px-2.5 rounded-[3px] text-[11px] font-bold cursor-pointer',
                              allClassesMode ? 'bg-primary text-white' : 'text-muted-foreground'
                            )}
                          >
                            {tr('All Students (Default)', 'सभी छात्र (डिफ़ॉल्ट)')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setAllClassesMode(false)}
                            className={cn(
                              'h-6 px-2.5 rounded-[3px] text-[11px] font-bold cursor-pointer',
                              !allClassesMode ? 'bg-primary text-white' : 'text-muted-foreground'
                            )}
                          >
                            {tr('Selected Classes', 'चयनित कक्षाएँ')}
                          </button>
                        </div>
                      ) : (
                        <VFBadge variant="outline" className="rounded-[3px] text-[10px]">
                          <Lock className="h-3 w-3 mr-1" />
                          {tr('Scoped Access Only', 'केवल सीमित एक्सेस')}
                        </VFBadge>
                      )}
                      {!hasOutOfScopeAssignments && (allClassesMode || selectedGradeIds.length > 0 || selectedSectionIds.length > 0) && (
                        <button
                          type="button"
                          onClick={handleRevokeClasses}
                          className="inline-flex items-center gap-1 h-7 px-2 rounded-[4px] border border-rose-200 bg-rose-50 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <Ban className="h-3 w-3" />
                          {tr('Revoke Classes', 'कक्षाएँ हटाएँ')}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-4">
                    {(selectedTarget.user_type === 'SCHOOL_EXECUTIVE' || alsoSchoolExecutive) && isAdmin && !actorRestricted && allClassesMode ? (
                      <p className="text-xs text-muted-foreground">
                        {tr(
                          'Can view all students across all classes in the school. Switch to "Selected Classes" above to restrict visibility.',
                          'स्कूल की सभी कक्षाओं के सभी छात्रों को देख सकते हैं। सीमित करने के लिए ऊपर "चयनित कक्षाएँ" चुनें।'
                        )}
                      </p>
                    ) : assignableClasses.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        {tr(
                          'No classes are currently available within your scope to assign.',
                          'आवंटन हेतु आपके दायरे में कोई कक्षा उपलब्ध नहीं है।'
                        )}
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {assignableClasses.map((gc) => {
                          const secIds = gc.sections.map((s) => s.id);
                          const gradeChecked = selectedGradeIds.includes(gc.id);
                          return (
                            <div
                              key={gc.id}
                              className="p-3 rounded-[4px] border border-border bg-slate-50/50 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="inline-flex items-center gap-2 min-w-0">
                                  <VFCheckbox
                                    label={`${gc.name} (${gc.code})`}
                                    checked={gradeChecked}
                                    disabled={!gc.can_assign_whole_class}
                                    onChange={() => toggleGrade(gc.id, secIds)}
                                  />
                                </div>
                                {gradeChecked && (
                                  <VFBadge variant="success" className="rounded-[3px] text-[10px]">
                                    {tr('All Sections', 'सभी सेक्शन')}
                                  </VFBadge>
                                )}
                              </div>
                              {gc.sections.length > 0 && (
                                <div className="flex flex-wrap gap-3 pl-6">
                                  {gc.sections.map((sec) => {
                                    const checked = gradeChecked || selectedSectionIds.includes(sec.id);
                                    return (
                                      <VFCheckbox
                                        key={sec.id}
                                        label={`${tr('Section', 'सेक्शन')} ${sec.name}`}
                                        checked={checked}
                                        disabled={gradeChecked}
                                        onChange={() => toggleSection(sec.id, gc.id)}
                                      />
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Teacher Module Assignment Card */}
                {selectedTarget.user_type === 'TEACHER' && (
                  <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-border flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <LayoutGrid className="h-4 w-4 text-primary" />
                        <h4 className="text-xs font-black uppercase tracking-wider text-foreground">
                          {tr('Teacher Modules (Add / Remove)', 'शिक्षक मॉड्यूल (जोड़ें / हटाएं)')}
                        </h4>
                      </div>
                      <div className="inline-flex h-7 items-center gap-0.5 rounded-[4px] border border-border bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setCustomModulesMode(false);
                            setSelectedModules([...allowedModuleIds]);
                          }}
                          className={cn(
                            'h-6 px-2.5 rounded-[3px] text-[11px] font-bold cursor-pointer',
                            !customModulesMode ? 'bg-primary text-white' : 'text-muted-foreground'
                          )}
                        >
                          {tr('Default All', 'डिफ़ॉल्ट सभी')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCustomModulesMode(true)}
                          className={cn(
                            'h-6 px-2.5 rounded-[3px] text-[11px] font-bold cursor-pointer',
                            customModulesMode ? 'bg-primary text-white' : 'text-muted-foreground'
                          )}
                        >
                          {tr('Custom', 'कस्टम')}
                        </button>
                      </div>
                    </div>

                    <div className="p-2.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <span>
                          {tr(
                            'Dashboard and Profile are always enabled for safety.',
                            'डैशबोर्ड और प्रोफ़ाइल हमेशा सक्रिय रहेंगे।'
                          )}
                        </span>
                        {customModulesMode && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedModules([...allowedModuleIds])}
                              className="font-bold text-primary hover:underline cursor-pointer"
                            >
                              {tr('Select All', 'सभी चुनें')}
                            </button>
                            <span>·</span>
                            <button
                              type="button"
                              onClick={() => setSelectedModules([])}
                              className="font-bold text-rose-700 hover:underline cursor-pointer"
                            >
                              {tr('Revoke All Modules', 'सभी मॉड्यूल हटाएँ')}
                            </button>
                          </div>
                        )}
                      </div>

                      {allowedModuleOptions.length === 0 ? (
                        <p className="text-xs text-muted-foreground py-2">
                          {tr('No teacher modules are currently assignable within your scope.', 'आपके दायरे में कोई शिक्षक मॉड्यूल आवंटित करने योग्य नहीं है।')}
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {allowedModuleOptions.map((mod) => {
                            const checked = !customModulesMode || selectedModules.includes(mod.id);
                            return (
                              <div
                                key={mod.id}
                                className={cn(
                                  'px-2.5 py-2 rounded-[4px] border flex items-center transition-colors',
                                  checked
                                    ? 'bg-orange-50/50 border-orange-200 text-foreground'
                                    : 'bg-white border-border text-muted-foreground'
                                )}
                              >
                                <VFCheckbox
                                  label={mod.label}
                                  checked={checked}
                                  disabled={!customModulesMode}
                                  onChange={() => toggleModule(mod.id)}
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Branch Operational Tasks Card (Teachers only) */}
                {selectedTarget.user_type === 'TEACHER' && (
                  <BranchOperationalTasksSection
                    membershipId={selectedTarget.membership_id}
                    teacherName={selectedTarget.full_name}
                    onSaved={onSaved}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </VFDrawer>
  );
}

interface TeacherAccessPanelProps {
  teacherEmail?: string;
  teacherName: string;
  onSaved?: () => void;
}

/**
 * Embedded per-teacher Access & Modules editor rendered directly inside the Teacher detail drawer.
 * Avoids stacked drawers and keeps access control tied to each individual teacher record.
 */
export function TeacherAccessPanel({
  teacherEmail,
  teacherName,
  onSaved,
}: TeacherAccessPanelProps) {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);

  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [actorRole, setActorRole] = React.useState<string>('');
  const [actorRestricted, setActorRestricted] = React.useState(true);
  const [target, setTarget] = React.useState<DelegationTarget | null>(null);
  const [assignableClasses, setAssignableClasses] = React.useState<AssignableClassOption[]>([]);
  const [assignableTeacherModules, setAssignableTeacherModules] = React.useState<string[]>([]);

  const [allClassesMode, setAllClassesMode] = React.useState(false);
  const [selectedGradeIds, setSelectedGradeIds] = React.useState<string[]>([]);
  const [selectedSectionIds, setSelectedSectionIds] = React.useState<string[]>([]);
  const [customModulesMode, setCustomModulesMode] = React.useState(false);
  const [selectedModules, setSelectedModules] = React.useState<string[]>([]);
  const [alsoSchoolExecutive, setAlsoSchoolExecutive] = React.useState(false);

  const resetPanelDraft = React.useCallback(() => {
    setTarget(null);
    setAllClassesMode(false);
    setSelectedGradeIds([]);
    setSelectedSectionIds([]);
    setCustomModulesMode(false);
    setSelectedModules([]);
    setAlsoSchoolExecutive(false);
  }, []);

  const isPanelAdmin =
    actorRole === 'SCHOOL_ADMIN' ||
    actorRole === 'PLATFORM_ADMIN' ||
    actorRole === 'PRINCIPAL';

  const panelModuleOptions = React.useMemo(() => {
    const allowedSet = new Set(assignableTeacherModules);
    return TEACHER_ASSIGNABLE_MODULES.filter((m) => allowedSet.has(m.id));
  }, [assignableTeacherModules]);

  const panelModuleIds = React.useMemo(
    () => panelModuleOptions.map((m) => m.id),
    [panelModuleOptions],
  );

  const panelWholeClassIds = React.useMemo(
    () => new Set(assignableClasses.filter((gc) => gc.can_assign_whole_class).map((gc) => gc.id)),
    [assignableClasses],
  );
  const panelAssignableSectionIds = React.useMemo(
    () => new Set(assignableClasses.flatMap((gc) => gc.sections.map((s) => s.id))),
    [assignableClasses],
  );
  const panelHasOutOfScope = React.useMemo(() => {
    if (!target || !actorRestricted) return false;
    const gOut = (target.class_scope.grade_class_ids || []).some((id) => !panelWholeClassIds.has(id));
    const sOut = (target.class_scope.section_ids || []).some((id) => !panelAssignableSectionIds.has(id));
    return gOut || sOut;
  }, [target, actorRestricted, panelWholeClassIds, panelAssignableSectionIds]);

  const loadForTeacher = React.useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    resetPanelDraft();
    try {
      const res = await apiClient.get<{
        actor_role?: string;
        actor_restricted: boolean;
        targets: DelegationTarget[];
        assignable_classes: AssignableClassOption[];
        assignable_teacher_modules?: string[];
      }>(API_ENDPOINTS.PERMISSIONS.DELEGATION_TARGETS, {
        params: { page_size: 100 },
      });
      const data = res.data;
      const role = typeof data?.actor_role === 'string' ? data.actor_role : '';
      const actorIsAdmin =
        role === 'SCHOOL_ADMIN' || role === 'PLATFORM_ADMIN' || role === 'PRINCIPAL';
      const rawModules = Array.isArray(data?.assignable_teacher_modules)
        ? data.assignable_teacher_modules.filter((m): m is string => typeof m === 'string')
        : [];
      const rows = (Array.isArray(data?.targets) ? data.targets : [])
        .filter((r) => actorIsAdmin || r.user_type === 'TEACHER')
        .map((r) => ({
          ...r,
          class_scope: r.class_scope
            ? {
                restricted: Boolean(r.class_scope.restricted),
                grade_class_ids: Array.isArray(r.class_scope.grade_class_ids)
                  ? r.class_scope.grade_class_ids
                  : [],
                section_ids: Array.isArray(r.class_scope.section_ids)
                  ? r.class_scope.section_ids
                  : [],
              }
            : { restricted: true, grade_class_ids: [], section_ids: [] },
          teacher_modules: Array.isArray(r.teacher_modules) ? r.teacher_modules : null,
        }));

      setActorRole(role);
      setActorRestricted(Boolean(data?.actor_restricted) || !actorIsAdmin);
      setAssignableClasses(Array.isArray(data?.assignable_classes) ? data.assignable_classes : []);
      setAssignableTeacherModules(rawModules);

      const emailNorm = (teacherEmail || '').trim().toLowerCase();
      const nameNorm = (teacherName || '').trim().toLowerCase();
      const matched =
        (emailNorm
          ? rows.find((r) => (r.email || '').trim().toLowerCase() === emailNorm)
          : undefined) ??
        (nameNorm
          ? rows.find((r) => (r.full_name || '').trim().toLowerCase() === nameNorm)
          : undefined) ??
        null;

      setTarget(matched);
      if (matched) {
        const isExecTarget =
          matched.user_type === 'SCHOOL_EXECUTIVE' || Boolean(matched.is_school_executive);
        const restrictedFlag = Boolean(data?.actor_restricted) || !actorIsAdmin;
        setAlsoSchoolExecutive(actorIsAdmin && Boolean(matched.is_school_executive));
        setAllClassesMode(actorIsAdmin && !restrictedFlag && isExecTarget && !matched.class_scope.restricted);
        setSelectedGradeIds([...(matched.class_scope.grade_class_ids || [])]);
        setSelectedSectionIds([...(matched.class_scope.section_ids || [])]);
        if (matched.teacher_modules !== null) {
          setCustomModulesMode(true);
          setSelectedModules([...matched.teacher_modules]);
        } else {
          setCustomModulesMode(false);
          setSelectedModules(TEACHER_ASSIGNABLE_MODULES.filter((m) => rawModules.includes(m.id)).map((m) => m.id));
        }
      }
    } catch {
      setLoadError(true);
      setActorRole('');
      setActorRestricted(true);
      setAssignableClasses([]);
      setAssignableTeacherModules([]);
      resetPanelDraft();
      showToast({
        title: tr('Failed to load access settings', 'एक्सेस सेटिंग्स लोड नहीं हुईं'),
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [teacherEmail, teacherName, resetPanelDraft]);

  React.useEffect(() => {
    void loadForTeacher();
  }, [loadForTeacher]);

  const toggleGrade = (gradeId: string, sectionIdsOfGrade: string[]) => {
    if (!panelWholeClassIds.has(gradeId)) return;
    setSelectedGradeIds((prev) => {
      if (prev.includes(gradeId)) return prev.filter((id) => id !== gradeId);
      setSelectedSectionIds((sPrev) => sPrev.filter((sid) => !sectionIdsOfGrade.includes(sid)));
      return [...prev, gradeId];
    });
  };

  const toggleSection = (sectionId: string, parentGradeId: string) => {
    if (selectedGradeIds.includes(parentGradeId)) return;
    if (!panelAssignableSectionIds.has(sectionId)) return;
    setSelectedSectionIds((prev) =>
      prev.includes(sectionId) ? prev.filter((id) => id !== sectionId) : [...prev, sectionId],
    );
  };

  const toggleModule = (modId: string) => {
    if (!panelModuleIds.includes(modId)) return;
    setSelectedModules((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId],
    );
  };

  const handleSave = async () => {
    if (!target || loadError || loading || panelHasOutOfScope) return;
    setSaving(true);
    try {
      const effectiveExec =
        isPanelAdmin &&
        (target.user_type === 'SCHOOL_EXECUTIVE' ||
          (target.user_type === 'TEACHER' && alsoSchoolExecutive));
      const safeAllClasses = effectiveExec && !actorRestricted && allClassesMode;
      const payload: Record<string, unknown> = {
        all_classes: safeAllClasses,
        grade_class_ids: safeAllClasses ? [] : selectedGradeIds.filter((id) => panelWholeClassIds.has(id)),
        section_ids: safeAllClasses ? [] : selectedSectionIds.filter((id) => panelAssignableSectionIds.has(id)),
      };
      if (target.user_type === 'TEACHER') {
        payload.teacher_modules = customModulesMode
          ? selectedModules.filter((id) => panelModuleIds.includes(id))
          : null;
        if (isPanelAdmin) {
          payload.also_school_executive = alsoSchoolExecutive;
        }
      }

      await apiClient.put(API_ENDPOINTS.PERMISSIONS.DELEGATION_UPDATE(target.membership_id), payload);
      showToast({
        title: tr('Access & Modules Saved', 'एक्सेस एवं मॉड्यूल सेव हुए'),
        description: `${target.full_name} — ${tr('updated successfully.', 'सफलतापूर्वक अपडेट किया गया।')}`,
        type: 'success',
      });
      await loadForTeacher();
      onSaved?.();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        tr('Could not update access permissions.', 'अनुमतियाँ अपडेट नहीं हो सकीं।');
      showToast({
        title: tr('Update Rejected', 'अपडेट अस्वीकृत'),
        description: msg,
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading && !target) {
    return (
      <div className="p-3 text-center text-xs text-muted-foreground">
        {tr('Loading access & module permissions...', 'एक्सेस एवं मॉड्यूल अनुमतियाँ लोड हो रही हैं...')}
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="p-3">
        <VFEmptyState
          compact
          icon={<AlertCircle className="h-5 w-5 text-destructive" />}
          title={tr('Unable to verify permissions', 'अनुमतियाँ सत्यापित नहीं हो सकीं')}
          description={tr(
            'Editing is locked until delegation settings load from the server.',
            'सर्वर से अनुमति सेटिंग्स लोड होने तक संपादन बंद है।',
          )}
          primaryAction={{ label: tr('Retry', 'पुनः प्रयास'), onClick: () => void loadForTeacher() }}
        />
      </div>
    );
  }

  if (!target) {
    return (
      <div className="p-3">
        <VFEmptyState
          title={tr('No linked login account found', 'कोई लिंक किया गया लॉगिन खाता नहीं मिला')}
          description={tr(
            `No active school membership matches "${teacherEmail || teacherName}". Ensure this faculty member has an active portal login account.`,
            `"${teacherEmail || teacherName}" से मेल खाने वाला कोई सक्रिय लॉगिन खाता नहीं मिला।`,
          )}
        />
      </div>
    );
  }

  return (
    <div className="p-4 space-y-4 animate-fade-in">
      {actorRestricted && (
        <div className="p-3 rounded-[4px] border border-amber-300 bg-amber-50 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          <p>
            {tr(
              'Your Executive account is restricted to specific classes by the School Admin. You can only assign those same classes/sections.',
              'आपका एक्जीक्यूटिव खाता स्कूल एडमिन द्वारा सीमित कक्षाओं तक प्रतिबंधित है। आप केवल वही कक्षाएँ दे सकते हैं।',
            )}
          </p>
        </div>
      )}

      {panelHasOutOfScope && (
        <div className="p-3 rounded-[4px] border border-amber-300 bg-amber-50 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          <p>
            {tr(
              'This account holds class/section assignments outside your delegated scope. Only a School Admin or Principal can modify this record.',
              'इस खाते के पास आपके दायरे से बाहर की कक्षा/सेक्शन अनुमतियाँ हैं। केवल स्कूल एडमिन या प्रिंसिपल इसमें बदलाव कर सकते हैं।',
            )}
          </p>
        </div>
      )}

      {/* Header Row with Account Info & Save Action */}
      <div className="p-3.5 rounded-[4px] border border-border bg-white flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-xs sm:text-sm font-black text-foreground truncate">{target.full_name}</p>
            <VFBadge variant="outline" className="rounded-[3px] text-[10px]">
              {target.user_type === 'SCHOOL_EXECUTIVE'
                ? tr('School Executive', 'स्कूल एक्जीक्यूटिव')
                : alsoSchoolExecutive
                ? tr('Teacher + School Executive', 'शिक्षक + स्कूल एक्जीक्यूटिव')
                : tr('Teacher', 'शिक्षक')}
            </VFBadge>
          </div>
          <p className="text-[11px] text-muted-foreground truncate mt-0.5">{target.email}</p>
        </div>
        <div className="flex items-center gap-2">
          <VFButton
            size="sm"
            variant="outline"
            className="h-8 rounded-[4px]"
            disabled={loading}
            leftIcon={<RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />}
            onClick={() => void loadForTeacher()}
          >
            {tr('Refresh', 'रिफ़्रेश')}
          </VFButton>
          <VFButton
            size="sm"
            className="h-8 rounded-[4px] font-bold"
            disabled={saving || loading || loadError || panelHasOutOfScope}
            leftIcon={<Check className="h-3.5 w-3.5" />}
            onClick={() => void handleSave()}
          >
            {saving ? tr('Saving...', 'सेव हो रहा है...') : tr('Save Access', 'एक्सेस सेव करें')}
          </VFButton>
        </div>
      </div>

      {/* Combined Teacher + School Executive Role */}
      {target.user_type === 'TEACHER' && isPanelAdmin && (
        <div className="rounded-[4px] border border-border bg-white p-3.5 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider text-foreground">
                {tr('School Executive Access (Optional)', 'स्कूल एक्जीक्यूटिव एक्सेस (वैकल्पिक)')}
              </h4>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {tr(
                  'Grant this Teacher email all School Executive modules alongside their Teacher modules.',
                  'इस शिक्षक ईमेल को शिक्षक मॉड्यूल के साथ सभी स्कूल एक्जीक्यूटिव मॉड्यूल प्रदान करें।'
                )}
              </p>
            </div>
            {alsoSchoolExecutive && (
              <VFBadge variant="success" className="rounded-[3px] text-[10px] shrink-0">
                {tr('Combined Access', 'संयुक्त एक्सेस')}
              </VFBadge>
            )}
          </div>
          <VFCheckbox
            label={tr('Mark this Teacher email as School Executive too', 'इस शिक्षक ईमेल को स्कूल एक्जीक्यूटिव भी चिह्नित करें')}
            checked={alsoSchoolExecutive}
            onChange={(e) => setAlsoSchoolExecutive(e.target.checked)}
          />
        </div>
      )}

      {/* Student Class & Section Scope */}
      <div className="rounded-[4px] border border-border bg-white overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-border flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <h4 className="text-xs font-black uppercase tracking-wider text-foreground">
              {tr('Student Class & Section Access', 'छात्र कक्षा एवं सेक्शन एक्सेस')}
            </h4>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {(target.user_type === 'SCHOOL_EXECUTIVE' || alsoSchoolExecutive) && isPanelAdmin && !actorRestricted ? (
              <div className="inline-flex h-7 items-center gap-0.5 rounded-[4px] border border-border bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setAllClassesMode(true)}
                  className={cn(
                    'h-6 px-2.5 rounded-[3px] text-[11px] font-bold cursor-pointer',
                    allClassesMode ? 'bg-primary text-white' : 'text-muted-foreground',
                  )}
                >
                  {tr('All Students', 'सभी छात्र')}
                </button>
                <button
                  type="button"
                  onClick={() => setAllClassesMode(false)}
                  className={cn(
                    'h-6 px-2.5 rounded-[3px] text-[11px] font-bold cursor-pointer',
                    !allClassesMode ? 'bg-primary text-white' : 'text-muted-foreground',
                  )}
                >
                  {tr('Selected Classes', 'चयनित कक्षाएँ')}
                </button>
              </div>
            ) : (
              <VFBadge variant="outline" className="rounded-[3px] text-[10px]">
                <Lock className="h-3 w-3 mr-1" />
                {tr('Scoped Access Only', 'केवल सीमित एक्सेस')}
              </VFBadge>
            )}
            {!panelHasOutOfScope && (allClassesMode || selectedGradeIds.length > 0 || selectedSectionIds.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setAllClassesMode(false);
                  setSelectedGradeIds([]);
                  setSelectedSectionIds([]);
                }}
                className="inline-flex items-center gap-1 h-7 px-2 rounded-[4px] border border-rose-200 bg-rose-50 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
              >
                <Ban className="h-3 w-3" />
                {tr('Revoke Classes', 'कक्षाएँ हटाएँ')}
              </button>
            )}
          </div>
        </div>

        <div className="p-4">
          {(target.user_type === 'SCHOOL_EXECUTIVE' || alsoSchoolExecutive) && isPanelAdmin && !actorRestricted && allClassesMode ? (
            <p className="text-xs text-muted-foreground">
              {tr(
                'Can view all students across all classes. Switch to "Selected Classes" to restrict visibility.',
                'सभी कक्षाओं के सभी छात्र देख सकते हैं। सीमित करने के लिए "चयनित कक्षाएँ" चुनें।',
              )}
            </p>
          ) : assignableClasses.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {tr(
                'No classes are currently available within your scope to assign.',
                'आवंटन हेतु आपके दायरे में कोई कक्षा उपलब्ध नहीं है।',
              )}
            </p>
          ) : (
            <div className="space-y-2.5">
              {assignableClasses.map((gc) => {
                const secIds = gc.sections.map((s) => s.id);
                const gradeChecked = selectedGradeIds.includes(gc.id);
                return (
                  <div
                    key={gc.id}
                    className="p-3 rounded-[4px] border border-border bg-slate-50/50 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <VFCheckbox
                        label={`${gc.name} (${gc.code})`}
                        checked={gradeChecked}
                        disabled={!gc.can_assign_whole_class}
                        onChange={() => toggleGrade(gc.id, secIds)}
                      />
                      {gradeChecked && (
                        <VFBadge variant="success" className="rounded-[3px] text-[10px]">
                          {tr('All Sections', 'सभी सेक्शन')}
                        </VFBadge>
                      )}
                    </div>
                    {gc.sections.length > 0 && (
                      <div className="flex flex-wrap gap-3 pl-6">
                        {gc.sections.map((sec) => {
                          const checked = gradeChecked || selectedSectionIds.includes(sec.id);
                          return (
                            <VFCheckbox
                              key={sec.id}
                              label={`${tr('Section', 'सेक्शन')} ${sec.name}`}
                              checked={checked}
                              disabled={gradeChecked}
                              onChange={() => toggleSection(sec.id, gc.id)}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Teacher Modules */}
      {target.user_type === 'TEACHER' && (
        <div className="rounded-[4px] border border-border bg-white overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-border flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <LayoutGrid className="h-4 w-4 text-primary" />
              <h4 className="text-xs font-black uppercase tracking-wider text-foreground">
                {tr('Teacher Modules (Add / Remove)', 'शिक्षक मॉड्यूल (जोड़ें / हटाएं)')}
              </h4>
            </div>
            <div className="inline-flex h-7 items-center gap-0.5 rounded-[4px] border border-border bg-white p-0.5">
              <button
                type="button"
                onClick={() => {
                  setCustomModulesMode(false);
                  setSelectedModules([...panelModuleIds]);
                }}
                className={cn(
                  'h-6 px-2.5 rounded-[3px] text-[11px] font-bold cursor-pointer',
                  !customModulesMode ? 'bg-primary text-white' : 'text-muted-foreground',
                )}
              >
                {tr('Default All', 'डिफ़ॉल्ट सभी')}
              </button>
              <button
                type="button"
                onClick={() => setCustomModulesMode(true)}
                className={cn(
                  'h-6 px-2.5 rounded-[3px] text-[11px] font-bold cursor-pointer',
                  customModulesMode ? 'bg-primary text-white' : 'text-muted-foreground',
                )}
              >
                {tr('Custom', 'कस्टम')}
              </button>
            </div>
          </div>

          <div className="p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>
                {tr(
                  'Dashboard and Profile are always enabled.',
                  'डैशबोर्ड और प्रोफ़ाइल हमेशा सक्रिय रहेंगे।',
                )}
              </span>
              {customModulesMode && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedModules([...panelModuleIds])}
                    className="font-bold text-primary hover:underline cursor-pointer"
                  >
                    {tr('Select All', 'सभी चुनें')}
                  </button>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => setSelectedModules([])}
                    className="font-bold text-rose-700 hover:underline cursor-pointer"
                  >
                    {tr('Revoke All Modules', 'सभी मॉड्यूल हटाएँ')}
                  </button>
                </div>
              )}
            </div>

            {panelModuleOptions.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2">
                {tr('No teacher modules are currently assignable within your scope.', 'आपके दायरे में कोई शिक्षक मॉड्यूल आवंटित करने योग्य नहीं है।')}
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {panelModuleOptions.map((mod) => {
                  const checked = !customModulesMode || selectedModules.includes(mod.id);
                  return (
                    <div
                      key={mod.id}
                      className={cn(
                        'px-2.5 py-2 rounded-[4px] border flex items-center transition-colors',
                        checked
                          ? 'bg-orange-50/50 border-orange-200 text-foreground'
                          : 'bg-white border-border text-muted-foreground',
                      )}
                    >
                      <VFCheckbox
                        label={mod.label}
                        checked={checked}
                        disabled={!customModulesMode}
                        onChange={() => toggleModule(mod.id)}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Branch Operational Tasks (Teachers only) */}
      {target.user_type === 'TEACHER' && (
        <BranchOperationalTasksSection
          membershipId={target.membership_id}
          teacherName={target.full_name}
          onSaved={onSaved}
        />
      )}
    </div>
  );
}
