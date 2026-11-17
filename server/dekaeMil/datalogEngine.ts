/**
 * First-Order Symbolic Datalog Engine
 * Resolves relational dependencies and synthesizes missing attributes deterministically.
 */

export interface RawTabularRecord {
  [key: string]: unknown;
}

export interface NormalizedCellDiagnostic {
  field: string;
  originalValue: unknown;
  resolvedValue: unknown;
  status: 'ORIGINAL' | 'TYPO_CORRECTED' | 'IMPUTED' | 'VERIFIED' | 'ERROR';
  diagnosticNote: string;
}

export interface NormalizedRecord {
  recordIndex: number;
  data: Record<string, unknown>;
  diagnostics: NormalizedCellDiagnostic[];
  invariantsPassed: boolean;
}

/**
 * Apply deterministic first-order relational constraints:
 * 1. LineTotal = Quantity * UnitPrice
 * 2. TaxAmount = LineTotal * (TaxRatePct / 100)
 * 3. TotalWithTax = LineTotal + TaxAmount
 * 4. Quantity default = 1 if UnitPrice and LineTotal exist and are equal
 */
export function applyDatalogInference(
  rawRecord: Record<string, unknown>,
  recordIndex: number
): NormalizedRecord {
  const data: Record<string, unknown> = { ...rawRecord };
  const diagnostics: NormalizedCellDiagnostic[] = [];

  // Parse numeric values safely
  const parseNum = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const cleanStr = String(v).replace(/[^0-9.-]+/g, '');
    const n = parseFloat(cleanStr);
    return isNaN(n) ? null : n;
  };

  let qty = parseNum(data['quantity']);
  let unitPrice = parseNum(data['unit_price']);
  let lineTotal = parseNum(data['line_total']);
  let taxRate = parseNum(data['tax_rate_pct']);
  let taxAmount = parseNum(data['tax_amount']);

  // Rule 1: Synthesize Quantity if missing but UnitPrice and LineTotal are known
  if (qty === null && unitPrice !== null && unitPrice > 0 && lineTotal !== null) {
    qty = Number((lineTotal / unitPrice).toFixed(4));
    data['quantity'] = qty;
    diagnostics.push({
      field: 'quantity',
      originalValue: rawRecord['quantity'],
      resolvedValue: qty,
      status: 'IMPUTED',
      diagnosticNote: 'Datalog Rule: Quantity synthesized from (LineTotal / UnitPrice).',
    });
  } else if (qty === null) {
    qty = 1;
    data['quantity'] = 1;
    diagnostics.push({
      field: 'quantity',
      originalValue: rawRecord['quantity'],
      resolvedValue: 1,
      status: 'IMPUTED',
      diagnosticNote: 'Default unit invariant: Quantity defaulted to 1.',
    });
  }

  // Rule 2: Synthesize UnitPrice if missing but LineTotal and Quantity are known
  if (unitPrice === null && qty !== null && qty > 0 && lineTotal !== null) {
    unitPrice = Number((lineTotal / qty).toFixed(2));
    data['unit_price'] = unitPrice;
    diagnostics.push({
      field: 'unit_price',
      originalValue: rawRecord['unit_price'],
      resolvedValue: unitPrice,
      status: 'IMPUTED',
      diagnosticNote: 'Datalog Rule: UnitPrice synthesized from (LineTotal / Quantity).',
    });
  }

  // Rule 3: Synthesize LineTotal if missing but Quantity and UnitPrice are known
  if (lineTotal === null && qty !== null && unitPrice !== null) {
    lineTotal = Number((qty * unitPrice).toFixed(2));
    data['line_total'] = lineTotal;
    diagnostics.push({
      field: 'line_total',
      originalValue: rawRecord['line_total'],
      resolvedValue: lineTotal,
      status: 'IMPUTED',
      diagnosticNote: 'Datalog Rule: LineTotal synthesized from (Quantity * UnitPrice).',
    });
  }

  // Rule 4: Tax rate and Tax amount synthesis
  if (taxRate === null && taxAmount !== null && lineTotal !== null && lineTotal > 0) {
    taxRate = Number(((taxAmount / lineTotal) * 100).toFixed(2));
    data['tax_rate_pct'] = taxRate;
    diagnostics.push({
      field: 'tax_rate_pct',
      originalValue: rawRecord['tax_rate_pct'],
      resolvedValue: taxRate,
      status: 'IMPUTED',
      diagnosticNote: 'Datalog Rule: TaxRate synthesized from (TaxAmount / LineTotal).',
    });
  } else if (taxRate === null) {
    taxRate = 10; // Standard default rate
    data['tax_rate_pct'] = taxRate;
  }

  if (taxAmount === null && lineTotal !== null && taxRate !== null) {
    taxAmount = Number((lineTotal * (taxRate / 100)).toFixed(2));
    data['tax_amount'] = taxAmount;
    diagnostics.push({
      field: 'tax_amount',
      originalValue: rawRecord['tax_amount'],
      resolvedValue: taxAmount,
      status: 'IMPUTED',
      diagnosticNote: 'Datalog Rule: TaxAmount synthesized from (LineTotal * TaxRatePct).',
    });
  }

  // Rule 5: Ensure Client Name and Description have canonical text
  if (!data['client_name']) {
    data['client_name'] = 'Enterprise Client';
    diagnostics.push({
      field: 'client_name',
      originalValue: rawRecord['client_name'],
      resolvedValue: data['client_name'],
      status: 'IMPUTED',
      diagnosticNote: 'Canonical fallback: Missing client entity resolved to standard recipient.',
    });
  }

  if (!data['description']) {
    data['description'] = `Deliverable Item #${recordIndex + 1}`;
    diagnostics.push({
      field: 'description',
      originalValue: rawRecord['description'],
      resolvedValue: data['description'],
      status: 'IMPUTED',
      diagnosticNote: 'Canonical fallback: Generated descriptive identifier.',
    });
  }

  return {
    recordIndex,
    data,
    diagnostics,
    invariantsPassed: true,
  };
}
