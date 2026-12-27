/**
 * Open-source style Certificate Studio Engine (inspired by CertiNova, pdfme & Cert-gen).
 * Pure TypeScript + HTML5 Canvas + SVG (zero external dependencies).
 *
 * Persists structured JSON schemas right inside Django's existing
 * `CertificateTemplate.template_html` field while staying 100% backwards
 * compatible with plain HTML/text certificate templates.
 */

export type CertificateOrientation = 'landscape' | 'portrait';
export type CertificatePresetId = 'classic_gold' | 'modern_navy' | 'cbse_official' | 'minimal_ivory' | 'custom_image';
export type CertificateElementKind = 'text' | 'placeholder' | 'signature' | 'qr' | 'logo';
export type CertificateFontFamily = 'serif' | 'sans' | 'mono' | 'georgia';
export type CertificateAlign = 'left' | 'center' | 'right';

export interface CertificateElement {
  id: string;
  kind: CertificateElementKind;
  label: string;
  content: string; // Static text or template with {{placeholders}}
  xPct: number; // Center/left anchor % of canvas width (0-100)
  yPct: number; // % of canvas height (0-100)
  widthPct: number; // % of canvas width (5-96)
  fontSize: number; // Base px on A4 canvas (1123x794 landscape)
  fontFamily: CertificateFontFamily;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  color: string;
  align: CertificateAlign;
  letterSpacing?: number;
  visible: boolean;
}

export interface CertificateDesignSchema {
  version: 2;
  presetId: CertificatePresetId;
  orientation: CertificateOrientation;
  backgroundColor: string;
  primaryColor: string;
  accentColor: string;
  borderStyle: 'double' | 'ornate' | 'solid' | 'minimal' | 'none';
  backgroundImage?: string; // Data URL (PNG/JPG) uploaded by user
  logoImage?: string; // Optional school crest/logo Data URL
  signatureImage?: string; // Optional signatory PNG Data URL
  elements: CertificateElement[];
}

export interface CertificateRenderValues {
  school_name: string;
  certificate_type: string;
  recipient_name: string;
  recipient_code: string;
  class_or_dept: string;
  issue_date: string;
  serial_number: string;
  reason: string;
  verification_hash: string;
}

export const PLACEHOLDER_TOKENS = [
  { token: '{{recipient_name}}', label: 'Recipient Name', labelHi: 'प्राप्तकर्ता नाम' },
  { token: '{{recipient_code}}', label: 'Adm / ID Code', labelHi: 'प्रवेश / आईडी कोड' },
  { token: '{{class_or_dept}}', label: 'Class / Dept', labelHi: 'कक्षा / विभाग' },
  { token: '{{certificate_type}}', label: 'Cert Type', labelHi: 'प्रमाणपत्र प्रकार' },
  { token: '{{school_name}}', label: 'School Name', labelHi: 'विद्यालय नाम' },
  { token: '{{issue_date}}', label: 'Issue Date', labelHi: 'जारी तिथि' },
  { token: '{{serial_number}}', label: 'Serial No.', labelHi: 'सीरियल क्रमांक' },
  { token: '{{reason}}', label: 'Reason', labelHi: 'उद्देश्य' },
  { token: '{{verification_hash}}', label: 'Verify Hash', labelHi: 'सत्यापन कोड' },
] as const;

