import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import JSZip from 'jszip';
import {
  VFBadge,
  VFButton,
  VFCheckbox,
  VFConfirmDialog,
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
  Archive,
  Award,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Layers,
  LayoutTemplate,
  Plus,
  Printer,
  RotateCcw,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import {
  CertificateDesigner,
  type StudioTemplateRecord,
  VerificationCodeSvg,
} from '../components/certificates/CertificateDesigner';
import {
  type CertificateDesignSchema,
  type CertificatePresetId,
  type CertificateRenderValues,
  createDefaultDesign,
  parseTemplateDesign,
  renderCertificateToPngDataUrl,
  triggerDataUrlDownload,
} from '../lib/certificateEngine';
import { escapeHtml, printHtmlViaIframe } from '../components/profile/types';

interface IssuedCertificate {
  id: string;
  serial_number: string;
  certificate_type: string;
  recipient_code: string;
  recipient_name: string;
  class_or_dept: string;
  issue_date: string;
  reason: string;
  verification_hash: string;
  status: string;
  created_at: string;
}

interface StudentRecord {
  id: string;
  admission_number: string;
  full_name: string;
  class_section_label?: string;
}

interface BulkRecipient {
  recipient_name: string;
  recipient_code: string;
  class_or_dept: string;
}

const TEMPLATES_URL = '/api/v1/operations/certificates/templates/';
const ISSUED_URL = '/api/v1/operations/certificates/issued/';
const BULK_ISSUE_URL = '/api/v1/operations/certificates/bulk-issue/';
const VERIFY_URL = '/api/v1/operations/certificates/verify/';

const CERTIFICATE_TYPES = [
  'Bonafide',
  'TC',
  'Character',
  'Merit',
  'Participation',
  'Experience',
] as const;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function makeSerial(certType: string): string {
  const prefix = certType.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'CERT';
  return `${prefix}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
}

function makeHash(serial: string, code: string): string {
  const raw = `${serial}:${code}:${Date.now()}`;
  let h = 0;
  for (let i = 0; i < raw.length; i += 1) h = (h * 31 + raw.charCodeAt(i)) >>> 0;
  return `VF-${h.toString(16).toUpperCase().padStart(8, '0')}`;
}

function parseCsvRecipients(raw: string): BulkRecipient[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const startIdx = /name/i.test(lines[0]) ? 1 : 0;
  const rows: BulkRecipient[] = [];
  for (let i = startIdx; i < lines.length; i += 1) {
    const parts = lines[i].split(',').map((p) => p.replace(/^"|"$/g, '').trim());
    if (parts.length >= 2 && parts[0] && parts[1]) {
      rows.push({
        recipient_name: parts[0],
        recipient_code: parts[1],
        class_or_dept: parts[2] || '—',
      });
    }
  }
  return rows;
}

export default function Certificates() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const scope = [membership?.id, membership?.school_id, branch].join('/');
  return membership?.school_id ? <CertificatesWorkspace key={scope} scope={scope} /> : null;
}

function CertificatesWorkspace({ scope }: { scope: string }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();

  const membership = useGlobalStore((s) => s.activeMembership);
  const schoolName = useGlobalStore((s) => s.schoolProfile?.name) || membership?.school_name || 'VidyaFloww School';

  const [tab, setTab] = React.useState<'issued' | 'studio' | 'bulk' | 'verify'>('issued');
  const [search, setSearch] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState('ALL');

  // Single reused drawer for Issue / Preview
  const [drawerMode, setDrawerMode] = React.useState<'issue' | 'preview' | null>(null);
  const [previewCert, setPreviewCert] = React.useState<IssuedCertificate | null>(null);
  const [previewPngUrl, setPreviewPngUrl] = React.useState<string>('');
  const [issueForm, setIssueForm] = React.useState({
    student_id: '',
    template_id: '',
    certificate_type: 'Bonafide',
    serial_number: makeSerial('Bonafide'),
    recipient_name: '',
    recipient_code: '',
    class_or_dept: '',
    issue_date: todayIso(),
    reason: 'Official Request',
  });

  // Studio state
  const [activeTemplateId, setActiveTemplateId] = React.useState<string | null>(null);
  const [studioDesign, setStudioDesign] = React.useState<CertificateDesignSchema>(() =>
    createDefaultDesign('classic_gold'),
  );
  const [studioMeta, setStudioMeta] = React.useState({
    code: 'TMPL-BONAFIDE-01',
    title: 'Classic Bonafide Certificate',
    certificate_type: 'Bonafide',
  });

  // Bulk issue state
  const [bulkSource, setBulkSource] = React.useState<'students' | 'csv'>('students');
  const [bulkTemplateId, setBulkTemplateId] = React.useState('');
  const [bulkType, setBulkType] = React.useState('Bonafide');
  const [bulkDate, setBulkDate] = React.useState(todayIso());
  const [bulkReason, setBulkReason] = React.useState('Official Academic Record');
  const [bulkClassFilter, setBulkClassFilter] = React.useState('ALL');
  const [selectedStudentIds, setSelectedStudentIds] = React.useState<string[]>([]);
  const [csvRecipients, setCsvRecipients] = React.useState<BulkRecipient[]>([]);
  const [zipBusy, setZipBusy] = React.useState(false);
  const csvInputRef = React.useRef<HTMLInputElement | null>(null);

  // Verify state
  const [verifyCode, setVerifyCode] = React.useState('');
  const [verifyResult, setVerifyResult] = React.useState<{
    checked: boolean;
    verified: boolean;
    is_revoked: boolean;
    data: IssuedCertificate | null;
  } | null>(null);
  const [verifying, setVerifying] = React.useState(false);

  // Confirmations
  const [confirmState, setConfirmState] = React.useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  const templatesQueryKey = ['certificates-templates', scope];
  const issuedQueryKey = ['certificates-issued', scope];

  const templatesQuery = useQuery({
    queryKey: templatesQueryKey,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      extractApiList<StudioTemplateRecord>(await apiClient.get(TEMPLATES_URL, { signal })),
  });

  const issuedQuery = useQuery({
    queryKey: issuedQueryKey,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      extractApiList<IssuedCertificate>(await apiClient.get(ISSUED_URL, { signal })),
  });

  const studentsQuery = useQuery({
    queryKey: ['certificates-students', scope],
    gcTime: 0,
    queryFn: async ({ signal }) =>
      extractApiList<StudentRecord>(await apiClient.get(API_ENDPOINTS.STUDENTS.LIST, { signal })),
  });

  const templates = templatesQuery.data ?? [];
  const issuedList = issuedQuery.data ?? [];
  const students = studentsQuery.data ?? [];

  const resolveDesignForCert = React.useCallback(
    (cert: IssuedCertificate, explicitTemplateId?: string): CertificateDesignSchema => {
      const match =
        (explicitTemplateId ? templates.find((x) => x.id === explicitTemplateId) : undefined) ??
        templates.find((x) => x.certificate_type.toLowerCase() === cert.certificate_type.toLowerCase());
      if (match) {
        return parseTemplateDesign(
          match.template_html,
          (match.design_lab_template_id as CertificatePresetId) || 'classic_gold',
        );
      }
      return createDefaultDesign('classic_gold');
    },
    [templates],
  );

  const certToRenderValues = React.useCallback(
    (cert: IssuedCertificate): CertificateRenderValues => ({
      school_name: schoolName,
      certificate_type: cert.certificate_type,
      recipient_name: cert.recipient_name,
      recipient_code: cert.recipient_code,
      class_or_dept: cert.class_or_dept || '—',
      issue_date: cert.issue_date,
      serial_number: cert.serial_number,
      reason: cert.reason || 'Official Request',
      verification_hash: cert.verification_hash || cert.serial_number,
    }),
    [schoolName],
  );

  // Build crisp live PNG whenever preview drawer opens
  React.useEffect(() => {
    let active = true;
    if (drawerMode === 'preview' && previewCert) {
      setPreviewPngUrl('');
      void renderCertificateToPngDataUrl(
        resolveDesignForCert(previewCert),
        certToRenderValues(previewCert),
        1.5,
      )
        .then((url) => {
          if (active) setPreviewPngUrl(url);
        })
        .catch(() => {
          if (active) setPreviewPngUrl('');
        });
    }
    return () => {
      active = false;
    };
  }, [drawerMode, previewCert, resolveDesignForCert, certToRenderValues]);

  const saveTemplateMutation = useMutation({
    mutationFn: async (payload: StudioTemplateRecord) => {
      const body = {
        code: payload.code,
        title: payload.title,
        certificate_type: payload.certificate_type,
        template_html: payload.template_html,
        design_lab_template_id: payload.design_lab_template_id,
      };
      if (payload.id) {
        return apiClient.patch<{ data?: StudioTemplateRecord }>(`${TEMPLATES_URL}${payload.id}/`, body);
      }
      return apiClient.post<{ data?: StudioTemplateRecord }>(TEMPLATES_URL, body);
    },
    onSuccess: async (res) => {
      const saved = res.data?.data;
      if (saved?.id) setActiveTemplateId(saved.id);
      await queryClient.invalidateQueries({ queryKey: templatesQueryKey });
      toast.success(t('Template saved to backend', 'टेम्पलेट सर्वर पर सेव हो गया'));
    },
    onError: () => {
      toast.error(t('Could not save template.', 'टेम्पलेट सेव नहीं हो सका।'));
    },
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`${TEMPLATES_URL}${id}/`);
    },
    onSuccess: async () => {
      setActiveTemplateId(null);
      setStudioDesign(createDefaultDesign('classic_gold'));
      setConfirmState(null);
      await queryClient.invalidateQueries({ queryKey: templatesQueryKey });
      toast.success(t('Template deleted', 'टेम्पलेट हटा दिया गया'));
    },
  });

  const issueSingleMutation = useMutation({
    mutationFn: async () => {
      const serial = issueForm.serial_number.trim() || makeSerial(issueForm.certificate_type);
      const res = await apiClient.post<{ data?: IssuedCertificate }>(ISSUED_URL, {
        serial_number: serial,
        certificate_type: issueForm.certificate_type,
        recipient_code: issueForm.recipient_code.trim(),
        recipient_name: issueForm.recipient_name.trim(),
        class_or_dept: issueForm.class_or_dept.trim() || '—',
        issue_date: issueForm.issue_date || todayIso(),
        reason: issueForm.reason.trim() || 'Official Request',
        verification_hash: makeHash(serial, issueForm.recipient_code.trim()),
        status: 'Issued',
      });
      return res.data?.data ?? null;
    },
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: issuedQueryKey });
      toast.success(t('Certificate issued', 'प्रमाणपत्र जारी हो गया'));
      if (created) {
        setPreviewCert(created);
        setDrawerMode('preview');
      } else {
        setDrawerMode(null);
      }
    },
    onError: () => {
      toast.error(t('Could not issue certificate. Check serial uniqueness.', 'प्रमाणपत्र जारी नहीं हो सका।'));
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      await apiClient.patch(`${ISSUED_URL}${id}/`, { status });
    },
    onSuccess: async () => {
      setConfirmState(null);
      await queryClient.invalidateQueries({ queryKey: issuedQueryKey });
      toast.success(t('Status updated', 'स्थिति अपडेट हो गई'));
    },
  });

  const bulkIssueMutation = useMutation({
    mutationFn: async (recipients: BulkRecipient[]) => {
      const res = await apiClient.post<{ created_count: number; data: IssuedCertificate[] }>(
        BULK_ISSUE_URL,
        {
          certificate_type: bulkType,
          issue_date: bulkDate || todayIso(),
          reason: bulkReason.trim() || 'Official Request',
          recipients,
        },
      );
      return res.data;
    },
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: issuedQueryKey });
      toast.success(
        `${data.created_count} ${t('certificates issued & hashed!', 'प्रमाणपत्र जारी एवं हैश किए गए!')}`,
      );
      setSelectedStudentIds([]);
      setCsvRecipients([]);
      setTab('issued');
    },
    onError: () => {
      toast.error(t('Bulk issue failed.', 'थोक जारी करना विफल रहा।'));
    },
  });

  const handleDownloadCertPng = async (cert: IssuedCertificate) => {
    try {
      const url = await renderCertificateToPngDataUrl(
        resolveDesignForCert(cert),
        certToRenderValues(cert),
        2,
      );
      triggerDataUrlDownload(url, `${cert.serial_number}_${cert.recipient_name.replace(/\s+/g, '_')}.png`);
    } catch {
      toast.error(t('PNG export failed.', 'PNG एक्सपोर्ट विफल रहा।'));
    }
  };

  const handlePrintCert = async (cert: IssuedCertificate) => {
    const design = resolveDesignForCert(cert);
    const url = await renderCertificateToPngDataUrl(design, certToRenderValues(cert), 2);
    const isLand = design.orientation === 'landscape';
    printHtmlViaIframe(
      `<style>@page{size:A4 ${isLand ? 'landscape' : 'portrait'};margin:0;}html,body{margin:0;padding:0;background:#fff;}img{width:100vw;height:100vh;object-fit:contain;display:block;}</style><img src="${url}" alt="${escapeHtml(cert.serial_number)}" />`,
      `${cert.serial_number} - ${cert.certificate_type}`,
    );
  };

  const handleExportZip = async (rows: IssuedCertificate[]) => {
    if (rows.length === 0) return;
    setZipBusy(true);
    try {
      const zip = new JSZip();
      for (const cert of rows.slice(0, 60)) {
        const dataUrl = await renderCertificateToPngDataUrl(
          resolveDesignForCert(cert),
          certToRenderValues(cert),
          1.5,
        );
        const base64 = dataUrl.split(',')[1];
        if (base64) {
          zip.file(
            `${cert.serial_number}_${cert.recipient_name.replace(/[^A-Za-z0-9_-]+/g, '_')}.png`,
            base64,
            { base64: true },
          );
        }
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const dl = document.createElement('a');
      dl.href = URL.createObjectURL(blob);
      dl.download = `certificates_${todayIso()}.zip`;
      document.body.appendChild(dl);
      dl.click();
      document.body.removeChild(dl);
      window.setTimeout(() => URL.revokeObjectURL(dl.href), 1500);
      toast.success(`${Math.min(rows.length, 60)} ${t('certificates packed into ZIP', 'प्रमाणपत्र ZIP में डाउनलोड हुए')}`);
    } catch {
      toast.error(t('ZIP generation failed.', 'ZIP बनाने में त्रुटि हुई।'));
    } finally {
      setZipBusy(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = verifyCode.trim();
    if (!code) return;
    setVerifying(true);
    try {
      const res = await apiClient.get<{
        verified: boolean;
        is_revoked: boolean;
        data: IssuedCertificate | null;
      }>(`${VERIFY_URL}?code=${encodeURIComponent(code)}`);
      setVerifyResult({
        checked: true,
        verified: Boolean(res.data?.verified),
        is_revoked: Boolean(res.data?.is_revoked),
        data: res.data?.data ?? null,
      });
    } catch {
      toast.error(t('Verification lookup failed.', 'सत्यापन खोज विफल रही।'));
    } finally {
      setVerifying(false);
    }
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCsvRecipients(String(reader.result || ''));
      setCsvRecipients(parsed);
      toast.success(`${parsed.length} ${t('rows imported from CSV', 'पंक्तियाँ CSV से लोड हुईं')}`);
    };
    reader.readAsText(file);
  };

  const downloadSampleCsv = () => {
    const csv = 'name,code,class\nAarav Sharma,ADM-2026-101,Class 10-A\nPriya Verma,ADM-2026-102,Class 10-A\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const dl = document.createElement('a');
    dl.href = URL.createObjectURL(blob);
    dl.download = 'certificate_recipients_sample.csv';
    document.body.appendChild(dl);
    dl.click();
    document.body.removeChild(dl);
  };

  const filteredIssued = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return issuedList.filter((item) => {
      if (typeFilter !== 'ALL' && item.certificate_type !== typeFilter) return false;
      if (!q) return true;
      return [item.serial_number, item.recipient_name, item.recipient_code, item.class_or_dept, item.verification_hash]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [issuedList, search, typeFilter]);

  const classOptions = React.useMemo(
    () => Array.from(new Set(students.map((s) => s.class_section_label).filter(Boolean) as string[])).sort(),
    [students],
  );
  const filteredBulkStudents = React.useMemo(
    () => (bulkClassFilter === 'ALL' ? students : students.filter((s) => s.class_section_label === bulkClassFilter)),
    [students, bulkClassFilter],
  );

  const bulkRecipients: BulkRecipient[] =
    bulkSource === 'csv'
      ? csvRecipients
      : students
          .filter((s) => selectedStudentIds.includes(s.id))
          .map((s) => ({
            recipient_name: s.full_name,
            recipient_code: s.admission_number,
            class_or_dept: s.class_section_label || '—',
          }));

  const activeCount = issuedList.filter((c) => c.status.toLowerCase() !== 'revoked').length;
  const revokedCount = issuedList.length - activeCount;

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Top KPI Strip (Issued view) */}
      {tab === 'issued' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
          <VFStatCard
            title={t('Total Issued', 'कुल जारी')}
            value={issuedList.length}
            icon={<Award className="h-4 w-4" />}
            accentColor="blue"
            isLoading={issuedQuery.isLoading}
          />
          <VFStatCard
            title={t('Valid / Active', 'सक्रिय / मान्य')}
            value={activeCount}
            icon={<CheckCircle2 className="h-4 w-4" />}
            accentColor="emerald"
            isLoading={issuedQuery.isLoading}
          />
          <VFStatCard
            title={t('Revoked', 'रद्द')}
            value={revokedCount}
            icon={<XCircle className="h-4 w-4" />}
            accentColor="amber"
            isLoading={issuedQuery.isLoading}
          />
          <VFStatCard
            title={t('Saved Templates', 'सहेजे टेम्पलेट')}
            value={templates.length}
            icon={<LayoutTemplate className="h-4 w-4" />}
            accentColor="purple"
            isLoading={templatesQuery.isLoading}
          />
        </div>
      )}

      {/* Unified Suite Toolbar */}
      <VFPageToolbar>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex h-8 items-center gap-0.5 rounded-[4px] border border-border/80 bg-slate-100 p-0.5">
            {([
              { id: 'issued', label: t('Issued', 'जारी'), icon: <Award className="h-3.5 w-3.5" /> },
              { id: 'studio', label: t('Design Studio', 'डिज़ाइन स्टूडियो'), icon: <LayoutTemplate className="h-3.5 w-3.5" /> },
              { id: 'bulk', label: t('Bulk Issue', 'थोक जारी'), icon: <Layers className="h-3.5 w-3.5" /> },
              { id: 'verify', label: t('Verify', 'सत्यापन'), icon: <ShieldCheck className="h-3.5 w-3.5" /> },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-[3px] px-3 text-xs font-bold cursor-pointer whitespace-nowrap',
                  tab === item.id ? 'bg-white text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          {tab === 'issued' && (
            <>
              <VFSearchBar
                value={search}
                onChange={(v) => setSearch(v)}
                onSearch={(v) => setSearch(v)}
                placeholder={t('Search serial, name, hash...', 'क्रमांक, नाम, हैश खोजें...')}
                className="w-52 sm:w-60"
              />
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label={t('Certificate type filter', 'प्रकार फ़िल्टर')}
                className="h-8 px-2.5 rounded-[4px] border border-border bg-white text-xs font-semibold text-foreground"
              >
                <option value="ALL">{t('All Types', 'सभी प्रकार')}</option>
                {CERTIFICATE_TYPES.map((ct) => (
                  <option key={ct} value={ct}>{ct}</option>
                ))}
              </select>
            </>
          )}
        </div>

        {tab === 'issued' && (
          <div className="flex flex-wrap items-center gap-2">
            <VFButton
              variant="outline"
              size="sm"
              className="h-8 rounded-[4px]"
              disabled={zipBusy || filteredIssued.length === 0}
              leftIcon={<Archive className="h-3.5 w-3.5" />}
              onClick={() => void handleExportZip(filteredIssued)}
            >
              {zipBusy ? t('Packing...', 'बन रहा है...') : t('Export ZIP', 'ZIP डाउनलोड')}
            </VFButton>
            <VFButton
              size="sm"
              className="h-8 rounded-[4px] font-bold"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setIssueForm({
                  student_id: '',
                  template_id: templates[0]?.id || '',
                  certificate_type: templates[0]?.certificate_type || 'Bonafide',
                  serial_number: makeSerial(templates[0]?.certificate_type || 'Bonafide'),
                  recipient_name: '',
                  recipient_code: '',
                  class_or_dept: '',
                  issue_date: todayIso(),
                  reason: 'Official Request',
                });
                setDrawerMode('issue');
              }}
            >
              {t('Issue Certificate', 'प्रमाणपत्र जारी करें')}
            </VFButton>
          </div>
        )}
      </VFPageToolbar>

      {/* TAB 1: ISSUED REGISTRY */}
      {tab === 'issued' && (
        <div className="flex-1 min-h-0 rounded-[4px] border border-border bg-white overflow-y-auto no-scrollbar">
          {issuedQuery.isPending ? (
            <div className="p-4"><VFLoadingTable rows={5} cols={6} /></div>
          ) : filteredIssued.length === 0 ? (
            <div className="p-8">
              <VFEmptyState
                icon={<Award className="h-5 w-5" />}
                title={t('No certificates issued yet', 'अभी कोई प्रमाणपत्र जारी नहीं हुआ')}
                description={t('Issue a single certificate or use Bulk Issue for a full class / CSV.', 'एकल प्रमाणपत्र जारी करें या पूरी कक्षा के लिए थोक जारी उपयोग करें।')}
              />
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-border text-[10px] font-bold uppercase tracking-wider text-muted-foreground z-10">
                <tr>
                  <th className="px-4 py-2.5">{t('Serial No.', 'सीरियल क्र.')}</th>
                  <th className="px-4 py-2.5">{t('Recipient', 'प्राप्तकर्ता')}</th>
                  <th className="px-4 py-2.5">{t('ID / Code', 'आईडी कोड')}</th>
                  <th className="px-4 py-2.5">{t('Class', 'कक्षा')}</th>
                  <th className="px-4 py-2.5">{t('Type', 'प्रकार')}</th>
                  <th className="px-4 py-2.5">{t('Verify Hash', 'सत्यापन कोड')}</th>
                  <th className="px-4 py-2.5">{t('Status', 'स्थिति')}</th>
                  <th className="px-4 py-2.5 text-right">{t('Actions', 'कार्य')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredIssued.map((cert) => {
                  const isRevoked = cert.status.toLowerCase() === 'revoked';
                  return (
                    <tr key={cert.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-2.5 font-mono font-bold text-foreground whitespace-nowrap">{cert.serial_number}</td>
                      <td className="px-4 py-2.5 font-bold text-foreground">{cert.recipient_name}</td>
                      <td className="px-4 py-2.5 font-mono text-muted-foreground whitespace-nowrap">{cert.recipient_code}</td>
                      <td className="px-4 py-2.5 text-muted-foreground whitespace-nowrap">{cert.class_or_dept}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <VFBadge variant="outline" className="rounded-[3px] text-[10px]">{cert.certificate_type}</VFBadge>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {cert.verification_hash || '—'}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <VFBadge variant={isRevoked ? 'danger' : 'success'} className="rounded-[3px] text-[10px]">
                          {cert.status}
                        </VFBadge>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <VFButton size="icon" variant="outline" className="h-7 w-7 rounded-[4px]" title={t('Preview', 'प्रीव्यू')} onClick={() => { setPreviewCert(cert); setDrawerMode('preview'); }}>
                            <Eye className="h-3.5 w-3.5" />
                          </VFButton>
                          <VFButton size="icon" variant="outline" className="h-7 w-7 rounded-[4px]" title="PNG" onClick={() => void handleDownloadCertPng(cert)}>
                            <Download className="h-3.5 w-3.5" />
                          </VFButton>
                          <VFButton size="icon" variant="outline" className="h-7 w-7 rounded-[4px]" title={t('Print PDF', 'प्रिंट PDF')} onClick={() => void handlePrintCert(cert)}>
                            <Printer className="h-3.5 w-3.5" />
                          </VFButton>
                          <VFButton
                            size="sm"
                            variant="outline"
                            className={cn('h-7 rounded-[4px] text-[10px] font-bold', isRevoked ? 'text-emerald-700' : 'text-destructive')}
                            onClick={() =>
                              setConfirmState({
                                title: isRevoked ? t('Re-issue Certificate?', 'पुनः जारी करें?') : t('Revoke Certificate?', 'प्रमाणपत्र रद्द करें?'),
                                description: `${cert.serial_number} · ${cert.recipient_name}`,
                                confirmLabel: isRevoked ? t('Restore', 'पुनः सक्रिय') : t('Revoke', 'रद्द करें'),
                                onConfirm: () => statusMutation.mutate({ id: cert.id, status: isRevoked ? 'Issued' : 'Revoked' }),
                              })
                            }
                          >
                            {isRevoked ? <RotateCcw className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                          </VFButton>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TAB 2: DRAG-AND-DROP DESIGN STUDIO */}
      {tab === 'studio' && (
        <CertificateDesigner
          schoolName={schoolName}
          certificateTypes={CERTIFICATE_TYPES}
          templates={templates}
          activeTemplateId={activeTemplateId}
          initialDesign={studioDesign}
          initialMeta={studioMeta}
          saving={saveTemplateMutation.isPending}
          onSelectTemplate={(tmpl) => {
            setActiveTemplateId(tmpl.id ?? null);
            setStudioMeta({
              code: tmpl.code,
              title: tmpl.title,
              certificate_type: tmpl.certificate_type,
            });
            setStudioDesign(
              parseTemplateDesign(
                tmpl.template_html,
                (tmpl.design_lab_template_id as CertificatePresetId) || 'classic_gold',
              ),
            );
          }}
          onNewTemplate={() => {
            setActiveTemplateId(null);
            setStudioMeta({
              code: `TMPL-${Date.now().toString().slice(-4)}`,
              title: 'New Custom Certificate',
              certificate_type: 'Bonafide',
            });
            setStudioDesign(createDefaultDesign('classic_gold'));
          }}
          onSaveTemplate={(payload) => saveTemplateMutation.mutate(payload)}
          onDeleteTemplate={(id) =>
            setConfirmState({
              title: t('Delete Template?', 'टेम्पलेट हटाएँ?'),
              description: studioMeta.title,
              confirmLabel: t('Delete', 'हटाएँ'),
              onConfirm: () => deleteTemplateMutation.mutate(id),
            })
          }
        />
      )}

      {/* TAB 3: BULK ISSUE (CLASS / CSV) */}
      {tab === 'bulk' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 overflow-hidden">
          <div className="lg:col-span-4 rounded-[4px] border border-border bg-white p-4 space-y-3 overflow-y-auto no-scrollbar">
            <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
              {t('Batch Settings', 'बैच सेटिंग्स')}
            </p>
            <VFSelect
              label={t('Certificate Template', 'टेम्पलेट')}
              value={bulkTemplateId}
              onChange={(e) => {
                const id = String(e.target.value);
                setBulkTemplateId(id);
                const found = templates.find((x) => x.id === id);
                if (found) setBulkType(found.certificate_type);
              }}
              options={[
                { value: '', label: t('Default Classic Design', 'डिफ़ॉल्ट क्लासिक डिज़ाइन') },
                ...templates.map((tm) => ({ value: tm.id || '', label: `${tm.title} (${tm.certificate_type})` })),
              ]}
            />
            <VFSelect
              label={t('Certificate Type', 'प्रकार')}
              value={bulkType}
              onChange={(e) => setBulkType(String(e.target.value))}
              options={CERTIFICATE_TYPES.map((ct) => ({ value: ct, label: ct }))}
            />
            <VFInput
              type="date"
              label={t('Issue Date', 'जारी तिथि')}
              value={bulkDate}
              onChange={(e) => setBulkDate(e.target.value)}
            />
            <VFInput
              label={t('Reason / Purpose', 'उद्देश्य')}
              value={bulkReason}
              onChange={(e) => setBulkReason(e.target.value)}
            />

            <div className="pt-2 border-t border-border space-y-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                {t('Recipient Source', 'प्राप्तकर्ता स्रोत')}
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setBulkSource('students')}
                  className={cn(
                    'h-8 rounded-[4px] border text-xs font-bold cursor-pointer',
                    bulkSource === 'students' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-border text-muted-foreground',
                  )}
                >
                  {t('Class Students', 'कक्षा छात्र')}
                </button>
                <button
                  type="button"
                  onClick={() => setBulkSource('csv')}
                  className={cn(
                    'h-8 rounded-[4px] border text-xs font-bold cursor-pointer',
                    bulkSource === 'csv' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-border text-muted-foreground',
                  )}
                >
                  CSV Upload
                </button>
              </div>
            </div>

            {bulkSource === 'csv' && (
              <div className="space-y-2 pt-1">
                <input ref={csvInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvUpload} />
                <VFButton variant="outline" size="sm" className="w-full h-8 rounded-[4px]" leftIcon={<Upload className="h-3.5 w-3.5" />} onClick={() => csvInputRef.current?.click()}>
                  {t('Choose CSV File', 'CSV फ़ाइल चुनें')}
                </VFButton>
                <VFButton variant="ghost" size="sm" className="w-full h-7 rounded-[4px] text-[11px]" leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />} onClick={downloadSampleCsv}>
                  {t('Download Sample CSV', 'नमूना CSV डाउनलोड करें')}
                </VFButton>
              </div>
            )}

            <div className="pt-3 border-t border-border">
              <VFButton
                className="w-full h-9 rounded-[4px] font-bold"
                disabled={bulkRecipients.length === 0 || bulkIssueMutation.isPending}
                onClick={() => bulkIssueMutation.mutate(bulkRecipients)}
              >
                {bulkIssueMutation.isPending
                  ? t('Issuing batch...', 'बैच जारी हो रहा है...')
                  : `${t('Issue', 'जारी करें')} ${bulkRecipients.length} ${t('Certificates', 'प्रमाणपत्र')}`}
              </VFButton>
            </div>
          </div>

          <div className="lg:col-span-8 min-h-0 rounded-[4px] border border-border bg-white flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-border flex flex-wrap items-center justify-between gap-2 shrink-0">
              <span className="text-xs font-black text-foreground">
                {bulkSource === 'students'
                  ? `${t('Select Students', 'छात्र चुनें')} (${selectedStudentIds.length} ${t('selected', 'चयनित')})`
                  : `${t('CSV Preview', 'CSV प्रीव्यू')} (${csvRecipients.length} ${t('rows', 'पंक्तियाँ')})`}
              </span>
              {bulkSource === 'students' && (
                <div className="flex items-center gap-2">
                  <select
                    value={bulkClassFilter}
                    onChange={(e) => setBulkClassFilter(e.target.value)}
                    className="h-7 px-2 rounded-[3px] border border-border bg-white text-xs font-semibold"
                  >
                    <option value="ALL">{t('All Classes', 'सभी कक्षाएँ')}</option>
                    {classOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <button
                    type="button"
                    className="text-xs font-bold text-primary hover:underline cursor-pointer"
                    onClick={() => setSelectedStudentIds(filteredBulkStudents.map((s) => s.id))}
                  >
                    {t('Select All', 'सभी चुनें')}
                  </button>
                  <button
                    type="button"
                    className="text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                    onClick={() => setSelectedStudentIds([])}
                  >
                    {t('Clear', 'हटाएँ')}
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
              {bulkSource === 'students' ? (
                filteredBulkStudents.length === 0 ? (
                  <div className="p-8">
                    <VFEmptyState title={t('No students found', 'कोई छात्र नहीं मिला')} description={t('No students match this class filter.', 'इस कक्षा में कोई छात्र नहीं है।')} />
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <tbody className="divide-y divide-border">
                      {filteredBulkStudents.map((st) => {
                        const checked = selectedStudentIds.includes(st.id);
                        return (
                          <tr key={st.id} className="hover:bg-slate-50">
                            <td className="px-4 py-2 w-10">
                              <VFCheckbox
                                label=""
                                checked={checked}
                                onChange={() =>
                                  setSelectedStudentIds((prev) =>
                                    prev.includes(st.id) ? prev.filter((x) => x !== st.id) : [...prev, st.id],
                                  )
                                }
                              />
                            </td>
                            <td className="px-2 py-2 font-bold text-foreground">{st.full_name}</td>
                            <td className="px-2 py-2 font-mono text-muted-foreground">{st.admission_number}</td>
                            <td className="px-4 py-2 text-right text-muted-foreground">{st.class_section_label || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )
              ) : csvRecipients.length === 0 ? (
                <div className="p-8">
                  <VFEmptyState
                    icon={<FileSpreadsheet className="h-5 w-5" />}
                    title={t('Upload a CSV file', 'CSV फ़ाइल अपलोड करें')}
                    description={t('Columns: name, code, class (first row header optional).', 'कॉलम: name, code, class।')}
                  />
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-border text-[10px] font-bold uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2">{t('Name', 'नाम')}</th>
                      <th className="px-4 py-2">{t('Code / ID', 'कोड')}</th>
                      <th className="px-4 py-2">{t('Class / Dept', 'कक्षा')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {csvRecipients.map((r, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-2 font-bold text-foreground">{r.recipient_name}</td>
                        <td className="px-4 py-2 font-mono text-muted-foreground">{r.recipient_code}</td>
                        <td className="px-4 py-2 text-muted-foreground">{r.class_or_dept}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: VERIFY CERTIFICATE */}
      {tab === 'verify' && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex items-start justify-center p-4">
          <div className="w-full max-w-xl rounded-[4px] border border-border bg-white p-6 space-y-5">
            <div className="space-y-1">
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                {t('Certificate Authenticity Verification', 'प्रमाणपत्र प्रामाणिकता सत्यापन')}
              </h3>
              <p className="text-xs text-muted-foreground">
                {t(
                  'Enter any Serial Number (e.g. BONA-2026-0001) or Verification Hash (VF-...) issued by this institution.',
                  'इस संस्थान द्वारा जारी सीरियल नंबर या सत्यापन हैश (VF-...) दर्ज करें।',
                )}
              </p>
            </div>

            <form onSubmit={(e) => void handleVerifySubmit(e)} className="flex gap-2">
              <VFInput
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                placeholder="BONA-2026-0001 / VF-XXXXXXXX"
                className="font-mono text-xs flex-1"
              />
              <VFButton type="submit" size="sm" className="h-9 rounded-[4px] font-bold" disabled={verifying || !verifyCode.trim()}>
                {verifying ? t('Checking...', 'जाँच रहा है...') : t('Verify', 'सत्यापित करें')}
              </VFButton>
            </form>

            {verifyResult?.checked && (
              !verifyResult.data ? (
                <div className="p-4 rounded-[4px] border border-red-200 bg-red-50 flex items-center gap-3 text-xs text-red-800">
                  <XCircle className="h-5 w-5 shrink-0" />
                  <div>
                    <p className="font-black">{t('Certificate Not Found', 'प्रमाणपत्र नहीं मिला')}</p>
                    <p>{t('No matching record exists in this school registry.', 'इस विद्यालय रजिस्टर में कोई मेल खाता रिकॉर्ड नहीं मिला।')}</p>
                  </div>
                </div>
              ) : verifyResult.is_revoked ? (
                <div className="p-4 rounded-[4px] border border-amber-300 bg-amber-50 space-y-2 text-xs text-amber-900">
                  <div className="flex items-center gap-2 font-black">
                    <XCircle className="h-5 w-5 text-amber-700" />
                    {t('REVOKED CERTIFICATE', 'रद्द किया गया प्रमाणपत्र')}
                  </div>
                  <p>{verifyResult.data.serial_number} · {verifyResult.data.recipient_name}</p>
                </div>
              ) : (
                <div className="p-4 rounded-[4px] border border-emerald-300 bg-emerald-50/70 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-emerald-800 font-black">
                      <CheckCircle2 className="h-5 w-5" />
                      {t('VALID & AUTHENTIC', 'मान्य एवं प्रामाणिक')}
                    </div>
                    <VFBadge variant="success" className="rounded-[3px] font-mono text-[10px]">
                      {verifyResult.data.verification_hash}
                    </VFBadge>
                  </div>
                  <div className="flex items-center justify-between gap-4 pt-2 border-t border-emerald-200">
                    <div className="space-y-1">
                      <p className="font-black text-sm text-foreground">{verifyResult.data.recipient_name}</p>
                      <p className="font-mono text-muted-foreground">{verifyResult.data.recipient_code} · {verifyResult.data.class_or_dept}</p>
                      <p className="text-foreground"><strong>{verifyResult.data.certificate_type}</strong> · {verifyResult.data.serial_number}</p>
                      <p className="text-muted-foreground">{t('Issued:', 'जारी तिथि:')} {verifyResult.data.issue_date}</p>
                    </div>
                    <VerificationCodeSvg code={verifyResult.data.verification_hash || verifyResult.data.serial_number} size={74} />
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* SINGLE REUSED DRAWER: Issue Single / Preview High-Res Certificate */}
      <VFDrawer
        isOpen={drawerMode !== null}
        onClose={() => setDrawerMode(null)}
        title={
          drawerMode === 'issue'
            ? t('Issue Official Certificate', 'आधिकारिक प्रमाणपत्र जारी करें')
            : previewCert
              ? `${previewCert.certificate_type} — ${previewCert.serial_number}`
              : ''
        }
        className={drawerMode === 'preview' ? 'max-w-3xl' : 'max-w-lg'}
        footerActions={
          drawerMode === 'issue' ? (
            <div className="flex justify-end gap-2 w-full">
              <VFButton variant="outline" size="sm" className="rounded-[4px]" onClick={() => setDrawerMode(null)}>
                {t('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                size="sm"
                type="submit"
                form="cert-issue-single-form"
                className="rounded-[4px] font-bold"
                disabled={issueSingleMutation.isPending}
              >
                {issueSingleMutation.isPending ? t('Issuing...', 'जारी हो रहा है...') : t('Issue & Preview', 'जारी करें व देखें')}
              </VFButton>
            </div>
          ) : drawerMode === 'preview' && previewCert ? (
            <div className="flex items-center justify-end gap-2 w-full">
              <VFButton variant="outline" size="sm" className="rounded-[4px]" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={() => void handleDownloadCertPng(previewCert)}>
                {t('Download PNG', 'PNG डाउनलोड')}
              </VFButton>
              <VFButton size="sm" className="rounded-[4px] font-bold" leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={() => void handlePrintCert(previewCert)}>
                {t('Print A4 PDF', 'A4 PDF प्रिंट')}
              </VFButton>
            </div>
          ) : undefined
        }
      >
        {drawerMode === 'issue' && (
          <form
            id="cert-issue-single-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!issueForm.recipient_name.trim() || !issueForm.recipient_code.trim()) return;
              issueSingleMutation.mutate();
            }}
            className="space-y-3"
          >
            <VFSelect
              label={t('Select Student (Optional)', 'छात्र चुनें (वैकल्पिक)')}
              value={issueForm.student_id}
              onChange={(e) => {
                const sid = String(e.target.value);
                const s = students.find((x) => x.id === sid);
                setIssueForm((prev) => ({
                  ...prev,
                  student_id: sid,
                  recipient_name: s?.full_name || prev.recipient_name,
                  recipient_code: s?.admission_number || prev.recipient_code,
                  class_or_dept: s?.class_section_label || prev.class_or_dept,
                }));
              }}
              options={[
                { value: '', label: t('-- Manual Entry --', '-- स्वयं भरें --') },
                ...students.map((s) => ({
                  value: s.id,
                  label: `${s.full_name} (${s.admission_number})`,
                })),
              ]}
            />
            <div className="grid grid-cols-2 gap-3">
              <VFSelect
                label={t('Certificate Type', 'प्रकार')}
                value={issueForm.certificate_type}
                onChange={(e) => {
                  const ct = String(e.target.value);
                  setIssueForm((prev) => ({ ...prev, certificate_type: ct, serial_number: makeSerial(ct) }));
                }}
                options={CERTIFICATE_TYPES.map((ct) => ({ value: ct, label: ct }))}
              />
              <VFInput
                label={t('Serial Number', 'सीरियल क्रमांक')}
                value={issueForm.serial_number}
                onChange={(e) => setIssueForm((p) => ({ ...p, serial_number: e.target.value }))}
                className="font-mono"
              />
            </div>
            <VFInput
              label={t('Recipient Name *', 'प्राप्तकर्ता का नाम *')}
              value={issueForm.recipient_name}
              onChange={(e) => setIssueForm((p) => ({ ...p, recipient_name: e.target.value }))}
            />
            <div className="grid grid-cols-2 gap-3">
              <VFInput
                label={t('ID / Admission No. *', 'आईडी / प्रवेश क्र. *')}
                value={issueForm.recipient_code}
                onChange={(e) => setIssueForm((p) => ({ ...p, recipient_code: e.target.value }))}
                className="font-mono"
              />
              <VFInput
                label={t('Class / Dept', 'कक्षा / विभाग')}
                value={issueForm.class_or_dept}
                onChange={(e) => setIssueForm((p) => ({ ...p, class_or_dept: e.target.value }))}
              />
            </div>
            <VFInput
              type="date"
              label={t('Issue Date', 'जारी तिथि')}
              value={issueForm.issue_date}
              onChange={(e) => setIssueForm((p) => ({ ...p, issue_date: e.target.value }))}
            />
            <VFInput
              label={t('Reason / Purpose', 'उद्देश्य')}
              value={issueForm.reason}
              onChange={(e) => setIssueForm((p) => ({ ...p, reason: e.target.value }))}
            />
          </form>
        )}

        {drawerMode === 'preview' && previewCert && (
          <div className="space-y-3">
            <div className="rounded-[4px] border border-border bg-slate-100 p-3 flex items-center justify-center min-h-[280px]">
              {previewPngUrl ? (
                <img src={previewPngUrl} alt={previewCert.serial_number} className="w-full h-auto rounded-[2px] shadow-sm border border-slate-300" />
              ) : (
                <p className="text-xs text-muted-foreground">{t('Rendering high-resolution certificate...', 'उच्च-गुणवत्ता प्रमाणपत्र तैयार हो रहा है...')}</p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
              <span className="font-mono text-muted-foreground">
                {t('Verification Hash:', 'सत्यापन हैश:')} <strong className="text-foreground">{previewCert.verification_hash || '—'}</strong>
              </span>
              <VFBadge variant={previewCert.status.toLowerCase() === 'revoked' ? 'danger' : 'success'} className="rounded-[3px] text-[10px]">
                {previewCert.status}
              </VFBadge>
            </div>
          </div>
        )}
      </VFDrawer>

      {/* Confirmation Modal */}
      <VFConfirmDialog
        isOpen={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || t('Confirm', 'पुष्टि करें')}
        cancelLabel={t('Cancel', 'रद्द करें')}
        onConfirm={() => confirmState?.onConfirm()}
      />
    </VFPageContainer>
  );
}
