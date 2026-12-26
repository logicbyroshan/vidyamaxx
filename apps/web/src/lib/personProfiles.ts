import { apiClient } from '@vidyafloww/api';

export interface ApiStudentRow {
  id: string;
  admission_number: string;
  full_name: string;
  avatar_url?: string;
  class_section_label?: string;
  current_roll_number?: string;
  house_name?: string;
  primary_guardian_name?: string;
  mother_name?: string;
  guardian_phone?: string;
  guardian_email?: string;
  address?: string;
  date_of_birth?: string;
  blood_group?: string;
  status?: string;
  attendance_pct?: string;
  gpa?: string;
  fee_status?: string;
  transport_route_label?: string;
  medical_notes?: string;
  class_teacher_name?: string;
}

export interface StudentRecord {
  id: string;
  admNo: string;
  name: string;
  avatarUrl: string;
  class: string;
  section: string;
  roll: string;
  house: string;
  guardian: string;
  motherName: string;
  phone: string;
  email: string;
  address: string;
  dob: string;
  bloodGroup: string;
  status: string;
  attendance: string;
  gpa: string;
  rank: string;
  feeStatus: string;
  transport: string;
  medical: string;
  classTeacher: string;
  session: string;
  recentTestScores?: Array<{ subject?: string; max?: number; score?: number; grade?: string }>;
  [key: string]: any;
}

export function mapApiStudentToRecord(r: ApiStudentRow, activeSession: string): StudentRecord {
  const label = r.class_section_label || '';
  const lastDash = label.lastIndexOf('-');
  const parsedClass = lastDash > 0 ? label.slice(0, lastDash) : (label || 'Class 10');
  const parsedSection = lastDash > 0 ? label.slice(lastDash + 1) : 'A';
  return {
    id: r.id,
    admNo: r.admission_number,
    name: r.full_name,
    avatarUrl: r.avatar_url || '',
    class: parsedClass,
    section: parsedSection,
    roll: r.current_roll_number || '1',
    house: r.house_name || 'Ashoka House',
    guardian: r.primary_guardian_name || 'Guardian',
    motherName: r.mother_name || '—',
    phone: r.guardian_phone || '',
    email: r.guardian_email || '',
    address: r.address || '',
    dob: r.date_of_birth || '',
    bloodGroup: r.blood_group || '—',
    status: r.status === 'active' ? 'Active' : r.status || 'Active',
    attendance: `${r.attendance_pct || '0.0'}%`,
    gpa: r.gpa || '0.00',
    rank: '—',
    feeStatus: r.fee_status || 'Pending',
    transport: r.transport_route_label || 'Self / Private',
    medical: r.medical_notes || 'No known allergies',
    classTeacher: r.class_teacher_name || 'Assigned Mentor',
    session: activeSession,
  };
}

export function getStudentFieldValue(student: StudentRecord | null | undefined, fieldKey: string): string {
  if (!student) return '—';
  if (fieldKey === 'classSection') return `${student.class || ''} (Sec ${student.section || 'A'})`;
  if (student[fieldKey] !== undefined && student[fieldKey] !== null && student[fieldKey] !== '') {
    return String(student[fieldKey]);
  }
  return '—';
}

export interface ApiStaffRow {
  id: string;
  employee_code: string;
  full_name: string;
  avatar_url?: string;
  designation_title: string;
  department_name: string;
  primary_subject?: string;
  secondary_subject?: string;
  qualification?: string;
  experience_years?: number;
  joining_date?: string;
  phone?: string;
  email?: string;
  weekly_periods_load?: number;
  max_weekly_periods?: number;
  employment_status?: string;
  exit_type?: string;
  resignation_date?: string | null;
  last_working_day?: string | null;
  exit_reason?: string;
  clearance_status?: string;
  exit_remarks?: string;
  exited_at?: string | null;
  base_salary_inr?: string | null;
  bank_account_masked?: string;
}

