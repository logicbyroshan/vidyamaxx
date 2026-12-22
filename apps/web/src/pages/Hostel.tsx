import CampusRegister from './CampusRegister';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFButton, VFCard, VFPageContainer } from '@vidyafloww/ui';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';

type Bed = {
  id: string;
  block: string;
  room: string;
  label: string;
  occupant: { stay: string; name: string; admission_number: string; since: string } | null;
};

const url = '/api/v1/operations/hostel/beds/';
const field = 'rounded-[4px] border border-border bg-background px-3 py-2 text-sm';

export default function Hostel() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const scope = [membership?.school_id, membership?.id, branch].join('/');
  return membership?.school_id ? <Inventory key={scope} scope={scope} /> : null;
}

function Inventory({ scope }: { scope: string }) {
  const { lang } = useTranslation();
  const tr = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const [legacy, setLegacy] = useState(false);
  const [search, setSearch] = useState('');
  const client = useQueryClient();
  const queryKey = ['hostel-beds', scope];
  const beds = useQuery({
    queryKey,
    retry: false,
    gcTime: 0,
    enabled: !legacy,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Bed[] }>(url, { signal })).data.results,
  });
  const save = useMutation({
    mutationFn: async ({ path, body }: { path: string; body: Record<string, string> }) => {
      await apiClient.post(url + path, body);
    },
    onSettled: () => client.invalidateQueries({ queryKey }),
  });
  const rows = beds.data ?? [];
  const free = rows.filter((b) => !b.occupant).length;
  const locked = save.isPending || beds.isFetching || beds.isError;
  return (
    <>
      <div className="flex gap-2 px-2.5 pt-2.5 sm:px-3 sm:pt-3">
        <VFButton variant={legacy ? 'outline' : 'primary'} onClick={() => setLegacy(false)}>
          {tr('Bed inventory', 'बिस्तर सूची')}
        </VFButton>
        <VFButton variant={legacy ? 'primary' : 'outline'} onClick={() => setLegacy(true)}>
          {tr('Legacy register (separate)', 'पुराना रजिस्टर (अलग)')}
        </VFButton>
      </div>
      {legacy ? (
        <LegacyRegister />
      ) : (
        <VFPageContainer className="space-y-4">
          <header className="flex items-center gap-3">
            <h1 className="mr-auto text-xl font-bold">{tr('Hostel beds', 'छात्रावास बिस्तर')}</h1>
            {beds.isSuccess && (
              <span>
                {free} / {rows.length} {tr('available', 'खाली')}
              </span>
            )}
            <VFButton variant="outline" onClick={() => beds.refetch()}>
              {tr('Refresh', 'रीलोड')}
            </VFButton>
          </header>
          <VFCard className="p-4">
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const data = new FormData(form);
                save.mutate(
                  {
                    path: '',
                    body: {
                      block: String(data.get('block')),
                      room: String(data.get('room')),
                      label: String(data.get('label')),
                    },
                  },
                  { onSuccess: () => form.reset() },
                );
              }}
            >
              {(['block', 'room', 'label'] as const).map((name, i) => (
                <label className="grid gap-1 text-sm" key={name}>
                  {[tr('Block', 'ब्लॉक'), tr('Room', 'कमरा'), tr('Bed number', 'बिस्तर संख्या')][i]}
                  <input required name={name} maxLength={i === 0 ? 80 : 30} className={field} />
                </label>
              ))}
              <VFButton type="submit" disabled={locked}>
                {tr('Add bed', 'बिस्तर जोड़ें')}
              </VFButton>
            </form>
          </VFCard>
          {save.isError && (
            <p role="alert" className="text-destructive">
              {tr(
                'Unable to save. Check permissions, bed availability and active admission number.',
                'सहेज नहीं सके। अनुमति, खाली बिस्तर और सक्रिय प्रवेश संख्या जाँचें।',
              )}
            </p>
          )}
          <input
            type="search"
            className={field + ' w-full'}
            placeholder={tr(
              'Search block, room, bed or student',
              'ब्लॉक, कमरा, बिस्तर या विद्यार्थी खोजें',
            )}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {beds.isError ? (
            <p role="alert">{tr('Unable to load beds', 'सूची लोड नहीं हुई')}</p>
          ) : beds.isPending ? (
            <p>{tr('Loading…', 'लोड हो रहा है…')}</p>
          ) : !rows.length ? (
            <p>{tr('Add a bed to start allocating rooms.', 'आवंटन के लिए बिस्तर जोड़ें।')}</p>
          ) : (
            <VFCard className="divide-y divide-border">
              {rows
                .filter((b) =>
                  [b.block, b.room, b.label, b.occupant?.name, b.occupant?.admission_number]
                    .join(' ')
                    .toLowerCase()
                    .includes(search.trim().toLowerCase()),
                )
                .map((b) => (
                  <div key={b.id} className="flex items-center gap-4 p-4">
                    <strong className="mr-auto">
                      {b.block} / {b.room} / {b.label}
                    </strong>
                    {b.occupant ? (
                      <>
                        <span>
                          {b.occupant.name} · {b.occupant.admission_number} ·{' '}
                          {new Date(b.occupant.since).toLocaleDateString(
                            lang === 'hi' ? 'hi-IN' : 'en-IN',
                          )}
                        </span>
                        <VFButton
                          variant="outline"
                          disabled={locked}
                          onClick={() => {
                            if (
                              b.occupant &&
                              window.confirm(
                                tr('Release this bed for ', 'बिस्तर खाली करें: ') +
                                  b.occupant.name +
                                  '?',
                              )
                            )
                              save.mutate({
                                path: b.id + '/release/',
                                body: { stay: b.occupant.stay },
                              });
                          }}
                        >
                          {tr('Release', 'खाली करें')}
                        </VFButton>
                      </>
                    ) : (
                      <form
                        className="flex gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          save.mutate({
                            path: b.id + '/assign/',
                            body: {
                              admission_number: String(
                                new FormData(e.currentTarget).get('admission_number'),
                              ).trim(),
                            },
                          });
                        }}
                      >
                        <input
                          name="admission_number"
                          className={field}
                          required
                          maxLength={50}
                          placeholder={tr('Admission number', 'प्रवेश संख्या')}
                        />
                        <VFButton type="submit" disabled={locked}>
                          {tr('Assign', 'आवंटित करें')}
                        </VFButton>
                      </form>
                    )}
                  </div>
                ))}
            </VFCard>
          )}
        </VFPageContainer>
      )}
    </>
  );
}

function LegacyRegister() {
  return (
    <CampusRegister
      title={['Hostel allocations', 'छात्रावास आवंटन']}
      path="hostel/allocations"

      fields={[
        ['hostel_block', 'Block', 'ब्लॉक', 80],
        ['room_number', 'Room', 'कमरा', 30],
        ['admission_number', 'Admission no.', 'प्रवेश संख्या', 50],
        ['student_name', 'Student', 'विद्यार्थी', 150],
        ['warden_name', 'Warden', 'वार्डन', 120],
        ['status', 'Status', 'स्थिति', 25],
      ]}
    />
  );
}
