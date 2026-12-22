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
import { getUserTypeLabel } from '@vidyafloww/constants';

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
  const { currentUser, activeMembership, schoolProfile, branches, activeBranchId } = useGlobalStore();
  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0] ?? null;
  const applicantName = currentUser?.full_name || tr('Faculty Member', 'शिक्षक');
  const applicantRole = getUserTypeLabel(activeMembership?.user_type ?? currentUser?.user_type);
  const schoolName = activeMembership?.school_name || schoolProfile.name || 'School';
  const branchLocation = activeBranch ? `${activeBranch.name}${activeBranch.city ? `, ${activeBranch.city}` : ''}` : schoolProfile.city || '';
  const todayDisplay = new Date().toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const formatLetterDate = (iso: string) => {
    if (!iso) return '[Select Date]';
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };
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

  const dayCount = useMemo(() => {
    if (!start || !end) return 0;
    const s = new Date(`${start}T00:00:00`).getTime();
    const e = new Date(`${end}T00:00:00`).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
    return Math.round((e - s) / (24 * 60 * 60 * 1000)) + 1;
  }, [start, end]);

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

      {/* Apply Leave Drawer — Formal Formatted Application Letter */}
      {!principal && (
        <VFDrawer
          isOpen={isApplyOpen}
          onClose={() => {
            if (!save.isPending) setIsApplyOpen(false);
          }}
          title={tr('Leave Application', 'अवकाश आवेदन पत्र')}
          description={tr(
            'Select dates and write your reason — the letter format is pre-filled automatically.',
            'तिथियाँ चुनें और कारण लिखें — पत्र का प्रारूप स्वतः तैयार है।'
          )}
          className="max-w-xl"
          bodyClassName="p-4 sm:p-5"
          footerActions={
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="text-[11px] text-muted-foreground font-mono">
                {dayCount > 0
                  ? `${dayCount} ${dayCount === 1 ? tr('day', 'दिन') : tr('days', 'दिन')}`
                  : tr('Pick valid dates', 'मान्य तिथियाँ चुनें')}
              </div>
              <div className="flex items-center gap-2">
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
                  disabled={!start || !end || !reason.trim() || dayCount <= 0}
                  isLoading={save.isPending}
                  onClick={handleApply}
                >
                  {tr('Submit Application', 'आवेदन जमा करें')}
                </VFButton>
              </div>
            </div>
          }
        >
          <form onSubmit={handleApply} className="space-y-4">
            {/* Dynamic Date Controls */}
            <div className="grid grid-cols-2 gap-2.5 p-3 rounded-[4px] border border-border bg-slate-50">
              <VFDatePicker
                label={tr('From Date', 'आरंभ तिथि')}
                required
                placeholder={tr('Select start date', 'आरंभ तिथि चुनें')}
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
              <VFDatePicker
                label={tr('Through Date', 'अंत तिथि')}
                required
                placeholder={tr('Select end date', 'अंत तिथि चुनें')}
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </div>

            {/* Formal Formatted Leave Letter */}
            <div className="rounded-[4px] border border-border bg-white p-5 shadow-xs space-y-4 text-xs leading-relaxed text-foreground">
              {/* Recipient Block */}
              <div className="space-y-0.5">
                <p className="font-bold text-foreground">{tr('To,', 'सेवा में,')}</p>
                <p className="font-semibold">{tr('The Principal,', 'प्रधानाचार्य महोदय / महोदया,')}</p>
                <p className="text-muted-foreground">{schoolName}</p>
                {branchLocation && <p className="text-muted-foreground">{branchLocation}</p>}
              </div>

              {/* Subject Line */}
              <div className="px-3 py-2 rounded-[4px] bg-orange-50/70 border border-orange-200/80">
                <span className="font-bold text-orange-900">{tr('Subject: ', 'विषय: ')}</span>
                <span className="font-semibold text-foreground">
                  {tr(
                    `Application for Leave from ${formatLetterDate(start)} to ${formatLetterDate(end)}`,
                    `${formatLetterDate(start)} से ${formatLetterDate(end)} तक अवकाश हेतु आवेदन`
                  )}
                </span>
                {dayCount > 0 && (
                  <VFBadge variant="primary" className="ml-2 h-5 px-1.5 text-[10px] rounded-[3px] font-mono">
                    {dayCount} {dayCount === 1 ? tr('day', 'दिन') : tr('days', 'दिन')}
                  </VFBadge>
                )}
              </div>

              {/* Salutation & Body */}
              <div className="space-y-2.5">
                <p className="font-semibold">{tr("Respected Sir / Ma'am,", 'महोदय / महोदया,')}</p>
                <p className="text-foreground/90">
                  {tr(
                    `I, ${applicantName}, respectfully request leave from `,
                    `सविनय निवेदन है कि मैं, ${applicantName}, `
                  )}
                  <strong className="font-mono">{formatLetterDate(start)}</strong>
                  {tr(' through ', ' से ')}
                  <strong className="font-mono">{formatLetterDate(end)}</strong>
                  {tr(' due to the following reason:', ' तक निम्न कारण से अवकाश चाहता/चाहती हूँ:')}
                </p>

                {/* Editable Reason Input inside letter */}
                <VFTextarea
                  required
                  maxLength={500}
                  rows={3}
                  placeholder={tr(
                    'Type your specific reason here (e.g., family function, medical appointment, personal emergency)…',
                    'यहाँ अवकाश का कारण लिखें…'
                  )}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />

                <p className="text-foreground/85">
                  {tr(
                    'I kindly request you to grant me leave for the mentioned period. I will ensure all my classwork and responsibilities are properly coordinated.',
                    'अतः आपसे अनुरोध है कि उपरोक्त अवधि के लिए मुझे अवकाश प्रदान करने की कृपा करें। मैं अपनी कक्षा एवं दायित्वों का उचित समन्वय सुनिश्चित करूँगा/करूँगी।'
                  )}
                </p>
              </div>

              {/* Footer / Sign-off & Auto-filled Metadata */}
              <div className="pt-4 border-t border-border/80 flex items-end justify-between gap-4">
                <div className="space-y-0.5">
                  <p className="text-muted-foreground">{tr('Yours sincerely,', 'भवदीय,')}</p>
                  <p className="font-black text-foreground text-sm">{applicantName}</p>
                  <p className="text-[11px] text-muted-foreground">{applicantRole} · {schoolName}</p>
                </div>
                <div className="text-right space-y-0.5 shrink-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {tr('Date', 'दिनांक')}
                  </p>
                  <p className="text-xs font-mono font-semibold text-foreground">{todayDisplay}</p>
                </div>
              </div>
            </div>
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
