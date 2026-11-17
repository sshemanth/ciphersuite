export const WORLD_CURRENCIES = [
  { code: 'USD', symbol: '$', label: 'USD ($) — US Dollar' },
  { code: 'EUR', symbol: '€', label: 'EUR (€) — Euro' },
  { code: 'GBP', symbol: '£', label: 'GBP (£) — British Pound' },
  { code: 'INR', symbol: '₹', label: 'INR (₹) — Indian Rupee' },
  { code: 'AED', symbol: 'AED ', label: 'AED (د.إ) — UAE Dirham' },
  { code: 'AUD', symbol: 'A$', label: 'AUD (A$) — Australian Dollar' },
  { code: 'SGD', symbol: 'S$', label: 'SGD (S$) — Singapore Dollar' },
  { code: 'CAD', symbol: 'C$', label: 'CAD (C$) — Canadian Dollar' },
  { code: 'JPY', symbol: '¥', label: 'JPY (¥) — Japanese Yen' },
  { code: 'CHF', symbol: 'CHF ', label: 'CHF — Swiss Franc' },
  { code: 'SAR', symbol: 'SAR ', label: 'SAR (﷼) — Saudi Riyal' },
  { code: 'CNY', symbol: '¥', label: 'CNY (¥) — Chinese Yuan' },
  { code: 'ZAR', symbol: 'R', label: 'ZAR (R) — South African Rand' },
  { code: 'BRL', symbol: 'R$', label: 'BRL (R$) — Brazilian Real' },
  { code: 'MXN', symbol: 'Mex$', label: 'MXN ($) — Mexican Peso' },
  { code: 'NZD', symbol: 'NZ$', label: 'NZD ($) — New Zealand Dollar' },
  { code: 'HKD', symbol: 'HK$', label: 'HKD ($) — Hong Kong Dollar' },
] as const;

export type WorldCurrencyCode = (typeof WORLD_CURRENCIES)[number]['code'];

let activeCurrencyCode = 'USD';

export function setActiveCurrency(code?: string): void {
  if (code && WORLD_CURRENCIES.some((c) => c.code === code)) {
    activeCurrencyCode = code;
  } else if (code && code.trim().length === 3) {
    activeCurrencyCode = code.trim().toUpperCase();
  } else {
    activeCurrencyCode = 'USD';
  }
}

export function getActiveCurrency(): string {
  return activeCurrencyCode;
}

export function getCurrencySymbol(code?: string): string {
  const target = code || activeCurrencyCode;
  const match = WORLD_CURRENCIES.find((c) => c.code === target);
  return match ? match.symbol : '$';
}

function trimZeros(value: string): string {
  return value.includes('.') ? value.replace(/\.?0+$/, '') : value;
}

export function formatCurrency(amount: number, compact = false, currencyCode?: string): string {
  const code = currencyCode || activeCurrencyCode;
  const sym = getCurrencySymbol(code);

  if (compact) {
    const abs = Math.abs(amount);
    const sign = amount < 0 ? '-' : '';
    if (abs >= 1_000_000) {
      return `${sign}${sym}${trimZeros((abs / 1_000_000).toFixed(2))}M`;
    }
    if (abs >= 1_000) {
      return `${sign}${sym}${trimZeros((abs / 1_000).toFixed(1))}K`;
    }
    return `${sign}${sym}${trimZeros(abs.toFixed(0))}`;
  }

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${sym}${Number(amount).toLocaleString('en-US')}`;
  }
}

// Normalize legacy SQLite/OAuth timestamps before passing them to Safari's Date parser.
export function parseTimestamp(value: unknown): Date | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  let normalized = value.trim();
  const legacy = normalized.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2})(\.\d+)?)?(?: UTC|Z)?$/);
  if (legacy) normalized = `${legacy[1]}T${legacy[2]}:${legacy[3] || '00'}${legacy[4] || ''}Z`;
  const date = new Date(normalized);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function formatNotificationTime(value: unknown): string {
  const date = parseTimestamp(value);
  if (!date) return 'Time unavailable';
  const today = date.toDateString() === new Date().toDateString();
  return date.toLocaleString([], today ? {hour:'2-digit',minute:'2-digit'} : {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
}
