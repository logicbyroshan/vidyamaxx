import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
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
  cn,
} from '@vidyafloww/ui';
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Phone,
  Plus,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';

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
  phone?: string;
  guardian_phone?: string;
  stage?: string;
  status?: string;
  source?: string;
  admission_number?: string;
  date_of_birth?: string;
  gender?: string;
  created_at?: string;
};

type Grade = { id: string; name: string; sections: { id: string; name: string }[] };

type StageKey = 'submitted' | 'approved' | 'enrolled';

const STAGE_META: Record<
  StageKey,
  { labelEn: string; labelHi: string; variant: 'warning' | 'primary' | 'success' }
> = {
  submitted: { labelEn: 'Submitted', labelHi: 'जमा', variant: 'warning' },
  approved: { labelEn: 'Approved', labelHi: 'स्वीकृत', variant: 'primary' },
  enrolled: { labelEn: 'Enrolled', labelHi: 'नामांकित', variant: 'success' },
};

export default function Admissions() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  return membership?.school_id ? (
    <AdmissionsWorkspace
      key={[membership.id, branch].join('/')}
      scope={[membership.id, membership.school_id, branch]}
    />
  ) : null;
}

function AdmissionsWorkspace({ scope }: { scope: (string | null)[] }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();
  const sessions = useGlobalStore((s) => s.academicSessionRecords);

  const [tab, setTab] = useState<'applications' | 'enquiries'>('applications');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | StageKey>('all');

  // Slide-over drawers
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<'application' | 'enquiry'>('application');
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Create form controlled state
  const [refNumber, setRefNumber] = useState('');
  const [candidateName, setCandidateName] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [phone, setPhone] = useState('');
  const [appliedGradeLabel, setAppliedGradeLabel] = useState('');
  const [appliedClassId, setAppliedClassId] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('female');
  const [relation, setRelation] = useState('Parent');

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

  const createMutation = useMutation({
    mutationFn: async ({ url, payload }: { url: string; payload: Record<string, string> }) => {
      await apiClient.post(url, payload);
    },
    onSuccess: async () => {
      setFormError(null);
      setIsCreateOpen(false);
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
      setSelectedCandidate(null);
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

  const openCreateDrawer = (mode: 'application' | 'enquiry', seed?: Candidate) => {
    setCreateMode(mode);
    setFormError(null);
    const defaultSession = sessions.find((s) => s.is_current)?.id ?? sessions[0]?.id ?? '';
    setRefNumber('');
    setCandidateName(seed?.candidate_name || '');
    setGuardianName(seed?.guardian_name || seed?.primary_guardian_name || '');
    setPhone(seed?.phone || seed?.guardian_phone || '');
    setAppliedGradeLabel(seed?.applied_grade_label || '');
    setAppliedClassId(
      seed?.applied_class ||
        gradesQuery.data?.find((g) => g.name === seed?.applied_grade_label)?.id ||
        '',
    );
    setSessionId(defaultSession);
    setDob('');
    setGender('female');
    setRelation('Parent');
    setIsCreateOpen(true);
  };

  const openDetailDrawer = (row: Candidate) => {
    setSelectedCandidate(row);
    setActionError(null);
    setAdmissionNumber('');
    setHouseName('');
    const matchedGrade = gradesQuery.data?.find(
      (g) => g.id === row.applied_class || g.name === row.applied_grade_label,
    );
    setSectionId(matchedGrade?.sections?.[0]?.id ?? '');
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const ref = refNumber.trim();
    const cname = candidateName.trim();
    const gname = guardianName.trim();
    const ph = phone.trim();

    if (!ref) return setFormError(t('Reference number is required.', 'क्रमांक आवश्यक है।'));
    if (!cname) return setFormError(t('Candidate name is required.', 'आवेदक का नाम आवश्यक है।'));
    if (!gname) return setFormError(t('Guardian name is required.', 'अभिभावक का नाम आवश्यक है।'));
    if (!/^[+\d\s()-]{7,25}$/.test(ph)) {
      return setFormError(t('Enter a valid phone number.', 'मान्य फ़ोन नंबर दर्ज करें।'));
    }

    if (createMode === 'application') {
      if (!sessionId) return setFormError(t('Select an academic session.', 'शैक्षणिक सत्र चुनें।'));
      if (!appliedClassId) return setFormError(t('Select a class.', 'कक्षा चुनें।'));
      if (!dob) return setFormError(t('Date of birth is required.', 'जन्म तिथि आवश्यक है।'));
      const gradeName = gradesQuery.data?.find((g) => g.id === appliedClassId)?.name || appliedGradeLabel;
      createMutation.mutate({
        url: '/admissions/applications/',
        payload: {
          application_number: ref,
          candidate_name: cname,
          primary_guardian_name: gname,
          guardian_phone: ph,
          academic_session: sessionId,
          applied_class: appliedClassId,
          applied_grade_label: gradeName,
          date_of_birth: dob,
          gender,
          primary_guardian_relation: relation.trim() || 'Parent',
        },
      });
    } else {
      if (!appliedGradeLabel.trim()) {
        return setFormError(t('Class label is required.', 'कक्षा का नाम आवश्यक है।'));
      }
      createMutation.mutate({
        url: '/admissions/enquiries/',
        payload: {
          enquiry_number: ref,
          candidate_name: cname,
          guardian_name: gname,
          phone: ph,
          applied_grade_label: appliedGradeLabel.trim(),
        },
      });
    }
  };

  const apps = appsQuery.data ?? [];
  const enquiries = enquiriesQuery.data ?? [];

  const q = search.trim().toLowerCase();
  const filteredApps = useMemo(() => {
    return apps.filter((r) => {
      if (stageFilter !== 'all' && (r.stage || 'submitted') !== stageFilter) return false;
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
  }, [apps, stageFilter, q]);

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
    const submitted = apps.filter((a) => (a.stage || 'submitted') === 'submitted').length;
    const approved = apps.filter((a) => a.stage === 'approved').length;
    const enrolled = apps.filter((a) => a.stage === 'enrolled').length;
    const conversionPct = apps.length > 0 ? Math.round((enrolled / apps.length) * 100) : 0;
    return { submitted, approved, enrolled, total: apps.length, conversionPct };
  }, [apps]);

  const columns: StageKey[] = ['submitted', 'approved', 'enrolled'];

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

  const isLoading = tab === 'applications' ? appsQuery.isPending : enquiriesQuery.isPending;

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Unified CRM Toolbar */}
      <VFPageToolbar>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex h-8 items-center gap-0.5 rounded-[4px] border border-border/80 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setTab('applications')}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded-[3px] px-3 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap',
                tab === 'applications'
                  ? 'bg-white text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span>{t('Applications Pipeline', 'आवेदन पाइपलाइन')}</span>
              <span className="rounded-[3px] bg-slate-100 px-1.5 text-[10px] font-mono text-foreground">
                {apps.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab('enquiries')}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded-[3px] px-3 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap',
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
            placeholder={t('Search candidate, ref no., guardian...', 'आवेदक, क्रमांक या अभिभावक खोजें...')}
            className="w-60 sm:w-64"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            disabled={appsQuery.isFetching || enquiriesQuery.isFetching}
            leftIcon={
              <RefreshCw
                className={cn(
                  'h-3.5 w-3.5',
                  (appsQuery.isFetching || enquiriesQuery.isFetching) && 'animate-spin',
                )}
              />
            }
            onClick={() => void refreshAll()}
          >
            {t('Refresh', 'रिफ़्रेश')}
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

      {/* Funnel Strip (Applications only) */}
      {tab === 'applications' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border bg-white px-3 py-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: t('All Stages', 'सभी चरण'), count: counts.total },
                { id: 'submitted', label: t('Submitted', 'जमा'), count: counts.submitted },
                { id: 'approved', label: t('Approved', 'स्वीकृत'), count: counts.approved },
                { id: 'enrolled', label: t('Enrolled', 'नामांकित'), count: counts.enrolled },
              ] as const
            ).map((pill, idx) => (
              <div key={pill.id} className="inline-flex items-center gap-1.5">
                {idx > 1 && <ChevronRight className="h-3.5 w-3.5 text-slate-300" />}
                <button
                  type="button"
                  onClick={() => setStageFilter(pill.id)}
                  className={cn(
                    'h-7 px-2.5 rounded-[4px] border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                    stageFilter === pill.id
                      ? 'bg-orange-50 border-orange-300 text-orange-800'
                      : 'bg-slate-50 border-border text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span>{pill.label}</span>
                  <span className="font-mono text-[10px]">{pill.count}</span>
                </button>
              </div>
            ))}
          </div>
          <span className="text-[11px] font-semibold text-muted-foreground">
            {t('Conversion:', 'नामांकन दर:')}{' '}
            <strong className="font-mono text-emerald-700">{counts.conversionPct}%</strong>
          </span>
        </div>
      )}

      {/* Main Scrollable Content */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {isLoading ? (
          <div className="rounded-[4px] border border-border bg-white p-4">
            <VFLoadingTable rows={5} cols={4} />
          </div>
        ) : tab === 'applications' ? (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-3 overflow-hidden">
            {columns.map((stageKey) => {
              const meta = STAGE_META[stageKey];
              const colItems = filteredApps.filter((a) => (a.stage || 'submitted') === stageKey);
              if (stageFilter !== 'all' && stageFilter !== stageKey) {
                return null;
              }
              return (
                <div
                  key={stageKey}
                  className={cn(
                    'rounded-[4px] border border-border bg-slate-50/70 flex flex-col min-h-0 overflow-hidden',
                    stageFilter !== 'all' && 'lg:col-span-3',
                  )}
                >
                  <div className="px-3 py-2 bg-white border-b border-border flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2">
                      <VFBadge variant={meta.variant} className="rounded-[3px] text-[10px] font-bold">
                        {hi ? meta.labelHi : meta.labelEn}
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
                      <td className="px-4 py-3 whitespace-nowrap">
                        <VFBadge variant="warning" className="rounded-[3px] text-[10px]">
                          {row.status || 'Open'}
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

      {/* Create Enquiry / Application Drawer */}
      <VFDrawer
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title={
          createMode === 'application'
            ? t('New Admission Application', 'नया प्रवेश आवेदन')
            : t('Log Admission Enquiry', 'नई प्रवेश पूछताछ')
        }
        description={t(
          'Enter candidate and guardian details to add to the admissions pipeline.',
          'पाइपलाइन में जोड़ने के लिए आवेदक व अभिभावक का विवरण दर्ज करें।',
        )}
        className="max-w-xl"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              onClick={() => setIsCreateOpen(false)}
            >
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
        }
      >
        <form id="admissions-create-form" onSubmit={handleCreateSubmit} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="p-3 rounded-[4px] border border-destructive/30 bg-destructive/10 text-xs text-destructive"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <VFInput
              label={
                createMode === 'application'
                  ? t('Application Number *', 'आवेदन क्रमांक *')
                  : t('Enquiry Number *', 'पूछताछ क्रमांक *')
              }
              value={refNumber}
              onChange={(e) => setRefNumber(e.target.value)}
              placeholder={createMode === 'application' ? 'APP-2026-102' : 'ENQ-2026-102'}
              required
            />
            <VFInput
              label={t('Candidate Name *', 'आवेदक का नाम *')}
              value={candidateName}
              onChange={(e) => setCandidateName(e.target.value)}
              placeholder="Aarav Gupta"
              required
            />
            <VFInput
              label={t('Guardian Name *', 'अभिभावक का नाम *')}
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
              placeholder="Rajesh Gupta"
              required
            />
            <VFInput
              label={t('Guardian Phone *', 'अभिभावक फ़ोन *')}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98100 00000"
              required
            />

            {createMode === 'application' ? (
              <>
                <VFSelect
                  label={t('Academic Session *', 'शैक्षणिक सत्र *')}
                  value={sessionId}
                  onChange={(e) => setSessionId(String(e.target.value))}
                  options={sessions.map((s) => ({ value: s.id, label: s.name }))}
                />
                <VFSelect
                  label={t('Applied Class *', 'आवेदित कक्षा *')}
                  value={appliedClassId}
                  onChange={(e) => setAppliedClassId(String(e.target.value))}
                  options={[
                    { value: '', label: t('Select class', 'कक्षा चुनें') },
                    ...(gradesQuery.data ?? []).map((g) => ({ value: g.id, label: g.name })),
                  ]}
                />
                <div className="space-y-1">
                  <span className="block text-xs font-semibold text-foreground">
                    {t('Date of Birth *', 'जन्म तिथि *')}
                  </span>
                  <VFDatePicker value={dob} onChange={(e) => setDob(e.target.value)} />
                </div>
                <VFSelect
                  label={t('Gender *', 'लिंग *')}
                  value={gender}
                  onChange={(e) => setGender(String(e.target.value))}
                  options={[
                    { value: 'female', label: t('Female', 'महिला') },
                    { value: 'male', label: t('Male', 'पुरुष') },
                    { value: 'other', label: t('Other', 'अन्य') },
                  ]}
                />
                <VFInput
                  label={t('Relationship', 'संबंध')}
                  value={relation}
                  onChange={(e) => setRelation(e.target.value)}
                  placeholder="Parent"
                />
              </>
            ) : (
              <VFInput
                label={t('Interested Class *', 'इच्छित कक्षा *')}
                value={appliedGradeLabel}
                onChange={(e) => setAppliedGradeLabel(e.target.value)}
                placeholder="Class 10"
                required
              />
            )}
          </div>
        </form>
      </VFDrawer>

      {/* Candidate Journey Detail & Stage-Gate Action Drawer */}
      <VFDrawer
        isOpen={Boolean(selectedCandidate)}
        onClose={() => setSelectedCandidate(null)}
        title={selectedCandidate?.candidate_name || ''}
        description={
          selectedCandidate
            ? `${selectedCandidate.application_number || ''} · ${selectedCandidate.applied_grade_label || ''}`
            : ''
        }
        className="max-w-lg"
        footerActions={
          selectedCandidate ? (
            <div className="flex items-center justify-end gap-2 w-full">
              <VFButton
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                onClick={() => setSelectedCandidate(null)}
              >
                {t('Close', 'बंद करें')}
              </VFButton>
              {(selectedCandidate.stage || 'submitted') === 'submitted' && (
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
        {selectedCandidate && (
          <div className="space-y-5">
            {actionError && (
              <div
                role="alert"
                className="p-3 rounded-[4px] border border-destructive/30 bg-destructive/10 text-xs text-destructive"
              >
                {actionError}
              </div>
            )}

            {/* Journey Stepper */}
            <div className="rounded-[4px] border border-border bg-slate-50/70 p-3.5 space-y-2.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                {t('Applicant Journey', 'आवेदन यात्रा')}
              </p>
              <div className="flex items-center gap-2">
                {columns.map((st, idx) => {
                  const currentIdx = columns.indexOf(
                    (selectedCandidate.stage as StageKey) || 'submitted',
                  );
                  const reached = idx <= currentIdx;
                  return (
                    <div key={st} className="flex-1 flex items-center gap-1.5">
                      <div
                        className={cn(
                          'h-7 flex-1 rounded-[3px] border text-[11px] font-bold flex items-center justify-center gap-1',
                          reached
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : 'bg-white border-border text-muted-foreground',
                        )}
                      >
                        {reached && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                        <span>{hi ? STAGE_META[st].labelHi : STAGE_META[st].labelEn}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Guardian & Candidate Info */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-[4px] border border-border bg-white">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {t('Guardian', 'अभिभावक')}
                </p>
                <p className="font-bold text-foreground mt-0.5">
                  {selectedCandidate.primary_guardian_name || selectedCandidate.guardian_name || '—'}
                </p>
              </div>
              <div className="p-3 rounded-[4px] border border-border bg-white">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {t('Phone', 'फ़ोन')}
                </p>
                {selectedCandidate.guardian_phone || selectedCandidate.phone ? (
                  <a
                    href={`tel:${selectedCandidate.guardian_phone || selectedCandidate.phone}`}
                    className="inline-flex items-center gap-1 font-mono font-bold text-primary hover:underline mt-0.5"
                  >
                    <Phone className="h-3 w-3" />
                    {selectedCandidate.guardian_phone || selectedCandidate.phone}
                  </a>
                ) : (
                  <p className="text-foreground mt-0.5">—</p>
                )}
              </div>
              <div className="p-3 rounded-[4px] border border-border bg-white">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {t('Class Applied', 'आवेदित कक्षा')}
                </p>
                <p className="font-bold text-foreground mt-0.5">
                  {selectedCandidate.applied_grade_label || '—'}
                </p>
              </div>
              <div className="p-3 rounded-[4px] border border-border bg-white">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {t('Stage', 'चरण')}
                </p>
                <VFBadge
                  variant={
                    STAGE_META[(selectedCandidate.stage as StageKey) || 'submitted']?.variant ||
                    'outline'
                  }
                  className="rounded-[3px] text-[10px] mt-0.5"
                >
                  {hi
                    ? STAGE_META[(selectedCandidate.stage as StageKey) || 'submitted']?.labelHi
                    : STAGE_META[(selectedCandidate.stage as StageKey) || 'submitted']?.labelEn}
                </VFBadge>
              </div>
            </div>

            {/* Enrollment Stage-Gate Form */}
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
