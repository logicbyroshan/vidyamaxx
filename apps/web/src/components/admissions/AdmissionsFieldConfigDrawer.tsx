import { useState } from 'react';
import {
  VFBadge,
  VFButton,
  VFCheckbox,
  VFInput,
  VFSelect,
  cn,
} from '@vidyafloww/ui';
import { FileText, Lock, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import {
  type AdmissionDocumentConfig,
  type AdmissionFieldConfig,
  type AdmissionFieldTarget,
  type AdmissionFieldType,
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
  const [newDocRequired, setNewDocRequired] = useState(false);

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
        const nextEnabled = !d.enabled;
        return { ...d, enabled: nextEnabled, required: nextEnabled ? d.required : false };
      }),
    );
  };

  const toggleDocRequired = (key: string) => {
    onSaveDocuments(
      documents.map((d) => {
        if (d.key !== key || !d.enabled) return d;
        return { ...d, required: !d.required };
      }),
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
      { key, label, labelHi: label, enabled: true, required: newDocRequired, isCustom: true },
    ]);
    setNewDocLabel('');
    setNewDocRequired(false);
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
        <div className="inline-flex h-8 items-center gap-0.5 rounded-[4px] border border-border bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => setSubView('fields')}
            className={cn(
              'h-7 px-3 rounded-[3px] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer',
              subView === 'fields'
                ? 'bg-white text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{tr('Form Fields', 'फ़ॉर्म फ़ील्ड')}</span>
            <span className="font-mono text-[10px] text-muted-foreground">{enabledFieldsCount}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('documents')}
            className={cn(
              'h-7 px-3 rounded-[3px] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer',
              subView === 'documents'
                ? 'bg-white text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{tr('Documents List', 'दस्तावेज़ सूची')}</span>
            <span className="font-mono text-[10px] text-muted-foreground">{enabledDocsCount}</span>
          </button>
        </div>

        {subView === 'fields' && (
          <div className="inline-flex h-8 items-center gap-0.5 rounded-[4px] border border-border bg-slate-100 p-0.5">
            {(['application', 'enquiry'] as const).map((tKey) => (
              <button
                key={tKey}
                type="button"
                onClick={() => setTarget(tKey)}
                className={cn(
                  'h-7 px-2.5 rounded-[3px] text-[11px] font-bold transition-colors cursor-pointer',
                  target === tKey ? 'bg-white text-foreground shadow-xs' : 'text-muted-foreground',
                )}
              >
                {tKey === 'application' ? tr('Application', 'आवेदन') : tr('Enquiry', 'पूछताछ')}
              </button>
            ))}
          </div>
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
                                ? 'opacity-50 cursor-not-allowed bg-slate-50 border-border text-muted-foreground'
                                : f.required
                                  ? 'bg-orange-50 border-orange-300 text-orange-800 cursor-pointer'
                                  : 'bg-white border-border text-muted-foreground hover:text-foreground cursor-pointer',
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
          {/* Add Document Item */}
          <div className="rounded-[4px] border border-border bg-white p-3.5 space-y-3">
            <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
              {tr('Add Required / Optional Document', 'नया दस्तावेज़ जोड़ें')}
            </p>
            <VFInput
              label={tr('Document Name', 'दस्तावेज़ का नाम')}
              value={newDocLabel}
              onChange={(e) => setNewDocLabel(e.target.value)}
              placeholder={tr('e.g. Migration Certificate', 'जैसे: माइग्रेशन प्रमाण पत्र')}
            />
            <div className="flex items-center justify-between gap-2">
              <VFCheckbox
                label={tr('Mandatory document', 'अनिवार्य दस्तावेज़')}
                checked={newDocRequired}
                onChange={() => setNewDocRequired((p) => !p)}
              />
              <VFButton
                size="sm"
                className="h-8 rounded-[4px] font-bold"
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
            <div className="px-3.5 py-2 bg-slate-50 border-b border-border text-[10px] font-black uppercase tracking-wider text-muted-foreground">
              {tr('Admission Documents Checklist', 'प्रवेश दस्तावेज़ सूची')}
            </div>
            <div className="divide-y divide-border">
              {documents.map((d) => (
                <div key={d.key} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <VFCheckbox
                      label={hi ? d.labelHi : d.label}
                      checked={d.enabled}
                      onChange={() => toggleDocEnabled(d.key)}
                    />
                    {d.isCustom && (
                      <VFBadge variant="primary" className="rounded-[3px] text-[9px] shrink-0">
                        {tr('Custom', 'कस्टम')}
                      </VFBadge>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={!d.enabled}
                      onClick={() => toggleDocRequired(d.key)}
                      className={cn(
                        'h-6 px-2 rounded-[3px] border text-[10px] font-bold transition-colors',
                        !d.enabled
                          ? 'opacity-50 cursor-not-allowed bg-slate-50 border-border text-muted-foreground'
                          : d.required
                            ? 'bg-orange-50 border-orange-300 text-orange-800 cursor-pointer'
                            : 'bg-white border-border text-muted-foreground hover:text-foreground cursor-pointer',
                      )}
                    >
                      {d.required ? tr('Required', 'अनिवार्य') : tr('Optional', 'वैकल्पिक')}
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
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
