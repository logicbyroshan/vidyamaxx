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
  VFStatCard,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileCheck2,
  GraduationCap,
  LayoutTemplate,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import {
  type AdmissionFieldConfig,
  useAdmissionsDocumentsConfig,
  useAdmissionsFormConfig,
  useAdmissionsFormDesign,
} from '../lib/admissionsFormConfig';
import { AdmissionsFieldConfigBody } from '../components/admissions/AdmissionsFieldConfigDrawer';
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

type Grade = { id: string; name: string; sections: { id: string; name: string }[] };
type PipelineColumn = 'pending' | 'approved' | 'enrolled';
type DrawerMode = 'create' | 'config' | 'detail' | 'share' | null;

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

export default function Admissions() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  return membership?.school_id ? (
    <AdmissionsWorkspace
      key={[membership.id, branch].join('/')}
      schoolId={membership.school_id}
      scope={[membership.id, membership.school_id, branch]}
    />
  ) : null;
}

function AdmissionsWorkspace({
  schoolId,
  scope,
}: {
  schoolId: string;
  scope: (string | null)[];
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();
  const sessions = useGlobalStore((s) => s.academicSessionRecords);
  const activeSession = useGlobalStore((s) => s.activeSession) || '2026-27';
  const activeMembership = useGlobalStore((s) => s.activeMembership);
  const profileSchoolName = useGlobalStore((s) => s.schoolProfile?.name);
  const schoolName = activeMembership?.school_name || profileSchoolName || 'VidyaFloww School';

  const [formConfig, setFormConfig, resetFormConfig] = useAdmissionsFormConfig(schoolId);
  const [docConfig, setDocConfig, resetDocConfig] = useAdmissionsDocumentsConfig(schoolId);
  const [formDesign, setFormDesign, resetFormDesign] = useAdmissionsFormDesign(schoolId);

  const [tab, setTab] = useState<'applications' | 'enquiries'>('applications');
  const [viewMode, setViewMode] = useState<'pipeline' | 'designer'>('pipeline');
  const [search, setSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState<'link' | 'message' | null>(null);
  const autoOpenedFromUrlRef = useRef(false);

  // SINGLE REUSED DRAWER (zero stacking!)
  const [drawerMode, setDrawerMode] = useState<DrawerMode>(null);
  const [returnToMode, setReturnToMode] = useState<'create' | null>(null);
  const [createMode, setCreateMode] = useState<'application' | 'enquiry'>('application');
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Unified dynamic form values + photo + checked documents
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [checkedDocs, setCheckedDocs] = useState<string[]>([]);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Enroll form controlled state (inside detail drawer)
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [houseName, setHouseName] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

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
    gcTime: 0,
    queryFn: async ({ signal }) =>
      extractApiList<Candidate>(await apiClient.get('/admissions/applications/', { signal })),
  });

  const enquiriesQuery = useQuery({
    queryKey: ['/admissions/enquiries/', ...scope],
    gcTime: 0,
    queryFn: async ({ signal }) =>
      extractApiList<Candidate>(await apiClient.get('/admissions/enquiries/', { signal })),
  });

  const gradesQuery = useQuery({
    queryKey: ['admission-grades', ...scope],
    queryFn: async ({ signal }) =>
      extractApiList<Grade>(await apiClient.get('/academics/classes/', { signal })),
  });

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['/admissions/applications/', ...scope] }),
      queryClient.invalidateQueries({ queryKey: ['/admissions/enquiries/', ...scope] }),
    ]);
  };

  const closeDrawer = () => {
    setDrawerMode(null);
    setReturnToMode(null);
    setFormError(null);
    setActionError(null);
  };

  const createMutation = useMutation({
    mutationFn: async ({ url, payload }: { url: string; payload: Record<string, unknown> }) => {
      await apiClient.post(url, payload);
    },
    onSuccess: async () => {
      setFormError(null);
      closeDrawer();
      toast.success(
        createMode === 'application'
          ? t('Application submitted', 'आवेदन जमा हो गया')
          : t('Enquiry recorded', 'पूछताछ दर्ज हो गई'),
      );
      await refreshAll();
    },
    onError: (err) => {
      setFormError(formatApiError(err, t, t('Could not save record.', 'रिकॉर्ड सेव नहीं हो सका।')));
    },
  });

  const stageMutation = useMutation({
    mutationFn: async ({ url, payload }: { url: string; payload: Record<string, string> }) => {
      await apiClient.post(url, payload);
    },
    onSuccess: async (_d, vars) => {
      setConfirmAction(null);
      setActionError(null);
      closeDrawer();
      toast.success(
        vars.url.endsWith('/enroll/')
          ? t('Student enrolled successfully', 'छात्र सफलतापूर्वक नामांकित हुआ')
          : t('Application approved', 'आवेदन स्वीकृत हो गया'),
      );
      await refreshAll();
    },
    onError: (err) => {
      setConfirmAction(null);
      setActionError(
        formatApiError(err, t, t('Stage action failed.', 'यह कार्रवाई पूर्ण नहीं हो सकी।')),
      );
    },
  });

  const setVal = (key: string, val: string) =>
    setFormValues((prev) => ({ ...prev, [key]: val }));

  const openCreateDrawer = (mode: 'application' | 'enquiry', seed?: Candidate) => {
    setCreateMode(mode);
    setFormError(null);
    setReturnToMode(null);
    const defaultSession = sessions.find((s) => s.is_current)?.id ?? sessions[0]?.id ?? '';
    const matchedClassId =
      seed?.applied_class ||
      gradesQuery.data?.find((g) => g.name === seed?.applied_grade_label)?.id ||
      gradesQuery.data?.[0]?.id ||
      '';
    setFormValues({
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
      primary_guardian_relation: 'father',
      source: 'Walk-In',
    });
    setPhotoPreview('');
    setCheckedDocs([]);
    setDrawerMode('create');
  };

  const openConfigDrawer = (fromCreate = false) => {
    setReturnToMode(fromCreate ? 'create' : null);
    setDrawerMode('config');
  };

  const openDetailDrawer = (row: Candidate) => {
    setSelectedCandidate(row);
    setActionError(null);
    setReturnToMode(null);
    setAdmissionNumber('');
    setHouseName('');
    const matchedGrade = gradesQuery.data?.find(
      (g) => g.id === row.applied_class || g.name === row.applied_grade_label,
    );
    setSectionId(matchedGrade?.sections?.[0]?.id ?? '');
    setDrawerMode('detail');
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error(t('Photo must be under 2 MB.', 'फ़ोटो 2 MB से कम होनी चाहिए।'));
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

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    for (const f of activeFormFields) {
      if (f.type === 'photo') {
        if (f.required && !photoPreview) {
          return setFormError(t('Student photograph is required.', 'छात्र फ़ोटो आवश्यक है।'));
        }
        continue;
      }
      const val = (formValues[f.key] ?? '').trim();
      if (f.required && !val) {
        return setFormError(`${hi ? f.labelHi : f.label} ${t('is required.', 'आवश्यक है।')}`);
      }
      if (f.type === 'tel' && val && !/^[+\d\s()-]{7,25}$/.test(val)) {
        return setFormError(t('Enter a valid phone number.', 'मान्य फ़ोन नंबर दर्ज करें।'));
      }
    }

    if (createMode === 'application') {
      const missingDocs = enabledDocuments.filter((d) => d.required && !checkedDocs.includes(d.key));
      if (missingDocs.length > 0) {
        return setFormError(
          `${t('Required document(s) missing:', 'अनिवार्य दस्तावेज़ शेष हैं:')} ${missingDocs
            .map((d) => (hi ? d.labelHi : d.label))
            .join(', ')}`,
        );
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
      if (photoPreview) extraLines.push('Photo: Attached');
      if (checkedDocs.length > 0) {
        const labels = enabledDocuments
          .filter((d) => checkedDocs.includes(d.key))
          .map((d) => d.label);
        extraLines.push(`Documents Submitted: ${labels.join(', ')}`);
      }
      if (extraLines.length > 0) {
        const existing = String(payload.decision_remarks || '').trim();
        payload.decision_remarks = [existing, ...extraLines].filter(Boolean).join('\n');
      }
      createMutation.mutate({ url: '/admissions/applications/', payload });
    } else {
      if (extraLines.length > 0) {
        const existing = String(payload.follow_up_notes || '').trim();
        payload.follow_up_notes = [existing, ...extraLines].filter(Boolean).join('\n');
      }
      createMutation.mutate({ url: '/admissions/enquiries/', payload });
    }
  };

  // Support shared direct form URL: /admissions?action=apply
  useEffect(() => {
    if (autoOpenedFromUrlRef.current || typeof window === 'undefined') return;
    if (!gradesQuery.isSuccess) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'apply') {
      autoOpenedFromUrlRef.current = true;
      openCreateDrawer('application');
    }
  }, [gradesQuery.isSuccess]);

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
      .filter((d) => d.required)
      .map((d) => `- ${hi ? d.labelHi : d.label}`)
      .join('\n');
    const optDocs = enabledDocuments
      .filter((d) => !d.required)
      .map((d) => `- ${hi ? d.labelHi : d.label}`)
      .join('\n');
    return [
      `${schoolName} — ${formDesign.formTitle} (${activeSession})`,
      '',
      formDesign.subtitle ? formDesign.subtitle : null,
      reqDocs
        ? `${t('Required Documents:', 'अनिवार्य दस्तावेज़:')}\n${reqDocs}`
        : null,
      optDocs
        ? `${t('Optional Documents:', 'वैकल्पिक दस्तावेज़:')}\n${optDocs}`
        : null,
      '',
      `${t('Admission Form Link:', 'प्रवेश फ़ॉर्म लिंक:')} ${shareUrl}`,
    ]
      .filter((x) => x !== null)
      .join('\n');
  }, [schoolName, formDesign.formTitle, formDesign.subtitle, activeSession, enabledDocuments, shareUrl, hi]);

  const handleCopyText = async (text: string, key: 'link' | 'message') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success(
        key === 'link'
          ? t('Form link copied', 'फ़ॉर्म लिंक कॉपी हो गया')
          : t('Share message copied', 'संदेश कॉपी हो गया'),
      );
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      toast.error(t('Could not copy to clipboard', 'कॉपी नहीं हो सका'));
    }
  };

  const apps = appsQuery.data ?? [];
  const enquiries = enquiriesQuery.data ?? [];

  const q = search.trim().toLowerCase();
  const filteredApps = useMemo(() => {
    return apps.filter((r) => {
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
  }, [apps, q]);

  const filteredEnquiries = useMemo(() => {
    if (!q) return enquiries;
    return enquiries.filter((r) =>
      [r.candidate_name, r.enquiry_number, r.applied_grade_label, r.guardian_name, r.phone]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [enquiries, q]);

  const counts = useMemo(() => {
    const pending = apps.filter((a) => toPipelineColumn(a.stage) === 'pending').length;
    const approved = apps.filter((a) => a.stage === 'approved').length;
    const enrolled = apps.filter((a) => a.stage === 'enrolled').length;
    const conversionPct = apps.length > 0 ? Math.round((enrolled / apps.length) * 100) : 0;
    return { pending, approved, enrolled, total: apps.length, conversionPct };
  }, [apps]);

  const columns: PipelineColumn[] = ['pending', 'approved', 'enrolled'];

  const selectedGrade = selectedCandidate
    ? gradesQuery.data?.find(
        (g) => g.id === selectedCandidate.applied_class || g.name === selectedCandidate.applied_grade_label,
      )
    : undefined;
  const availableSections = selectedGrade?.sections ?? [];

  const triggerApprove = (row: Candidate) => {
    setActionError(null);
    setConfirmAction({
      url: `/admissions/applications/${row.id}/approve/`,
      payload: {},
      title: t('Approve Application?', 'आवेदन स्वीकृत करें?'),
      description: `${row.candidate_name} (${row.application_number || row.applied_grade_label})`,
      confirmLabel: t('Approve', 'स्वीकृत करें'),
    });
  };

  const triggerEnroll = (row: Candidate) => {
    setActionError(null);
    const adm = admissionNumber.trim();
    if (!adm) {
      setActionError(t('Admission number is required.', 'प्रवेश क्रमांक आवश्यक है।'));
      return;
    }
    if (availableSections.length > 0 && !sectionId) {
      setActionError(t('Please select a section.', 'कृपया अनुभाग चुनें।'));
      return;
    }
    const payload: Record<string, string> = { admission_number: adm };
    if (sectionId) payload.section_id = sectionId;
    if (houseName.trim()) payload.house_name = houseName.trim();
    setConfirmAction({
      url: `/admissions/applications/${row.id}/enroll/`,
      payload,
      title: t('Confirm Enrollment?', 'नामांकन की पुष्टि करें?'),
      description: `${row.candidate_name} · ${adm}`,
      confirmLabel: t('Enroll Student', 'नामांकन करें'),
    });
  };

  const renderFieldInput = (f: AdmissionFieldConfig) => {
    const label = `${hi ? f.labelHi : f.label}${f.required ? ' *' : ''}`;
    const value = formValues[f.key] ?? '';

    if (f.type === 'photo') {
      return (
        <div key={f.key} className="sm:col-span-2 flex items-center gap-4 p-3 rounded-[4px] border border-border bg-slate-50/60">
          <div className="h-24 w-20 rounded-[4px] border border-dashed border-slate-300 bg-white overflow-hidden flex items-center justify-center shrink-0">
            {photoPreview ? (
              <img src={photoPreview} alt="Candidate" className="h-full w-full object-cover" />
            ) : (
              <Camera className="h-5 w-5 text-slate-400" />
            )}
          </div>
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs font-bold text-foreground">{label}</p>
            <p className="text-[11px] text-muted-foreground">
              {t('Passport-size photo (JPG/PNG, max 2 MB).', 'पासपोर्ट फ़ोटो (JPG/PNG, अधिकतम 2 MB)।')}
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
        placeholder={f.placeholder}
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
          : selectedCandidate?.candidate_name || '';

  const drawerDescription =
    drawerMode === 'share'
      ? t('Copy link, send details via WhatsApp/Email, or print A4 PDF.', 'लिंक कॉपी करें, WhatsApp/ईमेल से भेजें या A4 PDF प्रिंट करें।')
      : drawerMode === 'config'
        ? t('Customize fields, photo option, and required admission documents.', 'फ़ील्ड, फ़ोटो विकल्प व अनिवार्य दस्तावेज़ चुनें।')
        : drawerMode === 'create'
          ? t('Complete details below and submit into the pipeline.', 'विवरण भरकर पाइपलाइन में जमा करें।')
          : selectedCandidate
            ? `${selectedCandidate.application_number || ''} · ${selectedCandidate.applied_grade_label || ''}`
            : '';

  return (
    <VFPageContainer className="overflow-hidden">
      {viewMode === 'designer' ? (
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
          onResetFieldsAndDocs={() => {
            resetFormConfig();
            resetDocConfig();
          }}
          onBack={() => setViewMode('pipeline')}
          onShare={() => setDrawerMode('share')}
        />
      ) : (
        <>
          {/* Compact Executive KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
            <VFStatCard
              title={t('Open Enquiries', 'खुली पूछताछ')}
              value={enquiries.length}
              icon={<UserPlus className="h-4 w-4" />}
              accentColor="blue"
              isLoading={enquiriesQuery.isLoading}
            />
            <VFStatCard
              title={t('Pending Review', 'समीक्षाधीन')}
              value={counts.pending}
              icon={<Clock className="h-4 w-4" />}
              accentColor="amber"
              isLoading={appsQuery.isLoading}
            />
            <VFStatCard
              title={t('Approved', 'स्वीकृत')}
              value={counts.approved}
              icon={<FileCheck2 className="h-4 w-4" />}
              accentColor="purple"
              isLoading={appsQuery.isLoading}
            />
            <VFStatCard
              title={t('Enrolled', 'नामांकित')}
              value={counts.enrolled}
              trend="up"
              trendLabel={`${counts.conversionPct}% ${t('conversion', 'दर')}`}
              icon={<GraduationCap className="h-4 w-4" />}
              accentColor="emerald"
              isLoading={appsQuery.isLoading}
            />
          </div>

          {/* Unified CRM Toolbar */}
          <VFPageToolbar>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex h-8 box-border items-center gap-0.5 rounded-[4px] border border-border bg-slate-100 p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setTab('applications')}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-[3px] px-3 text-xs font-bold leading-none transition-colors cursor-pointer whitespace-nowrap',
                    tab === 'applications'
                      ? 'bg-white text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span>{t('Applications', 'आवेदन')}</span>
                  <span className="rounded-[3px] bg-slate-100 px-1.5 text-[10px] font-mono text-foreground">
                    {apps.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('enquiries')}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-[3px] px-3 text-xs font-bold leading-none transition-colors cursor-pointer whitespace-nowrap',
                    tab === 'enquiries'
                      ? 'bg-white text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span>{t('Enquiries', 'पूछताछ')}</span>
                  <span className="rounded-[3px] bg-slate-100 px-1.5 text-[10px] font-mono text-foreground">
                    {enquiries.length}
                  </span>
                </button>
              </div>

              <VFSearchBar
                value={search}
                onChange={(val) => setSearch(val)}
                onSearch={(val) => setSearch(val)}
                placeholder={t('Search candidate, ref no., phone...', 'आवेदक, क्रमांक या फ़ोन खोजें...')}
                className="w-52 sm:w-60"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <VFButton
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px]"
                leftIcon={<LayoutTemplate className="h-3.5 w-3.5 text-slate-600" />}
                onClick={() => setViewMode('designer')}
              >
                {t('Design Form', 'फ़ॉर्म डिज़ाइन')}
              </VFButton>
              <VFButton
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px]"
                leftIcon={<Share2 className="h-3.5 w-3.5 text-slate-600" />}
                onClick={() => setDrawerMode('share')}
              >
                {t('Share Form', 'फ़ॉर्म शेयर')}
              </VFButton>
              <VFButton
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px]"
                leftIcon={<Printer className="h-3.5 w-3.5 text-slate-600" />}
                onClick={handlePrintAdmissionForm}
              >
                {t('Print Form', 'प्रिंट फ़ॉर्म')}
              </VFButton>
              <VFButton
                size="sm"
                className="h-8 rounded-[4px] font-bold"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => openCreateDrawer(tab === 'applications' ? 'application' : 'enquiry')}
              >
                {tab === 'applications'
                  ? t('New Application', 'नया आवेदन')
                  : t('New Enquiry', 'नई पूछताछ')}
              </VFButton>
            </div>
          </VFPageToolbar>

          {/* Main Content */}
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            {isLoading ? (
              <div className="rounded-[4px] border border-border bg-white p-4">
                <VFLoadingTable rows={5} cols={4} />
              </div>
            ) : tab === 'applications' ? (
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-3 overflow-hidden">
                {columns.map((colKey) => {
                  const colItems = filteredApps.filter((a) => toPipelineColumn(a.stage) === colKey);
                  const colMeta = STAGE_BADGE_MAP[colKey];
                  return (
                    <div
                      key={colKey}
                      className="rounded-[4px] border border-border bg-slate-50/70 flex flex-col min-h-0 overflow-hidden"
                    >
                  <div className="px-3 py-2 bg-white border-b border-border flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2">
                      <VFBadge variant={colMeta.variant} className="rounded-[3px] text-[10px] font-bold">
                        {hi ? colMeta.labelHi : colMeta.labelEn}
                      </VFBadge>
                      <span className="text-xs font-mono font-bold text-muted-foreground">
                        {colItems.length}
                      </span>
                    </div>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-2.5 space-y-2">
                    {colItems.length === 0 ? (
                      <div className="p-4 text-center text-xs text-muted-foreground rounded-[4px] border border-dashed border-border bg-white/60">
                        {t('No candidates in this stage', 'इस चरण में कोई आवेदक नहीं')}
                      </div>
                    ) : (
                      colItems.map((row) => {
                        const badge = STAGE_BADGE_MAP[row.stage || 'pending'] ?? STAGE_BADGE_MAP.pending;
                        const phoneVal = row.guardian_phone || row.phone || '';
                        const guardianVal = row.primary_guardian_name || row.guardian_name || '—';
                        return (
                          <div
                            key={row.id}
                            onClick={() => openDetailDrawer(row)}
                            className="p-3 rounded-[4px] border border-border bg-white hover:border-slate-400 transition-colors cursor-pointer space-y-2 shadow-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-black text-foreground truncate">
                                  {row.candidate_name}
                                </p>
                                <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                                  {row.application_number || '—'}
                                </p>
                              </div>
                              <VFBadge variant="outline" className="rounded-[3px] text-[10px] shrink-0">
                                {row.applied_grade_label || '—'}
                              </VFBadge>
                            </div>
                            {row.stage && row.stage !== colKey && (
                              <VFBadge variant={badge.variant} className="rounded-[3px] text-[9px]">
                                {hi ? badge.labelHi : badge.labelEn}
                              </VFBadge>
                            )}
                            <div className="pt-2 border-t border-border/70 flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-muted-foreground truncate">{guardianVal}</span>
                              {phoneVal && (
                                <a
                                  href={`tel:${phoneVal}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1 font-mono font-semibold text-primary hover:underline shrink-0"
                                >
                                  <Phone className="h-3 w-3" />
                                  {phoneVal}
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex-1 min-h-0 rounded-[4px] border border-border bg-white overflow-y-auto no-scrollbar">
            {filteredEnquiries.length === 0 ? (
              <div className="p-8">
                <VFEmptyState
                  icon={<UserPlus className="h-5 w-5" />}
                  title={t('No enquiries found', 'कोई पूछताछ नहीं मिली')}
                  description={t(
                    'Log walk-in or phone enquiries and convert them directly into applications.',
                    'वॉक-इन या फ़ोन पूछताछ दर्ज करें और उन्हें सीधे आवेदन में बदलें।',
                  )}
                />
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-border text-[10px] font-bold uppercase tracking-wider text-muted-foreground z-10">
                  <tr>
                    <th className="px-4 py-2.5">{t('Enquiry No.', 'क्रमांक')}</th>
                    <th className="px-4 py-2.5">{t('Candidate', 'आवेदक')}</th>
                    <th className="px-4 py-2.5">{t('Class', 'कक्षा')}</th>
                    <th className="px-4 py-2.5">{t('Guardian', 'अभिभावक')}</th>
                    <th className="px-4 py-2.5">{t('Phone', 'फ़ोन')}</th>
                    <th className="px-4 py-2.5">{t('Source', 'स्रोत')}</th>
                    <th className="px-4 py-2.5">{t('Status', 'स्थिति')}</th>
                    <th className="px-4 py-2.5 text-right">{t('Action', 'कार्य')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredEnquiries.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 font-mono font-semibold text-foreground whitespace-nowrap">
                        {row.enquiry_number || '—'}
                      </td>
                      <td className="px-4 py-3 font-bold text-foreground">{row.candidate_name}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <VFBadge variant="outline" className="rounded-[3px] text-[10px]">
                          {row.applied_grade_label || '—'}
                        </VFBadge>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {row.guardian_name || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {row.phone ? (
                          <a
                            href={`tel:${row.phone}`}
                            className="inline-flex items-center gap-1 font-mono text-primary hover:underline"
                          >
                            <Phone className="h-3 w-3" />
                            {row.phone}
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                        {row.source || 'Walk-In'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <VFBadge variant="warning" className="rounded-[3px] text-[10px]">
                          {row.status || 'OPEN'}
                        </VFBadge>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-7 rounded-[4px] text-[11px] font-bold"
                          rightIcon={<ArrowRight className="h-3 w-3" />}
                          onClick={() => openCreateDrawer('application', row)}
                        >
                          {t('Convert', 'आवेदन बनाएँ')}
                        </VFButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
        </>
      )}

      {/* SINGLE REUSED DRAWER (Switches smoothly between Create / Configure / Detail / Share — NEVER stacked!) */}
      <VFDrawer
        isOpen={drawerMode !== null}
        onClose={closeDrawer}
        title={drawerTitle}
        description={drawerDescription}
        className="max-w-2xl"
        bodyClassName="p-5 bg-slate-50/40"
        headerActions={
          drawerMode === 'create' ? (
            <VFButton
              variant="outline"
              size="sm"
              className="h-7 rounded-[4px] text-[11px]"
              leftIcon={<SlidersHorizontal className="h-3 w-3" />}
              onClick={() => openConfigDrawer(true)}
            >
              {t('Fields & Docs', 'फ़ील्ड सेट करें')}
            </VFButton>
          ) : drawerMode === 'config' && returnToMode === 'create' ? (
            <VFButton
              variant="outline"
              size="sm"
              className="h-7 rounded-[4px] text-[11px]"
              leftIcon={<ArrowLeft className="h-3 w-3" />}
              onClick={() => setDrawerMode('create')}
            >
              {t('Back to Form', 'फ़ॉर्म पर लौटें')}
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
                className="rounded-[4px]"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() => {
                  resetFormConfig();
                  resetDocConfig();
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
              <VFButton variant="outline" size="sm" className="rounded-[4px]" onClick={closeDrawer}>
                {t('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                size="sm"
                type="submit"
                form="admissions-create-form"
                className="rounded-[4px] font-bold"
                disabled={createMutation.isPending}
              >
                {createMutation.isPending
                  ? t('Saving...', 'सेव हो रहा है...')
                  : createMode === 'application'
                    ? t('Submit Application', 'आवेदन जमा करें')
                    : t('Save Enquiry', 'पूछताछ सेव करें')}
              </VFButton>
            </div>
          ) : drawerMode === 'detail' && selectedCandidate ? (
            <div className="flex items-center justify-end gap-2 w-full">
              <VFButton variant="outline" size="sm" className="rounded-[4px]" onClick={closeDrawer}>
                {t('Close', 'बंद करें')}
              </VFButton>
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
            </div>
          ) : undefined
        }
      >
        {drawerMode === 'share' && (
          <div className="space-y-4">
            <div className="rounded-[4px] border border-border bg-white p-4 space-y-2.5">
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

            <div className="rounded-[4px] border border-border bg-white p-4 space-y-2.5">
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

            <div className="rounded-[4px] border border-border bg-white p-4 flex flex-wrap items-center justify-between gap-3">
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
          <form id="admissions-create-form" onSubmit={handleCreateSubmit} className="space-y-4">
            {formError && (
              <div
                role="alert"
                className="p-3 rounded-[4px] border border-destructive/30 bg-destructive/10 text-xs text-destructive"
              >
                {formError}
              </div>
            )}

            {formSections.map((sec) => {
              const fields = activeFormFields.filter((f) => f.section === sec.key);
              if (fields.length === 0) return null;
              return (
                <div key={sec.key} className="rounded-[4px] border border-border bg-white overflow-hidden">
                  <div className="px-4 py-2 bg-slate-50 border-b border-border text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {sec.title}
                  </div>
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {fields.map(renderFieldInput)}
                  </div>
                </div>
              );
            })}

            {createMode === 'application' && enabledDocuments.length > 0 && (
              <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                <div className="px-4 py-2 bg-slate-50 border-b border-border flex items-center justify-between gap-2 text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  <span>
                    {t('Documents Checklist', 'दस्तावेज़ सूची')} ({checkedDocs.length}/{enabledDocuments.length})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="text-[10px] font-bold text-primary hover:underline cursor-pointer normal-case"
                      onClick={() => setCheckedDocs(enabledDocuments.map((d) => d.key))}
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
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {enabledDocuments.map((d) => {
                    const checked = checkedDocs.includes(d.key);
                    return (
                      <div
                        key={d.key}
                        className={cn(
                          'px-3 py-2 rounded-[4px] border flex items-center justify-between gap-2',
                          checked ? 'border-emerald-300 bg-emerald-50/50' : 'border-border bg-slate-50/40',
                        )}
                      >
                        <VFCheckbox
                          label={`${hi ? d.labelHi : d.label}${d.required ? ' *' : ''}`}
                          checked={checked}
                          onChange={() =>
                            setCheckedDocs((prev) =>
                              prev.includes(d.key) ? prev.filter((x) => x !== d.key) : [...prev, d.key],
                            )
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </form>
        )}

        {drawerMode === 'detail' && selectedCandidate && (
          <div className="space-y-4">
            {actionError && (
              <div
                role="alert"
                className="p-3 rounded-[4px] border border-destructive/30 bg-destructive/10 text-xs text-destructive"
              >
                {actionError}
              </div>
            )}

            {/* Journey Stepper */}
            <div className="rounded-[4px] border border-border bg-white p-3.5 space-y-2.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                {t('Applicant Journey', 'आवेदन यात्रा')}
              </p>
              <div className="flex items-center gap-2">
                {columns.map((st, idx) => {
                  const colNow = toPipelineColumn(selectedCandidate.stage);
                  const currentIdx = colNow === 'rejected' ? -1 : columns.indexOf(colNow);
                  const reached = idx <= currentIdx;
                  const meta = STAGE_BADGE_MAP[st];
                  return (
                    <div key={st} className="flex-1 flex items-center gap-1.5">
                      <div
                        className={cn(
                          'h-7 flex-1 rounded-[3px] border text-[11px] font-bold flex items-center justify-center gap-1',
                          reached
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : 'bg-slate-50 border-border text-muted-foreground',
                        )}
                      >
                        {reached && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                        <span>{hi ? meta.labelHi : meta.labelEn}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Full Captured Profile */}
            <div className="rounded-[4px] border border-border bg-white overflow-hidden">
              <div className="px-4 py-2 bg-slate-50 border-b border-border text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                {t('Candidate & Guardian Dossier', 'आवेदक व अभिभावक विवरण')}
              </div>
              <div className="p-4 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Guardian', 'अभिभावक')}</p>
                  <p className="font-bold text-foreground mt-0.5">
                    {selectedCandidate.primary_guardian_name || '—'}
                    {selectedCandidate.primary_guardian_relation
                      ? ` (${selectedCandidate.primary_guardian_relation})`
                      : ''}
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
                    <p className="font-semibold text-foreground mt-0.5">
                      {selectedCandidate.previous_school_name}
                      {selectedCandidate.previous_score_pct ? ` · ${selectedCandidate.previous_score_pct}%` : ''}
                    </p>
                  </div>
                )}
                {(selectedCandidate.address || selectedCandidate.city) && (
                  <div className="col-span-2">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">{t('Address', 'पता')}</p>
                    <p className="font-semibold text-foreground mt-0.5">
                      {[selectedCandidate.address, selectedCandidate.city].filter(Boolean).join(', ')}
                    </p>
                  </div>
                )}
                {selectedCandidate.decision_remarks && (
                  <div className="col-span-2 pt-2 border-t border-border">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">
                      {t('Submitted Documents & Notes', 'जमा दस्तावेज़ एवं नोट्स')}
                    </p>
                    <p className="text-foreground whitespace-pre-wrap mt-0.5">
                      {selectedCandidate.decision_remarks}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {selectedCandidate.stage === 'approved' && (
              <div className="p-4 rounded-[4px] border border-border bg-white space-y-3">
                <p className="text-xs font-black uppercase tracking-wider text-foreground">
                  {t('Complete Enrollment Details', 'नामांकन विवरण पूर्ण करें')}
                </p>
                <VFInput
                  label={t('Admission Number *', 'प्रवेश क्रमांक *')}
                  value={admissionNumber}
                  onChange={(e) => setAdmissionNumber(e.target.value)}
                  placeholder="ADM-2026-201"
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
    </VFPageContainer>
  );
}
