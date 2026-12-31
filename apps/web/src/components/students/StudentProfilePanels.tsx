import * as React from 'react';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  cn,
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFEmptyState,
  VFInput,
  VFLoadingTableRows,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import { escapeHtml } from '@vidyafloww/utils';
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Printer,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { printHtmlViaIframe } from '../profile/types';
import { downloadStoredDocument, type StudentRecord } from '../../lib/personProfiles';
import { showToast } from '../../layouts/ToastContainer';

interface ExamMarkRow {
  id: string;
  examination: string;
  examination_name?: string;
  examination_term?: string;
  examination_status?: string;
  examination_start_date?: string | null;
  subject_code?: string;
  subject_name: string;
  theory_marks: string | number;
  max_theory_marks: string | number;
  practical_marks: string | number;
  max_practical_marks: string | number;
  total_marks: string | number;
  max_total_marks: string | number;
  grade?: string;
  is_absent?: boolean;
  remarks?: string;
}

interface OnlineQuizRow {
  id: string;
  title?: string;
  subject_name?: string;
  status?: string;
  total_marks?: number | string;
  duration_minutes?: number;
  attempts?: Array<{
    student?: string;
    student_id?: string;
    admission_number?: string;
    score?: number | string;
    obtained_marks?: number | string;
    submitted_at?: string;
    status?: string;
  }>;
}

function gradeFromPct(pct: number): string {
  if (pct >= 91) return 'A1';
  if (pct >= 81) return 'A2';
  if (pct >= 71) return 'B1';
  if (pct >= 61) return 'B2';
  if (pct >= 51) return 'C1';
  if (pct >= 41) return 'C2';
  if (pct >= 33) return 'D';
  return 'E';
}

