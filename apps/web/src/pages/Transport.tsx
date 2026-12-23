import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFButton, VFCard, VFConfirmDialog, VFPageContainer, VFStatCard } from '@vidyafloww/ui';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import CampusRegister from './CampusRegister';

export default function Transport() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const scope = [membership?.id, membership?.school_id, branch, 'transport/routes'].join('/');
  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col">
      <CampusRegister
        title={['Transport routes', 'परिवहन मार्ग']}
        path="transport/routes"
        limit={['assigned_students_count', 'capacity']}
        fields={[
          ['route_code', 'Code', 'कोड', 40],
          ['route_name', 'Route', 'मार्ग', 150],
          ['vehicle_number', 'Vehicle', 'वाहन', 40],
          ['driver_name', 'Driver', 'चालक', 120],
          ['driver_phone', 'Phone', 'फ़ोन', 25, 'tel'],
          ['capacity', 'Seats', 'सीटें', 5, 'number'],
          ['assigned_students_count', 'Other reservations', 'अन्य आरक्षित सीटें', 5, 'number'],
        ]}
      />
      {membership?.school_id && <Passes key={scope} scope={scope} />}
    </div>
  );
}

interface Roster {
  routes: { id: string; label: string; free: number }[];
  results: {
    id: string;
    route: string;
    admission_number: string;
    student_name: string;
    stop: string;
  }[];
}

