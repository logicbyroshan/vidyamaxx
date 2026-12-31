import { useEffect, useState } from 'react';
import { apiClient } from '@vidyafloww/api';

export type AdmissionFieldTarget = 'application' | 'enquiry';
export type AdmissionFieldType = 'text' | 'email' | 'tel' | 'number' | 'date' | 'textarea' | 'select' | 'photo';

export interface AdmissionFieldConfig {
  key: string;
  label: string;
  labelHi: string;
  target: AdmissionFieldTarget;
  section: 'candidate' | 'guardian' | 'academic' | 'address' | 'custom';
  type: AdmissionFieldType;
  enabled: boolean;
  required: boolean;
  locked?: boolean;
  isCustom?: boolean;
  placeholder?: string;
  options?: string[];
}

export const CBSE_ADMISSION_REFERENCE_URL = 'https://www.cbse.gov.in/cbsenew/admission.html';

export type AdmissionCategoryId =
  | 'fresh'
  | 'cbse_transfer'
  | 'non_cbse_transfer'
  | 'mid_term_transfer'
  | 'board_change';

export type DocumentRequirementMode = 'required' | 'optional' | 'conditional';

export interface AdmissionCategoryMeta {
  id: AdmissionCategoryId;
  label: string;
  labelHi: string;
  shortLabel: string;
  shortLabelHi: string;
}

export const ADMISSION_CATEGORIES: AdmissionCategoryMeta[] = [
  { id: 'fresh', label: 'Fresh Admission', labelHi: 'नया प्रवेश', shortLabel: 'Fresh', shortLabelHi: 'नया' },
  { id: 'cbse_transfer', label: 'CBSE School Transfer', labelHi: 'CBSE विद्यालय स्थानांतरण', shortLabel: 'CBSE TC', shortLabelHi: 'CBSE TC' },
  { id: 'non_cbse_transfer', label: 'Non-CBSE / Other Board Transfer', labelHi: 'अन्य बोर्ड स्थानांतरण', shortLabel: 'Non-CBSE TC', shortLabelHi: 'अन्य बोर्ड' },
  { id: 'mid_term_transfer', label: 'Mid-Term / Parental Transfer', labelHi: 'मध्य-सत्र / अभिभावक स्थानांतरण', shortLabel: 'Mid-Term', shortLabelHi: 'मध्य-सत्र' },
  { id: 'board_change', label: 'Change of Board', labelHi: 'बोर्ड परिवर्तन', shortLabel: 'Board Change', shortLabelHi: 'बोर्ड बदलाव' },
];

export const ALL_ADMISSION_CATEGORY_IDS: AdmissionCategoryId[] = ADMISSION_CATEGORIES.map((c) => c.id);

export interface AdmissionDocumentConfig {
  key: string;
  label: string;
  labelHi: string;
  enabled: boolean;
  required: boolean;
  requirement?: DocumentRequirementMode;
  categories?: AdmissionCategoryId[];
  requiresCountersign?: boolean;
  countersignNote?: string;
  countersignNoteHi?: string;
  note?: string;
  noteHi?: string;
  cbseRule?: boolean;
  isCustom?: boolean;
}

