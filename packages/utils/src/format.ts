/**
 * @vidyafloww/utils — Formatting Utilities
 */

/**
 * Format currency with locale and symbol (defaults to INR / ₹)
 */
export function formatCurrency(
  amount: number,
  currency: string = 'INR',
  locale: string = 'en-IN'
): string {
  if (isNaN(amount)) return '₹0.00';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(amount);
}

/**
 * Format standard percentage (e.g. 98.4%)
 */
export function formatPercentage(value: number, decimals: number = 1): string {
  if (isNaN(value)) return '0%';
  return `${value.toFixed(decimals)}%`;
}

/**
 * Format numbers with Indian / standard thousand grouping
 */
export function formatNumber(value: number, locale: string = 'en-IN'): string {
  if (isNaN(value)) return '0';
  return new Intl.NumberFormat(locale).format(value);
}

/**
 * Split a combined class/section label (e.g. "10-A", "Class 10 - B", "11 (Science)-A")
 * into separate `className` and `section` strings for crisp table columns.
 */
export function splitClassSection(label?: string | null): { className: string; section: string } {
  const cleaned = String(label || '').replace(/^class\s+/i, '').trim();
  if (!cleaned) return { className: '—', section: '—' };

  const dashIdx = cleaned.lastIndexOf('-');
  if (dashIdx > 0 && dashIdx < cleaned.length - 1) {
    const left = cleaned.slice(0, dashIdx).trim();
    const right = cleaned.slice(dashIdx + 1).trim();
    if (left && right && right.length <= 4) {
      return { className: left, section: right };
    }
  }

  const spaceParts = cleaned.split(/\s+/).filter(Boolean);
  if (spaceParts.length >= 2 && spaceParts[spaceParts.length - 1].length <= 2) {
    return {
      className: spaceParts.slice(0, -1).join(' '),
      section: spaceParts[spaceParts.length - 1],
    };
  }

  return { className: cleaned, section: '—' };
}

/**
 * Format date into readable string (e.g., "15 Aug 2026")
 */
export function formatDate(
  date: string | number | Date,
  options: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' },
  locale: string = 'en-IN'
): string {
  try {
    const d = typeof date === 'string' || typeof date === 'number' ? new Date(date) : date;
    if (isNaN(d.getTime())) return String(date);
    return new Intl.DateTimeFormat(locale, options).format(d);
  } catch {
    return String(date);
  }
}
