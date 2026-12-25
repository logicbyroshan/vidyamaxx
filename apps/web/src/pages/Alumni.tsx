import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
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
  type ColumnDef,
} from '@vidyafloww/ui';
import { Plus } from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import { AlumniJobs } from './alumni/AlumniJobs';

const outcomes = {
  unknown: ['Unknown', 'अज्ञात'],
  seeking: ['Seeking work', 'रोज़गार की तलाश'],
  studying: ['Further studies', 'उच्च शिक्षा'],
  placed: ['Employed', 'कार्यरत'],
};
type Row = {
  id: string;
  full_name: string;
  admission_number: string;
  graduated_on: string;
  final_class: string;
  outcome: keyof typeof outcomes;
  organization: string;
  position: string;
};
const url = '/api/v1/students/alumni/';

export default function Alumni() {
  const hi = useTranslation().lang === 'hi';
  const member = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const [register, setRegister] = useState('directory');
  const scope = [member?.id, member?.school_id, branch].join('/');
  if (!member?.school_id || member.user_type !== 'SCHOOL_ADMIN') return null;

  const selector = (
    <VFSelect
      size="sm"
      value={register}
      wrapperClassName="min-w-48"
      onChange={(event) => setRegister(String(event.target.value))}
      options={[
        { value: 'directory', label: hi ? 'पूर्व छात्र निर्देशिका' : 'Alumni directory' },
        { value: 'jobs', label: hi ? 'नौकरियाँ और आवेदन' : 'Jobs and applications' },
      ]}
    />
  );
  return register === 'jobs' ? (
    <AlumniJobs key={scope} scope={scope} hasBranch={Boolean(branch)} selector={selector} />
  ) : (
    <Directory key={scope} scope={scope} selector={selector} />
  );
}

