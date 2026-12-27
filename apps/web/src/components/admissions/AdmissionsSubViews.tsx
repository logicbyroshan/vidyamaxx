import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  cn,
} from '@vidyafloww/ui';
import { escapeCsvCell, escapeHtml } from '@vidyafloww/utils';
import { printHtmlViaIframe } from '../profile/types';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileSpreadsheet,
  GraduationCap,
  LayoutTemplate,
  PhoneCall,
  Printer,
  TrendingUp,
  UserPlus,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

export interface AdmissionSummaryRow {
  id: string;
  candidate_name: string;
  applied_grade_label: string;
  application_number?: string;
  enquiry_number?: string;
  guardian_name?: string;
  primary_guardian_name?: string;
  phone?: string;
  guardian_phone?: string;
  stage?: string;
  status?: string;
  source?: string;
  next_follow_up_date?: string | null;
  created_at?: string;
}

function normalizeStage(stage?: string) {
  const s = String(stage || '').toLowerCase();
  if (s === 'enrolled') return 'enrolled';
  if (s === 'approved') return 'approved';
  if (s === 'rejected' || s === 'withdrawn') return 'rejected';
  return 'pending';
}

function normalizeEnquiryStatus(status?: string) {
  const s = String(status || '').toUpperCase();
  if (s === 'CONVERTED') return 'CONVERTED';
  if (s === 'CLOSED') return 'CLOSED';
  if (s === 'FOLLOW_UP') return 'FOLLOW_UP';
  if (s === 'CONTACTED') return 'CONTACTED';
  if (s === 'VISIT_SCHEDULED' || s === 'VISITED') return 'VISIT_SCHEDULED';
  return 'OPEN';
}

