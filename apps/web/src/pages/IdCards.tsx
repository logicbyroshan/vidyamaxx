import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFAvatar,
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  cn,
} from '@vidyafloww/ui';
import {
  Check,
  Eye,
  FileText,
  IdCard,
  Printer,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { escapeHtml, printHtmlViaIframe } from '../components/profile/types';

interface CardRecord {
  id: string;
  full_name: string;
  admission_number: string;
  current_roll_number: number | string | null;
  class_section_label: string;
  avatar_url: string;
}

type IdCardThemeId = 'navy' | 'saffron' | 'minimal';

interface IdCardTemplateSettings {
  themeId: IdCardThemeId;
  showRollNo: boolean;
  showBarcode: boolean;
  showQrMatrix: boolean;
  includeBackSide: boolean;
  validLabel: string;
  returnNote: string;
}

const DEFAULT_SETTINGS: IdCardTemplateSettings = {
  themeId: 'navy',
  showRollNo: true,
  showBarcode: true,
  showQrMatrix: true,
  includeBackSide: true,
  validLabel: 'Valid Through Mar 2027',
  returnNote: 'If found, please return this card to the School Administrative Office.',
};

const THEME_PRESETS: Array<{
  id: IdCardThemeId;
  name: string;
  nameHi: string;
  hdrBg: string;
  hdrAccent: string;
  tagBg: string;
  roleColor: string;
}> = [
  {
    id: 'navy',
    name: 'Classic Institutional Navy',
    nameHi: 'क्लासिक नेवी',
    hdrBg: '#0f172a',
    hdrAccent: '#ea580c',
    tagBg: '#ea580c',
    roleColor: '#c2410c',
  },
  {
    id: 'saffron',
    name: 'Heritage Saffron',
    nameHi: 'हेरिटेज केसरिया',
    hdrBg: '#c2410c',
    hdrAccent: '#0f172a',
    tagBg: '#0f172a',
    roleColor: '#9a3412',
  },
  {
    id: 'minimal',
    name: 'Minimal Monochrome',
    nameHi: 'मिनिमल मोनोक्रोम',
    hdrBg: '#1e293b',
    hdrAccent: '#64748b',
    tagBg: '#334155',
    roleColor: '#334155',
  },
];

function settingsKey(schoolId: string): string {
  return `vidyafloww:id-card-settings:${schoolId || 'default'}`;
}

function loadSettings(schoolId: string): IdCardTemplateSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(settingsKey(schoolId));
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<IdCardTemplateSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function buildBarcodeBars(code: string): Array<{ x: number; width: number; draw: boolean }> {
  const seed = code || 'VF-STU-001';
  const raw: number[] = [];
  for (let i = 0; i < seed.length; i += 1) {
    const ch = seed.charCodeAt(i);
    raw.push(1 + (ch % 3));
    raw.push(1 + ((ch >> 2) % 2));
  }
  while (raw.length < 30) raw.push(raw.length % 2 === 0 ? 2 : 1);
  let x = 0;
  return raw.slice(0, 34).map((w, idx) => {
    const width = w * 2.1;
    const item = { x, width, draw: idx % 2 === 0 };
    x += width + 1.4;
    return item;
  });
}

function buildMatrixCells(code: string): boolean[][] {
  const seed = code || 'VF-STU-001';
  const size = 9;
  const grid: boolean[][] = [];
  for (let r = 0; r < size; r += 1) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c += 1) {
      const corner = (r < 2 && c < 2) || (r < 2 && c >= size - 2) || (r >= size - 2 && c < 2);
      if (corner) row.push(true);
      else row.push((seed.charCodeAt((r * size + c) % seed.length) + r * 7 + c * 13) % 2 === 0);
    }
    grid.push(row);
  }
  return grid;
}

