import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS, getEffectiveRoles, ROLES } from '@vidyafloww/constants';
import {
  cn,
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFConfirmDialog,
  VFDrawer,
  VFInput,
  VFPageContainer,
  VFPageToolbar,
  VFPersonPhoto,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
  VFLoadingTableRows,
} from '@vidyafloww/ui';
import { escapeHtml } from '@vidyafloww/utils';
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  History,
  MessageSquare,
  Printer,
  RotateCcw,
  Upload,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import * as React from 'react';
import { printHtmlViaIframe } from '../components/profile/types';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { useTranslation } from '../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import {
  downloadStoredDocument,
  getStudentFieldValue,
  mapApiStudentToRecord,
  type ApiStudentRow,
  type StudentRecord,
} from '../lib/personProfiles';
import { useGlobalStore } from '../stores/globalStore';
import { showCompletionModal, showErrorModal, showRejectionModal } from '../lib/actionModal';
import { showToast } from '../layouts/ToastContainer';

interface StudentFeeInvoiceRow {
  id: string;
  invoice_number: string;
  fee_structure_name?: string | null;
  academic_session?: string;
  period_label?: string;
  due_date?: string;
  gross_fee_inr?: string | number;
  scholarship_relief_inr?: string | number;
  net_assessed_fee_inr?: string | number;
  late_fine_inr?: string | number;
  paid_amount_inr?: string | number;
  due_amount_inr?: string | number;
  status?: string;
}

interface ProfileInfoTileProps {
  label: string;
  value?: string | number | null;
  mono?: boolean;
  className?: string;
}

function InfoTile({ label, value, mono = false, className = '' }: ProfileInfoTileProps) {
  return (
    <div className={cn('px-3 py-2 rounded-[4px] border border-slate-300 bg-slate-50/90 space-y-0.5 min-w-0', className)}>
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">{label}</p>
      <p className={cn('text-xs font-bold text-slate-950 truncate', mono && 'font-mono')}>
        {value !== undefined && value !== null && String(value).trim() !== '' ? value : '—'}
      </p>
    </div>
  );
}

export const Route = createFileRoute('/students_/$studentId')({
  component: StudentProfilePage,
});

