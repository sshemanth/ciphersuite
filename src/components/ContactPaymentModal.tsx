import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { apiRequest } from '../utils/apiClient';
import { CipherLogo } from './CipherLogo';

interface ContactPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ContactPaymentModal({
  isOpen,
  onClose,
}: ContactPaymentModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [inquiryType, setInquiryType] = useState('Enterprise Architecture & Rollout');
  const [message, setMessage] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successReceipt, setSuccessReceipt] = useState<{
    receiptNumber: string;
    inquiryType: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setSuccessReceipt(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await apiRequest<{ ok: boolean; inquiryId: string; message: string }>(
        '/api/contact',
        {
          method: 'POST',
          body: JSON.stringify({
            name,
            email,
            companyName,
            phone,
            inquiryType,
            message,
          }),
        }
      );
      setSuccessReceipt({
        receiptNumber: `CS-INQ-${res.inquiryId.slice(4, 10).toUpperCase()}`,
        inquiryType,
      });
    } catch (err) {
      setError((err as Error).message || 'Failed to submit contact request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0F2A4A]/60 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Enterprise Consultation & Contact"
    >
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-[#CBD5E1] overflow-hidden my-auto max-h-[95vh] flex flex-col">
        {/* Top Accent Header */}
        <div className="bg-[#0F2A4A] px-5 sm:px-8 py-4 flex items-center justify-between text-white border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <CipherLogo className="w-7 h-7" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold tracking-tight text-white flex items-center gap-2">
                <span>Enterprise Consultation &amp; Inquiry</span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#10B981]/20 text-[#34D399] border border-[#34D399]/30 font-semibold uppercase">
                  Direct Architect Access
                </span>
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="overflow-y-auto flex-1 p-5 sm:p-8">
          {successReceipt ? (
            /* Success Receipt View */
            <div className="py-8 px-4 text-center max-w-lg mx-auto space-y-5">
              <div className="w-16 h-16 rounded-full bg-[#DCFCE7] text-[#15803D] flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              <div>
                <span className="font-mono text-xs font-bold text-[#15803D] bg-[#DCFCE7] px-3 py-1 rounded-full uppercase tracking-wider">
                  Inquiry Dispatched
                </span>
                <h3 className="font-display text-2xl font-bold text-[#0F2A4A] mt-3">
                  Consultation Request Received!
                </h3>
                <p className="text-xs sm:text-sm text-[#43474E] mt-2">
                  Thank you, <strong className="text-[#0F2A4A]">{name}</strong>. Our enterprise software architect has received your request regarding <strong className="text-[#0F2A4A]">{successReceipt.inquiryType}</strong> and will reach out via <strong className="text-[#0F2A4A]">{email}</strong> within 4 business hours.
                </p>
              </div>

              {/* Receipt Card */}
              <div className="p-5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-left space-y-2.5 font-mono text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                  <span className="text-[#64748B]">Reference Number:</span>
                  <span className="font-bold text-[#0F2A4A]">{successReceipt.receiptNumber}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Engagement Type:</span>
                  <span className="text-[#0284C7] font-semibold">{successReceipt.inquiryType}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Corporate Entity:</span>
                  <span className="text-[#0F2A4A]">CipherSuite (Australia · ABN Verified)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Consultation Fee:</span>
                  <span className="font-bold text-[#15803D]">$0.00 (Complimentary)</span>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 h-10 px-6 rounded-lg bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-xs sm:text-sm font-semibold transition-all shadow-md cursor-pointer"
              >
                <span>Done</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            /* Dual-Column Interactive Form */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Trust Anchors & Contact Details */}
              <div className="lg:col-span-5 space-y-5">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#0F2A4A]">
                    Talk with our Systems Architects
                  </h3>
                  <p className="text-xs sm:text-sm text-[#43474E] mt-1.5 leading-relaxed">
                    Deploy your organization onto a unified, multi-tenant architecture with zero third-party data leakage and complete operational synergy.
                  </p>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="flex items-start gap-3 p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                    <Mail className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-[#0F2A4A] block">Direct Executive Email</span>
                      <a
                        href="mailto:contact@ciphersuite.software"
                        className="text-[#0284C7] hover:underline font-mono"
                      >
                        contact@ciphersuite.software
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                    <Building2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-[#0F2A4A] block">Corporate Registration</span>
                      <span className="text-[#64748B] block">Australian Business Register (ABN Verified)</span>
                      <span className="text-[#64748B] font-mono text-[11px]">Sydney, New South Wales</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                    <ShieldCheck className="w-4 h-4 text-[#0F2A4A] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-[#0F2A4A] block">Cryptographic Tenant Vault</span>
                      <span className="text-[#64748B] block">Row-level isolation on every SQL query</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                    <Sparkles className="w-4 h-4 text-[#6366F1] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-[#0F2A4A] block">Enterprise SLA Guarantee</span>
                      <span className="text-[#64748B] block">Guaranteed response within 4 business hours</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Clean Inquiry Form */}
              <div className="lg:col-span-7">
                {error && (
                  <div
                    role="alert"
                    className="mb-4 p-3 rounded-lg bg-[#FEE2E2] border border-[#FECACA] text-xs font-semibold text-[#991B1B]"
                  >
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                  {/* Topic Selector */}
                  <div>
                    <label htmlFor="contact-topic" className="block text-xs font-bold text-[#0F2A4A] mb-1.5 uppercase tracking-wider font-mono">
                      Inquiry &amp; Consultation Scope
                    </label>
                    <select
                      id="contact-topic"
                      value={inquiryType}
                      onChange={(e) => setInquiryType(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white text-xs text-[#111C2C] font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] cursor-pointer"
                    >
                      <option value="Enterprise Architecture & Rollout">Enterprise Architecture &amp; Full Platform Rollout</option>
                      <option value="CRM & Financial Governance Integration">CRM &amp; Automated Financial Governance Integration</option>
                      <option value="HR & Inventory Migration">Human Capital &amp; Inventory Supply Chain Migration</option>
                      <option value="Dedicated Tenant Pilot Instance">Dedicated Tenant Sandbox &amp; Pilot Request</option>
                      <option value="General Technical Consultation">General Technical Architecture Consultation</option>
                    </select>
                  </div>

                  {/* Personal and Company Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="contact-name" className="block text-xs font-semibold text-[#111C2C] mb-1">
                        Full Name <span className="text-[#EA580C]">*</span>
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Elena Rostova"
                        className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white text-xs text-[#111C2C] transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                      />
                    </div>

                    <div>
                      <label htmlFor="contact-email" className="block text-xs font-semibold text-[#111C2C] mb-1">
                        Business Email <span className="text-[#EA580C]">*</span>
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="elena@company.com"
                        className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white text-xs text-[#111C2C] transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="contact-company" className="block text-xs font-semibold text-[#111C2C] mb-1">
                        Company Name
                      </label>
                      <input
                        id="contact-company"
                        type="text"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Acme Logistics Pty Ltd"
                        className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white text-xs text-[#111C2C] transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                      />
                    </div>

                    <div>
                      <label htmlFor="contact-phone" className="block text-xs font-semibold text-[#111C2C] mb-1">
                        Phone Number
                      </label>
                      <input
                        id="contact-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+61 400 000 000"
                        className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white text-xs text-[#111C2C] transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-message" className="block text-xs font-semibold text-[#111C2C] mb-1">
                      Project Requirements &amp; Scope
                    </label>
                    <textarea
                      id="contact-message"
                      rows={3}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Tell us about your team size, current software stack, and operational objectives..."
                      className="w-full p-2.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white text-xs text-[#111C2C] transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                    />
                  </div>

                  {/* Submit Action */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={loading || !name.trim() || !email.trim()}
                      className="w-full h-11 rounded-lg bg-[#0F2A4A] hover:bg-[#1B3E68] disabled:opacity-60 text-white text-sm font-semibold transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {loading ? (
                        <span>Submitting Request…</span>
                      ) : (
                        <>
                          <span>Submit Enterprise Consultation Request</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                    <p className="text-center font-mono text-[10px] text-[#64748B] mt-2">
                      100% Free Consultation · Zero commitment · ABN Verified Entity
                    </p>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
