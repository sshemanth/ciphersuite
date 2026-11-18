import { useState } from 'react';
import {
  Search,
  Filter,
  Plus,
  Lock,
  Unlock,
  KeyRound,
  ShieldCheck,
  Building2,
  Calendar,
  User,
  X,
  Phone,
  Mail,
  FileText,
  Clock,
  ArrowRight,
  ChevronDown,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';

interface DealItem {
  id: string;
  company: string;
  dealCode: string;
  value: number;
  stage: 'lead' | 'qualified' | 'proposal' | 'negotiation' | 'won';
  ownerInitials: string;
  ownerName: string;
  daysInStage: number;
  closeDate: string;
  probability: number;
  contactName: string;
  contactTitle: string;
  contactEmail: string;
  // Encrypted fields (zero-knowledge demo fields)
  encrypted: {
    directPhone: string;
    contractFloor: string;
    bankBsb: string;
    negotiationNotes: string;
    taxFileNumber: string;
    taxDecrypted: boolean;
  };
}

const SAMPLE_DEALS: DealItem[] = [
  {
    id: 'd-1',
    company: 'Coastal Cold Chain',
    dealCode: 'DEAL-9942',
    value: 96000,
    stage: 'negotiation',
    ownerInitials: 'PR',
    ownerName: 'Priya Raman',
    daysInStage: 4,
    closeDate: '12 Dec 2026',
    probability: 60,
    contactName: 'Daniel Okafor',
    contactTitle: 'Procurement Manager',
    contactEmail: 'd.okafor@coastalcold.com.au',
    encrypted: {
      directPhone: '+61 412 555 218',
      contractFloor: 'A$88,000',
      bankBsb: '062-000 •••• 4471',
      negotiationNotes:
        'Wants 45-day terms; competitor quoted A$91k. Willing to close immediately if refrigerated container telemetry feed is included.',
      taxFileNumber: '•••• •••• •••',
      taxDecrypted: false,
    },
  },
  {
    id: 'd-2',
    company: 'Harbour Freight Co',
    dealCode: 'DEAL-9938',
    value: 148000,
    stage: 'lead',
    ownerInitials: 'JM',
    ownerName: 'Jack Miller',
    daysInStage: 11,
    closeDate: '28 Jan 2027',
    probability: 25,
    contactName: 'Sarah Jenkins',
    contactTitle: 'Logistics Director',
    contactEmail: 'sjenkins@harbourfreight.com.au',
    encrypted: {
      directPhone: '+61 418 902 331',
      contractFloor: 'A$135,000',
      bankBsb: '083-112 •••• 9012',
      negotiationNotes: 'Requesting tender packet submission by end of month.',
      taxFileNumber: '•••• •••• •••',
      taxDecrypted: false,
    },
  },
  {
    id: 'd-3',
    company: 'Meridian Mining Services',
    dealCode: 'DEAL-9924',
    value: 72500,
    stage: 'qualified',
    ownerInitials: 'AL',
    ownerName: 'Alex Lee',
    daysInStage: 2,
    closeDate: '15 Dec 2026',
    probability: 45,
    contactName: 'Marcus Vance',
    contactTitle: 'Site Coordinator',
    contactEmail: 'm.vance@meridianmining.com',
    encrypted: {
      directPhone: '+61 405 119 884',
      contractFloor: 'A$68,000',
      bankBsb: '032-401 •••• 1289',
      negotiationNotes: 'Site visit booked for Pilbara depot next Tuesday.',
      taxFileNumber: '•••• •••• •••',
      taxDecrypted: false,
    },
  },
  {
    id: 'd-4',
    company: 'Brightline Retail',
    dealCode: 'DEAL-9915',
    value: 38000,
    stage: 'lead',
    ownerInitials: 'PR',
    ownerName: 'Priya Raman',
    daysInStage: 7,
    closeDate: '05 Jan 2027',
    probability: 20,
    contactName: 'Chloe Bennett',
    contactTitle: 'Supply Chain Lead',
    contactEmail: 'c.bennett@brightline.com.au',
    encrypted: {
      directPhone: '+61 422 781 409',
      contractFloor: 'A$34,000',
      bankBsb: '012-882 •••• 6631',
      negotiationNotes: 'Evaluating 3 vendors for metropolitan line-haul.',
      taxFileNumber: '•••• •••• •••',
      taxDecrypted: false,
    },
  },
  {
    id: 'd-5',
    company: 'Southern Cross Agri',
    dealCode: 'DEAL-9908',
    value: 54200,
    stage: 'proposal',
    ownerInitials: 'JM',
    ownerName: 'Jack Miller',
    daysInStage: 3,
    closeDate: '20 Dec 2026',
    probability: 50,
    contactName: 'Tom Higgins',
    contactTitle: 'Managing Partner',
    contactEmail: 'tom@southerncrossagri.com.au',
    encrypted: {
      directPhone: '+61 431 884 102',
      contractFloor: 'A$50,000',
      bankBsb: '062-901 •••• 8829',
      negotiationNotes: 'Proposal drafted for seasonal grain freight routes.',
      taxFileNumber: '•••• •••• •••',
      taxDecrypted: false,
    },
  },
  {
    id: 'd-6',
    company: 'Pacific Bulk Haulage',
    dealCode: 'DEAL-9892',
    value: 125000,
    stage: 'qualified',
    ownerInitials: 'PR',
    ownerName: 'Priya Raman',
    daysInStage: 12,
    closeDate: '18 Jan 2027',
    probability: 40,
    contactName: 'Liam O’Connor',
    contactTitle: 'Fleet Director',
    contactEmail: 'liam@pacificbulk.com.au',
    encrypted: {
      directPhone: '+61 411 349 901',
      contractFloor: 'A$115,000',
      bankBsb: '082-001 •••• 5519',
      negotiationNotes: 'Requires road train permits verified prior to contract sign-off.',
      taxFileNumber: '•••• •••• •••',
      taxDecrypted: false,
    },
  },
];

const COLUMNS: { key: DealItem['stage']; label: string; dotColor: string }[] = [
  { key: 'lead', label: 'Lead', dotColor: '#475467' },
  { key: 'qualified', label: 'Qualified', dotColor: '#B45309' },
  { key: 'proposal', label: 'Proposal', dotColor: '#B45309' },
  { key: 'negotiation', label: 'Negotiation', dotColor: '#D97706' },
  { key: 'won', label: 'Won', dotColor: '#059669' },
];

export function SalesDepartmentView() {
  const { config } = useWorkspace();
  const [deals, setDeals] = useState<DealItem[]>(SAMPLE_DEALS);
  const [selectedDeal, setSelectedDeal] = useState<DealItem | null>(SAMPLE_DEALS[0]);
  const [activeTab, setActiveTab] = useState<'board' | 'table'>('board');
  const [searchQuery, setSearchQuery] = useState('');

  const formatAUD = (val: number) => `A$${val.toLocaleString('en-US')}`;

  const decryptTaxNumber = (dealId: string) => {
    setDeals((prev) =>
      prev.map((d) =>
        d.id === dealId
          ? {
              ...d,
              encrypted: {
                ...d.encrypted,
                taxFileNumber: '921-480-117',
                taxDecrypted: true,
              },
            }
          : d
      )
    );

    if (selectedDeal?.id === dealId) {
      setSelectedDeal((prev) =>
        prev
          ? {
              ...prev,
              encrypted: {
                ...prev.encrypted,
                taxFileNumber: '921-480-117',
                taxDecrypted: true,
              },
            }
          : null
      );
    }
  };

  const filteredDeals = deals.filter(
    (d) =>
      d.company.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.dealCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.ownerName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalOpenValue = deals.reduce((acc, d) => acc + d.value, 0);

  return (
    <div className="relative space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 font-display">Deals</h1>
            <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-gradient-to-r from-pink-100 via-purple-100 to-sky-100 text-purple-700 border border-purple-200/50 shadow-2xs">
              Q4 FY26
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            {formatAUD(totalOpenValue)} open across {deals.length} deals in active pipeline
          </p>
        </div>

        {/* View Switcher & Action Buttons */}
        <div className="flex items-center gap-3">
          <div className="p-1 rounded-xl bg-white/80 border border-slate-200/80 flex items-center text-xs font-semibold shadow-2xs">
            <button
              type="button"
              onClick={() => setActiveTab('board')}
              className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                activeTab === 'board'
                  ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Board
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('table')}
              className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                activeTab === 'table'
                  ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Table
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-purple-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter deals..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 pl-8 pr-3 rounded-xl border border-white/90 bg-white/85 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-purple-500 shadow-2xs"
            />
          </div>

          <button
            type="button"
            className="btn-rainbow h-9 px-4 rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New deal</span>
          </button>
        </div>
      </div>

      {/* Main Kanban Board Canvas */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 overflow-x-auto pb-6">
        {COLUMNS.map((col) => {
          const colDeals = filteredDeals.filter((d) => d.stage === col.key);
          const colTotal = colDeals.reduce((sum, d) => sum + d.value, 0);

          return (
            <div
              key={col.key}
              className="glow-card border border-white/90 rounded-2xl p-3 flex flex-col min-h-[460px] shadow-sm"
            >
              {/* Column Header */}
              <div className="flex items-center justify-between px-2 py-1.5 mb-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: col.dotColor }}
                  />
                  <h3 className="font-bold text-xs text-slate-800">{col.label}</h3>
                  <span className="font-mono text-xs text-slate-500 font-semibold">
                    ({colDeals.length})
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-700">
                  {formatAUD(colTotal)}
                </span>
              </div>

              {/* Deals Cards */}
              <div className="space-y-2.5 flex-1">
                {colDeals.map((deal) => {
                  const isSelected = selectedDeal?.id === deal.id;

                  return (
                    <div
                      key={deal.id}
                      onClick={() => setSelectedDeal(deal)}
                      className={`p-3.5 rounded-xl bg-white/95 border transition-all duration-150 cursor-pointer shadow-2xs hover:shadow-md ${
                        isSelected
                          ? 'border-purple-500 ring-2 ring-purple-500/20'
                          : 'border-white/80 hover:border-purple-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-xs text-slate-900 leading-snug line-clamp-1">
                          {deal.company}
                        </span>
                        <span className="font-mono text-xs text-slate-500 font-medium">
                          {deal.dealCode}
                        </span>
                      </div>

                      <div className="text-sm font-bold text-slate-900 font-display mt-2">
                        {formatAUD(deal.value)}
                      </div>

                      <div className="flex items-center justify-between pt-2.5 mt-2 border-t border-slate-100 text-xs text-slate-600 font-mono">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span>{deal.daysInStage}d in stage</span>
                        </span>

                        <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-800 font-bold flex items-center justify-center text-xs">
                          {deal.ownerInitials}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {colDeals.length === 0 && (
                  <div className="h-24 flex items-center justify-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-400">
                    No deals
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Right Slide-Over E2EE Record Drawer */}
      {selectedDeal && (
        <div
          role="complementary"
          aria-label="Deal Details Drawer"
          className="fixed top-0 right-0 bottom-0 w-full sm:w-[480px] bg-white border-l border-slate-200 shadow-2xl z-50 flex flex-col animate-in slide-in-from-right duration-200"
          style={{
            boxShadow: '-8px 0 32px rgba(15, 23, 42, 0.08)',
          }}
        >
          {/* Drawer Top Bar */}
          <div className="p-5 border-b border-slate-100 flex items-start justify-between bg-slate-50/40">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-blue-50 text-[#B45309] border border-blue-200 uppercase tracking-wider font-mono">
                  {selectedDeal.stage}
                </span>

                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-mono font-medium text-emerald-800">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>E2EE · A3F9 7C21</span>
                </span>
              </div>

              <h2 className="text-xl font-bold text-slate-900 leading-tight">
                {selectedDeal.company}
              </h2>
              <div className="text-2xl font-bold font-display text-slate-900 mt-1">
                {formatAUD(selectedDeal.value)}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedDeal(null)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Close drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Drawer Body (Scrollable) */}
          <div className="p-5 overflow-y-auto flex-1 space-y-6">
            {/* Deal Summary Grid */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-3">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-600 block">
                DEAL SUMMARY
              </span>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block text-xs font-medium">Owner</span>
                  <span className="font-semibold text-slate-900">
                    {selectedDeal.ownerName}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-xs font-medium">Expected Close</span>
                  <span className="font-semibold text-slate-900">
                    {selectedDeal.closeDate}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-xs font-medium">Win Probability</span>
                  <span className="font-semibold text-slate-900">
                    {selectedDeal.probability}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-xs font-medium">Pipeline Code</span>
                  <span className="font-mono text-slate-900">National Freight</span>
                </div>
              </div>
            </div>

            {/* Primary Contact */}
            <div className="p-4 rounded-xl border border-slate-200 space-y-2">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-600 block">
                PRIMARY CONTACT
              </span>

              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm text-slate-900">
                    {selectedDeal.contactName}
                  </h4>
                  <p className="text-xs text-slate-600">
                    {selectedDeal.contactTitle}
                  </p>
                  <p className="text-xs text-slate-700 font-mono mt-1">
                    {selectedDeal.contactEmail}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-slate-100 text-slate-600">
                  <Mail className="w-4 h-4" />
                </div>
              </div>
            </div>

            {/* ZERO-KNOWLEDGE ENCRYPTED FIELDS SECTION */}
            <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50/20 p-4 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-emerald-100">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Lock className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Encrypted fields (Zero-Knowledge)</span>
                </div>
                <span className="text-xs font-mono text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full font-semibold">
                  • Decrypted in this browser
                </span>
              </div>

              {/* Rows of sensitive decrypted fields */}
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between py-1 border-b border-slate-100/80">
                  <span className="text-slate-600 flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-emerald-600" />
                    <span>Direct phone</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-900">
                    {selectedDeal.encrypted.directPhone}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-slate-100/80">
                  <span className="text-slate-600 flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-emerald-600" />
                    <span>Contract floor</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-900">
                    {selectedDeal.encrypted.contractFloor}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-slate-100/80">
                  <span className="text-slate-600 flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-emerald-600" />
                    <span>Bank account (BSB)</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-900">
                    {selectedDeal.encrypted.bankBsb}
                  </span>
                </div>

                <div className="py-1 border-b border-slate-100/80 space-y-1">
                  <span className="text-slate-600 flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-emerald-600" />
                    <span>Negotiation notes</span>
                  </span>
                  <p className="p-2 rounded bg-white border border-slate-200 text-xs text-slate-800 leading-relaxed font-sans">
                    {selectedDeal.encrypted.negotiationNotes}
                  </p>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-600 flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-emerald-600" />
                    <span>Tax file number</span>
                  </span>
                  <div className="flex items-center gap-2 font-mono">
                    <span className="text-slate-900 font-semibold">
                      {selectedDeal.encrypted.taxFileNumber}
                    </span>
                    {!selectedDeal.encrypted.taxDecrypted && (
                      <button
                        type="button"
                        onClick={() => decryptTaxNumber(selectedDeal.id)}
                        className="text-xs font-semibold text-[#B45309] hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Decrypt</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Cryptographic Key & Timestamp Tag */}
              <div className="pt-2 border-t border-emerald-100 flex items-center justify-between text-xs font-mono text-slate-600">
                <span>Key A3F9 7C21 · AES-256-GCM</span>
                <span className="text-emerald-700 font-semibold">
                  decrypted {config.encryptionStatus.lastDecryptedAt || '0.4s ago'}
                </span>
              </div>
            </div>

            {/* Activity Timeline */}
            <div className="space-y-3 pt-2">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-600 block">
                ACTIVITY
              </span>

              <div className="relative pl-5 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-[1px] before:bg-slate-200">
                <div className="relative">
                  <span className="absolute -left-5 top-1 w-2.5 h-2.5 rounded-full bg-[#B45309] border-2 border-white ring-2 ring-[#B45309]/20" />
                  <p className="text-xs font-semibold text-slate-800">
                    Quote Q-1182 sent by Priya Raman
                  </p>
                  <p className="text-xs font-mono text-slate-600 mt-0.5">
                    3 hours ago · PDF · 248 KB
                  </p>
                </div>

                <div className="relative">
                  <span className="absolute -left-5 top-1 w-2.5 h-2.5 rounded-full bg-slate-300 border-2 border-white" />
                  <p className="text-xs font-semibold text-slate-800">
                    Stage changed to Negotiation
                  </p>
                  <p className="text-xs font-mono text-slate-600 mt-0.5">
                    Yesterday · by Priya Raman
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Drawer Actions Footer */}
          <div className="p-4 bg-white border-t border-slate-100 flex items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Phone className="w-3 h-3 text-slate-400" />
                <span>Log call</span>
              </button>
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3 h-3 text-slate-400" />
                <span>Send quote</span>
              </button>
            </div>

            <button
              type="button"
              className="px-4 py-1.5 rounded-lg bg-[#B45309] hover:bg-[#92400E] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              Edit deal
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
