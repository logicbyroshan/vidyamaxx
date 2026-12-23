import { useState } from 'react';
import {
  VFBadge,
  VFButton,
  VFCheckbox,
  VFDrawer,
  VFInput,
  VFSelect,
  cn,
} from '@vidyafloww/ui';
import { Lock, Plus, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react';
import {
  type AdmissionFieldConfig,
  type AdmissionFieldTarget,
  type AdmissionFieldType,
} from '../../lib/admissionsFormConfig';
import { useTranslation } from '../../hooks/useTranslation';

interface AdmissionsFieldConfigDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  config: AdmissionFieldConfig[];
  onSave: (next: AdmissionFieldConfig[]) => void;
  onReset: () => void;
  initialTarget?: AdmissionFieldTarget;
}

const SECTION_LABELS: Record<AdmissionFieldConfig['section'], [string, string]> = {
  candidate: ['Candidate Details', 'आवेदक विवरण'],
  guardian: ['Guardian Details', 'अभिभावक विवरण'],
  academic: ['Academic & Intake', 'शैक्षणिक विवरण'],
  address: ['Address & Location', 'पता एवं शहर'],
  custom: ['Custom Fields', 'कस्टम फ़ील्ड्स'],
};

export function AdmissionsFieldConfigDrawer({
  isOpen,
  onClose,
  config,
  onSave,
  onReset,
  initialTarget = 'application',
}: AdmissionsFieldConfigDrawerProps) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);

  const [target, setTarget] = useState<AdmissionFieldTarget>(initialTarget);
  const [newLabel, setNewLabel] = useState('');
  const [newType, setNewType] = useState<AdmissionFieldType>('text');
  const [newOptions, setNewOptions] = useState('');
  const [newRequired, setNewRequired] = useState(false);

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
    const slug = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const key = `custom_${slug || Date.now()}`;
    if (config.some((f) => f.target === target && f.key === key)) return;

    const options =
      newType === 'select'
        ? newOptions
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;

    const nextField: AdmissionFieldConfig = {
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
    };
    onSave([...config, nextField]);
    setNewLabel('');
    setNewOptions('');
    setNewRequired(false);
    setNewType('text');
  };

  const deleteCustomField = (key: string) => {
    onSave(config.filter((f) => !(f.target === target && f.key === key && f.isCustom)));
  };

  const sections: AdmissionFieldConfig['section'][] = [
    'candidate',
    'guardian',
    'academic',
    'address',
    'custom',
  ];

  const enabledCount = targetFields.filter((f) => f.enabled).length;

  return (
    <VFDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={tr('Configure Admission Form Fields', 'प्रवेश फ़ॉर्म फ़ील्ड्स कॉन्फ़िगर करें')}
      description={tr(
        'Show or hide fields, mark required status, or add custom school-specific fields.',
        'फ़ील्ड दिखाएँ/छिपाएँ, अनिवार्य स्थिति बदलें या नए कस्टम फ़ील्ड जोड़ें।',
      )}
      className="max-w-xl"
      footerActions={
        <div className="flex items-center justify-between w-full gap-2">
          <VFButton
            variant="outline"
            size="sm"
            className="rounded-[4px]"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={onReset}
          >
            {tr('Reset Defaults', 'डिफ़ॉल्ट रीसेट करें')}
          </VFButton>
          <VFButton size="sm" className="rounded-[4px] font-bold" onClick={onClose}>
            {tr('Done', 'पूर्ण')}
          </VFButton>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Form Switcher */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
          <div className="inline-flex h-8 items-center gap-0.5 rounded-[4px] border border-border bg-slate-100 p-0.5">
            {(['application', 'enquiry'] as const).map((tKey) => (
              <button
                key={tKey}
                type="button"
                onClick={() => setTarget(tKey)}
                className={cn(
                  'h-7 px-3 rounded-[3px] text-xs font-bold transition-colors cursor-pointer',
                  target === tKey
                    ? 'bg-white text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {tKey === 'application'
                  ? tr('Application Form', 'आवेदन फ़ॉर्म')
                  : tr('Enquiry Form', 'पूछताछ फ़ॉर्म')}
              </button>
            ))}
          </div>
          <VFBadge variant="outline" className="rounded-[3px] text-[11px] font-mono">
            <SlidersHorizontal className="h-3 w-3 mr-1" />
            {enabledCount} / {targetFields.length} {tr('active', 'सक्रिय')}
          </VFBadge>
        </div>

        {/* Add Custom Field Builder */}
        <div className="rounded-[4px] border border-border bg-slate-50/70 p-3.5 space-y-3">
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
                    <div
                      key={f.key}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <VFCheckbox
                          label={hi ? f.labelHi : f.label}
                          checked={f.enabled}
                          disabled={f.locked}
                          onChange={() => toggleEnabled(f.key)}
                        />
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
                      <div className="flex items-center gap-2 shrink-0">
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
                            aria-label={tr('Remove custom field', 'कस्टम फ़ील्ड हटाएँ')}
                            className="h-6 w-6 rounded-[3px] border border-border bg-white text-muted-foreground hover:text-destructive hover:border-destructive/40 flex items-center justify-center cursor-pointer"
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
      </div>
    </VFDrawer>
  );
}
