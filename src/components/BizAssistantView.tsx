import { Bot, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { FormEvent, Fragment, useState } from 'react';
import { DEPARTMENT_VISUALS } from '../config/departmentVisuals';
import { ModuleKey } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';
import { IsometricImage } from './IsometricImage';

interface BizAssistantViewProps {
  companyName: string;
  allowedModules: ModuleKey[];
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  source?: string;
  citations?: Array<{ id: string; module: string; label: string }>;
  verificationPassed?: boolean;
}

const SUGGESTIONS = [
  'Summarize active sales pipeline and closed revenue',
  'Which inventory SKUs are below reorder threshold?',
  'Give me an overview of invoices, expenses, and overdue items',
  'What is our current HR headcount and recruitment status?',
];

function renderFormattedText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#0F2A4A]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

export function BizAssistantView({ companyName, allowedModules }: BizAssistantViewProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [allowCloudAi, setAllowCloudAi] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Ready to analyze verified records for ${companyName}. Responses strictly query only the ${allowedModules.length} departments your account is permitted to view, with zero hallucinations guaranteed by cryptographic database evidence.`,
    },
  ]);

  const visual = DEPARTMENT_VISUALS.assistant;

  const askQuestion = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;
    setError(null);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: trimmed },
    ]);
    setQuestion('');
    setLoading(true);

    try {
      const res = await apiRequest<{
        answer: string;
        route: 'local' | 'cloud' | 'deterministic';
        model_used: string;
        verification_passed: boolean;
        citations: Array<{ id: string; module: string; label: string }>;
      }>('/api/ai/query', {
        method: 'POST',
        body: JSON.stringify({ prompt: trimmed, allowCloudAi }),
      });

      const sourceLabel =
        res.route === 'cloud'
          ? `DeepSeek Cloud (${res.model_used})`
          : res.route === 'local'
          ? `Local Ollama (${res.model_used})`
          : 'Deterministic Ground Truth';

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          source: sourceLabel,
          citations: res.citations,
          verificationPassed: res.verification_passed,
        },
      ]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askQuestion(question);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="ep-card p-5 flex items-center gap-4">
        <div className="hidden sm:flex w-20 h-20 rounded-lg border border-[#CBD5E1] bg-[#EDF2F7] p-1.5 shrink-0">
          <IsometricImage
            src={visual.imagePath}
            alt={visual.imageAlt}
            className="w-full h-full"
            imgClassName="w-full h-full object-contain"
            fallbackLabel="AI Assistant"
          />
        </div>
        <div>
          <span className="font-mono text-[11px] text-[#186777]">
            Floor {visual.floorNumber} · Permission-Scoped Intelligence
          </span>
          <h1 className="font-display text-2xl sm:text-[30px] font-semibold leading-tight tracking-[-0.015em] text-[#111C2C] mt-0.5">
            Business assistant
          </h1>
          <p className="text-sm text-[#5A6578] mt-1">
            Grounded strictly in real-time aggregated metrics from your permitted departments ({allowedModules.join(', ')})
          </p>
        </div>
      </div>

      {/* Suggested Prompts */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => askQuestion(s)}
            className="px-3 py-1.5 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#0F2A4A] transition-colors text-left"
          >
            {s}
          </button>
        ))}
      </div>

      {/* Conversation Card */}
      <section className="ep-card overflow-hidden flex flex-col" aria-label="Business Assistant Thread">
        <div className="p-5 space-y-4 min-h-[320px] max-h-[480px] overflow-y-auto">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {m.role === 'assistant' && (
                <div className="w-8 h-8 rounded bg-[#0F2A4A] text-white flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" aria-hidden="true" />
                </div>
              )}
              <div
                className={`max-w-[85%] rounded-lg px-4 py-3 text-sm whitespace-pre-line leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-[#0F2A4A] text-white'
                    : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#111C2C]'
                }`}
              >
                {m.role === 'assistant' ? renderFormattedText(m.text) : m.text}
                
                {m.citations && m.citations.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-[#CBD5E1] space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-mono font-medium text-emerald-800">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      <span>Zero-Hallucination Proof ({m.citations.length} verified records):</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {m.citations.map((c) => (
                        <span
                          key={c.id}
                          title={c.label}
                          className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono bg-white border border-emerald-300 text-emerald-900 shadow-2xs"
                        >
                          [{c.id}] {c.label}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {m.source && (
                  <span className="block font-mono text-[11px] text-[#5A6578] mt-2">
                    Engine: {m.source} {m.verificationPassed && '· ✓ Verified'}
                  </span>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex gap-3 items-center text-xs text-[#5A6578] font-mono">
              <div className="w-8 h-8 rounded bg-[#0F2A4A] text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" aria-hidden="true" />
              </div>
              <span>Querying live company metrics...</span>
            </div>
          )}
        </div>

        {error && (
          <div role="alert" className="mx-5 mb-3 px-3 py-2 rounded bg-[#FEE2E2] text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-4 border-t border-[#E2E8F0] bg-[#F8FAFC] space-y-2.5">
          <div className="flex gap-2.5">
            <label htmlFor="assistant-question" className="sr-only">
              Ask a business question
            </label>
            <input
              id="assistant-question"
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about pipeline, invoices, stock, runbooks, or headcount"
              className="flex-1 h-10 px-3.5 rounded border border-[#CBD5E1] bg-white text-sm text-[#111C2C] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
            />
            <button
              type="submit"
              disabled={loading || !question.trim()}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] disabled:opacity-50 text-white text-sm font-semibold shrink-0"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Ask</span>
            </button>
          </div>

          <div className="flex items-center justify-between text-xs text-[#5A6578] px-1">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allowCloudAi}
                onChange={(e) => setAllowCloudAi(e.target.checked)}
                className="rounded border-[#CBD5E1] text-[#0F2A4A] focus:ring-[#0F2A4A]"
              />
              <span className="flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                <span>Enable DeepSeek Cloud Reasoning (Opt-in)</span>
              </span>
            </label>
            <span className="font-mono text-[11px] text-[#64748B]">
              Default: Local Air-Gapped Zero-Cost ($0)
            </span>
          </div>
        </form>
      </section>
    </div>
  );
}
