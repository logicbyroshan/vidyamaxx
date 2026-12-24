import * as React from 'react';
import {
  VFButton,
  VFCheckbox,
  VFInput,
  VFSelect,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import {
  Check,
  Download,
  FilePlus2,
  ImagePlus,
  Printer,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  buildVerificationMatrix,
  CERTIFICATE_PRESETS,
  type CertificateDesignSchema,
  type CertificatePresetId,
  type CertificateRenderValues,
  createDefaultDesign,
  getFontCss,
  interpolateCertText,
  PLACEHOLDER_TOKENS,
  renderCertificateToPngDataUrl,
  serializeTemplateDesign,
  triggerDataUrlDownload,
} from '../../lib/certificateEngine';
import { useTranslation } from '../../hooks/useTranslation';
import { escapeHtml, printHtmlViaIframe } from '../profile/types';

export interface StudioTemplateRecord {
  id?: string;
  code: string;
  title: string;
  certificate_type: string;
  template_html: string;
  design_lab_template_id: string;
}

interface CertificateDesignerProps {
  schoolName: string;
  certificateTypes: readonly string[];
  templates: StudioTemplateRecord[];
  activeTemplateId: string | null;
  initialDesign: CertificateDesignSchema;
  initialMeta: { code: string; title: string; certificate_type: string };
  saving?: boolean;
  onSelectTemplate: (tmpl: StudioTemplateRecord) => void;
  onNewTemplate: () => void;
  onSaveTemplate: (payload: StudioTemplateRecord) => void;
  onDeleteTemplate?: (id: string) => void;
}

const COLOR_SWATCHES = ['#b45309', '#c2410c', '#1d4ed8', '#0f766e', '#0f172a', '#7c3aed', '#be123c'];

export function VerificationCodeSvg({
  code,
  size = 64,
  className,
}: {
  code: string;
  size?: number;
  className?: string;
}) {
  const matrix = React.useMemo(() => buildVerificationMatrix(code), [code]);
  const n = matrix.length;
  return (
    <svg
      viewBox={`0 0 ${n} ${n}`}
      width={size}
      height={size}
      className={cn('bg-white border border-slate-300 p-0.5', className)}
      aria-label={`Verification code ${code}`}
    >
      {matrix.map((row, y) =>
        row.map((on, x) =>
          on ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#0f172a" /> : null,
        ),
      )}
    </svg>
  );
}

/**
 * Ready-to-use Certificate Template Studio:
 * Pick a polished template -> edit simple wording, logo & signature -> Save / PNG / Print A4.
 * No complicated drag-and-drop canvas or pixel sliders needed.
 */
export function CertificateDesigner({
  schoolName,
  certificateTypes,
  templates,
  activeTemplateId,
  initialDesign,
  initialMeta,
  saving = false,
  onSelectTemplate,
  onNewTemplate,
  onSaveTemplate,
  onDeleteTemplate,
}: CertificateDesignerProps) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);

  const [design, setDesign] = React.useState<CertificateDesignSchema>(initialDesign);
  const [title, setTitle] = React.useState(initialMeta.title);
  const [code, setCode] = React.useState(initialMeta.code);
  const [certType, setCertType] = React.useState(initialMeta.certificate_type);
  const [showPlaceholders, setShowPlaceholders] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);

  React.useEffect(() => {
    setDesign(initialDesign);
    setTitle(initialMeta.title);
    setCode(initialMeta.code);
    setCertType(initialMeta.certificate_type);
  }, [activeTemplateId, initialDesign, initialMeta.title, initialMeta.code, initialMeta.certificate_type]);

  const bgInputRef = React.useRef<HTMLInputElement | null>(null);
  const logoInputRef = React.useRef<HTMLInputElement | null>(null);
  const sigInputRef = React.useRef<HTMLInputElement | null>(null);

  const getEl = (id: string) => design.elements.find((e) => e.id === id);
  const updateEl = (id: string, patch: { content?: string; visible?: boolean }) => {
    setDesign((prev) => ({
      ...prev,
      elements: prev.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
    }));
  };

  const subtitleText = getEl('el-subtitle')?.content ?? 'This is proudly presented to';
  const bodyText = getEl('el-body')?.content ?? '';
  const signText = getEl('el-sign')?.content ?? 'Principal / Authorized Signatory';

  const showLogo = getEl('el-logo')?.visible ?? true;
  const showMeta = (getEl('el-serial')?.visible ?? true) || (getEl('el-date-top')?.visible ?? true);
  const showQr = getEl('el-qr')?.visible ?? true;
  const showSign = getEl('el-sign')?.visible ?? true;

  const sampleValues: CertificateRenderValues = React.useMemo(
    () => ({
      school_name: schoolName,
      certificate_type: certType,
      recipient_name: 'Aarav Sharma',
      recipient_code: 'ADM-2026-101',
      class_or_dept: 'Class 10 - A',
      issue_date: new Date().toISOString().slice(0, 10),
      serial_number: `${certType.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'CERT'}-2026-0001`,
      reason: 'Academic Excellence & Good Conduct',
      verification_hash: 'VF-9A4C2F18B0',
    }),
    [schoolName, certType],
  );

  const applyPreset = (presetId: CertificatePresetId) => {
    const fresh = createDefaultDesign(presetId, design.orientation);
    setDesign((prev) => ({
      ...fresh,
      backgroundImage: presetId === 'custom_image' ? prev.backgroundImage : undefined,
      logoImage: prev.logoImage,
      signatureImage: prev.signatureImage,
      elements: fresh.elements.map((el) => {
        const old = prev.elements.find((o) => o.id === el.id);
        if (!old) return el;
        // Preserve user's edited wording & visibility when switching templates
        if (['el-subtitle', 'el-body', 'el-sign'].includes(el.id)) {
          return { ...el, content: old.content, visible: old.visible };
        }
        return { ...el, visible: old.visible };
      }),
    }));
  };

  const applyAccentColor = (hex: string) => {
    setDesign((prev) => ({
      ...prev,
      accentColor: hex,
      elements: prev.elements.map((el) =>
        el.id === 'el-title' || el.id === 'el-logo' ? { ...el, color: hex } : el,
      ),
    }));
  };

  const toggleMetaVisibility = () => {
    const next = !showMeta;
    setDesign((prev) => ({
      ...prev,
      elements: prev.elements.map((el) =>
        el.id === 'el-serial' || el.id === 'el-date-top' ? { ...el, visible: next } : el,
      ),
    }));
  };

  const readImageFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'backgroundImage' | 'logoImage' | 'signatureImage',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      toast.error(t('Image must be under 3 MB.', 'छवि 3 MB से कम होनी चाहिए।'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDesign((prev) => ({
          ...prev,
          [field]: reader.result,
          ...(field === 'backgroundImage'
            ? { presetId: 'custom_image' as const, borderStyle: 'none' as const }
            : {}),
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    const cleanTitle = title.trim() || `${certType} Certificate`;
    const cleanCode =
      code.trim() ||
      `TMPL-${certType.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8)}-${Date.now().toString().slice(-3)}`;
    onSaveTemplate({
      id: activeTemplateId ?? undefined,
      code: cleanCode,
      title: cleanTitle,
      certificate_type: certType,
      template_html: serializeTemplateDesign(design),
      design_lab_template_id: design.presetId,
    });
  };

  const handleExportPng = async () => {
    setExporting(true);
    try {
      const url = await renderCertificateToPngDataUrl(design, sampleValues, 2);
      triggerDataUrlDownload(url, `${(title || certType).replace(/\s+/g, '_')}.png`);
      toast.success(t('PNG downloaded', 'PNG डाउनलोड हो गई'));
    } catch {
      toast.error(t('Could not export PNG.', 'PNG एक्सपोर्ट नहीं हो सकी।'));
    } finally {
      setExporting(false);
    }
  };

  const handlePrintPdf = async () => {
    setExporting(true);
    try {
      const url = await renderCertificateToPngDataUrl(design, sampleValues, 2);
      const isLand = design.orientation === 'landscape';
      printHtmlViaIframe(
        `<style>@page{size:A4 ${isLand ? 'landscape' : 'portrait'};margin:0;}html,body{margin:0;padding:0;background:#fff;}img{width:100vw;height:100vh;object-fit:contain;display:block;}</style><img src="${url}" alt="${escapeHtml(title || certType)}" />`,
        `${title || certType} - ${schoolName}`,
      );
    } catch {
      toast.error(t('Could not prepare print.', 'प्रिंट तैयार नहीं हो सका।'));
    } finally {
      setExporting(false);
    }
  };

  const isLandscape = design.orientation === 'landscape';

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Clean Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[4px] border border-border bg-white shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <VFSelect
            size="sm"
            value={activeTemplateId || ''}
            onChange={(e) => {
              const found = templates.find((x) => x.id === String(e.target.value));
              if (found) onSelectTemplate(found);
            }}
            className="w-[220px] h-8 text-xs"
            wrapperClassName="w-[220px]"
            options={[
              { value: '', label: t('New Unsaved Template', 'नया असहेजा टेम्पलेट') },
              ...templates.map((tmpl) => ({
                value: tmpl.id || '',
                label: `${tmpl.title} (${tmpl.certificate_type})`,
              })),
            ]}
          />
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<FilePlus2 className="h-3.5 w-3.5" />}
            onClick={onNewTemplate}
          >
            {t('New', 'नया')}
          </VFButton>
          {activeTemplateId && onDeleteTemplate && (
            <VFButton
              variant="outline"
              size="sm"
              className="h-8 px-2 rounded-[4px] text-destructive"
              onClick={() => onDeleteTemplate(activeTemplateId)}
              aria-label={t('Delete template', 'टेम्पलेट हटाएँ')}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </VFButton>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            disabled={exporting}
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={() => void handleExportPng()}
          >
            PNG
          </VFButton>
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            disabled={exporting}
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            onClick={() => void handlePrintPdf()}
          >
            {t('Print A4', 'A4 प्रिंट')}
          </VFButton>
          <VFButton
            size="sm"
            className="h-8 rounded-[4px] font-bold"
            disabled={saving}
            leftIcon={<Save className="h-3.5 w-3.5" />}
            onClick={handleSave}
          >
            {saving ? t('Saving...', 'सेव हो रहा है...') : t('Save Template', 'टेम्पलेट सेव करें')}
          </VFButton>
        </div>
      </div>

      {/* Hidden upload inputs */}
      <input ref={bgInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => readImageFile(e, 'backgroundImage')} />
      <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => readImageFile(e, 'logoImage')} />
      <input ref={sigInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => readImageFile(e, 'signatureImage')} />

      {/* Simple Split Workspace: Ready Template Form | Live A4 Preview */}
      <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-3 overflow-hidden">
        {/* LEFT: Simple Form */}
        <div className="xl:col-span-5 min-h-0 overflow-y-auto no-scrollbar rounded-[4px] border border-border bg-white p-4 space-y-4">
          {/* 1. Pick Ready Template */}
          <div className="space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
              {t('1. Choose a Template', '1. टेम्पलेट चुनें')}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CERTIFICATE_PRESETS.map((preset) => {
                const active = design.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className={cn(
                      'text-left p-2.5 rounded-[4px] border flex items-center gap-2.5 cursor-pointer transition-colors',
                      active
                        ? 'border-orange-400 bg-orange-50/70'
                        : 'border-border bg-white hover:border-slate-400',
                    )}
                  >
                    <div
                      className="h-9 w-12 rounded-[2px] border border-slate-300 shrink-0"
                      style={{
                        backgroundColor: preset.backgroundColor,
                        borderTop: `4px solid ${preset.accentColor}`,
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-foreground truncate flex items-center justify-between gap-1">
                        <span className="truncate">{hi ? preset.nameHi : preset.name}</span>
                        {active && <Check className="h-3.5 w-3.5 text-orange-700 shrink-0" />}
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate">{preset.tagline}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="inline-flex h-8 rounded-[4px] border border-border bg-slate-100 p-0.5 gap-0.5">
                {(['landscape', 'portrait'] as const).map((o) => (
                  <button
                    key={o}
                    type="button"
                    onClick={() => setDesign((prev) => ({ ...prev, orientation: o }))}
                    className={cn(
                      'h-7 px-3 rounded-[3px] text-xs font-bold cursor-pointer',
                      design.orientation === o
                        ? 'bg-white text-foreground shadow-xs'
                        : 'text-muted-foreground',
                    )}
                  >
                    {o === 'landscape' ? t('Landscape', 'क्षैतिज') : t('Portrait', 'लंबवत')}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => applyAccentColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={cn(
                      'h-5 w-5 rounded-[3px] border cursor-pointer',
                      design.accentColor === hex ? 'border-slate-900 scale-110' : 'border-white',
                    )}
                    aria-label={`Accent ${hex}`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* 2. Edit Certificate Wording */}
          <div className="space-y-3 pt-3 border-t border-border">
            <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
              {t('2. Certificate Content', '2. प्रमाणपत्र विवरण')}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <VFInput
                label={t('Template Name', 'टेम्पलेट का नाम')}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Classic Bonafide Certificate"
              />
              <VFSelect
                label={t('Certificate Type', 'प्रकार')}
                value={certType}
                onChange={(e) => setCertType(String(e.target.value))}
                options={certificateTypes.map((ct) => ({ value: ct, label: ct }))}
              />
            </div>

            <VFInput
              label={t('Heading Line', 'शीर्षक पंक्ति')}
              value={subtitleText}
              onChange={(e) => updateEl('el-subtitle', { content: e.target.value })}
              placeholder="This is proudly presented to"
            />

            <div className="space-y-1.5">
              <VFTextarea
                label={t('Body Wording', 'मुख्य संदेश')}
                value={bodyText}
                onChange={(e) => updateEl('el-body', { content: e.target.value })}
                rows={3}
                className="text-xs"
              />
              <div className="flex flex-wrap gap-1">
                {PLACEHOLDER_TOKENS.slice(0, 6).map((tok) => (
                  <button
                    key={tok.token}
                    type="button"
                    onClick={() => updateEl('el-body', { content: `${bodyText} ${tok.token}`.trim() })}
                    className="px-1.5 py-0.5 rounded-[3px] border border-border bg-slate-50 hover:bg-slate-100 text-[10px] font-mono text-foreground cursor-pointer"
                  >
                    {tok.token}
                  </button>
                ))}
              </div>
            </div>

            <VFInput
              label={t('Signatory Title', 'हस्ताक्षरकर्ता पद')}
              value={signText}
              onChange={(e) => updateEl('el-sign', { content: e.target.value })}
              placeholder="Principal / Authorized Signatory"
            />
          </div>

          {/* 3. Display Options & Uploads */}
          <div className="space-y-3 pt-3 border-t border-border">
            <p className="text-[11px] font-black uppercase tracking-wider text-foreground">
              {t('3. Logo, Signature & Options', '3. लोगो, हस्ताक्षर व विकल्प')}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <VFCheckbox
                label={t('Show School Logo', 'लोगो दिखाएँ')}
                checked={showLogo}
                onChange={() => updateEl('el-logo', { visible: !showLogo })}
              />
              <VFCheckbox
                label={t('Serial & Issue Date', 'सीरियल व तिथि')}
                checked={showMeta}
                onChange={toggleMetaVisibility}
              />
              <VFCheckbox
                label={t('Verification Code', 'सत्यापन कोड')}
                checked={showQr}
                onChange={() => updateEl('el-qr', { visible: !showQr })}
              />
              <VFCheckbox
                label={t('Signature Line', 'हस्ताक्षर रेखा')}
                checked={showSign}
                onChange={() => updateEl('el-sign', { visible: !showSign })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <VFButton
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px] text-xs"
                leftIcon={<Upload className="h-3.5 w-3.5" />}
                onClick={() => logoInputRef.current?.click()}
              >
                {design.logoImage ? t('Change Logo', 'लोगो बदलें') : t('School Logo', 'स्कूल लोगो')}
              </VFButton>
              <VFButton
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px] text-xs"
                leftIcon={<Upload className="h-3.5 w-3.5" />}
                onClick={() => sigInputRef.current?.click()}
              >
                {design.signatureImage ? t('Change Sign', 'हस्ताक्षर बदलें') : t('Signature', 'हस्ताक्षर')}
              </VFButton>
              <VFButton
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px] text-xs"
                leftIcon={<ImagePlus className="h-3.5 w-3.5" />}
                onClick={() => bgInputRef.current?.click()}
              >
                {design.backgroundImage ? t('Change BG', 'BG बदलें') : t('Custom BG', 'कस्टम BG')}
              </VFButton>
            </div>
          </div>
        </div>

        {/* RIGHT: Clean Live Ready-to-Print A4 Certificate Preview */}
        <div className="xl:col-span-7 min-h-0 flex flex-col rounded-[4px] border border-border bg-slate-100/90 overflow-hidden">
          <div className="px-3 py-2 bg-white border-b border-border flex items-center justify-between gap-2 text-[11px] shrink-0">
            <span className="font-bold uppercase tracking-wider text-slate-700">
              {t('Live Certificate Preview', 'लाइव प्रमाणपत्र प्रीव्यू')} · A4 {isLandscape ? t('Landscape', 'क्षैतिज') : t('Portrait', 'लंबवत')}
            </span>
            <button
              type="button"
              onClick={() => setShowPlaceholders((p) => !p)}
              className={cn(
                'h-6 px-2.5 rounded-[3px] border text-[10px] font-bold cursor-pointer',
                showPlaceholders
                  ? 'bg-orange-50 border-orange-300 text-orange-800'
                  : 'bg-white border-border text-muted-foreground',
              )}
            >
              {showPlaceholders ? t('Showing Placeholders', 'प्लेसहोल्डर दिख रहे') : t('Sample Student Preview', 'उदाहरण प्रीव्यू')}
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-auto no-scrollbar p-5 flex items-center justify-center">
            <div
              style={{
                backgroundColor: design.backgroundColor,
                aspectRatio: isLandscape ? '1123 / 794' : '794 / 1123',
              }}
              className={cn(
                'relative w-full shadow-md overflow-hidden select-none',
                isLandscape ? 'max-w-[760px]' : 'max-w-[490px]',
              )}
            >
              {design.backgroundImage && (
                <img
                  src={design.backgroundImage}
                  alt="Background"
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                />
              )}

              {/* Borders matching canvas renderer */}
              {design.borderStyle === 'ornate' && (
                <>
                  <div className="absolute inset-[2.5%] pointer-events-none" style={{ border: `4px solid ${design.accentColor}` }} />
                  <div className="absolute inset-[4%] pointer-events-none" style={{ border: `1.5px solid ${design.primaryColor}` }} />
                </>
              )}
              {design.borderStyle === 'double' && (
                <div className="absolute inset-[3%] pointer-events-none border-4 border-double" style={{ borderColor: design.primaryColor }} />
              )}
              {design.borderStyle === 'solid' && (
                <>
                  <div className="absolute top-0 left-0 right-0 h-[2.2%] pointer-events-none" style={{ backgroundColor: design.primaryColor }} />
                  <div className="absolute top-[2.2%] left-0 right-0 h-[0.7%] pointer-events-none" style={{ backgroundColor: design.accentColor }} />
                  <div className="absolute top-[4.5%] left-[2.2%] right-[2.2%] bottom-[3%] border border-slate-300 pointer-events-none" />
                </>
              )}
              {design.borderStyle === 'minimal' && (
                <div className="absolute inset-[3.5%] pointer-events-none border" style={{ borderColor: design.accentColor }} />
              )}

              {/* Balanced Ready-Made Content */}
              <div className="relative z-10 h-full w-full flex flex-col justify-between p-[8%]">
                {/* Top Meta Row */}
                <div className="flex items-start justify-between gap-2 text-[10px] font-mono font-bold text-slate-600 min-h-[16px]">
                  {showMeta ? (
                    <>
                      <span>Serial: {showPlaceholders ? '{{serial_number}}' : sampleValues.serial_number}</span>
                      <span>Date: {showPlaceholders ? '{{issue_date}}' : sampleValues.issue_date}</span>
                    </>
                  ) : null}
                </div>

                {/* Center Body */}
                <div className="text-center space-y-2 my-auto px-4">
                  {showLogo && (
                    <div className="flex justify-center mb-1">
                      {design.logoImage ? (
                        <img src={design.logoImage} alt="Logo" className="h-10 object-contain" />
                      ) : (
                        <div
                          className="h-9 w-12 border-2 font-black text-xs tracking-widest flex items-center justify-center"
                          style={{ borderColor: design.accentColor, color: design.accentColor }}
                        >
                          {schoolName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                    </div>
                  )}

                  <p
                    style={{
                      fontFamily: getFontCss(design.presetId === 'classic_gold' || design.presetId === 'minimal_ivory' ? 'georgia' : 'sans'),
                      color: design.primaryColor,
                    }}
                    className={cn('font-black uppercase tracking-wide leading-tight', isLandscape ? 'text-xl' : 'text-lg')}
                  >
                    {schoolName}
                  </p>

                  <p
                    style={{ color: design.accentColor }}
                    className="text-xs font-extrabold uppercase tracking-[0.2em]"
                  >
                    {certType} Certificate
                  </p>

                  <p
                    style={{ fontFamily: getFontCss('georgia') }}
                    className="text-xs italic text-slate-600 pt-2"
                  >
                    {subtitleText}
                  </p>

                  <p
                    style={{ fontFamily: getFontCss('georgia'), color: design.primaryColor }}
                    className={cn('font-black leading-tight pt-0.5', isLandscape ? 'text-2xl sm:text-3xl' : 'text-2xl')}
                  >
                    {showPlaceholders ? '{{recipient_name}}' : sampleValues.recipient_name}
                  </p>

                  <p
                    style={{ fontFamily: getFontCss(design.presetId === 'classic_gold' ? 'georgia' : 'sans') }}
                    className="text-[11px] sm:text-xs text-slate-700 leading-relaxed max-w-[85%] mx-auto pt-1"
                  >
                    {showPlaceholders ? bodyText : interpolateCertText(bodyText, sampleValues)}
                  </p>
                </div>

                {/* Bottom Footer */}
                <div className="flex items-end justify-between gap-4 pt-2">
                  <div>
                    {showQr && (
                      <div className="inline-flex flex-col items-center">
                        <VerificationCodeSvg
                          code={showPlaceholders ? 'VF-SAMPLE' : sampleValues.verification_hash}
                          size={isLandscape ? 54 : 48}
                        />
                        <span className="font-mono text-[8px] font-bold text-slate-600 mt-0.5">
                          {showPlaceholders ? '{{hash}}' : sampleValues.verification_hash}
                        </span>
                      </div>
                    )}
                  </div>

                  {showSign && (
                    <div className="text-center min-w-[160px]">
                      {design.signatureImage ? (
                        <img src={design.signatureImage} alt="Signature" className="h-8 object-contain mx-auto mb-0.5" />
                      ) : (
                        <div className="h-6" />
                      )}
                      <div
                        className="border-t pt-1 text-[10px] font-bold"
                        style={{ borderColor: design.primaryColor, color: design.primaryColor }}
                      >
                        {signText}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
