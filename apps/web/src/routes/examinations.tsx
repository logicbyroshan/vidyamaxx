import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import Examinations from '../pages/Examinations';
import type { ExamView } from '../components/examinations/gradingConfig';

function ExaminationsRoute() {
  const location = useLocation();
  const navigate = useNavigate();

  const activeView: ExamView = React.useMemo(() => {
    try {
      const v = new URLSearchParams(location.searchStr || '').get('view') || 'overview';
      if (
        v === 'config' ||
        v === 'timetable' ||
        v === 'marks' ||
        v === 'grading' ||
        v === 'analytics' ||
        v === 'reports'
      ) {
        return v;
      }
      return 'overview';
    } catch {
      return 'overview';
    }
  }, [location.searchStr]);

  return (
    <Examinations
      activeView={activeView}
      onNavigateView={(view) => navigate({ to: '/examinations', search: { view } as never })}
      onOpenReportCards={() => navigate({ to: '/examinations', search: { view: 'report-cards' } as never })}
    />
  );
}

export const Route = createFileRoute('/examinations')({ component: ExaminationsRoute });
