import assert from 'node:assert/strict';
import test from 'node:test';
import {
  amountInWords,
  calculateGST,
  type GSTCompanyProfile,
  type GSTInvoiceDetails,
  formatINR,
  validateGSTInvoice,
  validateGSTProfile,
} from './gstInvoice';

const supplier: GSTCompanyProfile = {
  legalName: 'Example Private Limited',
  gstin: '27ABCDE1234F1Z5',
  address: 'Mumbai, Maharashtra',
  city: 'Mumbai',
  pinCode: '400001',
  stateCode: '27',
  logoDataUrl: '',
  bankName: '',
  accountNumber: '',
  ifsc: '',
  branch: '',
  terms: '',
  signatoryNote: '',
};

const invoice: GSTInvoiceDetails = {
  documentType: 'INV',
  invoiceDate: '2026-11-17',
  placeOfSupplyCode: '27',
  reverseCharge: false,
  billTo: { legalName: 'Buyer Private Limited', address: 'Mumbai', city: 'Mumbai', pinCode: '400001', stateCode: '27', gstin: '' },
  shipTo: { legalName: '', address: '', city: '', pinCode: '', stateCode: '', gstin: '' },
  items: [{ description: 'Consulting', hsnSac: '998314', quantity: 1, uom: 'NOS', unitRate: 200000, discount: 0, gstRate: 18, isService: true }],
  irp: { irn: '', ackNo: '', ackDt: '', signedQRCode: '' },
};

test('calculateGST splits intrastate tax and formats Indian rupee values and words', () => {
  const result = calculateGST('27', '27', invoice.items);
  assert.equal(result.isInterstate, false);
  assert.equal(result.cgst, 18000);
  assert.equal(result.sgst, 18000);
  assert.equal(result.igst, 0);
  assert.equal(result.grandTotal, 236000);
  assert.equal(formatINR(200600), '₹2,00,600.00');
  assert.equal(amountInWords(200600), 'Rupees Two Lakh Six Hundred Only');
});

test('calculateGST applies IGST across states and rounds each line to paise', () => {
  const result = calculateGST('27', '29', [
    { ...invoice.items[0], unitRate: 100.01, quantity: 1, gstRate: 5 },
  ]);
  assert.equal(result.cgst, 0);
  assert.equal(result.sgst, 0);
  assert.equal(result.igst, 5);
  assert.equal(result.grandTotal, 105);
});

test('validateGSTProfile and validateGSTInvoice reject malformed identifiers and HSN/SAC', () => {
  assert.deepEqual(validateGSTProfile(supplier), []);
  assert.ok(validateGSTProfile({ ...supplier, stateCode: '29' }).some((error) => error.includes('GSTIN state code')));
  const invalid = {
    ...invoice,
    items: [{ ...invoice.items[0], hsnSac: '12345' }],
  };
  assert.ok(validateGSTInvoice('INV20261117', invalid).some((error) => error.includes('HSN/SAC')));
  assert.ok(validateGSTInvoice('INV-2026-17', invoice).some((error) => error.includes('Invoice number')));
});
