import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFEmptyState,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  cn,
} from '@vidyafloww/ui';
import { Check, Lock, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { useTranslation } from '../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { useGlobalStore } from '../stores/globalStore';
import { NAVIGATION_GROUPS } from '../layouts/Sidebar';
import {
  platformModuleSchoolsPath,
  useSchoolModuleSettings,
} from '../lib/schoolModules';

export default function ModuleControl() {
  const { t, lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);

  const activeMembership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const canManage = effectiveRoles.includes(ROLES.PLATFORM_ADMIN);
  const activeSchoolId = useGlobalStore((s) => s.currentUser?.active_school_id);
  const [selectedSchool, setSelectedSchool] = useState('');
  const queryClient = useQueryClient();
  const schoolsQuery = useQuery({
    queryKey: ['platform-module-schools', activeMembership?.id],
    queryFn: async ({ signal }) => (await apiClient.get<{ schools: { id: string; name: string }[] }>(
      platformModuleSchoolsPath, { signal }
    )).data.schools,
  });
  const schools = schoolsQuery.data ?? [];
  const preferredSchool = selectedSchool || activeMembership?.school_id || activeSchoolId;
  const moduleScopeId = schools.find((school) => school.id === preferredSchool)?.id || schools[0]?.id || 'platform';
  const { data: settings, isError } = useSchoolModuleSettings(moduleScopeId, true);
  const savedDisabled = settings?.configured_disabled;

  const [draftDisabled, setDraftDisabled] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    setDraftDisabled(savedDisabled ?? []);
  }, [savedDisabled]);

  const moduleGroups = useMemo(() => {
    const seen = new Set(NAVIGATION_GROUPS.flatMap((group) => group.items.map((item) => item.id)));
    return NAVIGATION_GROUPS.map((group) => ({
      ...group,
      items: group.items.flatMap((item) => {
        const children = (item.children ?? []).flatMap((child) => {
          if (!child.moduleId || seen.has(child.moduleId)) return [];
          seen.add(child.moduleId);
          return [{ id: child.moduleId, label: lang === 'hi' ? child.labelHi : child.labelEn, icon: child.icon }];
        });
        return [{ id: item.id, label: t(item.labelKey), icon: item.icon }, ...children];
      }),
    }));
  }, [lang, t]);

  const query = search.trim().toLowerCase();
  const groups = moduleGroups.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.label.toLowerCase().includes(query) || item.id.includes(query)),
  })).filter((group) => group.items.length > 0);

  const configurableIds = useMemo(
    () =>
      moduleGroups.flatMap((g) => g.items)
        .filter((i) => settings?.included.includes(i.id))
        .map((i) => i.id),
    [moduleGroups, settings],
  );

  const totalConfigurable = configurableIds.length;
  const enabledCount = configurableIds.filter((id) => !draftDisabled.includes(id)).length;
  const isDirty = useMemo(() => {
    const a = configurableIds.filter((id) => savedDisabled?.includes(id)).join(',');
    const b = configurableIds.filter((id) => draftDisabled.includes(id)).join(',');
    return a !== b;
  }, [savedDisabled, draftDisabled, configurableIds]);

  const toggleModule = (id: string) => {
    if (!canManage || !configurableIds.includes(id)) return;
    setDraftDisabled((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSave = async (): Promise<boolean> => {
    if (!canManage || !settings || !isDirty) return false;
    setSaving(true);
    try {
      await apiClient.patch(`${platformModuleSchoolsPath}${moduleScopeId}/`, {
        disabled: [
          ...draftDisabled.filter((id) => configurableIds.includes(id)),
          ...(savedDisabled ?? []).filter((id) => !configurableIds.includes(id)),
        ],
      });
      await queryClient.invalidateQueries({ queryKey: ['school-module-settings'] });
      toast.success(tr('School module access updated.', 'विद्यालय की मॉड्यूल पहुँच अपडेट हुई।'));
      return true;
    } catch {
      toast.error(tr('Could not save module access.', 'मॉड्यूल पहुँच सहेजी नहीं जा सकी।'));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty,
    onSaveAndLeave: handleSave,
    onDiscard: () => setDraftDisabled(savedDisabled ?? []),
  });

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
          <VFSearchBar
            size="sm"
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            placeholder={tr('Search modules...', 'मॉड्यूल खोजें...')}
            showShortcut={false}
            className="w-52 sm:w-64"
          />
          <VFBadge variant="outline" className="rounded-[3px] text-[10px] font-mono font-bold">
            {`${enabledCount} / ${totalConfigurable} ${tr('Enabled', 'सक्रिय')}`}
          </VFBadge>
          <VFSelect
            value={moduleScopeId === 'platform' ? '' : moduleScopeId}
            options={schools.map((school) => ({ value: school.id, label: school.name }))}
            onChange={(event) => {
              const nextSchool = String(event.target.value);
              unsavedGuard.confirmAction(() => setSelectedSchool(nextSchool));
            }}
            size="sm"
            wrapperClassName="w-52"
            placeholder={tr('Select school', 'विद्यालय चुनें')}
            disabled={saving || schoolsQuery.isPending}
          />
        </div>

        {canManage && <div className="flex items-center gap-2 shrink-0">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => setDraftDisabled([])}
          >
            {tr('Enable All', 'सभी चालू करें')}
          </VFButton>
          <VFButton
            size="sm"
            className="h-8 rounded-[4px] font-bold"
            disabled={!isDirty || saving}
            leftIcon={<Check className="h-3.5 w-3.5" />}
            onClick={handleSave}
          >
            {tr('Save Changes', 'बदलाव सेव करें')}
          </VFButton>
        </div>}
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-3">
        {schoolsQuery.isError || isError ? (
          <VFCard className="border-destructive/40 bg-destructive/5" bodyClassName="p-4">
            <p role="alert" className="text-xs font-medium text-destructive">
              {schoolsQuery.isError
                ? tr('Could not load schools.', 'विद्यालय लोड नहीं हो सके।')
                : tr('Could not load school module access.', 'विद्यालय की मॉड्यूल पहुँच लोड नहीं हुई।')}
            </p>
          </VFCard>
        ) : !settings ? (
          <VFEmptyState
            compact
            title={
              moduleScopeId === 'platform'
                ? tr('Select a School', 'विद्यालय चुनें')
                : tr('Loading Module Access', 'मॉड्यूल पहुँच लोड हो रही है')
            }
            description={
              moduleScopeId === 'platform'
                ? tr('Select a school to manage module access.', 'मॉड्यूल पहुँच प्रबंधित करने के लिए विद्यालय चुनें।')
                : tr('Loading school module access…', 'विद्यालय की मॉड्यूल पहुँच लोड हो रही है…')
            }
          />
        ) : null}
        {settings && groups.map((group) => (
          <div key={group.id} className="rounded-[4px] border border-border bg-white overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 border-b border-border flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                {group.labelKey ? t(group.labelKey) : tr('Core', 'मुख्य')}
              </span>
              <span className="text-[10px] font-mono text-muted-foreground">
                {group.items.length}
              </span>
            </div>
            <div className="p-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {group.items.map((item) => {
                const locked = !configurableIds.includes(item.id);
                const checked = !settings.controlled.includes(item.id) ||
                  (locked ? !settings.disabled.includes(item.id) : !draftDisabled.includes(item.id));
                const Icon = item.icon;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'rounded-[4px] border px-3 py-2 flex items-center justify-between gap-2 transition-colors',
                      locked
                        ? 'bg-slate-50 border-border text-muted-foreground'
                        : checked
                          ? 'bg-emerald-50/40 border-emerald-200'
                          : 'bg-slate-50/60 border-border opacity-75',
                    )}
                  >
                    <VFCheckbox
                      label={item.label}
                      checked={checked}
                      disabled={locked || !canManage || saving}
                      onChange={() => toggleModule(item.id)}
                    />
                    {locked ? (
                      <Lock className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                    ) : (
                      <Icon className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <UnsavedChangesDialog guard={unsavedGuard} />
    </VFPageContainer>
  );
}
