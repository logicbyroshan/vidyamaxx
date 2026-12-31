import * as React from 'react';
import {
  VFAvatar,
  VFBadge,
  VFButton,
  VFCheckbox,
  VFConfirmDialog,
  VFDataTable,
  VFDrawer,
  VFInput,
  VFPageContainer,
  VFPersonPhoto,
  VFSelect,
  VFTabs,
} from '@vidyafloww/ui';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  Eye,
  Link2,
  Printer,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { showToast } from '../layouts/ToastContainer';
import { apiClient } from '@vidyafloww/api';
import { isHttpsUrl } from '@vidyafloww/utils';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import {
  type AdarshIdCardRecord,
  type IdCardStage,
  mapAdarshApiPayload,
  parseAdarshCsv,
  useAdarshConfig,
  useAdarshIdCards,
} from '../lib/adarshIdCards';
import { escapeHtml, printHtmlViaIframe } from '../components/profile/types';

type IdCardThemeId = 'navy' | 'saffron' | 'minimal';

const THEME_PRESETS: Array<{
  id: IdCardThemeId;
  name: string;
  hdrBg: string;
  hdrAccent: string;
  tagBg: string;
  roleColor: string;
}> = [
  { id: 'navy', name: 'Classic Navy', hdrBg: '#0f172a', hdrAccent: '#ea580c', tagBg: '#ea580c', roleColor: '#c2410c' },
  { id: 'saffron', name: 'Heritage Saffron', hdrBg: '#c2410c', hdrAccent: '#0f172a', tagBg: '#0f172a', roleColor: '#9a3412' },
  { id: 'minimal', name: 'Minimal Slate', hdrBg: '#1e293b', hdrAccent: '#64748b', tagBg: '#334155', roleColor: '#334155' },
];

const STAGE_META: Record<
  IdCardStage,
  { en: string; hi: string; badge: 'warning' | 'info' | 'primary' | 'success' }
> = {
  pending: { en: 'Pending', hi: 'लंबित', badge: 'warning' },
  verified: { en: 'Verified', hi: 'सत्यापित', badge: 'info' },
  approved: { en: 'Approved', hi: 'स्वीकृत', badge: 'primary' },
  printed: { en: 'Printed', hi: 'प्रिंटेड', badge: 'success' },
};

const STAGES: IdCardStage[] = ['pending', 'verified', 'approved', 'printed'];

