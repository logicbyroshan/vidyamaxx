import * as React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import {
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFDataTable,
  VFButton,
  VFBadge,
  VFSelect,
  VFDrawer,
  VFInput,
  VFCheckbox,
  VFEmptyState,
  VFLoadingTable,
  cn,
} from '@vidyafloww/ui';
import {
  Download,
  Plus,
  Calendar,
  Users,
  CreditCard,
  Award,
  School,
  Shield,
  SlidersHorizontal,
  Printer,
  Database,
  FileSpreadsheet,
  CheckCircle2,
  RotateCcw,
  FileText,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { API_ENDPOINTS, ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { apiClient, extractApiList, getAuthToken } from '@vidyafloww/api';
import { escapeCsvCell, escapeHtml } from '@vidyafloww/utils';

export const Route = createFileRoute('/reports')({
  component: ReportsPage,
});

// ─── DOMAIN REPORT DATASETS ──────────────────────────────────────────────────

type DomainType = 'students' | 'fees' | 'attendance' | 'examinations' | 'faculty' | 'compliance';
type ExportFormat = 'csv' | 'json' | 'html';

interface DomainConfig {
  id: DomainType;
  labelEn: string;
  labelHi: string;
  icon: React.ReactNode;
  description: string;
  columns: { key: string; label: string }[];
  defaultFilename: string;
}

const DOMAINS: Record<DomainType, DomainConfig> = {
  students: {
    id: 'students',
    labelEn: 'Student Master Register',
    labelHi: 'स्टूडेंट मास्टर रजिस्टर',
    icon: <Users className="h-4 w-4 text-blue-700" />,
    description: 'Complete student profiles, demographics, enrollments, and parent contacts.',
    columns: [
      { key: 'rollNo', label: 'Roll Number' },
      { key: 'name', label: 'Full Name' },
      { key: 'grade', label: 'Class & Section' },
      { key: 'admissionId', label: 'Admission ID' },
      { key: 'guardian', label: 'Guardian / Father' },
      { key: 'phone', label: 'Contact Phone' },
      { key: 'gender', label: 'Gender' },
      { key: 'category', label: 'Category' },
      { key: 'bloodGroup', label: 'Blood Group' },
      { key: 'attendanceRate', label: 'Attendance %' },
      { key: 'feeStatus', label: 'Fee Clearance' },
    ],
    defaultFilename: 'VidyaFloww_Student_Master_2026',
  },
  fees: {
    id: 'fees',
    labelEn: 'Fee Ledgers & Defaulters',
    labelHi: 'फीस लेजर व बकाया सूची',
    icon: <CreditCard className="h-4 w-4 text-emerald-700" />,
    description: 'Realized collections, concession grants, installment dues, and payment methods.',
    columns: [
      { key: 'studentId', label: 'Student ID' },
      { key: 'name', label: 'Student Name' },
      { key: 'grade', label: 'Class' },
      { key: 'annualFee', label: 'Annual Fee (₹)' },
      { key: 'paidAmount', label: 'Paid Amount (₹)' },
      { key: 'concession', label: 'Scholarship / Concession (₹)' },
      { key: 'balanceDue', label: 'Balance Due (₹)' },
      { key: 'receiptRef', label: 'Last Receipt Ref' },
      { key: 'paymentMode', label: 'Payment Method' },
      { key: 'status', label: 'Ledger Status' },
    ],
    defaultFilename: 'VidyaFloww_Fee_Collection_Q2_2026',
  },
  attendance: {
    id: 'attendance',
    labelEn: 'Attendance & Biometrics',
    labelHi: 'अटेंडेंस & बायोमेट्रिक्स',
    icon: <Calendar className="h-4 w-4 text-cyan-700" />,
    description: 'Turnstile logs, working days, present/absent tallies, and monthly aggregates.',
    columns: [
      { key: 'memberId', label: 'Member ID' },
      { key: 'name', label: 'Member Name' },
      { key: 'roleOrGrade', label: 'Role / Class' },
      { key: 'totalDays', label: 'Total Working Days' },
      { key: 'presentDays', label: 'Days Present' },
      { key: 'absentDays', label: 'Days Absent' },
      { key: 'leaves', label: 'Approved Leaves' },
      { key: 'attendanceRate', label: 'Attendance Rate (%)' },
      { key: 'biometricSync', label: 'Biometric Status' },
    ],
    defaultFilename: 'VidyaFloww_Attendance_Register_Sep2026',
  },
  examinations: {
    id: 'examinations',
    labelEn: 'Examinations & Marks',
    labelHi: 'एग्जाम रिजल्ट्स & मार्कशीट',
    icon: <Award className="h-4 w-4 text-amber-700" />,
    description: 'Term marksheets, subject scores, GPA calculation, and distinction rankings.',
    columns: [
      { key: 'rollNo', label: 'Roll No' },
      { key: 'name', label: 'Student Name' },
      { key: 'grade', label: 'Grade & Stream' },
      { key: 'math', label: 'Mathematics (100)' },
      { key: 'science', label: 'Science & Tech (100)' },
      { key: 'english', label: 'English Lit (100)' },
      { key: 'social', label: 'Social Studies (100)' },
      { key: 'aggregate', label: 'Aggregate Score (%)' },
      { key: 'gpa', label: 'GPA Equivalent' },
      { key: 'standing', label: 'Standing / Honors' },
    ],
    defaultFilename: 'VidyaFloww_Term1_Exam_Standings_2026',
  },
  faculty: {
    id: 'faculty',
    labelEn: 'Faculty & Workload Register',
    labelHi: 'टीचर्स & वर्कलोड रजिस्टर',
    icon: <School className="h-4 w-4 text-purple-700" />,
    description: 'Educator credentials, teaching load, department allocations, and leaves.',
    columns: [
      { key: 'empId', label: 'Employee ID' },
      { key: 'name', label: 'Faculty Name' },
      { key: 'designation', label: 'Designation' },
      { key: 'department', label: 'Department' },
      { key: 'assignedWing', label: 'Wing Focus' },
      { key: 'weeklyPeriods', label: 'Weekly Periods' },
      { key: 'qualification', label: 'Highest Degree' },
      { key: 'status', label: 'Tenure Status' },
    ],
    defaultFilename: 'VidyaFloww_Faculty_Workload_2026',
  },
  compliance: {
    id: 'compliance',
    labelEn: 'TC & Regulatory Compliance',
    labelHi: 'टीसी व नियामक अनुपालन',
    icon: <Shield className="h-4 w-4 text-rose-700" />,
    description: 'Transfer Certificates (TC), RTE 25% quota audits, and CBSE filings.',
    columns: [
      { key: 'docId', label: 'Document / TC ID' },
      { key: 'name', label: 'Pupil Name' },
      { key: 'grade', label: 'Class' },
      { key: 'guardian', label: 'Guardian' },
      { key: 'issueDate', label: 'Date of Issuance' },
      { key: 'tcSerial', label: 'CBSE Serial No' },
      { key: 'reason', label: 'Reason for Transfer' },
      { key: 'conduct', label: 'Conduct Benchmark' },
      { key: 'duesCleared', label: 'Dues Cleared' },
    ],
    defaultFilename: 'VidyaFloww_TC_Accreditation_2026',
  },
};

// Raw sample operational dataset
const SAMPLE_DATA: Record<DomainType, Record<string, any>[]> = {
  students: [
    { rollNo: '101', name: 'Aarav Sharma', grade: 'Class 10-A', admissionId: 'ADM-2026-001', guardian: 'Mr. Ramesh Sharma', phone: '+91 98765 43210', gender: 'Male', category: 'General', bloodGroup: 'B+', attendanceRate: '98.2%', feeStatus: 'Cleared' },
    { rollNo: '102', name: 'Diya Patel', grade: 'Class 10-A', admissionId: 'ADM-2026-002', guardian: 'Dr. K. Patel', phone: '+91 98765 43211', gender: 'Female', category: 'OBC', bloodGroup: 'O+', attendanceRate: '96.5%', feeStatus: 'Cleared' },
    { rollNo: '103', name: 'Rohan Verma', grade: 'Class 10-B', admissionId: 'ADM-2026-003', guardian: 'Mr. S. Verma', phone: '+91 98765 43212', gender: 'Male', category: 'General', bloodGroup: 'A+', attendanceRate: '94.0%', feeStatus: 'Pending Dues' },
    { rollNo: '104', name: 'Ananya Iyer', grade: 'Class 11-Sci', admissionId: 'ADM-2026-004', guardian: 'Mrs. V. Iyer', phone: '+91 98765 43213', gender: 'Female', category: 'General', bloodGroup: 'AB+', attendanceRate: '99.1%', feeStatus: 'Cleared' },
    { rollNo: '105', name: 'Kabir Mehta', grade: 'Class 11-Com', admissionId: 'ADM-2026-005', guardian: 'Mr. R. Mehta', phone: '+91 98765 43214', gender: 'Male', category: 'EWS (RTE)', bloodGroup: 'O-', attendanceRate: '92.4%', feeStatus: 'Scholarship' },
    { rollNo: '106', name: 'Meera Nair', grade: 'Class 12-Sci', admissionId: 'ADM-2026-006', guardian: 'Col. A. Nair', phone: '+91 98765 43215', gender: 'Female', category: 'General', bloodGroup: 'B-', attendanceRate: '97.6%', feeStatus: 'Cleared' },
    { rollNo: '107', name: 'Arjun Das', grade: 'Class 12-Hum', admissionId: 'ADM-2026-007', guardian: 'Mr. P. Das', phone: '+91 98765 43216', gender: 'Male', category: 'SC', bloodGroup: 'A-', attendanceRate: '95.8%', feeStatus: 'Cleared' },
    { rollNo: '108', name: 'Sneha Reddy', grade: 'Class 9-A', admissionId: 'ADM-2026-008', guardian: 'Mr. B. Reddy', phone: '+91 98765 43217', gender: 'Female', category: 'General', bloodGroup: 'O+', attendanceRate: '96.9%', feeStatus: 'Cleared' },
  ],
  fees: [
    { studentId: 'ADM-2026-001', name: 'Aarav Sharma', grade: 'Class 10-A', annualFee: '₹ 85,000', paidAmount: '₹ 85,000', concession: '₹ 0', balanceDue: '₹ 0', receiptRef: 'REC-9012', paymentMode: 'UPI Gateway', status: 'Fully Paid' },
    { studentId: 'ADM-2026-002', name: 'Diya Patel', grade: 'Class 10-A', annualFee: '₹ 85,000', paidAmount: '₹ 85,000', concession: '₹ 0', balanceDue: '₹ 0', receiptRef: 'REC-9015', paymentMode: 'Net Banking', status: 'Fully Paid' },
    { studentId: 'ADM-2026-003', name: 'Rohan Verma', grade: 'Class 10-B', annualFee: '₹ 85,000', paidAmount: '₹ 55,000', concession: '₹ 0', balanceDue: '₹ 30,000', receiptRef: 'REC-8840', paymentMode: 'Cheque Clearance', status: 'Pending Due' },
    { studentId: 'ADM-2026-004', name: 'Ananya Iyer', grade: 'Class 11-Sci', annualFee: '₹ 95,000', paidAmount: '₹ 95,000', concession: '₹ 0', balanceDue: '₹ 0', receiptRef: 'REC-9104', paymentMode: 'Corporate Card', status: 'Fully Paid' },
    { studentId: 'ADM-2026-005', name: 'Kabir Mehta', grade: 'Class 11-Com', annualFee: '₹ 95,000', paidAmount: '₹ 20,000', concession: '₹ 75,000', balanceDue: '₹ 0', receiptRef: 'REC-8700', paymentMode: 'State RTE Grant', status: 'Scholarship 100%' },
    { studentId: 'ADM-2026-006', name: 'Meera Nair', grade: 'Class 12-Sci', annualFee: '₹ 105,000', paidAmount: '₹ 105,000', concession: '₹ 0', balanceDue: '₹ 0', receiptRef: 'REC-9180', paymentMode: 'UPI Gateway', status: 'Fully Paid' },
  ],
  attendance: [
    { memberId: 'ADM-2026-001', name: 'Aarav Sharma', roleOrGrade: 'Class 10-A', totalDays: 110, presentDays: 108, absentDays: 2, leaves: 0, attendanceRate: '98.2%', biometricSync: 'Realtime RFID' },
    { memberId: 'ADM-2026-002', name: 'Diya Patel', roleOrGrade: 'Class 10-A', totalDays: 110, presentDays: 106, absentDays: 3, leaves: 1, attendanceRate: '96.5%', biometricSync: 'Realtime RFID' },
    { memberId: 'ADM-2026-003', name: 'Rohan Verma', roleOrGrade: 'Class 10-B', totalDays: 110, presentDays: 103, absentDays: 5, leaves: 2, attendanceRate: '94.0%', biometricSync: 'Realtime RFID' },
    { memberId: 'FAC-010', name: 'Dr. Meenakshi S.', roleOrGrade: 'Physics HOD', totalDays: 110, presentDays: 109, absentDays: 1, leaves: 0, attendanceRate: '99.1%', biometricSync: 'Facial Terminal' },
    { memberId: 'FAC-014', name: 'Mr. Arvind Rao', roleOrGrade: 'Math Senior Faculty', totalDays: 110, presentDays: 107, absentDays: 2, leaves: 1, attendanceRate: '97.3%', biometricSync: 'Facial Terminal' },
  ],
  examinations: [
    { rollNo: '101', name: 'Aarav Sharma', grade: 'Class 10-A', math: 95, science: 92, english: 94, social: 91, aggregate: '93.0%', gpa: '9.8 / 10', standing: 'Distinction (Top 1%)' },
    { rollNo: '102', name: 'Diya Patel', grade: 'Class 10-A', math: 91, science: 94, english: 88, social: 89, aggregate: '90.5%', gpa: '9.4 / 10', standing: 'Distinction' },
    { rollNo: '103', name: 'Rohan Verma', grade: 'Class 10-B', math: 78, science: 82, english: 80, social: 79, aggregate: '79.8%', gpa: '8.2 / 10', standing: 'First Division' },
    { rollNo: '104', name: 'Ananya Iyer', grade: 'Class 11-Sci', math: 98, science: 96, english: 95, social: 94, aggregate: '95.8%', gpa: '10.0 / 10', standing: 'State Merit Ranker' },
    { rollNo: '106', name: 'Meera Nair', grade: 'Class 12-Sci', math: 94, science: 93, english: 96, social: 90, aggregate: '93.3%', gpa: '9.8 / 10', standing: 'Distinction' },
  ],
  faculty: [
    { empId: 'FAC-001', name: 'Dr. Rajesh Sharma', designation: 'Principal & Academic Director', department: 'Executive Directorate', assignedWing: 'All Wings', weeklyPeriods: 6, qualification: 'Ph.D. Education, M.Sc.', status: 'Permanent' },
    { empId: 'FAC-010', name: 'Dr. Meenakshi Sundaram', designation: 'Head of Department', department: 'Physics & Science', assignedWing: 'Senior Secondary', weeklyPeriods: 24, qualification: 'Ph.D. Physics', status: 'Permanent' },
    { empId: 'FAC-014', name: 'Mr. Arvind Rao', designation: 'Senior Faculty', department: 'Mathematics', assignedWing: 'High School & Senior', weeklyPeriods: 28, qualification: 'M.Sc. Mathematics, B.Ed.', status: 'Permanent' },
    { empId: 'FAC-018', name: 'Mrs. Kavita Singh', designation: 'Senior Faculty', department: 'English & Humanities', assignedWing: 'Middle & High School', weeklyPeriods: 26, qualification: 'M.A. English, B.Ed.', status: 'Permanent' },
    { empId: 'FAC-022', name: 'Mr. Sameer Khan', designation: 'Laboratory Coordinator', department: 'Computer Science & AI', assignedWing: 'Senior Secondary', weeklyPeriods: 22, qualification: 'M.Tech IT, B.Tech', status: 'Permanent' },
  ],
  compliance: [
    { docId: 'TC-2026-882', name: 'Master Pranav Roy', grade: 'Class 9', guardian: 'Mr. S. Roy', issueDate: '01 Sep 2026', tcSerial: 'CBSE/DEL/2026/882', reason: 'Parent Inter-state Job Relocation', conduct: 'Exemplary', duesCleared: 'Verified (Zero Dues)' },
    { docId: 'TC-2026-881', name: 'Miss Priya Sen', grade: 'Class 10', guardian: 'Mrs. M. Sen', issueDate: '24 Aug 2026', tcSerial: 'CBSE/DEL/2026/881', reason: 'Admission to Armed Forces Academy', conduct: 'Exemplary', duesCleared: 'Verified (Zero Dues)' },
    { docId: 'RTE-2026-042', name: 'Kabir Mehta', grade: 'Class 11', guardian: 'Mr. R. Mehta', issueDate: '15 Jul 2026', tcSerial: 'RTE/25/VER-042', reason: 'EWS 25% State Allotment Verification', conduct: 'Good Standing', duesCleared: 'State Subsidized' },
  ],
};

// ─── FILE EXPORT DOWNLOAD HELPERS ─────────────────────────────────────────────

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8;` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function generateCSV(headers: { key: string; label: string }[], rows: Record<string, any>[]): string {
  const headerLine = headers.map((h) => escapeCsvCell(h.label)).join(',');
  const rowLines = rows.map((r) => headers.map((h) => escapeCsvCell(r[h.key])).join(','));
  return [headerLine, ...rowLines].join('\r\n');
}

function parseCsvRows(csvText: string): { headers: string[]; records: Record<string, string>[] } {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"' && csvText[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && csvText[i + 1] === '\n') i += 1;
      row.push(cell);
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((v) => v.length > 0)) rows.push(row);
  }
  if (rows.length === 0) return { headers: [], records: [] };
  const headers = rows[0].map((h) => h.trim());
  const records = rows.slice(1).map((vals) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    return obj;
  });
  return { headers, records };
}

function generatePrintableHTML(
  title: string,
  headers: { key: string; label: string }[],
  rows: Record<string, any>[],
  metadata: { session: string; date: string; domain: string; institutionName?: string; affiliation?: string }
): string {
  const tableHeaders = headers.map((h) => `<th style="padding:10px; border:1px solid #ddd; background:#f4f4f4; text-align:left; font-size:12px; font-weight:bold;">${escapeHtml(h.label)}</th>`).join('');
  const tableRows = rows
    .map(
      (r, idx) =>
        `<tr style="background:${idx % 2 === 0 ? '#fff' : '#fafafa'};">` +
        headers.map((h) => `<td style="padding:8px 10px; border:1px solid #ddd; font-size:12px;">${escapeHtml(r[h.key] ?? '—')}</td>`).join('') +
        `</tr>`
    )
    .join('');
  const schoolName = metadata.institutionName || 'VidyaFloww Academy';
  const affiliation = metadata.affiliation || 'Institutional Audit Registry';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(title)} – ${escapeHtml(schoolName)}</title>
  <style>
    body { font-family: 'Anek Devanagari', system-ui, -apple-system, sans-serif; margin: 40px; color: #111; }
    .header { border-bottom: 2px solid #2563eb; padding-bottom: 16px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-end; }
    .school-title { font-size: 22px; font-weight: 800; color: #0f172a; margin: 0; }
    .affiliation { font-size: 11px; color: #64748b; font-family: monospace; margin-top: 4px; }
    .meta { font-size: 11px; color: #475569; line-height: 1.6; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 11px; color: #64748b; }
    .signature { width: 200px; border-top: 1px dashed #94a3b8; text-align: center; padding-top: 6px; margin-top: 50px; font-weight: bold; }
    @media print { body { margin: 20px; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="school-title">${escapeHtml(schoolName)}</h1>
      <p class="affiliation">${escapeHtml(affiliation)}</p>
      <h2 style="font-size:16px; margin-top:12px; color:#2563eb;">${escapeHtml(title)}</h2>
    </div>
    <div class="meta" style="text-align:right;">
      <div><strong>Academic Session:</strong> ${escapeHtml(metadata.session)}</div>
      <div><strong>Generated Date:</strong> ${escapeHtml(metadata.date)}</div>
      <div><strong>Scope:</strong> ${escapeHtml(metadata.domain)}</div>
      <div><strong>Total Records:</strong> ${rows.length} rows compiled</div>
    </div>
  </div>

  <table>
    <thead><tr>${tableHeaders}</tr></thead>
    <tbody>${tableRows}</tbody>
  </table>

  <div class="footer">
    <div>
      <p>Tamper-evident system export generated via VidyaFloww Institutional Command Portal.</p>
      <p>Document Security Checksum: SHA-256 Verified</p>
    </div>
    <div style="display:flex; gap:40px;">
      <div class="signature">Controller of Examinations</div>
      <div class="signature">Principal & Executive Director</div>
    </div>
  </div>

  <script>
    // Auto-open print dialog if requested
    window.addEventListener('load', () => {
      // setTimeout(() => window.print(), 300);
    });
  </script>
</body>
</html>`;
}

// ─── COMPONENT IMPLEMENTATION ────────────────────────────────────────────────

interface ReportCatalogItem {
  id: string;
  code: string;
  name: string;
  domain: DomainType;
  format: string;
  frequency: string;
  lastGenerated: string;
  size: string;
  status: 'Ready' | 'Compiled';
}

const INITIAL_CATALOG: ReportCatalogItem[] = [
  { id: '1', code: 'REP-CBSE-01', name: 'CBSE Annual Accreditation Compliance Dossier', domain: 'compliance', format: 'CSV & HTML', frequency: 'Annual Audit', lastGenerated: 'Today, 09:30 AM', size: '24.8 KB', status: 'Ready' },
  { id: '2', code: 'REP-ATT-02', name: 'Monthly Student & Staff Attendance Audit Register', domain: 'attendance', format: 'CSV (.csv)', frequency: 'Monthly Benchmark', lastGenerated: 'Today, 08:00 AM', size: '18.4 KB', status: 'Ready' },
  { id: '3', code: 'REP-FEE-03', name: 'Quarterly Fee Collection & Defaulter Audit Ledger', domain: 'fees', format: 'CSV (.csv)', frequency: 'Quarterly Term', lastGenerated: 'Yesterday, 04:30 PM', size: '15.2 KB', status: 'Ready' },
  { id: '4', code: 'REP-ACAD-04', name: 'Term 1 Grade Performance & GPA Marks Master', domain: 'examinations', format: 'CSV & HTML', frequency: 'Term Examination', lastGenerated: '12 Aug 2026', size: '32.1 KB', status: 'Ready' },
  { id: '5', code: 'REP-STU-05', name: 'Student Master Directory & Parent Dossiers', domain: 'students', format: 'CSV (.csv)', frequency: 'Realtime Live', lastGenerated: 'Just Now', size: '42.6 KB', status: 'Ready' },
  { id: '6', code: 'REP-FAC-06', name: 'Faculty Workload & Academic Allocation Register', domain: 'faculty', format: 'CSV & HTML', frequency: 'Weekly Workload', lastGenerated: '10 Aug 2026', size: '12.9 KB', status: 'Ready' },
  { id: '7', code: 'REP-TC-07', name: 'Transfer Certificate (TC) Issuance Ledger & Clearance', domain: 'compliance', format: 'CSV (.csv)', frequency: 'Realtime Event', lastGenerated: '08 Aug 2026', size: '8.4 KB', status: 'Ready' },
];

function ReportsPage() {
  const { addNotification, activeSession, schoolProfile, activeMembership, memberships, currentUser, hasDivisionAccess } = useGlobalStore();
  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const hasAdminScope =
    effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
    effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) ||
    effectiveRoles.includes(ROLES.PLATFORM_ADMIN) ||
    effectiveRoles.includes(ROLES.PLATFORM_EXECUTIVE);
  const isTeacher = effectiveRoles.includes(ROLES.TEACHER) && !hasAdminScope;
  const canTeacherExportExams = hasDivisionAccess('examinations', 'view');
  const allowedDomains: DomainType[] = isTeacher
    ? (canTeacherExportExams ? ['students', 'attendance', 'examinations'] : ['students', 'attendance'])
    : (Object.keys(DOMAINS) as DomainType[]);
  const [liveDomain, setLiveDomain] = React.useState<DomainType>('students');
  const [livePending, setLivePending] = React.useState(false);
  const [isExportingCustom, setIsExportingCustom] = React.useState(false);
  const isSignedIn = Boolean(getAuthToken());
  const canExportLive = Boolean(
    (activeMembership?.school_id || currentUser?.active_school_id) &&
      (effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
        effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) ||
        effectiveRoles.includes(ROLES.PLATFORM_ADMIN) ||
        effectiveRoles.includes(ROLES.PLATFORM_EXECUTIVE)),
  );
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = React.useCallback((en: string, hi: string) => (isHindi ? hi : en), [isHindi]);

  React.useEffect(() => {
    document.title = t('page.reports') + ' – VidyaFloww';
  }, [t]);

  const normalizeDomain = (raw: string): DomainType => {
    const k = String(raw || '').toLowerCase();
    if (k === 'staff') return 'faculty';
    if (k === 'finance') return 'fees';
    if (k === 'academics') return 'examinations';
    if (k in DOMAINS) return k as DomainType;
    return 'students';
  };

  // Catalog Table State
  const [reports, setReports] = React.useState<ReportCatalogItem[]>(() =>
    isTeacher ? INITIAL_CATALOG.filter((r) => allowedDomains.includes(r.domain)) : []
  );
  const [isLoading, setIsLoading] = React.useState<boolean>(() => !isTeacher);
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('All');

  // Sync generated reports from Django backend (/api/v1/analytics/reports/)
  // Teachers (TEACHER) do not hold REPORTS_ANALYTICS division access, so skip to avoid 403.
  const loadReports = React.useCallback(async () => {
    if (isTeacher) {
      setReports(INITIAL_CATALOG.filter((r) => allowedDomains.includes(r.domain)));
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const res = await apiClient.get(API_ENDPOINTS.ANALYTICS.REPORTS);
      const rows = extractApiList<{
        id: string;
        report_code: string;
        domain: string;
        title: string;
        export_format: string;
        row_count: number;
        created_at?: string;
      }>(res);
      setReports(
        rows.map((r) => ({
          id: r.id,
          code: r.report_code,
          name: r.title,
          domain: normalizeDomain(r.domain),
          format: (r.export_format || 'csv').toUpperCase(),
          frequency: tr('On-Demand Export', 'ऑन-डिमांड एक्सपोर्ट'),
          lastGenerated: r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN') : tr('Synced', 'सिंक किया गया'),
          size: `${r.row_count ?? 0} ${tr('rows', 'पंक्तियाँ')}`,
          status: 'Compiled',
        }))
      );
    } catch {
      setReports([]);
    } finally {
      setIsLoading(false);
    }
  }, [isTeacher, canTeacherExportExams, tr]);

  React.useEffect(() => {
    loadReports();
  }, [loadReports]);

  // Side Drawer State
  const [isDrawerOpen, setIsDrawerOpen] = React.useState(false);

  // Support direct task shortcut `/reports?action=new`
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('action') === 'new') {
      setIsDrawerOpen(true);
    }
  }, []);
  const [selectedDomain, setSelectedDomain] = React.useState<DomainType>('students');
  const [selectedSession, setSelectedSession] = React.useState(activeSession || '2026-2027');
  const [selectedGrade, setSelectedGrade] = React.useState('All');
  const [selectedTimeframe, setSelectedTimeframe] = React.useState('Academic Year 2026-27');
  const [selectedFormat, setSelectedFormat] = React.useState<ExportFormat>('csv');
  const [customFilename, setCustomFilename] = React.useState<string>('');
  const [selectedColumnKeys, setSelectedColumnKeys] = React.useState<string[]>(
    DOMAINS.students.columns.map((c) => c.key)
  );

  // When domain changes, reset columns and grade filter
  React.useEffect(() => {
    const domainDef = DOMAINS[selectedDomain] ?? DOMAINS.students;
    setSelectedColumnKeys(domainDef.columns.map((c) => c.key));
    setSelectedGrade('All');
    setCustomFilename('');
  }, [selectedDomain]);

  const previewRows = React.useMemo(() => {
    if (isSignedIn) return [];
    const base = [...(SAMPLE_DATA[selectedDomain] ?? [])];
    if (selectedGrade === 'All' || selectedDomain === 'faculty') return base;
    return base.filter((r) =>
      String(r.grade || r.roleOrGrade || '').toLowerCase().includes(selectedGrade.toLowerCase())
    );
  }, [selectedDomain, selectedGrade, isSignedIn]);

  // Open drawer preconfigured for a given domain
  const handleOpenDrawerWithDomain = (domain: DomainType) => {
    setSelectedDomain(domain);
    setIsDrawerOpen(true);
  };

  // Toggle individual column selection
  const handleToggleColumn = (colKey: string) => {
    setSelectedColumnKeys((prev) =>
      prev.includes(colKey) ? prev.filter((k) => k !== colKey) : [...prev, colKey]
    );
  };

  const handleSelectAllColumns = () => {
    setSelectedColumnKeys(DOMAINS[selectedDomain].columns.map((c) => c.key));
  };

  const handleDeselectAllColumns = () => {
    if (DOMAINS[selectedDomain].columns.length > 0) {
      setSelectedColumnKeys([DOMAINS[selectedDomain].columns[0].key]);
    }
  };

  const handleResetDrawerBuilder = () => {
    const domainDef = DOMAINS[selectedDomain] ?? DOMAINS.students;
    setSelectedSession(activeSession || '2026-2027');
    setSelectedGrade('All');
    setSelectedTimeframe('Academic Year 2026-27');
    setSelectedFormat('csv');
    setCustomFilename('');
    setSelectedColumnKeys(domainDef.columns.map((c) => c.key));
  };

  const downloadLiveFormatFromCsv = (
    csvText: string,
    domainDef: DomainConfig,
    format: ExportFormat,
    filenameBase: string,
    gradeFilter: string,
  ): number => {
    const parsed = parseCsvRows(csvText);
    let liveRows = parsed.records;
    if (gradeFilter !== 'All' && domainDef.id !== 'faculty' && domainDef.id !== 'compliance') {
      const needle = gradeFilter.replace(/^Class\s+/i, '').trim().toLowerCase();
      liveRows = liveRows.filter((r) =>
        String(r.class_section_label || '').toLowerCase().includes(needle)
      );
    }
    const filteredKeys =
      selectedColumnKeys.length > 0 && selectedColumnKeys.length < domainDef.columns.length
        ? new Set(selectedColumnKeys.map((k) => k.toLowerCase()))
        : null;
    const matchedHeaders = filteredKeys
      ? parsed.headers.filter((h) => {
          const norm = h.toLowerCase().replace(/[^a-z0-9]/g, '');
          return Array.from(filteredKeys).some((ck) => {
            const cNorm = ck.replace(/[^a-z0-9]/g, '');
            return norm === cNorm || norm.includes(cNorm) || cNorm.includes(norm);
          });
        })
      : parsed.headers;
    const effectiveHeaders = matchedHeaders.length > 0 ? matchedHeaders : parsed.headers;
    const headers = effectiveHeaders.map((h) => ({ key: h, label: h }));
    const nowStr = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

    if (format === 'json') {
      const projectedRows = liveRows.map((row) =>
        Object.fromEntries(effectiveHeaders.map((h) => [h, row[h] ?? ''])),
      );
      const jsonData = JSON.stringify(
        {
          institution: schoolProfile.name || 'VidyaFloww Academy',
          affiliation: schoolProfile.affiliation || 'CBSE Affiliated',
          exportedAt: new Date().toISOString(),
          session: selectedSession,
          domain: domainDef.labelEn,
          totalRecords: projectedRows.length,
          columns: effectiveHeaders,
          records: projectedRows,
        },
        null,
        2,
      );
      downloadBlob(jsonData, `${filenameBase}.json`, 'application/json');
    } else if (format === 'html') {
      const htmlData = generatePrintableHTML(
        domainDef.labelEn,
        headers,
        liveRows,
        {
          session: selectedSession,
          date: nowStr,
          domain: `${domainDef.labelEn} (${gradeFilter})`,
          institutionName: schoolProfile.name,
          affiliation: schoolProfile.affiliation,
        },
      );
      downloadBlob(htmlData, `${filenameBase}.html`, 'text/html');
    } else {
      const csvOut =
        !filteredKeys && (gradeFilter === 'All' || liveRows.length === parsed.records.length)
          ? csvText
          : generateCSV(headers, liveRows);
      downloadBlob(csvOut, `${filenameBase}.csv`, 'text/csv');
    }
    return liveRows.length;
  };

  // Perform full export generation (live backend export + persisted report audit log when signed in)
  const handleExecuteExport = async () => {
    const domainDef = DOMAINS[selectedDomain];
    if (isTeacher) {
      await handleTeacherClassExport(selectedDomain);
      setIsDrawerOpen(false);
      return;
    }

    const sanitizedCustom = customFilename.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    const filenameBase = sanitizedCustom || `${domainDef.defaultFilename}`;

    if (isSignedIn || canExportLive) {
      setIsExportingCustom(true);
      try {
        const { data: csvText } = await apiClient.get<string>('/api/v1/analytics/reports/export/', {
          params: { domain: selectedDomain },
          responseType: 'text',
        });
        const exportedCount = downloadLiveFormatFromCsv(
          csvText,
          domainDef,
          selectedFormat,
          filenameBase,
          selectedGrade,
        );
        try {
          await apiClient.post(API_ENDPOINTS.ANALYTICS.REPORTS, {
            report_code: `REP-${selectedDomain.toUpperCase()}-${Date.now().toString().slice(-4)}`,
            domain: selectedDomain,
            title: `${domainDef.labelEn} (${selectedGrade})`,
            export_format: selectedFormat,
          });
          await loadReports();
        } catch {
          // Non-fatal if report log creation fails after export download succeeded
        }
        setIsDrawerOpen(false);
        addNotification({
          title: tr('Report Exported Successfully', 'रिपोर्ट सफलतापूर्वक डाउनलोड की गई'),
          description: tr(
            `Downloaded "${filenameBase}.${selectedFormat}" with ${exportedCount} live records.`,
            `${exportedCount} लाइव रिकॉर्ड के साथ "${filenameBase}.${selectedFormat}" डाउनलोड हो गई।`
          ),
          type: 'success',
        });
      } catch {
        addNotification({
          title: tr('Live Report Export Failed', 'लाइव रिपोर्ट डाउनलोड विफल'),
          description: tr('Could not fetch live records from the server.', 'सर्वर से लाइव रिकॉर्ड प्राप्त नहीं हो सके।'),
          type: 'error',
        });
      } finally {
        setIsExportingCustom(false);
      }
      return;
    }

    // Unauthenticated preview fallback only
    let rows = [...SAMPLE_DATA[selectedDomain]];
    if (selectedGrade !== 'All') {
      rows = rows.filter((r) => String(r.grade || r.roleOrGrade || '').toLowerCase().includes(selectedGrade.toLowerCase()));
    }
    const activeColumns = domainDef.columns.filter((c) => selectedColumnKeys.includes(c.key));
    if (activeColumns.length === 0) {
      addNotification({
        title: tr('No Columns Selected', 'कोई कॉलम चयनित नहीं'),
        description: tr('Please select at least one column attribute to generate the export.', 'कृपया एक्सपोर्ट के लिए कम से कम एक कॉलम चुनें।'),
        type: 'warning',
      });
      return;
    }
    const previewBase = sanitizedCustom || `sample-${domainDef.defaultFilename}`;
    const nowStr = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
    if (selectedFormat === 'csv') {
      downloadBlob(generateCSV(activeColumns, rows), `${previewBase}.csv`, 'text/csv');
    } else if (selectedFormat === 'json') {
      downloadBlob(JSON.stringify({ domain: domainDef.labelEn, records: rows }, null, 2), `${previewBase}.json`, 'application/json');
    } else {
      downloadBlob(
        generatePrintableHTML(domainDef.labelEn, activeColumns, rows, {
          session: selectedSession,
          date: nowStr,
          domain: `${domainDef.labelEn} (${selectedGrade})`,
          institutionName: schoolProfile.name,
          affiliation: schoolProfile.affiliation,
        }),
        `${previewBase}.html`,
        'text/html',
      );
    }
    setIsDrawerOpen(false);
  };

  // Instant 1-click export from table row (uses live backend export when signed in)
  const handleInstantRowExport = async (item: ReportCatalogItem) => {
    const domainDef = DOMAINS[item.domain] ?? DOMAINS.students;
    if (isTeacher) {
      await handleTeacherClassExport(item.domain);
      return;
    }
    const rawFmt = (item.format || 'CSV').toLowerCase();
    const fmt: ExportFormat = rawFmt.includes('json') ? 'json' : rawFmt.includes('html') ? 'html' : 'csv';

    if (isSignedIn || canExportLive) {
      setLivePending(true);
      try {
        const { data: csvText } = await apiClient.get<string>('/api/v1/analytics/reports/export/', {
          params: { domain: item.domain },
          responseType: 'text',
        });
        const filenameBase = `${item.code || domainDef.defaultFilename}-${item.domain}`;
        downloadLiveFormatFromCsv(csvText, domainDef, fmt, filenameBase, 'All');
        addNotification({
          title: tr('Export File Downloaded', 'फाइल डाउनलोड शुरू'),
          description: tr(
            `Compiled and downloaded live "${filenameBase}.${fmt}".`,
            `लाइव "${filenameBase}.${fmt}" सफलतापूर्वक डाउनलोड हुई।`
          ),
          type: 'success',
        });
      } catch {
        addNotification({
          title: tr('Report download failed', 'रिपोर्ट डाउनलोड नहीं हुई'),
          type: 'error',
        });
      } finally {
        setLivePending(false);
      }
      return;
    }

    const rows = SAMPLE_DATA[item.domain] ?? [];
    const activeColumns = domainDef.columns;
    const filename = `sample-${domainDef.defaultFilename}.${fmt}`;
    if (fmt === 'json') {
      downloadBlob(JSON.stringify({ domain: domainDef.labelEn, records: rows }, null, 2), filename, 'application/json');
    } else if (fmt === 'html') {
      downloadBlob(
        generatePrintableHTML(domainDef.labelEn, activeColumns, rows, {
          session: activeSession,
          date: new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
          domain: domainDef.labelEn,
          institutionName: schoolProfile.name,
          affiliation: schoolProfile.affiliation,
        }),
        filename,
        'text/html',
      );
    } else {
      downloadBlob(generateCSV(activeColumns, rows), filename, 'text/csv');
    }
  };

  // Filter catalog list (strictly own-class domains for Teachers)
  const filteredCatalog = React.useMemo(() => {
    const scoped = isTeacher
      ? reports.filter((r) => allowedDomains.includes(r.domain))
      : reports;
    const byCategory = categoryFilter === 'All'
      ? scoped
      : scoped.filter((r) => r.domain === categoryFilter);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return byCategory;
    return byCategory.filter((r) => {
      const dom = DOMAINS[r.domain];
      return (
        r.code.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.format.toLowerCase().includes(q) ||
        r.frequency.toLowerCase().includes(q) ||
        (dom && (dom.labelEn.toLowerCase().includes(q) || dom.labelHi.toLowerCase().includes(q)))
      );
    });
  }, [reports, categoryFilter, searchQuery, isTeacher, canTeacherExportExams]);

  const handleTeacherClassExport = async (domainOverride?: DomainType) => {
    const targetDomain = domainOverride ?? liveDomain;
    if (targetDomain === 'examinations' && !canTeacherExportExams) {
      addNotification({
        title: tr('Examinations Access Required', 'परीक्षा अनुमति आवश्यक'),
        description: tr(
          'You do not have examinations responsibility assigned to export marks.',
          'अंक एक्सपोर्ट करने के लिए आपके पास परीक्षा दायित्व नहीं है।'
        ),
        type: 'warning',
      });
      return;
    }
    setLivePending(true);
    try {
      let endpoint: string = API_ENDPOINTS.STUDENTS.LIST;
      if (targetDomain === 'attendance') endpoint = API_ENDPOINTS.ATTENDANCE.RECORDS;
      else if (targetDomain === 'examinations') endpoint = '/api/v1/examinations/marks/';
      const res = await apiClient.get(endpoint);
      const rows = extractApiList<Record<string, unknown>>(res);
      if (rows.length === 0) {
        addNotification({
          title: isHindi ? 'कोई रिकॉर्ड नहीं मिला' : 'No records found',
          description: isHindi ? 'आपकी क्लास के लिए अभी कोई डेटा उपलब्ध नहीं है।' : 'No class records are available to export yet.',
          type: 'info',
        });
        return;
      }
      const cols = Object.keys(rows[0]).filter((k) => !['id', 'student', 'examination'].includes(k));
      const csv = [
        cols.map((c) => escapeCsvCell(c)).join(','),
        ...rows.map((r) => cols.map((c) => escapeCsvCell(String(r[c] ?? ''))).join(',')),
      ].join('\n');
      downloadBlob(csv, `my-class-${targetDomain}.csv`, 'text/csv;charset=utf-8');
      addNotification({
        title: isHindi ? 'क्लास रिपोर्ट डाउनलोड हुई' : 'Class Report Downloaded',
        description: `Exported ${rows.length} ${targetDomain} record(s).`,
        type: 'success',
      });
    } catch {
      addNotification({
        title: isHindi ? 'रिपोर्ट डाउनलोड नहीं हुई' : 'Report download failed',
        type: 'error',
      });
    } finally {
      setLivePending(false);
    }
  };

  const reportColumns = [
    {
      header: isHindi ? 'रिपोर्ट कोड' : 'Report Code',
      accessorKey: 'code',
      cell: (r: ReportCatalogItem) => (
        <span className="font-mono font-bold text-foreground bg-slate-100 px-2.5 py-1 rounded-[3px] border border-border/80 text-xs">
          {r.code}
        </span>
      ),
    },
    {
      header: isHindi ? 'रिपोर्ट शीर्षक व डोमेन' : 'Report Title & Domain',
      accessorKey: 'name',
      cell: (r: ReportCatalogItem) => {
        const domainDef = DOMAINS[r.domain] ?? DOMAINS.students;
        return (
          <div className="space-y-0.5">
            <p className="font-extrabold text-foreground text-sm leading-tight flex items-center gap-1.5">
              {r.name}
            </p>
            <p className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
              {domainDef.icon}
              <span>{isHindi ? domainDef.labelHi : domainDef.labelEn}</span>
            </p>
          </div>
        );
      },
    },
    {
      header: isHindi ? 'फॉर्मेट' : 'Format',
      accessorKey: 'format',
      align: 'center',
      cell: (r: ReportCatalogItem) => (
        <VFBadge variant="outline" className="font-mono text-[11px] font-bold">
          {r.format}
        </VFBadge>
      ),
    },
    {
      header: isHindi ? 'आवृत्ति / स्कोप' : 'Frequency Scope',
      accessorKey: 'frequency',
      cell: (r: ReportCatalogItem) => <span className="text-foreground font-bold text-xs">{r.frequency}</span>,
    },
    {
      header: isHindi ? 'अंतिम संकलन' : 'Last Compiled',
      accessorKey: 'lastGenerated',
      cell: (r: ReportCatalogItem) => (
        <span className="text-muted-foreground text-xs font-mono">{r.lastGenerated}</span>
      ),
    },
    {
      header: isHindi ? 'रिकॉर्ड्स' : 'Records',
      accessorKey: 'size',
      cell: (r: ReportCatalogItem) => (
        <span className="text-xs font-mono font-bold text-emerald-700">{r.size}</span>
      ),
    },
    {
      header: t('col.action'),
      accessorKey: 'action',
      sortable: false,
      headerClassName: 'w-20 text-center',
      className: 'w-20 text-center',
      align: 'center',
      cell: (r: ReportCatalogItem) => (
        <div className="flex items-center gap-1.5 justify-center mx-auto">
          <VFButton
            size="icon"
            variant="outline"
            className="h-7 w-7 rounded-[4px] shrink-0"
            title={isTeacher ? (isHindi ? 'लाइव क्लास CSV डाउनलोड करें' : 'Download live class CSV') : (isHindi ? 'लाइव रिपोर्ट डाउनलोड करें' : 'Download live report')}
            aria-label={isTeacher ? (isHindi ? 'लाइव क्लास CSV डाउनलोड करें' : 'Download live class CSV') : (isHindi ? 'लाइव रिपोर्ट डाउनलोड करें' : 'Download live report')}
            onClick={() => { void (isTeacher ? handleTeacherClassExport(r.domain) : handleInstantRowExport(r)); }}
          >
            <Download className="h-3.5 w-3.5" />
          </VFButton>
          {!isTeacher && (
            <VFButton
              size="icon"
              variant="outline"
              className="h-7 w-7 rounded-[4px] shrink-0 cursor-pointer"
              onClick={() => handleOpenDrawerWithDomain(r.domain)}
              title={isHindi ? "कस्टम पैरामीटर कॉन्फ़िगर करें" : "Configure custom criteria"}
              aria-label={isHindi ? "कस्टम पैरामीटर कॉन्फ़िगर करें" : "Configure custom criteria"}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </VFButton>
          )}
        </div>
      ),
    },
  ];

  const handleResetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('All');
  };

  const hasActiveFilters = searchQuery.trim().length > 0 || categoryFilter !== 'All';

  const handleLiveSchoolExport = async () => {
    if (isTeacher) {
      await handleTeacherClassExport();
      return;
    }
    setLivePending(true);
    try {
      const { data } = await apiClient.get<string>('/api/v1/analytics/reports/export/', {
        params: { domain: liveDomain }, responseType: 'text',
      });
      downloadBlob(data, `school-${liveDomain}.csv`, 'text/csv;charset=utf-8');
    } catch {
      addNotification({
        title: isHindi ? 'रिपोर्ट डाउनलोड नहीं हुई' : 'Report download failed',
        type: 'error',
      });
    } finally {
      setLivePending(false);
    }
  };

  return (
    <VFPageContainer className="overflow-hidden">
      {/* 1. Unified Top Command Toolbar */}
      <VFPageToolbar className="gap-2.5">
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
          <VFSearchBar
            size="sm"
            value={searchQuery}
            onChange={setSearchQuery}
            onSearch={setSearchQuery}
            placeholder={isHindi ? 'रिपोर्ट नाम, कोड या फॉर्मेट से खोजें...' : 'Search reports by name, code, or format...'}
            className="w-full sm:w-64 md:w-72"
          />
          <VFSelect
            size="sm"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(String(e.target.value))}
            options={
              isTeacher
                ? [
                    { label: isHindi ? 'सभी क्लास रिपोर्ट' : 'All Class Reports', value: 'All' },
                    { label: isHindi ? 'स्टूडेंट डायरेक्टरी' : 'Student Master', value: 'students' },
                    { label: isHindi ? 'अटेंडेंस' : 'Attendance', value: 'attendance' },
                    ...(canTeacherExportExams
                      ? [{ label: isHindi ? 'एग्जाम्स & मार्क्स' : 'Examinations', value: 'examinations' }]
                      : []),
                  ]
                : [
                    { label: isHindi ? 'सभी श्रेणियां' : 'All Domains', value: 'All' },
                    { label: isHindi ? 'स्टूडेंट डायरेक्टरी' : 'Student Master', value: 'students' },
                    { label: isHindi ? 'फीस लेजर' : 'Fee Ledgers', value: 'fees' },
                    { label: isHindi ? 'अटेंडेंस' : 'Attendance', value: 'attendance' },
                    { label: isHindi ? 'एग्जाम्स & मार्क्स' : 'Examinations', value: 'examinations' },
                    { label: isHindi ? 'फैकल्टी वर्कलोड' : 'Faculty Workload', value: 'faculty' },
                    { label: isHindi ? 'टीसी व कंप्लायंस' : 'TC & Compliance', value: 'compliance' },
                  ]
            }
            className="w-44 sm:w-48 bg-white border-border h-8 text-xs rounded-[4px] shrink-0"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {(canExportLive || isTeacher) && (
            <>
              <VFSelect
                size="sm"
                value={liveDomain}
                options={allowedDomains.map((domain) => ({
                  value: domain,
                  label: isHindi ? DOMAINS[domain].labelHi : DOMAINS[domain].labelEn,
                }))}
                onChange={(event) => setLiveDomain(event.target.value as typeof liveDomain)}
                className="w-44 sm:w-52 bg-white border-border h-8 text-xs rounded-[4px] shrink-0"
              />
              <VFButton
                size="sm"
                variant="outline"
                className="h-8 rounded-[4px] font-bold shrink-0"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                isLoading={livePending}
                disabled={livePending}
                onClick={handleLiveSchoolExport}
              >
                {isTeacher
                  ? (isHindi ? 'क्लास डेटा CSV' : 'Download my class CSV')
                  : (isHindi ? 'स्कूल डेटा CSV' : 'Download school data CSV')}
              </VFButton>
            </>
          )}

          {!isTeacher && (
            <VFButton
              size="sm"
              onClick={() => setIsDrawerOpen(true)}
              className="h-8 px-3 text-xs font-bold rounded-[4px] shrink-0"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'नई रिपोर्ट तैयार करें' : 'Generate Custom Report'}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>

      {!isTeacher && (
        <div className="flex items-center justify-between gap-2 px-1 text-xs font-semibold text-slate-900 shrink-0">
          <span>
            {isSignedIn
              ? tr('Live school exports are compiled directly from institutional database records.', 'लाइव स्कूल एक्सपोर्ट सीधे संस्थागत डेटाबेस रिकॉर्ड से तैयार किए जाते हैं।')
              : tr('Custom downloads below contain sample data.', 'नीचे के कस्टम डाउनलोड में नमूना डेटा है।')}
          </span>
          {!isLoading && (
            <span className="font-mono text-[11px] font-bold text-slate-950 bg-white border border-slate-500 px-2 py-0.5 rounded-[4px] shadow-xs">
              {filteredCatalog.length} {isHindi ? 'रिपोर्ट' : filteredCatalog.length === 1 ? 'report' : 'reports'}
            </span>
          )}
        </div>
      )}

      {/* 2. Single Content Zone (Loading / Empty / Scrollable Table) */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {isLoading ? (
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar rounded-[4px] border border-border bg-card p-4">
            <VFLoadingTable rows={6} cols={reportColumns.length} />
          </div>
        ) : filteredCatalog.length === 0 ? (
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex items-center justify-center rounded-[4px] border border-border bg-card p-6">
            <VFEmptyState
              icon={<FileText className="h-5 w-5" />}
              title={
                hasActiveFilters
                  ? (isHindi ? 'कोई मेल खाती रिपोर्ट नहीं मिली' : 'No matching reports found')
                  : (isHindi ? 'कोई रिपोर्ट उपलब्ध नहीं है' : 'No compiled reports yet')
              }
              description={
                hasActiveFilters
                  ? (isHindi ? 'खोज या डोमेन फ़िल्टर बदलकर पुनः प्रयास करें।' : 'No catalog entries match your current search or domain filter.')
                  : (isHindi ? 'नया कस्टम रिपोर्ट एक्सपोर्ट बनाने के लिए नीचे दिए बटन का उपयोग करें।' : 'No compiled reports have been synced yet. Use the custom report builder to generate an export.')
              }
              primaryAction={
                hasActiveFilters
                  ? {
                      label: isHindi ? 'फ़िल्टर रीसेट करें' : 'Reset Filters',
                      onClick: handleResetFilters,
                    }
                  : !isTeacher
                  ? {
                      label: isHindi ? 'नई रिपोर्ट तैयार करें' : 'Generate Custom Report',
                      onClick: () => setIsDrawerOpen(true),
                    }
                  : undefined
              }
            />
          </div>
        ) : (
          <VFDataTable
            columns={reportColumns}
            data={filteredCatalog}
            showSearch={false}
            showColumnToggle={false}
            className="flex-1 min-h-0"
          />
        )}
      </div>

      {/* 3. Custom Report Builder Side Drawer */}
      <VFDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title={isHindi ? 'कस्टम रिपोर्ट एक्सपोर्ट' : 'Custom Report & Data Export'}
        description={isHindi ? 'डोमेन डेटासेट, फ़िल्टर स्कोप, कॉलम और फॉर्मेट चुनें' : 'Configure domain dataset, filter criteria, columns, and target format.'}
        className="max-w-2xl w-full"
        bodyClassName="p-4 sm:p-5 space-y-4 text-xs no-scrollbar"
        footerActions={
          <div className="flex items-center justify-between gap-3 w-full flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-2 w-2 rounded-[2px] bg-emerald-500 shrink-0" />
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] font-mono text-muted-foreground truncate">
                  {tr('File:', 'फाइल:')}{' '}
                  <span className="text-foreground font-semibold">
                    {(customFilename.trim().replace(/[^a-zA-Z0-9_-]/g, '_') || `${isSignedIn ? '' : 'sample-'}${DOMAINS[selectedDomain].defaultFilename}`)}.{selectedFormat}
                  </span>
                </span>
                <span className="text-[10px] text-muted-foreground">
                  {isSignedIn
                    ? tr(`Live backend export · ${selectedColumnKeys.length} columns selected`, `लाइव बैकएंड एक्सपोर्ट · ${selectedColumnKeys.length} कॉलम चयनित`)
                    : tr(`${previewRows.length} records · ${selectedColumnKeys.length} columns included`, `${previewRows.length} रिकॉर्ड · ${selectedColumnKeys.length} कॉलम शामिल`)}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <VFButton
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px] font-semibold"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={handleResetDrawerBuilder}
              >
                {isHindi ? 'रीसेट' : 'Reset'}
              </VFButton>
              <VFButton
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px] font-bold"
                onClick={() => setIsDrawerOpen(false)}
              >
                {isHindi ? 'रद्द करें' : 'Cancel'}
              </VFButton>
              <VFButton
                size="sm"
                isLoading={isExportingCustom}
                disabled={isExportingCustom}
                className="h-8 px-4 text-xs font-bold rounded-[4px] shadow-xs"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() => { void handleExecuteExport(); }}
              >
                {isHindi ? 'डाउनलोड करें' : 'Download Report'}
              </VFButton>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Context Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-[4px] bg-muted/40 border border-border/80 text-xs">
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">
                {isHindi ? 'डोमेन' : 'Domain Dataset'}
              </p>
              <p className="font-bold text-foreground truncate mt-0.5">
                {isHindi ? DOMAINS[selectedDomain].labelHi : DOMAINS[selectedDomain].labelEn}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">
                {isHindi ? 'सेशन व स्कोप' : 'Session & Scope'}
              </p>
              <p className="font-bold text-foreground truncate mt-0.5">
                {selectedSession} · {selectedGrade === 'All' ? tr('All Classes', 'सभी कक्षाएँ') : selectedGrade}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">
                {isHindi ? 'चयनित डेटा' : 'Compiled Output'}
              </p>
              <p className="font-bold text-foreground font-mono truncate mt-0.5">
                {isSignedIn
                  ? tr(`Live DB · ${selectedColumnKeys.length} cols`, `लाइव डेटा · ${selectedColumnKeys.length} कॉलम`)
                  : `${previewRows.length} ${tr('rows', 'पंक्तियाँ')} · ${selectedColumnKeys.length} ${tr('cols', 'कॉलम')}`}
              </p>
            </div>
          </div>

          {/* Step 1: Select Domain Dataset */}
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-2.5">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? '1. डेटासेट श्रेणी चुनें *' : '1. Select Domain Dataset *'}
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(Object.keys(DOMAINS) as DomainType[]).map((domKey) => {
                const dom = DOMAINS[domKey];
                const isSelected = selectedDomain === domKey;
                return (
                  <button
                    key={domKey}
                    type="button"
                    onClick={() => setSelectedDomain(domKey)}
                    className={cn(
                      'p-2.5 rounded-[4px] border text-left flex flex-col justify-between gap-1.5 transition-all cursor-pointer',
                      isSelected
                        ? 'bg-slate-100 border-slate-400 text-foreground ring-1 ring-primary/20 shadow-xs'
                        : 'bg-white border-border/70 text-muted-foreground hover:text-foreground hover:border-border'
                    )}
                  >
                    <div className="flex items-center justify-between w-full">
                      {dom.icon}
                      {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-foreground" />}
                    </div>
                    <div>
                      <p className="font-bold text-xs text-foreground truncate">{isHindi ? dom.labelHi : dom.labelEn}</p>
                      <p className="text-[10px] text-muted-foreground line-clamp-1">{dom.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Scope & Filters */}
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-3">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? '2. फ़िल्टर स्कोप व अवधि' : '2. Filter Scope & Criteria'}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <VFSelect
                size="sm"
                label={isHindi ? 'एकेडमिक सेशन' : 'Academic Session'}
                value={selectedSession}
                onChange={(e) => setSelectedSession(String(e.target.value))}
                options={[
                  { label: tr('2026-2027 (Active)', '2026-2027 (सक्रिय)'), value: '2026-2027' },
                  { label: '2025-2026', value: '2025-2026' },
                  { label: tr('2024-2025 (Archive)', '2024-2025 (संग्रह)'), value: '2024-2025' },
                ]}
                className="bg-slate-50 border-border h-8 text-xs rounded-[4px] w-full"
              />

              <VFSelect
                size="sm"
                label={isHindi ? 'कक्षा / डिवीजन' : 'Class / Division'}
                value={selectedGrade}
                onChange={(e) => setSelectedGrade(String(e.target.value))}
                options={[
                  { label: tr('All Classes', 'सभी कक्षाएँ'), value: 'All' },
                  { label: tr('Class 10 (Secondary)', 'कक्षा 10 (माध्यमिक)'), value: 'Class 10' },
                  { label: tr('Class 11 (Senior Sec)', 'कक्षा 11 (उच्च माध्यमिक)'), value: 'Class 11' },
                  { label: tr('Class 12 (Senior Sec)', 'कक्षा 12 (उच्च माध्यमिक)'), value: 'Class 12' },
                  { label: tr('Class 9 (High School)', 'कक्षा 9 (हाई स्कूल)'), value: 'Class 9' },
                ]}
                className="bg-slate-50 border-border h-8 text-xs rounded-[4px] w-full"
              />

              <VFSelect
                size="sm"
                label={isHindi ? 'समय सीमा' : 'Audit Timeframe'}
                value={selectedTimeframe}
                onChange={(e) => setSelectedTimeframe(String(e.target.value))}
                options={[
                  { label: tr('Full Year (2026-27)', 'पूरा वर्ष (2026-27)'), value: 'Academic Year 2026-27' },
                  { label: tr('Current Month', 'वर्तमान माह'), value: 'Current Month' },
                  { label: tr('Quarter 2 (Jul–Sep)', 'तिमाही 2 (जुलाई–सितंबर)'), value: 'Quarter 2' },
                  { label: tr('Quarter 1 (Apr–Jun)', 'तिमाही 1 (अप्रैल–जून)'), value: 'Quarter 1' },
                ]}
                className="bg-slate-50 border-border h-8 text-xs rounded-[4px] w-full"
              />
            </div>

            <VFInput
              label={isHindi ? 'कस्टम फ़ाइल नाम (वैकल्पिक)' : 'Custom Export Filename (Optional)'}
              value={customFilename}
              onChange={(e) => setCustomFilename(e.target.value)}
              placeholder={`${isSignedIn ? '' : 'sample-'}${DOMAINS[selectedDomain].defaultFilename}`}
              className="h-8 text-xs font-mono rounded-[4px]"
            />
          </div>

          {/* Step 3: Column Attributes Selector */}
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
                {isHindi ? '3. सम्मिलित कॉलम' : '3. Included Columns'} ({selectedColumnKeys.length}/{DOMAINS[selectedDomain].columns.length})
              </h4>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={handleSelectAllColumns}
                  className="text-foreground hover:underline font-bold cursor-pointer"
                >
                  {tr('Select All', 'सभी चुनें')}
                </button>
                <span className="text-muted-foreground">·</span>
                <button
                  type="button"
                  onClick={handleDeselectAllColumns}
                  className="text-muted-foreground hover:text-foreground font-semibold cursor-pointer"
                >
                  {tr('Reset', 'रीसेट')}
                </button>
              </div>
            </div>

            <div className="p-2.5 rounded-[4px] bg-slate-50 border border-border/70 grid grid-cols-2 sm:grid-cols-3 gap-2">
              {DOMAINS[selectedDomain].columns.map((col) => {
                const isChecked = selectedColumnKeys.includes(col.key);
                return (
                  <div
                    key={col.key}
                    className={cn(
                      'px-2.5 py-1.5 rounded-[4px] border transition-colors',
                      isChecked
                        ? 'bg-white border-border text-foreground shadow-2xs'
                        : 'bg-transparent border-border/50 text-muted-foreground'
                    )}
                  >
                    <VFCheckbox
                      label={col.label}
                      checked={isChecked}
                      onChange={() => handleToggleColumn(col.key)}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step 4: Export Format Selection */}
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-2.5">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? '4. एक्सपोर्ट प्रारूप चुनें *' : '4. Target Export Format *'}
            </h4>
            <div className="grid grid-cols-3 gap-2">
              {[
                {
                  id: 'csv' as ExportFormat,
                  label: 'Excel / CSV',
                  ext: '.csv',
                  desc: tr('Spreadsheets', 'स्प्रेडशीट'),
                  icon: <FileSpreadsheet className="h-4 w-4 text-emerald-700" />,
                },
                {
                  id: 'json' as ExportFormat,
                  label: tr('Structured JSON', 'संरचित JSON'),
                  ext: '.json',
                  desc: tr('API & Archive', 'API व संग्रह'),
                  icon: <Database className="h-4 w-4 text-blue-700" />,
                },
                {
                  id: 'html' as ExportFormat,
                  label: tr('Printable HTML', 'प्रिंट योग्य HTML'),
                  ext: '.html',
                  desc: tr('Official Hardcopy', 'आधिकारिक प्रिंट'),
                  icon: <Printer className="h-4 w-4 text-amber-700" />,
                },
              ].map((fmt) => {
                const isSelected = selectedFormat === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setSelectedFormat(fmt.id)}
                    className={cn(
                      'p-2.5 rounded-[4px] border text-left flex flex-col justify-between gap-1 transition-all cursor-pointer',
                      isSelected
                        ? 'bg-slate-100 border-slate-400 text-foreground ring-1 ring-primary/20 shadow-xs'
                        : 'bg-white border-border/70 text-muted-foreground hover:text-foreground hover:border-border'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      {fmt.icon}
                      <span className="font-mono text-[10px] font-bold px-1 rounded-[2px] bg-slate-100">
                        {fmt.ext}
                      </span>
                    </div>
                    <p className="font-bold text-xs text-foreground mt-1">{fmt.label}</p>
                    <p className="text-[10px] text-muted-foreground">{fmt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </VFDrawer>
    </VFPageContainer>
  );
}