function renderCardPairHtml(
  students: CardRecord[],
  schoolName: string,
  campusLabel: string,
  activeSession: string,
  settings: IdCardTemplateSettings,
): string {
  const preset = THEME_PRESETS.find((t) => t.id === settings.themeId) ?? THEME_PRESETS[0];

  const cardsHtml = students
    .map((s) => {
      const bars = buildBarcodeBars(s.admission_number);
      const totalW = bars.length > 0 ? bars[bars.length - 1].x + bars[bars.length - 1].width : 100;
      const barRects = bars
        .filter((b) => b.draw)
        .map((b) => `<rect x="${b.x.toFixed(1)}" y="0" width="${b.width.toFixed(1)}" height="22" fill="#0f172a"/>`)
        .join('');
      const matrix = buildMatrixCells(`${s.admission_number}|${schoolName}`);
      const qrRects = matrix
        .flatMap((row, r) =>
          row.map((on, c) =>
            on ? `<rect x="${c * 5}" y="${r * 5}" width="4.4" height="4.4" fill="#0f172a"/>` : '',
          ),
        )
        .join('');
      const initials = (s.full_name || 'ST')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || '')
        .join('');

      const front = `
        <div class="card">
          <div class="hdr" style="background:${preset.hdrBg};border-bottom:3px solid ${preset.hdrAccent};">
            <div>
              <div class="school">${escapeHtml(schoolName)}</div>
              <div class="sub">${escapeHtml(campusLabel)} · ${escapeHtml(activeSession)}</div>
            </div>
            <div class="tag" style="background:${preset.tagBg};">STUDENT</div>
          </div>
          <div class="body">
            <div class="avatar">${
              s.avatar_url
                ? `<img src="${escapeHtml(s.avatar_url)}" alt="${escapeHtml(s.full_name)}" />`
                : escapeHtml(initials)
            }</div>
            <div class="info">
              <div class="name">${escapeHtml(s.full_name)}</div>
              <div class="cls" style="color:${preset.roleColor};">Class ${escapeHtml(s.class_section_label || '—')}</div>
              <div class="meta">
                <div><div class="k">Adm No.</div><div class="v">${escapeHtml(s.admission_number)}</div></div>
                ${
                  settings.showRollNo
                    ? `<div><div class="k">Roll No.</div><div class="v">${escapeHtml(String(s.current_roll_number ?? '—'))}</div></div>`
                    : ''
                }
              </div>
              <div class="valid">${escapeHtml(settings.validLabel)}</div>
            </div>
          </div>
          <div class="ftr">
            <span class="code">${escapeHtml(s.admission_number)}</span>
            ${
              settings.showBarcode
                ? `<svg width="${Math.min(totalW, 145).toFixed(0)}" height="22" viewBox="0 0 ${totalW.toFixed(1)} 22">${barRects}</svg>`
                : ''
            }
          </div>
        </div>
      `;

      const back = settings.includeBackSide
        ? `
        <div class="card">
          <div class="hdr" style="background:${preset.hdrBg};border-bottom:3px solid ${preset.hdrAccent};">
            <div>
              <div class="school">Institutional Verification</div>
              <div class="sub">Session ${escapeHtml(activeSession)}</div>
            </div>
            <div class="tag" style="background:${preset.tagBg};">BACK</div>
          </div>
          <div class="back-body">
            <div style="flex:1;">
              <div class="bk">Student Name</div><div class="bv">${escapeHtml(s.full_name)}</div>
              <div class="bk" style="margin-top:6px;">Admission Number</div><div class="bv" style="font-family:monospace;">${escapeHtml(s.admission_number)}</div>
              <div class="note">${escapeHtml(settings.returnNote)}</div>
            </div>
            ${
              settings.showQrMatrix
                ? `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;">
                    <svg width="45" height="45" viewBox="0 0 45 45" style="border:1px solid #cbd5e1;padding:2px;border-radius:2px;">${qrRects}</svg>
                    <span style="font-size:7px;font-family:monospace;color:#64748b;">${escapeHtml(s.admission_number)}</span>
                  </div>`
                : ''
            }
          </div>
          <div class="ftr">
            <span style="font-size:8px;color:#64748b;">${escapeHtml(schoolName)}</span>
            <span class="sig">Authorised Signatory</span>
          </div>
        </div>
      `
        : '';

      return `<div class="pair">${front}${back}</div>`;
    })
    .join('');

  return `
    <style>
      @page { size: A4 portrait; margin: 10mm; }
      body { font-family: Mukta, Arial, sans-serif; margin: 0; color: #0f172a; background: #fff; }
      .pair { display: flex; gap: 6mm; margin-bottom: 6mm; break-inside: avoid; }
      .card { width: 85.6mm; height: 54mm; border: 1px solid #cbd5e1; border-radius: 3px; overflow: hidden; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; background: #fff; }
      .hdr { color: #fff; padding: 6px 10px; display: flex; justify-content: space-between; align-items: center; }
      .school { font-size: 10px; font-weight: 800; line-height: 1.15; }
      .sub { font-size: 7px; color: #e2e8f0; text-transform: uppercase; letter-spacing: 0.05em; }
      .tag { font-size: 7px; font-weight: 800; color: #fff; padding: 2px 6px; border-radius: 2px; letter-spacing: 0.06em; }
      .body { padding: 8px 10px; display: flex; gap: 9px; align-items: center; flex: 1; }
      .avatar { width: 52px; height: 62px; border: 1px solid #cbd5e1; border-radius: 3px; background: #f8fafc; color: #0f172a; font-size: 18px; font-weight: 900; display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0; }
      .avatar img { width: 100%; height: 100%; object-fit: cover; }
      .info { min-width: 0; flex: 1; }
      .name { font-size: 12px; font-weight: 800; line-height: 1.15; }
      .cls { font-size: 9px; font-weight: 700; margin-top: 2px; }
      .meta { display: flex; gap: 14px; margin-top: 5px; }
      .k { font-size: 6.5px; color: #64748b; text-transform: uppercase; font-weight: 700; }
      .v { font-size: 9px; font-weight: 800; font-family: monospace; }
      .valid { font-size: 7.5px; color: #047857; font-weight: 700; margin-top: 4px; }
      .ftr { border-top: 1px solid #e2e8f0; background: #f8fafc; padding: 4px 10px; display: flex; justify-content: space-between; align-items: center; }
      .code { font-size: 8px; font-family: monospace; font-weight: 700; }
      .back-body { padding: 10px; display: flex; gap: 8px; align-items: center; flex: 1; }
      .bk { font-size: 6.5px; text-transform: uppercase; color: #64748b; font-weight: 700; }
      .bv { font-size: 9px; font-weight: 700; }
      .note { font-size: 7px; color: #475569; margin-top: 8px; line-height: 1.3; }
      .sig { font-size: 7px; border-top: 1px solid #94a3b8; padding-top: 2px; width: 78px; text-align: center; color: #475569; }
    </style>
    ${cardsHtml}
  `;
}

