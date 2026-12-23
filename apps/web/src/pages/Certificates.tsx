import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFDrawer,
  VFPageContainer,
  VFStatusChip,
  VFTable,
  VFTabs,
} from '@vidyafloww/ui';
import {
  Award,
  CheckCircle2,
  FileText,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';

interface CertificateTemplate {
  id: string;
  code: string;
  title: string;
  certificate_type: string;
  template_html: string;
  design_lab_template_id: string;
  created_at: string;
}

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
  primary_guardian_name?: string;
  status?: string;
}

interface TemplateFormState {
  id?: string;
  code: string;
  title: string;
  certificate_type: string;
  template_html: string;
  design_lab_template_id: string;
}

interface IssueFormState {
  student_id: string;
  template_id: string;
  serial_number: string;
  certificate_type: string;
  recipient_code: string;
  recipient_name: string;
  class_or_dept: string;
  issue_date: string;
  reason: string;
  status: string;
}

const TEMPLATES_URL = '/api/v1/operations/certificates/templates/';
const ISSUED_URL = '/api/v1/operations/certificates/issued/';

const CERTIFICATE_TYPES = [
  'Bonafide',
  'TC',
  'Character',
  'Merit',
  'Participation',
  'Experience',
] as const;

const INPUT_CLASS =
  'w-full rounded-[4px] border border-border bg-background px-3 py-2 text-sm font-normal text-foreground focus:outline-none focus:ring-1 focus:ring-primary';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function generateSerialNumber(certType: string): string {
  const prefix = certType.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'CERT';
  const year = new Date().getFullYear();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${year}-${suffix}`;
}

function generateVerificationHash(serial: string, recipientCode: string): string {
  const raw = `${serial}:${recipientCode}:${Date.now()}`;
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  }
  return `VF-${hash.toString(16).toUpperCase().padStart(8, '0')}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function interpolateTemplateBody(
  templateHtml: string,
  cert: IssuedCertificate,
  schoolName: string
): string {
  const plain = templateHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!plain) return '';
  return plain
    .replace(/\{\{\s*recipient_name\s*\}\}/gi, cert.recipient_name)
    .replace(/\{\{\s*recipient_code\s*\}\}/gi, cert.recipient_code)
    .replace(/\{\{\s*class_or_dept\s*\}\}/gi, cert.class_or_dept)
    .replace(/\{\{\s*issue_date\s*\}\}/gi, cert.issue_date)
    .replace(/\{\{\s*serial_number\s*\}\}/gi, cert.serial_number)
    .replace(/\{\{\s*certificate_type\s*\}\}/gi, cert.certificate_type)
    .replace(/\{\{\s*reason\s*\}\}/gi, cert.reason || 'Official Request')
    .replace(/\{\{\s*school_name\s*\}\}/gi, schoolName);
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
  const t = React.useCallback((en: string, hindi: string) => (hi ? hindi : en), [hi]);

  const membership = useGlobalStore((s) => s.activeMembership);
  const schoolProfile = useGlobalStore((s) => s.schoolProfile);
  const queryClient = useQueryClient();

  const schoolName =
    schoolProfile?.name || membership?.school_name || t('VidyaFloww Institution', 'विद्याफ़्लो संस्थान');

  const [activeTab, setActiveTab] = React.useState<string>('issued');
  const [issuedSearch, setIssuedSearch] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState<string>('ALL');
  const [templateSearch, setTemplateSearch] = React.useState('');
  const [studentFilter, setStudentFilter] = React.useState('');

  const [showIssueForm, setShowIssueForm] = React.useState(false);
  const [issueForm, setIssueForm] = React.useState<IssueFormState>(() => ({
    student_id: '',
    template_id: '',
    serial_number: generateSerialNumber('Bonafide'),
    certificate_type: 'Bonafide',
    recipient_code: '',
    recipient_name: '',
    class_or_dept: '',
    issue_date: todayIsoDate(),
    reason: 'Official Request',
    status: 'Issued',
  }));

  const [templateDraft, setTemplateDraft] = React.useState<TemplateFormState | null>(null);
  const [previewCert, setPreviewCert] = React.useState<IssuedCertificate | null>(null);

  const templatesQueryKey = React.useMemo(() => ['certificates-templates', scope], [scope]);
  const issuedQueryKey = React.useMemo(() => ['certificates-issued', scope], [scope]);
  const studentsQueryKey = React.useMemo(() => ['certificates-students', scope], [scope]);

  const templatesQuery = useQuery({
    queryKey: templatesQueryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      extractApiList<CertificateTemplate>(await apiClient.get(TEMPLATES_URL, { signal })),
  });

  const issuedQuery = useQuery({
    queryKey: issuedQueryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      extractApiList<IssuedCertificate>(await apiClient.get(ISSUED_URL, { signal })),
  });

  const studentsQuery = useQuery({
    queryKey: studentsQueryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      extractApiList<StudentRecord>(await apiClient.get(API_ENDPOINTS.STUDENTS.LIST, { signal })),
  });

  const issueMutation = useMutation({
    mutationFn: async (form: IssueFormState) => {
      const serial = form.serial_number.trim();
      const recipientCode = form.recipient_code.trim();
      const payload = {
        serial_number: serial,
        certificate_type: form.certificate_type.trim() || 'Bonafide',
        recipient_code: recipientCode,
        recipient_name: form.recipient_name.trim(),
        class_or_dept: form.class_or_dept.trim() || '—',
        issue_date: form.issue_date || todayIsoDate(),
        reason: form.reason.trim() || 'Official Request',
        verification_hash: generateVerificationHash(serial, recipientCode),
        status: form.status || 'Issued',
      };
      const res = await apiClient.post<{ data?: IssuedCertificate }>(ISSUED_URL, payload);
      return res.data?.data ?? null;
    },
    onSuccess: async (created) => {
      setShowIssueForm(false);
      setIssueForm({
        student_id: '',
        template_id: '',
        serial_number: generateSerialNumber('Bonafide'),
        certificate_type: 'Bonafide',
        recipient_code: '',
        recipient_name: '',
        class_or_dept: '',
        issue_date: todayIsoDate(),
        reason: 'Official Request',
        status: 'Issued',
      });
      await queryClient.invalidateQueries({ queryKey: issuedQueryKey });
      if (created) {
        setPreviewCert(created);
      }
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      await apiClient.patch(`${ISSUED_URL}${id}/`, { status });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: issuedQueryKey });
    },
  });

  const saveTemplateMutation = useMutation({
    mutationFn: async (draft: TemplateFormState) => {
      const body = {
        code: draft.code.trim(),
        title: draft.title.trim(),
        certificate_type: draft.certificate_type.trim() || 'Bonafide',
        template_html: draft.template_html,
        design_lab_template_id: draft.design_lab_template_id.trim(),
      };
      if (draft.id) {
        await apiClient.patch(`${TEMPLATES_URL}${draft.id}/`, body);
      } else {
        await apiClient.post(TEMPLATES_URL, body);
      }
    },
    onSuccess: async () => {
      setTemplateDraft(null);
      await queryClient.invalidateQueries({ queryKey: templatesQueryKey });
    },
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`${TEMPLATES_URL}${id}/`);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: templatesQueryKey });
    },
  });

  const templates = templatesQuery.data ?? [];
  const issuedList = issuedQuery.data ?? [];
  const students = studentsQuery.data ?? [];

  const filteredStudents = React.useMemo(() => {
    const q = studentFilter.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) =>
      [s.full_name, s.admission_number, s.class_section_label ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [students, studentFilter]);

  const filteredIssued = React.useMemo(() => {
    const q = issuedSearch.trim().toLowerCase();
    return issuedList.filter((item) => {
      if (typeFilter !== 'ALL' && item.certificate_type !== typeFilter) return false;
      if (!q) return true;
      return [
        item.serial_number,
        item.certificate_type,
        item.recipient_code,
        item.recipient_name,
        item.class_or_dept,
        item.reason,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [issuedList, issuedSearch, typeFilter]);

  const filteredTemplates = React.useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter((tmpl) =>
      [tmpl.code, tmpl.title, tmpl.certificate_type].join(' ').toLowerCase().includes(q)
    );
  }, [templates, templateSearch]);

  const handleSelectStudent = (studentId: string) => {
    const student = students.find((s) => s.id === studentId);
    if (!student) {
      setIssueForm((prev) => ({ ...prev, student_id: '' }));
      return;
    }
    setIssueForm((prev) => ({
      ...prev,
      student_id: student.id,
      recipient_code: student.admission_number,
      recipient_name: student.full_name,
      class_or_dept: student.class_section_label || prev.class_or_dept || '—',
    }));
  };

  const handleSelectTemplateForIssue = (templateId: string) => {
    const tmpl = templates.find((item) => item.id === templateId);
    if (!tmpl) {
      setIssueForm((prev) => ({ ...prev, template_id: '' }));
      return;
    }
    setIssueForm((prev) => ({
      ...prev,
      template_id: tmpl.id,
      certificate_type: tmpl.certificate_type,
      serial_number: generateSerialNumber(tmpl.certificate_type),
    }));
  };

  const matchingTemplateForPreview = React.useMemo(() => {
    if (!previewCert) return undefined;
    return templates.find(
      (tmpl) =>
        tmpl.certificate_type.toLowerCase() === previewCert.certificate_type.toLowerCase() &&
        tmpl.template_html.trim().length > 0
    );
  }, [previewCert, templates]);

  const previewBodyText = React.useMemo(() => {
    if (!previewCert) return '';
    if (matchingTemplateForPreview) {
      const interpolated = interpolateTemplateBody(
        matchingTemplateForPreview.template_html,
        previewCert,
        schoolName
      );
      if (interpolated) return interpolated;
    }
    return hi
      ? `यह प्रमाणित किया जाता है कि ${previewCert.recipient_name} (प्रवेश/पहचान क्रमांक: ${previewCert.recipient_code}), कक्षा/विभाग ${previewCert.class_or_dept}, इस संस्थान के नियमित एवं सद्चरित्र विद्यार्थी/सदस्य हैं। यह ${previewCert.certificate_type} प्रमाणपत्र "${previewCert.reason || 'आधिकारिक अनुरोध'}" के उद्देश्य से जारी किया गया है।`
      : `This is to certify that ${previewCert.recipient_name} (ID: ${previewCert.recipient_code}), of Class / Department ${previewCert.class_or_dept}, is a bonafide member of ${schoolName}. This ${previewCert.certificate_type} certificate is issued on ${previewCert.issue_date} for "${previewCert.reason || 'Official Request'}".`;
  }, [previewCert, matchingTemplateForPreview, schoolName, hi]);

  const handlePrintCertificate = (cert: IssuedCertificate) => {
    const win = window.open('', '_blank', 'width=960,height=720');
    if (!win) return;
    const tmpl = templates.find(
      (item) =>
        item.certificate_type.toLowerCase() === cert.certificate_type.toLowerCase() &&
        item.template_html.trim().length > 0
    );
    const bodyText = tmpl
      ? interpolateTemplateBody(tmpl.template_html, cert, schoolName)
      : `This is to certify that ${cert.recipient_name} (ID: ${cert.recipient_code}), of Class / Department ${cert.class_or_dept}, is a bonafide member of ${schoolName}. This ${cert.certificate_type} certificate is issued on ${cert.issue_date} for "${cert.reason || 'Official Request'}".`;

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(cert.serial_number)} - ${escapeHtml(cert.certificate_type)}</title>
  <style>
    @page { size: A4 landscape; margin: 16mm; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #fff; }
    .sheet { border: 3px double #1e293b; padding: 36px 44px; min-height: 520px; display: flex; flex-direction: column; justify-content: space-between; }
    .top { display: flex; justify-content: space-between; font-size: 12px; color: #475569; border-bottom: 1px solid #cbd5e1; padding-bottom: 12px; }
    .school { text-align: center; margin-top: 18px; }
    .school h1 { margin: 0; font-size: 26px; letter-spacing: 0.04em; text-transform: uppercase; }
    .badge { display: inline-block; margin-top: 14px; padding: 6px 18px; border: 1px solid #0f172a; font-size: 15px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
    .content { margin: 28px 0; font-size: 17px; line-height: 1.75; text-align: center; }
    .meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; padding: 14px 0; font-size: 13px; }
    .meta div strong { display: block; color: #475569; font-size: 11px; text-transform: uppercase; margin-bottom: 2px; }
    .footer { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 40px; font-size: 13px; }
    .sig { border-top: 1px solid #334155; padding-top: 6px; min-width: 180px; text-align: center; font-weight: 600; }
  </style>
</head>
<body>
  <div class="sheet">
    <div>
      <div class="top">
        <span>Serial No: <strong>${escapeHtml(cert.serial_number)}</strong></span>
        <span>Status: <strong>${escapeHtml(cert.status)}</strong></span>
        <span>Issue Date: <strong>${escapeHtml(cert.issue_date)}</strong></span>
      </div>
      <div class="school">
        <h1>${escapeHtml(schoolName)}</h1>
        <div class="badge">${escapeHtml(cert.certificate_type)} Certificate</div>
      </div>
      <div class="content">${escapeHtml(bodyText)}</div>
      <div class="meta">
        <div><strong>Recipient Name</strong>${escapeHtml(cert.recipient_name)}</div>
        <div><strong>Admission / ID Code</strong>${escapeHtml(cert.recipient_code)}</div>
        <div><strong>Class / Department</strong>${escapeHtml(cert.class_or_dept)}</div>
      </div>
    </div>
    <div class="footer">
      <div>
        <div>Verification Hash: <code>${escapeHtml(cert.verification_hash || cert.id)}</code></div>
        <div>Reason: ${escapeHtml(cert.reason || 'Official Request')}</div>
      </div>
      <div class="sig">Principal / Authorized Signatory</div>
    </div>
  </div>
</body>
</html>`;

    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  };

  const formatDate = (value: string) =>
    value
      ? new Date(`${value}T00:00:00`).toLocaleDateString(hi ? 'hi-IN' : 'en-IN', {
          dateStyle: 'medium',
        })
      : '—';

  const issuedTabContent = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-sm">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              className={`${INPUT_CLASS} pl-8`}
              value={issuedSearch}
              onChange={(e) => setIssuedSearch(e.target.value)}
              placeholder={t(
                'Search serial, student name, ID…',
                'क्रमांक, विद्यार्थी नाम, आईडी खोजें…'
              )}
              aria-label={t('Search issued certificates', 'जारी प्रमाणपत्र खोजें')}
            />
          </div>
          <select
            className={`${INPUT_CLASS} w-auto min-w-[160px]`}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label={t('Filter by certificate type', 'प्रकार से फ़िल्टर करें')}
          >
            <option value="ALL">{t('All types', 'सभी प्रकार')}</option>
            {CERTIFICATE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <VFButton
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw size={14} />}
            disabled={issuedQuery.isFetching}
            onClick={() => void issuedQuery.refetch()}
          >
            {t('Refresh', 'रीफ़्रेश करें')}
          </VFButton>
          <VFButton
            size="sm"
            leftIcon={<Plus size={14} />}
            onClick={() => {
              issueMutation.reset();
              setShowIssueForm((prev) => !prev);
            }}
          >
            {showIssueForm
              ? t('Close form', 'फ़ॉर्म बंद करें')
              : t('Issue certificate', 'प्रमाणपत्र जारी करें')}
          </VFButton>
        </div>
      </div>

      {showIssueForm && (
        <VFCard
          title={t('Issue Official Certificate', 'आधिकारिक प्रमाणपत्र जारी करें')}
          description={t(
            'Select a student from the directory or enter recipient details to generate a serial-numbered certificate.',
            'सीरियल नंबर वाला प्रमाणपत्र जारी करने के लिए विद्यार्थी चुनें या प्राप्तकर्ता विवरण दर्ज करें।'
          )}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!issueMutation.isPending) {
                issueMutation.mutate(issueForm);
              }
            }}
          >
            <fieldset disabled={issueMutation.isPending} className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 space-y-1">
                <label className="block text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  {t('Select Student (Directory)', 'विद्यार्थी चुनें (डायरेक्टरी)')}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="search"
                    className={INPUT_CLASS}
                    value={studentFilter}
                    onChange={(e) => setStudentFilter(e.target.value)}
                    placeholder={t('Filter students…', 'विद्यार्थी खोजें…')}
                    aria-label={t('Filter student list', 'विद्यार्थी सूची फ़िल्टर करें')}
                  />
                  <select
                    className={INPUT_CLASS}
                    value={issueForm.student_id}
                    onChange={(e) => handleSelectStudent(e.target.value)}
                    aria-label={t('Choose student', 'विद्यार्थी चुनें')}
                  >
                    <option value="">
                      {studentsQuery.isLoading
                        ? t('Loading students…', 'विद्यार्थी लोड हो रहे हैं…')
                        : t('-- Select student (or fill manually) --', '-- विद्यार्थी चुनें (या स्वयं भरें) --')}
                    </option>
                    {filteredStudents.map((student) => (
                      <option key={student.id} value={student.id}>
                        {student.full_name} ({student.admission_number})
                        {student.class_section_label ? ` · ${student.class_section_label}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  {t('Use Template (Optional)', 'टेम्पलेट चुनें (वैकल्पिक)')}
                </label>
                <select
                  className={INPUT_CLASS}
                  value={issueForm.template_id}
                  onChange={(e) => handleSelectTemplateForIssue(e.target.value)}
                >
                  <option value="">{t('-- Custom / Direct --', '-- कस्टम / सीधा --')}</option>
                  {templates.map((tmpl) => (
                    <option key={tmpl.id} value={tmpl.id}>
                      {tmpl.title} ({tmpl.certificate_type})
                    </option>
                  ))}
                </select>
              </div>

              <label className="grid gap-1 text-sm font-semibold">
                {t('Certificate Type', 'प्रमाणपत्र प्रकार')}
                <select
                  className={INPUT_CLASS}
                  required
                  value={issueForm.certificate_type}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    setIssueForm((prev) => ({
                      ...prev,
                      certificate_type: nextType,
                      serial_number: generateSerialNumber(nextType),
                    }));
                  }}
                >
                  {CERTIFICATE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 text-sm font-semibold">
                {t('Serial Number', 'सीरियल क्रमांक')}
                <input
                  className={INPUT_CLASS}
                  required
                  maxLength={60}
                  value={issueForm.serial_number}
                  onChange={(e) =>
                    setIssueForm((prev) => ({ ...prev, serial_number: e.target.value }))
                  }
                />
              </label>

              <label className="grid gap-1 text-sm font-semibold">
                {t('Issue Date', 'जारी तिथि')}
                <input
                  type="date"
                  className={INPUT_CLASS}
                  required
                  value={issueForm.issue_date}
                  onChange={(e) =>
                    setIssueForm((prev) => ({ ...prev, issue_date: e.target.value }))
                  }
                />
              </label>

              <label className="grid gap-1 text-sm font-semibold">
                {t('Recipient Name', 'प्राप्तकर्ता का नाम')}
                <input
                  className={INPUT_CLASS}
                  required
                  maxLength={150}
                  pattern=".*\S.*"
                  value={issueForm.recipient_name}
                  onChange={(e) =>
                    setIssueForm((prev) => ({ ...prev, recipient_name: e.target.value }))
                  }
                />
              </label>

              <label className="grid gap-1 text-sm font-semibold">
                {t('Admission / ID Code', 'प्रवेश / पहचान क्रमांक')}
                <input
                  className={INPUT_CLASS}
                  required
                  maxLength={50}
                  pattern=".*\S.*"
                  value={issueForm.recipient_code}
                  onChange={(e) =>
                    setIssueForm((prev) => ({ ...prev, recipient_code: e.target.value }))
                  }
                />
              </label>

              <label className="grid gap-1 text-sm font-semibold">
                {t('Class / Department', 'कक्षा / विभाग')}
                <input
                  className={INPUT_CLASS}
                  required
                  maxLength={60}
                  value={issueForm.class_or_dept}
                  onChange={(e) =>
                    setIssueForm((prev) => ({ ...prev, class_or_dept: e.target.value }))
                  }
                />
              </label>

              <label className="grid gap-1 text-sm font-semibold md:col-span-3">
                {t('Reason / Purpose', 'कारण / उद्देश्य')}
                <input
                  className={INPUT_CLASS}
                  maxLength={255}
                  value={issueForm.reason}
                  onChange={(e) => setIssueForm((prev) => ({ ...prev, reason: e.target.value }))}
                />
              </label>
            </fieldset>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {issueMutation.isError && (
                <span role="alert" className="text-xs font-semibold text-destructive mr-auto">
                  {t(
                    'Unable to issue certificate. Ensure serial number is unique and permissions are valid.',
                    'प्रमाणपत्र जारी नहीं हो सका। सुनिश्चित करें कि सीरियल नंबर अद्वितीय है और अनुमतियाँ मान्य हैं।'
                  )}
                </span>
              )}
              <VFButton
                type="button"
                variant="outline"
                onClick={() => setShowIssueForm(false)}
              >
                {t('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                type="submit"
                leftIcon={<UserCheck size={14} />}
                disabled={issueMutation.isPending}
              >
                {issueMutation.isPending
                  ? t('Issuing…', 'जारी हो रहा है…')
                  : t('Issue & Preview', 'जारी करें और देखें')}
              </VFButton>
            </div>
          </form>
        </VFCard>
      )}

      <VFCard
        title={t('Issued Certificates Register', 'जारी प्रमाणपत्र रजिस्टर')}
        actions={
          <VFBadge variant="default">
            {filteredIssued.length} {t('records', 'प्रविष्टियाँ')}
          </VFBadge>
        }
      >
        {issuedQuery.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {t('Unable to load issued certificates.', 'जारी प्रमाणपत्र लोड नहीं हो सके।')}
          </p>
        ) : issuedQuery.isLoading ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t('Loading certificates…', 'प्रमाणपत्र लोड हो रहे हैं…')}
          </p>
        ) : filteredIssued.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t('No certificates found.', 'कोई प्रमाणपत्र नहीं मिला।')}
          </p>
        ) : (
          <VFTable>
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="p-3">{t('Serial No.', 'सीरियल क्र.')}</th>
                <th className="p-3">{t('Type', 'प्रकार')}</th>
                <th className="p-3">{t('Recipient', 'प्राप्तकर्ता')}</th>
                <th className="p-3">{t('Class / Dept', 'कक्षा / विभाग')}</th>
                <th className="p-3">{t('Issue Date', 'जारी तिथि')}</th>
                <th className="p-3">{t('Status', 'स्थिति')}</th>
                <th className="p-3 text-right">{t('Actions', 'कार्रवाई')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-sm">
              {filteredIssued.map((cert) => {
                const isRevoked = cert.status.toLowerCase() === 'revoked';
                return (
                  <tr key={cert.id} className="hover:bg-muted/40">
                    <td className="p-3 font-mono text-xs font-semibold">{cert.serial_number}</td>
                    <td className="p-3">
                      <VFBadge variant="primary">{cert.certificate_type}</VFBadge>
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-foreground">{cert.recipient_name}</div>
                      <div className="text-xs text-muted-foreground">{cert.recipient_code}</div>
                    </td>
                    <td className="p-3">{cert.class_or_dept}</td>
                    <td className="p-3 whitespace-nowrap">{formatDate(cert.issue_date)}</td>
                    <td className="p-3">
                      <VFStatusChip
                        status={isRevoked ? 'error' : 'success'}
                        label={cert.status}
                      />
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-end gap-2">
                        <VFButton
                          size="sm"
                          variant="outline"
                          leftIcon={<Printer size={13} />}
                          onClick={() => setPreviewCert(cert)}
                        >
                          {t('Print', 'प्रिंट')}
                        </VFButton>
                        <VFButton
                          size="sm"
                          variant="outline"
                          disabled={updateStatusMutation.isPending}
                          leftIcon={
                            isRevoked ? <CheckCircle2 size={13} /> : <XCircle size={13} />
                          }
                          onClick={() =>
                            updateStatusMutation.mutate({
                              id: cert.id,
                              status: isRevoked ? 'Issued' : 'Revoked',
                            })
                          }
                        >
                          {isRevoked ? t('Restore', 'पुनः सक्रिय') : t('Revoke', 'निरस्त करें')}
                        </VFButton>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </VFTable>
        )}
      </VFCard>
    </div>
  );

  const templatesTabContent = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            className={`${INPUT_CLASS} pl-8`}
            value={templateSearch}
            onChange={(e) => setTemplateSearch(e.target.value)}
            placeholder={t('Search templates…', 'टेम्पलेट खोजें…')}
            aria-label={t('Search templates', 'टेम्पलेट खोजें')}
          />
        </div>
        <div className="flex items-center gap-2">
          <VFButton
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw size={14} />}
            disabled={templatesQuery.isFetching}
            onClick={() => void templatesQuery.refetch()}
          >
            {t('Refresh', 'रीफ़्रेश करें')}
          </VFButton>
          <VFButton
            size="sm"
            leftIcon={<Plus size={14} />}
            disabled={Boolean(templateDraft)}
            onClick={() => {
              saveTemplateMutation.reset();
              setTemplateDraft({
                code: 'TMPL-BONAFIDE',
                title: '',
                certificate_type: 'Bonafide',
                template_html:
                  'This is to certify that {{recipient_name}} (ID: {{recipient_code}}) of {{class_or_dept}} is a bonafide student of {{school_name}}. Issued on {{issue_date}} for {{reason}}.',
                design_lab_template_id: '',
              });
            }}
          >
            {t('New template', 'नया टेम्पलेट')}
          </VFButton>
        </div>
      </div>

      {templateDraft && (
        <VFCard
          title={
            templateDraft.id
              ? t('Edit Certificate Template', 'प्रमाणपत्र टेम्पलेट संपादित करें')
              : t('Create Certificate Template', 'नया प्रमाणपत्र टेम्पलेट बनाएँ')
          }
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!saveTemplateMutation.isPending) {
                saveTemplateMutation.mutate(templateDraft);
              }
            }}
          >
            <fieldset disabled={saveTemplateMutation.isPending} className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="grid gap-1 text-sm font-semibold">
                {t('Template Code', 'टेम्पलेट कोड')}
                <input
                  className={INPUT_CLASS}
                  required
                  maxLength={40}
                  pattern=".*\S.*"
                  value={templateDraft.code}
                  onChange={(e) =>
                    setTemplateDraft((prev) => (prev ? { ...prev, code: e.target.value } : prev))
                  }
                />
              </label>

              <label className="grid gap-1 text-sm font-semibold">
                {t('Template Title', 'टेम्पलेट शीर्षक')}
                <input
                  className={INPUT_CLASS}
                  required
                  maxLength={120}
                  pattern=".*\S.*"
                  value={templateDraft.title}
                  onChange={(e) =>
                    setTemplateDraft((prev) => (prev ? { ...prev, title: e.target.value } : prev))
                  }
                />
              </label>

              <label className="grid gap-1 text-sm font-semibold">
                {t('Certificate Type', 'प्रमाणपत्र प्रकार')}
                <select
                  className={INPUT_CLASS}
                  required
                  value={templateDraft.certificate_type}
                  onChange={(e) =>
                    setTemplateDraft((prev) =>
                      prev ? { ...prev, certificate_type: e.target.value } : prev
                    )
                  }
                >
                  {CERTIFICATE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 text-sm font-semibold md:col-span-3">
                {t(
                  'Template Body / HTML (supports {{recipient_name}}, {{recipient_code}}, {{class_or_dept}}, {{issue_date}}, {{serial_number}}, {{reason}}, {{school_name}})',
                  'टेम्पलेट सामग्री (समर्थित: {{recipient_name}}, {{recipient_code}}, {{class_or_dept}}, {{issue_date}}, {{serial_number}}, {{reason}}, {{school_name}})'
                )}
                <textarea
                  rows={4}
                  className={INPUT_CLASS}
                  value={templateDraft.template_html}
                  onChange={(e) =>
                    setTemplateDraft((prev) =>
                      prev ? { ...prev, template_html: e.target.value } : prev
                    )
                  }
                />
              </label>
            </fieldset>

            <div className="flex items-center justify-end gap-2">
              {saveTemplateMutation.isError && (
                <span role="alert" className="mr-auto text-xs font-semibold text-destructive">
                  {t(
                    'Unable to save template. Check fields and permissions.',
                    'टेम्पलेट सहेजा नहीं जा सका। विवरण और अनुमतियाँ जाँचें।'
                  )}
                </span>
              )}
              <VFButton
                type="button"
                variant="outline"
                onClick={() => setTemplateDraft(null)}
              >
                {t('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton type="submit" disabled={saveTemplateMutation.isPending}>
                {saveTemplateMutation.isPending
                  ? t('Saving…', 'सहेजा जा रहा है…')
                  : t('Save template', 'टेम्पलेट सहेजें')}
              </VFButton>
            </div>
          </form>
        </VFCard>
      )}

      <VFCard
        title={t('Certificate Templates', 'प्रमाणपत्र टेम्पलेट्स')}
        actions={
          <VFBadge variant="default">
            {filteredTemplates.length} {t('templates', 'टेम्पलेट्स')}
          </VFBadge>
        }
      >
        {templatesQuery.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {t('Unable to load templates.', 'टेम्पलेट्स लोड नहीं हो सके।')}
          </p>
        ) : templatesQuery.isLoading ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t('Loading templates…', 'टेम्पलेट्स लोड हो रहे हैं…')}
          </p>
        ) : filteredTemplates.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t('No certificate templates found.', 'कोई प्रमाणपत्र टेम्पलेट नहीं मिला।')}
          </p>
        ) : (
          <VFTable>
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="p-3">{t('Code', 'कोड')}</th>
                <th className="p-3">{t('Title', 'शीर्षक')}</th>
                <th className="p-3">{t('Type', 'प्रकार')}</th>
                <th className="p-3 text-right">{t('Actions', 'कार्रवाई')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-sm">
              {filteredTemplates.map((tmpl) => (
                <tr key={tmpl.id} className="hover:bg-muted/40">
                  <td className="p-3 font-mono text-xs font-semibold">{tmpl.code}</td>
                  <td className="p-3 font-semibold">{tmpl.title}</td>
                  <td className="p-3">
                    <VFBadge variant="secondary">{tmpl.certificate_type}</VFBadge>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center justify-end gap-2">
                      <VFButton
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setIssueForm((prev) => ({
                            ...prev,
                            template_id: tmpl.id,
                            certificate_type: tmpl.certificate_type,
                            serial_number: generateSerialNumber(tmpl.certificate_type),
                          }));
                          setShowIssueForm(true);
                          setActiveTab('issued');
                        }}
                      >
                        {t('Use', 'उपयोग करें')}
                      </VFButton>
                      <VFButton
                        size="sm"
                        variant="outline"
                        disabled={Boolean(templateDraft)}
                        onClick={() => {
                          saveTemplateMutation.reset();
                          setTemplateDraft({
                            id: tmpl.id,
                            code: tmpl.code,
                            title: tmpl.title,
                            certificate_type: tmpl.certificate_type,
                            template_html: tmpl.template_html,
                            design_lab_template_id: tmpl.design_lab_template_id,
                          });
                        }}
                      >
                        {t('Edit', 'संपादित करें')}
                      </VFButton>
                      <VFButton
                        size="sm"
                        variant="outline"
                        disabled={deleteTemplateMutation.isPending}
                        leftIcon={<Trash2 size={13} />}
                        onClick={() => deleteTemplateMutation.mutate(tmpl.id)}
                      >
                        {t('Delete', 'हटाएँ')}
                      </VFButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </VFTable>
        )}
      </VFCard>
    </div>
  );

  return (
    <VFPageContainer className="overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-2">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            {t('Certificates & Official Credentials', 'प्रमाणपत्र एवं आधिकारिक दस्तावेज़')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t(
              'Manage certificate templates, select students, and issue printable official documents.',
              'प्रमाणपत्र टेम्पलेट प्रबंधित करें, विद्यार्थी चुनें और प्रिंट योग्य आधिकारिक दस्तावेज़ जारी करें।'
            )}
          </p>
        </div>
      </header>

      <VFTabs
        activeTabId={activeTab}
        onTabChange={setActiveTab}
        variant="underline"
        items={[
          {
            id: 'issued',
            label: t('Issued Certificates', 'जारी प्रमाणपत्र'),
            icon: <Award size={15} />,
            badge: issuedList.length,
            content: issuedTabContent,
          },
          {
            id: 'templates',
            label: t('Templates', 'टेम्पलेट्स'),
            icon: <FileText size={15} />,
            badge: templates.length,
            content: templatesTabContent,
          },
        ]}
      />

      <VFDrawer
        isOpen={Boolean(previewCert)}
        onClose={() => setPreviewCert(null)}
        title={t('Printable Certificate Preview', 'प्रिंट योग्य प्रमाणपत्र पूर्वावलोकन')}
        bodyClassName="p-4 sm:p-5 space-y-3"
        description={
          previewCert
            ? `${previewCert.serial_number} · ${previewCert.certificate_type}`
            : undefined
        }
        className="max-w-3xl"
        footerActions={
          previewCert ? (
            <div className="flex items-center justify-end gap-2">
              <VFButton variant="outline" onClick={() => setPreviewCert(null)}>
                {t('Close', 'बंद करें')}
              </VFButton>
              <VFButton
                leftIcon={<Printer size={14} />}
                onClick={() => handlePrintCertificate(previewCert)}
              >
                {t('Print Certificate', 'प्रमाणपत्र प्रिंट करें')}
              </VFButton>
            </div>
          ) : undefined
        }
      >
        {previewCert && (
          <div className="rounded-[4px] border-2 border-slate-800 bg-white p-6 text-slate-900 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 text-xs text-slate-600">
              <span>
                {t('Serial No:', 'सीरियल क्र.:')}{' '}
                <strong className="font-mono text-slate-900">{previewCert.serial_number}</strong>
              </span>
              <span>
                {t('Status:', 'स्थिति:')}{' '}
                <strong className="text-slate-900">{previewCert.status}</strong>
              </span>
              <span>
                {t('Issue Date:', 'जारी तिथि:')}{' '}
                <strong className="text-slate-900">{formatDate(previewCert.issue_date)}</strong>
              </span>
            </div>

            <div className="text-center space-y-2">
              <h2 className="text-xl font-extrabold uppercase tracking-wide text-slate-900">
                {schoolName}
              </h2>
              <div className="inline-block rounded-[4px] border border-slate-900 px-4 py-1 text-xs font-bold uppercase tracking-widest">
                {previewCert.certificate_type} {t('Certificate', 'प्रमाणपत्र')}
              </div>
            </div>

            <p className="text-center text-sm leading-7 text-slate-800 px-2">{previewBodyText}</p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-y border-slate-200 py-3 text-xs">
              <div>
                <div className="uppercase text-slate-500 font-semibold">
                  {t('Recipient Name', 'प्राप्तकर्ता का नाम')}
                </div>
                <div className="font-bold text-slate-900 mt-0.5">{previewCert.recipient_name}</div>
              </div>
              <div>
                <div className="uppercase text-slate-500 font-semibold">
                  {t('Admission / ID Code', 'प्रवेश / पहचान क्रमांक')}
                </div>
                <div className="font-bold text-slate-900 mt-0.5">{previewCert.recipient_code}</div>
              </div>
              <div>
                <div className="uppercase text-slate-500 font-semibold">
                  {t('Class / Department', 'कक्षा / विभाग')}
                </div>
                <div className="font-bold text-slate-900 mt-0.5">{previewCert.class_or_dept}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4 pt-6 text-xs text-slate-600">
              <div className="space-y-1">
                <div>
                  {t('Verification Hash:', 'सत्यापन हैश:')}{' '}
                  <code className="font-mono text-slate-800">
                    {previewCert.verification_hash || previewCert.id}
                  </code>
                </div>
                <div>
                  {t('Purpose:', 'उद्देश्य:')} {previewCert.reason || 'Official Request'}
                </div>
              </div>
              <div className="border-t border-slate-400 pt-1.5 min-w-[180px] text-center font-semibold text-slate-800">
                {t('Principal / Authorized Signatory', 'प्राचार्य / अधिकृत हस्ताक्षरकर्ता')}
              </div>
            </div>
          </div>
        )}
      </VFDrawer>
      </div>
    </VFPageContainer>
  );
}