function buildBarcodeBars(code: string): Array<{ x: number; width: number; draw: boolean }> {
  const seed = code || 'ADARSH-001';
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

function renderCr80PrintHtml(
  cards: AdarshIdCardRecord[],
  schoolName: string,
  activeSession: string,
  themeId: IdCardThemeId,
): string {
  const preset = THEME_PRESETS.find((t) => t.id === themeId) ?? THEME_PRESETS[0];
  const body = cards
    .map((s) => {
      const bars = buildBarcodeBars(s.admission_number);
      const totalW = bars.length > 0 ? bars[bars.length - 1].x + bars[bars.length - 1].width : 100;
      const barRects = bars
        .filter((b) => b.draw)
        .map((b) => `<rect x="${b.x.toFixed(1)}" y="0" width="${b.width.toFixed(1)}" height="20" fill="#0f172a"/>`)
        .join('');
      const initials = (s.full_name || 'ST')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || '')
        .join('');
      return `
        <div class="card">
          <div class="hdr" style="background:${preset.hdrBg};border-bottom:3px solid ${preset.hdrAccent};">
            <div>
              <div class="school">${escapeHtml(schoolName)}</div>
              <div class="sub">Adarsh Pro Panel · ${escapeHtml(activeSession)}</div>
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
              <div class="cls" style="color:${preset.roleColor};">Class ${escapeHtml(s.class_label)}-${escapeHtml(s.section_label)}</div>
              <div class="meta">
                <div><div class="k">Adm No.</div><div class="v">${escapeHtml(s.admission_number)}</div></div>
                <div><div class="k">Roll No.</div><div class="v">${escapeHtml(s.roll_number)}</div></div>
              </div>
            </div>
          </div>
          <div class="ftr">
            <span class="code">${escapeHtml(s.admission_number)}</span>
            <svg width="${Math.min(totalW, 130).toFixed(0)}" height="20" viewBox="0 0 ${totalW.toFixed(1)} 20">${barRects}</svg>
          </div>
        </div>`;
    })
    .join('');

  return `
    <style>
      @page { size: A4 portrait; margin: 10mm; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      body { margin: 0; font-family: "Anek Devanagari", Arial, sans-serif; color: #0f172a; }
      .grid { display: grid; grid-template-columns: repeat(2, 85.6mm); gap: 8mm; justify-content: center; }
      .card { width: 85.6mm; height: 54mm; border: 1px solid #cbd5e1; border-radius: 3px; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between; page-break-inside: avoid; }
      .hdr { padding: 5px 8px; color: #fff; display: flex; justify-content: space-between; align-items: center; }
      .school { font-size: 9px; font-weight: 800; line-height: 1.1; }
      .sub { font-size: 6.5px; color: #cbd5e1; }
      .tag { font-size: 6.5px; font-weight: 800; padding: 2px 5px; border-radius: 2px; color: #fff; }
      .body { flex: 1; display: flex; align-items: center; gap: 8px; padding: 6px 8px; }
      .avatar { width: 17mm; height: 21mm; border: 1px solid #cbd5e1; border-radius: 2px; overflow: hidden; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 10px; background: #f1f5f9; flex-shrink: 0; }
      .avatar img { width: 100%; height: 100%; object-fit: cover; }
      .info { min-width: 0; flex: 1; }
      .name { font-size: 10px; font-weight: 800; }
      .cls { font-size: 8px; font-weight: 700; margin-top: 1px; }
      .meta { display: flex; gap: 10px; margin-top: 4px; }
      .k { font-size: 6px; text-transform: uppercase; color: #64748b; font-weight: 700; }
      .v { font-size: 8px; font-family: monospace; font-weight: 700; }
      .ftr { padding: 3px 8px; border-top: 1px solid #e2e8f0; background: #f8fafc; display: flex; align-items: center; justify-content: space-between; }
      .code { font-size: 7px; font-family: monospace; font-weight: 700; }
    </style>
    <div class="grid">${body}</div>
  `;
}

