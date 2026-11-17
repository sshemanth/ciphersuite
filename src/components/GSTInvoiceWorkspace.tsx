import { Download, FileText, Plus, Printer, RefreshCw, Save, Settings, Sparkles, Trash2, X } from 'lucide-react';
import QRCode from 'qrcode';
import { ChangeEvent, type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiRequest } from '../utils/apiClient';
import {
  amountInWords,
  calculateGST,
  formatINR,
  getStateName,
  INDIAN_STATES,
  type GSTCompanyProfile,
  type GSTDocumentType,
  type GSTInvoiceDetails,
  type GSTInvoiceItem,
  GST_UQC_OPTIONS,
  toGstInv01,
  validateGSTInvoice,
  validateGSTProfile,
} from '../utils/gstInvoice';

export interface GSTInvoiceRecord {
  id: string;
  invoice_number: string;
  client_name: string;
  net_amount: number;
  tax_rate_pct: number;
  due_date: string;
  status: string;
}

interface GSTInvoiceWorkspaceProps {
  open: boolean;
  invoice: GSTInvoiceRecord | null;
  companyName: string;
  isAdmin: boolean;
  onClose: () => void;
  onSaved: () => void;
}

type ViewMode = 'invoice' | 'profile' | 'preview';
type PartyKey = 'billTo' | 'shipTo';

const EMPTY_PROFILE: GSTCompanyProfile = {
  legalName: '',
  gstin: '',
  address: '',
  city: '',
  pinCode: '',
  stateCode: '',
  logoDataUrl: '',
  bankName: '',
  accountNumber: '',
  ifsc: '',
  branch: '',
  terms: '',
  signatoryNote: '',
};

function createDefaultDetails(invoice: GSTInvoiceRecord): GSTInvoiceDetails {
  return {
    documentType: 'INV',
    invoiceDate: new Date().toISOString().slice(0, 10),
    placeOfSupplyCode: '',
    reverseCharge: false,
    billTo: {
      legalName: invoice.client_name,
      address: '',
      city: '',
      pinCode: '',
      stateCode: '',
      gstin: '',
    },
    shipTo: { legalName: '', address: '', city: '', pinCode: '', stateCode: '', gstin: '' },
    items: [
      {
        description: '',
        hsnSac: '',
        quantity: 1,
        uom: 'NOS',
        unitRate: Number(invoice.net_amount) || 0,
        discount: 0,
        gstRate: 18,
        isService: true,
      },
    ],
    irp: { irn: '', ackNo: '', ackDt: '', signedQRCode: '' },
  };
}

function fieldClass(extra = '') {
  return `w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 ${extra}`;
}

function InputField({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  required = false,
  maxLength,
  max,
  step,
  min,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
  maxLength?: number;
  max?: string;
  step?: string;
  min?: string;
}) {
  return (
    <label className="block min-w-0 space-y-1">
      <span className="block text-xs font-semibold text-slate-700">
        {label}{required && <span className="text-red-700"> *</span>}
      </span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required={required}
        maxLength={maxLength}
        max={max}
        step={step}
        min={min}
        className={fieldClass()}
      />
    </label>
  );
}

function SelectState({
  label,
  value,
  onChange,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <label className="block min-w-0 space-y-1">
      <span className="block text-xs font-semibold text-slate-700">
        {label}{required && <span className="text-red-700"> *</span>}
      </span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className={fieldClass()} required={required}>
        <option value="">Select state</option>
        {INDIAN_STATES.map((state) => (
          <option key={state.code} value={state.code}>{state.code} — {state.name}</option>
        ))}
      </select>
    </label>
  );
}

function SelectValue({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <label className="block min-w-0 space-y-1">
      <span className="block text-xs font-semibold text-slate-700">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className={fieldClass()}>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );
}

