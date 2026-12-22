import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCardContent,
  VFCardHeader,
  VFCardTitle,
  VFCheckbox,
  VFConfirmDialog,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageHeader,
  VFSearchBar,
  VFStatCard,
  VFTabs,
} from '@vidyafloww/ui';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';

interface TaskItem {
  id: string;
  title: string;
  due_date: string;
  done: boolean;
}

type FilterTab = 'all' | 'pending' | 'overdue' | 'completed';

const TASKS_URL = '/api/v1/operations/tasks/';
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDueDate(isoDate: string, lang: 'en' | 'hi'): string {
  if (!ISO_DATE_RE.test(isoDate)) return isoDate;
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function Tasks() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const scope = [membership?.school_id, membership?.id, branch].join('/');

  if (!membership?.school_id) return null;
  return <TasksWorkspace key={scope} scope={scope} />;
}

function TasksWorkspace({ scope }: { scope: string }) {
  const { lang } = useTranslation();
  const tr = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const queryClient = useQueryClient();
  const queryKey = ['operations-tasks', scope];

  const todayIso = getTodayIso();

  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(todayIso);
  const [formError, setFormError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [deleteTarget, setDeleteTarget] = useState<TaskItem | null>(null);

  const tasksQuery = useQuery({
    queryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<{ results: TaskItem[] }>(TASKS_URL, { signal });
      return res.data.results ?? [];
    },
  });

  const createMutation = useMutation({
    mutationFn: async (payload: { title: string; due_date: string }) => {
      await apiClient.post(TASKS_URL, payload);
    },
    onSuccess: () => {
      setTitle('');
      setDueDate(getTodayIso());
      setFormError(null);
      toast.success(tr('Task added', 'कार्य जोड़ा गया'));
    },
    onError: () => {
      toast.error(tr('Failed to add task', 'कार्य जोड़ने में विफल'));
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, done }: { id: string; done: boolean }) => {
      await apiClient.patch(`${TASKS_URL}${id}/`, { done });
    },
    onError: () => {
      toast.error(tr('Failed to update task', 'कार्य अपडेट करने में विफल'));
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`${TASKS_URL}${id}/`);
    },
    onSuccess: () => {
      setDeleteTarget(null);
      toast.success(tr('Task deleted', 'कार्य हटाया गया'));
    },
    onError: () => {
      toast.error(tr('Failed to delete task', 'कार्य हटाने में विफल'));
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  const tasks = tasksQuery.data ?? [];

  const stats = useMemo(() => {
    let pending = 0;
    let overdue = 0;
    let completed = 0;
    for (const item of tasks) {
      if (item.done) {
        completed += 1;
      } else {
        pending += 1;
        if (item.due_date < todayIso) {
          overdue += 1;
        }
      }
    }
    return { total: tasks.length, pending, overdue, completed };
  }, [tasks, todayIso]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((item) => {
        if (activeTab === 'pending' && item.done) return false;
        if (activeTab === 'overdue' && (item.done || item.due_date >= todayIso)) return false;
        if (activeTab === 'completed' && !item.done) return false;
        if (q && !item.title.toLowerCase().includes(q) && !item.due_date.includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return a.due_date.localeCompare(b.due_date);
      });
  }, [tasks, activeTab, search, todayIso]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError(tr('Task title is required.', 'कार्य का शीर्षक आवश्यक है।'));
      return;
    }
    if (!ISO_DATE_RE.test(dueDate)) {
      setFormError(tr('A valid ISO due date (YYYY-MM-DD) is required.', 'मान्य तिथि (YYYY-MM-DD) आवश्यक है।'));
      return;
    }
    setFormError(null);
    createMutation.mutate({ title: cleanTitle, due_date: dueDate });
  };

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageHeader
        className="shrink-0 pb-1"
        title={tr('My Tasks & Reminders', 'मेरे कार्य और रिमाइंडर')}
        description={tr(
          'Personal staff task list, due-date reminders, and overdue tracking for the active branch.',
          'सक्रिय शाखा के लिए व्यक्तिगत स्टाफ़ कार्य सूची, नियत तिथि रिमाइंडर और लंबित ट्रैकिंग।',
        )}
        actions={
          <VFButton
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            disabled={tasksQuery.isFetching}
            onClick={() => void tasksQuery.refetch()}
          >
            {tr('Refresh', 'रीफ़्रेश')}
          </VFButton>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 shrink-0">
        <VFStatCard
          title={tr('Pending Tasks', 'लंबित कार्य')}
          value={stats.pending}
          accentColor="blue"
          icon={<ClipboardList className="h-4 w-4" />}
        />
        <VFStatCard
          title={tr('Overdue', 'समय समाप्त')}
          value={stats.overdue}
          accentColor={stats.overdue > 0 ? 'rose' : 'none'}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <VFStatCard
          title={tr('Completed', 'पूर्ण कार्य')}
          value={stats.completed}
          accentColor="emerald"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
      </div>

      <VFCard className="shrink-0">
        <VFCardHeader>
          <VFCardTitle>{tr('Add Task or Reminder', 'नया कार्य या रिमाइंडर जोड़ें')}</VFCardTitle>
        </VFCardHeader>
        <VFCardContent>
          <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_200px_auto] md:items-end">
            <VFInput
              label={tr('Task Title', 'कार्य शीर्षक')}
              placeholder={tr('e.g., Submit monthly attendance register', 'जैसे, मासिक उपस्थिति रजिस्टर जमा करें')}
              value={title}
              maxLength={200}
              required
              disabled={createMutation.isPending}
              onChange={(e) => {
                setTitle(e.target.value);
                if (formError) setFormError(null);
              }}
            />
            <VFInput
              type="date"
              label={tr('Due Date', 'नियत तिथि')}
              value={dueDate}
              required
              disabled={createMutation.isPending}
              onChange={(e) => {
                setDueDate(e.target.value);
                if (formError) setFormError(null);
              }}
            />
            <VFButton
              type="submit"
              isLoading={createMutation.isPending}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              {tr('Add Task', 'कार्य जोड़ें')}
            </VFButton>
          </form>
          {formError && (
            <p role="alert" className="mt-2 text-xs text-destructive">
              {formError}
            </p>
          )}
        </VFCardContent>
      </VFCard>

      <VFCard className="flex-1 min-h-0 flex flex-col">
        <VFCardContent className="space-y-3 pt-4 flex-1 min-h-0 flex flex-col overflow-hidden">
          <VFTabs
            activeTabId={activeTab}
            onTabChange={(id) => setActiveTab(id as FilterTab)}
            variant="pills"
            items={[
              { id: 'all', label: tr('All', 'सभी'), badge: stats.total, content: null },
              { id: 'pending', label: tr('Pending', 'लंबित'), badge: stats.pending, content: null },
              { id: 'overdue', label: tr('Overdue', 'समय समाप्त'), badge: stats.overdue, content: null },
              { id: 'completed', label: tr('Completed', 'पूर्ण'), badge: stats.completed, content: null },
            ]}
            rightActions={
              <VFSearchBar
                value={search}
                onSearch={setSearch}
                placeholder={tr('Search tasks…', 'कार्य खोजें…')}
                showShortcut={false}
              />
            }
          />

          {tasksQuery.isError ? (
            <div role="alert" className="rounded-[4px] border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              {tr('Unable to load tasks. Please try refreshing.', 'कार्य लोड करने में असमर्थ। कृपया पुनः प्रयास करें।')}
            </div>
          ) : tasksQuery.isPending ? (
            <VFLoadingTable rows={4} cols={3} />
          ) : filteredTasks.length === 0 ? (
            <VFEmptyState
              title={
                tasks.length === 0
                  ? tr('No tasks yet', 'अभी कोई कार्य नहीं है')
                  : tr('No matching tasks', 'कोई मिलता-जुलता कार्य नहीं')
              }
              description={
                tasks.length === 0
                  ? tr('Add your first personal task or reminder above.', 'ऊपर अपना पहला व्यक्तिगत कार्य या रिमाइंडर जोड़ें।')
                  : tr('Try adjusting your search or filter tab.', 'अपनी खोज या फ़िल्टर बदलने का प्रयास करें।')
              }
            />
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar divide-y divide-border rounded-[4px] border border-border">
              {filteredTasks.map((task) => {
                const isOverdue = !task.done && task.due_date < todayIso;
                const isDueToday = !task.done && task.due_date === todayIso;
                const isToggling =
                  toggleMutation.isPending && toggleMutation.variables?.id === task.id;

                return (
                  <div
                    key={task.id}
                    className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <VFCheckbox
                        label={task.title}
                        checked={task.done}
                        disabled={isToggling}
                        onChange={() =>
                          toggleMutation.mutate({ id: task.id, done: !task.done })
                        }
                        className={task.done ? 'opacity-70' : undefined}
                      />
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0 pl-6 sm:pl-0">
                      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDueDate(task.due_date, lang)}
                      </span>

                      {task.done ? (
                        <VFBadge variant="success">{tr('Done', 'पूर्ण')}</VFBadge>
                      ) : isOverdue ? (
                        <VFBadge variant="danger">{tr('Overdue', 'समय समाप्त')}</VFBadge>
                      ) : isDueToday ? (
                        <VFBadge variant="warning">{tr('Due today', 'आज देय')}</VFBadge>
                      ) : (
                        <VFBadge variant="default">{tr('Upcoming', 'आगामी')}</VFBadge>
                      )}

                      <VFButton
                        variant="ghost"
                        size="icon"
                        aria-label={tr('Delete task', 'कार्य हटाएं')}
                        onClick={() => setDeleteTarget(task)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </VFButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </VFCardContent>
      </VFCard>

      <VFConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleteMutation.isPending) setDeleteTarget(null);
        }}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        variant="danger"
        isLoading={deleteMutation.isPending}
        title={tr('Delete Task', 'कार्य हटाएं')}
        description={
          deleteTarget
            ? tr(
                `Are you sure you want to delete "${deleteTarget.title}"?`,
                `क्या आप वाकई "${deleteTarget.title}" को हटाना चाहते हैं?`,
              )
            : ''
        }
        confirmLabel={tr('Delete', 'हटाएं')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
      />
    </VFPageContainer>
  );
}
