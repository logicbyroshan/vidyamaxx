/**
 * @vidyafloww/utils — Export & Download Utilities
 */

/**
 * Validate that a URL uses HTTPS (required for authenticated external fetches).
 */
export function isHttpsUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    return new URL(url.trim()).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Validate that an image source URL uses http(s) or a data:image/* payload (blocks javascript:/vbscript:).
 */
export function isSafeImageUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (/^data:image\/(png|jpeg|jpg|gif|webp|svg\+xml);base64,/i.test(trimmed)) {
    return true;
  }
  try {
    const proto = new URL(trimmed).protocol;
    return proto === 'https:' || proto === 'http:';
  } catch {
    return false;
  }
}

/**
 * Print an HTML document cleanly via a hidden same-origin iframe (avoids `window.open(..., 'noopener')`
 * returning null and popup-blocker failures).
 */
export function printHtmlViaIframe(html: string, title = 'Document'): void {
  if (typeof document === 'undefined') return;
  const iframe = document.createElement('iframe');
  iframe.title = title;
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = win?.document;
  if (!win || !doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 500);
  };

  win.onafterprint = cleanup;
  window.setTimeout(() => {
    try {
      win.focus();
      win.print();
    } finally {
      window.setTimeout(cleanup, 1500);
    }
  }, 200);
}

/**
 * Escape HTML special characters for safe interpolation inside print/HTML templates.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Format and quote a CSV cell while neutralizing spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw.trimStart()) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Trigger client-side CSV download from tabular object array
 */
export function downloadCSV<T extends Record<string, any>>(
  filename: string,
  data: T[],
  headers?: { key: keyof T; label: string }[]
): void {
  if (!data || data.length === 0) return;

  const actualHeaders =
    headers ||
    Object.keys(data[0]).map((key) => ({
      key: key as keyof T,
      label: key,
    }));

  const csvRows: string[] = [];

  // Header row
  csvRows.push(actualHeaders.map((h) => escapeCsvCell(h.label)).join(','));

  // Data rows
  for (const row of data) {
    const values = actualHeaders.map((h) => escapeCsvCell(row[h.key]));
    csvRows.push(values.join(','));
  }

  const csvContent = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csvRows.join('\n'));
  const link = document.createElement('a');
  link.setAttribute('href', csvContent);
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
