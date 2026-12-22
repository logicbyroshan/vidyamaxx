import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFDatePicker,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFStatCard,
  VFTabs,
  VFTextarea,
} from '@vidyafloww/ui';
import {
  CalendarOff,
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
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

type StatusTab = 'all' | 'pending' | 'approved' | 'rejected';

const url = '/api/v1/operations/leave/';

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

  const [activeTab, setActiveTab] = useState<StatusTab>('all');
  const [isApplyOpen, setIsApplyOpen] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [reason, setReason] = useState('');
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [decisionTarget, setDecisionTarget] = useState<{
    row: RequestRow;
    status: 'approved' | 'rejected';
  } | null>(null);

  const rows = useQuery({
    queryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: RequestRow[] }>(url, { signal })).data.results ?? [],
  });

  const save = useMutation({
    mutationFn: async ({ path, data }: { path: string; data: Record<string, string> }) => {
      await apiClient.post(url + path, data);
    },
    onSuccess: (_d, vars) => {
      if (!vars.path) {
        setStart('');
        setEnd('');
        setReason('');
        setIsApplyOpen(false);
        toast.success(tr('Leave request submitted', 'अवकाश आवेदन जमा हो गया'));
      } else {
        setDecisionTarget(null);
        toast.success(tr('Decision saved', 'निर्णय सेव हो गया'));
      }
    },
    onError: () => {
      toast.error(
        principal
          ? tr('Decision failed. Check current status.', 'निर्णय विफल। स्थिति जाँचें।')
          : tr(
              'Check reason and dates. Pending/approved leave cannot overlap.',
              'कारण और तिथियाँ जाँचें। लंबित/स्वीकृत अवकाश दोहराए नहीं जा सकते।'
            )
      );
    },
    onSettled: () => cache.invalidateQueries({ queryKey }),
  });

  const list = rows.data ?? [];
  const counts = useMemo(
    () => ({
      all: list.length,
      pending: list.filter((r) => r.status === 'pending').length,
      approved: list.filter((r) => r.status === 'approved').length,
      rejected: list.filter((r) => r.status === 'rejected').length,
    }),
    [list]
  );

  const filtered = useMemo(
    () => (activeTab === 'all' ? list : list.filter((r) => r.status === activeTab)),
    [list, activeTab]
  );

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!start || !end || !reason.trim()) return;
    save.mutate({
      path: '',
      data: { start, end, reason: reason.trim() },
    });
  };

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-[4px] bg-orange-50 border border-orange-200 flex items-center justify-center shrink-0">
            <CalendarOff className="h-4 w-4 text-primary" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-black text-foreground leading-none truncate">
              {principal
                ? tr('Staff leave requests', 'कर्मचारी अवकाश आवेदन')
                : tr('Staff leave', 'मेरा अवकाश')}
            </h1>
            <p className="text-[11px] text-muted-foreground truncate mt-0.5">
              {principal
                ? tr('Review, approve, or reject submitted staff leave.', 'जमा किए गए अवकाश आवेदनों की समीक्षा करें।')
                : tr('Apply for leave and track approval status.', 'अवकाश हेतु आवेदन करें और स्थिति देखें।')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            disabled={rows.isFetching}
            onClick={() => void rows.refetch()}
          >
            {tr('Refresh', 'रीफ़्रेश')}
          </VFButton>
          {!principal && (
            <VFButton
              size="sm"
              className="h-8 rounded-[4px] font-bold"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setIsApplyOpen(true)}
            >
              {tr('Apply Leave', 'अवकाश आवेदन')}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 shrink-0">
        <VFStatCard
          title={labels.pending}
          value={String(counts.pending)}
          accentColor="amber"
          icon={<Clock className="h-4 w-4" />}
        />
        <VFStatCard
          title={labels.approved}
          value={String(counts.approved)}
          accentColor="emerald"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <VFStatCard
          title={labels.rejected}
          value={String(counts.rejected)}
          accentColor="rose"
          icon={<XCircle className="h-4 w-4" />}
        />
        <VFStatCard
          title={tr('Total', 'कुल')}
          value={String(counts.all)}
          accentColor="blue"
          icon={<CalendarOff className="h-4 w-4" />}
        />
      </div>

      {/* Filter Tabs + Scrollable List */}
      <VFCard
        className="flex-1 min-h-0 flex flex-col rounded-[4px] border-border/80 bg-card shadow-xs"
        bodyClassName="p-3 flex-1 min-h-0 flex flex-col gap-3 overflow-hidden"
      >
        <div className="shrink-0">
          <VFTabs
            activeTabId={activeTab}
            onTabChange={(id) => setActiveTab(id as StatusTab)}
            variant="pills"
            items={[
              { id: 'all', label: tr('All', 'सभी'), badge: counts.all, content: null },
              { id: 'pending', label: labels.pending, badge: counts.pending, content: null },
              { id: 'approved', label: labels.approved, badge: counts.approved, content: null },
              { id: 'rejected', label: labels.rejected, badge: counts.rejected, content: null },
            ]}
          />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2.5">
          {rows.isError ? (
            <div
              role="alert"
              className="rounded-[4px] border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
            >
              {tr('Could not load leave requests.', 'आवेदन लोड नहीं हो सके।')}
            </div>
          ) : rows.isPending ? (
            <VFLoadingTable rows={4} cols={3} />
          ) : filtered.length === 0 ? (
            <VFEmptyState
              compact
              title={tr('No leave requests', 'कोई अवकाश आवेदन नहीं')}
              description={
                principal
                  ? tr('No matching staff leave requests right now.', 'अभी कोई मिलता-जुलता आवेदन नहीं है।')
                  : tr('Click Apply Leave to submit a new request.', 'नया आवेदन जमा करने के लिए अवकाश आवेदन दबाएं।')
              }
            />
          ) : (
            filtered.map((row) => (
              <div
                key={row.id}
                className="rounded-[4px] border border-border bg-white p-3.5 space-y-2.5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-black text-foreground truncate">{row.name}</p>
                    <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                      {row.start} – {row.end}
                    </p>
                  </div>
                  <VFBadge
                    variant={
                      row.status === 'approved'
                        ? 'success'
                        : row.status === 'rejected'
                        ? 'danger'
                        : 'warning'
                    }
                    className="rounded-[3px] text-[10px] font-bold shrink-0"
                  >
                    {labels[row.status]}
                  </VFBadge>
                </div>

                <p className="text-xs text-foreground break-words leading-relaxed">{row.reason}</p>

                {row.remarks && (
                  <p className="text-[11px] text-muted-foreground bg-slate-50 border border-border rounded-[4px] px-2.5 py-1.5 break-words">
                    <strong className="text-foreground">{tr('Note:', 'टिप्पणी:')}</strong> {row.remarks}
                  </p>
                )}

                {principal && row.status === 'pending' && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/70">
                    <div className="flex-1 min-w-[180px]">
                      <VFInput
                        placeholder={tr('Optional decision note', 'वैकल्पिक टिप्पणी')}
                        maxLength={255}
                        value={remarksMap[row.id] ?? ''}
                        onChange={(e) =>
                          setRemarksMap((prev) => ({ ...prev, [row.id]: e.target.value }))
                        }
                      />
                    </div>
                    <VFButton
                      size="sm"
                      className="rounded-[4px] font-bold"
                      disabled={save.isPending}
                      onClick={() => setDecisionTarget({ row, status: 'approved' })}
                    >
                      {tr('Approve', 'स्वीकार करें')}
                    </VFButton>
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="rounded-[4px] font-bold border-rose-200 text-rose-700 hover:bg-rose-50"
                      disabled={save.isPending}
                      onClick={() => setDecisionTarget({ row, status: 'rejected' })}
                    >
                      {tr('Reject', 'अस्वीकार करें')}
                    </VFButton>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </VFCard>

      {/* Apply Leave Drawer */}
      {!principal && (
        <VFDrawer
          isOpen={isApplyOpen}
          onClose={() => {
            if (!save.isPending) setIsApplyOpen(false);
          }}
          title={tr('Apply for Leave', 'अवकाश आवेदन')}
          className="max-w-md"
          bodyClassName="p-4 sm:p-5"
          footerActions={
            <div className="flex items-center justify-end gap-2 w-full">
              <VFButton
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                onClick={() => setIsApplyOpen(false)}
              >
                {tr('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                size="sm"
                className="rounded-[4px] font-bold"
                isLoading={save.isPending}
                onClick={handleApply}
              >
                {tr('Submit Request', 'आवेदन जमा करें')}
              </VFButton>
            </div>
          }
        >
          <form onSubmit={handleApply} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <VFDatePicker
                label={tr('From', 'से')}
                required
                placeholder={tr('Start date', 'आरंभ तिथि')}
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
              <VFDatePicker
                label={tr('Through', 'तक')}
                required
                placeholder={tr('End date', 'अंत तिथि')}
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </div>
            <VFTextarea
              label={tr('Reason', 'कारण')}
              required
              maxLength={500}
              rows={3}
              placeholder={tr('State reason for leave…', 'अवकाश का कारण लिखें…')}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </form>
        </VFDrawer>
      )}

      {/* Principal Decision Confirm Dialog */}
      <VFConfirmDialog
        isOpen={Boolean(decisionTarget)}
        onClose={() => {
          if (!save.isPending) setDecisionTarget(null);
        }}
        onConfirm={() => {
          if (!decisionTarget) return;
          save.mutate({
            path: `${decisionTarget.row.id}/decision/`,
            data: {
              status: decisionTarget.status,
              remarks: (remarksMap[decisionTarget.row.id] ?? '').trim(),
            },
          });
        }}
        variant={decisionTarget?.status === 'rejected' ? 'danger' : 'primary'}
        isLoading={save.isPending}
        title={
          decisionTarget?.status === 'approved'
            ? tr('Approve Leave Request?', 'अवकाश स्वीकार करें?')
            : tr('Reject Leave Request?', 'अवकाश अस्वीकार करें?')
        }
        description={
          decisionTarget
            ? `${decisionTarget.row.name} · ${decisionTarget.row.start} – ${decisionTarget.row.end}`
            : ''
        }
        confirmLabel={
          decisionTarget?.status === 'approved'
            ? tr('Approve', 'स्वीकार करें')
            : tr('Reject', 'अस्वीकार करें')
        }
        cancelLabel={tr('Cancel', 'रद्द करें')}
      />
    </VFPageContainer>
  );
}
