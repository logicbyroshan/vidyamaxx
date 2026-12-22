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
  VFSearchBar,
  VFSelect,
  cn,
} from '@vidyafloww/ui';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';

type TaskStatus = 'todo' | 'in_progress' | 'done';

interface TaskItem {
  id: string;
  title: string;
  due_date: string;
  status?: TaskStatus;
  done: boolean;
}

const TASKS_URL = '/api/v1/operations/tasks/';
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTaskStatus(task: TaskItem): TaskStatus {
  if (task.status === 'todo' || task.status === 'in_progress' || task.status === 'done') {
    return task.status;
  }
  return task.done ? 'done' : 'todo';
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
  return <TasksKanban key={scope} scope={scope} />;
}

function TasksKanban({ scope }: { scope: string }) {
  const { lang } = useTranslation();
  const tr = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const queryClient = useQueryClient();
  const queryKey = ['operations-tasks', scope];
  const todayIso = getTodayIso();

  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(todayIso);
  const [initialStatus, setInitialStatus] = useState<TaskStatus>('todo');
  const [formError, setFormError] = useState<string | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<TaskItem | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetCol, setDropTargetCol] = useState<'overdue' | TaskStatus | null>(null);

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
    mutationFn: async (payload: { title: string; due_date: string; status: TaskStatus }) => {
      await apiClient.post(TASKS_URL, {
        ...payload,
        done: payload.status === 'done',
      });
    },
    onSuccess: () => {
      setTitle('');
      setDueDate(getTodayIso());
      setInitialStatus('todo');
      setFormError(null);
      setIsAddOpen(false);
      toast.success(tr('Task added', 'कार्य जोड़ा गया'));
    },
    onError: () => {
      toast.error(tr('Failed to add task', 'कार्य जोड़ने में विफल'));
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: TaskStatus }) => {
      await apiClient.patch(`${TASKS_URL}${id}/`, {
        status,
        done: status === 'done',
      });
    },
    onSuccess: (_data, vars) => {
      const labels: Record<TaskStatus, string> = {
        todo: tr('Moved to To Do', 'करने हेतु में भेजा गया'),
        in_progress: tr('Moved to In Progress', 'प्रगति पर में भेजा गया'),
        done: tr('Moved to Completed', 'पूर्ण में भेजा गया'),
      };
      toast.success(labels[vars.status]);
    },
    onError: () => {
      toast.error(tr('Failed to update task status', 'कार्य स्थिति अपडेट करने में विफल'));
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

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter(
      (task) => task.title.toLowerCase().includes(q) || task.due_date.includes(q)
    );
  }, [tasks, search]);

  const columns = useMemo(
    () => [
      {
        id: 'overdue' as const,
        dropStatus: null as TaskStatus | null,
        title: tr('Overdue', 'विलंबित'),
        icon: <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />,
        headerCls: 'bg-rose-50 border-rose-200 text-rose-800',
        badgeCls: 'bg-rose-100 text-rose-700 border-rose-200',
        items: filteredTasks
          .filter((t) => getTaskStatus(t) !== 'done' && t.due_date < todayIso)
          .sort((a, b) => a.due_date.localeCompare(b.due_date)),
      },
      {
        id: 'todo' as const,
        dropStatus: 'todo' as TaskStatus,
        title: tr('To Do', 'करने हेतु'),
        icon: <ClipboardList className="h-4 w-4 text-slate-600 shrink-0" />,
        headerCls: 'bg-slate-100 border-slate-200 text-slate-800',
        badgeCls: 'bg-white text-slate-700 border-slate-300',
        items: filteredTasks
          .filter((t) => getTaskStatus(t) === 'todo' && t.due_date >= todayIso)
          .sort((a, b) => a.due_date.localeCompare(b.due_date)),
      },
      {
        id: 'in_progress' as const,
        dropStatus: 'in_progress' as TaskStatus,
        title: tr('In Progress', 'प्रगति पर'),
        icon: <Clock className="h-4 w-4 text-orange-600 shrink-0" />,
        headerCls: 'bg-orange-50 border-orange-200 text-orange-800',
        badgeCls: 'bg-orange-100 text-orange-700 border-orange-200',
        items: filteredTasks
          .filter((t) => getTaskStatus(t) === 'in_progress' && t.due_date >= todayIso)
          .sort((a, b) => a.due_date.localeCompare(b.due_date)),
      },
      {
        id: 'done' as const,
        dropStatus: 'done' as TaskStatus,
        title: tr('Completed', 'पूर्ण'),
        icon: <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />,
        headerCls: 'bg-emerald-50 border-emerald-200 text-emerald-800',
        badgeCls: 'bg-emerald-100 text-emerald-700 border-emerald-200',
        items: filteredTasks
          .filter((t) => getTaskStatus(t) === 'done')
          .sort((a, b) => b.due_date.localeCompare(a.due_date)),
      },
    ],
    [filteredTasks, todayIso, lang]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = title.trim();
    if (!cleaned) {
      setFormError(tr('Task title is required.', 'कार्य शीर्षक आवश्यक है।'));
      return;
    }
    if (!ISO_DATE_RE.test(dueDate)) {
      setFormError(tr('Choose a valid due date.', 'सही नियत तिथि चुनें।'));
      return;
    }
    createMutation.mutate({ title: cleaned, due_date: dueDate, status: initialStatus });
  };

  const handleDropOnColumn = (targetStatus: TaskStatus | null) => {
    setDropTargetCol(null);
    if (!draggingId || !targetStatus) {
      setDraggingId(null);
      return;
    }
    const task = tasks.find((t) => t.id === draggingId);
    setDraggingId(null);
    if (!task) return;
    if (getTaskStatus(task) !== targetStatus) {
      statusMutation.mutate({ id: task.id, status: targetStatus });
    }
  };

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Unified Compact Toolbar */}
      <VFPageToolbar>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-[4px] bg-orange-50 border border-orange-200 flex items-center justify-center shrink-0">
            <ClipboardList className="h-4 w-4 text-primary" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-black text-foreground leading-none truncate">
              {tr('My tasks', 'मेरे कार्य')}
            </h1>
            <p className="text-[11px] text-muted-foreground truncate mt-0.5">
              {tr(
                'Move tasks across To Do, In Progress, and Completed.',
                'कार्य को करने हेतु, प्रगति पर और पूर्ण के बीच स्थानांतरित करें।'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <VFSearchBar
            size="sm"
            className="w-52"
            value={search}
            onSearch={setSearch}
            placeholder={tr('Search tasks…', 'कार्य खोजें…')}
            showShortcut={false}
          />
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            disabled={tasksQuery.isFetching}
            onClick={() => void tasksQuery.refetch()}
          >
            {tr('Refresh', 'रीफ़्रेश')}
          </VFButton>
          <VFButton
            size="sm"
            className="h-8 rounded-[4px] font-bold"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => {
              setFormError(null);
              setInitialStatus('todo');
              setIsAddOpen(true);
            }}
          >
            {tr('Add Task', 'नया कार्य')}
          </VFButton>
        </div>
      </VFPageToolbar>

      {/* 4-Column Kanban Board: Overdue | To Do | In Progress | Completed */}
      {tasksQuery.isError ? (
        <div
          role="alert"
          className="rounded-[4px] border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {tr('Unable to load tasks. Please try refreshing.', 'कार्य लोड करने में असमर्थ। कृपया पुनः प्रयास करें।')}
        </div>
      ) : tasksQuery.isPending ? (
        <VFCard className="p-4 flex-1 min-h-0">
          <VFLoadingTable rows={5} cols={4} />
        </VFCard>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3 overflow-hidden">
          {columns.map((col) => {
            const isDropActive = dropTargetCol === col.id && col.dropStatus !== null;
            return (
              <div
                key={col.id}
                onDragOver={(e) => {
                  if (!col.dropStatus) return;
                  e.preventDefault();
                  setDropTargetCol(col.id);
                }}
                onDragLeave={() => {
                  if (dropTargetCol === col.id) setDropTargetCol(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOnColumn(col.dropStatus);
                }}
                className={cn(
                  'flex flex-col min-h-0 h-full rounded-[4px] border bg-slate-50/80 transition-colors overflow-hidden',
                  isDropActive ? 'border-primary ring-2 ring-primary/15' : 'border-border'
                )}
              >
                {/* Column Header */}
                <div
                  className={cn(
                    'flex items-center justify-between px-3 py-2 border-b shrink-0',
                    col.headerCls
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {col.icon}
                    <span className="text-xs font-black uppercase tracking-wide truncate">
                      {col.title}
                    </span>
                  </div>
                  <span
                    className={cn(
                      'px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-[3px] border',
                      col.badgeCls
                    )}
                  >
                    {col.items.length}
                  </span>
                </div>

                {/* Scrollable Cards Stack */}
                <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-2 space-y-2">
                  {col.items.length === 0 ? (
                    <VFEmptyState
                      compact
                      className="h-full min-h-[140px]"
                      icon={col.icon}
                      title={
                        col.id === 'overdue'
                          ? tr('No overdue tasks', 'कोई विलंबित कार्य नहीं')
                          : col.id === 'todo'
                          ? tr('No tasks in To Do', 'करने हेतु कोई कार्य नहीं')
                          : col.id === 'in_progress'
                          ? tr('Nothing in progress', 'कोई कार्य प्रगति पर नहीं')
                          : tr('Nothing completed yet', 'अभी कुछ पूर्ण नहीं')
                      }
                      description={
                        col.id === 'overdue'
                          ? tr('All due dates are on track.', 'सभी नियत तिथियाँ समय पर हैं।')
                          : col.id === 'todo'
                          ? tr('Add a task or drag one back here.', 'नया कार्य जोड़ें या यहाँ ड्रैग करें।')
                          : col.id === 'in_progress'
                          ? tr('Drag a card here or click Start.', 'कार्ड यहाँ ड्रैग करें या शुरू करें दबाएं।')
                          : tr('Completed tasks will appear here.', 'पूर्ण कार्य यहाँ दिखेंगे।')
                      }
                    />
                  ) : (
                    col.items.map((task) => {
                      const status = getTaskStatus(task);
                      const isOverdue = status !== 'done' && task.due_date < todayIso;
                      const isDueToday = status !== 'done' && task.due_date === todayIso;
                      const isUpdating =
                        statusMutation.isPending && statusMutation.variables?.id === task.id;
                      return (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={() => setDraggingId(task.id)}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDropTargetCol(null);
                          }}
                          className={cn(
                            'rounded-[4px] border bg-white p-3 shadow-xs space-y-2.5 cursor-grab active:cursor-grabbing hover:border-slate-300 transition-colors',
                            isOverdue ? 'border-rose-300' : 'border-border',
                            draggingId === task.id && 'opacity-50'
                          )}
                        >
                          <p
                            className={cn(
                              'text-xs font-bold leading-snug break-words',
                              status === 'done'
                                ? 'line-through text-muted-foreground'
                                : 'text-foreground'
                            )}
                          >
                            {task.title}
                          </p>

                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground">
                              <Calendar className="h-3 w-3 shrink-0" />
                              {formatDueDate(task.due_date, lang)}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              {isOverdue && status === 'in_progress' && (
                                <VFBadge variant="primary" className="h-5 px-1.5 rounded-[3px] text-[10px]">
                                  {tr('In Progress', 'प्रगति पर')}
                                </VFBadge>
                              )}
                              {isOverdue ? (
                                <VFBadge variant="danger" className="h-5 px-1.5 rounded-[3px] text-[10px]">
                                  <AlertTriangle className="h-2.5 w-2.5 mr-1" />
                                  {tr('Overdue', 'विलंबित')}
                                </VFBadge>
                              ) : isDueToday ? (
                                <VFBadge variant="warning" className="h-5 px-1.5 rounded-[3px] text-[10px]">
                                  {tr('Today', 'आज')}
                                </VFBadge>
                              ) : null}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-border/70">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {status === 'todo' && (
                                <VFButton
                                  size="sm"
                                  variant="outline"
                                  disabled={isUpdating}
                                  className="h-7 px-2 text-[11px] rounded-[3px] font-bold"
                                  rightIcon={<ArrowRight className="h-3 w-3" />}
                                  onClick={() =>
                                    statusMutation.mutate({ id: task.id, status: 'in_progress' })
                                  }
                                >
                                  {tr('Start', 'शुरू')}
                                </VFButton>
                              )}
                              {status === 'in_progress' && (
                                <>
                                  <VFButton
                                    size="sm"
                                    variant="outline"
                                    disabled={isUpdating}
                                    className="h-7 px-2 text-[11px] rounded-[3px]"
                                    leftIcon={<ArrowLeft className="h-3 w-3" />}
                                    onClick={() =>
                                      statusMutation.mutate({ id: task.id, status: 'todo' })
                                    }
                                  >
                                    {tr('To Do', 'वापस')}
                                  </VFButton>
                                  <VFButton
                                    size="sm"
                                    variant="secondary"
                                    disabled={isUpdating}
                                    className="h-7 px-2 text-[11px] rounded-[3px] font-bold"
                                    leftIcon={<CheckCircle2 className="h-3 w-3" />}
                                    onClick={() =>
                                      statusMutation.mutate({ id: task.id, status: 'done' })
                                    }
                                  >
                                    {tr('Done', 'पूर्ण')}
                                  </VFButton>
                                </>
                              )}
                              {status === 'done' && (
                                <VFButton
                                  size="sm"
                                  variant="outline"
                                  disabled={isUpdating}
                                  className="h-7 px-2 text-[11px] rounded-[3px] font-bold"
                                  leftIcon={<RotateCcw className="h-3 w-3" />}
                                  onClick={() =>
                                    statusMutation.mutate({ id: task.id, status: 'todo' })
                                  }
                                >
                                  {tr('Reopen', 'पुनः खोलें')}
                                </VFButton>
                              )}
                            </div>

                            <VFButton
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 rounded-[3px] hover:bg-rose-50 shrink-0"
                              aria-label={tr('Delete task', 'कार्य हटाएं')}
                              onClick={() => setDeleteTarget(task)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                            </VFButton>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Task Drawer */}
      <VFDrawer
        isOpen={isAddOpen}
        onClose={() => {
          if (!createMutation.isPending) setIsAddOpen(false);
        }}
        title={tr('Add New Task', 'नया कार्य जोड़ें')}
        className="max-w-md"
        bodyClassName="p-4 sm:p-5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              onClick={() => setIsAddOpen(false)}
            >
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              className="rounded-[4px] font-bold"
              isLoading={createMutation.isPending}
              onClick={handleCreate}
            >
              {tr('Save Task', 'कार्य सेव करें')}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleCreate} className="space-y-3">
          <VFInput
            label={tr('Task Title', 'कार्य शीर्षक')}
            placeholder={tr('e.g., Grade Class 10-A worksheets', 'जैसे, कक्षा 10-A के वर्कशीट जांचें')}
            value={title}
            maxLength={200}
            required
            disabled={createMutation.isPending}
            onChange={(e) => {
              setTitle(e.target.value);
              if (formError) setFormError(null);
            }}
          />
          <VFDatePicker
            label={tr('Due Date', 'नियत तिथि')}
            value={dueDate}
            required
            disabled={createMutation.isPending}
            onChange={(e) => {
              setDueDate(e.target.value);
              if (formError) setFormError(null);
            }}
          />
          <VFSelect
            label={tr('Status', 'स्थिति')}
            value={initialStatus}
            disabled={createMutation.isPending}
            onChange={(e) => setInitialStatus(String(e.target.value) as TaskStatus)}
            options={[
              { label: tr('To Do', 'करने हेतु'), value: 'todo' },
              { label: tr('In Progress', 'प्रगति पर'), value: 'in_progress' },
            ]}
          />
          {formError && (
            <p role="alert" className="text-xs text-destructive font-medium">
              {formError}
            </p>
          )}
        </form>
      </VFDrawer>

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
                `क्या आप वाकई "${deleteTarget.title}" को हटाना चाहते हैं?`
              )
            : ''
        }
        confirmLabel={tr('Delete', 'हटाएं')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
      />
    </VFPageContainer>
  );
}
