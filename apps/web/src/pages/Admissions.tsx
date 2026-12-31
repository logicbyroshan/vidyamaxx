import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCheckbox,
  VFConfirmDialog,
  VFDatePicker,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFTabs,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  LayoutGrid,
  LayoutTemplate,
  List,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { showToast } from '../layouts/ToastContainer';
import { useGlobalStore } from '../stores/globalStore';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { useSchoolModuleSettings } from '../lib/schoolModules';
import { hasTeacherTask, useTeacherTasks } from '../hooks/useTeacherTasks';
import { useTranslation } from '../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import {
  ADMISSION_CATEGORIES,
  CBSE_ADMISSION_REFERENCE_URL,
  type AdmissionCategoryId,
  type AdmissionFieldConfig,
  isDocumentCountersignApplicable,
  resolveDocumentRequirement,
  useAdmissionsDocumentsConfig,
  useAdmissionsFormConfig,
  useAdmissionsFormDesign,
} from '../lib/admissionsFormConfig';
import { AdmissionsFieldConfigBody } from '../components/admissions/AdmissionsFieldConfigDrawer';
import { useNavigate } from '@tanstack/react-router';
import {
  AdmissionsOverviewView,
  AdmissionsReportsView,
} from '../components/admissions/AdmissionsSubViews';
import {
  AdmissionFormDesigner,
  buildAdmissionFormPrintHtml,
} from '../components/admissions/AdmissionFormDesigner';
import { printHtmlViaIframe } from '../components/profile/types';

type TranslateFn = (en: string, hi: string) => string;

function formatApiError(error: unknown, t: TranslateFn, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 403) {
      return t(
        'You do not have permission to perform this action.',
        'आपको यह कार्य करने की अनुमति नहीं है।',
      );
    }
    const fieldMessages = error.errors
      ? Object.entries(error.errors)
          .flatMap(([key, val]) => {
            const msgs = Array.isArray(val) ? val : [String(val)];
            return msgs
              .filter(Boolean)
              .map((m) => (key === 'non_field_errors' ? m : `${key}: ${m}`));
          })
          .join(' · ')
      : '';
    const base =
      error.message && error.message !== 'An API error occurred.' ? error.message : '';
    if (base && fieldMessages) return `${base} (${fieldMessages})`;
    if (fieldMessages) return fieldMessages;
    if (base) return base;
  } else if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

type Candidate = {
  id: string;
  candidate_name: string;
  applied_grade_label: string;
  applied_class: string | null;
  application_number?: string;
  admission_number?: string;
  enrolled_student?: string | null;
  enquiry_number?: string;
  guardian_name?: string;
  primary_guardian_name?: string;
  primary_guardian_relation?: string;
  phone?: string;
  guardian_phone?: string;
  email?: string;
  guardian_email?: string;
  guardian_occupation?: string;
  blood_group?: string;
  category_quota?: string;
  previous_school_name?: string;
  previous_score_pct?: string | number | null;
  merit_score?: string | number | null;
  city?: string;
  address?: string;
  source?: string;
  stage?: string;
  status?: string;
  date_of_birth?: string;
  gender?: string;
  decision_remarks?: string;
  follow_up_notes?: string;
  next_follow_up_date?: string;
  created_at?: string;
};

type ApplicantDocumentRow = {
  id: string;
  application_id: string;
  document_type: string;
  verification_status: string;
  remarks?: string;
  created_at?: string;
  stored_file?: {
    id: string;
    original_name: string;
    title: string;
    content_type?: string;
    size_bytes?: number;
    download?: { url?: string } | null;
  } | null;
};

type BoundedListResult<T> = { items: T[]; count: number };

function extractBoundedList<T>(response: { data?: unknown }): BoundedListResult<T> {
  const items = extractApiList<T>(response as never);
  const raw = response?.data as { count?: unknown } | undefined;
  const count = typeof raw?.count === 'number' && Number.isFinite(raw.count) ? raw.count : items.length;
  return { items, count };
}

function formatShortDate(raw?: string): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

type Grade = { id: string; name: string; sections: { id: string; name: string }[] };
type PipelineColumn = 'pending' | 'approved' | 'enrolled';
type EnquiryStage = 'OPEN' | 'FOLLOW_UP' | 'VISIT_SCHEDULED' | 'CONVERTED' | 'CLOSED';
type DrawerMode = 'create' | 'config' | 'detail' | 'enquiry-detail' | 'share' | null;

const ENQUIRY_FUNNEL_STEPS: Array<{
  key: 'OPEN' | 'FOLLOW_UP' | 'VISIT_SCHEDULED' | 'CONVERTED';
  step: number;
  labelEn: string;
  labelHi: string;
  variant: 'warning' | 'info' | 'primary' | 'success';
}> = [
  { key: 'OPEN', step: 1, labelEn: '1. New Enquiry', labelHi: '1. नई पूछताछ', variant: 'warning' },
  { key: 'FOLLOW_UP', step: 2, labelEn: '2. Follow-Up', labelHi: '2. फ़ॉलो-अप', variant: 'info' },
  { key: 'VISIT_SCHEDULED', step: 3, labelEn: '3. Visit & Counselling', labelHi: '3. विज़िट व काउंसलिंग', variant: 'primary' },
  { key: 'CONVERTED', step: 4, labelEn: '4. Converted', labelHi: '4. प्रवेश में बदला', variant: 'success' },
];

const ENQUIRY_STATUS_META: Record<
  EnquiryStage,
  { labelEn: string; labelHi: string; variant: 'warning' | 'info' | 'primary' | 'success' | 'outline' }
> = {
  OPEN: { labelEn: 'New Enquiry', labelHi: 'नई पूछताछ', variant: 'warning' },
  FOLLOW_UP: { labelEn: 'Follow-Up', labelHi: 'फ़ॉलो-अप', variant: 'info' },
  VISIT_SCHEDULED: { labelEn: 'Visit & Counselling', labelHi: 'विज़िट व काउंसलिंग', variant: 'primary' },
  CONVERTED: { labelEn: 'Converted', labelHi: 'प्रवेश में बदला', variant: 'success' },
  CLOSED: { labelEn: 'Closed', labelHi: 'बंद', variant: 'outline' },
};

function normalizeEnquiryStatus(status?: string): EnquiryStage {
  const upper = (status || 'OPEN').toUpperCase();
  if (upper === 'FOLLOW_UP' || upper === 'VISIT_SCHEDULED' || upper === 'CONVERTED' || upper === 'CLOSED') {
    return upper;
  }
  return 'OPEN';
}

const STAGE_BADGE_MAP: Record<
  string,
  { labelEn: string; labelHi: string; variant: 'warning' | 'primary' | 'success' | 'danger' | 'outline' }
> = {
  pending: { labelEn: 'Pending', labelHi: 'लंबित', variant: 'warning' },
  under_review: { labelEn: 'Under Review', labelHi: 'समीक्षाधीन', variant: 'warning' },
  interview_scheduled: { labelEn: 'Interview', labelHi: 'साक्षात्कार', variant: 'primary' },
  waitlisted: { labelEn: 'Waitlisted', labelHi: 'प्रतीक्षा सूची', variant: 'outline' },
  approved: { labelEn: 'Approved', labelHi: 'स्वीकृत', variant: 'primary' },
  enrolled: { labelEn: 'Enrolled', labelHi: 'नामांकित', variant: 'success' },
  rejected: { labelEn: 'Rejected', labelHi: 'अस्वीकृत', variant: 'danger' },
};

function toPipelineColumn(stage?: string): PipelineColumn | 'rejected' {
  if (stage === 'approved') return 'approved';
  if (stage === 'enrolled') return 'enrolled';
  if (stage === 'rejected') return 'rejected';
  return 'pending';
}

export type AdmissionsViewMode = 'overview' | 'applications' | 'enquiries' | 'apply' | 'configure' | 'designer' | 'reports';

export default function Admissions({ mode = 'applications' }: { mode?: AdmissionsViewMode } = {}) {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  return membership?.school_id ? (
    <AdmissionsWorkspace
      key={[membership.id, branch, mode].join('/')}
      schoolId={membership.school_id}
      scope={[membership.id, membership.school_id, branch]}
      mode={mode}
    />
  ) : null;
}

