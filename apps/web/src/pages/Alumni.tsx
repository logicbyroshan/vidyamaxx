import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFButton, VFCard, VFDatePicker, VFInput, VFPageContainer, VFSelect, VFTable } from '@vidyafloww/ui';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';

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
const input = 'rounded-[4px] border border-border bg-background p-2 text-sm';

export default function Alumni() {
  const member = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const scope = [member?.id, member?.school_id, branch].join('/');
  return member?.school_id && member.user_type === 'SCHOOL_ADMIN' ? (
    <Directory key={scope} scope={scope} />
  ) : null;
}

function Directory({ scope }: { scope: string }) {
  const hi = useTranslation().lang === 'hi';
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<Row | 'graduate' | null>(null);
  const [graduatedOn, setGraduatedOn] = useState('');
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
    mutationFn: async (data: FormData) => {
      if (draft === 'graduate') await apiClient.post(url, Object.fromEntries(data));
      else if (draft) await apiClient.patch(url + draft.id + '/', Object.fromEntries(data));
    },
    onSuccess: async () => {
      setDraft(null);
      setSearch('');
      await cache.invalidateQueries({ queryKey });
    },
  });
  const rows =
    list.data?.filter((row) =>
      [
        row.full_name,
        row.admission_number,
        row.final_class,
        row.graduated_on,
        row.organization,
        row.position,
        outcomes[row.outcome][hi ? 1 : 0],
      ]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    ) ?? [];
  const affiliated =
    draft && draft !== 'graduate' && ['placed', 'studying'].includes(draft.outcome);
  return (
    <VFPageContainer className="space-y-4">
      <header className="flex items-center gap-3">
        <h1 className="mr-auto text-xl font-bold">
          {hi ? 'पूर्व छात्र और रोज़गार' : 'Alumni and placements'}
        </h1>
        <VFButton disabled={!!draft || !list.isSuccess} onClick={() => setDraft('graduate')}>
          {hi ? 'स्नातक दर्ज करें' : 'Record graduation'}
        </VFButton>
      </header>
      {draft && (
        <VFCard className="p-4">
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (
                draft === 'graduate' &&
                !window.confirm(
                  hi
                    ? 'सक्रिय नामांकन बंद करके छात्र को पूर्व छात्र के रूप में दर्ज करें?'
                    : 'Close active enrolments and record this student as a graduate?',
                )
              )
                return;
              save.mutate(new FormData(e.currentTarget));
            }}
          >
            {draft === 'graduate' ? (
              <>
                <VFInput
                  label={hi ? 'प्रवेश क्रमांक' : 'Admission number'}
                  required
                  name="admission_number"
                  maxLength={50}
                />
                <div className="space-y-1">
                  <span className="block text-xs font-semibold text-foreground">
                    {hi ? 'स्नातक तिथि' : 'Graduation date'}
                  </span>
                  <input type="hidden" name="graduated_on" value={graduatedOn} required />
                  <VFDatePicker value={graduatedOn} onChange={(e) => setGraduatedOn(e.target.value)} />
                </div>
              </>
            ) : (
              <>
                <strong>{draft.full_name}</strong>
                <VFSelect
                  label={hi ? 'स्थिति' : 'Outcome'}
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
                {affiliated && (
                  <>
                    <label>
                      {hi ? 'संस्था' : 'Organization'}{' '}
                      <input
                        className={input}
                        required
                        maxLength={150}
                        name="organization"
                        defaultValue={draft.organization}
                      />
                    </label>
                    <label>
                      {hi ? 'पद या पाठ्यक्रम' : 'Role or course'}{' '}
                      <input
                        className={input}
                        maxLength={120}
                        name="position"
                        defaultValue={draft.position}
                      />
                    </label>
                  </>
                )}
              </>
            )}
            <VFButton type="submit" disabled={save.isPending}>
              {hi ? 'सहेजें' : 'Save'}
            </VFButton>
            <VFButton
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => {
                setDraft(null);
                save.reset();
              }}
            >
              {hi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            {save.isError && (
              <p role="alert" className="text-destructive">
                {hi
                  ? 'विवरण और छात्र की स्थिति जाँचें।'
                  : 'Could not save. Check the details and enrolment status.'}
              </p>
            )}
          </form>
        </VFCard>
      )}
      <VFCard className="space-y-3 p-4">
        <input
          type="search"
          className={input + ' w-full'}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={hi ? 'नाम, वर्ष या संस्था खोजें' : 'Search by name, year or organization'}
        />
        {list.isPending ? (
          <p>{hi ? 'लोड हो रहा है…' : 'Loading…'}</p>
        ) : list.isError ? (
          <VFButton onClick={() => void list.refetch()}>
            {hi ? 'पुनः प्रयास करें' : 'Retry loading directory'}
          </VFButton>
        ) : !rows.length ? (
          <p>{hi ? 'कोई रिकॉर्ड नहीं' : 'No matching graduates'}</p>
        ) : (
          <VFTable>
            <thead>
              <tr>
                {(hi
                  ? [
                      'छात्र',
                      'कक्षा',
                      'स्नातक तिथि',
                      'स्थिति',
                      'संस्था',
                      'पद या पाठ्यक्रम',
                      'कार्रवाई',
                    ]
                  : [
                      'Graduate',
                      'Class',
                      'Graduation date',
                      'Outcome',
                      'Organization',
                      'Role or course',
                      'Actions',
                    ]
                ).map((label) => (
                  <th className="p-2 text-left" key={label}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-border [&>td]:p-2">
                  <td>
                    {row.full_name} · {row.admission_number}
                  </td>
                  <td>{row.final_class}</td>
                  <td>{row.graduated_on}</td>
                  <td>{outcomes[row.outcome][hi ? 1 : 0]}</td>
                  <td>{row.organization || '—'}</td>
                  <td>{row.position || '—'}</td>
                  <td>
                    <VFButton
                      size="sm"
                      variant="outline"
                      disabled={!!draft}
                      onClick={() => setDraft(row)}
                    >
                      {hi ? 'बदलें' : 'Edit'}
                    </VFButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </VFTable>
        )}
      </VFCard>
    </VFPageContainer>
  );
}
