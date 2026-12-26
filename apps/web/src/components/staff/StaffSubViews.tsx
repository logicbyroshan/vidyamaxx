import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageToolbar,
  VFPersonPhoto,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import { escapeHtml } from '@vidyafloww/utils';
import {
  Building2,
  Check,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Printer,
  ShieldCheck,
  Upload,
  Users,
  UserX,
} from 'lucide-react';
import { AccessDelegationDrawer } from '../permissions/AccessDelegationDrawer';
import { printHtmlViaIframe } from '../profile/types';
import { useTranslation } from '../../hooks/useTranslation';
import { downloadStoredDocument, type StaffRecord } from '../../lib/personProfiles';
import { showCompletionModal, showErrorModal } from '../../lib/actionModal';
import { useGlobalStore } from '../../stores/globalStore';

// 1. Staff Documents Hub
export function StaffDocumentsView({ staff }: { staff: StaffRecord[] }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [selectedStaffId, setSelectedStaffId] = React.useState(staff[0]?.id || '');
  const [docTitle, setDocTitle] = React.useState('');
  const [docCategory, setDocCategory] = React.useState('Identity KYC');
  const [docConfidential, setDocConfidential] = React.useState(false);
  const [docFile, setDocFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);

  React.useEffect(() => {
    if (!selectedStaffId && staff[0]?.id) setSelectedStaffId(staff[0].id);
  }, [selectedStaffId, staff]);

  const docsQuery = useQuery({
    queryKey: ['staff-docs-hub', selectedStaffId],
    enabled: Boolean(selectedStaffId),
    queryFn: async () => extractApiList<any>(await apiClient.get(`/staff/${selectedStaffId}/documents/`)),
  });

  const docs = docsQuery.data ?? [];
  const activeMember = staff.find((s) => s.id === selectedStaffId);

  const handleUpload = async () => {
    if (!selectedStaffId || !docFile) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', docFile);
      fd.append('title', docTitle.trim() || docFile.name);
      fd.append('document_category', docCategory);
      fd.append('is_confidential', String(docConfidential));
      await apiClient.post(`/staff/${selectedStaffId}/documents/`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setDocTitle('');
      setDocFile(null);
      setDocConfidential(false);
      await docsQuery.refetch();
      showCompletionModal({
        title: hi ? 'दस्तावेज़ अपलोड हुआ' : 'Document Uploaded',
        description: hi ? 'स्टाफ़ दस्तावेज़ सुरक्षित रूप से सहेजा गया।' : 'Saved to the staff dossier.',
        details: [
          { label: hi ? 'स्टाफ़' : 'Staff Member', value: activeMember?.name || '—' },
          { label: hi ? 'श्रेणी' : 'Category', value: docCategory },
        ],
      });
    } catch (err) {
      showErrorModal({
        title: hi ? 'अपलोड विफल' : 'Upload Failed',
        description: err instanceof Error ? err.message : 'Unable to upload staff document.',
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <VFPageToolbar>
        <div className="w-72 sm:w-80">
          <VFSelect
            size="sm"
            value={selectedStaffId}
            onChange={(e) => setSelectedStaffId(String(e.target.value))}
            options={staff.map((s) => ({ value: s.id, label: `${s.name} (${s.code})` }))}
          />
        </div>
        <VFBadge variant="outline" className="font-mono text-[11px]">
          {docs.length} {hi ? 'दस्तावेज़' : 'documents'}
        </VFBadge>
      </VFPageToolbar>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-3 overflow-hidden">
        <VFCard
          className="lg:col-span-2 min-h-0 flex flex-col"
          title={activeMember ? `${activeMember.name} — ${hi ? 'दस्तावेज़' : 'Documents'}` : hi ? 'स्टाफ़ दस्तावेज़' : 'Staff Documents'}
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          {docsQuery.isPending ? (
            <div className="p-4">
              <VFLoadingTable rows={4} cols={3} />
            </div>
          ) : docs.length === 0 ? (
            <div className="p-8">
              <VFEmptyState
                icon={<FileText className="h-5 w-5" />}
                title={hi ? 'कोई दस्तावेज़ नहीं मिला' : 'No documents uploaded'}
                description={hi ? 'दाएँ फ़ॉर्म से नियुक्ति पत्र, KYC या अनुभव प्रमाण पत्र अपलोड करें।' : 'Upload ID proof, offer letters, degrees, or exit clearance files.'}
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{hi ? 'शीर्षक' : 'Title'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'श्रेणी' : 'Category'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{hi ? 'डाउनलोड' : 'Action'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {docs.map((doc: any) => (
                  <VFTableRow key={doc.id}>
                    <VFTableCell className="font-bold text-slate-950">{doc.title || doc.original_filename}</VFTableCell>
                    <VFTableCell><VFBadge variant="outline">{doc.document_category || doc.category || 'General'}</VFBadge></VFTableCell>
                    <VFTableCell align="right">
                      <VFButton
                        size="sm"
                        variant="outline"
                        leftIcon={<Download className="h-3.5 w-3.5" />}
                        onClick={() => void downloadStoredDocument(doc)}
                      >
                        {hi ? 'डाउनलोड' : 'Download'}
                      </VFButton>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>

        <VFCard className="lg:self-start" title={hi ? 'नया दस्तावेज़ अपलोड करें' : 'Upload Document'} bodyClassName="p-3 space-y-3">
          <VFInput label={hi ? 'शीर्षक' : 'Document Title'} value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="e.g. Offer Letter" />
          <VFSelect
            label={hi ? 'श्रेणी' : 'Category'}
            value={docCategory}
            onChange={(e) => setDocCategory(String(e.target.value))}
            options={[
              { value: 'Identity KYC', label: 'Identity KYC' },
              { value: 'Offer Letter', label: 'Offer Letter' },
              { value: 'Qualification', label: 'Qualification' },
              { value: 'Experience Letter', label: 'Experience Letter' },
              { value: 'Exit Clearance', label: 'Exit Clearance' },
              { value: 'Other', label: 'Other' },
            ]}
          />
          <input
            type="file"
            onChange={(e) => setDocFile(e.target.files?.[0] || null)}
            className="w-full text-xs text-slate-800 file:mr-2 file:py-1 file:px-2.5 file:rounded-[4px] file:border file:border-slate-900 file:bg-slate-800 file:text-white file:text-xs file:font-bold file:cursor-pointer"
          />
          <VFCheckbox
            label={hi ? 'गोपनीय दस्तावेज़ (केवल एडमिन)' : 'Confidential (Admin only)'}
            checked={docConfidential}
            onChange={(e) => setDocConfidential(e.target.checked)}
          />
          <VFButton
            className="w-full"
            disabled={!docFile || !selectedStaffId}
            isLoading={uploading}
            leftIcon={<Upload className="h-3.5 w-3.5" />}
            onClick={() => void handleUpload()}
          >
            {hi ? 'अपलोड करें' : 'Upload Document'}
          </VFButton>
        </VFCard>
      </div>
    </div>
  );
}

// 2. Staff Reports
export function StaffReportsView({ staff }: { staff: StaffRecord[] }) {
  const { lang } = useTranslation();
  const { activeSession } = useGlobalStore();
  const hi = lang === 'hi';
  const [deptFilter, setDeptFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');

  const departments = React.useMemo(
    () => Array.from(new Set(staff.map((s) => s.department).filter(Boolean))).sort(),
    [staff]
  );

  const filtered = React.useMemo(
    () =>
      staff.filter((s) => {
        if (deptFilter && s.department !== deptFilter) return false;
        if (statusFilter && String(s.status).toLowerCase() !== statusFilter) return false;
        return true;
      }),
    [staff, deptFilter, statusFilter]
  );

  const activeCount = filtered.filter((s) => String(s.status).toLowerCase() === 'active').length;
  const exitedCount = filtered.filter((s) => ['resigned', 'exited'].includes(String(s.status).toLowerCase())).length;

  const handleExportCsv = () => {
    const header = ['Employee ID', 'Name', 'Designation', 'Department', 'Subject', 'Phone', 'Email', 'Status'];
    const rows = filtered.map((s) => [s.code, s.name, s.designation, s.department, s.subject, s.phone, s.email, s.status]);
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `staff-report-${activeSession.replace(/[^a-zA-Z0-9]/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showCompletionModal({
      title: hi ? 'रिपोर्ट डाउनलोड पूर्ण' : 'CSV Report Downloaded',
      description: hi ? `${filtered.length} स्टाफ़ रिकॉर्ड CSV में निर्यात हो गए।` : `Exported ${filtered.length} staff record(s) to CSV.`,
      details: [{ label: hi ? 'सत्र' : 'Session', value: activeSession, mono: true }],
    });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard title={hi ? 'चयनित स्टाफ़' : 'Matched Staff'} value={String(filtered.length)} accentColor="blue" icon={<FileSpreadsheet className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय' : 'Active'} value={String(activeCount)} accentColor="emerald" icon={<Check className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'निकासित' : 'Exited'} value={String(exitedCount)} accentColor="rose" icon={<UserX className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'विभाग' : 'Departments'} value={String(departments.length)} accentColor="indigo" icon={<Building2 className="h-[18px] w-[18px]" />} />
      </div>

      <VFPageToolbar>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="w-44">
            <VFSelect
              size="sm"
              value={deptFilter}
              onChange={(e) => setDeptFilter(String(e.target.value))}
              options={[
                { value: '', label: hi ? 'सभी विभाग' : 'All Departments' },
                ...departments.map((d) => ({ value: d, label: d })),
              ]}
            />
          </div>
          <div className="w-36">
            <VFSelect
              size="sm"
              value={statusFilter}
              onChange={(e) => setStatusFilter(String(e.target.value))}
              options={[
                { value: '', label: hi ? 'सभी स्थिति' : 'All Statuses' },
                { value: 'active', label: hi ? 'सक्रिय' : 'Active' },
                { value: 'resigned', label: hi ? 'त्यागपत्र' : 'Resigned' },
                { value: 'exited', label: hi ? 'निकासित' : 'Exited' },
              ]}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <VFButton
            size="sm"
            variant="outline"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            onClick={() => {
              const rowsHtml = filtered
                .map((s) => `<tr><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.code)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.name)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.department)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.designation)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.status)}</td></tr>`)
                .join('');
              printHtmlViaIframe(
                `<div style="font-family:sans-serif;padding:24px"><h2>Staff Report (${escapeHtml(activeSession)})</h2><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">ID</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Name</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Department</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Role</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Status</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`,
                'Staff Report'
              );
            }}
          >
            {hi ? 'प्रिंट' : 'Print'}
          </VFButton>
          <VFButton size="sm" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={handleExportCsv}>
            {hi ? 'CSV डाउनलोड' : 'Export CSV'}
          </VFButton>
        </div>
      </VFPageToolbar>

      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell width="64px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'नाम' : 'Staff Name'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'आईडी' : 'Emp ID'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'विभाग' : 'Department'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'पद' : 'Designation'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {filtered.map((s) => (
              <VFTableRow key={s.id}>
                <VFTableCell align="center">
                  <VFPersonPhoto src={s.avatarUrl} name={s.name} size="sm" />
                </VFTableCell>
                <VFTableCell className="font-bold text-slate-950">{s.name}</VFTableCell>
                <VFTableCell className="font-mono text-xs text-slate-800">{s.code}</VFTableCell>
                <VFTableCell className="text-xs text-slate-800">{s.department || '—'}</VFTableCell>
                <VFTableCell className="text-xs text-slate-700">{s.designation || '—'}</VFTableCell>
                <VFTableCell align="center">
                  <VFBadge variant={String(s.status).toLowerCase() === 'active' ? 'success' : 'outline'}>
                    {s.status}
                  </VFBadge>
                </VFTableCell>
              </VFTableRow>
            ))}
          </VFTableBody>
        </VFTable>
      </VFCard>
    </div>
  );
}

