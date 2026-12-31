import * as React from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFPageContainer,
  VFPageToolbar,
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFConfirmDialog,
  VFDialog,
  VFInput,
  VFPersonPhoto,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableHead,
  VFTableBody,
  VFTableRow,
  VFTableHeaderCell,
  VFTableCell,
  VFTabs,
  VFTextarea,
  VFLoadingTableRows,
  cn,
} from '@vidyafloww/ui';
import {
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  History,
  MessageSquare,
  Receipt,
  ShieldCheck,
  Upload,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { showErrorModal, showRejectionModal } from '../lib/actionModal';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { useTranslation } from '../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { TeacherAccessPanel } from '../components/permissions/AccessDelegationDrawer';
import {
  downloadStoredDocument,
  getStaffFieldValue,
  mapApiStaffToRecord,
  type ApiStaffRow,
  type StaffRecord,
} from '../lib/personProfiles';

interface StaffInfoTileProps {
  label: string;
  value?: string | number | null;
  mono?: boolean;
  className?: string;
}

function InfoTile({ label, value, mono = false, className = '' }: StaffInfoTileProps) {
  return (
    <div className={cn('px-3 py-2 rounded-[4px] border border-slate-300 bg-slate-50/90 space-y-0.5 min-w-0', className)}>
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">{label}</p>
      <p className={cn('text-xs font-bold text-slate-950 truncate', mono && 'font-mono')}>
        {value !== undefined && value !== null && String(value).trim() !== '' ? value : '—'}
      </p>
    </div>
  );
}

export const Route = createFileRoute('/teachers_/$staffId')({
  component: StaffProfilePage,
});

function StaffProfilePage() {
  const { staffId } = Route.useParams();
  const decodedParam = decodeURIComponent(staffId);
  const navigate = useNavigate();
  const { addNotification, activeBranchId, activeMembership, hasDivisionAccess } = useGlobalStore();
  const canEditStaff = hasDivisionAccess('staff_hr', 'edit');
  const canManageStaffExit = hasDivisionAccess('staff_hr', 'manage');
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';

  const [staffList, setStaffList] = React.useState<StaffRecord[]>([]);
  const [directStaff, setDirectStaff] = React.useState<StaffRecord | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [activeTab, setActiveTab] = React.useState<
    'overview' | 'academics' | 'payroll' | 'history' | 'documents' | 'access'
  >('overview');

  const [isEditingStaff, setIsEditingStaff] = React.useState(false);
  const [staffFormData, setStaffFormData] = React.useState<StaffRecord | null>(null);
  const [staffEditSnapshot, setStaffEditSnapshot] = React.useState<string | null>(null);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [isPhotoModalOpen, setIsPhotoModalOpen] = React.useState(false);
  const avatarFileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [staffHistory, setStaffHistory] = React.useState<any[]>([]);
  const [staffHistoryLoading, setStaffHistoryLoading] = React.useState(false);
  const [staffRemarkType, setStaffRemarkType] = React.useState<'REMARK' | 'PROMOTION' | 'TRANSFER'>('REMARK');
  const [staffRemarkTitle, setStaffRemarkTitle] = React.useState('');
  const [staffRemarkText, setStaffRemarkText] = React.useState('');
  const [staffRemarkSaving, setStaffRemarkSaving] = React.useState(false);

  const [staffDocs, setStaffDocs] = React.useState<any[]>([]);
  const [staffDocsLoading, setStaffDocsLoading] = React.useState(false);
  const [staffDocTitle, setStaffDocTitle] = React.useState('');
  const [staffDocCategory, setStaffDocCategory] = React.useState('Appointment / KYC');
  const [staffDocConfidential, setStaffDocConfidential] = React.useState(false);
  const [staffDocFile, setStaffDocFile] = React.useState<File | null>(null);
  const [staffDocUploading, setStaffDocUploading] = React.useState(false);

  const [showExitPanel, setShowExitPanel] = React.useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = React.useState(false);
  const [exitSubmitting, setExitSubmitting] = React.useState(false);
  const [exitInitialDates] = React.useState(() => {
    const today = new Date().toISOString().slice(0, 10);
    return { resignation_date: today, last_working_day: today };
  });
  const [exitForm, setExitForm] = React.useState(() => ({
    exit_type: 'Resignation',
    resignation_date: exitInitialDates.resignation_date,
    last_working_day: exitInitialDates.last_working_day,
    clearance_status: 'Pending',
    exit_reason: '',
    exit_remarks: '',
    deactivate_access: true,
  }));

  const loadStaffData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, detailRes] = await Promise.allSettled([
        apiClient.get(API_ENDPOINTS.STAFF.LIST, { params: { page: 1, page_size: 100 } }),
        decodedParam.includes('-')
          ? apiClient.get<{ data?: ApiStaffRow } | ApiStaffRow>(API_ENDPOINTS.STAFF.DETAIL(decodedParam))
          : Promise.resolve(null),
      ]);

      let mappedList: StaffRecord[] = [];
      if (listRes.status === 'fulfilled') {
        mappedList = extractApiList<ApiStaffRow>(listRes.value).map(mapApiStaffToRecord);
        setStaffList(mappedList);
      }

      if (detailRes.status === 'fulfilled' && detailRes.value) {
        const raw = (detailRes.value.data as { data?: ApiStaffRow })?.data ?? (detailRes.value.data as ApiStaffRow);
        if (raw?.id) {
          setDirectStaff(mapApiStaffToRecord(raw));
          return;
        }
      }

      const matched = mappedList.find(
        (s) =>
          String(s.id) === decodedParam ||
          s.code?.toLowerCase() === decodedParam.toLowerCase(),
      );
      setDirectStaff(matched ?? null);
    } finally {
      setLoading(false);
    }
  }, [activeBranchId, activeMembership?.id, activeMembership?.school_id, decodedParam]);

  React.useEffect(() => {
    setIsEditingStaff(false);
    setStaffFormData(null);
    setStaffEditSnapshot(null);
    setShowExitPanel(false);
    void loadStaffData();
  }, [loadStaffData]);

  const isExitDirty =
    showExitPanel &&
    Boolean(
      exitForm.exit_reason.trim() ||
        exitForm.exit_remarks.trim() ||
        (exitForm.resignation_date &&
          exitForm.resignation_date !== exitInitialDates.resignation_date) ||
        (exitForm.last_working_day &&
          exitForm.last_working_day !== exitInitialDates.last_working_day),
    );
  const isStaffEditDirty =
    isEditingStaff &&
    Boolean(staffFormData) &&
    staffEditSnapshot !== null &&
    JSON.stringify(staffFormData) !== staffEditSnapshot;
  const isStaffDirty = isStaffEditDirty || isExitDirty;

  const resetStaffDirtyState = React.useCallback(() => {
    setIsEditingStaff(false);
    setStaffFormData(null);
    setStaffEditSnapshot(null);
    setShowExitPanel(false);
    setExitForm({
      exit_type: 'Resignation',
      resignation_date: exitInitialDates.resignation_date,
      last_working_day: exitInitialDates.last_working_day,
      clearance_status: 'Pending',
      exit_reason: '',
      exit_remarks: '',
      deactivate_access: true,
    });
  }, [exitInitialDates]);

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty: isStaffDirty,
    enabled: !exitSubmitting,
    onDiscard: resetStaffDirtyState,
  });

  const currentIndex = React.useMemo(
    () =>
      staffList.findIndex(
        (s) =>
          String(s.id) === decodedParam ||
          s.code?.toLowerCase() === decodedParam.toLowerCase(),
      ),
    [staffList, decodedParam],
  );

  const activeStaff = (currentIndex >= 0 ? staffList[currentIndex] : directStaff) ?? null;
  const activeStaffUuid =
    activeStaff?.id && String(activeStaff.id).includes('-') ? String(activeStaff.id) : null;

  React.useEffect(() => {
    document.title = `${activeStaff?.name || (isHindi ? 'स्टाफ़ प्रोफ़ाइल' : 'Staff Profile')} – AdarshFlow`;
  }, [activeStaff?.name, isHindi]);

  const goToIndex = React.useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= staffList.length) return;
      const target = staffList[idx];
      if (!target) return;
      navigate({
        to: '/teachers/$staffId',
        params: { staffId: encodeURIComponent(String(target.id || target.code)) },
      });
    },
    [navigate, staffList],
  );

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditingStaff || staffList.length <= 1 || currentIndex < 0) return;
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft' && currentIndex > 0) goToIndex(currentIndex - 1);
      if (e.key === 'ArrowRight' && currentIndex < staffList.length - 1) goToIndex(currentIndex + 1);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEditingStaff, staffList.length, currentIndex, goToIndex]);

  const loadStaffHistory = React.useCallback(async (id: string) => {
    setStaffHistoryLoading(true);
    try {
      const res = await apiClient.get<{ events?: any[]; results?: any[] }>(`/staff/${id}/history/`);
      setStaffHistory(res.data?.events ?? res.data?.results ?? []);
    } catch {
      setStaffHistory([]);
    } finally {
      setStaffHistoryLoading(false);
    }
  }, []);

  const loadStaffDocuments = React.useCallback(async (id: string) => {
    setStaffDocsLoading(true);
    try {
      const res = await apiClient.get(`/staff/${id}/documents/`);
      setStaffDocs(extractApiList<any>(res));
    } catch {
      setStaffDocs([]);
    } finally {
      setStaffDocsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!activeStaffUuid) return;
    if (activeTab === 'history') {
      void loadStaffHistory(activeStaffUuid);
    } else if (activeTab === 'documents') {
      void loadStaffDocuments(activeStaffUuid);
    }
  }, [activeStaffUuid, activeTab, loadStaffHistory, loadStaffDocuments]);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          const resultStr = event.target.result as string;
          setStaffFormData((prev) =>
            prev
              ? { ...prev, avatarUrl: resultStr }
              : activeStaff
                ? { ...activeStaff, avatarUrl: resultStr }
                : null,
          );
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleStartEdit = () => {
    if (!activeStaff) return;
    const nextFormData: StaffRecord = { ...activeStaff };
    setStaffFormData(nextFormData);
    setStaffEditSnapshot(JSON.stringify(nextFormData));
    setActiveTab('overview');
    setIsEditingStaff(true);
  };

  const handleSaveStaff = async () => {
    if (!staffFormData || !activeStaff) return;
    try {
      const avatarUrlCandidate = staffFormData.avatarUrl?.trim() || '';
      const hasRemoteAvatar = /^https?:\/\//i.test(avatarUrlCandidate);
      await apiClient.patch(API_ENDPOINTS.STAFF.DETAIL(staffFormData.id), {
        full_name: staffFormData.name,
        designation_title: staffFormData.designation,
        department_name: staffFormData.department,
        primary_subject: staffFormData.subject,
        phone: staffFormData.phone,
        email: staffFormData.email,
        ...(hasRemoteAvatar ? { avatar_url: avatarUrlCandidate } : {}),
      });
      await loadStaffData();
      setIsEditingStaff(false);
      setStaffFormData(null);
      setStaffEditSnapshot(null);
      addNotification({
        title: isHindi ? 'स्टाफ़ प्रोफ़ाइल अपडेट हुई' : 'Faculty Record Updated',
        description: `Changes to ${staffFormData.name}'s profile persisted to database.`,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'अपडेट विफल' : 'Update Failed',
        description: err instanceof Error ? err.message : 'Unable to save staff profile.',
        type: 'error',
      });
    }
  };

  const handleAddStaffRemark = async () => {
    if (!activeStaffUuid || !staffRemarkText.trim()) return;
    setStaffRemarkSaving(true);
    try {
      await apiClient.post(`/staff/${activeStaffUuid}/history/`, {
        event_type: staffRemarkType,
        title: staffRemarkTitle.trim(),
        remarks: staffRemarkText.trim(),
      });
      setStaffRemarkTitle('');
      setStaffRemarkText('');
      await loadStaffHistory(activeStaffUuid);
      addNotification({
        title: isHindi ? 'इतिहास प्रविष्टि सहेजी गई' : 'History Entry Added',
        description: isHindi ? 'स्टाफ़ टाइमलाइन अपडेट हो गई।' : 'Saved to staff longitudinal history.',
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'त्रुटि' : 'Save Failed',
        description: err instanceof Error ? err.message : 'Unable to add history entry.',
        type: 'error',
      });
    } finally {
      setStaffRemarkSaving(false);
    }
  };

  const handleUploadStaffDoc = async () => {
    if (!activeStaffUuid || !staffDocFile) return;
    setStaffDocUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', staffDocFile);
      formData.append('title', staffDocTitle.trim() || staffDocFile.name);
      formData.append('document_category', staffDocCategory);
      formData.append('is_confidential', String(staffDocConfidential));
      await apiClient.post(`/staff/${activeStaffUuid}/documents/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setStaffDocFile(null);
      setStaffDocTitle('');
      setStaffDocConfidential(false);
      await loadStaffDocuments(activeStaffUuid);
      addNotification({
        title: isHindi ? 'दस्तावेज़ अपलोड हुआ' : 'Document Uploaded',
        description: isHindi ? 'स्टाफ़ दस्तावेज़ सहेजा गया।' : 'Document saved to staff dossier.',
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'अपलोड विफल' : 'Upload Failed',
        description: err instanceof Error ? err.message : 'Unable to upload staff document.',
        type: 'error',
      });
    } finally {
      setStaffDocUploading(false);
    }
  };

  const handleDownloadDoc = async (doc: any) => {
    try {
      await downloadStoredDocument(doc);
    } catch (err) {
      addNotification({
        title: isHindi ? 'डाउनलोड विफल' : 'Download Failed',
        description: err instanceof Error ? err.message : 'Unable to download document.',
        type: 'error',
      });
    }
  };

  const handleConfirmStaffExit = async () => {
    if (!activeStaffUuid) return;
    setExitSubmitting(true);
    try {
      await apiClient.post(`/staff/${activeStaffUuid}/exit/`, {
        exit_type: exitForm.exit_type,
        resignation_date: exitForm.resignation_date || null,
        last_working_day: exitForm.last_working_day || null,
        clearance_status: exitForm.clearance_status,
        exit_reason: exitForm.exit_reason.trim(),
        exit_remarks: exitForm.exit_remarks.trim(),
        deactivate_access: exitForm.deactivate_access,
      });
      setConfirmExitOpen(false);
      setShowExitPanel(false);
      setExitForm({
        exit_type: 'Resignation',
        resignation_date: exitInitialDates.resignation_date,
        last_working_day: exitInitialDates.last_working_day,
        clearance_status: 'Pending',
        exit_reason: '',
        exit_remarks: '',
        deactivate_access: true,
      });
      await Promise.all([loadStaffData(), loadStaffHistory(activeStaffUuid)]);
      showRejectionModal({
        title: isHindi ? 'स्टाफ़ निकास दर्ज हुआ' : 'Staff Exit Recorded',
        description: isHindi
          ? `${activeStaff?.name || ''} का सेवा निकास रिकॉर्ड सफलतापूर्वक दर्ज हो गया।`
          : `The exit record for ${activeStaff?.name || ''} has been saved.`,
        details: [
          { label: isHindi ? 'नाम' : 'Staff Member', value: activeStaff?.name || '—' },
          { label: isHindi ? 'आईडी' : 'Staff ID', value: activeStaff?.code || '—', mono: true },
        ],
      });
    } catch (err) {
      setConfirmExitOpen(false);
      showErrorModal({
        title: isHindi ? 'निकास दर्ज करने में त्रुटि' : 'Exit Recording Failed',
        description: err instanceof Error ? err.message : 'Unable to record staff exit.',
      });
    } finally {
      setExitSubmitting(false);
    }
  };

  if (loading && !activeStaff) {
    return (
      <VFPageContainer className="overflow-hidden">
        <VFPageToolbar>
          <VFButton
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
            onClick={() => navigate({ to: '/teachers' })}
          >
            {isHindi ? 'स्टाफ़ सूची पर वापस' : 'Back to Staff'}
          </VFButton>
        </VFPageToolbar>
        <div className="flex-1 flex items-center justify-center p-3">
          <div className="rounded-[4px] border border-border bg-white px-3 py-2.5 text-xs font-semibold text-muted-foreground">
            {isHindi ? 'स्टाफ़ प्रोफ़ाइल लोड हो रही है...' : 'Loading staff profile...'}
          </div>
        </div>
      </VFPageContainer>
    );
  }

  if (!activeStaff) {
    return (
      <VFPageContainer className="overflow-hidden">
        <VFPageToolbar>
          <VFButton
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
            onClick={() => navigate({ to: '/teachers' })}
          >
            {isHindi ? 'स्टाफ़ सूची पर वापस' : 'Back to Staff'}
          </VFButton>
        </VFPageToolbar>
        <div className="flex-1 flex items-center justify-center p-3">
          <div className="max-w-md w-full rounded-[4px] border border-border bg-white p-3.5 text-center space-y-2 shadow-sm">
            <h2 className="text-base font-bold text-foreground">
              {isHindi ? 'स्टाफ़ रिकॉर्ड नहीं मिला' : 'Staff Record Not Found'}
            </h2>
            <p className="text-xs text-muted-foreground">
              {isHindi
                ? 'यह संकाय/स्टाफ़ प्रोफ़ाइल वर्तमान शाखा में उपलब्ध नहीं है।'
                : 'No staff profile matched this ID in the active branch.'}
            </p>
            <VFButton size="sm" onClick={() => navigate({ to: '/teachers' })}>
              {isHindi ? 'स्टाफ़ सूची खोलें' : 'Go to Faculty Directory'}
            </VFButton>
          </div>
        </div>
      </VFPageContainer>
    );
  }

  const displayedPhoto =
    isEditingStaff && staffFormData?.avatarUrl ? staffFormData.avatarUrl : activeStaff.avatarUrl;
  const displayedName = isEditingStaff && staffFormData?.name ? staffFormData.name : activeStaff.name;

  const statusVariant =
    activeStaff.status === 'Active'
      ? 'success'
      : activeStaff.status === 'Resigned' || activeStaff.status === 'Exited'
        ? 'danger'
        : 'warning';

  const tabItems = [
    { id: 'overview', label: isHindi ? 'प्रोफ़ाइल' : 'Profile', icon: <UserCheck className="h-3.5 w-3.5" /> },
    { id: 'academics', label: isHindi ? 'समय-सारणी' : 'Schedule', icon: <Calendar className="h-3.5 w-3.5" /> },
    { id: 'payroll', label: isHindi ? 'वेतन' : 'Salary', icon: <Receipt className="h-3.5 w-3.5" /> },
    { id: 'history', label: isHindi ? 'इतिहास' : 'History', icon: <History className="h-3.5 w-3.5" /> },
    { id: 'documents', label: isHindi ? 'दस्तावेज़' : 'Documents', icon: <FileText className="h-3.5 w-3.5" /> },
    { id: 'access', label: isHindi ? 'एक्सेस' : 'Access', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
  ];

  const totalLeaveBalance = activeStaff.leaveBalance.casual + activeStaff.leaveBalance.medical + activeStaff.leaveBalance.earned;

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Single Unified Toolbar: Back + Pills Tabs + Stepper & Actions */}
      <VFPageToolbar className="flex-wrap gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <VFButton
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
            onClick={() => navigate({ to: '/teachers' })}
          >
            {isHindi ? 'स्टाफ़ सूची' : 'Staff'}
          </VFButton>

          <VFTabs
            variant="pills"
            items={tabItems}
            activeTabId={activeTab}
            onTabChange={(id) =>
              unsavedGuard.confirmAction(() => setActiveTab(id as typeof activeTab))
            }
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0 sm:ml-auto">
          {staffList.length > 1 && currentIndex >= 0 && !isEditingStaff && (
            <div className="flex items-center gap-0.5 bg-slate-100 h-7 px-1 rounded-[4px] border border-slate-400">
              <button
                type="button"
                onClick={() => goToIndex(currentIndex - 1)}
                disabled={currentIndex <= 0}
                className="h-5 w-5 flex items-center justify-center rounded-[3px] text-slate-800 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                title={isHindi ? 'पिछला स्टाफ़ (←)' : 'Previous Staff (←)'}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-[11px] font-mono font-bold px-1.5 text-slate-900 select-none">
                {currentIndex + 1} / {staffList.length}
              </span>
              <button
                type="button"
                onClick={() => goToIndex(currentIndex + 1)}
                disabled={currentIndex >= staffList.length - 1}
                className="h-5 w-5 flex items-center justify-center rounded-[3px] text-slate-800 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                title={isHindi ? 'अगला स्टाफ़ (→)' : 'Next Staff (→)'}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {isEditingStaff ? (
            <>
              <VFButton
                variant="outline"
                size="sm"
                onClick={() =>
                  unsavedGuard.confirmAction(() => {
                    setIsEditingStaff(false);
                    setStaffFormData(null);
                    setStaffEditSnapshot(null);
                  })
                }
              >
                {isHindi ? 'रद्द करें' : 'Cancel'}
              </VFButton>
              <VFButton size="sm" leftIcon={<Check className="h-3.5 w-3.5" />} onClick={handleSaveStaff}>
                {isHindi ? 'परिवर्तन सहेजें' : 'Save Changes'}
              </VFButton>
            </>
          ) : (
            <>
              {canManageStaffExit && activeStaffUuid && activeStaff.status !== 'Resigned' && activeStaff.status !== 'Exited' && (
                <VFButton
                  variant="danger"
                  size="sm"
                  className="h-8"
                  leftIcon={<UserX className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setActiveTab('history');
                    setShowExitPanel(true);
                  }}
                >
                  {isHindi ? 'निकास दर्ज करें' : 'Record Exit'}
                </VFButton>
              )}
              {canEditStaff && (
                <VFButton size="sm" className="h-8" leftIcon={<Edit3 className="h-3.5 w-3.5" />} onClick={handleStartEdit}>
                  {isHindi ? 'संपादित करें' : 'Edit Profile'}
                </VFButton>
              )}
            </>
          )}
        </div>
      </VFPageToolbar>

      {/* Main 2-Column Master-Detail Profile Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2.5 overflow-hidden">
        {/* Left Identity Summary Rail */}
        <VFCard
          className="w-full lg:w-[264px] shrink-0 overflow-hidden lg:self-start lg:max-h-full"
          bodyClassName="p-3 flex flex-col gap-3 overflow-y-auto no-scrollbar"
        >
          <div className="flex flex-col items-center text-center gap-2">
            <div className="relative">
              <input
                type="file"
                ref={avatarFileInputRef}
                onChange={handleAvatarFileChange}
                accept="image/*"
                className="hidden"
              />
              <div
                onClick={() => {
                  if (isEditingStaff && avatarFileInputRef.current) avatarFileInputRef.current.click();
                  else if (displayedPhoto) setIsPhotoModalOpen(true);
                }}
                className={cn((isEditingStaff || displayedPhoto) && 'cursor-pointer')}
              >
                <VFPersonPhoto
                  src={displayedPhoto}
                  name={displayedName}
                  size="xl"
                />
              </div>
              {isEditingStaff && (
                <button
                  type="button"
                  onClick={() => avatarFileInputRef.current?.click()}
                  className="mt-1.5 w-full h-6 rounded-[4px] border border-orange-800/70 bg-primary text-[10px] font-bold text-white hover:bg-orange-800 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Camera className="h-3 w-3" />
                  {isHindi ? 'फ़ोटो बदलें' : 'Change Photo'}
                </button>
              )}
            </div>

            <div className="space-y-1 w-full min-w-0">
              <h1 className="text-base font-black text-slate-950 tracking-tight leading-snug break-words">
                {activeStaff.name}
              </h1>
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                <VFBadge variant={statusVariant}>{activeStaff.status}</VFBadge>
                <button
                  type="button"
                  onClick={() => handleCopy(activeStaff.code, 'code')}
                  className="inline-flex items-center gap-1 h-5 font-mono text-[11px] font-bold text-slate-900 bg-slate-100 border border-slate-400 px-1.5 rounded-[4px] hover:bg-slate-200 cursor-pointer"
                  title="Copy Staff ID"
                >
                  <span>{activeStaff.code}</span>
                  {copiedKey === 'code' ? (
                    <Check className="h-3 w-3 text-emerald-700" />
                  ) : (
                    <Copy className="h-3 w-3 text-slate-600" />
                  )}
                </button>
              </div>
            </div>

            {!isEditingStaff && activeStaff.phone && activeStaff.phone.replace(/[^0-9]/g, '').length > 0 && (
              <div className="flex items-center gap-1.5 w-full">
                <button
                  type="button"
                  onClick={() => window.open(`https://wa.me/${activeStaff.phone.replace(/[^0-9]/g, '')}`, '_blank', 'noopener,noreferrer')}
                  className="flex-1 h-7 px-2 rounded-[4px] bg-emerald-700 hover:bg-emerald-800 border border-emerald-900 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <MessageSquare className="h-3 w-3" />
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(activeStaff.phone, 'phone')}
                  className="h-7 w-7 rounded-[4px] bg-slate-100 hover:bg-slate-200 border border-slate-400 text-slate-900 inline-flex items-center justify-center cursor-pointer shrink-0"
                  title="Copy Phone"
                >
                  {copiedKey === 'phone' ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            )}
          </div>

          {/* Core Identity Summary Facts */}
          <div className="border-t border-slate-300 pt-2 divide-y divide-slate-200 text-xs">
            {[
              { label: isHindi ? 'पद' : 'Designation', value: activeStaff.designation },
              { label: isHindi ? 'विभाग' : 'Department', value: activeStaff.department },
              { label: isHindi ? 'मुख्य विषय' : 'Subject', value: activeStaff.subject },
              { label: isHindi ? 'अनुभव' : 'Experience', value: activeStaff.experience },
              { label: isHindi ? 'रक्त समूह' : 'Blood Group', value: activeStaff.bloodGroup, mono: true },
              { label: isHindi ? 'नियुक्ति तिथि' : 'Joined', value: activeStaff.joinDate, mono: true },
            ].map((row) => (
              <div key={row.label} className="py-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-600">{row.label}</span>
                <span className={cn('text-xs font-bold text-slate-950 truncate', row.mono && 'font-mono')}>
                  {row.value || '—'}
                </span>
              </div>
            ))}
          </div>

          {/* Bottom Quick KPI Strip */}
          <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-300">
            <button
              type="button"
              onClick={() => navigate({ to: '/timetable', search: { view: 'load' } as never })}
              title={isHindi ? 'शिक्षक कार्यभार खोलें' : 'Open Teacher Load'}
              className="p-2 rounded-[4px] border border-slate-400 bg-slate-100 hover:bg-slate-200 text-left cursor-pointer transition-colors"
            >
              <p className="text-[10px] font-bold uppercase text-slate-700">{isHindi ? 'साप्ताहिक भार' : 'Load'}</p>
              <p className="text-sm font-black font-mono text-slate-950 leading-tight mt-0.5">
                {activeStaff.weeklyPeriods}/{activeStaff.maxWeeklyPeriods}
              </p>
            </button>
            <button
              type="button"
              onClick={() => navigate({ to: '/teachers', search: { view: 'attendance' } as never })}
              title={isHindi ? 'स्टाफ उपस्थिति खोलें' : 'Open Staff Attendance'}
              className="p-2 rounded-[4px] border border-border bg-muted/40 hover:bg-muted text-left cursor-pointer transition-colors"
            >
              <p className="text-[10px] font-bold uppercase text-slate-700">{isHindi ? 'उपस्थिति' : 'Attendance'}</p>
              <p className="text-sm font-black font-mono text-emerald-700 leading-tight mt-0.5">{activeStaff.attendance}</p>
            </button>
          </div>
        </VFCard>

        {/* Right Tabbed Detail Workspace */}
        <div className="flex-1 min-w-0 min-h-0 overflow-y-auto no-scrollbar space-y-2.5 pr-0.5">
          {activeTab === 'overview' && (
            <div className="space-y-2.5">
              {(activeStaff.status === 'Resigned' || activeStaff.status === 'Exited') && (
                <div className="p-2.5 rounded-[4px] border border-red-500 bg-red-50 text-xs space-y-1 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-red-950 uppercase tracking-wide">
                      {isHindi ? 'सेवा निकास विवरण' : 'Staff Exit Record'} ({activeStaff.exitType || activeStaff.status})
                    </span>
                    <VFBadge variant="danger">{activeStaff.clearanceStatus || 'Pending'}</VFBadge>
                  </div>
                  <p className="text-red-900">
                    {isHindi ? 'अंतिम कार्य दिवस:' : 'Last Working Day:'}{' '}
                    <span className="font-mono font-semibold">{activeStaff.lastWorkingDay || '—'}</span>
                    {activeStaff.exitReason ? ` · ${activeStaff.exitReason}` : ''}
                  </p>
                </div>
              )}

              {isEditingStaff && staffFormData ? (
                <div className="space-y-2.5">
                  <VFCard title={isHindi ? 'मुख्य पहचान एवं विभाग' : 'Core Faculty Identity'}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {[
                        { key: 'name', label: isHindi ? 'नाम' : 'Full Name', span: 'sm:col-span-2 lg:col-span-2' },
                        { key: 'code', label: isHindi ? 'स्टाफ आईडी' : 'Staff ID', mono: true, ro: true },
                        { key: 'designation', label: isHindi ? 'पद' : 'Designation' },
                        { key: 'department', label: isHindi ? 'विभाग' : 'Department' },
                        { key: 'subject', label: isHindi ? 'मुख्य विषय' : 'Subject' },
                        { key: 'bloodGroup', label: isHindi ? 'रक्त समूह' : 'Blood Group', mono: true },
                        { key: 'experience', label: isHindi ? 'अनुभव' : 'Experience' },
                      ].map((f) => (
                        <div key={f.key} className={f.span || ''}>
                          <VFInput
                            label={f.label}
                            readOnly={Boolean(f.ro)}
                            value={f.ro ? getStaffFieldValue(activeStaff, f.key) : String((staffFormData as unknown as Record<string, unknown>)[f.key] ?? '')}
                            onChange={(e) =>
                              !f.ro &&
                              setStaffFormData({ ...staffFormData, [f.key]: e.target.value } as StaffRecord)
                            }
                            className={cn('text-xs', f.ro ? 'bg-slate-100' : 'bg-white font-semibold', f.mono && 'font-mono')}
                          />
                        </div>
                      ))}
                    </div>
                  </VFCard>

                  <VFCard title={isHindi ? 'संपर्क एवं योग्यता विवरण' : 'Contact & Qualifications'}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      <VFInput
                        label={isHindi ? 'फ़ोन' : 'Phone'}
                        value={staffFormData.phone}
                        onChange={(e) => setStaffFormData({ ...staffFormData, phone: e.target.value })}
                        className="text-xs font-mono font-bold bg-white"
                      />
                      <VFInput
                        label={isHindi ? 'ईमेल' : 'Email'}
                        value={staffFormData.email}
                        onChange={(e) => setStaffFormData({ ...staffFormData, email: e.target.value })}
                        className="text-xs font-mono bg-white"
                      />
                      <VFInput
                        label={isHindi ? 'योग्यता' : 'Qualification'}
                        value={staffFormData.qualification}
                        onChange={(e) => setStaffFormData({ ...staffFormData, qualification: e.target.value })}
                        className="text-xs bg-white"
                      />
                      <div className="sm:col-span-2 lg:col-span-3">
                        <VFInput
                          label={isHindi ? 'पता' : 'Residential Address'}
                          value={staffFormData.address}
                          onChange={(e) => setStaffFormData({ ...staffFormData, address: e.target.value })}
                          className="text-xs bg-white"
                        />
                      </div>
                    </div>
                  </VFCard>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <VFCard title={isHindi ? 'संपर्क एवं योग्यता विवरण' : 'Contact & Qualifications'}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      <InfoTile label={isHindi ? 'फ़ोन' : 'Phone'} value={activeStaff.phone} mono />
                      <InfoTile label={isHindi ? 'ईमेल' : 'Email'} value={activeStaff.email} mono />
                      <InfoTile label={isHindi ? 'योग्यता' : 'Qualification'} value={activeStaff.qualification} />
                      <InfoTile label={isHindi ? 'पता' : 'Residential Address'} value={activeStaff.address} className="sm:col-span-2 lg:col-span-3" />
                    </div>
                  </VFCard>

                  <VFCard title={isHindi ? 'रोज़गार एवं अवकाश सारांश' : 'Employment & Leave Summary'}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      <InfoTile label={isHindi ? 'अतिरिक्त विषय' : 'Secondary Subject'} value={activeStaff.secondarySubject} />
                      <InfoTile label={isHindi ? 'वेतन ग्रेड' : 'Salary Grade'} value={activeStaff.salaryGrade} mono />
                      <InfoTile label={isHindi ? 'शेष अवकाश' : 'Leave Balance'} value={`${totalLeaveBalance} days`} mono />
                      <InfoTile label={isHindi ? 'आपातकालीन संपर्क' : 'Emergency Contact'} value={activeStaff.emergencyContact} mono />
                    </div>
                  </VFCard>
                </div>
              )}
            </div>
          )}

          {activeTab === 'academics' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <VFStatCard title={isHindi ? 'साप्ताहिक भार' : 'Weekly Load'} value={`${activeStaff.weeklyPeriods} / ${activeStaff.maxWeeklyPeriods}`} accentColor="none" icon={<Calendar />} />
                <VFStatCard title={isHindi ? 'उपस्थिति' : 'Attendance'} value={activeStaff.attendance} accentColor="none" icon={<UserCheck />} />
                <VFStatCard title={isHindi ? 'शेष अवकाश' : 'Leave Balance'} value={totalLeaveBalance} accentColor="none" icon={<History />} />
              </div>

              {activeStaff.classTeacherOf && (
                <div className="p-2.5 rounded-[4px] border border-emerald-500 bg-emerald-50 flex items-center justify-between gap-2 text-xs shadow-sm flex-wrap">
                  <span className="font-bold text-emerald-950">
                    {isHindi ? 'कक्षा शिक्षक:' : 'Class Teacher:'} {activeStaff.classTeacherOf.grade} – {activeStaff.classTeacherOf.section} ({activeStaff.classTeacherOf.room})
                  </span>
                  <div className="flex items-center gap-2">
                    <VFBadge variant="success">
                      {activeStaff.classTeacherOf.studentCount} {isHindi ? 'छात्र' : 'Students'}
                    </VFBadge>
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[11px] bg-white"
                      rightIcon={<ExternalLink className="h-3 w-3" />}
                      onClick={() => navigate({ to: '/academics', search: { view: 'classes' } as never })}
                    >
                      {isHindi ? 'कक्षा खोलें' : 'Open Class'}
                    </VFButton>
                  </div>
                </div>
              )}

              <VFCard
                title={isHindi ? 'आवंटित समय-सारणी' : 'Assigned Timetable Slots'}
                actions={
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      onClick={() => navigate({ to: '/academics', search: { view: 'class-teachers' } as never })}
                    >
                      {isHindi ? 'क्लास टीचर' : 'Class Teachers'}
                    </VFButton>
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      onClick={() => navigate({ to: '/academics', search: { view: 'subject-matrix' } as never })}
                    >
                      {isHindi ? 'विषय आवंटन' : 'Assign Subjects'}
                    </VFButton>
                  </div>
                }
                bodyClassName="p-0"
              >
                <VFTable className="text-xs border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell sticky={false}>{isHindi ? 'दिन' : 'Day'}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky={false}>{isHindi ? 'पीरियड' : 'Period'}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky={false}>{t('col.class')}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky={false}>{isHindi ? 'विषय' : 'Subject'}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'कक्ष' : 'Room'}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {activeStaff.schedule.length === 0 ? (
                      <VFTableRow>
                        <VFTableCell colSpan={5} className="py-4 text-center text-xs text-muted-foreground">
                          {isHindi ? 'अभी कोई समय-सारणी आवंटित नहीं है।' : 'No timetable slots assigned yet.'}
                        </VFTableCell>
                      </VFTableRow>
                    ) : (
                      activeStaff.schedule.map((row, idx) => (
                        <VFTableRow key={idx}>
                          <VFTableCell className="font-semibold text-foreground">{row.day}</VFTableCell>
                          <VFTableCell className="font-mono text-muted-foreground">{row.period}</VFTableCell>
                          <VFTableCell className="font-bold text-foreground">{row.classSection}</VFTableCell>
                          <VFTableCell className="text-foreground">{row.subject}</VFTableCell>
                          <VFTableCell align="right" className="font-mono text-muted-foreground">{row.room}</VFTableCell>
                        </VFTableRow>
                      ))
                    )}
                  </VFTableBody>
                </VFTable>
              </VFCard>
            </div>
          )}

          {activeTab === 'payroll' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <VFStatCard title={isHindi ? 'सकल वेतन' : 'Gross Pay'} value={activeStaff.grossPay} accentColor="none" icon={<Receipt />} />
                <VFStatCard title={isHindi ? 'शुद्ध वेतन' : 'Net Take-Home'} value={activeStaff.netPay} accentColor="none" icon={<Check />} />
                <VFStatCard title={isHindi ? 'बैंक खाता' : 'Bank Account'} value={activeStaff.bankAccountNo || '—'} accentColor="none" icon={<ShieldCheck />} />
              </div>

              <VFCard
                title={isHindi ? 'वेतन संरचना' : 'Compensation Breakdown'}
                actions={
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="h-7 px-2.5 text-xs"
                    rightIcon={<ExternalLink className="h-3 w-3" />}
                    onClick={() => navigate({ to: '/teachers', search: { view: 'payroll' } as never })}
                  >
                    {isHindi ? 'पेरोल खोलें' : 'Open Payroll'}
                  </VFButton>
                }
                bodyClassName="p-0"
              >
                <div className="divide-y divide-slate-200 text-xs">
                  <div className="px-3 py-2 flex justify-between">
                    <span className="text-slate-700 font-medium">{isHindi ? 'मूल वेतन' : 'Basic Pay'}</span>
                    <span className="font-mono font-bold text-slate-950">{activeStaff.basicPay}</span>
                  </div>
                  <div className="px-3 py-2 flex justify-between">
                    <span className="text-slate-700 font-medium">HRA</span>
                    <span className="font-mono font-bold text-slate-950">{activeStaff.hra}</span>
                  </div>
                  <div className="px-3 py-2 flex justify-between">
                    <span className="text-slate-700 font-medium">DA</span>
                    <span className="font-mono font-bold text-slate-950">{activeStaff.da}</span>
                  </div>
                  <div className="px-3 py-2 flex justify-between">
                    <span className="text-slate-700 font-medium">{isHindi ? 'पीएफ कटौती' : 'PF Deduction'}</span>
                    <span className="font-mono font-bold text-slate-950">{activeStaff.pfDeduction}</span>
                  </div>
                  <div className="px-3 py-2 flex justify-between">
                    <span className="text-slate-700 font-medium">{isHindi ? 'टीडीएस / कर' : 'TDS / Tax'}</span>
                    <span className="font-mono font-bold text-slate-950">{activeStaff.taxDeduction}</span>
                  </div>
                  <div className="px-3 py-2 flex justify-between font-black bg-slate-100">
                    <span>{isHindi ? 'कुल देय' : 'Net Take-Home'}</span>
                    <span className="font-mono text-emerald-800">{activeStaff.netPay}</span>
                  </div>
                </div>
              </VFCard>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-2.5">
              {!activeStaffUuid ? (
                <div className="p-3 rounded-[4px] border border-border bg-white text-xs text-muted-foreground">
                  {isHindi ? 'सिंक किया गया स्टाफ़ रिकॉर्ड चुनें।' : 'Select a synced staff record to manage history and exits.'}
                </div>
              ) : (
                <>
                  {showExitPanel && canManageStaffExit && activeStaff.status !== 'Resigned' && activeStaff.status !== 'Exited' && (
                    <VFCard
                      title={isHindi ? 'स्टाफ़ सेवा निकास रिकॉर्ड दर्ज करें' : 'Record Staff Exit & Clearance'}
                      actions={
                        <button
                          type="button"
                          className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                          onClick={() =>
                            unsavedGuard.confirmAction(() => {
                              setShowExitPanel(false);
                              setExitForm({
                                exit_type: 'Resignation',
                                resignation_date: exitInitialDates.resignation_date,
                                last_working_day: exitInitialDates.last_working_day,
                                clearance_status: 'Pending',
                                exit_reason: '',
                                exit_remarks: '',
                                deactivate_access: true,
                              });
                            })
                          }
                        >
                          {isHindi ? 'रद्द करें' : 'Cancel'}
                        </button>
                      }
                    >
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                          <VFSelect
                            size="sm"
                            label={isHindi ? 'निकास प्रकार *' : 'Exit Type *'}
                            value={exitForm.exit_type}
                            onChange={(e) => setExitForm((f) => ({ ...f, exit_type: String(e.target.value) }))}
                            options={[
                              { value: 'Resignation', label: isHindi ? 'त्यागपत्र' : 'Resignation' },
                              { value: 'Retirement', label: isHindi ? 'सेवानिवृत्ति' : 'Retirement' },
                              { value: 'Contract End', label: isHindi ? 'अनुबंध समाप्ति' : 'Contract End' },
                              { value: 'Termination', label: isHindi ? 'सेवा समाप्ति' : 'Termination' },
                            ]}
                          />
                          <VFSelect
                            size="sm"
                            label={isHindi ? 'क्लीयरेंस स्थिति' : 'Clearance Status'}
                            value={exitForm.clearance_status}
                            onChange={(e) => setExitForm((f) => ({ ...f, clearance_status: String(e.target.value) }))}
                            options={[
                              { value: 'Pending', label: isHindi ? 'लंबित' : 'Pending' },
                              { value: 'Cleared', label: isHindi ? 'क्लीयर' : 'Cleared' },
                            ]}
                          />
                          <VFInput
                            type="date"
                            label={isHindi ? 'त्यागपत्र तिथि' : 'Resignation Date'}
                            value={exitForm.resignation_date}
                            onChange={(e) => setExitForm((f) => ({ ...f, resignation_date: e.target.value }))}
                            className="text-xs"
                          />
                          <VFInput
                            type="date"
                            label={isHindi ? 'अंतिम कार्य दिवस' : 'Last Working Day'}
                            value={exitForm.last_working_day}
                            onChange={(e) => setExitForm((f) => ({ ...f, last_working_day: e.target.value }))}
                            className="text-xs"
                          />
                        </div>
                        <VFInput
                          label={isHindi ? 'निकास कारण' : 'Exit Reason'}
                          value={exitForm.exit_reason}
                          onChange={(e) => setExitForm((f) => ({ ...f, exit_reason: e.target.value }))}
                          placeholder={isHindi ? 'जैसे: स्थानांतरण / व्यक्तिगत कारण' : 'e.g. Relocation / Personal reasons'}
                          className="text-xs"
                        />
                        <VFTextarea
                          label={isHindi ? 'निकास टिप्पणी' : 'Exit / Handover Remarks'}
                          rows={2}
                          value={exitForm.exit_remarks}
                          onChange={(e) => setExitForm((f) => ({ ...f, exit_remarks: e.target.value }))}
                          placeholder={isHindi ? 'आईडी कार्ड, लैपटॉप, पुस्तकालय क्लीयरेंस...' : 'Asset return, library & admin handover notes...'}
                        />
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <VFCheckbox
                            label={isHindi ? 'लॉगिन एक्सेस व कार्य असाइनमेंट निष्क्रिय करें' : 'Deactivate login access & revoke responsibilities'}
                            checked={exitForm.deactivate_access}
                            onChange={(e) => setExitForm((f) => ({ ...f, deactivate_access: e.target.checked }))}
                          />
                          <VFButton size="sm" variant="danger" onClick={() => setConfirmExitOpen(true)}>
                            {isHindi ? 'निकास पुष्टि करें' : 'Submit Exit Record'}
                          </VFButton>
                        </div>
                      </div>
                    </VFCard>
                  )}

                  {canEditStaff && (
                  <VFCard title={isHindi ? 'नई HR टिप्पणी / पदोन्नति जोड़ें' : 'Add Staff Remark / Promotion / Transfer'}>
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <VFSelect
                          size="sm"
                          value={staffRemarkType}
                          onChange={(e) => setStaffRemarkType(String(e.target.value) as 'REMARK' | 'PROMOTION' | 'TRANSFER')}
                          options={[
                            { value: 'REMARK', label: isHindi ? 'टिप्पणी' : 'Remark' },
                            { value: 'PROMOTION', label: isHindi ? 'पदोन्नति' : 'Promotion' },
                            { value: 'TRANSFER', label: isHindi ? 'स्थानांतरण' : 'Transfer' },
                          ]}
                        />
                        <div className="sm:col-span-2">
                          <VFInput
                            value={staffRemarkTitle}
                            onChange={(e) => setStaffRemarkTitle(e.target.value)}
                            placeholder={isHindi ? 'शीर्षक (वैकल्पिक)' : 'Title (optional)'}
                            className="text-xs"
                          />
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <VFInput
                          value={staffRemarkText}
                          onChange={(e) => setStaffRemarkText(e.target.value)}
                          placeholder={isHindi ? 'HR टिप्पणी दर्ज करें...' : 'Enter longitudinal HR remark...'}
                          className="text-xs"
                        />
                        <VFButton size="sm" isLoading={staffRemarkSaving} disabled={!staffRemarkText.trim()} onClick={handleAddStaffRemark}>
                          {isHindi ? 'जोड़ें' : 'Add'}
                        </VFButton>
                      </div>
                    </div>
                  </VFCard>
                  )}

                  <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                    <VFTable className="text-xs border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                      <VFTableHead>
                        <VFTableRow>
                          <VFTableHeaderCell sticky={false}>{isHindi ? 'प्रकार' : 'Event'}</VFTableHeaderCell>
                          <VFTableHeaderCell sticky={false}>{isHindi ? 'विवरण' : 'Details'}</VFTableHeaderCell>
                          <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'तिथि' : 'Date'}</VFTableHeaderCell>
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {staffHistoryLoading ? (
                          <VFLoadingTableRows rows={4} cols={3} />
                        ) : staffHistory.length === 0 ? (
                          <VFTableRow>
                            <VFTableCell colSpan={3} className="py-3.5 text-center text-xs text-muted-foreground">
                              {isHindi ? 'कोई इतिहास प्रविष्टि नहीं मिली।' : 'No lifecycle events recorded yet.'}
                            </VFTableCell>
                          </VFTableRow>
                        ) : (
                          staffHistory.map((ev: any) => (
                            <VFTableRow key={ev.id}>
                              <VFTableCell>
                                <VFBadge variant={ev.event_type === 'EXIT_RECORDED' ? 'danger' : 'outline'}>
                                  {ev.event_type}
                                </VFBadge>
                              </VFTableCell>
                              <VFTableCell>
                                <div className="font-semibold text-foreground">{ev.title || '—'}</div>
                                {ev.remarks && <div className="text-[11px] text-muted-foreground">{ev.remarks}</div>}
                              </VFTableCell>
                              <VFTableCell align="right" className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                                {ev.effective_date || (ev.created_at ? new Date(ev.created_at).toLocaleDateString() : '—')}
                              </VFTableCell>
                            </VFTableRow>
                          ))
                        )}
                      </VFTableBody>
                    </VFTable>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'documents' && (
            <div className="space-y-2.5">
              {!activeStaffUuid ? (
                <div className="p-3 rounded-[4px] border border-border bg-white text-xs text-muted-foreground">
                  {isHindi ? 'सिंक किया गया स्टाफ़ रिकॉर्ड चुनें।' : 'Select a synced staff record to manage documents.'}
                </div>
              ) : (
                <>
                  {canEditStaff && (
                  <VFCard title={isHindi ? 'स्टाफ़ दस्तावेज़ अपलोड करें' : 'Upload Staff Document'}>
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <VFInput
                          label={isHindi ? 'दस्तावेज़ शीर्षक' : 'Document Title'}
                          value={staffDocTitle}
                          onChange={(e) => setStaffDocTitle(e.target.value)}
                          placeholder={isHindi ? 'जैसे: नियुक्ति पत्र' : 'e.g. Appointment Letter'}
                          className="text-xs"
                        />
                        <VFSelect
                          size="sm"
                          label={isHindi ? 'श्रेणी' : 'Category'}
                          value={staffDocCategory}
                          onChange={(e) => setStaffDocCategory(String(e.target.value))}
                          options={[
                            { value: 'Appointment / KYC', label: isHindi ? 'नियुक्ति / KYC' : 'Appointment / KYC' },
                            { value: 'Qualification', label: isHindi ? 'शैक्षणिक योग्यता' : 'Qualification' },
                            { value: 'Experience / Relieving', label: isHindi ? 'अनुभव / कार्यमुक्ति' : 'Experience / Relieving' },
                            { value: 'Payroll / Tax', label: isHindi ? 'वेतन / कर' : 'Payroll / Tax' },
                          ]}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <VFInput
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg,.webp"
                            onChange={(e) => setStaffDocFile(e.target.files?.[0] || null)}
                            className="text-xs py-1 max-w-[230px]"
                          />
                          <VFCheckbox
                            label={isHindi ? 'गोपनीय' : 'Confidential'}
                            checked={staffDocConfidential}
                            onChange={(e) => setStaffDocConfidential(e.target.checked)}
                          />
                        </div>
                        <VFButton
                          size="sm"
                          isLoading={staffDocUploading}
                          disabled={!staffDocFile}
                          leftIcon={<Upload className="h-3.5 w-3.5" />}
                          onClick={handleUploadStaffDoc}
                        >
                          {isHindi ? 'अपलोड करें' : 'Upload'}
                        </VFButton>
                      </div>
                    </div>
                  </VFCard>
                  )}

                  <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                    <VFTable className="text-xs border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                      <VFTableHead>
                        <VFTableRow>
                          <VFTableHeaderCell sticky={false}>{isHindi ? 'शीर्षक' : 'Title'}</VFTableHeaderCell>
                          <VFTableHeaderCell sticky={false}>{isHindi ? 'श्रेणी' : 'Category'}</VFTableHeaderCell>
                          <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'डाउनलोड' : 'Action'}</VFTableHeaderCell>
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {staffDocsLoading ? (
                          <VFLoadingTableRows rows={4} cols={3} />
                        ) : staffDocs.length === 0 ? (
                          <VFTableRow>
                            <VFTableCell colSpan={3} className="py-3.5 text-center text-xs text-muted-foreground">
                              {isHindi ? 'कोई दस्तावेज़ अपलोड नहीं है।' : 'No documents uploaded for this staff member.'}
                            </VFTableCell>
                          </VFTableRow>
                        ) : (
                          staffDocs.map((doc: any) => (
                            <VFTableRow key={doc.id}>
                              <VFTableCell className="font-semibold text-foreground">
                                <div className="flex items-center gap-1.5">
                                  <span>{doc.title || doc.original_name}</span>
                                  {doc.is_confidential && (
                                    <VFBadge variant="warning">{isHindi ? 'गोपनीय' : 'Confidential'}</VFBadge>
                                  )}
                                </div>
                              </VFTableCell>
                              <VFTableCell className="text-muted-foreground">{doc.document_category || doc.category}</VFTableCell>
                              <VFTableCell align="right">
                                <VFButton
                                  size="sm"
                                  variant="outline"
                                  leftIcon={<Download className="h-3 w-3" />}
                                  onClick={() => void handleDownloadDoc(doc)}
                                >
                                  {isHindi ? 'डाउनलोड' : 'Download'}
                                </VFButton>
                              </VFTableCell>
                            </VFTableRow>
                          ))
                        )}
                      </VFTableBody>
                    </VFTable>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'access' && (
            <TeacherAccessPanel teacherEmail={activeStaff.email} teacherName={activeStaff.name} />
          )}
        </div>
      </div>

      {/* Full Portrait Lightbox */}
      <VFDialog
        isOpen={isPhotoModalOpen}
        onClose={() => setIsPhotoModalOpen(false)}
        title={activeStaff.name}
        description={`${activeStaff.designation} · ${activeStaff.code}`}
        className="max-w-sm"
      >
        <div className="flex justify-center p-2">
          <VFPersonPhoto src={displayedPhoto} name={displayedName} size="xl" className="w-48 h-60" />
        </div>
      </VFDialog>

      {/* Exit Confirmation */}
      <VFConfirmDialog
        isOpen={confirmExitOpen}
        onClose={() => {
          if (!exitSubmitting) setConfirmExitOpen(false);
        }}
        title={isHindi ? 'स्टाफ़ सेवा निकास की पुष्टि करें?' : 'Confirm Staff Exit Record?'}
        description={
          isHindi
            ? `${activeStaff.name} (${activeStaff.code}) का सेवा निकास दर्ज होगा।`
            : `Record ${exitForm.exit_type} exit for ${activeStaff.name} (${activeStaff.code}).`
        }
        confirmLabel={isHindi ? 'निकास सहेजें' : 'Confirm Exit'}
        cancelLabel={isHindi ? 'रद्द करें' : 'Cancel'}
        variant="danger"
        isLoading={exitSubmitting}
        onConfirm={handleConfirmStaffExit}
      />

      <UnsavedChangesDialog guard={unsavedGuard} />
    </VFPageContainer>
  );
}