export const DEFAULT_ADMISSION_DOCUMENTS: AdmissionDocumentConfig[] = [
  {
    key: 'birth_cert',
    label: 'Date of Birth Proof (Birth Certificate)',
    labelHi: 'जन्म तिथि प्रमाण (जन्म प्रमाण पत्र)',
    enabled: true,
    required: true,
    requirement: 'required',
    categories: ALL_ADMISSION_CATEGORY_IDS,
    note: 'Issued by Registrar of Births & Deaths (or previous school TC / admission register per state/UT norms).',
    noteHi: 'जन्म एवं मृत्यु रजिस्ट्रार द्वारा जारी (या राज्य/UT नियमों अनुसार पूर्व विद्यालय TC / प्रवेश रजिस्टर)।',
    cbseRule: true,
  },
  {
    key: 'tc',
    label: 'School Leaving / Transfer Certificate (TC)',
    labelHi: 'विद्यालय त्याग / स्थानांतरण प्रमाण पत्र (TC)',
    enabled: true,
    required: false,
    requirement: 'conditional',
    categories: ['cbse_transfer', 'non_cbse_transfer', 'mid_term_transfer', 'board_change'],
    requiresCountersign: true,
    countersignNote: 'CBSE-affiliated TC does not require countersignature; non-CBSE / other state board TC may require countersignature by the appropriate educational authority.',
    countersignNoteHi: 'CBSE संबद्ध TC पर प्रतिहस्ताक्षर आवश्यक नहीं; अन्य बोर्ड TC पर सक्षम शिक्षा अधिकारी के प्रतिहस्ताक्षर आवश्यक हो सकते हैं।',
    note: 'Signed by the Head of the previous institution.',
    noteHi: 'पूर्व विद्यालय के प्राचार्य/प्रमुख द्वारा हस्ताक्षरित।',
    cbseRule: true,
  },
  {
    key: 'report_card',
    label: 'Qualifying Exam Report Card / Mark Sheet',
    labelHi: 'पिछली अर्हक कक्षा अंकतालिका / रिपोर्ट कार्ड',
    enabled: true,
    required: false,
    requirement: 'conditional',
    categories: ['cbse_transfer', 'non_cbse_transfer', 'mid_term_transfer', 'board_change'],
    note: 'Proof of passing the previous qualifying class.',
    noteHi: 'पिछली कक्षा उत्तीर्ण करने का प्रमाण।',
    cbseRule: true,
  },
  {
    key: 'mid_term_request',
    label: 'Parental Transfer Request & Transfer Order',
    labelHi: 'अभिभावक अनुरोध पत्र व स्थानांतरण आदेश',
    enabled: true,
    required: false,
    requirement: 'conditional',
    categories: ['mid_term_transfer'],
    note: "Parent's formal request letter with attested copy of Transfer Order for mid-term / special admission.",
    noteHi: 'मध्य-सत्र / विशेष प्रवेश हेतु अभिभावक अनुरोध पत्र व स्थानांतरण आदेश की प्रमाणित प्रति।',
    cbseRule: true,
  },
  {
    key: 'board_change_docs',
    label: 'Board Change Request & School Records',
    labelHi: 'बोर्ड परिवर्तन अनुरोध व सहायक रिकॉर्ड',
    enabled: true,
    required: false,
    requirement: 'conditional',
    categories: ['board_change'],
    note: "Parent's request with justification and supporting records from previous school.",
    noteHi: 'कारण सहित अभिभावक का अनुरोध पत्र व पूर्व विद्यालय के सहायक रिकॉर्ड।',
    cbseRule: true,
  },
  {
    key: 'photos',
    label: 'Passport-Size Photographs (2)',
    labelHi: 'पासपोर्ट फ़ोटो (2)',
    enabled: true,
    required: true,
    requirement: 'required',
    categories: ALL_ADMISSION_CATEGORY_IDS,
  },
  {
    key: 'aadhaar',
    label: 'Student Aadhaar / ID Proof',
    labelHi: 'छात्र आधार / पहचान पत्र',
    enabled: true,
    required: false,
    requirement: 'optional',
    categories: ALL_ADMISSION_CATEGORY_IDS,
  },
  {
    key: 'address_proof',
    label: 'Parent Address Proof',
    labelHi: 'अभिभावक पता प्रमाण',
    enabled: true,
    required: false,
    requirement: 'optional',
    categories: ALL_ADMISSION_CATEGORY_IDS,
  },
  {
    key: 'category_cert',
    label: 'Category / Caste Certificate',
    labelHi: 'जाति / श्रेणी प्रमाण पत्र',
    enabled: false,
    required: false,
    requirement: 'optional',
    categories: ALL_ADMISSION_CATEGORY_IDS,
  },
];

export function normalizeDocumentConfig(doc: AdmissionDocumentConfig): AdmissionDocumentConfig {
  const requirement: DocumentRequirementMode =
    doc.requirement === 'required' || doc.requirement === 'optional' || doc.requirement === 'conditional'
      ? doc.requirement
      : doc.required
        ? 'required'
        : 'optional';
  const enabled = Boolean(doc.enabled);
  const categories = Array.isArray(doc.categories)
    ? doc.categories.filter((c): c is AdmissionCategoryId => ALL_ADMISSION_CATEGORY_IDS.includes(c))
    : ALL_ADMISSION_CATEGORY_IDS;
  return {
    ...doc,
    enabled,
    requirement,
    required: enabled && requirement === 'required',
    categories,
  };
}

export function resolveDocumentRequirement(
  doc: AdmissionDocumentConfig,
  category: AdmissionCategoryId,
): 'required' | 'optional' | 'not_applicable' {
  const norm = normalizeDocumentConfig(doc);
  if (!norm.enabled) return 'not_applicable';
  const cats = norm.categories && norm.categories.length > 0 ? norm.categories : ALL_ADMISSION_CATEGORY_IDS;
  if (norm.requirement === 'required') return 'required';
  if (norm.requirement === 'conditional') {
    return cats.includes(category) ? 'required' : 'not_applicable';
  }
  return cats.includes(category) ? 'optional' : 'not_applicable';
}

export function isDocumentCountersignApplicable(
  doc: AdmissionDocumentConfig,
  category: AdmissionCategoryId,
): boolean {
  return Boolean(doc.enabled && doc.requiresCountersign && category === 'non_cbse_transfer');
}