function fmtDate(val?: string | null): string {
  if (!val) return 'â€”';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtBytes(bytes?: number): string {
  const n = Number(bytes || 0);
  if (!n) return 'â€”';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

// â”€â”€â”€ 1. Academics Panel (Tests, Quizzes & All Exams Grouped + Print) â”€â”€â”€â”€â”€â”€â”€â”€â”€

export function StudentAcademicsPanel({
  student,
  activeSession,
  isHindi,
}: {
  student: StudentRecord;
  activeSession: string;
  isHindi: boolean;
}) {
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const [marks, setMarks] = React.useState<ExamMarkRow[]>([]);
  const [quizzes, setQuizzes] = React.useState<OnlineQuizRow[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const loadAcademics = React.useCallback(async () => {
    if (!student.admNo) return;
    setLoading(true);
    setError(null);
    try {
      const [marksRes, onlineRes] = await Promise.allSettled([
        apiClient.get('/api/v1/examinations/marks/', {
          params: { admission_number: student.admNo },
        }),
        apiClient.get('/api/v1/examinations/online/'),
      ]);

      if (marksRes.status === 'fulfilled') {
        setMarks(extractApiList<ExamMarkRow>(marksRes.value));
      } else {
        setMarks([]);
        setError(tr('Could not load examination marks.', 'à¤ªà¤°à¥€à¤•à¥à¤·à¤¾ à¤…à¤‚à¤• à¤²à¥‹à¤¡ à¤¨à¤¹à¥€à¤‚ à¤¹à¥‹ à¤¸à¤•à¥‡à¥¤'));
      }

      if (onlineRes.status === 'fulfilled') {
        const list = extractApiList<OnlineQuizRow>(onlineRes.value);
        setQuizzes(list);
      } else {
        setQuizzes([]);
      }
    } finally {
      setLoading(false);
    }
  }, [student.admNo, isHindi]);

  React.useEffect(() => {
    void loadAcademics();
  }, [loadAcademics]);

  const examGroups = React.useMemo(() => {
    const map = new Map<
      string,
      {
        examId: string;
        name: string;
        term: string;
        status: string;
        startDate: string | null;
        rows: ExamMarkRow[];
        obtained: number;
        max: number;
      }
    >();
    for (const m of marks) {
      const key = String(m.examination || m.examination_name || 'Exam');
      if (!map.has(key)) {
        map.set(key, {
          examId: key,
          name: m.examination_name || tr('Examination', 'à¤ªà¤°à¥€à¤•à¥à¤·à¤¾'),
          term: m.examination_term || '',
          status: m.examination_status || '',
          startDate: m.examination_start_date || null,
          rows: [],
          obtained: 0,
          max: 0,
        });
      }
      const grp = map.get(key)!;
      grp.rows.push(m);
      if (!m.is_absent) {
        grp.obtained += Number(m.total_marks || 0);
      }
      grp.max += Number(m.max_total_marks || 0);
    }
    return Array.from(map.values());
  }, [marks, isHindi]);

  const studentQuizAttempts = React.useMemo(() => {
    const matched: Array<{
      id: string;
      title: string;
      subject: string;
      score: string;
      total: string;
      status: string;
      date: string;
    }> = [];
    for (const q of quizzes) {
      const attempts = Array.isArray(q.attempts) ? q.attempts : [];
      const mine = attempts.find(
        (a) =>
          (a.admission_number && a.admission_number === student.admNo) ||
          (a.student && String(a.student) === String(student.id)) ||
          (a.student_id && String(a.student_id) === String(student.id)),
      );
      if (mine) {
        matched.push({
          id: `${q.id}-${mine.submitted_at || ''}`,
          title: q.title || tr('Online Quiz', 'à¤‘à¤¨à¤²à¤¾à¤‡à¤¨ à¤•à¥à¤µà¤¿à¤œà¤¼'),
          subject: q.subject_name || 'â€”',
          score: String(mine.score ?? mine.obtained_marks ?? 'â€”'),
          total: String(q.total_marks ?? 'â€”'),
          status: mine.status || 'Completed',
          date: fmtDate(mine.submitted_at),
        });
      }
    }
    return matched;
  }, [quizzes, student.admNo, student.id, isHindi]);

  const overall = React.useMemo(() => {
    const obtained = examGroups.reduce((s, g) => s + g.obtained, 0);
    const max = examGroups.reduce((s, g) => s + g.max, 0);
    const pct = max > 0 ? ((obtained / max) * 100).toFixed(1) : null;
    return { obtained, max, pct };
  }, [examGroups]);

  const handlePrintAcademics = () => {
    const sectionsHtml = examGroups
      .map((grp) => {
        const pct = grp.max > 0 ? ((grp.obtained / grp.max) * 100).toFixed(1) : 'â€”';
        const rowsHtml = grp.rows
          .map((r) => {
            const tot = Number(r.total_marks || 0);
            const max = Number(r.max_total_marks || 0);
            const rowPct = max > 0 ? Math.round((tot / max) * 100) : 0;
            const g = r.is_absent ? 'AB' : r.grade || gradeFromPct(rowPct);
            return `<tr>
              <td>${escapeHtml(r.subject_name)}</td>
              <td style="text-align:center;">${escapeHtml(String(r.theory_marks))} / ${escapeHtml(String(r.max_theory_marks))}</td>
              <td style="text-align:center;">${escapeHtml(String(r.practical_marks))} / ${escapeHtml(String(r.max_practical_marks))}</td>
              <td style="text-align:center;font-weight:700;">${r.is_absent ? 'Absent' : `${escapeHtml(tot.toFixed(1))} / ${escapeHtml(max.toFixed(0))}`}</td>
              <td style="text-align:center;">${r.is_absent ? 'â€”' : `${rowPct}%`}</td>
              <td style="text-align:center;font-weight:700;">${escapeHtml(g)}</td>
            </tr>`;
          })
          .join('');
        return `<div style="margin-top:16px;border:1px solid #cbd5e1;border-radius:4px;overflow:hidden;">
          <div style="background:#f1f5f9;padding:8px 12px;display:flex;justify-content:space-between;font-size:13px;font-weight:700;">
            <span>${escapeHtml(grp.name)}${grp.term ? ` (${escapeHtml(grp.term)})` : ''}</span>
            <span>${escapeHtml(grp.obtained.toFixed(1))} / ${escapeHtml(grp.max.toFixed(0))} (${escapeHtml(String(pct))}%)</span>
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead><tr style="background:#f8fafc;">
              <th style="text-align:left;">Subject</th>
              <th>Theory</th>
              <th>Practical</th>
              <th>Total</th>
              <th>%</th>
              <th>Grade</th>
            </tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>`;
      })
      .join('');

    const quizHtml =
      studentQuizAttempts.length > 0
        ? `<div style="margin-top:16px;border:1px solid #cbd5e1;border-radius:4px;overflow:hidden;">
            <div style="background:#f1f5f9;padding:8px 12px;font-size:13px;font-weight:700;">Online Tests &amp; Quizzes</div>
            <table style="width:100%;border-collapse:collapse;font-size:12px;">
              <thead><tr style="background:#f8fafc;"><th style="text-align:left;">Quiz / Test</th><th style="text-align:left;">Subject</th><th>Score</th><th>Status</th><th>Date</th></tr></thead>
              <tbody>${studentQuizAttempts
                .map(
                  (q) =>
                    `<tr><td>${escapeHtml(q.title)}</td><td>${escapeHtml(q.subject)}</td><td style="text-align:center;">${escapeHtml(q.score)} / ${escapeHtml(q.total)}</td><td style="text-align:center;">${escapeHtml(q.status)}</td><td style="text-align:center;">${escapeHtml(q.date)}</td></tr>`,
                )
                .join('')}</tbody>
            </table>
          </div>`
        : '';

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><title>Academic Report - ${escapeHtml(student.name)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; }
  h2 { margin: 0 0 4px 0; font-size: 18px; }
  .meta { font-size: 12px; color: #475569; margin-bottom: 12px; border-bottom: 2px solid #0f172a; padding-bottom: 10px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; }
  .sign { display:flex; justify-content:space-between; margin-top:36px; font-size:11px; color:#475569; }
  .sign div { border-top:1px solid #94a3b8; width:170px; text-align:center; padding-top:4px; }
</style></head>
<body>
  <h2>${escapeHtml(student.name)} â€” Academic Performance Report</h2>
  <div class="meta">
    Adm No: <strong>${escapeHtml(student.admNo)}</strong> Â· Class: <strong>${escapeHtml(student.class)}-${escapeHtml(student.section || 'A')}</strong> Â· Roll: <strong>${escapeHtml(student.roll)}</strong> Â· Medium: <strong>${escapeHtml(student.medium)}</strong> Â· Session: <strong>${escapeHtml(activeSession)}</strong> Â· Overall: <strong>${overall.pct ? `${overall.pct}%` : 'â€”'}</strong>
  </div>
  ${sectionsHtml || '<p style="font-size:12px;color:#64748b;">No exam marks recorded yet.</p>'}
  ${quizHtml}
  <div class="sign"><div>Class Teacher</div><div>Principal / Controller</div></div>
</body></html>`;

    printHtmlViaIframe(html, `Academic Report - ${student.name}`);
  };

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <VFStatCard
          title={tr('Overall Score', 'à¤•à¥à¤² à¤ªà¥à¤°à¤¾à¤ªà¥à¤¤à¤¾à¤‚à¤•')}
          value={overall.pct ? `${overall.pct}%` : 'â€”'}
          accentColor="blue"
          icon={<BarChart3 className="h-4 w-4" />}
        />
        <VFStatCard
          title={tr('Exams & Tests', 'à¤ªà¤°à¥€à¤•à¥à¤·à¤¾ à¤µ à¤Ÿà¥‡à¤¸à¥à¤Ÿ')}
          value={examGroups.length}
          accentColor="purple"
          icon={<BookOpen className="h-4 w-4" />}
        />
        <VFStatCard
          title={tr('Quizzes Attempted', 'à¤‘à¤¨à¤²à¤¾à¤‡à¤¨ à¤•à¥à¤µà¤¿à¤œà¤¼')}
          value={studentQuizAttempts.length}
          accentColor="amber"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <VFStatCard
          title={tr('Attendance', 'à¤‰à¤ªà¤¸à¥à¤¥à¤¿à¤¤à¤¿')}
          value={student.attendance || 'â€”'}
          accentColor="emerald"
          icon={<BarChart3 className="h-4 w-4" />}
        />
      </div>

      <div className="flex items-center justify-between gap-2 rounded-[4px] border border-slate-200 bg-white px-3 py-2">
        <div className="text-xs font-bold text-slate-800">
          {tr('All Examinations, Unit Tests & Quizzes', 'à¤¸à¤­à¥€ à¤ªà¤°à¥€à¤•à¥à¤·à¤¾à¤à¤, à¤¯à¥‚à¤¨à¤¿à¤Ÿ à¤Ÿà¥‡à¤¸à¥à¤Ÿ à¤à¤µà¤‚ à¤•à¥à¤µà¤¿à¤œà¤¼')}
        </div>
        <div className="flex items-center gap-1.5">
          <VFButton
            size="sm"
            variant="outline"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void loadAcademics()}
          >
            {tr('Refresh', 'à¤°à¤¿à¤«à¥à¤°à¥‡à¤¶')}
          </VFButton>
          <VFButton
            size="sm"
            variant="primary"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            onClick={handlePrintAcademics}
          >
            {tr('Print Report', 'à¤ªà¥à¤°à¤¿à¤‚à¤Ÿ à¤•à¤°à¥‡à¤‚')}
          </VFButton>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-[4px] border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 font-semibold">
          {error}
        </div>
      )}

      {loading ? (
        <VFCard bodyClassName="p-0">
          <VFTable containerClassName="border-0 rounded-none">
            <VFTableBody>
              <VFLoadingTableRows rows={5} cols={6} />
            </VFTableBody>
          </VFTable>
        </VFCard>
      ) : examGroups.length === 0 ? (
        <VFCard>
          <VFEmptyState
            compact
            title={tr('No examination marks recorded yet', 'à¤…à¤­à¥€ à¤•à¥‹à¤ˆ à¤ªà¤°à¥€à¤•à¥à¤·à¤¾ à¤…à¤‚à¤• à¤¦à¤°à¥à¤œ à¤¨à¤¹à¥€à¤‚ à¤¹à¥ˆà¤‚')}
            description={tr(`No marks found for ${student.name} (${student.admNo}) in session ${activeSession}.`, `à¤¸à¤¤à¥à¤° ${activeSession} à¤®à¥‡à¤‚ à¤•à¥‹à¤ˆ à¤…à¤‚à¤• à¤‰à¤ªà¤²à¤¬à¥à¤§ à¤¨à¤¹à¥€à¤‚ à¤¹à¥ˆà¤‚à¥¤`)}
          />
        </VFCard>
      ) : (
        examGroups.map((grp) => {
          const pct = grp.max > 0 ? ((grp.obtained / grp.max) * 100).toFixed(1) : 'â€”';
          return (
            <VFCard
              key={grp.examId}
              title={
                <div className="flex items-center gap-2 flex-wrap">
                  <span>{grp.name}</span>
                  {grp.term && <VFBadge variant="outline">{grp.term}</VFBadge>}
                  {grp.status && (
                    <VFBadge variant={grp.status.toLowerCase() === 'published' ? 'success' : 'warning'}>
                      {grp.status}
                    </VFBadge>
                  )}
                </div>
              }
              actions={
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-900">
                  <span>
                    {grp.obtained.toFixed(1)} / {grp.max.toFixed(0)}
                  </span>
                  <VFBadge variant="info">{pct === 'â€”' ? 'â€”' : `${pct}%`}</VFBadge>
                </div>
              }
              bodyClassName="p-0"
            >
              <VFTable className="text-xs border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell sticky={false}>{tr('Subject', 'à¤µà¤¿à¤·à¤¯')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false} align="center">{tr('Theory', 'à¤¸à¥ˆà¤¦à¥à¤§à¤¾à¤‚à¤¤à¤¿à¤•')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false} align="center">{tr('Practical', 'à¤ªà¥à¤°à¤¾à¤¯à¥‹à¤—à¤¿à¤•')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false} align="center">{tr('Total', 'à¤•à¥à¤²')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false} align="center">%</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false} align="right">{tr('Grade', 'à¤—à¥à¤°à¥‡à¤¡')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {grp.rows.map((r) => {
                    const tot = Number(r.total_marks || 0);
                    const max = Number(r.max_total_marks || 0);
                    const rowPct = max > 0 ? Math.round((tot / max) * 100) : 0;
                    const grade = r.is_absent ? 'AB' : r.grade || gradeFromPct(rowPct);
                    return (
                      <VFTableRow key={r.id}>
                        <VFTableCell className="font-semibold text-slate-950">{r.subject_name}</VFTableCell>
                        <VFTableCell align="center" className="font-mono text-slate-700">
                          {r.theory_marks} / {r.max_theory_marks}
                        </VFTableCell>
                        <VFTableCell align="center" className="font-mono text-slate-700">
                          {r.practical_marks} / {r.max_practical_marks}
                        </VFTableCell>
                        <VFTableCell align="center" className="font-mono font-bold text-slate-950">
                          {r.is_absent ? tr('Absent', 'à¤…à¤¨à¥à¤ªà¤¸à¥à¤¥à¤¿à¤¤') : `${tot.toFixed(1)} / ${max.toFixed(0)}`}
                        </VFTableCell>
                        <VFTableCell align="center" className="font-mono">
                          {r.is_absent ? 'â€”' : `${rowPct}%`}
                        </VFTableCell>
                        <VFTableCell align="right">
                          <VFBadge variant={r.is_absent || grade === 'E' ? 'danger' : grade.startsWith('A') ? 'success' : 'info'}>
                            {grade}
                          </VFBadge>
                        </VFTableCell>
                      </VFTableRow>
                    );
                  })}
                </VFTableBody>
              </VFTable>
            </VFCard>
          );
        })
      )}

      {/* Quizzes & Online Tests Section */}
      <VFCard
        title={tr('Online Tests & Quizzes', 'à¤‘à¤¨à¤²à¤¾à¤‡à¤¨ à¤Ÿà¥‡à¤¸à¥à¤Ÿ à¤à¤µà¤‚ à¤•à¥à¤µà¤¿à¤œà¤¼')}
        bodyClassName="p-0"
      >
        {studentQuizAttempts.length === 0 ? (
          <div className="p-4 text-xs text-muted-foreground text-center">
            {tr('No online quiz or test attempts recorded for this student yet.', 'à¤‡à¤¸ à¤›à¤¾à¤¤à¥à¤° à¤•à¥‡ à¤²à¤¿à¤ à¤•à¥‹à¤ˆ à¤‘à¤¨à¤²à¤¾à¤‡à¤¨ à¤•à¥à¤µà¤¿à¤œà¤¼ à¤ªà¥à¤°à¤¯à¤¾à¤¸ à¤¦à¤°à¥à¤œ à¤¨à¤¹à¥€à¤‚ à¤¹à¥ˆà¥¤')}
          </div>
        ) : (
          <VFTable className="text-xs border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell sticky={false}>{tr('Quiz / Test', 'à¤•à¥à¤µà¤¿à¤œà¤¼ / à¤Ÿà¥‡à¤¸à¥à¤Ÿ')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{tr('Subject', 'à¤µà¤¿à¤·à¤¯')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false} align="center">{tr('Score', 'à¤…à¤‚à¤•')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false} align="center">{tr('Status', 'à¤¸à¥à¤¥à¤¿à¤¤à¤¿')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false} align="right">{tr('Date', 'à¤¤à¤¿à¤¥à¤¿')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {studentQuizAttempts.map((q) => (
                <VFTableRow key={q.id}>
                  <VFTableCell className="font-semibold text-slate-950">{q.title}</VFTableCell>
                  <VFTableCell className="text-slate-700">{q.subject}</VFTableCell>
                  <VFTableCell align="center" className="font-mono font-bold">
                    {q.score} / {q.total}
                  </VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge variant="success">{q.status}</VFBadge>
                  </VFTableCell>
                  <VFTableCell align="right" className="font-mono text-slate-600">{q.date}</VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>
    </div>
  );
}

// â”€â”€â”€ 2. Documents Panel (With Inline PDF / Image Viewer) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export function StudentDocumentsPanel({
  studentUuid,
  isTeacher,
  isHindi,
}: {
  studentUuid: string | null;
  isTeacher: boolean;
  isHindi: boolean;
}) {
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const [docs, setDocs] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [docTitle, setDocTitle] = React.useState('');
  const [docCategory, setDocCategory] = React.useState('Identity KYC');
  const [docConfidential, setDocConfidential] = React.useState(false);
  const [docFile, setDocFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);

  const [previewDoc, setPreviewDoc] = React.useState<any | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [previewType, setPreviewType] = React.useState<'pdf' | 'image' | 'other'>('pdf');
  const [previewLoading, setPreviewLoading] = React.useState(false);

  const revokePreview = React.useCallback((url: string | null) => {
    if (url && url.startsWith('blob:')) URL.revokeObjectURL(url);
  }, []);

  React.useEffect(() => {
    return () => {
      revokePreview(previewUrl);
    };
  }, [previewUrl, revokePreview]);

  const loadDocs = React.useCallback(async () => {
    if (!studentUuid) return;
    setLoading(true);
    try {
      const res = await apiClient.get(`/students/${studentUuid}/documents/`);
      setDocs(extractApiList<any>(res));
    } catch {
      setDocs([]);
    } finally {
      setLoading(false);
    }
  }, [studentUuid]);

  React.useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  const openPreview = async (doc: any) => {
    setPreviewDoc(doc);
    setPreviewLoading(true);
    revokePreview(previewUrl);
    setPreviewUrl(null);
    const name = String(doc.original_name || doc.title || '').toLowerCase();
    const ct = String(doc.content_type || '').toLowerCase();
    const isPdf = ct.includes('pdf') || name.endsWith('.pdf');
    const isImg = ct.startsWith('image/') || /\.(png|jpg|jpeg|webp|gif)$/i.test(name);
    setPreviewType(isPdf ? 'pdf' : isImg ? 'image' : 'other');
    try {
      const downloadUrl =
        doc.download?.mode === 'presigned_url' && doc.download?.url
          ? doc.download.url
          : `/storage/files/${doc.id}/download/`;
      if (doc.download?.mode === 'presigned_url' && doc.download?.url) {
        setPreviewUrl(doc.download.url);
      } else {
        const res = await apiClient.get(downloadUrl, { responseType: 'blob' });
        const rawBlob = res.data as Blob;
        const mime = isPdf ? 'application/pdf' : rawBlob.type || 'application/octet-stream';
        const typedBlob = new Blob([rawBlob], { type: mime });
        setPreviewUrl(URL.createObjectURL(typedBlob));
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: err instanceof Error ? err.message : tr('Could not open PDF preview.', 'à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼ à¤ªà¥‚à¤°à¥à¤µà¤¾à¤µà¤²à¥‹à¤•à¤¨ à¤µà¤¿à¤«à¤² à¤°à¤¹à¤¾à¥¤'),
      });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleUpload = async () => {
    if (!studentUuid || !docFile) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', docFile);
      formData.append('title', docTitle.trim() || docFile.name);
      formData.append('document_category', docCategory);
      formData.append('is_confidential', String(docConfidential));
      await apiClient.post(`/students/${studentUuid}/documents/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setDocFile(null);
      setDocTitle('');
      setDocConfidential(false);
      await loadDocs();
      showToast({
        type: 'success',
        title: tr('Document uploaded to student dossier.', 'à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼ à¤…à¤ªà¤²à¥‹à¤¡ à¤¹à¥‹ à¤—à¤¯à¤¾à¥¤'),
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: err instanceof Error ? err.message : tr('Upload failed.', 'à¤…à¤ªà¤²à¥‹à¤¡ à¤µà¤¿à¤«à¤²à¥¤'),
      });
    } finally {
      setUploading(false);
    }
  };

  if (!studentUuid) {
    return (
      <div className="p-3 rounded-[4px] border border-border bg-white text-xs text-muted-foreground">
        {tr('Select a synced student record to view and upload scoped documents.', 'à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼ à¤ªà¥à¤°à¤¬à¤‚à¤§à¤¿à¤¤ à¤•à¤°à¤¨à¥‡ à¤•à¥‡ à¤²à¤¿à¤ à¤¸à¤¿à¤‚à¤• à¤•à¤¿à¤¯à¤¾ à¤—à¤¯à¤¾ à¤›à¤¾à¤¤à¥à¤° à¤šà¥à¤¨à¥‡à¤‚à¥¤')}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {!isTeacher && (
        <VFCard title={tr('Upload Student Document (PDF / Image)', 'à¤›à¤¾à¤¤à¥à¤° à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼ à¤…à¤ªà¤²à¥‹à¤¡ à¤•à¤°à¥‡à¤‚ (PDF / à¤‡à¤®à¥‡à¤œ)')}>
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <VFInput
                label={tr('Document Title', 'à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼ à¤¶à¥€à¤°à¥à¤·à¤•')}
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder={tr('e.g. Birth Certificate, Transfer Certificate', 'à¤œà¥ˆà¤¸à¥‡: à¤œà¤¨à¥à¤® à¤ªà¥à¤°à¤®à¤¾à¤£ à¤ªà¤¤à¥à¤°')}
                className="text-xs"
              />
              <VFSelect
                size="sm"
                label={tr('Category', 'à¤¶à¥à¤°à¥‡à¤£à¥€')}
                value={docCategory}
                onChange={(e) => setDocCategory(String(e.target.value))}
                options={[
                  { value: 'Identity KYC', label: tr('Identity KYC / Aadhaar', 'à¤ªà¤¹à¤šà¤¾à¤¨ KYC / à¤†à¤§à¤¾à¤°') },
                  { value: 'Birth Certificate', label: tr('Birth Certificate', 'à¤œà¤¨à¥à¤® à¤ªà¥à¤°à¤®à¤¾à¤£ à¤ªà¤¤à¥à¤°') },
                  { value: 'Transfer Certificate', label: tr('Transfer Certificate (TC)', 'à¤¸à¥à¤¥à¤¾à¤¨à¤¾à¤‚à¤¤à¤°à¤£ à¤ªà¥à¤°à¤®à¤¾à¤£ à¤ªà¤¤à¥à¤° (TC)') },
                  { value: 'Marksheet', label: tr('Previous Marksheet', 'à¤ªà¤¿à¤›à¤²à¥€ à¤…à¤‚à¤•à¤¤à¤¾à¤²à¤¿à¤•à¤¾') },
                  { value: 'Caste / Category', label: tr('Caste / Category Certificate', 'à¤œà¤¾à¤¤à¤¿ / à¤¶à¥à¤°à¥‡à¤£à¥€ à¤ªà¥à¤°à¤®à¤¾à¤£ à¤ªà¤¤à¥à¤°') },
                  { value: 'Medical', label: tr('Medical Record', 'à¤šà¤¿à¤•à¤¿à¤¤à¥à¤¸à¤¾ à¤°à¤¿à¤•à¥‰à¤°à¥à¤¡') },
                  { value: 'Other', label: tr('Other', 'à¤…à¤¨à¥à¤¯') },
                ]}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <VFInput
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                  className="text-xs py-1 max-w-[260px]"
                />
                <VFCheckbox
                  label={tr('Confidential', 'à¤—à¥‹à¤ªà¤¨à¥€à¤¯')}
                  checked={docConfidential}
                  onChange={(e) => setDocConfidential(e.target.checked)}
                />
              </div>
              <VFButton
                size="sm"
                isLoading={uploading}
                disabled={!docFile}
                leftIcon={<Upload className="h-3.5 w-3.5" />}
                onClick={() => void handleUpload()}
              >
                {tr('Upload Document', 'à¤…à¤ªà¤²à¥‹à¤¡ à¤•à¤°à¥‡à¤‚')}
              </VFButton>
            </div>
          </div>
        </VFCard>
      )}

      <VFCard title={tr('Student Documents (PDF Viewer)', 'à¤›à¤¾à¤¤à¥à¤° à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼ (PDF à¤µà¥à¤¯à¥‚à¤…à¤°)')} bodyClassName="p-0">
        <VFTable className="text-xs border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell sticky={false}>{tr('Title', 'à¤¶à¥€à¤°à¥à¤·à¤•')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false}>{tr('Category', 'à¤¶à¥à¤°à¥‡à¤£à¥€')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false}>{tr('Type / Size', 'à¤ªà¥à¤°à¤•à¤¾à¤° / à¤†à¤•à¤¾à¤°')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false}>{tr('Uploaded', 'à¤¤à¤¿à¤¥à¤¿')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false} align="right">{tr('Actions', 'à¤•à¤¾à¤°à¥à¤°à¤µà¤¾à¤ˆ')}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {loading ? (
              <VFLoadingTableRows rows={3} cols={5} />
            ) : docs.length === 0 ? (
              <VFTableRow>
                <VFTableCell colSpan={5} className="py-5 text-center text-xs text-muted-foreground">
                  {tr('No documents uploaded yet. Upload a PDF or image above to preview it inline.', 'à¤…à¤­à¥€ à¤•à¥‹à¤ˆ à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼ à¤…à¤ªà¤²à¥‹à¤¡ à¤¨à¤¹à¥€à¤‚ à¤¹à¥ˆà¥¤ PDF à¤¦à¥‡à¤–à¤¨à¥‡ à¤•à¥‡ à¤²à¤¿à¤ à¤Šà¤ªà¤° à¤…à¤ªà¤²à¥‹à¤¡ à¤•à¤°à¥‡à¤‚à¥¤')}
                </VFTableCell>
              </VFTableRow>
            ) : (
              docs.map((doc: any) => {
                const isSelected = previewDoc?.id === doc.id;
                return (
                  <VFTableRow key={doc.id} className={cn(isSelected && 'bg-primary/5')}>
                    <VFTableCell className="font-semibold text-foreground">
                      <div className="flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                        <span>{doc.title || doc.original_name}</span>
                        {doc.is_confidential && (
                          <VFBadge variant="warning">{tr('Confidential', 'à¤—à¥‹à¤ªà¤¨à¥€à¤¯')}</VFBadge>
                        )}
                      </div>
                    </VFTableCell>
                    <VFTableCell className="text-muted-foreground">
                      {doc.document_category || doc.category}
                    </VFTableCell>
                    <VFTableCell className="font-mono text-[11px] text-slate-600">
                      {(doc.content_type || '').includes('pdf') || String(doc.original_name || '').toLowerCase().endsWith('.pdf')
                        ? 'PDF'
                        : 'FILE'}{' '}
                      Â· {fmtBytes(doc.size_bytes)}
                    </VFTableCell>
                    <VFTableCell className="font-mono text-[11px] text-slate-600">
                      {fmtDate(doc.created_at)}
                    </VFTableCell>
                    <VFTableCell align="right">
                      <div className="flex items-center justify-end gap-1.5">
                        <VFButton
                          size="sm"
                          variant={isSelected ? 'primary' : 'outline'}
                          leftIcon={<Eye className="h-3 w-3" />}
                          onClick={() => void openPreview(doc)}
                        >
                          {tr('View PDF', 'à¤¦à¥‡à¤–à¥‡à¤‚')}
                        </VFButton>
                        <VFButton
                          size="sm"
                          variant="outline"
                          leftIcon={<Download className="h-3 w-3" />}
                          onClick={() =>
                            void downloadStoredDocument(doc).catch((err) =>
                              showToast({
                                type: 'error',
                                title: err instanceof Error ? err.message : tr('Download failed.', 'à¤¡à¤¾à¤‰à¤¨à¤²à¥‹à¤¡ à¤µà¤¿à¤«à¤²à¥¤'),
                              }),
                            )
                          }
                        >
                          {tr('Download', 'à¤¡à¤¾à¤‰à¤¨à¤²à¥‹à¤¡')}
                        </VFButton>
                      </div>
                    </VFTableCell>
                  </VFTableRow>
                );
              })
            )}
          </VFTableBody>
        </VFTable>
      </VFCard>

      {/* Inline PDF / Document Viewer */}
      {previewDoc && (
        <VFCard
          title={
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-rose-600" />
              <span>{previewDoc.title || previewDoc.original_name}</span>
              <VFBadge variant="outline">{previewDoc.document_category || previewDoc.category}</VFBadge>
            </div>
          }
          actions={
            <VFButton
              size="sm"
              variant="ghost"
              className="h-7 px-2"
              leftIcon={<X className="h-3.5 w-3.5" />}
              onClick={() => {
                revokePreview(previewUrl);
                setPreviewUrl(null);
                setPreviewDoc(null);
              }}
            >
              {tr('Close Preview', 'à¤¬à¤‚à¤¦ à¤•à¤°à¥‡à¤‚')}
            </VFButton>
          }
          bodyClassName="p-2"
        >
          {previewLoading ? (
            <div className="h-[460px] flex items-center justify-center text-xs text-muted-foreground">
              {tr('Loading document preview...', 'à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼ à¤²à¥‹à¤¡ à¤¹à¥‹ à¤°à¤¹à¤¾ à¤¹à¥ˆ...')}
            </div>
          ) : !previewUrl ? (
            <div className="h-40 flex items-center justify-center text-xs text-muted-foreground">
              {tr('Unable to render inline preview. Use Download to open.', 'à¤ªà¥‚à¤°à¥à¤µà¤¾à¤µà¤²à¥‹à¤•à¤¨ à¤‰à¤ªà¤²à¤¬à¥à¤§ à¤¨à¤¹à¥€à¤‚ à¤¹à¥ˆà¥¤ à¤¡à¤¾à¤‰à¤¨à¤²à¥‹à¤¡ à¤¬à¤Ÿà¤¨ à¤•à¤¾ à¤‰à¤ªà¤¯à¥‹à¤— à¤•à¤°à¥‡à¤‚à¥¤')}
            </div>
          ) : previewType === 'pdf' ? (
            <iframe
              title={previewDoc.title || 'PDF Viewer'}
              src={previewUrl}
              className="w-full h-[540px] rounded-[4px] border border-slate-300 bg-slate-100"
            />
          ) : previewType === 'image' ? (
            <div className="flex items-center justify-center bg-slate-50 border border-slate-200 rounded-[4px] p-3">
              <img
                src={previewUrl}
                alt={previewDoc.title || previewDoc.original_name}
                className="max-h-[520px] max-w-full object-contain rounded-[3px]"
              />
            </div>
          ) : (
            <iframe
              title={previewDoc.title || 'Document Viewer'}
              src={previewUrl}
              className="w-full h-[460px] rounded-[4px] border border-slate-300 bg-white"
            />
          )}
        </VFCard>
      )}
    </div>
  );
}
