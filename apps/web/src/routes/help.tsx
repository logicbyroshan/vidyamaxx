import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import Help, { type HelpView } from '../pages/Help';

function HelpRoute() {
  const location = useLocation();
  const navigate = useNavigate();

  const activeView: HelpView = React.useMemo(() => {
    try {
      return new URLSearchParams(location.searchStr || '').get('view') === 'access'
        ? 'access'
        : 'tickets';
    } catch {
      return 'tickets';
    }
  }, [location.searchStr]);

  return (
    <Help
      activeView={activeView}
      onNavigateView={(view) => navigate({ to: '/help', search: { view } as never })}
    />
  );
}

export const Route = createFileRoute('/help')({ component: HelpRoute });
