import * as React from 'react';
import {
  VFBadge,
  VFButton,
  VFInput,
  VFSelect,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  ImagePlus,
  Italic,
  Layers,
  LayoutTemplate,
  Move,
  Palette,
  Printer,
  QrCode,
  Save,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  buildVerificationMatrix,
  CERTIFICATE_PRESETS,
  type CertificateAlign,
  type CertificateDesignSchema,
  type CertificateElement,
  type CertificateFontFamily,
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

const COLOR_SWATCHES = ['#0f172a', '#1e293b', '#334155', '#b45309', '#c2410c', '#1d4ed8', '#0f766e', '#7c3aed', '#be123c'];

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
  const [selectedId, setSelectedId] = React.useState<string | null>('el-recipient');
  const [panel, setPanel] = React.useState<'templates' | 'layers' | 'style'>('templates');
  const [useSampleData, setUseSampleData] = React.useState(true);
  const [exporting, setExporting] = React.useState(false);

  // Sync when switching saved templates
  React.useEffect(() => {
    setDesign(initialDesign);
    setTitle(initialMeta.title);
    setCode(initialMeta.code);
    setCertType(initialMeta.certificate_type);
  }, [activeTemplateId, initialDesign, initialMeta.title, initialMeta.code, initialMeta.certificate_type]);

  const canvasRef = React.useRef<HTMLDivElement | null>(null);
  const bgInputRef = React.useRef<HTMLInputElement | null>(null);
  const logoInputRef = React.useRef<HTMLInputElement | null>(null);
  const sigInputRef = React.useRef<HTMLInputElement | null>(null);

  const dragStateRef = React.useRef<{
    id: string;
    startX: number;
    startY: number;
    origXPct: number;
    origYPct: number;
  } | null>(null);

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

  const selectedEl = React.useMemo(
    () => design.elements.find((e) => e.id === selectedId) ?? null,
    [design.elements, selectedId],
  );

  const updateEl = (id: string, patch: Partial<CertificateElement>) => {
    setDesign((prev) => ({
      ...prev,
      elements: prev.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
    }));
  };

  const addElement = (kind: CertificateElement['kind']) => {
    const id = `el-${Date.now()}`;
    const base: CertificateElement = {
      id,
      kind,
      label:
        kind === 'qr'
          ? 'Verification Code'
          : kind === 'signature'
            ? 'Signature Block'
            : kind === 'logo'
              ? 'School Logo'
              : kind === 'placeholder'
                ? 'Dynamic Field'
                : 'Text Block',
      content:
        kind === 'qr'
          ? '{{verification_hash}}'
          : kind === 'signature'
            ? 'Authorized Signatory'
            : kind === 'logo'
              ? 'CREST'
              : kind === 'placeholder'
                ? '{{recipient_name}}'
                : 'Custom Certificate Text',
      xPct: kind === 'logo' ? 50 : 25,
      yPct: 50,
      widthPct: kind === 'qr' ? 12 : kind === 'logo' ? 8 : kind === 'signature' ? 28 : 50,
      fontSize: kind === 'placeholder' ? 22 : 16,
      fontFamily: kind === 'qr' ? 'mono' : design.presetId === 'classic_gold' ? 'georgia' : 'sans',
      fontWeight: kind === 'text' ? 'normal' : 'bold',
      fontStyle: 'normal',
      color: design.primaryColor,
      align: 'center',
      visible: true,
    };
    setDesign((prev) => ({ ...prev, elements: [...prev.elements, base] }));
    setSelectedId(id);
    setPanel('style');
  };

  const deleteElement = (id: string) => {
    setDesign((prev) => ({ ...prev, elements: prev.elements.filter((e) => e.id !== id) }));
    if (selectedId === id) setSelectedId(null);
  };

  const applyPreset = (presetId: CertificatePresetId) => {
    const fresh = createDefaultDesign(presetId, design.orientation);
    setDesign((prev) => ({
      ...fresh,
      backgroundImage: presetId === 'custom_image' ? prev.backgroundImage : undefined,
      logoImage: prev.logoImage,
      signatureImage: prev.signatureImage,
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
          ...(field === 'backgroundImage' ? { presetId: 'custom_image' as const, borderStyle: 'none' as const } : {}),
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const onElementPointerDown = (e: React.PointerEvent, el: CertificateElement) => {
    e.stopPropagation();
    setSelectedId(el.id);
    setPanel('style');
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      id: el.id,
      startX: e.clientX,
      startY: e.clientY,
      origXPct: el.xPct,
      origYPct: el.yPct,
    };
  };

  const onElementPointerMove = (e: React.PointerEvent) => {
    const st = dragStateRef.current;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!st || !rect || rect.width <= 0 || rect.height <= 0) return;
    const dxPct = ((e.clientX - st.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - st.startY) / rect.height) * 100;
    let nextX = Math.max(0, Math.min(95, Math.round((st.origXPct + dxPct) * 2) / 2));
    const nextY = Math.max(0, Math.min(95, Math.round((st.origYPct + dyPct) * 2) / 2));

    // Gentle center-snap for horizontal boxes
    const el = design.elements.find((x) => x.id === st.id);
    if (el && el.kind !== 'logo') {
      const center = nextX + el.widthPct / 2;
      if (Math.abs(center - 50) < 1.2) nextX = 50 - el.widthPct / 2;
    } else if (el && el.kind === 'logo' && Math.abs(nextX - 50) < 1.5) {
      nextX = 50;
    }

    updateEl(st.id, { xPct: nextX, yPct: nextY });
  };

  const onElementPointerUp = () => {
    dragStateRef.current = null;
  };

  const handleSave = () => {
    const cleanTitle = title.trim() || `${certType} Certificate`;
    const cleanCode =
      code.trim() || `TMPL-${certType.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8)}-${Date.now().toString().slice(-3)}`;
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
      triggerDataUrlDownload(url, `${(title || certType).replace(/\s+/g, '_')}_preview.png`);
      toast.success(t('High-res PNG downloaded', 'उच्च-गुणवत्ता PNG डाउनलोड हो गई'));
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
      const html = `
        <style>
          @page { size: A4 ${isLand ? 'landscape' : 'portrait'}; margin: 0; }
          html, body { margin: 0; padding: 0; background: #fff; }
          img { width: 100vw; height: 100vh; object-fit: contain; display: block; }
        </style>
        <img src="${url}" alt="${escapeHtml(title || certType)}" />
      `;
      printHtmlViaIframe(html, `${title || certType} - ${schoolName}`);
    } catch {
      toast.error(t('Could not prepare PDF print.', 'PDF प्रिंट तैयार नहीं हो सका।'));
    } finally {
      setExporting(false);
    }
  };

  const isLandscape = design.orientation === 'landscape';

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[4px] border border-border bg-white shrink-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <select
            value={activeTemplateId || ''}
            onChange={(e) => {
              const found = templates.find((x) => x.id === e.target.value);
              if (found) onSelectTemplate(found);
            }}
            aria-label={t('Select saved template', 'सहेजा गया टेम्पलेट चुनें')}
            className="h-8 px-2.5 rounded-[4px] border border-border bg-slate-50 text-xs font-bold text-foreground max-w-[190px]"
          >
            <option value="">{t('Unsaved Draft', 'असहेजा ड्राफ्ट')}</option>
            {templates.map((tmpl) => (
              <option key={tmpl.id} value={tmpl.id}>
                {tmpl.title} ({tmpl.certificate_type})
              </option>
            ))}
          </select>

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('Template name...', 'टेम्पलेट का नाम...')}
            className="h-8 px-2.5 rounded-[4px] border border-border bg-white text-xs font-semibold text-foreground w-44"
          />

          <select
            value={certType}
            onChange={(e) => setCertType(e.target.value)}
            aria-label={t('Certificate type', 'प्रमाणपत्र प्रकार')}
            className="h-8 px-2.5 rounded-[4px] border border-border bg-white text-xs font-semibold text-foreground"
          >
            {certificateTypes.map((ct) => (
              <option key={ct} value={ct}>{ct}</option>
            ))}
          </select>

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

      {/* Hidden image uploaders */}
      <input ref={bgInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => readImageFile(e, 'backgroundImage')} />
      <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => readImageFile(e, 'logoImage')} />
      <input ref={sigInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => readImageFile(e, 'signatureImage')} />

      {/* Split Workspace: Controls | Drag-and-Drop A4 Canvas */}
      <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-3 overflow-hidden">
        {/* LEFT INSPECTOR */}
        <div className="xl:col-span-4 min-h-0 flex flex-col rounded-[4px] border border-border bg-white overflow-hidden">
          <div className="grid grid-cols-3 border-b border-border bg-slate-50 shrink-0">
            {([
              { id: 'templates', label: t('Templates', 'टेम्पलेट'), icon: <LayoutTemplate className="h-3.5 w-3.5" /> },
              { id: 'layers', label: t('Elements', 'तत्व'), icon: <Layers className="h-3.5 w-3.5" /> },
              { id: 'style', label: t('Style', 'स्टाइल'), icon: <Palette className="h-3.5 w-3.5" /> },
            ] as const).map((tb) => (
              <button
                key={tb.id}
                type="button"
                onClick={() => setPanel(tb.id)}
                className={cn(
                  'py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 cursor-pointer',
                  panel === tb.id
                    ? 'bg-white text-foreground border-primary'
                    : 'text-muted-foreground hover:text-foreground border-transparent',
                )}
              >
                {tb.icon}
                <span>{tb.label}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-3.5 space-y-4">
            {panel === 'templates' && (
              <>
                <div className="space-y-2">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {t('Starter Templates', 'तैयार टेम्पलेट')}
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {CERTIFICATE_PRESETS.map((preset) => {
                      const active = design.presetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyPreset(preset.id)}
                          className={cn(
                            'text-left p-2.5 rounded-[4px] border flex items-center gap-3 cursor-pointer transition-colors',
                            active ? 'border-orange-400 bg-orange-50/70' : 'border-border bg-white hover:border-slate-400',
                          )}
                        >
                          <div
                            className="h-10 w-14 rounded-[2px] border border-slate-300 shrink-0"
                            style={{
                              backgroundColor: preset.backgroundColor,
                              borderTop: `4px solid ${preset.accentColor}`,
                            }}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-foreground truncate">{hi ? preset.nameHi : preset.name}</p>
                            <p className="text-[10px] text-muted-foreground truncate">{preset.tagline}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-border">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {t('A4 Orientation', 'पृष्ठ अभिविन्यास')}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {(['landscape', 'portrait'] as const).map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => setDesign((prev) => ({ ...prev, orientation: o }))}
                        className={cn(
                          'h-8 rounded-[4px] border text-xs font-bold cursor-pointer',
                          design.orientation === o
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-muted-foreground border-border',
                        )}
                      >
                        {o === 'landscape' ? t('Landscape', 'क्षैतिज') : t('Portrait', 'लंबवत')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-border">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {t('Custom Assets', 'कस्टम चित्र अपलोड')}
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    <VFButton
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-[4px] justify-start"
                      leftIcon={<ImagePlus className="h-3.5 w-3.5" />}
                      onClick={() => bgInputRef.current?.click()}
                    >
                      {design.backgroundImage ? t('Replace Background Image', 'बैकग्राउंड बदलें') : t('Upload Background (PNG/JPG)', 'बैकग्राउंड अपलोड करें')}
                    </VFButton>
                    <VFButton
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-[4px] justify-start"
                      leftIcon={<Upload className="h-3.5 w-3.5" />}
                      onClick={() => logoInputRef.current?.click()}
                    >
                      {design.logoImage ? t('Replace School Logo', 'लोगो बदलें') : t('Upload School Logo / Crest', 'स्कूल लोगो अपलोड करें')}
                    </VFButton>
                    <VFButton
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-[4px] justify-start"
                      leftIcon={<Upload className="h-3.5 w-3.5" />}
                      onClick={() => sigInputRef.current?.click()}
                    >
                      {design.signatureImage ? t('Replace Signature PNG', 'हस्ताक्षर बदलें') : t('Upload Signatory Signature', 'हस्ताक्षर अपलोड करें')}
                    </VFButton>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-border">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {t('Accent Color', 'मुख्य रंग')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {COLOR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setDesign((prev) => ({ ...prev, accentColor: hex }))}
                        style={{ backgroundColor: hex }}
                        className={cn(
                          'h-6 w-6 rounded-[3px] border cursor-pointer',
                          design.accentColor === hex ? 'border-slate-900 scale-110' : 'border-white',
                        )}
                        aria-label={`Color ${hex}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-border">
                  <VFInput
                    label={t('Template Code', 'टेम्पलेट कोड')}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="TMPL-BONAFIDE"
                    className="font-mono text-xs"
                  />
                </div>
              </>
            )}

            {panel === 'layers' && (
              <>
                <div className="space-y-2">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {t('Add Element to Canvas', 'कैनवास पर तत्व जोड़ें')}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <VFButton variant="outline" size="sm" className="h-8 rounded-[4px] text-xs" leftIcon={<Type className="h-3.5 w-3.5" />} onClick={() => addElement('text')}>
                      {t('Text', 'टेक्स्ट')}
                    </VFButton>
                    <VFButton variant="outline" size="sm" className="h-8 rounded-[4px] text-xs" leftIcon={<LayoutTemplate className="h-3.5 w-3.5" />} onClick={() => addElement('placeholder')}>
                      {t('Field', 'फ़ील्ड')}
                    </VFButton>
                    <VFButton variant="outline" size="sm" className="h-8 rounded-[4px] text-xs" leftIcon={<QrCode className="h-3.5 w-3.5" />} onClick={() => addElement('qr')}>
                      {t('Verify Code', 'सत्यापन कोड')}
                    </VFButton>
                    <VFButton variant="outline" size="sm" className="h-8 rounded-[4px] text-xs" leftIcon={<ImagePlus className="h-3.5 w-3.5" />} onClick={() => addElement('signature')}>
                      {t('Signature', 'हस्ताक्षर')}
                    </VFButton>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-border">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {t('Canvas Layers', 'परतें')} ({design.elements.length})
                  </p>
                  {design.elements.map((el) => (
                    <div
                      key={el.id}
                      onClick={() => {
                        setSelectedId(el.id);
                        setPanel('style');
                      }}
                      className={cn(
                        'px-2.5 py-2 rounded-[4px] border flex items-center justify-between gap-2 cursor-pointer text-xs',
                        selectedId === el.id ? 'border-orange-400 bg-orange-50/70' : 'border-border bg-white hover:bg-slate-50',
                      )}
                    >
                      <span className="font-semibold truncate">{el.label}</span>
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => updateEl(el.id, { visible: !el.visible })}
                          className="h-6 w-6 rounded-[3px] hover:bg-slate-200 flex items-center justify-center cursor-pointer"
                        >
                          {el.visible ? <Eye className="h-3 w-3 text-slate-600" /> : <EyeOff className="h-3 w-3 text-slate-400" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteElement(el.id)}
                          className="h-6 w-6 rounded-[3px] hover:bg-red-50 flex items-center justify-center cursor-pointer text-destructive"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {panel === 'style' && (
              !selectedEl ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  {t('Click any element on the certificate canvas to edit its text, font, color, or position.', 'टेक्स्ट, फ़ॉन्ट, रंग या स्थिति बदलने के लिए कैनवास पर किसी तत्व पर क्लिक करें।')}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-foreground">{selectedEl.label}</span>
                    <VFBadge variant="outline" className="rounded-[3px] text-[9px] uppercase">{selectedEl.kind}</VFBadge>
                  </div>

                  {selectedEl.kind !== 'logo' && (
                    <div className="space-y-1.5">
                      <VFTextarea
                        label={t('Text / Dynamic Content', 'टेक्स्ट / डायनामिक मान')}
                        value={selectedEl.content}
                        onChange={(e) => updateEl(selectedEl.id, { content: e.target.value })}
                        rows={3}
                        className="text-xs"
                      />
                      <div className="flex flex-wrap gap-1">
                        {PLACEHOLDER_TOKENS.map((tok) => (
                          <button
                            key={tok.token}
                            type="button"
                            onClick={() => updateEl(selectedEl.id, { content: `${selectedEl.content} ${tok.token}`.trim() })}
                            className="px-1.5 py-0.5 rounded-[3px] border border-border bg-slate-50 hover:bg-slate-100 text-[10px] font-mono text-foreground cursor-pointer"
                          >
                            {tok.token}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedEl.kind !== 'logo' && selectedEl.kind !== 'qr' && (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <VFSelect
                          label={t('Font', 'फ़ॉन्ट')}
                          value={selectedEl.fontFamily}
                          onChange={(e) => updateEl(selectedEl.id, { fontFamily: String(e.target.value) as CertificateFontFamily })}
                          options={[
                            { value: 'georgia', label: 'Classic Georgia' },
                            { value: 'serif', label: 'Times Serif' },
                            { value: 'sans', label: 'Modern Mukta' },
                            { value: 'mono', label: 'Monospace' },
                          ]}
                        />
                        <VFInput
                          type="number"
                          label={t('Size (px)', 'आकार (px)')}
                          value={String(selectedEl.fontSize)}
                          onChange={(e) => updateEl(selectedEl.id, { fontSize: Math.max(8, Math.min(80, Number(e.target.value) || 14)) })}
                        />
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateEl(selectedEl.id, { fontWeight: selectedEl.fontWeight === 'bold' ? 'normal' : 'bold' })}
                          className={cn(
                            'h-8 w-8 rounded-[4px] border flex items-center justify-center cursor-pointer',
                            selectedEl.fontWeight === 'bold' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-border text-foreground',
                          )}
                        >
                          <Bold className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateEl(selectedEl.id, { fontStyle: selectedEl.fontStyle === 'italic' ? 'normal' : 'italic' })}
                          className={cn(
                            'h-8 w-8 rounded-[4px] border flex items-center justify-center cursor-pointer',
                            selectedEl.fontStyle === 'italic' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-border text-foreground',
                          )}
                        >
                          <Italic className="h-3.5 w-3.5" />
                        </button>
                        {(['left', 'center', 'right'] as CertificateAlign[]).map((a) => (
                          <button
                            key={a}
                            type="button"
                            onClick={() => updateEl(selectedEl.id, { align: a })}
                            className={cn(
                              'h-8 w-8 rounded-[4px] border flex items-center justify-center cursor-pointer',
                              selectedEl.align === a ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-border text-foreground',
                            )}
                          >
                            {a === 'left' ? <AlignLeft className="h-3.5 w-3.5" /> : a === 'center' ? <AlignCenter className="h-3.5 w-3.5" /> : <AlignRight className="h-3.5 w-3.5" />}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {COLOR_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => updateEl(selectedEl.id, { color: hex })}
                            style={{ backgroundColor: hex }}
                            className={cn(
                              'h-5 w-5 rounded-[3px] border cursor-pointer',
                              selectedEl.color === hex ? 'border-slate-900 scale-110' : 'border-white',
                            )}
                          />
                        ))}
                      </div>
                    </>
                  )}

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border">
                    <VFInput
                      type="number"
                      label="X %"
                      value={String(selectedEl.xPct)}
                      onChange={(e) => updateEl(selectedEl.id, { xPct: Math.max(0, Math.min(95, Number(e.target.value) || 0)) })}
                    />
                    <VFInput
                      type="number"
                      label="Y %"
                      value={String(selectedEl.yPct)}
                      onChange={(e) => updateEl(selectedEl.id, { yPct: Math.max(0, Math.min(95, Number(e.target.value) || 0)) })}
                    />
                    <VFInput
                      type="number"
                      label="Width %"
                      value={String(selectedEl.widthPct)}
                      onChange={(e) => updateEl(selectedEl.id, { widthPct: Math.max(5, Math.min(96, Number(e.target.value) || 10)) })}
                    />
                  </div>
                </div>
              )
            )}
          </div>
        </div>

        {/* RIGHT: INTERACTIVE DRAG-AND-DROP CANVAS */}
        <div className="xl:col-span-8 min-h-0 flex flex-col rounded-[4px] border border-border bg-slate-100/90 overflow-hidden">
          <div className="px-3 py-2 bg-white border-b border-border flex items-center justify-between gap-2 text-[11px] shrink-0">
            <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-700">
              <Move className="h-3.5 w-3.5 text-primary" />
              {t('Drag any element to reposition · A4', 'किसी तत्व को खींचकर रखें · A4')}{' '}
              {isLandscape ? t('Landscape', 'क्षैतिज') : t('Portrait', 'लंबवत')}
            </span>
            <button
              type="button"
              onClick={() => setUseSampleData((p) => !p)}
              className={cn(
                'h-6 px-2.5 rounded-[3px] border text-[10px] font-bold cursor-pointer',
                useSampleData ? 'bg-orange-50 border-orange-300 text-orange-800' : 'bg-white border-border text-muted-foreground',
              )}
            >
              {useSampleData ? t('Sample Data Preview', 'उदाहरण डेटा प्रीव्यू') : t('Raw Placeholders', 'कच्चे प्लेसहोल्डर')}
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-auto no-scrollbar p-5 flex items-center justify-center">
            <div
              ref={canvasRef}
              onClick={() => setSelectedId(null)}
              style={{
                backgroundColor: design.backgroundColor,
                aspectRatio: isLandscape ? '1123 / 794' : '794 / 1123',
              }}
              className={cn(
                'relative w-full shadow-md select-none overflow-hidden',
                isLandscape ? 'max-w-[820px]' : 'max-w-[540px]',
              )}
            >
              {design.backgroundImage && (
                <img src={design.backgroundImage} alt="Certificate background" className="absolute inset-0 w-full h-full object-cover pointer-events-none" />
              )}

              {/* Borders matching canvas renderer 1:1 */}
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

              {/* Elements */}
              {design.elements
                .filter((el) => el.visible)
                .map((el) => {
                  const isSel = selectedId === el.id;
                  const renderedText = useSampleData ? interpolateCertText(el.content, sampleValues) : el.content;

                  return (
                    <div
                      key={el.id}
                      onPointerDown={(e) => onElementPointerDown(e, el)}
                      onPointerMove={onElementPointerMove}
                      onPointerUp={onElementPointerUp}
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        left: `${el.xPct}%`,
                        top: `${el.yPct}%`,
                        width: el.kind === 'logo' ? `${el.widthPct}%` : `${el.widthPct}%`,
                        transform: el.kind === 'logo' ? 'translateX(-50%)' : undefined,
                        fontFamily: getFontCss(el.fontFamily),
                        color: el.color,
                        fontWeight: el.fontWeight,
                        fontStyle: el.fontStyle,
                        textAlign: el.align,
                        fontSize: `${Math.max(8, el.fontSize * (isLandscape ? 0.72 : 0.65))}px`,
                        letterSpacing: el.letterSpacing ? `${el.letterSpacing * 0.6}px` : undefined,
                      }}
                      className={cn(
                        'absolute cursor-move leading-snug transition-shadow',
                        isSel && 'border border-dashed border-orange-500 bg-orange-50/20',
                      )}
                    >
                      {el.kind === 'logo' ? (
                        design.logoImage ? (
                          <img src={design.logoImage} alt="Logo" className="w-full h-10 object-contain mx-auto pointer-events-none" />
                        ) : (
                          <div
                            className="w-full py-1.5 border font-black text-[10px] tracking-widest flex items-center justify-center"
                            style={{ borderColor: design.accentColor, color: design.accentColor }}
                          >
                            {schoolName.slice(0, 2).toUpperCase()}
                          </div>
                        )
                      ) : el.kind === 'qr' ? (
                        <div className="inline-flex flex-col items-center">
                          <VerificationCodeSvg
                            code={useSampleData ? sampleValues.verification_hash : 'VF-SAMPLE'}
                            size={isLandscape ? 62 : 56}
                          />
                          <span className="font-mono text-[8px] font-bold text-slate-700 mt-0.5">
                            {useSampleData ? sampleValues.verification_hash : '{{hash}}'}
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
                            {renderedText}
                          </div>
                        </div>
                      ) : (
                        <span>{renderedText}</span>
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
