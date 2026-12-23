import * as React from 'react';
import { Toaster, toast } from 'sonner';
import { useGlobalStore } from '../stores/globalStore';
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';

export function ToastContainer() {
  const { notifications } = useGlobalStore();
  const processedToastsRef = React.useRef<Set<string>>(new Set());

  // Listen to unread local action notifications and show compact, aligned Sonner toasts.
  // Historical server notifications (fromServer) remain in the Dashboard Notifications panel.
  React.useEffect(() => {
    notifications.forEach((n) => {
      if (!n.fromServer && !n.read && !processedToastsRef.current.has(n.id)) {
        processedToastsRef.current.add(n.id);

        const iconMap = {
          success: <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />,
          error: <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />,
          warning: <AlertCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />,
          info: <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />,
        };

        toast.custom(
          () => (
            <div className="w-[340px] max-w-[calc(100vw-2rem)] flex items-start gap-2.5 px-3 py-2.5 bg-white border border-border shadow-md rounded-[4px] text-xs">
              {iconMap[n.type as keyof typeof iconMap] || iconMap.info}
              <div className="flex-1 space-y-0.5 min-w-0">
                <p className="font-bold text-foreground leading-snug truncate">{n.title}</p>
                {n.description && (
                  <p className="text-[11px] text-muted-foreground leading-snug">{n.description}</p>
                )}
              </div>
            </div>
          ),
          {
            duration: 4000,
            id: n.id,
          }
        );
      }
    });
  }, [notifications]);

  return (
    <Toaster
      position="bottom-right"
      gap={6}
      visibleToasts={4}
      toastOptions={{
        className: 'font-sans border-0 bg-transparent p-0 shadow-none w-[340px] max-w-[calc(100vw-2rem)]',
      }}
    />
  );
}