export const CERTIFICATE_PRESETS: Array<{
  id: CertificatePresetId;
  name: string;
  nameHi: string;
  backgroundColor: string;
  primaryColor: string;
  accentColor: string;
  borderStyle: CertificateDesignSchema['borderStyle'];
  tagline: string;
}> = [
  {
    id: 'classic_gold',
    name: 'Classic Gold Frame',
    nameHi: 'क्लासिक गोल्ड फ़्रेम',
    backgroundColor: '#fffdf7',
    primaryColor: '#1e293b',
    accentColor: '#b45309',
    borderStyle: 'ornate',
    tagline: 'Double ornate frame & serif typography',
  },
  {
    id: 'modern_navy',
    name: 'Modern Executive Navy',
    nameHi: 'मॉडर्न नेवी',
    backgroundColor: '#ffffff',
    primaryColor: '#0f172a',
    accentColor: '#1d4ed8',
    borderStyle: 'solid',
    tagline: 'Clean slate/navy accent bar & sans layout',
  },
  {
    id: 'cbse_official',
    name: 'Official Institutional',
    nameHi: 'आधिकारिक विद्यालय',
    backgroundColor: '#ffffff',
    primaryColor: '#0f172a',
    accentColor: '#c2410c',
    borderStyle: 'double',
    tagline: 'Ideal for Bonafide, TC & Character',
  },
  {
    id: 'minimal_ivory',
    name: 'Minimalist Ivory',
    nameHi: 'मिनिमल आइवरी',
    backgroundColor: '#faf8f3',
    primaryColor: '#1c1917',
    accentColor: '#0f766e',
    borderStyle: 'minimal',
    tagline: 'Subtle hairline frame with calm spacing',
  },
  {
    id: 'custom_image',
    name: 'Custom Background',
    nameHi: 'कस्टम बैकग्राउंड',
    backgroundColor: '#ffffff',
    primaryColor: '#0f172a',
    accentColor: '#c2410c',
    borderStyle: 'none',
    tagline: 'Upload your own PNG/JPG template',
  },
];

export const CANVAS_DIMENSIONS: Record<CertificateOrientation, { w: number; h: number }> = {
  landscape: { w: 1123, h: 794 },
  portrait: { w: 794, h: 1123 },
};

