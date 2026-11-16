export type GSTDocumentType = 'INV' | 'CRN' | 'DBN';

export interface GSTCompanyProfile {
  legalName: string;
  gstin: string;
  address: string;
  city: string;
  pinCode: string;
  stateCode: string;
  logoDataUrl: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  branch: string;
  terms: string;
  signatoryNote: string;
}

export interface GSTPartyDetails {
  legalName: string;
  address: string;
  city: string;
  pinCode: string;
  stateCode: string;
  gstin: string;
}

export interface GSTInvoiceItem {
  description: string;
  hsnSac: string;
  quantity: number;
  uom: string;
  unitRate: number;
  discount: number;
  gstRate: number;
  isService: boolean;
}

export interface GSTIrpDetails {
  irn: string;
  ackNo: string;
  ackDt: string;
  signedQRCode: string;
}

export interface GSTInvoiceDetails {
  documentType: GSTDocumentType;
  invoiceDate: string;
  placeOfSupplyCode: string;
  reverseCharge: boolean;
  billTo: GSTPartyDetails;
  shipTo: GSTPartyDetails;
  items: GSTInvoiceItem[];
  irp: GSTIrpDetails;
  supplierProfile?: GSTCompanyProfile;
}

export interface GSTCalculatedItem extends GSTInvoiceItem {
  taxableValue: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  total: number;
}

export interface GSTInvoiceTotals {
  items: GSTCalculatedItem[];
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  roundOff: number;
  grandTotal: number;
  isInterstate: boolean;
}

export const INDIAN_STATES: Array<{ code: string; name: string }> = [
  { code: '01', name: 'Jammu and Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '28', name: 'Andhra Pradesh (before division)' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' },
  { code: '97', name: 'Other Territory' },
];

export const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const HSN_SAC_PATTERN = /^(?:[0-9]{4}|[0-9]{6}|[0-9]{8})$/;
const INVOICE_NUMBER_PATTERN = /^[A-Z0-9]{1,16}$/;
const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export const GST_UQC_OPTIONS = [
  'BAG', 'BAL', 'BDL', 'BKL', 'BOU', 'BOX', 'BTL', 'BUN', 'CAN', 'CBM', 'CCM', 'CMS',
  'CMT', 'CTN', 'DOZ', 'DRM', 'GGK', 'GMS', 'GRS', 'HUR', 'KGS', 'KLR', 'KME', 'LTR',
  'MLT', 'MTR', 'NOS', 'OTH', 'PAC', 'PCS', 'PRS', 'QTL', 'ROL', 'SET', 'SQF', 'SQM',
  'SQY', 'TBS', 'THD', 'TON', 'TUB', 'UNT', 'YDS',
];

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) throw new Error('Invoice amount must be a finite number.');
  return INR_FORMATTER.format(amount);
}

export function getGSTStateCode(gstin: string): string {
  return gstin.trim().toUpperCase().slice(0, 2);
}

export function getStateName(stateCode: string): string {
  return INDIAN_STATES.find((state) => state.code === stateCode)?.name ?? 'Unknown state';
}

function toPaise(amount: number): number {
  return Math.round(amount * 100);
}

