import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFConfirmDialog,
  VFDataTable,
  VFDatePicker,
  VFDrawer,
  VFInput,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFTextarea,
  type ColumnDef,
} from '@vidyafloww/ui';
import { useTranslation } from '../../hooks/useTranslation';

type Job = {
  id: string;
  title: string;
  organization: string;
  location: string;
  description: string;
  closes_on: string | null;
  is_open: boolean;
};
type ApplicationStatus = 'submitted' | 'shortlisted' | 'accepted' | 'declined' | 'withdrawn';
type Application = {
  id: string;
  full_name: string;
  admission_number: string;
  notes: string;
  status: ApplicationStatus;
};
type FormValues = Record<string, FormDataEntryValue | null>;
type Confirmation =
  | { kind: 'close'; job: Job }
  | { kind: 'status'; job: Job; application: Application; status: ApplicationStatus };

const jobsUrl = '/students/alumni/jobs/';
const applicationsUrl = (job: Job) => `${jobsUrl}${job.id}/applications/`;
const labels: Record<ApplicationStatus, [string, string]> = {
  submitted: ['Submitted', 'जमा'],
  shortlisted: ['Shortlisted', 'चयन सूची में'],
  accepted: ['Accepted', 'स्वीकृत'],
  declined: ['Declined', 'अस्वीकृत'],
  withdrawn: ['Withdrawn', 'वापस लिया'],
};
const nextStatuses: Partial<Record<ApplicationStatus, ApplicationStatus[]>> = {
  submitted: ['shortlisted', 'declined', 'withdrawn'],
  shortlisted: ['accepted', 'declined', 'withdrawn'],
};

