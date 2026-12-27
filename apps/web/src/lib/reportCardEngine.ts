import { useEffect, useState } from 'react';
import { apiClient } from '@vidyafloww/api';
import { escapeHtml } from '../components/profile/types';

export type ReportCardStage = 'draft' | 'verified' | 'approved' | 'published';

export type ReportCardThemeId = 'navy' | 'saffron' | 'emerald' | 'charcoal';

export type ReportCardFontFamily = 'mukta' | 'georgia' | 'serif' | 'mono';

export interface SubjectMarkRow {
  id: string;
  subject_code: string;
  subject_name: string;
  max_theory: number;
  theory: number;
  max_practical: number;
  practical: number;
  is_absent?: boolean;
}

export interface ReportCardRecord {
  id: string;
  serial_number: string;
  student_id?: string;
  full_name: string;
  admission_number: string;
  class_label: string;
  section_label: string;
  roll_number: string;
  avatar_url: string;
  exam_id?: string;
  exam_name: string;
  session: string;
  issue_date: string;
  attendance_pct: number | null;
  remarks: string;
  subjects: SubjectMarkRow[];
  stage: ReportCardStage;
  source: 'exam_sync' | 'manual' | 'csv';
  updated_at: string;
}

export interface ReportCardTemplateConfig {
  template_name: string;
  school_name: string;
  affiliation_text: string;
  report_title: string;
  session_label: string;
  theme_id: ReportCardThemeId;
  font_family: ReportCardFontFamily;
  background_image?: string;
  logo_image?: string;
  principal_signature_image?: string;
  show_logo: boolean;
  show_student_photo: boolean;
  show_attendance: boolean;
  show_grading_scale: boolean;
  show_class_teacher_sign: boolean;
  show_principal_sign: boolean;
  show_parent_sign: boolean;
  default_remarks: string;
  footer_note: string;
}

export interface ComputedSubjectMark extends SubjectMarkRow {
  obtained: number;
  max_total: number;
  pct: number;
  grade: string;
  passed: boolean;
}

export interface ComputedReportSummary {
  subjects: ComputedSubjectMark[];
  total_obtained: number;
  total_max: number;
  percentage: number;
  overall_grade: string;
  failed_count: number;
  result: 'PASS' | 'COMPARTMENT' | 'FAIL';
}

export const REPORT_CARD_THEMES: Record<
  ReportCardThemeId,
  { name: string; nameHi: string; primary: string; accent: string; tint: string; text: string }
> = {
  navy: {
    name: 'Classic Navy',
    nameHi: 'क्लासिक नेवी',
    primary: '#0f172a',
    accent: '#ea580c',
    tint: '#f8fafc',
    text: '#1e293b',
  },
  saffron: {
    name: 'Heritage Saffron',
    nameHi: 'हेरिटेज केसरिया',
    primary: '#c2410c',
    accent: '#0f172a',
    tint: '#fff7ed',
    text: '#431407',
  },
  emerald: {
    name: 'Academic Green',
    nameHi: 'एकेडमिक हरा',
    primary: '#065f46',
    accent: '#0f172a',
    tint: '#ecfdf5',
    text: '#064e3b',
  },
  charcoal: {
    name: 'Minimal Charcoal',
    nameHi: 'मिनिमल चारकोल',
    primary: '#1f2937',
    accent: '#64748b',
    tint: '#f9fafb',
    text: '#111827',
  },
};

export const GRADING_SCALE = [
  { grade: 'A1', range: '91% – 100%', label: 'Outstanding' },
  { grade: 'A2', range: '81% – 90%', label: 'Excellent' },
  { grade: 'B1', range: '71% – 80%', label: 'Very Good' },
  { grade: 'B2', range: '61% – 70%', label: 'Good' },
  { grade: 'C1', range: '51% – 60%', label: 'Fair' },
  { grade: 'C2', range: '41% – 50%', label: 'Average' },
  { grade: 'D', range: '33% – 40%', label: 'Pass' },
  { grade: 'E', range: 'Below 33%', label: 'Needs Improvement' },
] as const;