function StudentProfilePage() {
  const { studentId } = Route.useParams();
  const decodedParam = decodeURIComponent(studentId);
  const navigate = useNavigate();
  const { activeSession, addNotification, activeMembership, memberships, currentUser, activeBranchId } =
    useGlobalStore();
  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const activeRole = activeMembership?.user_type || currentUser?.user_type || ROLES.TEACHER;
  const hasAdminOrExec =
    effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
    effectiveRoles.includes(ROLES.PRINCIPAL) ||
    effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) ||
    activeRole === ROLES.SCHOOL_ADMIN ||
    activeRole === ROLES.PRINCIPAL ||
    activeRole === ROLES.SCHOOL_EXECUTIVE;
  const isTeacher =
    !hasAdminOrExec &&
    (effectiveRoles.includes(ROLES.TEACHER) || activeRole === ROLES.TEACHER);
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';

  const initialTabFromQuery = React.useMemo(() => {
    if (typeof window === 'undefined') return 'overview';
    const raw = new URLSearchParams(window.location.search).get('tab')?.toLowerCase() || '';
    if (!isTeacher && raw.startsWith('fee')) return 'fees';
    if (raw.startsWith('academic')) return 'academics';
    if (raw.startsWith('hist')) return 'history';
    if (raw.startsWith('doc')) return 'documents';
    if (raw.startsWith('guard')) return 'guardians';
    return 'overview';
  }, [isTeacher]);

  const [students, setStudents] = React.useState<StudentRecord[]>([]);
  const [directStudent, setDirectStudent] = React.useState<StudentRecord | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [activeTab, setActiveTab] = React.useState<
    'overview' | 'academics' | 'fees' | 'history' | 'documents' | 'guardians'
  >(initialTabFromQuery);

  const [isEditingStudent, setIsEditingStudent] = React.useState(false);
  const [studentFormData, setStudentFormData] = React.useState<StudentRecord | null>(null);
  const [studentEditSnapshot, setStudentEditSnapshot] = React.useState<string | null>(null);
  const [copiedText, setCopiedText] = React.useState<string | null>(null);
  const avatarFileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [historyEvents, setHistoryEvents] = React.useState<any[]>([]);
  const [historyEnrollments, setHistoryEnrollments] = React.useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = React.useState(false);
  const [remarkText, setRemarkText] = React.useState('');
  const [remarkType, setRemarkType] = React.useState<'REMARK' | 'DISCIPLINE_NOTE'>('REMARK');
  const [remarkSaving, setRemarkSaving] = React.useState(false);

  const [studentDocs, setStudentDocs] = React.useState<any[]>([]);
  const [docsLoading, setDocsLoading] = React.useState(false);
  const [docTitle, setDocTitle] = React.useState('');
  const [docCategory, setDocCategory] = React.useState('Identity KYC');
  const [docConfidential, setDocConfidential] = React.useState(false);
  const [docFile, setDocFile] = React.useState<File | null>(null);
  const [docUploading, setDocUploading] = React.useState(false);

  const [studentGuardians, setStudentGuardians] = React.useState<any[]>([]);
  const [guardiansLoading, setGuardiansLoading] = React.useState(false);
  const [guardianForm, setGuardianForm] = React.useState({
    id: '',
    full_name: '',
    relationship: 'father',
    phone: '',
    email: '',
    occupation: '',
    is_primary_contact: false,
    is_emergency_contact: true,
  });
  const [guardianSaving, setGuardianSaving] = React.useState(false);

  const [academicSessionsList, setAcademicSessionsList] = React.useState<any[]>([]);
  const [academicClassesList, setAcademicClassesList] = React.useState<any[]>([]);
  const [promoteForm, setPromoteForm] = React.useState({
    target_session_id: '',
    target_grade_class_id: '',
    target_section_id: '',
    new_roll_number: '',
    remarks: '',
  });
  const [showPromotePanel, setShowPromotePanel] = React.useState(false);
  const [lifecycleConfirm, setLifecycleConfirm] = React.useState<'withdraw' | 'readmit' | null>(null);
  const [lifecycleReason, setLifecycleReason] = React.useState('');
  const [lifecycleBusy, setLifecycleBusy] = React.useState(false);
  const [studentInvoices, setStudentInvoices] = React.useState<StudentFeeInvoiceRow[]>([]);
  const [invoicesLoading, setInvoicesLoading] = React.useState(false);
  const [invoicesError, setInvoicesError] = React.useState<string | null>(null);
  const [payInvoice, setPayInvoice] = React.useState<StudentFeeInvoiceRow | null>(null);
  const [payAmount, setPayAmount] = React.useState('');
  const [payMode, setPayMode] = React.useState('UPI / QR Code');
  const [payReceiptNo, setPayReceiptNo] = React.useState('');
  const [payRef, setPayRef] = React.useState('');
  const [payBank, setPayBank] = React.useState('');
  const [payBusy, setPayBusy] = React.useState(false);

  const loadStudentData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, detailRes] = await Promise.allSettled([
        apiClient.get(API_ENDPOINTS.STUDENTS.LIST, { params: { session: activeSession } }),
        decodedParam.includes('-')
          ? apiClient.get<{ data?: ApiStudentRow } | ApiStudentRow>(API_ENDPOINTS.STUDENTS.DETAIL(decodedParam))
          : Promise.resolve(null),
      ]);

      let mappedList: StudentRecord[] = [];
      if (listRes.status === 'fulfilled') {
        mappedList = extractApiList<ApiStudentRow>(listRes.value).map((r) =>
          mapApiStudentToRecord(r, activeSession),
        );
        setStudents(mappedList);
      }

      if (detailRes.status === 'fulfilled' && detailRes.value) {
        const raw = (detailRes.value.data as { data?: ApiStudentRow })?.data ?? (detailRes.value.data as ApiStudentRow);
        if (raw?.id) {
          setDirectStudent(mapApiStudentToRecord(raw, activeSession));
          return;
        }
      }

      const matched = mappedList.find(
        (s) =>
          String(s.id) === decodedParam ||
          s.admNo?.toLowerCase() === decodedParam.toLowerCase(),
      );
      setDirectStudent(matched ?? null);
    } finally {
      setLoading(false);
    }
  }, [activeSession, activeBranchId, activeMembership?.id, activeMembership?.school_id, decodedParam]);

  React.useEffect(() => {
    setIsEditingStudent(false);
    setStudentFormData(null);
    setStudentEditSnapshot(null);
    setShowPromotePanel(false);
    void loadStudentData();
  }, [loadStudentData]);

  const isPromoteDirty =
    showPromotePanel &&
    Boolean(
      promoteForm.target_session_id ||
        promoteForm.target_grade_class_id ||
        promoteForm.target_section_id ||
        promoteForm.new_roll_number.trim() ||
        promoteForm.remarks.trim(),
    );
  const isStudentEditDirty =
    isEditingStudent &&
    Boolean(studentFormData) &&
    studentEditSnapshot !== null &&
    JSON.stringify(studentFormData) !== studentEditSnapshot;
  const isStudentDirty = isStudentEditDirty || isPromoteDirty;

  const resetStudentDirtyState = React.useCallback(() => {
    setIsEditingStudent(false);
    setStudentFormData(null);
    setStudentEditSnapshot(null);
    setShowPromotePanel(false);
    setPromoteForm({
      target_session_id: '',
      target_grade_class_id: '',
      target_section_id: '',
      new_roll_number: '',
      remarks: '',
    });
  }, []);

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty: isStudentDirty,
    enabled: !lifecycleBusy,
    onDiscard: resetStudentDirtyState,
  });

  const currentIndex = React.useMemo(
    () =>
      students.findIndex(
        (s) =>
          String(s.id) === decodedParam ||
          s.admNo?.toLowerCase() === decodedParam.toLowerCase(),
      ),
    [students, decodedParam],
  );

  const activeStudent = (currentIndex >= 0 ? students[currentIndex] : directStudent) ?? null;
  const activeStudentUuid =
    activeStudent?.id && String(activeStudent.id).includes('-') ? String(activeStudent.id) : null;

  React.useEffect(() => {
    document.title = `${activeStudent?.name || (isHindi ? 'छात्र प्रोफ़ाइल' : 'Student Profile')} – AdarshFlow`;
  }, [activeStudent?.name, isHindi]);

  const goToIndex = React.useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= students.length) return;
      const target = students[idx];
      if (!target) return;
      navigate({
        to: '/students/$studentId',
        params: { studentId: encodeURIComponent(String(target.id || target.admNo)) },
      });
    },
    [navigate, students],
  );

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditingStudent || students.length <= 1 || currentIndex < 0) return;
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft' && currentIndex > 0) goToIndex(currentIndex - 1);
      if (e.key === 'ArrowRight' && currentIndex < students.length - 1) goToIndex(currentIndex + 1);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEditingStudent, students.length, currentIndex, goToIndex]);

  const loadStudentHistory = React.useCallback(async (id: string) => {
    setHistoryLoading(true);
    try {
      const res = await apiClient.get<{ events?: any[]; results?: any[]; enrollments?: any[] }>(
        `/students/${id}/history/`,
      );
      setHistoryEvents(res.data?.events ?? res.data?.results ?? []);
      setHistoryEnrollments(res.data?.enrollments ?? []);
    } catch {
      setHistoryEvents([]);
      setHistoryEnrollments([]);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const loadStudentDocuments = React.useCallback(async (id: string) => {
    setDocsLoading(true);
    try {
      const res = await apiClient.get(`/students/${id}/documents/`);
      setStudentDocs(extractApiList<any>(res));
    } catch {
      setStudentDocs([]);
    } finally {
      setDocsLoading(false);
    }
  }, []);

  const loadStudentGuardians = React.useCallback(async (id: string) => {
    setGuardiansLoading(true);
    try {
      const res = await apiClient.get(`/students/${id}/guardians/`);
      setStudentGuardians(extractApiList<any>(res));
    } catch {
      setStudentGuardians([]);
    } finally {
      setGuardiansLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!activeStudentUuid) return;
    if (activeTab === 'history') {
      void loadStudentHistory(activeStudentUuid);
      if (academicSessionsList.length === 0) {
        apiClient
          .get(API_ENDPOINTS.ACADEMICS.SESSIONS)
          .then((res) => setAcademicSessionsList(extractApiList<any>(res)))
          .catch(() => {
            showToast({
              type: 'error',
              title: isHindi ? 'शैक्षणिक सत्र लोड नहीं हुए' : 'Could Not Load Academic Sessions',
            });
          });
      }
      if (academicClassesList.length === 0) {
        apiClient
          .get(API_ENDPOINTS.ACADEMICS.CLASSES)
          .then((res) => setAcademicClassesList(extractApiList<any>(res)))
          .catch(() => {
            showToast({
              type: 'error',
              title: isHindi ? 'कक्षाएँ लोड नहीं हुईं' : 'Could Not Load Classes',
            });
          });
      }
    } else if (activeTab === 'documents') {
      void loadStudentDocuments(activeStudentUuid);
    } else if (activeTab === 'guardians') {
      void loadStudentGuardians(activeStudentUuid);
    }
  }, [
    activeStudentUuid,
    activeTab,
    loadStudentHistory,
    loadStudentDocuments,
    loadStudentGuardians,
    academicSessionsList.length,
    academicClassesList.length,
  ]);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          const resultStr = event.target.result as string;
          setStudentFormData((prev) =>
            prev
              ? { ...prev, avatarUrl: resultStr }
              : activeStudent
                ? { ...activeStudent, avatarUrl: resultStr }
                : null,
          );
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleStartEdit = () => {
    if (!activeStudent) return;
    const nextFormData: StudentRecord = {
      ...activeStudent,
      classSection: `${activeStudent.class || ''} (Sec ${activeStudent.section || 'A'})`,
    };
    setStudentFormData(nextFormData);
    setStudentEditSnapshot(JSON.stringify(nextFormData));
    setActiveTab('overview');
    setIsEditingStudent(true);
  };

  const handleSaveStudent = async () => {
    if (!studentFormData || !activeStudent) return;
    if (studentFormData.id && String(studentFormData.id).includes('-')) {
      try {
        const avatarUrlCandidate = studentFormData.avatarUrl?.trim() || '';
        const hasRemoteAvatar = /^https?:\/\//i.test(avatarUrlCandidate);
        await apiClient.patch(API_ENDPOINTS.STUDENTS.DETAIL(String(studentFormData.id)), {
          full_name: studentFormData.name,
          primary_guardian_name: studentFormData.guardian,
          mother_name: studentFormData.motherName,
          guardian_phone: studentFormData.phone,
          guardian_email: studentFormData.email,
          address: studentFormData.address,
          house_name: studentFormData.house,
          ...(hasRemoteAvatar ? { avatar_url: avatarUrlCandidate } : {}),
        });
        await loadStudentData();
        setIsEditingStudent(false);
        setStudentFormData(null);
        setStudentEditSnapshot(null);
        addNotification({
          title: isHindi ? 'प्रोफ़ाइल अपडेट हुई' : 'Student Profile Updated',
          description: isHindi
            ? `${studentFormData.name} का विवरण सहेजा गया।`
            : `Changes saved for ${studentFormData.name}.`,
          type: 'success',
        });
      } catch (err) {
        addNotification({
          title: isHindi ? 'सहेजने में विफल' : 'Save Failed',
          description: err instanceof Error ? err.message : 'Unable to save student changes.',
          type: 'error',
        });
      }
    }
  };

  const handleAddRemark = async () => {
    if (!activeStudentUuid || !remarkText.trim()) return;
    setRemarkSaving(true);
    try {
      await apiClient.post(`/students/${activeStudentUuid}/history/`, {
        event_type: remarkType,
        reason: remarkText.trim(),
      });
      setRemarkText('');
      await loadStudentHistory(activeStudentUuid);
      addNotification({
        title: isHindi ? 'टिप्पणी दर्ज हुई' : 'Timeline Entry Added',
        description: isHindi ? 'छात्र इतिहास में नई टिप्पणी सहेजी गई।' : 'Saved to student longitudinal timeline.',
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'त्रुटि' : 'Failed',
        description: err instanceof Error ? err.message : 'Unable to save timeline remark.',
        type: 'error',
      });
    } finally {
      setRemarkSaving(false);
    }
  };

  const handleUploadStudentDoc = async () => {
    if (!activeStudentUuid || !docFile) return;
    setDocUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', docFile);
      formData.append('title', docTitle.trim() || docFile.name);
      formData.append('document_category', docCategory);
      formData.append('is_confidential', String(docConfidential));
      await apiClient.post(`/students/${activeStudentUuid}/documents/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setDocFile(null);
      setDocTitle('');
      setDocConfidential(false);
      await loadStudentDocuments(activeStudentUuid);
      addNotification({
        title: isHindi ? 'दस्तावेज़ अपलोड हुआ' : 'Document Uploaded',
        description: isHindi ? 'छात्र दस्तावेज़ सुरक्षित रूप से सहेजा गया।' : 'Document saved to student dossier.',
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'अपलोड विफल' : 'Upload Failed',
        description: err instanceof Error ? err.message : 'Unable to upload document.',
        type: 'error',
      });
    } finally {
      setDocUploading(false);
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

  const handleSaveGuardian = async () => {
    if (!activeStudentUuid || !guardianForm.full_name.trim() || !guardianForm.phone.trim()) return;
    setGuardianSaving(true);
    try {
      const payload = {
        full_name: guardianForm.full_name.trim(),
        relationship: guardianForm.relationship,
        phone: guardianForm.phone.trim(),
        email: guardianForm.email.trim(),
        occupation: guardianForm.occupation.trim(),
        is_primary_contact: guardianForm.is_primary_contact,
        is_emergency_contact: guardianForm.is_emergency_contact,
      };
      if (guardianForm.id) {
        await apiClient.patch(`/students/${activeStudentUuid}/guardians/`, {
          guardian_id: guardianForm.id,
          ...payload,
        });
      } else {
        await apiClient.post(`/students/${activeStudentUuid}/guardians/`, payload);
      }
      setGuardianForm({
        id: '',
        full_name: '',
        relationship: 'father',
        phone: '',
        email: '',
        occupation: '',
        is_primary_contact: false,
        is_emergency_contact: true,
      });
      await Promise.all([loadStudentGuardians(activeStudentUuid), loadStudentData()]);
      addNotification({
        title: isHindi ? 'अभिभावक सहेजे गए' : 'Guardian Saved',
        description: isHindi ? 'अभिभावक संपर्क विवरण अपडेट हो गए।' : 'Guardian contact directory updated.',
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'त्रुटि' : 'Save Failed',
        description: err instanceof Error ? err.message : 'Unable to save guardian.',
        type: 'error',
      });
    } finally {
      setGuardianSaving(false);
    }
  };

  const handlePromoteStudent = async () => {
    if (!activeStudentUuid || !promoteForm.target_session_id || !promoteForm.target_grade_class_id) return;
    setLifecycleBusy(true);
    try {
      await apiClient.post(API_ENDPOINTS.STUDENTS.PROMOTE(activeStudentUuid), {
        target_session_id: promoteForm.target_session_id,
        target_grade_class_id: promoteForm.target_grade_class_id,
        target_section_id: promoteForm.target_section_id || null,
        new_roll_number: promoteForm.new_roll_number.trim(),
        remarks: promoteForm.remarks.trim(),
      });
      setShowPromotePanel(false);
      setPromoteForm({
        target_session_id: '',
        target_grade_class_id: '',
        target_section_id: '',
        new_roll_number: '',
        remarks: '',
      });
      await Promise.all([loadStudentData(), loadStudentHistory(activeStudentUuid)]);
      showCompletionModal({
        title: isHindi ? 'छात्र पदोन्नत हुआ' : 'Student Promoted',
        description: isHindi ? 'नए सत्र में नामांकन सफलतापूर्वक सहेजा गया।' : 'Promoted to the selected academic session.',
        details: [{ label: isHindi ? 'छात्र' : 'Student', value: activeStudent?.name || '—' }],
      });
    } catch (err) {
      showErrorModal({
        title: isHindi ? 'पदोन्नति विफल' : 'Promotion Failed',
        description: err instanceof Error ? err.message : 'Unable to promote student.',
      });
    } finally {
      setLifecycleBusy(false);
    }
  };

  const handleLifecycleConfirm = async () => {
    if (!activeStudentUuid || !lifecycleConfirm) return;
    const action = lifecycleConfirm;
    setLifecycleBusy(true);
    try {
      const endpoint =
        action === 'withdraw'
          ? API_ENDPOINTS.STUDENTS.WITHDRAW(activeStudentUuid)
          : API_ENDPOINTS.STUDENTS.READMIT(activeStudentUuid);
      await apiClient.post(endpoint, { reason: lifecycleReason.trim() });
      setLifecycleConfirm(null);
      setLifecycleReason('');
      await Promise.all([loadStudentData(), loadStudentHistory(activeStudentUuid)]);
      if (action === 'withdraw') {
        showRejectionModal({
          title: isHindi ? 'छात्र निकास दर्ज हुआ' : 'Student Withdrawn',
          description: isHindi ? 'छात्र को वापस लिया गया चिह्नित कर इतिहास में दर्ज किया गया।' : 'Student has been marked withdrawn and recorded in lifecycle history.',
          details: [{ label: isHindi ? 'छात्र' : 'Student', value: activeStudent?.name || '—' }],
        });
      } else {
        showCompletionModal({
          title: isHindi ? 'छात्र पुनः प्रवेशित' : 'Student Re-Admitted',
          description: isHindi ? 'छात्र को सक्रिय स्थिति में पुनः बहाल कर दिया गया है।' : 'Student has been restored to active enrollment.',
          details: [{ label: isHindi ? 'छात्र' : 'Student', value: activeStudent?.name || '—' }],
        });
      }
    } catch (err) {
      setLifecycleConfirm(null);
      showErrorModal({
        title: isHindi ? 'कार्रवाई विफल' : 'Action Failed',
        description: err instanceof Error ? err.message : 'Unable to update student lifecycle status.',
      });
    } finally {
      setLifecycleBusy(false);
    }
  };

  const activeAdmNo = activeStudent?.admNo?.trim() || '';
  const loadStudentInvoices = React.useCallback(async () => {
    if (isTeacher || !activeAdmNo) return;
    setInvoicesLoading(true);
    setInvoicesError(null);
    try {
      const res = await apiClient.get('/api/v1/finance/invoices/', {
        params: { admission_number: activeAdmNo },
      });
      setStudentInvoices(extractApiList<StudentFeeInvoiceRow>(res));
    } catch (err) {
      setStudentInvoices([]);
      setInvoicesError(
        err instanceof Error
          ? err.message
          : isHindi
          ? 'शुल्क चालान लोड नहीं हो सके।'
          : 'Could not load student fee invoices.',
      );
    } finally {
      setInvoicesLoading(false);
    }
  }, [activeAdmNo, isTeacher, isHindi]);

  React.useEffect(() => {
    void loadStudentInvoices();
  }, [loadStudentInvoices]);

  const openQuickPay = (inv: StudentFeeInvoiceRow) => {
    const due = Number(inv.due_amount_inr || 0);
    setPayInvoice(inv);
    setPayAmount(due > 0 ? due.toFixed(2) : '');
    setPayMode('UPI / QR Code');
    const stamp = new Date().toISOString().replace(/\D/g, '').slice(2, 12);
    setPayReceiptNo(`RCP-${stamp}`);
    setPayRef('');
    setPayBank('');
  };

  const handleQuickPaySubmit = async () => {
    if (!payInvoice) return;
    const amt = Number(payAmount);
    const maxDue = Number(payInvoice.due_amount_inr || 0);
    if (!Number.isFinite(amt) || amt <= 0 || amt > maxDue) {
      showErrorModal({
        title: isHindi ? 'अमान्य राशि' : 'Invalid Amount',
        description: isHindi
          ? `कृपया ₹0.01 और ₹${maxDue.toFixed(2)} के बीच राशि दर्ज करें।`
          : `Enter an amount between ₹0.01 and ₹${maxDue.toFixed(2)}.`,
      });
      return;
    }
    const rcp = payReceiptNo.trim();
    if (!rcp) {
      showErrorModal({
        title: isHindi ? 'रसीद क्र. आवश्यक' : 'Receipt Number Required',
        description: isHindi ? 'कृपया रसीद क्रमांक दर्ज करें।' : 'Please enter a receipt number.',
      });
      return;
    }
    setPayBusy(true);
    try {
      const refParts = [
        payInvoice.period_label || 'Fee Payment',
        payRef.trim() ? `Ref: ${payRef.trim()}` : '',
        payBank.trim() ? `Bank: ${payBank.trim()}` : '',
      ].filter(Boolean);
      await apiClient.post('/api/v1/finance/collect/', {
        invoice_id: payInvoice.id,
        receipt_number: rcp,
        amount_inr: amt.toFixed(2),
        payment_mode: payMode,
        period_label: refParts.join(' · '),
        idempotency_key: `payment:${payInvoice.id}:${rcp}`,
      });
      const paidInvNo = payInvoice.invoice_number;
      setPayInvoice(null);
      await loadStudentInvoices();
      showCompletionModal({
        title: isHindi ? 'शुल्क भुगतान दर्ज हुआ' : 'Fee Payment Recorded',
        description: isHindi
          ? `${activeStudent?.name || ''} के लिए ₹${amt.toLocaleString('en-IN')} का भुगतान दर्ज किया गया।`
          : `Recorded ₹${amt.toLocaleString('en-IN')} payment for ${activeStudent?.name || ''} (${paidInvNo}).`,
        details: [
          { label: isHindi ? 'रसीद क्र.' : 'Receipt #', value: rcp, mono: true },
          { label: isHindi ? 'माध्यम' : 'Mode', value: payMode },
        ],
      });
    } catch (err) {
      showErrorModal({
        title: isHindi ? 'भुगतान विफल' : 'Payment Failed',
        description: err instanceof Error ? err.message : 'Unable to record fee payment.',
      });
    } finally {
      setPayBusy(false);
    }
  };

  const feeSummary = React.useMemo(() => {
    let assessed = 0;
    let paid = 0;
    let due = 0;
    let relief = 0;
    let fines = 0;
    let hasOverdue = false;
    for (const inv of studentInvoices) {
      assessed += Number(inv.net_assessed_fee_inr || 0);
      paid += Number(inv.paid_amount_inr || 0);
      due += Number(inv.due_amount_inr || 0);
      relief += Number(inv.scholarship_relief_inr || 0);
      fines += Number(inv.late_fine_inr || 0);
      if (String(inv.status || '').toLowerCase() === 'overdue') hasOverdue = true;
    }
    const statusLabel =
      studentInvoices.length === 0
        ? activeStudent?.feeStatus || '—'
        : due <= 0
        ? 'Cleared'
        : hasOverdue
        ? 'Overdue'
        : 'Pending';
    return { assessed, paid, due, relief, fines, statusLabel };
  }, [studentInvoices, activeStudent?.feeStatus]);

  if (loading && !activeStudent) {
    return (
      <VFPageContainer className="overflow-hidden">
        <VFPageToolbar>
          <VFButton
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
            onClick={() => navigate({ to: '/students' })}
          >
            {isHindi ? 'छात्र सूची पर वापस' : 'Back to Students'}
          </VFButton>
        </VFPageToolbar>
        <div className="flex-1 flex items-center justify-center p-3">
          <div className="rounded-[4px] border border-border bg-white px-3 py-2.5 text-xs font-semibold text-muted-foreground">
            {isHindi ? 'छात्र प्रोफ़ाइल लोड हो रही है...' : 'Loading student profile...'}
          </div>
        </div>
      </VFPageContainer>
    );
  }

  if (!activeStudent) {
    return (
      <VFPageContainer className="overflow-hidden">
        <VFPageToolbar>
          <VFButton
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
            onClick={() => navigate({ to: '/students' })}
          >
            {isHindi ? 'छात्र सूची पर वापस' : 'Back to Students'}
          </VFButton>
        </VFPageToolbar>
        <div className="flex-1 flex items-center justify-center p-3">
          <div className="max-w-md w-full rounded-[4px] border border-border bg-white p-3.5 text-center space-y-2 shadow-sm">
            <h2 className="text-base font-bold text-foreground">
              {isHindi ? 'छात्र रिकॉर्ड नहीं मिला' : 'Student Record Not Found'}
            </h2>
            <p className="text-xs text-muted-foreground">
              {isHindi
                ? `सत्र ${activeSession} में यह छात्र प्रोफ़ाइल उपलब्ध नहीं है।`
                : `No enrolled student matched this profile ID in session ${activeSession}.`}
            </p>
            <VFButton size="sm" onClick={() => navigate({ to: '/students' })}>
              {isHindi ? 'छात्र सूची खोलें' : 'Go to Student Roster'}
            </VFButton>
          </div>
        </div>
      </VFPageContainer>
    );
  }

  const displayedPhoto =
    isEditingStudent && studentFormData?.avatarUrl ? studentFormData.avatarUrl : activeStudent.avatarUrl;

  const testRows: Array<{ subject: string; max: number; score: number; grade: string }> = Array.isArray(
    activeStudent.recentTestScores,
  )
    ? activeStudent.recentTestScores.map((ts, i) => {
        const max = Number(ts.max) || 100;
        const score = Number(ts.score) || 0;
        const pctVal = max > 0 ? Math.round((score / max) * 100) : 0;
        const grade = pctVal >= 91 ? 'A1' : pctVal >= 81 ? 'A2' : pctVal >= 71 ? 'B1' : pctVal >= 61 ? 'B2' : 'C1';
        return { subject: ts.subject || `Subject ${i + 1}`, max, score, grade: ts.grade || grade };
      })
    : [];
  const totalObtained = testRows.reduce((s, r) => s + r.score, 0);
  const totalMax = testRows.reduce((s, r) => s + r.max, 0);
  const aggPct = totalMax > 0 ? `${((totalObtained / totalMax) * 100).toFixed(1)}%` : '—';

  const tabItems = [
    { id: 'overview', label: isHindi ? 'प्रोफ़ाइल' : 'Profile', icon: <UserCheck className="h-3.5 w-3.5" /> },
    { id: 'academics', label: isHindi ? 'अकादमिक' : 'Academics', icon: <BarChart3 className="h-3.5 w-3.5" /> },
    ...(!isTeacher ? [{ id: 'fees', label: isHindi ? 'शुल्क' : 'Fees', icon: <CreditCard className="h-3.5 w-3.5" /> }] : []),
    { id: 'history', label: isHindi ? 'इतिहास' : 'History', icon: <History className="h-3.5 w-3.5" /> },
    { id: 'documents', label: isHindi ? 'दस्तावेज़' : 'Documents', icon: <FileText className="h-3.5 w-3.5" /> },
    { id: 'guardians', label: isHindi ? 'अभिभावक' : 'Guardians', icon: <Users className="h-3.5 w-3.5" /> },
  ];

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Single Unified Toolbar: Back + Pills Tabs + Stepper & Actions */}
      <VFPageToolbar className="flex-wrap gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <VFButton
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
            onClick={() => navigate({ to: '/students' })}
          >
            {isHindi ? 'छात्र सूची' : 'Students'}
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
          {students.length > 1 && currentIndex >= 0 && !isEditingStudent && (
            <div className="flex items-center gap-0.5 bg-slate-100 h-7 px-1 rounded-[4px] border border-slate-400">
              <button
                type="button"
                onClick={() => goToIndex(currentIndex - 1)}
                disabled={currentIndex <= 0}
                className="h-5 w-5 flex items-center justify-center rounded-[3px] text-slate-800 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                title={isHindi ? 'पिछला छात्र (←)' : 'Previous Student (←)'}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-[11px] font-mono font-bold px-1.5 text-slate-900 select-none">
                {currentIndex + 1} / {students.length}
              </span>
              <button
                type="button"
                onClick={() => goToIndex(currentIndex + 1)}
                disabled={currentIndex >= students.length - 1}
                className="h-5 w-5 flex items-center justify-center rounded-[3px] text-slate-800 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                title={isHindi ? 'अगला छात्र (→)' : 'Next Student (→)'}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {isEditingStudent ? (
            <>
              <VFButton
                variant="outline"
                size="sm"
                onClick={() =>
                  unsavedGuard.confirmAction(() => {
                    setIsEditingStudent(false);
                    setStudentFormData(null);
                    setStudentEditSnapshot(null);
                  })
                }
              >
                {t('action.cancel')}
              </VFButton>
              <VFButton size="sm" leftIcon={<Check className="h-3.5 w-3.5" />} onClick={handleSaveStudent}>
                {t('action.saveChanges')}
              </VFButton>
            </>
          ) : (
            !isTeacher && (
              <div className="flex items-center gap-1.5">
                {activeAdmNo && (
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                    leftIcon={<CreditCard className="h-3.5 w-3.5" />}
                    onClick={() => {
                      const unpaid = studentInvoices.find((inv) => Number(inv.due_amount_inr || 0) > 0);
                      if (unpaid) {
                        setActiveTab('fees');
                        openQuickPay(unpaid);
                      } else {
                        void navigate({
                          to: '/finance' as never,
                          search: { view: 'collection', adm: activeAdmNo } as never,
                        });
                      }
                    }}
                  >
                    {isHindi
                      ? feeSummary.due > 0
                        ? `फीस जमा करें (₹${feeSummary.due.toLocaleString('en-IN')})`
                        : 'फीस जमा करें'
                      : feeSummary.due > 0
                        ? `Pay Fee (₹${feeSummary.due.toLocaleString('en-IN')})`
                        : 'Pay Fee'}
                  </VFButton>
                )}
                <VFButton size="sm" leftIcon={<Edit3 className="h-3.5 w-3.5" />} onClick={handleStartEdit}>
                  {isHindi ? 'संपादित करें' : 'Edit Profile'}
                </VFButton>
              </div>
            )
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
                onClick={() => isEditingStudent && avatarFileInputRef.current?.click()}
                className={cn(isEditingStudent && 'cursor-pointer')}
              >
                <VFPersonPhoto
                  src={displayedPhoto}
                  name={activeStudent.name}
                  size="xl"
                />
              </div>
              {isEditingStudent && (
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
                {activeStudent.name}
              </h1>
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                <VFBadge
                  variant={
                    String(activeStudent.status).toLowerCase() === 'withdrawn'
                      ? 'danger'
                      : String(activeStudent.status).toLowerCase() === 'active'
                      ? 'success'
                      : 'outline'
                  }
                >
                  {activeStudent.status
                    ? String(activeStudent.status).charAt(0).toUpperCase() + String(activeStudent.status).slice(1)
                    : '—'}
                </VFBadge>
                <button
                  type="button"
                  onClick={() => handleCopy(activeStudent.admNo, 'admNo')}
                  className="inline-flex items-center gap-1 h-5 font-mono text-[11px] font-bold text-slate-900 bg-slate-100 border border-slate-400 px-1.5 rounded-[4px] hover:bg-slate-200 cursor-pointer"
                  title="Copy Admission Number"
                >
                  <span>{activeStudent.admNo}</span>
                  {copiedText === 'admNo' ? (
                    <Check className="h-3 w-3 text-emerald-700" />
                  ) : (
                    <Copy className="h-3 w-3 text-slate-600" />
                  )}
                </button>
              </div>
            </div>

            {!isEditingStudent && activeStudent.phone && String(activeStudent.phone).replace(/[^0-9]/g, '').length > 0 && (
              <div className="flex items-center gap-1.5 w-full">
                <button
                  type="button"
                  onClick={() => window.open(`https://wa.me/${String(activeStudent.phone).replace(/[^0-9]/g, '')}`, '_blank', 'noopener,noreferrer')}
                  className="flex-1 h-7 px-2 rounded-[4px] bg-emerald-700 hover:bg-emerald-800 border border-emerald-900 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <MessageSquare className="h-3 w-3" />
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(activeStudent.phone, 'phone')}
                  className="h-7 w-7 rounded-[4px] bg-slate-100 hover:bg-slate-200 border border-slate-400 text-slate-900 inline-flex items-center justify-center cursor-pointer shrink-0"
                  title="Copy Phone"
                >
                  {copiedText === 'phone' ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            )}
          </div>

          {/* Core Identity Summary Facts (Single source of truth — not duplicated on right) */}
          <div className="border-t border-slate-300 pt-2 divide-y divide-slate-200 text-xs">
            {[
              { label: isHindi ? 'कक्षा / सेक्शन' : 'Class / Sec', value: `${activeStudent.class} · ${activeStudent.section || 'A'}` },
              { label: isHindi ? 'रोल नं.' : 'Roll No.', value: activeStudent.roll, mono: true },
              { label: isHindi ? 'सदन' : 'House', value: activeStudent.house },
              { label: isHindi ? 'जन्म तिथि' : 'DOB', value: activeStudent.dob, mono: true },
              { label: isHindi ? 'रक्त समूह' : 'Blood Group', value: activeStudent.bloodGroup, mono: true },
              { label: isHindi ? 'सत्र' : 'Session', value: activeSession, mono: true },
            ].map((row) => (
              <div key={row.label} className="py-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-600">{row.label}</span>
                <span className={cn('text-xs font-bold text-slate-950 truncate', row.mono && 'font-mono')}>
                  {row.value || '—'}
                </span>
              </div>
            ))}
          </div>

          {/* Bottom Quick KPI Strip (live low-attendance risk flag + clickable Fees jump) */}
          <div className={cn('grid gap-1.5 pt-2 border-t border-slate-300', isTeacher ? 'grid-cols-1' : 'grid-cols-2')}>
            {(() => {
              const rawPct = parseFloat(String(activeStudent.attendance || '').replace(/[^0-9.]/g, ''));
              const isLowAttendance = Number.isFinite(rawPct) && rawPct > 0 && rawPct < 75;
              return (
                <div
                  className={cn(
                    'p-2 rounded-[4px] border',
                    isLowAttendance
                      ? 'border-amber-400 bg-amber-50'
                      : 'border-emerald-400 bg-emerald-50',
                  )}
                >
                  <p className={cn('text-[10px] font-bold uppercase', isLowAttendance ? 'text-amber-900' : 'text-emerald-900')}>
                    {isHindi ? 'उपस्थिति' : isLowAttendance ? 'Attendance · Risk' : 'Attendance'}
                  </p>
                  <p className={cn('text-sm font-black font-mono leading-tight mt-0.5', isLowAttendance ? 'text-amber-900' : 'text-emerald-800')}>
                    {activeStudent.attendance || '—'}
                  </p>
                </div>
              );
            })()}
            {!isTeacher && (
              <button
                type="button"
                onClick={() => setActiveTab('fees')}
                title={isHindi ? 'शुल्क टैब खोलें' : 'Open Fees tab'}
                className={cn(
                  'p-2 rounded-[4px] border text-left cursor-pointer transition-colors hover:brightness-95',
                  feeSummary.statusLabel === 'Cleared' || feeSummary.statusLabel === 'Paid'
                    ? 'border-emerald-400 bg-emerald-50'
                    : feeSummary.statusLabel === 'Overdue'
                    ? 'border-red-400 bg-red-50'
                    : 'border-amber-400 bg-amber-50',
                )}
              >
                <p
                  className={cn(
                    'text-[10px] font-bold uppercase',
                    feeSummary.statusLabel === 'Cleared' || feeSummary.statusLabel === 'Paid'
                      ? 'text-emerald-900'
                      : feeSummary.statusLabel === 'Overdue'
                      ? 'text-red-900'
                      : 'text-amber-900',
                  )}
                >
                  {isHindi ? 'शुल्क' : 'Fee Status'}
                </p>
                <p
                  className={cn(
                    'text-sm font-black font-mono leading-tight mt-0.5 truncate',
                    feeSummary.statusLabel === 'Cleared' || feeSummary.statusLabel === 'Paid'
                      ? 'text-emerald-800'
                      : feeSummary.statusLabel === 'Overdue'
                      ? 'text-red-800'
                      : 'text-amber-900',
                  )}
                >
                  {feeSummary.statusLabel}
                </p>
              </button>
            )}
          </div>
        </VFCard>

        {/* Right Tabbed Detail Workspace (cards sit cleanly on the white base) */}
        <div className="flex-1 min-w-0 min-h-0 overflow-y-auto no-scrollbar space-y-2.5 pr-0.5">
          {activeTab === 'overview' && (
            isEditingStudent && studentFormData ? (
              <div className="space-y-2.5">
                <VFCard title={isHindi ? 'मूल पहचान विवरण' : 'Core Identity'}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {[
                      { key: 'name', label: isHindi ? 'छात्र का नाम' : 'Full Name', span: 'sm:col-span-2 lg:col-span-2' },
                      { key: 'admNo', label: isHindi ? 'प्रवेश क्र.' : 'Admission No.', mono: true, ro: true },
                      { key: 'classSection', label: isHindi ? 'कक्षा / सेक्शन' : 'Class / Section', ro: true },
                      { key: 'roll', label: isHindi ? 'रोल नं.' : 'Roll No.', mono: true },
                      { key: 'dob', label: isHindi ? 'जन्म तिथि' : 'DOB', mono: true },
                      { key: 'bloodGroup', label: isHindi ? 'रक्त समूह' : 'Blood Group', mono: true },
                      { key: 'house', label: isHindi ? 'सदन' : 'House' },
                    ].map((f) => (
                      <div key={f.key} className={f.span || ''}>
                        <VFInput
                          label={f.label}
                          readOnly={Boolean(f.ro)}
                          value={f.ro ? getStudentFieldValue(activeStudent, f.key) : String(studentFormData[f.key] ?? '')}
                          onChange={(e) =>
                            !f.ro && setStudentFormData({ ...studentFormData, [f.key]: e.target.value })
                          }
                          className={cn('text-xs', f.ro ? 'bg-slate-100' : 'bg-white font-semibold', f.mono && 'font-mono')}
                        />
                      </div>
                    ))}
                  </div>
                </VFCard>

                <VFCard title={isHindi ? 'परिवार, संपर्क एवं परिसर' : 'Family, Contact & Campus'}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    <VFInput
                      label={isHindi ? 'अभिभावक का नाम' : 'Guardian Name'}
                      value={studentFormData.guardian ?? ''}
                      onChange={(e) => setStudentFormData({ ...studentFormData, guardian: e.target.value })}
                      className="text-xs bg-white font-semibold"
                    />
                    <VFInput
                      label={isHindi ? 'माता का नाम' : 'Mother Name'}
                      value={studentFormData.motherName ?? ''}
                      onChange={(e) => setStudentFormData({ ...studentFormData, motherName: e.target.value })}
                      className="text-xs bg-white font-semibold"
                    />
                    <VFInput
                      label={isHindi ? 'फ़ोन' : 'Phone'}
                      value={studentFormData.phone ?? ''}
                      onChange={(e) => setStudentFormData({ ...studentFormData, phone: e.target.value })}
                      className="text-xs font-mono bg-white font-bold"
                    />
                    <VFInput
                      label={isHindi ? 'ईमेल' : 'Email'}
                      value={studentFormData.email ?? ''}
                      onChange={(e) => setStudentFormData({ ...studentFormData, email: e.target.value })}
                      className="text-xs font-mono bg-white"
                    />
                    <VFInput
                      label={isHindi ? 'कक्षा शिक्षक' : 'Class Teacher'}
                      value={studentFormData.classTeacher ?? ''}
                      onChange={(e) => setStudentFormData({ ...studentFormData, classTeacher: e.target.value })}
                      className="text-xs bg-white"
                    />
                    <VFInput
                      label={isHindi ? 'परिवहन' : 'Transport'}
                      value={studentFormData.transport ?? ''}
                      onChange={(e) => setStudentFormData({ ...studentFormData, transport: e.target.value })}
                      className="text-xs bg-white"
                    />
                    <VFInput
                      label={isHindi ? 'चिकित्सा नोट' : 'Medical Note'}
                      value={studentFormData.medical ?? ''}
                      onChange={(e) => setStudentFormData({ ...studentFormData, medical: e.target.value })}
                      className="text-xs bg-white"
                    />
                    <div className="sm:col-span-2">
                      <VFInput
                        label={isHindi ? 'पता' : 'Residential Address'}
                        value={studentFormData.address ?? ''}
                        onChange={(e) => setStudentFormData({ ...studentFormData, address: e.target.value })}
                        className="text-xs bg-white"
                      />
                    </div>
                  </div>
                </VFCard>
              </div>
            ) : (
              <div className="space-y-2.5">
                <VFCard title={isHindi ? 'परिवार एवं संपर्क विवरण' : 'Family & Contact Details'}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    <InfoTile label={isHindi ? 'अभिभावक' : 'Primary Guardian'} value={activeStudent.guardian} />
                    <InfoTile label={isHindi ? 'माता का नाम' : 'Mother Name'} value={activeStudent.motherName} />
                    <InfoTile label={isHindi ? 'फ़ोन' : 'Phone'} value={activeStudent.phone} mono />
                    <InfoTile label={isHindi ? 'ईमेल' : 'Email'} value={activeStudent.email} mono />
                    <InfoTile label={isHindi ? 'पता' : 'Residential Address'} value={activeStudent.address} className="sm:col-span-2" />
                  </div>
                </VFCard>

                <VFCard title={isHindi ? 'विद्यालय एवं परिवहन विवरण' : 'School & Campus Details'}>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <InfoTile label={isHindi ? 'कक्षा शिक्षक' : 'Class Teacher'} value={activeStudent.classTeacher} />
                    <InfoTile label={isHindi ? 'परिवहन' : 'Transport Route'} value={activeStudent.transport} />
                    <InfoTile label={isHindi ? 'चिकित्सा नोट' : 'Medical Remarks'} value={activeStudent.medical} />
                  </div>
                </VFCard>
              </div>
            )
          )}

          {activeTab === 'academics' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <VFStatCard title={isHindi ? 'प्राप्तांक' : 'Aggregate Score'} value={aggPct} accentColor="blue" icon={<BarChart3 />} />
                <VFStatCard title={isHindi ? 'रैंक' : 'Class Rank'} value={activeStudent.rank || '—'} accentColor="primary" icon={<UserCheck />} />
                <VFStatCard title={isHindi ? 'उपस्थिति' : 'Attendance'} value={activeStudent.attendance || '—'} accentColor="emerald" icon={<History />} />
              </div>

              <VFCard
                title={isHindi ? 'विषयवार परिणाम' : 'Subject-wise Assessment Marks'}
                bodyClassName="p-0"
                actions={
                  <VFButton
                    size="sm"
                    variant="outline"
                    leftIcon={<Printer className="h-3.5 w-3.5" />}
                    onClick={() => {
                      const rowsHtml = testRows
                        .map(
                          (r) =>
                            `<tr><td style="padding:6px;border:1px solid #ddd">${escapeHtml(r.subject)}</td><td style="padding:6px;border:1px solid #ddd;text-align:center">${r.score} / ${r.max}</td><td style="padding:6px;border:1px solid #ddd;text-align:right">${escapeHtml(r.grade)}</td></tr>`,
                        )
                        .join('');
                      printHtmlViaIframe(
                        `<div style="font-family:'Anek Devanagari',system-ui,sans-serif;padding:24px"><h2>${escapeHtml(activeStudent.name)} (${escapeHtml(activeStudent.admNo)})</h2><p>Session: ${escapeHtml(activeSession)} · Aggregate: ${escapeHtml(aggPct)}</p><table style="width:100%;border-collapse:collapse;margin-top:12px"><thead><tr><th style="padding:6px;border:1px solid #ddd;text-align:left">Subject</th><th style="padding:6px;border:1px solid #ddd">Marks</th><th style="padding:6px;border:1px solid #ddd;text-align:right">Grade</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`,
                        `Academic Report - ${activeStudent.name}`,
                      );
                    }}
                  >
                    {isHindi ? 'प्रिंट करें' : 'Print Report'}
                  </VFButton>
                }
              >
                <VFTable className="text-xs border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell sticky={false}>{isHindi ? 'विषय' : 'Subject'}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky={false} align="center">{isHindi ? 'अंक' : 'Marks'}</VFTableHeaderCell>
                      <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'ग्रेड' : 'Grade'}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {testRows.length === 0 ? (
                      <VFTableRow>
                        <VFTableCell colSpan={3} className="py-4 text-center text-xs text-muted-foreground">
                          {isHindi ? 'इस सत्र के लिए अभी कोई अंक दर्ज नहीं हैं।' : `No marks recorded for ${activeSession} yet.`}
                        </VFTableCell>
                      </VFTableRow>
                    ) : (
                      testRows.map((row, idx) => (
                        <VFTableRow key={idx}>
                          <VFTableCell className="font-semibold text-foreground">{row.subject}</VFTableCell>
                          <VFTableCell align="center" className="font-mono font-bold text-foreground">
                            {row.score} / {row.max}
                          </VFTableCell>
                          <VFTableCell align="right">
                            <VFBadge variant="success">{row.grade}</VFBadge>
                          </VFTableCell>
                        </VFTableRow>
                      ))
                    )}
                  </VFTableBody>
                </VFTable>
              </VFCard>
            </div>
          )}

          {!isTeacher && activeTab === 'fees' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <VFStatCard
                  title={isHindi ? 'कुल शुल्क' : 'Total Assessed'}
                  value={`₹${feeSummary.assessed.toLocaleString('en-IN')}`}
                  accentColor="blue"
                  icon={<CreditCard />}
                />
                <VFStatCard
                  title={isHindi ? 'जमा' : 'Collected / Paid'}
                  value={`₹${feeSummary.paid.toLocaleString('en-IN')}`}
                  accentColor="emerald"
                  icon={<Check />}
                />
                <VFStatCard
                  title={isHindi ? 'बकाया' : 'Balance Due'}
                  value={`₹${feeSummary.due.toLocaleString('en-IN')}`}
                  accentColor={feeSummary.due > 0 ? 'rose' : 'emerald'}
                  icon={<CreditCard />}
                />
              </div>

              <VFCard
                title={isHindi ? 'शुल्क चालान विवरण' : 'Live Fee Invoices'}
                bodyClassName="p-0"
                actions={
                  <div className="flex items-center gap-1.5">
                    {(() => {
                      const unpaid = studentInvoices.find((inv) => Number(inv.due_amount_inr || 0) > 0);
                      return unpaid ? (
                        <VFButton
                          size="sm"
                          variant="success"
                          leftIcon={<CreditCard className="h-3.5 w-3.5" />}
                          onClick={() => openQuickPay(unpaid)}
                        >
                          {isHindi ? 'सीधे फीस भरें' : 'Pay Fee Now'}
                        </VFButton>
                      ) : null;
                    })()}
                    <Link
                      to="/finance"
                      search={{ view: 'collection', ...(activeAdmNo ? { adm: activeAdmNo } : {}) } as never}
                    >
                      <VFButton size="sm" variant="outline" rightIcon={<ExternalLink className="h-3.5 w-3.5" />}>
                        {isHindi ? 'फ़ीस काउंटर खोलें' : 'Open Fee Counter'}
                      </VFButton>
                    </Link>
                  </div>
                }
              >
                {invoicesError ? (
                  <div role="alert" className="p-4 text-xs text-rose-700 font-semibold">
                    {invoicesError}
                  </div>
                ) : (
                  <VFTable containerClassName="border-0 rounded-none">
                    <VFTableHead>
                      <VFTableRow>
                        <VFTableHeaderCell sticky={false}>{isHindi ? 'चालान क्र.' : 'Invoice #'}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false}>{isHindi ? 'अवधि' : 'Period'}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false}>{isHindi ? 'देय तिथि' : 'Due Date'}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'कुल' : 'Assessed'}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'जमा' : 'Paid'}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'बकाया' : 'Due'}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false} align="center">{isHindi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'भुगतान' : 'Action'}</VFTableHeaderCell>
                      </VFTableRow>
                    </VFTableHead>
                    <VFTableBody>
                      {invoicesLoading ? (
                        <VFLoadingTableRows rows={3} cols={8} />
                      ) : studentInvoices.length === 0 ? (
                        <VFTableRow>
                          <VFTableCell colSpan={8} className="py-4 text-center text-xs text-muted-foreground">
                            {isHindi
                              ? 'इस छात्र के लिए कोई शुल्क चालान नहीं मिला।'
                              : 'No fee invoices recorded for this student yet.'}
                          </VFTableCell>
                        </VFTableRow>
                      ) : (
                        studentInvoices.map((inv) => {
                          const dueAmt = Number(inv.due_amount_inr || 0);
                          const st = String(inv.status || '').toLowerCase();
                          return (
                            <VFTableRow key={inv.id}>
                              <VFTableCell className="font-mono font-bold text-primary">
                                {inv.invoice_number}
                              </VFTableCell>
                              <VFTableCell>{inv.period_label || inv.fee_structure_name || '—'}</VFTableCell>
                              <VFTableCell className="font-mono">{inv.due_date || '—'}</VFTableCell>
                              <VFTableCell align="right" className="font-mono font-semibold">
                                ₹{Number(inv.net_assessed_fee_inr || 0).toLocaleString('en-IN')}
                              </VFTableCell>
                              <VFTableCell align="right" className="font-mono text-emerald-700 font-semibold">
                                ₹{Number(inv.paid_amount_inr || 0).toLocaleString('en-IN')}
                              </VFTableCell>
                              <VFTableCell align="right" className={cn('font-mono font-bold', dueAmt > 0 ? 'text-rose-700' : 'text-emerald-700')}>
                                ₹{dueAmt.toLocaleString('en-IN')}
                              </VFTableCell>
                              <VFTableCell align="center">
                                <VFBadge variant={st === 'paid' || st === 'cleared' ? 'success' : st === 'partial' ? 'warning' : 'danger'}>
                                  {inv.status || 'Pending'}
                                </VFBadge>
                              </VFTableCell>
                              <VFTableCell align="right">
                                {dueAmt > 0 ? (
                                  <VFButton
                                    size="sm"
                                    variant="success"
                                    className="h-7 px-2.5 text-xs"
                                    leftIcon={<CreditCard className="h-3 w-3" />}
                                    onClick={() => openQuickPay(inv)}
                                  >
                                    {isHindi ? 'जमा करें' : 'Pay'}
                                  </VFButton>
                                ) : (
                                  <span className="text-[11px] font-semibold text-emerald-700">
                                    {isHindi ? 'पूर्ण' : 'Paid'}
                                  </span>
                                )}
                              </VFTableCell>
                            </VFTableRow>
                          );
                        })
                      )}
                    </VFTableBody>
                  </VFTable>
                )}
              </VFCard>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-2.5">
              {!activeStudentUuid ? (
                <div className="p-3 rounded-[4px] border border-border bg-white text-xs text-muted-foreground">
                  {isHindi
                    ? 'यह छात्र रिकॉर्ड ऑफ़लाइन सैंपल है; बैकएंड इतिहास उपलब्ध नहीं है।'
                    : 'Select a synced student record to view and manage longitudinal history.'}
                </div>
              ) : (
                <>
                  {!isTeacher && (
                    <VFCard
                      title={isHindi ? 'जीवनचक्र कार्रवाइयाँ' : 'Lifecycle Actions'}
                      actions={
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <VFButton
                            size="sm"
                            variant="outline"
                            leftIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
                            onClick={() => {
                              if (showPromotePanel) {
                                unsavedGuard.confirmAction(() => {
                                  setShowPromotePanel(false);
                                  setPromoteForm({
                                    target_session_id: '',
                                    target_grade_class_id: '',
                                    target_section_id: '',
                                    new_roll_number: '',
                                    remarks: '',
                                  });
                                });
                              } else {
                                setShowPromotePanel(true);
                              }
                            }}
                          >
                            {isHindi ? 'पदोन्नत करें' : 'Promote Session'}
                          </VFButton>
                          {String(activeStudent.status).toLowerCase() !== 'withdrawn' ? (
                            <VFButton
                              size="sm"
                              variant="danger"
                              leftIcon={<UserX className="h-3.5 w-3.5" />}
                              onClick={() => {
                                setLifecycleReason('');
                                setLifecycleConfirm('withdraw');
                              }}
                            >
                              {isHindi ? 'निकास दर्ज करें' : 'Withdraw'}
                            </VFButton>
                          ) : (
                            <VFButton
                              size="sm"
                              variant="success"
                              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                              onClick={() => {
                                setLifecycleReason('');
                                setLifecycleConfirm('readmit');
                              }}
                            >
                              {isHindi ? 'पुनः प्रवेश' : 'Re-Admit'}
                            </VFButton>
                          )}
                        </div>
                      }
                    >
                      {showPromotePanel ? (
                        <div className="space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                            <VFSelect
                              size="sm"
                              label={isHindi ? 'लक्ष्य सत्र *' : 'Target Session *'}
                              value={promoteForm.target_session_id}
                              onChange={(e) => setPromoteForm((p) => ({ ...p, target_session_id: String(e.target.value) }))}
                              options={[
                                { value: '', label: isHindi ? 'सत्र चुनें' : 'Select session' },
                                ...academicSessionsList.map((s: any) => ({ value: s.id, label: s.name })),
                              ]}
                            />
                            <VFSelect
                              size="sm"
                              label={isHindi ? 'लक्ष्य कक्षा *' : 'Target Class *'}
                              value={promoteForm.target_grade_class_id}
                              onChange={(e) =>
                                setPromoteForm((p) => ({
                                  ...p,
                                  target_grade_class_id: String(e.target.value),
                                  target_section_id: '',
                                }))
                              }
                              options={[
                                { value: '', label: isHindi ? 'कक्षा चुनें' : 'Select class' },
                                ...academicClassesList.map((c: any) => ({ value: c.id, label: c.name })),
                              ]}
                            />
                            <VFSelect
                              size="sm"
                              label={isHindi ? 'अनुभाग' : 'Section'}
                              value={promoteForm.target_section_id}
                              onChange={(e) => setPromoteForm((p) => ({ ...p, target_section_id: String(e.target.value) }))}
                              options={[
                                { value: '', label: isHindi ? 'वैकल्पिक' : 'Optional' },
                                ...(
                                  academicClassesList.find((c: any) => c.id === promoteForm.target_grade_class_id)?.sections ?? []
                                ).map((sec: any) => ({ value: sec.id, label: sec.name })),
                              ]}
                            />
                            <VFInput
                              label={isHindi ? 'नया रोल नंबर' : 'New Roll No.'}
                              value={promoteForm.new_roll_number}
                              onChange={(e) => setPromoteForm((p) => ({ ...p, new_roll_number: e.target.value }))}
                              placeholder="101"
                              className="text-xs"
                            />
                          </div>
                          <VFInput
                            label={isHindi ? 'टिप्पणी' : 'Promotion Remarks'}
                            value={promoteForm.remarks}
                            onChange={(e) => setPromoteForm((p) => ({ ...p, remarks: e.target.value }))}
                            placeholder={isHindi ? 'वार्षिक पदोन्नति...' : 'Annual academic promotion'}
                            className="text-xs"
                          />
                          <div className="flex justify-end gap-1.5">
                            <VFButton
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                unsavedGuard.confirmAction(() => {
                                  setShowPromotePanel(false);
                                  setPromoteForm({
                                    target_session_id: '',
                                    target_grade_class_id: '',
                                    target_section_id: '',
                                    new_roll_number: '',
                                    remarks: '',
                                  });
                                })
                              }
                            >
                              {isHindi ? 'रद्द करें' : 'Cancel'}
                            </VFButton>
                            <VFButton
                              size="sm"
                              isLoading={lifecycleBusy}
                              disabled={!promoteForm.target_session_id || !promoteForm.target_grade_class_id}
                              onClick={handlePromoteStudent}
                            >
                              {isHindi ? 'पदोन्नति सहेजें' : 'Confirm Promote'}
                            </VFButton>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          {isHindi
                            ? 'छात्र पदोन्नति या निकास/पुनः प्रवेश कार्रवाइयाँ यहाँ से प्रबंधित करें।'
                            : 'Manage session promotions, withdrawals, or re-admissions directly in the longitudinal student record.'}
                        </p>
                      )}
                    </VFCard>
                  )}

                  {!isTeacher && (
                    <VFCard title={isHindi ? 'नई टिप्पणी / अनुशासन नोट जोड़ें' : 'Add Remark / Discipline Note'}>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <VFSelect
                          size="sm"
                          value={remarkType}
                          onChange={(e) => setRemarkType(String(e.target.value) as 'REMARK' | 'DISCIPLINE_NOTE')}
                          options={[
                            { value: 'REMARK', label: isHindi ? 'सामान्य टिप्पणी' : 'General Remark' },
                            { value: 'DISCIPLINE_NOTE', label: isHindi ? 'अनुशासन नोट' : 'Discipline Note' },
                          ]}
                        />
                        <div className="sm:col-span-2 flex gap-2">
                          <VFInput
                            value={remarkText}
                            onChange={(e) => setRemarkText(e.target.value)}
                            placeholder={isHindi ? 'टिप्पणी दर्ज करें...' : 'Enter longitudinal remark...'}
                            className="text-xs"
                          />
                          <VFButton size="sm" isLoading={remarkSaving} disabled={!remarkText.trim()} onClick={handleAddRemark}>
                            {isHindi ? 'जोड़ें' : 'Add'}
                          </VFButton>
                        </div>
                      </div>
                    </VFCard>
                  )}

                  {historyEnrollments.length > 0 && (
                    <VFCard title={isHindi ? 'सत्रवार नामांकन इतिहास' : 'Session Enrollment History'} bodyClassName="p-0">
                      <VFTable className="text-xs border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                        <VFTableHead>
                          <VFTableRow>
                            <VFTableHeaderCell sticky={false}>{isHindi ? 'सत्र' : 'Session'}</VFTableHeaderCell>
                            <VFTableHeaderCell sticky={false}>{isHindi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                            <VFTableHeaderCell sticky={false}>{isHindi ? 'रोल' : 'Roll'}</VFTableHeaderCell>
                            <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                          </VFTableRow>
                        </VFTableHead>
                        <VFTableBody>
                          {historyEnrollments.map((enr: any) => (
                            <VFTableRow key={enr.id}>
                              <VFTableCell className="font-mono font-semibold">{enr.session_name || '—'}</VFTableCell>
                              <VFTableCell>{`${enr.class_name || ''}${enr.section_name ? `-${enr.section_name}` : ''}`}</VFTableCell>
                              <VFTableCell className="font-mono">{enr.roll_number || '—'}</VFTableCell>
                              <VFTableCell align="right">
                                <VFBadge variant={enr.enrollment_status === 'ACTIVE' ? 'success' : 'outline'}>
                                  {enr.enrollment_status}
                                </VFBadge>
                              </VFTableCell>
                            </VFTableRow>
                          ))}
                        </VFTableBody>
                      </VFTable>
                    </VFCard>
                  )}

                  <VFCard title={isHindi ? 'दीर्घकालिक टाइमलाइन' : 'Longitudinal Timeline'} bodyClassName="p-0">
                    <VFTable className="text-xs border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                      <VFTableHead>
                        <VFTableRow>
                          <VFTableHeaderCell sticky={false}>{isHindi ? 'घटना' : 'Event'}</VFTableHeaderCell>
                          <VFTableHeaderCell sticky={false}>{isHindi ? 'विवरण' : 'Details'}</VFTableHeaderCell>
                          <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'तिथि' : 'Date'}</VFTableHeaderCell>
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {historyLoading ? (
                          <VFLoadingTableRows rows={4} cols={3} />
                        ) : historyEvents.length === 0 ? (
                          <VFTableRow>
                            <VFTableCell colSpan={3} className="py-3.5 text-center text-xs text-muted-foreground">
                              {isHindi ? 'अभी कोई इतिहास प्रविष्टि नहीं है।' : 'No timeline events recorded yet.'}
                            </VFTableCell>
                          </VFTableRow>
                        ) : (
                          historyEvents.map((ev: any) => (
                            <VFTableRow key={ev.id}>
                              <VFTableCell>
                                <VFBadge variant="outline">{ev.event_type}</VFBadge>
                              </VFTableCell>
                              <VFTableCell className="text-foreground">
                                <div>{ev.reason || '—'}</div>
                                {(ev.from_class_label || ev.to_class_label) && (
                                  <div className="text-[10px] text-muted-foreground font-mono">
                                    {ev.from_class_label ? `${ev.from_class_label} → ` : ''}
                                    {ev.to_class_label}
                                  </div>
                                )}
                              </VFTableCell>
                              <VFTableCell align="right" className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                                {ev.created_at ? new Date(ev.created_at).toLocaleDateString() : '—'}
                              </VFTableCell>
                            </VFTableRow>
                          ))
                        )}
                      </VFTableBody>
                    </VFTable>
                  </VFCard>
                </>
              )}
            </div>
          )}

          {activeTab === 'documents' && (
            <div className="space-y-2.5">
              {!activeStudentUuid ? (
                <div className="p-3 rounded-[4px] border border-border bg-white text-xs text-muted-foreground">
                  {isHindi
                    ? 'दस्तावेज़ प्रबंधित करने के लिए सिंक किया गया छात्र चुनें।'
                    : 'Select a synced student record to view and upload scoped documents.'}
                </div>
              ) : (
                <>
                  {!isTeacher && (
                    <VFCard title={isHindi ? 'दस्तावेज़ अपलोड करें' : 'Upload Student Document'}>
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <VFInput
                            label={isHindi ? 'दस्तावेज़ शीर्षक' : 'Document Title'}
                            value={docTitle}
                            onChange={(e) => setDocTitle(e.target.value)}
                            placeholder={isHindi ? 'जैसे: जन्म प्रमाण पत्र' : 'e.g. Birth Certificate'}
                            className="text-xs"
                          />
                          <VFSelect
                            size="sm"
                            label={isHindi ? 'श्रेणी' : 'Category'}
                            value={docCategory}
                            onChange={(e) => setDocCategory(String(e.target.value))}
                            options={[
                              { value: 'Identity KYC', label: isHindi ? 'पहचान KYC' : 'Identity KYC' },
                              { value: 'Transfer Certificate', label: isHindi ? 'स्थानांतरण प्रमाण पत्र' : 'Transfer Certificate' },
                              { value: 'Marksheet', label: isHindi ? 'अंकतालिका' : 'Marksheet' },
                              { value: 'Medical', label: isHindi ? 'चिकित्सा' : 'Medical' },
                              { value: 'Other', label: isHindi ? 'अन्य' : 'Other' },
                            ]}
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <VFInput
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg,.webp"
                              onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                              className="text-xs py-1 max-w-[230px]"
                            />
                            <VFCheckbox
                              label={isHindi ? 'गोपनीय दस्तावेज़' : 'Confidential'}
                              checked={docConfidential}
                              onChange={(e) => setDocConfidential(e.target.checked)}
                            />
                          </div>
                          <VFButton
                            size="sm"
                            isLoading={docUploading}
                            disabled={!docFile}
                            leftIcon={<Upload className="h-3.5 w-3.5" />}
                            onClick={handleUploadStudentDoc}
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
                        {docsLoading ? (
                          <VFLoadingTableRows rows={4} cols={3} />
                        ) : studentDocs.length === 0 ? (
                          <VFTableRow>
                            <VFTableCell colSpan={3} className="py-3.5 text-center text-xs text-muted-foreground">
                              {isHindi ? 'कोई दस्तावेज़ अपलोड नहीं है।' : 'No documents uploaded for this student.'}
                            </VFTableCell>
                          </VFTableRow>
                        ) : (
                          studentDocs.map((doc: any) => (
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

          {activeTab === 'guardians' && (
            <div className="space-y-2.5">
              {!activeStudentUuid ? (
                <div className="p-3 rounded-[4px] border border-border bg-white text-xs text-muted-foreground">
                  {isHindi
                    ? 'अभिभावक निर्देशिका देखने के लिए सिंक किया गया छात्र चुनें।'
                    : 'Select a synced student record to view and manage guardians.'}
                </div>
              ) : (
                <>
                  <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                    <VFTable className="text-xs border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                      <VFTableHead>
                        <VFTableRow>
                          <VFTableHeaderCell sticky={false}>{isHindi ? 'नाम' : 'Name'}</VFTableHeaderCell>
                          <VFTableHeaderCell sticky={false}>{isHindi ? 'संबंध' : 'Relation'}</VFTableHeaderCell>
                          <VFTableHeaderCell sticky={false}>{isHindi ? 'फ़ोन' : 'Phone'}</VFTableHeaderCell>
                          <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'कार्य' : 'Action'}</VFTableHeaderCell>
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {guardiansLoading ? (
                          <VFLoadingTableRows rows={3} cols={4} />
                        ) : studentGuardians.length === 0 ? (
                          <VFTableRow>
                            <VFTableCell colSpan={4} className="py-3.5 text-center text-xs text-muted-foreground">
                              {isHindi ? 'कोई अभिभावक लिंक नहीं है।' : 'No linked guardians found.'}
                            </VFTableCell>
                          </VFTableRow>
                        ) : (
                          studentGuardians.map((g: any) => (
                            <VFTableRow key={g.id}>
                              <VFTableCell className="font-semibold text-foreground">
                                <div className="flex items-center gap-1.5">
                                  <span>{g.full_name}</span>
                                  {g.is_primary_contact && (
                                    <VFBadge variant="success">{isHindi ? 'प्राथमिक' : 'Primary'}</VFBadge>
                                  )}
                                </div>
                              </VFTableCell>
                              <VFTableCell className="capitalize">{g.link_relationship || g.relationship}</VFTableCell>
                              <VFTableCell className="font-mono">{g.phone}</VFTableCell>
                              <VFTableCell align="right">
                                {!isTeacher && (
                                  <VFButton
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      setGuardianForm({
                                        id: g.id,
                                        full_name: g.full_name || '',
                                        relationship: g.link_relationship || g.relationship || 'father',
                                        phone: g.phone || '',
                                        email: g.email || '',
                                        occupation: g.occupation || '',
                                        is_primary_contact: Boolean(g.is_primary_contact),
                                        is_emergency_contact: Boolean(g.is_emergency_contact),
                                      })
                                    }
                                  >
                                    {isHindi ? 'संपादित' : 'Edit'}
                                  </VFButton>
                                )}
                              </VFTableCell>
                            </VFTableRow>
                          ))
                        )}
                      </VFTableBody>
                    </VFTable>
                  </div>

                  {!isTeacher && (
                    <VFCard
                      title={
                        guardianForm.id
                          ? isHindi
                            ? 'अभिभावक अपडेट करें'
                            : 'Edit Guardian Contact'
                          : isHindi
                            ? 'नया अभिभावक जोड़ें'
                            : 'Add Guardian Contact'
                      }
                      actions={
                        guardianForm.id ? (
                          <button
                            type="button"
                            className="text-[11px] font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                            onClick={() =>
                              setGuardianForm({
                                id: '',
                                full_name: '',
                                relationship: 'father',
                                phone: '',
                                email: '',
                                occupation: '',
                                is_primary_contact: false,
                                is_emergency_contact: true,
                              })
                            }
                          >
                            {isHindi ? 'नया जोड़ें' : 'Clear'}
                          </button>
                        ) : undefined
                      }
                    >
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          <VFInput
                            label={isHindi ? 'पूरा नाम *' : 'Full Name *'}
                            value={guardianForm.full_name}
                            onChange={(e) => setGuardianForm((g) => ({ ...g, full_name: e.target.value }))}
                            className="text-xs"
                          />
                          <VFSelect
                            size="sm"
                            label={isHindi ? 'संबंध' : 'Relationship'}
                            value={guardianForm.relationship}
                            onChange={(e) => setGuardianForm((g) => ({ ...g, relationship: String(e.target.value) }))}
                            options={[
                              { value: 'father', label: isHindi ? 'पिता' : 'Father' },
                              { value: 'mother', label: isHindi ? 'माता' : 'Mother' },
                              { value: 'guardian', label: isHindi ? 'अभिभावक' : 'Guardian' },
                            ]}
                          />
                          <VFInput
                            label={isHindi ? 'फ़ोन *' : 'Phone *'}
                            value={guardianForm.phone}
                            onChange={(e) => setGuardianForm((g) => ({ ...g, phone: e.target.value }))}
                            className="text-xs font-mono"
                          />
                          <VFInput
                            label={isHindi ? 'ईमेल' : 'Email'}
                            type="email"
                            value={guardianForm.email}
                            onChange={(e) => setGuardianForm((g) => ({ ...g, email: e.target.value }))}
                            className="text-xs"
                          />
                          <VFInput
                            label={isHindi ? 'व्यवसाय' : 'Occupation'}
                            value={guardianForm.occupation}
                            onChange={(e) => setGuardianForm((g) => ({ ...g, occupation: e.target.value }))}
                            className="text-xs"
                          />
                          <div className="flex items-center gap-4 pt-4">
                            <VFCheckbox
                              label={isHindi ? 'प्राथमिक संपर्क' : 'Primary Contact'}
                              checked={guardianForm.is_primary_contact}
                              onChange={(e) => setGuardianForm((g) => ({ ...g, is_primary_contact: e.target.checked }))}
                            />
                            <VFCheckbox
                              label={isHindi ? 'आपातकालीन' : 'Emergency'}
                              checked={guardianForm.is_emergency_contact}
                              onChange={(e) => setGuardianForm((g) => ({ ...g, is_emergency_contact: e.target.checked }))}
                            />
                          </div>
                        </div>
                        <div className="flex justify-end">
                          <VFButton
                            size="sm"
                            isLoading={guardianSaving}
                            disabled={!guardianForm.full_name.trim() || !guardianForm.phone.trim()}
                            onClick={handleSaveGuardian}
                          >
                            {guardianForm.id
                              ? isHindi
                                ? 'अभिभावक अपडेट करें'
                                : 'Update Guardian'
                              : isHindi
                                ? 'अभिभावक जोड़ें'
                                : 'Add Guardian'}
                          </VFButton>
                        </div>
                      </div>
                    </VFCard>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <VFConfirmDialog
        isOpen={Boolean(lifecycleConfirm)}
        onClose={() => {
          if (!lifecycleBusy) setLifecycleConfirm(null);
        }}
        title={
          lifecycleConfirm === 'withdraw'
            ? isHindi
              ? 'छात्र निकास की पुष्टि करें?'
              : 'Withdraw Student?'
            : isHindi
              ? 'छात्र पुनः प्रवेश की पुष्टि करें?'
              : 'Re-Admit Student?'
        }
        description={
          lifecycleConfirm === 'withdraw'
            ? isHindi
              ? `${activeStudent.name} को निष्क्रिय/निकास स्थिति में चिह्नित किया जाएगा।`
              : `Mark ${activeStudent.name} as withdrawn in longitudinal lifecycle history.`
            : isHindi
              ? `${activeStudent.name} को पुनः सक्रिय स्थिति में बहाल किया जाएगा।`
              : `Restore ${activeStudent.name} to active enrolled status.`
        }
        confirmLabel={
          lifecycleConfirm === 'withdraw'
            ? isHindi
              ? 'निकास दर्ज करें'
              : 'Confirm Withdraw'
            : isHindi
              ? 'पुनः प्रवेश करें'
              : 'Confirm Re-Admit'
        }
        cancelLabel={isHindi ? 'रद्द करें' : 'Cancel'}
        variant={lifecycleConfirm === 'withdraw' ? 'danger' : 'primary'}
        isLoading={lifecycleBusy}
        onConfirm={handleLifecycleConfirm}
      />

      {/* Direct Fee Collection Drawer from Student Profile */}
      <VFDrawer
        isOpen={Boolean(payInvoice)}
        onClose={() => !payBusy && setPayInvoice(null)}
        title={isHindi ? 'सीधे शुल्क भुगतान दर्ज करें' : 'Collect Fee Payment'}
        description={
          payInvoice
            ? `${activeStudent?.name || ''} · ${payInvoice.invoice_number} (${payInvoice.period_label || 'Fee'})`
            : undefined
        }
        className="max-w-md"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton size="sm" variant="outline" disabled={payBusy} onClick={() => setPayInvoice(null)}>
              {isHindi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            <VFButton
              size="sm"
              variant="success"
              isLoading={payBusy}
              leftIcon={<CreditCard className="h-3.5 w-3.5" />}
              onClick={() => void handleQuickPaySubmit()}
            >
              {isHindi ? 'भुगतान दर्ज करें' : 'Record Payment'}
            </VFButton>
          </div>
        }
      >
        {payInvoice && (
          <div className="space-y-3 p-1">
            <div className="rounded-[5px] border border-slate-200 bg-slate-50 p-3 grid grid-cols-3 gap-2 text-center text-xs">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-500">{isHindi ? 'कुल' : 'Assessed'}</div>
                <div className="font-mono font-bold text-slate-900">
                  ₹{Number(payInvoice.net_assessed_fee_inr || 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-500">{isHindi ? 'जमा' : 'Paid'}</div>
                <div className="font-mono font-bold text-emerald-700">
                  ₹{Number(payInvoice.paid_amount_inr || 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-500">{isHindi ? 'बकाया' : 'Due'}</div>
                <div className="font-mono font-black text-rose-700">
                  ₹{Number(payInvoice.due_amount_inr || 0).toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <VFInput
                label={isHindi ? 'राशि (₹)' : 'Amount (₹)'}
                type="number"
                step="0.01"
                min="0.01"
                max={payInvoice.due_amount_inr}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
              />
              <VFInput
                label={isHindi ? 'रसीद क्र.' : 'Receipt Number'}
                value={payReceiptNo}
                onChange={(e) => setPayReceiptNo(e.target.value)}
              />
            </div>

            <VFSelect
              label={isHindi ? 'भुगतान माध्यम' : 'Payment Mode'}
              value={payMode}
              onChange={(e) => setPayMode(String(e.target.value))}
              options={[
                { label: 'UPI / QR Code', value: 'UPI / QR Code' },
                { label: 'Cash', value: 'Cash' },
                { label: 'Cheque', value: 'Cheque' },
                { label: 'RTGS / NEFT / Bank Transfer', value: 'RTGS / NEFT' },
                { label: 'Card / POS', value: 'Card / POS' },
              ]}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <VFInput
                label={isHindi ? 'UTR / चेक क्र. (वैकल्पिक)' : 'Ref / Cheque # (Optional)'}
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="UTR / Cheque No."
              />
              <VFInput
                label={isHindi ? 'बैंक नाम (वैकल्पिक)' : 'Bank Name (Optional)'}
                value={payBank}
                onChange={(e) => setPayBank(e.target.value)}
                placeholder="e.g. SBI, HDFC"
              />
            </div>
          </div>
        )}
      </VFDrawer>

      <UnsavedChangesDialog guard={unsavedGuard} />
    </VFPageContainer>
  );
}
