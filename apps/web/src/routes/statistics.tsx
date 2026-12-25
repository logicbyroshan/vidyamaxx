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
import { SUBSYSTEMS, getSubsystemUrl, API_ENDPOINTS } from '@vidyafloww/constants';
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

function StatisticsPage() {
  const { activeSession } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const [stats, setStats] = useState<StatisticsPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<number>(0);

  useEffect(() => {
    document.title = t('page.statistics') + ' – VidyaFloww';
  }, [t]);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    setStats(null);

    apiClient
      .get(API_ENDPOINTS.ANALYTICS.STATISTICS, {
        params: { session: activeSession },
      })
      .then((res) => {
        if (cancelled) return;
        const d = res.data?.data ?? res.data;
        setStats(d && typeof d === 'object' ? (d as StatisticsPayload) : {});
      })
      .catch((err) => {
        if (cancelled) return;
        const msg =
          err instanceof Error && err.message
            ? err.message
            : isHindi
              ? 'संस्थान के आँकड़े लोड करने में समस्या आई।'
              : 'Unable to load institutional statistics.';
        setLoadError(msg);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSession, refreshToken, isHindi]);

  const handleRefresh = useCallback(() => {
    setRefreshToken((prev) => prev + 1);
  }, []);

  const wingColors = ['#3b82f6', '#06b6d4', '#10b981', '#f59e0b'];

  const monthlyTrends = stats?.monthly_trends !== undefined ? stats.monthly_trends.slice(0, 6) : undefined;
  const wingBreakdown =
    stats?.wing_breakdown !== undefined
      ? stats.wing_breakdown.map((w, i) => ({
          ...w,
          color: wingColors[i % wingColors.length],
        }))
      : undefined;

  const maxIntake =
    monthlyTrends && monthlyTrends.length > 0
      ? Math.max(10, ...monthlyTrends.map((m) => m.intake))
      : 10;

  const attendanceSummary = stats?.attendance_summary;
  const admissionsSummary = stats?.admissions_summary;
  const studentsSummary = stats?.students_summary;
  const financeSummary = stats?.finance_summary;
  const examSummary = stats?.exam_summary;
  const academicsSummary = stats?.academics_summary;

  const kpiCardsCount = stats
    ? [
        stats.total_students,
        stats.teacher_student_ratio,
        stats.daily_attendance_avg,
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

  const visualsColClass = (isPrimary: boolean) => {
    if (monthlyTrends !== undefined && wingBreakdown !== undefined) {
      return isPrimary ? 'lg:col-span-7' : 'lg:col-span-5';
    }
    return 'lg:col-span-12';
  };

  return (
    <VFPageContainer className="overflow-hidden gap-3 space-y-0">
      {/* Unified Header Toolbar (matches Students & workspace conventions) */}
      <VFPageToolbar className="shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-[4px] bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <BarChart3 className="h-4 w-4 text-primary" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-sm font-bold text-foreground tracking-tight truncate">
                {t('page.statistics')}
              </h1>
              <VFBadge variant="outline" className="rounded-[4px] font-mono text-[10px]">
                {isHindi ? `सत्र ${activeSession}` : `Session ${activeSession}`}
              </VFBadge>
            </div>
            <p className="text-[11px] text-muted-foreground truncate">
              {isHindi
                ? 'लाइसेंस प्राप्त मॉड्यूल के लाइव संस्थान आँकड़े'
                : 'Live institutional telemetry for licensed modules'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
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

      {/* Single Scrollable Content Owner */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3.5 pr-0.5">
        {isLoading ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              {[0, 1, 2, 3].map((idx) => (
                <VFStatCard key={idx} value="—" isLoading className="min-h-[82px]" />
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
              <div className="lg:col-span-7 h-64 rounded-[4px] border border-border bg-white animate-pulse" />
              <div className="lg:col-span-5 h-64 rounded-[4px] border border-border bg-white animate-pulse" />
            </div>
          </>
        ) : loadError ? (
          <VFEmptyState
            icon={<AlertCircle className="h-5 w-5 text-rose-600" />}
            title={isHindi ? 'आँकड़े लोड नहीं हो सके' : 'Failed to Load Statistics'}
            description={loadError}
            primaryAction={{
              label: isHindi ? 'पुनः प्रयास करें' : 'Retry',
              onClick: handleRefresh,
            }}
          />
        ) : !hasAnyLicensedData ? (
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
        ) : (
          <>
            {/* 1. Top Executive KPI Metric Cards (only for licensed domains returned by API) */}
            {kpiCardsCount > 0 && (
              <div className={`grid ${kpiGridColsClass} gap-3.5`}>
                {stats?.total_students !== undefined && (
                  <Link to="/students" className="block group focus:outline-none">
                    <VFStatCard
                      title={t('students.totalStudents')}
                      value={stats.total_students.toLocaleString('en-IN')}
                      icon={<Users className="h-[18px] w-[18px]" />}
                      trend="up"
                      trendLabel={`Session ${activeSession}`}
                      accentColor="blue"
                      className="group-hover:border-slate-300 transition-colors"
                    />
                  </Link>
                )}
                {stats?.teacher_student_ratio !== undefined && (
                  <Link to="/teachers" className="block group focus:outline-none">
                    <VFStatCard
                      title={isHindi ? 'टीचर-स्टूडेंट रेश्यो' : 'Teacher-Student Ratio'}
                      value={stats.teacher_student_ratio}
                      icon={<School className="h-[18px] w-[18px]" />}
                      trend="neutral"
                      trendLabel="Live Staff Ratio"
                      accentColor="cyan"
                      className="group-hover:border-slate-300 transition-colors"
                    />
                  </Link>
                )}
                {stats?.daily_attendance_avg !== undefined && (
                  <Link to="/attendance" className="block group focus:outline-none">
                    <VFStatCard
                      title={isHindi ? 'डेली एवरेज अटेंडेंस' : 'Daily Attendance Avg'}
                      value={stats.daily_attendance_avg}
                      icon={<UserCheck className="h-[18px] w-[18px]" />}
                      trend="up"
                      trendLabel="Live Attendance Feed"
                      accentColor="emerald"
                      className="group-hover:border-slate-300 transition-colors"
                    />
                  </Link>
                )}
                {stats?.board_pass_rate !== undefined && (
                  <a
                    href={getSubsystemUrl(SUBSYSTEMS.EXAMINATIONS)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block group focus:outline-none"
                  >
                    <VFStatCard
                      title={isHindi ? 'एनुअल बोर्ड पास रेट' : 'Board Exam Pass Rate'}
                      value={stats.board_pass_rate}
                      icon={<Award className="h-[18px] w-[18px]" />}
                      trend="up"
                      trendLabel="From Exam Marks Ledger"
                      accentColor="primary"
                      className="group-hover:border-slate-300 transition-colors"
                    />
                  </a>
                )}
              </div>
            )}

            {/* 2. Primary Analytical Visuals: Trajectory Chart + Wing Breakdown */}
            {hasVisuals && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                {/* Trajectory Visual (requires attendance + admissions modules) */}
                {monthlyTrends !== undefined && (
                  <div className={visualsColClass(true)}>
                    <VFCard
                      title={
                        <div className="flex items-center gap-2">
                          <TrendingUp className="h-4 w-4 text-emerald-700" />
                          <span className="font-bold text-foreground">
                            {isHindi ? 'अटेंडेंस & एडमिशन ट्रेंड्स' : 'Attendance & Intake Trajectory'}
                          </span>
                        </div>
                      }
                      actions={
                        <div className="flex items-center gap-1.5">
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
                          <a
                            href={getSubsystemUrl(SUBSYSTEMS.ADMISSIONS)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <VFButton
                              size="sm"
                              variant="outline"
                              className="h-8 px-2.5 text-xs font-semibold rounded-[4px] gap-1"
                            >
                              <span>{isHindi ? 'एडमिशन्स' : 'Admissions'}</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </VFButton>
                          </a>
                        </div>
                      }
                      className="bg-slate-50 border-border/90 h-full flex flex-col"
                      bodyClassName="p-3.5 flex-1 flex flex-col justify-between space-y-3"
                    >
                      {monthlyTrends.length === 0 ? (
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
                      ) : (
                        <>
                          {/* Visual Track */}
                          <div className="space-y-2 pt-1 flex-1 flex flex-col justify-between">
                            <div className="flex items-center justify-between text-xs pb-1 border-b border-slate-200">
                              <div className="flex items-center gap-4">
                                <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                                  <span className="h-2.5 w-2.5 rounded-[2px] bg-primary" />
                                  {isHindi ? 'इंटेक (छात्र)' : 'Intake (Pupils)'}
                                </span>
                                <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                                  <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-400" />
                                  {isHindi ? 'दैनिक उपस्थिति (%)' : 'Daily Attendance (%)'}
                                </span>
                              </div>
                              <span className="text-[11px] font-mono text-muted-foreground">
                                Session AY {activeSession}
                              </span>
                            </div>

                            {/* Trajectory Bars with % INSIDE the attendance bars only */}
                            <div className="grid grid-cols-6 gap-2 sm:gap-3 items-stretch pt-2 flex-1 min-h-[170px]">
                              {monthlyTrends.map((m, idx) => {
                                const intakeHeight =
                                  m.intake > 0
                                    ? Math.max(8, Math.round((m.intake / maxIntake) * 100))
                                    : 2;
                                const attHeight =
                                  m.attendance > 0
                                    ? Math.max(16, Math.round(Math.min(100, m.attendance)))
                                    : 2;
                                return (
                                  <div
                                    key={idx}
                                    className="flex flex-col items-center justify-end h-full gap-1.5 group/bar"
                                  >
                                    <div className="w-full flex items-end justify-center gap-1.5 flex-1 min-h-[150px] bg-white rounded-[4px] p-1.5 border border-border/60">
                                      {/* Intake Bar */}
                                      <div
                                        style={{ height: `${intakeHeight}%` }}
                                        className="w-1/2 bg-gradient-to-t from-orange-600 to-primary rounded-t-[2px] transition-all duration-300 group-hover/bar:brightness-110 shadow-xs"
                                        title={`Intake: ${m.intake} Pupils`}
                                      />
                                      {/* Attendance Bar with % INSIDE the bar */}
                                      <div
                                        style={{ height: `${attHeight}%` }}
                                        className="w-1/2 bg-gradient-to-t from-emerald-700 to-emerald-500 rounded-t-[2px] transition-all duration-300 group-hover/bar:brightness-110 shadow-xs flex flex-col items-center justify-start pt-1 overflow-hidden"
                                        title={`Attendance: ${m.attendance}%`}
                                      >
                                        {m.attendance > 0 && (
                                          <span className="text-[9px] font-mono font-extrabold text-white leading-none select-none tracking-tight whitespace-nowrap">
                                            {Math.round(m.attendance)}%
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <span className="text-xs font-bold font-mono text-foreground shrink-0">
                                      {m.month}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Quick Metrics Footer */}
                          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-xs">
                            <div className="p-2 rounded-[4px] bg-white border border-slate-200 text-center">
                              <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                                {isHindi ? 'पीक इंटेक' : 'Peak Intake'}
                              </span>
                              <span className="font-mono font-extrabold text-primary text-xs sm:text-sm">
                                {Math.max(...monthlyTrends.map((m) => m.intake))} Pupils
                              </span>
                            </div>
                            <div className="p-2 rounded-[4px] bg-white border border-slate-200 text-center">
                              <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                                {isHindi ? 'औसत उपस्थिति' : 'Avg Attendance'}
                              </span>
                              <span className="font-mono font-extrabold text-emerald-700 text-xs sm:text-sm">
                                {stats?.daily_attendance_avg ?? '—'}
                              </span>
                            </div>
                            <div className="p-2 rounded-[4px] bg-white border border-slate-200 text-center">
                              <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                                {isHindi ? 'लेटेस्ट सिंक' : 'Latest Sync'}
                              </span>
                              <span className="font-mono font-extrabold text-blue-700 text-xs sm:text-sm">
                                {attendanceSummary?.latest_date ?? (isHindi ? 'सिंक नहीं' : 'Not Synced')}
                              </span>
                            </div>
                          </div>
                        </>
                      )}
                    </VFCard>
                  </div>
                )}

                {/* Wing Enrollment Distribution (requires students module) */}
                {wingBreakdown !== undefined && (
                  <div className={visualsColClass(false)}>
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
                      className="bg-slate-50 border-border/90 h-full flex flex-col"
                      bodyClassName="p-3.5 flex-1 flex flex-col justify-between space-y-3"
                    >
                      {/* Segmented Stack */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-foreground">
                            {isHindi ? 'क्षमता आवंटन' : 'Capacity Allocation'}
                          </span>
                          <span className="font-mono font-extrabold text-primary">
                            {stats?.total_students !== undefined
                              ? `${stats.total_students.toLocaleString('en-IN')} Pupils`
                              : '—'}
                          </span>
                        </div>
                        <div className="h-3 w-full bg-slate-100 rounded-[4px] overflow-hidden flex gap-0.5 p-0.5 border border-slate-200">
                          {wingBreakdown.map((w, idx) => (
                            <div
                              key={idx}
                              style={{ width: `${w.pct}%`, backgroundColor: w.color }}
                              className="h-full rounded-[1px]"
                              title={`${w.title}: ${w.count} (${w.pct}%)`}
                            />
                          ))}
                        </div>
                      </div>

                      {/* Wing Tiles List */}
                      <div className="space-y-1.5">
                        {wingBreakdown.length === 0 ? (
                          <VFEmptyState
                            compact
                            icon={<Layers className="h-4 w-4" />}
                            title={
                              isHindi
                                ? 'विंग डेटा उपलब्ध नहीं है'
                                : 'No Academic Wing Data'
                            }
                            description={
                              isHindi
                                ? 'विंग वितरण डेटा उपलब्ध नहीं है।'
                                : 'No academic wing enrollment data available yet.'
                            }
                          />
                        ) : (
                          wingBreakdown.map((item, idx) => (
                            <div
                              key={idx}
                              className="p-2 px-2.5 rounded-[4px] border border-border/70 bg-white flex items-center justify-between gap-2 hover:border-border transition-colors"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                                  style={{ backgroundColor: item.color }}
                                />
                                <span className="text-xs font-bold text-foreground truncate">
                                  {item.title}
                                </span>
                                <span className="text-[10px] text-muted-foreground font-mono">
                                  ({item.grade})
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 font-mono">
                                <span className="text-xs font-extrabold text-foreground">
                                  {item.count}
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                  ({item.pct}%)
                                </span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      {studentsSummary !== undefined && (
                        <div className="p-2 rounded-[4px] bg-white border border-slate-200 flex items-center justify-between text-xs">
                          <span className="text-muted-foreground font-medium">
                            {isHindi ? 'क्लास सेक्शन अनुपात:' : 'Class Section Ratio:'}
                          </span>
                          <span className="font-mono font-bold text-foreground">
                            {studentsSummary.avg_per_section} Pupils / Section
                          </span>
                        </div>
                      )}
                    </VFCard>
                  </div>
                )}
              </div>
            )}

            {/* 3. Dedicated Domain Operational Sections (only for licensed modules) */}
            {hasDomainCards && (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {/* 1. ATTENDANCE REGISTER */}
                {attendanceSummary !== undefined && (
                  <VFCard
                    title={
                      <div className="flex items-center gap-2">
                        <UserCheck className="h-4 w-4 text-emerald-700" />
                        <span className="font-bold text-foreground">
                          {isHindi ? 'अटेंडेंस रजिस्टर' : 'Attendance Register'}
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
                    className="bg-slate-50 border-border/90 hover:border-emerald-500/40 transition-colors"
                    bodyClassName="p-3.5 space-y-3"
                  >
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'उपस्थिति' : 'Present'}
                        </span>
                        <span className="font-mono font-extrabold text-emerald-700 text-sm">
                          {attendanceSummary.present_count}
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          {stats?.daily_attendance_avg !== undefined
                            ? `${stats.daily_attendance_avg} avg`
                            : '—'}
                        </span>
                      </div>
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'विलंबित' : 'Late'}
                        </span>
                        <span className="font-mono font-extrabold text-amber-700 text-sm">
                          {attendanceSummary.late_count}
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          Latest Day
                        </span>
                      </div>
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'अनुपस्थित' : 'Absent'}
                        </span>
                        <span className="font-mono font-extrabold text-rose-700 text-sm">
                          {attendanceSummary.absent_count}
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          Exceptions
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-border/50 text-muted-foreground">
                      <span>
                        {stats?.total_staff !== undefined ? (
                          <>
                            {isHindi ? 'सक्रिय स्टाफ: ' : 'Active Staff: '}
                            <strong className="text-foreground font-mono">
                              {stats.total_staff}
                            </strong>
                          </>
                        ) : (
                          isHindi ? 'दैनिक उपस्थिति लॉग' : 'Daily Attendance Log'
                        )}
                      </span>
                      <span className="text-emerald-700 font-semibold font-mono">
                        {attendanceSummary.latest_date ?? 'Live Sync'}
                      </span>
                    </div>
                  </VFCard>
                )}

                {/* 2. ADMISSIONS & INTAKE */}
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
                      <a
                        href={getSubsystemUrl(SUBSYSTEMS.ADMISSIONS)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-8 px-2.5 text-xs font-semibold rounded-[4px] gap-1"
                        >
                          <span>{isHindi ? 'एडमिशन्स' : 'Admissions'}</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </VFButton>
                      </a>
                    }
                    className="bg-slate-50 border-border/90 hover:border-slate-300 transition-colors"
                    bodyClassName="p-3.5 space-y-3"
                  >
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'आवेदन' : 'Intake'}
                        </span>
                        <span className="font-mono font-extrabold text-primary text-sm">
                          {admissionsSummary.total_applications}
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          {activeSession}
                        </span>
                      </div>
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'स्क्रीनिंग' : 'Screened'}
                        </span>
                        <span className="font-mono font-extrabold text-amber-700 text-sm">
                          {admissionsSummary.screened}
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          In review
                        </span>
                      </div>
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'स्वीकृत' : 'Admitted'}
                        </span>
                        <span className="font-mono font-extrabold text-emerald-700 text-sm">
                          {admissionsSummary.approved + admissionsSummary.enrolled}
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          Approved/Enrolled
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-border/50 text-muted-foreground">
                      <span>
                        {isHindi ? 'कन्वर्जन दर: ' : 'Conversion Rate: '}
                        <strong className="text-foreground font-mono">
                          {admissionsSummary.conversion_rate_pct}%
                        </strong>
                      </span>
                      <span className="text-primary font-semibold font-mono">Live Pipeline</span>
                    </div>
                  </VFCard>
                )}

                {/* 3. STUDENTS DIRECTORY */}
                {studentsSummary !== undefined && (
                  <VFCard
                    title={
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-blue-700" />
                        <span className="font-bold text-foreground">
                          {isHindi ? 'स्टूडेंट डायरेक्टरी' : 'Students Directory'}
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
                    className="bg-slate-50 border-border/90 hover:border-blue-500/40 transition-colors"
                    bodyClassName="p-3.5 space-y-3"
                  >
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'कुल छात्र' : 'Enrolled'}
                        </span>
                        <span className="font-mono font-extrabold text-blue-700 text-sm">
                          {studentsSummary.active_count}
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          Active
                        </span>
                      </div>
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'विंग्स' : 'Wings'}
                        </span>
                        <span className="font-mono font-extrabold text-foreground text-sm">
                          {studentsSummary.wings_count}
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          Academic Wings
                        </span>
                      </div>
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'औसत अनुपात' : 'Avg Section'}
                        </span>
                        <span className="font-mono font-extrabold text-foreground text-sm">
                          {studentsSummary.avg_per_section}
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          Pupils/sec
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-border/50 text-muted-foreground">
                      <span>
                        {isHindi ? 'जेंडर अनुपात: ' : 'Gender Split: '}
                        <strong className="text-foreground font-mono">
                          {`${studentsSummary.male_pct}% M / ${studentsSummary.female_pct}% F`}
                        </strong>
                      </span>
                      <span className="text-blue-700 font-semibold font-mono">Live Registry</span>
                    </div>
                  </VFCard>
                )}

                {/* 4. FEES & FINANCE */}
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
                      <a
                        href={getSubsystemUrl(SUBSYSTEMS.PAYMENTS)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-8 px-2.5 text-xs font-semibold rounded-[4px] gap-1"
                        >
                          <span>{isHindi ? 'फीस लेजर' : 'Fee Ledgers'}</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </VFButton>
                      </a>
                    }
                    className="bg-slate-50 border-border/90 hover:border-emerald-500/40 transition-colors"
                    bodyClassName="p-3.5 space-y-3"
                  >
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'कलेक्शन' : 'Realized'}
                        </span>
                        <span className="font-mono font-extrabold text-emerald-700 text-sm">
                          {formatInrCompact(financeSummary.total_paid_inr)}
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          {financeSummary.realization_pct}%
                        </span>
                      </div>
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'टारगेट' : 'Assessed'}
                        </span>
                        <span className="font-mono font-extrabold text-foreground text-sm">
                          {formatInrCompact(financeSummary.total_gross_inr)}
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          {financeSummary.invoices_count} Invoices
                        </span>
                      </div>
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'बकाया' : 'Due'}
                        </span>
                        <span className="font-mono font-extrabold text-amber-700 text-sm">
                          {formatInrCompact(financeSummary.total_due_inr)}
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          Outstanding
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-border/50 text-muted-foreground">
                      <span>
                        {isHindi ? 'रियलाइजेशन दर: ' : 'Realization Rate: '}
                        <strong className="text-foreground font-mono">
                          {financeSummary.realization_pct}%
                        </strong>
                      </span>
                      <span className="text-emerald-700 font-semibold font-mono">
                        Immutable Ledger
                      </span>
                    </div>
                  </VFCard>
                )}

                {/* 5. EXAMINATIONS & RESULTS */}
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
                      <a
                        href={getSubsystemUrl(SUBSYSTEMS.EXAMINATIONS)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-8 px-2.5 text-xs font-semibold rounded-[4px] gap-1"
                        >
                          <span>{isHindi ? 'एग्जाम्स' : 'Exams'}</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </VFButton>
                      </a>
                    }
                    className="bg-slate-50 border-border/90 hover:border-amber-500/40 transition-colors"
                    bodyClassName="p-3.5 space-y-3"
                  >
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'पास दर' : 'Pass Rate'}
                        </span>
                        <span className="font-mono font-extrabold text-amber-700 text-sm">
                          {stats?.board_pass_rate ?? `${examSummary.pass_rate_pct.toFixed(1)}%`}
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          {examSummary.total_marks_logged} entries
                        </span>
                      </div>
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'डिस्टिंक्शन' : 'Honors'}
                        </span>
                        <span className="font-mono font-extrabold text-foreground text-sm">
                          {examSummary.distinction_pct}%
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          {examSummary.distinction_count} scores &ge;75%
                        </span>
                      </div>
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'रैंकर्स' : 'Top 90%+'}
                        </span>
                        <span className="font-mono font-extrabold text-emerald-700 text-sm">
                          {examSummary.topper_count}
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          A1 Distinction
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-border/50 text-muted-foreground">
                      <span>
                        {isHindi ? 'मूल्यांकित अंक: ' : 'Marks Evaluated: '}
                        <strong className="text-foreground font-mono">
                          {examSummary.total_marks_logged}
                        </strong>
                      </span>
                      <span className="text-amber-700 font-semibold font-mono">
                        Live Exam Ledger
                      </span>
                    </div>
                  </VFCard>
                )}

                {/* 6. ACADEMIC OPERATIONS */}
                {academicsSummary !== undefined && (
                  <VFCard
                    title={
                      <div className="flex items-center gap-2">
                        <School className="h-4 w-4 text-cyan-700" />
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
                    className="bg-slate-50 border-border/90 hover:border-cyan-500/40 transition-colors"
                    bodyClassName="p-3.5 space-y-3"
                  >
                    <div
                      className={`grid ${stats?.total_staff !== undefined ? 'grid-cols-3' : 'grid-cols-2'} gap-2 text-center`}
                    >
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'सेक्शन्स' : 'Classes'}
                        </span>
                        <span className="font-mono font-extrabold text-cyan-700 text-sm">
                          {academicsSummary.classes_count}
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          {academicsSummary.sections_count} Sections
                        </span>
                      </div>
                      <div className="p-2 rounded-[4px] bg-white border border-border/60">
                        <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                          {isHindi ? 'पेसिंग' : 'Syllabus'}
                        </span>
                        <span className="font-mono font-extrabold text-emerald-700 text-sm">
                          {academicsSummary.syllabus_avg_pct}%
                        </span>
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          Lesson Plans
                        </span>
                      </div>
                      {stats?.total_staff !== undefined && (
                        <div className="p-2 rounded-[4px] bg-white border border-border/60">
                          <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                            {isHindi ? 'फैकल्टी' : 'Faculty'}
                          </span>
                          <span className="font-mono font-extrabold text-foreground text-sm">
                            {stats.total_staff}
                          </span>
                          <span className="text-[10px] text-muted-foreground block font-mono">
                            {stats.teacher_student_ratio ?? '—'}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-border/50 text-muted-foreground">
                      <span>
                        {isHindi ? 'पाठ्यक्रम स्थिति: ' : 'Curriculum Status: '}
                        <strong className="text-foreground font-mono">Active Session</strong>
                      </span>
                      <span className="text-cyan-700 font-semibold font-mono">Live ORM Sync</span>
                    </div>
                  </VFCard>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </VFPageContainer>
  );
}
