import { X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { EntityDefinition } from '../types/bizsuite';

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
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
  }, [open, entity, initialRecord, extraOptions]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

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
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-modal-title"
    >
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-lg rounded-xl ep-modal overflow-hidden shadow-2xl bg-white border border-slate-300">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="record-modal-title" className="font-display text-lg font-bold text-slate-900">
            {initialRecord ? `Edit ${entity.singularLabel.toLowerCase()}` : `Add ${entity.singularLabel.toLowerCase()}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg border border-red-300 bg-red-50 text-xs font-semibold text-red-800"
            >
              {error}
            </div>
          )}

          {entity.fields.map((field) => {
            const inputId = `field-${entity.key}-${field.key}`;
            const dynamicOpts = extraOptions?.[field.key];

            return (
              <div key={field.key}>
                <label htmlFor={inputId} className="block text-xs font-bold text-slate-900 mb-1">
                  {field.label}
                </label>
                {field.type === 'select' ? (
                  <select
                    id={inputId}
                    value={values[field.key] ?? ''}
                    onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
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
                    className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                  />
                ) : (
                  <input
                    id={inputId}
                    type={field.type}
                    value={values[field.key] ?? ''}
                    onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                    placeholder={field.placeholder}
                    className={`w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] ${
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
              className="h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-sm font-semibold shadow-xs hover:shadow-md cursor-pointer transition-all"
            >
              {saving ? 'Saving…' : initialRecord ? 'Save changes' : `Create ${entity.singularLabel.toLowerCase()}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
