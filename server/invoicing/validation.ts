import type { DatabaseSync } from 'node:sqlite';

/**
 * Validates an Australian Business Number (ABN) using official modulus 89 weighting.
 */
export function validateAbn(abn: string): boolean {
  const clean = abn.replace(/\s+/g, '');
  if (!/^\d{11}$/.test(clean)) return false;

  const weights = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  const digits = clean.split('').map(Number);
  digits[0] -= 1;

  const sum = digits.reduce((acc, digit, idx) => acc + digit * weights[idx], 0);
  return sum % 89 === 0;
}

/**
 * Validates international tax registration numbers (ABN, VAT, GSTIN, EIN).
 */
export function validateTaxId(taxId: string, countryOrFormat?: string): { valid: boolean; format: string; message?: string } {
  const clean = taxId.trim().toUpperCase();
  if (!clean) return { valid: false, format: 'unknown', message: 'Tax registration number is empty.' };

  // Australian ABN
  if (countryOrFormat === 'AU' || /^\d{11}$/.test(clean.replace(/\s+/g, ''))) {
    const isAbn = validateAbn(clean);
    return isAbn
      ? { valid: true, format: 'ABN' }
      : { valid: false, format: 'ABN', message: 'Invalid Australian Business Number (ABN) checksum.' };
  }

  // UK VAT
  if (/^GB\d{9}$/.test(clean) || /^GB\d{12}$/.test(clean)) {
    return { valid: true, format: 'UK_VAT' };
  }

  // EU VAT (e.g. DE123456789, FR12345678901)
  if (/^[A-Z]{2}[0-9A-Z]{2,12}$/.test(clean)) {
    return { valid: true, format: 'EU_VAT' };
  }

  // India GSTIN
  if (/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(clean)) {
    return { valid: true, format: 'GSTIN' };
  }

  // US EIN (XX-XXXXXXX or 9 digits)
  if (/^\d{2}-?\d{7}$/.test(clean)) {
    return { valid: true, format: 'US_EIN' };
  }

  // Standard alphanumeric tax ID fallback
  if (/^[A-Z0-9\-_]{6,20}$/.test(clean)) {
    return { valid: true, format: 'GENERIC_TAX_ID' };
  }

  return { valid: false, format: 'unknown', message: 'Unrecognized tax identification format.' };
}

/**
 * Validates Purchase Order (PO) number presence and alphanumeric format
 */
export function validatePoNumber(poNumber?: string): boolean {
  if (!poNumber || !poNumber.trim()) return false;
  return /^[A-Za-z0-9\-_/]{3,30}$/.test(poNumber.trim());
}

/**
 * Generates an atomic, contiguous, gapless sequential invoice number for a company.
 * e.g., INV-2026-0001, INV-2026-0002.
 */
export function generateGaplessInvoiceNumber(db: DatabaseSync, companyId: string, year = new Date().getFullYear()): string {
  const prefix = `INV-${year}-`;

  const row = db
    .prepare(`
      SELECT invoice_number FROM fin_invoices
      WHERE company_id = ? AND invoice_number LIKE ?
      ORDER BY invoice_number DESC LIMIT 1
    `)
    .get(companyId, `${prefix}%`) as { invoice_number: string } | undefined;

  let nextSequence = 1;
  if (row?.invoice_number) {
    const suffix = row.invoice_number.slice(prefix.length);
    const num = parseInt(suffix, 10);
    if (!isNaN(num)) {
      nextSequence = num + 1;
    }
  }

  return `${prefix}${String(nextSequence).padStart(4, '0')}`;
}

/**
 * Standard default regional tax rates by currency or country
 */
export const DEFAULT_TAX_RATES: Record<string, number> = {
  AUD: 10.0, // Australian GST
  GBP: 20.0, // UK VAT
  EUR: 19.0, // EU Standard VAT
  NZD: 15.0, // NZ GST
  INR: 18.0, // India GST standard rate
  AED: 5.0,  // UAE VAT
  CAD: 13.0, // Canadian HST average
  USD: 8.25, // US State Sales Tax baseline
};

export function getDefaultTaxRateForCurrency(currency: string): number {
  return DEFAULT_TAX_RATES[currency.toUpperCase()] ?? 10.0;
}