export function calculateGST(
  supplierStateCode: string,
  placeOfSupplyCode: string,
  items: GSTInvoiceItem[],
): GSTInvoiceTotals {
  if (!/^\d{2}$/.test(supplierStateCode) || !/^\d{2}$/.test(placeOfSupplyCode)) {
    throw new Error('Supplier state and place of supply must use two-digit state codes.');
  }
  const isInterstate = supplierStateCode !== placeOfSupplyCode;
  let taxablePaise = 0;
  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  const calculatedItems = items.map((item) => {
    const grossPaise = toPaise(item.quantity * item.unitRate);
    const discountPaise = toPaise(item.discount);
    const lineTaxablePaise = grossPaise - discountPaise;
    if (
      !Number.isSafeInteger(grossPaise) ||
      !Number.isSafeInteger(discountPaise) ||
      lineTaxablePaise < 0 ||
      !Number.isFinite(item.gstRate) ||
      item.gstRate < 0 ||
      item.gstRate > 100
    ) {
      throw new Error('Each line item needs a valid rate, discount, quantity, and GST rate.');
    }

    const lineTaxPaise = Math.round((lineTaxablePaise * item.gstRate) / 100);
    const lineCgstPaise = isInterstate ? 0 : Math.round(lineTaxPaise / 2);
    const lineSgstPaise = isInterstate ? 0 : lineTaxPaise - lineCgstPaise;
    const lineIgstPaise = isInterstate ? lineTaxPaise : 0;
    taxablePaise += lineTaxablePaise;
    cgstPaise += lineCgstPaise;
    sgstPaise += lineSgstPaise;
    igstPaise += lineIgstPaise;

    return {
      ...item,
      taxableValue: lineTaxablePaise / 100,
      cgstRate: isInterstate ? 0 : item.gstRate / 2,
      cgstAmount: lineCgstPaise / 100,
      sgstRate: isInterstate ? 0 : item.gstRate / 2,
      sgstAmount: lineSgstPaise / 100,
      igstRate: isInterstate ? item.gstRate : 0,
      igstAmount: lineIgstPaise / 100,
      total: (lineTaxablePaise + lineTaxPaise) / 100,
    };
  });

  const exactTotalPaise = taxablePaise + cgstPaise + sgstPaise + igstPaise;
  const roundedGrandPaise = Math.round(exactTotalPaise / 100) * 100;
  return {
    items: calculatedItems,
    taxableValue: taxablePaise / 100,
    cgst: cgstPaise / 100,
    sgst: sgstPaise / 100,
    igst: igstPaise / 100,
    roundOff: (roundedGrandPaise - exactTotalPaise) / 100,
    grandTotal: roundedGrandPaise / 100,
    isInterstate,
  };
}

const SMALL_NUMBER_WORDS = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS_WORDS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function underThousandToWords(value: number): string {
  const words: string[] = [];
  const hundreds = Math.floor(value / 100);
  const remainder = value % 100;
  if (hundreds) words.push(`${SMALL_NUMBER_WORDS[hundreds]} Hundred`);
  if (remainder < 20 && remainder > 0) words.push(SMALL_NUMBER_WORDS[remainder]);
  if (remainder >= 20) {
    const tens = TENS_WORDS[Math.floor(remainder / 10)];
    const ones = remainder % 10;
    words.push(ones ? `${tens} ${SMALL_NUMBER_WORDS[ones]}` : tens);
  }
  return words.join(' ');
}

export function integerToIndianWords(value: number): string {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('Amount in words requires a non-negative whole number.');
  }
  if (value === 0) return 'Zero';
  const scales: Array<[number, string]> = [
    [1e15, 'Padma'],
    [1e13, 'Neel'],
    [1e11, 'Kharab'],
    [1e9, 'Arab'],
    [1e7, 'Crore'],
    [1e5, 'Lakh'],
    [1e3, 'Thousand'],
  ];
  const words: string[] = [];
  let remainder = value;
  for (const [scale, label] of scales) {
    const group = Math.floor(remainder / scale);
    if (group > 0) {
      words.push(`${underThousandToWords(group)} ${label}`);
      remainder %= scale;
    }
  }
  if (remainder > 0) words.push(underThousandToWords(remainder));
  return words.join(' ');
}

export function amountInWords(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error('Amount in words requires a non-negative finite amount.');
  }
  const totalPaise = Math.round(amount * 100);
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;
  const rupeeWords = integerToIndianWords(rupees);
  const paiseWords = paise ? ` and Paise ${integerToIndianWords(paise)}` : '';
  return `Rupees ${rupeeWords}${paiseWords} Only`;
}

