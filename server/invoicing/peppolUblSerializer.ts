/**
 * Peppol BIS Billing 3.0 (OASIS UBL 2.1) E-Invoicing Serializer
 * Generates compliant XML electronic invoices to eliminate Business Email Compromise (BEC).
 */

export interface PeppolInvoiceData {
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  currency: string;
  poNumber?: string;
  supplier: {
    name: string;
    taxId?: string;
    street?: string;
    city?: string;
    countryCode?: string;
    electronicAddress?: string;
  };
  customer: {
    name: string;
    taxId?: string;
    street?: string;
    city?: string;
    countryCode?: string;
    electronicAddress?: string;
    contactEmail?: string;
  };
  lineItems: Array<{
    id: string | number;
    description: string;
    quantity: number;
    unitPrice: number;
    taxRatePct: number;
    lineTotal: number;
  }>;
  netAmount: number;
  taxAmount: number;
  totalAmount: number;
}

function escapeXml(unsafe: string | number | undefined | null): string {
  if (unsafe === undefined || unsafe === null) return '';
  return String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generatePeppolUblXml(data: PeppolInvoiceData): string {
  const currency = escapeXml(data.currency.toUpperCase());
  const supplierCountry = escapeXml(data.supplier.countryCode || 'US');
  const customerCountry = escapeXml(data.customer.countryCode || 'US');

  const linesXml = data.lineItems
    .map((item, idx) => {
      const lineNet = (item.quantity * item.unitPrice).toFixed(2);
      return `    <cac:InvoiceLine>
      <cbc:ID>${escapeXml(idx + 1)}</cbc:ID>
      <cbc:InvoicedQuantity unitCode="EA">${escapeXml(item.quantity)}</cbc:InvoicedQuantity>
      <cbc:LineExtensionAmount currencyID="${currency}">${lineNet}</cbc:LineExtensionAmount>
      <cac:Item>
        <cbc:Description>${escapeXml(item.description)}</cbc:Description>
        <cbc:Name>${escapeXml(item.description)}</cbc:Name>
        <cac:ClassifiedTaxCategory>
          <cbc:ID>${item.taxRatePct > 0 ? 'S' : 'Z'}</cbc:ID>
          <cbc:Percent>${escapeXml(item.taxRatePct.toFixed(2))}</cbc:Percent>
          <cac:TaxScheme>
            <cbc:ID>VAT</cbc:ID>
          </cac:TaxScheme>
        </cac:ClassifiedTaxCategory>
      </cac:Item>
      <cac:Price>
        <cbc:PriceAmount currencyID="${currency}">${escapeXml(item.unitPrice.toFixed(2))}</cbc:PriceAmount>
      </cac:Price>
    </cac:InvoiceLine>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
  xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
  xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>
  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>
  <cbc:ID>${escapeXml(data.invoiceNumber)}</cbc:ID>
  <cbc:IssueDate>${escapeXml(data.issueDate)}</cbc:IssueDate>
  <cbc:DueDate>${escapeXml(data.dueDate)}</cbc:DueDate>
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>${currency}</cbc:DocumentCurrencyCode>
  ${data.poNumber ? `<cac:OrderReference><cbc:ID>${escapeXml(data.poNumber)}</cbc:ID></cac:OrderReference>` : ''}
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cbc:EndpointID schemeID="0151">${escapeXml(data.supplier.electronicAddress || data.supplier.taxId || 'EM-SUPPLIER')}</cbc:EndpointID>
      <cac:PartyName>
        <cbc:Name>${escapeXml(data.supplier.name)}</cbc:Name>
      </cac:PartyName>
      <cac:PostalAddress>
        <cbc:StreetName>${escapeXml(data.supplier.street || 'Corporate Way')}</cbc:StreetName>
        <cbc:CityName>${escapeXml(data.supplier.city || 'Metro City')}</cbc:CityName>
        <cac:Country>
          <cbc:IdentificationCode>${supplierCountry}</cbc:IdentificationCode>
        </cac:Country>
      </cac:PostalAddress>
      <cac:PartyTaxScheme>
        <cbc:CompanyID>${escapeXml(data.supplier.taxId || 'TAX-NOT-PROVIDED')}</cbc:CompanyID>
        <cac:TaxScheme>
          <cbc:ID>VAT</cbc:ID>
        </cac:TaxScheme>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(data.supplier.name)}</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cbc:EndpointID schemeID="0151">${escapeXml(data.customer.electronicAddress || data.customer.taxId || 'EM-CUSTOMER')}</cbc:EndpointID>
      <cac:PartyName>
        <cbc:Name>${escapeXml(data.customer.name)}</cbc:Name>
      </cac:PartyName>
      <cac:PostalAddress>
        <cbc:StreetName>${escapeXml(data.customer.street || 'Client Blvd')}</cbc:StreetName>
        <cbc:CityName>${escapeXml(data.customer.city || 'Commercial Hub')}</cbc:CityName>
        <cac:Country>
          <cbc:IdentificationCode>${customerCountry}</cbc:IdentificationCode>
        </cac:Country>
      </cac:PostalAddress>
      ${
        data.customer.taxId
          ? `<cac:PartyTaxScheme>
        <cbc:CompanyID>${escapeXml(data.customer.taxId)}</cbc:CompanyID>
        <cac:TaxScheme>
          <cbc:ID>VAT</cbc:ID>
        </cac:TaxScheme>
      </cac:PartyTaxScheme>`
          : ''
      }
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(data.customer.name)}</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:PaymentMeans>
    <cbc:PaymentMeansCode>30</cbc:PaymentMeansCode>
    <cbc:PaymentID>${escapeXml(data.invoiceNumber)}</cbc:PaymentID>
  </cac:PaymentMeans>
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="${currency}">${escapeXml(data.taxAmount.toFixed(2))}</cbc:TaxAmount>
    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="${currency}">${escapeXml(data.netAmount.toFixed(2))}</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="${currency}">${escapeXml(data.taxAmount.toFixed(2))}</cbc:TaxAmount>
      <cac:TaxCategory>
        <cbc:ID>S</cbc:ID>
        <cbc:Percent>${data.netAmount > 0 ? escapeXml(((data.taxAmount / data.netAmount) * 100).toFixed(2)) : '0.00'}</cbc:Percent>
        <cac:TaxScheme>
          <cbc:ID>VAT</cbc:ID>
        </cac:TaxScheme>
      </cac:TaxCategory>
    </cac:TaxSubtotal>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="${currency}">${escapeXml(data.netAmount.toFixed(2))}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="${currency}">${escapeXml(data.netAmount.toFixed(2))}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="${currency}">${escapeXml(data.totalAmount.toFixed(2))}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="${currency}">${escapeXml(data.totalAmount.toFixed(2))}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
${linesXml}
</Invoice>`;
}
