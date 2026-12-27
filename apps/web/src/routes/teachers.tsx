import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import { StaffOverviewView } from '../components/staff/StaffOverviewView';
import {
  StaffReportsView,
  StaffRoleAccessView,
} from '../components/staff/StaffSubViews';
import JSZip from 'jszip';
import {
  VFPageContainer,
  VFDataTable,
  VFButton,
  VFBadge,
  VFDrawer,
  VFInput,
  VFPersonPhoto,
  VFSelect,
  VFDatePicker,
  VFTabs,
  cn,
} from '@vidyafloww/ui';
import {
  Plus,
  Download,
  Eye,
  Copy,
  Check,
  FileSpreadsheet,
  Archive,
  Printer,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { escapeHtml, printHtmlViaIframe } from '../components/profile/types';
import { mapApiStaffToRecord, type ApiStaffRow, type StaffRecord } from '../lib/personProfiles';
import { showToast } from '../layouts/ToastContainer';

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
  const navigate = useNavigate();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  React.useEffect(() => { document.title = t('page.teachers') + ' \u2013 VidyaFloww'; }, [t]);
  const [staffList, setStaffList] = React.useState<StaffRecord[]>([]);

  // Sync unified staff roster from Django backend (/api/v1/staff/)
  const loadStaff = React.useCallback(async () => {
    try {
      const res = await apiClient.get(API_ENDPOINTS.STAFF.LIST);
      const rows = extractApiList<ApiStaffRow>(res);
      setStaffList(rows.map(mapApiStaffToRecord));
    } catch (err) {
      showToast({
        type: 'error',
        title: isHindi ? 'स्टाफ सूची लोड नहीं हुई' : 'Failed to Load Staff Roster',
        description: err instanceof Error ? err.message : undefined,
      });
    }
  }, [activeBranchId, activeMembership?.id, activeMembership?.school_id, isHindi]);

  React.useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const openStaffProfile = React.useCallback(
    (staff: StaffRecord) => {
      const targetId = String(staff.id || staff.code || '').trim();
      if (!targetId) return;
      navigate({
        to: '/teachers/$staffId',
        params: { staffId: encodeURIComponent(targetId) },
      });
    },
    [navigate],
  );
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);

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
  const [initialNewStaffForm, setInitialNewStaffForm] = React.useState(() => buildDefaultNewStaffForm(INITIAL_STAFF.length));

  const isAddStaffDirty = React.useMemo(() => {
    if (!isAddStaffDrawerOpen) return false;
    return JSON.stringify(newStaffForm) !== JSON.stringify(initialNewStaffForm);
  }, [isAddStaffDrawerOpen, newStaffForm, initialNewStaffForm]);

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty: isAddStaffDirty,
    onDiscard: () => {
      setNewStaffForm(initialNewStaffForm);
      setAddStaffStep('personal');
    },
  });

  const handleCloseAddStaffDrawer = React.useCallback(() => {
    unsavedGuard.confirmAction(() => setIsAddStaffDrawerOpen(false));
  }, [unsavedGuard]);

  // Export Modal State
  const [isExportModalOpen, setIsExportModalOpen] = React.useState<boolean>(false);
  const [exportFormat, setExportFormat] = React.useState<'csv' | 'pdf' | 'bundle'>('bundle');
  const [isExporting, setIsExporting] = React.useState<boolean>(false);
  const [exportProgressText, setExportProgressText] = React.useState<string>('');

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleCreateStaff = async () => {
    if (!newStaffForm.name.trim()) {
      addNotification({ title: 'Validation Error', description: 'Please provide a full legal name for the faculty member.', type: 'error' });
      return;
    }
    try {
      const numericBasicPay = Number(String(newStaffForm.basicPay || '').replace(/[^0-9.]/g, ''));
      const experienceYears = parseInt(String(newStaffForm.experience || '1'), 10);
      const maskedAcct = newStaffForm.bankAccountNo.trim()
        ? `XXXX-${newStaffForm.bankAccountNo.trim().slice(-4)}`
        : '';
      const assignedClassesList = String(newStaffForm.assignedClassGrades || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const classMentorLabel = [newStaffForm.classTeacherOfGrade, newStaffForm.classTeacherOfSection]
        .filter(Boolean)
        .join('-');

      await apiClient.post(API_ENDPOINTS.STAFF.LIST, {
        employee_code: newStaffForm.code,
        full_name: newStaffForm.name.trim(),
        designation_title: newStaffForm.designation,
        department_name: newStaffForm.department,
        primary_subject: newStaffForm.subject,
        secondary_subject: newStaffForm.secondarySubject || '',
        qualification: newStaffForm.qualification,
        experience_years: Number.isFinite(experienceYears) && experienceYears > 0 ? experienceYears : 1,
        phone: newStaffForm.phone,
        email: newStaffForm.email || `${newStaffForm.name.toLowerCase().replace(/\s+/g, '.')}@vidyafloww.edu.in`,
        class_mentor_label: classMentorLabel,
        room_number: newStaffForm.classTeacherRoom || '',
        weekly_periods_load: Number(newStaffForm.weeklyPeriods) || 22,
        ...(Number.isFinite(numericBasicPay) && numericBasicPay > 0
          ? { base_salary_inr: numericBasicPay.toFixed(2) }
          : {}),
        bank_account_masked: maskedAcct,
        assigned_classes_json: assignedClassesList,
        custom_fields_json: {
          dob: newStaffForm.dob || '',
          blood_group: newStaffForm.bloodGroup || '',
          address: newStaffForm.address || '',
          tet_certification: newStaffForm.tetCertification || '',
          salary_grade: newStaffForm.salaryGrade || '',
          gross_pay_label: newStaffForm.grossPay || '',
          bank_name: newStaffForm.bankName || '',
          bank_ifsc: newStaffForm.bankIfsc || '',
          pf_account_no: newStaffForm.pfAccountNo || '',
        },
      });
      await loadStaff();
      const createdName = newStaffForm.name.trim();
      const createdCode = newStaffForm.code;
      const nextDefault = buildDefaultNewStaffForm(staffList.length + 1);
      setNewStaffForm(nextDefault);
      setInitialNewStaffForm(nextDefault);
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
      width: '64px',
      align: 'center',
      sortable: false,
      cell: (r: StaffRecord) => (
        <div
          onClick={() => openStaffProfile(r)}
          className="cursor-pointer group rounded-[4px] inline-block"
          title={isHindi ? 'स्टाफ़ प्रोफ़ाइल खोलें' : 'Open Staff Profile'}
        >
          <VFPersonPhoto
            src={r.avatarUrl}
            name={r.name}
            size="sm"
            className="group-hover:border-slate-600 transition-colors"
          />
        </div>
      ),
    },
    {
      header: isHindi ? 'नाम' : 'Faculty Name',
      accessorKey: 'name',
      cell: (r: StaffRecord) => (
        <button
          type="button"
          onClick={() => openStaffProfile(r)}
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
          className="h-7 w-7 rounded-[4px]"
          title={isHindi ? 'प्रोफाइल देखें' : 'View Profile'}
          aria-label={isHindi ? 'प्रोफाइल देखें' : 'View Profile'}
          onClick={(e) => {
            e.stopPropagation();
            openStaffProfile(r);
          }}
        >
          <Eye className="h-3.5 w-3.5" />
        </VFButton>
      ),
    },
  ];

  const location = useLocation();
  const activeStaffView = React.useMemo(() => {
    try {
      return new URLSearchParams(location.searchStr || '').get('view') || 'directory';
    } catch {
      return 'directory';
    }
  }, [location.searchStr]);

  return (
    <VFPageContainer className="overflow-hidden">
      {activeStaffView === 'overview' ? (
        <StaffOverviewView
          staff={staffList}
          onOpenDirectory={() => navigate({ to: '/teachers' })}
        />
      ) : activeStaffView === 'reports' ? (
        <StaffReportsView staff={staffList} />
      ) : activeStaffView === 'roles' ? (
        <StaffRoleAccessView staff={staffList} />
      ) : (
        <>
      {/* MAIN STAFF DATA TABLE */}
      <VFDataTable
        columns={staffColumns}
        data={staffList}
        filterPlaceholder={t('form.searchTeachers')}
        onRowClick={(r) => openStaffProfile(r)}
        rightActions={
          <>
            <VFButton
              variant="outline"
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" />}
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
          4. ONBOARD NEW FACULTY MEMBER SIDE DRAWER (VFDrawer)
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDrawer
        isOpen={isAddStaffDrawerOpen}
        onClose={handleCloseAddStaffDrawer}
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
                onClick={handleCloseAddStaffDrawer}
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
        </>
      )}
      <UnsavedChangesDialog guard={unsavedGuard} />
    </VFPageContainer>
  );
}