function Passes({ scope }: { scope: string }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [route, select] = useState('');
  const [number, setNumber] = useState('');
  const [stop, setStop] = useState('');
  const [releaseTarget, setReleaseTarget] = useState<{ id: string; student_name: string } | null>(null);
  const cache = useQueryClient();
  const url = '/api/v1/operations/transport/passes/';
  // Observe the existing register so editing capacity refreshes available seats.
  const { dataUpdatedAt } = useQuery({
    queryKey: ['campus-register', scope],
    enabled: false,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      (await apiClient.get('/api/v1/operations/transport/routes/', { signal })).data.results,
  });
  const queryKey = ['transport-passes', scope, dataUpdatedAt];
  const roster = useQuery({
    queryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => (await apiClient.get<Roster>(url, { signal })).data,
  });
  const save = useMutation({
    mutationFn: async (release: string | null) => {
      if (release) await apiClient.delete(url + release + '/');
      else await apiClient.post(url, { route, admission_number: number.trim(), stop: stop.trim() });
    },
    onSuccess: (_, release) => {
      if (!release) {
        setNumber('');
        setStop('');
      }
    },
    onSettled: async () => {
      await cache.invalidateQueries({ queryKey: ['transport-passes', scope] });
    },
  });
  const current = roster.data?.routes.find((r) => r.id === route);
  const records = roster.data?.results.filter((r) => r.route === route) ?? [];
  const field = 'rounded-[4px] border border-border bg-background px-3 py-2 text-sm';
  const totalRoutes = roster.data?.routes.length ?? 0;
  const totalFreeSeats = roster.data?.routes.reduce((a, r) => a + (r.free || 0), 0) ?? 0;
  const totalIssuedPasses = roster.data?.results.length ?? 0;
  return (
    <VFPageContainer className="pt-0 sm:pt-0 overflow-hidden space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <VFStatCard
          title={hi ? 'सक्रिय मार्ग' : 'Active Routes'}
          value={totalRoutes}
          accentColor="blue"
          isLoading={roster.isLoading}
        />
        <VFStatCard
          title={hi ? 'जारी पास' : 'Issued Passes'}
          value={totalIssuedPasses}
          accentColor="purple"
          isLoading={roster.isLoading}
        />
        <VFStatCard
          title={hi ? 'खाली सीटें' : 'Available Seats'}
          value={totalFreeSeats}
          accentColor="emerald"
          isLoading={roster.isLoading}
        />
      </div>
      <VFCard className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">
            {hi ? 'छात्र परिवहन पास' : 'Student transport passes'}
          </h2>
          <VFButton
            size="sm"
            variant="outline"
            disabled={roster.isFetching}
            onClick={() => void roster.refetch()}
          >
            {hi ? 'रीफ़्रेश करें' : 'Refresh'}
          </VFButton>
        </div>
        <p className="text-sm text-muted-foreground">
          {hi
            ? 'ऊपर केवल बिना पास वाली आरक्षित सीटें दर्ज करें। पास की सीटें स्वतः गिनी जाती हैं।'
            : 'Enter only reservations without passes above. Each pass uses one additional seat.'}
        </p>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (current?.free && !save.isPending) save.mutate(null);
          }}
        >
          <label className="grid gap-1 text-sm">
            {hi ? 'मार्ग' : 'Route'}
            <select
              className={field}
              value={route}
              required
              disabled={save.isPending}
              onChange={(e) => {
                select(e.target.value);
                save.reset();
              }}
            >
              <option value="">{hi ? 'मार्ग चुनें' : 'Select route'}</option>
              {roster.data?.routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label} · {r.free} {hi ? 'खाली सीटें' : 'free seats'}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            {hi ? 'प्रवेश संख्या' : 'Admission number'}
            <input
              className={field}
              value={number}
              required
              maxLength={50}
              disabled={save.isPending}
              onChange={(e) => setNumber(e.target.value)}
            />
          </label>
          <label className="grid gap-1 text-sm">
            {hi ? 'बस स्टॉप' : 'Bus stop'}
            <input
              className={field}
              value={stop}
              required
              maxLength={120}
              disabled={save.isPending}
              onChange={(e) => setStop(e.target.value)}
            />
          </label>
          <VFButton
            type="submit"
            disabled={
              save.isPending ||
              roster.isFetching ||
              !current?.free ||
              !stop.trim() ||
              !number.trim()
            }
          >
            {hi ? 'पास जारी करें' : 'Issue pass'}
          </VFButton>
        </form>
        {roster.isError && (
          <p role="alert">{hi ? 'सूची लोड नहीं हुई।' : 'Could not load the roster.'}</p>
        )}
        {save.isError && (
          <p role="alert">
            {hi
              ? 'बदलाव नहीं हुआ। छात्र, मौजूदा पास, खाली सीटें और अनुमति जाँचें।'
              : 'Change failed. Check the student, existing pass, seat availability and permissions.'}
          </p>
        )}
        {current && !records.length && <p>{hi ? 'कोई पास नहीं' : 'No passes on this route'}</p>}
        {records.map((r) => (
          <div
            key={r.id}
            className="flex items-center justify-between border-t border-border pt-2 text-sm"
          >
            <span>
              {r.admission_number} · {r.student_name} · {r.stop}
            </span>
            <VFButton
              variant="outline"
              size="sm"
              disabled={save.isPending}
              onClick={() => setReleaseTarget({ id: r.id, student_name: r.student_name })}
            >
              {hi ? 'पास रद्द करें' : 'Release seat'}
            </VFButton>
          </div>
        ))}
      </VFCard>
      <VFConfirmDialog
        isOpen={Boolean(releaseTarget)}
        onClose={() => setReleaseTarget(null)}
        title={hi ? 'पास रद्द करें?' : 'Release Transport Pass?'}
        description={
          releaseTarget
            ? `${hi ? 'क्या आप इस छात्र का पास रद्द करना चाहते हैं?' : 'Release transport seat pass for'} ${releaseTarget.student_name}?`
            : ''
        }
        confirmLabel={hi ? 'रद्द करें' : 'Release Seat'}
        cancelLabel={hi ? 'नहीं' : 'Cancel'}
        variant="danger"
        onConfirm={() => {
          if (releaseTarget) {
            save.mutate(releaseTarget.id);
            setReleaseTarget(null);
          }
        }}
      />
    </VFPageContainer>
  );
}
