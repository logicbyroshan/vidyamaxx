import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFButton, VFCard, VFPageContainer, VFPageToolbar, VFTable } from '@vidyafloww/ui';
import { Plus, RefreshCw } from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';

type Row = Record<string, string | number>;
interface RegisterProps {
  title: [string, string];
  path: string;
  fields: [string, string, string, number, ('number' | 'tel')?][];
  limit?: [string, string];
}

export default function CampusRegister(props: RegisterProps) {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const scope = [membership?.id, membership?.school_id, branch, props.path].join('/');
  return membership?.school_id ? <Register key={scope} scope={scope} {...props} /> : null;
}

function Register({ title, path, fields, scope, limit }: RegisterProps & { scope: string }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<Row | null>(null);
  const cache = useQueryClient();
  const queryKey = ['campus-register', scope];
  const url = '/api/v1/operations/' + path + '/';
  const records = useQuery({
    queryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Row[] }>(url, { signal })).data.results,
  });
  const save = useMutation({
    mutationFn: async (row: Row) => {
      const body = Object.fromEntries(
        fields.map(([key, , , , type]) => [
          key,
          type === 'number' ? Number(row[key]) : String(row[key]).trim(),
        ]),
      );
      if (row.id) await apiClient.patch(url + row.id + '/', body);
      else await apiClient.post(url, body);
    },
    onSuccess: async () => {
      setDraft(null);
      setSearch('');
      await cache.invalidateQueries({ queryKey });
    },
  });

  const visible =
    records.data?.filter((row) =>
      fields.some(([key]) => String(row[key]).toLowerCase().includes(search.trim().toLowerCase())),
    ) ?? [];
  const invalid = draft && limit && Number(draft[limit[0]]) > Number(draft[limit[1]]);
  const input =
    'w-full rounded-[4px] border border-border bg-background px-3 py-2 text-sm font-normal focus:outline-primary';
  const edit = (row: Row | null) => {
    save.reset();
    setDraft(row);
  };

  return (
    <VFPageContainer className="space-y-3 overflow-hidden">
      <VFPageToolbar>
        <span className="text-xs font-black uppercase tracking-wider text-muted-foreground">
          {title[hi ? 1 : 0]}
        </span>
        <div className="flex items-center gap-2">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            disabled={records.isFetching}
            onClick={() => void records.refetch()}
            leftIcon={<RefreshCw size={14} />}
          >
            {hi ? 'रीफ़्रेश करें' : 'Refresh'}
          </VFButton>
          <VFButton
            size="sm"
            className="h-8 rounded-[4px] font-bold"
            leftIcon={<Plus size={14} />}
            disabled={!!draft || !records.isSuccess}
            onClick={() => edit({})}
          >
            {hi ? 'नई प्रविष्टि' : 'Add record'}
          </VFButton>
        </div>
      </VFPageToolbar>
      {draft && (
        <VFCard
          title={draft.id ? (hi ? 'संपादन' : 'Edit record') : hi ? 'नई प्रविष्टि' : 'New record'}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!invalid && !save.isPending) save.mutate(draft);
            }}
          >
            <fieldset disabled={save.isPending} className="grid grid-cols-3 gap-4">
              {fields.map(([key, en, hindi, length, type]) => (
                <label className="grid gap-1 text-sm font-semibold" key={key}>
                  {hi ? hindi : en}
                  <input
                    className={input}
                    required
                    type={type ?? 'text'}
                    min={0}
                    max={32767}
                    maxLength={length}
                    pattern={type === 'number' ? undefined : '.*\\S.*'}
                    value={draft[key] ?? ''}
                    onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                  />
                </label>
              ))}
              <div className="col-span-full flex items-center justify-end gap-2">
                {invalid && (
                  <span role="alert">
                    {hi ? 'संख्या कुल क्षमता से अधिक है।' : 'Count exceeds the total capacity.'}
                  </span>
                )}
                {save.isError && (
                  <span role="alert">
                    {hi
                      ? 'डेटा और अनुमति जाँचें।'
                      : 'Unable to save. Check values and permissions.'}
                  </span>
                )}
                <VFButton type="button" variant="outline" onClick={() => edit(null)}>
                  {hi ? 'रद्द करें' : 'Cancel'}
                </VFButton>
                <VFButton type="submit" disabled={!!invalid || save.isPending}>
                  {hi ? 'सहेजें' : 'Save'}
                </VFButton>
              </div>
            </fieldset>
          </form>
        </VFCard>
      )}
      <VFCard>
        <div className="mb-3 flex items-center justify-between gap-4 text-sm">
          <input
            type="search"
            className={input + ' max-w-sm'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={hi ? 'खोजें' : 'Search records'}
            placeholder={hi ? 'खोजें' : 'Search records'}
          />
          <span>
            {visible.length} {hi ? 'प्रविष्टियाँ' : 'records'}
          </span>
        </div>
        {records.isError ? (
          <p role="alert">{hi ? 'डेटा लोड नहीं हुआ।' : 'Unable to load records.'}</p>
        ) : records.isLoading ? (
          <p>{hi ? 'लोड हो रहा है…' : 'Loading…'}</p>
        ) : !visible.length ? (
          <p>{hi ? 'कोई प्रविष्टि नहीं मिली।' : 'No records found.'}</p>
        ) : (
          <VFTable>
            <thead className="bg-muted">
              <tr>
                {fields.map(([key, en, hindi]) => (
                  <th className="p-3" key={key}>
                    {hi ? hindi : en}
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((row) => (
                <tr key={row.id} className="hover:bg-muted/50">
                  {fields.map(([key]) => (
                    <td className="p-3" key={key}>
                      {row[key]}
                    </td>
                  ))}
                  <td className="p-2">
                    <VFButton
                      size="sm"
                      variant="outline"
                      disabled={!!draft}
                      onClick={() => edit(row)}
                    >
                      {hi ? 'संपादन' : 'Edit'}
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