export function GSTInvoiceWorkspace({
  open,
  invoice,
  companyName,
  isAdmin,
  onClose,
  onSaved,
}: GSTInvoiceWorkspaceProps) {
  const [mode, setMode] = useState<ViewMode>('invoice');
  const [profile, setProfile] = useState<GSTCompanyProfile>(EMPTY_PROFILE);
  const [details, setDetails] = useState<GSTInvoiceDetails | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!open || !invoice) return;
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const [profileResult, detailsResult] = await Promise.allSettled([
        apiRequest<{ profile: GSTCompanyProfile | null }>('/api/finance/gst-profile'),
        apiRequest<{ details: GSTInvoiceDetails | null }>(
          `/api/finance/invoices/${encodeURIComponent(invoice.id)}/gst-details`,
        ),
      ]);

      const savedProfile =
        profileResult.status === 'fulfilled' ? profileResult.value.profile : null;
      const loadedDetails =
        detailsResult.status === 'fulfilled' && detailsResult.value.details
          ? detailsResult.value.details
          : createDefaultDetails(invoice);

      setProfile(
        savedProfile ?? {
          ...EMPTY_PROFILE,
          legalName: companyName || invoice.client_name || '',
        },
      );
      setDetails(loadedDetails);
      setInvoiceNumber(invoice.invoice_number);

      // Default to invoice mode so the user immediately sees and can work with their invoice
      setMode('invoice');
    } catch {
      setProfile((current) => (current.legalName ? current : { ...EMPTY_PROFILE, legalName: companyName || invoice.client_name || '' }));
      setDetails((current) => current ?? createDefaultDetails(invoice));
    } finally {
      setLoading(false);
    }
  }, [open, invoice, companyName]);

  useEffect(() => {
    if (open && invoice) {
      void loadData();
    }
  }, [open, invoice, loadData]);

  useEffect(() => {
    let active = true;
    if (!details?.irp.signedQRCode) {
      setQrDataUrl(null);
      return () => {
        active = false;
      };
    }
    void QRCode.toDataURL(details.irp.signedQRCode, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 176,
    })
      .then((dataUrl: string) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch((qrError: unknown) => {
        if (active) setError(`Could not render the IRP-signed QR code: ${(qrError as Error).message}`);
      });
    return () => {
      active = false;
    };
  }, [details?.irp.signedQRCode]);

  const totals = useMemo(() => {
    if (!details || !profile.stateCode || !details.placeOfSupplyCode) return null;
    try {
      return calculateGST(profile.stateCode, details.placeOfSupplyCode, details.items);
    } catch {
      return null;
    }
  }, [details, profile.stateCode]);

  if (!open || !invoice) return null;

  const updateDetails = (patch: Partial<GSTInvoiceDetails>) => {
    setDetails((current) => current ? { ...current, ...patch } : current);
  };

  const updateParty = (party: PartyKey, patch: Partial<GSTInvoiceDetails[PartyKey]>) => {
    setDetails((current) => current ? { ...current, [party]: { ...current[party], ...patch } } : current);
  };

  const updateItem = (index: number, patch: Partial<GSTInvoiceItem>) => {
    setDetails((current) => {
      if (!current) return current;
      return {
        ...current,
        items: current.items.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item),
      };
    });
  };

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    const errors = validateGSTProfile(profile);
    if (errors.length) {
      setError(errors.join(' '));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await apiRequest<{ profile: GSTCompanyProfile }>('/api/finance/gst-profile', {
        method: 'PUT',
        body: JSON.stringify({ profile }),
      });
      setProfile(response.profile);
      setNotice('Company GST profile saved.');
      setMode('invoice');
    } catch (saveError) {
      const msg = (saveError as Error).message || 'Failed to save company GST profile.';
      setError(msg === 'Load failed' ? 'Could not reach server. Please check your network connection.' : msg);
    } finally {
      setSaving(false);
    }
  };

  const saveInvoice = async (event: FormEvent) => {
    event.preventDefault();
    if (!details) return;
    const errors = [
      ...(profile.gstin ? validateGSTProfile(profile) : []),
      ...validateGSTInvoice(invoiceNumber, details),
    ];
    if (errors.length) {
      setError(errors.join(' '));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await apiRequest<{ details: GSTInvoiceDetails }>(
        `/api/finance/invoices/${encodeURIComponent(invoice.id)}/gst-details`,
        {
          method: 'PUT',
          body: JSON.stringify({ invoiceNumber: invoiceNumber.trim().toUpperCase(), details }),
        },
      );
      setDetails(response.details);
      setInvoiceNumber(invoiceNumber.trim().toUpperCase());
      setNotice('GST invoice saved. No IRP submission has been made.');
      onSaved();
      setMode('preview');
    } catch (saveError) {
      const msg = (saveError as Error).message || 'Failed to save GST invoice.';
      setError(msg === 'Load failed' ? 'Could not reach server. Please check your network connection.' : msg);
    } finally {
      setSaving(false);
    }
  };

  const downloadInv01 = () => {
    if (!details || !totals) return;
    const payload = toGstInv01(invoiceNumber, details.supplierProfile ?? profile, details, totals);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${invoiceNumber}-gst-inv-01.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleLogoUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 200 * 1024) {
      setError('Choose a PNG, JPEG, or WebP logo smaller than 200 KB.');
      return;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read the logo file.'));
      reader.onerror = () => reject(new Error('Could not read the logo file.'));
      reader.readAsDataURL(file);
    }).catch((readError: unknown) => {
      setError((readError as Error).message);
      return '';
    });
    if (dataUrl) setProfile((current) => ({ ...current, logoDataUrl: dataUrl }));
  };

  const fillGstDemo = () => {
    setProfile({
      legalName: profile.legalName || companyName || 'Enterprise Solutions Pvt Ltd',
      gstin: '29ABCDE1234F1Z5',
      stateCode: '29',
      city: 'Bengaluru',
      pinCode: '560001',
      address: '100 MG Road, Tech Park, Indiranagar',
      logoDataUrl: profile.logoDataUrl || '',
      bankName: 'HDFC Bank Ltd',
      accountNumber: '50200012345678',
      ifsc: 'HDFC0001234',
      branch: 'MG Road Branch',
      terms: 'Payment due within 30 days of invoice date. All disputes subject to local jurisdiction.',
      signatoryNote: 'Digitally signed by the authorized signatory',
    });
    setNotice('Populated demo Indian GST profile values.');
  };

  const docTitle: Record<GSTDocumentType, string> = {
    INV: 'TAX INVOICE',
    CRN: 'CREDIT NOTE',
    DBN: 'DEBIT NOTE',
  };

  if (!open || !invoice) return null;

  return createPortal(
    <div
      className="gst-workspace fixed inset-0 z-[100] overflow-y-auto bg-slate-950/70 backdrop-blur-xs px-3 sm:px-6 pt-6 sm:pt-10 pb-16 flex justify-center items-start"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gst-workspace-title"
      onClick={onClose}
    >
      <div
        className={`gst-workspace-shell relative z-10 mx-auto w-full ${mode === 'preview' ? 'max-w-[240mm]' : 'max-w-5xl'} max-h-[calc(100vh-5rem)] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-auto`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="gst-ui-chrome shrink-0 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 sm:px-6 py-4 shadow-xs">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-800 shadow-2xs">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="gst-workspace-title" className="font-display text-base sm:text-lg font-bold text-slate-950 truncate">
                {mode === 'profile' ? 'Company GST profile' : mode === 'preview' ? 'GST invoice preview' : 'GST invoice details'}
              </h2>
              <p className="text-xs text-slate-600 font-medium truncate">{invoice.invoice_number} · IRP submission is not enabled</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {mode === 'invoice' && (
              <button
                type="button"
                onClick={() => setMode('profile')}
                disabled={!isAdmin}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 transition-colors shadow-2xs"
                title={isAdmin ? 'Edit the reusable company GST profile' : 'Only an administrator can edit the company GST profile'}
              >
                <Settings className="h-4 w-4" aria-hidden="true" /> Supplier profile
              </button>
            )}
            {mode === 'preview' && (
              <>
                <button
                  type="button"
                  onClick={downloadInv01}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors shadow-2xs"
                >
                  <Download className="h-4 w-4" aria-hidden="true" /> INV-01 JSON
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 px-3 text-xs font-semibold text-white transition-colors shadow-2xs"
                >
                  <Printer className="h-4 w-4" aria-hidden="true" /> Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => setMode('invoice')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors shadow-2xs"
                >
                  Edit
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close GST invoice editor"
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-950 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto bg-slate-50 min-h-0">
        {error && (
          <div role="alert" className="gst-ui-chrome mx-5 sm:mx-6 mt-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 shadow-2xs">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadData()}
              className="ml-3 inline-flex items-center gap-1 text-xs font-bold underline hover:text-red-950 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </button>
          </div>
        )}
        {notice && <div className="gst-ui-chrome mx-5 sm:mx-6 mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 shadow-2xs">{notice}</div>}

        {loading || !details ? (
          <div className="gst-ui-chrome p-10 text-center text-sm text-slate-600">{loading ? 'Loading company GST profile and invoice…' : 'Invoice data is unavailable.'}</div>
        ) : mode === 'profile' ? (
          <form onSubmit={(event) => void saveProfile(event)} className="gst-ui-chrome space-y-5 p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
              <span>This company-wide profile is saved and reused for new GST invoices. The saved supplier details are also snapshotted onto each invoice.</span>
              <button
                type="button"
                onClick={fillGstDemo}
                className="inline-flex items-center gap-1 rounded-md bg-amber-200/90 hover:bg-amber-300 px-2.5 py-1 text-xs font-bold text-amber-950 transition-colors cursor-pointer shrink-0"
              >
                <Sparkles className="h-3 w-3" /> Fill Demo GSTIN
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField label="Legal name" value={profile.legalName} required onChange={(legalName) => setProfile((current) => ({ ...current, legalName }))} />
              <InputField label="GSTIN (15 characters)" value={profile.gstin} required maxLength={15} onChange={(gstin) => setProfile((current) => ({ ...current, gstin: gstin.toUpperCase() }))} />
              <SelectState label="Registered state" value={profile.stateCode} required onChange={(stateCode) => setProfile((current) => ({ ...current, stateCode }))} />
              <InputField label="City" value={profile.city} required onChange={(city) => setProfile((current) => ({ ...current, city }))} />
              <InputField label="PIN code" value={profile.pinCode} required maxLength={6} onChange={(pinCode) => setProfile((current) => ({ ...current, pinCode: pinCode.replace(/\D/g, '') }))} />
              <label className="block space-y-1">
                <span className="block text-xs font-semibold text-slate-700">Company logo (PNG, JPEG or WebP, max 200 KB)</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void handleLogoUpload(event)} className="block w-full text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-200 file:px-3 file:py-2 file:text-xs file:font-semibold" />
                {profile.logoDataUrl && <button type="button" onClick={() => setProfile((current) => ({ ...current, logoDataUrl: '' }))} className="text-xs font-semibold text-red-800">Remove logo</button>}
              </label>
              <label className="block space-y-1 sm:col-span-2">
                <span className="block text-xs font-semibold text-slate-700">Registered office address <span className="text-red-700">*</span></span>
                <textarea value={profile.address} onChange={(event) => setProfile((current) => ({ ...current, address: event.target.value }))} rows={2} className={fieldClass()} required />
              </label>
            </div>
            <div className="border-t border-slate-200 pt-4">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Bank details and invoice footer</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <InputField label="Bank name" value={profile.bankName} onChange={(bankName) => setProfile((current) => ({ ...current, bankName }))} />
                <InputField label="Account number" value={profile.accountNumber} onChange={(accountNumber) => setProfile((current) => ({ ...current, accountNumber }))} />
                <InputField label="IFSC code" value={profile.ifsc} maxLength={11} onChange={(ifsc) => setProfile((current) => ({ ...current, ifsc: ifsc.toUpperCase() }))} />
                <InputField label="Branch" value={profile.branch} onChange={(branch) => setProfile((current) => ({ ...current, branch }))} />
                <label className="block space-y-1 sm:col-span-2">
                  <span className="block text-xs font-semibold text-slate-700">Terms and conditions</span>
                  <textarea value={profile.terms} onChange={(event) => setProfile((current) => ({ ...current, terms: event.target.value }))} rows={3} className={fieldClass()} />
                </label>
                <InputField label="Authorized signatory note" value={profile.signatoryNote} placeholder="e.g. Digitally signed by the authorized signatory" onChange={(signatoryNote) => setProfile((current) => ({ ...current, signatoryNote }))} />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button type="button" onClick={() => setMode('invoice')} className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800">Cancel</button>
              <button type="submit" disabled={saving || !isAdmin} className="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">
                <Save className="h-4 w-4" aria-hidden="true" /> {saving ? 'Saving…' : 'Save company profile'}
              </button>
            </div>
          </form>
        ) : mode === 'invoice' ? (
          <form onSubmit={(event) => void saveInvoice(event)} className="gst-ui-chrome space-y-6 p-5 sm:p-7">
            {!profile.gstin && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                Complete the company GST profile before saving an invoice. {isAdmin ? <button type="button" onClick={() => setMode('profile')} className="font-bold underline">Set it up now</button> : 'Ask a company administrator to configure it.'}
              </div>
            )}
            <section className="space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">Invoice metadata</h3>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <InputField label="Invoice number (A–Z, 0–9; max 16)" value={invoiceNumber} required maxLength={16} onChange={(value) => setInvoiceNumber(value.toUpperCase())} />
                <label className="block space-y-1">
                  <span className="block text-xs font-semibold text-slate-700">Document type</span>
                  <select value={details.documentType} onChange={(event) => updateDetails({ documentType: event.target.value as GSTDocumentType })} className={fieldClass()}>
                    <option value="INV">Tax Invoice</option><option value="CRN">Credit Note</option><option value="DBN">Debit Note</option>
                  </select>
                </label>
                <InputField label="Invoice date" value={details.invoiceDate} type="date" required onChange={(invoiceDate) => updateDetails({ invoiceDate })} />
                <SelectState label="Place of supply" value={details.placeOfSupplyCode} required onChange={(placeOfSupplyCode) => updateDetails({ placeOfSupplyCode })} />
              </div>
              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800">
                <input type="checkbox" checked={details.reverseCharge} onChange={(event) => updateDetails({ reverseCharge: event.target.checked })} />
                Reverse charge applies
              </label>
            </section>

            {(['billTo', 'shipTo'] as const).map((party) => (
              <section key={party} className="space-y-3 border-t border-slate-200 pt-5">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">{party === 'billTo' ? 'Bill to' : 'Ship to'}</h3>
                  {party === 'shipTo' && (
                    <button type="button" onClick={() => updateParty('shipTo', { ...details.billTo })} className="text-xs font-semibold text-sky-800 underline">Copy bill-to details</button>
                  )}
                  {party === 'billTo' && <span className="text-xs text-slate-500">Leave GSTIN blank for B2C</span>}
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <InputField label="Legal name" value={details[party].legalName} required={party === 'billTo'} onChange={(legalName) => updateParty(party, { legalName })} />
                  <InputField label="GSTIN (optional)" value={details[party].gstin} maxLength={15} onChange={(gstin) => updateParty(party, { gstin: gstin.toUpperCase() })} />
                  <SelectState label="State" value={details[party].stateCode} required={party === 'billTo'} onChange={(stateCode) => updateParty(party, { stateCode })} />
                  <InputField label="City" value={details[party].city} required={party === 'billTo'} onChange={(city) => updateParty(party, { city })} />
                  <InputField label="PIN code" value={details[party].pinCode} required={party === 'billTo'} maxLength={6} onChange={(pinCode) => updateParty(party, { pinCode: pinCode.replace(/\D/g, '') })} />
                  <label className="block space-y-1 sm:col-span-2 lg:col-span-4">
                    <span className="block text-xs font-semibold text-slate-700">Address{party === 'billTo' && <span className="text-red-700"> *</span>}</span>
                    <textarea value={details[party].address} onChange={(event) => updateParty(party, { address: event.target.value })} rows={2} className={fieldClass()} required={party === 'billTo'} />
                  </label>
                </div>
              </section>
            ))}

            <section className="space-y-3 border-t border-slate-200 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">Line items</h3>
                  <p className="mt-1 text-xs text-slate-600">Tax is calculated from supplier state and place of supply. GST totals are rounded to paise; grand total is rounded to the nearest rupee.</p>
                </div>
                <button type="button" onClick={() => updateDetails({ items: [...details.items, { description: '', hsnSac: '', quantity: 1, uom: 'NOS', unitRate: 0, discount: 0, gstRate: 18, isService: true }] })} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800">
                  <Plus className="h-4 w-4" aria-hidden="true" /> Add item
                </button>
              </div>
              <div className="space-y-3">
                {details.items.map((item, index) => (
                  <div key={index} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-4">
                    <InputField label={`Description · ${index + 1}`} value={item.description} required onChange={(description) => updateItem(index, { description })} />
                    <InputField label="HSN / SAC (4, 6 or 8 digits)" value={item.hsnSac} required maxLength={8} onChange={(hsnSac) => updateItem(index, { hsnSac: hsnSac.replace(/\D/g, '') })} />
                    <InputField label="Quantity" value={String(item.quantity)} type="number" step="0.001" min="0.001" required onChange={(value) => updateItem(index, { quantity: Number(value) })} />
                    <SelectValue label="UOM / UQC" value={item.uom} onChange={(uom) => updateItem(index, { uom })} options={GST_UQC_OPTIONS} />
                    <InputField label="Unit rate (₹)" value={String(item.unitRate)} type="number" step="0.01" min="0" required onChange={(value) => updateItem(index, { unitRate: Number(value) })} />
                    <InputField label="Discount (₹)" value={String(item.discount)} type="number" step="0.01" min="0" onChange={(value) => updateItem(index, { discount: Number(value) })} />
                    <InputField label="GST rate (%)" value={String(item.gstRate)} type="number" step="0.01" min="0" max="100" required onChange={(value) => updateItem(index, { gstRate: Number(value) })} />
                    <SelectValue label="Item type" value={item.isService ? 'Service' : 'Goods'} onChange={(value) => updateItem(index, { isService: value === 'Service' })} options={['Service', 'Goods']} />
                    <div className="flex items-end justify-between gap-2">
                      <p className="pb-2 text-xs text-slate-600">Taxable: {formatINR(Math.max(0, item.quantity * item.unitRate - item.discount))}</p>
                      <button type="button" disabled={details.items.length === 1} onClick={() => updateDetails({ items: details.items.filter((_, itemIndex) => itemIndex !== index) })} aria-label={`Remove line ${index + 1}`} className="mb-1 rounded-lg p-2 text-red-700 hover:bg-red-50 disabled:opacity-40">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              {totals && (
                <div className="grid gap-2 rounded-xl bg-slate-100 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <p>Taxable value <strong className="block">{formatINR(totals.taxableValue)}</strong></p>
                  <p>CGST / SGST <strong className="block">{formatINR(totals.cgst)} / {formatINR(totals.sgst)}</strong></p>
                  <p>IGST <strong className="block">{formatINR(totals.igst)}</strong></p>
                  <p>Grand total <strong className="block">{formatINR(totals.grandTotal)}</strong></p>
                </div>
              )}
            </section>

            <details className="border-t border-slate-200 pt-5">
              <summary className="cursor-pointer text-sm font-bold text-slate-800">IRP response (optional; paste data received from a GSP/IRP)</summary>
              <p className="my-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">The application does not submit invoices to an IRP or generate IRNs. Add these values only after a real authorized GSP/IRP response.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <InputField label="IRN (64-character hash)" value={details.irp.irn} maxLength={64} onChange={(irn) => updateDetails({ irp: { ...details.irp, irn } })} />
                <InputField label="Acknowledgement number" value={details.irp.ackNo} onChange={(ackNo) => updateDetails({ irp: { ...details.irp, ackNo } })} />
                <InputField label="Acknowledgement date" value={details.irp.ackDt} type="datetime-local" onChange={(ackDt) => updateDetails({ irp: { ...details.irp, ackDt } })} />
                <label className="block space-y-1 sm:col-span-2">
                  <span className="block text-xs font-semibold text-slate-700">Signed QR Code payload</span>
                  <textarea value={details.irp.signedQRCode} onChange={(event) => updateDetails({ irp: { ...details.irp, signedQRCode: event.target.value } })} rows={3} className={fieldClass()} />
                </label>
              </div>
            </details>

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
              <button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800">Cancel</button>
              <button type="submit" disabled={saving || !profile.gstin} className="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">
                <Save className="h-4 w-4" aria-hidden="true" /> {saving ? 'Saving…' : 'Save & preview'}
              </button>
            </div>
          </form>
        ) : (
          <GSTInvoicePrintDocument
            invoiceNumber={invoiceNumber}
            profile={details.supplierProfile ?? profile}
            details={details}
            totals={totals}
            qrDataUrl={qrDataUrl}
            title={docTitle[details.documentType]}
          />
        )}
        </div>
      </div>
    </div>,
    document.body
  );
}

function GSTInvoicePrintDocument({
  invoiceNumber,
  profile,
  details,
  totals,
  qrDataUrl,
  title,
}: {
  invoiceNumber: string;
  profile: GSTCompanyProfile;
  details: GSTInvoiceDetails;
  totals: ReturnType<typeof calculateGST> | null;
  qrDataUrl: string | null;
  title: string;
}) {
  const stateCode = profile.stateCode || '';
  const irpReported = Boolean(details.irp.irn);
  const formatTax = (amount: number) => formatINR(amount);

  return (
    <div className="gst-print-surface p-3 sm:p-6">
      <article className="gst-invoice-paper mx-auto max-w-[210mm] bg-white p-5 text-[11px] leading-snug text-slate-900 shadow-lg sm:p-8">
        <header className="grid grid-cols-[1fr_auto_1fr] items-start gap-3 border-b-2 border-slate-900 pb-4">
          <div className="space-y-1">
            {profile.logoDataUrl && <img src={profile.logoDataUrl} alt={`${profile.legalName} logo`} className="mb-2 max-h-14 max-w-36 object-contain object-left" />}
            <h1 className="text-sm font-bold">{profile.legalName}</h1>
            <p className="whitespace-pre-line">{profile.address}</p>
            <p>State: {getStateName(stateCode)} ({stateCode})</p>
            <p className="font-semibold">GSTIN: {profile.gstin}</p>
          </div>
          <div className="pt-2 text-center">
            <p className="text-lg font-extrabold tracking-wide">{title}</p>
            {details.documentType !== 'INV' && <p className="mt-1 text-[9px]">Original / recipient copy as applicable</p>}
          </div>
          <div className="justify-self-end text-center">
            <p className="mb-1 font-bold">IRN QR Code</p>
            {qrDataUrl ? <img src={qrDataUrl} alt="IRP-signed QR code" className="mx-auto h-28 w-28" /> : <div className="flex h-28 w-28 items-center justify-center border border-dashed border-slate-400 px-2 text-center text-[9px] text-slate-500">Awaiting genuine IRP-signed QR payload</div>}
            <p className="mt-1 max-w-36 break-all text-[8px]">{details.irp.irn || 'IRN: Not reported'}</p>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-x-4 gap-y-2 border-b border-slate-500 py-3 sm:grid-cols-4">
          <p>Invoice no.<strong className="block">{invoiceNumber}</strong></p>
          <p>Invoice date<strong className="block">{new Date(`${details.invoiceDate}T00:00:00`).toLocaleDateString('en-IN')}</strong></p>
          <p>Place of supply<strong className="block">{getStateName(details.placeOfSupplyCode)} ({details.placeOfSupplyCode})</strong></p>
          <p>Reverse charge<strong className="block">{details.reverseCharge ? 'Yes' : 'No'}</strong></p>
        </section>

        <section className="grid grid-cols-2 border-b border-slate-500">
          {[['Bill To', details.billTo], ['Ship To', details.shipTo.legalName ? details.shipTo : details.billTo]].map(([heading, party]) => {
            const partyDetails = party as GSTInvoiceDetails['billTo'];
            return (
              <div key={heading as string} className="min-w-0 border-r border-slate-300 p-3 last:border-r-0">
                <h2 className="mb-1 font-bold">{heading as string}</h2>
                <p className="font-semibold">{partyDetails.legalName}</p>
                <p className="whitespace-pre-line">{partyDetails.address}</p>
                <p>State: {getStateName(partyDetails.stateCode)} ({partyDetails.stateCode})</p>
                {partyDetails.gstin && <p>GSTIN: {partyDetails.gstin}</p>}
              </div>
            );
          })}
        </section>

        <div className="overflow-x-auto">
          <table className="gst-invoice-items w-full border-collapse text-[9px]">
            <thead className="bg-slate-100">
              <tr>
                {['#', 'Description', 'HSN/SAC', 'Qty / UOM', 'Rate', 'Discount', 'Taxable', ...(totals?.isInterstate ? ['IGST'] : ['CGST', 'SGST']), 'Total'].map((heading) => (
                  <th key={heading} className="border border-slate-500 px-1.5 py-2 text-left font-bold">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {totals?.items.map((item, index) => (
                <tr key={`${item.hsnSac}-${index}`} className="gst-invoice-item">
                  <td className="border border-slate-400 px-1.5 py-2">{index + 1}</td>
                  <td className="border border-slate-400 px-1.5 py-2">{item.description}</td>
                  <td className="border border-slate-400 px-1.5 py-2">{item.hsnSac}</td>
                  <td className="border border-slate-400 px-1.5 py-2">{item.quantity} {item.uom}</td>
                  <td className="border border-slate-400 px-1.5 py-2 text-right">{formatTax(item.unitRate)}</td>
                  <td className="border border-slate-400 px-1.5 py-2 text-right">{formatTax(item.discount)}</td>
                  <td className="border border-slate-400 px-1.5 py-2 text-right">{formatTax(item.taxableValue)}</td>
                  {totals.isInterstate ? (
                    <td className="border border-slate-400 px-1.5 py-2 text-right">{item.igstRate}%<br />{formatTax(item.igstAmount)}</td>
                  ) : (
                    <>
                      <td className="border border-slate-400 px-1.5 py-2 text-right">{item.cgstRate}%<br />{formatTax(item.cgstAmount)}</td>
                      <td className="border border-slate-400 px-1.5 py-2 text-right">{item.sgstRate}%<br />{formatTax(item.sgstAmount)}</td>
                    </>
                  )}
                  <td className="border border-slate-400 px-1.5 py-2 text-right font-semibold">{formatTax(item.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totals && (
          <section className="ml-auto mt-3 w-full max-w-sm space-y-1.5">
            <div className="flex justify-between"><span>Subtotal (Taxable Value)</span><strong>{formatTax(totals.taxableValue)}</strong></div>
            <div className="flex justify-between"><span>Total CGST</span><strong>{formatTax(totals.cgst)}</strong></div>
            <div className="flex justify-between"><span>Total SGST</span><strong>{formatTax(totals.sgst)}</strong></div>
            <div className="flex justify-between"><span>Total IGST</span><strong>{formatTax(totals.igst)}</strong></div>
            <div className="flex justify-between"><span>Round-off</span><strong>{formatTax(totals.roundOff)}</strong></div>
            <div className="flex justify-between border-t border-slate-600 pt-1.5 text-sm font-extrabold"><span>Grand Total</span><strong>{formatTax(totals.grandTotal)}</strong></div>
            <p className="border-t border-slate-300 pt-2"><strong>Amount in words:</strong> {amountInWords(totals.grandTotal)}</p>
          </section>
        )}

        <footer className="mt-5 grid grid-cols-2 gap-4 border-t-2 border-slate-900 pt-3">
          <div className="space-y-1">
            <h2 className="font-bold">Bank details</h2>
            {profile.bankName && <p>Bank: {profile.bankName}</p>}
            {profile.accountNumber && <p>Account no.: {profile.accountNumber}</p>}
            {profile.ifsc && <p>IFSC: {profile.ifsc}</p>}
            {profile.branch && <p>Branch: {profile.branch}</p>}
            {profile.terms && <><h3 className="mt-2 font-bold">Terms &amp; Conditions</h3><p className="whitespace-pre-line">{profile.terms}</p></>}
          </div>
          <div className="flex min-h-24 flex-col items-end justify-between text-right">
            <p className="font-semibold">For {profile.legalName}</p>
            <div className="text-right">
              <div className="mb-1 h-10 w-40 border-b border-slate-400" />
              <p>Authorized Signatory</p>
              {profile.signatoryNote && <p className="text-[9px]">{profile.signatoryNote}</p>}
            </div>
          </div>
        </footer>
        <p className="mt-4 border-t border-slate-300 pt-2 text-center text-[9px]">
          {irpReported
            ? `IRP acknowledgement ${details.irp.ackNo} · ${details.irp.ackDt}`
            : 'Draft for review — this invoice has not been submitted to or validated by an IRP.'}
        </p>
        <p className="mt-1 text-center text-[8px]">
          {irpReported
            ? 'This is a computer-generated e-Invoice validated via IRP.'
            : 'Computer-generated GST invoice draft — IRP validation has not been completed.'}
        </p>
      </article>
    </div>
  );
}