// 3. Staff Role Management
export function StaffRoleAccessView({ staff }: { staff: StaffRecord[] }) {
  const navigate = useNavigate();
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [search, setSearch] = React.useState('');
  const [delegationOpen, setDelegationOpen] = React.useState(false);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q)
    );
  }, [staff, search]);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 shrink-0">
        <VFStatCard title={hi ? 'कुल स्टाफ खाते' : 'Staff Accounts'} value={String(staff.length)} accentColor="blue" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय' : 'Active'} value={String(staff.filter((s) => String(s.status).toLowerCase() === 'active').length)} accentColor="emerald" icon={<Check className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'पहुँच नियंत्रण' : 'Access Control'} value="RBAC" accentColor="indigo" icon={<ShieldCheck className="h-[18px] w-[18px]" />} />
      </div>

      <VFPageToolbar>
        <VFSearchBar
          value={search}
          onChange={setSearch}
          onSearch={setSearch}
          placeholder={hi ? 'स्टाफ नाम, आईडी या विभाग खोजें...' : 'Search staff name, ID, or department...'}
          className="w-60 sm:w-72"
        />
        <div className="flex items-center gap-2">
          <VFButton
            size="sm"
            variant="outline"
            leftIcon={<ExternalLink className="h-3.5 w-3.5" />}
            onClick={() => navigate({ to: '/security' })}
          >
            {hi ? 'अनुमति मैट्रिक्स' : 'Permission Matrix'}
          </VFButton>
          <VFButton
            size="sm"
            leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}
            onClick={() => setDelegationOpen(true)}
          >
            {hi ? 'एक्सेस असाइन करें' : 'Assign Role Access'}
          </VFButton>
        </div>
      </VFPageToolbar>

      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell width="64px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'स्टाफ सदस्य' : 'Staff Member'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'विभाग' : 'Department'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'ईमेल' : 'Email'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="right">{hi ? 'एक्सेस' : 'Access'}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {filtered.map((member) => (
              <VFTableRow key={member.id}>
                <VFTableCell align="center">
                  <VFPersonPhoto src={member.avatarUrl} name={member.name} size="sm" />
                </VFTableCell>
                <VFTableCell>
                  <p className="text-xs font-bold text-slate-950">{member.name}</p>
                  <p className="text-[11px] text-slate-600">{member.designation}</p>
                </VFTableCell>
                <VFTableCell className="text-xs text-slate-800">{member.department || '—'}</VFTableCell>
                <VFTableCell className="font-mono text-xs text-slate-700">{member.email || '—'}</VFTableCell>
                <VFTableCell align="center">
                  <VFBadge variant={String(member.status).toLowerCase() === 'active' ? 'success' : 'outline'}>
                    {member.status}
                  </VFBadge>
                </VFTableCell>
                <VFTableCell align="right">
                  <VFButton
                    size="sm"
                    variant="outline"
                    leftIcon={<ShieldCheck className="h-3.5 w-3.5 text-orange-400" />}
                    onClick={() => setDelegationOpen(true)}
                  >
                    {hi ? 'प्रबंधित करें' : 'Manage'}
                  </VFButton>
                </VFTableCell>
              </VFTableRow>
            ))}
          </VFTableBody>
        </VFTable>
      </VFCard>

      <AccessDelegationDrawer
        isOpen={delegationOpen}
        onClose={() => setDelegationOpen(false)}
        defaultFilter="all"
      />
    </div>
  );
}
