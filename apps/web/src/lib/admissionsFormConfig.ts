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

export interface AdmissionDocumentConfig {
  key: string;
  label: string;
  labelHi: string;
  enabled: boolean;
  required: boolean;
  isCustom?: boolean;
}

export const DEFAULT_ADMISSION_DOCUMENTS: AdmissionDocumentConfig[] = [
  { key: 'birth_cert', label: 'Birth Certificate', labelHi: 'जन्म प्रमाण पत्र', enabled: true, required: true },
  { key: 'photos', label: 'Passport-Size Photographs (2)', labelHi: 'पासपोर्ट फ़ोटो (2)', enabled: true, required: true },
  { key: 'aadhaar', label: 'Student Aadhaar / ID Proof', labelHi: 'छात्र आधार / पहचान पत्र', enabled: true, required: false },
  { key: 'tc', label: 'Transfer Certificate (TC)', labelHi: 'स्थानांतरण प्रमाण पत्र (TC)', enabled: true, required: false },
  { key: 'report_card', label: 'Previous Report Card', labelHi: 'पिछली अंकतालिका', enabled: true, required: false },
  { key: 'category_cert', label: 'Category / Caste Certificate', labelHi: 'जाति / श्रेणी प्रमाण पत्र', enabled: false, required: false },
  { key: 'address_proof', label: 'Parent Address Proof', labelHi: 'अभिभावक पता प्रमाण', enabled: true, required: false },
];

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
  { key: 'primary_guardian_relation', label: 'Guardian Relationship', labelHi: 'संबंध', target: 'application', section: 'guardian', type: 'select', enabled: true, required: false, options: ['father', 'mother', 'guardian'] },
  { key: 'guardian_email', label: 'Guardian Email', labelHi: 'अभिभावक ईमेल', target: 'application', section: 'guardian', type: 'email', enabled: true, required: false, placeholder: 'parent@example.com' },
  { key: 'guardian_occupation', label: 'Guardian Occupation', labelHi: 'अभिभावक व्यवसाय', target: 'application', section: 'guardian', type: 'text', enabled: false, required: false, placeholder: 'Engineer / Business' },
  { key: 'previous_school_name', label: 'Previous School', labelHi: 'पिछला विद्यालय', target: 'application', section: 'academic', type: 'text', enabled: true, required: false, placeholder: 'Previous school name' },
  { key: 'previous_score_pct', label: 'Previous Score (%)', labelHi: 'पिछला प्रतिशत (%)', target: 'application', section: 'academic', type: 'number', enabled: false, required: false, placeholder: '88.5' },
  { key: 'merit_score', label: 'Entrance / Merit Score', labelHi: 'मेरिट अंक', target: 'application', section: 'academic', type: 'number', enabled: false, required: false, placeholder: '0' },
  { key: 'city', label: 'City', labelHi: 'शहर', target: 'application', section: 'address', type: 'text', enabled: true, required: false, placeholder: 'New Delhi' },
  { key: 'address', label: 'Residential Address', labelHi: 'आवासीय पता', target: 'application', section: 'address', type: 'textarea', enabled: true, required: false, placeholder: 'House no., street, locality' },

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

export function loadAdmissionsFormConfig(schoolId: string): AdmissionFieldConfig[] {
  if (typeof window === 'undefined') return DEFAULT_ADMISSION_FIELDS;
  try {
    const raw = window.localStorage.getItem(storageKey(schoolId));
    if (!raw) return DEFAULT_ADMISSION_FIELDS;
    const saved = JSON.parse(raw) as AdmissionFieldConfig[];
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
    const customFields = saved.filter((f) => f.isCustom);
    return [...mergedDefaults, ...customFields];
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
    const saved = JSON.parse(raw) as AdmissionDocumentConfig[];
    if (!Array.isArray(saved) || saved.length === 0) return DEFAULT_ADMISSION_DOCUMENTS;
    const savedMap = new Map(saved.map((d) => [d.key, d]));
    const merged = DEFAULT_ADMISSION_DOCUMENTS.map((def) => {
      const override = savedMap.get(def.key);
      if (!override) return def;
      return { ...def, enabled: Boolean(override.enabled), required: Boolean(override.enabled && override.required) };
    });
    const custom = saved.filter((d) => d.isCustom);
    return [...merged, ...custom];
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

export function useAdmissionsFormConfig(schoolId: string, enabled = true): [
  AdmissionFieldConfig[],
  (next: AdmissionFieldConfig[]) => void,
  () => void,
] {
  const [config, setConfig] = useState<AdmissionFieldConfig[]>(() => loadAdmissionsFormConfig(schoolId));

  useEffect(() => {
    setConfig(loadAdmissionsFormConfig(schoolId));
    if (enabled && schoolId && schoolId !== 'default') {
      apiClient
        .get<{ fields?: AdmissionFieldConfig[] }>('/admissions/form-config/')
        .then((res) => {
          if (Array.isArray(res.data?.fields) && res.data.fields.length > 0) {
            setConfig(res.data.fields);
            saveAdmissionsFormConfig(schoolId, res.data.fields);
          }
        })
        .catch(() => {});
    }
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ schoolId: string }>).detail;
      if (!detail || detail.schoolId === schoolId) {
        setConfig(loadAdmissionsFormConfig(schoolId));
      }
    };
    window.addEventListener(EVENT_NAME, onChanged);
    return () => window.removeEventListener(EVENT_NAME, onChanged);
  }, [schoolId, enabled]);

  return [
    config,
    (next) => {
      setConfig(next);
      saveAdmissionsFormConfig(schoolId, next);
      if (schoolId && schoolId !== 'default') {
        apiClient.put('/admissions/form-config/', { fields: next }).catch(() => {});
      }
    },
    () => {
      setConfig(DEFAULT_ADMISSION_FIELDS);
      saveAdmissionsFormConfig(schoolId, DEFAULT_ADMISSION_FIELDS);
      if (schoolId && schoolId !== 'default') {
        apiClient.put('/admissions/form-config/', { fields: DEFAULT_ADMISSION_FIELDS }).catch(() => {});
      }
    },
  ];
}

