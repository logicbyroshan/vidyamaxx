import * as React from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  VFPageContainer,
  VFPageToolbar,
  VFCard,
  VFBadge,
  VFButton,
  VFDataTable,
  VFEmptyState,
  VFSearchBar,
  VFSelect,
  VFInput,
  VFDatePicker,
  VFDrawer,
  VFTextarea,
} from '@vidyafloww/ui';
import {
  BookOpen,
  Book,
  Plus,
  Check,
  Grid,
  Download,
  Edit2,
  Trash2,
  Calendar,
  X,
  UserCheck,
  ClipboardCheck,
  Users,
  Megaphone,
  Clock,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { SUBSYSTEMS, getSubsystemUrl, API_ENDPOINTS } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';

export const Route = createFileRoute('/academics')({
  component: AcademicsPage,
});

export interface PrescribedBook {
  id: string;
  title: string;
  publisher: string;
  type: 'Textbook' | 'Supplementary' | 'Lab Manual' | 'Exemplar' | 'Workbook';
  edition: string;
  code: string;
  isMandatory: boolean;
  digitalAccess: string;
  chapters: string[];
}

export interface ClassSubject {
  mappingId?: string;
  code: string;
  name: string;
  type: 'Core Compulsory' | 'Core Science' | 'Language & Comms' | 'Commerce Core' | 'Skill & IT' | 'Humanities Core' | 'Elective';
  weeklyPeriods: number;
  theoryMarks: number;
  internalMarks: number;
  teacherInCharge: string;
  syllabusChapters: number;
  book?: PrescribedBook;
  status?: 'Active' | 'Elective';
}

export interface ClassSectionInfo {
  id?: string;
  name: string;
  room_number?: string;
  class_teacher_id?: string | null;
}

export interface ClassProfile {
  serverId?: string;
  classId: string;
  className: string;
  hindiClassName: string;
  stage: string;
  sections: string[];
  sectionDetails?: ClassSectionInfo[];
  classMentor: string;
  room: string;
  totalStudents: number;
  subjects: ClassSubject[];
}

export interface AcademicMilestone {
  id: string;
  classId: string;
  title: string;
  term: string;
  startDate: string;
  endDate: string;
  targetSyllabusCoverage: number;
  assessmentType: 'Mid-Term Exam' | 'Periodic Test' | 'Pre-Board Exam' | 'Final CBSE Board' | 'Internal Assessment & Practical';
  status: 'In Progress' | 'Upcoming' | 'Scheduled' | 'Completed';
  notes?: string;
}

const DEFAULT_MILESTONES: AcademicMilestone[] = [
  {
    id: 'MS-10-01',
    classId: 'Class 10',
    title: 'Term 1 Mid-Year Summative Evaluation',
    term: 'Term 1',
    startDate: '2026-04-01',
    endDate: '2026-09-30',
    targetSyllabusCoverage: 50,
    assessmentType: 'Mid-Term Exam',
    status: 'In Progress',
    notes: '50% Prescribed Syllabus Coverage. Assessment submissions to regional accreditation portal.',
  },
  {
    id: 'MS-10-02',
    classId: 'Class 10',
    title: 'Periodic Test 2 (Pen & Paper Review)',
    term: 'Periodic Test 2',
    startDate: '2026-10-12',
    endDate: '2026-10-24',
    targetSyllabusCoverage: 75,
    assessmentType: 'Periodic Test',
    status: 'Upcoming',
    notes: 'Diagnostic assessment covering 75% syllabus with remedial class allocation for borderline students.',
  },
  {
    id: 'MS-10-03',
    classId: 'Class 10',
    title: 'Pre-Board Simulation Examinations',
    term: 'Pre-Board',
    startDate: '2026-12-01',
    endDate: '2026-12-18',
    targetSyllabusCoverage: 100,
    assessmentType: 'Pre-Board Exam',
    status: 'Scheduled',
    notes: '100% full syllabus coverage under official 3-hour CBSE board pattern simulation.',
  },
  {
    id: 'MS-10-04',
    classId: 'Class 10',
    title: 'CBSE All India Secondary School Exam (AISSE)',
    term: 'Final Board',
    startDate: '2027-02-15',
    endDate: '2027-03-28',
    targetSyllabusCoverage: 100,
    assessmentType: 'Final CBSE Board',
    status: 'Scheduled',
    notes: 'Final board accreditation and external theory/practical evaluations.',
  },
];

const INITIAL_CLASSES: Record<string, ClassProfile> = {
  'Class 10': {
    classId: 'Class 10',
    className: 'Class 10',
    hindiClassName: 'क्लास 10',
    stage: 'Secondary Board Examination (CBSE)',
    sections: ['Class 10-A', 'Class 10-B', 'Class 10-C'],
    classMentor: 'Dr. Rajesh Sharma',
    room: 'Room 201',
    totalStudents: 114,
    subjects: [
      {
        code: 'SUB-10-MTH',
        name: 'Mathematics (Standard & Basic)',
        type: 'Core Compulsory',
        weeklyPeriods: 6,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Dr. Rajesh Sharma',
        syllabusChapters: 14,
        status: 'Active',
        book: {
          id: 'BK-10-MTH-1',
          title: 'Mathematics – Textbook for Class X',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Rationalized Edition',
          code: 'NCERT Code: 1062',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA & NCERT Portal',
          chapters: ['Real Numbers', 'Polynomials', 'Pair of Linear Equations', 'Quadratic Equations', 'Arithmetic Progressions', 'Triangles', 'Coordinate Geometry', 'Introduction to Trigonometry', 'Some Applications of Trigonometry', 'Circles', 'Areas Related to Circles', 'Surface Areas & Volumes', 'Statistics', 'Probability'],
        },
      },
      {
        code: 'SUB-10-SCI',
        name: 'Science (Physics, Chemistry & Biology)',
        type: 'Core Science',
        weeklyPeriods: 6,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mrs. Sunita Verma',
        syllabusChapters: 13,
        status: 'Active',
        book: {
          id: 'BK-10-SCI-1',
          title: 'Science – Textbook for Class X',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Rationalized Edition',
          code: 'NCERT Code: 1064',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA & NCERT Portal',
          chapters: ['Chemical Reactions & Equations', 'Acids, Bases & Salts', 'Metals & Non-metals', 'Carbon & its Compounds', 'Life Processes', 'Control & Coordination', 'How do Organisms Reproduce?', 'Heredity', 'Light – Reflection & Refraction', 'The Human Eye & Colourful World', 'Electricity', 'Magnetic Effects of Electric Current', 'Our Environment'],
        },
      },
      {
        code: 'SUB-10-ENG',
        name: 'English Language & Literature (184)',
        type: 'Language & Comms',
        weeklyPeriods: 5,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mr. Arvind Gupta',
        syllabusChapters: 18,
        status: 'Active',
        book: {
          id: 'BK-10-ENG-1',
          title: 'First Flight – Textbook in English for Class X',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 1059',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA / School Portal',
          chapters: ['A Letter to God', 'Nelson Mandela: Long Walk to Freedom', 'Two Stories about Flying', 'From the Diary of Anne Frank', 'Glimpses of India', 'Mijbil the Otter', 'Madam Rides the Bus', 'The Sermon at Benares', 'The Proposal (Play)'],
        },
      },
      {
        code: 'SUB-10-SST',
        name: 'Social Science (Hist, Geo, Civ, Econ)',
        type: 'Core Compulsory',
        weeklyPeriods: 5,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Ms. Pooja Rao',
        syllabusChapters: 19,
        status: 'Active',
        book: {
          id: 'BK-10-SST-1',
          title: 'Social Science: India & Contemporary World (Class X)',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 1065',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['The Rise of Nationalism in Europe', 'Nationalism in India', 'Making of a Global World', 'Resources & Development', 'Agriculture', 'Manufacturing Industries', 'Power-sharing & Federalism', 'Political Parties', 'Development & Sectors of Indian Economy', 'Money and Credit'],
        },
      },
      {
        code: 'SUB-10-HIN',
        name: 'Hindi Course A (002)',
        type: 'Language & Comms',
        weeklyPeriods: 4,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Dr. Manoj Nair',
        syllabusChapters: 14,
        status: 'Active',
        book: {
          id: 'BK-10-HIN-1',
          title: 'क्षितिज भाग-२ (Kshitij Bhag 2 – मुख्य पाठ्यपुस्तक)',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 1057',
          isMandatory: true,
          digitalAccess: 'DIKSHA पोर्टल पर उपलब्ध',
          chapters: ['सूरदास के पद', 'राम-लक्ष्मण-परशुराम संवाद', 'उत्साह / अट नहीं रही है', 'यह दंतुरित मुस्कान', 'नेताजी का चश्मा', 'बालगोबिन भगत', 'लखनवी अंदाज़', 'एक कहानी यह भी'],
        },
      },
      {
        code: 'SUB-10-IT',
        name: 'Information Technology (Skill 402)',
        type: 'Skill & IT',
        weeklyPeriods: 4,
        theoryMarks: 50,
        internalMarks: 50,
        teacherInCharge: 'Mr. Deepak Mishra',
        syllabusChapters: 9,
        status: 'Active',
        book: {
          id: 'BK-10-IT-1',
          title: 'Information Technology (Subject Code 402) Class X',
          publisher: 'CBSE Curriculum',
          type: 'Textbook',
          edition: '2026–27 Official Skill Curriculum',
          code: 'CBSE-IT-402',
          isMandatory: true,
          digitalAccess: 'CBSE Academic Official Digital PDF',
          chapters: ['Communication Skills', 'Self-Management Skills', 'ICT Skills', 'Entrepreneurial Skills', 'Digital Documentation (Advanced)', 'Electronic Spreadsheet (Advanced)', 'Database Management System (RDBMS MySQL)', 'Web Applications & Security'],
        },
      },
    ],
  },
  'Class 12-Sci': {
    classId: 'Class 12-Sci',
    className: 'Class 12 (Science)',
    hindiClassName: 'क्लास 12 (साइंस)',
    stage: 'Senior Secondary – Science (PCM/PCB Stream)',
    sections: ['Class 12-Sci A', 'Class 12-Sci B'],
    classMentor: 'Dr. Rajesh Sharma',
    room: 'Lab 102',
    totalStudents: 78,
    subjects: [
      {
        code: 'SUB-12-PHY',
        name: 'Physics (Theory & Practical)',
        type: 'Core Science',
        weeklyPeriods: 6,
        theoryMarks: 70,
        internalMarks: 30,
        teacherInCharge: 'Dr. Rajesh Sharma',
        syllabusChapters: 14,
        status: 'Active',
        book: {
          id: 'BK-12-PHY-1',
          title: 'Physics Part-I & Part-II (Class XII)',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 1214 & 1215',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['Electric Charges & Fields', 'Electrostatic Potential & Capacitance', 'Current Electricity', 'Moving Charges & Magnetism', 'Magnetism & Matter', 'Electromagnetic Induction', 'Alternating Current', 'Electromagnetic Waves', 'Ray Optics & Optical Instruments', 'Wave Optics', 'Dual Nature of Radiation & Matter', 'Atoms', 'Nuclei', 'Semiconductor Electronics'],
        },
      },
      {
        code: 'SUB-12-CHM',
        name: 'Chemistry (Physical, Organic & Inorganic)',
        type: 'Core Science',
        weeklyPeriods: 6,
        theoryMarks: 70,
        internalMarks: 30,
        teacherInCharge: 'Mrs. Sunita Verma',
        syllabusChapters: 10,
        status: 'Active',
        book: {
          id: 'BK-12-CHM-1',
          title: 'Chemistry Part-I & Part-II (Class XII)',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 1217 & 1218',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['Solutions', 'Electrochemistry', 'Chemical Kinetics', 'd- and f-Block Elements', 'Coordination Compounds', 'Haloalkanes & Haloarenes', 'Alcohols, Phenols & Ethers', 'Aldehydes, Ketones & Carboxylic Acids', 'Amines', 'Biomolecules'],
        },
      },
      {
        code: 'SUB-12-MTH',
        name: 'Mathematics (Part I & II)',
        type: 'Core Compulsory',
        weeklyPeriods: 6,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mr. Amit Das',
        syllabusChapters: 13,
        status: 'Active',
        book: {
          id: 'BK-12-MTH-1',
          title: 'Mathematics Part-I & Part-II (Class XII)',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 1211 & 1212',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['Relations & Functions', 'Inverse Trigonometric Functions', 'Matrices', 'Determinants', 'Continuity & Differentiability', 'Application of Derivatives', 'Integrals', 'Application of Integrals', 'Differential Equations', 'Vector Algebra', 'Three Dimensional Geometry', 'Linear Programming', 'Probability'],
        },
      },
      {
        code: 'SUB-12-BIO',
        name: 'Biology (Theory & Practical)',
        type: 'Core Science',
        weeklyPeriods: 6,
        theoryMarks: 70,
        internalMarks: 30,
        teacherInCharge: 'Dr. Manoj Nair',
        syllabusChapters: 13,
        status: 'Elective',
        book: {
          id: 'BK-12-BIO-1',
          title: 'Biology – Textbook for Class XII',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 1219',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['Sexual Reproduction in Flowering Plants', 'Human Reproduction', 'Reproductive Health', 'Principles of Inheritance & Variation', 'Molecular Basis of Inheritance', 'Evolution', 'Human Health & Disease', 'Microbes in Human Welfare', 'Biotechnology Principles & Processes', 'Biotechnology Applications', 'Organisms & Populations', 'Ecosystem', 'Biodiversity & Conservation'],
        },
      },
      {
        code: 'SUB-12-ENG',
        name: 'English Core (301)',
        type: 'Language & Comms',
        weeklyPeriods: 5,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mr. Arvind Gupta',
        syllabusChapters: 16,
        status: 'Active',
        book: {
          id: 'BK-12-ENG-1',
          title: 'Flamingo – English Reader Class XII',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 1201',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['The Last Lesson', 'Lost Spring', 'Deep Water', 'The Rattrap', 'Indigo', 'Poets and Pancakes', 'The Interview', 'Going Places', 'My Mother at Sixty-Six', 'Keeping Quiet', 'A Thing of Beauty', 'A Roadside Stand', 'Aunt Jennifer\'s Tigers'],
        },
      },
      {
        code: 'SUB-12-CS',
        name: 'Computer Science with Python (083)',
        type: 'Skill & IT',
        weeklyPeriods: 5,
        theoryMarks: 70,
        internalMarks: 30,
        teacherInCharge: 'Mr. Deepak Mishra',
        syllabusChapters: 12,
        status: 'Elective',
        book: {
          id: 'BK-12-CS-1',
          title: 'Computer Science with Python by Sumita Arora (Class XII)',
          publisher: 'Dhanpat Rai & Co.',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'ISBN: 978-8183189912',
          isMandatory: true,
          digitalAccess: 'Computer Lab Reference & Digital Repository',
          chapters: ['Python Review Tour', 'Functions', 'File Handling (Text, Binary, CSV)', 'Data Structures (Stack)', 'Computer Networks', 'Database Management & SQL', 'Interface Python with SQL'],
        },
      },
    ],
  },
  'Class 12-Com': {
    classId: 'Class 12-Com',
    className: 'Class 12 (Commerce)',
    hindiClassName: 'क्लास 12 (कॉमर्स)',
    stage: 'Senior Secondary – Commerce & Accountancy',
    sections: ['Class 12-Com A'],
    classMentor: 'Mrs. S. Joshi',
    room: 'Room 302',
    totalStudents: 34,
    subjects: [
      {
        code: 'SUB-12-ACC',
        name: 'Accountancy (Company & Partnership)',
        type: 'Commerce Core',
        weeklyPeriods: 6,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mrs. S. Joshi',
        syllabusChapters: 10,
        status: 'Active',
        book: {
          id: 'BK-12-ACC-1',
          title: 'Double Entry Book Keeping – T.S. Grewal (Class XII)',
          publisher: 'Sultan Chand & Sons',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'ISBN: 978-9391090123',
          isMandatory: true,
          digitalAccess: 'School Library & ERP Prescribed',
          chapters: ['Accounting for Partnership Firms', 'Reconstitution of a Partnership Firm', 'Dissolution of Partnership', 'Accounting for Share Capital & Debentures', 'Financial Statements of a Company', 'Cash Flow Statement'],
        },
      },
      {
        code: 'SUB-12-BST',
        name: 'Business Studies (Management & Finance)',
        type: 'Commerce Core',
        weeklyPeriods: 6,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mr. Deepak Mishra',
        syllabusChapters: 12,
        status: 'Active',
        book: {
          id: 'BK-12-BST-1',
          title: 'Business Studies: Principles and Functions of Management',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 1222',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['Nature and Significance of Management', 'Principles of Management', 'Business Environment', 'Planning', 'Organising', 'Staffing', 'Directing', 'Controlling', 'Financial Management', 'Financial Markets', 'Marketing Management', 'Consumer Protection'],
        },
      },
      {
        code: 'SUB-12-ECO',
        name: 'Economics (Macroeconomics & Indian Economy)',
        type: 'Commerce Core',
        weeklyPeriods: 5,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Dr. Rajesh Sharma',
        syllabusChapters: 12,
        status: 'Active',
        book: {
          id: 'BK-12-ECO-1',
          title: 'Introductory Macroeconomics & Indian Economy (Class XII)',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 1224',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['National Income & Related Aggregates', 'Money & Banking', 'Determination of Income & Employment', 'Government Budget', 'Balance of Payments', 'Development Experiences of India 1947–1990', 'Economic Reforms Since 1991', 'Current Challenges Facing Indian Economy'],
        },
      },
      {
        code: 'SUB-12-ENG',
        name: 'English Core (301)',
        type: 'Language & Comms',
        weeklyPeriods: 5,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mr. Arvind Gupta',
        syllabusChapters: 16,
        status: 'Active',
        book: {
          id: 'BK-12-ENG-C1',
          title: 'Flamingo – English Reader Class XII',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 1201',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['The Last Lesson', 'Lost Spring', 'Deep Water', 'The Rattrap', 'Indigo', 'Poetry & Reading Section'],
        },
      },
      {
        code: 'SUB-12-AMTH',
        name: 'Applied Mathematics (241)',
        type: 'Commerce Core',
        weeklyPeriods: 5,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mr. Amit Das',
        syllabusChapters: 8,
        status: 'Elective',
        book: {
          id: 'BK-12-AMTH-1',
          title: 'Applied Mathematics for Class 12 – M.L. Aggarwal',
          publisher: 'Arya Publishing Company',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'ISBN: 978-8178558914',
          isMandatory: true,
          digitalAccess: 'Available in Central School Library',
          chapters: ['Numbers, Quantification & Applications', 'Algebra', 'Calculus for Commerce', 'Probability Distributions', 'Inferential Statistics', 'Time-based Data & Index Numbers', 'Financial Mathematics', 'Linear Programming'],
        },
      },
    ],
  },
  'Class 9': {
    classId: 'Class 9',
    className: 'Class 9',
    hindiClassName: 'क्लास 9',
    stage: 'Secondary Foundation (CBSE)',
    sections: ['Class 9-A', 'Class 9-B'],
    classMentor: 'Mrs. Sunita Verma',
    room: 'Room 101',
    totalStudents: 74,
    subjects: [
      {
        code: 'SUB-9-MTH',
        name: 'Mathematics (041)',
        type: 'Core Compulsory',
        weeklyPeriods: 6,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Dr. Rajesh Sharma',
        syllabusChapters: 12,
        status: 'Active',
        book: {
          id: 'BK-9-MTH-1',
          title: 'Mathematics – Textbook for Class IX',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 0962',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['Number Systems', 'Polynomials', 'Coordinate Geometry', 'Linear Equations in Two Variables', 'Lines and Angles', 'Triangles', 'Quadrilaterals', 'Circles', 'Heron\'s Formula', 'Surface Areas and Volumes', 'Statistics'],
        },
      },
      {
        code: 'SUB-9-SCI',
        name: 'Science (Physics, Chemistry, Biology)',
        type: 'Core Science',
        weeklyPeriods: 6,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mrs. Sunita Verma',
        syllabusChapters: 12,
        status: 'Active',
        book: {
          id: 'BK-9-SCI-1',
          title: 'Science – Textbook for Class IX',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 0964',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['Matter in Our Surroundings', 'Is Matter Around Us Pure', 'Atoms and Molecules', 'Structure of the Atom', 'The Fundamental Unit of Life', 'Tissues', 'Motion', 'Force and Laws of Motion', 'Gravitation', 'Work and Energy', 'Sound'],
        },
      },
      {
        code: 'SUB-9-ENG',
        name: 'English Language & Literature (184)',
        type: 'Language & Comms',
        weeklyPeriods: 5,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mr. Arvind Gupta',
        syllabusChapters: 19,
        status: 'Active',
        book: {
          id: 'BK-9-ENG-1',
          title: 'Beehive – Textbook in English for Class IX',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 0959',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['The Fun They Had', 'The Sound of Music', 'The Little Girl', 'A Truly Beautiful Mind', 'The Snake and the Mirror', 'My Childhood', 'Reach for the Top', 'Kathmandu', 'If I Were You'],
        },
      },
      {
        code: 'SUB-9-SST',
        name: 'Social Science (Hist, Geo, Civ, Econ)',
        type: 'Core Compulsory',
        weeklyPeriods: 5,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Ms. Pooja Rao',
        syllabusChapters: 16,
        status: 'Active',
        book: {
          id: 'BK-9-SST-1',
          title: 'Social Science: India and Contemporary World – I',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 0965',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['The French Revolution', 'Socialism in Europe & Russian Revolution', 'Nazism & Rise of Hitler', 'India – Size & Location', 'Physical Features of India', 'Drainage', 'Climate', 'What is Democracy? Why Democracy?', 'Constitutional Design', 'Electoral Politics', 'The Story of Village Palampur', 'People as Resource'],
        },
      },
      {
        code: 'SUB-9-AI',
        name: 'Artificial Intelligence (Skill 417)',
        type: 'Skill & IT',
        weeklyPeriods: 4,
        theoryMarks: 50,
        internalMarks: 50,
        teacherInCharge: 'Mr. Deepak Mishra',
        syllabusChapters: 6,
        status: 'Active',
        book: {
          id: 'BK-9-AI-1',
          title: 'Artificial Intelligence Curriculum Handbook Class IX',
          publisher: 'CBSE & Intel',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'CBSE-AI-417',
          isMandatory: true,
          digitalAccess: 'Official CBSE Skill Education Portal',
          chapters: ['Introduction to AI', 'AI Project Cycle', 'Neural Networks', 'Python for AI Basics', 'Data Literacy and Computer Vision Foundations'],
        },
      },
    ],
  },
  'Class 8': {
    classId: 'Class 8',
    className: 'Class 8',
    hindiClassName: 'क्लास 8',
    stage: 'Middle School (Upper Primary)',
    sections: ['Class 8-A', 'Class 8-B'],
    classMentor: 'Ms. Pooja Rao',
    room: 'Room 103',
    totalStudents: 68,
    subjects: [
      {
        code: 'SUB-8-MTH',
        name: 'Mathematics',
        type: 'Core Compulsory',
        weeklyPeriods: 6,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mr. Amit Das',
        syllabusChapters: 13,
        status: 'Active',
        book: {
          id: 'BK-8-MTH-1',
          title: 'Mathematics – Textbook for Class VIII',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 0862',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['Rational Numbers', 'Linear Equations in One Variable', 'Understanding Quadrilaterals', 'Data Handling', 'Squares and Square Roots', 'Cubes and Cube Roots', 'Comparing Quantities', 'Algebraic Expressions', 'Mensuration', 'Exponents and Powers'],
        },
      },
      {
        code: 'SUB-8-SCI',
        name: 'Science',
        type: 'Core Science',
        weeklyPeriods: 6,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mrs. Sunita Verma',
        syllabusChapters: 13,
        status: 'Active',
        book: {
          id: 'BK-8-SCI-1',
          title: 'Science – Textbook for Class VIII',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 0864',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['Crop Production & Management', 'Microorganisms: Friend and Foe', 'Coal and Petroleum', 'Combustion and Flame', 'Conservation of Plants and Animals', 'Reproduction in Animals', 'Force and Pressure', 'Friction', 'Sound', 'Chemical Effects of Electric Current', 'Light'],
        },
      },
      {
        code: 'SUB-8-ENG',
        name: 'English (Honeydew)',
        type: 'Language & Comms',
        weeklyPeriods: 5,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mr. Arvind Gupta',
        syllabusChapters: 16,
        status: 'Active',
        book: {
          id: 'BK-8-ENG-1',
          title: 'Honeydew – Textbook in English Class VIII',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 0859',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['The Best Christmas Present in the World', 'The Tsunami', 'Glimpses of the Past', 'Bepin Choudhury\'s Lapse of Memory', 'The Summit Within', 'This is Jody\'s Fawn', 'A Short Monsoon Diary'],
        },
      },
      {
        code: 'SUB-8-HIN',
        name: 'Hindi (वसंत भाग-३)',
        type: 'Language & Comms',
        weeklyPeriods: 4,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Dr. Manoj Nair',
        syllabusChapters: 14,
        status: 'Active',
        book: {
          id: 'BK-8-HIN-1',
          title: 'वसंत भाग-३ (Vasant Bhag 3 – मुख्य पाठ्यपुस्तक)',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 0857',
          isMandatory: true,
          digitalAccess: 'DIKSHA पोर्टल पर उपलब्ध',
          chapters: ['ध्वनि', 'लाख की चूड़ियाँ', 'बस की यात्रा', 'दीवानों की हस्ती', 'चिट्ठियों की अनूठी दुनिया', 'भगवान के डाकिए'],
        },
      },
      {
        code: 'SUB-8-CS',
        name: 'Computer Science & Coding Foundation',
        type: 'Skill & IT',
        weeklyPeriods: 4,
        theoryMarks: 50,
        internalMarks: 50,
        teacherInCharge: 'Mr. Deepak Mishra',
        syllabusChapters: 8,
        status: 'Active',
        book: {
          id: 'BK-8-CS-1',
          title: 'Touchpad Plus Ver 2.0 (Coding & AI Class VIII)',
          publisher: 'Orange Education',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'ISBN: 978-9388514939',
          isMandatory: true,
          digitalAccess: 'School Computer Lab Repository',
          chapters: ['Networking Concepts', 'App Development', 'Python Conditional Statements', 'Python Loops', 'Artificial Intelligence Domains'],
        },
      },
    ],
  },
  'Class 6': {
    classId: 'Class 6',
    className: 'Class 6',
    hindiClassName: 'क्लास 6',
    stage: 'Middle School Entry (Class 6)',
    sections: ['Class 6-A', 'Class 6-B'],
    classMentor: 'Dr. Manoj Nair',
    room: 'Room 105',
    totalStudents: 62,
    subjects: [
      {
        code: 'SUB-6-MTH',
        name: 'Mathematics',
        type: 'Core Compulsory',
        weeklyPeriods: 6,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mr. Amit Das',
        syllabusChapters: 12,
        status: 'Active',
        book: {
          id: 'BK-6-MTH-1',
          title: 'Mathematics – Textbook for Class VI',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 0662',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['Knowing Our Numbers', 'Whole Numbers', 'Playing with Numbers', 'Basic Geometrical Ideas', 'Understanding Elementary Shapes', 'Integers', 'Fractions', 'Decimals', 'Data Handling', 'Mensuration', 'Algebra', 'Ratio and Proportion'],
        },
      },
      {
        code: 'SUB-6-SCI',
        name: 'Science (Curiosity Science)',
        type: 'Core Science',
        weeklyPeriods: 6,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mrs. Sunita Verma',
        syllabusChapters: 11,
        status: 'Active',
        book: {
          id: 'BK-6-SCI-1',
          title: 'Curiosity – Science Textbook for Class VI',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 NCF Edition',
          code: 'NCERT Code: 0664',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['The Wonderful World of Science', 'Diversity in the Living World', 'Mindful Eating: A Path to a Healthy Body', 'Exploring Magnets', 'Measurement of Length and Motion', 'Materials Around Us', 'Temperature and its Measurement', 'A Journey through States of Water', 'Methods of Separation in Everyday Life', 'Living Creatures', 'Nature\'s Treasures'],
        },
      },
      {
        code: 'SUB-6-ENG',
        name: 'English (Poorvi)',
        type: 'Language & Comms',
        weeklyPeriods: 5,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mr. Arvind Gupta',
        syllabusChapters: 12,
        status: 'Active',
        book: {
          id: 'BK-6-ENG-1',
          title: 'Poorvi – Textbook in English for Class VI',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 NCF Edition',
          code: 'NCERT Code: 0659',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['Fables and Folk Tales', 'Friendship', 'Nurturing Nature', 'Sports and Wellness', 'Culture and Tradition'],
        },
      },
    ],
  },
  'Class 11-Sci': {
    classId: 'Class 11-Sci',
    className: 'Class 11 (Science)',
    hindiClassName: 'क्लास 11 (साइंस)',
    stage: 'Senior Secondary – Science Stream',
    sections: ['Class 11-Sci A'],
    classMentor: 'Dr. Manoj Nair',
    room: 'Lab 204',
    totalStudents: 35,
    subjects: [
      {
        code: 'SUB-11-PHY',
        name: 'Physics (Theory & Practical)',
        type: 'Core Science',
        weeklyPeriods: 6,
        theoryMarks: 70,
        internalMarks: 30,
        teacherInCharge: 'Dr. Rajesh Sharma',
        syllabusChapters: 14,
        status: 'Active',
        book: {
          id: 'BK-11-PHY-1',
          title: 'Physics Part-I & Part-II (Class XI)',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 1114 & 1115',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['Units and Measurements', 'Motion in a Straight Line', 'Motion in a Plane', 'Laws of Motion', 'Work, Energy and Power', 'System of Particles and Rotational Motion', 'Gravitation', 'Mechanical Properties of Solids', 'Mechanical Properties of Fluids', 'Thermal Properties of Matter', 'Thermodynamics', 'Kinetic Theory', 'Oscillations', 'Waves'],
        },
      },
      {
        code: 'SUB-11-CHM',
        name: 'Chemistry (Theory & Practical)',
        type: 'Core Science',
        weeklyPeriods: 6,
        theoryMarks: 70,
        internalMarks: 30,
        teacherInCharge: 'Mrs. Sunita Verma',
        syllabusChapters: 9,
        status: 'Active',
        book: {
          id: 'BK-11-CHM-1',
          title: 'Chemistry Part-I & Part-II (Class XI)',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 1117 & 1118',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['Some Basic Concepts of Chemistry', 'Structure of Atom', 'Classification of Elements and Periodicity in Properties', 'Chemical Bonding and Molecular Structure', 'Chemical Thermodynamics', 'Equilibrium', 'Redox Reactions', 'Organic Chemistry: Basic Principles', 'Hydrocarbons'],
        },
      },
      {
        code: 'SUB-11-MTH',
        name: 'Mathematics (041)',
        type: 'Core Compulsory',
        weeklyPeriods: 6,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mr. Amit Das',
        syllabusChapters: 14,
        status: 'Active',
        book: {
          id: 'BK-11-MTH-1',
          title: 'Mathematics – Textbook for Class XI',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 1111',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['Sets', 'Relations & Functions', 'Trigonometric Functions', 'Complex Numbers', 'Linear Inequalities', 'Permutations & Combinations', 'Binomial Theorem', 'Sequences & Series', 'Straight Lines', 'Conic Sections', 'Introduction to 3D Geometry', 'Limits and Derivatives', 'Statistics', 'Probability'],
        },
      },
      {
        code: 'SUB-11-ENG',
        name: 'English Core (301)',
        type: 'Language & Comms',
        weeklyPeriods: 5,
        theoryMarks: 80,
        internalMarks: 20,
        teacherInCharge: 'Mr. Arvind Gupta',
        syllabusChapters: 14,
        status: 'Active',
        book: {
          id: 'BK-11-ENG-1',
          title: 'Hornbill – Textbook in English for Class XI',
          publisher: 'NCERT',
          type: 'Textbook',
          edition: '2026–27 Edition',
          code: 'NCERT Code: 1101',
          isMandatory: true,
          digitalAccess: 'Available on DIKSHA Portal',
          chapters: ['The Portrait of a Lady', 'We\'re Not Afraid to Die... if We Can All Be Together', 'Discovering Tut: the Saga Continues', 'The Adventure', 'Silk Road', 'Poetry Sections'],
        },
      },
    ],
  },
};

