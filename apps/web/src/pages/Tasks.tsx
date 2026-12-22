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
  cn,
} from '@vidyafloww/ui';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Plus,
  RefreshCw,
  RotateCcw,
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

type KanbanColumnId = 'overdue' | 'todo' | 'done';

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
  const [formError, setFormError] = useState<string | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<TaskItem | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetCol, setDropTargetCol] = useState<KanbanColumnId | null>(null);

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

  const toggleMutation = useMutation({
    mutationFn: async ({ id, done }: { id: string; done: boolean }) => {
      await apiClient.patch(`${TASKS_URL}${id}/`, { done });
    },
    onSuccess: (_data, vars) => {
      toast.success(
        vars.done
          ? tr('Moved to Completed', 'पूर्ण में स्थानांतरित')
          : tr('Moved back to To Do', 'करने हेतु में वापस भेजा गया')
      );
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
        id: 'overdue' as KanbanColumnId,
        title: tr('Overdue', 'समय समाप्त'),
        icon: <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />,
        headerCls: 'bg-rose-50 border-rose-200 text-rose-800',
        badgeCls: 'bg-rose-100 text-rose-700 border-rose-200',
        items: filteredTasks
          .filter((t) => !t.done && t.due_date < todayIso)
          .sort((a, b) => a.due_date.localeCompare(b.due_date)),
        acceptDone: false,
      },
      {
        id: 'todo' as KanbanColumnId,
        title: tr('To Do', 'करने हेतु'),
        icon: <ClipboardList className="h-4 w-4 text-orange-600 shrink-0" />,
        headerCls: 'bg-orange-50 border-orange-200 text-orange-800',
        badgeCls: 'bg-orange-100 text-orange-700 border-orange-200',
        items: filteredTasks
          .filter((t) => !t.done && t.due_date >= todayIso)
          .sort((a, b) => a.due_date.localeCompare(b.due_date)),
        acceptDone: false,
      },
      {
        id: 'done' as KanbanColumnId,
        title: tr('Completed', 'पूर्ण'),
        icon: <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />,
        headerCls: 'bg-emerald-50 border-emerald-200 text-emerald-800',
        badgeCls: 'bg-emerald-100 text-emerald-700 border-emerald-200',
        items: filteredTasks
          .filter((t) => t.done)
          .sort((a, b) => b.due_date.localeCompare(a.due_date)),
        acceptDone: true,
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
    createMutation.mutate({ title: cleaned, due_date: dueDate });
  };

  const handleDropOnColumn = (colId: KanbanColumnId, targetDone: boolean) => {
    setDropTargetCol(null);
    if (!draggingId) return;
    const task = tasks.find((t) => t.id === draggingId);
    setDraggingId(null);
    if (!task) return;
    if (task.done !== targetDone) {
      toggleMutation.mutate({ id: task.id, done: targetDone });
    } else if (colId === 'done' && !task.done) {
      toggleMutation.mutate({ id: task.id, done: true });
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
              {tr('Drag cards between columns or click Done / Reopen.', 'कार्ड ड्रैग करें या पूर्ण / पुनः खोलें बटन दबाएं।')}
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
              setIsAddOpen(true);
            }}
          >
            {tr('Add Task', 'नया कार्य')}
          </VFButton>
        </div>
      </VFPageToolbar>

      {/* Kanban Board (locked viewport, inner scroll per column) */}
      {tasksQuery.isError ? (
        <div
          role="alert"
          className="rounded-[4px] border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {tr('Unable to load tasks. Please try refreshing.', 'कार्य लोड करने में असमर्थ। कृपया पुनः प्रयास करें।')}
        </div>
      ) : tasksQuery.isPending ? (
        <VFCard className="p-4 flex-1 min-h-0">
          <VFLoadingTable rows={5} cols={3} />
        </VFCard>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-3 gap-2.5 sm:gap-3 overflow-hidden">
          {columns.map((col) => {
            const isDropActive = dropTargetCol === col.id;
            return (
              <div
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropTargetCol(col.id);
                }}
                onDragLeave={() => {
                  if (dropTargetCol === col.id) setDropTargetCol(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOnColumn(col.id, col.acceptDone);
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
                          ? tr('No overdue tasks', 'कोई समय-समाप्त कार्य नहीं')
                          : col.id === 'todo'
                          ? tr('No pending tasks', 'कोई लंबित कार्य नहीं')
                          : tr('Nothing completed yet', 'अभी कुछ पूर्ण नहीं')
                      }
                      description={
                        col.id === 'overdue'
                          ? tr('All due dates are on track.', 'सभी तिथियाँ समय पर हैं।')
                          : col.id === 'todo'
                          ? tr('Add a task or drag one here.', 'नया कार्य जोड़ें या यहाँ ड्रैग करें।')
                          : tr('Completed tasks will appear here.', 'पूर्ण कार्य यहाँ दिखेंगे।')
                      }
                    />
                  ) : (
                    col.items.map((task) => {
                      const isDueToday = !task.done && task.due_date === todayIso;
                      const isToggling =
                        toggleMutation.isPending && toggleMutation.variables?.id === task.id;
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
                            'rounded-[4px] border border-border bg-white p-3 shadow-xs space-y-2.5 cursor-grab active:cursor-grabbing hover:border-slate-300 transition-colors',
                            draggingId === task.id && 'opacity-50'
                          )}
                        >
                          <p
                            className={cn(
                              'text-xs font-bold leading-snug break-words',
                              task.done ? 'line-through text-muted-foreground' : 'text-foreground'
                            )}
                          >
                            {task.title}
                          </p>

                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground">
                              <Calendar className="h-3 w-3 shrink-0" />
                              {formatDueDate(task.due_date, lang)}
                            </span>
                            {isDueToday && (
                              <VFBadge variant="warning" className="rounded-[3px] text-[10px]">
                                {tr('Today', 'आज')}
                              </VFBadge>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-border/70">
                            <VFButton
                              size="sm"
                              variant={task.done ? 'outline' : 'secondary'}
                              disabled={isToggling}
                              className="h-7 px-2 text-[11px] rounded-[3px] font-bold"
                              leftIcon={
                                task.done ? (
                                  <RotateCcw className="h-3 w-3" />
                                ) : (
                                  <CheckCircle2 className="h-3 w-3" />
                                )
                              }
                              onClick={() =>
                                toggleMutation.mutate({ id: task.id, done: !task.done })
                              }
                            >
                              {task.done
                                ? tr('Reopen', 'पुनः खोलें')
                                : tr('Done', 'पूर्ण')}
                            </VFButton>

                            <VFButton
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 rounded-[3px] hover:bg-rose-50"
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
