import * as React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import { API_ENDPOINTS, ROLES, SUBSYSTEMS, getEffectiveRoles, getSubsystemUrl } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFPageContainer,
  VFPageToolbar,
  VFButton,
  VFBadge,
  VFConfirmDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTextarea,
  VFTabs,
} from '@vidyafloww/ui';
import {
  Vote,
  CheckCircle2,
  Plus,
  BarChart3,
  Download,
  Copy,
  Users,
  Lock,
  RotateCcw,
  Trash2,
} from 'lucide-react';

export const Route = createFileRoute('/surveys')({
  component: SurveysManagementPage,
});

interface InstitutionalSurvey {
  id: string;
  backendId: string;
  title: string;
  targetAudience: 'Parents' | 'Students' | 'Faculty' | 'All Community';
  category: string;
  responsesCount: number;
  totalTarget: number;
  satisfactionScore: string;
  status: 'Active' | 'Completed';
  endDate: string;
  keyFinding: string;
  hasVoted: boolean;
}

interface HistoricalSurvey {
  id: string;
  backendId: string;
  title: string;
  audience: string;
  completedDate: string;
  totalResponses: number;
  finalRating: string;
  reportUrl: string;
  survey: InstitutionalSurvey;
}

function parseScorePct(score: string): number {
  const num = parseFloat(String(score || '').replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, num));
}

