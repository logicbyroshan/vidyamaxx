import { useEffect, useState } from 'react';

export type IdCardStage = 'pending' | 'verified' | 'approved' | 'printed';

export interface AdarshIdCardRecord {
  id: string;
  full_name: string;
  admission_number: string;
  class_label: string;
  section_label: string;
  roll_number: string;
  avatar_url: string;
  stage: IdCardStage;
  source: 'adarsh_api' | 'adarsh_csv';
  updated_at: string;
}

export interface AdarshPanelConfig {
  apiUrl: string;
  schoolCode: string;
  apiKey: string;
  lastSyncedAt: string | null;
}

const DEFAULT_CONFIG: AdarshPanelConfig = {
  apiUrl: '',
  schoolCode: '',
  apiKey: '',
  lastSyncedAt: null,
};

const RECORDS_EVENT = 'vidyafloww:adarsh-id-cards-changed';
const CONFIG_EVENT = 'vidyafloww:adarsh-config-changed';

function recordsKey(schoolId: string): string {
  return `vidyafloww:adarsh-id-cards:${schoolId || 'default'}`;
}

function configKey(schoolId: string): string {
  return `vidyafloww:adarsh-panel-config:${schoolId || 'default'}`;
}

export function normalizeStage(raw?: string): IdCardStage {
  const s = (raw || '').trim().toLowerCase();
  if (s === 'verified' || s === 'verify') return 'verified';
  if (s === 'approved' || s === 'approve') return 'approved';
  if (s === 'printed' || s === 'print' || s === 'done' || s === 'completed') return 'printed';
  return 'pending';
}

export function loadAdarshCards(schoolId: string): AdarshIdCardRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(recordsKey(schoolId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AdarshIdCardRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAdarshCards(schoolId: string, rows: AdarshIdCardRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(recordsKey(schoolId), JSON.stringify(rows));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(RECORDS_EVENT, { detail: { schoolId } }));
}

export function loadAdarshConfig(schoolId: string): AdarshPanelConfig {
  if (typeof window === 'undefined') return DEFAULT_CONFIG;
  try {
    const raw = window.localStorage.getItem(configKey(schoolId));
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AdarshPanelConfig>;
    // Never load plaintext API keys from localStorage; keep API tokens strictly in-memory
    return { ...DEFAULT_CONFIG, ...parsed, apiKey: '' };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveAdarshConfig(schoolId: string, cfg: AdarshPanelConfig): void {
  if (typeof window === 'undefined') return;
  try {
    const safeCfg: Partial<AdarshPanelConfig> = { ...cfg };
    delete safeCfg.apiKey;
    window.localStorage.setItem(configKey(schoolId), JSON.stringify(safeCfg));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(CONFIG_EVENT, { detail: { schoolId } }));
}

export function useAdarshIdCards(schoolId: string): [
  AdarshIdCardRecord[],
  (next: AdarshIdCardRecord[]) => void,
] {
  const [cards, setCards] = useState<AdarshIdCardRecord[]>(() => loadAdarshCards(schoolId));

  useEffect(() => {
    setCards(loadAdarshCards(schoolId));
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ schoolId: string }>).detail;
      if (!detail || detail.schoolId === schoolId) setCards(loadAdarshCards(schoolId));
    };
    window.addEventListener(RECORDS_EVENT, onChanged);
    return () => window.removeEventListener(RECORDS_EVENT, onChanged);
  }, [schoolId]);

  return [
    cards,
    (next) => {
      setCards(next);
      saveAdarshCards(schoolId, next);
    },
  ];
}

export function useAdarshConfig(schoolId: string): [
  AdarshPanelConfig,
  (next: AdarshPanelConfig) => void,
] {
  const [cfg, setCfg] = useState<AdarshPanelConfig>(() => loadAdarshConfig(schoolId));

  useEffect(() => {
    setCfg(loadAdarshConfig(schoolId));
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ schoolId: string }>).detail;
      if (!detail || detail.schoolId === schoolId) setCfg(loadAdarshConfig(schoolId));
    };
    window.addEventListener(CONFIG_EVENT, onChanged);
    return () => window.removeEventListener(CONFIG_EVENT, onChanged);
  }, [schoolId]);

  return [
    cfg,
    (next) => {
      setCfg(next);
      saveAdarshConfig(schoolId, next);
    },
  ];
}

/**
 * Parses a CSV exported from Adarsh Pro Panel into structured ID card records.
 * Supported columns (header optional):
 *   full_name, admission_number, class, section, roll_number, status, photo_url
 */
export function parseAdarshCsv(raw: string): AdarshIdCardRecord[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const startIdx = /name|admission/i.test(lines[0]) ? 1 : 0;
  const now = new Date().toISOString();
  const out: AdarshIdCardRecord[] = [];
  for (let i = startIdx; i < lines.length; i += 1) {
    const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    const fullName = cols[0] || '';
    const admNo = cols[1] || '';
    if (!fullName || !admNo) continue;
    out.push({
      id: `adarsh-${admNo.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i}`,
      full_name: fullName,
      admission_number: admNo,
      class_label: cols[2] || '—',
      section_label: cols[3] || '—',
      roll_number: cols[4] || '—',
      stage: normalizeStage(cols[5]),
      avatar_url: cols[6] || '',
      source: 'adarsh_csv',
      updated_at: now,
    });
  }
  return out;
}

export function mapAdarshApiPayload(
  payload: unknown,
): AdarshIdCardRecord[] {
  const list = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object'
      ? ((payload as { data?: unknown; results?: unknown; students?: unknown }).data ??
          (payload as { results?: unknown }).results ??
          (payload as { students?: unknown }).students ??
          [])
      : [];
  if (!Array.isArray(list)) return [];
  const now = new Date().toISOString();
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item, idx) => {
      const adm = String(item.admission_number ?? item.adm_no ?? item.student_id ?? `ID-${idx + 1}`).trim();
      const clsRaw = String(item.class_label ?? item.class_name ?? item.class ?? '—').trim();
      const secRaw = String(item.section_label ?? item.section ?? '—').trim();
      return {
        id: String(item.id ?? `adarsh-api-${adm}-${idx}`),
        full_name: String(item.full_name ?? item.name ?? 'Student').trim(),
        admission_number: adm,
        class_label: clsRaw,
        section_label: secRaw,
        roll_number: String(item.roll_number ?? item.roll_no ?? '—').trim(),
        avatar_url: String(item.avatar_url ?? item.photo_url ?? item.photo ?? '').trim(),
        stage: normalizeStage(String(item.status ?? item.stage ?? 'pending')),
        source: 'adarsh_api' as const,
        updated_at: now,
      };
    });
}
