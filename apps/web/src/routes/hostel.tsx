import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import Hostel from '../pages/Hostel';
import type { HostelView } from '../components/hostel/HostelSubViews';

function HostelRoute() {
  const location = useLocation();
  const navigate = useNavigate();

  const activeView: HostelView = React.useMemo(() => {
    try {
      const v = new URLSearchParams(location.searchStr || '').get('view') || 'overview';
      if (v === 'rooms' || v === 'allocations' || v === 'reports') return v;
      return 'overview';
    } catch {
      return 'overview';
    }
  }, [location.searchStr]);

  return (
    <Hostel
      activeView={activeView}
      onNavigateView={(view) => navigate({ to: '/hostel', search: { view } as never })}
    />
  );
}

export const Route = createFileRoute('/hostel')({ component: HostelRoute });
