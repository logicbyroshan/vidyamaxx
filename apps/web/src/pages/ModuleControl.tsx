import { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFDrawer,
  VFEmptyState,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFSwitch,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import {
  ArrowUpRight,
  Award,
  BedDouble,
  BookOpen,
  Bus,
  Check,
  ClipboardList,
  FileSpreadsheet,
  Gift,
  HeartPulse,
  Key,
  Layers,
  Laptop,
  Lock,
  MessageSquare,
  Package,
  RotateCcw,
  Search,
  Shield,
  ShoppingBag,
  Sparkles,
  Trophy,
  Users,
  Utensils,
  Video,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { showToast } from '../layouts/ToastContainer';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { useTranslation } from '../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { useGlobalStore } from '../stores/globalStore';
import { NAVIGATION_GROUPS } from '../layouts/Sidebar';
import {
  platformModuleSchoolsPath,
  useSchoolModuleSettings,
  type ModuleAddonCatalogItem,
} from '../lib/schoolModules';

type ControlTab = 'licensed' | 'store' | 'people';
type BillingCycle = 'monthly' | 'annual';

const ADDON_ICONS: Record<string, LucideIcon> = {
  transport: Bus,
  hostel: BedDouble,
  library: BookOpen,
  'online-exams': Laptop,
  homework: ClipboardList,
  teaching: Video,
  certificates: Award,
  forms: FileSpreadsheet,
  purchasing: ShoppingBag,
  accounting: Wallet,
  alumni: Users,
  surveys: MessageSquare,
  operations: HeartPulse,
  celebrations: Gift,
  ptm: Users,
  'lost-found': Search,
  achievements: Trophy,
  canteen: Utensils,
};

const formatInr = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`;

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
  const [activeTab, setActiveTab] = useState<ControlTab>('licensed');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('annual');
  const [storeCategory, setStoreCategory] = useState<string>('ALL');
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [isQuoteOpen, setIsQuoteOpen] = useState(false);
  const [quoteNote, setQuoteNote] = useState('');
  const [submittingQuote, setSubmittingQuote] = useState(false);

  const queryClient = useQueryClient();
  const schoolsQuery = useQuery({
    queryKey: ['platform-module-schools', activeMembership?.id],
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{ schools: { id: string; name: string }[] }>(
          platformModuleSchoolsPath,
          { signal }
        )
      ).data.schools,
  });

  const schools = schoolsQuery.data ?? [];
  const preferredSchool = selectedSchool || activeMembership?.school_id || activeSchoolId;
  const moduleScopeId =
    schools.find((school) => school.id === preferredSchool)?.id || schools[0]?.id || 'platform';
  const activeSchoolName =
    schools.find((school) => school.id === moduleScopeId)?.name || tr('Selected School', 'चयनित विद्यालय');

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
          return [
            {
              id: child.moduleId,
              label: lang === 'hi' ? child.labelHi : child.labelEn,
              icon: child.icon,
            },
          ];
        });
        return [{ id: item.id, label: t(item.labelKey), icon: item.icon }, ...children];
      }),
    }));
  }, [lang, t]);

  const addonCatalog = useMemo<ModuleAddonCatalogItem[]>(
    () => settings?.addon_catalog ?? [],
    [settings?.addon_catalog]
  );

  const query = search.trim().toLowerCase();
  const groups = moduleGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => item.label.toLowerCase().includes(query) || item.id.includes(query)
      ),
    }))
    .filter((group) => group.items.length > 0);

  const configurableIds = useMemo(
    () =>
      moduleGroups
        .flatMap((g) => g.items)
        .filter((i) => settings?.included.includes(i.id))
        .map((i) => i.id),
    [moduleGroups, settings]
  );

  const totalConfigurable = configurableIds.length;
  const enabledCount = configurableIds.filter((id) => !draftDisabled.includes(id)).length;
  const disabledCount = totalConfigurable - enabledCount;
  const isDirty = useMemo(() => {
    const a = configurableIds.filter((id) => savedDisabled?.includes(id)).join(',');
    const b = configurableIds.filter((id) => draftDisabled.includes(id)).join(',');
    return a !== b;
  }, [savedDisabled, draftDisabled, configurableIds]);

  const storeCategories = useMemo(() => {
    const unique = Array.from(new Set(addonCatalog.map((item) => item.category)));
    return ['ALL', ...unique];
  }, [addonCatalog]);

  const filteredAddons = useMemo(() => {
    return addonCatalog.filter((item) => {
      if (storeCategory !== 'ALL' && item.category !== storeCategory) return false;
      if (!query) return true;
      return (
        item.name_en.toLowerCase().includes(query) ||
        item.name_hi.toLowerCase().includes(query) ||
        item.description_en.toLowerCase().includes(query) ||
        item.id.includes(query)
      );
    });
  }, [addonCatalog, storeCategory, query]);

  const selectedAddonItems = useMemo(
    () => addonCatalog.filter((item) => selectedAddons.includes(item.id)),
    [addonCatalog, selectedAddons]
  );

  const selectedSubtotal = useMemo(
    () =>
      selectedAddonItems.reduce(
        (sum, item) =>
          sum + (billingCycle === 'annual' ? item.price_annual_inr : item.price_monthly_inr),
        0
      ),
    [selectedAddonItems, billingCycle]
  );
  const selectedGst = Math.round(selectedSubtotal * 0.18);
  const selectedTotal = selectedSubtotal + selectedGst;

  const toggleModule = (id: string) => {
    if (!canManage || !configurableIds.includes(id)) return;
    setDraftDisabled((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleAddonSelection = (id: string) => {
    setSelectedAddons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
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
      showToast({ type: 'success', title: tr('School module access updated.', 'विद्यालय की मॉड्यूल पहुँच अपडेट हुई।') });
      return true;
    } catch {
      showToast({ type: 'error', title: tr('Could not save module access.', 'मॉड्यूल पहुँच सहेजी नहीं जा सकी।') });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitAddonRequest = async () => {
    if (!moduleScopeId || moduleScopeId === 'platform' || selectedAddons.length === 0) return;
    setSubmittingQuote(true);
    try {
      const res = await apiClient.post<{ reference: string }>(
        `${platformModuleSchoolsPath}${moduleScopeId}/request-addon/`,
        {
          module_ids: selectedAddons,
          billing_cycle: billingCycle,
          note: quoteNote.trim(),
        }
      );
      showToast({ type: 'success', title: tr(
          `Add-on request submitted (${res.data.reference}). Tracked in Audit Logs.`,
          `ऐड-ऑन अनुरोध दर्ज हुआ (${res.data.reference})। ऑडिट लॉग में देखें।`
        ) });
      setSelectedAddons([]);
      setQuoteNote('');
      setIsQuoteOpen(false);
    } catch {
      showToast({ type: 'error', title: tr('Could not submit add-on request.', 'ऐड-ऑन अनुरोध भेजा नहीं जा सका।') });
    } finally {
      setSubmittingQuote(false);
    }
  };

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty,
    onSaveAndLeave: handleSave,
    onDiscard: () => setDraftDisabled(savedDisabled ?? []),
  });

  const tabs: Array<{ id: ControlTab; label: string; count?: string }> = [
    {
      id: 'licensed',
      label: tr('School Modules (On/Off)', 'विद्यालय मॉड्यूल (चालू/बंद)'),
      count: settings ? `${enabledCount}/${totalConfigurable}` : undefined,
    },
    {
      id: 'store',
      label: tr('Get More Modules & Pricing', 'अतिरिक्त मॉड्यूल व मूल्य'),
      count: addonCatalog.length > 0 ? String(addonCatalog.length) : undefined,
    },
    {
      id: 'people',
      label: tr('People & Permissions', 'व्यक्ति व अनुमतियाँ'),
    },
  ];

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Top Toolbar — every control locked to uniform h-8 (32px) height & p-2 spacing */}
      <VFPageToolbar>
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
          <VFSearchBar
            size="sm"
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            placeholder={
              activeTab === 'store'
                ? tr('Search add-on modules...', 'ऐड-ऑन मॉड्यूल खोजें...')
                : tr('Search modules...', 'मॉड्यूल खोजें...')
            }
            showShortcut={false}
            className="w-52 sm:w-60"
          />
          <VFBadge
            size="md"
            variant={disabledCount > 0 ? 'warning' : 'success'}
            className="font-mono"
          >
            {`${enabledCount} / ${totalConfigurable} ${tr('Active', 'सक्रिय')}`}
          </VFBadge>
          <VFSelect
            value={moduleScopeId === 'platform' ? '' : moduleScopeId}
            options={schools.map((school) => ({ value: school.id, label: school.name }))}
            onChange={(event) => {
              const nextSchool = String(event.target.value);
              unsavedGuard.confirmAction(() => setSelectedSchool(nextSchool));
            }}
            size="sm"
            wrapperClassName="w-56"
            placeholder={tr('Select school', 'विद्यालय चुनें')}
            disabled={saving || schoolsQuery.isPending}
          />
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {activeTab === 'licensed' && (
            canManage ? (
              <>
                <VFButton
                  variant="outline"
                  size="sm"
                  leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                  onClick={() => setDraftDisabled([])}
                  disabled={saving || !settings || disabledCount === 0}
                >
                  {tr('Enable All', 'सभी चालू करें')}
                </VFButton>
                <VFButton
                  size="sm"
                  disabled={!isDirty || saving}
                  isLoading={saving}
                  leftIcon={<Check className="h-3.5 w-3.5" />}
                  onClick={handleSave}
                >
                  {tr('Save Changes', 'बदलाव सेव करें')}
                </VFButton>
              </>
            ) : (
              <VFBadge size="md" variant="outline" className="gap-1.5">
                <Lock className="h-3 w-3 shrink-0" />
                {tr('View Only · Platform Admin', 'केवल दृश्य · प्लेटफ़ॉर्म एडमिन')}
              </VFBadge>
            )
          )}

          {activeTab === 'store' && (
            <>
              <div className="inline-flex items-center h-8 rounded-[4px] border border-border bg-slate-100 p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={cn(
                    'h-[26px] px-2.5 rounded-[3px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap',
                    billingCycle === 'monthly'
                      ? 'bg-white text-slate-950 border border-slate-300 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-950'
                  )}
                >
                  {tr('Monthly', 'मासिक')}
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={cn(
                    'h-[26px] px-2.5 rounded-[3px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap',
                    billingCycle === 'annual'
                      ? 'bg-primary text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-950'
                  )}
                >
                  {tr('Annual · Save 17%', 'वार्षिक · 17% बचत')}
                </button>
              </div>
              <VFButton
                size="sm"
                disabled={selectedAddons.length === 0 || moduleScopeId === 'platform'}
                leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                onClick={() => setIsQuoteOpen(true)}
              >
                {selectedAddons.length > 0
                  ? tr(`Request (${selectedAddons.length})`, `अनुरोध (${selectedAddons.length})`)
                  : tr('Request Add-Ons', 'ऐड-ऑन अनुरोध')}
              </VFButton>
            </>
          )}

          {activeTab === 'people' && (
            <Link to="/security">
              <VFButton size="sm" leftIcon={<Shield className="h-3.5 w-3.5" />}>
                {tr('Open Security Matrix ↗', 'सुरक्षा मैट्रिक्स खोलें ↗')}
              </VFButton>
            </Link>
          )}
        </div>
      </VFPageToolbar>

      {/* Connected Folder-Tab Strip (clean, sharp corners, zero status dots) */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div
          role="tablist"
          aria-label={tr('Module Control Sections', 'मॉड्यूल नियंत्रण अनुभाग')}
          className="flex items-end gap-1 border-b border-border shrink-0 overflow-x-auto no-scrollbar"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'relative -mb-px flex items-center gap-2 h-8 px-3 rounded-t-[4px] border text-xs font-bold whitespace-nowrap transition-colors cursor-pointer',
                  active
                    ? 'bg-white border-border border-b-white text-slate-950'
                    : 'bg-slate-100/80 border-transparent text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                )}
              >
                <span>{tab.label}</span>
                {tab.count && (
                  <span
                    className={cn(
                      'px-1.5 py-0.5 rounded-[3px] font-mono text-[10px] leading-none border',
                      active
                        ? 'bg-orange-50 text-orange-900 border-orange-300'
                        : 'bg-white text-slate-600 border-slate-300'
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Connected Panel Body */}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar bg-white border border-t-0 border-border rounded-b-[4px] p-2 space-y-2">
          {schoolsQuery.isError || isError ? (
            <VFCard className="border-destructive/40 bg-destructive/5" bodyClassName="p-2">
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
          ) : activeTab === 'licensed' ? (
            <>
              {/* Summary Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                <div className="p-2 rounded-[4px] border border-border bg-slate-50 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                      {tr('Active Plan', 'सक्रिय प्लान')}
                    </span>
                    <span className="text-xs font-extrabold text-foreground truncate block">
                      {settings.plan_name || tr('Institutional Plan', 'संस्थागत प्लान')}
                    </span>
                  </div>
                  <Key className="h-4 w-4 text-primary shrink-0" />
                </div>
                <div className="p-2 rounded-[4px] border border-emerald-200 bg-emerald-50/50 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
                      {tr('Modules ON', 'चालू मॉड्यूल')}
                    </span>
                    <span className="text-sm font-black font-mono text-emerald-950">{enabledCount}</span>
                  </div>
                  <Check className="h-4 w-4 text-emerald-700 shrink-0" />
                </div>
                <div className="p-2 rounded-[4px] border border-amber-200 bg-amber-50/50 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 block">
                      {tr('Turned OFF', 'बंद मॉड्यूल')}
                    </span>
                    <span className="text-sm font-black font-mono text-amber-950">{disabledCount}</span>
                  </div>
                  <Lock className="h-4 w-4 text-amber-700 shrink-0" />
                </div>
                <div className="p-2 rounded-[4px] border border-border bg-slate-50 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                      {tr('Available Add-Ons', 'उपलब्ध ऐड-ऑन')}
                    </span>
                    <span className="text-sm font-black font-mono text-foreground">{addonCatalog.length}</span>
                  </div>
                  <Package className="h-4 w-4 text-slate-600 shrink-0" />
                </div>
              </div>

              {/* Grouped ON/OFF Module Switches */}
              {groups.map((group) => {
                const groupConfigurable = group.items.filter((i) => configurableIds.includes(i.id));
                const groupEnabled = groupConfigurable.filter((i) => !draftDisabled.includes(i.id)).length;
                return (
                  <div
                    key={group.id}
                    className="rounded-[4px] border border-border bg-slate-50/40 overflow-hidden"
                  >
                    <div className="p-2 bg-slate-100 border-b border-border flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-primary" />
                        {group.labelKey ? t(group.labelKey) : tr('Core', 'मुख्य')}
                      </span>
                      <VFBadge variant="outline" className="font-mono text-[10px]">
                        {groupConfigurable.length > 0
                          ? `${groupEnabled} / ${groupConfigurable.length}`
                          : tr('Core Locked', 'कोर लॉक्ड')}
                      </VFBadge>
                    </div>
                    <div className="p-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                      {group.items.map((item) => {
                        const locked = !configurableIds.includes(item.id);
                        const checked =
                          !settings.controlled.includes(item.id) ||
                          (locked
                            ? !settings.disabled.includes(item.id)
                            : !draftDisabled.includes(item.id));
                        const Icon = item.icon;
                        return (
                          <div
                            key={item.id}
                            className={cn(
                              'rounded-[4px] border p-2 flex items-center justify-between gap-2 transition-colors',
                              locked
                                ? 'bg-slate-50 border-border text-muted-foreground'
                                : checked
                                  ? 'bg-emerald-50/40 border-emerald-300'
                                  : 'bg-white border-border opacity-80'
                            )}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span
                                className={cn(
                                  'h-7 w-7 rounded-[4px] border flex items-center justify-center shrink-0',
                                  locked
                                    ? 'bg-slate-100 border-slate-300 text-slate-500'
                                    : checked
                                      ? 'bg-white border-emerald-300 text-emerald-700'
                                      : 'bg-slate-100 border-slate-300 text-slate-500'
                                )}
                              >
                                <Icon className="h-3.5 w-3.5" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 truncate leading-tight">
                                  {item.label}
                                </p>
                                <p className="text-[10px] font-mono text-muted-foreground leading-tight mt-0.5">
                                  {locked
                                    ? tr('Always Included', 'हमेशा सक्रिय')
                                    : checked
                                      ? tr('Enabled', 'चालू')
                                      : tr('Disabled', 'बंद')}
                                </p>
                              </div>
                            </div>

                            {locked ? (
                              <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                            ) : (
                              <VFSwitch
                                label=""
                                aria-label={`${item.label} toggle`}
                                checked={checked}
                                disabled={!canManage || saving}
                                onChange={() => toggleModule(item.id)}
                                className="shrink-0"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </>
          ) : activeTab === 'store' ? (
            <>
              {/* Category Filter Row */}
              <div className="flex items-center justify-between gap-2 flex-wrap p-2 rounded-[4px] border border-border bg-slate-50">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {storeCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setStoreCategory(cat)}
                      className={cn(
                        'h-7 px-2.5 rounded-[4px] border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap',
                        storeCategory === cat
                          ? 'bg-primary text-white border-orange-800'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      )}
                    >
                      {cat === 'ALL' ? tr('All Add-Ons', 'सभी ऐड-ऑन') : cat}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-muted-foreground font-medium">
                  {tr(
                    'Prices exclude 18% GST · billed per school campus',
                    'मूल्य में 18% GST शामिल नहीं है · प्रति स्कूल कैंपस'
                  )}
                </span>
              </div>

              {filteredAddons.length === 0 ? (
                <VFEmptyState
                  compact
                  title={tr('No Matching Add-Ons', 'कोई मेल खाता ऐड-ऑन नहीं')}
                  description={tr('Try another category or clear search.', 'दूसरी श्रेणी चुनें या खोज साफ करें।')}
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                  {filteredAddons.map((addon) => {
                    const Icon = ADDON_ICONS[addon.id] || Package;
                    const includedInPlan = settings.included.includes(addon.id);
                    const isDisabledByAdmin = settings.configured_disabled.includes(addon.id);
                    const isSelected = selectedAddons.includes(addon.id);
                    const price =
                      billingCycle === 'annual' ? addon.price_annual_inr : addon.price_monthly_inr;
                    const unitLabel = billingCycle === 'annual' ? tr('/ year', '/ वर्ष') : tr('/ month', '/ माह');

                    return (
                      <div
                        key={addon.id}
                        className={cn(
                          'rounded-[4px] border p-2 flex flex-col justify-between gap-2 transition-colors',
                          isSelected
                            ? 'bg-orange-50/50 border-orange-400'
                            : includedInPlan
                              ? 'bg-emerald-50/25 border-emerald-200'
                              : 'bg-white border-border hover:border-slate-400'
                        )}
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="h-8 w-8 rounded-[4px] border border-border bg-slate-50 flex items-center justify-center shrink-0 text-primary">
                                <Icon className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <h3 className="text-xs font-extrabold text-slate-950 truncate">
                                  {hi ? addon.name_hi : addon.name_en}
                                </h3>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                  {addon.category}
                                </span>
                              </div>
                            </div>
                            <VFBadge
                              variant={
                                includedInPlan
                                  ? isDisabledByAdmin
                                    ? 'warning'
                                    : 'success'
                                  : 'primary'
                              }
                            >
                              {includedInPlan
                                ? isDisabledByAdmin
                                  ? tr('In Plan · OFF', 'प्लान में · बंद')
                                  : tr('In Plan', 'प्लान में शामिल')
                                : tr('Add-On', 'ऐड-ऑन')}
                            </VFBadge>
                          </div>

                          <p className="text-xs text-slate-700 leading-snug">
                            {hi ? addon.description_hi : addon.description_en}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-border flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-sm font-black font-mono text-slate-950">
                              {formatInr(price)}
                            </span>
                            <span className="text-[11px] font-medium text-muted-foreground ml-1">
                              {unitLabel}
                            </span>
                            {billingCycle === 'annual' && (
                              <span className="block text-[10px] font-mono text-emerald-700 font-bold">
                                ≈ {formatInr(price / 12)}/mo
                              </span>
                            )}
                          </div>

                          {includedInPlan ? (
                            <VFButton
                              size="sm"
                              variant="outline"
                              onClick={() => setActiveTab('licensed')}
                            >
                              {tr('Manage Access', 'नियंत्रण देखें')}
                            </VFButton>
                          ) : (
                            <VFButton
                              size="sm"
                              variant={isSelected ? 'primary' : 'outline'}
                              leftIcon={isSelected ? <Check className="h-3.5 w-3.5" /> : undefined}
                              onClick={() => toggleAddonSelection(addon.id)}
                            >
                              {isSelected ? tr('Selected', 'चयनित') : tr('Select Add-On', 'चुनें')}
                            </VFButton>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            /* People & Permissions Tab */
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
              <VFCard
                title={tr('1. School-Level Module Control', '1. विद्यालय-स्तरीय मॉड्यूल नियंत्रण')}
                className="bg-slate-50 border-border"
                bodyClassName="p-2 space-y-2"
              >
                <p className="text-xs text-slate-700 leading-relaxed">
                  {tr(
                    'Only Platform Admins can enable or disable licensed modules for a school. Platform Executives can inspect module status and submit add-on quote requests.',
                    'केवल प्लेटफ़ॉर्म एडमिन ही किसी विद्यालय के लिए लाइसेंसशुदा मॉड्यूल चालू या बंद कर सकते हैं। प्लेटफ़ॉर्म एग्जीक्यूटिव स्थिति देख सकते हैं और ऐड-ऑन अनुरोध भेज सकते हैं।'
                  )}
                </p>
                <VFButton
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveTab('licensed')}
                  rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
                >
                  {tr('Toggle School Modules', 'मॉड्यूल टॉगल करें')}
                </VFButton>
              </VFCard>

              <VFCard
                title={tr('2. Per-Person Role & Division Access', '2. प्रति-व्यक्ति भूमिका व डिवीजन पहुँच')}
                className="bg-slate-50 border-border"
                bodyClassName="p-2 space-y-2"
              >
                <p className="text-xs text-slate-700 leading-relaxed">
                  {tr(
                    'Control which individual teachers and staff members can open Attendance, Fees, Examinations, or Admissions using scoped RBAC responsibilities.',
                    'स्कोप्ड RBAC दायित्वों से नियंत्रित करें कि कौन सा शिक्षक या कर्मचारी उपस्थिति, शुल्क, परीक्षा या प्रवेश खोल सकता है।'
                  )}
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <Link to="/security">
                    <VFButton size="sm" rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}>
                      {tr('Security & Roles', 'सुरक्षा व भूमिकाएँ')}
                    </VFButton>
                  </Link>
                  <Link to="/teachers" search={{ view: 'roles' } as never}>
                    <VFButton size="sm" variant="outline" rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}>
                      {tr('Staff Role Map', 'स्टाफ रोल मैप')}
                    </VFButton>
                  </Link>
                </div>
              </VFCard>

              <VFCard
                title={tr('3. Plans, License & Billing', '3. प्लान, लाइसेंस व बिलिंग')}
                className="bg-slate-50 border-border"
                bodyClassName="p-2 space-y-2"
              >
                <p className="text-xs text-slate-700 leading-relaxed">
                  {tr(
                    'Activate license keys, manage Platform + School Admin dual access, download GST invoices, or upgrade to a higher multi-campus plan.',
                    'लाइसेंस कुंजी सक्रिय करें, संयुक्त एडमिन पहुँच सेट करें, GST इनवॉइस डाउनलोड करें या उच्च प्लान में अपग्रेड करें।'
                  )}
                </p>
                <Link to="/license">
                  <VFButton size="sm" variant="outline" rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}>
                    {tr('Open License & Billing', 'लाइसेंस व बिलिंग खोलें')}
                  </VFButton>
                </Link>
              </VFCard>
            </div>
          )}
        </div>
      </div>

      {/* Add-On Quote Request Drawer */}
      <VFDrawer
        isOpen={isQuoteOpen}
        onClose={() => !submittingQuote && setIsQuoteOpen(false)}
        title={tr('Request Add-On Modules', 'ऐड-ऑन मॉड्यूल अनुरोध')}
        description={activeSchoolName}
        className="max-w-md"
        bodyClassName="p-2 space-y-2"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              size="sm"
              variant="outline"
              disabled={submittingQuote}
              onClick={() => setIsQuoteOpen(false)}
            >
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              isLoading={submittingQuote}
              disabled={selectedAddons.length === 0}
              onClick={() => void handleSubmitAddonRequest()}
            >
              {tr('Submit Request', 'अनुरोध भेजें')}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-2 text-xs">
          <div className="rounded-[4px] border border-border bg-white divide-y divide-border">
            {selectedAddonItems.map((item) => {
              const price =
                billingCycle === 'annual' ? item.price_annual_inr : item.price_monthly_inr;
              return (
                <div key={item.id} className="p-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-950 truncate">
                      {hi ? item.name_hi : item.name_en}
                    </p>
                    <p className="text-[10px] text-muted-foreground">{item.category}</p>
                  </div>
                  <span className="font-mono font-bold text-slate-950 shrink-0">
                    {formatInr(price)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="rounded-[4px] border border-border bg-slate-50 p-2 space-y-1 font-mono">
            <div className="flex justify-between text-slate-700">
              <span>{tr('Subtotal', 'उप-योग')} ({billingCycle})</span>
              <span>{formatInr(selectedSubtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>GST (18%)</span>
              <span>{formatInr(selectedGst)}</span>
            </div>
            <div className="flex justify-between pt-1 border-t border-border font-black text-slate-950 text-sm">
              <span>{tr('Estimated Total', 'अनुमानित कुल')}</span>
              <span>{formatInr(selectedTotal)}</span>
            </div>
          </div>

          <VFTextarea
            label={tr('Notes for Billing Team (optional)', 'बिलिंग टीम के लिए नोट (वैकल्पिक)')}
            placeholder={tr('Preferred activation date, campus count, etc.', 'पसंदीदा सक्रियण तिथि, कैंपस संख्या आदि')}
            value={quoteNote}
            onChange={(e) => setQuoteNote(e.target.value)}
            rows={3}
          />
        </div>
      </VFDrawer>

      <UnsavedChangesDialog guard={unsavedGuard} />
    </VFPageContainer>
  );
}
