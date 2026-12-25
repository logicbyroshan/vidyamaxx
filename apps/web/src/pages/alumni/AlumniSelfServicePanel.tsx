import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFDataTable,
  VFDrawer,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  type ColumnDef,
} from '@vidyafloww/ui';
import { ShieldCheck, ShieldAlert } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

type SelfProfile = {
  id: string;
  full_name: string;
  admission_number: string;
  school_name: string;
  graduated_on: string;
  final_class: string;
  outcome: string;
  organization: string;
  position: string;
  verified_email: string;
  identity_verified_at: string;
};

type SelfProfileResponse = {
  is_verified: boolean;
  profile: SelfProfile | null;
};

type SelfJob = {
  id: string;
  title: string;
  organization: string;
  location: string;
  description: string;
  closes_on: string | null;
  is_open: boolean;
  has_applied: boolean;
};

type ApplicationStatus = 'submitted' | 'shortlisted' | 'accepted' | 'declined' | 'withdrawn';

type SelfApplication = {
  id: string;
  job_id: string;
  job_title: string;
  organization: string;
  location: string;
  closes_on: string | null;
  status: ApplicationStatus;
  can_withdraw: boolean;
  created_at: string;
  updated_at: string;
};

const statusLabels: Record<ApplicationStatus, [string, string]> = {
  submitted: ['Submitted', 'जमा'],
  shortlisted: ['Shortlisted', 'चयन सूची में'],
  accepted: ['Accepted', 'स्वीकृत'],
  declined: ['Declined', 'अस्वीकृत'],
  withdrawn: ['Withdrawn', 'वापस लिया'],
};

const baseUrl = '/api/v1/students/alumni/me/';