function AdmissionsWorkspace({
  schoolId,
  scope,
  mode,
}: {
  schoolId: string;
  scope: (string | null)[];
  mode: AdmissionsViewMode;
}) {
  const navigate = useNavigate();
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();
  const sessions = useGlobalStore((s) => s.academicSessionRecords);
  const activeSession = useGlobalStore((s) => s.activeSession) || '2026-27';
  const activeMembership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const authStatus = useGlobalStore((s) => s.authStatus);
  const profileSchoolName = useGlobalStore((s) => s.schoolProfile?.name);
  const schoolName = activeMembership?.school_name || profileSchoolName || 'AdarshFlow School';
  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const isDemo = effectiveRoles.includes(ROLES.DEMO);
  const isTeacherTaskOnly =
    effectiveRoles.includes(ROLES.TEACHER) &&
    !effectiveRoles.some(
      (r) =>
        r === ROLES.PRINCIPAL ||
        r === ROLES.SCHOOL_EXECUTIVE ||
        r === ROLES.SCHOOL_ADMIN ||
        r === ROLES.DEMO ||
        r === ROLES.PLATFORM_ADMIN ||
        r === ROLES.PLATFORM_EXECUTIVE,
    );
  const teacherTasksState = useTeacherTasks();
  const canTaskEnquiriesView =
    !isTeacherTaskOnly || hasTeacherTask(teacherTasksState.tasks, 'admissions.enquiries', 'view');
  const canTaskEnquiriesCreate =
    !isTeacherTaskOnly || hasTeacherTask(teacherTasksState.tasks, 'admissions.enquiries', 'create');
  const canTaskEnquiriesEdit =
    !isTeacherTaskOnly || hasTeacherTask(teacherTasksState.tasks, 'admissions.enquiries', 'edit');
  const teacherTasksPending = isTeacherTaskOnly && teacherTasksState.isLoading;
  const teacherTasksDenied =
    isTeacherTaskOnly && !teacherTasksState.isLoading && !canTaskEnquiriesView;
  const allowFullAdmissions = !isTeacherTaskOnly;

  const moduleSettingsQuery = useSchoolModuleSettings(schoolId);
  const disabledModules = isDemo ? [] : (moduleSettingsQuery.data?.disabled ?? []);
  const moduleSettingsReady =
    isDemo || authStatus !== 'authenticated' || schoolId === 'platform' || !moduleSettingsQuery.isPending;
  const admissionsEnabled =
    moduleSettingsReady && allowFullAdmissions && !disabledModules.includes('admissions');
  const enquiriesEnabled =
    moduleSettingsReady &&
    !disabledModules.includes('enquiries') &&
    (!isTeacherTaskOnly || (!teacherTasksState.isLoading && canTaskEnquiriesView));
  const academicsEnabled =
    moduleSettingsReady && allowFullAdmissions && !disabledModules.includes('academics');

  const handleConfigPersistError = (err: unknown) => {
    showToast({
      type: 'error',
      title: t('Could not save configuration', 'सेटिंग्स सेव नहीं हो सकीं'),
      description: formatApiError(
        err,
        t,
        t('Saved locally only. Check connection and try again.', 'केवल लोकल में सहेजा गया। कृपया पुनः प्रयास करें।'),
      ),
    });
  };

  const [formConfig, setFormConfig, resetFormConfig] = useAdmissionsFormConfig(
    schoolId,
    admissionsEnabled,
    handleConfigPersistError,
  );
  const [docConfig, setDocConfig, resetDocConfig] = useAdmissionsDocumentsConfig(
    schoolId,
    admissionsEnabled,
    handleConfigPersistError,
  );
  const [formDesign, setFormDesign, resetFormDesign] = useAdmissionsFormDesign(
    schoolId,
    admissionsEnabled,
    handleConfigPersistError,
  );

  const activeMode: AdmissionsViewMode = isTeacherTaskOnly ? 'enquiries' : mode;
  const tab: 'applications' | 'enquiries' = activeMode === 'enquiries' ? 'enquiries' : 'applications';
  const [viewMode, setViewMode] = useState<'pipeline' | 'designer' | 'apply'>(
    isTeacherTaskOnly
      ? 'pipeline'
      : activeMode === 'designer'
        ? 'designer'
        : activeMode === 'apply'
          ? 'apply'
          : 'pipeline',
  );
  const [applyStep, setApplyStep] = useState<number>(0);
  useEffect(() => {
    setViewMode(
      isTeacherTaskOnly
        ? 'pipeline'
        : activeMode === 'designer'
          ? 'designer'
          : activeMode === 'apply'
            ? 'apply'
            : 'pipeline',
    );
    if (!isTeacherTaskOnly && activeMode === 'apply') setApplyStep(0);
  }, [activeMode, isTeacherTaskOnly]);
  const [appStageFilter, setAppStageFilter] = useState<'all' | PipelineColumn>('all');
  const [draggedEnquiryId, setDraggedEnquiryId] = useState<string | null>(null);
  const [dragOverEnquiryStage, setDragOverEnquiryStage] = useState<EnquiryStage | null>(null);
  const [enquiryViewMode, setEnquiryViewMode] = useState<'funnel' | 'list'>('funnel');
  const [enquiryStatusFilter, setEnquiryStatusFilter] = useState<'all' | EnquiryStage>('all');
  const [search, setSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState<'link' | 'message' | null>(null);
  const autoOpenedFromUrlRef = useRef(false);

  // SINGLE REUSED DRAWER (zero stacking!)
  const [drawerMode, setDrawerMode] = useState<DrawerMode>(null);
  const [returnToMode, setReturnToMode] = useState<'create' | null>(null);
  const [createMode, setCreateMode] = useState<'application' | 'enquiry'>('application');
  const [convertingEnquiryId, setConvertingEnquiryId] = useState<string | null>(null);
  const [convertingEnquiryNumber, setConvertingEnquiryNumber] = useState<string | null>(null);
  const [admissionCategory, setAdmissionCategory] = useState<AdmissionCategoryId>('fresh');
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [selectedEnquiry, setSelectedEnquiry] = useState<Candidate | null>(null);
  const [enquiryNotesDraft, setEnquiryNotesDraft] = useState('');
  const [enquiryNextDateDraft, setEnquiryNextDateDraft] = useState('');
  const [enquiryStatusDraft, setEnquiryStatusDraft] = useState<EnquiryStage>('OPEN');

  // Unified dynamic form values + photo + checked documents
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [initialFormValues, setInitialFormValues] = useState<Record<string, string>>({});
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [checkedDocs, setCheckedDocs] = useState<string[]>([]);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Enroll form controlled state (inside detail drawer)
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [houseName, setHouseName] = useState('');

  // Applicant document upload state (inside detail drawer)
  const [uploadDocType, setUploadDocType] = useState<string>('birth_cert');
  const [uploadDocRemarks, setUploadDocRemarks] = useState<string>('');
  const uploadDocInputRef = useRef<HTMLInputElement | null>(null);

  // Confirmation modal (Approve / Enroll)
  const [confirmAction, setConfirmAction] = useState<{
    url: string;
    payload: Record<string, string>;
    title: string;
    description: string;
    confirmLabel: string;
  } | null>(null);

  const appsQuery = useQuery({
    queryKey: ['/admissions/applications/', ...scope],
    enabled: admissionsEnabled,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      extractBoundedList<Candidate>(
        await apiClient.get('/admissions/applications/', { params: { page_size: 100 }, signal }),
      ),
  });

  const enquiriesQuery = useQuery({
    queryKey: ['/admissions/enquiries/', ...scope],
    enabled: enquiriesEnabled,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      extractBoundedList<Candidate>(
        await apiClient.get('/admissions/enquiries/', { params: { page_size: 100 }, signal }),
      ),
  });

  const gradesQuery = useQuery({
    queryKey: ['admission-grades', ...scope],
    enabled: academicsEnabled && (admissionsEnabled || enquiriesEnabled),
    retry: false,
    queryFn: async ({ signal }) =>
      extractApiList<Grade>(
        await apiClient.get('/academics/classes/', { params: { page_size: 100 }, signal }),
      ),
  });

  const appDocsQuery = useQuery({
    queryKey: ['/admissions/applications/documents/', selectedCandidate?.id ?? null, ...scope],
    enabled: admissionsEnabled && drawerMode === 'detail' && Boolean(selectedCandidate?.id),
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      extractBoundedList<ApplicantDocumentRow>(
        await apiClient.get(`/admissions/applications/${selectedCandidate!.id}/documents/`, {
          signal,
        }),
      ),
  });

  const uploadDocMutation = useMutation({
    mutationFn: async ({
      applicationId,
      file,
      documentType,
      remarks,
    }: {
      applicationId: string;
      file: File;
      documentType: string;
      remarks: string;
    }) => {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('document_type', documentType);
      fd.append('category', 'document');
      if (remarks.trim()) fd.append('remarks', remarks.trim());
      return apiClient.post(`/admissions/applications/${applicationId}/documents/`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },
    onSuccess: async () => {
      setUploadDocRemarks('');
      if (uploadDocInputRef.current) uploadDocInputRef.current.value = '';
      showToast({
        type: 'success',
        title: t('Document uploaded', 'दस्तावेज़ अपलोड हो गया'),
      });
      await queryClient.invalidateQueries({
        queryKey: ['/admissions/applications/documents/', selectedCandidate?.id ?? null, ...scope],
      });
    },
    onError: (err) => {
      if (uploadDocInputRef.current) uploadDocInputRef.current.value = '';
      const msg = formatApiError(
        err,
        t,
        t('Document upload failed. Check file type and size.', 'दस्तावेज़ अपलोड नहीं हो सका।'),
      );
      showToast({
        type: 'error',
        title: t('Upload failed', 'अपलोड असफल रहा'),
        description: msg,
      });
    },
  });

  const refreshAll = async () => {
    const tasks: Array<Promise<unknown>> = [];
    if (allowFullAdmissions) {
      tasks.push(queryClient.invalidateQueries({ queryKey: ['/admissions/applications/', ...scope] }));
    }
    if (enquiriesEnabled) {
      tasks.push(queryClient.invalidateQueries({ queryKey: ['/admissions/enquiries/', ...scope] }));
    }
    await Promise.all(tasks);
  };

  const closeDrawer = () => {
    setDrawerMode(null);
    setReturnToMode(null);
    setConvertingEnquiryId(null);
    setConvertingEnquiryNumber(null);
  };

  const isCreateFormModified = useMemo(() => {
    const keys = new Set([...Object.keys(initialFormValues), ...Object.keys(formValues)]);
    for (const k of keys) {
      if ((formValues[k] ?? '').trim() !== (initialFormValues[k] ?? '').trim()) return true;
    }
    return false;
  }, [formValues, initialFormValues]);

  const isCreateDirty =
    (drawerMode === 'create' || viewMode === 'apply') &&
    (isCreateFormModified || Boolean(photoPreview) || checkedDocs.length > 0);

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty: isCreateDirty,
    onDiscard: () => {
      setFormValues({});
      setInitialFormValues({});
      setPhotoPreview('');
      setCheckedDocs([]);
      setConvertingEnquiryId(null);
      setConvertingEnquiryNumber(null);
    },
  });

  const requestCloseDrawer = () => {
    if (drawerMode === 'create') {
      unsavedGuard.confirmAction(closeDrawer);
      return;
    }
    closeDrawer();
  };

  const createMutation = useMutation({
    mutationFn: async ({
      url,
      payload,
      photoDataUrl,
    }: {
      url: string;
      payload: Record<string, unknown>;
      photoDataUrl?: string;
    }) => {
      const res = await apiClient.post<{
        data?: { id?: string };
        application?: { id?: string };
        id?: string;
      }>(url, payload);
      const createdId = res.data?.application?.id || res.data?.data?.id || res.data?.id;
      let photoWarning = false;
      if (createdId && photoDataUrl && url === '/admissions/applications/') {
        try {
          const blob = await (await fetch(photoDataUrl)).blob();
          const ext = blob.type.includes('png') ? 'png' : 'jpg';
          const fd = new FormData();
          fd.append('file', blob, `applicant-photo.${ext}`);
          fd.append('document_type', 'Candidate Photo');
          fd.append('category', 'avatar');
          await apiClient.post(`/admissions/applications/${createdId}/documents/`, fd, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
        } catch {
          photoWarning = true;
        }
      }
      return { createdId, photoWarning };
    },
    onSuccess: async (result) => {
      const isApp = createMode === 'application';
      const candidateName = String(formValues.candidate_name || formValues.first_name || '').trim() || '—';
      const gradeLabel =
        gradesQuery.data?.find((g) => g.id === formValues.applied_class)?.name ||
        String(formValues.applied_grade_label || '').trim();
      const wasConversion = isApp && Boolean(convertingEnquiryId);
      const convRef = convertingEnquiryNumber;
      closeDrawer();
      if (isApp && viewMode === 'apply') {
        setViewMode('pipeline');
        navigate({ to: '/admissions', search: { view: 'applications' } as never });
      }
      if (result?.photoWarning) {
        showToast({
          type: 'warning',
          title: t('Application saved (photo skipped)', 'आवेदन सेव हुआ (फ़ोटो अपलोड शेष)'),
          description: t(
            'Upload the student photograph from application details.',
            'आवेदन विवरण से छात्र फ़ोटो अपलोड करें।',
          ),
        });
      }
      showToast({
        type: 'success',
        title: wasConversion
          ? t('Enquiry converted to application', 'पूछताछ प्रवेश आवेदन में बदली')
          : isApp
            ? t('Admission application submitted', 'प्रवेश आवेदन जमा हो गया')
            : t('Enquiry logged', 'पूछताछ दर्ज हो गई'),
        description: [
          candidateName,
          gradeLabel || null,
          wasConversion && convRef ? convRef : null,
        ]
          .filter(Boolean)
          .join(' · '),
      });
      await refreshAll();
    },
    onError: (err) => {
      const msg = formatApiError(err, t, t('Could not save record.', 'रिकॉर्ड सेव नहीं हो सका।'));
      showToast({
        type: 'error',
        title: t('Could not save record', 'सेव नहीं हो सका'),
        description: msg,
      });
    },
  });

  const enquiryStepMutation = useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: Record<string, string | null>;
    }) => {
      const res = await apiClient.patch<{ enquiry?: Candidate; data?: Candidate }>(
        `/admissions/enquiries/${id}/`,
        payload,
      );
      return res.data.enquiry ?? res.data.data ?? null;
    },
    onSuccess: async (updated, vars) => {
      setConfirmAction(null);
      if (updated) {
        setSelectedEnquiry(updated);
        setEnquiryStatusDraft(normalizeEnquiryStatus(updated.status));
        setEnquiryNotesDraft(updated.follow_up_notes || '');
        setEnquiryNextDateDraft(updated.next_follow_up_date || '');
      }
      if (vars.payload.status === 'CLOSED') {
        showToast({
          type: 'warning',
          title: t('Enquiry lead closed', 'पूछताछ लीड बंद की गई'),
          description: updated
            ? [updated.candidate_name, updated.enquiry_number].filter(Boolean).join(' · ')
            : undefined,
        });
      } else {
        const meta = updated ? ENQUIRY_STATUS_META[normalizeEnquiryStatus(updated.status)] : null;
        showToast({
          type: 'success',
          title: t('Enquiry updated', 'पूछताछ अपडेट हो गई'),
          description: updated
            ? `${updated.candidate_name}${meta ? ` · ${hi ? meta.labelHi : meta.labelEn}` : ''}`
            : undefined,
        });
      }
      await refreshAll();
    },
    onError: (err) => {
      setConfirmAction(null);
      const msg = formatApiError(err, t, t('Could not update enquiry.', 'पूछताछ अपडेट नहीं हो सकी।'));
      showToast({
        type: 'error',
        title: t('Enquiry update failed', 'अपडेट असफल रहा'),
        description: msg,
      });
    },
  });

  const stageMutation = useMutation({
    mutationFn: async ({ url, payload }: { url: string; payload: Record<string, string> }) => {
      await apiClient.post(url, payload);
    },
    onSuccess: async (_d, vars) => {
      const targetName = confirmAction?.description || selectedCandidate?.candidate_name || '';
      const isEnroll = vars.url.endsWith('/enroll/');
      setConfirmAction(null);
      closeDrawer();
      showToast({
        type: 'success',
        title: isEnroll
          ? t('Student enrolled', 'छात्र नामांकित हो गया')
          : t('Application approved', 'आवेदन स्वीकृत हो गया'),
        description: targetName || undefined,
      });
      await refreshAll();
    },
    onError: (err) => {
      setConfirmAction(null);
      const msg = formatApiError(err, t, t('Stage action failed.', 'यह कार्रवाई पूर्ण नहीं हो सकी।'));
      showToast({
        type: 'error',
        title: t('Action failed', 'कार्रवाई पूर्ण नहीं हो सकी'),
        description: msg,
      });
    },
  });

  const setVal = (key: string, val: string) =>
    setFormValues((prev) => ({ ...prev, [key]: val }));

  const openCreateDrawer = (createTarget: 'application' | 'enquiry', seed?: Candidate) => {
    if (createTarget === 'application' && !allowFullAdmissions) return;
    if (createTarget === 'enquiry' && !canTaskEnquiriesCreate) return;
    setCreateMode(createTarget);
    setConvertingEnquiryId(createTarget === 'application' && seed?.id ? seed.id : null);
    setConvertingEnquiryNumber(createTarget === 'application' && seed?.enquiry_number ? seed.enquiry_number : null);
    setAdmissionCategory('fresh');
    setReturnToMode(null);
    const defaultSession = sessions.find((s) => s.is_current)?.id ?? sessions[0]?.id ?? '';
    const matchedClassId =
      seed?.applied_class ||
      gradesQuery.data?.find((g) => g.name === seed?.applied_grade_label)?.id ||
      gradesQuery.data?.[0]?.id ||
      '';
    const initialValues: Record<string, string> = {
      academic_session: defaultSession,
      applied_class: matchedClassId,
      applied_grade_label: seed?.applied_grade_label || '',
      candidate_name: seed?.candidate_name || '',
      primary_guardian_name: seed?.guardian_name || seed?.primary_guardian_name || '',
      guardian_name: seed?.guardian_name || seed?.primary_guardian_name || '',
      guardian_phone: seed?.phone || seed?.guardian_phone || '',
      phone: seed?.phone || seed?.guardian_phone || '',
      guardian_email: seed?.email || seed?.guardian_email || '',
      email: seed?.email || seed?.guardian_email || '',
      gender: 'female',
      blood_group: 'O+',
      category_quota: 'General',
      nationality: 'Indian',
      student_type: 'Day Scholar',
      transport_required: 'Own Transport',
      previous_board: 'Fresh / Not Applicable',
      primary_guardian_relation: 'father',
      source: 'Walk-In',
    };
    setFormValues(initialValues);
    setInitialFormValues(initialValues);
    setPhotoPreview('');
    setCheckedDocs([]);
    setApplyStep(0);
    if (createTarget === 'application') {
      setDrawerMode(null);
      setViewMode('apply');
      return;
    }
    setDrawerMode('create');
  };

  const openConfigDrawer = (fromCreate = false) => {
    setReturnToMode(fromCreate ? 'create' : null);
    setDrawerMode('config');
  };

  const openDetailDrawer = (row: Candidate) => {
    setSelectedCandidate(row);
    setReturnToMode(null);
    setAdmissionNumber('');
    setHouseName('');
    setUploadDocRemarks('');
    if (docConfig.length > 0) {
      const firstEnabled = docConfig.find((d) => d.enabled) ?? docConfig[0];
      if (firstEnabled) setUploadDocType(firstEnabled.key);
    }
    const matchedGrade = gradesQuery.data?.find(
      (g) => g.id === row.applied_class || g.name === row.applied_grade_label,
    );
    setSectionId(matchedGrade?.sections?.[0]?.id ?? '');
    setDrawerMode('detail');
  };

  const openEnquiryDetailDrawer = (row: Candidate) => {
    setSelectedEnquiry(row);
    setEnquiryStatusDraft(normalizeEnquiryStatus(row.status));
    setEnquiryNotesDraft(row.follow_up_notes || '');
    setEnquiryNextDateDraft(row.next_follow_up_date || '');
    setReturnToMode(null);
    setDrawerMode('enquiry-detail');
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast({
        type: 'error',
        title: t('Photo must be under 2 MB.', 'फ़ोटो 2 MB से कम होनी चाहिए।'),
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoPreview(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const activeFormFields = useMemo(
    () => formConfig.filter((f) => f.target === createMode && f.enabled),
    [formConfig, createMode],
  );
  const enabledDocuments = useMemo(() => docConfig.filter((d) => d.enabled), [docConfig]);

  const categoryDocuments = useMemo(
    () =>
      enabledDocuments
        .map((doc) => ({
          doc,
          status: resolveDocumentRequirement(doc, admissionCategory),
          showCountersign: isDocumentCountersignApplicable(doc, admissionCategory),
        }))
        .filter((entry) => entry.status !== 'not_applicable'),
    [enabledDocuments, admissionCategory],
  );

  const validateSingleField = (f: AdmissionFieldConfig): string | null => {
    if (f.type === 'photo') {
      if (f.required && !photoPreview) {
        return t('Student photograph is required.', 'छात्र फ़ोटो आवश्यक है।');
      }
      return null;
    }
    const val = (formValues[f.key] ?? '').trim();
    const isAutoSequenceField = f.key === 'application_number' || f.key === 'enquiry_number';
    if (f.required && !isAutoSequenceField && !val) {
      return `${hi ? f.labelHi : f.label} ${t('is required.', 'आवश्यक है।')}`;
    }
    if (f.type === 'tel' && val && !/^[+\d\s()-]{7,25}$/.test(val)) {
      return t('Enter a valid phone number.', 'मान्य फ़ोन नंबर दर्ज करें।');
    }
    if (f.type === 'email' && val && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      return t('Enter a valid email address.', 'मान्य ईमेल पता दर्ज करें।');
    }
    return null;
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (createMode === 'application' && !allowFullAdmissions) return;
    if (createMode === 'enquiry' && !canTaskEnquiriesCreate) return;

    for (const f of activeFormFields) {
      const err = validateSingleField(f);
      if (err) {
        if (createMode === 'application' && viewMode === 'apply') {
          const stepIndex =
            f.section === 'candidate'
              ? 0
              : f.section === 'guardian'
                ? 1
                : f.section === 'academic' || f.section === 'address'
                  ? 2
                  : 3;
          setApplyStep(stepIndex);
        }
        showToast({
          type: 'error',
          title: t('Validation error', 'सत्यापन त्रुटि'),
          description: err,
        });
        return;
      }
    }

    if (createMode === 'application') {
      const missingDocs = categoryDocuments
        .filter((entry) => entry.status === 'required' && !checkedDocs.includes(entry.doc.key))
        .map((entry) => entry.doc);
      if (missingDocs.length > 0) {
        const msg = `${t('Required document(s) missing:', 'अनिवार्य दस्तावेज़ शेष हैं:')} ${missingDocs
          .map((d) => (hi ? d.labelHi : d.label))
          .join(', ')}`;
        showToast({
          type: 'error',
          title: t('Missing required documents', 'अनिवार्य दस्तावेज़ शेष हैं'),
          description: msg,
        });
        return;
      }
    }

    const payload: Record<string, unknown> = {};
    const extraLines: string[] = [];

    for (const f of activeFormFields) {
      if (f.type === 'photo') continue;
      const raw = (formValues[f.key] ?? '').trim();
      if (!raw) continue;
      if (f.isCustom) extraLines.push(`${f.label}: ${raw}`);
      else payload[f.key] = raw;
    }

    if (createMode === 'application') {
      const gradeObj = gradesQuery.data?.find((g) => g.id === formValues.applied_class);
      if (gradeObj) payload.applied_grade_label = gradeObj.name;
      if (!payload.gender) payload.gender = 'female';
      if (!payload.primary_guardian_relation) payload.primary_guardian_relation = 'father';
      const catMeta = ADMISSION_CATEGORIES.find((c) => c.id === admissionCategory);
      if (catMeta) {
        extraLines.push(`Admission Category: ${catMeta.label}`);
      }
      if (checkedDocs.length > 0) {
        const labels = categoryDocuments
          .filter((entry) => checkedDocs.includes(entry.doc.key))
          .map((entry) => entry.doc.label);
        if (labels.length > 0) {
          extraLines.push(`Documents Verified: ${labels.join(', ')}`);
        }
      }
      if (extraLines.length > 0) {
        const existing = String(payload.decision_remarks || '').trim();
        payload.decision_remarks = [existing, ...extraLines].filter(Boolean).join('\n');
      }
      if (convertingEnquiryId) {
        payload.source_enquiry_id = convertingEnquiryId;
      }
      createMutation.mutate({
        url: '/admissions/applications/',
        payload,
        photoDataUrl: photoPreview || undefined,
      });
    } else {
      if (extraLines.length > 0) {
        const existing = String(payload.follow_up_notes || '').trim();
        payload.follow_up_notes = [existing, ...extraLines].filter(Boolean).join('\n');
      }
      createMutation.mutate({ url: '/admissions/enquiries/', payload });
    }
  };

  // Reset auto-open guard when mode changes so Overview quick actions always open the drawer cleanly
  useEffect(() => {
    autoOpenedFromUrlRef.current = false;
  }, [activeMode]);

  // Support shared direct form URLs: /admissions?action=apply or ?action=new-enquiry
  useEffect(() => {
    if (isTeacherTaskOnly) return;
    if (autoOpenedFromUrlRef.current || typeof window === 'undefined') return;
    if (!gradesQuery.isSuccess) return;
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action === 'apply') {
      autoOpenedFromUrlRef.current = true;
      openCreateDrawer('application');
    } else if (action === 'new-enquiry') {
      autoOpenedFromUrlRef.current = true;
      openCreateDrawer('enquiry');
    }
  }, [gradesQuery.isSuccess, activeMode, isTeacherTaskOnly]);

  // Official Blank Printable A4 Admission Form driven by Form Designer templates & 1/2 page mode
  const handlePrintAdmissionForm = () => {
    const html = buildAdmissionFormPrintHtml({
      schoolName,
      sessionLabel: activeSession,
      design: formDesign,
      fields: formConfig,
      documents: docConfig,
      hi,
    });
    printHtmlViaIframe(html, `${formDesign.formTitle || 'Admission Form'} - ${schoolName}`);
  };

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/admissions?action=apply`
      : '/admissions?action=apply';

  const shareMessage = useMemo(() => {
    const reqDocs = enabledDocuments
      .filter((d) => d.required || d.requirement === 'required')
      .map((d) => `- ${hi ? d.labelHi : d.label}`)
      .join('\n');
    const condDocs = enabledDocuments
      .filter((d) => !d.required && d.requirement === 'conditional')
      .map((d) => `- ${hi ? d.labelHi : d.label}`)
      .join('\n');
    const optDocs = enabledDocuments
      .filter((d) => !d.required && d.requirement !== 'conditional' && d.requirement !== 'required')
      .map((d) => `- ${hi ? d.labelHi : d.label}`)
      .join('\n');
    return [
      `${schoolName} — ${formDesign.formTitle} (${activeSession})`,
      '',
      formDesign.subtitle ? formDesign.subtitle : null,
      reqDocs
        ? `${t('Required Documents:', 'अनिवार्य दस्तावेज़:')}\n${reqDocs}`
        : null,
      condDocs
        ? `${t('Conditional Documents (Transfer / Mid-Term / Board Change):', 'शर्तीय दस्तावेज़ (स्थानांतरण / मध्य-सत्र / बोर्ड परिवर्तन):')}\n${condDocs}`
        : null,
      optDocs
        ? `${t('Optional Documents:', 'वैकल्पिक दस्तावेज़:')}\n${optDocs}`
        : null,
      '',
      `${t('CBSE Reference:', 'CBSE संदर्भ:')} ${CBSE_ADMISSION_REFERENCE_URL}`,
      `${t('Admission Form Link:', 'प्रवेश फ़ॉर्म लिंक:')} ${shareUrl}`,
    ]
      .filter((x) => x !== null)
      .join('\n');
  }, [schoolName, formDesign.formTitle, formDesign.subtitle, activeSession, enabledDocuments, shareUrl, hi]);

  const handleCopyText = async (text: string, key: 'link' | 'message') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast({
        type: 'success',
        title:
          key === 'link'
            ? t('Form link copied', 'फ़ॉर्म लिंक कॉपी हो गया')
            : t('Share message copied', 'संदेश कॉपी हो गया'),
      });
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      showToast({
        type: 'error',
        title: t('Could not copy to clipboard', 'कॉपी नहीं हो सका'),
      });
    }
  };

  const apps = appsQuery.data?.items ?? [];
  const appsTotalCount = appsQuery.data?.count ?? apps.length;
  const enquiries = enquiriesQuery.data?.items ?? [];
  const enquiriesTotalCount = enquiriesQuery.data?.count ?? enquiries.length;

  const q = search.trim().toLowerCase();
  const filteredApps = useMemo(() => {
    return apps.filter((r) => {
      if (appStageFilter !== 'all' && toPipelineColumn(r.stage) !== appStageFilter) {
        return false;
      }
      if (!q) return true;
      return [
        r.candidate_name,
        r.application_number,
        r.applied_grade_label,
        r.primary_guardian_name,
        r.guardian_phone,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [apps, appStageFilter, q]);

  const filteredEnquiries = useMemo(() => {
    return enquiries.filter((r) => {
      const stage = normalizeEnquiryStatus(r.status);
      if (enquiryViewMode === 'list' && enquiryStatusFilter !== 'all' && stage !== enquiryStatusFilter) {
        return false;
      }
      if (!q) return true;
      return [r.candidate_name, r.enquiry_number, r.applied_grade_label, r.guardian_name, r.phone, r.source]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [enquiries, enquiryViewMode, enquiryStatusFilter, q]);

  const columns: PipelineColumn[] = ['pending', 'approved', 'enrolled'];
  const appStageCounts = useMemo(
    () => ({
      all: apps.length,
      pending: apps.filter((a) => toPipelineColumn(a.stage) === 'pending').length,
      approved: apps.filter((a) => toPipelineColumn(a.stage) === 'approved').length,
      enrolled: apps.filter((a) => toPipelineColumn(a.stage) === 'enrolled').length,
    }),
    [apps],
  );
  const [closeEnquiryTarget, setCloseEnquiryTarget] = useState<Candidate | null>(null);

  const selectedGrade = selectedCandidate
    ? gradesQuery.data?.find(
        (g) => g.id === selectedCandidate.applied_class || g.name === selectedCandidate.applied_grade_label,
      )
    : undefined;
  const availableSections = selectedGrade?.sections ?? [];

  const triggerApprove = (row: Candidate) => {
    setConfirmAction({
      url: `/admissions/applications/${row.id}/approve/`,
      payload: {},
      title: t('Approve Application?', 'आवेदन स्वीकृत करें?'),
      description: `${row.candidate_name} (${row.application_number || row.applied_grade_label})`,
      confirmLabel: t('Approve', 'स्वीकृत करें'),
    });
  };

  const triggerEnroll = (row: Candidate) => {
    const adm = admissionNumber.trim();
    if (availableSections.length > 0 && !sectionId) {
      const msg = t('Please select a section.', 'कृपया अनुभाग चुनें।');
      showToast({ type: 'error', title: msg });
      return;
    }
    const payload: Record<string, string> = {};
    if (adm) payload.admission_number = adm;
    if (sectionId) payload.section_id = sectionId;
    if (houseName.trim()) payload.house_name = houseName.trim();
    setConfirmAction({
      url: `/admissions/applications/${row.id}/enroll/`,
      payload,
      title: t('Confirm Enrollment?', 'नामांकन की पुष्टि करें?'),
      description: `${row.candidate_name} · ${adm || t('Auto-generated Adm No.', 'स्वतः प्रवेश क्रमांक')}`,
      confirmLabel: t('Enroll Student', 'नामांकन करें'),
    });
  };

  const renderFieldInput = (f: AdmissionFieldConfig) => {
    const isAutoSeqField = f.key === 'application_number' || f.key === 'enquiry_number';
    const label = isAutoSeqField
      ? `${hi ? f.labelHi : f.label} ${t('(Optional)', '(वैकल्पिक)')}`
      : `${hi ? f.labelHi : f.label}${f.required ? ' *' : ''}`;
    const value = formValues[f.key] ?? '';

    if (f.type === 'photo') {
      return (
        <div key={f.key} className="col-span-full flex items-center gap-3 p-2.5 rounded-[4px] border border-border bg-slate-50/60">
          <div className="h-16 w-14 rounded-[4px] border border-dashed border-slate-300 bg-white overflow-hidden flex items-center justify-center shrink-0">
            {photoPreview ? (
              <img src={photoPreview} alt="Candidate" className="h-full w-full object-cover" />
            ) : (
              <Camera className="h-4 w-4 text-slate-400" />
            )}
          </div>
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-bold text-foreground">{label}</p>
            <p className="text-[11px] text-muted-foreground">
              {t('Passport photo (JPG/PNG, max 2 MB)', 'पासपोर्ट फ़ोटो (JPG/PNG, अधिकतम 2 MB)')}
            </p>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelect}
              className="hidden"
            />
            <div className="flex items-center gap-2">
              <VFButton
                type="button"
                variant="outline"
                size="sm"
                className="h-7 rounded-[4px] text-[11px]"
                onClick={() => photoInputRef.current?.click()}
              >
                {photoPreview ? t('Change Photo', 'फ़ोटो बदलें') : t('Upload Photo', 'फ़ोटो चुनें')}
              </VFButton>
              {photoPreview && (
                <VFButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 rounded-[4px] text-destructive"
                  onClick={() => setPhotoPreview('')}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </VFButton>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (f.key === 'academic_session') {
      return (
        <VFSelect
          key={f.key}
          label={label}
          value={value}
          onChange={(e) => setVal(f.key, String(e.target.value))}
          options={[
            { value: '', label: t('Select session', 'सत्र चुनें') },
            ...sessions.map((s) => ({ value: s.id, label: s.name })),
          ]}
        />
      );
    }

    if (f.key === 'applied_grade_label' && (gradesQuery.data?.length ?? 0) > 0) {
      const gradeNames = (gradesQuery.data ?? []).map((g) => g.name);
      const hasCurrent = !value || gradeNames.includes(value);
      return (
        <VFSelect
          key={f.key}
          label={label}
          value={value}
          onChange={(e) => setVal(f.key, String(e.target.value))}
          options={[
            { value: '', label: t('Select class', 'कक्षा चुनें') },
            ...gradeNames.map((name) => ({ value: name, label: name })),
            ...(!hasCurrent ? [{ value, label: value }] : []),
          ]}
        />
      );
    }

    if (f.key === 'applied_class') {
      return (
        <VFSelect
          key={f.key}
          label={label}
          value={value}
          onChange={(e) => setVal(f.key, String(e.target.value))}
          options={[
            { value: '', label: t('Select class', 'कक्षा चुनें') },
            ...(gradesQuery.data ?? []).map((g) => ({ value: g.id, label: g.name })),
          ]}
        />
      );
    }

    if (f.type === 'select') {
      return (
        <VFSelect
          key={f.key}
          label={label}
          value={value}
          onChange={(e) => setVal(f.key, String(e.target.value))}
          options={[
            { value: '', label: t('Select', 'चुनें') },
            ...(f.options ?? []).map((opt) => ({
              value: opt,
              label: opt.charAt(0).toUpperCase() + opt.slice(1),
            })),
          ]}
        />
      );
    }

    if (f.type === 'date') {
      return (
        <div key={f.key} className="space-y-1">
          <span className="block text-xs font-semibold text-foreground">{label}</span>
          <VFDatePicker value={value} onChange={(e) => setVal(f.key, e.target.value)} />
        </div>
      );
    }

    if (f.type === 'textarea') {
      return (
        <div key={f.key} className="sm:col-span-2">
          <VFTextarea
            label={label}
            value={value}
            onChange={(e) => setVal(f.key, e.target.value)}
            placeholder={f.placeholder}
            rows={2}
          />
        </div>
      );
    }

    return (
      <VFInput
        key={f.key}
        type={f.type === 'number' ? 'number' : f.type === 'email' ? 'email' : f.type === 'tel' ? 'tel' : 'text'}
        label={label}
        value={value}
        onChange={(e) => setVal(f.key, e.target.value)}
        placeholder={
          f.key === 'application_number'
            ? t('Leave blank for auto-ID (APP-YYYY-NNNN)', 'स्वतः क्रमांक हेतु खाली छोड़ें')
            : f.key === 'enquiry_number'
              ? t('Leave blank for auto-ID (ENQ-YYYY-NNNN)', 'स्वतः क्रमांक हेतु खाली छोड़ें')
              : f.placeholder
        }
      />
    );
  };

  const formSections: Array<{ key: AdmissionFieldConfig['section']; title: string }> = [
    { key: 'candidate', title: t('Candidate Details', 'आवेदक विवरण') },
    { key: 'guardian', title: t('Guardian Contact', 'अभिभावक संपर्क') },
    { key: 'academic', title: t('Academic & Intake', 'शैक्षणिक विवरण') },
    { key: 'address', title: t('Address & Location', 'पता एवं शहर') },
    { key: 'custom', title: t('Custom School Fields', 'कस्टम फ़ील्ड्स') },
  ];

  const isLoading = tab === 'applications' ? appsQuery.isPending : enquiriesQuery.isPending;

  // Dynamic single-drawer metadata (NO stacked drawers!)
  const drawerTitle =
    drawerMode === 'share'
      ? t('Share Admission Form', 'प्रवेश फ़ॉर्म शेयर करें')
      : drawerMode === 'config'
        ? t('Configure Form & Documents', 'फ़ॉर्म एवं दस्तावेज़ सेटिंग्स')
        : drawerMode === 'create'
          ? createMode === 'application'
            ? t('New Admission Application', 'नया प्रवेश आवेदन')
            : t('Log Admission Enquiry', 'नई प्रवेश पूछताछ')
          : drawerMode === 'enquiry-detail'
            ? selectedEnquiry?.candidate_name || t('Enquiry Funnel Step', 'पूछताछ चरण')
            : selectedCandidate?.candidate_name || '';

  const drawerDescription =
    drawerMode === 'share'
      ? t('Copy link, send details via WhatsApp/Email, or print A4 PDF.', 'लिंक कॉपी करें, WhatsApp/ईमेल से भेजें या A4 PDF प्रिंट करें।')
      : drawerMode === 'config'
        ? t('Customize fields, photo option, and required admission documents.', 'फ़ील्ड, फ़ोटो विकल्प व अनिवार्य दस्तावेज़ चुनें।')
        : drawerMode === 'create'
          ? createMode === 'application'
            ? t('Enter applicant details and submit a new admission form.', 'आवेदक विवरण भरकर नया प्रवेश फ़ॉर्म जमा करें।')
            : t('Log a lead into Step 1 (New Enquiry) of the enquiry funnel.', 'पूछताछ फ़नल के पहले चरण में नया लीड दर्ज करें।')
          : drawerMode === 'enquiry-detail' && selectedEnquiry
            ? `${selectedEnquiry.enquiry_number || ''} · ${selectedEnquiry.applied_grade_label || ''}`
            : selectedCandidate
              ? `${selectedCandidate.application_number || ''} · ${selectedCandidate.applied_grade_label || ''}`
              : '';

  return (
    <VFPageContainer className="overflow-hidden">
      {teacherTasksPending ? (
        <div className="rounded-[4px] border border-slate-200 bg-white p-3">
          <VFLoadingTable rows={5} cols={6} />
        </div>
      ) : teacherTasksDenied ? (
        <div className="rounded-[4px] border border-slate-200 bg-white p-6">
          <VFEmptyState
            icon={<Lock className="h-5 w-5" />}
            title={t('Access Restricted', 'पहुँच प्रतिबंधित')}
            description={t(
              'You do not have the Admission Enquiries task assigned for this branch. Ask your Principal or Executive to grant access.',
              'इस शाखा के लिए आपको प्रवेश पूछताछ कार्य नहीं दिया गया है। कृपया अपने प्राचार्य या एग्ज़ीक्यूटिव से संपर्क करें।',
            )}
          />
        </div>
      ) : activeMode === 'overview' && viewMode !== 'designer' ? (
        <AdmissionsOverviewView
          applications={apps}
          enquiries={enquiries}
          onNewAdmission={() => {
            navigate({ to: '/admissions', search: { view: 'applications', action: 'apply' } as never });
          }}
          onNewEnquiry={() => {
            navigate({ to: '/admissions', search: { view: 'enquiries', action: 'new-enquiry' } as never });
          }}
          onOpenApplications={() =>
            navigate({ to: '/admissions', search: { view: 'applications' } as never })
          }
          onOpenEnquiries={() =>
            navigate({ to: '/admissions', search: { view: 'enquiries' } as never })
          }
          onOpenDesigner={() =>
            navigate({ to: '/admissions', search: { view: 'designer' } as never })
          }
          onOpenReports={() =>
            navigate({ to: '/admissions', search: { view: 'reports' } as never })
          }
        />
      ) : activeMode === 'reports' && viewMode !== 'designer' ? (
        <AdmissionsReportsView applications={apps} enquiries={enquiries} />
      ) : activeMode === 'configure' && viewMode !== 'designer' ? (
        <>
          <VFPageToolbar>
            <h2 className="text-sm font-bold text-foreground truncate">
              {t('Form Fields & CBSE Documents', 'फ़ॉर्म फ़ील्ड व CBSE दस्तावेज़')}
            </h2>
            <div className="flex items-center gap-2 shrink-0">
              <VFButton
                size="sm"
                variant="outline"
                className="h-8 rounded-[4px]"
                onClick={async () => {
                  const [okFields, okDocs] = await Promise.all([
                    resetFormConfig(),
                    resetDocConfig(),
                  ]);
                  if (okFields && okDocs) {
                    showToast({
                      type: 'info',
                      title: t('Defaults restored', 'डिफ़ॉल्ट सेटिंग्स पुनर्स्थापित'),
                    });
                  }
                }}
              >
                {t('Reset Defaults', 'रीसेट')}
              </VFButton>
              <VFButton
                size="sm"
                className="h-8 rounded-[4px] font-bold"
                leftIcon={<LayoutTemplate className="h-3.5 w-3.5" />}
                onClick={() =>
                  navigate({ to: '/admissions', search: { view: 'designer' } as never })
                }
              >
                {t('Form Designer', 'फ़ॉर्म डिज़ाइनर')}
              </VFButton>
            </div>
          </VFPageToolbar>
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
            <div className="rounded-[4px] border border-border bg-white p-3">
              <AdmissionsFieldConfigBody
                config={formConfig}
                onSave={setFormConfig}
                documents={docConfig}
                onSaveDocuments={setDocConfig}
                initialTarget="application"
              />
            </div>
          </div>
        </>
      ) : viewMode === 'designer' ? (
        <AdmissionFormDesigner
          schoolName={schoolName}
          sessionLabel={activeSession}
          design={formDesign}
          onSaveDesign={setFormDesign}
          onResetDesign={resetFormDesign}
          fields={formConfig}
          onSaveFields={setFormConfig}
          documents={docConfig}
          onSaveDocuments={setDocConfig}
          onResetFieldsAndDocs={async () => {
            const [okFields, okDocs] = await Promise.all([resetFormConfig(), resetDocConfig()]);
            if (okFields && okDocs) {
              showToast({
                type: 'info',
                title: t('Defaults restored', 'डिफ़ॉल्ट सेटिंग्स पुनर्स्थापित'),
              });
            }
          }}
          onConfigureFields={() =>
            navigate({ to: '/admissions', search: { view: 'configure' } as never })
          }
          onBack={() =>
            navigate({ to: '/admissions', search: { view: 'applications' } as never })
          }
          onShare={() => setDrawerMode('share')}
        />
      ) : viewMode === 'apply' ? (() => {
        const applySteps = [
          {
            key: 'candidate',
            title: t('Candidate', 'आवेदक'),
            sections: ['candidate'] as Array<AdmissionFieldConfig['section']>,
          },
          {
            key: 'guardian',
            title: t('Guardian', 'अभिभावक'),
            sections: ['guardian'] as Array<AdmissionFieldConfig['section']>,
          },
          {
            key: 'academic',
            title: t('Academic & Address', 'शैक्षणिक व पता'),
            sections: ['academic', 'address'] as Array<AdmissionFieldConfig['section']>,
          },
          {
            key: 'documents',
            title: t('Documents & Review', 'दस्तावेज़ व समीक्षा'),
            sections: ['custom'] as Array<AdmissionFieldConfig['section']>,
          },
        ];

        const safeStep = Math.min(Math.max(0, applyStep), applySteps.length - 1);
        const currentStepDef = applySteps[safeStep];
        const getStepFields = (stepIndex: number) =>
          formConfig.filter(
            (f) =>
              f.target === 'application' &&
              f.enabled &&
              f.key !== 'application_number' &&
              applySteps[stepIndex].sections.includes(f.section),
          );
        const currentStepFields = getStepFields(safeStep);

        const validateStep = (stepIdx: number): boolean => {
          for (const f of getStepFields(stepIdx)) {
            const err = validateSingleField(f);
            if (err) {
              showToast({
                type: 'error',
                title: t('Please complete required details', 'कृपया आवश्यक विवरण भरें'),
                description: err,
              });
              return false;
            }
          }
          return true;
        };

        const validateUpToStep = (targetIdx: number): number | null => {
          for (let i = 0; i < targetIdx; i++) {
            if (!validateStep(i)) return i;
          }
          return null;
        };

        const isLastStep = safeStep === applySteps.length - 1;
        const selectedClassLabel =
          gradesQuery.data?.find((g) => g.id === formValues.applied_class)?.name ||
          formValues.applied_grade_label ||
          '—';
        const selectedSessionLabel =
          sessions.find((s) => s.id === formValues.academic_session)?.name || activeSession;
        const requiredDocsForCat = categoryDocuments.filter((entry) => entry.status === 'required');
        const checkedInCategoryCount = categoryDocuments.filter((entry) =>
          checkedDocs.includes(entry.doc.key),
        ).length;

        return (
          <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
            {/* Stepper serves directly as the single clean header (no redundant Back/title toolbar) */}
            <div className="w-full shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar rounded-[4px] border border-slate-200 bg-white px-3 py-2">
              {applySteps.map((stepDef, idx) => {
                const active = idx === safeStep;
                const completed = idx < safeStep;
                return (
                  <div key={stepDef.key} className="flex items-center gap-1.5 shrink-0 flex-1 min-w-[120px]">
                    <button
                      type="button"
                      onClick={() => {
                        if (idx <= safeStep) {
                          setApplyStep(idx);
                          return;
                        }
                        const firstInvalid = validateUpToStep(idx);
                        if (firstInvalid !== null) {
                          setApplyStep(firstInvalid);
                          return;
                        }
                        setApplyStep(idx);
                      }}
                      className={cn(
                        'flex items-center gap-2 px-2 py-1 rounded-[4px] border transition-colors cursor-pointer min-w-0',
                        active
                          ? 'bg-slate-100 border-slate-300 text-foreground'
                          : completed
                            ? 'border-transparent text-emerald-800 hover:bg-slate-50'
                            : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-slate-50',
                      )}
                    >
                      <span
                        className={cn(
                          'h-5 w-5 rounded-[3px] text-[11px] font-bold font-mono inline-flex items-center justify-center shrink-0',
                          active
                            ? 'bg-primary text-white'
                            : completed
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-100 text-slate-600 border border-slate-300',
                        )}
                      >
                        {completed ? <Check className="h-3 w-3" /> : idx + 1}
                      </span>
                      <span className={cn('text-xs truncate', active ? 'font-bold' : 'font-semibold')}>
                        {stepDef.title}
                      </span>
                    </button>
                    {idx < applySteps.length - 1 && (
                      <div className="flex-1 flex items-center justify-end min-w-[12px]">
                        <ChevronRight
                          className={cn(
                            'h-3.5 w-3.5 shrink-0',
                            completed ? 'text-emerald-600' : 'text-slate-300',
                          )}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
              <div className="flex items-center gap-2 shrink-0 pl-2 border-l border-slate-200">
                {convertingEnquiryNumber && (
                  <VFBadge variant="outline" className="rounded-[3px] text-[10px] font-mono shrink-0">
                    {convertingEnquiryNumber}
                  </VFBadge>
                )}
                <span className="text-[11px] font-mono font-semibold text-muted-foreground shrink-0">
                  {safeStep + 1}/{applySteps.length}
                </span>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
              <form
                id="admissions-fullpage-form"
                onSubmit={(e) => {
                  if (!isLastStep) {
                    e.preventDefault();
                    if (validateStep(safeStep)) setApplyStep(safeStep + 1);
                    return;
                  }
                  handleCreateSubmit(e);
                }}
                className="w-full space-y-2.5 pb-3"
              >
                {/* Full-Width Step Card */}
                <div className="w-full rounded-[4px] border border-slate-200 bg-white overflow-hidden">
                  <div className="px-3.5 py-2 bg-slate-50 border-b border-border flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                      {safeStep + 1}. {currentStepDef.title}
                    </span>
                    {isLastStep && (
                      <a
                        href={CBSE_ADMISSION_REFERENCE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                      >
                        {t('CBSE Rules', 'CBSE नियम')}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <div className="p-3.5 space-y-3.5">
                    {currentStepFields.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                        {currentStepFields.map(renderFieldInput)}
                      </div>
                    )}

                    {/* Final Step: Admission Category + Configurable CBSE Documents Checklist + Review */}
                    {isLastStep && (
                      <>
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-black uppercase tracking-wider text-foreground">
                              {t('Admission Category', 'प्रवेश श्रेणी')}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              {t(
                                'Document requirements update automatically per category.',
                                'दस्तावेज़ आवश्यकता श्रेणी के अनुसार स्वतः बदलती है।',
                              )}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {ADMISSION_CATEGORIES.map((cat) => {
                              const active = admissionCategory === cat.id;
                              return (
                                <button
                                  key={cat.id}
                                  type="button"
                                  onClick={() => {
                                    setAdmissionCategory(cat.id);
                                  }}
                                  className={cn(
                                    'h-8 px-3 rounded-[4px] border text-xs font-bold cursor-pointer transition-colors',
                                    active
                                      ? 'border-slate-900 bg-slate-900 text-white'
                                      : 'border-slate-200 bg-white text-muted-foreground hover:text-foreground hover:border-slate-400',
                                  )}
                                >
                                  {hi ? cat.labelHi : cat.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {categoryDocuments.length > 0 && (
                          <div className="space-y-2 pt-2 border-t border-border">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold text-foreground">
                                {t('Documents Checklist', 'दस्तावेज़ सूची')} ({checkedInCategoryCount}/{categoryDocuments.length})
                                {requiredDocsForCat.length > 0 && (
                                  <span className="ml-2 text-[11px] font-medium text-muted-foreground">
                                    · {requiredDocsForCat.length} {t('required', 'अनिवार्य')}
                                  </span>
                                )}
                              </span>
                              <div className="flex items-center gap-2.5">
                                <button
                                  type="button"
                                  className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                                  onClick={() =>
                                    setCheckedDocs((prev) =>
                                      Array.from(
                                        new Set([...prev, ...categoryDocuments.map((e) => e.doc.key)]),
                                      ),
                                    )
                                  }
                                >
                                  {t('Select All', 'सभी चुनें')}
                                </button>
                                <button
                                  type="button"
                                  className="text-[11px] font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                                  onClick={() => setCheckedDocs([])}
                                >
                                  {t('Clear', 'हटाएँ')}
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                              {categoryDocuments.map(({ doc: d, status, showCountersign }) => {
                                const checked = checkedDocs.includes(d.key);
                                const isReq = status === 'required';
                                const noteText = hi ? d.noteHi || d.note : d.note;
                                const csText = hi ? d.countersignNoteHi || d.countersignNote : d.countersignNote;
                                return (
                                  <div
                                    key={d.key}
                                    className={cn(
                                      'px-3 py-2.5 rounded-[4px] border flex flex-col gap-1.5',
                                      checked
                                        ? 'border-emerald-300 bg-emerald-50/30'
                                        : 'border-slate-200 bg-white',
                                    )}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <VFCheckbox
                                        label={`${hi ? d.labelHi : d.label}${isReq ? ' *' : ''}`}
                                        checked={checked}
                                        onChange={() =>
                                          setCheckedDocs((prev) =>
                                            prev.includes(d.key)
                                              ? prev.filter((x) => x !== d.key)
                                              : [...prev, d.key],
                                          )
                                        }
                                      />
                                      <VFBadge
                                        variant={isReq ? 'warning' : 'outline'}
                                        className="rounded-[3px] text-[9px] shrink-0"
                                      >
                                        {isReq ? t('Required', 'अनिवार्य') : t('Optional', 'वैकल्पिक')}
                                      </VFBadge>
                                    </div>
                                    {noteText && (
                                      <p className="text-[11px] text-muted-foreground leading-snug pl-6">
                                        {noteText}
                                      </p>
                                    )}
                                    {showCountersign && csText && (
                                      <p className="text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-[3px] px-2 py-1 ml-6 leading-snug">
                                        {csText}
                                      </p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div className="rounded-[4px] border border-slate-200 bg-slate-50/70 p-3 space-y-3 text-xs">
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Candidate', 'आवेदक')}</p>
                              <p className="font-bold text-foreground truncate">{formValues.candidate_name || '—'}</p>
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Date of Birth', 'जन्म तिथि')}</p>
                              <p className="font-bold font-mono text-foreground truncate">{formValues.date_of_birth || '—'}</p>
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Gender / Blood', 'लिंग / रक्त')}</p>
                              <p className="font-bold text-foreground truncate capitalize">
                                {(formValues.gender || '—')} · {(formValues.blood_group || '—')}
                              </p>
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Class', 'कक्षा')}</p>
                              <p className="font-bold text-foreground truncate">{selectedClassLabel}</p>
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Session', 'सत्र')}</p>
                              <p className="font-bold text-foreground truncate">{selectedSessionLabel}</p>
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Category', 'श्रेणी')}</p>
                              <p className="font-bold text-foreground truncate">
                                {(() => {
                                  const c = ADMISSION_CATEGORIES.find((x) => x.id === admissionCategory);
                                  return c ? (hi ? c.shortLabelHi : c.shortLabel) : '—';
                                })()}
                              </p>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2.5 border-t border-slate-200">
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Guardian', 'अभिभावक')}</p>
                              <p className="font-bold text-foreground truncate">{formValues.primary_guardian_name || '—'}</p>
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Phone', 'फ़ोन')}</p>
                              <p className="font-bold font-mono text-foreground truncate">{formValues.guardian_phone || '—'}</p>
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase text-muted-foreground">{t("Mother's Name", 'माता का नाम')}</p>
                              <p className="font-bold text-foreground truncate">{formValues.mother_name || '—'}</p>
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Quota / Religion', 'कोटा / धर्म')}</p>
                              <p className="font-bold text-foreground truncate">
                                {(formValues.category_quota || '—')} · {(formValues.religion || '—')}
                              </p>
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Prev. School', 'पिछला विद्यालय')}</p>
                              <p className="font-bold text-foreground truncate">{formValues.previous_school_name || '—'}</p>
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('City / PIN', 'शहर / पिन')}</p>
                              <p className="font-bold text-foreground truncate">
                                {[formValues.city, formValues.pincode].filter(Boolean).join(' · ') || '—'}
                              </p>
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Step Navigation Footer */}
                  <div className="px-3.5 py-2.5 bg-slate-50 border-t border-border flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {safeStep > 0 && (
                        <VFButton
                          size="sm"
                          type="button"
                          variant="outline"
                          className="h-8 rounded-[4px]"
                          leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setApplyStep(safeStep - 1);
                          }}
                        >
                          {t('Previous', 'पिछला')}
                        </VFButton>
                      )}
                      {isCreateDirty && (
                        <VFButton
                          size="sm"
                          type="button"
                          variant="ghost"
                          className="h-8 rounded-[4px] text-muted-foreground hover:text-foreground"
                          onClick={() => {
                            setFormValues(initialFormValues);
                            setPhotoPreview('');
                            setCheckedDocs([]);
                            setAdmissionCategory('fresh');
                            setConvertingEnquiryId(null);
                            setConvertingEnquiryNumber(null);
                            setApplyStep(0);
                          }}
                        >
                          {t('Reset', 'रीसेट')}
                        </VFButton>
                      )}
                    </div>

                    {isLastStep ? (
                      <VFButton
                        size="sm"
                        type="submit"
                        className="h-8 rounded-[4px] font-bold"
                        isLoading={createMutation.isPending}
                      >
                        {t('Submit Application', 'आवेदन जमा करें')}
                      </VFButton>
                    ) : (
                      <VFButton
                        size="sm"
                        type="button"
                        className="h-8 rounded-[4px] font-bold"
                        onClick={() => {
                          if (validateStep(safeStep)) setApplyStep(safeStep + 1);
                        }}
                      >
                        {t('Next Step', 'अगला चरण')}
                      </VFButton>
                    )}
                  </div>
                </div>
              </form>
            </div>
          </div>
        );
      })() : (
        <>
          {/* Unified Toolbar */}
          <VFPageToolbar>
            <div className="flex flex-wrap items-center gap-2.5">
              <VFSearchBar
                value={search}
                onChange={(val) => setSearch(val)}
                onSearch={(val) => setSearch(val)}
                placeholder={
                  tab === 'applications'
                    ? t('Search candidate, ref no., phone...', 'आवेदक, क्रमांक या फ़ोन खोजें...')
                    : t('Search enquiry, ref no., phone...', 'पूछताछ, क्रमांक या फ़ोन खोजें...')
                }
                className="w-56 sm:w-64"
              />
              {tab === 'applications' ? (
                <VFTabs
                  variant="pills"
                  activeTabId={appStageFilter}
                  onTabChange={(id) => setAppStageFilter(id as 'all' | PipelineColumn)}
                  items={[
                    { id: 'all', label: t('All', 'सभी'), badge: appStageCounts.all },
                    { id: 'pending', label: t('Pending', 'लंबित'), badge: appStageCounts.pending },
                    { id: 'approved', label: t('Approved', 'स्वीकृत'), badge: appStageCounts.approved },
                    { id: 'enrolled', label: t('Enrolled', 'नामांकित'), badge: appStageCounts.enrolled },
                  ]}
                />
              ) : (
                <VFTabs
                  variant="pills"
                  activeTabId={enquiryViewMode}
                  onTabChange={(id) => setEnquiryViewMode(id as 'funnel' | 'list')}
                  items={[
                    { id: 'funnel', label: t('Funnel Board', 'फ़नल बोर्ड'), icon: <LayoutGrid /> },
                    { id: 'list', label: t('All Enquiries', 'सभी पूछताछ'), icon: <List />, badge: enquiries.length },
                  ]}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isTeacherTaskOnly && !canTaskEnquiriesCreate && !canTaskEnquiriesEdit && (
                <VFBadge variant="outline" className="h-8 px-2.5 rounded-[4px] text-[11px] font-bold">
                  {t('View Only', 'केवल देखें')}
                </VFBadge>
              )}
              {tab === 'applications' && allowFullAdmissions && (
                <>
                  <VFButton
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-[4px]"
                    leftIcon={<Share2 className="h-3.5 w-3.5" />}
                    onClick={() => setDrawerMode('share')}
                  >
                    {t('Share', 'शेयर')}
                  </VFButton>
                  <VFButton
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-[4px]"
                    leftIcon={<Printer className="h-3.5 w-3.5" />}
                    onClick={handlePrintAdmissionForm}
                  >
                    {t('Print', 'प्रिंट')}
                  </VFButton>
                </>
              )}
              {tab === 'enquiries' && enquiryViewMode === 'funnel' && (() => {
                const closedCount = enquiries.filter((r) => normalizeEnquiryStatus(r.status) === 'CLOSED').length;
                return closedCount > 0 ? (
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-[4px] text-muted-foreground"
                    onClick={() => {
                      setEnquiryStatusFilter('CLOSED');
                      setEnquiryViewMode('list');
                    }}
                  >
                    {closedCount} {t('Closed', 'बंद')}
                  </VFButton>
                ) : null;
              })()}
              {tab === 'enquiries' && enquiryViewMode === 'list' && (
                <VFSelect
                  size="sm"
                  wrapperClassName="w-40"
                  value={enquiryStatusFilter}
                  onChange={(e) => setEnquiryStatusFilter(String(e.target.value) as 'all' | EnquiryStage)}
                  options={[
                    { value: 'all', label: t('All Stages', 'सभी चरण') },
                    ...ENQUIRY_FUNNEL_STEPS.map((s) => ({
                      value: s.key,
                      label: hi ? s.labelHi : s.labelEn,
                    })),
                    { value: 'CLOSED', label: t('Closed', 'बंद') },
                  ]}
                />
              )}
              {(tab === 'applications' ? allowFullAdmissions : canTaskEnquiriesCreate) && (
                <VFButton
                  size="sm"
                  className="h-8 rounded-[4px] font-bold"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => openCreateDrawer(tab === 'applications' ? 'application' : 'enquiry')}
                >
                  {tab === 'applications'
                    ? t('New Admission', 'नया प्रवेश फ़ॉर्म')
                    : t('New Enquiry', 'नई पूछताछ')}
                </VFButton>
              )}
            </div>
          </VFPageToolbar>

          {/* Main Content */}
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col gap-3">
            {isLoading ? (
              <div className="rounded-[4px] border border-slate-200 bg-white p-2.5">
                <VFLoadingTable rows={5} cols={tab === 'applications' ? 8 : 9} />
              </div>
            ) : tab === 'applications' ? (
              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2">
                {appsTotalCount > apps.length && (
                  <div className="px-3 py-1.5 rounded-[4px] border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 flex items-center justify-between gap-2">
                    <span>
                      {t(
                        `Showing latest ${apps.length} of ${appsTotalCount} applications. Use search to locate older records.`,
                        `${appsTotalCount} में से नवीनतम ${apps.length} आवेदन दिख रहे हैं। पुराने रिकॉर्ड खोजने हेतु सर्च करें।`,
                      )}
                    </span>
                    <span className="font-mono font-bold text-slate-900 shrink-0">
                      {apps.length}/{appsTotalCount}
                    </span>
                  </div>
                )}
                {filteredApps.length === 0 ? (
                  <div className="rounded-[4px] border border-slate-200 bg-white p-3">
                    <VFEmptyState
                      icon={<UserPlus className="h-5 w-5" />}
                      title={t('No admission applications found', 'कोई प्रवेश आवेदन नहीं मिला')}
                      description={t(
                        'Start a new admission form or adjust your search and stage filters.',
                        'नया प्रवेश फ़ॉर्म भरें या खोज/चरण फ़िल्टर बदलें।',
                      )}
                      primaryAction={{
                        label: t('New Admission', 'नया प्रवेश फ़ॉर्म'),
                        onClick: () => openCreateDrawer('application'),
                      }}
                    />
                  </div>
                ) : (
                  <VFTable>
                    <VFTableHead>
                      <VFTableRow>
                        <VFTableHeaderCell sticky={false}>{t('App No.', 'आवेदन क्र.')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false}>{t('Candidate', 'आवेदक')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false}>{t('Class', 'कक्षा')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false}>{t('Guardian', 'अभिभावक')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false}>{t('Phone', 'फ़ोन')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false}>{t('Stage', 'चरण')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false}>{t('Date', 'तिथि')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false} align="right">{t('Actions', 'कार्य')}</VFTableHeaderCell>
                      </VFTableRow>
                    </VFTableHead>
                    <VFTableBody>
                      {filteredApps.map((row) => {
                        const badge = STAGE_BADGE_MAP[row.stage || 'pending'] ?? STAGE_BADGE_MAP.pending;
                        const phoneVal = row.guardian_phone || row.phone || '';
                        const guardianVal = row.primary_guardian_name || row.guardian_name || '—';
                        return (
                          <VFTableRow
                            key={row.id}
                            className="cursor-pointer"
                            onClick={() => openDetailDrawer(row)}
                          >
                            <VFTableCell className="font-mono font-semibold whitespace-nowrap">
                              {row.application_number || '—'}
                            </VFTableCell>
                            <VFTableCell className="font-bold text-foreground">
                              {row.candidate_name}
                            </VFTableCell>
                            <VFTableCell className="whitespace-nowrap">
                              <VFBadge variant="outline" className="rounded-[3px] text-[10px]">
                                {row.applied_grade_label || '—'}
                              </VFBadge>
                            </VFTableCell>
                            <VFTableCell className="text-muted-foreground">{guardianVal}</VFTableCell>
                            <VFTableCell className="whitespace-nowrap">
                              {phoneVal ? (
                                <a
                                  href={`tel:${phoneVal}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1 font-mono text-primary hover:underline"
                                >
                                  <Phone className="h-3 w-3" />
                                  {phoneVal}
                                </a>
                              ) : (
                                '—'
                              )}
                            </VFTableCell>
                            <VFTableCell className="whitespace-nowrap">
                              <VFBadge variant={badge.variant} className="rounded-[3px] text-[10px]">
                                {hi ? badge.labelHi : badge.labelEn}
                              </VFBadge>
                            </VFTableCell>
                            <VFTableCell className="font-mono text-xs text-muted-foreground whitespace-nowrap">
                              {formatShortDate(row.created_at)}
                            </VFTableCell>
                            <VFTableCell align="right" className="whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {toPipelineColumn(row.stage) === 'pending' && (
                                  <VFButton
                                    size="sm"
                                    variant="primary"
                                    className="h-7 rounded-[4px] text-[11px] font-bold"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      triggerApprove(row);
                                    }}
                                  >
                                    {t('Approve', 'स्वीकृत करें')}
                                  </VFButton>
                                )}
                                <VFButton
                                  size="sm"
                                  variant="outline"
                                  className="h-7 rounded-[4px] text-[11px]"
                                  leftIcon={<Eye className="h-3 w-3" />}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openDetailDrawer(row);
                                  }}
                                >
                                  {row.stage === 'approved'
                                    ? t('Enroll', 'नामांकन')
                                    : t('Open', 'खोलें')}
                                </VFButton>
                              </div>
                            </VFTableCell>
                          </VFTableRow>
                        );
                      })}
                    </VFTableBody>
                  </VFTable>
                )}
              </div>
            ) : (
              <>
                {enquiriesTotalCount > enquiries.length && (
                  <div className="px-3 py-1.5 rounded-[4px] border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 flex items-center justify-between gap-2 shrink-0">
                    <span>
                      {t(
                        `Showing latest ${enquiries.length} of ${enquiriesTotalCount} enquiries. Use search to locate older leads.`,
                        `${enquiriesTotalCount} में से नवीनतम ${enquiries.length} पूछताछ दिख रही हैं।`,
                      )}
                    </span>
                    <span className="font-mono font-bold text-slate-900 shrink-0">
                      {enquiries.length}/{enquiriesTotalCount}
                    </span>
                  </div>
                )}
                {enquiryViewMode === 'funnel' ? (
                  <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 overflow-hidden">
                    {ENQUIRY_FUNNEL_STEPS.map((stepMeta, stepIdx) => {
                      const colItems = filteredEnquiries.filter(
                        (row) => normalizeEnquiryStatus(row.status) === stepMeta.key,
                      );
                      const nextStep =
                        stepIdx < 2 ? ENQUIRY_FUNNEL_STEPS[stepIdx + 1] : null;
                      const isOverEnq = dragOverEnquiryStage === stepMeta.key;
                      return (
                        <div
                          key={stepMeta.key}
                          onDragOver={(e) => {
                            if (!canTaskEnquiriesEdit || !draggedEnquiryId) return;
                            if (!allowFullAdmissions && stepMeta.key === 'CONVERTED') return;
                            e.preventDefault();
                            setDragOverEnquiryStage(stepMeta.key);
                          }}
                          onDragLeave={() => {
                            if (dragOverEnquiryStage === stepMeta.key) setDragOverEnquiryStage(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragOverEnquiryStage(null);
                            if (!canTaskEnquiriesEdit) return;
                            const droppedId = e.dataTransfer.getData('text/vf-enq-id') || draggedEnquiryId;
                            setDraggedEnquiryId(null);
                            if (!droppedId) return;
                            const moving = enquiries.find((r) => r.id === droppedId);
                            if (!moving || normalizeEnquiryStatus(moving.status) === stepMeta.key) return;
                            if (stepMeta.key === 'CONVERTED') {
                              if (!allowFullAdmissions) return;
                              openCreateDrawer('application', moving);
                              return;
                            }
                            enquiryStepMutation.mutate({ id: moving.id, payload: { status: stepMeta.key } });
                          }}
                          className={`rounded-[4px] border flex flex-col min-h-0 overflow-hidden transition-colors ${
                            isOverEnq ? 'border-primary bg-primary/5' : 'border-border bg-slate-50/70'
                          }`}
                        >
                          <div className="px-3 py-2 bg-white border-b border-border flex items-center justify-between shrink-0">
                            <VFBadge variant={stepMeta.variant} className="rounded-[3px] text-[10px] font-bold">
                              {hi ? stepMeta.labelHi : stepMeta.labelEn}
                            </VFBadge>
                            <span className="text-xs font-mono font-bold text-muted-foreground">
                              {colItems.length}
                            </span>
                          </div>

                          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-2.5 space-y-2">
                            {colItems.length === 0 ? (
                              <div className="p-3 text-center text-xs text-muted-foreground rounded-[4px] border border-dashed border-border bg-white/60">
                                {t('No enquiries in this step', 'इस चरण में कोई पूछताछ नहीं')}
                              </div>
                            ) : (
                              colItems.map((row) => (
                                <div
                                  key={row.id}
                                  draggable={canTaskEnquiriesEdit && stepMeta.key !== 'CONVERTED'}
                                  onDragStart={(e) => {
                                    e.dataTransfer.setData('text/vf-enq-id', row.id);
                                    e.dataTransfer.effectAllowed = 'move';
                                    setDraggedEnquiryId(row.id);
                                  }}
                                  onDragEnd={() => {
                                    setDraggedEnquiryId(null);
                                    setDragOverEnquiryStage(null);
                                  }}
                                  onClick={() => openEnquiryDetailDrawer(row)}
                                  className={`p-3 rounded-[4px] border bg-white hover:border-primary/60 transition-colors cursor-pointer space-y-2 shadow-xs ${
                                    draggedEnquiryId === row.id ? 'opacity-50 border-primary' : 'border-border'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 space-y-0.5">
                                      <p className="text-xs font-black text-foreground truncate">
                                        {row.candidate_name}
                                      </p>
                                      <p className="text-[11px] font-mono text-muted-foreground">
                                        {row.enquiry_number || '—'}
                                      </p>
                                      <p className="text-[10px] text-slate-500">
                                        {row.source || 'Walk-In'}
                                      </p>
                                    </div>
                                    <VFBadge variant="outline" className="rounded-[3px] text-[10px] shrink-0">
                                      {row.applied_grade_label || '—'}
                                    </VFBadge>
                                  </div>

                                  {row.next_follow_up_date && (
                                    <p className="text-[11px] font-mono text-amber-700 flex items-center gap-1">
                                      <Calendar className="h-3 w-3 shrink-0" />
                                      {t('Follow-up:', 'फ़ॉलो-अप:')} {row.next_follow_up_date}
                                    </p>
                                  )}

                                  <div className="pt-2 border-t border-border/70 flex items-center justify-between gap-2 text-[11px]">
                                    <span className="text-muted-foreground truncate">
                                      {row.guardian_name || '—'}
                                    </span>
                                    {row.phone && (
                                      <a
                                        href={`tel:${row.phone}`}
                                        onClick={(e) => e.stopPropagation()}
                                        className="inline-flex items-center gap-1 font-mono font-semibold text-primary hover:underline shrink-0"
                                      >
                                        <Phone className="h-3 w-3" />
                                        {row.phone}
                                      </a>
                                    )}
                                  </div>

                                  {stepMeta.key !== 'CONVERTED' &&
                                    ((canTaskEnquiriesEdit && nextStep) || allowFullAdmissions) && (
                                      <div className="flex items-center gap-1.5 pt-1">
                                        {canTaskEnquiriesEdit && nextStep && (
                                          <VFButton
                                            size="sm"
                                            variant="outline"
                                            className="h-7 flex-1 rounded-[4px] text-[11px]"
                                            disabled={enquiryStepMutation.isPending}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              enquiryStepMutation.mutate({
                                                id: row.id,
                                                payload: { status: nextStep.key },
                                              });
                                            }}
                                          >
                                            {t('Next Step', 'अगला चरण')}
                                          </VFButton>
                                        )}
                                        {allowFullAdmissions && (
                                          <VFButton
                                            size="sm"
                                            variant="primary"
                                            className="h-7 flex-1 rounded-[4px] text-[11px] font-bold"
                                            rightIcon={<ArrowRight className="h-3 w-3" />}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openCreateDrawer('application', row);
                                            }}
                                          >
                                            {t('Convert', 'आवेदन बनाएँ')}
                                          </VFButton>
                                        )}
                                      </div>
                                    )}
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                    {filteredEnquiries.length === 0 ? (
                      <div className="rounded-[4px] border border-border bg-white p-3">
                        <VFEmptyState
                          icon={<UserPlus className="h-5 w-5" />}
                          title={t('No enquiries found', 'कोई पूछताछ नहीं मिली')}
                          description={t(
                            'Log walk-in or phone enquiries and guide them through the funnel into new admissions.',
                            'वॉक-इन या फ़ोन पूछताछ दर्ज करें और फ़नल चरणों के माध्यम से प्रवेश आवेदन में बदलें।',
                          )}
                        />
                      </div>
                    ) : (
                      <VFTable>
                        <VFTableHead>
                          <VFTableRow>
                            <VFTableHeaderCell sticky={false}>{t('Enquiry No.', 'क्रमांक')}</VFTableHeaderCell>
                            <VFTableHeaderCell sticky={false}>{t('Candidate', 'आवेदक')}</VFTableHeaderCell>
                            <VFTableHeaderCell sticky={false}>{t('Class', 'कक्षा')}</VFTableHeaderCell>
                            <VFTableHeaderCell sticky={false}>{t('Guardian', 'अभिभावक')}</VFTableHeaderCell>
                            <VFTableHeaderCell sticky={false}>{t('Phone', 'फ़ोन')}</VFTableHeaderCell>
                            <VFTableHeaderCell sticky={false}>{t('Source', 'स्रोत')}</VFTableHeaderCell>
                            <VFTableHeaderCell sticky={false}>{t('Follow-Up', 'फ़ॉलो-अप')}</VFTableHeaderCell>
                            <VFTableHeaderCell sticky={false}>{t('Funnel Step', 'फ़नल चरण')}</VFTableHeaderCell>
                            <VFTableHeaderCell sticky={false} align="right">{t('Action', 'कार्य')}</VFTableHeaderCell>
                          </VFTableRow>
                        </VFTableHead>
                        <VFTableBody>
                          {filteredEnquiries.map((row) => {
                            const st = normalizeEnquiryStatus(row.status);
                            const meta = ENQUIRY_STATUS_META[st];
                            return (
                              <VFTableRow
                                key={row.id}
                                className="cursor-pointer"
                                onClick={() => openEnquiryDetailDrawer(row)}
                              >
                                <VFTableCell className="font-mono font-semibold whitespace-nowrap">
                                  {row.enquiry_number || '—'}
                                </VFTableCell>
                                <VFTableCell className="font-bold text-foreground">
                                  {row.candidate_name}
                                </VFTableCell>
                                <VFTableCell className="whitespace-nowrap">
                                  <VFBadge variant="outline" className="rounded-[3px] text-[10px]">
                                    {row.applied_grade_label || '—'}
                                  </VFBadge>
                                </VFTableCell>
                                <VFTableCell className="text-muted-foreground">
                                  {row.guardian_name || '—'}
                                </VFTableCell>
                                <VFTableCell className="whitespace-nowrap">
                                  {row.phone ? (
                                    <a
                                      href={`tel:${row.phone}`}
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1 font-mono text-primary hover:underline"
                                    >
                                      <Phone className="h-3 w-3" />
                                      {row.phone}
                                    </a>
                                  ) : (
                                    '—'
                                  )}
                                </VFTableCell>
                                <VFTableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                  {row.source || 'Walk-In'}
                                </VFTableCell>
                                <VFTableCell className="font-mono text-xs text-muted-foreground whitespace-nowrap">
                                  {row.next_follow_up_date || '—'}
                                </VFTableCell>
                                <VFTableCell className="whitespace-nowrap">
                                  <VFBadge variant={meta.variant} className="rounded-[3px] text-[10px]">
                                    {hi ? meta.labelHi : meta.labelEn}
                                  </VFBadge>
                                </VFTableCell>
                                <VFTableCell align="right" className="whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <VFButton
                                      size="sm"
                                      variant="outline"
                                      className="h-7 rounded-[4px] text-[11px]"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openEnquiryDetailDrawer(row);
                                      }}
                                    >
                                      {t('Steps', 'चरण')}
                                    </VFButton>
                                    {allowFullAdmissions && st !== 'CONVERTED' && st !== 'CLOSED' && (
                                      <VFButton
                                        size="sm"
                                        variant="primary"
                                        className="h-7 rounded-[4px] text-[11px] font-bold"
                                        rightIcon={<ArrowRight className="h-3 w-3" />}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openCreateDrawer('application', row);
                                        }}
                                      >
                                        {t('Convert', 'आवेदन बनाएँ')}
                                      </VFButton>
                                    )}
                                  </div>
                                </VFTableCell>
                              </VFTableRow>
                            );
                          })}
                        </VFTableBody>
                      </VFTable>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}

      {/* SINGLE REUSED DRAWER (Switches smoothly between Create / Configure / Detail / Share — NEVER stacked!) */}
      <VFDrawer
        isOpen={drawerMode !== null}
        onClose={requestCloseDrawer}
        title={drawerTitle}
        description={drawerDescription}
        className={drawerMode === 'share' ? 'max-w-2xl' : 'max-w-3xl'}
        bodyClassName="p-3.5 bg-slate-50/40"
        headerActions={
          drawerMode === 'create' && allowFullAdmissions ? (
            <VFButton
              variant="outline"
              size="sm"
              className="h-7 rounded-[4px] text-[11px]"
              leftIcon={<SlidersHorizontal className="h-3 w-3" />}
              onClick={() => openConfigDrawer(true)}
            >
              {t('Fields & Docs', 'फ़ील्ड सेट करें')}
            </VFButton>
          ) : undefined
        }
        footerActions={
          drawerMode === 'share' ? (
            <div className="flex items-center justify-between gap-2 w-full">
              <VFButton
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                leftIcon={<Printer className="h-3.5 w-3.5" />}
                onClick={handlePrintAdmissionForm}
              >
                {t('Print / Save PDF', 'PDF प्रिंट करें')}
              </VFButton>
              <VFButton size="sm" className="rounded-[4px] font-bold" onClick={closeDrawer}>
                {t('Done', 'पूर्ण')}
              </VFButton>
            </div>
          ) : drawerMode === 'config' ? (
            <div className="flex items-center justify-between w-full gap-2">
              <VFButton
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px]"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={async () => {
                  const [okFields, okDocs] = await Promise.all([resetFormConfig(), resetDocConfig()]);
                  if (okFields && okDocs) {
                    showToast({
                      type: 'info',
                      title: t('Defaults restored', 'डिफ़ॉल्ट सेटिंग्स पुनर्स्थापित'),
                    });
                  }
                }}
              >
                {t('Reset Defaults', 'डिफ़ॉल्ट रीसेट करें')}
              </VFButton>
              <div className="flex items-center gap-2">
                <VFButton
                  variant="outline"
                  size="sm"
                  className="rounded-[4px]"
                  leftIcon={<Printer className="h-3.5 w-3.5" />}
                  onClick={handlePrintAdmissionForm}
                >
                  {t('Print Blank Form', 'फ़ॉर्म प्रिंट करें')}
                </VFButton>
                <VFButton
                  size="sm"
                  className="rounded-[4px] font-bold"
                  onClick={() => {
                    if (returnToMode === 'create') setDrawerMode('create');
                    else closeDrawer();
                  }}
                >
                  {returnToMode === 'create' ? t('Back to Form', 'फ़ॉर्म पर लौटें') : t('Done', 'पूर्ण')}
                </VFButton>
              </div>
            </div>
          ) : drawerMode === 'create' ? (
            <div className="flex items-center justify-end gap-2 w-full">
              <VFButton variant="outline" size="sm" className="rounded-[4px]" onClick={requestCloseDrawer}>
                {t('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                size="sm"
                type="submit"
                form="admissions-create-form"
                className="rounded-[4px] font-bold"
                disabled={
                  createMutation.isPending ||
                  (createMode === 'application' ? !allowFullAdmissions : !canTaskEnquiriesCreate)
                }
              >
                {createMutation.isPending
                  ? t('Saving...', 'सेव हो रहा है...')
                  : createMode === 'application'
                    ? t('Submit Application', 'आवेदन जमा करें')
                    : t('Save Enquiry', 'पूछताछ सेव करें')}
              </VFButton>
            </div>
          ) : drawerMode === 'enquiry-detail' && selectedEnquiry ? (
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-2">
                {canTaskEnquiriesEdit &&
                  normalizeEnquiryStatus(selectedEnquiry.status) !== 'CLOSED' &&
                  normalizeEnquiryStatus(selectedEnquiry.status) !== 'CONVERTED' && (
                    <VFButton
                      variant="outline"
                      size="sm"
                      className="rounded-[4px] text-destructive"
                      disabled={enquiryStepMutation.isPending}
                      onClick={() => setCloseEnquiryTarget(selectedEnquiry)}
                    >
                      {t('Close Lead', 'पूछताछ बंद करें')}
                    </VFButton>
                  )}
                {!canTaskEnquiriesEdit && (
                  <VFBadge variant="outline" className="h-8 px-2.5 rounded-[4px] text-[11px] font-bold">
                    {t('View Only', 'केवल देखें')}
                  </VFBadge>
                )}
              </div>
              <div className="flex items-center gap-2">
                {canTaskEnquiriesEdit ? (
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="rounded-[4px] font-bold"
                    isLoading={enquiryStepMutation.isPending}
                    onClick={() =>
                      enquiryStepMutation.mutate({
                        id: selectedEnquiry.id,
                        payload: {
                          status: enquiryStatusDraft,
                          follow_up_notes: enquiryNotesDraft,
                          next_follow_up_date: enquiryNextDateDraft || null,
                        },
                      })
                    }
                  >
                    {t('Save Step', 'चरण सहेजें')}
                  </VFButton>
                ) : (
                  <VFButton variant="outline" size="sm" className="rounded-[4px]" onClick={closeDrawer}>
                    {t('Close', 'बंद करें')}
                  </VFButton>
                )}
                {allowFullAdmissions && normalizeEnquiryStatus(selectedEnquiry.status) !== 'CONVERTED' && (
                  <VFButton
                    size="sm"
                    className="rounded-[4px] font-bold"
                    rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                    onClick={() => openCreateDrawer('application', selectedEnquiry)}
                  >
                    {t('Convert to Admission', 'प्रवेश आवेदन बनाएँ')}
                  </VFButton>
                )}
              </div>
            </div>
          ) : drawerMode === 'detail' && selectedCandidate ? (
            <div className="flex items-center justify-end gap-2 w-full">
              {toPipelineColumn(selectedCandidate.stage) === 'pending' && (
                <VFButton
                  size="sm"
                  className="rounded-[4px] font-bold"
                  disabled={stageMutation.isPending}
                  onClick={() => triggerApprove(selectedCandidate)}
                >
                  {t('Approve Application', 'आवेदन स्वीकृत करें')}
                </VFButton>
              )}
              {selectedCandidate.stage === 'approved' && (
                <VFButton
                  size="sm"
                  className="rounded-[4px] font-bold"
                  disabled={stageMutation.isPending}
                  onClick={() => triggerEnroll(selectedCandidate)}
                >
                  {t('Enroll Student', 'नामांकन करें')}
                </VFButton>
              )}
              {toPipelineColumn(selectedCandidate.stage) !== 'pending' &&
                selectedCandidate.stage !== 'approved' && (
                  <VFButton variant="outline" size="sm" className="rounded-[4px]" onClick={closeDrawer}>
                    {t('Done', 'पूर्ण')}
                  </VFButton>
                )}
            </div>
          ) : undefined
        }
      >
        {drawerMode === 'share' && (
          <div className="space-y-2.5">
            <div className="rounded-[4px] border border-border bg-white p-2.5 space-y-2">
              <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
                {t('Direct Form Link', 'सीधा फ़ॉर्म लिंक')}
              </p>
              <div className="flex items-center gap-2">
                <VFInput
                  value={shareUrl}
                  readOnly
                  className="font-mono text-xs bg-slate-50"
                />
                <VFButton
                  size="sm"
                  className="h-9 rounded-[4px] font-bold shrink-0"
                  leftIcon={
                    copiedKey === 'link' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )
                  }
                  onClick={() => void handleCopyText(shareUrl, 'link')}
                >
                  {copiedKey === 'link' ? t('Copied', 'कॉपी हुआ') : t('Copy Link', 'लिंक कॉपी')}
                </VFButton>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {t(
                  'Opens the admission application form directly for authorized staff. For parents/guardians, share the message below or attach the printed A4 PDF.',
                  'यह लिंक अधिकृत स्टाफ़ के लिए सीधे प्रवेश फ़ॉर्म खोलता है। अभिभावकों के लिए नीचे का संदेश या प्रिंट की गई A4 PDF भेजें।',
                )}
              </p>
            </div>

            <div className="rounded-[4px] border border-border bg-white p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
                  {t('Shareable Message & Document Checklist', 'संदेश व दस्तावेज़ सूची')}
                </p>
                <VFButton
                  variant="outline"
                  size="sm"
                  className="h-7 rounded-[4px] text-[11px]"
                  leftIcon={
                    copiedKey === 'message' ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )
                  }
                  onClick={() => void handleCopyText(shareMessage, 'message')}
                >
                  {copiedKey === 'message' ? t('Copied', 'कॉपी हुआ') : t('Copy Message', 'संदेश कॉपी')}
                </VFButton>
              </div>
              <VFTextarea value={shareMessage} readOnly rows={8} className="text-xs bg-slate-50" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(shareMessage)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 rounded-[4px] border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  {t('Share on WhatsApp', 'WhatsApp पर भेजें')}
                </a>
                <a
                  href={`mailto:?subject=${encodeURIComponent(`${schoolName} - ${formDesign.formTitle}`)}&body=${encodeURIComponent(shareMessage)}`}
                  className="h-9 px-3 rounded-[4px] border border-border bg-white text-foreground hover:bg-slate-50 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Mail className="h-3.5 w-3.5" />
                  {t('Share via Email', 'ईमेल द्वारा भेजें')}
                </a>
              </div>
            </div>

            <div className="rounded-[4px] border border-border bg-white p-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-foreground">
                  {t('Printable Blank A4 Form', 'प्रिंट करने योग्य खाली A4 फ़ॉर्म')}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {t('Current layout:', 'वर्तमान लेआउट:')}{' '}
                  <span className="font-semibold text-foreground uppercase">{formDesign.templateId}</span>{' '}
                  · {formDesign.pageMode === '1' ? t('1 Full A4 Page', '1 पूर्ण A4 पृष्ठ') : t('2 Full A4 Pages', '2 पूर्ण A4 पृष्ठ')}
                </p>
              </div>
              <VFButton
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px]"
                leftIcon={<LayoutTemplate className="h-3.5 w-3.5" />}
                onClick={() => {
                  closeDrawer();
                  setViewMode('designer');
                }}
              >
                {t('Customize Template', 'टेम्पलेट बदलें')}
              </VFButton>
            </div>
          </div>
        )}

        {drawerMode === 'config' && (
          <AdmissionsFieldConfigBody
            config={formConfig}
            onSave={setFormConfig}
            documents={docConfig}
            onSaveDocuments={setDocConfig}
            initialTarget={tab === 'applications' ? 'application' : 'enquiry'}
          />
        )}

        {drawerMode === 'create' && (
          <form id="admissions-create-form" onSubmit={handleCreateSubmit} className="space-y-2.5">
            {formSections.map((sec) => {
              const fields = activeFormFields.filter((f) => f.section === sec.key);
              if (fields.length === 0) return null;
              return (
                <div key={sec.key} className="rounded-[4px] border border-border bg-white overflow-hidden">
                  <div className="px-4 py-2 bg-slate-50 border-b border-border text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {sec.title}
                  </div>
                  <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {fields.map(renderFieldInput)}
                  </div>
                </div>
              );
            })}

            {createMode === 'application' && categoryDocuments.length > 0 && (
              <div className="rounded-[4px] border border-slate-200 bg-white overflow-hidden">
                <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  <span>
                    {t('Documents Checklist', 'दस्तावेज़ सूची')} (
                    {categoryDocuments.filter((e) => checkedDocs.includes(e.doc.key)).length}/{categoryDocuments.length})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="text-[10px] font-bold text-primary hover:underline cursor-pointer normal-case"
                      onClick={() =>
                        setCheckedDocs((prev) =>
                          Array.from(new Set([...prev, ...categoryDocuments.map((e) => e.doc.key)])),
                        )
                      }
                    >
                      {t('Select All', 'सभी चुनें')}
                    </button>
                    <button
                      type="button"
                      className="text-[10px] font-bold text-muted-foreground hover:text-foreground cursor-pointer normal-case"
                      onClick={() => setCheckedDocs([])}
                    >
                      {t('Clear', 'हटाएँ')}
                    </button>
                  </div>
                </div>
                <div className="px-3 pt-2.5 flex flex-wrap gap-1.5">
                  {ADMISSION_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setAdmissionCategory(cat.id)}
                      className={cn(
                        'h-7 px-2.5 rounded-[4px] border text-[11px] font-bold cursor-pointer transition-colors',
                        admissionCategory === cat.id
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {hi ? cat.shortLabelHi : cat.shortLabel}
                    </button>
                  ))}
                </div>
                <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {categoryDocuments.map(({ doc: d, status, showCountersign }) => {
                    const checked = checkedDocs.includes(d.key);
                    const isReq = status === 'required';
                    return (
                      <div
                        key={d.key}
                        className={cn(
                          'px-3 py-2 rounded-[4px] border flex flex-col gap-1',
                          checked ? 'border-emerald-300 bg-emerald-50/30' : 'border-slate-200 bg-white',
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <VFCheckbox
                            label={`${hi ? d.labelHi : d.label}${isReq ? ' *' : ''}`}
                            checked={checked}
                            onChange={() =>
                              setCheckedDocs((prev) =>
                                prev.includes(d.key) ? prev.filter((x) => x !== d.key) : [...prev, d.key],
                              )
                            }
                          />
                          {showCountersign && (
                            <VFBadge variant="warning" className="rounded-[3px] text-[9px] shrink-0">
                              {t('Countersign', 'प्रतिहस्ताक्षर')}
                            </VFBadge>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </form>
        )}

        {drawerMode === 'detail' && selectedCandidate && (
          <div className="space-y-2.5">
            {/* Concise Journey Stepper */}
            <div className="rounded-[4px] border border-border bg-white px-3.5 py-2.5 flex items-center gap-2">
              {selectedCandidate.stage === 'rejected' ? (
                <VFBadge variant="danger" className="rounded-[3px] text-[11px]">
                  {t('Application Rejected', 'आवेदन अस्वीकृत')}
                </VFBadge>
              ) : (
                columns.map((st, idx) => {
                  const colNow = toPipelineColumn(selectedCandidate.stage);
                  const currentIdx = colNow === 'rejected' ? -1 : columns.indexOf(colNow);
                  const reached = idx <= currentIdx;
                  const isCurrent = idx === currentIdx;
                  const meta = STAGE_BADGE_MAP[st];
                  return (
                    <div key={st} className="flex-1 flex items-center gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={cn(
                            'h-5 w-5 rounded-[3px] text-[10px] font-bold font-mono inline-flex items-center justify-center shrink-0',
                            isCurrent
                              ? 'bg-primary text-white'
                              : reached
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-100 text-slate-500 border border-slate-300',
                          )}
                        >
                          {reached && !isCurrent ? <Check className="h-3 w-3" /> : idx + 1}
                        </span>
                        <span
                          className={cn(
                            'text-xs truncate',
                            isCurrent
                              ? 'font-bold text-foreground'
                              : reached
                                ? 'font-semibold text-emerald-800'
                                : 'font-medium text-muted-foreground',
                          )}
                        >
                          {hi ? meta.labelHi : meta.labelEn}
                        </span>
                      </div>
                      {idx < columns.length - 1 && (
                        <ChevronRight
                          className={cn(
                            'h-3.5 w-3.5 ml-auto shrink-0',
                            idx < currentIdx ? 'text-emerald-600' : 'text-slate-300',
                          )}
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Full Captured Profile */}
            <div className="rounded-[4px] border border-slate-200 bg-white overflow-hidden">
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                {t('Candidate & Guardian Dossier', 'आवेदक व अभिभावक विवरण')}
              </div>
              <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Guardian', 'अभिभावक')}</p>
                  <p className="font-bold text-foreground mt-0.5">{selectedCandidate.primary_guardian_name || '—'}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Relation', 'संबंध')}</p>
                  <p className="font-semibold text-foreground capitalize mt-0.5">
                    {selectedCandidate.primary_guardian_relation || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Phone', 'फ़ोन')}</p>
                  {selectedCandidate.guardian_phone ? (
                    <a
                      href={`tel:${selectedCandidate.guardian_phone}`}
                      className="inline-flex items-center gap-1 font-mono font-bold text-primary hover:underline mt-0.5"
                    >
                      <Phone className="h-3 w-3" />
                      {selectedCandidate.guardian_phone}
                    </a>
                  ) : (
                    <p className="text-foreground mt-0.5">—</p>
                  )}
                </div>
                {selectedCandidate.admission_number && (
                  <div>
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Admission No.', 'प्रवेश क्र.')}</p>
                    <p className="font-mono font-bold text-emerald-800 mt-0.5">{selectedCandidate.admission_number}</p>
                  </div>
                )}
                {selectedCandidate.guardian_email && (
                  <div>
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Email', 'ईमेल')}</p>
                    <p className="font-semibold text-foreground break-all mt-0.5">{selectedCandidate.guardian_email}</p>
                  </div>
                )}
                {selectedCandidate.date_of_birth && (
                  <div>
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Date of Birth', 'जन्म तिथि')}</p>
                    <p className="font-semibold text-foreground font-mono mt-0.5">{selectedCandidate.date_of_birth}</p>
                  </div>
                )}
                {selectedCandidate.blood_group && (
                  <div>
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Blood Group', 'रक्त समूह')}</p>
                    <p className="font-semibold text-foreground mt-0.5">{selectedCandidate.blood_group}</p>
                  </div>
                )}
                {selectedCandidate.category_quota && (
                  <div>
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Category', 'श्रेणी')}</p>
                    <p className="font-semibold text-foreground mt-0.5">{selectedCandidate.category_quota}</p>
                  </div>
                )}
                {selectedCandidate.previous_school_name && (
                  <div className="col-span-2">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Previous School', 'पिछला विद्यालय')}</p>
                    <p className="font-semibold text-foreground mt-0.5">{selectedCandidate.previous_school_name}</p>
                  </div>
                )}
                {selectedCandidate.previous_score_pct !== null &&
                  selectedCandidate.previous_score_pct !== undefined &&
                  selectedCandidate.previous_score_pct !== '' && (
                    <div>
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Score (%)', 'अंक (%)')}</p>
                      <p className="font-mono font-semibold text-foreground mt-0.5">{selectedCandidate.previous_score_pct}%</p>
                    </div>
                  )}
                {selectedCandidate.address && (
                  <div className="col-span-2">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Address', 'पता')}</p>
                    <p className="font-semibold text-foreground mt-0.5">{selectedCandidate.address}</p>
                  </div>
                )}
                {selectedCandidate.city && (
                  <div>
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('City', 'शहर')}</p>
                    <p className="font-semibold text-foreground mt-0.5">{selectedCandidate.city}</p>
                  </div>
                )}
                {selectedCandidate.decision_remarks && (
                  <div className="col-span-full pt-2 border-t border-slate-200">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">
                      {t('Checklist & Remarks', 'दस्तावेज़ चेकलिस्ट व टिप्पणी')}
                    </p>
                    <p className="text-foreground whitespace-pre-wrap mt-0.5">
                      {selectedCandidate.decision_remarks}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Uploaded Documents Panel (GET/POST /admissions/applications/:id/documents/) */}
            <div className="rounded-[4px] border border-slate-200 bg-white overflow-hidden">
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1.5">
                  <FileText className="h-3 w-3" />
                  {t('Uploaded Documents', 'अपलोड किए गए दस्तावेज़')} ({appDocsQuery.data?.items.length ?? 0})
                </span>
                {appDocsQuery.data && appDocsQuery.data.count > appDocsQuery.data.items.length && (
                  <span className="text-[10px] font-mono text-muted-foreground">
                    {appDocsQuery.data.items.length}/{appDocsQuery.data.count}
                  </span>
                )}
              </div>
              <div className="p-3 space-y-2.5">
                {appDocsQuery.isPending ? (
                  <p className="text-xs text-muted-foreground">{t('Loading documents...', 'दस्तावेज़ लोड हो रहे हैं...')}</p>
                ) : appDocsQuery.isError ? (
                  <p className="text-xs text-destructive">
                    {t('Could not load uploaded documents.', 'दस्तावेज़ लोड नहीं हो सके।')}
                  </p>
                ) : (appDocsQuery.data?.items.length ?? 0) === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t('No files uploaded for this application yet.', 'इस आवेदन के लिए अभी कोई फ़ाइल अपलोड नहीं है।')}
                  </p>
                ) : (
                  <VFTable containerClassName="border border-slate-200 rounded-[4px]">
                    <VFTableHead>
                      <VFTableRow>
                        <VFTableHeaderCell sticky={false}>{t('Document Type', 'प्रकार')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false}>{t('File', 'फ़ाइल')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false}>{t('Status', 'स्थिति')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false} align="right">{t('Action', 'कार्य')}</VFTableHeaderCell>
                      </VFTableRow>
                    </VFTableHead>
                    <VFTableBody>
                      {appDocsQuery.data!.items.map((doc) => {
                        const downloadUrl = doc.stored_file?.download?.url;
                        return (
                          <VFTableRow key={doc.id}>
                            <VFTableCell className="text-xs font-semibold text-foreground">
                              {doc.document_type}
                            </VFTableCell>
                            <VFTableCell className="text-xs text-muted-foreground max-w-[200px] truncate">
                              {doc.stored_file?.original_name || '—'}
                            </VFTableCell>
                            <VFTableCell className="whitespace-nowrap">
                              <VFBadge
                                variant={
                                  doc.verification_status === 'VERIFIED'
                                    ? 'success'
                                    : doc.verification_status === 'REJECTED'
                                      ? 'danger'
                                      : 'outline'
                                }
                                className="rounded-[3px] text-[10px]"
                              >
                                {doc.verification_status}
                              </VFBadge>
                            </VFTableCell>
                            <VFTableCell align="right" className="whitespace-nowrap">
                              {downloadUrl ? (
                                <a
                                  href={downloadUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                                >
                                  <Download className="h-3 w-3" />
                                  {t('Open', 'खोलें')}
                                </a>
                              ) : (
                                <span className="text-[11px] text-muted-foreground">—</span>
                              )}
                            </VFTableCell>
                          </VFTableRow>
                        );
                      })}
                    </VFTableBody>
                  </VFTable>
                )}

                <div className="pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-5">
                    <VFSelect
                      size="sm"
                      label={t('Document Type', 'दस्तावेज़ प्रकार')}
                      value={uploadDocType}
                      onChange={(e) => setUploadDocType(String(e.target.value))}
                      options={[
                        ...docConfig.map((d) => ({
                          value: d.key,
                          label: hi ? d.labelHi : d.label,
                        })),
                        { value: 'other', label: t('Other Document', 'अन्य दस्तावेज़') },
                      ]}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <VFInput
                      label={t('Remarks (Optional)', 'टिप्पणी (वैकल्पिक)')}
                      value={uploadDocRemarks}
                      onChange={(e) => setUploadDocRemarks(e.target.value)}
                      placeholder={t('Countersigned / self-attested', 'प्रतिहस्ताक्षरित / स्व-सत्यापित')}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      ref={uploadDocInputRef}
                      type="file"
                      className="hidden"
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file || !selectedCandidate) return;
                        const matched = docConfig.find((d) => d.key === uploadDocType);
                        const label = matched ? matched.label : uploadDocType;
                        uploadDocMutation.mutate({
                          applicationId: selectedCandidate.id,
                          file,
                          documentType: label,
                          remarks: uploadDocRemarks,
                        });
                      }}
                    />
                    <VFButton
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 w-full rounded-[4px]"
                      isLoading={uploadDocMutation.isPending}
                      leftIcon={<Upload className="h-3.5 w-3.5" />}
                      onClick={() => uploadDocInputRef.current?.click()}
                    >
                      {t('Upload File', 'फ़ाइल अपलोड')}
                    </VFButton>
                  </div>
                </div>
              </div>
            </div>

            {selectedCandidate.stage === 'approved' && (
              <div className="p-3 rounded-[4px] border border-border bg-white space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-black uppercase tracking-wider text-foreground">
                    {t('Complete Enrollment Details', 'नामांकन विवरण पूर्ण करें')}
                  </p>
                  <VFBadge variant="outline" className="rounded-[3px] text-[10px]">
                    {t('Admission Register Ready', 'प्रवेश रजिस्टर हेतु तैयार')}
                  </VFBadge>
                </div>
                <VFInput
                  label={t('Admission Number (Optional)', 'प्रवेश क्रमांक (वैकल्पिक)')}
                  description={t(
                    'Leave blank to allot the next successive admission number (ADM-YYYY-NNNN) automatically.',
                    'अगला क्रमिक प्रवेश क्रमांक (ADM-YYYY-NNNN) स्वतः आवंटित करने हेतु खाली छोड़ें।',
                  )}
                  value={admissionNumber}
                  onChange={(e) => setAdmissionNumber(e.target.value)}
                  placeholder={t('Auto-generated if blank (e.g. ADM-2026-0001)', 'खाली छोड़ने पर स्वतः बनेगा')}
                />
                {availableSections.length > 0 && (
                  <VFSelect
                    label={t('Assign Section *', 'अनुभाग चुनें *')}
                    value={sectionId}
                    onChange={(e) => setSectionId(String(e.target.value))}
                    options={[
                      { value: '', label: t('Select section', 'अनुभाग चुनें') },
                      ...availableSections.map((s) => ({
                        value: s.id,
                        label: `${t('Section', 'सेक्शन')} ${s.name}`,
                      })),
                    ]}
                  />
                )}
                <VFInput
                  label={t('House (Optional)', 'सदन (वैकल्पिक)')}
                  value={houseName}
                  onChange={(e) => setHouseName(e.target.value)}
                  placeholder="Ashoka House"
                />
              </div>
            )}

            {selectedCandidate.stage === 'enrolled' && (
              <div className="p-3.5 rounded-[4px] border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {t(
                  'This candidate has been officially enrolled as a student.',
                  'यह आवेदक आधिकारिक रूप से छात्र के रूप में नामांकित हो चुका है।',
                )}
              </div>
            )}
          </div>
        )}
        {drawerMode === 'enquiry-detail' && selectedEnquiry && (
          <div className="space-y-2.5">
            {/* Concise 4-Step Enquiry Funnel Stepper */}
            <div className="rounded-[4px] border border-border bg-white px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {ENQUIRY_FUNNEL_STEPS.map((st, idx) => {
                const currentIdx = ENQUIRY_FUNNEL_STEPS.findIndex(
                  (s) => s.key === enquiryStatusDraft,
                );
                const active = enquiryStatusDraft === st.key;
                const reached = currentIdx >= 0 && idx < currentIdx;
                const shortEn = ['New', 'Follow-Up', 'Visit', 'Converted'][idx];
                const shortHi = ['नई', 'फ़ॉलो-अप', 'विज़िट', 'बदला'][idx];
                return (
                  <div key={st.key} className="flex-1 flex items-center gap-1.5 min-w-fit">
                    <button
                      type="button"
                      disabled={
                        !canTaskEnquiriesEdit ||
                        normalizeEnquiryStatus(selectedEnquiry.status) === 'CONVERTED'
                      }
                      onClick={() => setEnquiryStatusDraft(st.key)}
                      className={cn(
                        'flex items-center gap-1.5 px-2 py-1 rounded-[4px] border transition-colors',
                        !canTaskEnquiriesEdit ||
                        normalizeEnquiryStatus(selectedEnquiry.status) === 'CONVERTED'
                          ? 'opacity-70 cursor-not-allowed'
                          : 'cursor-pointer',
                        active
                          ? 'bg-slate-100 border-slate-300 text-foreground'
                          : reached
                            ? 'border-transparent text-emerald-800 hover:bg-slate-50'
                            : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-slate-50',
                      )}
                    >
                      <span
                        className={cn(
                          'h-5 w-5 rounded-[3px] text-[10px] font-bold font-mono inline-flex items-center justify-center shrink-0',
                          active
                            ? 'bg-primary text-white'
                            : reached
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-100 text-slate-500 border border-slate-300',
                        )}
                      >
                        {reached ? <Check className="h-3 w-3" /> : st.step}
                      </span>
                      <span className={cn('text-xs whitespace-nowrap', active ? 'font-bold' : 'font-semibold')}>
                        {hi ? shortHi : shortEn}
                      </span>
                    </button>
                    {idx < ENQUIRY_FUNNEL_STEPS.length - 1 && (
                      <ChevronRight
                        className={cn(
                          'h-3.5 w-3.5 ml-auto shrink-0',
                          reached ? 'text-emerald-600' : 'text-slate-300',
                        )}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Lead Contact Card */}
            <div className="rounded-[4px] border border-border bg-white overflow-hidden">
              <div className="px-4 py-2 bg-slate-50 border-b border-border text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                {t('Lead & Guardian Contact', 'लीड व अभिभावक संपर्क')}
              </div>
              <div className="p-2.5 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Guardian', 'अभिभावक')}</p>
                  <p className="font-bold text-foreground mt-0.5">{selectedEnquiry.guardian_name || '—'}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Phone', 'फ़ोन')}</p>
                  {selectedEnquiry.phone ? (
                    <a
                      href={`tel:${selectedEnquiry.phone}`}
                      className="inline-flex items-center gap-1 font-mono font-bold text-primary hover:underline mt-0.5"
                    >
                      <Phone className="h-3 w-3" />
                      {selectedEnquiry.phone}
                    </a>
                  ) : (
                    <p className="text-foreground mt-0.5">—</p>
                  )}
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Source', 'स्रोत')}</p>
                  <p className="font-semibold text-foreground mt-0.5">{selectedEnquiry.source || 'Walk-In'}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Email', 'ईमेल')}</p>
                  <p className="font-semibold text-foreground mt-0.5 break-all">{selectedEnquiry.email || '—'}</p>
                </div>
              </div>
            </div>

            {/* Follow-Up Step Form */}
            <div className="rounded-[4px] border border-border bg-white p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  {t('Update Funnel Step & Follow-Up', 'फ़नल चरण व फ़ॉलो-अप अपडेट करें')}
                </p>
                {!canTaskEnquiriesEdit && (
                  <VFBadge variant="outline" className="rounded-[3px] text-[10px]">
                    {t('View Only', 'केवल देखें')}
                  </VFBadge>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <VFSelect
                  size="sm"
                  label={t('Current Step', 'वर्तमान चरण')}
                  value={enquiryStatusDraft}
                  disabled={
                    !canTaskEnquiriesEdit ||
                    normalizeEnquiryStatus(selectedEnquiry.status) === 'CONVERTED'
                  }
                  onChange={(e) => setEnquiryStatusDraft(String(e.target.value) as EnquiryStage)}
                  options={[
                    ...ENQUIRY_FUNNEL_STEPS.map((s) => ({
                      value: s.key,
                      label: hi ? s.labelHi : s.labelEn,
                    })),
                    { value: 'CLOSED', label: t('Closed / Dropped', 'बंद') },
                  ]}
                />
                <VFInput
                  type="date"
                  label={t('Next Follow-Up Date', 'अगली फ़ॉलो-अप तिथि')}
                  value={enquiryNextDateDraft}
                  disabled={!canTaskEnquiriesEdit}
                  onChange={(e) => setEnquiryNextDateDraft(e.target.value)}
                />
              </div>
              <VFTextarea
                label={t('Counselling / Follow-Up Notes', 'काउंसलिंग / फ़ॉलो-अप नोट्स')}
                rows={3}
                value={enquiryNotesDraft}
                disabled={!canTaskEnquiriesEdit}
                onChange={(e) => setEnquiryNotesDraft(e.target.value)}
                placeholder={t(
                  'Campus visit feedback, parent queries, fee discussion...',
                  'कैंपस विज़िट प्रतिक्रिया, अभिभावक प्रश्न, शुल्क चर्चा...',
                )}
              />
            </div>
          </div>
        )}
      </VFDrawer>

      {/* Approve / Enroll Confirmation Modal */}
      <VFConfirmDialog
        isOpen={Boolean(confirmAction)}
        onClose={() => {
          if (!stageMutation.isPending) setConfirmAction(null);
        }}
        title={confirmAction?.title || ''}
        description={confirmAction?.description || ''}
        confirmLabel={confirmAction?.confirmLabel || t('Confirm', 'पुष्टि करें')}
        cancelLabel={t('Cancel', 'रद्द करें')}
        isLoading={stageMutation.isPending}
        onConfirm={() => {
          if (confirmAction) {
            stageMutation.mutate({ url: confirmAction.url, payload: confirmAction.payload });
          }
        }}
      />

      {/* Close Enquiry Confirmation Modal */}
      <VFConfirmDialog
        isOpen={Boolean(closeEnquiryTarget)}
        onClose={() => {
          if (!enquiryStepMutation.isPending) setCloseEnquiryTarget(null);
        }}
        title={t('Close Enquiry Lead?', 'पूछताछ लीड बंद करें?')}
        description={
          closeEnquiryTarget
            ? `${closeEnquiryTarget.candidate_name} (${closeEnquiryTarget.enquiry_number || ''})`
            : ''
        }
        confirmLabel={t('Close Lead', 'बंद करें')}
        cancelLabel={t('Cancel', 'रद्द करें')}
        variant="warning"
        isLoading={enquiryStepMutation.isPending}
        onConfirm={() => {
          if (closeEnquiryTarget) {
            enquiryStepMutation.mutate(
              { id: closeEnquiryTarget.id, payload: { status: 'CLOSED' } },
              { onSuccess: () => setCloseEnquiryTarget(null) },
            );
          }
        }}
      />
      <UnsavedChangesDialog guard={unsavedGuard} />
    </VFPageContainer>
  );
}