export function AdmissionsOverviewView({
  applications,
  enquiries,
  onNewAdmission,
  onNewEnquiry,
  onOpenApplications,
  onOpenEnquiries,
  onOpenDesigner,
  onOpenReports,
}: {
  applications: AdmissionSummaryRow[];
  enquiries: AdmissionSummaryRow[];
  onNewAdmission: () => void;
  onNewEnquiry: () => void;
  onOpenApplications: () => void;
  onOpenEnquiries: () => void;
  onOpenDesigner: () => void;
  onOpenReports: () => void;
}) {
  const navigate = useNavigate();
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [filter, setFilter] = React.useState<'all' | 'applications' | 'enquiries'>('all');

  const pendingApps = applications.filter((a) => normalizeStage(a.stage) === 'pending').length;
  const approvedApps = applications.filter((a) => normalizeStage(a.stage) === 'approved').length;
  const enrolledApps = applications.filter((a) => normalizeStage(a.stage) === 'enrolled').length;
  const totalLeads = applications.length + enquiries.length;

  const classMap = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const item of [...applications, ...enquiries]) {
      const label = item.applied_grade_label || (hi ? 'अनिर्दिष्ट' : 'Unspecified');
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [applications, enquiries, hi]);
  const maxClassCount = Math.max(1, ...classMap.map(([, c]) => c));

  const pct = (val: number, denom = totalLeads) =>
    denom > 0 ? Math.round((val / denom) * 100) : 0;

  const combinedRows = React.useMemo(() => {
    const apps = applications.map((a) => ({
      id: `app-${a.id}`,
      rawId: a.id,
      kind: 'application' as const,
      refNo: a.application_number || '—',
      name: a.candidate_name,
      grade: a.applied_grade_label || '—',
      guardian: a.primary_guardian_name || a.guardian_name || '—',
      phone: a.guardian_phone || a.phone || '—',
      statusLabel:
        normalizeStage(a.stage) === 'enrolled'
          ? hi ? 'नामांकित' : 'Enrolled'
          : normalizeStage(a.stage) === 'approved'
          ? hi ? 'स्वीकृत' : 'Approved'
          : normalizeStage(a.stage) === 'rejected'
          ? hi ? 'अस्वीकृत' : 'Rejected'
          : hi ? 'लंबित' : 'Pending',
      variant:
        normalizeStage(a.stage) === 'enrolled'
          ? ('success' as const)
          : normalizeStage(a.stage) === 'approved'
          ? ('info' as const)
          : normalizeStage(a.stage) === 'rejected'
          ? ('danger' as const)
          : ('warning' as const),
    }));
    const enqs = enquiries.map((e) => {
      const st = normalizeEnquiryStatus(e.status);
      return {
        id: `enq-${e.id}`,
        rawId: e.id,
        kind: 'enquiry' as const,
        refNo: e.enquiry_number || '—',
        name: e.candidate_name,
        grade: e.applied_grade_label || '—',
        guardian: e.guardian_name || e.primary_guardian_name || '—',
        phone: e.phone || e.guardian_phone || '—',
        statusLabel:
          st === 'CONVERTED'
            ? hi ? 'रूपांतरित' : 'Converted'
            : st === 'CLOSED'
            ? hi ? 'बंद' : 'Closed'
            : st === 'VISIT_SCHEDULED'
            ? hi ? 'भेंट तय' : 'Visit Scheduled'
            : st === 'FOLLOW_UP'
            ? hi ? 'फ़ॉलो-अप' : 'Follow-Up'
            : st === 'CONTACTED'
            ? hi ? 'संपर्कित' : 'Contacted'
            : hi ? 'नई पूछताछ' : 'New Enquiry',
        variant:
          st === 'CONVERTED'
            ? ('success' as const)
            : st === 'CLOSED'
            ? ('outline' as const)
            : st === 'VISIT_SCHEDULED'
            ? ('primary' as const)
            : ('secondary' as const),
      };
    });
    if (filter === 'applications') return apps;
    if (filter === 'enquiries') return enqs;
    return [...apps, ...enqs];
  }, [applications, enquiries, filter, hi]);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
        <VFStatCard
          title={hi ? 'कुल पूछताछ' : 'Total Enquiries'}
          value={String(enquiries.length)}
          accentColor="blue"
          icon={<PhoneCall className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={hi ? 'समीक्षा लंबित' : 'Pending Review'}
          value={String(pendingApps)}
          accentColor="amber"
          icon={<Clock className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={hi ? 'नामांकन हेतु स्वीकृत' : 'Approved to Enroll'}
          value={String(approvedApps)}
          accentColor="indigo"
          icon={<ClipboardCheck className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={hi ? 'नामांकित छात्र' : 'Enrolled Students'}
          value={String(enrolledApps)}
          accentColor="emerald"
          icon={<GraduationCap className="h-[18px] w-[18px]" />}
        />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 overflow-hidden">
        {/* Left: Combined Pipeline Snapshot */}
        <VFCard
          className="lg:col-span-8 min-h-0 h-full flex flex-col"
          title={hi ? 'प्रवेश व पूछताछ झलक' : 'Admissions & Enquiries Snapshot'}
          actions={
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="inline-flex h-7 items-stretch rounded-[4px] border border-border overflow-hidden bg-white">
                {(['all', 'applications', 'enquiries'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilter(tab)}
                    className={cn(
                      'h-full px-2.5 inline-flex items-center text-[11px] font-bold transition-colors border-r last:border-r-0 border-border whitespace-nowrap cursor-pointer',
                      filter === tab ? 'bg-primary text-white' : 'bg-white text-slate-800 hover:bg-muted'
                    )}
                  >
                    {tab === 'all'
                      ? `${hi ? 'सभी' : 'All'} (${totalLeads})`
                      : tab === 'applications'
                      ? `${hi ? 'आवेदन' : 'Enroll'} (${applications.length})`
                      : `${hi ? 'पूछताछ' : 'Enquiries'} (${enquiries.length})`}
                  </button>
                ))}
              </div>
              <VFButton
                size="sm"
                onClick={() => (filter === 'enquiries' ? onOpenEnquiries() : onOpenApplications())}
              >
                {hi ? 'सभी देखें' : 'View All'}
              </VFButton>
            </div>
          }
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          {combinedRows.length === 0 ? (
            <div className="p-8 flex-1 flex items-center justify-center">
              <VFEmptyState
                icon={<UserPlus className="h-5 w-5" />}
                title={hi ? 'अभी कोई प्रवेश रिकॉर्ड नहीं' : 'No Admissions Activity Yet'}
                description={hi ? 'नई पूछताछ या प्रवेश आवेदन दर्ज करके शुरू करें।' : 'Start by logging a new enquiry or submitting an admission application.'}
                primaryAction={{ label: hi ? 'नया प्रवेश' : 'New Admission', onClick: onNewAdmission }}
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{hi ? 'क्रमांक' : 'Ref No.'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'आवेदक' : 'Candidate'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'अभिभावक' : 'Guardian'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Stage'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {combinedRows.slice(0, 14).map((row) => (
                  <VFTableRow
                    key={row.id}
                    className="cursor-pointer"
                    onClick={() =>
                      navigate({
                        to: '/admissions',
                        search: { view: row.kind === 'enquiry' ? 'enquiries' : 'applications' } as never,
                      })
                    }
                  >
                    <VFTableCell className="font-mono text-xs font-semibold text-primary">
                      {row.refNo}
                    </VFTableCell>
                    <VFTableCell className="font-bold text-slate-950">{row.name}</VFTableCell>
                    <VFTableCell>
                      <VFBadge variant="outline">{row.grade}</VFBadge>
                    </VFTableCell>
                    <VFTableCell className="text-xs text-slate-700">{row.guardian}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={row.variant}>{row.statusLabel}</VFBadge>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>

        {/* Right: Class Demand + Conversion Mix + Quick Actions */}
        <div className="lg:col-span-4 min-h-0 h-full flex flex-col gap-2.5 overflow-hidden">
          <VFCard
            className="flex-1 min-h-0 flex flex-col"
            title={hi ? 'कक्षा-वार मांग' : 'Class-wise Demand'}
            bodyClassName="p-3 space-y-2.5 overflow-y-auto no-scrollbar"
          >
            {classMap.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {hi ? 'कक्षा-वार डेटा उपलब्ध नहीं है।' : 'No class-wise requests yet.'}
              </p>
            ) : (
              classMap.map(([cls, count]) => (
                <div key={cls} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-950 truncate">{cls}</span>
                    <span className="font-mono font-bold text-slate-800">
                      {count} <span className="text-slate-500 font-medium">({pct(count)}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-[3px] bg-slate-100 border border-border overflow-hidden">
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${Math.max(10, Math.round((count / maxClassCount) * 100))}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </VFCard>

          <VFCard
            className="shrink-0"
            title={hi ? 'आवेदन रूपांतरण अनुपात' : 'Pipeline Conversion Mix'}
            bodyClassName="p-3 space-y-2"
          >
            <div className="h-3 w-full rounded-[3px] overflow-hidden bg-slate-100 border border-border flex">
              {applications.length > 0 && (
                <>
                  <div className="h-full bg-amber-500" style={{ width: `${pct(pendingApps, applications.length)}%` }} />
                  <div className="h-full bg-blue-600" style={{ width: `${pct(approvedApps, applications.length)}%` }} />
                  <div className="h-full bg-emerald-600" style={{ width: `${pct(enrolledApps, applications.length)}%` }} />
                </>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              <div className="px-2 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between gap-1">
                <span className="font-semibold text-amber-800 truncate">{hi ? 'लंबित' : 'Pending'}</span>
                <span className="font-mono font-bold">{pct(pendingApps, applications.length)}%</span>
              </div>
              <div className="px-2 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between gap-1">
                <span className="font-semibold text-blue-800 truncate">{hi ? 'स्वीकृत' : 'Approved'}</span>
                <span className="font-mono font-bold">{pct(approvedApps, applications.length)}%</span>
              </div>
              <div className="px-2 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between gap-1">
                <span className="font-semibold text-emerald-800 truncate">{hi ? 'नामांकित' : 'Enrolled'}</span>
                <span className="font-mono font-bold">{pct(enrolledApps, applications.length)}%</span>
              </div>
            </div>
          </VFCard>

          <VFCard
            className="shrink-0"
            title={hi ? 'त्वरित कार्य' : 'Quick Actions'}
            bodyClassName="p-2.5 grid grid-cols-2 gap-1.5"
          >
            <VFButton size="sm" className="w-full justify-between" onClick={onNewAdmission}>
              <span>{hi ? 'नया प्रवेश' : 'Enroll Student'}</span>
              <UserPlus className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={onNewEnquiry}>
              <span>{hi ? 'नई पूछताछ' : 'New Enquiry'}</span>
              <PhoneCall className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={onOpenDesigner}>
              <span>{hi ? 'फ़ॉर्म डिज़ाइन' : 'Form Designer'}</span>
              <LayoutTemplate className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={onOpenReports}>
              <span>{hi ? 'रिपोर्ट' : 'Reports'}</span>
              <FileSpreadsheet className="h-3.5 w-3.5" />
            </VFButton>
          </VFCard>
        </div>
      </div>
    </div>
  );
}

export function AdmissionsReportsView({
  applications,
  enquiries,
}: {
  applications: AdmissionSummaryRow[];
  enquiries: AdmissionSummaryRow[];
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [kindFilter, setKindFilter] = React.useState<'all' | 'application' | 'enquiry'>('all');
  const [search, setSearch] = React.useState('');

  const rows = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const mapped = [
      ...applications.map((a) => ({
        id: `app-${a.id}`,
        kind: 'application' as const,
        typeLabel: hi ? 'आवेदन' : 'Application',
        refNo: a.application_number || '—',
        candidate: a.candidate_name,
        grade: a.applied_grade_label || '—',
        guardian: a.primary_guardian_name || a.guardian_name || '—',
        phone: a.guardian_phone || a.phone || '—',
        source: a.source || 'Direct',
        status: normalizeStage(a.stage),
      })),
      ...enquiries.map((e) => ({
        id: `enq-${e.id}`,
        kind: 'enquiry' as const,
        typeLabel: hi ? 'पूछताछ' : 'Enquiry',
        refNo: e.enquiry_number || '—',
        candidate: e.candidate_name,
        grade: e.applied_grade_label || '—',
        guardian: e.guardian_name || e.primary_guardian_name || '—',
        phone: e.phone || e.guardian_phone || '—',
        source: e.source || 'Walk-In',
        status: normalizeEnquiryStatus(e.status).toLowerCase(),
      })),
    ];
    return mapped.filter((r) => {
      if (kindFilter !== 'all' && r.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        r.candidate.toLowerCase().includes(q) ||
        r.refNo.toLowerCase().includes(q) ||
        r.guardian.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.grade.toLowerCase().includes(q)
      );
    });
  }, [applications, enquiries, kindFilter, search, hi]);

  const enrolledCount = applications.filter((a) => normalizeStage(a.stage) === 'enrolled').length;
  const convertedEnquiries = enquiries.filter((e) => normalizeEnquiryStatus(e.status) === 'CONVERTED').length;
  const conversionRate =
    enquiries.length > 0
      ? Math.round((convertedEnquiries / enquiries.length) * 100)
      : applications.length > 0
      ? Math.round((enrolledCount / applications.length) * 100)
      : 0;

  const handleExportCsv = () => {
    const header = ['Type', 'Ref No', 'Candidate', 'Class', 'Guardian', 'Phone', 'Source', 'Status'];
    const lines = [
      header.map(escapeCsvCell).join(','),
      ...rows.map((r) =>
        [r.typeLabel, r.refNo, r.candidate, r.grade, r.guardian, r.phone, r.source, r.status]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `admissions-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePrintReport = () => {
    const title = hi ? 'प्रवेश व पूछताछ रिपोर्ट' : 'Admissions & Enquiries Report';
    const bodyRows = rows
      .map(
        (r) => `<tr>
          <td>${escapeHtml(r.typeLabel)}</td>
          <td>${escapeHtml(r.refNo)}</td>
          <td>${escapeHtml(r.candidate)}</td>
          <td>${escapeHtml(r.grade)}</td>
          <td>${escapeHtml(r.guardian)}</td>
          <td>${escapeHtml(r.phone)}</td>
          <td>${escapeHtml(r.source)}</td>
          <td style="text-transform:uppercase">${escapeHtml(r.status)}</td>
        </tr>`
      )
      .join('');
    const html = `<!doctype html><html><head><meta charset="utf-8" /><title>${escapeHtml(title)}</title>
      <style>
        body { font-family: 'Anek Devanagari', system-ui, sans-serif; padding: 20px; color: #0f172a; }
        h1 { font-size: 18px; margin: 0 0 6px; }
        .meta { font-size: 12px; color: #475569; margin-bottom: 14px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
        th { background: #f1f5f9; font-weight: 700; text-transform: uppercase; font-size: 11px; }
      </style></head><body>
      <h1>${escapeHtml(title)}</h1>
      <div class="meta">${escapeHtml(new Date().toLocaleString(hi ? 'hi-IN' : 'en-IN'))} · ${rows.length} ${hi ? 'रिकॉर्ड' : 'records'}</div>
      <table><thead><tr>
        <th>${hi ? 'प्रकार' : 'Type'}</th><th>${hi ? 'क्रमांक' : 'Ref No.'}</th>
        <th>${hi ? 'आवेदक' : 'Candidate'}</th><th>${hi ? 'कक्षा' : 'Class'}</th>
        <th>${hi ? 'अभिभावक' : 'Guardian'}</th><th>${hi ? 'फ़ोन' : 'Phone'}</th>
        <th>${hi ? 'स्रोत' : 'Source'}</th><th>${hi ? 'स्थिति' : 'Status'}</th>
      </tr></thead><tbody>${bodyRows}</tbody></table>
    </body></html>`;
    printHtmlViaIframe(html, title);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
        <VFStatCard
          title={hi ? 'कुल रिकॉर्ड' : 'Total Pipeline'}
          value={String(applications.length + enquiries.length)}
          accentColor="blue"
          icon={<FileSpreadsheet className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={hi ? 'आवेदन' : 'Applications'}
          value={String(applications.length)}
          accentColor="indigo"
          icon={<ClipboardCheck className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={hi ? 'नामांकित' : 'Enrolled'}
          value={String(enrolledCount)}
          accentColor="emerald"
          icon={<CheckCircle2 className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={hi ? 'रूपांतरण दर' : 'Conversion Rate'}
          value={`${conversionRate}%`}
          accentColor="primary"
          icon={<TrendingUp className="h-[18px] w-[18px]" />}
        />
      </div>

      <VFPageToolbar>
        <div className="flex items-center gap-2 flex-wrap">
          <VFSearchBar
            size="sm"
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            placeholder={hi ? 'नाम, क्रमांक या कक्षा खोजें...' : 'Search name, ref no., class...'}
            className="w-60"
          />
          <VFSelect
            size="sm"
            wrapperClassName="w-40"
            value={kindFilter}
            onChange={(e) => setKindFilter(String(e.target.value) as 'all' | 'application' | 'enquiry')}
            options={[
              { value: 'all', label: hi ? 'सभी रिकॉर्ड' : 'All Records' },
              { value: 'application', label: hi ? 'केवल आवेदन' : 'Applications Only' },
              { value: 'enquiry', label: hi ? 'केवल पूछताछ' : 'Enquiries Only' },
            ]}
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <VFButton
            size="sm"
            variant="outline"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            onClick={handlePrintReport}
          >
            {hi ? 'प्रिंट' : 'Print'}
          </VFButton>
          <VFButton
            size="sm"
            variant="primary"
            disabled={rows.length === 0}
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={handleExportCsv}
          >
            {hi ? 'CSV निर्यात' : 'Export CSV'}
          </VFButton>
        </div>
      </VFPageToolbar>

      <VFCard
        className="flex-1 min-h-0 flex flex-col overflow-hidden"
        bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        <VFTable containerClassName="border-0 rounded-none flex-1 min-h-0">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell sticky>{hi ? 'प्रकार' : 'Type'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'क्रमांक' : 'Ref No.'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'आवेदक' : 'Candidate'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'अभिभावक' : 'Guardian'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'फ़ोन' : 'Phone'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'स्रोत' : 'Source'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {rows.length === 0 ? (
              <VFTableRow>
                <VFTableCell colSpan={8} className="py-10 text-center text-xs text-muted-foreground">
                  {hi ? 'फ़िल्टर से मेल खाता कोई रिकॉर्ड नहीं मिला।' : 'No admission or enquiry records match the current filter.'}
                </VFTableCell>
              </VFTableRow>
            ) : (
              rows.map((r) => (
                <VFTableRow key={r.id}>
                  <VFTableCell>
                    <VFBadge variant={r.kind === 'application' ? 'primary' : 'outline'}>
                      {r.typeLabel}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell className="font-mono font-semibold text-primary">{r.refNo}</VFTableCell>
                  <VFTableCell className="font-bold text-slate-950">{r.candidate}</VFTableCell>
                  <VFTableCell>{r.grade}</VFTableCell>
                  <VFTableCell className="text-slate-700">{r.guardian}</VFTableCell>
                  <VFTableCell className="font-mono">{r.phone}</VFTableCell>
                  <VFTableCell className="text-slate-700">{r.source}</VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge
                      variant={
                        r.status === 'enrolled' || r.status === 'converted'
                          ? 'success'
                          : r.status === 'approved'
                          ? 'info'
                          : r.status === 'rejected'
                          ? 'danger'
                          : 'warning'
                      }
                      className="uppercase"
                    >
                      {r.status}
                    </VFBadge>
                  </VFTableCell>
                </VFTableRow>
              ))
            )}
          </VFTableBody>
        </VFTable>
      </VFCard>
    </div>
  );
}
