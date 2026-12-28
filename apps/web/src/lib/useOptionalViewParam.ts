import { useCallback, useEffect, useState } from 'react';
import { useRouter } from '@tanstack/react-router';

interface OptionalRouterHandle {
  state?: { location?: { searchStr?: string } };
  history?: { subscribe?: (cb: () => void) => () => void };
  subscribe?: (event: string, cb: () => void) => () => void;
  navigate?: (opts: { to: never; search: never }) => void;
}

/**
 * Safely reads and updates the `?view=` query parameter inside TanStack Router
 * while remaining a no-op fallback when rendered in standalone unit tests without `<RouterProvider>`.
 */
export function useOptionalViewParam(): {
  view: string | null;
  setView: (to: string, nextView: string) => void;
} {
  const router = useRouter({ warn: false }) as OptionalRouterHandle | null | undefined;

  const readView = useCallback((): string | null => {
    const searchStr =
      router?.state?.location?.searchStr ??
      (typeof window !== 'undefined' ? window.location.search : '');
    try {
      return new URLSearchParams(searchStr || '').get('view');
    } catch {
      return null;
    }
  }, [router]);

  const [view, setViewState] = useState<string | null>(readView);

  useEffect(() => {
    setViewState(readView());
    const unsubHistory = router?.history?.subscribe?.(() => {
      setViewState(readView());
    });
    const unsubRouter = router?.subscribe?.('onResolved', () => {
      setViewState(readView());
    });
    return () => {
      unsubHistory?.();
      unsubRouter?.();
    };
  }, [router, readView]);

  const setView = useCallback(
    (to: string, nextView: string) => {
      setViewState(nextView);
      if (router?.navigate) {
        router.navigate({ to: to as never, search: { view: nextView } as never });
      }
    },
    [router],
  );

  return { view, setView };
}