export function validateGSTProfile(profile: GSTCompanyProfile): string[] {
  const errors: string[] = [];
  const gstin = profile.gstin.trim().toUpperCase();
  if (!profile.legalName.trim()) errors.push('Supplier legal name is required.');
  if (!GSTIN_PATTERN.test(gstin)) errors.push('Supplier GSTIN must be a valid 15-character GSTIN.');
  if (!INDIAN_STATES.some((state) => state.code === profile.stateCode)) {
    errors.push('Select a valid supplier state.');
  }
  if (GSTIN_PATTERN.test(gstin) && getGSTStateCode(gstin) !== profile.stateCode) {
    errors.push('Supplier GSTIN state code must match the selected supplier state.');
  }
  if (!profile.address.trim()) errors.push('Supplier registered address is required.');
  if (!profile.city.trim()) errors.push('Supplier city is required.');
  if (!/^\d{6}$/.test(profile.pinCode)) errors.push('Supplier PIN code must contain six digits.');
  if (profile.ifsc.trim() && !IFSC_PATTERN.test(profile.ifsc.trim().toUpperCase())) {
    errors.push('Enter a valid IFSC code.');
  }
  if (
    profile.logoDataUrl &&
    (profile.logoDataUrl.length > 280_000 ||
      !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(profile.logoDataUrl))
  ) {
    errors.push('Company logo must be a PNG, JPEG, or WebP image smaller than 200 KB.');
  }
  return errors;
}

export function validateGSTInvoice(
  invoiceNumber: string,
  details: GSTInvoiceDetails,
): string[] {
  const errors: string[] = [];
  if (!INVOICE_NUMBER_PATTERN.test(invoiceNumber.trim().toUpperCase())) {
    errors.push('Invoice number must contain 1–16 letters or digits only.');
  }
  if (!['INV', 'CRN', 'DBN'].includes(details.documentType)) {
    errors.push('Select a valid invoice document type.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(details.invoiceDate) || Number.isNaN(Date.parse(details.invoiceDate))) {
    errors.push('Enter a valid invoice date.');
  }
  if (!INDIAN_STATES.some((state) => state.code === details.placeOfSupplyCode)) {
    errors.push('Select a valid place-of-supply state.');
  }
  if (!details.billTo.legalName.trim()) errors.push('Bill-to legal name is required.');
  if (!details.billTo.address.trim()) errors.push('Bill-to address is required.');
  if (!details.billTo.city.trim()) errors.push('Bill-to city is required.');
  if (!/^\d{6}$/.test(details.billTo.pinCode)) errors.push('Bill-to PIN code must contain six digits.');
  if (!INDIAN_STATES.some((state) => state.code === details.billTo.stateCode)) {
    errors.push('Select a valid bill-to state.');
  }
  if (details.billTo.gstin.trim() && !GSTIN_PATTERN.test(details.billTo.gstin.trim().toUpperCase())) {
    errors.push('Bill-to GSTIN must be a valid 15-character GSTIN, or blank for B2C.');
  }
  if (
    GSTIN_PATTERN.test(details.billTo.gstin.trim().toUpperCase()) &&
    getGSTStateCode(details.billTo.gstin) !== details.billTo.stateCode
  ) {
    errors.push('Bill-to GSTIN state code must match the selected bill-to state.');
  }
  if (details.shipTo.legalName.trim() || details.shipTo.address.trim() || details.shipTo.stateCode || details.shipTo.city.trim() || details.shipTo.pinCode.trim()) {
    if (!details.shipTo.legalName.trim()) errors.push('Ship-to legal name is required when ship-to details are provided.');
    if (!details.shipTo.address.trim()) errors.push('Ship-to address is required when ship-to details are provided.');
    if (!details.shipTo.city.trim()) errors.push('Ship-to city is required when ship-to details are provided.');
    if (!/^\d{6}$/.test(details.shipTo.pinCode)) errors.push('Ship-to PIN code must contain six digits.');
    if (!INDIAN_STATES.some((state) => state.code === details.shipTo.stateCode)) {
      errors.push('Select a valid ship-to state.');
    }
    if (details.shipTo.gstin.trim() && !GSTIN_PATTERN.test(details.shipTo.gstin.trim().toUpperCase())) {
      errors.push('Ship-to GSTIN must be a valid 15-character GSTIN, or blank for B2C.');
    }
    if (
      GSTIN_PATTERN.test(details.shipTo.gstin.trim().toUpperCase()) &&
      getGSTStateCode(details.shipTo.gstin) !== details.shipTo.stateCode
    ) {
      errors.push('Ship-to GSTIN state code must match the selected ship-to state.');
    }
  }
  if (details.items.length === 0) errors.push('Add at least one invoice line item.');
  details.items.forEach((item, index) => {
    const label = `Line ${index + 1}`;
    if (!item.description.trim()) errors.push(`${label}: description is required.`);
    if (!HSN_SAC_PATTERN.test(item.hsnSac.trim())) errors.push(`${label}: HSN/SAC must contain 4, 6, or 8 digits.`);
    if (!item.uom.trim()) errors.push(`${label}: unit of measure is required.`);
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) errors.push(`${label}: quantity must be greater than zero.`);
    if (!Number.isFinite(item.unitRate) || item.unitRate < 0) errors.push(`${label}: unit rate must be zero or more.`);
    if (!Number.isFinite(item.discount) || item.discount < 0 || item.discount > item.quantity * item.unitRate) {
      errors.push(`${label}: discount must be between zero and the line value.`);
    }
    if (!Number.isFinite(item.gstRate) || item.gstRate < 0 || item.gstRate > 100) {
      errors.push(`${label}: GST rate must be between 0 and 100 percent.`);
    }
  });
  const hasAnyIrpData = Object.values(details.irp).some((value) => value.trim());
  if (hasAnyIrpData) {
    if (!/^[A-Fa-f0-9]{64}$/.test(details.irp.irn)) errors.push('IRN must be a 64-character hexadecimal hash.');
    if (!details.irp.ackNo.trim()) errors.push('Acknowledgement number is required with IRP data.');
    if (!details.irp.ackDt.trim() || Number.isNaN(Date.parse(details.irp.ackDt))) {
      errors.push('A valid IRP acknowledgement date is required with IRP data.');
    }
    if (!details.irp.signedQRCode.trim()) errors.push('Signed QR code payload is required with IRP data.');
  }
  return errors;
}

