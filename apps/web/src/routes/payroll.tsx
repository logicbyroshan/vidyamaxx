import * as React from 'react';
import { createFileRoute, useLocation } from '@tanstack/react-router';
import Payroll, { type PayrollView } from '../pages/Payroll';

const VALID_PAYROLL_VIEWS = new Set<PayrollView>([
  'runs',
  'heads',
  'structures',
  'loans',
  'monthly',
  'statutory',
  'reports',
]);

function PayrollRoute() {
  const location = useLocation();
  const activeView = React.useMemo<PayrollView>(() => {
    try {
      const raw = new URLSearchParams(location.searchStr || '').get('view') || 'runs';
      return VALID_PAYROLL_VIEWS.has(raw as PayrollView) ? (raw as PayrollView) : 'runs';
    } catch {
      return 'runs';
    }
  }, [location.searchStr]);

  return <Payroll activeView={activeView} />;
}

export const Route = createFileRoute('/payroll')({ component: PayrollRoute });
