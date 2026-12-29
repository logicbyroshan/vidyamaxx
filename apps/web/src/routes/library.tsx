import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import Library from '../pages/Library';
import type { LibraryView } from '../components/library/LibrarySubViews';

function LibraryRoute() {
  const location = useLocation();
  const navigate = useNavigate();

  const activeView: LibraryView = React.useMemo(() => {
    try {
      const v = new URLSearchParams(location.searchStr || '').get('view') || 'overview';
      if (
        v === 'catalog' ||
        v === 'loans' ||
        v === 'holds' ||
        v === 'fines' ||
        v === 'verification' ||
        v === 'masters' ||
        v === 'reports'
      )
        return v;
      return 'overview';
    } catch {
      return 'overview';
    }
  }, [location.searchStr]);

  return (
    <Library
      activeView={activeView}
      onNavigateView={(view) => navigate({ to: '/library', search: { view } as never })}
    />
  );
}

export const Route = createFileRoute('/library')({ component: LibraryRoute });
