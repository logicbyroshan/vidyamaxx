import * as React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import JSZip from 'jszip';
import {
  VFPageContainer,
  VFDataTable,
  VFButton,
  VFBadge,
  VFDrawer,
  VFInput,
  VFSelect,
  VFStatCard,
  cn,
} from '@vidyafloww/ui';
import {
  Users,
  Sparkles,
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
  Clock,
  Receipt,
  ShieldCheck,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { TeacherAccessPanel } from '../components/permissions/AccessDelegationDrawer';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';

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
  status: 'Active' | 'On Leave' | 'Probation';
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
  const { activeSession, addNotification } = useGlobalStore();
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
  }, []);

  React.useEffect(() => {
    loadStaff();
  }, [loadStaff]);
  const [isDrawerOpen, setIsDrawerOpen] = React.useState<boolean>(false);
  const [drawerTab, setDrawerTab] = React.useState<'overview' | 'academics' | 'attendance' | 'access' | 'payroll'>('overview');
  const [isEditingStaff, setIsEditingStaff] = React.useState<boolean>(false);
  const [staffFormData, setStaffFormData] = React.useState<StaffRecord | null>(null);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const avatarFileInputRef = React.useRef<HTMLInputElement | null>(null);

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
        window.print();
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
          className="overflow-hidden rounded-md border border-border/80 shadow-xs w-10 h-[50px] bg-white shrink-0 cursor-pointer group relative hover:border-foreground/40 transition-colors flex items-center justify-center"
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
      header: isHindi ? 'टीचर / फैकल्टी' : 'Faculty Member',
      accessorKey: 'name',
      cell: (r: StaffRecord) => (
        <div className="min-w-0 max-w-[180px] sm:max-w-[220px]">
          <p className="font-bold text-slate-900 text-xs sm:text-sm leading-tight hover:underline cursor-pointer truncate" onClick={() => openStaffDrawer(r)} title={r.name}>
            {r.name}
          </p>
          <p className="text-[11px] text-slate-600 font-medium mt-0.5 truncate" title={r.designation}>{r.designation}</p>
        </div>
      ),
    },
    {
      header: isHindi ? 'स्टाफ आईडी' : 'Staff ID',
      accessorKey: 'code',
      cell: (r: StaffRecord) => (
        <span
          onClick={() => handleCopy(r.code, `table-${r.code}`)}
          className="font-mono text-xs font-bold text-slate-700 bg-slate-50 px-2.5 py-1 rounded-md border border-slate-200 hover:border-slate-400 cursor-pointer transition-colors inline-flex items-center gap-1"
          title="Click to copy Staff ID"
        >
          {r.code}
          {copiedKey === `table-${r.code}` ? (
            <Check className="h-3 w-3 text-emerald-700" />
          ) : (
            <Copy className="h-3 w-3 text-slate-500 opacity-50" />
          )}
        </span>
      ),
    },
    {
      header: t('col.department'),
      accessorKey: 'department',
      cell: (r: StaffRecord) => <span className="text-slate-700 font-bold text-xs">{r.department}</span>,
    },
    {
      header: isHindi ? 'प्राइमरी सब्जेक्ट' : 'Primary Subject',
      accessorKey: 'subject',
      cell: (r: StaffRecord) => (
        <div>
          <span className="font-bold text-slate-900 text-xs block">{r.subject}</span>
          {r.secondarySubject && (
            <span className="text-[11px] text-slate-500 font-medium block truncate max-w-[150px]">
              {r.secondarySubject}
            </span>
          )}
        </div>
      ),
    },
    {
      header: isHindi ? 'क्लास मेंटर / रूम' : 'Class Mentor / Room',
      accessorKey: 'classTeacherOf',
      align: 'center',
      sortable: false,
      cell: (r: StaffRecord) => (
        r.classTeacherOf ? (
          <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] text-xs font-semibold bg-slate-50 text-slate-800 border border-slate-200">
            {r.classTeacherOf.grade}–{r.classTeacherOf.section} ({r.classTeacherOf.room})
          </span>
        ) : (
          <span className="text-slate-500 text-xs font-mono">{isHindi ? 'अनअसाइंड' : 'Unassigned'}</span>
        )
      ),
    },
    {
      header: isHindi ? 'वीकली वर्कलोड' : 'Weekly Load',
      accessorKey: 'weeklyPeriods',
      align: 'center',
      className: 'w-32 text-center',
      cell: (r: StaffRecord) => (
        <span className="font-mono font-bold text-foreground text-xs">
          {r.weeklyPeriods} / {r.maxWeeklyPeriods} P/Wk
        </span>
      ),
    },
    {
      header: t('col.attendance'),
      accessorKey: 'attendance',
      align: 'center',
      cell: (r: StaffRecord) => (
        <span className="font-mono font-bold text-emerald-700 text-xs bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
          {r.attendance}
        </span>
      ),
    },
    {
      header: t('col.status'),
      accessorKey: 'status',
      align: 'center',
      cell: (r: StaffRecord) => (
        <VFBadge variant={r.status === 'Active' ? 'success' : r.status === 'On Leave' ? 'warning' : 'default'}>
          {r.status === 'Active' ? (isHindi ? 'एक्टिव' : r.status) : r.status === 'On Leave' ? (isHindi ? 'लीव पर' : r.status) : r.status}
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

  const activeStaffCount = staffList.filter((s) => s.status === 'Active').length;
  const onLeaveCount = staffList.filter((s) => s.status === 'On Leave').length;
  const activePct = staffList.length > 0 ? ((activeStaffCount / staffList.length) * 100).toFixed(1) : '0.0';
  const avgWeeklyLoad =
    staffList.length > 0
      ? (staffList.reduce((acc, s) => acc + (Number(s.weeklyPeriods) || 0), 0) / staffList.length).toFixed(1)
      : '0.0';
  const uniqueDeptsCount = new Set(staffList.map((s) => s.department).filter(Boolean)).size;

  return (
    <VFPageContainer className="overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 sm:space-y-3.5 lg:space-y-4">
      {/* 1. TOP METRIC KPI SUMMARY CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5 lg:gap-4 shrink-0">
        <VFStatCard
          title={isHindi ? 'टोटल फैकल्टी' : 'Faculty Strength'}
          value={`${staffList.length} ${isHindi ? 'शिक्षक' : 'Teachers'}`}
          icon={<Users className="h-5 w-5" />}
          trend="up"
          trendLabel={`${uniqueDeptsCount} Active Department${uniqueDeptsCount === 1 ? '' : 's'}`}
          accentColor="blue"
        />
        <VFStatCard
          title={isHindi ? 'आज प्रेजेंट' : "Today's Present"}
          value={`${activeStaffCount} Present`}
          icon={<UserCheck className="h-5 w-5" />}
          trend={activeStaffCount === staffList.length ? 'up' : 'neutral'}
          trendLabel={`${activePct}% Active Coverage`}
          accentColor="emerald"
        />
        <VFStatCard
          title={isHindi ? 'एवरेज वर्कलोड' : 'Average Load'}
          value={`${avgWeeklyLoad} / Wk`}
          icon={<Clock className="h-5 w-5" />}
          trend="neutral"
          trendLabel={Number(avgWeeklyLoad) > 26 ? 'High Load' : 'Optimal Load'}
          accentColor="cyan"
        />
        <VFStatCard
          title={isHindi ? 'लीव पर स्टाफ' : 'On Leave / Coverage'}
          value={`${onLeaveCount} On Leave`}
          icon={<Sparkles className="h-5 w-5" />}
          trend={onLeaveCount === 0 ? 'up' : 'down'}
          trendLabel={onLeaveCount === 0 ? 'Full Attendance' : `${activeStaffCount} Active Today`}
          accentColor="purple"
        />
      </div>

      {/* 2. MAIN STAFF DATA TABLE */}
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
          setIsDrawerOpen(false);
        }}
        hideHeader={true}
        title={activeStaff ? activeStaff.name : 'Staff Profile'}
        className="max-w-2xl"
        bodyClassName="p-0 flex flex-col overflow-hidden"
        footerActions={
          <div className="flex items-center justify-between w-full gap-3 flex-wrap">
            {isEditingStaff ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-slate-900 bg-slate-50 px-2.5 h-8 flex items-center rounded-md border border-slate-200">
                    {staffFormData?.code || activeStaff?.code}
                  </span>
                  <span className="text-xs font-medium text-slate-600">
                    Editing Faculty Profile
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <VFButton
                    variant="outline"
                    size="sm"
                    onClick={handleCancelEdit}
                  >
                    Cancel
                  </VFButton>
                  <VFButton
                    size="sm"
                    leftIcon={<Check className="h-4 w-4" />}
                    onClick={handleSaveStaff}
                  >
                    Save Changes
                  </VFButton>
                </div>
              </>
            ) : (
              <>
                {/* Stepper Navigation */}
                <div className="flex items-center gap-1 bg-white h-8 px-1.5 rounded-md border border-slate-200">
                  <button
                    onClick={handlePrevStaff}
                    disabled={selectedStaffIndex === 0}
                    className="h-6 w-6 flex items-center justify-center rounded text-slate-600 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 cursor-pointer transition-colors"
                    title="Previous Faculty (Keyboard: ←)"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="text-xs font-mono font-bold px-2 text-slate-700 select-none leading-none">
                    {selectedStaffIndex !== null ? selectedStaffIndex + 1 : 1} of {staffList.length}
                  </span>
                  <button
                    onClick={handleNextStaff}
                    disabled={selectedStaffIndex === staffList.length - 1}
                    className="h-6 w-6 flex items-center justify-center rounded text-slate-600 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 cursor-pointer transition-colors"
                    title="Next Faculty (Keyboard: →)"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <VFButton
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setIsEditingStaff(false);
                      setStaffFormData(null);
                      setIsDrawerOpen(false);
                    }}
                  >
                    Cancel
                  </VFButton>
                  <VFButton
                    size="sm"
                    leftIcon={<Edit3 className="h-4 w-4" />}
                    onClick={handleStartEdit}
                  >
                    Edit Profile
                  </VFButton>
                </div>
              </>
            )}
          </div>
        }
      >
        {activeStaff && (
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden animate-fade-in">
            <div className="w-full bg-slate-50 border-b border-border shrink-0">
              <div className="grid grid-cols-4 w-full">
                {[
                  { id: 'overview', label: isHindi ? 'प्रोफ़ाइल' : 'Profile', icon: <UserCheck className="h-3.5 w-3.5" /> },
                  { id: 'academics', label: isHindi ? 'समय-सारणी' : 'Schedule & Leave', icon: <Calendar className="h-3.5 w-3.5" /> },
                  { id: 'payroll', label: isHindi ? 'वेतन' : 'Salary', icon: <Receipt className="h-3.5 w-3.5" /> },
                  { id: 'access', label: isHindi ? 'एक्सेस' : 'Access & Modules', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
                ].map((tab) => {
                  const isActive = drawerTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDrawerTab(tab.id as any)}
                      className={cn(
                        'flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold transition-colors cursor-pointer select-none border-b-2',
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
                            <label className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground block mb-1">
                              {f.label}
                            </label>
                            <input
                              type="text"
                              readOnly={!isEditingStaff}
                              value={val}
                              onChange={(e) =>
                                isEditingStaff &&
                                staffFormData &&
                                setStaffFormData({ ...staffFormData, [f.key]: e.target.value })
                              }
                              className={cn(
                                'w-full h-8 px-2.5 text-xs rounded-[4px] border border-border text-foreground',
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
                        <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">{isHindi ? 'फ़ोन' : 'Phone'}</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            readOnly={!isEditingStaff}
                            value={isEditingStaff && staffFormData ? staffFormData.phone : activeStaff.phone}
                            onChange={(e) => isEditingStaff && staffFormData && setStaffFormData({ ...staffFormData, phone: e.target.value })}
                            className={cn('flex-1 h-8 px-2.5 text-xs font-mono font-bold rounded-[4px] border border-border', isEditingStaff ? 'bg-white' : 'bg-slate-50')}
                          />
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
                      <div>
                        <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">{isHindi ? 'ईमेल' : 'Email'}</label>
                        <input
                          type="text"
                          readOnly={!isEditingStaff}
                          value={isEditingStaff && staffFormData ? staffFormData.email : activeStaff.email}
                          onChange={(e) => isEditingStaff && staffFormData && setStaffFormData({ ...staffFormData, email: e.target.value })}
                          className={cn('w-full h-8 px-2.5 text-xs font-mono rounded-[4px] border border-border truncate', isEditingStaff ? 'bg-white' : 'bg-slate-50')}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">{isHindi ? 'योग्यता' : 'Qualification'}</label>
                        <input
                          type="text"
                          readOnly={!isEditingStaff}
                          value={isEditingStaff && staffFormData ? staffFormData.qualification : activeStaff.qualification}
                          onChange={(e) => isEditingStaff && staffFormData && setStaffFormData({ ...staffFormData, qualification: e.target.value })}
                          className={cn('w-full h-8 px-2.5 text-xs rounded-[4px] border border-border truncate', isEditingStaff ? 'bg-white' : 'bg-slate-50')}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">{isHindi ? 'पता' : 'Address'}</label>
                        <input
                          type="text"
                          readOnly={!isEditingStaff}
                          value={isEditingStaff && staffFormData ? staffFormData.address : activeStaff.address}
                          onChange={(e) => isEditingStaff && staffFormData && setStaffFormData({ ...staffFormData, address: e.target.value })}
                          className={cn('w-full h-8 px-2.5 text-xs rounded-[4px] border border-border truncate', isEditingStaff ? 'bg-white' : 'bg-slate-50')}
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

                  <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-border text-[10px] font-bold uppercase text-muted-foreground">
                          <th className="py-2 px-3 text-left">{isHindi ? 'दिन' : 'Day'}</th>
                          <th className="py-2 px-3 text-left">{isHindi ? 'पीरियड' : 'Period'}</th>
                          <th className="py-2 px-3 text-left">{t('col.class')}</th>
                          <th className="py-2 px-3 text-left">{isHindi ? 'विषय' : 'Subject'}</th>
                          <th className="py-2 px-3 text-right">{isHindi ? 'कक्ष' : 'Room'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {activeStaff.schedule.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                              {isHindi ? 'अभी कोई समय-सारणी आवंटित नहीं है।' : 'No timetable slots assigned yet.'}
                            </td>
                          </tr>
                        ) : (
                          activeStaff.schedule.map((row, idx) => (
                            <tr key={idx}>
                              <td className="py-2 px-3 font-semibold text-foreground">{row.day}</td>
                              <td className="py-2 px-3 font-mono text-muted-foreground">{row.period}</td>
                              <td className="py-2 px-3 font-bold text-foreground">{row.classSection}</td>
                              <td className="py-2 px-3 text-foreground">{row.subject}</td>
                              <td className="py-2 px-3 text-right font-mono text-muted-foreground">{row.room}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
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

              {/* TAB 4: PER-TEACHER ACCESS & MODULES */}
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

      {/* ═══════════════════════════════════════════════════════════════════════
          4. ONBOARD NEW FACULTY MEMBER SIDE DRAWER (VFDrawer)
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDrawer
        isOpen={isAddStaffDrawerOpen}
        onClose={() => setIsAddStaffDrawerOpen(false)}
        hideHeader={true}
        title="Onboard New Faculty Member"
        className="max-w-2xl"
        bodyClassName="p-0 flex flex-col overflow-hidden"
        footerActions={
          <div className="flex items-center justify-between w-full gap-3">
            <span className="text-xs text-slate-600 font-mono">
              Auto ID: <strong className="text-slate-900">{newStaffForm.code}</strong>
            </span>
            <div className="flex items-center gap-2">
              <VFButton
                variant="outline"
                size="sm"
                onClick={() => setIsAddStaffDrawerOpen(false)}
              >
                Cancel
              </VFButton>
              <VFButton
                size="sm"
                leftIcon={<Check className="h-3.5 w-3.5" />}
                onClick={handleCreateStaff}
              >
                Confirm & Onboard Faculty
              </VFButton>
            </div>
          </div>
        }
      >
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden animate-fade-in">
          {/* Header Bar */}
          <div className="w-full bg-slate-50 border-b border-slate-200 p-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-900">
                <Plus className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Onboard New Faculty Member</h3>
                <p className="text-xs text-slate-600">Institutional Onboarding Dossier & Class Allocations</p>
              </div>
            </div>
            <div className="flex items-center gap-1 bg-white p-1 rounded-md border border-slate-200">
              <button
                type="button"
                onClick={() => setAddStaffStep('personal')}
                className={cn(
                  'px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer',
                  addStaffStep === 'personal' ? 'bg-slate-100 text-slate-900 border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                )}
              >
                1. Personal & Contact
              </button>
              <button
                type="button"
                onClick={() => setAddStaffStep('academic')}
                className={cn(
                  'px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer',
                  addStaffStep === 'academic' ? 'bg-slate-100 text-slate-900 border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                )}
              >
                2. Academic & Classes
              </button>
              <button
                type="button"
                onClick={() => setAddStaffStep('payroll')}
                className={cn(
                  'px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer',
                  addStaffStep === 'payroll' ? 'bg-slate-100 text-slate-900 border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                )}
              >
                3. Salary & Bank
              </button>
            </div>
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
                    <VFInput
                      label="Date of Birth"
                      type="date"
                      value={newStaffForm.dob}
                      onChange={(e) => setNewStaffForm({ ...newStaffForm, dob: e.target.value })}
                    />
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
          5. PHOTO CENTERED PREVIEW MODAL (WITH DARK BACKDROP BLUR)
          ═══════════════════════════════════════════════════════════════════════ */}
      {isPhotoModalOpen && previewPhotoData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-md animate-fade-in"
          onClick={() => setIsPhotoModalOpen(false)}
        >
          <div
            className="relative max-w-sm w-full bg-slate-50 border border-slate-200 rounded-[4px] shadow-2xl overflow-hidden animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{previewPhotoData.name}</h3>
                <p className="text-xs text-slate-600">{previewPhotoData.designation} · {previewPhotoData.code}</p>
              </div>
              <button
                onClick={() => setIsPhotoModalOpen(false)}
                className="h-7 w-7 rounded-md hover:bg-slate-100 text-slate-600 hover:text-slate-900 flex items-center justify-center cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>
            <div className="p-5 flex flex-col items-center justify-center bg-slate-50">
              <div className="w-48 h-60 rounded-md overflow-hidden border border-slate-200 shadow-md flex items-center justify-center bg-white">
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
            <div className="p-3.5 bg-white border-t border-slate-200 flex items-center justify-end gap-2">
              <VFButton
                size="sm"
                variant="outline"
                onClick={() => setIsPhotoModalOpen(false)}
              >
                Close
              </VFButton>
              <VFButton
                size="sm"
                disabled={!previewPhotoData.avatarUrl}
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() => {
                  if (!previewPhotoData.avatarUrl) return;
                  const a = document.createElement('a');
                  a.href = previewPhotoData.avatarUrl;
                  a.download = `${previewPhotoData.name.replace(/\s+/g, '_')}_Photo.jpg`;
                  a.target = '_blank';
                  a.click();
                }}
              >
                Download Photo
              </VFButton>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          6. MULTI-FORMAT EXPORT ROSTER MODAL
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDrawer
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        title="Export Faculty & Staff Roster"
        description="Generate formatted spreadsheet reports, printable PDF lists, or digital identity packages"
        className="max-w-lg"
        bodyClassName="p-4 sm:p-5 space-y-3"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsExportModalOpen(false)}
              disabled={isExporting}
            >
              Cancel
            </VFButton>
            <VFButton
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={handleExecuteExport}
              disabled={isExporting}
            >
              {isExporting ? 'Exporting...' : 'Generate & Download'}
            </VFButton>
          </div>
        }
      >
        <div className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setExportFormat('bundle')}
              className={cn(
                'p-3 rounded-md border text-center transition-all cursor-pointer space-y-1',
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
                'p-3 rounded-md border text-center transition-all cursor-pointer space-y-1',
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
                'p-3 rounded-md border text-center transition-all cursor-pointer space-y-1',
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
            <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 flex items-center gap-2">
              <span className="animate-spin text-slate-900">⟳</span>
              <span>{exportProgressText || 'Processing...'}</span>
            </div>
          )}
        </div>
      </VFDrawer>
      </div>
    </VFPageContainer>
  );
}
