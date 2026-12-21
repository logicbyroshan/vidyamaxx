import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Mail, Plus, RefreshCw, Send } from 'lucide-react';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFInput,
  VFLoadingSkeleton,
  VFPageContainer,
  VFTabs,
  VFTextarea,
} from '@vidyafloww/ui';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { NotificationConsentPanel } from './communication/NotificationConsentPanel';
import { formatCommunicationApiError } from './communication/types';

type Thread = { id: string; subject: string; family_name: string; updated_at: string };
type Message = { id: string; from_family: boolean; body: string; created_at: string };

const BASE_PATH = '/api/v1/messages/';
const INBOX_ALLOWED_ROLES = new Set(['PARENT', 'STUDENT', 'SCHOOL_ADMIN']);

export default function Messages() {
  const member = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const scope = [member?.id, member?.school_id, branch, member?.user_type].join('/');

  if (!member?.school_id) return null;

  return (
    <MessagesWorkspace
      key={scope}
      scope={scope}
      userType={member.user_type}
    />
  );
}

function MessagesWorkspace({ scope, userType }: { scope: string; userType: string }) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const canUseInbox = INBOX_ALLOWED_ROLES.has(userType);
  const isAdmin = userType === 'SCHOOL_ADMIN';
  const [activeTab, setActiveTab] = useState<string>(canUseInbox ? 'inbox' : 'preferences');

  return (
    <VFPageContainer className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">
            {t('Messages & Notification Preferences', 'संदेश और सूचना प्राथमिकताएँ')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isAdmin
              ? t(
                  'Private conversations with families and your personal channel consent settings.',
                  'परिवारों के साथ निजी बातचीत और आपकी व्यक्तिगत सूचना सहमति सेटिंग्स।',
                )
              : t(
                  'Private messages with your school and explicit notification channel consent controls.',
                  'अपने स्कूल के साथ निजी संदेश और स्पष्ट सूचना माध्यम सहमति नियंत्रण।',
                )}
          </p>
        </div>
      </div>

      <VFTabs
        variant="underline"
        activeTabId={activeTab}
        onTabChange={setActiveTab}
        items={[
          {
            id: 'inbox',
            label: t('Inbox', 'इनबॉक्स'),
            icon: <Mail className="h-4 w-4" />,
            content: canUseInbox ? (
              <Inbox scope={scope} admin={isAdmin} />
            ) : (
              <VFCard title={t('Family-School Private Inbox', 'परिवार-स्कूल निजी इनबॉक्स')}>
                <p className="text-sm text-muted-foreground">
                  {t(
                    'Private family-school threads are restricted to Parents, Students, and School Admins. Use the Notification Preferences tab to manage your personal channel opt-in settings.',
                    'निजी परिवार-स्कूल बातचीत केवल अभिभावकों, विद्यार्थियों और स्कूल प्रशासकों के लिए सीमित है। अपनी व्यक्तिगत सूचना सहमति सेटिंग्स प्रबंधित करने के लिए सूचना प्राथमिकताएँ टैब का उपयोग करें।',
                  )}
                </p>
              </VFCard>
            ),
          },
          {
            id: 'preferences',
            label: t('Notification Preferences', 'सूचना प्राथमिकताएँ'),
            icon: <Bell className="h-4 w-4" />,
            content: <NotificationConsentPanel scope={scope} />,
          },
        ]}
      />
    </VFPageContainer>
  );
}