export default function IdCards() {
  const member = useGlobalStore((s) => s.activeMembership);
  const profileSchoolName = useGlobalStore((s) => s.schoolProfile?.name);
  const schoolName = member?.school_name || profileSchoolName || 'AdarshFlow School';
  const activeSession = useGlobalStore((s) => s.activeSession) || '2026-27';
  const schoolId = member?.school_id || 'default';

  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);

  const [cards, setCards] = useAdarshIdCards(schoolId);
  const [panelConfig, setPanelConfig] = useAdarshConfig(schoolId);

  const [stage, setStage] = React.useState<IdCardStage>('pending');
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [themeId, setThemeId] = React.useState<IdCardThemeId>('navy');

  // Reused single drawer: Connect Adarsh Pro Panel / Preview CR80 Card
  const [drawerMode, setDrawerMode] = React.useState<'connect' | 'preview' | null>(null);
  const [previewCard, setPreviewCard] = React.useState<AdarshIdCardRecord | null>(null);
  const [syncing, setSyncing] = React.useState(false);

  // Draft connection form inside drawer
  const [apiUrlDraft, setApiUrlDraft] = React.useState(panelConfig.apiUrl);
  const [schoolCodeDraft, setSchoolCodeDraft] = React.useState(panelConfig.schoolCode);
  const [apiKeyDraft, setApiKeyDraft] = React.useState(panelConfig.apiKey);
  const csvInputRef = React.useRef<HTMLInputElement | null>(null);

  // Confirmation modal for stage changes / delete / clear
  const [confirmState, setConfirmState] = React.useState<{
    title: string;
    description: string;
    confirmLabel: string;
    variant?: 'primary' | 'danger';
    onConfirm: () => void;
  } | null>(null);

  React.useEffect(() => {
    setSelectedIds([]);
  }, [stage]);

  // Hydrate live active students + server-persisted ID card stages on mount
  React.useEffect(() => {
    if (!member?.school_id) return;
    let cancelled = false;
    apiClient
      .get<{
        results?: Array<{
          id: string;
          full_name: string;
          admission_number: string;
          current_roll_number?: string;
          class_section_label?: string;
          avatar_url?: string;
          stage?: IdCardStage;
          source?: string;
          updated_at?: string;
        }>;
      }>('/students/id-cards/')
      .then((res) => {
        if (cancelled) return;
        const rows = res.data?.results ?? [];
        if (rows.length > 0) {
          const mapped: AdarshIdCardRecord[] = rows.map((r) => {
            const label = String(r.class_section_label || '');
            const [cls, sec] = label.includes('-') ? label.split('-') : [label, ''];
            return {
              id: r.id,
              full_name: r.full_name,
              admission_number: r.admission_number,
              class_label: cls || '',
              section_label: sec || '',
              roll_number: r.current_roll_number || '',
              avatar_url: r.avatar_url || '',
              stage: r.stage || 'pending',
              source: r.source === 'adarsh_csv' ? 'adarsh_csv' : 'adarsh_api',
              updated_at: r.updated_at || new Date().toISOString(),
            };
          });
          setCards(mapped);
        }
      })
      .catch(() => {
        // Keep existing cached view if backend is unreachable or role-restricted
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [member?.school_id]);

  const stageCounts = React.useMemo(() => {
    const map: Record<IdCardStage, number> = { pending: 0, verified: 0, approved: 0, printed: 0 };
    cards.forEach((c) => {
      map[c.stage] += 1;
    });
    return map;
  }, [cards]);

  const stageRows = React.useMemo(
    () => cards.filter((c) => c.stage === stage),
    [cards, stage],
  );

  const moveCardsToStage = (ids: string[], nextStage: IdCardStage) => {
    const now = new Date().toISOString();
    setCards(
      cards.map((c) =>
        ids.includes(c.id) ? { ...c, stage: nextStage, updated_at: now } : c,
      ),
    );
    setSelectedIds([]);
    setConfirmState(null);
    // Persist workflow stage changes for backend UUID student records
    const uuidIds = ids.filter((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id));
    if (uuidIds.length > 0) {
      Promise.allSettled(
        uuidIds.map((studentId) =>
          apiClient.patch(`/students/id-cards/${studentId}/`, { stage: nextStage }),
        ),
      ).catch(() => {});
    }
    showToast({ type: 'success', title: `${ids.length} ${tr('card(s) moved to', 'कार्ड स्थानांतरित:')} ${hi ? STAGE_META[nextStage].hi : STAGE_META[nextStage].en}` });
  };

  const deleteCard = (id: string) => {
    setCards(cards.filter((c) => c.id !== id));
    setSelectedIds((prev) => prev.filter((x) => x !== id));
    setConfirmState(null);
    showToast({ type: 'success', title: tr('Record removed', 'रिकॉर्ड हटाया गया') });
  };

  const printAndMark = (list: AdarshIdCardRecord[], markPrinted = true) => {
    if (list.length === 0) return;
    printHtmlViaIframe(
      renderCr80PrintHtml(list, schoolName, activeSession, themeId),
      `Identity Cards - Adarsh Pro Panel`,
    );
    if (markPrinted) {
      moveCardsToStage(
        list.map((c) => c.id),
        'printed',
      );
    }
  };

  const handleImportCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseAdarshCsv(String(reader.result || ''));
      if (parsed.length === 0) {
        showToast({ type: 'error', title: tr('No valid rows found in CSV.', 'CSV में कोई मान्य पंक्ति नहीं मिली।') });
        return;
      }
      // Merge by admission_number so existing stage progress stays clean
      const byAdm = new Map(cards.map((c) => [c.admission_number.toLowerCase(), c]));
      parsed.forEach((p) => {
        const key = p.admission_number.toLowerCase();
        byAdm.set(key, p);
      });
      setCards(Array.from(byAdm.values()));
      setPanelConfig({ ...panelConfig, lastSyncedAt: new Date().toISOString() });
      setDrawerMode(null);
      showToast({ type: 'success', title: `${parsed.length} ${tr('Adarsh Pro Panel records imported', 'रिकॉर्ड इम्पोर्ट हुए')}` });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const downloadSampleCsv = () => {
    const sample =
      'full_name,admission_number,class,section,roll_number,status,photo_url\n' +
      'Aarav Sharma,ADP-2026-001,10,A,01,pending,\n' +
      'Ananya Verma,ADP-2026-002,10,A,02,verified,\n' +
      'Rohan Patel,ADP-2026-003,10,B,03,approved,\n' +
      'Meera Joshi,ADP-2026-004,10,B,04,printed,\n';
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = 'adarsh_pro_panel_sample.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  };

  const handleApiSync = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = apiUrlDraft.trim();
    if (!url || !isHttpsUrl(url)) {
      showToast({ type: 'error', title: tr('Enter a valid HTTPS Adarsh Pro Panel API URL.', 'मान्य HTTPS Adarsh Pro Panel API URL दर्ज करें।') });
      return;
    }
    setSyncing(true);
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (apiKeyDraft.trim()) headers.Authorization = `Bearer ${apiKeyDraft.trim()}`;
      if (schoolCodeDraft.trim()) headers['X-School-Code'] = schoolCodeDraft.trim();

      const resp = await fetch(url, { headers });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      const mapped = mapAdarshApiPayload(json);
      if (mapped.length === 0) {
        showToast({ type: 'error', title: tr('API returned no ID card records.', 'API से कोई रिकॉर्ड नहीं मिला।') });
        return;
      }
      setCards(mapped);
      setPanelConfig({
        apiUrl: url,
        schoolCode: schoolCodeDraft.trim(),
        apiKey: apiKeyDraft.trim(),
        lastSyncedAt: new Date().toISOString(),
      });
      setDrawerMode(null);
      showToast({ type: 'success', title: `${mapped.length} ${tr('records synced from Adarsh Pro Panel', 'रिकॉर्ड सिंक हुए')}` });
    } catch {
      showToast({ type: 'error', title: tr(
          'Could not reach Adarsh Pro Panel API. Check the URL/CORS or import CSV instead.',
          'Adarsh Pro Panel API से कनेक्ट नहीं हो सका। URL/CORS जाँचें या CSV इम्पोर्ट करें।',
        ) });
    } finally {
      setSyncing(false);
    }
  };

  const toggleSelect = (id: string) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  const nextStageOf: Partial<Record<IdCardStage, IdCardStage>> = {
    pending: 'verified',
    verified: 'approved',
    approved: 'printed',
  };

  const prevStageOf: Partial<Record<IdCardStage, IdCardStage>> = {
    verified: 'pending',
    approved: 'verified',
  };

  // Standard universal column rule: Photo -> Name -> ID -> Class -> Section -> Roll -> Status -> Action
  const columns = [
    {
      header: '',
      accessorKey: 'select',
      sortable: false,
      width: 40,
      align: 'center' as const,
      cell: (r: AdarshIdCardRecord) => (
        <VFCheckbox
          label=""
          checked={selectedIds.includes(r.id)}
          onChange={() => toggleSelect(r.id)}
        />
      ),
    },
    {
      header: tr('Photo', 'फ़ोटो'),
      accessorKey: 'avatar_url',
      width: '64px',
      align: 'center' as const,
      sortable: false,
      cell: (r: AdarshIdCardRecord) => (
        <VFPersonPhoto
          src={r.avatar_url || undefined}
          name={r.full_name}
          size="sm"
        />
      ),
    },
    {
      header: tr('Student Name', 'छात्र का नाम'),
      accessorKey: 'full_name',
      cell: (r: AdarshIdCardRecord) => (
        <button
          type="button"
          onClick={() => {
            setPreviewCard(r);
            setDrawerMode('preview');
          }}
          className="text-left text-xs font-semibold text-slate-900 hover:underline cursor-pointer truncate max-w-[200px] block"
        >
          {r.full_name}
        </button>
      ),
    },
    {
      header: tr('Adm No.', 'प्रवेश क्र.'),
      accessorKey: 'admission_number',
      cell: (r: AdarshIdCardRecord) => (
        <span className="font-mono text-xs text-slate-700">{r.admission_number}</span>
      ),
    },
    {
      header: tr('Class', 'कक्षा'),
      accessorKey: 'class_label',
      align: 'center' as const,
      cell: (r: AdarshIdCardRecord) => (
        <span className="text-xs text-slate-800">{r.class_label}</span>
      ),
    },
    {
      header: tr('Section', 'सेक्शन'),
      accessorKey: 'section_label',
      align: 'center' as const,
      cell: (r: AdarshIdCardRecord) => (
        <span className="font-mono text-xs text-slate-700">{r.section_label}</span>
      ),
    },
    {
      header: tr('Roll No.', 'रोल नं.'),
      accessorKey: 'roll_number',
      align: 'center' as const,
      cell: (r: AdarshIdCardRecord) => (
        <span className="font-mono text-xs text-slate-700">{r.roll_number}</span>
      ),
    },
    {
      header: tr('Status', 'स्थिति'),
      accessorKey: 'stage',
      align: 'center' as const,
      cell: (r: AdarshIdCardRecord) => (
        <VFBadge variant={STAGE_META[r.stage].badge} className="rounded-[3px] text-[10px]">
          {hi ? STAGE_META[r.stage].hi : STAGE_META[r.stage].en}
        </VFBadge>
      ),
    },
    {
      header: tr('Action', 'कार्य'),
      accessorKey: 'action',
      align: 'right' as const,
      sortable: false,
      cell: (r: AdarshIdCardRecord) => {
        const nextSt = nextStageOf[r.stage];
        const prevSt = prevStageOf[r.stage];
        return (
          <div className="inline-flex items-center gap-1">
            <VFButton
              size="icon"
              variant="outline"
              className="h-7 w-7 rounded-[4px]"
              title={tr('Preview Card', 'कार्ड देखें')}
              onClick={() => {
                setPreviewCard(r);
                setDrawerMode('preview');
              }}
            >
              <Eye className="h-3.5 w-3.5" />
            </VFButton>

            {prevSt && (
              <VFButton
                size="icon"
                variant="outline"
                className="h-7 w-7 rounded-[4px]"
                title={tr('Move Back', 'पिछले चरण में भेजें')}
                onClick={() =>
                  setConfirmState({
                    title: `${tr('Move back to', 'वापस भेजें:')} ${hi ? STAGE_META[prevSt].hi : STAGE_META[prevSt].en}?`,
                    description: `${r.full_name} (${r.admission_number})`,
                    confirmLabel: tr('Move Back', 'वापस भेजें'),
                    onConfirm: () => moveCardsToStage([r.id], prevSt),
                  })
                }
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </VFButton>
            )}

            {r.stage === 'pending' && (
              <VFButton
                size="sm"
                className="h-7 rounded-[4px] text-[11px] font-bold"
                leftIcon={<ShieldCheck className="h-3 w-3" />}
                onClick={() =>
                  setConfirmState({
                    title: tr('Verify ID Card?', 'आईडी कार्ड सत्यापित करें?'),
                    description: `${r.full_name} (${r.admission_number})`,
                    confirmLabel: tr('Verify', 'सत्यापित करें'),
                    onConfirm: () => moveCardsToStage([r.id], 'verified'),
                  })
                }
              >
                {tr('Verify', 'सत्यापित')}
              </VFButton>
            )}

            {r.stage === 'verified' && (
              <VFButton
                size="sm"
                className="h-7 rounded-[4px] text-[11px] font-bold"
                leftIcon={<CheckCircle2 className="h-3 w-3" />}
                onClick={() =>
                  setConfirmState({
                    title: tr('Approve for Printing?', 'प्रिंट हेतु स्वीकृत करें?'),
                    description: `${r.full_name} (${r.admission_number})`,
                    confirmLabel: tr('Approve', 'स्वीकृत करें'),
                    onConfirm: () => moveCardsToStage([r.id], 'approved'),
                  })
                }
              >
                {tr('Approve', 'स्वीकृत')}
              </VFButton>
            )}

            {r.stage === 'approved' && (
              <VFButton
                size="sm"
                className="h-7 rounded-[4px] text-[11px] font-bold"
                leftIcon={<Printer className="h-3 w-3" />}
                onClick={() =>
                  setConfirmState({
                    title: tr('Print & Mark Printed?', 'प्रिंट कर पूर्ण चिह्नित करें?'),
                    description: `${r.full_name} (${r.admission_number})`,
                    confirmLabel: tr('Print Card', 'प्रिंट करें'),
                    onConfirm: () => printAndMark([r], true),
                  })
                }
              >
                {tr('Print', 'प्रिंट')}
              </VFButton>
            )}

            {r.stage === 'printed' && (
              <VFButton
                size="sm"
                variant="outline"
                className="h-7 rounded-[4px] text-[11px] font-bold"
                leftIcon={<Printer className="h-3 w-3" />}
                onClick={() => printAndMark([r], false)}
              >
                {tr('Reprint', 'पुनः प्रिंट')}
              </VFButton>
            )}

            {r.stage === 'pending' && !nextSt && null}
            {r.stage === 'pending' && (
              <VFButton
                size="icon"
                variant="outline"
                className="h-7 w-7 rounded-[4px] text-destructive"
                title={tr('Remove', 'हटाएँ')}
                onClick={() =>
                  setConfirmState({
                    title: tr('Remove Record?', 'रिकॉर्ड हटाएँ?'),
                    description: `${r.full_name} (${r.admission_number})`,
                    confirmLabel: tr('Remove', 'हटाएँ'),
                    variant: 'danger',
                    onConfirm: () => deleteCard(r.id),
                  })
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
              </VFButton>
            )}
          </div>
        );
      },
    },
  ];

  const batchNextStage = nextStageOf[stage];
  const selectedRecords = stageRows.filter((r) => selectedIds.includes(r.id));

  const stageTabs = (
    <VFTabs
      variant="pills"
      activeTabId={stage}
      onTabChange={(id) => setStage(id as IdCardStage)}
      items={STAGES.map((st) => ({
        id: st,
        label: hi ? STAGE_META[st].hi : STAGE_META[st].en,
        badge: stageCounts[st],
      }))}
    />
  );

  const renderCardPreview = (student: AdarshIdCardRecord) => {
    const preset = THEME_PRESETS.find((p) => p.id === themeId) ?? THEME_PRESETS[0];
    const bars = buildBarcodeBars(student.admission_number);
    const totalW = bars.length > 0 ? bars[bars.length - 1].x + bars[bars.length - 1].width : 100;
    return (
      <div className="rounded-[4px] border border-border bg-white overflow-hidden shadow-xs">
        <div
          className="px-4 py-2.5 text-white flex items-center justify-between"
          style={{ backgroundColor: preset.hdrBg, borderBottom: `3px solid ${preset.hdrAccent}` }}
        >
          <div className="min-w-0">
            <p className="text-xs font-black truncate">{schoolName}</p>
            <p className="text-[10px] text-slate-300">Adarsh Pro Panel · {activeSession}</p>
          </div>
          <span
            className="px-2 py-0.5 rounded-[3px] text-[9px] font-black uppercase"
            style={{ backgroundColor: preset.tagBg }}
          >
            {tr('Student', 'छात्र')}
          </span>
        </div>
        <div className="p-4 flex items-center gap-3.5">
          <VFAvatar
            src={student.avatar_url || undefined}
            fallback={student.full_name}
            className="h-20 w-16 rounded-[4px] border border-border bg-slate-100 text-lg font-black shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-1 text-xs">
            <p className="text-sm font-black text-foreground truncate">{student.full_name}</p>
            <p className="font-bold" style={{ color: preset.roleColor }}>
              Class {student.class_label}-{student.section_label}
            </p>
            <p className="font-mono text-muted-foreground">
              {tr('Adm:', 'प्रवेश:')} <strong className="text-foreground">{student.admission_number}</strong> · {tr('Roll:', 'रोल:')} <strong className="text-foreground">{student.roll_number}</strong>
            </p>
            <VFBadge variant={STAGE_META[student.stage].badge} className="rounded-[3px] text-[10px]">
              {hi ? STAGE_META[student.stage].hi : STAGE_META[student.stage].en}
            </VFBadge>
          </div>
        </div>
        <div className="px-4 py-2 bg-slate-50 border-t border-border flex items-center justify-between">
          <span className="text-[10px] font-mono font-bold text-foreground">{student.admission_number}</span>
          <svg viewBox={`0 0 ${totalW} 20`} className="h-5 w-28" aria-label="Barcode">
            {bars.filter((b) => b.draw).map((b) => (
              <rect key={b.x} x={b.x} y={0} width={b.width} height={20} fill="#0f172a" />
            ))}
          </svg>
        </div>
      </div>
    );
  };

  return (
    <VFPageContainer className="overflow-hidden">
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <VFDataTable
          topBar={
            <>
              {stageTabs}
              <div className="flex items-center gap-2 flex-wrap">
                {selectedRecords.length > 0 && batchNextStage && (
                  <VFButton
                    size="sm"
                    className="h-8 rounded-[4px] font-bold"
                    leftIcon={
                      stage === 'approved' ? (
                        <Printer className="h-3.5 w-3.5" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )
                    }
                    onClick={() =>
                      setConfirmState({
                        title:
                          stage === 'approved'
                            ? `${tr('Print & mark printed', 'प्रिंट करें')} (${selectedRecords.length})?`
                            : `${tr('Move selected to', 'चयनित को भेजें:')} ${hi ? STAGE_META[batchNextStage].hi : STAGE_META[batchNextStage].en}?`,
                        description: `${selectedRecords.length} ${tr('selected card(s)', 'चयनित कार्ड')}`,
                        confirmLabel:
                          stage === 'approved' ? tr('Print All', 'सभी प्रिंट करें') : tr('Confirm', 'पुष्टि करें'),
                        onConfirm: () =>
                          stage === 'approved'
                            ? printAndMark(selectedRecords, true)
                            : moveCardsToStage(
                                selectedRecords.map((r) => r.id),
                                batchNextStage,
                              ),
                      })
                    }
                  >
                    {stage === 'pending'
                      ? `${tr('Verify', 'सत्यापित')} (${selectedRecords.length})`
                      : stage === 'verified'
                        ? `${tr('Approve', 'स्वीकृत')} (${selectedRecords.length})`
                        : `${tr('Print', 'प्रिंट')} (${selectedRecords.length})`}
                  </VFButton>
                )}
                <VFButton
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-[4px]"
                  leftIcon={<Link2 className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setApiUrlDraft(panelConfig.apiUrl);
                    setSchoolCodeDraft(panelConfig.schoolCode);
                    setApiKeyDraft(panelConfig.apiKey);
                    setDrawerMode('connect');
                  }}
                >
                  {tr('Adarsh Pro Panel', 'Adarsh Pro Panel')}
                </VFButton>
              </div>
            </>
          }
          columns={columns}
          data={stageRows}
          emptyTitle={`${tr('No cards in', 'इस चरण में कोई कार्ड नहीं:')} ${hi ? STAGE_META[stage].hi : STAGE_META[stage].en}`}
          emptyDescription={
            cards.length === 0
              ? tr(
                  'Connect Adarsh Pro Panel API or import its CSV export to load identity card records.',
                  'पहचान पत्र लोड करने के लिए Adarsh Pro Panel API जोड़ें या CSV इम्पोर्ट करें।',
                )
              : tr('Move cards into this stage from the previous tab.', 'पिछले चरण से कार्ड इस सूची में स्थानांतरित करें।')
          }
          filterPlaceholder={tr('Search name, admission no., class...', 'नाम, प्रवेश क्र., कक्षा खोजें...')}
        />
      </div>

      {/* Reused Single Drawer: Adarsh Pro Panel Source / Card Preview */}
      <VFDrawer
        isOpen={drawerMode !== null}
        onClose={() => setDrawerMode(null)}
        title={
          drawerMode === 'connect'
            ? tr('Adarsh Pro Panel Data Source', 'Adarsh Pro Panel डेटा स्रोत')
            : previewCard?.full_name || tr('ID Card Preview', 'आईडी कार्ड प्रीव्यू')
        }
        description={
          drawerMode === 'connect'
            ? tr(
                'ID Card records come strictly from Adarsh Pro Panel (CSV export or live API).',
                'आईडी कार्ड रिकॉर्ड केवल Adarsh Pro Panel से लिए जाते हैं।',
              )
            : previewCard
              ? `${previewCard.admission_number} · Class ${previewCard.class_label}-${previewCard.section_label}`
              : ''
        }
        className="max-w-lg"
        bodyClassName="p-5 bg-slate-50/40"
        footerActions={
          drawerMode === 'preview' && previewCard ? (
            <div className="flex items-center justify-end gap-2 w-full">
              <VFButton variant="outline" size="sm" className="rounded-[4px]" onClick={() => setDrawerMode(null)}>
                {tr('Close', 'बंद करें')}
              </VFButton>
              <VFButton
                size="sm"
                className="rounded-[4px] font-bold"
                leftIcon={<Printer className="h-3.5 w-3.5" />}
                onClick={() =>
                  printAndMark([previewCard], previewCard.stage === 'approved')
                }
              >
                {tr('Print Card', 'कार्ड प्रिंट करें')}
              </VFButton>
            </div>
          ) : undefined
        }
      >
        {drawerMode === 'connect' && (
          <div className="space-y-2.5">
            {/* CSV Import */}
            <div className="p-4 rounded-[4px] border border-border bg-white space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                {tr('Import Adarsh Pro Panel CSV Export', 'Adarsh Pro Panel CSV इम्पोर्ट करें')}
              </p>
              <p className="text-xs text-muted-foreground">
                {tr(
                  'Columns: full_name, admission_number, class, section, roll_number, status (pending/verified/approved/printed), photo_url',
                  'कॉलम: full_name, admission_number, class, section, roll_number, status, photo_url',
                )}
              </p>
              <input ref={csvInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleImportCsv} />
              <div className="flex flex-wrap gap-2">
                <VFButton
                  size="sm"
                  className="h-8 rounded-[4px] font-bold"
                  leftIcon={<Upload className="h-3.5 w-3.5" />}
                  onClick={() => csvInputRef.current?.click()}
                >
                  {tr('Upload CSV', 'CSV अपलोड करें')}
                </VFButton>
                <VFButton
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-[4px]"
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                  onClick={downloadSampleCsv}
                >
                  {tr('Sample CSV', 'नमूना CSV')}
                </VFButton>
              </div>
            </div>

            {/* Live API Sync */}
            <form onSubmit={(e) => void handleApiSync(e)} className="p-4 rounded-[4px] border border-border bg-white space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                {tr('Live API Connection (Optional)', 'लाइव API कनेक्शन (वैकल्पिक)')}
              </p>
              <VFInput
                label={tr('API Endpoint URL', 'API URL')}
                value={apiUrlDraft}
                onChange={(e) => setApiUrlDraft(e.target.value)}
                placeholder="https://.../api/id-cards"
                className="font-mono text-xs"
              />
              <VFInput
                label={tr('School Code', 'स्कूल कोड')}
                value={schoolCodeDraft}
                onChange={(e) => setSchoolCodeDraft(e.target.value)}
                placeholder="SCH-001"
                className="font-mono text-xs"
              />
              <VFInput
                type="password"
                label={tr('API Key (stored locally only)', 'API Key')}
                value={apiKeyDraft}
                onChange={(e) => setApiKeyDraft(e.target.value)}
                placeholder="••••••••"
                className="font-mono text-xs"
              />
              <VFButton
                type="submit"
                size="sm"
                className="w-full h-8 rounded-[4px] font-bold"
                disabled={syncing}
              >
                {syncing ? tr('Syncing...', 'सिंक हो रहा है...') : tr('Sync from Adarsh Pro Panel', 'Adarsh Pro से सिंक करें')}
              </VFButton>
            </form>

            {cards.length > 0 && (
              <div className="p-3.5 rounded-[4px] border border-border bg-white flex items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">
                  {cards.length} {tr('records loaded', 'रिकॉर्ड लोड')}
                </span>
                <VFButton
                  variant="outline"
                  size="sm"
                  className="h-7 rounded-[4px] text-destructive"
                  onClick={() =>
                    setConfirmState({
                      title: tr('Clear All Adarsh Pro Data?', 'सभी रिकॉर्ड हटाएँ?'),
                      description: `${cards.length} ${tr('records will be removed from this view.', 'रिकॉर्ड हट जाएँगे।')}`,
                      confirmLabel: tr('Clear All', 'सभी हटाएँ'),
                      variant: 'danger',
                      onConfirm: () => {
                        setCards([]);
                        setDrawerMode(null);
                        setConfirmState(null);
                        showToast({ type: 'success', title: tr('Cleared all ID card records', 'सभी रिकॉर्ड हटाए गए') });
                      },
                    })
                  }
                >
                  {tr('Clear Data', 'डेटा साफ़ करें')}
                </VFButton>
              </div>
            )}
          </div>
        )}

        {drawerMode === 'preview' && previewCard && (
          <div className="space-y-2.5">
            <VFSelect
              size="sm"
              label={tr('Card Theme', 'कार्ड थीम')}
              value={themeId}
              onChange={(e) => setThemeId(String(e.target.value) as IdCardThemeId)}
              options={THEME_PRESETS.map((p) => ({ value: p.id, label: p.name }))}
            />
            {renderCardPreview(previewCard)}
          </div>
        )}
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || tr('Confirm', 'पुष्टि करें')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
        variant={confirmState?.variant || 'primary'}
        onConfirm={() => confirmState?.onConfirm()}
      />
    </VFPageContainer>
  );
}
