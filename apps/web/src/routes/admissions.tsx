import { createFileRoute, useLocation } from '@tanstack/react-router';
import Admissions, { type AdmissionsViewMode } from '../pages/Admissions';

function AdmissionsRoutePage() {
  const location = useLocation();
  const rawView = (() => {
    try {
      return new URLSearchParams(location.searchStr || '').get('view') || '';
    } catch {
      return '';
    }
  })();

  const mode: AdmissionsViewMode =
    rawView === 'overview' ||
    rawView === 'enquiries' ||
    rawView === 'apply' ||
    rawView === 'configure' ||
    rawView === 'designer' ||
    rawView === 'reports' ||
    rawView === 'applications'
      ? rawView
      : 'applications';

  return <Admissions mode={mode} />;
}

export const Route = createFileRoute('/admissions')({ component: AdmissionsRoutePage });
