import { useEffect, useState } from 'react';

export const ALWAYS_ENABLED_MODULE_IDS = new Set([
  'dashboard',
  'modules',
  'settings',
  'license',
  'security',
  'audit',
]);

const EVENT_NAME = 'vidyafloww:school-modules-changed';

function storageKey(scopeId: string): string {
  return `vidyafloww:school-modules:${scopeId || 'platform'}`;
}

export function getDisabledModules(scopeId: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey(scopeId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (id): id is string => typeof id === 'string' && !ALWAYS_ENABLED_MODULE_IDS.has(id)
    );
  } catch {
    return [];
  }
}

export function setDisabledModules(scopeId: string, disabledIds: string[]): void {
  if (typeof window === 'undefined') return;
  const sanitized = Array.from(
    new Set(disabledIds.filter((id) => !ALWAYS_ENABLED_MODULE_IDS.has(id)))
  );
  try {
    window.localStorage.setItem(storageKey(scopeId), JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { scopeId, disabledIds: sanitized } }));
}

export function useSchoolDisabledModules(scopeId: string): string[] {
  const [disabled, setDisabled] = useState<string[]>(() => getDisabledModules(scopeId));

  useEffect(() => {
    setDisabled(getDisabledModules(scopeId));
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ scopeId: string; disabledIds: string[] }>).detail;
      if (!detail || detail.scopeId === scopeId) {
        setDisabled(getDisabledModules(scopeId));
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey(scopeId)) {
        setDisabled(getDisabledModules(scopeId));
      }
    };
    window.addEventListener(EVENT_NAME, onChanged);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT_NAME, onChanged);
      window.removeEventListener('storage', onStorage);
    };
  }, [scopeId]);

  return disabled;
}
