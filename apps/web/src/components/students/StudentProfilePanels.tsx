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
  VFPersonPhoto,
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
  IdCard,
  Plus,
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

interface GatePassRow {
  id: string;
  pass_number: string;
  pass_type: string;
  reason: string;
  pickup_person_name: string;
  pickup_relation: string;
  pickup_phone: string;
  issue_date: string;
  issued_by_name?: string;
  status: string;
  created_at?: string;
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
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtBytes(bytes?: number): string {
  const n = Number(bytes || 0);
  if (!n) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

// ─── 1. Academics Panel (Tests, Quizzes & All Exams Grouped + Print) ─────────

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
        setError(tr('Could not load examination marks.', 'परीक्षा अंक लोड नहीं हो सके।'));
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
          name: m.examination_name || tr('Examination', 'परीक्षा'),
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
          title: q.title || tr('Online Quiz', 'ऑनलाइन क्विज़'),
          subject: q.subject_name || '—',
          score: String(mine.score ?? mine.obtained_marks ?? '—'),
          total: String(q.total_marks ?? '—'),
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
        const pct = grp.max > 0 ? ((grp.obtained / grp.max) * 100).toFixed(1) : '—';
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
              <td style="text-align:center;">${r.is_absent ? '—' : `${rowPct}%`}</td>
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
  <h2>${escapeHtml(student.name)} — Academic Performance Report</h2>
  <div class="meta">
    Adm No: <strong>${escapeHtml(student.admNo)}</strong> · Class: <strong>${escapeHtml(student.class)}-${escapeHtml(student.section || 'A')}</strong> · Roll: <strong>${escapeHtml(student.roll)}</strong> · Medium: <strong>${escapeHtml(student.medium)}</strong> · Session: <strong>${escapeHtml(activeSession)}</strong> · Overall: <strong>${overall.pct ? `${overall.pct}%` : '—'}</strong>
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
          title={tr('Overall Score', 'कुल प्राप्तांक')}
          value={overall.pct ? `${overall.pct}%` : '—'}
          accentColor="blue"
          icon={<BarChart3 className="h-4 w-4" />}
        />
        <VFStatCard
          title={tr('Exams & Tests', 'परीक्षा व टेस्ट')}
          value={examGroups.length}
          accentColor="purple"
          icon={<BookOpen className="h-4 w-4" />}
        />
        <VFStatCard
          title={tr('Quizzes Attempted', 'ऑनलाइन क्विज़')}
          value={studentQuizAttempts.length}
          accentColor="amber"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <VFStatCard
          title={tr('Attendance', 'उपस्थिति')}
          value={student.attendance || '—'}
          accentColor="emerald"
          icon={<BarChart3 className="h-4 w-4" />}
        />
      </div>

      <div className="flex items-center justify-between gap-2 rounded-[4px] border border-slate-200 bg-white px-3 py-2">
        <div className="text-xs font-bold text-slate-800">
          {tr('All Examinations, Unit Tests & Quizzes', 'सभी परीक्षाएँ, यूनिट टेस्ट एवं क्विज़')}
        </div>
        <div className="flex items-center gap-1.5">
          <VFButton
            size="sm"
            variant="outline"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void loadAcademics()}
          >
            {tr('Refresh', 'रिफ्रेश')}
          </VFButton>
          <VFButton
            size="sm"
            variant="primary"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            onClick={handlePrintAcademics}
          >
            {tr('Print Report', 'प्रिंट करें')}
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
            title={tr('No examination marks recorded yet', 'अभी कोई परीक्षा अंक दर्ज नहीं हैं')}
            description={tr(`No marks found for ${student.name} (${student.admNo}) in session ${activeSession}.`, `सत्र ${activeSession} में कोई अंक उपलब्ध नहीं हैं।`)}
          />
        </VFCard>
      ) : (
        examGroups.map((grp) => {
          const pct = grp.max > 0 ? ((grp.obtained / grp.max) * 100).toFixed(1) : '—';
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
                  <VFBadge variant="info">{pct === '—' ? '—' : `${pct}%`}</VFBadge>
                </div>
              }
              bodyClassName="p-0"
            >
              <VFTable className="text-xs border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell sticky={false}>{tr('Subject', 'विषय')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false} align="center">{tr('Theory', 'सैद्धांतिक')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false} align="center">{tr('Practical', 'प्रायोगिक')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false} align="center">{tr('Total', 'कुल')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false} align="center">%</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false} align="right">{tr('Grade', 'ग्रेड')}</VFTableHeaderCell>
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
                          {r.is_absent ? tr('Absent', 'अनुपस्थित') : `${tot.toFixed(1)} / ${max.toFixed(0)}`}
                        </VFTableCell>
                        <VFTableCell align="center" className="font-mono">
                          {r.is_absent ? '—' : `${rowPct}%`}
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
        title={tr('Online Tests & Quizzes', 'ऑनलाइन टेस्ट एवं क्विज़')}
        bodyClassName="p-0"
      >
        {studentQuizAttempts.length === 0 ? (
          <div className="p-4 text-xs text-muted-foreground text-center">
            {tr('No online quiz or test attempts recorded for this student yet.', 'इस छात्र के लिए कोई ऑनलाइन क्विज़ प्रयास दर्ज नहीं है।')}
          </div>
        ) : (
          <VFTable className="text-xs border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell sticky={false}>{tr('Quiz / Test', 'क्विज़ / टेस्ट')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{tr('Subject', 'विषय')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false} align="center">{tr('Score', 'अंक')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false} align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false} align="right">{tr('Date', 'तिथि')}</VFTableHeaderCell>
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

// ─── 2. Documents Panel (With Inline PDF / Image Viewer) ────────────────────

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
        title: err instanceof Error ? err.message : tr('Could not open PDF preview.', 'दस्तावेज़ पूर्वावलोकन विफल रहा।'),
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
        title: tr('Document uploaded to student dossier.', 'दस्तावेज़ अपलोड हो गया।'),
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: err instanceof Error ? err.message : tr('Upload failed.', 'अपलोड विफल।'),
      });
    } finally {
      setUploading(false);
    }
  };

  if (!studentUuid) {
    return (
      <div className="p-3 rounded-[4px] border border-border bg-white text-xs text-muted-foreground">
        {tr('Select a synced student record to view and upload scoped documents.', 'दस्तावेज़ प्रबंधित करने के लिए सिंक किया गया छात्र चुनें।')}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {!isTeacher && (
        <VFCard title={tr('Upload Student Document (PDF / Image)', 'छात्र दस्तावेज़ अपलोड करें (PDF / इमेज)')}>
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <VFInput
                label={tr('Document Title', 'दस्तावेज़ शीर्षक')}
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder={tr('e.g. Birth Certificate, Transfer Certificate', 'जैसे: जन्म प्रमाण पत्र')}
                className="text-xs"
              />
              <VFSelect
                size="sm"
                label={tr('Category', 'श्रेणी')}
                value={docCategory}
                onChange={(e) => setDocCategory(String(e.target.value))}
                options={[
                  { value: 'Identity KYC', label: tr('Identity KYC / Aadhaar', 'पहचान KYC / आधार') },
                  { value: 'Birth Certificate', label: tr('Birth Certificate', 'जन्म प्रमाण पत्र') },
                  { value: 'Transfer Certificate', label: tr('Transfer Certificate (TC)', 'स्थानांतरण प्रमाण पत्र (TC)') },
                  { value: 'Marksheet', label: tr('Previous Marksheet', 'पिछली अंकतालिका') },
                  { value: 'Caste / Category', label: tr('Caste / Category Certificate', 'जाति / श्रेणी प्रमाण पत्र') },
                  { value: 'Medical', label: tr('Medical Record', 'चिकित्सा रिकॉर्ड') },
                  { value: 'Other', label: tr('Other', 'अन्य') },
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
                  label={tr('Confidential', 'गोपनीय')}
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
                {tr('Upload Document', 'अपलोड करें')}
              </VFButton>
            </div>
          </div>
        </VFCard>
      )}

      <VFCard title={tr('Student Documents (PDF Viewer)', 'छात्र दस्तावेज़ (PDF व्यूअर)')} bodyClassName="p-0">
        <VFTable className="text-xs border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell sticky={false}>{tr('Title', 'शीर्षक')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false}>{tr('Category', 'श्रेणी')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false}>{tr('Type / Size', 'प्रकार / आकार')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false}>{tr('Uploaded', 'तिथि')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false} align="right">{tr('Actions', 'कार्रवाई')}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {loading ? (
              <VFLoadingTableRows rows={3} cols={5} />
            ) : docs.length === 0 ? (
              <VFTableRow>
                <VFTableCell colSpan={5} className="py-5 text-center text-xs text-muted-foreground">
                  {tr('No documents uploaded yet. Upload a PDF or image above to preview it inline.', 'अभी कोई दस्तावेज़ अपलोड नहीं है। PDF देखने के लिए ऊपर अपलोड करें।')}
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
                          <VFBadge variant="warning">{tr('Confidential', 'गोपनीय')}</VFBadge>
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
                      · {fmtBytes(doc.size_bytes)}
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
                          {tr('View PDF', 'देखें')}
                        </VFButton>
                        <VFButton
                          size="sm"
                          variant="outline"
                          leftIcon={<Download className="h-3 w-3" />}
                          onClick={() =>
                            void downloadStoredDocument(doc).catch((err) =>
                              showToast({
                                type: 'error',
                                title: err instanceof Error ? err.message : tr('Download failed.', 'डाउनलोड विफल।'),
                              }),
                            )
                          }
                        >
                          {tr('Download', 'डाउनलोड')}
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
              {tr('Close Preview', 'बंद करें')}
            </VFButton>
          }
          bodyClassName="p-2"
        >
          {previewLoading ? (
            <div className="h-[460px] flex items-center justify-center text-xs text-muted-foreground">
              {tr('Loading document preview...', 'दस्तावेज़ लोड हो रहा है...')}
            </div>
          ) : !previewUrl ? (
            <div className="h-40 flex items-center justify-center text-xs text-muted-foreground">
              {tr('Unable to render inline preview. Use Download to open.', 'पूर्वावलोकन उपलब्ध नहीं है। डाउनलोड बटन का उपयोग करें।')}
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

// ─── 3. Visiting Pass / Gate Pass Card Panel (Student Profile Only) ─────────

export function StudentVisitingPassPanel({
  student,
  schoolName,
  isTeacher,
  isHindi,
}: {
  student: StudentRecord;
  schoolName: string;
  isTeacher: boolean;
  isHindi: boolean;
}) {
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const [passes, setPasses] = React.useState<GatePassRow[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [issuing, setIssuing] = React.useState(false);
  const [passType, setPassType] = React.useState<'early_exit' | 'temporary_leave' | 'medical' | 'official_duty'>('early_exit');
  const [visitorName, setVisitorName] = React.useState(student.guardian && student.guardian !== 'Guardian' ? student.guardian : '');
  const [visitorRelation, setVisitorRelation] = React.useState('Parent / Guardian');
  const [visitorPhone, setVisitorPhone] = React.useState(student.phone || '');
  const [reason, setReason] = React.useState('');
  const [selectedPass, setSelectedPass] = React.useState<GatePassRow | null>(null);

  React.useEffect(() => {
    setVisitorName(student.guardian && student.guardian !== 'Guardian' ? student.guardian : '');
    setVisitorPhone(student.phone || '');
    setSelectedPass(null);
  }, [student.id, student.guardian, student.phone]);

  const loadPasses = React.useCallback(async () => {
    if (!student.id || !String(student.id).includes('-')) return;
    setLoading(true);
    try {
      const res = await apiClient.get('/api/v1/students/gate-passes/', {
        params: { student_id: student.id },
      });
      const list = extractApiList<GatePassRow>(res);
      setPasses(list);
      if (list.length > 0 && !selectedPass) {
        setSelectedPass(list[0]);
      }
    } catch {
      setPasses([]);
    } finally {
      setLoading(false);
    }
  }, [student.id, selectedPass]);

  React.useEffect(() => {
    void loadPasses();
  }, [student.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleIssuePass = async () => {
    if (!student.id || !String(student.id).includes('-')) return;
    if (!visitorName.trim() || !reason.trim()) {
      showToast({
        type: 'error',
        title: tr('Visitor name and reason are required.', 'आगंतुक का नाम और कारण आवश्यक है।'),
      });
      return;
    }
    setIssuing(true);
    try {
      const res = await apiClient.post<{ data?: GatePassRow }>('/api/v1/students/gate-passes/', {
        student_id: student.id,
        pass_type: passType,
        pickup_person_name: visitorName.trim(),
        pickup_relation: visitorRelation.trim(),
        pickup_phone: visitorPhone.trim(),
        reason: reason.trim(),
      });
      const created = (res.data?.data ?? res.data) as GatePassRow;
      setReason('');
      await loadPasses();
      if (created?.id) setSelectedPass(created);
      showToast({
        type: 'success',
        title: tr(`Visiting pass ${created?.pass_number || ''} issued.`, `विजिटिंग पास ${created?.pass_number || ''} जारी हुआ।`),
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: err instanceof Error ? err.message : tr('Could not issue visiting pass.', 'विजिटिंग पास जारी नहीं हो सका।'),
      });
    } finally {
      setIssuing(false);
    }
  };

  const activePass = selectedPass ?? {
    id: 'preview',
    pass_number: `VP-${student.admNo || 'PASS'}`,
    pass_type: passType,
    reason: reason || tr('Parent Visit / Authorized Gate Pass', 'अभिभावक भेंट / अधिकृत गेट पास'),
    pickup_person_name: visitorName || student.guardian || '—',
    pickup_relation: visitorRelation || 'Parent / Guardian',
    pickup_phone: visitorPhone || student.phone || '—',
    issue_date: new Date().toISOString().slice(0, 10),
    status: 'preview',
  };

  const passTypeLabel = (pt: string) => {
    switch (pt) {
      case 'early_exit': return tr('Early Exit', 'शीघ्र प्रस्थान');
      case 'temporary_leave': return tr('Temporary Leave', 'अस्थायी अवकाश');
      case 'medical': return tr('Medical', 'चिकित्सा');
      case 'official_duty': return tr('Official Duty', 'आधिकारिक कार्य');
      default: return pt;
    }
  };

  const handlePrintPass = () => {
    const photoHtml = student.avatarUrl
      ? `<img src="${escapeHtml(student.avatarUrl)}" style="width:90px;height:120px;object-fit:cover;border-radius:4px;border:1px solid #94a3b8;" />`
      : `<div style="width:90px;height:120px;border-radius:4px;border:1px solid #94a3b8;background:#f1f5f9;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:800;color:#64748b;">${escapeHtml((student.name || 'S')[0].toUpperCase())}</div>`;

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><title>Visiting Pass - ${escapeHtml(activePass.pass_number)}</title>
<style>
  body { font-family: Arial, sans-serif; margin: 24px; color: #0f172a; }
  .card { width: 520px; margin: 0 auto; border: 2px solid #0f172a; border-radius: 8px; overflow: hidden; }
  .hdr { background: #0f172a; color: #ffffff; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; }
  .hdr h2 { margin: 0; font-size: 15px; letter-spacing: 0.4px; }
  .badge { background: #f59e0b; color: #0f172a; font-size: 11px; font-weight: 800; padding: 3px 8px; border-radius: 4px; text-transform: uppercase; }
  .body { padding: 16px; display: flex; gap: 16px; }
  .info { flex: 1; font-size: 12px; line-height: 1.65; }
  .info strong { color: #334155; }
  .strip { border-top: 1px dashed #94a3b8; padding: 10px 16px; background: #f8fafc; font-size: 12px; }
  .signs { display: flex; justify-content: space-between; padding: 26px 16px 14px; font-size: 10px; color: #475569; text-align: center; }
  .signs div { border-top: 1px solid #94a3b8; width: 130px; padding-top: 4px; font-weight: 700; }
</style></head>
<body>
  <div class="card">
    <div class="hdr">
      <div>
        <h2>${escapeHtml(schoolName || 'AdarshFlow School')}</h2>
        <div style="font-size:11px;opacity:0.85;">STUDENT VISITING &amp; GATE PASS</div>
      </div>
      <span class="badge">${escapeHtml(passTypeLabel(activePass.pass_type))}</span>
    </div>
    <div class="body">
      ${photoHtml}
      <div class="info">
        <div style="font-size:15px;font-weight:800;margin-bottom:4px;">${escapeHtml(student.name)}</div>
        <div><strong>Pass #:</strong> ${escapeHtml(activePass.pass_number)} · <strong>Date:</strong> ${escapeHtml(fmtDate(activePass.issue_date))}</div>
        <div><strong>Adm No:</strong> ${escapeHtml(student.admNo)} · <strong>Roll:</strong> ${escapeHtml(student.roll)}</div>
        <div><strong>Class:</strong> ${escapeHtml(student.class)}-${escapeHtml(student.section || 'A')} · <strong>Medium:</strong> ${escapeHtml(student.medium)}</div>
        <div><strong>Commute:</strong> ${escapeHtml(student.commuteMode)}${student.transport && student.commuteMode === 'Bus' ? ` (${escapeHtml(student.transport)})` : ''}</div>
      </div>
    </div>
    <div class="strip">
      <div><strong>Visitor / Pickup:</strong> ${escapeHtml(activePass.pickup_person_name)} (${escapeHtml(activePass.pickup_relation || 'Guardian')}) · <strong>Phone:</strong> ${escapeHtml(activePass.pickup_phone || '—')}</div>
      <div style="margin-top:4px;"><strong>Reason:</strong> ${escapeHtml(activePass.reason)}</div>
    </div>
    <div class="signs">
      <div>Visitor / Parent</div>
      <div>Class Teacher / Warden</div>
      <div>Security Gate</div>
    </div>
  </div>
</body></html>`;
    printHtmlViaIframe(html, `Visiting Pass - ${activePass.pass_number}`);
  };

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
        {/* Printable Visiting Pass Card Preview */}
        <VFCard
          className="lg:col-span-6"
          title={tr('Visiting / Gate Pass Card', 'विजिटिंग / गेट पास कार्ड')}
          actions={
            <VFButton
              size="sm"
              variant="primary"
              leftIcon={<Printer className="h-3.5 w-3.5" />}
              onClick={handlePrintPass}
            >
              {tr('Print Pass Card', 'पास प्रिंट करें')}
            </VFButton>
          }
          bodyClassName="p-3"
        >
          <div className="rounded-[6px] border-2 border-slate-900 overflow-hidden bg-white shadow-sm">
            <div className="bg-slate-900 text-white px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-black tracking-wide truncate">
                  {schoolName || 'AdarshFlow School'}
                </div>
                <div className="text-[10px] text-slate-300 uppercase tracking-wider">
                  {tr('Student Visiting & Gate Pass', 'छात्र विजिटिंग व गेट पास')}
                </div>
              </div>
              <span className="shrink-0 px-2 py-0.5 rounded-[3px] bg-amber-400 text-slate-950 text-[10px] font-black uppercase">
                {passTypeLabel(activePass.pass_type)}
              </span>
            </div>

            <div className="p-3.5 flex gap-3.5 items-start">
              <VFPersonPhoto
                src={student.avatarUrl}
                name={student.name}
                className="w-[84px] h-[112px] aspect-[3/4] shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-1 text-xs">
                <div className="text-sm font-black text-slate-950 leading-tight">{student.name}</div>
                <div className="font-mono text-[11px] font-bold text-primary">
                  {activePass.pass_number} · {fmtDate(activePass.issue_date)}
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] pt-1">
                  <div>
                    <span className="text-slate-500">{tr('Adm:', 'प्रवेश:')}</span>{' '}
                    <span className="font-mono font-bold text-slate-900">{student.admNo}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">{tr('Roll:', 'रोल:')}</span>{' '}
                    <span className="font-mono font-bold text-slate-900">{student.roll}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">{tr('Class:', 'कक्षा:')}</span>{' '}
                    <span className="font-bold text-slate-900">{student.class}-{student.section || 'A'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">{tr('Medium:', 'माध्यम:')}</span>{' '}
                    <span className="font-bold text-slate-900">{student.medium}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500">{tr('Commute / Stay:', 'यात्रा / निवास:')}</span>{' '}
                    <span className="font-bold text-slate-900">{student.commuteMode}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-dashed border-slate-300 bg-slate-50 px-3.5 py-2 text-[11px] space-y-0.5">
              <div>
                <span className="font-bold text-slate-600">{tr('Visitor / Pickup:', 'आगंतुक:')}</span>{' '}
                <span className="font-bold text-slate-950">{activePass.pickup_person_name}</span>{' '}
                <span className="text-slate-600">({activePass.pickup_relation})</span>
                {activePass.pickup_phone ? <span className="font-mono text-slate-800"> · {activePass.pickup_phone}</span> : null}
              </div>
              <div className="text-slate-700">
                <span className="font-bold text-slate-600">{tr('Reason:', 'कारण:')}</span> {activePass.reason}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 px-3.5 pt-7 pb-2.5 text-center text-[10px] font-bold text-slate-600">
              <div className="border-t border-slate-400 pt-1">{tr('Visitor / Parent', 'आगंतुक / अभिभावक')}</div>
              <div className="border-t border-slate-400 pt-1">{tr('Teacher / Warden', 'शिक्षक / वार्डन')}</div>
              <div className="border-t border-slate-400 pt-1">{tr('Security Gate', 'सुरक्षा गेट')}</div>
            </div>
          </div>
        </VFCard>

        {/* Issue New Visiting / Gate Pass Form */}
        {!isTeacher && (
          <VFCard
            className="lg:col-span-6"
            title={tr('Issue New Visiting Pass', 'नया विजिटिंग पास जारी करें')}
            bodyClassName="p-3 space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <VFSelect
                size="sm"
                label={tr('Pass Type', 'पास प्रकार')}
                value={passType}
                onChange={(e) => setPassType(String(e.target.value) as typeof passType)}
                options={[
                  { value: 'early_exit', label: tr('Early Exit / Pickup', 'शीघ्र प्रस्थान') },
                  { value: 'temporary_leave', label: tr('Temporary Leave', 'अस्थायी अवकाश') },
                  { value: 'medical', label: tr('Medical Visit', 'चिकित्सा कारण') },
                  { value: 'official_duty', label: tr('Official Duty', 'आधिकारिक कार्य') },
                ]}
              />
              <VFInput
                label={tr('Visitor / Pickup Name *', 'आगंतुक का नाम *')}
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                placeholder={tr('Full name of visitor', 'पूरा नाम दर्ज करें')}
                className="text-xs"
              />
              <VFInput
                label={tr('Relationship', 'संबंध')}
                value={visitorRelation}
                onChange={(e) => setVisitorRelation(e.target.value)}
                placeholder="Father / Mother / Guardian"
                className="text-xs"
              />
              <VFInput
                label={tr('Visitor Phone', 'आगंतुक फ़ोन')}
                value={visitorPhone}
                onChange={(e) => setVisitorPhone(e.target.value)}
                placeholder="98XXXXXXXX"
                className="text-xs font-mono"
              />
            </div>
            <VFInput
              label={tr('Reason / Purpose *', 'कारण / उद्देश्य *')}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={tr('e.g. Medical checkup, family function, authorized pickup', 'जैसे: चिकित्सा जांच, पारिवारिक कार्य')}
              className="text-xs"
            />
            <div className="flex justify-end gap-2">
              <VFButton
                size="sm"
                variant="primary"
                isLoading={issuing}
                disabled={!visitorName.trim() || !reason.trim()}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => void handleIssuePass()}
              >
                {tr('Issue & Preview Pass', 'पास जारी करें')}
              </VFButton>
            </div>
          </VFCard>
        )}
      </div>

      {/* History of Issued Passes for This Student */}
      <VFCard title={tr('Issued Visiting Passes (This Student)', 'जारी विजिटिंग पास इतिहास')} bodyClassName="p-0">
        <VFTable className="text-xs border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell sticky={false}>{tr('Pass #', 'पास #')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false}>{tr('Type', 'प्रकार')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false}>{tr('Visitor / Pickup', 'आगंतुक')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false}>{tr('Reason', 'कारण')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false}>{tr('Date', 'तिथि')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false} align="right">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {loading ? (
              <VFLoadingTableRows rows={3} cols={6} />
            ) : passes.length === 0 ? (
              <VFTableRow>
                <VFTableCell colSpan={6} className="py-4 text-center text-xs text-muted-foreground">
                  {tr('No visiting or gate passes issued for this student yet.', 'इस छात्र के लिए अभी कोई विजिटिंग पास जारी नहीं हुआ है।')}
                </VFTableCell>
              </VFTableRow>
            ) : (
              passes.map((p) => (
                <VFTableRow
                  key={p.id}
                  onClick={() => setSelectedPass(p)}
                  className={cn('cursor-pointer', selectedPass?.id === p.id && 'bg-primary/5')}
                >
                  <VFTableCell className="font-mono font-bold text-primary">
                    <span className="inline-flex items-center gap-1">
                      <IdCard className="h-3.5 w-3.5" />
                      {p.pass_number}
                    </span>
                  </VFTableCell>
                  <VFTableCell>{passTypeLabel(p.pass_type)}</VFTableCell>
                  <VFTableCell>
                    {p.pickup_person_name}
                    {p.pickup_phone ? <span className="text-slate-500 font-mono"> · {p.pickup_phone}</span> : null}
                  </VFTableCell>
                  <VFTableCell className="max-w-[220px] truncate">{p.reason}</VFTableCell>
                  <VFTableCell className="font-mono text-slate-600">{fmtDate(p.issue_date)}</VFTableCell>
                  <VFTableCell align="right">
                    <VFBadge
                      variant={
                        p.status === 'returned'
                          ? 'success'
                          : p.status === 'cancelled'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {p.status}
                    </VFBadge>
                  </VFTableCell>
                </VFTableRow>
              ))
            )}
          </VFTableBody>
        </VFTable>
      </VFCard>
    </div>
  );
}
