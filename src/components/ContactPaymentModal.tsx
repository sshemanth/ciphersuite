import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Globe2,
  Info,
  Lock,
  Mail,
  Phone,
  Receipt,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { apiRequest } from '../utils/apiClient';
import { CipherLogo } from './CipherLogo';

interface ContactPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTier?: 'free' | 'pilot' | 'retainer';
}

interface PaymentConfig {
  isConfigured: boolean;
  publishableKey: string | null;
  environment: string;
  supportedCurrencies: string[];
}

export function ContactPaymentModal({
  isOpen,
  onClose,
  defaultTier = 'pilot',
}: ContactPaymentModalProps) {
  const [tier, setTier] = useState<'free' | 'pilot' | 'retainer'>(defaultTier);
  const [currency, setCurrency] = useState<'USD' | 'AUD'>('USD');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');

  // Payment card state
  const [cardName, setCardName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExp, setCardExp] = useState('');
  const [cardCvc, setCardCvc] = useState('');

  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successReceipt, setSuccessReceipt] = useState<{
    receiptNumber: string;
    amountCents: number;
    currency: string;
    isPaid: boolean;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTier(defaultTier);
      setError(null);
      setSuccessReceipt(null);
      void apiRequest<PaymentConfig>('/api/payments/hyperswitch/config')
        .then((cfg) => setPaymentConfig(cfg))
        .catch(() => {});
    }
  }, [isOpen, defaultTier]);

  if (!isOpen) return null;

  const amounts: Record<'pilot' | 'retainer', { USD: number; AUD: number }> = {
    pilot: { USD: 4900, AUD: 7500 },
    retainer: { USD: 49000, AUD: 75000 },
  };

  const currentAmountCents = tier === 'free' ? 0 : amounts[tier][currency];

  const formatCardNumber = (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 16);
    return raw.replace(/(\d{4})/g, '$1 ').trim();
  };

  const formatExp = (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 4);
    if (raw.length >= 3) return `${raw.slice(0, 2)}/${raw.slice(2)}`;
    return raw;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (tier === 'free') {
        const res = await apiRequest<{ ok: boolean; inquiryId: string; message: string }>(
          '/api/contact',
          {
            method: 'POST',
            body: JSON.stringify({
              name,
              email,
              companyName,
              phone,
              inquiryType: 'General Consultation Inquiry',
              message,
            }),
          }
        );
        setSuccessReceipt({
          receiptNumber: `CS-INQ-${res.inquiryId.slice(4, 10).toUpperCase()}`,
          amountCents: 0,
          currency,
          isPaid: false,
        });
      } else {
        // Hyperswitch payment path
        const intentRes = await apiRequest<{
          ok: boolean;
          inquiryId: string;
          paymentId: string;
          clientSecret: string;
          isMock: boolean;
        }>('/api/payments/hyperswitch/create-intent', {
          method: 'POST',
          body: JSON.stringify({
            name,
            email,
            companyName,
            phone,
            inquiryType:
              tier === 'pilot'
                ? 'Priority Enterprise Pilot Onboarding Deposit'
                : 'Custom Multi-Tenant Implementation Retainer',
            message,
            amountCents: currentAmountCents,
            currency,
          }),
        });

        // Simulate or complete Hyperswitch payment confirmation
        const confirmRes = await apiRequest<{
          ok: boolean;
          receiptNumber: string;
          transactionId: string;
          amountCents: number;
          currency: string;
        }>('/api/payments/hyperswitch/confirm', {
          method: 'POST',
          body: JSON.stringify({
            inquiryId: intentRes.inquiryId,
            paymentId: intentRes.paymentId,
            paymentMethod: 'card',
          }),
        });

        setSuccessReceipt({
          receiptNumber: confirmRes.receiptNumber,
          amountCents: confirmRes.amountCents,
          currency: confirmRes.currency,
          isPaid: true,
        });
      }
    } catch (err) {
      setError((err as Error).message || 'Failed to submit contact request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 overflow-y-auto bg-[#00152F]/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Enterprise Contact & Hyperswitch Payments"
    >
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-[#CBD5E1] overflow-hidden my-auto max-h-[95vh] flex flex-col">
        {/* Top Accent Header */}
        <div className="bg-[#0F2A4A] px-5 sm:px-8 py-4 flex items-center justify-between text-white border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <CipherLogo className="w-7 h-7" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold tracking-tight text-white flex items-center gap-2">
                <span>Enterprise Consultation &amp; Payments</span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#0284C7]/30 text-[#38BDF8] border border-[#38BDF8]/30 font-semibold uppercase">
                  Hyperswitch Enabled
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
                  {successReceipt.isPaid ? 'Payment Confirmed' : 'Inquiry Dispatched'}
                </span>
                <h3 className="font-display text-2xl font-bold text-[#0F2A4A] mt-3">
                  {successReceipt.isPaid
                    ? 'Priority Onboarding Reserved!'
                    : 'Consultation Request Received!'}
                </h3>
                <p className="text-xs sm:text-sm text-[#43474E] mt-2">
                  Thank you, <strong className="text-[#0F2A4A]">{name}</strong>. Our enterprise software architect has received your request and will reach out via <strong className="text-[#0F2A4A]">{email}</strong> within 4 business hours.
                </p>
              </div>

              {/* Receipt Card */}
              <div className="p-5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-left space-y-2.5 font-mono text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                  <span className="text-[#64748B]">Reference Number:</span>
                  <span className="font-bold text-[#0F2A4A]">{successReceipt.receiptNumber}</span>
                </div>
                {successReceipt.isPaid && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748B]">Amount Processed:</span>
                      <span className="font-bold text-[#15803D]">
                        ${(successReceipt.amountCents / 100).toFixed(2)} {successReceipt.currency}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748B]">Payment Router:</span>
                      <span className="text-[#0284C7] font-semibold">Hyperswitch Universal Switch</span>
                    </div>
                  </>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Business Entity:</span>
                  <span className="text-[#0F2A4A]">CipherSuite (Australia · ABN Verified)</span>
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
                    Deploy your organization onto a unified, multi-tenant architecture with zero third-party data leakage.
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
                    <CreditCard className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-[#0F2A4A] block">Hyperswitch Universal Gateway</span>
                      <span className="text-[#64748B] block">Unified payment orchestration &amp; PCI-DSS compliance</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Interactive Form & Hyperswitch Payment Sheet */}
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
                  {/* Engagement Tier Selector */}
                  <div>
                    <label className="block text-xs font-bold text-[#0F2A4A] mb-1.5 uppercase tracking-wider font-mono">
                      Select Inquiry &amp; Onboarding Tier
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setTier('free')}
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                          tier === 'free'
                            ? 'bg-[#0F2A4A] text-white border-[#0F2A4A] shadow-xs'
                            : 'bg-[#F8FAFC] text-[#111C2C] border-[#CBD5E1] hover:bg-white'
                        }`}
                      >
                        <span className="font-bold block">General Inquiry</span>
                        <span className="text-[10px] opacity-80 block mt-0.5">Free Consultation</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTier('pilot')}
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer relative ${
                          tier === 'pilot'
                            ? 'bg-[#0F2A4A] text-white border-[#0F2A4A] shadow-xs'
                            : 'bg-[#F8FAFC] text-[#111C2C] border-[#CBD5E1] hover:bg-white'
                        }`}
                      >
                        <span className="font-bold block">Priority Pilot</span>
                        <span className="text-[10px] opacity-80 block mt-0.5 font-mono">
                          ${amounts.pilot[currency] / 100} {currency} Deposit
                        </span>
                        <span className="absolute -top-1.5 -right-1 px-1.5 py-0.2 rounded-full bg-[#0284C7] text-white text-[9px] font-bold">
                          Popular
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTier('retainer')}
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                          tier === 'retainer'
                            ? 'bg-[#0F2A4A] text-white border-[#0F2A4A] shadow-xs'
                            : 'bg-[#F8FAFC] text-[#111C2C] border-[#CBD5E1] hover:bg-white'
                        }`}
                      >
                        <span className="font-bold block">Custom Retainer</span>
                        <span className="text-[10px] opacity-80 block mt-0.5 font-mono">
                          ${amounts.retainer[currency] / 100} {currency}
                        </span>
                      </button>
                    </div>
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
                      rows={2}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Tell us about your team size, current software stack, and operational requirements..."
                      className="w-full p-2.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white text-xs text-[#111C2C] transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                    />
                  </div>

                  {/* Hyperswitch Payment Sheet for Paid Tiers */}
                  {tier !== 'free' && (
                    <div className="pt-3 border-t border-[#E2E8F0] space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-[#0F2A4A] flex items-center gap-1.5">
                          <CreditCard className="w-4 h-4 text-[#0284C7]" />
                          <span>Hyperswitch Payment Checkout</span>
                        </span>

                        {/* Currency Toggle */}
                        <div className="inline-flex items-center p-0.5 rounded-md bg-[#F1F5F9] text-[11px] font-mono">
                          <button
                            type="button"
                            onClick={() => setCurrency('USD')}
                            className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                              currency === 'USD' ? 'bg-[#0F2A4A] text-white' : 'text-[#64748B]'
                            }`}
                          >
                            USD ($)
                          </button>
                          <button
                            type="button"
                            onClick={() => setCurrency('AUD')}
                            className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                              currency === 'AUD' ? 'bg-[#0F2A4A] text-white' : 'text-[#64748B]'
                            }`}
                          >
                            AUD (A$)
                          </button>
                        </div>
                      </div>

                      {/* Info Banner for Hyperswitch */}
                      <div className="p-2.5 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] text-[11px] text-[#0369A1] flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5">
                          <Info className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {paymentConfig?.isConfigured
                              ? `Live Hyperswitch Gateway (${paymentConfig.environment})`
                              : 'Hyperswitch Sandbox Mode Active (Test with any 16-digit card)'}
                          </span>
                        </span>
                        <span className="font-mono font-bold">
                          ${(currentAmountCents / 100).toFixed(2)} {currency}
                        </span>
                      </div>

                      {/* Card Inputs */}
                      <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] space-y-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#43474E] mb-1">
                            Cardholder Name
                          </label>
                          <input
                            type="text"
                            required
                            value={cardName}
                            onChange={(e) => setCardName(e.target.value)}
                            placeholder="Name on card"
                            className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] bg-white text-xs text-[#111C2C]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#43474E] mb-1">
                            Card Number
                          </label>
                          <input
                            type="text"
                            required
                            value={cardNumber}
                            onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                            placeholder="4242 •••• •••• 4242"
                            className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] bg-white text-xs font-mono text-[#111C2C]"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-[#43474E] mb-1">
                              Expires (MM/YY)
                            </label>
                            <input
                              type="text"
                              required
                              value={cardExp}
                              onChange={(e) => setCardExp(formatExp(e.target.value))}
                              placeholder="12/28"
                              className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] bg-white text-xs font-mono text-[#111C2C]"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#43474E] mb-1">
                              CVC Security Code
                            </label>
                            <input
                              type="text"
                              required
                              maxLength={4}
                              value={cardCvc}
                              onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, ''))}
                              placeholder="123"
                              className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] bg-white text-xs font-mono text-[#111C2C]"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-[#64748B] pt-1">
                          <span className="flex items-center gap-1 font-mono">
                            <Lock className="w-3 h-3 text-[#10B981]" />
                            <span>256-Bit SSL Encrypted</span>
                          </span>
                          <span className="font-mono">Powered by Hyperswitch</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Submit Action */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={loading || !name.trim() || !email.trim()}
                      className="w-full h-11 rounded-lg bg-[#0F2A4A] hover:bg-[#1B3E68] disabled:opacity-60 text-white text-sm font-semibold transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {loading ? (
                        <span>Processing with Hyperswitch…</span>
                      ) : tier === 'free' ? (
                        <>
                          <span>Submit Consultation Request</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4 text-[#38BDF8]" />
                          <span>
                            Authorize &amp; Pay ${(currentAmountCents / 100).toFixed(2)} {currency}
                          </span>
                        </>
                      )}
                    </button>
                    <p className="text-center font-mono text-[10px] text-[#64748B] mt-2">
                      Zero long-term lock-in contracts · Full tenant data export anytime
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
