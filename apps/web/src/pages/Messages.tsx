import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Mail, Plus, Send } from 'lucide-react';
import { apiClient } from '@vidyafloww/api';
import {
  VFAvatar,
  VFBadge,
  VFButton,
  VFCard,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingSkeleton,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFTabs,
  VFTextarea,
} from '@vidyafloww/ui';
import { ROLES, getEffectiveRoles, type Role } from '@vidyafloww/constants';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { NotificationConsentPanel } from './communication/NotificationConsentPanel';
import { formatCommunicationApiError } from './communication/types';
import { showToast } from '../layouts/ToastContainer';

type Thread = { id: string; subject: string; family_name: string; updated_at: string };
type Message = { id: string; from_family: boolean; body: string; created_at: string };

const BASE_PATH = '/api/v1/messages/';
const INBOX_ALLOWED_ROLES = new Set<string>([ROLES.PARENT, ROLES.STUDENT, ROLES.SCHOOL_ADMIN, ROLES.PRINCIPAL]);

export default function Messages({ embedded = false }: { embedded?: boolean } = {}) {
  const member = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const effectiveRoles = getEffectiveRoles(member, memberships);
  const scope = [member?.id, member?.school_id, branch, member?.user_type, effectiveRoles.join(',')].join('/');

  if (!member?.school_id) return null;

  return (
    <MessagesWorkspace
      key={scope}
      scope={scope}
      userType={member.user_type}
      effectiveRoles={effectiveRoles}
      embedded={embedded}
    />
  );
}

function MessagesWorkspace({
  scope,
  userType,
  effectiveRoles,
  embedded = false,
}: {
  scope: string;
  userType: string;
  effectiveRoles: Role[];
  embedded?: boolean;
}) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const canUseInbox =
    effectiveRoles.some((r) => INBOX_ALLOWED_ROLES.has(r)) || INBOX_ALLOWED_ROLES.has(userType);
  const isAdmin =
    effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
    effectiveRoles.includes(ROLES.PRINCIPAL) ||
    userType === ROLES.SCHOOL_ADMIN ||
    userType === ROLES.PRINCIPAL;
  const [activeTab, setActiveTab] = useState<'inbox' | 'preferences'>(
    canUseInbox ? 'inbox' : 'preferences',
  );
  const [search, setSearch] = useState('');
  const [composeOpen, setComposeOpen] = useState(false);

  const resolvedTab = canUseInbox ? activeTab : 'preferences';

  const content = (
    <div className="flex flex-col flex-1 min-h-0 gap-2 overflow-hidden">
      <VFPageToolbar>
        <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
          {canUseInbox && (
            <VFTabs
              variant="pills"
              activeTabId={resolvedTab}
              onTabChange={(id) => setActiveTab(id as 'inbox' | 'preferences')}
              items={[
                {
                  id: 'inbox',
                  label: t('Inbox', 'इनबॉक्स'),
                  icon: <Mail className="h-3.5 w-3.5" />,
                },
                {
                  id: 'preferences',
                  label: t('Preferences', 'प्राथमिकताएँ'),
                  icon: <Bell className="h-3.5 w-3.5" />,
                },
              ]}
            />
          )}

          {resolvedTab === 'inbox' && (
            <VFSearchBar
              size="sm"
              value={search}
              onChange={setSearch}
              onSearch={setSearch}
              placeholder={t('Search conversations...', 'बातचीत खोजें...')}
              showShortcut={false}
              className="w-56 sm:w-64"
            />
          )}
        </div>

        {resolvedTab === 'inbox' && !isAdmin && (
          <VFButton
            variant="primary"
            size="sm"
            className="h-8 rounded-[4px] font-bold shrink-0"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setComposeOpen(true)}
          >
            {t('New Message', 'नया संदेश')}
          </VFButton>
        )}
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {resolvedTab === 'inbox' ? (
          <Inbox
            scope={scope}
            admin={isAdmin}
            search={search}
            composeOpen={composeOpen}
            onComposeOpenChange={setComposeOpen}
          />
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
            <NotificationConsentPanel scope={scope} />
          </div>
        )}
      </div>
    </div>
  );

  return embedded ? content : <VFPageContainer className="overflow-hidden">{content}</VFPageContainer>;
}

