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
  transport_opted?: boolean;
  transport_route_label?: string;
  bus_stop_label?: string;
  guardian_occupation?: string;
  guardian_qualification?: string;
  city?: string;
  medical_notes?: string;
  class_teacher_name?: string;
  custom_fields_json?: Record<string, unknown> | null;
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
  guardianOccupation: string;
  guardianQualification: string;
  address: string;
  city: string;
  dob: string;
  bloodGroup: string;
  status: string;
  attendance: string;
  gpa: string;
  rank: string;
  feeStatus: string;
  transport: string;
  transportOpted: boolean;
  busStop: string;
  commuteMode: 'Bus' | 'Hostel' | 'Self / Own';
  medium: string;
  medical: string;
  classTeacher: string;
  session: string;
  customFields: Record<string, unknown>;
  recentTestScores?: Array<{ subject?: string; max?: number; score?: number; grade?: string }>;
  [key: string]: any;
}

export function mapApiStudentToRecord(r: ApiStudentRow, activeSession: string): StudentRecord {
  const label = r.class_section_label || '';
  const lastDash = label.lastIndexOf('-');
  const parsedClass = lastDash > 0 ? label.slice(0, lastDash) : (label || 'Class 10');
  const parsedSection = lastDash > 0 ? label.slice(lastDash + 1) : 'A';
  const custom = (r.custom_fields_json && typeof r.custom_fields_json === 'object'
    ? r.custom_fields_json
    : {}) as Record<string, unknown>;
  const rawRoute = String(r.transport_route_label || '').trim();
  const rawCommute = String(custom.commute_mode || '').trim().toLowerCase();
  let commuteMode: 'Bus' | 'Hostel' | 'Self / Own' = 'Self / Own';
  if (rawCommute === 'hostel' || /hostel/i.test(rawRoute)) {
    commuteMode = 'Hostel';
  } else if (rawCommute === 'bus' || Boolean(r.transport_opted) || /bus|route/i.test(rawRoute)) {
    commuteMode = 'Bus';
  }
  const medium = String(custom.medium || 'English').trim() || 'English';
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
    guardianOccupation: r.guardian_occupation || '',
    guardianQualification: r.guardian_qualification || '',
    address: r.address || '',
    city: r.city || '',
    dob: r.date_of_birth || '',
    bloodGroup: r.blood_group || '—',
    status: r.status === 'active' ? 'Active' : r.status || 'Active',
    attendance: `${r.attendance_pct || '0.0'}%`,
    gpa: r.gpa || '0.00',
    rank: '—',
    feeStatus: r.fee_status || 'Pending',
    transport: rawRoute || (commuteMode === 'Hostel' ? 'Hostel Resident' : 'Self / Own'),
    transportOpted: Boolean(r.transport_opted) || commuteMode === 'Bus',
    busStop: r.bus_stop_label || '',
    commuteMode,
    medium,
    medical: r.medical_notes || 'No known allergies',
    classTeacher: r.class_teacher_name || 'Assigned Mentor',
    session: activeSession,
    customFields: custom,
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
