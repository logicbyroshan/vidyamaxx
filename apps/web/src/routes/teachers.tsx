import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { StaffOverviewView } from '../components/staff/StaffOverviewView';
import { StaffMastersView } from '../components/staff/StaffMastersView';
import { StaffAttendancePunchView } from '../components/staff/StaffAttendancePunchView';
import {
  StaffDepartmentsView,
  StaffSubjectsAndClassTeacherView,
  type DepartmentRecord,
} from '../components/staff/StaffDepartmentsAndSubjectsView';
import LeavePage from '../pages/Leave';
import PayrollPage from '../pages/Payroll';
import {
  StaffReportsView,
  StaffRoleAccessView,
} from '../components/staff/StaffSubViews';
import {
  VFPageContainer,
  VFDataTable,
  VFButton,
  VFBadge,
  VFCard,
  VFDrawer,
  VFInput,
  VFPersonPhoto,
  VFSelect,
  VFDatePicker,
  VFTabs,
  cn,
} from '@vidyafloww/ui';
import {
  Plus,
  Download,
  Eye,
  Copy,
  Check,
  FileSpreadsheet,
  Archive,
  Printer,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { API_ENDPOINTS, ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { escapeCsvCell } from '@vidyafloww/utils';
import { escapeHtml, printHtmlViaIframe } from '../components/profile/types';
import { mapApiStaffToRecord, type ApiStaffRow, type StaffRecord } from '../lib/personProfiles';
import { showCompletionModal } from '../lib/actionModal';
import { showToast } from '../layouts/ToastContainer';

export const Route = createFileRoute('/teachers')({
  component: StaffPage,
});

export interface StaffDossierFieldConfig {
  key: string;
  label: string;
  category: 'personal' | 'academic' | 'payroll';
  placeholder?: string;
  isCustom?: boolean;
  isVisible: boolean;
  type?: 'text' | 'tel' | 'email' | 'date';
}

function StaffPage() {
  const { activeSession, addNotification, activeBranchId, activeMembership, memberships, hasDivisionAccess } = useGlobalStore();
  const effectiveRoles = React.useMemo(
    () => getEffectiveRoles(activeMembership, memberships),
    [activeMembership, memberships],
  );
  const isPrincipal = effectiveRoles.includes(ROLES.PRINCIPAL) || effectiveRoles.includes(ROLES.DEMO);
  const isSchoolAdmin = effectiveRoles.includes(ROLES.SCHOOL_ADMIN);
  const canAccessMasters = isPrincipal;
  const canAccessRoles = isPrincipal || isSchoolAdmin;
  const canCreateStaff = hasDivisionAccess('staff_hr', 'create');
  const navigate = useNavigate();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  React.useEffect(() => { document.title = t('page.teachers') + ' \u2013 AdarshFlow'; }, [t]);
  const location = useLocation();
  const activeStaffView = React.useMemo(() => {
    try {
      return new URLSearchParams(location.searchStr || '').get('view') || 'directory';
    } catch {
      return 'directory';
    }
  }, [location.searchStr]);
  const isStaffRosterView = activeStaffView === 'directory';

  const liveDepartmentsQuery = useQuery({
    queryKey: ['staff', 'departments'],
    queryFn: async () =>
      extractApiList<DepartmentRecord>(await apiClient.get('/api/v1/staff/departments/')),
  });
  const liveSubjectsQuery = useQuery({
    queryKey: ['academics', 'subjects-master'],
    queryFn: async () =>
      extractApiList<{ id: string; code: string; name: string }>(
        await apiClient.get('/api/v1/academics/subjects/'),
      ),
  });
  const liveClassesQuery = useQuery({
    queryKey: ['academics', 'classes'],
    queryFn: async () =>
      extractApiList<{
        id: string;
        code: string;
        name: string;
        sections?: Array<{ id: string; name: string; room_number?: string }>;
      }>(await apiClient.get('/api/v1/academics/classes/')),
  });
  const [staffList, setStaffList] = React.useState<StaffRecord[]>([]);
  const [staffPage, setStaffPage] = React.useState<number>(1);
  const [staffPageSize, setStaffPageSize] = React.useState<number>(20);
  const [staffSearch, setStaffSearch] = React.useState<string>('');
  const [staffTotalItems, setStaffTotalItems] = React.useState<number>(0);
  const [staffTotalPages, setStaffTotalPages] = React.useState<number>(1);
  const [isStaffLoading, setIsStaffLoading] = React.useState<boolean>(false);
  const [staffError, setStaffError] = React.useState<string | null>(null);

  // Sync unified staff roster from Django backend (/api/v1/staff/) with real DB pagination on roster view
  const loadStaff = React.useCallback(async () => {
    setIsStaffLoading(true);
    setStaffError(null);
    try {
      const params: Record<string, string | number> = isStaffRosterView
        ? {
            page: staffPage,
            page_size: staffPageSize,
            ...(staffSearch.trim() ? { search: staffSearch.trim() } : {}),
          }
        : { page: 1, page_size: 100 };
      const res = await apiClient.get(API_ENDPOINTS.STAFF.LIST, { params });
      const rows = extractApiList<ApiStaffRow>(res);
      setStaffList(rows.map(mapApiStaffToRecord));
      const payload = res.data as { count?: number; total_pages?: number };
      const count = typeof payload?.count === 'number' ? payload.count : rows.length;
      setStaffTotalItems(count);
      setStaffTotalPages(
        typeof payload?.total_pages === 'number'
          ? payload.total_pages
          : Math.max(1, Math.ceil(count / staffPageSize))
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : (isHindi ? 'स्टाफ सूची लोड नहीं हुई' : 'Failed to load staff roster.');
      setStaffError(msg);
      showToast({
        type: 'error',
        title: isHindi ? 'स्टाफ सूची लोड नहीं हुई' : 'Failed to Load Staff Roster',
        description: msg,
      });
    } finally {
      setIsStaffLoading(false);
    }
  }, [activeBranchId, activeMembership?.id, activeMembership?.school_id, isHindi, isStaffRosterView, staffPage, staffPageSize, staffSearch]);

  React.useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const openStaffProfile = React.useCallback(
    (staff: StaffRecord) => {
      const targetId = String(staff.id || staff.code || '').trim();
      if (!targetId) return;
      navigate({
        to: '/teachers/$staffId',
        params: { staffId: encodeURIComponent(targetId) },
      });
    },
    [navigate],
  );
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);

  // Add Staff Member Side Drawer State
  const [isAddStaffDrawerOpen, setIsAddStaffDrawerOpen] = React.useState<boolean>(false);

  // Support direct task shortcut `/teachers?action=add`
  React.useEffect(() => {
    if (typeof window === 'undefined' || !canCreateStaff) return;
    const action = new URLSearchParams(window.location.search).get('action');
    if (action === 'add') {
      setIsAddStaffDrawerOpen(true);
    }
  }, [canCreateStaff]);
  const [addStaffStep, setAddStaffStep] = React.useState<'personal' | 'academic' | 'payroll'>('personal');
  const buildDefaultNewStaffForm = (count: number) => ({
    name: '',
    code: `EMP-T${100 + count + 1}`,
    designation: 'PGT Educator',
    department: 'Science & Math',
    subject: 'Mathematics',
    secondarySubject: 'General Studies',
    assignedClassGrades: 'Class 9-A, Class 10-A',
    classTeacherOfGrade: 'Class 9',
    classTeacherOfSection: 'A',
    classTeacherRoom: 'Room 101',
    phone: '+91 ',
    email: '',
    address: '',
    dob: '1990-01-01',
    bloodGroup: 'B+',
    qualification: 'M.Sc., B.Ed.',
    experience: '5 Years',
    salaryGrade: 'Grade PGT-4',
    basicPay: '₹ 46,000',
    grossPay: '₹ 72,000',
    weeklyPeriods: 22,
    bankName: 'HDFC Bank',
    bankAccountNo: '',
    bankIfsc: '',
    pfAccountNo: `DL/CPM/1004829/${100 + count + 1}`,
    aadhaarNo: '',
    tetCertification: 'CTET Paper II Certified',
    status: 'Active' as const,
  });
  const [newStaffForm, setNewStaffForm] = React.useState(() => buildDefaultNewStaffForm(0));
  const [initialNewStaffForm, setInitialNewStaffForm] = React.useState(() => buildDefaultNewStaffForm(0));

  const isAddStaffDirty = React.useMemo(() => {
    if (!isAddStaffDrawerOpen) return false;
    return JSON.stringify(newStaffForm) !== JSON.stringify(initialNewStaffForm);
  }, [isAddStaffDrawerOpen, newStaffForm, initialNewStaffForm]);

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty: isAddStaffDirty,
    onDiscard: () => {
      setNewStaffForm(initialNewStaffForm);
      setAddStaffStep('personal');
    },
  });

  const handleCloseAddStaffDrawer = React.useCallback(() => {
    unsavedGuard.confirmAction(() => setIsAddStaffDrawerOpen(false));
  }, [unsavedGuard]);

  // Export Modal State
  const [isExportModalOpen, setIsExportModalOpen] = React.useState<boolean>(false);
  const [exportFormat, setExportFormat] = React.useState<'csv' | 'pdf' | 'bundle'>('bundle');
  const [isExporting, setIsExporting] = React.useState<boolean>(false);
  const [exportProgressText, setExportProgressText] = React.useState<string>('');

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleCreateStaff = async () => {
    if (!newStaffForm.name.trim()) {
      addNotification({ title: 'Validation Error', description: 'Please provide a full legal name for the faculty member.', type: 'error' });
      return;
    }
    try {
      const numericBasicPay = Number(String(newStaffForm.basicPay || '').replace(/[^0-9.]/g, ''));
      const experienceYears = parseInt(String(newStaffForm.experience || '1'), 10);
      const maskedAcct = newStaffForm.bankAccountNo.trim()
        ? `XXXX-${newStaffForm.bankAccountNo.trim().slice(-4)}`
        : '';
      const assignedClassesList = String(newStaffForm.assignedClassGrades || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const classMentorLabel = [newStaffForm.classTeacherOfGrade, newStaffForm.classTeacherOfSection]
        .filter(Boolean)
        .join('-');

      const createdRes = await apiClient.post(API_ENDPOINTS.STAFF.LIST, {
        employee_code: newStaffForm.code,
        full_name: newStaffForm.name.trim(),
        designation_title: newStaffForm.designation,
        department_name: newStaffForm.department,
        primary_subject: newStaffForm.subject,
        secondary_subject: newStaffForm.secondarySubject || '',
        qualification: newStaffForm.qualification,
        experience_years: Number.isFinite(experienceYears) && experienceYears > 0 ? experienceYears : 1,
        phone: newStaffForm.phone,
        email: newStaffForm.email || `${newStaffForm.name.toLowerCase().replace(/\s+/g, '.')}@vidyafloww.edu.in`,
        class_mentor_label: classMentorLabel,
        room_number: newStaffForm.classTeacherRoom || '',
        weekly_periods_load: Number(newStaffForm.weeklyPeriods) || 22,
        ...(Number.isFinite(numericBasicPay) && numericBasicPay > 0
          ? { base_salary_inr: numericBasicPay.toFixed(2) }
          : {}),
        bank_account_masked: maskedAcct,
        assigned_classes_json: assignedClassesList,
        custom_fields_json: {
          dob: newStaffForm.dob || '',
          blood_group: newStaffForm.bloodGroup || '',
          address: newStaffForm.address || '',
          tet_certification: newStaffForm.tetCertification || '',
          salary_grade: newStaffForm.salaryGrade || '',
          gross_pay_label: newStaffForm.grossPay || '',
          bank_name: newStaffForm.bankName || '',
          bank_ifsc: newStaffForm.bankIfsc || '',
          pf_account_no: newStaffForm.pfAccountNo || '',
        },
      });
      const createdStaffId = createdRes.data?.data?.id || createdRes.data?.staff?.id;
      if (createdStaffId && newStaffForm.classTeacherOfGrade && newStaffForm.classTeacherOfSection) {
        const matchedClass = (liveClassesQuery.data ?? []).find(
          (c) => c.name === newStaffForm.classTeacherOfGrade,
        );
        const matchedSection = matchedClass?.sections?.find(
          (s) => s.name === newStaffForm.classTeacherOfSection,
        );
        if (matchedSection?.id) {
          await apiClient.patch(`/api/v1/academics/sections/${matchedSection.id}/`, {
            class_teacher_id: createdStaffId,
          });
        }
      }
      await loadStaff();
      const createdName = newStaffForm.name.trim();
      const createdCode = newStaffForm.code;
      const nextDefault = buildDefaultNewStaffForm(staffList.length + 1);
      setNewStaffForm(nextDefault);
      setInitialNewStaffForm(nextDefault);
      setAddStaffStep('personal');
      setIsAddStaffDrawerOpen(false);
      addNotification({
        title: 'Faculty Member Onboarded',
        description: `${createdName} registered under ID ${createdCode} in database.`,
        type: 'success',
      });
      showCompletionModal({
        title: lang === 'hi' ? 'स्टाफ प्रोफ़ाइल बनाई गई' : 'Staff Profile Created',
        description:
          lang === 'hi'
            ? `${createdName} (${createdCode}) को सफलतापूर्वक जोड़ा गया।`
            : `${createdName} (${createdCode}) has been onboarded. Opening their profile so you can configure documents, payroll, subjects, and access.`,
        details: [
          { label: lang === 'hi' ? 'स्टाफ आईडी' : 'Staff ID', value: createdCode, mono: true },
          ...(classMentorLabel
            ? [{ label: lang === 'hi' ? 'क्लास टीचर' : 'Class Teacher', value: classMentorLabel }]
            : []),
        ],
      });
      if (createdStaffId) {
        void navigate({
          to: '/teachers/$staffId',
          params: { staffId: String(createdStaffId) },
        });
      }
    } catch (err) {
      addNotification({
        title: 'Onboarding Failed',
        description: err instanceof Error ? err.message : 'Unable to create staff profile.',
        type: 'error',
      });
    }
  };

  // Perform Multi-Format Export Action
  const handleExecuteExport = async () => {
    setIsExporting(true);
    setExportProgressText('Preparing faculty data...');

    try {
      if (exportFormat === 'csv' || exportFormat === 'bundle') {
        setExportProgressText('Generating CSV Spreadsheet...');
        const headers = ['Staff ID', 'Name', 'Designation', 'Department', 'Primary Subject', 'Weekly Load', 'Attendance', 'Status', 'Phone', 'Email', 'Joining Date', 'Salary Grade', 'Monthly Gross'];
        const csvRows = [
          headers.map(escapeCsvCell).join(','),
          ...staffList.map((s) =>
            [
              s.code,
              s.name,
              s.designation,
              s.department,
              s.subject,
              `${s.weeklyPeriods} Periods/Wk`,
              s.attendance,
              s.status,
              s.phone,
              s.email,
              s.joinDate,
              s.salaryGrade,
              s.grossPay,
            ]
              .map(escapeCsvCell)
              .join(',')
          ),
        ];

        const csvContent = csvRows.join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `AdarshFlow_Faculty_Roster_${activeSession.replace(/\s+/g, '_')}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }

      if (exportFormat === 'bundle') {
        setExportProgressText('Building Faculty ZIP Archive Package...');
        const { default: JSZip } = await import('jszip');
        const zip = new JSZip();
        const info = `AdarshFlow Institutional Management System\nFaculty & Staff Master Roster - Session ${activeSession}\nTotal Faculty Count: ${staffList.length}\nGenerated: ${new Date().toLocaleString()}\n`;
        zip.file('README_FACULTY_ROSTER.txt', info);
        zip.file('faculty_roster_data.json', JSON.stringify(staffList, null, 2));

        const content = await zip.generateAsync({ type: 'blob' });
        const zipUrl = URL.createObjectURL(content);
        const zipLink = document.createElement('a');
        zipLink.href = zipUrl;
        zipLink.download = `AdarshFlow_Faculty_Archive_${activeSession.replace(/\s+/g, '_')}.zip`;
        document.body.appendChild(zipLink);
        zipLink.click();
        document.body.removeChild(zipLink);
        URL.revokeObjectURL(zipUrl);
      }

      if (exportFormat === 'pdf') {
        const rowsHtml = staffList
          .map(
            (s) =>
              `<tr><td style="padding:6px;border:1px solid #ddd">${escapeHtml(s.code)}</td><td style="padding:6px;border:1px solid #ddd">${escapeHtml(s.name)}</td><td style="padding:6px;border:1px solid #ddd">${escapeHtml(s.department)}</td><td style="padding:6px;border:1px solid #ddd">${escapeHtml(s.subject)}</td><td style="padding:6px;border:1px solid #ddd">${escapeHtml(s.status)}</td></tr>`,
          )
          .join('');
        printHtmlViaIframe(
          `<div style="font-family:sans-serif;padding:24px"><h2>Faculty & Staff Roster (${escapeHtml(activeSession)})</h2><table style="width:100%;border-collapse:collapse;margin-top:12px"><thead><tr><th style="padding:6px;border:1px solid #ddd;text-align:left">Code</th><th style="padding:6px;border:1px solid #ddd;text-align:left">Name</th><th style="padding:6px;border:1px solid #ddd;text-align:left">Department</th><th style="padding:6px;border:1px solid #ddd;text-align:left">Subject</th><th style="padding:6px;border:1px solid #ddd;text-align:left">Status</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`,
          `Faculty Roster - ${activeSession}`,
        );
      }

      addNotification({
        title: 'Faculty Roster Exported',
        description: `Successfully exported ${staffList.length} staff records for ${activeSession}.`,
        type: 'success',
      });
      setIsExportModalOpen(false);
    } catch (err) {
      console.error(err);
      addNotification({
        title: 'Export Failed',
        description: 'An error occurred while compiling the faculty export bundle.',
        type: 'error',
      });
    } finally {
      setIsExporting(false);
      setExportProgressText('');
    }
  };

  // Standard person-table rule: Photo -> Name -> ID -> Department -> ...
  const staffColumns = [
    {
      header: isHindi ? 'फोटो' : 'Photo',
      accessorKey: 'photo',
      width: '64px',
      align: 'center',
      sortable: false,
      cell: (r: StaffRecord) => (
        <div
          onClick={() => openStaffProfile(r)}
          className="cursor-pointer group rounded-[4px] inline-block"
          title={isHindi ? 'स्टाफ़ प्रोफ़ाइल खोलें' : 'Open Staff Profile'}
        >
          <VFPersonPhoto
            src={r.avatarUrl}
            name={r.name}
            size="sm"
            className="group-hover:border-slate-600 transition-colors"
          />
        </div>
      ),
    },
    {
      header: isHindi ? 'नाम' : 'Faculty Name',
      accessorKey: 'name',
      cell: (r: StaffRecord) => (
        <button
          type="button"
          onClick={() => openStaffProfile(r)}
          title={r.name}
          className="text-left text-xs font-semibold text-slate-900 hover:underline cursor-pointer truncate max-w-[200px] block"
        >
          {r.name}
        </button>
      ),
    },
    {
      header: isHindi ? 'स्टाफ आईडी' : 'Staff ID',
      accessorKey: 'code',
      cell: (r: StaffRecord) => (
        <span
          onClick={() => handleCopy(r.code, `table-${r.code}`)}
          className="font-mono text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer inline-flex items-center gap-1"
          title="Click to copy Staff ID"
        >
          {r.code}
          {copiedKey === `table-${r.code}` ? (
            <Check className="h-3 w-3 text-emerald-700" />
          ) : (
            <Copy className="h-3 w-3 text-slate-400" />
          )}
        </span>
      ),
    },
    {
      header: isHindi ? 'पद' : 'Designation',
      accessorKey: 'designation',
      defaultVisible: false,
      cell: (r: StaffRecord) => <span className="text-xs text-slate-700">{r.designation || '—'}</span>,
    },
    {
      header: t('col.department'),
      accessorKey: 'department',
      cell: (r: StaffRecord) => <span className="text-xs text-slate-700">{r.department}</span>,
    },
    {
      header: isHindi ? 'मुख्य विषय' : 'Primary Subject',
      accessorKey: 'subject',
      cell: (r: StaffRecord) => <span className="text-xs font-medium text-slate-800">{r.subject}</span>,
    },
    {
      header: isHindi ? 'सहायक विषय' : 'Secondary Subject',
      accessorKey: 'secondarySubject',
      defaultVisible: false,
      cell: (r: StaffRecord) => <span className="text-xs text-slate-600">{r.secondarySubject || '—'}</span>,
    },
    {
      header: isHindi ? 'कक्षा मेंटर' : 'Class Mentor',
      accessorKey: 'classTeacherOf',
      defaultVisible: false,
      align: 'center',
      sortable: false,
      cell: (r: StaffRecord) =>
        r.classTeacherOf ? (
          <span className="font-mono text-xs text-slate-700">
            {r.classTeacherOf.grade}-{r.classTeacherOf.section}
          </span>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      header: isHindi ? 'कक्ष' : 'Room',
      accessorKey: 'room',
      defaultVisible: false,
      align: 'center',
      sortable: false,
      cell: (r: StaffRecord) => (
        <span className="font-mono text-xs text-slate-700">{r.classTeacherOf?.room || '—'}</span>
      ),
    },
    {
      header: isHindi ? 'फ़ोन' : 'Phone',
      accessorKey: 'phone',
      defaultVisible: false,
      cell: (r: StaffRecord) => <span className="font-mono text-xs text-slate-700">{r.phone || '—'}</span>,
    },
    {
      header: isHindi ? 'ईमेल' : 'Email',
      accessorKey: 'email',
      defaultVisible: false,
      cell: (r: StaffRecord) => <span className="text-xs text-slate-600 truncate max-w-[180px] block">{r.email || '—'}</span>,
    },
    {
      header: isHindi ? 'साप्ताहिक भार' : 'Weekly Load',
      accessorKey: 'weeklyPeriods',
      defaultVisible: false,
      align: 'center',
      cell: (r: StaffRecord) => (
        <span className="font-mono text-xs text-slate-700">
          {r.weeklyPeriods} / {r.maxWeeklyPeriods}
        </span>
      ),
    },
    {
      header: t('col.attendance'),
      accessorKey: 'attendance',
      defaultVisible: false,
      align: 'center',
      cell: (r: StaffRecord) => (
        <span className="font-mono text-xs font-semibold text-emerald-700">{r.attendance}</span>
      ),
    },
    {
      header: t('col.status'),
      accessorKey: 'status',
      align: 'center',
      cell: (r: StaffRecord) => (
        <VFBadge
          variant={
            r.status === 'Active'
              ? 'success'
              : r.status === 'On Leave' || r.status === 'Probation'
                ? 'warning'
                : r.status === 'Resigned' || r.status === 'Exited'
                  ? 'danger'
                  : 'default'
          }
        >
          {r.status === 'Active'
            ? isHindi
              ? 'एक्टिव'
              : r.status
            : r.status === 'On Leave'
              ? isHindi
                ? 'लीव पर'
                : r.status
              : r.status === 'Resigned'
                ? isHindi
                  ? 'त्यागपत्र'
                  : r.status
                : r.status === 'Exited'
                  ? isHindi
                    ? 'सेवामुक्त'
                    : r.status
                  : r.status}
        </VFBadge>
      ),
    },
    {
      header: t('col.action'),
      accessorKey: 'action',
      align: 'center',
      sortable: false,
      cell: (r: StaffRecord) => (
        <VFButton
          size="icon"
          variant="outline"
          className="h-7 w-7 rounded-[4px]"
          title={isHindi ? 'प्रोफाइल देखें' : 'View Profile'}
          aria-label={isHindi ? 'प्रोफाइल देखें' : 'View Profile'}
          onClick={(e) => {
            e.stopPropagation();
            openStaffProfile(r);
          }}
        >
          <Eye className="h-3.5 w-3.5" />
        </VFButton>
      ),
    },
  ];

  if (activeStaffView === 'leave') {
    return <LeavePage />;
  }

  if (activeStaffView === 'payroll') {
    return <PayrollPage />;
  }

  return (
    <VFPageContainer className="overflow-hidden">
      {activeStaffView === 'overview' ? (
        <StaffOverviewView
          staff={staffList}
          onOpenDirectory={() => navigate({ to: '/teachers' })}
        />
      ) : activeStaffView === 'departments' ? (
        <StaffDepartmentsView staff={staffList} onStaffUpdated={loadStaff} />
      ) : activeStaffView === 'subjects' || activeStaffView === 'subjects-class-teacher' ? (
        <StaffSubjectsAndClassTeacherView staff={staffList} onStaffUpdated={loadStaff} />
      ) : activeStaffView === 'masters' || activeStaffView === 'bulk-updates' ? (
        canAccessMasters ? (
          <StaffMastersView
            staff={staffList}
            initialTab={activeStaffView === 'bulk-updates' ? 'bulk-updates' : 'leave-types'}
            onStaffUpdated={loadStaff}
          />
        ) : (
          <VFCard className="p-6 border border-border rounded-[4px] max-w-xl">
            <div className="flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-foreground">
                  {isHindi ? 'केवल प्रधानाचार्य के लिए' : 'Principal Access Required'}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {isHindi
                    ? 'स्टाफ मास्टर्स और बल्क अपडेट केवल प्रधानाचार्य (Principal) द्वारा प्रबंधित किए जा सकते हैं।'
                    : 'Staff masters and bulk updates are restricted to Principal accounts.'}
                </p>
              </div>
            </div>
          </VFCard>
        )
      ) : activeStaffView === 'attendance' ? (
        <StaffAttendancePunchView staff={staffList} />
      ) : activeStaffView === 'reports' ? (
        <StaffReportsView staff={staffList} />
      ) : activeStaffView === 'roles' ? (
        canAccessRoles ? (
          <StaffRoleAccessView staff={staffList} />
        ) : (
          <VFCard className="p-6 border border-border rounded-[4px] max-w-xl">
            <div className="flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-foreground">
                  {isHindi ? 'केवल प्रधानाचार्य / व्यवस्थापक के लिए' : 'Principal or School Admin Access Required'}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {isHindi
                    ? 'भूमिका एवं पहुँच नियंत्रण केवल प्रधानाचार्य और विद्यालय प्रशासक के लिए उपलब्ध है।'
                    : 'Role and access management is restricted to Principal and School Admin accounts.'}
                </p>
              </div>
            </div>
          </VFCard>
        )
      ) : (
        <>
      {staffError && (
        <div
          role="alert"
          className="mb-2 flex items-center justify-between gap-2 rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <span>{staffError}</span>
          <VFButton
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs bg-white"
            leftIcon={<RefreshCw className="h-3 w-3" />}
            onClick={() => void loadStaff()}
          >
            {isHindi ? 'पुनः प्रयास' : 'Retry'}
          </VFButton>
        </div>
      )}
      {/* MAIN STAFF DATA TABLE */}
      <VFDataTable
        columns={staffColumns}
        data={staffList}
        isLoading={isStaffLoading}
        filterPlaceholder={t('form.searchTeachers')}
        onFilterChange={(val) => {
          setStaffSearch(val);
          setStaffPage(1);
        }}
        pagination={{
          currentPage: staffPage,
          totalPages: staffTotalPages,
          totalItems: staffTotalItems,
          pageSize: staffPageSize,
          onPageChange: setStaffPage,
          onPageSizeChange: (nextSize) => {
            setStaffPageSize(nextSize);
            setStaffPage(1);
          },
        }}
        onRowClick={(r) => openStaffProfile(r)}
        rightActions={
          <>
            <VFButton
              variant="outline"
              size="sm"
              className="h-8"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={() => setIsExportModalOpen(true)}
            >
              {t('action.export')}
            </VFButton>
            {canCreateStaff && (
              <VFButton
                size="sm"
                className="h-8"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => setIsAddStaffDrawerOpen(true)}
              >
                {t('action.add') + ' ' + t('nav.teachers')}
              </VFButton>
            )}
          </>
        }
      />

      {/* ═══════════════════════════════════════════════════════════════════════
          4. ONBOARD NEW FACULTY MEMBER SIDE DRAWER (VFDrawer)
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDrawer
        isOpen={isAddStaffDrawerOpen}
        onClose={handleCloseAddStaffDrawer}
        hideHeader={true}
        title={isHindi ? 'नए संकाय सदस्य को जोड़ें' : 'Onboard New Faculty Member'}
        className="max-w-2xl"
        bodyClassName="p-0 flex flex-col overflow-hidden"
        footerActions={
          <div className="flex items-center justify-between w-full gap-3">
            <span className="text-xs text-slate-600 font-mono">
              {isHindi ? 'ऑटो आईडी:' : 'Auto ID:'} <strong className="text-slate-900">{newStaffForm.code}</strong>
            </span>
            <div className="flex items-center gap-2">
              <VFButton
                variant="outline"
                size="sm"
                onClick={handleCloseAddStaffDrawer}
              >
                {isHindi ? 'रद्द करें' : 'Cancel'}
              </VFButton>
              <VFButton
                size="sm"
                leftIcon={<Check className="h-3.5 w-3.5" />}
                onClick={handleCreateStaff}
              >
                {isHindi ? 'पुष्टि करें एवं जोड़ें' : 'Confirm & Onboard Faculty'}
              </VFButton>
            </div>
          </div>
        }
      >
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden animate-fade-in">
          {/* Header Bar */}
          <div className="w-full bg-slate-50 border-b border-slate-200 p-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-[4px] bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-900">
                <Plus className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {isHindi ? 'नए संकाय सदस्य को जोड़ें' : 'Onboard New Faculty Member'}
                </h3>
                <p className="text-xs text-slate-600">
                  {isHindi ? 'संस्थागत ऑनबोर्डिंग एवं कक्षा आवंटन' : 'Institutional Onboarding Dossier & Class Allocations'}
                </p>
              </div>
            </div>
            <VFTabs
              variant="pills"
              activeTabId={addStaffStep}
              onTabChange={(id) => setAddStaffStep(id as 'personal' | 'academic' | 'payroll')}
              items={[
                { id: 'personal', label: isHindi ? '1. व्यक्तिगत' : '1. Personal & Contact' },
                { id: 'academic', label: isHindi ? '2. शैक्षणिक' : '2. Academic & Classes' },
                { id: 'payroll', label: isHindi ? '3. वेतन व बैंक' : '3. Salary & Bank' },
              ]}
            />
          </div>

          {/* Form Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
            {addStaffStep === 'personal' && (
              <div className="space-y-4 animate-fade-in">
                <div className="p-2.5 rounded-[4px] bg-slate-50 border border-slate-200 space-y-2">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Demographic & Personal Identity
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <VFInput
                      label="Full Legal Name *"
                      value={newStaffForm.name}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, name: e.target.value })}
                      placeholder="e.g. Dr. Alok Nath"
                    />
                    <VFInput
                      label="Staff Employee ID"
                      value={newStaffForm.code}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, code: e.target.value })}
                    />
                    <VFSelect
                      label="Designation / Institutional Title"
                      value={newStaffForm.designation}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, designation: String(e.target.value) })}
                      options={[
                        { label: 'PGT Educator (Senior Scale)', value: 'PGT Educator' },
                        { label: 'TGT Educator', value: 'TGT Educator' },
                        { label: 'Head of Department (HOD)', value: 'Head of Department (HOD)' },
                        { label: 'Primary Teacher (PRT)', value: 'PRT Educator' },
                        { label: 'Lab Assistant / Instructor', value: 'Lab Instructor' },
                        { label: 'Administrative Officer', value: 'Administrative Officer' },
                      ]}
                    />
                    <VFSelect
                      label="Department / Faculty"
                      value={newStaffForm.department}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, department: String(e.target.value) })}
                      options={
                        (liveDepartmentsQuery.data ?? []).length > 0
                          ? (liveDepartmentsQuery.data ?? []).map((d) => ({
                              label: `${d.name} (${d.code})`,
                              value: d.name,
                            }))
                          : [
                              { label: 'Academics', value: 'Academics' },
                              { label: 'Science & Math', value: 'Science & Math' },
                              { label: 'Humanities & Languages', value: 'Humanities & Languages' },
                              { label: 'Computer & AI Labs', value: 'Computer & AI Labs' },
                              { label: 'Commerce & Economics', value: 'Commerce & Economics' },
                            ]
                      }
                    />
                    <div className="space-y-1">
                      <span className="block text-xs font-semibold text-foreground">Date of Birth</span>
                      <VFDatePicker
                        value={newStaffForm.dob}
                        onChange={(e) => setNewStaffForm({ ...newStaffForm, dob: e.target.value })}
                      />
                    </div>
                    <VFSelect
                      label="Blood Group"
                      value={newStaffForm.bloodGroup}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, bloodGroup: String(e.target.value) })}
                      options={[
                        { label: 'O+ (Positive)', value: 'O+' },
                        { label: 'O- (Negative)', value: 'O-' },
                        { label: 'A+ (Positive)', value: 'A+' },
                        { label: 'A- (Negative)', value: 'A-' },
                        { label: 'B+ (Positive)', value: 'B+' },
                        { label: 'B- (Negative)', value: 'B-' },
                        { label: 'AB+ (Positive)', value: 'AB+' },
                        { label: 'AB- (Negative)', value: 'AB-' },
                      ]}
                    />
                    <div className="sm:col-span-2">
                      <VFInput
                        label="National ID / Aadhaar Number"
                        value={newStaffForm.aadhaarNo}
                        onChange={(e) => setNewStaffForm({ ...newStaffForm, aadhaarNo: e.target.value })}
                        placeholder="e.g. 4820-9910-3341"
                      />
                    </div>
                  </div>
                </div>

                <div className="p-2.5 rounded-[4px] bg-slate-50 border border-slate-200 space-y-2">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Contact Information
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <VFInput
                      label="Contact Phone"
                      value={newStaffForm.phone}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, phone: e.target.value })}
                    />
                    <VFInput
                      label="Institutional Email"
                      value={newStaffForm.email}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, email: e.target.value })}
                      placeholder="e.g. a.nath@vidyafloww.edu.in"
                    />
                    <div className="sm:col-span-2">
                      <VFInput
                        label="Residential Address"
                        value={newStaffForm.address}
                        onChange={(e) => setNewStaffForm({ ...newStaffForm, address: e.target.value })}
                        placeholder="e.g. B-12, Institutional Staff Quarters, New Delhi"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {addStaffStep === 'academic' && (
              <div className="space-y-4 animate-fade-in">
                <div className="p-2.5 rounded-[4px] bg-slate-50 border border-slate-200 space-y-2">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Teaching Subject & Qualifications
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(liveSubjectsQuery.data ?? []).length > 0 ? (
                      <>
                        <VFSelect
                          label="Primary Subject Specialization *"
                          value={newStaffForm.subject}
                          onChange={(e) => setNewStaffForm({ ...newStaffForm, subject: String(e.target.value) })}
                          options={[
                            { label: 'Select subject...', value: '' },
                            ...(liveSubjectsQuery.data ?? []).map((s) => ({
                              label: `${s.name} (${s.code})`,
                              value: s.name,
                            })),
                          ]}
                        />
                        <VFSelect
                          label="Secondary Subject Focus"
                          value={newStaffForm.secondarySubject}
                          onChange={(e) => setNewStaffForm({ ...newStaffForm, secondarySubject: String(e.target.value) })}
                          options={[
                            { label: 'None', value: '' },
                            ...(liveSubjectsQuery.data ?? []).map((s) => ({
                              label: `${s.name} (${s.code})`,
                              value: s.name,
                            })),
                          ]}
                        />
                      </>
                    ) : (
                      <>
                        <VFInput
                          label="Primary Subject Specialization *"
                          value={newStaffForm.subject}
                          onChange={(e) => setNewStaffForm({ ...newStaffForm, subject: e.target.value })}
                          placeholder="e.g. Mathematics"
                        />
                        <VFInput
                          label="Secondary Subject Focus"
                          value={newStaffForm.secondarySubject}
                          onChange={(e) => setNewStaffForm({ ...newStaffForm, secondarySubject: e.target.value })}
                          placeholder="e.g. Statistics & Probability"
                        />
                      </>
                    )}
                    <VFInput
                      label="Highest Academic Degree"
                      value={newStaffForm.qualification}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, qualification: e.target.value })}
                      placeholder="e.g. M.Sc. Mathematics, B.Ed."
                    />
                    <VFInput
                      label="Total Experience"
                      value={newStaffForm.experience}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, experience: e.target.value })}
                      placeholder="e.g. 5 Years"
                    />
                    <VFInput
                      label="TET / CTET Qualification"
                      value={newStaffForm.tetCertification}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, tetCertification: e.target.value })}
                    />
                    <VFInput
                      label="Weekly Teaching Period Quota"
                      type="number"
                      value={String(newStaffForm.weeklyPeriods)}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, weeklyPeriods: Number(e.target.value) || 22 })}
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-[4px] bg-slate-50 border border-slate-200 space-y-2">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Homeroom Mentorship & Assigned Classes
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <VFSelect
                      label="Class Teacher Of (Grade)"
                      value={newStaffForm.classTeacherOfGrade}
                      onChange={(e) => {
                        const gradeName = String(e.target.value);
                        const matchedClass = (liveClassesQuery.data ?? []).find((c) => c.name === gradeName);
                        const firstSec = matchedClass?.sections?.[0]?.name || '';
                        setNewStaffForm({
                          ...newStaffForm,
                          classTeacherOfGrade: gradeName,
                          classTeacherOfSection: firstSec,
                        });
                      }}
                      options={[
                        { label: 'Unassigned (Subject Only)', value: '' },
                        ...((liveClassesQuery.data ?? []).length > 0
                          ? (liveClassesQuery.data ?? []).map((c) => ({ label: c.name, value: c.name }))
                          : [
                              { label: 'Class 9', value: 'Class 9' },
                              { label: 'Class 10', value: 'Class 10' },
                              { label: 'Class 11', value: 'Class 11' },
                              { label: 'Class 12', value: 'Class 12' },
                            ]),
                      ]}
                    />
                    {(liveClassesQuery.data ?? []).length > 0 ? (
                      <VFSelect
                        label="Section"
                        value={newStaffForm.classTeacherOfSection}
                        onChange={(e) => setNewStaffForm({ ...newStaffForm, classTeacherOfSection: String(e.target.value) })}
                        options={[
                          { label: 'Select section...', value: '' },
                          ...((
                            (liveClassesQuery.data ?? []).find((c) => c.name === newStaffForm.classTeacherOfGrade)
                              ?.sections ?? []
                          ).map((sec) => ({ label: `Section ${sec.name}`, value: sec.name }))),
                        ]}
                      />
                    ) : (
                      <VFInput
                        label="Section"
                        value={newStaffForm.classTeacherOfSection}
                        onChange={(e) => setNewStaffForm({ ...newStaffForm, classTeacherOfSection: e.target.value })}
                        placeholder="e.g. A"
                      />
                    )}
                    <VFInput
                      label="Homeroom Number"
                      value={newStaffForm.classTeacherRoom}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, classTeacherRoom: e.target.value })}
                      placeholder="e.g. Room 101"
                    />
                  </div>
                </div>
              </div>
            )}

            {addStaffStep === 'payroll' && (
              <div className="space-y-4 animate-fade-in">
                <div className="p-2.5 rounded-[4px] bg-slate-50 border border-slate-200 space-y-2">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Compensation & Institutional Grade
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <VFInput
                      label="Salary Pay Grade"
                      value={newStaffForm.salaryGrade}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, salaryGrade: e.target.value })}
                    />
                    <VFInput
                      label="Monthly Basic Pay"
                      value={newStaffForm.basicPay}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, basicPay: e.target.value })}
                    />
                    <VFInput
                      label="Monthly Gross Pay"
                      value={newStaffForm.grossPay}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, grossPay: e.target.value })}
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-[4px] bg-slate-50 border border-slate-200 space-y-2">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Direct Bank Deposit & Provident Fund
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <VFInput
                      label="Bank Name"
                      value={newStaffForm.bankName}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, bankName: e.target.value })}
                    />
                    <VFInput
                      label="Bank Account Number"
                      value={newStaffForm.bankAccountNo}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, bankAccountNo: e.target.value })}
                    />
                    <VFInput
                      label="Bank IFSC Code"
                      value={newStaffForm.bankIfsc}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, bankIfsc: e.target.value })}
                    />
                    <VFInput
                      label="PF / UAN Account Number"
                      value={newStaffForm.pfAccountNo}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, pfAccountNo: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </VFDrawer>

      {/* ═══════════════════════════════════════════════════════════════════════
          6. MULTI-FORMAT EXPORT ROSTER MODAL
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDrawer
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        title={isHindi ? 'संकाय एवं स्टाफ़ सूची निर्यात करें' : 'Export Faculty & Staff Roster'}
        description={
          isHindi
            ? 'स्प्रेडशीट रिपोर्ट, प्रिंट करने योग्य PDF या डिजिटल पैकेज डाउनलोड करें'
            : 'Generate formatted spreadsheet reports, printable PDF lists, or digital identity packages'
        }
        className="max-w-lg"
        bodyClassName="p-2.5 sm:p-3 space-y-2.5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsExportModalOpen(false)}
              disabled={isExporting}
            >
              {isHindi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            <VFButton
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={handleExecuteExport}
              disabled={isExporting}
            >
              {isExporting
                ? isHindi
                  ? 'निर्यात हो रहा है...'
                  : 'Exporting...'
                : isHindi
                  ? 'बनाएँ व डाउनलोड करें'
                  : 'Generate & Download'}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setExportFormat('bundle')}
              className={cn(
                'p-3 rounded-[4px] border text-center transition-all cursor-pointer space-y-1',
                exportFormat === 'bundle'
                  ? 'bg-slate-100 border-slate-300 text-slate-900 shadow-xs'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              )}
            >
              <Archive className="h-5 w-5 mx-auto text-slate-700" />
              <span className="text-xs font-bold block">Complete ZIP</span>
              <span className="text-[10px] text-slate-500 block">CSV + JSON</span>
            </button>

            <button
              type="button"
              onClick={() => setExportFormat('csv')}
              className={cn(
                'p-3 rounded-[4px] border text-center transition-all cursor-pointer space-y-1',
                exportFormat === 'csv'
                  ? 'bg-slate-100 border-slate-300 text-slate-900 shadow-xs'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              )}
            >
              <FileSpreadsheet className="h-5 w-5 mx-auto text-slate-700" />
              <span className="text-xs font-bold block">Excel / CSV</span>
              <span className="text-[10px] text-slate-500 block">Spreadsheet</span>
            </button>

            <button
              type="button"
              onClick={() => setExportFormat('pdf')}
              className={cn(
                'p-3 rounded-[4px] border text-center transition-all cursor-pointer space-y-1',
                exportFormat === 'pdf'
                  ? 'bg-slate-100 border-slate-300 text-slate-900 shadow-xs'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              )}
            >
              <Printer className="h-5 w-5 mx-auto text-slate-700" />
              <span className="text-xs font-bold block">Printable PDF</span>
              <span className="text-[10px] text-slate-500 block">Document</span>
            </button>
          </div>

          {isExporting && (
            <div className="p-3 rounded-[4px] bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 flex items-center gap-2">
              <span className="animate-spin text-slate-900">⟳</span>
              <span>{exportProgressText || 'Processing...'}</span>
            </div>
          )}
        </div>
      </VFDrawer>
        </>
      )}
      <UnsavedChangesDialog guard={unsavedGuard} />
    </VFPageContainer>
  );
}
