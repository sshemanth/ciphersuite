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