function SurveysManagementPage() {
  const { t, lang } = useTranslation();
  const { authStatus, addNotification, hasDivisionAccess, currentUser, activeMembership, memberships } = useGlobalStore();
  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const isStaffOrAdmin = effectiveRoles.some(
    (r) =>
      r === ROLES.SCHOOL_ADMIN ||
      r === ROLES.PRINCIPAL ||
      r === ROLES.SCHOOL_EXECUTIVE ||
      r === ROLES.PLATFORM_ADMIN ||
      r === ROLES.PLATFORM_EXECUTIVE ||
      r === ROLES.TEACHER ||
      r === ROLES.DEMO,
  );
  const isStudent = effectiveRoles.includes(ROLES.STUDENT);
  const isParent = effectiveRoles.includes(ROLES.PARENT);
  const isFamilyView = !isStaffOrAdmin && (isStudent || isParent);
  const canCreateSurvey = !isFamilyView && hasDivisionAccess('surveys_forms', 'create');
  const canEditSurvey = !isFamilyView && (hasDivisionAccess('surveys_forms', 'edit') || canCreateSurvey);
  const canDeleteSurvey = !isFamilyView && (hasDivisionAccess('surveys_forms', 'delete') || canCreateSurvey);
  const isHindi = lang === 'hi';
  const votedKey = `vidyafloww-survey-votes-${activeMembership?.school_id || 'default'}-${currentUser?.id || 'anon'}`;

  const [votedIds, setVotedIds] = React.useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(votedKey) || '[]');
    } catch {
      return [];
    }
  });
  React.useEffect(() => {
    try {
      setVotedIds(JSON.parse(localStorage.getItem(votedKey) || '[]'));
    } catch {
      setVotedIds([]);
    }
  }, [votedKey]);
  const [voteTarget, setVoteTarget] = React.useState<InstitutionalSurvey | null>(null);
  const [voteRating, setVoteRating] = React.useState<number>(5);
  const [voteComment, setVoteComment] = React.useState('');
  const [isVoting, setIsVoting] = React.useState(false);

  React.useEffect(() => {
    document.title = (isHindi ? 'सर्वे & फीडबैक' : 'Surveys & Feedback') + ' – AdarshFlow';
  }, [isHindi]);

  const [activeTab, setActiveTab] = React.useState<'active' | 'results'>('active');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [audienceFilter, setAudienceFilter] = React.useState<string>('ALL');
  const [statusFilter, setStatusFilter] = React.useState<string>('ALL');
  const [deleteTarget, setDeleteTarget] = React.useState<InstitutionalSurvey | null>(null);
  const [isMutating, setIsMutating] = React.useState(false);
  const [surveys, setSurveys] = React.useState<InstitutionalSurvey[]>([]);

  // Sync surveys from Django backend (/api/v1/engagement/surveys/)
  const loadSurveys = React.useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await apiClient.get(API_ENDPOINTS.ENGAGEMENT.SURVEYS, { signal });
      const rows = extractApiList<{
        id: string;
        survey_code: string;
        title: string;
        target_audience: string;
        category: string;
        responses_count: number;
        total_target: number;
        satisfaction_score: string;
        status: string;
        end_date_label: string;
        key_finding: string;
        has_voted?: boolean;
      }>(res);
      setSurveys(
        rows.map((r) => ({
          id: r.survey_code || r.id,
          backendId: r.id,
          title: r.title,
          targetAudience: (r.target_audience as InstitutionalSurvey['targetAudience']) || 'Parents',
          category: r.category,
          responsesCount: r.responses_count,
          totalTarget: r.total_target,
          satisfactionScore: r.satisfaction_score,
          status: r.status === 'Completed' ? 'Completed' : 'Active',
          endDate: r.end_date_label,
          keyFinding: r.key_finding || 'Active survey collecting responses.',
          hasVoted: Boolean(r.has_voted),
        }))
      );
    } catch (err) {
      if (signal?.aborted) return;
      const status = (err as { status?: number } | null)?.status;
      if (status === 401) return;
      setSurveys([]);
    }
  }, []);

  React.useEffect(() => {
    if (authStatus !== 'authenticated') return;
    const ctrl = new AbortController();
    void loadSurveys(ctrl.signal);
    return () => ctrl.abort();
  }, [authStatus, loadSurveys]);

  const archives = React.useMemo<HistoricalSurvey[]>(
    () =>
      surveys
        .filter((s) => s.status === 'Completed')
        .map((s) => ({
          id: s.id,
          backendId: s.backendId,
          title: s.title,
          audience: s.targetAudience,
          completedDate: s.endDate,
          totalResponses: s.responsesCount,
          finalRating: s.satisfactionScore,
          reportUrl: '#',
          survey: s,
        })),
    [surveys],
  );
  const [selectedSurvey, setSelectedSurvey] = React.useState<InstitutionalSurvey | null>(null);
  const [isNewSurveyModalOpen, setIsNewSurveyModalOpen] = React.useState(false);

  // New Survey Form State
  const [surveyTitle, setSurveyTitle] = React.useState('');
  const [surveyAudience, setSurveyAudience] = React.useState<'Parents' | 'Students' | 'Faculty' | 'All Community'>('Parents');
  const [surveyCategory, setSurveyCategory] = React.useState('Academic & Student Welfare');
  const [surveyTarget, setSurveyTarget] = React.useState('500');
  const [isSubmittingSurvey, setIsSubmittingSurvey] = React.useState(false);

  const activeSurveys = React.useMemo(
    () =>
      surveys.filter((s) => {
        if (isFamilyView) {
          if (s.status !== 'Active') return false;
          if (s.targetAudience === 'All Community') return true;
          if (isStudent && s.targetAudience === 'Students') return true;
          if (isParent && s.targetAudience === 'Parents') return true;
          return false;
        }
        if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
        if (statusFilter === 'ALL' && s.status !== 'Active') return false;
        return true;
      }),
    [surveys, isFamilyView, isStudent, isParent, statusFilter],
  );

  const archivedRows = React.useMemo(() => {
    return archives.filter((a) => audienceFilter === 'ALL' || a.audience === audienceFilter);
  }, [archives, audienceFilter]);

  const q = searchQuery.trim().toLowerCase();
  const visibleActiveSurveys = React.useMemo(
    () =>
      activeSurveys.filter(
        (s) =>
          (audienceFilter === 'ALL' || s.targetAudience === audienceFilter) &&
          (!q ||
            s.title.toLowerCase().includes(q) ||
            s.id.toLowerCase().includes(q) ||
            s.category.toLowerCase().includes(q) ||
            s.targetAudience.toLowerCase().includes(q))
      ),
    [activeSurveys, audienceFilter, q]
  );

  const visibleArchivedRows = React.useMemo(
    () =>
      archivedRows.filter(
        (a) =>
          !q ||
          a.title.toLowerCase().includes(q) ||
          a.id.toLowerCase().includes(q) ||
          a.audience.toLowerCase().includes(q)
      ),
    [archivedRows, q]
  );

  const exportSurveysCsv = (rows: InstitutionalSurvey[], filename: string, label: string) => {
    const headers = [
      'Survey Code',
      'Title',
      'Audience',
      'Category',
      'Status',
      'Responses',
      'Target',
      'Completion %',
      'Satisfaction Score',
      'Close Date',
      'Key Finding',
    ];
    const escapeCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csvRows = rows.map((s) => {
      const pct = s.totalTarget > 0 ? Math.round((s.responsesCount / s.totalTarget) * 100) : 0;
      return [
        s.id,
        s.title,
        s.targetAudience,
        s.category,
        s.status,
        s.responsesCount,
        s.totalTarget,
        `${pct}%`,
        s.satisfactionScore,
        s.endDate,
        s.keyFinding,
      ]
        .map(escapeCell)
        .join(',');
    });
    const csv = ['\ufeff' + headers.map(escapeCell).join(','), ...csvRows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addNotification({
      title: isHindi ? 'रिपोर्ट डाउनलोड हुई' : 'Report Downloaded',
      description: `${label} exported as CSV.`,
      type: 'success',
    });
  };

  const handleDownloadArchiveSummary = (a: HistoricalSurvey) => {
    exportSurveysCsv(
      [a.survey],
      `${a.id.replace(/[^a-zA-Z0-9_-]/g, '_')}_Summary.csv`,
      a.title,
    );
  };

  const handleToggleStatus = async (s: InstitutionalSurvey) => {
    if (isMutating) return;
    setIsMutating(true);
    const nextStatus = s.status === 'Active' ? 'Completed' : 'Active';
    try {
      await apiClient.patch(`${API_ENDPOINTS.ENGAGEMENT.SURVEYS}${s.backendId}/`, {
        status: nextStatus,
      });
      await loadSurveys();
      addNotification({
        title: nextStatus === 'Completed'
          ? (isHindi ? 'सर्वे बंद किया गया' : 'Survey Closed')
          : (isHindi ? 'सर्वे पुनः खोला गया' : 'Survey Reopened'),
        description: s.title,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'कार्रवाई विफल' : 'Update Failed',
        description: err instanceof Error ? err.message : 'Unable to update survey status.',
        type: 'error',
      });
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteSurvey = async () => {
    if (!deleteTarget || isMutating) return;
    setIsMutating(true);
    try {
      await apiClient.delete(`${API_ENDPOINTS.ENGAGEMENT.SURVEYS}${deleteTarget.backendId}/`);
      await loadSurveys();
      addNotification({
        title: isHindi ? 'सर्वे हटाया गया' : 'Survey Deleted',
        description: deleteTarget.title,
        type: 'success',
      });
      setDeleteTarget(null);
    } catch (err) {
      addNotification({
        title: isHindi ? 'हटाने में विफल' : 'Delete Failed',
        description: err instanceof Error ? err.message : 'Unable to delete survey.',
        type: 'error',
      });
    } finally {
      setIsMutating(false);
    }
  };

  const handleCreateSurvey = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!surveyTitle.trim()) {
      addNotification({
        title: isHindi ? 'टाइटल आवश्यक है' : 'Title Required',
        description: isHindi ? 'कृपया सर्वे का टाइटल दर्ज करें।' : 'Please enter a title for the survey campaign.',
        type: 'warning',
      });
      return;
    }
    if (isSubmittingSurvey) return;
    setIsSubmittingSurvey(true);

    const code = `SURV-${Date.now().toString().slice(-4)}`;
    const parsedTarget = Math.max(1, parseInt(surveyTarget, 10) || 500);
    const defaultCloseDate = new Date(Date.now() + 30 * 86400000).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    try {
      await apiClient.post(API_ENDPOINTS.ENGAGEMENT.SURVEYS, {
        survey_code: code,
        title: surveyTitle.trim(),
        target_audience: surveyAudience,
        category: surveyCategory,
        total_target: parsedTarget,
        status: 'Active',
        end_date_label: defaultCloseDate,
        key_finding: 'Survey initialized. Accepting community responses.',
      });
      await loadSurveys();
      setActiveTab('active');
      setStatusFilter('ALL');
      setIsNewSurveyModalOpen(false);
      setSurveyTitle('');
      setSurveyTarget('500');
      addNotification({
        title: isHindi ? 'न्यू सर्वे पब्लिश हुआ' : 'Survey Published',
        description: `Survey "${surveyTitle.trim()}" persisted and active for ${surveyAudience}.`,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: 'Publish Failed',
        description: err instanceof Error ? err.message : 'Unable to create survey campaign.',
        type: 'error',
      });
    } finally {
      setIsSubmittingSurvey(false);
    }
  };

  const handleSubmitVote = async () => {
    if (!voteTarget || isVoting) return;
    setIsVoting(true);
    try {
      await apiClient.post(API_ENDPOINTS.ENGAGEMENT.SURVEY_VOTE(voteTarget.backendId), {
        rating: voteRating,
        comment: voteComment.trim(),
      });
      const nextVoted = Array.from(new Set([...votedIds, voteTarget.backendId]));
      setVotedIds(nextVoted);
      try {
        localStorage.setItem(votedKey, JSON.stringify(nextVoted));
      } catch {
        // Ignore storage errors
      }
      await loadSurveys();
      addNotification({
        title: isHindi ? 'प्रतिक्रिया दर्ज हुई' : 'Response Submitted',
        description: `${voteTarget.title} (${voteRating}/5)`,
        type: 'success',
      });
      setVoteTarget(null);
      setVoteComment('');
      setVoteRating(5);
    } catch (err) {
      addNotification({
        title: isHindi ? 'प्रतिक्रिया सबमिट नहीं हुई' : 'Submission Failed',
        description: err instanceof Error ? err.message : 'Unable to submit your response.',
        type: 'error',
      });
    } finally {
      setIsVoting(false);
    }
  };

  return (
    <VFPageContainer className="overflow-hidden">
      {/* ── SINGLE UNIFIED HEADER (No Double Header, No Stat Cards) ── */}
      <VFPageToolbar>
        {/* Left: Tabs (hidden for Student/Parent) + Search */}
        <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
          {isFamilyView ? (
            <div className="inline-flex items-center gap-2 rounded-[4px] border border-border bg-slate-100/90 px-3 py-1.5 text-xs font-bold text-slate-800">
              <Vote className="h-3.5 w-3.5 text-primary" />
              <span>{isHindi ? 'सक्रिय सर्वे' : 'Active Surveys'}</span>
              <VFBadge variant="outline" className="font-mono text-[10.5px] bg-white">
                {visibleActiveSurveys.length}
              </VFBadge>
            </div>
          ) : (
            <VFTabs
              variant="pills"
              activeTabId={activeTab}
              onTabChange={(id) => setActiveTab(id as 'active' | 'results')}
              items={[
                {
                  id: 'active',
                  buttonId: 'tab-active',
                  label: isHindi ? 'एक्टिव सर्वे & पोल्स' : 'Active Surveys & Polls',
                  icon: <Vote className="h-3.5 w-3.5" />,
                },
                {
                  id: 'results',
                  buttonId: 'tab-results',
                  label: isHindi ? 'सेंटीमेंट एनालिसिस & आर्काइव' : 'Sentiment & Archive',
                  icon: <BarChart3 className="h-3.5 w-3.5" />,
                },
              ]}
            />
          )}
          <VFSearchBar
            size="sm"
            className="w-44 sm:w-56"
            value={searchQuery}
            onChange={setSearchQuery}
            onSearch={setSearchQuery}
            placeholder={isHindi ? 'सर्वे खोजें...' : 'Search surveys...'}
            showShortcut={false}
          />
          {!isFamilyView && (
            <>
              <VFSelect
                size="sm"
                className="w-36"
                value={audienceFilter}
                onChange={(e) => setAudienceFilter(String(e.target.value))}
                options={[
                  { label: isHindi ? 'सभी समूह' : 'All Audiences', value: 'ALL' },
                  { label: 'Parents', value: 'Parents' },
                  { label: 'Students', value: 'Students' },
                  { label: 'Faculty', value: 'Faculty' },
                  { label: 'All Community', value: 'All Community' },
                ]}
              />
              {activeTab === 'active' && (
                <VFSelect
                  size="sm"
                  className="w-32"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(String(e.target.value))}
                  options={[
                    { label: isHindi ? 'सक्रिय' : 'Active', value: 'ALL' },
                    { label: isHindi ? 'पूर्ण' : 'Completed', value: 'Completed' },
                  ]}
                />
              )}
            </>
          )}
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {!isFamilyView && surveys.length > 0 && (
            <VFButton
              size="sm"
              variant="outline"
              onClick={() =>
                exportSurveysCsv(
                  surveys,
                  'all_surveys_report.csv',
                  isHindi ? 'सभी सर्वे' : 'All Surveys',
                )
              }
              className="h-8 px-3 text-xs rounded-[4px]"
              leftIcon={<Download className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'सभी CSV' : 'Export All'}
            </VFButton>
          )}
          {canCreateSurvey && <VFButton
            size="sm"
            onClick={() => setIsNewSurveyModalOpen(true)}
            className="h-8 px-3.5 text-xs font-bold shadow-xs rounded-[4px]"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            {isHindi ? 'न्यू सर्वे क्रिएट करें' : 'Create Survey'}
          </VFButton>}
        </div>
      </VFPageToolbar>

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 1: ACTIVE SURVEYS & POLLS
          ────────────────────────────────────────────────────────────────────────── */}
      {(isFamilyView || activeTab === 'active') && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
          {visibleActiveSurveys.length === 0 ? (
            <VFEmptyState
              compact
              icon={<Vote className="h-5 w-5" />}
              title={isHindi ? 'कोई एक्टिव सर्वे नहीं है' : 'No Active Surveys'}
              description={
                q
                  ? isHindi
                    ? 'आपकी खोज से मेल खाने वाला कोई सर्वे नहीं मिला।'
                    : 'No active surveys match your search.'
                  : canCreateSurvey
                    ? isHindi
                      ? 'पेरेंट्स, स्टूडेंट्स या फैकल्टी से फीडबैक लेने के लिए नया सर्वे बनाएं।'
                      : 'Launch a new institutional survey to gather feedback from parents, students, or faculty.'
                    : isHindi
                      ? 'आपके लिए अभी कोई नया सर्वे उपलब्ध नहीं है।'
                      : 'There are no open surveys for you right now. New surveys from school will appear here.'
              }
              primaryAction={
                !q && canCreateSurvey
                  ? {
                      label: isHindi ? 'न्यू सर्वे क्रिएट करें' : 'Create Survey',
                      onClick: () => setIsNewSurveyModalOpen(true),
                    }
                  : undefined
              }
            />
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {visibleActiveSurveys.map((s) => {
              const progressPct = s.totalTarget > 0 ? Math.round((s.responsesCount / s.totalTarget) * 100) : 0;
              const scorePct = parseScorePct(s.satisfactionScore);
              const hasVoted = s.hasVoted || votedIds.includes(s.backendId);

              if (isFamilyView) {
                return (
                  <div
                    key={s.id}
                    className="p-4 rounded-[4px] border border-border bg-card hover:border-primary/40 transition-colors flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <VFBadge variant="outline" className="text-[11px] px-2 py-0.5 rounded-[4px] bg-slate-50">
                          {s.category}
                        </VFBadge>
                        <VFBadge variant={hasVoted ? 'success' : 'warning'} className="text-[10.5px]">
                          {hasVoted
                            ? isHindi ? 'जमा हो चुका' : 'Submitted'
                            : isHindi ? 'खुला है' : 'Open'}
                        </VFBadge>
                      </div>
                      <h4 className="text-sm sm:text-[15px] font-bold text-foreground leading-snug">
                        {s.title}
                      </h4>
                      {s.endDate && (
                        <p className="text-xs text-muted-foreground">
                          {isHindi ? 'अंतिम तिथि:' : 'Closes on:'}{' '}
                          <span className="font-mono font-semibold text-foreground">{s.endDate}</span>
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-border/70 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-muted-foreground">
                        {hasVoted
                          ? isHindi ? 'आपकी प्रतिक्रिया दर्ज है।' : 'Thank you for your feedback.'
                          : isHindi ? 'अपनी राय साझा करने में केवल 1 मिनट लगेगा।' : 'Takes less than a minute to answer.'}
                      </span>
                      {hasVoted ? (
                        <VFBadge variant="success" className="text-[11px] h-8 px-3 rounded-[4px] shrink-0">
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                          {isHindi ? 'सबमिट हो गया' : 'Submitted'}
                        </VFBadge>
                      ) : (
                        <VFButton
                          size="sm"
                          variant="primary"
                          className="h-8 px-3.5 text-xs rounded-[4px] font-bold shrink-0"
                          leftIcon={<Vote className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setVoteTarget(s);
                            setVoteRating(5);
                            setVoteComment('');
                          }}
                        >
                          {isHindi ? 'प्रतिक्रिया दें' : 'Respond'}
                        </VFButton>
                      )}
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={s.id}
                  className="p-4 rounded-[4px] border border-border/80 bg-card hover:border-slate-300 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-xs text-primary">{s.id}</span>
                        <VFBadge variant="outline" className="text-xs px-2 py-0.5 rounded-[3px]">{s.targetAudience}</VFBadge>
                        <VFBadge variant={s.status === 'Active' ? 'success' : 'outline'} className="text-[10.5px]">
                          {s.status}
                        </VFBadge>
                      </div>
                      <span className="text-xs font-mono text-muted-foreground">Closes: {s.endDate}</span>
                    </div>

                    <h4 className="text-sm font-bold text-foreground leading-snug">{s.title}</h4>
                    <p className="text-xs text-muted-foreground mt-1">{s.category}</p>

                    {/* Visual Results Breakdown: Response Progress & Satisfaction Rating Bars */}
                    <div className="mt-3.5 space-y-2.5">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground font-medium">Responses Collected</span>
                          <span className="font-mono font-bold text-foreground">
                            {s.responsesCount} / {s.totalTarget} ({progressPct}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-[2px] bg-muted/60 overflow-hidden">
                          <div
                            className="h-full bg-indigo-500 rounded-[2px] transition-all"
                            style={{ width: `${Math.min(progressPct, 100)}%` }}
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground font-medium">Satisfaction Rating</span>
                          <VFBadge variant="success" className="font-mono text-[11px] px-2 py-0">
                            {s.satisfactionScore}
                          </VFBadge>
                        </div>
                        <div className="w-full h-1.5 rounded-[2px] bg-muted/60 overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-[2px] transition-all"
                            style={{ width: `${scorePct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Key finding preview */}
                    <div className="mt-3.5 p-2.5 bg-white border border-border/70 rounded-[3px] text-xs text-muted-foreground leading-relaxed">
                      <strong className="text-foreground">Key Finding:</strong> {s.keyFinding}
                    </div>
                  </div>

                  <div className="mt-3.5 pt-3 border-t border-border/60 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      {hasVoted ? (
                        <VFBadge variant="success" className="text-[11px] h-8 px-2.5 rounded-[4px]">
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                          {isHindi ? 'सबमिट हो गया' : 'Responded'}
                        </VFBadge>
                      ) : s.status === 'Active' ? (
                        <VFButton
                          size="sm"
                          variant="primary"
                          className="h-8 px-2.5 text-xs rounded-[4px] font-bold"
                          leftIcon={<Vote className="h-3 w-3" />}
                          onClick={() => {
                            setVoteTarget(s);
                            setVoteRating(5);
                            setVoteComment('');
                          }}
                        >
                          {isHindi ? 'प्रतिक्रिया दें' : 'Respond'}
                        </VFButton>
                      ) : null}
                      <VFButton
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          exportSurveysCsv(
                            [s],
                            `${s.id.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`,
                            s.title,
                          )
                        }
                        className="h-8 px-2.5 rounded-[4px]"
                        leftIcon={<Download className="h-3.5 w-3.5" />}
                        title="Export CSV"
                      >
                        CSV
                      </VFButton>
                      <VFButton
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(getSubsystemUrl(SUBSYSTEMS.PORTAL, `/survey/${s.id.toLowerCase()}`));
                            addNotification({
                              title: isHindi ? 'सर्वे लिंक कॉपी हुआ' : 'Survey Link Copied',
                              description: 'Shareable poll URL copied to clipboard.',
                              type: 'info',
                            });
                          } catch {
                            addNotification({
                              title: 'Clipboard Unavailable',
                              description: 'Could not copy link automatically. Please check browser permissions.',
                              type: 'warning',
                            });
                          }
                        }}
                        className="h-8 px-2.5 rounded-[4px]"
                        leftIcon={<Copy className="h-3.5 w-3.5" />}
                        title="Copy Shareable Link"
                      >
                        Link
                      </VFButton>
                      <VFButton
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedSurvey(s)}
                        className="h-8 px-3 rounded-[4px]"
                      >
                        {isHindi ? 'इनसाइट्स' : 'Insights'}
                      </VFButton>
                    </div>
                    {(canEditSurvey || canDeleteSurvey) && (
                      <div className="flex items-center gap-1.5">
                        {canEditSurvey && (
                          <VFButton
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isMutating}
                            onClick={() => void handleToggleStatus(s)}
                            className="h-8 px-2.5 rounded-[4px]"
                            leftIcon={
                              s.status === 'Active' ? (
                                <Lock className="h-3 w-3" />
                              ) : (
                                <RotateCcw className="h-3 w-3" />
                              )
                            }
                          >
                            {s.status === 'Active'
                              ? (isHindi ? 'बंद करें' : 'Close')
                              : (isHindi ? 'पुनः खोलें' : 'Reopen')}
                          </VFButton>
                        )}
                        {canDeleteSurvey && (
                          <VFButton
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isMutating}
                            onClick={() => setDeleteTarget(s)}
                            className="h-8 px-2 rounded-[4px] text-destructive hover:text-destructive"
                            title={isHindi ? 'हटाएँ' : 'Delete Survey'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </VFButton>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 2: SENTIMENT ANALYSIS & HISTORICAL ARCHIVE
          ────────────────────────────────────────────────────────────────────────── */}
      {!isFamilyView && activeTab === 'results' && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2 space-y-4">
          {/* Sentiment & NPS Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="p-3.5 rounded-[4px] border border-border/80 bg-card space-y-2.5">
              <h5 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                Stakeholder Satisfaction
              </h5>
              <div className="space-y-2 text-xs text-muted-foreground">
                <div className="flex justify-between"><span>Parents Satisfaction</span><span className="font-bold text-emerald-700 font-mono">92.4%</span></div>
                <div className="flex justify-between"><span>Student Experience</span><span className="font-bold text-emerald-700 font-mono">88.6%</span></div>
                <div className="flex justify-between"><span>Faculty Happiness</span><span className="font-bold text-emerald-700 font-mono">96.2%</span></div>
                <div className="flex justify-between"><span>Safe Environment</span><span className="font-bold text-emerald-700 font-mono">97.8%</span></div>
              </div>
            </div>

            <div className="p-3.5 rounded-[4px] border border-border/80 bg-card space-y-2.5">
              <h5 className="text-sm font-bold text-foreground flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-indigo-700" />
                Net Promoter Score (NPS)
              </h5>
              <div className="space-y-1.5 text-xs">
                <p className="text-indigo-700 font-mono font-bold text-xl">+74 NPS</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Institutional benchmark: Top decile nationwide. 82% Promoters, 14% Passive, 4% Detractors.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-[4px] border border-border/80 bg-card space-y-2.5">
              <h5 className="text-sm font-bold text-foreground flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                Recent Actions Implemented
              </h5>
              <div className="space-y-2 text-xs text-muted-foreground">
                <p>• Added 8 study carrels in library</p>
                <p>• Preet Vihar morning bus timing +10m</p>
                <p>• Added seasonal fruits in hostel tea</p>
                <p>• Upgraded Physics Lab 204 sodium lamps</p>
              </div>
            </div>
          </div>

          {/* Historical Completed Audits */}
          <div className="border border-border/80 rounded-[4px] overflow-hidden bg-card">
            <div className="p-3.5 bg-white border-b border-border/80 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  {isHindi ? 'पिछले सेशन्स के कंप्लीट सर्वे रिकॉर्ड्स' : 'Archived Surveys & Compliance Reports'}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {isHindi ? 'डाउनलोडेबल ऑडिट & इंस्टीट्यूशनल कंप्लायंस रिपोर्ट्स' : 'Past feedback surveys with verified community participation logs'}
                </p>
              </div>
              <VFBadge variant="outline" className="font-mono text-xs px-2.5 py-1 rounded-[4px]">
                {visibleArchivedRows.length} Archived Audits
              </VFBadge>
            </div>
            <VFTable containerClassName="border-0 rounded-none">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell align="center" width="3rem">#</VFTableHeaderCell>
                  <VFTableHeaderCell>{isHindi ? 'सर्वे टाइटल' : 'Survey Title'}</VFTableHeaderCell>
                  <VFTableHeaderCell>{isHindi ? 'टारगेट ऑडियंस' : 'Audience'}</VFTableHeaderCell>
                  <VFTableHeaderCell>{isHindi ? 'कंप्लीशन डेट' : 'Completion Date'}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{isHindi ? 'टोटल रिस्पॉन्स' : 'Total Responses'}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{isHindi ? 'फाइनल रेटिंग' : 'Final Rating'}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center" width="5rem">{t('col.action')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleArchivedRows.length === 0 ? (
                  <VFTableRow>
                    <VFTableCell colSpan={7} className="p-3">
                      <VFEmptyState
                        compact
                        icon={<BarChart3 className="h-5 w-5" />}
                        title={isHindi ? 'कोई आर्काइव सर्वे नहीं मिला' : 'No archived surveys found'}
                        description={
                          q
                            ? isHindi
                              ? 'आपकी खोज से मेल खाने वाला कोई आर्काइव सर्वे नहीं मिला।'
                              : 'No archived surveys match your search.'
                            : isHindi
                              ? 'पूर्ण किए गए सर्वे यहाँ दिखाई देंगे।'
                              : 'Completed surveys will appear here.'
                        }
                      />
                    </VFTableCell>
                  </VFTableRow>
                ) : (
                  visibleArchivedRows.map((a) => (
                    <VFTableRow key={a.id}>
                      <VFTableCell align="center" className="font-mono text-xs text-muted-foreground">{a.id}</VFTableCell>
                      <VFTableCell
                        truncate
                        maxWidth="280px"
                        className="font-bold text-foreground text-xs sm:text-sm"
                        title={a.title}
                      >
                        {a.title}
                      </VFTableCell>
                      <VFTableCell className="text-xs text-muted-foreground font-medium">{a.audience}</VFTableCell>
                      <VFTableCell className="font-mono text-xs text-muted-foreground">{a.completedDate}</VFTableCell>
                      <VFTableCell align="center" className="font-mono font-bold text-xs text-foreground">{a.totalResponses}</VFTableCell>
                      <VFTableCell align="center" className="font-mono font-bold text-xs text-emerald-700">{a.finalRating}</VFTableCell>
                      <VFTableCell align="center">
                        <div className="flex items-center justify-center gap-1.5">
                          <VFButton
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleDownloadArchiveSummary(a)}
                            className="h-8 rounded-[4px]"
                            leftIcon={<Download className="h-3.5 w-3.5" />}
                          >
                            CSV
                          </VFButton>
                          {canEditSurvey && (
                            <VFButton
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isMutating}
                              onClick={() => void handleToggleStatus(a.survey)}
                              className="h-8 rounded-[4px]"
                              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                            >
                              {isHindi ? 'पुनः खोलें' : 'Reopen'}
                            </VFButton>
                          )}
                          {canDeleteSurvey && (
                            <VFButton
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isMutating}
                              onClick={() => setDeleteTarget(a.survey)}
                              className="h-8 px-2 rounded-[4px] text-destructive hover:text-destructive"
                              title={isHindi ? 'हटाएँ' : 'Delete Survey'}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </VFButton>
                          )}
                        </div>
                      </VFTableCell>
                    </VFTableRow>
                  ))
                )}
              </VFTableBody>
            </VFTable>
          </div>
        </div>
      )}

      {/* ── Create Survey Dialog ── */}
      <VFDrawer
        isOpen={canCreateSurvey && isNewSurveyModalOpen}
        onClose={() => setIsNewSurveyModalOpen(false)}
        title={isHindi ? 'न्यू इंस्टीट्यूशनल सर्वे क्रिएट करें' : 'Create Institutional Survey'}
        description={isHindi ? 'टाइटल, टारगेट ऑडियंस और रिस्पॉन्स टारगेट सेट करें' : 'Configure stakeholder polling audience and deployment parameters'}
        className="max-w-md"
        bodyClassName="p-2.5 sm:p-3 space-y-2"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsNewSurveyModalOpen(false)}
              className="rounded-[4px]"
            >
              {isHindi ? 'कैंसिल' : 'Cancel'}
            </VFButton>
            <VFButton
              size="sm"
              disabled={!surveyTitle.trim() || isSubmittingSurvey}
              onClick={() => handleCreateSurvey()}
              className="rounded-[4px]"
            >
              {isSubmittingSurvey
                ? (isHindi ? 'पब्लिश हो रहा है...' : 'Publishing...')
                : (isHindi ? 'सर्वे पब्लिश करें' : 'Publish Survey')}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleCreateSurvey} className="space-y-3 py-1 text-xs">
          <VFInput
            label={isHindi ? 'सर्वे टाइटल' : 'Survey Title'}
            required
            value={surveyTitle}
            onChange={(e) => setSurveyTitle(e.target.value)}
            placeholder="e.g. Mid-Term Student Sports Facilities Survey"
          />

          <div className="grid grid-cols-2 gap-3">
            <VFSelect
              label={isHindi ? 'टारगेट ऑडियंस' : 'Target Audience'}
              size="sm"
              value={surveyAudience}
              onChange={(e) => setSurveyAudience(String(e.target.value) as InstitutionalSurvey['targetAudience'])}
              options={[
                { label: 'Parents', value: 'Parents' },
                { label: 'Students', value: 'Students' },
                { label: 'Faculty', value: 'Faculty' },
                { label: 'All Community', value: 'All Community' },
              ]}
            />
            <VFInput
              label={isHindi ? 'टारगेट रिस्पॉन्स' : 'Target Responses'}
              type="number"
              min={1}
              value={surveyTarget}
              onChange={(e) => setSurveyTarget(e.target.value)}
              placeholder="500"
            />
          </div>

          <VFInput
            label={isHindi ? 'कैटेगरी' : 'Category'}
            value={surveyCategory}
            onChange={(e) => setSurveyCategory(e.target.value)}
            placeholder="e.g. Campus Facilities & Sports"
          />
        </form>
      </VFDrawer>

      {/* ── Respond / Vote Drawer ── */}
      <VFDrawer
        isOpen={Boolean(voteTarget)}
        onClose={() => {
          if (!isVoting) setVoteTarget(null);
        }}
        title={isHindi ? 'सर्वे में अपनी राय दें' : 'Submit Survey Response'}
        description={voteTarget ? (isFamilyView ? voteTarget.title : `${voteTarget.title} · ${voteTarget.targetAudience}`) : ''}
        className="max-w-md"
        bodyClassName="p-2.5 sm:p-3 space-y-2.5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" className="rounded-[4px]" onClick={() => setVoteTarget(null)}>
              {isHindi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            <VFButton size="sm" className="rounded-[4px]" isLoading={isVoting} onClick={handleSubmitVote}>
              {isHindi ? 'सबमिट करें' : 'Submit Response'}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-2.5">
          <div className="space-y-2">
            <span className="block text-xs font-bold text-foreground">
              {isHindi ? 'आपकी रेटिंग (1–5)' : 'Your Rating (1–5)'}
            </span>
            <div className="grid grid-cols-5 gap-2">
              {[
                { n: 1, en: 'Poor', hi: 'खराब' },
                { n: 2, en: 'Fair', hi: 'सामान्य' },
                { n: 3, en: 'Good', hi: 'अच्छा' },
                { n: 4, en: 'Very Good', hi: 'बहुत अच्छा' },
                { n: 5, en: 'Excellent', hi: 'उत्कृष्ट' },
              ].map(({ n, en, hi: hiLbl }) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setVoteRating(n)}
                  className={`flex flex-col items-center justify-center rounded-[4px] border py-2 px-1 transition-colors cursor-pointer ${
                    voteRating === n
                      ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                      : 'border-border bg-white text-foreground hover:bg-muted/50'
                  }`}
                >
                  <span className="font-mono text-sm font-black">{n}</span>
                  <span className="text-[10px] font-medium truncate max-w-full">
                    {isHindi ? hiLbl : en}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <VFTextarea
            label={isHindi ? 'सुझाव / टिप्पणी (वैकल्पिक)' : 'Feedback / Comment (Optional)'}
            rows={4}
            value={voteComment}
            onChange={(e) => setVoteComment(e.target.value)}
            placeholder={isHindi ? 'अपनी राय या सुझाव लिखें...' : 'Share any brief feedback or suggestions...'}
          />
        </div>
      </VFDrawer>

      {/* ── View Survey Insights Dialog ── */}
      {!isFamilyView && selectedSurvey && (
        <VFDrawer
          isOpen={!!selectedSurvey}
          onClose={() => setSelectedSurvey(null)}
          title={selectedSurvey.title}
          description={`${selectedSurvey.id} · ${selectedSurvey.targetAudience} · Category: ${selectedSurvey.category}`}
          className="max-w-md"
          bodyClassName="p-2.5 sm:p-3 space-y-2"
          footerActions={
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setSelectedSurvey(null)}
              className="rounded-[4px]"
            >
              {isHindi ? 'क्लोज़ करें' : 'Close'}
            </VFButton>
          }
        >
          <div className="space-y-3 py-1 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 bg-white border border-border/80 rounded-[3px]">
                <span className="text-xs text-muted-foreground uppercase font-bold">Responses</span>
                <p className="font-mono text-base font-bold text-foreground mt-1">{selectedSurvey.responsesCount} Submissions</p>
              </div>
              <div className="p-3 bg-white border border-border/80 rounded-[3px]">
                <span className="text-xs text-muted-foreground uppercase font-bold">Satisfaction Score</span>
                <p className="font-mono text-base font-bold text-emerald-700 mt-1">{selectedSurvey.satisfactionScore}</p>
              </div>
            </div>

            <div className="p-3.5 bg-white border border-border/80 rounded-[3px] space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Key Stakeholder Finding:</span>
              <p className="text-xs text-foreground leading-relaxed">{selectedSurvey.keyFinding}</p>
            </div>
          </div>
        </VFDrawer>
      )}
      <VFConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!isMutating) setDeleteTarget(null);
        }}
        onConfirm={() => void handleDeleteSurvey()}
        variant="danger"
        isLoading={isMutating}
        title={isHindi ? 'सर्वे हटाएँ' : 'Delete Survey'}
        description={
          deleteTarget
            ? (isHindi
                ? `"${deleteTarget.title}" और इसकी सभी प्रतिक्रियाएँ स्थायी रूप से हटाएँ?`
                : `Permanently delete "${deleteTarget.title}" and all recorded votes?`)
            : ''
        }
        confirmLabel={isHindi ? 'हटाएँ' : 'Delete'}
        cancelLabel={isHindi ? 'रद्द करें' : 'Cancel'}
      />
    </VFPageContainer>
  );
}
