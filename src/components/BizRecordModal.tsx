import { Check, ChevronDown, ChevronUp, Sparkles, UploadCloud, X } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { EntityDefinition } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';

interface BizRecordModalProps {
  open: boolean;
  entity: EntityDefinition;
  initialRecord: Record<string, unknown> | null;
  extraOptions?: Record<string, Array<{ value: string; label: string }>>;
  onClose: () => void;
  onSave: (values: Record<string, unknown>, existingId?: string) => Promise<void>;
}

export function BizRecordModal({
  open,
  entity,
  initialRecord,
  extraOptions,
  onClose,
  onSave,
}: BizRecordModalProps) {
  const drawerRef = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Auto-Fill bar state
  const [autoFillExpanded, setAutoFillExpanded] = useState(false);
  const [autoFillSnippet, setAutoFillSnippet] = useState('');
  const [autoFillLoading, setAutoFillLoading] = useState(false);
  const [autoFillSuccess, setAutoFillSuccess] = useState<string | null>(null);
  const autoFillFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const init: Record<string, string> = {};
    for (const f of entity.fields) {
      if (initialRecord && initialRecord[f.key] !== undefined) {
        init[f.key] = String(initialRecord[f.key]);
      } else if (extraOptions?.[f.key]?.length) {
        init[f.key] = extraOptions[f.key][0].value;
      } else if (f.defaultValue !== undefined) {
        init[f.key] = String(f.defaultValue);
      } else if (f.type === 'select' && f.options?.length) {
        init[f.key] = f.options[0];
      } else {
        init[f.key] = '';
      }
    }
    setValues(init);
    setError(null);
    setAutoFillSnippet('');
    setAutoFillSuccess(null);
    setAutoFillExpanded(false);
  }, [open, entity, initialRecord, extraOptions]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => drawerRef.current?.querySelector<HTMLElement>('input:not([type="hidden"]), select, textarea, button')?.focus());
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      const elements = Array.from(drawerRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), a[href]') || []).filter(element => element.getClientRects().length > 0);
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => { cancelAnimationFrame(frame); document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', onKey); previousFocus?.focus(); };
  }, [open, onClose]);

  if (!open) return null;

  const handleAutoFill = async () => {
    if (!autoFillSnippet.trim()) return;
    setAutoFillLoading(true);
    setError(null);
    setAutoFillSuccess(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        mappedRows: Array<Record<string, unknown>>;
      }>('/api/filee/parse-messy', {
        method: 'POST',
        body: JSON.stringify({
          entityKey: entity.key,
          rawText: autoFillSnippet.trim(),
        }),
      });

      if (res.mappedRows && res.mappedRows.length > 0) {
        const first = res.mappedRows[0];
        setValues((prev) => {
          const next = { ...prev };
          for (const f of entity.fields) {
            if (first[f.key] !== undefined && first[f.key] !== null && String(first[f.key]).trim() !== '') {
              next[f.key] = String(first[f.key]);
            }
          }
          return next;
        });
        setAutoFillSuccess('✓ Fields auto-filled from document! Review and click Save.');
      } else {
        setError('No fields could be extracted from this snippet.');
      }
    } catch (err) {
      setError((err as Error).message || 'Failed to auto-fill fields.');
    } finally {
      setAutoFillLoading(false);
    }
  };

  const handleAutoFillFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = String(e.target?.result || '');
      setAutoFillSnippet(text);
    };
    reader.readAsText(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    for (const f of entity.fields) {
      if (f.required && !String(values[f.key] ?? '').trim()) {
        setError(`${f.label} is required.`);
        return;
      }
    }

    setSaving(true);
    try {
      await onSave(values, initialRecord ? String(initialRecord.id) : undefined);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="workspace-record-dialog fixed inset-0 z-50 flex items-center justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-modal-title"
    >
      <div className="fixed inset-0 bg-slate-200/60 backdrop-blur-xs" onClick={onClose} aria-hidden="true" />
      <div ref={drawerRef} className="workspace-record-drawer relative z-10 w-full max-w-xl overflow-hidden bg-white">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="record-modal-title" className="font-display text-lg font-bold text-slate-900">
            {initialRecord ? `Edit ${entity.singularLabel.toLowerCase()}` : `Add ${entity.singularLabel.toLowerCase()}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="workspace-record-form p-6 space-y-5 overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg border border-red-300 bg-red-50 text-sm font-semibold text-red-800"
            >
              {error}
            </div>
          )}

          {/* Compact Collapsible Auto-Fill Bar */}
          <div className="rounded-xl border border-sky-200 bg-linear-to-r from-sky-50/60 to-white overflow-hidden shadow-2xs">
            <button
              type="button"
              onClick={() => setAutoFillExpanded(!autoFillExpanded)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-left cursor-pointer hover:bg-sky-50/80 transition-colors"
            >
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-sky-600" />
                <span className="text-sm font-bold text-sky-950">
                  ✨ Auto-Fill Form from Messy File or Text
                </span>
              </div>
              {autoFillExpanded ? (
                <ChevronUp className="w-4 h-4 text-sky-700" />
              ) : (
                <ChevronDown className="w-4 h-4 text-sky-700" />
              )}
            </button>

            {autoFillExpanded && (
              <div className="p-3.5 pt-0 space-y-2.5 border-t border-sky-100 mt-1">
                <p className="text-sm text-slate-700">
                  Paste an unformatted email line, WhatsApp receipt, or drop a file to automatically populate this form.
                </p>
                <textarea
                  rows={2}
                  value={autoFillSnippet}
                  onChange={(e) => setAutoFillSnippet(e.target.value)}
                  placeholder="Paste messy snippet or note here (e.g. Client: Apex | Amount: $14,000 | Date: 15/12/2026)..."
                  className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500 resize-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      ref={autoFillFileInputRef}
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleAutoFillFile(file);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => autoFillFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 cursor-pointer shadow-2xs"
                    >
                      <UploadCloud className="w-3.5 h-3.5 text-slate-500" />
                      <span>Attach File</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleAutoFill}
                    disabled={autoFillLoading || !autoFillSnippet.trim()}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] bg-[#0B5CAB] hover:bg-[#0A2857] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer shadow-2xs transition-all"
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${autoFillLoading ? 'animate-spin' : ''}`} />
                    <span>{autoFillLoading ? 'Auto-Filling...' : 'Auto-Fill Fields'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {autoFillSuccess && (
            <div
              role="status"
              className="px-3.5 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-sm font-semibold text-emerald-900 flex items-center gap-2"
            >
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{autoFillSuccess}</span>
            </div>
          )}

          {entity.fields.map((field) => {
            const inputId = `field-${entity.key}-${field.key}`;
            const dynamicOpts = extraOptions?.[field.key];

            return (
              <div key={field.key}>
                <label htmlFor={inputId} className="block text-sm font-bold text-slate-900 mb-1">
                  {field.label}
                </label>
                {field.type === 'select' ? (
                  <select
                    id={inputId}
                    value={values[field.key] ?? ''}
                    onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#445E78]/20 focus:border-[#445E78]"
                  >
                    {dynamicOpts
                      ? dynamicOpts.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))
                      : (field.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt.replace(/_/g, ' ')}
                          </option>
                        ))}
                  </select>
                ) : field.type === 'textarea' ? (
                  <textarea
                    id={inputId}
                    rows={3}
                    value={values[field.key] ?? ''}
                    onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                    placeholder={field.placeholder}
                    className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#445E78]/20 focus:border-[#445E78]"
                  />
                ) : (
                  <input
                    id={inputId}
                    type={field.type}
                    value={values[field.key] ?? ''}
                    onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                    placeholder={field.placeholder}
                    className={`w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#445E78]/20 focus:border-[#445E78] ${
                      field.type === 'number' ? 'font-mono' : ''
                    }`}
                  />
                )}
              </div>
            );
          })}

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-800 cursor-pointer shadow-2xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-rainbow h-9 px-4 rounded-xl disabled:opacity-50 text-white text-sm font-bold shadow-xs hover:shadow-md cursor-pointer transition-all"
            >
              {saving ? 'Saving…' : initialRecord ? 'Save changes' : `Create ${entity.singularLabel.toLowerCase()}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
