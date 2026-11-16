import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  X,
  AlertCircle,
} from 'lucide-react';
import { FormEvent, useEffect, useState, useMemo } from 'react';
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
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [successReceipt, setSuccessReceipt] = useState<{
    receiptNumber: string;
    inquiryType: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setSuccessReceipt(null);
      setTouched({});
    }
  }, [isOpen]);

  // Validation rules
  const fieldErrors = useMemo(() => {
    const errs: Record<string, string> = {};

    // Name validation
    if (touched.name || name) {
      const trimmedName = name.trim();
      if (!trimmedName) {
        errs.name = 'Full name is required.';
      } else if (trimmedName.length < 3) {
        errs.name = 'Name must be at least 3 characters.';
      } else if (!/^[a-zA-Z\s\-'.]+$/.test(trimmedName)) {
        errs.name = 'Name can only contain letters and spaces.';
      } else if (trimmedName.split(/\s+/).length < 2) {
        errs.name = 'Please provide both your first and last name.';
      }
    }

    // Email validation
    if (touched.email || email) {
      const trimmedEmail = email.trim();
      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      if (!trimmedEmail) {
        errs.email = 'Business email is required.';
      } else if (!emailRegex.test(trimmedEmail)) {
        errs.email = 'Please enter a valid work email address.';
      } else if (['test@test.com', 'admin@admin.com', 'asdf@asdf.com', 'fake@fake.com', 'test@example.com'].includes(trimmedEmail.toLowerCase())) {
        errs.email = 'Please provide an active business email, not a placeholder.';
      }
    }

    // Company validation
    if (touched.companyName || companyName) {
      const trimmedCompany = companyName.trim();
      if (!trimmedCompany) {
        errs.companyName = 'Company name is required for enterprise consultation.';
      } else if (trimmedCompany.length < 2) {
        errs.companyName = 'Company name must be at least 2 characters.';
      } else if (/^(.)\1+$/.test(trimmedCompany)) {
        errs.companyName = 'Please enter a valid corporate company name.';
      }
    }

    // Phone validation
    if (touched.phone || phone) {
      const digits = phone.replace(/\D/g, '');
      if (!digits) {
        errs.phone = 'Phone number is required for architect consultation.';
      } else if (digits.length < 8 || digits.length > 15) {
        errs.phone = 'Please enter a valid phone number with area/country code (8–15 digits).';
      } else if (/^(.)\1+$/.test(digits)) {
        errs.phone = 'Please enter a genuine phone number, not repeated digits.';
      }
    }

    // Message validation
    if (touched.message || message) {
      const trimmedMsg = message.trim();
      if (!trimmedMsg) {
        errs.message = 'Please provide a brief outline of your project requirements.';
      } else if (trimmedMsg.length < 15) {
        errs.message = `Please provide more detail (${15 - trimmedMsg.length} more characters needed).`;
      }
    }

    return errs;
  }, [name, email, companyName, phone, message, touched]);

  if (!isOpen) return null;

  const handleBlur = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    // Mark all as touched
    setTouched({
      name: true,
      email: true,
      companyName: true,
      phone: true,
      message: true,
    });

    // Check completeness
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedCompany = companyName.trim();
    const digits = phone.replace(/\D/g, '');
    const trimmedMsg = message.trim();

    if (
      !trimmedName ||
      trimmedName.split(/\s+/).length < 2 ||
      !trimmedEmail ||
      !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(trimmedEmail) ||
      !trimmedCompany ||
      digits.length < 8 ||
      trimmedMsg.length < 15
    ) {
      setError('Please resolve the highlighted validation errors before submitting.');
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const res = await apiRequest<{ ok: boolean; inquiryId: string; message: string }>(
        '/api/contact',
        {
          method: 'POST',
          body: JSON.stringify({
            name: trimmedName,
            email: trimmedEmail,
            companyName: trimmedCompany,
            phone: phone.trim(),
            inquiryType,
            message: trimmedMsg,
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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#F1F5F9]/60 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Enterprise Consultation & Contact"
    >
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-[#CBD5E1] overflow-hidden my-auto max-h-[95vh] flex flex-col">
        {/* Top Accent Header */}
        <div className="bg-[#F1F5F9] px-5 sm:px-8 py-4 flex items-center justify-between text-slate-900 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <CipherLogo className="w-7 h-7" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 flex items-center gap-2">
                <span>Enterprise Consultation &amp; Inquiry</span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#10B981]/20 text-[#34D399] border border-[#34D399]/30 font-semibold uppercase">
                  Verified Contact
                </span>
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-slate-900 hover:text-slate-900 hover:bg-white/10 transition-colors cursor-pointer"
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
                  Thank you, <strong className="text-[#0F2A4A]">{name}</strong>. Our enterprise software architect has received your request regarding <strong className="text-[#0F2A4A]">{successReceipt.inquiryType}</strong> and will reach out via <strong className="text-[#0F2A4A]">{email}</strong> or <strong className="text-[#0F2A4A]">{phone}</strong> after reviewing your requirements.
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
                  <span className="text-[#0F2A4A]">{companyName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Direct Phone:</span>
                  <span className="text-[#0F2A4A]">{phone}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Consultation Fee:</span>
                  <span className="font-bold text-[#15803D]">$0.00 (Complimentary)</span>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 h-10 px-6 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs sm:text-sm font-semibold transition-all shadow-md cursor-pointer"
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
                    Discuss your company workflows, multi-tenant isolation requirements, and infrastructure rollout directly with our engineering team.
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
                      <span className="font-semibold text-[#0F2A4A] block">Business Headquarters</span>
                      <span className="text-[#64748B] block">Enterprise software engineering &amp; cloud architecture</span>
                      <span className="text-[#64748B] font-mono text-[11px]">Sydney, New South Wales</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                    <ShieldCheck className="w-4 h-4 text-[#0F2A4A] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-[#0F2A4A] block">Verified Confidentiality</span>
                      <span className="text-[#64748B] block">All discussions protected under mutual non-disclosure standards</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                    <Sparkles className="w-4 h-4 text-[#6366F1] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-[#0F2A4A] block">Technical Review &amp; Follow-up</span>
                      <span className="text-[#64748B] block">Direct follow-up within 1 business day by our lead architect</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Clean Inquiry Form */}
              <div className="lg:col-span-7">
                {error && (
                  <div
                    role="alert"
                    className="mb-4 p-3 rounded-lg bg-[#FEE2E2] border border-[#FECACA] text-xs font-semibold text-[#991B1B] flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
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
                        onBlur={() => handleBlur('name')}
                        placeholder="Elena Rostova"
                        className={`w-full h-9 px-3 rounded-lg border text-xs text-[#111C2C] transition-all focus:outline-none focus:ring-2 ${
                          fieldErrors.name
                            ? 'border-red-400 bg-red-50/20 focus:ring-red-400/20 focus:border-red-500'
                            : 'border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white focus:ring-[#0284C7]/20 focus:border-[#0284C7]'
                        }`}
                      />
                      {fieldErrors.name && (
                        <p className="text-[11px] text-red-600 mt-1 font-medium flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>{fieldErrors.name}</span>
                        </p>
                      )}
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
                        onBlur={() => handleBlur('email')}
                        placeholder="elena@company.com"
                        className={`w-full h-9 px-3 rounded-lg border text-xs text-[#111C2C] transition-all focus:outline-none focus:ring-2 ${
                          fieldErrors.email
                            ? 'border-red-400 bg-red-50/20 focus:ring-red-400/20 focus:border-red-500'
                            : 'border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white focus:ring-[#0284C7]/20 focus:border-[#0284C7]'
                        }`}
                      />
                      {fieldErrors.email && (
                        <p className="text-[11px] text-red-600 mt-1 font-medium flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>{fieldErrors.email}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="contact-company" className="block text-xs font-semibold text-[#111C2C] mb-1">
                        Company Name <span className="text-[#EA580C]">*</span>
                      </label>
                      <input
                        id="contact-company"
                        type="text"
                        required
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        onBlur={() => handleBlur('companyName')}
                        placeholder="Acme Logistics Pty Ltd"
                        className={`w-full h-9 px-3 rounded-lg border text-xs text-[#111C2C] transition-all focus:outline-none focus:ring-2 ${
                          fieldErrors.companyName
                            ? 'border-red-400 bg-red-50/20 focus:ring-red-400/20 focus:border-red-500'
                            : 'border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white focus:ring-[#0284C7]/20 focus:border-[#0284C7]'
                        }`}
                      />
                      {fieldErrors.companyName && (
                        <p className="text-[11px] text-red-600 mt-1 font-medium flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>{fieldErrors.companyName}</span>
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="contact-phone" className="block text-xs font-semibold text-[#111C2C] mb-1">
                        Direct Phone Number <span className="text-[#EA580C]">*</span>
                      </label>
                      <input
                        id="contact-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        onBlur={() => handleBlur('phone')}
                        placeholder="+61 412 345 678 or +1 (555) 012-3456"
                        className={`w-full h-9 px-3 rounded-lg border text-xs text-[#111C2C] transition-all focus:outline-none focus:ring-2 ${
                          fieldErrors.phone
                            ? 'border-red-400 bg-red-50/20 focus:ring-red-400/20 focus:border-red-500'
                            : 'border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white focus:ring-[#0284C7]/20 focus:border-[#0284C7]'
                        }`}
                      />
                      {fieldErrors.phone && (
                        <p className="text-[11px] text-red-600 mt-1 font-medium flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>{fieldErrors.phone}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-message" className="block text-xs font-semibold text-[#111C2C] mb-1">
                      Project Requirements &amp; Scope <span className="text-[#EA580C]">*</span>
                    </label>
                    <textarea
                      id="contact-message"
                      rows={3}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      onBlur={() => handleBlur('message')}
                      placeholder="Outline your team size, modules needed (e.g. CRM, Finance, HR), and deployment goals..."
                      className={`w-full p-2.5 rounded-lg border text-xs text-[#111C2C] transition-all focus:outline-none focus:ring-2 ${
                        fieldErrors.message
                          ? 'border-red-400 bg-red-50/20 focus:ring-red-400/20 focus:border-red-500'
                          : 'border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white focus:ring-[#0284C7]/20 focus:border-[#0284C7]'
                      }`}
                    />
                    {fieldErrors.message && (
                      <p className="text-[11px] text-red-600 mt-1 font-medium flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span>{fieldErrors.message}</span>
                      </p>
                    )}
                  </div>

                  {/* Submit Action */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={loading || Object.keys(fieldErrors).length > 0}
                      className="w-full h-11 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-sm font-semibold transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {loading ? (
                        <span>Validating &amp; Submitting Request…</span>
                      ) : (
                        <>
                          <span>Submit Enterprise Consultation Request</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                    <p className="text-center font-mono text-[10px] text-[#64748B] mt-2">
                      Verified Enterprise Contact • Direct Architect Follow-Up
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