function Directory({ scope, selector }: { scope: string; selector: ReactNode }) {
  const hi = useTranslation().lang === 'hi';
  const t = (en: string, hindi: string) => (hi ? hindi : en);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<Row | 'graduate' | null>(null);
  const [graduatedOn, setGraduatedOn] = useState('');
  const [graduation, setGraduation] = useState<Record<string, FormDataEntryValue> | null>(null);
  const [validation, setValidation] = useState('');
  const cache = useQueryClient();
  const queryKey = ['alumni', scope];
  const list = useQuery({
    queryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Row[] }>(url, { signal })).data.results,
  });
  const save = useMutation({
    mutationFn: async ({ id, data }: { id?: string; data: Record<string, FormDataEntryValue> }) => {
      if (id) await apiClient.patch(url + id + '/', data);
      else await apiClient.post(url, data);
    },
    onSuccess: async () => {
      setDraft(null);
      await cache.invalidateQueries({ queryKey });
    },
  });

  const open = (row: Row | 'graduate') => {
    setGraduatedOn('');
    setValidation('');
    save.reset();
    setDraft(row);
  };
  const close = () => {
    if (!save.isPending) setDraft(null);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft || save.isPending) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setValidation('');
    if (draft === 'graduate') {
      const admission = String(data.admission_number ?? '').trim();
      if (!admission || !graduatedOn) {
        setValidation(t('Enter an admission number and date.', 'प्रवेश संख्या और तिथि दर्ज करें।'));
        return;
      }
      setGraduation({ admission_number: admission, graduated_on: graduatedOn });
    } else {
      save.mutate({ id: draft.id, data });
    }
  };

  const label = (outcome: Row['outcome']) => outcomes[outcome]?.[hi ? 1 : 0] ?? '—';
  const rows =
    list.data?.filter((row) =>
      [
        row.full_name,
        row.admission_number,
        row.final_class,
        row.graduated_on,
        row.organization,
        row.position,
        label(row.outcome),
      ]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    ) ?? [];
  const columns: ColumnDef<Row>[] = [
    {
      header: t('Graduate', 'छात्र'),
      accessorKey: 'full_name',
      cell: (row) => (
        <div>
          <div className="font-medium">{row.full_name}</div>
          <div className="text-xs text-muted-foreground">{row.admission_number}</div>
        </div>
      ),
    },
    { header: t('Class', 'कक्षा'), accessorKey: 'final_class' },
    { header: t('Graduation date', 'स्नातक तिथि'), accessorKey: 'graduated_on' },
    { header: t('Outcome', 'स्थिति'), accessorKey: 'outcome', cell: (row) => label(row.outcome) },
    {
      header: t('Organization', 'संस्था'),
      accessorKey: 'organization',
      cell: (row) => row.organization || '—',
    },
    {
      header: t('Role or course', 'पद या पाठ्यक्रम'),
      accessorKey: 'position',
      cell: (row) => row.position || '—',
    },
    {
      header: t('Action', 'कार्रवाई'),
      accessorKey: 'actions',
      align: 'right',
      cell: (row) => (
        <VFButton size="sm" variant="outline" onClick={() => open(row)}>
          {t('Edit outcome', 'स्थिति बदलें')}
        </VFButton>
      ),
    },
  ];
  const graduateLabel = t('Record graduation', 'स्नातक दर्ज करें');
  const cancel = t('Cancel', 'रद्द करें');
  const searchLabel = t('Search by name, year or organization', 'नाम, वर्ष या संस्था खोजें');

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex items-center gap-2">
          {selector}
          <VFSearchBar
            value={search}
            onSearch={setSearch}
            aria-label={searchLabel}
            placeholder={searchLabel}
          />
        </div>
        <VFButton
          size="sm"
          leftIcon={<Plus className="h-3.5 w-3.5" />}
          disabled={!list.isSuccess}
          onClick={() => open('graduate')}
        >
          {graduateLabel}
        </VFButton>
      </VFPageToolbar>

      {list.isError ? (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-[4px] border border-border bg-card p-3 text-sm"
        >
          {t('Could not load the alumni directory.', 'पूर्व छात्र निर्देशिका लोड नहीं हुई।')}
          <VFButton size="sm" variant="outline" onClick={() => void list.refetch()}>
            {t('Retry', 'फिर कोशिश करें')}
          </VFButton>
        </div>
      ) : (
        <VFDataTable
          columns={columns}
          data={rows}
          showSearch={false}
          showColumnToggle={false}
          isLoading={list.isPending}
          emptyTitle={
            search.trim()
              ? t('No matching graduates', 'कोई मिलता रिकॉर्ड नहीं')
              : t('No graduates recorded', 'कोई स्नातक दर्ज नहीं है')
          }
          emptyDescription={
            search.trim()
              ? t('Try a different search.', 'अलग खोज शब्द आज़माएँ।')
              : t(
                  'Record a graduation to add a student to this directory.',
                  'छात्र को जोड़ने के लिए स्नातक दर्ज करें।',
                )
          }
        />
      )}

      <VFDrawer
        isOpen={Boolean(draft)}
        onClose={close}
        title={
          draft === 'graduate'
            ? graduateLabel
            : t('Edit placement outcome', 'रोज़गार की स्थिति बदलें')
        }
        description={draft && draft !== 'graduate' ? draft.full_name : undefined}
        footerActions={
          <>
            <VFButton size="sm" variant="outline" disabled={save.isPending} onClick={close}>
              {cancel}
            </VFButton>
            <VFButton size="sm" type="submit" form="alumni-form" isLoading={save.isPending}>
              {draft === 'graduate' ? t('Continue', 'आगे बढ़ें') : t('Save', 'सहेजें')}
            </VFButton>
          </>
        }
      >
        {draft && (
          <form
            key={draft === 'graduate' ? 'graduate' : draft.id}
            id="alumni-form"
            className="space-y-3"
            onSubmit={submit}
          >
            {draft === 'graduate' ? (
              <>
                <VFInput
                  label={t('Admission number', 'प्रवेश क्रमांक')}
                  required
                  name="admission_number"
                  maxLength={50}
                />
                <VFDatePicker
                  label={t('Graduation date', 'स्नातक तिथि')}
                  value={graduatedOn}
                  onChange={(e) => setGraduatedOn(e.target.value)}
                />
              </>
            ) : (
              <>
                <VFSelect
                  label={t('Outcome', 'स्थिति')}
                  name="outcome"
                  value={draft.outcome}
                  onChange={(e) =>
                    setDraft({ ...draft, outcome: String(e.target.value) as Row['outcome'] })
                  }
                  options={Object.entries(outcomes).map(([key, labels]) => ({
                    value: key,
                    label: labels[hi ? 1 : 0],
                  }))}
                />
                {['placed', 'studying'].includes(draft.outcome) && (
                  <>
                    <VFInput
                      label={t('Organization', 'संस्था')}
                      required
                      maxLength={150}
                      name="organization"
                      defaultValue={draft.organization}
                    />
                    <VFInput
                      label={t('Role or course', 'पद या पाठ्यक्रम')}
                      maxLength={120}
                      name="position"
                      defaultValue={draft.position}
                    />
                  </>
                )}
              </>
            )}
            {(validation || save.isError) && (
              <p role="alert" className="text-sm text-destructive">
                {validation ||
                  t(
                    'Could not save. Check the details and enrolment status.',
                    'विवरण और छात्र की नामांकन स्थिति जाँचें।',
                  )}
              </p>
            )}
          </form>
        )}
      </VFDrawer>
      <VFConfirmDialog
        isOpen={Boolean(graduation)}
        title={t('Confirm graduation', 'स्नातक की पुष्टि करें')}
        description={t(
          'This will close active enrolments and add the student to the alumni directory.',
          'इससे सक्रिय नामांकन बंद होगा और छात्र पूर्व छात्र निर्देशिका में जुड़ जाएगा।',
        )}
        confirmLabel={graduateLabel}
        cancelLabel={cancel}
        variant="warning"
        onClose={() => setGraduation(null)}
        onConfirm={() => {
          if (!graduation || save.isPending) return;
          save.mutate({ data: graduation });
          setGraduation(null);
        }}
      />
    </VFPageContainer>
  );
}