export function mergeFieldsConfig(saved: AdmissionFieldConfig[] | undefined | null): AdmissionFieldConfig[] {
  if (!Array.isArray(saved) || saved.length === 0) return DEFAULT_ADMISSION_FIELDS;
  const savedMap = new Map(saved.map((f) => [`${f.target}:${f.key}`, f]));
  const mergedDefaults = DEFAULT_ADMISSION_FIELDS.map((def) => {
    const override = savedMap.get(`${def.target}:${def.key}`);
    if (!override || def.locked) return def;
    return {
      ...def,
      enabled: Boolean(override.enabled),
      required: Boolean(override.enabled && override.required),
    };
  });
  const defaultKeys = new Set(DEFAULT_ADMISSION_FIELDS.map((d) => `${d.target}:${d.key}`));
  const customFields = saved.filter((f) => f.isCustom && !defaultKeys.has(`${f.target}:${f.key}`));
  return [...mergedDefaults, ...customFields];
}

export function mergeDocumentsConfig(saved: AdmissionDocumentConfig[] | undefined | null): AdmissionDocumentConfig[] {
  if (!Array.isArray(saved) || saved.length === 0) return DEFAULT_ADMISSION_DOCUMENTS;
  const savedMap = new Map(saved.map((d) => [d.key, d]));
  const merged = DEFAULT_ADMISSION_DOCUMENTS.map((def) => {
    const override = savedMap.get(def.key);
    if (!override) return normalizeDocumentConfig(def);
    const hasExplicitReq =
      override.requirement === 'required' ||
      override.requirement === 'optional' ||
      override.requirement === 'conditional';
    const nextRequirement: DocumentRequirementMode = hasExplicitReq
      ? override.requirement!
      : override.required
        ? 'required'
        : def.requirement ?? 'optional';
    return normalizeDocumentConfig({
      ...def,
      enabled: Boolean(override.enabled),
      requirement: nextRequirement,
      required: Boolean(override.enabled && nextRequirement === 'required'),
      categories: Array.isArray(override.categories) && override.categories.length > 0
        ? override.categories
        : def.categories,
      requiresCountersign:
        typeof override.requiresCountersign === 'boolean'
          ? override.requiresCountersign
          : def.requiresCountersign,
      countersignNote:
        typeof override.countersignNote === 'string'
          ? override.countersignNote
          : def.countersignNote,
      countersignNoteHi:
        typeof override.countersignNoteHi === 'string' && override.countersignNoteHi.length > 0
          ? override.countersignNoteHi
          : def.countersignNoteHi,
      note: typeof override.note === 'string' ? override.note : def.note,
      noteHi:
        typeof override.noteHi === 'string' && override.noteHi.length > 0
          ? override.noteHi
          : def.noteHi,
    });
  });
  const custom = saved
    .filter((d) => d.isCustom && !DEFAULT_ADMISSION_DOCUMENTS.some((def) => def.key === d.key))
    .map((d) => normalizeDocumentConfig(d));
  return [...merged, ...custom];
}

