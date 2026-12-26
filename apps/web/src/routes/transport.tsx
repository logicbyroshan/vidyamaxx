import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import Transport from '../pages/Transport';
import type { TransportView } from '../components/transport/TransportSubViews';

function TransportRoute() {
  const location = useLocation();
  const navigate = useNavigate();

  const activeView: TransportView = React.useMemo(() => {
    try {
      const v = new URLSearchParams(location.searchStr || '').get('view') || 'overview';
      if (v === 'routes' || v === 'passes' || v === 'map' || v === 'trips' || v === 'reports') return v;
      return 'overview';
    } catch {
      return 'overview';
    }
  }, [location.searchStr]);

  return (
    <Transport
      activeView={activeView}
      onNavigateView={(view) => navigate({ to: '/transport', search: { view } as never })}
    />
  );
}

export const Route = createFileRoute('/transport')({ component: TransportRoute });
