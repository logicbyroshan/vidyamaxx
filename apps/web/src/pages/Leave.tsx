import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFButton, VFCard, VFPageContainer } from '@vidyafloww/ui';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';

type RequestRow = {
  id: string;
  name: string;
  start: string;
  end: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  remarks: string;
};
const url = '/api/v1/operations/leave/';
const input = 'rounded-[4px] border border-border bg-background px-3 py-2 text-sm';

export default function Leave() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const scope = [membership?.id, membership?.school_id, branch, membership?.user_type].join('/');
  return membership?.school_id ? (
    <Requests key={scope} scope={scope} principal={membership.user_type === 'SCHOOL_ADMIN'} />
  ) : null;
}

function Requests({ scope, principal }: { scope: string; principal: boolean }) {
  const { lang } = useTranslation();
  const tr = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const labels = {
    pending: tr('Pending', 'लंबित'),
    approved: tr('Approved', 'स्वीकृत'),
    rejected: tr('Rejected', 'अस्वीकृत'),
  };
  const cache = useQueryClient();
  const queryKey = ['staff-leave', scope];
  const rows = useQuery({
    queryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: RequestRow[] }>(url, { signal })).data.results,
  });
  const save = useMutation({
    mutationFn: async ({ path, data }: { path: string; data: Record<string, string> }) => {
      await apiClient.post(url + path, data);
    },
    onSettled: () => cache.invalidateQueries({ queryKey }),
  });
  const disabled = save.isPending || rows.isFetching || rows.isError;
  return (
    <VFPageContainer className="overflow-hidden">
      <header className="flex justify-between items-center shrink-0">
        <h1 className="text-xl font-bold">
          {principal
            ? tr('Staff leave requests', 'कर्मचारी अवकाश आवेदन')
            : tr('My leave', 'मेरे अवकाश')}
        </h1>
        <VFButton variant="outline" onClick={() => rows.refetch()}>
          {tr('Refresh', 'रीलोड')}
        </VFButton>
      </header>
      {!principal && (
        <VFCard className="p-4 shrink-0">
          <form
            className="flex flex-wrap gap-3 items-end"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const values = new FormData(form);
              save.mutate(
                {
                  path: '',
                  data: {
                    start: String(values.get('start')),
                    end: String(values.get('end')),
                    reason: String(values.get('reason')).trim(),
                  },
                },
                { onSuccess: () => form.reset() },
              );
            }}
          >
            <label className="grid gap-1">
              {tr('From', 'से')}
              <input className={input} type="date" required name="start" />
            </label>
            <label className="grid gap-1">
              {tr('Through', 'तक')}
              <input className={input} type="date" required name="end" />
            </label>
            <label className="grid gap-1 flex-1">
              {tr('Reason', 'कारण')}
              <input className={input} required maxLength={500} name="reason" />
            </label>
            <VFButton type="submit" disabled={disabled}>
              {tr('Request leave', 'आवेदन करें')}
            </VFButton>
          </form>
        </VFCard>
      )}
      {save.isError && (
        <p role="alert" className="text-destructive">
          {principal
            ? tr(
                'Decision failed. Refresh and check the current status.',
                'निर्णय विफल। वर्तमान स्थिति जाँचें।',
              )
            : tr(
                'Check the reason and dates. Pending or approved leave cannot overlap.',
                'कारण और तिथियाँ जाँचें। लंबित या स्वीकृत अवकाश की तिथियाँ दोहराई नहीं जा सकतीं।',
              )}
        </p>
      )}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pr-0.5">
      {rows.isError ? (
        <p role="alert">{tr('Could not load requests', 'आवेदन लोड नहीं हुए')}</p>
      ) : rows.isPending ? (
        <p>{tr('Loading…', 'लोड हो रहा है…')}</p>
      ) : !rows.data.length ? (
        <p>{tr('No requests yet', 'कोई आवेदन नहीं')}</p>
      ) : (
        rows.data.map((row) => (
          <VFCard key={row.id} className="space-y-2 p-4">
            <div className="flex justify-between">
              <strong>
                {row.name} · {row.start} – {row.end}
              </strong>
              <span>{labels[row.status]}</span>
            </div>
            <p className="break-words">{row.reason}</p>
            {row.remarks && (
              <p className="text-muted-foreground break-words">
                {tr('Decision note', 'टिप्पणी')} · {row.remarks}
              </p>
            )}
            {principal && row.status === 'pending' && (
              <form className="flex gap-2" onSubmit={(e) => e.preventDefault()}>
                <input
                  className={input + ' flex-1'}
                  name="remarks"
                  maxLength={255}
                  placeholder={tr('Optional note', 'वैकल्पिक टिप्पणी')}
                />
                {(['approved', 'rejected'] as const).map((status) => (
                  <VFButton
                    key={status}
                    type="button"
                    variant={status === 'approved' ? 'primary' : 'outline'}
                    disabled={disabled}
                    onClick={(e) => {
                      const form = e.currentTarget.form;
                      if (form && window.confirm(row.name + ' · ' + labels[status] + '?'))
                        save.mutate({
                          path: row.id + '/decision/',
                          data: {
                            status,
                            remarks: String(new FormData(form).get('remarks')).trim(),
                          },
                        });
                    }}
                  >
                    {status === 'approved'
                      ? tr('Approve', 'स्वीकार करें')
                      : tr('Reject', 'अस्वीकार करें')}
                  </VFButton>
                ))}
              </form>
            )}
          </VFCard>
        ))
      )}
      </div>
    </VFPageContainer>
  );
}