export function AlumniSelfServicePanel({
  scope,
  selector,
}: {
  scope: string;
  selector?: ReactNode;
}) {
  const hi = useTranslation().lang === 'hi';
  const t = (en: string, hindi: string) => (hi ? hindi : en);
  const cache = useQueryClient();

  const [tab, setTab] = useState<'jobs' | 'applications'>('jobs');
  const [search, setSearch] = useState('');
  const [applyJob, setApplyJob] = useState<SelfJob | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<SelfApplication | null>(null);

  const profileKey = ['alumni-self-profile', scope];
  const jobsKey = ['alumni-self-jobs', scope];
  const appsKey = ['alumni-self-applications', scope];

  const profileQuery = useQuery({
    queryKey: profileKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<SelfProfileResponse>(baseUrl, { signal })).data,
  });

  const isVerified = Boolean(profileQuery.data?.is_verified && profileQuery.data.profile);
  const profile = profileQuery.data?.profile ?? null;

  const jobsQuery = useQuery({
    queryKey: jobsKey,
    enabled: isVerified,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: SelfJob[] }>(`${baseUrl}jobs/`, { signal })).data.results,
  });

  const appsQuery = useQuery({
    queryKey: appsKey,
    enabled: isVerified,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: SelfApplication[] }>(`${baseUrl}applications/`, { signal }))
        .data.results,
  });

  const applyMutation = useMutation({
    mutationFn: async (jobId: string) => {
      await apiClient.post(`${baseUrl}jobs/${jobId}/apply/`);
    },
    onSuccess: async () => {
      setApplyJob(null);
      await Promise.all([
        cache.invalidateQueries({ queryKey: jobsKey }),
        cache.invalidateQueries({ queryKey: appsKey }),
      ]);
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: async (applicationId: string) => {
      await apiClient.post(`${baseUrl}applications/${applicationId}/withdraw/`);
    },
    onSuccess: async () => {
      setWithdrawTarget(null);
      await Promise.all([
        cache.invalidateQueries({ queryKey: jobsKey }),
        cache.invalidateQueries({ queryKey: appsKey }),
      ]);
    },
  });

  const statusLabel = (s: ApplicationStatus) => statusLabels[s]?.[hi ? 1 : 0] ?? s;
  const filter = (values: (string | null | undefined)[]) =>
    values
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase());

  const cancel = t('Cancel', 'रद्द करें');

  const jobColumns: ColumnDef<SelfJob>[] = [
    { header: t('Job', 'नौकरी'), accessorKey: 'title' },
    { header: t('Organization', 'संस्था'), accessorKey: 'organization' },
    { header: t('Location', 'स्थान'), accessorKey: 'location', cell: (row) => row.location || '—' },
    {
      header: t('Deadline', 'अंतिम तिथि'),
      accessorKey: 'closes_on',
      cell: (row) => row.closes_on || '—',
    },
    {
      header: t('Action', 'कार्रवाई'),
      accessorKey: 'actions',
      align: 'right',
      cell: (row) =>
        row.has_applied ? (
          <VFBadge variant="outline" className="rounded-[4px]">
            {t('Applied', 'आवेदित')}
          </VFBadge>
        ) : (
          <VFButton
            size="sm"
            onClick={() => {
              applyMutation.reset();
              setApplyJob(row);
            }}
          >
            {t('Apply', 'आवेदन करें')}
          </VFButton>
        ),
    },
  ];

  const appColumns: ColumnDef<SelfApplication>[] = [
    { header: t('Job', 'नौकरी'), accessorKey: 'job_title' },
    { header: t('Organization', 'संस्था'), accessorKey: 'organization' },
    { header: t('Location', 'स्थान'), accessorKey: 'location', cell: (row) => row.location || '—' },
    {
      header: t('Status', 'स्थिति'),
      accessorKey: 'status',
      cell: (row) => (
        <VFBadge
          variant={
            row.status === 'accepted'
              ? 'success'
              : row.status === 'declined' || row.status === 'withdrawn'
                ? 'outline'
                : 'default'
          }
          className="rounded-[4px]"
        >
          {statusLabel(row.status)}
        </VFBadge>
      ),
    },
    {
      header: t('Action', 'कार्रवाई'),
      accessorKey: 'actions',
      align: 'right',
      cell: (row) =>
        row.can_withdraw ? (
          <VFButton
            size="sm"
            variant="outline"
            onClick={() => {
              withdrawMutation.reset();
              setWithdrawTarget(row);
            }}
          >
            {t('Withdraw', 'वापस लें')}
          </VFButton>
        ) : (
          '—'
        ),
    },
  ];

  if (profileQuery.isPending) {
    return (
      <VFPageContainer className="overflow-hidden">
        {selector && <VFPageToolbar>{selector}</VFPageToolbar>}
        <VFCard className="rounded-[4px] p-6 text-sm text-muted-foreground">
          {t('Checking graduate verification status…', 'पूर्व छात्र सत्यापन स्थिति जाँची जा रही है…')}
        </VFCard>
      </VFPageContainer>
    );
  }

  if (profileQuery.isError) {
    return (
      <VFPageContainer className="overflow-hidden">
        {selector && <VFPageToolbar>{selector}</VFPageToolbar>}
        <div
          role="alert"
          className="flex items-center gap-3 rounded-[4px] border border-border bg-card p-4 text-sm"
        >
          {t(
            'Could not load your alumni self-service profile.',
            'आपकी पूर्व छात्र स्व-सेवा प्रोफ़ाइल लोड नहीं हो सकी।',
          )}
          <VFButton size="sm" variant="outline" onClick={() => void profileQuery.refetch()}>
            {t('Retry', 'फिर कोशिश करें')}
          </VFButton>
        </div>
      </VFPageContainer>
    );
  }

  if (!isVerified || !profile) {
    return (
      <VFPageContainer className="overflow-hidden">
        {selector && <VFPageToolbar>{selector}</VFPageToolbar>}
        <VFCard className="rounded-[4px] border border-border p-6">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold">
                {t('Graduate identity verification required', 'पूर्व छात्र पहचान सत्यापन आवश्यक है')}
              </h2>
              <p className="text-sm text-muted-foreground">
                {t(
                  'Your account is not yet linked to a verified alumni record in this school. Please ask your school administrator to verify your graduate identity before browsing same-school job postings or tracking applications.',
                  'आपका खाता अभी इस विद्यालय के किसी सत्यापित पूर्व छात्र रिकॉर्ड से जुड़ा नहीं है। समान विद्यालय की नौकरियाँ देखने या आवेदन ट्रैक करने से पहले कृपया अपने विद्यालय प्रशासक से पहचान सत्यापित कराएँ।',
                )}
              </p>
            </div>
          </div>
        </VFCard>
      </VFPageContainer>
    );
  }

  const activeQuery = tab === 'jobs' ? jobsQuery : appsQuery;

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex min-w-0 items-center gap-2">
          {selector}
          <div className="flex items-center gap-1 rounded-[4px] border border-border bg-muted/40 p-0.5">
            <VFButton
              size="sm"
              variant={tab === 'jobs' ? 'primary' : 'ghost'}
              className="rounded-[4px]"
              onClick={() => {
                setSearch('');
                setTab('jobs');
              }}
            >
              {t('Open jobs', 'खुली नौकरियाँ')}
            </VFButton>
            <VFButton
              size="sm"
              variant={tab === 'applications' ? 'primary' : 'ghost'}
              className="rounded-[4px]"
              onClick={() => {
                setSearch('');
                setTab('applications');
              }}
            >
              {t('My applications', 'मेरे आवेदन')}
            </VFButton>
          </div>
          <VFSearchBar
            size="sm"
            value={search}
            onSearch={setSearch}
            aria-label={tab === 'jobs' ? t('Search open jobs', 'खुली नौकरियाँ खोजें') : t('Search my applications', 'मेरे आवेदन खोजें')}
            placeholder={tab === 'jobs' ? t('Search open jobs', 'खुली नौकरियाँ खोजें') : t('Search my applications', 'मेरे आवेदन खोजें')}
          />
        </div>
      </VFPageToolbar>

      <VFCard className="shrink-0 rounded-[4px] border border-border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span className="font-semibold">{profile.full_name}</span>
            <span className="text-muted-foreground">({profile.admission_number})</span>
            <VFBadge variant="success" className="rounded-[4px]">
              {t('Verified graduate', 'सत्यापित पूर्व छात्र')}
            </VFBadge>
          </div>
          <div className="text-xs text-muted-foreground">
            {profile.school_name}
            {profile.final_class ? ` · ${profile.final_class}` : ''}
            {profile.graduated_on ? ` · ${t('Graduated', 'स्नातक')}: ${profile.graduated_on}` : ''}
          </div>
        </div>
      </VFCard>

      {activeQuery.isError ? (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-[4px] border border-border bg-card p-3 text-sm"
        >
          {t('Could not load this view.', 'यह जानकारी लोड नहीं हो सकी।')}
          <VFButton size="sm" variant="outline" onClick={() => void activeQuery.refetch()}>
            {t('Retry', 'फिर कोशिश करें')}
          </VFButton>
        </div>
      ) : tab === 'jobs' ? (
        <VFDataTable
          columns={jobColumns}
          data={(jobsQuery.data ?? []).filter((row) =>
            filter([row.title, row.organization, row.location]),
          )}
          showSearch={false}
          showColumnToggle={false}
          isLoading={jobsQuery.isPending}
          emptyTitle={t('No open jobs right now', 'अभी कोई खुली नौकरी नहीं है')}
          emptyDescription={t(
            'Open jobs posted by your school will appear here.',
            'आपके विद्यालय द्वारा पोस्ट की गई खुली नौकरियाँ यहाँ दिखेंगी।',
          )}
        />
      ) : (
        <VFDataTable
          columns={appColumns}
          data={(appsQuery.data ?? []).filter((row) =>
            filter([row.job_title, row.organization, row.location, statusLabel(row.status)]),
          )}
          showSearch={false}
          showColumnToggle={false}
          isLoading={appsQuery.isPending}
          emptyTitle={t('No applications submitted yet', 'अभी कोई आवेदन जमा नहीं किया गया')}
          emptyDescription={t(
            'Applications you submit will appear here privately.',
            'आपके द्वारा जमा किए गए आवेदन यहाँ निजी रूप से दिखेंगे।',
          )}
        />
      )}

      <VFDrawer
        isOpen={Boolean(applyJob)}
        onClose={() => {
          if (!applyMutation.isPending) setApplyJob(null);
        }}
        title={t('Apply for job', 'नौकरी के लिए आवेदन करें')}
        description={applyJob ? `${applyJob.title} · ${applyJob.organization}` : undefined}
        footerActions={
          <>
            <VFButton
              size="sm"
              variant="outline"
              disabled={applyMutation.isPending}
              onClick={() => setApplyJob(null)}
            >
              {cancel}
            </VFButton>
            <VFButton
              size="sm"
              isLoading={applyMutation.isPending}
              onClick={() => {
                if (applyJob && !applyMutation.isPending) applyMutation.mutate(applyJob.id);
              }}
            >
              {t('Submit application', 'आवेदन जमा करें')}
            </VFButton>
          </>
        }
      >
        {applyJob && (
          <div className="space-y-3 text-sm">
            <div>
              <div className="text-xs font-medium text-muted-foreground">
                {t('Role', 'पद')}
              </div>
              <div className="font-medium">{applyJob.title}</div>
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground">
                {t('Organization', 'संस्था')}
              </div>
              <div>{applyJob.organization}</div>
            </div>
            {applyJob.location && (
              <div>
                <div className="text-xs font-medium text-muted-foreground">
                  {t('Location', 'स्थान')}
                </div>
                <div>{applyJob.location}</div>
              </div>
            )}
            {applyJob.closes_on && (
              <div>
                <div className="text-xs font-medium text-muted-foreground">
                  {t('Deadline', 'अंतिम तिथि')}
                </div>
                <div>{applyJob.closes_on}</div>
              </div>
            )}
            {applyJob.description && (
              <div>
                <div className="text-xs font-medium text-muted-foreground">
                  {t('Description', 'विवरण')}
                </div>
                <p className="whitespace-pre-wrap break-words text-muted-foreground">
                  {applyJob.description}
                </p>
              </div>
            )}
            <p className="rounded-[4px] border border-border bg-muted/40 p-2.5 text-xs text-muted-foreground">
              {t(
                `Submitting as verified graduate ${profile.full_name} (${profile.admission_number}).`,
                `सत्यापित पूर्व छात्र ${profile.full_name} (${profile.admission_number}) के रूप में आवेदन जमा किया जाएगा।`,
              )}
            </p>
            {applyMutation.isError && (
              <p role="alert" className="text-sm text-destructive">
                {t(
                  'Could not submit application. The job may be closed or you may have already applied.',
                  'आवेदन जमा नहीं हो सका। संभव है कि नौकरी बंद हो या आप पहले आवेदन कर चुके हों।',
                )}
              </p>
            )}
          </div>
        )}
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(withdrawTarget)}
        onClose={() => {
          if (!withdrawMutation.isPending) {
            setWithdrawTarget(null);
            withdrawMutation.reset();
          }
        }}
        onConfirm={() => {
          if (withdrawTarget && !withdrawMutation.isPending) {
            withdrawMutation.mutate(withdrawTarget.id);
          }
        }}
        title={t('Withdraw application?', 'आवेदन वापस लें?')}
        description={
          withdrawMutation.isError
            ? t(
                'Could not withdraw this application. Refresh and try again.',
                'आवेदन वापस नहीं लिया जा सका। रीफ़्रेश करके फिर कोशिश करें।',
              )
            : withdrawTarget
              ? `${withdrawTarget.job_title} · ${withdrawTarget.organization}`
              : ''
        }
        confirmLabel={t('Withdraw', 'वापस लें')}
        cancelLabel={cancel}
        isLoading={withdrawMutation.isPending}
        variant="warning"
      />
    </VFPageContainer>
  );
}