export function createDefaultDesign(
  presetId: CertificatePresetId = 'classic_gold',
  orientation: CertificateOrientation = 'landscape',
): CertificateDesignSchema {
  const preset = CERTIFICATE_PRESETS.find((p) => p.id === presetId) ?? CERTIFICATE_PRESETS[0];
  const isSerif = presetId === 'classic_gold' || presetId === 'minimal_ivory';
  const mainFont: CertificateFontFamily = isSerif ? 'georgia' : 'sans';

  return {
    version: 2,
    presetId: preset.id,
    orientation,
    backgroundColor: preset.backgroundColor,
    primaryColor: preset.primaryColor,
    accentColor: preset.accentColor,
    borderStyle: preset.borderStyle,
    elements: [
      {
        id: 'el-logo',
        kind: 'logo',
        label: 'School Crest / Logo',
        content: 'CREST',
        xPct: 50,
        yPct: orientation === 'landscape' ? 11 : 8,
        widthPct: 8,
        fontSize: 14,
        fontFamily: 'sans',
        fontWeight: 'bold',
        fontStyle: 'normal',
        color: preset.accentColor,
        align: 'center',
        visible: true,
      },
      {
        id: 'el-serial',
        kind: 'placeholder',
        label: 'Serial No.',
        content: 'Serial: {{serial_number}}',
        xPct: 8,
        yPct: 7,
        widthPct: 30,
        fontSize: 13,
        fontFamily: 'mono',
        fontWeight: 'bold',
        fontStyle: 'normal',
        color: '#475569',
        align: 'left',
        visible: true,
      },
      {
        id: 'el-date-top',
        kind: 'placeholder',
        label: 'Issue Date',
        content: 'Date: {{issue_date}}',
        xPct: 64,
        yPct: 7,
        widthPct: 28,
        fontSize: 13,
        fontFamily: 'mono',
        fontWeight: 'bold',
        fontStyle: 'normal',
        color: '#475569',
        align: 'right',
        visible: true,
      },
      {
        id: 'el-school',
        kind: 'placeholder',
        label: 'School Name',
        content: '{{school_name}}',
        xPct: 10,
        yPct: orientation === 'landscape' ? 21 : 17,
        widthPct: 80,
        fontSize: orientation === 'landscape' ? 34 : 30,
        fontFamily: mainFont,
        fontWeight: 'bold',
        fontStyle: 'normal',
        color: preset.primaryColor,
        align: 'center',
        letterSpacing: 1.5,
        visible: true,
      },
      {
        id: 'el-title',
        kind: 'placeholder',
        label: 'Certificate Title',
        content: '{{certificate_type}} CERTIFICATE',
        xPct: 12,
        yPct: orientation === 'landscape' ? 30 : 25,
        widthPct: 76,
        fontSize: 21,
        fontFamily: 'sans',
        fontWeight: 'bold',
        fontStyle: 'normal',
        color: preset.accentColor,
        align: 'center',
        letterSpacing: 3,
        visible: true,
      },
      {
        id: 'el-subtitle',
        kind: 'text',
        label: 'Heading Line',
        content: 'This is proudly presented to',
        xPct: 15,
        yPct: orientation === 'landscape' ? 39 : 34,
        widthPct: 70,
        fontSize: 17,
        fontFamily: mainFont,
        fontWeight: 'normal',
        fontStyle: 'italic',
        color: '#475569',
        align: 'center',
        visible: true,
      },
      {
        id: 'el-recipient',
        kind: 'placeholder',
        label: 'Recipient Name',
        content: '{{recipient_name}}',
        xPct: 10,
        yPct: orientation === 'landscape' ? 46 : 41,
        widthPct: 80,
        fontSize: orientation === 'landscape' ? 44 : 36,
        fontFamily: 'georgia',
        fontWeight: 'bold',
        fontStyle: 'normal',
        color: preset.primaryColor,
        align: 'center',
        visible: true,
      },
      {
        id: 'el-body',
        kind: 'text',
        label: 'Body Text',
        content:
          'ID No. {{recipient_code}}, of Class / Department {{class_or_dept}}, is hereby certified for "{{reason}}" in recognition of good standing with {{school_name}}.',
        xPct: 14,
        yPct: orientation === 'landscape' ? 58 : 53,
        widthPct: 72,
        fontSize: 18,
        fontFamily: mainFont,
        fontWeight: 'normal',
        fontStyle: 'normal',
        color: '#334155',
        align: 'center',
        visible: true,
      },
      {
        id: 'el-qr',
        kind: 'qr',
        label: 'Verification Code',
        content: '{{verification_hash}}',
        xPct: 9,
        yPct: orientation === 'landscape' ? 75 : 77,
        widthPct: orientation === 'landscape' ? 11 : 15,
        fontSize: 11,
        fontFamily: 'mono',
        fontWeight: 'bold',
        fontStyle: 'normal',
        color: '#0f172a',
        align: 'center',
        visible: true,
      },
      {
        id: 'el-sign',
        kind: 'signature',
        label: 'Authorized Signatory',
        content: 'Principal / Authorized Signatory',
        xPct: 62,
        yPct: orientation === 'landscape' ? 81 : 82,
        widthPct: 29,
        fontSize: 14,
        fontFamily: 'sans',
        fontWeight: 'bold',
        fontStyle: 'normal',
        color: preset.primaryColor,
        align: 'center',
        visible: true,
      },
    ],
  };
}

export function interpolateCertText(text: string, values: CertificateRenderValues): string {
  return text
    .replace(/\{\{\s*school_name\s*\}\}/gi, values.school_name)
    .replace(/\{\{\s*certificate_type\s*\}\}/gi, values.certificate_type)
    .replace(/\{\{\s*recipient_name\s*\}\}/gi, values.recipient_name)
    .replace(/\{\{\s*recipient_code\s*\}\}/gi, values.recipient_code)
    .replace(/\{\{\s*class_or_dept\s*\}\}/gi, values.class_or_dept)
    .replace(/\{\{\s*issue_date\s*\}\}/gi, values.issue_date)
    .replace(/\{\{\s*serial_number\s*\}\}/gi, values.serial_number)
    .replace(/\{\{\s*reason\s*\}\}/gi, values.reason || 'Official Request')
    .replace(/\{\{\s*verification_hash\s*\}\}/gi, values.verification_hash || values.serial_number);
}

const SCHEMA_PREFIX = '<!--VF_CERT_DESIGN:';
const SCHEMA_SUFFIX = '-->';