function Inbox({
  scope,
  admin,
  search,
  composeOpen,
  onComposeOpenChange,
}: {
  scope: string;
  admin: boolean;
  search: string;
  composeOpen: boolean;
  onComposeOpenChange: (open: boolean) => void;
}) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const cache = useQueryClient();

  const [selected, setSelected] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newBody, setNewBody] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const threadsKey = ['family-message-inbox', scope];

  const threads = useQuery({
    queryKey: threadsKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Thread[] }>(BASE_PATH, { signal })).data.results,
  });

  const active = threads.data?.find((thread) => thread.id === selected);

  const conversation = useQuery({
    queryKey: [...threadsKey, selected],
    enabled: !!active,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Message[] }>(BASE_PATH + selected + '/', { signal })).data
        .results,
  });

  const send = useMutation({
    mutationFn: async ({ path, body }: { path: string; body: object }) =>
      (await apiClient.post<{ id: string }>(BASE_PATH + path, body)).data,
    onSuccess: async (result, variables) => {
      setValidationError(null);
      if (variables.path === '') {
        setNewSubject('');
        setNewBody('');
        onComposeOpenChange(false);
        showToast({
          type: 'success',
          title: t('New conversation started.', 'नई बातचीत शुरू हो गई है।'),
        });
      } else {
        setReplyBody('');
        showToast({
          type: 'success',
          title: t('Reply sent.', 'जवाब भेज दिया गया है।'),
        });
      }
      setSelected(result.id);
      await cache.invalidateQueries({ queryKey: threadsKey });
      await cache.invalidateQueries({ queryKey: [...threadsKey, result.id] });
    },
  });

  function handleStartThread(event: FormEvent) {
    event.preventDefault();
    const cleanSubject = newSubject.trim();
    const cleanBody = newBody.trim();
    if (!cleanSubject) {
      setValidationError(
        t(
          'Subject cannot be empty or whitespace only.',
          'विषय खाली नहीं हो सकता।',
        ),
      );
      return;
    }
    if (!cleanBody) {
      setValidationError(
        t(
          'Message cannot be empty or whitespace only.',
          'संदेश खाली नहीं हो सकता।',
        ),
      );
      return;
    }
    setValidationError(null);
    send.mutate({ path: '', body: { subject: cleanSubject, body: cleanBody } });
  }

  function handleSendReply(event: FormEvent) {
    event.preventDefault();
    const cleanReply = replyBody.trim();
    if (!cleanReply) {
      setValidationError(
        t(
          'Reply cannot be empty or whitespace only.',
          'जवाब खाली नहीं हो सकता।',
        ),
      );
      return;
    }
    setValidationError(null);
    send.mutate({ path: selected + '/', body: { body: cleanReply } });
  }

  const q = search.trim().toLowerCase();
  const visibleThreads = (threads.data ?? []).filter((thread) => {
    if (!q) return true;
    return [thread.subject, thread.family_name].join(' ').toLowerCase().includes(q);
  });

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      {(threads.isError || conversation.isError || send.isError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-destructive/40 bg-destructive/5 px-3.5 py-2.5 text-sm text-destructive"
        >
          <span>
            {formatCommunicationApiError(
              send.error ?? conversation.error ?? threads.error,
              t,
              t(
                'Messages could not be loaded or sent. Refresh and try again.',
                'संदेश लोड या भेजे नहीं जा सके। रीफ़्रेश करके फिर प्रयास करें।',
              ),
            )}
          </span>
          {(threads.isError || conversation.isError) && (
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => {
                if (threads.isError) threads.refetch();
                if (conversation.isError) conversation.refetch();
              }}
            >
              {t('Retry', 'पुनः प्रयास करें')}
            </VFButton>
          )}
        </div>
      )}

      <div className="flex-1 min-h-0 grid grid-cols-1 gap-3 overflow-hidden md:grid-cols-[290px_minmax(0,1fr)]">
        <VFCard
          className="h-full min-h-0 flex flex-col overflow-hidden"
          bodyClassName="p-0 flex-1 min-h-0 overflow-y-auto no-scrollbar"
        >
          <div className="divide-y divide-border" role="list" aria-label={t('Conversation list', 'बातचीत सूची')}>
            {threads.isPending && (
              <div className="space-y-3 p-4">
                <VFLoadingSkeleton className="h-12 w-full" />
                <VFLoadingSkeleton className="h-12 w-full" />
                <VFLoadingSkeleton className="h-12 w-full" />
              </div>
            )}
            {!threads.isPending && visibleThreads.length === 0 && (
              <div className="p-4">
                <VFEmptyState
                  title={t('No conversations yet', 'अभी कोई बातचीत नहीं है')}
                  description={
                    admin
                      ? t(
                          'Private threads started by families in this branch will appear here.',
                          'इस शाखा के परिवारों द्वारा शुरू की गई निजी बातचीत यहाँ दिखाई देगी।',
                        )
                      : t(
                          'Start a private message thread with your school administrator.',
                          'अपने स्कूल प्रशासक के साथ निजी संदेश बातचीत शुरू करें।',
                        )
                  }
                  primaryAction={
                    !admin
                      ? {
                          label: t('New Message', 'नया संदेश'),
                          onClick: () => {
                            setValidationError(null);
                            send.reset();
                            onComposeOpenChange(true);
                          },
                        }
                      : undefined
                  }
                />
              </div>
            )}
            {visibleThreads.map((thread) => {
              const isSelected = thread.id === selected;
              return (
                <button
                  type="button"
                  key={thread.id}
                  role="listitem"
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => {
                    setSelected(thread.id);
                    setValidationError(null);
                    send.reset();
                  }}
                  className={`flex items-start gap-2.5 w-full border-l-2 p-3 text-left transition-colors cursor-pointer hover:bg-muted/60 ${
                    isSelected
                      ? 'border-l-primary bg-orange-50/60'
                      : 'border-l-transparent'
                  }`}
                >
                  <VFAvatar
                    fallback={admin ? thread.family_name || thread.subject : thread.subject}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="truncate text-xs font-bold text-foreground">
                        {thread.subject}
                      </strong>
                      <time
                        className="text-[10px] font-mono text-muted-foreground shrink-0"
                        dateTime={thread.updated_at}
                      >
                        {new Date(thread.updated_at).toLocaleDateString(
                          lang === 'hi' ? 'hi-IN' : 'en-IN',
                        )}
                      </time>
                    </div>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground truncate">
                      {admin ? thread.family_name : t('School Administration', 'स्कूल प्रशासन')}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </VFCard>

        <VFCard className="h-full min-h-0 flex flex-col overflow-hidden" bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden">
          {active ? (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-100/90 border-b border-border shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <VFAvatar
                    fallback={admin ? active.family_name || active.subject : active.subject}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <h2 className="text-sm font-black text-foreground truncate">{active.subject}</h2>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {admin ? active.family_name : t('Direct thread with School Office', 'स्कूल कार्यालय के साथ सीधी बातचीत')}
                    </p>
                  </div>
                </div>
                <VFBadge variant="outline" className="text-[10.5px]">
                  {t('Private Thread', 'निजी बातचीत')}
                </VFBadge>
              </div>

              <div
                className="flex-1 min-h-0 space-y-2.5 overflow-y-auto no-scrollbar p-3 bg-slate-50/60"
                aria-live="polite"
              >
                {conversation.isPending && (
                  <div className="space-y-2.5">
                    <VFLoadingSkeleton className="h-14 w-3/4" />
                    <VFLoadingSkeleton className="h-14 w-2/3 ml-auto" />
                  </div>
                )}
                {conversation.data?.map((message) => {
                  const isMine = admin ? !message.from_family : message.from_family;
                  return (
                    <div
                      key={message.id}
                      className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                    >
                      <article
                        className={`max-w-[78%] rounded-[4px] border px-3 py-2 shadow-2xs ${
                          isMine
                            ? 'bg-orange-50 border-orange-200 text-slate-950'
                            : 'bg-white border-border text-foreground'
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between gap-3">
                          <span className={`text-[10.5px] font-bold ${isMine ? 'text-primary' : 'text-slate-700'}`}>
                            {isMine
                              ? t('You', 'आप')
                              : message.from_family
                                ? active.family_name || t('Family', 'परिवार')
                                : t('School Office', 'स्कूल कार्यालय')}
                          </span>
                          <time
                            className="text-[10px] font-mono text-muted-foreground whitespace-nowrap"
                            dateTime={message.created_at}
                          >
                            {new Date(message.created_at).toLocaleString(
                              lang === 'hi' ? 'hi-IN' : 'en-IN',
                              { dateStyle: 'short', timeStyle: 'short' },
                            )}
                          </time>
                        </div>
                        <p className="whitespace-pre-wrap break-words text-xs leading-relaxed">
                          {message.body}
                        </p>
                      </article>
                    </div>
                  );
                })}
              </div>

              <form
                noValidate
                className="p-2.5 border-t border-border bg-white shrink-0 space-y-1.5"
                onSubmit={handleSendReply}
              >
                <VFTextarea
                  label={t('Reply', 'जवाब')}
                  name="body"
                  maxLength={3000}
                  rows={3}
                  required
                  value={replyBody}
                  placeholder={t('Write your reply…', 'अपना जवाब लिखें…')}
                  onChange={(e) => {
                    setReplyBody(e.target.value);
                    setValidationError(null);
                  }}
                />
                {validationError && (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {validationError}
                  </p>
                )}
                <div className="flex justify-end">
                  <VFButton
                    type="submit"
                    size="sm"
                    className="rounded-[4px] font-bold"
                    isLoading={send.isPending}
                    leftIcon={<Send className="h-3.5 w-3.5" />}
                  >
                    {t('Send', 'भेजें')}
                  </VFButton>
                </div>
              </form>
            </div>
          ) : (
            <div className="flex flex-1 min-h-0 items-center justify-center">
              <p className="text-xs text-muted-foreground">
                {t(
                  'Select a conversation to read messages.',
                  'संदेश पढ़ने के लिए बातचीत चुनें।',
                )}
              </p>
            </div>
          )}
        </VFCard>
      </div>

      {/* New Message Drawer */}
      {!admin && (
        <VFDrawer
          isOpen={composeOpen}
          onClose={() => {
            onComposeOpenChange(false);
            setValidationError(null);
          }}
          title={t('New Private Message', 'नया निजी संदेश')}
          className="max-w-lg"
          bodyClassName="p-5 bg-slate-50/40"
          footerActions={
            <div className="flex justify-end gap-2 w-full">
              <VFButton
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                onClick={() => {
                  onComposeOpenChange(false);
                  setValidationError(null);
                }}
              >
                {t('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                type="submit"
                form="messages-new-thread-form"
                size="sm"
                className="rounded-[4px] font-bold"
                isLoading={send.isPending}
                leftIcon={<Send className="h-3.5 w-3.5" />}
              >
                {t('Send Message', 'संदेश भेजें')}
              </VFButton>
            </div>
          }
        >
          <form id="messages-new-thread-form" noValidate className="space-y-3" onSubmit={handleStartThread}>
            <VFInput
              label={t('Subject *', 'विषय *')}
              name="subject"
              maxLength={160}
              required
              value={newSubject}
              onChange={(e) => {
                setNewSubject(e.target.value);
                setValidationError(null);
              }}
            />
            <VFTextarea
              label={t('Message *', 'संदेश *')}
              name="body"
              maxLength={3000}
              rows={6}
              required
              value={newBody}
              onChange={(e) => {
                setNewBody(e.target.value);
                setValidationError(null);
              }}
            />
            {validationError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {validationError}
              </p>
            )}
          </form>
        </VFDrawer>
      )}
    </div>
  );
}
