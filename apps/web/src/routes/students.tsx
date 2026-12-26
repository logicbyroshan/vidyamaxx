import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { AccessDelegationDrawer } from '../components/permissions/AccessDelegationDrawer';
import { API_ENDPOINTS, ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { escapeHtml } from '@vidyafloww/utils';
import JSZip from 'jszip';
import {
  VFPageContainer,
  VFBadge,
  VFButton,
  VFCheckbox,
  VFConfirmDialog,
  VFDataTable,
  VFDrawer,
  VFInput,
  VFSelect,
  VFTable,
  VFTableHead,
  VFTableBody,
  VFTableRow,
  VFTableHeaderCell,
  VFTableCell,
  cn,
} from '@vidyafloww/ui';
import {
  UserCheck,
  Eye,
  Plus,
  Download,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Printer,
  MessageSquare,
  Edit3,
  FileSpreadsheet,
  Archive,
  CheckCircle2,
  Loader2,
  Settings,
  Check,
  Copy,
  GraduationCap,
  Users,
  Image as ImageIcon,
  CreditCard,
  Trash2,
  Camera,
  ShieldCheck,
  ExternalLink,
  History,
  FileText,
  Upload,
  ArrowUpRight,
  UserX,
  RotateCcw,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { printHtmlViaIframe } from '../components/profile/types';

export interface DossierFieldConfig {
  key: string;
  label: string;
  category: 'personal' | 'family' | 'operations';
  placeholder?: string;
  isCustom?: boolean;
  isVisible: boolean;
  type?: 'text' | 'tel' | 'email' | 'date';
}

const defaultDossierFields: DossierFieldConfig[] = [
  // Personal & Bio Identity
  { key: 'name', label: 'Student Full Legal Name', category: 'personal', isVisible: true, isCustom: false },
  { key: 'admNo', label: 'Admission Number', category: 'personal', isVisible: true, isCustom: false },
  { key: 'roll', label: 'Roll Number', category: 'personal', isVisible: true, isCustom: false },
  { key: 'classSection', label: 'Class & Section', category: 'personal', isVisible: true, isCustom: false },
  { key: 'house', label: 'House Squad', category: 'personal', isVisible: true, isCustom: false },
  { key: 'bloodGroup', label: 'Blood Group', category: 'personal', isVisible: true, isCustom: false },
  { key: 'dob', label: 'Date of Birth', category: 'personal', isVisible: true, isCustom: false },
  { key: 'aadhaarNo', label: 'Aadhaar / National ID No', category: 'personal', isVisible: true, isCustom: true },
  { key: 'category', label: 'Category / Quota', category: 'personal', isVisible: true, isCustom: true },

  // Family & Emergency Contacts
  { key: 'guardian', label: 'Father / Primary Guardian Name', category: 'family', isVisible: true, isCustom: false },
  { key: 'motherName', label: "Mother's Full Legal Name", category: 'family', isVisible: true, isCustom: false },
  { key: 'phone', label: 'Primary Emergency Contact Number', category: 'family', isVisible: true, isCustom: false },
  { key: 'email', label: 'Institutional Email Address', category: 'family', isVisible: true, isCustom: false },
  { key: 'address', label: 'Residential Home Address', category: 'family', isVisible: true, isCustom: false },
  { key: 'guardianOccupation', label: 'Guardian Occupation / Work', category: 'family', isVisible: true, isCustom: true },

  // Operations, Transport & Health
  { key: 'classTeacher', label: 'Assigned Class Teacher', category: 'operations', isVisible: true, isCustom: false },
  { key: 'transport', label: 'Commute / Transport Route', category: 'operations', isVisible: true, isCustom: false },
  { key: 'feeStatus', label: 'Fee Clearance Status', category: 'operations', isVisible: true, isCustom: false },
  { key: 'medical', label: 'Medical Remarks & Health Notes', category: 'operations', isVisible: true, isCustom: false },
  { key: 'busStop', label: 'Designated Bus Stop & Time', category: 'operations', isVisible: true, isCustom: true },
];

// Active scholarship grants lookup by admission number
export const ACTIVE_STUDENT_SCHOLARSHIPS: Record<string, {
  schemeName: string;
  category: string;
  waiverPercentage: number;
  waiverAmount: number;
  fundingAgency: string;
  disbursalMode: string;
  sanctionRef: string;
  sanctionDate: string;
  status: string;
  notes: string;
}> = {
  'ADM-2026-001': {
    schemeName: 'National Means-cum-Merit Scholarship (NSP Scheme)',
    category: 'Govt RTE / NSP',
    waiverPercentage: 50,
    waiverAmount: 21000,
    fundingAgency: 'Ministry of Education (Govt. of India)',
    disbursalMode: 'Direct Govt DBT Credit',
    sanctionRef: 'NSP-2026-HR-991823',
    sanctionDate: '15 Apr 2026',
    status: 'Active Disbursed',
    notes: 'Govt central portal DBT scholarship reimbursed directly to institution nodal account.',
  },
  'ADM-2026-002': {
    schemeName: 'Institutional Academic Board Merit Excellence (100% Free-ship)',
    category: 'Academic Merit',
    waiverPercentage: 100,
    waiverAmount: 42000,
    fundingAgency: 'VidyaFloww Education Foundation Endowment',
    disbursalMode: 'School Trust Endowment',
    sanctionRef: 'VFEF-MERIT-2026-01',
    sanctionDate: '01 Apr 2026',
    status: 'Active Disbursed',
    notes: 'Awarded for scoring 99.4% in CBSE Class 8 State Examinations. 100% tuition waived.',
  },
};

export const AVAILABLE_SCHOLARSHIP_SCHEMES = [
  {
    id: 'merit-100',
    name: 'Academic Board Merit Excellence Grant',
    category: 'Academic Merit',
    benefit: '100% Tuition Waiver (₹42,000 / AY)',
    fundingAgency: 'VidyaFloww Foundation Trust',
    eligibilityCriteria: 'CBSE / State aggregate >= 95% or GPA >= 3.90',
    checkEligibility: (student: any) => {
      const gpa = parseFloat(student?.gpa || '0');
      if (gpa >= 3.90) {
        return { isEligible: true, statusText: 'Eligible to Apply', reason: `Qualified with GPA ${student?.gpa || '3.90'} (>= 3.90 threshold)` };
      }
      return { isEligible: false, statusText: 'Not Eligible', reason: `Requires >= 95% aggregate or 3.90+ GPA (Student GPA: ${student?.gpa || 'N/A'})` };
    },
  },
  {
    id: 'nsp-govt',
    name: 'National Means-cum-Merit Scholarship (Govt. NSP)',
    category: 'Govt RTE / NSP',
    benefit: '50% Tuition Waiver (₹21,000 / AY)',
    fundingAgency: 'Ministry of Education (Govt. of India)',
    eligibilityCriteria: 'Family annual income < ₹2.5 LPA + State Domicile',
    checkEligibility: (_student: any) => {
      return { isEligible: true, statusText: 'Eligible to Apply', reason: 'Open for all income-eligible students with domicile proof' };
    },
  },
  {
    id: 'sports-talent',
    name: 'National & State Sports Talent Concession',
    category: 'Sports Talent',
    benefit: '75% Tuition Waiver (₹36,000 / AY)',
    fundingAgency: 'Sports Authority of India (SAI) & CSR Grant',
    eligibilityCriteria: 'State / National sports tournament medal certificate',
    checkEligibility: (student: any) => {
      if (student?.house === 'Red House' && (student?.name?.includes('Kavya') || student?.name?.includes('Ishaan'))) {
        return { isEligible: true, statusText: 'Eligible to Apply', reason: 'State athletics championship certificate on file' };
      }
      return { isEligible: false, statusText: 'Not Eligible', reason: 'No state-level sports participation certificate on student record' };
    },
  },
  {
    id: 'sibling-relief',
    name: 'Sibling & Staff Ward Fee Concession',
    category: 'Sibling / Staff',
    benefit: '25% Tuition Waiver (₹10,500 / AY)',
    fundingAgency: 'Institutional Welfare Quota',
    eligibilityCriteria: 'Real brother/sister actively enrolled in current session',
    checkEligibility: (_student: any) => {
      return { isEligible: true, isPendingCheck: true, statusText: 'Verification Pending', reason: 'Submit sibling admission number for enrollment matching' };
    },
  },
  {
    id: 'ews-aid',
    name: 'EWS & Disadvantaged Group Financial Aid',
    category: 'EWS Aid',
    benefit: '50% Tuition Waiver (₹21,000 / AY)',
    fundingAgency: 'State Directorate of Education',
    eligibilityCriteria: 'Govt issued BPL / EWS Certificate with income proof',
    checkEligibility: (_student: any) => {
      return { isEligible: true, statusText: 'Eligible to Apply', reason: 'Open with valid Tehsildar EWS / BPL certificate' };
    },
  },
];

export const STUDENT_COMPLIANCE_DOCUMENTS = [
  { id: 'doc-income', name: 'Parent Income Certificate (Revenue Dept)', docType: 'Mandatory for Govt Grants', defaultStatus: 'Verified', date: '10 Apr 2026' },
  { id: 'doc-marksheet', name: 'Previous Year Official CBSE Marksheet', docType: 'Academic Verification', defaultStatus: 'Verified', date: '12 May 2026' },
  { id: 'doc-aadhaar', name: 'Student & Guardian Aadhaar Identity Proof', docType: 'Identity KYC', defaultStatus: 'Verified', date: '14 May 2026' },
  { id: 'doc-domicile', name: 'State Domicile / Residence Certificate', docType: 'Regional Verification', defaultStatus: 'Pending Verification', date: 'Submitted' },
  { id: 'doc-ews', name: 'EWS / BPL Category Certificate', docType: 'Category Proof', defaultStatus: 'Not Submitted', date: '—' },
  { id: 'doc-sports', name: 'State / National Sports Tournament Certificate', docType: 'Special Quota', defaultStatus: 'Not Submitted', date: '—' },
];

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
  installments: Array<{
    month: string;
    amount: number;
    dueDate: string;
    isPaid: boolean;
    receiptNo?: string;
    paidDate?: string;
  }>;
  recentReceipts: Array<{
    receiptNo: string;
    period: string;
    date: string;
    mode: string;
    amount: number;
    cashier: string;
  }>;
}

export const STUDENT_FEES_MAP: Record<string, StudentFeeLedgerItem> = {
  'ADM-2026-001': {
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
    installments: [
      { month: 'Apr 2026', amount: 2750, dueDate: '10 Apr 2026', isPaid: true, paidDate: '10 Jul 2026', receiptNo: 'REC-2026-8801' },
      { month: 'May 2026', amount: 2750, dueDate: '10 May 2026', isPaid: true, paidDate: '10 Jul 2026', receiptNo: 'REC-2026-8801' },
      { month: 'Jun 2026', amount: 2750, dueDate: '10 Jun 2026', isPaid: true, paidDate: '10 Jul 2026', receiptNo: 'REC-2026-8801' },
      { month: 'Jul 2026', amount: 2750, dueDate: '10 Jul 2026', isPaid: true, paidDate: '10 Jul 2026', receiptNo: 'REC-2026-8801' },
      { month: 'Aug 2026', amount: 2750, dueDate: '10 Aug 2026', isPaid: true, paidDate: '10 Jul 2026', receiptNo: 'REC-2026-8801' },
      { month: 'Sep 2026', amount: 2750, dueDate: '10 Sep 2026', isPaid: true, paidDate: '10 Jul 2026', receiptNo: 'REC-2026-8801' },
      { month: 'Oct 2026', amount: 2750, dueDate: '10 Oct 2026', isPaid: true, paidDate: '10 Jul 2026', receiptNo: 'REC-2026-8801' },
      { month: 'Nov 2026', amount: 2750, dueDate: '10 Nov 2026', isPaid: true, paidDate: '10 Jul 2026', receiptNo: 'REC-2026-8801' },
      { month: 'Dec 2026', amount: 2750, dueDate: '10 Dec 2026', isPaid: true, paidDate: '10 Jul 2026', receiptNo: 'REC-2026-8801' },
      { month: 'Jan 2027', amount: 2750, dueDate: '10 Jan 2027', isPaid: true, paidDate: '10 Jul 2026', receiptNo: 'REC-2026-8801' },
      { month: 'Feb 2027', amount: 2750, dueDate: '10 Feb 2027', isPaid: true, paidDate: '10 Jul 2026', receiptNo: 'REC-2026-8801' },
      { month: 'Mar 2027', amount: 2750, dueDate: '10 Mar 2027', isPaid: true, paidDate: '10 Jul 2026', receiptNo: 'REC-2026-8801' },
    ],
    recentReceipts: [
      { receiptNo: 'REC-2026-8801', period: 'Full AY 2026–2027 (Annual Full)', date: '10 Jul 2026, 11:30 AM', mode: 'UPI / QR Code (Verified)', amount: 33000, cashier: 'Mr. Arvind Gupta' },
    ],
  },
  'ADM-2026-002': {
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
    installments: [
      { month: 'Apr 2026', amount: 1000, dueDate: '10 Apr 2026', isPaid: true, paidDate: '10 Apr 2026', receiptNo: 'REC-2026-0842' },
      { month: 'May 2026', amount: 1000, dueDate: '10 May 2026', isPaid: true, paidDate: '10 May 2026', receiptNo: 'REC-2026-1402' },
      { month: 'Jun 2026', amount: 1000, dueDate: '10 Jun 2026', isPaid: true, paidDate: '10 Jun 2026', receiptNo: 'REC-2026-2104' },
      { month: 'Jul 2026', amount: 1000, dueDate: '10 Jul 2026', isPaid: true, paidDate: '09 Jul 2026', receiptNo: 'REC-2026-3101' },
      { month: 'Aug 2026', amount: 1000, dueDate: '10 Aug 2026', isPaid: true, paidDate: '08 Aug 2026', receiptNo: 'REC-2026-4402' },
      { month: 'Sep 2026', amount: 1000, dueDate: '10 Sep 2026', isPaid: true, paidDate: '10 Sep 2026', receiptNo: 'REC-2026-5501' },
      { month: 'Oct 2026', amount: 1000, dueDate: '10 Oct 2026', isPaid: false },
      { month: 'Nov 2026', amount: 1000, dueDate: '10 Nov 2026', isPaid: false },
      { month: 'Dec 2026', amount: 1000, dueDate: '10 Dec 2026', isPaid: false },
      { month: 'Jan 2027', amount: 1000, dueDate: '10 Jan 2027', isPaid: false },
      { month: 'Feb 2027', amount: 1000, dueDate: '10 Feb 2027', isPaid: false },
      { month: 'Mar 2027', amount: 1000, dueDate: '10 Mar 2027', isPaid: false },
    ],
    recentReceipts: [
      { receiptNo: 'REC-2026-5501', period: 'September 2026 Installment', date: '10 Sep 2026, 09:45 AM', mode: 'NetBanking (NEFT)', amount: 1000, cashier: 'Mr. Arvind Gupta' },
      { receiptNo: 'REC-2026-4402', period: 'August 2026 Installment', date: '08 Aug 2026, 11:20 AM', mode: 'UPI Gateway', amount: 1000, cashier: 'Mr. Arvind Gupta' },
    ],
  },
  'ADM-2026-003': {
    paymentPlan: 'Monthly Installments',
    installmentDueDay: 5,
    nextDueDate: '05 Jul 2026 (Overdue)',
    baseTuition: 42000,
    labTechFee: 5000,
    transportFee: 4500,
    libraryFee: 2500,
    grossFee: 54000,
    scholarshipRelief: 0,
    netAssessedFee: 54000,
    paidAmount: 13500,
    dueAmount: 40500,
    status: 'Overdue',
    monthlyFee: 4500,
    monthsPaidCount: 3,
    totalMonthsCount: 12,
    installments: [
      { month: 'Apr 2026', amount: 4500, dueDate: '05 Apr 2026', isPaid: true, paidDate: '05 Apr 2026', receiptNo: 'REC-2026-1102' },
      { month: 'May 2026', amount: 4500, dueDate: '05 May 2026', isPaid: true, paidDate: '05 May 2026', receiptNo: 'REC-2026-1891' },
      { month: 'Jun 2026', amount: 4500, dueDate: '05 Jun 2026', isPaid: true, paidDate: '04 Jun 2026', receiptNo: 'REC-2026-2901' },
      { month: 'Jul 2026', amount: 4500, dueDate: '05 Jul 2026', isPaid: false },
      { month: 'Aug 2026', amount: 4500, dueDate: '05 Aug 2026', isPaid: false },
      { month: 'Sep 2026', amount: 4500, dueDate: '05 Sep 2026', isPaid: false },
      { month: 'Oct 2026', amount: 4500, dueDate: '05 Oct 2026', isPaid: false },
      { month: 'Nov 2026', amount: 4500, dueDate: '05 Nov 2026', isPaid: false },
      { month: 'Dec 2026', amount: 4500, dueDate: '05 Dec 2026', isPaid: false },
      { month: 'Jan 2027', amount: 4500, dueDate: '05 Jan 2027', isPaid: false },
      { month: 'Feb 2027', amount: 4500, dueDate: '05 Feb 2027', isPaid: false },
      { month: 'Mar 2027', amount: 4500, dueDate: '05 Mar 2027', isPaid: false },
    ],
    recentReceipts: [
      { receiptNo: 'REC-2026-2901', period: 'June 2026 Installment', date: '04 Jun 2026, 02:15 PM', mode: 'Cash at Counter', amount: 4500, cashier: 'Mr. Arvind Gupta' },
    ],
  },
  'ADM-2026-004': {
    paymentPlan: 'Monthly Installments',
    installmentDueDay: 12,
    nextDueDate: '12 Jan 2027',
    baseTuition: 48000,
    labTechFee: 6000,
    transportFee: 0,
    libraryFee: 2500,
    grossFee: 56500,
    scholarshipRelief: 0,
    netAssessedFee: 56500,
    paidAmount: 42375,
    dueAmount: 14125,
    status: 'Pending',
    monthlyFee: 4708,
    monthsPaidCount: 9,
    totalMonthsCount: 12,
    installments: [
      { month: 'Apr 2026', amount: 4708, dueDate: '12 Apr 2026', isPaid: true, paidDate: '12 Apr 2026', receiptNo: 'REC-2026-019' },
      { month: 'May 2026', amount: 4708, dueDate: '12 May 2026', isPaid: true, paidDate: '12 May 2026', receiptNo: 'REC-2026-088' },
      { month: 'Jun 2026', amount: 4708, dueDate: '12 Jun 2026', isPaid: true, paidDate: '12 Jun 2026', receiptNo: 'REC-2026-155' },
      { month: 'Jul 2026', amount: 4708, dueDate: '12 Jul 2026', isPaid: true, paidDate: '11 Jul 2026', receiptNo: 'REC-2026-241' },
      { month: 'Aug 2026', amount: 4708, dueDate: '12 Aug 2026', isPaid: true, paidDate: '12 Aug 2026', receiptNo: 'REC-2026-319' },
      { month: 'Sep 2026', amount: 4708, dueDate: '12 Sep 2026', isPaid: true, paidDate: '10 Sep 2026', receiptNo: 'REC-2026-402' },
      { month: 'Oct 2026', amount: 4708, dueDate: '12 Oct 2026', isPaid: true, paidDate: '12 Oct 2026', receiptNo: 'REC-2026-512' },
      { month: 'Nov 2026', amount: 4708, dueDate: '12 Nov 2026', isPaid: true, paidDate: '11 Nov 2026', receiptNo: 'REC-2026-618' },
      { month: 'Dec 2026', amount: 4708, dueDate: '12 Dec 2026', isPaid: true, paidDate: '12 Dec 2026', receiptNo: 'REC-2026-729' },
      { month: 'Jan 2027', amount: 4708, dueDate: '12 Jan 2027', isPaid: false },
      { month: 'Feb 2027', amount: 4708, dueDate: '12 Feb 2027', isPaid: false },
      { month: 'Mar 2027', amount: 4708, dueDate: '12 Mar 2027', isPaid: false },
    ],
    recentReceipts: [
      { receiptNo: 'REC-2026-729', period: 'December 2026 Installment', date: '12 Dec 2026, 10:30 AM', mode: 'Card POS Swipe', amount: 4708, cashier: 'Mr. Arvind Gupta' },
    ],
  },
  'ADM-2026-005': {
    paymentPlan: 'Monthly Installments',
    installmentDueDay: 8,
    nextDueDate: '08 May 2026',
    baseTuition: 52000,
    labTechFee: 0,
    transportFee: 0,
    libraryFee: 0,
    grossFee: 52000,
    scholarshipRelief: 0,
    netAssessedFee: 52000,
    paidAmount: 4333,
    dueAmount: 47667,
    status: 'Pending',
    monthlyFee: 4333,
    monthsPaidCount: 1,
    totalMonthsCount: 12,
    installments: [
      { month: 'Apr 2026', amount: 4333, dueDate: '08 Apr 2026', isPaid: true, paidDate: '08 Apr 2026', receiptNo: 'REC-2026-091' },
      { month: 'May 2026', amount: 4333, dueDate: '08 May 2026', isPaid: false },
      { month: 'Jun 2026', amount: 4333, dueDate: '08 Jun 2026', isPaid: false },
      { month: 'Jul 2026', amount: 4333, dueDate: '08 Jul 2026', isPaid: false },
      { month: 'Aug 2026', amount: 4333, dueDate: '08 Aug 2026', isPaid: false },
      { month: 'Sep 2026', amount: 4333, dueDate: '08 Sep 2026', isPaid: false },
      { month: 'Oct 2026', amount: 4333, dueDate: '08 Oct 2026', isPaid: false },
      { month: 'Nov 2026', amount: 4333, dueDate: '08 Nov 2026', isPaid: false },
      { month: 'Dec 2026', amount: 4333, dueDate: '08 Dec 2026', isPaid: false },
      { month: 'Jan 2027', amount: 4333, dueDate: '08 Jan 2027', isPaid: false },
      { month: 'Feb 2027', amount: 4333, dueDate: '08 Feb 2027', isPaid: false },
      { month: 'Mar 2027', amount: 4333, dueDate: '08 Mar 2027', isPaid: false },
    ],
    recentReceipts: [
      { receiptNo: 'REC-2026-091', period: 'April 2026 Installment', date: '08 Apr 2026, 09:15 AM', mode: 'Online NetBanking', amount: 4333, cashier: 'Mr. Arvind Gupta' },
    ],
  },
  'ADM-2026-006': {
    paymentPlan: 'Monthly Installments',
    installmentDueDay: 10,
    nextDueDate: '10 Oct 2026',
    baseTuition: 45600,
    labTechFee: 0,
    transportFee: 0,
    libraryFee: 0,
    grossFee: 45600,
    scholarshipRelief: 0,
    netAssessedFee: 45600,
    paidAmount: 22800,
    dueAmount: 22800,
    status: 'Pending',
    monthlyFee: 3800,
    monthsPaidCount: 6,
    totalMonthsCount: 12,
    installments: [
      { month: 'Apr 2026', amount: 3800, dueDate: '10 Apr 2026', isPaid: true, paidDate: '10 Apr 2026', receiptNo: 'REC-2026-118' },
      { month: 'May 2026', amount: 3800, dueDate: '10 May 2026', isPaid: true, paidDate: '10 May 2026', receiptNo: 'REC-2026-192' },
      { month: 'Jun 2026', amount: 3800, dueDate: '10 Jun 2026', isPaid: true, paidDate: '10 Jun 2026', receiptNo: 'REC-2026-281' },
      { month: 'Jul 2026', amount: 3800, dueDate: '10 Jul 2026', isPaid: true, paidDate: '10 Jul 2026', receiptNo: 'REC-2026-377' },
      { month: 'Aug 2026', amount: 3800, dueDate: '10 Aug 2026', isPaid: true, paidDate: '09 Aug 2026', receiptNo: 'REC-2026-465' },
      { month: 'Sep 2026', amount: 3800, dueDate: '10 Sep 2026', isPaid: true, paidDate: '10 Sep 2026', receiptNo: 'REC-2026-559' },
      { month: 'Oct 2026', amount: 3800, dueDate: '10 Oct 2026', isPaid: false },
      { month: 'Nov 2026', amount: 3800, dueDate: '10 Nov 2026', isPaid: false },
      { month: 'Dec 2026', amount: 3800, dueDate: '10 Dec 2026', isPaid: false },
      { month: 'Jan 2027', amount: 3800, dueDate: '10 Jan 2027', isPaid: false },
      { month: 'Feb 2027', amount: 3800, dueDate: '10 Feb 2027', isPaid: false },
      { month: 'Mar 2027', amount: 3800, dueDate: '10 Mar 2027', isPaid: false },
    ],
    recentReceipts: [
      { receiptNo: 'REC-2026-559', period: 'September 2026 Installment', date: '10 Sep 2026, 04:30 PM', mode: 'UPI Gateway', amount: 3800, cashier: 'Mr. Arvind Gupta' },
    ],
  },
  'ADM-2026-007': {
    paymentPlan: 'Annual Full Upfront',
    installmentDueDay: 10,
    nextDueDate: 'Annual Cleared (AY 2026–2027)',
    baseTuition: 52000,
    labTechFee: 0,
    transportFee: 0,
    libraryFee: 0,
    grossFee: 52000,
    scholarshipRelief: 0,
    netAssessedFee: 52000,
    paidAmount: 52000,
    dueAmount: 0,
    status: 'Cleared',
    monthlyFee: 4333,
    monthsPaidCount: 12,
    totalMonthsCount: 12,
    installments: [
      { month: 'Apr 2026', amount: 4333, dueDate: '10 Apr 2026', isPaid: true, paidDate: '10 Apr 2026', receiptNo: 'REC-2026-007A' },
      { month: 'May 2026', amount: 4333, dueDate: '10 May 2026', isPaid: true, paidDate: '10 Apr 2026', receiptNo: 'REC-2026-007A' },
      { month: 'Jun 2026', amount: 4333, dueDate: '10 Jun 2026', isPaid: true, paidDate: '10 Apr 2026', receiptNo: 'REC-2026-007A' },
      { month: 'Jul 2026', amount: 4333, dueDate: '10 Jul 2026', isPaid: true, paidDate: '10 Apr 2026', receiptNo: 'REC-2026-007A' },
      { month: 'Aug 2026', amount: 4333, dueDate: '10 Aug 2026', isPaid: true, paidDate: '10 Apr 2026', receiptNo: 'REC-2026-007A' },
      { month: 'Sep 2026', amount: 4333, dueDate: '10 Sep 2026', isPaid: true, paidDate: '10 Apr 2026', receiptNo: 'REC-2026-007A' },
      { month: 'Oct 2026', amount: 4333, dueDate: '10 Oct 2026', isPaid: true, paidDate: '10 Apr 2026', receiptNo: 'REC-2026-007A' },
      { month: 'Nov 2026', amount: 4333, dueDate: '10 Nov 2026', isPaid: true, paidDate: '10 Apr 2026', receiptNo: 'REC-2026-007A' },
      { month: 'Dec 2026', amount: 4333, dueDate: '10 Dec 2026', isPaid: true, paidDate: '10 Apr 2026', receiptNo: 'REC-2026-007A' },
      { month: 'Jan 2027', amount: 4333, dueDate: '10 Jan 2027', isPaid: true, paidDate: '10 Apr 2026', receiptNo: 'REC-2026-007A' },
      { month: 'Feb 2027', amount: 4333, dueDate: '10 Feb 2027', isPaid: true, paidDate: '10 Apr 2026', receiptNo: 'REC-2026-007A' },
      { month: 'Mar 2027', amount: 4333, dueDate: '10 Mar 2027', isPaid: true, paidDate: '10 Apr 2026', receiptNo: 'REC-2026-007A' },
    ],
    recentReceipts: [
      { receiptNo: 'REC-2026-007A', period: 'Full Annual Fee', date: '10 Apr 2026, 11:00 AM', mode: 'Bank Transfer (NEFT)', amount: 52000, cashier: 'Mr. Arvind Gupta' },
    ],
  },
  'ADM-2026-008': {
    paymentPlan: 'Annual Full Upfront',
    installmentDueDay: 15,
    nextDueDate: 'Annual Cleared (AY 2026–2027)',
    baseTuition: 42000,
    labTechFee: 0,
    transportFee: 0,
    libraryFee: 0,
    grossFee: 42000,
    scholarshipRelief: 0,
    netAssessedFee: 42000,
    paidAmount: 42000,
    dueAmount: 0,
    status: 'Cleared',
    monthlyFee: 3500,
    monthsPaidCount: 12,
    totalMonthsCount: 12,
    installments: [
      { month: 'Apr 2026', amount: 3500, dueDate: '15 Apr 2026', isPaid: true, paidDate: '15 Apr 2026', receiptNo: 'REC-2026-2109' },
      { month: 'May 2026', amount: 3500, dueDate: '15 May 2026', isPaid: true, paidDate: '15 Apr 2026', receiptNo: 'REC-2026-2109' },
      { month: 'Jun 2026', amount: 3500, dueDate: '15 Jun 2026', isPaid: true, paidDate: '15 Apr 2026', receiptNo: 'REC-2026-2109' },
      { month: 'Jul 2026', amount: 3500, dueDate: '15 Jul 2026', isPaid: true, paidDate: '15 Apr 2026', receiptNo: 'REC-2026-2109' },
      { month: 'Aug 2026', amount: 3500, dueDate: '15 Aug 2026', isPaid: true, paidDate: '15 Apr 2026', receiptNo: 'REC-2026-2109' },
      { month: 'Sep 2026', amount: 3500, dueDate: '15 Sep 2026', isPaid: true, paidDate: '15 Apr 2026', receiptNo: 'REC-2026-2109' },
      { month: 'Oct 2026', amount: 3500, dueDate: '15 Oct 2026', isPaid: true, paidDate: '15 Apr 2026', receiptNo: 'REC-2026-2109' },
      { month: 'Nov 2026', amount: 3500, dueDate: '15 Nov 2026', isPaid: true, paidDate: '15 Apr 2026', receiptNo: 'REC-2026-2109' },
      { month: 'Dec 2026', amount: 3500, dueDate: '15 Dec 2026', isPaid: true, paidDate: '15 Apr 2026', receiptNo: 'REC-2026-2109' },
      { month: 'Jan 2027', amount: 3500, dueDate: '15 Jan 2027', isPaid: true, paidDate: '15 Apr 2026', receiptNo: 'REC-2026-2109' },
      { month: 'Feb 2027', amount: 3500, dueDate: '15 Feb 2027', isPaid: true, paidDate: '15 Apr 2026', receiptNo: 'REC-2026-2109' },
      { month: 'Mar 2027', amount: 3500, dueDate: '15 Mar 2027', isPaid: true, paidDate: '15 Apr 2026', receiptNo: 'REC-2026-2109' },
    ],
    recentReceipts: [
      { receiptNo: 'REC-2026-2109', period: 'Full Annual Fee', date: '15 Apr 2026, 10:00 AM', mode: 'Bank Transfer (NEFT)', amount: 42000, cashier: 'Mr. Arvind Gupta' },
    ],
  },
};

export const getStudentFeeDetails = (student: any): StudentFeeLedgerItem => {
  if (student?.admNo && STUDENT_FEES_MAP[student.admNo]) {
    return STUDENT_FEES_MAP[student.admNo];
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
    installments: [
      { month: 'Apr 2026', amount: 4500, dueDate: '10 Apr 2026', isPaid: true, paidDate: '10 Apr 2026', receiptNo: 'REC-2026-101' },
      { month: 'May 2026', amount: 4500, dueDate: '10 May 2026', isPaid: true, paidDate: '10 May 2026', receiptNo: 'REC-2026-202' },
      { month: 'Jun 2026', amount: 4500, dueDate: '10 Jun 2026', isPaid: true, paidDate: '10 Jun 2026', receiptNo: 'REC-2026-303' },
      { month: 'Jul 2026', amount: 4500, dueDate: '10 Jul 2026', isPaid: true, paidDate: '10 Jul 2026', receiptNo: 'REC-2026-404' },
      { month: 'Aug 2026', amount: 4500, dueDate: '10 Aug 2026', isPaid: true, paidDate: '10 Aug 2026', receiptNo: 'REC-2026-505' },
      { month: 'Sep 2026', amount: 4500, dueDate: '10 Sep 2026', isPaid: true, paidDate: '10 Sep 2026', receiptNo: 'REC-2026-606' },
      { month: 'Oct 2026', amount: 4500, dueDate: '10 Oct 2026', isPaid: false },
      { month: 'Nov 2026', amount: 4500, dueDate: '10 Nov 2026', isPaid: false },
      { month: 'Dec 2026', amount: 4500, dueDate: '10 Dec 2026', isPaid: false },
      { month: 'Jan 2027', amount: 4500, dueDate: '10 Jan 2027', isPaid: false },
      { month: 'Feb 2027', amount: 4500, dueDate: '10 Feb 2027', isPaid: false },
      { month: 'Mar 2027', amount: 4500, dueDate: '10 Mar 2027', isPaid: false },
    ],
    recentReceipts: [
      { receiptNo: 'REC-2026-606', period: 'September 2026 Installment', date: '10 Sep 2026, 11:00 AM', mode: 'UPI Gateway', amount: 4500, cashier: 'Mr. Arvind Gupta' },
    ],
  };
};

export const Route = createFileRoute('/students')({
  component: StudentsPage,
});

function StudentsPage() {
  const { activeSession, addNotification, activeMembership, memberships, currentUser, activeBranchId } = useGlobalStore();
  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const activeRole = activeMembership?.user_type || currentUser?.user_type || ROLES.TEACHER;
  const hasAdminOrExec =
    effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
    effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) ||
    activeRole === ROLES.SCHOOL_ADMIN ||
    activeRole === ROLES.SCHOOL_EXECUTIVE;
  const isTeacher =
    !hasAdminOrExec &&
    (effectiveRoles.length > 0
      ? effectiveRoles.includes(ROLES.TEACHER)
      : activeRole === ROLES.TEACHER);
  const canDelegateAccess = hasAdminOrExec;
  const [isDelegationOpen, setIsDelegationOpen] = React.useState(false);
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  React.useEffect(() => { document.title = t('page.students') + ' \u2013 VidyaFloww'; }, [t]);
  const [selectedStudentIndex, setSelectedStudentIndex] = React.useState<number | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = React.useState<boolean>(false);
  const [drawerTab, setDrawerTab] = React.useState<
    'overview' | 'academics' | 'fees' | 'scholarship' | 'history' | 'documents' | 'guardians'
  >('overview');
  const [copiedText, setCopiedText] = React.useState<string | null>(null);

  // Dynamic Dossier Fields Configuration State
  const [dossierFields, setDossierFields] = React.useState<DossierFieldConfig[]>(defaultDossierFields);
  const [isFieldConfigOpen, setIsFieldConfigOpen] = React.useState<boolean>(false);
  const [newFieldLabel, setNewFieldLabel] = React.useState<string>('');
  const [newFieldCategory, setNewFieldCategory] = React.useState<'personal' | 'family' | 'operations'>('personal');

  const handleToggleField = (key: string) => {
    setDossierFields((prev) =>
      prev.map((f) => (f.key === key ? { ...f, isVisible: !f.isVisible } : f))
    );
  };

  const handleAddCustomField = () => {
    if (!newFieldLabel.trim()) return;
    const cleanKey = 'custom_' + newFieldLabel.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
    if (dossierFields.some((f) => f.key === cleanKey)) {
      addNotification({
        title: 'Duplicate Field',
        description: 'A field with this name already exists.',
        type: 'warning',
      });
      return;
    }
    const newField: DossierFieldConfig = {
      key: cleanKey,
      label: newFieldLabel.trim(),
      category: newFieldCategory,
      isVisible: true,
      isCustom: true,
    };
    setDossierFields((prev) => [...prev, newField]);
    setNewFieldLabel('');
  };

  const handleDeleteCustomField = (key: string) => {
    setDossierFields((prev) => prev.filter((f) => f.key !== key));
  };

  const getFieldValue = (student: any, fieldKey: string) => {
    if (!student) return '—';
    if (fieldKey === 'classSection') return `${student.class || ''} (Sec ${student.section || 'A'})`;
    if (student[fieldKey] !== undefined && student[fieldKey] !== null && student[fieldKey] !== '') {
      return student[fieldKey];
    }
    return '—';
  };

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2000);
  };

  // ID Card Preview Modal State
  const [isIdCardModalOpen, setIsIdCardModalOpen] = React.useState<boolean>(false);
  const [idCardStudent] = React.useState<any>(null);

  // Export Modal State
  const [isExportModalOpen, setIsExportModalOpen] = React.useState<boolean>(false);
  const [exportFormat, setExportFormat] = React.useState<'xlsx' | 'zip' | 'bundle'>('bundle');
  const [namingPattern, setNamingPattern] = React.useState<'id-name' | 'roll-name' | 'name-id' | 'id-only' | 'custom'>('id-name');
  const [customColumnKey, setCustomColumnKey] = React.useState<string>('phone');
  const [isExporting, setIsExporting] = React.useState<boolean>(false);
  const [exportProgressText, setExportProgressText] = React.useState<string>('');

  // Enrolled active students dataset (Session-aware with rich dossier details)
  const allStudentsBySession: Record<string, any[]> = {
    '2026-2027': [
      {
        admNo: 'ADM-2026-001',
        name: 'Aditya Verma',
        avatarUrl: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=200&auto=format&fit=crop&q=80',
        class: 'Class 9',
        section: 'A',
        roll: '101',
        house: 'Red House',
        guardian: 'Rajesh Verma',
        motherName: 'Sunita Verma',
        phone: '+91 98765 43210',
        email: 'aditya.v@student.vidyafloww.edu',
        address: '402, Royal Greens, Sector 14, New Delhi',
        dob: '14 May 2011',
        bloodGroup: 'B+',
        status: 'Active',
        attendance: '98.2%',
        gpa: '3.92',
        rank: '#2 in Class',
        feeStatus: 'Paid',
        transport: 'Bus Route 4 (Stop #12)',
        medical: 'No known allergies',
        classTeacher: 'Dr. Rajesh Sharma',
        session: '2026–2027',
        idCardStatus: 'Issued & Active',
        idCardIssueDate: '12 Aug 2026',
        idCardBatch: 'IDC-2026-B1',
        examFormStatus: 'Forwarded to Board',
        examRollNo: 'CBSE-2026-994812',
        centerCode: 'DEL-CENTRAL-401',
        recentTestScores: [
          { subject: 'Mathematics', score: '98/100', grade: 'A1' },
          { subject: 'Science', score: '95/100', grade: 'A1' },
          { subject: 'English Core', score: '92/100', grade: 'A1' },
          { subject: 'Computer Applications', score: '99/100', grade: 'A1' },
          { subject: 'Social Science', score: '94/100', grade: 'A1' },
        ],
      },
      {
        admNo: 'ADM-2026-002',
        name: 'Priya Sharma',
        avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
        class: 'Class 9',
        section: 'A',
        roll: '102',
        house: 'Blue House',
        guardian: 'Sunita Sharma',
        motherName: 'Sunita Sharma',
        phone: '+91 98123 45678',
        email: 'priya.s@student.vidyafloww.edu',
        address: '11-B, Pocket C, Vasant Kunj, New Delhi',
        dob: '22 Aug 2011',
        bloodGroup: 'O+',
        status: 'Active',
        attendance: '95.4%',
        gpa: '3.88',
        rank: '#4 in Class',
        feeStatus: 'Paid',
        transport: 'Self (Parent Drop)',
        medical: 'Asthma (Inhaler with Infirmary)',
        classTeacher: 'Dr. Rajesh Sharma',
        session: '2026–2027',
        idCardStatus: 'Issued & Active',
        idCardIssueDate: '12 Aug 2026',
        idCardBatch: 'IDC-2026-B1',
        examFormStatus: 'LOC Verified (CBSE)',
        examRollNo: 'CBSE-2026-994813',
        centerCode: 'DEL-CENTRAL-401',
        recentTestScores: [
          { subject: 'Mathematics', score: '94/100', grade: 'A1' },
          { subject: 'Science', score: '96/100', grade: 'A1' },
          { subject: 'English Core', score: '95/100', grade: 'A1' },
          { subject: 'Computer Applications', score: '97/100', grade: 'A1' },
          { subject: 'Social Science', score: '91/100', grade: 'A1' },
        ],
      },
      {
        admNo: 'ADM-2026-003',
        name: 'Rahul Gupta',
        avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
        class: 'Class 9',
        section: 'B',
        roll: '103',
        house: 'Green House',
        guardian: 'Vikram Gupta',
        motherName: 'Meenakshi Gupta',
        phone: '+91 97654 32109',
        email: 'rahul.g@student.vidyafloww.edu',
        address: '88, Anand Lok, New Delhi',
        dob: '05 Jan 2011',
        bloodGroup: 'A+',
        status: 'Active',
        attendance: '91.0%',
        gpa: '3.45',
        rank: '#14 in Class',
        feeStatus: 'Paid',
        transport: 'Bus Route 2 (Stop #5)',
        medical: 'Nut allergy',
        classTeacher: 'Ms. Pooja Rao',
        session: '2026–2027',
        idCardStatus: 'Pending Print',
        idCardIssueDate: 'Queue #04',
        idCardBatch: 'IDC-2026-B2',
        examFormStatus: 'Pending Submission',
        examRollNo: 'DRAFT-LOC-103',
        centerCode: 'Unassigned',
        recentTestScores: [
          { subject: 'Mathematics', score: '82/100', grade: 'B1' },
          { subject: 'Science', score: '85/100', grade: 'A2' },
          { subject: 'English Core', score: '88/100', grade: 'A2' },
          { subject: 'Computer Applications', score: '90/100', grade: 'A2' },
          { subject: 'Social Science', score: '79/100', grade: 'B2' },
        ],
      },
      {
        admNo: 'ADM-2026-004',
        name: 'Kavya Nair',
        avatarUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=200&auto=format&fit=crop&q=80',
        class: 'Class 11-Com',
        section: 'A',
        roll: '201',
        house: 'Yellow House',
        guardian: 'Suresh Nair',
        motherName: 'Latha Nair',
        phone: '+91 99887 76655',
        email: 'kavya.n@student.vidyafloww.edu',
        address: '304, Palm Grove, Dwarka Sector 6, New Delhi',
        dob: '19 Nov 2009',
        bloodGroup: 'AB+',
        status: 'Active',
        attendance: '97.5%',
        gpa: '3.95',
        rank: '#1 in Commerce',
        feeStatus: 'Paid',
        transport: 'Bus Route 7 (Stop #3)',
        medical: 'None',
        classTeacher: 'Mr. Deepak Mishra',
        session: '2026–2027',
        idCardStatus: 'Application Received (New)',
        idCardIssueDate: 'Verification Stage',
        idCardBatch: 'IDC-2026-B2',
        examFormStatus: 'Admit Card Released',
        examRollNo: 'CBSE-2026-884021',
        centerCode: 'DEL-SOUTH-209',
        recentTestScores: [
          { subject: 'Accountancy', score: '99/100', grade: 'A1' },
          { subject: 'Business Studies', score: '98/100', grade: 'A1' },
          { subject: 'Economics', score: '97/100', grade: 'A1' },
          { subject: 'English Core', score: '95/100', grade: 'A1' },
          { subject: 'Applied Mathematics', score: '96/100', grade: 'A1' },
        ],
      },
      {
        admNo: 'ADM-2026-005',
        name: 'Ishaan Malhotra',
        avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&auto=format&fit=crop&q=80',
        class: 'Class 11-Sci',
        section: 'B',
        roll: '202',
        house: 'Red House',
        guardian: 'Anil Malhotra',
        motherName: 'Kiran Malhotra',
        phone: '+91 98234 56789',
        email: 'ishaan.m@student.vidyafloww.edu',
        address: '52, Shivalik Enclave, New Delhi',
        dob: '02 Feb 2009',
        bloodGroup: 'O-',
        status: 'Active',
        attendance: '94.0%',
        gpa: '3.70',
        rank: '#8 in Science',
        feeStatus: 'Paid',
        transport: 'Bus Route 9 (Stop #1)',
        medical: 'Spectacles (-2.5D)',
        classTeacher: 'Dr. Rajesh Sharma',
        session: '2026–2027',
        idCardStatus: 'Issued & Active',
        idCardIssueDate: '15 Aug 2026',
        idCardBatch: 'IDC-2026-B1',
        examFormStatus: 'Forwarded to Board',
        examRollNo: 'CBSE-2026-884022',
        centerCode: 'DEL-SOUTH-209',
        recentTestScores: [
          { subject: 'Physics', score: '91/100', grade: 'A1' },
          { subject: 'Chemistry', score: '88/100', grade: 'A2' },
          { subject: 'Mathematics', score: '93/100', grade: 'A1' },
          { subject: 'Computer Science', score: '95/100', grade: 'A1' },
          { subject: 'English Core', score: '90/100', grade: 'A2' },
        ],
      },
      {
        admNo: 'ADM-2026-006',
        name: 'Sneha Rao',
        avatarUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&auto=format&fit=crop&q=80',
        class: 'Class 10',
        section: 'A',
        roll: '108',
        house: 'Blue House',
        guardian: 'Mahesh Rao',
        motherName: 'Deepa Rao',
        phone: '+91 97711 22334',
        email: 'sneha.r@student.vidyafloww.edu',
        address: 'B-14, Mayur Vihar Phase 1, New Delhi',
        dob: '12 Jul 2010',
        bloodGroup: 'B-',
        status: 'Active',
        attendance: '96.2%',
        gpa: '3.81',
        rank: '#5 in Class',
        feeStatus: 'Paid',
        transport: 'Metro Pass / Self',
        medical: 'None',
        classTeacher: 'Mr. Arvind Gupta',
        session: '2026–2027',
        idCardStatus: 'Re-issue Requested',
        idCardIssueDate: 'Replacement Pending',
        idCardBatch: 'IDC-2026-RE',
        examFormStatus: 'LOC Verified (CBSE)',
        examRollNo: 'CBSE-2026-773908',
        centerCode: 'DEL-EAST-114',
        recentTestScores: [
          { subject: 'Mathematics', score: '95/100', grade: 'A1' },
          { subject: 'Science', score: '93/100', grade: 'A1' },
          { subject: 'English Core', score: '96/100', grade: 'A1' },
          { subject: 'Information Tech', score: '98/100', grade: 'A1' },
          { subject: 'Social Science', score: '92/100', grade: 'A1' },
        ],
      },
      {
        admNo: 'ADM-2026-007',
        name: 'Vikram Mehta',
        avatarUrl: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=200&auto=format&fit=crop&q=80',
        class: 'Class 12-Com',
        section: 'A',
        roll: '304',
        house: 'Green House',
        guardian: 'Deepak Mehta',
        motherName: 'Anju Mehta',
        phone: '+91 98345 67890',
        email: 'vikram.m@student.vidyafloww.edu',
        address: '77, Greater Kailash 2, New Delhi',
        dob: '30 Sep 2008',
        bloodGroup: 'A-',
        status: 'Active',
        attendance: '92.8%',
        gpa: '3.62',
        rank: '#11 in Commerce',
        feeStatus: 'Paid',
        transport: 'Self (Two-Wheeler)',
        medical: 'None',
        classTeacher: 'Mrs. S. Joshi',
        session: '2026–2027',
        idCardStatus: 'Issued & Active',
        idCardIssueDate: '10 Aug 2026',
        idCardBatch: 'IDC-2026-B1',
        examFormStatus: 'Admit Card Released',
        examRollNo: 'CBSE-2026-662904',
        centerCode: 'DEL-CENTRAL-401',
        recentTestScores: [
          { subject: 'Accountancy', score: '88/100', grade: 'A2' },
          { subject: 'Business Studies', score: '91/100', grade: 'A1' },
          { subject: 'Economics', score: '87/100', grade: 'A2' },
          { subject: 'English Core', score: '90/100', grade: 'A2' },
          { subject: 'Informatics Practices', score: '94/100', grade: 'A1' },
        ],
      },
      {
        admNo: 'ADM-2026-008',
        name: 'Ananya Deshmukh',
        avatarUrl: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&auto=format&fit=crop&q=80',
        class: 'Class 12-Sci',
        section: 'A',
        roll: '305',
        house: 'Yellow House',
        guardian: 'Sanjay Deshmukh',
        motherName: 'Rekha Deshmukh',
        phone: '+91 98456 78901',
        email: 'ananya.d@student.vidyafloww.edu',
        address: 'C-9, Hauz Khas Enclave, New Delhi',
        dob: '18 Dec 2008',
        bloodGroup: 'AB-',
        status: 'Active',
        attendance: '99.1%',
        gpa: '3.98',
        rank: '#1 in School',
        feeStatus: 'Paid',
        transport: 'Bus Route 1 (Stop #4)',
        medical: 'None',
        classTeacher: 'Coach Vikram Singh',
        session: '2026–2027',
        idCardStatus: 'Issued & Active',
        idCardIssueDate: '10 Aug 2026',
        idCardBatch: 'IDC-2026-B1',
        examFormStatus: 'Admit Card Released',
        examRollNo: 'CBSE-2026-662905',
        centerCode: 'DEL-CENTRAL-401',
        recentTestScores: [
          { subject: 'Physics', score: '99/100', grade: 'A1' },
          { subject: 'Chemistry', score: '98/100', grade: 'A1' },
          { subject: 'Mathematics', score: '100/100', grade: 'A1' },
          { subject: 'Computer Science', score: '100/100', grade: 'A1' },
          { subject: 'English Core', score: '98/100', grade: 'A1' },
        ],
      },
    ],
    '2025-2026': [
      {
        admNo: 'ADM-2025-012',
        name: 'Rohan Sen',
        avatarUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=200&auto=format&fit=crop&q=80',
        class: 'Class 10',
        section: 'A',
        roll: '112',
        house: 'Red House',
        guardian: 'Arun Sen',
        motherName: 'Shalini Sen',
        phone: '+91 98111 22233',
        email: 'rohan.s@student.vidyafloww.edu',
        address: '104, Golf Links, New Delhi',
        dob: '10 Mar 2010',
        bloodGroup: 'B+',
        status: 'Archived',
        attendance: '94.5%',
        gpa: '3.75',
        rank: '#7 in Class',
        feeStatus: 'Paid',
        transport: 'Bus Route 3',
        medical: 'None',
        classTeacher: 'Dr. Rajesh Sharma',
        session: '2025–2026',
      },
      {
        admNo: 'ADM-2025-045',
        name: 'Tanvi Joshi',
        avatarUrl: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=200&auto=format&fit=crop&q=80',
        class: 'Class 11-Com',
        section: 'B',
        roll: '215',
        house: 'Blue House',
        guardian: 'Vikas Joshi',
        motherName: 'Geeta Joshi',
        phone: '+91 98222 33344',
        email: 'tanvi.j@student.vidyafloww.edu',
        address: '45, Defence Colony, New Delhi',
        dob: '25 Jun 2009',
        bloodGroup: 'O+',
        status: 'Archived',
        attendance: '96.0%',
        gpa: '3.89',
        rank: '#3 in Commerce',
        feeStatus: 'Paid',
        transport: 'Self Drop',
        medical: 'None',
        classTeacher: 'Mrs. S. Joshi',
        session: '2025–2026',
      },
      {
        admNo: 'ADM-2025-078',
        name: 'Karan Singhal',
        avatarUrl: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=200&auto=format&fit=crop&q=80',
        class: 'Class 12-Sci',
        section: 'A',
        roll: '310',
        house: 'Green House',
        guardian: 'Rajesh Singhal',
        motherName: 'Poonam Singhal',
        phone: '+91 98333 44455',
        email: 'karan.s@student.vidyafloww.edu',
        address: '12, Sundar Nagar, New Delhi',
        dob: '14 Jan 2008',
        bloodGroup: 'A+',
        status: 'Archived',
        attendance: '93.2%',
        gpa: '3.65',
        rank: '#9 in Science',
        feeStatus: 'Paid',
        transport: 'Bus Route 6',
        medical: 'None',
        classTeacher: 'Dr. Rajesh Sharma',
        session: '2025–2026',
      },
    ],
    '2024-2025': [
      {
        admNo: 'ADM-2024-009',
        name: 'Meera Iyer',
        avatarUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=200&auto=format&fit=crop&q=80',
        class: 'Class 12-Hum',
        section: 'A',
        roll: '301',
        house: 'Yellow House',
        guardian: 'K. Iyer',
        motherName: 'Radha Iyer',
        phone: '+91 98444 55566',
        email: 'meera.i@student.vidyafloww.edu',
        address: '9, Chanakyapuri, New Delhi',
        dob: '08 Aug 2007',
        bloodGroup: 'B+',
        status: 'Archived',
        attendance: '95.8%',
        gpa: '3.91',
        rank: '#1 in Humanities',
        feeStatus: 'Paid',
        transport: 'Self',
        medical: 'None',
        classTeacher: 'Ms. Pooja Rao',
        session: '2024–2025',
      },
      {
        admNo: 'ADM-2024-034',
        name: 'Devendra Chouhan',
        avatarUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=200&auto=format&fit=crop&q=80',
        class: 'Class 12-Sci',
        section: 'B',
        roll: '318',
        house: 'Red House',
        guardian: 'N. Chouhan',
        motherName: 'Suman Chouhan',
        phone: '+91 98555 66677',
        email: 'devendra.c@student.vidyafloww.edu',
        address: '61, Civil Lines, New Delhi',
        dob: '11 Nov 2007',
        bloodGroup: 'O+',
        status: 'Archived',
        attendance: '91.4%',
        gpa: '3.50',
        rank: '#15 in Science',
        feeStatus: 'Paid',
        transport: 'Bus Route 8',
        medical: 'None',
        classTeacher: 'Mr. Arvind Gupta',
        session: '2024–2025',
      },
    ],
  };

  // Enrolled students state by Academic Session
  const [enrolledStudentsMap, setEnrolledStudentsMap] = React.useState<Record<string, any[]>>(allStudentsBySession);
  const currentEnrolledList = enrolledStudentsMap[activeSession] || enrolledStudentsMap['2026-2027'] || [];

  // Sync Student 360 directory from Django backend (/api/v1/students/)
  const loadStudents = React.useCallback(async () => {
    try {
      const res = await apiClient.get(API_ENDPOINTS.STUDENTS.LIST, {
        params: { session: activeSession },
      });
      const rows = extractApiList<{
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
      }>(res);
      const mapped = rows.map((r) => {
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
      });
      setEnrolledStudentsMap((prev) => ({ ...prev, [activeSession]: mapped }));
    } catch {
      // Keep current list on transient network error
    }
  }, [activeSession, activeBranchId, activeMembership?.id, activeMembership?.school_id]);

  React.useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  // URL Deep-linking Handler (e.g. /students?student=ADM-2026-001&tab=scholarship)
  const hasProcessedDeepLinkRef = React.useRef(false);
  React.useEffect(() => {
    if (typeof window === 'undefined' || hasProcessedDeepLinkRef.current) return;
    const urlParams = new URLSearchParams(window.location.search);
    const studentQuery = urlParams.get('student') || urlParams.get('search') || urlParams.get('name');
    const requestedTab = urlParams.get('tab');

    if (studentQuery && currentEnrolledList.length > 0) {
      hasProcessedDeepLinkRef.current = true;
      const q = studentQuery.toLowerCase().trim();
      const matchedIdx = currentEnrolledList.findIndex(
        (s) =>
          s.admNo?.toLowerCase() === q ||
          s.admNo?.replace('-00', '-084').toLowerCase() === q ||
          s.admNo?.replace('-084', '-00').toLowerCase() === q ||
          s.name?.toLowerCase().includes(q)
      );

      if (matchedIdx >= 0) {
        setSelectedStudentIndex(matchedIdx);
        if (requestedTab) {
          const tabLower = requestedTab.toLowerCase();
          if (!isTeacher && tabLower.startsWith('scholarship')) setDrawerTab('scholarship');
          else if (!isTeacher && tabLower.startsWith('fee')) setDrawerTab('fees');
          else if (tabLower.startsWith('academic')) setDrawerTab('academics');
          else if (tabLower.startsWith('over')) setDrawerTab('overview');
        }
        setIsDrawerOpen(true);
      }
    }
  }, [currentEnrolledList, isTeacher]);

  // Certificate Modal State (TC, Character, Bonafide)
  const [isCertificateModalOpen, setIsCertificateModalOpen] = React.useState<boolean>(false);
  const [certificateType] = React.useState<'tc' | 'character' | 'bonafide'>('tc');
  const [certificateStudent] = React.useState<any>(null);
  const [tcReason, setTcReason] = React.useState<string>('Parent Relocation');
  const [destinationSchool, setDestinationSchool] = React.useState<string>('');

  const [isEditingStudent, setIsEditingStudent] = React.useState<boolean>(false);
  const [studentFormData, setStudentFormData] = React.useState<any>(null);
  const avatarFileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Longitudinal History, Scoped Documents, Guardians & Lifecycle Actions state
  const [historyEvents, setHistoryEvents] = React.useState<any[]>([]);
  const [historyEnrollments, setHistoryEnrollments] = React.useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = React.useState(false);
  const [remarkText, setRemarkText] = React.useState('');
  const [remarkType, setRemarkType] = React.useState<'REMARK' | 'DISCIPLINE_NOTE'>('REMARK');
  const [remarkSaving, setRemarkSaving] = React.useState(false);

  const [studentDocs, setStudentDocs] = React.useState<any[]>([]);
  const [docsLoading, setDocsLoading] = React.useState(false);
  const [docTitle, setDocTitle] = React.useState('');
  const [docCategory, setDocCategory] = React.useState('Identity KYC');
  const [docConfidential, setDocConfidential] = React.useState(false);
  const [docFile, setDocFile] = React.useState<File | null>(null);
  const [docUploading, setDocUploading] = React.useState(false);

  const [studentGuardians, setStudentGuardians] = React.useState<any[]>([]);
  const [guardiansLoading, setGuardiansLoading] = React.useState(false);
  const [guardianForm, setGuardianForm] = React.useState({
    id: '',
    full_name: '',
    relationship: 'father',
    phone: '',
    email: '',
    occupation: '',
    is_primary_contact: false,
    is_emergency_contact: true,
  });
  const [guardianSaving, setGuardianSaving] = React.useState(false);

  const [academicSessionsList, setAcademicSessionsList] = React.useState<any[]>([]);
  const [academicClassesList, setAcademicClassesList] = React.useState<any[]>([]);
  const [promoteForm, setPromoteForm] = React.useState({
    target_session_id: '',
    target_grade_class_id: '',
    target_section_id: '',
    new_roll_number: '',
    remarks: '',
  });
  const [showPromotePanel, setShowPromotePanel] = React.useState(false);
  const [lifecycleConfirm, setLifecycleConfirm] = React.useState<'withdraw' | 'readmit' | null>(null);
  const [lifecycleReason, setLifecycleReason] = React.useState('');
  const [lifecycleBusy, setLifecycleBusy] = React.useState(false);

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          const resultStr = event.target.result as string;
          setStudentFormData((prev: any) => ({
            ...(prev || activeStudent || {}),
            avatarUrl: resultStr,
          }));
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const activeStudent =
    selectedStudentIndex !== null && selectedStudentIndex >= 0 && selectedStudentIndex < currentEnrolledList.length
      ? currentEnrolledList[selectedStudentIndex]
      : null;

  const activeStudentId =
    activeStudent?.id && String(activeStudent.id).includes('-') ? String(activeStudent.id) : null;

  const loadStudentHistory = React.useCallback(async (studentId: string) => {
    setHistoryLoading(true);
    try {
      const res = await apiClient.get<{ events?: any[]; results?: any[]; enrollments?: any[] }>(
        `/students/${studentId}/history/`,
      );
      setHistoryEvents(res.data?.events ?? res.data?.results ?? []);
      setHistoryEnrollments(res.data?.enrollments ?? []);
    } catch {
      setHistoryEvents([]);
      setHistoryEnrollments([]);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const loadStudentDocuments = React.useCallback(async (studentId: string) => {
    setDocsLoading(true);
    try {
      const res = await apiClient.get(`/students/${studentId}/documents/`);
      setStudentDocs(extractApiList<any>(res));
    } catch {
      setStudentDocs([]);
    } finally {
      setDocsLoading(false);
    }
  }, []);

  const loadStudentGuardians = React.useCallback(async (studentId: string) => {
    setGuardiansLoading(true);
    try {
      const res = await apiClient.get(`/students/${studentId}/guardians/`);
      setStudentGuardians(extractApiList<any>(res));
    } catch {
      setStudentGuardians([]);
    } finally {
      setGuardiansLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!isDrawerOpen || !activeStudentId) return;
    if (drawerTab === 'history') {
      void loadStudentHistory(activeStudentId);
      if (academicSessionsList.length === 0) {
        apiClient
          .get(API_ENDPOINTS.ACADEMICS.SESSIONS)
          .then((res) => setAcademicSessionsList(extractApiList<any>(res)))
          .catch(() => {});
      }
      if (academicClassesList.length === 0) {
        apiClient
          .get(API_ENDPOINTS.ACADEMICS.CLASSES)
          .then((res) => setAcademicClassesList(extractApiList<any>(res)))
          .catch(() => {});
      }
    } else if (drawerTab === 'documents') {
      void loadStudentDocuments(activeStudentId);
    } else if (drawerTab === 'guardians') {
      void loadStudentGuardians(activeStudentId);
    }
  }, [
    isDrawerOpen,
    activeStudentId,
    drawerTab,
    loadStudentHistory,
    loadStudentDocuments,
    loadStudentGuardians,
    academicSessionsList.length,
    academicClassesList.length,
  ]);

  const handleAddRemark = async () => {
    if (!activeStudentId || !remarkText.trim()) return;
    setRemarkSaving(true);
    try {
      await apiClient.post(`/students/${activeStudentId}/history/`, {
        event_type: remarkType,
        reason: remarkText.trim(),
      });
      setRemarkText('');
      await loadStudentHistory(activeStudentId);
      addNotification({
        title: isHindi ? 'टिप्पणी दर्ज हुई' : 'Timeline Entry Added',
        description: isHindi ? 'छात्र इतिहास में नई टिप्पणी सहेजी गई।' : 'Saved to student longitudinal timeline.',
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'त्रुटि' : 'Failed',
        description: err instanceof Error ? err.message : 'Unable to save timeline remark.',
        type: 'error',
      });
    } finally {
      setRemarkSaving(false);
    }
  };

  const handleUploadStudentDoc = async () => {
    if (!activeStudentId || !docFile) return;
    setDocUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', docFile);
      formData.append('title', docTitle.trim() || docFile.name);
      formData.append('document_category', docCategory);
      formData.append('is_confidential', String(docConfidential));
      await apiClient.post(`/students/${activeStudentId}/documents/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setDocFile(null);
      setDocTitle('');
      setDocConfidential(false);
      await loadStudentDocuments(activeStudentId);
      addNotification({
        title: isHindi ? 'दस्तावेज़ अपलोड हुआ' : 'Document Uploaded',
        description: isHindi ? 'छात्र दस्तावेज़ सुरक्षित रूप से सहेजा गया।' : 'Document saved to student dossier.',
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'अपलोड विफल' : 'Upload Failed',
        description: err instanceof Error ? err.message : 'Unable to upload document.',
        type: 'error',
      });
    } finally {
      setDocUploading(false);
    }
  };

  const handleDownloadStoredDoc = async (doc: any) => {
    try {
      const downloadUrl =
        doc.download?.mode === 'presigned_url' && doc.download?.url
          ? doc.download.url
          : `/storage/files/${doc.id}/download/`;
      if (doc.download?.mode === 'presigned_url' && doc.download?.url) {
        window.open(downloadUrl, '_blank', 'noopener,noreferrer');
        return;
      }
      const res = await apiClient.get(downloadUrl, { responseType: 'blob' });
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

  const handleSaveGuardian = async () => {
    if (!activeStudentId || !guardianForm.full_name.trim() || !guardianForm.phone.trim()) return;
    setGuardianSaving(true);
    try {
      if (guardianForm.id) {
        await apiClient.patch(`/students/${activeStudentId}/guardians/`, {
          guardian_id: guardianForm.id,
          full_name: guardianForm.full_name.trim(),
          relationship: guardianForm.relationship,
          phone: guardianForm.phone.trim(),
          email: guardianForm.email.trim(),
          occupation: guardianForm.occupation.trim(),
          is_primary_contact: guardianForm.is_primary_contact,
          is_emergency_contact: guardianForm.is_emergency_contact,
        });
      } else {
        await apiClient.post(`/students/${activeStudentId}/guardians/`, {
          full_name: guardianForm.full_name.trim(),
          relationship: guardianForm.relationship,
          phone: guardianForm.phone.trim(),
          email: guardianForm.email.trim(),
          occupation: guardianForm.occupation.trim(),
          is_primary_contact: guardianForm.is_primary_contact,
          is_emergency_contact: guardianForm.is_emergency_contact,
        });
      }
      setGuardianForm({
        id: '',
        full_name: '',
        relationship: 'father',
        phone: '',
        email: '',
        occupation: '',
        is_primary_contact: false,
        is_emergency_contact: true,
      });
      await Promise.all([loadStudentGuardians(activeStudentId), loadStudents()]);
      addNotification({
        title: isHindi ? 'अभिभावक सहेजे गए' : 'Guardian Saved',
        description: isHindi ? 'अभिभावक संपर्क विवरण अपडेट हो गए।' : 'Guardian contact directory updated.',
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'त्रुटि' : 'Save Failed',
        description: err instanceof Error ? err.message : 'Unable to save guardian.',
        type: 'error',
      });
    } finally {
      setGuardianSaving(false);
    }
  };

  const handlePromoteStudent = async () => {
    if (!activeStudentId || !promoteForm.target_session_id || !promoteForm.target_grade_class_id) return;
    setLifecycleBusy(true);
    try {
      await apiClient.post(API_ENDPOINTS.STUDENTS.PROMOTE(activeStudentId), {
        target_session_id: promoteForm.target_session_id,
        target_grade_class_id: promoteForm.target_grade_class_id,
        target_section_id: promoteForm.target_section_id || null,
        new_roll_number: promoteForm.new_roll_number.trim(),
        remarks: promoteForm.remarks.trim(),
      });
      setShowPromotePanel(false);
      setPromoteForm({
        target_session_id: '',
        target_grade_class_id: '',
        target_section_id: '',
        new_roll_number: '',
        remarks: '',
      });
      await Promise.all([loadStudents(), loadStudentHistory(activeStudentId)]);
      addNotification({
        title: isHindi ? 'छात्र पदोन्नत हुआ' : 'Student Promoted',
        description: isHindi ? 'नए सत्र में नामांकन सफलतापूर्वक सहेजा गया।' : 'Promoted to selected academic session.',
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'पदोन्नति विफल' : 'Promotion Failed',
        description: err instanceof Error ? err.message : 'Unable to promote student.',
        type: 'error',
      });
    } finally {
      setLifecycleBusy(false);
    }
  };

  const handleLifecycleConfirm = async () => {
    if (!activeStudentId || !lifecycleConfirm) return;
    setLifecycleBusy(true);
    try {
      const endpoint =
        lifecycleConfirm === 'withdraw'
          ? API_ENDPOINTS.STUDENTS.WITHDRAW(activeStudentId)
          : API_ENDPOINTS.STUDENTS.READMIT(activeStudentId);
      await apiClient.post(endpoint, { reason: lifecycleReason.trim() });
      setLifecycleConfirm(null);
      setLifecycleReason('');
      await Promise.all([loadStudents(), loadStudentHistory(activeStudentId)]);
      addNotification({
        title:
          lifecycleConfirm === 'withdraw'
            ? isHindi
              ? 'छात्र निकास दर्ज'
              : 'Student Withdrawn'
            : isHindi
              ? 'छात्र पुनः प्रवेशित'
              : 'Student Re-Admitted',
        description: isHindi ? 'छात्र स्थिति अपडेट हो गई।' : 'Student lifecycle status updated.',
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'कार्रवाई विफल' : 'Action Failed',
        description: err instanceof Error ? err.message : 'Unable to update student lifecycle status.',
        type: 'error',
      });
    } finally {
      setLifecycleBusy(false);
    }
  };

  const handleStartEdit = () => {
    if (activeStudent) {
      setStudentFormData({
        ...activeStudent,
        classSection: `${activeStudent.class || ''} (Sec ${activeStudent.section || 'A'})`,
      });
      setIsEditingStudent(true);
    }
  };

  const handleCancelEdit = () => {
    setIsEditingStudent(false);
    setStudentFormData(null);
  };

  const handleSaveStudent = async () => {
    if (!studentFormData || selectedStudentIndex === null) return;
    if (studentFormData.id && String(studentFormData.id).includes('-')) {
      try {
        await apiClient.patch(API_ENDPOINTS.STUDENTS.DETAIL(String(studentFormData.id)), {
          full_name: studentFormData.name,
          primary_guardian_name: studentFormData.guardian,
          mother_name: studentFormData.motherName,
          guardian_phone: studentFormData.phone,
          guardian_email: studentFormData.email,
          address: studentFormData.address,
          house_name: studentFormData.house,
        });
        await loadStudents();
        addNotification({
          title: 'Student Profile Updated',
          description: `Changes saved for ${studentFormData.name}.`,
          type: 'success',
        });
      } catch (err) {
        addNotification({
          title: 'Save Failed',
          description: err instanceof Error ? err.message : 'Unable to save student changes.',
          type: 'error',
        });
        return;
      }
    } else {
      const updatedList = [...currentEnrolledList];
      updatedList[selectedStudentIndex] = { ...studentFormData };
      setEnrolledStudentsMap((prev) => ({
        ...prev,
        [activeSession]: updatedList,
      }));
      addNotification({
        title: 'Student Profile Updated',
        description: `Changes saved for ${studentFormData.name}.`,
        type: 'success',
      });
    }
    setIsEditingStudent(false);
    setStudentFormData(null);
  };

  const handlePrevStudent = () => {
    if (selectedStudentIndex !== null && selectedStudentIndex > 0) {
      setIsEditingStudent(false);
      setStudentFormData(null);
      setSelectedStudentIndex(selectedStudentIndex - 1);
    }
  };

  const handleNextStudent = () => {
    if (selectedStudentIndex !== null && selectedStudentIndex < currentEnrolledList.length - 1) {
      setIsEditingStudent(false);
      setStudentFormData(null);
      setSelectedStudentIndex(selectedStudentIndex + 1);
    }
  };

  const openStudentDrawer = (student: any) => {
    const idx = currentEnrolledList.findIndex((s) => s.admNo === student.admNo);
    setSelectedStudentIndex(idx >= 0 ? idx : 0);
    setIsEditingStudent(false);
    setStudentFormData(null);
    setIsDrawerOpen(true);
  };

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isDrawerOpen || isEditingStudent) return;
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') handlePrevStudent();
      if (e.key === 'ArrowRight') handleNextStudent();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen, isEditingStudent, selectedStudentIndex, currentEnrolledList.length]);

  // Photo Naming Template Generator
  const getFormattedPhotoName = (student: any) => {
    const sanitize = (str: string) => String(str || '').replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanName = sanitize(student.name);
    const cleanAdmNo = sanitize(student.admNo);
    const cleanRoll = sanitize(student.roll || '0');

    switch (namingPattern) {
      case 'id-name':
        return `${cleanAdmNo}-${cleanName}.jpg`;
      case 'roll-name':
        return `${cleanRoll}_${cleanName}.jpg`;
      case 'name-id':
        return `${cleanName}_${cleanAdmNo}.jpg`;
      case 'id-only':
        return `${cleanAdmNo}.jpg`;
      case 'custom': {
        const val = sanitize(student[customColumnKey] || 'record');
        return `${val}-${cleanName}.jpg`;
      }
      default:
        return `${cleanAdmNo}-${cleanName}.jpg`;
    }
  };

  // Helper to generate Canvas-based 19.5:25 Photo Blob
  const createPhotoBlob = async (student: any): Promise<Blob> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 390;
        canvas.height = 500; // 19.5 : 25 ratio
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((blob) => resolve(blob || new Blob([])), 'image/jpeg', 0.92);
        } else {
          resolve(new Blob([]));
        }
      };
      img.onerror = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 390;
        canvas.height = 500;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = '#ea580c';
          ctx.beginPath();
          ctx.arc(195, 200, 90, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 64px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const initials = student.name.split(' ').map((n: string) => n[0]).join('');
          ctx.fillText(initials, 195, 200);

          ctx.font = 'bold 24px sans-serif';
          ctx.fillText(student.name, 195, 340);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '20px monospace';
          ctx.fillText(student.admNo, 195, 380);
          canvas.toBlob((blob) => resolve(blob || new Blob([])), 'image/jpeg', 0.92);
        } else {
          resolve(new Blob([]));
        }
      };
      img.src = student.avatarUrl;
    });
  };

  // Generate Excel Spreadsheet (.xlsx compatible XML)
  const generateXlsxSpreadsheet = (students: any[]) => {
    let xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF" ss:Size="11"/>
   <Interior ss:Color="#EA580C" ss:Pattern="Solid"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
  </Style>
  <Style ss:ID="Data">
   <Font ss:Size="10"/>
   <Alignment ss:Vertical="Center"/>
  </Style>
  <Style ss:ID="Mono">
   <Font ss:FontName="Courier New" ss:Bold="1" ss:Color="#0369A1" ss:Size="10"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${escapeHtml(`Students Roster ${activeSession}`)}">
  <Table ss:DefaultRowHeight="24">
   <Column ss:Width="160"/>
   <Column ss:Width="120"/>
   <Column ss:Width="150"/>
   <Column ss:Width="90"/>
   <Column ss:Width="70"/>
   <Column ss:Width="80"/>
   <Column ss:Width="100"/>
   <Column ss:Width="130"/>
   <Column ss:Width="140"/>
   <Column ss:Width="180"/>
   <Column ss:Width="90"/>
   <Column ss:Width="70"/>
   <Column ss:Width="80"/>
   <Column ss:Width="220"/>
   <Row ss:Height="28">
    <Cell ss:StyleID="Header"><Data ss:Type="String">Photo Filename (19.5x25)</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">${escapeHtml(t('col.admNo'))}</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">${escapeHtml(t('col.studentName'))}</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Class</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Section</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Roll No</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">House</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Guardian Name</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Guardian Phone</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Student Email</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">${escapeHtml(t('nav.attendance'))}</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">GPA</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Blood Group</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Residential Address</Data></Cell>
   </Row>`;

    students.forEach((s) => {
      const photoName = getFormattedPhotoName(s);
      xml += `
   <Row>
    <Cell ss:StyleID="Mono"><Data ss:Type="String">${escapeHtml(photoName)}</Data></Cell>
    <Cell ss:StyleID="Mono"><Data ss:Type="String">${escapeHtml(s.admNo)}</Data></Cell>
    <Cell ss:StyleID="Data"><Data ss:Type="String">${escapeHtml(s.name)}</Data></Cell>
    <Cell ss:StyleID="Data"><Data ss:Type="String">${escapeHtml(s.class)}</Data></Cell>
    <Cell ss:StyleID="Data"><Data ss:Type="String">${escapeHtml(s.section || 'A')}</Data></Cell>
    <Cell ss:StyleID="Data"><Data ss:Type="String">${escapeHtml(s.roll || '-')}</Data></Cell>
    <Cell ss:StyleID="Data"><Data ss:Type="String">${escapeHtml(s.house || 'Unassigned')}</Data></Cell>
    <Cell ss:StyleID="Data"><Data ss:Type="String">${escapeHtml(s.guardian || '')}</Data></Cell>
    <Cell ss:StyleID="Mono"><Data ss:Type="String">${escapeHtml(s.phone || '')}</Data></Cell>
    <Cell ss:StyleID="Data"><Data ss:Type="String">${escapeHtml(s.email || '')}</Data></Cell>
    <Cell ss:StyleID="Data"><Data ss:Type="String">${escapeHtml(s.attendance || 'N/A')}</Data></Cell>
    <Cell ss:StyleID="Data"><Data ss:Type="String">${escapeHtml(s.gpa || 'N/A')}</Data></Cell>
    <Cell ss:StyleID="Data"><Data ss:Type="String">${escapeHtml(s.bloodGroup || 'O+')}</Data></Cell>
    <Cell ss:StyleID="Data"><Data ss:Type="String">${escapeHtml(s.address || '')}</Data></Cell>
   </Row>`;
    });

    xml += `
  </Table>
 </Worksheet>
</Workbook>`;
    return new Blob([xml], { type: 'application/vnd.ms-excel' });
  };

  // Main Export Handler
  const handleExecuteExport = async () => {
    setIsExporting(true);
    setExportProgressText('Preparing student dossier & assets...');

    try {
      const targetList = currentEnrolledList;

      if (exportFormat === 'xlsx') {
        setExportProgressText('Generating formatted Excel spreadsheet...');
        const blob = generateXlsxSpreadsheet(targetList);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `VidyaFloww_Students_${activeSession.replace(/[^a-zA-Z0-9]/g, '_')}_Roster.xlsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } else if (exportFormat === 'zip') {
        setExportProgressText(`Packaging ${targetList.length} student photos in 19.5:25 ratio...`);
        const zip = new JSZip();
        const photosFolder = zip.folder(`student_photos_${activeSession.replace(/[^a-zA-Z0-9]/g, '_')}`);

        for (let i = 0; i < targetList.length; i++) {
          const student = targetList[i];
          setExportProgressText(`Packing photo ${i + 1} of ${targetList.length} (${student.name})...`);
          const filename = getFormattedPhotoName(student);
          const photoBlob = await createPhotoBlob(student);
          photosFolder?.file(filename, photoBlob);
        }

        setExportProgressText('Compressing ZIP archive...');
        const content = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(content);
        const a = document.createElement('a');
        a.href = url;
        a.download = `VidyaFloww_Student_Photos_${activeSession.replace(/[^a-zA-Z0-9]/g, '_')}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } else if (exportFormat === 'bundle') {
        setExportProgressText(`Building complete package (Excel Roster + ${targetList.length} Photos in 19.5:25 ratio)...`);
        const zip = new JSZip();

        const xlsxBlob = generateXlsxSpreadsheet(targetList);
        zip.file(`Students_Master_Roster_${activeSession.replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`, xlsxBlob);

        const photosFolder = zip.folder('student_photos_19.5x25');
        for (let i = 0; i < targetList.length; i++) {
          const student = targetList[i];
          setExportProgressText(`Processing photo ${i + 1} of ${targetList.length} (${student.name})...`);
          const filename = getFormattedPhotoName(student);
          const photoBlob = await createPhotoBlob(student);
          photosFolder?.file(filename, photoBlob);
        }

        setExportProgressText('Finalizing bundled archive...');
        const content = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(content);
        const a = document.createElement('a');
        a.href = url;
        a.download = `VidyaFloww_Complete_Student_Bundle_${activeSession.replace(/[^a-zA-Z0-9]/g, '_')}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }

      setExportProgressText('Export completed successfully!');
      setTimeout(() => {
        setIsExporting(false);
        setIsExportModalOpen(false);
        setExportProgressText('');
      }, 800);
    } catch (err) {
      console.error('Export failed', err);
      addNotification({
        title: 'Export Failed',
        description: 'Export failed. Please check permissions and retry.',
        type: 'error',
      });
      setIsExporting(false);
      setExportProgressText('');
    }
  };


  // Main Students Master Table Columns
  const enrolledStudentColumns = [
    {
      header: isHindi ? 'फोटो' : 'Photo',
      accessorKey: 'photo',
      sortable: false,
      cell: (r: any) => (
        <div className="flex items-center justify-start">
          <div
            onClick={() => openStudentDrawer(r)}
            className="relative overflow-hidden rounded-md border border-border/80 shadow-xs w-10 h-[50px] shrink-0 bg-muted flex items-center justify-center cursor-pointer group hover:border-foreground/40 hover:shadow-sm transition-all"
            title={isHindi ? "360° स्टूडेंट प्रोफाइल देखें" : "Click to view 360° student profile"}
          >
            {r.avatarUrl ? (
              <>
                <img
                  src={r.avatarUrl}
                  alt={r.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  onError={(e: any) => {
                    e.target.style.display = 'none';
                    if (e.target.nextSibling) e.target.nextSibling.style.display = 'flex';
                  }}
                />
                <div
                  className="w-full h-full bg-primary/10 text-primary font-black text-xs hidden items-center justify-center border border-primary/20"
                >
                  {String(r.name || 'ST').split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                </div>
              </>
            ) : (
              <div className="w-full h-full bg-primary/10 text-primary font-black text-xs flex items-center justify-center border border-primary/20">
                {String(r.name || 'ST').split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
              </div>
            )}
          </div>
        </div>
      ),
    },
    {
      header: t('col.studentName'),
      accessorKey: 'name',
      cell: (r: any) => (
        <button
          onClick={() => openStudentDrawer(r)}
          className="text-left text-xs font-semibold text-slate-900 hover:underline cursor-pointer max-w-[200px] truncate block"
          title={r.name}
        >
          {r.name}
        </button>
      ),
    },
    {
      header: t('col.admNo'),
      accessorKey: 'admNo',
      cell: (r: any) => (
        <span className="font-mono text-xs font-medium text-slate-700">
          {r.admNo}
        </span>
      ),
    },
    {
      header: t('col.class'),
      accessorKey: 'class',
      cell: (r: any) => (
        <span className="text-xs font-medium text-slate-800">{r.class}</span>
      ),
    },
    {
      header: isHindi ? 'सेक्शन' : 'Section',
      accessorKey: 'section',
      align: 'center',
      cell: (r: any) => (
        <span className="font-mono text-xs font-medium text-slate-700">{r.section || '—'}</span>
      ),
    },
    {
      header: t('col.roll'),
      accessorKey: 'roll',
      align: 'center',
      cell: (r: any) => <span className="font-mono text-xs text-slate-700">{r.roll}</span>,
    },
    {
      header: t('col.house'),
      accessorKey: 'house',
      defaultVisible: false,
      align: 'center',
      cell: (r: any) => (
        <span className="text-xs text-slate-700">{r.house || '—'}</span>
      ),
    },
    {
      header: isHindi ? 'अभिभावक नाम' : 'Guardian Name',
      accessorKey: 'guardian',
      defaultVisible: false,
      cell: (r: any) => <span className="text-xs text-slate-700">{r.guardian || '—'}</span>,
    },
    {
      header: isHindi ? 'अभिभावक फोन' : 'Guardian Phone',
      accessorKey: 'phone',
      defaultVisible: false,
      cell: (r: any) => <span className="font-mono text-xs text-slate-700">{r.phone || '—'}</span>,
    },
    {
      header: t('col.status'),
      accessorKey: 'status',
      align: 'center',
      cell: (r: any) => (
        <VFBadge variant={r.status === 'Active' ? 'success' : 'outline'}>
          {r.status === 'Active' ? (isHindi ? 'एक्टिव' : r.status) : r.status}
        </VFBadge>
      ),
    },
    {
      header: t('col.action'),
      accessorKey: 'action',
      align: 'center',
      sortable: false,
      cell: (r: any) => (
        <VFButton
          size="icon"
          variant="outline"
          className="h-7 w-7 border-border hover:border-slate-400 rounded-[4px]"
          title={t('action.view') + ' ' + t('col.profile')}
          aria-label={t('action.view') + ' ' + t('col.profile')}
          onClick={() => openStudentDrawer(r)}
        >
          <Eye className="h-3.5 w-3.5 text-muted-foreground" />
        </VFButton>
      ),
    },
  ];

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Main Clean Enrolled Students Master Table */}
      <VFDataTable
        columns={enrolledStudentColumns}
        data={currentEnrolledList}
        filterPlaceholder={t('form.searchStudents')}
        rightActions={
          !isTeacher ? (
            <div className="flex items-center gap-2">
              {canDelegateAccess && (
                <VFButton
                  variant="outline"
                  size="sm"
                  className="rounded-[4px]"
                  leftIcon={<ShieldCheck className="h-3.5 w-3.5 text-primary" />}
                  onClick={() => setIsDelegationOpen(true)}
                >
                  {isHindi ? 'कक्षा एवं मॉड्यूल एक्सेस' : 'Access & Scope'}
                </VFButton>
              )}
              <VFButton
                variant="outline"
                size="sm"
                leftIcon={<Download className="h-4 w-4" />}
                onClick={() => setIsExportModalOpen(true)}
              >
                {t('action.export')}
              </VFButton>
            </div>
          ) : undefined
        }
      />

      {canDelegateAccess && (
        <AccessDelegationDrawer
          isOpen={isDelegationOpen}
          onClose={() => setIsDelegationOpen(false)}
          defaultFilter={
            effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) && !effectiveRoles.includes(ROLES.SCHOOL_ADMIN)
              ? ROLES.TEACHER
              : 'all'
          }
        />
      )}

      {/* 360° STUDENT PROFILE SIDE DRAWER */}
      <VFDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsEditingStudent(false);
          setStudentFormData(null);
          setShowPromotePanel(false);
          setIsDrawerOpen(false);
        }}
        hideHeader={true}
        title={activeStudent ? activeStudent.name : isHindi ? 'छात्र प्रोफ़ाइल' : 'Student Profile'}
        className="max-w-2xl"
        bodyClassName="p-0 flex flex-col overflow-hidden"
        footerActions={
          <div className="flex items-center justify-between w-full gap-3 flex-wrap">
            {isEditingStudent ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-foreground bg-muted px-2.5 h-8 flex items-center rounded-[4px] border border-border">
                    {studentFormData?.admNo || activeStudent?.admNo}
                  </span>
                  <span className="text-xs font-medium text-muted-foreground">
                    {isHindi ? 'छात्र रिकॉर्ड संपादन' : 'Editing Student Records'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <VFButton
                    variant="outline"
                    size="sm"
                    onClick={handleCancelEdit}
                  >
                    {t('action.cancel')}
                  </VFButton>
                  <VFButton
                    size="sm"
                    leftIcon={<Check className="h-4 w-4" />}
                    onClick={handleSaveStudent}
                  >
                    {t('action.saveChanges')}
                  </VFButton>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1 bg-muted/60 h-8 px-1.5 rounded-[4px] border border-border">
                  <button
                    onClick={handlePrevStudent}
                    disabled={selectedStudentIndex === 0}
                    className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed hover:bg-muted cursor-pointer transition-colors"
                    title={isHindi ? 'पिछला छात्र (←)' : 'Previous Student (Keyboard: ←)'}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="text-xs font-mono font-bold px-2 text-foreground select-none leading-none">
                    {selectedStudentIndex !== null ? selectedStudentIndex + 1 : 1} / {currentEnrolledList.length}
                  </span>
                  <button
                    onClick={handleNextStudent}
                    disabled={selectedStudentIndex === currentEnrolledList.length - 1}
                    className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed hover:bg-muted cursor-pointer transition-colors"
                    title={isHindi ? 'अगला छात्र (→)' : 'Next Student (Keyboard: →)'}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <VFButton
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setIsEditingStudent(false);
                      setStudentFormData(null);
                      setShowPromotePanel(false);
                      setIsDrawerOpen(false);
                    }}
                  >
                    {isHindi ? 'बंद करें' : 'Close'}
                  </VFButton>
                  {!isTeacher && drawerTab === 'overview' && (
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
        {activeStudent && (
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden animate-fade-in">
            <div className="w-full bg-slate-50 border-b border-border shrink-0 overflow-x-auto no-scrollbar">
              <div className={cn('grid w-full min-w-[540px]', isTeacher ? 'grid-cols-5' : 'grid-cols-6')}>
                {[
                  { id: 'overview', label: isHindi ? 'प्रोफ़ाइल' : 'Profile', icon: <UserCheck className="h-3.5 w-3.5" /> },
                  { id: 'academics', label: isHindi ? 'अकादमिक' : 'Academics', icon: <BarChart3 className="h-3.5 w-3.5" /> },
                  ...(!isTeacher
                    ? [{ id: 'fees', label: isHindi ? 'शुल्क' : 'Fees', icon: <CreditCard className="h-3.5 w-3.5" /> }]
                    : []),
                  { id: 'history', label: isHindi ? 'इतिहास' : 'History', icon: <History className="h-3.5 w-3.5" /> },
                  { id: 'documents', label: isHindi ? 'दस्तावेज़' : 'Documents', icon: <FileText className="h-3.5 w-3.5" /> },
                  { id: 'guardians', label: isHindi ? 'अभिभावक' : 'Guardians', icon: <Users className="h-3.5 w-3.5" /> },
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
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-4 space-y-4">
              {drawerTab === 'overview' && (
                <div className="space-y-4 animate-fade-in">
                  {/* Photo + Core Identity */}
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
                        onClick={() => isEditingStudent && avatarFileInputRef.current?.click()}
                        className={cn(
                          'relative overflow-hidden rounded-[4px] border border-border w-20 bg-muted flex items-center justify-center',
                          isEditingStudent ? 'cursor-pointer hover:border-primary' : '',
                        )}
                        style={{ aspectRatio: '4 / 5' }}
                      >
                        <img
                          src={isEditingStudent && studentFormData?.avatarUrl ? studentFormData.avatarUrl : activeStudent.avatarUrl}
                          alt={activeStudent.name}
                          className="w-full h-full object-cover"
                          onError={(e: any) => {
                            e.target.style.display = 'none';
                            if (e.target.nextSibling) e.target.nextSibling.style.display = 'flex';
                          }}
                        />
                        <div className="w-full h-full bg-primary/10 text-primary font-black text-lg hidden items-center justify-center">
                          {String(activeStudent.name || 'ST').split(' ').map((n: string) => n[0]).join('').slice(0, 2)}
                        </div>
                      </div>
                      {isEditingStudent && (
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
                        { key: 'admNo', label: isHindi ? 'प्रवेश क्र.' : 'Adm No.', mono: true },
                        { key: 'classSection', label: isHindi ? 'कक्षा / सेक्शन' : 'Class / Sec' },
                        { key: 'roll', label: isHindi ? 'रोल नं.' : 'Roll No.', mono: true },
                        { key: 'dob', label: isHindi ? 'जन्म तिथि' : 'DOB', mono: true },
                        { key: 'bloodGroup', label: isHindi ? 'रक्त समूह' : 'Blood', mono: true },
                      ].map((f) => {
                        const val = isEditingStudent && studentFormData
                          ? (studentFormData[f.key] ?? '')
                          : getFieldValue(activeStudent, f.key);
                        return (
                          <div key={f.key} className={f.span || ''}>
                            <VFInput
                              label={f.label}
                              readOnly={!isEditingStudent}
                              value={val}
                              onChange={(e) =>
                                isEditingStudent &&
                                studentFormData &&
                                setStudentFormData({ ...studentFormData, [f.key]: e.target.value })
                              }
                              className={cn(
                                'h-8 text-xs',
                                isEditingStudent ? 'bg-white font-semibold' : 'bg-slate-50 font-medium',
                                f.mono ? 'font-mono' : '',
                                f.key === 'name' ? 'font-bold' : '',
                              )}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Family & Contact */}
                  <div className="p-3.5 rounded-[4px] border border-border bg-white space-y-2.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                      {isHindi ? 'संपर्क विवरण' : 'Contact Details'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <VFInput
                        label={isHindi ? 'अभिभावक' : 'Guardian'}
                        readOnly={!isEditingStudent}
                        value={isEditingStudent && studentFormData ? (studentFormData.guardian ?? '') : (activeStudent.guardian ?? '')}
                        onChange={(e) => isEditingStudent && studentFormData && setStudentFormData({ ...studentFormData, guardian: e.target.value })}
                        className={cn('h-8 text-xs', isEditingStudent ? 'bg-white font-semibold' : 'bg-slate-50')}
                      />
                      <VFInput
                        label={isHindi ? 'माता का नाम' : 'Mother'}
                        readOnly={!isEditingStudent}
                        value={isEditingStudent && studentFormData ? (studentFormData.motherName ?? '') : (activeStudent.motherName ?? '')}
                        onChange={(e) => isEditingStudent && studentFormData && setStudentFormData({ ...studentFormData, motherName: e.target.value })}
                        className={cn('h-8 text-xs', isEditingStudent ? 'bg-white font-semibold' : 'bg-slate-50')}
                      />
                      <div className="sm:col-span-2">
                        <div className="flex items-end gap-2">
                          <div className="flex-1">
                            <VFInput
                              label={isHindi ? 'फ़ोन' : 'Phone'}
                              readOnly={!isEditingStudent}
                              value={isEditingStudent && studentFormData ? (studentFormData.phone ?? '') : (activeStudent.phone ?? '')}
                              onChange={(e) => isEditingStudent && studentFormData && setStudentFormData({ ...studentFormData, phone: e.target.value })}
                              className={cn('h-8 text-xs font-mono font-bold', isEditingStudent ? 'bg-white' : 'bg-slate-50')}
                            />
                          </div>
                          {!isEditingStudent && activeStudent.phone && String(activeStudent.phone).replace(/[^0-9]/g, '').length > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => window.open(`https://wa.me/${String(activeStudent.phone).replace(/[^0-9]/g, '')}`, '_blank', 'noopener,noreferrer')}
                                className="h-8 px-2.5 rounded-[4px] bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                                WhatsApp
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopy(activeStudent.phone, 'phone')}
                                className="h-8 px-2.5 rounded-[4px] bg-slate-50 hover:bg-slate-100 border border-border text-foreground text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                {copiedText === 'phone' ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5 text-muted-foreground" />}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <VFInput
                        label={isHindi ? 'ईमेल' : 'Email'}
                        readOnly={!isEditingStudent}
                        value={isEditingStudent && studentFormData ? (studentFormData.email ?? '') : (activeStudent.email ?? '')}
                        onChange={(e) => isEditingStudent && studentFormData && setStudentFormData({ ...studentFormData, email: e.target.value })}
                        className={cn('h-8 text-xs font-mono truncate', isEditingStudent ? 'bg-white' : 'bg-slate-50')}
                      />
                      <VFInput
                        label={isHindi ? 'पता' : 'Address'}
                        readOnly={!isEditingStudent}
                        value={isEditingStudent && studentFormData ? (studentFormData.address ?? '') : (activeStudent.address ?? '')}
                        onChange={(e) => isEditingStudent && studentFormData && setStudentFormData({ ...studentFormData, address: e.target.value })}
                        className={cn('h-8 text-xs truncate', isEditingStudent ? 'bg-white' : 'bg-slate-50')}
                      />
                    </div>
                  </div>

                  {/* School Details */}
                  <div className="p-3.5 rounded-[4px] border border-border bg-white">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {[
                        { key: 'house', label: isHindi ? 'सदन' : 'House' },
                        { key: 'classTeacher', label: isHindi ? 'कक्षा शिक्षक' : 'Class Teacher' },
                        { key: 'transport', label: isHindi ? 'परिवहन' : 'Transport' },
                        { key: 'medical', label: isHindi ? 'चिकित्सा नोट' : 'Medical Note' },
                      ].map((f) => (
                        <VFInput
                          key={f.key}
                          label={f.label}
                          readOnly={!isEditingStudent}
                          value={isEditingStudent && studentFormData ? (studentFormData[f.key] ?? '') : (activeStudent[f.key] ?? '—')}
                          onChange={(e) => isEditingStudent && studentFormData && setStudentFormData({ ...studentFormData, [f.key]: e.target.value })}
                          className={cn('h-8 text-xs truncate', isEditingStudent ? 'bg-white font-semibold' : 'bg-slate-50')}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {drawerTab === 'academics' && (() => {
                const testRows: Array<{ subject: string; max: number; score: number; grade: string }> =
                  Array.isArray(activeStudent.recentTestScores)
                    ? activeStudent.recentTestScores.map((ts: any, i: number) => {
                        const max = Number(ts.max) || 100;
                        const score = Number(ts.score) || 0;
                        const pctVal = max > 0 ? Math.round((score / max) * 100) : 0;
                        const grade = pctVal >= 91 ? 'A1' : pctVal >= 81 ? 'A2' : pctVal >= 71 ? 'B1' : pctVal >= 61 ? 'B2' : 'C1';
                        return { subject: ts.subject || `Subject ${i + 1}`, max, score, grade: ts.grade || grade };
                      })
                    : [];
                const totalObtained = testRows.reduce((s, r) => s + r.score, 0);
                const totalMax = testRows.reduce((s, r) => s + r.max, 0);
                const aggPct = totalMax > 0 ? `${((totalObtained / totalMax) * 100).toFixed(1)}%` : '—';

                return (
                  <div className="space-y-4 animate-fade-in">
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="p-3 rounded-[4px] border border-border bg-white">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground">{isHindi ? 'प्राप्तांक' : 'Score'}</p>
                        <p className="text-lg font-black font-mono text-foreground mt-0.5">{aggPct}</p>
                      </div>
                      <div className="p-3 rounded-[4px] border border-border bg-white">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground">{isHindi ? 'रैंक' : 'Rank'}</p>
                        <p className="text-lg font-black font-mono text-foreground mt-0.5">{activeStudent.rank || '—'}</p>
                      </div>
                      <div className="p-3 rounded-[4px] border border-border bg-white">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground">{isHindi ? 'उपस्थिति' : 'Attendance'}</p>
                        <p className="text-lg font-black font-mono text-emerald-700 mt-0.5">{activeStudent.attendance || '—'}</p>
                      </div>
                    </div>

                    <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                      <VFTable className="text-xs">
                        <VFTableHead>
                          <VFTableRow>
                            <VFTableHeaderCell sticky={false}>{isHindi ? 'विषय' : 'Subject'}</VFTableHeaderCell>
                            <VFTableHeaderCell sticky={false} align="center">{isHindi ? 'अंक' : 'Marks'}</VFTableHeaderCell>
                            <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'ग्रेड' : 'Grade'}</VFTableHeaderCell>
                          </VFTableRow>
                        </VFTableHead>
                        <VFTableBody>
                          {testRows.length === 0 ? (
                            <VFTableRow>
                              <VFTableCell colSpan={3} className="py-8 text-center text-xs text-muted-foreground">
                                {isHindi ? 'इस सत्र के लिए अभी कोई अंक दर्ज नहीं हैं।' : `No marks recorded for ${activeSession} yet.`}
                              </VFTableCell>
                            </VFTableRow>
                          ) : (
                            testRows.map((row, idx) => (
                              <VFTableRow key={idx}>
                                <VFTableCell className="font-semibold text-foreground">{row.subject}</VFTableCell>
                                <VFTableCell align="center" className="font-mono font-bold text-foreground">
                                  {row.score} / {row.max}
                                </VFTableCell>
                                <VFTableCell align="right">
                                  <VFBadge variant="success" className="rounded-[3px] text-[10px]">{row.grade}</VFBadge>
                                </VFTableCell>
                              </VFTableRow>
                            ))
                          )}
                        </VFTableBody>
                      </VFTable>
                    </div>

                    <div className="flex justify-end">
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="rounded-[4px]"
                        leftIcon={<Printer className="h-3.5 w-3.5" />}
                        onClick={() => {
                          const rowsHtml = testRows
                            .map(
                              (r) =>
                                `<tr><td style="padding:6px;border:1px solid #ddd">${escapeHtml(r.subject)}</td><td style="padding:6px;border:1px solid #ddd;text-align:center">${r.score} / ${r.max}</td><td style="padding:6px;border:1px solid #ddd;text-align:right">${escapeHtml(r.grade)}</td></tr>`,
                            )
                            .join('');
                          printHtmlViaIframe(
                            `<div style="font-family:sans-serif;padding:24px"><h2>${escapeHtml(activeStudent.name)} (${escapeHtml(activeStudent.admNo)})</h2><p>Session: ${escapeHtml(activeSession)} · Aggregate: ${escapeHtml(aggPct)}</p><table style="width:100%;border-collapse:collapse;margin-top:12px"><thead><tr><th style="padding:6px;border:1px solid #ddd;text-align:left">Subject</th><th style="padding:6px;border:1px solid #ddd">Marks</th><th style="padding:6px;border:1px solid #ddd;text-align:right">Grade</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`,
                            `Academic Report - ${activeStudent.name}`,
                          );
                        }}
                      >
                        {isHindi ? 'प्रिंट करें' : 'Print Report'}
                      </VFButton>
                    </div>
                  </div>
                );
              })()}

              {!isTeacher && drawerTab === 'fees' && (() => {
                const feeData = getStudentFeeDetails(activeStudent);
                const activeScholarship = ACTIVE_STUDENT_SCHOLARSHIPS[activeStudent.admNo];
                return (
                  <div className="space-y-4 animate-fade-in">
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="p-3 rounded-[4px] border border-border bg-white">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground">{isHindi ? 'कुल शुल्क' : 'Total Fee'}</p>
                        <p className="text-base font-black font-mono text-foreground mt-0.5">₹{feeData.netAssessedFee.toLocaleString('en-IN')}</p>
                      </div>
                      <div className="p-3 rounded-[4px] border border-border bg-white">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground">{isHindi ? 'जमा' : 'Paid'}</p>
                        <p className="text-base font-black font-mono text-emerald-700 mt-0.5">₹{feeData.paidAmount.toLocaleString('en-IN')}</p>
                      </div>
                      <div className="p-3 rounded-[4px] border border-border bg-white">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground">{isHindi ? 'बकाया' : 'Due'}</p>
                        <p className={cn('text-base font-black font-mono mt-0.5', feeData.dueAmount > 0 ? 'text-destructive' : 'text-emerald-700')}>
                          ₹{feeData.dueAmount.toLocaleString('en-IN')}
                        </p>
                      </div>
                    </div>

                    {activeScholarship && (
                      <div className="p-3 rounded-[4px] border border-amber-300 bg-amber-50 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold text-amber-900 truncate">{activeScholarship.schemeName}</p>
                          <p className="text-[11px] text-amber-800">{activeScholarship.category}</p>
                        </div>
                        <VFBadge variant="warning" className="rounded-[3px] text-[10px] shrink-0">
                          {activeScholarship.waiverPercentage}% OFF
                        </VFBadge>
                      </div>
                    )}

                    <div className="rounded-[4px] border border-border bg-white divide-y divide-border text-xs">
                      <div className="px-3.5 py-2 flex justify-between">
                        <span className="text-muted-foreground">{isHindi ? 'शिक्षण शुल्क' : 'Tuition Fee'}</span>
                        <span className="font-mono font-semibold">₹{feeData.baseTuition.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="px-3.5 py-2 flex justify-between">
                        <span className="text-muted-foreground">{isHindi ? 'लैब एवं तकनीक' : 'Lab & Tech'}</span>
                        <span className="font-mono font-semibold">₹{feeData.labTechFee.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="px-3.5 py-2 flex justify-between">
                        <span className="text-muted-foreground">{isHindi ? 'परिवहन' : 'Transport'}</span>
                        <span className="font-mono font-semibold">₹{feeData.transportFee.toLocaleString('en-IN')}</span>
                      </div>
                      {feeData.scholarshipRelief > 0 && (
                        <div className="px-3.5 py-2 flex justify-between text-emerald-700 font-semibold">
                          <span>{isHindi ? 'छात्रवृत्ति छूट' : 'Scholarship Relief'}</span>
                          <span className="font-mono">-₹{feeData.scholarshipRelief.toLocaleString('en-IN')}</span>
                        </div>
                      )}
                      <div className="px-3.5 py-2.5 flex justify-between font-black bg-slate-50">
                        <span>{isHindi ? 'स्थिति' : 'Status'}</span>
                        <span className={feeData.dueAmount === 0 ? 'text-emerald-700' : 'text-amber-700'}>{feeData.status}</span>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Link to="/finance">
                        <VFButton
                          size="sm"
                          className="rounded-[4px] font-bold"
                          rightIcon={<ExternalLink className="h-3.5 w-3.5" />}
                        >
                          {isHindi ? 'फ़ीस मॉड्यूल खोलें' : 'Open Fees Module'}
                        </VFButton>
                      </Link>
                    </div>
                  </div>
                );
              })()}

              {drawerTab === 'history' && (
                <div className="space-y-4 animate-fade-in">
                  {!activeStudentId ? (
                    <div className="p-4 rounded-[4px] border border-border bg-white text-xs text-muted-foreground">
                      {isHindi
                        ? 'यह छात्र रिकॉर्ड ऑफ़लाइन सैंपल है; बैकएंड इतिहास उपलब्ध नहीं है।'
                        : 'Select a synced student record to view and manage longitudinal history.'}
                    </div>
                  ) : (
                    <>
                      {!isTeacher && (
                        <div className="p-3.5 rounded-[4px] border border-border bg-white space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                              {isHindi ? 'जीवनचक्र कार्रवाइयाँ' : 'Lifecycle Actions'}
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              <VFButton
                                size="sm"
                                variant="outline"
                                className="h-7 rounded-[4px] text-xs"
                                leftIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
                                onClick={() => setShowPromotePanel((v) => !v)}
                              >
                                {isHindi ? 'पदोन्नत करें' : 'Promote Session'}
                              </VFButton>
                              {String(activeStudent.status).toLowerCase() !== 'withdrawn' ? (
                                <VFButton
                                  size="sm"
                                  variant="outline"
                                  className="h-7 rounded-[4px] text-xs text-destructive"
                                  leftIcon={<UserX className="h-3.5 w-3.5" />}
                                  onClick={() => {
                                    setLifecycleReason('');
                                    setLifecycleConfirm('withdraw');
                                  }}
                                >
                                  {isHindi ? 'निकास दर्ज करें' : 'Withdraw'}
                                </VFButton>
                              ) : (
                                <VFButton
                                  size="sm"
                                  variant="outline"
                                  className="h-7 rounded-[4px] text-xs text-emerald-700"
                                  leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                                  onClick={() => {
                                    setLifecycleReason('');
                                    setLifecycleConfirm('readmit');
                                  }}
                                >
                                  {isHindi ? 'पुनः प्रवेश' : 'Re-Admit'}
                                </VFButton>
                              )}
                            </div>
                          </div>

                          {showPromotePanel && (
                            <div className="p-3 rounded-[4px] border border-border bg-slate-50 space-y-2.5">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <VFSelect
                                  size="sm"
                                  label={isHindi ? 'लक्ष्य सत्र *' : 'Target Session *'}
                                  value={promoteForm.target_session_id}
                                  onChange={(e) => setPromoteForm((p) => ({ ...p, target_session_id: String(e.target.value) }))}
                                  options={[
                                    { value: '', label: isHindi ? 'सत्र चुनें' : 'Select session' },
                                    ...academicSessionsList.map((s: any) => ({ value: s.id, label: s.name })),
                                  ]}
                                />
                                <VFSelect
                                  size="sm"
                                  label={isHindi ? 'लक्ष्य कक्षा *' : 'Target Class *'}
                                  value={promoteForm.target_grade_class_id}
                                  onChange={(e) =>
                                    setPromoteForm((p) => ({
                                      ...p,
                                      target_grade_class_id: String(e.target.value),
                                      target_section_id: '',
                                    }))
                                  }
                                  options={[
                                    { value: '', label: isHindi ? 'कक्षा चुनें' : 'Select class' },
                                    ...academicClassesList.map((c: any) => ({ value: c.id, label: c.name })),
                                  ]}
                                />
                                <VFSelect
                                  size="sm"
                                  label={isHindi ? 'अनुभाग' : 'Section'}
                                  value={promoteForm.target_section_id}
                                  onChange={(e) => setPromoteForm((p) => ({ ...p, target_section_id: String(e.target.value) }))}
                                  options={[
                                    { value: '', label: isHindi ? 'वैकल्पिक' : 'Optional' },
                                    ...(
                                      academicClassesList.find((c: any) => c.id === promoteForm.target_grade_class_id)?.sections ?? []
                                    ).map((sec: any) => ({ value: sec.id, label: sec.name })),
                                  ]}
                                />
                                <VFInput
                                  label={isHindi ? 'नया रोल नंबर' : 'New Roll No.'}
                                  value={promoteForm.new_roll_number}
                                  onChange={(e) => setPromoteForm((p) => ({ ...p, new_roll_number: e.target.value }))}
                                  placeholder="101"
                                  className="h-8 text-xs"
                                />
                              </div>
                              <VFInput
                                label={isHindi ? 'टिप्पणी' : 'Promotion Remarks'}
                                value={promoteForm.remarks}
                                onChange={(e) => setPromoteForm((p) => ({ ...p, remarks: e.target.value }))}
                                placeholder={isHindi ? 'वार्षिक पदोन्नति...' : 'Annual academic promotion'}
                                className="h-8 text-xs"
                              />
                              <div className="flex justify-end gap-2">
                                <VFButton size="sm" variant="outline" onClick={() => setShowPromotePanel(false)}>
                                  {isHindi ? 'रद्द करें' : 'Cancel'}
                                </VFButton>
                                <VFButton
                                  size="sm"
                                  isLoading={lifecycleBusy}
                                  disabled={!promoteForm.target_session_id || !promoteForm.target_grade_class_id}
                                  onClick={handlePromoteStudent}
                                >
                                  {isHindi ? 'पदोन्नति सहेजें' : 'Confirm Promote'}
                                </VFButton>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {!isTeacher && (
                        <div className="p-3.5 rounded-[4px] border border-border bg-white space-y-2.5">
                          <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                            {isHindi ? 'नई टिप्पणी / अनुशासन नोट जोड़ें' : 'Add Remark / Discipline Note'}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <VFSelect
                              size="sm"
                              value={remarkType}
                              onChange={(e) => setRemarkType(String(e.target.value) as 'REMARK' | 'DISCIPLINE_NOTE')}
                              options={[
                                { value: 'REMARK', label: isHindi ? 'सामान्य टिप्पणी' : 'General Remark' },
                                { value: 'DISCIPLINE_NOTE', label: isHindi ? 'अनुशासन नोट' : 'Discipline Note' },
                              ]}
                            />
                            <div className="sm:col-span-2 flex gap-2">
                              <VFInput
                                value={remarkText}
                                onChange={(e) => setRemarkText(e.target.value)}
                                placeholder={isHindi ? 'टिप्पणी दर्ज करें...' : 'Enter longitudinal remark...'}
                                className="h-9 text-xs"
                              />
                              <VFButton
                                size="sm"
                                isLoading={remarkSaving}
                                disabled={!remarkText.trim()}
                                onClick={handleAddRemark}
                              >
                                {isHindi ? 'जोड़ें' : 'Add'}
                              </VFButton>
                            </div>
                          </div>
                        </div>
                      )}

                      {historyEnrollments.length > 0 && (
                        <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                          <div className="px-3 py-2 bg-slate-50 border-b border-border text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                            {isHindi ? 'सत्रवार नामांकन इतिहास' : 'Session Enrollment History'}
                          </div>
                          <VFTable className="text-xs">
                            <VFTableHead>
                              <VFTableRow>
                                <VFTableHeaderCell sticky={false}>{isHindi ? 'सत्र' : 'Session'}</VFTableHeaderCell>
                                <VFTableHeaderCell sticky={false}>{isHindi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                                <VFTableHeaderCell sticky={false}>{isHindi ? 'रोल' : 'Roll'}</VFTableHeaderCell>
                                <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                              </VFTableRow>
                            </VFTableHead>
                            <VFTableBody>
                              {historyEnrollments.map((enr: any) => (
                                <VFTableRow key={enr.id}>
                                  <VFTableCell className="font-mono font-semibold">{enr.session_name || '—'}</VFTableCell>
                                  <VFTableCell>{`${enr.class_name || ''}${enr.section_name ? `-${enr.section_name}` : ''}`}</VFTableCell>
                                  <VFTableCell className="font-mono">{enr.roll_number || '—'}</VFTableCell>
                                  <VFTableCell align="right">
                                    <VFBadge variant={enr.enrollment_status === 'ACTIVE' ? 'success' : 'outline'} className="rounded-[3px] text-[10px]">
                                      {enr.enrollment_status}
                                    </VFBadge>
                                  </VFTableCell>
                                </VFTableRow>
                              ))}
                            </VFTableBody>
                          </VFTable>
                        </div>
                      )}

                      <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                        <div className="px-3 py-2 bg-slate-50 border-b border-border text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                          {isHindi ? 'दीर्घकालिक टाइमलाइन' : 'Longitudinal Timeline'}
                        </div>
                        <VFTable className="text-xs">
                          <VFTableHead>
                            <VFTableRow>
                              <VFTableHeaderCell sticky={false}>{isHindi ? 'घटना' : 'Event'}</VFTableHeaderCell>
                              <VFTableHeaderCell sticky={false}>{isHindi ? 'विवरण' : 'Details'}</VFTableHeaderCell>
                              <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'तिथि' : 'Date'}</VFTableHeaderCell>
                            </VFTableRow>
                          </VFTableHead>
                          <VFTableBody>
                            {historyLoading ? (
                              <VFTableRow>
                                <VFTableCell colSpan={3} className="py-6 text-center text-xs text-muted-foreground">
                                  {isHindi ? 'लोड हो रहा है...' : 'Loading timeline...'}
                                </VFTableCell>
                              </VFTableRow>
                            ) : historyEvents.length === 0 ? (
                              <VFTableRow>
                                <VFTableCell colSpan={3} className="py-6 text-center text-xs text-muted-foreground">
                                  {isHindi ? 'अभी कोई इतिहास प्रविष्टि नहीं है।' : 'No timeline events recorded yet.'}
                                </VFTableCell>
                              </VFTableRow>
                            ) : (
                              historyEvents.map((ev: any) => (
                                <VFTableRow key={ev.id}>
                                  <VFTableCell>
                                    <VFBadge variant="outline" className="rounded-[3px] text-[10px]">
                                      {ev.event_type}
                                    </VFBadge>
                                  </VFTableCell>
                                  <VFTableCell className="text-foreground">
                                    <div>{ev.reason || '—'}</div>
                                    {(ev.from_class_label || ev.to_class_label) && (
                                      <div className="text-[10px] text-muted-foreground font-mono">
                                        {ev.from_class_label ? `${ev.from_class_label} → ` : ''}
                                        {ev.to_class_label}
                                      </div>
                                    )}
                                  </VFTableCell>
                                  <VFTableCell align="right" className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                                    {ev.created_at ? new Date(ev.created_at).toLocaleDateString() : '—'}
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

              {drawerTab === 'documents' && (
                <div className="space-y-4 animate-fade-in">
                  {!activeStudentId ? (
                    <div className="p-4 rounded-[4px] border border-border bg-white text-xs text-muted-foreground">
                      {isHindi
                        ? 'दस्तावेज़ प्रबंधित करने के लिए सिंक किया गया छात्र चुनें।'
                        : 'Select a synced student record to view and upload scoped documents.'}
                    </div>
                  ) : (
                    <>
                      {!isTeacher && (
                        <div className="p-3.5 rounded-[4px] border border-border bg-white space-y-3">
                          <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                            {isHindi ? 'दस्तावेज़ अपलोड करें' : 'Upload Student Document'}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <VFInput
                              label={isHindi ? 'दस्तावेज़ शीर्षक' : 'Document Title'}
                              value={docTitle}
                              onChange={(e) => setDocTitle(e.target.value)}
                              placeholder={isHindi ? 'जैसे: जन्म प्रमाण पत्र' : 'e.g. Birth Certificate'}
                              className="h-8 text-xs"
                            />
                            <VFSelect
                              size="sm"
                              label={isHindi ? 'श्रेणी' : 'Category'}
                              value={docCategory}
                              onChange={(e) => setDocCategory(String(e.target.value))}
                              options={[
                                { value: 'Identity KYC', label: isHindi ? 'पहचान KYC' : 'Identity KYC' },
                                { value: 'Transfer Certificate', label: isHindi ? 'स्थानांतरण प्रमाण पत्र' : 'Transfer Certificate' },
                                { value: 'Marksheet', label: isHindi ? 'अंकतालिका' : 'Marksheet' },
                                { value: 'Medical', label: isHindi ? 'चिकित्सा' : 'Medical' },
                                { value: 'Other', label: isHindi ? 'अन्य' : 'Other' },
                              ]}
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <VFInput
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg,.webp"
                                onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                                className="h-8 text-xs py-1 max-w-[230px]"
                              />
                              <VFCheckbox
                                label={isHindi ? 'गोपनीय दस्तावेज़' : 'Confidential'}
                                checked={docConfidential}
                                onChange={(e) => setDocConfidential(e.target.checked)}
                              />
                            </div>
                            <VFButton
                              size="sm"
                              isLoading={docUploading}
                              disabled={!docFile}
                              leftIcon={<Upload className="h-3.5 w-3.5" />}
                              onClick={handleUploadStudentDoc}
                            >
                              {isHindi ? 'अपलोड करें' : 'Upload'}
                            </VFButton>
                          </div>
                        </div>
                      )}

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
                            {docsLoading ? (
                              <VFTableRow>
                                <VFTableCell colSpan={3} className="py-6 text-center text-xs text-muted-foreground">
                                  {isHindi ? 'लोड हो रहा है...' : 'Loading documents...'}
                                </VFTableCell>
                              </VFTableRow>
                            ) : studentDocs.length === 0 ? (
                              <VFTableRow>
                                <VFTableCell colSpan={3} className="py-6 text-center text-xs text-muted-foreground">
                                  {isHindi ? 'कोई दस्तावेज़ अपलोड नहीं है।' : 'No documents uploaded for this student.'}
                                </VFTableCell>
                              </VFTableRow>
                            ) : (
                              studentDocs.map((doc: any) => (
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
                                      onClick={() => void handleDownloadStoredDoc(doc)}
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

              {drawerTab === 'guardians' && (
                <div className="space-y-4 animate-fade-in">
                  {!activeStudentId ? (
                    <div className="p-4 rounded-[4px] border border-border bg-white text-xs text-muted-foreground">
                      {isHindi
                        ? 'अभिभावक निर्देशिका देखने के लिए सिंक किया गया छात्र चुनें।'
                        : 'Select a synced student record to view and manage guardians.'}
                    </div>
                  ) : (
                    <>
                      <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                        <VFTable className="text-xs">
                          <VFTableHead>
                            <VFTableRow>
                              <VFTableHeaderCell sticky={false}>{isHindi ? 'नाम' : 'Name'}</VFTableHeaderCell>
                              <VFTableHeaderCell sticky={false}>{isHindi ? 'संबंध' : 'Relation'}</VFTableHeaderCell>
                              <VFTableHeaderCell sticky={false}>{isHindi ? 'फ़ोन' : 'Phone'}</VFTableHeaderCell>
                              <VFTableHeaderCell sticky={false} align="right">{isHindi ? 'कार्य' : 'Action'}</VFTableHeaderCell>
                            </VFTableRow>
                          </VFTableHead>
                          <VFTableBody>
                            {guardiansLoading ? (
                              <VFTableRow>
                                <VFTableCell colSpan={4} className="py-6 text-center text-xs text-muted-foreground">
                                  {isHindi ? 'लोड हो रहा है...' : 'Loading guardians...'}
                                </VFTableCell>
                              </VFTableRow>
                            ) : studentGuardians.length === 0 ? (
                              <VFTableRow>
                                <VFTableCell colSpan={4} className="py-6 text-center text-xs text-muted-foreground">
                                  {isHindi ? 'कोई अभिभावक लिंक नहीं है।' : 'No linked guardians found.'}
                                </VFTableCell>
                              </VFTableRow>
                            ) : (
                              studentGuardians.map((g: any) => (
                                <VFTableRow key={g.id}>
                                  <VFTableCell className="font-semibold text-foreground">
                                    <div className="flex items-center gap-1.5">
                                      <span>{g.full_name}</span>
                                      {g.is_primary_contact && (
                                        <VFBadge variant="success" className="rounded-[3px] text-[10px]">
                                          {isHindi ? 'प्राथमिक' : 'Primary'}
                                        </VFBadge>
                                      )}
                                    </div>
                                  </VFTableCell>
                                  <VFTableCell className="capitalize">{g.link_relationship || g.relationship}</VFTableCell>
                                  <VFTableCell className="font-mono">{g.phone}</VFTableCell>
                                  <VFTableCell align="right">
                                    {!isTeacher && (
                                      <VFButton
                                        size="sm"
                                        variant="outline"
                                        className="h-7 rounded-[4px] text-xs"
                                        onClick={() =>
                                          setGuardianForm({
                                            id: g.id,
                                            full_name: g.full_name || '',
                                            relationship: g.link_relationship || g.relationship || 'father',
                                            phone: g.phone || '',
                                            email: g.email || '',
                                            occupation: g.occupation || '',
                                            is_primary_contact: Boolean(g.is_primary_contact),
                                            is_emergency_contact: Boolean(g.is_emergency_contact),
                                          })
                                        }
                                      >
                                        {isHindi ? 'संपादित' : 'Edit'}
                                      </VFButton>
                                    )}
                                  </VFTableCell>
                                </VFTableRow>
                              ))
                            )}
                          </VFTableBody>
                        </VFTable>
                      </div>

                      {!isTeacher && (
                        <div className="p-3.5 rounded-[4px] border border-border bg-white space-y-3">
                          <div className="flex items-center justify-between">
                            <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                              {guardianForm.id
                                ? isHindi
                                  ? 'अभिभावक अपडेट करें'
                                  : 'Edit Guardian Contact'
                                : isHindi
                                  ? 'नया अभिभावक जोड़ें'
                                  : 'Add Guardian Contact'}
                            </p>
                            {guardianForm.id && (
                              <button
                                type="button"
                                className="text-[11px] font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                                onClick={() =>
                                  setGuardianForm({
                                    id: '',
                                    full_name: '',
                                    relationship: 'father',
                                    phone: '',
                                    email: '',
                                    occupation: '',
                                    is_primary_contact: false,
                                    is_emergency_contact: true,
                                  })
                                }
                              >
                                {isHindi ? 'नया जोड़ें' : 'Clear'}
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <VFInput
                              label={isHindi ? 'पूरा नाम *' : 'Full Name *'}
                              value={guardianForm.full_name}
                              onChange={(e) => setGuardianForm((g) => ({ ...g, full_name: e.target.value }))}
                              className="h-8 text-xs"
                            />
                            <VFSelect
                              size="sm"
                              label={isHindi ? 'संबंध' : 'Relationship'}
                              value={guardianForm.relationship}
                              onChange={(e) => setGuardianForm((g) => ({ ...g, relationship: String(e.target.value) }))}
                              options={[
                                { value: 'father', label: isHindi ? 'पिता' : 'Father' },
                                { value: 'mother', label: isHindi ? 'माता' : 'Mother' },
                                { value: 'guardian', label: isHindi ? 'अभिभावक' : 'Guardian' },
                              ]}
                            />
                            <VFInput
                              label={isHindi ? 'फ़ोन *' : 'Phone *'}
                              value={guardianForm.phone}
                              onChange={(e) => setGuardianForm((g) => ({ ...g, phone: e.target.value }))}
                              className="h-8 text-xs font-mono"
                            />
                            <VFInput
                              label={isHindi ? 'ईमेल' : 'Email'}
                              type="email"
                              value={guardianForm.email}
                              onChange={(e) => setGuardianForm((g) => ({ ...g, email: e.target.value }))}
                              className="h-8 text-xs"
                            />
                            <VFInput
                              label={isHindi ? 'व्यवसाय' : 'Occupation'}
                              value={guardianForm.occupation}
                              onChange={(e) => setGuardianForm((g) => ({ ...g, occupation: e.target.value }))}
                              className="h-8 text-xs"
                            />
                            <div className="flex items-center gap-4 pt-4">
                              <VFCheckbox
                                label={isHindi ? 'प्राथमिक संपर्क' : 'Primary Contact'}
                                checked={guardianForm.is_primary_contact}
                                onChange={(e) => setGuardianForm((g) => ({ ...g, is_primary_contact: e.target.checked }))}
                              />
                              <VFCheckbox
                                label={isHindi ? 'आपातकालीन' : 'Emergency'}
                                checked={guardianForm.is_emergency_contact}
                                onChange={(e) => setGuardianForm((g) => ({ ...g, is_emergency_contact: e.target.checked }))}
                              />
                            </div>
                          </div>
                          <div className="flex justify-end">
                            <VFButton
                              size="sm"
                              isLoading={guardianSaving}
                              disabled={!guardianForm.full_name.trim() || !guardianForm.phone.trim()}
                              onClick={handleSaveGuardian}
                            >
                              {guardianForm.id
                                ? isHindi
                                  ? 'अभिभावक अपडेट करें'
                                  : 'Update Guardian'
                                : isHindi
                                  ? 'अभिभावक जोड़ें'
                                  : 'Add Guardian'}
                            </VFButton>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(lifecycleConfirm)}
        onClose={() => {
          if (!lifecycleBusy) setLifecycleConfirm(null);
        }}
        title={
          lifecycleConfirm === 'withdraw'
            ? isHindi
              ? 'छात्र निकास की पुष्टि करें?'
              : 'Withdraw Student?'
            : isHindi
              ? 'छात्र पुनः प्रवेश की पुष्टि करें?'
              : 'Re-Admit Student?'
        }
        description={
          lifecycleConfirm === 'withdraw'
            ? isHindi
              ? `${activeStudent?.name || ''} को निष्क्रिय/निकास स्थिति में चिह्नित किया जाएगा।`
              : `Mark ${activeStudent?.name || ''} as withdrawn in longitudinal lifecycle history.`
            : isHindi
              ? `${activeStudent?.name || ''} को पुनः सक्रिय स्थिति में बहाल किया जाएगा।`
              : `Restore ${activeStudent?.name || ''} to active enrolled status.`
        }
        confirmLabel={
          lifecycleConfirm === 'withdraw'
            ? isHindi
              ? 'निकास दर्ज करें'
              : 'Confirm Withdraw'
            : isHindi
              ? 'पुनः प्रवेश करें'
              : 'Confirm Re-Admit'
        }
        cancelLabel={isHindi ? 'रद्द करें' : 'Cancel'}
        variant={lifecycleConfirm === 'withdraw' ? 'danger' : 'primary'}
        isLoading={lifecycleBusy}
        onConfirm={handleLifecycleConfirm}
      />

      <VFDrawer
        isOpen={isCertificateModalOpen}
        onClose={() => setIsCertificateModalOpen(false)}
        bodyClassName="p-4 sm:p-5 space-y-3"
        title={
          certificateType === 'tc'
            ? isHindi
              ? 'आधिकारिक स्थानांतरण प्रमाण पत्र (TC)'
              : 'Official Transfer Certificate (TC)'
            : certificateType === 'character'
            ? isHindi
              ? 'चरित्र प्रमाण पत्र'
              : 'Character & Conduct Certificate'
            : isHindi
            ? 'बोनाफाइड छात्र प्रमाण पत्र'
            : 'Bonafide Student Certificate'
        }
        description={
          isHindi
            ? `${certificateStudent?.name || 'छात्र'} के लिए प्रमाण पत्र जारी करना`
            : `Institutional certificate generation and issuance for ${certificateStudent?.name || 'student'}`
        }
        className="max-w-xl"
        footerActions={
          <>
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsCertificateModalOpen(false)}
            >
              {isHindi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            <VFButton
              size="sm"
              leftIcon={<Printer className="h-4 w-4" />}
              onClick={() => {
                if (certificateStudent) {
                  printHtmlViaIframe(
                    `<div style="font-family:sans-serif;padding:28px;border:2px solid #222"><h2 style="text-align:center">${escapeHtml(certificateType.toUpperCase())} CERTIFICATE</h2><p><strong>Student:</strong> ${escapeHtml(certificateStudent.name)}</p><p><strong>Admission No:</strong> ${escapeHtml(certificateStudent.admNo)}</p><p><strong>Class:</strong> ${escapeHtml(certificateStudent.class)} (${escapeHtml(certificateStudent.section)})</p><p><strong>Session:</strong> ${escapeHtml(activeSession)}</p></div>`,
                    `${certificateType.toUpperCase()} - ${certificateStudent.name}`,
                  );
                }
                addNotification({
                  title: isHindi ? 'प्रमाण पत्र प्रिंट कतार में' : 'Certificate Sent to Print',
                  description: isHindi
                    ? `${certificateStudent?.name} के लिए ${certificateType.toUpperCase()} प्रिंट हो रहा है।`
                    : `Printing official ${certificateType.toUpperCase()} for ${certificateStudent?.name}.`,
                  type: 'success',
                });
                setIsCertificateModalOpen(false);
              }}
            >
              {isHindi ? 'प्रमाण पत्र प्रिंट करें' : 'Print Certificate'}
            </VFButton>
          </>
        }
      >
        {certificateStudent && (
          <div className="p-2 space-y-4 text-xs">
            <div className="p-4 rounded-md border border-border/80 bg-card space-y-3 font-sans">
              <div className="text-center border-b border-border/60 pb-3">
                <h3 className="font-black text-sm uppercase tracking-wider text-foreground">
                  VidyaFloww Senior Secondary Academy
                </h3>
                <p className="text-[10px] text-muted-foreground">CBSE Affiliation No: 2130889 · Sector 14, New Delhi</p>
                <div className="inline-block mt-2 px-3 py-1 rounded bg-muted border border-border">
                  <span className="font-bold text-xs uppercase text-foreground">
                    {certificateType === 'tc'
                      ? 'TRANSFER CERTIFICATE (TC)'
                      : certificateType === 'character'
                      ? 'CHARACTER & CONDUCT CERTIFICATE'
                      : 'BONAFIDE STUDENT CERTIFICATE'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 py-1">
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase block font-bold">{t('col.studentName')}</span>
                  <span className="font-bold text-foreground text-xs">{certificateStudent.name}</span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase block font-bold">Admission / Scholar No</span>
                  <span className="font-mono font-bold text-foreground text-xs">{certificateStudent.admNo}</span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase block font-bold">{t('col.class')}</span>
                  <span className="font-semibold text-foreground text-xs">{certificateStudent.class} (Sec {certificateStudent.section})</span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase block font-bold">Academic Session</span>
                  <span className="font-mono font-semibold text-foreground text-xs">{activeSession}</span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase block font-bold">Father / Guardian</span>
                  <span className="font-medium text-foreground text-xs">{certificateStudent.guardian}</span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase block font-bold">Issue Serial No</span>
                  <span className="font-mono font-bold text-emerald-700 text-xs">
                    {certificateType.toUpperCase()}-{activeSession.substring(0, 4)}-00492
                  </span>
                </div>
              </div>

              {certificateType === 'tc' && (
                <div className="pt-2 border-t border-border/60 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-muted-foreground uppercase block font-bold mb-0.5">TC Reason</label>
                      <VFSelect
                        value={tcReason}
                        onChange={(e) => setTcReason(String(e.target.value))}
                        options={[
                          { value: 'Parent Relocation', label: 'Parent Relocation' },
                          { value: 'Higher Studies', label: 'Higher Studies' },
                          { value: 'Board Stream Change', label: 'Board Stream Change' },
                          { value: 'Personal Reasons', label: 'Personal Reasons' },
                        ]}
                        size="sm"
                        className="w-full bg-muted/60 border-border rounded-md text-xs"
                      />
                    </div>
                    <div>
                      <VFInput
                        label={isHindi ? 'गंतव्य विद्यालय' : 'Destination School'}
                        value={destinationSchool}
                        onChange={(e) => setDestinationSchool(e.target.value)}
                        placeholder={isHindi ? 'जैसे: मॉडर्न स्कूल, नई दिल्ली' : 'e.g. Modern School, Barakhamba'}
                        className="h-8 text-xs bg-muted"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-border/60 flex items-center justify-between text-[10px] text-muted-foreground">
                <span>Verified by Institutional Registrar</span>
                <span className="font-serif italic font-bold text-foreground">Principal Seal & Signature</span>
              </div>
            </div>
          </div>
        )}
      </VFDrawer>

      <VFDrawer
        isOpen={isIdCardModalOpen}
        onClose={() => setIsIdCardModalOpen(false)}
        title={isHindi ? 'छात्र पहचान पत्र (CR-80 मानक)' : 'Student Identity Card (CR-80 Standard)'}
        description={
          isHindi
            ? '85.6mm × 54mm पहचान पत्र कार्ड 19.5:25 पोर्ट्रेट के साथ'
            : 'Standard 85.6mm × 54mm physical card badge with 19.5:25 biometric portrait'
        }
        className="max-w-lg"
        bodyClassName="p-4 sm:p-5 space-y-3"
        footerActions={
          <>
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsIdCardModalOpen(false)}
            >
              {isHindi ? 'बंद करें' : 'Close'}
            </VFButton>
            <VFButton
              size="sm"
              leftIcon={<Printer className="h-4 w-4" />}
              onClick={() => {
                if (idCardStudent) {
                  printHtmlViaIframe(
                    `<div style="font-family:sans-serif;width:320px;border:1px solid #333;padding:16px"><h3>${escapeHtml(idCardStudent.name)}</h3><p>${escapeHtml(idCardStudent.admNo)} · ${escapeHtml(idCardStudent.class)} (${escapeHtml(idCardStudent.section)})</p><p>Session: ${escapeHtml(activeSession)}</p></div>`,
                    `ID Card - ${idCardStudent.name}`,
                  );
                }
                addNotification({
                  title: isHindi ? 'आईडी कार्ड प्रिंट कतार में' : 'ID Card Print Queued',
                  description: isHindi
                    ? `${idCardStudent?.name} के CR-80 कार्ड के लिए प्रिंट संवाद खोला गया।`
                    : `Opened print dialog for ${idCardStudent?.name}'s CR-80 badge.`,
                  type: 'success',
                });
                setIsIdCardModalOpen(false);
              }}
            >
              {isHindi ? 'कार्ड प्रिंट करें (85×54mm)' : 'Print Card (85×54mm)'}
            </VFButton>
          </>
        }
      >
        {idCardStudent && (
          <div className="p-2 flex flex-col items-center justify-center space-y-3">
            <div
              className="w-full max-w-[425px] rounded-md border border-border/80 bg-gradient-to-br from-card via-card to-muted/40 shadow-xl p-4 flex flex-col justify-between relative overflow-hidden"
              style={{ aspectRatio: '85 / 54' }}
            >
              <div className="flex items-center justify-between border-b border-border/60 pb-1.5">
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-foreground">
                    VIDYAFLOWW INTERNATIONAL ACADEMY
                  </h4>
                  <p className="text-[9px] text-muted-foreground">CBSE Affiliated · AY {activeSession}</p>
                </div>
                <span className="text-[9px] font-mono font-bold text-muted-foreground border border-border px-1 rounded">
                  85 × 54 mm
                </span>
              </div>

              <div className="flex items-center gap-3.5 py-1.5">
                <div
                  className="relative overflow-hidden rounded-md border border-border shadow-2xs w-[72px] h-[92px] bg-muted shrink-0 flex items-center justify-center"
                  style={{ aspectRatio: '19.5 / 25' }}
                >
                  {idCardStudent.avatarUrl ? (
                    <img
                      src={idCardStudent.avatarUrl}
                      alt={idCardStudent.name}
                      style={{ aspectRatio: '19.5 / 25' }}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-primary/10 text-primary font-black text-lg flex items-center justify-center">
                      {String(idCardStudent.name || 'ST').slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-0.5 text-xs">
                  <h4 className="font-bold text-foreground text-sm truncate">{idCardStudent.name}</h4>
                  <p className="font-mono text-[11px] text-muted-foreground font-semibold">{idCardStudent.admNo}</p>
                  <p className="text-muted-foreground text-[11px]">
                    {idCardStudent.class} (Sec {idCardStudent.section}) · Roll #{idCardStudent.roll}
                  </p>
                  <div className="flex items-center gap-2 pt-0.5 text-[10px] text-muted-foreground">
                    <span>Blood: <strong>{idCardStudent.bloodGroup || 'B+'}</strong></span>
                    <span>•</span>
                    <span>{idCardStudent.house}</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground font-mono truncate">
                    Emergency: {idCardStudent.phone}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-border/60 pt-1 text-[9px] font-mono text-muted-foreground">
                <div className="flex items-center gap-0.5 h-3.5 opacity-70">
                  <div className="h-full w-0.5 bg-foreground" />
                  <div className="h-full w-1 bg-foreground" />
                  <div className="h-full w-0.5 bg-foreground" />
                  <div className="h-full w-1.5 bg-foreground" />
                  <div className="h-full w-0.5 bg-foreground" />
                  <div className="h-full w-2 bg-foreground" />
                  <div className="h-full w-0.5 bg-foreground" />
                  <div className="h-full w-1 bg-foreground" />
                </div>
                <span>*{idCardStudent.admNo}*</span>
                <span className="text-emerald-700 font-bold">{idCardStudent.idCardStatus || 'Active'}</span>
              </div>
            </div>
          </div>
        )}
      </VFDrawer>

      <VFDrawer
        isOpen={isExportModalOpen}
        onClose={() => { if (!isExporting) setIsExportModalOpen(false); }}
        title="Export Student Directory & Media Package"
        description={`Download structured student records, institutional spreadsheets, and high-resolution 19.5 : 25 photo archives for Academic Session ${activeSession}.`}
        className="max-w-2xl w-full"
        bodyClassName="p-4 sm:p-5 space-y-3"
        footerActions={
          <div className="flex items-center justify-between w-full">
            <div className="text-xs text-muted-foreground font-semibold flex items-center gap-2">
              <span className="h-2 w-2 rounded-[2px] bg-emerald-400 inline-block" />
              <span>
                {currentEnrolledList.length}{' '}
                {isHindi ? 'छात्र निर्यात हेतु चयनित' : 'Students Selected for Export'}
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <VFButton
                variant="outline"
                size="md"
                onClick={() => setIsExportModalOpen(false)}
                disabled={isExporting}
              >
                Cancel
              </VFButton>
              <VFButton
                size="md"
                leftIcon={isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                onClick={handleExecuteExport}
                disabled={isExporting}
                className="font-bold min-w-[160px]"
              >
                {isExporting
                  ? 'Generating...'
                  : exportFormat === 'bundle'
                  ? 'Export Bundle (.zip)'
                  : exportFormat === 'xlsx'
                  ? 'Export Excel (.xlsx)'
                  : 'Export Photos (.zip)'}
              </VFButton>
            </div>
          </div>
        }
      >
        <div className="space-y-5 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-[4px] bg-muted/40 border border-border/80 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-md bg-blue-500/15 text-blue-700 flex items-center justify-center font-black shrink-0 border border-blue-500/30">
                <GraduationCap className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] uppercase font-black text-muted-foreground tracking-wider">Session Context</p>
                <p className="font-bold text-foreground truncate">{activeSession}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-md bg-emerald-500/15 text-emerald-700 flex items-center justify-center font-black shrink-0 border border-emerald-500/30">
                <Users className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] uppercase font-black text-muted-foreground tracking-wider">Total Population</p>
                <p className="font-bold text-foreground truncate">{currentEnrolledList.length} Active Records</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-md bg-purple-500/15 text-purple-700 flex items-center justify-center font-black shrink-0 border border-purple-500/30">
                <ImageIcon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] uppercase font-black text-muted-foreground tracking-wider">Media Format</p>
                <p className="font-bold text-foreground truncate">19.5 : 25 Portrait Aspect</p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <span className="h-5 w-5 rounded-[4px] bg-primary/20 text-primary flex items-center justify-center text-[10px] font-black">1</span>
                {isHindi ? 'निर्यात पैकेज चुनें' : 'Choose Export Package'}
              </label>
              <span className="text-[11px] text-muted-foreground font-medium">
                {isHindi ? 'डेटा और मीडिया बंडल प्रारूप चुनें' : 'Select desired data and media bundle format'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div
                onClick={() => setExportFormat('bundle')}
                className={cn(
                  "p-4 rounded-[4px] border-2 cursor-pointer transition-all duration-200 flex flex-col justify-between relative overflow-hidden group shadow-xs",
                  exportFormat === 'bundle'
                    ? "bg-blue-500/10 border-blue-500/80 shadow-md ring-1 ring-blue-500/40"
                    : "bg-slate-100 border-border/80 hover:border-border hover:bg-slate-100"
                )}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className={cn(
                      "h-10 w-10 rounded-md flex items-center justify-center border transition-all",
                      exportFormat === 'bundle'
                        ? "bg-blue-500/20 text-blue-700 border-blue-500/40"
                        : "bg-muted text-muted-foreground border-border"
                    )}>
                      <Archive className="h-5 w-5" />
                    </div>
                    {exportFormat === 'bundle' ? (
                      <CheckCircle2 className="h-5 w-5 text-blue-700 animate-in zoom-in-50" />
                    ) : (
                      <VFBadge variant="outline" className="text-[10px]">Popular</VFBadge>
                    )}
                  </div>
                  <h4 className="text-sm font-black text-foreground mb-1">Complete Bundle (.zip)</h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Excel master spreadsheet + HD student portraits in standardized 19.5:25 ratio.
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-border/60 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="text-blue-700 font-bold">✓</span> Full demographic columns
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="text-blue-700 font-bold">✓</span> {currentEnrolledList.length} Photos packaged in ZIP
                  </div>
                </div>
              </div>

              <div
                onClick={() => setExportFormat('xlsx')}
                className={cn(
                  "p-4 rounded-[4px] border-2 cursor-pointer transition-all duration-200 flex flex-col justify-between relative overflow-hidden group shadow-xs",
                  exportFormat === 'xlsx'
                    ? "bg-emerald-500/10 border-emerald-500/80 shadow-md ring-1 ring-emerald-500/40"
                    : "bg-slate-100 border-border/80 hover:border-border hover:bg-slate-100"
                )}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className={cn(
                      "h-10 w-10 rounded-md flex items-center justify-center border transition-all",
                      exportFormat === 'xlsx'
                        ? "bg-emerald-500/20 text-emerald-700 border-emerald-500/40"
                        : "bg-muted text-muted-foreground border-border"
                    )}>
                      <FileSpreadsheet className="h-5 w-5" />
                    </div>
                    {exportFormat === 'xlsx' ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-700 animate-in zoom-in-50" />
                    ) : (
                      <VFBadge variant="outline" className="text-[10px]">Fast</VFBadge>
                    )}
                  </div>
                  <h4 className="text-sm font-black text-foreground mb-1">Excel Sheet (.xlsx)</h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Formatted tables with admission IDs, contacts, academic records, and photo filenames.
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-border/60 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="text-emerald-700 font-bold">✓</span> Clean Excel workbook
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="text-emerald-700 font-bold">✓</span> Photo URLs & filenames linked
                  </div>
                </div>
              </div>

              <div
                onClick={() => setExportFormat('zip')}
                className={cn(
                  "p-4 rounded-[4px] border-2 cursor-pointer transition-all duration-200 flex flex-col justify-between relative overflow-hidden group shadow-xs",
                  exportFormat === 'zip'
                    ? "bg-purple-500/10 border-purple-500/80 shadow-md ring-1 ring-purple-500/40"
                    : "bg-slate-100 border-border/80 hover:border-border hover:bg-slate-100"
                )}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className={cn(
                      "h-10 w-10 rounded-md flex items-center justify-center border transition-all",
                      exportFormat === 'zip'
                        ? "bg-purple-500/20 text-purple-700 border-purple-500/40"
                        : "bg-muted text-muted-foreground border-border"
                    )}>
                      <Download className="h-5 w-5" />
                    </div>
                    {exportFormat === 'zip' ? (
                      <CheckCircle2 className="h-5 w-5 text-purple-700 animate-in zoom-in-50" />
                    ) : (
                      <VFBadge variant="outline" className="text-[10px]">Media Only</VFBadge>
                    )}
                  </div>
                  <h4 className="text-sm font-black text-foreground mb-1">Photos ZIP (.zip)</h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Student portraits rendered in exact 19.5:25 ratio with standardized filenames.
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-border/60 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="text-purple-700 font-bold">✓</span> Standardized 19.5:25 aspect
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="text-purple-700 font-bold">✓</span> {currentEnrolledList.length} Images in archive
                  </div>
                </div>
              </div>
            </div>
          </div>

          {(exportFormat === 'zip' || exportFormat === 'bundle') && (
            <div className="p-4 rounded-[4px] bg-slate-100 border border-border/90 space-y-3.5 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <span className="h-5 w-5 rounded-[4px] bg-primary/20 text-primary flex items-center justify-center text-[10px] font-black">2</span>
                  {isHindi ? 'फ़ोटो फ़ाइल नामकरण टेम्पलेट' : 'Photo File Naming Template'}
                </label>
                <span className="text-xs font-bold text-primary flex items-center gap-1.5">
                  <Settings className="h-3.5 w-3.5" />
                  {isHindi ? 'अनुपात: 19.5 : 25' : 'Aspect Ratio: 19.5 : 25'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label
                  onClick={() => setNamingPattern('id-name')}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-md border text-xs font-bold cursor-pointer transition-all",
                    namingPattern === 'id-name'
                      ? "bg-primary/10 border-primary text-foreground shadow-xs"
                      : "bg-card border-border text-muted-foreground hover:text-foreground hover:bg-muted/30"
                  )}
                >
                  <input
                    type="radio"
                    name="naming"
                    checked={namingPattern === 'id-name'}
                    onChange={() => setNamingPattern('id-name')}
                    className="text-primary accent-primary h-4 w-4"
                  />
                  <div>
                    <span className="block font-mono text-xs">{`{Admission ID}-{Student Name}.jpg`}</span>
                    <span className="block text-[10px] text-muted-foreground font-normal mt-0.5">E.g., ADM-2026-001-Aditya_Verma.jpg</span>
                  </div>
                </label>

                <label
                  onClick={() => setNamingPattern('roll-name')}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-md border text-xs font-bold cursor-pointer transition-all",
                    namingPattern === 'roll-name'
                      ? "bg-primary/10 border-primary text-foreground shadow-xs"
                      : "bg-card border-border text-muted-foreground hover:text-foreground hover:bg-muted/30"
                  )}
                >
                  <input
                    type="radio"
                    name="naming"
                    checked={namingPattern === 'roll-name'}
                    onChange={() => setNamingPattern('roll-name')}
                    className="text-primary accent-primary h-4 w-4"
                  />
                  <div>
                    <span className="block font-mono text-xs">{`{Roll No}_{Student Name}.jpg`}</span>
                    <span className="block text-[10px] text-muted-foreground font-normal mt-0.5">E.g., 101_Aditya_Verma.jpg</span>
                  </div>
                </label>

                <label
                  onClick={() => setNamingPattern('name-id')}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-md border text-xs font-bold cursor-pointer transition-all",
                    namingPattern === 'name-id'
                      ? "bg-primary/10 border-primary text-foreground shadow-xs"
                      : "bg-card border-border text-muted-foreground hover:text-foreground hover:bg-muted/30"
                  )}
                >
                  <input
                    type="radio"
                    name="naming"
                    checked={namingPattern === 'name-id'}
                    onChange={() => setNamingPattern('name-id')}
                    className="text-primary accent-primary h-4 w-4"
                  />
                  <div>
                    <span className="block font-mono text-xs">{`{Student Name}_{Admission ID}.jpg`}</span>
                    <span className="block text-[10px] text-muted-foreground font-normal mt-0.5">E.g., Aditya_Verma_ADM-2026-001.jpg</span>
                  </div>
                </label>

                <label
                  onClick={() => setNamingPattern('custom')}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-md border text-xs font-bold cursor-pointer transition-all",
                    namingPattern === 'custom'
                      ? "bg-primary/10 border-primary text-foreground shadow-xs"
                      : "bg-card border-border text-muted-foreground hover:text-foreground hover:bg-muted/30"
                  )}
                >
                  <input
                    type="radio"
                    name="naming"
                    checked={namingPattern === 'custom'}
                    onChange={() => setNamingPattern('custom')}
                    className="text-primary accent-primary h-4 w-4"
                  />
                  <div>
                    <span className="block font-mono text-xs">Custom Column Prefix</span>
                    <span className="block text-[10px] text-muted-foreground font-normal mt-0.5">Select custom unique identifier</span>
                  </div>
                </label>
              </div>

              {namingPattern === 'custom' && (
                <div className="flex items-center gap-3 p-2.5 rounded-md bg-slate-50 border border-border">
                  <span className="text-xs font-bold text-foreground">Unique Column Identifier:</span>
                  <VFSelect
                    value={customColumnKey}
                    onChange={(e) => setCustomColumnKey(String(e.target.value))}
                    options={[
                      { value: 'phone', label: "Guardian's Phone Number" },
                      { value: 'house', label: 'School House' },
                      { value: 'address', label: 'Permanent City / Address' },
                      { value: 'bloodGroup', label: 'Blood Group' },
                    ]}
                    size="sm"
                    className="w-56 bg-white border-border text-xs font-bold text-foreground rounded-md"
                  />
                </div>
              )}

              <div className="p-3 rounded-[4px] bg-slate-50 border border-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-[2px] bg-emerald-400 animate-pulse" />
                  <span className="font-bold text-muted-foreground">
                    {isHindi ? 'नमूना आउटपुट:' : 'Generated Output Sample:'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-primary bg-primary/10 px-2.5 py-1 rounded border border-primary/30">
                    {currentEnrolledList[0] ? getFormattedPhotoName(currentEnrolledList[0]) : 'ADM-2026-001-Aditya_Verma.jpg'}
                  </span>
                  <span className="text-[10px] text-muted-foreground font-bold font-mono">390×500px</span>
                </div>
              </div>
            </div>
          )}

          {isExporting && (
            <div className="p-4 rounded-[4px] bg-primary/10 border border-primary/30 flex items-center gap-3.5 animate-pulse">
              <Loader2 className="h-5 w-5 text-primary animate-spin shrink-0" />
              <div>
                <p className="text-sm font-black text-primary">{exportProgressText}</p>
                <p className="text-xs text-muted-foreground mt-0.5">Please keep this window open while the archive is generated.</p>
              </div>
            </div>
          )}
        </div>
      </VFDrawer>

      {/* ⚙️ CONFIGURE PROFILE FIELDS MODAL */}
      <VFDrawer
        isOpen={isFieldConfigOpen}
        onClose={() => setIsFieldConfigOpen(false)}
        title={isHindi ? 'छात्र प्रोफ़ाइल फ़ील्ड कॉन्फ़िगर करें' : 'Configure Student Profile Fields'}
        description={
          isHindi
            ? 'छात्र प्रोफ़ाइल के लिए कस्टम फ़ील्ड सक्षम, अक्षम और जोड़ें।'
            : 'Customize, enable, disable, and add custom fields for student profiles.'
        }
        className="max-w-xl"
        bodyClassName="p-4 sm:p-5 space-y-3"
        footerActions={
          <VFButton size="sm" onClick={() => setIsFieldConfigOpen(false)}>
            {isHindi ? 'सहेजें एवं लागू करें' : 'Done & Apply'}
          </VFButton>
        }
      >
        <div className="space-y-5 py-1">
          {/* Add New Custom Field Box */}
          <div className="p-4 rounded-[4px] bg-muted/40 border border-border/80 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-foreground">
              <Plus className="h-4 w-4 text-primary" />
              <span>{isHindi ? 'नया कस्टम फ़ील्ड जोड़ें' : 'Add New Custom Field'}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <VFInput
                  label={isHindi ? 'फ़ील्ड शीर्षक' : 'Field Label'}
                  placeholder={isHindi ? 'जैसे: पासपोर्ट नंबर, मातृभाषा' : 'e.g. Passport Number, Mother Tongue, Bus Stop'}
                  value={newFieldLabel}
                  onChange={(e) => setNewFieldLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddCustomField();
                  }}
                  className="h-9 text-xs bg-card"
                />
              </div>
              <div>
                <VFSelect
                  label={isHindi ? 'अनुभाग श्रेणी' : 'Section Category'}
                  value={newFieldCategory}
                  onChange={(e) => setNewFieldCategory(String(e.target.value) as any)}
                  options={[
                    { value: 'personal', label: isHindi ? 'व्यक्तिगत पहचान' : 'Personal Identity' },
                    { value: 'family', label: isHindi ? 'परिवार एवं संपर्क' : 'Family & Contacts' },
                    { value: 'operations', label: isHindi ? 'परिवहन एवं संचालन' : 'Operations & Transport' },
                  ]}
                  size="sm"
                  className="w-full bg-card border border-border rounded-[4px] text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <VFButton
                size="sm"
                variant="outline"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={handleAddCustomField}
                disabled={!newFieldLabel.trim()}
              >
                {isHindi ? 'फ़ील्ड जोड़ें' : 'Add Field'}
              </VFButton>
            </div>
          </div>

          {/* List of Fields grouped by category */}
          {(['personal', 'family', 'operations'] as const).map((cat) => {
            const catFields = dossierFields.filter((f) => f.category === cat);
            const catTitle =
              cat === 'personal'
                ? isHindi
                  ? 'व्यक्तिगत एवं शैक्षणिक पहचान'
                  : 'Personal & Academic Identity'
                : cat === 'family'
                ? isHindi
                  ? 'परिवार एवं आपातकालीन संपर्क'
                  : 'Family & Emergency Contacts'
                : isHindi
                ? 'संचालन, परिवहन एवं चिकित्सा'
                : 'Operations, Transport & Medical';
            return (
              <div key={cat} className="space-y-2">
                <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  {catTitle} ({catFields.filter((f) => f.isVisible).length} / {catFields.length}{' '}
                  {isHindi ? 'सक्रिय' : 'Active'})
                </h5>
                <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
                  {catFields.map((field) => (
                    <div
                      key={field.key}
                      className={cn(
                        "flex items-center justify-between p-2.5 rounded-[4px] border text-xs transition-colors",
                        field.isVisible
                          ? "bg-card border-border/80 text-foreground"
                          : "bg-muted/20 border-border/40 text-muted-foreground"
                      )}
                    >
                      <div className="flex items-center gap-2 flex-1">
                        <VFCheckbox
                          label={field.label}
                          checked={field.isVisible}
                          onChange={() => handleToggleField(field.key)}
                        />
                        {field.isCustom && (
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-[3px] bg-primary/10 text-primary border border-primary/20">
                            {isHindi ? 'कस्टम' : 'Custom'}
                          </span>
                        )}
                      </div>
                      {field.isCustom && (
                        <button
                          onClick={() => handleDeleteCustomField(field.key)}
                          className="text-muted-foreground hover:text-red-700 p-1 rounded-[4px] hover:bg-muted/60 transition-colors cursor-pointer"
                          title={isHindi ? 'कस्टम फ़ील्ड हटाएँ' : 'Delete Custom Field'}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </VFDrawer>
    </VFPageContainer>
  );
}