export function AlumniJobs({
  scope,
  hasBranch,
  selector,
}: {
  scope: string;
  hasBranch: boolean;
  selector: ReactNode;
}) {
  const hi = useTranslation().lang === 'hi';
  const t = (en: string, hindi: string) => (hi ? hindi : en);
  const cache = useQueryClient();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [form, setForm] = useState<'job' | 'application' | null>(null);
  const [deadline, setDeadline] = useState('');
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const key = ['alumni-jobs', scope];
  const jobs = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Job[] }>(jobsUrl, { signal })).data.results,
  });
  const job = jobs.data?.find((record) => record.id === selected);
  const applicationKey = [...key, 'applications', selected];
  const applications = useQuery({
    queryKey: applicationKey,
    enabled: Boolean(job),
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Application[] }>(applicationsUrl(job!), { signal })).data
        .results,
  });
  const save = useMutation({
    mutationFn: async ({ kind, data }: { kind: 'job' | 'application'; data: FormValues }) => {
      if (kind === 'job')
        await apiClient.post(jobsUrl, { ...data, closes_on: data.closes_on || null });
      else if (job) await apiClient.post(applicationsUrl(job), data);
    },
    onSuccess: async (_, variables) => {
      await cache.invalidateQueries({ queryKey: variables.kind === 'job' ? key : applicationKey });
      setForm(null);
    },
  });
  const update = useMutation({
    mutationFn: async (action: Confirmation) => {
      if (action.kind === 'close') await apiClient.post(`${jobsUrl}${action.job.id}/close/`);
      else
        await apiClient.patch(`${applicationsUrl(action.job)}${action.application.id}/`, {
          status: action.status,
        });
    },
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: key });
      setConfirm(null);
    },
  });
  const openForm = (kind: 'job' | 'application') => {
    save.reset();
    setDeadline('');
    setForm(kind);
  };
  const ask = (action: Confirmation) => {
    update.reset();
    setConfirm(action);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (form && !save.isPending) {
      const data = Object.fromEntries(new FormData(event.currentTarget));
      if (form === 'job') data.closes_on = deadline;
      save.mutate({ kind: form, data });
    }
  };
  const filter = (values: string[]) =>
    values.join(' ').toLowerCase().includes(search.trim().toLowerCase());
  const label = (status: ApplicationStatus) => labels[status][hi ? 1 : 0];
  const cancel = t('Cancel', 'रद्द करें');
  const postJob = t('Post job', 'नौकरी पोस्ट करें');
  const recordApplication = t('Record application', 'आवेदन दर्ज करें');
  const searchLabel = job
    ? t('Search applications', 'आवेदन खोजें')
    : t('Search job postings', 'नौकरियाँ खोजें');

  const jobColumns: ColumnDef<Job>[] = [
    { header: t('Job', 'नौकरी'), accessorKey: 'title' },
    { header: t('Organization', 'संस्था'), accessorKey: 'organization' },
    { header: t('Location', 'स्थान'), accessorKey: 'location', cell: (row) => row.location || '—' },
    {
      header: t('Deadline', 'अंतिम तिथि'),
      accessorKey: 'closes_on',
      cell: (row) => row.closes_on || '—',
    },
    {
      header: t('Status', 'स्थिति'),
      accessorKey: 'is_open',
      cell: (row) => (
        <VFBadge variant={row.is_open ? 'success' : 'outline'}>
          {row.is_open ? t('Open', 'खुला') : t('Closed', 'बंद')}
        </VFBadge>
      ),
    },
    {
      header: t('Action', 'कार्रवाई'),
      accessorKey: 'actions',
      align: 'right',
      cell: (row) => (
        <VFButton
          size="sm"
          variant="outline"
          onClick={() => {
            setSearch('');
            setSelected(row.id);
          }}
        >
          {t('View applications', 'आवेदन देखें')}
        </VFButton>
      ),
    },
  ];
  const applicationColumns: ColumnDef<Application>[] = [
    { header: t('Graduate', 'पूर्व छात्र'), accessorKey: 'full_name' },
    { header: t('Admission number', 'प्रवेश क्रमांक'), accessorKey: 'admission_number' },
    { header: t('Status', 'स्थिति'), accessorKey: 'status', cell: (row) => label(row.status) },
    {
      header: t('Notes', 'टिप्पणी'),
      accessorKey: 'notes',
      cell: (row) => (
        <span className="block max-w-xs whitespace-normal break-words">{row.notes || '—'}</span>
      ),
    },
    {
      header: t('Action', 'कार्रवाई'),
      accessorKey: 'actions',
      align: 'right',
      cell: (row) =>
        job && nextStatuses[row.status] ? (
          <VFSelect
            size="sm"
            value={confirm?.kind === 'status' && confirm.application.id === row.id ? confirm.status : ''}
            wrapperClassName="min-w-36"
            placeholder={t('Update status', 'स्थिति बदलें')}
            onChange={(event) =>
              ask({
                kind: 'status',
                job,
                application: row,
                status: event.target.value as ApplicationStatus,
              })
            }
            options={
              nextStatuses[row.status]?.map((status) => ({
                value: status,
                label: label(status),
              })) ?? []
            }
          />
        ) : (
          '—'
        ),
    },
  ];
  const currentQuery = job ? applications : jobs;
  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex min-w-0 items-center gap-2">
          {selector}
          {job && (
            <VFButton
              size="sm"
              variant="outline"
              onClick={() => {
                setSearch('');
                setSelected(null);
              }}
            >
              {t('Back to jobs', 'नौकरियों पर वापस')}
            </VFButton>
          )}
          <VFSearchBar
            size="sm"
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={search}
            onSearch={setSearch}
          />
        </div>
        <div className="flex items-center gap-2">
          {job?.is_open && (
            <>
              <VFButton size="sm" variant="outline" onClick={() => ask({ kind: 'close', job })}>
                {t('Close posting', 'पोस्टिंग बंद करें')}
              </VFButton>
              <VFButton size="sm" onClick={() => openForm('application')}>
                {recordApplication}
              </VFButton>
            </>
          )}
          {!job && (
            <VFButton
              size="sm"
              disabled={!hasBranch || !jobs.isSuccess}
              onClick={() => openForm('job')}
            >
              {postJob}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>
      {job && (
        <div className="shrink-0 rounded-[4px] border border-border bg-card p-3 text-sm">
          <h2 className="font-semibold">
            {job.title} · {job.organization}
          </h2>
          {job.description && (
            <p className="max-h-24 overflow-y-auto whitespace-pre-wrap break-words text-muted-foreground">
              {job.description}
            </p>
          )}
        </div>
      )}
      {!hasBranch && !job && (
        <p className="text-xs text-muted-foreground">
          {t('Select a branch to post a job.', 'नौकरी पोस्ट करने के लिए शाखा चुनें।')}
        </p>
      )}
      {currentQuery.isError ? (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-[4px] border border-border bg-card p-3 text-sm"
        >
          {t('Could not load this register.', 'यह रजिस्टर लोड नहीं हो सका।')}
          <VFButton size="sm" variant="outline" onClick={() => void currentQuery.refetch()}>
            {t('Retry', 'फिर कोशिश करें')}
          </VFButton>
        </div>
      ) : job ? (
        <VFDataTable
          columns={applicationColumns}
          data={(applications.data ?? []).filter((row) =>
            filter([row.full_name, row.admission_number, label(row.status)]),
          )}
          showSearch={false}
          showColumnToggle={false}
          isLoading={applications.isPending}
          emptyTitle={t('No matching applications', 'कोई मिलता आवेदन नहीं')}
        />
      ) : (
        <VFDataTable
          columns={jobColumns}
          data={(jobs.data ?? []).filter((row) =>
            filter([row.title, row.organization, row.location]),
          )}
          showSearch={false}
          showColumnToggle={false}
          isLoading={jobs.isPending}
          emptyTitle={t('No matching job postings', 'कोई मिलती नौकरी नहीं')}
        />
      )}
      <VFDrawer
        isOpen={Boolean(form)}
        onClose={() => {
          if (!save.isPending) setForm(null);
        }}
        title={form === 'job' ? postJob : recordApplication}
        footerActions={
          <>
            <VFButton
              size="sm"
              variant="outline"
              disabled={save.isPending}
              onClick={() => setForm(null)}
            >
              {cancel}
            </VFButton>
            <VFButton size="sm" form="alumni-job-form" type="submit" isLoading={save.isPending}>
              {t('Save', 'सहेजें')}
            </VFButton>
          </>
        }
      >
        {form && (
          <form id="alumni-job-form" className="space-y-3" onSubmit={submit} key={form}>
            {form === 'job' ? (
              <>
                <VFInput label={t('Job title', 'पद')} name="title" maxLength={120} required />
                <VFInput
                  label={t('Organization', 'संस्था')}
                  name="organization"
                  maxLength={150}
                  required
                />
                <VFInput label={t('Location', 'स्थान')} name="location" maxLength={120} />
                <VFDatePicker
                  label={t('Deadline', 'अंतिम तिथि')}
                  placeholder={t('Select a deadline', 'अंतिम तिथि चुनें')}
                  value={deadline}
                  onChange={(event) => setDeadline(event.target.value)}
                />
                <VFTextarea label={t('Description', 'विवरण')} name="description" maxLength={4000} />
              </>
            ) : (
              <>
                <VFInput
                  label={t('Graduate admission number', 'पूर्व छात्र का प्रवेश क्रमांक')}
                  name="admission_number"
                  maxLength={50}
                  required
                />
                <VFTextarea label={t('Notes', 'टिप्पणी')} name="notes" maxLength={2000} />
              </>
            )}
            {save.isError && (
              <p role="alert" className="text-sm text-destructive">
                {form === 'job'
                  ? t(
                      'Could not post the job. Check the form and deadline.',
                      'नौकरी पोस्ट नहीं हुई। फ़ॉर्म और अंतिम तिथि जाँचें।',
                    )
                  : t(
                      'Could not record the application. Check the admission number and whether an application already exists.',
                      'आवेदन दर्ज नहीं हुआ। प्रवेश क्रमांक और पहले से दर्ज आवेदन जाँचें।',
                    )}
              </p>
            )}
          </form>
        )}
      </VFDrawer>
      <VFConfirmDialog
        isOpen={Boolean(confirm)}
        onClose={() => {
          if (!update.isPending) {
            setConfirm(null);
            update.reset();
          }
        }}
        onConfirm={() => {
          if (confirm && !update.isPending) update.mutate(confirm);
        }}
        cancelLabel={cancel}
        confirmLabel={t('Confirm', 'पुष्टि करें')}
        title={
          confirm?.kind === 'close'
            ? t('Close job posting?', 'नौकरी पोस्टिंग बंद करें?')
            : t('Update application status?', 'आवेदन की स्थिति बदलें?')
        }
        description={
          update.isError
            ? t(
                'Could not update this record. Close this dialog and refresh before trying again.',
                'रिकॉर्ड अपडेट नहीं हुआ। फिर कोशिश करने से पहले संवाद बंद करें और पेज रीफ़्रेश करें।',
              )
            : confirm?.kind === 'close'
              ? t(
                  'The job will stop accepting new applications.',
                  'इस नौकरी के नए आवेदन बंद हो जाएँगे।',
                )
              : confirm?.kind === 'status'
                ? `${confirm.application.full_name} · ${label(confirm.status)}`
                : ''
        }
        isLoading={update.isPending}
        variant="warning"
      />
    </VFPageContainer>
  );
}