export const DEFAULT_ADMISSION_FIELDS: AdmissionFieldConfig[] = [
  // ── APPLICATION: Core (Locked) ─────────────────────────────────────────────
  { key: 'application_number', label: 'Application Number', labelHi: 'आवेदन क्रमांक', target: 'application', section: 'candidate', type: 'text', enabled: true, required: false, locked: true, placeholder: 'Auto-generated (APP-YYYY-NNNN)' },
  { key: 'candidate_name', label: 'Candidate Name', labelHi: 'आवेदक का नाम', target: 'application', section: 'candidate', type: 'text', enabled: true, required: true, locked: true, placeholder: 'Aarav Gupta' },
  { key: 'academic_session', label: 'Academic Session', labelHi: 'शैक्षणिक सत्र', target: 'application', section: 'academic', type: 'select', enabled: true, required: true, locked: true },
  { key: 'applied_class', label: 'Applied Class', labelHi: 'आवेदित कक्षा', target: 'application', section: 'academic', type: 'select', enabled: true, required: true, locked: true },
  { key: 'primary_guardian_name', label: 'Guardian Name', labelHi: 'अभिभावक का नाम', target: 'application', section: 'guardian', type: 'text', enabled: true, required: true, locked: true, placeholder: 'Rajesh Gupta' },
  { key: 'guardian_phone', label: 'Guardian Phone', labelHi: 'अभिभावक फ़ोन', target: 'application', section: 'guardian', type: 'tel', enabled: true, required: true, locked: true, placeholder: '+91 98100 00000' },

  // ── APPLICATION: Configurable Backend & Photo Fields ───────────────────────
  { key: 'candidate_photo', label: 'Student Photograph', labelHi: 'छात्र फ़ोटो', target: 'application', section: 'candidate', type: 'photo', enabled: true, required: false },
  { key: 'date_of_birth', label: 'Date of Birth', labelHi: 'जन्म तिथि', target: 'application', section: 'candidate', type: 'date', enabled: true, required: true },
  { key: 'gender', label: 'Gender', labelHi: 'लिंग', target: 'application', section: 'candidate', type: 'select', enabled: true, required: false, options: ['female', 'male', 'other'] },
  { key: 'blood_group', label: 'Blood Group', labelHi: 'रक्त समूह', target: 'application', section: 'candidate', type: 'select', enabled: true, required: false, options: ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'] },
  { key: 'category_quota', label: 'Category / Quota', labelHi: 'श्रेणी / कोटा', target: 'application', section: 'candidate', type: 'select', enabled: true, required: false, options: ['General', 'OBC', 'SC', 'ST', 'EWS', 'RTE'] },
  { key: 'nationality', label: 'Nationality', labelHi: 'राष्ट्रीयता', target: 'application', section: 'candidate', type: 'select', enabled: true, required: false, isCustom: true, options: ['Indian', 'OCI / NRI', 'Other'] },
  { key: 'religion', label: 'Religion', labelHi: 'धर्म', target: 'application', section: 'candidate', type: 'select', enabled: true, required: false, isCustom: true, options: ['Hindu', 'Muslim', 'Christian', 'Sikh', 'Buddhist', 'Jain', 'Other', 'Prefer not to say'] },
  { key: 'mother_tongue', label: 'Mother Tongue', labelHi: 'मातृभाषा', target: 'application', section: 'candidate', type: 'text', enabled: true, required: false, isCustom: true, placeholder: 'Hindi / English / Other' },
  { key: 'birth_place', label: 'Place of Birth', labelHi: 'जन्म स्थान', target: 'application', section: 'candidate', type: 'text', enabled: true, required: false, isCustom: true, placeholder: 'City / District' },
  { key: 'aadhaar_number', label: 'Student Aadhaar / UID', labelHi: 'छात्र आधार / UID', target: 'application', section: 'candidate', type: 'text', enabled: true, required: false, isCustom: true, placeholder: '12-digit Aadhaar (optional)' },
  { key: 'apaar_pen_id', label: 'APAAR / PEN ID', labelHi: 'APAAR / PEN आईडी', target: 'application', section: 'candidate', type: 'text', enabled: true, required: false, isCustom: true, placeholder: 'UDISE+ PEN or APAAR ID' },
  { key: 'student_type', label: 'Student Type', labelHi: 'छात्र प्रकार', target: 'application', section: 'candidate', type: 'select', enabled: true, required: false, isCustom: true, options: ['Day Scholar', 'Transport Opted', 'Hosteller'] },
  { key: 'medical_notes', label: 'Medical / Allergy Notes', labelHi: 'चिकित्सा / एलर्जी टिप्पणी', target: 'application', section: 'candidate', type: 'textarea', enabled: true, required: false, isCustom: true, placeholder: 'Allergies, chronic conditions, or special needs (if any)' },

  // ── APPLICATION: Guardian & Family Details ──────────────────────────────────
  { key: 'primary_guardian_relation', label: 'Guardian Relationship', labelHi: 'संबंध', target: 'application', section: 'guardian', type: 'select', enabled: true, required: false, options: ['father', 'mother', 'guardian'] },
  { key: 'guardian_email', label: 'Guardian Email', labelHi: 'अभिभावक ईमेल', target: 'application', section: 'guardian', type: 'email', enabled: true, required: false, placeholder: 'parent@example.com' },
  { key: 'guardian_occupation', label: 'Guardian Occupation', labelHi: 'अभिभावक व्यवसाय', target: 'application', section: 'guardian', type: 'text', enabled: true, required: false, placeholder: 'Service / Business / Self-Employed' },
  { key: 'mother_name', label: "Mother's Full Name", labelHi: 'माता का पूरा नाम', target: 'application', section: 'guardian', type: 'text', enabled: true, required: false, isCustom: true, placeholder: "Mother's legal name" },
  { key: 'mother_phone', label: "Mother's Phone", labelHi: 'माता का फ़ोन', target: 'application', section: 'guardian', type: 'tel', enabled: true, required: false, isCustom: true, placeholder: '+91 98100 00001' },
  { key: 'mother_occupation', label: "Mother's Occupation", labelHi: 'माता का व्यवसाय', target: 'application', section: 'guardian', type: 'text', enabled: true, required: false, isCustom: true, placeholder: 'Homemaker / Service / Business' },
  { key: 'annual_family_income', label: 'Annual Family Income', labelHi: 'वार्षिक पारिवारिक आय', target: 'application', section: 'guardian', type: 'select', enabled: true, required: false, isCustom: true, options: ['Below ₹2.5 Lakh', '₹2.5 – 5 Lakh', '₹5 – 10 Lakh', '₹10 – 25 Lakh', 'Above ₹25 Lakh', 'Prefer not to say'] },
  { key: 'emergency_contact_name', label: 'Emergency Contact Name', labelHi: 'आपातकालीन संपर्क नाम', target: 'application', section: 'guardian', type: 'text', enabled: true, required: false, isCustom: true, placeholder: 'Alternate contact person' },
  { key: 'emergency_contact_phone', label: 'Emergency Contact Phone', labelHi: 'आपातकालीन संपर्क फ़ोन', target: 'application', section: 'guardian', type: 'tel', enabled: true, required: false, isCustom: true, placeholder: '+91 98100 00002' },
  { key: 'sibling_in_school', label: 'Sibling in This School', labelHi: 'विद्यालय में भाई/बहन', target: 'application', section: 'guardian', type: 'text', enabled: true, required: false, isCustom: true, placeholder: 'Sibling name & class (if any)' },

  // ── APPLICATION: Academic & Address Details ─────────────────────────────────
  { key: 'previous_school_name', label: 'Previous School', labelHi: 'पिछला विद्यालय', target: 'application', section: 'academic', type: 'text', enabled: true, required: false, placeholder: 'Previous school name' },
  { key: 'previous_board', label: 'Previous Board', labelHi: 'पिछला बोर्ड', target: 'application', section: 'academic', type: 'select', enabled: true, required: false, isCustom: true, options: ['Fresh / Not Applicable', 'CBSE', 'ICSE', 'State Board', 'IB', 'IGCSE', 'NIOS'] },
  { key: 'previous_class_passed', label: 'Last Class Passed', labelHi: 'पिछली उत्तीर्ण कक्षा', target: 'application', section: 'academic', type: 'text', enabled: true, required: false, isCustom: true, placeholder: 'e.g. Class 5' },
  { key: 'previous_score_pct', label: 'Previous Score (%)', labelHi: 'पिछला प्रतिशत (%)', target: 'application', section: 'academic', type: 'number', enabled: true, required: false, placeholder: '88.5' },
  { key: 'tc_number', label: 'Previous TC Number', labelHi: 'पिछला TC क्रमांक', target: 'application', section: 'academic', type: 'text', enabled: true, required: false, isCustom: true, placeholder: 'Transfer Certificate No. (if any)' },
  { key: 'merit_score', label: 'Entrance / Merit Score', labelHi: 'मेरिट अंक', target: 'application', section: 'academic', type: 'number', enabled: false, required: false, placeholder: '0' },
  { key: 'transport_required', label: 'Transport Mode', labelHi: 'परिवहन व्यवस्था', target: 'application', section: 'address', type: 'select', enabled: true, required: false, isCustom: true, options: ['Own Transport', 'School Bus', 'Walking / Local'] },
  { key: 'city', label: 'City / Town', labelHi: 'शहर / कस्बा', target: 'application', section: 'address', type: 'text', enabled: true, required: false, placeholder: 'New Delhi' },
  { key: 'state', label: 'State / UT', labelHi: 'राज्य / केंद्र शासित प्रदेश', target: 'application', section: 'address', type: 'text', enabled: true, required: false, isCustom: true, placeholder: 'Madhya Pradesh / Delhi' },
  { key: 'pincode', label: 'PIN Code', labelHi: 'पिन कोड', target: 'application', section: 'address', type: 'text', enabled: true, required: false, isCustom: true, placeholder: '6-digit PIN code' },
  { key: 'address', label: 'Residential Address', labelHi: 'आवासीय पता', target: 'application', section: 'address', type: 'textarea', enabled: true, required: false, placeholder: 'House no., street, landmark, locality' },

  // ── ENQUIRY: Core (Locked) ─────────────────────────────────────────────────
  { key: 'enquiry_number', label: 'Enquiry Number', labelHi: 'पूछताछ क्रमांक', target: 'enquiry', section: 'candidate', type: 'text', enabled: true, required: true, locked: true, placeholder: 'ENQ-2026-102' },
  { key: 'candidate_name', label: 'Candidate Name', labelHi: 'आवेदक का नाम', target: 'enquiry', section: 'candidate', type: 'text', enabled: true, required: true, locked: true, placeholder: 'Aarav Gupta' },
  { key: 'applied_grade_label', label: 'Interested Class', labelHi: 'इच्छित कक्षा', target: 'enquiry', section: 'academic', type: 'text', enabled: true, required: true, locked: true, placeholder: 'Class 10' },
  { key: 'guardian_name', label: 'Guardian Name', labelHi: 'अभिभावक का नाम', target: 'enquiry', section: 'guardian', type: 'text', enabled: true, required: true, locked: true, placeholder: 'Rajesh Gupta' },
  { key: 'phone', label: 'Phone Number', labelHi: 'फ़ोन नंबर', target: 'enquiry', section: 'guardian', type: 'tel', enabled: true, required: true, locked: true, placeholder: '+91 98100 00000' },

  // ── ENQUIRY: Configurable Backend Fields ───────────────────────────────────
  { key: 'email', label: 'Parent Email', labelHi: 'अभिभावक ईमेल', target: 'enquiry', section: 'guardian', type: 'email', enabled: true, required: false, placeholder: 'parent@example.com' },
  { key: 'source', label: 'Enquiry Source', labelHi: 'स्रोत', target: 'enquiry', section: 'academic', type: 'select', enabled: true, required: false, options: ['Walk-In', 'Phone Call', 'Website', 'Referral', 'Social Media', 'Event'] },
  { key: 'next_follow_up_date', label: 'Next Follow-Up Date', labelHi: 'अगली फ़ॉलो-अप तिथि', target: 'enquiry', section: 'academic', type: 'date', enabled: true, required: false },
  { key: 'follow_up_notes', label: 'Follow-Up Notes', labelHi: 'नोट्स / टिप्पणी', target: 'enquiry', section: 'academic', type: 'textarea', enabled: true, required: false, placeholder: 'Notes from parent discussion' },
];

const EVENT_NAME = 'vidyafloww:admissions-form-config-changed';
const DOC_EVENT_NAME = 'vidyafloww:admissions-doc-config-changed';

function storageKey(schoolId: string): string {
  return `vidyafloww:admissions-form-config:${schoolId || 'default'}`;
}

function docsStorageKey(schoolId: string): string {
  return `vidyafloww:admissions-docs-config:${schoolId || 'default'}`;
}

interface FormConfigApiResponse {
  fields?: AdmissionFieldConfig[];
  documents?: AdmissionDocumentConfig[];
  design?: Partial<AdmissionFormDesign>;
}

const inflightConfigFetches = new Map<string, Promise<FormConfigApiResponse | null>>();

function fetchFormConfigShared(schoolId: string): Promise<FormConfigApiResponse | null> {
  const existing = inflightConfigFetches.get(schoolId);
  if (existing) return existing;
  const req = apiClient
    .get<FormConfigApiResponse>('/admissions/form-config/')
    .then((res) => res.data ?? null)
    .catch(() => null)
    .finally(() => {
      inflightConfigFetches.delete(schoolId);
    });
  inflightConfigFetches.set(schoolId, req);
  return req;
}

export function loadAdmissionsFormConfig(schoolId: string): AdmissionFieldConfig[] {
  if (typeof window === 'undefined') return DEFAULT_ADMISSION_FIELDS;
  try {
    const raw = window.localStorage.getItem(storageKey(schoolId));
    if (!raw) return DEFAULT_ADMISSION_FIELDS;
    return mergeFieldsConfig(JSON.parse(raw) as AdmissionFieldConfig[]);
  } catch {
    return DEFAULT_ADMISSION_FIELDS;
  }
}

export function saveAdmissionsFormConfig(schoolId: string, config: AdmissionFieldConfig[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(schoolId), JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { schoolId } }));
}

