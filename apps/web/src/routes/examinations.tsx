import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { VFButton, VFCard, VFPageContainer } from '@vidyafloww/ui';
import Examinations from '../pages/Examinations';
import { FamilyExamSeatsPanel } from '../components/examinations/FamilyExamSeatsPanel';
import type { ExamView } from '../components/examinations/gradingConfig';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';

function ExaminationsRoute() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, hiText: string) => (hi ? hiText : en);
  const location = useLocation();
  const navigate = useNavigate();
  const activeMembership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);

  const isFamilyOnly = React.useMemo(() => {
    const roles = getEffectiveRoles(activeMembership, memberships);
    const hasFamily = roles.includes(ROLES.STUDENT) || roles.includes(ROLES.PARENT);
    const hasStaff = roles.some((r) => r !== ROLES.STUDENT && r !== ROLES.PARENT);
    return hasFamily && !hasStaff;
  }, [activeMembership, memberships]);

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

  if (isFamilyOnly) {
    return (
      <VFPageContainer className="space-y-4">
        <VFCard className="rounded-[4px] border border-border p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-base font-semibold text-foreground">
                {t('Examinations & Seating', 'परीक्षाएँ एवं बैठक व्यवस्था')}
              </h1>
              <p className="text-xs text-muted-foreground">
                {t(
                  'View your published exam seating below or open My Results for marks and report cards.',
                  'नीचे अपनी प्रकाशित बैठक व्यवस्था देखें या अंकों व रिपोर्ट कार्ड के लिए मेरे परिणाम खोलें।',
                )}
              </p>
            </div>
            <VFButton
              size="sm"
              variant="outline"
              onClick={() => navigate({ to: '/', search: { view: 'exams' } as never })}
            >
              {t('Open My Results', 'मेरे परिणाम खोलें')}
            </VFButton>
          </div>
        </VFCard>
        <FamilyExamSeatsPanel />
      </VFPageContainer>
    );
  }

  return (
    <Examinations
      activeView={activeView}
      onNavigateView={(view) => navigate({ to: '/examinations', search: { view } as never })}
      onOpenReportCards={() => navigate({ to: '/report-cards' as never })}
    />
  );
}

export const Route = createFileRoute('/examinations')({ component: ExaminationsRoute });