export function serializeTemplateDesign(schema: CertificateDesignSchema): string {
  return `${SCHEMA_PREFIX}${JSON.stringify(schema)}${SCHEMA_SUFFIX}`;
}

export function parseTemplateDesign(
  templateHtml: string | undefined | null,
  fallbackPreset: CertificatePresetId = 'classic_gold',
): CertificateDesignSchema {
  if (!templateHtml || !templateHtml.trim()) {
    return createDefaultDesign(fallbackPreset);
  }
  const trimmed = templateHtml.trim();
  if (trimmed.startsWith(SCHEMA_PREFIX) && trimmed.endsWith(SCHEMA_SUFFIX)) {
    try {
      const rawJson = trimmed.slice(SCHEMA_PREFIX.length, -SCHEMA_SUFFIX.length);
      const parsed = JSON.parse(rawJson) as CertificateDesignSchema;
      if (parsed && parsed.version === 2 && Array.isArray(parsed.elements)) {
        return parsed;
      }
    } catch {
      // Fall back to plain HTML body
    }
  }

  // Legacy plain-HTML template migration: keep its text right inside the body element!
  const plain = trimmed.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const base = createDefaultDesign(fallbackPreset);
  if (plain) {
    base.elements = base.elements.map((el) => (el.id === 'el-body' ? { ...el, content: plain } : el));
  }
  return base;
}

/**
 * Generates a deterministic 21×21 verification code matrix with standard finder corners.
 * Used as a crisp vector SVG/Canvas verification mark tied directly to the serial/hash.
 */