export function loadAdmissionsDocumentsConfig(schoolId: string): AdmissionDocumentConfig[] {
  if (typeof window === 'undefined') return DEFAULT_ADMISSION_DOCUMENTS;
  try {
    const raw = window.localStorage.getItem(docsStorageKey(schoolId));
    if (!raw) return DEFAULT_ADMISSION_DOCUMENTS;
    return mergeDocumentsConfig(JSON.parse(raw) as AdmissionDocumentConfig[]);
  } catch {
    return DEFAULT_ADMISSION_DOCUMENTS;
  }
}

export function saveAdmissionsDocumentsConfig(schoolId: string, docs: AdmissionDocumentConfig[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(docsStorageKey(schoolId), JSON.stringify(docs));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(DOC_EVENT_NAME, { detail: { schoolId } }));
}

export function useAdmissionsFormConfig(
  schoolId: string,
  enabled = true,
  onPersistError?: (err: unknown) => void,
): [
  AdmissionFieldConfig[],
  (next: AdmissionFieldConfig[]) => Promise<boolean>,
  () => Promise<boolean>,
] {
  const [config, setConfig] = useState<AdmissionFieldConfig[]>(() => loadAdmissionsFormConfig(schoolId));

  useEffect(() => {
    setConfig(loadAdmissionsFormConfig(schoolId));
    let cancelled = false;
    if (enabled && schoolId && schoolId !== 'default') {
      fetchFormConfigShared(schoolId).then((data) => {
        if (cancelled || !Array.isArray(data?.fields) || data.fields.length === 0) return;
        const merged = mergeFieldsConfig(data.fields);
        setConfig(merged);
        saveAdmissionsFormConfig(schoolId, merged);
      });
    }
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ schoolId: string }>).detail;
      if (!detail || detail.schoolId === schoolId) {
        setConfig(loadAdmissionsFormConfig(schoolId));
      }
    };
    window.addEventListener(EVENT_NAME, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(EVENT_NAME, onChanged);
    };
  }, [schoolId, enabled]);

  return [
    config,
    async (next) => {
      setConfig(next);
      saveAdmissionsFormConfig(schoolId, next);
      if (schoolId && schoolId !== 'default') {
        try {
          await apiClient.put('/admissions/form-config/', { fields: next });
          return true;
        } catch (err) {
          onPersistError?.(err);
          return false;
        }
      }
      return true;
    },
    async () => {
      setConfig(DEFAULT_ADMISSION_FIELDS);
      saveAdmissionsFormConfig(schoolId, DEFAULT_ADMISSION_FIELDS);
      if (schoolId && schoolId !== 'default') {
        try {
          await apiClient.put('/admissions/form-config/', { fields: DEFAULT_ADMISSION_FIELDS });
          return true;
        } catch (err) {
          onPersistError?.(err);
          return false;
        }
      }
      return true;
    },
  ];
}