export function getReportFontCss(font: ReportCardFontFamily): string {
  switch (font) {
    case 'georgia':
      return 'Georgia, Cambria, "Times New Roman", serif';
    case 'serif':
      return '"Times New Roman", Times, serif';
    case 'mono':
      return '"Courier New", Courier, monospace';
    case 'mukta':
    default:
      return "'Anek Devanagari', system-ui, -apple-system, sans-serif";
  }
}

export function gradeFromPercentage(pct: number): string {
  if (pct >= 91) return 'A1';
  if (pct >= 81) return 'A2';
  if (pct >= 71) return 'B1';
  if (pct >= 61) return 'B2';
  if (pct >= 51) return 'C1';
  if (pct >= 41) return 'C2';
  if (pct >= 33) return 'D';
  return 'E';
}

export function computeReportSummary(subjects: SubjectMarkRow[]): ComputedReportSummary {
  let totalObtained = 0;
  let totalMax = 0;
  let failedCount = 0;

  const computed: ComputedSubjectMark[] = subjects.map((s) => {
    const maxTh = Math.max(0, Number(s.max_theory) || 0);
    const maxPr = Math.max(0, Number(s.max_practical) || 0);
    const maxTotal = maxTh + maxPr;
    const th = s.is_absent ? 0 : Math.min(maxTh, Math.max(0, Number(s.theory) || 0));
    const pr = s.is_absent ? 0 : Math.min(maxPr, Math.max(0, Number(s.practical) || 0));
    const obtained = th + pr;
    const pct = maxTotal > 0 ? (obtained / maxTotal) * 100 : 0;
    const passed = !s.is_absent && maxTotal > 0 && pct >= 33;
    if (!passed && maxTotal > 0) failedCount += 1;
    totalObtained += obtained;
    totalMax += maxTotal;
    return {
      ...s,
      max_theory: maxTh,
      max_practical: maxPr,
      theory: th,
      practical: pr,
      obtained: Math.round(obtained * 100) / 100,
      max_total: Math.round(maxTotal * 100) / 100,
      pct: Math.round(pct * 10) / 10,
      grade: s.is_absent ? 'AB' : gradeFromPercentage(pct),
      passed,
    };
  });

  const percentage = totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : 0;
  const result: 'PASS' | 'COMPARTMENT' | 'FAIL' =
    failedCount === 0 && computed.length > 0
      ? 'PASS'
      : failedCount <= 2 && computed.length > 0
        ? 'COMPARTMENT'
        : 'FAIL';

  return {
    subjects: computed,
    total_obtained: Math.round(totalObtained * 100) / 100,
    total_max: Math.round(totalMax * 100) / 100,
    percentage,
    overall_grade: computed.length === 0 ? '—' : gradeFromPercentage(percentage),
    failed_count: failedCount,
    result: computed.length === 0 ? 'FAIL' : result,
  };
}

export function createDefaultReportCardTemplate(
  schoolName: string,
  session: string,
): ReportCardTemplateConfig {
  return {
    template_name: 'Standard A4 Progress Report',
    school_name: schoolName || 'VidyaFloww School',
    affiliation_text: 'Affiliated to CBSE · School Code: 00000',
    report_title: 'STATEMENT OF MARKS / PROGRESS REPORT',
    session_label: session || '2026-27',
    theme_id: 'navy',
    font_family: 'mukta',
    show_logo: true,
    show_student_photo: true,
    show_attendance: true,
    show_grading_scale: true,
    show_class_teacher_sign: true,
    show_principal_sign: true,
    show_parent_sign: true,
    default_remarks: 'Consistent performance. Keep up the good work.',
    footer_note: 'This is a computer-generated official progress report issued by the school.',
  };
}