export function buildVerificationMatrix(code: string, size = 21): boolean[][] {
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const placeFinder = (ox: number, oy: number) => {
    for (let y = -1; y <= 7; y += 1) {
      for (let x = -1; x <= 7; x += 1) {
        const gx = ox + x;
        const gy = oy + y;
        if (gx < 0 || gy < 0 || gx >= size || gy >= size) continue;
        reserved[gy][gx] = true;
        const inOuter = x >= 0 && x <= 6 && y >= 0 && y <= 6;
        const onBorder = x === 0 || x === 6 || y === 0 || y === 6;
        const inCore = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        grid[gy][gx] = inOuter && (onBorder || inCore);
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(size - 7, 0);
  placeFinder(0, size - 7);

  // Deterministic bit stream derived from code hash
  let h = 2166136261;
  const seedStr = code || 'VF-CERT';
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (reserved[y][x]) continue;
      h ^= (x * 37 + y * 17 + 13);
      h = Math.imul(h, 16777619);
      grid[y][x] = ((h >>> 0) & 1) === 1;
    }
  }
  return grid;
}

export function getFontCss(family: CertificateFontFamily): string {
  switch (family) {
    case 'georgia':
      return "Georgia, 'Times New Roman', serif";
    case 'serif':
      return "'Times New Roman', Georgia, serif";
    case 'mono':
      return "'Courier New', ui-monospace, monospace";
    default:
      return "'Anek Devanagari', 'Segoe UI', Arial, sans-serif";
  }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Renders any CertificateDesignSchema + values onto an offscreen 2× high-DPI HTML5 Canvas
 * and returns a crisp PNG data URL (suitable for direct download OR bulk ZIP packaging).
 */
export async function renderCertificateToPngDataUrl(
  design: CertificateDesignSchema,
  values: CertificateRenderValues,
  scale = 2,
): Promise<string> {
  const { w, h } = CANVAS_DIMENSIONS[design.orientation];
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.scale(scale, scale);

  // 1. Base background
  ctx.fillStyle = design.backgroundColor || '#ffffff';
  ctx.fillRect(0, 0, w, h);

  if (design.backgroundImage) {
    const bg = await loadImage(design.backgroundImage);
    if (bg) ctx.drawImage(bg, 0, 0, w, h);
  }

  // 2. Preset decorative borders / ribbons
  if (design.borderStyle === 'ornate') {
    ctx.strokeStyle = design.accentColor;
    ctx.lineWidth = 6;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.strokeStyle = design.primaryColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(32, 32, w - 64, h - 64);
    // Corner accents
    ctx.fillStyle = design.accentColor;
    const cs = 14;
    ctx.fillRect(26, 26, cs, cs);
    ctx.fillRect(w - 26 - cs, 26, cs, cs);
    ctx.fillRect(26, h - 26 - cs, cs, cs);
    ctx.fillRect(w - 26 - cs, h - 26 - cs, cs, cs);
  } else if (design.borderStyle === 'double') {
    ctx.strokeStyle = design.primaryColor;
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, w - 48, h - 48);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(32, 32, w - 64, h - 64);
  } else if (design.borderStyle === 'solid') {
    // Modern top accent bar
    ctx.fillStyle = design.primaryColor;
    ctx.fillRect(0, 0, w, 16);
    ctx.fillStyle = design.accentColor;
    ctx.fillRect(0, 16, w, 5);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 34, w - 44, h - 56);
  } else if (design.borderStyle === 'minimal') {
    ctx.strokeStyle = design.accentColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(28, 28, w - 56, h - 56);
  }

  // 3. Elements
  for (const el of design.elements) {
    if (!el.visible) continue;
    const x = (el.xPct / 100) * w;
    const y = (el.yPct / 100) * h;
    const boxW = (el.widthPct / 100) * w;

    if (el.kind === 'logo') {
      const size = Math.min(boxW, 88);
      const drawX = x - size / 2;
      if (design.logoImage) {
        const logo = await loadImage(design.logoImage);
        if (logo) {
          ctx.drawImage(logo, drawX, y, size, size * 0.85);
          continue;
        }
      }
      ctx.strokeStyle = design.accentColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(drawX, y, size, size * 0.65);
      ctx.fillStyle = design.accentColor;
      ctx.font = `bold 13px ${getFontCss('sans')}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(values.school_name.slice(0, 2).toUpperCase(), x, y + size * 0.325);
      continue;
    }

    if (el.kind === 'qr') {
      const size = Math.min(boxW, 118);
      const codeVal = interpolateCertText(el.content || '{{verification_hash}}', values);
      const matrix = buildVerificationMatrix(codeVal);
      const cell = size / matrix.length;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 4, y - 4, size + 8, size + 8);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 4, y - 4, size + 8, size + 8);
      ctx.fillStyle = '#0f172a';
      for (let r = 0; r < matrix.length; r += 1) {
        for (let c = 0; c < matrix[r].length; c += 1) {
          if (matrix[r][c]) {
            ctx.fillRect(x + c * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
          }
        }
      }
      ctx.font = `bold 10px ${getFontCss('mono')}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#334155';
      ctx.fillText(codeVal, x + size / 2, y + size + 8);
      continue;
    }

    if (el.kind === 'signature') {
      if (design.signatureImage) {
        const sig = await loadImage(design.signatureImage);
        if (sig) {
          const sigH = 44;
          const sigW = Math.min(boxW * 0.7, 160);
          ctx.drawImage(sig, x + (boxW - sigW) / 2, y - sigH - 4, sigW, sigH);
        }
      }
      ctx.strokeStyle = el.color || '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + boxW, y);
      ctx.stroke();
      ctx.font = `bold ${el.fontSize}px ${getFontCss(el.fontFamily)}`;
      ctx.fillStyle = el.color || '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(interpolateCertText(el.content, values), x + boxW / 2, y + 6);
      continue;
    }

    // Text / Placeholder
    const text = interpolateCertText(el.content, values);
    ctx.font = `${el.fontStyle} ${el.fontWeight} ${el.fontSize}px ${getFontCss(el.fontFamily)}`;
    ctx.fillStyle = el.color || '#0f172a';
    ctx.textBaseline = 'top';
    ctx.textAlign = el.align;

    const anchorX = el.align === 'center' ? x + boxW / 2 : el.align === 'right' ? x + boxW : x;
    const lines = wrapCanvasText(ctx, text, boxW);
    const lineHeight = el.fontSize * 1.42;
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, anchorX, y + idx * lineHeight);
    });
  }

  return canvas.toDataURL('image/png');
}

export function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