export function useAdmissionsDocumentsConfig(
  schoolId: string,
  enabled = true,
  onPersistError?: (err: unknown) => void,
): [
  AdmissionDocumentConfig[],
  (next: AdmissionDocumentConfig[]) => Promise<boolean>,
  () => Promise<boolean>,
] {
  const [docs, setDocs] = useState<AdmissionDocumentConfig[]>(() => loadAdmissionsDocumentsConfig(schoolId));

  useEffect(() => {
    setDocs(loadAdmissionsDocumentsConfig(schoolId));
    let cancelled = false;
    if (enabled && schoolId && schoolId !== 'default') {
      fetchFormConfigShared(schoolId).then((data) => {
        if (cancelled || !Array.isArray(data?.documents) || data.documents.length === 0) return;
        const merged = mergeDocumentsConfig(data.documents);
        setDocs(merged);
        saveAdmissionsDocumentsConfig(schoolId, merged);
      });
    }
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ schoolId: string }>).detail;
      if (!detail || detail.schoolId === schoolId) {
        setDocs(loadAdmissionsDocumentsConfig(schoolId));
      }
    };
    window.addEventListener(DOC_EVENT_NAME, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(DOC_EVENT_NAME, onChanged);
    };
  }, [schoolId, enabled]);

  return [
    docs,
    async (next) => {
      const normalized = next.map(normalizeDocumentConfig);
      setDocs(normalized);
      saveAdmissionsDocumentsConfig(schoolId, normalized);
      if (schoolId && schoolId !== 'default') {
        try {
          await apiClient.put('/admissions/form-config/', { documents: normalized });
          return true;
        } catch (err) {
          onPersistError?.(err);
          return false;
        }
      }
      return true;
    },
    async () => {
      setDocs(DEFAULT_ADMISSION_DOCUMENTS);
      saveAdmissionsDocumentsConfig(schoolId, DEFAULT_ADMISSION_DOCUMENTS);
      if (schoolId && schoolId !== 'default') {
        try {
          await apiClient.put('/admissions/form-config/', { documents: DEFAULT_ADMISSION_DOCUMENTS });
          return true;
        } catch (err) {
          onPersistError?.(err);
          return false;
        }
      }
      return true;
    },
  ];
}