const CURRICULUM_URL = '/api/v1/academics/curriculum/';

interface ClassTeacherNotes {
  monitors: string;
  roomNote: string;
  ptmNote: string;
  remarks: string;
}

interface SyllabusChapter {
  id: string;
  title: string;
  completed: boolean;
}

interface CurriculumSnapshot {
  chapters: Record<string, SyllabusChapter[]>;
  notes: Record<string, ClassTeacherNotes>;
  editable_subjects: string[];
  class_teacher_grades: string[];
}

function AcademicsPage() {
  const school = useGlobalStore((s) => s.activeMembership?.school_id ?? s.currentUser?.active_school_id);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const membership = useGlobalStore((s) => s.activeMembership?.id);
  const scope = JSON.stringify([school, branch, membership]);
  return <AcademicsWorkspace key={scope} scope={scope} />;
}

function AcademicsWorkspace({ scope }: { scope: string }) {
  const { addNotification, activeMembership, currentUser } = useGlobalStore();
  const navigate = useNavigate();
  const isTeacher = (activeMembership?.user_type || currentUser?.user_type) === 'STAFF';
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const currentTeacherName = (currentUser?.full_name || '').trim().toLowerCase();
  const currentTeacherId = currentUser?.id ? String(currentUser.id) : '';

  React.useEffect(() => {
    document.title = (isHindi ? 'अकादमिक्स' : 'Academics') + ' \u2013 VidyaFloww';
  }, [isHindi]);

  // Selected Class & Views (starts on Classes directory hub)
  const [openedClassId, setOpenedClassId] = React.useState<string | null>(null);
  const [classSearch, setClassSearch] = React.useState('');
  const [classFilterMode, setClassFilterMode] = React.useState<'all' | 'ct'>('all');
  const [selectedClassId, setSelectedClassId] = React.useState<string>('Class 10');
  const [activeView, setActiveView] = React.useState<'subjects' | 'overview' | 'class-teacher'>('subjects');
  const [classesData, setClassesData] = React.useState<Record<string, ClassProfile>>(INITIAL_CLASSES);
  const [teacherSubjectsByClass, setTeacherSubjectsByClass] = React.useState<Record<string, string[]>>({});
  const [loadedBackendClassKeys, setLoadedBackendClassKeys] = React.useState<string[]>([]);

  const queryClient = useQueryClient();
  const curriculumKey = ['academics-curriculum', scope] as const;
  const curriculum = useQuery({
    queryKey: curriculumKey,
    queryFn: async ({ signal }) => (await apiClient.get<CurriculumSnapshot>(CURRICULUM_URL, { signal })).data,
  });
  const [isCtNotesDrawerOpen, setIsCtNotesDrawerOpen] = React.useState(false);
  const [ctNotesForm, setCtNotesForm] = React.useState<ClassTeacherNotes>({
    monitors: '',
    roomNote: '',
    ptmNote: '',
    remarks: '',
  });
  const [syllabusTarget, setSyllabusTarget] = React.useState<ClassSubject | null>(null);
  const [newChapterTitle, setNewChapterTitle] = React.useState('');
  const chapterSave = useMutation({
    mutationFn: async ({ id, chapters }: { id: string; chapters: SyllabusChapter[] }) =>
      (await apiClient.put<{ chapters: SyllabusChapter[] }>(`${CURRICULUM_URL}subjects/${id}/`, { chapters })).data,
    onSuccess: ({ chapters }, { id }) => {
      queryClient.setQueryData<CurriculumSnapshot>(curriculumKey, (previous) =>
        previous && { ...previous, chapters: { ...previous.chapters, [id]: chapters } },
      );
    },
    onError: () => toast.error(isHindi ? 'पाठ्यक्रम सहेजा नहीं जा सका।' : 'Could not save syllabus progress.'),
  });
  const noteSave = useMutation({
    mutationFn: async ({ id, content }: { id: string; content: ClassTeacherNotes }) =>
      (await apiClient.put<ClassTeacherNotes>(`${CURRICULUM_URL}class-notes/${id}/`, content)).data,
    onSuccess: (content, { id }) => {
      queryClient.setQueryData<CurriculumSnapshot>(curriculumKey, (previous) =>
        previous && { ...previous, notes: { ...previous.notes, [id]: content } },
      );
      setIsCtNotesDrawerOpen(false);
      toast.success(isHindi ? 'क्लास टीचर नोट्स सहेजे गए' : 'Class Teacher Notes Saved');
    },
    onError: () => toast.error(isHindi ? 'नोट्स सहेजे नहीं जा सके।' : 'Could not save class teacher notes.'),
  });

  const getChaptersForSubject = (sub: ClassSubject): SyllabusChapter[] => {
    const saved = sub.mappingId ? curriculum.data?.chapters[sub.mappingId] : undefined;
    if (saved) return saved;
    if (sub.book?.chapters?.length) {
      return sub.book.chapters.map((ch, idx) => ({ id: `ch-${idx}`, title: ch, completed: false }));
    }
    return Array.from({ length: Math.min(sub.syllabusChapters || 5, 12) }, (_, idx) => ({
      id: `ch-${idx}`,
      title: `Chapter ${idx + 1}`,
      completed: false,
    }));
  };
  const persistChapters = (sub: ClassSubject, chapters: SyllabusChapter[], clearTitle = false) => {
    if (!sub.mappingId || chapterSave.isPending) return;
    chapterSave.mutate({ id: sub.mappingId, chapters }, {
      onSuccess: () => { if (clearTitle) setNewChapterTitle(''); },
    });
  };

  const normalizeGradeKey = React.useCallback((raw?: string): string => {
    const cleaned = (raw || '').trim();
    if (!cleaned) return '';
    const withoutPrefix = cleaned.toLowerCase().startsWith('class ') ? cleaned.slice(6).trim() : cleaned;
    // Strip section suffix e.g. "10-A" -> "10", keep stream labels if present
    const dashMatch = withoutPrefix.match(/^(\d+)\s*[-]\s*[A-Za-z0-9]+$/);
    if (dashMatch) return `Class ${dashMatch[1]}`;
    return withoutPrefix.toLowerCase().startsWith('class') ? withoutPrefix : `Class ${withoutPrefix}`;
  }, []);

  const isClassTeacherForProfile = React.useCallback(
    (cls: ClassProfile) => Boolean(cls.serverId && curriculum.data?.class_teacher_grades.includes(cls.serverId)),
    [curriculum.data],
  );

  const getOwnedSectionLabels = React.useCallback(
    (cls: ClassProfile): string[] => (cls.sectionDetails || [])
      .filter((section) => currentTeacherId && section.class_teacher_id === currentTeacherId)
      .map((section) => `${cls.className}-${section.name}`),
    [currentTeacherId],
  );

  const canTeacherEditSubject = React.useCallback(
    (sub: ClassSubject): boolean => Boolean(sub.mappingId && curriculum.data?.editable_subjects.includes(sub.mappingId)),
    [curriculum.data],
  );

  const baseClassOptions = React.useMemo(() => {
    const keys = Array.from(new Set([...Object.keys(classesData)]));
    return keys.map((k) => {
      const prof = classesData[k];
      return {
        label: isHindi ? `${prof?.hindiClassName || k}` : `${prof?.className || k}`,
        value: k,
      };
    });
  }, [classesData, isHindi]);

  const classOptions = React.useMemo(() => {
    if (!isTeacher) {
      if (loadedBackendClassKeys.length) return baseClassOptions.filter((option) => loadedBackendClassKeys.includes(option.value));
      return [
        { label: isHindi ? 'कक्षा 10 (माध्यमिक बोर्ड)' : 'Class 10 (Secondary Board)', value: 'Class 10' },
        { label: isHindi ? 'कक्षा 12 (विज्ञान संकाय)' : 'Class 12 (Science Stream)', value: 'Class 12-Sci' },
        { label: isHindi ? 'कक्षा 12 (वाणिज्य संकाय)' : 'Class 12 (Commerce Stream)', value: 'Class 12-Com' },
        { label: isHindi ? 'कक्षा 11 (विज्ञान संकाय)' : 'Class 11 (Science Stream)', value: 'Class 11-Sci' },
        { label: isHindi ? 'कक्षा 9 (फाउंडेशन)' : 'Class 9 (Foundation)', value: 'Class 9' },
        { label: isHindi ? 'कक्षा 8 (मिडिल स्कूल)' : 'Class 8 (Middle School)', value: 'Class 8' },
        { label: isHindi ? 'कक्षा 6 (उच्च प्राथमिक)' : 'Class 6 (Upper Primary)', value: 'Class 6' },
      ];
    }
    const relevantKeys = new Set<string>();
    for (const key of Object.keys(classesData)) {
      const prof = classesData[key];
      if (!prof) continue;
      if (isClassTeacherForProfile(prof)) relevantKeys.add(key);
      if (teacherSubjectsByClass[key]?.length) relevantKeys.add(key);
      if (prof.subjects.some((s) => currentTeacherName && (s.teacherInCharge || '').trim().toLowerCase() === currentTeacherName)) {
        relevantKeys.add(key);
      }
    }
    const finalKeys =
      relevantKeys.size > 0
        ? Array.from(relevantKeys)
        : loadedBackendClassKeys.length > 0
          ? loadedBackendClassKeys
          : baseClassOptions.slice(0, 1).map((o) => o.value);

    return finalKeys.map((k) => {
      const prof = classesData[k];
      const baseLabel = isHindi ? prof?.hindiClassName || k : prof?.className || k;
      const ct = prof ? isClassTeacherForProfile(prof) : false;
      return {
        label: ct
          ? `${baseLabel} · ${isHindi ? 'क्लास टीचर' : 'Class Teacher'}`
          : baseLabel,
        value: k,
      };
    });
  }, [
    isTeacher,
    classesData,
    isClassTeacherForProfile,
    teacherSubjectsByClass,
    currentTeacherName,
    loadedBackendClassKeys,
    baseClassOptions,
    isHindi,
  ]);

  // Keep selectedClassId inside teacher's allowed classOptions
  React.useEffect(() => {
    if (classOptions.length === 0) return;
    if (!classOptions.some((o) => o.value === selectedClassId)) {
      setSelectedClassId(classOptions[0].value);
    }
  }, [classOptions, selectedClassId]);

  // Current active class data fallback
  const currentClassProfile: ClassProfile = classesData[selectedClassId] || INITIAL_CLASSES['Class 10'];
  const subjects = currentClassProfile.subjects;
  const isClassTeacherOfSelected = isClassTeacherForProfile(currentClassProfile);
  const ownedSections = getOwnedSectionLabels(currentClassProfile);
  const currentCtNotes: ClassTeacherNotes = (currentClassProfile.serverId && curriculum.data?.notes[currentClassProfile.serverId]) || {
    monitors: '',
    roomNote: currentClassProfile.room || '',
    ptmNote: '',
    remarks: '',
  };

  // Switch off Class Teacher tab automatically when moving to a class where user isn't Class Teacher
  React.useEffect(() => {
    if (activeView === 'class-teacher' && !isClassTeacherOfSelected) {
      setActiveView('subjects');
    }
  }, [activeView, isClassTeacherOfSelected]);

  const openCtNotesDrawer = () => {
    setCtNotesForm(currentCtNotes);
    setIsCtNotesDrawerOpen(true);
  };

  const saveCtNotes = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!currentClassProfile.serverId || !isClassTeacherOfSelected || noteSave.isPending) return;
    noteSave.mutate({ id: currentClassProfile.serverId, content: ctNotesForm });
  };

  // ─── 1. SUBJECT DRAWER STATE (ADD / EDIT) ──────────────────────────────────
  const [isSubjectDrawerOpen, setIsSubjectDrawerOpen] = React.useState(false);
  const [editingSubject, setEditingSubject] = React.useState<ClassSubject | null>(null);
  const [subjectForm, setSubjectForm] = React.useState({
    code: '',
    name: '',
    type: 'Core Compulsory' as ClassSubject['type'],
    weeklyPeriods: 5,
    theoryMarks: 80,
    internalMarks: 20,
    teacherInCharge: '',
    syllabusChapters: 12,
  });

  // ─── 2. CLASS TEACHER & DETAILS DRAWER STATE ───────────────────────────────
  const [isClassDetailsDrawerOpen, setIsClassDetailsDrawerOpen] = React.useState(false);
  const [classDetailsForm, setClassDetailsForm] = React.useState({
    classMentor: '',
    room: '',
    totalStudents: 114,
    stage: '',
  });

  // ─── 3. ACADEMIC MILESTONES STATE & DRAWER ─────────────────────────────────
  const [milestones, setMilestones] = React.useState<AcademicMilestone[]>(DEFAULT_MILESTONES);
  const [isMilestoneDrawerOpen, setIsMilestoneDrawerOpen] = React.useState(false);

  // Sync classes & milestones from Django backend API (/api/v1/academics/)
  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get(API_ENDPOINTS.ACADEMICS.CLASSES);
        const rows = extractApiList<{
          id: string;
          code: string;
          name: string;
          hindi_name?: string;
          stage?: string;
          class_mentor_name?: string;
          room_number?: string;
          sections?: Array<{ id?: string; name: string; room_number?: string; class_teacher_id?: string | null }>;
          subject_mappings?: Array<{
            id: string;
            subject_code: string;
            subject_name: string;
            curriculum_tier: ClassSubject['type'];
            weekly_periods: number;
            theory_marks: number;
            internal_marks: number;
            teacher_in_charge: string;
            syllabus_chapters: number;
            prescribed_book_json?: PrescribedBook;
          }>;
        }>(res);
        if (active && rows.length > 0) {
          const loadedKeys: string[] = [];
          setClassesData((prev) => {
            const next = { ...prev };
            for (const c of rows) {
              const key = c.name === 'Class 10' ? 'Class 10' : c.name || c.code;
              loadedKeys.push(key);
              next[key] = {
                ...(next[key] || INITIAL_CLASSES['Class 10']),
                serverId: c.id,
                classId: key,
                className: c.name,
                hindiClassName: c.hindi_name || c.name,
                stage: c.stage || 'Secondary Wing',
                classMentor: c.class_mentor_name || 'Assigned Mentor',
                room: c.room_number || 'Room 201',
                sectionDetails: c.sections ?? [],
                sections: c.sections?.length
                  ? c.sections.map((s) => `${c.name}-${s.name}`)
                  : next[key]?.sections || [`${c.name}-A`],
                subjects: (c.subject_mappings ?? []).map((m) => ({
                  mappingId: m.id,
                  code: m.subject_code,
                  name: m.subject_name,
                  type: m.curriculum_tier || 'Core Compulsory',
                  weeklyPeriods: m.weekly_periods,
                  theoryMarks: m.theory_marks,
                  internalMarks: m.internal_marks,
                  teacherInCharge: m.teacher_in_charge || 'Faculty',
                  syllabusChapters: m.syllabus_chapters || 12,
                  book: m.prescribed_book_json?.title ? m.prescribed_book_json : undefined,
                  status: 'Active',
                })),
              };
            }
            return next;
          });
          setLoadedBackendClassKeys(loadedKeys);
        }
      } catch {
        // Keep initialized map on transient error
      }
      if (isTeacher) {
        try {
          const ttRes = await apiClient.get(API_ENDPOINTS.TIMETABLE.ENTRIES);
          const ttRows = extractApiList<{ class_section_label?: string; subject_name?: string }>(ttRes);
          if (active) {
            const map: Record<string, string[]> = {};
            for (const row of ttRows) {
              const key = normalizeGradeKey(row.class_section_label);
              const subj = (row.subject_name || '').trim().toLowerCase();
              if (!key || !subj) continue;
              if (!map[key]) map[key] = [];
              if (!map[key].includes(subj)) map[key].push(subj);
            }
            setTeacherSubjectsByClass(map);
          }
        } catch {
          // Ignore timetable scoping error gracefully
        }
      }
      try {
        const msRes = await apiClient.get(API_ENDPOINTS.ACADEMICS.MILESTONES);
        const msRows = extractApiList<{
          id: string;
          title: string;
          term: string;
          start_date: string;
          end_date: string;
          target_syllabus_coverage: number;
          assessment_type: AcademicMilestone['assessmentType'];
          status: AcademicMilestone['status'];
          notes?: string;
        }>(msRes);
        if (active && msRows.length > 0) {
          setMilestones(
            msRows.map((m) => ({
              id: m.id,
              classId: 'Class 10',
              title: m.title,
              term: m.term,
              startDate: m.start_date,
              endDate: m.end_date,
              targetSyllabusCoverage: m.target_syllabus_coverage,
              assessmentType: m.assessment_type,
              status: m.status,
              notes: m.notes,
            }))
          );
        }
      } catch {
        // Handled gracefully
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  const [editingMilestone, setEditingMilestone] = React.useState<AcademicMilestone | null>(null);
  const [milestoneForm, setMilestoneForm] = React.useState({
    title: '',
    term: 'Term 1',
    startDate: '',
    endDate: '',
    targetSyllabusCoverage: 50,
    assessmentType: 'Mid-Term Exam' as AcademicMilestone['assessmentType'],
    status: 'Upcoming' as AcademicMilestone['status'],
    notes: '',
  });

  // ─── HANDLERS: EXPORT ──────────────────────────────────────────────────────
  const handleExport = () => {
    const headers = ['Subject Code', 'Subject Name', 'Curriculum Tier', 'Weekly Periods', 'Theory Marks', 'Internal Marks', 'Faculty In-Charge', 'Chapters', 'Prescribed Book'];
    const escapeCell = (v: unknown) => {
      const s = String(v ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csvRows = [
      headers.map(escapeCell).join(','),
      ...subjects.map((sub) =>
        [
          sub.code,
          sub.name,
          sub.type,
          sub.weeklyPeriods,
          sub.theoryMarks,
          sub.internalMarks,
          sub.teacherInCharge,
          sub.syllabusChapters,
          sub.book?.title || '',
        ]
          .map(escapeCell)
          .join(',')
      ),
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Curriculum_${currentClassProfile.className.replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    addNotification({
      title: isHindi ? 'करिकुलम & सब्जेक्ट लिस्ट एक्सपोर्ट हुई' : 'Curriculum & Subject List Exported',
      description: isHindi
        ? `${currentClassProfile.className} की ${subjects.length} सब्जेक्ट्स CSV के रूप में डाउनलोड हुईं।`
        : `Downloaded ${subjects.length} curriculum subjects for ${currentClassProfile.className} as CSV.`,
      type: 'success',
    });
  };

  // ─── HANDLERS: SUBJECTS (ADD / EDIT / DELETE) ───────────────────────────────
  const handleOpenAddSubject = () => {
    setEditingSubject(null);
    setSubjectForm({
      code: `SUB-${selectedClassId.replace('Class ', '')}-`,
      name: '',
      type: 'Core Compulsory',
      weeklyPeriods: 5,
      theoryMarks: 80,
      internalMarks: 20,
      teacherInCharge: currentClassProfile.classMentor || 'Dr. Rajesh Sharma',
      syllabusChapters: 12,
    });
    setIsSubjectDrawerOpen(true);
  };

  const handleOpenEditSubject = (sub: ClassSubject) => {
    setEditingSubject(sub);
    setSubjectForm({
      code: sub.code,
      name: sub.name,
      type: sub.type,
      weeklyPeriods: sub.weeklyPeriods,
      theoryMarks: sub.theoryMarks,
      internalMarks: sub.internalMarks,
      teacherInCharge: sub.teacherInCharge,
      syllabusChapters: sub.syllabusChapters,
    });
    setIsSubjectDrawerOpen(true);
  };

  const handleSaveSubject = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!subjectForm.name.trim()) return;

    const code = subjectForm.code.trim() || `SUB-${selectedClassId.replace('Class ', '')}-${subjectForm.name.substring(0, 3).toUpperCase()}`;

    if (editingSubject) {
      setClassesData((prev) => {
        const cls = prev[selectedClassId] || currentClassProfile;
        return {
          ...prev,
          [selectedClassId]: {
            ...cls,
            subjects: cls.subjects.map((s) =>
              s.code === editingSubject.code
                ? {
                    ...s,
                    code,
                    name: subjectForm.name.trim(),
                    type: subjectForm.type,
                    weeklyPeriods: Number(subjectForm.weeklyPeriods) || 5,
                    theoryMarks: Number(subjectForm.theoryMarks) || 80,
                    internalMarks: Number(subjectForm.internalMarks) || 20,
                    teacherInCharge: subjectForm.teacherInCharge.trim() || cls.classMentor,
                    syllabusChapters: Number(subjectForm.syllabusChapters) || 12,
                  }
                : s
            ),
          },
        };
      });

      addNotification({
        title: isHindi ? 'सब्जेक्ट अपडेट हुआ' : 'Subject Updated',
        description: `Subject "${subjectForm.name}" was successfully updated for ${currentClassProfile.className}.`,
        type: 'success',
      });
    } else {
      const duplicateExists = (classesData[selectedClassId]?.subjects || currentClassProfile.subjects).some(
        (s) => s.code.toLowerCase() === code.toLowerCase()
      );
      if (duplicateExists) {
        addNotification({
          title: isHindi ? 'डुप्लिकेट सब्जेक्ट कोड' : 'Duplicate Subject Code',
          description: isHindi
            ? `कोड "${code}" इस क्लास में पहले से मौजूद है।`
            : `Subject code "${code}" already exists in ${currentClassProfile.className}.`,
          type: 'warning',
        });
        return;
      }
      const newSubjectRecord: ClassSubject = {
        code,
        name: subjectForm.name.trim(),
        type: subjectForm.type,
        weeklyPeriods: Number(subjectForm.weeklyPeriods) || 5,
        theoryMarks: Number(subjectForm.theoryMarks) || 80,
        internalMarks: Number(subjectForm.internalMarks) || 20,
        teacherInCharge: subjectForm.teacherInCharge.trim() || currentClassProfile.classMentor,
        syllabusChapters: Number(subjectForm.syllabusChapters) || 12,
        book: {
          id: `BK-${Date.now()}`,
          title: `${subjectForm.name.trim()} – Prescribed Curriculum`,
          publisher: 'NCERT / CBSE Publications',
          type: 'Textbook',
          edition: '2026–27 Official Edition',
          code: `CBSE-${code}`,
          isMandatory: true,
          digitalAccess: 'Available in Central E-Library Repository',
          chapters: [],
        },
        status: 'Active',
      };

      setClassesData((prev) => {
        const cls = prev[selectedClassId] || currentClassProfile;
        return {
          ...prev,
          [selectedClassId]: {
            ...cls,
            subjects: [...cls.subjects, newSubjectRecord],
          },
        };
      });

      addNotification({
        title: isHindi ? 'नया सब्जेक्ट ऐड हुआ' : 'Subject Added',
        description: `Subject "${newSubjectRecord.name}" added to ${currentClassProfile.className}.`,
        type: 'success',
      });
    }

    apiClient
      .post<{ mapping: { id: string } }>(API_ENDPOINTS.ACADEMICS.CLASS_SUBJECTS, {
        grade_class_id: currentClassProfile.serverId,
        class_code: selectedClassId === 'Class 10' ? 'CLS-10' : selectedClassId,
        subject_code: code,
        subject_name: subjectForm.name.trim(),
        curriculum_tier: subjectForm.type,
        weekly_periods: Number(subjectForm.weeklyPeriods) || 5,
        theory_marks: Number(subjectForm.theoryMarks) || 80,
        internal_marks: Number(subjectForm.internalMarks) || 20,
        teacher_in_charge: subjectForm.teacherInCharge.trim() || currentClassProfile.classMentor,
        syllabus_chapters: Number(subjectForm.syllabusChapters) || 12,
      })
      .then(({ data }) => {
        setClassesData((previous) => {
          const profile = previous[selectedClassId];
          if (!profile) return previous;
          return {
            ...previous,
            [selectedClassId]: {
              ...profile,
              subjects: profile.subjects.map((subject) =>
                subject.code === code ? { ...subject, mappingId: data.mapping.id } : subject,
              ),
            },
          };
        });
        void queryClient.invalidateQueries({ queryKey: curriculumKey });
      })
      .catch(() => toast.error(isHindi ? 'विषय सर्वर पर सहेजा नहीं जा सका।' : 'Could not save the subject to the server.'));

    setIsSubjectDrawerOpen(false);
  };

  const handleDeleteSubject = (code: string, name: string) => {
    setClassesData((prev) => {
      const cls = prev[selectedClassId] || currentClassProfile;
      return {
        ...prev,
        [selectedClassId]: {
          ...cls,
          subjects: cls.subjects.filter((s) => s.code !== code),
        },
      };
    });

    addNotification({
      title: isHindi ? 'सब्जेक्ट डिलीट हुआ' : 'Subject Removed',
      description: `Course "${name}" (${code}) was removed from ${currentClassProfile.className}.`,
      type: 'info',
    });
  };

  // ─── HANDLERS: CLASS TEACHER / DETAILS ────────────────────────────────────
  const handleOpenClassDetailsDrawer = () => {
    setClassDetailsForm({
      classMentor: currentClassProfile.classMentor,
      room: currentClassProfile.room,
      totalStudents: currentClassProfile.totalStudents,
      stage: currentClassProfile.stage,
    });
    setIsClassDetailsDrawerOpen(true);
  };

  const handleSaveClassDetails = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setClassesData((prev) => {
      const cls = prev[selectedClassId] || currentClassProfile;
      return {
        ...prev,
        [selectedClassId]: {
          ...cls,
          classMentor: classDetailsForm.classMentor.trim() || cls.classMentor,
          room: classDetailsForm.room.trim() || cls.room,
          totalStudents: Number(classDetailsForm.totalStudents) || cls.totalStudents,
          stage: classDetailsForm.stage.trim() || cls.stage,
        },
      };
    });

    addNotification({
      title: isHindi ? 'क्लास डिटेल्स अपडेट हुई' : 'Class Details Updated',
      description: `Updated mentor and room allocation for ${currentClassProfile.className}.`,
      type: 'success',
    });
    setIsClassDetailsDrawerOpen(false);
  };

  // ─── HANDLERS: MILESTONES ─────────────────────────────────────────────────
  const handleOpenAddMilestone = () => {
    setEditingMilestone(null);
    setMilestoneForm({
      title: '',
      term: 'Term 1',
      startDate: '2026-05-01',
      endDate: '2026-05-20',
      targetSyllabusCoverage: 25,
      assessmentType: 'Periodic Test',
      status: 'Upcoming',
      notes: '',
    });
    setIsMilestoneDrawerOpen(true);
  };

  const handleOpenEditMilestone = (ms: AcademicMilestone) => {
    setEditingMilestone(ms);
    setMilestoneForm({
      title: ms.title,
      term: ms.term,
      startDate: ms.startDate,
      endDate: ms.endDate,
      targetSyllabusCoverage: ms.targetSyllabusCoverage,
      assessmentType: ms.assessmentType,
      status: ms.status,
      notes: ms.notes || '',
    });
    setIsMilestoneDrawerOpen(true);
  };

  const handleSaveMilestone = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!milestoneForm.title.trim()) return;

    if (editingMilestone) {
      setMilestones((prev) =>
        prev.map((m) =>
          m.id === editingMilestone.id
            ? {
                ...m,
                title: milestoneForm.title.trim(),
                term: milestoneForm.term,
                startDate: milestoneForm.startDate,
                endDate: milestoneForm.endDate,
                targetSyllabusCoverage: Number(milestoneForm.targetSyllabusCoverage) || 0,
                assessmentType: milestoneForm.assessmentType,
                status: milestoneForm.status,
                notes: milestoneForm.notes.trim(),
              }
            : m
        )
      );
      addNotification({
        title: isHindi ? 'माइलस्टोन अपडेट हुआ' : 'Milestone Updated',
        description: `Milestone "${milestoneForm.title}" updated successfully.`,
        type: 'success',
      });
    } else {
      const newMilestone: AcademicMilestone = {
        id: `MS-${Date.now().toString().slice(-4)}`,
        classId: selectedClassId,
        title: milestoneForm.title.trim(),
        term: milestoneForm.term,
        startDate: milestoneForm.startDate,
        endDate: milestoneForm.endDate,
        targetSyllabusCoverage: Number(milestoneForm.targetSyllabusCoverage) || 0,
        assessmentType: milestoneForm.assessmentType,
        status: milestoneForm.status,
        notes: milestoneForm.notes.trim(),
      };
      setMilestones((prev) => [...prev, newMilestone]);
      addNotification({
        title: isHindi ? 'नया एकेडमिक माइलस्टोन ऐड हुआ' : 'Academic Milestone Created',
        description: `Milestone "${newMilestone.title}" added to academic roadmap.`,
        type: 'success',
      });
    }

    setIsMilestoneDrawerOpen(false);
  };

  const handleDeleteMilestone = (id: string, title: string) => {
    setMilestones((prev) => prev.filter((m) => m.id !== id));
    addNotification({
      title: isHindi ? 'माइलस्टोन डिलीट हुआ' : 'Milestone Deleted',
      description: `Academic milestone "${title}" was removed.`,
      type: 'info',
    });
  };

  // ─── MAIN SUBJECTS TABLE COLUMNS ───────────────────────────────────────────
  // Status column removed and replaced with Actions (Edit & Delete buttons)
  const subjectColumns = [
    {
      header: isHindi ? 'सब्जेक्ट कोड' : 'Subject Code',
      accessorKey: 'code',
      align: 'center' as const,
      className: 'w-32 text-center',
      cell: (r: ClassSubject) => (
        <span className="font-mono font-bold text-foreground bg-muted/60 px-2 py-0.5 rounded-[3px] border border-border text-xs">
          {r.code}
        </span>
      ),
    },
    {
      header: isHindi ? 'सब्जेक्ट & सिलेबस' : 'Subject & Syllabus',
      accessorKey: 'name',
      cell: (r: ClassSubject) => (
        <div className="py-0.5">
          <p className="font-bold text-foreground text-sm leading-tight">
            {r.name}
          </p>
          <p className="text-xs text-muted-foreground font-semibold mt-0.5">
            {r.syllabusChapters} {isHindi ? 'प्रिस्क्राइब्ड चैप्टर्स' : 'Prescribed Chapters'}
          </p>
        </div>
      ),
    },
    {
      header: isHindi ? 'करिकुलम टियर' : 'Curriculum Tier',
      accessorKey: 'type',
      align: 'center' as const,
      className: 'w-36 text-center',
      cell: (r: ClassSubject) => (
        <VFBadge
          variant={
            r.type.includes('Core')
              ? 'default'
              : r.type.includes('Skill')
              ? 'warning'
              : 'outline'
          }
          className="text-[11px] rounded-[3px]"
        >
          {r.type}
        </VFBadge>
      ),
    },
    {
      header: isHindi ? 'वीकली पीरियड्स' : 'Weekly Periods',
      accessorKey: 'weeklyPeriods',
      align: 'center' as const,
      className: 'w-32 text-center',
      cell: (r: ClassSubject) => (
        <div className="font-mono text-xs">
          <span className="font-black text-foreground">{r.weeklyPeriods}</span>{' '}
          <span className="text-muted-foreground text-[11px]">{isHindi ? 'पीरियड्स' : 'Periods/wk'}</span>
        </div>
      ),
    },
    {
      header: isHindi ? 'मार्क्स असेसमेंट स्कीम' : 'Assessment Scheme',
      accessorKey: 'theoryMarks',
      align: 'center' as const,
      className: 'w-36 text-center',
      cell: (r: ClassSubject) => (
        <div className="text-xs font-mono">
          <span className="font-bold text-emerald-700">{r.theoryMarks} Th</span>
          <span className="text-muted-foreground mx-1">/</span>
          <span className="font-bold text-sky-700">{r.internalMarks} Int</span>
        </div>
      ),
    },
    {
      header: isHindi ? 'सब्जेक्ट फैकल्टी / मेंटर' : 'Faculty / Mentor',
      accessorKey: 'teacherInCharge',
      cell: (r: ClassSubject) => (
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded-[4px] bg-slate-100 border border-border flex items-center justify-center text-foreground text-[10px] font-bold shrink-0">
            {r.teacherInCharge.replace('Dr. ', '').replace('Mrs. ', '').replace('Mr. ', '').replace('Ms. ', '').substring(0, 2)}
          </div>
          <span className="text-foreground text-xs font-semibold">{r.teacherInCharge}</span>
        </div>
      ),
    },
    {
      header: isHindi ? 'प्रिस्क्राइब्ड बुक (ई-लाइब्रेरी)' : 'Prescribed Book (E-Library)',
      accessorKey: 'book',
      sortable: false,
      cell: (r: ClassSubject) => {
        const bookTitle = r.book?.title || `${r.name} Textbook`;
        return (
          <a
            href={getSubsystemUrl(SUBSYSTEMS.ELIBRARY)}
            target="_blank"
            rel="noopener noreferrer"
            title={`${bookTitle} – ${isHindi ? 'ई-लाइब्रेरी में ओपन करें' : 'Open in E-Library'}`}
            className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[4px] bg-white hover:bg-slate-100 border border-border/70 hover:border-teal-500/60 text-xs font-semibold text-foreground transition-all cursor-pointer group max-w-sm text-left shadow-2xs"
          >
            <span className="truncate max-w-[220px]">{bookTitle}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-[3px] bg-teal-500/15 text-teal-700 border border-teal-500/30 font-bold shrink-0">
              {isHindi ? 'ई-लाइब्रेरी ↗' : 'E-Library ↗'}
            </span>
          </a>
        );
      },
    },
    {
      header: isHindi ? 'सिलेबस' : 'Syllabus',
      accessorKey: 'syllabus',
      align: 'center' as const,
      sortable: false,
      className: 'w-44 text-center',
      cell: (r: ClassSubject) => {
        const chs = getChaptersForSubject(r);
        const done = chs.filter((c) => c.completed).length;
        const pct = chs.length > 0 ? Math.round((done / chs.length) * 100) : 0;
        const canEdit = canTeacherEditSubject(r);
        return (
          <div className="flex flex-col items-center gap-1 min-w-[132px]">
            <div className="flex items-center justify-between w-full text-[11px] font-mono">
              <span className="font-bold text-foreground">{done}/{chs.length}</span>
              <span className="text-muted-foreground">{pct}%</span>
            </div>
            <div className="w-full h-1.5 rounded-[2px] bg-slate-200 overflow-hidden">
              <div className="h-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
            </div>
            <div className="flex items-center gap-1 mt-0.5">
              {isTeacher && (
                <VFBadge
                  variant={canEdit ? 'success' : 'default'}
                  className="text-[9px] h-5 px-1.5 rounded-[3px]"
                >
                  {canEdit ? (isHindi ? 'मेरा' : 'Mine') : (isHindi ? 'केवल देखें' : 'Read-only')}
                </VFBadge>
              )}
              <VFButton
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[11px] font-bold rounded-[3px]"
                onClick={() => {
                  setSyllabusTarget(r);
                  setNewChapterTitle('');
                }}
              >
                {canEdit
                  ? isHindi ? 'सेट करें' : 'Set'
                  : isHindi ? 'देखें' : 'View'}
              </VFButton>
            </div>
          </div>
        );
      },
    },
    ...(!isTeacher
      ? [
          {
            header: isHindi ? 'एक्शंस' : 'Actions',
            accessorKey: 'actions',
            sortable: false,
            align: 'center' as const,
            className: 'w-24 text-center',
            cell: (r: ClassSubject) => (
              <div className="flex items-center gap-1.5 justify-center">
                <button
                  type="button"
                  onClick={() => handleOpenEditSubject(r)}
                  className="p-1.5 rounded-[3px] bg-white hover:bg-slate-100 border border-border/80 hover:border-slate-400 text-muted-foreground hover:text-foreground transition-all cursor-pointer"
                  title={isHindi ? 'सब्जेक्ट डिटेल्स एडिट करें' : 'Edit Subject'}
                >
                  <Edit2 className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSubject(r.code, r.name)}
                  className="p-1.5 rounded-[3px] bg-white hover:bg-rose-50 border border-border/80 hover:border-rose-300 text-muted-foreground hover:text-rose-700 transition-all cursor-pointer"
                  title={isHindi ? 'सब्जेक्ट डिलीट करें' : 'Delete Subject'}
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-700" />
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const openClassCard = (classId: string, initialTab: 'subjects' | 'class-teacher' = 'subjects') => {
    setSelectedClassId(classId);
    setOpenedClassId(classId);
    setActiveView(initialTab);
  };

  const getClassOverallProgress = (cls: ClassProfile): { done: number; total: number; pct: number } => {
    let done = 0;
    let total = 0;
    for (const sub of cls.subjects) {
      const chs = getChaptersForSubject(sub);
      done += chs.filter((c) => c.completed).length;
      total += chs.length;
    }
    return { done, total, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
  };

  const allClassCards = classOptions.map((opt) => ({
    opt,
    profile: classesData[opt.value] || INITIAL_CLASSES[opt.value] || INITIAL_CLASSES['Class 10'],
  }));
  const hasCtClasses = allClassCards.some(({ profile }) => isClassTeacherForProfile(profile));
  const hasNonCtClasses = allClassCards.some(({ profile }) => !isClassTeacherForProfile(profile));

  const filteredClassCards = allClassCards.filter(({ opt, profile }) => {
    if (classFilterMode === 'ct' && !isClassTeacherForProfile(profile)) return false;
    const q = classSearch.trim().toLowerCase();
    if (!q) return true;
    return [opt.label, profile.className, profile.stage, profile.classMentor, ...profile.sections]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  return (
    <VFPageContainer className="overflow-hidden">
      {!openedClassId ? (
        /* ──────────────────────────────────────────────────────────────────────────
           LEVEL 1: CLASSES DIRECTORY (Clean Main /academics Landing Page)
           ────────────────────────────────────────────────────────────────────────── */
        <>
          <VFPageToolbar>
            <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
              <VFSearchBar
                size="sm"
                showShortcut={false}
                value={classSearch}
                onSearch={setClassSearch}
                placeholder={isHindi ? 'कक्षा, सेक्शन या शिक्षक खोजें...' : 'Search classes, sections, or mentors...'}
                className="max-w-xs"
              />
              {isTeacher && hasCtClasses && hasNonCtClasses && (
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 h-8 rounded-[4px] border border-border/80">
                  <button
                    type="button"
                    onClick={() => setClassFilterMode('all')}
                    className={`h-full px-2.5 text-xs font-bold rounded-[3px] transition-colors cursor-pointer ${
                      classFilterMode === 'all'
                        ? 'bg-white text-foreground shadow-xs border border-border/70'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {isHindi ? 'सभी' : 'All'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setClassFilterMode('ct')}
                    className={`h-full px-2.5 text-xs font-bold rounded-[3px] transition-colors cursor-pointer flex items-center gap-1 ${
                      classFilterMode === 'ct'
                        ? 'bg-white text-primary shadow-xs border border-primary/40'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <ShieldCheck className="h-3 w-3" />
                    {isHindi ? 'क्लास टीचर' : 'Class Teacher'}
                  </button>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <VFBadge variant="outline" className="font-mono text-xs h-7 px-2.5 rounded-[4px]">
                {filteredClassCards.length} {isHindi ? 'कक्षाएँ' : filteredClassCards.length === 1 ? 'Class' : 'Classes'}
              </VFBadge>
            </div>
          </VFPageToolbar>

          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
            {filteredClassCards.length === 0 ? (
              <VFEmptyState
                compact
                icon={<BookOpen className="h-5 w-5" />}
                title={isHindi ? 'कोई कक्षा नहीं मिली' : 'No classes found'}
                description={
                  isHindi
                    ? 'आपकी खोज से मेल खाने वाली कोई कक्षा नहीं मिली।'
                    : 'No classes match your current search or filter.'
                }
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {filteredClassCards.map(({ opt, profile }) => {
                  const isCt = isClassTeacherForProfile(profile);
                  const owned = getOwnedSectionLabels(profile);
                  const prog = getClassOverallProgress(profile);
                  const mineCount = isTeacher
                    ? profile.subjects.filter((s) => canTeacherEditSubject(s)).length
                    : profile.subjects.length;

                  return (
                    <div
                      key={opt.value}
                      role="button"
                      tabIndex={0}
                      onClick={() => openClassCard(opt.value, 'subjects')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openClassCard(opt.value, 'subjects');
                        }
                      }}
                      className="bg-white border border-border rounded-[4px] overflow-hidden flex flex-col hover:border-slate-400 transition-colors cursor-pointer text-left group"
                    >
                      <div className="p-4 space-y-3.5 flex-1">
                        {/* Header */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-base font-bold text-foreground truncate group-hover:text-primary transition-colors">
                              {isHindi ? profile.hindiClassName : profile.className}
                            </h3>
                            <p className="text-xs text-muted-foreground truncate mt-0.5">
                              {profile.stage}
                            </p>
                          </div>
                          {isCt && (
                            <VFBadge variant="primary" className="text-[10px] h-5 px-2 rounded-[3px] shrink-0">
                              <ShieldCheck className="h-3 w-3 mr-1" />
                              {isHindi ? 'क्लास टीचर' : 'Class Teacher'}
                            </VFBadge>
                          )}
                        </div>

                        {/* Crisp 3-Column Metrics Strip */}
                        <div className="grid grid-cols-3 divide-x divide-border border border-border rounded-[4px] bg-slate-50/70">
                          <div className="p-2 text-center min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                              {isHindi ? 'सेक्शन' : 'Sections'}
                            </p>
                            <p className="text-sm font-bold font-mono text-foreground mt-0.5">
                              {profile.sections.length}
                            </p>
                            <p className="text-[10px] text-muted-foreground truncate">
                              {profile.sections.map((s) => s.replace(/^Class\s+/i, '')).join(', ')}
                            </p>
                          </div>
                          <div className="p-2 text-center min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                              {isHindi ? 'विषय' : 'Subjects'}
                            </p>
                            <p className="text-sm font-bold font-mono text-foreground mt-0.5">
                              {profile.subjects.length}
                            </p>
                            <p className="text-[10px] text-emerald-700 font-semibold truncate">
                              {isTeacher ? `${mineCount} ${isHindi ? 'आपके' : 'yours'}` : (isHindi ? 'सक्रिय' : 'active')}
                            </p>
                          </div>
                          <div className="p-2 text-center min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                              {isHindi ? 'रूम' : 'Room'}
                            </p>
                            <p className="text-sm font-bold font-mono text-foreground mt-0.5 truncate">
                              {profile.room}
                            </p>
                            <p className="text-[10px] text-muted-foreground truncate">
                              {isCt && owned.length > 0 ? owned[0].replace(/^Class\s+/i, '') : `~${profile.totalStudents} ${isHindi ? 'छात्र' : 'stu'}`}
                            </p>
                          </div>
                        </div>

                        {/* Syllabus Progress */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-muted-foreground font-semibold">
                              {isHindi ? 'सिलेबस प्रगति' : 'Syllabus Coverage'}
                            </span>
                            <span className="font-mono font-bold text-foreground">
                              {prog.done}/{prog.total} ({prog.pct}%)
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-[2px] bg-slate-200 overflow-hidden">
                            <div className="h-full bg-emerald-600 transition-all" style={{ width: `${prog.pct}%` }} />
                          </div>
                        </div>

                        {/* Mentor Line */}
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-muted-foreground font-medium truncate">
                            {isHindi ? 'क्लास टीचर: ' : 'Mentor: '}
                            <span className="text-foreground font-semibold">{profile.classMentor}</span>
                          </span>
                        </div>
                      </div>

                      {/* Card Action Bar */}
                      <div className="px-4 py-2.5 bg-slate-50/80 border-t border-border flex items-center justify-between gap-2">
                        {isCt ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openClassCard(opt.value, 'class-teacher');
                            }}
                            className="h-7 px-2.5 rounded-[4px] border border-border bg-white hover:bg-slate-100 text-xs font-bold text-primary flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            {isHindi ? 'क्लास टीचर हब' : 'Class Teacher Hub'}
                          </button>
                        ) : (
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {isHindi ? 'विषय कक्षा' : 'Subject Class'}
                          </span>
                        )}
                        <span className="h-7 px-2.5 rounded-[4px] border border-border bg-white group-hover:border-primary group-hover:text-primary text-xs font-bold text-foreground flex items-center gap-1 transition-colors">
                          {isHindi ? 'खोलें' : 'Open Class'}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      ) : (
        /* ──────────────────────────────────────────────────────────────────────────
           LEVEL 2: INSIDE SELECTED CLASS (Subjects, Overview, Class Teacher)
           ────────────────────────────────────────────────────────────────────────── */
        <>
          <VFPageToolbar>
            {/* Left: Back to Classes + Class Name + View Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              <VFButton
                size="sm"
                variant="outline"
                onClick={() => setOpenedClassId(null)}
                className="h-8 px-2.5 text-xs font-bold rounded-[4px]"
                leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
              >
                {isHindi ? 'सभी कक्षाएँ' : 'All Classes'}
              </VFButton>

              <span className="text-sm font-bold text-foreground px-1">
                {isHindi ? currentClassProfile.hindiClassName : currentClassProfile.className}
              </span>

              <div className="h-5 w-[1px] bg-border/80 hidden sm:block" />

              {/* View Tab Switchers */}
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 h-8 rounded-[4px] border border-border/80">
                <button
                  type="button"
                  onClick={() => setActiveView('subjects')}
                  className={`h-full px-2.5 text-xs font-bold rounded-[3px] transition-colors flex items-center gap-1.5 cursor-pointer ${
                    activeView === 'subjects'
                      ? 'bg-white text-foreground shadow-xs border border-border/70'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  {isHindi ? 'सब्जेक्ट्स' : 'Subjects'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('overview')}
                  className={`h-full px-2.5 text-xs font-bold rounded-[3px] transition-colors flex items-center gap-1.5 cursor-pointer ${
                    activeView === 'overview'
                      ? 'bg-white text-foreground shadow-xs border border-border/70'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Grid className="h-3.5 w-3.5" />
                  {isHindi ? 'ओवरव्यू' : 'Overview'}
                </button>
                {isClassTeacherOfSelected && (
                  <button
                    type="button"
                    onClick={() => setActiveView('class-teacher')}
                    className={`h-full px-2.5 text-xs font-bold rounded-[3px] transition-colors flex items-center gap-1.5 cursor-pointer ${
                      activeView === 'class-teacher'
                        ? 'bg-white text-primary shadow-xs border border-primary/40'
                        : 'text-primary/80 hover:text-primary'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {isHindi ? 'क्लास टीचर' : 'Class Teacher'}
                  </button>
                )}
              </div>
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-2 shrink-0">
              {isClassTeacherOfSelected && (
                <VFBadge variant="primary" className="text-[11px] h-7 px-2.5 rounded-[4px] hidden md:inline-flex">
                  <ShieldCheck className="h-3 w-3 mr-1" />
                  {isHindi ? 'क्लास टीचर' : 'Class Teacher'}
                  {ownedSections.length > 0 ? `: ${ownedSections.join(', ')}` : ''}
                </VFBadge>
              )}
              {activeView === 'subjects' && (
                <>
                  <VFButton
                    size="sm"
                    variant="outline"
                    onClick={handleExport}
                    className="h-8 px-3 text-xs font-bold bg-white hover:bg-slate-100 border-border text-foreground rounded-[4px]"
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                  >
                    {isHindi ? 'एक्सपोर्ट' : 'Export'}
                  </VFButton>
                  {!isTeacher && (
                    <VFButton
                      size="sm"
                      onClick={handleOpenAddSubject}
                      className="h-8 px-3 text-xs font-bold shadow-xs rounded-[4px]"
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                    >
                      {isHindi ? 'न्यू सब्जेक्ट' : 'Add Subject'}
                    </VFButton>
                  )}
                </>
              )}
              {activeView === 'class-teacher' && isClassTeacherOfSelected && (
                <VFButton
                  size="sm"
                  variant="outline"
                  onClick={openCtNotesDrawer}
                  className="h-8 px-3 text-xs font-bold rounded-[4px]"
                  leftIcon={<Edit2 className="h-3.5 w-3.5" />}
                >
                  {isHindi ? 'क्लास नोट्स एडिट करें' : 'Edit Class Notes'}
                </VFButton>
              )}
            </div>
          </VFPageToolbar>

      {/* ──────────────────────────────────────────────────────────────────────────
          SUB-VIEW 1: SUBJECTS & CURRICULUM
          ────────────────────────────────────────────────────────────────────────── */}
      {activeView === 'subjects' && (
        <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
          {isTeacher && (
            <div className="bg-white border border-border rounded-[4px] px-3 py-2 flex items-center justify-between gap-2 flex-wrap text-xs shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                <VFBadge variant="success" className="text-[10px] h-5 px-2 rounded-[3px]">
                  {isHindi ? 'मेरा विषय' : 'Mine'}
                </VFBadge>
                <span className="text-muted-foreground">
                  {isHindi
                    ? 'आप केवल अपने आवंटित विषयों का सिलेबस बदल सकते हैं। अन्य विषय केवल देखने के लिए हैं।'
                    : 'You can edit syllabus only for your assigned subjects. Other subjects are read-only.'}
                </span>
              </div>
              {isClassTeacherOfSelected && (
                <button
                  type="button"
                  onClick={() => setActiveView('class-teacher')}
                  className="text-primary font-bold hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {isHindi ? 'क्लास टीचर टूल्स खोलें →' : 'Open Class Teacher Tools →'}
                </button>
              )}
            </div>
          )}
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            <VFDataTable
              columns={subjectColumns}
              data={subjects}
              showSearch={false}
              showColumnToggle={false}
            />
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          SUB-VIEW 2: CLASS OVERVIEW, SECTION-WISE PERIOD ALLOCATIONS & MILESTONES
          ────────────────────────────────────────────────────────────────────────── */}
      {activeView === 'overview' && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-3.5 lg:gap-4">
          {/* Active Sections in Selected Class & Section-Wise Subject Period Allocation */}
          <VFCard
            title={`${currentClassProfile.className} ${isHindi ? 'सेक्शन्स' : 'Sections'}`}
            description={isHindi ? 'पीरियड्स अलॉटमेंट & मेंटर्स' : 'Period allocations & mentors'}
            className="bg-white border-border/80 md:col-span-2 rounded-[4px]"
            actions={
              !isTeacher ? (
                <button
                  type="button"
                  onClick={handleOpenClassDetailsDrawer}
                  className="px-2.5 py-1 rounded-[3px] bg-white hover:bg-slate-100 border border-border/80 text-xs font-bold text-foreground flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <UserCheck className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>{isHindi ? 'एडिट करें' : 'Edit Class'}</span>
                </button>
              ) : undefined
            }
          >
            <div className="space-y-4 pt-1">
              {currentClassProfile.sections.map((secName, idx) => {
                const totalWeeklyPeriods = subjects.reduce((sum, s) => sum + s.weeklyPeriods, 0);
                return (
                  <div
                    key={idx}
                    className="p-3 sm:p-3.5 rounded-[4px] bg-slate-100 border border-border/80 space-y-3"
                  >
                    {/* Section Header (Duplicate Update Button Removed!) */}
                    <div className="flex flex-wrap justify-between items-center gap-2 pb-2 border-b border-border/60">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-foreground text-sm tracking-wide">{secName}</span>
                        <VFBadge variant="outline" className="text-[10px] font-mono rounded-[3px]">
                          {currentClassProfile.room}
                        </VFBadge>
                        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-500/10 px-2 py-0.5 rounded-[3px] border border-emerald-500/25">
                          ~{Math.round(currentClassProfile.totalStudents / Math.max(1, currentClassProfile.sections.length))} {isHindi ? 'स्टूडेंट्स' : 'Students'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-semibold">
                        <span>{isHindi ? 'क्लास टीचर:' : 'Class Teacher:'}</span>
                        <span className="text-foreground font-bold">{currentClassProfile.classMentor}</span>
                      </div>
                    </div>

                    {/* Section Subject Period Allocation Breakdown */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                        <span>{isHindi ? 'पीरियड्स' : 'Periods'}</span>
                        <span className="font-mono text-foreground font-bold">
                          {totalWeeklyPeriods} {isHindi ? 'टोटल पीरियड्स/वीक' : 'Total Periods/wk'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {subjects.map((sub) => {
                          const percentage = totalWeeklyPeriods > 0 ? Math.round((sub.weeklyPeriods / totalWeeklyPeriods) * 100) : 0;
                          return (
                            <div
                              key={sub.code}
                              className="p-2 rounded-[3px] bg-white border border-border/60 flex items-center justify-between gap-2 group hover:border-slate-400 transition-colors"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1 mb-1">
                                  <span className="text-xs font-bold text-foreground truncate" title={sub.name}>
                                    {sub.name}
                                  </span>
                                  <span className="font-mono text-[11px] font-extrabold text-foreground shrink-0">
                                    {sub.weeklyPeriods} {isHindi ? 'प्र.' : 'p/w'}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <div className="flex-1 h-1.5 rounded-[2px] bg-muted/60 overflow-hidden">
                                    <div
                                      className="h-full bg-primary rounded-[2px] transition-all"
                                      style={{ width: `${Math.min(percentage, 100)}%` }}
                                    />
                                  </div>
                                  <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                                    {percentage}%
                                  </span>
                                </div>
                                <div className="flex items-center justify-between text-[10px] text-muted-foreground mt-1">
                                  <span className="truncate">{sub.teacherInCharge}</span>
                                  <span className="font-mono text-[9px] text-muted-foreground/70 shrink-0">
                                    {sub.theoryMarks}Th/{sub.internalMarks}Int
                                  </span>
                                </div>
                              </div>
                              {!isTeacher && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditSubject(sub)}
                                  className="p-1 rounded-[3px] bg-white hover:bg-slate-100 border border-border/60 text-muted-foreground hover:text-foreground opacity-80 group-hover:opacity-100 transition-opacity cursor-pointer shrink-0"
                                  title={isHindi ? 'एडिट करें' : 'Edit Subject'}
                                >
                                  <Edit2 className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </VFCard>

          {/* Academic Calendar Milestones (Fully Interactive & Editable in Drawer) */}
          <VFCard
            title={isHindi ? 'माइलस्टोन्स' : 'Milestones'}
            description={isHindi ? 'सेशन रोडमैप' : 'Session roadmap'}
            className="bg-white border-border/80 rounded-[4px]"
            actions={
              !isTeacher ? (
                <VFButton
                  size="sm"
                  onClick={handleOpenAddMilestone}
                  className="h-7 px-2.5 text-xs font-bold rounded-[3px] shadow-xs"
                  leftIcon={<Plus className="h-3 w-3" />}
                >
                  {isHindi ? 'न्यू माइलस्टोन' : 'Milestone'}
                </VFButton>
              ) : undefined
            }
          >
            <div className="space-y-3 text-xs pt-1">
              {milestones.length === 0 ? (
                <div className="p-4 rounded-[4px] bg-slate-100 border border-border/60 text-center space-y-2">
                  <p className="text-muted-foreground">{isHindi ? 'कोई एकेडमिक माइलस्टोन कॉन्फ़िगर नहीं है।' : 'No academic milestones configured.'}</p>
                  {!isTeacher && (
                    <VFButton size="sm" onClick={handleOpenAddMilestone} className="text-xs rounded-[3px]">
                      {isHindi ? 'पहला माइलस्टोन क्रिएट करें' : 'Create First Milestone'}
                    </VFButton>
                  )}
                </div>
              ) : (
                milestones.map((ms) => (
                  <div
                    key={ms.id}
                    className="p-3 rounded-[4px] bg-slate-100 border border-border/70 space-y-2 relative group hover:border-slate-400 transition-colors"
                  >
                    {/* Top Row: Title & Badges */}
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <span className="font-bold text-foreground block text-xs leading-snug">
                          {ms.title}
                        </span>
                        <span className="text-[10px] text-muted-foreground font-semibold">
                          {ms.term} · {ms.assessmentType}
                        </span>
                      </div>
                      <VFBadge
                        variant={
                          ms.status === 'In Progress'
                            ? 'success'
                            : ms.status === 'Completed'
                            ? 'default'
                            : 'outline'
                        }
                        className="text-[10px] font-bold shrink-0 rounded-[3px]"
                      >
                        {isHindi && ms.status === 'In Progress'
                          ? 'सक्रिय'
                          : isHindi && ms.status === 'Upcoming'
                          ? 'आगामी'
                          : isHindi && ms.status === 'Scheduled'
                          ? 'शेड्यूल्ड'
                          : isHindi && ms.status === 'Completed'
                          ? 'पूर्ण'
                          : ms.status}
                      </VFBadge>
                    </div>

                    {/* Dates Row */}
                    <div className="flex items-center gap-1.5 text-muted-foreground font-mono text-[11px]">
                      <Calendar className="h-3 w-3 text-muted-foreground shrink-0" />
                      <span>{ms.startDate} – {ms.endDate}</span>
                    </div>

                    {/* Syllabus Target Bar */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-muted-foreground font-medium">
                          {isHindi ? 'टारगेट सिलेबस कवरेज:' : 'Target Syllabus Coverage:'}
                        </span>
                        <span className="font-bold text-foreground font-mono">{ms.targetSyllabusCoverage}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-[2px] bg-muted/60 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-[2px] transition-all"
                          style={{ width: `${ms.targetSyllabusCoverage}%` }}
                        />
                      </div>
                    </div>

                    {/* Notes if present */}
                    {ms.notes && (
                      <p className="text-[11px] text-muted-foreground/80 line-clamp-2 italic pt-0.5 border-t border-border/40">
                        {ms.notes}
                      </p>
                    )}

                    {/* Card Actions: Edit & Delete (Admin/School only) */}
                    {!isTeacher && (
                      <div className="flex justify-end gap-1.5 pt-1.5 border-t border-border/50">
                        <button
                          type="button"
                          onClick={() => handleOpenEditMilestone(ms)}
                          className="p-1 rounded-[3px] bg-white hover:bg-slate-200 border border-border/60 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                          title={isHindi ? 'माइलस्टोन एडिट करें' : 'Edit Milestone'}
                        >
                          <Edit2 className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMilestone(ms.id, ms.title)}
                          className="p-1 rounded-[3px] bg-slate-100 hover:bg-rose-50 border border-border/60 text-muted-foreground hover:text-rose-700 transition-colors cursor-pointer"
                          title={isHindi ? 'माइलस्टोन डिलीट करें' : 'Delete Milestone'}
                        >
                          <Trash2 className="h-3 w-3 text-rose-700" />
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </VFCard>
        </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          SUB-VIEW 2B: CLASS TEACHER DEDICATED HUB (Only for assigned class teacher)
          ────────────────────────────────────────────────────────────────────────── */}
      {activeView === 'class-teacher' && isClassTeacherOfSelected && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2 space-y-3">
          {/* Quick Class Actions */}
          <VFCard
            title={`${currentClassProfile.className} — ${isHindi ? 'क्लास टीचर हब' : 'Class Teacher Hub'}`}
            description={
              ownedSections.length > 0
                ? `${isHindi ? 'आवंटित सेक्शन:' : 'Responsible for:'} ${ownedSections.join(', ')}`
                : `${isHindi ? 'क्लास मेंटर:' : 'Class Mentor:'} ${currentClassProfile.classMentor}`
            }
          >
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => navigate({ to: '/attendance' })}
                className="p-3 rounded-[4px] border border-border bg-white hover:border-primary hover:bg-orange-50/40 text-left space-y-1 transition-colors cursor-pointer"
              >
                <ClipboardCheck className="h-4 w-4 text-primary" />
                <p className="text-xs font-bold text-foreground">{isHindi ? 'उपस्थिति दर्ज करें' : 'Take Attendance'}</p>
                <p className="text-[11px] text-muted-foreground">{isHindi ? 'दैनिक हाज़िरी और अवकाश' : 'Daily roll & on-leave'}</p>
              </button>
              <button
                type="button"
                onClick={() => navigate({ to: '/students' })}
                className="p-3 rounded-[4px] border border-border bg-white hover:border-primary hover:bg-orange-50/40 text-left space-y-1 transition-colors cursor-pointer"
              >
                <Users className="h-4 w-4 text-primary" />
                <p className="text-xs font-bold text-foreground">{isHindi ? 'कक्षा विद्यार्थी' : 'Class Students'}</p>
                <p className="text-[11px] text-muted-foreground">{isHindi ? 'विद्यार्थी सूची देखें' : 'View class roster'}</p>
              </button>
              <button
                type="button"
                onClick={() => navigate({ to: '/communication' })}
                className="p-3 rounded-[4px] border border-border bg-white hover:border-primary hover:bg-orange-50/40 text-left space-y-1 transition-colors cursor-pointer"
              >
                <Megaphone className="h-4 w-4 text-primary" />
                <p className="text-xs font-bold text-foreground">{isHindi ? 'कक्षा सूचना भेजें' : 'Send Class Notice'}</p>
                <p className="text-[11px] text-muted-foreground">{isHindi ? 'केवल आपकी कक्षा के विद्यार्थी' : 'Message your students'}</p>
              </button>
              <button
                type="button"
                onClick={() => navigate({ to: '/timetable' })}
                className="p-3 rounded-[4px] border border-border bg-white hover:border-primary hover:bg-orange-50/40 text-left space-y-1 transition-colors cursor-pointer"
              >
                <Clock className="h-4 w-4 text-primary" />
                <p className="text-xs font-bold text-foreground">{isHindi ? 'टाइमटेबल देखें' : 'View Timetable'}</p>
                <p className="text-[11px] text-muted-foreground">{isHindi ? 'पीरियड शेड्यूल' : 'Check daily schedule'}</p>
              </button>
            </div>
          </VFCard>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {/* Monitor Syllabus Across All Subjects in This Class */}
            <VFCard
              className="lg:col-span-2"
              title={isHindi ? 'सभी विषयों की सिलेबस प्रगति' : 'Class Syllabus Progress (All Subjects)'}
              description={isHindi ? 'अपने विषय एडिट करें, अन्य विषय देखें' : 'Edit your own subjects; monitor the rest read-only'}
            >
              <div className="space-y-2.5">
                {subjects.map((sub) => {
                  const chs = getChaptersForSubject(sub);
                  const done = chs.filter((c) => c.completed).length;
                  const pct = chs.length > 0 ? Math.round((done / chs.length) * 100) : 0;
                  const mine = canTeacherEditSubject(sub);
                  return (
                    <div
                      key={sub.code}
                      className="p-3 rounded-[4px] border border-border bg-slate-50 flex items-center justify-between gap-3 flex-wrap"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-foreground truncate">{sub.name}</span>
                          <VFBadge variant={mine ? 'success' : 'default'} className="text-[9px] h-4 px-1.5 rounded-[3px]">
                            {mine ? (isHindi ? 'मेरा विषय' : 'Mine') : (isHindi ? 'केवल देखें' : 'Read-only')}
                          </VFBadge>
                        </div>
                        <p className="text-[11px] text-muted-foreground">{sub.teacherInCharge}</p>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-[2px] bg-slate-200 overflow-hidden">
                            <div className="h-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="font-mono text-[11px] font-bold text-foreground shrink-0">
                            {done}/{chs.length} ({pct}%)
                          </span>
                        </div>
                      </div>
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-xs rounded-[4px]"
                        onClick={() => {
                          setSyllabusTarget(sub);
                          setNewChapterTitle('');
                        }}
                      >
                        {mine ? (isHindi ? 'अपडेट' : 'Update') : (isHindi ? 'देखें' : 'View')}
                      </VFButton>
                    </div>
                  );
                })}
              </div>
            </VFCard>

            {/* Class Leadership & Homeroom Notes */}
            <VFCard
              title={isHindi ? 'कक्षा प्रबंधन नोट्स' : 'Homeroom & Monitor Notes'}
              description={isHindi ? 'इस कक्षा के लिए विशेष नोट्स' : 'Saved for your class teacher duties'}
              actions={
                <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs rounded-[4px]" onClick={openCtNotesDrawer}>
                  {isHindi ? 'एडिट' : 'Edit'}
                </VFButton>
              }
            >
              <div className="space-y-3 text-xs">
                <div className="p-2.5 rounded-[4px] bg-slate-50 border border-border space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {isHindi ? 'क्लास मॉनिटर / CR' : 'Class Monitors / CR'}
                  </span>
                  <p className="font-semibold text-foreground">
                    {currentCtNotes.monitors || (isHindi ? 'अभी सेट नहीं किया गया' : 'Not assigned yet')}
                  </p>
                </div>
                <div className="p-2.5 rounded-[4px] bg-slate-50 border border-border space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {isHindi ? 'रूम / सीटिंग नोट' : 'Room / Seating Note'}
                  </span>
                  <p className="font-semibold text-foreground">
                    {currentCtNotes.roomNote || currentClassProfile.room}
                  </p>
                </div>
                <div className="p-2.5 rounded-[4px] bg-slate-50 border border-border space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {isHindi ? 'PTM / अभिभावक फॉलो-अप' : 'PTM / Parent Follow-up'}
                  </span>
                  <p className="text-slate-700 whitespace-pre-wrap">
                    {currentCtNotes.ptmNote || (isHindi ? 'कोई फॉलो-अप नोट नहीं' : 'No PTM reminders yet.')}
                  </p>
                </div>
                <div className="p-2.5 rounded-[4px] bg-slate-50 border border-border space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {isHindi ? 'क्लास रिमार्क्स' : 'General Class Remarks'}
                  </span>
                  <p className="text-slate-700 whitespace-pre-wrap">
                    {currentCtNotes.remarks || (isHindi ? 'कोई रिमार्क नहीं' : 'No remarks recorded.')}
                  </p>
                </div>
              </div>
            </VFCard>
          </div>
        </div>
      )}
        </>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          DRAWER 1: SUBJECT MANAGEMENT (ADD / EDIT) - NO BOOK CATALOGING (BELONGS IN E-LIBRARY)
          ────────────────────────────────────────────────────────────────────────── */}
      <VFDrawer
        isOpen={isSubjectDrawerOpen}
        onClose={() => setIsSubjectDrawerOpen(false)}
        title={
          editingSubject
            ? (isHindi ? 'सब्जेक्ट एडिट करें' : 'Edit Subject')
            : (isHindi ? 'ऐड सब्जेक्ट' : 'Add Subject')
        }
        description={
          isHindi
            ? 'सब्जेक्ट और पीरियड डिटेल्स।'
            : 'Subject details & periods.'
        }
        className="max-w-xl bg-slate-50 border-l border-border/90"
        bodyClassName="p-5 space-y-4 text-xs no-scrollbar"
        headerActions={
          <button
            onClick={() => setIsSubjectDrawerOpen(false)}
            className="p-1.5 rounded-[4px] text-muted-foreground hover:text-foreground hover:bg-slate-100 transition-colors cursor-pointer"
            title="Close Drawer"
          >
            <X className="h-4 w-4" />
          </button>
        }
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs font-bold rounded-[4px]"
              onClick={() => setIsSubjectDrawerOpen(false)}
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              type="button"
              size="sm"
              className="h-8 px-4 text-xs font-bold rounded-[4px] shadow-xs"
              leftIcon={<Check className="h-3.5 w-3.5" />}
              onClick={handleSaveSubject}
            >
              {editingSubject ? (isHindi ? 'सेव करें' : 'Save Changes') : (isHindi ? 'ऐड करें' : 'Save Subject')}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleSaveSubject} className="space-y-3.5">
          {/* Section 1: Subject Identity & Workload */}
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-3">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? 'सब्जेक्ट डिटेल्स' : 'Subject Details'}
            </h4>

            <div className="space-y-1">
              <label className="text-xs font-bold text-foreground">{isHindi ? 'नेम *' : 'Name *'}</label>
              <VFInput
                required
                placeholder="e.g. Mathematics Standard, Science"
                value={subjectForm.name}
                onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                className="bg-slate-100 border-border h-9 text-xs rounded-[4px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">{isHindi ? 'कोड *' : 'Code *'}</label>
                <VFInput
                  required
                  placeholder={`SUB-${selectedClassId.replace('Class ', '')}-MTH`}
                  value={subjectForm.code}
                  onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
                  className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">{isHindi ? 'पीरियड्स *' : 'Periods/wk *'}</label>
                <VFInput
                  type="number"
                  min="1"
                  max="12"
                  value={String(subjectForm.weeklyPeriods)}
                  onChange={(e) => setSubjectForm({ ...subjectForm, weeklyPeriods: Number(e.target.value) })}
                  className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">{isHindi ? 'श्रेणी' : 'Type'}</label>
                <VFSelect
                  value={subjectForm.type}
                  onChange={(e) => setSubjectForm({ ...subjectForm, type: e.target.value as any })}
                  options={[
                    { label: 'Core Compulsory', value: 'Core Compulsory' },
                    { label: 'Core Science', value: 'Core Science' },
                    { label: 'Language & Comms', value: 'Language & Comms' },
                    { label: 'Commerce Core', value: 'Commerce Core' },
                    { label: 'Skill & IT', value: 'Skill & IT' },
                    { label: 'Elective', value: 'Elective' },
                    { label: 'Humanities Core', value: 'Humanities Core' },
                  ]}
                  className="bg-slate-100 border-border h-9 text-xs rounded-[4px] w-full"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">{isHindi ? 'मेंटर' : 'Mentor'}</label>
                <VFInput
                  placeholder="e.g. Dr. Rajesh Sharma"
                  value={subjectForm.teacherInCharge}
                  onChange={(e) => setSubjectForm({ ...subjectForm, teacherInCharge: e.target.value })}
                  className="bg-slate-100 border-border h-9 text-xs rounded-[4px]"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Grading Structure & Chapters */}
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-3">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? 'मार्क्स & चैप्टर्स' : 'Marks & Chapters'}
            </h4>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">{isHindi ? 'थ्योरी' : 'Theory'}</label>
                <VFInput
                  type="number"
                  value={String(subjectForm.theoryMarks)}
                  onChange={(e) => setSubjectForm({ ...subjectForm, theoryMarks: Number(e.target.value) })}
                  className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">{isHindi ? 'इंटरनल' : 'Internal'}</label>
                <VFInput
                  type="number"
                  value={String(subjectForm.internalMarks)}
                  onChange={(e) => setSubjectForm({ ...subjectForm, internalMarks: Number(e.target.value) })}
                  className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">{isHindi ? 'चैप्टर्स' : 'Chapters'}</label>
                <VFInput
                  type="number"
                  value={String(subjectForm.syllabusChapters)}
                  onChange={(e) => setSubjectForm({ ...subjectForm, syllabusChapters: Number(e.target.value) })}
                  className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
                />
              </div>
            </div>

            <div className="p-2.5 rounded-[4px] bg-slate-100 border border-border/70 flex items-center justify-between text-xs">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <Book className="h-3.5 w-3.5 text-foreground/70" />
                {isHindi ? 'टेक्स्टबुक्स:' : 'Textbooks:'}
              </span>
              <a
                href={getSubsystemUrl(SUBSYSTEMS.ELIBRARY)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-foreground hover:underline font-bold flex items-center gap-1 text-[11px]"
              >
                {isHindi ? 'ई-लाइब्रेरी ↗' : 'E-Library ↗'}
              </a>
            </div>
          </div>
        </form>
      </VFDrawer>

      {/* ──────────────────────────────────────────────────────────────────────────
          DRAWER 2: CLASS DETAILS & MENTOR UPDATE
          ────────────────────────────────────────────────────────────────────────── */}
      <VFDrawer
        isOpen={isClassDetailsDrawerOpen}
        onClose={() => setIsClassDetailsDrawerOpen(false)}
        title={isHindi ? `${currentClassProfile.className} – डिटेल्स` : `Edit Class: ${currentClassProfile.className}`}
        description={isHindi ? 'क्लास मेंटर, रूम और कैपेसिटी।' : 'Class mentor, room and capacity.'}
        className="max-w-lg bg-slate-50 border-l border-border/90"
        bodyClassName="p-5 space-y-4 text-xs no-scrollbar"
        headerActions={
          <button
            onClick={() => setIsClassDetailsDrawerOpen(false)}
            className="p-1.5 rounded-[4px] text-muted-foreground hover:text-foreground hover:bg-slate-100 transition-colors cursor-pointer"
            title="Close Drawer"
          >
            <X className="h-4 w-4" />
          </button>
        }
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs font-bold rounded-[4px]"
              onClick={() => setIsClassDetailsDrawerOpen(false)}
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              type="button"
              size="sm"
              className="h-8 px-4 text-xs font-bold rounded-[4px] shadow-xs"
              leftIcon={<Check className="h-3.5 w-3.5" />}
              onClick={handleSaveClassDetails}
            >
              {isHindi ? 'सेव करें' : 'Save Details'}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleSaveClassDetails} className="space-y-3.5">
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-3">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? 'मेंटर & रूम' : 'Mentor & Room'}
            </h4>

            <div className="space-y-1">
              <label className="text-xs font-bold text-foreground">{isHindi ? 'क्लास टीचर *' : 'Mentor *'}</label>
              <VFInput
                required
                placeholder="e.g. Dr. Rajesh Sharma"
                value={classDetailsForm.classMentor}
                onChange={(e) => setClassDetailsForm({ ...classDetailsForm, classMentor: e.target.value })}
                className="bg-slate-100 border-border h-9 text-xs rounded-[4px]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-foreground">{isHindi ? 'रूम *' : 'Room *'}</label>
              <VFInput
                required
                placeholder="e.g. Room 201"
                value={classDetailsForm.room}
                onChange={(e) => setClassDetailsForm({ ...classDetailsForm, room: e.target.value })}
                className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-3">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? 'कैपेसिटी & स्टेज' : 'Capacity & Stage'}
            </h4>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">{isHindi ? 'टोटल स्टूडेंट्स' : 'Students'}</label>
                <VFInput
                  type="number"
                  value={String(classDetailsForm.totalStudents)}
                  onChange={(e) => setClassDetailsForm({ ...classDetailsForm, totalStudents: Number(e.target.value) })}
                  className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">{isHindi ? 'स्टेज' : 'Stage'}</label>
                <VFInput
                  value={classDetailsForm.stage}
                  onChange={(e) => setClassDetailsForm({ ...classDetailsForm, stage: e.target.value })}
                  className="bg-slate-100 border-border h-9 text-xs rounded-[4px]"
                />
              </div>
            </div>
          </div>
        </form>
      </VFDrawer>

      {/* ──────────────────────────────────────────────────────────────────────────
          DRAWER 3: ACADEMIC MILESTONES (CREATE & EDIT IN DRAWER)
          ────────────────────────────────────────────────────────────────────────── */}
      <VFDrawer
        isOpen={isMilestoneDrawerOpen}
        onClose={() => setIsMilestoneDrawerOpen(false)}
        title={
          editingMilestone
            ? (isHindi ? 'माइलस्टोन' : 'Edit Milestone')
            : (isHindi ? 'ऐड माइलस्टोन' : 'Add Milestone')
        }
        description={
          isHindi
            ? 'असेसमेंट & टाइमलाइन।'
            : 'Evaluation and timeline.'
        }
        className="max-w-xl bg-slate-50 border-l border-border/90"
        bodyClassName="p-5 space-y-4 text-xs no-scrollbar"
        headerActions={
          <button
            onClick={() => setIsMilestoneDrawerOpen(false)}
            className="p-1.5 rounded-[4px] text-muted-foreground hover:text-foreground hover:bg-slate-100 transition-colors cursor-pointer"
            title="Close Drawer"
          >
            <X className="h-4 w-4" />
          </button>
        }
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs font-bold rounded-[4px]"
              onClick={() => setIsMilestoneDrawerOpen(false)}
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              type="button"
              size="sm"
              className="h-8 px-4 text-xs font-bold rounded-[4px] shadow-xs"
              leftIcon={<Check className="h-3.5 w-3.5" />}
              onClick={handleSaveMilestone}
            >
              {editingMilestone ? (isHindi ? 'सेव करें' : 'Save Changes') : (isHindi ? 'ऐड करें' : 'Save Milestone')}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleSaveMilestone} className="space-y-3.5">
          {/* Card 1: Milestone Identity */}
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-3">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? 'माइलस्टोन डिटेल्स' : 'Milestone'}
            </h4>

            <div className="space-y-1">
              <label className="text-xs font-bold text-foreground">{isHindi ? 'टाइटल *' : 'Title *'}</label>
              <VFInput
                required
                placeholder="e.g. Term 1 Mid-Year Evaluation"
                value={milestoneForm.title}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, title: e.target.value })}
                className="bg-slate-100 border-border h-9 text-xs rounded-[4px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">{isHindi ? 'टर्म' : 'Term'}</label>
                <VFSelect
                  value={milestoneForm.term}
                  onChange={(e) => setMilestoneForm({ ...milestoneForm, term: String(e.target.value) })}
                  options={[
                    { label: 'Term 1 (Mid-Year)', value: 'Term 1' },
                    { label: 'Term 2 (Final)', value: 'Term 2' },
                    { label: 'Periodic Test 1', value: 'Periodic Test 1' },
                    { label: 'Periodic Test 2', value: 'Periodic Test 2' },
                    { label: 'Pre-Board Examination', value: 'Pre-Board' },
                    { label: 'Final CBSE Board', value: 'Final Board' },
                  ]}
                  className="bg-slate-100 border-border h-9 text-xs rounded-[4px] w-full"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">{isHindi ? 'टाइप' : 'Type'}</label>
                <VFSelect
                  value={milestoneForm.assessmentType}
                  onChange={(e) => setMilestoneForm({ ...milestoneForm, assessmentType: e.target.value as any })}
                  options={[
                    { label: 'Mid-Term Exam', value: 'Mid-Term Exam' },
                    { label: 'Periodic Test', value: 'Periodic Test' },
                    { label: 'Pre-Board Exam', value: 'Pre-Board Exam' },
                    { label: 'Final CBSE Board', value: 'Final CBSE Board' },
                    { label: 'Internal Assessment & Practical', value: 'Internal Assessment & Practical' },
                  ]}
                  className="bg-slate-100 border-border h-9 text-xs rounded-[4px] w-full"
                />
              </div>
            </div>
          </div>

          {/* Card 2: Timeline & Coverage */}
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-3">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? 'टाइमलाइन & टारगेट' : 'Timeline & Target'}
            </h4>

            <div className="grid grid-cols-2 gap-3">
              <VFDatePicker
                label={isHindi ? 'स्टार्ट डेट' : 'Start Date'}
                required
                placeholder={isHindi ? 'तारीख चुनें' : 'Select date'}
                value={milestoneForm.startDate}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, startDate: e.target.value })}
              />
              <VFDatePicker
                label={isHindi ? 'एंड डेट' : 'End Date'}
                required
                placeholder={isHindi ? 'तारीख चुनें' : 'Select date'}
                value={milestoneForm.endDate}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, endDate: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">{isHindi ? 'कवरेज (%):' : 'Coverage (%):'}</label>
                <div className="flex items-center gap-2">
                  <VFInput
                    type="number"
                    min="0"
                    max="100"
                    value={String(milestoneForm.targetSyllabusCoverage)}
                    onChange={(e) => setMilestoneForm({ ...milestoneForm, targetSyllabusCoverage: Number(e.target.value) })}
                    className="bg-slate-100 border-border font-mono h-9 text-xs rounded-[4px]"
                  />
                  <span className="font-mono font-bold text-xs text-foreground">%</span>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">{isHindi ? 'स्टेटस' : 'Status'}</label>
                <VFSelect
                  value={milestoneForm.status}
                  onChange={(e) => setMilestoneForm({ ...milestoneForm, status: e.target.value as any })}
                  options={[
                    { label: 'Upcoming', value: 'Upcoming' },
                    { label: 'In Progress', value: 'In Progress' },
                    { label: 'Scheduled', value: 'Scheduled' },
                    { label: 'Completed', value: 'Completed' },
                  ]}
                  className="bg-slate-100 border-border h-9 text-xs rounded-[4px] w-full"
                />
              </div>
            </div>
          </div>

          {/* Card 3: Scope Notes */}
          <div className="p-3.5 rounded-[4px] bg-white border border-border/80 space-y-2">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isHindi ? 'गाइडलाइंस' : 'Guidelines'}
            </h4>
            <VFTextarea
              rows={3}
              placeholder="e.g. 50% prescribed syllabus coverage."
              value={milestoneForm.notes}
              onChange={(e) => setMilestoneForm({ ...milestoneForm, notes: e.target.value })}
              className="bg-slate-100 border-border text-xs rounded-[4px]"
            />
          </div>
        </form>
      </VFDrawer>

      {/* ─── CLASS TEACHER NOTES DRAWER ─── */}
      <VFDrawer
        isOpen={isCtNotesDrawerOpen}
        onClose={() => setIsCtNotesDrawerOpen(false)}
        title={isHindi ? 'क्लास टीचर नोट्स अपडेट करें' : 'Edit Class Teacher Notes'}
        description={`${currentClassProfile.className}${ownedSections.length ? ` · ${ownedSections.join(', ')}` : ''}`}
        className="max-w-md"
        bodyClassName="p-4 space-y-3"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton size="sm" variant="outline" onClick={() => setIsCtNotesDrawerOpen(false)}>
              {t('action.cancel')}
            </VFButton>
            <VFButton size="sm" disabled={noteSave.isPending} onClick={() => saveCtNotes()}>
              {isHindi ? 'नोट्स सहेजें' : 'Save Notes'}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={saveCtNotes} className="space-y-3">
          <VFInput
            label={isHindi ? 'क्लास मॉनिटर / CR नाम' : 'Class Monitors / CR Names'}
            value={ctNotesForm.monitors}
            onChange={(e) => setCtNotesForm({ ...ctNotesForm, monitors: e.target.value })}
            placeholder="e.g. Aarav Verma, Ananya Sharma"
          />
          <VFInput
            label={isHindi ? 'रूम / सीटिंग नोट' : 'Room / Seating Note'}
            value={ctNotesForm.roomNote}
            onChange={(e) => setCtNotesForm({ ...ctNotesForm, roomNote: e.target.value })}
            placeholder="e.g. Room 201 — Front row reserved for lab groups"
          />
          <VFTextarea
            label={isHindi ? 'PTM / अभिभावक फॉलो-अप' : 'PTM / Parent Follow-up Notes'}
            rows={3}
            value={ctNotesForm.ptmNote}
            onChange={(e) => setCtNotesForm({ ...ctNotesForm, ptmNote: e.target.value })}
            placeholder={isHindi ? 'अभिभावक बैठक के लिए मुख्य बिंदु...' : 'Points to discuss with parents...'}
          />
          <VFTextarea
            label={isHindi ? 'सामान्य कक्षा रिमार्क्स' : 'General Class Remarks'}
            rows={3}
            value={ctNotesForm.remarks}
            onChange={(e) => setCtNotesForm({ ...ctNotesForm, remarks: e.target.value })}
            placeholder={isHindi ? 'अनुशासन, प्रोजेक्ट्स या रिमाइंडर...' : 'Discipline, projects, or reminders...'}
          />
        </form>
      </VFDrawer>

      {/* ─── SET SYLLABUS & CHAPTER COMPLETION DRAWER ─── */}
      <VFDrawer
        isOpen={Boolean(syllabusTarget)}
        onClose={() => setSyllabusTarget(null)}
        title={syllabusTarget ? `${isHindi ? 'सिलेबस' : 'Syllabus'} · ${syllabusTarget.name}` : 'Syllabus'}
        description={
          syllabusTarget
            ? `${selectedClassId} · ${syllabusTarget.code}${!canTeacherEditSubject(syllabusTarget) ? (isHindi ? ' (केवल देखने के लिए)' : ' (Read-only)') : ''}`
            : ''
        }
        className="max-w-lg"
        bodyClassName="p-4 space-y-3"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton size="sm" variant="outline" onClick={() => setSyllabusTarget(null)}>
              {isHindi ? 'बंद करें' : 'Done'}
            </VFButton>
          </div>
        }
      >
        {syllabusTarget && (() => {
          const canEdit = canTeacherEditSubject(syllabusTarget);
          if (!curriculum.data) {
            return (
              <div role="status" className="space-y-2 text-xs text-muted-foreground">
                <p>{curriculum.isError
                  ? (isHindi ? 'पाठ्यक्रम लोड नहीं हो सका।' : 'Could not load the syllabus.')
                  : (isHindi ? 'पाठ्यक्रम लोड हो रहा है…' : 'Loading syllabus…')}</p>
                {curriculum.isError && (
                  <VFButton size="sm" variant="outline" onClick={() => void curriculum.refetch()}>
                    {isHindi ? 'फिर से कोशिश करें' : 'Try again'}
                  </VFButton>
                )}
              </div>
            );
          }
          const chs = getChaptersForSubject(syllabusTarget);
          const done = chs.filter((c) => c.completed).length;
          const pct = chs.length > 0 ? Math.round((done / chs.length) * 100) : 0;
          return (
            <div className="space-y-3">
              {!canEdit && (
                <div className="text-xs text-slate-700 bg-slate-100 border border-border rounded-[4px] px-3 py-2">
                  {isHindi
                    ? `यह विषय ${syllabusTarget.teacherInCharge} द्वारा पढ़ाया जाता है। आप प्रगति देख सकते हैं लेकिन बदलाव नहीं कर सकते।`
                    : `This subject is assigned to ${syllabusTarget.teacherInCharge}. You can monitor progress in read-only mode.`}
                </div>
              )}
              <div className="p-3 rounded-[4px] bg-slate-50 border border-border space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>{isHindi ? 'प्रगति' : 'Completion Progress'}</span>
                  <span className="font-mono text-emerald-700">{done} / {chs.length} ({pct}%)</span>
                </div>
                <div className="w-full h-2 rounded-[2px] bg-slate-200 overflow-hidden">
                  <div className="h-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
                </div>
              </div>

              {canEdit && (
                <div className="flex items-center gap-2">
                  <VFInput
                    value={newChapterTitle}
                    onChange={(e) => setNewChapterTitle(e.target.value)}
                    placeholder={isHindi ? 'नया चैप्टर / टॉपिक जोड़ें...' : 'Add chapter or topic…'}
                  />
                  <VFButton
                    size="sm"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    disabled={!newChapterTitle.trim() || chapterSave.isPending}
                    onClick={() => {
                      const next = [
                        ...chs,
                        { id: `ch-${Date.now()}`, title: newChapterTitle.trim(), completed: false },
                      ];
                      persistChapters(syllabusTarget, next, true);
                    }}
                  >
                    {isHindi ? 'जोड़ें' : 'Add'}
                  </VFButton>
                </div>
              )}

              <div className="space-y-1.5 max-h-[380px] overflow-y-auto no-scrollbar pr-1">
                {chs.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-[4px] border border-border bg-white hover:bg-slate-50"
                  >
                    <label className={`flex items-center gap-2.5 min-w-0 flex-1 ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}>
                      <input
                        type="checkbox"
                        checked={ch.completed}
                        disabled={!canEdit || chapterSave.isPending}
                        onChange={() => {
                          if (!canEdit) return;
                          const next = chs.map((item) =>
                            item.id === ch.id ? { ...item, completed: !item.completed } : item,
                          );
                          persistChapters(syllabusTarget, next);
                        }}
                        className="h-4 w-4 accent-emerald-600 rounded-sm shrink-0 disabled:opacity-60"
                      />
                      <span className={`text-xs font-semibold truncate ${ch.completed ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                        {ch.title}
                      </span>
                    </label>
                    {canEdit && (
                      <button
                        type="button"
                        disabled={chapterSave.isPending}
                        onClick={() => {
                          const next = chs.filter((item) => item.id !== ch.id);
                          persistChapters(syllabusTarget, next);
                        }}
                        className="p-1 rounded-[3px] text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0"
                        title={isHindi ? 'हटाएँ' : 'Remove'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
      </VFDrawer>
    </VFPageContainer>
  );
}
