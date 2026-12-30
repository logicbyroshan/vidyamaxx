import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { VFEmptyState, VFLoadingTable } from '@vidyafloww/ui';
import { ClipboardCheck } from 'lucide-react';
import { useGlobalStore } from '../../stores/globalStore';
import { useTranslation } from '../../hooks/useTranslation';
import { ExamReportsView, type ExamCycleSummary } from '../examinations/ExamSubViews';
import { loadGradeBands } from '../examinations/gradingConfig';

export function ExamReportsPanel() {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const scope = useGlobalStore((s) => s.activeMembership);
  const activeBranchId = useGlobalStore((s) => s.activeBranchId);
  const schoolId = scope?.school_id;
  const gradeBands = React.useMemo(() => loadGradeBands(schoolId ?? undefined), [schoolId]);

  const cyclesQuery = useQuery({
    queryKey: ['reports-exam-cycles', schoolId, activeBranchId],
    enabled: Boolean(schoolId),
    queryFn: async () =>
      extractApiList<ExamCycleSummary>(await apiClient.get('/examinations/cycles/')),
  });

  if (cyclesQuery.isPending) {
    return <VFLoadingTable rows={6} cols={6} />;
  }

  const cycles = cyclesQuery.data ?? [];
  if (cycles.length === 0) {
    return (
      <VFEmptyState
        compact
        icon={<ClipboardCheck className="h-5 w-5 text-primary" />}
        title={isHindi ? 'कोई परीक्षा चक्र उपलब्ध नहीं' : 'No Examination Cycles Yet'}
        description={
          isHindi
            ? 'शिक्षकों द्वारा परीक्षा चक्र और अंक दर्ज किए जाने के बाद परीक्षा रिपोर्ट यहाँ उपलब्ध होगी।'
            : 'Examination reports will appear here once teachers record exam cycles and marks.'
        }
      />
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <ExamReportsView cycles={cycles} gradeBands={gradeBands} />
    </div>
  );
}
