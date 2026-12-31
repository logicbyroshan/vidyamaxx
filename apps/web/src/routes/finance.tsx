import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import Finance from '../pages/Finance';
import type { FeeView } from '../components/finance/FeesOverviewView';

function stripRouterQuotes(raw: string | null): string {
  if (!raw) return '';
  let val = raw.trim();
  if (val.length >= 2 && ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'")))) {
    try {
      const parsed = JSON.parse(val);
      if (typeof parsed === 'string' || typeof parsed === 'number') {
        val = String(parsed);
      } else {
        val = val.slice(1, -1);
      }
    } catch {
      val = val.slice(1, -1);
    }
  }
  return val.replace(/^["']+|["']+$/g, '').trim();
}

function FinanceRoute() {
  const location = useLocation();
  const navigate = useNavigate();

  const searchParams = React.useMemo(
    () => new URLSearchParams(location.searchStr || ''),
    [location.searchStr],
  );

  const admParam = stripRouterQuotes(searchParams.get('adm'));
  const studentParam = stripRouterQuotes(searchParams.get('student'));
  const searchParam = stripRouterQuotes(searchParams.get('search'));
  const invoiceParam = stripRouterQuotes(searchParams.get('invoice'));

  const activeView: FeeView = React.useMemo(() => {
    try {
      const v = stripRouterQuotes(searchParams.get('view'));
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
      if (admParam || studentParam) {
        return 'collection';
      }
      return 'overview';
    } catch {
      return 'overview';
    }
  }, [searchParams, admParam, studentParam]);

  const initialSearch = admParam || studentParam || searchParam;
  const initialAutoOpenInvoice = Boolean(admParam || studentParam || invoiceParam);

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