export interface StaffRecord {
  id: string;
  code: string;
  name: string;
  avatarUrl: string;
  designation: string;
  department: string;
  subject: string;
  secondarySubject?: string;
  assignedClasses: {
    grade: string;
    section: string;
    subject: string;
    periodsPerWeek: number;
    room: string;
  }[];
  classTeacherOf?: {
    grade: string;
    section: string;
    room: string;
    studentCount: number;
  };
  phone: string;
  email: string;
  address: string;
  dob: string;
  bloodGroup: string;
  qualification: string;
  experience: string;
  salaryGrade: string;
  basicPay: string;
  grossPay: string;
  hra: string;
  da: string;
  specialAllowance: string;
  pfDeduction: string;
  taxDeduction: string;
  netPay: string;
  bankName: string;
  bankAccountNo: string;
  bankIfsc: string;
  pfAccountNo?: string;
  aadhaarNo?: string;
  tetCertification?: string;
  emergencyContact?: string;
  attendance: string;
  weeklyPeriods: number;
  maxWeeklyPeriods: number;
  studentSatisfaction: string;
  passPercentage: string;
  status: 'Active' | 'On Leave' | 'Probation' | 'Resigned' | 'Exited';
  exitType?: string;
  resignationDate?: string | null;
  lastWorkingDay?: string | null;
  exitReason?: string;
  clearanceStatus?: string;
  exitRemarks?: string;
  exitedAt?: string | null;
  joinDate: string;
  leaveBalance: {
    casual: number;
    medical: number;
    earned: number;
  };
  schedule: {
    day: string;
    period: string;
    classSection: string;
    subject: string;
    room: string;
  }[];
  payoutHistory: {
    month: string;
    gross: string;
    deductions: string;
    net: string;
    status: string;
  }[];
  attendanceLog: {
    date: string;
    day: string;
    inTime: string;
    outTime: string;
    totalHours: string;
    status: 'Present' | 'Late' | 'Leave' | 'Holiday';
  }[];
}

export function mapApiStaffToRecord(r: ApiStaffRow): StaffRecord {
  return {
    id: r.id,
    code: r.employee_code,
    name: r.full_name,
    avatarUrl: r.avatar_url || '',
    designation: r.designation_title || 'Faculty',
    department: r.department_name || 'Academics',
    subject: r.primary_subject || 'General',
    secondarySubject: r.secondary_subject || undefined,
    assignedClasses: [],
    phone: r.phone || '',
    email: r.email || '',
    address: '',
    dob: '',
    bloodGroup: '',
    qualification: r.qualification || '',
    experience: `${r.experience_years || 0} Years`,
    salaryGrade: '',
    basicPay: r.base_salary_inr ? `₹${r.base_salary_inr}` : '—',
    grossPay: r.base_salary_inr ? `₹${r.base_salary_inr}` : '—',
    hra: '—',
    da: '—',
    specialAllowance: '—',
    pfDeduction: '—',
    taxDeduction: '—',
    netPay: r.base_salary_inr ? `₹${r.base_salary_inr}` : '—',
    bankName: '',
    bankAccountNo: r.bank_account_masked || '',
    bankIfsc: '',
    attendance: '100%',
    weeklyPeriods: r.weekly_periods_load || 0,
    maxWeeklyPeriods: r.max_weekly_periods || 28,
    studentSatisfaction: '—',
    passPercentage: '—',
    status: (r.employment_status as StaffRecord['status']) || 'Active',
    exitType: r.exit_type || '',
    resignationDate: r.resignation_date || null,
    lastWorkingDay: r.last_working_day || null,
    exitReason: r.exit_reason || '',
    clearanceStatus: r.clearance_status || '',
    exitRemarks: r.exit_remarks || '',
    exitedAt: r.exited_at || null,
    joinDate: r.joining_date || '',
    leaveBalance: { casual: 0, medical: 0, earned: 0 },
    schedule: [],
    payoutHistory: [],
    attendanceLog: [],
  };
}

export function getStaffFieldValue(staff: StaffRecord | null | undefined, fieldKey: string): string {
  if (!staff) return '—';
  const raw = (staff as unknown as Record<string, unknown>)[fieldKey];
  if (raw !== undefined && raw !== null && raw !== '') {
    return String(raw);
  }
  return '—';
}

