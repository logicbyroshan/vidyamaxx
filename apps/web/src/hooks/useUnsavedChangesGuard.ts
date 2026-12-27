import * as React from 'react';
import { useRouter } from '@tanstack/react-router';

export interface UnsavedChangesGuardOptions {
  /** Whether the current view/form/register has unsubmitted changes. */
  isDirty: boolean;
  /** Optional custom dialog title. */
  title?: string;
  /** Optional custom warning description. */
  description?: string;
  /** Optional submit/save action to allow "Save & Leave" from the warning modal. */
  onSaveAndLeave?: () => Promise<boolean | void> | boolean | void;
  /** Optional callback executed when user discards changes and leaves. */
  onDiscard?: () => void;
  /** Set false to temporarily disable blocking (e.g. during programmatic submit redirect). */
  enabled?: boolean;
}

export interface UnsavedChangesGuardResult {
  isOpen: boolean;
  isSaving: boolean;
  title?: string;
  description?: string;
  canSaveAndLeave: boolean;
  /** Wraps an in-page action (tab change, drawer close, date/class switch) with the warning modal when dirty. */
  confirmAction: (action: () => void) => void;
  handleStay: () => void;
  handleDiscard: () => void;
  handleSaveAndLeave: () => Promise<void>;
}

/**
 * Shared guard for any task/form/register requiring explicit Submit/Confirm before leaving.
 * Blocks both in-app TanStack Router navigation (`useBlocker`) and browser reload/close (`beforeunload`),
 * and exposes `confirmAction()` to guard in-page tab/drawer/filter transitions.
 */
export function useUnsavedChangesGuard({
  isDirty,
  title,
  description,
  onSaveAndLeave,
  onDiscard,
  enabled = true,
}: UnsavedChangesGuardOptions): UnsavedChangesGuardResult {
  const active = Boolean(enabled && isDirty);
  const bypassRef = React.useRef(false);
  const [pendingAction, setPendingAction] = React.useState<(() => void) | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  // Browser tab close / hard refresh guard
  React.useEffect(() => {
    if (!active) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (bypassRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [active]);

  // In-app TanStack Router navigation guard (safe no-op outside RouterProvider, e.g. unit tests)
  const router = useRouter({ warn: false });
  const [routeResolver, setRouteResolver] = React.useState<{
    proceed: () => void;
    reset: () => void;
  } | null>(null);

  React.useEffect(() => {
    if (!router || !active) {
      setRouteResolver(null);
      return;
    }
    return router.history.block({
      enableBeforeUnload: false,
      blockerFn: async () => {
        if (bypassRef.current) {
          bypassRef.current = false;
          return false;
        }
        const shouldStay = await new Promise<boolean>((resolve) => {
          setRouteResolver({
            proceed: () => resolve(false),
            reset: () => resolve(true),
          });
        });
        setRouteResolver(null);
        return shouldStay;
      },
    });
  }, [router, active]);

  const isRouteBlocked = routeResolver !== null;
  const isOpen = isRouteBlocked || pendingAction !== null;

  const confirmAction = React.useCallback(
    (action: () => void) => {
      if (!active) {
        action();
        return;
      }
      setPendingAction(() => action);
    },
    [active]
  );

  const handleStay = React.useCallback(() => {
    if (routeResolver) {
      routeResolver.reset();
    }
    setPendingAction(null);
  }, [routeResolver]);

  const executeLeave = React.useCallback(() => {
    const action = pendingAction;
    setPendingAction(null);
    if (routeResolver) {
      bypassRef.current = true;
      routeResolver.proceed();
      return;
    }
    if (action) {
      bypassRef.current = true;
      action();
      // Reset bypass on next tick so subsequent edits remain protected
      setTimeout(() => {
        bypassRef.current = false;
      }, 0);
    }
  }, [pendingAction, routeResolver]);

  const handleDiscard = React.useCallback(() => {
    onDiscard?.();
    executeLeave();
  }, [onDiscard, executeLeave]);

  const handleSaveAndLeave = React.useCallback(async () => {
    if (!onSaveAndLeave) {
      executeLeave();
      return;
    }
    setIsSaving(true);
    try {
      const ok = await onSaveAndLeave();
      if (ok === false) {
        setIsSaving(false);
        return;
      }
      setIsSaving(false);
      executeLeave();
    } catch {
      setIsSaving(false);
    }
  }, [onSaveAndLeave, executeLeave]);

  return {
    isOpen,
    isSaving,
    title,
    description,
    canSaveAndLeave: Boolean(onSaveAndLeave),
    confirmAction,
    handleStay,
    handleDiscard,
    handleSaveAndLeave,
  };
}
