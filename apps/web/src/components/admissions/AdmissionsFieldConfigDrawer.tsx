import { useState } from 'react';
import {
  VFBadge,
  VFButton,
  VFCheckbox,
  VFInput,
  VFSelect,
  VFTabs,
  cn,
} from '@vidyafloww/ui';
import { ChevronDown, ChevronUp, ExternalLink, FileText, Lock, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import {
  ADMISSION_CATEGORIES,
  ALL_ADMISSION_CATEGORY_IDS,
  CBSE_ADMISSION_REFERENCE_URL,
  type AdmissionCategoryId,
  type AdmissionDocumentConfig,
  type AdmissionFieldConfig,
  type AdmissionFieldTarget,
  type AdmissionFieldType,
  type DocumentRequirementMode,
  normalizeDocumentConfig,
} from '../../lib/admissionsFormConfig';
import { useTranslation } from '../../hooks/useTranslation';

interface AdmissionsFieldConfigBodyProps {
  config: AdmissionFieldConfig[];
  onSave: (next: AdmissionFieldConfig[]) => void;
  documents: AdmissionDocumentConfig[];
  onSaveDocuments: (next: AdmissionDocumentConfig[]) => void;
  initialTarget?: AdmissionFieldTarget;
}

const SECTION_LABELS: Record<AdmissionFieldConfig['section'], [string, string]> = {
  candidate: ['Candidate Details & Photo', 'आवेदक विवरण एवं फ़ोटो'],
  guardian: ['Guardian Details', 'अभिभावक विवरण'],
  academic: ['Academic & Intake', 'शैक्षणिक विवरण'],
  address: ['Address & Location', 'पता एवं शहर'],
  custom: ['Custom Fields', 'कस्टम फ़ील्ड्स'],
};

/**
 * Pure body component designed to mount directly INSIDE the reused Admissions VFDrawer
 * (zero stacked drawer layers).
 */
export function AdmissionsFieldConfigBody({
  config,
  onSave,
  documents,
  onSaveDocuments,
  initialTarget = 'application',
}: AdmissionsFieldConfigBodyProps) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);

  const [subView, setSubView] = useState<'fields' | 'documents'>('fields');
  const [target, setTarget] = useState<AdmissionFieldTarget>(initialTarget);

  // Custom field builder
  const [newLabel, setNewLabel] = useState('');
  const [newType, setNewType] = useState<AdmissionFieldType>('text');
  const [newOptions, setNewOptions] = useState('');
  const [newRequired, setNewRequired] = useState(false);

  // Custom document builder
  const [newDocLabel, setNewDocLabel] = useState('');
  const [newDocReq, setNewDocReq] = useState<DocumentRequirementMode>('optional');
  const [newDocCategories, setNewDocCategories] = useState<AdmissionCategoryId[]>(ALL_ADMISSION_CATEGORY_IDS);
  const [newDocNote, setNewDocNote] = useState('');
  const [expandedDocKey, setExpandedDocKey] = useState<string | null>(null);

  const targetFields = config.filter((f) => f.target === target);

  const toggleEnabled = (key: string) => {
    onSave(
      config.map((f) => {
        if (f.target !== target || f.key !== key || f.locked) return f;
        const nextEnabled = !f.enabled;
        return { ...f, enabled: nextEnabled, required: nextEnabled ? f.required : false };
      }),
    );
  };

  const toggleRequired = (key: string) => {
    onSave(
      config.map((f) => {
        if (f.target !== target || f.key !== key || f.locked || !f.enabled) return f;
        return { ...f, required: !f.required };
      }),
    );
  };

  const handleAddCustomField = () => {
    const label = newLabel.trim();
    if (!label) return;
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const key = `custom_${slug || Date.now()}`;
    if (config.some((f) => f.target === target && f.key === key)) return;

    const options =
      newType === 'select'
        ? newOptions.split(',').map((s) => s.trim()).filter(Boolean)
        : undefined;

    onSave([
      ...config,
      {
        key,
        label,
        labelHi: label,
        target,
        section: 'custom',
        type: newType,
        enabled: true,
        required: newRequired,
        isCustom: true,
        placeholder: `${tr('Enter', 'दर्ज करें')} ${label}`,
        options: options && options.length > 0 ? options : undefined,
      },
    ]);
    setNewLabel('');
    setNewOptions('');
    setNewRequired(false);
    setNewType('text');
  };

  const deleteCustomField = (key: string) => {
    onSave(config.filter((f) => !(f.target === target && f.key === key && f.isCustom)));
  };

  const toggleDocEnabled = (key: string) => {
    onSaveDocuments(
      documents.map((d) => {
        if (d.key !== key) return d;
        const norm = normalizeDocumentConfig(d);
        const nextEnabled = !norm.enabled;
        return { ...norm, enabled: nextEnabled, required: nextEnabled && norm.requirement === 'required' };
      }),
    );
  };

  const setDocRequirement = (key: string, requirement: DocumentRequirementMode) => {
    onSaveDocuments(
      documents.map((d) => {
        if (d.key !== key) return d;
        const norm = normalizeDocumentConfig(d);
        if (!norm.enabled) return norm;
        return {
          ...norm,
          requirement,
          required: requirement === 'required',
          categories:
            norm.categories && norm.categories.length > 0
              ? norm.categories
              : ALL_ADMISSION_CATEGORY_IDS,
        };
      }),
    );
    if (requirement === 'conditional') {
      setExpandedDocKey(key);
    }
  };

  const toggleDocCategory = (key: string, catId: AdmissionCategoryId) => {
    onSaveDocuments(
      documents.map((d) => {
        if (d.key !== key) return d;
        const norm = normalizeDocumentConfig(d);
        const current = norm.categories && norm.categories.length > 0 ? norm.categories : ALL_ADMISSION_CATEGORY_IDS;
        const has = current.includes(catId);
        const nextCats = has ? current.filter((c) => c !== catId) : [...current, catId];
        if (nextCats.length === 0) return norm;
        return { ...norm, categories: nextCats };
      }),
    );
  };

  const updateDocPatch = (key: string, patch: Partial<AdmissionDocumentConfig>) => {
    onSaveDocuments(
      documents.map((d) => (d.key === key ? normalizeDocumentConfig({ ...d, ...patch }) : d)),
    );
  };

  const handleAddDocument = () => {
    const label = newDocLabel.trim();
    if (!label) return;
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const key = `doc_${slug || Date.now()}`;
    if (documents.some((d) => d.key === key)) return;

    onSaveDocuments([
      ...documents,
      normalizeDocumentConfig({
        key,
        label,
        labelHi: label,
        enabled: true,
        required: newDocReq === 'required',
        requirement: newDocReq,
        categories: newDocReq === 'conditional' && newDocCategories.length > 0 ? newDocCategories : ALL_ADMISSION_CATEGORY_IDS,
        note: newDocNote.trim() || undefined,
        noteHi: newDocNote.trim() || undefined,
        isCustom: true,
      }),
    ]);
    setNewDocLabel('');
    setNewDocReq('optional');
    setNewDocCategories(ALL_ADMISSION_CATEGORY_IDS);
    setNewDocNote('');
  };

  const deleteCustomDoc = (key: string) => {
    onSaveDocuments(documents.filter((d) => !(d.key === key && d.isCustom)));
  };

  const sections: AdmissionFieldConfig['section'][] = [
    'candidate',
    'guardian',
    'academic',
    'address',
    'custom',
  ];

  const enabledFieldsCount = targetFields.filter((f) => f.enabled).length;
  const enabledDocsCount = documents.filter((d) => d.enabled).length;

  return (
    <div className="space-y-4">
      {/* Mode Switcher: Form Fields vs Documents Checklist */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
        <VFTabs
          variant="pills"
          activeTabId={subView}
          onTabChange={(id) => setSubView(id as 'fields' | 'documents')}
          items={[
            {
              id: 'fields',
              label: tr('Form Fields', 'फ़ॉर्म फ़ील्ड'),
              icon: <SlidersHorizontal />,
              badge: enabledFieldsCount,
            },
            {
              id: 'documents',
              label: tr('Documents List', 'दस्तावेज़ सूची'),
              icon: <FileText />,
              badge: enabledDocsCount,
            },
          ]}
        />

        {subView === 'fields' && (
          <VFTabs
            variant="pills"
            activeTabId={target}
            onTabChange={(id) => setTarget(id as AdmissionFieldTarget)}
            items={[
              { id: 'application', label: tr('Application', 'आवेदन') },
              { id: 'enquiry', label: tr('Enquiry', 'पूछताछ') },
            ]}
          />
        )}
      </div>

      {subView === 'fields' ? (
        <>
          {/* Add Custom Field */}
          <div className="rounded-[4px] border border-border bg-white p-3.5 space-y-3">
            <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
              {tr('Add Custom Field', 'नया कस्टम फ़ील्ड जोड़ें')}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <VFInput
                label={tr('Field Label', 'फ़ील्ड का नाम')}
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder={tr('e.g. Transport Required', 'जैसे: परिवहन आवश्यक')}
              />
              <VFSelect
                label={tr('Input Type', 'इनपुट प्रकार')}
                value={newType}
                onChange={(e) => setNewType(String(e.target.value) as AdmissionFieldType)}
                options={[
                  { value: 'text', label: tr('Short Text', 'टेक्स्ट') },
                  { value: 'number', label: tr('Number', 'संख्या') },
                  { value: 'email', label: tr('Email', 'ईमेल') },
                  { value: 'tel', label: tr('Phone', 'फ़ोन') },
                  { value: 'date', label: tr('Date', 'तिथि') },
                  { value: 'select', label: tr('Dropdown Select', 'ड्रॉपडाउन') },
                  { value: 'textarea', label: tr('Long Note', 'लंबा नोट') },
                ]}
              />
            </div>
            {newType === 'select' && (
              <VFInput
                label={tr('Options (comma separated)', 'विकल्प (कॉमा से अलग)')}
                value={newOptions}
                onChange={(e) => setNewOptions(e.target.value)}
                placeholder="Yes, No"
              />
            )}
            <div className="flex items-center justify-between gap-2 pt-1">
              <VFCheckbox
                label={tr('Mark as required', 'अनिवार्य फ़ील्ड बनाएँ')}
                checked={newRequired}
                onChange={() => setNewRequired((p) => !p)}
              />
              <VFButton
                size="sm"
                className="h-8 rounded-[4px] font-bold"
                disabled={!newLabel.trim()}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={handleAddCustomField}
              >
                {tr('Add Field', 'फ़ील्ड जोड़ें')}
              </VFButton>
            </div>
          </div>

          {/* Grouped Field Toggles */}
          <div className="space-y-3">
            {sections.map((sectionKey) => {
              const group = targetFields.filter((f) => f.section === sectionKey);
              if (group.length === 0) return null;
              return (
                <div key={sectionKey} className="rounded-[4px] border border-border bg-white overflow-hidden">
                  <div className="px-3.5 py-2 bg-slate-50 border-b border-border text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {SECTION_LABELS[sectionKey][hi ? 1 : 0]}
                  </div>
                  <div className="divide-y divide-border">
                    {group.map((f) => (
                      <div key={f.key} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <VFCheckbox
                            label={hi ? f.labelHi : f.label}
                            checked={f.enabled}
                            disabled={f.locked}
                            onChange={() => toggleEnabled(f.key)}
                          />
                          {f.type === 'photo' && (
                            <VFBadge variant="secondary" className="rounded-[3px] text-[9px] shrink-0">
                              {tr('Photo', 'फ़ोटो')}
                            </VFBadge>
                          )}
                          {f.locked && (
                            <VFBadge variant="outline" className="rounded-[3px] text-[9px] shrink-0">
                              <Lock className="h-2.5 w-2.5 mr-0.5" />
                              {tr('Core', 'मुख्य')}
                            </VFBadge>
                          )}
                          {f.isCustom && (
                            <VFBadge variant="primary" className="rounded-[3px] text-[9px] shrink-0">
                              {tr('Custom', 'कस्टम')}
                            </VFBadge>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={f.locked || !f.enabled}
                            onClick={() => toggleRequired(f.key)}
                            className={cn(
                              'h-6 px-2 rounded-[3px] border text-[10px] font-bold transition-colors',
                              f.locked || !f.enabled
                                ? 'opacity-50 cursor-not-allowed bg-slate-50 border-slate-200 text-muted-foreground'
                                : f.required
                                  ? 'bg-slate-900 border-slate-900 text-white cursor-pointer'
                                  : 'bg-white border-slate-200 text-muted-foreground hover:text-foreground hover:border-slate-400 cursor-pointer',
                            )}
                          >
                            {f.required ? tr('Required', 'अनिवार्य') : tr('Optional', 'वैकल्पिक')}
                          </button>
                          {f.isCustom && (
                            <button
                              type="button"
                              onClick={() => deleteCustomField(f.key)}
                              aria-label={tr('Remove field', 'फ़ील्ड हटाएँ')}
                              className="h-6 w-6 rounded-[3px] border border-border bg-white text-muted-foreground hover:text-destructive flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <>
          {/* Official CBSE Reference Strip */}
          <div className="rounded-[4px] border border-slate-300 bg-slate-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-bold text-foreground">
                {tr(
                  'CBSE Admission Document Rules (Editable per School)',
                  'CBSE प्रवेश दस्तावेज़ नियम (विद्यालय अनुसार संपादन योग्य)',
                )}
              </p>
              <p className="text-[11px] text-muted-foreground leading-snug">
                {tr(
                  'Configure required, optional, or conditional rules by admission category. Successive admission numbers are allotted upon enrollment.',
                  'प्रवेश श्रेणी के अनुसार अनिवार्य, वैकल्पिक या शर्तीय नियम सेट करें। नामांकन पर क्रमिक प्रवेश क्रमांक स्वतः आवंटित होता है।',
                )}
              </p>
            </div>
            <a
              href={CBSE_ADMISSION_REFERENCE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 px-2.5 rounded-[4px] border border-slate-200 bg-white text-[11px] font-bold text-foreground hover:bg-slate-100 inline-flex items-center gap-1 shrink-0"
            >
              {tr('CBSE Reference', 'CBSE संदर्भ')}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          {/* Add Document Item */}
          <div className="rounded-[4px] border border-border bg-white p-3.5 space-y-3">
            <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
              {tr('Add Custom Document', 'नया दस्तावेज़ जोड़ें')}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <VFInput
                  label={tr('Document Name', 'दस्तावेज़ का नाम')}
                  value={newDocLabel}
                  onChange={(e) => setNewDocLabel(e.target.value)}
                  placeholder={tr('e.g. Migration Certificate', 'जैसे: माइग्रेशन प्रमाण पत्र')}
                />
              </div>
              <VFSelect
                label={tr('Requirement Rule', 'आवश्यकता नियम')}
                value={newDocReq}
                onChange={(e) => setNewDocReq(String(e.target.value) as DocumentRequirementMode)}
                options={[
                  { value: 'required', label: tr('Required (All)', 'अनिवार्य (सभी)') },
                  { value: 'optional', label: tr('Optional', 'वैकल्पिक') },
                  { value: 'conditional', label: tr('Conditional', 'शर्तीय') },
                ]}
              />
            </div>
            {newDocReq === 'conditional' && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {tr('Required For Categories', 'किन श्रेणियों हेतु आवश्यक')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ADMISSION_CATEGORIES.map((cat) => {
                    const active = newDocCategories.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setNewDocCategories((prev) =>
                            prev.includes(cat.id)
                              ? prev.length > 1
                                ? prev.filter((c) => c !== cat.id)
                                : prev
                              : [...prev, cat.id],
                          )
                        }
                        className={cn(
                          'h-6 px-2 rounded-[3px] border text-[10px] font-bold cursor-pointer transition-colors',
                          active
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-muted-foreground hover:text-foreground hover:border-slate-400',
                        )}
                      >
                        {hi ? cat.shortLabelHi : cat.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div className="flex-1 min-w-[200px]">
                <VFInput
                  label={tr('Guideline Note (Optional)', 'दिशानिर्देश नोट (वैकल्पिक)')}
                  value={newDocNote}
                  onChange={(e) => setNewDocNote(e.target.value)}
                  placeholder={tr('e.g. Self-attested photocopy required', 'जैसे: स्व-सत्यापित प्रति आवश्यक')}
                />
              </div>
              <VFButton
                size="sm"
                className="h-8 rounded-[4px] font-bold shrink-0"
                disabled={!newDocLabel.trim()}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={handleAddDocument}
              >
                {tr('Add Document', 'दस्तावेज़ जोड़ें')}
              </VFButton>
            </div>
          </div>

          {/* Documents Checklist Config */}
          <div className="rounded-[4px] border border-border bg-white overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 border-b border-border flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-muted-foreground">
              <span>{tr('Admission Documents Checklist', 'प्रवेश दस्तावेज़ सूची')}</span>
              <span>
                {documents.filter((d) => d.enabled).length}/{documents.length} {tr('enabled', 'सक्रिय')}
              </span>
            </div>
            <div className="divide-y divide-border">
              {documents.map((rawDoc) => {
                const d = normalizeDocumentConfig(rawDoc);
                const isExpanded = expandedDocKey === d.key;
                const reqMode: DocumentRequirementMode = d.requirement ?? (d.required ? 'required' : 'optional');
                const cats = d.categories && d.categories.length > 0 ? d.categories : ALL_ADMISSION_CATEGORY_IDS;
                return (
                  <div key={d.key} className="bg-white">
                    <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <VFCheckbox
                          label={hi ? d.labelHi : d.label}
                          checked={d.enabled}
                          onChange={() => toggleDocEnabled(d.key)}
                        />
                        {d.cbseRule && (
                          <VFBadge variant="outline" className="rounded-[3px] text-[9px] shrink-0">
                            CBSE
                          </VFBadge>
                        )}
                        {d.requiresCountersign && d.enabled && (
                          <VFBadge variant="warning" className="rounded-[3px] text-[9px] shrink-0">
                            {tr('Countersign', 'प्रतिहस्ताक्षर')}
                          </VFBadge>
                        )}
                        {d.isCustom && (
                          <VFBadge variant="primary" className="rounded-[3px] text-[9px] shrink-0">
                            {tr('Custom', 'कस्टम')}
                          </VFBadge>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="inline-flex h-6 rounded-[3px] border border-border overflow-hidden bg-slate-50">
                          {(['required', 'conditional', 'optional'] as DocumentRequirementMode[]).map((modeOpt) => {
                            const selected = d.enabled && reqMode === modeOpt;
                            return (
                              <button
                                key={modeOpt}
                                type="button"
                                disabled={!d.enabled}
                                onClick={() => setDocRequirement(d.key, modeOpt)}
                                className={cn(
                                  'px-2 text-[10px] font-bold border-r last:border-r-0 border-slate-200 transition-colors',
                                  !d.enabled
                                    ? 'opacity-45 cursor-not-allowed text-muted-foreground'
                                    : selected
                                      ? modeOpt === 'required'
                                        ? 'bg-slate-900 text-white cursor-pointer'
                                        : modeOpt === 'conditional'
                                          ? 'bg-slate-200 text-slate-900 cursor-pointer'
                                          : 'bg-white text-foreground cursor-pointer'
                                      : 'bg-slate-50 text-muted-foreground hover:text-foreground cursor-pointer',
                                )}
                              >
                                {modeOpt === 'required'
                                  ? tr('Req', 'अनिवार्य')
                                  : modeOpt === 'conditional'
                                    ? tr('Cond', 'शर्तीय')
                                    : tr('Opt', 'वैकल्पिक')}
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => setExpandedDocKey((prev) => (prev === d.key ? null : d.key))}
                          className={cn(
                            'h-6 px-2 rounded-[3px] border text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors',
                            isExpanded
                              ? 'border-slate-900 bg-slate-100 text-slate-900'
                              : 'border-slate-200 bg-white text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {tr('Rules', 'नियम')}
                          {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                        </button>
                        {d.isCustom && (
                          <button
                            type="button"
                            onClick={() => deleteCustomDoc(d.key)}
                            aria-label={tr('Remove document', 'दस्तावेज़ हटाएँ')}
                            className="h-6 w-6 rounded-[3px] border border-border bg-white text-muted-foreground hover:text-destructive flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-3.5 py-2.5 bg-slate-50/80 border-t border-border/70 space-y-2.5 text-xs">
                        <div className="space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            {tr('Applies to Admission Categories', 'लागू प्रवेश श्रेणियाँ')}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {ADMISSION_CATEGORIES.map((cat) => {
                              const active = cats.includes(cat.id);
                              return (
                                <button
                                  key={cat.id}
                                  type="button"
                                  onClick={() => toggleDocCategory(d.key, cat.id)}
                                  className={cn(
                                    'h-6 px-2 rounded-[3px] border text-[10px] font-bold cursor-pointer transition-colors',
                                    active
                                      ? 'bg-slate-900 border-slate-900 text-white'
                                      : 'bg-white border-slate-200 text-muted-foreground hover:text-foreground hover:border-slate-400',
                                  )}
                                >
                                  {hi ? cat.labelHi : cat.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <VFInput
                            label={tr('Guideline Note', 'दिशानिर्देश नोट')}
                            value={d.note || ''}
                            onChange={(e) => updateDocPatch(d.key, { note: e.target.value })}
                            placeholder={tr('Instructions shown on application checklist', 'आवेदन सूची पर दिखने वाला निर्देश')}
                          />
                          <div className="space-y-1.5">
                            <VFCheckbox
                              label={tr('Countersignature flag (Non-CBSE / Authority)', 'प्रतिहस्ताक्षर नोट (गैर-CBSE / अधिकारी)')}
                              checked={Boolean(d.requiresCountersign)}
                              onChange={() =>
                                updateDocPatch(d.key, { requiresCountersign: !d.requiresCountersign })
                              }
                            />
                            {d.requiresCountersign && (
                              <VFInput
                                value={d.countersignNote || ''}
                                onChange={(e) => updateDocPatch(d.key, { countersignNote: e.target.value })}
                                placeholder={tr('Countersignature rule note...', 'प्रतिहस्ताक्षर नियम नोट...')}
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