// ── Admission Form Templates, Full-A4 Layout & Print Design ──────────────────

export type AdmissionFormTemplateId = 'classic' | 'modern' | 'cbse' | 'compact';
export type AdmissionFormPageMode = '1' | '2';
export type AdmissionFormFontFamily = 'sans' | 'serif';
export type AdmissionFormMargin = 'narrow' | 'normal' | 'wide';

export interface AdmissionFormTemplateMeta {
  id: AdmissionFormTemplateId;
  name: string;
  nameHi: string;
  tagline: string;
  taglineHi: string;
  recommendedPages: AdmissionFormPageMode;
  fontFamily: AdmissionFormFontFamily;
}

export const ADMISSION_FORM_TEMPLATES: AdmissionFormTemplateMeta[] = [
  {
    id: 'classic',
    name: 'Classic Institutional',
    nameHi: 'क्लासिक विद्यालय',
    tagline: 'Double border, serif letterhead & crisp writing lines',
    taglineHi: 'डबल बॉर्डर, सेरिफ़ शीर्षक और स्पष्ट लेखन रेखाएँ',
    recommendedPages: '2',
    fontFamily: 'serif',
  },
  {
    id: 'modern',
    name: 'Modern Structured',
    nameHi: 'मॉडर्न स्ट्रक्चर्ड',
    tagline: 'Clean accent header with boxed answer cells',
    taglineHi: 'स्वच्छ रंगीन हेडर और बॉक्स वाले उत्तर खंड',
    recommendedPages: '2',
    fontFamily: 'sans',
  },
  {
    id: 'cbse',
    name: 'Board / Official Dossier',
    nameHi: 'बोर्ड / आधिकारिक फ़ॉर्म',
    tagline: 'Formal registration strip & office-use verification block',
    taglineHi: 'पंजीकरण पट्टी और कार्यालय उपयोग सत्यापन बॉक्स',
    recommendedPages: '2',
    fontFamily: 'sans',
  },
  {
    id: 'compact',
    name: 'Compact One-Page',
    nameHi: 'संक्षिप्त एक-पृष्ठ',
    tagline: '3-column tight grid tailored for a single full A4 sheet',
    taglineHi: 'एक पूर्ण A4 पृष्ठ हेतु 3-कॉलम कॉम्पैक्ट लेआउट',
    recommendedPages: '1',
    fontFamily: 'sans',
  },
];

export interface AdmissionFormDesign {
  templateId: AdmissionFormTemplateId;
  pageMode: AdmissionFormPageMode;
  fontFamily: AdmissionFormFontFamily;
  margin: AdmissionFormMargin;
  formTitle: string;
  subtitle: string;
  instructions: string;
  declaration: string;
  showFormNoStrip: boolean;
  showInstructions: boolean;
  showDocumentsChecklist: boolean;
  showDeclaration: boolean;
  showOfficeUseBox: boolean;
}

