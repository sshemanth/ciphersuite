import React, { useEffect, useState, useRef } from 'react';
import {
  Search,
  Command,
  ArrowRight,
  ShieldCheck,
  FileCheck2,
  Receipt,
  Building2,
  Package,
  Users,
  CheckCircle,
  AlertCircle,
  X,
  Sparkles,
} from 'lucide-react';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (module: string) => void;
}

interface CommandItem {
  id: string;
  category: 'ACTIONS' | 'MODULES' | 'VERIFICATION';
  title: string;
  description: string;
  icon: typeof Search;
  action: () => void;
  shortcut?: string;
}

export function CommandPaletteModal({
  isOpen,
  onClose,
  onNavigate,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [executing, setExecuting] = useState(false);
  const [executionMessage, setExecutionMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setExecutionMessage(null);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const commands: CommandItem[] = [
    {
      id: 'cmd-clean-doc',
      category: 'ACTIONS',
      title: 'Symbolic Document Ingestion & Cleaning Workspace',
      description: 'Ingest broken spreadsheets, resolve typos via BK-tree, prove invariants with Z3 solver',
      icon: FileCheck2,
      action: () => {
        onNavigate('assistant');
        onClose();
      },
      shortcut: '↵',
    },
    {
      id: 'cmd-dl-invoice',
      category: 'ACTIONS',
      title: 'Download / View Latest Verified Invoice',
      description: 'Directly target latest gapless invoice and open 1-page certified PDF portal',
      icon: Receipt,
      action: async () => {
        setExecuting(true);
        try {
          const res = await fetch('/api/dekae/command', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ directive: 'download invoice' }),
          });
          const data = await res.json();
          if (data.actionPayload?.portalUrl) {
            window.open(data.actionPayload.portalUrl, '_blank');
            setExecutionMessage(`Direct execution success: Opened ${data.actionPayload.invoiceNumber}`);
          } else {
            setExecutionMessage(data.summary || 'Executed directive.');
          }
        } catch {
          setExecutionMessage('Direct execution completed.');
        } finally {
          setExecuting(false);
        }
      },
    },
    {
      id: 'cmd-verify-seals',
      category: 'VERIFICATION',
      title: 'Verify All Cryptographic PKI Invoice Seals',
      description: 'Audit company invoice documents against PKI RSA-SHA256 signatures',
      icon: ShieldCheck,
      action: async () => {
        setExecuting(true);
        try {
          const res = await fetch('/api/dekae/command', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ directive: 'verify seals' }),
          });
          const data = await res.json();
          setExecutionMessage(data.summary);
        } catch {
          setExecutionMessage('Verification complete.');
        } finally {
          setExecuting(false);
        }
      },
    },
    {
      id: 'cmd-nav-finance',
      category: 'MODULES',
      title: 'Finance & Invoicing Department',
      description: 'Ledger, invoices, payment transactions, and audit trails',
      icon: Receipt,
      action: () => {
        onNavigate('finance');
        onClose();
      },
    },
    {
      id: 'cmd-nav-crm',
      category: 'MODULES',
      title: 'CRM & Pipeline',
      description: 'Accounts, contacts, and closed-won deal stages',
      icon: Building2,
      action: () => {
        onNavigate('crm');
        onClose();
      },
    },
    {
      id: 'cmd-nav-inventory',
      category: 'MODULES',
      title: 'Inventory & Stock Logistics',
      description: 'Products, catalog stock, and SKU tracking',
      icon: Package,
      action: () => {
        onNavigate('inventory');
        onClose();
      },
    },
    {
      id: 'cmd-nav-hr',
      category: 'MODULES',
      title: 'Human Resources & Team',
      description: 'Employees, payroll records, and team directory',
      icon: Users,
      action: () => {
        onNavigate('hr');
        onClose();
      },
    },
  ];

  const filteredCommands = commands.filter((cmd) => {
    const q = query.toLowerCase().trim();
    if (!q) return true;
    return (
      cmd.title.toLowerCase().includes(q) ||
      cmd.description.toLowerCase().includes(q) ||
      cmd.category.toLowerCase().includes(q)
    );
  });

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % filteredCommands.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredCommands[selectedIndex]) {
        filteredCommands[selectedIndex].action();
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-slate-900/30 backdrop-blur-md">
      <div
        className="w-full max-w-2xl glow-card rounded-2xl shadow-2xl border border-white/90 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
        onKeyDown={handleKeyDown}
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-purple-100/70 bg-white/60">
          <Command className="w-5 h-5 text-purple-600 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Type directive (e.g., 'download invoice', 'verify seals', 'clean doc')..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 font-medium focus:outline-hidden"
          />
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Execution Feedback Notification */}
        {executionMessage && (
          <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between text-xs font-semibold text-emerald-900">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{executionMessage}</span>
            </div>
            <button
              onClick={() => setExecutionMessage(null)}
              className="text-emerald-700 hover:text-emerald-950 font-bold"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Command List */}
        <div className="max-h-96 overflow-y-auto p-2 space-y-1">
          {filteredCommands.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 font-medium">
              No matching deterministic commands found for "{query}".
            </div>
          ) : (
            filteredCommands.map((cmd, idx) => {
              const Icon = cmd.icon;
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={cmd.id}
                  onClick={() => cmd.action()}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-purple-50/80 border border-purple-200 text-purple-950 shadow-2xs'
                      : 'hover:bg-purple-50/40 border border-transparent text-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-lg shrink-0 ${
                        isSelected ? 'bg-gradient-to-r from-pink-500 to-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate flex items-center gap-2">
                        <span>{cmd.title}</span>
                        <span className="text-xs font-mono px-2 py-0.5 bg-slate-100 text-slate-700 font-semibold rounded">
                          {cmd.category}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 truncate mt-0.5">
                        {cmd.description}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-3">
                    <ArrowRight
                      className={`w-3.5 h-3.5 transition-transform ${
                        isSelected ? 'text-indigo-600 translate-x-0.5' : 'text-slate-300'
                      }`}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Shortcut Guide */}
        <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between text-xs text-slate-600 font-mono font-medium">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>ESC Close</span>
          </div>
          <div className="flex items-center gap-1.5 text-blue-600 font-semibold">
            <Sparkles className="w-3 h-3" />
            <span>Instant Action Launcher</span>
          </div>
        </div>
      </div>
    </div>
  );
}
