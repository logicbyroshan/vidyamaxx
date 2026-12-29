import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { ApiError, apiClient } from '@vidyafloww/api';
import { ROLES } from '@vidyafloww/constants';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCardContent,
  VFCardDescription,
  VFCardHeader,
  VFCardTitle,
  VFConfirmDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
  VFTextarea,
} from '@vidyafloww/ui';
import {
  Clock,
  Copy,
  Download,
  Eye,
  FileImage,
  History,
  KeyRound,
  LifeBuoy,
  Lock,
  MessageSquarePlus,
  Paperclip,
  Send,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../hooks/useTranslation';
import { getEffectiveUserRoles, useGlobalStore } from '../stores/globalStore';
import { startSupportSession } from '../lib/supportSession';

export type HelpView = 'tickets' | 'access';

type TicketStatus = 'open' | 'in_progress' | 'waiting_on_user' | 'resolved' | 'closed';
type TicketCategory = 'bug' | 'how_to' | 'account' | 'billing' | 'integration' | 'feature' | 'other';
type TicketPriority = 'low' | 'normal' | 'high' | 'urgent';

interface TicketAttachment {
  id: string;
  name: string;
  content_type: string;
  size_bytes: number;
  url: string;
  message_id: string | null;
}

interface TicketMessage {
  id: string;
  author_name: string;
  is_staff: boolean;
  is_internal: boolean;
  body: string;
  created_at: string;
}

interface SupportTicket {
  id: string;
  ticket_number: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  school_name: string;
  created_by_name: string;
  created_by_email: string;
  created_by_role: string;
  assigned_to_name: string;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  description?: string;
  page_url?: string;
  messages?: TicketMessage[];
  attachments?: TicketAttachment[];
}

interface SupportGrant {
  id: string;
  status: 'pending' | 'active' | 'ended' | 'revoked' | 'expired';
  duration_minutes: number;
  note: string;
  created_at: string;
  code_expires_at: string;
  redeemed_by_name: string;
  redeemed_at: string | null;
  access_ends_at: string | null;
  ended_at: string | null;
  school_name: string;
  user_name?: string;
  user_erp_id?: string;
  code?: string;
  user_id?: string;
}

interface GrantActivityEvent {
  id: string;
  at: string;
  action: string;
  actor_name: string;
  status: string;
  ip_address: string | null;
  detail: Record<string, unknown>;
}

const MAX_FILES = 5;
const ACCEPT_FILES = 'image/png,image/jpeg,image/webp,application/pdf,.png,.jpg,.jpeg,.webp,.pdf';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(minutes: number, hi: boolean): string {
  if (minutes < 60) return hi ? `${minutes} मिनट` : `${minutes} min`;
  const hrs = minutes / 60;
  if (hrs === 1) return hi ? '1 घंटा' : '1 hour';
  return hi ? `${hrs} घंटे` : `${hrs} hours`;
}

function copyText(text: string, label: string) {
  void navigator.clipboard?.writeText(text).then(
    () => toast.success(`${label} copied`),
    () => toast.error(`Could not copy ${label}`),
  );
}

function statusBadgeVariant(status: string): 'success' | 'warning' | 'danger' | 'outline' | 'default' {
  if (status === 'resolved' || status === 'active' || status === 'Success') return 'success';
  if (status === 'open' || status === 'in_progress' || status === 'waiting_on_user' || status === 'pending') return 'warning';
  if (status === 'revoked' || status === 'Blocked') return 'danger';
  return 'outline';
}

function AttachmentRow({
  attachment,
  onPreview,
  hi,
}: {
  attachment: TicketAttachment;
  onPreview: (att: TicketAttachment) => void;
  hi: boolean;
}) {
  const isImage = attachment.content_type.startsWith('image/');
  return (
    <div className="flex items-center justify-between gap-2 rounded-[4px] border border-border bg-muted/20 px-3 py-2 text-xs">
      <div className="flex items-center gap-2 min-w-0">
        {isImage ? (
          <FileImage className="h-4 w-4 shrink-0 text-primary" />
        ) : (
          <Paperclip className="h-4 w-4 shrink-0 text-slate-600" />
        )}
        <span className="truncate font-medium text-foreground">{attachment.name}</span>
        <span className="text-[11px] text-muted-foreground font-mono shrink-0">
          {formatBytes(attachment.size_bytes)}
        </span>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <VFButton
          size="sm"
          variant="ghost"
          className="h-7 px-2"
          onClick={() => onPreview(attachment)}
        >
          {isImage ? <Eye className="h-3.5 w-3.5 mr-1" /> : <Download className="h-3.5 w-3.5 mr-1" />}
          {isImage ? (hi ? 'देखें' : 'View') : hi ? 'खोलें' : 'Open'}
        </VFButton>
      </div>
    </div>
  );
}

export default function Help({
  activeView: controlledView,
  onNavigateView,
}: {
  activeView?: HelpView;
  onNavigateView?: (view: HelpView) => void;
} = {}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const client = useQueryClient();
  const router = useRouter({ warn: false }) as {
    navigate?: (opts: { to: never; search?: never }) => void;
  } | null;

  const currentUser = useGlobalStore((s) => s.currentUser);
  const activeMembership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const effectiveRoles = getEffectiveUserRoles(activeMembership, memberships, currentUser?.user_type);
  const isPlatformStaff = effectiveRoles.some(
    (r) => r === ROLES.PLATFORM_ADMIN || r === ROLES.PLATFORM_EXECUTIVE,
  );

  const [localView, setLocalView] = React.useState<HelpView>('tickets');
  const activeView = controlledView ?? localView;
  const switchView = (next: HelpView) => {
    if (onNavigateView) onNavigateView(next);
    else setLocalView(next);
  };

  // Ticket state
  const [ticketStatusFilter, setTicketStatusFilter] = React.useState<string>('all');
  const [ticketSearch, setTicketSearch] = React.useState('');
  const [isNewTicketOpen, setIsNewTicketOpen] = React.useState(false);
  const [selectedTicketId, setSelectedTicketId] = React.useState<string | null>(null);
  const [newSubject, setNewSubject] = React.useState('');
  const [newCategory, setNewCategory] = React.useState<TicketCategory>('bug');
  const [newPriority, setNewPriority] = React.useState<TicketPriority>('normal');
  const [newDescription, setNewDescription] = React.useState('');
  const [newPageUrl, setNewPageUrl] = React.useState('');
  const [newFiles, setNewFiles] = React.useState<File[]>([]);
  const [replyBody, setReplyBody] = React.useState('');
  const [replyInternal, setReplyInternal] = React.useState(false);
  const [replyFiles, setReplyFiles] = React.useState<File[]>([]);

  // Attachment preview state
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [previewMeta, setPreviewMeta] = React.useState<TicketAttachment | null>(null);

  // Support access state
  const [durationMinutes, setDurationMinutes] = React.useState('60');
  const [grantNote, setGrantNote] = React.useState('');
  const [issuedPin, setIssuedPin] = React.useState<{
    code: string;
    userId: string;
    expiresAt: string;
    durationMinutes: number;
  } | null>(null);
  const [pendingRevoke, setPendingRevoke] = React.useState<SupportGrant | null>(null);
  const [activityGrantId, setActivityGrantId] = React.useState<string | null>(null);

  // Staff redeem state
  const [redeemUserId, setRedeemUserId] = React.useState('');
  const [redeemCode, setRedeemCode] = React.useState('');

  React.useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const ticketsQuery = useQuery({
    queryKey: ['support-tickets', ticketStatusFilter, ticketSearch],
    enabled: activeView === 'tickets',
    queryFn: async ({ signal }) => {
      const params: Record<string, string> = {};
      if (ticketStatusFilter !== 'all') params.status = ticketStatusFilter;
      if (ticketSearch.trim()) params.q = ticketSearch.trim();
      const res = await apiClient.get<{
        results: SupportTicket[];
        counts: Record<string, number>;
        is_staff: boolean;
      }>('/support/tickets/', { signal, params });
      return res.data;
    },
  });

  const ticketDetailQuery = useQuery({
    queryKey: ['support-ticket-detail', selectedTicketId],
    enabled: Boolean(selectedTicketId),
    queryFn: async ({ signal }) =>
      (await apiClient.get<SupportTicket>(`/support/tickets/${selectedTicketId}/`, { signal })).data,
  });

  const userGrantsQuery = useQuery({
    queryKey: ['support-access-grants'],
    enabled: activeView === 'access' && !isPlatformStaff,
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{
          results: SupportGrant[];
          allowed_durations: number[];
          code_valid_minutes: number;
          user_id: string;
        }>('/support/access/grants/', { signal })
      ).data,
  });

  const staffGrantsQuery = useQuery({
    queryKey: ['support-access-staff-grants'],
    enabled: activeView === 'access' && isPlatformStaff,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: SupportGrant[] }>('/support/access/staff/grants/', { signal })).data,
  });

  const activityQuery = useQuery({
    queryKey: ['support-access-activity', activityGrantId],
    enabled: Boolean(activityGrantId),
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{ grant: SupportGrant; events: GrantActivityEvent[] }>(
          `/support/access/grants/${activityGrantId}/activity/`,
          { signal },
        )
      ).data,
  });

  const createTicketMutation = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      form.append('subject', newSubject.trim());
      form.append('category', newCategory);
      form.append('priority', newPriority);
      form.append('description', newDescription.trim());
      form.append('page_url', newPageUrl.trim());
      newFiles.forEach((f) => form.append('files', f));
      const res = await apiClient.post<SupportTicket>('/support/tickets/', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return res.data;
    },
    onSuccess: (created) => {
      toast.success(tr(`Ticket ${created.ticket_number} submitted.`, `टिकट ${created.ticket_number} सबमिट हुआ।`));
      setIsNewTicketOpen(false);
      setNewSubject('');
      setNewDescription('');
      setNewPageUrl('');
      setNewFiles([]);
      setSelectedTicketId(created.id);
      void client.invalidateQueries({ queryKey: ['support-tickets'] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : tr('Could not submit ticket.', 'टिकट सबमिट नहीं हो सका।'));
    },
  });

  const sendReplyMutation = useMutation({
    mutationFn: async () => {
      if (!selectedTicketId) throw new Error('No ticket selected');
      const form = new FormData();
      form.append('body', replyBody.trim());
      if (isPlatformStaff && replyInternal) form.append('is_internal', 'true');
      replyFiles.forEach((f) => form.append('files', f));
      return (
        await apiClient.post<SupportTicket>(`/support/tickets/${selectedTicketId}/messages/`, form, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      ).data;
    },
    onSuccess: () => {
      setReplyBody('');
      setReplyInternal(false);
      setReplyFiles([]);
      void client.invalidateQueries({ queryKey: ['support-ticket-detail', selectedTicketId] });
      void client.invalidateQueries({ queryKey: ['support-tickets'] });
      toast.success(tr('Reply posted.', 'जवाब भेजा गया।'));
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : tr('Could not post reply.', 'जवाब नहीं भेजा जा सका।'));
    },
  });

  const updateTicketMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      if (!selectedTicketId) return;
      return (await apiClient.patch<SupportTicket>(`/support/tickets/${selectedTicketId}/`, payload)).data;
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['support-ticket-detail', selectedTicketId] });
      void client.invalidateQueries({ queryKey: ['support-tickets'] });
      toast.success(tr('Ticket updated.', 'टिकट अपडेट हुआ।'));
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : tr('Could not update ticket.', 'टिकट अपडेट नहीं हुआ।'));
    },
  });

  const createGrantMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<SupportGrant>('/support/access/grants/', {
          duration_minutes: Number(durationMinutes),
          note: grantNote.trim(),
        })
      ).data,
    onSuccess: (grant) => {
      if (grant.code && grant.user_id) {
        setIssuedPin({
          code: grant.code,
          userId: grant.user_id,
          expiresAt: grant.code_expires_at,
          durationMinutes: grant.duration_minutes,
        });
      }
      setGrantNote('');
      void client.invalidateQueries({ queryKey: ['support-access-grants'] });
      toast.success(tr('One-time support code generated.', 'वन-टाइम सपोर्ट कोड जनरेट हुआ।'));
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : tr('Could not generate code.', 'कोड जनरेट नहीं हो सका।'));
    },
  });

  const revokeGrantMutation = useMutation({
    mutationFn: async (id: string) => apiClient.post(`/support/access/grants/${id}/revoke/`),
    onSuccess: () => {
      setPendingRevoke(null);
      setIssuedPin(null);
      void client.invalidateQueries({ queryKey: ['support-access-grants'] });
      toast.success(tr('Support access revoked immediately.', 'सपोर्ट एक्सेस तुरंत रद्द किया गया।'));
    },
    onError: () => toast.error(tr('Could not revoke access.', 'एक्सेस रद्द नहीं हो सका।')),
  });

  const redeemMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<{
          access_token: string;
          grant_id: string;
          access_ends_at: string;
          target: { id: string; full_name: string; erp_id: string };
        }>('/support/access/redeem/', {
          user_id: redeemUserId.trim(),
          code: redeemCode.trim(),
        })
      ).data,
    onSuccess: async (payload) => {
      await startSupportSession(payload);
      toast.success(
        tr(
          `Support session started for ${payload.target.full_name}.`,
          `${payload.target.full_name} के लिए सपोर्ट सत्र शुरू हुआ।`,
        ),
      );
      router?.navigate?.({ to: '/' as never });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : tr('Invalid user ID or one-time code.', 'यूज़र आईडी या कोड अमान्य है।'),
      );
    },
  });

  const openAttachment = async (att: TicketAttachment) => {
    try {
      const res = await apiClient.get(att.url, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data as Blob);
      if (att.content_type.startsWith('image/')) {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(url);
        setPreviewMeta(att);
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } catch {
      toast.error(tr('Could not load attachment.', 'फ़ाइल लोड नहीं हो सकी।'));
    }
  };

  const addFiles = (
    incoming: FileList | null,
    current: File[],
    setter: (next: File[]) => void,
  ) => {
    if (!incoming) return;
    const picked = Array.from(incoming);
    if (current.length + picked.length > MAX_FILES) {
      toast.error(tr(`Up to ${MAX_FILES} files allowed.`, `अधिकतम ${MAX_FILES} फ़ाइलें अनुमत हैं।`));
      return;
    }
    const oversized = picked.find((f) => f.size > 5 * 1024 * 1024);
    if (oversized) {
      toast.error(tr(`${oversized.name} exceeds 5 MB limit.`, `${oversized.name} की सीमा 5 MB से अधिक है।`));
      return;
    }
    setter([...current, ...picked]);
  };

  const categoryLabels: Record<TicketCategory, string> = {
    bug: tr('Problem / Bug', 'समस्या / बग'),
    how_to: tr('How do I...?', 'कैसे करें?'),
    account: tr('Account & Login', 'खाता व लॉगिन'),
    billing: tr('Billing & License', 'बिलिंग व लाइसेंस'),
    integration: tr('Integration Setup', 'इंटीग्रेशन सेटअप'),
    feature: tr('Feature Request', 'नई सुविधा अनुरोध'),
    other: tr('Other', 'अन्य'),
  };

  const statusLabels: Record<TicketStatus, string> = {
    open: tr('Open', 'खुला'),
    in_progress: tr('In Progress', 'प्रगति पर'),
    waiting_on_user: tr('Waiting on You', 'आपकी प्रतीक्षा में'),
    resolved: tr('Resolved', 'हल हुआ'),
    closed: tr('Closed', 'बंद'),
  };

  const grantStatusLabels: Record<SupportGrant['status'], string> = {
    pending: tr('Waiting for support', 'सपोर्ट की प्रतीक्षा'),
    active: tr('Active now', 'अभी सक्रिय'),
    ended: tr('Ended', 'समाप्त'),
    revoked: tr('Revoked', 'रद्द'),
    expired: tr('Expired', 'समय-सीमा समाप्त'),
  };

  const ticketCounts = ticketsQuery.data?.counts ?? {};
  const tickets = ticketsQuery.data?.results ?? [];
  const totalTickets = Object.values(ticketCounts).reduce((a, b) => a + b, 0);
  const openCount = (ticketCounts.open ?? 0) + (ticketCounts.in_progress ?? 0);
  const selectedTicket = ticketDetailQuery.data;

  const grants = isPlatformStaff
    ? staffGrantsQuery.data?.results ?? []
    : userGrantsQuery.data?.results ?? [];
  const allowedDurations = userGrantsQuery.data?.allowed_durations ?? [30, 60, 120, 240, 480];
  const myErpId = userGrantsQuery.data?.user_id || currentUser?.erp_id || '—';

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex items-center gap-3 flex-wrap">
          <VFTabs
            variant="pills"
            activeTabId={activeView}
            onTabChange={(id) => switchView(id as HelpView)}
            items={[
              {
                id: 'tickets',
                label: isPlatformStaff ? tr('Ticket Queue', 'टिकट कतार') : tr('Help Tickets', 'सहायता टिकट'),
                icon: <LifeBuoy className="h-3.5 w-3.5" />,
                badge: openCount || undefined,
              },
              {
                id: 'access',
                label: isPlatformStaff ? tr('Assist a User', 'सपोर्ट एक्सेस') : tr('Support Access', 'सपोर्ट एक्सेस'),
                icon: <Shield className="h-3.5 w-3.5" />,
              },
            ]}
          />
        </div>
        {activeView === 'tickets' && !isPlatformStaff && (
          <VFButton
            size="sm"
            leftIcon={<MessageSquarePlus className="h-3.5 w-3.5" />}
            onClick={() => setIsNewTicketOpen(true)}
          >
            {tr('Raise Ticket', 'टिकट भेजें')}
          </VFButton>
        )}
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3.5 pb-4">
        {activeView === 'tickets' ? (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <VFStatCard
                title={tr('Total Tickets', 'कुल टिकट')}
                value={totalTickets}
                icon={<LifeBuoy className="h-4 w-4" />}
              />
              <VFStatCard
                title={tr('Open / Active', 'सक्रिय')}
                value={openCount}
                icon={<Clock className="h-4 w-4" />}
              />
              <VFStatCard
                title={tr('Waiting on User', 'जवाब प्रतीक्षित')}
                value={ticketCounts.waiting_on_user ?? 0}
                icon={<Send className="h-4 w-4" />}
              />
              <VFStatCard
                title={tr('Resolved', 'हल किए गए')}
                value={ticketCounts.resolved ?? 0}
                icon={<ShieldCheck className="h-4 w-4" />}
              />
            </div>

            <VFCard bodyClassName="p-0">
              <div className="p-3 border-b border-border bg-muted/20 flex items-center justify-between gap-2.5 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(['all', 'open', 'in_progress', 'waiting_on_user', 'resolved', 'closed'] as const).map((st) => (
                    <VFButton
                      key={st}
                      size="sm"
                      className="h-8"
                      variant={ticketStatusFilter === st ? 'primary' : 'outline'}
                      onClick={() => setTicketStatusFilter(st)}
                    >
                      {st === 'all' ? tr('All', 'सभी') : statusLabels[st]}
                    </VFButton>
                  ))}
                </div>
                {isPlatformStaff && (
                  <VFSearchBar
                    size="sm"
                    value={ticketSearch}
                    onChange={setTicketSearch}
                    onSearch={setTicketSearch}
                    showShortcut={false}
                    placeholder={tr('Search ticket #, school or subject…', 'टिकट #, स्कूल या विषय खोजें…')}
                    className="w-64"
                  />
                )}
              </div>

              {ticketsQuery.isPending ? (
                <VFLoadingTable rows={5} cols={isPlatformStaff ? 6 : 5} className="border-0 rounded-none" />
              ) : tickets.length === 0 ? (
                <div className="p-10">
                  <VFEmptyState
                    compact
                    title={tr('No tickets yet', 'अभी कोई टिकट नहीं है')}
                    description={
                      isPlatformStaff
                        ? tr('No support tickets match the selected filter.', 'चयनित फ़िल्टर से कोई टिकट मेल नहीं खाता।')
                        : tr('Need help with anything? Raise a ticket and attach screenshots so we can resolve it quickly.', 'किसी भी समस्या के लिए टिकट भेजें और स्क्रीनशॉट जोड़ें।')
                    }
                    primaryAction={
                      !isPlatformStaff
                        ? {
                            label: tr('Raise Ticket', 'टिकट भेजें'),
                            onClick: () => setIsNewTicketOpen(true),
                          }
                        : undefined
                    }
                  />
                </div>
              ) : (
                <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell>{tr('Ticket', 'टिकट')}</VFTableHeaderCell>
                      {isPlatformStaff && <VFTableHeaderCell>{tr('School / User', 'स्कूल / यूज़र')}</VFTableHeaderCell>}
                      <VFTableHeaderCell>{tr('Category', 'श्रेणी')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Priority', 'प्राथमिकता')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="right">{tr('Updated', 'अपडेट')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {tickets.map((t) => (
                      <VFTableRow
                        key={t.id}
                        className="cursor-pointer hover:bg-muted/30"
                        onClick={() => setSelectedTicketId(t.id)}
                      >
                        <VFTableCell>
                          <div className="font-bold text-foreground">{t.subject}</div>
                          <div className="text-[11px] font-mono text-muted-foreground">{t.ticket_number}</div>
                        </VFTableCell>
                        {isPlatformStaff && (
                          <VFTableCell>
                            <div className="font-medium text-foreground">{t.school_name || 'Platform'}</div>
                            <div className="text-[11px] text-muted-foreground">{t.created_by_name}</div>
                          </VFTableCell>
                        )}
                        <VFTableCell>
                          <VFBadge variant="outline">{categoryLabels[t.category]}</VFBadge>
                        </VFTableCell>
                        <VFTableCell>
                          <VFBadge variant={t.priority === 'urgent' || t.priority === 'high' ? 'danger' : 'outline'}>
                            {t.priority.toUpperCase()}
                          </VFBadge>
                        </VFTableCell>
                        <VFTableCell>
                          <VFBadge variant={statusBadgeVariant(t.status)}>{statusLabels[t.status]}</VFBadge>
                        </VFTableCell>
                        <VFTableCell align="right" className="text-xs font-mono text-muted-foreground">
                          {new Date(t.updated_at).toLocaleDateString()}
                        </VFTableCell>
                      </VFTableRow>
                    ))}
                  </VFTableBody>
                </VFTable>
              )}
            </VFCard>
          </>
        ) : (
          /* Support Access View */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
            <div className="lg:col-span-5 space-y-3.5">
              {isPlatformStaff ? (
                <VFCard>
                  <VFCardHeader>
                    <VFCardTitle className="flex items-center gap-2 text-sm">
                      <KeyRound className="h-4 w-4 text-primary" />
                      {tr('Start Consent-Based Support Session', 'सहमति-आधारित सपोर्ट सत्र शुरू करें')}
                    </VFCardTitle>
                    <VFCardDescription>
                      {tr(
                        'Ask the user to generate a one-time 8-digit PIN from Help → Support Access and share it with their User ID. Password changes are blocked and every write action is logged.',
                        'यूज़र से Help → Support Access से वन-टाइम 8-अंकों का PIN और उनका User ID माँगें। पासवर्ड बदलना अवरुद्ध रहेगा और सभी कार्य लॉग होंगे।',
                      )}
                    </VFCardDescription>
                  </VFCardHeader>
                  <VFCardContent className="space-y-3.5">
                    <VFInput
                      label={tr('User ID (ERP ID / Email / Phone)', 'यूज़र आईडी')}
                      placeholder="ERP2026XXXX"
                      value={redeemUserId}
                      onChange={(e) => setRedeemUserId(e.target.value)}
                    />
                    <VFInput
                      label={tr('8-Digit One-Time PIN', '8-अंकों का वन-टाइम PIN')}
                      placeholder="00000000"
                      maxLength={8}
                      value={redeemCode}
                      onChange={(e) => setRedeemCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                      className="font-mono tracking-[0.2em]"
                    />
                    <VFButton
                      className="w-full"
                      leftIcon={<UserCheck className="h-4 w-4" />}
                      isLoading={redeemMutation.isPending}
                      disabled={!redeemUserId.trim() || redeemCode.trim().length !== 8}
                      onClick={() => redeemMutation.mutate()}
                    >
                      {tr('Start Support Session', 'सपोर्ट सत्र शुरू करें')}
                    </VFButton>
                  </VFCardContent>
                </VFCard>
              ) : (
                <VFCard>
                  <VFCardHeader>
                    <VFCardTitle className="flex items-center gap-2 text-sm">
                      <ShieldCheck className="h-4 w-4 text-primary" />
                      {tr('Grant Temporary Support Access', 'अस्थायी सपोर्ट एक्सेस दें')}
                    </VFCardTitle>
                    <VFCardDescription>
                      {tr(
                        'Let our support team help inside your account only when you allow it. Choose how long they can access it, share your User ID and one-time PIN, and revoke anytime.',
                        'केवल आपकी अनुमति पर हमारी टीम आपके खाते में मदद कर सकेगी। समय चुनें, User ID व वन-टाइम PIN साझा करें और कभी भी एक्सेस रद्द करें।',
                      )}
                    </VFCardDescription>
                  </VFCardHeader>
                  <VFCardContent className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2 rounded-[4px] border border-border bg-muted/30 px-3 py-2.5">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          {tr('Your User ID', 'आपका User ID')}
                        </div>
                        <div className="font-mono text-sm font-bold text-foreground">{myErpId}</div>
                      </div>
                      <VFButton
                        size="sm"
                        variant="outline"
                        leftIcon={<Copy className="h-3.5 w-3.5" />}
                        onClick={() => copyText(myErpId, 'User ID')}
                      >
                        {tr('Copy', 'कॉपी')}
                      </VFButton>
                    </div>

                    <VFSelect
                      label={tr('How long can support access your account?', 'सपोर्ट एक्सेस की अवधि')}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(String(e.target.value))}
                      options={allowedDurations.map((m) => ({
                        value: String(m),
                        label: formatDuration(m, hi),
                      }))}
                    />

                    <VFInput
                      label={tr('Optional note', 'वैकल्पिक टिप्पणी')}
                      placeholder={tr('e.g. Please check fee receipt layout', 'जैसे: फीस रसीद जाँचें')}
                      maxLength={200}
                      value={grantNote}
                      onChange={(e) => setGrantNote(e.target.value)}
                    />

                    <VFButton
                      className="w-full"
                      leftIcon={<KeyRound className="h-4 w-4" />}
                      isLoading={createGrantMutation.isPending}
                      onClick={() => createGrantMutation.mutate()}
                    >
                      {tr('Generate One-Time PIN', 'वन-टाइम PIN जनरेट करें')}
                    </VFButton>

                    {issuedPin && (
                      <div className="rounded-[4px] border-2 border-amber-400 bg-amber-50 p-3.5 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                          <Lock className="h-3.5 w-3.5" />
                          {tr('Share this PIN once (shown only now)', 'यह PIN केवल अभी दिख रहा है — टीम से साझा करें')}
                        </div>
                        <div className="flex items-center justify-between gap-2 bg-white border border-amber-300 rounded-[4px] px-3 py-2">
                          <span className="font-mono text-2xl font-black tracking-[0.22em] text-slate-950">
                            {issuedPin.code}
                          </span>
                          <VFButton
                            size="sm"
                            variant="outline"
                            leftIcon={<Copy className="h-3.5 w-3.5" />}
                            onClick={() => copyText(issuedPin.code, 'PIN')}
                          >
                            {tr('Copy', 'कॉपी')}
                          </VFButton>
                        </div>
                        <p className="text-[11px] text-amber-900">
                          {tr(
                            `Valid for 15 minutes to start a ${formatDuration(issuedPin.durationMinutes, hi)} logged session.`,
                            `यह कोड 15 मिनट तक मान्य है (${formatDuration(issuedPin.durationMinutes, hi)} सत्र)।`,
                          )}
                        </p>
                      </div>
                    )}
                  </VFCardContent>
                </VFCard>
              )}

              <div className="rounded-[4px] border border-border bg-muted/20 p-3.5 text-xs text-muted-foreground space-y-1.5">
                <div className="font-bold text-foreground flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-primary" />
                  {tr('Security guarantees', 'सुरक्षा नियम')}
                </div>
                <p>• {tr('One-time PINs are stored hashed and expire in 15 minutes.', 'वन-टाइम PIN एन्क्रिप्टेड रूप में रहता है और 15 मिनट में समाप्त हो जाता है।')}</p>
                <p>• {tr('5 wrong attempts automatically lock the code.', '5 गलत प्रयासों पर कोड स्वतः रद्द हो जाता है।')}</p>
                <p>• {tr('Password, OTP, and granting access are blocked during support sessions.', 'सपोर्ट सत्र के दौरान पासवर्ड, OTP और नए कोड बनाना अवरुद्ध रहता है।')}</p>
                <p>• {tr('Every write action is recorded in the immutable Audit Log.', 'हर बदलाव ऑडिट लॉग में स्थायी रूप से दर्ज होता है।')}</p>
              </div>
            </div>

            <div className="lg:col-span-7">
              <VFCard bodyClassName="p-0">
                <VFCardHeader className="border-b border-border">
                  <VFCardTitle className="text-sm flex items-center gap-2">
                    <History className="h-4 w-4 text-primary" />
                    {isPlatformStaff
                      ? tr('Recent Support Access Sessions', 'हाल के सपोर्ट एक्सेस सत्र')
                      : tr('Your Support Access History', 'आपका सपोर्ट एक्सेस इतिहास')}
                  </VFCardTitle>
                </VFCardHeader>
                {(isPlatformStaff ? staffGrantsQuery.isPending : userGrantsQuery.isPending) ? (
                  <VFLoadingTable rows={4} cols={4} className="border-0 rounded-none" />
                ) : grants.length === 0 ? (
                  <div className="p-10">
                    <VFEmptyState
                      compact
                      title={tr('No support access sessions yet', 'अभी कोई सपोर्ट एक्सेस सत्र नहीं')}
                      description={tr(
                        'Generated codes and completed support sessions will appear here with full audit logs.',
                        'जनरेट किए गए कोड और पूरे सत्र ऑडिट लॉग के साथ यहाँ दिखेंगे।',
                      )}
                    />
                  </div>
                ) : (
                  <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                    <VFTableHead>
                      <VFTableRow>
                        <VFTableHeaderCell>{isPlatformStaff ? tr('User', 'यूज़र') : tr('Issued', 'समय')}</VFTableHeaderCell>
                        <VFTableHeaderCell>{tr('Duration', 'अवधि')}</VFTableHeaderCell>
                        <VFTableHeaderCell>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                        <VFTableHeaderCell align="right">{tr('Actions', 'कार्रवाई')}</VFTableHeaderCell>
                      </VFTableRow>
                    </VFTableHead>
                    <VFTableBody>
                      {grants.map((g) => (
                        <VFTableRow key={g.id}>
                          <VFTableCell>
                            {isPlatformStaff ? (
                              <>
                                <div className="font-bold text-foreground">{g.user_name}</div>
                                <div className="text-[11px] font-mono text-muted-foreground">
                                  {g.user_erp_id} · {g.school_name || 'Platform'}
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="font-mono text-xs text-foreground">
                                  {new Date(g.created_at).toLocaleString()}
                                </div>
                                {g.redeemed_by_name && (
                                  <div className="text-[11px] text-muted-foreground">
                                    {tr('By', 'द्वारा')}: {g.redeemed_by_name}
                                  </div>
                                )}
                              </>
                            )}
                          </VFTableCell>
                          <VFTableCell className="text-xs font-mono">
                            {formatDuration(g.duration_minutes, hi)}
                          </VFTableCell>
                          <VFTableCell>
                            <VFBadge variant={statusBadgeVariant(g.status)}>
                              {grantStatusLabels[g.status]}
                            </VFBadge>
                          </VFTableCell>
                          <VFTableCell align="right">
                            <div className="inline-flex items-center gap-1">
                              <VFButton
                                size="sm"
                                variant="ghost"
                                onClick={() => setActivityGrantId(g.id)}
                              >
                                {tr('Log', 'लॉग')}
                              </VFButton>
                              {!isPlatformStaff && (g.status === 'pending' || g.status === 'active') && (
                                <VFButton
                                  size="sm"
                                  variant="outline"
                                  className="text-rose-700 border-rose-200 hover:bg-rose-50"
                                  onClick={() => setPendingRevoke(g)}
                                >
                                  {tr('Revoke', 'रद्द करें')}
                                </VFButton>
                              )}
                            </div>
                          </VFTableCell>
                        </VFTableRow>
                      ))}
                    </VFTableBody>
                  </VFTable>
                )}
              </VFCard>
            </div>
          </div>
        )}
      </div>

      {/* Raise Ticket Drawer */}
      <VFDrawer
        isOpen={isNewTicketOpen}
        onClose={() => setIsNewTicketOpen(false)}
        title={tr('Raise a Support Ticket', 'सहायता टिकट भेजें')}
        description={tr('Describe the issue and attach up to 5 screenshots or PDFs.', 'समस्या लिखें और अधिकतम 5 स्क्रीनशॉट या PDF जोड़ें।')}
        footerActions={
          <>
            <VFButton size="sm" variant="outline" onClick={() => setIsNewTicketOpen(false)}>
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              isLoading={createTicketMutation.isPending}
              disabled={newSubject.trim().length < 4 || newDescription.trim().length < 10}
              onClick={() => createTicketMutation.mutate()}
            >
              {tr('Submit Ticket', 'टिकट भेजें')}
            </VFButton>
          </>
        }
      >
        <div className="p-4 space-y-3.5">
          <VFInput
            label={tr('Subject', 'विषय')}
            placeholder={tr('Short summary of your problem', 'समस्या का संक्षिप्त शीर्षक')}
            value={newSubject}
            onChange={(e) => setNewSubject(e.target.value)}
            maxLength={200}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <VFSelect
              label={tr('Category', 'श्रेणी')}
              value={newCategory}
              onChange={(e) => setNewCategory(String(e.target.value) as TicketCategory)}
              options={(Object.keys(categoryLabels) as TicketCategory[]).map((k) => ({
                value: k,
                label: categoryLabels[k],
              }))}
            />
            <VFSelect
              label={tr('Priority', 'प्राथमिकता')}
              value={newPriority}
              onChange={(e) => setNewPriority(String(e.target.value) as TicketPriority)}
              options={[
                { value: 'low', label: tr('Low', 'कम') },
                { value: 'normal', label: tr('Normal', 'सामान्य') },
                { value: 'high', label: tr('High', 'उच्च') },
                { value: 'urgent', label: tr('Urgent', 'अति आवश्यक') },
              ]}
            />
          </div>
          <VFTextarea
            label={tr('Describe the problem', 'समस्या का विवरण')}
            placeholder={tr('What happened, what did you expect, and any steps to reproduce?', 'क्या हुआ और आप क्या उम्मीद कर रहे थे?')}
            rows={5}
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            required
          />
          <VFInput
            label={tr('Page / Module (optional)', 'पेज / मॉड्यूल (वैकल्पिक)')}
            placeholder="/finance?view=collection"
            value={newPageUrl}
            onChange={(e) => setNewPageUrl(e.target.value)}
          />
          <div className="space-y-2">
            <label className="block text-xs font-bold text-foreground">
              {tr('Screenshots / Attachments (PNG, JPG, WebP, PDF · max 5 MB each)', 'स्क्रीनशॉट / फ़ाइलें (अधिकतम 5 फ़ाइलें)')}
            </label>
            <input
              type="file"
              multiple
              accept={ACCEPT_FILES}
              onChange={(e) => {
                addFiles(e.target.files, newFiles, setNewFiles);
                e.target.value = '';
              }}
              className="block w-full text-xs text-muted-foreground file:mr-3 file:py-1.5 file:px-3 file:rounded-[4px] file:border file:border-border file:bg-muted/40 file:text-xs file:font-bold file:text-foreground hover:file:bg-muted"
            />
            {newFiles.map((file, idx) => (
              <div
                key={`${file.name}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-[4px] border border-border px-2.5 py-1.5 text-xs"
              >
                <span className="truncate">{file.name}</span>
                <button
                  type="button"
                  onClick={() => setNewFiles(newFiles.filter((_, i) => i !== idx))}
                  className="text-muted-foreground hover:text-destructive cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </VFDrawer>

      {/* Ticket Detail & Conversation Drawer */}
      <VFDrawer
        isOpen={Boolean(selectedTicketId)}
        onClose={() => {
          setSelectedTicketId(null);
          setReplyBody('');
          setReplyFiles([]);
          setReplyInternal(false);
        }}
        title={selectedTicket?.subject ?? tr('Ticket', 'टिकट')}
        description={selectedTicket ? `${selectedTicket.ticket_number} · ${selectedTicket.created_by_name}` : undefined}
      >
        {ticketDetailQuery.isPending || !selectedTicket ? (
          <div className="p-6 text-xs text-muted-foreground">{tr('Loading ticket…', 'टिकट लोड हो रहा है…')}</div>
        ) : (
          <div className="p-4 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <VFBadge variant={statusBadgeVariant(selectedTicket.status)}>
                  {statusLabels[selectedTicket.status]}
                </VFBadge>
                <VFBadge variant="outline">{categoryLabels[selectedTicket.category]}</VFBadge>
                {selectedTicket.page_url && (
                  <VFBadge variant="outline" className="font-mono text-[11px]">
                    {selectedTicket.page_url}
                  </VFBadge>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {isPlatformStaff ? (
                  <>
                    <VFSelect
                      value={selectedTicket.status}
                      onChange={(e) => updateTicketMutation.mutate({ status: e.target.value })}
                      options={(Object.keys(statusLabels) as TicketStatus[]).map((s) => ({
                        value: s,
                        label: statusLabels[s],
                      }))}
                    />
                    {!selectedTicket.assigned_to_name && (
                      <VFButton
                        size="sm"
                        variant="outline"
                        onClick={() => updateTicketMutation.mutate({ assign_to_me: true })}
                      >
                        {tr('Assign to me', 'मुझे सौंपें')}
                      </VFButton>
                    )}
                  </>
                ) : selectedTicket.status === 'closed' || selectedTicket.status === 'resolved' ? (
                  <VFButton
                    size="sm"
                    variant="outline"
                    onClick={() => updateTicketMutation.mutate({ status: 'open' })}
                  >
                    {tr('Reopen', 'फिर से खोलें')}
                  </VFButton>
                ) : (
                  <VFButton
                    size="sm"
                    variant="outline"
                    onClick={() => updateTicketMutation.mutate({ status: 'closed' })}
                  >
                    {tr('Close ticket', 'टिकट बंद करें')}
                  </VFButton>
                )}
              </div>
            </div>

            <div className="rounded-[4px] border border-border bg-muted/20 p-3.5 text-xs whitespace-pre-wrap leading-relaxed">
              {selectedTicket.description}
            </div>

            {(selectedTicket.attachments ?? []).filter((a) => !a.message_id).length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {tr('Attachments', 'फ़ाइलें / स्क्रीनशॉट')}
                </div>
                {(selectedTicket.attachments ?? [])
                  .filter((a) => !a.message_id)
                  .map((att) => (
                    <AttachmentRow key={att.id} attachment={att} onPreview={(a) => void openAttachment(a)} hi={hi} />
                  ))}
              </div>
            )}

            <div className="space-y-2.5 border-t border-border pt-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {tr('Conversation', 'बातचीत')}
              </div>
              {(selectedTicket.messages ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {tr('No replies yet.', 'अभी कोई जवाब नहीं आया है।')}
                </p>
              ) : (
                (selectedTicket.messages ?? []).map((msg) => {
                  const msgAtts = (selectedTicket.attachments ?? []).filter((a) => a.message_id === msg.id);
                  return (
                    <div
                      key={msg.id}
                      className={`rounded-[4px] border p-3 text-xs space-y-1.5 ${
                        msg.is_internal
                          ? 'border-amber-300 bg-amber-50'
                          : msg.is_staff
                            ? 'border-primary/30 bg-primary/5'
                            : 'border-border bg-card'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-foreground">
                          {msg.author_name}
                          {msg.is_internal && (
                            <span className="ml-2 text-[10px] uppercase text-amber-800">
                              {tr('Internal note', 'आंतरिक टिप्पणी')}
                            </span>
                          )}
                          {!msg.is_internal && msg.is_staff && (
                            <span className="ml-2 text-[10px] uppercase text-primary">
                              {tr('Support Team', 'सपोर्ट टीम')}
                            </span>
                          )}
                        </span>
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {new Date(msg.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap leading-relaxed text-foreground">{msg.body}</p>
                      {msgAtts.map((att) => (
                        <AttachmentRow key={att.id} attachment={att} onPreview={(a) => void openAttachment(a)} hi={hi} />
                      ))}
                    </div>
                  );
                })
              )}
            </div>

            <div className="space-y-2.5 border-t border-border pt-3.5">
              <VFTextarea
                label={tr('Add a reply', 'जवाब लिखें')}
                rows={3}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder={tr('Write your update or answer…', 'अपना संदेश लिखें…')}
              />
              {isPlatformStaff && (
                <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={replyInternal}
                    onChange={(e) => setReplyInternal(e.target.checked)}
                  />
                  {tr('Internal note (hidden from user)', 'आंतरिक टिप्पणी (यूज़र को नहीं दिखेगी)')}
                </label>
              )}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <input
                  type="file"
                  multiple
                  accept={ACCEPT_FILES}
                  onChange={(e) => {
                    addFiles(e.target.files, replyFiles, setReplyFiles);
                    e.target.value = '';
                  }}
                  className="text-xs text-muted-foreground max-w-[260px]"
                />
                <VFButton
                  size="sm"
                  leftIcon={<Send className="h-3.5 w-3.5" />}
                  isLoading={sendReplyMutation.isPending}
                  disabled={replyBody.trim().length < 2}
                  onClick={() => sendReplyMutation.mutate()}
                >
                  {tr('Send Reply', 'जवाब भेजें')}
                </VFButton>
              </div>
              {replyFiles.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {replyFiles.map((f, i) => (
                    <VFBadge key={`${f.name}-${i}`} variant="outline" className="gap-1">
                      {f.name}
                      <button type="button" onClick={() => setReplyFiles(replyFiles.filter((_, idx) => idx !== i))}>
                        <X className="h-3 w-3" />
                      </button>
                    </VFBadge>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </VFDrawer>

      {/* Grant Activity Log Drawer */}
      <VFDrawer
        isOpen={Boolean(activityGrantId)}
        onClose={() => setActivityGrantId(null)}
        title={tr('Support Access Audit Log', 'सपोर्ट एक्सेस ऑडिट लॉग')}
        description={tr('Immutable timeline of every grant event and action.', 'हर एक्सेस घटना और कार्य का रिकॉर्ड।')}
      >
        {activityQuery.isPending ? (
          <div className="p-6 text-xs text-muted-foreground">{tr('Loading audit log…', 'लॉग लोड हो रहा है…')}</div>
        ) : (activityQuery.data?.events ?? []).length === 0 ? (
          <div className="p-6 text-xs text-muted-foreground">{tr('No activity recorded yet.', 'अभी कोई गतिविधि दर्ज नहीं है।')}</div>
        ) : (
          <div className="p-4 space-y-2.5">
            {(activityQuery.data?.events ?? []).map((ev) => (
              <div key={ev.id} className="rounded-[4px] border border-border p-3 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-foreground">{ev.action}</span>
                  <VFBadge variant={statusBadgeVariant(ev.status)}>{ev.status}</VFBadge>
                </div>
                <div className="text-[11px] text-muted-foreground flex items-center justify-between gap-2">
                  <span>{ev.actor_name}{ev.ip_address ? ` · ${ev.ip_address}` : ''}</span>
                  <span className="font-mono">{new Date(ev.at).toLocaleString()}</span>
                </div>
                {Boolean(ev.detail.path) && (
                  <div className="font-mono text-[11px] bg-muted/40 px-2 py-1 rounded-[3px]">
                    {String(ev.detail.method ?? '')} {String(ev.detail.path)}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </VFDrawer>

      {/* Image Preview Modal */}
      {previewUrl && previewMeta && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-6"
          onClick={() => {
            URL.revokeObjectURL(previewUrl);
            setPreviewUrl(null);
            setPreviewMeta(null);
          }}
        >
          <div
            className="bg-card border border-border rounded-[4px] max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-border">
              <span className="text-xs font-bold truncate">{previewMeta.name}</span>
              <VFButton
                size="sm"
                variant="ghost"
                onClick={() => {
                  URL.revokeObjectURL(previewUrl);
                  setPreviewUrl(null);
                  setPreviewMeta(null);
                }}
              >
                <X className="h-4 w-4" />
              </VFButton>
            </div>
            <img src={previewUrl} alt={previewMeta.name} className="max-h-[80vh] object-contain bg-slate-950" />
          </div>
        </div>
      )}

      <VFConfirmDialog
        isOpen={Boolean(pendingRevoke)}
        onClose={() => setPendingRevoke(null)}
        onConfirm={() => {
          if (pendingRevoke) revokeGrantMutation.mutate(pendingRevoke.id);
        }}
        title={tr('Revoke support access?', 'सपोर्ट एक्सेस रद्द करें?')}
        description={tr(
          'Any pending code or active support session will stop working immediately.',
          'कोई भी सक्रिय कोड या सपोर्ट सत्र तुरंत बंद हो जाएगा।',
        )}
        confirmLabel={tr('Revoke now', 'तुरंत रद्द करें')}
        isLoading={revokeGrantMutation.isPending}
        variant="danger"
      />
    </VFPageContainer>
  );
}
