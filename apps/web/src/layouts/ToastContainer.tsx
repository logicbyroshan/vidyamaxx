import * as React from 'react';
import { Toaster, toast } from 'sonner';
import { useGlobalStore } from '../stores/globalStore';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { cn } from '@vidyafloww/ui';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ShowToastOptions {
  title: string;
  description?: string;
  type?: ToastType;
  duration?: number;
  id?: string;
}

const TOAST_ICON: Record<ToastType, React.ReactNode> = {
  success: <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />,
  error: <AlertCircle className="h-4 w-4 text-destructive shrink-0" />,
  warning: <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />,
  info: <Info className="h-4 w-4 text-primary shrink-0" />,
};

const TOAST_ACCENT: Record<ToastType, string> = {
  success: 'border-l-emerald-600',
  error: 'border-l-destructive',
  warning: 'border-l-amber-500',
  info: 'border-l-primary',
};

/**
 * Show a temporary bottom confirmation toast without adding an entry to the
 * Dashboard Notifications inbox or shifting page layout.
 */
export function showToast({
  title,
  description,
  type = 'info',
  duration = 4500,
  id,
}: ShowToastOptions) {
  const isUrgent = type === 'error' || type === 'warning';
  toast.custom(
    (toastId) => (
      <div
        role={isUrgent ? 'alert' : 'status'}
        aria-live={isUrgent ? 'assertive' : 'polite'}
        className={cn(
          'w-[360px] max-w-[calc(100vw-2rem)] flex items-start gap-2.5 px-3 py-2.5 bg-white border border-slate-300 border-l-4 shadow-lg rounded-[4px] text-xs font-sans text-foreground',
          TOAST_ACCENT[type]
        )}
      >
        <span className="mt-0.5 shrink-0">{TOAST_ICON[type]}</span>
        <div className="flex-1 space-y-0.5 min-w-0">
          <p className="font-bold text-foreground leading-snug break-words">{title}</p>
          {description && (
            <p className="text-[11px] text-muted-foreground leading-snug break-words">{description}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => toast.dismiss(toastId)}
          aria-label="Dismiss notification"
          className="shrink-0 p-0.5 rounded-[2px] text-muted-foreground hover:text-foreground hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    ),
    { duration, id }
  );
}

export function ToastContainer() {
  const { notifications } = useGlobalStore();
  const processedToastsRef = React.useRef<Set<string>>(new Set());

  // Listen to unread local action notifications and show compact, aligned Sonner toasts.
  // Historical server notifications (fromServer) remain in the Dashboard Notifications panel.
  React.useEffect(() => {
    notifications.forEach((n) => {
      if (!n.fromServer && !n.read && !processedToastsRef.current.has(n.id)) {
        processedToastsRef.current.add(n.id);
        showToast({
          id: n.id,
          title: n.title,
          description: n.description,
          type: (n.type as ToastType) || 'info',
          duration: 4500,
        });
      }
    });
  }, [notifications]);

  return (
    <Toaster
      position="bottom-right"
      gap={6}
      visibleToasts={4}
      style={{ zIndex: 9999 }}
      toastOptions={{
        className: 'font-sans border-0 bg-transparent p-0 shadow-none w-[360px] max-w-[calc(100vw-2rem)]',
      }}
    />
  );
}