export async function downloadStoredDocument(doc: {
  id: string;
  original_name?: string;
  title?: string;
  download?: { mode?: string; url?: string };
}): Promise<void> {
  if (doc.download?.mode === 'presigned_url' && doc.download?.url) {
    window.open(doc.download.url, '_blank', 'noopener,noreferrer');
    return;
  }
  const downloadUrl =
    doc.download?.mode === 'presigned_url' && doc.download?.url
      ? doc.download.url
      : `/storage/files/${doc.id}/download/`;
  const res = await apiClient.get(downloadUrl, { responseType: 'blob' });
  const blobUrl = URL.createObjectURL(res.data as Blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = doc.original_name || doc.title || 'document';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(blobUrl);
}

export interface StudentFeeLedgerItem {
  paymentPlan: 'Annual Full Upfront' | 'Monthly Installments';
  installmentDueDay: number;
  nextDueDate: string;
  baseTuition: number;
  labTechFee: number;
  transportFee: number;
  libraryFee: number;
  grossFee: number;
  scholarshipRelief: number;
  netAssessedFee: number;
  paidAmount: number;
  dueAmount: number;
  status: 'Cleared' | 'Pending' | 'Overdue';
  monthlyFee: number;
  monthsPaidCount: number;
  totalMonthsCount: number;
}

export const ACTIVE_STUDENT_SCHOLARSHIPS: Record<
  string,
  {
    schemeName: string;
    category: string;
    waiverPercentage: number;
    waiverAmount: number;
  }
> = {
  'ADM-2026-001': {
    schemeName: 'National Means-cum-Merit Scholarship (NSP Scheme)',
    category: 'Govt RTE / NSP',
    waiverPercentage: 50,
    waiverAmount: 21000,
  },
  'ADM-2026-002': {
    schemeName: 'Institutional Academic Board Merit Excellence (100% Free-ship)',
    category: 'Academic Merit',
    waiverPercentage: 100,
    waiverAmount: 42000,
  },
};

export function getStudentFeeDetails(student: { admNo?: string } | null | undefined): StudentFeeLedgerItem {
  const admNo = student?.admNo;
  if (admNo === 'ADM-2026-001') {
    return {
      paymentPlan: 'Annual Full Upfront',
      installmentDueDay: 10,
      nextDueDate: 'Annual Cleared (AY 2026–2027)',
      baseTuition: 42000,
      labTechFee: 5000,
      transportFee: 4500,
      libraryFee: 2500,
      grossFee: 54000,
      scholarshipRelief: 21000,
      netAssessedFee: 33000,
      paidAmount: 33000,
      dueAmount: 0,
      status: 'Cleared',
      monthlyFee: 2750,
      monthsPaidCount: 12,
      totalMonthsCount: 12,
    };
  }
  if (admNo === 'ADM-2026-002') {
    return {
      paymentPlan: 'Monthly Installments',
      installmentDueDay: 10,
      nextDueDate: '10 Oct 2026',
      baseTuition: 42000,
      labTechFee: 5000,
      transportFee: 4500,
      libraryFee: 2500,
      grossFee: 54000,
      scholarshipRelief: 42000,
      netAssessedFee: 12000,
      paidAmount: 6000,
      dueAmount: 6000,
      status: 'Pending',
      monthlyFee: 1000,
      monthsPaidCount: 6,
      totalMonthsCount: 12,
    };
  }
  return {
    paymentPlan: 'Monthly Installments',
    installmentDueDay: 10,
    nextDueDate: '10 Oct 2026',
    baseTuition: 42000,
    labTechFee: 5000,
    transportFee: 4500,
    libraryFee: 2500,
    grossFee: 54000,
    scholarshipRelief: 0,
    netAssessedFee: 54000,
    paidAmount: 27000,
    dueAmount: 27000,
    status: 'Pending',
    monthlyFee: 4500,
    monthsPaidCount: 6,
    totalMonthsCount: 12,
  };
}