function Inbox({ scope, admin }: { scope: string; admin: boolean }) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const cache = useQueryClient();

  const [selected, setSelected] = useState('');
  const [starting, setStarting] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newBody, setNewBody] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [sentNotice, setSentNotice] = useState<string | null>(null);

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
    enabled: !!active && !starting,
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
        setSentNotice(t('New conversation started.', 'नई बातचीत शुरू हो गई है।'));
      } else {
        setReplyBody('');
        setSentNotice(t('Reply sent.', 'जवाब भेज दिया गया है।'));
      }
      setStarting(false);
      setSelected(result.id);
      await cache.invalidateQueries({ queryKey: threadsKey });
      await cache.invalidateQueries({ queryKey: [...threadsKey, result.id] });
    },
  });

  function handleStartThread(event: FormEvent) {
    event.preventDefault();
    setSentNotice(null);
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
    setSentNotice(null);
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <VFBadge variant="outline">
            {t('Conversations', 'बातचीत')}: {threads.data?.length ?? 0}
          </VFBadge>
        </div>
        <div className="flex items-center gap-2">
          <VFButton
            variant="outline"
            size="sm"
            onClick={() => threads.refetch()}
            isLoading={threads.isFetching}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            {t('Refresh', 'रीफ़्रेश')}
          </VFButton>
          {!admin && (
            <VFButton
              variant="primary"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setSelected('');
                setStarting(true);
                setValidationError(null);
                setSentNotice(null);
                send.reset();
              }}
            >
              {t('New message', 'नया संदेश')}
            </VFButton>
          )}
        </div>
      </div>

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

      {sentNotice && (
        <p
          role="status"
          className="rounded-[4px] border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-800"
        >
          {sentNotice}
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[290px_minmax(0,1fr)]">
        <VFCard
          title={t('Conversations', 'बातचीत')}
          bodyClassName="p-0"
        >
          <div className="divide-y divide-border" role="list" aria-label={t('Conversation list', 'बातचीत सूची')}>
            {threads.isPending && (
              <div className="space-y-3 p-4">
                <VFLoadingSkeleton className="h-12 w-full" />
                <VFLoadingSkeleton className="h-12 w-full" />
                <VFLoadingSkeleton className="h-12 w-full" />
              </div>
            )}
            {!threads.isPending && !threads.data?.length && (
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
                          label: t('New message', 'नया संदेश'),
                          onClick: () => {
                            setSelected('');
                            setStarting(true);
                            setValidationError(null);
                            send.reset();
                          },
                        }
                      : undefined
                  }
                />
              </div>
            )}
            {threads.data?.map((thread) => {
              const isSelected = thread.id === selected && !starting;
              return (
                <button
                  type="button"
                  key={thread.id}
                  role="listitem"
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => {
                    setSelected(thread.id);
                    setStarting(false);
                    setValidationError(null);
                    setSentNotice(null);
                    send.reset();
                  }}
                  className={`block w-full border-l-2 p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/30 hover:bg-muted/60 ${
                    isSelected
                      ? 'border-l-primary bg-muted/70'
                      : 'border-l-transparent'
                  }`}
                >
                  <strong className="block break-words text-sm font-semibold text-foreground">
                    {thread.subject}
                  </strong>
                  {admin && (
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {thread.family_name}
                    </span>
                  )}
                  <time
                    className="mt-1 block text-xs text-muted-foreground"
                    dateTime={thread.updated_at}
                  >
                    {new Date(thread.updated_at).toLocaleDateString(
                      lang === 'hi' ? 'hi-IN' : 'en-IN',
                    )}
                  </time>
                </button>
              );
            })}
          </div>
        </VFCard>

        <VFCard className="min-h-80">
          {starting ? (
            <form noValidate className="space-y-3" onSubmit={handleStartThread}>
              <div className="flex items-center justify-between border-b border-border pb-2">
                <h2 className="text-base font-bold text-foreground">
                  {t('Start a private message', 'निजी संदेश शुरू करें')}
                </h2>
                <VFButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setStarting(false);
                    setValidationError(null);
                  }}
                >
                  {t('Cancel', 'रद्द करें')}
                </VFButton>
              </div>
              <VFInput
                label={t('Subject', 'विषय')}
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
                label={t('Message', 'संदेश')}
                name="body"
                maxLength={3000}
                rows={5}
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
              <div className="flex items-center justify-end gap-2">
                <VFButton
                  type="submit"
                  isLoading={send.isPending}
                  leftIcon={<Send className="h-3.5 w-3.5" />}
                >
                  {t('Send message', 'संदेश भेजें')}
                </VFButton>
              </div>
            </form>
          ) : active ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                <div>
                  <h2 className="text-base font-bold text-foreground">{active.subject}</h2>
                  {admin && (
                    <p className="text-xs text-muted-foreground">{active.family_name}</p>
                  )}
                </div>
                <VFBadge variant="outline">
                  {t('Private Thread', 'निजी बातचीत')}
                </VFBadge>
              </div>

              <div
                className="max-h-[28rem] space-y-3 overflow-y-auto pr-1"
                aria-live="polite"
              >
                {conversation.isPending && (
                  <div className="space-y-2.5">
                    <VFLoadingSkeleton className="h-16 w-3/4" />
                    <VFLoadingSkeleton className="h-16 w-2/3" />
                  </div>
                )}
                {conversation.data?.map((message) => (
                  <article
                    key={message.id}
                    className={`max-w-[85%] rounded-[4px] border border-border p-3 ${
                      message.from_family ? 'bg-muted/40' : 'ml-auto bg-card'
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <VFBadge variant={message.from_family ? 'info' : 'primary'}>
                        {message.from_family
                          ? t('Family', 'परिवार')
                          : t('School', 'स्कूल')}
                      </VFBadge>
                      <time
                        className="text-xs text-muted-foreground"
                        dateTime={message.created_at}
                      >
                        {new Date(message.created_at).toLocaleString(
                          lang === 'hi' ? 'hi-IN' : 'en-IN',
                        )}
                      </time>
                    </div>
                    <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                      {message.body}
                    </p>
                  </article>
                ))}
              </div>

              <form
                noValidate
                className="space-y-2 border-t border-border pt-3"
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
                    isLoading={send.isPending}
                    leftIcon={<Send className="h-3.5 w-3.5" />}
                  >
                    {t('Send', 'भेजें')}
                  </VFButton>
                </div>
              </form>
            </div>
          ) : (
            <div className="flex min-h-64 items-center justify-center">
              <p className="text-sm text-muted-foreground">
                {t(
                  'Select a conversation to read messages.',
                  'संदेश पढ़ने के लिए बातचीत चुनें।',
                )}
              </p>
            </div>
          )}
        </VFCard>
      </div>
    </div>
  );
}
