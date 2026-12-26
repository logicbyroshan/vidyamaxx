export type ExamView =
  | 'overview'
  | 'config'
  | 'timetable'
  | 'marks'
  | 'grading'
  | 'analytics'
  | 'reports';

export interface GradeBand {
  grade: string;
  minPct: number;
  maxPct: number;
  gradePoint: number;
  isPassing: boolean;
  remark: string;
}

export const DEFAULT_GRADE_BANDS: GradeBand[] = [
  { grade: 'A1', minPct: 91, maxPct: 100, gradePoint: 10.0, isPassing: true, remark: 'Outstanding' },
  { grade: 'A2', minPct: 81, maxPct: 90, gradePoint: 9.0, isPassing: true, remark: 'Excellent' },
  { grade: 'B1', minPct: 71, maxPct: 80, gradePoint: 8.0, isPassing: true, remark: 'Very Good' },
  { grade: 'B2', minPct: 61, maxPct: 70, gradePoint: 7.0, isPassing: true, remark: 'Good' },
  { grade: 'C1', minPct: 51, maxPct: 60, gradePoint: 6.0, isPassing: true, remark: 'Above Average' },
  { grade: 'C2', minPct: 41, maxPct: 50, gradePoint: 5.0, isPassing: true, remark: 'Average' },
  { grade: 'D', minPct: 33, maxPct: 40, gradePoint: 4.0, isPassing: true, remark: 'Pass' },
  { grade: 'E', minPct: 0, maxPct: 32, gradePoint: 0.0, isPassing: false, remark: 'Needs Improvement' },
];

const storageKeyFor = (schoolId?: string | null) => `vf-exam-grading-scale:${schoolId || 'default'}`;

export function loadGradeBands(schoolId?: string | null): GradeBand[] {
  if (typeof window === 'undefined') return DEFAULT_GRADE_BANDS;
  try {
    const raw = window.localStorage.getItem(storageKeyFor(schoolId));
    if (!raw) return DEFAULT_GRADE_BANDS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_GRADE_BANDS;
    return parsed
      .map((item) => ({
        grade: String(item.grade || '').trim().toUpperCase(),
        minPct: Number(item.minPct ?? 0),
        maxPct: Number(item.maxPct ?? 100),
        gradePoint: Number(item.gradePoint ?? 0),
        isPassing: Boolean(item.isPassing),
        remark: String(item.remark || ''),
      }))
      .filter((b) => Boolean(b.grade))
      .sort((a, b) => b.minPct - a.minPct);
  } catch {
    return DEFAULT_GRADE_BANDS;
  }
}

export function saveGradeBands(schoolId: string | null | undefined, bands: GradeBand[]): void {
  if (typeof window === 'undefined') return;
  const sorted = [...bands].sort((a, b) => b.minPct - a.minPct);
  window.localStorage.setItem(storageKeyFor(schoolId), JSON.stringify(sorted));
}

export function resetGradeBands(schoolId?: string | null): GradeBand[] {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(storageKeyFor(schoolId));
  }
  return DEFAULT_GRADE_BANDS;
}

export function computeGradeFromBands(
  total: number,
  maxTotal: number,
  isAbsent: boolean,
  bands: GradeBand[] = DEFAULT_GRADE_BANDS
): string {
  if (isAbsent) return 'AB';
  if (maxTotal <= 0) return '—';
  const pct = (total / maxTotal) * 100;
  const sorted = [...bands].sort((a, b) => b.minPct - a.minPct);
  for (const band of sorted) {
    if (pct >= band.minPct) return band.grade;
  }
  return sorted[sorted.length - 1]?.grade || 'E';
}

export function isPassingPercentage(pct: number, bands: GradeBand[] = DEFAULT_GRADE_BANDS): boolean {
  const sorted = [...bands].sort((a, b) => b.minPct - a.minPct);
  for (const band of sorted) {
    if (pct >= band.minPct) return band.isPassing;
  }
  return false;
}
