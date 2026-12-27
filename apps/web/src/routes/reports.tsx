import * as React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import {
  VFPageContainer,
  VFPageToolbar,
  VFCard,
  VFStatCard,
  VFSearchBar,
  VFButton,
  VFBadge,
  VFDrawer,
  VFInput,
  VFSelect,
  VFEmptyState,
  VFTabs,
  VFTable,
  VFTableHead,
  VFTableBody,
  VFTableRow,
  VFTableHeaderCell,
  VFTableCell,
  cn,
} from '@vidyafloww/ui';
import {
  Landmark,
  ShieldCheck,
  FileSpreadsheet,
  Download,
  Printer,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Plus,
  ClipboardList,
  Scale,
  Building2,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { API_ENDPOINTS, ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { escapeCsvCell, escapeHtml } from '@vidyafloww/utils';

export const Route = createFileRoute('/reports')({
  component: ReportsPage,
});

type ReportTab = 'udise' | 'cbse' | 'mpbse' | 'rte' | 'filings';

interface StatutoryColumn {
  key: string;
  label: string;
}

interface StatutoryPack {
  id: string;
  code: string;
  group: 'udise' | 'cbse' | 'mpbse' | 'rte';
  authority: string;
  title: string;
  description: string;
  row_count: number;
  readiness_pct: number;
  missing_fields: string[];
  columns: StatutoryColumn[];
  rows: Record<string, string | number | null | undefined>[];
}

interface StatutorySummary {
  school_name: string;
  school_code: string;
  school_board: string;
  affiliation_number: string;
  udise_code: string;
  board_school_code: string;
  medium_of_instruction: string;
  city: string;
  state: string;
  pincode: string;
  principal_name: string;
  total_active_students: number;
  total_staff: number;
  ptr_ratio: string;
  rte_count: number;
  rte_pct: number;
  verified_filings_count: number;
  total_filings_count: number;
  avg_readiness_pct: number;
}

interface ComplianceFilingRecord {
  id: string;
  filing_code: string;
  authority_name: string;
  title: string;
  academic_session_label: string;
  submission_status: string;
  reference_number?: string;
  valid_until?: string | null;
  created_at?: string;
}

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8;` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function generatePrintableSheet(
  pack: StatutoryPack,
  summary: StatutorySummary | null,
  activeSession: string,
) {
  const headersHtml = pack.columns
    .map(
      (col) =>
        `<th style="padding:8px 10px;border:1px solid #cbd5e1;background:#f8fafc;text-align:left;font-size:11px;font-weight:700;color:#0f172a;">${escapeHtml(col.label)}</th>`,
    )
    .join('');

  const rowsHtml = pack.rows
    .map(
      (row, idx) =>
        `<tr style="background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">` +
        pack.columns
          .map(
            (col) =>
              `<td style="padding:7px 10px;border:1px solid #e2e8f0;font-size:11px;color:#1e293b;">${escapeHtml(String(row[col.key] ?? '—'))}</td>`,
          )
          .join('') +
        `</tr>`,
    )
    .join('');

  const schoolName = summary?.school_name || 'VidyaFloww Institution';
  const codes = [
    summary?.school_board || 'CBSE',
    summary?.udise_code ? `UDISE+: ${summary.udise_code}` : null,
    summary?.affiliation_number ? `Aff/Rec No: ${summary.affiliation_number}` : null,
    summary?.board_school_code ? `School Code: ${summary.board_school_code}` : null,
  ].filter(Boolean).join(' · ');
  const boardLine = codes;
  const locationLine = [summary?.city, summary?.state, summary?.pincode].filter(Boolean).join(', ');
  const generatedAt = new Date().toLocaleString('en-IN');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(pack.code)} — ${escapeHtml(pack.title)}</title>
  <style>
    body { font-family: 'Anek Devanagari', system-ui, -apple-system, sans-serif; margin: 28px; color: #0f172a; }
    .head { border-bottom: 2px solid #c2410c; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
    .school { font-size: 20px; font-weight: 700; margin: 0; }
    .meta { font-size: 11px; color: #475569; margin-top: 3px; }
    .badge { display: inline-block; padding: 2px 8px; font-size: 10px; font-weight: 700; border: 1px solid #c2410c; color: #c2410c; border-radius: 2px; margin-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    .foot { margin-top: 36px; padding-top: 14px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 11px; color: #475569; }
    .sig { width: 190px; border-top: 1px dashed #64748b; text-align: center; padding-top: 6px; margin-top: 38px; font-weight: 700; color: #0f172a; }
    @media print { body { margin: 14px; } }
  </style>
</head>
<body>
  <div class="head">
    <div>
      <span class="badge">${escapeHtml(pack.authority)} · ${escapeHtml(pack.code)}</span>
      <h1 class="school">${escapeHtml(schoolName)}</h1>
      <div class="meta">${escapeHtml(boardLine)}${locationLine ? ` · ${escapeHtml(locationLine)}` : ''}</div>
      <div style="font-size:14px;font-weight:700;color:#c2410c;margin-top:8px;">${escapeHtml(pack.title)}</div>
    </div>
    <div class="meta" style="text-align:right;line-height:1.5;">
      <div><strong>Session:</strong> ${escapeHtml(activeSession)}</div>
      <div><strong>Generated:</strong> ${escapeHtml(generatedAt)}</div>
      <div><strong>Records:</strong> ${pack.rows.length} row(s)</div>
      <div><strong>Readiness:</strong> ${pack.readiness_pct}%</div>
    </div>
  </div>
  <table>
    <thead><tr>${headersHtml}</tr></thead>
    <tbody>${rowsHtml || `<tr><td colspan="${pack.columns.length}" style="padding:18px;text-align:center;color:#64748b;">No records available.</td></tr>`}</tbody>
  </table>
  <div class="foot">
    <div>
      <div>Generated from live institutional records · VidyaFloww Statutory Portal</div>
      <div>Readiness Verified at ${escapeHtml(generatedAt)}</div>
    </div>
    <div style="display:flex;gap:32px;">
      <div class="sig">Authorized Signatory / Clerk</div>
      <div class="sig">Principal / Head of School</div>
    </div>
  </div>
</body>
</html>`;
}

function getReadinessColor(pct: number): { bar: string; badge: 'success' | 'warning' | 'danger' } {
  if (pct >= 85) return { bar: 'bg-emerald-600', badge: 'success' };
  if (pct >= 50) return { bar: 'bg-amber-600', badge: 'warning' };
  return { bar: 'bg-rose-600', badge: 'danger' };
}

function ReportsPage() {
  const { authStatus, activeSession, activeMembership, memberships, addNotification } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';

  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const canAccessStatutory =
    effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
    effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) ||
    effectiveRoles.includes(ROLES.PLATFORM_ADMIN) ||
    effectiveRoles.includes(ROLES.PLATFORM_EXECUTIVE);

  const [activeTab, setActiveTab] = React.useState<ReportTab>(() => {
    if (typeof window === 'undefined') return 'udise';
    const v = new URLSearchParams(window.location.search).get('view');
    if (v === 'cbse' || v === 'mpbse' || v === 'rte' || v === 'filings' || v === 'udise') return v;
    return 'udise';
  });

  const [summary, setSummary] = React.useState<StatutorySummary | null>(null);
  const [packs, setPacks] = React.useState<StatutoryPack[]>([]);
  const [selectedPackId, setSelectedPackId] = React.useState<string>('udise_school_profile');
  const [filings, setFilings] = React.useState<ComplianceFilingRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [isDownloadingId, setIsDownloadingId] = React.useState<string | null>(null);

  // Record Compliance Filing drawer state
  const [isFilingOpen, setIsFilingOpen] = React.useState<boolean>(false);
  const [filingCode, setFilingCode] = React.useState<string>('');
  const [authorityName, setAuthorityName] = React.useState<string>('UDISE+ / MoE');
  const [filingTitle, setFilingTitle] = React.useState<string>('');
  const [referenceNo, setReferenceNo] = React.useState<string>('');
  const [filingStatus, setFilingStatus] = React.useState<string>('Compliant & Verified');
  const [validUntil, setValidUntil] = React.useState<string>('');
  const [isSavingFiling, setIsSavingFiling] = React.useState<boolean>(false);

  const notifyRef = React.useRef(addNotification);
  notifyRef.current = addNotification;

  React.useEffect(() => {
    document.title = (isHindi ? 'शासकीय व वैधानिक रिपोर्ट्स' : 'Statutory & Govt. Reports') + ' – VidyaFloww';
  }, [isHindi, t]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('action') === 'new') {
      setActiveTab('filings');
      setIsFilingOpen(true);
    }
  }, []);

  const loadData = React.useCallback(async () => {
    if (!canAccessStatutory) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    try {
      const [statRes, filingsRes] = await Promise.all([
        apiClient.get(API_ENDPOINTS.ANALYTICS.STATUTORY_REPORTS),
        apiClient.get(API_ENDPOINTS.ANALYTICS.COMPLIANCE),
      ]);
      const data = statRes.data?.data ?? statRes.data;
      const nextPacks = Array.isArray(data?.packs) ? (data.packs as StatutoryPack[]) : [];
      setSummary(data?.summary ?? null);
      setPacks(nextPacks);
      setFilings(extractApiList<ComplianceFilingRecord>(filingsRes));
    } catch (err) {
      const status = (err as { status?: number } | null)?.status;
      if (status === 401) return;
      const message = err instanceof Error ? err.message : isHindi ? 'रिपोर्ट्स लोड नहीं हो सकीं।' : 'Unable to load statutory reports.';
      setLoadError(message);
    } finally {
      setIsLoading(false);
    }
  }, [canAccessStatutory, isHindi]);

  React.useEffect(() => {
    if (authStatus !== 'authenticated') return;
    void loadData();
  }, [authStatus, loadData]);

  // Ensure selectedPackId stays aligned with active tab
  const tabPacks = React.useMemo(
    () => (activeTab === 'filings' ? [] : packs.filter((p) => p.group === activeTab)),
    [activeTab, packs],
  );

  React.useEffect(() => {
    if (activeTab === 'filings' || tabPacks.length === 0) return;
    if (!tabPacks.some((p) => p.id === selectedPackId)) {
      setSelectedPackId(tabPacks[0].id);
    }
  }, [activeTab, tabPacks, selectedPackId]);

  const activePack = React.useMemo(
    () => tabPacks.find((p) => p.id === selectedPackId) ?? tabPacks[0] ?? null,
    [tabPacks, selectedPackId],
  );

  const filteredRows = React.useMemo(() => {
    if (!activePack) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activePack.rows;
    return activePack.rows.filter((row) =>
      activePack.columns.some((col) => String(row[col.key] ?? '').toLowerCase().includes(q)),
    );
  }, [activePack, searchQuery]);

  const filteredFilings = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return filings;
    return filings.filter((f) =>
      [f.filing_code, f.authority_name, f.title, f.reference_number ?? '', f.submission_status]
        .some((val) => val.toLowerCase().includes(q)),
    );
  }, [filings, searchQuery]);

  const handleDownloadCsv = async (pack: StatutoryPack) => {
    setIsDownloadingId(pack.id);
    try {
      const res = await apiClient.get(API_ENDPOINTS.ANALYTICS.STATUTORY_REPORTS, {
        params: { pack: pack.id, format: 'csv' },
        responseType: 'blob',
      });
      const csvText = await (res.data as Blob).text();
      downloadBlob(csvText, `${pack.code.toLowerCase()}-${activeSession}.csv`, 'text/csv');
      void apiClient
        .post(API_ENDPOINTS.ANALYTICS.REPORTS, {
          report_code: pack.code,
          domain: 'compliance',
          title: pack.title,
          export_format: 'csv',
          row_count: pack.row_count,
        })
        .catch(() => {});
      notifyRef.current({
        title: isHindi ? 'CSV डाउनलोड हुआ' : 'CSV Downloaded',
        description: `${pack.code} (${pack.row_count} rows)`,
        type: 'success',
      });
    } catch {
      // Fallback: serialize currently loaded live rows cleanly
      const header = pack.columns.map((c) => escapeCsvCell(c.label)).join(',');
      const body = pack.rows.map((r) => pack.columns.map((c) => escapeCsvCell(r[c.key] ?? '')).join(','));
      downloadBlob([header, ...body].join('\r\n'), `${pack.code.toLowerCase()}-${activeSession}.csv`, 'text/csv');
    } finally {
      setIsDownloadingId(null);
    }
  };

  const handlePrintHtml = (pack: StatutoryPack) => {
    const html = generatePrintableSheet(pack, summary, activeSession);
    const win = window.open('', '_blank', 'width=1024,height=768');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 250);
    } else {
      downloadBlob(html, `${pack.code.toLowerCase()}-${activeSession}.html`, 'text/html');
    }
  };

  const handleSaveFiling = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!filingTitle.trim() || !filingCode.trim()) return;
    setIsSavingFiling(true);
    try {
      await apiClient.post(API_ENDPOINTS.ANALYTICS.COMPLIANCE, {
        filing_code: filingCode.trim().toUpperCase(),
        authority_name: authorityName,
        title: filingTitle.trim(),
        academic_session_label: activeSession,
        submission_status: filingStatus,
        reference_number: referenceNo.trim(),
        valid_until: validUntil || null,
      });
      setIsFilingOpen(false);
      setFilingCode('');
      setFilingTitle('');
      setReferenceNo('');
      setValidUntil('');
      notifyRef.current({
        title: isHindi ? 'फाइलिंग दर्ज हुई' : 'Statutory Filing Recorded',
        description: `${filingCode.trim().toUpperCase()} saved to compliance log.`,
        type: 'success',
      });
      await loadData();
    } catch (err) {
      notifyRef.current({
        title: isHindi ? 'सहेजने में त्रुटि' : 'Failed to Save Filing',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setIsSavingFiling(false);
    }
  };

  if (!canAccessStatutory) {
    return (
      <VFPageContainer className="overflow-hidden gap-2 space-y-0">
        <VFPageToolbar className="shrink-0">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-[4px] bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
              <Landmark className="h-4 w-4 text-primary" />
            </div>
            <h1 className="text-sm font-bold text-foreground tracking-tight">
              {isHindi ? 'शासकीय व वैधानिक रिपोर्ट्स' : 'Statutory Reports'}
            </h1>
          </div>
        </VFPageToolbar>
        <div className="flex-1 flex items-center justify-center p-4">
          <VFEmptyState
            icon={<ShieldCheck className="h-5 w-5 text-primary" />}
            title={isHindi ? 'प्रशासकीय अनुमति आवश्यक' : 'Administrative Access Required'}
            description={
              isHindi
                ? 'UDISE+, CBSE और RTE शासकीय रिपोर्ट्स केवल प्रधानाचार्य या स्कूल एग्जीक्यूटिव द्वारा देखी व डाउनलोड की जा सकती हैं। कक्षा रिपोर्ट्स संबंधित मॉड्यूल में उपलब्ध हैं।'
                : 'Government returns (UDISE+, CBSE/SARAS, RTE 25%) require Principal or School Executive access. Operational reports live inside each module.'
            }
          />
        </div>
      </VFPageContainer>
    );
  }

  return (
    <VFPageContainer className="overflow-hidden gap-2 space-y-0">
      <VFPageToolbar className="shrink-0 flex-wrap gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-8 w-8 rounded-[4px] bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <Landmark className="h-4 w-4 text-primary" />
          </div>
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h1 className="text-sm font-bold text-foreground tracking-tight truncate">
              {isHindi ? 'शासकीय रिपोर्ट्स' : 'Statutory Reports'}
            </h1>
            <VFBadge variant="outline" className="rounded-[4px] font-mono text-[10px]">
              {summary?.school_board || 'CBSE'} · {activeSession}
            </VFBadge>
            {summary?.udise_code && (
              <VFBadge variant="success" className="rounded-[4px] font-mono text-[10px]">
                UDISE: {summary.udise_code}
              </VFBadge>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap ml-auto">
          <VFTabs
            variant="pills"
            activeTabId={activeTab}
            onTabChange={(id) => {
              setSearchQuery('');
              setActiveTab(id as ReportTab);
            }}
            items={[
              { id: 'udise', label: 'UDISE+', icon: <Building2 className="h-3.5 w-3.5" /> },
              { id: 'cbse', label: 'CBSE', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
              { id: 'mpbse', label: isHindi ? 'MP बोर्ड' : 'MP Board', icon: <Landmark className="h-3.5 w-3.5" /> },
              { id: 'rte', label: isHindi ? 'RTE व TC' : 'RTE & TC', icon: <Scale className="h-3.5 w-3.5" /> },
              { id: 'filings', label: isHindi ? 'फाइलिंग लॉग' : 'Filing Log', icon: <ClipboardList className="h-3.5 w-3.5" /> },
            ]}
          />
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 px-2.5 text-xs font-semibold rounded-[4px]"
            leftIcon={<RefreshCw className={cn('h-3.5 w-3.5', isLoading && 'animate-spin')} />}
            onClick={() => void loadData()}
            disabled={isLoading}
          >
            {isHindi ? 'रीफ्रेश' : 'Refresh'}
          </VFButton>
          {activeTab === 'filings' && (
            <VFButton
              size="sm"
              className="h-8 px-3 text-xs font-semibold rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setIsFilingOpen(true)}
            >
              {isHindi ? 'फाइलिंग जोड़ें' : 'Record Filing'}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2">
        {/* Live Statutory KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
          <VFStatCard
            title={isHindi ? 'फाइलिंग तत्परता' : 'Statutory Readiness'}
            value={summary ? `${summary.avg_readiness_pct}%` : '—'}
            icon={<CheckCircle2 className="h-[18px] w-[18px]" />}
            accentColor="emerald"
            isLoading={isLoading}
          />
          <VFStatCard
            title={isHindi ? 'UDISE+ सक्रिय छात्र' : 'UDISE+ Active Pupils'}
            value={summary ? summary.total_active_students.toLocaleString('en-IN') : '—'}
            icon={<FileSpreadsheet className="h-[18px] w-[18px]" />}
            accentColor="blue"
            isLoading={isLoading}
          />
          <VFStatCard
            title={isHindi ? 'RTE / आरक्षित प्रतिशत' : 'RTE / Reserved Share'}
            value={summary ? `${summary.rte_pct}%` : '—'}
            icon={<Scale className="h-[18px] w-[18px]" />}
            accentColor="primary"
            isLoading={isLoading}
          />
          <VFStatCard
            title={isHindi ? 'सत्यापित फाइलिंग' : 'Verified Filings'}
            value={summary ? `${summary.verified_filings_count} / ${summary.total_filings_count}` : '—'}
            icon={<ShieldCheck className="h-[18px] w-[18px]" />}
            accentColor="amber"
            isLoading={isLoading}
          />
        </div>

        {loadError ? (
          <VFCard className="bg-white border-border" bodyClassName="p-4">
            <VFEmptyState
              compact
              icon={<AlertTriangle className="h-5 w-5 text-rose-600" />}
              title={isHindi ? 'रिपोर्ट्स लोड नहीं हो सकीं' : 'Failed to Load Statutory Reports'}
              description={loadError}
              primaryAction={{ label: isHindi ? 'पुनः प्रयास करें' : 'Retry', onClick: () => void loadData() }}
            />
          </VFCard>
        ) : activeTab === 'filings' ? (
          /* TAB 4: Statutory Compliance Filing Register */
          <VFCard
            title={
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-primary" />
                <span className="font-bold text-foreground">
                  {isHindi ? 'सरकारी एवं बोर्ड फाइलिंग रजिस्टर' : 'Statutory Compliance Filing Register'}
                </span>
              </div>
            }
            actions={
              <VFSearchBar
                size="sm"
                className="w-48 sm:w-60"
                value={searchQuery}
                onSearch={setSearchQuery}
                placeholder={isHindi ? 'कोड, प्राधिकरण या संदर्भ खोजें...' : 'Search code, authority, ref...'}
                showShortcut={false}
              />
            }
            className="bg-slate-50 border-border/90"
            bodyClassName="p-2"
          >
            <div className="bg-white rounded-[4px] border border-border/70 overflow-hidden">
              <VFTable>
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell>{isHindi ? 'कोड' : 'Filing Code'}</VFTableHeaderCell>
                    <VFTableHeaderCell>{isHindi ? 'प्राधिकरण' : 'Authority'}</VFTableHeaderCell>
                    <VFTableHeaderCell>{isHindi ? 'दस्तावेज़ शीर्षक' : 'Compliance Filing'}</VFTableHeaderCell>
                    <VFTableHeaderCell>{isHindi ? 'सत्र' : 'Session'}</VFTableHeaderCell>
                    <VFTableHeaderCell>{isHindi ? 'संदर्भ संख्या' : 'Reference No.'}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{isHindi ? 'वैध तिथि' : 'Valid Until'}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{isHindi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {isLoading ? (
                    <VFTableRow>
                      <VFTableCell colSpan={7} className="p-3">
                        <div className="h-8 bg-slate-100 rounded-[4px] animate-pulse" />
                      </VFTableCell>
                    </VFTableRow>
                  ) : filteredFilings.length === 0 ? (
                    <VFTableRow>
                      <VFTableCell colSpan={7} className="p-6">
                        <VFEmptyState
                          compact
                          icon={<ClipboardList className="h-5 w-5" />}
                          title={isHindi ? 'कोई फाइलिंग दर्ज नहीं है' : 'No Statutory Filings Recorded'}
                          description={
                            isHindi
                              ? 'UDISE+, CBSE OASIS, Fire NOC या RTE अनुमोदन यहाँ दर्ज करें।'
                              : 'Log UDISE+, CBSE OASIS, Fire NOC, Building Safety, or DEO filings here.'
                          }
                          primaryAction={{
                            label: isHindi ? 'फाइलिंग जोड़ें' : 'Record Filing',
                            onClick: () => setIsFilingOpen(true),
                          }}
                        />
                      </VFTableCell>
                    </VFTableRow>
                  ) : (
                    filteredFilings.map((f) => {
                      const lower = (f.submission_status || '').toLowerCase();
                      const variant =
                        lower.includes('verified') || lower.includes('compliant') || lower.includes('filed')
                          ? 'success'
                          : lower.includes('pending') || lower.includes('progress')
                            ? 'warning'
                            : 'outline';
                      return (
                        <VFTableRow key={f.id}>
                          <VFTableCell className="font-mono text-xs font-bold text-primary">{f.filing_code}</VFTableCell>
                          <VFTableCell className="text-xs font-semibold text-foreground">{f.authority_name}</VFTableCell>
                          <VFTableCell className="text-xs text-foreground">{f.title}</VFTableCell>
                          <VFTableCell className="font-mono text-xs text-muted-foreground">{f.academic_session_label}</VFTableCell>
                          <VFTableCell className="font-mono text-xs text-muted-foreground">{f.reference_number || '—'}</VFTableCell>
                          <VFTableCell align="center" className="font-mono text-xs text-muted-foreground">
                            {f.valid_until || '—'}
                          </VFTableCell>
                          <VFTableCell align="center">
                            <VFBadge variant={variant} className="rounded-[4px] text-[10px]">
                              {f.submission_status}
                            </VFBadge>
                          </VFTableCell>
                        </VFTableRow>
                      );
                    })
                  )}
                </VFTableBody>
              </VFTable>
            </div>
          </VFCard>
        ) : (
          /* TABS 1-3: Statutory Report Packs + Live Preview Table */
          <div className="space-y-2">
            {/* Pack Selector Cards */}
            <div
              className={cn(
                'grid grid-cols-1 gap-2',
                tabPacks.length === 2 && 'md:grid-cols-2',
                tabPacks.length >= 3 && 'md:grid-cols-3',
              )}
            >
              {isLoading
                ? [0, 1, 2].map((i) => (
                    <div key={i} className="h-32 rounded-[4px] border border-border bg-white animate-pulse" />
                  ))
                : tabPacks.map((pack) => {
                    const isSelected = activePack?.id === pack.id;
                    const tone = getReadinessColor(pack.readiness_pct);
                    return (
                      <VFCard
                        key={pack.id}
                        title={
                          <div className="flex items-center gap-2 min-w-0">
                            <VFBadge variant="outline" className="rounded-[3px] font-mono text-[10px] shrink-0">
                              {pack.code}
                            </VFBadge>
                            <span className="font-bold text-xs text-foreground truncate">{pack.title}</span>
                          </div>
                        }
                        actions={
                          <VFBadge variant={tone.badge} className="rounded-[3px] font-mono text-[10px]">
                            {pack.readiness_pct}%
                          </VFBadge>
                        }
                        className={cn(
                          'bg-white cursor-pointer transition-colors',
                          isSelected ? 'border-primary ring-1 ring-primary/30' : 'border-border/80 hover:border-slate-300',
                        )}
                        bodyClassName="p-2 space-y-2"
                        onClick={() => setSelectedPackId(pack.id)}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                            <span className="font-semibold text-foreground">{pack.authority}</span>
                            <span className="font-mono tabular-nums">{pack.row_count} rows</span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-100 rounded-[2px] overflow-hidden border border-slate-200/70">
                            <div
                              className={cn('h-full transition-all duration-300', tone.bar)}
                              style={{ width: `${Math.min(100, Math.max(0, pack.readiness_pct))}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 pt-0.5">
                          <VFButton
                            size="sm"
                            variant={isSelected ? 'primary' : 'outline'}
                            className="h-7 px-2 text-[11px] rounded-[4px] flex-1"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPackId(pack.id);
                            }}
                          >
                            {isHindi ? 'पूर्वावलोकन' : 'Preview'}
                          </VFButton>
                          <VFButton
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px] rounded-[4px]"
                            leftIcon={<Download className="h-3 w-3" />}
                            isLoading={isDownloadingId === pack.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDownloadCsv(pack);
                            }}
                          >
                            CSV
                          </VFButton>
                          <VFButton
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px] rounded-[4px]"
                            leftIcon={<Printer className="h-3 w-3" />}
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePrintHtml(pack);
                            }}
                          >
                            {isHindi ? 'प्रिंट' : 'Print'}
                          </VFButton>
                        </div>
                      </VFCard>
                    );
                  })}
            </div>

            {/* Active Pack Missing-Data Pre-Filing Audit Alert */}
            {activePack && activePack.missing_fields.length > 0 && (
              <div className="p-2 px-3 rounded-[4px] border border-amber-300 bg-amber-50 flex items-start gap-2 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="font-bold">
                    {isHindi ? 'अपलोड से पहले ध्यान दें: ' : 'Pre-filing audit: '}
                  </span>
                  <span>{activePack.missing_fields.join(' · ')}</span>
                </div>
              </div>
            )}

            {/* Active Pack Live Data Table */}
            {activePack && (
              <VFCard
                title={
                  <div className="flex items-center gap-2 min-w-0">
                    <FileSpreadsheet className="h-4 w-4 text-primary shrink-0" />
                    <span className="font-bold text-foreground truncate">{activePack.title}</span>
                    <VFBadge variant="outline" className="rounded-[4px] font-mono text-[10px] shrink-0">
                      {activePack.authority}
                    </VFBadge>
                  </div>
                }
                actions={
                  <div className="flex items-center gap-2">
                    <VFSearchBar
                      size="sm"
                      className="w-44 sm:w-56"
                      value={searchQuery}
                      onSearch={setSearchQuery}
                      placeholder={isHindi ? 'पंक्तियाँ खोजें...' : 'Filter rows...'}
                      showShortcut={false}
                    />
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 text-xs rounded-[4px]"
                      leftIcon={<Download className="h-3.5 w-3.5" />}
                      isLoading={isDownloadingId === activePack.id}
                      onClick={() => void handleDownloadCsv(activePack)}
                    >
                      CSV
                    </VFButton>
                    <VFButton
                      size="sm"
                      className="h-8 px-2.5 text-xs rounded-[4px]"
                      leftIcon={<Printer className="h-3.5 w-3.5" />}
                      onClick={() => handlePrintHtml(activePack)}
                    >
                      {isHindi ? 'आधिकारिक प्रिंट' : 'Print Sheet'}
                    </VFButton>
                  </div>
                }
                className="bg-slate-50 border-border/90"
                bodyClassName="p-2"
              >
                <div className="bg-white rounded-[4px] border border-border/70 overflow-x-auto">
                  <VFTable>
                    <VFTableHead>
                      <VFTableRow>
                        {activePack.columns.map((col) => (
                          <VFTableHeaderCell key={col.key}>{col.label}</VFTableHeaderCell>
                        ))}
                      </VFTableRow>
                    </VFTableHead>
                    <VFTableBody>
                      {filteredRows.length === 0 ? (
                        <VFTableRow>
                          <VFTableCell colSpan={activePack.columns.length} className="p-6">
                            <VFEmptyState
                              compact
                              icon={<FileSpreadsheet className="h-5 w-5" />}
                              title={isHindi ? 'कोई रिकॉर्ड उपलब्ध नहीं' : 'No Live Records Found'}
                              description={
                                isHindi
                                  ? 'चयनित फ़िल्टर या रिपोर्ट पैक के लिए अभी डेटा दर्ज नहीं है।'
                                  : 'No matching institutional records exist for this statutory report pack yet.'
                              }
                            />
                          </VFTableCell>
                        </VFTableRow>
                      ) : (
                        filteredRows.map((row, idx) => (
                          <VFTableRow key={idx}>
                            {activePack.columns.map((col) => {
                              const raw = row[col.key];
                              const strVal = raw === null || raw === undefined || raw === '' ? '—' : String(raw);
                              const isStatusCol = col.key === 'status';
                              if (isStatusCol) {
                                const lower = strVal.toLowerCase();
                                const badgeVar =
                                  lower === 'verified' || lower === 'ready' || lower === 'active'
                                    ? 'success'
                                    : lower === 'missing' || lower === 'action required'
                                      ? 'danger'
                                      : lower === 'incomplete' || lower === 'pending' || lower.includes('review') || lower.includes('below')
                                        ? 'warning'
                                        : 'outline';
                                return (
                                  <VFTableCell key={col.key}>
                                    <VFBadge variant={badgeVar} className="rounded-[3px] text-[10px]">
                                      {strVal}
                                    </VFBadge>
                                  </VFTableCell>
                                );
                              }
                              return (
                                <VFTableCell
                                  key={col.key}
                                  className={cn(
                                    'text-xs',
                                    typeof raw === 'number' && 'font-mono tabular-nums font-semibold',
                                    col.key === 'admission_number' || col.key === 'employee_code' ? 'font-mono font-bold text-primary' : '',
                                  )}
                                >
                                  {strVal}
                                </VFTableCell>
                              );
                            })}
                          </VFTableRow>
                        ))
                      )}
                    </VFTableBody>
                  </VFTable>
                </div>
              </VFCard>
            )}
          </div>
        )}
      </div>

      {/* Record Statutory Filing Drawer */}
      <VFDrawer
        isOpen={isFilingOpen}
        onClose={() => setIsFilingOpen(false)}
        title={isHindi ? 'शासकीय फाइलिंग दर्ज करें' : 'Record Statutory Filing'}
        className="max-w-md"
        bodyClassName="p-3 space-y-2.5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={() => setIsFilingOpen(false)} className="rounded-[4px]">
              {isHindi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            <VFButton
              size="sm"
              isLoading={isSavingFiling}
              disabled={!filingCode.trim() || !filingTitle.trim()}
              onClick={handleSaveFiling}
              className="rounded-[4px]"
            >
              {isHindi ? 'फाइलिंग सहेजें' : 'Save Filing'}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleSaveFiling} className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <VFInput
              label={isHindi ? 'फाइलिंग कोड' : 'Filing Code'}
              required
              value={filingCode}
              onChange={(e) => setFilingCode(e.target.value)}
              placeholder="UDISE-2026-01"
            />
            <VFSelect
              label={isHindi ? 'प्राधिकरण' : 'Authority'}
              size="sm"
              value={authorityName}
              onChange={(e) => setAuthorityName(String(e.target.value))}
              options={[
                { label: 'UDISE+ / MoE', value: 'UDISE+ / MoE' },
                { label: 'CBSE OASIS / SARAS', value: 'CBSE OASIS / SARAS' },
                { label: 'State DEO / RTE', value: 'State DEO / RTE' },
                { label: 'Fire & Safety Dept', value: 'Fire & Safety Dept' },
                { label: 'PWD Building Safety', value: 'PWD Building Safety' },
                { label: 'Health & Sanitation', value: 'Health & Sanitation' },
              ]}
            />
          </div>
          <VFInput
            label={isHindi ? 'दस्तावेज़ शीर्षक' : 'Filing Title'}
            required
            value={filingTitle}
            onChange={(e) => setFilingTitle(e.target.value)}
            placeholder="e.g. Annual UDISE+ DCF Submission"
          />
          <div className="grid grid-cols-2 gap-2">
            <VFInput
              label={isHindi ? 'संदर्भ / पावती संख्या' : 'Reference / Ack No.'}
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder="ACK-2026-XXXX"
            />
            <VFSelect
              label={isHindi ? 'स्थिति' : 'Status'}
              size="sm"
              value={filingStatus}
              onChange={(e) => setFilingStatus(String(e.target.value))}
              options={[
                { label: 'Compliant & Verified', value: 'Compliant & Verified' },
                { label: 'Filed / Submitted', value: 'Filed / Submitted' },
                { label: 'Pending Review', value: 'Pending Review' },
                { label: 'Action Required', value: 'Action Required' },
              ]}
            />
          </div>
          <VFInput
            label={isHindi ? 'वैधता तिथि (वैकल्पिक)' : 'Valid Until (Optional)'}
            type="date"
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
          />
        </form>
      </VFDrawer>
    </VFPageContainer>
  );
}
