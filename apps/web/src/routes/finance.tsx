import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import Finance from '../pages/Finance';
import type { FeeView } from '../components/finance/FeesOverviewView';

function FinanceRoute() {
  const location = useLocation();
  const navigate = useNavigate();

  const activeView: FeeView = React.useMemo(() => {
    try {
      const v = new URLSearchParams(location.searchStr || '').get('view') || 'overview';
      if (v === 'structure' || v === 'allocation' || v === 'collection' || v === 'refunds' || v === 'reports') {
        return v;
      }
      return 'overview';
    } catch {
      return 'overview';
    }
  }, [location.searchStr]);

  return (
    <Finance
      activeView={activeView}
      onNavigateView={(view) => navigate({ to: '/finance', search: { view } as never })}
    />
  );
}

export const Route = createFileRoute('/finance')({ component: FinanceRoute });