export function makeReportSerial(examName = 'RC'): string {
  const prefix = examName.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3) || 'RC';
  return `${prefix}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
}

const RECORDS_EVENT = 'vidyafloww:report-cards-changed';
const TEMPLATE_EVENT = 'vidyafloww:report-card-template-changed';

function recordsKey(schoolId: string): string {
  return `vidyafloww:report-cards:${schoolId || 'default'}`;
}

function templateKey(schoolId: string): string {
  return `vidyafloww:report-card-template:${schoolId || 'default'}`;
}

export function loadReportCards(schoolId: string): ReportCardRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(recordsKey(schoolId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ReportCardRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveReportCards(schoolId: string, rows: ReportCardRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(recordsKey(schoolId), JSON.stringify(rows));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(RECORDS_EVENT, { detail: { schoolId } }));
}

export function loadReportCardTemplate(
  schoolId: string,
  schoolName: string,
  session: string,
): ReportCardTemplateConfig {
  const fallback = createDefaultReportCardTemplate(schoolName, session);
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(templateKey(schoolId));
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<ReportCardTemplateConfig>) };
  } catch {
    return fallback;
  }
}

export function saveReportCardTemplate(
  schoolId: string,
  cfg: ReportCardTemplateConfig,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(templateKey(schoolId), JSON.stringify(cfg));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(TEMPLATE_EVENT, { detail: { schoolId } }));
}

export function useReportCards(schoolId: string): [
  ReportCardRecord[],
  (next: ReportCardRecord[]) => void,
] {
  const [cards, setCards] = useState<ReportCardRecord[]>(() => loadReportCards(schoolId));

  useEffect(() => {
    setCards(loadReportCards(schoolId));
    let active = true;
    if (schoolId) {
      apiClient
        .get<{ results?: Array<{ id: string; examination_id: string; examination_name: string; student_id: string; student_name: string; admission_number: string; class_section_label: string; total_pct: string; grade: string; remarks: string; marks_snapshot?: Array<Record<string, unknown>>; created_at?: string }> }>('/examinations/report-cards/')
        .then((res) => {
          if (!active) return;
          const rows = Array.isArray(res.data?.results) ? res.data.results : [];
          if (rows.length > 0) {
            const local = loadReportCards(schoolId);
            const byId = new Map(local.map((c) => [c.id, c]));
            rows.forEach((r) => {
              if (!byId.has(r.id)) {
                const clsParts = (r.class_section_label || '').split('-');
                byId.set(r.id, {
                  id: r.id,
                  serial_number: r.admission_number || r.id.slice(0, 8),
                  student_id: r.student_id,
                  full_name: r.student_name,
                  admission_number: r.admission_number,
                  class_label: clsParts[0]?.trim() || r.class_section_label,
                  section_label: clsParts[1]?.trim() || '',
                  roll_number: '',
                  avatar_url: '',
                  exam_id: r.examination_id,
                  exam_name: r.examination_name,
                  session: '',
                  issue_date: (r.created_at || '').slice(0, 10),
                  attendance_pct: null,
                  remarks: r.remarks || '',
                  subjects: Array.isArray(r.marks_snapshot) ? (r.marks_snapshot as unknown as SubjectMarkRow[]) : [],
                  stage: 'published',
                  source: 'exam_sync',
                  updated_at: r.created_at || new Date().toISOString(),
                });
              }
            });
            const merged = Array.from(byId.values());
            setCards(merged);
            saveReportCards(schoolId, merged);
          }
        })
        .catch(() => {
          // Offline/unauthenticated fallback retains local cache
        });
    }
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ schoolId: string }>).detail;
      if (!detail || detail.schoolId === schoolId) setCards(loadReportCards(schoolId));
    };
    window.addEventListener(RECORDS_EVENT, onChanged);
    return () => {
      active = false;
      window.removeEventListener(RECORDS_EVENT, onChanged);
    };
  }, [schoolId]);

  return [
    cards,
    (next) => {
      setCards(next);
      saveReportCards(schoolId, next);
    },
  ];
}

export function useReportCardTemplate(
  schoolId: string,
  schoolName: string,
  session: string,
): [ReportCardTemplateConfig, (next: ReportCardTemplateConfig) => void] {
  const [tpl, setTpl] = useState<ReportCardTemplateConfig>(() =>
    loadReportCardTemplate(schoolId, schoolName, session),
  );

  useEffect(() => {
    const fallback = createDefaultReportCardTemplate(schoolName, session);
    setTpl(loadReportCardTemplate(schoolId, schoolName, session));
    let active = true;
    if (schoolId) {
      apiClient
        .get<{ config?: Partial<ReportCardTemplateConfig> }>('/examinations/report-card-template/')
        .then((res) => {
          if (!active) return;
          const remoteCfg = res.data?.config;
          if (remoteCfg && typeof remoteCfg === 'object' && Object.keys(remoteCfg).length > 0) {
            const merged = { ...fallback, ...remoteCfg };
            setTpl(merged);
            saveReportCardTemplate(schoolId, merged);
          }
        })
        .catch(() => {
          // Retain local cache when offline or unauthenticated
        });
    }
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ schoolId: string }>).detail;
      if (!detail || detail.schoolId === schoolId) {
        setTpl(loadReportCardTemplate(schoolId, schoolName, session));
      }
    };
    window.addEventListener(TEMPLATE_EVENT, onChanged);
    return () => {
      active = false;
      window.removeEventListener(TEMPLATE_EVENT, onChanged);
    };
  }, [schoolId, schoolName, session]);

  return [
    tpl,
    (next) => {
      setTpl(next);
      saveReportCardTemplate(schoolId, next);
      if (schoolId) {
        apiClient
          .put('/examinations/report-card-template/', {
            name: next.report_title || 'Standard Report Card Template',
            config: next,
          })
          .catch(() => {
            // Keep local mirror if server save fails offline
          });
      }
    },
  ];
}

/**
 * Parses CSV into grouped student ReportCardRecord objects.
 * Columns (header optional):
 *   full_name, admission_number, class, section, roll_number, exam_name,
 *   subject, theory, max_theory, practical, max_practical, attendance_pct, remarks
 */
export function parseReportCardCsv(raw: string, defaultSession: string): ReportCardRecord[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const startIdx = /name|admission|subject/i.test(lines[0]) ? 1 : 0;
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const grouped = new Map<string, ReportCardRecord>();

  for (let i = startIdx; i < lines.length; i += 1) {
    const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    const fullName = cols[0] || '';
    const admNo = cols[1] || '';
    const subjectName = cols[6] || '';
    if (!fullName || !admNo || !subjectName) continue;

    const examName = cols[5] || 'Annual Examination';
    const key = `${admNo.toLowerCase()}::${examName.toLowerCase()}`;
    let existing = grouped.get(key);
    if (!existing) {
      const attRaw = cols[11] ? Number(cols[11]) : NaN;
      existing = {
        id: `rc-csv-${admNo.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}-${i}`,
        serial_number: makeReportSerial(examName),
        full_name: fullName,
        admission_number: admNo,
        class_label: cols[2] || '—',
        section_label: cols[3] || '—',
        roll_number: cols[4] || '—',
        avatar_url: '',
        exam_name: examName,
        session: defaultSession || '2026-27',
        issue_date: today,
        attendance_pct: Number.isFinite(attRaw) ? Math.max(0, Math.min(100, attRaw)) : null,
        remarks: cols[12] || '',
        subjects: [],
        stage: 'draft',
        source: 'csv',
        updated_at: now,
      };
      grouped.set(key, existing);
    }

    const th = Number(cols[7]) || 0;
    const maxTh = cols[8] !== undefined && cols[8] !== '' ? Number(cols[8]) : 80;
    const pr = Number(cols[9]) || 0;
    const maxPr = cols[10] !== undefined && cols[10] !== '' ? Number(cols[10]) : 20;

    existing.subjects.push({
      id: `sub-${i}-${Math.random().toString(36).slice(2, 6)}`,
      subject_code: subjectName.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || 'SUB',
      subject_name: subjectName,
      theory: th,
      max_theory: maxTh,
      practical: pr,
      max_practical: maxPr,
    });
  }

  return Array.from(grouped.values());
}

/**
 * Generates crisp A4 Portrait print HTML for one or more report cards (1 card per page).
 */
export function renderReportCardsPrintHtml(
  cards: ReportCardRecord[],
  tpl: ReportCardTemplateConfig,
): string {
  const theme = REPORT_CARD_THEMES[tpl.theme_id] ?? REPORT_CARD_THEMES.navy;
  const fontCss = getReportFontCss(tpl.font_family);
  const hasBg = Boolean(tpl.background_image);

  const pages = cards
    .map((card) => {
      const summary = computeReportSummary(card.subjects);
      const initials = (card.full_name || 'ST')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || '')
        .join('');

      const rowsHtml = summary.subjects
        .map(
          (s, idx) => `
          <tr class="${idx % 2 === 1 ? 'alt' : ''}">
            <td class="left bold">${escapeHtml(s.subject_name)}</td>
            <td class="mono">${s.max_theory}</td>
            <td class="mono">${s.is_absent ? 'AB' : s.theory}</td>
            <td class="mono">${s.max_practical}</td>
            <td class="mono">${s.is_absent ? 'AB' : s.practical}</td>
            <td class="mono bold">${s.is_absent ? 'AB' : s.obtained}</td>
            <td class="mono">${s.max_total}</td>
            <td class="mono bold ${s.passed ? 'pass-txt' : 'fail-txt'}">${escapeHtml(s.grade)}</td>
          </tr>`,
        )
        .join('');

      const scaleHtml = tpl.show_grading_scale
        ? `
        <div class="scale-box">
          <div class="scale-title">Grading Scale</div>
          <div class="scale-grid">
            ${GRADING_SCALE.map((g) => `<span><strong>${g.grade}</strong>: ${g.range}</span>`).join('')}
          </div>
        </div>`
        : '';

      const bgStyle = hasBg
        ? `background-image:url('${escapeHtml(tpl.background_image!)}');background-size:100% 100%;background-repeat:no-repeat;`
        : '';

      const resultClass =
        summary.result === 'PASS' ? 'res-pass' : summary.result === 'COMPARTMENT' ? 'res-comp' : 'res-fail';

      return `
      <div class="sheet ${hasBg ? 'has-bg' : ''}" style="font-family:${fontCss};${bgStyle}">
        <div class="inner ${hasBg ? '' : 'bordered'}">
          <div class="hdr" style="border-bottom:3px solid ${theme.primary};">
            <div class="hdr-left">
              ${
                tpl.show_logo && tpl.logo_image
                  ? `<img class="logo" src="${escapeHtml(tpl.logo_image)}" alt="Logo" />`
                  : tpl.show_logo
                    ? `<div class="logo-ph" style="background:${theme.primary};">${escapeHtml((tpl.school_name || 'VF').slice(0, 2).toUpperCase())}</div>`
                    : ''
              }
              <div>
                <div class="school-name" style="color:${theme.primary};">${escapeHtml(tpl.school_name)}</div>
                ${tpl.affiliation_text ? `<div class="affil">${escapeHtml(tpl.affiliation_text)}</div>` : ''}
              </div>
            </div>
            <div class="hdr-right">
              <div class="badge-top" style="background:${theme.accent};">SESSION ${escapeHtml(card.session || tpl.session_label)}</div>
              <div class="serial">Ref: ${escapeHtml(card.serial_number)}</div>
            </div>
          </div>

          <div class="doc-title" style="background:${theme.tint};color:${theme.primary};border-color:${theme.primary}33;">
            ${escapeHtml(tpl.report_title)} — ${escapeHtml(card.exam_name.toUpperCase())}
          </div>

          <div class="student-box">
            <div class="student-grid">
              <div><span class="k">Student Name</span><span class="v bold">${escapeHtml(card.full_name)}</span></div>
              <div><span class="k">Admission No.</span><span class="v mono">${escapeHtml(card.admission_number)}</span></div>
              <div><span class="k">Class &amp; Section</span><span class="v">${escapeHtml(card.class_label)} - ${escapeHtml(card.section_label)}</span></div>
              <div><span class="k">Roll No.</span><span class="v mono">${escapeHtml(card.roll_number)}</span></div>
              <div><span class="k">Examination</span><span class="v">${escapeHtml(card.exam_name)}</span></div>
              <div><span class="k">Issue Date</span><span class="v mono">${escapeHtml(card.issue_date)}</span></div>
            </div>
            ${
              tpl.show_student_photo
                ? `<div class="photo">${card.avatar_url ? `<img src="${escapeHtml(card.avatar_url)}" alt="${escapeHtml(card.full_name)}" />` : escapeHtml(initials)}</div>`
                : ''
            }
          </div>

          <table class="marks-table">
            <thead>
              <tr style="background:${theme.primary};color:#fff;">
                <th class="left">Subject</th>
                <th>Max Th.</th>
                <th>Theory</th>
                <th>Max Pr.</th>
                <th>Prac.</th>
                <th>Total</th>
                <th>Max Tot.</th>
                <th>Grade</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || '<tr><td colspan="8" style="padding:18px;color:#64748b;">No subject marks recorded.</td></tr>'}
            </tbody>
            <tfoot>
              <tr style="background:${theme.tint};">
                <td class="left bold" colspan="5">Grand Total</td>
                <td class="mono bold">${summary.total_obtained}</td>
                <td class="mono bold">${summary.total_max}</td>
                <td class="mono bold" style="color:${theme.primary};">${escapeHtml(summary.overall_grade)}</td>
              </tr>
            </tfoot>
          </table>

          <div class="summary-strip">
            <div class="sum-cell"><div class="sk">Total Marks</div><div class="sv mono">${summary.total_obtained} / ${summary.total_max}</div></div>
            <div class="sum-cell"><div class="sk">Percentage</div><div class="sv mono">${summary.percentage.toFixed(1)}%</div></div>
            <div class="sum-cell"><div class="sk">Overall Grade</div><div class="sv" style="color:${theme.primary};">${escapeHtml(summary.overall_grade)}</div></div>
            ${
              tpl.show_attendance
                ? `<div class="sum-cell"><div class="sk">Attendance</div><div class="sv mono">${card.attendance_pct !== null ? `${card.attendance_pct}%` : '—'}</div></div>`
                : ''
            }
            <div class="sum-cell"><div class="sk">Final Result</div><div class="sv ${resultClass}">${escapeHtml(summary.result)}</div></div>
          </div>

          <div class="remarks-box">
            <strong>Remarks:</strong> ${escapeHtml(card.remarks || tpl.default_remarks)}
          </div>

          ${scaleHtml}

          <div class="signs">
            ${tpl.show_class_teacher_sign ? `<div class="sign-col"><div class="sign-line"></div><div class="sign-lbl">Class Teacher</div></div>` : '<div></div>'}
            ${tpl.show_parent_sign ? `<div class="sign-col"><div class="sign-line"></div><div class="sign-lbl">Parent / Guardian</div></div>` : '<div></div>'}
            ${
              tpl.show_principal_sign
                ? `<div class="sign-col">
                    ${tpl.principal_signature_image ? `<img class="sig-img" src="${escapeHtml(tpl.principal_signature_image)}" alt="Signature" />` : '<div class="sig-spacer"></div>'}
                    <div class="sign-line"></div>
                    <div class="sign-lbl">Principal</div>
                  </div>`
                : '<div></div>'
            }
          </div>

          ${tpl.footer_note ? `<div class="ftr-note">${escapeHtml(tpl.footer_note)}</div>` : ''}
        </div>
      </div>`;
    })
    .join('');

  return `
    <style>
      @page { size: A4 portrait; margin: 10mm; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      body { margin: 0; padding: 0; color: #0f172a; background: #fff; }
      .sheet { width: 190mm; min-height: 277mm; margin: 0 auto; page-break-after: always; display: flex; flex-direction: column; }
      .sheet:last-child { page-break-after: auto; }
      .inner { flex: 1; padding: 14px 18px; display: flex; flex-direction: column; gap: 12px; }
      .inner.bordered { border: 2px solid #0f172a; outline: 1px solid #94a3b8; outline-offset: -5px; }
      .hdr { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding-bottom: 10px; }
      .hdr-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
      .logo { width: 52px; height: 52px; object-fit: contain; border: 1px solid #e2e8f0; border-radius: 3px; background: #fff; padding: 2px; }
      .logo-ph { width: 48px; height: 48px; border-radius: 3px; color: #fff; font-weight: 800; font-size: 16px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .school-name { font-size: 19px; font-weight: 800; line-height: 1.15; letter-spacing: -0.01em; }
      .affil { font-size: 10px; color: #475569; margin-top: 2px; }
      .hdr-right { text-align: right; flex-shrink: 0; }
      .badge-top { color: #fff; font-size: 9px; font-weight: 800; padding: 3px 8px; border-radius: 2px; display: inline-block; letter-spacing: 0.04em; }
      .serial { font-family: monospace; font-size: 9px; color: #475569; margin-top: 4px; }
      .doc-title { text-align: center; font-size: 12px; font-weight: 800; letter-spacing: 0.06em; padding: 6px 10px; border: 1px solid #cbd5e1; border-radius: 2px; }
      .student-box { display: flex; gap: 12px; align-items: center; border: 1px solid #cbd5e1; border-radius: 2px; padding: 10px 12px; background: #fff; }
      .student-grid { flex: 1; display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px 16px; }
      .student-grid .k { display: block; font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; font-weight: 700; }
      .student-grid .v { display: block; font-size: 11px; color: #0f172a; }
      .photo { width: 22mm; height: 26mm; border: 1px solid #94a3b8; border-radius: 2px; overflow: hidden; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 800; color: #475569; background: #f1f5f9; flex-shrink: 0; }
      .photo img { width: 100%; height: 100%; object-fit: cover; }
      .marks-table { width: 100%; border-collapse: collapse; font-size: 10.5px; border: 1px solid #cbd5e1; }
      .marks-table th, .marks-table td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: center; }
      .marks-table th { font-size: 9.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.03em; }
      .marks-table tr.alt { background: #f8fafc; }
      .marks-table tfoot td { border-top: 2px solid #0f172a; }
      .left { text-align: left !important; }
      .bold { font-weight: 700; }
      .mono { font-family: monospace; }
      .pass-txt { color: #047857; }
      .fail-txt { color: #b91c1c; }
      .summary-strip { display: flex; gap: 8px; }
      .sum-cell { flex: 1; border: 1px solid #cbd5e1; border-radius: 2px; padding: 7px 8px; text-align: center; background: #f8fafc; }
      .sk { font-size: 8px; text-transform: uppercase; color: #64748b; font-weight: 700; letter-spacing: 0.04em; }
      .sv { font-size: 12px; font-weight: 800; margin-top: 2px; }
      .res-pass { color: #047857; }
      .res-comp { color: #b45309; }
      .res-fail { color: #b91c1c; }
      .remarks-box { border: 1px solid #cbd5e1; border-radius: 2px; padding: 8px 12px; font-size: 10.5px; color: #1e293b; background: #fff; }
      .scale-box { border: 1px solid #e2e8f0; border-radius: 2px; padding: 6px 10px; background: #f8fafc; }
      .scale-title { font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #475569; margin-bottom: 4px; letter-spacing: 0.04em; }
      .scale-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px 10px; font-size: 9px; color: #334155; }
      .signs { margin-top: auto; padding-top: 28px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; align-items: end; }
      .sign-col { text-align: center; }
      .sig-img { height: 32px; width: auto; max-width: 110px; object-fit: contain; margin: 0 auto 2px; display: block; }
      .sig-spacer { height: 34px; }
      .sign-line { border-top: 1px solid #334155; margin-bottom: 4px; }
      .sign-lbl { font-size: 9.5px; font-weight: 700; color: #334155; text-transform: uppercase; letter-spacing: 0.03em; }
      .ftr-note { font-size: 8.5px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 6px; }
    </style>
    ${pages}
  `;
}