export default function IdCards() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);
  const member = useGlobalStore((s) => s.activeMembership);
  const branchId = useGlobalStore((s) => s.activeBranchId);
  const branches = useGlobalStore((s) => s.branches) ?? [];
  const activeSession = useGlobalStore((s) => s.activeSession) || '2026-27';
  const profileSchoolName = useGlobalStore((s) => s.schoolProfile?.name);
  const schoolName = member?.school_name || profileSchoolName || 'VidyaFloww School';
  const activeBranch = branches.find((b) => b.id === branchId) ?? branches[0] ?? null;
  const campusLabel = activeBranch ? `${activeBranch.name} (${activeBranch.code})` : 'Main Campus';
  const schoolId = member?.school_id || 'default';

  const [tab, setTab] = useState<'issue' | 'templates'>('issue');
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [selected, setSelected] = useState<string[]>([]);
  const [previewStudent, setPreviewStudent] = useState<CardRecord | null>(null);
  const [settings, setSettings] = useState<IdCardTemplateSettings>(() => loadSettings(schoolId));

  useEffect(() => {
    document.title = tr('Student ID Cards', 'छात्र पहचान पत्र') + ' – VidyaFloww';
  }, [hi]);

  useEffect(() => {
    setSettings(loadSettings(schoolId));
  }, [schoolId]);

  const updateSettings = (patch: Partial<IdCardTemplateSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(settingsKey(schoolId), JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const query = useQuery({
    queryKey: ['student-id-cards', member?.id, member?.school_id, branchId, search.trim()],
    enabled: Boolean(member?.school_id),
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{ results: CardRecord[] }>('/api/v1/students/id-cards/', {
          params: { search: search.trim() || undefined },
          signal,
        })
      ).data.results,
  });

  const allStudents = query.data ?? [];
  const classOptions = useMemo(
    () =>
      Array.from(new Set(allStudents.map((s) => s.class_section_label).filter(Boolean))).sort(),
    [allStudents],
  );

  const visibleStudents = useMemo(
    () =>
      classFilter === 'all'
        ? allStudents
        : allStudents.filter((s) => s.class_section_label === classFilter),
    [allStudents, classFilter],
  );

  const selectedCards = useMemo(
    () => allStudents.filter((s) => selected.includes(s.id)),
    [allStudents, selected],
  );

  const toggleAllVisible = () => {
    const visibleIds = visibleStudents.map((s) => s.id);
    const allChecked = visibleIds.length > 0 && visibleIds.every((id) => selected.includes(id));
    if (allChecked) {
      setSelected((old) => old.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelected((old) => Array.from(new Set([...old, ...visibleIds])));
    }
  };

  const toggle = (id: string) =>
    setSelected((old) => (old.includes(id) ? old.filter((x) => x !== id) : [...old, id]));

  const handlePrintCards = (targets: CardRecord[]) => {
    if (targets.length === 0) return;
    const html = renderCardPairHtml(targets, schoolName, campusLabel, activeSession, settings);
    printHtmlViaIframe(html, `Student ID Cards (${targets.length})`);
  };

  const activePreset = THEME_PRESETS.find((t) => t.id === settings.themeId) ?? THEME_PRESETS[0];

  const renderCardPreview = (student: CardRecord) => {
    const bars = buildBarcodeBars(student.admission_number);
    const totalW = bars.length > 0 ? bars[bars.length - 1].x + bars[bars.length - 1].width : 100;
    const matrix = buildMatrixCells(`${student.admission_number}|${schoolName}`);

    return (
      <div className="grid grid-cols-1 gap-4">
        {/* FRONT */}
        <div className="rounded-[4px] border border-border bg-white overflow-hidden shadow-xs">
          <div
            className="px-4 py-2.5 text-white flex items-center justify-between"
            style={{
              backgroundColor: activePreset.hdrBg,
              borderBottom: `3px solid ${activePreset.hdrAccent}`,
            }}
          >
            <div className="min-w-0">
              <p className="text-xs font-black truncate">{schoolName}</p>
              <p className="text-[10px] uppercase tracking-wider text-slate-200 truncate">
                {campusLabel} · {activeSession}
              </p>
            </div>
            <span
              className="px-2 py-0.5 rounded-[3px] text-[9px] font-black uppercase tracking-wider shrink-0"
              style={{ backgroundColor: activePreset.tagBg }}
            >
              {tr('Student', 'छात्र')}
            </span>
          </div>

          <div className="p-4 flex items-center gap-3.5">
            <VFAvatar
              src={student.avatar_url || undefined}
              fallback={student.full_name}
              className="h-20 w-16 rounded-[4px] text-lg font-black border border-border bg-slate-50 text-foreground shrink-0"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-black text-foreground truncate">{student.full_name}</p>
              <p className="text-xs font-bold" style={{ color: activePreset.roleColor }}>
                Class {student.class_section_label || '—'}
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[11px]">
                <div>
                  <span className="text-muted-foreground">{tr('Adm:', 'प्रवेश:')} </span>
                  <span className="font-mono font-bold text-foreground">{student.admission_number}</span>
                </div>
                {settings.showRollNo && (
                  <div>
                    <span className="text-muted-foreground">{tr('Roll:', 'रोल:')} </span>
                    <span className="font-mono font-bold text-foreground">
                      {student.current_roll_number ?? '—'}
                    </span>
                  </div>
                )}
              </div>
              <p className="text-[10px] font-bold text-emerald-700">{settings.validLabel}</p>
            </div>
          </div>

          <div className="px-4 py-2 bg-slate-50 border-t border-border flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono font-bold text-foreground">
              {student.admission_number}
            </span>
            {settings.showBarcode && (
              <svg viewBox={`0 0 ${totalW} 22`} className="h-5 w-32" aria-label="Barcode">
                {bars
                  .filter((b) => b.draw)
                  .map((b) => (
                    <rect key={b.x} x={b.x} y={0} width={b.width} height={22} fill="#0f172a" />
                  ))}
              </svg>
            )}
          </div>
        </div>

        {/* BACK */}
        {settings.includeBackSide && (
          <div className="rounded-[4px] border border-border bg-white overflow-hidden shadow-xs">
            <div
              className="px-4 py-2.5 text-white flex items-center justify-between"
              style={{
                backgroundColor: activePreset.hdrBg,
                borderBottom: `3px solid ${activePreset.hdrAccent}`,
              }}
            >
              <p className="text-xs font-black flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5" />
                {tr('Institutional Verification', 'संस्थानिक सत्यापन')}
              </p>
              <span
                className="px-2 py-0.5 rounded-[3px] text-[9px] font-black uppercase tracking-wider"
                style={{ backgroundColor: activePreset.tagBg }}
              >
                {tr('Back', 'पीछे')}
              </span>
            </div>
            <div className="p-4 flex items-center gap-4">
              <div className="flex-1 min-w-0 space-y-2 text-xs">
                <div>
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">
                    {tr('Student Name', 'छात्र का नाम')}
                  </p>
                  <p className="font-bold text-foreground">{student.full_name}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">
                    {tr('Admission No.', 'प्रवेश क्रमांक')}
                  </p>
                  <p className="font-mono font-bold text-foreground">{student.admission_number}</p>
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">{settings.returnNote}</p>
              </div>
              {settings.showQrMatrix && (
                <div className="p-1.5 rounded-[3px] border border-border bg-white shrink-0">
                  <svg width="56" height="56" viewBox="0 0 45 45" aria-label="QR Matrix">
                    {matrix.map((row, r) =>
                      row.map((on, c) =>
                        on ? (
                          <rect key={`${r}-${c}`} x={c * 5} y={r * 5} width={4.4} height={4.4} fill="#0f172a" />
                        ) : null,
                      ),
                    )}
                  </svg>
                </div>
              )}
            </div>
            <div className="px-4 py-2 bg-slate-50 border-t border-border flex items-end justify-between text-[10px]">
              <span className="text-muted-foreground truncate">{schoolName}</span>
              <span className="border-t border-slate-400 pt-0.5 w-28 text-center text-muted-foreground font-semibold">
                {tr('Principal', 'प्रधानाचार्य')}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Compact KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard
          title={tr('Active Students', 'सक्रिय छात्र')}
          value={allStudents.length}
          icon={<Users className="h-4 w-4" />}
          accentColor="blue"
          isLoading={query.isLoading}
        />
        <VFStatCard
          title={tr('Selected to Print', 'प्रिंट हेतु चयनित')}
          value={selectedCards.length}
          icon={<IdCard className="h-4 w-4" />}
          accentColor="amber"
        />
        <VFStatCard
          title={tr('Card Templates', 'कार्ड टेम्पलेट्स')}
          value={THEME_PRESETS.length}
          icon={<FileText className="h-4 w-4" />}
          accentColor="purple"
        />
        <VFStatCard
          title={tr('Active Session', 'सक्रिय सत्र')}
          value={activeSession}
          accentColor="emerald"
        />
      </div>

      {/* Unified Toolbar with Segmented Tabs */}
      <VFPageToolbar>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex h-8 items-center gap-0.5 rounded-[4px] border border-border/80 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setTab('issue')}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded-[3px] px-3 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap',
                tab === 'issue' ? 'bg-white text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <IdCard className="h-3.5 w-3.5" />
              <span>{tr('Issue & Print', 'जारी एवं प्रिंट')}</span>
              <span className="rounded-[3px] bg-slate-100 px-1.5 text-[10px] font-mono">
                {visibleStudents.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab('templates')}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded-[3px] px-3 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap',
                tab === 'templates' ? 'bg-white text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{tr('Templates', 'टेम्पलेट्स')}</span>
            </button>
          </div>

          {tab === 'issue' && (
            <>
              <VFSearchBar
                value={search}
                onChange={setSearch}
                onSearch={setSearch}
                showShortcut={false}
                placeholder={tr('Search name, admission no., class', 'नाम, प्रवेश संख्या या कक्षा खोजें')}
                className="w-56"
              />
              {classOptions.length > 0 && (
                <div className="w-36">
                  <VFSelect
                    size="sm"
                    value={classFilter}
                    onChange={(e) => setClassFilter(String(e.target.value))}
                    options={[
                      { value: 'all', label: tr('All Classes', 'सभी कक्षाएँ') },
                      ...classOptions.map((c) => ({ value: c, label: `Class ${c}` })),
                    ]}
                  />
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            disabled={query.isFetching}
            leftIcon={<RefreshCw className={cn('h-3.5 w-3.5', query.isFetching && 'animate-spin')} />}
            onClick={() => void query.refetch()}
          >
            {tr('Refresh', 'रिफ़्रेश')}
          </VFButton>
          {tab === 'issue' && (
            <>
              <VFButton
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px]"
                disabled={!visibleStudents.length}
                onClick={toggleAllVisible}
              >
                {visibleStudents.length > 0 && visibleStudents.every((s) => selected.includes(s.id))
                  ? tr('Clear Selection', 'चयन हटाएँ')
                  : tr('Select Visible', 'सभी चुनें')}
              </VFButton>
              <VFButton
                size="sm"
                className="h-8 rounded-[4px] font-bold"
                disabled={!selectedCards.length}
                leftIcon={<Printer className="h-3.5 w-3.5" />}
                onClick={() => handlePrintCards(selectedCards)}
              >
                {tr('Print Cards', 'कार्ड प्रिंट करें')} ({selectedCards.length})
              </VFButton>
            </>
          )}
        </div>
      </VFPageToolbar>

      {/* Scrollable Workspace Body */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
        {tab === 'issue' ? (
          <VFCard className="rounded-[4px] border-border/80 bg-card shadow-xs overflow-hidden" bodyClassName="p-0">
            {query.isError ? (
              <div role="alert" className="p-6 text-xs text-destructive">
                {tr(
                  'Could not load student ID card records. Check your access and retry.',
                  'छात्र पहचान पत्र रिकॉर्ड लोड नहीं हो सके। अनुमति जाँचकर पुनः प्रयास करें।',
                )}
              </div>
            ) : query.isPending ? (
              <div className="p-4">
                <VFLoadingTable rows={5} cols={5} />
              </div>
            ) : visibleStudents.length === 0 ? (
              <div className="p-8">
                <VFEmptyState
                  icon={<IdCard className="h-5 w-5" />}
                  title={tr('No active students found', 'कोई सक्रिय छात्र नहीं मिला')}
                  description={tr(
                    'Active students within your permitted class scope appear here ready for CR80 ID card printing.',
                    'आपकी अनुमत कक्षाओं के सक्रिय छात्र पहचान पत्र प्रिंट करने के लिए यहाँ दिखेंगे।',
                  )}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-border text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-2.5 w-10">
                        <VFCheckbox
                          label=""
                          checked={visibleStudents.length > 0 && visibleStudents.every((s) => selected.includes(s.id))}
                          onChange={toggleAllVisible}
                        />
                      </th>
                      <th className="px-4 py-2.5">{tr('Student', 'छात्र')}</th>
                      <th className="px-4 py-2.5">{tr('Class', 'कक्षा')}</th>
                      <th className="px-4 py-2.5">{tr('Admission No.', 'प्रवेश संख्या')}</th>
                      <th className="px-4 py-2.5">{tr('Roll No.', 'रोल नंबर')}</th>
                      <th className="px-4 py-2.5 text-right">{tr('Actions', 'कार्य')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {visibleStudents.map((student) => (
                      <tr key={student.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-2.5">
                          <VFCheckbox
                            label=""
                            checked={selected.includes(student.id)}
                            onChange={() => toggle(student.id)}
                          />
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <VFAvatar
                              src={student.avatar_url || undefined}
                              fallback={student.full_name}
                              className="h-8 w-8 rounded-[4px] border border-border bg-slate-100 text-[11px] font-bold shrink-0"
                            />
                            <span className="font-bold text-foreground">{student.full_name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <VFBadge variant="outline" className="rounded-[3px] text-[10px]">
                            Class {student.class_section_label || '—'}
                          </VFBadge>
                        </td>
                        <td className="px-4 py-2.5 font-mono font-semibold text-foreground">
                          {student.admission_number}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-muted-foreground">
                          {student.current_roll_number ?? '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <VFButton
                              variant="outline"
                              size="sm"
                              className="h-7 rounded-[4px] text-[11px]"
                              leftIcon={<Eye className="h-3 w-3" />}
                              onClick={() => setPreviewStudent(student)}
                            >
                              {tr('Preview', 'देखें')}
                            </VFButton>
                            <VFButton
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 rounded-[4px]"
                              aria-label={tr('Print single ID card', 'एक कार्ड प्रिंट करें')}
                              onClick={() => handlePrintCards([student])}
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </VFButton>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </VFCard>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 space-y-4">
              <VFCard
                title={tr('Choose Card Template Style', 'कार्ड टेम्पलेट शैली चुनें')}
                className="rounded-[4px] border-border/80 bg-card shadow-xs"
                bodyClassName="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                {THEME_PRESETS.map((preset) => {
                  const active = settings.themeId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateSettings({ themeId: preset.id })}
                      className={cn(
                        'rounded-[4px] border p-3 text-left transition-colors cursor-pointer space-y-2',
                        active ? 'border-orange-400 bg-orange-50/40 shadow-xs' : 'border-border bg-white hover:bg-slate-50',
                      )}
                    >
                      <div
                        className="h-10 rounded-[3px] flex items-center justify-end px-2"
                        style={{
                          backgroundColor: preset.hdrBg,
                          borderBottom: `3px solid ${preset.hdrAccent}`,
                        }}
                      >
                        {active && (
                          <span className="h-5 w-5 rounded-[3px] bg-white/90 text-slate-900 flex items-center justify-center">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-foreground">
                        {hi ? preset.nameHi : preset.name}
                      </p>
                    </button>
                  );
                })}
              </VFCard>

              <VFCard
                title={tr('Card Content & Print Options', 'कार्ड सामग्री एवं प्रिंट विकल्प')}
                className="rounded-[4px] border-border/80 bg-card shadow-xs"
                bodyClassName="p-4 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <VFCheckbox
                    label={tr('Show Roll Number', 'रोल नंबर दिखाएँ')}
                    checked={settings.showRollNo}
                    onChange={() => updateSettings({ showRollNo: !settings.showRollNo })}
                  />
                  <VFCheckbox
                    label={tr('Show Barcode Strip', 'बारकोड पट्टी दिखाएँ')}
                    checked={settings.showBarcode}
                    onChange={() => updateSettings({ showBarcode: !settings.showBarcode })}
                  />
                  <VFCheckbox
                    label={tr('Show Verification QR Matrix', 'सत्यापन QR मैट्रिक्स दिखाएँ')}
                    checked={settings.showQrMatrix}
                    onChange={() => updateSettings({ showQrMatrix: !settings.showQrMatrix })}
                  />
                  <VFCheckbox
                    label={tr('Include Back Side', 'पीछे का भाग शामिल करें')}
                    checked={settings.includeBackSide}
                    onChange={() => updateSettings({ includeBackSide: !settings.includeBackSide })}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
                  <VFInput
                    label={tr('Validity Label', 'वैधता लेबल')}
                    value={settings.validLabel}
                    onChange={(e) => updateSettings({ validLabel: e.target.value })}
                  />
                  <VFInput
                    label={tr('Return Notice (Back Side)', 'वापसी सूचना (पीछे)')}
                    value={settings.returnNote}
                    onChange={(e) => updateSettings({ returnNote: e.target.value })}
                  />
                </div>
              </VFCard>
            </div>

            <div className="lg:col-span-5">
              <VFCard
                title={tr('Live Card Preview (CR80)', 'लाइव कार्ड पूर्वावलोकन (CR80)')}
                className="rounded-[4px] border-border/80 bg-card shadow-xs"
                bodyClassName="p-4 bg-slate-50/60"
              >
                {renderCardPreview(
                  allStudents[0] ?? {
                    id: 'sample',
                    full_name: 'Aanya Sharma',
                    admission_number: 'ADM-2026-102',
                    current_roll_number: '02',
                    class_section_label: '10-A',
                    avatar_url: '',
                  },
                )}
              </VFCard>
            </div>
          </div>
        )}
      </div>

      {/* Single Student ID Card Preview Drawer */}
      <VFDrawer
        isOpen={Boolean(previewStudent)}
        onClose={() => setPreviewStudent(null)}
        title={previewStudent?.full_name || tr('ID Card Preview', 'आईडी कार्ड पूर्वावलोकन')}
        description={
          previewStudent
            ? `${previewStudent.admission_number} · Class ${previewStudent.class_section_label}`
            : ''
        }
        className="max-w-lg"
        bodyClassName="p-5 bg-slate-50/60"
        footerActions={
          previewStudent ? (
            <div className="flex items-center justify-end gap-2 w-full">
              <VFButton
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                onClick={() => setPreviewStudent(null)}
              >
                {tr('Close', 'बंद करें')}
              </VFButton>
              <VFButton
                size="sm"
                className="rounded-[4px] font-bold"
                leftIcon={<Printer className="h-3.5 w-3.5" />}
                onClick={() => handlePrintCards([previewStudent])}
              >
                {tr('Print / Save PDF', 'प्रिंट / PDF सहेजें')}
              </VFButton>
            </div>
          ) : undefined
        }
      >
        {previewStudent && renderCardPreview(previewStudent)}
      </VFDrawer>
    </VFPageContainer>
  );
}
