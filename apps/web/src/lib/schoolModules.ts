import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { useGlobalStore } from '../stores/globalStore';

export const schoolModuleSettingsPath = '/schools/module-settings/';
export const platformModuleSchoolsPath = '/platform/module-schools/';

export interface ModuleAddonCatalogItem {
  id: string;
  name_en: string;
  name_hi: string;
  category: string;
  description_en: string;
  description_hi: string;
  price_monthly_inr: number;
  price_annual_inr: number;
  is_addon: boolean;
}

export interface SchoolModuleSettings {
  controlled: string[];
  included: string[];
  configured_disabled: string[];
  disabled: string[];
  plan_name?: string | null;
  plan_code?: string | null;
  addon_catalog?: ModuleAddonCatalogItem[];
}

export function useSchoolModuleSettings(scopeId: string, platformControl = false) {
  const authStatus = useGlobalStore((state) => state.authStatus);
  const active = useGlobalStore((state) => state.activeMembership);
  return useQuery({
    queryKey: ['school-module-settings', active?.id, scopeId, platformControl],
    enabled: authStatus === 'authenticated' && Boolean(active && scopeId !== 'platform'),
    queryFn: async ({ signal }) => (
      await apiClient.get<SchoolModuleSettings>(platformControl ? `${platformModuleSchoolsPath}${scopeId}/` : schoolModuleSettingsPath, {
        signal,
      })
    ).data,
  });
}

export const ALWAYS_ENABLED_MODULE_IDS = new Set([
  'dashboard',
  'modules',
  'settings',
  'license',
  'security',
  'audit',
]);

export function useSchoolDisabledModules(scopeId: string): string[] {
  const activeMembership = useGlobalStore((state) => state.activeMembership);
  const memberships = useGlobalStore((state) => state.memberships);
  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const { data } = useSchoolModuleSettings(scopeId);
  if (effectiveRoles.includes(ROLES.DEMO)) {
    return EMPTY_MODULES;
  }
  return data?.disabled ?? EMPTY_MODULES;
}

const EMPTY_MODULES: string[] = [];
