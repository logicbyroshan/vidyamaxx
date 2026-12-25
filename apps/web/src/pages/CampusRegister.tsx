import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFButton,
  VFCard,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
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
  const edit = (row: Row | null) => {
    save.reset();
    setDraft(row);
  };

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex items-center gap-3 flex-wrap flex-1 min-w-0">
          <span className="text-xs font-black uppercase tracking-wider text-muted-foreground shrink-0">
            {title[hi ? 1 : 0]}
          </span>
          <div className="flex-1 min-w-[200px] max-w-xs">
            <VFSearchBar
              size="sm"
              value={search}
              onSearch={setSearch}
              aria-label={hi ? 'खोजें' : 'Search records'}
              placeholder={hi ? 'खोजें...' : 'Search records...'}
            />
          </div>
          <span className="text-xs text-muted-foreground font-mono shrink-0">
            {visible.length} {hi ? 'प्रविष्टियाँ' : 'records'}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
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

      <VFCard
        className="flex-1 min-h-0 flex flex-col overflow-hidden"
        bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        {records.isError ? (
          <VFEmptyState
            title={hi ? 'डेटा लोड नहीं हुआ' : 'Unable to load records'}
            description={hi ? 'कृपया पुनः प्रयास करें।' : 'Could not fetch records from the server.'}
            primaryAction={{ label: hi ? 'पुनः प्रयास करें' : 'Retry', onClick: () => void records.refetch() }}
          />
        ) : records.isLoading ? (
          <div className="p-4">
            <VFLoadingTable rows={5} cols={fields.length + 1} />
          </div>
        ) : !visible.length ? (
          <VFEmptyState
            title={hi ? 'कोई प्रविष्टि नहीं मिली' : 'No records found'}
            description={hi ? 'खोज बदलें या नई प्रविष्टि जोड़ें।' : 'Adjust your search or add a new record.'}
          />
        ) : (
          <VFTable containerClassName="border-0 rounded-none flex-1 min-h-0">
            <VFTableHead>
              <VFTableRow>
                {fields.map(([key, en, hindi]) => (
                  <VFTableHeaderCell key={key}>
                    {hi ? hindi : en}
                  </VFTableHeaderCell>
                ))}
                <VFTableHeaderCell align="right">{hi ? 'कार्रवाई' : 'Action'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {visible.map((row) => (
                <VFTableRow key={row.id}>
                  {fields.map(([key]) => (
                    <VFTableCell key={key}>{row[key]}</VFTableCell>
                  ))}
                  <VFTableCell align="right">
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-[4px]"
                      disabled={!!draft}
                      onClick={() => edit(row)}
                    >
                      {hi ? 'संपादन' : 'Edit'}
                    </VFButton>
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <VFDrawer
        isOpen={Boolean(draft)}
        onClose={() => edit(null)}
        title={draft?.id ? (hi ? 'संपादन' : 'Edit record') : (hi ? 'नई प्रविष्टि' : 'New record')}
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton type="button" variant="outline" size="sm" className="h-8 rounded-[4px]" onClick={() => edit(null)}>
              {hi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            <VFButton
              type="submit"
              form="campus-register-form"
              size="sm"
              className="h-8 rounded-[4px]"
              disabled={!!invalid || save.isPending}
              isLoading={save.isPending}
            >
              {hi ? 'सहेजें' : 'Save'}
            </VFButton>
          </div>
        }
      >
        {draft && (
          <form
            id="campus-register-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!invalid && !save.isPending) save.mutate(draft);
            }}
          >
            <fieldset disabled={save.isPending} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {fields.map(([key, en, hindi, length, type]) => (
                <VFInput
                  key={key}
                  label={hi ? hindi : en}
                  required
                  type={type ?? 'text'}
                  min={0}
                  max={32767}
                  maxLength={length}
                  pattern={type === 'number' ? undefined : '.*\\S.*'}
                  value={String(draft[key] ?? '')}
                  onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                />
              ))}
              {invalid && (
                <p role="alert" className="col-span-full text-xs font-semibold text-destructive">
                  {hi ? 'संख्या कुल क्षमता से अधिक है।' : 'Count exceeds the total capacity.'}
                </p>
              )}
              {save.isError && (
                <p role="alert" className="col-span-full text-xs font-semibold text-destructive">
                  {hi ? 'डेटा और अनुमति जाँचें।' : 'Unable to save. Check values and permissions.'}
                </p>
              )}
            </fieldset>
          </form>
        )}
      </VFDrawer>
    </VFPageContainer>
  );
}
