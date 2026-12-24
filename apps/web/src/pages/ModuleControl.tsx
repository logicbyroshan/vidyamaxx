import { useEffect, useMemo, useState } from 'react';
import {
  VFBadge,
  VFButton,
  VFCheckbox,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  cn,
} from '@vidyafloww/ui';
import { Check, Lock, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import { NAVIGATION_GROUPS } from '../layouts/Sidebar';
import {
  ALWAYS_ENABLED_MODULE_IDS,
  setDisabledModules,
  useSchoolDisabledModules,
} from '../lib/schoolModules';

export default function ModuleControl() {
  const { t, lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);

  const activeMembership = useGlobalStore((s) => s.activeMembership);
  const schoolName = useGlobalStore((s) => s.schoolProfile?.name) || activeMembership?.school_name;
  const moduleScopeId = activeMembership?.school_id || 'platform';
  const savedDisabled = useSchoolDisabledModules(moduleScopeId);

  const [draftDisabled, setDraftDisabled] = useState<string[]>(savedDisabled);
  const [search, setSearch] = useState('');

  useEffect(() => {
    setDraftDisabled(savedDisabled);
  }, [savedDisabled]);

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return NAVIGATION_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (!q) return true;
        return t(item.labelKey).toLowerCase().includes(q) || item.id.toLowerCase().includes(q);
      }),
    })).filter((g) => g.items.length > 0);
  }, [search, t]);

  const configurableIds = useMemo(
    () =>
      NAVIGATION_GROUPS.flatMap((g) => g.items)
        .filter((i) => !ALWAYS_ENABLED_MODULE_IDS.has(i.id))
        .map((i) => i.id),
    [],
  );

  const totalConfigurable = configurableIds.length;
  const enabledCount = configurableIds.filter((id) => !draftDisabled.includes(id)).length;
  const isDirty = useMemo(() => {
    const a = [...savedDisabled].sort().join(',');
    const b = [...draftDisabled].sort().join(',');
    return a !== b;
  }, [savedDisabled, draftDisabled]);

  const toggleModule = (id: string) => {
    if (ALWAYS_ENABLED_MODULE_IDS.has(id)) return;
    setDraftDisabled((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSave = () => {
    setDisabledModules(moduleScopeId, draftDisabled);
    toast.success(
      tr('Module access updated for this workspace.', 'इस कार्यक्षेत्र के लिए मॉड्यूल एक्सेस अपडेट किया गया।'),
    );
  };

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
          {schoolName && (
            <span className="text-xs font-medium text-muted-foreground truncate">
              {schoolName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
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
            disabled={!isDirty}
            leftIcon={<Check className="h-3.5 w-3.5" />}
            onClick={handleSave}
          >
            {tr('Save Changes', 'बदलाव सेव करें')}
          </VFButton>
        </div>
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-3">
        {groups.map((group) => (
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
                const locked = ALWAYS_ENABLED_MODULE_IDS.has(item.id);
                const checked = locked || !draftDisabled.includes(item.id);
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
                      label={t(item.labelKey)}
                      checked={checked}
                      disabled={locked}
                      onChange={() => toggleModule(item.id)}
                    />
                    {locked ? (
                      <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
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
    </VFPageContainer>
  );
}