export const DEFAULT_ADMISSION_FORM_DESIGN: AdmissionFormDesign = {
  templateId: 'classic',
  pageMode: '2',
  fontFamily: 'serif',
  margin: 'normal',
  formTitle: 'Official Student Admission Form',
  subtitle: 'Affiliated Senior Secondary School · Admissions Office',
  instructions:
    '1. Fill all mandatory (*) fields clearly in BLOCK LETTERS using blue or black ink.\n2. Attach self-attested copies of all required documents ticked in the checklist.\n3. Submission of this form does not guarantee admission until verification is completed.',
  declaration:
    'I/We hereby declare that all information furnished in this application form is true, complete, and correct to the best of my/our knowledge. I/We agree to abide by the rules, regulations, and fee schedule of the institution.',
  showFormNoStrip: true,
  showInstructions: true,
  showDocumentsChecklist: true,
  showDeclaration: true,
  showOfficeUseBox: true,
};

const DESIGN_EVENT_NAME = 'vidyafloww:admissions-form-design-changed';

function designStorageKey(schoolId: string): string {
  return `vidyafloww:admissions-form-design:${schoolId || 'default'}`;
}

export function loadAdmissionsFormDesign(schoolId: string): AdmissionFormDesign {
  if (typeof window === 'undefined') return DEFAULT_ADMISSION_FORM_DESIGN;
  try {
    const raw = window.localStorage.getItem(designStorageKey(schoolId));
    if (!raw) return DEFAULT_ADMISSION_FORM_DESIGN;
    const parsed = JSON.parse(raw) as Partial<AdmissionFormDesign>;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_ADMISSION_FORM_DESIGN;
    return {
      ...DEFAULT_ADMISSION_FORM_DESIGN,
      ...parsed,
      templateId:
        parsed.templateId && ['classic', 'modern', 'cbse', 'compact'].includes(parsed.templateId)
          ? parsed.templateId
          : DEFAULT_ADMISSION_FORM_DESIGN.templateId,
      pageMode: parsed.pageMode === '1' || parsed.pageMode === '2' ? parsed.pageMode : '2',
      fontFamily: parsed.fontFamily === 'serif' || parsed.fontFamily === 'sans' ? parsed.fontFamily : 'serif',
      margin:
        parsed.margin === 'narrow' || parsed.margin === 'normal' || parsed.margin === 'wide'
          ? parsed.margin
          : 'normal',
    };
  } catch {
    return DEFAULT_ADMISSION_FORM_DESIGN;
  }
}

export function saveAdmissionsFormDesign(schoolId: string, design: AdmissionFormDesign): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(designStorageKey(schoolId), JSON.stringify(design));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(DESIGN_EVENT_NAME, { detail: { schoolId } }));
}

export function useAdmissionsFormDesign(
  schoolId: string,
  enabled = true,
  onPersistError?: (err: unknown) => void,
): [
  AdmissionFormDesign,
  (next: AdmissionFormDesign) => Promise<boolean>,
  () => Promise<boolean>,
] {
  const [design, setDesign] = useState<AdmissionFormDesign>(() => loadAdmissionsFormDesign(schoolId));

  useEffect(() => {
    setDesign(loadAdmissionsFormDesign(schoolId));
    let cancelled = false;
    if (enabled && schoolId && schoolId !== 'default') {
      fetchFormConfigShared(schoolId).then((data) => {
        if (cancelled || !data?.design || Object.keys(data.design).length === 0) return;
        const merged = { ...DEFAULT_ADMISSION_FORM_DESIGN, ...data.design };
        setDesign(merged);
        saveAdmissionsFormDesign(schoolId, merged);
      });
    }
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ schoolId: string }>).detail;
      if (!detail || detail.schoolId === schoolId) {
        setDesign(loadAdmissionsFormDesign(schoolId));
      }
    };
    window.addEventListener(DESIGN_EVENT_NAME, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(DESIGN_EVENT_NAME, onChanged);
    };
  }, [schoolId, enabled]);

  return [
    design,
    async (next) => {
      setDesign(next);
      saveAdmissionsFormDesign(schoolId, next);
      if (schoolId && schoolId !== 'default') {
        try {
          await apiClient.put('/admissions/form-config/', { design: next });
          return true;
        } catch (err) {
          onPersistError?.(err);
          return false;
        }
      }
      return true;
    },
    async () => {
      setDesign(DEFAULT_ADMISSION_FORM_DESIGN);
      saveAdmissionsFormDesign(schoolId, DEFAULT_ADMISSION_FORM_DESIGN);
      if (schoolId && schoolId !== 'default') {
        try {
          await apiClient.put('/admissions/form-config/', { design: DEFAULT_ADMISSION_FORM_DESIGN });
          return true;
        } catch (err) {
          onPersistError?.(err);
          return false;
        }
      }
      return true;
    },
  ];
}