export function useAdmissionsDocumentsConfig(schoolId: string, enabled = true): [
  AdmissionDocumentConfig[],
  (next: AdmissionDocumentConfig[]) => void,
  () => void,
] {
  const [docs, setDocs] = useState<AdmissionDocumentConfig[]>(() => loadAdmissionsDocumentsConfig(schoolId));

  useEffect(() => {
    setDocs(loadAdmissionsDocumentsConfig(schoolId));
    if (enabled && schoolId && schoolId !== 'default') {
      apiClient
        .get<{ documents?: AdmissionDocumentConfig[] }>('/admissions/form-config/')
        .then((res) => {
          if (Array.isArray(res.data?.documents) && res.data.documents.length > 0) {
            setDocs(res.data.documents);
            saveAdmissionsDocumentsConfig(schoolId, res.data.documents);
          }
        })
        .catch(() => {});
    }
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ schoolId: string }>).detail;
      if (!detail || detail.schoolId === schoolId) {
        setDocs(loadAdmissionsDocumentsConfig(schoolId));
      }
    };
    window.addEventListener(DOC_EVENT_NAME, onChanged);
    return () => window.removeEventListener(DOC_EVENT_NAME, onChanged);
  }, [schoolId, enabled]);

  return [
    docs,
    (next) => {
      setDocs(next);
      saveAdmissionsDocumentsConfig(schoolId, next);
      if (schoolId && schoolId !== 'default') {
        apiClient.put('/admissions/form-config/', { documents: next }).catch(() => {});
      }
    },
    () => {
      setDocs(DEFAULT_ADMISSION_DOCUMENTS);
      saveAdmissionsDocumentsConfig(schoolId, DEFAULT_ADMISSION_DOCUMENTS);
      if (schoolId && schoolId !== 'default') {
        apiClient.put('/admissions/form-config/', { documents: DEFAULT_ADMISSION_DOCUMENTS }).catch(() => {});
      }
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

export function useAdmissionsFormDesign(schoolId: string, enabled = true): [
  AdmissionFormDesign,
  (next: AdmissionFormDesign) => void,
  () => void,
] {
  const [design, setDesign] = useState<AdmissionFormDesign>(() => loadAdmissionsFormDesign(schoolId));

  useEffect(() => {
    setDesign(loadAdmissionsFormDesign(schoolId));
    if (enabled && schoolId && schoolId !== 'default') {
      apiClient
        .get<{ design?: Partial<AdmissionFormDesign> }>('/admissions/form-config/')
        .then((res) => {
          if (res.data?.design && Object.keys(res.data.design).length > 0) {
            const merged = { ...DEFAULT_ADMISSION_FORM_DESIGN, ...res.data.design };
            setDesign(merged);
            saveAdmissionsFormDesign(schoolId, merged);
          }
        })
        .catch(() => {});
    }
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ schoolId: string }>).detail;
      if (!detail || detail.schoolId === schoolId) {
        setDesign(loadAdmissionsFormDesign(schoolId));
      }
    };
    window.addEventListener(DESIGN_EVENT_NAME, onChanged);
    return () => window.removeEventListener(DESIGN_EVENT_NAME, onChanged);
  }, [schoolId, enabled]);

  return [
    design,
    (next) => {
      setDesign(next);
      saveAdmissionsFormDesign(schoolId, next);
      if (schoolId && schoolId !== 'default') {
        apiClient.put('/admissions/form-config/', { design: next }).catch(() => {});
      }
    },
    () => {
      setDesign(DEFAULT_ADMISSION_FORM_DESIGN);
      saveAdmissionsFormDesign(schoolId, DEFAULT_ADMISSION_FORM_DESIGN);
      if (schoolId && schoolId !== 'default') {
        apiClient.put('/admissions/form-config/', { design: DEFAULT_ADMISSION_FORM_DESIGN }).catch(() => {});
      }
    },
  ];
}