export function toGstInv01(
  invoiceNumber: string,
  supplier: GSTCompanyProfile,
  details: GSTInvoiceDetails,
  totals: GSTInvoiceTotals,
) {
  const supplierGstin = supplier.gstin.toUpperCase();
  const buyerGstin = details.billTo.gstin.trim().toUpperCase();
  const invType = details.documentType;
  return {
    Version: '1.1',
    TranDtls: { TaxSch: 'GST', SupTyp: buyerGstin ? 'B2B' : 'B2C', RegRev: details.reverseCharge ? 'Y' : 'N', IgstOnIntra: 'N' },
    DocDtls: { Typ: invType, No: invoiceNumber, Dt: new Date(`${details.invoiceDate}T00:00:00`).toLocaleDateString('en-GB') },
    SellerDtls: {
      Gstin: supplierGstin,
      LglNm: supplier.legalName,
      Addr1: supplier.address,
      Loc: supplier.city,
      Pin: Number(supplier.pinCode),
      Stcd: supplier.stateCode,
    },
    BuyerDtls: {
      Gstin: buyerGstin || undefined,
      LglNm: details.billTo.legalName,
      Addr1: details.billTo.address,
      Loc: details.billTo.city,
      Pin: Number(details.billTo.pinCode),
      Pos: details.placeOfSupplyCode,
      Stcd: details.billTo.stateCode,
    },
    ...(details.shipTo.address
      ? {
          ShipDtls: {
            LglNm: details.shipTo.legalName,
            Addr1: details.shipTo.address,
            Loc: details.shipTo.city,
            Pin: Number(details.shipTo.pinCode),
            Stcd: details.shipTo.stateCode,
          },
        }
      : {}),
    ItemList: totals.items.map((item, index) => ({
      SlNo: String(index + 1),
      PrdDesc: item.description,
      IsServc: item.isService ? 'Y' : 'N',
      HsnCd: item.hsnSac,
      Qty: item.quantity,
      Unit: item.uom,
      UnitPrice: item.unitRate,
      Discount: item.discount,
      AssAmt: item.taxableValue,
      GstRt: item.gstRate,
      CgstAmt: item.cgstAmount,
      SgstAmt: item.sgstAmount,
      IgstAmt: item.igstAmount,
      TotItemVal: item.total,
    })),
    ValDtls: {
      AssVal: totals.taxableValue,
      CgstVal: totals.cgst,
      SgstVal: totals.sgst,
      IgstVal: totals.igst,
      RndOffAmt: totals.roundOff,
      TotInvVal: totals.grandTotal,
    },
  };
}
