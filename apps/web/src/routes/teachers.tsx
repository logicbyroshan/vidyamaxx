import * as React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import JSZip from 'jszip';
import {
  VFPageContainer,
  VFDataTable,
  VFButton,
  VFBadge,
  VFCheckbox,
  VFConfirmDialog,
  VFDrawer,
  VFDialog,
  VFInput,
  VFSelect,
  VFDatePicker,
  VFTabs,
  VFTable,
  VFTableHead,
  VFTableBody,
  VFTableRow,
  VFTableHeaderCell,
  VFTableCell,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import {
  UserCheck,
  Plus,
  Download,
  Eye,
  MessageSquare,
  Copy,
  Check,
  Edit3,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Archive,
  Printer,
  Camera,
  Calendar,
  Receipt,
  ShieldCheck,
  History,
  FileText,
  Upload,
  UserX,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { TeacherAccessPanel } from '../components/permissions/AccessDelegationDrawer';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { escapeHtml, printHtmlViaIframe } from '../components/profile/types';

export const Route = createFileRoute('/teachers')({
  component: StaffPage,
});

export interface StaffDossierFieldConfig {
  key: string;
  label: string;
  category: 'personal' | 'academic' | 'payroll';
  placeholder?: string;
  isCustom?: boolean;
  isVisible: boolean;
  type?: 'text' | 'tel' | 'email' | 'date';
}

interface StaffRecord {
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

const INITIAL_STAFF: StaffRecord[] = [
  {
    id: '1',
    code: 'EMP-T101',
    name: 'Mrs. Sunita Verma',
    avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80',
    designation: 'Senior PGT Educator',
    department: 'Science & Math',
    subject: 'Mathematics',
    secondarySubject: 'Statistics & Probability',
    assignedClasses: [
      { grade: 'Class 9', section: 'A', subject: 'Mathematics', periodsPerWeek: 6, room: 'Room 101' },
      { grade: 'Class 10', section: 'A', subject: 'Mathematics', periodsPerWeek: 6, room: 'Room 102' },
      { grade: 'Class 11', section: 'Sci', subject: 'Applied Mathematics', periodsPerWeek: 6, room: 'Room 204' },
      { grade: 'Class 12', section: 'Sci', subject: 'Higher Mathematics', periodsPerWeek: 6, room: 'Room 205' },
    ],
    classTeacherOf: {
      grade: 'Class 9',
      section: 'A',
      room: 'Room 101',
      studentCount: 40,
    },
    phone: '+91 98765 11223',
    email: 's.verma@vidyafloww.edu.in',
    address: 'B-402, Green Valley Apartments, Sector 12, New Delhi',
    dob: '12 Aug 1984',
    bloodGroup: 'O+',
    qualification: 'M.Sc. Mathematics (Delhi University), B.Ed.',
    experience: '14 Years',
    salaryGrade: 'Grade PGT-8 (Senior Scale)',
    basicPay: '₹ 52,000',
    hra: '₹ 14,500',
    da: '₹ 9,900',
    specialAllowance: '₹ 6,000',
    grossPay: '₹ 82,400',
    pfDeduction: '₹ 6,240',
    taxDeduction: '₹ 3,560',
    netPay: '₹ 72,600',
    bankName: 'HDFC Bank (Connaught Place)',
    bankAccountNo: '50100482910482',
    bankIfsc: 'HDFC0000240',
    pfAccountNo: 'DL/CPM/1004829/001',
    aadhaarNo: '4829-1092-8841',
    tetCertification: 'CTET Paper II (94% Score)',
    emergencyContact: 'Mr. Rajesh Verma (Spouse) - +91 98765 43210',
    attendance: '98.5%',
    weeklyPeriods: 24,
    maxWeeklyPeriods: 28,
    studentSatisfaction: '96.8%',
    passPercentage: '99.2%',
    status: 'Active',
    joinDate: '15 Jul 2012',
    leaveBalance: { casual: 8, medical: 10, earned: 14 },
    schedule: [
      { day: 'Monday', period: 'Period 1 (08:00 AM)', classSection: 'Class 9-A', subject: 'Mathematics', room: 'Room 101' },
      { day: 'Monday', period: 'Period 3 (09:30 AM)', classSection: 'Class 10-A', subject: 'Mathematics', room: 'Room 102' },
      { day: 'Tuesday', period: 'Period 2 (08:45 AM)', classSection: 'Class 9-A', subject: 'Mathematics', room: 'Room 101' },
      { day: 'Wednesday', period: 'Period 3 (09:30 AM)', classSection: 'Class 9-A', subject: 'Mathematics', room: 'Room 101' },
      { day: 'Thursday', period: 'Period 1 (08:00 AM)', classSection: 'Class 9-A', subject: 'Mathematics', room: 'Room 101' },
      { day: 'Friday', period: 'Period 2 (08:45 AM)', classSection: 'Class 9-A', subject: 'Mathematics', room: 'Room 101' },
    ],
    payoutHistory: [
      { month: 'August 2026', gross: '₹ 82,400', deductions: '₹ 9,800', net: '₹ 72,600', status: 'Credited' },
      { month: 'July 2026', gross: '₹ 82,400', deductions: '₹ 9,800', net: '₹ 72,600', status: 'Credited' },
      { month: 'June 2026', gross: '₹ 82,400', deductions: '₹ 9,800', net: '₹ 72,600', status: 'Credited' },
      { month: 'May 2026', gross: '₹ 82,400', deductions: '₹ 9,800', net: '₹ 72,600', status: 'Credited' },
    ],
    attendanceLog: [
      { date: '31 Aug 2026', day: 'Monday', inTime: '07:48 AM', outTime: '03:15 PM', totalHours: '7h 27m', status: 'Present' },
      { date: '28 Aug 2026', day: 'Friday', inTime: '07:50 AM', outTime: '03:10 PM', totalHours: '7h 20m', status: 'Present' },
      { date: '27 Aug 2026', day: 'Thursday', inTime: '07:45 AM', outTime: '03:15 PM', totalHours: '7h 30m', status: 'Present' },
      { date: '26 Aug 2026', day: 'Wednesday', inTime: '07:55 AM', outTime: '03:20 PM', totalHours: '7h 25m', status: 'Present' },
      { date: '25 Aug 2026', day: 'Tuesday', inTime: '07:42 AM', outTime: '03:15 PM', totalHours: '7h 33m', status: 'Present' },
      { date: '24 Aug 2026', day: 'Monday', inTime: '08:05 AM', outTime: '03:15 PM', totalHours: '7h 10m', status: 'Late' },
    ],
  },
  {
    id: '2',
    code: 'EMP-T102',
    name: 'Dr. Rajesh Sharma',
    avatarUrl: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=200&auto=format&fit=crop&q=80',
    designation: 'Head of Department (HOD)',
    department: 'Science & Math',
    subject: 'Physics',
    secondarySubject: 'Applied Electronics & Robotics',
    assignedClasses: [
      { grade: 'Class 10', section: 'A', subject: 'Physics', periodsPerWeek: 6, room: 'Lab 204' },
      { grade: 'Class 11', section: 'Sci', subject: 'Advanced Physics', periodsPerWeek: 8, room: 'Lab 204' },
      { grade: 'Class 12', section: 'Sci', subject: 'Theoretical Physics', periodsPerWeek: 8, room: 'Lab 204' },
    ],
    classTeacherOf: {
      grade: 'Class 11',
      section: 'Sci',
      room: 'Lab 204',
      studentCount: 38,
    },
    phone: '+91 98123 22334',
    email: 'r.sharma@vidyafloww.edu.in',
    address: '14-A, Faculty Enclave, Vasant Kunj, New Delhi',
    dob: '28 Nov 1978',
    bloodGroup: 'B+',
    qualification: 'Ph.D. Physics (IIT Delhi), M.Sc., B.Ed.',
    experience: '18 Years',
    salaryGrade: 'Grade HOD-1 (Executive Scale)',
    basicPay: '₹ 62,000',
    hra: '₹ 17,200',
    da: '₹ 10,800',
    specialAllowance: '₹ 6,800',
    grossPay: '₹ 96,800',
    pfDeduction: '₹ 7,440',
    taxDeduction: '₹ 4,360',
    netPay: '₹ 85,000',
    bankName: 'State Bank of India (IIT Delhi)',
    bankAccountNo: '30492810948',
    bankIfsc: 'SBIN0001077',
    pfAccountNo: 'DL/CPM/1004829/002',
    aadhaarNo: '5820-3391-7742',
    tetCertification: 'CSIR-NET JRF Qualified',
    emergencyContact: 'Mrs. Neha Sharma (Spouse) - +91 98123 99887',
    attendance: '96.0%',
    weeklyPeriods: 22,
    maxWeeklyPeriods: 28,
    studentSatisfaction: '98.4%',
    passPercentage: '100%',
    status: 'Active',
    joinDate: '10 Jun 2008',
    leaveBalance: { casual: 6, medical: 8, earned: 18 },
    schedule: [
      { day: 'Monday', period: 'Period 2 (08:45 AM)', classSection: 'Class 9-A', subject: 'Physics Lab', room: 'Lab 204' },
      { day: 'Tuesday', period: 'Period 1 (08:00 AM)', classSection: 'Class 9-A', subject: 'Physics Lab', room: 'Lab 204' },
      { day: 'Wednesday', period: 'Period 4 (10:30 AM)', classSection: 'Class 9-A', subject: 'Physics Lab', room: 'Lab 204' },
      { day: 'Thursday', period: 'Period 3 (09:30 AM)', classSection: 'Class 9-A', subject: 'Physics Lab', room: 'Lab 204' },
      { day: 'Friday', period: 'Period 4 (10:30 AM)', classSection: 'Class 9-A', subject: 'Physics Lab', room: 'Lab 204' },
    ],
    payoutHistory: [
      { month: 'August 2026', gross: '₹ 96,800', deductions: '₹ 11,800', net: '₹ 85,000', status: 'Credited' },
      { month: 'July 2026', gross: '₹ 96,800', deductions: '₹ 11,800', net: '₹ 85,000', status: 'Credited' },
    ],
    attendanceLog: [
      { date: '31 Aug 2026', day: 'Monday', inTime: '07:40 AM', outTime: '03:30 PM', totalHours: '7h 50m', status: 'Present' },
      { date: '28 Aug 2026', day: 'Friday', inTime: '07:45 AM', outTime: '03:15 PM', totalHours: '7h 30m', status: 'Present' },
    ],
  },
  {
    id: '3',
    code: 'EMP-T103',
    name: 'Mr. Arvind Gupta',
    avatarUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=200&auto=format&fit=crop&q=80',
    designation: 'TGT Educator',
    department: 'Humanities & Languages',
    subject: 'Social Science',
    secondarySubject: 'History, Civics & Geography',
    assignedClasses: [
      { grade: 'Class 8', section: 'A', subject: 'Social Studies', periodsPerWeek: 8, room: 'Room 106' },
      { grade: 'Class 9', section: 'A', subject: 'Social Science', periodsPerWeek: 9, room: 'Room 101' },
      { grade: 'Class 9', section: 'B', subject: 'Social Science', periodsPerWeek: 9, room: 'Room 103' },
    ],
    classTeacherOf: {
      grade: 'Class 10',
      section: 'A',
      room: 'Room 108',
      studentCount: 42,
    },
    phone: '+91 97654 33445',
    email: 'a.gupta@vidyafloww.edu.in',
    address: '77, Anand Lok Colony, New Delhi',
    dob: '05 Jan 1988',
    bloodGroup: 'A+',
    qualification: 'M.A. History (JNU), B.Ed.',
    experience: '9 Years',
    salaryGrade: 'Grade TGT-5 (Standard Scale)',
    basicPay: '₹ 44,000',
    hra: '₹ 11,800',
    da: '₹ 7,700',
    specialAllowance: '₹ 5,000',
    grossPay: '₹ 68,500',
    pfDeduction: '₹ 5,280',
    taxDeduction: '₹ 2,220',
    netPay: '₹ 61,000',
    bankName: 'ICICI Bank (Green Park)',
    bankAccountNo: '002901584920',
    bankIfsc: 'ICIC0000029',
    pfAccountNo: 'DL/CPM/1004829/003',
    aadhaarNo: '9921-4820-1193',
    tetCertification: 'CTET Paper II (91% Score)',
    emergencyContact: 'Mrs. Deepa Gupta (Spouse) - +91 97654 11229',
    attendance: '94.2%',
    weeklyPeriods: 26,
    maxWeeklyPeriods: 28,
    studentSatisfaction: '94.0%',
    passPercentage: '97.5%',
    status: 'Active',
    joinDate: '01 Aug 2017',
    leaveBalance: { casual: 9, medical: 12, earned: 10 },
    schedule: [
      { day: 'Tuesday', period: 'Period 3 (09:30 AM)', classSection: 'Class 9-A', subject: 'Social Science', room: 'Room 101' },
      { day: 'Thursday', period: 'Period 5 (11:15 AM)', classSection: 'Class 9-A', subject: 'Social Science', room: 'Room 101' },
      { day: 'Friday', period: 'Period 3 (09:30 AM)', classSection: 'Class 9-A', subject: 'Social Science', room: 'Room 101' },
    ],
    payoutHistory: [
      { month: 'August 2026', gross: '₹ 68,500', deductions: '₹ 7,500', net: '₹ 61,000', status: 'Credited' },
    ],
    attendanceLog: [
      { date: '31 Aug 2026', day: 'Monday', inTime: '07:45 AM', outTime: '03:15 PM', totalHours: '7h 30m', status: 'Present' },
    ],
  },
  {
    id: '4',
    code: 'EMP-T104',
    name: 'Ms. Pooja Rao',
    avatarUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=200&auto=format&fit=crop&q=80',
    designation: 'PGT Educator',
    department: 'Humanities & Languages',
    subject: 'English Literature',
    secondarySubject: 'Creative Writing & Rhetoric',
    assignedClasses: [
      { grade: 'Class 9', section: 'A', subject: 'English Literature', periodsPerWeek: 8, room: 'Room 101' },
      { grade: 'Class 10', section: 'B', subject: 'English Language', periodsPerWeek: 8, room: 'Room 104' },
      { grade: 'Class 11', section: 'Com', subject: 'Core English', periodsPerWeek: 9, room: 'Room 202' },
    ],
    classTeacherOf: {
      grade: 'Class 9',
      section: 'B',
      room: 'Room 103',
      studentCount: 39,
    },
    phone: '+91 99887 44556',
    email: 'p.rao@vidyafloww.edu.in',
    address: 'C-12, Defence Colony, New Delhi',
    dob: '19 Oct 1990',
    bloodGroup: 'B-',
    qualification: 'M.A. English (St. Stephen\'s College), B.Ed.',
    experience: '7 Years',
    salaryGrade: 'Grade PGT-4',
    basicPay: '₹ 46,000',
    hra: '₹ 12,600',
    da: '₹ 8,100',
    specialAllowance: '₹ 5,300',
    grossPay: '₹ 72,000',
    pfDeduction: '₹ 5,520',
    taxDeduction: '₹ 2,480',
    netPay: '₹ 64,000',
    bankName: 'Axis Bank (South Ex)',
    bankAccountNo: '918020048291048',
    bankIfsc: 'UTIB0000148',
    pfAccountNo: 'DL/CPM/1004829/004',
    aadhaarNo: '3391-4482-9910',
    tetCertification: 'UGC-NET Qualified (English)',
    emergencyContact: 'Mr. Vivek Rao (Brother) - +91 99887 11990',
    attendance: '92.0%',
    weeklyPeriods: 25,
    maxWeeklyPeriods: 28,
    studentSatisfaction: '95.5%',
    passPercentage: '98.8%',
    status: 'On Leave',
    joinDate: '15 Jul 2019',
    leaveBalance: { casual: 3, medical: 5, earned: 8 },
    schedule: [
      { day: 'Monday', period: 'Period 3 (09:30 AM)', classSection: 'Class 9-A', subject: 'English Literature', room: 'Room 101' },
      { day: 'Tuesday', period: 'Period 4 (10:30 AM)', classSection: 'Class 9-A', subject: 'English Literature', room: 'Room 101' },
      { day: 'Wednesday', period: 'Period 2 (08:45 AM)', classSection: 'Class 9-A', subject: 'English Literature', room: 'Room 101' },
      { day: 'Thursday', period: 'Period 6 (12:45 PM)', classSection: 'Class 9-A', subject: 'English Literature', room: 'Room 101' },
      { day: 'Friday', period: 'Period 1 (08:00 AM)', classSection: 'Class 9-A', subject: 'English Literature', room: 'Room 101' },
    ],
    payoutHistory: [
      { month: 'August 2026', gross: '₹ 72,000', deductions: '₹ 8,000', net: '₹ 64,000', status: 'Credited' },
    ],
    attendanceLog: [
      { date: '31 Aug 2026', day: 'Monday', inTime: '-', outTime: '-', totalHours: '0h 00m', status: 'Leave' },
    ],
  },
  {
    id: '5',
    code: 'EMP-T105',
    name: 'Dr. Ramesh Nair',
    avatarUrl: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=200&auto=format&fit=crop&q=80',
    designation: 'Senior Faculty',
    department: 'Science & Math',
    subject: 'Chemistry',
    secondarySubject: 'Organic Chemistry & Bio-Informatics',
    assignedClasses: [
      { grade: 'Class 9', section: 'A', subject: 'Chemistry Lab', periodsPerWeek: 5, room: 'Lab 102' },
      { grade: 'Class 11', section: 'Sci', subject: 'Physical Chemistry', periodsPerWeek: 7, room: 'Lab 102' },
      { grade: 'Class 12', section: 'Sci', subject: 'Organic Chemistry', periodsPerWeek: 8, room: 'Lab 102' },
    ],
    classTeacherOf: {
      grade: 'Class 12',
      section: 'Sci',
      room: 'Lab 102',
      studentCount: 36,
    },
    phone: '+91 98234 55667',
    email: 'r.nair@vidyafloww.edu.in',
    address: '502, Palm Heights, Gurgaon',
    dob: '03 Mar 1976',
    bloodGroup: 'AB+',
    qualification: 'Ph.D. Organic Chemistry (IISc Bangalore), B.Ed.',
    experience: '20 Years',
    salaryGrade: 'Grade PGT-9 (Senior Scale)',
    basicPay: '₹ 60,000',
    hra: '₹ 16,800',
    da: '₹ 10,600',
    specialAllowance: '₹ 6,800',
    grossPay: '₹ 94,200',
    pfDeduction: '₹ 7,200',
    taxDeduction: '₹ 4,100',
    netPay: '₹ 82,900',
    bankName: 'Kotak Mahindra Bank',
    bankAccountNo: '482910482019',
    bankIfsc: 'KKBK0000184',
    pfAccountNo: 'DL/CPM/1004829/005',
    aadhaarNo: '7729-1002-3344',
    tetCertification: 'CSIR-NET JRF Qualified',
    emergencyContact: 'Mrs. Latha Nair (Spouse) - +91 98234 11445',
    attendance: '99.0%',
    weeklyPeriods: 20,
    maxWeeklyPeriods: 28,
    studentSatisfaction: '97.2%',
    passPercentage: '100%',
    status: 'Active',
    joinDate: '10 Jan 2006',
    leaveBalance: { casual: 10, medical: 14, earned: 22 },
    schedule: [
      { day: 'Monday', period: 'Period 4 (10:30 AM)', classSection: 'Class 9-A', subject: 'Chemistry Lab', room: 'Lab 102' },
      { day: 'Tuesday', period: 'Period 5 (11:15 AM)', classSection: 'Class 9-A', subject: 'Chemistry Lab', room: 'Lab 102' },
      { day: 'Wednesday', period: 'Period 1 (08:00 AM)', classSection: 'Class 9-A', subject: 'Chemistry Lab', room: 'Lab 102' },
      { day: 'Thursday', period: 'Period 7 (01:30 PM)', classSection: 'Class 9-A', subject: 'Chemistry Lab', room: 'Lab 102' },
      { day: 'Friday', period: 'Period 6 (12:45 PM)', classSection: 'Class 9-A', subject: 'Chemistry Lab', room: 'Lab 102' },
    ],
    payoutHistory: [
      { month: 'August 2026', gross: '₹ 94,200', deductions: '₹ 11,300', net: '₹ 82,900', status: 'Credited' },
    ],
    attendanceLog: [
      { date: '31 Aug 2026', day: 'Monday', inTime: '07:40 AM', outTime: '03:20 PM', totalHours: '7h 40m', status: 'Present' },
    ],
  },
  {
    id: '6',
    code: 'EMP-T106',
    name: 'Mr. Subhash Das',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
    designation: 'PGT Computer Science',
    department: 'Computer & AI Labs',
    subject: 'Computer Science',
    secondarySubject: 'Python, AI & Data Analytics',
    assignedClasses: [
      { grade: 'Class 9', section: 'A', subject: 'CS & AI Basics', periodsPerWeek: 4, room: 'Lab 3' },
      { grade: 'Class 10', section: 'A', subject: 'Computer Applications', periodsPerWeek: 6, room: 'Lab 3' },
      { grade: 'Class 11', section: 'Sci', subject: 'Python Programming', periodsPerWeek: 5, room: 'Lab 3' },
      { grade: 'Class 12', section: 'Sci', subject: 'Data Science & SQL', periodsPerWeek: 5, room: 'Lab 3' },
    ],
    classTeacherOf: {
      grade: 'Class 11',
      section: 'Com',
      room: 'Turing Lab 3',
      studentCount: 35,
    },
    phone: '+91 97722 33445',
    email: 's.das@vidyafloww.edu.in',
    address: '22, IT Enclave, Noida Sector 62',
    dob: '14 Feb 1989',
    bloodGroup: 'B+',
    qualification: 'M.Tech Computer Science (DTU), B.Ed.',
    experience: '8 Years',
    salaryGrade: 'Grade PGT-5',
    basicPay: '₹ 48,000',
    hra: '₹ 13,200',
    da: '₹ 8,800',
    specialAllowance: '₹ 6,000',
    grossPay: '₹ 76,000',
    pfDeduction: '₹ 5,760',
    taxDeduction: '₹ 2,740',
    netPay: '₹ 67,500',
    bankName: 'Punjab National Bank',
    bankAccountNo: '0482001500482910',
    bankIfsc: 'PUNB0048200',
    pfAccountNo: 'DL/CPM/1004829/006',
    aadhaarNo: '1129-3384-9902',
    tetCertification: 'UGC-NET Qualified (CS)',
    emergencyContact: 'Mrs. Rina Das (Spouse) - +91 97722 11002',
    attendance: '97.0%',
    weeklyPeriods: 20,
    maxWeeklyPeriods: 28,
    studentSatisfaction: '98.9%',
    passPercentage: '100%',
    status: 'Active',
    joinDate: '12 Jul 2018',
    leaveBalance: { casual: 7, medical: 9, earned: 12 },
    schedule: [
      { day: 'Monday', period: 'Period 7 (01:30 PM)', classSection: 'Class 9-A', subject: 'Computer Science Lab', room: 'Lab 3' },
      { day: 'Thursday', period: 'Period 4 (10:30 AM)', classSection: 'Class 9-A', subject: 'Computer Science Lab', room: 'Lab 3' },
    ],
    payoutHistory: [
      { month: 'August 2026', gross: '₹ 76,000', deductions: '₹ 8,500', net: '₹ 67,500', status: 'Credited' },
    ],
    attendanceLog: [
      { date: '31 Aug 2026', day: 'Monday', inTime: '07:50 AM', outTime: '03:15 PM', totalHours: '7h 25m', status: 'Present' },
    ],
  },
];

function StaffPage() {
  const { activeSession, addNotification, activeBranchId, activeMembership } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  React.useEffect(() => { document.title = t('page.teachers') + ' \u2013 VidyaFloww'; }, [t]);
  const [staffList, setStaffList] = React.useState<StaffRecord[]>([]);
  const [selectedStaffIndex, setSelectedStaffIndex] = React.useState<number | null>(null);

  // Sync unified staff roster from Django backend (/api/v1/staff/)
  const loadStaff = React.useCallback(async () => {
    try {
      const res = await apiClient.get(API_ENDPOINTS.STAFF.LIST);
      const rows = extractApiList<{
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
      }>(res);
      setStaffList(
        rows.map((r) => ({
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
        }))
      );
    } catch {
      setStaffList([]);
    }
  }, [activeBranchId, activeMembership?.id, activeMembership?.school_id]);

  React.useEffect(() => {
    loadStaff();
  }, [loadStaff]);
  const [isDrawerOpen, setIsDrawerOpen] = React.useState<boolean>(false);
  const [drawerTab, setDrawerTab] = React.useState<
    'overview' | 'academics' | 'attendance' | 'access' | 'payroll' | 'history' | 'documents'
  >('overview');
  const [isEditingStaff, setIsEditingStaff] = React.useState<boolean>(false);
  const [staffFormData, setStaffFormData] = React.useState<StaffRecord | null>(null);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const avatarFileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Staff Longitudinal History, Scoped Documents & Exit Record state
  const [staffHistory, setStaffHistory] = React.useState<any[]>([]);
  const [staffHistoryLoading, setStaffHistoryLoading] = React.useState(false);
  const [staffRemarkType, setStaffRemarkType] = React.useState<'REMARK' | 'PROMOTION' | 'TRANSFER'>('REMARK');
  const [staffRemarkTitle, setStaffRemarkTitle] = React.useState('');
  const [staffRemarkText, setStaffRemarkText] = React.useState('');
  const [staffRemarkSaving, setStaffRemarkSaving] = React.useState(false);

  const [staffDocs, setStaffDocs] = React.useState<any[]>([]);
  const [staffDocsLoading, setStaffDocsLoading] = React.useState(false);
  const [staffDocTitle, setStaffDocTitle] = React.useState('');
  const [staffDocCategory, setStaffDocCategory] = React.useState('Appointment / KYC');
  const [staffDocConfidential, setStaffDocConfidential] = React.useState(false);
  const [staffDocFile, setStaffDocFile] = React.useState<File | null>(null);
  const [staffDocUploading, setStaffDocUploading] = React.useState(false);

  const [showExitPanel, setShowExitPanel] = React.useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = React.useState(false);
  const [exitSubmitting, setExitSubmitting] = React.useState(false);
  const [exitForm, setExitForm] = React.useState({
    exit_type: 'Resignation',
    resignation_date: '',
    last_working_day: '',
    clearance_status: 'Pending',
    exit_reason: '',
    exit_remarks: '',
    deactivate_access: true,
  });

  // Photo Fullscreen / Center Preview Modal State
  const [isPhotoModalOpen, setIsPhotoModalOpen] = React.useState<boolean>(false);
  const [previewPhotoData, setPreviewPhotoData] = React.useState<{ name: string; avatarUrl: string; designation: string; code: string } | null>(null);

  const [brokenAvatarIds, setBrokenAvatarIds] = React.useState<Record<string, boolean>>({});
  // Add Staff Member Side Drawer State
  const [isAddStaffDrawerOpen, setIsAddStaffDrawerOpen] = React.useState<boolean>(false);
  const [addStaffStep, setAddStaffStep] = React.useState<'personal' | 'academic' | 'payroll'>('personal');
  const buildDefaultNewStaffForm = (count: number) => ({
    name: '',
    code: `EMP-T${100 + count + 1}`,
    designation: 'PGT Educator',
    department: 'Science & Math',
    subject: 'Mathematics',
    secondarySubject: 'General Studies',
    assignedClassGrades: 'Class 9-A, Class 10-A',
    classTeacherOfGrade: 'Class 9',
    classTeacherOfSection: 'A',
    classTeacherRoom: 'Room 101',
    phone: '+91 ',
    email: '',
    address: '',
    dob: '1990-01-01',
    bloodGroup: 'B+',
    qualification: 'M.Sc., B.Ed.',
    experience: '5 Years',
    salaryGrade: 'Grade PGT-4',
    basicPay: '₹ 46,000',
    grossPay: '₹ 72,000',
    weeklyPeriods: 22,
    bankName: 'HDFC Bank',
    bankAccountNo: '',
    bankIfsc: '',
    pfAccountNo: `DL/CPM/1004829/${100 + count + 1}`,
    aadhaarNo: '',
    tetCertification: 'CTET Paper II Certified',
    status: 'Active' as const,
  });
  const [newStaffForm, setNewStaffForm] = React.useState(() => buildDefaultNewStaffForm(INITIAL_STAFF.length));

  // Export Modal State
  const [isExportModalOpen, setIsExportModalOpen] = React.useState<boolean>(false);
  const [exportFormat, setExportFormat] = React.useState<'csv' | 'pdf' | 'bundle'>('bundle');
  const [isExporting, setIsExporting] = React.useState<boolean>(false);
  const [exportProgressText, setExportProgressText] = React.useState<string>('');

  const activeStaff =
    selectedStaffIndex !== null && selectedStaffIndex >= 0 && selectedStaffIndex < staffList.length
      ? staffList[selectedStaffIndex]
      : null;

  const activeStaffId = activeStaff?.id && String(activeStaff.id).includes('-') ? String(activeStaff.id) : null;

  const loadStaffHistory = React.useCallback(async (staffId: string) => {
    setStaffHistoryLoading(true);
    try {
      const res = await apiClient.get<{ events?: any[]; results?: any[] }>(`/staff/${staffId}/history/`);
      setStaffHistory(res.data?.events ?? res.data?.results ?? []);
    } catch {
      setStaffHistory([]);
    } finally {
      setStaffHistoryLoading(false);
    }
  }, []);

  const loadStaffDocuments = React.useCallback(async (staffId: string) => {
    setStaffDocsLoading(true);
    try {
      const res = await apiClient.get(`/staff/${staffId}/documents/`);
      setStaffDocs(extractApiList<any>(res));
    } catch {
      setStaffDocs([]);
    } finally {
      setStaffDocsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!isDrawerOpen || !activeStaffId) return;
    if (drawerTab === 'history') {
      void loadStaffHistory(activeStaffId);
    } else if (drawerTab === 'documents') {
      void loadStaffDocuments(activeStaffId);
    }
  }, [isDrawerOpen, activeStaffId, drawerTab, loadStaffHistory, loadStaffDocuments]);

  const handleAddStaffRemark = async () => {
    if (!activeStaffId || !staffRemarkText.trim()) return;
    setStaffRemarkSaving(true);
    try {
      await apiClient.post(`/staff/${activeStaffId}/history/`, {
        event_type: staffRemarkType,
        title: staffRemarkTitle.trim(),
        remarks: staffRemarkText.trim(),
      });
      setStaffRemarkTitle('');
      setStaffRemarkText('');
      await loadStaffHistory(activeStaffId);
      addNotification({
        title: isHindi ? 'इतिहास प्रविष्टि सहेजी गई' : 'History Entry Added',
        description: isHindi ? 'स्टाफ़ टाइमलाइन अपडेट हो गई।' : 'Saved to staff longitudinal history.',
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'त्रुटि' : 'Save Failed',
        description: err instanceof Error ? err.message : 'Unable to add history entry.',
        type: 'error',
      });
    } finally {
      setStaffRemarkSaving(false);
    }
  };

  const handleUploadStaffDoc = async () => {
    if (!activeStaffId || !staffDocFile) return;
    setStaffDocUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', staffDocFile);
      formData.append('title', staffDocTitle.trim() || staffDocFile.name);
      formData.append('document_category', staffDocCategory);
      formData.append('is_confidential', String(staffDocConfidential));
      await apiClient.post(`/staff/${activeStaffId}/documents/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setStaffDocFile(null);
      setStaffDocTitle('');
      setStaffDocConfidential(false);
      await loadStaffDocuments(activeStaffId);
      addNotification({
        title: isHindi ? 'दस्तावेज़ अपलोड हुआ' : 'Document Uploaded',
        description: isHindi ? 'स्टाफ़ दस्तावेज़ सहेजा गया।' : 'Document saved to staff dossier.',
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'अपलोड विफल' : 'Upload Failed',
        description: err instanceof Error ? err.message : 'Unable to upload staff document.',
        type: 'error',
      });
    } finally {
      setStaffDocUploading(false);
    }
  };

  const handleDownloadStaffDoc = async (doc: any) => {
    try {
      if (doc.download?.mode === 'presigned_url' && doc.download?.url) {
        window.open(doc.download.url, '_blank', 'noopener,noreferrer');
        return;
      }
      const res = await apiClient.get(`/storage/files/${doc.id}/download/`, { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(res.data as Blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = doc.original_name || doc.title || 'document';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      addNotification({
        title: isHindi ? 'डाउनलोड विफल' : 'Download Failed',
        description: err instanceof Error ? err.message : 'Unable to download document.',
        type: 'error',
      });
    }
  };

  const handleConfirmStaffExit = async () => {
    if (!activeStaffId) return;
    setExitSubmitting(true);
    try {
      await apiClient.post(`/staff/${activeStaffId}/exit/`, {
        exit_type: exitForm.exit_type,
        resignation_date: exitForm.resignation_date || null,
        last_working_day: exitForm.last_working_day || null,
        clearance_status: exitForm.clearance_status,
        exit_reason: exitForm.exit_reason.trim(),
        exit_remarks: exitForm.exit_remarks.trim(),
        deactivate_access: exitForm.deactivate_access,
      });
      setConfirmExitOpen(false);
      setShowExitPanel(false);
      await Promise.all([loadStaff(), loadStaffHistory(activeStaffId)]);
      addNotification({
        title: isHindi ? 'निकास रिकॉर्ड सहेजा गया' : 'Staff Exit Recorded',
        description: isHindi
          ? `${activeStaff?.name || ''} का निकास रिकॉर्ड दर्ज हो गया।`
          : `Exit record logged for ${activeStaff?.name || ''}.`,
        type: 'success',
      });
    } catch (err) {
      setConfirmExitOpen(false);
      addNotification({
        title: isHindi ? 'निकास दर्ज करने में त्रुटि' : 'Exit Recording Failed',
        description: err instanceof Error ? err.message : 'Unable to record staff exit.',
        type: 'error',
      });
    } finally {
      setExitSubmitting(false);
    }
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const openStaffDrawer = (staff: StaffRecord) => {
    const idx = staffList.findIndex((s) => s.id === staff.id);
    setSelectedStaffIndex(idx >= 0 ? idx : 0);
    setIsEditingStaff(false);
    setStaffFormData(null);
    setDrawerTab('overview');
    setIsDrawerOpen(true);
  };

  const openPhotoPreview = (staff: StaffRecord, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setPreviewPhotoData({
      name: staff.name,
      avatarUrl: staff.avatarUrl,
      designation: staff.designation,
      code: staff.code,
    });
    setIsPhotoModalOpen(true);
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          const resultStr = event.target.result as string;
          setStaffFormData((prev) => ({
            ...(prev || activeStaff || ({} as StaffRecord)),
            avatarUrl: resultStr,
          }));
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleStartEdit = () => {
    if (activeStaff) {
      setStaffFormData({ ...activeStaff });
      setIsEditingStaff(true);
    }
  };

  const handleCancelEdit = () => {
    setIsEditingStaff(false);
    setStaffFormData(null);
  };

  const handleSaveStaff = async () => {
    if (!staffFormData || selectedStaffIndex === null) return;
    try {
      await apiClient.patch(API_ENDPOINTS.STAFF.DETAIL(staffFormData.id), {
        full_name: staffFormData.name,
        designation_title: staffFormData.designation,
        department_name: staffFormData.department,
        primary_subject: staffFormData.subject,
        phone: staffFormData.phone,
        email: staffFormData.email,
      });
      await loadStaff();
      setIsEditingStaff(false);
      setStaffFormData(null);
      addNotification({
        title: 'Faculty Record Updated',
        description: `Changes to ${staffFormData.name}'s profile persisted to database.`,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: 'Update Failed',
        description: err instanceof Error ? err.message : 'Unable to save staff profile.',
        type: 'error',
      });
    }
  };

  const handleCreateStaff = async () => {
    if (!newStaffForm.name.trim()) {
      addNotification({ title: 'Validation Error', description: 'Please provide a full legal name for the faculty member.', type: 'error' });
      return;
    }
    try {
      await apiClient.post(API_ENDPOINTS.STAFF.LIST, {
        employee_code: newStaffForm.code,
        full_name: newStaffForm.name.trim(),
        designation_title: newStaffForm.designation,
        department_name: newStaffForm.department,
        primary_subject: newStaffForm.subject,
        secondary_subject: newStaffForm.secondarySubject || '',
        qualification: newStaffForm.qualification,
        phone: newStaffForm.phone,
        email: newStaffForm.email || `${newStaffForm.name.toLowerCase().replace(/\s+/g, '.')}@vidyafloww.edu.in`,
        weekly_periods_load: Number(newStaffForm.weeklyPeriods) || 22,
      });
      await loadStaff();
      const createdName = newStaffForm.name.trim();
      const createdCode = newStaffForm.code;
      setNewStaffForm(buildDefaultNewStaffForm(staffList.length + 1));
      setAddStaffStep('personal');
      setIsAddStaffDrawerOpen(false);
      addNotification({
        title: 'Faculty Member Onboarded',
        description: `${createdName} registered under ID ${createdCode} in database.`,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: 'Onboarding Failed',
        description: err instanceof Error ? err.message : 'Unable to create staff profile.',
        type: 'error',
      });
    }
  };

  const handlePrevStaff = React.useCallback(() => {
    if (selectedStaffIndex !== null && selectedStaffIndex > 0) {
      setIsEditingStaff(false);
      setStaffFormData(null);
      setSelectedStaffIndex(selectedStaffIndex - 1);
    }
  }, [selectedStaffIndex]);

  const handleNextStaff = React.useCallback(() => {
    if (selectedStaffIndex !== null && selectedStaffIndex < staffList.length - 1) {
      setIsEditingStaff(false);
      setStaffFormData(null);
      setSelectedStaffIndex(selectedStaffIndex + 1);
    }
  }, [selectedStaffIndex, staffList.length]);

  React.useEffect(() => {
    if (!isDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditingStaff) return;
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') handlePrevStaff();
      if (e.key === 'ArrowRight') handleNextStaff();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDrawerOpen, isEditingStaff, handlePrevStaff, handleNextStaff]);

  const getStaffFieldValue = (staff: StaffRecord | null, fieldKey: string) => {
    if (!staff) return '';
    if ((staff as any)[fieldKey] !== undefined && (staff as any)[fieldKey] !== '') {
      return (staff as any)[fieldKey];
    }
    return '-';
  };

  // Perform Multi-Format Export Action
  const handleExecuteExport = async () => {
    setIsExporting(true);
    setExportProgressText('Preparing faculty data...');

    try {
      if (exportFormat === 'csv' || exportFormat === 'bundle') {
        setExportProgressText('Generating CSV Spreadsheet...');
        const headers = ['Staff ID', 'Name', 'Designation', 'Department', 'Primary Subject', 'Weekly Load', 'Attendance', 'Status', 'Phone', 'Email', 'Joining Date', 'Salary Grade', 'Monthly Gross'];
        const csvRows = [
          headers.join(','),
          ...staffList.map((s) =>
            [
              `"${s.code}"`,
              `"${s.name}"`,
              `"${s.designation}"`,
              `"${s.department}"`,
              `"${s.subject}"`,
              `"${s.weeklyPeriods} Periods/Wk"`,
              `"${s.attendance}"`,
              `"${s.status}"`,
              `"${s.phone}"`,
              `"${s.email}"`,
              `"${s.joinDate}"`,
              `"${s.salaryGrade}"`,
              `"${s.grossPay}"`,
            ].join(',')
          ),
        ];

        const csvContent = csvRows.join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `VidyaFloww_Faculty_Roster_${activeSession.replace(/\s+/g, '_')}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }

      if (exportFormat === 'bundle') {
        setExportProgressText('Building Faculty ZIP Archive Package...');
        const zip = new JSZip();
        const info = `VidyaFloww Institutional Management System\nFaculty & Staff Master Roster - Session ${activeSession}\nTotal Faculty Count: ${staffList.length}\nGenerated: ${new Date().toLocaleString()}\n`;
        zip.file('README_FACULTY_ROSTER.txt', info);
        zip.file('faculty_roster_data.json', JSON.stringify(staffList, null, 2));

        const content = await zip.generateAsync({ type: 'blob' });
        const zipUrl = URL.createObjectURL(content);
        const zipLink = document.createElement('a');
        zipLink.href = zipUrl;
        zipLink.download = `VidyaFloww_Faculty_Archive_${activeSession.replace(/\s+/g, '_')}.zip`;
        document.body.appendChild(zipLink);
        zipLink.click();
        document.body.removeChild(zipLink);
      }

      if (exportFormat === 'pdf') {
        const rowsHtml = staffList
          .map(
            (s) =>
              `<tr><td style="padding:6px;border:1px solid #ddd">${escapeHtml(s.code)}</td><td style="padding:6px;border:1px solid #ddd">${escapeHtml(s.name)}</td><td style="padding:6px;border:1px solid #ddd">${escapeHtml(s.department)}</td><td style="padding:6px;border:1px solid #ddd">${escapeHtml(s.subject)}</td><td style="padding:6px;border:1px solid #ddd">${escapeHtml(s.status)}</td></tr>`,
          )
          .join('');
        printHtmlViaIframe(
          `<div style="font-family:sans-serif;padding:24px"><h2>Faculty & Staff Roster (${escapeHtml(activeSession)})</h2><table style="width:100%;border-collapse:collapse;margin-top:12px"><thead><tr><th style="padding:6px;border:1px solid #ddd;text-align:left">Code</th><th style="padding:6px;border:1px solid #ddd;text-align:left">Name</th><th style="padding:6px;border:1px solid #ddd;text-align:left">Department</th><th style="padding:6px;border:1px solid #ddd;text-align:left">Subject</th><th style="padding:6px;border:1px solid #ddd;text-align:left">Status</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`,
          `Faculty Roster - ${activeSession}`,
        );
      }

      addNotification({
        title: 'Faculty Roster Exported',
        description: `Successfully exported ${staffList.length} staff records for ${activeSession}.`,
        type: 'success',
      });
      setIsExportModalOpen(false);
    } catch (err) {
      console.error(err);
      addNotification({
        title: 'Export Failed',
        description: 'An error occurred while compiling the faculty export bundle.',
        type: 'error',
      });
    } finally {
      setIsExporting(false);
      setExportProgressText('');
    }
  };

  // Standard person-table rule: Photo -> Name -> ID -> Department -> ...
  const staffColumns = [
    {
      header: isHindi ? 'फोटो' : 'Photo',
      accessorKey: 'photo',
      sortable: false,
      cell: (r: StaffRecord) => (
        <div
          onClick={(e) => {
            if (r.avatarUrl && !brokenAvatarIds[r.id]) {
              openPhotoPreview(r, e);
            } else {
              e.stopPropagation();
              openStaffDrawer(r);
            }
          }}
          className="overflow-hidden rounded-[4px] border border-border/80 shadow-xs w-10 h-[50px] bg-white shrink-0 cursor-pointer group relative hover:border-foreground/40 transition-colors flex items-center justify-center"
          title={r.avatarUrl && !brokenAvatarIds[r.id] ? 'Click to view full photo' : 'Open faculty profile'}
        >
          {r.avatarUrl && !brokenAvatarIds[r.id] ? (
            <>
              <img
                src={r.avatarUrl}
                alt={r.name}
                onError={() => setBrokenAvatarIds((prev) => ({ ...prev, [r.id]: true }))}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
              />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                <Eye className="h-3 w-3 text-white" />
              </div>
            </>
          ) : (
            <div className="w-full h-full bg-primary/10 text-primary font-black text-xs flex items-center justify-center">
              {r.name.replace(/^(Dr\.|Mr\.|Ms\.|Mrs\.)\s*/i, '').slice(0, 2).toUpperCase()}
            </div>
          )}
        </div>
      ),
    },
    {
      header: isHindi ? 'नाम' : 'Faculty Name',
      accessorKey: 'name',
      cell: (r: StaffRecord) => (
        <button
          type="button"
          onClick={() => openStaffDrawer(r)}
          title={r.name}
          className="text-left text-xs font-semibold text-slate-900 hover:underline cursor-pointer truncate max-w-[200px] block"
        >
          {r.name}
        </button>
      ),
    },
    {
      header: isHindi ? 'स्टाफ आईडी' : 'Staff ID',
      accessorKey: 'code',
      cell: (r: StaffRecord) => (
        <span
          onClick={() => handleCopy(r.code, `table-${r.code}`)}
          className="font-mono text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer inline-flex items-center gap-1"
          title="Click to copy Staff ID"
        >
          {r.code}
          {copiedKey === `table-${r.code}` ? (
            <Check className="h-3 w-3 text-emerald-700" />
          ) : (
            <Copy className="h-3 w-3 text-slate-400" />
          )}
        </span>
      ),
    },
    {
      header: isHindi ? 'पद' : 'Designation',
      accessorKey: 'designation',
      defaultVisible: false,
      cell: (r: StaffRecord) => <span className="text-xs text-slate-700">{r.designation || '—'}</span>,
    },
    {
      header: t('col.department'),
      accessorKey: 'department',
      cell: (r: StaffRecord) => <span className="text-xs text-slate-700">{r.department}</span>,
    },
    {
      header: isHindi ? 'मुख्य विषय' : 'Primary Subject',
      accessorKey: 'subject',
      cell: (r: StaffRecord) => <span className="text-xs font-medium text-slate-800">{r.subject}</span>,
    },
    {
      header: isHindi ? 'सहायक विषय' : 'Secondary Subject',
      accessorKey: 'secondarySubject',
      defaultVisible: false,
      cell: (r: StaffRecord) => <span className="text-xs text-slate-600">{r.secondarySubject || '—'}</span>,
    },
    {
      header: isHindi ? 'कक्षा मेंटर' : 'Class Mentor',
      accessorKey: 'classTeacherOf',
      defaultVisible: false,
      align: 'center',
      sortable: false,
      cell: (r: StaffRecord) =>
        r.classTeacherOf ? (
          <span className="font-mono text-xs text-slate-700">
            {r.classTeacherOf.grade}-{r.classTeacherOf.section}
          </span>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      header: isHindi ? 'कक्ष' : 'Room',
      accessorKey: 'room',
      defaultVisible: false,
      align: 'center',
      sortable: false,
      cell: (r: StaffRecord) => (
        <span className="font-mono text-xs text-slate-700">{r.classTeacherOf?.room || '—'}</span>
      ),
    },
    {
      header: isHindi ? 'फ़ोन' : 'Phone',
      accessorKey: 'phone',
      defaultVisible: false,
      cell: (r: StaffRecord) => <span className="font-mono text-xs text-slate-700">{r.phone || '—'}</span>,
    },
    {
      header: isHindi ? 'ईमेल' : 'Email',
      accessorKey: 'email',
      defaultVisible: false,
      cell: (r: StaffRecord) => <span className="text-xs text-slate-600 truncate max-w-[180px] block">{r.email || '—'}</span>,
    },
    {
      header: isHindi ? 'साप्ताहिक भार' : 'Weekly Load',
      accessorKey: 'weeklyPeriods',
      defaultVisible: false,
      align: 'center',
      cell: (r: StaffRecord) => (
        <span className="font-mono text-xs text-slate-700">
          {r.weeklyPeriods} / {r.maxWeeklyPeriods}
        </span>
      ),
    },
    {
      header: t('col.attendance'),
      accessorKey: 'attendance',
      defaultVisible: false,
      align: 'center',
      cell: (r: StaffRecord) => (
        <span className="font-mono text-xs font-semibold text-emerald-700">{r.attendance}</span>
      ),
    },
    {
      header: t('col.status'),
      accessorKey: 'status',
      align: 'center',
      cell: (r: StaffRecord) => (
        <VFBadge
          variant={
            r.status === 'Active'
              ? 'success'
              : r.status === 'On Leave' || r.status === 'Probation'
                ? 'warning'
                : r.status === 'Resigned' || r.status === 'Exited'
                  ? 'danger'
                  : 'default'
          }
        >
          {r.status === 'Active'
            ? isHindi
              ? 'एक्टिव'
              : r.status
            : r.status === 'On Leave'
              ? isHindi
                ? 'लीव पर'
                : r.status
              : r.status === 'Resigned'
                ? isHindi
                  ? 'त्यागपत्र'
                  : r.status
                : r.status === 'Exited'
                  ? isHindi
                    ? 'सेवामुक्त'
                    : r.status
                  : r.status}
        </VFBadge>
      ),
    },
    {
      header: t('col.action'),
      accessorKey: 'action',
      align: 'center',
      sortable: false,
      cell: (r: StaffRecord) => (
        <VFButton
          size="icon"
          variant="outline"
          className="h-7 w-7 border-border hover:border-slate-400 rounded-[4px]"
          title={isHindi ? 'प्रोफाइल देखें' : 'View Profile'}
          aria-label={isHindi ? 'प्रोफाइल देखें' : 'View Profile'}
          onClick={() => openStaffDrawer(r)}
        >
          <Eye className="h-3.5 w-3.5 text-slate-600" />
        </VFButton>
      ),
    },
  ];

  return (
    <VFPageContainer className="overflow-hidden">
      {/* MAIN STAFF DATA TABLE */}
      <VFDataTable
        columns={staffColumns}
        data={staffList}
        filterPlaceholder={t('form.searchTeachers')}
        rightActions={
          <>
            <VFButton
              variant="outline"
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5 text-slate-600" />}
              onClick={() => setIsExportModalOpen(true)}
            >
              {t('action.export')}
            </VFButton>
            <VFButton
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setIsAddStaffDrawerOpen(true)}
            >
              {t('action.add') + ' ' + t('nav.teachers')}
            </VFButton>
          </>
        }
      />

      {/* ═══════════════════════════════════════════════════════════════════════
          3. 360° FACULTY PROFILE & DOSSIER SIDE DRAWER (5 COMPREHENSIVE TABS)
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsEditingStaff(false);
          setStaffFormData(null);
          setShowExitPanel(false);
          setIsDrawerOpen(false);
        }}
        hideHeader={true}
        title={activeStaff ? activeStaff.name : isHindi ? 'स्टाफ़ प्रोफ़ाइल' : 'Staff Profile'}
        className="max-w-2xl"
        bodyClassName="p-0 flex flex-col overflow-hidden"
        footerActions={
          <div className="flex items-center justify-between w-full gap-3 flex-wrap">
            {isEditingStaff ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-slate-900 bg-slate-50 px-2.5 h-8 flex items-center rounded-[4px] border border-slate-200">
                    {staffFormData?.code || activeStaff?.code}
                  </span>
                  <span className="text-xs font-medium text-slate-600">
                    {isHindi ? 'संकाय प्रोफ़ाइल संपादन' : 'Editing Faculty Profile'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <VFButton
                    variant="outline"
                    size="sm"
                    onClick={handleCancelEdit}
                  >
                    {isHindi ? 'रद्द करें' : 'Cancel'}
                  </VFButton>
                  <VFButton
                    size="sm"
                    leftIcon={<Check className="h-4 w-4" />}
                    onClick={handleSaveStaff}
                  >
                    {isHindi ? 'परिवर्तन सहेजें' : 'Save Changes'}
                  </VFButton>
                </div>
              </>
            ) : (
              <>
                {/* Stepper Navigation */}
                <div className="flex items-center gap-1 bg-white h-8 px-1.5 rounded-[4px] border border-slate-200">
                  <button
                    onClick={handlePrevStaff}
                    disabled={selectedStaffIndex === 0}
                    className="h-6 w-6 flex items-center justify-center rounded text-slate-600 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 cursor-pointer transition-colors"
                    title={isHindi ? 'पिछला स्टाफ़ (←)' : 'Previous Faculty (Keyboard: ←)'}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="text-xs font-mono font-bold px-2 text-slate-700 select-none leading-none">
                    {selectedStaffIndex !== null ? selectedStaffIndex + 1 : 1} / {staffList.length}
                  </span>
                  <button
                    onClick={handleNextStaff}
                    disabled={selectedStaffIndex === staffList.length - 1}
                    className="h-6 w-6 flex items-center justify-center rounded text-slate-600 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 cursor-pointer transition-colors"
                    title={isHindi ? 'अगला स्टाफ़ (→)' : 'Next Faculty (Keyboard: →)'}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {activeStaffId && activeStaff?.status !== 'Resigned' && activeStaff?.status !== 'Exited' && (
                    <VFButton
                      variant="outline"
                      size="sm"
                      className="text-destructive"
                      leftIcon={<UserX className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setDrawerTab('history');
                        setShowExitPanel(true);
                      }}
                    >
                      {isHindi ? 'निकास दर्ज करें' : 'Record Exit'}
                    </VFButton>
                  )}
                  <VFButton
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setIsEditingStaff(false);
                      setStaffFormData(null);
                      setShowExitPanel(false);
                      setIsDrawerOpen(false);
                    }}
                  >
                    {isHindi ? 'बंद करें' : 'Close'}
                  </VFButton>
                  {drawerTab === 'overview' && (
                    <VFButton
                      size="sm"
                      leftIcon={<Edit3 className="h-4 w-4" />}
                      onClick={handleStartEdit}
                    >
                      {isHindi ? 'प्रोफ़ाइल संपादित करें' : 'Edit Profile'}
                    </VFButton>
                  )}
                </div>
              </>
            )}
          </div>
        }
      >
        {activeStaff && (
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden animate-fade-in">
            <div className="w-full bg-slate-50 border-b border-border shrink-0 overflow-x-auto no-scrollbar">
              <div className="grid grid-cols-6 w-full min-w-[540px]">
                {[
                  { id: 'overview', label: isHindi ? 'प्रोफ़ाइल' : 'Profile', icon: <UserCheck className="h-3.5 w-3.5" /> },
                  { id: 'academics', label: isHindi ? 'समय-सारणी' : 'Schedule', icon: <Calendar className="h-3.5 w-3.5" /> },
                  { id: 'payroll', label: isHindi ? 'वेतन' : 'Salary', icon: <Receipt className="h-3.5 w-3.5" /> },
                  { id: 'history', label: isHindi ? 'इतिहास' : 'History', icon: <History className="h-3.5 w-3.5" /> },
                  { id: 'documents', label: isHindi ? 'दस्तावेज़' : 'Documents', icon: <FileText className="h-3.5 w-3.5" /> },
                  { id: 'access', label: isHindi ? 'एक्सेस' : 'Access', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
                ].map((tab) => {
                  const isActive = drawerTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDrawerTab(tab.id as any)}
                      className={cn(
                        'flex items-center justify-center gap-1.5 py-2.5 px-2 text-xs font-bold transition-colors cursor-pointer select-none border-b-2 whitespace-nowrap',
                        isActive
                          ? 'bg-white text-foreground border-primary'
                          : 'text-muted-foreground hover:text-foreground border-transparent',
                      )}
                    >
                      {tab.icon}
                      <span className="hidden sm:inline">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-4 space-y-4">
              {/* TAB 1: PROFILE */}
              {drawerTab === 'overview' && (
                <div className="space-y-4 animate-fade-in">
                  {(activeStaff.status === 'Resigned' || activeStaff.status === 'Exited') && (
                    <div className="p-3 rounded-[4px] border border-red-200 bg-red-50/80 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-red-900 uppercase tracking-wide">
                          {isHindi ? 'सेवा निकास विवरण' : 'Staff Exit Record'} ({activeStaff.exitType || activeStaff.status})
                        </span>
                        <VFBadge variant="danger" className="rounded-[3px] text-[10px]">
                          {activeStaff.clearanceStatus || 'Pending'}
                        </VFBadge>
                      </div>
                      <p className="text-red-800">
                        {isHindi ? 'अंतिम कार्य दिवस:' : 'Last Working Day:'}{' '}
                        <span className="font-mono font-semibold">{activeStaff.lastWorkingDay || '—'}</span>
                        {activeStaff.exitReason ? ` · ${activeStaff.exitReason}` : ''}
                      </p>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row items-start gap-4 p-3.5 rounded-[4px] border border-border bg-white">
                    <div className="relative shrink-0">
                      <input
                        type="file"
                        ref={avatarFileInputRef}
                        onChange={handleAvatarFileChange}
                        accept="image/*"
                        className="hidden"
                      />
                      <div
                        onClick={() => {
                          if (isEditingStaff && avatarFileInputRef.current) avatarFileInputRef.current.click();
                          else openPhotoPreview(activeStaff);
                        }}
                        className="relative overflow-hidden rounded-[4px] border border-border w-20 bg-slate-50 flex items-center justify-center cursor-pointer hover:border-primary"
                        style={{ aspectRatio: '4 / 5' }}
                      >
                        {(() => {
                          const src = isEditingStaff && staffFormData?.avatarUrl ? staffFormData.avatarUrl : activeStaff.avatarUrl;
                          const name = isEditingStaff && staffFormData?.name ? staffFormData.name : activeStaff.name;
                          return src && !brokenAvatarIds[activeStaff.id] ? (
                            <img
                              src={src}
                              alt={name}
                              onError={() => setBrokenAvatarIds((prev) => ({ ...prev, [activeStaff.id]: true }))}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-primary/10 text-primary font-black text-lg flex items-center justify-center">
                              {name.replace(/^(Dr\.|Mr\.|Ms\.|Mrs\.)\s*/i, '').slice(0, 2).toUpperCase()}
                            </div>
                          );
                        })()}
                      </div>
                      {isEditingStaff && (
                        <button
                          type="button"
                          onClick={() => avatarFileInputRef.current?.click()}
                          className="mt-1.5 w-full h-6 rounded-[3px] border border-border bg-slate-50 text-[10px] font-bold text-foreground hover:bg-slate-100 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Camera className="h-3 w-3" />
                          {isHindi ? 'बदलें' : 'Photo'}
                        </button>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-3 gap-2.5 w-full">
                      {[
                        { key: 'name', label: isHindi ? 'नाम' : 'Name', span: 'col-span-2 sm:col-span-2' },
                        { key: 'code', label: isHindi ? 'स्टाफ आईडी' : 'Staff ID', mono: true },
                        { key: 'designation', label: isHindi ? 'पद' : 'Designation' },
                        { key: 'department', label: isHindi ? 'विभाग' : 'Department' },
                        { key: 'subject', label: isHindi ? 'मुख्य विषय' : 'Subject' },
                        { key: 'bloodGroup', label: isHindi ? 'रक्त समूह' : 'Blood', mono: true },
                      ].map((f) => {
                        const val = isEditingStaff && staffFormData
                          ? (staffFormData as any)[f.key] ?? ''
                          : getStaffFieldValue(activeStaff, f.key);
                        return (
                          <div key={f.key} className={f.span || ''}>
                            <VFInput
                              label={f.label}
                              readOnly={!isEditingStaff}
                              value={val}
                              onChange={(e) =>
                                isEditingStaff &&
                                staffFormData &&
                                setStaffFormData({ ...staffFormData, [f.key]: e.target.value })
                              }
                              className={cn(
                                'h-8 text-xs',
                                isEditingStaff ? 'bg-white font-semibold' : 'bg-slate-50 font-medium',
                                f.mono ? 'font-mono' : '',
                                f.key === 'name' ? 'font-bold' : '',
                              )}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Contact */}
                  <div className="p-3.5 rounded-[4px] border border-border bg-white space-y-2.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                      {isHindi ? 'संपर्क विवरण' : 'Contact Details'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="sm:col-span-2">
                        <div className="flex items-end gap-2">
                          <div className="flex-1">
                            <VFInput
                              label={isHindi ? 'फ़ोन' : 'Phone'}
                              readOnly={!isEditingStaff}
                              value={isEditingStaff && staffFormData ? staffFormData.phone : activeStaff.phone}
                              onChange={(e) => isEditingStaff && staffFormData && setStaffFormData({ ...staffFormData, phone: e.target.value })}
                              className={cn('h-8 text-xs font-mono font-bold', isEditingStaff ? 'bg-white' : 'bg-slate-50')}
                            />
                          </div>
                          {!isEditingStaff && activeStaff.phone && activeStaff.phone.replace(/[^0-9]/g, '').length > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => window.open(`https://wa.me/${activeStaff.phone.replace(/[^0-9]/g, '')}`, '_blank', 'noopener,noreferrer')}
                                className="h-8 px-2.5 rounded-[4px] bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                                WhatsApp
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopy(activeStaff.phone, 'phone')}
                                className="h-8 px-2.5 rounded-[4px] bg-slate-50 hover:bg-slate-100 border border-border text-foreground text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                {copiedKey === 'phone' ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5 text-muted-foreground" />}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <VFInput
                        label={isHindi ? 'ईमेल' : 'Email'}
                        readOnly={!isEditingStaff}
                        value={isEditingStaff && staffFormData ? staffFormData.email : activeStaff.email}
                        onChange={(e) => isEditingStaff && staffFormData && setStaffFormData({ ...staffFormData, email: e.target.value })}
                        className={cn('h-8 text-xs font-mono truncate', isEditingStaff ? 'bg-white' : 'bg-slate-50')}
                      />
                      <VFInput
                        label={isHindi ? 'योग्यता' : 'Qualification'}
                        readOnly={!isEditingStaff}
                        value={isEditingStaff && staffFormData ? staffFormData.qualification : activeStaff.qualification}
                        onChange={(e) => isEditingStaff && staffFormData && setStaffFormData({ ...staffFormData, qualification: e.target.value })}
                        className={cn('h-8 text-xs truncate', isEditingStaff ? 'bg-white' : 'bg-slate-50')}
                      />
                      <div className="sm:col-span-2">
                        <VFInput
                          label={isHindi ? 'पता' : 'Address'}
                          readOnly={!isEditingStaff}
                          value={isEditingStaff && staffFormData ? staffFormData.address : activeStaff.address}
                          onChange={(e) => isEditingStaff && staffFormData && setStaffFormData({ ...staffFormData, address: e.target.value })}
                          className={cn('h-8 text-xs truncate', isEditingStaff ? 'bg-white' : 'bg-slate-50')}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: SCHEDULE & LEAVE */}
              {drawerTab === 'academics' && (
                <div className="space-y-4 animate-fade-in">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-3 rounded-[4px] border border-border bg-white">
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">{isHindi ? 'साप्ताहिक भार' : 'Weekly Load'}</p>
                      <p className="text-lg font-black font-mono text-foreground mt-0.5">
                        {activeStaff.weeklyPeriods} / {activeStaff.maxWeeklyPeriods}
                      </p>
                    </div>
                    <div className="p-3 rounded-[4px] border border-border bg-white">
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">{isHindi ? 'उपस्थिति' : 'Attendance'}</p>
                      <p className="text-lg font-black font-mono text-emerald-700 mt-0.5">{activeStaff.attendance}</p>
                    </div>
                    <div className="p-3 rounded-[4px] border border-border bg-white">
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">{isHindi ? 'शेष अवकाश' : 'Leave Balance'}</p>
                      <p className="text-lg font-black font-mono text-foreground mt-0.5">
                        {activeStaff.leaveBalance.casual + activeStaff.leaveBalance.medical + activeStaff.leaveBalance.earned}
                      </p>
                    </div>
                  </div>

                  {activeStaff.classTeacherOf && (
                    <div className="p-3 rounded-[4px] border border-emerald-300 bg-emerald-50 flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-emerald-900">
                        {isHindi ? 'कक्षा शिक्षक:' : 'Class Teacher:'} {activeStaff.classTeacherOf.grade} – {activeStaff.classTeacherOf.section} ({activeStaff.classTeacherOf.room})
                      </span>
                      <VFBadge variant="success" className="rounded-[3px] text-[10px]">
                        {activeStaff.classTeacherOf.studentCount} {isHindi ? 'छात्र' : 'Students'}
                      </VFBadge>
                    </div>
                  )}

                  <VFTable className="text-xs">
                    <VFTableHead>
                      <VFTableRow>
                        <VFTableHeaderCell sticky={false}>{isHindi ? 'दिन' : 'Day'}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false}>{isHindi ? 'पीरियड' : 'Period'}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false}>{t('col.class')}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false}>{isHindi ? 'विषय' : 'Subject'}</VFTableHeaderCell>
                        <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'कक्ष' : 'Room'}</VFTableHeaderCell>
                      </VFTableRow>
                    </VFTableHead>
                    <VFTableBody>
                      {activeStaff.schedule.length === 0 ? (
                        <VFTableRow>
                          <VFTableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                            {isHindi ? 'अभी कोई समय-सारणी आवंटित नहीं है।' : 'No timetable slots assigned yet.'}
                          </VFTableCell>
                        </VFTableRow>
                      ) : (
                        activeStaff.schedule.map((row, idx) => (
                          <VFTableRow key={idx}>
                            <VFTableCell className="font-semibold text-foreground">{row.day}</VFTableCell>
                            <VFTableCell className="font-mono text-muted-foreground">{row.period}</VFTableCell>
                            <VFTableCell className="font-bold text-foreground">{row.classSection}</VFTableCell>
                            <VFTableCell className="text-foreground">{row.subject}</VFTableCell>
                            <VFTableCell align="right" className="font-mono text-muted-foreground">{row.room}</VFTableCell>
                          </VFTableRow>
                        ))
                      )}
                    </VFTableBody>
                  </VFTable>
                </div>
              )}

              {/* TAB 3: SALARY */}
              {drawerTab === 'payroll' && (
                <div className="space-y-4 animate-fade-in">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-3 rounded-[4px] border border-border bg-white">
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">{isHindi ? 'सकल वेतन' : 'Gross Pay'}</p>
                      <p className="text-base font-black font-mono text-foreground mt-0.5">{activeStaff.grossPay}</p>
                    </div>
                    <div className="p-3 rounded-[4px] border border-border bg-white">
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">{isHindi ? 'शुद्ध वेतन' : 'Net Pay'}</p>
                      <p className="text-base font-black font-mono text-emerald-700 mt-0.5">{activeStaff.netPay}</p>
                    </div>
                    <div className="p-3 rounded-[4px] border border-border bg-white">
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">{isHindi ? 'बैंक खाता' : 'Bank Account'}</p>
                      <p className="text-xs font-mono font-bold text-foreground mt-1 truncate">{activeStaff.bankAccountNo || '—'}</p>
                    </div>
                  </div>

                  <div className="rounded-[4px] border border-border bg-white divide-y divide-border text-xs">
                    <div className="px-3.5 py-2 flex justify-between">
                      <span className="text-muted-foreground">{isHindi ? 'मूल वेतन' : 'Basic Pay'}</span>
                      <span className="font-mono font-semibold">{activeStaff.basicPay}</span>
                    </div>
                    <div className="px-3.5 py-2 flex justify-between">
                      <span className="text-muted-foreground">HRA</span>
                      <span className="font-mono font-semibold">{activeStaff.hra}</span>
                    </div>
                    <div className="px-3.5 py-2 flex justify-between">
                      <span className="text-muted-foreground">DA</span>
                      <span className="font-mono font-semibold">{activeStaff.da}</span>
                    </div>
                    <div className="px-3.5 py-2 flex justify-between">
                      <span className="text-muted-foreground">{isHindi ? 'पीएफ कटौती' : 'PF Deduction'}</span>
                      <span className="font-mono font-semibold">{activeStaff.pfDeduction}</span>
                    </div>
                    <div className="px-3.5 py-2 flex justify-between">
                      <span className="text-muted-foreground">{isHindi ? 'टीडीएस / कर' : 'TDS / Tax'}</span>
                      <span className="font-mono font-semibold">{activeStaff.taxDeduction}</span>
                    </div>
                    <div className="px-3.5 py-2.5 flex justify-between font-black bg-slate-50">
                      <span>{isHindi ? 'कुल देय' : 'Net Take-Home'}</span>
                      <span className="font-mono text-emerald-700">{activeStaff.netPay}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: STAFF HISTORY & EXIT RECORD */}
              {drawerTab === 'history' && (
                <div className="space-y-4 animate-fade-in">
                  {!activeStaffId ? (
                    <div className="p-4 rounded-[4px] border border-border bg-white text-xs text-muted-foreground">
                      {isHindi ? 'सिंक किया गया स्टाफ़ रिकॉर्ड चुनें।' : 'Select a synced staff record to manage history and exits.'}
                    </div>
                  ) : (
                    <>
                      {showExitPanel && activeStaff.status !== 'Resigned' && activeStaff.status !== 'Exited' && (
                        <div className="p-3.5 rounded-[4px] border border-red-200 bg-white space-y-3">
                          <div className="flex items-center justify-between">
                            <p className="text-[10px] font-black uppercase tracking-wider text-red-800">
                              {isHindi ? 'स्टाफ़ सेवा निकास रिकॉर्ड दर्ज करें' : 'Record Staff Exit & Clearance'}
                            </p>
                            <button
                              type="button"
                              className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                              onClick={() => setShowExitPanel(false)}
                            >
                              {isHindi ? 'रद्द करें' : 'Cancel'}
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <VFSelect
                              size="sm"
                              label={isHindi ? 'निकास प्रकार *' : 'Exit Type *'}
                              value={exitForm.exit_type}
                              onChange={(e) => setExitForm((f) => ({ ...f, exit_type: String(e.target.value) }))}
                              options={[
                                { value: 'Resignation', label: isHindi ? 'त्यागपत्र' : 'Resignation' },
                                { value: 'Retirement', label: isHindi ? 'सेवानिवृत्ति' : 'Retirement' },
                                { value: 'Contract End', label: isHindi ? 'अनुबंध समाप्ति' : 'Contract End' },
                                { value: 'Termination', label: isHindi ? 'सेवा समाप्ति' : 'Termination' },
                              ]}
                            />
                            <VFSelect
                              size="sm"
                              label={isHindi ? 'क्लीयरेंस स्थिति' : 'Clearance Status'}
                              value={exitForm.clearance_status}
                              onChange={(e) => setExitForm((f) => ({ ...f, clearance_status: String(e.target.value) }))}
                              options={[
                                { value: 'Pending', label: isHindi ? 'लंबित' : 'Pending' },
                                { value: 'Cleared', label: isHindi ? 'क्लीयर' : 'Cleared' },
                              ]}
                            />
                            <VFInput
                              type="date"
                              label={isHindi ? 'त्यागपत्र तिथि' : 'Resignation Date'}
                              value={exitForm.resignation_date}
                              onChange={(e) => setExitForm((f) => ({ ...f, resignation_date: e.target.value }))}
                              className="h-8 text-xs"
                            />
                            <VFInput
                              type="date"
                              label={isHindi ? 'अंतिम कार्य दिवस' : 'Last Working Day'}
                              value={exitForm.last_working_day}
                              onChange={(e) => setExitForm((f) => ({ ...f, last_working_day: e.target.value }))}
                              className="h-8 text-xs"
                            />
                          </div>
                          <VFInput
                            label={isHindi ? 'निकास कारण' : 'Exit Reason'}
                            value={exitForm.exit_reason}
                            onChange={(e) => setExitForm((f) => ({ ...f, exit_reason: e.target.value }))}
                            placeholder={isHindi ? 'जैसे: स्थानांतरण / व्यक्तिगत कारण' : 'e.g. Relocation / Personal reasons'}
                            className="h-8 text-xs"
                          />
                          <VFTextarea
                            label={isHindi ? 'निकास टिप्पणी' : 'Exit / Handover Remarks'}
                            rows={2}
                            value={exitForm.exit_remarks}
                            onChange={(e) => setExitForm((f) => ({ ...f, exit_remarks: e.target.value }))}
                            placeholder={isHindi ? 'आईडी कार्ड, लैपटॉप, पुस्तकालय क्लीयरेंस...' : 'Asset return, library & admin handover notes...'}
                          />
                          <div className="flex items-center justify-between gap-2">
                            <VFCheckbox
                              label={isHindi ? 'लॉगिन एक्सेस व कार्य असाइनमेंट निष्क्रिय करें' : 'Deactivate login access & revoke responsibilities'}
                              checked={exitForm.deactivate_access}
                              onChange={(e) => setExitForm((f) => ({ ...f, deactivate_access: e.target.checked }))}
                            />
                            <VFButton
                              size="sm"
                              variant="danger"
                              onClick={() => setConfirmExitOpen(true)}
                            >
                              {isHindi ? 'निकास पुष्टि करें' : 'Submit Exit Record'}
                            </VFButton>
                          </div>
                        </div>
                      )}

                      <div className="p-3.5 rounded-[4px] border border-border bg-white space-y-2.5">
                        <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                          {isHindi ? 'नई HR टिप्पणी / पदोन्नति जोड़ें' : 'Add Staff Remark / Promotion / Transfer'}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <VFSelect
                            size="sm"
                            value={staffRemarkType}
                            onChange={(e) => setStaffRemarkType(String(e.target.value) as 'REMARK' | 'PROMOTION' | 'TRANSFER')}
                            options={[
                              { value: 'REMARK', label: isHindi ? 'टिप्पणी' : 'Remark' },
                              { value: 'PROMOTION', label: isHindi ? 'पदोन्नति' : 'Promotion' },
                              { value: 'TRANSFER', label: isHindi ? 'स्थानांतरण' : 'Transfer' },
                            ]}
                          />
                          <div className="sm:col-span-2">
                            <VFInput
                              value={staffRemarkTitle}
                              onChange={(e) => setStaffRemarkTitle(e.target.value)}
                              placeholder={isHindi ? 'शीर्षक (वैकल्पिक)' : 'Title (optional)'}
                              className="h-9 text-xs"
                            />
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <VFInput
                            value={staffRemarkText}
                            onChange={(e) => setStaffRemarkText(e.target.value)}
                            placeholder={isHindi ? 'HR टिप्पणी दर्ज करें...' : 'Enter longitudinal HR remark...'}
                            className="h-9 text-xs"
                          />
                          <VFButton
                            size="sm"
                            isLoading={staffRemarkSaving}
                            disabled={!staffRemarkText.trim()}
                            onClick={handleAddStaffRemark}
                          >
                            {isHindi ? 'जोड़ें' : 'Add'}
                          </VFButton>
                        </div>
                      </div>

                      <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                        <VFTable className="text-xs">
                          <VFTableHead>
                            <VFTableRow>
                              <VFTableHeaderCell sticky={false}>{isHindi ? 'प्रकार' : 'Event'}</VFTableHeaderCell>
                              <VFTableHeaderCell sticky={false}>{isHindi ? 'विवरण' : 'Details'}</VFTableHeaderCell>
                              <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'तिथि' : 'Date'}</VFTableHeaderCell>
                            </VFTableRow>
                          </VFTableHead>
                          <VFTableBody>
                            {staffHistoryLoading ? (
                              <VFTableRow>
                                <VFTableCell colSpan={3} className="py-6 text-center text-xs text-muted-foreground">
                                  {isHindi ? 'लोड हो रहा है...' : 'Loading history...'}
                                </VFTableCell>
                              </VFTableRow>
                            ) : staffHistory.length === 0 ? (
                              <VFTableRow>
                                <VFTableCell colSpan={3} className="py-6 text-center text-xs text-muted-foreground">
                                  {isHindi ? 'कोई इतिहास प्रविष्टि नहीं मिली।' : 'No lifecycle events recorded yet.'}
                                </VFTableCell>
                              </VFTableRow>
                            ) : (
                              staffHistory.map((ev: any) => (
                                <VFTableRow key={ev.id}>
                                  <VFTableCell>
                                    <VFBadge variant={ev.event_type === 'EXIT_RECORDED' ? 'danger' : 'outline'} className="rounded-[3px] text-[10px]">
                                      {ev.event_type}
                                    </VFBadge>
                                  </VFTableCell>
                                  <VFTableCell>
                                    <div className="font-semibold text-foreground">{ev.title || '—'}</div>
                                    {ev.remarks && <div className="text-[11px] text-muted-foreground">{ev.remarks}</div>}
                                  </VFTableCell>
                                  <VFTableCell align="right" className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                                    {ev.effective_date || (ev.created_at ? new Date(ev.created_at).toLocaleDateString() : '—')}
                                  </VFTableCell>
                                </VFTableRow>
                              ))
                            )}
                          </VFTableBody>
                        </VFTable>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* TAB 5: SCOPED STAFF DOCUMENTS */}
              {drawerTab === 'documents' && (
                <div className="space-y-4 animate-fade-in">
                  {!activeStaffId ? (
                    <div className="p-4 rounded-[4px] border border-border bg-white text-xs text-muted-foreground">
                      {isHindi ? 'सिंक किया गया स्टाफ़ रिकॉर्ड चुनें।' : 'Select a synced staff record to manage documents.'}
                    </div>
                  ) : (
                    <>
                      <div className="p-3.5 rounded-[4px] border border-border bg-white space-y-3">
                        <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                          {isHindi ? 'स्टाफ़ दस्तावेज़ अपलोड करें' : 'Upload Staff Document'}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <VFInput
                            label={isHindi ? 'दस्तावेज़ शीर्षक' : 'Document Title'}
                            value={staffDocTitle}
                            onChange={(e) => setStaffDocTitle(e.target.value)}
                            placeholder={isHindi ? 'जैसे: नियुक्ति पत्र' : 'e.g. Appointment Letter'}
                            className="h-8 text-xs"
                          />
                          <VFSelect
                            size="sm"
                            label={isHindi ? 'श्रेणी' : 'Category'}
                            value={staffDocCategory}
                            onChange={(e) => setStaffDocCategory(String(e.target.value))}
                            options={[
                              { value: 'Appointment / KYC', label: isHindi ? 'नियुक्ति / KYC' : 'Appointment / KYC' },
                              { value: 'Qualification', label: isHindi ? 'शैक्षणिक योग्यता' : 'Qualification' },
                              { value: 'Experience / Relieving', label: isHindi ? 'अनुभव / कार्यमुक्ति' : 'Experience / Relieving' },
                              { value: 'Payroll / Tax', label: isHindi ? 'वेतन / कर' : 'Payroll / Tax' },
                            ]}
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <VFInput
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg,.webp"
                              onChange={(e) => setStaffDocFile(e.target.files?.[0] || null)}
                              className="h-8 text-xs py-1 max-w-[230px]"
                            />
                            <VFCheckbox
                              label={isHindi ? 'गोपनीय' : 'Confidential'}
                              checked={staffDocConfidential}
                              onChange={(e) => setStaffDocConfidential(e.target.checked)}
                            />
                          </div>
                          <VFButton
                            size="sm"
                            isLoading={staffDocUploading}
                            disabled={!staffDocFile}
                            leftIcon={<Upload className="h-3.5 w-3.5" />}
                            onClick={handleUploadStaffDoc}
                          >
                            {isHindi ? 'अपलोड करें' : 'Upload'}
                          </VFButton>
                        </div>
                      </div>

                      <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                        <VFTable className="text-xs">
                          <VFTableHead>
                            <VFTableRow>
                              <VFTableHeaderCell sticky={false}>{isHindi ? 'शीर्षक' : 'Title'}</VFTableHeaderCell>
                              <VFTableHeaderCell sticky={false}>{isHindi ? 'श्रेणी' : 'Category'}</VFTableHeaderCell>
                              <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'डाउनलोड' : 'Action'}</VFTableHeaderCell>
                            </VFTableRow>
                          </VFTableHead>
                          <VFTableBody>
                            {staffDocsLoading ? (
                              <VFTableRow>
                                <VFTableCell colSpan={3} className="py-6 text-center text-xs text-muted-foreground">
                                  {isHindi ? 'लोड हो रहा है...' : 'Loading documents...'}
                                </VFTableCell>
                              </VFTableRow>
                            ) : staffDocs.length === 0 ? (
                              <VFTableRow>
                                <VFTableCell colSpan={3} className="py-6 text-center text-xs text-muted-foreground">
                                  {isHindi ? 'कोई दस्तावेज़ अपलोड नहीं है।' : 'No documents uploaded for this staff member.'}
                                </VFTableCell>
                              </VFTableRow>
                            ) : (
                              staffDocs.map((doc: any) => (
                                <VFTableRow key={doc.id}>
                                  <VFTableCell className="font-semibold text-foreground">
                                    <div className="flex items-center gap-1.5">
                                      <span>{doc.title || doc.original_name}</span>
                                      {doc.is_confidential && (
                                        <VFBadge variant="warning" className="rounded-[3px] text-[10px]">
                                          {isHindi ? 'गोपनीय' : 'Confidential'}
                                        </VFBadge>
                                      )}
                                    </div>
                                  </VFTableCell>
                                  <VFTableCell className="text-muted-foreground">{doc.document_category || doc.category}</VFTableCell>
                                  <VFTableCell align="right">
                                    <VFButton
                                      size="sm"
                                      variant="outline"
                                      className="h-7 rounded-[4px] text-xs"
                                      leftIcon={<Download className="h-3 w-3" />}
                                      onClick={() => void handleDownloadStaffDoc(doc)}
                                    >
                                      {isHindi ? 'डाउनलोड' : 'Download'}
                                    </VFButton>
                                  </VFTableCell>
                                </VFTableRow>
                              ))
                            )}
                          </VFTableBody>
                        </VFTable>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* TAB 6: PER-TEACHER ACCESS & MODULES */}
              {drawerTab === 'access' && (
                <TeacherAccessPanel
                  teacherEmail={activeStaff.email}
                  teacherName={activeStaff.name}
                />
              )}
            </div>
          </div>
        )}
      </VFDrawer>

      <VFConfirmDialog
        isOpen={confirmExitOpen}
        onClose={() => {
          if (!exitSubmitting) setConfirmExitOpen(false);
        }}
        title={isHindi ? 'स्टाफ़ निकास की पुष्टि करें?' : 'Confirm Staff Exit Record?'}
        description={
          isHindi
            ? `${activeStaff?.name || ''} को ${exitForm.exit_type} के रूप में चिह्नित किया जाएगा।`
            : `Record ${exitForm.exit_type} for ${activeStaff?.name || ''} and update employment status.`
        }
        confirmLabel={isHindi ? 'निकास सहेजें' : 'Confirm Exit'}
        cancelLabel={isHindi ? 'रद्द करें' : 'Cancel'}
        variant="danger"
        isLoading={exitSubmitting}
        onConfirm={handleConfirmStaffExit}
      />

      {/* ═══════════════════════════════════════════════════════════════════════
          4. ONBOARD NEW FACULTY MEMBER SIDE DRAWER (VFDrawer)
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDrawer
        isOpen={isAddStaffDrawerOpen}
        onClose={() => setIsAddStaffDrawerOpen(false)}
        hideHeader={true}
        title={isHindi ? 'नए संकाय सदस्य को जोड़ें' : 'Onboard New Faculty Member'}
        className="max-w-2xl"
        bodyClassName="p-0 flex flex-col overflow-hidden"
        footerActions={
          <div className="flex items-center justify-between w-full gap-3">
            <span className="text-xs text-slate-600 font-mono">
              {isHindi ? 'ऑटो आईडी:' : 'Auto ID:'} <strong className="text-slate-900">{newStaffForm.code}</strong>
            </span>
            <div className="flex items-center gap-2">
              <VFButton
                variant="outline"
                size="sm"
                onClick={() => setIsAddStaffDrawerOpen(false)}
              >
                {isHindi ? 'रद्द करें' : 'Cancel'}
              </VFButton>
              <VFButton
                size="sm"
                leftIcon={<Check className="h-3.5 w-3.5" />}
                onClick={handleCreateStaff}
              >
                {isHindi ? 'पुष्टि करें एवं जोड़ें' : 'Confirm & Onboard Faculty'}
              </VFButton>
            </div>
          </div>
        }
      >
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden animate-fade-in">
          {/* Header Bar */}
          <div className="w-full bg-slate-50 border-b border-slate-200 p-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-[4px] bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-900">
                <Plus className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {isHindi ? 'नए संकाय सदस्य को जोड़ें' : 'Onboard New Faculty Member'}
                </h3>
                <p className="text-xs text-slate-600">
                  {isHindi ? 'संस्थागत ऑनबोर्डिंग एवं कक्षा आवंटन' : 'Institutional Onboarding Dossier & Class Allocations'}
                </p>
              </div>
            </div>
            <VFTabs
              variant="pills"
              activeTabId={addStaffStep}
              onTabChange={(id) => setAddStaffStep(id as 'personal' | 'academic' | 'payroll')}
              items={[
                { id: 'personal', label: isHindi ? '1. व्यक्तिगत' : '1. Personal & Contact' },
                { id: 'academic', label: isHindi ? '2. शैक्षणिक' : '2. Academic & Classes' },
                { id: 'payroll', label: isHindi ? '3. वेतन व बैंक' : '3. Salary & Bank' },
              ]}
            />
          </div>

          {/* Form Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
            {addStaffStep === 'personal' && (
              <div className="space-y-4 animate-fade-in">
                <div className="p-4 rounded-[4px] bg-slate-50 border border-slate-200 space-y-3">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Demographic & Personal Identity
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <VFInput
                      label="Full Legal Name *"
                      value={newStaffForm.name}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, name: e.target.value })}
                      placeholder="e.g. Dr. Alok Nath"
                    />
                    <VFInput
                      label="Staff Employee ID"
                      value={newStaffForm.code}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, code: e.target.value })}
                    />
                    <VFSelect
                      label="Designation / Institutional Title"
                      value={newStaffForm.designation}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, designation: String(e.target.value) })}
                      options={[
                        { label: 'PGT Educator (Senior Scale)', value: 'PGT Educator' },
                        { label: 'TGT Educator', value: 'TGT Educator' },
                        { label: 'Head of Department (HOD)', value: 'Head of Department (HOD)' },
                        { label: 'Primary Teacher (PRT)', value: 'PRT Educator' },
                        { label: 'Lab Assistant / Instructor', value: 'Lab Instructor' },
                        { label: 'Administrative Officer', value: 'Administrative Officer' },
                      ]}
                    />
                    <VFSelect
                      label="Department / Faculty"
                      value={newStaffForm.department}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, department: String(e.target.value) })}
                      options={[
                        { label: 'Science & Math', value: 'Science & Math' },
                        { label: 'Humanities & Languages', value: 'Humanities & Languages' },
                        { label: 'Computer & AI Labs', value: 'Computer & AI Labs' },
                        { label: 'Commerce & Economics', value: 'Commerce & Economics' },
                        { label: 'Arts & Performing Studio', value: 'Arts & Performing Studio' },
                      ]}
                    />
                    <div className="space-y-1">
                      <span className="block text-xs font-semibold text-foreground">Date of Birth</span>
                      <VFDatePicker
                        value={newStaffForm.dob}
                        onChange={(e) => setNewStaffForm({ ...newStaffForm, dob: e.target.value })}
                      />
                    </div>
                    <VFSelect
                      label="Blood Group"
                      value={newStaffForm.bloodGroup}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, bloodGroup: String(e.target.value) })}
                      options={[
                        { label: 'O+ (Positive)', value: 'O+' },
                        { label: 'O- (Negative)', value: 'O-' },
                        { label: 'A+ (Positive)', value: 'A+' },
                        { label: 'A- (Negative)', value: 'A-' },
                        { label: 'B+ (Positive)', value: 'B+' },
                        { label: 'B- (Negative)', value: 'B-' },
                        { label: 'AB+ (Positive)', value: 'AB+' },
                        { label: 'AB- (Negative)', value: 'AB-' },
                      ]}
                    />
                    <div className="sm:col-span-2">
                      <VFInput
                        label="National ID / Aadhaar Number"
                        value={newStaffForm.aadhaarNo}
                        onChange={(e) => setNewStaffForm({ ...newStaffForm, aadhaarNo: e.target.value })}
                        placeholder="e.g. 4820-9910-3341"
                      />
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-[4px] bg-slate-50 border border-slate-200 space-y-3">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Contact Information
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <VFInput
                      label="Contact Phone"
                      value={newStaffForm.phone}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, phone: e.target.value })}
                    />
                    <VFInput
                      label="Institutional Email"
                      value={newStaffForm.email}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, email: e.target.value })}
                      placeholder="e.g. a.nath@vidyafloww.edu.in"
                    />
                    <div className="sm:col-span-2">
                      <VFInput
                        label="Residential Address"
                        value={newStaffForm.address}
                        onChange={(e) => setNewStaffForm({ ...newStaffForm, address: e.target.value })}
                        placeholder="e.g. B-12, Institutional Staff Quarters, New Delhi"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {addStaffStep === 'academic' && (
              <div className="space-y-4 animate-fade-in">
                <div className="p-4 rounded-[4px] bg-slate-50 border border-slate-200 space-y-3">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Teaching Subject & Qualifications
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <VFInput
                      label="Primary Subject Specialization *"
                      value={newStaffForm.subject}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, subject: e.target.value })}
                      placeholder="e.g. Mathematics"
                    />
                    <VFInput
                      label="Secondary Subject Focus"
                      value={newStaffForm.secondarySubject}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, secondarySubject: e.target.value })}
                      placeholder="e.g. Statistics & Probability"
                    />
                    <VFInput
                      label="Highest Academic Degree"
                      value={newStaffForm.qualification}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, qualification: e.target.value })}
                      placeholder="e.g. M.Sc. Mathematics, B.Ed."
                    />
                    <VFInput
                      label="Total Experience"
                      value={newStaffForm.experience}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, experience: e.target.value })}
                      placeholder="e.g. 5 Years"
                    />
                    <VFInput
                      label="TET / CTET Qualification"
                      value={newStaffForm.tetCertification}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, tetCertification: e.target.value })}
                    />
                    <VFInput
                      label="Weekly Teaching Period Quota"
                      type="number"
                      value={String(newStaffForm.weeklyPeriods)}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, weeklyPeriods: Number(e.target.value) || 22 })}
                    />
                  </div>
                </div>

                <div className="p-4 rounded-[4px] bg-slate-50 border border-slate-200 space-y-3">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Homeroom Mentorship & Assigned Classes
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <VFSelect
                      label="Class Teacher Of (Grade)"
                      value={newStaffForm.classTeacherOfGrade}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, classTeacherOfGrade: String(e.target.value) })}
                      options={[
                        { label: 'Unassigned (Subject Only)', value: '' },
                        { label: 'Class 9', value: 'Class 9' },
                        { label: 'Class 10', value: 'Class 10' },
                        { label: 'Class 11', value: 'Class 11' },
                        { label: 'Class 12', value: 'Class 12' },
                      ]}
                    />
                    <VFInput
                      label="Section"
                      value={newStaffForm.classTeacherOfSection}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, classTeacherOfSection: e.target.value })}
                      placeholder="e.g. A"
                    />
                    <VFInput
                      label="Homeroom Number"
                      value={newStaffForm.classTeacherRoom}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, classTeacherRoom: e.target.value })}
                      placeholder="e.g. Room 101"
                    />
                  </div>
                </div>
              </div>
            )}

            {addStaffStep === 'payroll' && (
              <div className="space-y-4 animate-fade-in">
                <div className="p-4 rounded-[4px] bg-slate-50 border border-slate-200 space-y-3">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Compensation & Institutional Grade
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <VFInput
                      label="Salary Pay Grade"
                      value={newStaffForm.salaryGrade}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, salaryGrade: e.target.value })}
                    />
                    <VFInput
                      label="Monthly Basic Pay"
                      value={newStaffForm.basicPay}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, basicPay: e.target.value })}
                    />
                    <VFInput
                      label="Monthly Gross Pay"
                      value={newStaffForm.grossPay}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, grossPay: e.target.value })}
                    />
                  </div>
                </div>

                <div className="p-4 rounded-[4px] bg-slate-50 border border-slate-200 space-y-3">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Direct Bank Deposit & Provident Fund
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <VFInput
                      label="Bank Name"
                      value={newStaffForm.bankName}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, bankName: e.target.value })}
                    />
                    <VFInput
                      label="Bank Account Number"
                      value={newStaffForm.bankAccountNo}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, bankAccountNo: e.target.value })}
                    />
                    <VFInput
                      label="Bank IFSC Code"
                      value={newStaffForm.bankIfsc}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, bankIfsc: e.target.value })}
                    />
                    <VFInput
                      label="PF / UAN Account Number"
                      value={newStaffForm.pfAccountNo}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, pfAccountNo: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </VFDrawer>

      {/* ═══════════════════════════════════════════════════════════════════════
          5. PHOTO CENTERED PREVIEW MODAL
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDialog
        isOpen={Boolean(isPhotoModalOpen && previewPhotoData)}
        onClose={() => setIsPhotoModalOpen(false)}
        title={previewPhotoData?.name}
        description={previewPhotoData ? `${previewPhotoData.designation} · ${previewPhotoData.code}` : undefined}
        className="max-w-sm"
        footerActions={
          <>
            <VFButton
              size="sm"
              variant="outline"
              onClick={() => setIsPhotoModalOpen(false)}
            >
              {isHindi ? 'बंद करें' : 'Close'}
            </VFButton>
            <VFButton
              size="sm"
              disabled={!previewPhotoData?.avatarUrl}
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={() => {
                if (!previewPhotoData?.avatarUrl) return;
                const a = document.createElement('a');
                a.href = previewPhotoData.avatarUrl;
                a.download = `${previewPhotoData.name.replace(/\s+/g, '_')}_Photo.jpg`;
                a.target = '_blank';
                a.click();
              }}
            >
              {isHindi ? 'फ़ोटो डाउनलोड करें' : 'Download Photo'}
            </VFButton>
          </>
        }
      >
        {previewPhotoData && (
          <div className="flex flex-col items-center justify-center">
            <div className="w-48 h-60 rounded-[4px] overflow-hidden border border-slate-200 shadow-md flex items-center justify-center bg-white">
              {previewPhotoData.avatarUrl ? (
                <img
                  src={previewPhotoData.avatarUrl}
                  alt={previewPhotoData.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-primary/10 text-primary font-black text-4xl flex items-center justify-center">
                  {previewPhotoData.name.replace(/^(Dr\.|Mr\.|Ms\.|Mrs\.)\s*/i, '').slice(0, 2).toUpperCase()}
                </div>
              )}
            </div>
          </div>
        )}
      </VFDialog>

      {/* ═══════════════════════════════════════════════════════════════════════
          6. MULTI-FORMAT EXPORT ROSTER MODAL
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDrawer
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        title={isHindi ? 'संकाय एवं स्टाफ़ सूची निर्यात करें' : 'Export Faculty & Staff Roster'}
        description={
          isHindi
            ? 'स्प्रेडशीट रिपोर्ट, प्रिंट करने योग्य PDF या डिजिटल पैकेज डाउनलोड करें'
            : 'Generate formatted spreadsheet reports, printable PDF lists, or digital identity packages'
        }
        className="max-w-lg"
        bodyClassName="p-4 sm:p-5 space-y-4"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsExportModalOpen(false)}
              disabled={isExporting}
            >
              {isHindi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            <VFButton
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={handleExecuteExport}
              disabled={isExporting}
            >
              {isExporting
                ? isHindi
                  ? 'निर्यात हो रहा है...'
                  : 'Exporting...'
                : isHindi
                  ? 'बनाएँ व डाउनलोड करें'
                  : 'Generate & Download'}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setExportFormat('bundle')}
              className={cn(
                'p-3 rounded-[4px] border text-center transition-all cursor-pointer space-y-1',
                exportFormat === 'bundle'
                  ? 'bg-slate-100 border-slate-300 text-slate-900 shadow-xs'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              )}
            >
              <Archive className="h-5 w-5 mx-auto text-slate-700" />
              <span className="text-xs font-bold block">Complete ZIP</span>
              <span className="text-[10px] text-slate-500 block">CSV + JSON</span>
            </button>

            <button
              type="button"
              onClick={() => setExportFormat('csv')}
              className={cn(
                'p-3 rounded-[4px] border text-center transition-all cursor-pointer space-y-1',
                exportFormat === 'csv'
                  ? 'bg-slate-100 border-slate-300 text-slate-900 shadow-xs'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              )}
            >
              <FileSpreadsheet className="h-5 w-5 mx-auto text-slate-700" />
              <span className="text-xs font-bold block">Excel / CSV</span>
              <span className="text-[10px] text-slate-500 block">Spreadsheet</span>
            </button>

            <button
              type="button"
              onClick={() => setExportFormat('pdf')}
              className={cn(
                'p-3 rounded-[4px] border text-center transition-all cursor-pointer space-y-1',
                exportFormat === 'pdf'
                  ? 'bg-slate-100 border-slate-300 text-slate-900 shadow-xs'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              )}
            >
              <Printer className="h-5 w-5 mx-auto text-slate-700" />
              <span className="text-xs font-bold block">Printable PDF</span>
              <span className="text-[10px] text-slate-500 block">Document</span>
            </button>
          </div>

          {isExporting && (
            <div className="p-3 rounded-[4px] bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 flex items-center gap-2">
              <span className="animate-spin text-slate-900">⟳</span>
              <span>{exportProgressText || 'Processing...'}</span>
            </div>
          )}
        </div>
      </VFDrawer>
    </VFPageContainer>
  );
}
