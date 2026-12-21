import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFButton, VFCard, VFPageContainer } from '@vidyafloww/ui';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';

type Thread = { id: string; subject: string; family_name: string; updated_at: string };
type Message = { id: string; from_family: boolean; body: string; created_at: string };
const base = '/api/v1/messages/';
const field = 'w-full rounded-[4px] border border-border bg-background px-3 py-2 text-sm';

export default function Messages() {
  const member = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const scope = [member?.id, member?.school_id, branch, member?.user_type].join('/');
  return member?.school_id ? (
    <Inbox key={scope} scope={scope} admin={member.user_type === 'SCHOOL_ADMIN'} />
  ) : null;
}

function Inbox({ scope, admin }: { scope: string; admin: boolean }) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const cache = useQueryClient();
  const [selected, setSelected] = useState('');
  const [starting, setStarting] = useState(false);
  const threadsKey = ['family-message-inbox', scope];
  const threads = useQuery({
    queryKey: threadsKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Thread[] }>(base, { signal })).data.results,
  });
  const active = threads.data?.find((thread) => thread.id === selected);
  const conversation = useQuery({
    queryKey: [...threadsKey, selected],
    enabled: !!active && !starting,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Message[] }>(base + selected + '/', { signal })).data.results,
  });
  const send = useMutation({
    mutationFn: async ({ path, body }: { path: string; body: object }) =>
      (await apiClient.post<{ id: string }>(base + path, body)).data,
    onSuccess: async (result) => {
      setStarting(false);
      setSelected(result.id);
      await cache.invalidateQueries({ queryKey: threadsKey });
      await cache.invalidateQueries({ queryKey: [...threadsKey, result.id] });
    },
  });

  return (
    <VFPageContainer className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">{t('Messages', 'संदेश')}</h1>
          <p className="text-sm text-muted-foreground">
            {admin
              ? t('Private conversations with families', 'परिवारों के साथ निजी बातचीत')
              : t('Private messages with your school', 'अपने स्कूल के साथ निजी संदेश')}
          </p>
        </div>
        {!admin && (
          <VFButton
            variant="outline"
            onClick={() => {
              setSelected('');
              setStarting(true);
              send.reset();
            }}
          >
            {t('New message', 'नया संदेश')}
          </VFButton>
        )}
      </div>
      {(threads.isError || conversation.isError || send.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {t('Messages could not be loaded or sent. Refresh and try again.', 'संदेश लोड या भेजे नहीं जा सके। रीफ़्रेश करके फिर प्रयास करें।')}
        </p>
      )}
      <div className="grid grid-cols-[280px_minmax(0,1fr)] items-start gap-4">
        <VFCard className="divide-y divide-border">
          {threads.isPending && <p className="p-4 text-sm">{t('Loading messages…', 'संदेश लोड हो रहे हैं…')}</p>}
          {!threads.isPending && !threads.data?.length && (
            <p className="p-4 text-sm text-muted-foreground">{t('No conversations yet.', 'अभी कोई बातचीत नहीं है।')}</p>
          )}
          {threads.data?.map((thread) => (
            <button
              type="button"
              key={thread.id}
              aria-current={thread.id === selected ? 'true' : undefined}
              onClick={() => {
                setSelected(thread.id);
                setStarting(false);
                send.reset();
              }}
              className={`block w-full p-4 text-left hover:bg-muted ${thread.id === selected ? 'bg-muted' : ''}`}
            >
              <strong className="block break-words">{thread.subject}</strong>
              {admin && <span className="block text-xs text-muted-foreground">{thread.family_name}</span>}
              <time className="block text-xs text-muted-foreground" dateTime={thread.updated_at}>
                {new Date(thread.updated_at).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN')}
              </time>
            </button>
          ))}
        </VFCard>
        <VFCard className="min-h-80 space-y-4 p-4">
          {starting ? (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                send.mutate({ path: '', body: { subject: form.get('subject'), body: form.get('body') } });
              }}
            >
              <label className="block text-sm">
                {t('Subject', 'विषय')}
                <input className={field + ' mt-1'} name="subject" maxLength={160} required />
              </label>
              <label className="block text-sm">
                {t('Message', 'संदेश')}
                <textarea className={field + ' mt-1 min-h-32'} name="body" maxLength={3000} required />
              </label>
              <VFButton type="submit" disabled={send.isPending}>
                {t('Send message', 'संदेश भेजें')}
              </VFButton>
            </form>
          ) : active ? (
            <>
              <h2 className="font-semibold">{active.subject}</h2>
              <div className="max-h-[28rem] space-y-3 overflow-y-auto">
                {conversation.data?.map((message) => (
                  <article key={message.id} className="max-w-[85%] rounded-[4px] border border-border bg-muted/40 p-3">
                    <p className="mb-1 text-xs font-semibold text-muted-foreground">
                      {message.from_family ? t('Family', 'परिवार') : t('School', 'स्कूल')}
                    </p>
                    <p className="whitespace-pre-wrap break-words text-sm">{message.body}</p>
                    <time className="mt-2 block text-xs text-muted-foreground" dateTime={message.created_at}>
                      {new Date(message.created_at).toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN')}
                    </time>
                  </article>
                ))}
                {conversation.isPending && <p className="text-sm">{t('Loading conversation…', 'बातचीत लोड हो रही है…')}</p>}
              </div>
              <form
                className="flex items-end gap-2 border-t border-border pt-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = event.currentTarget;
                  const body = String(new FormData(form).get('body') ?? '').trim();
                  if (!body) return;
                  send.mutate({ path: selected + '/', body: { body } });
                  form.reset();
                }}
              >
                <label className="min-w-0 flex-1 text-sm">
                  {t('Reply', 'जवाब')}
                  <textarea className={field + ' mt-1 min-h-20'} name="body" maxLength={3000} required />
                </label>
                <VFButton type="submit" disabled={send.isPending}>{t('Send', 'भेजें')}</VFButton>
              </form>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t('Select a conversation to read messages.', 'संदेश पढ़ने के लिए बातचीत चुनें।')}
            </p>
          )}
        </VFCard>
      </div>
    </VFPageContainer>
  );
}
