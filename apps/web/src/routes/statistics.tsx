import { useCallback, useEffect, useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  VFPageContainer,
  VFPageToolbar,
  VFCard,
  VFStatCard,
  VFButton,
  VFEmptyState,
  VFBadge,
  VFTabs,
  VFAreaChart,
  VFBarChart,
  VFPieChart,
} from '@vidyafloww/ui';
import {
  Users,
  UserCheck,
  TrendingUp,
  CreditCard,
  Award,
  School,
  Layers,
  ArrowUpRight,
  BarChart3,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import { apiClient } from '@vidyafloww/api';

export const Route = createFileRoute('/statistics')({
  component: StatisticsPage,
});

interface StatisticsPayload {
  total_students?: number;
  total_staff?: number;
  teacher_student_ratio?: string;
  daily_attendance_avg?: string;
  board_pass_rate?: string;
  monthly_trends?: Array<{ month: string; intake: number; attendance: number }>;
  wing_breakdown?: Array<{ title: string; grade: string; count: number; pct: number }>;
  attendance_summary?: {
    present_count: number;
    late_count: number;
    absent_count: number;
    latest_date: string | null;
  };
  students_summary?: {
    active_count: number;
    wings_count: number;
    sections_count: number;
    avg_per_section: number;
    male_pct: number;
    female_pct: number;
  };
  finance_summary?: {
    invoices_count: number;
    total_gross_inr: string;
    total_paid_inr: string;
    total_due_inr: string;
    realization_pct: number;
  };
  admissions_summary?: {
    total_applications: number;
    screened: number;
    approved: number;
    enrolled: number;
    conversion_rate_pct: number;
  };
  exam_summary?: {
    total_marks_logged: number;
    pass_rate_pct: number;
    distinction_count: number;
    distinction_pct: number;
    topper_count: number;
  };
  academics_summary?: {
    classes_count: number;
    sections_count: number;
    syllabus_avg_pct: number;
  };
}

function formatInrCompact(raw: string | number | null | undefined): string {
  if (raw === undefined || raw === null || raw === '') return '—';
  const num = Number(raw);
  if (!Number.isFinite(num)) return '—';
  if (num === 0) return '₹ 0';
  if (num >= 1e7) return `₹ ${(num / 1e7).toFixed(2)} Cr`;
  if (num >= 1e5) return `₹ ${(num / 1e5).toFixed(2)} L`;
  return `₹ ${num.toLocaleString('en-IN')}`;
}

function ProgressRing({
  value,
  color,
  size = 64,
  strokeWidth = 6,
  label,
}: {
  value: number;
  color: string;
  size?: number;
  strokeWidth?: number;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const half = strokeWidth / 2;
  const side = size - strokeWidth;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0 aspect-square"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <rect
          x={half}
          y={half}
          width={side}
          height={side}
          rx={3}
          fill="hsl(var(--card))"
          stroke="hsl(var(--border))"
          strokeWidth={strokeWidth}
        />
        <rect
          x={half}
          y={half}
          width={side}
          height={side}
          rx={3}
          fill="none"
          pathLength={100}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={`${clamped} 100`}
          strokeLinecap="butt"
          className="transition-all duration-500"
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xs font-bold font-mono tabular-nums text-foreground leading-none">
          {Math.round(clamped)}%
        </span>
        {label && (
          <span className="text-[9px] font-medium text-muted-foreground mt-0.5 leading-none">
            {label}
          </span>
        )}
      </div>
    </div>
  );
}

function StatisticsPage() {
  const { authStatus, activeSession } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const [stats, setStats] = useState<StatisticsPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<number>(0);

  useEffect(() => {
    document.title = t('page.statistics') + ' – AdarshFlow';
  }, [t]);

  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    const ctrl = new AbortController();
    setIsLoading(true);
    setLoadError(null);
    setStats(null);

    apiClient
      .get(API_ENDPOINTS.ANALYTICS.STATISTICS, {
        params: { session: activeSession },
        signal: ctrl.signal,
      })
      .then((res) => {
        if (ctrl.signal.aborted) return;
        const d = res.data?.data ?? res.data;
        setStats(d && typeof d === 'object' ? (d as StatisticsPayload) : {});
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        const status = (err as { status?: number } | null)?.status;
        if (status === 401) return;
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Unable to load institutional statistics.';
        setLoadError(msg);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setIsLoading(false);
      });

    return () => {
      ctrl.abort();
    };
  }, [authStatus, activeSession, refreshToken]);

  const handleRefresh = useCallback(() => {
    setRefreshToken((prev) => prev + 1);
  }, []);

  const wingColors = ['#c2410c', '#059669', '#2563eb', '#d97706'];
  const [statsTab, setStatsTab] = useState<'trends' | 'demographics' | 'performance'>('trends');

  const monthlyTrends = stats?.monthly_trends !== undefined ? stats.monthly_trends : undefined;
  const wingBreakdown =
    stats?.wing_breakdown !== undefined
      ? stats.wing_breakdown.map((w, i) => ({
          ...w,
          color: wingColors[i % wingColors.length],
        }))
      : undefined;

  const attendanceSummary = stats?.attendance_summary;
  const admissionsSummary = stats?.admissions_summary;
  const studentsSummary = stats?.students_summary;
  const financeSummary = stats?.finance_summary;
  const examSummary = stats?.exam_summary;
  const academicsSummary = stats?.academics_summary;

  const kpiCardsCount = stats
    ? [
        studentsSummary?.avg_per_section ?? stats.total_students,
        stats.teacher_student_ratio,
        financeSummary?.realization_pct ?? admissionsSummary?.conversion_rate_pct,
        stats.board_pass_rate,
      ].filter((v) => v !== undefined).length
    : 0;

  const hasVisuals = monthlyTrends !== undefined || wingBreakdown !== undefined;
  const hasDomainCards =
    attendanceSummary !== undefined ||
    admissionsSummary !== undefined ||
    studentsSummary !== undefined ||
    financeSummary !== undefined ||
    examSummary !== undefined ||
    academicsSummary !== undefined;

  const hasAnyLicensedData = kpiCardsCount > 0 || hasVisuals || hasDomainCards;

  const kpiGridColsClass =
    kpiCardsCount <= 1
      ? 'grid-cols-1'
      : kpiCardsCount === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : kpiCardsCount === 3
          ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4';

  return (
    <VFPageContainer className="h-full flex flex-col overflow-hidden gap-2 space-y-0">
      {/* Unified Header Toolbar (matches Students & workspace conventions) */}
      <VFPageToolbar className="shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-8 w-8 rounded-[4px] bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <BarChart3 className="h-4 w-4 text-primary" />
          </div>
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h1 className="text-sm font-bold text-foreground tracking-tight truncate">
              {t('page.statistics')}
            </h1>
            <VFBadge size="md" variant="outline" className="rounded-[4px] font-mono">
              {isHindi ? `सत्र ${activeSession}` : `Session ${activeSession}`}
            </VFBadge>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <VFTabs
            variant="pills"
            activeTabId={statsTab}
            onTabChange={(id) => setStatsTab(id as 'trends' | 'demographics' | 'performance')}
            items={[
              {
                id: 'trends',
                label: isHindi ? 'रुझान' : 'Trends',
                icon: <TrendingUp className="h-3.5 w-3.5" />,
              },
              {
                id: 'demographics',
                label: isHindi ? 'जनसांख्यिकी' : 'Demographics',
                icon: <Users className="h-3.5 w-3.5" />,
              },
              {
                id: 'performance',
                label: isHindi ? 'प्रदर्शन' : 'Performance',
                icon: <Award className="h-3.5 w-3.5" />,
              },
            ]}
          />
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 px-3 text-xs font-semibold rounded-[4px]"
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={handleRefresh}
            disabled={isLoading}
          >
            {isHindi ? 'रीफ्रेश' : 'Refresh'}
          </VFButton>
        </div>
      </VFPageToolbar>

      {/* Single Full-Height Content Owner */}
      <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-y-auto no-scrollbar">
        {isLoading ? (
          <div className="flex-1 min-h-0 flex flex-col gap-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 shrink-0">
              {[0, 1, 2, 3].map((idx) => (
                <VFStatCard key={idx} value="—" isLoading />
              ))}
            </div>
            <div className="flex-1 min-h-[260px] grid grid-cols-1 lg:grid-cols-12 gap-2">
              <div className="lg:col-span-7 h-full min-h-[260px] rounded-[4px] border border-border bg-white animate-pulse" />
              <div className="lg:col-span-5 h-full min-h-[260px] rounded-[4px] border border-border bg-white animate-pulse" />
            </div>
          </div>
        ) : loadError ? (
          <div className="flex-1 min-h-0 flex items-center justify-center">
            <VFEmptyState
              icon={<AlertCircle className="h-5 w-5 text-rose-600" />}
              title={isHindi ? 'आँकड़े लोड नहीं हो सके' : 'Failed to Load Statistics'}
              description={loadError}
              primaryAction={{
                label: isHindi ? 'पुनः प्रयास करें' : 'Retry',
                onClick: handleRefresh,
              }}
            />
          </div>
        ) : !hasAnyLicensedData ? (
          <div className="flex-1 min-h-0 flex items-center justify-center">
            <VFEmptyState
              icon={<BarChart3 className="h-5 w-5 text-muted-foreground" />}
              title={
                isHindi
                  ? 'इस स्कूल के लिए कोई आँकड़े मॉड्यूल सक्रिय नहीं है'
                  : 'No Analytics Modules Enabled'
              }
              description={
                isHindi
                  ? 'आपके संस्थान की वर्तमान योजना में इस पृष्ठ के लिए कोई लाइसेंस प्राप्त डेटा मॉड्यूल शामिल नहीं है।'
                  : 'Your school does not currently have any licensed data modules enabled for this statistics overview.'
              }
              primaryAction={{
                label: isHindi ? 'पुनः जाँचें' : 'Refresh',
                onClick: handleRefresh,
              }}
            />
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col gap-2">
            {/* 1. Unique Cross-Module Institutional Ratio KPIs (shown on Trends tab) */}
            {statsTab === 'trends' && kpiCardsCount > 0 && (
              <div className={`grid ${kpiGridColsClass} gap-2 shrink-0`}>
                {studentsSummary?.avg_per_section !== undefined ? (
                  <Link to="/students" className="block group focus:outline-none">
                    <VFStatCard
                      title={isHindi ? 'औसत छात्र / अनुभाग' : 'Avg Pupils / Section'}
                      value={studentsSummary.avg_per_section}
                      icon={<Users className="h-[18px] w-[18px]" />}
                      accentColor="blue"
                    />
                  </Link>
                ) : stats?.total_students !== undefined ? (
                  <Link to="/students" className="block group focus:outline-none">
                    <VFStatCard
                      title={t('students.totalStudents')}
                      value={stats.total_students.toLocaleString('en-IN')}
                      icon={<Users className="h-[18px] w-[18px]" />}
                      accentColor="blue"
                    />
                  </Link>
                ) : null}
                {stats?.teacher_student_ratio !== undefined && (
                  <Link to="/teachers" className="block group focus:outline-none">
                    <VFStatCard
                      title={isHindi ? 'टीचर-स्टूडेंट रेश्यो' : 'Teacher-Student Ratio'}
                      value={stats.teacher_student_ratio}
                      icon={<School className="h-[18px] w-[18px]" />}
                      accentColor="cyan"
                    />
                  </Link>
                )}
                {financeSummary?.realization_pct !== undefined ? (
                  <Link to="/finance" className="block group focus:outline-none">
                    <VFStatCard
                      title={isHindi ? 'शुल्क वसूली दर' : 'Fee Realization %'}
                      value={`${financeSummary.realization_pct}%`}
                      icon={<UserCheck className="h-[18px] w-[18px]" />}
                      accentColor="emerald"
                    />
                  </Link>
                ) : admissionsSummary?.conversion_rate_pct !== undefined ? (
                  <Link to="/admissions" className="block group focus:outline-none">
                    <VFStatCard
                      title={isHindi ? 'प्रवेश रूपांतरण दर' : 'Intake Conversion %'}
                      value={`${admissionsSummary.conversion_rate_pct}%`}
                      icon={<UserCheck className="h-[18px] w-[18px]" />}
                      accentColor="emerald"
                    />
                  </Link>
                ) : null}
                {stats?.board_pass_rate !== undefined && (
                  <Link
                    to="/examinations"
                    className="block group focus:outline-none"
                  >
                    <VFStatCard
                      title={isHindi ? 'एनुअल बोर्ड पास रेट' : 'Board Exam Pass Rate'}
                      value={stats.board_pass_rate}
                      icon={<Award className="h-[18px] w-[18px]" />}
                      accentColor="primary"
                    />
                  </Link>
                )}
              </div>
            )}

            {/* 2. Trends Tab: Split Area (Attendance %) + Bar (Intake Pupils) Recharts */}
            {statsTab === 'trends' && monthlyTrends !== undefined && (
              <div className="flex-1 min-h-0 flex flex-col gap-2">
                {monthlyTrends.length === 0 ? (
                  <VFCard className="flex-1 bg-slate-50 border-border/90 flex flex-col" bodyClassName="p-2 flex-1 flex items-center justify-center">
                    <VFEmptyState
                      compact
                      icon={<TrendingUp className="h-4 w-4" />}
                      title={
                        isHindi
                          ? 'मासिक ट्रेंड डेटा उपलब्ध नहीं है'
                          : 'No Monthly Trend Records'
                      }
                      description={
                        isHindi
                          ? 'इस सत्र के लिए अभी तक कोई एडमिशन या अटेंडेंस ट्रेंड डेटा दर्ज नहीं हुआ है।'
                          : 'No attendance or admissions trend records have been logged for this session yet.'
                      }
                    />
                  </VFCard>
                ) : (
                  <>
                    <div className="flex-1 min-h-[240px] grid grid-cols-1 lg:grid-cols-12 gap-2">
                      <VFCard
                        title={
                          <div className="flex items-center gap-2">
                            <TrendingUp className="h-4 w-4 text-emerald-700" />
                            <span className="font-bold text-foreground">
                              {isHindi ? 'दैनिक उपस्थिति रुझान (%)' : 'Daily Attendance Trend (%)'}
                            </span>
                          </div>
                        }
                        actions={
                          <Link to="/attendance">
                            <VFButton
                              size="sm"
                              variant="outline"
                              className="h-8 px-2.5 text-xs font-semibold rounded-[4px] gap-1"
                            >
                              <span>{isHindi ? 'अटेंडेंस' : 'Attendance'}</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </VFButton>
                          </Link>
                        }
                        className="lg:col-span-7 h-full bg-slate-50 border-border/90 flex flex-col"
                        bodyClassName="p-2 flex-1 min-h-0 flex flex-col gap-2"
                      >
                        <div className="flex-1 min-h-[220px] bg-white rounded-[4px] border border-border/60 p-2 flex flex-col">
                          <VFAreaChart
                            data={monthlyTrends}
                            xKey="month"
                            className="flex-1 !h-full min-h-[210px]"
                            dataKeys={[
                              {
                                key: 'attendance',
                                name: isHindi ? 'उपस्थिति %' : 'Attendance %',
                                color: '#059669',
                              },
                            ]}
                          />
                        </div>
                      </VFCard>

                      <VFCard
                        title={
                          <div className="flex items-center gap-2">
                            <BarChart3 className="h-4 w-4 text-primary" />
                            <span className="font-bold text-foreground">
                              {isHindi ? 'मासिक छात्र इंटेक' : 'Monthly Intake Volume'}
                            </span>
                          </div>
                        }
                        actions={
                          <Link to="/admissions">
                            <VFButton
                              size="sm"
                              variant="outline"
                              className="h-8 px-2.5 text-xs font-semibold rounded-[4px] gap-1"
                            >
                              <span>{isHindi ? 'एडमिशन्स' : 'Admissions'}</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </VFButton>
                          </Link>
                        }
                        className="lg:col-span-5 h-full bg-slate-50 border-border/90 flex flex-col"
                        bodyClassName="p-2 flex-1 min-h-0 flex flex-col gap-2"
                      >
                        <div className="flex-1 min-h-[220px] bg-white rounded-[4px] border border-border/60 p-2 flex flex-col">
                          <VFBarChart
                            data={monthlyTrends}
                            xKey="month"
                            height="100%"
                            className="flex-1 min-h-[210px]"
                            dataKeys={[
                              {
                                key: 'intake',
                                name: isHindi ? 'इंटेक' : 'Intake',
                                color: '#c2410c',
                              },
                            ]}
                          />
                        </div>
                      </VFCard>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs shrink-0">
                      <div className="p-2 rounded-[4px] bg-white border border-border/80 flex items-center justify-between">
                        <span className="text-[11px] text-muted-foreground font-semibold">
                          {isHindi ? 'पीक इंटेक' : 'Peak Intake'}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-primary">
                          {Math.max(...monthlyTrends.map((m) => m.intake))} Pupils
                        </span>
                      </div>
                      <div className="p-2 rounded-[4px] bg-white border border-border/80 flex items-center justify-between">
                        <span className="text-[11px] text-muted-foreground font-semibold">
                          {isHindi ? 'औसत उपस्थिति' : 'Avg Attendance'}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-emerald-700">
                          {stats?.daily_attendance_avg ?? '—'}
                        </span>
                      </div>
                      <div className="p-2 rounded-[4px] bg-white border border-border/80 flex items-center justify-between">
                        <span className="text-[11px] text-muted-foreground font-semibold">
                          {isHindi ? 'लेटेस्ट सिंक' : 'Latest Sync'}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-blue-700">
                          {attendanceSummary?.latest_date ?? (isHindi ? 'सिंक नहीं' : 'Not Synced')}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* 3. Demographics Tab: Side-by-side Wing Donut + Gender Split + Academics Ring */}
            {statsTab === 'demographics' && (hasVisuals || studentsSummary !== undefined || academicsSummary !== undefined) && (
              <div className="flex-1 min-h-0 flex flex-col gap-2">
                <div className="flex-1 min-h-[240px] grid grid-cols-1 lg:grid-cols-12 gap-2">
                  {wingBreakdown !== undefined && (
                    <VFCard
                      title={
                        <div className="flex items-center gap-2">
                          <Layers className="h-4 w-4 text-blue-700" />
                          <span className="font-bold text-foreground">
                            {isHindi ? 'विंग स्टूडेंट एनरोलमेंट' : 'Enrollment by Academic Wing'}
                          </span>
                        </div>
                      }
                      actions={
                        <Link to="/students">
                          <VFButton
                            size="sm"
                            variant="outline"
                            className="h-8 px-2.5 text-xs font-semibold rounded-[4px] gap-1"
                          >
                            <span>{isHindi ? 'स्टूडेंट्स' : 'Students'}</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </VFButton>
                        </Link>
                      }
                      className={`${studentsSummary !== undefined ? 'lg:col-span-7' : 'lg:col-span-12'} h-full bg-slate-50 border-border/90 flex flex-col`}
                      bodyClassName="p-2 flex-1 min-h-0 flex flex-col justify-center"
                    >
                      {wingBreakdown.length === 0 ? (
                        <VFEmptyState
                          compact
                          icon={<Layers className="h-4 w-4" />}
                          title={isHindi ? 'विंग डेटा उपलब्ध नहीं है' : 'No Academic Wing Data'}
                          description={
                            isHindi
                              ? 'विंग वितरण डेटा उपलब्ध नहीं है।'
                              : 'No academic wing enrollment data available yet.'
                          }
                        />
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-[156px_1fr] gap-2 items-center bg-white rounded-[4px] border border-border/60 p-2">
                          <VFPieChart
                            height={156}
                            innerRadius={44}
                            outerRadius={66}
                            centerValue={
                              stats?.total_students !== undefined
                                ? stats.total_students.toLocaleString('en-IN')
                                : wingBreakdown.reduce((acc, w) => acc + w.count, 0)
                            }
                            centerLabel={isHindi ? 'छात्र' : 'Pupils'}
                            data={wingBreakdown.map((w) => ({
                              name: w.title,
                              value: w.count,
                              color: w.color,
                            }))}
                          />
                          <div className="space-y-1.5 min-w-0">
                            {wingBreakdown.map((item, idx) => (
                              <div
                                key={idx}
                                className="p-1.5 px-2 rounded-[4px] border border-border/60 bg-slate-50/70 flex items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                                    style={{ backgroundColor: item.color }}
                                  />
                                  <span className="text-xs font-semibold text-foreground truncate">
                                    {item.title}
                                  </span>
                                  <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                                    ({item.grade})
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                                  <span className="text-xs font-bold text-foreground">
                                    {item.count}
                                  </span>
                                  <span className="text-[10px] text-muted-foreground w-9 text-right">
                                    {item.pct}%
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </VFCard>
                  )}

                  {studentsSummary !== undefined && (
                    <VFCard
                      title={
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4 text-primary" />
                          <span className="font-bold text-foreground">
                            {isHindi ? 'जेंडर अनुपात & क्षमता' : 'Gender Split & Density'}
                          </span>
                        </div>
                      }
                      actions={
                        <Link to="/students">
                          <VFButton
                            size="sm"
                            variant="outline"
                            className="h-8 px-2.5 text-xs font-semibold rounded-[4px] gap-1"
                          >
                            <span>{isHindi ? 'डायरेक्टरी' : 'Directory'}</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </VFButton>
                        </Link>
                      }
                      className={`${wingBreakdown !== undefined ? 'lg:col-span-5' : 'lg:col-span-12'} h-full bg-slate-50 border-border/90 flex flex-col`}
                      bodyClassName="p-2 flex-1 min-h-0 flex flex-col justify-between space-y-2"
                    >
                      <div className="grid grid-cols-[132px_1fr] gap-2 items-center bg-white rounded-[4px] border border-border/60 p-2">
                        <VFPieChart
                          height={132}
                          innerRadius={38}
                          outerRadius={56}
                          centerValue={studentsSummary.active_count}
                          centerLabel={isHindi ? 'सक्रिय' : 'Active'}
                          data={[
                            { name: isHindi ? 'छात्र (M)' : 'Male', value: studentsSummary.male_pct, color: '#2563eb' },
                            { name: isHindi ? 'छात्राएँ (F)' : 'Female', value: studentsSummary.female_pct, color: '#c2410c' },
                          ]}
                        />
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center justify-between text-xs p-1.5 rounded-[4px] border border-border/60 bg-slate-50/70">
                            <span className="flex items-center gap-1.5 font-semibold text-foreground">
                              <span className="h-2.5 w-2.5 rounded-[2px] bg-blue-600 shrink-0" />
                              {isHindi ? 'छात्र (M)' : 'Male'}
                            </span>
                            <span className="font-mono font-bold tabular-nums text-foreground">
                              {studentsSummary.male_pct}%
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs p-1.5 rounded-[4px] border border-border/60 bg-slate-50/70">
                            <span className="flex items-center gap-1.5 font-semibold text-foreground">
                              <span className="h-2.5 w-2.5 rounded-[2px] bg-primary shrink-0" />
                              {isHindi ? 'छात्राएँ (F)' : 'Female'}
                            </span>
                            <span className="font-mono font-bold tabular-nums text-foreground">
                              {studentsSummary.female_pct}%
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="p-1.5 rounded-[4px] bg-white border border-border/60">
                          <span className="text-[10px] text-muted-foreground font-semibold block">
                            {isHindi ? 'विंग्स' : 'Wings'}
                          </span>
                          <span className="font-mono font-bold tabular-nums text-sm text-foreground">
                            {studentsSummary.wings_count}
                          </span>
                        </div>
                        <div className="p-1.5 rounded-[4px] bg-white border border-border/60">
                          <span className="text-[10px] text-muted-foreground font-semibold block">
                            {isHindi ? 'सेक्शन्स' : 'Sections'}
                          </span>
                          <span className="font-mono font-bold tabular-nums text-sm text-foreground">
                            {studentsSummary.sections_count}
                          </span>
                        </div>
                        <div className="p-1.5 rounded-[4px] bg-white border border-border/60">
                          <span className="text-[10px] text-muted-foreground font-semibold block">
                            {isHindi ? 'औसत/सेक' : 'Avg/Sec'}
                          </span>
                          <span className="font-mono font-bold tabular-nums text-sm text-blue-700">
                            {studentsSummary.avg_per_section}
                          </span>
                        </div>
                      </div>
                    </VFCard>
                  )}
                </div>

                {academicsSummary !== undefined && (
                  <VFCard
                    title={
                      <div className="flex items-center gap-2">
                        <School className="h-4 w-4 text-primary" />
                        <span className="font-bold text-foreground">
                          {isHindi ? 'एकेडमिक ऑपरेशन्स' : 'Academics & Operations'}
                        </span>
                      </div>
                    }
                    actions={
                      <Link to="/academics">
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-8 px-2.5 text-xs font-semibold rounded-[4px] gap-1"
                        >
                          <span>{isHindi ? 'क्लासेज' : 'Academics'}</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </VFButton>
                      </Link>
                    }
                    className="bg-slate-50 border-border/90"
                    bodyClassName="p-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-2 items-center bg-white rounded-[4px] border border-border/60 p-2">
                      <div className="flex items-center gap-2.5 pr-2">
                        <ProgressRing
                          value={academicsSummary.syllabus_avg_pct}
                          color="#059669"
                          size={64}
                          strokeWidth={6}
                          label={isHindi ? 'पेसिंग' : 'Syllabus'}
                        />
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-foreground block">
                            {isHindi ? 'पाठ्यक्रम प्रगति' : 'Syllabus Pacing'}
                          </span>
                          <span className="text-[11px] font-mono text-muted-foreground">
                            {isHindi ? 'सक्रिय सत्र' : `AY ${activeSession}`}
                          </span>
                        </div>
                      </div>
                      <div className={`grid ${stats?.total_staff !== undefined ? 'grid-cols-3' : 'grid-cols-2'} gap-2 text-center`}>
                        <div className="p-2 rounded-[4px] bg-slate-50/70 border border-border/60">
                          <span className="text-[10px] text-muted-foreground font-semibold block">
                            {isHindi ? 'क्लासेज' : 'Classes'}
                          </span>
                          <span className="font-mono font-bold tabular-nums text-primary text-sm">
                            {academicsSummary.classes_count}
                          </span>
                        </div>
                        <div className="p-2 rounded-[4px] bg-slate-50/70 border border-border/60">
                          <span className="text-[10px] text-muted-foreground font-semibold block">
                            {isHindi ? 'सेक्शन्स' : 'Sections'}
                          </span>
                          <span className="font-mono font-bold tabular-nums text-foreground text-sm">
                            {academicsSummary.sections_count}
                          </span>
                        </div>
                        {stats?.total_staff !== undefined && (
                          <div className="p-2 rounded-[4px] bg-slate-50/70 border border-border/60">
                            <span className="text-[10px] text-muted-foreground font-semibold block">
                              {isHindi ? 'फैकल्टी' : 'Faculty'}
                            </span>
                            <span className="font-mono font-bold tabular-nums text-foreground text-sm">
                              {stats.total_staff}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </VFCard>
                )}
              </div>
            )}

            {/* 4. Performance Tab: Funnel Bar Chart + Realization Donut + Exam Progress Rings */}
            {hasDomainCards && statsTab === 'performance' && (
              <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                {/* Admissions & Intake Funnel */}
                {admissionsSummary !== undefined && (
                  <VFCard
                    title={
                      <div className="flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-primary" />
                        <span className="font-bold text-foreground">
                          {isHindi ? 'एडमिशन्स & इंटेक' : 'Admissions & Intake'}
                        </span>
                      </div>
                    }
                    actions={
                      <Link to="/admissions">
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-8 px-2.5 text-xs font-semibold rounded-[4px] gap-1"
                        >
                          <span>{isHindi ? 'एडमिशन्स' : 'Admissions'}</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </VFButton>
                      </Link>
                    }
                    className="h-full bg-slate-50 border-border/90 flex flex-col"
                    bodyClassName="p-2 flex-1 min-h-0 flex flex-col justify-between space-y-2"
                  >
                    <div className="flex-1 min-h-[160px] bg-white rounded-[4px] border border-border/60 p-2 flex flex-col">
                      <VFBarChart
                        height="100%"
                        className="flex-1 min-h-[150px]"
                        xKey="stage"
                        data={[
                          {
                            stage: isHindi ? 'आवेदन' : 'Intake',
                            count: admissionsSummary.total_applications,
                          },
                          {
                            stage: isHindi ? 'स्क्रीनिंग' : 'Screened',
                            count: admissionsSummary.screened,
                          },
                          {
                            stage: isHindi ? 'स्वीकृत' : 'Admitted',
                            count: admissionsSummary.approved + admissionsSummary.enrolled,
                          },
                        ]}
                        dataKeys={[
                          {
                            key: 'count',
                            name: isHindi ? 'संख्या' : 'Applicants',
                            color: '#c2410c',
                          },
                        ]}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 p-2 rounded-[4px] bg-white border border-border/60">
                      <div className="flex items-center gap-2">
                        <ProgressRing
                          value={admissionsSummary.conversion_rate_pct}
                          color="#c2410c"
                          size={44}
                          strokeWidth={5}
                        />
                        <div>
                          <span className="text-[11px] font-bold text-foreground block">
                            {isHindi ? 'कन्वर्जन दर' : 'Conversion Rate'}
                          </span>
                          <span className="text-[10px] font-mono text-muted-foreground">
                            {admissionsSummary.approved + admissionsSummary.enrolled} / {admissionsSummary.total_applications}
                          </span>
                        </div>
                      </div>
                      <VFBadge variant="outline" className="rounded-[4px] font-mono text-[10px]">
                        AY {activeSession}
                      </VFBadge>
                    </div>
                  </VFCard>
                )}

                {/* Fee Ledgers & Realization Donut */}
                {financeSummary !== undefined && (
                  <VFCard
                    title={
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-4 w-4 text-emerald-700" />
                        <span className="font-bold text-foreground">
                          {isHindi ? 'फीस लेजर & कलेक्शन' : 'Fee Ledgers & Finance'}
                        </span>
                      </div>
                    }
                    actions={
                      <Link to="/finance">
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-8 px-2.5 text-xs font-semibold rounded-[4px] gap-1"
                        >
                          <span>{isHindi ? 'फीस लेजर' : 'Fee Ledgers'}</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </VFButton>
                      </Link>
                    }
                    className="bg-slate-50 border-border/90 flex flex-col"
                    bodyClassName="p-2 flex-1 flex flex-col justify-between space-y-2"
                  >
                    <div className="grid grid-cols-[128px_1fr] gap-2 items-center bg-white rounded-[4px] border border-border/60 p-2 flex-1">
                      <VFPieChart
                        height={128}
                        innerRadius={36}
                        outerRadius={54}
                        centerValue={`${financeSummary.realization_pct}%`}
                        centerLabel={isHindi ? 'वसूली' : 'Realized'}
                        data={[
                          {
                            name: isHindi ? 'कलेक्शन' : 'Realized',
                            value: Math.max(0, Number(financeSummary.total_paid_inr) || 0),
                            color: '#059669',
                          },
                          {
                            name: isHindi ? 'बकाया' : 'Due',
                            value: Math.max(0, Number(financeSummary.total_due_inr) || 0),
                            color: '#d97706',
                          },
                        ]}
                      />
                      <div className="space-y-1.5 min-w-0">
                        <div className="p-1.5 rounded-[4px] border border-border/60 bg-slate-50/70">
                          <span className="text-[10px] text-muted-foreground font-semibold flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-[2px] bg-emerald-600 shrink-0" />
                            {isHindi ? 'कलेक्शन' : 'Realized'}
                          </span>
                          <span className="font-mono font-bold tabular-nums text-xs text-emerald-700 block">
                            {formatInrCompact(financeSummary.total_paid_inr)}
                          </span>
                        </div>
                        <div className="p-1.5 rounded-[4px] border border-border/60 bg-slate-50/70">
                          <span className="text-[10px] text-muted-foreground font-semibold flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-[2px] bg-amber-600 shrink-0" />
                            {isHindi ? 'बकाया' : 'Outstanding'}
                          </span>
                          <span className="font-mono font-bold tabular-nums text-xs text-amber-700 block">
                            {formatInrCompact(financeSummary.total_due_inr)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-center">
                      <div className="p-1.5 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground font-semibold block">
                          {isHindi ? 'टारगेट' : 'Assessed'}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-xs text-foreground">
                          {formatInrCompact(financeSummary.total_gross_inr)}
                        </span>
                      </div>
                      <div className="p-1.5 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground font-semibold block">
                          {isHindi ? 'चालान' : 'Invoices'}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-xs text-foreground">
                          {financeSummary.invoices_count}
                        </span>
                      </div>
                    </div>
                  </VFCard>
                )}

                {/* Examinations & Standings Rings */}
                {examSummary !== undefined && (
                  <VFCard
                    title={
                      <div className="flex items-center gap-2">
                        <Award className="h-4 w-4 text-amber-700" />
                        <span className="font-bold text-foreground">
                          {isHindi ? 'बोर्ड रिजल्ट्स & एग्जाम्स' : 'Examinations & Standings'}
                        </span>
                      </div>
                    }
                    actions={
                      <Link to="/examinations">
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-8 px-2.5 text-xs font-semibold rounded-[4px] gap-1"
                        >
                          <span>{isHindi ? 'एग्जाम्स' : 'Exams'}</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </VFButton>
                      </Link>
                    }
                    className="bg-slate-50 border-border/90 flex flex-col"
                    bodyClassName="p-2 flex-1 flex flex-col justify-between space-y-2"
                  >
                    <div className="grid grid-cols-2 gap-2 bg-white rounded-[4px] border border-border/60 p-2 flex-1 items-center justify-items-center">
                      <div className="flex flex-col items-center gap-1">
                        <ProgressRing
                          value={examSummary.pass_rate_pct}
                          color="#059669"
                          size={72}
                          strokeWidth={7}
                        />
                        <span className="text-[11px] font-semibold text-foreground">
                          {isHindi ? 'पास दर' : 'Pass Rate'}
                        </span>
                      </div>
                      <div className="flex flex-col items-center gap-1">
                        <ProgressRing
                          value={examSummary.distinction_pct}
                          color="#d97706"
                          size={72}
                          strokeWidth={7}
                        />
                        <span className="text-[11px] font-semibold text-foreground">
                          {isHindi ? 'डिस्टिंक्शन' : 'Honors ≥75%'}
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-center">
                      <div className="p-1.5 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground font-semibold block">
                          {isHindi ? 'मूल्यांकित अंक' : 'Marks Logged'}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-xs text-foreground">
                          {examSummary.total_marks_logged}
                        </span>
                      </div>
                      <div className="p-1.5 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground font-semibold block">
                          {isHindi ? 'रैंकर्स (90%+)' : 'Top 90%+'}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-xs text-emerald-700">
                          {examSummary.topper_count}
                        </span>
                      </div>
                    </div>
                  </VFCard>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </VFPageContainer>
  );
}
