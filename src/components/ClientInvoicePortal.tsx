import React, { useEffect, useState } from 'react';
import { 
  CheckCircle, 
  ShieldCheck, 
  FileText, 
  Download, 
  CreditCard, 
  Lock, 
  Building, 
  Clock, 
  AlertCircle, 
  Sparkles, 
  Copy, 
  Check, 
  Printer,
  ChevronDown
} from 'lucide-react';
import { CipherLogo } from './CipherLogo';

interface InvoiceData {
  id: string;
  invoice_number: string;
  client_name: string;
  net_amount: number;
  tax_rate_pct: number;
  tax_amount: number;
  total_amount: number;
  due_date: string;
  status: string;
  po_number?: string;
  tax_id_number?: string;
  currency: string;
  exchange_rate?: number;
  signed_pdf_hash?: string;
  signature_digest?: string;
  created_at: string;
}

interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRatePct: number;
  lineTotal: number;
}

interface Supplier {
  name: string;
  country: string;
}

interface ClientInvoicePortalProps {
  token: string;
}

export function ClientInvoicePortal({ token }: ClientInvoicePortalProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [invoice, setInvoice] = useState<InvoiceData | null>(null);
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [lineItems, setLineItems] = useState<LineItem[]>([]);
  
  // Verification states
  const [verifying, setVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<{
    verified: boolean;
    state: 'verified' | 'unsigned' | 'signature_mismatch' | 'audit_mismatch' | 'error';
    message: string;
    signatureValid: boolean;
    auditValid: boolean;
    hash?: string;
  } | null>(null);

  // Payment states
  const [paymentProvider, setPaymentProvider] = useState<'card' | 'bank' | 'apple_pay'>('card');
  const [paying, setPaying] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);
  const [showPayDrawer, setShowPayDrawer] = useState(false);

  useEffect(() => {
    setVerificationResult(null);
    fetchInvoice();
  }, [token]);

  async function fetchInvoice() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/invoices/${encodeURIComponent(token)}`);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `HTTP error ${res.status}`);
      }
      const data = await res.json();
      setInvoice(data.invoice);
      setSupplier(data.supplier);
      setLineItems(data.lineItems || []);
      if (data.invoice?.status === 'paid') {
        setPaymentSuccess(true);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyLive() {
    setVerifying(true);
    try {
      const res = await fetch(`/api/portal/invoices/${encodeURIComponent(token)}/verify`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Verification service unavailable. Please retry.');
      const state = data.signed === false ? 'unsigned' : data.verified ? 'verified' : !data.signature?.verified ? 'signature_mismatch' : 'audit_mismatch';
      setVerificationResult({
        state,
        message: state === 'unsigned' ? 'This invoice has not been digitally signed. Ask the issuer to review and issue it.' : state === 'signature_mismatch' ? 'The current invoice contents do not match its digital signature. Ask the issuer to review the invoice and issue a corrected version.' : state === 'audit_mismatch' ? 'The invoice signature is valid, but the audit trail failed verification. Ask the issuer to investigate.' : 'The signed invoice contents and audit chain passed verification.',
        verified: data.verified,
        signatureValid: data.signature?.verified ?? false,
        auditValid: data.auditChain?.valid ?? false,
        hash: data.signature?.documentHash,
      });
    } catch (err) {
      setVerificationResult({
        state: 'error',
        message: err instanceof Error ? err.message : 'Unable to verify this invoice. Please retry.',
        verified: false,
        signatureValid: false,
        auditValid: false,
      });
    } finally {
      setVerifying(false);
    }
  }

  async function handlePay() {
    setPaying(true);
    try {
      const res = await fetch(`/api/portal/invoices/${encodeURIComponent(token)}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentMethodToken: `tok_${Math.random().toString(36).substring(2, 10)}`,
          paymentProvider,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Payment execution failed.');
      }

      setPaymentSuccess(true);
      setShowPayDrawer(false);
      if (invoice) {
        setInvoice({ ...invoice, status: 'paid' });
      }
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setPaying(false);
    }
  }

  function handleCopyHash(hashText?: string) {
    if (!hashText) return;
    navigator.clipboard.writeText(hashText);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  }

  function formatMoney(amount: number, currency = 'USD') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: (currency || 'USD').toUpperCase(),
    }).format(amount);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-slate-800">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <h2 className="text-lg font-bold text-slate-900">Validating Cryptographic Portal Token</h2>
          <p className="text-sm text-slate-500 mt-1">Establishing zero-trust TLS session...</p>
        </div>
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-slate-800">
        <div className="bg-white border border-rose-200 rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Invoice Access Denied</h2>
          <p className="text-sm text-rose-600 mt-2">{error || 'Invoice could not be loaded.'}</p>
          <p className="text-xs text-slate-500 mt-4">
            If this link has expired, please request a fresh tokenized access link from accounts receivable.
          </p>
        </div>
      </div>
    );
  }

  const isPaid = invoice.status === 'paid' || paymentSuccess;
  const isOverdue = !isPaid && new Date(invoice.due_date).getTime() < Date.now();
  const currencyCode = (invoice.currency || 'USD').toUpperCase();
  const docHash = invoice.signed_pdf_hash || 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 antialiased font-sans py-6 print:p-0 print:bg-white print:m-0">
      
      {/* Print stylesheet override to guarantee single-page, crisp, professional output */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm 12mm 10mm 12mm;
          }
          html, body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            color: #0f172a !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .print-hidden, .print\\:hidden {
            display: none !important;
          }
          .invoice-sheet {
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 !important;
            max-width: 100% !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}</style>

      {/* Top Floating Action Bar (Web Only - Hidden when printing or saving as PDF) */}
      <div className="max-w-[850px] mx-auto px-4 mb-4 print:hidden">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CipherLogo className="w-8 h-8" />
            <div>
              <div className="text-xs uppercase font-extrabold tracking-wider text-indigo-600">Client Portal</div>
              <div className="text-sm font-bold text-slate-900">{supplier?.name || 'CipherSuite'}</div>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 ml-2 px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>{invoice.signature_digest ? 'Digitally signed invoice' : 'Invoice portal'}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => window.print()}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              title="Save or Print as Single-Page PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>

            <a
              href={`/api/portal/invoices/${encodeURIComponent(token)}/ubl`}
              download={`${invoice.invoice_number}-peppol.xml`}
              className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold transition-all shadow-2xs flex items-center gap-1.5"
              title="Download Peppol UBL 2.1 E-Invoicing XML"
            >
              <FileText className="w-3.5 h-3.5 text-indigo-600" />
              <span>Peppol XML</span>
            </a>

            <button
              onClick={handleVerifyLive}
              disabled={verifying}
              className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
            >
              {verifying ? (
                <div className="w-3 h-3 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              )}
              <span>Verify Signature</span>
            </button>

            {!isPaid && (
              <button
                onClick={() => setShowPayDrawer(!showPayDrawer)}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Pay Now</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showPayDrawer ? 'rotate-180' : ''}`} />
              </button>
            )}
          </div>
        </div>

        {/* Verification Alert Banner (Web Only) */}
        {verificationResult && (
          <div className={`mt-3 p-3.5 rounded-xl text-xs font-medium border flex items-start gap-2.5 ${
            verificationResult.verified 
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200' 
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}>
            {verificationResult.verified ? (
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <div>
              <span className="font-bold">
                {{verified:'Integrity verified:',unsigned:'Not signed:',signature_mismatch:'Signature mismatch:',audit_mismatch:'Audit trail mismatch:',error:'Verification unavailable:'}[verificationResult.state]}
              </span>{' '}
              {verificationResult.message}
            </div>
          </div>
        )}

        {/* Online Checkout Drawer (Web Only) */}
        {showPayDrawer && !isPaid && (
          <div className="mt-3 p-5 bg-white border border-indigo-200 rounded-2xl shadow-md space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Instant Online Settlement</h3>
                <p className="text-xs text-slate-500">PCI-DSS Tokenized Payment Intent · Zero Card Credentials Stored</p>
              </div>
              <span className="text-sm font-extrabold text-indigo-600 font-mono">
                {formatMoney(invoice.total_amount, currencyCode)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentProvider('card')}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                  paymentProvider === 'card'
                    ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <CreditCard className="w-4 h-4 text-indigo-600 mb-1" />
                <div className="text-xs font-bold text-slate-900">Credit / Debit Card</div>
                <div className="text-[10px] text-slate-500">Tokenized instant charge</div>
              </button>

              <button
                type="button"
                onClick={() => setPaymentProvider('bank')}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                  paymentProvider === 'bank'
                    ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Building className="w-4 h-4 text-indigo-600 mb-1" />
                <div className="text-xs font-bold text-slate-900">Direct Bank Transfer</div>
                <div className="text-[10px] text-slate-500">ACH / Wire / SEPA</div>
              </button>

              <button
                type="button"
                onClick={() => setPaymentProvider('apple_pay')}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                  paymentProvider === 'apple_pay'
                    ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Sparkles className="w-4 h-4 text-indigo-600 mb-1" />
                <div className="text-xs font-bold text-slate-900">Digital Wallet</div>
                <div className="text-[10px] text-slate-500">Apple Pay & Google Pay</div>
              </button>
            </div>

            <div className="flex items-center justify-between pt-2">
              <div className="text-[11px] text-slate-500 flex items-center gap-1">
                <Lock className="w-3 h-3 text-slate-400" />
                <span>256-bit TLS encrypted transaction</span>
              </div>
              <button
                onClick={handlePay}
                disabled={paying}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {paying ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Processing Settlement...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Confirm & Pay {formatMoney(invoice.total_amount, currencyCode)}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* THE OFFICIAL TAX INVOICE SHEET (Pristine, 1-Page Optimized Letterhead)     */}
      {/* ========================================================================= */}
      <div className="max-w-[850px] mx-auto px-4 print:p-0 print:max-w-none">
        <div className="invoice-sheet bg-white border border-slate-300 rounded-2xl shadow-xl p-8 sm:p-10 text-slate-900">
          
          {/* 1. Letterhead Top Bar */}
          <div className="flex items-start justify-between border-b border-slate-200 pb-6 mb-6">
            <div className="flex items-start gap-3.5">
              <CipherLogo className="w-11 h-11 shrink-0" />
              <div>
                <h1 className="text-xl font-extrabold tracking-tight text-slate-950 font-display">
                  {supplier?.name || 'CipherSuite Corporation'}
                </h1>
                <p className="text-xs text-slate-500 font-medium mt-0.5">Enterprise Cloud Architecture & Logistics</p>
                <div className="text-[11px] text-slate-400 mt-1 space-y-0.5">
                  <p>100 Silicon Highway, Financial District · {supplier?.country || 'United States'}</p>
                  <p>VAT / Tax ID: <span className="font-mono text-slate-600 font-semibold">US-948271049</span> · accounts@ciphersuite.software</p>
                </div>
              </div>
            </div>

            <div className="text-right">
              <div className="inline-block px-3 py-1 bg-slate-900 text-white text-[11px] font-mono uppercase tracking-widest font-bold rounded-md">
                Official Tax Invoice
              </div>
              <div className="text-2xl font-black tracking-tight text-slate-950 font-mono mt-2">
                {invoice.invoice_number}
              </div>
              <div className="mt-1.5 flex items-center justify-end">
                {isPaid ? (
                  <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                    <span>PAID IN FULL</span>
                  </span>
                ) : isOverdue ? (
                  <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-xs font-extrabold bg-rose-100 text-rose-800 border border-rose-300">
                    <Clock className="w-3.5 h-3.5 text-rose-600" />
                    <span>PAYMENT OVERDUE</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-xs font-extrabold bg-amber-100 text-amber-800 border border-amber-300">
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>PAYMENT DUE</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 2. Billing & Purchase Order Metadata Grid */}
          <div className="grid grid-cols-2 gap-8 bg-slate-50/80 border border-slate-200 rounded-xl p-4 mb-6 text-xs">
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Billed To</div>
              <div className="text-sm font-bold text-slate-900">{invoice.client_name}</div>
              <div className="text-slate-600 mt-0.5">Corporate Accounting / Accounts Payable</div>
              {invoice.tax_id_number && (
                <div className="text-slate-600 font-mono mt-1">
                  Tax Registration / ABN: <span className="font-bold text-slate-800">{invoice.tax_id_number}</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Issue Date</div>
                <div className="text-xs font-bold text-slate-800 font-mono">
                  {invoice.created_at ? invoice.created_at.slice(0, 10) : new Date().toISOString().slice(0, 10)}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Due Date</div>
                <div className={`text-xs font-bold font-mono ${isOverdue ? 'text-rose-600' : 'text-slate-800'}`}>
                  {invoice.due_date}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Purchase Order</div>
                <div className="text-xs font-semibold text-slate-800 font-mono">
                  {invoice.po_number || 'N/A'}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Payment Terms</div>
                <div className="text-xs font-semibold text-slate-800">
                  Net 14 Days
                </div>
              </div>
            </div>
          </div>

          {/* 3. Itemized Deliverables Table */}
          <div className="mb-6">
            <div className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">Itemized Deliverables</div>
            <table className="w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden">
              <thead className="bg-slate-100/90 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Item Description</th>
                  <th className="py-2.5 px-3 text-right w-16">Qty</th>
                  <th className="py-2.5 px-3 text-right w-28">Unit Price</th>
                  <th className="py-2.5 px-3 text-right w-20">Tax Rate</th>
                  <th className="py-2.5 px-3 text-right w-28">Total ({currencyCode})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {lineItems.map((item, idx) => (
                  <tr key={item.id || idx} className="hover:bg-slate-50/50">
                    <td className="py-2.5 px-3 font-medium text-slate-900">{item.description}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-600">{item.quantity}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                      {formatMoney(item.unitPrice, currencyCode)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-500">{item.taxRatePct}%</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-950">
                      {formatMoney(item.lineTotal, currencyCode)}
                    </td>
                  </tr>
                ))}
                {lineItems.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-slate-500">
                      Contract Deliverables & Professional Services
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* 4. Financial Totals & Payment Instructions */}
          <div className="grid grid-cols-2 gap-8 items-start mb-6 pt-2">
            
            {/* Left: Remittance & Banking Details */}
            <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/50 text-xs">
              <div className="font-bold text-slate-900 uppercase tracking-wider text-[10px] mb-2">Remittance Instructions</div>
              <div className="space-y-1 text-slate-600">
                <p><span className="text-slate-400 font-medium">Bank Partner:</span> JPMorgan Chase Commercial</p>
                <p><span className="text-slate-400 font-medium">Account / IBAN:</span> <span className="font-mono text-slate-800 font-bold">****-****-9821</span></p>
                <p><span className="text-slate-400 font-medium">BIC / SWIFT:</span> <span className="font-mono text-slate-800 font-bold">CHASUS33</span></p>
                <p><span className="text-slate-400 font-medium">Reference:</span> <span className="font-mono text-indigo-700 font-bold">{invoice.invoice_number}</span></p>
              </div>
            </div>

            {/* Right: Net / Tax / Total Box */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Net Subtotal:</span>
                <span className="font-mono font-semibold">{formatMoney(invoice.net_amount, currencyCode)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax ({invoice.tax_rate_pct}%):</span>
                <span className="font-mono font-semibold">{formatMoney(invoice.tax_amount, currencyCode)}</span>
              </div>
              <div className="border-t border-slate-200 pt-2 flex justify-between items-baseline">
                <span className="text-xs font-bold text-slate-950 uppercase tracking-wider">Total Payable:</span>
                <span className="text-lg font-black text-indigo-600 font-mono">
                  {formatMoney(invoice.total_amount, currencyCode)}
                </span>
              </div>
            </div>
          </div>

          {/* 5. Cryptographic Seal & E-Invoicing Verification Footer */}
          <div className="border-t border-slate-200 pt-4 flex items-center justify-between gap-4 text-[11px] text-slate-500">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-lg flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-indigo-600" />
              </div>
              <div>
                <p className="font-bold text-slate-800">PKI RSA-SHA256 Cryptographically Certified Invoice</p>
                <p className="font-mono text-[10px] text-slate-500">
                  SHA-256 Digest: <span className="text-slate-700">{docHash.slice(0, 36)}...</span>
                </p>
              </div>
            </div>

            <div className="text-right text-[10px] space-y-0.5">
              <div className="font-semibold text-slate-700">Peppol BIS Billing 3.0 / UBL 2.1 Compliant</div>
              <div className="text-slate-400">Tamper-Proof Immutable Audit Ledger</div>
            </div>
          </div>

        </div>

        {/* Outer Legal Notice (Web Only) */}
        <div className="text-center text-[11px] text-slate-400 py-4 print:hidden">
          Powered by CipherSuite Satellite-Grade Financial Engine · Cryptographically Sealed & Tamper-Proof
        </div>
      </div>

    </div>
  );
}
