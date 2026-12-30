import * as React from 'react';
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
  Check,
  LayoutGrid,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiClient } from '@vidyafloww/api';
import {
  API_ENDPOINTS,
  DEFAULT_TEACHER_MODULE_IDS,
  TEACHER_ASSIGNABLE_MODULES,
} from '@vidyafloww/constants';
import { useTranslation } from '../../hooks/useTranslation';
import { useGlobalStore } from '../../stores/globalStore';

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
  const { addNotification } = useGlobalStore();

  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [actorRole, setActorRole] = React.useState<string>('');
  const [actorRestricted, setActorRestricted] = React.useState(false);
  const [targets, setTargets] = React.useState<DelegationTarget[]>([]);
  const [assignableClasses, setAssignableClasses] = React.useState<AssignableClassOption[]>([]);
  const [roleFilter, setRoleFilter] = React.useState<'all' | 'SCHOOL_EXECUTIVE' | 'TEACHER'>(defaultFilter);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  // Draft state for selected target
  const [allClassesMode, setAllClassesMode] = React.useState(false);
  const [selectedGradeIds, setSelectedGradeIds] = React.useState<string[]>([]);
  const [selectedSectionIds, setSelectedSectionIds] = React.useState<string[]>([]);
  const [customModulesMode, setCustomModulesMode] = React.useState(false);
  const [selectedModules, setSelectedModules] = React.useState<string[]>(DEFAULT_TEACHER_MODULE_IDS);
  const [alsoSchoolExecutive, setAlsoSchoolExecutive] = React.useState(false);

  const loadTargets = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<{
        actor_role: string;
        actor_restricted: boolean;
        targets: DelegationTarget[];
        assignable_classes: AssignableClassOption[];
      }>(API_ENDPOINTS.PERMISSIONS.DELEGATION_TARGETS);
      const data = res.data;
      setActorRole(data.actor_role || '');
      setActorRestricted(Boolean(data.actor_restricted));
      const rows = Array.isArray(data.targets) ? data.targets : [];
      setTargets(rows);
      setAssignableClasses(Array.isArray(data.assignable_classes) ? data.assignable_classes : []);

      setSelectedId((prev) => {
        if (initialTargetEmail) {
          const matchedByEmail = rows.find(
            (r) => r.email && r.email.toLowerCase() === initialTargetEmail.toLowerCase()
          );
          if (matchedByEmail) return matchedByEmail.membership_id;
        }
        if (prev && rows.some((r) => r.membership_id === prev)) return prev;
        const preferred =
          defaultFilter !== 'all'
            ? rows.find((r) => r.user_type === defaultFilter)
            : rows[0];
        return preferred?.membership_id ?? rows[0]?.membership_id ?? null;
      });
    } catch {
      addNotification({
        title: tr('Failed to load access settings', 'एक्सेस सेटिंग्स लोड नहीं हुईं'),
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [defaultFilter, initialTargetEmail, addNotification]);

  React.useEffect(() => {
    if (isOpen) {
      setRoleFilter(defaultFilter);
      void loadTargets();
    }
  }, [isOpen, defaultFilter, loadTargets]);

  const selectedTarget = React.useMemo(
    () => targets.find((t) => t.membership_id === selectedId) ?? null,
    [targets, selectedId]
  );

  React.useEffect(() => {
    if (!selectedTarget) return;
    const isExecTarget =
      selectedTarget.user_type === 'SCHOOL_EXECUTIVE' || Boolean(selectedTarget.is_school_executive);
    setAlsoSchoolExecutive(Boolean(selectedTarget.is_school_executive));
    setAllClassesMode(isExecTarget && !selectedTarget.class_scope.restricted);
    setSelectedGradeIds(selectedTarget.class_scope.grade_class_ids || []);
    setSelectedSectionIds(selectedTarget.class_scope.section_ids || []);
    if (selectedTarget.teacher_modules !== null) {
      setCustomModulesMode(true);
      setSelectedModules(selectedTarget.teacher_modules);
    } else {
      setCustomModulesMode(false);
      setSelectedModules(DEFAULT_TEACHER_MODULE_IDS);
    }
  }, [selectedTarget]);

  const filteredTargets = React.useMemo(() => {
    if (roleFilter === 'all') return targets;
    return targets.filter((t) => t.user_type === roleFilter);
  }, [targets, roleFilter]);

  const isAdmin = actorRole === 'SCHOOL_ADMIN' || actorRole === 'PLATFORM_ADMIN';

  const toggleGrade = (gradeId: string, sectionIdsOfGrade: string[]) => {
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
    setSelectedSectionIds((prev) =>
      prev.includes(sectionId) ? prev.filter((id) => id !== sectionId) : [...prev, sectionId]
    );
  };

  const toggleModule = (modId: string) => {
    setSelectedModules((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId]
    );
  };

  const handleSave = async () => {
    if (!selectedTarget) return;
    setSaving(true);
    try {
      const effectiveExec =
        selectedTarget.user_type === 'SCHOOL_EXECUTIVE' ||
        (selectedTarget.user_type === 'TEACHER' && alsoSchoolExecutive);
      const payload: Record<string, unknown> = {
        all_classes: effectiveExec ? allClassesMode : false,
        grade_class_ids: allClassesMode ? [] : selectedGradeIds,
        section_ids: allClassesMode ? [] : selectedSectionIds,
      };
      if (selectedTarget.user_type === 'TEACHER') {
        payload.teacher_modules = customModulesMode ? selectedModules : null;
        if (isAdmin) {
          payload.also_school_executive = alsoSchoolExecutive;
        }
      }

      await apiClient.put(
        API_ENDPOINTS.PERMISSIONS.DELEGATION_UPDATE(selectedTarget.membership_id),
        payload
      );

      addNotification({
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
      addNotification({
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
              disabled={!selectedTarget || saving}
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
        {actorRestricted && (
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
                    {selectedTarget.user_type === 'SCHOOL_EXECUTIVE' || alsoSchoolExecutive ? (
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
                        {tr('Default: No Students', 'डिफ़ॉल्ट: कोई छात्र नहीं')}
                      </VFBadge>
                    )}
                  </div>

                  <div className="p-4">
                    {(selectedTarget.user_type === 'SCHOOL_EXECUTIVE' || alsoSchoolExecutive) && allClassesMode ? (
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
                            setSelectedModules(DEFAULT_TEACHER_MODULE_IDS);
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
                              onClick={() => setSelectedModules(DEFAULT_TEACHER_MODULE_IDS)}
                              className="font-bold text-primary hover:underline cursor-pointer"
                            >
                              {tr('Select All', 'सभी चुनें')}
                            </button>
                            <span>·</span>
                            <button
                              type="button"
                              onClick={() => setSelectedModules([])}
                              className="font-bold text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                            >
                              {tr('Clear All', 'सभी हटाएं')}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {TEACHER_ASSIGNABLE_MODULES.map((mod) => {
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
                    </div>
                  </div>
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
  const { addNotification } = useGlobalStore();

  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [actorRole, setActorRole] = React.useState<string>('');
  const [actorRestricted, setActorRestricted] = React.useState(false);
  const [target, setTarget] = React.useState<DelegationTarget | null>(null);
  const [assignableClasses, setAssignableClasses] = React.useState<AssignableClassOption[]>([]);

  const [allClassesMode, setAllClassesMode] = React.useState(false);
  const [selectedGradeIds, setSelectedGradeIds] = React.useState<string[]>([]);
  const [selectedSectionIds, setSelectedSectionIds] = React.useState<string[]>([]);
  const [customModulesMode, setCustomModulesMode] = React.useState(false);
  const [selectedModules, setSelectedModules] = React.useState<string[]>(DEFAULT_TEACHER_MODULE_IDS);
  const [alsoSchoolExecutive, setAlsoSchoolExecutive] = React.useState(false);

  const loadForTeacher = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<{
        actor_role?: string;
        actor_restricted: boolean;
        targets: DelegationTarget[];
        assignable_classes: AssignableClassOption[];
      }>(API_ENDPOINTS.PERMISSIONS.DELEGATION_TARGETS);
      const data = res.data;
      setActorRole(data.actor_role || '');
      setActorRestricted(Boolean(data.actor_restricted));
      setAssignableClasses(Array.isArray(data.assignable_classes) ? data.assignable_classes : []);
      const rows = Array.isArray(data.targets) ? data.targets : [];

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
        setAlsoSchoolExecutive(Boolean(matched.is_school_executive));
        setAllClassesMode(isExecTarget && !matched.class_scope.restricted);
        setSelectedGradeIds(matched.class_scope.grade_class_ids || []);
        setSelectedSectionIds(matched.class_scope.section_ids || []);
        if (matched.teacher_modules !== null) {
          setCustomModulesMode(true);
          setSelectedModules(matched.teacher_modules);
        } else {
          setCustomModulesMode(false);
          setSelectedModules(DEFAULT_TEACHER_MODULE_IDS);
        }
      }
    } catch {
      addNotification({
        title: tr('Failed to load access settings', 'एक्सेस सेटिंग्स लोड नहीं हुईं'),
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [teacherEmail, teacherName, addNotification]);

  React.useEffect(() => {
    void loadForTeacher();
  }, [loadForTeacher]);

  const toggleGrade = (gradeId: string, sectionIdsOfGrade: string[]) => {
    setSelectedGradeIds((prev) => {
      if (prev.includes(gradeId)) return prev.filter((id) => id !== gradeId);
      setSelectedSectionIds((sPrev) => sPrev.filter((sid) => !sectionIdsOfGrade.includes(sid)));
      return [...prev, gradeId];
    });
  };

  const toggleSection = (sectionId: string, parentGradeId: string) => {
    if (selectedGradeIds.includes(parentGradeId)) return;
    setSelectedSectionIds((prev) =>
      prev.includes(sectionId) ? prev.filter((id) => id !== sectionId) : [...prev, sectionId],
    );
  };

  const toggleModule = (modId: string) => {
    setSelectedModules((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId],
    );
  };

  const isPanelAdmin = actorRole === 'SCHOOL_ADMIN' || actorRole === 'PLATFORM_ADMIN';

  const handleSave = async () => {
    if (!target) return;
    setSaving(true);
    try {
      const effectiveExec =
        target.user_type === 'SCHOOL_EXECUTIVE' ||
        (target.user_type === 'TEACHER' && alsoSchoolExecutive);
      const payload: Record<string, unknown> = {
        all_classes: effectiveExec ? allClassesMode : false,
        grade_class_ids: allClassesMode ? [] : selectedGradeIds,
        section_ids: allClassesMode ? [] : selectedSectionIds,
      };
      if (target.user_type === 'TEACHER') {
        payload.teacher_modules = customModulesMode ? selectedModules : null;
        if (isPanelAdmin) {
          payload.also_school_executive = alsoSchoolExecutive;
        }
      }

      await apiClient.put(API_ENDPOINTS.PERMISSIONS.DELEGATION_UPDATE(target.membership_id), payload);
      addNotification({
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
      addNotification({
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
        <VFButton
          size="sm"
          className="h-8 rounded-[4px] font-bold"
          disabled={saving}
          leftIcon={<Check className="h-3.5 w-3.5" />}
          onClick={() => void handleSave()}
        >
          {saving ? tr('Saving...', 'सेव हो रहा है...') : tr('Save Access', 'एक्सेस सेव करें')}
        </VFButton>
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
          {target.user_type === 'SCHOOL_EXECUTIVE' || alsoSchoolExecutive ? (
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
              {tr('Default: No Students', 'डिफ़ॉल्ट: कोई छात्र नहीं')}
            </VFBadge>
          )}
        </div>

        <div className="p-4">
          {(target.user_type === 'SCHOOL_EXECUTIVE' || alsoSchoolExecutive) && allClassesMode ? (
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
                  setSelectedModules(DEFAULT_TEACHER_MODULE_IDS);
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
                    onClick={() => setSelectedModules(DEFAULT_TEACHER_MODULE_IDS)}
                    className="font-bold text-primary hover:underline cursor-pointer"
                  >
                    {tr('Select All', 'सभी चुनें')}
                  </button>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => setSelectedModules([])}
                    className="font-bold text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                  >
                    {tr('Clear All', 'सभी हटाएं')}
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {TEACHER_ASSIGNABLE_MODULES.map((mod) => {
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
          </div>
        </div>
      )}
    </div>
  );
}
