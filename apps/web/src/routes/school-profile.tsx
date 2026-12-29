import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  VFPageContainer,
  VFPageToolbar,
  VFCard,
  VFButton,
  VFBadge,
  VFInput,
  VFSelect,
} from '@vidyafloww/ui';
import {
  Building2,
  Check,
  CheckCircle2,
  CircleDashed,
  Edit2,
  FileSpreadsheet,
  GitBranch,
  Globe,
  Landmark,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { apiClient, getAuthToken } from '@vidyafloww/api';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';

export const Route = createFileRoute('/school-profile')({
  component: SchoolProfilePage,
});

const BOARD_OPTIONS = [
  { label: 'CBSE (Central Board of Secondary Education)', value: 'CBSE' },
  { label: 'MP Board (MPBSE — Madhya Pradesh)', value: 'MPBSE' },
  { label: 'ICSE / CISCE', value: 'ICSE' },
  { label: 'State Board (Other)', value: 'STATE' },
  { label: 'IB / IGCSE', value: 'IB' },
  { label: 'Other Board', value: 'OTHER' },
];

const MEDIUM_OPTIONS = [
  { label: 'English', value: 'English' },
  { label: 'Hindi', value: 'Hindi' },
  { label: 'Bilingual (English & Hindi)', value: 'Bilingual' },
  { label: 'Urdu', value: 'Urdu' },
  { label: 'Regional', value: 'Regional' },
];

const ACADEMIC_LEVEL_OPTIONS = [
  { label: 'K-12 Senior Secondary', value: 'K-12 Senior Secondary' },
  { label: 'Secondary (Class 1–10)', value: 'Secondary (Class 1–10)' },
  { label: 'Upper Primary (Class 1–8)', value: 'Upper Primary (Class 1–8)' },
  { label: 'Primary (Class 1–5)', value: 'Primary (Class 1–5)' },
  { label: 'Pre-Primary / Play School', value: 'Pre-Primary / Play School' },
];

interface ProfileFormState {
  name: string;
  shortCode: string;
  tagline: string;
  boardAffiliation: string;
  affiliation: string;
  udiseCode: string;
  boardSchoolCode: string;
  mediumOfInstruction: string;
  academicLevel: string;
  establishedYear: string;
  principalName: string;
  city: string;
  state: string;
  pincode: string;
  customLogoUrl: string;
  email: string;
  phone: string;
  website: string;
  address: string;
}

interface BranchSummaryRow {
  id: string;
  code: string;
  name: string;
  city: string;
  board: string;
  principal_name: string;
  is_primary: boolean;
  status: string;
}

function SchoolProfilePage() {
  const { authStatus, schoolProfile, updateSchoolProfile, addNotification } = useGlobalStore();
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [contactSnapshot, setContactSnapshot] = React.useState({
    email: '',
    phone: '',
    website: '',
    address: '',
  });
  const [branches, setBranches] = React.useState<BranchSummaryRow[]>([]);
  const [branchesUnavailable, setBranchesUnavailable] = React.useState(false);

  const buildSnapshot = React.useCallback(
    (): ProfileFormState => ({
      name: schoolProfile.name || '',
      shortCode: schoolProfile.shortCode || '',
      tagline: schoolProfile.tagline || '',
      boardAffiliation: schoolProfile.boardAffiliation || 'CBSE',
      affiliation: schoolProfile.affiliation || '',
      udiseCode: schoolProfile.udiseCode || '',
      boardSchoolCode: schoolProfile.boardSchoolCode || '',
      mediumOfInstruction: schoolProfile.mediumOfInstruction || 'English',
      academicLevel: schoolProfile.academicLevel || 'K-12 Senior Secondary',
      establishedYear: schoolProfile.establishedYear || '',
      principalName: schoolProfile.principalName || '',
      city: schoolProfile.city || '',
      state: schoolProfile.state || '',
      pincode: schoolProfile.pincode || '',
      customLogoUrl: schoolProfile.customLogoUrl || '',
      email: contactSnapshot.email,
      phone: contactSnapshot.phone,
      website: contactSnapshot.website,
      address: contactSnapshot.address,
    }),
    [schoolProfile, contactSnapshot],
  );

  const [isEditing, setIsEditing] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [formData, setFormData] = React.useState<ProfileFormState>(buildSnapshot);

  React.useEffect(() => {
    document.title = (isHindi ? 'स्कूल प्रोफाइल' : 'School Profile') + ' – AdarshFlow';
  }, [isHindi]);

  // Sync live record, contact metadata, and branches from backend on mount
  React.useEffect(() => {
    if (authStatus !== 'authenticated' || !getAuthToken()) return;
    let cancelled = false;

    apiClient
      .get('/schools/current/')
      .then((res) => {
        if (cancelled) return;
        const sc = res.data?.school ?? res.data?.data ?? res.data;
        if (!sc?.name) return;
        updateSchoolProfile({
          id: sc.id,
          name: sc.name,
          shortCode: sc.short_code || '',
          tagline: sc.tagline || '',
          boardAffiliation: sc.board_affiliation || 'CBSE',
          affiliation: sc.affiliation_number ? String(sc.affiliation_number) : '',
          udiseCode: sc.udise_code ? String(sc.udise_code) : '',
          boardSchoolCode: sc.board_school_code ? String(sc.board_school_code) : '',
          mediumOfInstruction: sc.medium_of_instruction ? String(sc.medium_of_instruction) : 'English',
          academicLevel: sc.academic_level || 'K-12 Senior Secondary',
          establishedYear: sc.established_year || '',
          principalName: sc.principal_name || '',
          city: sc.city || '',
          state: sc.state || '',
          pincode: sc.pincode || '',
          customLogoUrl: sc.custom_logo_url || '',
        });
      })
      .catch(() => {});

    apiClient
      .get('/schools/profile/contact/')
      .then((res) => {
        if (cancelled) return;
        const c = res.data?.contact ?? res.data?.data ?? {};
        setContactSnapshot({
          email: c.email || '',
          phone: c.phone || '',
          website: c.website || '',
          address: c.address || '',
        });
      })
      .catch(() => {});

    apiClient
      .get('/schools/branches/')
      .then((res) => {
        if (cancelled) return;
        const rows = Array.isArray(res.data?.results) ? (res.data.results as BranchSummaryRow[]) : [];
        setBranches(rows);
        setBranchesUnavailable(false);
      })
      .catch(() => {
        if (!cancelled) {
          setBranches([]);
          setBranchesUnavailable(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authStatus, updateSchoolProfile]);

  React.useEffect(() => {
    if (!isEditing) setFormData(buildSnapshot());
  }, [buildSnapshot, isEditing]);

  const snapshot = React.useMemo(() => buildSnapshot(), [buildSnapshot]);
  const isDirty = isEditing && JSON.stringify(formData) !== JSON.stringify(snapshot);

  const handleCancel = React.useCallback(() => {
    setFormData(snapshot);
    setIsEditing(false);
  }, [snapshot]);

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty,
    title: isHindi ? 'असहेजे स्कूल प्रोफाइल बदलाव' : 'Unsaved School Profile Changes',
    description: isHindi
      ? 'स्कूल प्रोफाइल में किए गए बदलाव अभी सहेजे नहीं गए हैं।'
      : 'You have unsaved changes to the school profile.',
    onDiscard: handleCancel,
  });

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      addNotification({
        type: 'warning',
        title: isHindi ? 'अमान्य फ़ाइल' : 'Invalid File Type',
        description: isHindi ? 'कृपया PNG, JPG या SVG इमेज चुनें।' : 'Please select an image file (PNG, JPG, WebP, or SVG).',
      });
      e.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      addNotification({
        type: 'warning',
        title: isHindi ? 'फ़ाइल बहुत बड़ी है' : 'File Too Large',
        description: isHindi ? 'स्कूल लोगो 2 MB से छोटा होना चाहिए।' : 'Logo image must be 2 MB or smaller.',
      });
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result) {
        setFormData((prev) => ({ ...prev, customLogoUrl: result }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanedName = formData.name.trim();
    const cleanedUdise = formData.udiseCode.trim();
    const cleanedPin = formData.pincode.trim();
    if (!cleanedName) {
      addNotification({
        type: 'warning',
        title: isHindi ? 'स्कूल का नाम आवश्यक है' : 'School Name Required',
      });
      return;
    }
    if (cleanedUdise && !/^\d{11}$/.test(cleanedUdise)) {
      addNotification({
        type: 'warning',
        title: isHindi ? 'अमान्य UDISE+ कोड' : 'Invalid UDISE+ Code',
        description: isHindi
          ? 'UDISE+ कोड ठीक 11 अंकों का होना चाहिए।'
          : 'UDISE+ code must be exactly 11 digits.',
      });
      return;
    }
    if (cleanedPin && !/^\d{6}$/.test(cleanedPin)) {
      addNotification({
        type: 'warning',
        title: isHindi ? 'अमान्य पिन कोड' : 'Invalid PIN Code',
        description: isHindi
          ? 'पिन कोड ठीक 6 अंकों का होना चाहिए।'
          : 'PIN code must be exactly 6 digits.',
      });
      return;
    }
    setIsSaving(true);
    try {
      const [schoolRes, contactRes] = await Promise.all([
        apiClient.patch('/schools/current/', {
          name: cleanedName,
          short_code: formData.shortCode.trim(),
          tagline: formData.tagline.trim(),
          board_affiliation: formData.boardAffiliation,
          affiliation_number: formData.affiliation.trim() || null,
          udise_code: formData.udiseCode.trim(),
          board_school_code: formData.boardSchoolCode.trim(),
          medium_of_instruction: formData.mediumOfInstruction,
          academic_level: formData.academicLevel,
          established_year: formData.establishedYear.trim(),
          principal_name: formData.principalName.trim(),
          city: formData.city.trim(),
          state: formData.state.trim(),
          pincode: formData.pincode.trim(),
          custom_logo_url: formData.customLogoUrl.trim(),
        }),
        apiClient.patch('/schools/profile/contact/', {
          email: formData.email.trim(),
          phone: formData.phone.trim(),
          website: formData.website.trim(),
          address: formData.address.trim(),
        }),
      ]);

      const sc = schoolRes.data?.school ?? {};
      const c = contactRes.data?.contact ?? {};
      setContactSnapshot({
        email: c.email ?? formData.email.trim(),
        phone: c.phone ?? formData.phone.trim(),
        website: c.website ?? formData.website.trim(),
        address: c.address ?? formData.address.trim(),
      });
      updateSchoolProfile({
        name: sc.name || cleanedName,
        shortCode: sc.short_code ?? formData.shortCode.trim(),
        tagline: sc.tagline ?? formData.tagline.trim(),
        boardAffiliation: sc.board_affiliation ?? formData.boardAffiliation,
        affiliation: sc.affiliation_number ? String(sc.affiliation_number) : '',
        udiseCode: sc.udise_code ? String(sc.udise_code) : '',
        boardSchoolCode: sc.board_school_code ? String(sc.board_school_code) : '',
        mediumOfInstruction: sc.medium_of_instruction || formData.mediumOfInstruction,
        academicLevel: sc.academic_level || formData.academicLevel,
        establishedYear: sc.established_year || formData.establishedYear.trim(),
        principalName: sc.principal_name || formData.principalName.trim(),
        city: sc.city || formData.city.trim(),
        state: sc.state || formData.state.trim(),
        pincode: sc.pincode || formData.pincode.trim(),
        customLogoUrl: sc.custom_logo_url || '',
        logoType: sc.custom_logo_url ? 'custom_image' : 'preset',
      });
      setIsEditing(false);
      addNotification({
        type: 'success',
        title: isHindi ? 'स्कूल प्रोफाइल सहेजा गया' : 'School Profile Saved',
        description: isHindi
          ? 'लोगो, बोर्ड, संपर्क और UDISE+ कोड अपडेट कर दिए गए हैं।'
          : 'Institution profile, contact presence, and statutory codes synced.',
      });
    } catch (err) {
      addNotification({
        type: 'error',
        title: isHindi ? 'सहेजने में त्रुटि' : 'Failed to Save Profile',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const verificationChecks = [
    { key: 'logo', label: isHindi ? 'लोगो' : 'Logo', ok: Boolean(formData.customLogoUrl.trim()) },
    { key: 'board', label: isHindi ? 'बोर्ड' : 'Board', ok: Boolean(formData.boardAffiliation.trim()) },
    { key: 'udise', label: 'UDISE+', ok: /^\d{11}$/.test(formData.udiseCode.trim()) },
    { key: 'principal', label: isHindi ? 'प्रधानाचार्य' : 'Principal', ok: Boolean(formData.principalName.trim()) },
    {
      key: 'address',
      label: isHindi ? 'पता' : 'Address',
      ok: Boolean(formData.city.trim() && formData.state.trim() && /^\d{6}$/.test(formData.pincode.trim())),
    },
    { key: 'branches', label: isHindi ? 'शाखाएँ' : 'Branches', ok: branches.length > 0 },
  ];
  const verifiedCount = verificationChecks.filter((c) => c.ok).length;
  const completenessPct = Math.round((verifiedCount / verificationChecks.length) * 100);

  const isMpBoard = formData.boardAffiliation === 'MPBSE';
  const isCbse = formData.boardAffiliation === 'CBSE';
  const affiliationLabel = isMpBoard
    ? isHindi
      ? 'MPBSE मान्यता संख्या'
      : 'MPBSE Recognition No.'
    : isCbse
      ? isHindi
        ? 'CBSE संबद्धता संख्या'
        : 'CBSE Affiliation No.'
      : isHindi
        ? 'बोर्ड संबद्धता / मान्यता संख्या'
        : 'Affiliation / Recognition No.';
  const schoolCodeLabel = isMpBoard
    ? isHindi
      ? 'MPBSE संस्था क्रमांक / स्कूल कोड'
      : 'MPBSE School Code (Sanstha Kramank)'
    : isCbse
      ? isHindi
        ? 'CBSE स्कूल कोड'
        : 'CBSE School Code'
      : isHindi
        ? 'बोर्ड स्कूल कोड'
        : 'Board School Code';

  return (
    <VFPageContainer className="overflow-hidden gap-2 space-y-0">
      <VFPageToolbar className="shrink-0 flex-wrap gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-8 w-8 rounded-[4px] bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <Building2 className="h-4 w-4 text-primary" />
          </div>
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h1 className="text-sm font-bold text-foreground tracking-tight truncate">
              {isHindi ? 'स्कूल प्रोफाइल' : 'School Profile'}
            </h1>
            <VFBadge size="md" variant="outline" className="rounded-[4px] font-mono">
              {formData.boardAffiliation}
            </VFBadge>
            {formData.udiseCode && (
              <VFBadge size="md" variant="success" className="rounded-[4px] font-mono">
                UDISE: {formData.udiseCode}
              </VFBadge>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto shrink-0">
          <Link to="/reports">
            <VFButton
              variant="outline"
              size="sm"
              className="h-8 px-2.5 text-xs font-semibold rounded-[4px]"
              leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'शासकीय रिपोर्ट्स' : 'Statutory Reports'}
            </VFButton>
          </Link>
          {isEditing ? (
            <>
              <VFButton
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2.5 text-xs font-semibold rounded-[4px]"
                leftIcon={<X className="h-3.5 w-3.5" />}
                onClick={handleCancel}
                disabled={isSaving}
              >
                {isHindi ? 'रद्द करें' : 'Cancel'}
              </VFButton>
              <VFButton
                type="button"
                size="sm"
                className="h-8 px-3 text-xs font-semibold rounded-[4px]"
                leftIcon={<Check className="h-3.5 w-3.5" />}
                isLoading={isSaving}
                onClick={() => void handleSave()}
              >
                {isHindi ? 'परिवर्तन सहेजें' : 'Save Changes'}
              </VFButton>
            </>
          ) : (
            <VFButton
              type="button"
              size="sm"
              className="h-8 px-3 text-xs font-semibold rounded-[4px]"
              leftIcon={<Edit2 className="h-3.5 w-3.5" />}
              onClick={() => setIsEditing(true)}
            >
              {isHindi ? 'प्रोफाइल संपादित करें' : 'Edit Profile'}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>

      <form onSubmit={handleSave} className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2 pb-2">
        {/* Institutional Banner & Verification Strip */}
        <VFCard className="bg-slate-50 border-border/90" bodyClassName="p-2.5 space-y-2.5">
          <div className="bg-white rounded-[4px] border border-border/70 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-14 w-14 rounded-[6px] border border-border bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                {formData.customLogoUrl ? (
                  <img
                    src={formData.customLogoUrl}
                    alt={formData.name || 'School Crest'}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Building2 className="h-7 w-7 text-primary/70" />
                )}
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-black text-foreground tracking-tight truncate">
                    {formData.name || (isHindi ? 'संस्थान का नाम' : 'Institution Name')}
                  </h2>
                  {formData.shortCode && (
                    <VFBadge variant="outline" className="font-mono text-[10px]">
                      {formData.shortCode}
                    </VFBadge>
                  )}
                  <VFBadge variant="default" className="font-mono text-[10px]">
                    {formData.boardAffiliation}
                  </VFBadge>
                  {formData.udiseCode && (
                    <VFBadge variant="success" className="font-mono text-[10px]">
                      UDISE: {formData.udiseCode}
                    </VFBadge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground truncate">
                  {formData.tagline ||
                    (formData.city || formData.state
                      ? `${[formData.city, formData.state].filter(Boolean).join(', ')} • ${formData.academicLevel}`
                      : formData.academicLevel)}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:items-end gap-1 shrink-0">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-muted-foreground">
                  {isHindi ? 'प्रोफाइल पूर्णता' : 'Profile Completeness'}
                </span>
                <span className="font-mono font-bold text-foreground">
                  {verifiedCount}/{verificationChecks.length} ({completenessPct}%)
                </span>
              </div>
              <div className="w-48 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-300"
                  style={{ width: `${completenessPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {verificationChecks.map((chk) => (
              <div
                key={chk.key}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border text-[11px] font-medium ${
                  chk.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-border bg-white text-muted-foreground'
                }`}
              >
                {chk.ok ? (
                  <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                ) : (
                  <CircleDashed className="h-3 w-3 shrink-0" />
                )}
                <span>{chk.label}</span>
              </div>
            ))}
          </div>
        </VFCard>

        {/* Card 1: School Logo & Core Identity */}
        <VFCard
          title={
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              <span className="font-bold text-foreground">
                {isHindi ? 'स्कूल लोगो एवं पहचान' : 'School Logo & Identity'}
              </span>
            </div>
          }
          className="bg-slate-50 border-border/90"
          bodyClassName="p-2 space-y-2"
        >
          <div className="bg-white rounded-[4px] border border-border/70 p-2.5 grid grid-cols-1 lg:grid-cols-[180px_1fr] gap-3 items-start">
            {/* Logo Preview + Upload */}
            <div className="flex flex-col items-center gap-2 p-2 rounded-[4px] border border-dashed border-border bg-slate-50/70">
              <div className="h-20 w-20 rounded-[4px] border border-border bg-white flex items-center justify-center overflow-hidden">
                {formData.customLogoUrl ? (
                  <img
                    src={formData.customLogoUrl}
                    alt={formData.name || 'School Logo'}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Building2 className="h-8 w-8 text-primary/70" />
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />
              {isEditing ? (
                <div className="flex items-center gap-1.5 w-full">
                  <VFButton
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11px] rounded-[4px] flex-1"
                    leftIcon={<Upload className="h-3 w-3" />}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {isHindi ? 'अपलोड' : 'Upload'}
                  </VFButton>
                  {formData.customLogoUrl && (
                    <VFButton
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-[11px] rounded-[4px] text-rose-700"
                      onClick={() => setFormData((prev) => ({ ...prev, customLogoUrl: '' }))}
                    >
                      {isHindi ? 'हटाएँ' : 'Clear'}
                    </VFButton>
                  )}
                </div>
              ) : (
                <span className="text-[10px] font-mono text-muted-foreground">
                  {formData.customLogoUrl ? (isHindi ? 'कस्टम लोगो सक्रिय' : 'Custom Logo Active') : (isHindi ? 'डिफ़ॉल्ट प्रतीक' : 'Default Crest')}
                </span>
              )}
            </div>

            {/* Core Identity Fields */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              <VFInput
                label={isHindi ? 'स्कूल का नाम' : 'School Name'}
                required
                disabled={!isEditing}
                value={formData.name}
                onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
              />
              <VFInput
                label={isHindi ? 'शॉर्ट कोड' : 'Short Code'}
                disabled={!isEditing}
                value={formData.shortCode}
                onChange={(e) => setFormData((prev) => ({ ...prev, shortCode: e.target.value }))}
                placeholder="e.g. VF-BPL"
              />
              <VFInput
                label={isHindi ? 'प्रधानाचार्य का नाम' : 'Principal / Head of School'}
                disabled={!isEditing}
                value={formData.principalName}
                onChange={(e) => setFormData((prev) => ({ ...prev, principalName: e.target.value }))}
              />
              <VFInput
                label={isHindi ? 'टैगलाइन / आदर्श वाक्य' : 'Tagline / Motto'}
                disabled={!isEditing}
                value={formData.tagline}
                onChange={(e) => setFormData((prev) => ({ ...prev, tagline: e.target.value }))}
              />
              <VFSelect
                label={isHindi ? 'शैक्षणिक स्तर' : 'Academic Level'}
                size="sm"
                disabled={!isEditing}
                value={formData.academicLevel}
                onChange={(e) => setFormData((prev) => ({ ...prev, academicLevel: String(e.target.value) }))}
                options={ACADEMIC_LEVEL_OPTIONS}
              />
              <VFInput
                label={isHindi ? 'स्थापना वर्ष' : 'Established Year'}
                disabled={!isEditing}
                value={formData.establishedYear}
                onChange={(e) => setFormData((prev) => ({ ...prev, establishedYear: e.target.value }))}
                placeholder="e.g. 1998"
              />
            </div>
          </div>
        </VFCard>

        {/* Card 2: Board Selection & Statutory Government Codes */}
        <VFCard
          title={
            <div className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-emerald-700" />
              <span className="font-bold text-foreground">
                {isHindi ? 'बोर्ड चयन एवं शासकीय कोड (UDISE+ / CBSE / MPBSE)' : 'Board Affiliation & Government Codes'}
              </span>
            </div>
          }
          className="bg-slate-50 border-border/90"
          bodyClassName="p-2"
        >
          <div className="bg-white rounded-[4px] border border-border/70 p-2.5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            <VFSelect
              label={isHindi ? 'बोर्ड चुनें (CBSE / MP बोर्ड)' : 'Select Board'}
              size="sm"
              disabled={!isEditing}
              value={formData.boardAffiliation}
              onChange={(e) => setFormData((prev) => ({ ...prev, boardAffiliation: String(e.target.value) }))}
              options={BOARD_OPTIONS}
            />
            <VFInput
              label={isHindi ? '11-अंकों का UDISE+ कोड' : 'UDISE+ Code (11 Digits)'}
              disabled={!isEditing}
              value={formData.udiseCode}
              maxLength={11}
              inputMode="numeric"
              error={
                isEditing && formData.udiseCode.trim() && !/^\d{11}$/.test(formData.udiseCode.trim())
                  ? isHindi
                    ? 'ठीक 11 अंक दर्ज करें'
                    : 'Enter exactly 11 digits'
                  : undefined
              }
              onChange={(e) => setFormData((prev) => ({ ...prev, udiseCode: e.target.value.replace(/\D/g, '') }))}
              placeholder="e.g. 23320104501"
              className="font-mono"
            />
            <VFInput
              label={affiliationLabel}
              disabled={!isEditing}
              value={formData.affiliation}
              onChange={(e) => setFormData((prev) => ({ ...prev, affiliation: e.target.value }))}
              placeholder={isMpBoard ? 'e.g. MPBSE/2026/10452' : 'e.g. 1630982'}
              className="font-mono"
            />
            <VFInput
              label={schoolCodeLabel}
              disabled={!isEditing}
              value={formData.boardSchoolCode}
              onChange={(e) => setFormData((prev) => ({ ...prev, boardSchoolCode: e.target.value }))}
              placeholder={isMpBoard ? 'e.g. 641023' : 'e.g. 50412'}
              className="font-mono"
            />
            <VFSelect
              label={isHindi ? 'शिक्षण का माध्यम' : 'Medium of Instruction'}
              size="sm"
              disabled={!isEditing}
              value={formData.mediumOfInstruction}
              onChange={(e) => setFormData((prev) => ({ ...prev, mediumOfInstruction: String(e.target.value) }))}
              options={MEDIUM_OPTIONS}
            />
            <div className="flex items-end">
              <div className="w-full p-2 rounded-[4px] border border-emerald-200 bg-emerald-50 flex items-center gap-2 text-xs text-emerald-900">
                <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
                <span className="font-medium leading-tight">
                  {isHindi
                    ? 'यह कोड स्वतः UDISE+, CBSE और MPBSE रिपोर्ट्स में जुड़ते हैं।'
                    : 'Auto-synced to UDISE+, CBSE, and MPBSE official reports.'}
                </span>
              </div>
            </div>
          </div>
        </VFCard>

        {/* Card 3: Contact, Digital Presence & Campus Address */}
        <VFCard
          title={
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-blue-700" />
              <span className="font-bold text-foreground">
                {isHindi ? 'संपर्क, डिजिटल उपस्थिति एवं पता' : 'Contact, Digital Presence & Address'}
              </span>
            </div>
          }
          className="bg-slate-50 border-border/90"
          bodyClassName="p-2"
        >
          <div className="bg-white rounded-[4px] border border-border/70 p-2.5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
            <VFInput
              label={isHindi ? 'आधिकारिक ईमेल' : 'Official Email'}
              type="email"
              disabled={!isEditing}
              value={formData.email}
              onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
              placeholder="info@school.edu.in"
              leftIcon={<Mail className="h-3.5 w-3.5 text-muted-foreground" />}
            />
            <VFInput
              label={isHindi ? 'फ़ोन / हेल्पलाइन' : 'Phone / Helpline'}
              disabled={!isEditing}
              value={formData.phone}
              onChange={(e) => setFormData((prev) => ({ ...prev, phone: e.target.value }))}
              placeholder="+91 755 240 1122"
              leftIcon={<Phone className="h-3.5 w-3.5 text-muted-foreground" />}
            />
            <VFInput
              label={isHindi ? 'वेबसाइट' : 'Website'}
              disabled={!isEditing}
              value={formData.website}
              onChange={(e) => setFormData((prev) => ({ ...prev, website: e.target.value }))}
              placeholder="https://school.edu.in"
              leftIcon={<Globe className="h-3.5 w-3.5 text-muted-foreground" />}
            />
            <VFInput
              label={isHindi ? 'लोगो URL (वैकल्पिक)' : 'Logo URL (Optional)'}
              disabled={!isEditing}
              value={formData.customLogoUrl.startsWith('data:') ? '' : formData.customLogoUrl}
              onChange={(e) => setFormData((prev) => ({ ...prev, customLogoUrl: e.target.value }))}
              placeholder="https://..."
            />
            <div className="md:col-span-2 lg:col-span-4">
              <VFInput
                label={isHindi ? 'पूर्ण पता (सड़क / क्षेत्र)' : 'Full Street Address'}
                disabled={!isEditing}
                value={formData.address}
                onChange={(e) => setFormData((prev) => ({ ...prev, address: e.target.value }))}
                placeholder="e.g. Plot 14, Arera Colony, Sector E-4"
              />
            </div>
            <VFInput
              label={isHindi ? 'शहर / जिला' : 'City / District'}
              disabled={!isEditing}
              value={formData.city}
              onChange={(e) => setFormData((prev) => ({ ...prev, city: e.target.value }))}
              placeholder="e.g. Bhopal"
            />
            <VFInput
              label={isHindi ? 'राज्य' : 'State / UT'}
              disabled={!isEditing}
              value={formData.state}
              onChange={(e) => setFormData((prev) => ({ ...prev, state: e.target.value }))}
              placeholder="e.g. Madhya Pradesh"
            />
            <VFInput
              label={isHindi ? 'पिन कोड' : 'PIN Code'}
              disabled={!isEditing}
              value={formData.pincode}
              maxLength={6}
              inputMode="numeric"
              error={
                isEditing && formData.pincode.trim() && !/^\d{6}$/.test(formData.pincode.trim())
                  ? isHindi
                    ? 'ठीक 6 अंक दर्ज करें'
                    : 'Enter exactly 6 digits'
                  : undefined
              }
              onChange={(e) => setFormData((prev) => ({ ...prev, pincode: e.target.value.replace(/\D/g, '') }))}
              placeholder="e.g. 462001"
              className="font-mono"
            />
          </div>
        </VFCard>

        {/* Card 4: Campus Branches Summary Table */}
        <VFCard
          title={
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-indigo-700" />
              <span className="font-bold text-foreground">
                {isHindi ? 'कैंपस शाखाएँ' : 'Campus Branches'}
              </span>
              <VFBadge variant="outline" className="font-mono text-[10px]">
                {branches.length}
              </VFBadge>
            </div>
          }
          className="bg-slate-50 border-border/90"
          bodyClassName="p-2"
        >
          <div className="bg-white rounded-[4px] border border-border/70 overflow-x-auto">
            {branchesUnavailable ? (
              <div className="p-4 text-xs text-muted-foreground text-center">
                {isHindi
                  ? 'शाखा सूची वर्तमान भूमिका के लिए उपलब्ध नहीं है।'
                  : 'Branch directory is not available for the current role.'}
              </div>
            ) : branches.length === 0 ? (
              <div className="p-4 text-xs text-muted-foreground text-center">
                {isHindi ? 'कोई कैंपस शाखा पंजीकृत नहीं है।' : 'No campus branches configured yet.'}
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-semibold">{isHindi ? 'कोड' : 'Code'}</th>
                    <th className="px-3 py-2 font-semibold">{isHindi ? 'शाखा का नाम' : 'Branch Name'}</th>
                    <th className="px-3 py-2 font-semibold">{isHindi ? 'शहर' : 'City'}</th>
                    <th className="px-3 py-2 font-semibold">{isHindi ? 'बोर्ड' : 'Board'}</th>
                    <th className="px-3 py-2 font-semibold">{isHindi ? 'प्रधानाचार्य' : 'Principal'}</th>
                    <th className="px-3 py-2 font-semibold text-right">{isHindi ? 'स्थिति' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {branches.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2 font-mono font-semibold text-foreground">{b.code}</td>
                      <td className="px-3 py-2 font-medium text-foreground">
                        <div className="flex items-center gap-1.5">
                          <span>{b.name}</span>
                          {b.is_primary && (
                            <VFBadge variant="default" className="text-[10px]">
                              {isHindi ? 'मुख्य' : 'Primary'}
                            </VFBadge>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">{b.city || '—'}</td>
                      <td className="px-3 py-2 font-mono text-muted-foreground">{b.board || '—'}</td>
                      <td className="px-3 py-2 text-muted-foreground">{b.principal_name || '—'}</td>
                      <td className="px-3 py-2 text-right">
                        <VFBadge variant={b.status === 'ACTIVE' ? 'success' : 'outline'} className="text-[10px]">
                          {b.status}
                        </VFBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </VFCard>
      </form>

      <UnsavedChangesDialog guard={unsavedGuard} />
    </VFPageContainer>
  );
}
