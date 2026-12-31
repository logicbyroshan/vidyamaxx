import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import Finance from '../pages/Finance';
import type { FeeView } from '../components/finance/FeesOverviewView';

function FinanceRoute() {
  const location = useLocation();
  const navigate = useNavigate();

  const searchParams = React.useMemo(
    () => new URLSearchParams(location.searchStr || ''),
    [location.searchStr],
  );

  const activeView: FeeView = React.useMemo(() => {
    try {
      const v = searchParams.get('view') || '';
      if (v === 'allocation') {
        return 'structure';
      }
      if (
        v === 'structure' ||
        v === 'collection' ||
        v === 'invoices' ||
        v === 'history' ||
        v === 'refunds' ||
        v === 'receipt-design' ||
        v === 'reports'
      ) {
        return v;
      }
      if (searchParams.get('adm') || searchParams.get('student')) {
        return 'collection';
      }
      return 'overview';
    } catch {
      return 'overview';
    }
  }, [searchParams]);

  const initialSearch = searchParams.get('adm') || searchParams.get('search') || '';
  const initialAutoOpenInvoice = Boolean(searchParams.get('adm') || searchParams.get('invoice'));

  return (
    <Finance
      activeView={activeView}
      initialSearch={initialSearch}
      initialAutoOpenInvoice={initialAutoOpenInvoice}
      onNavigateView={(view) => navigate({ to: '/finance', search: { view } as never })}
    />
  );
}

export const Route = createFileRoute('/finance')({ component: FinanceRoute });
