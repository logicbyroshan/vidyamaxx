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
  Download,
  FilePlus2,
  ImagePlus,
  Move,
  Printer,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  buildVerificationMatrix,
  type CertificateDesignSchema,
  type CertificateFontFamily,
  type CertificateRenderValues,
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
 * Simple Certificate Form + Gentle Drag-to-Move Preview.
 * Fill school name, title, wording, font, logo & signature -> drag items directly on the preview.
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
  const [customSchoolName, setCustomSchoolName] = React.useState(schoolName);
  const [exporting, setExporting] = React.useState(false);

  React.useEffect(() => {
    setDesign(initialDesign);
    setTitle(initialMeta.title);
    setCode(initialMeta.code);
    setCertType(initialMeta.certificate_type);
    setCustomSchoolName(schoolName);
  }, [activeTemplateId, initialDesign, initialMeta.title, initialMeta.code, initialMeta.certificate_type, schoolName]);

  const previewRef = React.useRef<HTMLDivElement | null>(null);
  const bgInputRef = React.useRef<HTMLInputElement | null>(null);
  const logoInputRef = React.useRef<HTMLInputElement | null>(null);
  const sigInputRef = React.useRef<HTMLInputElement | null>(null);
  const dragRef = React.useRef<{
    id: string;
    startX: number;
    startY: number;
    origXPct: number;
    origYPct: number;
  } | null>(null);

  const getEl = (id: string) => design.elements.find((e) => e.id === id);
  const updateEl = (id: string, patch: { content?: string; visible?: boolean; xPct?: number; yPct?: number }) => {
    setDesign((prev) => ({
      ...prev,
      elements: prev.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
    }));
  };

  const mainFont: CertificateFontFamily = getEl('el-body')?.fontFamily ?? 'georgia';
  const subtitleText = getEl('el-subtitle')?.content ?? 'This is proudly presented to';
  const bodyText = getEl('el-body')?.content ?? '';
  const signText = getEl('el-sign')?.content ?? 'Principal / Authorized Signatory';

  const showLogo = getEl('el-logo')?.visible ?? true;
  const showMeta = (getEl('el-serial')?.visible ?? true) || (getEl('el-date-top')?.visible ?? true);
  const showSign = getEl('el-sign')?.visible ?? true;

  const sampleValues: CertificateRenderValues = React.useMemo(
    () => ({
      school_name: customSchoolName || schoolName,
      certificate_type: certType,
      recipient_name: 'Aarav Sharma',
      recipient_code: 'ADM-2026-101',
      class_or_dept: 'Class 10 - A',
      issue_date: new Date().toISOString().slice(0, 10),
      serial_number: `${certType.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'CERT'}-2026-0001`,
      reason: 'Academic Excellence & Good Conduct',
      verification_hash: 'VF-9A4C2F18B0',
    }),
    [customSchoolName, schoolName, certType],
  );

  const applyFontAll = (fontFamily: CertificateFontFamily) => {
    setDesign((prev) => ({
      ...prev,
      elements: prev.elements.map((el) =>
        el.kind === 'qr' || el.id === 'el-serial' || el.id === 'el-date-top'
          ? el
          : { ...el, fontFamily },
      ),
    }));
  };

  const toggleMeta = () => {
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
          ...(field === 'backgroundImage' ? { borderStyle: 'none' as const, presetId: 'custom_image' as const } : {}),
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const onDragStart = (e: React.PointerEvent, id: string, origXPct: number, origYPct: number) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { id, startX: e.clientX, startY: e.clientY, origXPct, origYPct };
  };

  const onDragMove = (e: React.PointerEvent) => {
    const dr = dragRef.current;
    const rect = previewRef.current?.getBoundingClientRect();
    if (!dr || !rect) return;
    const dxPct = ((e.clientX - dr.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - dr.startY) / rect.height) * 100;
    const xPct = Math.max(0, Math.min(92, Math.round((dr.origXPct + dxPct) * 2) / 2));
    const yPct = Math.max(0, Math.min(92, Math.round((dr.origYPct + dyPct) * 2) / 2));
    updateEl(dr.id, { xPct, yPct });
  };

  const onDragEnd = () => {
    dragRef.current = null;
  };

  const stripQr = (d: CertificateDesignSchema): CertificateDesignSchema => ({
    ...d,
    elements: d.elements.map((el) => (el.kind === 'qr' ? { ...el, visible: false } : el)),
  });

  const handleSave = () => {
    const cleanTitle = title.trim() || `${certType} Certificate`;
    const cleanCode =
      code.trim() ||
      `TMPL-${certType.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8)}-${Date.now().toString().slice(-3)}`;
    // Persist custom school name inside el-school if changed, with QR hidden
    const nextDesign: CertificateDesignSchema = stripQr({
      ...design,
      elements: design.elements.map((el) =>
        el.id === 'el-school'
          ? { ...el, content: customSchoolName.trim() || '{{school_name}}' }
          : el,
      ),
    });
    onSaveTemplate({
      id: activeTemplateId ?? undefined,
      code: cleanCode,
      title: cleanTitle,
      certificate_type: certType,
      template_html: serializeTemplateDesign(nextDesign),
      design_lab_template_id: design.presetId,
    });
  };

  const handleExportPng = async () => {
    setExporting(true);
    try {
      const url = await renderCertificateToPngDataUrl(stripQr(design), sampleValues, 2);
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
      const url = await renderCertificateToPngDataUrl(stripQr(design), sampleValues, 2);
      const isLand = design.orientation === 'landscape';
      printHtmlViaIframe(
        `<style>@page{size:A4 ${isLand ? 'landscape' : 'portrait'};margin:0;}html,body{margin:0;padding:0;background:#fff;}img{width:100vw;height:100vh;object-fit:contain;display:block;}</style><img src="${url}" alt="${escapeHtml(title || certType)}" />`,
        `${title || certType} - ${sampleValues.school_name}`,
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
      {/* Simple Top Bar — every control locked to h-8 */}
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
              { value: '', label: t('New Certificate', 'नया प्रमाणपत्र') },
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
              className="h-8 w-8 p-0 rounded-[4px] text-destructive"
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
            {saving ? t('Saving...', 'सेव हो रहा है...') : t('Save', 'सेव करें')}
          </VFButton>
        </div>
      </div>

      {/* Hidden uploaders */}
      <input ref={bgInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => readImageFile(e, 'backgroundImage')} />
      <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => readImageFile(e, 'logoImage')} />
      <input ref={sigInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => readImageFile(e, 'signatureImage')} />

      {/* Simple Form | Drag-to-Move Live Preview */}
      <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-3 overflow-hidden">
        {/* LEFT: Upload Template + Simple Form Only */}
        <div className="xl:col-span-4 min-h-0 overflow-y-auto no-scrollbar rounded-[4px] border border-border bg-white p-4 space-y-3">
          {/* Primary Action: Upload Own Certificate Template */}
          <div className="p-3 rounded-[4px] border border-dashed border-slate-300 bg-slate-50/70 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
              {t('Certificate Template Image', 'प्रमाणपत्र टेम्पलेट अपलोड करें')}
            </p>
            {design.backgroundImage ? (
              <div className="flex items-center gap-2.5">
                <img
                  src={design.backgroundImage}
                  alt="Uploaded template"
                  className="h-12 w-16 rounded-[3px] border border-border object-cover shrink-0 bg-white"
                />
                <div className="flex items-center gap-1.5 flex-wrap">
                  <VFButton
                    variant="outline"
                    size="sm"
                    className="h-7 rounded-[3px] text-xs"
                    leftIcon={<ImagePlus className="h-3 w-3" />}
                    onClick={() => bgInputRef.current?.click()}
                  >
                    {t('Replace', 'बदलें')}
                  </VFButton>
                  <VFButton
                    variant="outline"
                    size="sm"
                    className="h-7 rounded-[3px] text-xs text-destructive"
                    onClick={() =>
                      setDesign((prev) => ({
                        ...prev,
                        backgroundImage: undefined,
                        borderStyle: 'double',
                        presetId: 'classic_gold',
                      }))
                    }
                  >
                    {t('Remove', 'हटाएँ')}
                  </VFButton>
                </div>
              </div>
            ) : (
              <VFButton
                variant="outline"
                size="sm"
                className="w-full h-8 rounded-[4px] font-semibold"
                leftIcon={<ImagePlus className="h-3.5 w-3.5" />}
                onClick={() => bgInputRef.current?.click()}
              >
                {t('Upload Template (PNG / JPG)', 'टेम्पलेट अपलोड करें (PNG / JPG)')}
              </VFButton>
            )}
          </div>

          <VFInput
            label={t('School Name', 'विद्यालय का नाम')}
            value={customSchoolName}
            onChange={(e) => setCustomSchoolName(e.target.value)}
            placeholder="VidyaFloww Academy"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <VFInput
              label={t('Template Name', 'टेम्पलेट नाम')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Bonafide Form"
            />
            <VFSelect
              label={t('Type', 'प्रकार')}
              value={certType}
              onChange={(e) => setCertType(String(e.target.value))}
              options={certificateTypes.map((ct) => ({ value: ct, label: ct }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <VFSelect
              label={t('Font Style', 'फ़ॉन्ट')}
              value={mainFont}
              onChange={(e) => applyFontAll(String(e.target.value) as CertificateFontFamily)}
              options={[
                { value: 'georgia', label: 'Classic Georgia' },
                { value: 'serif', label: 'Times Serif' },
                { value: 'sans', label: 'Modern Mukta' },
                { value: 'mono', label: 'Monospace' },
              ]}
            />
            <VFSelect
              label={t('Page Orientation', 'पृष्ठ दिशा')}
              value={design.orientation}
              onChange={(e) =>
                setDesign((p) => ({
                  ...p,
                  orientation: String(e.target.value) as 'landscape' | 'portrait',
                }))
              }
              options={[
                { value: 'landscape', label: t('Landscape A4', 'क्षैतिज A4') },
                { value: 'portrait', label: t('Portrait A4', 'लंबवत A4') },
              ]}
            />
          </div>

          <VFInput
            label={t('Heading Line', 'शीर्षक पंक्ति')}
            value={subtitleText}
            onChange={(e) => updateEl('el-subtitle', { content: e.target.value })}
          />

          <div className="space-y-1.5">
            <VFTextarea
              label={t('Certificate Wording', 'प्रमाणपत्र संदेश')}
              value={bodyText}
              onChange={(e) => updateEl('el-body', { content: e.target.value })}
              rows={3}
              className="text-xs"
            />
            <div className="flex flex-wrap gap-1">
              {PLACEHOLDER_TOKENS.slice(0, 5).map((tok) => (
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
            label={t('Signatory Title', 'हस्ताक्षरकर्ता')}
            value={signText}
            onChange={(e) => updateEl('el-sign', { content: e.target.value })}
          />

          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-border">
            <VFCheckbox label={t('Logo', 'लोगो')} checked={showLogo} onChange={() => updateEl('el-logo', { visible: !showLogo })} />
            <VFCheckbox label={t('Serial & Date', 'सीरियल व तिथि')} checked={showMeta} onChange={toggleMeta} />
            <VFCheckbox label={t('Signature', 'हस्ताक्षर')} checked={showSign} onChange={() => updateEl('el-sign', { visible: !showSign })} />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="flex gap-1">
              <VFButton variant="outline" size="sm" className="flex-1 h-8 rounded-[4px] text-xs px-2" leftIcon={<Upload className="h-3 w-3" />} onClick={() => logoInputRef.current?.click()}>
                {design.logoImage ? t('Change Logo', 'लोगो बदलें') : t('Upload Logo', 'लोगो अपलोड')}
              </VFButton>
              {design.logoImage && (
                <VFButton variant="outline" size="sm" className="h-8 w-8 p-0 rounded-[4px] text-destructive" onClick={() => setDesign((p) => ({ ...p, logoImage: undefined }))}>
                  <Trash2 className="h-3 w-3" />
                </VFButton>
              )}
            </div>
            <div className="flex gap-1">
              <VFButton variant="outline" size="sm" className="flex-1 h-8 rounded-[4px] text-xs px-2" leftIcon={<Upload className="h-3 w-3" />} onClick={() => sigInputRef.current?.click()}>
                {design.signatureImage ? t('Change Sign', 'हस्ताक्षर बदलें') : t('Upload Sign', 'हस्ताक्षर अपलोड')}
              </VFButton>
              {design.signatureImage && (
                <VFButton variant="outline" size="sm" className="h-8 w-8 p-0 rounded-[4px] text-destructive" onClick={() => setDesign((p) => ({ ...p, signatureImage: undefined }))}>
                  <Trash2 className="h-3 w-3" />
                </VFButton>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: Live Preview — drag logo, text, QR, or signature directly to move */}
        <div className="xl:col-span-8 min-h-0 flex flex-col rounded-[4px] border border-border bg-slate-100/90 overflow-hidden">
          <div className="px-3 py-2 bg-white border-b border-border flex items-center justify-between text-[11px] shrink-0">
            <span className="flex items-center gap-1.5 font-bold text-slate-700">
              <Move className="h-3.5 w-3.5 text-primary" />
              {t('Drag logo, text, or signature to adjust position', 'लोगो, टेक्स्ट या हस्ताक्षर को खींचकर व्यवस्थित करें')}
            </span>
            <span className="font-mono text-muted-foreground">A4 {isLandscape ? 'Landscape' : 'Portrait'}</span>
          </div>

          <div className="flex-1 min-h-0 overflow-auto no-scrollbar p-5 flex items-center justify-center">
            <div
              ref={previewRef}
              style={{
                backgroundColor: design.backgroundColor,
                aspectRatio: isLandscape ? '1123 / 794' : '794 / 1123',
              }}
              className={cn(
                'relative w-full shadow-md select-none overflow-hidden',
                isLandscape ? 'max-w-[780px]' : 'max-w-[500px]',
              )}
            >
              {design.backgroundImage && (
                <img src={design.backgroundImage} alt="Background" className="absolute inset-0 w-full h-full object-cover pointer-events-none" />
              )}

              {/* Subtle formal border (hidden automatically when a custom template image is uploaded) */}
              {!design.backgroundImage && (
                <div className="absolute inset-[3%] border-4 border-double pointer-events-none" style={{ borderColor: design.primaryColor }} />
              )}

              {design.elements
                .filter((el) => el.visible && el.kind !== 'qr')
                .map((el) => {
                  const text = interpolateCertText(el.content, sampleValues);
                  return (
                    <div
                      key={el.id}
                      onPointerDown={(e) => onDragStart(e, el.id, el.xPct, el.yPct)}
                      onPointerMove={onDragMove}
                      onPointerUp={onDragEnd}
                      style={{
                        left: `${el.xPct}%`,
                        top: `${el.yPct}%`,
                        width: `${el.widthPct}%`,
                        transform: el.kind === 'logo' ? 'translateX(-50%)' : undefined,
                        fontFamily: getFontCss(el.fontFamily),
                        color: el.color,
                        fontWeight: el.fontWeight,
                        fontStyle: el.fontStyle,
                        textAlign: el.align,
                        fontSize: `${Math.max(8, el.fontSize * (isLandscape ? 0.72 : 0.65))}px`,
                      }}
                      className="absolute cursor-move hover:border hover:border-dashed hover:border-slate-400 leading-snug"
                    >
                      {el.kind === 'logo' ? (
                        design.logoImage ? (
                          <img src={design.logoImage} alt="Logo" className="w-full h-10 object-contain mx-auto pointer-events-none" />
                        ) : (
                          <div
                            className="w-full py-1.5 border font-black text-[10px] tracking-widest flex items-center justify-center"
                            style={{ borderColor: design.accentColor, color: design.accentColor }}
                          >
                            {sampleValues.school_name.slice(0, 2).toUpperCase()}
                          </div>
                        )
                      ) : el.kind === 'qr' ? (
                        <div className="inline-flex flex-col items-center">
                          <VerificationCodeSvg code={sampleValues.verification_hash} size={isLandscape ? 58 : 50} />
                          <span className="font-mono text-[8px] font-bold text-slate-700 mt-0.5">
                            {sampleValues.verification_hash}
                          </span>
                        </div>
                      ) : el.kind === 'signature' ? (
                        <div className="flex flex-col items-center">
                          {design.signatureImage ? (
                            <img src={design.signatureImage} alt="Signature" className="h-8 object-contain mb-0.5 pointer-events-none" />
                          ) : (
                            <div className="h-6" />
                          )}
                          <div className="w-full border-t pt-0.5 text-[9px] font-bold" style={{ borderColor: el.color }}>
                            {text}
                          </div>
                        </div>
                      ) : (
                        <span>{text}</span>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
